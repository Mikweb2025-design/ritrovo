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
	private lively = 0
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

	async open(name = '', password = '') {
		const j = await call('POST', `/r/${this.token}/join`, { name, password })
		this.sid = j.sid; this.key = j.key; this.admitted = j.admitted
		if (this.admitted) await this.refresh()
		this.loop()
		this.emit()
	}

	async refresh() {
		const s = await this.api<State>('GET', '/state')
		if (this.state && s.room.rev < this.rev) return // an older answer that took longer
		this.skew = s.now - Date.now() / 1000
		if (this.inCall && !this.callId) this.callId = s.call?.id ?? 0
		const from = s.messages[0]?.id ?? 0, before = this.state?.messages.filter((m) => !m.thread && m.id < from) ?? []
		if (before.length) this.older = [...this.older.filter((m) => m.id < before[0].id), ...before]
		this.state = s; this.rev = s.room.rev; this.last = Math.max(this.last, s.lastId)
		this.emit()
		// The call is over: whoever is still here has its minutes written. The server lets only one of them do it.
		if (s.speech.due && this.member && this.minuted !== s.speech.callId) { this.minuted = s.speech.callId; this.api('POST', `/calls/${s.speech.callId}/summary`, { auto: true }).then(() => this.refresh()).catch(() => {}) }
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
	soon() { if (this.busy) this.again = true; else this.loop() }

	private delay() {
		// Two browsers that are just finding each other pass their first letters through the server.
		if (this.inCall) return Date.now() < this.hurry ? 300 : this.urgent ? 900 : 2500
		if (!this.admitted) return 2500
		return document.hidden ? 15000 : Date.now() - this.lively < 90000 ? 1300 : 3000
	}

	private async loop() {
		clearTimeout(this.timer)
		if (this.closed || this.busy) return
		this.busy = true
		try {
			const visible = !document.hidden
			this.live.here = visible
			const r = await this.api('POST', '/sync', { after: this.last, inCall: this.inCall, callId: this.inCall ? this.callId : 0, live: this.live, read: visible ? this.last : 0 })
			this.error = ''
			if (r.admitted && !this.admitted) { this.admitted = true; await this.refresh() }
			if (r.admitted) {
				// Who just said goodbye may still be on the list of an answer that was already on its way.
				this.sessions = r.sessions.map((s: Session) => (Date.now() - (this.gone.get(s.sid) ?? 0) < 4000 ? { ...s, inCall: false } : s))
				if (r.reads) this.reads = r.reads
				if (r.messages.length || this.sessions.some((x) => x.typing && x.sid !== this.sid)) this.lively = Date.now()
				if (r.messages.length && this.state) {
					const known = new Set(this.state.messages.map((m) => m.id))
					this.state = { ...this.state, messages: [...this.state.messages, ...r.messages.filter((m: Message) => !known.has(m.id))] }
					this.last = Math.max(this.last, ...r.messages.map((m: Message) => m.id))
				}
				if (this.state && r.cast !== undefined) this.state = { ...this.state, cast: r.cast }
				this.onSessions()
				for (const s of r.signals) this.onSignal(s.from, s.data)
				if (r.rev !== this.rev) await this.refresh()
			}
			this.emit()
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
		clearTimeout(this.timer)
		window.removeEventListener('pagehide', this.bye)
		document.removeEventListener('visibilitychange', this.wake)
		this.bye()
		this.subs.clear()
	}
}
