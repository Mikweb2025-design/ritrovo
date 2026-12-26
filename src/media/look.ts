import { SKIES } from '../air'
import { asset } from '../nc'
import { pixels } from '../pixels'
import { COPY, frameFor, MATTE, MERGE, NEAR, TH, tidy, TW, WHOLE, type Box } from './cut'

/**
 * What the camera shows: another place behind the person, softer light, a filter. All of it happens in this browser,
 * before the picture leaves it. Until the outline of the person is known, only the background is sent, never the real room.
 */
export const BACKS = ['none', 'soft', 'blur', 'studio', 'shelves', 'loft', 'winter', 'dusk', 'aurora', 'sea', 'cosmos', 'rain', 'forest', 'beach', 'skyline', 'orbit', 'office', 'evening', 'plaster', 'reception', 'meeting', 'lounge', 'bookwall', 'brick', 'podcast', 'garden', 'stage', 'slate', 'gallery', 'news', 'panelled', 'clinic', 'alps', 'hall', 'chamber', 'own'] as const
export type Back = typeof BACKS[number]
export const FILTERS = ['none', 'warm', 'cool', 'mono', 'film', 'dream', 'comic', 'neon', 'vintage', 'sketch', 'paint', 'pop', 'pixel', 'vhs', 'holo', 'heat'] as const
export type Filter = typeof FILTERS[number]
/** Things in the air: small ones behind the person, big ones in front. */
export const AIRS = ['none', 'snow', 'gold', 'hearts', 'petals', 'fireflies', 'bubbles'] as const
export type Airy = typeof AIRS[number]
/** `power`: how strong the filter is, 0 to 1. */
export interface Look { back: Back, filter: Filter, light: boolean, aura: boolean, air: Airy, power: number }
const PLAIN: Look = { back: 'none', filter: 'none', light: false, aura: false, air: 'none', power: 1 }
const PLACES: Back[] = ['dusk', 'aurora', 'sea', 'cosmos', 'rain', 'studio', 'shelves', 'winter', 'loft', 'forest', 'beach', 'skyline', 'orbit']
/** Rooms that stand still, built and rendered for this app (tests/store/places.py). */
export const WORK: Back[] = ['office', 'evening', 'alps', 'plaster', 'slate', 'reception', 'meeting', 'lounge', 'panelled', 'bookwall', 'gallery', 'clinic', 'brick', 'garden', 'podcast', 'news', 'stage'], KNIGHTS: Back[] = ['hall', 'chamber'], NATURE = PLACES
const isRoom = (b: Back) => WORK.includes(b) || KNIGHTS.includes(b)
export const roomPicture = (b: Back, small = false) => asset(`img/places/${b}${small ? '-s' : ''}.jpg`)
/** Where the sign hangs in the reception: x, y, width and height as parts of the picture. */
const SIGN = [0.664, 0.262, 0.280, 0.258]
let logo: Promise<HTMLImageElement | null> | null = null
/** The logo this Nextcloud was given by its administrator. */
const ownLogo = () => logo ??= new Promise((done) => {
	let u = ''
	try { u = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob((document.getElementById('initial-state-core-capabilities') as HTMLInputElement).value), (c) => c.charCodeAt(0)))).theming?.logo ?? '' } catch { /* no theming */ }
	if (!u || u.includes('/core/img/')) return done(null) // the one every Nextcloud comes with says nothing about anybody
	const a = new URL(u, location.href), at = a.pathname + a.search, i = new Image()
	i.onerror = () => done(null)
	i.onload = async () => {
		if (i.naturalWidth && i.naturalHeight) return done(i)
		try { // a drawing that does not say how large it is; some browsers can not paint those
			const d = new DOMParser().parseFromString(await (await fetch(at)).text(), 'image/svg+xml').documentElement, b = (d.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
			if (!(b[2] > 0 && b[3] > 0)) return done(null)
			d.setAttribute('width', '800'); d.setAttribute('height', String(800 * b[3] / b[2]))
			const k = new Image(); k.onload = () => done(k); k.onerror = () => done(null); k.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(d))
		} catch { done(null) }
	}
	i.src = at
})
/** People see themselves as in a mirror. With a logo behind them they would read it backwards, so then they do not. */
const signs = new Set<unknown>()
const readable = (who: unknown, on: boolean) => { on ? signs.add(who) : signs.delete(who); document.documentElement.toggleAttribute('data-rtv-sign', signs.size > 0) }
/** Puts the logo on the wall. A dark one becomes light, so it can be read on the dark panel. */
export async function signed(room: HTMLImageElement): Promise<HTMLCanvasElement> {
	const c = document.createElement('canvas'); c.width = room.width; c.height = room.height
	const g = c.getContext('2d')!; g.drawImage(room, 0, 0)
	const l = await ownLogo(); if (!l) return c
	try {
		const [x, y, w, h] = [SIGN[0] * c.width, SIGN[1] * c.height, SIGN[2] * c.width, SIGN[3] * c.height], k = Math.min(w * 0.70 / l.width, h * 0.56 / l.height), W = Math.max(1, Math.round(l.width * k)), H = Math.max(1, Math.round(l.height * k))
		const s = document.createElement('canvas'); s.width = W; s.height = H; const q = s.getContext('2d', { willReadFrequently: true })!; q.imageSmoothingQuality = 'high'; q.drawImage(l, 0, 0, W, H)
		const d = q.getImageData(0, 0, W, H).data; let sum = 0, n = 0
		for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 128) { sum += (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) / 255; n++ }
		const plate = n > W * H * 0.97 // a picture without transparency hangs there as it is
		if (!plate && n && sum / n < 0.42) { q.globalCompositeOperation = 'source-in'; q.fillStyle = '#fff3e0'; q.fillRect(0, 0, W, H) }
		const X = x + (w - W) / 2, Y = y + (h - H) / 2; g.imageSmoothingQuality = 'high'
		g.filter = 'blur(0.6px)'; g.shadowColor = plate ? '#0009' : '#ffd9a0aa'; g.shadowBlur = plate ? 8 : 16; g.shadowOffsetY = plate ? 3 : 0; g.globalAlpha = 0.95; g.drawImage(s, X, Y)
	} catch { /* a logo that may not be read: the wall stays empty */ }
	return c
}
const moves = (b: Back) => PLACES.includes(b)
export const isPlace = (b: unknown): b is Back => moves(b as Back) || isRoom(b as Back)

/** What was chosen last holds even where nothing can be stored: a background must never quietly turn into the real room. */
let current: Look | null = null
export const loadLook = (): Look => {
	if (current) return current
	try {
		const l = { ...PLAIN, ...JSON.parse(localStorage.getItem('roundtable.look') ?? '{}') }
		return { back: !BACKS.includes(l.back) || (l.back === 'own' && !ownPicture()) ? 'blur' : l.back, filter: FILTERS.includes(l.filter) ? l.filter : 'none', light: !!l.light, aura: !!l.aura, air: AIRS.includes(l.air) ? l.air : 'none', power: l.power >= 0 && l.power <= 1 ? +l.power : 1 }
	} catch { return PLAIN }
}
export const saveLook = (l: Look) => { current = l; try { localStorage.setItem('roundtable.look', JSON.stringify(l)) } catch { /* private window */ } }
let kept = ''
export const ownPicture = () => { try { return localStorage.getItem('roundtable.picture') || kept } catch { return kept } }
/** The picture stays on this computer, made small enough to be kept. */
export async function keepPicture(f: Blob) {
	const b = await pixels(f), c = document.createElement('canvas'), k = Math.max(1280 / b.width, 720 / b.height)
	c.width = 1280; c.height = 720
	c.getContext('2d')!.drawImage(b, (1280 - b.width * k) / 2, (720 - b.height * k) / 2, b.width * k, b.height * k)
	kept = c.toDataURL('image/jpeg', 0.82)
	try { localStorage.setItem('roundtable.picture', kept) } catch { /* only for now, then */ }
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
vec3 forest(vec2 uv, vec2 q) {
	vec3 c = mix(vec3(.62, .78, .58), vec3(.20, .36, .24), uv.y);
	c += vec3(1., .92, .55) * exp(-dot(q - vec2(1.15, .12), q - vec2(1.15, .12)) * 3.) * .6;
	for (int i = 0; i < 4; i++) {
		float k = float(i), z = 9. - k * 1.9, gx = q.x * z + k * 7.7, id = floor(gx), g = fract(gx) - .5, h = hash(vec2(id, k + 2.));
		float x = g - (h - .5) * .5 + (noise(vec2(uv.y * 3. + h * 9., id)) - .5) * .12, w = (.045 + .05 * h) * (1. + k * .32) * (1. + .5 * smoothstep(.6, 1., uv.y));
		vec3 bark = mix(vec3(.34, .48, .36), vec3(.075, .10, .065), k / 3.) * (.8 + .5 * noise(vec2(q.x * 60., uv.y * 7.)));
		c = mix(c, bark + vec3(.25, .22, .08) * smoothstep(0., w, x) * (1. - k * .2), smoothstep(w, w - .02, abs(x)) * step(.22, h));
		float leaf = fbm(q * (5. + k * 1.6) + vec2(sin(time * .25 + k) * .05, k * 11.));
		c = mix(c, mix(vec3(.45, .66, .28), vec3(.07, .20, .08), k / 3.) * (.6 + leaf), smoothstep(.02, .10, leaf - .36 - uv.y * 1.1 + k * .04));
	}
	float a = atan(q.x - 1.2, uv.y + .35), ray = noise(vec2(a * 14., time * .10)) * noise(vec2(a * 31. + 3., time * .16));
	c += vec3(1., .90, .55) * ray * ray * 1.6 * exp(-uv.y * 1.3);
	float fern = uv.y - .86 - .05 * noise(vec2(q.x * 9., 1.)) - .03 * noise(vec2(q.x * 40., 4.)); c = mix(c, vec3(.05, .15, .06) * (1. + 1.2 * noise(q * 26.)), smoothstep(0., .02, fern));
	return c;
}
vec3 beach(vec2 uv, vec2 q) {
	float sea_ = .56; vec2 s = vec2(1.28, .50); vec3 warm = vec3(1., .62, .34);
	vec3 c = mix(vec3(.25, .30, .58), mix(vec3(.95, .50, .46), vec3(1., .80, .52), smoothstep(.30, .56, uv.y)), smoothstep(0., .45, uv.y));
	float cl = fbm(vec2(q.x * 1.5 + time * .008, uv.y * 7.)); c = mix(c, vec3(1., .74, .62), smoothstep(.5, .75, cl) * .55 * step(uv.y, sea_));
	float d = length(q - s); c += vec3(1., .85, .55) * (smoothstep(.085, .078, d) + exp(-d * d * 9.) * .45);
	if (uv.y > sea_) {
		float e = (uv.y - sea_) / (1. - sea_), wave = noise(vec2(q.x * (16. - 11. * e), e * 60. - time * 1.1)), gx = (q.x - s.x) / (.06 + e * .32), glit = exp(-gx * gx);
		c = mix(vec3(.80, .50, .46), vec3(.08, .27, .38), smoothstep(0., .7, e)) * (.78 + .35 * wave) + warm * glit * smoothstep(.52, .85, wave) * 1.1;
		float shore = .70 + .035 * sin(q.x * 2.2 + 1.) + .022 * sin(time * .5 + q.x * 1.3), sand = smoothstep(shore, shore + .012, e);
		c = mix(c, vec3(1., .95, .9), smoothstep(.05, 0., abs(e - shore)) * (.45 + .5 * noise(vec2(q.x * 30., time * .4))));
		c = mix(c, vec3(.74, .55, .42) * (.86 + .22 * noise(q * 80.)) * (1. - .25 * smoothstep(shore + .12, shore, e)), sand);
	}
	for (int i = 0; i < 7; i++) { float k = float(i), a = -2.6 + k * .42 + sin(time * .5 + k) * .03; vec2 r = q - vec2(.06, .20); r = mat2(cos(a), -sin(a), sin(a), cos(a)) * r; float t = r.x / .46, y = r.y - t * t * .16; c = mix(c, vec3(.09, .12, .10), smoothstep(.007, 0., abs(y) - .032 * sin(clamp(t, 0., 1.) * 3.14) * (.6 + .4 * step(.35, fract(t * 22.)))) * step(0., t) * step(t, 1.)); }
	float tr = abs(q.x - .06 + (uv.y - .2) * .10 + sin(uv.y * 3.) * .02) - .014 - uv.y * .008; c = mix(c, vec3(.11, .09, .08), smoothstep(.004, 0., tr) * step(.19, uv.y) * step(uv.y, .93));
	return c;
}
vec3 skyline(vec2 uv, vec2 q) {
	vec3 c = mix(vec3(.025, .03, .10), vec3(.34, .17, .34), pow(uv.y, 1.6)) + stars(q, 30.) * vec3(.7, .8, 1.) * (1. - uv.y) * .8;
	for (int i = 0; i < 4; i++) {
		float k = float(i), z = 8.5 - k * 1.5, gx = q.x * z + k * 3.1, id = floor(gx), g = fract(gx), h = hash(vec2(id, k)), top = .68 - .44 * h * h - .10 * hash(vec2(id, 7.)) + k * .085;
		float in_ = step(top, uv.y) * step(.03, g) * step(g, .97); vec3 wall = mix(vec3(.17, .12, .25), vec3(.030, .032, .075), k / 3.);
		vec2 w = vec2(g * 7., (uv.y - top) * (46. - k * 7.)), wi = floor(w), wf = fract(w); float on = step(.56, hash(wi + vec2(id * 13., k * 29.) + floor(time * .05 + hash(wi) * 9.))), pane = step(.2, wf.x) * step(wf.x, .8) * step(.25, wf.y) * step(wf.y, .8);
		vec3 lamp = hash(wi + id) < .7 ? vec3(1., .74, .38) : vec3(.55, .78, 1.);
		c = mix(c, wall + lamp * on * pane * (.35 + .20 * k), in_);
		c += vec3(1., .15, .12) * smoothstep(.013, .0, length(vec2((g - .5) / z, uv.y - top + .008))) * step(.72, h) * (.5 + .5 * sin(time * 2. + h * 30.));
	}
	return c + vec3(.95, .40, .30) * .10 * smoothstep(.55, 1., uv.y);
}
vec3 orbit(vec2 uv, vec2 q) {
	vec3 c = vec3(.004, .006, .016) + vec3(.9, .94, 1.) * (stars(q, 40.) + .6 * stars(q + 5., 75.));
	vec2 e = q - vec2(1.05, 2.02); float d = length(e), R = 1.45;
	if (d < R) {
		vec3 n = vec3(e / R, sqrt(max(0., 1. - d * d / (R * R)))); vec2 m = vec2(atan(n.x, n.z) * 2.2 + time * .010, n.y * 2.6);
		float land = smoothstep(.50, .56, fbm(m * 2.3 + 3.)), cl = smoothstep(.50, .78, fbm(m * 4. + vec2(time * .006, 2.) + fbm(m * 7.))), day = clamp(dot(n, normalize(vec3(.55, -.75, .35))) * 1.5 + .12, 0., 1.);
		vec3 g = mix(vec3(.03, .16, .42), mix(vec3(.15, .33, .14), vec3(.52, .42, .25), noise(m * 9.)), land); g = mix(g, vec3(.95), cl * .85) * (.04 + day);
		g += vec3(1., .75, .35) * land * (1. - cl) * smoothstep(.22, 0., day) * smoothstep(.62, .85, noise(m * 60.)) * .9; c = g + vec3(.25, .55, 1.) * pow(1. - n.z, 3.) * (.25 + day);
	} else c += vec3(.25, .55, 1.) * exp(-(d - R) * 26.) * .85;
	vec2 w = abs(uv - vec2(.5, .48)) - vec2(.455, .435); float fr = length(max(w + .06, 0.)) - .06, rib = abs(uv.x - .66) - .010;
	vec3 metal = vec3(.17, .19, .23) * (.75 + .4 * uv.y) + .05 * smoothstep(.012, 0., abs(fr - .02)); c = mix(c, metal, max(smoothstep(-.002, .002, fr), smoothstep(.002, -.002, rib)));
	vec2 b = vec2(fract(uv.x * 16.) - .5, (uv.y < .5 ? uv.y - .018 : uv.y - .965) * 9.); return c + .10 * smoothstep(.09, .06, length(b));
}
void main() {
	vec2 uv = gl_FragCoord.xy / res.xy, at = vec2(uv.x + (world == 0 ? 0. : shift), uv.y), q = vec2(at.x * res.x / res.y, uv.y);
	vec3 c = world < 5 ? sky(at) : world == 5 ? studio(uv, vec2(uv.x * res.x / res.y, uv.y)) : world == 6 ? shelves(uv, q) : world == 7 ? winter(uv, q) : world == 8 ? loft(uv, vec2(uv.x * res.x / res.y, uv.y)) : world == 9 ? forest(uv, q) : world == 10 ? beach(uv, vec2(uv.x * res.x / res.y, uv.y)) : world == 11 ? skyline(uv, q) : orbit(uv, vec2(uv.x * res.x / res.y, uv.y));
	o = vec4(world < 5 ? c / (1. + .22 * max(c - .55, 0.) * 4.) : c, 1.);
}`

/** A blur that leaves the person out, otherwise their colours would glow around them. */
const BLUR = `#version 300 es
precision highp float;
uniform sampler2D a, mask; uniform vec2 size, dir; uniform int first; out vec4 o;
void main() {
	vec2 uv = gl_FragCoord.xy / size; vec4 s = vec4(0.);
	for (int i = -7; i <= 7; i++) { float k = float(i); vec2 u = uv + dir * k / size; vec4 c = texture(a, u); float w = exp(-k * k / 24.) * ((first == 1 ? smoothstep(.5, .05, texture(mask, u).a) : c.a) + .004); s += vec4(c.rgb * w, w); }
	o = vec4(s.rgb / s.a, clamp(s.a / 8.6, 0., 1.));
}`

const FINAL = `#version 300 es
precision highp float;
uniform sampler2D cam, mask, back, soft; uniform vec2 size; uniform float gain, time, voice, power, fire; uniform vec3 ambL, ambR; uniform int cut, filt, light, airy; out vec4 o;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }
vec3 lit(vec3 c) { return light == 1 ? mix(vec3(lum(pow(c, vec3(1. / gain)))), pow(c, vec3(1. / gain)), 1.06) * vec3(1.02, 1., .975) : c; }
/** The finished picture at another point. Filters that look around use this one, so they never find the real room. */
vec3 at(vec2 u) { vec3 c = lit(texture(cam, u).rgb); return cut == 1 ? mix(texture(back, u).rgb, c, smoothstep(.45, .8, texture(mask, u).a)) : c; }
vec3 hue(float h) { return clamp(abs(fract(h + vec3(0., .667, .333)) * 6. - 3.) - 1., 0., 1.); }
/** One layer of things in the air; the last value says how much it covers. */
vec4 drift(vec2 q, float z, float speed, float seed, float often) {
	float up = airy == 3 || airy == 5 || airy == 6 ? 1. : -1.; vec2 g = vec2(q.x + sin(time * .5 + seed + q.y * 2.) * .05, q.y + up * time * speed) * z, id = floor(g), f = fract(g) - .5; float h = hash(id + seed);
	if (h > often) return vec4(0.);
	h /= often; vec2 d = f - (vec2(hash(id + seed + 2.), hash(id + seed + 5.)) - .5) * .5; float l = length(d), tw = .5 + .5 * sin(time * (1. + h * 2.) + h * 40.), r = .10 + .08 * h;
	if (airy == 1) return vec4(1., 1., 1., smoothstep(r, r * .25, l) * .92);
	if (airy == 2) { float st = exp(-abs(d.x * d.y) * 2600.) * smoothstep(.24, .0, l) + smoothstep(.05, .0, l); return vec4(vec3(1., .80, .38) * (1. + st * .4), min(1., st) * tw); }
	if (airy == 3) { vec2 p = vec2(d.x, -d.y + .02) / r * .95; float a = dot(p, p) - 1.; return vec4(mix(vec3(1., .25, .36), vec3(1., .55, .66), h) + .25 * smoothstep(.5, 0., length(p - vec2(-.45, .45))), smoothstep(.06, -.06, a * a * a - p.x * p.x * p.y * p.y * p.y) * .92); }
	if (airy == 4) { float a = time * (.6 + h) + h * 30.; vec2 p = mat2(cos(a), -sin(a), sin(a), cos(a)) * d; p.y /= .35 + .3 * abs(sin(a * 1.3)); return vec4(mix(vec3(1., .72, .80), vec3(1., .90, .93), h), smoothstep(r, r * .8, length(p)) * .92); }
	if (airy == 5) return vec4(.85, 1., .42, (exp(-l * l * 160.) * .9 + exp(-l * l * 22.) * .28 * smoothstep(.5, .3, l)) * tw);
	float ring = smoothstep(r * 1.25, r * 1.15, l) * smoothstep(r * .8, r * 1.2, l); return vec4(.6 + .4 * hue(h + d.x * 2. + time * .1), ring * .75 + smoothstep(.03, .0, length(d - vec2(-r, -r) * .5)) * .9);
}
vec3 fill(vec3 c, vec4 a) { return mix(c, a.rgb, clamp(a.a, 0., 1.)); }
void main() {
	vec2 uv = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size, px = 1. / size; vec3 c = cut == 1 ? texture(mask, uv).rgb : texture(cam, uv).rgb;
	if (light == 1) { // smooths skin, keeps edges
		vec3 s = c; float n = 1.;
		for (int i = 0; i < 8; i++) { float a = float(i) * .7854; vec3 t = texture(cam, uv + vec2(cos(a), sin(a)) * px * (i % 2 == 0 ? 5. : 2.5)).rgb; float w = exp(-dot(t - c, t - c) * 130.); s += t * w; n += w; }
		c = mix(c, s / n, .7);
	}
	c = lit(c); vec2 q = vec2(uv.x * size.x / size.y, uv.y);
	float seen = 1.; // filters that look at the camera again must not find the real room there
	if (cut == 1) {
		float m = texture(mask, uv).a; seen = smoothstep(.6, 1., m);
		vec3 b = texture(back, uv).rgb;
		// candles and the fire in the hearth never stand quite still
		if (fire > 0.) { float f = sin(time * 9.1 + sin(time * 4.7) * 2.3) * .6 + sin(time * 17.3 + uv.x * 40.) * .4; b *= 1. + fire * f * (.025 + .16 * smoothstep(.55, .95, b.r) * smoothstep(.12, .4, b.r - b.b)); }
		if (airy > 0) { b = fill(b, drift(q, 13., .045, 3., .5)); b = fill(b, drift(q, 8., .07, 17., .5)); }
		if (voice > .01) { float g = 0.; for (int i = 0; i < 12; i++) { float a = float(i) * .5236; g += texture(mask, uv + vec2(cos(a), sin(a) * 1.7) * (i % 2 == 0 ? .055 : .026)).a; } b += vec3(1., .74, .34) * pow(g / 12., 1.4) * voice * 1.5; }
		c = mix(b, c * mix(ambL, ambR, smoothstep(.25, .75, uv.x)) + b * m * (1. - m) * .5, m);
	}
	float l = lum(c); vec2 v = uv - .5; vec3 pure = c;
	if (filt == 1) c = mix(c, c * vec3(1.13, 1.01, .82) + vec3(.03, .012, 0.), .9);
	else if (filt == 2) c = mix(c, c * vec3(.88, 1., 1.16) + vec3(0., .012, .03), .9);
	else if (filt == 3) c = vec3(smoothstep(.02, .95, l));
	else if (filt == 4) { c = mix(vec3(l), c, .78); c = mix(vec3(.055, .045, .075), vec3(1., .955, .87), c); c *= 1. - dot(v, v) * .85; c += (hash(gl_FragCoord.xy + fract(time)) - .5) * .075; }
	else if (filt == 5) { vec3 g = vec3(0.); for (int i = 0; i < 12; i++) { float a = float(i) * 2.4, r = sqrt(float(i) + .5) * 5.5; vec2 u = uv + vec2(cos(a), sin(a)) * r * px; vec3 t = texture(cam, u).rgb; g += max(t - .35, 0.) * (cut == 1 ? smoothstep(.6, .9, texture(mask, u).a) : 1.); } c = 1. - (1. - c * .90) * (1. - g / 12. * vec3(.62, .44, .54)); c = mix(vec3(lum(c)), c, .92) + .015; }
	else if (filt == 8) { c = mix(vec3(l), c, .45); c = mix(vec3(.16, .09, .05), vec3(1., .92, .74), smoothstep(0., 1., c)); c *= 1. - pow(length(v) * 1.35, 3.) * .75; float scr = step(.9985, hash(vec2(floor(gl_FragCoord.x / 2.), floor(time * 9.)))); c += scr * .22 + (hash(gl_FragCoord.xy + fract(time * 3.)) - .5) * .06; }
	else if (filt == 9) { // pencil on paper
		vec2 e = px * 1.3; float a = lum(at(uv - e)), b = lum(at(uv + e)), d = lum(at(uv + vec2(e.x, -e.y))), f = lum(at(uv + vec2(-e.x, e.y))), k = length(vec2(b - a, d - f));
		vec2 g = gl_FragCoord.xy * 720. / size.y; float h1 = smoothstep(.25, .75, abs(fract((g.x + g.y) / 7.) - .5) * 2.), h2 = smoothstep(.25, .75, abs(fract((g.x - g.y) / 7.) - .5) * 2.), grain = hash(floor(g)) * .12;
		float ink = smoothstep(.03, .22, k) * .85 + (1. - h1) * smoothstep(.60, .25, l) * .42 + (1. - h2) * smoothstep(.38, .08, l) * .5; c = mix(vec3(.965, .945, .90) - grain * .4, vec3(.16, .17, .22), clamp(ink - grain, 0., 1.)); c = mix(c, c * (.55 + pure), .22);
	}
	else if (filt == 10) { // brush strokes: of four neighbourhoods the calmest one gives the colour
		vec3 best = c; float low = 9.; vec2 st = px * size.y / 720. * 2.;
		for (int k = 0; k < 4; k++) { vec2 dir = vec2(k % 2 == 0 ? 1. : -1., k < 2 ? 1. : -1.); vec3 m = vec3(0.), s = vec3(0.); for (int y = 0; y < 3; y++) for (int x = 0; x < 3; x++) { vec3 t = at(uv + vec2(x, y) * dir * st); m += t; s += t * t; } m /= 9.; s = abs(s / 9. - m * m); float va = s.r + s.g + s.b; if (va < low) { low = va; best = m; } }
		c = mix(vec3(lum(best)), best, 1.35); c = floor(c * 11. + .5) / 11. * .55 + c * .45; vec2 g = gl_FragCoord.xy * 720. / size.y; c *= .95 + .10 * hash(floor(vec2(g.x + g.y * .4, g.y - g.x * .4) / vec2(9., 2.)));
	}
	else if (filt == 11) { // screen print
		vec2 g = mat2(.8, -.6, .6, .8) * gl_FragCoord.xy * 720. / size.y / 7.; float dotted = length(fract(g) - .5); float t = l + (.33 - dotted) * .22; float side = step(.5, fract(time * .04)) ;
		vec3 dark = mix(vec3(.13, .10, .42), vec3(.30, .05, .32), side), mid = mix(vec3(.98, .28, .47), vec3(.10, .62, .74), side), hi = mix(vec3(1., .84, .28), vec3(1., .66, .74), side); c = t < .30 ? dark : t < .58 ? mid : t < .86 ? hi : vec3(1., .97, .90);
	}
	else if (filt == 12) { vec2 n = vec2(size.x / size.y, 1.) * 66., id = floor(uv * n), f = fract(uv * n) - .5; c = at((id + .5) / n); c = floor(c * 6. + .5) / 6.; c = mix(vec3(lum(c)), c, 1.35) * (1. - .28 * smoothstep(.36, .5, max(abs(f.x), abs(f.y)))); }
	else if (filt == 13) { // a worn tape
		float row = floor(uv.y * 240.), jerk = (hash(vec2(row, floor(time * 12.))) - .5) * .003, band = smoothstep(.05, 0., abs(fract(uv.y - time * .13) - .5)); vec2 u = uv + vec2(jerk + band * .018 * sin(uv.y * 240.), 0.);
		c = vec3(at(u + vec2(.0045, 0.)).r, at(u).g, at(u - vec2(.0045, 0.)).b); c = mix(vec3(lum(c)), c, 1.2) * vec3(1.06, .98, 1.04) + band * .10; c *= .90 + .10 * sin(uv.y * 240. * 6.283); c += (hash(gl_FragCoord.xy + fract(time * 7.)) - .5) * .09; c *= 1. - dot(v, v) * .5;
	}
	else if (filt == 14) { // a figure of light
		float jump = step(.97, hash(vec2(floor(time * 10.), floor(uv.y * 14.)))) * .02; vec2 u = uv + vec2(jump, 0.), e = px * 1.6; float a = lum(at(u - e)), b = lum(at(u + e)), k = abs(b - a), m = cut == 1 ? smoothstep(.45, .8, texture(mask, u).a) : 1.;
		vec3 light_ = vec3(.10, .75, 1.) * (lum(at(u)) * 1.05 + .06) + vec3(.55, 1., 1.) * smoothstep(.03, .25, k) * .8; light_ *= .78 + .22 * sin(uv.y * size.y * 1.4 * 720. / size.y - time * 9.); light_ *= .94 + .06 * sin(time * 31.);
		c = mix(cut == 1 ? pure * .8 : vec3(.01, .03, .07), (cut == 1 ? texture(back, u).rgb * .35 : vec3(.01, .03, .07)) + light_, m);
	}
	else if (filt == 15) { float t = clamp(l * 1.15, 0., 1.); c = t < .25 ? mix(vec3(.02, .0, .12), vec3(.30, .02, .55), t * 4.) : t < .5 ? mix(vec3(.30, .02, .55), vec3(.92, .15, .30), t * 4. - 1.) : t < .75 ? mix(vec3(.92, .15, .30), vec3(1., .68, .10), t * 4. - 2.) : mix(vec3(1., .68, .10), vec3(1., 1., .86), t * 4. - 3.); }
	else if (filt >= 6) {
		vec2 e = px * 1.4; float a = lum(texture(cam, uv - e).rgb), b = lum(texture(cam, uv + e).rgb), d = lum(texture(cam, uv + vec2(e.x, -e.y)).rgb), f = lum(texture(cam, uv + vec2(-e.x, e.y)).rgb), k = length(vec2(b - a, d - f)) * seen;
		if (filt == 6) { float q = floor(l * 5. + .5) / 5.; c = c / max(l, .04) * mix(l, q, .85); c = mix(vec3(lum(c)), c, 1.45); vec2 h = mat2(.7, -.7, .7, .7) * gl_FragCoord.xy / 5.; c -= (1. - smoothstep(.1, .3, length(fract(h) - .5) - .22 * (1. - l))) * .10 * step(l, .55); c *= 1. - smoothstep(.10, .24, k) * .85; }
		else c = c * .20 + vec3(.02, .01, .06) + mix(vec3(.15, .95, 1.), vec3(1., .25, .75), uv.x + .25 * sin(time * .6 + uv.y * 4.)) * smoothstep(.03, .26, k) * 1.5;
	}
	c = mix(pure, clamp(c, 0., 1.), power);
	if (airy > 0) { if (cut == 0) c = fill(c, drift(q, 9., .06, 17., .4)); c = fill(c, drift(q, 4.2, .11, 31., .30)); }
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

let queue: Promise<unknown> = Promise.resolve(), slow = 0
/** Its own drawing surface may have gone together with ours, and it would not say so: the next picture gets a new one. */
const renewSeg = () => { const was = seg; seg = null; slow = 0; if (was) queue = queue.then(() => was).then((x) => x?.close?.()).catch(() => {}) }
/** One picture after the other: there is one segmenter for the page, and an outline must never reach somebody else's picture. */
export const outline = (image: HTMLCanvasElement, use: (mask: CanvasImageSource) => void) => {
	const p = queue.then(async () => {
		const s = await segmenter()
		let late = false
		s.onResults((r: any) => { if (!late) use(r.segmentationMask) })
		await Promise.race([s.send({ image }), new Promise((_, no) => setTimeout(() => no(new Error('outline takes too long')), 4000))]).then(() => { slow = 0 }, (e) => { if (++slow > 2) renewSeg(); throw e }).finally(() => { late = true })
	})
	queue = p.catch(() => {})
	return p
}

/** Timers of a hidden window sleep, those of a worker do not: the picture goes on while one reads something else. */
export const ticker = (ms: number, fn: () => void) => {
	try {
		const u = URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' })), w = new Worker(u)
		w.onmessage = fn; URL.revokeObjectURL(u)
		return () => w.terminate()
	} catch { const i = window.setInterval(fn, ms); return () => clearInterval(i) }
}

const join = (a: Box, b: Box): Box => { const x = Math.min(a[0], b[0]), y = Math.min(a[1], b[1]); return [x, y, Math.max(a[0] + a[2], b[0] + b[2]) - x, Math.max(a[1] + a[3], b[1] + b[3]) - y] }
interface Target { f: WebGLFramebuffer, w: number, h: number }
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
	private probe = Object.assign(document.createElement('canvas'), { width: 16, height: 9 })
	private gl: WebGL2RenderingContext
	private progs: Record<string, { p: WebGLProgram, u: (n: string) => WebGLUniformLocation | null }> = {}
	private tex: Record<string, WebGLTexture> = {}
	private fbo: Record<string, Target> = {}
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
	/** Phones and small machines begin with a picture they can keep up with. */
	private top = matchMedia('(pointer: coarse)').matches || (navigator.hardwareConcurrency || 8) <= 4 ? 540 : 720
	/** How long the graphics card makes us wait for a picture, and how many were left out meanwhile. */
	private wait = 0
	private left = 0
	/** Height that is enough for the others; many direct connections are served with a smaller picture. */
	enough = 720
	private born = performance.now()
	private sceneAt = -1

	/** `quiet`: only gives samples of the filters and sends nothing. */
	constructor(public raw: MediaStreamTrack, private look: Look, quiet = false) {
		const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, desynchronized: false, powerPreference: 'high-performance' })
		if (!gl) throw new Error('no webgl')
		this.gl = gl
		const make = (frag: string) => {
			const p = gl.createProgram()!
			for (const [k, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as [number, string][]) { const s = gl.createShader(k)!; gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error('roundtable: look', gl.getShaderInfoLog(s)); gl.attachShader(p, s) }
			gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p)
			const known = new Map<string, WebGLUniformLocation | null>()
			return { p, u: (n: string) => { if (!known.has(n)) known.set(n, gl.getUniformLocation(p, n)); return known.get(n)! } }
		}
		this.progs = quiet ? { final: make(FINAL) } : { scene: make(SCENE), blur: make(BLUR), copy: make(COPY), merge: make(MERGE), near: make(NEAR), matte: make(MATTE), final: make(FINAL) }
		gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
		gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
		gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float')
		for (const n of ['cam', 'mask', 'own', 'fix', 'cut']) this.texture(n, 1, 1)
		for (const [n, w, h] of [['scene', 640, 360], ['b1', 320, 180], ['b2', 320, 180], ['trial', 160, 90], ['tiny', TW, TH]] as [string, number, number][]) this.target(n, w, h)
		// A phone takes the graphics away from a page in the background. Without this the others would see one picture for ever.
		this.canvas.addEventListener('webglcontextlost', () => { if (!this.over) { this.lost = true; renewSeg(); this.onLost() } })
		this.video.muted = true; this.video.playsInline = true; this.video.srcObject = new MediaStream([raw]); this.video.play().catch(() => {})
		const G = (window as any).MediaStreamTrackGenerator
		if (quiet) this.out = raw; else if (G) { const g = new G({ kind: 'video' }); this.writer = g.writable.getWriter(); this.out = g } else this.out = (this.canvas as any).captureStream(30).getVideoTracks()[0]
		if (quiet) { this.halt = () => {}; return }
		// Whoever stops the picture means the camera too, so its light goes off.
		const stop = this.out.stop.bind(this.out)
		this.out.stop = () => { stop(); this.close(); raw.stop() }
		raw.addEventListener('ended', () => { if (!this.over) this.out.stop() })
		this.set(look)
		this.halt = ticker(33, () => this.frame())
	}

	set(l: Look) {
		const was = this.look; this.look = l; this.sceneAt = -1
		if (l.back !== 'reception') readable(this, false)
		if (l.back !== this.hung) this.hung = ''
		if (l.back === 'own' || (isRoom(l.back) && !this.hung)) {
			const i = new Image(); i.onload = async () => {
				const pic = l.back === 'reception' ? await signed(i) : i
				if (this.over || this.look.back !== l.back) return
				const sign = l.back === 'reception' && !!(await ownLogo())
				if (this.over || this.look.back !== l.back) return
				readable(this, sign); this.hung = l.back
				const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex.own); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, pic as HTMLImageElement); this.measure(pic)
			}
			i.src = l.back === 'own' ? ownPicture() : roomPicture(l.back)
		}
		if (l.back === 'none') { this.setAway(false); this.forget() } else if (was.back === 'none' || !this.stats.masks) { this.told = false; this.maskAt = performance.now(); segmenter().catch((e) => { console.error('roundtable: background', e); this.told = true; this.onFail() }) }
	}

	/** The light of the room falls on the person, too: a little of its colour, from the left and from the right. */
	private amb = [1, 1, 1, 1, 1, 1]
	/** The room whose picture is loaded; changing a filter does not load it again. */
	private hung = ''
	private measure(pic: CanvasImageSource) {
		const c = document.createElement('canvas'); c.width = 16; c.height = 9; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(pic, 0, 0, 16, 9)
		const d = g.getImageData(0, 0, 16, 9).data
		this.amb = [0, 1].flatMap((side) => {
			const s = [0, 0, 0]; for (let y = 0; y < 9; y++) for (let x = 0; x < 8; x++) for (let k = 0; k < 3; k++) s[k] += d[(y * 16 + x + side * 8) * 4 + k] / 255 / 72
			const l = Math.max(0.03, s[0] * 0.299 + s[1] * 0.587 + s[2] * 0.114), bright = Math.min(1.04, Math.max(0.84, 0.80 + l * 0.45))
			return s.map((v) => bright * (1 + (Math.min(1.8, Math.max(0.4, v / l)) - 1) * 0.16))
		})
	}

	private texture(n: string, w: number, h: number) {
		const gl = this.gl, t = this.tex[n] ??= gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t)
		for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
		return t
	}
	/** Something to paint into; `also` is painted at the same time. */
	private target(n: string, w: number, h: number, also?: string) {
		const gl = this.gl, had = this.fbo[n]; if (had?.w === w && had.h === h) return
		const f = had?.f ?? gl.createFramebuffer()!, all = also ? [n, also] : [n], t = all.map((k) => this.texture(k, w, h)); gl.bindFramebuffer(gl.FRAMEBUFFER, f)
		t.forEach((x, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, x, 0)); gl.drawBuffers(t.map((_, i) => gl.COLOR_ATTACHMENT0 + i))
		gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); this.fbo[n] = { f, w, h }
	}

	/** Nobody is cut out until there is a new outline: everything that is left of the old ones goes. */
	private forget() {
		const gl = this.gl; this.steady = false; this.view = WHOLE; this.there = 0; this.reading = null; this.body.fill(0)
		gl.clearColor(0, 0, 0, 0); for (const n of ['line', 'last', 'cut']) if (this.fbo[n]) { gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo[n].f); gl.clear(gl.COLOR_BUFFER_BIT) }
		this.fixed.fill(0); this.mend()
	}
	private mend() { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.tex.fix); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, TW, TH, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.fixed) }

	/** The part of the picture the model is shown, and when it last saw all of it: somebody may have come in. */
	private view: Box = WHOLE
	private wideAt = 0
	/** The outlines so far can steady the next one. */
	private steady = false
	private fixed = new Uint8Array(TW * TH * 4)
	/** The small copy, and how much of the picture is person. */
	private body = new Uint8Array(TW * TH * 4)
	private there = 0
	private movedAt = 0
	private pack: WebGLBuffer | null = null
	private reading: { sync: WebGLSync, wide: boolean } | null = null
	/** A small copy of the outline comes back without waiting for the graphics card. */
	private ask(wide: boolean) {
		const gl = this.gl; if (this.reading) return
		this.pack ??= gl.createBuffer()
		gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo.tiny.f); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack); gl.bufferData(gl.PIXEL_PACK_BUFFER, TW * TH * 4, gl.STREAM_READ); gl.readPixels(0, 0, TW, TH, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
		const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); if (sync) this.reading = { sync, wide }
	}
	private answer() {
		const gl = this.gl, r = this.reading; if (!r) return
		const k = gl.clientWaitSync(r.sync, 0, 0); if (k !== gl.ALREADY_SIGNALED && k !== gl.CONDITION_SATISFIED) return
		this.reading = null; gl.deleteSync(r.sync)
		const a = new Uint8Array(TW * TH * 4), v = this.video; gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pack); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, a); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
		const box = tidy(a, r.wide ? new Uint8Array(a.length) : this.fixed)
		if (!r.wide) {
			this.mend(); let s = 0, n = 0; const b = this.body; this.body = a
			for (let i = 0; i < a.length; i += 4) { s += a[i + 3]; if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) + Math.abs(a[i + 3] - b[i + 3]) > 60) n++ }
			this.there = s / 255 / TW / TH; if (n > 24) this.movedAt = performance.now()
		}
		this.view = r.wide && box && this.view !== WHOLE ? frameFor(join(box, this.view), this.view, v.videoWidth / v.videoHeight) : frameFor(box, this.view, v.videoWidth / v.videoHeight)
	}

	private setAway(on: boolean) { this.gone = 0; if (on !== this.away) { this.away = on; this.onAway(on) } }

	/** Asks for the outline of the picture that was just taken. False: not now. */
	private cut() {
		const now = performance.now(), v = this.video, gl = this.gl
		// Whoever moves gets an outline for every picture, if the machine is quick enough. Whoever sits still does not need that many.
		if (this.busy || this.over || now - this.cutAt < (now - this.movedAt < 500 && this.stats.cut + this.stats.draw < 20 ? 25 : Math.min(400, Math.max(45, this.stats.cut * 1.6)))) return false
		this.busy = true; this.cutAt = now
		const wide = this.view !== WHOLE && now - this.wideAt > 2000, [x, y, w, h] = wide ? WHOLE : this.view, W = v.videoWidth, H = v.videoHeight, taken = this.taken; if (wide || this.view === WHOLE) this.wideAt = now
		const k = 448 / Math.max(W, H), lw = Math.round(W * k), lh = Math.round(H * k)
		for (const n of ['then', 'line', 'last']) this.target(n, lw, lh)
		this.paint('copy', this.fbo.then, { a: 'cam' }, (u) => gl.uniform2f(u('size'), lw, lh))
		this.small.getContext('2d')!.drawImage(v, x * W, y * H, w * W, h * H, 0, 0, 256, 144)
		outline(this.small, (m) => {
			if (this.over || this.look.back === 'none' || gl.isContextLost()) return
			gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.mask); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m as HTMLCanvasElement)
			if (wide) { this.paint('copy', this.fbo.tiny, { a: 'mask' }, (u) => gl.uniform2f(u('size'), TW, TH)); this.ask(true) } else {
				for (const o of [this.tex, this.fbo] as Record<string, any>[]) [o.line, o.last] = [o.last, o.line]
				this.paint('merge', this.fbo.line, { mask: 'mask', then: 'then', old: 'last' }, (u) => { gl.uniform2f(u('size'), lw, lh); gl.uniform4f(u('view'), x, y, w, h); gl.uniform1f(u('calm'), !this.steady ? -1 : performance.now() - this.movedAt < 500 ? 0.9 : 0.3) }); this.steady = true
				this.paint('copy', this.fbo.tiny, { a: 'line' }, (u) => gl.uniform2f(u('size'), TW, TH)); this.ask(false)
			}
			this.stats.masks++; this.maskAt = performance.now(); this.told = false
			if (this.stats.masks > 3) this.stats.cut += (performance.now() - now - this.stats.cut) * 0.2 // the first ones still set things up
			if (this.held && this.taken === taken) this.draw()
		}).catch(() => { this.cutAt = performance.now() + 1000 }).finally(() => { this.busy = false })
		return true
	}

	/** An old outline would become a window into the real room as soon as the person moves. */
	private expire() {
		const age = performance.now() - this.maskAt
		if (age > 1500 && this.stats.masks) { this.stats.masks = 0; this.forget() }
		if (age > 20000 && !this.told) { this.told = true; this.onFail() }
	}

	/** Once a second: is somebody there, and is there enough light? */
	private judge() {
		const g = this.probe.getContext('2d', { willReadFrequently: true })!
		g.drawImage(this.video, 0, 0, 16, 9)
		const d = g.getImageData(0, 0, 16, 9).data
		let l = 0, w = 0
		for (let i = 0; i < 144; i++) { const a = this.body[(((i >> 4) * 4 + 2) * TW + (i % 16) * 4 + 2) * 4 + 3] / 255, k = 0.15 + a; l += (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255 * k; w += k }
		const y = Math.max(0.04, l / w); this.gain += (Math.min(2.1, Math.max(1.05, Math.log(y) / Math.log(0.52))) - this.gain) * 0.35
		if (this.look.back === 'none' || this.stats.masks < 5) return
		if (this.there < 0.02) { if (++this.gone >= 4) this.setAway(true) } else this.setAway(false)
	}

	private paint(name: string, to: Target | null, bind: Record<string, string>, set: (u: (n: string) => WebGLUniformLocation | null) => void) {
		const gl = this.gl, { p, u } = this.progs[name]
		gl.bindFramebuffer(gl.FRAMEBUFFER, to?.f ?? null); gl.viewport(0, 0, to?.w ?? this.canvas.width, to?.h ?? this.canvas.height); gl.useProgram(p)
		Object.entries(bind).forEach(([k, v], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[v]); gl.uniform1i(u(k), i) })
		set(u); gl.drawArrays(gl.TRIANGLES, 0, 3)
	}

	private frame() {
		const v = this.video, gl = this.gl, l = this.look
		if (this.over || v.readyState < 2 || !v.videoWidth || gl.isContextLost()) return
		if (this.writer && (this.writer.desiredSize ?? 1) <= 0) return
		if (this.held) this.draw() // its outline did not come in time, the last one is close enough
		const now = performance.now()
		if (now - this.lookAt > 1000) { this.lookAt = now; this.judge() }
		gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.cam); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v)
		this.held = true; this.taken = now
		if (l.back === 'none') return this.draw()
		this.answer(); this.expire()
		// While somebody moves, a picture waits for its own outline, one round at most, so the room never shows beside them. Otherwise nothing waits.
		if (now - this.movedAt > 500) { this.draw(); this.cut() } else if (!this.cut() && this.stats.cut < 25) this.draw()
	}

	lost = false
	onLost: () => void = () => {}
	/** A picture was taken and is not shown yet. */
	private held = false
	private taken = 0
	private draw() {
		const v = this.video, gl = this.gl, l = this.look; this.held = false
		if (this.over || !v.videoWidth || gl.isContextLost()) return
		const t0 = performance.now(), time = (t0 - this.born) / 1000, k = Math.min(1, Math.min(this.top, this.enough) / v.videoHeight), W = Math.round(v.videoWidth * k / 2) * 2, H = Math.round(v.videoHeight * k / 2) * 2
		if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H }
		this.glow += (this.voice - this.glow) * (this.voice > this.glow ? 0.4 : 0.1)
		const back = this.behind()
		if (l.back !== 'none' && this.stats.masks) this.matte(W, H)
		if (moves(l.back)) {
			if (time - this.sceneAt > 0.09 || this.sceneAt < 0) { // slow places need no thirty pictures a second
				this.sceneAt = time
				this.paint('scene', this.fbo.scene, {}, (u) => { gl.uniform3f(u('res'), 640, 360, 1); gl.uniform1f(u('time'), time % 3600); gl.uniform1f(u('phase'), 0.6); gl.uniform1f(u('late'), 0); gl.uniform1f(u('loud'), 0.25 + Math.min(0.75, this.glow)); gl.uniform1f(u('shift'), this.shift); gl.uniform1i(u('world'), PLACES.indexOf(l.back)) })
			}
		} else if (l.back === 'soft' || l.back === 'blur') for (let i = 0; i < (l.back === 'blur' ? 3 : 1); i++) {
			this.paint('blur', this.fbo.b1, { a: i ? 'b2' : 'cam', mask: this.fbo.line ? 'line' : 'cut' }, (u) => { gl.uniform2f(u('size'), 320, 180); gl.uniform2f(u('dir'), 1 + i * 0.5, 0); gl.uniform1i(u('first'), i ? 0 : 1) })
			this.paint('blur', this.fbo.b2, { a: 'b1', mask: this.fbo.line ? 'line' : 'cut' }, (u) => { gl.uniform2f(u('size'), 320, 180); gl.uniform2f(u('dir'), 0, 1 + i * 0.5); gl.uniform1i(u('first'), 0) })
		}
		this.finish(null, W, H, l, back, time)
		if (this.writer) this.hand(new VideoFrame(this.canvas, { timestamp: Math.round(this.taken * 1000) }))
		this.stats.frames++; this.stats.draw += (performance.now() - t0 - this.stats.draw) * 0.05
		// A weak machine sends a smaller picture instead of a stuttering one.
		if (this.stats.frames % 90 === 0) {
			if (this.top > 360 && (this.stats.draw > 22 || (this.stats.frames > 180 && (this.wait > 28 || this.left > 25)))) { this.top = this.top === 720 ? 540 : 360; this.wait = 0 }
			this.left = 0
		}
	}

	/** The clean cut of this very picture: first the colours of person and room around every point, then point by point. */
	private matte(W = this.canvas.width, H = this.canvas.height) {
		const gl = this.gl, k = 256 / Math.max(W, H), w = Math.round(W * k), h = Math.round(H * k), line = this.fbo.line; if (!line) return
		this.target('f1', w, h, 'g1'); this.target('f2', w, h, 'g2'); this.target('cut', W, H)
		this.paint('near', this.fbo.f1, { a: 'line', b: 'line', cam: 'cam', fix: 'fix' }, (u) => { gl.uniform2f(u('size'), w, h); gl.uniform2f(u('dir'), 1, 0); gl.uniform1i(u('first'), 1) })
		this.paint('near', this.fbo.f2, { a: 'f1', b: 'g1', cam: 'cam', fix: 'fix' }, (u) => { gl.uniform2f(u('size'), w, h); gl.uniform2f(u('dir'), 0, 1); gl.uniform1i(u('first'), 0) })
		this.paint('matte', this.fbo.cut, { cam: 'cam', line: 'line', near: 'f2', room: 'g2', fix: 'fix' }, (u) => { gl.uniform2f(u('size'), W, H); gl.uniform2f(u('step_'), 1.1 / line.w, 1.1 / line.h) })
	}

	private finish(to: Target | null, W: number, H: number, l: Look, back: string, time: number) {
		const gl = this.gl
		this.paint('final', to, { cam: 'cam', mask: 'cut', back }, (u) => {
			gl.uniform2f(u('size'), W, H); gl.uniform1f(u('gain'), this.gain); gl.uniform1f(u('time'), time % 3600); gl.uniform1f(u('voice'), l.aura ? Math.min(1, this.glow * 1.6) : 0); gl.uniform1f(u('power'), l.power); const a = back === 'own' ? this.amb : [1, 1, 1, 1, 1, 1]; gl.uniform3f(u('ambL'), a[0], a[1], a[2]); gl.uniform3f(u('ambR'), a[3], a[4], a[5]); gl.uniform1f(u('fire'), KNIGHTS.includes(l.back) ? 1 : 0)
			gl.uniform1i(u('cut'), l.back === 'none' ? 0 : 1); gl.uniform1i(u('filt'), FILTERS.indexOf(l.filter)); gl.uniform1i(u('light'), l.light ? 1 : 0); gl.uniform1i(u('airy'), AIRS.indexOf(l.air))
		})
	}

	/** How one would look with this filter, small, for choosing. Behind another background the real room stays out of it. */
	sample(filter: Filter, to: HTMLCanvasElement) {
		const gl = this.gl, v = this.video
		if (this.over || v.readyState < 2 || !v.videoWidth || gl.isContextLost()) return false
		if (this.look.back !== 'none' && !this.stats.masks) return false
		gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex.cam); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, v)
		this.finish(this.fbo.trial, 160, 90, { ...this.look, filter, air: 'none', aura: false, power: 1 }, this.behind(), (performance.now() - this.born) / 1000)
		const px = new Uint8Array(160 * 90 * 4), img = new ImageData(160, 90); gl.readPixels(0, 0, 160, 90, gl.RGBA, gl.UNSIGNED_BYTE, px)
		for (let y = 0; y < 90; y++) img.data.set(px.subarray((89 - y) * 640, (90 - y) * 640), y * 640)
		to.width = 160; to.height = 90; to.getContext('2d')!.putImageData(img, 0, 0)
		return true
	}
	private behind() { return this.look.back === 'own' || isRoom(this.look.back) ? 'own' : moves(this.look.back) ? 'scene' : 'b2' }

	private bytes: Uint8Array[] = []
	private lent = false
	/**
	 * One copy out of the graphics card for everybody. Handed over as it is, each connection would fetch the picture
	 * for itself, and with a few people in the room that is more than a computer can do.
	 */
	private async hand(f: VideoFrame) {
		if (this.lent) { this.left++; f.close(); return }
		this.lent = true; const t0 = performance.now()
		try {
			const w = f.codedWidth, h = f.codedHeight, timestamp = f.timestamp, b = this.bytes.pop() ?? new Uint8Array(w * h * 4), data = b.length === w * h * 4 ? b : new Uint8Array(w * h * 4)
			const layout = await f.copyTo(data, { format: 'RGBA', layout: [{ offset: 0, stride: w * 4 }] } as any)
			const g = new VideoFrame(data, { format: 'RGBA', codedWidth: w, codedHeight: h, timestamp, layout })
			if (this.bytes.length < 2) this.bytes.push(data) // the frame has a copy of its own
			if (this.over) g.close(); else this.writer!.write(g).catch(() => g.close())
		} catch (e) { if (!this.over) console.warn('roundtable: picture', e) } finally { f.close(); this.lent = false; this.wait += (performance.now() - t0 - this.wait) * 0.05 }
	}

	close() { readable(this, false);
		if (this.over) return
		this.over = true; this.halt(); this.video.srcObject = null; this.writer?.close().catch(() => {})
		this.gl.getExtension('WEBGL_lose_context')?.loseContext()
	}
}

const made = new WeakMap<MediaStreamTrack, Dresser>()
export const dresser = (t: MediaStreamTrack | null | undefined) => (t ? made.get(t) : undefined)
/** Gives the track to show for this look: the camera itself, or a dressed picture of it. */
export function dress(t: MediaStreamTrack, l: Look): MediaStreamTrack {
	const d = made.get(t), plain = l.back === 'none' && l.filter === 'none' && !l.light && l.air === 'none'
	if (d) { if (!plain) { d.set(l); return t } d.close(); made.delete(t); return d.raw }
	if (plain) return t
	const x = new Dresser(t, l); made.set(x.out, x)
	return x.out
}
