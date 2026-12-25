import type { RoomConn } from '../room'
import type { Message } from '../types'
import { asset, locale } from '../nc'
import { kindOf } from './kind'
import { Pictures, type Paper } from './model'
import type { Mark } from './plain'
import type { PDFDocumentProxy } from 'pdfjs-dist'

export type Read = { paper: Paper } | { pdf: PDFDocumentProxy } | { marks: Mark[] } | { text: string }
export type Opened = Read & { free: () => void }

/** With `cut` the last letter may be there only in half. */
const words = (b: ArrayBuffer, cut = false) => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b, { stream: cut }) } catch { const u = new Uint8Array(b); return new TextDecoder(u[0] === 0xff && u[1] === 0xfe ? 'utf-16le' : u[0] === 0xfe && u[1] === 0xff ? 'utf-16be' : 'windows-1252').decode(b) } }
let lib: Promise<typeof import('pdfjs-dist')> | null = null
export const pdfjs = () => lib ??= import('pdfjs-dist/legacy/build/pdf.min.mjs').then((x: any) => {
	x.GlobalWorkerOptions.workerSrc = `${asset('js/pdf/worker.mjs')}?v=${x.version}`; return x
}).catch((e) => { lib = null; throw e })

async function bytes(conn: RoomConn, m: Message, far?: (p: number) => void, stop?: AbortSignal): Promise<ArrayBuffer> {
	const r = await conn.fetch(`/files/${m.id}`, stop), full = +(r.headers.get('Content-Length') ?? 0) || m.meta?.size || 0, rd = r.body!.getReader(), parts: Uint8Array<ArrayBuffer>[] = []; let got = 0
	for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (full) far?.(Math.min(1, got / full)) }
	return new Blob(parts).arrayBuffer()
}

/** Everything is read in the browser: no other service ever sees the file. */
export async function open(conn: RoomConn, m: Message, far?: (p: number) => void, stop?: AbortSignal, few = false): Promise<Opened> {
	const kind = kindOf(m), b = await bytes(conn, m, far, stop), nothing = () => {}
	if (kind === 'pdf') {
		const x = await pdfjs(), at = asset('js/pdf/')
		// Nextcloud only hands out files with endings it knows, so the fonts carry one more.
		class Parts { async fetch({ kind, filename }: { kind: string, filename: string }) { const r = await fetch(at + (kind === 'cMapUrl' ? `cmaps/${filename}.ttf` : kind === 'wasmUrl' ? `wasm/${filename}` : `fonts/${filename}${filename.endsWith('.ttf') ? '' : '.ttf'}`)); if (!r.ok) throw new Error(filename); return new Uint8Array(await r.arrayBuffer()) } }
		const job = x.getDocument({ data: new Uint8Array(b), BinaryDataFactory: Parts, useWorkerFetch: false, cMapUrl: at, standardFontDataUrl: at, wasmUrl: at + 'wasm/', isEvalSupported: false, enableXfa: false, maxImageSize: 5e7 } as any)
		try { return { pdf: await job.promise, free: () => void job.destroy() } } catch (e) { void job.destroy(); throw e }
	}
	// Only the beginning is needed for the picture in the conversation.
	const said = () => words(few ? b.slice(0, 20000) : b, few && b.byteLength > 20000)
	if (kind === 'text' || (kind === 'md' && !few && b.byteLength > 2e6)) return { text: said(), free: nothing }
	const { markdown, csv } = await import('./plain')
	if (kind === 'md') return { marks: markdown(said()), free: nothing }
	if (kind === 'csv') return { paper: csv(said()), free: nothing }
	const { Zip } = await import('./zip'), pics = new Pictures(), z = new Zip(new Uint8Array(b), few)
	try {
		const paper = kind === 'odf' ? await (await import('./odf')).open(z, pics, few) : await import('./ooxml').then((o) => (kind === 'word' ? o.word(z, pics, few) : kind === 'excel' ? o.excel(z, locale(), few) : o.slides(z, pics, few ? 1 : 200)))
		return { paper, free: () => pics.free() }
	} catch (e) { pics.free(); throw e }
}
