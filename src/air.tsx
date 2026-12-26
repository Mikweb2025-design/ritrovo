import { useEffect, useRef, useState } from 'preact/hooks'
import { surface } from './gl'

/**
 * The room around the call. It is night when a meeting begins and dawn when it ends, so the time left is felt without a clock.
 * Every picture throws its own colours on the wall behind it, stronger while that person speaks.
 */
const LAMPS = 12, CELL = 32
/** The places themselves, also used behind people. Needs: res, time, phase, late, world, loud. */
export const SKIES = `float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 19.) * .15; }
float stars(vec2 q, float size) { vec2 g = q * size, i = floor(g), f = fract(g) - .5; float h = hash(i); vec2 c = (vec2(hash(i + 3.1), hash(i + 7.7)) - .5) * .7; return step(.72, h) * smoothstep(.09 * h, 0., length(f - c)) * (.45 + .55 * sin(time * (.6 + h * 2.) + h * 40.)); }
// curtains of light that burn brighter while people talk
vec3 curtains(vec2 q, float y) {
	vec3 c = vec3(0.);
	for (int i = 0; i < 3; i++) {
		float k = float(i), base = .44 + .10 * k + .10 * sin(q.x * (1.5 + k * .4) + time * .09 + k * 2.1) + .09 * noise(vec2(q.x * 2.4 - time * .06, k * 9.));
		float d = base - y, body = smoothstep(-.012, .03, d) * exp(-max(d, 0.) * (6.2 - 2.4 * loud));
		float ray = .28 + .72 * noise(vec2(q.x * 19. + noise(vec2(q.x * 3., time * .12)) * 5., time * .25 + k * 5.));
		c += mix(vec3(.08, .92, .56), vec3(.52, .22, .95), clamp(d * 3.1 - .05, 0., 1.)) * body * ray * (.42 + .5 * loud);
	}
	return c;
}
vec3 aurora(vec2 uv, vec2 q) {
	float shore = .83, m = shore - .17 * pow(noise(vec2(q.x * 1.5 + 4., 2.)), 1.4) - .035 * noise(vec2(q.x * 7., 5.));
	if (uv.y > shore) {
		float deep = (uv.y - shore) / (1. - shore), wob = (noise(vec2(q.x * 7., uv.y * 95. - time * .9)) - .5) * .05 * (1. + deep);
		vec3 r = curtains(q + vec2(wob, 0.), shore - deep * .62) * (.62 - .3 * deep);
		return mix(vec3(.010, .030, .052), vec3(.016, .05, .08), deep) + r + vec3(.05, .12, .13) * exp(-deep * 26.);
	}
	vec3 c = mix(vec3(.008, .014, .050), vec3(.026, .085, .13), pow(uv.y, 1.5)) + vec3(.85, .92, 1.) * (stars(q, 34.) + .6 * stars(q + 9., 61.)) * (1. - uv.y) + curtains(q, uv.y);
	return mix(c, vec3(.006, .014, .026) + vec3(.01, .03, .035) * smoothstep(m, shore, uv.y), smoothstep(-.002, .003, uv.y - m));
}
vec3 sea(vec2 uv, vec2 q) {
	vec3 c = mix(vec3(.02, .33, .42), vec3(.004, .045, .12), pow(uv.y, .62));
	float a = atan(q.x - .55, uv.y + .42), r = noise(vec2(a * 10., time * .16)) * noise(vec2(a * 23. + 5., time * .23));
	c += vec3(.35, .85, .80) * r * r * 2.6 * exp(-uv.y * 1.9) * (.8 + 1.2 * loud);
	vec2 k = vec2(q.x * 3.2, uv.y * 9.); k += vec2(noise(k + time * .22), noise(k.yx - time * .19)) * 1.5;
	c += vec3(.18, .62, .60) * pow(1. - abs(2. * noise(k * 1.3) - 1.), 7.) * smoothstep(.55, 1., uv.y) * .42;
	for (int i = 0; i < 3; i++) { float s = 7. + float(i) * 6.; vec2 g = vec2(q.x + sin(time * .13 + float(i)) * .06, uv.y + time * .012 * float(i + 1)) * s, id = floor(g), f = fract(g) - .5; float h = hash(id + float(i) * 17.); vec2 o2 = (vec2(hash(id + 2.), hash(id + 5.)) - .5) * .6; c += mix(vec3(.25, .95, .85), vec3(.45, .55, 1.), h) * step(.62, h) * exp(-dot(f - o2, f - o2) * (90. - 40. * loud)) * (.25 + .75 * pow(.5 + .5 * sin(time * (.5 + h) + h * 30.), 3.)) * (.30 + .9 * loud); }
	return c;
}
vec3 cosmos(vec2 uv, vec2 q) {
	float s = sin(time * .006), co = cos(time * .006); vec2 p = mat2(co, -s, s, co) * (q - vec2(.9, .5));
	vec2 w = vec2(fbm(p * 1.7 + time * .012), fbm(p * 1.7 + 31. - time * .010));
	float n = fbm(p * 2.1 + w * 2.3), n2 = fbm(p * 3.4 - w * 1.8 + 12.), band = exp(-pow(p.y + p.x * .35 + (w.x - .5) * .5, 2.) * 5.);
	vec3 c = vec3(.012, .010, .040) + mix(vec3(.10, .16, .55), vec3(.85, .20, .50), smoothstep(.32, .68, n)) * band * n * (1.05 + .9 * loud);
	c += vec3(1., .62, .30) * pow(band * n2, 2.6) * 2.1 * (.7 + loud); c *= 1. - .62 * smoothstep(.52, .78, fbm(p * 4.6 + 50.)) * band;
	return c + vec3(.9, .94, 1.) * (stars(p + 3., 26.) * 1.2 + stars(p * 1.1 + 8., 48.) * .8 + stars(p * 1.2, 84.) * .5);
}
vec3 city(vec2 q) {
	vec3 c = mix(vec3(.018, .025, .065), vec3(.075, .055, .11), smoothstep(0., 1., q.y));
	for (int k = 0; k < 3; k++) { float z = 3.4 + float(k) * 2.3; vec2 g = q * z + float(k) * 13.7, i = floor(g), f = fract(g) - .5; float h = hash(i + 1.7), r = .20 + .20 * hash(i + 4.); float d = length(f - (vec2(hash(i), hash(i + 9.)) - .5) * .5);
		vec3 ink = h < .3 ? vec3(1., .62, .22) : h < .55 ? vec3(1., .28, .24) : h < .75 ? vec3(.30, .62, 1.) : vec3(1., .88, .66);
		c += ink * step(.35, hash(i + 21.)) * smoothstep(r, r - .07, d) * (.62 + .38 * smoothstep(r * .5, r, d)) * smoothstep(.12, .75, q.y) * (.24 + .30 * loud) * (.75 + .25 * sin(time * .5 + h * 40.)); }
	return c;
}
// drops run down the window and carry the lights of the city, upside down
vec3 rain(vec2 uv, vec2 q) {
	vec2 bend = vec2(0.); float wet = 0.;
	for (int k = 0; k < 2; k++) {
		float z = 9. + float(k) * 7.; vec2 g = vec2(q.x * z, q.y * z * .30); float col = floor(g.x), h = hash(vec2(col, float(k) * 7.)); g.y -= time * (.10 + .16 * h) + h * 9.;
		vec2 i = vec2(col, floor(g.y)), f = vec2(fract(g.x) - .5, fract(g.y)); float h2 = hash(i + 3.), x = (h2 - .5) * .55 + sin(q.y * 22. + h2 * 9.) * .05;
		vec2 d = vec2(f.x - x, (f.y - .82) * 3.1); float drop = smoothstep(.17, .10, length(d)) * step(.42, h2);
		float trail = smoothstep(.075, .0, abs(f.x - x)) * smoothstep(.0, .8, f.y) * step(f.y, .82) * step(.42, h2);
		bend += -d * drop * 1.5 + vec2((f.x - x) * trail * .8, 0.); wet += drop + trail * .3;
	}
	vec2 g = q * 34., i = floor(g), f = fract(g) - .5; float h = hash(i); vec2 e = f - (vec2(hash(i + 1.), hash(i + 2.)) - .5) * .5; float bead = smoothstep(.20 * h, .10 * h, length(e)) * step(.55, h) * (.5 + .5 * sin(h * 50. + time * .15));
	bend -= e * bead * 1.6; wet += bead * .7;
	return city(q + bend) * (1. + .45 * clamp(wet, 0., 1.)) + vec3(.55, .65, .8) * clamp(wet, 0., 1.) * .028;
}
vec3 dusk(vec2 uv) {
	vec2 q = vec2(uv.x * res.x / res.y, uv.y);
	float flow = fbm(q * 1.5 + vec2(time * .018, -time * .011) + fbm(q * 2.2 - time * .015) * 1.3);
	float low = pow(uv.y, mix(3.4, 1.7, phase)), arc = 1. - .42 * pow(abs(uv.x - .5) * 2., 2.);
	vec3 top = mix(vec3(.050,.056,.135), vec3(.085,.095,.24), phase);
	vec3 mid = mix(vec3(.17,.18,.46), vec3(.44,.21,.44), phase);
	vec3 sun = mix(vec3(.23,.27,.66), mix(vec3(.93,.52,.33), vec3(.86,.22,.19), late), max(phase, late));
	vec3 c = mix(top, mid, clamp(low * arc * 1.25 + (flow - .5) * .42 * uv.y, 0., 1.));
	c = mix(c, sun, clamp(pow(uv.y, mix(9., 4.2, max(phase, late))) * arc * (.62 + flow * .5), 0., .78));
	c += vec3(.10,.17,.33) * smoothstep(.52, .86, flow) * (1. - phase * .6) * .55;
	return c;
}
vec3 sky(vec2 uv) {
	if (world == 0) return dusk(uv);
	vec2 q = vec2(uv.x * res.x / res.y, uv.y);
	vec3 c = world == 1 ? aurora(uv, q) : world == 2 ? sea(uv, q) : world == 3 ? cosmos(uv, q) : rain(uv, q);
	return c + vec3(.62, .14, .07) * late * pow(uv.y, 3.) * .6;
}
`
const AIR = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time, phase, late, ring; uniform int count; uniform vec4 box[${LAMPS}]; uniform vec2 lamp[${LAMPS}]; uniform vec4 table; uniform sampler2D faces; uniform int world; uniform float loud;
out vec4 o;
${SKIES}vec3 face(int i, vec2 uv) { uv = clamp(uv, .06, .94); return texture(faces, vec2((float(i) + uv.x) / ${LAMPS}., uv.y)).rgb; }
// the same picture out of focus: what a lit wall sees of it
vec3 haze(int i, vec2 uv) { uv = .5 + clamp(uv - .5, -.5, .5) * .56; vec3 s = vec3(0.); for (int k = 0; k < 8; k++) { float a = float(k) * .7854; s += face(i, uv + vec2(cos(a), sin(a)) * (k % 2 == 0 ? .22 : .11)); } return s / 8.; }
void main() {
	vec2 p = vec2(gl_FragCoord.x, res.y * res.z - gl_FragCoord.y) / res.z, uv = p / res.xy;
	vec3 c = sky(uv);
	for (int i = 0; i < count; i++) {
		vec4 b = box[i]; vec2 q = p - b.xy, h = b.zw;
		float round_ = lamp[i].y, v = lamp[i].x;
		float d = round_ > .5 ? length(q) - h.x : length(max(abs(q) - h + 20., 0.)) - 20.;
		if (d < -14.) continue;
		float reach = 46. + 150. * v;
		if (d > reach * 6.) continue; // too far away to see its light
		vec3 f = haze(i, (round_ > .5 ? normalize(q + .001) * .8 : q / (h + max(d, 0.) * .8)) * .5 + .5);
		f = mix(vec3(dot(f, vec3(.3, .59, .11))), f, 1.5);
		c += max(f, 0.) * exp(-max(d, 0.) / reach) * (.33 + .5 * v) * (world == 0 ? 1. : .42);
		// the voice itself, as ripples running outwards
		float wave = sin(d * .085 - time * 5.5) * .5 + .5;
		c += vec3(1., .78, .40) * v * wave * wave * exp(-max(d, 0.) / 60.) * .28 * smoothstep(0., 8., d);
	}
	if (table.z > 0.) {
		vec2 q = (p - table.xy) / table.zw; float l = length(q);
		float sh = length((p - table.xy - vec2(0., table.w * .22)) / (table.zw * 1.12));
		c *= 1. - .62 * smoothstep(1.12, .72, sh);
		float px = 1.5 / table.w;
		// thickness of the edge
		float under = length((p - table.xy - vec2(0., 13.)) / table.zw);
		c = mix(c, vec3(.075,.05,.09), smoothstep(px, -px, under - 1.));
		float on = smoothstep(px, -px, l - 1.);
		if (on > 0.) {
			vec2 g = vec2(q.x * 2.2, q.y * 1.1);
			float grain = noise(vec2(g.x * 2.2 + noise(g * 1.4) * 2.4, g.y * 34.)) * .5 + noise(vec2(g.x * 6., g.y * 90.)) * .22;
			vec3 wood = mix(vec3(.115,.050,.050), vec3(.36,.165,.095), grain);
			float pool = exp(-dot(q * vec2(1.15, 1.3), q * vec2(1.15, 1.3)) * 2.3);
			vec3 t = wood * (.34 + 1.9 * pool) + vec3(1., .70, .32) * pool * pool * .26;
			for (int i = 0; i < count; i++) {
				// every face again in the polish, upside down and running with the grain
				vec4 b = box[i]; float back = b.y < table.y ? 1. : -1.;
				float foot = b.y + back * b.w; vec2 r = vec2(p.x - b.x + (noise(vec2(p.y * .16, float(i))) - .5) * 9., (p.y - foot) * back);
				vec2 m = vec2(r.x / b.z * .5 + .5, back > 0. ? 1. - r.y / (b.w * 1.9) : 1. - (r.y / (b.w * 1.9)));
				float ry = r.y / b.w, inside = smoothstep(1., .35, length(vec2(r.x / b.z, max(0., ry - .9)))) * smoothstep(-.02, .5, ry) * smoothstep(1.8, .3, ry) * (back > 0. ? 1. : .4);
				t += face(i, m) * inside * (.34 + .5 * lamp[i].x);
				vec2 e = q - normalize((b.xy - table.xy) / table.zw + .0001) * .86;
				t += vec3(1., .76, .38) * exp(-dot(e, e) * 13.) * lamp[i].x * .55;
			}
			t += vec3(1., .9, .75) * smoothstep(.022, 0., abs(l - .985)) * .22;
			c = mix(c, t, on);
		}
		// what is left of this point, as light along the edge
		if (ring >= 0.) {
			float turn = fract(atan(q.x, -q.y) / 6.28318), lit = smoothstep(.004, -.004, turn - ring), w = abs(l - .93) * table.w;
			vec3 k = mix(vec3(1., .80, .42), vec3(1., .36, .28), late);
			c += k * (smoothstep(2.4, .8, w) * (lit * .72 + .10) + exp(-w / 9.) * lit * .20) * step(l, 1.02);
		}
	}
	c = c / (1. + .22 * max(c - .55, 0.) * 4.); // bright, never burnt
	c += (hash(p + fract(time)) - .5) * .012;
	o = vec4(c, 1.);
}`

export interface Mood { phase: number, late: number, ring: number }

export const WORLDS = ['dusk', 'aurora', 'sea', 'cosmos', 'rain'] as const
export type World = typeof WORLDS[number]
export const loadWorld = (): World => { try { const w = localStorage.getItem('roundtable.world') as World; return WORLDS.includes(w) ? w : 'dusk' } catch { return 'dusk' } }
export const saveWorld = (w: World) => { try { localStorage.setItem('roundtable.world', w) } catch { /* private window */ } }

export function Air({ mood, lamps, table, world = 'dusk' }: { world?: World, mood: Mood, lamps?: () => HTMLElement[], table?: () => HTMLElement | null }) {
	const c = useRef<HTMLCanvasElement>(null), now = useRef(mood), get = useRef({ lamps, table, world }), [ok, setOk] = useState(true)
	now.current = mood; get.current = { lamps, table, world }
	useEffect(() => {
		const cv = c.current!, small = document.createElement('canvas'); small.width = LAMPS * CELL; small.height = CELL
		const pen = small.getContext('2d', { willReadFrequently: false })!
		const box = new Float32Array(LAMPS * 4), lamp = new Float32Array(LAMPS * 2), soft = new Float32Array(LAMPS)
		const m = { ...now.current }
		let loud = 0, talk = 0, moving = 0
		const rects: DOMRect[] = []; let whole = cv.getBoundingClientRect(), hung: HTMLElement[] = [], board: DOMRect | undefined
		let tex: WebGLTexture | null = null, drawn = 0, tinted = -1, many = -1
		const s = surface(cv, AIR, ({ gl, u, dt, time }) => {
			if (!tex) {
				tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex)
				for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, small)
			}
			const k = 1 - Math.exp(-1.6 * dt), to = now.current
			m.phase += (to.phase - m.phase) * k; m.late += (to.late - m.late) * k; m.ring = to.ring < 0 ? -1 : m.ring < 0 ? to.ring : m.ring + (to.ring - m.ring) * k
			const fresh = time - drawn > 0.1
			// Where the pictures hang is asked for ten times a second, and with every step only while they move.
			const ask = fresh || time < moving
			if (ask) { hung = (get.current.lamps?.() ?? []).slice(0, LAMPS); whole = cv.getBoundingClientRect(); board = get.current.table?.()?.getBoundingClientRect() }
			const els = hung, o = whole
			// The colour of a picture changes slowly; three times a second is plenty.
			const tint = fresh && (time - tinted > 0.3 || many !== els.length)
			els.forEach((el, i) => {
				const was = rects[i], r = ask || !was ? el.getBoundingClientRect() : was, v = parseFloat(el.style.getPropertyValue('--v')) || 0
				if (was && Math.abs(was.left - r.left) + Math.abs(was.top - r.top) + Math.abs(was.width - r.width) > 1) moving = time + 0.4
				rects[i] = r
				soft[i] += (v - soft[i]) * (v > soft[i] ? 0.5 : 0.1)
				box.set([r.left - o.left + r.width / 2, r.top - o.top + r.height / 2, r.width / 2, r.height / 2], i * 4)
				lamp.set([soft[i], Math.abs(r.width - r.height) < 2 && r.width < 400 ? 1 : 0], i * 2)
				if (!tint) return
				const vid = el.querySelector('video'), pic = vid && !vid.hidden && vid.readyState > 1 ? vid : el.querySelector('img')
				pen.fillStyle = '#4a4fa6'; pen.fillRect(i * CELL, 0, CELL, CELL)
				if (pic) { const W = (pic as HTMLVideoElement).videoWidth || (pic as HTMLImageElement).naturalWidth || 1, H = (pic as HTMLVideoElement).videoHeight || (pic as HTMLImageElement).naturalHeight || 1, q = Math.min(W, H); try { pen.drawImage(pic, (W - q) / 2, (H - q) / 2, q, q, i * CELL, 0, CELL, CELL) } catch { /* not ready yet */ } }
			})
			if (fresh) drawn = time
			if (tint && els.length) { tinted = time; many = els.length; gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, small) }
			let top = 0; for (let i = 0; i < els.length; i++) top = Math.max(top, soft[i]); loud += (Math.min(1, top * 1.6) - loud) * (1 - Math.exp(-3 * dt)); if (top > 0.04) talk = performance.now()
			gl.uniform1i(u('world'), WORLDS.indexOf(get.current.world)); gl.uniform1f(u('loud'), loud); gl.uniform1i(u('count'), els.length); gl.uniform4fv(u('box'), box); gl.uniform2fv(u('lamp'), lamp)
			gl.uniform1f(u('phase'), m.phase); gl.uniform1f(u('late'), m.late); gl.uniform1f(u('ring'), m.ring)
			const b = board
			gl.uniform4f(u('table'), b ? b.left - o.left + b.width / 2 : 0, b ? b.top - o.top + b.height / 2 : 0, b ? b.width / 2 : 0, b ? b.height / 2 : 0)
		}, { lost: () => setOk(false), scale: () => ({ dusk: table || lamps ? 0.6 : 0.5, aurora: 0.5, sea: 0.55, cosmos: 0.45, rain: 0.7 })[get.current.world], fps: () => (performance.now() - talk < 1500 || get.current.world === 'rain' ? 30 : 15) }) // while nobody speaks, the walls move slowly anyway
		setOk(!!s)
		return () => s?.stop()
	}, [])
	return <canvas ref={c} class={'rtv-air' + (ok ? '' : ' none')} aria-hidden="true" />
}
