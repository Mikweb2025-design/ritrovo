import { useEffect, useRef } from 'preact/hooks'
import type { Call } from './media/call'
import { still } from './gl'

/** The conversation as a constellation: a line for everybody who answered somebody, brighter the more they talk to each other. */
export function Flow({ call }: { call: Call }) {
	const c = useRef<HTMLCanvasElement>(null)
	useEffect(() => {
		const el = c.current!, g = el.getContext('2d')!, room = el.parentElement!, sparks: { a: string, b: string, t: number }[] = []
		let raf = 0, last = 0, seen = call.flow.n, drawn = '', moving = 0
		const paint = (now: number) => {
			raf = requestAnimationFrame(paint)
			// Only the sparks move. Otherwise it looks a few times a second whether somebody sits elsewhere or the threads have grown.
			if (now - last < (sparks.length || now < moving ? 30 : 250)) return
			last = now
			const w = el.clientWidth, h = el.clientHeight, d = Math.min(2, devicePixelRatio || 1), box = room.getBoundingClientRect(), at = new Map<string, { x: number, y: number }>()
			room.querySelectorAll<HTMLElement>('.rtv-tile[data-voice]').forEach((t) => { const b = t.getBoundingClientRect(); at.set(t.dataset.voice!, { x: b.left + b.width / 2 - box.left, y: b.top + b.height / 2 - box.top }) })
			if (call.flow.n !== seen) { seen = call.flow.n; if (!still()) sparks.push({ a: call.flow.from, b: call.flow.to, t: now }) }
			const as = [w, h, d, seen, sparks.length, ...[...at].flatMap(([k, p]) => [k, Math.round(p.x), Math.round(p.y)])].join()
			if (as !== drawn) moving = now + 600
			else if (!sparks.length) return
			drawn = as
			if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d) }
			g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h)
			const mid = (p: { x: number, y: number }, q: { x: number, y: number }) => ({ x: (p.x + q.x) / 2 + (q.y - p.y) * 0.12, y: (p.y + q.y) / 2 - (q.x - p.x) * 0.12 })
			const ids = [...at.keys()].sort()
			g.lineCap = 'round'
			ids.forEach((a, i) => ids.slice(i + 1).forEach((b) => {
				const k = call.flow.pairs.get(a + '|' + b) ?? 0, p = at.get(a)!, q = at.get(b)!, m = mid(p, q)
				g.beginPath(); g.moveTo(p.x, p.y); g.quadraticCurveTo(m.x, m.y, q.x, q.y)
				if (!k) { g.setLineDash([1, 9]); g.strokeStyle = '#ffffff30'; g.lineWidth = 1.5; g.stroke(); g.setLineDash([]); return }
				const s = Math.min(1, k / 8); g.strokeStyle = `rgba(255, 198, 92, ${0.10 + s * 0.16})`; g.lineWidth = 8 + s * 12; g.stroke(); g.strokeStyle = `rgba(255, 226, 170, ${0.40 + s * 0.5})`; g.lineWidth = 1.5 + s * 3; g.stroke()
			}))
			for (let i = sparks.length - 1; i >= 0; i--) {
				const s = sparks[i], k = (now - s.t) / 900, p = at.get(s.a), q = at.get(s.b)
				if (k >= 1 || !p || !q) { sparks.splice(i, 1); continue }
				const m = s.a < s.b ? mid(p, q) : mid(q, p)
				for (let j = 0; j < 9; j++) { const e = Math.max(0, k - j * 0.022), f = e * e * (3 - 2 * e), x = (1 - f) ** 2 * p.x + 2 * (1 - f) * f * m.x + f * f * q.x, y = (1 - f) ** 2 * p.y + 2 * (1 - f) * f * m.y + f * f * q.y; g.globalAlpha = 1 - j / 9; g.fillStyle = j ? '#ffc65c' : '#fff'; g.shadowColor = '#ffc65c'; g.shadowBlur = 20; g.beginPath(); g.arc(x, y, 6 - j * 0.5, 0, 7); g.fill() }
				g.globalAlpha = 1; g.shadowBlur = 0
			}
		}
		raf = requestAnimationFrame(paint)
		return () => cancelAnimationFrame(raf)
	}, [call])
	return <canvas ref={c} class="rtv-flow" aria-hidden="true" />
}
