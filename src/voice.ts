import { useEffect, useRef, useState } from 'preact/hooks'
import { atHand, mine, prepared } from './lang'
import { clause, joined, resume, wordsOf } from './logic'
import { hush, type Call, type Caption } from './media/call'

const synth = () => window.speechSynthesis as SpeechSynthesis | undefined
export const canSpeak = () => !!synth() && 'SpeechSynthesisUtterance' in window
const voices = (to: string) => (synth()?.getVoices() ?? []).filter((v) => v.lang.toLowerCase().replace('_', '-').split('-')[0] === to)
/** Browsers forget sentences nobody holds on to, and then never say that they are done. */
const held = new Set<SpeechSynthesisUtterance>()
const nameOf = (l: string) => { try { return new Intl.DisplayNames([l], { type: 'language' }).of(l) ?? l } catch { return l } }

type Part = { text: string, to: string, sid: string, own: boolean }
export type Voice = ReturnType<typeof useInterpreter>
/**
 * The interpreter: what is said in another language is read aloud, clause by clause while it is still being spoken.
 * The voice belongs to this device, nothing is sent anywhere for it.
 * `into` says in which language something is to be read, or nothing when it is not.
 */
export function useInterpreter(call: Call, into: (c: Caption) => string, quick: boolean, ask?: (l: { key: string, id: number, body: string, lang: string }, to: string) => Promise<{ body: string }>) {
	const [on, set] = useState(false), [speaks, tell] = useState(''), [mute, setMute] = useState(false)
	const seen = useRef(new Map<string, { body: string, gone: string[], end: boolean }>()), undo = useRef<(() => void) | null>(null)
	const line = useRef<Promise<unknown>>(Promise.resolve()), waiting = useRef(0), era = useRef(0)
	const free = () => { undo.current?.(); undo.current = null; call.hold = false; tell('') }
	const quiet = () => { era.current++; waiting.current = 0; line.current = Promise.resolve(); if (held.size) synth()?.cancel(); held.clear(); free() }
	useEffect(() => () => quiet(), [])

	const say = (p: Part, mine: number) => new Promise<void>((ok) => {
		if (mine !== era.current || !p.text) return ok()
		const u = new SpeechSynthesisUtterance(p.text), v = voices(p.to), s = synth()!
		u.lang = v[0]?.lang ?? p.to; u.rate = waiting.current > 2 ? 1.35 : waiting.current > 1 ? 1.2 : 1.06
		// Everybody keeps a voice of their own.
		if (v.length) u.voice = v[[...p.sid].reduce((a, x) => a + x.charCodeAt(0), 0) % Math.min(v.length, 4)]
		let begun = false, ended = false
		const over = () => { if (ended) return; ended = true; if (p.own) call.hold = false; held.delete(u); clearTimeout(slow); clearTimeout(limit); ok() }
		u.onstart = () => { begun = true; if (ended || mine !== era.current) return; setMute(false); undo.current ??= hush(0.18); call.hold = p.own; tell(p.sid) }
		u.onend = over; u.onerror = over
		// A telephone that was locked for a moment pauses its voice and does not go on by itself.
		const slow = window.setTimeout(() => { if (!begun && !ended) { s.resume(); if (mine === era.current) setMute(true) } }, 3000)
		const limit = window.setTimeout(over, 5000 + p.text.length * 130) // some never say that they are done
		held.add(u); if (s.paused) s.resume(); s.speak(u)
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
			line.current = line.current.then(() => said).then(async (x) => {
				for (let i = 0; own && i < 100 && mine === era.current && call.talking(); i++) await new Promise((ok) => setTimeout(ok, 100))
				return say({ text: x, to, sid: c.sid, own }, mine)
			})
				.then(() => { if (mine !== era.current) return; waiting.current = Math.max(0, waiting.current - 1); if (!waiting.current) free() })
		}
		if (all.size > 200) for (const k of [...all.keys()].slice(0, 100)) all.delete(k)
	})
	return { on, speaks, mute, waiting: () => waiting.current, possible: (to = mine.read) => voices(to).length > 0,
		/** Has to run inside a click: a telephone only lets a voice speak later that has spoken in one before. It says the name of the language, so one hears at once that it works. */
		start: (to = mine.read) => {
			quiet()
			for (const c of call.captions) seen.current.set(c.sid + ':' + c.n, { body: c.body, gone: [], end: true })
			void say({ text: nameOf(to), to, sid: '', own: true }, era.current).then(() => { if (!waiting.current) free() })
			set(true)
		},
		stop: () => { quiet(); set(false); setMute(false) } }
}
