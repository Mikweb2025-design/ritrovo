import { describe, expect, it } from 'vitest'
import { FRAME, round } from '../src/throne'

const box = (p: { x: number, y: number, w: number, h: number }) => ({ l: p.x - p.w * (0.5 + FRAME.side), r: p.x + p.w * (0.5 + FRAME.side), t: p.y - p.h / 2 - p.w * FRAME.top, b: p.y + p.h / 2 + p.w * FRAME.foot })
describe('the round table', () => {
	for (const [w, h] of [[1240, 620], [1880, 890], [960, 520], [373, 640], [373, 470], [840, 620], [1240, 470], [773, 250], [600, 900]]) it(`seats 1 to 16 people in ${w} x ${h}`, () => {
		for (let n = 1; n <= 16; n++) {
			const at = round(n, w, h), b = at.places.map(box), say = `${n} people`
			expect(at.places, say).toHaveLength(n); expect(Number.isFinite(at.R) && at.R > 20 && Number.isFinite(at.tilt), say).toBe(true)
			b.forEach((x, i) => {
				expect(x.l > -2 && x.r < w + 2 && x.t > -2 && x.b < h + 2, `${say}: ${i} is inside`).toBe(true)
				b.slice(i + 1).forEach((y, j) => expect(x.l < y.r && x.r > y.l && x.t < y.b && x.b > y.t, `${say}: ${i} and ${i + 1 + j} apart`).toBe(false))
				expect(x.l < w / 2 && x.r > w / 2 && x.t < at.ink.y && x.b > at.ink.y, `${say}: ${i} leaves the words free`).toBe(false)
			})
			expect(Math.max(...at.places.map((p) => p.y)), say).toBeCloseTo(at.places[0].y, 0)
		}
	})
})
