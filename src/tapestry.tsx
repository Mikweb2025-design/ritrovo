import { bestVoice } from './voice'
import { useEffect, useRef, useState } from 'preact/hooks'
import { store } from './media/devices'
import { hueOf } from './logic'
import { day, locale, n, t } from './nc'
import type { RoomConn } from './room'
import type { Line, Moment, State } from './types'
import { Icon, Modal, attempt, toast } from './ui'
import { H, INKS, SCENE, loom, type Look } from './weave'

interface Past { startedAt: number, endedAt: number, lines: Line[], people?: string[] }
interface Scene { kind: 'open' | 'decision' | 'task' | 'question' | 'note' | 'end', text: string, by: string, who: string[] }
const [LINEN, INK, RED, GOLD, BLUE, GREEN, PLUM, SUN, WOOD, SKIN, MIST, CLAY, WINE] = INKS, COATS = [RED, BLUE, GREEN, PLUM, GOLD, CLAY], HAIR = [WOOD, INK, GOLD, CLAY]
type G = CanvasRenderingContext2D
/** Everybody wears one colour through the whole story, and nobody the same as somebody else while there are enough. */
let dressed: string[] = []
const coat = (name: string) => { const i = dressed.indexOf(name); return COATS[(i < 0 ? hueOf(name) : i) % 6] }, shape = (g: G, fill: string, d: string, line = 5) => { const p = new Path2D(d); g.fillStyle = fill; g.fill(p); if (line) { g.strokeStyle = INK; g.lineWidth = line; g.stroke(p) } }
const limb = (g: G, c: string, w: number, ...p: number[]) => { for (const [s, k] of [[INK, w + 9], [c, w]] as const) { g.strokeStyle = s; g.lineWidth = k; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke() } }

/** Somebody of the time: `arm` is where the hand is, seen from the shoulder. */
function person(g: G, x: number, y: number, name: string, o: { k?: number, face?: 1 | -1, arm?: [number, number], other?: [number, number], crown?: boolean, sit?: boolean } = {}) {
	const c = coat(name), h = HAIR[(hueOf(name + 'h') + name.length) % 4]
	g.save(); g.translate(x, y); g.scale((o.k ?? 1) * (o.face ?? 1), o.k ?? 1)
	if (!o.sit) { limb(g, MIST, 13, -14, -70, -17, -8); limb(g, MIST, 13, 14, -70, 20, -8); shape(g, INK, 'M-28 0h26v-9h-20ZM10 0h30l-6-9h-22Z', 0) }
	if (o.other) limb(g, c, 17, -20, -168, -20 + o.other[0], -168 + o.other[1])
	shape(g, c, 'M-26 -178Q0 -190 26 -178L42 -62Q0 -48 -42 -62Z'); shape(g, c === GOLD ? RED : SUN, 'M-32 -122Q0 -112 32 -122L34 -108Q0 -98 -34 -108Z', 3)
	shape(g, SKIN, 'M-8 -194h18v18h-18Z', 0); shape(g, SKIN, 'M-20 -216C-20 -250 26 -250 25 -216C25 -204 32 -206 25 -198C22 -182 -16 -182 -20 -216Z', 4)
	shape(g, h, 'M-23 -204C-34 -260 26 -262 27 -226C10 -236 -4 -230 -8 -204Z', 4); g.fillStyle = INK; g.fillRect(10, -220, 6, 7)
	if (o.crown) shape(g, SUN, 'M-24 -238L-28 -270L-12 -254L1 -276L14 -254L29 -270L26 -238Z', 4)
	if (o.arm) { const [a, b] = o.arm; limb(g, c, 17, 18, -168, 18 + a * 0.5 + 6, -168 + b * 0.5 + 10, 18 + a, -168 + b); g.fillStyle = SKIN; g.beginPath(); g.arc(18 + a, -168 + b, 10, 0, 7); g.fill() }
	g.restore()
}
function horse(g: G, x: number, y: number, c: string) {
	g.save(); g.translate(x, y)
	limb(g, c, 17, -88, -84, -122, -46, -150, -20); limb(g, c, 17, -70, -80, -58, -40, -84, -4); limb(g, c, 17, 78, -84, 118, -56, 112, -14); limb(g, c, 17, 62, -80, 70, -40, 48, -4)
	shape(g, c, 'M-104 -128C-90 -166 60 -150 84 -160C96 -196 120 -226 146 -232L152 -250L164 -230C190 -214 206 -194 200 -184C190 -174 170 -186 152 -184C138 -150 126 -110 96 -86C40 -66 -60 -66 -96 -84C-112 -98 -110 -114 -104 -128Z')
	shape(g, INK, 'M84 -164C92 -204 116 -236 142 -240C120 -214 114 -186 100 -156Z', 0); shape(g, INK, 'M-104 -128C-150 -136 -160 -92 -152 -58C-134 -80 -130 -98 -98 -106Z', 0); g.fillStyle = INK; g.fillRect(160, -216, 7, 7)
	shape(g, RED, 'M-30 -156L34 -156L44 -92L-38 -92Z', 4); shape(g, SUN, 'M-38 -104L42 -104L44 -92L-38 -92Z', 0); g.restore()
}
const tree = (g: G, x: number, y: number, k = 1) => { g.save(); g.translate(x, y); g.scale(k, k); limb(g, WOOD, 13, 0, 0, -6, -70, 6, -140); limb(g, WOOD, 8, -4, -80, -46, -120, -40, -160); limb(g, WOOD, 8, 0, -100, 44, -140, 34, -178); for (const [a, b, r] of [[-44, -172, 27], [38, -190, 25], [4, -168, 28], [-14, -212, 21]]) { g.fillStyle = INK; g.beginPath(); g.arc(a, b, r + 5, 0, 7); g.fill(); g.fillStyle = GREEN; g.beginPath(); g.arc(a, b, r, 0, 7); g.fill() } g.restore() }
const castle = (g: G, x: number, y: number, c: string) => { g.save(); g.translate(x, y); shape(g, c, 'M-86 0V-128h22v16h20v-16h22v16h44v-16h22v16h20v-16h22V0Z'); shape(g, MIST, 'M-104 0V-186h16v14h16v-14h16v14h14V0Z'); shape(g, MIST, 'M42 0V-186h16v14h16v-14h16v14h14V0Z'); shape(g, RED, 'M-108 -188L-75 -240L-40 -188Z'); shape(g, RED, 'M40 -188L73 -240L106 -188Z'); shape(g, INK, 'M-20 0V-46C-20 -78 20 -78 20 -46V0Z', 0); g.fillStyle = INK; for (const a of [-80, 66]) g.fillRect(a, -140, 12, 26); g.restore() }
const sword = (g: G, x: number, y: number, k: number, a = 0) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); shape(g, MIST, 'M-8 0V-104L0 -122L8 -104V0Z', 4); shape(g, SUN, 'M-32 0h64v11h-64Z', 4); shape(g, WOOD, 'M-6 11h12v26h-12Z', 4); shape(g, SUN, 'M-9 37h18v13h-18Z', 3); g.restore() }

const cloud = (g: G, x: number, y: number, k: number) => { g.save(); g.translate(x, y); g.scale(k, k); shape(g, MIST, 'M-62 20C-92 18 -84 -16 -54 -12C-48 -42 -4 -46 6 -20C30 -38 62 -18 52 2C76 6 72 22 54 20Z', 4); g.restore() }
const bird = (g: G, x: number, y: number) => { g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(x - 20, y - 8); g.quadraticCurveTo(x - 8, y - 16, x, y); g.quadraticCurveTo(x + 8, y - 16, x + 20, y - 8); g.stroke() }

function wrap(g: G, text: string, w: number, most: number) {
	const out: string[] = []; let line = ''
	// Writing without spaces, and very long words, are broken where the line ends.
	const words = text.split(/\s+/).flatMap((x) => { if (g.measureText(x).width <= w) return [x]; const o: string[] = []; let p = ''; for (const c of x) { if (p && g.measureText(p + c).width > w) { o.push(p); p = c } else p += c } return [...o, p] })
	for (const x of words) { if (line && g.measureText(line + ' ' + x).width > w) { out.push(line); line = x } else line = line ? line + ' ' + x : x }
	out.push(line); if (out.length > most) { out.length = most; out[most - 1] = out[most - 1].replace(/[\s,.;:]*\S{0,3}$/, ' …') }
	return out
}
const ground = 540
function letters(g: G, s: string, x: number, y: number, w: number, size: number, most: number, color: string = INK) {
	const font = (z: number) => { g.font = `750 ${z}px Bricolage, sans-serif` }
	let z = size, l: string[] = []; for (; z >= size * 0.66; z -= 3) { font(z); l = wrap(g, s, w, 9); if (l.length <= most) break }
	l = wrap(g, s, w, most); g.direction = /^[^\p{L}]*[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(s) ? 'rtl' : 'ltr'; g.fillStyle = color; g.textAlign = 'center'; l.forEach((q, i) => g.fillText(q, x, y + i * z * 1.12, w + 30)); return y + l.length * z * 1.12
}
/** First names where they are clear, otherwise the whole name. */
let known: string[] = []
const brief = (full: string) => { const a = full.includes(',') ? full.split(',')[1].trim() : full; return a.split(/\s+/).find((q) => q.length > 1 && !q.endsWith('.')) ?? full }
const short = (full: string) => { const b = brief(full); return known.some((k) => k !== full && brief(k) === b) ? full : b }
const tag = (g: G, name: string, x: number, w = 190) => name && letters(g, short(name), x, ground + 27, w, 27, 1, INK)

/** The whole meeting as one long drawing. */
function picture(scenes: Scene[], past: Past): HTMLCanvasElement {
	const c = document.createElement('canvas'); c.width = scenes.length * SCENE; c.height = H
	dressed = known = scenes[0].who
	const g = c.getContext('2d')!; g.lineJoin = g.lineCap = 'round'; g.fillStyle = LINEN; g.fillRect(0, 0, c.width, H)
	let seed = (past.startedAt % 2147483646) + 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
	// The borders with their small creatures.
	for (const y of [0, H - 58]) {
		g.fillStyle = BLUE; g.fillRect(0, y + 7, c.width, 6); g.fillRect(0, y + 49, c.width, 6)
		for (let x = 38, i = 0; x < c.width; x += 76, i++) { const k = COATS[Math.floor(rnd() * 6)]
			if (i % 3 === 0) shape(g, k, `M${x - 26} ${y + 38}C${x - 14} ${y + 16} ${x + 8} ${y + 20} ${x + 14} ${y + 28}L${x + 18} ${y + 18}L${x + 30} ${y + 24}L${x + 20} ${y + 29}C${x + 16} ${y + 44} ${x - 6} ${y + 46} ${x - 26} ${y + 38}Z`, 3)
			else if (i % 3 === 1) shape(g, k, `M${x} ${y + 16}L${x + 16} ${y + 31}L${x} ${y + 46}L${x - 16} ${y + 31}Z`, 3)
			else { g.strokeStyle = GREEN; g.lineWidth = 6; g.beginPath(); g.moveTo(x - 26, y + 44); g.bezierCurveTo(x - 10, y + 12, x + 8, y + 50, x + 24, y + 20); g.stroke(); g.fillStyle = RED; g.beginPath(); g.arc(x + 24, y + 22, 7, 0, 7); g.fill() } } }
	scenes.forEach((s, i) => {
		const x = i * SCENE, m = x + SCENE / 2, [a = '', b = ''] = s.who, any = a || 'z' + i
		g.save(); g.beginPath(); g.rect(x, 58, SCENE, H - 116); g.clip()
		g.strokeStyle = GREEN; g.lineWidth = 9; g.beginPath(); g.moveTo(x, ground); for (let q = 0; q <= SCENE; q += 43) g.lineTo(x + q, ground + (q % SCENE ? Math.sin(q * 0.031 + i) * 5 : 0)); g.stroke()
		if (s.kind === 'open') {
			letters(g, s.text, m, 136, 760, 66, 2, WINE); letters(g, s.by, m, 270, 700, 32, 1)
			const l = s.who.slice(0, 5); l.forEach((p, j) => { const q = m + (j - (l.length - 1) / 2) * 128; person(g, q, ground - 62, p, { k: 0.78, sit: true, face: q > m ? -1 : 1, crown: false }) })
			g.fillStyle = INK; g.beginPath(); g.ellipse(m, ground - 62, 348, 58, 0, 0, 7); g.fill(); g.fillStyle = WOOD; g.beginPath(); g.ellipse(m, ground - 66, 340, 51, 0, 0, 7); g.fill(); g.strokeStyle = SUN; g.lineWidth = 7; g.beginPath(); g.ellipse(m, ground - 66, 300, 40, 0, 0, 7); g.stroke(); sword(g, m + 48, ground - 66, 0.9, -Math.PI / 2)
		} else if (s.kind === 'end') {
			letters(g, s.text, m, 142, 740, 58, 2, WINE); g.fillStyle = INK; g.beginPath(); g.arc(m, 292, 48, 0, 7); g.fill(); g.fillStyle = SUN; g.beginPath(); g.arc(m, 292, 42, 0, 7); g.fill(); g.strokeStyle = SUN; g.lineWidth = 8; for (let q = 0; q < 12; q++) { const w = (q * Math.PI) / 6; g.beginPath(); g.moveTo(m + Math.cos(w) * 60, 292 + Math.sin(w) * 60); g.lineTo(m + Math.cos(w) * 78, 292 + Math.sin(w) * 78); g.stroke() }
			const l = s.who.slice(0, 6), d = Math.min(150, 720 / Math.max(1, l.length)); l.forEach((p, j) => { const q = m + (j - (l.length - 1) / 2) * d, f = q > m ? -1 : 1; person(g, q, ground, p, { k: 0.72, face: f as 1 | -1, arm: [30, -70] }); tag(g, p, q, d - 12) })
		} else {
			g.font = '750 58px Bricolage, sans-serif'; const one = wrap(g, s.text, 780, 9).length < 3, under = one ? letters(g, s.text, m, 132, 780, 58, 2) : letters(g, s.text, m, 116, 800, 46, 4)
			if (under < 215) { cloud(g, x + 90 + rnd() * 80, 262, 0.9); cloud(g, x + 660 + rnd() * 70, 226, 0.75); for (let q = 0; q < 3; q++) bird(g, x + 210 + q * 52 + rnd() * 20, 232 + ((q * 37) % 50)) }
			if (s.kind === 'decision') { castle(g, x + 690, ground, GOLD); person(g, x + 330, ground, any, { k: 0.98, arm: [58, -46], crown: true, other: [-46, 40] }); sword(g, x + 405, ground - 214, 0.62, 0.12); person(g, x + 168, ground, b || any + 'x', { k: 0.86, arm: [48, -34] }); person(g, x + 505, ground, s.who[2] || any + 'yy', { k: 0.86, face: -1, arm: [40, -40] }); tag(g, a, x + 330); if (b) tag(g, b, x + 168, 150); if (s.who[2]) tag(g, s.who[2], x + 505, 150) }
			else if (s.kind === 'task') { tree(g, x + 116, ground, 0.95); horse(g, x + 420, ground, coat(any + 'horse') === RED ? WOOD : coat(any + 'horse')); person(g, x + 418, ground - 66, any, { k: 0.8, sit: true, arm: [60, -20] }); limb(g, WOOD, 7, x + 482, ground - 130, x + 482, under + 4); shape(g, coat(any), `M${x + 486} ${under + 8}h104l-22 26l22 26h-104Z`); castle(g, x + 744, ground, CLAY); tag(g, a, x + 420, 330) }
			else if (s.kind === 'question') { person(g, x + 250, ground, any, { arm: [22, -52], other: [-40, 50] }); g.font = '750 210px Bricolage, sans-serif'; g.textAlign = 'center'; g.fillStyle = PLUM; g.fillText('?', x + 440, ground - 34); person(g, x + 620, ground, b || any + 'q', { face: -1, arm: [40, -30], other: [-30, 60] }); tree(g, x + 770, ground, 0.9); tag(g, a, x + 250); if (b) tag(g, b, x + 620) }
			else { person(g, x + 300, ground, any, { arm: [96, 34] }); shape(g, WOOD, `M${x + 360} ${ground - 112}L${x + 520} ${ground - 146}L${x + 526} ${ground - 126}L${x + 372} ${ground - 92}Z`); limb(g, WOOD, 13, x + 446, ground - 112, x + 446, ground - 8); shape(g, SKIN, `M${x + 388} ${ground - 134}L${x + 500} ${ground - 160}L${x + 504} ${ground - 146}L${x + 392} ${ground - 118}Z`, 4); person(g, x + 640, ground, b || any + 'n', { face: -1, arm: [50, -20] }); tag(g, a, x + 300); if (b) tag(g, b, x + 640) }
		}
		g.restore()
	})
	return c
}

/** What is told: the most important things in the order in which they happened. */
function story(s: State, call: number, past: Past): Scene[] {
	const mine = s.moments.filter((m) => m.callId === call && !m.replaced), rank: Record<Moment['kind'], number> = { decision: 0, task: 1, question: 2, note: 3 }
	const voices = new Map<string, number>(); for (const l of past.lines) voices.set(l.name, (voices.get(l.name) ?? 0) + (l.seconds ?? 2))
	const people = [...new Set([...[...voices].sort((a, b) => b[1] - a[1]).map(([k]) => k), ...mine.flatMap((m) => [m.actor.startsWith('bot:') ? '' : m.name]), ...(past.people ?? [])])].filter(Boolean)
	const best = [...mine].sort((a, b) => rank[a.kind] - rank[b.kind] || a.at - b.at).slice(0, 6).sort((a, b) => a.at - b.at)
	const near = (at: number) => { const l = past.lines.filter((q) => q.at <= at + 5); return l[l.length - 1]?.name ?? '' }
	const cast = (i: number, first: string) => { const o = people.filter((p) => p !== first); return [first, ...o.slice(i % Math.max(1, o.length)), ...o.slice(0, i % Math.max(1, o.length))].slice(0, 3) }
	const body: Scene[] = best.map((m, i) => ({ kind: m.kind, text: m.body, by: m.assigneeName, who: cast(i, m.assigneeName || (m.actor.startsWith('bot:') ? near(m.at) : m.name)) }))
	// Nothing was written down: then what was said speaks for itself.
	if (!body.length) [...past.lines].sort((a, b) => b.body.length - a.body.length).slice(0, 4).sort((a, b) => a.at - b.at).forEach((l, i) => body.push({ kind: 'note', text: `“${l.body}”`, by: l.name, who: cast(i, l.name) }))
	const min = Math.max(1, Math.round((past.endedAt - past.startedAt) / 60)), all = people
	return [{ kind: 'open', text: s.room.name, by: day(past.startedAt), who: all }, ...body, { kind: 'end', text: n('One minute at the round table', '%n minutes at the round table', min), by: '', who: all }]
}

/** A lute, plucked note by note, over an open fifth and a frame drum. Written anew for every meeting, never the same twice. */
function minstrel(seconds: number, seed: number, out: AudioNode) {
	const c = out.context as AudioContext, rate = c.sampleRate, t0 = c.currentTime + 0.08, beat = 0.36, play: AudioScheduledSourceNode[] = [], pool = new Map<number, AudioBuffer>()
	const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, dorian = [0, 2, 3, 5, 7, 9, 10]
	const hz = (d: number) => 146.83 * 2 ** ((dorian[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7)) / 12)
	const string = (d: number) => { let b = pool.get(d); if (b) return b; const len = Math.floor(rate * 1.7), p = Math.round(rate / hz(d)); b = c.createBuffer(1, len, rate); const x = b.getChannelData(0); for (let i = 0; i < p; i++) x[i] = Math.random() * 2 - 1; for (let i = p; i < len; i++) x[i] = (x[i - p] + (x[i - p - 1] ?? 0)) * 0.4975; for (let i = 0; i < len; i++) x[i] *= Math.min(1, (len - i) / 9000); pool.set(d, b); return b }
	const soft = c.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 3600; soft.connect(out)
	const pluck = (d: number, at: number, v: number) => { const s = c.createBufferSource(), g = c.createGain(); s.buffer = string(d); g.gain.value = v; s.connect(g).connect(soft); s.start(at); play.push(s) }
	for (const [f, v] of [[73.42, 0.05], [110, 0.034], [146.83, 0.02]]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + 3); g.gain.setValueAtTime(v, t0 + seconds - 3); g.gain.linearRampToValueAtTime(0, t0 + seconds); o.connect(g).connect(soft); o.start(t0); o.stop(t0 + seconds); play.push(o) }
	const tune = Array.from({ length: 16 }, () => Math.floor(rnd() * 5)); let at = 7
	for (let i = 0; i * beat < seconds - 2.6; i++) {
		const when = t0 + i * beat, bar = i % 6, line = tune[i % 16] - 2 + (i % 32 > 15 ? (tune[(i * 5) % 16] > 2 ? 1 : 0) : 0)
		at = Math.max(4, Math.min(13, at + line)); if (bar === 0) at = [7, 9, 11, 7][Math.floor(i / 6) % 4]
		if (bar !== 1 || tune[i % 16] > 2) pluck(at, when, bar === 0 ? 0.42 : 0.27)
		if (bar === 0 || bar === 3) pluck([0, 3, 4, 0][Math.floor(i / 6) % 4], when, 0.3)
		if (i * beat > 4 && (bar === 0 || bar === 4)) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(bar ? 128 : 92, when); o.frequency.exponentialRampToValueAtTime(48, when + 0.16); g.gain.setValueAtTime(bar ? 0.1 : 0.2, when); g.gain.exponentialRampToValueAtTime(0.001, when + 0.26); o.connect(g).connect(out); o.start(when); o.stop(when + 0.3); play.push(o) }
	}
	for (const [d, k] of [[7, 0], [9, 0.09], [11, 0.18], [14, 0.27]]) pluck(d, t0 + seconds - 2.4 + k, 0.34)
	return () => play.forEach((x) => { try { x.stop() } catch { /* it was over already */ } })
}

const W = 1280, V = 720, FIRST = 4.6, LAST = 7
/** Longer sentences stay a little longer. */
const stay = (x: Scene) => Math.min(9, 4.7 + Math.max(0, x.text.length - 45) * 0.045)
const kindOfFilm = () => (window.MediaRecorder ? ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'].find((x) => MediaRecorder.isTypeSupported(x)) ?? '' : '')
const smooth = (x: number) => x * x * (3 - 2 * x)

/** The meeting as a tapestry that sews itself: to watch, and as a film to give to those who were not there. */
export function Tapestry({ conn, s, call, onClose }: { conn: RoomConn, s: State, call: number, onClose: () => void }) {
	const screen = useRef<HTMLCanvasElement>(null), bar = useRef<HTMLElement>(null), [state, setState] = useState<'wait' | 'ready' | 'play' | 'pause'>('wait'), [film, setFilm] = useState<Blob | null>(null), [busy, setBusy] = useState(false), [aloud, setAloud] = useState(false), [now, setNow] = useState('')
	const api = useRef<{ play: () => void, pause: () => void, resume: () => void, stop: () => void } | null>(null), loud = useRef(false); loud.current = aloud
	useEffect(() => {
		let gone = false, end = () => {}
		void attempt(async () => {
			let past = await conn.api<Past>('GET', `/calls/${call}/replay`); if (!past.endedAt) past = { ...past, endedAt: conn.now() }
			await document.fonts.load('750 40px Bricolage').catch(() => {})
			if (gone || !screen.current) return
			const scenes = story(s, call, past), strip = picture(scenes, past), web = loom(strip, W, V), g = screen.current.getContext('2d')!, begin = scenes.reduce<number[]>((o, x, i) => [...o, o[i] + (i === 0 ? FIRST : i === scenes.length - 1 ? LAST : stay(x))], [0]), total = begin[scenes.length]
			let raf = 0, at = 0, last = 0, on = false, spoken = -1, music = () => {}, rec: MediaRecorder | null = null, whole: MediaRecorder | null = null, read = false, heard = 0
			// A sound system of its own: stopping it must not silence a call that goes on in the small window.
			let box: AudioContext | null = null
			const look = (q: number): Look & { scene: number, fade: number } => {
				const i = Math.max(0, Math.min(scenes.length - 1, begin.findIndex((b) => b > q) - 1)), from = begin[i], len = begin[i + 1] - from, f = Math.min(1, (q - from) / len)
				const sew = Math.min(1, f / (i === scenes.length - 1 ? 0.42 : 0.62)), x = i * SCENE, front = x + SCENE * smooth(sew) + (sew >= 1 ? 60 : 0) - (i ? 0 : 50), prev = Math.max(0, i - 1) * SCENE + SCENE / 2
				const cam = prev + (x + SCENE / 2 - prev) * smooth(Math.min(1, f / 0.42)), back = i === scenes.length - 1 ? smooth(Math.max(0, Math.min(1, (f - 0.5) / 0.42))) : 0
				const zoom = (i ? 1.02 : 1.12 - 0.1 * smooth(f)) * (1 - back * 0.6)
				return { time: q, front, cam: cam + (strip.width / 2 - cam) * back * (scenes.length > 4 ? 0.35 : 1), zoom, glow: sew < 1 ? Math.min(1, sew * 12) * Math.min(1, (1 - sew) * 9) : 0, scene: i, fade: Math.min(1, q / 0.9, (total - q) / 1.1) }
			}
			const paint = (q: number) => {
				const l = look(q); web.paint(l); g.globalAlpha = 1; g.drawImage(web.view, 0, 0)
				if (l.fade < 1) { g.globalAlpha = 1 - Math.max(0, l.fade); g.fillStyle = '#0b0812'; g.fillRect(0, 0, W, V); g.globalAlpha = 1 }
				return l
			}
			const say = (i: number) => { spoken = i; const x = scenes[i]; setNow([x.text, x.kind === 'open' ? x.by : x.by && `— ${x.by}`].filter(Boolean).join(' ')); const v = window.speechSynthesis; if (loud.current && v) { read = true; const u = new SpeechSynthesisUtterance(x.text); u.lang = locale(); const best = bestVoice(u.lang.slice(0, 2).toLowerCase()); if (best) u.voice = best; u.rate = 1.04; v.speak(u) } }
			const frame = (ts: number) => {
				raf = 0; if (!on) return
				// The music leads and the picture follows, however slow the machine is.
				const c = box?.state === 'running' ? box.currentTime : 0
				at += c && heard ? Math.max(0, c - heard) : Math.min(0.1, (ts - last) / 1000); heard = c; last = ts
				const l = paint(Math.min(at, total - 0.02)); if (l.scene !== spoken) say(l.scene); bar.current?.style.setProperty('transform', `scaleX(${at / total})`)
				if (at >= total) { finish(true); return }
				raf = requestAnimationFrame(frame)
			}
			const finish = (all: boolean) => { on = false; cancelAnimationFrame(raf); music(); if (all) whole = rec; if (rec && rec.state !== 'inactive') rec.stop(); rec = null; const b = box; box = null; setTimeout(() => b?.close().catch(() => {}), 500); if (all) { paint(total - 1.6); setState('ready'); bar.current?.style.setProperty('transform', 'none') } }
			// Whoever hides the window stops the needle; picture and music go on together.
			const freeze = () => { if (!on) return; on = false; cancelAnimationFrame(raf); if (rec?.state === 'recording') rec.pause(); box?.suspend(); heard = 0; if (read) window.speechSynthesis.cancel(); setState('pause') }
			const go = () => { on = true; last = performance.now(); if (rec?.state === 'paused') rec.resume(); box?.resume(); setState('play'); raf = requestAnimationFrame(frame) }
			const hide = () => { if (document.hidden) freeze() }
			document.addEventListener('visibilitychange', hide)
			api.current = {
				play: () => {
					finish(false); at = 0; heard = 0; spoken = -1
					const type = kindOfFilm(); let sound: MediaStreamAudioDestinationNode | null = null
					try { box = new AudioContext(); const out = box.createGain(); out.gain.value = 0.9; out.connect(box.destination); sound = box.createMediaStreamDestination(); out.connect(sound); music = minstrel(total, (past.startedAt % 2147483646) + 1, out) } catch { music = () => {} /* a machine without sound */ }
					if (type && !filmed) try { const r = rec = new MediaRecorder(new MediaStream([...(screen.current as any).captureStream(30).getTracks(), ...(sound?.stream.getTracks() ?? [])]), { mimeType: type, videoBitsPerSecond: 4.5e6 }), bits: Blob[] = []; r.ondataavailable = (e) => { if (e.data.size) bits.push(e.data) }; r.onstop = () => { r.stream.getTracks().forEach((x) => x.stop()); if (whole === r && !gone && bits.length) { filmed = true; setFilm(new Blob(bits, { type: type.split(';')[0] })) } }; r.start(1000) } catch { rec = null; toast(t('This browser cannot keep it as a film.')) }
					go()
				},
				pause: freeze, resume: go, stop: () => finish(false),
			}
			let filmed = false
			end = () => { finish(false); if (read) window.speechSynthesis.cancel(); document.removeEventListener('visibilitychange', hide); web.stop() }
			paint(FIRST * 0.8); setState('ready')
		}).then((ok) => { if (!ok && !gone) onClose() })
		return () => { gone = true; end() }
	}, [call])
	const ext = film?.type.includes('mp4') ? 'mp4' : 'webm', name = `${t('Tapestry')} ${s.room.name}`
	const down = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(film!); a.download = `${name}.${ext}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 8000) }
	const share = async () => { setBusy(true); if (await attempt(() => store(conn, film!, name, ext))) { toast(t('The film is in the chat.')); onClose() } setBusy(false) }
	const press = () => { const a = api.current; if (a) state === 'play' ? a.pause() : state === 'pause' ? a.resume() : a.play() }
	return <Modal wide title={t('The tapestry of the meeting')} onClose={onClose}><div class="rtv-tap">
		<div class="pic"><canvas ref={screen} width={W} height={V} role="img" aria-label={t('The tapestry of the meeting')} onClick={press} />
			{state === 'wait' ? <div class="rtv-wait" aria-label={t('Loading')} /> : <button class={'big' + (state === 'play' ? ' on' : '')} aria-label={state === 'pause' ? t('Go on') : state === 'play' ? t('Pause') : t('Play')} onClick={press}><Icon name={state === 'play' ? 'pause' : 'play'} /></button>}<i class="bar" ref={bar} style="transform: scaleX(0)" /></div>
		<p class="now" aria-live="polite" dir="auto">{state === 'play' || state === 'pause' ? now : film ? t('The film is ready.') : t('What you decided is embroidered here, stitch by stitch. While it plays, it also becomes a film to keep.')}</p>
		<div class="acts">{'speechSynthesis' in window && <label class="chk"><input type="checkbox" checked={aloud} onChange={(e) => { setAloud(e.currentTarget.checked); if (!e.currentTarget.checked) speechSynthesis.cancel() }} />{t('Read aloud while watching')}</label>}<span />
			{kindOfFilm() && <><button class="rtv-btn" disabled={!film} onClick={down}><Icon name="down" />{t('Download')}</button>{conn.member && <button class="rtv-btn go" disabled={!film || busy} onClick={share}>{t('Share in the room')}</button>}</>}</div></div></Modal>
}
