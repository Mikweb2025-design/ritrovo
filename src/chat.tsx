import { memo } from 'preact/compat'
import { useEffect, useRef, useState } from 'preact/hooks'
import { PeoplePicker } from './composer'
import { Token } from './hall'
import { boot, day, n, t, time, when } from './nc'
import { InstallBar, InstallLink } from './install'
import { canPush, pushState, setPush, standalone, type PushState } from './pwa'
import { plain } from './rich'
import { call as api, keep, peek, type RoomConn } from './room'
import { FileCard, People } from './roomview'
import { Chat, go } from './talk'
import type { Found, Level, Message, Person, Presence, State, Talk } from './types'
import { Avatar, Icon, Modal, Switch, attempt } from './ui'

const short = (s: number) => { const d = Date.now() / 1000 - s; return new Date(s * 1000).toDateString() === new Date().toDateString() ? time(s) : d < 6 * 86400 ? day(s).slice(0, 2) : new Date(s * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'numeric' }) }
const Dot = ({ p }: { p: Presence | null }) => (p && p.s !== 'offline' && p.s !== 'invisible' ? <i class={'pres ' + p.s} title={{ online: t('Online'), away: t('Away'), dnd: t('Do not disturb'), busy: t('Busy') }[p.s] ?? ''} /> : null)
const title = (c: { self: boolean, name: string }) => (c.self ? t('Notes to myself') : c.name)
function Face({ c, size = 44 }: { c: Talk, size?: number }) {
	return <span class="face">{c.kind === 'direct' ? <Avatar id={c.with || boot().uid || ''} name={c.name} size={size} /> : <Token points={[]} hue={c.hue} live={c.live} size={size} />}<Dot p={c.status} /></span>
}

function line(c: Talk) {
	if (!c.last) return t('Say hello')
	const what = c.last.voice ? t('Voice message') : c.last.kind === 'file' ? c.last.body : /^https?:\S+\/apps\/roundtable\/r\/\w+$/.test(c.last.body) ? t('Link to a video call') : plain(c.last.body)
	return (c.last.mine ? t('You') + ': ' : c.kind === 'direct' ? '' : c.last.name.split(' ')[0] + ': ') + what
}

type Filter = '' | 'unread' | 'mentions' | 'stars'

function Group({ close, open }: { close: () => void, open: (t: string) => void }) {
	const [who, setWho] = useState<Person[]>([]), [name, setName] = useState(''), [busy, setBusy] = useState(false)
	const one = who.length === 1 && !who[0].group && !name.trim()
	const start = async () => {
		setBusy(true)
		await attempt(async () => {
			const r = one ? await api('POST', '/chats/direct', { uid: who[0].id }) : await api('POST', '/rooms', { kind: 'space', chat: true, name: name.trim() || who.map((p) => p.name.split(' ')[0]).slice(0, 4).join(', ') || t('New group'), members: who.map((p) => p.id) })
			close(); open(r.token)
		})
		setBusy(false)
	}
	return <Modal title={t('New conversation')} onClose={close}><form class="rtv-newchat" onSubmit={(e) => { e.preventDefault(); if (who.length || name.trim()) start() }}>
		<div class="f"><span>{t('With whom?')}</span><PeoplePicker value={who} set={setWho} /></div>
		{(who.length > 1 || who.some((p) => p.group) || name) && <label class="f"><span>{t('Name of the group (optional)')}</span><input value={name} maxLength={200} onInput={(e) => setName(e.currentTarget.value)} /></label>}
		<p class="none">{one || !who.length ? t('One person makes a private conversation, several make a group. A group can meet at its round table at any time.') : t('Everybody in the group sees everything written in it.')}</p>
		<footer><button type="button" class="rtv-btn" onClick={() => attempt(async () => { const r = await api('POST', '/chats/direct', { uid: boot().uid }); close(); open(r.token) })}>{t('Notes to myself')}</button><button class="rtv-btn go" disabled={busy || (!who.length && !name.trim())}>{one ? t('Write') : t('Start the group')}</button></footer>
	</form></Modal>
}

function Results({ what, q, open }: { what: 'mentions' | 'stars' | 'search', q: string, open: (t: string, id: number) => void }) {
	const [list, setList] = useState<Found[] | null>(null)
	useEffect(() => { let on = true; const i = setTimeout(() => api<Found[]>('GET', `/chats/${what}?q=${encodeURIComponent(q)}`).then((r) => on && setList(r)).catch(() => on && setList([])), what === 'search' ? 250 : 0); return () => { on = false; clearTimeout(i) } }, [what, q])
	if (!list) return <div class="rtv-wait" />
	if (!list.length) return <p class="none">{what === 'stars' ? t('Star a message and you find it here.') : what === 'mentions' ? t('Nobody has mentioned you yet.') : t('Nothing was written about this.')}</p>
	return <ul class="found">{list.map((m) => <li key={m.id}><button onClick={() => open(m.token, m.thread || m.id)}><Avatar id={m.actor} name={m.name} size={32} /><span><b>{m.name}</b><small>{m.room} · {short(m.at)}</small><q>{plain(m.body).slice(0, 180)}</q></span></button></li>)}</ul>
}

const List = memo(function List({ chats, active, open, tables }: { today: string, chats: Talk[] | null, active: string, open: (t: string, id?: number) => void, tables: () => void }) {
	const [q, setQ] = useState(''), [f, setF] = useState<Filter>(''), [fresh, setFresh] = useState(false), [people, setPeople] = useState<Person[]>([]), rest = useRef(0)
	useEffect(() => { if (q.trim().length < 2) { setPeople([]); return } const i = setTimeout(() => api<Person[]>('GET', '/people?q=' + encodeURIComponent(q)).then((l) => setPeople(l.filter((p) => !p.group))).catch(() => {}), 200); return () => clearTimeout(i) }, [q])
	const s = q.trim().toLowerCase(), all = (chats ?? []).filter((c) => (!s || title(c).toLowerCase().includes(s)) && (f !== 'unread' || c.unread > 0 || c.token === active))
	const strangers = people.filter((p) => !chats?.some((c) => c.with === p.id))
	const row = (c: Talk) => <li key={c.token}><button class={(c.token === active ? 'on' : '') + (c.unread ? ' new' : '')} aria-current={c.token === active} onPointerEnter={() => { clearTimeout(rest.current); rest.current = window.setTimeout(() => peek(c.token), 60) }} onPointerLeave={() => clearTimeout(rest.current)} onClick={() => { setQ(''); open(c.token) }}><Face c={c} /><span><b>{title(c)}{c.status?.icon && <i class="st">{c.status.icon}</i>}</b><small>{line(c)}</small></span>
		<span class="side"><time>{short(c.at)}</time>{c.live ? <em class="live">{t('Live')}</em> : c.unread > 0 ? <em class={c.notify === 'none' ? 'quiet' : ''}>{c.unread > 99 ? '99+' : c.unread}</em> : c.notify === 'none' && <Icon name="mute" />}</span></button></li>
	const part = (name: string, l: Talk[]) => l.length > 0 && <section key={name}><h3>{name}</h3><ul>{l.map(row)}</ul></section>
	const pick = (x: Filter) => setF(f === x ? '' : x)
	return <nav class="rtv-list" aria-label={t('Conversations')}>
		<header><h1>{t('Chat')}</h1><button class="rtv-ib" aria-label={t('To the tables')} title={t('To the tables')} onClick={tables}><Icon name="table" /></button><button class="rtv-ib go" aria-label={t('New conversation')} title={t('New conversation')} onClick={() => setFresh(true)}><Icon name="plus" /></button></header>
		<label class="find"><Icon name="search" /><input type="search" value={q} placeholder={t('People, groups, messages')} aria-label={t('People, groups, messages')} onInput={(e) => setQ(e.currentTarget.value)} /></label>
		<div class="flt">{([['unread', 'mail', t('Unread')], ['mentions', 'at', t('Mentions')], ['stars', 'star', t('Starred')]] as [Filter, string, string][]).map(([k, i, l]) => <button key={k} aria-pressed={f === k} onClick={() => pick(k)}><Icon name={i} />{l}</button>)}</div>
		<div class="scroll">
			{!chats ? <div class="rtv-wait" aria-label={t('Loading')} /> : f === 'mentions' || f === 'stars' ? <Results what={f} q="" open={open} /> : <>
				{part(t('Favourites'), all.filter((c) => c.fav))}
				{part(t('People'), all.filter((c) => !c.fav && c.kind === 'direct'))}
				{part(t('Groups and tables'), all.filter((c) => !c.fav && c.kind !== 'direct'))}
				{strangers.length > 0 && <section><h3>{t('Write to')}</h3><ul>{strangers.map((p) => <li key={p.id}><button onClick={() => attempt(async () => { const r = await api('POST', '/chats/direct', { uid: p.id }); setQ(''); open(r.token) })}><Avatar id={p.id} name={p.name} size={44} /><span><b>{p.name}</b><small>{t('Start a conversation')}</small></span></button></li>)}</ul></section>}
				{s.length > 1 && <section><h3>{t('Messages')}</h3><Results what="search" q={q.trim()} open={open} /></section>}
				{!s && !all.length && <p class="none">{f ? t('You have read everything.') : t('No conversations yet. Press + and write to somebody.')}</p>}</>}
		</div>
		<InstallBar />
		{fresh && <Group close={() => setFresh(false)} open={open} />}
	</nav>
}, (a, b) => a.chats === b.chats && a.active === b.active && a.today === b.today)

function Details({ conn, s, c, close, left }: { conn: RoomConn, s: State, c?: Talk, close: () => void, left: () => void }) {
	const [shared, setShared] = useState<{ files: Message[], links: { url: string, name: string, at: number, id: number }[] } | null>(null), [push, setPushed] = useState<PushState>('no'), [sure, setSure] = useState(false)
	useEffect(() => { conn.api('GET', '/shared').then((r) => setShared({ ...r, files: r.files.filter((m: Message) => !m.meta?.voice) })).catch(() => setShared({ files: [], links: [] })) }, [conn.token, s.lastId])
	useEffect(() => { pushState().then(setPushed) }, [])
	const mine = (b: object) => attempt(async () => { await conn.act('PUT', '/mine', b); dispatchEvent(new Event('rtv-chats')) }), two = s.room.kind === 'direct'
	const levels: [Level, string][] = [['all', t('Every message')], ['mention', t('Only what concerns me')], ['none', t('Nothing')]]
	return <aside class="rtv-details" aria-label={t('Details')}><header><h3>{t('Details')}</h3><button class="rtv-ib" aria-label={t('Close')} onClick={close}><Icon name="x" /></button></header><div class="scroll">
		<label class="f"><span>{t('Tell me about')}</span><select value={s.me.notify} onChange={(e) => mine({ notify: e.currentTarget.value })}>{levels.map(([k, l]) => <option value={k} key={k}>{l}</option>)}</select></label>
		<Switch on={!!s.me.fav} set={(fav) => mine({ fav })} label={t('Favourite')} />
		{canPush() && push !== 'no' && <Switch on={push === 'on'} set={async (on) => setPushed(await setPush(on))} label={t('Notifications on this device')} hint={t('For all conversations, even when the app is closed.')} />}
		{conn.moderator && <label class="f"><span>{t('New messages disappear')}</span><select value={s.room.expire} onChange={(e) => attempt(() => conn.act('PUT', '', { expire: +e.currentTarget.value }))}>{([[0, t('never')], [86400, t('after a day')], [604800, t('after a week')], [2592000, t('after a month')]] as [number, string][]).map(([k, l]) => <option value={k} key={k}>{l}</option>)}</select></label>}
		{!two && <details open={s.members.length < 7}><summary>{n('%n person', '%n people', s.members.length)}</summary><People conn={conn} s={s} /></details>}
		<details open><summary>{t('Files')} {shared ? `(${shared.files.length})` : ''}</summary>{shared && !shared.files.length && <p class="none">{t('No files yet.')}</p>}<div class="files">{shared?.files.slice(0, 30).map((m) => <FileCard key={m.id} m={m} conn={conn} />)}</div></details>
		<details open={!!shared?.links.length}><summary>{t('Links')} {shared ? `(${shared.links.length})` : ''}</summary><ul class="links">{shared?.links.slice(0, 40).map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.url.replace(/^https?:\/\/(www\.)?/, '')}</a><small>{l.name} · {short(l.at)}</small></li>)}</ul></details>
		<div class="acts"><InstallLink /><button class="rtv-btn s" onClick={() => attempt(async () => { await conn.api('PUT', '/mine', { hidden: true }); left() })}>{t('Hide until something new comes')}</button>
			{!two && (sure ? <button class="rtv-btn bad s" onClick={() => attempt(async () => { await conn.api('DELETE', ''); left() })}>{s.me.role === 'owner' ? t('Yes, delete it for everybody') : t('Yes, leave')}</button> : <button class="rtv-btn bad s" onClick={() => setSure(true)}>{s.me.role === 'owner' ? t('Delete the group') : t('Leave the group')}</button>)}</div>
		{c?.kind === 'direct' && c.status?.text && <p class="none">{c.status.icon} {c.status.text}</p>}
	</div></aside>
}

/** Google Chat in the house of the round table: everybody one writes with on the left, the conversation beside it. */
export function ChatView({ chats, token, conn, s, fail, open, tables, join, inCall, reload }: { chats: Talk[] | null, token: string, conn: RoomConn | null, s: State | null, fail: string, open: (t: string, id?: number) => void, tables: () => void, join: () => void, inCall: boolean, reload: () => void }) {
	const [info, setInfo] = useState(false), c = chats?.find((x) => x.token === token), main = useRef<HTMLElement>(null)
	useEffect(() => { const h = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === 'k' && !document.querySelector('dialog[open]')) { const i = document.querySelector<HTMLInputElement>('.rtv-list .find input'); if (i) { e.preventDefault(); e.stopPropagation(); i.focus(); i.select() } } }; addEventListener('keydown', h, true); return () => removeEventListener('keydown', h, true) }, [])
	const r = s?.room, two = r?.kind === 'direct', here = s && conn ? new Set(conn.sessions.map((x) => x.actor)) : null
	const sub = !s || !r ? '' : two ? (c?.self ? t('Only you can read this.') : c?.status?.text ? `${c.status.icon} ${c.status.text}` : here!.size > 1 ? t('is here now') : c?.status?.s === 'online' ? t('Online') : t('Private conversation')) : r.startsAt ? when(r.startsAt) : n('%n person', '%n people', s.members.length)
	const calls = useRef({ open, tables }); calls.current = { open, tables } // the list is only drawn again when something in it has changed
	const left = () => { if (conn) conn.forget = true; keep(token, null); setInfo(false); reload(); open('') }
	return <div class={'rtv-talk' + (token ? ' has' : '') + (standalone() ? ' app' : '')}>
		<List today={new Date().toDateString()} chats={chats} active={token} open={(tk, id) => calls.current.open(tk, id)} tables={() => calls.current.tables()} />
		<main ref={main}>{!token ? <div class="empty"><i class="big" /><h2>{t('Everything that is said between the meetings')}</h2><p>{t('Write to one person or to a group. When writing takes too long, call everybody to the table.')}</p></div>
			: fail ? <div class="empty"><p>{fail}</p></div>
				: !s || !conn || !r ? <div class="rtv-wait" aria-label={t('Loading')} />
					: <><header><button class="rtv-ib back" aria-label={t('All conversations')} onClick={() => open('')}><Icon name="back" /></button>
						{c && <Face c={c} size={40} />}<div class="ti"><h2>{c ? title(c) : r.name}</h2><p>{sub}</p></div>
						<div class="acts">{!two && <button class="rtv-ib" aria-label={t('To the round table')} title={t('To the round table')} onClick={() => go(token)}><Icon name="table" /></button>}
							{!inCall && !c?.self && <button class={'rtv-btn go' + (s.call ? ' live' : '')} onClick={join}><Icon name="cam" /><span>{s.call ? t('Join') : t('Call')}</span></button>}
							<button class="rtv-ib" aria-label={t('Details')} title={t('Details')} aria-expanded={info} onClick={() => setInfo(!info)}><Icon name="info" /></button></div></header>
						<div class="body"><Chat key={token} conn={conn} s={s} />{info && <Details conn={conn} s={s} c={c} close={() => setInfo(false)} left={left} />}</div></>}</main>
	</div>
}
