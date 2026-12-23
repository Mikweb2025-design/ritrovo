import { useEffect, useRef, useState } from 'preact/hooks'
import { surface } from './gl'

/**
 * The room around the call. It is night when a meeting begins and dawn when it ends, so the time left is felt without a clock.
 * Every picture throws its own colours on the wall behind it, stronger while that person speaks.
 */
const LAMPS = 12, CELL = 32
const AIR = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time, phase, late, ring; uniform int count; uniform vec4 box[${LAMPS}]; uniform vec2 lamp[${LAMPS}]; uniform vec4 table; uniform sampler2D faces;
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p) { return noise(p) * .55 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 19.) * .15; }
vec3 face(int i, vec2 uv) { uv = clamp(uv, .06, .94); return texture(faces, vec2((float(i) + uv.x) / ${LAMPS}., uv.y)).rgb; }
// the same picture out of focus: what a lit wall sees of it
vec3 haze(int i, vec2 uv) { uv = .5 + clamp(uv - .5, -.5, .5) * .56; vec3 s = vec3(0.); for (int k = 0; k < 8; k++) { float a = float(k) * .7854; s += face(i, uv + vec2(cos(a), sin(a)) * (k % 2 == 0 ? .22 : .11)); } return s / 8.; }
vec3 sky(vec2 uv) {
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
void main() {
	vec2 p = vec2(gl_FragCoord.x, res.y * res.z - gl_FragCoord.y) / res.z, uv = p / res.xy;
	vec3 c = sky(uv);
	for (int i = 0; i < count; i++) {
		vec4 b = box[i]; vec2 q = p - b.xy, h = b.zw;
		float round_ = lamp[i].y, v = lamp[i].x;
		float d = round_ > .5 ? length(q) - h.x : length(max(abs(q) - h + 20., 0.)) - 20.;
		if (d < -14.) continue;
		float reach = 46. + 150. * v;
		vec3 f = haze(i, (round_ > .5 ? normalize(q + .001) * .8 : q / (h + max(d, 0.) * .8)) * .5 + .5);
		f = mix(vec3(dot(f, vec3(.3, .59, .11))), f, 1.5);
		c += max(f, 0.) * exp(-max(d, 0.) / reach) * (.33 + .5 * v);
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

export function Air({ mood, lamps, table }: { mood: Mood, lamps?: () => HTMLElement[], table?: () => HTMLElement | null }) {
	const c = useRef<HTMLCanvasElement>(null), now = useRef(mood), get = useRef({ lamps, table }), [ok, setOk] = useState(true)
	now.current = mood; get.current = { lamps, table }
	useEffect(() => {
		const cv = c.current!, small = document.createElement('canvas'); small.width = LAMPS * CELL; small.height = CELL
		const pen = small.getContext('2d', { willReadFrequently: false })!
		const box = new Float32Array(LAMPS * 4), lamp = new Float32Array(LAMPS * 2), soft = new Float32Array(LAMPS)
		const m = { ...now.current }
		let tex: WebGLTexture | null = null, drawn = 0
		const s = surface(cv, AIR, ({ gl, u, dt, time }) => {
			if (!tex) {
				tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex)
				for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
				gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, small)
			}
			const k = 1 - Math.exp(-1.6 * dt), to = now.current
			m.phase += (to.phase - m.phase) * k; m.late += (to.late - m.late) * k; m.ring = to.ring < 0 ? -1 : m.ring < 0 ? to.ring : m.ring + (to.ring - m.ring) * k
			const els = (get.current.lamps?.() ?? []).slice(0, LAMPS), o = cv.getBoundingClientRect(), fresh = time - drawn > 0.1
			els.forEach((el, i) => {
				const r = el.getBoundingClientRect(), v = parseFloat(el.style.getPropertyValue('--v')) || 0
				soft[i] += (v - soft[i]) * (v > soft[i] ? 0.5 : 0.1)
				box.set([r.left - o.left + r.width / 2, r.top - o.top + r.height / 2, r.width / 2, r.height / 2], i * 4)
				lamp.set([soft[i], Math.abs(r.width - r.height) < 2 && r.width < 400 ? 1 : 0], i * 2)
				if (!fresh) return
				const vid = el.querySelector('video'), pic = vid && !vid.hidden && vid.readyState > 1 ? vid : el.querySelector('img')
				pen.fillStyle = '#4a4fa6'; pen.fillRect(i * CELL, 0, CELL, CELL)
				if (pic) { const W = (pic as HTMLVideoElement).videoWidth || (pic as HTMLImageElement).naturalWidth || 1, H = (pic as HTMLVideoElement).videoHeight || (pic as HTMLImageElement).naturalHeight || 1, q = Math.min(W, H); try { pen.drawImage(pic, (W - q) / 2, (H - q) / 2, q, q, i * CELL, 0, CELL, CELL) } catch { /* not ready yet */ } }
			})
			if (fresh && els.length) { drawn = time; gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, small) }
			gl.uniform1i(u('count'), els.length); gl.uniform4fv(u('box'), box); gl.uniform2fv(u('lamp'), lamp)
			gl.uniform1f(u('phase'), m.phase); gl.uniform1f(u('late'), m.late); gl.uniform1f(u('ring'), m.ring)
			const b = get.current.table?.()?.getBoundingClientRect()
			gl.uniform4f(u('table'), b ? b.left - o.left + b.width / 2 : 0, b ? b.top - o.top + b.height / 2 : 0, b ? b.width / 2 : 0, b ? b.height / 2 : 0)
		}, { scale: table || lamps ? 0.75 : 0.5, fps: 30 })
		setOk(!!s)
		return () => s?.stop()
	}, [])
	return <canvas ref={c} class={'rtv-air' + (ok ? '' : ' none')} aria-hidden="true" />
}
