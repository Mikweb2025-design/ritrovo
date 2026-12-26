import { all, at, hex, joined, kid, kids, web, type Block, type Cell, type Grid, type Para, type Paper, type Pictures, type Run, type Shape, type Table } from './model'
import { COLS, ROWS } from './ooxml'
import type { Zip } from './zip'

/** Any length to points. */
const pt = (s?: string) => { const m = s?.match(/^(-?[\d.]+)(cm|mm|in|pt|px)$/); return m ? +m[1] * { cm: 28.35, mm: 2.835, in: 72, pt: 1, px: .75 }[m[2] as 'cm']! : undefined }
interface Style { run: Partial<Run>, align?: string, fill?: string, w?: number, cut?: boolean, base?: string, page?: string, hide?: boolean }

/** LibreOffice's own formats: text, table and slides have one grammar. */
/** The rows of this table, not those of a table inside one of its cells. */
const inside = (t: Element, name: string): Element[] => kids(t).flatMap((x) => (x.localName === name ? [x] : new RegExp(`^${name}s$|^table-(header|row-group|column-group|header-rows|header-columns)`).test(x.localName) ? inside(x, name) : []))
const gone = (e: Element) => ['collapse', 'filter'].includes(at(e, 'visibility') ?? '')
export async function open(z: Zip, pics: Pictures, few = false): Promise<Paper> {
	const [d, sd] = await Promise.all([z.xml('content.xml'), z.xml('styles.xml')]); if (!d) throw new Error('no content')
	const styles = new Map<string, Style>()
	for (const s of [...all(sd, 'style'), ...all(d, 'style')]) {
		const t = kid(s, 'text-properties'), p = kid(s, 'paragraph-properties'), c = kid(s, 'table-cell-properties'), g = kid(s, 'graphic-properties'), run: Partial<Run> = {}
		if (at(t, 'font-weight')) run.b = at(t, 'font-weight') !== 'normal'; if (at(t, 'font-style')) run.i = at(t, 'font-style') !== 'normal'
		const u = at(t, 'text-underline-style'), x = at(t, 'text-line-through-style'), pos = at(t, 'text-position'); if (u) run.u = u !== 'none'; if (x) run.s = x !== 'none'; if (pos) run.sup = /^(super|[1-9])/.test(pos) ? 1 : /^(sub|-)/.test(pos) ? -1 : undefined
		const sz = pt(at(t, 'font-size')), co = hex(at(t, 'color')), bg = hex(t?.getAttribute('fo:background-color') ?? undefined); if (sz) run.size = sz; if (co) run.color = co; if (bg) run.mark = bg
		styles.set(`${at(s, 'family')}/${at(s, 'name')}`, { run, align: at(p, 'text-align'), fill: hex(at(c, 'background-color')) ?? (at(g, 'fill') === 'solid' ? hex(at(g, 'fill-color')) : undefined), w: pt(at(kid(s, 'table-column-properties'), 'column-width')), cut: at(p, 'break-before') === 'page', hide: at(kid(s, 'table-properties'), 'display') === 'false' || undefined, base: at(s, 'parent-style-name') })
	}
	const st = (fam: string, name?: string, deep = 0): Style => { const s = name ? styles.get(`${fam}/${name}`) : undefined; if (!s || deep > 12) return { run: {} }; const b = st(fam, s.base, deep + 1); return { ...b, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== undefined)), run: { ...b.run, ...s.run } } }
	const lists = new Map<string, boolean>(); for (const x of [sd, d]) for (const l of all(x, 'list-style')) lists.set(at(l, 'name') ?? '', kids(l)[0]?.localName === 'list-level-style-number')
	const pic = async (f: Element): Promise<string | undefined> => { const h = at(all(f, 'image')[0], 'href'); return h && !/^[a-z]+:/i.test(h) ? pics.of(h, () => z.bytes(joined('', h))) : undefined }
	let boxes = 0
	async function runs(e: Element, f: Partial<Run>, out: Run[]) {
		for (const n of e.childNodes) {
			if (n.nodeType === 3) { const t = (n.textContent ?? '').replace(/\s+/g, ' '); if (t) out.push({ ...f, t }); continue }
			if (n.nodeType !== 1) continue
			const x = n as Element
			switch (x.localName) {
				case 'span': await runs(x, { ...f, ...st('text', at(x, 'style-name')).run }, out); break
				case 'a': await runs(x, { ...f, href: web(at(x, 'href')) }, out); break
				case 's': out.push({ ...f, t: ' '.repeat(Math.min(200, +(at(x, 'c') ?? 1) || 1)) }); break
				case 'tab': out.push({ ...f, t: '\t' }); break; case 'line-break': out.push({ ...f, t: '\n' }); break
				case 'frame': { const img = await pic(x); if (img) out.push({ t: '', img, w: pt(at(x, 'width')) }); else if (boxes < 2) { boxes++; for (const p of kids(kid(x, 'text-box'), 'p')) { await runs(p, f, out); out.push({ t: '\n' }) } boxes-- } break }
				case 'note': case 'annotation': case 'tracked-changes': break
				default: await runs(x, f, out)
			}
		}
	}
	const para = async (p: Element, li?: string, lvl?: number): Promise<Para> => { const s = st('paragraph', at(p, 'style-name')), o: Para = { k: 'p', runs: [], align: s.align, li, lvl, h: p.localName === 'h' ? Math.min(6, +(at(p, 'outline-level') ?? 1) || 1) : at(p, 'style-name') === 'Title' ? 1 : undefined }; await runs(p, s.run, o.runs); return o }
	const last = new Map<string, number>() // where each list stopped, for those that go on after a paragraph
	async function walk(e: Element, put: (b: Block) => void, cut: () => void, lvl = -1, numbered = false) {
		for (const x of kids(e)) switch (x.localName) {
			case 'p': case 'h': if (st('paragraph', at(x, 'style-name')).cut) cut(); put(await para(x)); break
			case 'list': {
				const name = at(x, 'style-name'), nr = name ? lists.get(name) ?? numbered : numbered, key = `${name}|${lvl + 1}`; let i = at(x, 'continue-numbering') === 'true' || at(x, 'continue-list') ? last.get(key) ?? 0 : 0
				for (const it of kids(x, 'list-item')) { let first = true; i = /^\d{1,6}$/.test(at(it, 'start-value') ?? '') ? +at(it, 'start-value')! : i + 1; last.set(key, i); for (const q of kids(it)) if (q.localName === 'p' || q.localName === 'h') { put(await para(q, first ? (nr ? `${i}.` : '•') : '', lvl + 1)); first = false } else if (q.localName === 'list') { const w = document.implementation.createDocument(null, 'x'); const r = w.importNode(x, false); r.append(w.importNode(q, true)); await walk(r, put, cut, lvl + 1, nr) } }
				break
			}
			case 'table': {
				const t: Table = { k: 't', rows: [] }
				for (const r of inside(x, 'table-row')) { const cells: Table['rows'][0]['cells'] = []; for (const c of kids(r, 'table-cell')) { const body: Block[] = []; await walk(c, (b) => body.push(b), () => {}); cells.push({ body, span: +(at(c, 'number-columns-spanned') ?? 0) || undefined, down: +(at(c, 'number-rows-spanned') ?? 0) || undefined, fill: st('table-cell', at(c, 'style-name')).fill }) } t.rows.push({ cells }) }
				put(t); break
			}
			case 'section': case 'table-of-content': case 'index-body': case 'index-title': case 'illustration-index': await walk(x, put, cut, lvl, numbered); break
			case 'soft-page-break': cut(); break
		}
	}
	const body = kid(d.documentElement, 'body'), sheet = kid(body, 'spreadsheet'), show = kid(body, 'presentation') ?? kid(body, 'drawing'), lay = all(sd, 'page-layout-properties')[0], W = pt(at(lay, 'page-width')) ?? 595, H = pt(at(lay, 'page-height')) ?? 842
	if (sheet) {
		const sheets: Grid[] = []
		for (const t of kids(sheet, 'table').filter((t) => !st('table', at(t, 'style-name')).hide).slice(0, few ? 1 : 40)) {
			const g: Grid = { name: at(t, 'name') ?? '', cols: [], rows: [], more: false }; let n = 0, empty = 0
			for (const c of inside(t, 'table-column')) { const w = gone(c) ? 0 : Math.round((st('table-column', at(c, 'style-name')).w ?? 64) * 1.33); for (let i = Math.min(COLS, +(at(c, 'number-columns-repeated') ?? 1) || 1); i > 0 && g.cols.length < COLS; i--) g.cols.push(w) }
			for (const r of inside(t, 'table-row')) {
				if (gone(r)) { n += Math.max(1, +(at(r, 'number-rows-repeated') ?? 1) || 1); continue }
				const cells: (Cell | undefined)[] = []; let i = 0
				for (const c of kids(r)) {
					const rep = Math.max(1, +(at(c, 'number-columns-repeated') ?? 1) || 1), type = at(c, 'value-type'), s = st('table-cell', at(c, 'style-name')), v = kids(c, 'p').map((p) => p.textContent).join('\n')
					for (let k = 0; k < rep && i < COLS; k++, i++) if (c.localName === 'covered-table-cell') cells[i] = { v: '', gone: true }; else if (v || s.fill || +(at(c, 'number-columns-spanned') ?? 0) > 1 || +(at(c, 'number-rows-spanned') ?? 0) > 1) cells[i] = { v, num: ['float', 'currency', 'percentage', 'date', 'time'].includes(type ?? '') || undefined, b: s.run.b, i: s.run.i, color: s.run.color, fill: s.fill, span: +(at(c, 'number-columns-spanned') ?? 0) || undefined, down: +(at(c, 'number-rows-spanned') ?? 0) || undefined }
				}
				const rep = Math.max(1, +(at(r, 'number-rows-repeated') ?? 1) || 1); if (!cells.some((c) => c?.v || c?.gone || (c?.down ?? 0) > 1)) { empty += rep; n += rep; continue }
				for (let k = Math.min(3, empty); k > 0; k--) g.rows.push({ n: n - k + 1, cells: [] }); empty = 0
				for (let k = 0; k < rep; k++) { if (g.rows.length >= (few ? 16 : ROWS)) { g.more = true; break } g.rows.push({ n: ++n, cells }) } if (g.more) break
			}
			const used = Math.max(0, ...g.rows.map((r) => r.cells.length)); g.cols.length = Math.min(g.cols.length, used); sheets.push(g)
		}
		return { k: 'grid', sheets }
	}
	if (show) {
		const slides = await Promise.all(kids(show, 'page').slice(0, few ? 1 : 200).map(async (p) => {
			const shapes: Shape[] = []
			for (const f of all(p, '*').filter((x) => ['frame', 'custom-shape', 'rect', 'ellipse'].includes(x.localName) && x.parentElement?.localName !== 'notes').slice(0, 800)) {
				const x = pt(at(f, 'x')), y = pt(at(f, 'y')), w = pt(at(f, 'width')), h = pt(at(f, 'height')); if (x === undefined || y === undefined || !w || !h) continue
				const s = st(at(f, 'style-name') && styles.has(`presentation/${at(f, 'style-name')}`) ? 'presentation' : 'graphic', at(f, 'style-name')), q: Shape = { x: x / W * 100, y: y / H * 100, w: w / W * 100, h: h / H * 100, img: await pic(f), fill: s.fill, round: f.localName === 'ellipse' }, title = at(f, 'class') === 'title'
				q.body = []; await walk(kid(f, 'text-box') ?? f, (b) => { if (b.k === 'p') { b.runs = b.runs.map((r) => ({ ...r, size: r.size ?? s.run.size ?? (title ? 36 : 22) })); q.body!.push(b) } }, () => {}); if (q.body.length || q.img || q.fill) shapes.push(q)
			}
			return { shapes }
		}))
		return { k: 'slides', slides, w: W, h: H }
	}
	const pages: Block[][] = [[]], text = kid(body, 'text'); if (text) await walk(text, (b) => pages[pages.length - 1].push(b), () => { if (pages[pages.length - 1].length) pages.push([]) })
	return { k: 'text', pages: pages.filter((p) => p.length), width: W, pad: pt(at(lay, 'margin-left')) ?? pt(at(lay, 'margin')) ?? 57 }
}
