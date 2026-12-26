import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { Call } from './media/call'
import { clock, t } from './nc'
import { Land, MOST, type Spot } from './realm3d'
import type { RoomConn } from './room'
import type { Place, State } from './types'
import { Icon, toast } from './ui'

const KINDS: Record<Place['kind'], [string, () => string]> = { agreed: ['seal', () => t('Settled')], idea: ['spark', () => t('Being talked about')], open: ['question', () => t('Still open')], risk: ['info', () => t('Danger')] }
const short = (s: string) => { const w = s.trim().split(/\s+/); let o = ''; for (const x of w) { if ((o + ' ' + x).length > 26) break; o = (o + ' ' + x).trim() } return o ? o + (o.length < s.trim().length ? ' …' : '') : s.slice(0, 24) }
/** Without an AI the map is drawn from the topics and from what was noted. */
export function chart(s: State): Place[] {
	// A call that is not written down does not show the map of the one before.
	if (s.realm.places.length && (!s.call || s.call.id === s.speech.callId)) return s.realm.places
	const id = s.call?.id ?? (Math.max(0, ...s.moments.map((m) => m.callId)) || s.speech.callId), out: Place[] = [], of = new Map<number, Place>()
	const put = (p: Omit<Place, 'spot' | 'line' | 'size'> & { size?: number }) => { if (out.length < MOST) { const x = { size: 2, line: 0, ...p, spot: out.length }; out.push(x); return x } }
	for (const p of s.points) { const x = put({ id: 'p' + p.id, name: short(p.title), kind: p.state === 'done' || p.state === 'settled' ? 'agreed' : 'idea', note: p.title, roads: out.length ? [out[out.length - 1].id] : [], size: Math.min(5, 1 + Math.round(p.minutes / 6)) }); if (x) of.set(p.id, x) }
	for (const m of s.moments.filter((m) => m.callId === id && !m.replaced && m.kind !== 'note')) { const p = of.get(m.pointId); if (p) p.size = Math.min(5, p.size + 1); put({ id: 'm' + m.id, name: short(m.body), kind: m.kind === 'question' ? 'open' : m.kind === 'decision' ? 'agreed' : 'idea', note: m.body, roads: p ? [p.id] : [] }) }
	return out
}

/** The map of what is being talked about. It grows while people speak; every place leads back to the words it came from. */
export function Realm({ s, conn, call, close }: { s: State, conn: RoomConn, call?: Call, close: () => void }) {
	const places = useMemo(() => chart(s), [s.realm.places, s.points, s.moments, s.call?.id, s.speech.callId]), cv = useRef<HTMLCanvasElement>(null), land = useRef<Land | null>(null), tags = useRef(new Map<string, HTMLElement>()), [flat, setFlat] = useState(false), [on, setOn] = useState(''), now = useRef(s), root = useRef<HTMLElement>(null), upTo = useRef(0), next = useRef(0), [busy, setBusy] = useState(false), [looked, setLooked] = useState(false)
	const sizes = useRef(new Map<string, [number, number]>())
	now.current = s
	useLayoutEffect(() => { sizes.current.clear() }, [places, on])
	useEffect(() => { const f = () => sizes.current.clear(); window.addEventListener('resize', f); void document.fonts?.ready.then(f); return () => window.removeEventListener('resize', f) }, [])
	const show = (m: Map<string, Spot>) => {
		// Names never cover each other: the ones in front keep their place, the others move up.
		const set: [number, number, number, number][] = []
		// Measured once, all of them before anything moves. In every picture it would lay out the page again and again.
		if (sizes.current.size < tags.current.size) for (const [id, el] of tags.current) sizes.current.set(id, [el.offsetWidth / 2 + 5, el.offsetHeight + 4])
		for (const [id, p] of [...m].sort((a, b) => b[1].y - a[1].y)) {
			const el = tags.current.get(id); if (!el) continue
			const [w, h] = sizes.current.get(id) ?? [0, 0]; let y = p.y
			for (let i = 0; i < 8; i++) { const hit = set.find(([x, b, u, v]) => Math.abs(x - p.x) < w + u && y > b - v && y - h < b); if (!hit) break; y = hit[1] - hit[3] - 1 }
			set.push([p.x, y, w, h]); el.style.transform = `translate(-50%, -100%) translate(${p.x.toFixed(1)}px, ${y.toFixed(1)}px)`; el.style.opacity = String(Math.min(1, p.k * 1.4)); el.style.setProperty('--drop', `${Math.max(0, p.y - y).toFixed(0)}px`)
		}
	}
	useEffect(() => {
		const x = land.current = Land.on(cv.current!, show, () => setFlat(true)); if (!x) setFlat(true)
		root.current?.focus()
		return () => { x?.stop(); land.current = null }
	}, [])
	useEffect(() => { land.current?.set(places) }, [places])
	useEffect(() => { const l = land.current; if (l) { l.focus = places.findIndex((p) => p.id === on); if (on) l.idle = false; l.wake() } }, [on, places])
	// Only an open map is drawn further, and one look serves everybody.
	useEffect(() => {
		const look = async () => {
			const s = now.current, last = s.speech.lines[s.speech.lines.length - 1]?.id ?? 0
			if (!s.realm.can || !conn.member || document.hidden || last <= upTo.current || Date.now() < next.current) return
			upTo.current = last; next.current = Date.now() + 21000 + Math.random() * 5000; setBusy(true)
			try { if ((await conn.api('POST', '/realm')).looked === false) upTo.current = 0; else setLooked(true); await conn.refresh() } catch { next.current = Date.now() + 60000; upTo.current = 0 }
			setBusy(false)
		}
		void look(); const i = setInterval(look, 2000); return () => clearInterval(i)
	}, [])
	useEffect(() => { if (!document.activeElement || document.activeElement === document.body) root.current?.focus() }, [on])
	const drag = useRef<{ x: number, y: number, d: number } | null>(null), hold = useRef(new Map<number, PointerEvent>())
	const span = () => { const [a, b] = [...hold.current.values()]; return a && b ? Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) : 0 }
	const down = (e: PointerEvent) => { cv.current!.setPointerCapture(e.pointerId); hold.current.set(e.pointerId, e); drag.current = { x: e.clientX, y: e.clientY, d: span() } }
	const move = (e: PointerEvent) => {
		const l = land.current, d = drag.current; if (!l || !d || !hold.current.has(e.pointerId)) return
		hold.current.set(e.pointerId, e); l.idle = false
		if (hold.current.size > 1) { const k = span(); if (d.d) zoom(d.d / k); d.d = k } else { l.yaw -= (e.clientX - d.x) * .006; l.pitch = Math.max(.22, Math.min(1.35, l.pitch + (e.clientY - d.y) * .005)) }
		d.x = e.clientX; d.y = e.clientY; l.wake()
	}
	const up = (e: PointerEvent) => { hold.current.delete(e.pointerId); const [r] = hold.current.values(); drag.current = r ? { x: r.clientX, y: r.clientY, d: 0 } : null }
	const zoom = (k: number) => { const l = land.current; if (l) { l.far = Math.max(.5, Math.min(1.7, l.far * k)); l.idle = false; l.wake() } }
	const keys = (e: KeyboardEvent) => {
		const l = land.current
		if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); on ? setOn('') : close(); return }
		if (!l || e.target !== root.current) return
		const turn: Record<string, () => void> = { ArrowLeft: () => { l.yaw -= .15 }, ArrowRight: () => { l.yaw += .15 }, ArrowUp: () => { l.pitch = Math.min(1.35, l.pitch + .08) }, ArrowDown: () => { l.pitch = Math.max(.22, l.pitch - .08) }, '+': () => zoom(.88), '-': () => zoom(1.14) }
		if (turn[e.key]) { e.preventDefault(); e.stopPropagation(); l.idle = false; turn[e.key](); l.wake() }
	}
	const p = places.find((x) => x.id === on), line = p?.line ? s.speech.lines.find((l) => l.id === p.line) : undefined, from = s.call?.startedAt ?? s.speech.lines[0]?.at ?? 0
	const linked = p ? places.filter((q) => q.id !== p.id && (p.roads.includes(q.id) || q.roads.includes(p.id))) : []
	return <section class={'rtv-realm' + (flat ? ' flat' : '')} ref={root} tabIndex={-1} aria-label={t('Map of the realm')} onKeyDown={keys}>
		<canvas ref={cv} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={(e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.08 : .93) }} aria-hidden="true" />
		<header><div><h2>{t('Map of the realm')}</h2><p>{places.length ? (Object.keys(KINDS) as Place['kind'][]).map((k) => { const n = places.filter((x) => x.kind === k).length; return n > 0 && <span key={k} class={k}><i />{KINDS[k][1]()} <b>{n}</b></span> }) : null}</p></div>
			{call && conn.member && places.length > 0 && <button class="rtv-btn s" onClick={() => { call.transport?.send({ k: 'rm' }); toast(t('Everybody gets an invitation to the map.')) }}>{t('Show everyone')}</button>}
			<button class="rtv-ib" aria-label={t('Close the map')} title={t('Close the map')} onClick={close}><Icon name="x" /></button></header>
		<ul class="tags">{places.map((x) => <li key={x.id} class={x.kind + (x.id === on ? ' on' : '')} ref={(el) => { el ? tags.current.set(x.id, el) : tags.current.delete(x.id) }}><button aria-pressed={x.id === on} aria-label={`${x.name}, ${KINDS[x.kind][1]()}`} onClick={() => setOn(x.id === on ? '' : x.id)}><Icon name={KINDS[x.kind][0]} /><span dir="auto">{x.name}</span></button></li>)}</ul>
		{!places.length && <div class="empty"><h3>{t('The sea is still empty')}</h3><p>{!s.realm.can ? t('Add topics, or write down a decision or a question: each one becomes a place.') : s.call && !s.call.transcript ? t('Land rises as soon as the meeting is written down and you start talking.') : busy ? t('Drawing the map …') : looked && s.speech.lines.length ? t('Too little was understood so far for a map. Check your microphone, and talk about something: it becomes land.') : t('Land rises while you talk.')}</p></div>}
		{p && <aside class={p.kind} aria-live="polite"><button class="rtv-ib" aria-label={t('Close')} onClick={() => setOn('')}><Icon name="x" /></button><small>{KINDS[p.kind][1]()}</small><h3 dir="auto">{p.name}</h3>{p.note && p.note !== p.name && <p dir="auto">{p.note}</p>}
			{line && <blockquote dir="auto">{line.body.length > 260 ? line.body.slice(0, 260) + ' …' : line.body}<cite>{line.name}{from > 0 && line.at >= from && ' · ' + clock(line.at - from)}</cite></blockquote>}
			{linked.length > 0 && <div class="roads"><small>{t('Roads lead to')}</small>{linked.map((q) => <button key={q.id} class={q.kind} onClick={() => setOn(q.id)}>{q.name}</button>)}</div>}</aside>}
	</section>
}
/** Outside a call, over everything. */
export function RealmBox(p: { s: State, conn: RoomConn, close: () => void }) {
	const box = useRef<HTMLDialogElement>(null); useEffect(() => { box.current?.showModal() }, [])
	return <dialog class="rtv-realmbox" ref={box} onClose={p.close} onCancel={(e) => { e.preventDefault(); p.close() }}><Realm {...p} /></dialog>
}
