import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { inLine } from './line'
import { n, t, when } from './nc'
import type { RoomConn } from './room'
import type { Message } from './types'
import { Icon, attempt, explain, toast } from './ui'
import { bytes, touch } from './parcels'

const mime = (m: Message) => String(m.meta?.mime ?? '')
export const isFilm = (m: Message) => mime(m).startsWith('video/')
/** A photo or a film from somebody's hand; the recording of a call is something else. */
export const isPic = (m: Message) => m.kind === 'file' && !m.deleted && (/^image\/(?!svg)/.test(mime(m)) || (isFilm(m) && !m.meta?.call))
/** Pictures that were sent together: the first one shows them all, the others keep quiet. */
export function albums(all: Message[]) {
	const by = new Map<string, Message[]>(), lead = new Map<number, Message[]>(), rest = new Set<number>()
	for (const m of all) if (isPic(m) && m.meta?.album) { const k = m.actor + m.meta.album + m.thread; by.has(k) ? by.get(k)!.push(m) : by.set(k, [m]) }
	for (const l of by.values()) { l.sort((a, b) => a.meta.n - b.meta.n); const first = all.find((m) => l.includes(m))!; lead.set(first.id, l); for (const m of l) if (m !== first) rest.add(m.id) }
	return { lead, rest }
}

/** The small picture. It is fetched when it comes into view, and only once. */
function useThumb(m: Message, conn: RoomConn) {
	const own = conn.freight.get(m.id)?.src || conn.local.get(m.id) || '', [src, set] = useState(own), [bad, setBad] = useState(false), box = useRef<any>(null)
	useEffect(() => {
		if (own) { set(own); return }
		if (m.id < 0) return
		let on = true
		const o = new IntersectionObserver((e) => {
			if (!e.some((x) => x.isIntersecting)) return
			o.disconnect()
			inLine(() => box.current, () => conn.fetch(`/files/${m.id}/preview`).then((r) => r.blob())).then((b) => { const known = conn.local.get(m.id), u = known ?? URL.createObjectURL(b); conn.local.set(m.id, u); if (on) set(u) }).catch(() => { if (on) setBad(true) })
		}, { root: box.current?.closest('.log, .scroll, .strip') ?? null, rootMargin: '600px' }) // a margin counts only around the thing that scrolls
		if (box.current) o.observe(box.current)
		return () => { on = false; o.disconnect() }
	}, [m.id, own])
	return { src, bad, box }
}

/** How far it is, and the way to stop it or try again. */
export function Travel({ m, conn, all }: { m: Message, conn: RoomConn, all?: Message[] }) {
	const bad = m.meta?.bad as string, part = m.meta?.part ?? 0
	return <span class={'rtv-way' + (bad ? ' bad' : '')} role="status">
		{bad ? <button type="button" class="again" onClick={(e) => { e.stopPropagation(); for (const x of all ?? [m]) if (x.meta?.bad) conn.ship(x.id) }}><Icon name="again" />{t('Again')}</button> : <i class="upring" style={{ '--p': `${Math.round(part * 100)}%` }} role="progressbar" aria-valuenow={Math.round(part * 100)} aria-label={m.body} />}
		<button type="button" class="stop" aria-label={t('Do not send')} title={bad ? explain({ key: bad }) : t('Do not send')} onClick={(e) => { e.stopPropagation(); conn.drop(m.id) }}><Icon name="x" /></button></span>
}

function Tile({ m, conn, open, more, one, all }: { all: Message[], m: Message, conn: RoomConn, open: () => void, more: number, one: boolean }) {
	const { src, bad, box } = useThumb(m, conn), own = isFilm(m) && (m.id < 0 || conn.own.has(m.id)), [clip, setClip] = useState(false)
	const { w, h } = m.meta ?? {}, sized = one && w > 0 && h > 0
	return <div ref={box} id={one ? undefined : 'm' + m.id} class={'t' + (bad ? ' none' : '')} style={sized ? { aspectRatio: String(Math.max(0.6, Math.min(2.4, w / h))), width: `min(100%, ${Math.round(Math.min(360, 400 * Math.max(0.6, w / h)))}px)` } : undefined}>
		<button type="button" class="see" aria-label={more ? n('%n more picture', '%n more pictures', more) : t('Open {name}', { name: m.body })} onClick={open} disabled={m.id < 0}>
			{src && (own || clip ? <video src={src + '#t=0.1'} muted playsInline preload="metadata" /> : <img src={src} alt={m.body} onError={() => isFilm(m) && setClip(true)} />)}
			{bad && <span class="nm"><Icon name={isFilm(m) ? 'play' : 'photo'} />{m.body}</span>}
			{isFilm(m) && !more && !bad && <i class="play"><Icon name="play" /></i>}{more > 0 && m.id > 0 && <b class="more">+{more}</b>}</button>
		{m.id < 0 && <Travel m={m} conn={conn} all={all} />}</div>
}

/** One picture as it is, several as a wall. */
export function Pics({ list, conn }: { list: Message[], conn: RoomConn }) {
	const [at, setAt] = useState(0), show = (list.length > 4 ? [...list.filter((m) => m.meta?.bad), ...list.filter((m) => !m.meta?.bad)] : list).slice(0, 4) // what went wrong is never hidden behind the others
	return <><div class={'rtv-pics n' + show.length}>{show.map((m, i) => <Tile all={list} key={conn.keys.get(m.id) ?? m.id} m={m} conn={conn} one={list.length === 1} more={i === 3 && list.length > 4 ? list.length - 3 : 0} open={() => setAt(m.id)} />)}</div>
		{at > 0 && <Light conn={conn} start={at} own={list} close={() => setAt(0)} />}</>
}

async function whole(conn: RoomConn, m: Message, far?: (p: number) => void, stop?: AbortSignal): Promise<Blob> {
	const r = await conn.fetch(`/files/${m.id}`, stop), all = +(r.headers.get('Content-Length') ?? 0) || m.meta?.size || 0, parts: Uint8Array<ArrayBuffer>[] = [], rd = r.body!.getReader()
	for (let got = 0; ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (all) far?.(Math.min(1, got / all)) }
	return new Blob(parts, { type: mime(m) })
}

function Sheet({ m, conn, zoomed }: { m: Message, conn: RoomConn, zoomed: (z: boolean) => void }) {
	const [src, setSrc] = useState(conn.local.get(m.id) ?? ''), [far, setFar] = useState(0), [sharp, setSharp] = useState(false), [bad, setBad] = useState(false), el = useRef<HTMLDivElement>(null), film = isFilm(m), mine = film && conn.own.has(m.id), [go, setGo] = useState(!film || mine || (m.meta?.size ?? 0) < 6e7)
	useEffect(() => {
		if (!go) return
		if (mine) { setSharp(true); return }
		let on = true, u = ''
		const stop = new AbortController()
		const get = film || mime(m) === 'image/gif' ? whole(conn, m, (p) => on && setFar(p), stop.signal) : conn.fetch(`/files/${m.id}/preview?size=2048`, stop.signal).then((r) => r.blob()).catch(() => whole(conn, m, undefined, stop.signal))
		get.then((b) => { if (!on) return; u = URL.createObjectURL(b); setSrc(u); setSharp(true) }).catch(() => { if (on) setBad(true) })
		return () => { on = false; stop.abort(); if (u) setTimeout(() => URL.revokeObjectURL(u), 500) }
	}, [m.id, go])
	// Two fingers, a double tap or the wheel come closer.
	const z = useRef({ k: 1, x: 0, y: 0 }), pts = useRef(new Map<number, [number, number]>()), tap = useRef(0)
	const place = (k: number, x: number, y: number) => { const b = el.current!, i = b.querySelector('img'); if (!i) return; k = Math.max(1, Math.min(6, k)); const mx = i.offsetWidth * (k - 1) / 2, my = i.offsetHeight * (k - 1) / 2; z.current = { k, x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) }; i.style.transform = `translate(${z.current.x}px, ${z.current.y}px) scale(${k})`; zoomed(k > 1.01) }
	return <div class="sheet" ref={el} onWheel={(e) => { if (film) return; e.preventDefault(); place(z.current.k * Math.exp(-e.deltaY / 300), z.current.x, z.current.y) }}
		onPointerDown={(e) => { if (film) return; pts.current.set(e.pointerId, [e.clientX, e.clientY]); if (pts.current.size === 1) { const now = Date.now(); if (now - tap.current < 300) { tap.current = 0; const r = el.current!.getBoundingClientRect(); z.current.k > 1 ? place(1, 0, 0) : place(2.5, (r.left + r.width / 2 - e.clientX) * 1.5, (r.top + r.height / 2 - e.clientY) * 1.5) } else tap.current = now } }}
		onPointerMove={(e) => { const p = pts.current, was = p.get(e.pointerId); if (!was || film) return; const { k, x, y } = z.current, other = [...p].find(([id]) => id !== e.pointerId)?.[1]; if (other) { const d = Math.hypot(e.clientX - other[0], e.clientY - other[1]) / Math.max(1, Math.hypot(was[0] - other[0], was[1] - other[1])); place(k * d, x, y) } else if (k > 1) place(k, x + e.clientX - was[0], y + e.clientY - was[1]); p.set(e.pointerId, [e.clientX, e.clientY]) }}
		onPointerUp={(e) => pts.current.delete(e.pointerId)} onPointerCancel={(e) => pts.current.delete(e.pointerId)}>
		{bad ? <p>{t('This file can not be opened any more. It may have been moved or deleted.')}</p> : !go ? <button class="load" onClick={() => setGo(true)}><Icon name="play" />{t('Play')} · {bytes(m.meta?.size ?? 0)}</button> : film ? (sharp ? <video src={src} controls autoplay playsInline /> : <div class="get"><i class="upring" style={{ '--p': `${Math.round(far * 100)}%` }} /><small>{bytes((m.meta?.size ?? 0) * far)} / {bytes(m.meta?.size ?? 0)}</small></div>) : src ? <img src={src} alt={m.body} draggable={false} class={sharp ? '' : 'soft'} /> : <div class="get"><i class="spin" /></div>}</div>
}

/** All pictures of the conversation, one at a time, as large as the screen. */
export function Light({ conn, start, own, close }: { conn: RoomConn, start: number, own: Message[], close: () => void }) {
	const [all] = useState(() => { const seen = new Map<number, Message>(); for (const m of [...conn.older, ...(conn.state?.messages ?? []), ...own]) if (isPic(m) && m.id > 0) seen.set(m.id, m); return [...seen.values()].sort((a, b) => a.id - b.id) })
	const [i, setI] = useState(() => Math.max(0, all.findIndex((m) => m.id === start))), box = useRef<HTMLDialogElement>(null), zoom = useRef(false), from = useRef<[number, number] | null>(null), bar = useRef<HTMLDivElement>(null), [busy, setBusy] = useState(false)
	const m = all[i], step = (d: number) => setI((x) => Math.max(0, Math.min(all.length - 1, x + d))), end = useRef(close); end.current = close
	useEffect(() => { const d = box.current!; d.showModal(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end.current() } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && (e.target as Element).tagName !== 'VIDEO') { e.preventDefault(); e.stopPropagation(); step(e.key === 'ArrowLeft' ? -1 : 1) } }; addEventListener('keydown', k, true); return () => { removeEventListener('keydown', k, true); d.close() } }, [])
	useLayoutEffect(() => { zoom.current = false; bar.current?.querySelector('[aria-current=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [i])
	const save = () => attempt(async () => {
		setBusy(true)
		try {
			const f = new File([await whole(conn, m)], m.body, { type: mime(m) })
			// On a phone the sheet of the system offers the photo album and every other app.
			if (touch() && navigator.canShare?.({ files: [f] })) { try { await navigator.share({ files: [f] }); return } catch (e) { if ((e as Error).name === 'AbortError') return } }
			const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = m.body; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 8000)
		} finally { setBusy(false) }
	})
	if (!m) return null
	return <dialog class="rtv-light" ref={box} aria-label={m.body} onCancel={(e) => { e.preventDefault(); close() }}>
		<header><span><b>{m.name}</b><small>{when(m.at)}{all.length > 1 && ` · ${i + 1} / ${all.length}`}</small></span>
			<button aria-label={touch() ? t('Save or pass on') : t('Download')} title={touch() ? t('Save or pass on') : t('Download')} disabled={busy} onClick={save}>{busy ? <i class="spin" /> : <Icon name="down" />}</button><button aria-label={t('Close')} title={t('Close')} onClick={close}><Icon name="x" /></button></header>
		<main onClick={(e) => { if (e.target === e.currentTarget) close() }} onPointerDownCapture={(e) => { from.current = e.isPrimary && !zoom.current ? [e.clientX, e.clientY] : null }} onPointerUpCapture={(e) => { const f = from.current; from.current = null; if (!f || zoom.current || (e.target as Element).tagName === 'VIDEO') return; const dx = e.clientX - f[0], dy = e.clientY - f[1]; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1); else if (dy > 110 && dy > Math.abs(dx) * 1.5) close() }}>
			<Sheet key={m.id} m={m} conn={conn} zoomed={(x) => { zoom.current = x; if (x) from.current = null }} />
			{i > 0 && <button class="prev" aria-label={t('Previous picture')} onClick={() => step(-1)}><Icon name="back" /></button>}{i < all.length - 1 && <button class="next" aria-label={t('Next picture')} onClick={() => step(1)}><Icon name="back" /></button>}</main>
		{all.length > 1 && <div class="strip" ref={bar}>{all.map((x, k) => (Math.abs(k - i) < 30 ? <Snap key={x.id} m={x} conn={conn} on={k === i} go={() => setI(k)} /> : null))}</div>}
	</dialog>
}
export function Snap({ m, conn, on, go }: { m: Message, conn: RoomConn, on: boolean, go: () => void }) {
	const { src, box } = useThumb(m, conn), [clip, setClip] = useState(false)
	return <button ref={box} aria-current={on} aria-label={m.body} onClick={go}>{src ? clip ? <video src={src + '#t=0.1'} muted playsInline preload="metadata" /> : <img src={src} alt="" onError={() => setClip(true)} /> : <Icon name={isFilm(m) ? 'play' : 'photo'} />}</button>
}
