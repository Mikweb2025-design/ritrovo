import { describe, expect, it } from 'vitest'
import { columns, forecast, freeToGo, pack, parsePoint, seats } from '../src/logic'
import type { Point } from '../src/types'

const P = (o: Partial<Point>): Point => ({ id: 1, title: 'x', minutes: 10, owner: '', ownerName: '', state: 'open', startedAt: 0, spent: 0, stances: [], ...o })
const ok = (id: string, callMe = false) => ({ id, name: id, stance: 'ok' as const, callMe, remark: '' })

describe('points typed as text', () => {
	it('reads minutes', () => {
		expect(parsePoint('Budget 20')).toEqual({ title: 'Budget', minutes: 20 })
		expect(parsePoint('- Budget, 15 min')).toEqual({ title: 'Budget', minutes: 15 })
		expect(parsePoint('Plan 2027')).toEqual({ title: 'Plan 2027', minutes: 5 })
		expect(parsePoint('  ')).toBeNull()
		expect(parsePoint('30')).toEqual({ title: '30', minutes: 5 })
	})
})
describe('forecast', () => {
	it('adds the rest of the running point', () => expect(forecast([P({ state: 'done' }), P({ state: 'active', startedAt: 1000 }), P({})], 1300)).toBe(1300 + 300 + 600))
	it('does not go back in time on overtime', () => expect(forecast([P({ state: 'active', startedAt: 0 })], 9000)).toBe(9000))
})
describe('free to go', () => {
	it('needs an explicit ok for all that is left', () => {
		const done = P({ state: 'done' })
		expect(freeToGo([done, P({ stances: [ok('a')] })], 'a')).toBe(true)
		expect(freeToGo([done, P({})], 'a')).toBe(false)
		expect(freeToGo([done, P({ stances: [ok('a', true)] })], 'a')).toBe(false)
		expect(freeToGo([done, P({ owner: 'a', stances: [ok('a')] })], 'a')).toBe(false)
		expect(freeToGo([P({ stances: [ok('a')] })], 'a')).toBe(false)
	})
})
describe('layout', () => {
	it('bubbles stay inside and apart', () => {
		for (const m of [[5], [20, 15, 10], [5, 5, 5, 5, 5, 30, 10], [60, 5]]) {
			const b = pack(m, 640, 300)
			b.forEach((x, i) => {
				expect(x.x - x.r).toBeGreaterThanOrEqual(-0.5); expect(x.y + x.r).toBeLessThanOrEqual(300.5)
				b.slice(i + 1).forEach((y) => expect(Math.hypot(x.x - y.x, x.y - y.y)).toBeGreaterThan(x.r + y.r - 6))
			})
		}
	})
	it('puts me at the front', () => { const s = seats(4); expect(s[0].y).toBeGreaterThan(s[2].y); expect(s).toHaveLength(4) })
	it('fills the stage', () => { expect(columns(1, 1600, 900)).toBe(1); expect(columns(4, 1600, 900)).toBe(2); expect(columns(2, 500, 900)).toBe(1) })
})
