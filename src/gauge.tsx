import { useEffect, useRef, useState } from 'preact/hooks'
import type { Call } from './media/call'
import { n, t } from './nc'
import type { RoomConn } from './room'
import type { Session } from './types'
import { Avatar, Icon, attempt, focus, toast } from './ui'

export interface Gauge { id: string, q: string, a: string, b: string, by: string, pos: Record<string, number> }
const text = (x: unknown, n: number) => (typeof x === 'string' ? x.slice(0, n) : '')

/** Keeps the question and where everybody stands. It lives only in the browsers of this call. */
export function useGauge(call: Call, group: number) {
	const [g, set] = useState<Gauge | null>(null), now = useRef(g), closed = useRef(new Set<string>())
	now.current = g
	const me = call.conn.sid
	const put = (x: Gauge | null) => { now.current = x; set(x) }
	const tell = (x: Gauge) => { call.transport?.send({ k: 'gq', id: x.id, q: x.q, a: x.a, b: x.b, by: x.by }); if (me in x.pos) call.transport?.send({ k: 'gp', id: x.id, v: x.pos[me] }) }
	useEffect(() => {
		const off = [
			call.on('gq', (_, d) => { const id = text(d.id, 40); if (!id || closed.current.has(id)) return; const x = now.current; if (!x || (x.id !== id && x.id < id)) put({ id, q: text(d.q, 200), a: text(d.a, 40), b: text(d.b, 40), by: text(d.by, 60), pos: {} }) }),
			call.on('gp', (from, d) => { const x = now.current; if (x && x.id === d.id && typeof d.v === 'number' && d.v >= 0 && d.v <= 1) put({ ...x, pos: { ...x.pos, [from]: d.v } }) }),
			call.on('gx', (_, d) => { const id = text(d.id, 40); closed.current.add(id); if (now.current?.id === id) put(null) }),
		]
		// Who comes later learns it from everybody who is already here.
		const i = setInterval(() => { if (now.current) tell(now.current) }, 3000)
		return () => { off.forEach((f) => f()); clearInterval(i) }
	}, [call])
	useEffect(() => { put(null) }, [group]) // what a group weighs up stays in the group
	const last = useRef(0), later = useRef(0)
	return { g,
		ask: (q: string, a: string, b: string, by: string) => { const x = { id: Date.now().toString(36) + me.slice(0, 4), q, a, b, by, pos: {} }; put(x); tell(x) },
		move: (v: number) => { const x = now.current; if (!x) return; put({ ...x, pos: { ...x.pos, [me]: v } }); clearTimeout(later.current); const send = () => { last.current = Date.now(); call.transport?.send({ k: 'gp', id: x.id, v }) }; if (Date.now() - last.current > 70) send(); else later.current = window.setTimeout(send, 80) },
		close: () => { const x = now.current; if (!x) return; closed.current.add(x.id); call.transport?.send({ k: 'gx', id: x.id }); put(null) } }
}

const W = 1000, H = 150
/** Everybody pushes a hill where they stand; the landscape shows at a glance whether the room agrees. */
function hills(at: number[]): string {
	if (!at.length) return `M0 ${H}H${W}`
	const y = (x: number) => at.reduce((s, v) => s + Math.exp(-((x - v) ** 2) / 0.0075), 0), top = Math.max(1.6, ...at.map(y))
	let d = `M0 ${H}`
	for (let i = 0; i <= 80; i++) d += `L${(i / 80) * W} ${(H - (y(i / 80) / top) * (H - 14)).toFixed(1)}`
	return d + `L${W} ${H}Z`
}

export function GaugeView({ x, conn, all }: { x: ReturnType<typeof useGauge>, conn: RoomConn, all: Session[] }) {
	const g = x.g!, track = useRef<HTMLDivElement>(null), mine = g.pos[conn.sid]
	const who = all.filter((p) => p.sid in g.pos), at = who.map((p) => g.pos[p.sid]), mean = at.length ? at.reduce((a, b) => a + b, 0) / at.length : 0.5
	// Those who stand close together are stacked, so no face hides another.
	const sorted = [...who].sort((a, b) => g.pos[a.sid] - g.pos[b.sid]), high = new Map<string, number>()
	sorted.forEach((p, i) => { let h = 0; while (sorted.slice(0, i).some((q) => high.get(q.sid) === h && Math.abs(g.pos[q.sid] - g.pos[p.sid]) < 0.055)) h++; high.set(p.sid, h) })
	const drag = (e: PointerEvent) => { if (e.type === 'pointermove' && !(e.buttons & 1)) return; const b = track.current!.getBoundingClientRect(); x.move(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width))) }
	const note = async () => { const r = `${g.q} ${Math.round((1 - mean) * 100)} % ${g.a}, ${Math.round(mean * 100)} % ${g.b} (${n('%n person', '%n people', at.length)})`; if (await attempt(() => conn.act('POST', '/moments', { kind: 'note', body: r }))) { toast(t('It is in the meeting notes.')); x.close() } }
	return <section class="rtv-gauge" aria-label={t('Barometer')}><button class="rtv-ib x" aria-label={t('Close for everybody')} title={t('Close for everybody')} onClick={x.close}><Icon name="x" /></button>
		<small>{t('{name} asks', { name: g.by })}</small><h3>{g.q}</h3>
		<div class="field" ref={track} onPointerDown={(e) => { try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* a synthetic pointer */ } drag(e) }} onPointerMove={drag}>
			<svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="rtv-gg"><stop stop-color="#ff6b5e" /><stop offset=".5" stop-color="#ffc65c" /><stop offset="1" stop-color="#3fd0b4" /></linearGradient></defs><path d={hills(at)} fill="url(#rtv-gg)" style={{ d: `path("${hills(at)}")` } as any} /></svg>
			{at.length > 1 && <i class="mean" style={{ left: `${mean * 100}%` }} />}
			{who.map((p) => <span key={p.sid} class={p.sid === conn.sid ? 'me' : ''} title={p.name} style={{ left: `${g.pos[p.sid] * 100}%`, bottom: `${10 + high.get(p.sid)! * 40}px` }}><Avatar id={p.actor} name={p.name} size={36} /></span>)}
			{mine === undefined && <p>{t('Click where you stand')}</p>}
		</div>
		<input type="range" min={0} max={100} value={Math.round((mine ?? 0.5) * 100)} aria-label={t('Where do you stand?')} aria-valuetext={`${Math.round((mine ?? 0.5) * 100)} % ${g.b}`} onInput={(e) => x.move(+e.currentTarget.value / 100)} />
		<div class="ends"><b>{g.a}</b><span>{t('{a} of {b}', { a: at.length, b: all.length })}</span><b>{g.b}</b></div>
		{conn.member && at.length > 0 && <button class="rtv-btn s" onClick={note}><Icon name="edit" />{t('Into the meeting notes')}</button>}</section>
}

export function GaugeAsk({ ask, close }: { ask: (q: string, a: string, b: string) => void, close: () => void }) {
	const [q, setQ] = useState(''), [a, setA] = useState(t('No')), [b, setB] = useState(t('Yes'))
	return <div class="rtv-round" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}><button class="rtv-ib x" aria-label={t('Close')} onClick={close}><Icon name="x" /></button><h3>{t('Barometer')}</h3><p>{t('Everybody places their own face between two poles and may move at any time. You see live where the room stands.')}</p>
		<form onSubmit={(e) => { e.preventDefault(); if (q.trim()) { ask(q.trim(), a.trim() || t('No'), b.trim() || t('Yes')); close() } }}><input ref={focus} value={q} maxLength={200} placeholder={t('Your question')} aria-label={t('Your question')} onInput={(e) => setQ(e.currentTarget.value)} /><button class="rtv-btn go" disabled={!q.trim()}>{t('Ask')}</button></form>
		<div class="poles"><input value={a} maxLength={40} aria-label={t('Left pole')} onInput={(e) => setA(e.currentTarget.value)} /><span>↔</span><input value={b} maxLength={40} aria-label={t('Right pole')} onInput={(e) => setB(e.currentTarget.value)} /></div></div>
}
