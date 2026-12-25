import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { cue } from './cues'
import { still, surface } from './gl'
import { useKeys } from './keys'
import type { Call } from './media/call'
import { n, t } from './nc'
import type { RoomConn } from './room'
import type { Mirror, Session, State } from './types'
import { attempt, Avatar, focus, Icon } from './ui'

/* The mirror: everybody writes down unseen what was agreed. It shows whether all of them mean the same, one piece of glass for each. */
const MOST = 10
const GLASS = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time, n, apart, mist, gold, flash; uniform float lit[${MOST}]; uniform sampler2D faces;
out vec4 o;
float h1(float x) { return fract(sin(x * 91.7 + 4.1) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * ns(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float cross2(vec2 a, vec2 b) { return a.x * b.y - a.y * b.x; }
// where the glass was hit
const vec2 K = vec2(.05, .04);
float edge(float i) { float m = mod(i, n); return 6.28318 * (i + (n > 2.5 ? .3 * (h1(m) - .5) : 0.)) / n + .62; }
float bend(float i, float r) { float m = mod(i, n); return (ns(vec2(r * 3.1, m * 9. + 2.)) - .5) * .17 * smoothstep(0., .25, r) + (ns(vec2(r * 11., m * 5.)) - .5) * .035; }
// how deep a point lies inside piece i
float inside(vec2 p, float i) {
	vec2 q = p - K; float r = length(q), a = edge(i), b = edge(i + 1.);
	vec2 A = vec2(cos(a), sin(a)), B = vec2(cos(b), sin(b));
	if (n < 1.5) return 1.;
	if (n < 2.5) { float s = dot(q, vec2(cos(edge(0.)), sin(edge(0.)))); float c = cross2(vec2(cos(edge(0.)), sin(edge(0.))), q) - bend(0., s + 3.); return i < .5 ? c : -c; }
	return min(cross2(A, q) - bend(i, r), cross2(q, B) + bend(i + 1., r));
}
vec3 hall(vec2 d) { // what silvered glass sees of the room: dark wood, warm lights
	vec3 c = mix(vec3(.07, .06, .13), vec3(.30, .19, .16), smoothstep(-.7, .9, d.y + .25 * fbm(d * 2.)));
	for (int i = 0; i < 6; i++) { float f = float(i); vec2 l = vec2(h1(f) * 2.6 - 1.3, h1(f + 20.) * 1.3 - .3); float g = length(d - l); c += vec3(1., .62, .26) * (.010 / (g * g + .012)) * (.75 + .25 * sin(time * (2. + f) + f * 9.)); }
	return c;
}
vec3 face(vec2 u, float i) { vec2 c = vec2(mod(i, 4.), floor(i / 4.)); u = clamp(u, .012, .988); return texture(faces, (c + vec2(u.x, 1. - u.y)) / vec2(4., 3.)).rgb; }
void main() {
	vec2 p = (gl_FragCoord.xy / res.z - .5 * res.xy) / (.5 * min(res.x, res.y)) * 1.24; p.x *= 1.; p.y /= 1.0;
	float r = length(p), a = atan(p.y, p.x), px = 2.5 / min(res.x, res.y);
	vec3 col = vec3(0.); float al = 0.;
	// light around it
	float halo = exp(-max(0., r - 1.16) * mix(6., 4.2, gold)) * smoothstep(1.24, 1.17, r); col += mix(vec3(.30, .34, .72), vec3(1., .66, .22), max(gold, .35)) * halo * mix(.22, .6, gold); al = halo * mix(.35, .75, gold);
	if (r < 1.02) {
		vec3 deep = vec3(.018, .016, .045) + vec3(.22, .10, .05) * smoothstep(.9, .0, r) * apart; col = deep; al = 1.;
		float size = mix(.985, .87, apart);
		for (float i = 0.; i < n; i++) {
			float b = .5 * (edge(i) + edge(i + 1.)); vec2 D = vec2(cos(b), sin(b)), c = K + D * (n < 1.5 ? 0. : n < 2.5 ? .45 : .56);
			float sway = still_(i);
			vec2 q = p / size - D * apart * (.055 + .03 * h1(i + 3.)) - vec2(0., sway * .012 * apart);
			q = rot((h1(i + 11.) - .5) * .34 * apart + sway * .01 * apart) * (q - c) + c;
			float d = min(inside(q, i), 1. - length(q));
			if (d < -.03) continue;
			float in_ = smoothstep(-px, px, d);
			float s = n < 1.5 ? 1. : n < 2.5 ? .98 : n < 3.5 ? .74 : n < 5.5 ? .62 : .52;
			vec3 f = face((q - c) / s * .5 + .5, i);
			vec2 tilt = vec2(h1(i + 5.) - .5, h1(i + 8.) - .5) * apart * 1.6;
			vec3 env = hall(q * .9 + tilt);
			float fres = .16 + .5 * pow(length(q), 5.) + .16 * apart;
			f = pow(f, vec3(.94)) * vec3(.93, .95, 1.) * .94; f = mix(f, env, fres) + env * .10;
			// a slow band of light over all pieces, broken where they are broken
			float band = q.x * .8 + q.y * .6 + dot(tilt, vec2(.7)) - (fract(time * .045) * 5. - 2.5); f += vec3(.75, .8, 1.) * .12 * exp(-band * band * 14.);
			// breath on the glass until this one has written
			float fog = mist * (1. - .93 * lit_(i)) ; float m = fbm(q * 2.6 + vec2(time * .03, i)); vec3 breath = mix(vec3(.36, .39, .56), vec3(.66, .69, .86), m) * (.8 + .25 * q.y) + env * .22; f = mix(f, breath, clamp(fog * (.72 + .34 * m), 0., .97));
			f += vec3(1., .72, .32) * mist * lit_(i) * .5 * exp(-max(d, 0.) * 26.);
			f = mix(f, f * vec3(1.12, .98, .78) + vec3(.09, .05, .01), gold);
			// ground edge of a piece: bright where it looks to the light, a little green like real glass
			float e = exp(-max(d, 0.) * 46.), side = .5 + .5 * dot(normalize(q - c + 1e-4), normalize(vec2(-.5, .85))); float open_ = smoothstep(.02, .35, apart);
			f = mix(f, mix(vec3(.20, .30, .34), vec3(.96, 1., 1.), side * side), e * .85 * open_);
			// the seam that is left while it closes, and the light in it
			float seam = exp(-max(inside(q, i), 0.) * 90.) * (n > 1.5 ? 1. : 0.); f += vec3(1., .78, .36) * seam * (flash * 1.6 + (1. - open_) * .28 * (1. - gold) * (1. - mist)); 
			col = mix(col, f, in_);
		}
		col *= 1. - .45 * smoothstep(.86, 1.02, r); // the frame throws a shadow
		col += vec3(1., .86, .6) * flash * .55 * exp(-r * 1.4);
	}
	// carved and gilded wood
	float w = (r - 1.085) / .098;
	if (abs(w) < 1.) {
		float leaf = sin(a * 24. + 2.6 * w), bead = pow(abs(sin(a * 60.)), 3.), k = 1. - w * w;
		float h = k * .8 + .20 * leaf * smoothstep(.75, .1, abs(w)) + .12 * bead * smoothstep(.12, .0, abs(abs(w) - .84));
		vec2 out_ = p / r, al_ = vec2(-out_.y, out_.x); float slope = -2. * w * .9, run = .75 * cos(a * 24. + 2.6 * w) * smoothstep(.75, .1, abs(w));
		vec3 N = normalize(vec3(-out_ * slope * -1. * 1.1 - al_ * run * .55, 1.)), L = normalize(vec3(-.45, .8, .75)); float dif = max(dot(N, L), 0.), sp = pow(max(dot(reflect(-L, N), vec3(0, 0, 1)), 0.), 22.);
		float worn = fbm(p * 14.); vec3 g = mix(vec3(.26, .12, .035), vec3(.98, .70, .27), dif * (.62 + .5 * h)); g = mix(g, vec3(.30, .11, .06), smoothstep(.62, .85, worn) * .5); g += vec3(1., .88, .6) * sp * .75 + hall(N.xy * 1.4) * .22; g *= mix(1., 1.28, gold) * (.55 + .5 * h);
		float in_ = smoothstep(1., .96, abs(w)); col = mix(col, g, in_); al = mix(al, 1., in_);
	}
	col += (h2(gl_FragCoord.xy + time) - .5) * .012 * al;
	o = vec4(max(col, 0.), al);
}`.replace(/still_\(i\)/g, 'sin(time * (.5 + .3 * h1(i)) + i * 2.)').replace(/lit_\(i\)/g, 'lit[int(i)]')

export interface Seat { id: string, name: string, sid: string }
/** One surface with the faces of all, twelve little squares. */
function useFaces(seats: Seat[], call: Call, conn: RoomConn) {
	const cv = useMemo(() => { const c = document.createElement('canvas'); c.width = 768; c.height = 576; return c }, [])
	const vids = useRef(new Map<string, HTMLVideoElement>()), pics = useRef(new Map<string, HTMLImageElement>()), now = useRef(seats); now.current = seats
	useEffect(() => () => { vids.current.forEach((v) => { v.srcObject = null }) }, [])
	return { cv, draw: () => {
		const g = cv.getContext('2d')!
		now.current.slice(0, MOST).forEach((p, i) => {
			const x = (i % 4) * 192, y = Math.floor(i / 4) * 192, me = p.sid === conn.sid, s = conn.sessions.find((o) => o.sid === p.sid)
			const track = me ? (call.cam?.enabled ? call.cam : null) : s?.cam ? call.transport?.remotes.get(p.sid)?.cam.getVideoTracks()[0] ?? null : null
			let v = vids.current.get(p.id)
			if (track && (v?.srcObject as MediaStream | null)?.getTracks()[0] !== track) { v ??= document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = new MediaStream([track]); v.play().catch(() => {}); vids.current.set(p.id, v) }
			g.save(); g.beginPath(); g.rect(x, y, 192, 192); g.clip()
			if (track && v && v.readyState > 1 && v.videoWidth) {
				const side = Math.min(v.videoWidth, v.videoHeight)
				if (me) { g.translate(x * 2 + 192, 0); g.scale(-1, 1) } // one knows oneself mirrored
				g.drawImage(v, (v.videoWidth - side) / 2, (v.videoHeight - side) / 2, side, side, x, y, 192, 192)
			} else {
				const hue = [...p.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7), f = g.createRadialGradient(x + 96, y + 70, 10, x + 96, y + 96, 150); f.addColorStop(0, `hsl(${hue} 38% 46%)`); f.addColorStop(1, `hsl(${hue} 44% 16%)`); g.fillStyle = f; g.fillRect(x, y, 192, 192)
				let img = pics.current.get(p.id); if (!img && s && !/^guest/.test(p.id) && s.actor === p.id && conn.state?.members.some((m) => m.id === p.id)) { img = new Image(); img.src = `${(window as any).OC?.webroot ?? ''}/index.php/avatar/${encodeURIComponent(p.id)}/512`; pics.current.set(p.id, img) }
				if (img?.complete && img.naturalWidth) g.drawImage(img, x, y, 192, 192)
				else { g.fillStyle = '#fff'; g.font = '600 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText([...p.name][0]?.toUpperCase() ?? '?', x + 96, y + 100) }
			}
			g.restore()
		})
	} }
}

/** `apart`: 0 is one mirror, 1 lies in pieces. */
function Pane({ seats, ready, apart, mist, gold, call, conn }: { seats: Seat[], ready: string[], apart: number, mist: number, gold: number, call: Call, conn: RoomConn }) {
	const cv = useRef<HTMLCanvasElement>(null), [flat, setFlat] = useState(false), want = useRef({ apart: 0, mist: 1, gold: 0 }), lit = useRef<number[]>([]), flash = useRef(0), was = useRef(apart), brush = useRef<ReturnType<typeof surface>>(null), faces = useFaces(seats, call, conn)
	want.current = { apart, mist, gold }; lit.current = seats.slice(0, MOST).map((p) => +ready.includes(p.id)); const count = useRef(1); count.current = Math.max(1, Math.min(MOST, seats.length))
	useEffect(() => { if (Math.abs(apart - was.current) > .05) flash.current = 1; was.current = apart }, [apart])
	useEffect(() => { if (still()) brush.current?.wake() })
	useEffect(() => {
		const small = matchMedia('(pointer: coarse)').matches || innerWidth < 800, at: Record<string, number> = { apart: 0, mist: 1, gold: 0 }, on = new Float32Array(MOST); let tex: WebGLTexture | null = null, drawn = -1
		const x = brush.current = surface(cv.current!, GLASS, ({ gl, u, dt, time }) => {
			if (!tex) { tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v) }
			if (time - drawn > (small ? .12 : .066)) { drawn = time; faces.draw(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, faces.cv) }
			for (const [k, v] of Object.entries(want.current)) { at[k] = still() ? v : at[k] + (v - at[k]) * Math.min(1, dt * (k === 'apart' ? (v > at[k] ? 7 : 2) : 2.4)); gl.uniform1f(u(k), at[k]) }
			for (let i = 0; i < MOST; i++) on[i] += ((lit.current[i] ?? 0) - on[i]) * (still() ? 1 : Math.min(1, dt * 2.5))
			flash.current = still() ? 0 : Math.max(0, flash.current - dt * 1.3)
			gl.uniform1fv(u('lit[0]') ?? u('lit'), on); gl.uniform1f(u('flash'), flash.current); gl.uniform1f(u('n'), count.current); gl.uniform1i(u('faces'), 0)
		}, { fps: small ? 24 : 30, calm: true, lost: () => setFlat(true), scale: () => (small ? 1 : Math.min(1.4, devicePixelRatio || 1)) })
		if (!x) setFlat(true)
		return () => x?.stop()
	}, [])
	return <div class={'figure glass' + (flat ? ' flat' : '') + (gold ? ' whole' : '')} aria-hidden="true">{flat ? <div class="oval">{seats.slice(0, MOST).map((p) => <Avatar key={p.id} id={p.id} name={p.name} size={64} />)}</div> : <canvas ref={cv} />}</div>
}

const coarse = () => matchMedia('(pointer: coarse)').matches
/** Everybody at the table once, however many windows they have open. */
const seated = (all: Session[]) => [...new Map(all.map((x) => [x.actor, { id: x.actor, name: x.name, sid: x.sid }])).values()].sort((a, b) => (a.id < b.id ? -1 : 1))

export function MirrorAsk({ s, conn, call, all, close }: { s: State, conn: RoomConn, call: Call, all: Session[], close: () => void }) {
	const [text, setText] = useState(''), [busy, setBusy] = useState(false), made = s.moments.filter((m) => m.kind === 'decision' && m.callId === s.call?.id && !m.replaced).slice(-4), form = useRef<HTMLFormElement>(null); useKeys(form)
	const go = async (body: Record<string, unknown>) => { if (busy) return; setBusy(true); if (await attempt(() => conn.act('POST', '/mirror', body))) close(); else setBusy(false) }
	return <form ref={form} class="rtv-knight rtv-mirror ask" aria-label={t('The mirror')} onSubmit={(e) => { e.preventDefault(); if (text.trim()) void go({ body: text.trim() }) }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}>
		<button type="button" class="rtv-ib out" aria-label={t('Close')} onClick={close}><Icon name="x" /></button>
		<Pane seats={seated(all)} ready={seated(all).map((p) => p.id)} apart={0} mist={0} gold={0} call={call} conn={conn} />
		<div class="deed"><h2>{t('Do you all mean the same?')}</h2><p class="tip">{t('Everybody writes down what was agreed, without seeing the others. The mirror then shows where your versions differ, before somebody does the wrong thing.')}</p>
			{made.length > 0 && <div class="made">{made.map((m) => <button type="button" key={m.id} dir="auto" disabled={busy} onClick={() => go({ moment: m.id })}><Icon name="decide" />{m.body}</button>)}</div>}
			<div class="row"><input ref={coarse() ? undefined : focus} enterKeyHint="go" dir="auto" value={text} maxLength={300} placeholder={t('What was it about?')} aria-label={t('What was it about?')} onInput={(e) => setText(e.currentTarget.value)} /><button class="rtv-btn go" disabled={!text.trim() || busy}>{t('Hold up the mirror')}</button></div></div>
	</form>
}

/** What is typed but not sent yet, for each mirror: it survives being put aside. */
const drafts = new Map<number, string>()
function Write({ m, conn, here }: { m: Mirror, conn: RoomConn, here: number }) {
	const [text, setText] = useState(drafts.get(m.id) ?? m.mine ?? ''), [busy, setBusy] = useState(false), [left, setLeft] = useState(() => Math.max(0, Math.ceil(m.endsAt - conn.now()))), draft = useRef(''), sent = useRef(m.mine ?? ''), turned = useRef(false); draft.current = text.trim(); drafts.set(m.id, text)
	const put = async () => { const x = draft.current; if (!x || busy) return; setBusy(true); if (await attempt(() => conn.act('POST', `/mirror/${m.id}`, { text: x }))) sent.current = x; setBusy(false) }
	useEffect(() => {
		let ended = false; const lag = 1500 + Math.random() * 2500
		const i = setInterval(() => {
			const l = m.endsAt - conn.now(); setLeft(Math.max(0, Math.ceil(l)))
			if (l <= 0 && !ended) { // what stands there when the time is over counts
				ended = true; const late = draft.current && draft.current !== sent.current ? conn.act('POST', `/mirror/${m.id}`, { text: draft.current }).catch(() => {}) : null
				if (conn.member) void Promise.resolve(late).then(() => setTimeout(() => { if (!turned.current) { turned.current = true; void conn.act('POST', `/mirror/${m.id}/turn`).catch(() => conn.refresh().catch(() => {})).then(() => setTimeout(() => { turned.current = false; ended = false }, 5000)) } }, lag))
			}
		}, 250); return () => clearInterval(i)
	}, [m.id, m.endsAt])
	const done = m.mine !== null && draft.current === sent.current
	return <><p class="tip">{t('Write what you understood: who does what, and by when. Nobody sees it before all are done.')}</p>
		<form class="mine" onSubmit={(e) => { e.preventDefault(); void put() }}><textarea ref={coarse() ? undefined : focus as any} rows={3} dir="auto" enterkeyhint="send" value={text} maxLength={400} placeholder={t('We agreed that …')} aria-label={t('What did you understand?')} onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void put() } }} />
			<button class="rtv-btn go" disabled={!text.trim() || busy || done}>{done ? <><Icon name="check" />{t('It is in')}</> : m.mine !== null ? t('Change it') : t('Done')}</button></form>
		<p class="count" role="timer" aria-live="off"><b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b><span>{n('%n of {all} is done', '%n of {all} are done', m.ready.length, { all: Math.max(here, m.ready.length) })}</span></p>
	</>
}

function Crack({ m, i, conn }: { m: Mirror, i: number, conn: RoomConn }) {
	const c = m.cracks![i], [text, setText] = useState(''), [other, setOther] = useState(false), [busy, setBusy] = useState(false), over = c.right >= 0, acts = conn.member && m.state === 'open' && !over
	const run = async (body: Record<string, unknown>) => { if (busy) return; setBusy(true); await attempt(() => conn.act('POST', `/mirror/${m.id}/mend`, { crack: i, ...body })); setBusy(false) }
	return <li class={over ? 'mended' : ''}><i class="n">{over ? <Icon name="check" /> : i + 1}</i><div><p class="blow" dir="auto">{c.what || t('A difference')}</p>
		<div class="sides" role="group" aria-label={acts ? t('Which one is right?') : c.what}>{c.versions.map((v, k) => (over && k !== c.right ? null : acts ? <button key={k} disabled={busy} dir="auto" onClick={() => run({ version: k })}><small>{v.who.join(', ')}</small>{v.says}</button> : <p key={k} dir="auto"><small>{v.who.join(', ')}</small>{v.says}</p>))}</div>
		{acts && (other ? <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run({ text: text.trim() }) }}><input ref={focus} enterKeyHint="send" dir="auto" value={text} maxLength={200} placeholder={t('What is right instead?')} aria-label={t('What is right instead?')} onInput={(e) => setText(e.currentTarget.value)} /><button class="rtv-btn go" disabled={!text.trim() || busy}>{t('That is right')}</button></form> : <p class="ways"><button onClick={() => setOther(true)}>{t('Neither, but this')}</button></p>)}
	</div></li>
}

/** It hangs before the table until it is whole or put away. */
export function MirrorRite({ s, conn, call, all, group, away, setAway }: { s: State, conn: RoomConn, call: Call, all: Session[], group: number, away: number, setAway: (id: number) => void }) {
	const m = s.call?.mirror ?? null, saw = useRef(0), [gone, setGone] = useState(0), root = useRef<HTMLElement>(null), old = useRef(''); useKeys(root)
	const live = !!m && m.state !== 'whole' && m.state !== 'broken'; if (m && live) saw.current = m.id
	const table = useMemo(() => seated(all), [all]), open = !!m && m.shards.length > 0, seats = useMemo(() => (open ? m!.shards.map((x) => ({ ...x, sid: table.find((p) => p.id === x.id)?.sid ?? '' })) : table), [open, m?.shards, table])
	useEffect(() => { if (m?.state !== 'read') return; const i = setInterval(() => { void (conn.member && conn.now() - m.endsAt > 62 ? conn.act('POST', `/mirror/${m.id}/turn`).catch(() => {}) : conn.refresh()) }, 9000); return () => clearInterval(i) }, [m?.state, m?.id])
	const left = m?.cracks?.filter((c) => c.right < 0).length ?? 0
	useEffect(() => { const k = m ? m.id + m.state : ''; if (old.current && old.current !== k && m && !group && away !== m.id) { if (m.state === 'open') cue('glass'); else if (m.state === 'whole') cue('whole') } old.current = k }, [m?.id, m?.state])
	useEffect(() => { if (document.activeElement === document.body) root.current?.focus() }, [m?.state])
	if (!m || group || gone === m.id || away === m.id || (!live && saw.current !== m.id)) return null
	const whole = m.state === 'whole', apart = m.state === 'open' ? (m.cracks ? (m.cracks.length ? .35 + .65 * left / m.cracks.length : 0) : .75) : m.state === 'broken' ? 1 : m.state === 'read' ? .1 : 0
	return <section class={`rtv-knight rtv-mirror ${m.state}${whole ? ' won' : ''}`} ref={root} tabIndex={-1} role="dialog" aria-label={t('The mirror')} onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as HTMLInputElement).value) { e.stopPropagation(); live ? setAway(m.id) : setGone(m.id) } }}>
		<button class="rtv-ib out" aria-label={live ? t('Close only for me') : t('Close')} title={live ? t('Close only for me') : t('Close')} onClick={() => (live ? setAway(m.id) : setGone(m.id))}><Icon name="x" /></button>
		<Pane key={m.id} seats={seats} ready={m.ready} apart={apart} mist={m.state === 'write' ? 1 : m.state === 'read' ? .5 : 0} gold={+whole} call={call} conn={conn} />
		<div class="deed"><h2 aria-live="polite">{m.state === 'write' ? t('What did you agree on?') : m.state === 'read' ? t('The mirror is clearing …') : whole ? t('One mirror. You all mean the same.') : m.state === 'broken' ? t('Not settled yet. It is kept as an open question.') : m.cracks ? n('Your versions differ in %n point.', 'Your versions differ in %n points.', m.cracks.length) : t('Do you all mean the same?')}</h2>
			<p class="what" dir="auto">{m.body}</p>
			{m.state === 'write' && <Write key={m.id} m={m} conn={conn} here={table.length} />}
			{m.state === 'read' && <p class="wait">{t('Your versions are being compared.')}</p>}
			{open && m.same && <p class="tip" dir="auto"><Icon name="check" /> {m.same}</p>}
			{open && !!m.cracks?.length && <ol>{m.cracks.map((_, i) => <Crack key={i} m={m} i={i} conn={conn} />)}</ol>}
			{open && <details open={!m.cracks}><summary>{t('What everybody wrote')}</summary><ul>{m.shards.map((x) => <li key={x.id}><Avatar id={x.id} name={x.name} size={34} /><p dir="auto"><small>{x.name}</small>{x.body}</p></li>)}</ul></details>}
			<footer>{!live ? <button class="rtv-btn go" onClick={() => setGone(m.id)}>{t('Back to the table')}</button> : <>
				{m.state === 'open' && !m.cracks && conn.member && <><button class="rtv-btn go" onClick={() => attempt(() => conn.act('POST', `/mirror/${m.id}/judge`, { same: true }))}>{t('Yes, the same')}</button><button class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', `/mirror/${m.id}/judge`, { same: false }))}>{t('Not yet')}</button></>}
				{m.state === 'open' && !!m.cracks && conn.member && <button class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', `/mirror/${m.id}/judge`, { same: false }))}>{t('Leave the rest open')}</button>}
				{m.state === 'write' && m.maySend && m.ready.length > 1 && <button class="rtv-btn go s" onClick={() => attempt(() => conn.act('POST', `/mirror/${m.id}/turn`))}>{t('Show it now')}</button>}
				{m.maySend && <button class="rtv-btn s" onClick={() => attempt(() => conn.act('DELETE', `/mirror/${m.id}`))}>{t('Put it away')}</button>}
				{(m.state === 'write' || !!m.cracks) && s.realm.can && <small>{t('An AI compares the versions. It does not learn who wrote which.')}</small>}</>}</footer></div>
	</section>
}
