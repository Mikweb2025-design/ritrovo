import type { RoomConn } from '../room'
import { root, token as csrf } from '../nc'
import { mine } from '../lang'
import { Mesh } from './mesh'
import { Scribe } from './scribe'
import { Sfu } from './sfu'
import type { Transport } from './transport'

export interface Prefs { mic: boolean, cam: boolean, micId?: string, camId?: string, blur?: boolean }
export const loadPrefs = (): Prefs => { try { return { mic: true, cam: true, ...JSON.parse(localStorage.getItem('ritrovo.devices') ?? '{}') } } catch { return { mic: true, cam: true } } }
export const savePrefs = (p: Prefs) => { try { localStorage.setItem('ritrovo.devices', JSON.stringify(p)) } catch { /* private window */ } }

export async function capture(kind: 'mic' | 'cam', id?: string): Promise<MediaStreamTrack> {
	const s = await navigator.mediaDevices.getUserMedia(kind === 'mic'
		? { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(id ? { deviceId: { ideal: id } } : {}) } }
		: { video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, ...(id ? { deviceId: { ideal: id } } : {}) } })
	return s.getTracks()[0]
}

let ctx: AudioContext | null = null
/** Plays voices placed around the table. */
export const audio = () => {
	if (!ctx) { const c = ctx = new AudioContext(); (c as any).onerror = () => { deaf = true } }
	return ctx
}
/** True after the loudspeaker failed inside the audio graph: then the plain video elements play the sound. */
let deaf = false
export const placed = () => !deaf

let inner: AudioContext | null = null
/** Measures and mixes without touching a loudspeaker, so unplugging the headset can not stop it. */
export const ears = () => {
	if (!inner || inner.state === 'closed') {
		try { inner = new AudioContext({ sinkId: { type: 'none' } } as any) } catch { inner = new AudioContext() }
		const c: any = inner
		c.onerror = () => { if (inner === c) inner = null }
	}
	if (inner.state === 'suspended') inner.resume().catch(() => {})
	return inner
}

/** Loudness 0..1 of a track, cheap enough to read ten times a second. */
export function meter(track: MediaStreamTrack): { level: () => number, stop: () => void, dead: () => boolean } {
	const a = ears(), src = a.createMediaStreamSource(new MediaStream([track])), an = a.createAnalyser()
	an.fftSize = 512; src.connect(an)
	const buf = new Float32Array(an.fftSize)
	return { level: () => { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.min(1, Math.sqrt(s / buf.length) * 6) }, stop: () => { src.disconnect() }, dead: () => inner !== a }
}

/** Puts something made in the browser into the own files and shows it in the room. */
export async function store(conn: RoomConn, blob: Blob, name: string, ext: string, more: object = {}) {
	const base = `${root()}/remote.php/dav/files/${encodeURIComponent(conn.me)}/`
	const h = { requesttoken: csrf() }
	await fetch(base + 'Ritrovo', { method: 'MKCOL', headers: h }) // 405 when it already exists
	const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace('T', ' ').replace(':', '.')
	const file = `${name.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80)} ${stamp}.${ext}`
	const r = await fetch(base + 'Ritrovo/' + encodeURIComponent(file), { method: 'PUT', headers: h, body: blob })
	if (!r.ok) throw new Error('upload ' + r.status)
	const id = parseInt(r.headers.get('OC-FileId') ?? '', 10)
	if (id) await conn.act('POST', '/files', { fileId: id, ...more })
}

export interface Flyer { id: number, emoji: string, sid: string }

/** The running call: own devices, transport, loudness, reactions and recording. */
export class Call {
	mic: MediaStreamTrack | null = null
	cam: MediaStreamTrack | null = null
	screen: MediaStreamTrack | null = null
	prefs = loadPrefs()
	transport: Transport | null = null
	speaking = ''
	levels = new Map<string, number>()
	flyers: Flyer[] = []
	problem = ''
	pushTalk = false
	joinedAt = 0
	recorder: { stop: () => Promise<void>, startedAt: number } | null = null
	saving = false
	/** Everybody decides alone whether their own voice is written down. */
	writeMe = true
	onParty: (sid: string) => void = () => {}
	/** 0 is the main room. */
	group = 0
	private movedAt = 0
	private turn = 0
	/** What arrives while the connection to a new group is still being made. */
	private early: [string, any][] = []
	private scribe: Scribe | null = null
	private meters = new Map<string, { track: MediaStreamTrack, level: () => number, stop: () => void, dead: () => boolean }>()
	private direct: (() => void) | null = null
	private tick = 0
	private flyId = 0
	private quiet = 0
	private lastTalk = 0

	constructor(public conn: RoomConn) {}

	async start(tracks: { mic: MediaStreamTrack | null, cam: MediaStreamTrack | null }) {
		this.mic = tracks.mic; this.cam = tracks.cam; this.conn.entering = true
		this.joinedAt = this.conn.now()
		audio().resume().catch(() => {}); ears()
		await this.link()
		this.conn.onSignal = (f, d) => { if (this.transport) this.transport.signal(f, d); else this.early.push([f, d]) }
		this.conn.onSessions = () => this.sync()
		this.conn.poke = () => this.transport?.send({ k: 'poke' })
		this.conn.inCall = true
		this.flags()
		this.conn.soon()
		this.tick = window.setInterval(() => this.listen(), 100)
	}

	/** Connects with those in the same group. Called again whenever this window is moved to another one. */
	private async link() {
		const turn = ++this.turn
		const cfg = await this.conn.api('POST', '/media')
		if (turn !== this.turn) return
		if (cfg.server && !this.conn.live.direct) {
			const sfu = new Sfu(this.conn.sid, cfg.ice, cfg.server, () => this.conn.api('POST', '/media/entered'))
			try {
				await sfu.connect()
				if (turn !== this.turn) { sfu.close(); return }
				sfu.onLost = this.direct = () => this.fallback(cfg.ice)
				this.use(sfu)
			} catch (e) {
				if (turn !== this.turn) return
				console.warn('ritrovo: media server not usable, connecting directly', e)
				this.conn.live.direct = true
				this.use(new Mesh(this.conn.sid, cfg.ice, (to, d) => this.conn.signal(to, d)))
			}
		} else this.use(new Mesh(this.conn.sid, cfg.ice, (to, d) => this.conn.signal(to, d)))
	}

	private use(t: Transport) {
		this.transport = t
		t.onChange = () => { this.urgent(); this.conn.emit() }
		t.onData = (from, d) => {
			if (d.k === 'poke') this.conn.soon()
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
		const own = this.conn.sessions.find((s) => s.sid === this.conn.sid)?.group ?? 0
		if (own !== this.group) {
			this.group = own
			this.transport?.close(); this.transport = null; this.direct = null; this.speaking = ''; this.early = []
			this.joinedAt = this.joinedAt || this.conn.now(); this.movedAt = this.conn.now()
			this.link().catch(() => window.setTimeout(() => { if (this.conn.inCall && !this.transport) this.link().catch(() => { this.problem = 'link'; this.conn.emit() }) }, 2000))
			this.conn.emit()
			return
		}
		// One who can not reach the media server would sit alone: then all of them connect directly.
		if (this.transport instanceof Sfu && this.conn.sessions.some((s) => s.inCall && (s.group ?? 0) === own && s.sid !== this.conn.sid && s.direct)) { this.direct?.(); return }
		const here = this.conn.sessions.filter((s) => s.inCall && (s.group ?? 0) === own).map((s) => s.sid)
		const fresh = here.some((s) => !this.transport?.remotes.has(s))
		this.transport?.update(here)
		if (fresh && this.transport instanceof Sfu) { const sfu = this.transport; window.setTimeout(() => { if (this.transport === sfu) sfu.announce() }, 1500) }
		this.urgent()
	}

	private push() { this.transport?.setTracks({ audio: this.mic, video: this.cam?.enabled ? this.cam : null, screen: this.screen }) }
	private flags() {
		Object.assign(this.conn.live, { mic: !!this.mic?.enabled, cam: !!this.cam?.enabled, screen: !!this.screen, rec: !!this.recorder })
		this.conn.soon()
		window.setTimeout(() => this.transport?.send({ k: 'poke' }), 250)
		this.conn.emit()
	}

	async setMic(on: boolean) {
		this.problem = ''
		if (on && (!this.mic || this.mic.readyState === 'ended')) {
			try { this.mic = await capture('mic', this.prefs.micId); this.push() } catch { this.problem = 'mic'; this.conn.emit(); return }
		}
		if (this.mic) this.mic.enabled = on
		this.prefs.mic = on; savePrefs(this.prefs); this.flags()
	}

	async setCam(on: boolean) {
		this.problem = ''
		if (on) {
			try { this.cam = await capture('cam', this.prefs.camId) } catch { this.problem = 'cam'; this.conn.emit(); return }
		} else { this.cam?.stop(); this.cam = null } // the camera light really goes off
		this.push(); this.prefs.cam = on; savePrefs(this.prefs); this.flags()
	}

	async setScreen(on: boolean) {
		if (on) {
			try {
				const s = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false })
				this.screen = s.getVideoTracks()[0]
				this.screen.contentHint = 'detail'
				this.screen.onended = () => this.setScreen(false)
			} catch { return }
		} else { this.screen?.stop(); this.screen = null }
		this.push(); this.flags()
	}

	hand(up: boolean) { this.conn.live.hand = up ? Math.floor(this.conn.now()) : 0; this.flags() }
	react(e: string) { this.transport?.send({ k: 'react', e }); this.fly(e, this.conn.sid) }
	muteAll() { this.transport?.send({ k: 'mute' }) }

	private fly(emoji: string, sid: string) {
		const f = { id: ++this.flyId, emoji, sid }
		this.flyers = [...this.flyers.slice(-24), f]
		this.conn.emit()
		if (emoji === '🎉') this.onParty(sid)
		window.setTimeout(() => { this.flyers = this.flyers.filter((x) => x !== f); this.conn.emit() }, 3200)
	}

	private listen() {
		const want = new Map<string, MediaStreamTrack>()
		if (this.mic) want.set(this.conn.sid, this.mic)
		this.transport?.remotes.forEach((r, sid) => { const a = r.cam.getAudioTracks()[0]; if (a) want.set(sid, a) })
		for (const [sid, m] of this.meters) if (want.get(sid) !== m.track || m.dead()) { m.stop(); this.meters.delete(sid); this.levels.delete(sid) }
		for (const [sid, track] of want) if (!this.meters.has(sid)) this.meters.set(sid, { track, ...meter(track) })
		const write = !!this.conn.state?.call?.transcript && this.writeMe && !this.group
		if (write && !this.scribe) {
			const id = this.conn.callId
			this.scribe = new Scribe((b, at, seconds) => { const d = new FormData(); d.append('file', b, 'speech'); d.append('callId', String(id)); d.append('lang', mine.speak); d.append('at', String(at)); d.append('seconds', String(seconds)); return this.conn.api('POST', '/speech', d).then(() => { this.conn.soon(); this.transport?.send({ k: 'poke' }) }) }, () => this.conn.now(), () => this.conn.state?.speech.waiting ?? 0)
		}
		if (!write && this.scribe) { this.scribe.stop(); this.scribe = null }
		let top = '', max = 0.09
		for (const [sid, m] of this.meters) {
			const muted = sid === this.conn.sid ? !this.mic?.enabled : this.conn.sessions.find((s) => s.sid === sid)?.mic === false
			const v = muted ? 0 : m.level()
			this.levels.set(sid, v)
			document.querySelectorAll<HTMLElement>(`[data-voice="${sid}"]`).forEach((el) => el.style.setProperty('--v', v.toFixed(2)))
			if (v > max) { max = v; top = sid }
		}
		this.scribe?.tick(this.mic, this.levels.get(this.conn.sid) ?? 0)
		if ((this.levels.get(this.conn.sid) ?? 0) > 0.09) { this.lastTalk += 0.1; this.conn.live.talk = Math.round(this.lastTalk) }
		if (top && top !== this.speaking) { if (++this.quiet > 3) { this.speaking = top; this.quiet = 0; this.conn.emit() } } else this.quiet = 0
	}

	/** Records what is on the stage, with every voice, into the person's own files. */
	async record(stage: () => HTMLElement | null, name: string) {
		const canvas = document.createElement('canvas')
		canvas.width = 1280; canvas.height = 720
		const g = canvas.getContext('2d')!
		const paint = () => {
			const el = stage()
			g.fillStyle = '#12142B'; g.fillRect(0, 0, 1280, 720)
			if (!el) return
			const box = el.getBoundingClientRect(), k = Math.min(1280 / box.width, 720 / box.height)
			const ox = (1280 - box.width * k) / 2, oy = (720 - box.height * k) / 2
			el.querySelectorAll<HTMLElement>('[data-tile]').forEach((tile) => {
				const b = tile.getBoundingClientRect(), x = ox + (b.left - box.left) * k, y = oy + (b.top - box.top) * k, w = b.width * k, h = b.height * k
				g.save(); g.beginPath(); g.roundRect(x, y, w, h, 12); g.clip(); g.fillStyle = '#23264a'; g.fillRect(x, y, w, h)
				const v = tile.querySelector('video')
				if (v?.videoWidth && !v.hidden) {
					const fit = tile.dataset.tile === 'screen' ? Math.min : Math.max, s = fit(w / v.videoWidth, h / v.videoHeight), vw = v.videoWidth * s, vh = v.videoHeight * s
					g.drawImage(v, x + (w - vw) / 2, y + (h - vh) / 2, vw, vh)
				}
				g.fillStyle = '#fff'; g.font = '600 18px sans-serif'; g.shadowColor = '#000'; g.shadowBlur = 6; g.fillText(tile.dataset.name ?? '', x + 14, y + h - 14); g.restore()
			})
		}
		const timer = window.setInterval(paint, 66)
		const a = ears(), mix = a.createMediaStreamDestination(), srcs = new Map<string, MediaStreamAudioSourceNode>()
		const wire = window.setInterval(() => {
			const all = new Map<string, MediaStreamTrack>()
			if (this.mic) all.set('me' + this.mic.id, this.mic)
			this.transport?.remotes.forEach((r) => { const x = r.cam.getAudioTracks()[0]; if (x) all.set(x.id, x) })
			for (const [k, tr] of all) if (!srcs.has(k)) { const s = a.createMediaStreamSource(new MediaStream([tr])); s.connect(mix); srcs.set(k, s) }
		}, 500)
		const type = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((x) => MediaRecorder.isTypeSupported(x))
		const rec = new MediaRecorder(new MediaStream([...canvas.captureStream(15).getTracks(), ...mix.stream.getTracks()]), { mimeType: type, videoBitsPerSecond: 1_500_000 })
		const chunks: Blob[] = [], callId = this.conn.callId, from = this.conn.now()
		rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
		rec.start(2000)
		this.recorder = {
			startedAt: this.conn.now(),
			stop: async () => {
				await new Promise<void>((ok) => { rec.onstop = () => ok(); rec.stop() })
				clearInterval(timer); clearInterval(wire); srcs.forEach((s) => s.disconnect())
				this.recorder = null; this.saving = true; this.flags()
				try { await store(this.conn, new Blob(chunks, { type: type?.split(';')[0] }), name, type?.includes('mp4') ? 'mp4' : 'webm', { callId, from: Math.floor(from) }) } catch (e) { console.error('ritrovo: recording', e); this.problem = 'rec' }
				this.saving = false; this.conn.emit()
			},
		}
		this.flags()
	}

	async stop() {
		if (this.recorder) await this.recorder.stop()
		clearInterval(this.tick)
		if (this.scribe) { const s = this.scribe; this.scribe = null; await s.stop() }
		this.meters.forEach((m) => m.stop()); this.meters.clear()
		;[this.mic, this.cam, this.screen].forEach((x) => x?.stop())
		this.mic = this.cam = this.screen = null
		this.turn++; this.group = 0
		this.transport?.close(); this.transport = null
		this.conn.inCall = this.conn.entering = false; this.conn.callId = 0
		this.conn.live = { mic: false, cam: false, screen: false, rec: false, hand: 0, talk: 0, direct: false }
		this.conn.onSignal = () => {}; this.conn.onSessions = () => {}; this.conn.poke = () => {}
		this.conn.soon()
	}
}
