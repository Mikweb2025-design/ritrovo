/**
 * Cuts the own microphone into stretches of speech and hands them over to be written down.
 * Only this one voice is in it, so nobody has to guess who said what.
 */
export class Scribe {
	private rec: MediaRecorder | null = null
	private track: MediaStreamTrack | null = null
	private from = 0
	private first = 0
	private last = 0
	private voiced = 0
	/** How loud this room is when nobody speaks: a quiet microphone must be heard as well as a loud one. */
	private floor = 0.02
	private sending = new Set<Promise<unknown>>()
	private type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((x) => window.MediaRecorder && MediaRecorder.isTypeSupported(x))

	/** `behind`: how many pieces still wait to be written down. */
	constructor(private send: (b: Blob, at: number, seconds: number) => Promise<unknown>, private now: () => number, private behind: () => number = () => 0) {}

	/** Ten times a second, with the loudness of the moment. */
	tick(track: MediaStreamTrack | null, level: number) {
		if (!this.type) return
		if (!track || !track.enabled || track.readyState === 'ended') { this.cut(); return }
		if (track !== this.track) { this.cut(); this.begin(track) }
		const t = this.now()
		this.floor = Math.min(0.06, this.floor + (level - this.floor) * (level < this.floor ? 0.25 : 0.0015))
		if (level > Math.max(0.018, this.floor * 2.4)) { if (!this.voiced) this.first = t; this.voiced++; this.last = t }
		if (!this.voiced) { if (t - this.from > 12) { this.cut(); this.begin(track) } return }
		const pause = t - this.last, long = t - this.first
		// Whole thoughts are understood better than scraps. A service that lags behind gets fewer and longer pieces.
		const want = Math.min(22, 6 + 5 * Math.max(0, this.behind() - 1))
		if ((long > want && pause > 0.7) || pause > 4 || long > 27) { this.cut(); this.begin(track) }
	}

	private begin(track: MediaStreamTrack) {
		this.track = track; this.voiced = 0; this.from = this.now()
		this.rec = new MediaRecorder(new MediaStream([track]), { mimeType: this.type, audioBitsPerSecond: 64000 })
		this.rec.start()
	}

	private cut() {
		const r = this.rec
		if (!r) return
		const speech = this.voiced > 2, at = this.first, seconds = Math.ceil(this.last - this.first)
		this.rec = null; this.track = null
		r.ondataavailable = (e) => {
			if (!speech || !e.data.size) return
			const p = this.send(e.data, Math.floor(at), seconds).catch(() => { /* a lost piece must not disturb the call */ })
			this.sending.add(p); p.finally(() => this.sending.delete(p))
		}
		if (r.state !== 'inactive') r.stop()
	}

	/** The last words still go out before the window leaves the call. */
	async stop() {
		this.cut()
		await new Promise((ok) => setTimeout(ok, 120))
		await Promise.race([Promise.allSettled([...this.sending]), new Promise((ok) => setTimeout(ok, 4000))])
	}
}
