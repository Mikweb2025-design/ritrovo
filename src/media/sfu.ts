import { remote, tune, type Remote, type Tracks, type Transport } from './transport'

export interface ServerInfo { url: string, backend: string, ticket: string, room: string }
type Lane = 'video' | 'screen'
interface Pub { pc: RTCPeerConnection, pending: RTCIceCandidateInit[] }
interface Sub { pc: RTCPeerConnection, sid: string, pending: RTCIceCandidateInit[], streamId?: string }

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
				if (m.type === 'error' || m.type === 'bye') { clearTimeout(giveUp); fail(new Error(m.error?.code ?? 'bye')); return }
				if (m.type === 'hello') { this.own = m.hello.sessionid; this.tx({ type: 'room', room: { roomid: this.info.room, sessionid: this.sid } }) }
				if (m.type === 'room' && !this.joined) { 
					this.joined = true
					// Sending is only allowed to those the server counts as in the call, so first enter, then publish.
					this.entered().then(() => { clearTimeout(giveUp); this.inside = true; if (!this.silent) this.publish('video'); this.timer = window.setInterval(() => this.nudge(), 2500); ok(); this.nudge() }, (e) => { clearTimeout(giveUp); fail(e); this.close() })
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
			pc.addTransceiver(this.tracks.video ?? 'video', { direction: 'sendonly' })
		} else pc.addTransceiver(this.tracks.screen!, { direction: 'sendonly' })
		pc.onicecandidate = (e) => { if (e.candidate) this.to(this.own, { type: 'candidate', roomType: lane, payload: { candidate: e.candidate.toJSON() }, to: this.own }) }
		pc.onconnectionstatechange = () => {
			if (pc.connectionState === 'connected') { pc.getSenders().forEach((s, i) => tune(s, lane === 'screen' ? 'screen' : i ? 'video' : 'audio', 1)); this.send({ k: 'pub', lane }) }
			if (pc.connectionState === 'failed' && !this.closed && this.pubs.get(lane) === pub) window.setTimeout(() => { if (!this.closed && this.pubs.get(lane) === pub) this.publish(lane) }, 1000)
		}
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

	update(sids: string[]) {
		this.want = new Set(sids.filter((s) => s !== this.sid))
		for (const sid of [...this.remotes.keys()]) if (!this.want.has(sid)) this.unsub(sid)
		for (const sid of this.want) if (!this.remotes.has(sid)) { this.remotes.set(sid, remote(sid)); this.onChange() }
		this.nudge()
	}

	/** Ask for streams that are still missing; a publisher may simply have been slower than we were. */
	private nudge() {
		for (const sid of this.want) this.ask(sid, 'video')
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
			if (lane === 'video') { r.ready = pc.connectionState === 'connected'; r.failed = pc.connectionState === 'failed' }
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
		this.remotes.delete(sid); this.asked.delete('video' + sid)
		this.onChange()
	}

	signal() { /* everything arrives over the socket */ }
	send(data: any) { this.tx({ type: 'message', message: { recipient: { type: 'room' }, data: { type: 'roundtable', data } } }) }

	/** Newcomers must learn that a screen is already being shared. */
	announce() { if (this.pubs.has('screen')) this.send({ k: 'pub', lane: 'screen' }) }

	close() {
		this.closed = true
		clearInterval(this.timer)
		this.tx({ type: 'bye', bye: {} })
		this.ws?.close()
		this.pubs.forEach((p) => p.pc.close()); this.subs.forEach((s) => s.pc.close())
		this.pubs.clear(); this.subs.clear(); this.remotes.clear()
	}
}
