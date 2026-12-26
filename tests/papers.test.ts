import { describe, expect, it } from 'vitest'
import { count, shown } from '../src/papers/ooxml'
import { csv, inline, markdown, split } from '../src/papers/plain'

describe('markdown', () => {
	it('knows headings, lists, tables, code and quotes', () => {
		const m = markdown('# One\n\nText with **bold** and `code`.\n\n- a\n- [x] b\n  - c\n\n3. three\n4. four\n\n| A | B |\n|---|--:|\n| 1 | 2\\|3 |\n\n```js\nlet a = 1 < 2\n```\n\n> said\n\n---\nTitle\n===\n')
		expect(m.map((x) => x.k)).toEqual(['h', 'p', 'list', 'list', 'table', 'code', 'quote', 'hr', 'h'])
		const l = m[2] as any; expect(l.items).toHaveLength(2); expect(l.items[1].done).toBe(true); expect(l.items[1].c[1].k).toBe('list'); expect((m[3] as any).from).toBe(3)
		expect((m[4] as any).rows[1][1]).toEqual(['2|3']); expect((m[4] as any).align).toEqual(['', 'right']); expect((m[5] as any).text).toBe('let a = 1 < 2')
	})
	it('opens only web and mail links', () => {
		expect(inline('[x](javascript:alert(1))').some((c) => typeof c !== 'string')).toBe(false); expect(inline('[x](https://a.test/b)')).toEqual([{ k: 'a', c: ['x'], to: 'https://a.test/b' }])
		expect(inline('see https://a.test/b.')).toEqual(['see ', { k: 'a', c: ['https://a.test/b'], to: 'https://a.test/b' }, '.']); expect(inline('a snake_case_name')).toEqual(['a snake_case_name'])
	})
	it('ends, whatever is written', () => { for (const s of ['- ', '* * *', '>', '|', '```', '1.', '- a\n\n\n- b', '****', '[](', '> '.repeat(50) + 'x', '*'.repeat(3000), '_a'.repeat(3000), '['.repeat(3000)]) expect(Array.isArray(markdown(s))).toBe(true) })
})
describe('tables', () => {
	it('finds the separator and keeps quotes', () => { expect(split('a;b\n"1;2";"say ""hi"""\n')).toEqual([['a', 'b'], ['1;2', 'say "hi"']]); expect((csv('a,b\n1,2') as any).sheets[0].rows[1].cells[1]).toMatchObject({ v: '2', num: true }) })
	it('shows numbers the way the sheet does', () => {
		expect(shown(1234.5, '#,##0.00', 'en')).toBe('1,234.50'); expect(shown(0.256, '0.0%', 'en')).toBe('25.6%'); expect(shown(46016, 'dd/mm/yyyy', 'en-GB')).toBe('25/12/2025'); expect(shown(12, '#,##0.00\\ "€"', 'en')).toBe('12.00 €'); expect(shown(3, 'General', 'en')).toBe('3'); expect(shown(-5, '#,##0;(#,##0)', 'en')).toBe('(5)')
		expect(count(28, 'lowerLetter')).toBe('ab'); expect(count(14, 'upperRoman')).toBe('XIV')
	})
})
describe('hostile and unusual files', () => {
	it('does not lose itself in a long row of backticks or blanks', () => {
		const t = performance.now(); inline('a' + '`'.repeat(200000)); markdown('a | b\n' + ' '.repeat(100000) + 'x'); expect(performance.now() - t).toBeLessThan(500)
		expect(inline('`` a`b ``')).toEqual([{ k: 'code', c: ['a`b'] }])
	})
	it('does not hang', () => { const a = performance.now(); inline('['.repeat(200000)); inline('**a '.repeat(30000)); inline('`'.repeat(3000) + 'a'); markdown('# ' + ' '.repeat(100000) + 'x'); inline('[](x'.repeat(20000)); shown(1, '['.repeat(100000), 'en'); count(1e11, 'upperRoman'); expect(performance.now() - a).toBeLessThan(1500) })
	it('shows lengths of time and currencies', () => {
		expect(shown(1.5625, '[h]:mm', 'en')).toBe('37:30'); expect(shown(1.5625, '[h]:mm:ss', 'en')).toBe('37:30:00'); expect(shown(0.0260417, 'mm:ss', 'en')).toBe('37:30'); expect(shown(1.5, '#,##0.00 [$€-407]', 'en')).toBe('1.50 €'); expect(shown(0.5, 'h:mm', 'en-GB')).toBe('12:00')
		expect(count(0, 'lowerRoman')).toBe('0')
	})
})
describe('everyday tables', () => {
	it('shows postcodes, millions and lone years', () => {
		const de = (v: number, f: string) => shown(v, f, 'de-DE')
		expect(de(1067, '00000')).toBe('01067'); expect(de(1234567, '0.0,,"M"')).toBe('1,2M'); expect(de(1234567, '#,##0,')).toBe('1.235'); expect(de(0.5, '# ?/?')).toBe('0,5'); expect(de(5, '0\\ \\d')).toBe('5 d'); expect(de(45000, 'yyyy')).toBe('2023')
		expect(de(46016.5, 'dd\\.mm\\.yyyy h:mm')).toContain('25.12.2025'); expect(de(1234.5, '#,##0.00\\ "€"')).toBe('1.234,50 €'); expect(de(5, '"Nr. 10 "0')).toBe('Nr. 10 5'); expect(de(-3, '0;-0')).toBe('-3')
	})
	it('divides where every line divides', () => {
		expect(split('Name;Betrag\nMüller, Hans;1,50\nBauer, Eva, Dr.;2,75')).toEqual([['Name', 'Betrag'], ['Müller, Hans', '1,50'], ['Bauer, Eva, Dr.', '2,75']]); expect(split('1,5;2,5')).toEqual([['1,5', '2,5']]); expect(split('a,b,c\n1,2,3')).toEqual([['a', 'b', 'c'], ['1', '2', '3']]); expect(split('a\tb\n1,5\t2')).toEqual([['a', 'b'], ['1,5', '2']])
	})
})
