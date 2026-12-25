import { useEffect, useRef, useState } from 'preact/hooks'
import { still, surface } from './gl'
import { hornSound } from './hornsound'
import { clock, t } from './nc'
import type { RoomConn } from './room'
import type { Person, State } from './types'
import { PeoplePicker } from './composer'
import { Avatar, Icon, attempt, toast } from './ui'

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

/** Members who are not in the call. */
export const missing = (s: State, conn: RoomConn) => s.members.filter((m) => !conn.sessions.some((x) => x.inCall && x.actor === m.id) && m.id !== s.me.id)
/** Calls one person; true when the horn was blown. */
export async function callIn(conn: RoomConn, uid: string, why = '') {
	const c = new AudioContext() // made inside the click, or it stays silent
	const ok = await attempt(async () => { await conn.act('POST', '/horn', { uid, why: why.trim() }); return true })
	if (ok) hornSound(c)
	setTimeout(() => void c.close(), 3500); return !!ok
}

/** Whom do we need? One touch on a name calls. A reason and somebody new are welcome, not required. */
export function HornCall({ s, conn, close }: { s: State, conn: RoomConn, close: () => void }) {
	const away = missing(s, conn), [why, setWhy] = useState(''), [called, setCalled] = useState<string[]>([]), [busy, setBusy] = useState(false), [add, setAdd] = useState<Person[]>([])
	const cv = useRef<HTMLCanvasElement>(null), power = useRef(0), on = useRef(false), [blown, setBlown] = useState(''), box = useRef<HTMLFormElement>(null); on.current = !!blown
	const active = s.points.find((p) => p.state === 'active')
	useEffect(() => { box.current?.focus(); const x = surface(cv.current!, WAVES, ({ gl, u, dt }) => { power.current += ((on.current ? 1 : 0) - power.current) * Math.min(1, dt * 5); gl.uniform1f(u('blow'), still() ? 0.4 : power.current) }, { fps: 40 }); return () => x?.stop() }, [])
	useEffect(() => { if (!blown) return; const i = setTimeout(() => (away.every((m) => called.includes(m.id)) ? close() : setBlown('')), 2400); return () => clearTimeout(i) }, [blown])
	const blow = async (list: { id: string, name: string }[]) => { if (busy) return; setBusy(true); for (const m of list) if (await callIn(conn, m.id, why)) { setCalled((x) => [...x, m.id]); setBlown(m.name) } setBusy(false) }
	const bring = async () => { const list = add; if (await attempt(async () => { await conn.act('POST', '/members', { members: list.map((p) => p.id) }); return true })) { setAdd([]); const near = list.filter((p) => !p.group && !p.mail); if (near.length) await blow(near); else toast(t('The invitation is on its way by mail.')) } }
	return <form ref={box} tabIndex={-1} class={'rtv-hornc' + (blown ? ' blown' : '')} onSubmit={(e) => e.preventDefault()} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }} aria-label={t('Blow the horn')}>
		<button type="button" class="rtv-ib out" aria-label={t('Close')} onClick={close}><Icon name="x" /></button>
		<div class="wave"><canvas ref={cv} aria-hidden="true" /><span><Icon name="horn" /></span></div>
		<h2 aria-live="polite">{blown ? t('The horn calls {name}.', { name: blown }) : away.length ? t('Touch a name to call') : t('Everybody invited is here')}</h2>
		{away.length > 0 && <ul class="call">{away.map((m) => <li key={m.id}><button type="button" disabled={busy || called.includes(m.id)} onClick={() => blow([m])}><Avatar id={m.id} name={m.name} size={40} /><b>{m.name}</b><span>{called.includes(m.id) ? <><Icon name="check" />{t('Called')}</> : <><Icon name="horn" />{t('Call')}</>}</span></button></li>)}</ul>}
		{away.length > 1 && away.length < 9 && called.length === 0 && <button type="button" class="rtv-btn go" disabled={busy} onClick={() => blow(away)}><Icon name="horn" />{t('Call everybody who is missing')}</button>}
		{(away.length > 0 || conn.moderator) && <input dir="auto" value={why} maxLength={160} placeholder={active ? t('For example: we need you for “{title}”', { title: active.title }) : t('For example: five minutes for the budget')} aria-label={t('Why? You can leave this empty.')} onInput={(e) => setWhy(e.currentTarget.value)} />}
		{conn.moderator && <div class="new"><PeoplePicker mail value={add} set={setAdd} exclude={s.members.map((m) => m.id)} />{add.length > 0 && <button type="button" class="rtv-btn go" disabled={busy} onClick={bring}><Icon name="horn" />{t('Invite and call')}</button>}</div>}
		<button type="button" class="rtv-btn s link" onClick={async () => { if (await attempt(async () => { await navigator.clipboard.writeText(s.room.link); return true })) toast(t('Link copied')) }}><Icon name="link" />{t('Copy the link for somebody else')}</button>
	</form>
}

/** Who has been called and is still on the way. */
export function Horns({ s, now }: { s: State, now: number }) {
	const list = (s.call?.horns ?? []).filter((h) => (h.reply === -1 ? now - h.at < 180 : h.reply === 0 ? now - h.replyAt < 25 : now < h.replyAt + h.reply * 60 + 120))
	return <>{list.map((h) => { const left = h.replyAt + h.reply * 60 - now; return <p key={h.uid} class={'horned' + (h.reply > 0 ? ' yes' : h.reply === 0 ? ' no' : '')}>
		<span class="ring" style={{ '--p': h.reply > 0 ? Math.max(0, Math.min(1, 1 - left / (h.reply * 60))) : 0 } as any}><Avatar id={h.uid} name={h.name} size={34} /></span>
		{h.reply > 0 ? left > 0 ? <>{t('{name} is on the way', { name: h.name })} <b>{clock(left)}</b></> : t('{name} should be here any moment', { name: h.name }) : h.reply === 0 ? t('{name} can not come now', { name: h.name }) : t('The horn calls {name} …', { name: h.name })}</p> })}</>
}
