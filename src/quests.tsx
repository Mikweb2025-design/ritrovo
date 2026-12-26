import { useEffect, useRef, useState } from 'preact/hooks'
import { still, surface } from './gl'
import { n, t } from './nc'
import type { RoomConn } from './room'
import type { Quest, State } from './types'
import { attempt, Avatar, Icon, toast } from './ui'

const MOST = 12
/* The wall of the hall: stone in torch light, and one banner of cloth for every promise. `r` are the places on the page, `s` says what became of it: x done, y dropped, z how far it is unrolled. */
const WALL = `#version 300 es
precision highp float; uniform vec3 res; uniform float time; uniform vec4 r[${MOST}]; uniform vec4 s[${MOST}]; uniform int count; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 x) { vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .28 + noise(p * 4.3 + 3.) * .17; }
float stone(vec2 p, out vec2 id) { p /= vec2(150., 66.); id.y = floor(p.y); p.x += .5 * mod(id.y, 2.) + .3 * hash(vec2(id.y, 4.)); id.x = floor(p.x); vec2 f = fract(p); vec2 e = min(f, 1. - f) * vec2(150., 66.); return smoothstep(1., 8., min(e.x, e.y) + (noise(p * 40.) - .5) * 5.); }
float seg(vec2 p, vec2 a, vec2 b) { p -= a; b -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0., 1.)); }
void main() {
	vec2 p = vec2(gl_FragCoord.x, res.y * res.z - gl_FragCoord.y) / res.z, id, i2; float h = stone(p, id), hx = stone(p + vec2(2., 0.), i2), hy = stone(p + vec2(0., 2.), i2), g = fbm(p * .045);
	vec3 n = normalize(vec3((h - hx) * 1.4 + (g - fbm((p + vec2(3., 0.)) * .045)) * 2.4, (h - hy) * 1.4 + (g - fbm((p + vec2(0., 3.)) * .045)) * 2.4, 1.));
	vec3 base = mix(vec3(.30, .28, .34), vec3(.44, .37, .35), hash(id)) * (.62 + .6 * g) * mix(.42, 1., h), c = base * vec3(.16, .18, .34);
	float ty = res.x < 700. ? 172. : min(150., res.y * .24); vec2 T[2]; T[0] = vec2(38., ty); T[1] = vec2(res.x - 38., ty);
	for (int k = 0; k < 2; k++) { vec2 d = T[k] - p; float l = length(d), fl = .86 + .14 * noise(vec2(time * 7., float(k) * 9.)); vec3 L = normalize(vec3(d, 90.)); c += base * vec3(1.9, .98, .42) * fl * max(0., dot(n, L)) * 1.9 / (1. + l * l / 90000.); }
	for (int k = 0; k < count; k++) {
		vec4 q = r[k]; if (q.z < 1.) continue; float open = s[k].z, H = q.w * open, W = q.z; vec2 a = p - q.xy; float y = a.y / max(H, 1.), wind = sin(a.y * .021 - time * 1.5 + float(k) * 1.7) * 5. * y + sin(a.y * .05 - time * 2.3 + float(k)) * 1.6 * y;
		float x = (a.x - wind) / W; vec2 sh = p - q.xy - vec2(9., 13.); float sx = (sh.x - wind) / W; if (sh.y > 0. && sh.y < H + 10. && sx > -.03 && sx < 1.03) c *= mix(1., .45, smoothstep(-.03, .03, sx) * smoothstep(1.03, .97, sx) * smoothstep(H + 10., H - 14., sh.y));
		float tail = H - 26. * (1. - abs(x * 2. - 1.));
		if (x > 0. && x < 1. && a.y > 0. && a.y < tail) {
			float ph = x * 17. + .9 * sin(a.y * .012 + float(k)) - time * .9 * y, fold = sin(ph) * (.25 + .75 * y), sl = cos(ph) * (.25 + .75 * y), th = .90 + .10 * sin(p.x * 2.6) * sin(p.y * 2.6), edge = min(min(x, 1. - x) * W, tail - a.y);
			vec3 cl = mix(vec3(.115, .165, .50), vec3(.42, .055, .11), step(.5, fract(float(k) * .5 + .1))); cl = mix(cl, vec3(.80, .52, .10), s[k].x); cl = mix(cl, vec3(.20, .20, .24), s[k].y);
			vec3 gold = vec3(1.02, .72, .28) * (.72 + .5 * noise(p * .9)); float band = smoothstep(1.4, .4, abs(edge - 9.) - 1.6) + smoothstep(1.2, .3, abs(edge - 15.) - .4); cl = mix(cl, mix(gold, vec3(.42, .06, .12), s[k].x * .9), min(1., band) * (1. - s[k].y * .7));
			float da = length(vec2((x - .5) * W, a.y - H * .5)); cl *= 1. + .18 * smoothstep(W * .6, 0., da); vec3 N = normalize(vec3(sl * .75, .10 * sin(a.y * .05), 1.)); vec3 lit = vec3(.24, .25, .38); for (int j = 0; j < 2; j++) { vec2 d = T[j] - p; lit += vec3(1.75, 1.12, .62) * max(0., dot(N, normalize(vec3(d, 130.)))) / (1. + dot(d, d) / 160000.); }
			float sheen = pow(max(0., N.x * .5 + .6), 6.) * .16; c = cl * lit * th * (.80 + .22 * fold) * 1.15 + sheen * cl * 2.; float glint = smoothstep(.05, 0., abs(fract((p.x + p.y * .6) * .0016 - time * .11) - .5)); c += vec3(1., .85, .5) * glint * s[k].x * .30;
		} else if (a.y > tail && a.y < tail + 15. && x > .0 && x < 1. && H > 30.) { float f = smoothstep(.5, .2, abs(fract(a.x / 7.) - .5)); c = mix(c, vec3(.95, .66, .24) * (.5 + .5 * f), f * .9 * (1. - s[k].y * .6)); }
		float pole = seg(p, q.xy + vec2(-12., -3.), q.xy + vec2(W + 12., -3.)); if (pole < 5.) { float z = sqrt(max(0., 1. - pole * pole / 25.)), up = (q.y - 3. - p.y) / 5.; c = vec3(.80, .52, .20) * (.25 + .75 * z) + vec3(1., .85, .55) * pow(max(0., .6 * z + .6 * up), 8.) * .6; }
		for (int j = 0; j < 2; j++) { float b = length(p - q.xy - vec2(j == 0 ? -14. : W + 14., -3.)); if (b < 8.5) { float z = sqrt(1. - b * b / 72.); c = vec3(.92, .62, .24) * (.3 + .7 * z) + vec3(.5) * pow(z, 14.); } }
		if (s[k].w > 0.) for (int j = 0; j < 22; j++) { float m = float(j), an = hash(vec2(m, 3.)) * 6.28, v = 90. + 240. * hash(vec2(m, 5.)), u_ = 1. - s[k].w; vec2 e = q.xy + vec2(W, q.w) * .5 + vec2(cos(an), sin(an)) * v * (1. - exp(-u_ * 3.)) + vec2(0., 190.) * u_ * u_; c += vec3(1., .78, .36) * 26. / (dot(p - e, p - e) + 7.) * s[k].w; }
	}
	for (int k = 0; k < 2; k++) { vec2 d = p - T[k]; float side = 1.; vec2 f = vec2(d.x / 15., (d.y + 8.) / 46.); float nz = fbm(vec2(d.x * .06, d.y * .045 + time * 2.6) + float(k) * 7.), up = clamp(-f.y, 0., 1.4), fl = smoothstep(.95, .1, abs(f.x + (nz - .5) * 1.7 * up) + up * .85 - (1. - up) * .22) * step(-1.4, f.y) * smoothstep(.5, .1, f.y); vec3 fire = mix(vec3(1.5, .34, .04), vec3(1.8, 1.4, .62), smoothstep(.25, .9, fl)); c = mix(c, fire, fl); c += vec3(1., .45, .14) * .32 * exp(-length(d + vec2(0., 18.)) / 62.);
		float bowl = max(abs(d.x) - 15. + max(0., d.y - 4.) * .5, abs(d.y - 11.) - 9.), rod = max(abs(d.x) - 3.5, abs(d.y - 40.) - 24.); if (min(bowl, rod) < 0.) c = vec3(.10, .085, .09) + vec3(.55, .30, .13) * smoothstep(0., -7., d.y - 10.) * step(bowl, 0.) + .07 * smoothstep(0., -4., rod); }
	c *= mix(1., .74, smoothstep(res.y * .55, res.y, p.y)); o = vec4(min(c, vec3(1.)), 1.);
}`

const day = (d: string) => { const x = new Date(d + 'T12:00:00'); return isNaN(+x) ? d : x.toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long' }) }
const iso = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }

function Banner({ q, conn, me }: { q: Quest, conn: RoomConn, me: string }) {
	const [when, setWhen] = useState(false), [date, setDate] = useState(''), [busy, setBusy] = useState(false), late = !q.fate && !!q.due && q.due < iso(0)
	const set = async (what: string, due = '') => { if (busy) return; setBusy(true); if (await attempt(() => conn.act('POST', `/quests/${q.id}`, { what, due }))) setWhen(false); setBusy(false) }
	const help = async () => { if (busy) return; setBusy(true); if (await attempt(() => conn.act('POST', '/points', { title: q.body.slice(0, 200), minutes: 5 }))) toast(t('It is a topic of this meeting now, with 5 minutes.')); setBusy(false) }
	return <li class={'banner ' + (q.fate || 'open') + (q.who === me ? ' mine' : '')} data-id={q.id} data-fate={q.fate}><div class="cloth">
		<span class="who">{q.whoName ? <Avatar id={q.who} name={q.whoName} size={52} /> : <Icon name="question" />}</span><b>{q.whoName || t('Nobody yet')}</b>
		<p dir="auto" title={q.body}>{q.body}</p>
		{q.fate === 'done' ? <strong class="state"><Icon name="check" />{t('Fulfilled')}</strong> : q.fate === 'dropped' ? <strong class="state">{t('No longer needed')}</strong> : q.due ? <small class={late ? 'late' : ''}>{late ? t('was due on {d}', { d: day(q.due) }) : t('until {d}', { d: day(q.due) })}{q.moved && ' ✓'}</small> : null}
		{q.may && <div class="acts">{q.fate ? <button class="rtv-btn s" disabled={busy} onClick={() => set('open')}>{t('Open again')}</button> : when ? <><button class="rtv-btn s" disabled={busy} onClick={() => set('later', iso(7))}>{t('In a week')}</button><form onSubmit={(e) => { e.preventDefault(); if (date) void set('later', date) }}><input type="date" required min={iso(0)} max={iso(1800)} value={date} aria-label={t('New day')} onInput={(e) => setDate(e.currentTarget.value)} /><button class="rtv-btn s" disabled={!date || busy}>{t('OK')}</button></form><button class="rtv-btn s" onClick={() => setWhen(false)}>{t('Back')}</button></>
			: !q.who ? <><button class="rtv-btn go" disabled={busy} onClick={() => set('mine')}>{t('I take it')}</button><button class="rtv-btn s" disabled={busy} onClick={() => set('done')}>{t('Done')}</button><button class="rtv-btn s" disabled={busy} onClick={() => set('dropped')}>{t('Drop it')}</button></>
				: <><button class="rtv-btn go" disabled={busy} onClick={() => set('done')}><Icon name="check" />{t('Done')}</button><button class="rtv-btn s" onClick={() => setWhen(true)}>{t('Later')}</button><button class="rtv-btn s" disabled={busy} onClick={help}>{t('Needs help')}</button><button class="rtv-btn s" disabled={busy} onClick={() => set('dropped')}>{t('Drop it')}</button></>}</div>}
	</div></li>
}

/** Every meeting may begin with what the last one promised. */
export function QuestHall({ s, conn, group, away, setAway }: { s: State, conn: RoomConn, group: number, away: boolean, setAway: (x: boolean) => void }) {
	const list = s.call?.quests ?? null, cv = useRef<HTMLCanvasElement>(null), root = useRef<HTMLElement>(null), hung = useRef<HTMLUListElement>(null), [flat, setFlat] = useState(false), on = !!list && !group && !away, brush = useRef<ReturnType<typeof surface>>(null)
	useEffect(() => { if (still()) brush.current?.wake() })
	useEffect(() => {
		if (!on) return
		root.current?.focus()
		const was = new Map<string, { done: number, drop: number, open: number, spark: number, fate: string }>(), begun = performance.now()
		const x = brush.current = surface(cv.current!, WALL, ({ gl, u, dt }) => {
			const o = cv.current!.getBoundingClientRect(), R = new Float32Array(MOST * 4), S = new Float32Array(MOST * 4), els = [...hung.current!.children].slice(0, MOST) as HTMLElement[]
			const at = els.map((el) => el.getBoundingClientRect()) // first look at all, then change them
			els.forEach((el, i) => {
				const b = at[i], id = el.dataset.id!, fate = el.dataset.fate!; let w = was.get(id); if (!w) was.set(id, w = { done: +(fate === 'done'), drop: +(fate === 'dropped'), open: 0, spark: 0, fate })
				if (fate !== w.fate) { if (fate === 'done' && !still()) w.spark = 1; w.fate = fate }
				const k = still() ? 1 : Math.min(1, dt * 3.5); w.done += (+(fate === 'done') - w.done) * k; w.drop += (+(fate === 'dropped') - w.drop) * k; w.spark = Math.max(0, w.spark - dt * .6); if (still() || performance.now() - begun > 180 + i * 130) w.open += ((fate === 'dropped' ? .86 : 1) - w.open) * (still() ? 1 : Math.min(1, dt * 4)); const open = w.open.toFixed(3); if (el.style.getPropertyValue('--open') !== open) el.style.setProperty('--open', open)
				R.set([b.left - o.left, b.top - o.top, b.width, b.height], i * 4); S.set([w.done, w.drop, w.open, w.spark], i * 4)
			})
			gl.uniform4fv(u('r'), R); gl.uniform4fv(u('s'), S); gl.uniform1i(u('count'), els.length)
		}, { fps: 36, lost: () => setFlat(true), scale: () => Math.min(1.25, devicePixelRatio || 1) })
		if (!x) setFlat(true)
		return () => { x?.stop(); brush.current = null }
	}, [on])
	if (!on) return null
	const done = list!.filter((q) => q.fate === 'done').length, left = Math.max(s.promises ?? 0, list!.filter((q) => !q.fate).length) // guests only know what hangs here
	return <section class={'rtv-quests' + (flat ? ' flat' : '')} ref={root} tabIndex={-1} role="dialog" aria-label={t('Promises from earlier')} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setAway(true) } }}>
		<canvas ref={cv} aria-hidden="true" />
		<header><div><h2>{t('What became of it?')}</h2><p aria-live="polite">{list!.length || left ? left ? n('%n promise is waiting', '%n promises are waiting', left) + (done ? ' · ' + n('%n fulfilled', '%n fulfilled', done) : '') : t('Everything is settled. The table is free for something new.') : t('Nothing is waiting from earlier.')}</p></div>
			{conn.member && <button class="rtv-btn go" onClick={() => attempt(() => conn.act('POST', '/quests', { on: false }))}>{t('Take them down')}</button>}<button class="rtv-ib" aria-label={t('Close only for me')} title={t('Close only for me')} onClick={() => setAway(true)}><Icon name="x" /></button></header>
		<ul ref={hung} onScroll={() => brush.current?.wake()}>{list!.map((q) => <Banner key={q.id} q={q} conn={conn} me={s.me.id} />)}</ul>
	</section>
}
