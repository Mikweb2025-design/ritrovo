import { SKIES } from '../air'
import { asset } from '../nc'

/**
 * What the camera shows: another place behind the person, softer light, a filter. All of it happens in this browser,
 * before the picture leaves it. Until the outline of the person is known, only the background is sent, never the real room.
 */
export const BACKS = ['none', 'soft', 'blur', 'studio', 'shelves', 'loft', 'winter', 'dusk', 'aurora', 'sea', 'cosmos', 'rain', 'own'] as const
export type Back = typeof BACKS[number]
export const FILTERS = ['none', 'warm', 'cool', 'mono', 'film', 'dream', 'comic', 'neon'] as const
export type Filter = typeof FILTERS[number]
export interface Look { back: Back, filter: Filter, light: boolean, aura: boolean }
const PLAIN: Look = { back: 'none', filter: 'none', light: false, aura: false }
const PLACES: Back[] = ['dusk', 'aurora', 'sea', 'cosmos', 'rain', 'studio', 'shelves', 'winter', 'loft']
export const isPlace = (b: unknown): b is Back => PLACES.includes(b as Back)

/** What was chosen last holds even where nothing can be stored: a background must never quietly turn into the real room. */
let current: Look | null = null
export const loadLook = (): Look => {
	if (current) return current
	try {
		const l = { ...PLAIN, ...JSON.parse(localStorage.getItem('ritrovo.look') ?? '{}') }
		return { back: !BACKS.includes(l.back) || (l.back === 'own' && !ownPicture()) ? 'blur' : l.back, filter: FILTERS.includes(l.filter) ? l.filter : 'none', light: !!l.light, aura: !!l.aura }
	} catch { return PLAIN }
}
export const saveLook = (l: Look) => { current = l; try { localStorage.setItem('ritrovo.look', JSON.stringify(l)) } catch { /* private window */ } }
let kept = ''
export const ownPicture = () => { try { return localStorage.getItem('ritrovo.picture') || kept } catch { return kept } }
/** The picture stays on this computer, made small enough to be kept. */
export async function keepPicture(f: Blob) {
	const b = await createImageBitmap(f), c = document.createElement('canvas'), k = Math.max(1280 / b.width, 720 / b.height)
	c.width = 1280; c.height = 720
	c.getContext('2d')!.drawImage(b, (1280 - b.width * k) / 2, (720 - b.height * k) / 2, b.width * k, b.height * k)
	kept = c.toDataURL('image/jpeg', 0.82)
	try { localStorage.setItem('ritrovo.picture', kept) } catch { /* only for now, then */ }
}

const HEAD = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time, phase, late, loud, shift; uniform int world;
`
const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`

const SCENE = HEAD + `out vec4 o;
` + SKIES + `
vec3 studio(vec2 uv, vec2 q) {
	float floor_ = smoothstep(.80, .83, uv.y), n = fbm(q * 3.) * .06;
	vec3 wall = mix(vec3(.20, .23, .34), vec3(.42, .36, .42), uv.y) + n;
	vec2 l = q - vec2(1.42, .26); wall += vec3(1., .66, .34) * exp(-dot(l, l) * 5.) * .85;
	vec2 b = q - vec2(.22, .55); wall += vec3(.32, .42, 1.) * exp(-dot(b, b) * 6.) * .5;
	vec3 c = mix(wall, vec3(.20, .13, .13) + noise(vec2(q.x * 3., uv.y * 60.)) * .06 + wall * .16, floor_);
	float pole = smoothstep(.006, .002, abs(q.x - 1.42)) * step(.30, uv.y) * step(uv.y, .87); c = mix(c, vec3(.05), pole);
	float shade = smoothstep(.01, .0, max(abs(q.x - 1.42) - .07 - (uv.y - .19) * .35, abs(uv.y - .25) - .06)); c = mix(c, vec3(1., .84, .60), shade);
	for (int i = 0; i < 7; i++) { float k = float(i), a = -1.35 + k * .45 + sin(time * .3 + k) * .02; vec2 r = q - vec2(.24, .80); r = mat2(cos(a), -sin(a), sin(a), cos(a)) * r; float t = -r.y / .42; float w = .045 * sin(clamp(t, 0., 1.) * 3.14) ; c = mix(c, mix(vec3(.05, .20, .15), vec3(.16, .42, .27), t), smoothstep(.006, 0., abs(r.x) - w) * step(0., t) * step(t, 1.)); }
	c = mix(c, vec3(.50, .27, .20) * (1.1 - abs(q.x - .24) * 4.), smoothstep(.004, 0., max(abs(q.x - .24) - .075 + (uv.y - .8) * .2, abs(uv.y - .86) - .07)));
	return c;
}
vec3 shelves(vec2 uv, vec2 q) {
	float rows = 4.6, y = uv.y * rows + .2, row = floor(y), f = fract(y), z = 17. + 5. * hash(vec2(row, 3.));
	float x = q.x * z + row * 7.3, id = floor(x), h = hash(vec2(id, row)), tall = .56 + .30 * hash(vec2(id, row + 9.)), g = fract(x);
	vec3 wood = vec3(.24, .13, .085) * (.75 + .5 * noise(vec2(q.x * 3., uv.y * 90.)));
	vec3 ink = h < .2 ? vec3(.50, .15, .13) : h < .4 ? vec3(.14, .27, .38) : h < .6 ? vec3(.62, .47, .27) : h < .78 ? vec3(.16, .32, .25) : vec3(.70, .64, .54);
	float book = step(1. - tall, f + .08) * step(f, .92) * smoothstep(.0, .05, g) * smoothstep(1., .95, g) * step(.07, hash(vec2(id, row + 4.)));
	float band = smoothstep(.02, .0, abs(f - (1.1 - tall))) * step(.5, h) * .5;
	vec3 c = mix(vec3(.055, .032, .030), ink * (.45 + .75 * sin(g * 3.14)) + vec3(.9, .7, .3) * band, book);
	c = mix(c, wood * 1.25, step(.92, f)); c *= .62 + .38 * smoothstep(.0, .25, f);
	vec2 l = q - vec2(1.45, .1); return c * (.42 + 1.45 * exp(-dot(l, l) * 1.5)) * vec3(1.12, .96, .80);
}
vec3 winter(vec2 uv, vec2 q) {
	vec3 c = mix(vec3(.030, .055, .15), vec3(.20, .28, .47), pow(uv.y, 1.2)) + vec3(.8, .9, 1.) * stars(q, 30.) * (1. - uv.y);
	vec2 m = q - vec2(1.36, .22); c += vec3(1., .95, .82) * (smoothstep(.062, .055, length(m)) * .85 + exp(-dot(m, m) * 22.) * .22);
	for (int i = 0; i < 3; i++) {
		float k = float(i), z = 7. - k * 1.7, gx = q.x * z + k * 5.3, id = floor(gx), g = fract(gx) - .5, h = hash(vec2(id, k)), base = .74 + k * .075 + .03 * sin(q.x * (2. + k) + k * 2.);
		float tip = base - (.13 + .10 * h) * (1. + k * .35), t = (uv.y - tip) / (base - tip), wide = clamp(t, 0., 1.) * .17 + fract(t * 4.) * .10;
		float tree = smoothstep(.02, 0., abs(g - (h - .5) * .3) - wide) * step(0., t) * step(t, 1.05) * step(.25, h);
		vec3 far = mix(vec3(.13, .20, .33), vec3(.035, .075, .12), k * .5);
		c = mix(c, far + vec3(.35, .42, .52) * smoothstep(.55, .15, fract(t * 4.)) * .35, tree);
		c = mix(c, mix(vec3(.38, .47, .66), vec3(.72, .79, .92), k * .5) * (1. - (uv.y - base) * .8), smoothstep(-.002, .004, uv.y - base));
	}
	for (int i = 0; i < 4; i++) { float s = 7. + float(i) * 5.; vec2 g = vec2(q.x + sin(time * .4 + float(i)) * .03, uv.y - time * (.055 - .007 * float(i))) * s, id = floor(g), f = fract(g) - .5; float h = hash(id + float(i) * 31.); vec2 d = f - (vec2(hash(id + 2.), hash(id + 5.)) - .5) * .7; c += vec3(.9, .95, 1.) * smoothstep(.10, .02, length(d)) * step(.45, h) * (.85 - .14 * float(i)); }
	return c;
}
vec3 loft(vec2 uv, vec2 q) {
	vec3 c = mix(vec3(.80, .74, .67), vec3(.62, .55, .50), uv.y) * (.93 + .12 * fbm(q * 5.));
	vec2 s = q; s.x += uv.y * .42; vec2 w = (s - vec2(.95, .46)) / vec2(.62, .36);
	float pane = smoothstep(1., .96, abs(w.x)) * smoothstep(1., .95, abs(w.y)) * smoothstep(.02, .05, abs(w.x)) * smoothstep(.04, .08, abs(w.y));
	float leaf = 0.; for (int i = 0; i < 6; i++) { float k = float(i); vec2 r = s - vec2(.62 + k * .13 + sin(time * .35 + k) * .015, .42 + .16 * sin(k * 2.4)); float a = k * 1.1 + sin(time * .4 + k) * .06; r = mat2(cos(a), -sin(a), sin(a), cos(a)) * r; leaf = max(leaf, smoothstep(1.1, .7, length(r / vec2(.10, .035)))); }
	c *= mix(vec3(.60, .60, .70), vec3(1.22, 1.08, .86), pane * (1. - leaf * .75));
	return mix(c, vec3(.40, .27, .20) * (.8 + .3 * noise(vec2(q.x * 2., uv.y * 70.))), smoothstep(.885, .89, uv.y));
}
void main() {
	vec2 uv = gl_FragCoord.xy / res.xy, at = vec2(uv.x + (world == 0 ? 0. : shift), uv.y), q = vec2(at.x * res.x / res.y, uv.y);
	vec3 c = world < 5 ? sky(at) : world == 5 ? studio(uv, vec2(uv.x * res.x / res.y, uv.y)) : world == 6 ? shelves(uv, q) : world == 7 ? winter(uv, q) : loft(uv, vec2(uv.x * res.x / res.y, uv.y));
	o = vec4(world < 5 ? c / (1. + .22 * max(c - .55, 0.) * 4.) : c, 1.);
}`

/** A blur that leaves the person out, otherwise their colours would glow around them. */
const BLUR = `#version 300 es
precision highp float;
uniform sampler2D a, mask; uniform vec2 size, dir; uniform int first; out vec4 o;
void main() {
	vec2 uv = gl_FragCoord.xy / size; vec4 s = vec4(0.);
	for (int i = -7; i <= 7; i++) { float k = float(i); vec2 u = uv + dir * k / size; vec4 c = texture(a, u); float w = exp(-k * k / 24.) * ((first == 1 ? 1. - texture(mask, u).a : c.a) + .004); s += vec4(c.rgb * w, w); }
	o = vec4(s.rgb / s.a, clamp(s.a / 8.6, 0., 1.));
}`

const FINAL = `#version 300 es
precision highp float;
uniform sampler2D cam, mask, back, soft; uniform vec2 size; uniform float gain, time, voice; uniform int cut, filt, light; out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
vec3 lit(vec3 c) { return light == 1 ? mix(vec3(lum(pow(c, vec3(1. / gain)))), pow(c, vec3(1. / gain)), 1.06) * vec3(1.02, 1., .975) : c; }
void main() {
	vec2 uv = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size, px = 1. / size; vec3 raw = texture(cam, uv).rgb, c = raw;
	if (light == 1) { // smooths skin, keeps edges
		vec3 s = c; float n = 1.;
		for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec3 t = texture(cam, uv + vec2(cos(a), sin(a)) * px * (i % 2 == 0 ? 5. : 2.5)).rgb; float w = exp(-dot(t - c, t - c) * 130.); s += t * w; n += w; }
		c = mix(c, s / n, .7);
	}
	c = lit(c);
	float seen = 1.; // filters that look at the camera again must not find the real room there
	if (cut == 1) {
		// the outline is coarse; the colours of the picture show where it really runs
		float m = 0., n = 0.; vec2 st = vec2(1. / 256., 1. / 144.) * 1.1;
		for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 u = uv + vec2(x, y) * st; vec3 d = texture(cam, u).rgb - raw; float w = exp(-dot(d, d) * 26.) + .02; m += texture(mask, u).a * w; n += w; }
		m = smoothstep(.36, .74, m / n); seen = smoothstep(.6, 1., m);
		vec3 b = texture(back, uv).rgb;
		if (voice > .01) { float g = 0.; for (int i = 0; i < 12; i++) { float a = float(i) * .5236; g += texture(mask, uv + vec2(cos(a), sin(a) * 1.7) * (i % 2 == 0 ? .055 : .026)).a; } b += vec3(1., .74, .34) * pow(g / 12., 1.4) * voice * 1.5; }
		c = mix(b, c + b * m * (1. - m) * .5, m);
	}
	float l = lum(c); vec2 v = uv - .5;
	if (filt == 1) c = mix(c, c * vec3(1.13, 1.01, .82) + vec3(.03, .012, 0.), .9);
	else if (filt == 2) c = mix(c, c * vec3(.88, 1., 1.16) + vec3(0., .012, .03), .9);
	else if (filt == 3) c = vec3(smoothstep(.02, .95, l));
	else if (filt == 4) { c = mix(vec3(l), c, .78); c = mix(vec3(.055, .045, .075), vec3(1., .955, .87), c); c *= 1. - dot(v, v) * .85; c += (hash(gl_FragCoord.xy + fract(time)) - .5) * .075; }
	else if (filt == 5) { vec3 g = vec3(0.); for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = sqrt(float(i) + .5) * 5.5; vec2 u = uv + vec2(cos(a), sin(a)) * r * px; vec3 t = texture(cam, u).rgb; g += max(t - .35, 0.) * (cut == 1 ? smoothstep(.6, .9, texture(mask, u).a) : 1.); } c = 1. - (1. - c * .90) * (1. - g / 12. * vec3(.62, .44, .54)); c = mix(vec3(lum(c)), c, .92) + .015; }
	else if (filt >= 6) {
		vec2 e = px * 1.4; float a = lum(texture(cam, uv - e).rgb), b = lum(texture(cam, uv + e).rgb), d = lum(texture(cam, uv + vec2(e.x, -e.y)).rgb), f = lum(texture(cam, uv + vec2(-e.x, e.y)).rgb), k = length(vec2(b - a, d - f)) * seen;
		if (filt == 6) { float q = floor(l * 5. + .5) / 5.; c = c / max(l, .04) * mix(l, q, .85); c = mix(vec3(lum(c)), c, 1.45); vec2 h = mat2(.7, -.7, .7, .7) * gl_FragCoord.xy / 5.; c -= (1. - smoothstep(.1, .3, length(fract(h) - .5) - .22 * (1. - l))) * .10 * step(l, .55); c *= 1. - smoothstep(.10, .24, k) * .85; }
		else c = c * .20 + vec3(.02, .01, .06) + mix(vec3(.15, .95, 1.), vec3(1., .25, .75), uv.x + .25 * sin(time * .6 + uv.y * 4.)) * smoothstep(.03, .26, k) * 1.5;
	}
	o = vec4(clamp(c, 0., 1.), 1.);
}`

let seg: Promise<any> | null = null, failed = 0
/** Loaded when somebody chooses a background, not before. Runs in this browser only. */
const segmenter = () => seg ??= (async () => {
	if (failed && performance.now() - failed < 15000) throw new Error('segmentation failed a moment ago')
	const base = asset('js/seg/')
	if (!(window as any).SelfieSegmentation) await new Promise<void>((ok, no) => {
		const s = document.createElement('script'); s.src = base + 'selfie_segmentation.js'; s.nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce ?? ''
		s.onload = () => ok(); s.onerror = () => no(new Error('segmentation')); document.head.append(s)
	})
	const x = new (window as any).SelfieSegmentation({ locateFile: (f: string) => base + (f.endsWith('.binarypb') ? 'graph.tflite' : f) })
	x.setOptions({ modelSelection: 1, selfieMode: false })
	await x.initialize()
	return x
})().catch((e) => { seg = null; if (!failed || performance.now() - failed > 15000) failed = performance.now(); throw e })

let line: Promise<unknown> = Promise.resolve()
/** One picture after the other: there is one segmenter for the page, and an outline must never reach somebody else's picture. */
const outline = (image: HTMLCanvasElement, use: (mask: CanvasImageSource) => void) => {
	const p = line.then(async () => {
		const s = await segmenter()
		let late = false
		s.onResults((r: any) => { if (!late) use(r.segmentationMask) })
		await Promise.race([s.send({ image }), new Promise((_, no) => setTimeout(() => no(new Error('outline takes too long')), 4000))]).finally(() => { late = true })
	})
	line = p.catch(() => {})
	return p
}

/** Timers of a hidden window sleep, those of a worker do not: the picture goes on while one reads something else. */
const ticker = (ms: number, fn: () => void) => {
	try {
		const u = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' })), w = new Worker(u)
		w.onmessage = fn; URL.revokeObjectURL(u)
		return () => w.terminate()
	} catch { const i = window.setInterval(fn, ms); return () => clearInterval(i) }
}

export class Dresser {
	out: MediaStreamTrack
	/** Loudness of the own voice, for the glow. */
	voice = 0
	/** Which part of a shared place one sits in. */
	shift = 0
	away = false
	onAway: (on: boolean) => void = () => {}
	onFail: () => void = () => {}
	/** Milliseconds per picture and per outline, and pictures so far. */
	stats = { draw: 0, cut: 0, frames: 0, masks: 0 }
	private video = document.createElement('video')
	private canvas = document.createElement('canvas')
	private small = Object.assign(document.createElement('canvas'), { width: 256, height: 144 })
	private mask = Object.assign(document.createElement('canvas'), { width: 256, height: 144 })
	private probe = Object.assign(document.createElement('canvas'), { width: 16, height: 18 })
	private gl: WebGL2RenderingContext
	private progs: Record<string, { p: WebGLProgram, u: (n: string) => WebGLUniformLocation | null }> = {}
	private tex: Record<string, WebGLTexture> = {}
	private fbo: Record<string, { f: WebGLFramebuffer, w: number, h: number }> = {}
	private halt: () => void
	private writer: WritableStreamDefaultWriter<VideoFrame> | null = null
	private over = false
	private busy = false
	private cutAt = 0
	private maskAt = 0
	private told = false
	private lookAt = 0
	private gone = 0
	private gain = 1
	private glow = 0
	private fresh = false
	private top = 720
	/** Height that is enough for the others; many direct connections are served with a smaller picture. */
	enough = 720
	private born = performance.now()
	private sceneAt = -1

	constructor(public raw: MediaStreamTrack, private look: Look) {
		const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, desynchronized: false, powerPreference: 'high-performance' })
		if (!gl) throw new Error('no webgl')
		this.gl = gl
		const make = (frag: string) => {
			const p = gl.createProgram()!
			for (const [k, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as [number, string][]) { const s = gl.createShader(k)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('ritrovo: look', gl.getShaderInfoLog(s)); gl.attachShader(p, s) }
			gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p)
			const known = new Map<string, WebGLUniformLocation | null>()
			return { p, u: (n: string) => { if (!known.has(n)) known.set(n, gl.getUniformLocation(p, n)); return known.get(n)! } }
		}
		this.progs = { scene: make(SCENE), blur: make(BLUR), final: make(FINAL) }
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
		gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
		for (const n of ['cam', 'mask', 'own', 'scene', 'b1', 'b2']) {
			const t = this.tex[n] = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t)
			for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
			const size = { scene: [640, 360], b1: [320, 180], b2: [320, 180] }[n] ?? [1, 1]
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size[0], size[1], 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
			if (size[0] > 1) { const f = gl.createFramebuffer()!; gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); this.fbo[n] = { f, w: size[0], h: size[1] } }
		}
		this.video.muted = true; this.video.playsInline = true; this.video.srcObject = new MediaStream([raw]); this.video.play().catch(() => {})
		const G = (window as any).MediaStreamTrackGenerator
		if (G) { const g = new G({ kind: 'video' }); this.writer = g.writable.getWriter(); this.out = g } else this.out = (this.canvas as any).captureStream(30).getVideoTracks()[0]
		// Whoever stops the picture means the camera too, so its light goes off.
		const stop = this.out.stop.bind(this.out)
		this.out.stop = () => { stop(); this.close(); raw.stop() }
		raw.addEventListener('ended', () => { if (!this.over) this.out.stop() })
		this.set(look)
		this.halt = ticker(33, () => this.frame())
	}

	set(l: Look) {
		const was = this.look; this.look = l; this.sceneAt = -1
		if (l.back === 'own') {
			const i = new Image(); i.onload = () => { if (this.over) return; const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex.own); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, i) }
			i.src = ownPicture()
		}
		if (l.back === 'none') { this.setAway(false); this.mask.getContext('2d')!.clearRect(0, 0, 256, 144); this.fresh = true } else if (was.back === 'none' || !this.stats.masks) { this.told = false; this.maskAt = performance.now(); segmenter().catch((e) => { console.error('ritrovo: background', e); this.told = true; this.onFail() }) }
	}

	private setAway(on: boolean) { this.gone = 0; if (on !== this.away) { this.away = on; this.onAway(on) } }

	private async cut() {
		if (this.busy || this.over || performance.now() - this.cutAt < Math.min(400, Math.max(45, this.stats.cut * 1.6))) return
		this.busy = true
		const t0 = this.cutAt = performance.now()
		try {
			this.small.getContext('2d')!.drawImage(this.video, 0, 0, 256, 144)
			await outline(this.small, (m) => {
				if (this.over || this.look.back === 'none') return
				const g = this.mask.getContext('2d')!
				// Mixed with the last one, so the outline does not tremble.
				g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.68)'; g.fillRect(0, 0, 256, 144)
				g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.68; g.drawImage(m, 0, 0, 256, 144); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'
				this.fresh = true; this.stats.masks++; this.maskAt = performance.now(); this.told = false
			})
			if (this.stats.masks > 3) this.stats.cut += (performance.now() - t0 - this.stats.cut) * 0.2 // the first ones still set things up
		} catch { this.cutAt = performance.now() + 1000 } finally { this.busy = false }
	}

	/** An old outline would become a window into the real room as soon as the person moves. */
	private expire() {
		const age = performance.now() - this.maskAt
		if (age > 1500 && this.stats.masks) { this.stats.masks = 0; this.mask.getContext('2d')!.clearRect(0, 0, 256, 144); this.fresh = true }
		if (age > 20000 && !this.told) { this.told = true; this.onFail() }
	}

	/** Once a second: is somebody there, and is there enough light? */
	private judge() {
		const g = this.probe.getContext('2d', { willReadFrequently: true })!
		g.clearRect(0, 0, 16, 18); g.drawImage(this.video, 0, 0, 16, 9); g.drawImage(this.mask, 0, 9, 16, 9)
		const d = g.getImageData(0, 0, 16, 18).data
		let l = 0, w = 0, m = 0
		for (let i = 0; i < 144; i++) { const a = d[(i + 144) * 4 + 3] / 255, k = 0.15 + a; l += (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255 * k; w += k; m += a }
		const y = Math.max(0.04, l / w); this.gain += (Math.min(2.1, Math.max(1.05, Math.log(y) / Math.log(0.52))) - this.gain) * 0.35
		if (this.look.back === 'none' || this.stats.masks < 5) return
		if (m / 144 < 0.02) { if (++this.gone >= 4) this.setAway(true) } else this.setAway(false)
	}

	private paint(name: string, to: { f: WebGLFramebuffer, w: number, h: number } | null, bind: Record<string, string>, set: (u: (n: string) => WebGLUniformLocation | null) => void) {
		const gl = this.gl, { p, u } = this.progs[name]
		gl.bindFramebuffer(gl.FRAMEBUFFER, to?.f ?? null); gl.viewport(0, 0, to?.w ?? this.canvas.width, to?.h ?? this.canvas.height); gl.useProgram(p)
		Object.entries(bind).forEach(([k, v], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[v]); gl.uniform1i(u(k), i) })
		set(u); gl.drawArrays(gl.TRIANGLES, 0, 3)
	}

	private frame() {
		const v = this.video, gl = this.gl, l = this.look
		if (this.over || v.readyState < 2 || !v.videoWidth || gl.isContextLost()) return
		if (this.writer && (this.writer.desiredSize ?? 1) <= 0) return
		const t0 = performance.now(), time = (t0 - this.born) / 1000, k = Math.min(1, Math.min(this.top, this.enough) / v.videoHeight), W = Math.round(v.videoWidth * k / 2) * 2, H = Math.round(v.videoHeight * k / 2) * 2
		if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H }
		if (t0 - this.lookAt > 1000) { this.lookAt = t0; this.judge() }
		if (l.back !== 'none') { this.cut(); this.expire() }
		gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.cam); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v)
		if (this.fresh) { this.fresh = false; gl.bindTexture(gl.TEXTURE_2D, this.tex.mask); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.mask) }
		this.glow += (this.voice - this.glow) * (this.voice > this.glow ? 0.4 : 0.1)
		let back = 'b2'
		if (l.back === 'own') back = 'own'
		else if (isPlace(l.back)) {
			back = 'scene'
			if (time - this.sceneAt > 0.09 || this.sceneAt < 0) { // slow places need no thirty pictures a second
				this.sceneAt = time
				this.paint('scene', this.fbo.scene, {}, (u) => { gl.uniform3f(u('res'), 640, 360, 1); gl.uniform1f(u('time'), time % 3600); gl.uniform1f(u('phase'), 0.6); gl.uniform1f(u('late'), 0); gl.uniform1f(u('loud'), 0.25 + Math.min(0.75, this.glow)); gl.uniform1f(u('shift'), this.shift); gl.uniform1i(u('world'), PLACES.indexOf(l.back)) })
			}
		} else if (l.back !== 'none') for (let i = 0; i < (l.back === 'blur' ? 3 : 1); i++) {
			this.paint('blur', this.fbo.b1, { a: i ? 'b2' : 'cam', mask: 'mask' }, (u) => { gl.uniform2f(u('size'), 320, 180); gl.uniform2f(u('dir'), 1 + i * 0.5, 0); gl.uniform1i(u('first'), i ? 0 : 1) })
			this.paint('blur', this.fbo.b2, { a: 'b1', mask: 'mask' }, (u) => { gl.uniform2f(u('size'), 320, 180); gl.uniform2f(u('dir'), 0, 1 + i * 0.5); gl.uniform1i(u('first'), 0) })
		}
		this.paint('final', null, { cam: 'cam', mask: 'mask', back }, (u) => {
			gl.uniform2f(u('size'), W, H); gl.uniform1f(u('gain'), this.gain); gl.uniform1f(u('time'), time % 3600); gl.uniform1f(u('voice'), l.aura ? Math.min(1, this.glow * 1.6) : 0)
			gl.uniform1i(u('cut'), l.back === 'none' ? 0 : 1); gl.uniform1i(u('filt'), FILTERS.indexOf(l.filter)); gl.uniform1i(u('light'), l.light ? 1 : 0)
		})
		if (this.writer) this.hand(new VideoFrame(this.canvas, { timestamp: Math.round(t0 * 1000) }))
		this.stats.frames++; this.stats.draw += (performance.now() - t0 - this.stats.draw) * 0.05
		// A weak machine sends a smaller picture instead of a stuttering one.
		if (this.stats.frames % 90 === 0 && this.stats.draw > 22 && this.top > 360) this.top = this.top === 720 ? 540 : 360
	}

	private bytes: Uint8Array[] = []
	private lent = false
	/**
	 * One copy out of the graphics card for everybody. Handed over as it is, each connection would fetch the picture
	 * for itself, and with a few people in the room that is more than a computer can do.
	 */
	private async hand(f: VideoFrame) {
		if (this.lent) { f.close(); return }
		this.lent = true
		try {
			const w = f.codedWidth, h = f.codedHeight, timestamp = f.timestamp, b = this.bytes.pop() ?? new Uint8Array(w * h * 4), data = b.length === w * h * 4 ? b : new Uint8Array(w * h * 4)
			const layout = await f.copyTo(data, { format: 'RGBA', layout: [{ offset: 0, stride: w * 4 }] } as any)
			const g = new VideoFrame(data, { format: 'RGBA', codedWidth: w, codedHeight: h, timestamp, layout })
			if (this.bytes.length < 2) this.bytes.push(data) // the frame has a copy of its own
			if (this.over) g.close(); else this.writer!.write(g).catch(() => g.close())
		} catch (e) { if (!this.over) console.warn('ritrovo: picture', e) } finally { f.close(); this.lent = false }
	}

	close() {
		if (this.over) return
		this.over = true; this.halt(); this.video.srcObject = null; this.writer?.close().catch(() => {})
		this.gl.getExtension('WEBGL_lose_context')?.loseContext()
	}
}

const made = new WeakMap<MediaStreamTrack, Dresser>()
export const dresser = (t: MediaStreamTrack | null | undefined) => (t ? made.get(t) : undefined)
/** Gives the track to show for this look: the camera itself, or a dressed picture of it. */
export function dress(t: MediaStreamTrack, l: Look): MediaStreamTrack {
	const d = made.get(t), plain = l.back === 'none' && l.filter === 'none' && !l.light
	if (d) { if (!plain) { d.set(l); return t } d.close(); made.delete(t); return d.raw }
	if (plain) return t
	const x = new Dresser(t, l); made.set(x.out, x)
	return x.out
}
