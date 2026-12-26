import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Air, loadWorld, saveWorld, type Mood, type World } from './air'
import { Again } from './again'
import { burst } from './burst'
import { Flow } from './flow'
import { GaugeAsk, GaugeView, useGauge } from './gauge'
import { Pointers } from './point'
import { PulseAsk, PulseBar, usePulse } from './pulse'
import { GroupBar, Groups } from './groups'
import { asker, canTranslate, languages, mine as tongue, prepare, useReading } from './lang'
import { useBoard } from './board'
import { Lamp, Told, useTape } from './tape'
import { PollAsk, PollView, Questions, usePoll, useQuestions } from './votes'
import { Float, canFloat, useFloat } from './pip'
import { Sword, SwordBar, useSword } from './sword'
import { cuesOn, setCues, useCues } from './cues'
import { Banquet, Empty, pointing, round, seatStyle, TableTop } from './banquet'
import { loadPair, type Pair } from './pair'
import { Rune, wordAt, type Asked } from './rune'
import { canSpeak, useInterpreter } from './voice'
import { VoicePick } from './voicepick'
import { Vow } from './vow'
import { callIn, HornCall, Horns, missing } from './horn'
import { RavenAsk } from './raven'
import { RavenHome, Ravens } from './ravencall'
import { Grail, SealRite } from './rites'
import { Later, stale } from './ui'
import { capable } from './media/capable'
import { Sky, SkyAsk } from './sky'
import { AskMerlin, Merlin, useMerlin } from './merlin'
import { ChairOffer, ChairSpeaks, useChair } from './chair'
import { Tools, Views, type Tab } from './tools'
import { AddTopic, TopicList } from './topics'
import { columns, constellation, forecast, freeToGo, missed, wall } from './logic'
import { backName, Looks } from './looks'
import { dress, dresser, loadLook, saveLook, type Look } from './media/look'
import { join as joinIn, sounding } from './media/devices'
import { audio, capture, ears, speaker, loadPrefs, meter, placed, savePrefs, type Call, start } from './media/call'
import { clock, n, t, time } from './nc'
import type { RoomConn } from './room'
import { fit } from './media/fit'
import { Chat } from './talk'
import { kindOf } from './kinds'
import { Marker, Minutes, MomentRow, Transcript } from './roomview'
import { People } from './people'
import type { Message, Moment, Session, State } from './types'
import { Avatar, Icon, attempt, toast, useNow, focus } from './ui'

export const REACT = ['👏', '👍', '❤️', '😂', '🎉', '😮', '🙏']

/** What only a livestream needs comes with the first one. */
const OfCast = ({ of, ...p }: { of: keyof typeof import('./cast'), [k: string]: any }) => <Later get={() => import('./cast').then((c) => c[of])} {...p} />

export function Media({ stream, muted, pan, audioOnly, mirror, hidden }: { stream: MediaStream | null, muted?: boolean, pan?: number, audioOnly?: boolean, mirror?: boolean, hidden?: boolean }) {
	const v = useRef<HTMLVideoElement>(null)
	const tracks = stream?.getTracks().map((x) => x.id).join() ?? ''
	useEffect(() => { const el = v.current!; el.srcObject = stream; joinIn(el); if (stream) start(el, () => toast(t('Tap anywhere to hear the others.'))) }, [stream, tracks])
	useEffect(() => fit(v.current!), [])
	const chain = useRef<{ p: StereoPannerNode, s: MediaStreamAudioSourceNode } | null>(null)
	const spatial = pan !== undefined && !muted && placed()
	useEffect(() => {
		const a = stream?.getAudioTracks()[0]
		if (!spatial || !a) return
		const c = audio(), s = c.createMediaStreamSource(new MediaStream([a])), p = c.createStereoPanner()
		s.connect(p).connect(speaker()); chain.current = { p, s }
		return () => { s.disconnect(); p.disconnect(); chain.current = null }
	}, [spatial, tracks])
	useEffect(() => { chain.current?.p.pan.setTargetAtTime(pan ?? 0, audio().currentTime, 0.2) }, [pan, tracks])
	return <video ref={v} data-placed={spatial || undefined} autoplay playsInline muted={muted || spatial} class={mirror ? 'mirror' : ''} hidden={hidden || audioOnly} />
}

/** The voice of the one who whispers to me, beside everything else. */
function Ear({ stream }: { stream: MediaStream }) {
	const a = useRef<HTMLAudioElement>(null), tracks = stream.getTracks().map((x) => x.id).join()
	useEffect(() => { const el = a.current!; el.srcObject = stream; el.play().catch(() => {}) }, [stream, tracks])
	return <audio ref={a} autoplay />
}

function WhisperBar({ call, all }: { call: Call, all: Session[] }) {
	const w = call.whisper
	if (!w) return null
	const p = all.find((x) => x.sid === w.sid), name = p?.name ?? '', r = w.line.remotes.get(w.sid)
	return <div class={'rtv-whisper' + (w.talk ? ' talks' : '')} role="status">
		{r && <Ear stream={r.cam} />}
		{p && <Avatar id={p.actor} name={name} size={44} />}
		<div><b>{w.talk ? t('Only {name} hears you', { name }) : t('{name} whispers to you', { name })}</b><small>{!r?.ready ? t('Connecting …') : w.talk ? t('The room does not hear you, and nothing of this is recorded or written down here.') : t('Your microphone still belongs to the room.')}</small></div>
		{!w.talk && <button class="rtv-btn go s" onClick={() => call.talkQuietly()}>{t('Answer quietly')}</button>}
		<button class="rtv-btn s" onClick={() => call.hangWhisper(true, true)}>{w.talk ? t('Back to everyone') : t('End')}</button>
	</div>
}

export function Tile({ s, call, me, pan, style, big }: { s: Session, call: Call, me: boolean, pan?: number, style?: any, big?: boolean }) {
	const r = call.transport?.remotes.get(s.sid)
	const [own, setOwn] = useState<MediaStream | null>(null)
	useEffect(() => { if (me) setOwn(call.cam ? new MediaStream([call.cam]) : null) }, [me, call.cam])
	const cam = me ? !!call.cam?.enabled : !!s.cam
	const mic = me ? !!call.mic?.enabled : !!s.mic
	const fly = call.flyers.filter((f) => f.sid === s.sid)
	const box = useRef<HTMLDivElement>(null)
	useEffect(() => {
		const el = box.current
		if (!el || me) return
		let near = true, h = el.clientHeight
		// Hidden pages, folded away tiles and those scrolled out of sight need no picture at all.
		const tell = () => call.watch(s.sid, el, !cam ? 0 : !document.hidden ? near ? h * Math.min(2, devicePixelRatio || 1) : 0 : el.contains(document.pictureInPictureElement ?? null) ? 400 : 'pictureInPictureEnabled' in document ? 0 : 200)
		const size = new ResizeObserver(() => { h = el.clientHeight; tell() }), sight = new IntersectionObserver((e) => { near = e[e.length - 1].isIntersecting; tell() }, { rootMargin: '120px' })
		size.observe(el); sight.observe(el); document.addEventListener('visibilitychange', tell); el.addEventListener('leavepictureinpicture', tell); tell()
		return () => { size.disconnect(); sight.disconnect(); document.removeEventListener('visibilitychange', tell); el.removeEventListener('leavepictureinpicture', tell); call.watch(s.sid, el, null) }
	}, [me, cam, s.sid, call])
	return <div ref={box} class={`rtv-tile${call.speaking === s.sid ? ' speaks' : ''}${big ? ' big' : ''}`} data-tile="cam" data-name={s.name} data-voice={s.sid} style={style}>
		{call.speaking === s.sid && <i class="ring"><i /></i>}
		<Media stream={me ? own : r?.cam ?? null} muted={me} pan={me ? undefined : pan} mirror={me} hidden={!cam} />
		{!cam && <Avatar id={s.actor} name={s.name} size={big ? 150 : 92} />}
		{call.away.has(s.sid) && cam && <span class="link aw">{me ? t('The others see that you are away') : t('Back in a moment')}</span>}
		{!me && !r?.ready && <span class="link">{r?.failed ? t('Connecting again …') : t('Connecting …')}</span>}
		<span class="nm">{!mic && <Icon name="mic" off />}{me ? t('You') : s.name}</span>
		{(s.hand ?? 0) > 0 && <span class="hd"><Icon name="hand" />{s.queue > 0 && s.queue}</span>}
		{call.whisperers.has(s.sid) && <span class="wh"><Icon name="whisper" />{t('whispers')}</span>}
		{!me && !call.whisper && !call.seat && r?.ready && <button class="wb" aria-label={t('Whisper to {name}', { name: s.name })} title={t('Whisper to {name}', { name: s.name })} onClick={(e) => { e.stopPropagation(); call.startWhisper(s.sid) }} onDblClick={(e) => e.stopPropagation()}><Icon name="whisper" /></button>}
		{s.rec && <span class="rc"><i />{t('records')}</span>}
		{fly.map((f) => <span class="fly" key={f.id} style={{ '--x': `${(f.id * 37) % 60 - 30}px` } as any}>{f.emoji}</span>)}
	</div>
}

/** Time as a river: every point a stretch, its width the minutes, the running one filling up. */
/** What the bar at the top means, in the place where people wonder about it, and a line to add to it. */
function Agenda({ s, conn, close }: { s: State, conn: RoomConn, close: () => void }) {
	const box = useRef<HTMLElement>(null)
	useEffect(() => { const out = (e: Event) => { if (!box.current?.contains(e.target as Node) && !(e.target as Element).closest?.('.rtv-rail .q')) close() }, esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }; addEventListener('pointerdown', out); addEventListener('keydown', esc, true); return () => { removeEventListener('pointerdown', out); removeEventListener('keydown', esc, true) } }, [])
	const add = async (all: { title: string, minutes: number }[]) => { for (const x of all) if (!await attempt(() => conn.act('POST', '/points', x))) return false; return true }
	const rows: [any, string, string][] = [
		[<i class="w"><u /><u /><u /></i>, t('Each bar is a topic'), t('The wider it is, the more minutes it has.')],
		[<i class="f"><u /></i>, t('The colour is the time that has passed'), t('The number is what is left. Below zero you are over the time.')],
		[<i class="nx"><Icon name="up" /></i>, t('“Next” goes on to the following topic'), t('Or click any bar to start it right away.')],
		[<Icon name="bell" />, t('The bell: somebody waits outside'), t('They are called when that topic begins.')],
		[<b class="p5">+5</b>, t('Need more time?'), t('Five more minutes with one click. “Next” lights up when most people signal that you can move on.')]]
	return <section class="rtv-agenda" ref={box} role="dialog" aria-label={t('What are the bars at the top?')}><h3>{t('What are the bars at the top?')}</h3><p>{t('The plan of this meeting. It keeps the time so that nobody has to.')}</p>
		<ul>{rows.map(([i, a, b]) => <li key={a}><span class="ic">{i}</span><span><b>{a}</b><small>{b}</small></span></li>)}</ul>
		{conn.member && s.room.state === 'open' && <><TopicList conn={conn} open={s.points.filter((p) => p.state === 'open' || p.state === 'active')} /><AddTopic add={add} focus /></>}
	</section>
}

/** Five more minutes from now, also when the time is over already. */
const longer = (conn: RoomConn, p: State['points'][number], now: number) => attempt(() => conn.act('PUT', `/points/${p.id}`, { minutes: Math.max(p.minutes, Math.floor((now - p.startedAt) / 60)) + 5 }))

/** Says once that the time of a topic is up, and offers both ways on. */
function TimeUp({ s, conn, now }: { s: State, conn: RoomConn, now: number }) {
	const [hid, setHid] = useState(''), p = s.points.find((x) => x.state === 'active'), next = s.points.find((x) => x.state === 'open')
	const over = p ? now - p.startedAt - p.minutes * 60 : -1, key = p ? `${p.id}-${p.minutes}` : ''
	if (!p || over < 0 || over > 45 || hid === key || !conn.member) return null
	return <div class="rtv-timeup" role="status"><Icon name="clock" /><b>{t('Time for “{title}” is up', { title: p.title })}</b><button class="rtv-btn s" onClick={() => longer(conn, p, now)}>{t('5 more minutes')}</button><button class="rtv-btn go s" onClick={() => attempt(() => conn.act('POST', `/points/${next?.id ?? 0}/go`))}>{next ? t('On to “{title}”', { title: next.title }) : t('Finish')}</button><button class="rtv-ib" aria-label={t('Close')} onClick={() => setHid(key)}><Icon name="x" /></button></div>
}

function Rail({ s, conn, now, ready, ask }: { s: State, conn: RoomConn, now: number, ready: boolean, ask: () => void }) {
	const pts = s.points.filter((p) => p.state !== 'settled')
	if (!pts.length) return null
	const active = pts.find((p) => p.state === 'active'), next = pts.find((p) => p.state === 'open')
	const over = active ? now - active.startedAt - active.minutes * 60 : 0
	const end = forecast(s.points, now), late = s.room.endsAt && s.room.startsAt ? end - s.room.endsAt : 0
	return <div class="rtv-rail">
		<ol>{pts.map((p) => {
			const f = p.state === 'done' ? 1 : p.state === 'active' ? Math.min(1, (now - p.startedAt) / (p.minutes * 60)) : 0
			return <li key={p.id} class={p.state + (p === active && over > 0 ? ' past' : p === active && over > -60 ? ' soon' : '')} style={{ flexGrow: p.minutes, '--f': f } as any}><button disabled={!conn.member || p.state === 'done'} title={p.state === 'open' ? t('Start this topic') : p.title} onClick={() => attempt(() => conn.act('POST', `/points/${p.id}/go`))}><b>{p.title}</b>{p === active && <time>{over > 0 ? clock(-over) : clock(active.startedAt + active.minutes * 60 - now)}</time>}{p.state === 'open' && <small>{t('{n} min', { n: p.minutes })}</small>}
				{p.state !== 'done' && s.chairs.some((c) => c.pointId === p.id && !c.playedAt) && <span class="cm" title={t('Somebody left a video for this topic')}><Icon name="chair" /></span>}{p.state === 'open' && p.stances.some((x) => x.callMe) && <span class="cm" title={t('Will be called: {names}', { names: p.stances.filter((x) => x.callMe).map((x) => x.name).join(', ') })}><Icon name="bell" /></span>}</button></li>
		})}</ol>
		{conn.member && active && over > -120 && <button class="rtv-btn s more5" aria-label={t('5 more minutes')} title={t('5 more minutes')} onClick={() => longer(conn, active, now)}>+5</button>}
		{conn.member && (active || next) && <button class={'rtv-btn s' + (active && ready ? ' ready' : '')} title={active && ready ? t('Most people are ready to move on') : undefined} onClick={() => attempt(() => conn.act('POST', `/points/${next?.id ?? 0}/go`))}>{!active ? t('Begin') : next ? t('Next') : t('Finish')}</button>}
		<button class="q" data-opens aria-label={t('Ends about {time}. Topics and time', { time: time(end) })} title={t('Topics and time')} onClick={ask}><small>{t('Ends about')}</small><b class={late > 60 ? 'late' : ''}>{time(end)}</b></button>
	</div>
}

function SilentRound({ conn, s, open, close }: { conn: RoomConn, s: State, open: boolean, close: () => void }) {
	const r = [...s.rounds].reverse().find((x) => !x.sky && x.callId === s.call?.id && (x.state === 'open' || s.now - x.at < 7200))
	const [q, setQ] = useState(''), [a, setA] = useState(''), [hide, setHide] = useState(0)
	useEffect(() => { setA('') }, [r?.id])
	const saw = useRef(0) // who comes later finds the answers in the minutes, not in front of the faces
	if (r?.state === 'open') saw.current = r.id
	const here = conn.sessions.filter((x) => x.inCall).length
	if (open && (!r || r.state !== 'open')) return <div class="rtv-round" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}><button class="rtv-ib x" aria-label={t('Close')} onClick={close}><Icon name="x" /></button><h3>{t('Silent round')}</h3><p>{t('Everyone writes an answer. Nobody sees any of them until all are shown at once, so the first voice does not decide.')}</p><form onSubmit={async (e) => { e.preventDefault(); if (q.trim() && await attempt(() => conn.act('POST', '/rounds', { question: q }))) { setQ(''); setHide(0); close() } }}><input ref={focus} value={q} maxLength={250} placeholder={t('Your question')} aria-label={t('Your question')} onInput={(e) => setQ(e.currentTarget.value)} /><button class="rtv-btn go" disabled={!q.trim()}>{t('Ask')}</button></form></div>
	if (!r || hide === r.id || (r.state !== 'open' && saw.current !== r.id)) return null
	return <div class={'rtv-round ' + r.state}>
		{r.state === 'revealed' && <button class="rtv-ib x" aria-label={t('Close')} onClick={() => setHide(r.id)}><Icon name="x" /></button>}
		<h3>{r.question}</h3>
		{r.state === 'open' ? <>
			<div class="cards">{Array.from({ length: Math.max(here, r.count) }, (_, i) => <i key={i} class={i < r.count ? 'in' : ''} />)}</div>
			{r.mine === null ? <form onSubmit={(e) => { e.preventDefault(); if (a.trim()) attempt(() => conn.act('POST', `/rounds/${r.id}/answer`, { body: a })) }}><input ref={focus} value={a} maxLength={1000} placeholder={t('Your answer, still secret')} aria-label={t('Your answer')} onInput={(e) => setA(e.currentTarget.value)} /><button class="rtv-btn go" disabled={!a.trim()}>{t('Put it down')}</button></form> : <p>{t('Your answer is on the table.')} {t('{a} of {b}', { a: r.count, b: Math.max(here, r.count) })}</p>}
			{conn.member && r.count > 0 && <button class="rtv-btn" onClick={() => attempt(() => conn.act('POST', `/rounds/${r.id}/reveal`))}>{t('Turn all over')}</button>}
		</> : <ul class="open">{r.answers.map((x, i) => <li key={i} style={{ '--i': i } as any}><p>{x.body}</p><small>{x.name}</small></li>)}</ul>}
	</div>
}

function CatchUp({ s, call, conn }: { s: State, call: Call, conn: RoomConn }) {
	const [seen, setSeen] = useState(false)
	if (seen || !s.call || call.joinedAt - s.call.startedAt < 60) return null
	const m = missed(s.points, s.moments, s.call.id, call.joinedAt)
	if (!m.done.length && !m.moments.length) return null
	const active = s.points.find((p) => p.state === 'active')
	return <div class="rtv-catch"><button class="rtv-ib x" aria-label={t('Close')} onClick={() => setSeen(true)}><Icon name="x" /></button>
		<h3>{n('You missed %n minute', 'You missed %n minutes', Math.round((call.joinedAt - s.call.startedAt) / 60))}</h3>
		{active && <p>{t('Now: {title}', { title: active.title })}</p>}
		{m.done.length > 0 && <p class="dn">{m.done.map((p) => <span key={p.id}><Icon name="check" />{p.title}</span>)}</p>}
		<ul>{m.moments.slice(-6).map((x) => <MomentRow key={x.id} m={x} conn={{ ...conn, moderator: false } as any} me="" />)}</ul>
		<button class="rtv-btn go" onClick={() => setSeen(true)}>{t('I am up to date')}</button></div>
}

/** Of a long speech, the last two lines are what one reads. */
export const tail = (x: string) => { if (x.length < 190) return x; const c = x.slice(-170); return '… ' + c.slice(c.indexOf(' ') + 1) }

export function Prejoin({ conn, s, onJoin, onClose }: { conn: RoomConn, s: State, onJoin: (x: { mic: MediaStreamTrack | null, cam: MediaStreamTrack | null }) => void, onClose: () => void }) {
	const [prefs, setPrefs] = useState(loadPrefs())
	const [mic, setMic] = useState<MediaStreamTrack | null>(null), [cam, setCam] = useState<MediaStreamTrack | null>(null)
	const [devs, setDevs] = useState<MediaDeviceInfo[]>([]), [err, setErr] = useState('')
	const held = useRef<{ mic: MediaStreamTrack | null, cam: MediaStreamTrack | null, used: boolean }>({ mic: null, cam: null, used: false })
	const wait = useRef<{ mic?: Promise<void>, cam?: Promise<void> }>({}), [busy, setBusy] = useState(false)
	const [look, setLook] = useState<Look>(loadLook()), [looks, setLooks] = useState(false)
	const lvl = useRef<HTMLSpanElement>(null), glass = useRef<HTMLDivElement>(null)
	const secure = !!navigator.mediaDevices
	const list = () => navigator.mediaDevices.enumerateDevices().then(setDevs).catch(() => {})
	const change = (p: Partial<typeof prefs>) => { const x = { ...prefs, ...p }; setPrefs(x); savePrefs(x) }
	useEffect(() => {
		if (!secure) return
		let off = false
		held.current.mic?.stop(); held.current.mic = null
		if (!prefs.mic) { setMic(null); return }
		wait.current.mic = capture('mic', prefs.micId).then((x) => { if (off) x.stop(); else { held.current.mic = x; setMic(x); list() } }).catch(() => { if (!off) { setMic(null); setErr('mic') } })
		return () => { off = true }
	}, [prefs.mic, prefs.micId])
	useEffect(() => {
		if (!secure) return
		let off = false
		held.current.cam?.stop(); held.current.cam = null
		if (!prefs.cam) { setCam(null); return }
		wait.current.cam = capture('cam', prefs.camId).then((raw) => { if (off) { raw.stop(); return } let x: MediaStreamTrack; try { x = worn(raw, loadLook()) } catch (e) { raw.stop(); throw e } { held.current.cam = x; setCam(x); list() } }).catch(() => { if (!off) { setCam(null); setErr((e) => e || 'cam') } })
		return () => { off = true }
	}, [prefs.cam, prefs.camId])
	const worn = (x: MediaStreamTrack, l: Look) => { const y = dress(x, l), d = dresser(y); if (d) d.onFail = () => setErr('look'); return y }
	const wear = (l: Look) => {
		setLook(l); saveLook(l); setErr('')
		const x = held.current.cam
		if (x) try { const y = worn(x, l); held.current.cam = y; setCam(y) } catch { setErr('look'); if (l.back !== 'none') { x.stop(); held.current.cam = null; setCam(null) } }
	}
	const gone = useRef(false)
	useEffect(() => { sounding(1); return () => sounding(-1) }, [])
	useEffect(() => () => { gone.current = true; if (!held.current.used) { held.current.mic?.stop(); held.current.cam?.stop() } }, [])
	useEffect(() => {
		if (!mic) return
		const m = meter(mic), i = setInterval(() => { const l = m.level(), v = String(l), d = dresser(held.current.cam); if (d) d.voice = Math.min(1, l * 2); lvl.current?.style.setProperty('--v', v); glass.current?.style.setProperty('--v', v) }, 80)
		return () => { clearInterval(i); m.stop() }
	}, [mic])
	const [stream, setStream] = useState<MediaStream | null>(null)
	useEffect(() => setStream(cam ? new MediaStream([cam]) : null), [cam])
	const here = conn.sessions.filter((x) => x.inCall)
	// Who joins before the camera has woken up still arrives with a picture.
	const go = async () => {
		if (busy) return
		setBusy(true); audio().resume().catch(() => {}); ears()
		await Promise.race([Promise.all([wait.current.mic, wait.current.cam]), new Promise((ok) => setTimeout(ok, 5000))])
		if (gone.current) return
		held.current.used = true; onJoin({ mic: held.current.mic, cam: held.current.cam })
	}
	return <div class="rtv-pre" role="dialog" aria-label={t('Before you join')}>
		<Air mood={{ phase: 0.5, late: 0, ring: -1 }} lamps={() => glass.current ? [glass.current] : []} />
		<button class="rtv-ib x" aria-label={t('Close')} onClick={onClose}><Icon name="x" /></button>
		<div class="mirrorbox" ref={glass}><Media stream={stream} muted mirror hidden={!cam} />{!cam && <Avatar id={s.me.id} name={s.me.name} size={120} />}
			<div class="ctl"><button class={'rtv-round-b' + (mic ? '' : ' off')} aria-pressed={!!mic} aria-label={t('Microphone')} onClick={() => change({ mic: !prefs.mic })}><Icon name="mic" off={!mic} /></button><button class={'rtv-round-b' + (cam ? '' : ' off')} aria-pressed={!!cam} aria-label={t('Camera')} onClick={() => change({ cam: !prefs.cam })}><Icon name="cam" off={!cam} /></button><button class={'rtv-round-b' + (looks ? ' on' : '')} aria-expanded={looks} aria-label={t('Background and filters')} title={t('Background and filters')} onClick={() => { setLooks(!looks); if (!looks && !prefs.cam) change({ cam: true }) }}><Icon name="look" /></button></div>
			<span class="meter" ref={lvl} />
		</div>
		<div class="info"><h2>{s.room.name}</h2>
			<p>{here.length ? t('Inside: {names}', { names: here.map((x) => x.name).join(', ') }) : t('You are the first.')}</p>
			<Told s={s} all={here} />
			{(!secure || err) && <p class="warn">{!secure ? t('Camera and microphone need a secure address (https). You can still join and listen.') : err === 'look' ? t('This browser can not change the background. Your room stays hidden until you choose “My room”.') : err === 'mic' ? t('No access to the microphone. You can still join and listen.') : t('No access to the camera. You can join without it.')}</p>}
			{looks && <Looks look={look} set={wear} cam={cam} />}
			{!looks && devs.filter((d) => d.kind === 'audioinput' && d.label).length > 1 && <label class="f"><span>{t('Microphone')}</span><select value={prefs.micId} onChange={(e) => change({ micId: e.currentTarget.value })}>{devs.filter((d) => d.kind === 'audioinput').map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}</select></label>}
			{!looks && devs.filter((d) => d.kind === 'videoinput' && d.label).length > 1 && <label class="f"><span>{t('Camera')}</span><select value={prefs.camId} onChange={(e) => change({ camId: e.currentTarget.value })}>{devs.filter((d) => d.kind === 'videoinput').map((d) => <option key={d.deviceId} value={d.deviceId}>{d.label}</option>)}</select></label>}
			<button class="rtv-btn go xl" ref={focus} aria-busy={busy} onClick={go}>{here.length ? t('Join') : t('Start call')}</button>
		</div>
	</div>
}

/** Outside of Stage on purpose: a component made anew on every render replaces its button, and a click in progress is lost. */
export const B = ({ icon, off, on, label, click, badge, cls = '' }: { icon: string, off?: boolean, on?: boolean, label: string, click: () => void, badge?: number | string, cls?: string }) => <button class={`rtv-round-b ${cls}${off ? ' off' : ''}${on ? ' on' : ''}`} aria-label={label} title={label} aria-pressed={on ?? !off} onClick={click}><Icon name={icon} off={off} />{!!badge && <i class="dot">{badge}</i>}</button>

/** What the side shows under its tabs; everything else opens there with a title of its own. */
const SIDE: string[] = ['chat', 'minutes', 'people', 'said', 'qs']
export type Layout = 'grid' | 'focus' | 'table' | 'wall' | 'stars'
const VIEWS = (): [Layout, string][] => [['grid', t('Everyone')], ['focus', t('Speaker')], ['table', t('Round table')], ['wall', t('Panorama')], ['stars', t('Constellation')]]
const worldName: Record<World, () => string> = { dusk: () => t('Dusk'), aurora: () => t('Northern lights'), sea: () => t('Under the sea'), cosmos: () => t('Among the stars'), rain: () => t('Rain on the window') }
export function Stage({ call, conn, s, mini, expand, leave }: { call: Call, conn: RoomConn, s: State, mini: boolean, expand: () => void, leave: (over?: boolean) => void }) {
	const chair = useChair(call)
	const merlin = useMerlin(call, conn, s, conn.sessions.find((x) => x.sid === conn.sid)?.group ?? 0)
	const [goal, setGoal] = useState(false), [skyAsk, setSkyAsk] = useState(false), [horn, setHorn] = useState(false), [raven, setRaven] = useState(false)
	const gauge = useGauge(call, conn.sessions.find((x) => x.sid === conn.sid)?.group ?? 0), [asking, setAsking] = useState(false), [again, setAgain] = useState(false), [agenda, setAgenda] = useState(false)
	const inGroup = conn.sessions.find((x) => x.sid === conn.sid)?.group ?? 0, pulse = usePulse(call, inGroup)
	useEffect(() => { setAgain(false) }, [inGroup])
	useNow(1000)
	const now = conn.now()
	const [layout, setLayout] = useState<Layout>('grid')
	const [panel, setPanel] = useState<'' | 'chat' | 'minutes' | 'people' | 'said' | 'groups' | 'look' | 'qs'>('')
	useEffect(() => { const x = document.querySelector<HTMLElement>('.rtv-ptabs [aria-selected=true]'), b = x?.parentElement; if (x && b) b.scrollLeft = x.offsetLeft - b.offsetLeft - (b.clientWidth - x.clientWidth) / 2 }, [panel]) // the chosen tab is never cut off
	const [kind, setKind] = useState<Moment['kind'] | ''>(''), [ask, setAsk] = useState(false), [faces, setFaces] = useState(false), [more, setMore] = useState(false), [tab, setTab] = useState<Tab>('group'), [views, setViews] = useState(false)
	const [world, setWorld] = useState<World>(loadWorld())
	const [read, setRead] = useState(s.lastId)
	const [pin, setPin] = useState('')
	const stage = useRef<HTMLDivElement>(null), room = useRef<HTMLDivElement>(null)
	const [box, setBox] = useState({ w: 1200, h: 700 })
	const mine: Session = conn.sessions.find((x) => x.sid === conn.sid) ?? { sid: conn.sid, actor: s.me.id, name: s.me.name, inCall: true, admitted: true, queue: 0, joinedAt: 0 }
	const all = [{ ...mine, hand: conn.live.hand, rec: conn.live.rec }, ...conn.sessions.filter((x) => x.inCall && x.sid !== conn.sid && (x.group ?? 0) === (mine.group ?? 0))]
	const inside = conn.sessions.filter((x) => x.inCall), group = mine.group ?? 0, split = s.call?.groups
	const sword = useSword(call, all, group), [bridge, setBridge] = useState<Pair | null>(null), [facing, setFacing] = useState(() => matchMedia('(pointer: coarse)').matches), [rune, setRune] = useState<Asked | null>(null), float = useFloat()
	// Alone in the call one hears one's own words translated: to try it out, or to talk with somebody in the same room.
	const lone = all.length === 1, interpreter = useInterpreter(call, (c) => { const own = c.sid === conn.sid; return bridge ? (own ? (c.lang === bridge.me ? bridge.you : bridge.me) : '') : !own || lone ? tongue.read : '' }, s.speech.ai, asker(conn, s.speech))
	const openBridge = () => { const p = loadPair(); setBridge(p); prepare(p.me, p.you).catch(() => {}); prepare(p.you, p.me).catch(() => {}); if (!writing) turn(true); if (!call.mic?.enabled) call.setMic(true); if (canSpeak()) interpreter.start(p.you) }
	call.brisk = interpreter.on && (!!bridge || lone)
	const closeBridge = () => { setBridge(null); interpreter.stop() }
	useEffect(() => { if (bridge && (mini || group)) closeBridge() }, [mini, group])
	const board = useBoard(call, group), poll = usePoll(call, group), qs = useQuestions(call, group), [polling, setPolling] = useState(false), tape = useTape(call, conn, s, { board, poll, gauge })
	const screens = all.filter((x) => (x.sid === conn.sid ? !!call.screen : x.screen && (call.transport?.remotes.get(x.sid)?.screen.getTracks().length ?? 0) > 0))
	const [ownScreen, setOwnScreen] = useState<MediaStream | null>(null)
	useEffect(() => setOwnScreen(call.screen ? new MediaStream([call.screen]) : null), [call.screen])
	const lastMsg = s.messages[s.messages.length - 1]?.id ?? 0
	useEffect(() => { if (panel === 'chat') setRead(lastMsg) }, [panel, lastMsg])
	const unread = s.messages.filter((m) => m.id > read && m.kind !== 'system' && m.actor !== s.me.id).length
	useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(room.current!); return () => o.disconnect() }, [])
	const waiting = conn.sessions.filter((x) => !x.admitted)
	const known = useRef(new Set<string>())
	useEffect(() => { for (const w of waiting) if (!known.current.has(w.sid)) { known.current.add(w.sid); toast(t('{name} is waiting outside', { name: w.name })) } }, [waiting.length])
	const recording = all.filter((x) => x.rec && x.sid !== conn.sid).map((x) => x.name).join(', ')
	useEffect(() => { if (recording) toast(t('{name} is recording this call', { name: recording })) }, [recording])
	const mic = !!call.mic?.enabled, cam = !!call.cam?.enabled
	const cast = s.cast, pending = cast ? cast.asks.filter((a) => (conn.moderator ? a.state === 'wait' : a.state === 'open')).length + (conn.moderator ? cast.seats?.filter((x) => x.hand && !x.asked).length ?? 0 : 0) : 0
	/** One button for the side: it opens where somebody waits, otherwise where it was left. */
	const side = () => { if (SIDE.includes(panel)) { lastSide.current = panel; setPanel('') } else setPanel(waiting.length ? 'people' : cast && pending ? 'qs' : unread ? 'chat' : lastSide.current) }
	const lastSide = useRef<typeof panel>('chat')
	const hushed = useRef(() => {}); hushed.current = () => { if (call.pushTalk) { call.pushTalk = false; call.setMic(false) } }
	const keys = useRef<(e: KeyboardEvent) => void>(() => {})
	keys.current = (e) => {
		const el = e.target as HTMLElement
		// Letting go counts wherever the focus is by now: nobody may be heard who believes to be silent.
		if (e.type === 'keyup') { if (e.code === 'Space') hushed.current(); return }
		if (mini || /INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable || e.metaKey || e.ctrlKey || e.altKey) return
		if (document.querySelector('dialog[open]')) return // whoever reads or writes in a window means that window
		if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return }
		const k = e.key.toLowerCase()
		if (e.code === 'Space' && el.tagName !== 'BUTTON') { e.preventDefault(); if (!mic) { call.pushTalk = true; call.setMic(true) } }
		const act: Record<string, () => void> = { m: () => call.setMic(!mic), v: () => call.setCam(!cam), h: () => call.hand(!conn.live.hand), d: () => setKind('decision'), t: () => setKind('task'), q: () => setKind('question'), n: () => setKind('note'), c: side, b: () => setPanel(panel === 'look' ? '' : 'look'), r: () => setAgain(!again), ...(conn.member ? { o: () => merlin.open() } : {}) }
		if (act[k]) { e.preventDefault(); act[k]() }
	}
	useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); const gone = () => hushed.current(), hid = () => { if (document.hidden) gone() }; document.addEventListener('keydown', f); document.addEventListener('keyup', f); addEventListener('blur', gone); document.addEventListener('visibilitychange', hid); return () => { gone(); document.removeEventListener('keydown', f); document.removeEventListener('keyup', f); removeEventListener('blur', gone); document.removeEventListener('visibilitychange', hid) } }, [])

	useEffect(() => { const f = () => { if (!document.hidden) call.wakeCam() }; document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f) }, [call])
	const talked = useRef({ at: 0, sids: '', v: [] as number[] })
	const main = screens.length ? null : all.find((x) => x.sid === (pin || call.speaking)) ?? all[1] ?? all[0]
	const own3 = all.findIndex((x) => x.sid === conn.sid), round3 = useMemo(() => (layout === 'table' && !mini ? round(all.length, own3, box.w, box.h) : null), [layout, mini, all.length, own3, box.w, box.h])
	const mode = mini ? 'mini' : screens.length || board.open ? 'share' : all.length === 1 && layout !== 'table' && layout !== 'wall' && layout !== 'stars' ? 'grid' : layout === 'table' && !round3 ? 'grid' : layout
	// Held upright, a phone gives one or two people all the room there is.
	const upright = box.w < 600 && box.h > box.w, between = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x))
	const ratio = upright && all.length === 1 ? between(box.w / box.h, 9 / 16, 1) : upright && all.length === 2 ? between(box.w / ((box.h - 12) / 2), 3 / 4, 16 / 9) : box.w < 600 && all.length > 1 ? 4 / 5 : 16 / 9
	const cols = columns(all.length, box.w, box.h, ratio)
	const rows = Math.ceil(all.length / cols)
	const tw = Math.floor(Math.min((box.w - (cols - 1) * 12) / cols, ((box.h - (rows - 1) * 12) / rows) * ratio))
	const bend = wall(all.length, box.w, box.h)
	// Weighed anew every few seconds, so the sky moves slowly and not with every word.
	const sky = mode === 'stars' ? constellation(talked.current.sids === all.map((x) => x.sid).join() && now - talked.current.at < 6 ? talked.current.v : (talked.current = { at: now, sids: all.map((x) => x.sid).join(), v: all.map((x) => call.flow.talk.get(x.sid) ?? 0) }).v, box.w, box.h) : []
	const active = s.points.find((p) => p.state === 'active'), absent = conn.member ? missing(s, conn) : []
	// The sword on the table turns the short way round to whoever has the word.
	const aim = useRef(58), held = all.findIndex((x) => x.sid === sword.held?.to)
	if (mode === 'table' && round3) { const to = held < 0 ? 58 : pointing(round3, held); aim.current += ((to - aim.current) % 360 + 540) % 360 - 180 }
	// Night when it begins, dawn when it ends.
	const total = s.points.filter((p) => p.state !== 'settled').reduce((a, p) => a + p.minutes, 0)
	const spent = active ? now - active.startedAt - active.minutes * 60 : 0
	const past = s.points.filter((p) => p.state === 'done').reduce((a, p) => a + p.minutes, 0) + (active ? Math.min(active.minutes, (now - active.startedAt) / 60) : 0)
	const mood: Mood = { phase: total ? past / total : s.call ? Math.min(0.6, (now - s.call.startedAt) / 3600) : 0, late: spent > 0 ? Math.min(1, 0.4 + spent / 240) : 0, ring: active ? Math.max(0, -spent / (active.minutes * 60)) : -1 }
	useCues(conn, all, group, spent > 0, panel === 'chat')
	const lamps = () => [...(stage.current?.querySelectorAll<HTMLElement>('.rtv-tile[data-voice]') ?? [])]
	// Whoever changes place glides there, whoever arrives condenses out of the air.
	const spots = useRef(new Map<string, DOMRect>())
	useLayoutEffect(() => {
		const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, next = new Map<string, DOMRect>()
		for (const el of lamps()) {
			const sid = el.dataset.voice!, b = el.getBoundingClientRect(), a = spots.current.get(sid)
			next.set(sid, b)
			if (calm || mini || !b.width || mode === 'table') continue
			if (!a || !a.width) el.animate([{ transform: 'scale(.7)', opacity: 0, filter: 'blur(18px)' }, { transform: 'none', opacity: 1, filter: 'none' }], { duration: 700, easing: 'cubic-bezier(.2,.9,.2,1)' })
			else if (Math.abs(a.left - b.left) + Math.abs(a.top - b.top) + Math.abs(a.width - b.width) > 6) el.animate([{ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.3,.9,.2,1)' })
		}
		spots.current = next
	}, [mode, all.map((x) => x.sid).join(), panel, mini, box.w, box.h, main?.sid])
	const free = freeToGo(s.points, s.me.id)
	const problem: Record<string, string> = { mic: t('No access to the microphone.'), cam: t('No access to the camera.'), look: t('This browser can not change the background. Your room stays hidden until you choose “My room”.'), whisperEnd: t('The whisper is over. Your microphone is off, press M to speak to everyone.'), busy: t('This person is whispering with somebody else.'), muted: t('A moderator muted you. Press M to speak again.'), rec: t('The recording could not be saved.'), recFull: t('There is not enough space in your files for a recording.'), front: t('This browser can not cut you out of the picture.'), link: t('The connection to the group failed. Leave and join again.') }
	const writing = !!s.call?.transcript && !group
	const [told, setTold] = useState(0), [caps, setCaps] = useState(true)
	// A sentence is shown when it arrives, however long the writing took, and stays as long as reading it takes.
	const came = useRef<Map<number, number> | null>(null)
	const lines = writing && s.speech.callId === s.call?.id ? s.speech.lines : []
	if (!came.current) came.current = new Map(lines.map((l) => [l.id, 0]))
	for (const l of lines) if (!came.current.has(l.id)) came.current.set(l.id, now)
	// Who is speaking right now comes straight from their browser; the line on the server takes over without a flicker.
	const spoken = writing ? call.captions.filter((c) => now - c.at < (c.end ? 5 + c.body.length / 14 : 9)).map((c) => ({ ...c, key: c.sid + c.n, name: all.find((x) => x.sid === c.sid)?.name ?? '' })) : []
	const said = [...lines.filter((l) => now - came.current!.get(l.id)! < 6 + l.body.length / 14 && !call.captions.some((c) => c.id === l.id && all.find((x) => x.sid === c.sid)?.actor === l.actor)).map((l) => ({ ...l, key: 'l' + l.id, end: true })), ...spoken].slice(-3)
	const reading = useReading(said, tongue.read, asker(conn, s.speech), s.speech.ai)
	useEffect(() => { call.onParty = (sid) => { const el = stage.current, b = el?.querySelector(`[data-voice="${sid}"]`)?.getBoundingClientRect(); if (el && b && !mini) burst(el, (b.left + b.width / 2) / el.clientWidth, (b.top + b.height / 2) / el.clientHeight) }; return () => { call.onParty = () => {} } }, [mini])
	// The wall leans a little towards the pointer, which gives it depth.
	const lean = (e: MouseEvent) => { if (mode !== 'wall') return; const el = stage.current!; el.style.setProperty('--mx', (e.clientX / el.clientWidth - 0.5).toFixed(3)); el.style.setProperty('--my', (e.clientY / el.clientHeight - 0.5).toFixed(3)) }
	const turn = (on: boolean) => attempt(() => conn.act('POST', '/transcript', { on }))
	const readIn = (v: string) => {
		tongue.read = v; if (!v) interpreter.stop()
		for (const f of new Set([...s.speech.lines.map((l) => l.lang), ...call.captions.map((c) => c.lang)])) if (v && f && f !== v) prepare(f, v).catch(() => {})
		conn.emit()
	}
	const follow = !tongue.read ? '' : interpreter.on ? 'voice' : 'read'
	/** Three ways to follow: as it was said, translated to read, or translated and read aloud. */
	const choose = (k: string) => {
		if (k !== 'voice') interpreter.stop()
		readIn(k ? tongue.last : '')
		if (k !== 'voice' || interpreter.on) return
		interpreter.start(); if (!lone) toast(t('Headphones are best, so that your microphone does not hear the voice.')); setTimeout(() => { if (!interpreter.possible()) toast(t('This computer has no voice for your language. The translated captions still work.')) }, 1500)
	}

	const latest = said[said.length - 1]
	const hint = interpreter.on && interpreter.mute ? t('The voice is silent. Turn up the volume and choose “Read aloud” once more.')
		: latest?.lang && latest.lang === tongue.read ? t('This is already your language, so there is nothing to translate. Choose another one below “into”.')
		: interpreter.on && lone ? t('You are alone: you hear your own words translated.') : ''
	const moments = s.moments.filter((m) => m.callId === s.call?.id)
	const [map, setMap] = useState(false), [mapFrom, setMapFrom] = useState(''), [joustAsk, setJoustAsk] = useState(false), [knightAsk, setKnightAsk] = useState(false), [mirrorAsk, setMirrorAsk] = useState(false), [dig, setDig] = useState(false), [wellOn, setWellOn] = useState(0), [awayM, setAwayM] = useState(0), [toldQ, setToldQ] = useState(0), [awayQ, setAwayQ] = useState(false), [awayK, setAwayK] = useState(0), [awayJ, setAwayJ] = useState(0), [awayS, setAwayS] = useState(0), names = useRef(all); names.current = all
	useEffect(() => call.on('rm', (from) => { const x = names.current.find((p) => p.sid === from); if (x) setMapFrom(x.name) }), [call])
	useEffect(() => { if (!s.call?.quests) setAwayQ(false) }, [!s.call?.quests])
	// Everything a call can need is fetched early, so an update of the app during the call takes nothing away.
	useEffect(() => { const i = setTimeout(() => { for (const get of [() => import('./mirror'), () => import('./knight'), () => import('./quests'), () => import('./joust'), () => import('./realm')]) void get().catch(() => {}) }, 7000); return () => clearTimeout(i) }, [])
	const glass = s.call?.mirror ?? null, mirrorUp = !!glass && glass.state !== 'whole' && glass.state !== 'broken'
	// Joining does not wait for these, but they are here before anybody needs them, even if the app is updated during the call.
	useEffect(() => { const i = window.setTimeout(() => { void Promise.allSettled([import('./boardview'), import('./tape').then(() => conn.member && capable() ? import('./media/record') : null), ...(cast ? [import('./cast')] : [])]) }, 4000); return () => clearTimeout(i) }, [!!cast])
	const laid = useRef(new Set<number>()), ripe = s.wells?.find((x) => x.meta.well.due <= conn.now() && !laid.current.has(x.id)), seenWell = useRef<Message | null>(null); if (wellOn) seenWell.current = s.wells?.find((x) => x.id === wellOn) ?? s.messages.find((x) => x.id === wellOn) ?? seenWell.current; const wellAt = wellOn ? seenWell.current : null
	useEffect(() => { if (mirrorUp) { setMap(false); setKnightAsk(false); setJoustAsk(false); setMirrorAsk(false) } }, [mirrorUp])
	useEffect(() => { if ((s.call?.knight && s.call.knight.state !== 'done') || s.call?.quests) { setMap(false); setKnightAsk(false); setJoustAsk(false) } }, [s.call?.knight?.id, !!s.call?.quests])
	useEffect(() => { if (s.call?.joust && s.call.joust.state !== 'done') { setMap(false); setJoustAsk(false) } }, [s.call?.joust?.id])

	return <div class={`rtv-stage ${mode}${panel && !mini ? ' with-panel' : ''}${split && !mini ? ' split' : ''}`} ref={stage} onMouseMove={lean}>
		{mode === 'table' && round3 && <Banquet key="hall3" at={round3} room={room} />}
		{!mini && <Air key={'g' + group} world={world} mood={mood} lamps={lamps} table={() => stage.current?.querySelector('.tbl') ?? null} />}
		{!mini && <header><div class="ti"><b>{s.room.name}</b><small title={call.transport?.kind === 'server' ? t('via media server') : t('direct, end to end')}>{s.call ? clock(now - s.call.startedAt) : ''}</small></div>{cast && <OfCast key="OnAir" of="OnAir" cast={cast} now={now} />}<Lamp s={s} all={all} /><Rail s={s} conn={conn} now={now} ready={(pulse.count.find((x) => x[0] === 'on')?.[1] ?? 0) * 2 > all.length} ask={() => setAgenda(!agenda)} />
			{absent.length > 0 && absent.length < 30 && !cast && !split && <button class="rtv-hornb" aria-label={t('Call in who is missing')} title={t('Missing: {names}', { names: absent.slice(0, 5).map((m) => m.name).join(', ') })} onClick={() => setHorn(true)}><Icon name="horn" /><i>{absent.length}</i></button>}
			<button class="rtv-viewb" data-opens aria-label={t('View')} title={t('View')} aria-expanded={views} onClick={() => { setViews(!views); setMore(false) }}><Icon name={layout} /></button></header>}
		<div class="room" ref={room} onClick={mini ? expand : undefined}>
			{mode === 'stars' && <Flow call={call} />}
			{mode === 'table' && round3 && <TableTop at={round3} title={active?.title ?? s.room.name} left={active && active.startedAt + active.minutes * 60 - now} ruled={!!sword.held}><Sword held={!!sword.held} turn={aim.current} key="sword" /></TableTop>}
			{!(board.open && !mini) && screens.map((x) => <div class="rtv-tile screen" data-tile="screen" data-name={x.name} key={'s' + x.sid}><Media stream={x.sid === conn.sid ? ownScreen : call.transport?.remotes.get(x.sid)?.screen ?? null} muted />{!mini && <Pointers call={call} owner={x.sid} me={{ sid: conn.sid, actor: s.me.id, name: s.me.name }} />}{!mini && x.sid === conn.sid && cam && <div class="infront">{call.front ? <><button class="rtv-btn s" onClick={() => call.setFront(call.front!.side === 'left' ? 'right' : 'left')}>{t('Other side')}</button><button class="rtv-btn s" onClick={() => call.setFront(null)}>{t('Step out of the picture')}</button></> : <button class="rtv-btn go s" onClick={() => call.setFront('right')}><Icon name="front" />{t('Stand in front of it')}</button>}</div>}{!mini && <span class="tip">{t('Hold the mouse button to point')}</span>}<span class="nm">{x.sid === conn.sid ? t('Your screen') : t('Screen of {name}', { name: x.name })}</span></div>)}
			{board.open && !mini && <div class="sheet"><Later lost={() => { board.hide(); toast(stale()) }} get={() => import('./boardview').then((b) => b.Board)} x={board} conn={conn} all={all} call={call} /></div>}
			{mode === 'table' && round3 && !cast && !split && <Empty at={round3} who={absent.filter((m) => !s.call?.horns.some((h) => h.uid === m.id && now - h.at < 180))} call={(id) => void callIn(conn, id)} />}
			<div class="tiles" style={mode === 'wall' ? { '--ww': `${bend.width}px` } as any : mode === 'grid' ? { '--tw': `${tw}px`, '--ar': ratio, maxWidth: `${cols * tw + (cols - 1) * 12 + 1}px` } as any : undefined}>
				{all.map((x, i) => <div key={x.sid} class={'slot' + (mode === 'focus' && x === main ? ' main' : '') + (sword.held?.to === x.sid ? ' holds' : '')} onDblClick={() => { setPin(pin === x.sid ? '' : x.sid); setLayout('focus') }} style={mode === 'stars' && sky[i] ? { left: `${sky[i].x}px`, top: `${sky[i].y}px`, width: `${sky[i].size}px` } as any : mode === 'table' && round3 ? seatStyle(round3, i) : mode === 'wall' ? { '--x': `${bend.spots[i].x}px`, '--y': `${bend.spots[i].y}px`, '--z': `${bend.spots[i].z}px`, '--turn': `${bend.spots[i].turn}deg` } as any : mode === 'mini' && x !== (main ?? all[1] ?? all[0]) ? { display: 'none' } : undefined}>
					<Tile key="tile" s={x} call={call} me={x.sid === conn.sid} pan={mode === 'table' && round3 ? Math.max(-1, Math.min(1, (round3.places[i].x / box.w - 0.5) * 2.2)) : mode === 'stars' && sky[i] ? Math.max(-1, Math.min(1, (sky[i].x / box.w - 0.5) * 2)) : mode === 'wall' ? Math.max(-1, Math.min(1, bend.spots[i].x / (box.w / 2))) : undefined} big={mode === 'focus' && x === main} /></div>)}
			</div>
		</div>
		{!mini && <>
			{cast && <><OfCast key="Cheers" of="Cheers" call={call} /><OfCast key="Curtain" of="Curtain" call={call} conn={conn} cast={cast} /><OfCast key="OnScreen" of="OnScreen" cast={cast} conn={conn} all /></>}
			<div class="over">
				<SwordBar x={sword} all={all} call={call} now={now} />
				<PulseBar p={pulse} />
				<WhisperBar call={call} all={all} />
				<Horns s={s} now={now} />
				{all.length === 1 && !split && !cast && <p class="alone">{t('Nobody else is here yet.')} <button onClick={async () => { try { await navigator.clipboard.writeText(s.room.link); toast(t('Link copied')) } catch { toast(s.room.link) } }}>{t('Copy link')}</button></p>}
				{free && <p class="free">{t('Nothing left needs you. You may leave.')} <button onClick={() => leave()}>{t('Leave quietly')}</button></p>}
				{writing && told !== s.call!.id && <p class="tell"><Icon name="quote" />{call.writeMe ? t('What is said here is being written down.') : t('Your voice is not written down.')} <button onClick={() => { setTold(s.call!.id); setPanel('said') }}>{t('Languages')}</button><button onClick={() => { call.writeMe = !call.writeMe; conn.emit(); if (!call.writeMe) toast(t('Your voice is not written down.')); setTold(s.call!.id) }}>{call.writeMe ? t('Not mine') : t('Write mine down')}</button><button onClick={() => setTold(s.call!.id)}>{t('Fine')}</button></p>}
				{s.call?.quests && awayQ && !group && <p class="tell"><Icon name="banner" />{t('The banners are still hanging.')} <button onClick={() => setAwayQ(false)}>{t('Have a look')}</button></p>}
				{s.call?.knight && s.call.knight.state !== 'done' && awayK === s.call.knight.id && !group && <p class="tell"><Icon name="knight" />{t('The black knight is still waiting for answers.')} <button onClick={() => setAwayK(0)}>{t('Back to him')}</button></p>}
				{s.call?.joust && s.call.joust.state !== 'done' && awayJ === s.call.joust.id && !group && <p class="tell"><Icon name="joust" />{t('The joust is still open.')} <button onClick={() => setAwayJ(0)}>{t('Back to it')}</button></p>}
				{s.call?.seal && awayS === s.call.seal.id && !group && <p class="tell"><Icon name="seal" />{t('A decision is still waiting for its seal.')} <button onClick={() => setAwayS(0)}>{t('Back to it')}</button></p>}
				{mirrorUp && awayM === glass!.id && !group && <p class="tell"><Icon name="mirror" />{t('The mirror is still up.')} <button onClick={() => setAwayM(0)}>{t('Look into it')}</button></p>}
				{s.promises > 0 && conn.member && !group && !split && !cast && s.call && !s.call.quests && toldQ !== s.call.id && now - s.call.startedAt < 900 && <p class="tell"><Icon name="banner" />{n('%n promise from an earlier meeting is waiting.', '%n promises from earlier meetings are waiting.', s.promises)} <button onClick={() => { setToldQ(s.call!.id); void attempt(() => conn.act('POST', '/quests', { on: true })) }}>{t('Look together')}</button><button onClick={() => setToldQ(s.call!.id)}>{t('Not now')}</button></p>}
				{ripe && conn.member && !group && !split && !cast && !wellOn && <p class="tell"><Icon name="well" /><span>{t('The day has come. Did it come true?')} <b dir="auto">{ripe.body.slice(0, 90)}</b></span> <button onClick={() => { laid.current.add(ripe.id); setWellOn(ripe.id) }}>{t('Look into the well')}</button><button onClick={() => { laid.current.add(ripe.id); conn.emit() }}>{t('Not now')}</button></p>}
				{mapFrom && !map && !split && <p class="tell"><Icon name="realm" />{t('{name} shows you the map of this meeting.', { name: mapFrom })} <button onClick={() => { setMapFrom(''); setMap(true) }}>{t('Have a look')}</button><button onClick={() => setMapFrom('')}>{t('Not now')}</button></p>}
				{call.place && <p class="tell"><Icon name="world" />{t('{name} invites everyone to: {place}', { name: all.find((x) => x.sid === call.place!.from)?.name ?? '', place: backName[call.place.back]() })} <button onClick={() => { const b = call.place!.back; call.place = null; call.setLook({ ...loadLook(), back: b }); if (!cam) toast(t('Your camera stays off. This is how you appear once you switch it on.')) }}>{t('Come along')}</button><button onClick={() => { call.place = null; conn.emit() }}>{t('Stay here')}</button></p>}
				{call.problem && <p class="bad" role="alert">{problem[call.problem]}</p>}
				{call.saving && <p>{t('Saving the recording to your files …')}</p>}
				{waiting.length > 0 && conn.moderator && waiting.map((g) => <p key={g.sid}>{t('{name} is waiting outside', { name: g.name })} <button onClick={() => attempt(() => conn.act('POST', '/admit', { sid: g.sid, yes: true }))}>{t('Let in')}</button></p>)}
			</div>
			<GroupBar conn={conn} s={s} call={call} mine={group} now={now} open={() => setPanel('groups')} />
			<CatchUp s={s} call={call} conn={conn} />
			<Vow call={call} conn={conn} s={s} />
			{!group && <><ChairOffer x={chair} s={s} all={all} conn={conn} /><ChairSpeaks x={chair} call={call} conn={conn} s={s} member={conn.member} /></>}
			{!mini && <Merlin x={merlin} conn={conn} s={s} />}{merlin.asking && <AskMerlin conn={conn} close={merlin.shut} on={merlin.on} listen={merlin.listen} show={merlin.show} />}
			<Grail s={s} conn={conn} call={call} group={group} leave={leave} editing={goal} edit={setGoal} /><SealRite s={s} conn={conn} group={group} away={awayS} setAway={setAwayS} />
			{s.call?.joust && <Later get={() => import('./joust').then((m) => m.JoustRite)} s={s} conn={conn} group={group} away={awayJ} setAway={setAwayJ} />}{joustAsk && <Later get={() => import('./joust').then((m) => m.JoustAsk)} conn={conn} close={() => setJoustAsk(false)} />}
			{s.call?.knight && <Later get={() => import('./knight').then((m) => m.KnightRite)} s={s} conn={conn} group={group} away={awayK} setAway={setAwayK} />}{knightAsk && <Later get={() => import('./knight').then((m) => m.KnightAsk)} s={s} conn={conn} close={() => setKnightAsk(false)} />}
			{dig && <Later get={() => import('./well').then((m) => m.Dig)} conn={conn} close={() => setDig(false)} />}{wellAt && <Later get={() => import('./well').then((m) => m.Well)} m={wellAt} conn={conn} close={() => setWellOn(0)} />}
			{glass && <Later get={() => import('./mirror').then((m) => m.MirrorRite)} s={s} conn={conn} call={call} all={all} group={group} away={awayM} setAway={setAwayM} />}{mirrorAsk && <Later get={() => import('./mirror').then((m) => m.MirrorAsk)} s={s} conn={conn} call={call} all={all} close={() => setMirrorAsk(false)} />}
			{s.call?.quests && <Later get={() => import('./quests').then((m) => m.QuestHall)} s={s} conn={conn} group={group} away={awayQ} setAway={setAwayQ} />}
			{map && <Later get={() => import('./realm').then((m) => m.Realm)} s={s} conn={conn} call={call} close={() => setMap(false)} />}
			<Sky s={s} conn={conn} leave={leave} />{skyAsk && <SkyAsk conn={conn} close={() => setSkyAsk(false)} />}{horn && <HornCall s={s} conn={conn} close={() => setHorn(false)} />}
			{!group && <><Ravens s={s} conn={conn} chairs={false} />{conn.member && <RavenHome s={s} conn={conn} />}</>}{raven && <RavenAsk s={s} conn={conn} close={() => setRaven(false)} leaving sent={() => leave()} />}
			<TimeUp s={s} conn={conn} now={now} />
			{polling && <PollAsk ask={poll.ask} close={() => setPolling(false)} />}
			{poll.p && !polling && !gauge.g && !asking && !board.open && <PollView x={poll} conn={conn} all={all} />}
			{agenda && <Agenda s={s} conn={conn} close={() => setAgenda(false)} />}
			{again && <Again call={call} all={all} close={() => setAgain(false)} />}
			{asking && <GaugeAsk ask={(q, a, b) => gauge.ask(q, a, b, s.me.name)} close={() => setAsking(false)} />}
			{gauge.g && !asking && <GaugeView x={gauge} conn={conn} all={all} />}
			<SilentRound conn={conn} s={s} open={ask} close={() => setAsk(false)} />
			{writing && caps && panel !== 'said' && <section class="rtv-caps" aria-label={t('Captions')}>
				<div class="lines" aria-live="polite">{said.slice(-2).map((l) => { const x = reading(l), who = all.find((p) => ('sid' in l ? p.sid === l.sid : p.name === l.name)); return <p key={l.key} class={(l.end ? '' : 'now') + (who && interpreter.speaks === who.sid ? ' aloud' : '')}><Avatar id={who?.actor ?? ''} name={l.name} size={34} /><b>{l.name}</b><span dir="auto" class={s.speech.ai ? 'ask' : ''} title={s.speech.ai ? t('Touch a word to have it explained') : undefined} onClick={(e) => { const word = s.speech.ai ? wordAt(e) : ''; if (word) setRune({ word, body: x || l.body }) }}>{tail(x || l.body).split(' ').map((w, i) => <i key={i} style={{ '--i': i % 6 } as any}>{w} </i>)}</span>{x && <small dir="auto">{tail(l.body)}</small>}</p> })}
					{said.length === 0 && (call.writeMe && mic ? <p class="ear" data-voice={conn.sid}><em /><em /><em /><em /><em />{s.speech.waiting ? t('Being written down …') : t('Listening')}</p> : <p class="ear">{t('What is said appears here.')}</p>)}</div>
				{follow && hint && <small class="hint">{hint}</small>}
				<div class="how"><div class="pick">{canTranslate(s.speech) && <div class="rtv-seg dark" role="radiogroup" aria-label={t('How do you want to follow?')}>{([['', 'quote', t('Original'), t('Captions as they were said')], ['read', 'lang', t('Translated'), t('Only captions, in your language')], ...(canSpeak() || s.speech.say?.length ? [['voice', 'ear', t('Read aloud'), t('Captions in your language, and a voice that reads them to you')]] : [])] as string[][]).map(([k, ic, l, tip]) => <button key={k} role="radio" aria-checked={follow === k} title={tip} onClick={() => choose(k)}><Icon name={ic} />{l}</button>)}</div>}
					<button class="rtv-ib" aria-label={t('Close the captions')} title={t('Close the captions')} onClick={() => setCaps(false)}><Icon name="x" /></button></div>
					{follow && <label><span>{t('into')}</span><select aria-label={t('I read')} value={tongue.read} onChange={(e) => readIn(e.currentTarget.value)}>{languages().map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select></label>}{follow === 'voice' && <VoicePick to={tongue.read} voice={interpreter} has={s.speech.say ?? []} />}</div></section>}
			{moments.length > 0 && !panel && !kind && !merlin.hit && !board.open && <div class={'rtv-last ' + moments[moments.length - 1].kind} key={moments[moments.length - 1].id}><Icon name={kindOf(moments[moments.length - 1].kind).icon} /><span><small>{kindOf(moments[moments.length - 1].kind).label}</small>{moments[moments.length - 1].body}{moments[moments.length - 1].kind === 'decision' && !moments[moments.length - 1].sealed && conn.member && !split && all.length > 1 && !s.call?.seal && <button class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', '/seal', { id: moments[moments.length - 1].id }))}><Icon name="seal" />{t('Seal it together')}</button>}</span></div>}
			{kind && <div class="rtv-mark"><button class="rtv-ib x" aria-label={t('Close')} onClick={() => setKind('')}><Icon name="x" /></button><Marker conn={conn} s={s} kind={kind} setKind={setKind} /></div>}
			{faces && <div class="rtv-faces"><div class="em">{REACT.map((e) => <button key={e} onClick={() => call.react(e)}>{e}</button>)}</div>{all.length > 2 && <PulseAsk p={pulse} done={() => setFaces(false)} />}</div>}
			{views && <Views views={VIEWS()} at={layout} pick={setLayout} world={world} setWorld={(w) => { setWorld(w); saveWorld(w) }} worldName={worldName} close={() => setViews(false)} also={[
				{ icon: 'focus', label: t('Full screen'), hint: '', run: () => { document.fullscreenElement ? document.exitFullscreen() : stage.current?.requestFullscreen().catch(() => {}) } },
				canFloat() && { icon: 'float', label: t('Small window above everything'), hint: '', run: () => float.open() },
				{ icon: 'small', label: t('Make it small'), hint: '', run: expand }]} />}
			{rune && <Rune conn={conn} ask={rune} close={() => setRune(null)} />}
			{bridge && <Later get={() => import('./babel').then((b) => b.Babel)} call={call} conn={conn} s={s} voice={interpreter} pair={bridge} setPair={setBridge} close={closeBridge} facing={facing} setFacing={setFacing} />}
			{more && <Tools tab={tab} setTab={setTab} close={() => setMore(false)} pages={{
				group: [
					{ icon: 'board', label: t('Board'), hint: t('Draw and stick notes together.'), run: () => board.show() },
					{ icon: 'poll', label: t('Poll'), hint: t('Ask something and see the votes come in.'), off: !!poll.p && !poll.p.end, run: () => setPolling(true) },
					{ icon: 'question', label: cast ? t('Questions and audience') : t('Questions from the room'), hint: t('Collect questions; the most wanted come first.'), badge: cast ? pending : qs.open, run: () => setPanel('qs') },
					(conn.moderator || split) && !cast && { icon: 'groups', label: t('Groups'), hint: t('Split up for a while and come back together.'), run: () => setPanel('groups') },
					all.length > 1 && { icon: 'sword', label: t('The sword goes round'), hint: t('Whoever holds it has the word and passes it on.'), off: !!sword.held, run: () => { sword.start(); if (layout === 'grid') setLayout('table') } },
					conn.member && !group && !split && all.length > 1 && { icon: 'joust', label: t('Joust'), hint: t('Two proposals, reasons without names, and one winner.'), off: !!s.call?.joust && s.call.joust.state !== 'done', run: () => setJoustAsk(true) },
					conn.member && !group && !split && all.length > 1 && { icon: 'mirror', label: t('The mirror'), hint: t('Do you all mean the same? Everybody writes unseen, and you see where it differs.'), off: mirrorUp, run: () => setMirrorAsk(true) },
					conn.member && !group && !split && s.realm.can && { icon: 'knight', label: t('The black knight'), hint: t('He looks for the weak points of a decision. Can you answer him?'), off: !!s.call?.knight && s.call.knight.state !== 'done', run: () => setKnightAsk(true) },
					conn.member && !group && !split && (s.promises > 0 || !!s.call?.quests) && { icon: 'banner', label: t('What became of it?'), hint: t('The promises of earlier meetings, one banner each.'), badge: s.promises, off: !!s.call?.quests && !awayQ, run: () => { if (s.call?.quests) setAwayQ(false); else void attempt(() => conn.act('POST', '/quests', { on: true })) } },
					conn.member && !group && !cast && { icon: 'well', label: t('The well'), hint: t('Everybody says in secret whether it will work. One day the coins rise.'), run: () => setDig(true) },
					{ icon: 'gauge', label: t('Barometer'), hint: t('Everybody shows where they stand, between two ends.'), off: !!gauge.g, run: () => setAsking(true) },
					{ icon: 'round', label: t('Silent round'), hint: t('All write at the same time, then all answers appear at once.'), run: () => setAsk(true) },
					conn.member && { icon: 'horn', label: t('Blow the horn'), hint: t('Call in somebody who is missing.'), badge: absent.length, run: () => setHorn(true) }],
				you: [
					{ icon: 'look', label: t('Background and filters'), hint: t('Another place, better light, a filter. Key B.'), run: () => setPanel('look') },
					!group && (writing || (conn.member && s.speech.can)) && { icon: 'lang', label: t('Captions and translation'), hint: t('To read only, or read aloud to you as well.'), run: () => { setCaps(true); if (panel === 'said') setPanel(''); if (!writing) turn(true) } },
					!group && !cast && (writing || (conn.member && s.speech.can)) && canTranslate(s.speech) && { icon: 'bridge', label: t('Bridge of languages'), hint: t('Two people, two languages, one phone between you.'), run: openBridge },
					{ icon: 'again', label: t('What was that?'), hint: t('You missed something? Hear what was just said once more, only for you. Key R.'), run: () => setAgain(true) },
					!!s.speech.ai && conn.member && { icon: 'spark', label: t('Ask the AI'), hint: t('What did I miss, what was agreed, who said what.'), run: () => setPanel('said') },
					conn.member && { icon: 'orb', label: t('Ask Merlin'), hint: t('What was decided in earlier meetings.'), run: () => merlin.open() },
					conn.member && !cast && !group && s.room.kind !== 'direct' && { icon: 'raven', label: t('Leave my raven here'), hint: t('Go and do something else. It calls you when they need you.'), run: () => setRaven(true) },
					writing && { icon: 'mic', crossed: !call.writeMe, label: call.writeMe ? t('Leave my voice out') : t('Write my voice down'), hint: t('Only what you say, for the rest of this call.'), run: () => { call.writeMe = !call.writeMe; conn.emit() } },
					{ icon: 'bell', crossed: !cuesOn(), label: cuesOn() ? t('Switch the sounds off') : t('Switch the sounds on'), hint: t('A knock when somebody raises a hand, a bell when somebody comes or goes.'), run: () => { setCues(!cuesOn()); conn.emit() } }],
				meet: [
					{ icon: 'decide', label: t('Write it down'), hint: t('A decision (D), a task (T), a question (Q) or a note (N).'), run: () => setKind('decision') },
					!split && { icon: 'realm', label: t('Map of the realm'), hint: t('What you talk about rises as a landscape.'), run: () => { setMapFrom(''); setMap(true) } },
					{ icon: 'clock', label: t('Topics and time'), hint: t('What is still to come, and how many minutes it gets.'), run: () => setAgenda(true) },
					conn.member && !group && { icon: 'grail', label: t('Goal of the meeting'), hint: t('A grail that fills as you get there.'), run: () => setGoal(true) },
					conn.member && (call.recorder || tape.other ? { icon: 'rec', label: tape.other ? t('Stop recording this call') : t('Stop recording'), hint: tape.other ? t('What was recorded so far is kept.') : t('The recording is then saved to your files.'), run: tape.stop } : { icon: 'rec', label: t('Record to my files'), hint: t('Picture and sound. Everybody sees that you record.'), run: () => { call.record() } }),
					writing ? { icon: 'quote', label: t('Show the transcript'), hint: t('Every sentence, with the name of who said it.'), run: () => setPanel('said') } : conn.member && { icon: 'quote', label: t('Write down what is said'), off: !s.speech.can, hint: s.speech.can ? t('A transcript for all, and meeting notes at the end.') : t('Needs speech recognition on this Nextcloud, for example the app Local Whisper.'), run: () => { turn(true) } },
					writing && conn.member && { icon: 'x', label: t('Stop the transcript'), hint: t('What was written so far stays.'), run: () => { turn(false) } },
					conn.member && !cast && !split && { icon: 'lantern', label: t('Lanterns'), hint: t('End together: one thought from everybody.'), off: s.rounds.some((r) => r.state === 'open'), run: () => setSkyAsk(true) },
					conn.moderator && !split && { icon: 'cast', label: cast ? t('Back to an ordinary meeting') : t('Make it a livestream'), hint: cast ? t('Then everybody in the audience can speak.') : t('Those here now speak, everybody else watches and asks.'), run: () => { attempt(() => conn.act('POST', '/cast', { on: !cast })) } },
					conn.moderator && { icon: 'mic', crossed: true, label: t('Mute everyone else'), hint: t('Each of them can switch their microphone on again.'), run: () => { call.muteAll(); toast(t('Everyone else is muted')) } },
					conn.moderator && { icon: 'leave', bad: true, label: t('End for everyone'), hint: t('Closes the call for all who are in it.'), run: () => leave(true) }],
			}} />}
			<footer>
				<div class="grp"><B icon="mic" off={!mic} label={mic ? t('Mute (M)') : t('Unmute (M), hold space to talk')} click={() => call.setMic(!mic)} cls="voice" /><B icon="cam" off={!cam} label={cam ? t('Camera off (V)') : t('Camera on (V)')} click={() => call.setCam(!cam)} />{!!navigator.mediaDevices?.getDisplayMedia && <B icon="screen" on={!!call.screen} label={call.screen ? t('Stop sharing') : t('Share your screen')} click={() => call.setScreen(!call.screen)} />}</div>
				<div class="grp"><B icon="hand" on={!!conn.live.hand} label={t('Raise hand (H). Whoever spoke least comes first.')} click={() => call.hand(!conn.live.hand)} badge={conn.live.hand && mine.queue ? mine.queue : 0} /><B icon="smile" on={faces} label={t('React')} click={() => { setFaces(!faces); setMore(false) }} /></div>
				<div class="grp">{writing && <B cls="big-only" icon="quote" on={caps} label={caps ? t('Hide the captions') : t('Show the captions')} click={() => setCaps(!caps)} />}<B icon="chat" on={SIDE.includes(panel)} label={t('Chat, meeting notes and people (C)')} click={side} badge={SIDE.includes(panel) ? 0 : waiting.length + unread + (cast ? pending : 0)} /><button class={'rtv-round-b' + (more ? ' on' : '')} data-opens aria-label={t('More')} title={t('More')} aria-expanded={more} onClick={() => { setMore(!more); setFaces(false); setViews(false) }}><Icon name="more" /></button></div>
				<button class="rtv-round-b hang" aria-label={t('Leave')} title={t('Leave')} onClick={() => leave()}><Icon name="leave" /></button>
			</footer>
			{panel && <aside class="rtv-panel"><header>{SIDE.includes(panel) ? <div class="rtv-ptabs" role="tablist">{([['chat', t('Chat'), unread], ['minutes', t('Meeting notes'), 0], ['people', t('People'), waiting.length], ...(writing || panel === 'said' ? [['said', t('Transcript'), 0]] : []), ...(cast || panel === 'qs' || qs.open ? [['qs', cast ? t('Livestream') : t('Questions'), cast ? pending : qs.open]] : [])] as [typeof panel, string, number][]).map(([k, l, b]) => <button key={k} role="tab" aria-selected={panel === k} onClick={() => setPanel(k)}>{l}{b > 0 && panel !== k && <i class="dot">{b}</i>}</button>)}</div> : <h2>{panel === 'chat' ? t('Chat') : panel === 'minutes' ? t('Meeting notes') : panel === 'said' ? t('Transcript') : panel === 'groups' ? t('Groups') : panel === 'look' ? t('How you appear') : panel === 'qs' ? cast ? t('Livestream') : t('Questions from the room') : t('People')}</h2>}<button class="rtv-ib" aria-label={t('Close')} onClick={() => setPanel('')}><Icon name="x" /></button></header>{panel === 'look' ? <Looks look={loadLook()} cam={call.cam} set={(l) => { call.setLook(l); if (!cam) toast(t('Your camera stays off. This is how you appear once you switch it on.')) }} invite={all.length > 1 ? (b) => { call.invite(b); toast(t('Everyone is invited')) } : undefined} /> : panel === 'chat' ? <Chat conn={conn} s={s} /> : panel === 'minutes' ? <Minutes conn={conn} s={s} /> : panel === 'said' ? <Transcript conn={conn} s={s} live={call} /> : panel === 'qs' && cast ? <OfCast key="CastPanel" of="CastPanel" conn={conn} cast={cast} call={call} /> : panel === 'qs' ? <Questions x={qs} conn={conn} all={all} /> : panel === 'groups' ? <Groups conn={conn} s={s} all={inside} /> : <People conn={conn} s={s} />}</aside>}
		</>}
		{float.win && <Float win={float.win}><div class="fl">{[...screens.map((x) => ({ x, st: x.sid === conn.sid ? ownScreen : call.transport?.remotes.get(x.sid)?.screen ?? null, sc: true })), ...all.filter((x) => x.sid !== conn.sid).sort((a, b) => +(b.sid === call.speaking) - +(a.sid === call.speaking)).map((x) => ({ x, st: call.transport?.remotes.get(x.sid)?.cam ?? null, sc: false }))].slice(0, 4).map(({ x, st, sc }) => <div ref={sc ? undefined : (el) => { call.watch(x.sid, 'float', el ? x.cam ? 300 : 0 : null) }} key={(sc ? 's' : '') + x.sid} class={'ft' + (sc ? ' sc' : '') + (call.speaking === x.sid ? ' speaks' : '')}><Media stream={st} muted hidden={!sc && !x.cam} />{!sc && !x.cam && <Avatar id={x.actor} name={x.name} size={64} />}<span>{x.name}</span></div>)}{all.length === 1 && <p>{t('Nobody else is here yet.')}</p>}</div>
			{said.length > 0 && caps && <p class="cap"><b>{said[said.length - 1].name}</b> {tail(reading(said[said.length - 1]) || said[said.length - 1].body)}</p>}
			<div class="fc_"><B icon="mic" off={!mic} label={t('Microphone')} click={() => call.setMic(!mic)} /><B icon="cam" off={!cam} label={t('Camera')} click={() => call.setCam(!cam)} /><B icon="hand" on={!!conn.live.hand} label={t('Raise hand')} click={() => call.hand(!conn.live.hand)} /><button class="rtv-round-b hang" aria-label={t('Leave')} title={t('Leave')} onClick={() => leave()}><Icon name="leave" /></button></div></Float>}
		{mini && <div class="minibar"><button class="rtv-round-b" aria-label={t('Back to the call')} onClick={expand}><Icon name="focus" /></button><B icon="mic" off={!mic} label={t('Microphone')} click={() => call.setMic(!mic)} /><button class="rtv-round-b hang" aria-label={t('Leave')} onClick={() => leave()}><Icon name="leave" /></button></div>}
	</div>
}
