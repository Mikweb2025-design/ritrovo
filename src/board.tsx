import { useEffect, useMemo, useState } from 'preact/hooks'
import { still } from './gl'
import { store, type Call } from './media/call'
import { t } from './nc'
import type { RoomConn } from './room'
import type { Session } from './types'
import { toast } from './ui'

/** Everybody sees the same board: all places are counted in 1600 x 900, however big the window is. */
export const W = 1600, H = 900, NOTE = 240
export const MOST = 3000, HARD = 12000, POINTS = 400, SLOT = 95, BUCKETS = 64
export const DRAWN = ['pen', 'mark', 'arrow', 'rect', 'round'] as const
export type Drawn = typeof DRAWN[number]
/**
 * One thing on the board. The version (v, w) decides which state of it counts, so the order in which messages arrive does not matter.
 * `i` id, `v` when it was last changed, `w` by which browser, `o` its place in the pile, `c` colour, `p` points as x, y, thickness,
 * `x` text, `b` who wrote it, `f` 1: goes on from the piece before, 2: goes on in the next. A long stroke is made of pieces id_0, id_1 …
 */
export interface Obj { i: string, v: number, w: string, k: Drawn | 'note' | 'gone', o: number, c: number, p: number[], x: string, b: string, f: number }
export type Live = Pick<Obj, 'i' | 'o' | 'c' | 'p' | 'f'> & { k: Drawn, seen: number, at: number }
export interface Step { tag: unknown, l: { i: string, was: Obj | null, v: number }[] }

const hash = (s: string) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193); return h ^ (h >>> 15) }
export const base = (i: string) => i.split('_')[0]
export const later = (a: Obj, b: Obj) => a.o - b.o || (a.i < b.i ? -1 : a.i > b.i ? 1 : 0)
export const int = (x: unknown, lo: number, hi: number): x is number => Number.isSafeInteger(x) && (x as number) >= lo && (x as number) <= hi
export const round = (k: string) => k === 'pen' || k === 'mark'
const spots = (p: unknown, most: number): p is number[] => Array.isArray(p) && p.length % 3 === 0 && p.length <= most * 3 && p.every((x, n) => int(x, 0, n % 3 === 0 ? W : n % 3 === 1 ? H : 99))
const gone = (o: Obj): Obj => ({ i: o.i, v: o.v, w: o.w, k: 'gone', o: 0, c: 0, p: [], x: '', b: '', f: 0 })
const pack = (o: Obj) => (o.k === 'gone' ? { i: o.i, v: o.v, w: o.w, k: o.k } : { i: o.i, v: o.v, w: o.w, k: o.k, o: o.o, c: o.c, p: o.p, ...(o.k === 'note' ? { x: o.x, b: o.b } : {}), ...(o.f ? { f: o.f } : {}) })
/** What comes from others is only taken over when every part of it makes sense. */
export function clean(d: any, limit: number): Obj | null {
	if (!d || typeof d !== 'object' || typeof d.i !== 'string' || !/^[a-z0-9]{4,24}(_\d{1,4})?$/.test(d.i) || !int(d.v, 1, limit) || typeof d.w !== 'string' || !/^[a-z0-9]{1,8}$/.test(d.w)) return null
	if (d.k === 'gone') return gone(d)
	if ((d.k !== 'note' && !DRAWN.includes(d.k)) || !int(d.o, 1, d.v) || !int(d.c, 0, 5) || !spots(d.p, POINTS)) return null
	const many = d.p.length / 3
	if (round(d.k) ? !many : many !== (d.k === 'note' ? 1 : 2)) return null
	const note = d.k === 'note'
	return { i: d.i, v: d.v, w: d.w, k: d.k, o: d.o, c: d.c, p: d.p, x: note && typeof d.x === 'string' ? d.x.slice(0, 300) : '', b: note && typeof d.b === 'string' ? d.b.slice(0, 60) : '', f: int(d.f, 0, 3) ? d.f : 0 }
}

/**
 * The board itself. It lives in the browsers of this call: everybody holds all of it and tells every few seconds how theirs looks (a checksum).
 * Who sees a difference asks for the parts that differ, so late comers and lost messages are the same case.
 */
export class Ink {
	all = new Map<string, Obj>()
	/** Everything up to here was wiped away. */
	wiped = 0
	/** When somebody last put the board in front of everyone, and which of these moments this browser has followed. */
	shown = 0; followed = 0
	open = false
	slate = 0; private slateAt = 0
	lives = new Map<string, Live>()
	mine: Live | null = null
	hands = new Map<string, { x: number, y: number, at: number }>()
	beams = new Map<string, { x: number, y: number, at: number }[]>()
	viewers = new Map<string, { at: number, open: boolean }>()
	steps: Step[] = []
	alive = 0
	onOpen: (from: string) => void = () => {}
	/** Something finished has changed; without arguments everything has. */
	onInk: (was?: Obj | null, now?: Obj) => void = () => {}
	/** What moves right now: strokes being drawn, hands, lasers. */
	onAir: () => void = () => {}
	onBar: () => void = () => {}
	private sums = new Int32Array(BUCKETS)
	private last = 0; private timer = 0; private sentAt = 0; private off = false
	private hot = new Set<string>(); private cold = new Set<string>()
	private tell = false; private ask = ''; private askedAt = 0; private filledAt = 0; private changedAt = 0; private odd = 0; private jam = false
	private hand: number[] | null = null; private beam: number[] = []; private sent = 0; private dropped = false
	constructor(private call: Call, public group: number) {}

	private get w() { return (hash(this.call.conn.sid) >>> 0).toString(36) }
	private wall() { return Math.round(this.call.conn.now() * 1000) }
	/** Always later than anything seen so far. */
	tick() { return this.last = Math.max(this.wall(), this.last + 1) }
	private get limit() { return Math.max(this.wall(), this.last) + 36e5 }
	newId() { return this.tick().toString(36) + this.w }
	get full() { return this.alive >= MOST || this.all.size >= HARD * 0.75 }

	reset(group: number) {
		clearTimeout(this.timer); this.timer = 0; this.group = group
		this.all.clear(); this.sums.fill(0); this.lives.clear(); this.hands.clear(); this.beams.clear(); this.viewers.clear(); this.hot.clear(); this.cold.clear()
		this.steps = []; this.mine = this.hand = null; this.beam = []; this.alive = this.wiped = this.shown = this.followed = this.slate = this.slateAt = this.askedAt = this.filledAt = this.odd = 0
		this.tell = this.jam = this.open = false; this.ask = ''; this.onInk(); this.onBar()
	}
	stop() { this.off = true; clearTimeout(this.timer) }
	start() { this.off = false; this.timer = 0 }

	private mix(o: Obj) { this.sums[(hash(o.i) >>> 0) % BUCKETS] ^= hash(`${o.i}|${o.v}|${o.w}`) }
	digest() { return (hash(this.sums.join()) >>> 0).toString(36) }
	/** Takes a state over when it is newer than the one known. Doing it twice changes nothing. */
	private take(o: Obj) {
		if (o.v <= this.wiped) return false
		const was = this.all.get(o.i) ?? null, more = +(o.k !== 'gone') - +(!!was && was.k !== 'gone')
		if (was && (o.v < was.v || (o.v === was.v && o.w <= was.w))) return false
		if ((!was && this.all.size >= HARD) || (more > 0 && this.alive >= MOST * 1.1)) { this.jam = true; return false }
		if (was) this.mix(was)
		this.all.set(o.i, o); this.mix(o); this.alive += more; this.last = Math.max(this.last, o.v); this.changedAt = Date.now()
		for (const [sid, l] of this.lives) if (l.i === o.i) this.lives.delete(sid)
		this.onInk(was, o)
		return true
	}
	private wipe(at: number) {
		if (at <= this.wiped) return false
		this.wiped = at; this.last = Math.max(this.last, at); this.jam = false; this.changedAt = Date.now()
		for (const [i, o] of this.all) if (o.v <= at) { this.mix(o); this.all.delete(i); if (o.k !== 'gone') this.alive-- }
		this.onInk()
		return true
	}

	/** The own changes. Those with the same tag are one step for undo. */
	write(l: Obj[], tag: unknown) {
		if (!l.length) return
		const top = this.steps[this.steps.length - 1], g: Step = top?.tag === tag ? top : { tag, l: [] }
		if (g !== top) this.steps = [...this.steps.slice(-99), g]
		for (const o of l) {
			const was = this.all.get(o.i) ?? null, now = { ...o, v: this.tick(), w: this.w }
			if (!this.take(now)) continue
			const e = g.l.find((x) => x.i === o.i)
			if (e) e.v = now.v; else g.l.push({ i: o.i, was, v: now.v })
			this.hot.add(o.i)
		}
		this.later(); this.onBar()
	}
	erase(l: Obj[], tag: unknown) { this.write(l.map(gone), tag) }
	forget(tag: unknown) { this.steps = this.steps.filter((s) => s.tag !== tag); this.onBar() }
	/** Takes back the last own step that still stands; what others have changed since stays theirs. */
	undo() {
		for (let s = this.steps.pop(); s; s = this.steps.pop()) {
			let did = false
			for (const e of s.l) {
				const cur = this.all.get(e.i)
				if (e.v ? !cur || cur.v !== e.v || cur.w !== this.w : !!cur) continue
				const old = e.was, v = this.tick()
				if (!this.take({ ...(old ?? gone(cur!)), v, w: this.w })) continue
				this.hot.add(e.i); did = true
				if (old) for (const x of this.steps) for (const y of x.l) if (y.i === e.i && y.v === old.v) y.v = v
			}
			if (did) break
		}
		this.later(); this.onBar()
	}
	clear() {
		const l = [...this.all.values()].filter((o) => o.k !== 'gone').map((was) => ({ i: was.i, was, v: 0 }))
		if (l.length) this.steps = [...this.steps.slice(-99), { tag: {}, l }]
		this.wipe(this.tick()); this.say(); this.onBar()
	}
	turn() { this.slate = 1 - this.slate; this.slateAt = this.tick(); this.say(); this.onInk(); this.onBar() }
	show() {
		if (this.open) return
		// Whoever closed the board is not called back as long as others still look at it.
		if (!this.shown || ![...this.viewers.values()].some((v) => v.open && Date.now() - v.at < 9000)) this.shown = this.tick()
		this.followed = this.shown; this.open = true; this.say()
	}
	hide() { if (!this.open) return; this.open = false; this.lift(); this.say() }

	/** The own hand: a point of the stroke, the eraser or the laser. */
	at(x: number, y: number, beam = false) {
		this.hand = [x, y]; if (beam) { this.beam.push(x, y); if (this.beam.length > 80) this.beam.splice(0, 2); this.shine(this.call.conn.sid, x, y) }
		this.later(); this.onAir()
	}
	begin(k: Drawn, c: number, p: number[]) { const o = this.tick(); this.mine = { i: o.toString(36) + this.w + (round(k) ? '_0' : ''), o, k, c, p, f: 0, seen: 0, at: 0 }; this.sent = 0; this.later(); this.onAir() }
	/** The stroke goes on. When a piece is full it is finished and the next begins where it ends. */
	draw(p: number[], tag: unknown) {
		const m = this.mine
		if (!m) return
		m.p.push(...p)
		if (m.p.length >= POINTS * 3) {
			const [i, part] = m.i.split('_')
			this.finish(m.f | 2, tag)
			if (+part < 9000) this.mine = { ...m, i: `${i}_${+part + 1}`, p: m.p.slice(-3), f: 1 }
			this.sent = 0
		}
		this.later(); this.onAir()
	}
	private finish(f: number, tag: unknown) { const m = this.mine!; this.mine = null; this.write([{ i: m.i, v: 0, w: '', k: m.k, o: m.o, c: m.c, p: m.p.slice(0, POINTS * 3), x: '', b: '', f }], tag) }
	lift(tag?: unknown) { if (this.mine) this.finish(this.mine.f, tag ?? {}); this.sent = 0; this.onAir() }
	/** Only a tap, not a shape: the others must not keep its beginning. */
	drop() { this.mine = null; this.dropped = true; this.sent = 0; this.later(); this.onAir() }
	private shine(sid: string, x: number, y: number) { const l = this.beams.get(sid) ?? []; l.push({ x, y, at: performance.now() }); this.beams.set(sid, still() ? l.slice(-1) : l.slice(-300)) }

	/** All that waits goes out together, ten times a second at most. */
	private later(ms = 0) { if (!this.timer && !this.off) this.timer = window.setTimeout(() => this.flush(), Math.max(ms, SLOT - (Date.now() - this.sentAt), 0)) }
	private say() { this.tell = true; this.later() }
	private flush() {
		this.timer = 0
		const line = this.call.transport
		if (!line || this.call.group !== this.group) { this.later(400); return }
		if (!line.remotes.size) { this.hot.clear(); this.cold.clear(); this.tell = false; this.ask = ''; this.hand = null; this.beam = []; return }
		this.sentAt = Date.now()
		if (this.tell) {
			this.tell = false
			line.send({ k: 'bh', t: this.shown, o: +this.open, f: this.slate, u: this.slateAt, c: this.wiped, h: this.digest(), b: +(this.hot.size + this.cold.size > 0) })
		} else if (this.ask) {
			line.send({ k: 'bq', to: this.ask, h: this.all.size ? [...this.sums].map((x) => (x >>> 0).toString(36)).join() : '' }); this.ask = ''; this.askedAt = Date.now()
		} else {
			const l: object[] = []; let size = 0, old = false
			for (const q of [this.hot, this.cold]) for (const i of q) {
				const o = this.all.get(i)
				if (o) { const s = JSON.stringify(pack(o)).length + (o.x.length + o.b.length) * 2; if (l.length && size + s > 5400) break; size += s; l.push(pack(o)); if (q === this.cold) old = true }
				q.delete(i)
			}
			const m = this.mine, d: Record<string, unknown> = { k: 'bm' }
			if (l.length) { d.l = l; if (old) d.r = 1 }
			if (m) {
				const from = round(m.k) ? this.sent : 0, p = m.p.slice(from * 3, (from + 120) * 3)
				if (p.length) { d.s = { i: m.i, o: m.o, k: m.k, c: m.c, f: m.f, n: from, p }; this.sent = from + p.length / 3 }
			}
			if (this.dropped && !m) d.s = 0
			if (this.hand) d.c = this.hand
			if (this.beam.length) d.z = this.beam
			this.hand = null; this.beam = []; this.dropped = false
			if (Object.keys(d).length > 1) line.send(d)
		}
		if (this.tell || this.ask || this.hot.size || this.cold.size || (this.mine && round(this.mine.k) && this.sent * 3 < this.mine.p.length)) this.later()
	}

	/** Every few seconds. */
	beat() {
		const now = Date.now()
		for (const [sid, v] of this.viewers) if (now - v.at > 9000) { this.viewers.delete(sid); this.onBar() }
		for (const [sid, l] of this.lives) if (now - l.at > 20000 || !this.here(sid)) { this.lives.delete(sid); this.onAir() }
		if (this.shown || this.all.size || this.wiped) this.say()
	}
	private here(sid: string) { const s = this.call.conn.sessions.find((x) => x.sid === sid); return !s || (s.inCall && (s.group ?? 0) === this.group) }
	/** Between two groups nothing may slip from one into the other. */
	private mind(from: string) { return this.call.group === this.group && this.here(from) }

	heard(from: string, d: any) {
		if (!this.mind(from)) return
		const now = Date.now(), limit = this.limit, v = this.viewers.get(from), look = !!d.o
		this.viewers.set(from, { at: now, open: look }); if ((v?.open ?? false) !== look) this.onBar()
		if (int(d.c, 1, limit) && this.wipe(d.c)) this.onBar()
		if (int(d.u, 1, limit) && (d.f === 0 || d.f === 1) && (d.u > this.slateAt || (d.u === this.slateAt && d.f > this.slate))) { this.slateAt = d.u; this.last = Math.max(this.last, d.u); if (this.slate !== d.f) { this.slate = d.f; this.onInk(); this.onBar() } }
		if (int(d.t, 1, limit)) {
			this.shown = Math.max(this.shown, d.t); this.last = Math.max(this.last, d.t)
			if (look && d.t > this.followed) { this.followed = d.t; if (!this.open) { this.open = true; this.say(); this.onOpen(from) } }
		}
		if (this.wiped && !(d.c >= this.wiped)) { this.say(); return } // has not heard yet that all was wiped away
		if (d.b || this.jam || typeof d.h !== 'string') return
		if (d.h === this.digest()) { this.odd = 0; return }
		this.odd++
		// While somebody draws two boards never look quite the same; what is on its way needs no asking.
		if (this.hot.size || this.cold.size || (this.all.size && now - this.changedAt < 1200 && this.odd < 6)) return
		if (now - this.askedAt < 5000 || now - this.filledAt < 1500) return
		this.askedAt = now; this.ask = from; this.later()
	}
	asked(from: string, d: any) {
		if (!this.mind(from) || d.to !== this.call.conn.sid || typeof d.h !== 'string' || d.h.length > 1000) return
		const theirs = d.h ? d.h.split(',').map((x: string) => parseInt(x, 36) | 0) : null
		for (const i of this.all.keys()) { const b = (hash(i) >>> 0) % BUCKETS; if (!theirs || theirs[b] !== this.sums[b]) this.cold.add(i) }
		this.later()
	}
	got(from: string, d: any) {
		if (!this.mind(from)) return
		const limit = this.limit
		if (Array.isArray(d.l)) { if (d.r) this.filledAt = Date.now(); for (const x of d.l.slice(0, 200)) { const o = clean(x, limit); if (o) this.take(o) } }
		const s = d.s
		if (s === 0 && this.lives.delete(from)) this.onAir()
		if (s && typeof s === 'object' && DRAWN.includes(s.k) && spots(s.p, POINTS) && s.p.length && int(s.n, 0, POINTS)) {
			const o = clean({ ...s, v: s.o, w: 'x', p: round(s.k) ? [0, 0, 0] : s.p }, limit), l = this.lives.get(from)
			if (o && !this.all.has(o.i)) {
				const on = l && l.i === o.i && round(s.k) && s.n > 0
				if (on) { l.p.length = Math.min(l.p.length, s.n * 3); if (l.p.length + s.p.length <= POINTS * 3) l.p.push(...s.p); l.at = Date.now() }
				else this.lives.set(from, { i: o.i, o: o.o, k: s.k, c: o.c, f: o.f, p: [...s.p], seen: 0, at: Date.now() })
			}
		}
		if (Array.isArray(d.c) && int(d.c[0], 0, W) && int(d.c[1], 0, H)) this.hands.set(from, { x: d.c[0], y: d.c[1], at: Date.now() })
		if (Array.isArray(d.z)) for (let n = 0; n + 1 < Math.min(d.z.length, 82); n += 2) if (int(d.z[n], 0, W) && int(d.z[n + 1], 0, H)) this.shine(from, d.z[n], d.z[n + 1])
		if (s || d.c || d.z) this.onAir()
	}
}

export function useBoard(call: Call, group: number) {
	const ink = useMemo(() => new Ink(call, group), [call]), [open, set] = useState(false)
	useEffect(() => {
		ink.start()
		ink.onOpen = (from) => { set(true); const who = call.conn.sessions.find((s) => s.sid === from)?.name; if (who) toast(t('{name} opened the board', { name: who })) }
		const off = [call.on('bh', (f, d) => ink.heard(f, d)), call.on('bq', (f, d) => ink.asked(f, d)), call.on('bm', (f, d) => ink.got(f, d))], i = setInterval(() => ink.beat(), 3000)
		return () => { off.forEach((f) => f()); clearInterval(i); ink.stop() }
	}, [ink])
	useEffect(() => { ink.reset(group); set(false) }, [ink, group]) // what a group draws stays in the group
	return { open, ink, show: () => { ink.show(); set(true) }, hide: () => { ink.hide(); set(false) } }
}
