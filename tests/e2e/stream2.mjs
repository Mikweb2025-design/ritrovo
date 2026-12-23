// A running call becomes a livestream; a member watches; the audience votes. node tests/e2e/stream2.mjs <dir>
import { person, api, problems, playing } from './lib.mjs'
const dir = process.argv[2]; let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x) }
const until = async (f, ms = 15000) => { const e = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v || Date.now() > e) return v; await new Promise((r) => setTimeout(r, 200)) } }
const has = (p, s, ms) => until(async () => (await p.page.locator(s).count()) > 0, ms)
const [A, M, S] = await Promise.all([person('anna'), person('marco'), person('sofia')])
let token
try {
	;({ token } = await api(A, 'POST', '/rooms', { name: 'Town hall', kind: 'space', members: ['marco', 'sofia'] }))
	for (const p of [A, M]) { await p.app('/r/' + token); await p.page.click('.rtv-room header .rtv-btn.go'); await p.page.click('.rtv-pre .rtv-btn.go'); await has(p, '.rtv-stage') }
	await until(async () => (await playing(A.page)).filter((x) => x.w > 0).length === 2)
	await A.page.click('[aria-label="More"]'); await A.page.locator('.rtv-more button', { hasText: 'Make it a livestream' }).click()
	ok('those already talking stay on stage', await has(A, '.rtv-backstage') && await has(M, '.rtv-backstage') && await M.page.evaluate(() => !window.__rtvCall.seat && !!window.__rtvCall.cam))
	await S.app('/r/' + token)
	ok('a member is offered a seat', await has(S, '.rtv-room header .rtv-btn.go >> text=Take a seat'))
	await S.page.click('.rtv-room header .rtv-btn.go'); ok('and waits in the foyer', await has(S, '.rtv-foyer'))
	await A.page.click('.golive')
	ok('taken in when it begins', await has(S, '.rtv-stage.watch'))
	ok('sees both', await until(async () => (await playing(S.page)).filter((x) => x.w > 0).length === 2, 25000))
	// A poll reaches the audience, and its votes count.
	await new Promise((r) => setTimeout(r, 2700))
	await A.page.click('[aria-label="More"]'); await A.page.locator('.rtv-more button', { hasText: 'Poll' }).click()
	const f = A.page.locator('.rtv-poll input:not([type=checkbox])'); await f.nth(0).fill('Longer breaks?'); await f.nth(1).fill('Yes'); await f.nth(2).fill('No')
	await A.page.locator('.rtv-poll .go').click()
	ok('the audience gets the poll', await has(S, '.rtv-poll >> text=Longer breaks?'))
	await S.page.locator('.rtv-poll button, .rtv-poll label', { hasText: 'Yes' }).first().click()
	const sid = await S.page.evaluate(() => window.__rtvCall.conn.sid)
	ok('the vote arrives on stage', await until(async () => /1/.test(await A.page.locator('.rtv-poll').innerText()))); await A.page.screenshot({ path: `${dir}/st-poll.png` }); await S.page.screenshot({ path: `${dir}/st-poll-watch.png` })
	// What a manipulated browser in the audience sends is not obeyed.
	await S.page.evaluate(() => { const t = window.__rtvCall.transport; t.send({ k: 'over' }); t.send({ k: 'mute' }); t.send({ k: 'vq', id: 'x-' + window.__rtvCall.conn.sid, q: 'Fake?', a: ['a', 'b'] }); t.send({ k: 'cap', n: 1, id: 0, body: 'I am not on stage', lang: 'en', end: true }) })
	await new Promise((r) => setTimeout(r, 1500))
	ok('a cheating viewer changes nothing', await A.page.evaluate(() => window.__rtvCall.captions.length === 0 && window.__rtvCall.mic.enabled) && !(await A.page.locator('text=Fake?').count()) && await M.page.locator('.rtv-stage').count() === 1)
	ok('nor does their sound or picture reach the stage', await A.page.evaluate((s) => !document.querySelector(`[data-voice="${s}"]`), sid))
	await A.page.click('[aria-label="More"]'); await A.page.locator('.rtv-more button', { hasText: 'Back to an ordinary meeting' }).click()
	ok('back to a meeting: the viewer sits at the table', await until(() => S.page.evaluate(() => !window.__rtvCall.seat)) && await has(S, '.rtv-stage:not(.watch)') && await until(async () => (await playing(A.page)).length === 3))
	ok('with the microphone off until they switch it on', await S.page.evaluate(() => !window.__rtvCall.mic))
} catch (e) { bad++; console.log('FAIL', e.message.slice(0, 600)); await Promise.all([A, M, S].map((p, i) => p.page.screenshot({ path: `${dir}/st2-fail-${i}.png` }).catch(() => {}))) }
if (token) await api(A, 'DELETE', '/r/' + token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M, S].map((p) => p.close()))
