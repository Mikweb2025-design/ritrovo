// Three people enter at the same moment, again and again: nobody may fall off the media server. node tests/e2e/join.mjs
import { api, person } from './lib.mjs'
const P = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x, { w: 900, h: 600 }))), t0 = Date.now(), end = t0 + 80000
for (const p of P) { p.page.on('console', (m) => { if (/media server|lost/.test(m.text())) console.log(Date.now() - t0, p.id, m.text().slice(0, 300)) }); await p.page.addInitScript(() => { const W = WebSocket; window.WebSocket = class extends W { constructor(u) { super(u); this.L = []; const s = this.send.bind(this); this.send = (x) => { const m = JSON.parse(x); this.L.push('> ' + m.type + ' ' + (m.message?.data?.type ?? '')); s(x) }; this.addEventListener('message', (e) => { const m = JSON.parse(e.data); this.L.push('< ' + m.type + ' ' + (m.message?.data?.type ?? m.event?.type ?? '')); if (m.type === 'error') console.log('media server said', JSON.stringify(m).slice(0, 300), this.L.join(' | ')) }) } } }); await p.app() }
let ok = 0, n = 0
while (Date.now() < end) { n++
	const { token } = await api(P[0], 'POST', '/rooms', { name: 'Join ' + n, kind: 'space', members: ['marco', 'sofia'] })
	await Promise.all(P.map((p) => p.app('/r/' + token)))
	await Promise.all(P.map(async (p) => { await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }))
	await P[0].page.waitForTimeout(3500); const r = await Promise.all(P.map((p) => p.page.locator('.rtv-stage header .ti small').innerText().catch(() => '?')))
	if (r.every((x) => x.includes('media'))) ok++; else console.log('round', n, r.join(' / '))
}
console.log(ok, 'of', n, 'rounds stay on the media server'); await Promise.all(P.map((p) => p.close()))
