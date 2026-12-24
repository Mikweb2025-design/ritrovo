import type { Moment, Point } from './types'

/** "Budget 20" or "Budget, 20 min" becomes a point of 20 minutes. */
export function parsePoint(line: string): { title: string, minutes: number } | null {
	const s = line.trim().replace(/^[-*•]\s*/, '')
	const m = s.match(/^(.*?)[\s,:;–-]+(\d{1,3})\s*(?:m|min|mins|minuten|minuti|minutes|')?$/i)
	const minutes = m ? Number(m[2]) : 5
	const title = (m && minutes > 0 && minutes <= 240 ? m[1] : s).trim()
	return title ? { title, minutes: m && minutes > 0 && minutes <= 240 ? minutes : 5 } : null
}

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

export interface Bubble { x: number, y: number, r: number }
/** Packs circles whose area follows the minutes, centred in a box. Deterministic, so nothing jumps between renders. */
export function pack(minutes: number[], w: number, h: number, minR = 34): Bubble[] {
	const count = minutes.length
	if (!count) return []
	const total = minutes.reduce((a, b) => a + b, 0) || 1
	const area = w * h * 0.5
	const cap = Math.min(w, h) * 0.46
	const out = minutes.map((m, i) => {
		const r = Math.max(minR, Math.min(cap, Math.sqrt((area * m) / total / Math.PI)))
		const a = i * 2.399963, d = Math.sqrt(i) * r * 0.9
		return { x: w / 2 + Math.cos(a) * d * (w / h > 1.4 ? 1.5 : 1), y: h / 2 + Math.sin(a) * d, r }
	})
	for (let step = 0; step < 400; step++) {
		for (let i = 0; i < count; i++) {
			for (let j = i + 1; j < count; j++) {
				const a = out[i], b = out[j]
				let dx = b.x - a.x, dy = b.y - a.y
				let d = Math.hypot(dx, dy)
				if (d < 0.01) { dx = 1; dy = 0; d = 1 }
				const gap = a.r + b.r + 16 - d
				if (gap > 0) {
					const k = gap / d / 2
					a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k
				}
			}
		}
		for (const b of out) {
			b.x += (w / 2 - b.x) * 0.012; b.y += (h / 2 - b.y) * 0.02
			b.x = Math.max(b.r, Math.min(w - b.r, b.x)); b.y = Math.max(b.r, Math.min(h - b.r, b.y))
		}
	}
	return out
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
