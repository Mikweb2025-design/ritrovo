import { Fragment, type ComponentChildren, type VNode } from 'preact'
import { useMemo, useState } from 'preact/hooks'
import { n, t } from '../nc'
import type { Block, Grid, Para, Paper, Run, Slide, Table } from './model'
import { letters, type Inline, type Mark } from './plain'

const css = (r: Run, unit: (n: number) => string) => ({ fontWeight: r.b === undefined ? undefined : r.b ? 700 : 400, fontStyle: r.i ? 'italic' : undefined, textDecoration: [r.u && 'underline', r.s && 'line-through'].filter(Boolean).join(' ') || undefined, fontSize: r.size ? unit(r.size * (r.sup ? .68 : 1)) : undefined, color: r.color, background: r.mark, verticalAlign: r.sup ? (r.sup > 0 ? 'super' : 'sub') : undefined })
const pt = (x: number) => `${x}pt`
function Runs({ list, unit = pt }: { list: Run[], unit?: (n: number) => string }) {
	return <>{list.map((r, i) => (r.img ? <img key={i} src={r.img} alt={r.t} style={{ width: r.w ? unit(r.w) : undefined }} /> : r.href ? <a key={i} href={r.href} target="_blank" rel="noopener noreferrer" style={css(r, unit)}>{r.t}</a> : <span key={i} style={css(r, unit)}>{r.t}</span>))}</>
}
const SIDE: Record<string, string> = { center: 'center', ctr: 'center', right: 'end', end: 'end', r: 'end', both: 'justify', justify: 'justify', just: 'justify' }
/** Word writes in white on a dark ground when no colour was chosen. */
const dark = (c: string) => { const m = c.match(/[a-f\d]{2}/gi); return !!m && m.length >= 3 && parseInt(m[0], 16) * .3 + parseInt(m[1], 16) * .59 + parseInt(m[2], 16) * .11 < 110 }
function P({ p, unit }: { p: Para, unit?: (n: number) => string }) {
	const Tag = (p.h ? `h${Math.min(6, p.h)}` : 'p') as 'p'
	return <Tag dir="auto" class={p.li !== undefined ? 'li' : undefined} style={{ textAlign: SIDE[p.align ?? ''] as any, '--lvl': p.lvl ?? 0, background: p.fill, color: p.fill && dark(p.fill) ? '#fff' : undefined } as any}>{p.li !== undefined && <i class="m">{p.li}</i>}{p.runs.length ? <Runs list={p.runs} unit={unit} /> : <br />}</Tag>
}
function T({ x }: { x: Table }) {
	return <div class="tw"><table><tbody>{x.rows.map((r, i) => <tr key={i}>{r.cells.map((c, k) => <td key={k} colSpan={c.span} rowSpan={c.down} style={{ background: c.fill }}><Blocks list={c.body} /></td>)}</tr>)}</tbody></table></div>
}
const Blocks = ({ list }: { list: Block[] }) => <>{list.map((b, i) => (b.k === 'p' ? <P key={i} p={b} /> : b.k === 't' ? <T key={i} x={b} /> : null))}</>

/** A sheet as it lies in front of one; `few` is only what its cover shows. */
export function Page({ list, width, pad, few }: { list: Block[], width: number, pad: number, few?: boolean }) {
	return <div class="pg word" style={{ width: pt(width), padding: `${pt(Math.min(pad, 72))} ${pt(pad)}`, minHeight: pt(width * 1.3) }}><Blocks list={few ? list.slice(0, 26) : list} /></div>
}
export function SlideView({ x, w, h }: { x: Slide, w: number, h: number }) {
	const unit = (s: number) => `${s / w * 100}cqw`
	return <div class="pg slide" style={{ aspectRatio: `${w} / ${h}`, background: x.bg ?? '#fff' }}>{x.shapes.map((s, i) => <div key={i} class={'sh ' + (s.v ?? 't')} style={{ left: `${s.x}%`, top: `${s.y}%`, width: `${s.w}%`, height: `${s.h}%`, background: s.fill, border: s.line ? `${unit(1)} solid ${s.line}` : undefined, borderRadius: s.round ? '50%' : undefined, transform: s.turn ? `rotate(${s.turn}deg)` : undefined }}>
		{s.img && <img src={s.img} alt="" />}{s.body?.map((p, k) => <P key={k} p={p} unit={unit} />)}</div>)}</div>
}
export function GridView({ g, few }: { g: Grid, few?: boolean }) {
	const rows = few ? g.rows.slice(0, 14) : g.rows, wide = Math.min(few ? 8 : 60, Math.max(3, ...rows.map((r) => r.cells.length))), cols = Array.from({ length: wide }, (_, i) => i)
	return <table class="pg grid" style={{ width: 46 + cols.reduce((s, i) => s + (g.cols[i] ?? 86), 0) }}><colgroup><col style={{ width: 46 }} />{cols.map((i) => <col key={i} style={{ width: g.cols[i] ?? 86 }} />)}</colgroup>
		<thead><tr><th />{cols.map((i) => <th key={i} scope="col">{letters(i)}</th>)}</tr></thead>
		<tbody>{rows.map((r, at) => <tr key={r.n}><th scope="row">{r.n}</th>{cols.map((i) => { const c = r.cells[i]; return c?.gone ? null : <td key={i} dir="auto" colSpan={c?.span} rowSpan={few && c?.down ? Math.min(c.down, rows.length - at) : c?.down} class={c?.num ? 'num' : undefined} style={c && { fontWeight: c.b ? 700 : undefined, fontStyle: c.i ? 'italic' : undefined, color: c.color, background: c.fill, textAlign: SIDE[c.align ?? ''] as any }}>{c?.v}</td> })}</tr>)}</tbody></table>
}
export function Sheets({ x }: { x: Extract<Paper, { k: 'grid' }> }) {
	const [i, set] = useState(0), g = x.sheets[i]
	if (!g) return <p class="none">{t('There is nothing in this file.')}</p>
	return <div class="book"><div class="tab"><GridView g={g} />{g.more && <p class="none">{t('Only the beginning of this large table is shown. Download the file for the rest.')}</p>}</div>
		{x.sheets.length > 1 && <nav role="tablist" aria-label={t('Sheets')}>{x.sheets.map((s, k) => <button key={k} role="tab" aria-selected={k === i} onClick={() => set(k)}>{s.name}</button>)}</nav>}</div>
}

// ---------------------------------------------------------------- Markdown

const In = ({ c }: { c: Inline[] }): VNode => <>{c.map((x, i) => (typeof x === 'string' ? <Fragment key={i}>{x}</Fragment> : x.k === 'a' ? <a key={i} href={x.to} target="_blank" rel="noopener noreferrer"><In c={x.c} /></a> : x.k === 'b' ? <b key={i}><In c={x.c} /></b> : x.k === 'i' ? <em key={i}><In c={x.c} /></em> : x.k === 's' ? <s key={i}><In c={x.c} /></s> : <code key={i}>{x.c as ComponentChildren}</code>))}</>
export function Marks({ list }: { list: Mark[] }): VNode {
	return <>{list.map((m, i) => {
		switch (m.k) {
			case 'h': { const H = `h${m.n}` as 'h1'; return <H key={i} dir="auto"><In c={m.c} /></H> }
			case 'p': return <p key={i} dir="auto"><In c={m.c} /></p>
			case 'code': return <pre key={i} dir="ltr"><code>{m.text}</code></pre>
			case 'hr': return <hr key={i} />
			case 'quote': return <blockquote key={i}><Marks list={m.c} /></blockquote>
			case 'table': return <div class="tw" key={i}><table><thead><tr>{m.rows[0].map((c, k) => <th key={k} style={{ textAlign: m.align[k] as any }}><In c={c} /></th>)}</tr></thead><tbody>{m.rows.slice(1).map((r, j) => <tr key={j}>{r.map((c, k) => <td key={k} dir="auto" style={{ textAlign: m.align[k] as any }}><In c={c} /></td>)}</tr>)}</tbody></table></div>
			case 'list': { const L = m.from !== undefined ? 'ol' : 'ul'; return <L key={i} start={m.from}>{m.items.map((x, k) => <li key={k} class={x.done !== undefined ? 'box' : undefined}>{x.done !== undefined && <i class={'tick' + (x.done ? ' on' : '')} role="img" aria-label={x.done ? t('Done') : t('Open')} />}{x.c.length === 1 && x.c[0].k === 'p' ? <span dir="auto"><In c={x.c[0].c} /></span> : <div><Marks list={x.c} /></div>}</li>)}</L> }
		}
	})}</>
}
/** Code and notes with their lines counted. A very long file is shown up to a point where every browser still feels quick. */
export function Lines({ text, few }: { text: string, few?: boolean }) {
	const [all, l] = useMemo(() => { const l = text.replace(/\r/g, '').split('\n'); return [l.length, l.slice(0, few ? 22 : 5000).map((x) => x.slice(0, 4000))] }, [text, few])
	return <div class="pg code" dir="ltr"><ol>{l.map((x, i) => <li key={i}>{x || ' '}</li>)}</ol>{!few && all > l.length && <p class="none">{n('%n more line. Download the file for the rest.', '%n more lines. Download the file for the rest.', all - l.length)}</p>}</div>
}
