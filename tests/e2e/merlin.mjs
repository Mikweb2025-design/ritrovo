// Merlin: decisions of earlier meetings come back when the talk comes to them. Needs tests/speech/speech.py. node tests/e2e/merlin.mjs <dir>
import { execFileSync } from 'node:child_process'
import { person, api, problems } from './lib.mjs'
const dir = process.argv[2]; let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 15000) => { const e = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v || Date.now() > e) return v; await wait(150) } }
const has = (p, s, ms) => until(async () => (await p.page.locator(s).count()) > 0, ms)
execFileSync('docker', ['cp', '-q', new URL('merlin.php', import.meta.url).pathname, 'nc-ritrovo:/tmp/merlin.php'])
const php = (...a) => execFileSync('docker', ['exec', '-u', 'www-data', 'nc-ritrovo', 'php', '/tmp/merlin.php', ...a], { encoding: 'utf8' })
const [A, M, V, O] = await Promise.all([person('anna'), person('marco'), person('vera', { guest: true }), person('sofia')]), tokens = []
const text = (p, s = '.rtv-merlin') => p.page.locator(s).innerText().catch(() => '')
try {
	php('ai')
	for (const [name, members] of [['Harbour festival', ['marco']], ['Board only', []]]) tokens.push((await api(A, 'POST', '/rooms', { name, kind: 'space', members, guests: true })).token)
	const [tk, secret] = tokens, state = () => api(A, 'GET', `/r/${tk}/state`)
	php('old', tk, '20', 'The lanterns along the harbour wall will be gold.', 'I would say gold lanterns along the harbour wall, that looks warm on the water.')
	php('old', tk, '9', 'Entry is free for children.', 'Children should not pay any entry.')
	php('old', secret, '5', 'Catering goes to Luigi for 4200 euros.', 'Then Luigi gets the catering, 4200 euros is fair.')
	const http = (p, m, path, b) => p.page.evaluate(async ([m, u, b]) => (await fetch(OC.generateUrl('/apps/ritrovo/api' + u), { method: m, headers: { 'Content-Type': 'application/json', requesttoken: OC.requestToken }, body: b })).status, [m, path, b])
	ok('strangers learn nothing', (await http(O, 'GET', `/r/${tk}/memory?q=lantern`)) >= 400)
	ok('no reminders without a call', (await http(A, 'POST', `/r/${tk}/memory`, '{}')) === 409)
	const mine = await api(A, 'GET', `/r/${tk}/memory?q=`), his = await api(M, 'GET', `/r/${tk}/memory?q=`)
	ok('she finds decisions of all her rooms', mine.found.filter((x) => tokens.includes(x.token)).length === 3); ok('he only those of his', his.found.filter((x) => tokens.includes(x.token)).length === 2 && !JSON.stringify(his).includes('Luigi'))
	ok('search finds the right one', (await api(A, 'GET', `/r/${tk}/memory?q=lanterns`)).found.map((x) => x.body).join().startsWith('The lanterns'))
	for (const p of [A, M]) { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go').click(); await p.page.locator('.rtv-pre .go').waitFor(); await p.page.getByRole('button', { name: 'Microphone' }).click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
	await V.app('/r/' + tk); await V.page.fill('.rtv-gate input', 'Vera'); await V.page.click('.rtv-gate .rtv-btn.go'); await has(V, '.rtv-btn.go'); if (!(await has(V, '.rtv-stage', 2500))) { const m = V.page.getByRole('button', { name: 'Join' }).first(); await m.click().catch(() => {}); await V.page.locator('.rtv-pre .go').click().catch(() => {}) }
	ok('the visitor is in', await has(V, '.rtv-stage'))
	await A.page.getByRole('button', { name: 'More', exact: true }).click(); await A.page.getByRole('button', { name: /Write down what is said/ }).click()
	ok('it is written down', await until(async () => (await state()).call?.transcript))
	php('say', tk, 'Marco', 'So, the weather looks fine for the weekend and the boats arrive on Friday.'); await wait(4500)
	ok('small talk wakes nobody', !(await A.page.locator('.rtv-merlin').count()))
	await wait(9000); const said = Date.now(); php('say', tk, 'Marco', 'I think we should make the lanterns blue, blue fits the harbour much better.')
	ok('she is reminded', await has(A, '.rtv-merlin', 20000), Date.now() - said + ' ms'); ok('he too', await has(M, '.rtv-merlin', 20000)); await wait(2600)
	const x = await text(A); ok('the old decision', x.includes('will be gold')); ok('as a contradiction', await A.page.locator('.rtv-merlin.storm').count() === 1 && x.includes('blue instead of gold')); ok('with the words of back then', x.includes('looks warm on the water') && x.includes('Sofia'))
	ok('the visitor is told nothing', !(await V.page.locator('.rtv-merlin').count()))
	await A.page.screenshot({ path: `${dir}/m1-storm.png` })
	ok('the ball is really drawn', await A.page.evaluate(() => { const c = document.querySelector('.rtv-merlin canvas'); return c && c.width > 100 && !document.querySelector('.rtv-merlin .flat') }))
	ok('its buttons can be reached', await A.page.evaluate(() => [...document.querySelectorAll('.rtv-merlin button')].every((b) => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === b })))
	ok('the footer too', await A.page.evaluate(() => { const b = document.querySelector('.rtv-stage > footer button').getBoundingClientRect(); return !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('footer') }))
	await M.page.setViewportSize({ width: 390, height: 844 }); await wait(700); await M.page.screenshot({ path: `${dir}/m2-phone.png` })
	ok('fits the phone', await M.page.evaluate(() => { const r = document.querySelector('.rtv-merlin').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && document.documentElement.scrollWidth <= innerWidth })); await M.page.setViewportSize({ width: 1440, height: 900 })
	await A.page.getByRole('button', { name: 'Decide anew' }).click(); await A.page.getByLabel('What is decided now?').fill('The lanterns will be blue.'); await A.page.locator('.rtv-merlin form .go').click()
	const after = await until(async () => { const s = await state(); return s.moments.some((m) => m.body === 'The lanterns will be blue.') && s.moments.find((m) => m.body.includes('gold'))?.replaced }); ok('the new decision replaces the old one', after); ok('and the ball sinks', await until(async () => !(await A.page.locator('.rtv-merlin').count())))
	ok('the old one is no longer found', (await api(A, 'GET', `/r/${tk}/memory?q=lanterns`)).found.every((f) => !f.body.includes('gold')))
	const fresh = (await state()).moments.find((m) => m.body === 'The lanterns will be blue.'); await api(A, 'DELETE', `/r/${tk}/moments/${fresh.id}`); ok('deleted again, the old one stands again', (await state()).moments.find((m) => m.body.includes('gold')).replaced === false)
	await M.page.getByRole('button', { name: 'It still stands' }).click()

	// Another room, and an instance without an AI that writes.
	php('noai'); await A.page.reload(); await A.page.locator('.rtv-room .acts .go').click(); await A.page.locator('.rtv-pre .go').click(); await A.page.waitForSelector('.rtv-stage'); await wait(2500)
	php('say', tk, 'Marco', 'Who does the catering? Maybe Luigi, for about 4200 euros.')
	ok('a clear match works without an AI', await has(A, '.rtv-merlin', 25000)); await wait(2200); const y = await text(A); ok('from another room, only for her', y.includes('Board only') && y.includes('Only you see this')); ok('no judgement without an AI', !(await A.page.locator('.rtv-merlin.storm').count())); await A.page.screenshot({ path: `${dir}/m3-same.png` })
	await wait(3000); ok('he does not see it', !(await text(M)).includes('Luigi'))
	await A.page.getByRole('button', { name: 'Show everybody' }).click(); ok('until she shows it', await until(async () => (await text(M)).includes('Luigi'))); ok('to the visitor as well', await until(async () => (await text(V)).includes('Luigi'))); ok('it says who shows it', (await text(V)).includes('Anna'))
	await A.page.getByRole('button', { name: 'It still stands' }).click()
	await A.page.keyboard.press('o'); ok('the letter O asks the ball', await has(A, '.rtv-askm li')); await wait(1200); await A.page.screenshot({ path: `${dir}/m4-ask.png` })
	await A.page.locator('.rtv-askm input[type=search]').fill('children'); ok('typing filters', await until(async () => (await A.page.locator('.rtv-askm li').count()) === 1 && (await text(A, '.rtv-askm li')).includes('free for children')))
	await A.page.locator('.rtv-askm input[type=search]').fill('submarine'); ok('nothing is said so', await until(async () => (await text(A, '.rtv-askm .none')).includes('Nothing about this')))
	await A.page.locator('.rtv-askm label', { hasText: 'Remind me' }).click(); ok('can be switched off', await A.page.evaluate(() => localStorage.getItem('ritrovo-merlin') === 'off')); await A.page.keyboard.press('Escape'); ok('escape closes it', await until(async () => !(await A.page.locator('.rtv-askm').count())))
	await api(A, 'POST', `/r/${tk}/transcript`, { on: false }).catch(() => {})
} catch (e) { bad++; console.log('FAIL', e.message.slice(0, 600)); await Promise.all([A, M, V].map((p, i) => p.page.screenshot({ path: `${dir}/m-fail-${i}.png` }).catch(() => {}))) }
await A.page.evaluate(() => localStorage.removeItem('ritrovo-merlin')).catch(() => {})
for (const t of tokens) await api(A, 'DELETE', '/r/' + t).catch(() => {})
execFileSync('docker', ['exec', '-u', 'www-data', 'nc-ritrovo', 'sh', '-c', 'php occ config:app:delete ritrovo ais; php occ config:app:delete ritrovo ai_text; php occ config:app:delete ritrovo ai_speech'])
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M, V, O].map((p) => p.close()))
