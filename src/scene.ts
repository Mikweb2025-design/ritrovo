import type { Brush } from './gl'

/** The camera: how far the table leans back, and how many table radii away the eye is. The labels use the same numbers. */
export const TILT = 1.0, EYE = 4.6, SEAT = 1.52, CREST = 0.15
/** Where a place in the hall lands on the screen, in table radii from the middle of the table. Angle 0 is the far side, z is up. */
export function project(a: number, r: number, z: number, tilt = TILT) {
	const c = Math.cos(tilt), s = Math.sin(tilt), y = -Math.cos(a) * r, k = EYE / (EYE - (y * s + z * c))
	return { x: Math.sin(a) * r * k, y: (y * c - z * s) * k, k }
}

export interface Hall3D { x: number, y: number, R: number, seats: number, turn: number, state: number[], tilt?: number, cards?: number[][] }
export const THRONES = 16

/** Under every picture the rest of its chair: posts down to the floor, a cushion, legs in front. */
const CHAIRS = `	for (int i = 0; i < cards; i++) {
		vec4 k = card[i]; vec3 q = p - vec3(k.xy, 0.); vec3 m = vec3(abs(q.x), q.yz); float w = k.z * .93, whole = box(q - vec3(0., .12, -.33), vec3(k.z + .02, .17, .35), .0); if (whole > .10) { d.x = min(d.x, whole); continue; }
		float turned = .017 + .006 * sin(q.z * 70.) * smoothstep(.0, -.05, q.z);
		vec2 c = vec2(max(length(m.xy - vec2(w, 0.)) - turned, abs(q.z + .33) - .335) * .8, 2.);
		c = both(c, vec2(max(length(m.xy - vec2(w * .94, .235)) - turned, abs(q.z + .44) - .22) * .8, 2.));
		c = both(c, vec2(box(q - vec3(0., .12, -.235), vec3(w + .012, .135, .020), .008), 2.));
		c = both(c, vec2(box(q - vec3(0., .12, -.200), vec3(w - .012, .118, .026), .024), 4.));
		c = both(c, vec2(box(q - vec3(0., .256, -.235), vec3(w, .004, .006), .003), 3.));
		c = both(c, vec2(max(abs(q.y) - .010, max(abs(q.x) - w, abs(q.z + .10) - .085)), 4.));
		c = both(c, vec2(box(q - vec3(0., .235, -.52), vec3(w, .010, .012), .006), 2.));
		c = both(c, vec2(length(m - vec3(w * .94, .235, -.198)) - .024, 3.));
		d = both(d, c);
	}
`
/** The table top in a call: a calm disc of walnut for the words, rays of oak around it, everything edged with gold. */
const INLAY = `	} else {
		float ring = min(min(abs(e - .625), abs(e - .645)), min(abs(e - .835), abs(e - .882))) * R, g; vec2 fine = vec2(1.6, 1.);
		if (e < .635) { g = grain(q * vec2(.8, 1.) + 700.); c = mix(vec3(.050, .017, .009), vec3(.150, .054, .022), smoothstep(.1, .95, g)); }
		else if (e < .835) {
			float n = 24., u = th * n / T, i = floor(u), f = abs(fract(u) - .5), a = (i + .5) * T / n; vec2 d = vec2(sin(a), -cos(a)); g = grain(vec2(dot(q, d), dot(q, vec2(-d.y, d.x)) * 1.4) + i * 91.);
			c = mod(i, 2.) < .5 ? mix(vec3(.17, .066, .026), vec3(.36, .165, .062), smoothstep(.1, .95, g)) : mix(vec3(.055, .019, .010), vec3(.15, .056, .024), smoothstep(.1, .95, g));
			metal = smoothstep(1.5, .7, (.5 - f) * T / n * r);
			// a lozenge of gold in every ray
			vec2 z = vec2((fract(u) - .5) * T / n * r, r - R * .74); float l = abs(z.x) / 9. + abs(z.y) / 23.; metal = max(metal, max(smoothstep(.11, .05, abs(l - 1.)), smoothstep(.42, .34, l)));
		} else { g = grain(vec2(th * R, r)); c = e > .886 ? vec3(.10, .036, .016) : vec3(.012, .016, .050) * (.7 + .6 * g); float k = abs(fract(th * 60. / T) - .5) * T / 60. * r; metal = smoothstep(2.1, 1.2, length(vec2(k, r - R * .8585))); }
		metal = max(metal, smoothstep(2.3, 1.3, ring)); N = normalize(vec3(dir * smoothstep(3., 1., ring) * .25 + (g - .5) * .03, 1.));
		c *= .8 + .2 * smoothstep(0., 14., ring);
	}
`

/**
 * The hall, worked out ray by ray: stone floor, tall windows, thrones, and in the middle the table of oak, enamel and gold.
 * It is painted once, gets smoother over a few passes and then rests, so that an open room costs nothing.
 * A `small` device takes fewer steps and leaves out the mirror in the floor.
 * In a `call` the thrones carry the pictures of the people and stand in the page; here they are only cards that throw their shadow.
 */
export const hall = (MOST: number, call = false, small = false) => `#version 300 es
precision highp float;
uniform vec3 res; uniform vec3 mid; uniform vec2 jit; uniform int count; uniform vec4 a[${MOST}]; uniform float k[${MOST}]; uniform float seats, turn; uniform float st[${THRONES}]; uniform vec2 cam; uniform int cards; uniform vec4 card[${THRONES}];
out vec4 o;
const float T = 6.2831853, FLOOR = -.66;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p) { return .55 * noise(p) + .3 * noise(p * 2.1 + 7.) + .15 * noise(p * 4.3 + 19.); }
float grain(vec2 p) { return .62 * noise(p * vec2(.022, .34)) + .28 * noise(p * vec2(.05, .9) + 9.) + .10 * noise(p * vec2(.12, 2.6) + 31.); }
vec3 oak(float g) { return mix(vec3(.13, .052, .022), vec3(.50, .255, .10), smoothstep(.18, .82, g)); }
float box(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float drum(float r, float z, float R, float h, float e) { vec2 q = vec2(r - R, abs(z) - h) + e; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - e; }

/** The seat this place belongs to: number, and the place seen from that seat (outwards, sideways, up). */
vec4 seat(vec3 p) {
	float step_ = T / seats, th = atan(p.x, -p.y) - turn, i = floor(th / step_ + .5), la = th - i * step_, r = length(p.xy);
	return vec4(r * cos(la), r * sin(la), p.z, mod(i + seats * 2., seats));
}
/** The outline of the high back: straight sides and a pointed arch. */
float arch(vec2 q, float w, float top) { q.x = abs(q.x); if (q.y < top) return q.x - w; return length(q - vec2(-w * .75, top)) - w * 1.75; }
vec2 both(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

// what is where: distance, stuff (1 table top, 2 oak, 3 gold, 4 velvet, 5 iron, 6 wax)
vec2 map(vec3 p) {
	float r = length(p.xy), th = atan(p.x, -p.y); vec2 d = vec2(9., 0.);
	if (r < 1.12) {
		d = vec2(drum(r, p.z + .045, 1., .045, .014), 1.);
		d = both(d, vec2(drum(r, p.z + .098, 1.012, .009, .008), 3.));
		d = both(d, vec2(drum(r, p.z + .135, .955, .032, .02), 2.));
		d = both(d, vec2(drum(r, p.z + .182, .90, .022, .012), 2.));
		// a turned column in the middle, eight carved legs, a ring that holds them
		float z = p.z - FLOOR, col = .17 + .055 * sin(z * 21.) * smoothstep(.02, .1, z) + .22 * exp(-z * 13.);
		d = both(d, vec2(max(r - col, p.z + .19) * .62, 2.));
		float la = mod(th + T / 16., T / 8.) - T / 16.; vec3 q = vec3(r * cos(la) - .77, r * sin(la), z);
		float leg = .034 + .017 * sin(z * 34. + 1.) + .035 * exp(-z * 26.) + .03 * smoothstep(.36, .47, z);
		d = both(d, vec2(max(length(q.xy) - leg, p.z + .19) * .7, 2.));
		d = both(d, vec2(max(abs(length(q.xy) - .0) - leg - .012, abs(z - .245) - .011) * .8, 3.));
		d = both(d, vec2(length(vec2(r - .77, (z - .10) * 1.2)) - .024, 2.));
	} else d.x = min(d.x, max(r - 1.03, .06));
${call ? '' : `	// thrones all around
	vec4 s = seat(p); float far = max(abs(s.x - 1.38) - .24, abs(s.y) - .22);
	if (far < .12) {
		vec3 q = vec3(s.x - 1.36, s.yz); vec3 m = vec3(q.x, abs(q.y), q.z);
		vec2 c = vec2(box(q - vec3(0., 0., -.31), vec3(.155, .165, .028), .012), 2.);
		c = both(c, vec2(box(q - vec3(-.012, 0., -.272), vec3(.128, .135, .026), .022), 4.));
		c = both(c, vec2(box(vec3(abs(q.x), m.y, q.z) - vec3(.132, .142, -.49), vec3(.019, .019, .17), .007), 2.));
		float ar = arch(vec2(q.y, q.z), .165, .10), pl = abs(q.x - .165);
		float lim = max(ar, -.30 - q.z);
		c = both(c, vec2(max(max(lim, pl - .024), -(ar + .030)) , 2.));
		c = both(c, vec2(max(max(abs(ar + .031) - .0065, pl - .031), -.27 - q.z), 3.));
		c = both(c, vec2(max(max(ar + .034, pl - .015 - .010 * smoothstep(0., -.09, ar + .034)), -.28 - q.z), 4.));
		c = both(c, vec2(box(m - vec3(.01, .150, -.135), vec3(.145, .019, .013), .010), 2.));
		c = both(c, vec2(box(m - vec3(-.12, .150, -.215), vec3(.014, .014, .075), .006), 2.));
		c = both(c, vec2(length(m - vec3(-.135, .150, -.125)) - .025, 3.));
		c = both(c, vec2(min(length(q - vec3(.165, 0., .352)) - .027, length(m - vec3(.165, .158, .115)) - .021), 3.));
		c.x *= .9; d = both(d, c);
		// a cup of gold where somebody sits
	} else d.x = min(d.x, far * .8);
	if (st[int(s.w)] < 3.5) { vec3 q = vec3(s.x - .945, s.yz); float cr = length(q.xy);
		if (cr < .12 && p.z < .2) { float z = p.z, rad = z < .012 ? .029 : z < .052 ? .007 + .006 * exp(-pow((z - .032) * 130., 2.)) : .013 + .022 * sqrt(clamp((z - .052) / .035, 0., 1.)); float cup = max(cr - rad, abs(z - .052) - .054); cup = max(cup, -max(cr - rad + .006, .070 - z)); d = both(d, vec2(cup * .55, 3.)); } }
`}${call ? CHAIRS : ''}	// two tall candle stands at the back
	vec3 c = vec3(abs(p.x) - 1.72, p.y + 1.72, p.z); float cr = length(c.xy), z = p.z - FLOOR;
	if (cr < .4) { float ir = .011 + .012 * exp(-pow((z - .5) * 24., 2.)) + .13 * exp(-z * 34.) + .10 * exp(-pow((z - .92) * 60., 2.)); d = both(d, vec2(max(cr - ir, z - .94) * .6, 5.)); float la = mod(atan(c.x, c.y), T / 5.) - T / 10.; vec2 w = vec2(cr * cos(la) - .075, cr * sin(la)); d = both(d, vec2(max(length(w) - .014, abs(z - .99) - .055), 6.)); } else d.x = min(d.x, cr - .3);
	return d;
}
vec3 bend(vec3 p) { vec2 e = vec2(.0012, -.0012); return normalize(e.xyy * map(p + e.xyy).x + e.yyx * map(p + e.yyx).x + e.yxy * map(p + e.yxy).x + e.xxx * map(p + e.xxx).x); }
vec2 march(vec3 ro, vec3 rd, float t, float far, int most) { for (int i = 0; i < most; i++) { vec2 h = map(ro + rd * t); if (h.x < .0007 * t) return vec2(t, h.y); t += h.x; if (t > far) break; } return vec2(-1., 0.); }
/** How much of the light from there gets past the high backs, and how dark it is at their feet. */
float past(vec3 p, vec3 l, float soft) { float s = 1.; for (int i = 0; i < cards; i++) { vec4 c = card[i]; float t = (c.y - p.y) / l.y; if (t <= .004) continue; vec3 h = p + l * t; float w = soft * (.25 + t); s *= 1. - smoothstep(c.z + w, c.z - w, abs(h.x - c.x)) * smoothstep(c.w + w, c.w - w, h.z) ; } return s; }
float feet(vec3 p) { float s = 1.; for (int i = 0; i < cards; i++) { vec4 c = card[i]; vec2 d = vec2(max(abs(p.x - c.x) - c.z * .94, 0.), p.y - c.y); s *= 1. - .78 * exp(-length(d * vec2(1., d.y < 0. ? .7 : 1.)) * 9.); } return s; }
float veil(vec3 p, vec3 l, float far) { float s = 1., t = .03; for (int i = 0; i < ${small ? 10 : 22}; i++) { float h = map(p + l * t).x; s = min(s, 9. * h / t); t += clamp(h, ${small ? '.05, .3' : '.025, .16'}); if (s < .01 || t > far) break; } return clamp(s, 0., 1.); }
float nook(vec3 p, vec3 n) { float s = 0., w = 1.; for (int i = 1; i < 5; i++) { float h = .045 * float(i); s += (h - min(map(p + n * h).x, p.z + n.z * h - FLOOR)) * w; w *= .72; } return clamp(1. - 2.6 * s, 0., 1.); }

/** Coloured glass in tall pointed windows; x along the wall, z up. */
vec3 glass(vec2 q) {
	float i = floor(q.x / 1.16 + .5); q.x -= i * 1.16; if (abs(i) > 2.) return vec3(0.);
	float d = arch(q - vec2(0., .0), .34, 1.15); d = max(d, -.24 - q.y); if (d > 0.) return vec3(0.);
	vec2 g = vec2(q.x * 5.9, q.y * 5.9); vec2 c = floor(vec2(g.x + g.y, g.x - g.y)); float h = hash(c + i * 7.);
	vec3 tint = h < .34 ? vec3(.18, .30, .95) : h < .58 ? vec3(.48, .20, .80) : h < .78 ? vec3(.10, .55, .70) : h < .92 ? vec3(1., .56, .20) : vec3(.85, .16, .28);
	vec2 f = abs(fract(vec2(g.x + g.y, g.x - g.y)) - .5); float lead = smoothstep(.5, .44, max(f.x, f.y)) * smoothstep(.012, .03, abs(q.x)) * smoothstep(0., -.03, d);
	tint *= tint * 1.25; return tint * lead * (.75 + .5 * noise(q * 9.));
}
/** What a shiny thing sees: the ring of candles above and the windows behind. */
vec3 around(vec3 p, vec3 d) {
	vec3 c = mix(vec3(.075, .045, .05), vec3(.05, .05, .12), smoothstep(-.3, .7, d.z));
	if (d.z > .05) { vec2 h = p.xy + d.xy * ((2.3 - p.z) / d.z); float r = length(h), an = atan(h.x, h.y); c += vec3(3.4, 2.1, .95) * smoothstep(.22, .0, abs(r - .95)) * (.25 + .75 * smoothstep(.35, .9, cos(an * 12.))) + vec3(.5, .3, .14) * smoothstep(1.9, 0., r); }
	if (d.y < -.02) { float t = (-2.2 - p.y) / d.y; if (t > 0.) { vec3 h = p + d * t; c += glass(h.xz) * ${call ? '.26' : '.9'}; } }
	return c;
}

// the top of the table: colour, how much gold, and a slightly bent normal
vec3 top(vec2 P, out float metal, inout vec3 N, out float glow) {
	const float R = 360.; vec2 q = P * R; float r = length(q), e = r / R, th = mod(atan(q.x, -q.y), T); vec2 dir = q / max(r, .001), side = vec2(-dir.y, dir.x);
	vec3 c; metal = 0.; glow = 0.; float hub = .27, edge = .9;
	if (e > edge) {
		float s = (e - edge) / (1. - edge); c = oak(grain(vec2(abs(th - 3.14159) * R, r * 1.1)));
		N = normalize(vec3(dir * (s - .45) * .5, 1.));
		// a braid of gold runs around the rim
		float u = th * 44. / T * 3.14159, b1 = abs(s - .5 - .17 * sin(u * 2.)), b2 = abs(s - .5 + .17 * sin(u * 2.)); float line = min(min(abs(r - R * edge - 2.), abs(r - R * .985)), 99.);
		metal = max(smoothstep(2.6, 1.4, line), .8 * smoothstep(.075, .045, min(b1, b2)));
${call ? INLAY : `	} else {
		int at = 0; float cut = 1e4;
		for (int i = 0; i < count; i++) { if (th >= a[i].x && th < a[i].y) at = i; if (count > 1) { float d = th - a[i].x; if (cos(d) > 0.) cut = min(cut, abs(sin(d)) * r); } }
		vec4 w = a[at]; float kind = k[at];
		vec3 enamel = count == 0 ? vec3(.10, .055, .03) : kind < .5 ? vec3(.006, .092, .062) : kind < 1.5 ? vec3(.175, .010, .024) : vec3(.018, .036, .205);
		float to = kind < .5 ? .6 : kind < 1.5 ? 2.1 : 4.; float g = grain(mat2(cos(to), -sin(to), sin(to), cos(to)) * q + 400.), deep = smoothstep(0., 16., min(cut, min(R * edge - r, r - R * hub)));
		c = count == 0 ? oak(g) * .8 : enamel * (.80 + .55 * g);
		// a damask of small gold crosses, faint like woven thread
		vec2 m = vec2(th * 60. / T * 2., log(max(e, .05)) * 19.); m = fract(vec2(m.x + m.y, m.x - m.y) * .5) - .5; float knot = min(length(m * vec2(1., 3.2)), length(m * vec2(3.2, 1.))); float weave = smoothstep(.20, .12, knot) * deep * float(count > 0);
		c = mix(c, c * 1.9 + vec3(.05, .032, .010), weave * .55);
		c *= .50 + .50 * deep;
		float full = clamp(w.z, 0., 1.), level = mix(edge, hub, full) + (noise(vec2(th * 7., 3.)) - .5) * .05 * step(.01, full), melt = smoothstep(level - .012, level + .012, e) * step(.01, full);
		c = mix(c, mix(vec3(.36, .165, .022), vec3(.60, .33, .06), .3 + .7 * noise(q * .05)) * (.62 + .3 * g), melt); metal = melt * .4;
		glow = exp(-abs(e - level) * 40.) * .5 * step(.01, full) * step(full, .98);
		float want = clamp(-w.z, 0., 1.); c = mix(c, vec3(.72, .13, .035) * (.6 + .6 * g), want * .75 * smoothstep(hub + .08, edge, e));
		c *= 1. + w.w * .35; glow += w.w * .035 * smoothstep(.55, .0, deep);
		float ridge = smoothstep(3.4, 2.2, cut); metal = max(metal, ridge); N = normalize(vec3(side * sin(cut * .9) * ridge * .8 + (g - .5) * .05, 1.));
		if (e < hub) {
			float u = e / hub, leaf = .68 + .17 * abs(cos(th * 2.5)), inner = .36 + .10 * abs(cos(th * 2.5 + 1.5708));
			c = mix(vec3(.030, .016, .028), vec3(.215, .022, .045), smoothstep(leaf + .015, leaf - .015, u)); c = mix(c, vec3(.040, .018, .034), smoothstep(.62, .48, u) * .9);
			float ln = min(abs(u - .955), abs(u - leaf)) * hub * R; metal = smoothstep(3., 1.8, ln); float hgt = smoothstep(leaf + .03, leaf - .10, u) * .6 + smoothstep(inner + .03, inner - .08, u) * .5; N = normalize(vec3(dir * (hgt - .5) * .22, 1.)); glow = 0.;
		}
	}
`}	return c;
}

const vec3 LAMP = vec3(.0, .25, 2.5);
vec3 light(vec3 p, vec3 n, vec3 v, vec3 c, float metal, float gloss, float shine) {
	vec3 l = LAMP - p; float far = length(l); l /= far; vec3 h = normalize(l + v); float sh = veil(p + n * .004, l, 1.6)${call ? ' * past(p, l, .10)' : ''}, ao = nook(p, n)${call ? ' * feet(p)' : ''};
	vec3 moon = normalize(vec3(-.25, -1., .75)); float cool = max(dot(n, moon), 0.)${call ? ' * past(p, moon, .07) * 1.7' : ''};
	vec3 sum = c * (1. - metal * .75) * (vec3(3.3, 2.25, 1.28) * max(dot(n, l), 0.) * sh / (1. + .22 * far * far) + vec3(.30, .38, .95) * cool * .34 + (vec3(.12, .10, .19) + .05 * n.z) * ao);
	vec3 rd = reflect(-v, n); float fr = pow(1. - max(dot(n, v), 0.), 5.); vec3 sky = around(p, rd) * (.35 + .65 * ao);
	sum += mix(vec3(shine * (.04 + .8 * fr)), c * (1.6 + .6 * fr), metal) * sky;
	return sum + mix(vec3(1.), c * 2.2, metal) * vec3(1., .8, .52) * pow(max(dot(n, h), 0.), gloss) * sh * (shine * .55 + metal * 1.5);
}
float burns = 1.;
vec3 stuff(vec3 p, vec3 n, vec3 v, float m) {
	float metal = 0., glow = 0., gloss = 40., shine = .35; vec3 c = vec3(.3); vec4 s = seat(p); float who = st[int(s.w)];
	if (m < 1.5) {
		if (n.z > .7 && p.z > -.012) { vec3 N = n; c = top(p.xy, metal, N, glow); n = normalize(mix(n, N, .9)); gloss = 90.; shine = .75; if (metal > .5) c = mix(c, vec3(.95, .62, .22), .85); }
		else { float th = atan(p.x, -p.y); c = oak(grain(vec2(th * 360., p.z * 900.))) * .95; float d = abs(fract(th * 56. / T) - .5), z = (p.z + .045) / .032; metal = .9 * smoothstep(.10, .05, abs(length(vec2((d) * 3.1, z * .75)) - .62)) * step(abs(z), 1.); if (metal > .4) c = vec3(.95, .62, .22); shine = .6; }
	} else if (m < 2.5) { float g = length(p.xy) > 1.1 ? grain(vec2(p.z * 700., s.y * 900. + s.x * 300.)) : grain(vec2(p.z * 800., atan(p.x, p.y) * 700.)); c = oak(g) * (who > 3.5 && length(p.xy) > 1.1 ? .55 : .9); }
	else if (m < 3.5) { metal = 1.; c = vec3(.95, .62, .22); gloss = 60.; if (length(p.xy) > 1.1 && who > 3.5) c *= .45; if (p.z > .05 && length(p.xy) < 1. && who > 1.5 && who < 2.5) glow = .35; }
	else if (m < 4.5) { c = ${call ? 'true ? vec3(.36, .018, .042) :' : ''} who > 3.5 ? vec3(.030, .032, .085) : who > 2.5 ? vec3(.62, .07, .035) : who > 1.5 ? vec3(.42, .20, .022) : who > .5 ? vec3(.33, .020, .048) : vec3(.165, .016, .036); vec2 q = abs(fract(vec2(s.y + s.z, s.y - s.z) * 11.) - .5); c *= .75 + .4 * smoothstep(.02, .2, min(q.x, q.y)); shine = .05; gloss = 8.; c += c * pow(1. - max(dot(n, v), 0.), 2.) * 1.6; }
	else if (m < 5.5) { c = vec3(.05, .045, .05); metal = .6; }
	else { c = vec3(.9, .74, .5) * burns; glow = (.35 + 1.2 * smoothstep(.95, 1.05, p.z - FLOOR)) * burns; }
	return light(p, n, v, c, metal, gloss, shine) + vec3(1., .66, .26) * glow;
}
vec3 wall(vec3 p) {
	vec2 q = p.xz; float row = floor(q.y / .17); vec2 b = vec2(q.x / .36 + .5 * mod(row, 2.), q.y / .17), f = abs(fract(b) - .5); float gap = smoothstep(.5, .46, f.x) * smoothstep(.5, .42, f.y);
	vec3 c = vec3(.036, .032, .062) * (.65 + .5 * hash(floor(b)) + .4 * fbm(q * 9.)) * (.45 + .55 * gap);
	float i = floor(q.x / 1.16 + .5), x = q.x - i * 1.16, d = abs(i) > 2. ? 1. : max(arch(vec2(x, q.y), .34, 1.15), -.24 - q.y);
	c = mix(c, vec3(.075, .060, .085) * (.7 + .5 * fbm(q * 14.)), smoothstep(.075, .065, d)); c = mix(c, vec3(.03, .03, .06), smoothstep(.012, .004, d));
	c += glass(q) * ${call ? '.26' : '.62'}; c += vec3(.035, .04, .13) * exp(-max(d, 0.) * 7.);${call ? ' c *= .72;' : ''}
	vec2 h = vec2(abs(q.x) - 1.72, q.y - .36); c += vec3(1., .5, .16) * .20 * exp(-dot(h, h) * 3.2);
	return c * smoothstep(FLOOR - .1, FLOOR + .5, q.y);
}
vec3 ground(vec3 p, vec3 v) {
	vec2 q = vec2(p.x + p.y, p.x - p.y) / .72, i = floor(q), f = abs(fract(q) - .5); float dark = mod(i.x + i.y, 2.), joint = smoothstep(.5, .485, max(f.x, f.y));
	float vein = pow(1. - abs(2. * fbm(p.xy * 3.1 + i * 3.7) - 1.), 9.);
	vec3 c = mix(vec3(.105, .098, .165), vec3(.030, .028, .062), dark) * (.8 + .4 * hash(i)) + vec3(.10, .095, .15) * vein * .5; c *= .35 + .65 * joint;
	vec3 l = LAMP - p; float far = length(l); l /= far; float sh = veil(p + vec3(0., 0., .004), l, 2.4)${call ? ' * past(p, l, .12)' : ''}, ao = nook(p, vec3(0., 0., 1.))${call ? ' * feet(p)' : ''};
	vec3 sum = c * (vec3(4.2, 2.7, 1.45) * l.z * sh / (1. + .22 * far * far) + vec3(.30, .30, .55) * ao);
	// the windows lie on the floor as coloured light
	vec2 g = vec2(p.x - (p.y + 2.2) * .16, (p.y + 2.2) * .62 - .30); sum += glass(g) * ${call ? '.045' : '.10'} * smoothstep(3.6, .6, p.y + 2.2) * ao * (c * 5. + .35);
	vec2 h = vec2(abs(p.x) - 1.72, p.y + 1.72); sum += c * vec3(5., 2.5, .8) * exp(-dot(h, h) * 2.6);
	return sum;
}
vec3 seen(vec3 ro, vec3 rd, int most, out vec3 hit, out int what) {
	float tf = (FLOOR - ro.z) / rd.z, tw = (-2.2 - ro.y) / rd.y; if (tf < 0.) tf = 1e3; if (tw < 0.) tw = 1e3; float t0 = min(tf, tw); if (t0 > 900.) { hit = ro; what = 0; return vec3(.03); }
	vec2 h = march(ro, rd, .01, t0, most);
	if (h.x > 0.) { hit = ro + rd * h.x; what = 1; return stuff(hit, bend(hit), -rd, h.y); }
	hit = ro + rd * t0; if (tw < tf) { what = 2; return wall(hit); } what = 3; return ground(hit, -rd);
}
void main() {
	vec2 s = (vec2(gl_FragCoord.x, res.y * res.z - gl_FragCoord.y) + jit) / res.z; s = (s - mid.xy) / mid.z;
	float ct = cam.x, sn = cam.y; vec3 eye = vec3(0., ${EYE.toFixed(2)} * sn, ${EYE.toFixed(2)} * ct), rd = normalize(vec3(s.x, s.y * ct, -s.y * sn) - eye), hit; int what;
	// nothing stands in the first stretch between the eye and the hall
	vec3 ro = eye + rd * 2.2, col = seen(ro, rd, ${small ? 64 : 110}, hit, what);
	${small ? '' : `if (what == 3) { vec3 n = normalize(vec3((fbm(hit.xy * 5.) - .5) * .012, (fbm(hit.xy * 5. + 40.) - .5) * .012, 1.)), rr = reflect(rd, n), h2; int w2; ${call ? 'burns = .12; ' : ''}float fr = .13 + .75 * pow(1. - max(dot(n, -rd), 0.), 4.); col += seen(hit + n * .004, rr, ${call ? 80 : 48}, h2, w2) * fr${call ? ' * .7' : ''}; }`}
	for (float i = -1.; i < 2.; i += 2.) for (int j = 0; j < 5; j++) { // flames
		float an = (float(j) + .5) * T / 5.; vec3 f = vec3(i * 1.72 + sin(an) * .075, -1.72 + cos(an) * .075, FLOOR + 1.085); float t = dot(f - eye, rd); vec3 g = eye + rd * t - f; float d = length(g * vec3(1., 1., .5)); if (t < distance(eye, hit) + .1) col += vec3(1.5, .85, .30) * (exp(-d * 95.) * 3.2 + exp(-d * 11.) * .11); }
	col = col * (2.51 * col + .03) / (col * (2.43 * col + .59) + .14); col = pow(max(col, 0.), vec3(1. / 2.1));
	vec2 e = gl_FragCoord.xy / (res.xy * res.z) - .5; col *= 1. - .55 * dot(e, e) * 1.6; col += (hash(gl_FragCoord.xy + jit * 91.) - .5) / 255.;
	o = vec4(col, 1.);
}`

/** Hands the seats to the shader. */
export function furnish({ gl, u }: Brush, h: Hall3D) {
	const st = new Float32Array(THRONES).fill(4); h.state.slice(0, THRONES).forEach((x, i) => { st[i] = x })
	gl.uniform3f(u('mid'), h.x, h.y, h.R); gl.uniform1f(u('seats'), h.seats); gl.uniform1f(u('turn'), h.turn); gl.uniform1fv(u('st'), st)
	const tilt = h.tilt ?? TILT, c = new Float32Array(THRONES * 4); (h.cards ?? []).slice(0, THRONES).forEach((x, i) => c.set(x, i * 4))
	gl.uniform2f(u('cam'), Math.cos(tilt), Math.sin(tilt)); gl.uniform1i(u('cards'), Math.min(THRONES, h.cards?.length ?? 0)); gl.uniform4fv(u('card'), c)
}
