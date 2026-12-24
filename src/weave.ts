/** Turns a flat drawing in a few colours into needlework: every stitch lies in a direction of its own and catches the light. */
export const INKS = ['#d8c39a', '#2b2230', '#a8322a', '#c98a2b', '#2f5b6e', '#5c7a45', '#7a4a78', '#e6b84a', '#7c5533', '#e9d2ae', '#8fa9a6', '#c56b45', '#8c1622'] as const
/** The strip the pictures are drawn on. One scene is SCENE wide. */
export const H = 640, SCENE = 860

const FRAG = `#version 300 es
precision highp float;
uniform vec2 res, strip; uniform float time, cam, front, zoom, glow; uniform vec3 inks[13]; uniform sampler2D img; out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
int ink(vec2 p) { if (p.x < 0. || p.y < 0. || p.x >= strip.x || p.y >= strip.y) return 0; vec3 c = texelFetch(img, ivec2(p), 0).rgb; int b = 0; float d = 9.; for (int i = 0; i < 13; i++) { vec3 e = c - inks[i]; float x = dot(e, e); if (x < d) { d = x; b = i; } } return b; }
// Which way the thread runs in each colour, and how fine it is.
const float DIR[13] = float[13](0., .35, 1.2, -.5, .15, -1.05, .8, -.25, 1.45, .1, -.8, .55, .25);
vec4 stitch(vec2 p, vec2 light) {
	int c = ink(p); if (c == 0) return vec4(0.);
	bool letters = c == 1 || c == 12; float a = DIR[c], w = letters ? 2.5 : 3.7, l = letters ? 8. : 21.; mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
	vec2 q = r * p; float row = floor(q.y / w), off = hash(vec2(row, float(c))) * l; float cell = floor((q.x + off) / l);
	vec2 mid = vec2((cell + .5) * l - off, (row + .5) * w), at = mid * r; float h = hash(vec2(cell, row + float(c) * 31.));
	if (at.x + (h - .5) * 90. > front) return vec4(0.);
	int m = ink(at); if (m != c && !letters) { if (m == 0) return vec4(0.); c = m; }
	float y = fract(q.y / w) * 2. - 1., x = fract((q.x + off) / l), end = smoothstep(0., .1, x) * smoothstep(1., .9, x);
	vec3 n = normalize(vec3((x - .5) * -.7, y * .95, .75)); vec2 xy = n.xy * r; vec3 L = normalize(vec3(light, .72));
	float dif = max(dot(vec3(xy, n.z), L), 0.), twist = .9 + .1 * sin((q.x * 1.3 + y * 2.6) * 1.7), sheen = pow(max(dot(vec3(xy, n.z), normalize(L + vec3(0, 0, 1))), 0.), 26.);
	vec3 col = inks[c] * (.86 + .26 * h) * (.3 + .92 * dif) * twist * (.62 + .38 * end) + (c == 7 || c == 3 ? vec3(1., .8, .4) * sheen * .5 : vec3(1.) * sheen * .1);
	return vec4(col, 1.);
}
void main() {
	vec2 s = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) - res * .5; float k = strip.y * 1.16 / res.y / zoom; vec2 p = vec2(cam, strip.y * .515) + s * k;
	// The cloth hangs and moves a little in the draught.
	float wave = sin(p.x * .0062 + time * .5) * .6 + sin(p.x * .0151 - time * .33 + p.y * .002) * .4, slope = cos(p.x * .0062 + time * .5) * .6 + cos(p.x * .0151 - time * .33 + p.y * .002) * .95, low = clamp(p.y / strip.y, 0., 1.);
	p += vec2(slope * 3.5, wave * 5.) * (.25 + low);
	vec2 cs = s / res.y; float candle = 1. + .035 * sin(time * 7.3) * sin(time * 3.1 + 1.) + .02 * sin(time * 13.);
	float spot = (.36 + 1.02 * exp(-dot(cs * vec2(.75, 1.), cs * vec2(.75, 1.)) * 1.9)) * candle; vec2 light = normalize(vec2(-.5 - cs.x * .5, -.62));
	vec3 col = vec3(.052, .04, .062) * (1. + .5 * noise(s * .02)) + vec3(.2, .1, .035) * exp(-abs(cs.y + .5) * 6.) * candle; // the wall behind it
	bool in_ = p.x > -46. && p.x < strip.x + 46. && p.y > 0. && p.y < strip.y;
	if (in_) {
		vec2 t = p * 1.05; float u = sin(t.x * 2.1) * .5 + .5, v = sin(t.y * 2.1) * .5 + .5, over = step(.5, fract((floor(t.x * .668) + floor(t.y * .668)) * .5));
		col = inks[0] * (.76 + .17 * mix(u, v, over) + .12 * noise(p * vec2(.05, .9)) + .1 * noise(p * vec2(.9, .05)) - .12 * noise(p * .008));
		vec4 th = stitch(p, light); float shade = stitch(p + vec2(-2.2, -2.6), light).a; col *= 1. - .34 * shade * (1. - th.a); col = mix(col, th.rgb, th.a);
		col *= (.93 + slope * .13) * spot;
	} else if (p.y >= strip.y && p.y < strip.y + 40. && p.x > -46. && p.x < strip.x + 46.) { float f = abs(fract(p.x / 7. + .25 * sin(p.y * .12 + floor(p.x / 7.))) - .5); if (f < .3 && p.y < strip.y + 27. + 12. * hash(vec2(floor(p.x / 7.), 3.))) col = inks[7] * (.95 - f * 2.) * spot * .8; }
	float rod = p.y + 13.; if (abs(rod) < 11.) { float n = rod / 11.; col = mix(vec3(.32, .18, .09), vec3(.78, .52, .24), pow(max(0., 1. - abs(n + .35)), 1.5)) * (spot * .8 + .1); }
	// The needle, with its golden thread, always where the next stitch is made.
	if (glow > .01) {
		float ny = strip.y * (.5 + .33 * sin(time * 2.1)), dip = sin(time * 19.); vec2 tip = vec2(front + 16. + dip * 5., ny), d = normalize(vec2(1., -.62)), e = p - tip; float along = dot(e, d), side = abs(dot(e, vec2(-d.y, d.x))), wd = 4.8 * smoothstep(0., 46., along) + .6;
		float shadow = smoothstep(9., 0., abs(dot(e - vec2(7., 11.), vec2(-d.y, d.x)))) * step(0., along) * step(along, 104.); col *= 1. - .4 * shadow * glow;
		vec2 eye = tip + d * 98.; float tx = (p.x - eye.x) / 190.; if (tx > 0. && tx < 1.) { float ty = eye.y + 70. * tx * tx - 46. * sin(tx * 5. + time * 2.) * tx, dd = abs(p.y - ty); col = mix(col, vec3(1., .77, .3) * (1. - dd * .16), smoothstep(2.6, 1.4, dd) * glow * (1. - tx)); }
		if (along > 0. && along < 104. && side < wd && !(along > 90. && along < 100. && side < 1.3)) col = mix(col, mix(vec3(.7, .7, .78), vec3(1.), pow(1. - side / wd, 2.)), glow);
		col += vec3(1., .72, .3) * .2 * glow * exp(-dot(p - tip, p - tip) * .00016);
	}
	col *= 1. - .3 * dot(cs, cs); o = vec4(pow(max(col, 0.), vec3(.94)), 1.);
}`

export interface Look { cam: number, front: number, zoom: number, glow: number, time: number }
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)

/** Gives back how to paint one picture; without a graphics card the drawing itself is shown. */
export function loom(strip: HTMLCanvasElement, w: number, h: number): { view: HTMLCanvasElement, paint: (l: Look) => void, stop: () => void } {
	const view = document.createElement('canvas'); view.width = w; view.height = h
	const gl = view.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }), size = gl?.getParameter(gl.MAX_TEXTURE_SIZE) ?? 0
	const make = () => {
		if (!gl || size < strip.width) return null
		const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn('Round Table shader', gl.getShaderInfoLog(s)); return s }
		const p = gl.createProgram()!; gl.attachShader(p, sh(gl.VERTEX_SHADER, '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }')); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(p)
		if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null
		gl.useProgram(p); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
		const a = gl.getAttribLocation(p, 'p'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
		gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, strip)
		for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
		const u = (n: string) => gl.getUniformLocation(p, n)
		gl.uniform2f(u('res'), w, h); gl.uniform2f(u('strip'), strip.width, strip.height); gl.uniform3fv(u('inks'), INKS.flatMap(rgb))
		const at = Object.fromEntries(['time', 'cam', 'front', 'zoom', 'glow'].map((n) => [n, u(n)]))
		return (l: Look) => { for (const k in at) gl.uniform1f(at[k], (l as any)[k]); gl.drawArrays(gl.TRIANGLES, 0, 3) }
	}
	const drawn = make()
	if (drawn) return { view, paint: drawn, stop: () => gl!.getExtension('WEBGL_lose_context')?.loseContext() }
	gl?.getExtension('WEBGL_lose_context')?.loseContext()
	const flat = document.createElement('canvas'); flat.width = w; flat.height = h; const g = flat.getContext('2d')!
	return { view: flat, stop: () => {}, paint: (l) => { const k = (h * l.zoom) / (H * 1.16), x = w / 2 - l.cam * k, y = h / 2 - H * 0.515 * k; g.fillStyle = '#15101a'; g.fillRect(0, 0, w, h); g.fillStyle = INKS[0]; g.fillRect(x, y, strip.width * k, H * k); const f = Math.max(1, Math.min(strip.width, l.front)); g.drawImage(strip, 0, 0, f, H, x, y, f * k, H * k) } }
}
