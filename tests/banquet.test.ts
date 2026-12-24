import { describe, expect, it } from 'vitest'
import { back, pointing, put, round, warp, type Quad } from '../src/banquet'

const Q: Quad = [[100, 80], [300, 60], [320, 220], [90, 200]]
describe('the table seen from my seat', () => {
	it('takes a rectangle to four corners and back', () => {
		const m = warp(40, 30, Q); ([[0, 0], [40, 0], [40, 30], [0, 30]] as const).forEach(([x, y], i) => { const p = put(m, x, y); expect(p[0]).toBeCloseTo(Q[i][0]); expect(p[1]).toBeCloseTo(Q[i][1]) })
		const p = put(back(m), ...put(m, 13, 7)); expect(p[0]).toBeCloseTo(13); expect(p[1]).toBeCloseTo(7) })
	for (const [w, h] of [[1280, 640], [1900, 900], [1000, 560], [393, 600]]) it(`everybody has a chair in the window, ${w} by ${h}`, () => {
		for (let n = 1; n <= (w > h ? 12 : 6); n++) {
			const r = round(n, n >> 1, w, h)!; expect(r.places.length).toBe(n)
			r.places.forEach((p, i) => { for (const [x, y] of p.quad) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(w); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(h) } r.places.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(Math.min(p.w, q.w) * 0.6)) })
			if (n > 2 && w > h) { const o = r.places.map((p, i) => ({ p, i })).filter((x) => x.i !== n >> 1).sort((a, b) => a.p.x - b.p.x); expect(pointing(r, o[0].i)).toBeGreaterThan(0); expect(pointing(r, o.at(-1)!.i)).toBeLessThan(0) }
		} })
	it('gives the place up when there are more people than chairs', () => { expect(round(13, 0, 1200, 600)).toBeNull(); expect(round(7, 0, 393, 600)).toBeNull() })
})
