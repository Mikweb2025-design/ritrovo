import { remote, tune, type Remote, type Tracks, type Transport } from './transport'

interface Link { pc: RTCPeerConnection, dc: RTCDataChannel, epoch: string, theirs: string, pending: RTCIceCandidateInit[], r: Remote, retry: number, born: number, down: number }

/**
 * Browser to browser. The side with the greater session id always offers, with three fixed lanes
 * (voice, camera, screen). Everything later is a track swap, so nothing has to be negotiated again.
 */
export class Mesh implements Transport {
	readonly kind = 'direct'
	remotes = new Map<string, Remote>()
	onChange = () => {}
	onData: (from: string, data: any) => void = () => {}
	private links = new Map<string, Link>()
	private tracks: Tracks = { audio: null, video: null, screen: null }
	private epoch = Math.random().toString(36).slice(2, 10)
	private made = 0
	private waits = new Map<string, number>()
	/** A slow line gets more time with every try. */
	private patience(sid: string) { return Math.min(30000, 8000 * 1.5 ** (this.waits.get(sid) ?? 0)) }
	private timers = new Set<number>()

	constructor(private sid: string, private ice: RTCIceServer[], private out: (to: string, data: any) => void) {}

	setTracks(t: Tracks) {
		this.tracks = t
		this.links.forEach((l) => this.attach(l))
	}

	private attach(l: Link) {
		const [a, v, s] = l.pc.getTransceivers()
		if (!a || !v || !s) return
		const set = (tr: RTCRtpTransceiver, track: MediaStreamTrack | null, kind: 'audio' | 'video' | 'screen') => {
			if (tr.direction !== 'sendrecv' && tr.direction !== 'stopped') tr.direction = 'sendrecv'
			if (tr.sender.track !== track) tr.sender.replaceTrack(track).then(() => tune(tr.sender, kind, this.links.size)).catch(() => {})
		}
		set(a, this.tracks.audio, 'audio'); set(v, this.tracks.video, 'video'); set(s, this.tracks.screen, 'screen')
	}

	update(sids: string[]) {
		const want = new Set(sids.filter((s) => s !== this.sid))
		for (const sid of [...this.links.keys()]) if (!want.has(sid)) this.drop(sid)
		for (const sid of want) {
			const l = this.links.get(sid)
			// A first message can get lost while somebody changes the group: start over instead of waiting for ever.
			// The same when an offer or its answer is lost between two networks: no state changes then, so nothing else would notice.
			if (l && this.sid > sid && !l.r.ready && Date.now() - l.down > this.patience(sid)) { this.waits.set(sid, (this.waits.get(sid) ?? 0) + 1); this.offer(sid); continue }
			if (l) continue
			if (this.sid > sid) this.offer(sid)
			else this.out(sid, { t: 'hello', epoch: this.make(sid).epoch })
		}
	}

	private make(sid: string): Link {
		this.drop(sid)
		const pc = new RTCPeerConnection({ iceServers: this.ice, bundlePolicy: 'max-bundle' })
		const r = remote(sid)
		const dc = pc.createDataChannel('roundtable', { negotiated: true, id: 1 })
		const l: Link = { pc, dc, epoch: `${this.epoch}.${++this.made}`, theirs: '', pending: [], r, retry: 0, born: Date.now(), down: Date.now() }
		dc.onmessage = (e) => { try { this.onData(sid, JSON.parse(e.data)) } catch { /* not ours */ } }
		pc.onicecandidate = (e) => { if (e.candidate) this.out(sid, { t: 'ice', c: e.candidate.toJSON(), epoch: this.epoch }) }
		pc.ontrack = (e) => {
			const lane = pc.getTransceivers().indexOf(e.transceiver)
			;(lane === 2 ? r.screen : r.cam).addTrack(e.track)
			this.onChange()
		}
		pc.onconnectionstatechange = () => {
			if (r.ready && pc.connectionState !== 'connected') l.down = Date.now() + 4000 // it often comes back by itself
			r.ready = pc.connectionState === 'connected'
			r.failed = pc.connectionState === 'failed'
			if (r.ready) { l.retry = 0; this.waits.delete(sid); this.fit() }
			if (r.failed && this.links.get(sid) === l && l.retry++ < 6) {
				const id = window.setTimeout(() => {
					this.timers.delete(id)
					if (this.links.get(sid) !== l) return
					if (this.sid > sid) this.negotiate(sid, l, true)
				}, 800 * l.retry)
				this.timers.add(id)
			}
			this.onChange()
		}
		this.links.set(sid, l); this.remotes.set(sid, r)
		this.onChange()
		return l
	}

	/** Whoever comes or goes changes how much every line may carry. */
	private fit() { for (const l of this.links.values()) if (l.r.ready) l.pc.getTransceivers().forEach((tr, i) => tune(tr.sender, (['audio', 'video', 'screen'] as const)[i], this.links.size)) }

	private async offer(sid: string) {
		const l = this.make(sid)
		l.pc.addTransceiver('audio', { direction: 'sendrecv' })
		l.pc.addTransceiver('video', { direction: 'sendrecv' })
		l.pc.addTransceiver('video', { direction: 'sendrecv' })
		this.attach(l)
		await this.negotiate(sid, l, false)
	}

	private async negotiate(sid: string, l: Link, iceRestart: boolean) {
		try {
			await l.pc.setLocalDescription(await l.pc.createOffer({ iceRestart }))
			this.out(sid, { t: 'offer', sdp: l.pc.localDescription!.sdp, epoch: l.epoch })
		} catch { /* closed meanwhile */ }
	}

	async signal(from: string, d: any) {
		let l = this.links.get(from)
		try {
			if (d.t === 'hello' && this.sid > from) {
				// They left and came back: the old line is dead even if it does not know yet.
				if (l && l.theirs && l.theirs !== d.epoch) await this.offer(from)
				else if (!l) await this.offer(from)
				l = this.links.get(from)
				if (l) l.theirs = d.epoch
			} else if (d.t === 'offer') {
				if (!l || (l.theirs && l.theirs !== d.epoch)) l = this.make(from)
				l.theirs = d.epoch
				await l.pc.setRemoteDescription({ type: 'offer', sdp: d.sdp })
				this.attach(l)
				await l.pc.setLocalDescription(await l.pc.createAnswer())
				this.out(from, { t: 'answer', sdp: l.pc.localDescription!.sdp, epoch: l.epoch, re: d.epoch })
				await this.drain(l)
			} else if (d.t === 'answer' && l && (!d.re || d.re === l.epoch) && // not the late answer to an earlier offer
				 l.pc.signalingState === 'have-local-offer') {
				l.theirs = d.epoch
				await l.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp })
				await this.drain(l)
			} else if (d.t === 'ice' && l) {
				if (l.pc.remoteDescription) await l.pc.addIceCandidate(d.c)
				else l.pending.push(d.c)
			}
		} catch (e) {
			console.debug('roundtable: signal ignored', e)
		}
	}

	private async drain(l: Link) { for (const c of l.pending.splice(0)) await l.pc.addIceCandidate(c).catch(() => {}) }

	private drop(sid: string) {
		const l = this.links.get(sid)
		if (!l) return
		this.links.delete(sid); this.remotes.delete(sid)
		l.pc.onconnectionstatechange = l.pc.onicecandidate = l.pc.ontrack = null
		l.pc.close()
		this.fit(); this.onChange()
	}

	send(data: any) { const s = JSON.stringify(data); this.links.forEach((l) => { if (l.dc.readyState === 'open') l.dc.send(s) }) }
	close() { this.timers.forEach(clearTimeout); [...this.links.keys()].forEach((s) => this.drop(s)) }
}
