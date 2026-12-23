import { useEffect, useRef, useState } from 'preact/hooks'
import type { Line } from './types'

/** Languages that both speech recognition and the translator of the browser know well. */
const CODES = ['de', 'en', 'it', 'fr', 'es', 'pt', 'nl', 'pl', 'cs', 'sk', 'hu', 'ro', 'bg', 'hr', 'sl', 'da', 'sv', 'no', 'fi', 'tr', 'el', 'uk', 'ru', 'ar', 'he', 'hi', 'vi', 'id', 'th', 'ja', 'ko', 'zh']
export const languages = () => CODES.map((c) => { let n = c; try { n = new Intl.DisplayNames([c], { type: 'language' }).of(c) ?? c } catch { /* the code will do */ } return { code: c, name: n[0].toLocaleUpperCase() + n.slice(1) } })
const read = (k: string) => { try { return localStorage.getItem('ritrovo.' + k) } catch { return null } }
const write = (k: string, v: string) => { try { localStorage.setItem('ritrovo.' + k, v) } catch { /* private window */ } }

const browser = () => { const l = (navigator.language || 'en').slice(0, 2).toLowerCase(); return CODES.includes(l) ? l : 'en' }
export const mine = { get speak() { return read('speak') || browser() }, set speak(v: string) { write('speak', v) }, get read() { return read('read') || '' }, set read(v: string) { write('read', v) } }

/** Translation happens inside the browser. Not a word leaves the computer for it. */
const engine = () => (window as any).Translator
export const canTranslate = () => !!engine()
const engines = new Map<string, Promise<any>>()
/** Right after a click the browser may fetch a language it does not have yet. */
export function prepare(from: string, to: string): Promise<any> {
	const k = from + '>' + to
	if (!engines.has(k)) { const p = engine().create({ sourceLanguage: from, targetLanguage: to }); engines.set(k, p); p.catch(() => engines.delete(k)) }
	return engines.get(k)!
}

const done = new Map<string, string>()
/** The same lines, each with its translation as soon as there is one. */
export function useReading(lines: Line[], to: string): (l: Line) => string {
	const [, set] = useState(0), alive = useRef(true)
	useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
	useEffect(() => {
		if (!to || !canTranslate()) return
		for (const l of lines) {
			const k = `${l.id}>${to}>${l.body}`
			if (!l.lang || l.lang === to || done.has(k)) continue
			done.set(k, '')
			prepare(l.lang, to).then((x) => x.translate(l.body)).then((s: string) => { done.set(k, s); if (alive.current) set((n) => n + 1) }).catch(() => { done.delete(k) })
		}
	}, [lines, to])
	return (l) => (to && done.get(`${l.id}>${to}>${l.body}`)) || ''
}
