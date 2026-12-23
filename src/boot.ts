import { t, url } from './nc'

/**
 * Runs on every page: when Nextcloud receives a call notification it rings here, wherever the person is.
 * It never asks the server by itself; it only listens to what the Notifications app announces.
 */
const bus = (window as any)._nc_event_bus
let box: HTMLElement | null = null
let audioCtx: AudioContext | null = null
let timer = 0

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

function ring(title: string, text: string, link: string, topic: boolean) {
	stop()
	const el = document.createElement('div')
	el.className = 'ritrovo-ring' + (topic ? ' topic' : '')
	el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-label', title)
	const p = document.createElement('p'), b = document.createElement('b'), s = document.createElement('span')
	b.textContent = title; s.textContent = text; p.append(b, s)
	const go = document.createElement('a'), no = document.createElement('button')
	go.href = link; go.textContent = t('Join'); no.type = 'button'; no.textContent = t('Later'); no.onclick = stop; go.onclick = () => { stop(); if (location.pathname === new URL(link, location.href).pathname) location.reload() }
	el.append(p, go, no)
	document.body.append(el)
	box = el
	chime()
	let n = 0
	timer = window.setInterval(() => { if (++n > 9) stop(); else chime() }, 3000)
}

const calls = /\/apps\/ritrovo\/r\/\w+#call$/
let since = Date.now() - 45000
bus?.subscribe('notifications:notification:received', (e: any) => {
	const x = e?.notification
	if (x?.app !== 'ritrovo' || !calls.test(x.link ?? '') || document.querySelector('.rtv-stage')) return
	const at = Date.parse(x.datetime)
	if (at && at < since) return
	ring(x.subject, x.message, x.link, x.objectType === 'point')
})
void url
