import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { hueOf, lanes } from './logic'
import { clock, t } from './nc'
import type { RoomConn } from './room'
import type { Line, Message, Moment } from './types'
import { Icon, Modal, toast } from './ui'
import { kindOf } from './roomview'

/** Every request to the server carries the token; without it Nextcloud refuses even a download. */
export async function load(conn: RoomConn, m: Message): Promise<Blob> {
	const r = await conn.fetch(`/files/${m.id}`)
	return new Blob([await r.arrayBuffer()], { type: m.meta?.mime ?? 'application/octet-stream' })
}
export async function save(conn: RoomConn, m: Message) {
	const a = document.createElement('a')
	a.href = URL.createObjectURL(await load(conn, m)); a.download = m.body; a.click()
	setTimeout(() => URL.revokeObjectURL(a.href), 8000)
}
export const viewable = (m: Message) => /^(image\/(?!svg)|video\/|audio\/|text\/(markdown|plain))/.test(String(m.meta?.mime ?? '')) && (m.meta?.size ?? 0) < 400e6

const inline = (s: string) => s.split(/(\*\*[^*]+\*\*)/).map((p, i) => (i % 2 ? <b key={i}>{p.slice(2, -2)}</b> : p))
/** Only what minutes and transcripts use. Everything stays text, nothing can run. */
function Paper({ text }: { text: string }) {
	return <div class="rtv-paper">{text.split('\n').filter((l) => l.trim()).map((l, i) => {
		const h = l.match(/^(#{1,4})\s+(.*)/), b = l.match(/^\s*[-*]\s+(?:\[( |x)\]\s+)?(.*)/)
		return h ? (h[1].length === 1 ? <h2 key={i}>{h[2]}</h2> : <h3 key={i}>{h[2]}</h3>) : b ? <p key={i} class="li">{b[1] === 'x' ? '☑ ' : b[1] === ' ' ? '☐ ' : ''}{inline(b[2])}</p> : <p key={i} dir="auto">{inline(l)}</p>
	})}</div>
}

interface Past { startedAt: number, endedAt: number, lines: Line[], moments: (Pick<Moment, 'id' | 'kind' | 'body' | 'name' | 'at'>)[] }

/** A recording one can read: click a sentence and the picture jumps there, click a name and only that voice plays. */
function Replay({ src, m, conn }: { src: string, m: Message, conn: RoomConn }) {
	const v = useRef<HTMLVideoElement>(null), list = useRef<HTMLOListElement>(null)
	const [past, setPast] = useState<Past | null>(null), [len, setLen] = useState(0), [at, setAt] = useState(0)
	const [only, setOnly] = useState(''), [tight, setTight] = useState(false), [speed, setSpeed] = useState(1), [q, setQ] = useState('')
	const from = m.meta?.from ?? 0
	useEffect(() => { if (m.meta?.call) conn.api<Past>('GET', `/calls/${m.meta.call}/replay`).then(setPast).catch(() => {}) }, [m.id])
	const rows = useMemo(() => lanes((past?.lines ?? []).map((l) => ({ ...l, from: l.at - from, to: l.at - from + Math.max(1.5, l.seconds ?? 2) })).filter((l) => l.to > 0 && (!len || l.from < len))), [past, len])
	const parts = useMemo(() => rows.flatMap((r) => r.parts).sort((a, b) => a.from - b.from), [rows])
	const pins = (past?.moments ?? []).map((x) => ({ ...x, t: Math.max(0, x.at - from - 6) })).filter((x) => !len || x.t < len)
	const seek = (s: number) => { const el = v.current!; el.currentTime = Math.max(0, s); setAt(s); el.play().catch(() => {}) }
	const now = parts.filter((p) => p.from <= at + 0.3).pop()
	// What the browser records has no length written in it; asking for the very end makes it find out.
	const measure = () => { const el = v.current; if (!el) return; if (Number.isFinite(el.duration)) { setLen(el.duration); return } const ok = () => { if (!Number.isFinite(el.duration)) return; el.removeEventListener('durationchange', ok); setLen(el.duration); el.currentTime = 0 }; el.addEventListener('durationchange', ok); el.currentTime = 1e7 }
	const tick = () => {
		const el = v.current
		if (!el) return
		const s = el.currentTime
		setAt(s)
		if (el.paused || el.seeking || (!only && !tight) || !parts.length) return
		const want = only ? parts.filter((p) => p.actor === only) : parts
		if (want.some((p) => s >= p.from - 0.6 && s <= p.to + 0.8)) return
		const next = want.find((p) => p.from > s)
		if (next) el.currentTime = Math.max(s + 0.1, next.from - 0.4); else if (only) el.pause()
	}
	useEffect(() => { if (v.current) v.current.playbackRate = speed }, [speed])
	useEffect(() => { const li = list.current?.querySelector<HTMLElement>('.on'); if (li) list.current!.scrollTo({ top: li.offsetTop - list.current!.clientHeight / 2, behavior: 'smooth' }) }, [now?.id])
	const found = q.trim().toLowerCase(), w = (s: number) => `${(100 * s) / Math.max(1, len)}%`
	return <div class={'rtv-replay' + (parts.length ? '' : ' bare')}>
		<div class="film">
			<video ref={v} src={src} controls playsInline autoplay onLoadedMetadata={measure} onTimeUpdate={tick} />
			{len > 0 && rows.length > 0 && <div class="lanes" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(), x = (e.clientX - b.left - 104) / (b.width - 104); if (x >= 0) seek(x * len) }}>
				{rows.map((r) => <div class={`lane h${hueOf(r.actor.startsWith('guest:') ? r.name : r.actor)}${only && only !== r.actor ? ' dim' : ''}`} key={r.actor}>
					<button aria-pressed={only === r.actor} title={t('Play only {name}', { name: r.name })} onClick={(e) => { e.stopPropagation(); const x = only === r.actor ? '' : r.actor; setOnly(x); if (x) seek(Math.max(0, r.parts[0].from - 0.4)) }}>{r.name}</button>
					<div>{r.parts.map((p) => <i key={p.id} class={now?.id === p.id ? 'on' : ''} style={{ left: w(Math.max(0, p.from)), width: w(p.to - Math.max(0, p.from)) }} />)}</div></div>)}
				<div class="pins">{pins.map((x) => <button key={x.id} class={x.kind} style={{ left: w(x.t) }} title={`${kindOf(x.kind).label}: ${x.body}`} aria-label={`${kindOf(x.kind).label}: ${x.body}`} onClick={(e) => { e.stopPropagation(); seek(x.t) }}><Icon name={kindOf(x.kind).icon} /></button>)}<span class="head" style={{ left: w(at) }} /></div>
			</div>}
			<div class="bar">{parts.length > 0 && <button class="rtv-btn s" aria-pressed={tight} onClick={() => setTight(!tight)}><Icon name="spark" />{t('Skip the silence')}</button>}
				{[1, 1.5, 2].map((x) => <button key={x} class="rtv-btn s" aria-pressed={speed === x} onClick={() => setSpeed(x)}>{x}×</button>)}</div>
		</div>
		{parts.length > 0 && <div class="words"><input type="search" value={q} placeholder={t('Search in what was said')} aria-label={t('Search in what was said')} onInput={(e) => setQ(e.currentTarget.value)} />
			<ol ref={list}>{parts.filter((p) => !found || (p.name + ' ' + p.body).toLowerCase().includes(found)).map((p) => <li key={p.id} class={now?.id === p.id ? 'on' : ''}><button onClick={() => seek(p.from - 0.4)}><small>{clock(Math.max(0, p.from))} · {p.name}</small><span dir="auto">{p.body}</span></button></li>)}</ol></div>}
	</div>
}

export function Viewer({ m, conn, onClose }: { m: Message, conn: RoomConn, onClose: () => void }) {
	const mime = String(m.meta?.mime ?? ''), [src, setSrc] = useState(''), [text, setText] = useState<string | null>(null)
	useEffect(() => {
		let link = '', off = false
		load(conn, m).then(async (b) => { if (mime.startsWith('text/')) { const x = await b.text(); if (!off) setText(x) } else { link = URL.createObjectURL(b); if (off) URL.revokeObjectURL(link); else setSrc(link) } }).catch(() => { if (!off) { toast(t('This file can not be opened any more. It may have been moved or deleted.')); onClose() } })
		return () => { off = true; if (link) URL.revokeObjectURL(link) }
	}, [m.id])
	return <Modal wide title={m.body} onClose={onClose}>
		<div class="rtv-view">{text !== null ? <Paper text={text} /> : !src ? <div class="rtv-wait" /> : mime.startsWith('image/') ? <img src={src} alt={m.body} /> : <Replay src={src} m={m} conn={conn} />}
			<p class="acts"><button class="rtv-btn s" onClick={() => save(conn, m).catch(() => toast(t('That did not work. Please try again.')))}><Icon name="down" />{t('Download')}</button></p></div>
	</Modal>
}
