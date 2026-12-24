// What people announce aloud lands in the minutes, in their own language. node tests/e2e/spoken.mjs <dir with e1..e3.webm>
import { readFileSync } from 'node:fs'
import { api, person, problems } from './lib.mjs'
const dir = process.argv[2], A = await person('anna'); await A.app()
const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Spoken', kind: 'space', members: ['marco'] })
await A.app('/r/' + tk); await A.page.locator('.rtv-room .acts .go').click(); await A.page.getByRole('button', { name: 'Microphone' }).click(); await A.page.locator('.rtv-pre .go').click(); await A.page.waitForSelector('.rtv-stage'); await A.page.waitForTimeout(1500)
let sess; A.page.on('request', (r) => { const h = r.headers(); if (h['x-roundtable-key']) sess = { 'X-RoundTable-Sid': h['x-roundtable-sid'], 'X-RoundTable-Key': h['x-roundtable-key'] } })
await api(A, 'POST', `/r/${tk}/transcript`, { on: true }); await A.page.waitForTimeout(2800)
const callId = (await api(A, 'GET', `/r/${tk}/state`)).call.id, t0 = Date.now()
const codes = await Promise.all([['e1', 'de'], ['e2', 'de'], ['e3', 'it']].map(([f, lang]) => A.page.evaluate(async ([b, lang, callId, tk, h]) => { const d = new FormData(); d.append('file', new Blob([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], { type: 'audio/webm' }), 'speech'); d.append('callId', callId); d.append('lang', lang); d.append('at', String(Math.floor(Date.now() / 1000))); d.append('seconds', '4'); return (await fetch(OC.generateUrl(`/apps/roundtable/api/r/${tk}/speech`), { method: 'POST', headers: { requesttoken: OC.requestToken, ...h }, body: d })).status }, [readFileSync(`${dir}/${f}.webm`).toString('base64'), lang, String(callId), tk, sess])))
let s; for (let i = 0; i < 40; i++) { s = await api(A, 'GET', `/r/${tk}/state`); if (s.speech.lines.length === 3) break; await A.page.waitForTimeout(500) }
console.log(codes.join(), Date.now() - t0 + 'ms'); for (const l of s.speech.lines) console.log(' line', l.lang, l.body); for (const m of s.moments) console.log(' ', m.kind, '|', m.body)
console.log(s.moments.filter((m) => m.kind === 'decision').length === 2 && s.moments.some((m) => m.kind === 'task') ? 'ok' : 'FAIL', [...new Set(problems)]); await api(A, 'POST', `/r/${tk}/call/end`); await A.close()
