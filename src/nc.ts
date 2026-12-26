/** The few things Nextcloud provides globally. The app itself starts before Nextcloud's own scripts have run, so it takes nothing for granted. */
declare const window: Window & { OC?: { generateUrl(p: string): string, requestToken: string, getRootPath?(): string } }
/** Only in the small scripts for every page: their few texts are inside, so that nobody loads all the others there. */
declare const __WORDS__: Record<string, Words> | undefined
export type Words = Record<string, string | string[]>

const lang = () => (typeof document === 'undefined' ? 'en' : document.documentElement.lang.slice(0, 2))
let words: Words | null = null, asked = false
const known = () => { if (!words && !asked && typeof __WORDS__ !== 'undefined') { asked = true; words = __WORDS__[lang()] ?? null } return words }
export const speak = (w: Words) => { words = w }
export { lang }

const fill = (s: string, v?: Record<string, unknown>) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s)
// Values are filled in here as plain text: Preact escapes them when rendering.
export const t = (s: string, v?: Record<string, unknown>) => { const w = known()?.[s]; return fill(typeof w === 'string' ? w : s, v) }
export const n = (one: string, many: string, count: number, v?: Record<string, unknown>) => {
	const w = known()?.[`_${one}_::_${many}_`], i = count === 1 ? 0 : 1
	return fill((Array.isArray(w) ? w[i] ?? w[0] : [one, many][i]).replace('%n', String(count)), v)
}

const base = () => boot() as { api?: string, web?: string }
let at: { api?: string, web?: string } | null = null
const place = () => (at ??= base())
export const url = (p: string) => (place().api !== undefined ? place().api + p : window.OC!.generateUrl('/apps/roundtable' + p))
export const root = () => place().web ?? window.OC?.getRootPath?.() ?? ''
export const asset = (p: string) => {
	const s = document.querySelector<HTMLScriptElement>('script[src*="/roundtable/js/roundtable-"]')
	return s ? new URL('../' + p, s.src).toString() : url('/../' + p)
}
const given = () => window.OC?.requestToken ?? document.head.dataset.requesttoken ?? ''
let newer: { for: string, is: string } | null = null
export const token = () => (newer?.for === given() ? newer!.is : given())
let asking: Promise<boolean> | null = null
/** After a long sleep Nextcloud signs in again by itself and wants another token. False when nobody is signed in any more. */
export const renew = () => (asking ??= (async () => {
	const old = given(), { token: is } = await (await fetch(window.OC?.generateUrl?.('/csrftoken') ?? root() + '/index.php/csrftoken')).json()
	if (!is) return false
	if (boot().uid && !(await fetch(url('/api/chats'), { headers: { requesttoken: is, Accept: 'application/json' } })).ok) return false
	newer = { for: old, is }
	return true
})().catch(() => false).finally(() => { asking = null }))

type Boot = { token: string, uid: string | null, name: string, herald?: boolean, chat?: boolean, max?: number, chats?: { chats: import('./types').Talk[], unread: number, asks?: number } | null, state?: import('./types').State, home?: { from: number, data: import('./types').Home } }
/** What came with the page. Every address asks for it, so it is read only once. */
let booted: Boot | null = null
export function boot(): Boot {
	const el = document.getElementById('initial-state-roundtable-boot') as HTMLInputElement | null
	try {
		return booted ??= JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(el!.value), (c) => c.charCodeAt(0))))
	} catch {
		return { token: '', uid: null, name: '' }
	}
}

export const locale = () => document.documentElement.dataset.locale?.replace('_', '-') || document.documentElement.lang || 'en'
// Making a formatter is slow, using it is not; a long conversation needs them a thousand times.
let clockOf: Intl.DateTimeFormat | null = null, dayOf: Intl.DateTimeFormat | null = null
export const time = (s: number) => (clockOf ??= new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' })).format(s * 1000)
export const day = (s: number) => (dayOf ??= new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long' })).format(s * 1000)
/** When something is due, as people say it. */
export const dueDay = (d: string) => (/^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(Date.parse(d + 'T12:00')) ? t('by {day}', { day: day(Date.parse(d + 'T12:00') / 1000) }) : d)
export const when = (s: number) => {
	const d = new Date(s * 1000), today = new Date(), tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1) // not 24 hours: a day may have 23 or 25
	if (d.toDateString() === today.toDateString()) return t('Today, {time}', { time: time(s) })
	if (d.toDateString() === tomorrow.toDateString()) return t('Tomorrow, {time}', { time: time(s) })
	return `${day(s)}, ${time(s)}`
}
export const clock = (sec: number) => {
	const a = Math.abs(Math.floor(sec)), h = Math.floor(a / 3600)
	return `${sec < 0 ? '+' : ''}${h ? h + ':' : ''}${String(Math.floor(a / 60) % 60).padStart(h ? 2 : 1, '0')}:${String(a % 60).padStart(2, '0')}`
}
