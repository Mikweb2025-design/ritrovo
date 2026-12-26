import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist'
import { n, t } from './nc'
import { bytes } from './parcels'
import type { RoomConn } from './room'
import type { Message } from './types'
import { Icon, attempt } from './ui'
import { save } from './viewer'
import { open, pdfjs, type Opened } from './papers/open'
import { web } from './papers/model'
import { Lines, Marks, Page, Sheets, SlideView } from './papers/sheets'

interface Link { x: number, y: number, w: number, h: number, to?: string, page?: number }
/** One page of a PDF. It is painted when it comes near and forgotten when it is far, so that a long book fits into a phone. */
function PdfPage({ pdf, i, wide, size, go }: { pdf: PDFDocumentProxy, i: number, wide: number, size: { w: number, h: number }, go: (page: number) => void }) {
	const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), tl = useRef<HTMLDivElement>(null), [near, setNear] = useState(false), [page, setPage] = useState<PDFPageProxy | null>(null), [links, setLinks] = useState<Link[]>([])
	useEffect(() => { const o = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root: box.current!.closest('.desk'), rootMargin: '1400px 0px' }); o.observe(box.current!); return () => o.disconnect() }, [])
	useEffect(() => { if (!near || page) return; let on = true; void pdf.getPage(i).then((p) => { if (on) setPage(p) }).catch(() => {}); return () => { on = false } }, [near])
	const own = page?.getViewport({ scale: 1 }), h = Math.round(wide * (own ? own.height / own.width : size.h / size.w))
	const by = useRef(near); by.current = near
	useEffect(() => {
		const c = cv.current
		if (!page || !c) return
		if (!near) { page.cleanup(); c.width = 0; tl.current!.replaceChildren(); return }
		let off = false; const v = page.getViewport({ scale: wide / page.getViewport({ scale: 1 }).width }), dense = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(1.6e7 / (v.width * v.height))), tmp = document.createElement('canvas'); tmp.width = Math.round(v.width * dense); tmp.height = Math.round(v.height * dense)
		const job = page.render({ canvas: tmp, viewport: v, transform: dense === 1 ? undefined : [dense, 0, 0, dense, 0, 0] } as any)
		job.promise.then(async () => {
			if (off) return
			c.width = tmp.width; c.height = tmp.height; c.getContext('2d')!.drawImage(tmp, 0, 0); tmp.width = 0
			const { TextLayer } = await pdfjs(), el = tl.current; if (off || !el) return
			el.replaceChildren(); el.style.setProperty('--total-scale-factor', String(v.scale)); await new TextLayer({ textContentSource: page.streamTextContent(), container: el, viewport: v }).render()
			const found: Link[] = []
			for (const a of await page.getAnnotations()) if (a.subtype === 'Link' && a.rect) { const [x1, y1] = v.convertToViewportPoint(a.rect[0], a.rect[1]), [x2, y2] = v.convertToViewportPoint(a.rect[2], a.rect[3]), r = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1) }, to = web(a.url); if (to) found.push({ ...r, to }); else if (a.dest) { try { const d = typeof a.dest === 'string' ? await pdf.getDestination(a.dest) : a.dest; if (d?.[0]) found.push({ ...r, page: await pdf.getPageIndex(d[0]) + 1 }) } catch { /* it leads nowhere */ } } }
			if (!off) setLinks(found)
		}).catch(() => {})
		return () => { off = true; job.cancel(); job.promise.catch(() => {}).then(() => { if (!by.current) page.cleanup() }) } // the pictures of a scanned book are large
	}, [page, near, wide])
	return <div class="pg pdf" ref={box} data-page={i} style={{ width: wide, height: h }}><canvas ref={cv} role="img" aria-label={t('Page {n}', { n: i })} /><div class="textLayer" ref={tl} />{near && links.map((l, k) => { const at = { left: l.x, top: l.y, width: l.w, height: l.h }; return l.to ? <a key={k} href={l.to} target="_blank" rel="noopener noreferrer" aria-label={l.to} style={at} /> : <button key={k} aria-label={t('Page {n}', { n: l.page! })} style={at} onClick={() => go(l.page!)} /> })}</div>
}

/** A document on the table: any page, any size, and a way to talk about just this place. */
export function Reader({ m, conn, onClose, start = 1 }: { m: Message, conn: RoomConn, onClose: () => void, start?: number }) {
	const [x, set] = useState<Opened | null>(null), [bad, setBad] = useState(false), [far, setFar] = useState(0), [zoom, setZoom] = useState(1), [wide, setWide] = useState(0), [at, setAt] = useState(1), [size, setSize] = useState<{ w: number, h: number } | null>(null)
	const box = useRef<HTMLDialogElement>(null), desk = useRef<HTMLElement>(null), end = useRef(onClose), keep = useRef<number | null>(null); end.current = onClose
	useEffect(() => { const d = box.current!; d.showModal(); return () => d.close() }, [])
	useEffect(() => {
		let on = true, held: Opened | null = null; const stop = new AbortController()
		open(conn, m, (p) => on && setFar(p), stop.signal).then(async (o) => { held = o; if (!on) return o.free(); if ('pdf' in o) { const v = (await o.pdf.getPage(1)).getViewport({ scale: 1 }); if (!on) return; setSize({ w: v.width, h: v.height }) } set(o) }).catch(() => { if (on) setBad(true) })
		return () => { on = false; stop.abort(); held?.free() }
	}, [m.id])
	useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setWide(Math.floor(e.contentRect.width))); o.observe(desk.current!); return () => o.disconnect() }, [])
	const pages = !x ? 0 : 'pdf' in x ? x.pdf.numPages : 'paper' in x ? (x.paper.k === 'text' ? x.paper.pages.length : x.paper.k === 'slides' ? x.paper.slides.length : 0) : 0
	const nodes = () => [...desk.current!.querySelectorAll<HTMLElement>('[data-page]')], go = (p: number, soft = true) => { const e = nodes()[Math.max(1, Math.min(pages, p)) - 1]; if (e) desk.current!.scrollTo({ top: e.offsetTop - 16, behavior: soft && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' }) }
	useEffect(() => { if (pages && start > 1 && wide) requestAnimationFrame(() => go(start, false)) }, [pages, wide > 0])
	const tick = useRef(0), look = () => { if (tick.current || !pages) return; tick.current = requestAnimationFrame(() => { tick.current = 0; const d = desk.current; if (!d) return; const mid = d.scrollTop + d.clientHeight * .4; let k = 1; for (const e of nodes()) { if (e.offsetTop > mid) break; k = +e.dataset.page! } setAt(k) }) }
	// The place one is reading stays where it is when the paper grows.
	const larger = (f: number) => { const d = desk.current!, z = Math.max(.4, Math.min(5, zoom * f)); if (z === zoom) return; keep.current = (d.scrollTop + d.clientHeight / 2) / Math.max(1, d.scrollHeight); setZoom(z) }
	useLayoutEffect(() => { const d = desk.current; if (keep.current === null || !d) return; d.scrollTop = keep.current * d.scrollHeight - d.clientHeight / 2; d.scrollLeft = (d.scrollWidth - d.clientWidth) / 2; keep.current = null }, [zoom])
	const wheel = useRef(larger); wheel.current = larger
	useEffect(() => {
		const d = desk.current!, w = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); wheel.current(Math.exp(-e.deltaY / 200)) } }; d.addEventListener('wheel', w, { passive: false })
		let from = 0; const gap = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
		const a = (e: TouchEvent) => { if (e.touches.length === 2) from = gap(e) }, b = (e: TouchEvent) => { if (e.touches.length === 2 && from) { e.preventDefault(); const f = gap(e) / from; if (f > 1.12 || f < .89) { wheel.current(f); from = gap(e) } } }, c = () => { from = 0 }
		d.addEventListener('touchstart', a, { passive: true }); d.addEventListener('touchmove', b, { passive: false }); d.addEventListener('touchend', c)
		return () => { d.removeEventListener('wheel', w); d.removeEventListener('touchstart', a); d.removeEventListener('touchmove', b); d.removeEventListener('touchend', c) }
	}, [])
	const keys = (e: KeyboardEvent) => { e.stopPropagation(); if ((e.target as Element).matches('input')) return; const k = e.key; if (k === '+' || k === '=') larger(1.2); else if (k === '-') larger(1 / 1.2); else if (k === '0') larger(1 / zoom); else if (k === 'Escape') onClose(); else if (pages < 2) return; else if (k === 'PageDown' || k === 'ArrowRight') go(at + 1); else if (k === 'PageUp' || k === 'ArrowLeft') go(at - 1); else if (k === 'Home') go(1); else if (k === 'End') go(pages); else return; e.preventDefault() }
	const talk = () => { const say = conn.speak; onClose(); say?.(m, pages > 1 ? t('Page {n}: ', { n: at }) : '') }
	const room = Math.max(260, wide - (wide < 700 ? 16 : 56)), body = useMemo(() => {
		if (!x || !wide) return null
		if ('pdf' in x) return size && Array.from({ length: x.pdf.numPages }, (_, i) => <PdfPage key={i} pdf={x.pdf} i={i + 1} size={size} wide={Math.round(Math.min(room, Math.max(620, Math.min(960, size.w * 1.34))) * zoom)} go={go} />)
		if ('marks' in x) return <div class="pg md" style={{ zoom }}><Marks list={x.marks} /></div>
		if ('text' in x) return <div class="fit" style={{ zoom }}><Lines text={x.text} /></div>
		const p = x.paper
		if (p.k === 'grid') return <div class="fit" style={{ zoom }}><Sheets x={p} /></div>
		if (p.k === 'slides') return p.slides.map((s, i) => <div key={i} data-page={i + 1} class="frame" style={{ width: Math.min(room, 1080) * zoom }}><SlideView x={s} w={p.w} h={p.h} /></div>)
		return p.pages.map((b, i) => <div key={i} data-page={i + 1} style={{ zoom: Math.min(1.15, room / (p.width * 4 / 3)) * zoom }}><Page list={b} width={p.width} pad={p.pad} /></div>)
	}, [x, size, wide, zoom])
	const empty = x && 'paper' in x && !pages && x.paper.k !== 'grid'
	return <dialog class="rtv rtv-read" ref={box} aria-label={m.body} onCancel={(e) => { e.preventDefault(); onClose() }} onKeyDown={keys}>
		<header><button class="x" aria-label={t('Close')} title={t('Close')} onClick={onClose}><Icon name="back" /></button><span><b dir="auto">{m.body}</b><small>{m.name} · {bytes(m.meta?.size ?? 0)}</small></span>
			{conn.speak && <button class="say" onClick={talk} title={pages > 1 ? t('Talk about this page') : t('Reply')}><Icon name="reply" /><em>{pages > 1 ? t('Talk about this page') : t('Reply')}</em></button>}
			<button aria-label={t('Download')} title={t('Download')} onClick={() => attempt(() => save(conn, m))}><Icon name="down" /></button></header>
		<main class="desk" ref={desk} tabIndex={0} aria-label={m.body} onScroll={look}>{bad ? <p class="sorry">{t('This file cannot be shown here. Download it to open it.')}<button class="rtv-btn go" onClick={() => attempt(() => save(conn, m))}><Icon name="down" />{t('Download')}</button></p> : !x ? <div class="get"><i class="upring" style={{ '--p': `${Math.round(far * 100)}%` } as any} role="progressbar" aria-valuenow={Math.round(far * 100)} aria-label={t('Loading')} /></div> : empty ? <p class="sorry">{t('There is nothing in this file.')}</p> : body}</main>
		{x && !bad && <footer>{pages > 1 && <span class="nr"><button aria-label={t('Previous page')} disabled={at <= 1} onClick={() => go(at - 1)}><Icon name="up" /></button><label><input inputMode="numeric" aria-label={t('Page')} value={at} onFocus={(e) => e.currentTarget.select()} onChange={(e) => { const v = parseInt(e.currentTarget.value); if (v) go(v, false); else e.currentTarget.value = String(at) }} /> / {pages}</label><button class="nx" aria-label={t('Next page')} disabled={at >= pages} onClick={() => go(at + 1)}><Icon name="up" /></button></span>}
			<span><button aria-label={t('Smaller')} onClick={() => larger(1 / 1.2)}>−</button><button class="pc" aria-label={t('Original size')} onClick={() => larger(1 / zoom)}>{Math.round(zoom * 100)}%</button><button aria-label={t('Larger')} onClick={() => larger(1.2)}>+</button></span></footer>}
	</dialog>
}
