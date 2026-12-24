import { useEffect, useRef, useState } from 'preact/hooks'
import { still, surface } from './gl'
import { n, t } from './nc'
import { furnish, hall, type Hall3D } from './scene'
import type { Stance } from './types'

export interface TablePoint { id: number, title: string, minutes: number, state: string, stances?: Stance[], mine?: string }
const PAD = 40, MOST = 60, TAU = Math.PI * 2, HUB = 0.27, EDGE = 0.9

/** Oak, enamel and gold, seen from above. a = start, end, mood (-1 wants to talk .. 1 agreed), light; k = enamel. */
const OAK = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time; uniform int count; uniform vec4 a[${MOST}]; uniform float k[${MOST}]; uniform vec3 disc; uniform vec2 eye;
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float grain(vec2 p) { return .62 * noise(p * vec2(.022, .34)) + .28 * noise(p * vec2(.05, .9) + 9.) + .10 * noise(p * vec2(.12, 2.6) + 31.); }
vec3 oak(float g) { return mix(vec3(.20, .095, .045), vec3(.62, .36, .17), smoothstep(.18, .82, g)); }
void main() {
	vec2 p = vec2(gl_FragCoord.x, res.y * res.z - gl_FragCoord.y) / res.z, q = p - disc.xy;
	float R = disc.z, r = length(q), e = r / R, th = mod(atan(q.x, -q.y), 6.28318);
	vec2 dir = q / max(r, .001);
	vec3 L = normalize(vec3(eye - p, 190.)), H = normalize(L + vec3(0., 0., 1.));
	vec3 col = vec3(0.); float al = 0.;
	// the shadow it throws and the warmth around it
	float far = length(q - vec2(0., 9.)) - R;
	al = exp(-max(far, 0.) / 13.) * .55; col = vec3(1., .62, .25) * exp(-max(r - R, 0.) / 16.) * .16;
	float in_ = smoothstep(.8, -.8, r - R);
	if (in_ > 0.) {
		vec3 N = vec3(0., 0., 1.), c; float metal = 0.;
		float hub = ${HUB}, edge = ${EDGE};
		if (e > edge) { // the rim, planed along its curve
			float s = (e - edge) / (1. - edge); c = oak(grain(vec2(abs(th - 3.14159) * R, r * 1.1)));
			N = normalize(vec3(dir * (s - .45) * 1.5, 1.)); c *= .82;
			float line = min(abs(r - R * edge - 1.5), abs(r - R * .986)); metal = smoothstep(1.7, .7, line);
		} else {
			int at = 0; float cut = 1e4;
			for (int i = 0; i < count; i++) {
				if (th >= a[i].x && th < a[i].y) at = i;
				if (count > 1) { float d = th - a[i].x; if (cos(d) > 0.) cut = min(cut, abs(sin(d)) * r); }
			}
			vec4 w = a[at]; float kind = k[at];
			vec3 enamel = kind < .5 ? vec3(.075, .27, .23) : kind < 1.5 ? vec3(.40, .09, .13) : vec3(.12, .17, .45);
			float turn = 6.28318 * (kind + .35) / 3.2; float g = grain(mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q + 400.), depth = smoothstep(0., 13., min(cut, min(R * edge - r, r - R * hub)));
			c = mix(enamel * (.72 + .56 * g), oak(g), .10);
			c *= .62 + .38 * depth; // sunk between the gold
			c *= .86 + .30 * smoothstep(1., .2, length(p - eye) / (R * 2.4));
			// agreement runs in like molten gold from the edge, one more voice at a time
			float full = clamp(w.z, 0., 1.), level = mix(edge, hub, full) + (noise(vec2(th * 7., time * .35)) - .5) * .05 * step(.01, full);
			float melt = smoothstep(level - .035, level + .035, e) * step(.01, full);
			vec3 gold = mix(vec3(.72, .38, .05), vec3(1.15, .80, .24), .35 + .65 * noise(q * .045 + time * .12));
			c = mix(c, gold * (.46 + .34 * g), melt * .92);
			c += vec3(1., .72, .3) * exp(-abs(e - level) * 42.) * .55 * step(.01, full) * step(full, .98);
			float want = clamp(-w.z, 0., 1.); c = mix(c, vec3(.92, .27, .10) * (.55 + .5 * g), want * (.72 + .12 * sin(time * 2.2)) * smoothstep(hub + .1, edge, e));
			c += vec3(1., .82, .5) * w.w * (.05 + .06 * depth);
			float ridge = smoothstep(2.1, .9, cut); metal = ridge; vec2 side = vec2(-dir.y, dir.x);
			N = normalize(vec3(side * sin(cut * 1.4) * ridge * .7 + (g - .5) * .16, 1.));
			// the medallion in the middle, a rose of five leaves
			if (e < hub) {
				float u = e / hub, leaf = .66 + .17 * abs(cos(th * 2.5)), inner = .36 + .10 * abs(cos(th * 2.5 + 1.5708));
				float hgt = smoothstep(leaf + .03, leaf - .10, u) * .6 + smoothstep(inner + .03, inner - .08, u) * .5;
				c = mix(vec3(.13, .07, .10), vec3(.34, .10, .15), smoothstep(leaf + .015, leaf - .015, u)); c = mix(c, vec3(.10, .055, .10), smoothstep(.60, .46, u) * .82);
				float ln = min(abs(u - .965), abs(u - leaf)) * hub * R; metal = smoothstep(1.7, .6, ln);
				N = normalize(vec3(dir * (hgt - .5) * .5, 1.));
			}
		}
		if (metal > 0.) { float sheen = pow(max(dot(N, H), 0.), 22.); vec3 au = mix(vec3(.50, .29, .08), vec3(1., .80, .40), .30 + .45 * noise(q * .06) + .5 * sheen); c = mix(c, au, metal); }
		c *= .78 + .34 * max(dot(N, L), 0.);
		c += vec3(1., .88, .66) * pow(max(dot(N, H), 0.), 70.) * (.13 + metal * .5);
		// candle light wanders over the lacquer
		vec2 lamp = disc.xy + vec2(sin(time * .31), cos(time * .23)) * R * .5; c += vec3(1., .68, .32) * exp(-dot(p - lamp, p - lamp) / (R * R * .30)) * .085;
		col = mix(col, c, in_); al = mix(al, 1., in_);
	}
	o = vec4(min(col, vec3(1.)), al);
}`

const pen = document.createElement('canvas').getContext('2d')
const wide = (s: string, px: number) => { if (!pen) return s.length * px * 0.55; pen.font = `650 ${px}px Bricolage, sans-serif`; return pen.measureText(s).width }
function short(s: string, px: number, room: number) {
	if (wide(s, px) <= room) return s
	let k = s.length
	while (k > 1 && wide(s.slice(0, k) + '…', px) > room) k--
	return s.slice(0, k).trimEnd() + '…'
}
/** Two lines where one does not do; null when even that is too narrow. */
function lines(s: string, px: number, outer: number, inner: number): string[] | null {
	if (wide(s, px) <= outer) return [s]
	const w = s.split(/\s+/)
	for (let i = w.length - 1; i > 0; i--) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '); if (wide(a, px) <= outer && wide(b, px) <= inner) return [a, b] }
	return null
}
/** Which of the three enamels a place gets. Neighbours never look the same, not even the last and the first. */
export const enamel = (i: number, count: number) => i === count - 1 && count > 1 && i % 3 === 0 ? 1 : i % 3

interface Seat { id: number, m: number, to: number, mood: number, toMood: number, light: number }

export interface TableProps { points: TablePoint[], members?: { id: string, name: string }[], height: number, onPick?: (id: number) => void, picked?: number, stage?: { canvas: { current: HTMLCanvasElement | null }, hall: Hall3D, flat: () => void } }

/**
 * The agenda as King Arthur's round table: every topic has its place, as wide as its minutes.
 * Agreement runs in as gold. When everybody agrees the place closes, and the table really gets smaller.
 */
export function RoundTable({ points, members, height, onPick, picked, stage }: TableProps) {
	const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), seats = useRef<Seat[]>([]), mouse = useRef<{ x: number, y: number } | null>(null), skin = useRef<ReturnType<typeof surface>>(null), size = useRef(''), wake = () => { requestAnimationFrame(() => skin.current?.wake()) }
	const [w, setW] = useState(0), [flat, setFlat] = useState(false), [, turn] = useState(0), [over, setOver] = useState(0), before = useRef<Map<number, string>>(new Map()), [going, setGoing] = useState<number[]>([])
	const uid = useRef('rt' + Math.random().toString(36).slice(2, 8)).current
	useEffect(() => { const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width))); o.observe(box.current!); return () => o.disconnect() }, [])
	useEffect(() => {
		const melted = points.filter((p) => p.state === 'settled' && before.current.get(p.id) === 'open').map((p) => p.id)
		before.current = new Map(points.map((p) => [p.id, p.state]))
		if (!melted.length) return
		setGoing((g) => [...g, ...melted]); setTimeout(() => setGoing((g) => g.filter((x) => !melted.includes(x))), 2300)
	}, [points])
	const shown = points.filter((p) => p.state === 'open' || p.state === 'active' || going.includes(p.id)).slice(0, MOST)
	const R = Math.max(40, Math.min(w, height) / 2 - 12), cx = w / 2, cy = height / 2
	const lit = useRef({ over, picked, R, cx, cy }); lit.current = { over, picked, R, cx, cy }
	// who sits where, and how wide
	const old = new Map(seats.current.map((s) => [s.id, s]))
	seats.current = shown.map((p) => {
		const s = old.get(p.id) ?? { id: p.id, m: still() ? p.minutes : 0.01, to: 0, mood: 0, toMood: 0, light: 0 }
		const say = p.stances?.filter((x) => x.stance) ?? [], ok = say.filter((x) => x.stance === 'ok').length
		const gone = going.includes(p.id); s.to = gone ? 0 : p.minutes; s.toMood = gone ? 1 : say.some((x) => x.stance === 'talk') || p.mine === 'talk' ? -0.8 : members?.length ? ok / members.length * 0.94 : p.mine ? 0.6 : 0
		return s
	})
	const set = useRef(stage?.hall), passes = useRef(0); set.current = stage?.hall
	const key = seats.current.map((s) => `${s.id}:${s.to}:${s.toMood}`).join() + over + picked
	useEffect(() => { // moves until everything is in its place, then rests
		let raf = 0, last = performance.now()
		const go = (now: number) => {
			const dt = Math.min(0.05, (now - last) / 1000), k = still() ? 1 : 1 - Math.exp(-5.5 * dt); last = now
			let busy = false
			for (const s of seats.current) {
				const light = s.id === lit.current.over || s.id === lit.current.picked ? 1 : 0
				s.mood += (s.toMood - s.mood) * k; s.light += (light - s.light) * k
				if (s.to || s.mood > 0.9) s.m += (s.to - s.m) * k * (s.to ? 1 : 0.6) // full of gold first, then it closes
				if (Math.abs(s.to - s.m) > 0.03 || Math.abs(s.toMood - s.mood) > 0.004 || Math.abs(light - s.light) > 0.01) busy = true; else { s.m = s.to; s.mood = s.toMood; s.light = light }
			}
			passes.current = 0; turn((x) => x + 1); skin.current?.wake(); if (busy) raf = requestAnimationFrame(go)
		}
		raf = requestAnimationFrame(go); return () => cancelAnimationFrame(raf)
	}, [key])
	const sum = seats.current.reduce((a, s) => a + s.m, 0) || 1
	let from = 0; const at = seats.current.map((s) => { const a = from; from += s.m / sum * TAU; return [a, from] })
	const live = useRef(at); live.current = at
	useEffect(() => {
		const a = new Float32Array(MOST * 4), k = new Float32Array(MOST)
		const load = (gl: WebGL2RenderingContext, u: (n: string) => WebGLUniformLocation | null) => {
			const s = seats.current
			s.forEach((x, i) => { const [f, t] = live.current[i] ?? [0, 0]; a.set([f, i === s.length - 1 ? 7 : t, x.mood, x.light], i * 4); k[i] = enamel(i, s.length) })
			gl.uniform1i(u('count'), s.length); gl.uniform4fv(u('a'), a); gl.uniform1fv(u('k'), k)
		}
		// The hall is painted in a few passes, each a hair beside the last, until every edge is smooth. Then it rests.
		let drawn = 0; const smooth = 14, back = stage?.canvas.current
		if (back) skin.current = surface(back, hall(MOST), (b) => {
			const now = performance.now(); if (passes.current > 1 && passes.current < 5 && now - drawn > 140) passes.current = smooth - 3 // a slow machine is content with less
			drawn = now; const { gl, u } = b, i = passes.current++, was = b.w + 'x' + b.h + '@' + b.scale; if (was !== size.current) { size.current = was; passes.current = 1 }
			const j = passes.current - 1; load(gl, u); furnish(b, set.current!); gl.uniform2f(u('jit'), j ? ((j * 0.7549) % 1) - 0.5 : 0, j ? ((j * 0.5698) % 1) - 0.5 : 0)
			gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 / (j + 1)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); if (i !== j) wake()
		}, { fps: 30, scale: () => Math.min(1.5, devicePixelRatio || 1), keep: true, rest: () => passes.current >= smooth })
		else skin.current = surface(canvas.current!, OAK, ({ gl, u }) => {
			const { R, cx, cy } = lit.current; load(gl, u); gl.uniform3f(u('disc'), cx + PAD, cy + PAD, R)
			gl.uniform2f(u('eye'), (mouse.current?.x ?? cx - R * 0.6) + PAD, (mouse.current?.y ?? cy - R * 0.9) + PAD)
		}, { fps: () => (mouse.current ? 30 : 12), scale: () => Math.min(lit.current.R > 260 ? 1.5 : 2, devicePixelRatio || 1) }) // the candle light wanders slowly; only a hand over it asks for more
		setFlat(!skin.current); if (back && !skin.current) stage!.flat(); return () => skin.current?.stop()
	}, [])
	const hallKey = stage ? JSON.stringify(stage.hall) : ''
	useEffect(() => { passes.current = 0; skin.current?.wake() }, [hallKey])
	const xy = (a: number, r: number) => `${(cx + Math.sin(a) * r).toFixed(1)} ${(cy - Math.cos(a) * r).toFixed(1)}`
	const arc = (f: number, u: number, r: number, back = false) => back ? `M${xy(u, r)}A${r} ${r} 0 ${u - f > Math.PI ? 1 : 0} 0 ${xy(f, r)}` : `M${xy(f, r)}A${r} ${r} 0 ${u - f > Math.PI ? 1 : 0} 1 ${xy(u, r)}`
	const total = shown.reduce((a, p) => a + (going.includes(p.id) ? 0 : p.minutes), 0), fs = Math.max(11.5, Math.min(18, R / 9.5))
	const move = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); mouse.current = { x: e.clientX - r.left, y: e.clientY - r.top }; if (!stage) skin.current?.wake() }
	return <div class={'rtv-table' + (flat ? ' flat' : '')} ref={box} style={{ height: height + 'px' }} onPointerMove={move} onPointerLeave={() => { mouse.current = null; setOver(0) }}>
		{!stage && <canvas ref={canvas} aria-hidden="true" />}
		{w > 0 && <svg width={w} height={height}>
			{shown.map((p, i) => {
				const f = at[i][0], u = Math.min(at[i][1], f + TAU - 0.002), size = u - f, mid = size > 6 ? f : (f + u) / 2, gone = going.includes(p.id), low = Math.cos(mid) < -0.05
				const span = Math.min(size, Math.PI * 1.2), mins = t('{n} min', { n: p.minutes }), r1 = R * 0.765, r2 = R * 0.635, len = (r: number) => span * r - 18
				const two = size > 0.5 ? lines(p.title, fs, len(low ? r2 : r1), len(low ? r1 : r2)) : null
				const px = Math.min(fs * 0.86, Math.max(9.5, size * R * 0.5)), left = mid > Math.PI, long = R * 0.57
				const tall = !two && size * R * 0.5 > px * 2.3 ? lines(p.title, px, long, long - px * 2) : null, ray = tall ?? [short(p.title, px, long - px * 2)]
				const say = members?.length ? ', ' + t('{a} of {b} agree', { a: p.stances?.filter((x) => x.stance === 'ok').length ?? 0, b: members.length }) : ''
				const label = `${p.title}, ${n('%n minute', '%n minutes', p.minutes)}${say}`, pick = () => { if (!gone) onPick?.(p.id) }
				const crowd = stage ? [] : (members ?? []).slice(0, Math.max(0, Math.floor(size * R * 0.95 / 11)))
				return <g key={p.id} class={`rtv-b k${enamel(i, shown.length)}${gone ? ' gone' : ''}${picked === p.id ? ' on' : ''}${onPick ? '' : ' mute'}`} {...(onPick ? { role: 'button', tabIndex: 0, 'aria-pressed': picked === p.id } : { role: 'img' })} aria-label={label}
					onClick={pick} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() } }} onPointerEnter={() => onPick && setOver(p.id)} onPointerLeave={() => setOver(0)}>
					<title>{label}</title>
					<path class="seat" d={`M${xy(f, R * HUB)}L${xy(f, R * EDGE)}A${R * EDGE} ${R * EDGE} 0 ${size > Math.PI ? 1 : 0} 1 ${xy(u, R * EDGE)}L${xy(u, R * HUB)}A${R * HUB} ${R * HUB} 0 ${size > Math.PI ? 1 : 0} 0 ${xy(f, R * HUB)}Z`} />
					{two ? <>{(low ? [...two].reverse() : two).map((s, j) => { const r = (two.length === 1 ? R * 0.72 : j ? r2 : r1) + (low ? fs * 0.7 : 0), id = `${uid}-${p.id}-${j}`, m = size > Math.PI ? [mid - Math.PI * 0.6, mid + Math.PI * 0.6] : [f, u]; return <g key={j}><path id={id} d={arc(m[0], m[1], r, low)} fill="none" /><text class="name" font-size={fs}><textPath href={'#' + id} startOffset="50%" text-anchor="middle">{s}</textPath></text></g> })}
						<text class="min" font-size={fs * 0.95} x={cx + Math.sin(mid) * R * 0.46} y={cy - Math.cos(mid) * R * 0.46 + fs * 0.33} text-anchor="middle">{mins}</text></>
						: size > 0.09 && <text class="name" font-size={px} text-anchor={left ? 'start' : 'end'} transform={`translate(${xy(mid, R * 0.872)}) rotate(${((left ? mid + Math.PI / 2 : mid - Math.PI / 2) * 180 / Math.PI).toFixed(2)})`}>{ray.map((s, j) => <tspan key={j} x="0" y={px * (0.34 + (j - (ray.length - 1) / 2) * 1.12)}>{s}{j === ray.length - 1 && <tspan class="min"> {p.minutes}′</tspan>}</tspan>)}</text>}
					{crowd.map((m, j) => { const st = p.stances?.find((x) => x.id === m.id)?.stance, a = mid + (j - (crowd.length - 1) / 2) * 11 / (R * 0.95), [x, y] = xy(a, R * 0.947).split(' ').map(Number); return st === 'talk' ? <rect key={m.id} class="stud talk" x={x - 3.2} y={y - 3.2} width="6.4" height="6.4" transform={`rotate(45 ${x} ${y})`} /> : <circle key={m.id} class={'stud ' + (st ?? '')} cx={x} cy={y} r={st === 'ok' ? 4 : 2.8} /> })}
				</g>
			})}
			<g class="hub" aria-hidden="true"><text x={cx} y={cy + R * 0.035} font-size={R * 0.17} text-anchor="middle">{total}</text><text class="u" x={cx} y={cy + R * 0.115} font-size={Math.max(9, R * 0.068)} text-anchor="middle">{t('minutes')}</text></g>
		</svg>}
	</div>
}
