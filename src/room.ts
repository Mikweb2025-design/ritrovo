import { boot, token as csrf, url } from './nc'
import type { Message, Session, State } from './types'

export class ApiError extends Error {
	constructor(public key: string, public status: number) { super(key) }
}

export async function call<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
	const form = body instanceof FormData
	const r = await fetch(url('/api' + path), {
		method, headers: { requesttoken: csrf(), Accept: 'application/json', ...(form || body === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
		body: body === undefined ? undefined : form ? body : JSON.stringify(body),
	})
	const data = await r.json().catch(() => ({}))
	if (!r.ok) throw new ApiError(data.error ?? 'failed', r.status)
	return data
}

/** What the conversations looked like when they were left: going back shows them at once, the news follow. */
const kept = new Map<string, State>()
export const keep = (token: string, s: State | null) => { kept.delete(token); if (s) kept.set(token, s); if (kept.size > 25) kept.delete(kept.keys().next().value!) }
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
	/** A sent message keeps the place it was drawn in. */
	keys = new Map<number, number>()
	/** What is shown comes from the last visit and may be old. */
	stale = false
	/** Left for good: nothing of it is kept. */
	forget = false
	private top = 0
	private readTo = 0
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
	private out: { to: string, data: any }[] = []
	private flushTimer = 0
	private subs = new Set<() => void>()

	constructor(public token: string) {
		if (location.hostname === 'localhost') (window as any).__rtvConn = this // for the tests
		window.addEventListener('pagehide', this.bye)
		document.addEventListener('visibilitychange', this.wake)
	}

	subscribe(fn: () => void) { this.subs.add(fn); return () => { this.subs.delete(fn) } }
	emit() { this.subs.forEach((f) => f()) }
	get headers(): Record<string, string> { return this.sid ? { 'X-RoundTable-Sid': this.sid, 'X-RoundTable-Key': this.key } : {} }
	api<T = any>(method: string, path: string, body?: unknown) { return call<T>(method, `/r/${this.token}${path}`, body, this.headers) }
	/** For answers that are not JSON. */
	async fetch(path: string) { const r = await fetch(url(`/api/r/${this.token}${path}`), { headers: { requesttoken: csrf(), ...this.headers } }); if (!r.ok) throw new ApiError('file_gone', r.status); return r }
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
	recall() { const s = kept.get(this.token); if (s) { const now = Date.now() / 1000; this.state = { ...s, call: null, cast: null, messages: s.messages.filter((m) => !m.ends || m.ends > now) }; this.stale = true; this.top = s.messages[s.messages.length - 1]?.id ?? 0 } }

	/** For members. False when this person is a visitor who has to come in by the door. */
	async enter() {
		const e = (window as any).__rtvEarly
		let j: any = null
		if (e?.token === this.token) {
			delete (window as any).__rtvEarly
			const r: Response | null = await e.answer.catch(() => null) // no answer: ask again
			if (r) { j = await r.json().catch(() => ({})); if (!r.ok) throw new ApiError(j.error ?? 'failed', r.status) }
		}
		j ??= await call('POST', `/r/${this.token}/join`, { member: true })
		if (!j.member) return false
		if (this.closed) { this.sid = j.sid; this.key = j.key; this.bye(); return true }
		this.sid = j.sid; this.key = j.key; this.admitted = j.admitted
		this.take(j.state)
		this.loop()
		return true
	}

	async open(name = '', password = '') {
		const j = await call('POST', `/r/${this.token}/join`, { name, password })
		this.sid = j.sid; this.key = j.key; this.admitted = j.admitted
		if (this.admitted) await this.refresh()
		this.loop()
		this.emit()
	}

	async refresh() { this.take(await this.api<State>('GET', '/state')) }

	private take(s: State) {
		if (this.state && !this.stale && s.room.rev < this.rev) return // an older answer that took longer
		this.skew = s.now - Date.now() / 1000
		if (this.inCall && !this.callId) this.callId = s.call?.id ?? 0
		const from = s.messages[0]?.id ?? 0, had = this.state?.messages ?? []
		// What was kept from the last visit may have been changed or deleted since: the past is fetched again when somebody goes there.
		const before = this.stale ? [] : had.filter((m) => !m.thread && m.id < from)
		if (this.stale) this.older = []
		// This answer may have been on its way when somebody wrote: what is newer than it stays.
		const newer = had.filter((m) => m.id > Math.max(s.lastId, this.stale ? this.top : 0))
		if (newer.length) { const ids = new Set(s.messages.map((m) => m.id)); s.messages = [...s.messages, ...newer.filter((m) => !ids.has(m.id))] }
		if (before.length) this.older = [...this.older.filter((m) => m.id < before[0].id), ...before]
		this.state = settle(this.state, s); this.stale = false; this.rev = s.room.rev; this.last = Math.max(this.last, s.lastId)
		this.arrived(s.messages)
		this.emit()
		// The call is over: whoever is still here has its minutes written. The server lets only one of them do it.
		if (s.speech.due && this.member && this.minuted !== s.speech.callId) { this.minuted = s.speech.callId; this.api('POST', `/calls/${s.speech.callId}/summary`, { auto: true }).then(() => this.refresh()).catch(() => {}) }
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
			if (!this.pending.length) return
			if (this.keys.has(m.id) || m.actor !== this.me || m.at < this.pending[0].at - 60) continue
			const p = this.pending.find((x) => x.body === m.body && x.thread === m.thread && x.replyTo === m.replyTo)
			if (p) { this.keys.set(m.id, p.id); this.pending = this.pending.filter((x) => x !== p) }
		}
	}

	/** Says something. It stands there at once; the server hears it a moment later. */
	async say(body: string, replyTo = 0, thread = 0) {
		const s = this.state!, id = -Date.now() - Math.random(), p: Message = { id, actor: s.me.id, name: s.me.name, kind: 'text', body, meta: null, replyTo, at: Math.floor(this.now()), edited: false, deleted: false, reacts: [], thread, pinned: false, ends: 0, replies: null }
		this.pending = [...this.pending, p]
		this.emit()
		try {
			// One after the other, so that they arrive in the order they were written.
			const sent = this.line.then(() => this.api<Message>('POST', '/messages', { body, replyTo, thread }))
			this.line = sent.catch(() => {})
			const m = await sent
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
	}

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
	async back(around = 0) {
		const first = this.older[0] ?? this.state?.messages.find((m) => !m.thread)
		if (!first) return false
		const { messages } = await this.api<{ messages: Message[] }>('GET', `/messages?before=${first.id}${around ? '&around=' + around : ''}`)
		this.older = [...messages, ...this.older]
		this.emit()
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
	private wake = () => { if (!document.hidden) this.soon() }
	private reached = false
	private nudged = 0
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
		if (this.closed || this.busy || !this.sid) return // not in yet
		this.busy = true
		try {
			const visible = !document.hidden, read = visible ? this.last : 0
			this.live.here = visible
			const r = await this.api('POST', '/sync', { after: this.last, inCall: this.inCall, callId: this.inCall ? this.callId : 0, live: this.live, read })
			const was = this.error
			this.error = ''
			if (read > this.readTo) { this.readTo = read; dispatchEvent(new Event('rtv-chats')) }
			this.reached = !!r.called
			if (r.admitted && !this.admitted) { this.admitted = true; await this.refresh() }
			if (r.admitted) {
				// Who just said goodbye may still be on the list of an answer that was already on its way.
				this.sessions = r.sessions.map((s: Session) => (Date.now() - (this.gone.get(s.sid) ?? 0) < 4000 ? { ...s, inCall: false } : s))
				if (r.reads) this.reads = r.reads
				if (r.messages.length || this.sessions.some((x) => x.typing && x.sid !== this.sid)) this.lively = Date.now()
				if (r.messages.length && this.state) {
					this.add(r.messages)
					this.last = Math.max(this.last, ...r.messages.map((m: Message) => m.id))
				}
				if (this.state && r.cast !== undefined && !same(this.state.cast, r.cast)) this.state = { ...this.state, cast: r.cast }
				this.onSessions()
				for (const s of r.signals) this.onSignal(s.from, s.data)
				if (r.rev !== this.rev) await this.refresh()
			}
			// Nothing new, nothing to draw. Only what shows the time wants a stroke now and then.
			const as = JSON.stringify([this.sessions, this.reads, r.messages?.length ? this.last : 0, this.admitted, this.state?.cast])
			if (was || this.inCall || as !== this.seenAs || Date.now() - this.drawn > 20000) { this.seenAs = as; this.drawn = Date.now(); this.emit() }
		} catch (e) {
			const key = e instanceof ApiError ? e.key : 'offline'
			if (key === 'join_first' && boot().uid) {
				// The laptop slept too long: come back quietly with a new session.
				await this.open().catch(() => {})
			}
			if (key !== this.error) { this.error = key; this.emit() }
		}
		this.busy = false
		if (this.closed) return
		if (this.again) { this.again = false; this.timer = window.setTimeout(() => this.loop(), 60) } else this.timer = window.setTimeout(() => this.loop(), this.delay())
	}

	signal(to: string, data: any) {
		this.out.push({ to, data })
		clearTimeout(this.flushTimer)
		this.flushTimer = window.setTimeout(() => {
			const signals = this.out.splice(0)
			this.api('POST', '/signal', { signals }).catch(() => { /* the next connection attempt sends it again */ })
		}, 40)
	}

	private bye = () => {
		if (this.sid) fetch(url(`/api/r/${this.token}/leave`), { method: 'POST', keepalive: true, headers: { ...this.headers, requesttoken: csrf() } }).catch(() => {})
	}

	close() {
		this.closed = true
		if (this.error && this.error !== 'offline') this.forget = true
		if (this.forget) keep(this.token, null)
		else if (this.state && this.member && !this.stale) keep(this.token, { ...this.state, messages: this.state.messages.slice(-200), me: { ...this.state.me, lastRead: Math.max(this.state.me.lastRead ?? 0, this.last) } })
		clearTimeout(this.timer); clearTimeout(this.nudging)
		window.removeEventListener('pagehide', this.bye)
		document.removeEventListener('visibilitychange', this.wake)
		this.bye()
		this.subs.clear()
	}
}
