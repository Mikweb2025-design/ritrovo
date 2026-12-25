import { home } from './lang'

export interface Pair { me: string, you: string, turn: 'me' | 'you' }
export const KEY = 'roundtable.bridge'
export const loadPair = (): Pair => {
	let p: Partial<Pair> = {}
	try { p = JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { /* begin anew */ }
	const me = p.me || home()
	return { me, you: p.you && p.you !== me ? p.you : me === 'en' ? 'de' : 'en', turn: 'me' }
}
