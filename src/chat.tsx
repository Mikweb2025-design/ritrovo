import { memo } from 'preact/compat'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Token } from './token'
import { boot, day, n, t, time, when } from './nc'
import { InstallBar, InstallLink } from './install'
import { canPush, pushState, setPush, standalone, type PushState } from './pwa'
import { plain } from './rich'
import { call as api, keep, peek, type RoomConn } from './room'
import { FileCard } from './files'
import { People, PeoplePicker } from './people'
import { Light, Snap, isPic } from './light'
import { handed } from './parcels'
import { Leave } from './leave'
import { PickPortrait, RoomPortrait, portrait, setPortrait } from './portrait'
import { Chat, draft, go, Menu } from './talk'
import type { Found, Level, Message, Person, Presence, State, Talk } from './types'
import { Avatar, Icon, Modal, Switch, attempt, toast, unsent } from './ui'

const short = (s: number) => { const d = Date.now() / 1000 - s; return new Date(s * 1000).toDateString() === new Date().toDateString() ? time(s) : d < 6 * 86400 ? day(s).slice(0, 2) : new Date(s * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'numeric' }) }
const Dot = ({ p }: { p: Presence | null }) => (p && p.s !== 'offline' && p.s !== 'invisible' ? <i class={'pres ' + p.s} title={{ online: t('Online'), away: t('Away'), dnd: t('Do not disturb'), busy: t('Busy') }[p.s] ?? ''} /> : null)
const title = (c: { self: boolean, name: string }) => (c.self ? t('Notes to myself') : c.name)
function Face({ c, size = 44 }: { c: Talk, size?: number }) {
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

function Group({ close, open, group, first = [] }: { close: () => void, open: (t: string) => void, group?: boolean, first?: Person[] }) {
	const [who, setWho] = useState<Person[]>(first), [name, setName] = useState(''), [face, setFace] = useState<{ b: Blob, src: string } | null>(null), [busy, setBusy] = useState(false)
	useEffect(() => () => { if (face) URL.revokeObjectURL(face.src) }, [face])
	const one = !group && who.length === 1 && !who[0].group && !who[0].mail && !name.trim()
	const start = async () => {
		setBusy(true)
		await attempt(async () => {
			const r = one ? await api('POST', '/chats/direct', { uid: who[0].id }) : await api('POST', '/rooms', { kind: 'space', chat: true, name: name.trim() || who.map((p) => p.name.split(' ')[0]).slice(0, 4).join(', ') || t('New group'), members: who.map((p) => p.id) })
			if (face && !one) await attempt(() => setPortrait(r.token, face.b))
			close(); open(r.token); unsent(r.unsent)
		})
		setBusy(false)
	}
	return <Modal title={group ? t('New group') : t('New conversation')} onClose={close}><form class="rtv-newchat" onSubmit={(e) => { e.preventDefault(); if (who.length || name.trim()) start() }}>
		{group && <PickPortrait src={face?.src ?? ''} set={(b) => setFace({ b, src: URL.createObjectURL(b) })} clear={() => setFace(null)} />}
		{group && <label class="f"><span>{t('Name of the group')}</span><input value={name} maxLength={200} placeholder={t('Summer party, for example')} autofocus onInput={(e) => setName(e.currentTarget.value)} /></label>}
		<div class="f"><span>{group ? t('Who is in it?') : t('With whom?')}</span><PeoplePicker mail value={who} set={setWho} />{group && <small>{t('For somebody without an account here, just write the mail address. The link in the mail is all they need.')}</small>}</div>
		{!group && (who.length > 1 || who.some((p) => p.group || p.mail) || name) && <label class="f"><span>{t('Name of the group (optional)')}</span><input value={name} maxLength={200} onInput={(e) => setName(e.currentTarget.value)} /></label>}
		<p class="none">{group ? t('Everybody in the group sees everything written in it. You can add more people later.') : one || !who.length ? t('One person makes a private conversation, several make a group. A group can meet at its round table at any time.') : t('Everybody in the group sees everything written in it.')}</p>
		<footer>{group ? <button type="button" class="rtv-btn" onClick={close}>{t('Cancel')}</button> : <button type="button" class="rtv-btn" onClick={() => attempt(async () => { const r = await api('POST', '/chats/direct', { uid: boot().uid }); close(); open(r.token) })}>{t('Notes to myself')}</button>}<button class="rtv-btn go" disabled={busy || (!who.length && !name.trim())}>{one ? t('Write') : t('Start the group')}</button></footer>
	</form></Modal>
}

function Results({ what, q, open }: { what: 'mentions' | 'stars' | 'search' | 'asks', q: string, open: (t: string, id: number) => void }) {
	const [list, setList] = useState<Found[] | null>(null)
	useEffect(() => { let on = true; const i = setTimeout(() => api<Found[]>('GET', `/chats/${what}?q=${encodeURIComponent(q)}`).then((r) => on && setList(r)).catch(() => on && setList([])), what === 'search' ? 250 : 0); return () => { on = false; clearTimeout(i) } }, [what, q])
	if (!list) return <div class="rtv-wait" />
	if (!list.length) return <p class="none">{what === 'asks' ? t('Nobody is waiting for an answer from you.') : what === 'stars' ? t('Star a message and you find it here.') : what === 'mentions' ? t('Nobody has mentioned you yet.') : t('Nothing was written about this.')}</p>
	return <ul class="found">{list.map((m) => <li key={m.id}><button onClick={() => open(m.token, m.thread || m.id)}><Avatar id={m.actor} name={m.name} size={32} /><span><b>{m.name}</b><small>{m.room} · {short(m.at)}</small><q>{plain(m.body).slice(0, 180)}</q></span></button>{what === 'asks' && m.meta?.ask && <div class="quick">{m.meta.ask.options.map((o: string, i: number) => <button key={i} class="rtv-btn s" dir="auto" onClick={() => attempt(async () => { await api('POST', `/r/${m.token}/messages/${m.id}/vote`, { n: i, on: true }); setList((l) => l!.filter((x) => x.id !== m.id)); dispatchEvent(new Event('rtv-chats')); toast(t('Your answer is there.')) })}>{o}</button>)}</div>}</li>)}</ul>
}

const List = memo(function List({ chats, asks, active, open, tables }: { asks: number, today: string, chats: Talk[] | null, active: string, open: (t: string, id?: number) => void, tables: () => void }) {
	const [q, setQ] = useState(''), [f, setF] = useState<Filter>(''), [fresh, setFresh] = useState<'' | 'any' | 'group'>(''), [menu, setMenu] = useState(''), [leave, setLeave] = useState<Talk | null>(null), [face, setFace] = useState(''), hold = useRef(0), held = useRef(false), [people, setPeople] = useState<Person[]>([]), rest = useRef(0)
	useEffect(() => { if (q.trim().length < 2) { setPeople([]); return } const i = setTimeout(() => api<Person[]>('GET', '/people?q=' + encodeURIComponent(q)).then((l) => setPeople(l.filter((p) => !p.group))).catch(() => {}), 200); return () => clearTimeout(i) }, [q])
	const s = q.trim().toLowerCase(), all = (chats ?? []).filter((c) => (!s || title(c).toLowerCase().includes(s)) && (f !== 'unread' || c.unread > 0 || c.token === active))
	const strangers = people.filter((p) => !chats?.some((c) => c.with === p.id))
	const change = (c: Talk, b: object) => attempt(async () => { await api('PUT', `/r/${c.token}/mine`, b); dispatchEvent(new Event('rtv-chats')) })
	const row = (c: Talk) => <li key={c.token} class={menu === c.token ? 'open' : ''} onContextMenu={(e) => { e.preventDefault(); setMenu(c.token) }}
		onTouchStart={() => { held.current = false; clearTimeout(hold.current); hold.current = window.setTimeout(() => { held.current = true; navigator.vibrate?.(12); setMenu(c.token) }, 480) }} onTouchMove={() => clearTimeout(hold.current)} onTouchEnd={(e) => { clearTimeout(hold.current); if (held.current && !(e.target as Element).closest('.rtv-menu')) e.preventDefault(); held.current = false }} onTouchCancel={() => clearTimeout(hold.current)}><button class={(c.token === active ? 'on' : '') + (c.unread ? ' new' : '')} aria-current={c.token === active} onPointerEnter={() => { clearTimeout(rest.current); rest.current = window.setTimeout(() => peek(c.token), 60) }} onPointerLeave={() => clearTimeout(rest.current)} onClick={() => { setQ(''); open(c.token) }}><Face c={c} /><span><b>{title(c)}{c.status?.icon && <i class="st">{c.status.icon}</i>}</b><small>{line(c, active)}</small></span>
		<span class="side"><time>{short(c.at)}</time>{c.live ? <em class="live">{t('Live')}</em> : c.unread > 0 ? <em class={c.notify === 'none' ? 'quiet' : ''}>{c.unread > 99 ? '99+' : c.unread}</em> : c.notify === 'none' && <Icon name="mute" />}</span></button>
		<button class="dots" aria-label={t('More about {name}', { name: title(c) })} aria-expanded={menu === c.token} onClick={() => setMenu(menu === c.token ? '' : c.token)}><Icon name="more" /></button>
		{menu === c.token && <Menu close={() => setMenu('')} acts={[
			{ icon: 'star', label: c.fav ? t('No longer a favourite') : t('Favourite'), run: () => change(c, { fav: !c.fav }) },
			{ icon: c.notify === 'none' ? 'bell' : 'mute', label: c.notify === 'none' ? t('Tell me again') : t('Mute'), run: () => change(c, { notify: c.notify === 'none' ? (c.kind === 'direct' ? 'all' : 'mention') : 'none' }) },
			{ icon: 'clock', label: t('Hide until something new comes'), run: () => change(c, { hidden: true }).then((ok) => { if (ok && c.token === active) open('') }) },
			c.kind !== 'direct' && c.may && { icon: 'photo', label: c.picture ? t('Change the picture') : t('Add a picture'), run: () => setFace(c.token) },
			c.kind !== 'direct' && { icon: 'door', label: t('Leave the group'), bad: true, run: () => setLeave(c) }]} />}</li>
	const part = (name: string, l: Talk[], more?: any) => (l.length > 0 || more) && <section key={name}><h3>{name}{more}</h3><ul>{l.map(row)}</ul></section>
	const pick = (x: Filter) => setF(f === x ? '' : x)
	return <nav class="rtv-list" aria-label={t('Conversations')}>
		<header><h1>{t('Chat')}</h1><button class="rtv-ib" aria-label={t('To the tables')} title={t('To the tables')} onClick={tables}><Icon name="table" /></button><button class="rtv-ib go" aria-label={t('New conversation')} title={t('New conversation')} onClick={() => setFresh('any')}><Icon name="plus" /></button></header>
		<label class="find"><Icon name="search" /><input type="search" value={q} placeholder={t('People, groups, messages')} aria-label={t('People, groups, messages')} onInput={(e) => setQ(e.currentTarget.value)} /></label>
		<div class="flt">{([['asks', 'question', t('To answer')], ['unread', 'mail', t('Unread')], ['mentions', 'at', t('Mentions')], ['stars', 'star', t('Starred')]] as [Filter, string, string][]).map(([k, i, l]) => <button key={k} aria-pressed={f === k} onClick={() => pick(k)}><Icon name={i} />{l}{k === 'asks' && asks > 0 && <em>{asks}</em>}</button>)}</div>
		<div class="scroll">
			{!chats ? <div class="rtv-wait" aria-label={t('Loading')} /> : f === 'mentions' || f === 'stars' || f === 'asks' ? <Results key={f === 'asks' ? f + asks : f} what={f} q="" open={open} /> : <>
				{part(t('Favourites'), all.filter((c) => c.fav))}
				{part(t('People'), all.filter((c) => !c.fav && c.kind === 'direct'))}
				{part(t('Groups and tables'), all.filter((c) => !c.fav && c.kind !== 'direct'), !s && !f && <button class="make" onClick={() => setFresh('group')}><Icon name="plus" />{t('New group')}</button>)}
				{strangers.length > 0 && <section><h3>{t('Write to')}</h3><ul>{strangers.map((p) => <li key={p.id}><button onClick={() => attempt(async () => { const r = await api('POST', '/chats/direct', { uid: p.id }); setQ(''); open(r.token) })}><Avatar id={p.id} name={p.name} size={44} /><span><b>{p.name}</b><small>{t('Start a conversation')}</small></span></button></li>)}</ul></section>}
				{s.length > 1 && <section><h3>{t('Messages')}</h3><Results what="search" q={q.trim()} open={open} /></section>}
				{!s && !all.length && <p class="none">{f ? t('You have read everything.') : t('No conversations yet. Press + and write to somebody.')}</p>}</>}
		</div>
		<InstallBar />
		{fresh && <Group group={fresh === 'group'} close={() => setFresh('')} open={open} />}
		{chats?.filter((c) => c.token === face).map((c) => <Modal key={face} title={title(c)} onClose={() => setFace('')}><RoomPortrait token={c.token} mark={c.picture} fresh={async () => {}} /></Modal>)}
		{leave && <Leave token={leave.token} name={title(leave)} me={boot().uid ?? ''} close={() => setLeave(null)} left={() => { keep(leave.token, null); if (leave.token === active) dispatchEvent(new Event('rtv-left')); dispatchEvent(new Event('rtv-chats')) }} />}
	</nav>
}, (a, b) => a.chats === b.chats && a.asks === b.asks && a.active === b.active && a.today === b.today)

function Details({ conn, s, c, close, left, open }: { open: (t: string) => void, conn: RoomConn, s: State, c?: Talk, close: () => void, left: () => void }) {
	const [shared, setShared] = useState<{ files: Message[], links: { url: string, name: string, at: number, id: number }[] } | null>(null), [push, setPushed] = useState<PushState>('no'), [sure, setSure] = useState(false), [group, setGroup] = useState(false)
	useEffect(() => { conn.api('GET', '/shared').then((r) => setShared({ ...r, files: r.files.filter((m: Message) => !m.meta?.voice) })).catch(() => setShared({ files: [], links: [] })) }, [conn.token, s.lastId])
	useEffect(() => { pushState().then(setPushed) }, [])
	const mine = (b: object) => attempt(async () => { await conn.act('PUT', '/mine', b); dispatchEvent(new Event('rtv-chats')) }), two = s.room.kind === 'direct'
	const [look, setLook] = useState(0), pics = (shared?.files ?? []).filter(isPic), docs = (shared?.files ?? []).filter((m) => !isPic(m))
	const levels: [Level, string][] = [['all', t('Every message')], ['mention', t('Only what concerns me')], ['none', t('Nothing')]]
	return <aside class="rtv-details" aria-label={t('Details')}><header><h3>{t('Details')}</h3><button class="rtv-ib" aria-label={t('Close')} onClick={close}><Icon name="x" /></button></header><div class="scroll">
		{!two && conn.moderator && <RoomPortrait token={conn.token} mark={s.room.picture} fresh={() => conn.refresh()} />}
		<label class="f"><span>{t('Tell me about')}</span><select value={s.me.notify} onChange={(e) => mine({ notify: e.currentTarget.value })}>{levels.map(([k, l]) => <option value={k} key={k}>{l}</option>)}</select></label>
		<Switch on={!!s.me.fav} set={(fav) => mine({ fav })} label={t('Favourite')} />
		{canPush() && push !== 'no' && <Switch on={push === 'on'} set={async (on) => setPushed(await setPush(on))} label={t('Notifications on this device')} hint={t('For all conversations, even when the app is closed.')} />}
		{conn.moderator && <label class="f"><span>{t('New messages disappear')}</span><select value={s.room.expire} onChange={(e) => attempt(() => conn.act('PUT', '', { expire: +e.currentTarget.value }))}>{([[0, t('never')], [86400, t('after a day')], [604800, t('after a week')], [2592000, t('after a month')]] as [number, string][]).map(([k, l]) => <option value={k} key={k}>{l}</option>)}</select></label>}
		{!two && <details open={s.members.length < 7}><summary>{n('%n person', '%n people', s.members.length + s.outside.length)}</summary><People conn={conn} s={s} /></details>}
		{pics.length > 0 && <details open><summary>{t('Photos and videos')} ({pics.length})</summary><div class="wall">{pics.slice(0, 60).map((m) => <Snap key={m.id} m={m} conn={conn} on={false} go={() => setLook(m.id)} />)}</div></details>}{look > 0 && <Light conn={conn} start={look} own={pics} close={() => setLook(0)} />}
		<details open><summary>{t('Files')} {shared ? `(${docs.length})` : ''}</summary>{shared && !docs.length && <p class="none">{t('No files yet.')}</p>}<div class="files">{docs.slice(0, 30).map((m) => <FileCard small key={m.id} m={m} conn={conn} />)}</div></details>
		<details open={!!shared?.links.length}><summary>{t('Links')} {shared ? `(${shared.links.length})` : ''}</summary><ul class="links">{shared?.links.slice(0, 40).map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.url.replace(/^https?:\/\/(www\.)?/, '')}</a><small>{l.name} · {short(l.at)}</small></li>)}</ul></details>
		<div class="acts"><InstallLink /><button class="rtv-btn s" onClick={() => attempt(async () => { await conn.api('PUT', '/mine', { hidden: true }); left() })}>{t('Hide until something new comes')}</button>
			{two && !c?.self && <button class="rtv-btn s" onClick={() => setGroup(true)}><Icon name="plus" />{t('New group with {name}', { name: c?.name ?? s.room.name })}</button>}
			{!two && <button class="rtv-btn bad s" onClick={() => setSure(true)}><Icon name="door" />{t('Leave the group')}</button>}</div>
		{sure && <Leave token={conn.token} name={s.room.name} me={s.me.id} close={() => setSure(false)} left={left} />}{group && <Group group first={s.members.filter((m) => m.id !== s.me.id).map((m) => ({ id: m.id, name: m.name }))} close={() => setGroup(false)} open={open} />}
		{c?.kind === 'direct' && c.status?.text && <p class="none">{c.status.icon} {c.status.text}</p>}
	</div></aside>
}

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
export function ChatView({ chats, asks, token, conn, s, fail, open, tables, join, inCall, reload }: { chats: Talk[] | null, asks: number, token: string, conn: RoomConn | null, s: State | null, fail: string, open: (t: string, id?: number) => void, tables: () => void, join: () => void, inCall: boolean, reload: () => void }) {
	const [info, setInfo] = useState(false), c = chats?.find((x) => x.token === token), main = useRef<HTMLElement>(null)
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
			: fail ? <div class="empty"><p>{fail}</p></div>
				: !s || !conn || !r ? <div class="rtv-wait" aria-label={t('Loading')} />
					: <><header><button class="rtv-ib back" aria-label={t('All conversations')} onClick={() => open('')}><Icon name="back" /></button>
						<button class="who" title={t('Details')} aria-expanded={info} onClick={() => setInfo(!info)}>{c && <Face c={c} size={40} />}<span class="ti"><h2>{c ? title(c) : r.name}</h2><p>{sub}</p></span></button>
						<div class="acts">{!two && <button class="rtv-ib" aria-label={t('To the round table')} title={t('To the round table')} onClick={() => go(token)}><Icon name="table" /></button>}
							{!inCall && !c?.self && <button class={'rtv-btn go' + (s.call ? ' live' : '')} onClick={join}><Icon name="cam" /><span>{s.call ? t('Join') : t('Call')}</span></button>}
							<button class="rtv-ib" aria-label={t('Details')} title={t('Details')} aria-expanded={info} onClick={() => setInfo(!info)}><Icon name="info" /></button></div></header>
						<div class="body"><Chat key={token} conn={conn} s={s} />{info && <Details conn={conn} s={s} c={c} close={() => setInfo(false)} left={left} open={(tk) => { setInfo(false); open(tk) }} />}</div></>}</main>
	</div>
}
