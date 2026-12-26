import { all, at, hex, joined, kid, kids, web, type Block, type Cell, type Grid, type Para, type Paper, type Pictures, type Run, type Shape, type Slide, type Table } from './model'
import type { Zip } from './zip'

async function relations(z: Zip, part: string) {
	const i = part.lastIndexOf('/'), dir = part.slice(0, i), d = await z.xml(`${dir}/_rels/${part.slice(i + 1)}.rels`), out = new Map<string, { to: string, type: string, out: boolean }>()
	for (const r of all(d, 'Relationship')) { const ext = at(r, 'TargetMode') === 'External', to = at(r, 'Target') ?? ''; out.set(at(r, 'Id') ?? '', { to: ext ? to : joined(dir, to), type: (at(r, 'Type') ?? '').split('/').pop()!, out: ext }) }
	return out
}
const on = (e?: Element) => !!e && !['0', 'false', 'none'].includes(at(e, 'val') ?? '1')
const yes = (s?: string) => s === '1' || s === 'true'
const num = (s?: string) => { const n = parseFloat(s ?? ''); return Number.isFinite(n) ? n : undefined }
const LIGHT: Record<string, string> = { yellow: '#fff176', green: '#a5f3a5', cyan: '#a5f0f7', magenta: '#f8b4f0', red: '#ffb3ad', blue: '#b3c7ff', lightGray: '#ddd', darkYellow: '#e8d06a' }
const roman = (n: number) => { let s = ''; for (const [v, r] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']] as const) while (n >= v) { s += r; n -= v } return s }
const letter = (n: number) => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(97 + (n - 1) % 26) + s; return s }
export const count = (n: number, how: string) => (/Roman$/.test(how) && !(n > 0 && n < 4000) ? String(n) : how === 'lowerLetter' ? letter(n) : how === 'upperLetter' ? letter(n).toUpperCase() : how === 'lowerRoman' ? roman(n) : how === 'upperRoman' ? roman(n).toUpperCase() : how === 'decimalZero' ? String(n).padStart(2, '0') : String(n))

// ---------------------------------------------------------------- Word

interface Look { run: Partial<Run>, h?: number, align?: string, fill?: string, num?: [string, number], base?: string }
export async function word(z: Zip, pics: Pictures, few = false): Promise<Paper> {
	const main = 'word/document.xml', d = await z.xml(main); if (!d) throw new Error('no document')
	const [rel, sd, nd] = await Promise.all([relations(z, main), z.xml('word/styles.xml'), z.xml('word/numbering.xml')])
	const look = (r?: Element): Partial<Run> => {
		const o: Partial<Run> = {}; if (!r) return o
		for (const e of kids(r)) switch (e.localName) {
			case 'b': o.b = on(e); break; case 'i': o.i = on(e); break; case 'u': o.u = on(e); break; case 'strike': case 'dstrike': o.s = on(e); break
			case 'color': o.color = hex(at(e, 'val')); break; case 'sz': o.size = (num(at(e, 'val')) ?? 22) / 2; break
			case 'highlight': o.mark = LIGHT[at(e, 'val') ?? '']; break; case 'shd': o.mark ??= hex(at(e, 'fill')); break
			case 'vertAlign': o.sup = at(e, 'val') === 'superscript' ? 1 : at(e, 'val') === 'subscript' ? -1 : undefined; break
		}
		return o
	}
	const styles = new Map<string, Look>(), base = look(kid(sd?.documentElement, 'docDefaults', 'rPrDefault', 'rPr'))
	const list = (p?: Element): [string, number] | undefined => { const n = kid(p, 'numPr'), id = at(kid(n, 'numId'), 'val'); return id !== undefined ? [id, Math.max(0, Math.min(8, num(at(kid(n, 'ilvl'), 'val')) ?? 0))] : undefined }
	let usual = 'Normal' // its name depends on the language Word was set to
	for (const s of all(sd, 'style')) {
		if (yes(at(s, 'default')) && at(s, 'type') === 'paragraph') usual = at(s, 'styleId') ?? usual
		const p = kid(s, 'pPr'), name = at(kid(s, 'name'), 'val') ?? '', lvl = num(at(kid(p, 'outlineLvl'), 'val')), m = name.match(/^heading (\d)/i)
		styles.set(at(s, 'styleId') ?? '', { run: look(kid(s, 'rPr')), h: m ? +m[1] : /^title$/i.test(name) ? 1 : lvl !== undefined && lvl < 9 ? lvl + 1 : undefined, align: at(kid(p, 'jc'), 'val'), fill: hex(at(kid(p, 'shd'), 'fill')), num: list(p), base: at(kid(s, 'basedOn'), 'val') })
	}
	const whole = (id?: string, deep = 0): Look => { const s = id ? styles.get(id) : undefined; if (!s || deep > 12) return { run: {} }; const b = whole(s.base, deep + 1); return { run: { ...b.run, ...s.run }, h: s.h ?? b.h, align: s.align ?? b.align, fill: s.fill ?? b.fill, num: s.num ?? b.num } }
	const plan = new Map<string, Map<number, { how: string, text: string, from: number }>>(), nums = new Map<string, string>(), seen = new Map<string, number[]>()
	for (const a of all(nd, 'abstractNum')) plan.set(at(a, 'abstractNumId') ?? '', new Map(kids(a, 'lvl').map((l) => [num(at(l, 'ilvl')) ?? 0, { how: at(kid(l, 'numFmt'), 'val') ?? 'bullet', text: at(kid(l, 'lvlText'), 'val') ?? '', from: Math.max(0, Math.min(1e6, num(at(kid(l, 'start'), 'val')) ?? 1)) }])))
	const anew = new Map<string, Map<number, number>>(), begun = new Set<string>()
	for (const n of kids(nd?.documentElement, 'num')) {
		const id = at(n, 'numId') ?? ''; nums.set(id, at(kid(n, 'abstractNumId'), 'val') ?? '')
		anew.set(id, new Map(kids(n, 'lvlOverride').flatMap((o) => { const s = num(at(kid(o, 'startOverride'), 'val')); return s === undefined ? [] : [[num(at(o, 'ilvl')) ?? 0, Math.max(0, Math.min(1e6, s))] as [number, number]] })))
	}
	const mark = ([id, lvl]: [string, number]) => {
		const key = nums.get(id) ?? '', p = plan.get(key), l = p?.get(lvl); if (!l || id === '0') return undefined
		if (l.how === 'bullet') return '•'; if (l.how === 'none') return ''
		const c = seen.get(key) ?? []; seen.set(key, c); if (!begun.has(id)) { begun.add(id); for (const k of anew.get(id)?.keys() ?? []) if (k < c.length) delete c[k] }
		c.length = Math.max(c.length, lvl + 1); c[lvl] = (c[lvl] ?? (anew.get(id)?.get(lvl) ?? l.from) - 1) + 1; c.length = lvl + 1
		return l.text.replace(/%(\d)/g, (_, k) => { const q = p!.get(k - 1); return count(c[k - 1] ?? q?.from ?? 1, k - 1 === lvl ? l.how : q?.how ?? 'decimal') })
	}
	const pages: Block[][] = [[]]; let depth = 0, boxes = 0
	const cut = () => { if (!depth && pages[pages.length - 1].length) pages.push([]) }
	async function runs(p: Element, st: Partial<Run>, out: Run[], href?: string, sheet?: () => void) {
		for (const e of kids(p)) {
			if (e.localName === 'hyperlink') await runs(e, st, out, web(rel.get(at(e, 'id') ?? '')?.to), sheet)
			else if (['ins', 'moveTo', 'smartTag', 'fldSimple', 'sdt', 'sdtContent'].includes(e.localName)) await runs(e, st, out, href, sheet)
			else if (e.localName === 'r') {
				const rp = kid(e, 'rPr'), f: Partial<Run> = { ...st, ...whole(at(kid(rp, 'rStyle'), 'val')).run, ...look(rp), href }
				for (const x of [...kids(e), ...kids(kid(e, 'AlternateContent', 'Choice'))]) switch (x.localName) {
					case 't': out.push({ ...f, t: x.textContent ?? '' }); break
					case 'tab': out.push({ ...f, t: '\t' }); break
					case 'noBreakHyphen': out.push({ ...f, t: '\u2011' }); break
					case 'cr': out.push({ ...f, t: '\n' }); break
					case 'br': at(x, 'type') === 'page' ? sheet?.() : out.push({ ...f, t: '\n' }); break
					case 'lastRenderedPageBreak': sheet?.(); break
					case 'drawing': case 'pict': {
						const id = at(all(x, 'blip')[0], 'embed') ?? at(all(x, 'imagedata')[0], 'id'), to = id ? rel.get(id) : undefined, img = to && !to.out ? await pics.of(to.to, () => z.bytes(to.to)) : undefined
						if (img) out.push({ t: at(all(x, 'docPr')[0], 'descr') ?? '', img, w: (num(at(all(x, 'extent')[0], 'cx')) ?? 0) / 12700 || undefined })
						else if (boxes < 2) { boxes++; for (const y of all(x, 'txbxContent').slice(0, 20)) for (const q of kids(y, 'p')) { await runs(q, st, out); out.push({ t: '\n' }) } boxes-- }
					}
				}
			}
		}
	}
	async function para(p: Element, into: Block[] | null): Promise<void> {
		const pp = kid(p, 'pPr'), st = whole(at(kid(pp, 'pStyle'), 'val') ?? usual), li = list(pp) ?? st.num, m = li && mark(li)
		const make = (): Para => ({ k: 'p', runs: [], h: st.h, align: at(kid(pp, 'jc'), 'val') ?? st.align, li: m, lvl: li?.[1], fill: hex(at(kid(pp, 'shd'), 'fill')) ?? st.fill })
		if (on(kid(pp, 'pageBreakBefore'))) cut()
		let o = make(); const first = o, put = () => (into ?? pages[pages.length - 1]).push(o)
		const rs: Run[] = []
		await runs(p, { ...base, ...st.run }, rs, undefined, into ? undefined : () => { o.runs = rs.splice(0); if (o.runs.some((r) => r.t.trim() || r.img)) { put(); o = make(); o.li = undefined } cut() })
		o.runs = rs; put(); void first
	}
	async function walk(e: Element, into: Block[] | null) {
		for (const x of kids(e)) {
			if (few && (pages.length > 1 || pages[0].length > 60)) return
			if (x.localName === 'p') await para(x, into)
			else if (x.localName === 'tbl') {
				const t: Table = { k: 't', rows: [] }; (into ?? pages[pages.length - 1]).push(t); depth++
				const open = new Map<number, { down?: number }>()
				for (const r of kids(x, 'tr')) {
					const cells: Table['rows'][0]['cells'] = []; let c = 0
					for (const q of kids(r, 'tc')) {
						const tp = kid(q, 'tcPr'), span = num(at(kid(tp, 'gridSpan'), 'val')) ?? 1, vm = kid(tp, 'vMerge')
						if (vm && at(vm, 'val') !== 'restart' && open.get(c)) open.get(c)!.down = (open.get(c)!.down ?? 1) + 1
						else { const body: Block[] = []; await walk(q, body); const cell = { body, span: span > 1 ? span : undefined, down: undefined, fill: hex(at(kid(tp, 'shd'), 'fill')) }; cells.push(cell); vm ? open.set(c, cell) : open.delete(c) }
						c += span
					}
					t.rows.push({ cells })
				}
				depth--
			} else if (['sdt', 'sdtContent', 'ins', 'moveTo', 'customXml'].includes(x.localName)) await walk(x, into)
		}
	}
	const body = kid(d.documentElement, 'body'); if (body) await walk(body, null)
	const size = all(d, 'pgSz').pop(), mar = all(d, 'pgMar').pop(), width = (num(at(size, 'w')) ?? 11906) / 20
	return { k: 'text', pages: pages.filter((p) => p.length), width, pad: Math.min(width * .2, (num(at(mar, 'left')) ?? 1417) / 20) }
}

// ---------------------------------------------------------------- Excel

const col = (ref: string) => { let n = 0; for (const c of ref) { const k = c.charCodeAt(0); if (k < 65 || k > 90) break; n = n * 26 + k - 64 } return n - 1 }
export const letters = (i: number) => letter(i + 1).toUpperCase()
export const ROWS = 500, COLS = 60
const kept = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>()
const numbers = (lang: string, o: Intl.NumberFormatOptions) => { const k = 'n' + lang + JSON.stringify(o); let f = kept.get(k); if (!f) kept.set(k, f = new Intl.NumberFormat(lang, o)); return f as Intl.NumberFormat }
const dates = (lang: string, o: Intl.DateTimeFormatOptions) => { const k = 'd' + lang + JSON.stringify(o); let f = kept.get(k); if (!f) kept.set(k, f = new Intl.DateTimeFormat(lang, o)); return f as Intl.DateTimeFormat }
const two = (n: number) => String(n).padStart(2, '0')
/** The formats people meet every day; anything stranger is shown as the plain number. */
export function shown(v: number, f: string, lang: string): string {
	f = f.slice(0, 255)
	const part = f.split(';')[v < 0 && f.includes(';') ? 1 : 0], g = part.replace(/"([^"]*)"/g, '\u0001$1\u0002').replace(/\[\$([^\]-]*)[^\]]*\]/g, '\u0001$1\u0002').replace(/\\(.)/g, '\u0001$1\u0002').replace(/\[[^\]]*\]|_.|\*./g, ''), bare = g.replace(/\u0001[^\u0002]*\u0002/g, '')
	// A length of time, not a time of day: 37 hours stay 37 hours.
	const long = part.match(/\[(h+|m+|s+)\]/i)?.[1][0].toLowerCase(), brief = !long && /^\s*m+:s+/i.test(bare)
	if (long || brief) {
		const s = Math.round(Math.abs(v) * 86400), m = Math.floor(s / 60), sec = /s/i.test(bare) ? ':' + two(s % 60) : ''
		return (v < 0 ? '-' : '') + (long === 's' ? String(s) : long === 'h' ? `${Math.floor(s / 3600)}${/m/i.test(bare) ? ':' + two(m % 60) : ''}${sec}` : (long ? String(m) : two(m % 60)) + sec)
	}
	if (/[ymdhs]/i.test(bare) && !/general/i.test(bare)) {
		const d = new Date(Math.round((v - 25569) * 86400) * 1000), o: Intl.DateTimeFormatOptions = { timeZone: 'UTC' }
		if (/y|d|mmm/i.test(bare)) Object.assign(o, { ...(/y/i.test(bare) && { year: 'numeric' }), ...(/m/i.test(bare.replace(/am?\/pm?|h+[^a-z]*m+|m+[^a-z]*s+/gi, '')) && { month: /mmm/i.test(bare) ? 'short' : '2-digit' }), ...(/d/i.test(bare) && { day: '2-digit' }) })
		if (/h/i.test(bare)) Object.assign(o, { hour: '2-digit', minute: '2-digit', ...(/s/i.test(bare) && { second: '2-digit' }) })
		return Number.isNaN(+d) ? String(v) : dates(lang, o).format(d)
	}
	if (/general/i.test(bare) || !/[0#]/.test(bare) || /[?\d#]\/[?\d#]/.test(bare)) return numbers(lang, { maximumFractionDigits: 9, useGrouping: false }).format(v)
	const less = (bare.match(/[0#](,+)[^0#,]*$/)?.[1].length ?? 0) + (bare.match(/[0#](,+)\./)?.[1].length ?? 0); v /= 1000 ** Math.min(9, less) // 0.0,, means millions
	const dec = bare.match(/\.([0#]+)/)?.[1] ?? '', pct = bare.includes('%'), n = numbers(lang, { style: pct ? 'percent' : 'decimal', minimumIntegerDigits: Math.min(21, Math.max(1, bare.split('.')[0].replace(/[^0]/g, '').length)), minimumFractionDigits: Math.min(20, dec.replace(/#/g, '').length), maximumFractionDigits: Math.min(20, dec.length), useGrouping: /[#0],[#0]/.test(bare) }).format(f.includes(';') && v < 0 ? -v : v)
	if (pct) return n
	const mask = g.replace(/\u0001[^\u0002]*\u0002/g, (x) => ' '.repeat(x.length)), first = mask.search(/[0#]/), last = Math.max(mask.lastIndexOf('0'), mask.lastIndexOf('#')), clean = (s: string) => s.replace(/[\u0001\u0002?]/g, '')
	return clean(g.slice(0, first)) + n + clean(g.slice(last + 1).replace(/^,+/, ''))
}
const BUILT: Record<number, string> = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 14: 'dd/mm/yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm', 19: 'h:mm:ss', 20: 'h:mm', 21: 'h:mm:ss', 22: 'dd/mm/yyyy h:mm', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss' }
export async function excel(z: Zip, lang: string, few = false): Promise<Paper> {
	const main = 'xl/workbook.xml', d = await z.xml(main); if (!d) throw new Error('no workbook')
	const [rel, ss, st] = await Promise.all([relations(z, main), z.xml('xl/sharedStrings.xml'), z.xml('xl/styles.xml')])
	const texts = kids(ss?.documentElement, 'si').map((s) => all(s, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent).join(''))
	const root = st?.documentElement, forms = new Map(all(kid(root, 'numFmts'), 'numFmt').map((f) => [num(at(f, 'numFmtId')) ?? 0, at(f, 'formatCode') ?? '']))
	const fonts = kids(kid(root, 'fonts'), 'font').map((f) => ({ b: on(kid(f, 'b')) || undefined, i: on(kid(f, 'i')) || undefined, color: hex(at(kid(f, 'color'), 'rgb')?.slice(-6)) })), fills = kids(kid(root, 'fills'), 'fill').map((f) => hex(at(kid(f, 'patternFill', 'fgColor'), 'rgb')?.slice(-6)))
	const looks = kids(kid(root, 'cellXfs'), 'xf').map((x) => ({ f: ((id) => forms.get(id) ?? BUILT[id] ?? 'General')(num(at(x, 'numFmtId')) ?? 0), ...fonts[num(at(x, 'fontId')) ?? 0], fill: fills[num(at(x, 'fillId')) ?? 0], align: at(kid(x, 'alignment'), 'horizontal') }))
	for (const l of looks) if (!l.fill && l.color && /^#?f[a-f\d]f[a-f\d]f[a-f\d]$/i.test(l.color)) l.color = undefined // white on a ground that is not known here would be nothing at all
	const old = ['1', 'true'].includes(at(kid(d.documentElement, 'workbookPr'), 'date1904') ?? '') ? 1462 : 0, sheets: Grid[] = [], ROW = few ? 16 : ROWS
	for (const s of all(d, 'sheet').filter((s) => !/hidden/i.test(at(s, 'state') ?? '')).slice(0, few ? 1 : 40)) {
		const to = rel.get(at(s, 'id') ?? '')?.to, x = to ? await z.xml(to) : null, g: Grid = { name: at(s, 'name') ?? '', cols: [], rows: [], more: false }; if (!x) continue
		for (const c of kids(kid(x.documentElement, 'cols'), 'col')) for (let i = Math.max(1, Math.floor(num(at(c, 'min')) ?? 1)); i <= Math.min(COLS, num(at(c, 'max')) ?? 0); i++) g.cols[i - 1] = yes(at(c, 'hidden')) ? 0 : Math.round((num(at(c, 'width')) ?? 9) * 7 + 5)
		const rows = kids(kid(x.documentElement, 'sheetData'), 'row'); g.more = rows.length > ROW; let r = 0
		for (const w of rows.slice(0, ROW)) {
			r = num(at(w, 'r')) ?? r + 1; const cells: (Cell | undefined)[] = []; let i = -1; if (yes(at(w, 'hidden'))) continue
			for (const c of kids(w, 'c')) {
				i = at(c, 'r') ? col(at(c, 'r')!) : i + 1; if (i >= COLS) { g.more = true; break }
				const { f = 'General', ...l } = looks[num(at(c, 's')) ?? 0] ?? {}, v = kid(c, 'v')?.textContent ?? '', type = at(c, 't'), o: Cell = { ...l, v: '' }
				if (type === 's') o.v = texts[+v] ?? ''; else if (type === 'inlineStr') o.v = all(c, 't').map((t) => t.textContent).join(''); else if (type === 'b') o.v = v === '1' ? '✓' : '✗'; else if (type === 'str' || type === 'e') o.v = v
				else if (type === 'd') { const at = Date.parse(/[zZ]$|[+-]\d\d:\d\d$/.test(v) ? v : v.includes('T') ? v + 'Z' : v); o.num = true; o.v = Number.isNaN(at) ? v : shown(at / 864e5 + 25569, /general/i.test(f) ? 'dd/mm/yyyy' : f, lang) }
				else if (v !== '') { o.num = true; o.v = Number.isFinite(+v) ? shown(+v + (/y|d|mmm/i.test(f.replace(/"[^"]*"|\[[^\]]*\]/g, '')) ? old : 0), f, lang) : v }
				cells[i] = o
			}
			g.rows.push({ n: r, cells })
		}
		let left = 6e4 // cells that may be joined in one sheet
		for (const m of all(x, 'mergeCell').slice(0, 3000)) {
			if (left < 0) break
			const [a, b = a] = (at(m, 'ref') ?? '').split(':'), c1 = col(a), c2 = Math.min(COLS - 1, col(b)), r1 = +a.replace(/\D/g, ''), r2 = +b.replace(/\D/g, ''), hit = g.rows.filter((q) => q.n >= r1 && q.n <= r2); if (!hit.length || hit[0].n !== r1 || c1 < 0) continue
			left -= hit.length * (c2 - c1 + 1)
			hit.forEach((q, k) => { for (let c = c1; c <= c2; c++) if (k || c > c1) q.cells[c] = { v: '', gone: true } }); hit[0].cells[c1] = { ...(hit[0].cells[c1] ?? { v: '' }), span: c2 - c1 + 1, down: hit.length }
		}
		sheets.push(g)
	}
	return { k: 'grid', sheets }
}

// ---------------------------------------------------------------- PowerPoint

export async function slides(z: Zip, pics: Pictures, most = 200): Promise<Paper> {
	const main = 'ppt/presentation.xml', d = await z.xml(main); if (!d) throw new Error('no presentation')
	const rel = await relations(z, main), size = kid(d.documentElement, 'sldSz'), W = num(at(size, 'cx')) ?? 12192000, H = num(at(size, 'cy')) ?? 6858000, out: Slide[] = []
	const parts = new Map<string, Promise<{ d: Document | null, rel: Awaited<ReturnType<typeof relations>> }>>(), part = (p: string) => { let x = parts.get(p); if (!x) parts.set(p, x = Promise.all([z.xml(p), relations(z, p)]).then(([d, rel]) => ({ d, rel }))); return x }
	const up = async (p: string, type: string) => { const to = [...(await part(p)).rel.values()].find((r) => r.type === type)?.to; return to ? { ...(await part(to)), at: to } : null }
	const places = new WeakMap<Document, Element[]>()
	for (const id of kids(kid(d.documentElement, 'sldIdLst'), 'sldId').slice(0, most)) {
		// The number of the slide and the way to it are both called id; the way has a namespace.
		const to = rel.get(id.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? id.getAttribute('r:id') ?? '')?.to; if (!to) continue
		const s = await part(to), layout = await up(to, 'slideLayout'), master = layout ? await up(layout.at, 'slideMaster') : null, theme = master ? await up(master.at, 'theme') : null; if (!s.d || at(s.d.documentElement, 'show') === '0') continue
		const scheme = new Map(kids(all(theme?.d, 'clrScheme')[0]).map((c) => [c.localName, hex(at(kids(c)[0], 'val')) ?? hex(at(kids(c)[0], 'lastClr'))])), map = all(master?.d, 'clrMap')[0]
		const color = (e?: Element): string | undefined => {
			const c = kids(e).find((x) => ['srgbClr', 'schemeClr', 'sysClr', 'prstClr'].includes(x.localName)); if (!c) return undefined
			const n = at(c, 'val') ?? '', raw = c.localName === 'srgbClr' ? hex(n) : c.localName === 'sysClr' ? hex(at(c, 'lastClr')) : c.localName === 'prstClr' ? (/^[a-z]+$/i.test(n) ? n : undefined) : scheme.get(at(map, n) ?? n); if (!raw?.startsWith('#')) return raw
			const mod = (num(at(kid(c, 'lumMod'), 'val')) ?? 1e5) / 1e5, off = (num(at(kid(c, 'lumOff'), 'val')) ?? 0) / 1e5; if (mod === 1 && !off) return raw
			return '#' + [1, 3, 5].map((i) => Math.round(Math.max(0, Math.min(255, parseInt(raw.slice(i, i + 2), 16) * mod + 255 * off))).toString(16).padStart(2, '0')).join('')
		}
		const solid = (e?: Element) => color(kid(e, 'solidFill')), hold = (e: Element) => all(kids(e).find((x) => /^nv/.test(x.localName)), 'ph')[0]
		const model = (e: Element, doc?: Document | null) => { const h = hold(e); if (!h || !doc) return undefined; const t = at(h, 'type'), i = at(h, 'idx'); let l = places.get(doc); if (!l) places.set(doc, l = all(doc, 'sp').filter((x) => hold(x)).slice(0, 60)); return l.find((x) => i !== undefined && at(hold(x), 'idx') === i && at(hold(x), 'type') === t) ?? l.find((x) => i !== undefined && at(hold(x), 'idx') === i) ?? l.find((x) => (at(hold(x), 'type') ?? 'body').replace('ctrTitle', 'title') === (t ?? 'body').replace('ctrTitle', 'title')) }
		const shapes: Shape[] = []
		type Box = [number, number, number, number, number, number] // where a group moves and stretches what is in it
		const walk = async (tree: Element | undefined, r: typeof s.rel, g: Box, own: boolean) => {
			for (const e of kids(tree)) {
				if (e.localName === 'grpSp') { const x = kid(e, 'grpSpPr', 'xfrm'), o = kid(x, 'off'), k = kid(x, 'ext'), co = kid(x, 'chOff'), ck = kid(x, 'chExt'), sx = (num(at(k, 'cx')) ?? 1) / (num(at(ck, 'cx')) || 1), sy = (num(at(k, 'cy')) ?? 1) / (num(at(ck, 'cy')) || 1); await walk(e, r, x ? [g[0] + ((num(at(o, 'x')) ?? 0) - g[4]) * g[2], g[1] + ((num(at(o, 'y')) ?? 0) - g[5]) * g[3], g[2] * sx, g[3] * sy, num(at(co, 'x')) ?? 0, num(at(co, 'y')) ?? 0] : g, own); continue }
				if (!['sp', 'pic', 'graphicFrame', 'cxnSp'].includes(e.localName) || (!own && hold(e)) || shapes.length > 800) continue
				const lay = model(e, layout?.d), mas = model(lay ?? e, master?.d), sp = kid(e, 'spPr'), x = kid(sp, 'xfrm') ?? kid(e, 'xfrm') ?? kid(lay, 'spPr', 'xfrm') ?? kid(mas, 'spPr', 'xfrm'); if (!x) continue
				const o = kid(x, 'off'), k = kid(x, 'ext'), geo = at(kid(sp, 'prstGeom'), 'prst'), q: Shape = { x: (g[0] + ((num(at(o, 'x')) ?? 0) - g[4]) * g[2]) / W * 100, y: (g[1] + ((num(at(o, 'y')) ?? 0) - g[5]) * g[3]) / H * 100, w: (num(at(k, 'cx')) ?? 0) * g[2] / W * 100, h: (num(at(k, 'cy')) ?? 0) * g[3] / H * 100, fill: solid(sp) ?? (kid(sp, 'noFill') ? undefined : color(kid(e, 'style', 'fillRef'))), line: solid(kid(sp, 'ln')), round: geo === 'ellipse', turn: (num(at(x, 'rot')) ?? 0) / 60000 || undefined }
				const blip = at(all(kid(e, 'blipFill') ?? kid(sp, 'blipFill'), 'blip')[0], 'embed'), pic = blip ? r.get(blip) : undefined; if (pic && !pic.out) q.img = await pics.of(pic.to, () => z.bytes(pic.to))
				const tb = kid(e, 'txBody'), kind = at(hold(e), 'type') ?? '', head = /title/i.test(kind), ways = [kid(tb, 'lstStyle'), kid(lay, 'txBody', 'lstStyle'), kid(mas, 'txBody', 'lstStyle'), hold(e) ? kid(master?.d?.documentElement, 'txStyles', head ? 'titleStyle' : 'bodyStyle') : undefined]
				if (['dt', 'ftr', 'sldNum'].includes(kind) && !tb?.textContent) continue
				const para = (p: Element): Para => {
					const pp = kid(p, 'pPr'), lvl = num(at(pp, 'lvl')) ?? 0, w = ways.map((y) => kid(y, `lvl${lvl + 1}pPr`)), pick = <T,>(f: (y?: Element) => T | undefined) => { for (const y of w) { const v = f(y); if (v !== undefined) return v } return undefined }
					const runs: Run[] = kids(p).filter((y) => ['r', 'br', 'fld'].includes(y.localName)).map((y) => { const rp = kid(y, 'rPr'), get = (n: string) => at(rp, n) ?? pick((v) => at(kid(v, 'defRPr'), n)), link = at(kid(rp, 'hlinkClick'), 'id'); return { t: y.localName === 'br' ? '\n' : kid(y, 't')?.textContent ?? '', size: (num(get('sz')) ?? 1800) / 100, b: get('b') === '1' || undefined, i: get('i') === '1' || undefined, u: ![undefined, 'none'].includes(get('u')) || undefined, color: solid(rp) ?? color(kid(e, 'style', 'fontRef')) ?? pick((v) => solid(kid(v, 'defRPr'))), href: web(link ? r.get(link)?.to : undefined) } })
					const bu = kid(pp, 'buNone') ? '' : at(kid(pp, 'buChar'), 'char') ?? (kid(pp, 'buAutoNum') ? '•' : pick((v) => (kid(v, 'buNone') ? '' : at(kid(v, 'buChar'), 'char')))); return { k: 'p', runs, lvl, align: at(pp, 'algn') ?? pick((v) => at(v, 'algn')), li: bu && !head && runs.some((y) => y.t.trim()) ? '•' : undefined }
				}
				if (tb) { q.body = kids(tb, 'p').map(para); q.v = (at(kid(tb, 'bodyPr'), 'anchor') ?? at(kid(lay, 'txBody', 'bodyPr'), 'anchor') ?? at(kid(mas, 'txBody', 'bodyPr'), 'anchor') ?? 't') as Shape['v'] }
				const tbl = all(e, 'tbl')[0]; if (tbl) q.body = kids(tbl, 'tr').map((tr) => ({ k: 'p', runs: kids(tr, 'tc').flatMap((tc, i) => [{ t: i ? '   |   ' : '', size: 14 }, ...kids(kid(tc, 'txBody'), 'p').flatMap((p) => para(p).runs)]) }))
				if (q.body?.some((p) => p.runs.some((y) => y.t.trim())) || q.img || q.fill || q.line) shapes.push(q)
			}
		}
		const all1: Box = [0, 0, 1, 1, 0, 0]
		if (at(s.d.documentElement, 'showMasterSp') !== '0') { if (master && at(layout?.d?.documentElement, 'showMasterSp') !== '0') await walk(all(master.d, 'spTree')[0], master.rel, all1, false); if (layout) await walk(all(layout.d, 'spTree')[0], layout.rel, all1, false) }
		await walk(all(s.d, 'spTree')[0], s.rel, all1, true)
		const bg = [s, layout, master].map((x) => all(x?.d, 'bg')[0]).find(Boolean); out.push({ bg: solid(kid(bg, 'bgPr')) ?? color(kid(bg, 'bgRef')), shapes })
	}
	return { k: 'slides', slides: out, w: W / 12700, h: H / 12700 }
}
