import type { Moment, Point } from './types'

/** "Budget 20" or "Budget, 20 min" becomes a point of 20 minutes; without a number it gets the minutes that are set. */
export function parsePoint(line: string, otherwise = 5): { title: string, minutes: number } | null {
	const s = line.trim().replace(/^[-*•]\s*/, '')
	const m = s.match(/^(.*?)[\s,:;–-]+(\d{1,3})\s*(?:m|min|mins|minuten|minuti|minutes|')?$/i)
	const minutes = m ? Number(m[2]) : otherwise
	const title = (m && minutes > 0 && minutes <= 240 ? m[1] : s).trim()
	return title ? { title, minutes: m && minutes > 0 && minutes <= 240 ? minutes : otherwise } : null
}

/** One step up or down: single minutes up to five, then in fives. */
export const nextMinutes = (v: number, dir: 1 | -1) => Math.max(1, Math.min(240, dir > 0 ? (v < 5 ? v + 1 : (Math.floor(v / 5) + 1) * 5) : (v <= 5 ? v - 1 : (Math.ceil(v / 5) - 1) * 5)))

export const openMinutes = (p: { state: string, minutes: number }[]) => p.reduce((s, x) => s + (x.state === 'open' || x.state === 'active' ? x.minutes : 0), 0)

/** When the meeting will really end: what is left of the running point plus everything still open. */
export function forecast(points: Point[], now: number): number {
	let t = now
	for (const p of points) {
		if (p.state === 'active') t += Math.max(0, p.startedAt + p.minutes * 60 - now)
		if (p.state === 'open') t += p.minutes * 60
	}
	return t
}

/** True once no open or running point needs this person, but only after at least one point is through. */
export function freeToGo(points: Point[], me: string): boolean {
	const left = points.filter((p) => p.state === 'open' || p.state === 'active')
	if (!points.some((p) => p.state === 'done') || !left.length) return false
	return left.every((p) => {
		const s = p.stances.find((x) => x.id === me)
		return p.owner !== me && !!s && s.stance === 'ok' && !s.callMe
	})
}

/** What a latecomer missed, in order. */
export function missed(points: Point[], moments: Moment[], callId: number, joinedAt: number) {
	return {
		done: points.filter((p) => p.state === 'done'),
		moments: moments.filter((m) => m.callId === callId && m.at < joinedAt),
	}
}

/** Seats around an oval table, me at the front, evenly spread. Values in percent of the stage. */
export function seats(count: number): { x: number, y: number, scale: number }[] {
	return Array.from({ length: count }, (_, i) => {
		const a = Math.PI / 2 + (i * 2 * Math.PI) / Math.max(1, count)
		const depth = (Math.sin(a) + 1) / 2
		return { x: 50 + Math.cos(a) * 38, y: 47 + Math.sin(a) * 30, scale: 0.78 + depth * 0.26 }
	})
}

/** Places for a constellation: whoever talks more is larger and nearer to the middle, everybody keeps their direction. */
export function constellation(talk: number[], w: number, h: number): { x: number, y: number, size: number }[] {
	const n = talk.length, top = Math.max(20, ...talk), base = Math.min(h * 0.62, w * 0.5, Math.sqrt((w * h * 0.62) / Math.max(1, n)))
	if (n === 1) return [{ x: w / 2, y: h / 2, size: Math.min(w, h) * 0.6 }]
	const out = talk.map((v, i) => { const s = v / top, size = base * (0.62 + 0.30 * s), a = -Math.PI / 2 + 0.5 + (i * 2 * Math.PI) / n, far = 1 - 0.28 * s; return { x: w / 2 + Math.cos(a) * (w - size) * 0.46 * far, y: h / 2 + Math.sin(a) * (h - size) * 0.48 * far, size } })
	for (let k = 0; k < 120; k++) for (let i = 0; i < n; i++) {
		for (let j = i + 1; j < n; j++) { const a = out[i], b = out[j], dx = b.x - a.x || 0.1, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, gap = (a.size + b.size) / 2 + 14 - d; if (gap > 0) { const f = gap / d / 2; a.x -= dx * f; a.y -= dy * f; b.x += dx * f; b.y += dy * f } }
		out[i].x = Math.max(out[i].size / 2, Math.min(w - out[i].size / 2, out[i].x)); out[i].y = Math.max(out[i].size / 2, Math.min(h - out[i].size / 2, out[i].y))
	}
	return out
}

/** The number of columns that shows count tiles of the given ratio as large as possible. */
export function columns(count: number, w: number, h: number, ratio = 16 / 9): number {
	let best = 1, size = 0
	for (let c = 1; c <= Math.max(1, count); c++) {
		const rows = Math.ceil(count / c)
		const tw = Math.min(w / c, (h / rows) * ratio)
		if (tw > size + 0.5) { size = tw; best = c }
	}
	return best
}

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '?'
export const hueOf = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % 6

/** One lane per voice, in the order they first spoke. */
export function lanes<T extends { actor: string, name: string, from: number }>(parts: T[]): { actor: string, name: string, parts: T[] }[] {
	const m = new Map<string, { actor: string, name: string, parts: T[] }>()
	for (const p of [...parts].sort((a, b) => a.from - b.from)) { const r = m.get(p.actor); if (r) r.parts.push(p); else m.set(p.actor, { actor: p.actor, name: p.name, parts: [p] }) }
	return [...m.values()]
}

/** Places on a wall that bends around whoever looks at it: the outer ones turn inwards and come closer. */
export function wall(n: number, w: number, h: number): { width: number, spots: { x: number, y: number, z: number, turn: number }[] } {
	const rows = n <= 4 ? 1 : n <= 10 ? 2 : 3, per = Math.ceil(n / rows), gap = 26
	const width = Math.floor(Math.min((w * (per < 4 ? 0.8 : 0.9) - gap * (per - 1)) / per, ((h * (rows === 1 ? 0.74 : 0.9) - gap * (rows - 1)) / rows) * 16 / 9))
	const high = width * 9 / 16, step = per > 1 ? Math.min(19, 62 / (per - 1)) : 0
	return { width, spots: Array.from({ length: n }, (_, i) => {
		const r = Math.floor(i / per), inRow = Math.min(per, n - r * per), a = (i % per) - (inRow - 1) / 2, turn = -a * step
		return { x: a * (width + gap) * (1 - Math.abs(a) * 0.035), y: (r - (rows - 1) / 2) * (high + gap), z: Math.abs(a) ** 1.6 * width * 0.16, turn }
	}) }
}

const VERBS = {
	de: 'mache|erledige|schicke|sende|schreibe|rufe|frage|kläre|besorge|bestelle|bereite|prüfe|organisiere|liefere|bringe|buche|übernehme|kümmere|melde|suche|kaufe|repariere|aktualisiere',
	en: 'send|do|check|call|ask|write|prepare|take|get|book|order|bring|fix|organi[sz]e|look into|find|set up|finish|share|update|contact|talk to|handle|review|make|draft|buy|clean',
	it: 'mando|invio|scrivo|chiamo|preparo|chiedo|controllo|organizzo|prenoto|ordino|compro|porto|sistemo|finisco|cerco|verifico|aggiorno|faccio',
}
const word = (s: string) => new RegExp(`(?<!\\p{L})(?:${s})(?!\\p{L})`, 'iu')
const VOWS = [
	word(`ich (?:${VERBS.de})|(?:${VERBS.de}) ich|ich werde`), word(`(?:i['’]ll|i will|i['’]m going to|i am going to|let me) (?:${VERBS.en})`),
	word(`ci penso io|me ne occupo|mi occupo|lo faccio io|la faccio io|(?:${VERBS.it}) io|io (?:${VERBS.it})|(?:ti|vi|gli|le|li|lo|la) (?:mando|invio|scrivo|chiamo|preparo|faccio sapere)|(?:mander|scriver|chiamer|preparer|chieder|controller|organizzer|prenoter|porter|sistemer|finir|cercher|verificher|far)ò`),
]
const NOT = word("nicht|kein|keine|keinen|not|never|won['’]t|non|mai|nie|maybe|vielleicht|forse")
const DAYS = [['sunday', 'sonntag', 'domenica'], ['monday', 'montag', 'lunedì'], ['tuesday', 'dienstag', 'martedì'], ['wednesday', 'mittwoch', 'mercoledì'], ['thursday', 'donnerstag', 'giovedì'], ['friday', 'freitag', 'venerdì'], ['saturday', 'samstag|sonnabend', 'sabato']]
const MONTHS = ['january|januar|gennaio', 'february|februar|febbraio', 'march|märz|marzo', 'april|aprile', 'may|mai|maggio', 'june|juni|giugno', 'july|juli|luglio', 'august|agosto', 'september|settembre', 'october|oktober|ottobre', 'november|novembre', 'december|dezember|dicembre']

/** The day a sentence names, as YYYY-MM-DD, or nothing. */
export function dayIn(text: string, now: Date): string {
	const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12), has = (s: string) => word(s).test(text)
	const plus = (n: number) => { d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
	for (const [m, names] of MONTHS.entries()) {
		const x = text.match(new RegExp(`(?<!\\p{L})(?:(\\d{1,2})(?:\\.|st|nd|rd|th|º)? ?(?:of |di )?(?:${names})|(?:${names}) (\\d{1,2}))(?![\\p{L}\\d])`, 'iu')), n = +(x?.[1] ?? x?.[2] ?? 0)
		if (n < 1 || n > 31) continue
		const y = d.getMonth() > m || (d.getMonth() === m && d.getDate() > n) ? d.getFullYear() + 1 : d.getFullYear(), t = new Date(y, m, n, 12)
		return t.getMonth() === m ? `${y}-${String(m + 1).padStart(2, '0')}-${String(n).padStart(2, '0')}` : ''
	}
	if (has('day after tomorrow|übermorgen|dopodomani')) return plus(2)
	if (has('tomorrow|domani') || /(?<!guten |am |jeden |\p{L})morgen(?!\p{L})/u.test(text)) return plus(1)
	for (const [i, names] of DAYS.entries()) if (has(names.join('|'))) return plus((i - d.getDay() + 6) % 7 + 1)
	const n = text.match(/(?<!\p{L})(?:in|tra|fra) (\d{1,2}) (?:days|tagen|giorni)/iu)
	if (n) return plus(+n[1])
	if (has('next week|nächste woche|nächster woche|prossima settimana|settimana prossima')) return plus(7)
	return has('today|tonight|heute|oggi|stasera') ? plus(0) : ''
}

/** The sentence in which somebody takes something on (“I'll call them tomorrow”), or nothing. */
export function promised(text: string, now: Date): { body: string, due: string } | null {
	for (const raw of text.match(/[^.!?…]+(?:\.(?=\d)|\.(?= ?(?:januar|februar|märz|april|mai|juni|juli|august|september|oktober|november|dezember))[^.!?…]*|[.!?…]+|$)/giu) ?? []) {
		const body = raw.trim()
		if (body.length < 10 || body.endsWith('?') || NOT.test(body) || !VOWS.some((v) => v.test(body))) continue
		return { body: body.replace(/[.!…]+$/, '').slice(0, 300), due: dayIn(body, now) }
	}
	return null
}

/** Who comes next: the first raised hand, otherwise whoever has talked least. */
export const nextUp = <T extends { sid: string, queue: number, hand?: number | null }>(all: T[], holder: string, talk: Map<string, number>): T | undefined =>
	all.filter((x) => x.sid !== holder).sort((a, b) => (a.hand ? a.queue || 99 : 1000) - (b.hand ? b.queue || 99 : 1000) || (talk.get(a.sid) ?? 0) - (talk.get(b.sid) ?? 0) || (a.sid < b.sid ? -1 : 1))[0]

/** Cuts what was said into pieces that fit under a picture. */
export const pieces = (body: string, size = 84) => {
	const out: string[] = []
	for (const w of body.split(/\s+/)) { const l = out[out.length - 1]; if (l === undefined || l.length + w.length + 1 > size || (/[.!?…]$/.test(l) && l.length > size * 0.45)) out.push(w); else out[out.length - 1] = l + ' ' + w }
	return out.filter(Boolean)
}

/** Mostly written without spaces; a single foreign name in between does not count. */
const SOLID = { test: (s: string) => (s.match(/[\u3040-\u30ff\u4e00-\u9fff\u0e00-\u0e7f]/g)?.length ?? 0) * 3 > s.replace(/\s/g, '').length }
/** The words of a sentence; languages without spaces are cut into signs. */
export const wordsOf = (s: string): string[] => (SOLID.test(s) ? [...s.replace(/\s+/g, '')] : s.trim().split(/\s+/).filter(Boolean))
export const joined = (w: string[]) => w.join(w.length && SOLID.test(w.join('')) ? '' : ' ')
const plain = (x = '') => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
/** Where to go on in a sentence that was understood anew: after the last words that are out already, even when there are more or fewer before them now. */
export function resume(now: string[], gone: string[]): number {
	if (!gone.length) return 0
	for (const size of [3, 2, 1]) {
		const tail = gone.slice(-size).map(plain)
		if (tail.length < size) continue
		for (let d = 0; d <= 5; d++) for (const at of [gone.length + d, gone.length - d]) if (at >= size && at <= now.length && tail.every((w, i) => w === plain(now[at - size + i]))) return at
	}
	return Math.min(gone.length, now.length)
}
export interface VoiceLike { name: string, lang: string, voiceURI: string, localService: boolean, default?: boolean }
/**
 * How good a voice of this device is likely to sound. Apple mixes joke voices (Bells, Grandma, Rocko …) in with the real ones, and a
 * browser lists them in no useful order. Voices that run somewhere else are only better when nobody minds that the words go there.
 */
export function rankVoice(v: VoiceLike, region = ''): number {
	const x = `${v.name} ${v.voiceURI}`
	if (/speech\.synthesis\.voice|eloquence|e-?speak/i.test(x) || /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Kathy|Ralph|Eddy|Flo|Grandma|Grandpa|Oma|Opa|Nonna|Nonno|Reed|Rocko|Sandy|Shelley)\b/i.test(v.name)) return -50
	let r = /premium|natural|neural/i.test(x) ? 60 : /enhanced|erweitert|verbessert|ottimizzat|migliorat|améliorée|mejorada/i.test(x) ? 45 : /siri/i.test(x) ? 40 : /google/i.test(x) ? 30 : 10
	if (region && v.lang.toLowerCase().replace('_', '-') === region.toLowerCase()) r += 3
	return v.default ? r + 1 : r
}
/** The voices for a language, best first, joke voices last. */
export const voicesFor = <V extends VoiceLike>(all: V[], to: string, region = ''): V[] => all.filter((v, i) => v.lang.toLowerCase().replace('_', '-').split('-')[0] === to && all.findIndex((x) => x.voiceURI === v.voiceURI) === i)
	.sort((a, b) => rankVoice(b, region) - rankVoice(a, region) || a.name.localeCompare(b.name))
/** Without a choice: the best one that stays on this device, for several people the few that are as good. */
export function pickVoice<V extends VoiceLike>(all: V[], to: string, who: number, chosen = '', region = ''): V | undefined {
	const l = voicesFor(all, to, region), mine = l.find((v) => v.voiceURI === chosen)
	if (mine) return mine
	const here = l.filter((v) => v.localService), from = here.length ? here : l, top = from.filter((v) => rankVoice(v) > 0 && rankVoice(v) >= rankVoice(from[0]) - 4)
	return top.length ? top[who % top.length] : from[0]
}

/**
 * How many words of a sentence that is still being spoken can be passed on already. Only what two looks in a row agree on counts,
 * and it goes out in whole clauses, or in a long breath when no comma comes. `done` words are out already.
 */
export function clause(now: string, before: string, done: number, end: boolean): number {
	const a = wordsOf(now), b = wordsOf(before), solid = SOLID.test(now), bare = plain
	if (end) return Math.max(done, a.length)
	let same = 0
	while (same < a.length && same < b.length && bare(a[same]) === bare(b[same])) same++
	same = Math.min(same, a.length - 1) // the last word may still grow, and its full stop is a guess
	for (let i = same; i >= done + (solid ? 5 : 3); i--) if (/[,.;:!?…、。！？，；：]$/.test(a[i - 1])) return i
	return same - done >= (solid ? 22 : 10) ? same - 1 : done
}

/** Which of the three enamels a place gets. Neighbours never look the same, not even the last and the first. */
export const enamel = (i: number, count: number) => i === count - 1 && count > 1 && i % 3 === 0 ? 1 : i % 3

export interface Picked { text: string, i: number, j: number }
/** Puts a sign around what is selected, line by line, or takes it away again. Spaces at the edges stay outside: with them the sign would not count. */
export function wrapped(text: string, i: number, j: number, a: string): Picked {
	while (i < j && /\s/.test(text[i])) i++
	while (j > i && /\s/.test(text[j - 1])) j--
	if (i === j) return { text, i, j }
	const n = a.length
	if (text.slice(i - n, i) === a && text.slice(j, j + n) === a && i >= n) return { text: text.slice(0, i - n) + text.slice(i, j) + text.slice(j + n), i: i - n, j: j - n }
	const l = text.slice(i, j).split('\n'), on = (x: string) => { const y = x.trim(); return y.length > 2 * n && y.startsWith(a) && y.endsWith(a) }, off = l.every((x) => !x.trim() || on(x))
	const out = l.map((x) => { const y = x.trim(); return !y ? x : off ? x.replace(y, () => y.slice(n, -n)) : on(x) ? x : x.replace(y, () => a + y + a) }).join('\n')
	return l.length === 1 && !off ? { text: text.slice(0, i) + out + text.slice(j), i: i + n, j: j + n } : { text: text.slice(0, i) + out + text.slice(j), i, j: i + out.length }
}
/** Puts a sign before each line that is touched, or takes it away again. */
export function prefixed(text: string, i: number, j: number, a: string): Picked {
	if (j > i && text[j - 1] === '\n') j-- // the line after it is not meant
	const from = text.lastIndexOf('\n', i - 1) + 1, n = text.indexOf('\n', j), to = n < 0 ? text.length : n, l = text.slice(from, to).split('\n'), full = l.filter((x) => x.trim()), on = full.length > 0 && full.every((x) => x.startsWith(a))
	const out = l.map((x) => (on ? (x.startsWith(a) ? x.slice(a.length) : x) : x.startsWith(a) || (!x.trim() && l.length > 1) ? x : a + x)).join('\n')
	return { text: text.slice(0, from) + out + text.slice(to), i: from, j: from + out.length }
}
