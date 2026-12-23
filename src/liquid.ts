/**
 * Drops as one body of liquid: a smooth union of balls, lit like glass with light falling through.
 * b = x, y, radius, mood (-1 wants to talk, 0 undecided, 1 agreed); c = how strongly it glows.
 */
export const MAX = 72
export const LIQUID = `#version 300 es
precision highp float;
uniform vec3 res; uniform float time; uniform int count; uniform vec4 b[${MAX}]; uniform vec2 eye;
out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main() {
	vec2 p = vec2(gl_FragCoord.x, res.y * res.z - gl_FragCoord.y) / res.z;
	float sum = 0., R = 0., mood = 0., best = 1e4; vec2 g = vec2(0.);
	const float K = 7.;
	for (int i = 0; i < count; i++) {
		vec4 c = b[i]; vec2 q = p - c.xy; float l = length(q), d = l - c.z;
		if (d > 90.) continue;
		float w = exp(-d / K);
		sum += w; R += w * c.z; mood += w * c.w; g += w * q / max(l, .001); best = min(best, d);
	}
	if (sum <= 0.) { o = vec4(0.); return; }
	R /= sum; mood /= sum; g /= sum;
	float d = min(best, -K * log(sum));
	vec3 deep = mix(vec3(.10,.11,.36), mood > 0. ? vec3(.01,.25,.29) : vec3(.40,.07,.12), abs(mood));
	vec3 body = mix(vec3(.33,.37,.92), mood > 0. ? vec3(.10,.72,.66) : vec3(.98,.35,.30), abs(mood));
	vec3 lite = mix(vec3(.66,.80,1.), mood > 0. ? vec3(.66,1.,.90) : vec3(1.,.78,.62), abs(mood));
	float glow = exp(-max(d, 0.) / 15.) * .20;
	vec3 col = body * glow; float a = glow * .55;
	float in_ = smoothstep(.75, -.75, d);
	if (in_ > 0.) {
		float e = clamp(-d / max(R, 4.), 0., 1.), rim = 1. - e, z = sqrt(max(0., 1. - rim * rim));
		vec2 gn = length(g) > .001 ? normalize(g) : vec2(0.);
		// slow currents inside bend the surface a little
		vec2 cur = vec2(noise(p * .018 + time * .11), noise(p * .018 + 40. - time * .09)) - .5;
		vec3 N = normalize(vec3(gn * rim + cur * .22 * e, z + .05));
		vec3 L = normalize(vec3(eye - p, 230.));
		float fres = pow(1. - N.z, 2.6);
		float thru = pow(clamp(dot(-N.xy, L.xy) * .5 + .5, 0., 1.), 2.2) * (1. - .55 * z); // light gathered on the far side
		float veil = noise(p * .03 + cur * 5. + time * .16);
		vec3 c = mix(deep, body, .30 + .42 * thru + .22 * veil * e);
		c += lite * thru * smoothstep(.0, .30, e) * .40;
		c += lite * fres * .60;
		// thin film at the edge
		c += (.5 + .5 * cos(6.283 * (vec3(0., .33, .67) + rim * 1.7 + N.x * .5 + time * .03))) * fres * .20;
		vec3 H = normalize(L + vec3(0., 0., 1.));
		c += pow(max(dot(N, H), 0.), 190.) * 1.0;
		// the window it hangs in front of
		vec2 win = (N.xy - vec2(-.44, -.52)) * mat2(.93, -.36, .36, .93);
		float pane = smoothstep(.03, .0, abs(win.x) - .17) * smoothstep(.03, .0, abs(win.y) - .085) * smoothstep(.0, .018, abs(win.x));
		c += pane * .40 * smoothstep(26., 64., R);
		c *= 1. - .16 * smoothstep(.2, .85, e); // calm behind the words
		col = mix(col, c, in_); a = mix(a, .96, in_);
	}
	o = vec4(min(col, vec3(1.)) * mix(1., a, in_), a);
}`

export interface Drop { id: number, x: number, y: number, r: number, vx: number, vy: number, tx: number, ty: number, tr: number, mood: number, toMood: number, beads: { id: string, stance: string, a: number, in: number }[], gone: number, ph: number }

/** Springs, so that a drop that shrinks makes the others flow into the free place. */
export function step(all: Drop[], dt: number, time: number, mouse: { x: number, y: number } | null, calm: boolean) {
	for (const d of all) {
		if (calm) { d.x = d.tx; d.y = d.ty; d.r = d.tr; d.mood = d.toMood; for (const b of d.beads) b.in = b.stance === 'ok' ? 1 : 0; continue }
		let ax = (d.tx + Math.sin(time * 0.6 + d.ph) * 3 - d.x) * 26, ay = (d.ty + Math.cos(time * 0.5 + d.ph * 1.7) * 4 - d.y) * 26
		if (mouse) { const mx = d.x - mouse.x, my = d.y - mouse.y, l = Math.hypot(mx, my) || 1; if (l < d.r + 70) { const f = (1 - l / (d.r + 70)) * 520; ax += mx / l * f; ay += my / l * f } }
		d.vx = (d.vx + ax * dt) * Math.exp(-4.6 * dt); d.vy = (d.vy + ay * dt) * Math.exp(-4.6 * dt)
		d.x += d.vx * dt; d.y += d.vy * dt
		const k = 1 - Math.exp(-4 * dt)
		d.r += (d.tr - d.r) * k; d.mood += (d.toMood - d.mood) * k * 0.7
		for (const b of d.beads) { b.a += dt * (b.stance === 'talk' ? 0.1 : 0.26); b.in += ((b.stance === 'ok' ? 1 : 0) - b.in) * k * 0.6 }
		if (d.gone >= 0) d.gone += dt
	}
}

/** Who agrees melts into the drop, who wants to talk stays outside. Colour is never the only sign. */
export function balls(all: Drop[], out: Float32Array, pad: number) {
	let n = 0
	const put = (x: number, y: number, r: number, m: number) => { if (n < MAX && r > 0.6) { out.set([x + pad, y + pad, r, m], n * 4); n++ } }
	for (const d of all) {
		const g = d.gone < 0 ? 0 : Math.min(1, d.gone / 2)
		put(d.x, d.y - g * g * 30, d.r * (1 - g) ** 0.7, d.mood)
	}
	for (const d of all) {
		if (d.gone >= 0) for (let k = 0; k < 9; k++) {
			const s = d.gone - 0.12 - k * 0.1
			if (s <= 0) continue
			const life = Math.min(1, s / 1.5), a = k * 2.4 + d.ph
			put(d.x + Math.cos(a) * d.r * (0.45 + life * 0.5) + Math.sin(s * 3 + k) * 6, d.y + Math.sin(a) * d.r * 0.5 - life * life * 150, d.r * (0.2 - (k % 3) * 0.045) * (1 - life), 1)
		}
		else for (const b of d.beads) {
			const r = Math.max(3.4, Math.min(8, d.r * 0.115)), at = d.r + (b.stance === 'talk' ? r * 0.9 : r * 0.35) - b.in * d.r * 0.55
			put(d.x + Math.cos(b.a) * at, d.y + Math.sin(b.a) * at, r * (1 - b.in * 0.9), b.stance === 'talk' ? -1 : b.in)
		}
	}
	return n
}
