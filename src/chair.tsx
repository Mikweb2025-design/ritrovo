import { fit } from './media/fit'
import { useEffect, useRef, useState } from 'preact/hooks'
import { asker, mine as tongue } from './lang'
import type { Call } from './media/call'
import { capture, loudness } from './media/devices'
import { pieces } from './logic'
import { clock, n, t, when } from './nc'
import type { RoomConn } from './room'
import type { Chair, Film, Point, Session, State } from './types'
import { Avatar, Icon, Switch, attempt, focus, toast, useNow } from './ui'

const MAX = 90, type = (all: string[]) => all.find((x) => window.MediaRecorder && MediaRecorder.isTypeSupported(x))
export const canFilm = () => !!type(['video/webm', 'video/mp4']) && !!navigator.mediaDevices?.getUserMedia
const films = new Map<number, Promise<string>>()
/** The video, fetched once and kept for this window. */
const load = (conn: RoomConn, id: number) => {
	const old = films.get(id); if (old) return old
	if (films.size > 11) { const [k, v] = films.entries().next().value!; films.delete(k); v.then((u) => URL.revokeObjectURL(u), () => {}) }
	const p = conn.fetch(`/chairs/${id}`).then((r) => r.arrayBuffer()).then((b) => URL.createObjectURL(new Blob([b], { type: new Uint8Array(b, 0, 1)[0] === 0x1a ? 'video/webm' : 'video/mp4' })))
	p.catch(() => films.delete(id)); films.set(id, p); return p
}
const first = (name: string) => name.split(' ')[0]

interface Take { film: Blob, voice: Blob, seconds: number, url: string }

/** Films a short message: a look into the mirror, three, two, one, then up to a minute and a half. `call` lends its camera and microphone. */
function Studio({ title, name, hint, call, send, close }: { title: string, name: string, hint: string, call?: Call, send: (f: FormData) => Promise<unknown>, close: () => void }) {
	const [step, setStep] = useState<'ready' | 'count' | 'on' | 'look' | 'send'>('ready'), [count, setCount] = useState(3), [at, setAt] = useState(0), [take, setTake] = useState<Take | null>(null), [write, setWrite] = useState(true), [bad, setBad] = useState('')
	const pic = useRef<HTMLVideoElement>(null), tracks = useRef<{ mic: MediaStreamTrack, cam: MediaStreamTrack | null, own: MediaStreamTrack[] } | null>(null), rec = useRef<(() => void) | null>(null), gone = useRef(false), box = useRef<HTMLDialogElement>(null)
	useEffect(() => (pic.current ? fit(pic.current) : undefined), [step, take])
	const mirror = () => { const c = tracks.current?.cam, v = pic.current; if (v) { v.srcObject = c ? new MediaStream([c]) : null; v.play().catch(() => {}) } }
	const [blind, setBlind] = useState(false)
	useEffect(() => {
		box.current?.showModal()
		;(async () => {
			const own: MediaStreamTrack[] = []
			try {
				let mic = call?.mic?.readyState === 'live' ? call.mic.clone() : null
				if (!mic) mic = await capture('mic', call?.prefs.micId); mic.enabled = true; own.push(mic)
				let cam = call ? (call.cam?.readyState === 'live' && call.cam.enabled ? call.cam.clone() : null) : null
				if (cam) own.push(cam)
				if (!call) try { const raw = await capture('cam'); try { const { dress, loadLook } = await import('./media/look'); cam = dress(raw, loadLook()) } catch { raw.stop() } if (cam) own.push(cam) } catch { /* a voice is enough */ }
				if (gone.current) { own.forEach((x) => x.stop()); return }
				tracks.current = { mic, cam, own }; setBlind(!cam); mirror()
			} catch { own.forEach((x) => x.stop()); setBad(t('No access to the microphone.')) }
		})()
		return () => { gone.current = true; rec.current?.(); tracks.current?.own.forEach((x) => x.stop()) }
	}, [])
	useEffect(() => { if (step !== 'look') mirror() }, [step])
	useEffect(() => () => { if (take) URL.revokeObjectURL(take.url) }, [take])
	useEffect(() => { if (step !== 'count') return; if (!count) { roll(); return } const i = setTimeout(() => setCount(count - 1), 800); return () => clearTimeout(i) }, [step, count])
	const roll = () => {
		const k = tracks.current; if (!k) return
		// Without a camera there still is a picture: the name on a dark ground.
		let still = 0, cam = k.cam, ear: AudioContext | null = null
		if (!cam) {
			const c = document.createElement('canvas'), g = c.getContext('2d')!; c.width = 960; c.height = 540
			ear = new AudioContext(); const a = ear.createAnalyser(), d = new Uint8Array(256); a.fftSize = 512; ear.createMediaStreamSource(new MediaStream([k.mic])).connect(a)
			let v = 0
			const draw = () => {
				a.getByteFrequencyData(d); v = v * 0.7 + Math.min(1, d.slice(2, 60).reduce((x, y) => x + y, 0) / 58 / 130) * 0.3
				const r = g.createRadialGradient(480, 250, 40, 480, 270, 620); r.addColorStop(0, '#4c45b5'); r.addColorStop(1, '#14163a'); g.fillStyle = r; g.fillRect(0, 0, 960, 540)
				for (let n = 3; n; n--) { g.beginPath(); g.arc(480, 235, 92 + n * (10 + v * 42), 0, 7); g.fillStyle = `rgba(255,198,92,${0.2 - n * 0.045})`; g.fill() }
				g.beginPath(); g.arc(480, 235, 92, 0, 7); g.fillStyle = '#ffc65c'; g.fill()
				g.fillStyle = '#2a1a00'; g.font = '650 92px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(([...name][0] ?? '').toUpperCase(), 480, 241)
			}
			draw(); still = window.setInterval(draw, 66); cam = c.captureStream(15).getVideoTracks()[0]
		}
		const film = new MediaRecorder(new MediaStream([cam, k.mic]), { mimeType: type(['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']), videoBitsPerSecond: 1_100_000, audioBitsPerSecond: 64000 })
		const voice = new MediaRecorder(new MediaStream([k.mic]), { mimeType: type(['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']), audioBitsPerSecond: 48000 })
		const parts: Blob[][] = [[], []], begin = Date.now()
		;[film, voice].forEach((r, i) => { r.ondataavailable = (e) => { if (e.data.size) parts[i].push(e.data) } })
		const over = Promise.all([film, voice].map((r) => new Promise<void>((ok) => { r.onstop = () => ok() })))
		film.start(1000); voice.start(1000); setAt(0); setStep('on')
		const tick = window.setInterval(() => { const s = (Date.now() - begin) / 1000; setAt(s); if (s >= MAX) rec.current?.() }, 100)
		rec.current = () => { rec.current = null; clearInterval(tick); film.stop(); voice.stop() }
		over.then(() => {
			clearInterval(still); ear?.close(); if (gone.current) return
			const b = new Blob(parts[0], { type: film.mimeType.split(';')[0] }); setTake({ film: b, voice: new Blob(parts[1], { type: voice.mimeType.split(';')[0] }), seconds: Math.max(1, Math.round((Date.now() - begin) / 1000)), url: URL.createObjectURL(b) }); setStep('look')
		})
	}
	const go = async () => {
		if (!take) return
		setStep('send')
		const f = new FormData(); f.append('film', take.film, 'film'); f.append('seconds', String(take.seconds)); f.append('lang', tongue.speak || document.documentElement.lang.slice(0, 2))
		if (write) f.append('voice', take.voice, 'voice')
		if (await attempt(() => send(f))) close(); else setStep('look')
	}
	return <dialog class={'rtv-studio ' + step} ref={box} aria-label={title} onCancel={(e) => { e.preventDefault(); if (step !== 'send') close() }}>
		<header><div><h2>{title}</h2><p>{hint}</p></div><button class="rtv-ib" aria-label={t('Close')} disabled={step === 'send'} onClick={close}><Icon name="x" /></button></header>
		<div class="frame" style={{ '--p': step === 'on' ? at / MAX : 0 } as any}>
			{take && (step === 'look' || step === 'send') ? <video key="take" src={take.url} controls playsInline /> : <video key="live" ref={pic} class="mirror" muted playsInline />}
			{blind && step !== 'look' && step !== 'send' && <p class="blind"><Icon name="mic" />{t('Only your voice')}</p>}
			{step === 'count' && <b class="count" key={count}>{count || ''}</b>}
			{step === 'on' && <span class="on"><i />{clock(Math.max(0, Math.ceil(MAX - at)))}</span>}
		</div>
		{bad ? <p class="bad" role="alert">{bad}</p> : step === 'look' || step === 'send' ? <Switch on={write} set={setWrite} label={t('Write my words down as well')} hint={t('Then they can be read and translated, and they are part of the meeting notes.')} /> : null}
		<footer>
			{step === 'ready' && <button class="rtv-btn go xl" ref={focus} disabled={!!bad} onClick={() => { if (!tracks.current) return; setCount(3); setStep('count') }}><Icon name="cam" />{t('Record')}</button>}
			{step === 'count' && <button class="rtv-btn xl" onClick={() => setStep('ready')}>{t('Cancel')}</button>}
			{step === 'on' && <button class="rtv-btn stop xl" ref={focus} onClick={() => rec.current?.()}><i />{t('Done')}</button>}
			{(step === 'look' || step === 'send') && <><button class="rtv-btn" disabled={step === 'send'} onClick={() => { setTake(null); setStep('ready') }}>{t('Once more')}</button><button class="rtv-btn go xl" ref={focus} aria-busy={step === 'send'} disabled={step === 'send'} onClick={go}><Icon name="send" />{step === 'send' ? t('On its way …') : t('Send')}</button></>}
		</footer>
	</dialog>
}

/** Under a topic: for whoever can not be there. */
export function LeaveChair({ conn, p }: { conn: RoomConn, p: Point }) {
	const [open, setOpen] = useState(false)
	if (!canFilm()) return null
	return <><button class="rtv-leave" onClick={() => setOpen(true)}><span class="seat"><Icon name="chair" /></span><span><b>{t('Can’t be there? Let your chair speak')}</b><small>{t('Record up to 90 seconds. It is played when this topic comes up, and the answers come back to you.')}</small></span></button>
		{open && <Studio title={p.title} name={conn.state?.me.name ?? ''} hint={t('Say what the others should know. It is played when this topic comes up.')} close={() => setOpen(false)} send={async (f) => { await conn.act('POST', `/points/${p.id}/chair`, f); toast(t('Your chair will speak for you.')) }} />}</>
}

/** One video with what is said in it, for watching alone. */
function Watch1({ conn, f, title, close }: { conn: RoomConn, f: Film, title: string, close: () => void }) {
	const [src, setSrc] = useState(''), box = useRef<HTMLDialogElement>(null)
	useEffect(() => { box.current?.showModal(); load(conn, f.id).then(setSrc, () => { toast(t('This video is no longer there.')); close() }) }, [])
	return <dialog class="rtv-studio look" ref={box} aria-label={title} onCancel={close}><header><div><h2>{f.name}</h2><p>{title} · {when(f.at)}</p></div><button class="rtv-ib" aria-label={t('Close')} onClick={close}><Icon name="x" /></button></header>
		<div class="frame">{src ? <video src={src} controls autoplay playsInline /> : <div class="rtv-wait" />}</div>{f.body && <blockquote dir="auto">{f.body}</blockquote>}</dialog>
}

/** All chairs of a room with their answers, below the topics. */
export function Chairs({ conn, s }: { conn: RoomConn, s: State }) {
	const [f, setF] = useState<{ f: Film, title: string } | null>(null)
	if (!s.chairs.length) return null
	const title = (c: Chair) => s.points.find((p) => p.id === c.pointId)?.title ?? ''
	return <section class="rtv-chairs"><h3><Icon name="chair" />{t('Chairs that speak')}</h3><ul>{s.chairs.map((c) => <li key={c.id} class={c.playedAt ? 'played' : ''}>
		<div class="row"><button class="face" aria-label={t('Watch the video of {name}', { name: c.name })} onClick={() => setF({ f: c, title: title(c) })}><Avatar id={c.actor} name={c.name} size={44} /><i><Icon name="play" /></i></button><div><b>{title(c)}</b><small>{c.name} · {clock(c.seconds)} · {c.playedAt ? t('heard {when}', { when: when(c.playedAt) }) : t('waits for its topic')}</small></div>
			{(c.actor === s.me.id || conn.moderator) && <button class="rtv-ib" aria-label={t('Take back')} title={t('Take back')} onClick={() => attempt(() => conn.act('DELETE', `/chairs/${c.id}`))}><Icon name="trash" /></button>}</div>
		{c.answers.length > 0 && <div class="ans"><small>{n('%n answer', '%n answers', c.answers.length)}</small>{c.answers.map((a) => <button key={a.id} onClick={() => setF({ f: a, title: title(c) })}><Avatar id={a.actor} name={a.name} size={26} />{first(a.name)}<em>{clock(a.seconds)}</em></button>)}</div>}</li>)}</ul>
		{f && <Watch1 key={f.f.id} conn={conn} f={f.f} title={f.title} close={() => setF(null)} />}</section>
}

export interface Speaking { id: number, name: string, actor: string, at: number, seconds: number, body: string, lang: string, mine: boolean, run: number, since: number }

/** Which chair speaks at this moment; the same one in every window. */
export function useChair(call: Call) {
	const [now, setNow] = useState<Speaking | null>(null), [after, setAfter] = useState<Speaking | null>(null)
	const live = useRef(now), seen = useRef(0); live.current = now
	useEffect(() => {
		const off = call.on('ch', (_, d) => {
			if (d.stop) { if (live.current?.run === d.stop) { setAfter(live.current); setNow(null) } seen.current = +d.stop || 0; return }
			// It is said again and again while the video runs, so whoever comes late joins in at the right place.
			if (!(d.id > 0) || typeof d.name !== 'string' || !(d.run > 0) || d.run === seen.current) return
			seen.current = +d.run
			setAfter(null); setNow({ id: +d.id, name: d.name.slice(0, 128), actor: String(d.actor ?? '').slice(0, 64), at: +d.at || 0, seconds: Math.min(MAX + 2, +d.seconds || 1), body: String(d.body ?? '').slice(0, 4000), lang: String(d.lang ?? '').slice(0, 3), mine: false, run: +d.run, since: Date.now() - Math.max(0, Math.min(MAX, +d.pos || 0)) * 1000 })
		})
		return () => { off(); call.chair = false }
	}, [call])
	useEffect(() => {
		call.chair = !!now; if (!now?.mine) return
		const { mine, since, ...x } = now, tell = () => call.transport?.send({ k: 'ch', ...x, pos: (Date.now() - since) / 1000 })
		tell(); const i = setInterval(tell, 1500); return () => clearInterval(i)
	}, [now])
	return {
		now, after, forget: () => setAfter(null),
		start: async (c: Chair) => {
			if (live.current || !await attempt(() => call.conn.act('POST', `/chairs/${c.id}/play`))) return
			setAfter(null); setNow({ id: c.id, name: c.name, actor: c.actor, at: c.at, seconds: c.seconds, body: c.body.slice(0, 4000), lang: c.lang, mine: true, run: 1 + Math.floor(Math.random() * 1e9), since: Date.now() })
		},
		/** Ends it here, and for everybody when `all`. */
		end: (all: boolean) => { const x = live.current; if (!x) return; if (all) call.transport?.send({ k: 'ch', stop: x.run }); setAfter(x); setNow(null) },
	}
}

/** Their topic is on the table, and they left something for it. */
export function ChairOffer({ x, s, all, conn }: { x: ReturnType<typeof useChair>, s: State, all: Session[], conn: RoomConn }) {
	const active = s.points.find((p) => p.state === 'active'), here = new Set(all.map((a) => a.actor))
	const c = s.chairs.find((k) => k.pointId === active?.id && !k.playedAt && !here.has(k.actor))
	useEffect(() => { if (c) load(conn, c.id).catch(() => {}) }, [c?.id])
	if (!c || x.now) return null
	return <section class="rtv-offer" key={c.id}><span class="throne"><Icon name="chair" /><Avatar id={c.actor} name={c.name} size={46} /></span><div><small>{t('An empty chair wants to say something')}</small><b>{t('{name} on “{topic}”', { name: first(c.name), topic: active!.title })}</b></div><button class="rtv-btn go" onClick={() => x.start(c)}><Icon name="play" />{t('Let {name} speak', { name: first(c.name) })}<em>{clock(c.seconds)}</em></button></section>
}

/** Somebody who is not there speaks: in the middle of the room, in a beam of light. */
export function ChairSpeaks({ x, call, conn, s, member }: { x: ReturnType<typeof useChair>, call: Call, conn: RoomConn, s: State, member: boolean }) {
	const c = x.now, v = useRef<HTMLVideoElement>(null), [src, setSrc] = useState(''), [other, setOther] = useState(''), [at, setAt] = useState(0), [answer, setAnswer] = useState<Speaking | null>(null)
	useNow(c ? 200 : 60000)
	useEffect(() => {
		setSrc(''); setOther(''); setAt(0); if (!c) return
		let off = false
		const again = (left: number): void => { load(conn, c.id).then((u) => { if (!off) setSrc(u) }, () => { if (off) return; if (left) setTimeout(() => again(left - 1), 700); else { toast(t('This video is no longer there.')); x.end(false) } }) }
		again(4)
		const ask = asker(conn, s.speech)
		if (tongue.read && c.body && c.lang !== tongue.read && ask) ask({ key: 'ch' + c.id, id: 0, body: c.body.slice(0, 900), lang: c.lang } as any, tongue.read).then((r: any) => { if (!off) setOther(r.body ?? '') }).catch(() => {})
		// Nobody waits for a window that can not play it.
		const last = setTimeout(() => x.end(false), (c.seconds + 12) * 1000)
		return () => { off = true; clearTimeout(last) }
	}, [c?.run])
	useEffect(() => { const el = v.current; if (!el || !src) return; el.volume = loudness(); const i = setInterval(() => { setAt(el.currentTime); el.volume = loudness() }, 100); el.play().catch(() => { el.muted = true; el.play().catch(() => {}) }); return () => clearInterval(i) }, [src])
	if (answer) return <Studio call={call} name={s.me.name} title={t('Answer {name}', { name: first(answer.name) })} hint={t('Only {name} and this room can watch it.', { name: first(answer.name) })} close={() => { setAnswer(null); x.forget() }} send={async (f) => { await conn.act('POST', `/chairs/${answer.id}/answer`, f); toast(t('Your answer is on its way to {name}.', { name: first(answer.name) })) }} />
	if (!c) return x.after && member ? <section class="rtv-offer after"><span class="throne"><Icon name="chair" /><Avatar id={x.after.actor} name={x.after.name} size={46} /></span><div><small>{t('{name} would like to know what you think', { name: first(x.after.name) })}</small><b>{t('Send a short answer back')}</b></div>{canFilm() && <button class="rtv-btn go" onClick={() => setAnswer(x.after)}><Icon name="cam" />{t('Answer {name}', { name: first(x.after.name) })}</button>}<button class="rtv-ib" aria-label={t('Close')} onClick={x.forget}><Icon name="x" /></button></section> : null
	const text = pieces(other || c.body), f = Math.min(1, at / c.seconds), total = text.join('').length
	let sum = 0, line = ''
	for (const p of text) { line = p; sum += p.length; if (sum / total >= f) break }
	return <section class="rtv-speaks" role="dialog" aria-label={t('{name} speaks', { name: c.name })}>
		<div class="ray" aria-hidden="true" /><div class="floor" aria-hidden="true" />
		<div class="holo"><video ref={v} src={src || undefined} playsInline onEnded={() => x.end(false)} onLoadedMetadata={(e) => { const late = (Date.now() - c.since) / 1000; if (late > 2 && late < c.seconds - 0.5) e.currentTarget.currentTime = late }} />{!src && <Avatar id={c.actor} name={c.name} size={120} />}<span class="tag"><Icon name="chair" /><b>{c.name}</b><small>{t('recorded {when}', { when: when(c.at) })}</small></span><i class="bar" style={{ transform: `scaleX(${f})` }} /></div>
		{line && at > 0.1 && <p class="words" dir="auto" key={line}>{line}</p>}
		{(c.mine || conn.moderator) && <button class="rtv-btn s" onClick={() => x.end(true)}>{t('Stop')}</button>}
	</section>
}
