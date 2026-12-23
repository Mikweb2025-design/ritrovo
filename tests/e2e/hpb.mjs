// Proves that a call runs over Talk's media server: three people, and where each connection really goes. node tests/e2e/hpb.mjs <outdir>
import { api, person, playing, problems } from './lib.mjs'
const out = process.argv[2]
const all = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x)))
for (const p of all) await p.ctx.addInitScript(() => { const R = window.RTCPeerConnection; window.pcs = []; window.RTCPeerConnection = class extends R { constructor(...a) { super(...a); window.pcs.push(this); window.ice = a[0]?.iceServers?.map((x) => x.urls) } } })
const [A] = all; await A.app()
const { token } = await api(A, 'POST', '/rooms', { name: 'Media server', kind: 'space', members: ['marco', 'sofia'] })
for (const p of all) { await p.app('/r/' + token); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
const ok = await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 3 && !document.querySelector('.rtv-stage .link'), null, { timeout: 20000 }).then(() => true, () => false)
await A.page.waitForTimeout(3000)
console.log('connected', ok, await A.page.locator('.rtv-stage header .ti small').innerText(), JSON.stringify(await A.page.evaluate(() => window.ice)))
for (const p of all) console.log(p.id, JSON.stringify((await playing(p.page)).map((x) => [x.name, x.w, x.t.toFixed(1)])), JSON.stringify(await p.page.evaluate(async () => Promise.all(window.pcs.filter((c) => c.connectionState !== 'closed').map(async (c) => { const s = [...(await c.getStats()).values()], tr = s.find((x) => x.type === 'transport' && x.selectedCandidatePairId), pair = s.find((x) => x.id === tr?.selectedCandidatePairId), l = s.find((x) => x.id === pair?.localCandidateId), r = s.find((x) => x.id === pair?.remoteCandidateId); return `${c.connectionState} ${l?.candidateType}->${r?.address}:${r?.candidateType} in ${Math.round((tr?.bytesReceived ?? 0) / 1024)}K out ${Math.round((tr?.bytesSent ?? 0) / 1024)}K` })))))
await A.page.screenshot({ path: out + '/80-hpb.png' }); console.log('problems', [...new Set(problems)]); await Promise.all(all.map((p) => p.close()))
