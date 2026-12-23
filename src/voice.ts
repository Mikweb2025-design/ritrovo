import { useEffect, useRef, useState } from 'preact/hooks'
import { mine, translated } from './lang'
import { hush, type Call } from './media/call'

const synth = () => window.speechSynthesis as SpeechSynthesis | undefined
export const canSpeak = () => !!synth()
const voices = (to: string) => (synth()?.getVoices() ?? []).filter((v) => v.lang.toLowerCase().replace('_', '-').split('-')[0] === to)

/**
 * The interpreter: what others say in another language is read aloud in mine, while their own voice goes on quietly below.
 * The voice belongs to this computer, nothing is sent anywhere for it.
 */
export function useInterpreter(call: Call) {
	const [on, set] = useState(false), done = useRef(new Set<string>()), undo = useRef<(() => void) | null>(null), left = useRef(0), who = useRef('')
	const [speaks, tell] = useState('')
	const free = () => { undo.current?.(); undo.current = null; who.current = ''; tell('') }
	const quiet = () => { left.current = 0; synth()?.cancel(); free() }
	useEffect(() => () => quiet(), [])
	useEffect(() => {
		if (!on || !mine.read) return
		const now = call.conn.now()
		for (const c of call.captions) {
			const key = c.sid + ':' + c.n
			if (!c.end || c.sid === call.conn.sid || done.current.has(key)) continue
			if (c.lang === mine.read || now - c.at > 20) { done.current.add(key); continue }
			const text = translated(c, mine.read)
			if (!text) continue
			done.current.add(key)
			// Rather skip a sentence than fall further and further behind.
			if (left.current > 3) continue
			const u = new SpeechSynthesisUtterance(text), v = voices(mine.read)
			u.lang = mine.read; u.rate = left.current ? 1.25 : 1.08
			// Everybody keeps a voice of their own.
			if (v.length) u.voice = v[[...c.sid].reduce((a, x) => a + x.charCodeAt(0), 0) % Math.min(v.length, 4)]
			let ended = false
			const over = () => { if (ended) return; ended = true; left.current = Math.max(0, left.current - 1); if (!left.current) free() }
			u.onstart = () => { undo.current ??= hush(0.18); who.current = c.sid; tell(c.sid) }
			u.onend = u.onerror = over
			setTimeout(over, 4000 + text.length * 120) // some browsers forget to say that they are done
			left.current++; synth()!.speak(u)
		}
	})
	return { on, speaks, possible: () => voices(mine.read).length > 0,
		start: () => { for (const c of call.captions) done.current.add(c.sid + ':' + c.n); synth()?.speak(new SpeechSynthesisUtterance('')); set(true) },
		stop: () => { quiet(); set(false) } }
}
