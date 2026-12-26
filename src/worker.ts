/// <reference lib="webworker" />
export {}
const me = self as unknown as ServiceWorkerGlobalScope
me.addEventListener('install', () => { me.skipWaiting() })
me.addEventListener('activate', (e) => e.waitUntil(me.clients.claim()))

const gone = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Round Table</title><style>body{margin:0;height:100vh;display:grid;place-content:center;justify-items:center;gap:20px;background:#12142b;color:#fff;font:600 20px system-ui}button{font:inherit;font-size:16px;padding:12px 26px;border:0;border-radius:24px;background:#ffc65c;color:#2a1c00}</style><svg viewBox="0 0 20 20" width="90" fill="#ffc65c"><path d="M13.3 3.700a8 8 0 1 1-6.600 0" fill="none" stroke="#ffc65c" stroke-width="1.900" stroke-linecap="round"/><circle cx="10" cy="1.600" r="1.300"/><path d="M9.300 2.500h1.400v2.700H9.300ZM6.700 5.100h6.600a.8.8 0 0 1 0 1.600H6.700a.8.8 0 0 1 0-1.600ZM8.800 6.900h2.400v7.600L10 16.700l-1.200-2.200Z"/></svg>Offline<button onclick="location.reload()">↻</button>`
/** Something was shared from another app of the phone: it waits here until the chat has asked for whom it is. */
async function shared(req: Request): Promise<Response> {
	const home = new URL(req.url).pathname.replace(/\/shared$/, '')
	try {
		const f = await req.formData(), box = await caches.open('roundtable-shared')
		for (const k of await box.keys()) await box.delete(k)
		const text = ['title', 'text', 'url'].map((k) => String(f.get(k) ?? '').trim()).filter((x, i, a) => x && a.indexOf(x) === i).join('\n')
		if (text) await box.put('/shared/text', new Response(text))
		let i = 0
		for (const x of f.getAll('files')) if (x instanceof File && x.size) await box.put(`/shared/${100 + i++}`, new Response(x, { headers: { 'Content-Type': x.type || 'application/octet-stream', 'X-Name': encodeURIComponent(x.name) } }))
	} catch { /* the chat opens all the same */ }
	return Response.redirect(home + '#shared', 303)
}
// Nothing else is kept: messages belong on the server. Only a page that can not be reached gets a kinder answer.
me.addEventListener('fetch', (e) => { if (e.request.method === 'POST') { if (/\/chat\/shared$/.test(new URL(e.request.url).pathname)) e.respondWith(shared(e.request)) } else if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => new Response(gone, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }))) })

me.addEventListener('push', (e) => {
	let d: any = {}
	try { d = e.data?.json() ?? {} } catch { /* an empty call */ }
	e.waitUntil((async () => {
		const room = String(d.url ?? '').match(/\/(?:r|chat)\/(\w+)/)?.[1]
		const all = await me.clients.matchAll({ type: 'window', includeUncontrolled: true })
		// The address a page was opened with says little: people go from one conversation to the next in it. So it is asked.
		const reads = (c: Client) => new Promise<boolean>((ok) => { const { port1, port2 } = new MessageChannel(); port1.onmessage = (e) => ok(!!e.data); setTimeout(() => ok(false), 600); c.postMessage({ reads: room }, [port2]) })
		if (room && (await Promise.all(all.filter((c) => c.focused).map(reads))).includes(true)) return // it is being read right now
		const n = me.navigator as any
		if (typeof d.unread === 'number') await n.setAppBadge?.(d.unread)?.catch?.(() => {})
		await me.registration.showNotification(d.title || 'Round Table', { body: d.body ?? '', tag: d.tag, renotify: !!d.tag, icon: d.icon, requireInteraction: !!d.call, data: { url: d.url } } as NotificationOptions)
	})())
})
me.addEventListener('notificationclick', (e) => {
	e.notification.close()
	const to = e.notification.data?.url
	if (!to || new URL(to, me.location.href).origin !== me.location.origin) return
	e.waitUntil((async () => {
		const c = (await me.clients.matchAll({ type: 'window' }))[0]
		if (c) { await c.focus().catch(() => {}); c.postMessage({ open: to }) } else await me.clients.openWindow(to)
	})())
})
