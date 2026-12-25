import { useEffect, useRef, useState } from 'preact/hooks'
import { n, t, when } from './nc'
import { plain } from './rich'
import { call as api, type RoomConn } from './room'
import { Forward, type Act } from './talk'
import type { Found, Message, State } from './types'
import { Icon, attempt, toast } from './ui'
import { WALLS, picture, setWall, wall } from './walls'

/** Looks for a word in this conversation, also where nothing has been drawn yet, and walks from place to place. */
export function Find({ conn, go, close }: { conn: RoomConn, go: (m: Found) => Promise<string>, close: () => void }) {
	const [q, setQ] = useState(''), [hits, setHits] = useState<Found[] | null>(null), [at, setAt] = useState(0), box = useRef<HTMLInputElement>(null), run = useRef(0), word = q.trim()
	useEffect(() => { box.current?.focus(); const h = () => box.current?.select(); addEventListener('rtv-find', h); return () => { removeEventListener('rtv-find', h); mark(null, '') } }, [])
	useEffect(() => {
		if (word.length < 2) { setHits(null); mark(null, ''); return }
		let on = true; run.current++
		const i = setTimeout(() => api<Found[]>('GET', `/chats/search?q=${encodeURIComponent(word)}&token=${conn.token}`).then((l) => { if (on) { setHits(l); show(l, 0) } }).catch(() => on && setHits([])), 260)
		return () => { on = false; clearTimeout(i) }
	}, [word])
	const show = async (l: Found[], i: number) => { const mine = ++run.current; setAt(i); const m = l[i]; if (!m) return mark(null, ''); const id = await go(m); if (mine === run.current) mark(document.getElementById(id), word) }
	const step = (d: number) => { if (hits?.length) void show(hits, (at + d + hits.length) % hits.length) }
	return <div class="rtv-seek" role="search"><Icon name="search" />
		<input ref={box} type="search" value={q} placeholder={t('Search in this conversation')} aria-label={t('Search in this conversation')} onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1) } if (e.key === 'Escape') { e.stopPropagation(); close() } }} />
		<small aria-live="polite">{!hits ? '' : hits.length ? t('{n} of {all}', { n: at + 1, all: hits.length }) : t('Nothing found')}</small>
		<button class="rtv-ib" aria-label={t('Further up')} title={t('Further up')} disabled={!hits?.length} onClick={() => step(1)}><Icon name="up" /></button><button class="rtv-ib turn" aria-label={t('Further down')} title={t('Further down')} disabled={!hits?.length} onClick={() => step(-1)}><Icon name="up" /></button>
		<button class="rtv-ib" aria-label={t('Close the search')} title={t('Close the search')} onClick={close}><Icon name="x" /></button></div>
}

/** Colours the word itself, without touching what is drawn there. */
function mark(el: Element | null, word: string) {
	const all = (CSS as any).highlights, H = (window as any).Highlight
	if (!all || !H) return
	all.delete('rtv-word')
	if (!el || !word) return
	const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), out: Range[] = [], low = word.toLowerCase()
	for (let x = w.nextNode() as Text | null; x; x = w.nextNode() as Text | null) {
		const s = x.data.toLowerCase()
		if (s.length !== x.length) continue
		for (let i = s.indexOf(low); i >= 0; i = s.indexOf(low, i + low.length)) { const r = new Range(); r.setStart(x, i); r.setEnd(x, i + low.length); out.push(r) }
	}
	if (out.length) all.set('rtv-word', new H(...out))
}

/** What can be done with several messages at once. */
export function Several({ list, conn, s, close, gone }: { list: Message[], conn: RoomConn, s: State, close: () => void, gone: (id: number) => void }) {
	const [to, setTo] = useState(false), [sure, setSure] = useState(false), [busy, setBusy] = useState(false)
	useEffect(() => setSure(false), [list.length])
	useEffect(() => { const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { e.stopPropagation(); close() } }; addEventListener('keydown', h, true); return () => removeEventListener('keydown', h, true) }, [])
	const mine = (m: Message) => m.actor === s.me.id, may = list.length > 0 && list.every((m) => mine(m) || (conn.moderator && s.room.kind !== 'direct')), on = list.every((m) => m.kind === 'text' || mine(m)), words = list.filter((m) => m.kind === 'text')
	const copy = () => { const x = words.map((m) => (words.length > 1 ? `${m.name}, ${when(m.at)}\n` : '') + m.body).join('\n\n'); navigator.clipboard.writeText(x).then(() => { toast(t('Copied')); close() }).catch(() => toast(x)) }
	const each = async (f: (m: Message) => Promise<unknown>) => { setBusy(true); if (await attempt(async () => { try { for (const m of list) await f(m) } finally { conn.poke(); await conn.refresh() } })) close(); else setBusy(false) }
	return <div class="rtv-several" role="toolbar" aria-label={t('Selected messages')}>
		<button class="rtv-ib" aria-label={t('Stop selecting')} title={t('Stop selecting')} onClick={close}><Icon name="x" /></button><b aria-live="polite">{n('%n selected', '%n selected', list.length)}</b>
		<button class="rtv-btn s" disabled={busy || !words.length} onClick={copy}><Icon name="copy" /><span>{t('Copy text')}</span></button>
		<button class="rtv-btn s" disabled={busy || !list.length || !on} title={on ? '' : t('Files can only be passed on by whoever shared them.')} onClick={() => setTo(true)}><Icon name="forward" /><span>{t('Forward')}</span></button>
		<button class="rtv-btn s" disabled={busy || !list.length} onClick={() => each((m) => conn.api('POST', `/messages/${m.id}/star`, { on: true }))}><Icon name="star" /><span>{t('Star for me')}</span></button>
		{may && <button class={'rtv-btn s bad' + (sure ? ' sure' : '')} disabled={busy} onClick={() => (sure ? each(async (m) => { await conn.api('DELETE', `/messages/${m.id}`); gone(m.id) }) : setSure(true))}><Icon name="trash" /><span>{sure ? n('Really delete %n message?', 'Really delete %n messages?', list.length) : t('Delete')}</span></button>}
		{to && <Forward m={list[0]} album={list} conn={conn} close={() => setTo(false)} done={close} />}</div>
}

/** On a phone: held for a moment, a message shows what can be done with it, where the thumb is. */
export function Sheet({ m, reacts, react, more, acts, close }: { m: Message, reacts: string[], react: (e: string) => void, more: () => void, acts: (Act | false | null | undefined)[], close: () => void }) {
	const box = useRef<HTMLDialogElement>(null), born = useRef(performance.now())
	useEffect(() => { const d = box.current!; d.showModal(); return () => d.close() }, [])
	// The finger that opened it is still coming up and must not close it or press something.
	const late = () => performance.now() - born.current > 350
	return <dialog ref={box} class="rtv-sheet" aria-label={t('Message from {name}', { name: m.name })} onCancel={(e) => { e.preventDefault(); close() }} onClick={(e) => { if (e.target === box.current && late()) close() }}>
		<p dir="auto"><b>{m.name}</b> {m.meta?.voice ? t('Voice message') : plain(m.body).slice(0, 140)}</p>
		<div class="fast">{reacts.map((e) => <button key={e} onClick={() => { if (late()) { close(); react(e) } }}>{e}</button>)}<button aria-label={t('More emoji')} onClick={() => { if (late()) more() }}><Icon name="smile" /></button></div>
		<ul>{acts.filter((a): a is Act => !!a).map((a) => <li key={a.label}><button class={a.bad ? 'bad' : ''} onClick={() => { if (late()) { close(); a.run() } }}><Icon name={a.icon} />{a.label}</button></li>)}</ul></dialog>
}

/** Where a conversation takes place. Everybody chooses for themselves, on each device. */
export function Walls({ token }: { token: string }) {
	const [now, setNow] = useState(wall(token))
	return <div class="f"><span id="rtv-walls">{t('Background of this conversation')}</span><div class="rtv-walls" role="radiogroup" aria-labelledby="rtv-walls">{WALLS.map(([k, name]) => <button key={k} role="radio" aria-checked={now === k} title={name()} aria-label={name()} style={{ backgroundImage: k ? `url("${picture(k, true)}")` : 'none' }} onClick={() => { setWall(token, k); setNow(k) }}>{!k && <Icon name="x" />}</button>)}</div><small>{t('Only you see it, on this device.')}</small></div>
}
