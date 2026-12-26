import { pixels, type Pixels } from './pixels'
import { useEffect, useRef, useState } from 'preact/hooks'
import { boot, n, t } from './nc'
import type { Parcel } from './room'
import { Icon, Modal, toast } from './ui'

/** A finger is the main way to point here, so there is most likely a camera on the back. */
export const touch = () => matchMedia('(pointer: coarse)').matches
export const bytes = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`)
const picture = (f: File) => /^image\/(?!svg)/.test(f.type) || /\.(heic|heif)$/i.test(f.name), film = (f: File) => f.type.startsWith('video/')

export interface Item { key: number, file: File, src: string, w: number, h: number, pic: boolean, film: boolean, broken?: boolean }
let count = 0
/** Files that were shared from another app, waiting for the conversation they belong to. */
export const handed: { token: string, files: File[], text: string } = { token: '', files: [], text: '' }

/** A phone calls every photo "image.jpg". */
function named(f: File, i: number) {
	if (!/^(image|photo|video|capturedimage)\.\w+$/i.test(f.name) && f.name) return f
	const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 19).replace('T', ' ').replace(/:/g, '.')
	return new File([f], `${film(f) ? t('Video') : t('Photo')} ${d}${i ? ' ' + (i + 1) : ''}.${f.name.split('.').pop() || f.type.split('/')[1] || 'jpg'}`, { type: f.type, lastModified: f.lastModified })
}

/** The files somebody has picked and not yet sent. */
const trays = new Map<string, Item[]>(), shown = new Map<string, Set<(l: Item[]) => void>>(), leaving = new Set<string>() // under a call the same conversation is there twice
/** They wait for their conversation when somebody looks into another one in between. */
export function useTray(k: string) {
	const [items, draw] = useState<Item[]>(() => trays.get(k) ?? []), all = useRef(items); all.current = items
	const set = (f: (l: Item[]) => Item[]) => { const l = f(trays.get(k) ?? []); all.current = l; l.length ? trays.set(k, l) : trays.delete(k); shown.get(k)?.forEach((f) => f(l)) }
	useEffect(() => { const l = shown.get(k) ?? new Set(); shown.set(k, l.add(draw)); draw(trays.get(k) ?? []); return () => { l.delete(draw); if (!l.size) shown.delete(k) } }, [k])
	return {
		items, set,
		/** What is being made ready must not leave a second time when somebody comes back to it. */
		packing: () => leaving.has(k), pack: (on: boolean) => { on ? leaving.add(k) : leaving.delete(k) },
		add: (files: Iterable<File> | null | undefined) => {
			const max = boot().max || Infinity, ok: Item[] = []
			let i = 0
			for (const raw of files ?? []) {
				if (raw.size > max) { toast(t('“{name}” is too big. This server takes up to {size}.', { name: raw.name, size: bytes(max) })); continue }
				if (all.current.length + ok.length >= 30) { toast(t('30 files at once are the limit.')); break }
				const file = named(raw, i++), pic = picture(file), vid = film(file)
				ok.push({ key: ++count, file, src: pic || vid ? URL.createObjectURL(file) : '', w: 0, h: 0, pic, film: vid })
			}
			if (ok.length) set((l) => [...l, ...ok])
		},
		drop: (key: number) => set((l) => l.filter((x) => { if (x.key === key) URL.revokeObjectURL(x.src); return x.key !== key })),
		swap: (key: number, file: File) => set((l) => l.map((x) => { if (x.key !== key) return x; URL.revokeObjectURL(x.src); return { ...x, file, src: URL.createObjectURL(file) } })),
		/** They have left. What was only needed to look at them here is let go. */
		gone: (l: Item[], as: Parcel[]) => { const keep = new Set(as.map((x) => x.src)); for (const x of l) if (!keep.has(x.src)) URL.revokeObjectURL(x.src); set((all) => all.filter((x) => !l.includes(x) && !l.some((y) => y.key === x.key))) },
	}
}

const LONG = 2560
/** Makes a photo light enough for the road. Where it was taken stays out of it. */
async function light(file: File): Promise<{ file: File, w: number, h: number }> {
	const bmp = await pixels(file).catch(() => null)
	if (!bmp) return { file, w: 0, h: 0 }
	const { width, height } = bmp, k = Math.min(1, LONG / Math.max(width, height)), w = Math.round(width * k), h = Math.round(height * k)
	try {
		// Drawings, screenshots and moving pictures would only lose.
		if (/^image\/(png|gif|webp|svg)/.test(file.type)) return { file, w: width, h: height }
		const c = document.createElement('canvas'); c.width = w; c.height = h
		c.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
		const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', 0.86))
		c.width = c.height = 0 // an iPhone gives the memory back only then
		return b ? { file: new File([b], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: file.lastModified }), w, h } : { file, w: width, h: height }
	} finally { bmp.close() }
}
const measure = (src: string) => new Promise<{ w: number, h: number }>((ok) => { const v = document.createElement('video'), end = () => ok({ w: v.videoWidth, h: v.videoHeight }); v.preload = 'metadata'; v.muted = true; v.onloadedmetadata = end; v.onerror = end; setTimeout(end, 2500); v.src = src })

/** Gets everything ready to leave, one after the other: ten big photos at once are too much for a phone. */
export async function pack(items: Item[], original: boolean): Promise<Parcel[]> {
	const out: Parcel[] = []
	for (const x of items) {
		if (x.film) out.push({ file: x.file, src: x.src, ...await measure(x.src) })
		else if (!x.pic) out.push({ file: x.file, src: '', w: 0, h: 0 })
		else if (original) { const b = await pixels(x.file).catch(() => null); out.push({ file: x.file, src: b ? x.src : '', w: b?.width ?? 0, h: b?.height ?? 0 }); b?.close() }
		else { const l = await light(x.file); if (l.w && l.file !== x.file) out.push({ ...l, src: URL.createObjectURL(l.file) }); else out.push({ ...l, src: l.w ? x.src : '' }) }
	}
	return out
}

const INKS = ['#ff4d4d', '#ffc65c', '#3fd0b4', '#ffffff', '#12142b']
/** Circle something, point at it, cross it out, before anybody sees the picture. */
function Draw({ item, done, close }: { item: Item, done: (f: File) => void, close: () => void }) {
	const cv = useRef<HTMLCanvasElement>(null), img = useRef<Pixels | null>(null), lines = useRef<{ ink: string, p: [number, number][] }[]>([]), [ink, setInk] = useState(INKS[0]), [, draw] = useState(0)
	const paint = () => {
		const c = cv.current, b = img.current
		if (!c || !b) return
		const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); g.lineCap = g.lineJoin = 'round'; g.lineWidth = Math.max(c.width, c.height) / 130
		for (const l of lines.current) {
			g.strokeStyle = l.ink; g.beginPath(); g.moveTo(...l.p[0])
			for (let i = 1; i < l.p.length; i++) { const a = l.p[i - 1], e = l.p[i]; g.quadraticCurveTo(a[0], a[1], (a[0] + e[0]) / 2, (a[1] + e[1]) / 2) }
			g.lineTo(...l.p[l.p.length - 1]); g.stroke()
		}
	}
	useEffect(() => {
		let on = true
		pixels(item.file).then((b) => { if (!on) return b.close(); img.current = b; const k = Math.min(1, LONG / Math.max(b.width, b.height)), c = cv.current!; c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); paint() }).catch(() => { toast(t('This picture can not be drawn on here.')); close() })
		return () => { on = false; img.current?.close() }
	}, [])
	const spot = (e: PointerEvent): [number, number] => { const c = cv.current!, r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * c.width, (e.clientY - r.top) / r.height * c.height] }
	return <Modal wide title={t('Draw on the picture')} onClose={close}><div class="rtv-ink">
		<canvas ref={cv} aria-label={item.file.name} onPointerDown={(e) => { if (!img.current) return; e.currentTarget.setPointerCapture(e.pointerId); lines.current.push({ ink, p: [spot(e)] }); paint() }}
			onPointerMove={(e) => { if (!e.buttons || !e.currentTarget.hasPointerCapture(e.pointerId)) return; lines.current[lines.current.length - 1].p.push(spot(e)); paint() }} onPointerUp={() => draw((x) => x + 1)} />
		<footer><span role="radiogroup" aria-label={t('Colour')}>{INKS.map((x, i) => <button type="button" key={x} role="radio" aria-checked={ink === x} aria-label={[t('Red'), t('Gold'), t('Green'), t('White'), t('Black')][i]} style={{ background: x }} onClick={() => setInk(x)} />)}</span>
			<button type="button" class="rtv-btn s" disabled={!lines.current.length} onClick={() => { lines.current.pop(); paint(); draw((x) => x + 1) }}><Icon name="back" />{t('Undo')}</button>
			<button type="button" class="rtv-btn go s" onClick={() => { if (!lines.current.length) return close(); cv.current!.toBlob((b) => { if (b) done(new File([b], item.file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })); close() }, 'image/jpeg', 0.92) }}>{t('Done')}</button></footer></div></Modal>
}

/** What is about to be sent, to look at once more. */
export function Tray({ tray, original, setOriginal, more, busy }: { tray: ReturnType<typeof useTray>, original: boolean, setOriginal: (x: boolean) => void, more: () => void, busy: boolean }) {
	const [ink, setInk] = useState<Item | null>(null), { items } = tray, sum = items.reduce((a, x) => a + x.file.size, 0), blind = items.some((x) => x.pic && x.broken), photos = items.some((x) => x.pic && !/^image\/(png|gif|webp)/.test(x.file.type))
	return <div class={'rtv-tray' + (busy ? ' busy' : '')} role="group" aria-label={t('Ready to send')}>
		<ul>{items.map((x) => <li key={x.key} class={x.src && !x.broken ? 'pic' : ''}>
			{x.src && !x.broken ? (x.film ? <video src={x.src + '#t=0.1'} muted playsInline preload="metadata" /> : <img src={x.src} alt={x.file.name} onError={() => tray.set((l) => l.map((y) => (y === x ? { ...y, broken: true } : y)))} />) : <><Icon name={x.pic ? 'photo' : 'doc'} /><b>{x.file.name}</b><small>{bytes(x.file.size)}</small></>}
			{x.film && <i class="play"><Icon name="play" /></i>}
			{x.pic && !x.broken && x.file.type !== 'image/gif' && <button type="button" class="ink" aria-label={t('Draw on {name}', { name: x.file.name })} title={t('Draw on the picture')} onClick={() => setInk(x)}><Icon name="edit" /></button>}
			<button type="button" class="off" aria-label={t('Take out {name}', { name: x.file.name })} title={t('Take out')} onClick={() => tray.drop(x.key)}><Icon name="x" /></button></li>)}
			<li class="add"><button type="button" aria-label={t('Add more')} title={t('Add more')} onClick={more}><Icon name="plus" /></button></li></ul>
		<p>{busy ? <><i class="spin" />{t('Getting ready …')}</> : <span>{n('%n file', '%n files', items.length)} · {bytes(sum)}</span>}{photos && !busy && <button type="button" role="switch" aria-checked={original} onClick={() => setOriginal(!original)} title={t('Otherwise photos are made smaller and lose the place where they were taken.')}><i />{t('Original size')}</button>}</p>
		{blind && !busy && <p class="note">{t('This browser can not open one of the photos. It is sent as it is, together with the place where it was taken.')}</p>}
		{ink && <Draw item={ink} close={() => setInk(null)} done={(f) => tray.swap(ink.key, f)} />}
	</div>
}
