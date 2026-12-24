import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { still, surface } from './gl'
import { clock } from './nc'
import { EYE, furnish, hall, project, THRONES } from './scene'
import { carve, FRAME, touch, type Round } from './throne'

const CELL = 48
/** Light that moves over the painted table: pictures mirrored in the lacquer, the time in the ring, gold that runs to whoever speaks. Only adds, never covers. */
const LIGHT = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time; uniform vec3 mid; uniform vec2 cam; uniform int count; uniform vec4 card[${THRONES}]; uniform vec2 talk[${THRONES}]; uniform sampler2D faces; uniform vec3 ring; uniform float tall;
out vec4 o;
const float T = 6.2831853, E = ${EYE.toFixed(2)};
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
vec3 face(int i, vec2 u, float soft) { vec3 s = vec3(0.); for (int k = 0; k < 6; k++) { float a = float(k) * 2.4, r = sqrt(float(k) / 6.) * soft; vec2 q = clamp(u + vec2(cos(a), sin(a)) * r, .03, .97); s += texture(faces, vec2((q.x + float(i)) / ${THRONES}., q.y)).rgb; } s /= 6.; return s * s; }
void main() {
	vec2 s = (vec2(gl_FragCoord.x, res.y * res.z - gl_FragCoord.y) / res.z - mid.xy) / mid.z; vec3 eye = vec3(0., E * cam.y, E * cam.x), rd = normalize(vec3(s.x, s.y * cam.x, -s.y * cam.y) - eye);
	o = vec4(0.); if (rd.z > -.02) return; vec3 P = eye - rd * (eye.z / rd.z); float r = length(P.xy); if (r > 1.0) return;
	float th = atan(P.x, -P.y), wood = noise(P.xy * vec2(9., 60.)); vec3 sum = vec3(0.); float rim = smoothstep(1., .985, r), gilt = smoothstep(.009, .003, min(min(abs(r - .635), abs(r - .835)), abs(r - .882))) + smoothstep(.915, .93, r) * smoothstep(.985, .97, r) * .6;
	vec3 n = normalize(vec3((wood - .5) * .012, (noise(P.xy * 7.) - .5) * .02, 1.)), m = reflect(rd, n); float fr = .10 + .62 * pow(1. - max(dot(-rd, n), 0.), 3.);
	for (int i = 0; i < count; i++) {
		vec4 c = card[i]; vec2 v = talk[i], d = c.xy / max(length(c.xy), .001);
		float k = (c.y - P.y) / m.y; // the picture mirrored in the lacquer
		if (k > 0. && c.y < .5) { vec3 h = P + m * k; vec2 u = vec2((h.x - c.x) / c.z * .5 + .5, 1. - h.z / c.w); float soft = .05 + .16 * min(k, 1.); vec2 a = smoothstep(vec2(-soft), vec2(soft), u) * smoothstep(vec2(1. + soft), vec2(1. - soft), u); a.y = smoothstep(-soft, soft, u.y) * step(u.y, 1.); sum += face(i, u, soft * .8) * a.x * a.y * fr * exp(-k * 1.5) * (.85 + v.x * .5); }
		if (v.x < .004) continue;
		// a road of light from the middle to whoever has the word
		float along = dot(P.xy, d), side = P.x * d.y - P.y * d.x, w = .035 + .085 * max(along, 0.), beam = exp(-side * side / (w * w)) * smoothstep(.12, .75, along);
		float run = .62 + .38 * sin(along * 15. - time * 5.2) * smoothstep(-.2, .6, sin(along * 4. - time * 1.4)), near = acos(clamp(dot(P.xy / max(r, .001), d), -1., 1.));
		sum += v.x * (vec3(1., .62, .20) * beam * run * (.85 + .55 * wood) + vec3(1., .86, .55) * pow(beam, 6.) * run * .5 + vec3(1., .70, .30) * gilt * exp(-near * near * 2.2) * (1.0 + .25 * sin(near * 22. - time * 6.)) + vec3(1., .52, .16) * exp(-dot(P.xy - d * .98, P.xy - d * .98) * 9.) * .34);
	}
	// the enamel ring is the clock of the topic: what is left of it glows
	if (ring.x >= 0.) { float a = mod(th + T, T) / T, w = smoothstep(.834, .840, r) * (1. - smoothstep(.877, .883, r)), on = 1. - smoothstep(ring.x - .002, ring.x + .002, a); vec3 c = mix(vec3(1., .60, .18), vec3(1., .20, .12), ring.y); sum += c * w * on * (.95 + .16 * sin(time * 1.6 + a * 30.)) + c * exp(-pow((a - ring.x) * T * r * 24., 2.)) * exp(-pow((r - .8585) * 30., 2.)) * 1.2 * step(.004, ring.x); }
	// candle light wanders over it
	vec2 l = vec2(sin(time * .31), cos(time * .23)) * .32 + vec2(0., -.2); sum += vec3(1., .62, .28) * exp(-dot(P.xy - l, P.xy - l) * 5.) * (.030 + .012 * noise(vec2(time * 3., 1.)));
	sum = (1. - exp(-sum * 1.35)) * rim * smoothstep(1., .99, r); o = vec4(sum, 0.);
}`

export interface Glow { ring: number, late: boolean, holds: string }
/** The hall behind a call. Painted once for a size and a company; only the light on the table keeps moving. */
export function ThroneHall({ at, room, sids, glow, lamps }: { at: Round, room: { current: HTMLElement | null }, sids: string[], glow: Glow, lamps: () => HTMLElement[] }) {
	const back = useRef<HTMLCanvasElement>(null), front = useRef<HTMLCanvasElement>(null), root = useRef<HTMLDivElement>(null), [flat, setFlat] = useState(false), [painted, setPainted] = useState(false), [off, setOff] = useState({ x: 0, y: 0 })
	const passes = useRef(0), rest = useRef<ReturnType<typeof surface>>(null), light = useRef<ReturnType<typeof surface>>(null)
	const cards = at.places.map((p) => [p.X, p.Y, p.w * (0.5 + FRAME.side * 0.8) / at.R / (EYE / Math.max(0.6, EYE - p.Y * Math.sin(at.tilt))), Math.max(0.05, p.tall)])
	const scene = { x: at.x + off.x, y: at.y + off.y, R: at.R, seats: 8, turn: 0, state: [], tilt: at.tilt, cards }
	const now = useRef({ scene, sids, glow, lamps }); now.current = { scene, sids, glow, lamps }
	useEffect(() => { const el = room.current; if (el && (el.offsetLeft !== off.x || el.offsetTop !== off.y)) setOff({ x: el.offsetLeft, y: el.offsetTop }) })
	useEffect(() => {
		const tiny = matchMedia('(pointer: coarse)').matches, smooth = tiny ? 5 : 12; let drawn = 0, size = ''
		// A large shader is translated beside the page; when the graphics card gives up, the simple table takes over.
		const soft = { calm: true, lost: () => setFlat(true) }
		const few = (most: number, top: number) => () => Math.min(top, devicePixelRatio || 1, Math.sqrt(most / Math.max(1, innerWidth * innerHeight)))
		rest.current = surface(back.current!, hall(1, true, tiny), (b) => {
			const t0 = performance.now(); if (passes.current > 1 && passes.current < 5 && t0 - drawn > 140) passes.current = Math.max(passes.current, smooth - 2) // a slow machine is content with less
			drawn = t0; const { gl, u } = b, is = `${b.w}x${b.h}@${b.scale}`; if (is !== size) { size = is; passes.current = 0 }
			const j = passes.current++; furnish(b, now.current.scene); gl.uniform1i(u('count'), 0); gl.uniform2f(u('jit'), j ? ((j * 0.7549) % 1) - 0.5 : 0, j ? ((j * 0.5698) % 1) - 0.5 : 0)
			gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, 1 / (j + 1)); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); setPainted(true)
		}, { ...soft, fps: 30, scale: few(tiny ? 5e5 : 2.4e6, 1.5), keep: true, rest: () => passes.current >= smooth })
		if (!rest.current) { setFlat(true); return }
		const small = Object.assign(document.createElement('canvas'), { width: THRONES * CELL, height: CELL }), pen = small.getContext('2d')!, card = new Float32Array(THRONES * 4), talk = new Float32Array(THRONES * 2)
		let tex: WebGLTexture | null = null, seen = -1, busy = 0
		light.current = surface(front.current!, LIGHT, ({ gl, u, time, dt }) => {
			if (!tex) { tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v) }
			const { scene: h, sids, glow } = now.current, n = Math.min(THRONES, sids.length), calm = still()
			if (calm || time - seen > 0.16) { // mirrors are blurred, a few small pictures a second are enough
				seen = time; const els = new Map(now.current.lamps().map((el) => [el.dataset.voice, el]))
				sids.slice(0, n).forEach((sid, i) => {
					pen.fillStyle = '#3a2b45'; pen.fillRect(i * CELL, 0, CELL, CELL); const el = els.get(sid), vid = el?.querySelector('video'), pic = vid && !vid.hidden && vid.readyState > 1 ? vid : el?.querySelector('img')
					talk[i * 2 + 1] = Math.max(parseFloat(el?.style.getPropertyValue('--v') ?? '') || 0, el?.classList.contains('speaks') ? 0.7 : 0, glow.holds === sid ? 0.55 : 0)
					if (pic) { const W = (pic as HTMLVideoElement).videoWidth || (pic as HTMLImageElement).naturalWidth || 1, H = (pic as HTMLVideoElement).videoHeight || (pic as HTMLImageElement).naturalHeight || 1, q = Math.min(W, H); try { pen.drawImage(pic, (W - q) / 2, (H - q) / 2, q, q, i * CELL, 0, CELL, CELL) } catch { /* not ready yet */ } }
				})
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, small)
			}
			for (let i = 0; i < THRONES; i++) { const to = i < n ? Math.min(1, talk[i * 2 + 1] * 1.3) : 0; talk[i * 2] += (to - talk[i * 2]) * (calm ? 1 : 1 - Math.exp(-(to > talk[i * 2] ? 7 : 2.4) * dt)); if (talk[i * 2] > 0.01) busy = performance.now() }
			h.cards.slice(0, n).forEach((c, i) => card.set(c, i * 4))
			gl.uniform3f(u('mid'), h.x, h.y, h.R); gl.uniform2f(u('cam'), Math.cos(h.tilt), Math.sin(h.tilt)); gl.uniform1i(u('count'), n); gl.uniform4fv(u('card'), card); gl.uniform2fv(u('talk'), talk); gl.uniform3f(u('ring'), glow.ring, glow.late ? 1 : 0, 0); if (calm) gl.uniform1f(u('time'), 0)
		}, { ...soft, scale: few(tiny ? 1.6e5 : 9e5, 0.75), fps: () => (performance.now() - busy < 900 ? (tiny ? 20 : 30) : tiny ? 6 : 12) })
		return () => { rest.current?.stop(); light.current?.stop() }
	}, [])
	// While a window is being dragged the last picture stays; the hall is painted anew when it holds still.
	const key = JSON.stringify([scene.x, scene.y, scene.R, scene.tilt, cards].flat(2).map((x) => Math.round(x * 100)))
	const first = useRef(true)
	useEffect(() => { const i = setTimeout(() => { passes.current = 0; rest.current?.wake() }, first.current ? 0 : 90); first.current = false; return () => clearTimeout(i) }, [key])
	useEffect(() => { if (still()) light.current?.wake() })
	useEffect(() => { // the same carved back for everybody
		const el = root.current!.parentElement!; let here = true
		carve(at.ar).then((x) => { if (here && x.length) { el.style.setProperty('--throne', `url(${x[0]})`); el.style.setProperty('--throne-lit', `url(${x[1]})`); el.classList.add('carved') } })
		return () => { here = false }
	}, [at.ar])
	useEffect(() => { const el = root.current!.parentElement!; return () => el.classList.remove('carved') }, [])
	return <div class={'rtv-hall3' + (flat || !painted ? ' flat' : '')} ref={root} aria-hidden="true">
		<canvas ref={back} /><canvas ref={front} class="light" />
	</div>
}

/** What stands behind one picture. */
export const Throne = () => <i class="throne" aria-hidden="true"><i /></i>

/** Where and how large the picture of one person is, for the style sheet. */
export const seatStyle = (at: Round, i: number) => { const p = at.places[i]; return { left: `${p.x}px`, top: `${p.y}px`, width: `${p.w}px`, height: `${p.h}px`, '--w': `${p.w}px`, zIndex: Math.round(p.y + p.h / 2) } as any }
/** The middle of the free wood: words and sword lie around it. */
const heart = (at: Round) => touch(0, (at.ink.y - at.y) / at.R, at.tilt).Y
/** How far the sword turns until it points at somebody; it is drawn pointing at me. */
export const pointing = (at: Round, i: number) => Math.atan2(-at.places[i].X, at.places[i].Y - heart(at)) * 180 / Math.PI

const pen = document.createElement('canvas').getContext('2d')
/** The width of a line in widths of its size. */
const wide = (x: string) => { if (!pen) return x.length * 0.58; pen.font = '720 100px Bricolage, sans-serif'; return pen.measureText(x).width / 100 }
/** One line, or two that are as even as possible. */
function broken(title: string) {
	const w = title.trim().split(/\s+/), out = [[title.trim()]]; let best = Infinity, two: string[] = []
	for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), m = Math.max(wide(a), wide(b)); if (m < best) { best = m; two = [a, b] } }
	return two.length ? [...out, two] : out
}
/** Where the sword lies, how it points and where the words find room beside it, all in table radii. */
function lay(at: Round, title: string, rest: number, turn: number | null) {
	const up = Math.min(1.7, Math.max(1, 0.66 / Math.cos(at.tilt))), Y0 = heart(at), a = (turn ?? 0) * Math.PI / 180, bx = -Math.sin(a), by = Math.cos(a)
	const over = at.places.map((p) => ({ l: p.x - p.w * (0.5 + FRAME.side), r: p.x + p.w * (0.5 + FRAME.side), t: p.y - p.h / 2 - p.w * FRAME.top, b: p.y + p.h / 2 + p.w * FRAME.foot }))
	const spot = (X: number, Y: number) => { const p = project(Math.atan2(X, -Y), Math.hypot(X, Y), 0, at.tilt); return [at.x + p.x * at.R, at.y + p.y * at.R] }
	// the blade is drawn back until its point can be seen, as long as the hilt stays on the wood
	const seen = (r: number) => { const X = bx * r, Y = Y0 + by * r, [x, y] = spot(X, Y); return Math.hypot(X, Y) < 0.95 && !over.some((o) => o.l < x && o.r > x && o.t < y && o.b > y) }
	let back = 0; while (turn !== null && back < 0.7 && !seen(0.82 - back) && Math.hypot(bx * (back + 0.27), Y0 - by * (back + 0.27)) < 0.8) back += 0.04
	const blade = turn === null ? [] : Array.from({ length: 16 }, (_, i) => { const r = -0.19 - back + i * 0.068; return [bx * r, Y0 + by * r] })
	let best = { X: 0, Y: Y0, px: 0.05, lines: [title], up, sx: -bx * back, sy: Y0 - by * back }, v = -1
	for (const lines of broken(title)) { const long = Math.max(...lines.map(wide)); for (let px = 0.18; px > 0.034; px *= 0.93) {
		const ww = px * long / 2 + 0.02, hh = (lines.length * px * 1.05 + rest * Math.min(1, Math.max(0.55, px / 0.1))) * up / 2
		for (const X of turn === null ? [0] : [0, 0.12, -0.12, 0.24, -0.24, 0.36, -0.36, 0.48, -0.48]) for (let d = 0; d < 0.8; d += 0.06) for (const Y of d ? [Y0 - d, Y0 + d] : [Y0]) {
			const out = Math.hypot(Math.abs(X) + ww * 0.8, Math.abs(Y) + hh * 0.8), see = px * (lines.length > 1 ? 0.9 : 1) - Math.hypot(X, Y - Y0) * 0.02 - Math.max(0, out - 0.66) * 0.14
			if (see <= v || out > 0.86) continue
			const [l0, t] = spot(X - ww, Y - hh), [r0] = spot(X + ww, Y - hh), [l1, b] = spot(X - ww, Y + hh), [r1] = spot(X + ww, Y + hh), l = Math.min(l0, l1), r = Math.max(r0, r1)
			if (over.some((o) => o.l < r && o.r > l && o.t < b && o.b > t) || blade.some(([x, y]) => Math.abs(x - X) < ww + 0.07 && Math.abs(y - Y) < hh + 0.08)) continue
			best = { ...best, X, Y, px, lines }; v = see
		}
	} }
	return best
}

/** What lies flat on the table, seen through the camera of the hall: the topic with its time, and the sword. */
export function TableTop({ at, title, left, turn, ruled, children }: { at: Round, title: string, left?: number, turn: number, ruled: boolean, children?: ComponentChildren }) {
	const rest = left === undefined ? 0 : 0.17, [face, setFace] = useState(false), w = useMemo(() => lay(at, title, rest, ruled ? turn : null), [at, face, title, rest > 0, ruled, ruled && turn])
	useEffect(() => { document.fonts?.load('720 100px Bricolage', title).then(() => setFace(true), () => {}) }, []) // measured anew with the real letters
	return <div class={'tbl' + (ruled ? ' ruled' : '')} aria-hidden="true" style={{ left: `${at.x - at.R}px`, top: `${at.y - at.R}px`, width: `${2 * at.R}px`, height: `${2 * at.R}px`, '--r': `${at.R}px`, '--sx': `${w.sx * at.R}px`, '--sy': `${w.sy * at.R}px`, transform: `perspective(${EYE * at.R}px) rotateX(${at.tilt}rad)` } as any}>
		{children}
		<div class="top" style={{ '--px': `${w.px * at.R}px`, '--clock': `${0.13 * at.R * Math.min(1, Math.max(0.55, w.px * 10))}px`, translate: `${w.X * at.R}px ${w.Y * at.R}px`, '--up': w.up.toFixed(3) } as any}>
			<b>{w.lines.map((x) => <span key={x}>{x}</span>)}</b>{left !== undefined && <em class={left < 0 ? 'late' : ''}>{clock(left)}</em>}</div>
	</div>
}
