import { hueOf, initials } from '../logic'
import { clock, day, root, t, time } from '../nc'
import { ApiError, call as post } from '../room'
import type { Moment } from '../types'
import type { Call } from './call'
import { ears } from './devices'
import { ticker } from './look'

const W = 1280, H = 720, PAD = 24, TOP = 72, GAP = 14
const RATES = [25, 15, 10, 5]
/** What waits for the network may take this much memory; after that the film pauses until the line is back. */
const HOLD = 96 * 1024 * 1024
/** A very long meeting becomes several films, so that each can still be opened. */
const LONG = 4 * 3600
const GOLD = '#ffc65c', GLOW = '#ffdf9e', NIGHT = '#12142b'
const HUES = [['#2b2f77', '#6d5bd0'], ['#0e4a5c', '#1f8f94'], ['#5a2350', '#b8496f'], ['#1f3d7a', '#3f82d4'], ['#4d2a72', '#a052b8'], ['#22513f', '#4a9a62']]
const INKS = ['#a596ff', '#3fe0d0', '#ff8398', '#6bb4ff', '#e59aff', '#86e89d']
const face = (weight: number, size: number) => `${weight} ${size}px Bricolage, system-ui, sans-serif`
const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

type G = CanvasRenderingContext2D
interface Rect { x: number, y: number, w: number, h: number }
/** What lies on the table besides faces and screens. The stage tells it, because it lives there. */
export interface Show {
	board: { open: () => boolean, paint: (g: G, x: number, y: number, w: number) => void } | null
	poll: { q: string, a: string[], n: number[], t: number, of: number, shown: boolean, end: number } | null
	gauge: { q: string, a: string, b: string, at: number[] } | null
}

const kind = () => (typeof MediaRecorder === 'undefined' ? '' : [...((navigator.hardwareConcurrency || 2) >= 8 ? ['video/webm;codecs=vp9,opus'] : []), 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((x) => MediaRecorder.isTypeSupported(x)) ?? '')
/** A telephone would get hot and stop as soon as it is locked; it can record when asked to, but nobody relies on it. */
export const capable = () => !!kind() && !!window.Worker && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) && !(matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches)

/** One film on its way to the server: the browser writes at one end, what is finished leaves at the other. */
class Reel {
	private rec: MediaRecorder
	private wait: Blob[] = []
	/** A part keeps its content until the server has it, so sending it twice does no harm. */
	private part: Blob | null = null
	private seq = 0
	private over = false
	private shut: Promise<void> | null = null
	readonly at = Date.now()
	/** Bytes that are not at the server yet. */
	held = 0
	bad = ''
	private wake: () => void = () => {}
	readonly sent: Promise<void>

	constructor(private call: Call, stream: MediaStream, private tape: { id: number, key: string, most: number }, private onBad: () => void) {
		// A picture that stands by itself every few seconds: there one can jump to.
		this.rec = new MediaRecorder(stream, { mimeType: kind(), videoBitsPerSecond: 1_600_000, audioBitsPerSecond: 96_000, videoKeyFrameIntervalDuration: 5000 } as MediaRecorderOptions)
		this.rec.ondataavailable = (e) => { if (e.data.size) { this.wait.push(e.data); this.held += e.data.size; this.wake() } }
		this.rec.onerror = () => { this.over = true; this.wake(); this.onBad() }
		this.rec.start(3000)
		this.sent = this.send()
	}

	private post(path: string, body?: FormData) { return post(`POST`, `/r/${this.call.conn.token}/tapes/${this.tape.id}${path}`, body, { ...this.call.conn.headers, 'X-RoundTable-Tape': this.tape.key }) }

	private async send() {
		let pause = 0, tries = 0
		for (;;) {
			if (!this.part) {
				if (!this.wait.length) { if (this.over) return; await new Promise<void>((ok) => { this.wake = ok }); continue }
				let size = 0, n = 0
				while (n < this.wait.length && (n === 0 || size + this.wait[n].size <= this.tape.most)) size += this.wait[n++].size
				const b = new Blob(this.wait.splice(0, n)); this.part = b
				if (b.size > this.tape.most) { this.part = b.slice(0, this.tape.most); this.wait.unshift(b.slice(this.tape.most)) }
			}
			const part: Blob = this.part!, d = new FormData()
			d.append('seq', String(this.seq)); d.append('file', part, 'part')
			try {
				const r = await Promise.race([this.post('', d), wait(120000).then(() => { throw new ApiError('offline', 0) })])
				this.held -= part.size; this.part = null; this.seq++; pause = tries = 0
				if (r.over) this.onBad()
			} catch (e) {
				const key = e instanceof ApiError ? e.key : 'offline', code = e instanceof ApiError ? e.status : 0
				if (code === 413 && this.tape.most > 65536) { this.wait.unshift(part); this.part = null; this.tape.most = Math.floor(this.tape.most / 2); continue }
				// These will not get better by trying again.
				if (['tape_full', 'tape_over', 'tape_gap', 'not_yours', 'members_only', 'not_found'].includes(key) || (code >= 400 && code < 500 && code !== 429 && code !== 401 && code !== 408 && ++tries > 8)) {
					this.bad = key; this.wait = []; this.part = null; this.held = 0
					this.onBad(); return
				}
				pause = Math.min(code ? 15000 : 4000, (pause || 500) * 2)
				// The moment the line is back everything goes out: until then it is only in the memory of this window.
				await new Promise<void>((ok) => { const go = () => { clearTimeout(i); removeEventListener('online', go); ok() }, i = setTimeout(go, pause * (0.7 + Math.random() * 0.6)); addEventListener('online', go) })
			}
		}
	}

	get full() { return this.held > HOLD || Date.now() - this.at > LONG * 1000 }

	/** Ends this film now; resolves when all of it is at the server and it has been put together. */
	end() {
		return this.shut ??= (async () => {
			// The last seconds are only given out now.
			await new Promise<void>((ok) => { if (this.rec.state === 'inactive') return ok(); this.rec.addEventListener('stop', () => ok()); this.rec.stop() })
			this.over = true; this.wake()
			await this.sent
			if (this.bad && this.seq === 0) throw new ApiError(this.bad, 0)
			// A large film takes the server a while. It finishes it also when nobody waits for the answer.
			for (let i = 0; i < 4; i++) {
				try { await this.post('/stop'); return } catch (e) { if (e instanceof ApiError && e.status >= 500 || e instanceof ApiError && e.status === 403) return; await wait(2000 * (i + 1)) }
			}
		})()
	}
}

/**
 * Films the meeting: not a copy of the own window but a picture made for those who watch it later. Large what is shown, beside it who is there,
 * who speaks, the topic, decisions, words. It does not matter how large the window is, what is open in it, or whether it is hidden.
 */
export class Film {
	startedAt = 0
	private canvas = document.createElement('canvas')
	private g: G
	private back: HTMLCanvasElement
	private reel: Reel | null = null
	private stream: MediaStream
	private writer: WritableStreamDefaultWriter<VideoFrame> | null = null
	private out: MediaStreamTrack
	private ctx = ears()
	private gain = this.ctx.createGain()
	private mix = this.ctx.createMediaStreamDestination()
	private voices = new Map<string, { track: MediaStreamTrack, src: MediaStreamAudioSourceNode }>()
	private eyes = new Map<string, HTMLVideoElement>()
	private faces = new Map<string, HTMLImageElement>()
	private spots = new Map<string, Rect & { a: number }>()
	private talked = new Map<string, number>()
	private glow = new Map<string, number>()
	private trails = new Map<string, { sid: string, x: number, y: number, t: number }[]>()
	private flown = new Map<number, number>()
	private opened = new Map<string, number>()
	private known: Set<number>
	private news: { m: Moment, at: number }[] = []
	private fits = new Map<string, string>()
	private off: (() => void)[] = []
	private rate = 0; private last = 0; private cost = 5; private painted = 0; private asked = 0; private checked = 0; private easy = 0; private slowed = 0
	private wired = 0
	/** Where the words begin; cards stand above them. */
	private low = H - PAD - 12
	private shut = 1
	private born = 0
	private stopping: Promise<boolean> | null = null
	private renewing = false
	/** Earlier parts that are still on their way. */
	private rest: Promise<unknown>[] = []
	/** Told when the film ends by itself. */
	onEnd: () => void = () => {}

	private constructor(private call: Call, readonly auto: boolean) {
		this.canvas.width = W; this.canvas.height = H
		this.g = this.canvas.getContext('2d', { alpha: false })!
		this.back = hall()
		const press = this.ctx.createDynamicsCompressor() // many voices at once stay clear
		press.threshold.value = -18; press.ratio.value = 4; press.attack.value = 0.004; press.release.value = 0.2
		this.gain.gain.value = 0; this.gain.connect(press); press.connect(this.mix)
		const Gen = (window as any).MediaStreamTrackGenerator
		// A canvas is not read out while its window is hidden, frames made by hand are.
		if (Gen) { const x = new Gen({ kind: 'video' }); this.writer = x.writable.getWriter(); this.out = x } else this.out = (this.canvas as any).captureStream(RATES[0]).getVideoTracks()[0]
		this.stream = new MediaStream([this.out, this.mix.stream.getAudioTracks()[0]])
		this.known = new Set(call.conn.state?.moments.map((m) => m.id))
		this.off.push(call.on('pt', (sid, d) => { if (d.x >= 0 && d.x <= 1 && d.y >= 0 && d.y <= 1) this.point(String(d.o), sid, d.x, d.y) }))
		call.onPoint = (o, x, y) => this.point(o, call.conn.sid, x, y)
	}

	static async begin(call: Call, auto: boolean) {
		if (!kind()) throw new ApiError('tape_browser', 0)
		await Promise.race([Promise.all([600, 700].map((w) => document.fonts.load(face(w, 30)))), wait(1500)]).catch(() => {})
		const film = new Film(call, auto)
		try { await film.load() } catch (e) { film.free(); throw e }
		return film
	}

	private async load() {
		let tape: { id: number, key: string, most: number, now: number } | null = null
		// Right after joining the server may not know yet that we are in.
		for (let i = 0; !tape; i++) try { tape = await this.call.conn.api('POST', '/tapes', { auto: this.auto }) } catch (e) { if (i > 5 || !(e instanceof ApiError) || e.key !== 'no_call') throw e; this.call.conn.soon(); await wait(700) }
		if (this.stopping) return
		this.startedAt ||= tape!.now
		this.born = performance.now(); this.wire()
		if (!this.last) { this.last = performance.now(); this.off.push(ticker(1000 / RATES[0], () => this.tick())) }
		this.paint(0); this.show()
		this.reel = new Reel(this.call, this.stream, tape!, () => this.trouble())
	}

	private trouble() {
		const why = this.reel?.bad
		// The server has closed this one, for instance because nothing came for a long time: begin a new one.
		if (why === 'tape_over' || why === 'tape_gap') this.renew(); else this.onEnd()
	}

	/** Goes on in a new film: this one is long enough, or the network is gone and memory is not endless. */
	private async renew() {
		if (this.renewing || this.stopping) return
		this.renewing = true
		const old = this.reel, ends = old?.end().catch(() => {}); this.reel = null
		if (ends) this.rest.push(ends)
		if (old && old.held > HOLD / 4) await old.sent // only when that is through is there room for more
		for (let i = 0; !this.stopping; i++) {
			try { await this.load(); break } catch (e) { if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 429) { this.onEnd(); break } await wait(Math.min(20000, 2000 * (i + 1))) }
		}
		this.renewing = false
	}

	/** Whether all of it is safe. The picture stops in this very moment, the rest goes on behind it. */
	stop(): Promise<boolean> {
		return this.stopping ??= (() => {
			const reel = this.reel, done = reel?.end()
			const guard = (e: BeforeUnloadEvent) => { e.preventDefault() }
			addEventListener('beforeunload', guard)
			this.free()
			return (async () => { try { await Promise.all([done, ...this.rest]); return !reel?.bad } catch (e) { console.error('roundtable: recording', e); return false } finally { removeEventListener('beforeunload', guard) } })()
		})()
	}

	private free() {
		this.off.splice(0).forEach((f) => f()); this.call.onPoint = null
		this.voices.forEach((v) => v.src.disconnect()); this.voices.clear(); this.gain.disconnect()
		this.eyes.forEach((v) => { v.pause(); v.srcObject = null; v.remove() }); this.eyes.clear()
		this.writer?.close().catch(() => {}); this.writer = null; this.out.stop()
	}

	/* ---------- what may be heard and seen ---------- */

	/** Groups are among themselves, and so are those on stage before a livestream begins. Then the film shows only a curtain, without sound. */
	private closed() {
		const c = this.call.conn
		if (this.call.group || (c.sessions.find((s) => s.sid === c.sid)?.group ?? 0)) return t('The groups talk among themselves')
		return c.cast && !c.cast.live ? t('The livestream begins in a moment') : ''
	}
	private people() {
		const c = this.call.conn, me = c.state!.me
		return [{ sid: c.sid, actor: me.id, name: me.name, mic: !!this.call.mic?.enabled, hand: c.live.hand, cam: this.call.cam?.enabled ? this.call.cam : null, screen: this.call.screen },
			...c.sessions.filter((s) => s.sid !== c.sid && s.inCall && s.admitted && !(s.group ?? 0)).map((s) => {
				const r = this.call.transport?.remotes.get(s.sid)
				return { sid: s.sid, actor: s.actor, name: s.name, mic: s.mic !== false, hand: s.hand ?? 0, cam: s.cam === false ? null : r?.cam.getVideoTracks()[0] ?? null, screen: s.screen ? r?.screen.getVideoTracks()[0] ?? null : null }
			})]
	}

	/** Takes in every voice, also of those who came later, and lets go of those who left. A whisper has a line of its own and is not among them. */
	private wire() {
		const want = new Map<string, MediaStreamTrack>(), c = this.call.conn
		if (!this.closed()) {
			if (this.call.mic) want.set('me', this.call.mic)
			if (this.call.tone) want.set('tone', this.call.tone)
			for (const s of c.sessions) { const x = s.sid !== c.sid && s.inCall && !(s.group ?? 0) ? this.call.transport?.remotes.get(s.sid)?.cam.getAudioTracks()[0] : null; if (x) want.set(s.sid, x) }
			// Somebody who could not come and left a film: every window plays it by itself.
			const v = document.querySelector<HTMLVideoElement>('.rtv-speaks video'), take = v && ((v as any).captureStream ?? (v as any).mozCaptureStream)
			if (v && v.readyState > 1 && take) { const h = this.chair?.v === v ? this.chair : { v, s: take.call(v) as MediaStream }; this.chair = h; const x = h.s.getAudioTracks()[0]; if (x) want.set('chair', x) } else this.chair = null
		}
		for (const [k, v] of this.voices) if (want.get(k) !== v.track || v.track.readyState === 'ended') { v.src.disconnect(); this.voices.delete(k) }
		for (const [k, track] of want) if (!this.voices.has(k) && track.readyState === 'live') { const src = this.ctx.createMediaStreamSource(new MediaStream([track])); src.connect(this.gain); this.voices.set(k, { track, src }) }
	}
	private chair: { v: HTMLVideoElement, s: MediaStream } | null = null

	private point(owner: string, sid: string, x: number, y: number) { const l = this.trails.get(owner) ?? []; l.push({ sid, x, y, t: performance.now() }); this.trails.set(owner, l.slice(-400)) }

	private eye(track: MediaStreamTrack) {
		let v = this.eyes.get(track.id)
		if (!v) { v = document.createElement('video'); v.muted = true; v.playsInline = true; v.srcObject = new MediaStream([track]); v.play().catch(() => {}); this.eyes.set(track.id, v) } else if (v.paused) v.play().catch(() => {})
		return v
	}

	/* ---------- time ---------- */

	private tick() {
		const now = performance.now()
		this.gain.gain.setTargetAtTime(this.closed() ? 0 : 1, this.ctx.currentTime, 0.01)
		if (now - this.wired > 400) { this.wired = now; this.wire(); if (this.reel?.full && !this.renewing) this.renew() }
		if (now - this.last < 1000 / RATES[this.rate] - 12) return
		// The machine has more important things to do than a film: rather fewer pictures than a call that stutters.
		this.asked++
		const dt = Math.min(0.2, (now - this.last) / 1000); this.last = now
		if (!this.writer || (this.writer.desiredSize ?? 1) > 0) { this.paint(dt); this.show(); this.painted++; this.cost += (performance.now() - now - this.cost) * 0.05 }
		if (now - this.checked > 4000) {
			const got = this.painted / ((now - this.checked) / 1000), gap = 1000 / RATES[this.rate], first = !this.checked
			this.checked = now; this.painted = 0
			if (first) return
			if ((got < RATES[this.rate] * 0.72 || this.cost > gap * 0.45) && this.rate < RATES.length - 1) { this.rate++; this.slowed++; this.easy = 0 }
			else if (this.rate && this.cost < 1000 / RATES[this.rate - 1] * 0.2 && ++this.easy > 5 * this.slowed) { this.rate--; this.easy = 0 }
		}
	}

	private show() {
		if (!this.writer) return
		const f = new VideoFrame(this.canvas, { timestamp: Math.round(performance.now() * 1000) })
		this.writer.write(f).catch(() => f.close())
	}

	/* ---------- the picture ---------- */

	private fit(s: string, max: number) {
		const g = this.g, k = g.font + max + s, was = this.fits.get(k)
		if (was !== undefined) return was
		let x = s
		if (g.measureText(x).width > max) { while (x.length > 1 && g.measureText(x + '…').width > max) x = x.slice(0, -1); x = x.trimEnd() + '…' }
		if (this.fits.size > 600) this.fits.clear()
		this.fits.set(k, x); return x
	}
	private lines(s: string, max: number, most: number, tail = false) {
		const g = this.g, out: string[] = []; let l = ''
		for (const w of s.split(/\s+/)) { const x = l ? l + ' ' + w : w; if (l && g.measureText(x).width > max) { out.push(l); l = w } else l = x }
		if (l) out.push(l)
		if (out.length <= most) return out.map((x) => this.fit(x, max))
		// Of running speech the end is what was just said.
		return (tail ? out.slice(-most) : [...out.slice(0, most - 1), out.slice(most - 1).join(' ')]).map((x) => this.fit(x, max))
	}
	private box(x: number, y: number, w: number, h: number, r: number, fill?: string | CanvasGradient, line?: string, wide = 1) {
		const g = this.g; g.beginPath(); g.roundRect(x, y, w, h, r)
		if (fill) { g.fillStyle = fill; g.fill() }
		if (line) { g.strokeStyle = line; g.lineWidth = wide; g.stroke() }
	}
	private cover(v: CanvasImageSource, vw: number, vh: number, r: Rect, whole: boolean) {
		const k = (whole ? Math.min : Math.max)(r.w / vw, r.h / vh), w = vw * k, h = vh * k
		this.g.drawImage(v, r.x + (r.w - w) / 2, r.y + (r.h - h) / 2, w, h)
	}

	private paint(dt: number) {
		const g = this.g, call = this.call, s = call.conn.state, now = call.conn.now(), ms = performance.now(), age = (ms - this.born) / 1000
		if (!s) return
		g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.textAlign = 'left'; g.textBaseline = 'alphabetic'
		g.drawImage(this.back, 0, 0)
		const curtain = this.closed()
		this.shut += ((curtain ? 1 : 0) - this.shut) * (curtain ? 1 : Math.min(1, dt * 4)) // it falls at once and rises slowly
		if (!curtain) {
			this.head(now)
			this.scene(dt, ms)
			this.words(now)
			this.cards(ms)
			this.cheers(ms)
		}
		if (this.shut > 0.01) { g.save(); g.globalAlpha = this.shut; g.drawImage(this.back, 0, 0); this.title(curtain, '', ms, 1); g.restore() }
		// Who opens the film first reads what it is.
		if (age < 4.6) { g.save(); g.globalAlpha = age < 3.8 ? 1 : Math.max(0, 1 - (age - 3.8) / 0.8); g.drawImage(this.back, 0, 0); this.title(s.room.name, `${day(this.startedAt)} ${new Date(this.startedAt * 1000).getFullYear()} · ${time(this.startedAt)}`, ms, Math.min(1, age / 0.9), this.people().map((p) => p.name)); g.restore() }
	}

	private head(now: number) {
		const g = this.g, s = this.call.conn.state!, topic = s.points.find((p) => p.state === 'active')
		crest(g, PAD + 15, 37, 13)
		g.font = face(700, 21); g.fillStyle = '#fff'; g.fillText(this.fit(s.room.name, 400), PAD + 40, 44)
		g.textAlign = 'right'; g.font = face(600, 17); g.fillStyle = '#ffffffb0'
		if (s.call) g.fillText(clock(Math.max(0, now - s.call.startedAt)), W - PAD, 43)
		if (topic) {
			g.font = face(650, 18)
			const text = this.fit(topic.title, 460), w = g.measureText(text).width + 64, x = W - PAD - 78 - w
			this.box(x, 20, w, 34, 17, '#ffc65c1f', '#ffc65c70', 1.2)
			g.fillStyle = GOLD; g.beginPath(); g.arc(x + 20, 37, 4.5, 0, 7); g.fill()
			g.textAlign = 'left'; g.fillStyle = '#fff3d6'; g.fillText(text, x + 36, 43)
		}
		g.textAlign = 'left'
	}

	/** What is shown large, if anything: whatever was opened last. */
	private main(all: ReturnType<Film['people']>, ms: number) {
		const on: { id: string, name: string, track?: MediaStreamTrack, v?: HTMLVideoElement }[] = all.filter((p) => p.screen && p.screen.readyState === 'live').map((p) => ({ id: 's' + p.sid, name: t('{name} shares the screen', { name: p.name }), track: p.screen! }))
		if (this.call.show?.board?.open()) on.push({ id: 'board', name: t('Board') })
		if (this.chair) on.push({ id: 'chair', name: '', v: this.chair.v })
		for (const k of this.opened.keys()) if (!on.some((x) => x.id === k)) this.opened.delete(k)
		for (const x of on) if (!this.opened.has(x.id)) this.opened.set(x.id, ms)
		return on.sort((a, b) => this.opened.get(b.id)! - this.opened.get(a.id)!)[0] ?? null
	}

	private scene(dt: number, ms: number) {
		const g = this.g, call = this.call, all = this.people(), big = this.main(all, ms), foot = H - PAD
		for (const p of all) {
			const v = p.mic ? call.levels.get(p.sid) ?? 0 : 0, was = this.glow.get(p.sid) ?? 0, to = v > 0.07 ? Math.min(1, 0.45 + v) : 0
			this.glow.set(p.sid, was + (to - was) * Math.min(1, dt * (to > was ? 14 : 3.5)))
			if (v > 0.09) this.talked.set(p.sid, ms)
		}
		// Too many for the picture: then those who spoke last are in it.
		const places = big ? 4 : 25, crowd = all.length > places
		let list = all
		if (crowd) { const top = new Set([...all].sort((a, b) => (this.talked.get(b.sid) ?? 0) - (this.talked.get(a.sid) ?? 0)).slice(0, places - (big ? 0 : 1)).map((p) => p.sid)); list = all.filter((p) => top.has(p.sid)) }
		const want = new Map<string, Rect>()
		if (big) {
			const w = 220, h = 124, mw = W - PAD * 2 - w - GAP, area = { x: PAD, y: TOP, w: mw, h: foot - TOP }
			const n = list.length + (crowd ? 0.36 : 0), y0 = TOP + Math.max(0, (area.h - n * (h + GAP) + GAP) / 2)
			list.forEach((p, i) => want.set(p.sid, { x: W - PAD - w, y: y0 + i * (h + GAP), w, h }))
			this.large(big, area, ms)
			if (crowd) { g.font = face(600, 16); g.fillStyle = '#ffffffb0'; g.textAlign = 'center'; g.fillText(t('and {n} more', { n: all.length - list.length }), W - PAD - w / 2, y0 + list.length * (h + GAP) + 18); g.textAlign = 'left' }
		} else {
			const n = list.length + (crowd ? 1 : 0), aw = W - PAD * 2, ah = foot - TOP
			let cols = 1, tw = 0
			for (let c = 1; c <= n; c++) { const r = Math.ceil(n / c), x = Math.min((aw - (c - 1) * GAP) / c, ((ah - (r - 1) * GAP) / r) * 16 / 9); if (x > tw + 0.5) { tw = x; cols = c } }
			const rows = Math.ceil(n / cols), th = tw * 9 / 16, y0 = TOP + (ah - rows * th - (rows - 1) * GAP) / 2
			const at = (i: number): Rect => { const r = Math.floor(i / cols), m = r === rows - 1 ? n - r * cols : cols, x0 = (W - m * tw - (m - 1) * GAP) / 2; return { x: x0 + (i % cols) * (tw + GAP), y: y0 + r * (th + GAP), w: tw, h: th } }
			list.forEach((p, i) => want.set(p.sid, at(i)))
			if (crowd) { const r = at(n - 1); this.box(r.x, r.y, r.w, r.h, 16, '#ffffff12', '#ffffff1f'); g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = face(700, r.h * 0.3); g.fillText('+' + (all.length - list.length), r.x + r.w / 2, r.y + r.h * 0.6); g.textAlign = 'left' }
		}
		// Tiles glide to their place when somebody comes or goes.
		for (const k of this.spots.keys()) if (!want.has(k)) this.spots.delete(k)
		for (const p of list) {
			const to = want.get(p.sid)!, r = this.spots.get(p.sid) ?? { x: to.x + to.w * 0.06, y: to.y + to.h * 0.06, w: to.w * 0.88, h: to.h * 0.88, a: 0 }, k = Math.min(1, dt * 7)
			for (const c of ['x', 'y', 'w', 'h'] as const) r[c] += (to[c] - r[c]) * k
			r.a = Math.min(1, r.a + dt * 3); this.spots.set(p.sid, r)
			this.tile(p, r, this.glow.get(p.sid) ?? 0)
		}
		const live = new Set(all.flatMap((p) => [p.cam?.id, p.screen?.id]))
		for (const [id, v] of this.eyes) if (!live.has(id)) { v.srcObject = null; this.eyes.delete(id) }
	}

	private tile(p: ReturnType<Film['people']>[number], r: Rect & { a: number }, glow: number) {
		const g = this.g, round = Math.min(18, r.h * 0.11), v = p.cam ? this.eye(p.cam) : null, seen = !!v && v.readyState > 1 && v.videoWidth > 0, [a, b] = HUES[hueOf(p.actor.startsWith('guest:') ? p.name : p.actor)]
		g.save(); g.globalAlpha *= r.a
		if (glow > 0.02) for (const [w, k] of [[14, 0.16], [8, 0.3]]) this.box(r.x, r.y, r.w, r.h, round, undefined, `rgba(255,198,92,${(k * glow).toFixed(3)})`, w)
		g.save(); g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, round); g.clip()
		if (seen) { g.fillStyle = '#0c0e20'; g.fillRect(r.x, r.y, r.w, r.h); this.cover(v!, v!.videoWidth, v!.videoHeight, r, v!.videoHeight > v!.videoWidth) } else {
			const d = g.createLinearGradient(r.x, r.y, r.x + r.w * 0.4, r.y + r.h); d.addColorStop(0, a); d.addColorStop(1, '#1b1e40'); g.fillStyle = d; g.fillRect(r.x, r.y, r.w, r.h)
			this.portrait(p, r.x + r.w / 2, r.y + r.h * 0.46, r.h * 0.27, b)
		}
		g.restore()
		this.box(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, round, undefined, glow > 0.06 ? `rgba(255,223,158,${Math.min(1, 0.35 + glow).toFixed(3)})` : '#ffffff1c', glow > 0.06 ? 3 : 1)
		// Name and whether the microphone is on.
		const size = Math.max(14, Math.min(20, r.h * 0.075)), high = size * 1.7, m = Math.max(7, r.h * 0.035)
		g.font = face(600, size)
		const text = this.fit(p.name, r.w - m * 2 - size * (p.mic ? 1.4 : 2.6)), w = g.measureText(text).width + size * (p.mic ? 1.3 : 2.4), x = r.x + m, y = r.y + r.h - m - high
		this.box(x, y, w, high, high / 2, glow > 0.06 ? GOLD : '#0d0f22c4')
		g.fillStyle = glow > 0.06 ? '#2a1d02' : '#fff'; g.fillText(text, x + size * 0.65, y + high * 0.68)
		if (!p.mic) mute(g, x + w - size * 0.95, y + high / 2, size * 0.5)
		if (p.hand) { const d = high * 0.62; g.beginPath(); g.arc(r.x + r.w - m - d, r.y + m + d, d, 0, 7); g.fillStyle = GOLD; g.fill(); g.font = `${d * 1.15}px system-ui`; g.textAlign = 'center'; g.fillText('✋', r.x + r.w - m - d, r.y + m + d * 1.42); g.textAlign = 'left' }
		g.restore()
	}

	private portrait(p: { actor: string, name: string }, x: number, y: number, r: number, hue: string) {
		const g = this.g; let i = this.faces.get(p.actor)
		if (!i) { i = new Image(); if (!p.actor.startsWith('guest:')) i.src = `${root()}/index.php/avatar/${encodeURIComponent(p.actor)}/512`; this.faces.set(p.actor, i) }
		g.beginPath(); g.arc(x, y, r + 5, 0, 7); g.fillStyle = '#ffffff1c'; g.fill()
		g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip()
		if (i.complete && i.naturalWidth) g.drawImage(i, x - r, y - r, r * 2, r * 2)
		else { g.fillStyle = hue; g.fillRect(x - r, y - r, r * 2, r * 2); g.fillStyle = '#fff'; g.font = face(650, r * 0.8); g.textAlign = 'center'; g.fillText(initials(p.name), x, y + r * 0.28) }
		g.restore()
	}

	private large(big: { id: string, name: string, track?: MediaStreamTrack, v?: HTMLVideoElement }, area: Rect, ms: number) {
		const g = this.g, v = big.v ?? (big.track ? this.eye(big.track) : null), vw = v ? v.videoWidth || 16 : 16, vh = v ? v.videoHeight || 9 : 9
		const k = Math.min(area.w / vw, area.h / vh), w = vw * k, h = vh * k, r = { x: area.x + (area.w - w) / 2, y: area.y + (area.h - h) / 2, w, h }
		g.save(); g.beginPath(); g.roundRect(r.x, r.y, r.w, r.h, 12); g.clip(); g.fillStyle = '#0c0e20'; g.fillRect(r.x, r.y, r.w, r.h)
		if (big.id === 'board') { g.save(); this.call.show?.board?.paint(g, r.x, r.y, r.w); g.restore() } else if (v && v.readyState > 1) g.drawImage(v, r.x, r.y, r.w, r.h)
		if (big.track) this.comets(big.id.slice(1), r, ms)
		g.restore()
		this.box(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1, 12, undefined, '#ffc65c55', 1.5)
		if (big.name && r.y - area.y > 32) { g.font = face(600, 16); g.fillStyle = '#ffffffc0'; g.fillText(this.fit(big.name, r.w), r.x + 4, r.y - 12) }
	}

	/** Fingers on the shared screen, in the colour of whoever points. */
	private comets(owner: string, r: Rect, ms: number) {
		const g = this.g, l = (this.trails.get(owner) ?? []).filter((p) => ms - p.t < 1100)
		if (l.length) this.trails.set(owner, l); else { this.trails.delete(owner); return }
		for (const sid of new Set(l.map((p) => p.sid))) {
			const own = l.filter((p) => p.sid === sid), who = sid === this.call.conn.sid ? { name: this.call.conn.state!.me.name, actor: this.call.conn.me } : this.call.conn.sessions.find((s) => s.sid === sid)
			if (!who) continue
			g.save(); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = INKS[hueOf(who.actor.startsWith('guest:') ? who.name : who.actor)]
			for (let i = 1; i < own.length; i++) { const k = 1 - (ms - own[i].t) / 1100; g.globalAlpha = k; g.lineWidth = 2 + 9 * k * k; g.beginPath(); g.moveTo(r.x + own[i - 1].x * r.w, r.y + own[i - 1].y * r.h); g.lineTo(r.x + own[i].x * r.w, r.y + own[i].y * r.h); g.stroke() }
			const p = own[own.length - 1], x = r.x + p.x * r.w, y = r.y + p.y * r.h
			g.globalAlpha = Math.min(1, 2 - 2 * (ms - p.t) / 1100); g.font = face(600, 14); const tw = g.measureText(who.name).width
			g.beginPath(); g.roundRect(x + 13, y + 9, tw + 18, 25, 12); g.fill(); g.fillStyle = NIGHT; g.fillText(who.name, x + 22, y + 26)
			g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 6, 0, 7); g.fill(); g.restore()
		}
	}

	/** What is being said, when it is written down, and the question from the audience. */
	private words(now: number) {
		const g = this.g, s = this.call.conn.state!, q = s.cast?.asks.find((a) => a.state === 'live')
		let y = H - PAD - 8
		const say = s.call?.transcript ? this.call.captions.filter((c) => now - c.at < (c.end ? 5 + c.body.length / 14 : 9)).slice(-2) : []
		const rows = say.map((c) => {
			g.font = face(550, 24)
			const who = c.sid === this.call.conn.sid ? s.me.name : this.call.conn.sessions.find((x) => x.sid === c.sid)?.name ?? ''
			return { who, l: this.lines(c.body, 820, 2, true) }
		})
		for (const r of rows.reverse()) {
			g.font = face(550, 24)
			const w = Math.max(...r.l.map((x) => g.measureText(x).width), 180) + 52, h = r.l.length * 32 + 46; y -= h
			this.box((W - w) / 2, y, w, h, 16, '#0b0d1fdc', '#ffffff1a')
			g.font = face(700, 15); g.fillStyle = GOLD; g.fillText(this.fit(r.who, w - 52), (W - w) / 2 + 26, y + 26)
			g.font = face(550, 24); g.fillStyle = '#fff'; r.l.forEach((x, i) => g.fillText(x, (W - w) / 2 + 26, y + 55 + i * 32))
			y -= 8
		}
		if (q) {
			g.font = face(650, 24)
			const l = this.lines(q.body, 700, 3), w = Math.max(...l.map((x) => g.measureText(x).width), 260) + 60, h = l.length * 32 + 50; y -= h
			this.box((W - w) / 2, y, w, h, 18, '#fff6e2', GOLD, 2)
			g.font = face(700, 15); g.fillStyle = '#8a5a00'; g.fillText(this.fit(q.anon ? t('A question from the audience') : t('{name} asks', { name: q.name }), w - 60), (W - w) / 2 + 30, y + 28)
			g.font = face(650, 24); g.fillStyle = NIGHT; l.forEach((x, i) => g.fillText(x, (W - w) / 2 + 30, y + 60 + i * 32))
		}
		this.low = Math.min(H - PAD - 12, y - (rows.length || q ? 6 : 0))
	}

	/** Decisions as they are taken, and the vote that led there. */
	private cards(ms: number) {
		const g = this.g, s = this.call.conn.state!, right = W - PAD - 12 - (this.opened.size ? 234 : 0) // not in front of the faces
		for (const m of s.moments) if (!this.known.has(m.id)) { this.known.add(m.id); if ((m.kind === 'decision' || m.kind === 'task') && m.callId === s.call?.id) this.news.push({ m, at: 0 }) }
		const n = this.news[0]
		if (n) {
			n.at ||= ms
			const a = (ms - n.at) / 1000, k = a < 0.5 ? 1 - (1 - a / 0.5) ** 3 : a > 7.4 ? Math.max(0, 1 - (a - 7.4) / 0.6) : 1
			g.save(); g.globalAlpha = k; g.font = face(650, 25)
			const l = this.lines(n.m.body, 560, 3), w = Math.max(...l.map((x) => g.measureText(x).width), 240) + 128, h = l.length * 33 + 62, x = PAD + 10 - (1 - k) * 40, y = TOP + 12
			this.box(x, y, w, h, 18, '#1b1e40f2', GOLD, 2)
			seal(g, x + 52, y + h / 2, 27, n.m.kind === 'decision' ? '#b3261e' : '#1c7f76')
			g.font = face(700, 15); g.fillStyle = GOLD; g.fillText(this.fit(`${n.m.kind === 'decision' ? t('Decision') : t('Task')} · ${n.m.assigneeName || n.m.name}`, w - 124), x + 98, y + 32)
			g.font = face(650, 25); g.fillStyle = '#fff'; l.forEach((q, i) => g.fillText(q, x + 98, y + 64 + i * 33))
			g.restore()
			if (a > 8) this.news.shift()
		}
		const p = this.call.show?.poll
		if (p && (!p.end || Date.now() - p.end < 12000)) {
			g.save(); g.font = face(650, 20)
			const w = 372, head = this.lines(p.q, w - 44, 3), h = head.length * 26 + 44 + p.a.length * 46 + 22, x = right - w, y = this.low - h, top = Math.max(1, ...p.n)
			this.box(x, y, w, h, 18, '#1b1e40f2', '#ffc65c90', 1.5)
			g.font = face(700, 14); g.fillStyle = GOLD; g.fillText(p.end ? t('Result') : t('Poll'), x + 22, y + 28)
			g.font = face(650, 20); g.fillStyle = '#fff'; head.forEach((q, i) => g.fillText(q, x + 22, y + 54 + i * 26))
			p.a.forEach((q, i) => {
				const by = y + 44 + head.length * 26 + i * 46, v = p.shown ? p.n[i] ?? 0 : 0
				this.box(x + 22, by + 26, w - 44, 7, 3.5, '#ffffff1f'); if (v) this.box(x + 22, by + 26, Math.max(7, (w - 44) * v / Math.max(top, p.t)), 7, 3.5, v === top ? GOLD : '#7b83d8')
				g.font = face(550, 16); g.fillStyle = '#ffffffe0'; g.fillText(this.fit(q, w - 90), x + 22, by + 19)
				if (p.shown) { g.textAlign = 'right'; g.fillText(String(v), x + w - 22, by + 19); g.textAlign = 'left' }
			})
			g.font = face(550, 14); g.fillStyle = '#ffffff90'; g.fillText(t('{n} of {of} have voted', { n: p.t, of: p.of }), x + 22, y + h - 14)
			g.restore()
		} else if (this.call.show?.gauge) {
			const q = this.call.show.gauge, w = 460, x = right - w, y = this.low - 136
			this.box(x, y, w, 136, 18, '#1b1e40f2', '#ffc65c90', 1.5)
			g.font = face(650, 19); g.fillStyle = '#fff'; this.lines(q.q, w - 44, 2).forEach((l, i) => g.fillText(l, x + 22, y + 32 + i * 24))
			this.box(x + 22, y + 90, w - 44, 4, 2, '#ffffff30')
			g.fillStyle = GOLD; for (const v of q.at) { g.globalAlpha = 0.85; g.beginPath(); g.arc(x + 22 + v * (w - 44), y + 92, 8, 0, 7); g.fill() } g.globalAlpha = 1
			g.font = face(550, 14); g.fillStyle = '#ffffffb0'; g.fillText(this.fit(q.a, 200), x + 22, y + 120); g.textAlign = 'right'; g.fillText(this.fit(q.b, 200), x + w - 22, y + 120); g.textAlign = 'left'
		}
	}

	private cheers(ms: number) {
		const g = this.g, now = new Set(this.call.flyers.map((f) => f.id))
		for (const k of this.flown.keys()) if (!now.has(k)) this.flown.delete(k)
		for (const f of this.call.flyers) {
			if (!this.flown.has(f.id)) this.flown.set(f.id, ms)
			const a = (ms - this.flown.get(f.id)!) / 3000, r = this.spots.get(f.sid)
			if (a > 1) continue
			const x = r ? r.x + r.w * (0.72 + 0.1 * Math.sin(f.id)) : 80 + (f.id * 97) % 200, y0 = r ? r.y + r.h - 20 : H - 40
			g.save(); g.globalAlpha = a < 0.1 ? a * 10 : 1 - Math.max(0, a - 0.6) / 0.4; g.font = '40px system-ui'; g.textAlign = 'center'; g.fillText(f.emoji, x + Math.sin(a * 9 + f.id) * 12, y0 - a * 190); g.restore()
		}
	}

	private title(big: string, small: string, ms: number, k: number, who: string[] = []) {
		const g = this.g
		g.save(); g.textAlign = 'center'; g.globalAlpha *= k
		table(g, W / 2, 236, 118, ms / 1000)
		g.font = face(700, 54)
		const l = this.lines(big, 1000, 2); if (l.length > 1) g.font = face(700, 46)
		const y = 452 + (1 - k) * 14
		g.fillStyle = '#fff'; l.forEach((x, i) => g.fillText(x, W / 2, y + i * 54))
		const y1 = y + (l.length - 1) * 54
		const d = g.createLinearGradient(W / 2 - 150, 0, W / 2 + 150, 0); d.addColorStop(0, '#ffc65c00'); d.addColorStop(0.5, GOLD); d.addColorStop(1, '#ffc65c00'); g.fillStyle = d; g.fillRect(W / 2 - 150 * k, y1 + 28, 300 * k, 2)
		if (small) { g.font = face(550, 24); g.fillStyle = GLOW; g.fillText(small, W / 2, y1 + 70) }
		if (who.length) { g.font = face(500, 19); g.fillStyle = '#ffffff9c'; g.fillText(this.fit(who.slice(0, 12).join(', ') + (who.length > 12 ? ' …' : ''), 980), W / 2, y1 + 108) }
		g.restore()
	}
}

/* ---------- things that are drawn once, or by hand ---------- */

/** The night behind everything: indigo, a lamp from above, and the rim of a great table. */
function hall() {
	const c = document.createElement('canvas'); c.width = W; c.height = H
	const g = c.getContext('2d')!
	const d = g.createLinearGradient(0, 0, 0, H); d.addColorStop(0, '#1a1d42'); d.addColorStop(1, '#0e1024'); g.fillStyle = d; g.fillRect(0, 0, W, H)
	const l = g.createRadialGradient(W / 2, -160, 60, W / 2, -160, 900); l.addColorStop(0, '#ffc65c2e'); l.addColorStop(0.45, '#6d5bd01f'); l.addColorStop(1, '#6d5bd000'); g.fillStyle = l; g.fillRect(0, 0, W, H)
	g.strokeStyle = '#ffc65c12'; g.lineWidth = 2
	for (const r of [900, 930, 1010]) { g.beginPath(); g.arc(W / 2, H + 760, r, 0, 7); g.stroke() }
	for (let i = -20; i <= 20; i++) { const a = -Math.PI / 2 + i * 0.045; g.beginPath(); g.moveTo(W / 2 + Math.cos(a) * 930, H + 760 + Math.sin(a) * 930); g.lineTo(W / 2 + Math.cos(a) * 1010, H + 760 + Math.sin(a) * 1010); g.stroke() }
	return c
}

function crest(g: G, x: number, y: number, r: number) {
	g.save(); g.strokeStyle = GOLD; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * 0.62, 0, 7); g.stroke(); g.fillStyle = GOLD
	for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 1.9, 0, 7); g.fill() }
	g.restore()
}

/** The round table from above, twelve seats, a light that goes round. */
function table(g: G, x: number, y: number, r: number, s: number) {
	g.save(); g.translate(x, y)
	const d = g.createRadialGradient(0, -r * 0.3, r * 0.1, 0, 0, r); d.addColorStop(0, '#5b4424'); d.addColorStop(0.7, '#36270f'); d.addColorStop(1, '#241906')
	g.beginPath(); g.arc(0, 0, r * 0.8, 0, 7); g.fillStyle = d; g.fill()
	g.strokeStyle = GOLD; g.lineWidth = 3; g.stroke()
	g.lineWidth = 1.2; g.strokeStyle = '#ffc65c80'; g.beginPath(); g.arc(0, 0, r * 0.7, 0, 7); g.stroke(); g.beginPath(); g.arc(0, 0, r * 0.24, 0, 7); g.stroke()
	for (let i = 0; i < 12; i++) {
		const a = i * Math.PI / 6 - Math.PI / 2, near = Math.max(0, Math.cos(a - s * 0.9)) ** 6
		g.strokeStyle = '#ffc65c50'; g.beginPath(); g.moveTo(Math.cos(a + Math.PI / 12) * r * 0.24, Math.sin(a + Math.PI / 12) * r * 0.24); g.lineTo(Math.cos(a + Math.PI / 12) * r * 0.7, Math.sin(a + Math.PI / 12) * r * 0.7); g.stroke()
		if (near > 0.02) { g.fillStyle = `rgba(255,198,92,${(near * 0.3).toFixed(3)})`; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 19, 0, 7); g.fill() }
		g.fillStyle = near > 0.4 ? '#ffe9bd' : '#c98f35'; g.beginPath(); g.arc(Math.cos(a) * r, Math.sin(a) * r, 8.5, 0, 7); g.fill()
	}
	// A sword lies in the middle.
	g.rotate(0.7); g.fillStyle = '#f3e7cd'; g.beginPath(); g.moveTo(0, -r * 0.6); g.lineTo(5, -r * 0.52); g.lineTo(5, r * 0.24); g.lineTo(-5, r * 0.24); g.lineTo(-5, -r * 0.52); g.fill()
	g.fillStyle = '#ffffff70'; g.fillRect(-0.7, -r * 0.52, 1.4, r * 0.74)
	g.fillStyle = GOLD; g.beginPath(); g.roundRect(-22, r * 0.24, 44, 7, 3.5); g.fill(); g.fillRect(-3.5, r * 0.28, 7, r * 0.2); g.beginPath(); g.arc(0, r * 0.51, 7, 0, 7); g.fill()
	g.restore()
}

/** Wax with a check mark. */
function seal(g: G, x: number, y: number, r: number, wax: string) {
	g.save(); g.fillStyle = wax; g.beginPath()
	for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, q = r * (1 + 0.05 * Math.sin(a * 7) + 0.03 * Math.sin(a * 3 + 1)); g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q) }
	g.fill(); g.strokeStyle = '#ffffff38'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, r * 0.74, 0, 7); g.stroke()
	g.strokeStyle = '#fff3d6'; g.lineWidth = 4; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(x - r * 0.34, y + r * 0.02); g.lineTo(x - r * 0.08, y + r * 0.28); g.lineTo(x + r * 0.38, y - r * 0.28); g.stroke(); g.restore()
}

/** A microphone that is off. */
function mute(g: G, x: number, y: number, r: number) {
	g.save(); g.strokeStyle = g.fillStyle = '#ff8d84'; g.lineWidth = r * 0.24; g.lineCap = 'round'
	g.beginPath(); g.roundRect(x - r * 0.34, y - r, r * 0.68, r * 1.15, r * 0.34); g.fill()
	g.beginPath(); g.arc(x, y - r * 0.1, r * 0.62, 0.2, Math.PI - 0.2); g.stroke(); g.beginPath(); g.moveTo(x, y + r * 0.5); g.lineTo(x, y + r * 0.9); g.stroke()
	g.strokeStyle = '#0d0f22'; g.lineWidth = r * 0.5; g.beginPath(); g.moveTo(x - r * 0.8, y - r * 0.85); g.lineTo(x + r * 0.8, y + r * 0.8); g.stroke()
	g.strokeStyle = '#ff8d84'; g.lineWidth = r * 0.22; g.beginPath(); g.moveTo(x - r * 0.8, y - r * 0.85); g.lineTo(x + r * 0.8, y + r * 0.8); g.stroke(); g.restore()
}
