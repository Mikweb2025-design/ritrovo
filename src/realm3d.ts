import { still } from './gl'
import type { Place } from './types'

/** The realm as a real landscape: one grid for the land, a sheet of water, and small buildings, all shaped on the graphics card. */
export const MOST = 14, ROADS = 24
/** The same spots as in lib/Service/RealmService.php. */
export const spotOf = (i: number): [number, number] => { const r = Math.sqrt(i / MOST) * 1.5; return [r * Math.cos(i * 2.39996), r * Math.sin(i * 2.39996)] }
const KIND = { idea: 0, agreed: 1, open: 2, risk: 3 }

const LAND = `precision highp float; precision highp int;
uniform vec4 pl[${MOST}]; uniform float grow[${MOST}]; uniform int count; uniform vec4 rd[${ROADS}]; uniform int roads; uniform float time;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 x) { vec2 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .28 + noise(p * 4.3 + 3.) * .17; }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / max(dot(d, d), 1e-4), 0., 1.)); }
float height(vec2 p) {
	float land = 0., peak = 0., flatten = 0.; vec2 w = p + (vec2(noise(p * 2.3), noise(p * 2.3 + 40.)) - .5) * .22;
	for (int i = 0; i < count; i++) { float g = grow[i], d = length(w - pl[i].xy), s = pl[i].w, own = length(p - pl[i].xy); land += g * exp(-d * d * (9. - s * .7)); flatten = max(flatten, g * smoothstep(.24, .09, own));
		if (pl[i].z > 2.5) peak += g * ((.26 + .045 * s) * exp(-own * 7.) - .20 * smoothstep(.085, .0, own)); }
	for (int i = 0; i < roads; i++) land += .55 * exp(-pow(seg(w, rd[i].xy, rd[i].zw), 2.) * 46.);
	float h = -.16 + .28 * smoothstep(.12, .85, land), hills = smoothstep(.35, 1.1, land);
	return h + (fbm(p * 3.1 + 11.) - .42) * .17 * hills * (1. - flatten * .9) + (noise(p * 13.) - .5) * .016 * hills * (1. - flatten) + peak;
}`
const VIEW = `uniform mat4 cam; uniform vec3 eye;`
const HEAD = '#version 300 es\n'
const LIGHT = `const vec3 SUN = vec3(-.56, .42, -.71); const vec3 HAZE = vec3(.93, .60, .45);
vec3 air(vec3 c, float d) { return mix(c, HAZE, smoothstep(2.8, 8.5, d) * .85); }`
const LAND_V = HEAD + LAND + VIEW + `in vec2 p; out vec3 at, nn;
void main() { float e = .014, h = height(p); nn = vec3(height(p - vec2(e, 0.)) - height(p + vec2(e, 0.)), 2. * e, height(p - vec2(0., e)) - height(p + vec2(0., e))); at = vec3(p.x, h, p.y); gl_Position = cam * vec4(at, 1.); }`
const LAND_F = HEAD + LAND + VIEW + LIGHT + `in vec3 at, nn; out vec4 o; uniform float chosen;
void main() {
	if (at.y < -.10) discard;
	vec3 n = normalize(nn), v = normalize(eye - at); float k = fbm(at.xz * 9.), fine = noise(at.xz * 60.), up = n.y;
	vec3 c = mix(vec3(.80, .64, .40), vec3(.27, .40, .13), smoothstep(.018, .050, at.y + (k - .5) * .03)); c = mix(c, vec3(.13, .27, .10), smoothstep(.45, .7, k) * smoothstep(.05, .10, at.y)); c = mix(c, vec3(.40, .33, .29), smoothstep(.86, .70, up + (k - .5) * .12)); c *= .84 + .3 * fine;
	float way = 9.; for (int i = 0; i < roads; i++) way = min(way, seg(at.xz + (vec2(noise(at.xz * 5.), noise(at.xz * 5. + 9.)) - .5) * .07, rd[i].xy, rd[i].zw)); c = mix(c, vec3(.86, .70, .44) * (.85 + .25 * fine), smoothstep(.026, .016, way) * step(.0, at.y));
	float glow = 0., hot = 0.; for (int i = 0; i < count; i++) { float d = length(at.xz - pl[i].xy); if (pl[i].z > 2.5) { c = mix(c, vec3(.13, .10, .11), grow[i] * smoothstep(.36, .16, d + (k - .5) * .12)); float vein = smoothstep(.07, .0, abs(noise(vec2(atan(at.z - pl[i].y, at.x - pl[i].x) * 2.3, d * 5. - time * .10)) - .5)) * smoothstep(.30, .05, d); hot += grow[i] * (smoothstep(.055, .02, d) + vein * .9); } if (abs(float(i) - chosen) < .1) glow += smoothstep(.030, .0, abs(d - .25 - .02 * sin(time * 2.))) ; }
	float dif = max(0., dot(n, normalize(SUN))), sky = .5 + .5 * n.y, rim = pow(1. - max(0., dot(n, v)), 3.);
	c = c * (vec3(1.55, 1.10, .72) * dif + vec3(.42, .42, .60) * sky + vec3(.62, .50, .42) * max(0., dot(n, normalize(v + vec3(0., .5, 0.))))) + vec3(1., .55, .32) * rim * .16; c += vec3(1., .30, .05) * hot * (1.3 + .5 * sin(time * 1.7)) + vec3(1., .80, .35) * glow;
	c = mix(c, vec3(.96, .93, .86), smoothstep(.016, .0, abs(at.y - .004 - .004 * sin(time * 1.1 + at.x * 9.))) * .75);
	o = vec4(air(c, length(eye - at)), 1.);
}`
const SEA_V = HEAD + `precision highp float;` + VIEW + `in vec2 p; out vec3 at; void main() { at = vec3(p.x * 9., 0., p.y * 9.); gl_Position = cam * vec4(at, 1.); }`
const SEA_F = HEAD + LAND + VIEW + LIGHT + `in vec3 at; out vec4 o;
void main() {
	vec2 q = at.xz; float far = length(eye - at), soft = smoothstep(7., 2., far); vec2 e = vec2(.02, 0.); float t = time * .35;
	#define W(p) (fbm((p) * 5. + t) + .5 * fbm((p) * 11. - t * 1.6))
	vec3 n = normalize(vec3((W(q - e) - W(q + e)) * .55 * soft, .32, (W(q - e.yx) - W(q + e.yx)) * .55 * soft)), v = normalize(eye - at), r = reflect(-v, n); float bed = height(q), fres = .08 + .92 * pow(1. - max(0., dot(n, v)), 4.);
	vec3 sky = mix(vec3(.98, .62, .40), vec3(.30, .30, .62), smoothstep(.0, .75, r.y)), c = mix(vec3(.02, .13, .24), vec3(.10, .52, .54), smoothstep(-.17, -.01, bed)); c = mix(c, sky, fres * .8) + vec3(1., .80, .50) * pow(max(0., dot(r, normalize(SUN))), 90.) * 1.6;
	float shore = smoothstep(-.050, -.004, bed), foam = shore * smoothstep(.45, .75, fract(bed * 34. + time * .22) + (noise(q * 26.) - .5) * .6); c = mix(c, vec3(1., .96, .90), foam * .65);
	float edge = smoothstep(8.6, 5., length(q)); o = vec4(air(c, far) * edge, edge);
}`
const HOUSE_V = HEAD + LAND + VIEW + `in vec3 pos, nor; in vec4 col; uniform vec4 here; uniform float turn; out vec3 at, nn; out vec4 cc;
void main() { float c = cos(turn), s = sin(turn); mat2 r = mat2(c, s, -s, c); vec3 q = pos * here.z; q.xz = r * q.xz; at = vec3(here.x + q.x, height(here.xy) + q.y - .004, here.y + q.z); nn = nor; nn.xz = r * nn.xz; cc = col; gl_Position = cam * vec4(at, 1.); }`
const HOUSE_F = HEAD + `precision highp float; uniform float time;` + VIEW + LIGHT + `in vec3 at, nn; in vec4 cc; out vec4 o;
void main() { vec3 n = normalize(nn); float dif = max(0., dot(n, normalize(SUN))), rim = pow(1. - max(0., dot(n, normalize(eye - at))), 3.); vec3 c = cc.rgb * (vec3(1.6, 1.12, .74) * dif + vec3(.40, .42, .62) * (.55 + .45 * n.y) + vec3(.62, .52, .46) * max(0., dot(n, normalize(eye - at)))) + vec3(1., .6, .35) * rim * .22; c = mix(c, cc.rgb * (1.5 + .25 * sin(time * 3. + at.x * 40.)), cc.a); o = vec4(air(min(c, vec3(1.)), length(eye - at)), 1.); }`
const DUST_V = HEAD + LAND + VIEW + `in vec4 d; uniform float px; out vec4 cc;
void main() { int i = int(d.x); float kind = pl[i].z, k = fract(time * (.05 + .06 * d.z) + d.y), a = d.w * 6.2832, up = height(pl[i].xy); vec3 q; float size; vec2 c = pl[i].xy;
	if (kind > 2.5) { q = vec3(c.x + (.02 + k * .16) * cos(a) + k * .16, up + .10 + k * .55, c.y + (.02 + k * .12) * sin(a)); size = .05 + k * .16; cc = vec4(mix(vec3(1., .42, .12), vec3(.30, .24, .28), smoothstep(.0, .25, k)), .34 * smoothstep(1., .5, k) * smoothstep(0., .06, k)); }
	else if (kind > 1.5) { a += time * .12; q = vec3(c.x + (.10 + .14 * d.z) * cos(a), up + .05 + .05 * d.y + .02 * sin(time + d.y * 9.), c.y + (.10 + .14 * d.z) * sin(a)); size = .13; cc = vec4(.80, .86, 1., .085); }
	else { a += time * (.2 + d.z * .3); q = vec3(c.x + .19 * d.y * cos(a), up + .06 + k * .40, c.y + .19 * d.y * sin(a)); size = .011; cc = vec4(1., .84, .46, (kind > .5 ? .9 : .35) * sin(k * 3.14)); }
	cc.a *= grow[i]; gl_Position = cam * vec4(q, 1.); gl_PointSize = size * px / gl_Position.w; }`
const DUST_F = HEAD + `precision highp float; in vec4 cc; out vec4 o; void main() { float a = cc.a * smoothstep(1., 0., length(gl_PointCoord * 2. - 1.)); o = vec4(cc.rgb * a, a); }`

type V3 = [number, number, number]
/** Buildings out of a few turned and square shapes. Colour and glow are kept in the corners. */
class Mason {
	d: number[] = []
	tri(a: V3, b: V3, c: V3, na: V3, nb: V3, nc: V3, col: number[]) { for (const [p, m] of [[a, na], [b, nb], [c, nc]]) this.d.push(...p, ...m, col[0], col[1], col[2], col[3] ?? 0) }
	quad(a: V3, b: V3, c: V3, d: V3, m: V3, col: number[]) { this.tri(a, b, c, m, m, m, col); this.tri(a, c, d, m, m, m, col) }
	turned(x: number, z: number, y0: number, r0: number, y1: number, r1: number, col: number[], n = 10) {
		const s = (r0 - r1) / (y1 - y0 || 1e-3), l = Math.hypot(1, s)
		for (let i = 0; i < n; i++) { const p = (k: number, r: number, y: number): V3 => [x + r * Math.cos(k / n * 6.2832), y, z + r * Math.sin(k / n * 6.2832)], m = (k: number): V3 => [Math.cos(k / n * 6.2832) / l, s / l, Math.sin(k / n * 6.2832) / l]
			this.tri(p(i, r0, y0), p(i + 1, r1, y1), p(i + 1, r0, y0), m(i), m(i + 1), m(i + 1), col); this.tri(p(i, r0, y0), p(i, r1, y1), p(i + 1, r1, y1), m(i), m(i), m(i + 1), col); if (r1 > .001) this.tri([x, y1, z], p(i + 1, r1, y1), p(i, r1, y1), [0, 1, 0], [0, 1, 0], [0, 1, 0], col) }
	}
	box(x: number, z: number, y: number, w: number, d: number, h: number, col: number[]) {
		const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h
		this.quad([a, y, e], [b, y, e], [b, t, e], [a, t, e], [0, 0, 1], col); this.quad([b, y, c], [a, y, c], [a, t, c], [b, t, c], [0, 0, -1], col); this.quad([b, y, e], [b, y, c], [b, t, c], [b, t, e], [1, 0, 0], col); this.quad([a, y, c], [a, y, e], [a, t, e], [a, t, c], [-1, 0, 0], col); this.quad([a, t, e], [b, t, e], [b, t, c], [a, t, c], [0, 1, 0], col)
	}
	roof(x: number, z: number, y: number, w: number, d: number, h: number, col: number[]) {
		const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h, l = Math.hypot(h, d / 2), k: V3 = [0, d / 2 / l, h / l], j: V3 = [0, d / 2 / l, -h / l]
		this.quad([a, y, e], [b, y, e], [b, t, z], [a, t, z], k, col); this.quad([b, y, c], [a, y, c], [a, t, z], [b, t, z], j, col); this.tri([a, y, c], [a, y, e], [a, t, z], [-1, 0, 0], [-1, 0, 0], [-1, 0, 0], col); this.tri([b, y, e], [b, y, c], [b, t, z], [1, 0, 0], [1, 0, 0], [1, 0, 0], col)
	}
}
const STONE = [.80, .74, .66], ROOF = [.16, .27, .62], RED = [.72, .16, .12], WARM = [1, .74, .30, 1], GOLD = [1, .72, .22, .55], WOOD = [.36, .20, .10]
function castle() {
	const m = new Mason()
	m.turned(0, 0, 0, .062, .24, .056, STONE, 14); m.turned(0, 0, .235, .070, .262, .070, STONE, 14); m.turned(0, 0, .262, .068, .385, .001, ROOF, 14); m.turned(0, 0, .38, .004, .46, .003, WOOD, 5); m.quad([.003, .41, 0], [.075, .425, 0], [.075, .452, 0], [.003, .455, 0], [0, 0, 1], GOLD); m.quad([.075, .425, 0], [.003, .41, 0], [.003, .455, 0], [.075, .452, 0], [0, 0, -1], GOLD)
	const c = [[-.13, -.11], [.13, -.11], [.13, .11], [-.13, .11]]
	c.forEach(([x, z], i) => { m.turned(x, z, 0, .036, .145, .032, STONE); m.turned(x, z, .142, .041, .158, .041, STONE); m.turned(x, z, .158, .040, .232, .001, ROOF); m.box(x, z + .030, .095, .012, .012, .022, WARM); const [u, v] = c[(i + 1) % 4], w = Math.abs(u - x), d = Math.abs(v - z); m.box((x + u) / 2, (z + v) / 2, 0, w || .024, d || .024, .088, STONE); for (let k = 0; k < 6; k++) m.box(x + (u - x) * (k + .7) / 6.4, z + (v - z) * (k + .7) / 6.4, .088, w ? .018 : .026, d ? .018 : .026, .014, STONE) })
	m.box(0, .118, 0, .046, .022, .060, [.10, .06, .04]); m.box(0, .056, .15, .014, .014, .032, WARM); m.box(-.056, 0, .15, .014, .014, .032, WARM); m.box(.056, 0, .11, .014, .014, .032, WARM); m.box(0, -.056, .13, .014, .014, .032, WARM)
	return m.d
}
function village() {
	const m = new Mason()
	;[[-.10, .03, .075, .056, .05], [.02, .10, .065, .05, .045], [.11, -.02, .07, .055, .055], [-.02, -.10, .075, .052, .05], [.0, .0, .05, .05, .10]].forEach(([x, z, w, d, h], i) => { m.box(x, z, 0, w, d, h, [.90, .82, .68]); m.roof(x, z, h, w * 1.18, d * 1.24, i === 4 ? .085 : .042, i % 2 ? RED : [.62, .25, .13]); m.box(x + .012, z + d / 2, h * .35, .011, .004, .015, WARM); m.box(x - .014, z + d / 2, h * .35, .011, .004, .015, WARM) })
	;[[-.17, -.05], [-.14, -.10], [.16, .08], [.10, .13], [.18, -.09], [-.09, .13]].forEach(([x, z], i) => { m.turned(x, z, 0, .006, .02, .006, WOOD, 5); m.turned(x, z, .015, .028, .062, .010, [.10, .26, .11], 7); m.turned(x, z, .045, .021, .095 + i % 3 * .012, .001, [.13, .32, .13], 7) })
	return m.d
}
function camp() {
	const m = new Mason()
	;[[0, 0, .085, .13], [-.12, .06, .052, .075], [.12, .05, .052, .078], [.03, -.12, .048, .07]].forEach(([x, z, r, h], i) => { m.turned(x, z, 0, r, h * .42, r * .86, i % 2 ? [.86, .84, .92] : [.52, .46, .86], 9); m.turned(x, z, h * .42, r * .98, h, .002, i % 2 ? [.52, .46, .86] : [.90, .88, .96], 9); m.box(x, z + r * .86, 0, .018, .02, h * .32, WARM) })
	m.turned(0, 0, .125, .003, .20, .002, WOOD, 5); m.turned(.0, .115, 0, .020, .008, .016, STONE, 7); m.turned(.0, .115, .006, .013, .040, .001, [1, .52, .14, 1], 6)
	return m.d
}

const mul = (a: Float32Array, b: Float32Array) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o }
export interface Spot { x: number, y: number, k: number }

export class Land {
	yaw = .5; pitch = .5; far = 1; private away = 2.6; focus = -1; idle = true
	private places: Place[] = []; private grown = new Map<string, number>(); private size = new Map<string, number>(); private aim = [0, 0]; private raf = 0; private last = 0; private over = false; private seen = true; private begun = performance.now(); private quality = 1; private slow = 0
	private stopWatch: () => void
	private constructor(private cv: HTMLCanvasElement, private gl: WebGL2RenderingContext, private kit: NonNullable<ReturnType<typeof make>>, private show: (s: Map<string, Spot>) => void, lost: () => void) {
		const gone = (e: Event) => { e.preventDefault(); if (!this.over) { this.over = true; cancelAnimationFrame(this.raf); lost() } }; cv.addEventListener('webglcontextlost', gone)
		const seen = new IntersectionObserver(([e]) => { this.seen = e.isIntersecting; this.wake() }), size = new ResizeObserver(() => this.wake()); seen.observe(cv); size.observe(cv); document.addEventListener('visibilitychange', this.wake)
		this.stopWatch = () => { cv.removeEventListener('webglcontextlost', gone); seen.disconnect(); size.disconnect(); document.removeEventListener('visibilitychange', this.wake) }
	}
	static on(cv: HTMLCanvasElement, show: (s: Map<string, Spot>) => void, lost: () => void) {
		const gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, depth: true, powerPreference: 'low-power', failIfMajorPerformanceCaveat: true })
		const kit = gl && make(gl); return gl && kit ? new Land(cv, gl, kit, show, lost) : null
	}
	set(p: Place[]) { this.places = p.slice(0, MOST); this.wake() }
	wake = () => { if (!this.raf && !this.over && this.seen && !document.hidden) this.raf = requestAnimationFrame(this.frame) }
	stop() { this.over = true; cancelAnimationFrame(this.raf); this.stopWatch(); this.gl.getExtension('WEBGL_lose_context')?.loseContext() }
	private frame = (t: number) => {
		this.raf = 0; const calm = still(); if (!calm) this.wake()
		if (t - this.last < 22 && !calm) return
		const gap = t - this.last, dt = Math.min(.06, gap / 1000); this.last = t
		if (gap > 60 && gap < 400) { if (++this.slow > 20 && this.quality > .5) { this.quality *= .8; this.slow = 0 } } else this.slow = Math.max(0, this.slow - .5)
		const { gl, cv, kit: k } = this, w = cv.clientWidth, h = cv.clientHeight, s = Math.min(1.5, devicePixelRatio || 1) * this.quality; if (!w || !h) return
		const W = Math.round(w * s), H = Math.round(h * s); if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H }
		gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST)
		if (this.idle && !calm) this.yaw += dt * .045
		const to = this.focus >= 0 && this.places[this.focus] ? spotOf(this.places[this.focus].spot) : [0, 0], e = calm ? 1 : Math.min(1, dt * 3.2); this.aim = this.aim.map((v, i) => v + (to[i] * .7 - v) * e)
		// the camera
		const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), far = (this.away += ((2.35 + Math.min(1.5, Math.sqrt(this.places.reduce((m, p) => Math.max(m, p.spot + 1), 1) / MOST) * 1.7)) - this.away) * e) * this.far * Math.max(1, 1.25 / Math.max(.45, w / h)), eye = [this.aim[0] + far * cp * sy, .05 + far * sp, this.aim[1] + far * cp * cy]
		const z = [cp * sy, sp, cp * cy], x = [cy, 0, -sy], y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], f = 1 / Math.tan(.36), n = .1, r = 24, d = (a: number[]) => -(a[0] * eye[0] + a[1] * eye[1] + a[2] * eye[2])
		const cam = mul(new Float32Array([f / (w / h), 0, 0, 0, 0, f, 0, 0, 0, 0, (r + n) / (n - r), -1, 0, 0, 2 * r * n / (n - r), 0]), new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, d(x), d(y), d(z), 1]))
		// places come up out of the sea
		const pl = new Float32Array(MOST * 4), gr = new Float32Array(MOST), rd: number[] = [], at = new Map(this.places.map((p) => [p.id, spotOf(p.spot)]))
		this.places.forEach((p, i) => { const [a, b] = at.get(p.id)!, g = calm ? 1 : Math.min(1, (this.grown.get(p.id) ?? 0) + dt * .55), was = this.size.get(p.id) ?? p.size, big = calm ? p.size : was + (p.size - was) * Math.min(1, dt * 1.5); this.grown.set(p.id, g); this.size.set(p.id, big); pl.set([a, b, KIND[p.kind], big], i * 4); gr[i] = g * g * (3 - 2 * g) })
		const drawn = new Set<string>(); for (const [i, p] of this.places.entries()) for (const q of p.roads) { const j = this.places.findIndex((x) => x.id === q), key = [i, j].sort().join(); if (j < 0 || drawn.has(key) || rd.length >= ROADS * 4) continue; drawn.add(key); const A = at.get(p.id)!, B = at.get(q)!, g = Math.min(gr[i], gr[j]); rd.push(A[0], A[1], A[0] + (B[0] - A[0]) * g, A[1] + (B[1] - A[1]) * g) }
		const time = ((t - this.begun) / 1000) % 3600
		const use = (p: Prog) => { gl.useProgram(p.id); gl.uniformMatrix4fv(p.u('cam'), false, cam); gl.uniform3fv(p.u('eye'), eye); gl.uniform1f(p.u('time'), time); gl.uniform4fv(p.u('pl'), pl); gl.uniform1fv(p.u('grow'), gr); gl.uniform1i(p.u('count'), this.places.length); if (rd.length) gl.uniform4fv(p.u('rd'), rd); gl.uniform1i(p.u('roads'), rd.length / 4); gl.bindVertexArray(p.vao) }
		gl.disable(gl.BLEND); use(k.land); gl.uniform1f(k.land.u('chosen'), this.focus); gl.drawElements(gl.TRIANGLES, k.land.n, gl.UNSIGNED_INT, 0)
		this.places.forEach((p, i) => { const b = k.house[p.kind]; if (!b || gr[i] < .05) return; use(b); gl.uniform4f(b.u('here'), pl[i * 4], pl[i * 4 + 1], gr[i] * (.78 + .10 * pl[i * 4 + 3]), 0); gl.uniform1f(b.u('turn'), p.spot * 1.7); gl.drawArrays(gl.TRIANGLES, 0, b.n) })
		gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); use(k.sea); gl.drawArrays(gl.TRIANGLES, 0, 6)
		gl.depthMask(false); use(k.dust); gl.uniform1f(k.dust.u('px'), H * f / 2); gl.drawArrays(gl.POINTS, 0, 24 * this.places.length); gl.depthMask(true); gl.bindVertexArray(null)
		const out = new Map<string, Spot>()
		this.places.forEach((p, i) => { const q = [pl[i * 4], (p.kind === 'risk' ? .42 : p.kind === 'agreed' ? .52 : .32) * (.6 + .4 * gr[i]), pl[i * 4 + 1], 1], c = [0, 1, 3].map((r) => q.reduce((a, v, j) => a + cam[j * 4 + r] * v, 0)); out.set(p.id, { x: (c[0] / c[2] * .5 + .5) * w, y: (.5 - c[1] / c[2] * .5) * h, k: gr[i] * Math.max(.62, Math.min(1.1, 4.2 / c[2])) }) })
		this.show(out)
	}
}

type Prog = { id: WebGLProgram, u: (k: string) => WebGLUniformLocation | null, vao: WebGLVertexArrayObject, n: number }
function make(gl: WebGL2RenderingContext) {
	const prog = (v: string, f: string, data: Float32Array, parts: [string, number][], index?: Uint32Array): Prog | null => {
		const id = gl.createProgram()!
		for (const [k, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]] as [number, string][]) { const s = gl.createShader(k)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn('Round Table realm', gl.getShaderInfoLog(s)); gl.attachShader(id, s) }
		gl.linkProgram(id); if (!gl.getProgramParameter(id, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.warn('Round Table realm', gl.getProgramInfoLog(id)); return null }
		const vao = gl.createVertexArray()!, all = parts.reduce((a, p) => a + p[1], 0); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
		let off = 0; for (const [name, n] of parts) { const l = gl.getAttribLocation(id, name); if (l >= 0) { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, all * 4, off * 4) } off += n }
		if (index) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, index, gl.STATIC_DRAW) } gl.bindVertexArray(null)
		const known = new Map<string, WebGLUniformLocation | null>(); return { id, vao, n: index ? index.length : data.length / all, u: (k) => { if (!known.has(k)) known.set(k, gl.getUniformLocation(id, k)); return known.get(k)! } }
	}
	const N = 190, grid = new Float32Array((N + 1) ** 2 * 2), idx = new Uint32Array(N * N * 6); let a = 0
	for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { grid[a++] = (i / N - .5) * 4.6; grid[a++] = (j / N - .5) * 4.6 }
	a = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const p = j * (N + 1) + i; idx.set([p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2], a); a += 6 }
	const dust = new Float32Array(MOST * 24 * 4).map((_, i) => i % 4 ? Math.random() : Math.floor(i / 96)), parts: [string, number][] = [['pos', 3], ['nor', 3], ['col', 4]], house = (d: number[]) => prog(HOUSE_V, HOUSE_F, new Float32Array(d), parts)
	const land = prog(LAND_V, LAND_F, grid, [['p', 2]], idx), sea = prog(SEA_V, SEA_F, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), [['p', 2]]), d = prog(DUST_V, DUST_F, dust, [['d', 4]]), agreed = house(castle()), idea = house(village()), open = house(camp())
	return land && sea && d && agreed && idea && open ? { land, sea, dust: d, house: { agreed, idea, open, risk: null } as Record<Place['kind'], Prog | null> } : null
}
