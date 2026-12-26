import { asset, root, token, url } from './nc'
import { call, opened, wire } from './room'

/** The chat as an app of its own: installing it, and being told about messages while it is closed. */
let ask: any = null
export const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
/**
 * The installed app begins with the chat, whatever page it was put on the home screen from: older iPhones keep that page and not the one the app names.
 * Closed by the phone a moment ago, it goes on in the conversation that was open; one step back is the list.
 */
export function launch(uid: string): string | null {
	if (!standalone() || !uid) return null
	try {
		if (sessionStorage.getItem('roundtable.begun')) return null
		sessionStorage.setItem('roundtable.begun', '1')
		const at = location.pathname.replace(/\/$/, ''), home = new URL(url('/'), location.href).pathname.replace(/\/$/, ''), chat = home + '/chat'
		if (location.hash || location.search || (at.replace('/index.php', '') !== home.replace('/index.php', '') && at.replace('/index.php', '') !== chat.replace('/index.php', ''))) return null
		history.replaceState(null, '', url('/chat'))
		const last = JSON.parse(localStorage.getItem('roundtable.last') ?? 'null')
		if (last?.uid === uid && /^\w+$/.test(last.token) && Date.now() - last.at < 30 * 60000) { history.pushState({ depth: 1 }, '', url(`/chat/${last.token}`)); return last.token }
		return ''
	} catch { return null /* a private window */ }
}
/** Which conversation is open, for the next start. */
export const lastOpen = (uid: string, token: string) => { if (standalone()) try { token ? localStorage.setItem('roundtable.last', JSON.stringify({ uid, token, at: Date.now() })) : localStorage.removeItem('roundtable.last') } catch { /* a private window */ } }
/** iPads call themselves Macs, but no Mac has a touch screen. */
export const phone = (): 'ios' | 'android' | '' => (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1) ? 'ios' : /Android/.test(navigator.userAgent) ? 'android' : '')
export const installable = () => !!ask && !standalone()
export const canPush = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && isSecureContext
export type PushState = 'on' | 'off' | 'no'

let worker: Promise<ServiceWorkerRegistration> | null = null
export function ready() {
	if (!('serviceWorker' in navigator)) return
	addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ask = e; dispatchEvent(new Event('rtv-installable')) })
	addEventListener('appinstalled', () => { ask = null; dispatchEvent(new Event('rtv-installable')) })
	// Nextcloud offers every page as an app; here it should be the chat with its own name and picture.
	document.querySelectorAll('link[rel="manifest"]').forEach((l) => l.remove())
	const l = document.createElement('link')
	l.rel = 'manifest'; l.href = url('/chat/app.webmanifest'); l.crossOrigin = 'use-credentials'
	document.head.append(l)
	// iPhones look for these instead, at the moment somebody adds the page to the home screen.
	document.querySelectorAll('link[rel^="apple-touch-icon"]').forEach((x) => x.remove())
	const i = document.createElement('link'); i.rel = 'apple-touch-icon'; i.href = asset('img/pwa-touch-180.png'); document.head.append(i)
	for (const [name, content] of [['apple-mobile-web-app-title', 'Round Table'], ['apple-mobile-web-app-capable', 'yes'], ['mobile-web-app-capable', 'yes'], ['theme-color', '#14163a']]) {
		let m = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
		if (!m) { m = document.createElement('meta'); m.name = name; document.head.append(m) }
		m.content = content
	}
	worker = navigator.serviceWorker.register(url('/chat/worker.js'), { scope: url('/') })
	worker.catch(() => { /* a browser that does not want one */ })
	navigator.serviceWorker.addEventListener('message', (e) => { if (e.data?.reads) e.ports[0]?.postMessage(document.hasFocus() && !!opened.get(e.data.reads)?.seen); if (e.data?.open) dispatchEvent(new CustomEvent('rtv-goto', { detail: e.data.open })) })
}
export async function install() { if (!ask) return false; const e = ask; ask = null; e.prompt(); return (await e.userChoice).outcome === 'accepted' }

export async function pushState(): Promise<PushState> {
	if (!canPush() || !worker) return 'no'
	if (Notification.permission === 'denied') return 'no'
	try {
		const sub = Notification.permission === 'granted' ? await (await worker).pushManager.getSubscription() : null
		if (!sub) return 'off'
		// Somebody else used this browser before: their messages end here.
		if (mine() !== who()) { await sub.unsubscribe(); return 'off' }
		if (!again) { again = true; tell(sub).catch(() => { /* next time */ }) }
		return 'on'
	} catch { return 'no' }
}
let again = false
const who = () => document.head.dataset.user ?? ''
const mine = () => { try { return localStorage.getItem('roundtable.push') } catch { return who() } }
const tell = async (s: PushSubscription) => { const j = s.toJSON() as any; await call('POST', '/push', { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }); try { localStorage.setItem('roundtable.push', who()) } catch { /* private window */ } }
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
export async function setPush(on: boolean): Promise<PushState> {
	try {
		if (on && await Notification.requestPermission() !== 'granted') return pushState()
		const reg = await worker!, old = await reg.pushManager.getSubscription()
		if (!on) { if (old) { await call('DELETE', '/push', { endpoint: old.endpoint }); await old.unsubscribe() } return 'off' }
		const { key } = await call('GET', '/push')
		await old?.unsubscribe()
		for (let i = 0; !reg.active && i < 50; i++) await new Promise((ok) => setTimeout(ok, 100))
		await tell(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) })); again = true
		return 'on'
	} catch { return pushState() }
}
export const badge = (n: number) => { const x = navigator as any; try { (n ? x.setAppBadge?.(n) : x.clearAppBadge?.())?.catch?.(() => {}) } catch { /* not everywhere */ } }

/** New messages come by themselves; nobody has to ask for them. */
export const pushed = () => wire.on
/** Where the Nextcloud has its push helper, a new message arrives at once instead of with the next question. */
export function listen(heard: (room: string, inside: boolean, from: string) => void) {
	let push: any
	try { push = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob((document.getElementById('initial-state-core-capabilities') as HTMLInputElement).value), (c) => c.charCodeAt(0)))).notify_push?.endpoints } catch { return }
	if (!push?.websocket) return
	let wait = 2000
	const go = async () => {
		let pre = ''
		try { pre = await (await fetch(push.pre_auth ?? `${root()}/index.php/apps/notify_push/pre_auth`, { method: 'POST', headers: { requesttoken: token() } })).text() } catch { return again() }
		const w = new WebSocket(push.websocket)
		w.onopen = () => { w.send(''); w.send(pre) }
		w.onmessage = (e) => {
			const x = String(e.data)
			if (x === 'authenticated') { wait = 2000; wire.on = true; dispatchEvent(new Event('rtv-chats')); return }
			if (x.startsWith('roundtable')) { try { const d = JSON.parse(x.slice(10)); heard(d.room, !!d.in, d.from ?? '') } catch { /* not for us */ } }
		}
		w.onclose = () => { wire.on = false; again() }
	}
	const again = () => { setTimeout(go, wait); wait = Math.min(120000, wait * 2) }
	go()
}
