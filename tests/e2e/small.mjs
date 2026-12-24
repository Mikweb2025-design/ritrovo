// The small window of the Calendar app. node tests/e2e/small.mjs <dir>
import { api, person, problems, URL_ } from './lib.mjs'
const A = await person('anna'), P = A.page
const t0 = Math.floor(Date.now() / 86400000) * 86400 + 86400 + 9 * 3600
await P.goto(`${URL_}/index.php/apps/calendar/timeGridDay/${new Date(t0 * 1e3).toISOString().slice(0, 10)}/new/popover/0/${t0}/${t0 + 1800}`)
await P.locator('.property-title input, .event-popover input').first().waitFor({ timeout: 25000 }).catch((e) => console.log('no title'))
await P.waitForTimeout(1500)

const ok = (n, v, x = '') => console.log(v ? 'ok  ' : 'FAIL', n, x), out = process.argv[2]
const pop = P.locator('.event-popover'), title = 'Small window ' + Date.now().toString(36)
const add = pop.getByRole('button', { name: 'Add a Round Table video call' }), join = pop.getByRole('link', { name: 'Join the video call' })
try {
	await add.waitFor({ timeout: 8000 }); ok('button in the small window', true); await P.screenshot({ path: out + '/97-calendar-small.png' })
	const place = pop.locator('.event-popover__location-row textarea')
	await pop.locator('.property-title input').fill(title); await place.fill(`${URL_}/call/f5g7kxi9`)
	const swap = pop.getByRole('button', { name: 'Use Round Table instead of Talk' }); await swap.waitFor(); await swap.click(); await join.waitFor()
	let txt = await pop.innerText(); ok('takes the place of Talk', !txt.includes('/call/'), (txt.match(/http\S+/g) ?? []).join(' '))
	await pop.getByRole('button', { name: 'Remove', exact: true }).click(); await add.waitFor(); ok('can be taken out again', !/roundtable\/r\//.test(await pop.innerText() + (await pop.locator('textarea').evaluateAll((l) => l.map((x) => x.value).join())))); await P.waitForTimeout(500)
	await add.click(); await join.waitFor(); const tk = (await join.getAttribute('href')).split('/r/')[1]
	await P.waitForTimeout(500); await P.screenshot({ path: out + '/97-calendar-small-ready.png' })
	await pop.getByRole('button', { name: /^Save/ }).click(); await P.waitForTimeout(2500)
	let s; for (let i = 0; i < 30; i++) { s = await api(A, 'GET', `/r/${tk}/state`); if (s.room.startsAt) break; await P.waitForTimeout(300) } ok('room takes time and name', s.room.startsAt === t0 && s.room.name === title, s.room.name + ' ' + (s.room.startsAt - t0))
	await P.locator('.fc-event', { hasText: title }).first().click(); await P.locator('.event-popover').waitFor(); await join.waitFor({ timeout: 6000 }); ok('open event offers to join', true); await P.waitForTimeout(400); await P.screenshot({ path: out + '/97-calendar-small-saved.png' })
	await api(A, 'DELETE', '/r/' + tk)
} catch (e) { ok(String(e.message).split('\n')[0], false); await P.screenshot({ path: out + '/cal-small-fail.png' }) }
console.log('problems', [...new Set(problems)]); await A.close()
