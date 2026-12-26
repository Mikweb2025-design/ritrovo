import type { RoomConn } from '../room'
import { root, token as csrf } from '../nc'
import { home, mine } from '../lang'
import { Mesh } from './mesh'
import { dress, dresser, isPlace, loadLook, saveLook, type Back, type Look } from './look'
import { Front, type Side } from './front'
import { Rewind } from './rewind'
import type { Show } from './capable'
import { Scribe, type Heard } from './scribe'
import { Sfu } from './sfu'
import { sizeFor, type Size, type Transport } from './transport'
import { loadPrefs, savePrefs, capture, audio, hush, ears, sounding, meter } from './devices'
export * from './devices'

export interface Flyer { id: number, emoji: string, sid: string }

/** What somebody is saying right now. `id` is the line in the transcript once the sentence is over. */
export interface Caption { sid: string, n: number, id: number, body: string, lang: string, end: boolean, at: number }

/** A line to one person only, beside the call. */
export interface Whisper { sid: string, line: Mesh, talk: MediaStreamTrack | null, was: boolean, waking?: boolean, quiet: (() => void) | null, at: number, mine: boolean }

/** The running call: own devices, transport, loudness, reactions and recording. */
export class Call {
	mic: MediaStreamTrack | null = null
	cam: MediaStreamTrack | null = null
	screen: MediaStreamTrack | null = null
	/** Set while the own person stands in front of the shared screen. */
	front: Front | null = null
	prefs = loadPrefs()
	transport: Transport | null = null
	speaking = ''
	levels = new Map<string, number>()
	flyers: Flyer[] = []
	captions: Caption[] = []
	problem = ''
	pushTalk = false
	joinedAt = 0
	recorder: { stop: () => Promise<void>, startedAt: number, auto: boolean } | null = null
	/** What the stage has open besides faces, for the film. */
	show: Show | null = null
	/** Whoever points does not hear about it from the others. */
	onPoint: ((owner: string, x: number, y: number) => void) | null = null
	/** The sound of what I share. It travels together with my voice. */
	tone: MediaStreamTrack | null = null
	private blend: { out: MediaStreamTrack, to: MediaStreamAudioDestinationNode, mic: MediaStreamTrack | null, src: MediaStreamAudioSourceNode | null, tone: MediaStreamAudioSourceNode } | null = null
	saving = false
	/** Everybody decides alone whether their own voice is written down. */
	writeMe = true
	onParty: (sid: string) => void = () => {}
	private ears = new Map<string, Set<(from: string, d: any) => void>>()
	private ending: Promise<void> | null = null
	/** Who has left their chair; the outline behind the background tells. */
	away = new Set<string>()
	/** Somebody asks everyone to sit in the same place. */
	place: { from: string, back: Back } | null = null
	private awayAt = 0
	/** Who followed whom, for the constellation. `n` counts the changes. */
	flow = { n: 0, from: '', to: '', pairs: new Map<string, number>(), talk: new Map<string, number>() }
	private spokeAt = 0
	private beat = 0
	readonly rewind = new Rewind()
	whisper: Whisper | null = null
	/** Those who whisper with somebody; with whom stays between them. */
	whisperers = new Set<string>()
	private ice: RTCIceServer[] = []
	private whAt = new Map<string, number>()
	onOver: () => void = () => {}
	/** 0 is the main room. */
	group = 0
	/** Only watching a livestream: nothing of one's own is sent. */
	seat = false
	private movedAt = 0
	private turn = 0
	/** What arrives while the connection to a new group is still being made. */
	private early: [string, any][] = []
	private scribe: Scribe | null = null
	/** An absent person is being played: what the loudspeaker says is not what I say. */
	chair = false
	/** This device reads something aloud that belongs to its own words: the microphone must not write that down again. */
	hold = false
	/** Somebody waits for the translation of what I say: a short pause ends the sentence. */
	brisk = false
	/** I am speaking right now. */
	talking() { return !!this.scribe && this.scribe.silent() < 0.7 }
	/** Two people share this device: the language of the one whose turn it is. */
	tongue = ''
	/** Sentences are numbered through, also when writing down was off for a while. */
	private saidUpTo = Math.floor(Date.now() / 1000) // never the same number twice, also after leaving and coming back
	private meters = new Map<string, { track: MediaStreamTrack, level: () => number, stop: () => void, dead: () => boolean }>()
	private direct: (() => void) | null = null
	private tick = 0
	private flyId = 0
	private quiet = 0
	private lastTalk = 0

	constructor(public conn: RoomConn) { if (location.hostname === 'localhost') (window as any).__rtvCall = this } // for the tests

	async start(tracks: { mic: MediaStreamTrack | null, cam: MediaStreamTrack | null }) {
		this.seat = this.conn.seat
		this.mic = tracks.mic; this.cam = tracks.cam; this.dressed(); this.conn.entering = true
		this.joinedAt = this.conn.now()
		void this.awake(); document.addEventListener('visibilitychange', this.awake); sounding(1); audio().resume().catch(() => {}); ears(); this.answered(); this.mind('mic'); this.mind('cam')
		await this.link()
		if (this.ending) return
		this.conn.onSignal = (f, d) => { if (d?.w) this.whispered(f, d); else if (this.transport) this.transport.signal(f, d); else this.early.push([f, d]) }
		this.conn.onSessions = () => this.sync()
		this.conn.poke = () => this.transport?.send({ k: 'poke' })
		this.conn.inCall = true
		this.flags()
		this.conn.soon()
		this.tick = window.setInterval(() => this.listen(), 100)
	}

	/** Whatever still rings in another window of this browser may stop. */
	private answered() { try { const c = new BroadcastChannel('roundtable-ring'); c.postMessage(''); c.close() } catch { /* an old browser */ } }

	/** Connects with those in the same group. Called again whenever this window is moved to another one. */
	private async link(patient = false) {
		const turn = ++this.turn
		const cfg = await this.conn.api('POST', '/media')
		if (turn !== this.turn) return
		this.ice = cfg.ice; this.sid = this.conn.sid
		if (cfg.server && !this.conn.live.direct) {
			const sfu = new Sfu(this.conn.sid, cfg.ice, cfg.server, () => this.conn.api('POST', '/media/entered'), this.seat)
			try {
				await sfu.connect()
				if (turn !== this.turn) { sfu.close(); return }
				this.direct = () => this.fallback(cfg.ice)
				sfu.onLost = () => { if (this.transport !== sfu) return; sfu.close(); this.transport = null; this.conn.emit(); if (this.seat) return this.again(500 + Math.random() * 2500); this.misses = sfu.proven ? 0 : this.misses + 1; this.rejoin(this.misses) }
				this.use(sfu)
			} catch (e) {
				sfu.close()
				if (turn !== this.turn) return
				if (this.seat) { window.setTimeout(() => { if (turn === this.turn && !this.ending) this.link().catch(() => { this.lost(); this.again(4000) }) }, 3000); return } // an audience must not pull the stage off the server
				if (patient) throw e
				console.warn('roundtable: media server not usable, connecting directly', e)
				this.conn.live.direct = true
				this.use(new Mesh(this.conn.sid, cfg.ice, (to, d) => this.conn.signal(to, d)))
			}
		} else this.use(new Mesh(this.conn.sid, cfg.ice, (to, d) => this.conn.signal(to, d)))
	}

	/** The session the transport was made for. */
	private sid = ''
	/** One who only changed the network must not pull everybody off the media server: first the way back is tried, a few times. */
	private misses = 0 // a server that can be reached and lets no picture through counts as well
	private rejoin(n = 0) {
		window.setTimeout(() => {
			if (!this.conn.inCall || this.ending || this.transport || this.conn.over) return
			this.link(n < 4).then(() => { if (this.problem === 'link') { this.problem = ''; this.conn.emit() } }, () => {
				if (n >= 4) this.lost()
				this.rejoin(navigator.onLine && this.conn.error !== 'offline' ? n + 1 : n) // without any network at all no try counts
			})
		}, [300, 1500, 3000, 5000][n] ?? 6000)
	}

	private lost() { this.problem = 'link'; this.conn.emit() }
	/** An audience finds back to its place by itself, not all in the same second. */
	private again(ms: number) { window.setTimeout(() => { if (this.conn.inCall && !this.ending && !this.transport && !this.conn.over) this.link().then(() => { if (this.problem === 'link') { this.problem = ''; this.conn.emit() } }, () => { this.lost(); this.again(4000) }) }, ms) }
	/** In a livestream only those on stage have a say; an audience can clap, vote and ask to see the board again. */
	private heard(from: string, k: string) { return !this.conn.cast || this.conn.sessions.some((s) => s.sid === from) || k === 'react' || (!this.seat && (k === 'vp' || k === 'bq')) }

	private use(t: Transport) {
		this.transport = t
		this.conn.hurry = Date.now() + 5000
		t.onChange = () => { this.urgent(); this.conn.emit() }
		t.onData = (from, d) => {
			if (!this.heard(from, d.k)) return
			if (d.k === 'poke') this.conn.soon()
			if (d.k === 'away' && this.away.has(from) !== !!d.on) { if (d.on) this.away.add(from); else this.away.delete(from); this.conn.emit() }
			if (d.k === 'wh' && d.on) this.whAt.set(from, Date.now())
			if (d.k === 'mute' && this.whisper?.talk && this.conn.sessions.find((s) => s.sid === from && this.isModerator(s.actor))) this.whisper.was = false // counts for the time after the whisper
			if (d.k === 'wh' && this.whisperers.has(from) !== !!d.on) { if (d.on) this.whisperers.add(from); else this.whisperers.delete(from); this.conn.emit() }
			if (d.k === 'place' && isPlace(d.b)) { this.place = { from, back: d.b }; this.conn.emit() }
			if (d.k === 'bye') { this.conn.left(from); this.sync(); this.conn.soon() }
			if (d.k === 'over' && this.conn.sessions.find((s) => s.sid === from && this.isModerator(s.actor))) { this.onOver(); return }
			this.ears.get(d.k)?.forEach((f) => f(from, d))
			if (d.k === 'cap' && !this.group && typeof d.body === 'string') this.caption(from, { n: +d.n || 0, id: +d.id || 0, body: d.body.slice(0, 900), lang: /^[a-z]{2,3}$/.test(d.lang) ? d.lang : '', end: !!d.end })
			if (d.k === 'react' && typeof d.e === 'string') this.fly(d.e.slice(0, 8), from)
			if (d.k === 'mute' && this.conn.sessions.find((s) => s.sid === from && this.isModerator(s.actor)) && this.mic?.enabled) { this.setMic(false); this.problem = 'muted' }
		}
		this.push()
		this.sync()
		for (const [f, d] of this.early.splice(0)) t.signal(f, d)
	}

	private fallback(ice: RTCIceServer[]) {
		this.conn.live.direct = true
		this.transport?.close()
		this.use(new Mesh(this.conn.sid, ice, (to, d) => this.conn.signal(to, d)))
	}

	private isModerator(actor: string) { return this.conn.state?.members.some((m) => m.id === actor && m.role !== 'member') }
	private urgent() { this.conn.urgent = !!this.conn.state?.call?.groups || [...(this.transport?.remotes.values() ?? [])].some((r) => !r.ready) || this.conn.now() - Math.max(this.joinedAt, this.movedAt) < 8 }

	private sync() {
		if (this.transport && this.sid && this.sid !== this.conn.sid) {
			// Slept so long that the server gave this window a new name. All lines carry the old one.
			for (const l of [this.away, this.whisperers]) l.delete(this.sid)
			this.levels.delete(this.sid); this.hangWhisper()
			this.transport.close(); this.transport = null; this.direct = null; this.early = []; this.sid = this.conn.sid; this.movedAt = this.conn.now()
			this.rejoin(); this.conn.emit()
			return
		}
		const own = this.conn.sessions.find((s) => s.sid === this.conn.sid)?.group ?? 0, seat = this.conn.seat
		if (own !== this.group || seat !== this.seat) {
			if (seat && !this.seat) { [this.mic, this.cam, this.screen].forEach((x) => x?.stop()); this.hushTone(); this.front?.raw.stop(); this.unfront(); this.mic = this.cam = this.screen = null; this.turns.mic++; this.turns.cam++; this.scribe?.stop(); this.scribe = null; this.recorder?.stop(); this.conn.live.hand = 0; this.flags() }
			this.seat = seat
			this.hangWhisper(); this.rewind.stop(); this.flow = { n: 0, from: '', to: '', pairs: new Map(), talk: new Map() }; this.whisperers.clear()
			this.group = own
			this.transport?.close(); this.transport = null; this.direct = null; this.speaking = ''; this.early = []
			this.joinedAt = this.joinedAt || this.conn.now(); this.movedAt = this.conn.now()
			this.link().catch(() => this.rejoin(1))
			this.conn.emit()
			return
		}
		// One who can not reach the media server would sit alone: then all of them connect directly.
		if (this.transport instanceof Sfu && this.conn.sessions.some((s) => s.inCall && (s.group ?? 0) === own && s.sid !== this.conn.sid && s.direct)) { this.direct?.(); return }
		const here = this.conn.sessions.filter((s) => s.inCall && (s.group ?? 0) === own).map((s) => s.sid)
		// Browser to browser, everybody who watches needs a line of their own.
		if (this.transport?.kind === 'direct' && !seat && this.conn.cast?.live) here.push(...(this.conn.cast.seats ?? []).map((x) => x.sid))
		// Oneself is never among the others. Counting that as new made every window ask the server three times a second for the whole call.
		const fresh = !!this.transport && here.some((s) => s !== this.conn.sid && !this.transport?.remotes.has(s))
		this.transport?.update(here, this.conn.sessions.filter((s) => s.screen && here.includes(s.sid)).map((s) => s.sid))
		if (fresh) this.conn.hurry = Date.now() + 5000
		if (fresh && this.transport instanceof Sfu) { const sfu = this.transport; window.setTimeout(() => { if (this.transport === sfu) sfu.announce() }, 1500) }
		this.urgent()
	}

	/** My voice, and the sound of what I share with it. Switching the microphone off silences only the voice. */
	private voice() {
		if (!this.tone) { if (this.blend) { this.blend.src?.disconnect(); this.blend.tone.disconnect(); this.blend.out.stop(); this.blend = null } return this.mic }
		const a = ears()
		if (this.blend && this.blend.to.context !== a) { this.blend.out.stop(); this.blend = null } // the sound system failed and began anew
		if (!this.blend) { const to = a.createMediaStreamDestination(), tone = a.createMediaStreamSource(new MediaStream([this.tone])); tone.connect(to); this.blend = { out: to.stream.getAudioTracks()[0], to, mic: null, src: null, tone } }
		const b = this.blend
		if (b.mic !== this.mic) { b.src?.disconnect(); b.mic = this.mic; b.src = this.mic ? a.createMediaStreamSource(new MediaStream([this.mic])) : null; b.src?.connect(b.to) }
		return b.out
	}
	private hushTone() { this.tone?.stop(); this.tone = null }
	private push() { this.transport?.setTracks({ audio: this.voice(), video: this.cam?.enabled ? this.cam : null, screen: this.screen }) }
	private flags() {
		Object.assign(this.conn.live, { mic: !!this.mic?.enabled, cam: !!this.cam?.enabled, screen: !!this.screen, rec: !!this.recorder })
		this.conn.soon()
		if (!this.seat) window.setTimeout(() => this.transport?.send({ k: 'poke' }), 250)
		this.conn.emit()
	}

	/** Somebody pulls out the headset or the camera: go on with another one, or at least say so. */
	private mind(kind: 'mic' | 'cam') {
		const x = this[kind], raw = kind === 'cam' ? dresser(x)?.raw ?? x : x
		raw?.addEventListener('ended', () => {
			if (this[kind] !== x || this.ending || this.seat) return
			// In the background the way back is `wakeCam`. Only at a desk another microphone takes over at once: somebody may go on talking.
			if (document.hidden && (kind === 'cam' || matchMedia('(pointer: coarse)').matches)) return
			void this.renew(kind)
		})
	}
	private async renew(kind: 'mic' | 'cam') {
		const x = this[kind]
		if (kind === 'mic' && !x?.enabled) { this.mic = null; this.push(); this.flags(); return }
		await (kind === 'mic' ? this.setMic(true) : this.setCam(true))
		if (this[kind] !== x) return
		x?.stop(); this[kind] = null; this.push(); this.flags() // nobody may believe that they are heard
	}
	/** Whoever changes their mind while a device wakes up gets the last thing they asked for. */
	private turns = { mic: 0, cam: 0 }
	async setMic(on: boolean) {
		if (this.seat) return
		if (on && this.whisper?.talk) return // what is meant for one must never reach all by a slip of the finger
		this.problem = ''
		const turn = ++this.turns.mic
		if (on && (!this.mic || this.mic.readyState === 'ended')) {
			let raw: MediaStreamTrack
			try { raw = await capture('mic', this.prefs.micId) } catch { if (turn === this.turns.mic) { this.problem = 'mic'; this.conn.emit() } return }
			if (turn !== this.turns.mic || this.ending) { raw.stop(); return }
			this.mic?.stop(); this.mic = raw; this.push(); this.mind('mic')
		}
		if (this.mic) this.mic.enabled = on
		this.prefs.mic = on; savePrefs(this.prefs); this.flags()
	}

	async setCam(on: boolean) {
		if (this.seat) return
		this.problem = ''
		const turn = ++this.turns.cam
		if (on) {
			let raw: MediaStreamTrack
			try { raw = await capture('cam', this.prefs.camId) } catch { if (turn === this.turns.cam) { this.problem = 'cam'; this.conn.emit() } return }
			if (turn !== this.turns.cam || this.ending) { raw.stop(); return }
			this.cam?.stop(); this.cam = null
			try { this.cam = dress(raw, loadLook()); this.dressed(); this.mind('cam') } catch { raw.stop(); this.problem = 'look'; this.push(); this.flags(); return }
		} else { this.cam?.stop(); this.cam = null; this.isAway(false) } // the camera light really goes off
		this.push(); this.prefs.cam = on; savePrefs(this.prefs); this.flags()
	}

	/** A phone that locks itself in the middle of a call would end it. */
	private lamp: { release(): Promise<void>, released: boolean } | null = null
	private awake = async () => {
		if (this.ending || document.hidden || (this.lamp && !this.lamp.released)) return
		try {
			const l = await (navigator as any).wakeLock?.request('screen')
			if (!l) return
			if (this.ending || (this.lamp && !this.lamp.released)) void l.release().catch(() => {}); else this.lamp = l
		} catch { /* the battery is low, or the browser does not know it */ }
	}

	/** A phone takes the camera away while another app is in front, and does not always give it back. */
	async wakeCam() {
		const m = this.mic
		if (m?.readyState === 'ended' && !this.ending) void this.renew('mic')
		// After a phone call the microphone may be there and give nothing: then a new one is needed.
		else if (m?.enabled && m.muted) setTimeout(() => { if (this.mic === m && m.enabled && m.muted && !this.ending && !document.hidden) { m.stop(); void this.renew('mic') } }, 1500)
		const x = this.cam, raw = x && (dresser(x)?.raw ?? x)
		if (!x?.enabled || !raw || this.ending) return
		if (raw.readyState === 'live' && raw.muted) await new Promise((r) => setTimeout(r, 1500))
		if (this.cam === x && !document.hidden && (raw.readyState === 'ended' || raw.muted || dresser(x)?.lost)) await this.setCam(true)
	}

	/** Changes the background or filter while the picture runs. */
	setLook(l: Look) {
		saveLook(l)
		if (!this.cam) { this.conn.emit(); return }
		const was = this.cam
		this.problem = ''
		try { this.cam = dress(was, l) } catch (e) { console.error('roundtable: look', e); this.problem = 'look'; if (l.back !== 'none') { this.setCam(false); this.problem = 'look' } this.conn.emit(); return } // rather no picture than the real room
		if (this.cam !== was) { this.dressed(); this.mind('cam'); this.push() }
		this.conn.emit()
	}

	/** Everybody sits in another part of the same place. */
	invite(back: Back) { this.transport?.send({ k: 'place', b: back }) }

	private dressed() {
		this.isAway(false)
		const d = dresser(this.cam)
		if (!d) return
		d.shift = (this.conn.sessions.filter((s) => s.inCall).findIndex((s) => s.sid === this.conn.sid) + 1) * 0.37
		d.onAway = (on) => this.isAway(on)
		d.onLost = () => { if (dresser(this.cam) === d && !document.hidden) void this.setCam(true) } // hidden: `wakeCam` does it
		d.onFail = () => { this.problem = 'look'; this.conn.emit() }
	}
	private isAway(on: boolean) {
		if (this.away.has(this.conn.sid) === on) return
		if (on) this.away.add(this.conn.sid); else this.away.delete(this.conn.sid)
		this.awayAt = Date.now(); this.transport?.send({ k: 'away', on }); this.conn.emit()
	}

	async setScreen(on: boolean) {
		if (on) {
			try {
				const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: 'exclude' } as DisplayMediaStreamOptions) // the sound of a tab, never that of the whole machine: the others would hear themselves
				if (this.seat || this.ending) { s.getTracks().forEach((x) => x.stop()); return }
				this.unfront(); this.hushTone(); this.push(); this.screen = s.getVideoTracks()[0]; this.tone = s.getAudioTracks()[0] ?? null
				this.screen.contentHint = 'detail'
				this.screen.onended = () => this.setScreen(false)
			} catch { return }
		} else { const raw = this.front?.raw; this.unfront(); raw?.stop(); this.screen?.stop(); this.screen = null; this.hushTone() }
		this.push(); this.flags()
	}
	private unfront() { const f = this.front; this.front = null; f?.close() }
	/** Steps in front of the own shared screen, to its other side, or away from it. */
	setFront(side: Side | null) {
		if (!this.screen) return
		if (!side) { if (this.front) { this.screen = this.front.raw; this.unfront(); this.push() } } else if (this.front) this.front.side = side
		else { this.front = new Front(this.screen, () => (this.cam?.enabled ? this.cam : null), side, () => { this.setFront(null); this.problem = 'front'; this.conn.emit() }); this.screen = this.front.out; this.push() }
		this.conn.emit()
	}

	hand(up: boolean) { this.conn.live.hand = up ? Math.floor(this.conn.now()) : 0; this.flags() }
	react(e: string) { this.transport?.send({ k: 'react', e }); this.fly(e, this.conn.sid) }
	/** Whether this participant runs the meeting. */
	leads(sid: string) { const s = this.conn.sessions.find((x) => x.sid === sid); return !!s && this.isModerator(s.actor) }
	muteAll() { this.transport?.send({ k: 'mute' }) }

	/** Opens a line to one person. The own voice leaves the room before anything else happens. */
	async startWhisper(sid: string) {
		if (this.whisper || !this.conn.sessions.some((s) => s.sid === sid && s.inCall && (s.group ?? 0) === this.group)) return
		this.problem = ''; this.openWhisper(sid, true)
		this.conn.signal(sid, { w: 1, open: true })
		await this.talkQuietly()
		this.reach()
	}
	/** From now on only this one person hears me. */
	async talkQuietly() {
		const w = this.whisper
		if (!w || w.talk || w.waking) return
		this.turns.mic++ // a microphone still being switched on for the room must not arrive in the middle of this
		if (!this.mic || this.mic.readyState === 'ended') {
			w.waking = true
			const raw = await capture('mic', this.prefs.micId).catch(() => null)
			w.waking = false
			if (this.whisper !== w || this.ending) { raw?.stop(); return }
			this.turns.mic++
			if (raw) { raw.enabled = false; this.mic?.stop(); this.mic = raw; this.mind('mic') }
		}
		if (!this.mic || this.mic.readyState === 'ended') { this.hangWhisper(); this.problem = 'mic'; this.conn.emit(); return }
		w.was = this.mic.enabled && !this.pushTalk
		this.mic.enabled = false; this.pushTalk = false; this.push()
		w.talk = this.mic.clone(); w.talk.enabled = true
		w.talk.onended = () => { if (this.whisper === w) { this.hangWhisper(); this.problem = 'mic'; this.conn.emit() } }
		w.line.setTracks({ audio: w.talk, video: null, screen: null })
		w.quiet ??= hush(0.3)
		this.transport?.send({ k: 'wh', on: true }); this.whisperers.add(this.conn.sid); this.flags()
	}
	/** `back`: I went back to the room myself. If anything else ends it, the microphone stays off: I may be in the middle of a sentence. */
	hangWhisper(tell = true, back = false) {
		const w = this.whisper
		if (!w) return
		this.whisper = null
		if (tell) { this.conn.signal(w.sid, { w: 1, end: true }); this.reach() }
		w.line.close(); w.talk?.stop(); w.quiet?.()
		if (w.talk && this.mic) { this.mic.enabled = back && w.was; if (w.was && !back) this.problem = 'whisperEnd' }
		this.whisperers.delete(this.conn.sid); this.transport?.send({ k: 'wh', on: false })
		if (!this.ending) this.flags()
	}
	private openWhisper(sid: string, mine: boolean) {
		const line = new Mesh(this.conn.sid, this.ice, (to, d) => { this.conn.signal(to, { w: 1, d }); this.reach() })
		this.whisper = { sid, line, talk: null, was: false, quiet: null, at: Date.now(), mine }
		line.onChange = () => this.conn.emit()
		line.update([sid])
		this.conn.hurry = Date.now() + 9000; this.conn.soon(); this.conn.emit()
	}
	private whispered(from: string, d: any) {
		if (this.seat || !this.heard(from, '')) return
		if (d.end) { if (this.whisper?.sid === from) this.hangWhisper(false); return }
		if (d.busy) { if (this.whisper?.sid === from) { this.hangWhisper(false); this.problem = 'busy'; this.conn.emit() } return }
		if (d.open) {
			if (this.whisper && this.whisper.sid !== from) { this.conn.signal(from, { w: 1, busy: true }); this.reach(); return }
			if (!this.whisper) this.openWhisper(from, false)
		} else if (d.d && this.whisper?.sid === from) { this.conn.hurry = Date.now() + 5000; this.whisper.line.signal(from, d.d) }
	}
	/** The other one asks the server for what is waiting there, instead of finding it with the next look. */
	private reach() { window.setTimeout(() => this.transport?.send({ k: 'poke' }), 220) }

	private caption(sid: string, c: Omit<Caption, 'sid' | 'at'>) {
		const at = this.conn.now(), old = this.captions.find((x) => x.sid === sid && x.n === c.n)
		if (old?.end) return // a late draft
		const rest = this.captions.filter((x) => x !== old && at - x.at < 30)
		this.captions = c.body ? old ? this.captions.map((x) => (x === old ? { ...c, sid, at } : x)) : [...rest, { ...c, sid, at }].slice(-12) : rest
		this.conn.emit()
	}

	private fly(emoji: string, sid: string) {
		const f = { id: ++this.flyId, emoji, sid }
		this.flyers = [...this.flyers.slice(-40), f]
		this.conn.emit()
		if (emoji === '🎉') this.onParty(sid)
		window.setTimeout(() => { this.flyers = this.flyers.filter((x) => x !== f); this.conn.emit() }, 3200)
	}

	/** Every place that shows somebody says how many pixels high it does; the largest one counts. */
	private seen = new Map<string, Map<unknown, number>>()
	private calm = new Map<string, number>()
	watch(sid: string, by: unknown, px: number | null) {
		const m = this.seen.get(sid) ?? new Map<unknown, number>()
		if (px === null) m.delete(by); else m.set(by, px)
		this.seen.set(sid, m)
	}
	/** Asks for the size that fits. More at once, less only after two quiet seconds, so that a changing layout does not make pictures jump. */
	private sizes() {
		const t = this.transport
		if (!t?.size) return
		t.crowd?.(!!this.conn.cast)
		for (const sid of t.remotes.keys()) {
			const seen = this.seen.get(sid), px = seen?.size ? Math.max(...seen.values()) : 200
			const dark = this.conn.sessions.find((s) => s.sid === sid)?.cam === false // nothing to see, whoever asks
			let want: Size = dark ? 0 : sizeFor(this.recorder ? Math.max(px, 300) : px)
			const now = this.asked.get(sid) ?? 1
			if (want < now) { const since = this.calm.get(sid) ?? Date.now(); this.calm.set(sid, since); if (Date.now() - since < 2000) want = now } else this.calm.delete(sid)
			if (want !== now || !this.asked.has(sid)) { this.calm.delete(sid); this.asked.set(sid, want) }
			t.size(sid, want)
		}
		for (const sid of this.asked.keys()) if (!t.remotes.has(sid)) { this.asked.delete(sid); this.calm.delete(sid) }
	}
	private asked = new Map<string, Size>()

	private listen() {
		if (this.beat % 3 === 0) this.sizes()
		const d = dresser(this.cam)
		if (d) d.enough = this.transport?.kind === 'server' || (this.transport?.remotes.size ?? 0) < 2 ? 720 : 360
		if (d) d.voice = Math.min(1, (this.levels.get(this.conn.sid) ?? 0) * 2)
		if (this.away.has(this.conn.sid) && Date.now() - this.awayAt > 5000) { this.awayAt = Date.now(); this.transport?.send({ k: 'away', on: true }) } // for those who came later
		const want = new Map<string, MediaStreamTrack>()
		if (this.mic) want.set(this.conn.sid, this.mic)
		this.transport?.remotes.forEach((r, sid) => { if (!this.heard(sid, '')) return; const a = r.cam.getAudioTracks()[0]; if (a) want.set(sid, a) })
		for (const [sid, m] of this.meters) if (want.get(sid) !== m.track || m.dead()) { m.stop(); this.meters.delete(sid); this.levels.delete(sid) }
		for (const [sid, track] of want) if (!this.meters.has(sid)) this.meters.set(sid, { track, ...meter(track) })
		this.beat++
		// One's own voice belongs to it: an answer without its question is hard to follow.
		this.rewind.tick(want, this.speaking, this.conn.sessions, this.beat)
		if (this.whisper && this.beat % 10 === 0) { const w = this.whisper; if (!this.conn.sessions.some((s) => s.sid === w.sid && s.inCall && (s.group ?? 0) === this.group)) this.hangWhisper(false); else w.line.update([w.sid]) }
		if (this.beat % 40 === 0) { if (this.whisper?.talk) this.transport?.send({ k: 'wh', on: true }); for (const s of this.whisperers) if (!this.conn.sessions.some((x) => x.sid === s && x.inCall) || (s !== this.conn.sid && Date.now() - (this.whAt.get(s) ?? 0) > 10000)) { this.whisperers.delete(s); this.conn.emit() } }
		const write = !!this.conn.state?.call?.transcript && this.writeMe && !this.group && !this.chair
		if (write && !this.scribe && this.conn.callId) {
			const id = this.conn.callId, base = this.saidUpTo + 1
			this.scribe = new Scribe(({ sound, at, seconds, draft, lang }) => {
				const d = new FormData()
				d.append('file', sound, 'speech')
				for (const [k, v] of Object.entries({ callId: id, lang, home: home(), at, seconds })) d.append(k, String(v))
				return this.conn.api<Heard>('POST', draft ? '/speech/draft' : '/speech', d)
			}, (k, h, end) => {
				const n = base + k; this.saidUpTo = Math.max(this.saidUpTo, n)
				const c = { n, id: h.id ?? 0, body: h.body.slice(0, 900), lang: h.lang, end }
				this.caption(this.conn.sid, c); this.transport?.send({ k: 'cap', ...c })
				if (end) this.conn.soon()
			}, () => this.conn.now(), () => this.conn.state?.speech.waiting ?? 0, () => !!this.conn.state?.speech.live, () => this.tongue || mine.speak, () => this.brisk)
		}
		if (!write && this.scribe) { this.scribe.stop(); this.scribe = null }
		let top = '', max = 0.09
		const marks = new Map<string, HTMLElement[]>()
		if (!document.hidden) document.querySelector('.rtv-stage')?.querySelectorAll<HTMLElement>('[data-voice]').forEach((el) => { const l = marks.get(el.dataset.voice!); if (l) l.push(el); else marks.set(el.dataset.voice!, [el]) })
		for (const [sid, m] of this.meters) {
			const muted = sid === this.conn.sid ? !this.mic?.enabled : this.conn.sessions.find((s) => s.sid === sid)?.mic === false
			const v = muted ? 0 : m.level()
			this.levels.set(sid, v)
			// Silence is written once and then left alone.
			marks.get(sid)?.forEach((el) => { const to = v < 0.05 ? '0' : v.toFixed(1); if (el.style.getPropertyValue('--v') !== to) el.style.setProperty('--v', to) })
			if (v > max) { max = v; top = sid }
		}
		this.scribe?.tick(this.hold ? null : this.mic, this.levels.get(this.conn.sid) ?? 0)
		if ((this.levels.get(this.conn.sid) ?? 0) > 0.09) { this.lastTalk += 0.1; this.conn.live.talk = Math.round(this.lastTalk) }
		if (top && top !== this.speaking) { if (++this.quiet > 3) { this.follow(top); this.speaking = top; this.quiet = 0; this.conn.emit() } } else this.quiet = 0
		if (top) { this.spokeAt = Date.now(); this.flow.talk.set(top, (this.flow.talk.get(top) ?? 0) + 0.1) }
	}

	/** Somebody answers somebody when no long silence lies between. */
	private follow(to: string) {
		const from = this.speaking
		if (!from || from === to || Date.now() - this.spokeAt > 8000) return
		const k = [from, to].sort().join('|')
		this.flow.pairs.set(k, (this.flow.pairs.get(k) ?? 0) + 1); this.flow.from = from; this.flow.to = to; this.flow.n++
	}

	/** Films the meeting into the person's own files, see record.ts. False when it could not begin. */
	async record(auto = false) {
		if (this.recorder || this.rolling || this.seat || this.ending) return false
		this.rolling = true; this.problem = ''
		try {
			const { Film } = await import('./record'), film = await Film.begin(this, auto)
			const stop = () => { if (this.recorder === rec) { this.recorder = null; this.saving = true; if (!this.ending) this.flags() } return done ??= film.stop().then((ok) => { this.saving = false; if (!ok) this.problem = 'rec'; this.conn.emit() }) }
			let done: Promise<void> | null = null
			const rec = { stop, auto, startedAt: film.startedAt }
			film.onEnd = () => { stop() }
			if (this.ending || this.seat) { await stop(); return false }
			this.recorder = rec; this.flags()
			return true
		} catch (e) {
			if (!auto) { console.error('roundtable: recording', e); this.problem = (e as { key?: string }).key === 'tape_full' ? 'recFull' : 'rec'; this.conn.emit() }
			return false
		} finally { this.rolling = false }
	}
	private rolling = false

	/** Listens for one kind of message from the others. */
	on(kind: string, fn: (from: string, d: any) => void) { const l = this.ears.get(kind) ?? new Set(); l.add(fn); this.ears.set(kind, l); return () => { l.delete(fn) } }

	/** Tells the others at once; the server confirms it a moment later. */
	/** From the audience onto the stage. Camera and microphone wake up only after the server has said yes. */
	async stepUp(cam: boolean) {
		await this.conn.act('POST', '/cast/stage', { sid: this.conn.sid, on: true })
		for (let i = 0; this.seat && i < 80; i++) { this.conn.soon(); await new Promise((ok) => setTimeout(ok, 100)) }
		if (this.seat || this.ending) return
		this.conn.live.hand = 0
		await this.setMic(true)
		if (cam) await this.setCam(true)
	}

	farewell(all = false) { this.transport?.send({ k: all ? 'over' : 'bye' }) }

	/**
	 * Devices, sound and connections end in this very moment. What still has to be sent, the last words and a recording,
	 * goes on in the background; the promise tells when that is done.
	 */
	stop(): Promise<void> {
		if (this.ending) return this.ending
		sounding(-1)
		this.hangWhisper(); this.rewind.stop(); document.removeEventListener('visibilitychange', this.awake); void this.lamp?.release().catch(() => {}); this.lamp = null
		clearInterval(this.tick); this.turns.mic++; this.turns.cam++
		const rec = this.recorder?.stop().catch((e) => console.error('roundtable: recording', e)), last = this.scribe?.stop()
		this.scribe = null
		this.meters.forEach((m) => m.stop()); this.meters.clear()
		;[this.mic, this.cam, this.screen, this.front?.raw].forEach((x) => x?.stop()); this.hushTone(); this.unfront()
		this.mic = this.cam = this.screen = null
		this.turn++; this.group = 0
		const line = this.transport; this.transport = null
		window.setTimeout(() => line?.close(), 120) // the farewell still has to get out
		this.conn.inCall = this.conn.entering = false; this.conn.callId = 0
		this.conn.live = { mic: false, cam: false, screen: false, rec: false, hand: 0, talk: 0, direct: false, here: true, typing: 0 }
		this.conn.onSignal = () => {}; this.conn.onSessions = () => {}; this.conn.poke = () => {}
		this.conn.soon()
		return this.ending = Promise.all([rec, last]).then(() => {})
	}
}
