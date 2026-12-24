import { describe, expect, it } from 'vitest'
import { frameFor, TH, tidy, TW, WHOLE, type Box } from '../src/media/cut'

const paint = (...parts: [x: number, y: number, w: number, h: number, v: number][]) => { const a = new Uint8Array(TW * TH * 4); for (const [x, y, w, h, v] of parts) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) a[(j * TW + i) * 4 + 3] = v; return a }
const fixed = () => new Uint8Array(TW * TH * 4), cell = (f: Uint8Array, x: number, y: number) => [f[(y * TW + x) * 4], f[(y * TW + x) * 4 + 1]]

describe('the outline as a whole', () => {
	it('finds where the person is', () => expect(tidy(paint([16, 9, 32, 27, 255]), fixed())).toEqual([0.25, 0.25, 0.5, 0.75]))
	it('knows when nobody is there', () => { const f = fixed().fill(9); expect(tidy(paint([3, 3, 2, 1, 255]), f)).toBeNull(); expect(f.every((v) => !v)).toBe(true) })
	it('fills a hole where the model was unsure', () => { const f = fixed(); tidy(paint([16, 9, 32, 27, 255], [30, 20, 3, 3, 90]), f); expect(cell(f, 31, 21)).toEqual([255, 0]) })
	it('leaves open where one looks past an arm into the room', () => { const f = fixed(); tidy(paint([16, 9, 32, 27, 255], [30, 20, 3, 3, 5]), f); expect(cell(f, 31, 21)).toEqual([0, 0]) })
	it('takes crumbs away and keeps a raised hand', () => { const f = fixed(); tidy(paint([16, 9, 26, 27, 255], [3, 3, 2, 2, 255], [54, 12, 5, 8, 255]), f); expect(cell(f, 3, 3)).toEqual([0, 255]); expect(cell(f, 56, 15)).toEqual([0, 0]) })
})
describe('the part the model looks at', () => {
	const inside = (a: Box, b: Box) => a[0] >= b[0] - 1e-6 && a[1] >= b[1] - 1e-6 && a[0] + a[2] <= b[0] + b[2] + 1e-6 && a[1] + a[3] <= b[1] + b[3] + 1e-6
	it('is everything while nobody is known', () => expect(frameFor(null, [0.2, 0.2, 0.5, 0.5], 16 / 9)).toBe(WHOLE))
	it('goes around the person and stays in the picture', () => { for (const p of [[0.3, 0.2, 0.3, 0.8], [0, 0.5, 0.2, 0.5], [0.7, 0, 0.3, 1], [0.45, 0.45, 0.05, 0.05]] as Box[]) for (const k of [16 / 9, 9 / 16]) { const f = frameFor(p, WHOLE, k); expect(inside(p, f)).toBe(true); expect(inside(f, WHOLE)).toBe(true) } })
	it('stays where it is after a small movement and follows a large one', () => { const f = frameFor([0.35, 0.3, 0.3, 0.7], WHOLE, 16 / 9); expect(frameFor([0.36, 0.3, 0.3, 0.7], f, 16 / 9)).toBe(f); expect(frameFor([0.6, 0.3, 0.3, 0.7], f, 16 / 9)).not.toBe(f) })
})
