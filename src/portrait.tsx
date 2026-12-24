import { useEffect, useRef, useState } from 'preact/hooks'
import { t, url } from './nc'
import { ApiError, call, csrfHeaders } from './room'
import { Icon, Modal, attempt, toast } from './ui'

export const portrait = (token: string, mark?: string) => (mark ? url(`/api/r/${token}/picture`) + `?v=${mark}` : '')
export async function setPortrait(token: string, picture: Blob) {
	const d = new FormData(); d.append('file', picture, 'picture.jpg')
	const r = await fetch(url(`/api/r/${token}/picture`), { method: 'POST', headers: csrfHeaders(), body: d })
	if (!r.ok) throw new ApiError((await r.json().catch(() => null))?.error ?? 'upload_failed', r.status)
	dispatchEvent(new Event('rtv-chats'))
}

const OUT = 512
/** A photo is moved and brought closer until it sits well in the round. */
function Fit({ file, done, close }: { file: File, done: (b: Blob) => void, close: () => void }) {
	const cv = useRef<HTMLCanvasElement>(null), img = useRef<ImageBitmap | null>(null), at = useRef({ x: 0, y: 0 }), pts = useRef(new Map<number, [number, number]>()), [ready, setReady] = useState(false), [zoom, setZoom] = useState(1), z = useRef(1)
	const paint = () => {
		const c = cv.current, b = img.current
		if (!c || !b) return
		const g = c.getContext('2d')!, k = OUT / Math.min(b.width, b.height) * z.current, w = b.width * k, h = b.height * k, mx = (w - OUT) / 2, my = (h - OUT) / 2
		at.current = { x: Math.max(-mx, Math.min(mx, at.current.x)), y: Math.max(-my, Math.min(my, at.current.y)) }
		g.fillStyle = '#fff'; g.fillRect(0, 0, OUT, OUT); g.imageSmoothingQuality = 'high'; g.drawImage(b, OUT / 2 - w / 2 + at.current.x, OUT / 2 - h / 2 + at.current.y, w, h)
	}
	const near = (k: number) => { k = Math.max(1, Math.min(5, k)); at.current = { x: at.current.x * k / z.current, y: at.current.y * k / z.current }; z.current = k; setZoom(k); paint() }
	useEffect(() => {
		let on = true
		createImageBitmap(file, { imageOrientation: 'from-image' }).then((b) => { if (!on) return b.close(); img.current = b; paint(); setReady(true) }).catch(() => { toast(t('This picture can not be opened. Please take another one.')); close() })
		return () => { on = false; img.current?.close() }
	}, [])
	return <Modal title={t('Move it into place')} onClose={close}><div class="rtv-fit">
		<canvas ref={cv} width={OUT} height={OUT} tabIndex={0} aria-label={t('The picture as it will be seen. Move it with the arrow keys.')} onWheel={(e) => { e.preventDefault(); near(z.current * Math.exp(-e.deltaY / 400)) }}
			onKeyDown={(e) => { const d = ({ ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] } as Record<string, number[]>)[e.key]; if (d) { e.preventDefault(); at.current = { x: at.current.x + d[0], y: at.current.y + d[1] }; paint() } }}
			onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, [e.clientX, e.clientY]) }}
			onPointerMove={(e) => { const p = pts.current, was = p.get(e.pointerId); if (!was) return; const k = OUT / e.currentTarget.getBoundingClientRect().width, other = [...p].find(([id]) => id !== e.pointerId)?.[1]; p.set(e.pointerId, [e.clientX, e.clientY]); if (other) near(z.current * Math.hypot(e.clientX - other[0], e.clientY - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1]))); else { at.current = { x: at.current.x + (e.clientX - was[0]) * k, y: at.current.y + (e.clientY - was[1]) * k }; paint() } }}
			onPointerUp={(e) => pts.current.delete(e.pointerId)} onPointerCancel={(e) => pts.current.delete(e.pointerId)} />
		<label><Icon name="photo" /><input type="range" min="1" max="5" step="0.01" value={zoom} aria-label={t('Closer')} onInput={(e) => near(+e.currentTarget.value)} /></label>
		<footer><button type="button" class="rtv-btn" onClick={close}>{t('Cancel')}</button><button type="button" class="rtv-btn go" disabled={!ready} onClick={() => { setReady(false); cv.current!.toBlob((b) => { if (b) done(b); close() }, 'image/jpeg', 0.92) }}>{t('Take this one')}</button></footer></div></Modal>
}

/** The round button with the picture; a click takes another one. */
export function PickPortrait({ src, set, clear }: { src: string, set: (b: Blob) => void, clear?: () => void }) {
	const [file, setFile] = useState<File | null>(null), up = useRef<HTMLInputElement>(null)
	return <div class="rtv-portrait"><button type="button" class="pick" aria-label={src ? t('Change the picture') : t('Add a picture')} title={src ? t('Change the picture') : t('Add a picture')} onClick={() => up.current?.click()}>{src ? <img src={src} alt="" /> : null}<i><Icon name="camera" /></i></button>
		<span><button type="button" class="rtv-btn s" onClick={() => up.current?.click()}>{src ? t('Change the picture') : t('Add a picture')}</button>{src && clear && <button type="button" class="rtv-btn s" onClick={clear}>{t('Remove it')}</button>}</span>
		<input ref={up} type="file" accept="image/*" hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) setFile(f) }} />{file && <Fit file={file} close={() => setFile(null)} done={set} />}</div>
}
/** The same for a room that exists. */
export const RoomPortrait = ({ token, mark, fresh }: { token: string, mark?: string, fresh: () => Promise<unknown> }) => <PickPortrait src={portrait(token, mark)} set={(b) => attempt(async () => { await setPortrait(token, b); await fresh() })} clear={() => attempt(async () => { await call('DELETE', `/r/${token}/picture`); dispatchEvent(new Event('rtv-chats')); await fresh() })} />
