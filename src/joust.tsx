import { useEffect, useRef, useState } from 'preact/hooks'
import { still, surface } from './gl'
import { n, t } from './nc'
import type { RoomConn } from './room'
import type { Joust, State } from './types'
import { Icon, attempt, focus, useEscape } from './ui'

/* Two shields of enamel and gold, two lances. `ride` brings them together, `hit` is the time since they met, `lose` who breaks (3: both lances, no shield). */
const FIELD = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time, ride, hit, lose, picka, pickb; out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 x) { vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float shield(vec2 q) { q.x = abs(q.x); float side = q.y > .2 ? q.x - .5 : length(q - vec2(-.65, .2)) - 1.15; return max(side, q.y - .62 + .05 * cos(q.x * 6.28)); }
float star(vec2 q) { float a = atan(q.x, q.y), r = length(q); a = mod(a + .3927, .7854) - .3927; return r * cos(a) + abs(r * sin(a)) * 1.9 - .235; }
float crown(vec2 q) { q.x = abs(q.x); q.y += .02; float base = max(q.x - .23, abs(q.y + .13) - .045), teeth = max(max(q.x - .25, -q.y - .10), q.y - .05 - .16 * abs(1. - 2. * fract(q.x / .24 + .5)) ); return min(min(base, teeth), min(length(q - vec2(0., .245)) - .04, length(q - vec2(.24, .245)) - .04)); }
float lines(vec2 q, float who) { return who < .5 ? star(q + vec2(0., .02)) : crown(q + vec2(0., .02)); }
float high(vec2 q, float who) {
	float d = shield(q), rim = smoothstep(0., -.03, d) - .65 * smoothstep(-.085, -.105, d), e = lines(q, who);
	return rim * .055 + smoothstep(.02, -.03, e) * step(d, -.12) * .035 + .02 * smoothstep(.55, 0., length(q));
}
vec4 arms(vec2 q, float who, float lit) {
	float d = shield(q); if (d > .01) return vec4(0.);
	float e = .004; vec3 n = normalize(vec3(high(q - vec2(e, 0.), who) - high(q + vec2(e, 0.), who), high(q - vec2(0., e), who) - high(q + vec2(0., e), who), .009)); n = normalize(n + vec3(q.x * .55, q.y * .35, 0.));
	vec3 l = normalize(vec3(-.45, .7, .6)); float dif = max(0., dot(n, l)), spec = pow(max(0., reflect(-l, n).z), 26.), gold = max(smoothstep(-.105, -.09, d), smoothstep(.012, -.004, lines(q, who)));
	float part = who < .5 ? step(0., q.x * (q.y - .05)) : step(.5, fract((q.x + q.y) * 2.2)); vec3 field = who < .5 ? mix(vec3(.02, .10, .42), vec3(.05, .24, .78), part) : mix(vec3(.42, .015, .05), vec3(.74, .05, .10), part);
	field *= .85 + .3 * noise(q * 14.); vec3 c = mix(field * (.35 + .95 * dif) + vec3(.6, .7, 1.) * spec * .55, mix(vec3(.34, .16, .03), vec3(1., .74, .28), .2 + .8 * dif) + vec3(1., .92, .7) * spec * 1.1, gold);
	float sweep = smoothstep(.10, 0., abs(q.x + q.y * .5 - fract(time * .16 + who * .5) * 5. + 2.)); c += vec3(1., .95, .8) * sweep * .28;
	c *= .82 + .55 * lit; return vec4(c, smoothstep(.006, -.006, d));
}
vec4 lance(vec2 q, float len, float who) { // from the hand at 0 to the tip at len
	float k = clamp(q.x / len, 0., 1.), w = mix(.085, .016, k), d = abs(q.y) - w; if (q.x < -.05 || q.x > len || d > .006) return vec4(0.);
	float z = sqrt(max(0., 1. - pow(q.y / w, 2.))), s = step(.5, fract(q.x * 3. + q.y * 2.4)); vec3 c = mix(vec3(.93, .88, .78), who < .5 ? vec3(.08, .28, .82) : vec3(.78, .07, .12), s) * (.30 + .85 * z); c += pow(z, 9.) * .25; if (k > .93) c = vec3(.75, .80, .9) * (.4 + .8 * z);
	return vec4(c, smoothstep(.006, -.004, d));
}
void over(inout vec4 a, vec4 b) { a = vec4(mix(a.rgb, b.rgb, b.a), max(a.a, b.a)); }
void main() {
	vec2 p = (gl_FragCoord.xy / res.z - res.xy * .5) / (res.y * .5); float wide = res.x / res.y, S = min(1., wide / 2.1) * 1.02; p /= S; wide /= S;
	float shake = hit >= 0. ? exp(-hit * 5.) * .05 : 0.; p += shake * vec2(sin(time * 91.), cos(time * 77.));
	float far = min(wide * .52, 1.45), x = mix(far, .60, ride), back = hit >= 0. ? (1. - exp(-hit * 3.)) * (far - .60) : 0.; vec4 c = vec4(0.);
	// torchlight and dust
	float glowA = exp(-length(p - vec2(-x - back, 0.)) * 1.5) * (.35 + picka), glowB = exp(-length(p - vec2(x + back, 0.)) * 1.5) * (.35 + pickb); vec3 bg = vec3(.12, .34, 1.) * glowA * .55 + vec3(1., .16, .16) * glowB * .55; bg += vec3(1., .62, .25) * noise(p * 3. + vec2(time * .4 * (ride > .0 ? 3. : 1.), 0.)) * smoothstep(-.3, -1., p.y) * .16 * (1. + ride * 2.);
	c = vec4(bg, clamp(max(bg.r, max(bg.g, bg.b)) * .9, 0., .8));
	bool split = hit >= 0.;
	for (int i = 0; i < 2; i++) {
		float who = float(i), s = who < .5 ? -1. : 1.; bool down = split && (abs(lose - who - 1.) < .1), broken = split && (down || lose > 2.5); vec2 m = vec2(s * (x + back * (down ? .2 : 1.)), .03 * sin(time * (ride > 0. && !split ? 17. : 1.3) + who * 2.) * (ride > 0. && !split ? 1.2 : .6)), q = p - m;
		vec2 a = vec2(-s * q.x, q.y + .12 + .10 * q.x * s * (1. - ride)); if (!broken) over(c, lance(a, 1.22, who)); else { vec4 y = lance(a, .42 + .05 * noise(vec2(q.y * 60., 1.)), who); if (down) y.a *= smoothstep(2., 1., hit); over(c, y); }
		float lit = who < .5 ? picka : pickb;
		if (!down) over(c, arms(q, who, lit));
		else for (int k = 0; k < 11; k++) { // the pieces fly, each around its own middle
			float f = float(k); vec2 mid = vec2(hash(vec2(f, 1.)) - .5, hash(vec2(f, 7.)) * 1.3 - .72), v = vec2(s * (.5 + 1.2 * hash(vec2(f, 3.))) + mid.x * 1.6, mid.y * 1.5 + .9); float w = (hash(vec2(f, 5.)) - .5) * 9. * hit; vec2 g = q - mid - v * hit - vec2(0., -2.1) * hit * hit; g = mat2(cos(w), -sin(w), sin(w), cos(w)) * g;
			if (dot(g, g) > .5) continue; vec2 r = g + mid; float best = 9., own = dot(g, g); for (int j = 0; j < 11; j++) if (j != k) { float h = float(j); vec2 u = r - vec2(hash(vec2(h, 1.)) - .5, hash(vec2(h, 7.)) * 1.3 - .72); best = min(best, dot(u, u)); }
			if (own < best) { vec4 y = arms(r, who, .1); y.rgb += vec3(1., .5, .2) * smoothstep(.05, 0., best - own) * exp(-hit * 2.); y.a *= smoothstep(2.4, 1.4, hit); over(c, y); }
		}
	}
	if (split) {
		float d = length(p), flash = exp(-hit * 7.), wave = smoothstep(.10, 0., abs(d - hit * 3.2)) * exp(-hit * 3.5); vec3 f = vec3(1., .93, .75) * (flash * exp(-d * .9) * 2.2 + wave * .9);
		for (int i = 0; i < 34; i++) { float k = float(i), a = hash(vec2(k, 2.)) * 6.2832, v = .7 + 2.6 * hash(vec2(k, 4.)); vec2 e = vec2(cos(a), sin(a) * .8 + .25) * v * (1. - exp(-hit * 1.7)) - vec2(0., 1.1) * hit * hit * .7; f += vec3(1., .66, .25) * .0011 / (dot(p - e, p - e) + .0006) * exp(-hit * (1.2 + hash(vec2(k, 8.)))) * .5; }
		c.rgb += f; c.a = max(c.a, clamp(max(f.r, f.g), 0., 1.));
	}
	c.rgb = min(c.rgb, vec3(1.)); o = vec4(c.rgb * c.a, c.a);
}`

const RIDE = 1500
/** The field. When `end` arrives the riders meet; `met` tells when it is decided. */
function Field({ end, pick, met }: { end: Joust['end'], pick: number, met: () => void }) {
	const cv = useRef<HTMLCanvasElement>(null), brush = useRef<ReturnType<typeof surface>>(null), [flat, setFlat] = useState(false), now = useRef({ end, pick, met, at: 0, told: false })
	now.current.end = end; now.current.pick = pick; now.current.met = met
	useEffect(() => {
		let a = 0, b = 0
		const x = surface(cv.current!, FIELD, ({ gl, u, dt }) => {
			const c = now.current, k = still() ? 1 : Math.min(1, dt * 7); a += (+(c.pick === 1) - a) * k; b += (+(c.pick === 2) - b) * k
			if (c.end && !c.at) c.at = performance.now()
			const ms = c.at ? performance.now() - c.at : 0, r = Math.min(1, ms / RIDE), hit = c.at && ms >= RIDE ? (ms - RIDE) / 1000 : -1, w = c.end?.winner ?? 0
			gl.uniform1f(u('ride'), still() && c.at ? 1 : r * r * r); gl.uniform1f(u('hit'), still() && c.at ? 3 : hit); gl.uniform1f(u('lose'), !c.at ? 0 : w === 0 ? 3 : 3 - w); gl.uniform1f(u('picka'), c.at ? +(w === 1) : a); gl.uniform1f(u('pickb'), c.at ? +(w === 2) : b)
		}, { fps: () => now.current.at ? 60 : 30, lost: () => setFlat(true), scale: () => Math.min(1.5, devicePixelRatio || 1) })
		brush.current = x; if (!x) setFlat(true)
		return () => x?.stop()
	}, [])
	useEffect(() => { if (still()) brush.current?.wake() }, [pick, !!end])
	useEffect(() => { if (!end) return; const i = setTimeout(() => now.current.met(), still() ? 50 : RIDE + 350); return () => clearTimeout(i) }, [!!end])
	return <div class={'field' + (flat ? ' flat' : '')} aria-hidden="true"><canvas ref={cv} />{flat && <><i class="a" /><i class="b" /></>}</div>
}

export function JoustAsk({ conn, close }: { conn: RoomConn, close: () => void }) {
	const [a, setA] = useState(''), [b, setB] = useState(''), [busy, setBusy] = useState(false)
	const go = async (e: Event) => { e.preventDefault(); if (busy) return; setBusy(true); if (await attempt(() => conn.act('POST', '/joust', { a: a.trim(), b: b.trim() }))) close(); setBusy(false) }
	return <form class="rtv-joust ask" onSubmit={go} aria-label={t('Joust')} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}>
		<button type="button" class="rtv-ib out" aria-label={t('Close')} onClick={close}><Icon name="x" /></button>
		<Field end={null} pick={a.trim() && !b.trim() ? 1 : b.trim() && !a.trim() ? 2 : 0} met={() => {}} />
		<h2>{t('Two proposals, one winner')}</h2>
		<p class="tip">{t('Everybody takes a side in secret and says why. Then all read the reasons, without names, and choose once more. In the end you also see how many were convinced.')}</p>
		<div class="two"><input ref={focus} class="a" dir="auto" value={a} maxLength={160} placeholder={t('One proposal')} aria-label={t('One proposal')} onInput={(e) => setA(e.currentTarget.value)} /><input class="b" dir="auto" value={b} maxLength={160} placeholder={t('The other one')} aria-label={t('The other one')} onInput={(e) => setB(e.currentTarget.value)} /></div>
		<footer><button class="rtv-btn go" disabled={busy || !a.trim() || !b.trim()}>{t('Open the joust')}</button></footer>
	</form>
}

/** Two proposals ride against each other. Nobody sees a number before the lances meet. */
export function JoustRite({ s, conn, group, away, setAway }: { s: State, conn: RoomConn, group: number, away: number, setAway: (id: number) => void }) {
	const j = s.call?.joust ?? null, saw = useRef(0), [gone, setGone] = useState(0), [side, setSide] = useState(0), [why, setWhy] = useState(''), [busy, setBusy] = useState(false), [met, setMet] = useState(false), [edit, setEdit] = useState(false)
	if (j && j.state !== 'done') saw.current = j.id
	useEffect(() => { setSide(j?.state === 'second' ? j.second || j.first : j?.first ?? 0); setEdit(false); if (j?.state === 'first') { setWhy(j.why); setMet(false) } }, [j?.id, j?.state])
	// Somebody left or reloads: whether to go on without them is decided a little later.
	const all = !!j && !j.end && j.chose >= j.of
	useEffect(() => { if (!all) return; const i = setInterval(() => { void conn.refresh() }, 6000); return () => clearInterval(i) }, [all])
	useEscape(!!j && !group && gone !== j.id && away !== j.id && (!j.end || saw.current === j.id), () => { if (j) j.end ? setGone(j.id) : setAway(j.id) })
	if (!j || group || gone === j.id || away === j.id || (j.state === 'done' && saw.current !== j.id)) return null // only whoever was there sees the end
	const names = [j.a, j.b], mine = j.state === 'first' ? j.first : j.second, end = j.end, over = !!end && met, seat = s.me.role !== 'guest' || !s.cast?.seat
	const give = async (e?: Event) => { e?.preventDefault(); if (!side || busy) return; setBusy(true); if (await attempt(() => conn.act('POST', `/joust/${j.id}`, { state: j.state, side, why: why.trim() }))) setEdit(false); setBusy(false) }
	const body = end?.winner ? names[end.winner - 1] : '', noted = s.moments.some((m) => m.callId === s.call?.id && m.kind === 'decision' && m.body === body)
	const choosing = !end && seat && (!mine || edit)
	return <section class={'rtv-joust ' + j.state + (over ? ' fin' : '')} role="dialog" aria-label={t('Joust')}>
		<button class="rtv-ib out" aria-label={end ? t('Close') : t('Close only for me')} title={end ? t('Close') : t('Close only for me')} onClick={() => (end ? setGone(j.id) : setAway(j.id))}><Icon name="x" /></button>
		<Field key={j.id} end={end} pick={side} met={() => setMet(true)} />
		<h2 aria-live="polite">{over ? end!.winner ? <><small>{t('The table has chosen')}</small><span dir="auto">{body}</span></> : t('The table is evenly split.') : end ? t('The lances meet …') : j.state === 'first' ? t('Which side are you on?') : t('You have read the reasons. And now?')}</h2>
		<div class="two" role={choosing ? 'radiogroup' : undefined} aria-label={t('Which side are you on?')}>{names.map((name, i) => <div key={i} class={'side ' + 'ab'[i] + (over && end!.winner === i + 1 ? ' won' : '') + (over && end!.winner === 2 - i ? ' lost' : '')}>
			{choosing ? <button class="pick" role="radio" aria-checked={side === i + 1} dir="auto" onClick={() => setSide(i + 1)}>{name}</button> : <b class={'pick' + (!end && mine === i + 1 ? ' on' : '')} dir="auto">{name}</b>}
			{over && <p class="n"><strong>{end!.after[i]}</strong><span>{t('{n} before the reasons', { n: end!.before[i] })}</span></p>}
			{j.state === 'second' && <ul>{j.whys.filter((w) => w.side === i + 1).map((w, k) => <li key={k} dir="auto">{w.why}</li>)}{!j.whys.some((w) => w.side === i + 1) && <li class="none">{t('Nobody gave a reason.')}</li>}</ul>}
		</div>)}</div>
		{choosing && j.state === 'first' && <form onSubmit={give}><input dir="auto" value={why} maxLength={240} placeholder={t('What speaks for it? Your name will not be shown.')} aria-label={t('What speaks for it? Your name will not be shown.')} onInput={(e) => setWhy(e.currentTarget.value)} /><button class="rtv-btn go" disabled={!side || busy}>{t('Take this side')}</button></form>}
		{choosing && j.state === 'first' && j.of < 4 && <p class="wait">{t('You are only a few: the others may guess who wrote what.')}</p>}
		{choosing && j.state === 'second' && <footer><button class="rtv-btn go" disabled={!side || busy} onClick={give}>{j.first && side !== j.first ? t('I was convinced') : t('I stay with it')}</button></footer>}
		{!end && <p class="wait">{mine > 0 && !edit && <>{t('Your choice is in.')} <button onClick={() => setEdit(true)}>{t('Change it')}</button> </>}<span aria-live="polite">{t('{a} of {b} have chosen', { a: Math.min(j.chose, j.of), b: j.of })}</span></p>}
		{over && <p class="moved">{end!.moved ? n('%n person changed their mind after reading the reasons.', '%n people changed their mind after reading the reasons.', end!.moved) : t('Nobody changed their mind.')}</p>}
		{over && <footer>{!!body && conn.member && (noted ? <span class="ok"><Icon name="check" />{t('Written down as a decision')}</span> : <button class="rtv-btn go" onClick={() => attempt(() => conn.act('POST', '/moments', { kind: 'decision', body }))}><Icon name="decide" />{t('Write it down as a decision')}</button>)}<button class="rtv-btn" onClick={() => setGone(j.id)}>{t('Close')}</button></footer>}
		{j.mayGo && !end && <p class="lead"><button disabled={!j.chose} onClick={() => attempt(() => conn.act('POST', `/joust/${j.id}/next`, { state: j.state }))}>{j.state === 'first' ? t('Show the reasons now') : t('Let them ride now')}</button><button onClick={() => attempt(() => conn.act('DELETE', `/joust/${j.id}`))}>{t('Call it off')}</button></p>}
	</section>
}
