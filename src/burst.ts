import { still } from './gl'

const INK = ['#ffc65c', '#ff6b5e', '#3fc1b4', '#8a7ff0', '#fff6e0', '#5aa9ff']
/** Paper falls through the room when somebody celebrates. */
export function burst(host: HTMLElement, x = 0.5, y = 0.6) {
	if (still()) return
	const c = document.createElement('canvas'), g = c.getContext('2d')!, W = c.width = host.clientWidth, H = c.height = host.clientHeight
	c.className = 'rtv-burst'; host.append(c)
	const bits = Array.from({ length: 170 }, (_, i) => { const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9, v = 480 + Math.random() * 820; return { x: x * W, y: y * H, u: Math.cos(a) * v, v: Math.sin(a) * v, w: 6 + Math.random() * 8, r: Math.random() * 6, s: (Math.random() - 0.5) * 14, c: INK[i % INK.length], f: Math.random() * 6 } })
	let last = performance.now()
	const t0 = last, go = (t: number) => {
		const dt = Math.min(0.04, (t - last) / 1000), age = (t - t0) / 1000; last = t
		g.clearRect(0, 0, W, H)
		for (const b of bits) { b.v += 900 * dt; const drag = 1 - 1.5 * dt; b.u *= drag; b.v *= drag; b.x += (b.u + Math.sin(age * 5 + b.f) * 40) * dt; b.y += b.v * dt; b.r += b.s * dt; g.save(); g.globalAlpha = Math.max(0, Math.min(1, 3.4 - age)); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(age * 7 + b.f)); g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.w / 3, b.w, b.w / 1.6); g.restore() }
		if (age < 3.4 && c.isConnected) requestAnimationFrame(go); else c.remove()
	}
	requestAnimationFrame(go)
}
