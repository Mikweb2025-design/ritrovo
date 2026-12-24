import { EYE, project } from './scene'

/** What the carved frame adds around a picture, in widths of the picture: at the sides, on top, below. */
export const FRAME = { side: 0.085, top: 0.17, foot: 0.075 }
/** How far the painting of the frame reaches beyond the picture; the rest of it is shadow and glow. */
export const REACH = { side: 0.2, top: 0.3, foot: 0.2 }

/** A picture on its throne: middle and size in pixels, and where the throne stands around the table, in table radii (x to the right, y towards me). */
export interface Place { x: number, y: number, w: number, h: number, X: number, Y: number, tall: number }
/** The table in the picture: middle, radius and how far it leans back. `ink` is the free room in the middle for words. */
export interface Round { x: number, y: number, R: number, tilt: number, ar: number, ink: { y: number, h: number, w: number }, places: Place[] }

/** From the screen down to the table top; everything in table radii. */
export function touch(x: number, y: number, tilt: number) {
	const c = Math.cos(tilt), s = Math.sin(tilt), t = (EYE * c) / Math.max(0.05, EYE * c + y * s)
	return { X: x * t, Y: EYE * s + (y * c - EYE * s) * t }
}
/** How high something reaches that stands at Y and ends at `top` on the screen. */
const rises = (Y: number, top: number, tilt: number) => { const c = Math.cos(tilt), s = Math.sin(tilt); return (EYE * Y * c - top * (EYE - Y * s)) / (EYE * s - top * c) }

const between = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
type Box = { x: number, y: number, w: number, h: number }
const outer = (p: Box) => ({ l: p.x - p.w * (0.5 + FRAME.side), r: p.x + p.w * (0.5 + FRAME.side), t: p.y - p.h / 2 - p.w * FRAME.top, b: p.y + p.h / 2 + p.w * FRAME.foot })

/** Everybody evenly along a rounded track inside the window, me in the middle at the front. Null when they do not fit at this size. */
function track(n: number, w: number, h: number, size: number, ar: number, bend: number, ink: { w: number, h: number }, from = 0): Box[] | null {
	const rx = 0.5 + FRAME.side, tall = 1 / ar + FRAME.top + FRAME.foot
	if (size * 1.1 * rx * 2 > w || size * 1.1 * tall > h) return null
	const spot = (a: number) => { const c = Math.sin(a), s = Math.cos(a), px = Math.sign(c) * Math.abs(c) ** (2 / bend), py = Math.sign(s) * Math.abs(s) ** (2 / bend); return { px, py } }
	const at = (px: number, py: number) => {
		const mine = py > 0.999 && !from, k = n === 1 ? 1 : mine ? (n === 2 ? 0.62 : n < 5 ? 0.84 : n < 7 ? 0.94 : 1.09) : n === 2 ? 1.3 : 0.9 + (n < 6 ? 0.5 : n < 9 ? 0.26 : 0.19) * (py + 1) / 2, sw = size * k, sh = sw / ar
		return { x: w / 2 + px * (w / 2 - sw * rx), y: h / 2 + py * (h - sw * tall) / 2 + sw * (FRAME.top - FRAME.foot) / 2, w: sw, h: sh }
	}
	const N = 240, way = [0], ps = Array.from({ length: N + 1 }, (_, i) => { const { px, py } = spot(-i / N * 2 * Math.PI); return { ...at(px, py), px, py } })
	for (let i = 1; i <= N; i++) way.push(way[i - 1] + Math.hypot(ps[i].x - ps[i - 1].x, ps[i].y - ps[i - 1].y))
	const out: Box[] = []
	for (let i = 0, j = 0; i < n; i++) { const to = way[N] * (i + from) / n; while (way[j] < to - 0.001) j++; out.push(at(ps[j].px, ps[j].py)) }
	return clear(out, w, ink, h) ? out : null
}
/** Whether nobody covers anybody, or the words in the middle. */
function clear(out: Box[], w: number, ink: { w: number, h: number }, h: number) {
	const n = out.length, o = out.map(outer), gap = Math.min(10, w * 0.012), mid = { l: (w - ink.w) / 2, r: (w + ink.w) / 2, t: h * (n === 2 ? 0.64 : 0.51) - ink.h / 2, b: h * (n === 2 ? 0.64 : 0.51) + ink.h / 2 }
	for (let i = 0; i < n; i++) {
		const a = o[i]
		if (a.l < -1 || a.r > w + 1 || a.t < -1 || a.b > h + 1 || (a.l < mid.r && a.r > mid.l && a.t < mid.b && a.b > mid.t)) return false
		for (let j = i + 1; j < n; j++) { const b = o[j]; if (a.l < b.r + gap && a.r + gap > b.l && a.t < b.b + gap && a.b + gap > b.t) return false }
	}
	return true
}

/** A narrow window: rows behind the table and rows in front of it, a little curved. I sit in the front row. */
function rows(n: number, w: number, h: number, ar: number, cols: number, ink: { h: number }): Box[] | null {
	const count = Math.ceil(n / cols), gap = 9, tall = 1 / ar + FRAME.top + FRAME.foot, back = Math.floor(count / 2), bow = count > 1 && cols > 2 ? 10 : 0
	const size = Math.min((w - (cols - 1) * gap) / cols / (1 + 2 * FRAME.side), (h - ink.h - (count - 1) * gap - bow) / count / tall)
	if (count < 2 || size < 30) return null
	const lines: number[][] = [], order = [0, ...Array.from({ length: n - 1 }, (_, i) => i + 1)]
	for (let i = 0; i < count; i++) lines.push(order.splice(0, Math.floor(order.length / (count - i))))
	const front = lines[0]; front.splice((front.length - 1) >> 1, 0, front.shift()!)
	const out: Box[] = []
	lines.forEach((l, i) => { // from the front to the back
		const at = count - 1 - i, y = at * (size * tall + gap) + (at >= back ? ink.h + bow : 0) + size * (FRAME.top + 0.5 / ar), wide = size * (1 + 2 * FRAME.side) + gap
		l.forEach((who, j) => { const o = j - (l.length - 1) / 2, x = w / 2 + o * wide; out[who] = { x, y: y + (at < back ? 1 : -1) * bow * (l.length > 2 ? Math.abs(o) / ((l.length - 1) / 2) : 0), w: size, h: size / ar } })
	})
	return out
}

/** Seats everybody as large as the window allows and lays the table between them. `top` and `foot` say how much hall there is above and below the room. */
export function round(n: number, w: number, h: number): Round {
	const ink = { w: between(w * 0.27, 104, 420), h: between(h * 0.21, 58, 200) }
	let best: { v: number, ar: number, boxes: Box[] } | null = null
	for (const from of w < h * 0.8 && n % 2 === 0 && n > 2 ? [0, 0.5] : [0]) for (const ar of [1.3, 1.12, 0.96, 0.84]) for (const bend of [2, 2.4, 3, 4, 6]) {
		// a wide window shall not give up the round shape for a few pixels
		const like = (1 - (bend - 2) * 0.035 - from * 0.2) * (ar < 0.9 ? 0.94 : 1)
		for (let size = Math.min(Math.min(w, h) * 0.72, 1.35 * Math.sqrt(w * h / n / (1 / ar + 0.25) / 1.17)); size > 34; size *= 0.965) {
			if (best && (size * size / ar) * like <= best.v) break
			const boxes = track(n, w, h, size, ar, bend, ink, from)
			if (boxes) { best = { v: (size * size / ar) * like, ar, boxes }; break }
		}
	}
	if (w < h * 0.8 && n > 2) for (const ar of [1.12, 0.96, 0.84]) for (let cols = 2; cols < 5; cols++) { const boxes = rows(n, w, h, ar, cols, ink), v = boxes ? boxes[0].w ** 2 / ar * 0.86 : 0; if (boxes && v > (best?.v ?? 0) && boxes.every((b) => outer(b).t > -1 && outer(b).b < h + 1)) best = { v, ar, boxes } }
	if (!best) { const s = Math.max(24, Math.min(w / Math.ceil(Math.sqrt(n * w / Math.max(1, h))), h / 3) * 0.7); best = { v: 0, ar: 1, boxes: Array.from({ length: n }, (_, i) => { const a = i / n * 2 * Math.PI; return { x: w / 2 - Math.sin(a) * (w / 2 - s * 0.6), y: h / 2 + Math.cos(a) * (h / 2 - s * 0.7), w: s, h: s } }) } }
	const { boxes, ar } = best, cx = w / 2
	// The far edge runs behind the feet of those who sit there, the near edge under my own picture.
	const back = boxes.filter((b) => b.y < h * 0.42 && Math.abs(b.x - cx) < w * 0.2).map((b) => outer(b).b)
	const far = back.length ? Math.max(...back) - 2 : h * 0.3, near = Math.max(h * 0.99, far + 90)
	const sides = boxes.filter((b) => Math.abs(b.y - h / 2) < h * 0.3 && Math.abs(b.x - cx) > w * 0.12).map((b) => Math.abs(b.x - cx) - b.w * (0.5 + FRAME.side))
	const reach = sides.length ? Math.min(...sides) + boxes[0].w * 0.24 : w * 0.36
	const deep = (t: number) => { const c = Math.cos(t), s = Math.sin(t); return c * EYE / (EYE + s) + c * EYE / (EYE - s) }
	let R = w < h ? w * 0.47 : between(reach, w * 0.3, w * 0.46), tilt = 1.24
	while (tilt > (w < h ? 0.7 : 0.62) && deep(tilt) * R < near - far) tilt -= 0.01
	R = Math.min(R, (near - far) / deep(tilt))
	const y = far + R * Math.cos(tilt) * EYE / (EYE + Math.sin(tilt))
	const places = boxes.map((b) => { const o = outer(b), p = touch((b.x - cx) / R, (o.b - y) / R, tilt); return { ...b, ...p, tall: rises(p.Y, (o.t + b.w * 0.08 - y) / R, tilt) } })
	// the words lie where they find the most room between the pictures
	const free = boxes.map(outer), edge = (b: number) => y + R * project(b, 0.6, 0, tilt).y, a = edge(0), z = edge(Math.PI); let spot = { y, h: ink.h, w: ink.w, v: -1 }
	for (let hh = Math.min(z - a, R * 0.62); hh > 26; hh *= 0.86) for (let yy = a + hh / 2; yy <= z - hh / 2 + 1; yy += 5) {
		let half = R * 1.15 / 2
		for (const o of free) if (o.t < yy + hh / 2 && o.b > yy - hh / 2) half = Math.min(half, o.l > cx ? o.l - cx : o.r < cx ? cx - o.r : 0)
		const v = Math.min(1, half / (R * 0.5)) * Math.min(1, hh / (R * 0.4 * Math.cos(tilt) + 26)) - Math.abs(yy - (a + z) / 2) / R * 0.12
		if (v > spot.v) spot = { y: yy, h: hh, w: half * 2, v }
	}
	return { x: cx, y, R, tilt, ar, ink: { y: spot.y, h: spot.h, w: spot.w }, places }
}

/** One throne back, carved in oak with gold, painted once and used by everybody. h = height of the picture, lit = its owner speaks. */
const CARVED = `#version 300 es
precision highp float;
uniform vec2 size; uniform float h, lit; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float grain(vec2 p) { return .55 * noise(p * vec2(6., 90.)) + .3 * noise(p * vec2(14., 240.) + 9.) + .15 * noise(p * vec2(30., 620.) + 31.); }
const float RY = .24;
float box(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
/** Distance to the opening; it has the same outline as the picture in the style sheet. */
float hole(vec2 q) {
	if (q.y < RY) { vec2 e = vec2(q.x / .5, (q.y - RY) / RY); float l = length(e); vec2 g = vec2(e.x / .5, e.y / RY) / max(l, .001); return (l - 1.) / max(length(g), .001); }
	return box(q - vec2(0., (h + RY) * .5 - RY * .5), vec2(.5, (h - RY) * .5 + RY * .5), .05);
}
/** The length along the frame, for everything that repeats. */
float along(vec2 q) { return q.y < RY ? atan(q.x, RY - q.y) * .42 : sign(q.x) * (.66 + q.y - RY); }
float ball(vec2 p, float r) { float d = length(p); return d < r ? sqrt(r * r - d * d) : -1.; }
/** Height of the carving, and what it is made of: 1 oak, 2 gold, 3 ruby. Outside it is below zero. */
float relief(vec2 q, out float stuff) {
	float d = hole(q), u = along(q), z = -1.; stuff = 1.; vec2 m = vec2(abs(q.x), q.y);
	// the arch: a gold bead, a hollow with leaves, a gold fillet
	if (d > -.004 && d < .074) {
		z = .012 + .018 * sin(clamp(d / .074, 0., 1.) * 3.1416);
		float leaf = abs(fract(u * 15.) - .5), v = (d - .036) / .02; z += .012 * smoothstep(.42, .10, leaf + abs(v) * .34) - .010 * smoothstep(.07, .02, abs(leaf - .02) + .02 * abs(v)) * step(abs(v), .8);
		if (d < .013) { stuff = 2.; vec2 b = vec2((fract(u * 34.) - .5) / 34., d - .005); z = .016 + max(ball(b, .0115), 0.) * 1.3; }
		if (d > .058) { stuff = 2.; z = .020 + max(ball(vec2(0., d - .066), .009), 0.) * 1.5; }
	}
	// two turned posts with a ball on top
	float px = m.x - .553, top = RY + .035, foot = h + .055;
	if (abs(px) < .040 && q.y > top && q.y < foot) {
		float t = (q.y - top) / (foot - top), w = .025 + .006 * sin(t * 60.) * smoothstep(.0, .1, t) * smoothstep(.34, .22, abs(t - .5)) + .008 * smoothstep(.40, .47, abs(t - .5));
		if (abs(px) < w) { float zz = .030 + sqrt(w * w - px * px) * 1.1; if (zz > z) { z = zz; stuff = 1.; } float ring = min(min(abs(t - .06), abs(t - .94)), abs(t - .5)); if (ring < .009) { stuff = 2.; z += .006; } }
	}
	float b = ball(vec2(px, q.y - top + .024), .031); if (b > 0.) { z = .045 + b; stuff = 2.; }
	b = ball(vec2(px, q.y - top + .062), .013); if (b > 0.) { z = .045 + b; stuff = 2.; }
	// the plinth below
	float pl = box(q - vec2(0., h + .046), vec2(.585, .032), .012); if (pl < 0.) { z = max(z, .034 + .012 * smoothstep(0., -.012, pl)); stuff = 1.; float l = abs(q.y - h - .046); if (l < .006) { stuff = 2.; z += .005; } float s = abs(fract(q.x * 9. + .5) - .5) / 9.; float k = ball(vec2(s, q.y - h - .046), .013); if (k > 0. && m.x < .52) { stuff = 2.; z = .05 + k; } }
	// the crest: a lily of gold that holds a ruby
	vec2 c = q - vec2(0., -.082); float petal = max(ball((c - vec2(0., -.026)) * vec2(1.7, 1.), .058), max(ball((mat2(.62, .78, -.78, .62) * vec2(m.x - .052, c.y - .004)) * vec2(1.9, 1.), .054), ball((mat2(.18, .98, -.98, .18) * vec2(m.x - .092, c.y - .036)) * vec2(2.2, 1.), .048)));
	if (petal > 0.) { z = .045 + petal * .8; stuff = 2.; }
	float seat = ball(c - vec2(0., .022), .036); if (seat > 0.) { z = .06 + min(seat, .018); stuff = 2.; } float gem = ball(c - vec2(0., .022), .024); if (gem > 0.) { z = .075 + gem * .7; stuff = 3.; }
	return z;
}
vec4 look(vec2 q) {
	float stuff, s2, z = relief(q, stuff); float d = hole(q);
	if (z < 0.) { // the shadow it throws, and the glow when its owner speaks
		vec2 p = q - vec2(0., .025); float far = min(max(hole(p) - .074, 0.), min(length(max(abs(p - vec2(0., (h + RY) * .5)) - vec2(.575, (h - RY) * .5 + .05), 0.)), max(length(p - vec2(0., -.10)) - .06, 0.)));
		if (d < 0.) return vec4(0.);
		float edge = smoothstep(0., .05, REACHX - abs(q.x)) * smoothstep(0., .05, q.y + REACHT) * smoothstep(0., .05, h + REACHB - q.y);
		float sh = .62 * exp(-far * 17.), gl = lit * (exp(-far * 24.) * 1.1 + exp(-far * 8.) * .6);
		return vec4(vec3(1., .66, .22) * gl, max(sh * (1. - lit * .6), gl * .3)) * edge;
	}
	const float E = .0016; vec3 n = normalize(vec3(z - max(relief(q + vec2(E, 0.), s2), 0.), z - max(relief(q + vec2(0., E), s2), 0.), E * 1.1));
	vec3 l = normalize(vec3(-.25 - q.x * .5, -.8, .85)), cool = normalize(vec3(.8 * sign(q.x + .001), .15, .5)), H = normalize(l + vec3(0., 0., 1.));
	float g = q.y > RY || abs(q.x) > .5 ? grain(q.yx) : grain(vec2(along(q), d)), dif = max(dot(n, l), 0.), sp = max(dot(n, H), 0.);
	vec3 c;
	if (stuff < 1.5) c = mix(vec3(.085, .028, .012), vec3(.27, .105, .042), smoothstep(.1, .95, g)) * (.25 + 1.3 * dif) + vec3(1., .72, .42) * pow(sp, 26.) * .22;
	else if (stuff < 2.5) { float env = .5 + .5 * sin(n.y * 5. + n.x * 3. + 1.); c = mix(vec3(.20, .085, .018), vec3(.98, .62, .20), clamp(.15 + dif * .75 + env * .16, 0., 1.)) + vec3(1., .86, .56) * pow(sp, 38.) * .95; }
	else c = mix(vec3(.16, .0, .02), vec3(.86, .03, .07), dif) + vec3(1., .75, .7) * pow(sp, 60.) + vec3(.6, .02, .05) * pow(1. - n.z, 2.);
	c += vec3(.20, .26, .62) * pow(max(dot(n, cool), 0.), 2.) * .22;
	float base = smoothstep(h * .5, h + .1, q.y); c *= 1. - .42 * base * (1. - lit * .5); // it stands in the shade below
	if (stuff > 1.5 && stuff < 2.5) c += lit * vec3(1., .60, .16) * (.42 + .3 * dif); else c += lit * vec3(.42, .19, .04) * (.4 + dif);
	if (stuff > 2.5) c += lit * vec3(1., .12, .1) * .8;
	c = pow(clamp(c, 0., 1.), vec3(1. / 1.35)); return vec4(c, 1.);
}
void main() {
	vec2 px = vec2(1. + 2. * REACHX_, h + REACHT + REACHB) / size, q = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) * px - vec2(.5 + REACHX_, REACHT); vec4 s = vec4(0.);
	for (int i = 0; i < 4; i++) s += look(q + (vec2(i & 1, i >> 1) - .5) * .5 * px);
	o = s / 4.;
}`.replaceAll('REACHX_', REACH.side.toFixed(3)).replaceAll('REACHX', (0.5 + REACH.side).toFixed(3)).replaceAll('REACHT', REACH.top.toFixed(3)).replaceAll('REACHB', REACH.foot.toFixed(3))

const made = new Map<number, Promise<string[]>>()
/** Two pictures of the same throne, at rest and lit. Empty where there is no graphics card. */
export function carve(ar: number) {
	if (!made.has(ar)) made.set(ar, (async () => {
		const h = 1 / ar, W = matchMedia('(pointer: coarse)').matches ? 620 : 900, c = Object.assign(document.createElement('canvas'), { width: W, height: Math.round(W * (h + REACH.top + REACH.foot) / (1 + 2 * REACH.side)) })
		const gl = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true })
		if (!gl) return []
		const p = gl.createProgram()!
		for (const [k, src] of [[gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'], [gl.FRAGMENT_SHADER, CARVED]] as const) { const s = gl.createShader(k)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s) }
		gl.linkProgram(p); const soon = gl.getExtension('KHR_parallel_shader_compile') // the page goes on meanwhile
		while (soon && !gl.isContextLost() && !gl.getProgramParameter(p, soon.COMPLETION_STATUS_KHR)) await new Promise((ok) => setTimeout(ok, 30))
		if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return []
		gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
		const at = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0); gl.viewport(0, 0, c.width, c.height)
		gl.uniform2f(gl.getUniformLocation(p, 'size'), c.width, c.height); gl.uniform1f(gl.getUniformLocation(p, 'h'), h)
		const out: string[] = []
		for (const lit of [0, 1]) { gl.uniform1f(gl.getUniformLocation(p, 'lit'), lit); gl.drawArrays(gl.TRIANGLES, 0, 3); const b = await new Promise<Blob | null>((ok) => c.toBlob(ok)); if (b) out.push(URL.createObjectURL(b)) }
		const lost = gl.isContextLost(); gl.getExtension('WEBGL_lose_context')?.loseContext(); return !lost && out.length === 2 ? out : []
	})().catch(() => []))
	return made.get(ar)!
}
