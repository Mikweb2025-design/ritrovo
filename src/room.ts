import { boot, renew, token as csrf, url } from './nc'
import type { Message, Session, State } from './types'

export class ApiError extends Error {
	constructor(public key: string, public status: number) { super(key) }
}

export async function call<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}, signal?: AbortSignal, second = false): Promise<T> {
	const form = body instanceof FormData
	const r = await fetch(url('/api' + path), {
		signal, method, headers: { requesttoken: csrf(), Accept: 'application/json', ...(form || body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
		body: body === undefined ? undefined : form ? body : JSON.stringify(body),
	})
	const data = await r.json().catch(() => ({}))
	if (r.status === 412 && !second && await renew()) return call<T>(method, path, body, headers, signal, true)
	// The sign-in ran out while the page stood open: then nothing works any more until it is loaded again.
	if (!r.ok) throw new ApiError(data.error ?? (r.status === 412 || (r.status === 401 && boot().uid) ? 'signed_out' : 'failed'), r.status)
	return data
}

/** For what must not hang for ever: after a change of network an answer may never come, and nothing else would be asked meanwhile. */
const within = (ms: number) => { const c = new AbortController(); setTimeout(() => c.abort(new ApiError('offline', 0)), ms); return c.signal }

/** Like `call`, for something heavy: says how far it is, and can be stopped. */
function carry<T>(path: string, body: FormData, headers: Record<string, string>, far: (part: number) => void, stop: AbortSignal): Promise<T> {
	return new Promise((ok, no) => {
		const x = new XMLHttpRequest()
		x.open('POST', url('/api' + path)); x.responseType = 'json'
		for (const [k, v] of Object.entries({ requesttoken: csrf(), Accept: 'application/json', ...headers })) x.setRequestHeader(k, v)
		x.upload.onprogress = (e) => { if (e.lengthComputable) far(e.loaded / e.total) }
		x.onload = () => (x.status < 300 && x.response ? ok(x.response) : no(new ApiError(x.response?.error ?? (x.status === 413 ? 'too_big' : 'failed'), x.status)))
		x.onerror = () => no(new ApiError('offline', 0)); x.onabort = () => no(new ApiError('stopped', 0))
		stop.addEventListener('abort', () => x.abort())
		// A connection that hangs must not hold up everything behind it.
		let dog = 0
		const alive = () => { clearTimeout(dog); dog = window.setTimeout(() => { x.onabort = () => no(new ApiError('offline', 0)); x.abort() }, 120000) }
		x.upload.addEventListener('progress', alive); x.onloadend = () => clearTimeout(dog); alive()
		x.send(body)
	})
}
/** For what is sent past `call`. */
export const csrfHeaders = (): Record<string, string> => ({ requesttoken: csrf(), Accept: 'application/json' })
/** Files on the road, of all conversations. Whoever closes the window now would lose them, so the browser asks. */
const road = new Set<number>()
const wait = (e: BeforeUnloadEvent) => { e.preventDefault() }
const onRoad = (id: number, on: boolean) => { const was = road.size; on ? road.add(id) : road.delete(id); if (!was && road.size) addEventListener('beforeunload', wait); else if (was && !road.size) removeEventListener('beforeunload', wait) }
/** Something that is on its way to the server or did not get there. */
export interface Parcel { file: File, src: string, w: number, h: number, voice?: number }
interface Freight extends Parcel { stop: AbortController, thread: number, replyTo: number }

/** Conversations that were left while files were still on their way, or did not get there. */
const harbour = new Map<string, RoomConn>()
/** The conversations this window has open now. */
export const opened = new Map<string, RoomConn>()

/** What the conversations looked like when they were left: going back shows them at once, the news follow. */
const kept = new Map<string, State>()
export const keep = (token: string, s: State | null) => { kept.delete(token); if (s) kept.set(token, s); if (kept.size > 25) kept.delete(kept.keys().next().value!) }
/** What the page brought along. */
let first: State | null = null
export const brought = (s: State | null) => { first = s }
const ahead = new Set<string>()
/** The pointer rests on a conversation: fetch it before the click. */
export async function peek(token: string) {
	if (kept.has(token) || ahead.has(token)) return
	ahead.add(token)
	try { const s = await call<State>('GET', `/r/${token}/state`); if (!kept.has(token)) keep(token, s) } catch { /* the click will tell */ } finally { ahead.delete(token) }
}
/** Is there a line on which the server calls by itself? */
export const wire = { on: false }
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
/** Keeps what has not changed, so that nobody has to draw it again. */
function settle(old: State | null, s: State): State {
	if (!old) return s
	const was = new Map(old.messages.map((m) => [m.id, m]))
	s.messages = s.messages.map((m) => { const o = was.get(m.id); return o && same(o, m) ? o : m })
	if (same(old.members, s.members)) s.members = old.members
	if (same(old.pins, s.pins)) s.pins = old.pins
	return s
}

export interface Live { mic: boolean, cam: boolean, screen: boolean, rec: boolean, hand: number, talk: number, direct: boolean, here: boolean, typing: number }

/** One open room: keeps state, presence and messages fresh and carries signals between browsers. */
export class RoomConn {
	state: State | null = null
	sessions: Session[] = []
	sid = ''
	admitted = true
	error = ''
	inCall = false
	entering = false // on the way into a call that the server may not know yet
	skew = 0
	live: Live = { mic: false, cam: false, screen: false, rec: false, hand: 0, talk: 0, direct: false, here: false, typing: 0 }
	/** Who has read up to which message. */
	reads: Record<string, number> = {}
	/** Messages from before the part the server sends by itself. */
	older: Message[] = []
	/** Written here and still on the way to the server. Their numbers are negative. */
	pending: Message[] = []
	/** Files on their way, by the number of the message that stands for them. */
	freight = new Map<number, Freight>()
	/** Pictures that were just sent from here need not be fetched again. */
	local = new Map<number, string>()
	/** The box to write in, as long as there is one: says something about a file. */
	speak: ((m: Message, text: string) => void) | null = null
	/** Films that were sent from here and need not be fetched. */
	own = new Set<number>()
	private road: Promise<unknown> = Promise.resolve()
	/** The next one that looks after this conversation. */
	private heir: RoomConn | null = null
	private get keeper(): RoomConn { return this.heir ? this.heir.keeper : this }
	/** Taken back while the server was already putting them in their place. */
	private unwanted = new Set<string>()
	/** A sent message keeps the place it was drawn in. */
	keys = new Map<number, number>()
	/** What is shown comes from the last visit and may be old. */
	stale = false
	/** Left for good: nothing of it is kept. */
	forget = false
	private top = 0
	private readTo = 0
	private beats = 0
	private line: Promise<unknown> = Promise.resolve()
	private lively = 0
	private drawn = 0
	private seenAs = ''
	private still = 0
	onSignal: (from: string, data: any) => void = () => {}
	onSessions: () => void = () => {}
	urgent = false
	private key = ''
	private rev = -1
	private last = 0
	private timer = 0
	private busy = false
	private again = false
	/** The call this window is part of; 0 until the server has confirmed it. */
	callId = 0
	private closed = false
	/** There is nothing to ask any more until the page is loaded again. */
	over = false
	private out: { to: string, data: any, at: number }[] = []
	/** How many places show the messages of this room right now. Only what is on the screen counts as read. */
	private views = new Set<HTMLElement>()
	/** Not what lies under a call that fills the window. */
	get seen() { return [...this.views].some((x) => !x.closest('.rtv.under')) }
	readingHere(x: HTMLElement) { this.views.add(x); this.soon(); return () => { this.views.delete(x) } }
	private asking: { stop: AbortController, at: number } | null = null
	private flushTimer = 0
	private subs = new Set<() => void>()

	constructor(public token: string) {
		if (location.hostname === 'localhost') (window as any).__rtvConn = this // for the tests
		window.addEventListener('pagehide', this.bye); window.addEventListener('online', this.fresh)
		const old = harbour.get(token)
		if (old) { harbour.delete(token); old.heir = this; this.pending = old.pending.filter((x) => old.freight.has(x.id)); this.freight = old.freight; this.road = old.road; this.unwanted = old.unwanted }
		opened.set(token, this)
		document.addEventListener('visibilitychange', this.wake)
	}

	subscribe(fn: () => void) { this.subs.add(fn); return () => { this.subs.delete(fn) } }
	emit() { this.subs.forEach((f) => f()) }
	/** Words as sound, read by the voice of the server. */
	async sound(body: string, to: string, who: number, signal: AbortSignal): Promise<ArrayBuffer> {
		const r = await fetch(url(`/api/r/${this.token}/say`), { method: 'POST', signal, headers: { ...this.headers, 'Content-Type': 'application/json', requesttoken: csrf() }, body: JSON.stringify({ body, to, who }) })
		if (!r.ok) throw new Error('say ' + r.status)
		return r.arrayBuffer()
	}
	get headers(): Record<string, string> { return this.sid ? { 'X-RoundTable-Sid': this.sid, 'X-RoundTable-Key': this.key } : {} }
	api<T = any>(method: string, path: string, body?: unknown, signal?: AbortSignal) { return call<T>(method, `/r/${this.token}${path}`, body, this.headers, signal) }
	/** For answers that are not JSON. */
	async fetch(path: string, signal?: AbortSignal) { const r = await fetch(url(`/api/r/${this.token}${path}`), { signal, headers: { requesttoken: csrf(), ...this.headers } }); if (!r.ok) throw new ApiError('file_gone', r.status); return r }
	hurry = 0
	private gone = new Map<string, number>()
	private minuted = 0
	left(sid: string) { this.gone.set(sid, Date.now()); this.sessions = this.sessions.map((s) => (s.sid === sid ? { ...s, inCall: false } : s)); this.emit() }
	now() { return Date.now() / 1000 + this.skew }
	get me() { return this.state?.me.id ?? boot().uid ?? '' }
	get moderator() { return this.state?.me.role === 'owner' || this.state?.me.role === 'moderator' }
	get cast() { return this.state?.cast ?? null }
	/** This window sits in the audience of a livestream. */
	get seat() { return !!this.cast?.seat }
	get member() { return !!this.state && this.state.me.role !== 'guest' }

	/** Shows what was there last time until the server has answered. */
	recall() { const now = Date.now() / 1000, fresh = first?.room.token === this.token ? first : null, s = fresh ? this.whole(fresh) : kept.get(this.token); first = null; if (s) { this.state = { ...s, ...(fresh ? {} : { call: null, cast: null }), messages: s.messages.filter((m) => !m.ends || m.ends > now) }; this.stale = true; this.top = s.messages[s.messages.length - 1]?.id ?? 0 } }

	/** For members. False when this person is a visitor who has to come in by the door. */
	/** Settled as soon as the server knows this window; the room may be drawn before. */
	entered: Promise<unknown> = Promise.resolve()
	enter(): Promise<boolean> { const p = this.arrive(); this.entered = p.catch(() => {}); return p }
	private async arrive() {
		const { parts, blocks } = this
		const j: any = await call('POST', `/r/${this.token}/join`, { member: true, have: this.have() }, {}, within(30000))
		if (!j.member) return false
		if (this.closed) { this.sid = j.sid; this.key = j.key; this.bye(); return true }
		this.sid = j.sid; this.key = j.key; this.admitted = j.admitted
		this.take(this.whole(j.state, parts, blocks))
		this.loop()
		return true
	}

	private came = { name: '', invite: '' }
	/** The way in is closed: the invitation was taken back, or a visitor was away too long. */
	shut = false
	async open(name = '', password = '', invite = '') {
		this.came = { name, invite }
		const j = await call('POST', `/r/${this.token}/join`, { name, password, invite }, {}, within(30000))
		this.sid = j.sid; this.key = j.key; this.admitted = j.admitted
		if (this.admitted) await this.refresh()
		this.loop()
		this.emit()
	}

	/** Whether a mirror hangs before the table now. */
	get mirrored() { const m = this.state?.call?.mirror; return !!m && m.state !== 'whole' && m.state !== 'broken' }
	/** The large parts as the server last sent them, each with its mark: what has not changed is not sent again. */
	private parts: Record<string, { mark: string, is: unknown }> = {}
	private blocks = new Map<string, any[]>()
	private have() { return [...Object.values(this.parts).map((p) => p.mark), ...this.blocks.keys(), 'ln'].join(',') }
	/** Puts together again what came and what was there already. */
	private whole({ marks, ...rest }: any, parts = this.parts, blocks = this.blocks): State {
		const s = rest as any
		if (!marks) return s
		const { blocks: order, lines: said = [], ...own } = marks as any, next = { ...this.parts }
		for (const [k, mark] of Object.entries<string>(own)) { if (!(k in s)) s[k] = parts[k].is; next[k] = { mark: mark as string, is: s[k] } }
		const put = (marks: string[], list: any[]) => marks.map((mark, i) => [mark, list[i] || blocks.get(mark)] as [string, any[]]), m = put(order, s.messages), l = put(said, s.speech.lines)
		this.parts = next; this.blocks = new Map([...m, ...l]); s.messages = m.flatMap((x) => x[1]); if (l.length) s.speech.lines = l.flatMap((x) => x[1]).sort((a, b) => a.at - b.at || a.id - b.id)
		return s
	}
	async refresh() {
		const { parts, blocks } = this
		this.take(this.whole(await this.api<any>('GET', '/state?have=' + this.have(), undefined, within(30000)), parts, blocks))
	}

	private take(s: State) {
		if (this.state && !this.stale && s.room.rev < this.rev) return // an older answer that took longer
		this.skew = s.now - Date.now() / 1000
		if (this.inCall && !this.callId) this.callId = s.call?.id ?? 0
		const from = s.messages[0]?.id ?? 0, had = (this.state?.messages ?? []).filter((m) => !m.ends || m.ends > s.now)
		// What was kept from the last visit may have been changed or deleted since: the past is fetched again when somebody goes there.
		// Nothing of what is known reaches up to what came: there is a hole, and what lies before it is fetched again as well.
		const hole = !this.stale && had.length > 0 && s.messages.length >= 100 && from > this.last, before = this.stale || hole ? [] : had.filter((m) => !m.thread && m.id < from)
		if (this.stale || hole) this.older = []
		// This answer may have been on its way when somebody wrote: what is newer than it stays.
		const newer = had.filter((m) => m.id > Math.max(s.lastId, this.stale ? this.top : 0))
		if (newer.length) { const ids = new Set(s.messages.map((m) => m.id)); s.messages = [...s.messages, ...newer.filter((m) => !ids.has(m.id))] }
		if (before.length) this.older = [...this.older.filter((m) => m.id < before[0].id), ...before]
		if (this.older.some((m) => m.ends && m.ends <= s.now)) this.older = this.older.filter((m) => !m.ends || m.ends > s.now)
		const since = this.changed; this.changed = Math.max(since, s.changed ?? 0)
		if (this.older.length && this.changed > since) void this.mend(since)
		this.state = settle(this.state, s); this.stale = false; this.rev = s.room.rev; this.last = Math.max(this.last, s.lastId)
		this.arrived(s.messages)
		this.emit()
		// The call is over: whoever is still here has its minutes written. The server lets only one of them do it.
		if (s.speech.due && this.member && this.minuted !== s.speech.callId) { this.minuted = s.speech.callId; this.api('POST', `/calls/${s.speech.callId}/summary`, { auto: true }).then(() => this.refresh()).catch(() => {}) }
	}

	/** When a message was last changed, as far as this window knows. */
	private changed = 0
	/** What stands further up does not come with the state: what was changed or deleted there is fetched by itself. */
	private mend(since: number) { return this.mending = this.mending.then(() => this.mendNow(since)) }
	/** One after the other: an older answer that took longer must not bring back what is gone. */
	private mending: Promise<void> = Promise.resolve()
	private async mendNow(since: number) {
		try {
			const { messages } = await this.api<{ messages: Message[] }>('GET', `/messages?changed=${Math.max(1, since - 2000)}`, undefined, within(30000)), by = new Map(messages.map((m) => [m.id, m]))
			if (this.older.some((m) => by.has(m.id))) { this.older = this.older.map((m) => by.get(m.id) ?? m); this.emit() }
		} catch { this.changed = Math.min(this.changed, since) } // the next answer brings it up again
	}

	/** Puts messages in their place, once each. */
	private add(news: Message[]) {
		if (!this.state) return
		const known = new Set(this.state.messages.map((m) => m.id)), fresh = news.filter((m) => !known.has(m.id))
		this.arrived(fresh)
		if (fresh.length) this.state = { ...this.state, messages: [...this.state.messages, ...fresh].sort((a, b) => a.id - b.id) }
	}

	/** The others' way of hearing about it can be faster than the answer to the sender: then the real one takes the place of the drawn one. */
	private arrived(news: Message[]) {
		for (const m of news) {
			if (m.actor === this.me && m.meta?.album && this.unwanted.delete(m.meta.album + '/' + m.meta.n)) { this.api('DELETE', `/messages/${m.id}`).then(() => this.poke()).catch(() => {}); continue }
			if (!this.pending.length) continue
			if (this.keys.has(m.id) || m.actor !== this.me || m.at < this.pending[0].at - 60) continue
			const p = this.pending.find((x) => x.kind === m.kind && (m.kind === 'file' ? !!m.meta?.album && x.meta.album === m.meta.album && x.meta.n === m.meta.n : x.body === m.body) && x.thread === m.thread && x.replyTo === m.replyTo)
			if (p) { this.landed(p.id, m.id); this.keys.set(m.id, p.id); this.pending = this.pending.filter((x) => x !== p) }
		}
	}

	/** Says something. It stands there at once; the server hears it a moment later. */
	async say(body: string, replyTo = 0, thread = 0, more: { quiet?: boolean, seal?: string } = {}): Promise<number> {
		const s = this.state!, id = -Date.now() - Math.random(), p: Message = { id, actor: s.me.id, name: s.me.name, kind: 'text', body, meta: more.quiet || more.seal ? more : null, replyTo, at: Math.floor(this.now()), edited: false, deleted: false, reacts: [], thread, pinned: false, ends: 0, replies: null }
		this.pending = [...this.pending, p]
		this.emit()
		let got = 0
		try {
			// One after the other, so that they arrive in the order they were written.
			const sent = this.line.then(() => this.api<Message>('POST', '/messages', { body, replyTo, thread, ...more }, within(30000)))
			this.line = sent.catch(() => {})
			const m = await sent.catch(async (e) => {
				// The line broke. The message may have got there all the same, only the answer did not: look before anybody writes it twice.
				if (e instanceof ApiError && e.key !== 'offline') throw e
				for (const ms of [400, 1500, 4000]) {
					await new Promise((ok) => setTimeout(ok, ms))
					if ([...this.keys.values()].includes(id)) return null
					if (thread) {
						// Answers in a thread do not come with the state of the room.
						const l = await this.api<{ messages: Message[] }>('GET', `/messages?thread=${thread}`).then((x) => x.messages, () => null)
						if (l) { if (l.some((x) => x.actor === this.me && x.body === body && x.at >= p.at - 2)) return null; break }
						continue
					}
					if (await this.refresh().then(() => true, () => false)) { if ([...this.keys.values()].includes(id)) return null; break }
				}
				throw e
			})
			if (!m) return [...this.keys].find((x) => x[1] === id)?.[0] ?? 0
			got = m.id
			if (!this.keys.has(m.id)) this.keys.set(m.id, id)
			this.pending = this.pending.filter((x) => x.id !== id)
			this.add([m])
		} finally {
			this.pending = this.pending.filter((x) => x.id !== id)
			this.emit()
		}
		this.lively = Date.now()
		this.poke()
		if (thread) this.soon()
		return got
	}

	/** Sends files. They stand in the conversation at once and fill up while they travel, one after the other. */
	send(parcels: Parcel[], replyTo = 0, thread = 0): void {
		if (this.closed) {
			// Somebody went on to another conversation while the pictures were made ready. Their previews went with the window.
			parcels = parcels.map((p) => ({ ...p, src: p.src && URL.createObjectURL(p.file) }))
			const now = opened.get(this.token)
			if (now?.state) return now.send(parcels, replyTo, thread)
			harbour.set(this.token, this)
		}
		const s = this.state!, album = Array.from(crypto.getRandomValues(new Uint8Array(10)), (x) => (x % 36).toString(36)).join('')
		const all = parcels.map((p, n) => {
			const id = -Date.now() - n - Math.random()
			this.freight.set(id, { ...p, stop: new AbortController(), thread, replyTo: n ? 0 : replyTo })
			return { id, actor: s.me.id, name: s.me.name, kind: 'file', body: p.file.name, meta: { mime: p.file.type || 'application/octet-stream', size: p.file.size, album, n, w: p.w, h: p.h, part: 0, ...(p.voice ? { voice: p.voice } : {}) }, replyTo: n ? 0 : replyTo, at: Math.floor(this.now()), edited: false, deleted: false, reacts: [], thread, pinned: false, ends: 0, replies: null } as Message
		})
		this.pending = [...this.pending, ...all]
		this.emit()
		for (const m of all) this.ship(m.id)
	}
	private mark(id: number, more: object) { this.pending = this.pending.map((x) => (x.id === id ? { ...x, meta: { ...x.meta, ...more } } : x)); this.emit() }
	private landed(from: number, to: number) { const f = this.freight.get(from); if (f?.src) { this.local.set(to, f.src); if (f.file.type.startsWith('video/')) this.own.add(to) } this.freight.delete(from) }
	/** Sends one of them, again if it did not work before. */
	ship(id: number) {
		const m = this.pending.find((x) => x.id === id), f = this.freight.get(id)
		if (!m || !f) return
		if (f.stop.signal.aborted) f.stop = new AbortController()
		this.mark(id, { part: 0, bad: '' })
		onRoad(id, true)
		this.road = Promise.all([this.road, this.line]).then(async () => {
			// Whoever looks after the conversation by then: somebody may have left it and come back.
			const at = () => this.keeper
			if (!at().freight.has(id) || f.stop.signal.aborted) return onRoad(id, false)
			const d = new FormData()
			for (const [k, v] of Object.entries({ album: m.meta.album, n: m.meta.n, w: f.w, h: f.h, thread: f.thread, replyTo: f.replyTo, voice: f.voice ?? 0 })) d.append(k, String(v))
			d.append('file', f.file, f.file.name)
			let shown = 0
			try {
				const got = await carry<Message>(`/r/${this.token}/upload`, d, at().headers, (part) => { if (part - shown > 0.04 || part === 1) { shown = part; at().mark(id, { part }) } }, f.stop.signal), c = at()
				c.landed(id, got.id)
				if (!c.keys.has(got.id)) c.keys.set(got.id, id)
				c.pending = c.pending.filter((x) => x.id !== id)
				c.add([got]); c.emit()
				if (c.closed) { URL.revokeObjectURL(f.src); if (!c.freight.size) harbour.delete(c.token); return }
				c.lively = Date.now(); c.poke()
				if (f.thread) c.soon()
			} catch (e) {
				const c = at()
				if (!c.freight.has(id)) return
				c.mark(id, { bad: e instanceof ApiError ? e.key : 'failed' })
				if (c.closed) dispatchEvent(new CustomEvent('rtv-unsent', { detail: m.body }))
			} finally { onRoad(id, false) }
		})
	}
	/** Not after all. */
	drop(id: number) { const f = this.freight.get(id), m = this.pending.find((x) => x.id === id); if (m && !m.meta.bad && m.meta.part > 0) this.unwanted.add(m.meta.album + '/' + m.meta.n); this.freight.delete(id); f?.stop.abort(); if (f?.src) URL.revokeObjectURL(f.src); this.pending = this.pending.filter((x) => x.id !== id); this.emit() }

	/** Shows a change of a message before the server has confirmed it. */
	touch(id: number, change: (m: Message) => Message) {
		const f = (l: Message[]) => l.map((m) => (m.id === id ? change(m) : m))
		if (this.state) this.state = { ...this.state, messages: f(this.state.messages) }
		if (this.older.some((m) => m.id === id)) this.older = f(this.older)
		this.emit()
	}

	/** Tells the others that something is being written: 1 in the conversation itself, otherwise the number of the thread. */
	typing(where: number) {
		clearTimeout(this.still)
		this.lively = Date.now()
		const was = this.live.typing
		this.live.typing = where
		if (where) this.still = window.setTimeout(() => this.typing(0), 4500)
		if (was !== where) this.soon()
	}

	/** Fetches what was said before. False when there is nothing more. */
	back(around = 0): Promise<boolean> { const p = this.past.then(() => this.before(around)); this.past = p.catch(() => {}); return p }
	/** One after the other: two that begin at the same message would bring the same ones twice. */
	private past: Promise<unknown> = Promise.resolve()
	private async before(around: number) {
		if (around && this.older.some((m) => m.id === around)) return true
		const first = this.older[0] ?? this.state?.messages.find((m) => !m.thread)
		if (!first) return false
		const as = this.changed, { messages } = await this.api<{ messages: Message[] }>('GET', `/messages?before=${first.id}${around ? '&around=' + around : ''}`)
		const known = new Set(this.older.map((m) => m.id))
		this.older = [...messages.filter((m) => !known.has(m.id)), ...this.older]
		this.emit()
		if (this.changed > as) void this.mend(as) // changed while these were on their way
		return messages.length > 0
	}

	/** Do something, then show the result at once. */
	async act(method: string, path: string, body?: unknown) {
		// In the first moment the server does not know the call yet, and what is done then would not belong to it.
		for (let i = 0; this.entering && !this.state?.call && i < 100; i++) { this.soon(); await new Promise((ok) => setTimeout(ok, 100)) }
		const r = await this.api(method, path, body)
		this.poke() // the others need not wait until this window has caught up
		await this.refresh()
		return r
	}

	poke: () => void = () => {}
	/** One last word when the window goes away: from then on the phone may ring for this person again. */
	private wake = () => { if (document.hidden) this.soon(); else this.fresh() }
	/** Awake again, or on another network: a question from before may never be answered. */
	private fresh = () => { if (this.asking && Date.now() - this.asking.at > 4000) this.asking.stop.abort(); this.soon() }
	private reached = false
	private nudged = 0
	private finished = 0
	private nudging = 0
	/** The server says that something changed. In a full room not everybody answers in the same instant, and not to every single call. */
	nudge(from: string) {
		if (from === this.sid || this.nudging || document.hidden) return
		const many = Math.min(60, this.sessions.length), gap = 250 + many * 40
		this.nudging = window.setTimeout(() => { this.nudging = 0; this.nudged = Date.now(); this.soon() }, Math.max(0, this.nudged + gap - Date.now()) + (many > 4 ? Math.random() * many * 20 : 0))
	}
	soon() { if (this.busy) this.again = true; else this.loop() }

	private delay() {
		// Two browsers that are just finding each other pass their first letters through the server.
		if (this.inCall) return Date.now() < this.hurry ? 300 : this.urgent ? 900 : 2500
		if (!this.admitted) return 2500
		// With a line of its own the server says when there is something new; asking is only for safety then.
		const called = wire.on && this.member && this.reached
		return document.hidden ? 15000 : Date.now() - this.lively < 90000 ? (called ? 4000 : 1300) : called ? 8000 : 3000
	}

	private async loop() {
		clearTimeout(this.timer)
		if (this.closed || this.over || this.busy || !this.sid) return // not in yet
		this.busy = true
		try {
			const visible = !document.hidden, read = visible && this.seen && (this.last > this.readTo || this.beats++ % 10 === 0) ? this.last : 0, ask = this.asking = { stop: new AbortController(), at: Date.now() }, dog = setTimeout(() => ask.stop.abort(new ApiError('offline', 0)), 25000)
			this.live.here = visible && this.seen
			const r = await this.api('POST', '/sync', { after: this.last, inCall: this.inCall, callId: this.inCall ? this.callId : 0, live: this.live, read }, ask.stop.signal).finally(() => { clearTimeout(dog); this.asking = null })
			const was = this.error
			this.error = ''
			if (read > this.readTo) { this.readTo = read; dispatchEvent(new CustomEvent('rtv-read', { detail: this.token })) }
			this.reached = !!r.called
			if (r.admitted && !this.admitted) { this.admitted = true; await this.refresh() }
			if (r.admitted) {
				// Who just said goodbye may still be on the list of an answer that was already on its way.
				this.sessions = r.sessions.map((s: Session) => (Date.now() - (this.gone.get(s.sid) ?? 0) < 4000 ? { ...s, inCall: false } : s))
				if (r.reads) this.reads = r.reads
				if (r.messages.length || this.sessions.some((x) => x.typing && x.sid !== this.sid)) this.lively = Date.now()
				if (r.messages.length && this.state) {
					// As many as the server gives at once: there may be more between them and what is known here.
					if (r.messages.length >= 100 && this.last) { this.older = []; this.state = { ...this.state, messages: [] } }
					this.add(r.messages)
					this.last = Math.max(this.last, ...r.messages.map((m: Message) => m.id))
				}
				if (this.state && r.cast !== undefined && !same(this.state.cast, r.cast)) this.state = { ...this.state, cast: r.cast }
				if (this.state && r.tape && !same(this.state.tape, r.tape)) this.state = { ...this.state, tape: r.tape }
				// Somebody's browser went away in the middle of a recording: what it had sent becomes a film now. The server lets only one of us do it.
				if (r.tape?.due && this.member && Date.now() - this.finished > 60000) { this.finished = Date.now(); this.api('POST', '/tapes/due').then(() => this.soon()).catch(() => {}) }
				this.onSessions()
				for (const s of r.signals) this.onSignal(s.from, s.data)
				if (r.rev !== this.rev) await this.refresh()
			}
			// Nothing new, nothing to draw. Only what shows the time wants a stroke now and then.
			const as = JSON.stringify([this.sessions, this.reads, r.messages?.length ? this.last : 0, this.admitted, this.state?.cast, this.state?.tape])
			if (was || as !== this.seenAs || Date.now() - this.drawn > 20000) { this.seenAs = as; this.drawn = Date.now(); this.emit() }
		} catch (e) {
			const key = e instanceof ApiError ? e.key : (e as Error)?.name === 'AbortError' ? this.error : 'offline' // given up on purpose, the next one is already under way
			if (key === 'join_first' && this.member) {
				// The laptop slept too long: come back quietly with a new session. Not as a visitor, if somebody took this person out meanwhile.
				if (await this.arrive().catch(() => null) === false) { this.admitted = false; this.shut = true; this.sid = ''; keep(this.token, null) }
			} else if (key === 'join_first' && boot().uid && !this.came.invite) {
				// The laptop slept too long: come back quietly with a new session.
				await this.open().catch(() => {})
			} else if (key === 'join_first' && this.admitted) {
				// A visitor comes back the same way only while the invitation stands.
				const { name, invite } = this.came, known = invite && await call('POST', `/r/${this.token}/info`, { invite }).then((i) => !!i.known, () => null)
				if (known) await this.open(name, '', invite).catch(() => {})
				else if (known !== null) { this.admitted = false; this.shut = true; this.sid = '' }
			}
			if (key !== this.error) { this.error = key; this.emit() }
			// Deleted, taken out, or signed out: asking on and on changes nothing.
			if (key === 'not_found' || key === 'signed_out') { this.over = true; keep(this.token, null); this.busy = false; this.emit(); return }
		}
		this.busy = false
		if (this.closed) return
		if (this.again) { this.again = false; this.timer = window.setTimeout(() => this.loop(), 60) } else this.timer = window.setTimeout(() => this.loop(), this.delay())
	}

	signal(to: string, data: any) {
		this.out.push({ to, data, at: Date.now() })
		this.flush(40)
	}
	private flush(ms: number) {
		clearTimeout(this.flushTimer)
		this.flushTimer = window.setTimeout(() => {
			const out = this.out.splice(0)
			if (!out.length || this.closed) return
			this.api('POST', '/signal', { signals: out.map(({ to, data }) => ({ to, data })) }).catch((e) => {
				if (e instanceof ApiError) return
				// Between two networks: they are still good for a while, and nobody else would send them again.
				this.out = [...out.filter((x) => Date.now() - x.at < 15000), ...this.out]
				this.flush(1000)
			})
		}, ms)
	}

	private bye = () => {
		if (this.sid) fetch(url(`/api/r/${this.token}/leave`), { method: 'POST', keepalive: true, headers: { ...this.headers, requesttoken: csrf() } }).catch(() => {})
	}

	close() {
		this.closed = true
		if (this.over || (this.error && this.error !== 'offline')) this.forget = true
		if (opened.get(this.token) === this) opened.delete(this.token)
		window.removeEventListener('online', this.fresh)
		if (this.forget) keep(this.token, null)
		else if (this.state && this.member && !this.stale) keep(this.token, { ...this.state, messages: this.state.messages.slice(-200), me: { ...this.state.me, lastRead: Math.max(this.state.me.lastRead ?? 0, this.readTo) } })
		clearTimeout(this.timer); clearTimeout(this.nudging)
		window.removeEventListener('pagehide', this.bye)
		document.removeEventListener('visibilitychange', this.wake)
		// What is still on its way arrives all the same; a member needs no open window for that.
		if (this.freight.size) harbour.set(this.token, this)
		this.local.forEach((x) => URL.revokeObjectURL(x)); this.local.clear()
		this.bye()
		this.subs.clear()
	}
}
