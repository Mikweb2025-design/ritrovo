import type { ComponentChildren } from 'preact'
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import seen from './banquet.json'
import { asset, clock, t } from './nc'
import { Avatar, Icon } from './ui'

/* The round table of a call, seen from one's own seat. Room, table and chairs are pictures made with tests/store/round.py;
   banquet.json says where in them the back of each chair is, one's own frame and the wood that is free for words. */
type P = [number, number]
export type Quad = [P, P, P, P]
interface Hall { w: number, h: number, seats: Quad[], spare?: Quad[], mine: Quad, words: Quad }
const HALLS = seen as unknown as Record<string, Hall>
/** Chairs in the pictures: held wide, and upright on a telephone. */
const WIDE = [1, 2, 3, 4, 5, 6, 7, 9], TALL = [1, 2]
/** Of the table top `words` covers, in radii: half its width, half its depth, its middle towards the others. */
const INK = { w: 0.52, h: 0.28, y: 0.04 }

/** The projection that takes the corners of a rectangle w by h to four points, as a matrix in rows. */
export function warp(w: number, h: number, [a, b, c, d]: Quad): number[] {
	const x1 = b[0] - c[0], y1 = b[1] - c[1], x2 = d[0] - c[0], y2 = d[1] - c[1], x3 = a[0] - b[0] + c[0] - d[0], y3 = a[1] - b[1] + c[1] - d[1], q = x1 * y2 - x2 * y1 || 1e-9, g = (x3 * y2 - x2 * y3) / q, i = (x1 * y3 - x3 * y1) / q
	return [(b[0] - a[0] + g * b[0]) / w, (d[0] - a[0] + i * d[0]) / h, a[0], (b[1] - a[1] + g * b[1]) / w, (d[1] - a[1] + i * d[1]) / h, a[1], g / w, i / h, 1]
}
export const put = (m: number[], x: number, y: number): P => { const k = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / k, (m[3] * x + m[4] * y + m[5]) / k] }
export function back(m: number[]): number[] {
	const [a, b, c, d, e, f, g, h, i] = m
	return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d]
}
const css = (m: number[]) => `matrix3d(${[m[0], m[3], 0, m[6], m[1], m[4], 0, m[7], 0, 0, 1, 0, m[2], m[5], 0, m[8]].map((v) => +v.toFixed(8)).join(',')})`

export interface Place { x: number, y: number, w: number, h: number, on: string, quad: Quad }
export interface Round { spare: Place[], name: string, x: number, y: number, w: number, h: number, places: Place[], top: number[], r: number, near: number }

/** Where everybody sits in a room of w by h; `me` is one's own number. Null when there are more people than chairs. */
export function round(n: number, me: number, w: number, h: number): Round | null {
	const tall = w < h * 0.9, others = Math.max(1, n - 1), size = (tall ? TALL : WIDE).find((x) => x >= others)
	if (!size || w < 60 || h < 60) return null
	const name = size + (tall ? 'p' : ''), hall = HALLS[name]
	if (!hall) return null
	const px = (q: Quad) => q.map(([x, y]) => [x * hall.w, y * hall.h]) as Quad, all = [...hall.seats, hall.mine].map(px).flat(), edge = hall.w * 0.018
	const l = Math.min(...all.map((p) => p[0])) - edge, r = Math.max(...all.map((p) => p[0])) + edge, t = Math.min(...all.map((p) => p[1])) - edge * 2.4, b = Math.max(...all.map((p) => p[1])) + edge
	const k = Math.min(w / (r - l), h / (b - t)), W = hall.w * k, H = hall.h * k, x = w / 2 - (l + r) / 2 * k, y = h / 2 - (t + b) / 2 * k
	const at = (q: Quad) => q.map(([u, v]) => [x + u * W, y + v * H]) as Quad
	const place = (q: Quad): Place => { const a = at(q), long = (i: number, j: number) => Math.hypot(a[i][0] - a[j][0], a[i][1] - a[j][1]), pw = Math.max(40, (long(0, 1) + long(3, 2)) / 2), ph = pw * 0.75, m = put(warp(1, 1, a), 0.5, 0.5); return { x: m[0], y: m[1], w: pw, h: ph, on: css(warp(pw, ph, a)), quad: a } }
	let seat = 0; const mine = place(hall.mine), places = Array.from({ length: n }, (_, i) => (i === me ? mine : place(hall.seats[seat++])))
	// the table top as a square of two radii, its middle at (rad, rad), its lower edge at me
	const rad = 400, ink = warp(2 * INK.w * rad, 2 * INK.h * rad, at(hall.words)), ox = rad * (1 - INK.w), oy = rad * (1 - INK.y - INK.h)
	const top = [ink[0], ink[1], ink[2] - ink[0] * ox - ink[1] * oy, ink[3], ink[4], ink[5] - ink[3] * ox - ink[4] * oy, ink[6], ink[7], ink[8] - ink[6] * ox - ink[7] * oy]
	const spare = (hall.spare ?? []).map(place).filter((p) => p.x - p.w * 0.34 > 0 && p.x + p.w * 0.34 < w)
	return { spare, name, x, y, w: W, h: H, places, top, r: rad, near: put(back(top), mine.x, Math.min(mine.quad[0][1], mine.quad[1][1]) - mine.h * 0.16)[1] }
}
/** How far the sword turns until it points at somebody; it is drawn pointing at me. */
export const pointing = (at: Round, i: number) => { const q = at.places[i].quad, [x, y] = put(back(at.top), (q[2][0] + q[3][0]) / 2, (q[2][1] + q[3][1]) / 2); return Math.atan2(at.r - x, y - at.r) * 180 / Math.PI }
const on = (p: Place) => ({ width: `${p.w}px`, height: `${p.h}px`, '--w': `${p.w}px`, zIndex: Math.round(p.w), transform: p.on }) as any
export const seatStyle = (at: Round, i: number) => on(at.places[i])
/** The empty chairs carry the faces of those who are missing. A touch calls them. */
export const Empty = ({ at, who, call }: { at: Round, who: { id: string, name: string }[], call: (id: string) => void }) => <>{at.spare.slice(0, who.length).map((p, i) => <button key={who[i].id} class="rtv-empty" style={on(p)} onClick={() => call(who[i].id)} aria-label={t('Call {name}', { name: who[i].name })}><Avatar id={who[i].id} name={who[i].name} size={90} /><b>{who[i].name}</b><span><Icon name="horn" />{t('Call')}</span></button>)}</>

/** The picture of the hall behind the call. When the company changes, the next one fades in over the last. */
export function Banquet({ at, room }: { at: Round, room: { current: HTMLElement | null } }) {
	const [off, setOff] = useState({ x: 0, y: 0 }), [shown, setShown] = useState<string[]>([]), last = useRef(at), old = useRef<Round | null>(null)
	if (last.current.name !== at.name && shown.includes(last.current.name)) old.current = last.current
	last.current = at
	useEffect(() => { const e = room.current; if (e && (e.offsetLeft !== off.x || e.offsetTop !== off.y)) setOff({ x: e.offsetLeft, y: e.offsetTop }) })
	const pic = (r: Round, on: boolean) => <img key={r.name} class={on ? 'on' : ''} src={asset(`img/hall/${r.name}.jpg`)} alt="" onLoad={() => setShown((x) => [...x.filter((n) => n !== r.name), r.name])} style={{ left: `${r.x + off.x}px`, top: `${r.y + off.y}px`, width: `${r.w}px`, height: `${r.h}px` }} />
	const here = shown.includes(at.name)
	return <div class="rtv-hall3" aria-hidden="true">{here && <img class="far" src={asset(`img/hall/${at.name}.jpg`)} alt="" />}{old.current && old.current.name !== at.name && pic(old.current, !here)}{pic(at, here)}</div>
}

let pen: CanvasRenderingContext2D | null = null
const wide = (s: string) => { pen ??= document.createElement('canvas').getContext('2d')!; pen.font = '720 100px Bricolage, sans-serif'; return pen.measureText(s).width / 100 }
/** A title in one or two lines, whichever can be larger in a field of w by h. `up` stretches letters that lie down. */
function letters(title: string, w: number, h: number, up: number) {
	const parts = title.trim().split(/\s+/), ways = [[title.trim()], ...parts.slice(1).map((_, i) => [parts.slice(0, i + 1).join(' '), parts.slice(i + 1).join(' ')])]
	return ways.map((lines) => ({ lines, px: Math.min(w / Math.max(...lines.map(wide)), h / (lines.length * 1.04 * up), 96) })).reduce((a, b) => (b.px > a.px * 1.08 ? b : a))
}
/** What lies on the wood: the topic with its time, or the sword. */
export function TableTop({ at, title, left, ruled, children }: { at: Round, title: string, left?: number, ruled: boolean, children?: ComponentChildren }) {
	const [face, setFace] = useState(false), up = 1.8, r = at.r, far = r * 0.44, near = Math.max(far + r * 0.30, Math.min(at.near, r * 1.36)), clockH = left === undefined ? 0 : 0.30
	const w = useMemo(() => letters(title, r * 0.98, (near - far) * (1 - clockH), up), [title, near, clockH, face])
	useEffect(() => { document.fonts?.load('720 100px Bricolage', title).then(() => setFace(true), () => {}) }, [])
	return <div class={'tbl' + (ruled ? ' ruled' : '')} aria-hidden="true" style={{ width: `${2 * r}px`, height: `${2 * r}px`, '--r': `${r}px`, '--mid': `${(far + near) / 2}px`, transform: css(at.top) } as any}>
		{children}
		<div class="top" style={{ top: `${(far + near) / 2}px`, '--px': `${w.px}px`, '--clock': `${Math.min(w.px * 0.72, (near - far) * clockH / up)}px`, '--up': up } as any}>
			<b>{w.lines.map((x) => <span key={x}>{x}</span>)}</b>{left !== undefined && <em class={left < 0 ? 'late' : ''}>{clock(left)}</em>}</div>
	</div>
}
