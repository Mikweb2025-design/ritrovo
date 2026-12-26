import { letters, ROWS, COLS } from './ooxml'
import type { Cell, Grid, Paper } from './model'

/** What separates the columns shows in the first lines. */
export function split(text: string): string[][] {
	const head = text.slice(0, 5000), first = head.split('\n'); if (text.length > 5000 && first.length > 1) first.pop() // that one is cut in the middle
	const tried = [';', '\t', ',', '|'].map((s) => [s, first.slice(0, 8).filter((l) => l.trim()).map((l) => l.replace(/"[^"]*"/g, '').split(s).length - 1)] as const)
	// What divides every line into the same number of parts is it: in “Müller, Hans;1,50” the comma is not.
	const sep = tried.find(([, n]) => n[0] > 0 && n.every((x) => x === n[0]))?.[0] ?? [...tried].sort((a, b) => Math.min(...b[1].filter(Boolean), 99) * b[1].filter(Boolean).length - Math.min(...a[1].filter(Boolean), 99) * a[1].filter(Boolean).length).find(([, n]) => n.some(Boolean))?.[0] ?? ','
	const out: string[][] = [[]]; let v = '', q = false
	for (let i = 0; i < text.length && out.length <= ROWS + 1; i++) {
		const c = text[i]
		if (q) { if (c === '"') { if (text[i + 1] === '"') { v += c; i++ } else q = false } else v += c }
		else if (c === '"' && !v) q = true; else if (c === sep) { out[out.length - 1].push(v); v = '' } else if (c === '\n') { out[out.length - 1].push(v.replace(/\r$/, '')); v = ''; out.push([]) } else v += c
	}
	out[out.length - 1].push(v); return out.filter((r) => r.length > 1 || r[0])
}
export function csv(text: string): Paper {
	const rows = split(text.replace(/^\ufeff/, '')), g: Grid = { name: '', cols: [], rows: [], more: rows.length > ROWS || rows.some((r) => r.length > COLS) }
	rows.slice(0, ROWS).forEach((r, n) => g.rows.push({ n: n + 1, cells: r.slice(0, COLS).map((v): Cell => ({ v, num: /^-?[\d.,\s]+ ?[%€$£]?$/.test(v) || undefined, b: n === 0 || undefined })) }))
	for (const r of g.rows.slice(0, 80)) r.cells.forEach((c, i) => { g.cols[i] = Math.min(340, Math.max(g.cols[i] ?? 64, (c?.v.length ?? 0) * 8 + 26)) })
	return { k: 'grid', sheets: [g] }
}
export { letters }

// ---------------------------------------------------------------- Markdown

export type Inline = string | { k: 'b' | 'i' | 's' | 'code', c: Inline[] } | { k: 'a', c: Inline[], to: string }
export type Mark = { k: 'h', n: number, c: Inline[] } | { k: 'p', c: Inline[] } | { k: 'code', text: string, lang: string } | { k: 'hr' } | { k: 'quote', c: Mark[] } | { k: 'list', from?: number, items: { done?: boolean, c: Mark[] }[] } | { k: 'table', align: string[], rows: Inline[][][] }
export function inline(s: string, deep = 0): Inline[] {
	const out: Inline[] = [], put = (t: string) => { if (!t) return; const l = out.length - 1; typeof out[l] === 'string' ? out[l] += t : out.push(t) }
	if (deep > 6) return [s]
	const re = /\\([\\`*_{}[\]()#+\-.!|~<>])|(?<!`)(`+)(?!`)([^`]|[^`][\s\S]{0,1000}?[^`])\2(?!`)|!?\[([^[\]]{0,500})\]\(\s{0,9}<?([^\s)>]{0,2000})>?(?:\s{1,9}"[^"]{0,300}")?\s{0,9}\)|<(https?:\/\/[^>\s]{1,2000})>|(https?:\/\/[^\s<>)\]]+[^\s<>)\].,;:!?'"])|(\*\*|__)(?=\S)([\s\S]{0,2000}?\S)\8|~~(?=\S)([\s\S]{0,2000}?\S)~~|\*(?=[^\s*])([^*]*[^\s*])\*|(?<![\w])_(?=[^\s_])([^_]*[^\s_])_(?![\w])/g
	let p = 0
	for (let m = re.exec(s); m; m = re.exec(s)) {
		put(s.slice(p, m.index)); p = re.lastIndex
		if (m[1]) put(m[1]); else if (m[2]) out.push({ k: 'code', c: [m[3].trim() || m[3]] })
		else if (m[5] !== undefined) /^(https?:|mailto:)/i.test(m[5]) ? out.push({ k: 'a', c: inline(m[4] || m[5], deep + 1), to: m[5] }) : out.push(...inline(m[4] || m[5], deep + 1))
		else if (m[6] || m[7]) out.push({ k: 'a', c: [m[6] || m[7]], to: m[6] || m[7] })
		else if (m[8]) out.push({ k: 'b', c: inline(m[9], deep + 1) }); else if (m[10]) out.push({ k: 's', c: inline(m[10], deep + 1) }); else out.push({ k: 'i', c: inline(m[11] ?? m[12], deep + 1) })
	}
	put(s.slice(p)); return out
}
const cells = (l: string) => l.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))
/** The Markdown people write, tables and tick boxes included. HTML inside stays the text it is. */
export function markdown(src: string, deep = 0): Mark[] {
	const l = src.replace(/\r/g, '').replace(/\t/g, '    ').split('\n'), out: Mark[] = []; let i = 0
	if (!deep && l[0] === '---') { const e = l.indexOf('---', 1); if (e > 0 && e < 60) { out.push({ k: 'code', text: l.slice(1, e).join('\n'), lang: '' }); i = e + 1 } }
	const LI = /^( *)([-*+]|\d{1,9}[.)]) +(.*)$/
	while (i < l.length) {
		const s = l[i]; let m: RegExpMatchArray | null
		if (!s.trim()) { i++; continue }
		if ((m = s.match(/^ {0,3}(`{3,}|~{3,})\s*(\S*)/))) { const f = m[1], b: string[] = []; for (i++; i < l.length && !l[i].trim().startsWith(f); i++) b.push(l[i]); i++; out.push({ k: 'code', text: b.join('\n'), lang: m[2] }); continue }
		if ((m = s.match(/^ {0,3}(#{1,6})\s+(.*)$/))) { out.push({ k: 'h', n: m[1].length, c: inline(m[2].trimEnd().replace(/(?<!#)#+$/, '').trimEnd()) }); i++; continue }
		if (/^ {0,3}([-*_])( *\1){2,} *$/.test(s)) { out.push({ k: 'hr' }); i++; continue }
		if (/^ {0,3}>/.test(s) && deep < 8) { const b: string[] = []; for (; i < l.length && l[i].trim() && (/^ {0,3}>/.test(l[i]) || b.length); i++) b.push(l[i].replace(/^ {0,3}> ?/, '')); out.push({ k: 'quote', c: markdown(b.join('\n'), deep + 1) }); continue }
		if (s.includes('|') && (l[i + 1] ?? '').length < 2000 && /^ *\|? *:?-+:? *(\| *:?-+:? *)*\|? *$/.test(l[i + 1] ?? '') && l[i + 1].includes('-')) {
			const align = cells(l[i + 1]).map((c) => (/^:.*:$/.test(c) ? 'center' : /:$/.test(c) ? 'right' : '')), rows = [cells(s)]; for (i += 2; i < l.length && l[i].includes('|') && l[i].trim(); i++) rows.push(cells(l[i])); out.push({ k: 'table', align, rows: rows.map((r) => align.map((_, k) => inline(r[k] ?? ''))) }); continue
		}
		if ((m = s.match(LI)) && deep < 8) {
			const nr = /\d/.test(m[2]), ind = m[1].length, items: { done?: boolean, c: Mark[] }[] = [], from = nr ? parseInt(m[2]) : undefined
			while (i < l.length) {
				const q = l[i].match(LI); if (!q || q[1].length !== ind || /\d/.test(q[2]) !== nr) break
				const box = q[3].match(/^\[([ xX])\]\s+(.*)$/), b = [box ? box[2] : q[3]], pad = q[0].length - q[3].length
				for (i++; i < l.length; i++) { const x = l[i], w = x.search(/\S/); if (w < 0) { if ((l[i + 1] ?? '').search(/\S/) > ind) { b.push(''); continue } break } if (w <= ind && (LI.test(x) || !l[i - 1].trim() || /^(#|>|```)/.test(x.trim()))) break; b.push(x.slice(Math.min(w, pad))) }
				while (i < l.length && !l[i].trim() && l[i + 1]?.match(LI)?.[1].length === ind) i++
				items.push({ done: box ? box[1] !== ' ' : undefined, c: markdown(b.join('\n'), deep + 1) })
			}
			out.push({ k: 'list', from, items }); continue
		}
		const b = [s.trim()]; for (i++; i < l.length && l[i].trim() && !/^ {0,3}(#{1,6}\s|>|```|~~~)/.test(l[i]) && !LI.test(l[i]); i++) { if (/^ *(=+|-+) *$/.test(l[i])) break; b.push(/ {2}$/.test(l[i - 1]) ? '\n' + l[i].trim() : l[i].trim()) }
		if (i < l.length && /^ *(=+|-+) *$/.test(l[i]) && l[i].trim()) { out.push({ k: 'h', n: l[i].includes('=') ? 1 : 2, c: inline(b.join(' ')) }); i++ } else out.push({ k: 'p', c: inline(b.join(' ').replace(/ \n/g, '\n')) })
	}
	return out
}
