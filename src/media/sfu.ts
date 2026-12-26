import { layers, remote, spread, tune, type Remote, type Size, type Tracks, type Transport } from './transport'

export interface ServerInfo { url: string, backend: string, ticket: string, room: string }
type Lane = 'video' | 'screen'
interface Pub { pc: RTCPeerConnection, pending: RTCIceCandidateInit[] }
/** So often in a row the way to the server may fail before the whole connection is made anew. */
const FAILS = 2
interface Sub { pc: RTCPeerConnection, sid: string, pending: RTCIceCandidateInit[], streamId?: string, size?: Size, since?: number, tries?: number, least?: Size, leastAt?: number, pause?: number, bytes?: number, looked?: number }

/**
 * Speaks the protocol of the Nextcloud signaling server, the one Talk uses for large calls:
 * everybody sends once, the server passes it on.
 */
export class Sfu implements Transport {
	readonly kind = 'server'
	remotes = new Map<string, Remote>()
	onChange = () => {}
	onData: (from: string, data: any) => void = () => {}
	private ws!: WebSocket
	private own = ''
	private pubs = new Map<Lane, Pub>()
	private subs = new Map<string, Sub>()
	private toSid = new Map<string, string>()
	private toRemote = new Map<string, string>()
	private tracks: Tracks = { audio: null, video: null, screen: null }
	private want = new Set<string>()
	private closed = false
	private joined = false
	private inside = false // the server counts us as in the call; before that it refuses to give or take streams
	private asked = new Map<string, number>()
	private timer = 0
	private fails = 0
	private dark = 0 // the same for the shared screen alone: it must not take the voice with it
	/** Something really went through. */
	proven = false
	private sharing = new Set<string>()

	constructor(private sid: string, private ice: RTCIceServer[], private info: ServerInfo, private entered: () => Promise<unknown>, private silent = false) {}

	connect(): Promise<void> {
		return new Promise((ok, fail) => {
			const giveUp = window.setTimeout(() => { fail(new Error('timeout')); this.close() }, 8000)
			this.ws = new WebSocket(this.info.url)
			this.ws.onopen = () => this.tx({ type: 'hello', hello: { version: '1.0', auth: { url: this.info.backend, params: { ticket: this.info.ticket } } } })
			this.ws.onerror = () => { clearTimeout(giveUp); fail(new Error('unreachable')) }
			this.ws.onclose = () => { clearTimeout(giveUp); fail(new Error('closed')); if (this.joined && !this.closed) this.onLost() }
			this.ws.onmessage = (e) => {
				const m = JSON.parse(e.data)
				if (m.type === 'error' && this.joined) return // one request refused, nudge() asks again
				if (m.type === 'error' || m.type === 'bye') { clearTimeout(giveUp); fail(new Error(m.error?.code ?? 'bye')); if (!this.joined) this.close(); return }
				if (m.type === 'hello') { this.own = m.hello.sessionid; this.tx({ type: 'room', room: { roomid: this.info.room, sessionid: this.sid } }) }
				if (m.type === 'room' && !this.joined) { 
					this.joined = true
					// Sending is only allowed to those the server counts as in the call, so first enter, then publish.
					this.entered().then(() => { clearTimeout(giveUp); if (this.closed) return; this.inside = true; if (!this.silent) this.publish('video'); this.timer = window.setInterval(() => this.nudge(), 2500); ok(); this.nudge() }, (e) => { clearTimeout(giveUp); fail(e); this.close() })
				}
				if (m.type === 'event') this.event(m.event)
				if (m.type === 'message') this.message(m.message.sender.sessionid, m.message.data)
			}
		})
	}

	onLost: () => void = () => {}
	private tx(m: any) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)) }
	private to(session: string, data: any) { this.tx({ type: 'message', message: { recipient: { type: 'session', sessionid: session }, data } }) }

	private event(e: any) {
		if (e.target !== 'room') return
		if (e.type === 'join') {
			for (const j of e.join) {
				const sid = j.user?.sid ?? String(j.userid ?? '').replace(/^roundtable:/, '')
				if (sid && j.sessionid !== this.own) { this.toSid.set(j.sessionid, sid); this.toRemote.set(sid, j.sessionid) }
			}
			this.nudge()
		}
		if (e.type === 'leave') for (const s of e.leave) { const sid = this.toSid.get(s); this.toSid.delete(s); if (sid && this.toRemote.get(sid) === s) { this.toRemote.delete(sid); this.unsub(sid) } }
	}

	private pc() { return new RTCPeerConnection({ iceServers: this.ice, bundlePolicy: 'max-bundle' }) }

	private async publish(lane: Lane) {
		const old = this.pubs.get(lane)
		old?.pc.close()
		const pc = this.pc(), pub: Pub = { pc, pending: [] }
		this.pubs.set(lane, pub)
		if (lane === 'video') {
			pc.addTransceiver(this.tracks.audio ?? 'audio', { direction: 'sendonly' })
			pc.addTransceiver(this.tracks.video ?? 'video', { direction: 'sendonly', sendEncodings: layers() })
		} else pc.addTransceiver(this.tracks.screen!, { direction: 'sendonly' })
		pc.onicecandidate = (e) => { if (e.candidate) this.to(this.own, { type: 'candidate', roomType: lane, payload: { candidate: e.candidate.toJSON() }, to: this.own }) }
		pc.onconnectionstatechange = () => {
			if (pc.connectionState === 'connected') { if (lane === 'screen') this.dark = 0; else this.fails = 0; this.proven = true; pc.getSenders().forEach((s, i) => { if (lane === 'screen' || !i) tune(s, lane === 'screen' ? 'screen' : 'audio', 1) }); if (lane === 'video') this.fan(true); this.send({ k: 'pub', lane }) }
			// Another network: the socket may look alive for minutes and is not.
			if (pc.connectionState === 'failed') down()
		}
		const down = () => {
			if (this.closed || this.pubs.get(lane) !== pub) return
			if (lane === 'screen') { if (++this.dark > FAILS) { pc.close(); this.pubs.delete('screen'); this.dark = 0; return } } else if (++this.fails > FAILS) { this.onLost(); return }
			window.setTimeout(() => { if (!this.closed && this.pubs.get(lane) === pub) void this.publish(lane) }, 1000)
		}
		// An offer nobody answers never fails by itself, and nobody would hear or see this person.
		window.setTimeout(() => { if (pc.signalingState === 'have-local-offer') down() }, 12000)
		await pc.setLocalDescription(await pc.createOffer())
		this.to(this.own, { type: 'offer', roomType: lane, payload: { type: 'offer', sdp: pc.localDescription!.sdp }, to: this.own })
	}

	setTracks(t: Tracks) {
		const before = this.tracks
		this.tracks = t
		const v = this.pubs.get('video')
		if (v) { const [a, c] = v.pc.getSenders(); a?.replaceTrack(t.audio).catch(() => {}); c?.replaceTrack(t.video).catch(() => {}) }
		if (t.screen && t.screen !== before.screen && this.inside && !this.silent) this.publish('screen')
		if (!t.screen && this.pubs.has('screen')) { this.pubs.get('screen')!.pc.close(); this.pubs.delete('screen'); this.send({ k: 'unscreen' }) }
	}

	update(sids: string[], sharing: string[] = []) {
		this.sharing = new Set(sharing)
		this.want = new Set(sids.filter((s) => s !== this.sid))
		for (const sid of [...this.remotes.keys()]) if (!this.want.has(sid)) this.unsub(sid)
		for (const sid of this.want) if (!this.remotes.has(sid)) { this.remotes.set(sid, remote(sid)); this.onChange() }
		this.fan()
		this.nudge()
	}

	private wide = false
	private others = false
	private fold = 0
	private renewed = new Map<string, number>()
	private sizes = new Map<string, Size>()
	/** Sends all three sizes from three people on. Whoever watches may choose a smaller one only from four on, so it is certainly there. */
	private fan(again = false) {
		const many = this.others || this.want.size > 1, s = this.pubs.get('video')?.pc.getSenders()[1]
		const set = () => { const x = this.pubs.get('video')?.pc.getSenders()[1]; if (x && !spread(x, this.wide)) tune(x, 'video', 1) }
		if (s && (again || many !== this.wide)) {
			clearTimeout(this.fold); this.wide = many
			// The small ones stop later than they are needed: whoever still watches one first has to change over.
			if (many || again) set(); else this.fold = window.setTimeout(set, 6000)
		}
		this.subs.forEach((x, id) => { if (id.startsWith('video')) this.pick(x) })
	}
	crowd(on: boolean) { if (on !== this.others) { this.others = on; this.fan() } }
	size(sid: string, n: Size) { if (this.sizes.get(sid) !== n) { this.sizes.set(sid, n); const x = this.subs.get('video' + sid); if (x) this.pick(x) } }
	private pick(x: Sub) {
		const n = this.sizes.get(x.sid) ?? 1, size: Size = n && this.want.size < 3 ? 3 : n && x.least && Date.now() < x.leastAt! ? Math.max(n, x.least) as Size : n, to = this.toRemote.get(x.sid)
		if (x.size === size || !to || x.pc.connectionState !== 'connected') return
		x.size = size; x.since = Date.now()
		// The voice keeps coming in any case; only the picture rests while nobody sees it.
		this.to(to, { type: 'selectStream', roomType: 'video', sid: x.streamId, payload: size ? { video: true, substream: size - 1, temporal: size === 1 ? 1 : 2 } : { video: false } })
	}

	/** Ask for streams that are still missing; a publisher may simply have been slower than we were. */
	private nudge() {
		for (const sid of this.want) this.ask(sid, 'video')
		// Whoever comes later never heard that a screen is being shared.
		for (const sid of this.sharing) if (this.want.has(sid)) this.ask(sid, 'screen')
		this.subs.forEach((x, id) => { if (id.startsWith('video') && x.size) void this.look(x) })
	}

	/** A picture that should come and does not: a busy or weak device leaves out the small sizes, and the server never offers a larger one by itself. */
	private async look(x: Sub) {
		if (x.pc.connectionState !== 'connected' || Date.now() - x.since! < 2200 || Date.now() - (x.looked ?? 0) < 2000) return // two looks in quick succession would take any picture for a still one
		x.looked = Date.now()
		let bytes = 0
		try { const rx = x.pc.getReceivers().find((r) => r.track?.kind === 'video'); if (rx) for (const s of (await rx.getStats()).values()) if (s.type === 'inbound-rtp' && s.kind === 'video') bytes += s.bytesReceived ?? 0 } catch { return }
		const still = bytes === x.bytes; x.bytes = bytes
		if (this.closed || !this.sizes.get(x.sid) || this.subs.get('video' + x.sid) !== x) return
		if (!still) { x.tries = 0; if (x.least && Date.now() > x.leastAt!) { x.least = undefined; this.pick(x) } return }
		x.tries = (x.tries ?? 0) + 1
		if (x.size! < 3) { x.least = (x.size! + 1) as Size; x.pause = Math.min(300000, (x.pause ?? 2000) * (x.pause && Date.now() < (x.leastAt ?? 0) ? 1 : 4)); x.leastAt = Date.now() + x.pause; this.pick(x) } // small sizes begin a moment later than large ones; whoever never sends them is asked ever more rarely
		else if (x.tries < 3 || x.tries % 8 === 0) { x.size = undefined; this.pick(x) }
		// Taking it anew also interrupts the voice for a moment, so that happens once and not again for a long time: the camera itself may stand still.
		else if (x.tries === 3 && Date.now() - (this.renewed.get(x.sid) ?? -1e9) > 600000) { this.renewed.set(x.sid, Date.now()); this.ask(x.sid, 'video', true) }
	}

	private ask(sid: string, lane: Lane, force = false) {
		const session = this.toRemote.get(sid), id = lane + sid, now = Date.now()
		if (!session || !this.inside || (!force && this.subs.get(id)?.pc.connectionState === 'connected') || now - (this.asked.get(id) ?? 0) < (force ? 300 : 4000)) return
		this.asked.set(id, now)
		this.to(session, { type: 'requestoffer', roomType: lane })
	}

	private async message(from: string, d: any) {
		if (!d) return
		const sid = this.toSid.get(from)
		const lane: Lane = d.roomType === 'screen' ? 'screen' : 'video'
		try {
			if (d.type === 'answer') {
				const p = this.pubs.get(lane)
				if (p && p.pc.signalingState === 'have-local-offer') { await p.pc.setRemoteDescription(d.payload); for (const c of p.pending.splice(0)) await p.pc.addIceCandidate(c) }
			} else if (d.type === 'offer' && sid && this.want.has(sid)) {
				await this.subscribe(from, sid, lane, d)
			} else if (d.type === 'candidate') {
				const c = d.payload?.candidate
				const box = from === this.own ? this.pubs.get(lane) : this.subs.get(lane + sid)
				if (c && box) { if (box.pc.remoteDescription) await box.pc.addIceCandidate(c); else box.pending.push(c) }
			} else if (d.type === 'roundtable' && sid) {
				if (d.data.k === 'pub') { if (this.want.has(sid)) this.ask(sid, d.data.lane, true) }
				else if (d.data.k === 'unscreen') this.unscreen(sid)
				else this.onData(sid, d.data)
			}
		} catch (e) { console.debug('roundtable: media message ignored', e) }
	}

	private async subscribe(from: string, sid: string, lane: Lane, d: any) {
		this.subs.get(lane + sid)?.pc.close()
		const pc = this.pc(), sub: Sub = { pc, sid, pending: [], streamId: d.sid }
		this.subs.set(lane + sid, sub)
		const r = this.remotes.get(sid) ?? remote(sid)
		this.remotes.set(sid, r)
		const target = lane === 'screen' ? r.screen : r.cam
		target.getTracks().forEach((x) => target.removeTrack(x))
		pc.ontrack = (e) => { target.addTrack(e.track); this.onChange() }
		pc.onicecandidate = (e) => { if (e.candidate) this.to(from, { type: 'candidate', roomType: lane, sid: d.sid, payload: { candidate: e.candidate.toJSON() } }) }
		pc.onconnectionstatechange = () => {
			if (lane === 'video' && pc.connectionState === 'connected') this.pick(sub)
			if (lane === 'video') { r.ready = pc.connectionState === 'connected'; r.failed = pc.connectionState === 'failed' }
			// An audience sends nothing that could fail: what it receives tells whether the way is still open.
			if (this.silent && pc.connectionState === 'connected') { this.fails = 0; this.proven = true }
			if (this.silent && pc.connectionState === 'failed' && !this.closed && this.subs.get(lane + sid) === sub && ++this.fails > FAILS) { this.onLost(); return }
			if (pc.connectionState === 'failed') this.ask(sid, lane, true)
			this.onChange()
		}
		await pc.setRemoteDescription(d.payload)
		for (const c of sub.pending.splice(0)) await pc.addIceCandidate(c)
		await pc.setLocalDescription(await pc.createAnswer())
		this.to(from, { type: 'answer', roomType: lane, sid: d.sid, payload: { type: 'answer', sdp: pc.localDescription!.sdp } })
	}

	private unscreen(sid: string) {
		this.subs.get('screen' + sid)?.pc.close(); this.subs.delete('screen' + sid)
		const r = this.remotes.get(sid)
		r?.screen.getTracks().forEach((x) => r.screen.removeTrack(x))
		this.onChange()
	}

	private unsub(sid: string) {
		this.unscreen(sid)
		this.subs.get('video' + sid)?.pc.close(); this.subs.delete('video' + sid)
		this.remotes.delete(sid); this.sizes.delete(sid); this.asked.delete('video' + sid)
		this.onChange()
	}

	signal() { /* everything arrives over the socket */ }
	send(data: any) { this.tx({ type: 'message', message: { recipient: { type: 'room' }, data: { type: 'roundtable', data } } }) }

	/** Newcomers must learn that a screen is already being shared. */
	announce() { if (this.pubs.has('screen')) this.send({ k: 'pub', lane: 'screen' }) }

	close() {
		this.closed = true
		clearInterval(this.timer); clearTimeout(this.fold)
		this.tx({ type: 'bye', bye: {} })
		this.ws?.close()
		this.pubs.forEach((p) => p.pc.close()); this.subs.forEach((s) => s.pc.close())
		this.pubs.clear(); this.subs.clear(); this.remotes.clear()
	}
}
