import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { n, t } from './nc'
import type { RoomConn } from './room'
import { RoundTable, enamel, type TableProps } from './table'
import type { State } from './types'
import { CREST, EYE, project, SEAT, TILT, type Hall3D } from './scene'
import { Avatar, Icon } from './ui'

const ENAMEL = ['#1d6354', '#a02437', '#3a4bb0']
/** A room as a small round table: its topics are the places, as wide as their minutes. */
export function Token({ points, hue, live, size = 58, pic }: { pic?: string, points: { minutes: number, state: string }[], hue: number, live?: boolean, size?: number }) {
	const [lost, setLost] = useState('')
	const open = points.filter((p) => p.state === 'open' || p.state === 'active'), sum = open.reduce((a, p) => a + p.minutes, 0)
	let at = 0
	const parts = open.flatMap((p, i) => { const a = at / sum * 360; at += p.minutes; const b = at / sum * 360; return open.length > 1 ? [`#e5b45f ${a}deg ${a + 5}deg`, `${ENAMEL[enamel(i, open.length)]} ${a + 5}deg ${b}deg`] : [`${ENAMEL[0]} 0deg 360deg`] })
	if (pic && pic !== lost) return <i class={`rtv-token pic${live ? ' live' : ''}`} style={{ '--s': size + 'px' } as any} aria-hidden="true"><img src={pic} alt="" loading="lazy" onError={() => setLost(pic)} /></i>
	return <i class={`rtv-token h${hue}${live ? ' live' : ''}`} style={{ '--s': size + 'px', ...(parts.length ? { '--top': `conic-gradient(${parts.join()})` } : {}) } as any} aria-hidden="true" />
}

/**
 * The round table as a thing in a room, painted by scene.ts. The topics lie on it as real text, seen through the same camera,
 * and whatever is given as children stands where `at` says. Without a graphics card a simpler table is drawn with style sheets.
 */
export function Table3D({ hall, children, ...table }: { hall: Hall3D, children?: ComponentChildren } & Omit<TableProps, 'height' | 'stage'>) {
	const canvas = useRef<HTMLCanvasElement>(null), [flat, setFlat] = useState(false), size = 2 * (hall.R + 12)
	return <div class={'rtv-t3' + (flat ? ' flat' : '')} style={{ '--tilt': `${TILT}rad`, '--eye': EYE * hall.R + 'px', '--r': hall.R + 'px' } as any}>
		<canvas ref={canvas} aria-hidden="true" />
		<div class="plane" style={{ left: hall.x - size / 2 + 'px', top: hall.y - size / 2 + 'px', width: size + 'px', height: size + 'px' }}>{flat && [6, 5, 4, 3, 2, 1].map((k) => <i key={k} class={'slab' + (k === 6 || k === 1 ? ' gilt' : '')} style={{ transform: `translateZ(${-k * hall.R / 60}px)` }} />)}
			<RoundTable {...table} height={size} stage={{ canvas, hall, flat: () => setFlat(true) }} /></div>
		{!flat && [-1, 1].map((i) => <i key={i} class="flame" style={{ left: hall.x + i * 1.72 * hall.R * FLAME.k + 'px', top: hall.y + FLAME.y * hall.R + 'px' }} />)}
		{children}
	</div>
}
const FLAME = project(0, 1.72, 0.42)

/** The hall: the table with its topics in the middle, and everybody who belongs to the room on a throne around it. */
export function Hall({ conn, s, picked, pick, people, talk }: { conn: RoomConn, s: State, picked?: number, pick: (id: number) => void, people: () => void, talk: () => void }) {
	const box = useRef<HTMLDivElement>(null), [b, setB] = useState({ w: 0, h: 0 })
	useEffect(() => { const o = new ResizeObserver(([e]) => setB({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(box.current!); return () => o.disconnect() }, [])
	const small = b.w < 520, most = 13
	const R = Math.max(86, Math.min(b.w / (small ? 3.3 : 3.6), b.h / 2.5)), hall = { x: b.w / 2, y: Math.max(R * 1.03, b.h * 0.42), R }
	const here = new Map(conn.sessions.filter((x) => x.admitted).map((x) => [x.actor, x.inCall]))
	const all = [...s.members].sort((a, b) => +(b.id === s.me.id) - +(a.id === s.me.id)).map((m) => ({ id: m.id, name: m.name, out: false })).concat(s.outside.filter((g) => g.id !== s.me.id).map((g) => ({ id: g.id, name: g.name, out: true }))), shown = all.slice(0, most), rest = all.length - shown.length
	const open = s.points.filter((p) => p.state === 'open'), empty = !s.points.some((p) => p.state === 'open' || p.state === 'active')
	const invite = rest > 0 || (conn.member && s.room.state === 'open')
	// I sit at the front and the others follow around the table; a small round still sits at a full table
	const sitting = shown.length + +invite, count = sitting >= 6 ? sitting : sitting * Math.ceil(6 / Math.max(1, sitting)) || 6, turn = Math.PI
	const last = [...s.messages].reverse().find((m) => m.kind !== 'system' && !m.deleted)
	const seats = shown.map((m) => {
		const done = open.length > 0 && open.every((q) => q.stances.some((z) => z.id === m.id && z.stance)), on = here.has(m.id), inCall = !!here.get(m.id)
		return { m, done, on, inCall, state: inCall ? 3 : done ? 2 : on ? 1 : 0, say: `${m.id === s.me.id ? t('You') : m.name}: ${inCall ? t('in the call') : done ? t('has answered every topic') : on && m.out ? t('is here') : m.out ? t('has accepted') : open.length ? t('has not answered yet') : on ? t('is here') : t('is away')}` }
	})
	const place = (i: number) => i * Math.floor(count / Math.max(1, sitting))
	const state = Array(count).fill(4) as number[]; seats.forEach((x, i) => { state[place(i)] = x.state })
	const spot = (i: number) => { const p = project(turn + place(i) / count * Math.PI * 2, SEAT, CREST); return { x: hall.x + p.x * R, y: hall.y + p.y * R, d: R * (small ? 0.31 : 0.27) * p.k } }
	return <section class="rtv-hall" ref={box}>
		{b.w > 0 && <Table3D hall={{ ...hall, seats: count, turn, state }} points={s.points} members={s.members} picked={picked} onPick={pick}>
			{empty && <p class="bare" style={{ left: hall.x + 'px', top: hall.y + 'px', width: R * 1.1 + 'px' }}>{s.points.length ? t('Every topic is done.') : t('The table is empty. Add what you want to talk about.')}</p>}
			{seats.map(({ m, done, on, inCall, say }, i) => { const p = spot(i); return <button key={m.id} class={'seat' + (done ? ' done' : '') + (inCall ? ' call' : on ? ' here' : '')} style={{ left: p.x + 'px', top: p.y + 'px' }} aria-label={say} title={say} onClick={people}><Avatar id={m.out ? '' : m.id} name={m.name} size={Math.round(p.d)} />{done && <span class="tick"><Icon name="check" /></span>}<em>{m.id === s.me.id ? t('You') : m.name.split(' ')[0]}</em></button> })}
			{invite && (() => { const p = spot(shown.length), say = rest > 0 ? n('%n more person', '%n more people', rest) : t('Invite somebody'); return <button class="seat free" style={{ left: p.x + 'px', top: p.y + 'px' }} aria-label={say} title={say} onClick={people}><b style={{ width: p.d + 'px', height: p.d + 'px' }}>{rest > 0 ? '+' + rest : '+'}</b></button> })()}
		</Table3D>}
		{last && <button class="last" onClick={talk}><Icon name="chat" /><span><b>{last.name}</b> {last.kind === 'file' ? last.meta?.name ?? t('File') : last.body}</span><em>{t('Conversation')}</em></button>}
	</section>
}

/** The same hall without people, for the start page. */
export function Showroom({ points, onPick }: Pick<TableProps, 'points' | 'onPick'>) {
	const box = useRef<HTMLDivElement>(null), [b, setB] = useState({ w: 0, h: 0 })
	useEffect(() => { const o = new ResizeObserver(([e]) => setB({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(box.current!); return () => o.disconnect() }, [])
	const R = Math.min(b.w / 3, b.h / 2.35)
	return <div class="rtv-showroom" ref={box}>{b.w > 0 && <Table3D hall={{ x: b.w * 0.55, y: b.h * 0.44, R, seats: 8, turn: 0, state: Array(8).fill(0) }} points={points} onPick={onPick} />}</div>
}
