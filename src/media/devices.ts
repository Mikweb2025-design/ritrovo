import { root, token as csrf } from '../nc'
import type { RoomConn } from '../room'

export interface Prefs { mic: boolean, cam: boolean, micId?: string, camId?: string }
export const loadPrefs = (): Prefs => { try { return { mic: true, cam: true, ...JSON.parse(localStorage.getItem('roundtable.devices') ?? '{}') } } catch { return { mic: true, cam: true } } }
export const savePrefs = (p: Prefs) => { try { localStorage.setItem('roundtable.devices', JSON.stringify(p)) } catch { /* private window */ } }

export async function capture(kind: 'mic' | 'cam', id?: string): Promise<MediaStreamTrack> {
	const s = await navigator.mediaDevices.getUserMedia(kind === 'mic'
		? { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, ...(id ? { deviceId: { ideal: id } } : {}) } }
		: { video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, ...(id ? { deviceId: { ideal: id } } : {}) } })
	return s.getTracks()[0]
}

let ctx: AudioContext | null = null
/** Calls and doors that need sound. When the last one is gone the sound system rests, or it would cost battery as long as the app is open. */
let users = 0, rest = 0
export function sounding(n: 1 | -1) {
	users = Math.max(0, users + n); clearTimeout(rest)
	if (!users) rest = window.setTimeout(() => { for (const c of [ctx, inner]) if (c?.state === 'running') c.suspend().catch(() => {}) }, 5000)
}
/** A phone call, Siri or an alarm takes the sound away and does not always give it back. */
const revive = () => { if (!document.hidden && users) for (const c of [ctx, inner]) if (c && c.state !== 'running' && c.state !== 'closed') c.resume().catch(() => {}) }
if (typeof document !== 'undefined') { for (const e of ['pointerdown', 'touchend', 'click']) document.addEventListener(e, revive, { capture: true, passive: true }); document.addEventListener('visibilitychange', revive) }
/** Pictures with sound that the browser did not want to start without a touch. */
const shy = new Set<HTMLMediaElement>()
export function start(el: HTMLMediaElement, told: () => void) {
	el.play().catch((e) => {
		if (e?.name !== 'NotAllowedError') return
		if (!shy.size) { told(); document.addEventListener('click', () => { const all = [...shy]; shy.clear(); all.forEach((x) => { if (x.isConnected) start(x, told) }) }, { capture: true, once: true }) }
		shy.add(el)
	})
}
/** Plays voices placed around the table. */
export const audio = () => {
	if (!ctx) { const c = ctx = new AudioContext(); (c as any).onerror = () => { deaf = true } }
	if (ctx.state === 'suspended') ctx.resume().catch(() => {})
	return ctx
}
/** True after the loudspeaker failed inside the audio graph: then the plain video elements play the sound. */
let deaf = false
export const placed = () => !deaf

let volume: GainNode | null = null
let quieter: number[] = []
/** Voices placed around the table go through here, so all of them can be turned down together. */
export const speaker = () => { const c = audio(); if (volume?.context !== c) { volume = c.createGain(); volume.gain.value = Math.min(1, ...quieter); volume.connect(c.destination) } return volume }
export const loudness = () => Math.min(1, ...quieter)
/** An iPhone does not let a page set the volume. There the others are silent for that moment, or nobody could hear the voice that reads to them. */
const stilled = new Set<HTMLVideoElement>()
const still = (x: HTMLVideoElement, on: boolean) => { if (on && !x.muted) { stilled.add(x); x.muted = true } else if (!on && stilled.delete(x) && !x.dataset.placed) { x.muted = false; start(x, () => {}) } }
/** For a picture that comes while something else is being heard. */
export const join = (x: HTMLVideoElement) => { const v = loudness(); x.volume = v; if (v < 0.5 && x.volume !== v) still(x, true) }
/** Turns the call down while something else has to be heard. Gives back how to undo it. */
export function hush(to: number) {
	const set = () => { const v = loudness(); if (volume) volume.gain.setTargetAtTime(v, volume.context.currentTime, 0.08); document.querySelectorAll<HTMLVideoElement>('.rtv-stage video').forEach((x) => { x.volume = v; if (v >= 0.5) still(x, false); else if (x.volume !== v) still(x, true) }) }
	quieter.push(to); set(); let done = false
	return () => { if (done) return; done = true; quieter.splice(quieter.indexOf(to), 1); set() }
}

let own: (() => void) | null = null
/** How loud the viewer of a livestream wants it. */
export const setLoudness = (v: number) => { own?.(); own = v < 1 ? hush(v) : null }

let inner: AudioContext | null = null
/** Measures and mixes without touching a loudspeaker, so unplugging the headset can not stop it. */
export const ears = () => {
	if (!inner || inner.state === 'closed') {
		try { inner = new AudioContext({ sinkId: { type: 'none' } } as any) } catch { inner = new AudioContext() }
		const c: any = inner
		c.onerror = () => { if (inner === c) inner = null }
	}
	if (inner.state !== 'running') inner.resume().catch(() => {})
	return inner
}

const taps = new Map<MediaStreamTrack, { ctx: AudioContext, node: MediaStreamAudioSourceNode, users: number }>()
/** One way in for each voice, however many listen to it: its loudness and the last half minute read the same one. */
export function tap(track: MediaStreamTrack): { node: MediaStreamAudioSourceNode, free: (to: AudioNode) => void } {
	const a = ears(); let x = taps.get(track)
	if (!x || x.ctx !== a) { x = { ctx: a, node: a.createMediaStreamSource(new MediaStream([track])), users: 0 }; taps.set(track, x) }
	const mine = x; let done = false; mine.users++
	return { node: mine.node, free: (to) => {
		if (done) return
		done = true; try { mine.node.disconnect(to) } catch { /* that one is gone already */ }
		if (!--mine.users) { mine.node.disconnect(); if (taps.get(track) === mine) taps.delete(track) }
	} }
}

/** Loudness 0..1 of a track, cheap enough to read ten times a second. */
export function meter(track: MediaStreamTrack): { level: () => number, stop: () => void, dead: () => boolean } {
	const src = tap(track), a = src.node.context as AudioContext, an = a.createAnalyser()
	an.fftSize = 512; src.node.connect(an)
	const buf = new Float32Array(an.fftSize)
	return { level: () => { an.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.min(1, Math.sqrt(s / buf.length) * 6) }, stop: () => { src.free(an) }, dead: () => inner !== a }
}

/** Puts something made in the browser into the own files and shows it in the room. */
export async function store(conn: RoomConn, blob: Blob, name: string, ext: string, more: object = {}) {
	const base = `${root()}/remote.php/dav/files/${encodeURIComponent(conn.me)}/`
	const h = { requesttoken: csrf() }
	// The app was called Ritrovo until 0.3; whoever has that folder keeps it.
	const dir = (await fetch(base + 'Ritrovo', { method: 'PROPFIND', headers: { ...h, Depth: '0' } })).ok ? 'Ritrovo/' : 'Round Table/'
	await fetch(base + dir, { method: 'MKCOL', headers: h }) // 405 when it already exists
	const stamp = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16).replace('T', ' ').replace(':', '.')
	const file = `${name.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80)} ${stamp}.${ext}`
	const r = await fetch(base + dir + encodeURIComponent(file), { method: 'PUT', headers: h, body: blob })
	if (!r.ok) throw new Error('upload ' + r.status)
	const id = parseInt(r.headers.get('OC-FileId') ?? '', 10)
	if (id) await conn.act('POST', '/files', { fileId: id, ...more })
}
