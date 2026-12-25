import { useEffect, useRef, useState } from 'preact/hooks'
import { surface } from './gl'
import type { Call } from './media/call'
import { locale, t } from './nc'
import type { RoomConn } from './room'
import type { State } from './types'
import { Avatar, Icon, Switch, attempt, explain, focus, toast } from './ui'

export interface Memory { id: number, body: string, at: number, room: string, token: string, how: 'same' | 'against', why: string, by: string, people: string[], seal?: string[], words: { actor: string, name: string, body: string, at: number } | null }
/** `from` is set when somebody else put it on the table for everybody. */
interface Hit extends Memory { from?: string }

const KEY = 'roundtable-merlin'
const listens = () => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } }
const clip = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max * 4).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '')
/** Memory reaches back over the years, so the year is told unless it is this one. */
const day = (s: number) => new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long', ...(new Date(s * 1000).getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }).format(s * 1000)
const PAUSE = 12000, REST = 40000

/** Listens along with the transcript and now and then asks the server whether all this was decided before. Every member asks for themselves. */
export function useMerlin(call: Call, conn: RoomConn, s: State, group: number) {
	const [hit, setHit] = useState<Hit | null>(null), [on, set] = useState(listens()), [asking, setAsking] = useState(false)
	const shown = useRef<number[]>([]), upTo = useRef(0), next = useRef(0), busy = useRef(false), now = useRef({ s, hit, on, group })
	now.current = { s, hit, on, group }
	useEffect(() => {
		const off = call.on('mm', (from, d) => {
			const p = conn.sessions.find((x) => x.sid === from && x.inCall), body = clip(d.body, 600)
			if (!p || (p.group ?? 0) !== now.current.group || !body) return
			setHit({ id: 0, body, at: Number.isFinite(d.at) ? Math.max(0, Math.min(conn.now(), +d.at)) : 0, room: clip(d.room, 120), token: '', how: d.how === 'against' ? 'against' : 'same', why: clip(d.why, 240), by: '', people: [], words: d.wn && d.wb ? { actor: '', name: clip(d.wn, 80), body: clip(d.wb, 320), at: 0 } : null, from: p.name })
		})
		const i = setInterval(async () => {
			const { s, hit, on, group } = now.current
			if (!on || !conn.member || group || !s.call?.transcript || hit || busy.current || document.hidden || Date.now() < next.current) return
			const fresh = s.speech.lines.filter((l) => l.id > upTo.current), size = fresh.reduce((n, l) => n + l.body.length, 0)
			if (size < 30) return
			const was = upTo.current; busy.current = true; upTo.current = Math.max(...fresh.map((l) => l.id)); next.current = Date.now() + PAUSE + Math.random() * 2500
			try {
				const r = (await conn.api('POST', '/memory', { not: shown.current.slice(-300) })).hit as Memory | null
				if (r && !now.current.hit) { shown.current.push(r.id); setHit(r) }
			} catch (e) { if ((e as any)?.key === 'later') { upTo.current = was; next.current = Date.now() + 5000 } else next.current = Date.now() + REST } finally { busy.current = false }
		}, 1500)
		return () => { off(); clearInterval(i) }
	}, [call])
	useEffect(() => { setHit(null) }, [group])
	return {
		hit, on, asking, open: () => setAsking(true), shut: () => setAsking(false),
		listen: (v: boolean) => { try { localStorage.setItem(KEY, v ? 'on' : 'off') } catch { /* for this window then */ } set(v); if (!v) setHit(null) },
		close: () => { next.current = Date.now() + REST; setHit(null) },
		show: (m: Memory) => { setAsking(false); setHit(m) },
		tell: (m: Memory) => { call.transport?.send({ k: 'mm', body: m.body.slice(0, 600), at: m.at, room: m.room.slice(0, 120), how: m.how, why: m.why, wn: m.words?.name, wb: m.words?.body }); toast(t('Now everybody sees it.')) },
	}
}

const ORB = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time, birth, storm; out vec4 o;
float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f);
	return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y), mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { return noise(p) * .53 + noise(p * 2.07 + 5.) * .29 + noise(p * 4.2 + 11.) * .18; }
void main() {
	vec2 p = (gl_FragCoord.xy / res.z - res.xy * .5) / (min(res.x, res.y) * .5); float R = .74, d = length(p);
	vec3 warm = mix(vec3(1., .74, .30), vec3(1., .30, .16), storm), cool = mix(vec3(.30, .34, 1.), vec3(.62, .10, .55), storm);
	// light around it
	float halo = exp(-max(d - R, 0.) * 9.) * smoothstep(1., .80, d) * (.42 + .10 * sin(time * 1.7) + birth * .8);
	vec3 c = warm * halo; float a = halo * .75;
	if (d < R) {
		float z = sqrt(R * R - d * d) / R; vec3 n = vec3(p / R, z), v = vec3(0.); float left = 1., speed = .16 + storm * .22 + birth * .9;
		// through the glass, front to back
		for (int i = 0; i < 14; i++) {
			float k = float(i) / 13.; vec3 q = vec3(n.xy * (.84 + .16 * k), z - 2. * z * k);
			float turn = time * speed + q.y * 1.6 + length(q.xz) * 1.2, cs = cos(turn), sn = sin(turn); vec3 w = vec3(q.x * cs - q.z * sn, q.y - time * .05, q.x * sn + q.z * cs);
			float m = fbm(w * 2.5 + fbm(w * 1.7 + time * .07) * 1.7), thick = smoothstep(.46, .80, m) * (1. - .35 * k), core = exp(-dot(q, q) * (5.5 - 3. * birth));
			vec3 lit = mix(cool, warm, smoothstep(.50, .78, m + core * .32)) * (.55 + 2.3 * core * (1. + birth * 2.));
			v += left * lit * (thick * .30 + core * .085); left *= 1. - thick * .20;
		}
		// lightning when two decisions clash
		float bolt = abs(p.x * .8 + (fbm(vec3(p.y * 4., time * 3., 2.)) - .5) * .7), when = step(.80, noise(vec3(time * 2.3, 4., 9.)));
		v += storm * when * vec3(1., .82, .66) * .012 / (bolt + .009) * z;
		float rim = pow(1. - z, 2.6); v += mix(cool, warm, .5 + .5 * n.y) * rim * .95 + vec3(.02, .02, .07);
		vec2 g = n.xy - vec2(-.38, .46); v += vec3(1., .98, .93) * (smoothstep(.27, .0, length(g * vec2(1., 1.7))) * .62 + smoothstep(.05, .0, length(n.xy - vec2(.44, -.50))) * .5);
		vec2 s = n.xy * 15.; float h = hash(vec3(floor(s), 3.)); v += warm * step(.86, h) * smoothstep(.22, 0., length(fract(s) - .5)) * (.5 + .5 * sin(time * (1. + h * 3.) + h * 50.)) * z;
		float edge = smoothstep(R, R - .018, d); v = 1. - exp(-v * 1.55); c = mix(c, v, edge); a = mix(a, 1., edge);
	}
	o = vec4(min(c, vec3(1.)), clamp(max(a, max(c.r, max(c.g, c.b)) * .9), 0., 1.));
}`

/** The ball itself. Where there is no graphics card, the style sheet paints a quiet one. */
export function Orb({ storm = false, beat = 0 }: { storm?: boolean, beat?: number }) {
	const cv = useRef<HTMLCanvasElement>(null), [flat, setFlat] = useState(false), want = useRef(storm), born = useRef(0); want.current = storm
	useEffect(() => { born.current = 1 }, [beat])
	useEffect(() => {
		let now = 0
		const x = surface(cv.current!, ORB, ({ gl, u, dt }) => { now += (+want.current - now) * Math.min(1, dt * 3); born.current *= Math.exp(-dt * 1.7); gl.uniform1f(u('storm'), now); gl.uniform1f(u('birth'), born.current) }, { fps: 40, lost: () => setFlat(true) })
		if (!x) setFlat(true)
		return () => x?.stop()
	}, [])
	return <span class={'rtv-orb' + (storm ? ' storm' : '') + (flat ? ' flat' : '')} aria-hidden="true"><canvas ref={cv} /></span>
}

const Rising = ({ text }: { text: string }) => <>{text.split(/\s+/).map((w, i) => <i key={i} style={{ '--i': Math.min(i, 40) } as any}>{w} </i>)}</>

/** The ball rises and shows what was decided back then. */
export function Merlin({ x, conn, s }: { x: ReturnType<typeof useMerlin>, conn: RoomConn, s: State }) {
	const m = x.hit, [anew, setAnew] = useState(false), [body, setBody] = useState(''), [busy, setBusy] = useState(false), [told, setTold] = useState(false), stay = useRef(false)
	useEffect(() => {
		setAnew(false); setBody(''); setTold(false); stay.current = false; if (!m) return
		const i = setTimeout(function go() { if (stay.current) return; x.close() }, m.how === 'against' ? 75000 : 45000)
		return () => clearTimeout(i)
	}, [m])
	if (!m) return null
	const storm = m.how === 'against', here = m.token === s.room.token, keep = () => { stay.current = true }
	const save = async (e: Event) => {
		e.preventDefault(); if (!body.trim() || busy) return
		setBusy(true); if (await attempt(() => conn.act('POST', `/memory/${m.id}`, { body }))) { toast(here ? t('The new decision takes the place of the old one.') : t('It is in the meeting notes.')); x.close() } setBusy(false)
	}
	return <section class={'rtv-merlin' + (storm ? ' storm' : '')} role="status" key={m.id + m.body} onPointerEnter={keep} onFocusCapture={keep} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); x.close() } }}>
		<Orb storm={storm} beat={m.id} />
		<div class="tells">
			<header><small>{m.from ? t('{name} shows a decision from an earlier meeting', { name: m.from }) : storm ? t('Merlin remembers: you decided otherwise') : t('Merlin remembers: you have decided this before')}</small><button class="rtv-ib" aria-label={t('Close')} onClick={x.close}><Icon name="x" /></button></header>
			<p class="was" dir="auto"><Rising text={m.body} /></p>
			{m.why && <p class="why" dir="auto"><b>{storm ? t('Now') : t('Why')}</b>{m.why}</p>}
			{!!m.seal?.length && <p class="sealed"><i />{t('sealed by {names}', { names: m.seal.join(', ') })}</p>}
			{m.words && <blockquote dir="auto"><Avatar id={m.words.actor} name={m.words.name} size={30} /><span><b>{m.words.name}</b> “{m.words.body}”</span></blockquote>}
			<p class="when">{m.at > 0 && day(m.at)}{m.room && !here && <> · {m.room}</>}{m.people.length > 0 && <span class="who" title={m.people.join(', ')}>{m.people.slice(0, 5).map((p) => <Avatar key={p} id={p} name={p} size={22} />)}{m.people.length > 5 && <em>+{m.people.length - 5}</em>}</span>}</p>
			{!m.from && (anew ? <form onSubmit={save}><input ref={focus} dir="auto" value={body} maxLength={2000} placeholder={t('What is decided now?')} aria-label={t('What is decided now?')} onInput={(e) => setBody(e.currentTarget.value)} /><button class="rtv-btn go" disabled={busy || !body.trim()}>{t('Save')}</button></form>
				: <footer><button class="rtv-btn go" onClick={x.close}><Icon name="check" />{t('It still stands')}</button><button class="rtv-btn" onClick={() => setAnew(true)}><Icon name="decide" />{t('Decide anew')}</button><button class="rtv-btn" disabled={told} title={here ? undefined : t('This comes from another room. The others only see it if you show it.')} onClick={() => { keep(); setTold(true); x.tell(m) }}><Icon name="people" />{told ? t('Shown') : t('Show everybody')}</button></footer>)}
			{!m.from && !here && !told && <p class="only">{t('From another room of yours. Only you see this.')}</p>}
		</div>
	</section>
}

/** Ask the ball: every decision that still stands, from all rooms one belongs to, along a thread of light. */
export function AskMerlin({ conn, close, on, listen, show }: { conn: RoomConn, close: () => void, on?: boolean, listen?: (v: boolean) => void, show?: (m: Memory) => void }) {
	const [q, setQ] = useState(''), [all, setAll] = useState<Memory[] | null>(null), [bad, setBad] = useState(''), [beat, setBeat] = useState(1), box = useRef<HTMLDialogElement>(null), field = useRef<HTMLInputElement>(null), turn = useRef(0)
	useEffect(() => { box.current?.showModal(); field.current?.focus() }, [])
	useEffect(() => {
		const my = ++turn.current
		const i = setTimeout(() => conn.api('GET', '/memory?q=' + encodeURIComponent(q.trim())).then((r) => { if (my === turn.current) { setAll(r.found); setBad(''); setBeat(my + 1) } }, (e) => { if (my === turn.current) setBad(explain(e)) }), q ? 280 : 0)
		return () => clearTimeout(i)
	}, [q])
	return <dialog class="rtv-askm" ref={box} aria-label={t('Ask Merlin')} onCancel={(e) => { e.preventDefault(); close() }} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
		<button class="rtv-ib out" aria-label={t('Close')} onClick={close}><Icon name="x" /></button>
		<div class="top"><Orb beat={beat} /><h2>{t('What did we decide about …?')}</h2>
			<input ref={field} type="search" dir="auto" value={q} maxLength={200} placeholder={t('For example: budget, colours, opening day')} aria-label={t('Search in all decisions')} onInput={(e) => setQ(e.currentTarget.value)} /></div>
		{bad ? <p class="none" role="alert">{bad}</p> : all && !all.length ? <p class="none">{q.trim() ? t('Nothing about this was decided yet.') : t('No decisions yet. They collect here by themselves, meeting after meeting.')}</p>
			: <ol aria-busy={!all}>{all?.map((m, i) => <li key={m.id} style={{ '--i': Math.min(i, 12) } as any}><small>{day(m.at)} · {m.room}</small><p dir="auto">{m.body}</p>{m.words && <q dir="auto"><b>{m.words.name}</b> {m.words.body}</q>}{show && <button class="rtv-btn s" onClick={() => show(m)}><Icon name="spark" />{t('Into the ball')}</button>}</li>)}</ol>}
		{listen && <Switch on={!!on} set={listen} label={t('Remind me during the meeting')} hint={t('While the meeting is written down, Merlin listens and speaks up when something was decided before. Everybody only sees decisions from their own rooms.')} />}
	</dialog>
}
