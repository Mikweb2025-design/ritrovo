import { ListCard, SEALS, SealCard } from './sealed'
import { Fragment, type ComponentChildren } from 'preact'
import { memo } from 'preact/compat'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Emoji } from './emoji'
import { home, mine as tongues } from './lang'
import { boot, day, n, t, time, url, when } from './nc'
import { Rich, large, plain } from './rich'
import { call as api, type RoomConn } from './room'
import { roomFor } from './popup'
import { prefixed, wrapped, type Picked } from './logic'
import { FileCard, FilePicker, systemText } from './files'
import type { Message, State, Talk } from './types'
import { Avatar, Icon, Later, Modal, attempt, focus, toast, useBack } from './ui'
import { Recorder, Voice, taped } from './memo'
import { Pics, albums, isPic } from './light'
import { WellCard } from './wellcard'
import { picture, wall } from './walls'
import { Tray, handed, pack, touch, useTray } from './parcels'

/** What opens at a touch. */
const extra = () => import('./chatmore')
const REACTS = ['👍', '❤️', '😂']
/** Goes to another room without leaving the page, so a running call goes on. */
export const go = (token: string, call = false, chat = false) => window.dispatchEvent(new CustomEvent('rtv-open', { detail: { token, call, chat } }))
const ROOM = /\/apps\/roundtable\/r\/([A-Za-z0-9]{8,24})/

/** While the minutes are being set the length changes many times. Only the last of such a run is worth a line. */
/** Taken back right after it was sent: not even a trace of it is left. */
const gone = (m: Message) => m.kind === 'system' && m.deleted
function lengthAgain(all: Message[], i: number) {
	if (all[i].kind !== 'system' || all[i].body !== 'reshaped') return false
	for (let k = i + 1; k < all.length && all[k].kind === 'system'; k++) if (all[k].body === 'reshaped') return true
	return false
}

const FOREIGN = /https?:\/\/[^\s<>"]+/g
interface Card { title: string, text?: string, image?: string, url?: string, host?: string }
const cards = new Map<string, Promise<Card>>()
/** Where a link leads, seen before going there. Asked for when it comes into sight, and once. */
function LinkCard({ m, conn }: { m: Message, conn: RoomConn }) {
	const [c, set] = useState<Card | null>(null), [bad, setBad] = useState(false), spot = useRef<HTMLElement>(null), key = `${conn.token}.${m.id}.${m.body}`
	useEffect(() => {
		set(null)
		const o = new IntersectionObserver((e) => {
			if (!e.some((x) => x.isIntersecting)) return
			o.disconnect()
			let p = cards.get(key)
			if (!p) { p = conn.api<Card>('GET', `/messages/${m.id}/card`); cards.set(key, p); p.catch(() => cards.delete(key)) }
			p.then((x) => { if (on && x.title) set(x) }).catch(() => {})
		}, { root: spot.current?.closest('.log') ?? null, rootMargin: '300px' })
		let on = true
		if (spot.current) o.observe(spot.current)
		return () => { on = false; o.disconnect() }
	}, [key])
	return c ? <a class={'rtv-lead' + (c.image && !bad ? ' pic' : '')} href={c.url} target="_blank" rel="noopener noreferrer">{c.image && !bad && <img src={c.image} alt="" loading="lazy" onError={() => setBad(true)} />}<span><small>{c.host}</small><b dir="auto">{c.title}</b>{c.text && <q dir="auto">{c.text}</q>}</span></a> : <i ref={spot} />
}

/** The way to a table, as something one can press. */
function MeetCard({ token, name, at }: { token: string, name: string, at: number }) {
	return <div class="rtv-meet"><Icon name="table" /><p><b>{name || t('A round table')}</b><small>{at ? when(at) : t('Video call')}</small></p><button class="rtv-btn go s" onClick={() => go(token, true)}>{t('Join')}</button></div>
}

export function Shown({ m, conn, names, other, album, changed }: { m: Message, conn: RoomConn, names: string[], changed?: () => void, other?: string, album?: Message[] }) {
	if (m.deleted) return <p class="del">{t('Deleted message')}</p>
	if (m.kind === 'file') return m.meta?.voice ? <Voice m={m} conn={conn} /> : isPic(m) ? <Pics list={album ?? [m]} conn={conn} /> : <FileCard m={m} conn={conn} />
	if (m.meta?.well) return <WellCard m={m} conn={conn} names={names} changed={changed} />
	if (m.meta?.list) return <ListCard m={m} conn={conn} changed={changed} />
	if (m.meta?.seal) return <SealCard m={m} conn={conn} />
	if (m.meta?.ask) return <AskCard m={m} conn={conn} names={names} changed={changed} />
	const link = m.meta?.meet?.token ?? m.body.match(ROOM)?.[1], only = !!link && !/\s/.test(m.body.trim())
	return <>{!only && <div class={'txt' + (large(m.body) ? ' large' : '')} dir="auto"><Rich text={m.body} names={names} />{m.edited && (m.was && conn.member ? <button class="ed" title={t('What it said before')} onClick={() => dispatchEvent(new CustomEvent('rtv-was', { detail: m }))}>{t('edited')}</button> : <small> {t('edited')}</small>)}</div>}
		{other && <div class="txt other" dir="auto"><Icon name="lang" /><Rich text={other} names={names} /></div>}
		{link && <MeetCard token={link} name={m.meta?.meet?.name ?? ''} at={m.meta?.meet?.at ?? 0} />}
		{conn.member && m.id > 0 && m.body.match(FOREIGN)?.some((x) => !ROOM.test(x)) && <LinkCard key={m.id + m.body} m={m} conn={conn} />}</>
}

export interface Act { icon: string, label: string, run: () => unknown, bad?: boolean }
export function Menu({ acts, close, tiles }: { acts: (Act | false | null | undefined)[], close: () => void, tiles?: boolean }) {
	const box = useRef<HTMLDivElement>(null)
	const [up, setUp] = useState(false)
	useLayoutEffect(() => { const b = box.current!; setUp(roomFor(b)); b.querySelector('button')?.focus({ preventScroll: true }) }, [])
	useEffect(() => {
		const key = (e: KeyboardEvent) => {
			if (e.key === 'Escape') { e.stopPropagation(); close() }
			const d = { ArrowDown: tiles ? 3 : 1, ArrowUp: tiles ? -3 : -1, ArrowRight: tiles ? 1 : 0, ArrowLeft: tiles ? -1 : 0 }[e.key]
			if (d) { e.preventDefault(); const l = [...box.current!.querySelectorAll('button')]; l[(l.indexOf(document.activeElement as HTMLButtonElement) + d + l.length * 3) % l.length].focus() }
		}, down = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) close() }
		document.addEventListener('keydown', key, true); document.addEventListener('pointerdown', down, true)
		return () => { document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', down, true) }
	}, [])
	return <div class={'rtv-menu' + (up ? ' up' : '') + (tiles ? ' tiles' : '')} role="menu" ref={box}>{acts.map((a) => a && <button type="button" role="menuitem" key={a.label} class={a.bad ? 'bad' : ''} onClick={() => { close(); a.run() }}><Icon name={a.icon} />{a.label}</button>)}</div>
}

/** Passes something on to another conversation. */
export function Forward({ m, album, conn, close, done = close }: { m: Message, album?: Message[], conn: RoomConn, close: () => void, done?: () => void }) {
	const [list, setList] = useState<Talk[] | null>(null), [q, setQ] = useState(''), way = useRef({ to: '', as: '', i: 0, busy: false })
	const go = (c: Talk) => {
		const w = way.current, l = album ?? [m]
		if (w.busy) return
		if (w.to !== c.token) Object.assign(w, { to: c.token, as: Math.random().toString(36).slice(2, 12).padEnd(8, '0'), i: 0 }) // a second try goes on where the first one stopped
		w.busy = true
		void attempt(async () => { for (; w.i < l.length; w.i++) await conn.api('POST', `/messages/${l[w.i].id}/forward`, { to: c.token, album: w.as, n: w.i }); toast(t('Forwarded to {name}', { name: c.name })); done() }).then(() => { w.busy = false })
	}
	useEffect(() => { api<{ chats: Talk[] }>('GET', '/chats').then((r) => setList(r.chats)).catch(() => setList([])) }, [])
	return <Modal title={t('Forward to')} onClose={close}><div class="rtv-picker"><input type="search" ref={focus as any} value={q} placeholder={t('Find a conversation')} aria-label={t('Find a conversation')} onInput={(e) => setQ(e.currentTarget.value)} />
		{!list ? <div class="rtv-wait" /> : <ul>{list.filter((c) => c.token !== conn.token && c.name.toLowerCase().includes(q.toLowerCase())).slice(0, 40).map((c) => <li key={c.token}><button onClick={() => go(c)}><Avatar id={c.with} name={c.name} size={30} /><span>{c.name}</span></button></li>)}</ul>}</div></Modal>
}

/** Only words, which their author may still change. */
const words = (m: Message) => !m.meta || Object.keys(m.meta).every((k) => k === 'quiet' || k === 'forwarded')
const phrases = () => api<string[]>('GET', '/phrases')
const keepPhrases = (what: { add?: string, drop?: string }) => api<string[]>('PUT', '/phrases', what)

/** What everybody answers with one touch. */
function AskForm({ conn, thread, first, close, done }: { conn: RoomConn, thread: number, first: string, close: () => void, done: () => void }) {
	const [q, setQ] = useState(first), [opts, setOpts] = useState([t('Yes'), t('No')]), [again, setAgain] = useState('1'), [busy, setBusy] = useState(false)
	const good = opts.map((o) => o.trim()).filter((o, i, l) => o && l.indexOf(o) === i), soon: Record<string, () => number> = { 0: () => 0, h: () => Date.now() / 1000 + 3600 | 0, 1: () => +at(1, 9) / 1000 | 0, 7: () => +at((8 - new Date().getDay()) % 7 || 7, 9) / 1000 | 0 }
	const go_ = async () => { if (busy || !q.trim() || good.length < 2) return; setBusy(true); if (await attempt(() => conn.act('POST', '/question', { body: q.trim(), options: good, remind: soon[again](), thread }))) done(); else setBusy(false) }
	return <Modal title={t('Ask everybody')} onClose={close}><div class="rtv-askform" onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing && (e.target as Element).tagName === 'INPUT') { e.preventDefault(); void go_() } }}>
		<label class="f"><span>{t('Your question')}</span><input ref={focus as any} value={q} maxLength={1000} dir="auto" placeholder={t('Does Thursday at six suit you?')} onInput={(e) => setQ(e.currentTarget.value)} /></label>
		<div class="f"><span>{t('Possible answers')}</span>{opts.map((o, i) => <div class="o" key={i}><input value={o} maxLength={80} dir="auto" aria-label={t('Answer {n}', { n: i + 1 })} onInput={(e) => setOpts(opts.map((x, k) => (k === i ? e.currentTarget.value : x)))} />{opts.length > 2 && <button type="button" class="rtv-ib" aria-label={t('Remove answer {n}', { n: i + 1 })} onClick={() => setOpts(opts.filter((_, k) => k !== i))}><Icon name="x" /></button>}</div>)}
			{opts.length < 8 && <button type="button" class="rtv-btn s" onClick={() => setOpts([...opts, ''])}><Icon name="plus" />{t('Another answer')}</button>}</div>
		<label class="f"><span>{t('Remind whoever has not answered')}</span><select value={again} onChange={(e) => setAgain(e.currentTarget.value)}><option value="h">{t('In one hour')}</option><option value="1">{t('Tomorrow morning')}</option><option value="7">{t('Monday morning')}</option><option value="0">{t('never')}</option></select></label>
		<footer><button type="button" class="rtv-btn" onClick={close}>{t('Cancel')}</button><button type="button" class="rtv-btn go" onClick={go_} disabled={busy || !q.trim() || good.length < 2}>{t('Ask')}</button></footer></div></Modal>
}

/** A question with its answers. Whoever has not answered is named, so nobody has to run after them. */
function AskCard({ m, conn, names, changed }: { m: Message, conn: RoomConn, names: string[], changed?: () => void }) {
	const s = conn.state!, ask = m.meta.ask as { options: string[] }, votes = m.votes ?? {}, open = !!m.wants, me = s.me.id, mine = m.actor === me, line = useRef<Promise<unknown>>(Promise.resolve())
	const all = Object.values(votes).flat(), most = Math.max(0, ...Object.values(votes).map((v) => v.length)), name = (id: string) => s.members.find((x) => x.id === id)?.name ?? t('Somebody'), left = s.members.filter((x) => x.id !== m.actor && !all.includes(x.id)), ends = ask.options.map((_, i) => votes[i]?.length ?? 0), won = most > 0 && ends.filter((x) => x === most).length === 1 ? ends.indexOf(most) : -1
	const put = (n: number) => { // shown at once, sent one after the other
		const now = conn.state!.messages.find((x) => x.id === m.id)?.votes ?? votes, on = !!now[n]?.includes(me), next: Record<number, string[]> = {}
		for (const [k, v] of Object.entries(now)) { const l = v.filter((x) => x !== me); if (l.length) next[+k] = l }
		if (!on) next[n] = [...(next[n] ?? []), me]
		conn.touch(m.id, (x) => ({ ...x, votes: next }))
		line.current = line.current.then(() => attempt(async () => { try { await conn.act('POST', `/messages/${m.id}/vote`, { n, on: !on }) } catch (e) { void conn.refresh(); throw e } finally { changed?.() } }))
	}
	const wait = open && !mine && conn.member && !all.includes(me)
	return <div class={'rtv-ask' + (wait ? ' wait' : '') + (open ? '' : ' shut')}>
		<div class="qu" dir="auto"><Icon name="question" /><div class="txt"><Rich text={m.body} names={names} /></div></div>
		<div class="opts" role="group" aria-label={t('Possible answers')}>{ask.options.map((o, i) => { const by = votes[i] ?? [], on = by.includes(me); return <button key={i} class={(on ? 'on' : '') + (i === won && !open ? ' won' : '')} aria-pressed={on} disabled={!open || !conn.member || m.id < 0} title={by.map(name).join(', ')} style={{ '--part': all.length ? by.length / all.length : 0 } as any} onClick={() => put(i)}>
			<span class="l" dir="auto">{on && <Icon name="check" />}{o}</span><span class="who">{by.slice(0, 5).map((id) => <Avatar key={id} id={id} name={name(id)} size={20} />)}</span><b>{by.length}</b></button> })}</div>
		<footer><small>{!open ? t('This question is closed.') : !left.length ? t('Everybody has answered.') : left.length > 3 ? n('%n answer is still missing.', '%n answers are still missing.', left.length) : t('Still missing: {names}', { names: left.map((x) => (x.id === me ? t('You') : x.name)).join(', ') })}</small>
			{mine && open && left.length > 0 && <button class="rtv-btn s" onClick={() => attempt(async () => { const r = await conn.api('POST', `/messages/${m.id}/ask`, {}); toast(r.n ? n('%n person was reminded.', '%n people were reminded.', r.n) : t('Nobody wants to be reminded here.')) })}>{t('Remind them')}</button>}
			{(mine || (conn.moderator && s.room.kind !== 'direct')) && open && <button class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', `/messages/${m.id}/ask`, { over: true }).finally(() => changed?.()))}>{t('Close the question')}</button>}
			{!open && won >= 0 && conn.member && s.room.kind !== 'direct' && <button class="rtv-btn s" onClick={() => attempt(async () => { await conn.act('POST', '/moments', { kind: 'decision', body: `${plain(m.body)} ${ask.options[won]}`.slice(0, 1900) }); toast(t('Kept with the decisions. Merlin remembers it too.')) })}><Icon name="decide" />{t('Keep it as a decision')}</button>}</footer></div>
}

const at = (days: number, hour: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(hour, 0, 0, 0); return d }
const stamp = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
function SendLater({ pick, close, name = t('Send later'), go: ok = t('Send then') }: { pick: (at: number) => void, close: () => void, name?: string, go?: string }) {
	const [own, setOwn] = useState(stamp(new Date(Date.now() + 36e5))), now = new Date()
	const some: [string, Date][] = [[t('In one hour'), new Date(+now + 36e5)], ...(now.getHours() < 17 ? [[t('This evening'), at(0, 18)] as [string, Date]] : []), [t('Tomorrow morning'), at(1, 8)], [t('Monday morning'), at((8 - now.getDay()) % 7 || 7, 8)]]
	return <Modal title={name} onClose={close}><div class="rtv-later">{some.map(([l, d]) => <button type="button" key={l} onClick={() => pick(+d / 1000 | 0)}><b>{l}</b><small>{when(+d / 1000)}</small></button>)}
		<label class="f"><span>{t('Another time')}</span><input type="datetime-local" value={own} min={stamp(now)} onInput={(e) => setOwn(e.currentTarget.value)} /></label>
		<footer><button type="button" class="rtv-btn go" onClick={() => { const d = +new Date(own) / 1000 | 0; if (d * 1000 > Date.now()) pick(d); else toast(t('This time is already over.')) }}>{ok}</button></footer></div></Modal>
}

/** The browser lets the field grow by itself; measuring it would lay out the whole conversation with every letter. */
const GROWS = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content')
/** Half a message is still there after the phone has closed the app. A visitor's is gone with the window: the browser may belong to somebody else. */
const shelf = () => (boot().uid ? localStorage : sessionStorage), mark = (kind: string, k: string) => `roundtable.${kind}.${boot().uid ?? ''}.${k}`
/** Nothing of this stays longer than a month, nothing of a conversation one has left, and nothing of somebody else who used this browser. */
export const sweepShelf = (gone = '') => {
	try {
		const me = `.${boot().uid ?? ''}.`
		for (const id of Object.keys(localStorage)) {
			const m = id.match(/^roundtable\.(draft|sending)(?=\.)/)
			if (!m) continue
			const rest = id.slice(m[0].length)
			if (!rest.startsWith(me) || (gone && rest.startsWith(me + gone + '.'))) { localStorage.removeItem(id); continue }
			const v = JSON.parse(localStorage.getItem(id) ?? '[]'), at = m[1] === 'draft' ? v[0] : (v[v.length - 1]?.at ?? 0) * 1000
			if (!at || Date.now() - at > 30 * 864e5) localStorage.removeItem(id)
		}
	} catch { /* private window */ }
}
export const draft = (k: string, v?: string) => {
	try {
		const id = mark('draft', k)
		if (v === undefined) { const [at, x] = JSON.parse(shelf().getItem(id) ?? '[0,""]'); if (at && Date.now() - at > 30 * 864e5) { shelf().removeItem(id); return '' } return x as string }
		v ? shelf().setItem(id, JSON.stringify([Date.now(), v])) : shelf().removeItem(id)
	} catch { /* private window */ }
	return ''
}
/** What is on its way to the server. If the app is closed before it arrives, the words are offered again. */
interface Sent { n: string, at: number, body: string }
const flying = new Set<string>()
const underway = (k: string, f?: (l: Sent[]) => Sent[]): Sent[] => { try { const id = mark('sending', k), l: Sent[] = JSON.parse(shelf().getItem(id) ?? '[]'); if (!f) return l; const x = f(l); x.length ? shelf().setItem(id, JSON.stringify(x)) : shelf().removeItem(id); return x } catch { return [] } }

function Write({ conn, s, thread = 0, reply, setReply, edit, setEdit, sent, take }: { take?: { current: (f: Iterable<File> | null | undefined) => void }, conn: RoomConn, s: State, thread?: number, reply?: Message | null, setReply?: (m: Message | null) => void, edit: Message | null, setEdit: (m: Message | null) => void, sent: () => void }) {
	const key = `${conn.token}.${thread}`
	const [text, set] = useState(() => draft(key)), [pop, setPop] = useState<'' | 'plus' | 'emoji' | 'voice' | 'later' | 'files' | 'ask' | 'well' | 'list' | 'seal'>(taped(key) ? 'voice' : ''), [busy, setBusy] = useState(0)
	const ta = useRef<HTMLTextAreaElement>(null), up = useRef<HTMLInputElement>(null), pics = useRef<HTMLInputElement>(null), snap = useRef<HTMLInputElement>(null)
	const tray = useTray(key), full = tray.items.length > 0, [original, setOriginal] = useState(false), [packing, setPacking] = useState(false)
	const put = (f: Iterable<File> | null | undefined) => { if (conn.member) { tray.add(f); ta.current?.focus({ preventScroll: true }) } }
	if (take) take.current = put
	// Handed over by another app of this phone.
	useEffect(() => { if (!thread && handed.token === conn.token) { const { files, text: x } = handed; handed.token = ''; handed.files = []; handed.text = ''; tray.add(files); if (x) setText(x) } }, [])
	const now = useRef({ edit, reply }); now.current = { edit, reply }
	const setText = (v: string) => { set(v); if (!edit) draft(key, v) }
	useLayoutEffect(() => { if (edit) { set(edit.body); ta.current?.focus() } }, [edit?.id])
	useEffect(() => { if (reply) ta.current?.focus() }, [reply?.id])
	useEffect(() => { if (thread || !setReply) return; const f = (m: Message, x: string) => { setReply(m); const v = ta.current?.value ?? ''; setText(v.startsWith(x) ? v : x + v); setTimeout(() => { const a = ta.current; if (a) { a.focus(); a.setSelectionRange(a.value.length, a.value.length) } }, 60) }; conn.speak = f; return () => { if (conn.speak === f) conn.speak = null } }, [conn, thread])
	useLayoutEffect(() => { const e = ta.current; if (e && !GROWS) { e.style.height = 'auto'; e.style.height = Math.min(180, e.scrollHeight) + 'px' } }, [text, pop])
	useEffect(() => () => conn.typing(0), [])
	const word = text.match(/(?:^|\s)@([^\s@]*)$/)
	const all = { id: '', name: t('everyone'), all: true }
	const hints = word && conn.member && s.room.kind !== 'direct' ? [...s.members.filter((m) => m.id !== s.me.id), ...(s.members.length > 2 ? [all] : [])].filter((m) => m.name.toLowerCase().includes(word[1].toLowerCase())).slice(0, 6) : []
	const [hint, setHint] = useState(0)
	useEffect(() => setHint(0), [word?.[1]])
	const mention = (m: { name: string, all?: boolean }) => { setText(text.replace(/@([^\s@]*)$/, '@' + (m.all ? 'all' : m.name) + ' ')); ta.current?.focus() }
	const leaveEdit = () => { setEdit(null); set(draft(key)) }
	/** It comes back into the field, unless the next one is already being written there. */
	const back = (body: string, to: Message | null) => {
		const e = !!now.current.edit, next = (e ? draft(key) : ta.current?.value ?? draft(key)).trim(), all = body && next ? body + '\n' + next : body || next
		draft(key, all)
		if (!e) set(all)
		if (to && !now.current.reply) setReply?.(to)
	}
	/** What was just sent can be taken back for a moment. */
	const [last, setLast] = useState<{ id: number, body: string, to: Message | null } | null>(null)
	useEffect(() => { if (!last) return; const i = setTimeout(() => setLast(null), 9000); return () => clearTimeout(i) }, [last])
	const undo = async () => { const l = last!; setLast(null); if (await attempt(() => conn.act('POST', `/messages/${l.id}/undo`))) { back(l.body, l.to); ta.current?.focus() } }
	const speak = async (body: string, to: Message | null, more: { quiet?: boolean, seal?: string } = {}) => {
		setSome(false)
		setLast(null)
		let id = 0
		const n = Math.random().toString(36).slice(2); flying.add(n)
		if (!more.seal) underway(key, (l) => [...l.slice(-9), { n, at: Math.floor(conn.now()), body }])
		const ok = await attempt(async () => { id = await conn.say(body, to?.id ?? 0, thread, more) })
		flying.delete(n); if (!more.seal) underway(key, (l) => l.filter((x) => x.n !== n))
		if (ok && id && conn.member) setLast({ id, body: more.seal ? '' : body, to })
		if (!ok && !more.seal) back(body, to)
	}
	// The app was closed while something was on its way: did it arrive?
	useEffect(() => {
		if (!underway(key).some((x) => !flying.has(x.n))) return
		let on = true, timer = 0
		const look = () => void conn.entered.then(async () => {
			if (!on || !conn.state || conn.stale) return
			const now = conn.now(), wait = underway(key).filter((x) => !flying.has(x.n)), lost = wait.filter((x) => now - x.at > 20) // in another window it may still be on its way
			if (wait.length > lost.length) timer = window.setTimeout(look, 21000 - (now - Math.max(...wait.map((x) => x.at))) * 1000)
			if (!lost.length) return
			let got: Message[] = thread ? (await conn.api('GET', `/messages?thread=${thread}`)).messages : conn.state.messages
			// Written a while ago: what was said since then is fetched as well, or something that did arrive would be offered again.
			for (let i = 0; i < 6 && !thread && got.length >= 50 && got[0].at > Math.min(...lost.map((x) => x.at)); i++) {
				const more: Message[] = (await conn.api('GET', `/messages?before=${got[0].id}`)).messages
				if (!more.length) break
				got = [...more, ...got]
			}
			if (!on) return
			underway(key, (l) => l.filter((x) => !lost.some((y) => y.n === x.n)))
			const there = (x: Sent) => got.some((m) => m.actor === s.me.id && m.at >= x.at - 5 && (m.body === x.body || ((m.edited || m.deleted) && m.at < x.at + 60)))
			const words = lost.filter((x) => !there(x) && !(s.room.expire && x.at + s.room.expire < now)).map((x) => x.body).join('\n')
			if (words) { back(words, null); toast(t('This was not sent any more. It is back in the field.')) }
		}).catch(() => { /* the next visit asks again */ })
		look()
		return () => { on = false; clearTimeout(timer) }
	}, [conn.stale])
	// The field itself only tells when something is selected, not when nothing is any more.
	useEffect(() => { const f = () => { const e = ta.current; if (e && document.activeElement === e) setSome(e.selectionEnd > e.selectionStart) }; document.addEventListener('selectionchange', f); return () => document.removeEventListener('selectionchange', f) }, [])
	const [mine, setMine] = useState<string[] | null>(null), [ideas, setIdeas] = useState<string[] | null>(null), [some, setSome] = useState(false)
	const slash = !edit && conn.member ? text.match(/^\/([^\n]*)$/)?.[1] : undefined, asking = slash !== undefined
	useEffect(() => { if (asking) phrases().then(setMine, () => setMine([])) }, [asking])
	const fits = asking ? (mine ?? []).filter((x) => x.toLowerCase().includes(slash!.trim().toLowerCase())).slice(0, 8) : []
	useEffect(() => setHint(0), [slash])
	const phrase = (x: string) => { setText(x); requestAnimationFrame(() => { ta.current?.focus(); ta.current?.setSelectionRange(x.length, x.length) }) }
	const keepAll = (what: { add?: string, drop?: string }, say = '') => attempt(async () => { setMine(await keepPhrases(what)); if (say) toast(say) })
	const heard = s.messages.length ? s.messages[s.messages.length - 1].id : 0
	useEffect(() => setIdeas(null), [heard])
	const latest = useRef(0); latest.current = heard
	const suggest = () => { const to = heard; setIdeas([]); void attempt(async () => { try { const { answers } = await conn.api('POST', '/suggest', { thread }); if (latest.current !== to) return; setIdeas(answers.length ? answers : null); if (!answers.length) toast(t('The AI had no idea this time. Please try again.')) } catch (e) { if (latest.current === to) setIdeas(null); throw e } }) }
	const quietly = () => { const body = text.trim(), to = reply ?? null; if (!body || packing) return; conn.typing(0); setText(''); setReply?.(null); sent(); void speak(body, to, { quiet: true }) }
	const send = async () => {
		const body = text.trim()
		if (packing || (!body && !full)) return
		if (full && !edit && tray.packing()) return toast(t('These photos are still being made ready.'))
		if (body.length > 8000) return toast(t('This message is too long. Split it, or send it as a file.'))
		conn.typing(0)
		if (edit) { if (await attempt(() => conn.act('PUT', `/messages/${edit.id}`, { body }))) { conn.touch(edit.id, (m) => ({ ...m, body, edited: true })); leaveEdit() } return }
		const to = reply ?? null
		if (full && !edit) {
			// What is written or added while the photos are made ready belongs to the next message.
			const items = tray.items
			setLast(null)
			setPacking(true); tray.pack(true); setText(''); setReply?.(null)
			try {
				const all = await pack(items, original)
				sent(); tray.gone(items, all); setOriginal(false)
				if (body) void speak(body, to)
				conn.send(all, body ? 0 : to?.id ?? 0, thread)
			} catch { toast(t('The photos could not be made ready. Please try with fewer, or in their original size.')); back(body, to) } finally { tray.pack(false); setPacking(false) }
			return
		}
		setText(''); setReply?.(null); sent()
		await speak(body, to)
	}
	const change = (x: Picked) => { setText(x.text); requestAnimationFrame(() => { ta.current?.focus(); ta.current?.setSelectionRange(x.i, x.j) }) }
	const lines = (a: string) => change(prefixed(text, ta.current!.selectionStart, ta.current!.selectionEnd, a)), wrap = (a: string) => change(wrapped(text, ta.current!.selectionStart, ta.current!.selectionEnd, a))
	const insert = (x: string) => { const e = ta.current, i = e?.selectionStart ?? text.length; setText(text.slice(0, i) + x + text.slice(e?.selectionEnd ?? i)); setPop(''); requestAnimationFrame(() => { e?.focus(); e?.setSelectionRange(i + x.length, i + x.length) }) }
	const waits = useRef(false)
	const later = (when_: number) => { if (waits.current) return; waits.current = true; void attempt(async () => { await conn.act('POST', '/later', { body: text.trim(), at: when_, thread }); setText(''); setPop(''); toast(t('It will be sent {when}.', { when: when(when_) })) }).then(() => { waits.current = false }) }
	const waiting = (s.me.later ?? []).filter((l) => l.thread === thread)
	return <><form onSubmit={(e) => { e.preventDefault(); send() }}>
		{last && !some && pop !== 'voice' && !s.messages.some((m) => m.id === last.id && m.deleted) && <div class="undo" role="status"><span>{t('Sent')}</span><button type="button" onClick={undo}><Icon name="again" />{t('Take it back')}</button></div>}
		{asking && mine && <div class="says" role="listbox" aria-label={t('My phrases')}>{fits.map((x, i) => <span key={x} class={i === hint ? 'on' : ''}><button type="button" role="option" aria-selected={i === hint} dir="auto" onMouseDown={(e) => e.preventDefault()} onClick={() => phrase(x)}>{x}</button><button type="button" class="rtv-ib" aria-label={t('Forget “{text}”', { text: x.slice(0, 40) })} title={t('Forget it')} onMouseDown={(e) => e.preventDefault()} onClick={() => keepAll({ drop: x })}><Icon name="x" /></button></span>)}{!mine.length && <small>{t('No phrases yet. Write a sentence you often need, then press + and “Keep as a phrase”.')}</small>}</div>}
		{ideas && !text && <div class="ideas" aria-live="polite">{!ideas.length ? <small class="think"><Icon name="spark" />{t('Thinking of an answer …')}</small> : <>{ideas.map((x) => <button type="button" key={x} dir="auto" onClick={() => { setIdeas(null); phrase(x) }}>{x}</button>)}<button type="button" class="rtv-ib" aria-label={t('Close')} onClick={() => setIdeas(null)}><Icon name="x" /></button></>}</div>}
		{waiting.map((l) => <p class="ctx" key={l.id}><Icon name="clock" /><span><b>{when(l.at)}</b> {plain(l.body).slice(0, 90)}</span><button type="button" class="rtv-ib" aria-label={t('Do not send')} title={t('Do not send')} onClick={() => attempt(async () => { try { await conn.act('DELETE', `/later/${l.id}`) } catch (e) { void conn.refresh(); throw e } if (!text) setText(l.body) })}><Icon name="x" /></button></p>)}
		{(reply || edit) && <p class="ctx"><Icon name={edit ? 'edit' : 'reply'} /><span><b>{edit ? t('Editing your message') : reply!.name}</b> {edit && conn.now() - edit.at > 60 ? t('The old words stay readable under “edited”.') : plain((edit ?? reply)!.body).slice(0, 90)}</span><button type="button" class="rtv-ib" aria-label={t('Cancel')} onClick={() => { edit ? leaveEdit() : setReply?.(null) }}><Icon name="x" /></button></p>}
		{full && <Tray tray={tray} original={original} setOriginal={setOriginal} busy={packing} more={() => (tray.items.every((x) => x.pic || x.film) ? pics : up).current?.click()} />}
		{hints.length > 0 && <ul class="hints" role="listbox">{hints.map((m, i) => <li key={m.id || 'all'} role="option" aria-selected={i === hint}><button type="button" onMouseDown={(e) => { e.preventDefault(); mention(m) }}><Avatar id={m.id} name={m.name} size={24} />{m.name}</button></li>)}</ul>}
		{pop === 'voice' ? <Recorder k={key} close={() => setPop('')} done={(f, voice) => { const to = reply?.id ?? 0; setReply?.(null); sent(); conn.send([{ file: f, src: '', w: 0, h: 0, voice }], to, thread) }} /> : <>
			{conn.member && !edit && <div class="anchor"><button type="button" class="rtv-ib" aria-label={t('Add something')} title={t('Add something')} aria-expanded={pop === 'plus'} onClick={() => setPop(pop === 'plus' ? '' : 'plus')}><Icon name="plus" /></button>
				{pop === 'plus' && <Menu tiles close={() => setPop('')} acts={[
					touch() && { icon: 'camera', label: t('Take a photo'), run: () => snap.current?.click() },
					{ icon: 'photo', label: t('Photos and videos'), run: () => pics.current?.click() },
					{ icon: 'clip', label: t('File from this device'), run: () => up.current?.click() },
					{ icon: 'folder', label: t('File from Nextcloud'), run: () => setPop('files') },
					{ icon: 'poll', label: t('Ask everybody'), run: () => setPop('ask') },
					{ icon: 'list', label: t('List for everybody'), run: () => setPop('list') },
					!text.trim() && { icon: 'seal', label: t('Seal of wax'), run: () => setPop('seal') },
					{ icon: 'well', label: t('Throw a coin into the well'), run: () => setPop('well') },
					{ icon: 'table', label: t('Link to a video call'), run: () => attempt(() => conn.act('POST', '/meet')) },
					{ icon: 'cal', label: t('Plan a meeting'), run: () => window.dispatchEvent(new CustomEvent('rtv-plan', { detail: conn.token })) },
					!text.trim() && s.speech.ai && s.messages.some((m) => m.kind === 'text' && !m.deleted) && { icon: 'spark', label: t('Suggest an answer'), run: suggest },
					!text.trim() && { icon: 'quote', label: t('My phrases'), run: () => { setText('/'); ta.current?.focus() } },
					!!text.trim() && { icon: 'clock', label: t('Send later'), run: () => setPop('later') },
					!!text.trim() && !full && { icon: 'mute', label: t('Send without a sound'), run: quietly },
					!!text.trim() && !asking && { icon: 'quote', label: t('Keep as a phrase'), run: () => keepAll({ add: text.trim() }, t('Kept. Type / to find it again.')) }]} />}
				<input ref={up} class="any" type="file" multiple hidden onChange={(e) => { put(e.currentTarget.files); e.currentTarget.value = '' }} />
				<input ref={pics} class="pics" type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { put(e.currentTarget.files); e.currentTarget.value = '' }} />
				<input ref={snap} class="snap" type="file" accept="image/*" capture="environment" hidden onChange={(e) => { put(e.currentTarget.files); e.currentTarget.value = '' }} /></div>}
			{conn.member && !edit && !text && !full && <button type="button" class="rtv-ib quick" aria-label={t('Photos and videos')} title={t('Photos and videos')} onClick={() => pics.current?.click()}><Icon name="photo" /></button>}
			{some && text.trim() && !pop && <div class="fmt" role="toolbar" aria-label={t('How it looks')} onMouseDown={(e) => e.preventDefault()} onFocusOut={(e) => { const to = e.relatedTarget as Element | null; if (to !== ta.current && !to?.closest('.fmt')) setSome(false) }}>{([['*', <b>B</b>, t('Bold')], ['_', <i>I</i>, t('Slanted')], ['~', <s>S</s>, t('Struck out')], ['`', <code>{'<>'}</code>, t('Code')]] as [string, any, string][]).map(([a, x, l]) => <button type="button" key={a} aria-label={l} title={l} onClick={() => wrap(a)}>{x}</button>)}<button type="button" aria-label={t('List')} title={t('List')} onClick={() => lines('- ')}><Icon name="list" /></button><button type="button" aria-label={t('Quotation')} title={t('Quotation')} onClick={() => lines('> ')}><Icon name="quote" /></button></div>}
			<textarea ref={ta} rows={1} value={text} placeholder={thread ? t('Answer in the thread') : t('Write a message')} aria-label={thread ? t('Answer in the thread') : t('Write a message')} onInput={(e) => { setText(e.currentTarget.value); conn.typing(e.currentTarget.value ? thread || 1 : 0) }}
				onPaste={(e) => { const f = [...(e.clipboardData?.files ?? [])]; if (f.length && conn.member && !edit) { e.preventDefault(); put(f) } }}
				onBlur={(e) => { if (!(e.relatedTarget as Element | null)?.closest?.('.fmt')) setSome(false) }}
				onKeyDown={(e) => {
					const cmd = e.metaKey || e.ctrlKey
					if (cmd && !e.altKey && (e.key === 'b' || e.key === 'i')) { e.preventDefault(); e.stopPropagation(); wrap(e.key === 'b' ? '*' : '_') }
					if (hints.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setHint((hint + (e.key === 'ArrowDown' ? 1 : -1) + hints.length) % hints.length); return }
					if (fits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setHint((hint + (e.key === 'ArrowDown' ? 1 : -1) + fits.length) % fits.length); return }
					if (fits.length && (e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && !e.isComposing) { e.preventDefault(); phrase(fits[hint] ?? fits[0]); return }
					if (e.key === 'Escape' && (reply || edit)) { e.stopPropagation(); edit ? leaveEdit() : setReply?.(null) }
					if (e.key === 'ArrowUp' && !text && !edit) { const last = s.messages.filter((m) => m.actor === s.me.id && m.kind === 'text' && !m.deleted && words(m) && m.thread === thread).pop(); if (last) { e.preventDefault(); setEdit(last) } }
					// Safari says 229 when Enter only confirms a word. And under a thumb Enter is the next line: the arrow sends.
					if (e.key === 'Enter' && !hints.length && touch() && !e.metaKey && !e.ctrlKey) return
					if ((e.key === 'Enter' || (e.key === 'Tab' && hints.length)) && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); if (hints.length) mention(hints[hint] ?? hints[0]); else send() }
				}} />
			<div class="anchor"><button type="button" class="rtv-ib" aria-label={t('Emoji')} title={t('Emoji')} aria-expanded={pop === 'emoji'} onClick={() => setPop(pop === 'emoji' ? '' : 'emoji')}><Icon name="smile" /></button>{pop === 'emoji' && <Emoji pick={insert} close={() => setPop('')} />}</div>
			{!text.trim() && !full && conn.member && !edit && !conn.inCall && 'MediaRecorder' in window ? <button type="button" class="rtv-ib" aria-label={t('Record a voice message')} title={t('Record a voice message')} onClick={() => setPop('voice')}><Icon name="mic" /></button>
				: <button class="rtv-ib send" aria-label={t('Send')} disabled={packing || (!text.trim() && !full)}><Icon name="send" /></button>}</>}
	</form>{/* Outside of it: a button in there would send what is being written. */}
		{pop === 'files' && <FilePicker onClose={() => setPop('')} onPick={(ids) => { const to = reply?.id ?? 0; setPop(''); setReply?.(null); sent(); const album = Math.random().toString(36).slice(2, 12).padEnd(8, '0'); attempt(async () => { try { for (let i = 0; i < ids.length; i++) await conn.api('POST', '/files', { fileId: ids[i], thread, album, n: i, replyTo: i ? 0 : to }) } finally { conn.poke(); await conn.refresh() } }) }} />}
		{pop === 'well' && <Later get={() => import('./well').then((x) => x.Dig)} conn={conn} thread={thread} first={text.trim().slice(0, 500)} close={() => setPop('')} done={() => { setPop(''); setText(''); sent() }} />}
		{pop === 'ask' && <AskForm conn={conn} thread={thread} first={text.trim()} close={() => setPop('')} done={() => { setPop(''); setText(''); sent() }} />}
		{pop === 'list' && <Later get={() => import('./chatplus').then((x) => x.ListForm)} conn={conn} thread={thread} first={text.trim()} close={() => setPop('')} done={() => { setPop(''); setText(''); sent() }} />}
		{pop === 'seal' && <Later get={() => import('./chatplus').then((x) => x.SealPicker)} close={() => setPop('')} pick={(k: string) => { const to = reply ?? null; setPop(''); setReply?.(null); sent(); void speak(SEALS.find((x) => x[0] === k)![1], to, { seal: k }) }} />}
		{pop === 'later' && <SendLater close={() => setPop('')} pick={later} />}
	</>
}

/** A finger on a message: to the side it answers, held still it shows what else there is. Up and down it scrolls as ever. */
function useHand(on: boolean, hold: () => void, side?: () => void) {
	const st = useRef<{ x: number, y: number, el: HTMLElement, i: number, way: '' | 'side' | 'off' | 'held', far: number } | null>(null), last = useRef({ hold, side }); last.current = { hold, side }
	useEffect(() => () => clearTimeout(st.current?.i), [])
	if (!on || !touch()) return {}
	const end = (go: boolean) => {
		const s = st.current; st.current = null
		if (!s) return
		clearTimeout(s.i)
		if (s.way !== 'side') return
		s.el.style.transition = 'transform .22s cubic-bezier(.2,.9,.3,1.2)'; s.el.style.transform = ''; s.el.parentElement!.style.removeProperty('--pull')
		if (go && s.far >= 58) last.current.side?.()
	}
	return {
		onTouchStart: (e: TouchEvent) => {
			end(false)
			const f = e.touches[0], el = (e.currentTarget as HTMLElement).querySelector<HTMLElement>('.col')
			// The edge belongs to the phone's own way back, and a slider to its own finger.
			if (e.touches.length > 1 || !el || f.clientX < 26 || (e.target as Element).closest('input, textarea, dialog, .rtv-menu, .rtv-emoji, .rtv-pdf')) return
			st.current = { x: f.clientX, y: f.clientY, el, way: '', far: 0, i: window.setTimeout(() => { const s = st.current; if (!s || s.way) return; s.way = 'held'; navigator.vibrate?.(12); last.current.hold() }, 460) }
		},
		onTouchMove: (e: TouchEvent) => {
			const s = st.current; if (!s || s.way === 'off' || s.way === 'held') return
			const dx = e.touches[0].clientX - s.x, dy = Math.abs(e.touches[0].clientY - s.y)
			if (!s.way) {
				if (Math.abs(dx) < 9 && dy < 9) return
				clearTimeout(s.i)
				s.way = last.current.side && dx > 9 && dx > dy * 1.6 ? 'side' : 'off'
				if (s.way === 'off') return
				s.el.style.transition = 'none'
			}
			const far = Math.max(0, Math.min(84, (dx - 9) * .8))
			if (far >= 58 && s.far < 58) navigator.vibrate?.(8)
			s.far = far; s.el.style.transform = `translateX(${far}px)`; s.el.parentElement!.style.setProperty('--pull', String(Math.min(1, far / 58)))
		},
		onTouchEnd: (e: TouchEvent) => { const w = st.current?.way; if (w === 'side' || w === 'held') e.preventDefault(); end(true) },
		onTouchCancel: () => end(false),
		onContextMenu: (e: Event) => { if (!(e.target as Element).closest('input, textarea, dialog')) e.preventDefault() },
	}
}

interface RowProps { m: Message, first: boolean, conn: RoomConn, s: State, names: string[], quote?: Message | null, jump: (id: number) => void, answer?: (m: Message) => void, open?: (m: Message) => void, edit: (m: Message) => void, seen?: { id: string, name: string }[], changed: () => void, inThread?: boolean, today?: string, album?: Message[], picked?: boolean, pick?: (m: Message) => void }
const Row = memo(function Row({ m, first, conn, s, names, quote, jump, answer, open, edit, seen, changed, inThread, album, picked, pick }: RowProps) {
	const mine = m.actor === s.me.id, sending = m.id < 0, star = !!s.me.stars?.includes(m.id), bell = s.me.recalls?.[m.id] ?? 0
	const [pop, setPop] = useState<'' | 'more' | 'emoji' | 'forward' | 'remind' | 'sheet'>(''), [other, setOther] = useState('')
	const act = (method: string, path: string, body?: object) => attempt(async () => { await conn.act(method, path, body); changed() })
	const react = (emoji: string) => {
		setPop('')
		const me = s.me.id, want = !m.reacts.find((y) => y.e === emoji)?.by.includes(me)
		const turn = (to: boolean) => (x: Message): Message => { const r = x.reacts.find((y) => y.e === emoji), on = !!r?.by.includes(me); return on === to ? x : { ...x, reacts: r ? x.reacts.map((y) => (y !== r ? y : { ...y, by: on ? y.by.filter((z) => z !== me) : [...y.by, me] })).filter((y) => y.by.length) : [...x.reacts, { e: emoji, by: [me] }] } }
		conn.touch(m.id, turn(want))
		attempt(async () => { try { await conn.act('POST', `/messages/${m.id}/react`, { emoji }) } catch (e) { conn.touch(m.id, turn(!want)); throw e } changed() })
	}
	const link = `${location.origin}${url(`/chat/${conn.token}`)}#m${m.thread ? m.thread + '.' : ''}${m.id}`
	const copy = (x: string, say: string) => navigator.clipboard.writeText(x).then(() => toast(say)).catch(() => toast(x))
	const room = s.room.kind !== 'direct'
	const live = !m.deleted && !sending, choosing = picked !== undefined
	const hand = useHand(live && !choosing, () => setPop('sheet'), answer && (() => answer(m)))
	const acts = (): (Act | false | null | undefined)[] => [
		mine && m.kind === 'text' && words(m) && { icon: 'edit', label: t('Edit'), run: () => edit(m) },
		m.kind === 'text' && !m.meta?.seal && { icon: 'copy', label: t('Copy text'), run: () => copy(m.meta?.list ? [m.body, ...m.meta.list.items.map((i: { id: number, text: string }) => `- [${m.ticks?.[i.id] ? 'x' : ' '}] ${i.text}`)].join('\n') : m.body, t('Copied')) },
		conn.member && { icon: 'link', label: t('Copy link'), run: () => copy(link, t('Link copied. It works for members.')) },
		conn.member && (m.kind === 'text' || mine) && { icon: 'forward', label: t('Forward'), run: () => setPop('forward') },
		!!pick && { icon: 'check', label: t('Select several'), run: () => pick(m) },
		conn.member && { icon: 'pin', label: m.pinned ? t('Unpin') : t('Pin for everyone'), run: () => act('POST', `/messages/${m.id}/pin`, { on: !m.pinned }) },
		conn.member && { icon: 'star', label: star ? t('Remove the star') : t('Star for me'), run: () => act('POST', `/messages/${m.id}/star`, { on: !star }) },
		m.kind === 'text' && !m.meta?.list && !m.meta?.seal && !mine && conn.member && s.speech.ai && { icon: 'lang', label: other ? t('Hide the translation') : t('Translate'), run: () => (other ? setOther('') : attempt(async () => setOther((await conn.api('POST', `/messages/${m.id}/translate`, { to: tongues.read || home() })).text))) },
		conn.member && { icon: 'bell', label: bell ? t('Do not remind me') : t('Remind me of this'), run: () => (bell ? act('POST', `/messages/${m.id}/remind`, { at: 0 }) : setPop('remind')) },
		conn.member && room && m.kind === 'text' && { icon: 'decide', label: t('Keep it as a decision'), run: () => attempt(async () => { await conn.act('POST', '/moments', { kind: 'decision', body: plain(m.body).slice(0, 1900) }); toast(t('Kept with the decisions. Merlin remembers it too.')) }) },
		conn.member && room && m.kind === 'text' && { icon: 'table', label: t('Put it on the round table'), run: () => attempt(async () => { await conn.act('POST', '/points', { title: plain(m.body).slice(0, 240), minutes: 5 }); toast(t('It is a topic now. It has 5 minutes.')) }) },
		conn.member && m.kind === 'text' && { icon: 'check', label: t('Make it a task for me'), run: () => attempt(async () => { await conn.act('POST', '/moments', { kind: 'task', body: plain(m.body).slice(0, 900), assignee: s.me.id }); toast(t('You find it on your start page under tasks.')) }) },
		conn.member && !inThread && { icon: 'mail', label: t('Mark as unread from here'), run: () => attempt(async () => { await conn.api('PUT', '/mine', { unreadFrom: m.id }); go('', false, !!boot().uid) }) },
		(mine || (conn.moderator && room)) && { icon: 'trash', label: album && album.length > 1 ? n('Delete %n picture', 'Delete %n pictures', album.length) : t('Delete'), bad: true, run: () => attempt(async () => { for (const x of album ?? []) if (x.id < 0) conn.drop(x.id); for (const x of (album ?? [m]).filter((y) => y.id > 0)) await conn.api('DELETE', `/messages/${x.id}`); conn.poke(); await conn.refresh(); changed() }) }]
	return <article id={(inThread ? 't' : 'm') + m.id} class={(first ? 'first' : '') + (mine ? ' mine' : '') + (sending ? ' sending' : '') + (pop && pop !== 'sheet' ? ' busy' : '') + (picked ? ' picked' : '') + (choosing ? ' choose' : '')} {...hand}
		{...(choosing && live ? { role: 'checkbox', 'aria-checked': picked, tabIndex: 0, onClickCapture: (e: MouseEvent) => { e.preventDefault(); e.stopPropagation(); pick!(m) }, onKeyDown: (e: KeyboardEvent) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pick!(m) } } } as any : {})}>
		{first ? <Avatar id={m.actor} name={m.name} size={34} /> : <span class="gap" />}
		<div class="col"><div class="b">
			{first && <header><b>{m.name}</b><time>{time(m.at)}</time></header>}
			{m.meta?.forwarded && !m.deleted && <small class="fw"><Icon name="reply" />{t('Forwarded from {name}', { name: m.meta.forwarded })}</small>}
			{quote && <a class="q" href={'#m' + quote.id} onClick={(e) => { e.preventDefault(); jump(quote.id) }}><b>{quote.name}</b> {quote.deleted ? t('Deleted message') : plain(quote.body).slice(0, 120)}</a>}
			<Shown m={m} conn={conn} names={names} other={other} album={album} changed={changed} />
			{(m.pinned || star || bell > 0 || m.ends > 0 || m.meta?.quiet) && !m.deleted && <span class="signs">{m.meta?.quiet && <span title={t('Sent without a sound')}><Icon name="mute" /></span>}{m.pinned && <span title={t('Pinned')}><Icon name="pin" /></span>}{star && <span title={t('Starred')}><Icon name="star" /></span>}{bell > 0 && <span title={t('Comes back {when}', { when: when(bell) })}><Icon name="bell" /></span>}{m.ends > 0 && <span title={t('Disappears {when}', { when: when(m.ends) })}><Icon name="clock" /></span>}</span>}
		</div>
			{m.reacts.length > 0 && <div class="reacts">{m.reacts.map((r) => <button key={r.e} class={r.by.includes(s.me.id) ? 'on' : ''} aria-pressed={r.by.includes(s.me.id)} title={r.by.map((id) => s.members.find((x) => x.id === id)?.name ?? t('Guest')).join(', ')} onClick={() => react(r.e)}>{r.e} {r.by.length}</button>)}</div>}
			{m.replies && open && <button class="thr" onClick={() => open(m)}>{m.replies.who.slice(0, 3).map((id) => <Avatar key={id} id={id} name={s.members.find((x) => x.id === id)?.name ?? '?'} size={20} />)}<b>{n('%n answer', '%n answers', m.replies.n)}</b><small>{time(m.replies.at)}</small></button>}
			{seen && seen.length > 0 && <span class="seen" title={t('Read by {names}', { names: seen.map((x) => x.name).join(', ') })}>{seen.slice(0, 6).map((x) => <Avatar key={x.id} id={x.id} name={x.name} size={16} />)}</span>}
		</div>
		{live && !choosing && <div class="tools">
			{REACTS.map((e) => <button key={e} aria-label={t('React with {emoji}', { emoji: e })} onClick={() => react(e)}>{e}</button>)}
			<button aria-label={t('More emoji')} title={t('More emoji')} onClick={() => setPop('emoji')}><Icon name="smile" /></button>
			{open && <button aria-label={t('Answer in a thread')} title={t('Answer in a thread')} onClick={() => open(m)}><Icon name="chat" /></button>}
			{answer && <button aria-label={t('Reply')} title={t('Reply')} onClick={() => answer(m)}><Icon name="reply" /></button>}
			<button aria-label={t('More')} title={t('More')} aria-expanded={pop === 'more'} onClick={() => setPop('more')}><Icon name="more" /></button>
			{pop === 'more' && <Menu close={() => setPop('')} acts={acts()} />}
			{pop === 'emoji' && <Emoji pick={react} close={() => setPop('')} />}
		</div>}
		{pop === 'sheet' && <Later get={() => extra().then((x) => x.Sheet)} m={m} reacts={[...REACTS, '🎉', '🙏']} react={react} more={() => setPop('emoji')} close={() => setPop((p) => (p === 'sheet' ? '' : p))} acts={[answer && { icon: 'reply', label: t('Reply'), run: () => answer(m) }, open && { icon: 'chat', label: t('Answer in a thread'), run: () => open(m) }, ...acts()]} />}
		{pop === 'remind' && <SendLater name={t('When shall it come back?')} go={t('Remind me')} close={() => setPop('')} pick={(at) => { setPop(''); void act('POST', `/messages/${m.id}/remind`, { at }).then((ok) => ok && toast(t('You will be reminded {when}.', { when: when(at) }))) }} />}
		{pop === 'forward' && <Forward m={m} album={album?.filter((x) => x.id > 0)} conn={conn} close={() => setPop('')} />}
	</article>
}, (a, b) => a.m === b.m && a.first === b.first && a.conn === b.conn && a.names === b.names && a.quote === b.quote && a.inThread === b.inThread && (a.album === b.album || (a.album?.length === b.album?.length && !!a.album?.every((x, i) => x === b.album![i]))) && a.today === b.today && a.picked === b.picked && a.s.members === b.s.members && a.s.speech.ai === b.s.speech.ai
	&& !!a.s.me.stars?.includes(a.m.id) === !!b.s.me.stars?.includes(b.m.id) && a.s.me.recalls?.[a.m.id] === b.s.me.recalls?.[b.m.id] && who(a.seen) === who(b.seen))
const who = (l?: { id: string }[]) => l?.map((x) => x.id).join() ?? ''

function Typing({ conn, s, where }: { conn: RoomConn, s: State, where: number }) {
	const who = [...new Set(conn.sessions.filter((x) => x.typing === where && x.actor !== s.me.id).map((x) => x.name))]
	return <p class={'typing' + (who.length ? ' on' : '')} aria-live="polite">{who.length > 0 && <><i /><i /><i />{who.length === 1 ? t('{name} is writing', { name: who[0] }) : who.length === 2 ? t('{a} and {b} are writing', { a: who[0], b: who[1] }) : t('Several people are writing')}</>}</p>
}

function Thread({ root, conn, s, names, close }: { root: Message, conn: RoomConn, s: State, names: string[], close: () => void }) {
	const [all, setAll] = useState<{ root: Message, messages: Message[] } | null>(null), [edit, setEdit] = useState<Message | null>(null)
	const log = useRef<HTMLDivElement>(null), stick = useRef(true)
	const news = s.messages.filter((m) => m.thread === root.id), last = news[news.length - 1]?.id ?? 0
	const load = () => conn.api('GET', `/messages?thread=${root.id}`).then(setAll).catch(() => {})
	useEffect(() => { load() }, [root.id, s.room.rev, last])
	const list = useMemo(() => { const known = new Set(all?.messages.map((m) => m.id)); return [...(all?.messages ?? []), ...news.filter((m) => !known.has(m.id)), ...conn.pending.filter((m) => m.thread === root.id)].filter((m) => !gone(m)) }, [all, last, conn.pending])
	useLayoutEffect(() => { const l = log.current; if (l && stick.current) l.scrollTop = l.scrollHeight }, [list.length])
	useEffect(() => { const l = log.current!, o = new ResizeObserver(() => { if (stick.current) l.scrollTop = l.scrollHeight }); o.observe(l); for (const c of l.children) o.observe(c); return () => o.disconnect() }, [list.length])
	const { lead, rest } = useMemo(() => albums(list), [list])
	const row = (m: Message, first: boolean) => rest.has(m.id) ? null : <Row album={lead.get(m.id)} key={conn.keys.get(m.id) ?? m.id} m={m} first={first} conn={conn} s={s} names={names} jump={() => {}} edit={setEdit} changed={load} inThread />
	return <aside class="rtv-thread" aria-label={t('Thread')}><header><h3>{t('Thread')}</h3><button class="rtv-ib" aria-label={t('Close the thread')} title={t('Close the thread')} onClick={close}><Icon name="x" /></button></header>
		<div class="log" ref={log} onScroll={(e) => { const l = e.currentTarget; stick.current = l.scrollHeight - l.scrollTop - l.clientHeight < 60 }}>{row(all?.root ?? root, true)}{list.length > 0 && <p class="day">{n('%n answer', '%n answers', list.length)}</p>}{list.map((m, i) => row(m, !i || list[i - 1].actor !== m.actor || m.at - list[i - 1].at > 420))}</div>
		<Typing conn={conn} s={s} where={root.id} /><Write conn={conn} s={s} thread={root.id} edit={edit} setEdit={setEdit} sent={() => { stick.current = true }} /></aside>
}

const SOME = 40
/** What is different in an older message comes with the next look at the room. */
const still_ = () => {}
/** The conversation of a room, wherever it is shown: on its own, beside the table or during a call. */
export function Chat({ conn, s, top }: { conn: RoomConn, s: State, top?: ComponentChildren }) {
	const [reply, setReply] = useState<Message | null>(null), [edit, setEdit] = useState<Message | null>(null), [thread, setThread] = useState<Message | null>(null)
	useBack(!!thread, () => setThread(null))
	const [drag, setDrag] = useState(false), [away, setAway] = useState(false), [pins, setPins] = useState(false), [missed, setMissed] = useState<string | null>(null), [end, setEnd] = useState(false)
	const [find, setFind] = useState(false), [picked, setPicked] = useState<number[] | null>(null), [back, setBack] = useState(() => (top ? '' : wall(conn.token)))
	const list = useRef<HTMLDivElement>(null), stick = useRef(true), busy = useRef(false)
	useEffect(() => conn.readingHere(list.current!), [conn])
	// What comes from the last visit knows nothing about what is new; the server's first answer does.
	const since = useRef(conn.stale ? Infinity : s.me.lastRead ?? 0), old = useRef(conn.stale), names = useMemo(() => s.members.map((m) => m.name), [s.members])
	if (old.current && !conn.stale) { old.current = false; if (since.current === Infinity) since.current = s.me.lastRead ?? 0 }
	const all = useMemo(() => { const low = s.messages[0]?.id ?? Infinity; return [...conn.older.filter((m) => m.id < low), ...s.messages, ...conn.pending].filter((m) => !m.thread && !gone(m)) }, [s.messages, conn.older, conn.pending])
	const lastId = all[all.length - 1]?.id ?? 0
	// Of a long conversation only the end is drawn at first. The rest is there as soon as somebody goes up, before they arrive.
	const [from, setFrom] = useState(() => (all.length > SOME * 1.5 ? all[all.length - SOME].id : 0)), held = useRef<[number, number] | null>(null)
	const whole = () => { const l = list.current!; if (!from) return false; held.current = [l.scrollTop, l.scrollHeight]; setFrom(0); return true }
	useLayoutEffect(() => { const l = list.current!; if (!from) { if (held.current) { l.scrollTop = held.current[0] + l.scrollHeight - held.current[1]; held.current = null } } else if (l.scrollHeight < l.clientHeight + 300) whole() }, [from])
	useLayoutEffect(() => { const l = list.current!; if (stick.current) l.scrollTop = l.scrollHeight }, [lastId, all[all.length - 1]?.reacts.length])
	useEffect(() => { const l = list.current!, o = new ResizeObserver(() => { if (stick.current) l.scrollTop = l.scrollHeight }); o.observe(l); for (const c of l.children) o.observe(c); return () => o.disconnect() }, [lastId, from])
	// Older ones come in above. What somebody is looking at stays where it is, also when they went on scrolling in the meantime.
	const first = all[0]?.id ?? 0, begins = useRef(first), eye = useRef<[HTMLElement, number] | null>(null)
	if (first < begins.current && list.current && !stick.current) { const y = list.current.getBoundingClientRect().top, el = [...list.current.querySelectorAll<HTMLElement>('article')].find((x) => x.getBoundingClientRect().bottom > y); eye.current = el ? [el, el.getBoundingClientRect().top] : null }
	begins.current = first
	useLayoutEffect(() => { const e = eye.current; eye.current = null; if (e?.[0].isConnected) list.current!.scrollTop += e[0].getBoundingClientRect().top - e[1] }, [first])
	const more = async () => {
		if (whole() || busy.current || end) return
		busy.current = true
		let ok = true
		try { if (!await conn.back()) setEnd(true) } catch { ok = false }
		requestAnimationFrame(() => { if (ok) busy.current = false; else setTimeout(() => { busy.current = false }, 2000) }) // the line may be back in a moment
	}
	const jump = async (id: number) => {
		stick.current = false
		if (!document.getElementById('m' + id) && from) { setFrom(0); await new Promise((ok) => setTimeout(ok, 60)) }
		// Found in the list before it has arrived here.
		if (id > Math.max(0, ...(conn.state?.messages ?? []).map((m) => m.id))) { await conn.refresh().catch(() => {}); await new Promise((ok) => setTimeout(ok, 60)) }
		if (!document.getElementById('m' + id)) { try { for (let i = 0; i < 60 && await conn.back(id) && !conn.older.some((m) => m.id === id) && conn.older[0]?.id > id; i++); } catch { /* it is gone */ } await new Promise((ok) => setTimeout(ok, 60)) }
		let el = document.getElementById('m' + id)
		if (!el) {
			// Behind the "+3" of a wall: then the wall is the place.
			const every = [...conn.older, ...(conn.state?.messages ?? [])], x = every.find((m) => m.id === id)
			if (x?.meta?.album) for (const y of every) if (!el && y.actor === x.actor && y.meta?.album === x.meta.album) el = document.getElementById('m' + y.id)
		}
		if (!el) return toast(t('This message is not here any more.'))
		el.scrollIntoView({ block: 'center' }); el.classList.remove('lit'); void el.offsetWidth; el.classList.add('lit')
	}
	useEffect(() => { if (conn.stale) return; const h = () => { const s = conn.state!; const m = location.hash.match(/^#m(\d+)(?:\.(\d+))?$/); if (m) history.replaceState(history.state, '', location.pathname + location.search); if (m?.[2]) seek({ id: +m[2], thread: +m[1] } as Message); else if (m) jump(+m[1]).then(() => { const x = s.messages.find((y) => y.id === +m[1]); if (x?.thread) setThread(s.messages.find((y) => y.id === x.thread) ?? null) }) }; h(); addEventListener('hashchange', h); return () => removeEventListener('hashchange', h) }, [conn.stale])
	const [was, setWas] = useState<Message | null>(null)
	useEffect(() => { const f = (e: Event) => { if (list.current?.isConnected && !list.current.closest('.rtv.under')) setWas((e as CustomEvent).detail) }; addEventListener('rtv-was', f); return () => removeEventListener('rtv-was', f) }, [])
	const take = useRef<(f: Iterable<File> | null | undefined) => void>(() => {})
	/** Where each of the others has got to. */
	const seen = useMemo(() => {
		const out: Record<number, { id: string, name: string }[]> = {}
		for (const m of s.members) { const r = conn.reads[m.id]; if (m.id === s.me.id || !r) continue; let i = all.length - 1; while (i >= 0 && (all[i].id > r || all[i].id < 0 || all[i].kind === 'system')) i--; const x = all[i]; if (x) (out[x.id] ??= []).push(m) }
		return out
	}, [JSON.stringify(conn.reads), all])
	const fresh = since.current === Infinity ? 0 : all.find((m) => m.id > since.current && m.actor !== s.me.id && m.kind !== 'system')?.id ?? 0
	const count = fresh ? all.filter((m) => m.id >= fresh && m.kind !== 'system').length : 0
	const ask = () => attempt(async () => { setMissed(''); try { setMissed((await conn.api('POST', '/catchup', { from: fresh })).text) } catch (e) { setMissed(null); throw e } })
	useEffect(() => {
		const f = () => { if (list.current?.closest('.rtv-talk')) setFind(true) }, w = (e: Event) => { const d = (e as CustomEvent).detail; if (d.token === conn.token && !top) setBack(d.k) }
		// The browser only finds what is drawn; this finds everything. Pressed once more, the browser has its turn.
		const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key === 'f' && list.current?.closest('.rtv-talk') && !document.querySelector('dialog[open]') && !document.activeElement?.closest('.rtv-seek')) { e.preventDefault(); if (document.querySelector('.rtv-seek')) dispatchEvent(new Event('rtv-find')); else setFind(true) } }
		addEventListener('rtv-find', f); addEventListener('rtv-wall', w); addEventListener('keydown', k)
		return () => { removeEventListener('rtv-find', f); removeEventListener('rtv-wall', w); removeEventListener('keydown', k) }
	}, [conn.token])
	useEffect(() => { if (touch() && conn.member && all.length > 1) try { if (!localStorage.getItem('roundtable.hand')) { localStorage.setItem('roundtable.hand', '1'); toast(t('Swipe a message to the right to answer it. Hold it to see everything else.')) } } catch { /* private window */ } }, [])
	const choose = useRef((m: Message) => setPicked((l) => { const ids = albumOf.current(m), was = l ?? []; return was.includes(m.id) ? was.filter((x) => !ids.includes(x)) : [...was, ...ids] })), albumOf = useRef<(m: Message) => number[]>((m) => [m.id])
	const seek = async (m: Message) => { const root = m.thread; await jump(root || m.id); if (!root) return 'm' + m.id; const r = [...conn.older, ...(conn.state?.messages ?? [])].find((x) => x.id === root); if (r) setThread(r); for (let i = 0; i < 30 && !document.getElementById('t' + m.id); i++) await new Promise((ok) => setTimeout(ok, 100)); document.getElementById('t' + m.id)?.scrollIntoView({ block: 'center' }); return 't' + m.id }
	const chosen = useMemo(() => (picked ? all.filter((m) => picked.includes(m.id) && !m.deleted) : []), [picked, all])
	const today = new Date().toDateString(), run = useRef({ jump, ask }); run.current = { jump, ask }
	// A long conversation is drawn from the end; what lies further up is drawn when somebody goes there.
	// It is only drawn again when something in it is different, not with every heartbeat.
	const rows = useMemo(() => {
		let lastDay = '', lastWho = '', lastAt = 0
		const byId = new Map(all.map((m) => [m.id, m])), { lead, rest } = albums(all)
		albumOf.current = (m) => lead.get(m.id)?.filter((x) => x.id > 0).map((x) => x.id) ?? [m.id]
		return all.map((m, i) => {
			if ((m.id > 0 && m.id < from && !lead.get(m.id)?.some((x) => x.id >= from)) || lengthAgain(all, i)) return null
			const d = day(m.at), newDay = d !== lastDay
			lastDay = d
			const head = <>{newDay && <p class="day" key={'d' + m.id}>{d}</p>}{m.id === fresh && <p class="new" key="new"><span>{t('New')}</span>{count > 9 && s.speech.ai && conn.member && missed === null && <button class="rtv-btn s" onClick={() => run.current.ask()}><Icon name="spark" />{t('What did I miss?')}</button>}</p>}
				{m.id === fresh && missed !== null && <div class="missed" key="missed">{missed === '' ? <p class="none">{t('Reading for you …')}</p> : <><small>{t('Written by a machine from the messages below')}</small><Rich text={missed} names={names} /></>}</div>}</>
			const key = conn.keys.get(m.id) ?? m.id
			if (m.kind === 'system') { lastWho = ''; return <Fragment key={key}>{head}<p class="sys" key={m.id}>{systemText(m)}<time>{time(m.at)}</time></p></Fragment> }
			if (rest.has(m.id)) return <Fragment key={key}>{head}</Fragment>
			const album = lead.get(m.id), first = newDay || m.id === fresh || m.actor !== lastWho || m.at - lastAt > 420
			lastWho = m.actor; lastAt = m.at
			return <Fragment key={key}>{head}<Row album={album} today={today} m={m} first={first} conn={conn} s={s} names={names} quote={m.replyTo ? byId.get(m.replyTo) : null} jump={(id) => run.current.jump(id)} answer={setReply} open={setThread} edit={setEdit} picked={picked ? picked.includes(m.id) : undefined} pick={conn.member ? choose.current : undefined} seen={album ? album.flatMap((x) => seen[x.id] ?? []) : seen[m.id]} changed={still_} /></Fragment>
		})
	}, [all, from, picked, names, fresh, count, missed, seen, s.members, s.me.stars, JSON.stringify(s.me.recalls), s.speech.ai, today])
	return <div class={'rtv-chat' + (drag ? ' drag' : '') + (thread ? ' two' : '') + (back ? ' wall' : '') + (picked ? ' picking' : '')} onDragOver={(e) => { if (conn.member && e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setDrag(true) } }} onDragLeave={() => setDrag(false)} onDrop={(e) => { setDrag(false); if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); take.current(e.dataTransfer.files) }}>
		{was && <Later get={() => import('./chatplus').then((x) => x.Was)} m={all.find((x) => x.id === was.id) ?? was} conn={conn} names={names} close={() => setWas(null)} />}
		<section class="main" style={back ? { '--wall': `url("${picture(back)}")` } as any : undefined}>
			{top}
			{find && <Later get={() => extra().then((x) => x.Find)} conn={conn} go={seek} close={() => setFind(false)} />}
			{s.pins?.length > 0 && <div class={'pins' + (pins ? ' open' : '')}><button onClick={() => (s.pins.length === 1 ? seek(s.pins[0]) : setPins(!pins))} aria-expanded={pins}><Icon name="pin" /><span><b>{s.pins[0].name}</b> {plain(s.pins[0].body).slice(0, 110)}</span>{s.pins.length > 1 && <em>{s.pins.length}</em>}</button>
				{pins && <ul>{s.pins.map((p) => <li key={p.id}><button onClick={() => { setPins(false); void seek(p) }}><b>{p.name}</b> {plain(p.body).slice(0, 160)}</button></li>)}</ul>}</div>}
			<div class="log" ref={list} role="log" aria-label={t('Messages')} onScroll={(e) => { const l = e.currentTarget, d = l.scrollHeight - l.scrollTop - l.clientHeight; stick.current = d < 60; if ((d > 500) !== away) setAway(d > 500); if (l.scrollTop < (from ? 900 : 240) && all.length >= 60) more() }}>
				{rows}
			</div>
			{away && <button class="down rtv-ib" aria-label={t('To the newest message')} title={t('To the newest message')} onClick={() => { const l = list.current!; stick.current = true; l.scrollTo({ top: l.scrollHeight, behavior: 'smooth' }) }}><Icon name="up" /></button>}
			<Typing conn={conn} s={s} where={1} />
			{picked && <Later get={() => extra().then((x) => x.Several)} list={chosen} conn={conn} s={s} close={() => setPicked(null)} gone={(id: number) => conn.touch(id, (m) => ({ ...m, deleted: true, body: '', meta: null, reacts: [] }))} />}
			<Write key={conn.token} take={take} conn={conn} s={s} reply={reply} setReply={setReply} edit={edit} setEdit={setEdit} sent={() => { stick.current = true; since.current = Infinity }} />
		</section>
		{thread && <Thread key={thread.id} root={thread} conn={conn} s={s} names={names} close={() => setThread(null)} />}
	</div>
}
