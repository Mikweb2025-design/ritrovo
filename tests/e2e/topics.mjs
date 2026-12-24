// Topics: everybody sets the minutes of each one, at the round table. node tests/e2e/topics.mjs <dir>
import { person, api, problems } from './lib.mjs'
const dir = process.argv[2]; let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, c ? '' : x) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 9000) => { const e = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v || Date.now() > e) return v; await wait(120) } }
const [A, M] = await Promise.all([person('anna'), person('marco')]); let tk
const pts = async () => (await api(A, 'GET', `/r/${tk}/state`)).points
const min = async (t) => (await pts()).find((p) => p.title === t)?.minutes
const drawn = (p) => p.page.evaluate(() => { const c = document.querySelector('.rtv-table canvas'); return !!c && c.width > 60 && !c.parentElement.classList.contains('flat') })
const over = (p, s) => p.page.evaluate((s) => { const e = document.querySelector(s); return !!e && e.scrollWidth <= e.clientWidth + 1 }, s)
try {
	await A.app(); await A.page.getByRole('button', { name: 'Plan a meeting' }).first().click(); const c = A.page.locator('.rtv-compose'); await c.waitFor()
	const add = c.locator('.rtv-addt'), line = add.getByLabel('Add a topic'), m = add.getByRole('textbox', { name: /Minutes for/ })
	ok('ten minutes to start with, visible', await m.inputValue() === '10')
	await line.fill('Budget'); await add.getByRole('button', { name: 'More time' }).click(); await add.getByRole('button', { name: 'More time' }).click(); ok('plus counts', await m.inputValue() === '20'); await line.press('Enter')
	await line.fill('Launch date 15'); ok('a typed number moves over', await m.inputValue() === '15'); await line.press('Enter')
	await line.fill('Name of the product'); await m.fill('7'); await m.press('Enter'); await add.getByRole('button', { name: 'Add', exact: true }).click()
	const rows = c.locator('.rtv-tlist li'); await until(async () => (await rows.count()) === 3); ok('three rows', (await rows.count()) === 3)
	const r1 = rows.nth(1); await r1.getByRole('textbox', { name: /Minutes for/ }).fill('25'); await r1.getByRole('textbox', { name: /Minutes for/ }).press('Enter'); await rows.nth(2).getByRole('button', { name: 'Less time' }).click(); await rows.nth(0).locator('> input').fill('The budget')
	await wait(1600); ok('the table follows', (await c.locator('.rtv-table .hub text').first().textContent()) === '50', await c.locator('.rtv-table .hub').textContent()); ok('really drawn', await drawn(A)); await A.page.screenshot({ path: dir + '/t1-plan.png' })
	await rows.nth(2).getByRole('button', { name: /Move/ }).click(); ok('order', (await rows.nth(1).locator('> input').inputValue()) === 'Name of the product')
	await line.fill('Photos'); await c.getByLabel('What is it about?').fill('Spring launch'); await c.locator('footer .go').click(); await A.page.waitForURL(/\/r\//); tk = A.page.url().match(/\/r\/(\w+)/)[1]
	const p = await pts(); ok('saved as set', JSON.stringify(p.map((x) => [x.title, x.minutes])) === JSON.stringify([['The budget', 20], ['Name of the product', 5], ['Launch date', 25], ['Photos', 7]]), JSON.stringify(p.map((x) => [x.title, x.minutes])))
	await api(A, 'POST', `/r/${tk}/members`, { members: ['marco', 'sofia', 'jonas'] }).catch((e) => console.log('members', e.message))
	await M.app('/r/' + tk); await M.page.locator('.rtv-plan').waitFor(); await M.page.locator('.rtv-howto .x').click({ timeout: 2500 }).catch(() => {})
	const li = M.page.locator('.rtv-plan li', { hasText: 'Photos' }); for (let i = 0; i < 3; i++) await li.getByRole('button', { name: 'More time' }).click(); ok('any member sets the minutes', await until(async () => (await min('Photos')) === 20), await min('Photos'))
	const long = async () => { const r = (await api(A, 'GET', `/r/${tk}/state`)).room; return (r.endsAt - r.startsAt) / 60 }; ok('the meeting gets longer', await until(async () => (await long()) === 70), await long())
	ok('the others see it', await until(async () => (await A.page.locator('.rtv-plan li', { hasText: 'Photos' }).getByRole('textbox').inputValue()) === '20')); ok('only moderators remove', !(await li.getByRole('button', { name: /Remove/ }).count()))
	const id = (t) => p.find((x) => x.title === t).id; await api(M, 'POST', `/r/${tk}/points/${id('Launch date')}/stance`, { stance: 'ok' }); await api(M, 'POST', `/r/${tk}/points/${id('The budget')}/stance`, { stance: 'talk' }); await wait(2500); await A.page.locator('.rtv-howto .x').click({ timeout: 1500 }).catch(() => {}); await A.page.locator('.rtv-b', { hasText: 'budget' }).locator('text').first().click(); ok('a place opens its topic', await until(async () => /budget/.test(await A.page.locator('.rtv-card h3').first().textContent()))); await wait(900); await A.page.screenshot({ path: dir + '/t2-room.png' }); ok('nothing sticks out', await over(A, '.rtv-points'))
	for (const q of (await api(A, 'GET', `/r/${tk}/state`)).members.map((x) => x.id)) if (q === 'anna') await api(A, 'POST', `/r/${tk}/points/${id('Launch date')}/stance`, { stance: 'ok' })
	ok('and shorter', await (async () => { await api(A, 'PUT', `/r/${tk}/points/${id('Photos')}`, { minutes: 10 }); return (await long()) === 60 })(), await long())
	const cal = await api(A, 'GET', '/home'); ok('the calendar follows', cal.day.some((e) => e.token === tk && e.end - e.start === 3600) || cal.rooms.some((r) => r.token === tk && r.endsAt - r.startsAt === 3600 && r.savedMin === 0))
	await A.app(); await A.page.locator('.rtv-hero .rtv-table').waitFor(); await wait(2200); await A.page.screenshot({ path: dir + '/t3-home.png' })
	await A.app('/r/' + tk); await wait(800); await A.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await A.page.locator('.rtv-pre .xl').click(); await A.page.locator('.rtv-stage').waitFor(); await A.page.locator('.rtv-rail .q').click(); await A.page.locator('.rtv-agenda .rtv-tlist').waitFor(); await A.page.locator('.rtv-agenda .rtv-addt input').first().fill('Thanks'); await A.page.keyboard.press('Enter'); ok('added in the call', await until(async () => (await min('Thanks')) === 10)); await A.page.locator('.rtv-agenda li', { hasText: 'Thanks' }).getByRole('button', { name: 'Less time' }).click(); ok('changed in the call', await until(async () => (await min('Thanks')) === 5)); await wait(500); await A.page.screenshot({ path: dir + '/t4-call.png' })
	await M.page.setViewportSize({ width: 390, height: 844 }); await M.app('/r/' + tk); await wait(1500); await M.page.getByRole('button', { name: /^Topics/ }).first().click({ timeout: 3000 }).catch(() => {}); await wait(2000); ok('fits the phone', await over(M, '.rtv-points')); await M.page.screenshot({ path: dir + '/t5-phone.png' })
	const icon = await A.page.evaluate(async () => { const h = await (await fetch(OC.generateUrl('/apps/roundtable/'))).text(), d = new DOMParser().parseFromString(h, 'text/html'); return [...d.querySelectorAll('input[id^=initial-state-core]')].map((i) => atob(i.value)).join().match(/[^"]*roundtable[^"]*\.svg[^"]*/g) }); ok('the menu shows the new icon', icon?.every((x) => /table\.svg/.test(x)), JSON.stringify(icon))
} catch (e) { bad++; console.log('FAIL', e.message.slice(0, 500)); await A.page.screenshot({ path: dir + '/t-fail.png' }).catch(() => {}) }
if (tk) await api(A, 'DELETE', '/r/' + tk).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M].map((p) => p.close()))
