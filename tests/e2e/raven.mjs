// Marco has no time and leaves a raven at the table. node tests/e2e/raven.mjs <dir>
import { execFileSync } from 'node:child_process'
import { api, person, problems, tool, URL_, view } from './lib.mjs'
const D = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0
const step = async (n, f) => { const t = Date.now(); try { const r = await f(); if (r === false) throw new Error('false'); console.log('ok  ', n, Date.now() - t + 'ms') } catch (e) { bad++; console.log('FAIL', n, String(e.message).slice(0, 260)); await A.page.screenshot({ path: `${D}/rvfail-a.png` }).catch(() => {}); await M.page.screenshot({ path: `${D}/rvfail-m.png` }).catch(() => {}) } }
const box = 'nc-roundtable', occ = (...a) => execFileSync('docker', ['exec', '-u', 'www-data', box, ...a]).toString()
execFileSync('docker', ['cp', '-q', new URL('hear.php', import.meta.url).pathname, box + ':/tmp/hear.php'])
const [A, M] = await Promise.all([person('anna', { w: 1366, h: 820 }), person('marco', { w: 1280, h: 860 })])
await A.app()
const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Harvest', kind: 'space', members: ['marco', 'sofia'] })
for (const [title, minutes] of [['Cover', 5], ['Budget 2027', 10]]) await api(A, 'POST', `/r/${tk}/points`, { title, minutes }).catch(() => {})
const say = (text, id = 'anna', name = 'Anna', ago = 0) => occ('php', '/tmp/hear.php', tk, id, name, text, String(ago))
const state = (p) => api(p, 'GET', `/r/${tk}/state`)
await A.app('/r/' + tk); await A.page.locator('.rtv-room .acts .go').click(); await A.page.locator('.rtv-pre .go').click(); await A.page.waitForSelector('.rtv-stage')
await step('the room offers a raven', async () => { await M.app('/r/' + tk); await M.page.locator('.rtv-nestb').click(); await M.page.locator('.rtv-ravenask input:not([type=checkbox])').fill('budget, new shelves'); await sleep(500); await M.page.screenshot({ path: `${D}/rv1-ask.png` }); await M.page.locator('.rtv-ravenask .go').click(); await M.page.locator('.rtv-nest').waitFor() })
await step('everybody at the table sees it', async () => { await A.page.locator('.rtv-perch button', { hasText: 'Marco' }).waitFor(); await A.page.locator('.rtv-perch button').first().click(); await A.page.locator('.rtv-perchi', { hasText: 'listening' }).waitFor(); await sleep(600); await A.page.screenshot({ path: `${D}/rv2-perch.png` }); await A.page.locator('.rtv-perchi button', { hasText: 'Close' }).click() })
await step('not at every sentence', async () => { say('The weather is fine today.'); say('I said Marco myself.', 'marco', 'Marco'); say('Marco said it before he left.', 'anna', 'Anna', 600); return (await state(M)).raven.news.length === 0 })
let off
await step('it calls on any page', async () => { await M.page.goto(URL_ + '/index.php/apps/files/', { waitUntil: 'domcontentloaded' }); await sleep(2500); off = A.page.locator('.rtv-flight.off').waitFor({ timeout: 9000 }).then(async () => { await sleep(900); await A.page.screenshot({ path: `${D}/rv3b-off.png` }) }); off.catch(() => {}); say('Good. Marco should tell us whether the numbers are right. Then we go on.'); await M.page.locator('.roundtable-ring.raven', { hasText: 'whether the numbers are right' }).waitFor({ timeout: 40000 }); await sleep(700); await M.page.screenshot({ path: `${D}/rv3-ring.png` }) })
await step('the others see it fly off', () => off)
await step('an answer flies back', async () => { await M.page.locator('.roundtable-ring.raven input').fill('They are right, I checked them this morning.'); const seen = A.page.locator('.rtv-flight blockquote', { hasText: 'checked them this morning' }).waitFor({ timeout: 15000 }); await M.page.locator('.roundtable-ring.raven form button').click(); await sleep(1500); await A.page.screenshot({ path: `${D}/rv4-fly.png` }); await seen; await sleep(1700); await A.page.screenshot({ path: `${D}/rv5-letter.png` }); await M.page.waitForSelector('.roundtable-ring', { state: 'detached' }) })
await step('it does not caw twice within a moment, but keeps the news', async () => { say('And the new shelves come on Monday.'); const r = (await state(M)).raven; return r.news.length === 2 && r.news[1].kind === 'word' && r.news[1].hit === 'new shelves' })
await step('a topic with my word', async () => { const p = (await state(A)).points.find((x) => /Budget/.test(x.title)); await api(A, 'POST', `/r/${tk}/points/${p.id}/go`, {}); return (await state(M)).raven.news.some((x) => x.kind === 'topic') })
await step('the room tells everything', async () => { await M.app('/r/' + tk); await M.page.locator('.rtv-nest.has .news li').nth(2).waitFor(); await sleep(500); await M.page.screenshot({ path: `${D}/rv6-nest.png` }) })
await step('others do not see what it heard', async () => { const s = await state(A); return s.raven === null && s.call.ravens.length === 1 && !JSON.stringify(s.call.ravens).includes('shelves') })
await step('a member can not send out somebody else’s', async () => { const r = await M.page.evaluate(async (t) => (await fetch(OC.generateUrl(`/apps/roundtable/api/r/${t}/raven/out`), { method: 'POST', headers: { requesttoken: OC.requestToken, 'Content-Type': 'application/json' }, body: '{"uid":"anna"}' })).status, tk); return r === 403 })
await step('coming in: what happened meanwhile', async () => { await M.page.locator('.rtv-nest .go').click(); await M.page.locator('.rtv-pre .go').click(); await M.page.locator('.rtv-ravenback .news li').first().waitFor(); await sleep(900); await M.page.screenshot({ path: `${D}/rv7-back.png` }); await A.page.waitForSelector('.rtv-perch', { state: 'detached' }); await M.page.locator('.rtv-ravenback .rtv-ib').click(); await M.page.waitForSelector('.rtv-ravenback', { state: 'detached' }) })
await step('leaving it from inside the call', async () => { await tool(M, 'Leave my raven here'); await M.page.locator('.rtv-ravenask .go').click(); await M.page.waitForSelector('.rtv-stage', { state: 'detached' }); await A.page.locator('.rtv-perch button').waitFor() })
await step('sent out by the moderator', async () => { await A.page.locator('.rtv-perch button').click(); await A.page.locator('.rtv-perchi button', { hasText: 'Send it out' }).click(); await A.page.waitForSelector('.rtv-perch', { state: 'detached' }); return (await state(M)).raven === null })
await step('gone with the call', async () => { await api(M, 'POST', `/r/${tk}/raven`, { name: true }); await A.page.locator('.rtv-perch button').waitFor(); await tool(A, 'End for everyone'); await sleep(1200); return (await state(M)).raven === null })
await step('the news outlive the call', async () => {
	await A.app('/r/' + tk); await A.page.locator('.rtv-room .acts .go').click(); await A.page.locator('.rtv-pre .go').click(); await A.page.waitForSelector('.rtv-stage'); await api(M, 'POST', `/r/${tk}/raven`, { name: false, topic: false, decision: true }); await sleep(1200)
	await api(A, 'POST', `/r/${tk}/moments`, { kind: 'decision', body: 'We ship on Friday.' }); await sleep(300); await tool(A, 'End for everyone'); await sleep(1500)
	await M.app('/r/' + tk); await M.page.locator('.rtv-nest', { hasText: 'We ship on Friday.' }).waitFor(); await M.page.locator('.rtv-nest .go').click(); await M.page.waitForSelector('.rtv-nest', { state: 'detached' })
})
await step('nothing from behind the curtain', async () => {
	await api(M, 'POST', `/r/${tk}/raven`, { name: true }); await A.app('/r/' + tk); await A.page.locator('.rtv-room .acts .go').click(); await A.page.locator('.rtv-pre .go').click(); await A.page.waitForSelector('.rtv-stage'); await api(A, 'POST', `/r/${tk}/cast`, { on: true }); await sleep(1500)
	say('Marco must not hear this.'); const st = await state(M), no = await M.page.evaluate(async (t) => (await fetch(OC.generateUrl(`/apps/roundtable/api/r/${t}/raven`), { method: 'POST', headers: { requesttoken: OC.requestToken, 'Content-Type': 'application/json' }, body: '{"name":true}' })).status, tk)
	const db = execFileSync('docker', ['exec', 'nc-roundtable-db', 'psql', '-U', 'nc', '-d', 'nc', '-Atc', "select count(*) from oc_rtv_ravens where news like '%must not%'"]).toString().trim(); if (st.raven || no !== 403 || db !== '0') throw new Error(JSON.stringify([st.raven, no, db]))
})
await api(A, 'DELETE', '/r/' + tk).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A.close(), M.close()])
