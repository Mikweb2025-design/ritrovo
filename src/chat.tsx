import { memo } from 'preact/compat'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Token, portrait } from './token'
import { boot, day, n, t, time, when } from './nc'
import { InstallBar } from './install'
import { standalone } from './pwa'
import { plain } from './rich'
import { call as api, keep, peek, type RoomConn } from './room'
import { handed } from './parcels'
import { Chat, draft, go, Menu, sweepShelf } from './talk'
import type { Found, Person, Presence, State, Talk } from './types'
import { Avatar, Icon, Later, Modal, attempt, toast, useBack } from './ui'

/** What opens at a touch comes a moment after the conversation, so that this one is there sooner. */
const side = () => import('./chatside')
export const short = (s: number) => { const d = Date.now() / 1000 - s; return new Date(s * 1000).toDateString() === new Date().toDateString() ? time(s) : d < 6 * 86400 ? day(s).slice(0, 2) : new Date(s * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'numeric' }) }
const Dot = ({ p }: { p: Presence | null }) => (p && p.s !== 'offline' && p.s !== 'invisible' ? <i class={'pres ' + p.s} title={{ online: t('Online'), away: t('Away'), dnd: t('Do not disturb'), busy: t('Busy') }[p.s] ?? ''} /> : null)
export const title = (c: { self: boolean, name: string }) => (c.self ? t('Notes to myself') : c.name)
export function Face({ c, size = 44 }: { c: Talk, size?: number }) {
	return <span class="face">{c.kind === 'direct' ? <Avatar id={c.with || boot().uid || ''} name={c.name} size={size} /> : <Token pic={portrait(c.token, c.picture)} points={[]} hue={c.hue} live={c.live} size={size} />}<Dot p={c.status} /></span>
}

function line(c: Talk, active: string) {
	const d = c.token === active ? '' : draft(`${c.token}.0`).trim()
	if (d) return <><b class="dr">{t('Draft')}:</b> {plain(d).slice(0, 80)}</>
	if (!c.last) return t('Say hello')
	const what = c.last.voice ? t('Voice message') : c.last.kind === 'file' ? c.last.body : /^https?:\S+\/apps\/roundtable\/r\/\w+$/.test(c.last.body) ? t('Link to a video call') : plain(c.last.body)
	return (c.last.mine ? t('You') + ': ' : c.kind === 'direct' ? '' : c.last.name.split(' ')[0] + ': ') + what
}

type Filter = '' | 'unread' | 'mentions' | 'stars' | 'asks'

function Results({ what, q, open }: { what: 'mentions' | 'stars' | 'search' | 'asks', q: string, open: (t: string, id: number | string) => void }) {
	const [list, setList] = useState<Found[] | null>(null)
	useEffect(() => { let on = true; const i = setTimeout(() => api<Found[]>('GET', `/chats/${what}?q=${encodeURIComponent(q)}`).then((r) => on && setList(r)).catch(() => on && setList([])), what === 'search' ? 250 : 0); return () => { on = false; clearTimeout(i) } }, [what, q])
	if (!list) return <div class="rtv-wait" />
	if (!list.length) return <p class="none">{what === 'asks' ? t('Nobody is waiting for an answer from you.') : what === 'stars' ? t('Star a message and you find it here.') : what === 'mentions' ? t('Nobody has mentioned you yet.') : t('Nothing was written about this.')}</p>
	return <ul class="found">{list.map((m) => <li key={m.id}><button onClick={() => open(m.token, m.thread ? `${m.thread}.${m.id}` : m.id)}><Avatar id={m.actor} name={m.name} size={32} /><span><b>{m.name}</b><small>{m.room} · {short(m.at)}</small><q>{plain(m.body).slice(0, 180)}</q></span></button>{what === 'asks' && m.meta?.ask && <div class="quick">{m.meta.ask.options.map((o: string, i: number) => <button key={i} class="rtv-btn s" dir="auto" onClick={() => attempt(async () => { await api('POST', `/r/${m.token}/messages/${m.id}/vote`, { n: i, on: true }); setList((l) => l!.filter((x) => x.id !== m.id)); dispatchEvent(new Event('rtv-chats')); toast(t('Your answer is there.')) })}>{o}</button>)}</div>}</li>)}</ul>
}

/** Fetched while nothing else is to do, so that a touch finds them there. */
const soon = () => { const i = window.setTimeout(() => { side().catch(() => {}) }, 3500); return () => clearTimeout(i) }
const List = memo(function List({ chats, asks, active, open, tables }: { asks: number, today: string, chats: Talk[] | null, active: string, open: (t: string, id?: number | string) => void, tables: () => void }) {
	const [q, setQ] = useState(''), [f, setF] = useState<Filter>(''), [fresh, setFresh] = useState<'' | 'any' | 'group'>(''), [menu, setMenu] = useState(''), [leave, setLeave] = useState<Talk | null>(null), [into, setInto] = useState<Talk | null>(null), [shut, setShut] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('roundtable.shut') ?? '[]') } catch { return [] } }), [face, setFace] = useState(''), hold = useRef(0), held = useRef(false), [people, setPeople] = useState<Person[]>([]), rest = useRef(0)
	useEffect(() => { if (q.trim().length < 2) { setPeople([]); return } const i = setTimeout(() => api<Person[]>('GET', '/people?q=' + encodeURIComponent(q)).then((l) => setPeople(l.filter((p) => !p.group))).catch(() => {}), 200); return () => clearTimeout(i) }, [q])
	useEffect(soon, [])
	const s = q.trim().toLowerCase(), all = (chats ?? []).filter((c) => (!s || title(c).toLowerCase().includes(s)) && (f !== 'unread' || c.unread > 0 || c.token === active))
	const strangers = people.filter((p) => !chats?.some((c) => c.with === p.id))
	const change = (c: Talk, b: object) => attempt(async () => { await api('PUT', `/r/${c.token}/mine`, b); dispatchEvent(new Event('rtv-chats')) })
	const row = (c: Talk) => <li key={c.token} class={menu === c.token ? 'open' : ''} onContextMenu={(e) => { e.preventDefault(); setMenu(c.token) }}
		onTouchStart={() => { held.current = false; clearTimeout(hold.current); hold.current = window.setTimeout(() => { held.current = true; navigator.vibrate?.(12); setMenu(c.token) }, 480) }} onTouchMove={() => clearTimeout(hold.current)} onTouchEnd={(e) => { clearTimeout(hold.current); if (held.current && !(e.target as Element).closest('.rtv-menu')) e.preventDefault(); held.current = false }} onTouchCancel={() => clearTimeout(hold.current)}><button class={(c.token === active ? 'on' : '') + (c.unread ? ' new' : '')} aria-current={c.token === active} onPointerEnter={(e) => { if (e.pointerType !== 'mouse') return; clearTimeout(rest.current); rest.current = window.setTimeout(() => peek(c.token), 60) }} onPointerLeave={() => clearTimeout(rest.current)} onClick={() => { setQ(''); open(c.token) }}><Face c={c} /><span><b>{title(c)}{c.status?.icon && <i class="st">{c.status.icon}</i>}</b><small>{line(c, active)}</small></span>
		<span class="side"><time>{short(c.at)}</time>{c.live ? <em class="live">{t('Live')}</em> : c.unread > 0 ? <em class={c.notify === 'none' ? 'quiet' : ''}>{c.unread > 99 ? '99+' : c.unread}</em> : c.notify === 'none' && <Icon name="mute" />}</span></button>
		<button class="dots" aria-label={t('More about {name}', { name: title(c) })} aria-expanded={menu === c.token} onClick={() => setMenu(menu === c.token ? '' : c.token)}><Icon name="more" /></button>
		{menu === c.token && <Menu close={() => setMenu('')} acts={[
			{ icon: 'star', label: c.fav ? t('No longer a favourite') : t('Favourite'), run: () => change(c, { fav: !c.fav }) },
			{ icon: 'folder', label: c.folder ? t('Another folder') : t('Put it into a folder'), run: () => setInto(c) },
			{ icon: c.notify === 'none' ? 'bell' : 'mute', label: c.notify === 'none' ? t('Tell me again') : t('Mute'), run: () => change(c, { notify: c.notify === 'none' ? 'usual' : 'none' }) },
			{ icon: 'clock', label: t('Hide until something new comes'), run: () => change(c, { hidden: true }).then((ok) => { if (ok && c.token === active) open('') }) },
			c.kind !== 'direct' && c.may && { icon: 'photo', label: c.picture ? t('Change the picture') : t('Add a picture'), run: () => setFace(c.token) },
			c.kind !== 'direct' && { icon: 'door', label: t('Leave the group'), bad: true, run: () => setLeave(c) }]} />}</li>
	const part = (name: string, l: Talk[], more?: any) => (l.length > 0 || more) && <section key={name}><h3>{name}{more}</h3><ul>{l.map(row)}</ul></section>
	const folders = [...new Set((chats ?? []).map((c) => c.folder ?? '').filter(Boolean))].sort((a, b) => a.localeCompare(b)), f_ = (x: string) => !shut.includes(x) || f === 'unread'
	const fold = (x: string) => setShut((l) => { const n = l.includes(x) ? l.filter((y) => y !== x) : [...l, x]; try { localStorage.setItem('roundtable.shut', JSON.stringify(n)) } catch { /* private window */ } return n })
	const pick = (x: Filter) => setF(f === x ? '' : x)
	return <nav class="rtv-list" aria-label={t('Conversations')}>
		<header><h1>{t('Chat')}</h1><button class="rtv-ib" aria-label={t('To the tables')} title={t('To the tables')} onClick={tables}><Icon name="table" /></button><button class="rtv-ib go" aria-label={t('New conversation')} title={t('New conversation')} onClick={() => setFresh('any')}><Icon name="plus" /></button></header>
		<label class="find"><Icon name="search" /><input type="search" value={q} placeholder={t('People, groups, messages')} aria-label={t('People, groups, messages')} onInput={(e) => setQ(e.currentTarget.value)} /></label>
		<div class="flt">{([['asks', 'question', t('To answer')], ['unread', 'mail', t('Unread')], ['mentions', 'at', t('Mentions')], ['stars', 'star', t('Starred')]] as [Filter, string, string][]).map(([k, i, l]) => <button key={k} aria-pressed={f === k} onClick={() => pick(k)}><Icon name={i} />{l}{k === 'asks' && asks > 0 && <em>{asks}</em>}</button>)}</div>
		<div class="scroll">
			{!chats ? <div class="rtv-wait" aria-label={t('Loading')} /> : f === 'mentions' || f === 'stars' || f === 'asks' ? <Results key={f === 'asks' ? f + asks : f} what={f} q="" open={open} /> : <>
				{f === 'unread' && all.some((c) => c.unread > 0) && <button class="allread" onClick={() => attempt(async () => { await api('PUT', '/chats/read'); dispatchEvent(new Event('rtv-chats')) })}><Icon name="check" />{t('Mark everything as read')}</button>}
				{part(t('Favourites'), all.filter((c) => c.fav))}
				{folders.map((f) => { const l = all.filter((c) => !c.fav && c.folder === f), off = !s && !f_(f), news = l.filter((c) => c.unread > 0 && c.notify !== 'none').length; return l.length > 0 && <section key={'f' + f}><h3><button class="fold" aria-expanded={!off} onClick={() => fold(f)}><Icon name="folder" />{f}{off && news > 0 && <em>{news}</em>}<Icon name="up" /></button></h3>{!off && <ul>{l.map(row)}</ul>}</section> })}
				{part(t('People'), all.filter((c) => !c.fav && !c.folder && c.kind === 'direct'))}
				{part(t('Groups and tables'), all.filter((c) => !c.fav && !c.folder && c.kind !== 'direct'), !s && !f && <button class="make" onClick={() => setFresh('group')}><Icon name="plus" />{t('New group')}</button>)}
				{strangers.length > 0 && <section><h3>{t('Write to')}</h3><ul>{strangers.map((p) => <li key={p.id}><button onClick={() => attempt(async () => { const r = await api('POST', '/chats/direct', { uid: p.id }); setQ(''); open(r.token) })}><Avatar id={p.id} name={p.name} size={44} /><span><b>{p.name}</b><small>{t('Start a conversation')}</small></span></button></li>)}</ul></section>}
				{s.length > 1 && <section><h3>{t('Messages')}</h3><Results what="search" q={q.trim()} open={open} /></section>}
				{!s && !all.length && <p class="none">{f ? t('You have read everything.') : t('No conversations yet. Press + and write to somebody.')}</p>}</>}
		</div>
		<InstallBar />
		{fresh && <Later get={() => side().then((x) => x.Group)} group={fresh === 'group'} close={() => setFresh('')} open={open} />}
		{chats?.filter((c) => c.token === face).map((c) => <Modal key={face} title={title(c)} onClose={() => setFace('')}><Later get={() => side().then((x) => x.RoomPortrait)} token={c.token} mark={c.picture} fresh={async () => {}} /></Modal>)}
		{into && <Later get={() => import('./chatplus').then((x) => x.Folder)} c={into} chats={chats ?? []} close={() => setInto(null)} />}
		{leave && <Later get={() => side().then((x) => x.Leave)} token={leave.token} name={title(leave)} me={boot().uid ?? ''} close={() => setLeave(null)} left={() => { keep(leave.token, null); if (leave.token === active) dispatchEvent(new Event('rtv-left')); dispatchEvent(new Event('rtv-chats')) }} />}
	</nav>
}, (a, b) => a.chats === b.chats && a.asks === b.asks && a.active === b.active && a.today === b.today)

setTimeout(() => { if (boot().uid) sweepShelf() }, 4000)

/** Photos came in from another app of the phone. For whom are they? */
function Handed({ chats, open }: { chats: Talk[] | null, open: (t: string) => void }) {
	const [got, setGot] = useState<{ files: File[], text: string } | null>(null), [q, setQ] = useState(''), pic = useRef('')
	useEffect(() => {
		if (location.hash !== '#shared' || !('caches' in window)) return
		history.replaceState(null, '', location.pathname)
		void (async () => {
			const box = await caches.open('roundtable-shared'), files: File[] = []; let text = ''
			for (const k of await box.keys()) { const r = (await box.match(k))!; if (k.url.endsWith('/text')) text = await r.text(); else files.push(new File([await r.blob()], decodeURIComponent(r.headers.get('X-Name') ?? 'file'), { type: r.headers.get('Content-Type') ?? '' })) }
			await caches.delete('roundtable-shared')
			const first = files.find((f) => f.type.startsWith('image/')); if (first) pic.current = URL.createObjectURL(first)
			if (files.length || text) setGot({ files, text })
		})().catch(() => {})
		return () => URL.revokeObjectURL(pic.current)
	}, [])
	if (!got) return null
	return <Modal title={t('Who is this for?')} onClose={() => setGot(null)}><div class="rtv-picker"><p class="rtv-handed">{pic.current && <img src={pic.current} alt="" />}<span>{got.files.length ? n('%n file', '%n files', got.files.length) : got.text.slice(0, 140)}</span></p>
		<input type="search" value={q} placeholder={t('Find a conversation')} aria-label={t('Find a conversation')} onInput={(e) => setQ(e.currentTarget.value)} />
		{!chats ? <div class="rtv-wait" /> : <ul>{chats.filter((c) => title(c).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 60).map((c) => <li key={c.token}><button onClick={() => { Object.assign(handed, { token: c.token, ...got }); setGot(null); open(c.token) }}><Face c={c} size={34} /><span>{title(c)}</span></button></li>)}</ul>}</div></Modal>
}

/** Google Chat in the house of the round table: everybody one writes with on the left, the conversation beside it. */
export function ChatView({ chats, asks, token, conn, s, fail, open, tables, join, inCall, reload }: { chats: Talk[] | null, asks: number, token: string, conn: RoomConn | null, s: State | null, fail: string, open: (t: string, id?: number | string) => void, tables: () => void, join: () => void, inCall: boolean, reload: () => void }) {
	const [info, setInfo] = useState(false); useBack(info, () => setInfo(false)); const c = chats?.find((x) => x.token === token), main = useRef<HTMLElement>(null)
	useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k' && !document.querySelector('dialog[open]')) { const i = document.querySelector<HTMLInputElement>('.rtv-list .find input'); if (i) { e.preventDefault(); e.stopPropagation(); i.focus(); i.select() } } }; addEventListener('keydown', h, true); return () => removeEventListener('keydown', h, true) }, [])
	const r = s?.room, two = r?.kind === 'direct', here = s && conn ? new Set(conn.sessions.map((x) => x.actor)) : null
	const sub = !s || !r ? '' : two ? (c?.self ? t('Only you can read this.') : c?.status?.text ? `${c.status.icon} ${c.status.text}` : here!.size > 1 ? t('is here now') : c?.status?.s === 'online' ? t('Online') : t('Private conversation')) : r.startsAt ? when(r.startsAt) : n('%n person', '%n people', s.members.length + s.outside.length)
	const calls = useRef({ open, tables }); calls.current = { open, tables } // the list is only drawn again when something in it has changed
	const left = () => { if (conn) conn.forget = true; keep(token, null); setInfo(false); reload(); open('') }
	const out = useRef(left); out.current = left
	useEffect(() => { const h = () => out.current(); addEventListener('rtv-left', h); return () => removeEventListener('rtv-left', h) }, [])
	return <div class={'rtv-talk' + (token ? ' has' : '') + (standalone() ? ' app' : '')}>
		<List today={new Date().toDateString()} chats={chats} asks={asks} active={token} open={(tk, id) => calls.current.open(tk, id)} tables={() => calls.current.tables()} />
		<Handed chats={chats} open={(tk) => calls.current.open(tk)} />
		<main ref={main}>{!token ? <div class="empty"><i class="big" /><h2>{t('Everything that is said between the meetings')}</h2><p>{t('Write to one person or to a group. When writing takes too long, call everybody to the table.')}</p></div>
			: fail || !s || !conn || !r ? <><header><button class="rtv-ib back" aria-label={t('All conversations')} onClick={() => open('')}><Icon name="back" /></button><span class="ti">{c && <h2>{title(c)}</h2>}</span></header>{fail ? <div class="empty"><p>{fail}</p></div> : <div class="rtv-wait" aria-label={t('Loading')} />}</>
					: <><header><button class="rtv-ib back" aria-label={t('All conversations')} onClick={() => open('')}><Icon name="back" /></button>
						<button class="who" title={t('Details')} aria-expanded={info} onClick={() => setInfo(!info)}>{c && <Face c={c} size={40} />}<span class="ti"><h2>{c ? title(c) : r.name}</h2><p>{sub}</p></span></button>
						<div class="acts"><button class="rtv-ib seekit" aria-label={t('Search in this conversation')} title={t('Search in this conversation')} onClick={() => dispatchEvent(new Event('rtv-find'))}><Icon name="search" /></button>{!two && <button class="rtv-ib" aria-label={t('To the round table')} title={t('To the round table')} onClick={() => go(token)}><Icon name="table" /></button>}
							{!inCall && !c?.self && <button class={'rtv-btn go' + (s.call ? ' live' : '')} onClick={join}><Icon name="cam" /><span>{s.call ? t('Join') : t('Call')}</span></button>}
							<button class="rtv-ib" aria-label={t('Details')} title={t('Details')} aria-expanded={info} onClick={() => setInfo(!info)}><Icon name="info" /></button></div></header>
						<div class="body"><Chat key={token} conn={conn} s={s} />{info && <Later key={'i' + token} get={() => side().then((x) => x.Details)} conn={conn} s={s} c={c} close={() => setInfo(false)} left={left} open={(tk: string) => { setInfo(false); open(tk) }} />}</div></>}</main>
	</div>
}
