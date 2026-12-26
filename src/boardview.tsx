import { useEffect, useMemo, useReducer, useRef, useState } from 'preact/hooks'
import { BUCKETS, DRAWN, H, HARD, Ink, MOST, NOTE, POINTS, SLOT, W, base, int, later, round, type Drawn, type Live, type Obj, type Step, type useBoard } from './board'
import { still } from './gl'
import { hueOf } from './logic'
import { store, type Call } from './media/call'
import { t } from './nc'
import type { RoomConn } from './room'
import type { Session } from './types'
import { Avatar, Icon, attempt, covered, toast } from './ui'

/* ---------- drawing ---------- */

const INKS = [['#262a4f', '#e2483d', '#d98300', '#1d9364', '#2b74d8', '#8a4bd0'], ['#f6f2e6', '#ff9c90', '#ffdb80', '#9fe8b8', '#9fd0ff', '#d9b8ff']]
const PAPERS = ['#fff1a8', '#ffc6bb', '#ffd592', '#c6edcd', '#c4e0ff', '#e2d0ff']
const HANDS = ['#a596ff', '#3fe0d0', '#ff8398', '#6bb4ff', '#e59aff', '#86e89d']
type G = CanvasRenderingContext2D
type Box = [number, number, number, number]
const sheet = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const }

const chalks = new Map<string, CanvasPattern>()
/** Chalk leaves the grain of the slate free. */
function chalk(g: G, ink: string) {
	let p = chalks.get(ink)
	if (!p) {
		const [c, x] = sheet(160, 160)
		x.fillStyle = ink; x.fillRect(0, 0, 160, 160); x.globalCompositeOperation = 'destination-out'
		for (let i = 0; i < 3400; i++) { x.globalAlpha = 0.35 + Math.random() * 0.6; x.fillRect(Math.random() * 160, Math.random() * 160, 0.6 + Math.random() * 1.3, 0.6 + Math.random() * 1.1) }
		chalks.set(ink, p = g.createPattern(c, 'repeat')!)
	}
	return p
}
function ground(g: G, slate: number) {
	if (slate) {
		const d = g.createLinearGradient(0, 0, W, H); d.addColorStop(0, '#2c3a40'); d.addColorStop(0.5, '#243136'); d.addColorStop(1, '#1c272c'); g.fillStyle = d; g.fillRect(0, 0, W, H)
		// Where a sponge went over it.
		for (const [x, y, r] of [[360, 250, 420], [1180, 620, 520], [900, 140, 330]]) { const s = g.createRadialGradient(x, y, 0, x, y, r); s.addColorStop(0, '#ffffff0d'); s.addColorStop(1, '#ffffff00'); g.fillStyle = s; g.fillRect(0, 0, W, H) }
	} else {
		g.fillStyle = '#fcf9f1'; g.fillRect(0, 0, W, H); g.fillStyle = '#262a4f1f'; g.beginPath()
		for (let y = 50; y < H; y += 50) for (let x = 50; x < W; x += 50) { g.moveTo(x + 1.6, y); g.arc(x, y, 1.6, 0, 7) }
		g.fill()
	}
}

/** `upTo` shows only the beginning, so that what arrives in portions still flows. */
function trace(g: G, o: Pick<Obj, 'k' | 'c' | 'p' | 'f'>, slate: number, upTo = o.p.length / 3, live = false) {
	const p = o.p, L = Math.min(upTo, p.length / 3) - 1, ink = INKS[slate][o.c], X = (i: number) => p[i * 3], Y = (i: number) => p[i * 3 + 1]
	if (L < 0) return
	g.save(); g.lineJoin = g.lineCap = 'round'; g.strokeStyle = g.fillStyle = slate && o.k !== 'mark' ? chalk(g, ink) : ink
	if (o.k === 'pen') {
		const way = [0]; for (let i = 1; i <= L; i++) way.push(way[i - 1] + Math.hypot(X(i) - X(i - 1), Y(i) - Y(i - 1)))
		// Thin where the pen touches down and where it leaves.
		const wide = (i: number) => (slate ? 8 : 6.6) * (0.42 + 0.85 * p[i * 3 + 2] / 99) * (o.f & 1 ? 1 : Math.min(1, 0.4 + way[i] / 34)) * (live || o.f & 2 ? 1 : Math.min(1, 0.3 + (way[L] - way[i]) / 40))
		if (way[L] < 3) { g.beginPath(); g.arc(X(0), Y(0), slate ? 5 : 4.2, 0, 7); g.fill() } else {
			let now = wide(0); g.lineWidth = now; g.beginPath(); g.moveTo(X(0), Y(0))
			for (let i = 1; i <= L; i++) {
				const mx = i === L ? X(i) : (X(i) + X(i + 1)) / 2, my = i === L ? Y(i) : (Y(i) + Y(i + 1)) / 2
				g.quadraticCurveTo(X(i), Y(i), mx, my)
				const w = wide(i); if (Math.abs(w - now) > 0.3 && i < L) { g.stroke(); now = w; g.lineWidth = w; g.beginPath(); g.moveTo(mx, my) }
			}
			g.stroke()
		}
	} else if (o.k === 'mark') {
		g.globalAlpha = slate ? 0.32 : 0.36; g.lineWidth = 26; g.lineCap = 'butt'; g.beginPath()
		if (L < 1 || (L < 3 && Math.hypot(X(L) - X(0), Y(L) - Y(0)) < 4)) { g.arc(X(0), Y(0), 13, 0, 7); g.fill() } else {
			g.moveTo(X(0), Y(0)); for (let i = 1; i < L; i++) g.quadraticCurveTo(X(i), Y(i), (X(i) + X(i + 1)) / 2, (Y(i) + Y(i + 1)) / 2)
			g.lineTo(X(L), Y(L)); g.stroke()
		}
	} else if (L > 0) {
		const x = X(0), y = Y(0), a = X(1), b = Y(1); g.lineWidth = 5; g.beginPath()
		if (o.k === 'rect') g.roundRect(Math.min(x, a), Math.min(y, b), Math.abs(a - x), Math.abs(b - y), Math.min(12, Math.abs(a - x) / 2, Math.abs(b - y) / 2))
		else if (o.k === 'round') g.ellipse((x + a) / 2, (y + b) / 2, Math.abs(a - x) / 2, Math.abs(b - y) / 2, 0, 0, 7)
		else { const r = Math.atan2(b - y, a - x), h = Math.min(30, Math.hypot(a - x, b - y) * 0.6); g.moveTo(x, y); g.lineTo(a, b); g.moveTo(a - h * Math.cos(r - 0.5), b - h * Math.sin(r - 0.5)); g.lineTo(a, b); g.lineTo(a - h * Math.cos(r + 0.5), b - h * Math.sin(r + 0.5)) }
		g.stroke()
	}
	g.restore()
}

const boxes = new WeakMap<number[], Box>()
function box(o: Obj): Box {
	let b = boxes.get(o.p)
	if (!b) { b = [W, H, 0, 0]; for (let i = 0; i < o.p.length; i += 3) { b[0] = Math.min(b[0], o.p[i] - 32); b[1] = Math.min(b[1], o.p[i + 1] - 32); b[2] = Math.max(b[2], o.p[i] + 32); b[3] = Math.max(b[3], o.p[i + 1] + 32) } boxes.set(o.p, b) }
	return b
}
const meet = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
const join = (a: Box | null, b: Box): Box => (a ? [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])] : b)
/** Does the eraser touch it here? */
export function hit(o: Obj, x: number, y: number, r = 14): boolean {
	const p = o.p
	if (o.k === 'gone') return false
	if (o.k === 'note') return x > p[0] && x < p[0] + NOTE && y > p[1] && y < p[1] + NOTE
	if (!meet(box(o), [x - r, y - r, x + r, y + r])) return false
	let l: number[] = []
	if (round(o.k)) for (let i = 0; i < p.length; i += 3) l.push(p[i], p[i + 1])
	else if (o.k === 'arrow') l = [p[0], p[1], p[3], p[4]]
	else if (o.k === 'rect') l = [p[0], p[1], p[3], p[1], p[3], p[4], p[0], p[4], p[0], p[1]]
	else for (let i = 0; i <= 36; i++) l.push((p[0] + p[3]) / 2 + Math.cos(i * Math.PI / 18) * (p[3] - p[0]) / 2, (p[1] + p[4]) / 2 + Math.sin(i * Math.PI / 18) * (p[4] - p[1]) / 2)
	const reach = r + (o.k === 'mark' ? 13 : 3)
	if (l.length === 2) return Math.hypot(l[0] - x, l[1] - y) < reach
	for (let i = 0; i + 3 < l.length; i += 2) {
		const dx = l[i + 2] - l[i], dy = l[i + 3] - l[i + 1], k = Math.max(0, Math.min(1, ((x - l[i]) * dx + (y - l[i + 1]) * dy) / (dx * dx + dy * dy || 1)))
		if (Math.hypot(l[i] + dx * k - x, l[i + 1] + dy * k - y) < reach) return true
	}
	return false
}

/** Short notes are written large. */
const letters = (s: string) => Math.round(Math.max(13, Math.min(28, Math.sqrt(38000 / Math.max(1, s.length + (s.split('\n').length - 1) * 12)))) * 2) / 2
function paper(g: G, o: Obj) {
	const [x, y] = o.p, size = letters(o.x), room = NOTE - 36
	g.save(); g.shadowColor = '#0005'; g.shadowBlur = 22; g.shadowOffsetY = 8; g.fillStyle = PAPERS[o.c]; g.beginPath(); g.roundRect(x, y, NOTE, NOTE, 6); g.fill(); g.restore()
	g.save(); g.beginPath(); g.rect(x, y, NOTE, NOTE); g.clip(); g.fillStyle = '#262a4f'; g.textBaseline = 'top'; g.font = `550 ${size}px Bricolage, sans-serif`
	const rows: string[] = []
	for (const para of o.x.split('\n')) {
		let row = ''
		for (const word of para.split(/(?<=\s)/)) {
			if (row && g.measureText((row + word).trimEnd()).width > room) { rows.push(row); row = '' }
			for (const ch of word) { if (row && g.measureText((row + ch).trimEnd()).width > room) { rows.push(row); row = '' } row += ch }
		}
		rows.push(row)
	}
	rows.slice(0, Math.floor((NOTE - 48) / (size * 1.25))).forEach((r, i) => g.fillText(r, x + 18, y + 16 + i * size * 1.25 + size * 0.12))
	g.globalAlpha = 0.6; g.font = '500 13px Bricolage, sans-serif'; g.fillText(o.b, x + 18, y + NOTE - 26); g.restore()
}

async function picture(ink: Ink): Promise<Blob> {
	await Promise.all(['550 20px', '500 13px'].map((f) => document.fonts.load(`${f} Bricolage`).catch(() => {})))
	const [c, g] = sheet(1920, 1080), all = [...ink.all.values()].sort(later)
	g.scale(1.2, 1.2); ground(g, ink.slate)
	for (const o of all) if (o.k !== 'note' && o.k !== 'gone') trace(g, o, ink.slate)
	for (const o of all) if (o.k === 'note') paper(g, o)
	return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/png'))
}

/** The board for a recording: what is finished is kept as a picture, what moves is drawn on top each time. */
export function mural(ink: Ink) {
	const [c, g] = sheet(W, H); let was = '', at = 0
	return (to: G, x: number, y: number, w: number) => {
		const now = `${ink.digest()}${ink.slate}`, k = w / W, t0 = performance.now()
		if (now !== was && t0 - at > 250) {
			was = now; at = t0
			const all = [...ink.all.values()].sort(later)
			ground(g, ink.slate); for (const o of all) if (o.k !== 'note' && o.k !== 'gone') trace(g, o, ink.slate)
			for (const o of all) if (o.k === 'note') paper(g, o)
		}
		to.drawImage(c, x, y, w, w * H / W)
		to.translate(x, y); to.scale(k, k)
		for (const l of [...ink.lives.values(), ...(ink.mine ? [ink.mine] : [])]) trace(to, l, ink.slate, undefined, true)
		for (const l of ink.beams.values()) { const p = l.filter((q) => t0 - q.at < 700); if (p.length > 1) { to.save(); to.strokeStyle = '#ff5a4d'; to.lineWidth = 7; to.lineCap = to.lineJoin = 'round'; to.beginPath(); p.forEach((q, i) => (i ? to.lineTo(q.x, q.y) : to.moveTo(q.x, q.y))); to.stroke(); to.restore() } }
	}
}

/** Keeps three canvases: the ground, what is finished, and what moves. Paints only when something has changed, and only there. */
function painter(ink: Ink, conn: RoomConn, back: HTMLCanvasElement, done: HTMLCanvasElement, air: HTMLCanvasElement) {
	const gb = back.getContext('2d')!, gd = done.getContext('2d')!, ga = air.getContext('2d')!
	let raf = 0, timer = 0, s = 1, whole = true, patch: Box | null = null, fresh: Obj[] = [], top: Obj | null = null, busy = false
	const ask = () => { if (!raf) raf = requestAnimationFrame(paint) }
	const pile = () => [...ink.all.values()].filter((o) => o.k !== 'gone' && o.k !== 'note').sort(later)
	const finished = () => {
		if (whole) {
			for (const [c, g] of [[back, gb], [done, gd]] as const) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, c.width, c.height); g.setTransform(s, 0, 0, s, 0, 0) }
			ground(gb, ink.slate); const l = pile(); for (const o of l) trace(gd, o, ink.slate); top = l[l.length - 1] ?? null
		} else if (patch) {
			for (const o of fresh) patch = join(patch, box(o))
			// On whole pixels, or a seam would stay around the patch.
			const x = Math.floor(patch[0] * s), y = Math.floor(patch[1] * s), w = Math.ceil(patch[2] * s) - x, h = Math.ceil(patch[3] * s) - y, area: Box = [x / s, y / s, (x + w) / s, (y + h) / s], l = pile()
			gd.save(); gd.setTransform(1, 0, 0, 1, 0, 0); gd.beginPath(); gd.rect(x, y, w, h); gd.clip(); gd.clearRect(x, y, w, h); gd.setTransform(s, 0, 0, s, 0, 0)
			for (const o of l) if (meet(box(o), area)) trace(gd, o, ink.slate)
			gd.restore(); top = l[l.length - 1] ?? null
		} else for (const o of fresh) trace(gd, o, ink.slate)
		whole = false; patch = null; fresh = []
	}
	const paint = () => {
		raf = 0; clearTimeout(timer)
		if (whole || patch || fresh.length) finished()
		const g = ga, now = Date.now(), t0 = performance.now(), calm = still(); let run = false
		if (busy || ink.mine || ink.lives.size || ink.hands.size || ink.beams.size) { g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, air.width, air.height); g.setTransform(s, 0, 0, s, 0, 0) }
		busy = !!(ink.mine || ink.lives.size || ink.hands.size || ink.beams.size)
		for (const [sid, l] of ink.lives) {
			const all = l.p.length / 3
			// Ten messages a second, but the line grows with every picture.
			if (round(l.k) && !calm) { l.seen = Math.min(all, l.seen + Math.max(0.5, (all - l.seen) * 0.2)); if (l.seen < all) run = true } else l.seen = all
			trace(g, l, ink.slate, Math.ceil(l.seen), true)
			const h = ink.hands.get(sid), n = Math.ceil(l.seen) - 1; if (h && n >= 0 && round(l.k)) { h.x = l.p[n * 3]; h.y = l.p[n * 3 + 1] }
		}
		if (ink.mine) trace(g, ink.mine, ink.slate, undefined, true)
		for (const [sid, l] of ink.beams) {
			const pts = l.filter((p) => t0 - p.at < 1000)
			if (!pts.length) { ink.beams.delete(sid); run = true; continue }
			ink.beams.set(sid, pts); run = true
			g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = g.shadowColor = '#ff4d3d'; g.shadowBlur = 16 * s
			for (let i = 1; i < pts.length; i++) { const k = 1 - (t0 - pts[i].at) / 1000, a = pts[i - 1], b = pts[i]; if (b.at - a.at > 250) continue; g.globalAlpha = k; g.lineWidth = 2 + 7 * k; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke() }
			const p = pts[pts.length - 1]; g.globalAlpha = 1 - (t0 - p.at) / 1000; g.beginPath(); g.arc(p.x, p.y, 8, 0, 7); g.fill(); g.restore()
		}
		for (const [sid, h] of ink.hands) {
			const who = conn.sessions.find((x) => x.sid === sid)
			if (now - h.at > 1300 || !who) { ink.hands.delete(sid); run = true; continue }
			const u = 1 / Math.max(0.55, Math.min(1.1, s / Math.min(2, devicePixelRatio || 1))), name = who.name.length > 24 ? who.name.slice(0, 23) + '…' : who.name
			g.save(); g.globalAlpha = Math.min(1, (1300 - now + h.at) / 250); g.translate(h.x, h.y); g.scale(u, u); g.font = '600 14px Bricolage, sans-serif'
			const w = g.measureText(name).width + 18, left = h.x + (w + 22) * u > W ? -w - 10 : 12, up = h.y + 40 * u > H ? -36 : 12
			g.fillStyle = HANDS[hueOf(who.actor.startsWith('guest:') ? who.name : who.actor)]; g.shadowColor = '#0006'; g.shadowBlur = 8 * s
			g.beginPath(); g.arc(0, 0, 5, 0, 7); g.roundRect(left, up, w, 24, 12); g.fill(); g.shadowBlur = 0; g.fillStyle = '#12142b'; g.fillText(name, left + 9, up + 17); g.restore()
		}
		if (run) ask(); else if (ink.hands.size) timer = window.setTimeout(ask, 120)
	}
	ink.onAir = ask
	return {
		size: (w: number) => { const d = Math.min(2, devicePixelRatio || 1), pw = Math.round(w * d), ph = Math.round(w * d * H / W); for (const c of [back, done, air]) { c.width = pw; c.height = ph } s = pw / W; whole = true; ask() },
		change: (was?: Obj | null, now?: Obj) => {
			if (!now) { whole = true; fresh = []; ask(); return }
			const old = was && was.k !== 'gone' && was.k !== 'note' ? was : null, alive = now.k !== 'gone' && now.k !== 'note'
			if (alive && !old && (!top || later(now, top) > 0)) { fresh.push(now); top = now } else { if (old) patch = join(patch, box(old)); if (alive) patch = join(patch, box(now)) }
			ask()
		},
		stop: () => { cancelAnimationFrame(raf); clearTimeout(timer); ink.onAir = () => {} },
	}
}

/* ---------- the view ---------- */

type Tool = Drawn | 'rub' | 'note' | 'laser'
const PICS: Record<Tool | 'undo' | 'slate', string> = {
	pen: 'M4 20l1-4L16.500 4.500l3 3L8 19ZM14 7l3 3', mark: 'M9 14 17.500 4l4 3.500L13 17l-4.500.500ZM8.500 14.500 6 18l4-.700M3 21h12', rub: 'M8.500 19 3.500 14a1.500 1.500 0 0 1 0-2L12 3.500a1.500 1.500 0 0 1 2 0l6 6a1.500 1.500 0 0 1 0 2L12.500 19ZM8 8l8 8M8.500 19.500H21',
	note: 'M4 4h16v10l-6 6H4ZM14 20v-6h6M8 9h8M8 12.500h4', arrow: 'M4 20 20 4M10 4h10v10', rect: 'M3.500 6h17v12h-17Z', round: 'M12 19c5 0 9-3.100 9-7s-4-7-9-7-9 3.100-9 7 4 7 9 7Z',
	laser: 'M3 21 12 12M14.500 9.500a2 2 0 1 0-.1.100M15 3v2.500M21 9h-2.500M19.500 4.500 17.800 6.200M9.500 5l1.300 1.700M19 14.500l-1.700-1.300', undo: 'M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3', slate: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 3v18M12 7l6.500-1M12 11.500h9M12 16l7 1.500',
}
const Pic = ({ name }: { name: keyof typeof PICS }) => <svg class="rtv-i" viewBox="0 0 24 24" aria-hidden="true"><path d={PICS[name]} /></svg>
const stop = (e: Event) => e.stopPropagation()

export function Board({ x, conn, all }: { x: ReturnType<typeof useBoard>, conn: RoomConn, all: Session[], call: Call }) {
	const { ink } = x, [, again] = useReducer((q: number) => q + 1, 0)
	const [tool, setTool] = useState<Tool>('pen'), [c, setC] = useState(0), [edit, setEdit] = useState(''), [sure, setSure] = useState(false), [busy, setBusy] = useState(false), [size, setSize] = useState({ w: 0, h: 0 })
	const area = useRef<HTMLDivElement>(null), page = useRef<HTMLDivElement>(null), layers = useRef<(HTMLCanvasElement | null)[]>([]), brush = useRef<ReturnType<typeof painter> | null>(null)
	const before = useRef<Tool>('pen'), writing = useRef<{ tag: object, born: boolean }>({ tag: {}, born: false })
	const k = size.w / W, me = all.find((s) => s.sid === conn.sid)?.name ?? ''

	useEffect(() => {
		const p = brush.current = painter(ink, conn, layers.current[0]!, layers.current[1]!, layers.current[2]!)
		ink.onInk = (was, now) => { p.change(was, now); if (!now || now.k === 'note' || was?.k === 'note') again(0) }
		ink.onBar = () => again(0)
		const o = new ResizeObserver(([e]) => { const w = Math.floor(Math.min(e.contentRect.width, e.contentRect.height * W / H)); setSize((s) => (s.w === w ? s : { w, h: w * H / W })) })
		o.observe(area.current!)
		return () => { o.disconnect(); p.stop(); ink.lift(); ink.onInk = () => {}; ink.onBar = () => {} }
	}, [ink])
	useEffect(() => { if (size.w) brush.current?.size(size.w) }, [size.w])

	const keys = useRef<(e: KeyboardEvent) => void>(() => {})
	keys.current = (e) => {
		const el = e.target as HTMLElement
		if (/INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable || document.querySelector('dialog[open]')) return
		if (e.key === 'Escape') { if (covered()) return; e.preventDefault(); if (sure) setSure(false); else x.hide() } else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'z') { e.preventDefault(); if (!ink.mine) ink.undo() }
	}
	useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); document.addEventListener('keydown', f); return () => document.removeEventListener('keydown', f) }, [])

	const room = () => { if (ink.full) toast(t('The board is full. Wipe something away first.')); return !ink.full }
	const place = (e: { clientX: number, clientY: number }, b: DOMRect) => [Math.max(0, Math.min(W, Math.round((e.clientX - b.left) / b.width * W))), Math.max(0, Math.min(H, Math.round((e.clientY - b.top) / b.height * H)))]
	const act = useRef<{ id: number, tool: Tool, b: DOMRect, tag: object, x: number, y: number, at: number, q: number } | null>(null)
	const rub = (a: { x: number, y: number, tag: object }, X: number, Y: number) => {
		const n = Math.max(1, Math.ceil(Math.hypot(X - a.x, Y - a.y) / 10)), hits = new Set<string>(), list = [...ink.all.values()].filter((o) => o.k !== 'gone')
		for (let i = 1; i <= n; i++) for (const o of list) if (!hits.has(base(o.i)) && hit(o, a.x + (X - a.x) * i / n, a.y + (Y - a.y) * i / n)) hits.add(base(o.i))
		if (hits.size) ink.erase(list.filter((o) => hits.has(base(o.i))), a.tag)
	}
	const down = (e: PointerEvent) => {
		if (act.current || e.button || !size.w) return
		if (sure) setSure(false)
		const b = page.current!.getBoundingClientRect(), [X, Y] = place(e, b), q = e.pointerType === 'pen' ? Math.round((e.pressure || 0.5) * 99) : 55
		if (edit) { (document.activeElement as HTMLElement | null)?.blur(); setEdit(''); return } // the first click only puts the pen of the note down
		if (tool !== 'rub' && tool !== 'laser' && !room()) return
		try { page.current!.setPointerCapture(e.pointerId) } catch { /* a synthetic pointer */ }
		act.current = { id: e.pointerId, tool, b, tag: {}, x: X, y: Y, at: e.timeStamp, q }
		if (tool === 'note') return
		if (tool === 'rub') rub(act.current, X, Y); else if (tool !== 'laser') ink.begin(tool, c, round(tool) ? [X, Y, q] : [X, Y, 0, X, Y, 0])
		ink.at(X, Y, tool === 'laser')
	}
	const move = (e: PointerEvent) => {
		const a = act.current
		if (!a || a.id !== e.pointerId || a.tool === 'note') return
		const more = e.getCoalescedEvents?.() ?? [], pts: number[] = []
		for (const m of more.length ? more : [e]) {
			const [X, Y] = place(m, a.b), way = Math.hypot(X - a.x, Y - a.y)
			if (a.tool === 'laser') { ink.at(X, Y, true); continue }
			if (a.tool === 'rub') { if (way >= 3) { rub(a, X, Y); a.x = X; a.y = Y } continue }
			if (!round(a.tool)) { if (ink.mine) ink.mine.p = [...ink.mine.p.slice(0, 3), X, Y, 0]; continue }
			if (way < 2.5) continue
			// A quick hand draws thin; a real pen says itself how hard it presses.
			const speed = way / Math.max(1, m.timeStamp - a.at), want = e.pointerType === 'pen' && m.pressure ? m.pressure * 99 : Math.max(18, 84 - speed * 17)
			a.q += (want - a.q) * 0.28; a.x = X; a.y = Y; a.at = m.timeStamp; pts.push(X, Y, Math.round(a.q))
		}
		for (let i = 0; i < pts.length; i += 3) ink.draw(pts.slice(i, i + 3), a.tag)
		if (a.tool !== 'laser') { const [X, Y] = place(e, a.b); ink.at(X, Y) }
	}
	const stick = (X: number, Y: number, tag: object) => {
		const i = ink.newId()
		ink.write([{ i, v: 0, w: '', k: 'note', o: ink.tick(), c, p: [Math.min(W - NOTE, Math.max(0, X - NOTE / 2)), Math.min(H - NOTE, Math.max(0, Y - NOTE / 2)), 0], x: '', b: me.slice(0, 60), f: 0 }], tag)
		writing.current = { tag, born: true }; setEdit(i); setTool(before.current)
	}
	const up = (e: PointerEvent) => {
		const a = act.current, m = ink.mine
		if (!a || a.id !== e.pointerId) return
		act.current = null
		if (a.tool === 'note') {
			if (e.type !== 'pointerup') return
			const [X, Y] = place(e, a.b)
			stick(X, Y, a.tag); return
		}
		if (m && !round(m.k) && Math.hypot(m.p[3] - m.p[0], m.p[4] - m.p[1]) < 6) ink.drop(); else ink.lift(a.tag)
	}

	const now = (i: string) => { const o = ink.all.get(i); return o?.k === 'note' ? o : null }
	const type = (i: string, v: string) => { const o = now(i); if (o && o.x !== v) ink.write([{ ...o, x: v.slice(0, 300) }], writing.current.tag) }
	const done = (i: string) => {
		setEdit((e) => (e === i ? '' : e)); const o = now(i)
		if (o && !o.x.trim()) { ink.erase([o], writing.current.tag); if (writing.current.born) ink.forget(writing.current.tag) }
	}
	useEffect(() => { if (edit && !now(edit)) setEdit('') }) // somebody else has thrown it away
	const start = (i: string) => { writing.current = { tag: {}, born: false }; setEdit(i) }
	const colour = (i: number) => { setC(i); const o = edit && now(edit); if (o) ink.write([{ ...o, c: i }], writing.current.tag) }
	const save = async () => {
		setBusy(true)
		const name = `${conn.state?.room.name ?? ''} ${t('Board')}`.trim()
		if (conn.member) { if (await attempt(async () => store(conn, await picture(ink), name, 'png'))) toast(t('The picture of the board is in the chat.')) } else await attempt(async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await picture(ink)); a.download = `${name}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) })
		setBusy(false)
	}

	const tools: [Tool, string][] = [['pen', t('Pen')], ['mark', t('Marker')], ['rub', t('Eraser')], ['note', t('Sticky note')], ['arrow', t('Arrow')], ['rect', t('Rectangle')], ['round', t('Ellipse')], ['laser', t('Laser pointer')]]
	const names = [ink.slate ? t('White') : t('Black'), t('Red'), t('Yellow'), t('Green'), t('Blue'), t('Violet')]
	const notes = [...ink.all.values()].filter((o) => o.k === 'note').sort((a, b) => (a.i < b.i ? -1 : 1)), high = new Map([...notes].sort(later).map((o, i) => [o.i, i + 1])), papers = tool === 'note' || !!edit, looking = all.filter((s) => s.sid !== conn.sid && ink.viewers.get(s.sid)?.open)
	const what = tools.find((x) => x[0] === tool)![1], bare = !ink.alive && !ink.mine && !ink.lives.size
	return <section class={'rtv-board' + (ink.slate ? ' slate' : '')} aria-label={t('Board')}>
		<div class="area" ref={area}>
			<div class="page" data-tool={tool} ref={page} style={{ width: `${size.w}px`, height: `${size.h}px` }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={(e) => e.preventDefault()}>
				<canvas ref={(e) => { layers.current[0] = e }} aria-hidden="true" /><canvas ref={(e) => { layers.current[1] = e }} role="img" aria-label={t('{tool}. Draw here, everyone in the call sees it.', { tool: what })} />
				{bare && <p class="hint">{t('Draw here, everyone in the call sees it.')}</p>}
				{/* Raising one must not move it in the document: a finger holding it would lose it. */}
				{notes.map((o) => <Note key={o.i} o={o} z={high.get(o.i)!} k={k} size={size} edit={edit === o.i} start={() => start(o.i)} done={() => done(o.i)} type={(v) => type(o.i, v)} write={(q, tag) => { const cur = now(o.i); if (cur) ink.write([{ ...cur, ...q }], tag) }} tick={() => ink.tick()} erase={() => ink.erase([o], {})} />)}
				<canvas class="air" ref={(e) => { layers.current[2] = e }} aria-hidden="true" />
			</div>
			{looking.length > 0 && <div class="who" role="img" aria-label={t('Also at the board: {names}', { names: looking.map((s) => s.name).join(', ') })}>{looking.slice(0, 5).map((s) => <Avatar key={s.sid} id={s.actor} name={s.name} size={26} />)}{looking.length > 5 && <b>+{looking.length - 5}</b>}</div>}
		</div>
		<div class="bar" role="toolbar" aria-label={t('Drawing tools')}>
			<div class="g">{tools.map(([id, label]) => <button key={id} class="b" aria-label={label} title={label} aria-pressed={tool === id} onClick={(e) => { if (tool !== 'note' && tool !== 'laser' && tool !== 'rub') before.current = tool; if (id !== 'note' || e.detail !== 0) setTool(id); else if (room()) { const n = notes.length % 8; stick(W / 2 + n * 26, H / 2 + n * 26, {}) } }}><Pic name={id} /></button>)}</div>
			<div class="g inks">{names.map((label, i) => <button key={i} class="ink" aria-label={label} title={label} aria-pressed={c === i} style={{ '--c': papers ? PAPERS[i] : INKS[ink.slate][i] } as any} onMouseDown={(e) => { if (edit) e.preventDefault() }} onClick={() => colour(i)} />)}</div>
			<div class="g">
				<button class="b" aria-label={t('Undo')} title={t('Undo')} disabled={!ink.steps.length} onClick={() => ink.undo()}><Pic name="undo" /></button>
				<button class="b" aria-label={t('Dark slate')} title={ink.slate ? t('Change to light paper') : t('Change to dark slate')} aria-pressed={!!ink.slate} onClick={() => ink.turn()}><Pic name="slate" /></button>
				<button class="b" aria-label={t('Save as a picture')} title={t('Save as a picture')} disabled={busy || !ink.alive} onClick={save}><Icon name="down" /></button>
				<button class="b" aria-label={t('Clear all')} title={t('Clear all')} aria-expanded={sure} disabled={!ink.alive} onClick={() => setSure(!sure)}><Icon name="trash" /></button>
				<button class="b" aria-label={t('Close the board for me')} title={t('Close the board for me')} onClick={x.hide}><Icon name="x" /></button>
			</div>
			{sure && <div class="sure" role="alertdialog" aria-label={t('Clear all')}><p>{t('Wipe the whole board for everyone?')}</p><button class="rtv-btn s clear" onClick={() => setSure(false)}>{t('Cancel')}</button><button class="rtv-btn s live" ref={first} onClick={() => { setSure(false); ink.clear() }}>{t('Clear all')}</button></div>}
		</div>
	</section>
}
const first = (el: HTMLElement | null) => el?.focus({ preventScroll: true })
const pen = (el: HTMLTextAreaElement | null) => { if (el && document.activeElement !== el) { el.focus({ preventScroll: true }); el.setSelectionRange(el.value.length, el.value.length) } }

function Note({ o, z, k, size, edit, start, done, type, write, tick, erase }: { o: Obj, z: number, k: number, size: { w: number, h: number }, edit: boolean, start: () => void, done: () => void, type: (v: string) => void, write: (q: Partial<Obj>, tag: unknown) => void, tick: () => number, erase: () => void }) {
	const grab = useRef<{ id: number, x: number, y: number, px: number, py: number, tag: object, on: boolean } | null>(null), [held, setHeld] = useState(false), had = useRef(edit)
	// On a small screen the note comes closer while it is being written.
	const s = edit ? Math.max(k, Math.min(0.9, size.w / 260, size.h / 250)) : k, x = edit ? Math.max(0, Math.min(size.w - NOTE * s, o.p[0] * k)) : o.p[0] * k, y = edit ? Math.max(0, Math.min(size.h - NOTE * s, o.p[1] * k)) : o.p[1] * k
	const go = (X: number, Y: number, tag: unknown, more: Partial<Obj> = {}) => write({ p: [Math.max(0, Math.min(W - 60, Math.round(X))), Math.max(0, Math.min(H - 60, Math.round(Y))), 0], ...more }, tag)
	const el = useRef<HTMLDivElement>(null)
	useEffect(() => { if (had.current && !edit && document.activeElement === document.body) el.current?.focus({ preventScroll: true }); had.current = edit }, [edit])
	const letgo = (e: PointerEvent) => { const g = grab.current; if (!g || g.id !== e.pointerId) return; e.stopPropagation(); grab.current = null; setHeld(false); if (!g.on && e.type === 'pointerup') start() }
	return <div class={'note' + (held ? ' held' : '') + (edit ? ' edit' : '')} ref={el} tabIndex={edit ? -1 : 0} role="group" aria-label={t('Note by {name}: {text}', { name: o.b, text: o.x })} title={edit ? undefined : t('Click to write, drag to move')}
		style={{ width: `${NOTE}px`, height: `${NOTE}px`, background: PAPERS[o.c], zIndex: edit ? 4000 : z, transform: `translate(${x}px, ${y}px) scale(${s})`, '--size': `${letters(o.x)}px` } as any}
		onPointerDown={(e) => { e.stopPropagation(); if (edit || e.button || grab.current) return; try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId) } catch { /* a synthetic pointer */ } grab.current = { id: e.pointerId, x: e.clientX, y: e.clientY, px: o.p[0], py: o.p[1], tag: {}, on: false } }}
		onPointerMove={(e) => { const g = grab.current; if (!g || g.id !== e.pointerId || !k) return; e.stopPropagation(); const dx = e.clientX - g.x, dy = e.clientY - g.y, first = !g.on; if (first && Math.hypot(dx, dy) < 5) return; g.on = true; if (first) setHeld(true); go(g.px + dx / k, g.py + dy / k, g.tag, first ? { o: tick() } : {}) }}
		onPointerUp={letgo} onPointerCancel={letgo} onLostPointerCapture={letgo}
		onKeyDown={(e) => {
			if (edit) return
			const d = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[e.key]
			if (d) go(o.p[0] + d[0], o.p[1] + d[1], 'arrows' + o.i); else if (e.key === 'Enter') start(); else if (e.key === 'Delete' || e.key === 'Backspace') erase(); else return
			e.preventDefault(); e.stopPropagation()
		}}>
		{edit ? <textarea ref={pen} defaultValue={o.x} maxLength={300} aria-label={t('Text of the note')} placeholder={t('Write something …')} onInput={(e) => type(e.currentTarget.value)} onBlur={done} onKeyUp={stop} onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') { e.preventDefault(); e.currentTarget.blur() } }} /> : <p>{o.x}</p>}
		<small>{o.b}</small>
	</div>
}
