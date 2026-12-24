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
/** Plays voices placed around the table. */
export const audio = () => {
	if (!ctx) { const c = ctx = new AudioContext(); (c as any).onerror = () => { deaf = true } }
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
/** Turns the call down while something else has to be heard. Gives back how to undo it. */
export function hush(to: number) {
	const set = () => { const v = loudness(); if (volume) volume.gain.setTargetAtTime(v, volume.context.currentTime, 0.08); document.querySelectorAll<HTMLVideoElement>('.rtv-stage video').forEach((x) => { x.volume = v }) }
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
