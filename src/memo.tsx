import { useEffect, useRef, useState } from 'preact/hooks'
import { clock, t } from './nc'
import type { RoomConn } from './room'
import type { Message } from './types'
import { Icon, attempt, toast } from './ui'
import { Travel } from './light'
import { load } from './viewer'

/** Records a voice message. What is seen moving is the voice itself. */
const tapes = new Map<string, { file: File, sec: number }>()
/** Something was being said here when the conversation was left. */
export const taped = (k: string) => tapes.has(k)
export function Recorder({ k: key, done, close }: { k: string, done: (f: File, seconds: number) => void, close: () => void }) {
	const [over, setOver] = useState(() => tapes.get(key) ?? null), [sec, setSec] = useState(over?.sec ?? 0), [bars, setBars] = useState<number[]>([]), thrown = useRef(false)
	const rec = useRef<MediaRecorder | null>(null), keep = useRef(false), end = useRef(close), send = useRef(done)
	end.current = close; send.current = done
	useEffect(() => {
		if (over) return
		let off = false, timer = 0, ctx: AudioContext | null = null, mic: MediaStream | null = null
		navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).then((s) => {
			if (off) { s.getTracks().forEach((x) => x.stop()); return }
			mic = s
			const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus'].find((x) => MediaRecorder.isTypeSupported(x)) ?? ''
			const r = new MediaRecorder(s, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined), parts: Blob[] = [], t0 = performance.now()
			rec.current = r
			r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data) }
			r.onstop = () => {
				s.getTracks().forEach((x) => x.stop())
				const long = (performance.now() - t0) / 1000
				clearInterval(timer)
				if (!thrown.current && long > 0.6) { const mime = (r.mimeType || 'audio/webm').split(';')[0]; const file = new File(parts, `${t('Voice message')} ${new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '.')}.${mime.includes('mp4') ? 'm4a' : mime.includes('ogg') ? 'ogg' : 'webm'}`, { type: mime }), sec = Math.max(1, Math.round(long))
					if (keep.current) send.current(file, sec)
					// The microphone went away, or somebody looked into another conversation: what was said is still there.
					else { tapes.set(key, { file, sec }); if (!off) { setOver({ file, sec }); setSec(sec); toast(t('The recording has ended. Send it or throw it away.')); return } }
				}
				end.current()
			}
			r.start(1000)
			ctx = new AudioContext(); const a = ctx.createAnalyser(); a.fftSize = 512; ctx.createMediaStreamSource(s).connect(a); const d = new Uint8Array(512)
			timer = window.setInterval(() => {
				a.getByteTimeDomainData(d); let v = 0; for (const x of d) v = Math.max(v, Math.abs(x - 128) / 128)
				setBars((b) => [...b.slice(-39), Math.min(1, v * 1.8)]); const long = (performance.now() - t0) / 1000; setSec(long)
				if (long > 600) { keep.current = true; r.stop() }
			}, 90)
		}).catch(() => { toast(t('The microphone could not be used.')); end.current() })
		return () => { off = true; clearInterval(timer); ctx?.close(); if (rec.current?.state === 'recording') rec.current.stop(); else mic?.getTracks().forEach((x) => x.stop()) }
	}, [])
	const stop = (k: boolean) => {
		if (over) { tapes.delete(key); if (k) done(over.file, over.sec); return close() }
		keep.current = k; thrown.current = !k; if (rec.current?.state === 'recording') rec.current.stop(); else close()
	}
	return <div class="rtv-rec" role="group" aria-label={t('Recording a voice message')}><button type="button" class="rtv-ib" aria-label={t('Throw away')} title={t('Throw away')} onClick={() => stop(false)}><Icon name="trash" /></button><i /><b>{clock(sec)}</b>
		<span aria-hidden="true">{bars.map((v, i) => <em key={i} style={{ height: `${10 + v * 90}%` }} />)}</span>
		<button type="button" class="rtv-ib send" aria-label={t('Send the voice message')} title={t('Send the voice message')} onClick={() => stop(true)}><Icon name="send" /></button></div>
}

let playing: HTMLAudioElement | null = null
export function Voice({ m, conn }: { m: Message, conn: RoomConn }) {
	const a = useRef<HTMLAudioElement | null>(null), [on, setOn] = useState(false), [at, setAt] = useState(0), [speed, setSpeed] = useState(1)
	const len = Math.max(1, m.meta?.voice ?? 1)
	useEffect(() => () => { if (a.current) { a.current.pause(); URL.revokeObjectURL(a.current.src) } }, [])
	const play = () => attempt(async () => {
		if (!a.current) {
			const x = new Audio(URL.createObjectURL(await load(conn, m)))
			x.ontimeupdate = () => setAt(x.currentTime); x.onplay = () => setOn(true); x.onpause = () => setOn(false); x.onended = () => { setOn(false); setAt(0); x.currentTime = 0 }
			a.current = x
		}
		if (!a.current.paused) return a.current.pause()
		if (playing !== a.current) playing?.pause()
		playing = a.current; a.current.playbackRate = speed; await a.current.play()
	})
	const faster = () => { const s = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1; setSpeed(s); if (a.current) a.current.playbackRate = s }
	const [got, setGot] = useState<string>(), said = (m.meta?.words ?? got) as string | undefined, [open, setOpen] = useState(false), [busy, setBusy] = useState(false), can = conn.member && m.id > 0 && !!conn.state?.speech.live
	const read = () => { if (said !== undefined) return setOpen(!open); setBusy(true); void attempt(async () => { const { words } = await conn.api<{ words: string }>('POST', `/messages/${m.id}/words`); setGot(words); conn.touch(m.id, (x) => ({ ...x, meta: { ...x.meta, words } })); setOpen(true) }).then(() => setBusy(false)) }
	return <><div class="rtv-voice"><button class="go" aria-label={on ? t('Pause') : t('Play the voice message')} onClick={play}>{on ? <i class="pause" /> : <Icon name="play" />}</button>
		<input type="range" min={0} max={len} step={0.1} value={Math.min(at, len)} aria-label={t('Position')} style={{ '--p': `${Math.min(100, at / len * 100)}%` } as any} onInput={(e) => { const v = +e.currentTarget.value; setAt(v); if (a.current) a.current.currentTime = v }} />
		<time>{clock(on || at ? at : len)}</time>{m.id < 0 ? <Travel m={m} conn={conn} /> : <button class="sp" aria-label={t('Speed')} onClick={faster}>{speed}×</button>}</div>
		{(can || said !== undefined) && <button class="rd" aria-expanded={open} disabled={busy} onClick={read}><Icon name="doc" />{busy ? t('Listening for you …') : open ? t('Hide the text') : t('Read it instead')}</button>}
		{open && said !== undefined && <div class="said" dir="auto">{said || t('No words could be understood.')}{said && <small>{t('Written down by a machine')}</small>}</div>}</>
}
