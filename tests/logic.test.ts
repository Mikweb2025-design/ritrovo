import { spoken } from '../src/media/rewind'
import { describe, expect, it } from 'vitest'
import { pieces, dayIn, nextUp, promised, columns, forecast, freeToGo, nextMinutes, parsePoint, seats, clause, joined, resume, wordsOf, pickVoice, wrapped, prefixed } from '../src/logic'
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
		expect(parsePoint('Budget', 25)).toEqual({ title: 'Budget', minutes: 25 })
	})
	it('steps the minutes', () => { expect([5, 12, 3, 240].map((v) => nextMinutes(v, 1))).toEqual([10, 15, 4, 240]); expect([10, 12, 5, 1].map((v) => nextMinutes(v, -1))).toEqual([5, 10, 4, 1]) })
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
	it('puts me at the front', () => { const s = seats(4); expect(s[0].y).toBeGreaterThan(s[2].y); expect(s).toHaveLength(4) })
	it('fills the stage', () => { expect(columns(1, 1600, 900)).toBe(1); expect(columns(4, 1600, 900)).toBe(2); expect(columns(2, 500, 900)).toBe(1) })
})

describe('given word', () => {
	const now = new Date(2026, 11, 23, 23, 50) // a Wednesday, late
	it.each([
		['Ja klar. Ich rufe den Caterer bis Freitag an.', 'Ich rufe den Caterer bis Freitag an', '2026-12-25'],
		['Das übernehme ich morgen.', 'Das übernehme ich morgen', '2026-12-24'],
		["Good. I'll send you the numbers next week.", "I'll send you the numbers next week", '2026-12-30'],
		['Va bene, ci penso io entro il 7 gennaio.', 'Va bene, ci penso io entro il 7 gennaio', '2027-01-07'],
		['Chiamerò il porto domani', 'Chiamerò il porto domani', '2026-12-24'],
		['Ich schicke euch das am 7. Januar per Mail.', 'Ich schicke euch das am 7. Januar per Mail', '2027-01-07'],
		['I will check it', 'I will check it', ''],
	])('%s', (said, body, due) => expect(promised(said, now)).toEqual({ body, due }))
	it.each(['Ich mache das nicht.', 'Soll ich das machen?', 'I will be there at ten.', 'Non ci penso io.', 'Guten Morgen zusammen.', 'The weather is nice.', 'Marco schickt die Liste morgen.'])('not: %s', (said) => expect(promised(said, now)).toBeNull())
	it('knows days', () => { expect(dayIn('on Wednesday', now)).toBe('2026-12-30'); expect(dayIn('Guten Morgen', now)).toBe(''); expect(dayIn('31 February', now)).toBe(''); expect(dayIn('tra 3 giorni', now)).toBe('2026-12-26') })
})
describe('who comes next', () => {
	const p = (sid: string, queue = 0) => ({ sid, queue, hand: queue ? 1 : 0 }), talk = new Map([['a', 50], ['b', 20], ['c', 5]])
	it('hands first, then the quiet ones', () => { expect(nextUp([p('a'), p('b', 1), p('c')], 'a', talk)?.sid).toBe('b'); expect(nextUp([p('a'), p('b'), p('c')], 'a', talk)?.sid).toBe('c'); expect(nextUp([p('a')], 'a', talk)).toBeUndefined() })
})

describe('words under a picture', () => {
	it('cuts at sentences and keeps every word', () => {
		const said = 'I can not be there today. The budget is fine for me, but please keep the money for the library, because we promised it to the school last spring. Thank you!'
		const p = pieces(said)
		expect(p.join(' ')).toBe(said); expect(Math.max(...p.map((x) => x.length))).toBeLessThanOrEqual(84); expect(pieces('')).toEqual([])
	})

	it('a camera picture fills its frame and stays in the middle', async () => {
		const { cover } = await import('../src/media/fit')
		expect(cover(720, 1280, 373, 210)).toEqual({ left: 0, top: -227, width: 373, height: 664 })
		expect(cover(1280, 720, 300, 400)).toEqual({ left: -206, top: 0, width: 712, height: 400 })
	})
})

describe('clause', () => {
	it('waits until two looks agree and a clause is whole', () => {
		expect(clause('Wir treffen uns morgen, und dann', '', 0, false)).toBe(0)
		expect(clause('Wir treffen uns morgen, und dann gehen', 'Wir treffen uns morgen, und dann', 0, false)).toBe(4)
		expect(clause('Wir treffen uns morgen.', 'Wir treffen uns morgen.', 0, false)).toBe(0) // its full stop is a guess
	})
	it('takes a long breath without commas, and the rest at the end', () => {
		const w = 'a b c d e f g h i j k l m n'
		expect(clause(w, w, 0, false)).toBe(12)
		expect(clause(w, '', 12, true)).toBe(14)
		expect(clause('a b', '', 12, true)).toBe(12)
	})
	it('finds its place again when earlier words were understood anew', () => {
		expect(resume(wordsOf('Es sind 25 Leute, und dann'), wordsOf('Es sind fünf und zwanzig Leute,'))).toBe(4)
		expect(resume(wordsOf('Ja, wir treffen uns morgen, und'), wordsOf('Wir treffen uns morgen,'))).toBe(5)
		expect(wordsOf('Wir fahren nach 東京 im Mai')).toHaveLength(6)
	})
	it('knows languages without spaces', () => { expect(joined(wordsOf('今日は、いい天気です').slice(0, 4))).toBe('今日は、') })
})

describe('voices', () => {
	const v = (name: string, lang = 'it-IT', localService = true, voiceURI = 'com.apple.voice.compact.' + name) => ({ name, lang, localService, voiceURI })
	const mac = [v('Eddy (Italiano (Italia))'), v('Flo (Italiano (Italia))'), v('Grandma (Italiano (Italia))'), v('Rocko (Italiano (Italia))'), v('Alice'), v('Google italiano', 'it-IT', false), v('Anna', 'de-DE')]
	it('never lets a joke voice read when there is a real one', () => { for (let who = 0; who < 40; who++) expect(pickVoice(mac, 'it', who)?.name).toBe('Alice') })
	it('prefers a better one that was installed', () => { expect(pickVoice([...mac, v('Federica (Premium)'), v('Emma (Enhanced)')], 'it', 3)?.name).toBe('Federica (Premium)') })
	it('sends words away only when nothing else is there, or when it was chosen', () => { expect(pickVoice([mac[5]], 'it', 0)?.name).toBe('Google italiano'); expect(pickVoice(mac, 'it', 0, mac[5].voiceURI)?.name).toBe('Google italiano') })
	it('knows Android and lists without a good voice', () => { expect(pickVoice([v('Italian Italy', 'it_IT')], 'it', 1)?.name).toBe('Italian Italy'); expect(pickVoice(mac, 'fr', 0)).toBeUndefined(); expect(pickVoice([mac[0]], 'it', 0)?.name).toContain('Eddy') })
	it('gives several people voices that are equally good', () => { const l = [v('Diego (Natural)'), v('Elsa (Natural)'), v('Alice')]; expect(new Set([0, 1, 2, 3].map((w) => pickVoice(l, 'it', w)?.name)).size).toBe(2) })
})

describe('what was that', () => {
	const w = (...on: [number, number][]) => Array.from({ length: 100 }, (_, i) => (on.some(([a, b]) => i * 0.3 >= a && i * 0.3 < b) ? 0.4 : 0.002))
	it('begins where somebody last spoke, not in the silence after it', () => { const x = spoken(w([5, 12]), 30); expect(x.from).toBeGreaterThan(4); expect(x.from).toBeLessThan(5.2); expect(x.to).toBeLessThan(13); expect(x.silent).toBe(false) })
	it('a short breath does not cut the sentence', () => { const x = spoken(w([10, 13], [14, 18]), 30); expect(x.from).toBeLessThan(10.2) })
	it('never more than fifteen seconds', () => { const x = spoken(w([0, 30]), 30); expect(x.to - x.from).toBeLessThan(16.5) })
	it('and says when there was nothing', () => expect(spoken(w(), 30).silent).toBe(true))
})

describe('signs around what is selected', () => {
	it('puts them on and takes them off', () => {
		expect(wrapped('say ahoy now', 4, 8, '**')).toEqual({ text: 'say **ahoy** now', i: 6, j: 10 })
		expect(wrapped('say **ahoy** now', 6, 10, '**')).toEqual({ text: 'say ahoy now', i: 4, j: 8 })
		expect(wrapped('say **ahoy** now', 4, 12, '**').text).toBe('say ahoy now')
	})
	it('leaves spaces outside and takes every line', () => {
		expect(wrapped('say ahoy now', 3, 9, '**').text).toBe('say **ahoy** now')
		expect(wrapped('one\ntwo', 0, 7, '*').text).toBe('*one*\n*two*')
		expect(wrapped('a   b', 1, 3, '**').text).toBe('a   b')
	})
	it('begins whole lines', () => {
		expect(prefixed('one\ntwo\nthree', 1, 6, '- ').text).toBe('- one\n- two\nthree')
		expect(prefixed('- one\n- two', 0, 11, '- ').text).toBe('one\ntwo')
		expect(prefixed('one\ntwo', 0, 4, '> ').text).toBe('> one\ntwo')
	})
})
