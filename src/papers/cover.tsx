import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import type { RoomConn } from '../room'
import type { Message } from '../types'
import { open, type Opened } from './open'
import { GridView, Lines, Marks, Page, SlideView } from './sheets'

/** One after the other: ten documents in a conversation must not all be opened at once. */
let line: Promise<unknown> = Promise.resolve()
const inTurn = <T,>(f: () => Promise<T>): Promise<T> => { const p = line.then(f, f); line = p.catch(() => {}); return p }

/** The first page as a picture, drawn in the browser. */
async function first(x: Extract<Opened, { pdf: unknown }>) {
	const p = await x.pdf.getPage(1), one = p.getViewport({ scale: 1 }), v = p.getViewport({ scale: 640 / one.width }), c = document.createElement('canvas'); c.width = 640; c.height = Math.round(Math.min(v.height, 900))
	await p.render({ canvas: c, viewport: v } as any).promise
	const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/webp', .85)); c.width = 0; return b
}
/** What a document looks like from the outside, when the server has no picture of it. */
export function Cover({ m, conn, done, fail }: { m: Message, conn: RoomConn, done: (src: string) => void, fail: () => void }) {
	const [x, set] = useState<Opened | null>(null), box = useRef<HTMLDivElement>(null), [k, setK] = useState(0)
	useEffect(() => {
		let on = true, held: Opened | null = null; const stop = new AbortController()
		inTurn(async () => {
			if (!on) return
			const o = await open(conn, m, undefined, stop.signal, true); if (!on) { o.free(); return }
			if ('pdf' in o) { try { const b = await first(o); if (!b) throw new Error('empty'); const u = URL.createObjectURL(b); conn.local.set(m.id, u); done(u) } finally { o.free() } } else { held = o; set(o) }
		}).catch(() => { if (on) fail() })
		return () => { on = false; stop.abort(); held?.free() }
	}, [m.id])
	useLayoutEffect(() => { const b = box.current, p = b?.firstElementChild as HTMLElement | null; if (b && p) setK(b.clientWidth / Math.max(1, p.offsetWidth)) }, [x])
	if (!x || 'pdf' in x) return null
	return <div class="mini" ref={box} aria-hidden="true" inert><div style={{ transform: `scale(${k || .5})`, visibility: k ? undefined : 'hidden' }}>{'marks' in x ? <div class="pg md"><Marks list={x.marks.slice(0, 12)} /></div> : 'text' in x ? <Lines text={x.text} few /> : x.paper.k === 'text' ? <Page few list={x.paper.pages[0] ?? []} width={x.paper.width} pad={x.paper.pad} /> : x.paper.k === 'grid' ? x.paper.sheets[0] && <GridView few g={x.paper.sheets[0]} /> : x.paper.slides[0] && <div class="one"><SlideView x={x.paper.slides[0]} w={x.paper.w} h={x.paper.h} /></div>}</div></div>
}
