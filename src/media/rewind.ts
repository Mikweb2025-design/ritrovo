import type { Session } from '../types'
import { ears } from './call'

const KEEP = 30, RATE = 100
export interface Shot { at: number, sid: string, name: string, pic: HTMLCanvasElement }
/** `from` and `to`: where the last thing that was said begins and ends. `silent`: nobody spoke at all. */
export interface Take { url: string, seconds: number, from: number, to: number, silent: boolean, wave: { v: number, sid: string }[], shots: Shot[] }

/** Finds the last stretch of speech, so that nobody has to listen to silence: at most fifteen seconds, and a pause inside a sentence does not cut it. */
export function spoken(wave: number[], seconds: number): { from: number, to: number, silent: boolean } {
	const bin = seconds / wave.length, floor = Math.max(0.012, Math.max(...wave) * 0.08), last = wave.reduce((l, v, i) => (v > floor ? i : l), -1)
	if (last < 0) return { from: 0, to: seconds, silent: true }
	let from = last, gap = 0
	for (let i = last; i >= 0 && (last - i) * bin <= 15; i--) {
		if (wave[i] > floor) { from = i; gap = 0 } else if ((gap += bin) > 2.5 && (last - from) * bin >= 3) break
	}
	return { from: Math.max(0, from * bin - 0.4), to: Math.min(seconds, (last + 1) * bin + 0.5), silent: false }
}

/**
 * Remembers the last half minute of the call, so one can listen again to what was just said.
 * It stays in the memory of this window, is overwritten all the time, and is never stored or sent.
 */
export class Rewind {
	private node: ScriptProcessorNode | null = null
	private ctx: AudioContext | null = null
	private rate = 24000
	private ring = new Float32Array(0)
	private pos = 0
	private full = 0
	private srcs = new Map<string, { t: MediaStreamTrack, n: MediaStreamAudioSourceNode }>()
	private shots: Shot[] = []
	private who: { at: number, sid: string }[] = []
	private spare: HTMLCanvasElement[] = []

	/** Ten times a second, with every voice, one's own too, and who speaks now. */
	tick(tracks: Map<string, MediaStreamTrack>, speaking: string, people: Session[], n: number) {
		const a = ears()
		if (a !== this.ctx) { this.unplug(); this.plug(a) }
		for (const [sid, s] of this.srcs) if (tracks.get(sid) !== s.t) { s.n.disconnect(); this.srcs.delete(sid) }
		for (const [sid, t] of tracks) if (!this.srcs.has(sid)) { const s = a.createMediaStreamSource(new MediaStream([t])); s.connect(this.node!); this.srcs.set(sid, { t, n: s }) }
		const at = performance.now() / 1000
		if (speaking !== this.who[this.who.length - 1]?.sid) this.who.push({ at, sid: speaking })
		while (this.who.length > 1 && this.who[1].at < at - KEEP) this.who.shift()
		while (this.shots.length && this.shots[0].at < at - KEEP) this.spare.push(this.shots.shift()!.pic)
		if (n % 5 || !speaking) return
		const v = document.querySelector<HTMLVideoElement>(`.rtv-stage [data-voice="${speaking}"] video`), p = people.find((x) => x.sid === speaking)
		if (!v || v.hidden || !v.videoWidth || !p) return
		const pic = this.spare.pop() ?? Object.assign(document.createElement('canvas'), { width: 256, height: 144 })
		const k = Math.max(256 / v.videoWidth, 144 / v.videoHeight), w = v.videoWidth * k, h = v.videoHeight * k
		pic.getContext('2d')!.drawImage(v, (256 - w) / 2, (144 - h) / 2, w, h)
		this.shots.push({ at, sid: speaking, name: p.name, pic })
	}

	private plug(a: AudioContext) {
		this.ctx = a; const step = Math.max(1, Math.round(a.sampleRate / 24000)); this.rate = a.sampleRate / step
		this.ring = new Float32Array(Math.ceil(this.rate * KEEP)); this.pos = this.full = 0
		const p = this.node = a.createScriptProcessor(4096, 1, 1)
		p.onaudioprocess = (e) => {
			const d = e.inputBuffer.getChannelData(0), r = this.ring
			for (let i = 0; i + step <= d.length; i += step) { let s = 0; for (let k = 0; k < step; k++) s += d[i + k]; r[this.pos] = s / step; this.pos = (this.pos + 1) % r.length; if (this.full < r.length) this.full++ }
		}
		p.connect(a.destination) // it gives out silence, but only runs when connected
	}

	/** Everything still in memory, ready to be played. */
	take(): Take | null {
		const n = this.full, seconds = n / this.rate
		if (seconds < 1.5) return null
		const now = performance.now() / 1000, r = this.ring, first = (this.pos - n + r.length) % r.length, b = new DataView(new ArrayBuffer(44 + n * 2))
		const word = (o: number, s: string) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)))
		word(0, 'RIFF'); b.setUint32(4, 36 + n * 2, true); word(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, this.rate, true); b.setUint32(28, this.rate * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); word(36, 'data'); b.setUint32(40, n * 2, true)
		const wave = Array.from({ length: RATE }, () => ({ v: 0, sid: '' }))
		for (let i = 0; i < n; i++) { const x = r[(first + i) % r.length], w = wave[Math.min(RATE - 1, Math.floor((i / n) * RATE))]; b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true); if (Math.abs(x) > w.v) w.v = Math.abs(x) }
		const start = now - seconds
		wave.forEach((w, i) => { const t = start + ((i + 0.5) / RATE) * seconds; w.sid = [...this.who].reverse().find((x) => x.at <= t + 0.3)?.sid ?? '' })
		return { ...spoken(wave.map((w) => w.v), seconds), url: URL.createObjectURL(new Blob([b.buffer], { type: 'audio/wav' })), seconds, wave, shots: this.shots.filter((s) => s.at >= start).map((s) => { const pic = document.createElement('canvas'); pic.width = 256; pic.height = 144; pic.getContext('2d')!.drawImage(s.pic, 0, 0); return { ...s, at: s.at - start, pic } }) }
	}

	private unplug() { this.srcs.forEach((s) => s.n.disconnect()); this.srcs.clear(); if (this.node) { this.node.onaudioprocess = null; this.node.disconnect() } this.node = this.ctx = null }
	/** Forgets everything, at the end of a call and when changing to another group. */
	stop() { this.unplug(); this.ring = new Float32Array(0); this.pos = this.full = 0; this.shots = []; this.who = []; this.spare = [] }
}
