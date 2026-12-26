import { cawSound } from './caw'
import { hornSound } from './hornsound'
import { asset, t, token, url } from './nc'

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

function ring(title: string, text: string, link: string, topic: boolean, horn = false, raven = false) {
	if (box && (box.matches('.horn') && !horn || box.matches('.raven') && !horn && !raven)) return // somebody waits for an answer; the ordinary call can wait
	const typed = box?.classList.contains('raven') ? box.querySelector('input') : null
	if (typed && (typed.value || document.activeElement === typed)) { // an answer is being written: only the words above it change
		if (raven) { box!.querySelector('b')!.textContent = title; box!.querySelector('span')!.textContent = text }
		return
	}
	stop()
	if (horn) clearTimeout(later)
	const el = document.createElement('div')
	el.className = 'roundtable-ring' + (topic ? ' topic' : '') + (horn ? ' horn' : '') + (raven ? ' raven' : '')
	el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', title)
	const p = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span')
	b.textContent = title; s.textContent = text; p.append(b, s)
	const go = document.createElement('a'), no = document.createElement('button')
	go.href = link; go.textContent = t('Join'); no.type = 'button'; no.textContent = t('Later'); no.onclick = stop; go.onclick = () => { tabs?.postMessage(''); clearTimeout(later); stop(); if (location.pathname === new URL(link, location.href).pathname) location.reload() }
	if (raven) { const i = document.createElement('img'); i.src = asset('img/raven/perch2.webp'); i.alt = ''; el.append(i) }
	el.append(p, go)
	if (raven) {
		const f = document.createElement('form'), x = document.createElement('input'), b = document.createElement('button')
		x.maxLength = 300; x.placeholder = t('A few words for the table …'); x.setAttribute('aria-label', x.placeholder); x.onfocus = () => clearInterval(timer); b.textContent = t('Let it fly')
		const sorry = () => { b.disabled = false; s.textContent = t('That did not work. Please try again.') }
		f.onsubmit = (e) => { e.preventDefault(); if (!x.value.trim()) return; b.disabled = true; fetch(url(`/api/r/${link.match(/\/r\/(\w+)/)![1]}/raven/say`), { method: 'POST', headers: { requesttoken: token(), 'Content-Type': 'application/json' }, body: JSON.stringify({ text: x.value }) }).then((r) => { if (r.ok) { tabs?.postMessage(''); stop() } else sorry() }, sorry) }
		f.append(x, b); el.append(f)
	}
	if (horn) for (const m of [2, 5]) {
		const b = document.createElement('button'); b.type = 'button'; b.textContent = t('In {n} minutes', { n: m }); b.onclick = () => { reply(link, m); stop(); later = window.setTimeout(() => void remind(title, link), m * 60000 - 15000) }
		el.append(b)
	}
	if (horn) { no.textContent = t('Not now'); no.onclick = () => { reply(link, 0); stop() } }
	el.append(no)
	document.body.append(el)
	box = el
	const sound = () => (raven ? cawSound(audioCtx ??= new AudioContext()) : horn ? hornSound(audioCtx ??= new AudioContext()) : chime())
	sound()
	let n = 0
	timer = window.setInterval(() => { if (++n > (raven ? 4 : horn ? 5 : 9)) stop(); else if (!raven || n === 1) sound() }, raven ? 9000 : horn ? 6000 : 3000)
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
	ring(x.subject, x.message, x.link, x.objectType === 'point', x.objectType === 'horn', x.objectType === 'raven')
})
