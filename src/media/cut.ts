/**
 * From the coarse outline of the model to a clean edge. The model sees a small picture, so it is shown only the part with
 * the person in it (`frameFor`). Its outline is steadied over time (MERGE), cleaned of holes and crumbs (`tidy`), and where it is
 * unsure, the colours of the person and of the room nearby decide pixel by pixel (NEAR, MATTE).
 */
export type Box = [x: number, y: number, w: number, h: number]
export const WHOLE: Box = [0, 0, 1, 1]
/** Size of the small copy that is read back, cells across and down. */
export const TW = 64, TH = 36

/**
 * Looks at the outline as a whole. `fix` gets, four bytes per cell: how much to fill, how much to take away.
 * `box` is where the person is, in parts of the picture; null when nobody is there.
 */
export function tidy(a: Uint8Array | Uint8ClampedArray, fix: Uint8Array): Box | null {
	const N = TW * TH, id = new Int16Array(N), sizes = [0], edge = [false], stack: number[] = [], at = (i: number) => a[i * 4 + 3]
	const flood = (from: number, mark: number, map: Int16Array, into: (i: number) => boolean, corners: boolean) => {
		let n = 0, rim = false; map[from] = mark; stack.push(from)
		while (stack.length) {
			const i = stack.pop()!, x = i % TW, y = (i - x) / TW; n++; if (!x || !y || x === TW - 1 || y === TH - 1) rim = true
			for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if ((corners || !u !== !v) && x + u >= 0 && x + u < TW && y + v >= 0 && y + v < TH) { const j = i + v * TW + u; if (!map[j] && into(j)) { map[j] = mark; stack.push(j) } }
		}
		return [n, rim] as const
	}
	for (let i = 0; i < N; i++) if (!id[i] && at(i) > 110) { const [n, rim] = flood(i, sizes.length, id, (j) => at(j) > 110, true); sizes.push(n); edge.push(rim) }
	const main = sizes.indexOf(Math.max(...sizes))
	fix.fill(0)
	if (sizes[main] < 6) return null
	// What belongs to the person: the largest piece, whatever is near it, and a hand that comes in from the side.
	const near = new Uint8Array(N)
	const widen = (k: number) => { for (let i = 0; i < N; i++) if (id[i] === k) { const x = i % TW, y = (i - x) / TW; for (let v = Math.max(0, y - 3); v <= Math.min(TH - 1, y + 3); v++) for (let u = Math.max(0, x - 3); u <= Math.min(TW - 1, x + 3); u++) near[v * TW + u] = 1 } }
	const keep = sizes.map((n, k) => k > 0 && (k === main || n >= sizes[main] * 0.03 || (edge[k] && n > 4)))
	keep.forEach((k, i) => { if (k) widen(i) })
	for (let i = 0; i < N; i++) if (id[i] && near[i] && !keep[id[i]]) keep[id[i]] = true
	let x0 = TW, y0 = TH, x1 = -1, y1 = -1
	for (let i = 0; i < N; i++) {
		if (keep[id[i]]) { const x = i % TW, y = (i - x) / TW; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
		else if (!near[i]) fix[i * 4 + 1] = 255
	}
	// A hole is filled only where the model was unsure. Where it is sure, one really looks past the person into the room.
	const hole = new Int16Array(N); let marks = 0
	for (let i = 0; i < N; i++) if (!hole[i] && at(i) <= 150) {
		const mark = ++marks, [n, rim] = flood(i, mark, hole, (j) => at(j) <= 150, false); if (rim || n > N * 0.06) continue
		let s = 0; for (let j = 0; j < N; j++) if (hole[j] === mark) s += at(j)
		if (s / n > 45) for (let j = 0; j < N; j++) if (hole[j] === mark) fix[j * 4] = 255
	}
	return [x0 / TW, y0 / TH, (x1 + 1 - x0) / TW, (y1 + 1 - y0) / TH]
}

/** The part of the picture to look at next. It stays where it is as long as it fits, because every other part gives a slightly other outline. */
export function frameFor(p: Box | null, now: Box, aspect: number): Box {
	if (!p) return WHOLE
	const grow = (m: number): Box => {
		let x0 = p[0] - p[2] * m - 0.02, x1 = p[0] + p[2] * (1 + m) + 0.02, y0 = p[1] - p[3] * m - 0.03, y1 = p[1] + p[3] * (1 + m) + 0.03
		// The model knows people in wide pictures; standing pictures it takes, very narrow ones it does not.
		const h = Math.max(0.36, y1 - y0), w = Math.max(x1 - x0, h * 0.9 / aspect), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2
		x0 = cx - w / 2; x1 = cx + w / 2; y0 = cy - h / 2; y1 = cy + h / 2
		if (x0 < 0) { x1 -= x0; x0 = 0 } if (x1 > 1) { x0 -= x1 - 1; x1 = 1 } if (y0 < 0) { y1 -= y0; y0 = 0 } if (y1 > 1) { y0 -= y1 - 1; y1 = 1 }
		x0 = Math.max(0, x0); y0 = Math.max(0, y0); return [x0, y0, x1 - x0, y1 - y0]
	}
	const need = grow(0.05), good = grow(0.16), holds = need[0] >= now[0] - 0.001 && need[1] >= now[1] - 0.001 && need[0] + need[2] <= now[0] + now[2] + 0.001 && need[1] + need[3] <= now[1] + now[3] + 0.001
	return holds && now[2] * now[3] < good[2] * good[3] * 1.35 ? now : good
}

const TOP = `#version 300 es
precision highp float;
`
/** A plain copy, smaller: every point looks at sixteen. */
export const COPY = TOP + `uniform sampler2D a; uniform vec2 size; out vec4 o;
void main() { vec2 uv = gl_FragCoord.xy / size; o = vec4(0.); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) o += texture(a, uv + (vec2(x, y) - 1.5) * .25 / size) / 16.; }`

/**
 * The new outline and the ones before it, with the colours of the picture they belong to. Where the colours stay the same nothing has moved,
 * so a trembling outline is wrong and is steadied; where they change it is followed at once.
 */
export const MERGE = TOP + `uniform sampler2D mask, then, old; uniform vec2 size; uniform vec4 view; uniform float calm; out vec4 o;
void main() {
	vec2 uv = gl_FragCoord.xy / size, u = (uv - view.xy) / view.zw; vec3 c = texture(then, uv).rgb; vec4 h = texture(old, uv);
	float a = all(greaterThanEqual(u, vec2(0.))) && all(lessThanEqual(u, vec2(1.))) ? texture(mask, u).a : 0.;
	vec3 d = abs(c - h.rgb); float moved = smoothstep(.05, .16, max(d.r, max(d.g, d.b))), jump = smoothstep(.25, .7, abs(a - h.a));
	o = vec4(c, mix(h.a, a, calm < 0. ? 1. : max(moved, mix(calm, .6, jump))));
}`

/** How the person and the room look around every point: the mean colour of each, and how much of it was seen nearby (alpha). */
export const NEAR = TOP + `uniform sampler2D a, b; uniform vec2 size, dir; uniform int first; layout(location = 0) out vec4 f; layout(location = 1) out vec4 g;
uniform sampler2D cam, fix;
void main() {
	vec2 uv = gl_FragCoord.xy / size; vec4 F = vec4(0.), G = vec4(0.);
	for (int i = -6; i <= 6; i++) {
		float k = float(i); vec2 u = uv + dir * k * 1.7 / size; float w = exp(-k * k / 14.);
		if (first == 1) {
			vec3 c = texture(cam, u).rgb; vec2 x = texture(fix, u).rg; float m = max(texture(a, u).a, x.r) * (1. - x.g), wf = w * smoothstep(.80, .97, m) + 1e-5, wg = w * smoothstep(.20, .03, m) + 1e-5;
			F += vec4(c * wf, wf); G += vec4(c * wg, wg);
		} else { vec4 p = texture(a, u), q = texture(b, u); float wf = w * p.a + 1e-5, wg = w * q.a + 1e-5; F += vec4(p.rgb * wf, wf); G += vec4(q.rgb * wg, wg); }
	}
	f = vec4(F.rgb / F.a, F.a / 6.6); g = vec4(G.rgb / G.a, G.a / 6.6);
}`

/** The person without the room: colour, freed from the light of the old room at the edge, and how much of each point is person. */
export const MATTE = TOP + `#define SAY .6
uniform sampler2D cam, line, near, room, fix; uniform vec2 size, step_; out vec4 o;
void main() {
	vec2 uv = gl_FragCoord.xy / size; vec3 c = texture(cam, uv).rgb; vec2 x = texture(fix, uv).rg;
	// Most points are well inside or well outside and need no more than a look around them.
	float lo = 1., hi = 0.; for (int i = 0; i < 5; i++) { float t = texture(line, uv + (i == 4 ? vec2(0.) : vec2(i % 2 == 0 ? -1.5 : 1.5, i < 2 ? -1.5 : 1.5)) * step_).a; lo = min(lo, t); hi = max(hi, t); }
	if (max(lo, x.r) > .97 && x.g < .01) { o = vec4(c, 1.); return; }
	if (max(hi, x.r) < .02 || x.g > .99) { o = vec4(c, 0.); return; }
	// The outline is coarse, but it knows the colours it was drawn on: points of the same colour count most.
	float m = 0., n = 0.;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec4 t = texture(line, uv + vec2(i, j) * step_); vec3 d = t.rgb - c; float w = exp(-dot(d, d) * 40.) + .02; m += t.a * w; n += w; }
	m = max(m / n, x.r) * (1. - x.g);
	// The grain of the camera must not speckle the edge.
	vec3 e = c * .4; for (int i = 0; i < 4; i++) e += texture(cam, uv + (i < 2 ? vec2(float(i) * 2. - 1., 0.) : vec2(0., float(i) * 2. - 5.)) / size).rgb * .15;
	vec4 F = texture(near, uv), G = texture(room, uv); vec3 d = F.rgb - G.rgb; float l = dot(d, d), q = clamp(dot(e - G.rgb, d) / max(l, 1e-4), 0., 1.), off = length(e - mix(G.rgb, F.rgb, q)), both = smoothstep(.02, .10, min(F.a, G.a));
	// Colours have a say only where person and room look different, both were seen nearby, and this point looks like one of them or a mixture.
	float trust = smoothstep(.015, .10, l) * both * smoothstep(.30, .08, off), a = smoothstep(.27, .76, m + (q - .5) * trust * SAY);
	if (a > .01 && a < .99) { vec3 pure = clamp((c - (1. - a) * G.rgb) / max(a, .2), 0., 1.); c = mix(c, mix(F.rgb, pure, smoothstep(.1, .8, a)), both); }
	o = vec4(c, a);
}`
