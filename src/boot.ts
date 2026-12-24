import { hornSound } from './hornsound'
import { t, token, url } from './nc'

/**
 * Runs on every page: when Nextcloud receives a call notification it rings here, wherever the person is.
 * It never asks the server by itself; it only listens to what the Notifications app announces.
 */
const bus = (window as any)._nc_event_bus
let box: HTMLElement | null = null
let audioCtx: AudioContext | null = null
let timer = 0
let later = 0
const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('roundtable-ring') : null
if (tabs) tabs.onmessage = () => { clearTimeout(later); stop() } // answered in another tab

function chime() {
	try {
		audioCtx ??= new AudioContext()
		if (audioCtx.state !== 'running') return
		const now = audioCtx.currentTime
		;[523.25, 659.25, 783.99].forEach((f, i) => {
			const o = audioCtx!.createOscillator(), g = audioCtx!.createGain()
			o.type = 'sine'; o.frequency.value = f
			g.gain.setValueAtTime(0, now + i * 0.16); g.gain.linearRampToValueAtTime(0.09, now + i * 0.16 + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.9)
			o.connect(g).connect(audioCtx!.destination); o.start(now + i * 0.16); o.stop(now + i * 0.16 + 1)
		})
	} catch { /* sound is a bonus */ }
}

function stop() { clearInterval(timer); box?.remove(); box = null }

function ring(title: string, text: string, link: string, topic: boolean, horn = false) {
	if (box?.classList.contains('horn') && !horn) return // somebody waits for an answer; the ordinary call can wait
	stop()
	if (horn) clearTimeout(later)
	const el = document.createElement('div')
	el.className = 'roundtable-ring' + (topic ? ' topic' : '') + (horn ? ' horn' : '')
	el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', title)
	const p = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span')
	b.textContent = title; s.textContent = text; p.append(b, s)
	const go = document.createElement('a'), no = document.createElement('button')
	go.href = link; go.textContent = t('Join'); no.type = 'button'; no.textContent = t('Later'); no.onclick = stop; go.onclick = () => { stop(); if (location.pathname === new URL(link, location.href).pathname) location.reload() }
	el.append(p, go)
	if (horn) for (const m of [2, 5]) {
		const b = document.createElement('button'); b.type = 'button'; b.textContent = t('In {n} minutes', { n: m }); b.onclick = () => { reply(link, m); stop(); later = window.setTimeout(() => void remind(title, link), m * 60000 - 15000) }
		el.append(b)
	}
	if (horn) { no.textContent = t('Not now'); no.onclick = () => { reply(link, 0); stop() } }
	el.append(no)
	document.body.append(el)
	box = el
	const sound = () => (horn ? hornSound(audioCtx ??= new AudioContext()) : chime())
	sound()
	let n = 0
	timer = window.setInterval(() => { if (++n > (horn ? 5 : 9)) stop(); else sound() }, horn ? 6000 : 3000)
}

/** Only if they are really still waiting. */
async function remind(title: string, link: string) {
	if (document.querySelector('.rtv-stage')) return
	try {
		const r = await fetch(url(`/api/r/${link.match(/\/r\/(\w+)/)![1]}/info`), { headers: { requesttoken: token() } })
		if (!r.ok || !(await r.json()).live) return
	} catch { return }
	ring(title, t('They are waiting for you.'), link, false)
}
const reply = (link: string, minutes: number) => (tabs?.postMessage(''), clearTimeout(later), fetch(url(`/api/r/${link.match(/\/r\/(\w+)/)![1]}/horn/${minutes}`), { method: 'POST', headers: { requesttoken: token() } }).catch(() => {}))
const calls = /\/apps\/roundtable\/r\/\w+#call$/
let since = Date.now() - 45000
bus?.subscribe('notifications:action:execute', (e: any) => { if (e?.notification?.app === 'roundtable' && e.notification.objectType === 'horn') { tabs?.postMessage(''); clearTimeout(later); stop() } })
bus?.subscribe('notifications:notification:received', (e: any) => {
	const x = e?.notification
	if (x?.app !== 'roundtable' || !calls.test(x.link ?? '') || document.querySelector('.rtv-stage')) return
	const at = Date.parse(x.datetime)
	if (at && at < since) return
	ring(x.subject, x.message, x.link, x.objectType === 'point', x.objectType === 'horn')
})
