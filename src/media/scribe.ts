export interface Heard { id?: number, body: string, lang: string }
export interface Piece { sound: Blob, at: number, seconds: number, draft: boolean, lang: string }

/**
 * Cuts the own microphone into stretches of speech and hands them over to be written down.
 * While somebody is still speaking, the beginning of the sentence is already sent along, so the captions grow with it.
 * Only this one voice is in it, so nobody has to guess who said what.
 */
export class Scribe {
	private rec: MediaRecorder | null = null
	private track: MediaStreamTrack | null = null
	private chunks: Blob[] = []
	private n = 0
	private from = 0
	private first = 0
	private last = 0
	private voiced = 0
	private drafted = 0
	private drafting = false
	/** Seconds the last draft was on its way. */
	private took = 1
	/** Voiced moments that are already in a draft. */
	private known = 0
	/** How loud this room is when nobody speaks: a quiet microphone must be heard as well as a loud one. */
	private floor = 0.02
	/** The language that was set when this piece began. */
	private lang = ''
	private sending = new Set<Promise<unknown>>()
	private type = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find((x) => window.MediaRecorder && MediaRecorder.isTypeSupported(x))

	/** `behind`: how many pieces still wait to be written down. `live`: the service answers while somebody speaks. */
	constructor(private send: (p: Piece) => Promise<Heard>, private show: (n: number, h: Heard, end: boolean) => void, private now: () => number, private behind: () => number = () => 0, private live: () => boolean = () => false, private tongue: () => string = () => '', private brisk: () => boolean = () => false) {}

	/** Seconds since this voice was last heard above the noise of its room. */
	silent() { return this.now() - this.last }
	/** Ten times a second, with the loudness of the moment. */
	tick(track: MediaStreamTrack | null, level: number) {
		if (!this.type) return
		if (!track || !track.enabled || track.readyState === 'ended') { this.cut(); return }
		if (track !== this.track || this.lang !== this.tongue()) { this.cut(); this.begin(track) }
		const t = this.now()
		this.floor = Math.min(0.06, this.floor + (level - this.floor) * (level < this.floor ? 0.25 : 0.0015))
		if (level > Math.max(0.018, this.floor * 2.4)) { if (!this.voiced) this.first = t; this.voiced++; this.last = t }
		if (!this.voiced) { if (t - this.from > 12) { this.cut(); this.begin(track) } return }
		const pause = t - this.last, long = t - this.first, live = this.live()
		// Whole thoughts are understood better than scraps. A service that lags behind gets fewer and longer pieces.
		const want = live ? 5 : Math.min(22, 6 + 5 * Math.max(0, this.behind() - 1))
		if ((long > want && pause > 0.7) || pause > (live ? this.brisk() ? 0.9 : 1.6 : 4) || long > (live ? 18 : 27)) { this.cut(); this.begin(track); return }
		if (live && !this.drafting && this.voiced > 4 && long > 0.9 && this.voiced - this.known > 1 && t - this.drafted > Math.min(1, Math.max(0.25, this.took * 0.5))) this.draft(long)
	}

	private draft(seconds: number) {
		const n = this.n, t0 = this.now()
		this.drafting = true; this.known = this.voiced
		this.send({ sound: new Blob(this.chunks, { type: this.type }), at: Math.floor(this.first), seconds: Math.ceil(seconds), draft: true, lang: this.lang })
			.then((h) => { this.took = this.now() - t0; if (n === this.n && h.body) this.show(n, h, false) }).catch(() => { this.drafted = this.now() + 4 })
			.finally(() => { this.drafting = false; this.drafted = Math.max(this.drafted, this.now()) })
	}

	private begin(track: MediaStreamTrack) {
		const chunks: Blob[] = []
		this.chunks = chunks; this.n++; this.lang = this.tongue()
		this.track = track; this.voiced = 0; this.known = 0; this.from = this.now()
		this.rec = new MediaRecorder(new MediaStream([track]), { mimeType: this.type, audioBitsPerSecond: 64000 })
		this.rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
		this.rec.start(250)
	}

	private cut() {
		const r = this.rec
		if (!r) return
		const speech = this.voiced > 2, at = this.first, seconds = Math.ceil(this.last - this.first), chunks = this.chunks, n = this.n, lang = this.lang
		this.rec = null; this.track = null
		let done = false
		const end = () => {
			if (done || !speech || !chunks.length) return
			done = true
			const p = this.send({ sound: new Blob(chunks, { type: this.type }), at: Math.floor(at), seconds, draft: false, lang })
				.then((h) => this.show(n, h, true)).catch(() => this.show(n, { body: '', lang: '' }, true)) // a lost piece must not disturb the call
			this.sending.add(p); p.finally(() => this.sending.delete(p))
		}
		r.onstop = end
		if (r.state !== 'inactive') r.stop(); else end() // the microphone was pulled out: it has stopped by itself, and what was said still counts
	}

	/** The last words still go out before the window leaves the call. */
	async stop() {
		this.cut()
		await new Promise((ok) => setTimeout(ok, 120))
		await Promise.race([Promise.allSettled([...this.sending]), new Promise((ok) => setTimeout(ok, 6000))])
	}
}
