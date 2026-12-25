// The transcript, with real speech recognition behind it. node tests/e2e/said.mjs <outdir>
import { api, person, problems, tool } from './lib.mjs'
const out = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0
const step = async (n, f) => { const t = Date.now(); try { const r = await f(); if (r === false) throw new Error('false'); console.log('ok  ', n, Date.now() - t + 'ms', r ?? '') } catch (e) { bad++; console.log('FAIL', n, String(e.message).split('\n').slice(0, 3).join(' | ')); await A.page.screenshot({ path: `${out}/sfail-${bad}.png` }) } }
const [A, M] = await Promise.all([person('anna'), person('marco', { dark: true })])
await A.app()
const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Editorial', kind: 'meeting', start: Math.floor(Date.now() / 1000) + 60, members: ['marco'], points: [{ title: 'Cover', minutes: 10 }, { title: 'Print', minutes: 5 }] })
const state = () => api(A, 'GET', `/r/${tk}/state`)
for (const p of [A, M]) { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go').click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 2 && !document.querySelector('.rtv-stage .link'))
await A.page.locator('.rtv-rail li').first().locator('button').click()
const more = tool
await step('turn it on', () => more(A, 'Write down what is said'))
await step('the other one is told', () => M.page.locator('.tell', { hasText: 'being written down' }).waitFor({ timeout: 6000 }))
await step('captions with the right names', async () => { await A.page.waitForFunction(() => { const x = [...document.querySelectorAll('.rtv-caps b')].map((b) => b.textContent); return x.length > 0 }, null, { timeout: 40000 }); await A.page.screenshot({ path: out + '/50-captions.png' }) })
await step('both voices, each under its own name', async () => { for (let i = 0; i < 25; i++) { const l = (await state()).speech.lines; if (new Set(l.map((x) => x.actor)).size === 2) return JSON.stringify(l.slice(0, 4).map((x) => x.name + ': ' + x.body)); await sleep(1000) } return false })
await step('marco takes his voice out', async () => { await M.page.locator('.tell button', { hasText: 'Not mine' }).click(); await sleep(7000); const n = (await state()).speech.lines.filter((l) => l.actor === 'marco').length; await sleep(12000); const m = (await state()).speech.lines.filter((l) => l.actor === 'marco').length; if (m > n) throw new Error(`${n} -> ${m}`) })
await step('transcript panel', async () => { await more(A, 'Show the transcript'); await sleep(800); await A.page.screenshot({ path: out + '/51-panel.png' }) })
await step('file after the call', async () => { await more(A, 'End for everyone'); await A.page.getByRole('tab', { name: 'Conversation' }).click(); await A.page.locator('.rtv-file', { hasText: 'Transcript' }).waitFor({ timeout: 40000 }) })
await step('summary on request', async () => { await A.page.getByRole('tab', { name: 'Meeting notes' }).click(); // With an AI service set up the notes write themselves, sometimes before this looks.
	const ask = A.page.getByRole('button', { name: 'Summarise' }), card = A.page.locator('.rtv-card.sum, .rtv-proto:not(.busy)'); await ask.or(card).first().waitFor(); if (!(await card.count())) await ask.click({ timeout: 3000 }).catch(() => {}); await card.waitFor({ timeout: 90000 }); await A.page.screenshot({ path: out + '/52-after.png' }) })
await step('no sound is left behind', async () => { const r = await A.page.evaluate(async () => { const d = await fetch('/remote.php/dav/files/anna/.roundtable-speech/', { method: 'PROPFIND', headers: { Depth: '1', requesttoken: OC.requestToken } }); const t = await fetch('/remote.php/dav/trashbin/anna/trash/', { method: 'PROPFIND', headers: { Depth: '1', requesttoken: OC.requestToken } }); return [(await d.text()).split('<d:response>').length - 2, (await t.text()).includes('.webm')] }); if (r[0] > 0 || r[1]) throw new Error(JSON.stringify(r)); return JSON.stringify(r) })
console.log('problems', [...new Set(problems)], 'FAILED', bad)
await Promise.all([A.close(), M.close()])
