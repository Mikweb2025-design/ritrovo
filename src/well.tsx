import { createPortal } from 'preact/compat'
import { useEffect, useRef, useState } from 'preact/hooks'
import { cue } from './cues'
import { still, surface } from './gl'
import { asset, n, t, when } from './nc'
import type { RoomConn } from './room'
import type { Coin, Message } from './types'
import { attempt, Avatar, focus, Icon, Modal, toast } from './ui'
import { nearest, type WellMeta } from './wellcard'

/* The well: a picture of stone, and water that is painted on top of it. */
const REACH = .497
const WATER = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time, drop, rise, glow, coins, bad; uniform sampler2D stone;
out vec4 o;
float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float ring(vec2 p, vec2 c, float t, float f) { float d = length(p - c), e = t * .34; return t <= 0. ? 0. : sin((d - e) * f) * exp(-abs(d - e) * 9.) * exp(-t * .9) ; }
const vec2 HIT = vec2(.05, -.03);
float high(vec2 p) {
	float s = .16 * (ns(p * 5. + time * .22) + ns(p * 9. - time * .3 + 4.) * .5);
	s += ring(p, HIT, drop - .78, 46.) * .62 + ring(p, HIT, drop - 1.02, 40.) * .3;
	s += sin(length(p) * 34. - time * 5.) * .10 * smoothstep(.6, .0, length(p)) * rise * (1. - rise) * 4.;
	float w = mod(time, 7.); vec2 q = vec2(h(vec2(floor(time / 7.), 1.)), h(vec2(floor(time / 7.), 2.))) * .5 - .25; s += ring(p, q, w, 60.) * .16;
	return s;
}
float ell(vec2 p, vec2 r) { return (length(p / r) - 1.) * min(r.x, r.y); }
void main() {
	vec2 uv = gl_FragCoord.xy / (res.xy * res.z), p = (uv * 2. - 1.) * .8; float r = length(p);
	vec3 c = texture(stone, vec2(p.x, -p.y) * .5 + .5).rgb;
	float flick = .94 + .06 * sin(time * 7.3) * sin(time * 3.1); c *= mix(1., flick, .8);
	vec2 e = vec2(.004, 0.); float a = high(p), bx = high(p + e.xy) - a, by = high(p + e.yx) - a; vec3 nn = normalize(vec3(-bx, -by, .012));
	float in_ = 1. - smoothstep(${REACH.toFixed(3)} - .012, ${REACH.toFixed(3)}, r);
	vec2 q = p + nn.xy * .05;
	vec3 deep = mix(vec3(.006, .020, .040), vec3(.012, .070, .105), smoothstep(.55, 0., length(q)));
	// what lies on the ground glints now and then
	for (int i = 0; i < 12; i++) { if (float(i) >= coins) break; float k = float(i); vec2 at = vec2(cos(k * 2.399 + .7), sin(k * 2.399 + .7)) * (.09 + .085 * sqrt(k)); at.y *= .96; vec2 d = q - at; float an = h(vec2(k, 3.)) * 6.28; d = mat2(cos(an), -sin(an), sin(an), cos(an)) * d;
		float disc = smoothstep(.004, -.004, ell(d, vec2(.036, .031))), rim = smoothstep(.006, .0, abs(ell(d, vec2(.030, .025)))); float g = pow(.5 + .5 * sin(time * (.5 + h(vec2(k, 9.)) * .7) + k * 2.1 + d.x * 40.), 6.);
		deep = mix(deep, vec3(.30, .20, .07) * (.42 + rim * .5) + vec3(1., .78, .36) * g * .5, disc * .78 * (1. - rise)); }
	// the moon and the stars lie on the water
	vec2 m = mix(p, q, .45) - vec2(.17, .21); float moon = smoothstep(.088, .080, length(m)); float sea = ns(m * 26. + 3.) * .55 + ns(m * 60.) * .2; deep = mix(deep, vec3(.86, .92, 1.) * (.96 - sea * .42), moon * .82 * (1. - glow * .92)); deep += vec3(.22, .34, .52) * exp(-length(m) * 8.) * .46;
	vec2 sg = floor(q * 34.); float st = h(sg); vec2 sf = fract(q * 34.) - .5; deep += vec3(.8, .9, 1.) * step(.955, st) * smoothstep(.16, .0, length(sf)) * (.35 + .35 * sin(time * 1.4 + st * 90.));
	// torches at the edge
	float s1 = pow(max(0., dot(nn, normalize(vec3(-.55, -.45, .75)))), 26.), s2 = pow(max(0., dot(nn, normalize(vec3(.6, -.3, .78)))), 30.); deep += vec3(1., .58, .22) * (s1 + s2 * .7) * .42 * flick;
	deep += vec3(.5, .75, 1.) * pow(max(0., nn.x * .7 + nn.y * .6), 2.) * .25;
	// they rise: light comes up from below
	vec3 warm = mix(vec3(1., .70, .26), vec3(.52, .66, 1.), bad); float ray = .6 + .4 * ns(vec2(atan(q.y, q.x) * 5., time * .5)); deep += warm * glow * (exp(-length(q) * 5.6) * .95 + .16 * ray * smoothstep(.55, .1, length(q)));
	deep *= 1. - .62 * smoothstep(.34, ${REACH.toFixed(3)}, r);
	c = mix(c, deep, in_);
	float lip = smoothstep(.0, .10, r - ${REACH.toFixed(3)}) * smoothstep(.17, .10, r - ${REACH.toFixed(3)}); c += warm * glow * (.20 * (1. - in_) * exp(-(r - .5) * 6.)) + vec3(.25, .45, .6) * lip * .05;
	// one coin on its way down
	if (drop > 0. && drop < 1.9) { float f = clamp(drop / .78, 0., 1.), sink = clamp((drop - .78) / 1.1, 0., 1.); vec2 at = mix(vec2(.62, -.92), HIT, f * (2. - f)) + vec2(sin(sink * 7.) * .02, 0.); at.y += sin(f * 3.1416) * .10 * (1. - f); float size = mix(mix(.17, .058, f), .034, sink), turn = drop * (f < 1. ? 15. : 4.); vec2 d = p - at + nn.xy * .05 * step(1., f); float fl = max(.16, abs(cos(turn))); float el = ell(d, vec2(size, size * fl)); float disc = smoothstep(.004, -.004, el);
		float edge = smoothstep(size * .20, size * .12, -el); float relief = ns(d / size * 5. + 9.); vec3 gold = mix(vec3(.55, .32, .08), vec3(1., .84, .46), clamp(.5 + .5 * sin(turn * .5 + (d.x - d.y) / size * 1.6), 0., 1.)); gold *= .74 + edge * .34 + relief * .22; gold += vec3(1., .95, .8) * pow(max(0., sin(turn + d.x / size)), 18.) * .9;
		c *= 1. - .35 * smoothstep(size * 1.6, 0., length(p - at - vec2(.03, -.05) * (1. - f) )) * (1. - f); c = mix(c, gold * mix(vec3(1.), vec3(.20, .42, .55), sink), disc * (1. - sink * sink)); }
	float gr = h(gl_FragCoord.xy + fract(time)) - .5; c += gr * .012; c *= 1. - .30 * smoothstep(.62, 1.1, r); o = vec4(c, 1.);
}`

function Water({ coins, drop, risen, bad }: { coins: number, drop: number, risen: boolean, bad: boolean }) {
	const cv = useRef<HTMLCanvasElement>(null), [flat, setFlat] = useState(false), want = useRef({ coins, drop, risen, bad }), brush = useRef<ReturnType<typeof surface>>(null); want.current = { coins, drop, risen, bad }
	useEffect(() => { if (still()) brush.current?.wake() })
	useEffect(() => {
		const small = matchMedia('(pointer: coarse)').matches || innerWidth < 800, img = new Image(); let tex: WebGLTexture | null = null, up = false, rise = want.current.risen ? 1 : 0
		img.src = asset('img/hall/well.webp'); img.onload = () => { up = true; brush.current?.wake() }
		const x = brush.current = surface(cv.current!, WATER, ({ gl, u, dt }) => {
			if (!tex) { tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([20, 20, 24, 255])) }
			if (up) { up = false; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img) }
			const w = want.current; rise = still() ? +w.risen : rise + (+w.risen - rise) * Math.min(1, dt * 1.1)
			gl.uniform1i(u('stone'), 0); gl.uniform1f(u('coins'), Math.min(12, w.coins)); gl.uniform1f(u('rise'), rise); gl.uniform1f(u('glow'), rise); gl.uniform1f(u('bad'), +w.bad); gl.uniform1f(u('drop'), w.drop ? (performance.now() - w.drop) / 1000 : 0)
		}, { fps: small ? 30 : 40, calm: true, lost: () => setFlat(true), scale: () => (small ? 1.2 : Math.min(1.5, devicePixelRatio || 1)) })
		if (!x) setFlat(true)
		return () => x?.stop()
	}, [])
	return flat ? <div class={'flat' + (risen ? ' up' : '')} /> : <canvas ref={cv} aria-hidden="true" />
}

const feel = (v: number) => (v < 13 ? t('surely not') : v < 38 ? t('rather not') : v < 63 ? t('half and half') : v < 88 ? t('rather yes') : t('surely yes'))
const day = (days: number) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(9, 0, 0, 0); return d }
const iso = (d: Date) => new Date(+d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
/** The day on which the coins rise. */
function Day({ v, set, label }: { v: string, set: (v: string) => void, label: string }) {
	const some: [string, string][] = [[t('In a week'), iso(day(7))], [t('In a month'), iso(day(30))], [t('In three months'), iso(day(91))]]
	return <div class="day" role="group" aria-label={label}><span>{label}</span><div>{some.map(([l, d]) => <button type="button" key={l} aria-pressed={v === d} onClick={() => set(d)}>{l}</button>)}<input type="date" value={v} min={iso(day(1))} aria-label={t('Another day')} onInput={(e) => set(e.currentTarget.value)} /></div></div>
}
const secs = (v: string) => { const d = new Date(v + 'T09:00'); return +d / 1000 | 0 }

/** Looks into a well: throws a coin, waits, or sees them rise. */
export function Well({ m: given, conn, close, changed }: { m: Message, conn: RoomConn, close: () => void, changed?: () => void }) {
	const s = conn.state!, live = s.wells?.find((x) => x.id === given.id) ?? s.messages.find((x) => x.id === given.id), [fresh, setFresh] = useState<Message | null>(null), m = live ?? fresh ?? given, // an old one is not among the newest messages
		 w = m.meta?.well as WellMeta | undefined, me = s.me.id, coins = m.coins ?? []
	const [mine, setMine] = useState<{ pct: number, why: string, until: number } | null | undefined>(undefined), [record, setRecord] = useState<{ told: number, sure: number, right: number } | null>(null)
	const [pct, setPct] = useState(50), [why, setWhy] = useState(''), [edit, setEdit] = useState(false), [drop, setDrop] = useState(0), [busy, setBusy] = useState(false), [later, setLater] = useState(false), [on, setOn] = useState(iso(day(30))), [early, setEarly] = useState(false), [lost, setLost] = useState(false)
	const told = !!w && !m.wants && w.came !== undefined, ripe = !!w && !told && w.due <= conn.now()
	const load = () => conn.api('GET', `/wells/${given.id}`).then((r) => { if (r.m) setFresh(r.m); setMine(r.coin); setRecord(r.record); if (r.coin) { setPct(r.coin.pct); setWhy(r.coin.why) } setLost(false) }).catch(() => setLost(true))
	useEffect(() => { void load() }, [given.id, told, !live])
	useEffect(() => { if (told) cue('whole') }, [told])
	useEffect(() => { if (!w || m.deleted) close() }, [!w, m.deleted])
	if (!w) return null
	const send = async () => { if (busy) return; setBusy(true); if (await attempt(() => conn.act('POST', `/wells/${m.id}/coin`, { pct, why: why.trim() }))) { setDrop(performance.now()); window.setTimeout(() => cue('drop'), still() ? 0 : 740); setEdit(false); await load(); changed?.() } setBusy(false) }
	const tell = async (came: boolean) => { if (busy) return; setBusy(true); await attempt(() => conn.act('POST', `/wells/${m.id}/tell`, { came }).finally(() => changed?.())); await load(); setBusy(false); setEarly(false) }
	const wait = async () => { if (busy) return; setBusy(true); if (await attempt(() => conn.act('POST', `/wells/${m.id}/wait`, { due: secs(on) }).finally(() => changed?.()))) { setLater(false); toast(t('The coins stay down until {date}.', { date: when(secs(on)) })) } setBusy(false) }
	const off = (c: Coin) => Math.abs((c.pct ?? 50) - (w.came ? 100 : 0)), best = told ? nearest(coins, w.came!) : [], list = [...coins].sort((a, b) => off(a) - off(b)), mean = coins.length ? Math.round(coins.reduce((a, c) => a + (c.pct ?? 0), 0) / coins.length) : 0
	const can = mine === null || edit, sunk = !!mine && mine.until <= conn.now()
	return createPortal(<div class="rtv rtv-wellbox"><Modal title={t('The well')} onClose={close} wide><div class="rtv-wellsee">
		<div class="eye" style={{ '--well': `url(${asset('img/hall/well.webp')})` } as any}><Water coins={told ? 0 : coins.length} drop={still() ? 0 : drop} risen={told} bad={told && !w.came} />
			{told && list.slice(0, 12).map((c, i) => { const k = Math.min(12, list.length), a = i * (k < 6 ? 6.283 / k : 2.399) - 1.57, r = best.includes(c) && best.length === 1 ? 0 : 11 + off(c) * .15; return <span key={c.id} class={'coin' + (best.includes(c) ? ' best' : '')} style={{ left: `${50 + Math.cos(a) * r}%`, top: `${50 + Math.sin(a) * r}%`, '--d': `${.5 + i * .13}s` } as any}><Avatar id={c.id} name={c.name} size={40} /><b>{c.pct}%</b></span> })}</div>
		<div class="say"><p class="q" dir="auto">{m.body}</p>
			{told ? <>
				<p class={'came' + (w.came ? '' : ' no')}>{w.came ? t('It came true.') : t('It did not come true.')} <small>{coins.length > 0 && t('The table had expected it at {n} %.', { n: mean })}</small></p>
				<ul>{list.map((c) => <li key={c.id} class={best.includes(c) ? 'best' : ''}><Avatar id={c.id} name={c.name} size={26} /><div><b>{c.id === me ? t('You') : c.name}</b>{c.why && <span dir="auto">{c.why}</span>}</div><em>{c.pct}%</em></li>)}</ul>
				{record && record.sure > 0 && <p class="tip"><Icon name="well" />{n('Whenever you were sure in this room, you were right {a} out of %n time.', 'Whenever you were sure in this room, you were right {a} out of %n times.', record.sure, { a: record.right })}</p>}
				{conn.member && (w.by === me || (conn.moderator && s.room.kind !== 'direct')) && <button class="lnk" disabled={busy} onClick={() => tell(!w.came)}>{w.came ? t('Correct it: it did not come true') : t('Correct it: it came true')}</button>}
			</> : later ? <><Day v={on} set={setOn} label={t('When will it show?')} /><footer><button class="rtv-btn" onClick={() => setLater(false)}>{t('Cancel')}</button><button class="rtv-btn go" disabled={busy || !(secs(on) > conn.now())} onClick={wait}>{t('Wait until then')}</button></footer></>
			: (ripe || early) && conn.member ? <><h3>{t('Did it come true?')}</h3><p class="tip">{t('Then the coins rise, and everybody sees what the others had thought.')}</p>
				<div class="yn"><button class="rtv-btn go" disabled={busy} onClick={() => tell(true)}>{t('Yes, it did')}</button><button class="rtv-btn" disabled={busy} onClick={() => tell(false)}>{t('No, it did not')}</button></div><button class="lnk" onClick={() => (early && !ripe ? setEarly(false) : setLater(true))}>{early && !ripe ? t('Back') : t('It is too early to say')}</button></>
			: ripe ? <p class="tip">{t('The day has come. Somebody from the room now says how it went.')}</p>
			: mine === undefined ? lost ? <><p class="tip">{t('That could not be loaded.')}</p><button class="rtv-btn go" onClick={() => { setLost(false); void load() }}>{t('Try again')}</button></> : <div class="rtv-wait" /> : can ? <form onSubmit={(e) => { e.preventDefault(); void send() }}>
				<label class="how"><span>{t('How sure are you that it comes true?')}</span><output>{pct}% <small>{feel(pct)}</small></output><input type="range" min={0} max={100} step={5} value={pct} style={{ '--p': pct + '%' } as any} aria-valuetext={`${pct}% ${feel(pct)}`} onInput={(e) => setPct(+e.currentTarget.value)} /></label>
				<input class="why" dir="auto" value={why} maxLength={300} placeholder={t('Why do you think so? (optional)')} aria-label={t('Why do you think so? (optional)')} onInput={(e) => setWhy(e.currentTarget.value)} />
				<button class="rtv-btn go" disabled={busy}><Icon name="well" />{t('Let the coin fall')}</button><p class="tip">{t('Nobody sees what you think until the coins rise: {date}', { date: when(w.due) })}</p></form>
			: <><p class="lies"><b>{mine!.pct}%</b> {feel(mine!.pct)}{mine!.why && <span dir="auto">{mine!.why}</span>}</p><p class="tip">{t('Your coin lies in the well. It rises with the others: {date}', { date: when(w.due) })}</p>
				{!sunk && <button class="lnk" onClick={() => setEdit(true)}>{t('Think again')}</button>}</>}
			{!told && !ripe && !early && !later && conn.member && !can && <button class="lnk" onClick={() => setEarly(true)}>{t('It is already clear how it went')}</button>}
			{!told && coins.length > 0 && <p class="who">{coins.slice(0, 10).map((c) => <Avatar key={c.id} id={c.id} name={c.name} size={26} />)}<small>{n('%n coin in the well', '%n coins in the well', coins.length)}</small></p>}
		</div></div></Modal></div>, document.body)
}

/** Digs a new one: what is expected, and when it will show. */
export function Dig({ conn, first = '', moment = 0, thread = 0, close, done }: { conn: RoomConn, first?: string, moment?: number, thread?: number, close: () => void, done?: () => void }) {
	const [q, setQ] = useState(first), [on, setOn] = useState(iso(day(30))), [busy, setBusy] = useState(false), good = !!q.trim() && secs(on) > conn.now()
	const go = async () => { if (busy || !good) return; setBusy(true); if (await attempt(() => conn.act('POST', '/wells', { body: q.trim(), due: secs(on), moment, thread }))) { done?.(); toast(t('The well is in the chat. Everybody can throw a coin now.')); close() } else setBusy(false) }
	return createPortal(<div class="rtv rtv-wellbox"><Modal title={t('The well')} onClose={close} wide><form class="rtv-wellsee" onSubmit={(e) => { e.preventDefault(); void go() }}>
		<div class="eye" style={{ '--well': `url(${asset('img/hall/well.webp')})` } as any}><Water coins={0} drop={0} risen={false} bad={false} /></div>
		<div class="say"><h3>{t('What do you all expect in secret?')}</h3><p class="tip">{t('Everybody throws a coin into the well: how sure they are, and why. On the day you choose they rise, and you see who felt it best.')}</p>
			<label class="f"><span>{t('What should come true?')}</span><textarea ref={focus as any} rows={2} dir="auto" value={q} maxLength={500} placeholder={t('The new shop is open by Easter')} onInput={(e) => setQ(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); void go() } }} /></label>
			<Day v={on} set={setOn} label={t('When will it show?')} /><footer><button type="button" class="rtv-btn" onClick={close}>{t('Cancel')}</button><button class="rtv-btn go" disabled={!good || busy}>{t('Open the well')}</button></footer></div></form></Modal></div>, document.body)
}
