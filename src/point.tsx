import { useEffect, useRef } from 'preact/hooks'
import { hueOf } from './logic'
import type { Call } from './media/call'
import { still } from './gl'

const INK = ['#a596ff', '#3fe0d0', '#ff8398', '#6bb4ff', '#e59aff', '#86e89d']
const LIFE = 1100

/** Where the picture really is inside its frame. */
function inside(v: HTMLVideoElement, w: number, h: number) {
	const k = Math.min(w / (v.videoWidth || 16), h / (v.videoHeight || 9)), pw = (v.videoWidth || 16) * k, ph = (v.videoHeight || 9) * k
	return { x: (w - pw) / 2, y: (h - ph) / 2, w: pw, h: ph }
}

/** Everybody can point at a shared screen: hold the button and a comet in your colour runs across it, for all to see. */
export function Pointers({ call, owner, me }: { call: Call, owner: string, me: { sid: string, actor: string, name: string } }) {
	const c = useRef<HTMLCanvasElement>(null)
	useEffect(() => {
		const el = c.current!, g = el.getContext('2d')!, tile = el.parentElement!, v = tile.querySelector('video')!
		const trails = new Map<string, { name: string, ink: string, pts: { x: number, y: number, t: number }[] }>()
		let raf = 0, sent = 0
		const paint = () => {
			raf = 0
			const w = el.clientWidth, h = el.clientHeight, d = Math.min(2, devicePixelRatio || 1), now = performance.now()
			if (el.width !== Math.round(w * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d) }
			if (el.height !== Math.round(h * d)) el.height = Math.round(h * d)
			g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, w, h)
			const b = inside(v, w, h)
			for (const [sid, tr] of trails) {
				tr.pts = tr.pts.filter((p) => now - p.t < LIFE)
				if (!tr.pts.length) { trails.delete(sid); continue }
				g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = tr.ink; g.shadowColor = tr.ink; g.shadowBlur = 18
				// Curves through the middles, so ten messages a second still look like one stroke.
				const X = (i: number) => b.x + tr.pts[i].x * b.w, Y = (i: number) => b.y + tr.pts[i].y * b.h, L = tr.pts.length - 1
				for (let i = 1; i <= L; i++) {
					const k = 1 - (now - tr.pts[i].t) / LIFE
					g.globalAlpha = k * 0.9; g.lineWidth = 2 + 9 * k * k; g.beginPath()
					if (i === 1) g.moveTo(X(0), Y(0)); else g.moveTo((X(i - 2) + X(i - 1)) / 2, (Y(i - 2) + Y(i - 1)) / 2)
					if (i > 1) g.quadraticCurveTo(X(i - 1), Y(i - 1), (X(i - 1) + X(i)) / 2, (Y(i - 1) + Y(i)) / 2)
					if (i === L || i === 1) g.lineTo(i === L ? X(i) : (X(0) + X(1)) / 2, i === L ? Y(i) : (Y(0) + Y(1)) / 2)
					g.stroke()
				}
				const p = tr.pts[tr.pts.length - 1], x = b.x + p.x * b.w, y = b.y + p.y * b.h
				g.globalAlpha = Math.min(1, 2 * (1 - (now - p.t) / LIFE)); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill()
				g.shadowBlur = 0; g.font = '600 14px sans-serif'; const tw = g.measureText(tr.name).width; g.fillStyle = tr.ink; g.beginPath(); g.roundRect(x + 13, y + 9, tw + 18, 25, 12); g.fill(); g.fillStyle = '#12142b'; g.fillText(tr.name, x + 22, y + 26)
				g.restore()
			}
			if (trails.size) raf = requestAnimationFrame(paint)
		}
		const put = (sid: string, actor: string, name: string, x: number, y: number) => {
			const tr = trails.get(sid) ?? { name, ink: INK[hueOf(actor.startsWith('guest:') ? name : actor)], pts: [] }
			// Messages come ten times a second; the line between them is drawn as one.
			tr.pts.push({ x, y, t: performance.now() }); if (still()) tr.pts = tr.pts.slice(-1)
			trails.set(sid, tr); if (!raf) raf = requestAnimationFrame(paint)
		}
		const at = (e: PointerEvent) => { const r = tile.getBoundingClientRect(), b = inside(v, r.width, r.height); return [(e.clientX - r.left - b.x) / b.w, (e.clientY - r.top - b.y) / b.h] }
		const move = (e: PointerEvent) => {
			if (!(e.buttons & 1)) return
			const [x, y] = at(e)
			if (x < 0 || y < 0 || x > 1 || y > 1) return
			put(me.sid, me.actor, me.name, x, y); call.onPoint?.(owner, x, y)
			const now = performance.now()
			if (now - sent > 70 || e.type === 'pointerdown') { sent = now; call.transport?.send({ k: 'pt', o: owner, x: +x.toFixed(4), y: +y.toFixed(4) }) }
		}
		const off = call.on('pt', (from, d) => { const s = call.conn.sessions.find((q) => q.sid === from); if (s && d.o === owner && d.x >= 0 && d.x <= 1 && d.y >= 0 && d.y <= 1) put(from, s.actor, s.name, d.x, d.y) })
		tile.addEventListener('pointerdown', move); tile.addEventListener('pointermove', move)
		return () => { off(); cancelAnimationFrame(raf); tile.removeEventListener('pointerdown', move); tile.removeEventListener('pointermove', move) }
	}, [call, owner])
	return <canvas ref={c} class="rtv-points-at" aria-hidden="true" />
}
