import { useEffect, useRef, useState } from 'preact/hooks'
import { still, surface } from './gl'
import type { Call } from './media/call'
import { n, t } from './nc'
import type { RoomConn } from './room'
import type { Moment, Seal, State } from './types'
import { Avatar, Icon, attempt, focus, toast, useEscape } from './ui'

const LIB = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time; out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 x) { vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .28 + noise(p * 4.3 + 3.) * .17; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
`
/* The cup is a turned body: at every height it has a radius, and from that follow the normal and the shine. */
const GRAIL = LIB + `uniform float fill, won, pour;
float lip(float y) { float k = clamp((y + .16) / .82, 0., 1.); return .60 * pow(k, .40) * (1. - .10 * smoothstep(.45, .95, k)) + .02 * smoothstep(.96, 1., k); }
float body(float y) {
	float r = 0.;
	if (y > -.16) r = lip(y);
	else if (y > -.60) r = .045 + .052 * exp(-pow((y + .34) * 13., 2.)) + .05 * smoothstep(-.26, -.16, y) + .06 * smoothstep(-.50, -.60, y);
	else if (y > -.78) r = .105 + .25 * pow(clamp((-.60 - y) / .18, 0., 1.), 1.5);
	return r;
}
vec3 gold(vec3 n, float y) {
	float band = .5 + .5 * sin(n.x * 5.2 + n.y * 1.1 + 1.2), hot = pow(max(0., dot(n, normalize(vec3(-.55, .5, .7)))), 22.), edge = pow(1. - n.z, 2.5);
	return mix(vec3(.36, .17, .03), vec3(1., .74, .27), band * .75 + .2 * n.y) + vec3(1., .93, .74) * hot * 1.25 + vec3(1., .56, .2) * edge * .5;
}
void main() {
	vec2 p = (gl_FragCoord.xy / res.z - res.xy * .5) / (min(res.x, res.y) * .5); p.y += .035; p *= .93;
	vec3 c = vec3(0.); float a = 0., d = length(p - vec2(0., .12));
	float full = fill, top = mix(-.13, .60, full), ang = atan(p.y - .30, p.x);
	vec3 glow = mix(vec3(1., .52, .16), vec3(1., .86, .50), full);
	// light from the cup, and rays when it is reached
	float halo = exp(-d * 3.2) * (.18 + .55 * full + won * .5) * smoothstep(.90, .50, d), rays = pow(noise(vec2(ang * 5., time * .35)) * noise(vec2(ang * 11. + 4., -time * .22)), 1.1) * won * smoothstep(.90, .30, d) * 1.7;
	c += glow * (halo + rays); a = max(a, clamp(halo + rays, 0., 1.) * .85);
	// what rises from it
	for (int i = 0; i < 9; i++) { float k = float(i), s = hash(vec2(k, 3.)), h = fract(time * (.10 + .10 * s) + s), x = (hash(vec2(k, 9.)) - .5) * .86 + .05 * sin(time * 1.4 + k * 2.), w = (.25 + .75 * won) * full; vec2 q = p - vec2(x, mix(top, .88, h)); float f = .00028 * w * sin(h * 3.14) / (dot(q, q) + .00012); c += glow * f; a = max(a, min(f, 1.)); }
	float r = body(p.y);
	if (p.y > -.78 && p.y < .655 && abs(p.x) < r) {
		float u = p.x / r, z = sqrt(max(0., 1. - u * u)), dr = (body(p.y + .008) - body(p.y - .008)) / .016; vec3 n = normalize(vec3(u, -dr * .75, z));
		if (p.y > -.12) {
			// a bowl of glass, held by gold
			float wave = .012 * sin(p.x * 13. + time * 2.6) + .008 * sin(p.x * 23. - time * 3.7) + pour * .035 * sin(p.x * 17. + time * 13.), level = top + wave * (.4 + full), in_ = smoothstep(.010, -.010, p.y - level) * step(.004, full);
			float swirl = fbm(vec2(u * 1.7 + time * .13, p.y * 4. - time * .32) + fbm(vec2(u * 2.2, p.y * 3. + time * .2)) * 1.4), deep = clamp((level - p.y) * 1.9, 0., 1.);
			vec3 wine = mix(vec3(1., .88, .52), mix(vec3(.96, .38, .10), vec3(1., .70, .20), full), deep) * (.62 + 1.05 * swirl) * (.55 + .5 * z); wine += vec3(1., .95, .75) * smoothstep(.035, 0., abs(p.y - level)) * .75;
			float up = 0.; for (int i = 0; i < 6; i++) { float k = float(i), s = hash(vec2(k, 21.)), h = fract(time * (.16 + .2 * s) + s); vec2 q = p - vec2((hash(vec2(k, 5.)) - .5) * .5, mix(-.12, level, h)); up += smoothstep(.016, .004, length(q)) * .55; } wine += up;
			vec3 glass = vec3(.42, .46, .85) * (.10 + .62 * pow(1. - z, 2.2)) + glow * .10 * full; float ga = .20 + .60 * pow(1. - z, 1.8);
			vec3 v = mix(glass, wine, in_); float va = mix(ga, 1., in_);
			v += vec3(1.) * smoothstep(.10, 0., abs(u + .58)) * smoothstep(-.05, .12, p.y) * smoothstep(.62, .40, p.y) * .42 + vec3(1., .9, .75) * smoothstep(.05, 0., abs(u - .72)) * .22; va = max(va, smoothstep(.10, 0., abs(u + .58)) * .5);
			// ribs and rim of gold
			float turn = asin(clamp(u, -1., 1.)) + .35, rib = smoothstep(.060, .035, abs(fract(turn / 1.047) - .5) * 1.047) * smoothstep(.155, .140, p.y) * smoothstep(-.12, -.06, p.y), ring = smoothstep(.035, .028, abs(p.y - .625)) + smoothstep(.022, .016, abs(p.y - .155));
			float m = clamp(rib + ring, 0., 1.); v = mix(v, gold(normalize(vec3(u, .25 * sin(p.y * 80.), z)), p.y) * (.9 + .35 * full), m); va = max(va, m);
			// jewels on the ring
			float jw = fract(turn / .524) - .5; float gem = smoothstep(.026, .018, length(vec2(jw * .524 * r, p.y - .155))); vec3 stone = mix(vec3(.85, .10, .22), vec3(.16, .42, 1.), step(.5, fract(floor(turn / .524) * .5))); v = mix(v, stone * (.75 + .9 * smoothstep(.012, 0., length(vec2(jw * .524 * r + .006, p.y - .163)))) + glow * .3 * full, gem);
			float e = smoothstep(r, r - .012, abs(p.x)); c = mix(c, v, va * e); a = max(a, va * e);
		} else { vec3 v = gold(n, p.y) * (.80 + .35 * full) + glow * .35 * full * smoothstep(-.5, -.12, p.y); v *= 1. - .35 * smoothstep(.015, 0., abs(p.y + .72)); float e = smoothstep(r, r - .010, abs(p.x)); c = mix(c, v, e); a = max(a, e); }
	}
	c = 1. - exp(-c * 1.35); o = vec4(min(c, vec3(1.)), clamp(max(a, max(c.r, max(c.g, c.b)) * .85), 0., 1.));
}`
/* Wax: a height field with a round table and a sword pressed into it, lit from above. `heat` is the hand on it, `set` the moment it holds. */
const WAX = LIB + `uniform float heat, set, no;
float high(vec2 p) {
	float a = atan(p.y, p.x), rim = .80 + .045 * sin(a * 3. + 1.) + .035 * sin(a * 7. - 2.) + .05 * (fbm(vec2(cos(a), sin(a)) * 2.2 + 3.) - .5), d = length(p);
	float h = smoothstep(rim, rim - .15, d) * .20, bead = exp(-pow((d - rim + .115) * 15., 2.)) * .075; h += bead;
	float in_ = smoothstep(.60, .565, d); h -= in_ * .085 * (.35 + .65 * max(set, .25));
	float ink = 0.; ink = max(ink, smoothstep(.022, .008, abs(d - .52))); ink = max(ink, smoothstep(.016, .006, abs(d - .455)));
	float s = fract(a / 6.2832 * 12.) - .5; ink = max(ink, smoothstep(.030, .016, length(vec2(s * 6.2832 / 12. * .488, d - .488))));
	float blade = smoothstep(.030, .016, abs(p.x) + max(0., -p.y - .30) * .32) * step(-.40, p.y) * step(p.y, .16); ink = max(ink, blade);
	ink = max(ink, smoothstep(.028, .014, seg(p, vec2(-.135, .165), vec2(.135, .165)))); ink = max(ink, smoothstep(.024, .012, seg(p, vec2(0., .17), vec2(0., .30)))); ink = max(ink, smoothstep(.046, .030, length(p - vec2(0., .335))));
	ink = max(ink, smoothstep(.020, .008, abs(length(p - vec2(0., -.02)) - .29)) * step(.05, abs(p.x)));
	return h + ink * in_ * .060 * max(set, .16) + (fbm(p * 7.) - .5) * .012;
}
void main() {
	vec2 p = (gl_FragCoord.xy / res.z - res.xy * .5) / (min(res.x, res.y) * .5) * 1.06; float d = length(p), e = .006, h = high(p);
	vec3 n = normalize(vec3(high(p - vec2(e, 0.)) - high(p + vec2(e, 0.)), high(p - vec2(0., e)) - high(p + vec2(0., e)), e * 2.1)), l = normalize(vec3(-.5, .75, .62)), v = vec3(0., 0., 1.);
	float mask = smoothstep(.004, .022, h), dif = max(0., dot(n, l)), spec = pow(max(0., dot(reflect(-l, n), v)), mix(38., 20., heat)), soft = pow(1. - n.z, 1.6);
	vec3 wax = mix(vec3(.62, .045, .085), vec3(.85, .47, .10), set); wax = mix(wax, vec3(.27, .28, .42), no * (1. - set));
	vec3 c = wax * (.30 + .95 * dif) + mix(vec3(1., .72, .66), vec3(1., .93, .68), set) * spec * (.75 + .45 * set) + wax * soft * .5;
	float ember = fbm(p * 4. + vec2(0., -time * .5)); c += vec3(1., .42, .10) * heat * (.25 + .85 * ember) * smoothstep(.72, .1, d);
	float sweep = smoothstep(.09, 0., abs(p.x * .8 + p.y * .5 - fract(time * .22) * 4. + 2.)); c += vec3(1., .9, .6) * sweep * set * (.25 + spec);
	vec3 lit = mix(vec3(1., .35, .18), vec3(1., .76, .32), set); float out_ = exp(-max(d - .72, 0.) * 7.) * (.10 + .55 * heat + .55 * set) * smoothstep(1.05, .80, d);
	vec3 bg = lit * out_; c = mix(bg, c, mask); o = vec4(min(c, vec3(1.)), clamp(max(mask, max(bg.r, bg.g)), 0., 1.));
}`

/** A picture whose numbers glide to where they should be. */
function Glow({ frag, cls, to, fps = 40 }: { frag: string, cls: string, to: Record<string, number>, fps?: number }) {
	const cv = useRef<HTMLCanvasElement>(null), [flat, setFlat] = useState(false), want = useRef(to), brush = useRef<ReturnType<typeof surface>>(null); want.current = to
	useEffect(() => { if (still()) brush.current?.wake() })
	useEffect(() => {
		const at: Record<string, number> = {}
		const x = brush.current = surface(cv.current!, frag, ({ gl, u, dt }) => { for (const [k, v] of Object.entries(want.current)) { at[k] = still() ? v : (at[k] ?? 0) + (v - (at[k] ?? 0)) * Math.min(1, dt * (k === 'fill' ? 1.5 : 7)); gl.uniform1f(u(k), at[k]) } }, { fps, lost: () => setFlat(true) })
		if (!x) setFlat(true)
		return () => x?.stop()
	}, [])
	return <span class={cls + (flat ? ' flat' : '')} style={{ '--fill': to.fill ?? 0 } as any} aria-hidden="true"><canvas ref={cv} /></span>
}
export function Cup({ fill, won = false, cls = '' }: { fill: number, won?: boolean, cls?: string }) {
	const last = useRef(fill), [pour, setPour] = useState(0)
	useEffect(() => { if (fill === last.current) return; last.current = fill; setPour(1); const i = setTimeout(() => setPour(0), 1600); return () => clearTimeout(i) }, [fill])
	return <Glow frag={GRAIL} cls={'rtv-cup ' + cls} to={{ fill: fill / 100, won: +won, pour }} />
}
export const Wax = ({ heat = 0, set = false, no = false, cls = '' }: { heat?: number, set?: boolean, no?: boolean, cls?: string }) => <Glow frag={WAX} cls={'rtv-wax ' + cls} to={{ heat, set: +set, no: +no }} />

function GoalForm({ s, conn, edit }: { s: State, conn: RoomConn, edit: (v: boolean) => void }) {
	const g = s.call?.grail, [text, setText] = useState(g?.text ?? '')
	const save = async (e: Event) => { e.preventDefault(); if (await attempt(() => conn.act('PUT', '/grail', { text: text.trim() }))) edit(false) }
	return <form class="rtv-goal" onSubmit={save} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); edit(false) } }}>
		<button type="button" class="rtv-ib out" aria-label={t('Close')} onClick={() => edit(false)}><Icon name="x" /></button>
		<Cup fill={text.trim() ? 62 : 14} /><h2>{t('What is this meeting for?')}</h2>
		<p>{s.speech.minutes ? t('The grail fills while you talk, if the meeting is written down. The last part is always up to you.') : t('The grail fills as soon as people say that the goal is reached.')}</p>
		<input ref={focus} dir="auto" value={text} maxLength={240} placeholder={t('For example: date, place and budget are fixed')} aria-label={t('The goal of this meeting')} onInput={(e) => setText(e.currentTarget.value)} />
		<footer>{g && <button type="button" class="rtv-btn" onClick={() => attempt(() => conn.act('PUT', '/grail', { text: '' })).then((x) => x && edit(false))}>{t('Without a goal')}</button>}<button class="rtv-btn go" disabled={!text.trim() || text.trim() === g?.text}>{t('Put it on the table')}</button></footer>
	</form>
}

/** What this call is for, always in sight, filling as the talk gets there. */
export function Grail({ s, conn, call, group, leave, editing, edit }: { s: State, conn: RoomConn, call: Call, group: number, leave: (over?: boolean) => void, editing: boolean, edit: (v: boolean) => void }) {
	const g = s.call?.grail, [open, setOpen] = useState(false), [feast, setFeast] = useState(false), mine = !!g?.yes.some((y) => y.id === s.me.id)
	const now = useRef({ s, group }), upTo = useRef(0), next = useRef(0), won = useRef<{ goal: string, won: number } | null>(null); now.current = { s, group }
	useEffect(() => {
		// One look serves everybody, so the windows take turns by chance.
		const i = setInterval(async () => {
			const { s, group } = now.current, g = s.call?.grail
			if (!g || g.won || !conn.member || group || !s.call?.transcript || !s.speech.minutes || document.hidden || Date.now() < next.current) return
			const last = s.speech.lines[s.speech.lines.length - 1]?.id ?? 0
			if (last <= upTo.current) return
			upTo.current = last; next.current = Date.now() + 19000 + Math.random() * 6000
			try { if ((await conn.api('POST', '/grail/look')).looked === false) upTo.current = 0 } catch { next.current = Date.now() + 60000 }
		}, 2000)
		return () => clearInterval(i)
	}, [call])
	useEffect(() => { upTo.current = 0; next.current = 0; setOpen(false) }, [g?.text])
	useEffect(() => {
		const before = won.current; won.current = g ? { goal: g.text, won: g.won } : null
		setFeast(false)
		if (!g?.won || !before || before.goal !== g.text || before.won) return // only whoever sees it happen
		setFeast(true); const i = setTimeout(() => setFeast(false), 16000); return () => clearTimeout(i)
	}, [g?.won, g?.text])
	const drink = () => attempt(() => conn.act('POST', '/grail/yes', { yes: !mine, goal: g!.text }))
	return <>
		{editing && <GoalForm s={s} conn={conn} edit={edit} />}
		{g && !group && !editing && !feast && <section class={'rtv-grail' + (open ? ' open' : '') + (g.won ? ' won' : '')} aria-label={t('The goal of this meeting')}>
			<button class="cupb" aria-expanded={open} title={g.text} aria-label={t('Goal: {goal}. {n} % reached', { goal: g.text, n: g.fill })} onClick={() => setOpen(!open)}><Cup fill={g.fill} won={!!g.won} /><b>{g.won ? <Icon name="check" /> : g.fill + ' %'}</b></button>
			{open && <div class="say"><p class="goal" dir="auto">{g.text}</p>
				{g.won ? <p>{t('Reached.')}</p> : <>{g.left && <p class="left" dir="auto"><small>{t('Still missing')}</small>{g.left}</p>}
					{!g.judged && s.speech.minutes && !s.call?.transcript && <p>{t('It fills by itself once the meeting is written down.')}</p>}
					<p class="yes">{g.yes.map((y) => <Avatar key={y.id} id={y.id} name={y.name} size={24} />)}<span>{t('{a} of {b} hands needed', { a: g.yes.length, b: g.need })}</span></p>
					<button class={'rtv-btn' + (mine ? '' : ' go')} aria-pressed={mine} onClick={drink}><Icon name="check" />{mine ? t('Not yet after all') : t('For me we are there')}</button></>}
				{conn.member && <button class="rtv-btn s" onClick={() => edit(true)}>{t('Change the goal')}</button>}</div>}
		</section>}
		{feast && g && !group && <div class="rtv-feast" role="status"><i class="beam" /><Cup fill={100} won cls="big" /><h2>{t('You have reached your goal.')}</h2><p dir="auto">{g.text}</p>
			{s.room.endsAt > conn.now() + 60 && <p class="gift">{n('%n minute of today is yours again.', '%n minutes of today are yours again.', Math.round((s.room.endsAt - conn.now()) / 60))}</p>}
			<footer>{conn.moderator && !s.cast && <button class="rtv-btn go" onClick={() => leave(true)}>{t('End for everyone')}</button>}<button class="rtv-btn" onClick={() => setFeast(false)}>{t('Keep talking')}</button></footer></div>}
	</>
}

const HOLD = 1100
/** One decision, every hand. It holds only when nobody at the table is missing and nobody has said no. */
export function SealRite({ s, conn, group, away, setAway }: { s: State, conn: RoomConn, group: number, away: number, setAway: (id: number) => void }) {
	const x = s.call?.seal ?? null, seen = useRef<Seal | null>(null), [done, setDone] = useState<Moment | null>(null), [heat, setHeat] = useState(0), [no, setNo] = useState(false), [why, setWhy] = useState(''), [busy, setBusy] = useState(false), from = useRef(0), raf = useRef(0), sent = useRef(false)
	const mine = x?.hands.find((h) => h.id === s.me.id)
	useEffect(() => {
		const was = seen.current; seen.current = x
		if (x && was?.id !== x.id) { setNo(false); setWhy(''); setHeat(0); setDone(null) }
		if (!was || x) return
		const m = s.moments.find((m) => m.id === was.id)
		if (!m?.sealed) { if (m) toast(t('The seal was taken off the table.')); return }
		setDone(m)
	}, [x, s.moments])
	useEffect(() => { if (!done) return; const i = setTimeout(() => setDone(null), 9000); return () => clearTimeout(i) }, [done])
	useEffect(() => () => cancelAnimationFrame(raf.current), [])
	useEscape(!group && (x ? away !== x.id : !!done), () => { if (x) setAway(x.id); else setDone(null) })
	if (group || (!x && !done) || (x && away === x.id)) return null
	const give = async (yes: boolean) => { setBusy(true); if (await attempt(() => conn.act('POST', `/seal/${x!.id}`, { yes, why }))) setNo(false); setBusy(false) }
	const stop = () => { cancelAnimationFrame(raf.current); from.current = 0; if (!sent.current) setHeat(0) }
	const press = () => {
		if (from.current || busy) return
		sent.current = false; from.current = performance.now()
		const go = () => { const k = Math.min(1, (performance.now() - from.current) / HOLD); setHeat(k); if (k < 1) { raf.current = requestAnimationFrame(go); return } sent.current = true; from.current = 0; navigator.vibrate?.(40); void give(true).then(() => setHeat(0)) }
		raf.current = requestAnimationFrame(go)
	}
	const table = x ? [...x.table, ...x.hands.filter((h) => !h.yes && !x.table.some((p) => p.id === h.id))] : (done!.seal).map((name) => ({ id: name, name })), hand = (id: string) => x?.hands.find((h) => h.id === id), refused = !!x?.hands.some((h) => !h.yes)
	const seat = x?.table.some((p) => p.id === s.me.id), given = x ? x.table.filter((p) => hand(p.id)?.yes).length : table.length
	return <section class={'rtv-seal' + (done && !x ? ' done' : '') + (refused ? ' refused' : '')} role={x ? 'dialog' : 'status'} aria-label={t('Seal a decision')}>
		{x && <button class="rtv-ib out" aria-label={t('Close only for me')} title={t('Close only for me')} onClick={() => { stop(); setAway(x.id) }}><Icon name="x" /></button>}
		<div class="ring" style={{ '--n': table.length } as any}><Wax heat={Math.max(heat, x ? given / Math.max(1, table.length) * .35 : 0)} set={!x} no={refused} />
			{table.slice(0, 24).map((p, i) => { const h = hand(p.id), yes = !x || h?.yes; return <span key={p.id} class={'who' + (yes ? ' yes' : h ? ' no' : '')} style={{ '--a': `${(i / Math.min(24, table.length)) * 360 - 90}deg` } as any} title={p.name}><Avatar id={p.id} name={p.name} size={46} />{(yes || h) && <i><Icon name={yes ? 'check' : 'x'} /></i>}</span> })}
		</div>
		<div class="deed"><small>{x ? t('Do we all stand by this?') : t('Sealed')}</small><h2 dir="auto">{x?.body ?? done!.body}</h2>
			{!x && <p>{done!.seal.join(', ')}</p>}
			{x?.hands.filter((h) => !h.yes).map((h) => <p class="why" key={h.id} dir="auto"><b>{h.name}</b> {h.why || t('cannot agree yet.')}</p>)}
			{x && <p class="count" aria-live="polite">{t('{a} of {b} hands', { a: given, b: x.table.length })}</p>}
			{x && seat && (no ? <form onSubmit={(e) => { e.preventDefault(); void give(false) }}><input ref={focus} dir="auto" value={why} maxLength={280} placeholder={t('What is missing for you?')} aria-label={t('What is missing for you?')} onInput={(e) => setWhy(e.currentTarget.value)} /><button class="rtv-btn go" disabled={busy}>{t('Say so')}</button></form>
				: mine?.yes ? <p class="wait">{t('Your hand is on it. Waiting for the others.')}</p>
					: <footer><button class="rtv-btn go hold" style={{ '--k': heat } as any} disabled={busy} onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); press() }} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()}
						onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) press() } }} onKeyUp={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); stop() } }} onBlur={stop}
						onClick={(e) => { if (e.detail === 0 && !busy) void give(true) }}>{t('Hold to seal')}</button>{!mine && <button class="rtv-btn" onClick={() => setNo(true)}>{t('I cannot agree yet')}</button>}</footer>)}
			{x && conn.member && <button class="lift" onClick={() => attempt(() => conn.act('DELETE', '/seal'))}>{t('Take it off the table')}</button>}
			{!x && <button class="rtv-btn" onClick={() => setDone(null)}>{t('Close')}</button>}
		</div>
	</section>
}
