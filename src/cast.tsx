import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { Air, loadWorld } from './air'
import { useBoard } from './board'
import { Lamp, Told } from './tape'
import { ChairSpeaks, useChair } from './chair'
import { still } from './gl'
import { asker, canTranslate, languages, mine as tongue, prepare, useReading } from './lang'
import { columns } from './logic'
import { loudness, setLoudness, type Call } from './media/call'
import { clock, n, t, when } from './nc'
import type { RoomConn } from './room'
import { B, Media, REACT, Tile, tail } from './stage'
import type { Ask, Cast, Session, State } from './types'
import { Avatar, Icon, Switch, attempt, focus, toast, useNow, Later } from './ui'
import { PollView, usePoll } from './votes'

/** What the audience sends up: it rises along the side of the picture, however many there are. */
export function Cheers({ call }: { call: Call }) {
	const on = new Set(call.conn.sessions.map((s) => s.sid))
	return <div class="rtv-cheers" aria-hidden="true">{call.flyers.filter((f) => !on.has(f.sid)).map((f) => <i key={f.id} style={{ '--x': (f.id * 53) % 100, '--s': 0.8 + (f.id * 7 % 5) / 6, '--d': `${2.4 + (f.id * 3 % 5) / 6}s` } as any}>{f.emoji}</i>)}</div>
}

export const OnAir = ({ cast, now, rest }: { cast: Cast, now: number, rest?: string }) => <span class={'rtv-onair' + (cast.live ? ' on' : '')}><i />{cast.live ? <><b role="status">{t('LIVE')}</b><time>{clock(Math.max(0, now - cast.since))}</time></> : <b role="status">{rest ?? t('Backstage')}</b>}<em title={n('%n person is watching', '%n people are watching', cast.watching)}><Icon name="people" /><span key={cast.watching}>{cast.watching}</span></em></span>

/** The question everybody is looking at. */
export function OnScreen({ cast, conn, all }: { cast: Cast, conn: RoomConn, all?: boolean }) {
	const q = cast.asks.find((a) => a.state === 'live')
	if (!q) return null
	return <section class="rtv-onscreen" key={q.id} role="status"><span class="mark"><Icon name="question" /></span><div><small>{q.mine ? t('Your question') : q.anon ? t('A question from the audience') : t('{name} asks', { name: q.name })}{q.up > 0 && <> · {n('%n more wants to know', '%n more want to know', q.up)}</>}</small><p dir="auto">{q.body}</p></div>
		{all && conn.moderator && <button class="rtv-btn s" onClick={() => attempt(() => conn.act('PUT', `/asks/${q.id}`, { state: 'done' }))}><Icon name="check" />{t('Answered')}</button>}</section>
}

const nameOf = (a: Ask) => (a.mine ? (a.anon ? t('You, without your name') : t('You')) : a.anon ? t('Without a name') : a.name)
const order = (l: Ask[]) => [...l].sort((a, b) => +(b.state === 'live') - +(a.state === 'live') || +(a.state === 'done') - +(b.state === 'done') || b.up - a.up || a.at - b.at)

function AskRow({ a, conn, children }: { a: Ask, conn: RoomConn, children?: any }) {
	const waits = a.state === 'wait' || a.state === 'no', over = a.state === 'done' || waits
	return <li class={a.state} data-ask={a.id}>
		{waits ? <span class="up still"><Icon name={a.state === 'no' ? 'x' : 'clock'} /></span>
			: <button class="up" aria-pressed={a.voted} disabled={a.mine || over} aria-label={`${t('I want to know that too')} (${a.up})`} title={a.mine ? t('The others can vote for your question') : t('I want to know that too')} onClick={() => attempt(() => conn.act('POST', `/asks/${a.id}/vote`))}><Icon name={a.state === 'done' ? 'check' : 'up'} /><b key={a.up}>{a.up}</b></button>}
		<div><p dir="auto">{a.body}</p><small>{!a.anon && <Avatar id={a.actor.startsWith('guest:') ? '' : a.actor} name={a.name} size={18} />}<span>{nameOf(a)}{a.state === 'live' ? ` · ${t('Being answered now')}` : a.state === 'done' ? ` · ${t('Answered')}` : a.state === 'wait' ? ` · ${t('Waiting for the hosts')}` : a.state === 'no' ? ` · ${t('Not taken this time')}` : ''}</span></small>{children && <div class="acts">{children}</div>}</div></li>
}

/** For whoever watches: ask, and carry the questions of the others up. */
export function AskPanel({ conn, cast }: { conn: RoomConn, cast: Cast }) {
	const [text, setText] = useState(''), [quiet, setQuiet] = useState(false), [busy, setBusy] = useState(false)
	const send = async () => {
		if (!text.trim() || busy) return
		setBusy(true)
		if (await attempt(() => conn.act('POST', '/asks', { body: text, anon: quiet }))) { setText(''); toast(t('Sent. The hosts read it first, then everybody sees it.')) }
		setBusy(false)
	}
	const mine = cast.asks.filter((a) => a.mine && (a.state === 'wait' || a.state === 'no')), rest = order(cast.asks.filter((a) => a.state !== 'wait' && a.state !== 'no'))
	return <div class="rtv-qs rtv-asks">
		<form onSubmit={(e) => { e.preventDefault(); send() }}>
			<textarea rows={3} ref={focus} value={text} maxLength={400} placeholder={t('What would you like to know?')} aria-label={t('Your question')} onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send() } }} />
			<div class="foot"><Switch on={quiet} set={setQuiet} label={t('Without my name')} /><button class="rtv-btn s go" disabled={!text.trim() || busy}>{t('Ask')}</button></div>
			<small>{quiet ? t('Nobody sees your name, not even the hosts.') : t('The hosts read it first, then everybody sees it.')}</small>
		</form>
		{mine.length > 0 && <ul>{mine.map((a) => <AskRow key={a.id} a={a} conn={conn} />)}</ul>}
		{rest.length > 0 ? <ul>{rest.map((a) => <AskRow key={a.id} a={a} conn={conn} />)}</ul> : !mine.length && <p class="none">{t('No questions yet. Ask the first one.')}</p>}
	</div>
}

/** Stands outside the panel: made anew every second, it would lose the click that is just happening. */
const Go = ({ conn, a, to, icon, label, cls = '' }: { conn: RoomConn, a: Ask, to: Ask['state'], icon: string, label: string, cls?: string }) => <button class={cls} onClick={() => attempt(() => conn.act('PUT', `/asks/${a.id}`, { state: to }))}><Icon name={icon} />{label}</button>

/** For those on stage: what the audience asks and who sits there. Only moderators decide. */
export function CastPanel({ conn, cast, call }: { conn: RoomConn, cast: Cast, call: Call }) {
	const [tab, setTab] = useState<'asks' | 'house'>('asks'), mod = conn.moderator, seats = cast.seats ?? []
	const waiting = cast.asks.filter((a) => a.state === 'wait').sort((a, b) => a.at - b.at), open = order(cast.asks.filter((a) => a.state === 'open' || a.state === 'live')), past = cast.asks.filter((a) => a.state === 'done' || (mod && a.state === 'no')), hands = seats.filter((s) => s.hand).length
	const stage = conn.sessions.filter((s) => s.inCall)
	return <div class="rtv-qs rtv-asks">
		<div class="rtv-seg dark" role="tablist"><button role="tab" aria-selected={tab === 'asks'} aria-checked={tab === 'asks'} onClick={() => setTab('asks')}>{t('Questions')}{waiting.length > 0 && mod && <i class="dot">{waiting.length}</i>}</button><button role="tab" aria-selected={tab === 'house'} aria-checked={tab === 'house'} onClick={() => setTab('house')}>{t('Audience')}{hands > 0 && <i class="dot">{hands}</i>}</button></div>
		{tab === 'asks' ? <>
			{mod && waiting.length > 0 && <><h3>{t('New: only you see these')}</h3><ul class="new">{waiting.map((a) => <AskRow key={a.id} a={a} conn={conn}><Go conn={conn} a={a} to="open" icon="check" label={t('Allow')} cls="yes" /><Go conn={conn} a={a} to="live" icon="screen" label={t('Straight onto the screen')} /><Go conn={conn} a={a} to="no" icon="x" label={t('Decline')} /></AskRow>)}</ul></>}
			{open.length > 0 && <><h3>{t('Everybody sees these')}</h3><ul>{open.map((a) => <AskRow key={a.id} a={a} conn={conn}>{mod && (a.state === 'live' ? <><Go conn={conn} a={a} to="done" icon="check" label={t('Answered')} cls="yes" /><Go conn={conn} a={a} to="open" icon="back" label={t('Off the screen')} /></> : <><Go conn={conn} a={a} to="live" icon="screen" label={t('Onto the screen')} cls="yes" /><Go conn={conn} a={a} to="done" icon="check" label={t('Answered')} /><Go conn={conn} a={a} to="no" icon="x" label={t('Take away')} /></>)}</AskRow>)}</ul></>}
			{!waiting.length && !open.length && <p class="none">{mod ? t('Questions from the audience arrive here first. You decide which ones everybody sees.') : t('No questions yet.')}</p>}
			{past.length > 0 && <details><summary>{n('%n done', '%n done', past.length)}</summary><ul>{past.map((a) => <AskRow key={a.id} a={a} conn={conn}>{mod && <Go conn={conn} a={a} to="open" icon="back" label={t('Show it again')} />}</AskRow>)}</ul></details>}
		</> : <>
			<h3>{t('On stage')}</h3><ul class="folk">{stage.map((s) => { const runs = conn.state?.members.some((m) => m.id === s.actor && m.role !== 'member'); return <li key={s.sid}><Avatar id={s.actor.startsWith('guest:') ? '' : s.actor} name={s.name} size={34} /><b>{s.name}</b>{mod && !runs && s.sid !== conn.sid && <button class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', '/cast/stage', { sid: s.sid, on: false }))}>{t('Back to the audience')}</button>}</li> })}</ul>
			<h3>{n('%n person in the audience', '%n people in the audience', cast.watching)}</h3>
			{call.transport?.kind === 'direct' && cast.watching > 8 && <p class="hint">{t('Without a media server every viewer costs your line extra. For large audiences set up the high-performance backend of Talk.')}</p>}
			{seats.length ? <ul class="folk">{seats.map((s) => <li key={s.sid} class={s.hand ? 'hand' : ''}><Avatar id={s.actor.startsWith('guest:') ? '' : s.actor} name={s.name} size={34} /><b>{s.name}{s.hand > 0 && <small><Icon name="hand" />{t('would like to speak')}</small>}</b>{mod && (s.asked ? <button class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', '/cast/stage', { sid: s.sid, on: false }))}>{t('Invited · take back')}</button> : <button class="rtv-btn s go" onClick={() => attempt(() => conn.act('POST', '/cast/stage', { sid: s.sid, on: true }))}>{t('Bring on stage')}</button>)}</li>)}</ul> : <p class="none">{t('Nobody is watching yet. Share the link of this room.')}</p>}
		</>}
	</div>
}

/** Before the curtain goes up: everybody on stage counts down together. */
export function Curtain({ call, conn, cast }: { call: Call, conn: RoomConn, cast: Cast }) {
	const [count, setCount] = useState(0), [flash, setFlash] = useState(false), was = useRef(cast.live), busy = useRef(false)
	useEffect(() => call.on('ga', (from) => { if (call.leads(from)) setCount(3) }), [call])
	useEffect(() => { if (!count) return; const i = setTimeout(() => setCount(count - 1), 1000); return () => clearTimeout(i) }, [count])
	useEffect(() => { if (cast.live && !was.current) { setCount(0); setFlash(true); const i = setTimeout(() => setFlash(false), 2600); was.current = true; return () => clearTimeout(i) } was.current = cast.live }, [cast.live])
	const go = async () => {
		if (busy.current) return
		busy.current = true; call.transport?.send({ k: 'ga' }); setCount(3)
		await new Promise((ok) => setTimeout(ok, 2900))
		await attempt(() => conn.act('POST', '/cast/live')); busy.current = false
	}
	if (count) return <div class="rtv-count" role="status"><span key={count}>{count}</span><p>{t('Get ready')}</p></div>
	if (flash) return <div class="rtv-count air" role="status"><b><i />{t('You are live')}</b></div>
	if (cast.live) return null
	return <section class="rtv-backstage"><div><b>{t('You are backstage')}</b><small>{cast.watching ? n('%n person is waiting. Nobody sees or hears you yet.', '%n people are waiting. Nobody sees or hears you yet.', cast.watching) : t('Nobody sees or hears you yet. Try out sound and picture.')}</small></div>
		<button class="rtv-btn s" onClick={async () => { try { await navigator.clipboard.writeText(conn.state!.room.link); toast(t('Link for the audience copied')) } catch { toast(conn.state!.room.link) } }}><Icon name="link" />{t('Link for the audience')}</button>
		{conn.moderator ? <button class="rtv-btn golive" onClick={go}><i />{t('Go live')}</button> : <small>{t('A moderator starts the stream.')}</small>}</section>
}

/** Somebody from the audience is asked up. Nothing is switched on before they say yes. */
export function Invited({ call, conn, go }: { call?: Call, conn: RoomConn, go?: () => void }) {
	const [cam, setCam] = useState(true), [busy, setBusy] = useState(false), no = () => { attempt(() => conn.act('POST', '/cast/stage', { sid: conn.sid, on: false })) }
	return <section class="rtv-invited" role="dialog" aria-label={t('You are invited on stage')} onKeyDown={(e) => { if (e.key === 'Escape' && !busy) { e.stopPropagation(); no() } }}><span class="lamp" /><h2>{t('You are invited on stage')}</h2><p>{t('Everybody will hear you, and see you if you like. You can go back at any time.')}</p>
		{call && <Switch on={cam} set={setCam} label={t('With my camera')} />}
		<div><button class="rtv-btn" onClick={no}>{t('No, thank you')}</button><button class="rtv-btn go" ref={focus} aria-busy={busy} disabled={busy} onClick={async () => { setBusy(true); await attempt(async () => { if (call) await call.stepUp(cam); else { await conn.act('POST', '/cast/stage', { sid: conn.sid, on: true }); go?.() } }); setBusy(false) }}>{t('Go on stage')}</button></div></section>
}

/** The seat in the audience: the stage as large as possible, and only what a viewer can do. */
export function Watch({ call, conn, s, mini, expand, leave }: { call: Call, conn: RoomConn, s: State, mini: boolean, expand: () => void, leave: () => void }) {
	useNow(1000)
	const now = conn.now(), cast = s.cast!, all = conn.sessions.filter((x) => x.inCall && x.admitted)
	const [panel, setPanel] = useState(false), [caps, setCaps] = useState(false), [loud, setLoud] = useState(loudness()), [box, setBox] = useState({ w: 1200, h: 700 }), room = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null)
	const board = useBoard(call, 0), poll = usePoll(call, 0), chair = useChair(call)
	useEffect(() => () => setLoudness(1), []) // the next meeting has no slider for it
	useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(room.current!); return () => o.disconnect() }, [])
	const screens = all.filter((x) => x.screen && (call.transport?.remotes.get(x.sid)?.screen.getTracks().length ?? 0) > 0)
	const mode = mini ? 'mini' : screens.length || board.open ? 'share' : 'grid'
	const ratio = box.w < 600 && all.length > 1 ? 4 / 5 : 16 / 9, cols = columns(all.length || 1, box.w, box.h, ratio), rows = Math.ceil((all.length || 1) / cols)
	const tw = Math.floor(Math.min((box.w - (cols - 1) * 12) / cols, ((box.h - (rows - 1) * 12) / rows) * ratio))
	const said = call.captions.filter((c) => now - c.at < (c.end ? 5 + c.body.length / 14 : 9)).slice(-2).map((c) => ({ ...c, key: c.sid + c.n, name: all.find((x) => x.sid === c.sid)?.name ?? '' }))
	const reading = useReading(said, caps ? tongue.read : '', asker(conn, s.speech), s.speech.ai)
	const lamps = () => [...(stage.current?.querySelectorAll<HTMLElement>('.rtv-tile[data-voice]') ?? [])]
	const main = all.find((x) => x.sid === call.speaking) ?? all[0], open = cast.asks.filter((a) => a.state === 'open' || a.state === 'live').length
	return <div class={`rtv-stage watch ${mode}${panel && !mini ? ' with-panel' : ''}`} ref={stage}>
		{!mini && <Air world={loadWorld()} mood={{ phase: 0.35, late: 0, ring: -1 }} lamps={lamps} table={() => null} />}
		{!mini && <header><div class="ti"><b>{s.room.name}</b><small>{all.map((x) => x.name).join(', ')}</small></div><OnAir cast={cast} now={now} /><Lamp s={s} all={all} /></header>}
		<div class="room" ref={room} onClick={mini ? expand : undefined}>
			{!board.open && screens.slice(0, 1).map((x) => <div class="rtv-tile screen" data-tile="screen" data-name={x.name} key={'s' + x.sid}><Media stream={call.transport?.remotes.get(x.sid)?.screen ?? null} muted /><span class="nm">{t('Screen of {name}', { name: x.name })}</span></div>)}
			{board.open && !mini && <div class="sheet only"><Later get={() => import('./boardview').then((b) => b.Board)} x={board} conn={conn} all={all} call={call} /></div>}
			<div class="tiles" style={mode === 'grid' ? { '--tw': `${tw}px`, '--ar': ratio, maxWidth: `${cols * tw + (cols - 1) * 12 + 1}px` } as any : undefined}>{all.map((x: Session) => <div key={x.sid} class="slot" style={mode === 'mini' && x !== main ? { display: 'none' } : undefined}><Tile s={x} call={call} me={false} /></div>)}</div>
			{!all.length && <p class="empty">{t('The people on stage will be right back.')}</p>}
		</div>
		{!mini && <>
			<Cheers call={call} />
			{call.problem === 'link' && <div class="over"><p class="bad" role="alert">{t('The connection failed. Leave and come in again.')}</p></div>}
			<ChairSpeaks x={chair} call={call} conn={conn} s={s} member={false} />
			{cast.invited ? <Invited call={call} conn={conn} /> : <OnScreen cast={cast} conn={conn} />}
			{poll.p && <PollView x={poll} conn={conn} all={all} />}
			{caps && <section class="rtv-caps" aria-label={t('Captions')}><div class="lines" aria-live="polite">{said.map((l) => { const x = reading(l); return <p key={l.key} class={l.end ? '' : 'now'}><Avatar id={all.find((p) => p.sid === l.sid)?.actor ?? ''} name={l.name} size={34} /><b>{l.name}</b><span dir="auto">{tail(x || l.body)}</span>{x && <small dir="auto">{tail(l.body)}</small>}</p> })}{!said.length && <p class="ear">{t('What is said appears here.')}</p>}</div>
				{canTranslate(s.speech) && <div class="how"><label><span>{t('I read')}</span><select value={tongue.read} onChange={(e) => { const v = e.currentTarget.value; tongue.read = v; for (const f of new Set(call.captions.map((c) => c.lang))) if (v && f && f !== v) prepare(f, v).catch(() => {}); conn.emit() }}><option value="">{t('As it was said')}</option>{languages().map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select></label></div>}</section>}
			<footer>
				<div class="grp cheer" role="group" aria-label={t('React')}>{REACT.map((e) => <button key={e} aria-label={t('React with {emoji}', { emoji: e })} onClick={() => call.react(e)}>{e}</button>)}</div>
				<button class={'rtv-btn ask' + (panel ? ' on' : '')} aria-expanded={panel} onClick={() => setPanel(!panel)}><Icon name="question" /><span>{t('Ask a question')}</span>{open > 0 && <i>{open}</i>}</button>
				<div class="grp"><B icon="hand" on={!!conn.live.hand} label={conn.live.hand ? t('Lower my hand') : t('I would like to speak')} click={() => { call.hand(!conn.live.hand); if (conn.live.hand) toast(t('The hosts see that you would like to speak.')) }} />
					<label class="vol" title={t('Volume')}><Icon name="ear" /><input type="range" min="0" max="1" step="0.05" value={loud} aria-label={t('Volume')} onInput={(e) => { const v = +e.currentTarget.value; setLoud(v); setLoudness(v) }} /></label>
					{(!!s.call?.transcript || call.captions.length > 0) && <B icon="quote" on={caps} label={caps ? t('Hide the captions') : t('Show the captions')} click={() => setCaps(!caps)} />}
					<B cls="big-only" icon="focus" label={t('Full screen')} click={() => { document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen().catch(() => {}) }} /></div>
				<button class="rtv-round-b hang" aria-label={t('Leave')} title={t('Leave')} onClick={() => leave()}><Icon name="leave" /></button>
			</footer>
			{panel && <aside class="rtv-panel"><header><h2>{t('Questions')}</h2><button class="rtv-ib" aria-label={t('Close')} onClick={() => setPanel(false)}><Icon name="x" /></button></header><AskPanel conn={conn} cast={cast} /></aside>}
		</>}
		{mini && <div class="minibar"><button class="rtv-round-b" aria-label={t('Back to the stream')} onClick={expand}><Icon name="focus" /></button><button class="rtv-round-b hang" aria-label={t('Leave')} onClick={() => leave()}><Icon name="leave" /></button></div>}
	</div>
}

/** The doors are open, the curtain is still down. Whoever sits here is taken in when it begins. */
export function Foyer({ conn, s, enter, seen, close }: { conn: RoomConn, s: State, enter: () => void, seen: number, close?: () => void }) {
	useNow(1000)
	const cast = s.cast!, now = conn.now(), left = s.room.startsAt - now, [asks, setAsks] = useState(false), id = s.call?.id ?? 0
	// Sound needs one click on the page; whoever has typed a name has done that already.
	useEffect(() => { if (cast.live && id && id !== seen && (navigator as any).userActivation?.hasBeenActive !== false) enter() }, [cast.live, id])
	const parts = [Math.floor(left / 86400), Math.floor(left / 3600) % 24, Math.floor(left / 60) % 60, Math.floor(left) % 60], unit = [t('days'), t('hours'), t('minutes'), t('seconds')]
	const mine = cast.asks.filter((a) => a.mine), over = !cast.live && seen > 0
	return <main class={`rtv-foyer h${s.room.hue}`}><Air mood={{ phase: 0.2, late: 0, ring: -1 }} lamps={() => []} />
		{close && <button class="rtv-ib x" aria-label={t('Close')} onClick={close}><Icon name="x" /></button>}
		<div class="in"><OnAir cast={cast} now={now} rest={over ? t('Over') : t('Soon')} />
			<h1>{s.room.name}</h1>{s.room.about && <p class="about">{s.room.about}</p>}
			{cast.live ? <button class="rtv-btn golive xl" ref={focus} onClick={enter}><Icon name="play" />{seen === id ? t('Watch again') : t('Watch now')}</button>
				: over ? <p class="soon">{t('The stream is over. Thank you for being there.')}</p>
					: left > 0 ? <><div class="cd" aria-hidden="true">{parts.map((v, i) => (i > 0 || v > 0) && <span key={i}><b key={v} class={still() ? '' : 'flip'}>{String(v).padStart(2, '0')}</b><small>{unit[i]}</small></span>)}</div><p class="soon">{t('Begins {when}. Keep this page open, it starts by itself.', { when: when(s.room.startsAt) })}</p></>
						: <p class="soon"><i class="dots"><u /><u /><u /></i>{t('It begins in a moment. Keep this page open, it starts by itself.')}</p>}
			{!over && <Told s={s} />}
			{!over && (asks ? <div class="card"><AskPanel conn={conn} cast={cast} /></div> : <button class="rtv-btn" onClick={() => setAsks(true)}><Icon name="question" />{mine.length ? n('%n question sent', '%n questions sent', mine.length) : t('Send a question ahead')}</button>)}
		</div></main>
}
