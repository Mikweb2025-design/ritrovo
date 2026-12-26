import { render } from 'preact'
import { createPortal } from 'preact/compat'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { ChatView } from './chat'
import { Token } from './token'
import { isPast, useHome } from './homes'
import type { Call } from './media/call'
import { asset, boot, t, url, when } from './nc'
import { ApiError, RoomConn, brought, call as api, keep } from './room'
import { portrait } from './token'
import { badge, lastOpen, launch, listen, pushed, ready } from './pwa'
import type { HomeRoom, Person, Talk } from './types'
import { Icon, Later, Toasts, attempt, explain, focus, stale, toast, deeper, way } from './ui'

const start = boot()
brought(start.state ?? null)
type Kit = typeof import('./incall')
/** The rooms: with the first drawing where they are what the page is for, otherwise when somebody goes there. */
type Rooms_ = typeof import('./rooms')
let rooms: Rooms_ | null = null
const fetchRooms = () => import('./rooms').then((r) => (rooms = r))
const Part = ({ of, ...props }: { of: keyof Rooms_, [k: string]: any }) => <Later ready={rooms?.[of]} get={() => fetchRooms().then((r) => r[of])} {...props} />
let kit: Kit | null = null, coming: Promise<Kit> | null = null
declare const __CALLCSS__: string
/** The look of a call is as large as the look of everything else together, so it comes with the call. */
const dress = () => new Promise<void>((ok, no) => {
	const l = document.createElement('link')
	l.rel = 'stylesheet'; l.href = `${asset('css/call.css')}?v=${__CALLCSS__}`; l.onload = () => ok(); l.onerror = () => { l.remove(); no(new Error('css')) }
	document.head.append(l)
})
/** Fetched once, tried again if the line was down. */
const fetchKit = () => coming ??= Promise.all([import('./incall'), dress()]).then(([k]) => (kit = k), (e) => { coming = null; throw e })
// The call covers the whole page, so it lives outside the content area of Nextcloud.
if (start.uid) { ready(); const at = launch(start.uid); if (at !== null) { start.chat = true; start.token = at } }
const layer = document.createElement('div')
layer.className = 'rtv rtv-top'

/** The other rooms, under the name of this one. */
function Rooms({ rooms, active, open, plan, close }: { rooms: HomeRoom[], active: string, open: (t: string) => void, plan: () => void, close: () => void }) {
	const [q, setQ] = useState(''), box = useRef<HTMLElement>(null), shut = useRef(close); shut.current = close
	useEffect(() => {
		const key = (e: KeyboardEvent) => { if (e.key === 'Escape') shut.current() }, down = (e: PointerEvent) => { if (!box.current?.parentElement?.contains(e.target as Node)) shut.current() }
		document.addEventListener('keydown', key); document.addEventListener('pointerdown', down)
		return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', down) }
	}, [])
	const list = rooms.filter((r) => r.token !== active && (q ? r.name.toLowerCase().includes(q.toLowerCase()) : !isPast(r))).slice(0, 30)
	return <nav class="rtv-nav" aria-label={t('Other rooms')} ref={box}>
		<input type="search" ref={focus as any} value={q} placeholder={t('Find a room')} aria-label={t('Find a room')} onInput={(e) => setQ(e.currentTarget.value)} />
		{list.length ? <ul>{list.map((r) => <li key={r.token}><button onClick={() => { close(); open(r.token) }}><Token pic={portrait(r.token, r.picture)} points={r.points} hue={r.hue} live={!!r.live} size={38} /><span><b>{r.name}</b><small>{r.live ? t('Live now') : r.kind === 'meeting' ? when(r.startsAt) : ''}</small></span>{r.unread > 0 && <em>{r.unread > 99 ? '99+' : r.unread}</em>}</button></li>)}</ul> : <p class="none">{q ? t('No room with this name.') : t('This is your only room.')}</p>}
		<button class="rtv-btn" onClick={() => { close(); plan() }}><Icon name="plus" />{t('Plan a meeting')}</button>
	</nav>
}

function Gate({ token, onIn }: { token: string, onIn: (name: string, pw: string, invite: string) => Promise<unknown> }) {
	const [info, setInfo] = useState<any>(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false), once = useRef(false)
	const [name, setName] = useState(() => { try { return localStorage.getItem('roundtable.name') ?? '' } catch { return '' } }), [pw, setPw] = useState('')
	const code = location.hash.match(/^#i=(\w{32})$/)?.[1] ?? '' // the link from an invitation opens the door for this person
	useEffect(() => { api('POST', `/r/${token}/info`, { invite: code }).then((i) => { if (i.known) setName((x: string) => x || i.known); setInfo(i) }).catch((e) => setErr(explain(e))) }, [])
	if (!info) return <div class="rtv-gate">{err ? <p>{err}</p> : <div class="rtv-wait" />}</div>
	return <div class={`rtv-gate h${info.hue}`}><form onSubmit={async (e) => { e.preventDefault(); if (once.current) return; once.current = true; setBusy(true); setErr(''); try { localStorage.setItem('roundtable.name', name) } catch { /* private window */ } try { await onIn(name, pw, code) } catch (x) { setErr(explain(x)) } once.current = false; setBusy(false) }}>
		{info.cast && <span class={'rtv-onair' + (info.live ? ' on' : '')}><i /><b>{info.live ? t('LIVE') : t('Livestream')}</b></span>}<h1>{info.name}</h1><p>{t('{name} invites you.', { name: info.owner })}{info.startsAt > 0 && ' ' + when(info.startsAt)}{info.live && !info.cast && ' ' + t('The call is running.')}</p>
		{!start.uid && <label class="f"><span>{t('Your name')}</span><input ref={focus} required maxLength={60} value={name} autocomplete="name" onInput={(e) => setName(e.currentTarget.value)} /></label>}
		{info.password && <label class="f"><span>{t('Password')}</span><input type="password" required value={pw} onInput={(e) => setPw(e.currentTarget.value)} /></label>}
		{info.taped > 0 && <p class="warn" role="note"><span><b>{info.taped === 1 ? t('Every meeting in this room is recorded.') : t('This meeting is being recorded right now.')}</b> {t('Whoever takes part can be seen and heard in it. Afterwards the film is in the chat of this room.')}</span></p>}
		{err && <p class="warn" role="alert">{err}</p>}
		<button class="rtv-btn go xl" disabled={busy}>{info.lobby ? t('Knock') : info.cast ? t('Take a seat') : t('Come in')}</button></form></div>
}

/** The conversations and how many of them wait to be read. */
function useChats(shown: boolean) {
	const [list, set] = useState<Talk[] | null>(start.chats?.chats ?? null), [asks, setAsks] = useState(start.chats?.asks ?? 0), mark = useRef(''), at = useRef(start.chats ? Date.now() : 0), late = useRef(0)
	const load = () => { if (!start.uid) return; at.current = Date.now(); api<{ chats?: Talk[], unread: number, asks: number, mark: string }>('GET', '/chats?have=' + mark.current).then((r) => { badge(r.unread); if (r.chats) { mark.current = r.mark; set(r.chats); setAsks(r.asks) } }).catch(() => {}) }
	const soon = () => { clearTimeout(late.current); late.current = window.setTimeout(load, 150) }
	useEffect(() => { if (Date.now() - at.current > 3000) load(); else badge(start.chats?.unread ?? 0); const i = setInterval(() => { if (Date.now() - at.current > (document.hidden ? 60000 : shown ? (pushed() ? 10000 : 5000) : 30000)) load() }, 1000), v = () => { if (!document.hidden) soon() }, read = (e: Event) => { if (!shown) return soon(); mark.current = ''; set((l) => { if (!l) return l; const x = l.map((c) => (c.token === (e as CustomEvent).detail && c.unread ? { ...c, unread: 0 } : c)); badge(x.filter((c) => c.unread > 0 && c.notify !== 'none').length); return x }) }; document.addEventListener('visibilitychange', v); addEventListener('rtv-chats', soon); addEventListener('rtv-read', read); return () => { removeEventListener('rtv-read', read); clearInterval(i); document.removeEventListener('visibilitychange', v); removeEventListener('rtv-chats', soon) } }, [shown])
	return { list, soon, asks }
}
const place = () => ({ chat: /\/apps\/roundtable\/chat(\/|$)/.test(location.pathname), token: location.pathname.match(/\/apps\/roundtable\/(?:r|chat)\/(\w+)/)?.[1] ?? '' })

function App() {
	const [token, setToken] = useState(start.token), [chat, setChat] = useState(!!start.chat && !!start.uid), [meetFor, setMeetFor] = useState('')
	const { list: chats, soon: chatsSoon, asks } = useChats(chat), waiting = (chats ?? []).filter((c) => c.unread > 0 && c.notify !== 'none').length
	const [conn, setConn] = useState<RoomConn | null>(null)
	const [callConn, setCallConn] = useState<RoomConn | null>(null)
	const [call, setCall] = useState<Call | null>(null)
	const [pre, setPre] = useState(false), [gate, setGate] = useState(false), [mini, setMini] = useState(false)
	const [plan, setPlan] = useState<{ people?: Person[] } | null>(null)
	const [fail, setFail] = useState('')
	const [, draw] = useState(0)
	const here = !!conn?.state
	useEffect(() => { if (!start.uid) return; const f = () => lastOpen(start.uid!, chat && !fail ? token : ''); f(); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [token, chat, fail])
	// Beside the chat the call can wait until the browser has nothing better to do.
	const [calm, setCalm] = useState(false)
	useEffect(() => { if (!here || !chat) return; const i = setTimeout(() => { setCalm(true); fetchRooms().catch(() => {}) }, 4000); return () => clearTimeout(i) }, [here, chat])
	const again = useRef(0), [tries, setTries] = useState(0)
	useEffect(() => { if (pre || (here && (!chat || calm))) fetchKit().then(() => draw((x) => x + 1), () => { if (pre) { setPre(false); toast(stale()) } else if (here) again.current = window.setTimeout(() => setTries((x) => x + 1), 8000) }); return () => clearTimeout(again.current) }, [here, pre, chat, calm, tries])
	const wantCall = useRef(location.hash === '#call')
	const { home, load } = start.uid ? useHome(!token && !chat, chat) : { home: null, load: () => {} }
	const callRef = useRef<{ call: Call | null, conn: RoomConn | null }>({ call: null, conn: null })
	callRef.current = { call, conn: callConn }
	useEffect(() => { const h = (e: Event) => toast(t('“{name}” was not sent. Open the conversation to try again.', { name: (e as CustomEvent).detail })); addEventListener('rtv-unsent', h); return () => removeEventListener('rtv-unsent', h) }, [])
	/** The livestream this window has already been in; it does not pull anybody back in. */
	const [seen, setSeen] = useState(0)
	const shown = useRef<RoomConn | null>(null); shown.current = conn

	useLayoutEffect(() => {
		setFail(''); setGate(false); setPre(false)
		if (!token) { setConn(null); return }
		if (callRef.current.conn?.token === token) { const c = callRef.current.conn; setConn(c); setMini(false); return () => { if (callRef.current.conn !== c) c.close() } }
		const c = new RoomConn(token)
		const un = c.subscribe(() => draw((x) => x + 1))
		setConn(c)
		if (start.uid) { c.recall(); if (c.state) draw((x) => x + 1) }
		let on = true // an answer for a room that is not shown any more must not touch the one that is
		let timer = 0, busy = false
		const enter = () => {
			clearTimeout(timer)
			if (!on || busy || c.sid) return
			busy = true
			c.enter().then((ok) => { if (!ok) { keep(token, null); c.state = null; c.stale = false } if (!on) return; c.error = ''; setFail(''); if (!ok) setGate(true); else if (wantCall.current) { wantCall.current = false; setPre(true) } }).catch((e) => {
				// Only the line is down: what was there stays on the screen, and it is tried again until it works.
				const line = !(e instanceof ApiError) || e.key === 'offline' || e.status >= 500 || e.status === 429, out = !line && (e as ApiError).key === 'signed_out'
				if (!line && !out) { keep(token, null); c.state = null }
				if (!on) return
				c.error = line ? 'offline' : out ? 'signed_out' : c.error
				if (line) timer = window.setTimeout(enter, 5000)
				else if (!out) lastOpen(start.uid!, '')
				if (!c.state) setFail(explain(line ? new ApiError('offline', 0) : e)); else draw((x) => x + 1)
			}).finally(() => { busy = false })
		}
		const back = () => { if (!document.hidden && c.error === 'offline') enter() }
		if (start.uid) { enter(); addEventListener('online', back); document.addEventListener('visibilitychange', back) } else setGate(true)
		return () => { on = false; clearTimeout(timer); removeEventListener('online', back); document.removeEventListener('visibilitychange', back); if (callRef.current.conn !== c) { un(); c.close() } }
	}, [token])

	useEffect(() => {
		const pop = () => { way.home = false; const p = place(); if (callRef.current.conn && callRef.current.conn.token !== p.token) setMini(true); setToken(p.token); setChat(p.chat && !!start.uid) }
		addEventListener('popstate', pop)
		const h = location.hash.match(/^#with=(.+)$/)
		if (h) api<Person[]>('GET', '/people?q=' + h[1]).then((l) => setPlan({ people: l.filter((p) => p.id === decodeURIComponent(h[1])) })).catch(() => setPlan({}))
		if (location.hash === '#new') setPlan({})
		return () => removeEventListener('popstate', pop)
	}, [])

	const open = (tk: string, join = false, inChat = false, id = '') => { wantCall.current = join; if (inChat && chat && !tk && !id && history.state?.depth) { if (!way.home) { way.home = true; history.go(-history.state.depth) } return } if (tk !== token || inChat !== chat || id) {
		const from = history.state, on = !!from?.over, to = url(inChat ? (tk ? `/chat/${tk}` : '/chat') : tk ? `/r/${tk}` : '/') + (id ? '#m' + id : '')
		// From the list it is one step; from one conversation to the next one more. What lay on top of the page is left out.
		history[(inChat && chat && !tk) || on ? 'replaceState' : 'pushState'](inChat && chat && tk ? (!token ? { depth: 1 } : on ? { depth: from.depth } : deeper()) : null, '', to); setChat(inChat); setToken(tk); if (id && tk === token) dispatchEvent(new Event('hashchange')); if (join && tk === token) setPre(true) } else if (join) setPre(true); if (callConn && tk !== callConn.token) setMini(true) }
	const openNow = useRef(open); openNow.current = open
	const [guide, setGuide] = useState<string | null>(null)
	useEffect(() => { const h = (e: any) => setGuide(e.detail ?? ''); addEventListener('rtv-guide', h); return () => removeEventListener('rtv-guide', h) }, [])
	useEffect(() => {
		if (!start.uid) return
		const go = (e: any) => openNow.current(e.detail.token, e.detail.call, e.detail.chat), plan = (e: any) => { setMeetFor(e.detail); setPlan({ people: shown.current?.state?.members.filter((m) => m.id !== start.uid).map((m) => ({ id: m.id, name: m.name })) }) }
		const link = (e: any) => { const u = new URL(e.detail, location.href), m = u.pathname.match(/\/apps\/roundtable\/(r|chat)\/(\w+)/); if (m) openNow.current(m[2], u.hash === '#call', m[1] === 'chat', u.hash.match(/^#m(\d+(?:\.\d+)?)$/)?.[1] ?? '') }
		addEventListener('rtv-open', go); addEventListener('rtv-plan', plan); addEventListener('rtv-goto', link)
		listen((room, inside, from) => { if (!inside) dispatchEvent(new Event('rtv-chats')); for (const c of new Set([shown.current, callRef.current.conn])) if (c?.token === room) inside ? c.nudge(from) : c.soon() })
		return () => { removeEventListener('rtv-open', go); removeEventListener('rtv-plan', plan); removeEventListener('rtv-goto', link) }
	}, [])
	/** The window is gone at once. The recording and the last words are finished behind it. */
	const leave = (over = false) => {
		const c = callConn, k = call
		if (!k) return
		k.farewell(over)
		const recorded = !!k.recorder, rest = k.stop()
		setCall(null); setCallConn(null); setMini(false)
		if (over && c) attempt(() => c.api('POST', '/call/end')).then(() => c.soon())
		if (recorded) { toast(t('Saving the recording to your files …')); rest.then(() => toast(k.problem === 'rec' ? t('The recording could not be saved.') : t('The recording is in the chat.'))) }
		rest.then(() => { if (c && c !== callRef.current.conn && c !== shown.current) c.close() })
		setTimeout(load, 700)
	}
	const thrown = !!callConn?.shut || (!!callConn?.over && callConn.error === 'not_found')
	useEffect(() => { if (thrown) leave() }, [thrown])
	/** Whoever closes the door while it is still opening does not want to go in any more. */
	const joinTurn = useRef(0), shutDoor = () => { joinTurn.current++; setPre(false) }
	const join = async (tr: { mic: MediaStreamTrack | null, cam: MediaStreamTrack | null }) => {
		if (call) leave()
		const turn = ++joinTurn.current
		const [kit] = await Promise.all([fetchKit(), conn!.entered])
		if (turn !== joinTurn.current || shown.current !== conn || !conn!.sid) { tr.mic?.stop(); tr.cam?.stop(); if (turn === joinTurn.current && shown.current === conn) { setPre(false); toast(explain(new ApiError('offline', 0))) } return } // somewhere else by now, or without a line
		const c = new kit.Call(conn!)
		c.onOver = () => leaveNow.current()
		setPre(false); setCall(c); setCallConn(conn); setMini(false)
		if (!await attempt(() => c.start(tr)) && callRef.current.call === c) { await c.stop(); setCall(null); setCallConn(null) }
	}
	const leaveNow = useRef(() => {}); leaveNow.current = () => leave()
	// Somebody ended the call for all.
	const running = useRef(0)
	useEffect(() => {
		const id = callConn?.state?.call?.id ?? 0
		if (call && running.current && id !== running.current) { running.current = 0; leave() } else running.current = call ? id || running.current : 0
	})
	const s = conn?.state, right = conn?.token === token ? conn : null // never the room before, not even for a blink
	const watch = () => { setSeen(s?.call?.id ?? 0); join({ mic: null, cam: null }) }
	useEffect(() => { if (call?.seat && !callConn?.seat) setPre(false) }, [callConn?.seat])
	// Two people have no table of their own; their place is the chat.
	useEffect(() => { if (s?.room.kind === 'direct' && !chat && start.uid) { setChat(true); history.replaceState(history.state, '', url(`/chat/${s.room.token}`) + location.hash) } }, [s?.room.kind, chat])
	const newest = s?.messages[s.messages.length - 1]?.id
	useEffect(() => { if (chat && newest) chatsSoon() }, [newest, chat])
	const title = useMemo(() => document.title, [])
	useEffect(() => { document.title = (waiting ? `(${waiting}) ` : '') + (s && token ? `${s.room.name} – Round Table` : chat ? `${t('Chat')} – Round Table` : title) }, [s?.room.name, token, waiting, chat])

	const { Foyer, Invited, Watch, Prejoin, Stage } = kit ?? {} as Kit, wait = <main class="rtv-home"><div class="rtv-wait" aria-label={t('Loading')} /></main>
	return <div class={'rtv' + (start.uid ? '' : ' guest') + (token ? ' in-room' : '') + (chat ? ' in-chat' : '') + (call && !mini && callConn?.state ? ' under' : '')}>
		{chat && !(gate && !conn?.sid) && !(conn && !conn.admitted) ? <ChatView key="chat" chats={chats} asks={asks} token={token} conn={right} s={right?.state ?? null} fail={fail || (right?.over && right.error === 'not_found' ? t('This room does not exist or is closed to you.') : '')} open={(tk: string, id?: string | number) => open(tk, false, true, id ? String(id) : '')} tables={() => open('')} join={() => setPre(true)} inCall={!!call && callConn === conn} reload={chatsSoon} />
		: !token ? <Part key="home" of="HomeView" home={home} open={open} plan={() => setPlan({})} reload={load} chat={() => open('', false, true)} unread={waiting} />
			: fail || (right?.over && right.error === 'not_found') ? <main class="rtv-gate"><p>{fail || t('This room does not exist or is closed to you.')}</p>{start.uid && <button class="rtv-btn" onClick={() => open('')}>{t('Back to today')}</button>}</main>
				: conn?.shut ? <main class="rtv-gate"><h2>{t('You are no longer in this room.')}</h2><button class="rtv-btn go" onClick={() => location.reload()}>{t('Come in again')}</button></main>
					: gate && !conn?.sid ? <Gate token={token} onIn={async (n, p, i) => { await conn!.open(n, p, i); if (location.hash === '#call') setPre(true) }} />
					: conn && !conn.admitted ? <main class="rtv-gate"><div class="rtv-wait" /><h2>{t('Someone will let you in')}</h2><p>{conn.error === 'join_first' ? t('You were not let in.') : t('You are outside the door. Keep this page open.')}</p></main>
						: conn && s && s.cast?.seat && !conn.member ? (call && callConn === conn && !mini ? <main class="rtv-home" /> : kit ? <Foyer conn={conn} s={s} enter={watch} seen={seen} /> : wait) : conn && s ? <Part of="RoomView" key={token} conn={conn} s={s} chat={start.uid && conn.member ? () => open(token, false, true) : undefined} inCall={!!call && callConn === conn} join={() => setPre(true)} back={start.uid ? () => open('') : undefined} rooms={start.uid ? (close: () => void) => <Rooms rooms={home?.rooms ?? []} active={token} open={open} plan={() => setPlan({})} close={close} /> : undefined} gone={() => { if (conn) conn.forget = true; conn.close(); open(''); load() }} />
							: wait}
		{(callConn ?? conn)?.error === 'signed_out' && createPortal(<p class="rtv-off out" role="alert">{t('You were signed out. What you have not sent yet stays here.')}<button type="button" class="rtv-btn s" onClick={() => location.reload()}>{t('Load again')}</button></p>, layer)}
		{guide !== null && createPortal(<Later get={() => import('./guide').then((m) => m.Guide)} at={guide} close={() => setGuide(null)} />, layer)}
		{conn?.error === 'offline' && <p class="rtv-off" role="status">{explain(new ApiError('offline', 0))}</p>}
		{plan && createPortal(<Part of="Composer" people={plan.people} onClose={() => { setPlan(null); setMeetFor('') }} onDone={(tk: string) => { setPlan(null); load(); if (meetFor) { const c = meetFor; setMeetFor(''); attempt(() => api('POST', `/r/${c}/meet`, { to: tk })).then(() => shown.current?.soon()) } else open(tk) }} />, layer)}
		{createPortal(<>
			{pre && !kit && <div class="rtv-pre"><div class="rtv-wait" aria-label={t('Loading')} /></div>}
			{kit && pre && conn && s?.cast?.seat && conn.member && <div class="rtv-pre foy"><Foyer conn={conn} s={s} enter={watch} seen={seen} close={shutDoor} /></div>}
			{kit && conn && s?.cast?.seat && s.cast.invited && callConn !== conn && <div class="rtv-pre ask"><Invited conn={conn} go={() => setPre(true)} /></div>}
			{kit && pre && conn && s && !s.cast?.seat && <Prejoin conn={conn} s={s} onJoin={join} onClose={shutDoor} />}
			{kit && call && callConn?.state && (callConn.state.cast?.seat ? <Watch call={call} conn={callConn} s={callConn.state} mini={mini} expand={() => { if (mini && token !== callConn.token) open(callConn.token); setMini(!mini) }} leave={() => leave()} /> : <Stage call={call} conn={callConn} s={callConn.state} mini={mini} expand={() => { if (mini && token !== callConn.token) open(callConn.token); setMini(!mini) }} leave={leave} />)}
			<Toasts />
		</>, layer)}
	</div>
}

export { speak } from './nc'
/** Draws the app. Not while this file is read: its texts may still be on their way. */
export function begin(r: Rooms_ | null = null) {
	rooms = r
	const el = document.getElementById('roundtable')
	if (el && boot().herald) { document.body.append(layer); render(<Later get={() => import('./scroll').then((m) => m.Scroll)} />, el); return }
	if (el) { document.body.append(layer); render(<App />, el) }
}
