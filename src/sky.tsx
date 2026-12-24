import { useEffect, useRef, useState } from 'preact/hooks'
import { surface } from './gl'
import { t } from './nc'
import type { RoomConn } from './room'
import type { State } from './types'
import { Icon, attempt, focus } from './ui'

/* Night over a lake: stars, mountains, far lanterns on their way up, and all of it once more in the water. */
const NIGHT = `#version 300 es
precision highp float; uniform vec3 res; uniform float time, rise; out vec4 o;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 x) { vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
float f(vec2 p) { return n(p) * .55 + n(p * 2.1 + 7.) * .28 + n(p * 4.3 + 3.) * .17; }
vec3 sky(vec2 p, float asp) {
	vec3 c = mix(vec3(.16, .15, .36), vec3(.018, .024, .085), smoothstep(0., .85, p.y)) + vec3(.72, .30, .17) * exp(-p.y * 6.) * (.28 + .62 * rise);
	c += vec3(.12, .13, .30) * f(vec2(p.x * 1.6 + time * .008, p.y * 3.)) * smoothstep(.1, .7, p.y) * .7;
	vec2 g = p * 46., id = floor(g); float s = h(id); c += vec3(.85, .9, 1.) * step(.93, s) * smoothstep(.10, 0., length(fract(g) - .5 - (vec2(h(id + 3.), h(id + 8.)) - .5) * .6)) * (.60 + .40 * sin(time * (1. + s * 2.) + s * 90.)) * smoothstep(.12, .4, p.y);
	for (int i = 0; i < 52; i++) {
		float k = float(i), a = h(vec2(k, 1.)), b = h(vec2(k, 2.)), z = mix(.2, 1., h(vec2(k, 3.))), y = fract(b + time * (.010 + .016 * z)), sz = mix(.0030, .0165, z * z * z); vec2 q = p - vec2((a - .5) * asp + .03 * sin(time * .3 + k), y * 1.05); q.x *= 1.25;
		float on = rise * smoothstep(0., .07, y) * smoothstep(.95, .74, y), body = smoothstep(sz, sz * .72, max(abs(q.x) * (1. + q.y / sz * .22), abs(q.y) * .82));
		c += on * (vec3(1., .60, .20) * body * (.75 + .5 * smoothstep(sz, -sz, q.y)) + vec3(1., .42, .12) * sz * sz * .62 / (dot(q, q) + sz * sz * .8));
	}
	float m1 = .12 + .13 * f(vec2(p.x * 1.7 + 4., 1.)) , m2 = .035 + .10 * f(vec2(p.x * 3.1 + 11., 5.));
	c = mix(c, vec3(.050, .052, .135) + vec3(.16, .07, .04) * rise * .5, smoothstep(.004, 0., p.y - m1)); c = mix(c, vec3(.018, .020, .062), smoothstep(.003, 0., p.y - m2)); return c;
}
void main() {
	vec2 uv = gl_FragCoord.xy / res.z / res.xy; float asp = res.x / res.y, shore = .27; vec2 p = vec2((uv.x - .5) * asp, (uv.y - shore) / (1. - shore)); vec3 c;
	if (p.y >= 0.) c = sky(p, asp);
	else { float d = -p.y; vec2 q = vec2(p.x + (n(vec2(p.x * 5., d * 60. / (.25 + d) + time * .9)) - .5) * (.02 + .16 * d), d * 1.9 + (n(vec2(p.x * 14., d * 90. - time * 1.4)) - .5) * .05); c = sky(q, asp) * mix(.72, .34, smoothstep(0., .36, d)); c += vec3(1., .6, .25) * rise * .05 * smoothstep(.55, .95, n(vec2(p.x * 16., d * 70. - time * 1.6))) * smoothstep(.4, 0., d); }
	c *= 1. - .35 * dot(uv - .5, uv - .5) * 1.6; o = vec4(1. - exp(-c * 1.5), 1.);
}`
function Night({ rise }: { rise: number }) {
	const cv = useRef<HTMLCanvasElement>(null), want = useRef(rise), at = useRef(0); want.current = rise
	useEffect(() => { const x = surface(cv.current!, NIGHT, ({ gl, u, dt }) => { at.current += (want.current - at.current) * Math.min(1, dt * 0.9); gl.uniform1f(u('rise'), at.current) }, { fps: 32, scale: () => Math.min(1, devicePixelRatio || 1) }); return () => x?.stop() }, [])
	return <canvas class="night" ref={cv} aria-hidden="true" />
}

/** The question everybody ends with. */
export function SkyAsk({ conn, close }: { conn: RoomConn, close: () => void }) {
	const ideas = [t('What do you take with you?'), t('What will you do first?'), t('Whom do you want to thank?')], [q, setQ] = useState(ideas[0])
	return <form class="rtv-goal rtv-skyask" onSubmit={async (e) => { e.preventDefault(); if (await attempt(() => conn.act('POST', '/rounds', { question: q.trim(), sky: true }))) close() }} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}>
		<button type="button" class="rtv-ib out" aria-label={t('Close')} onClick={close}><Icon name="x" /></button>
		<div class="row" aria-hidden="true"><i class="lan" /><i class="lan" /><i class="lan" /></div>
		<h2>{t('End with lanterns')}</h2><p>{t('Everybody writes one thought on a lantern. Nobody sees any of them until they all rise together.')}</p>
		<input ref={focus} dir="auto" value={q} maxLength={200} aria-label={t('The question')} onInput={(e) => setQ(e.currentTarget.value)} />
		<div class="ideas">{ideas.map((x) => <button type="button" key={x} aria-pressed={q === x} onClick={() => setQ(x)}>{x}</button>)}</div>
		<footer><button class="rtv-btn go" disabled={!q.trim()}>{t('Hand out the lanterns')}</button></footer></form>
}

export function Sky({ s, conn, leave }: { s: State, conn: RoomConn, leave: (over?: boolean) => void }) {
	const r = [...s.rounds].reverse().find((x) => x.sky && x.callId === s.call?.id), old = useRef(r?.state === 'revealed' ? r.id : 0), [body, setBody] = useState(''), [hide, setHide] = useState(''), [busy, setBusy] = useState(false)
	useEffect(() => { setBody('') }, [r?.id])
	const group = conn.sessions.find((x) => x.sid === conn.sid)?.group ?? 0
	if (!r || group || hide === r.id + r.state || old.current === r.id) return null // over before I came
	const up = r.state === 'revealed', here = Math.max(r.count, new Set(conn.sessions.filter((x) => x.inCall && x.admitted).map((x) => x.actor)).size)
	const cols = Math.max(1, Math.min(r.answers.length, innerWidth < 700 ? 2 : r.answers.length > 10 ? 6 : r.answers.length > 4 ? Math.ceil(r.answers.length / 2) : 4))
	return <section class={'rtv-sky' + (up ? ' up' : '')} aria-label={t('Lanterns')}>
		<Night rise={up ? 1 : 0.12 + 0.3 * (r.count / Math.max(1, here))} />
		<h2 dir="auto">{r.question}</h2>
		{up ? <ul class="fly" style={{ '--c': cols } as any}>{r.answers.map((x, i) => <li key={i} style={{ '--i': i, '--d': `${((i * 37) % 11) / 11}`, '--s': `${(i % 2 ? 1 : -1) * (6 + (i * 13) % 12)}px` } as any}><div class="lan"><p dir="auto">{x.body}</p></div><small>{x.name}</small></li>)}</ul>
			: r.mine === null ? <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); await attempt(() => conn.act('POST', `/rounds/${r.id}/answer`, { body: body.trim() })); setBusy(false) }}>
				<label class="lan big"><textarea ref={focus as any} dir="auto" value={body} maxLength={120} rows={4} placeholder={t('Write it on your lantern')} aria-label={t('Your thought')} onInput={(e) => setBody(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form!.requestSubmit() } }} /></label>
				<button class="rtv-btn go" disabled={busy || !body.trim()}><Icon name="lantern" />{t('Light it')}</button></form>
				: <div class="mine"><div class="lan big lit"><p dir="auto">{r.mine}</p></div><p>{t('Yours is lit. They rise when everybody is ready.')}</p></div>}
		<footer>{!up && <div class="count" role="status" aria-label={t('{a} of {b}', { a: r.count, b: here })}>{Array.from({ length: Math.min(here, 24) }, (_, i) => <i key={i} class={i < r.count ? 'on' : ''} />)}</div>}
			{!up && conn.member && <button class="rtv-btn" onClick={() => attempt(() => conn.act('POST', `/rounds/${r.id}/reveal`))}>{t('Let them rise')}</button>}
			{!up && <button class="rtv-btn" onClick={() => setHide(r.id + r.state)}>{t('Back to the meeting')}</button>}
			{up && <><button class="rtv-btn go" onClick={() => leave(conn.moderator)}>{conn.moderator ? t('End for everyone') : t('Leave quietly')}</button><button class="rtv-btn" onClick={() => setHide(r.id + r.state)}>{t('Keep talking')}</button></>}</footer>
	</section>
}
