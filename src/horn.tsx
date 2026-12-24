import { useEffect, useRef, useState } from 'preact/hooks'
import { still, surface } from './gl'
import { hornSound } from './hornsound'
import { clock, t } from './nc'
import type { RoomConn } from './room'
import type { State } from './types'
import { Avatar, Icon, attempt, focus } from './ui'

/* Rings of sound that run out over the dark, bent like breath in cold air. */
const WAVES = `#version 300 es
precision highp float; uniform vec3 res; uniform float time, blow; out vec4 o;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 x) { vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main() {
	vec2 p = (gl_FragCoord.xy / res.z - res.xy * .5) / (min(res.x, res.y) * .5); vec2 a = p / max(length(p), .001); float d = length(p) + .07 * (n(a * 2.4 + vec2(9., time * .4)) - .5) + .03 * (n(p * 5. + time * .3) - .5), v = 0.;
	for (int i = 0; i < 6; i++) { float k = fract(time * (.13 + .22 * blow) + float(i) / 6.), w = mix(.012, .05, k); v += exp(-pow((d - .24 - k * .86) / w, 2.)) * pow(1. - k, 1.5) * smoothstep(0., .08, k); }
	float core = exp(-max(d - .24, 0.) * 6.) * (.35 + .5 * blow), smoke = n(p * 3. - vec2(0., time * .25)) * n(p * 6. + time * .2) * smoothstep(1., .3, d);
	vec3 c = vec3(1., .72, .28) * v * (.40 + 1.1 * blow) + vec3(1., .46, .14) * core + vec3(.9, .5, .2) * smoke * (.35 + blow); c = 1. - exp(-c * 1.3); c *= smoothstep(1., .80, length(p)); o = vec4(c, clamp(max(c.r, c.g), 0., 1.));
}`

/** Whom do we need, and why? */
export function HornCall({ s, conn, close }: { s: State, conn: RoomConn, close: () => void }) {
	const away = s.members.filter((m) => !conn.sessions.some((x) => x.inCall && x.actor === m.id)), [who, setWho] = useState(away.length === 1 ? away[0].id : ''), [why, setWhy] = useState(''), [blown, setBlown] = useState(false)
	const cv = useRef<HTMLCanvasElement>(null), power = useRef(0), on = useRef(false); on.current = blown
	const active = s.points.find((p) => p.state === 'active'), one = away.find((m) => m.id === who)
	useEffect(() => { const x = surface(cv.current!, WAVES, ({ gl, u, dt }) => { power.current += ((on.current ? 1 : 0) - power.current) * Math.min(1, dt * 5); gl.uniform1f(u('blow'), still() ? 0.4 : power.current) }, { fps: 40 }); return () => x?.stop() }, [])
	useEffect(() => { if (!blown) return; const i = setTimeout(close, 2900); return () => clearTimeout(i) }, [blown])
	const blow = async (e: Event) => { e.preventDefault(); const c = new AudioContext(); if (await attempt(() => conn.act('POST', '/horn', { uid: who, why: why.trim() }))) { hornSound(c); setBlown(true) } setTimeout(() => void c.close(), 3500) }
	return <form class={'rtv-hornc' + (blown ? ' blown' : '')} onSubmit={blow} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} aria-label={t('Blow the horn')}>
		<button type="button" class="rtv-ib out" aria-label={t('Close')} onClick={close}><Icon name="x" /></button>
		<div class="wave"><canvas ref={cv} aria-hidden="true" /><span>{one ? <Avatar id={one.id} name={one.name} size={92} /> : <Icon name="horn" />}</span></div>
		{blown ? <div role="status"><h2>{t('The horn calls {name}.', { name: one?.name ?? '' })}</h2></div> : <>
			<h2>{t('Whom do you need?')}</h2>
			<div class="pick" role="radiogroup" aria-label={t('Whom do you need?')}>{away.map((m) => <button type="button" key={m.id} role="radio" aria-checked={who === m.id} onClick={() => setWho(m.id)}><Avatar id={m.id} name={m.name} size={30} />{m.name}</button>)}</div>
			<input ref={focus} dir="auto" value={why} maxLength={160} placeholder={active ? t('For example: we need you for “{title}”', { title: active.title }) : t('For example: five minutes for the budget')} aria-label={t('Why?')} onInput={(e) => setWhy(e.currentTarget.value)} />
			<footer><button class="rtv-btn go" disabled={!who}><Icon name="horn" />{t('Blow the horn')}</button></footer></>}
	</form>
}

/** Who has been called and is still on the way. */
export function Horns({ s, now }: { s: State, now: number }) {
	const list = (s.call?.horns ?? []).filter((h) => (h.reply === -1 ? now - h.at < 180 : h.reply === 0 ? now - h.replyAt < 25 : now < h.replyAt + h.reply * 60 + 120))
	return <>{list.map((h) => { const left = h.replyAt + h.reply * 60 - now; return <p key={h.uid} class={'horned' + (h.reply > 0 ? ' yes' : h.reply === 0 ? ' no' : '')}>
		<span class="ring" style={{ '--p': h.reply > 0 ? Math.max(0, Math.min(1, 1 - left / (h.reply * 60))) : 0 } as any}><Avatar id={h.uid} name={h.name} size={34} /></span>
		{h.reply > 0 ? left > 0 ? <>{t('{name} is on the way', { name: h.name })} <b>{clock(left)}</b></> : t('{name} should be here any moment', { name: h.name }) : h.reply === 0 ? t('{name} can not come now', { name: h.name }) : t('The horn calls {name} …', { name: h.name })}</p> })}</>
}
