import { useEffect, useRef, useState } from 'preact/hooks'
import { atHand, chosenVoice, mine, prepared } from './lang'
import { clause, joined, pickVoice, resume, voicesFor, wordsOf } from './logic'
import { audio, hush, type Call, type Caption } from './media/call'

const synth = () => window.speechSynthesis as SpeechSynthesis | undefined
export const canSpeak = () => !!synth() && 'SpeechSynthesisUtterance' in window
const region = () => navigator.language || ''
export const voices = (to: string) => voicesFor(synth()?.getVoices() ?? [], to, region())
export const bestVoice = (to: string, who = 0) => pickVoice(synth()?.getVoices() ?? [], to, who, chosenVoice(to), region())
/** Everybody keeps a voice of their own. */
const whose = (sid: string) => [...sid].reduce((a, x) => (a * 31 + x.charCodeAt(0)) % 9973, 0)
/** The choice that stands for the voice of the server. */
export const NATURAL = 'natural'
/** Browsers forget sentences nobody holds on to, and then never say that they are done. */
const held = new Set<SpeechSynthesisUtterance>()
const nameOf = (l: string) => { try { return new Intl.DisplayNames([l], { type: 'language' }).of(l) ?? l } catch { return l } }

type Part = { text: string, to: string, sid: string, own: boolean }
export type Voice = ReturnType<typeof useInterpreter>
/**
 * The interpreter: what is said in another language is read aloud, clause by clause while it is still being spoken.
 * Where the administrator connected a natural voice, that one reads; otherwise, or when it is too slow, the best voice of this device.
 * `into` says in which language something is to be read, or nothing when it is not.
 */
export function useInterpreter(call: Call, into: (c: Caption) => string, quick: boolean, ask?: (l: { key: string, id: number, body: string, lang: string }, to: string) => Promise<{ body: string }>) {
	const [on, set] = useState(false), [speaks, tell] = useState(''), [mute, setMute] = useState(false)
	const seen = useRef(new Map<string, { body: string, gone: string[], end: boolean }>()), undo = useRef<(() => void) | null>(null)
	const line = useRef<Promise<unknown>>(Promise.resolve()), waiting = useRef(0), era = useRef(0)
	const free = () => { undo.current?.(); undo.current = null; call.hold = false; tell('') }
	const quiet = () => { era.current++; waiting.current = 0; line.current = Promise.resolve(); if (held.size) synth()?.cancel(); held.clear(); const p = playing.current; playing.current = null; try { p?.stop() } catch { /* it is over already */ } free() }
	useEffect(() => () => quiet(), [])

	const natural = (to: string) => { const has = call.conn.state?.speech.say ?? [], c = chosenVoice(to); return (has.includes(to) || has.includes('*')) && (!c || c === NATURAL) }
	const tired = useRef({ n: 0, until: 0 }), playing = useRef<AudioBufferSourceNode | null>(null)
	/** The sound of these words from the server, or nothing if it takes longer than anybody wants to wait. */
	const sound = async (p: Part): Promise<AudioBuffer | null> => {
		if (!p.text || !natural(p.to) || Date.now() < tired.current.until) return null
		const stop = new AbortController(), late = setTimeout(() => stop.abort(), 4500)
		try {
			const b = await audio().decodeAudioData(await call.conn.sound(p.text, p.to, whose(p.sid), stop.signal))
			if (b.duration < 0.15) throw new Error('nothing to hear')
			tired.current.n = 0
			return b
		} catch { if (++tired.current.n > 2) tired.current = { n: 0, until: Date.now() + 45000 }; return null } finally { clearTimeout(late) }
	}
	const play = (p: Part, b: AudioBuffer, mine: number) => new Promise<boolean>((ok) => {
		const c = audio()
		if (c.state !== 'running') { c.resume().catch(() => {}); return ok(false) }
		const n = c.createBufferSource(), g = c.createGain(), t = c.currentTime
		n.buffer = b; n.playbackRate.value = waiting.current > 2 ? 1.12 : waiting.current > 1 ? 1.06 : 1
		g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.02)
		n.connect(g).connect(c.destination); playing.current = n
		setMute(false); undo.current ??= hush(0.18); call.hold = p.own; tell(p.sid)
		let done = false
		const over = () => { if (done) return; done = true; clearTimeout(limit); if (playing.current === n) playing.current = null; if (p.own && mine === era.current) call.hold = false; ok(true) }
		const limit = window.setTimeout(over, b.duration * 1000 + 1500)
		n.onended = over; n.start()
	})
	const say = async (p: Part, mine: number, coming = sound(p)) => {
		if (mine !== era.current || !p.text) return
		const b = await coming
		if (mine !== era.current || (b && await play(p, b, mine))) return
		return speak(p, mine)
	}

	const speak = (p: Part, mine: number) => new Promise<void>((ok) => {
		if (mine !== era.current || !p.text || !canSpeak()) return ok()
		const v = bestVoice(p.to, whose(p.sid)), s = synth()!
		let begun = false, ended = false, u: SpeechSynthesisUtterance, slow = 0
		const over = () => { if (ended) return; ended = true; if (p.own) call.hold = false; held.delete(u); clearTimeout(slow); clearTimeout(limit); ok() }
		const go = (once: boolean) => {
			const x = u = new SpeechSynthesisUtterance(p.text)
			x.lang = v?.lang ?? p.to; x.rate = waiting.current > 2 ? 1.2 : waiting.current > 1 ? 1.1 : 1 // hurried voices sound like machines
			if (v) x.voice = v
			x.onstart = () => { begun = true; if (ended || mine !== era.current) return; setMute(false); undo.current ??= hush(0.18); call.hold = p.own; tell(p.sid) }
			x.onend = x.onerror = () => { if (x === u) over() }
			held.add(x); if (s.paused) s.resume(); s.speak(x)
			// A telephone loses its voice when the microphone or a lock screen came in between: clear it and say it once more.
			slow = window.setTimeout(() => {
				if (begun || ended || mine !== era.current) return
				if (!once) { s.resume(); setMute(true); return }
				held.delete(x); u = null!; s.cancel(); go(false)
			}, once ? 2000 : 3000)
		}
		const limit = window.setTimeout(over, 7000 + p.text.length * 130) // some never say that they are done
		go(true)
	})

	useEffect(() => {
		if (!on) return
		const now = call.conn.now(), all = seen.current
		for (const c of call.captions) {
			const key = c.sid + ':' + c.n, was = all.get(key)
			if (was?.end || (was && !c.end && was.body === c.body)) continue
			const to = into(c)
			if (!c.lang || !to || c.lang === to || now - c.at > 20) { all.set(key, { body: c.body, gone: was?.gone ?? [], end: c.end }); continue }
			// Another one is read out while they still speak. One's own words wait for a pause: the microphone is off while this device talks.
			const own = c.sid === call.conn.sid, words = wordsOf(c.body), from = resume(words, was?.gone ?? []), whole = own || !(quick || atHand(c.lang, to)), out = whole && !c.end ? from : clause(c.body, was?.body ?? '', from, c.end)
			all.set(key, { body: c.body, gone: out > from ? words.slice(0, out) : was?.gone ?? [], end: c.end })
			const text = joined(words.slice(from, out))
			if (!/[\p{L}\p{N}]/u.test(text)) continue
			// Rather skip something than fall further and further behind.
			if (waiting.current > 5) continue
			waiting.current++
			const mine = era.current, id = from === 0 && c.end ? c.id : 0
			const server = () => ask!({ key, id, body: text, lang: c.lang }, to).then((x) => x.body)
			const said = Promise.race([prepared(c.lang, to, text).catch(() => (ask ? server().catch(() => new Promise((ok) => setTimeout(ok, 700)).then(server)) : '')).catch(() => ''), new Promise<string>((ok) => setTimeout(ok, 9000, ''))])
			// Translated at the same time, spoken one after the other.
			const part = (x: string): Part => ({ text: x, to, sid: c.sid, own }), heard = said.then((x) => sound(part(x)))
			line.current = line.current.then(() => said).then(async (x) => {
				for (let i = 0; own && i < 100 && mine === era.current && call.talking(); i++) await new Promise((ok) => setTimeout(ok, 100))
				return say(part(x), mine, heard)
			})
				.then(() => { if (mine !== era.current) return; waiting.current = Math.max(0, waiting.current - 1); if (!waiting.current) free() })
		}
		if (all.size > 200) for (const k of [...all.keys()].slice(0, 100)) all.delete(k)
	})
	return { on, speaks, mute, waiting: () => waiting.current, possible: (to = mine.read) => natural(to) || voices(to).length > 0,
		/** One sentence, to hear what a voice is like. */
		sample: (text: string, to = mine.read) => { quiet(); void say({ text, to, sid: '', own: true }, era.current).then(() => { if (!waiting.current) free() }) },
		/** Has to run inside a click: a telephone only lets a voice speak later that has spoken in one before. It says the name of the language, so one hears at once that it works. */
		start: (to = mine.read) => {
			quiet()
			for (const c of call.captions) seen.current.set(c.sid + ':' + c.n, { body: c.body, gone: [], end: true })
			if (audio().state !== 'running') audio().resume().catch(() => {})
			void sound({ text: nameOf(to), to, sid: '', own: true }) // wakes the voice of the server up, which may take a few seconds the first time
			void speak({ text: nameOf(to), to, sid: '', own: true }, era.current).then(() => { if (!waiting.current) free() })
			set(true)
		},
		stop: () => { quiet(); set(false); setMute(false) } }
}
