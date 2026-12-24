import { useEffect, useRef, useState } from 'preact/hooks'
import { still, surface } from './gl'
import { asset, t } from './nc'
import type { RoomConn } from './room'
import type { Knight, State } from './types'
import { attempt, focus, Icon } from './ui'

/* A knight of black steel, traced in the graphics card. `near` brings him out of the fog, every parried blow opens a golden crack, `fall` burns him away. */
export const STEEL = (steps: number) => `#version 300 es
precision highp float; uniform vec3 res; uniform float time, near, crack, fall, hit, rage; out vec4 o;
float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x), mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y), mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x), mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { return noise(p) * .55 + noise(p * 2.1 + 5.) * .3 + noise(p * 4.3 + 9.) * .15; }
float smin(float a, float b, float k) { float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
float ell(vec3 p, vec3 r) { float k = length(p / r); return k * (k - 1.) / length(p / (r * r)); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec2 un(vec2 a, vec2 b) { return a.x < b.x ? a : b; }
vec2 map(vec3 p) {
	float br = sin(time * 1.3) * .012; p.y -= br; vec3 h = p - vec3(0., .52, 0.); h.xz *= rot(sin(time * .5) * .10); h.yz *= rot(-.10 + rage * .10); vec2 r;
	// the helmet: a barrel with a ridge, a slit for the eyes and breathing holes
	float w = .30 + .035 * smoothstep(-.35, .1, h.y) - .10 * smoothstep(.10, .42, h.y), d = max(length(h.xz * vec2(1., .86)) - w, abs(h.y + .02) - .37); d = smin(d, ell(h - vec3(0., .30, 0.), vec3(.255, .20, .29)), .06) - .012;
	d = min(d, max(abs(h.x) - .020 - .012 * smoothstep(.0, .3, h.y), max(length(h.yz * vec2(.86, 1.) - vec2(-.02, .0)) - .405, -h.z)) );
	float slit = max(abs(h.y - .055 - abs(h.x) * .10) - .034, .10 - h.z); slit = max(slit, .012 - abs(h.x) ); d = max(d, -slit); d = min(d, box(h - vec3(0., .124, .33) + vec3(0., 0., h.x * h.x * 1.6), vec3(.27, .010, .012), .008)); d = min(d, box(h - vec3(0., -.005, .335) + vec3(0., 0., h.x * h.x * 1.6), vec3(.27, .010, .012), .008));
	vec3 g = h - vec3(0., -.20, .30); vec2 c = vec2(mod(g.x + .03, .06) - .03, mod(g.y + .03, .06) - .03); if (abs(g.x) < .19 && abs(g.x) > .035 && abs(g.y) < .10) d = max(d, -(length(c) - .011));
	r = vec2(d, 1.); r = un(r, vec2(length(h * vec3(1., 1.6, 1.)) - .235, 2.)); // the glow within
	// neck, chest and shoulders in plates
	vec3 q = p; q.x = abs(q.x); float b = ell(p - vec3(0., -.34, -.02), vec3(.50, .52, .33)); b = max(b, -(abs(p.x) - .006)); b = smin(b, max(length(p.xz) - .27, abs(p.y - .10) - .09), .07);
	for (int i = 0; i < 4; i++) { float k = float(i); vec3 s = q - vec3(.53 + k * .055, .10 - k * .115, 0.); s.xy *= rot(-.55 - k * .20); b = min(b, max(abs(ell(s, vec3(.31 - k * .018, .20, .29 - k * .014))) - .012, -s.y - .015)); }
	vec3 sp = q - vec3(.60, .27, 0.); sp.xy *= rot(-.5); b = min(b, max(length(sp.xz) - .050 * (1. - sp.y / .24), max(-sp.y, sp.y - .24)) * .8); r = un(r, vec2(b, 1.));
	// cape and plume
	float cape = box(p - vec3(0., -.55, -.30 - .05 * sin(p.x * 9. + time * 1.4) - .10 * abs(p.x)), vec3(.72, .85, .012), .012); r = un(r, vec2(cape * .7, 3.));
	vec3 f = h - vec3(0., .52, -.10); f.z += .16 * f.y * f.y * 3.; f.x += .05 * sin(f.y * 9. - time * 3.) * f.y * 3.; float pl = ell(f - vec3(0., .13, -.06), vec3(.055 + .02 * noise(f * 22.), .27, .15)); r = un(r, vec2(pl * .7, 4.));
	// the sword before him
	vec3 s = p - vec3(.0, -.10 + rage * .05, .62); s.xy *= rot(.0); float bl = max(abs(s.x) * .92 + abs(s.z) * .38 - .050 * smoothstep(-1.5, -.9, s.y), s.y + .06); bl = max(bl, abs(s.z) - .018); r = un(r, vec2(bl, 5.));
	r = un(r, vec2(min(box(s - vec3(0., -.03, 0.), vec3(.20, .020, .022), .008), min(max(length(s.xz) - .022, abs(s.y - .08) - .11), length(s - vec3(0., .215, 0.)) - .042)), 6.));
	vec3 hd = q - vec3(.055, -.02, .60); hd.xy *= rot(.3); r = un(r, vec2(ell(hd, vec3(.085, .062, .075)), 1.)); vec3 a = vec3(.62, -.36, .10), e = vec3(.10, -.05, .56); vec3 pa = q - a, ba = e - a; float t_ = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); r = un(r, vec2(length(pa - ba * t_) - mix(.115, .072, t_) - .012 * step(.86, fract(t_ * 5.)), 1.));
	return r;
}
vec3 env(vec3 d) { float y = d.y * .5 + .5; vec3 c = mix(vec3(.05, .05, .09), vec3(.20, .25, .42), smoothstep(.35, 1., y)); c += vec3(.65, .78, 1.15) * pow(max(0., dot(d, normalize(vec3(-.55, .62, .55)))), 14.) * 2.; c += vec3(1.2, .34, .12) * pow(max(0., dot(d, normalize(vec3(.85, -.05, .35)))), 7.) * .9; return c; }
void main() {
	vec2 uv = (gl_FragCoord.xy / res.z - res.xy * .5) / res.y; uv.y += .02; uv += hit * .012 * vec2(sin(time * 71.), cos(time * 63.));
	float z = mix(6.5, 2.95, near); vec3 ro = vec3(sin(time * .17) * .16, .10, z), rd = normalize(vec3(uv * .96, -1.25)); rd.xz *= rot(-sin(time * .17) * .16 / z);
	float t = z - 1.5, m = 0.; bool on = false; float burn = 0.; vec3 p;
	for (int i = 0; i < ${steps}; i++) { p = ro + rd * t; vec2 d = map(p); if (d.x < .0016 * t) { burn = fbm(p * 4.6 + 3.) - fall * 1.15; if (burn > 0. || fall < .001) { on = true; m = d.y; break; } t += .05; } t += max(d.x, .002) * .86; if (t > z + 1.6) break; }
	float fog = fbm(vec3(uv * 2.2 + vec2(time * .05, 0.), time * .08)); vec3 red = vec3(1., .16, .05); vec4 c = vec4(0.);
	if (on) {
		vec2 e = vec2(.0018, 0.); vec3 n = normalize(vec3(map(p + e.xyy).x - map(p - e.xyy).x, map(p + e.yxy).x - map(p - e.yxy).x, map(p + e.yyx).x - map(p - e.yyx).x)), r = reflect(rd, n); float fr = pow(1. - max(0., dot(n, -rd)), 4.), ao = clamp(map(p + n * .06).x / .06, .25, 1.); vec3 L = normalize(vec3(-.55, .62, .55)); float dif = max(0., dot(n, L)); vec3 k;
		if (m < 1.5) { float wear = fbm(p * 11.); k = env(normalize(r + (wear - .5) * .22)) * mix(vec3(.62, .64, .74), vec3(1.), fr) * (.75 + .5 * wear) + vec3(.030, .032, .045) * (dif * 2. + .5); k = mix(k, vec3(.36, .17, .07) * (dif + .3), smoothstep(.66, .80, wear) * .35); }
		else if (m < 2.5) { float y = p.y - .575 - sin(time * 1.3) * .012, eye = exp(-pow(y * 17., 2.)) * (exp(-pow((abs(p.x) - .105) * 13., 2.)) * 2.4 + .55); eye = min(eye, 1.25); k = red * eye * (.95 + rage * .7 + .12 * sin(time * 7.)) + vec3(1., .62, .30) * smoothstep(1.05, 1.25, eye) * .38; ao = 1.; }
		else if (m < 3.5) k = vec3(.20, .014, .028) * (dif * 1.3 + .22) * (.7 + .6 * noise(p * vec3(26., 3., 1.)));
		else if (m < 4.5) k = vec3(.62, .030, .035) * (dif * 1.2 + .30) * (.6 + .7 * noise(p * vec3(60., 12., 40.))) + vec3(.5, .06, .05) * fr;
		else if (m < 5.5) k = env(r) * vec3(.95, 1., 1.12) * 1.25 + vec3(.05) + red * (.10 + rage * .6) * smoothstep(-.2, -1., p.y);
		else k = env(r) * vec3(1.1, .72, .30) * 1.3 + vec3(.14, .08, .02);
		k *= mix(.35, 1., ao); if (m < 1.5 || m > 4.5) { float v = abs(noise(p * 5.2 + 7.) - .5) + abs(noise(p * 10.7) - .5) * .30, w = smoothstep(.012 + crack * .085, .0, v - crack * .030) * smoothstep(.0, .12, crack); k = mix(k, vec3(1.7, 1.02, .34) * (1. + .5 * sin(time * 3. + p.y * 9.)), w); }
		k += vec3(1.9, .92, .25) * smoothstep(.13, .0, burn) * step(.001, fall); k += vec3(1., .8, .5) * hit * fr * 2.; float deep = smoothstep(z - .2, z + 1.2, t); k = mix(k, vec3(.10, .10, .19), deep * .5 + (1. - near) * .72); c = vec4(k, 1.);
		c *= mix(1., smoothstep(-.52, -.30, uv.y + (fog - .5) * .12), 1.);
	}
	float a = smoothstep(.75, .10, length(uv * vec2(.72, 1.))); vec3 back = mix(vec3(.13, .15, .32), red * .42, .20 + rage * .30) * a * (.45 + .75 * fog); back += vec3(.9, .55, .18) * fall * (1. - fall) * 3. * a; float ba = clamp(max(back.r, max(back.g, back.b)) * 1.15, 0., 1.); c = c + vec4(back, ba) * (1. - c.a);
	float mist = smoothstep(.36, .86, fbm(vec3(uv.x * 2.6 - time * .10, uv.y * 4. + 2., time * .12))) * smoothstep(-.02, -.46, uv.y); c = mix(c, vec4(vec3(.20, .22, .40), 1.) * .75, mist * .8);
	for (int i = 0; i < 26; i++) { float k = float(i), s = hash(vec3(k, 3., 1.)), y = fract(time * (.06 + .10 * s) + s * 7.); vec2 q = uv - vec2((hash(vec3(k, 1., 7.)) - .5) * 1.5 + .06 * sin(time + k), -.5 + y * 1.1); float g = .0000085 * (1. + fall * (1. - fall) * 30.) / (dot(q, q) + .000022) * sin(y * 3.14); c.rgb += mix(red, vec3(1., .75, .3), max(crack, fall)) * g; c.a = max(c.a, min(1., g)); }
	o = vec4(min(c.rgb, vec3(1.)), clamp(max(c.a, max(c.r, max(c.g, c.b)) * .9), 0., 1.));
}`

const coarse = () => matchMedia('(pointer: coarse)').matches
/** `down` counts the parried blows. */
function Figure({ came, down, of, gone, rage }: { came: boolean, down: number, of: number, gone: boolean, rage: boolean }) {
	const cv = useRef<HTMLCanvasElement>(null), [flat, setFlat] = useState(false), [shown, setShown] = useState(false), want = useRef({ near: 0, crack: 0, fall: 0, rage: 0 }), hit = useRef(0), was = useRef(down), brush = useRef<ReturnType<typeof surface>>(null)
	want.current = { near: came ? 1 : .22, crack: of ? down / of : 0, fall: +gone, rage: +rage }
	useEffect(() => { if (down > was.current) hit.current = 1; was.current = down }, [down])
	useEffect(() => { if (still()) brush.current?.wake() })
	useEffect(() => {
		const small = matchMedia('(pointer: coarse)').matches || innerWidth < 800; let drawn = false
		const at: Record<string, number> = { near: 0, crack: 0, fall: 0, rage: 0 }, pace: Record<string, number> = { near: 1.5, crack: 3, fall: .55, rage: 4 }
		const x = brush.current = surface(cv.current!, STEEL(small ? 46 : 72), ({ gl, u, dt }) => {
			if (!drawn) { drawn = true; setTimeout(() => setShown(true), 60) }
			for (const [k, v] of Object.entries(want.current)) { at[k] = still() ? v : k === 'fall' ? Math.max(0, Math.min(1, at[k] + Math.sign(v - at[k]) * Math.min(Math.abs(v - at[k]), dt * pace[k]))) : at[k] + (v - at[k]) * Math.min(1, dt * pace[k]); gl.uniform1f(u(k), at[k]) }
			hit.current = still() ? 0 : Math.max(0, hit.current - dt * 1.7); gl.uniform1f(u('hit'), hit.current)
		}, { fps: small ? 24 : 30, calm: true, lost: () => setFlat(true), scale: () => (small ? 0.85 : Math.min(1.15, devicePixelRatio || 1)) })
		if (!x) setFlat(true)
		return () => x?.stop()
	}, [])
	return <div class={'figure' + (flat ? ' flat' : '') + (gone ? ' gone' : '')} aria-hidden="true">{(flat || !shown) && <img src={asset('img/knight.webp')} alt="" />}{!flat && <canvas ref={cv} style={{ opacity: shown ? 1 : 0 }} />}</div>
}

/** While the keyboard of a phone is up, everything moves into the part of the screen that is left. */
function useKeys(box: { current: HTMLElement | null }) {
	useEffect(() => {
		const v = window.visualViewport; if (!v) return
		const fit = () => { const e = box.current; if (!e) return; const up = innerHeight - v.height > 120 && e.contains(document.activeElement); e.classList.toggle('keys', up); e.style.setProperty('--top', v.offsetTop + 'px'); e.style.setProperty('--high', v.height + 'px'); if (up) document.activeElement!.scrollIntoView({ block: 'center' }) }
		v.addEventListener('resize', fit); v.addEventListener('scroll', fit); return () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit) }
	})
}

export function KnightAsk({ s, conn, close }: { s: State, conn: RoomConn, close: () => void }) {
	const [text, setText] = useState(''), [busy, setBusy] = useState(false), made = s.moments.filter((m) => m.kind === 'decision' && m.callId === s.call?.id && !m.replaced).slice(-4)
	const go = async (body: Record<string, unknown>) => { if (busy) return; setBusy(true); if (await attempt(() => conn.act('POST', '/knight', body))) close(); else setBusy(false) }
	const form = useRef<HTMLFormElement>(null); useKeys(form)
	return <form ref={form} class="rtv-knight ask" aria-label={t('The black knight')} onSubmit={(e) => { e.preventDefault(); if (text.trim()) void go({ body: text.trim() }) }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}>
		<button type="button" class="rtv-ib out" aria-label={t('Close')} onClick={close}><Icon name="x" /></button>
		<Figure came={false} down={0} of={3} gone={false} rage={false} />
		<div class="deed"><h2>{t('What shall he challenge?')}</h2><p class="tip">{t('The black knight looks for the three weakest points of a decision. Answer him, and you know that it holds. What nobody can answer is kept as an open question.')}</p>
			{made.length > 0 && <div class="made">{made.map((m) => <button type="button" key={m.id} dir="auto" disabled={busy} onClick={() => go({ moment: m.id })}><Icon name="decide" />{m.body}</button>)}</div>}
			<div class="row"><input ref={coarse() ? undefined : focus} enterKeyHint="go" dir="auto" value={text} maxLength={500} placeholder={t('A decision or a plan in one sentence')} aria-label={t('A decision or a plan in one sentence')} onInput={(e) => setText(e.currentTarget.value)} /><button class="rtv-btn go" disabled={!text.trim() || busy}>{t('Call him')}</button></div></div>
	</form>
}

function Blow({ k, i, conn }: { k: Knight, i: number, conn: RoomConn }) {
	const b = k.blows[i], [text, setText] = useState(''), [busy, setBusy] = useState(false), url = `/knight/${k.id}`, over = b.state === 'parried' || b.state === 'stands', acts = conn.member && k.state === 'fight' && !over && b.state !== 'weigh'
	const run = async (path: string, body: Record<string, unknown>) => { if (busy) return; setBusy(true); if (await attempt(() => conn.act('POST', path, body))) setText(''); setBusy(false) }
	return <li class={b.state}><i class="n">{b.state === 'parried' ? <Icon name="check" /> : b.state === 'stands' ? <Icon name="question" /> : i + 1}</i><div>
		<p class="blow" dir="auto">{b.text}</p>
		{b.answer && <p class="said" dir="auto"><small>{b.by}</small>{b.answer}</p>}
		{b.state === 'weigh' && <p class="wait" role="status">{t('He weighs the answer …')}</p>}
		{b.state === 'back' && <p class="reply" role="status" dir="auto">{b.reply || t('He is not convinced.')}</p>}
		{b.state === 'stands' && <p class="wait">{t('Kept as an open question.')}</p>}
		{acts && <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run(url, { blow: i, text: text.trim() }) }}><input enterKeyHint="send" dir="auto" value={text} maxLength={600} placeholder={t('What do you answer?')} aria-label={t('Answer to: {x}', { x: b.text })} onInput={(e) => setText(e.currentTarget.value)} /><button class="rtv-btn go" disabled={!text.trim() || busy}>{t('Answer')}</button></form>}
		{acts && <p class="ways">{b.answer && <button disabled={busy} onClick={() => run(url + '/settle', { blow: i, right: false })}>{t('Our answer is good enough')}</button>}<button disabled={busy} onClick={() => run(url + '/settle', { blow: i, right: true })}>{t('He has a point')}</button></p>}
	</div></li>
}

/** He stands before the table until every blow is answered or accepted. */
export function KnightRite({ s, conn, group, away, setAway }: { s: State, conn: RoomConn, group: number, away: number, setAway: (id: number) => void }) {
	const k = s.call?.knight ?? null, saw = useRef(0), [gone, setGone] = useState(0), root = useRef<HTMLElement>(null)
	useKeys(root)
	if (k && k.state !== 'done') saw.current = k.id
	const slow = k?.state === 'summon' || !!k?.blows.some((b) => b.state === 'weigh')
	useEffect(() => { if (!slow) return; const i = setInterval(() => { void conn.refresh() }, 9000); return () => clearInterval(i) }, [slow])
	useEffect(() => { if (document.activeElement === document.body) root.current?.focus() }, [k?.state])
	if (!k || group || gone === k.id || away === k.id || (k.state === 'done' && saw.current !== k.id)) return null // only whoever was there sees the end
	const down = k.blows.filter((b) => b.state === 'parried').length, left = k.blows.filter((b) => b.state === 'stands').length, over = k.state === 'done', won = over && !left
	return <section class={'rtv-knight ' + k.state + (won ? ' won' : '')} ref={root} tabIndex={-1} role="dialog" aria-label={t('The black knight')} onKeyDown={(e) => { if (e.key === 'Escape' && !(e.target as HTMLInputElement).value) { e.stopPropagation(); over ? setGone(k.id) : setAway(k.id) } }}>
		{!over && <button class="rtv-ib out" aria-label={t('Close only for me')} title={t('Close only for me')} onClick={() => setAway(k.id)}><Icon name="x" /></button>}{over && <button class="rtv-ib out" aria-label={t('Close')} onClick={() => setGone(k.id)}><Icon name="x" /></button>}
		<Figure key={k.id} came={k.state !== 'summon'} down={down} of={k.blows.length} gone={won} rage={k.blows.some((b) => b.state === 'back')} />
		<div class="deed"><h2 aria-live="polite">{k.state === 'summon' ? t('He comes out of the fog …') : won ? t('He has fallen. Your decision holds.') : over ? t('He leaves, but he had a point.') : t('Answer him.')}</h2>
			<p class="what" dir="auto">{k.body}</p>
			{k.state === 'summon' ? <p class="wait">{t('He is looking for the weakest points.')}</p> : <ol>{k.blows.map((_, i) => <Blow key={i} k={k} i={i} conn={conn} />)}</ol>}
			<footer>{over ? <button class="rtv-btn go" onClick={() => setGone(k.id)}>{t('Back to the table')}</button> : k.maySend && <button class="rtv-btn s" onClick={() => attempt(() => conn.act('DELETE', `/knight/${k.id}`))}>{t('Send him away')}</button>}{!over && <small>{t('An AI speaks for him. The last word is yours.')}</small>}</footer></div>
	</section>
}
