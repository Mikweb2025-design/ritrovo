/** The few things Nextcloud provides globally. */
declare const OC: { generateUrl(p: string): string, requestToken: string, getRootPath?(): string }
declare const window: Window & { t?: (app: string, s: string, v?: object) => string, n?: (app: string, s: string, p: string, n: number, v?: object) => string }

const fill = (s: string, v?: Record<string, unknown>) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s)
// Values are filled in here as plain text: Preact escapes them when rendering.
export const t = (s: string, v?: Record<string, unknown>) => fill(window.t ? window.t('roundtable', s, undefined) : s, v)
export const n = (one: string, many: string, count: number, v?: Record<string, unknown>) =>
	fill(window.n ? window.n('roundtable', one, many, count) : (count === 1 ? one : many).replace('%n', String(count)), v)

export const url = (p: string) => OC.generateUrl('/apps/roundtable' + p)
export const root = () => (OC.getRootPath ? OC.getRootPath() : '')
export const asset = (p: string) => {
	const s = document.querySelector<HTMLScriptElement>('script[src*="/roundtable/js/roundtable-main"]')
	return s ? new URL('../' + p, s.src).toString() : url('/../' + p)
}
export const token = () => OC.requestToken

export function boot(): { token: string, uid: string | null, name: string, chat?: boolean, max?: number, chats?: { chats: import('./types').Talk[], unread: number } | null } {
	const el = document.getElementById('initial-state-roundtable-boot') as HTMLInputElement | null
	try {
		return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(el!.value), (c) => c.charCodeAt(0))))
	} catch {
		return { token: '', uid: null, name: '' }
	}
}

export const locale = () => document.documentElement.dataset.locale?.replace('_', '-') || document.documentElement.lang || 'en'
// Making a formatter is slow, using it is not; a long conversation needs them a thousand times.
let clockOf: Intl.DateTimeFormat | null = null, dayOf: Intl.DateTimeFormat | null = null
export const time = (s: number) => (clockOf ??= new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit' })).format(s * 1000)
export const day = (s: number) => (dayOf ??= new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long' })).format(s * 1000)
export const when = (s: number) => {
	const d = new Date(s * 1000), today = new Date(), tomorrow = new Date(Date.now() + 864e5)
	if (d.toDateString() === today.toDateString()) return t('Today, {time}', { time: time(s) })
	if (d.toDateString() === tomorrow.toDateString()) return t('Tomorrow, {time}', { time: time(s) })
	return `${day(s)}, ${time(s)}`
}
export const clock = (sec: number) => {
	const a = Math.abs(Math.floor(sec)), h = Math.floor(a / 3600)
	return `${sec < 0 ? '+' : ''}${h ? h + ':' : ''}${String(Math.floor(a / 60) % 60).padStart(h ? 2 : 1, '0')}:${String(a % 60).padStart(2, '0')}`
}
