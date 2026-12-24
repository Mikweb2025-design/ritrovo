// The topics along the top of a call: explained, extended, moved on. node tests/e2e/rail.mjs <dir>
import { api, person, problems } from './lib.mjs'
const out = process.argv[2]; let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)); if (!v) bad++ }
const [A, M, S] = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x))), P = A.page; let r
try {
	await A.app(); r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'meeting', members: ['marco', 'sofia'], points: [{ title: 'Budget', minutes: 1 }, { title: 'Date', minutes: 10 }] })
	for (const p of [A, M, S]) { await p.app('/r/' + r.token); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .xl').click(); await p.page.waitForSelector('.rtv-stage') }
	ok('open topics show their minutes', /10 min/.test(await P.locator('.rtv-rail').innerText()))
	await P.locator('.rtv-rail .q').click(); await P.locator('.rtv-agenda').waitFor(); await P.waitForTimeout(400); await P.screenshot({ path: out + '/r1-agenda.png' })
	await P.locator('.rtv-agenda .rtv-addt > input').fill('Music 7'); await P.keyboard.press('Enter'); await P.locator('.rtv-rail li', { hasText: 'Music' }).waitFor(); ok('a topic added during the call', /7 min/.test(await P.locator('.rtv-rail').innerText()))
	await P.keyboard.press('Escape'); ok('Escape closes it, the call goes on', !await P.locator('.rtv-agenda').count() && await P.locator('.rtv-stage').count() === 1)
	await P.locator('.rtv-rail').getByRole('button', { name: 'Begin' }).click(); const t0 = Date.now(); await P.locator('.rtv-rail li.soon').waitFor(); ok('the last minute is visible', true)
	for (const p of [A, M]) { await p.page.getByRole('button', { name: 'React' }).first().click(); await p.page.getByRole('button', { name: 'We can move on' }).click() }
	await P.locator('.rtv-rail .ready').waitFor({ timeout: 6000 }); ok('Next lights up when most are ready', true)
	await P.locator('.rtv-timeup').waitFor({ timeout: 70000 - (Date.now() - t0) }); await P.screenshot({ path: out + '/r2-timeup.png' }); ok('it says when the time is up', /Budget/.test(await P.locator('.rtv-timeup').innerText()), Math.round((Date.now() - t0) / 1000) + ' s')
	ok('the bar stays in its row when the time is over', await P.evaluate(() => { const r = [...document.querySelectorAll('.rtv-rail li')].map((x) => x.getBoundingClientRect()); return r.every((x) => Math.abs(x.top - r[0].top) < 2) && r[0].right <= r[1].left }))
	await P.locator('.rtv-timeup').getByRole('button', { name: '5 more minutes' }).click(); await P.locator('.rtv-timeup').waitFor({ state: 'detached' }); const left = await P.locator('.rtv-rail time').innerText(); ok('five more minutes from now', /^(4:5|5:0)/.test(left), left)
	await M.page.locator('.rtv-timeup').waitFor({ state: 'detached', timeout: 9000 }); ok('for the other one too', true)
	await P.locator('.rtv-rail').getByRole('button', { name: 'Next' }).click(); await P.locator('.rtv-rail li.active', { hasText: 'Date' }).waitFor(); ok('on to the next', true)
	await P.setViewportSize({ width: 390, height: 800 }); await P.locator('.rtv-rail .q').click(); await P.waitForTimeout(600); await P.screenshot({ path: out + '/r3-phone.png' }); ok('fits on a phone', await P.evaluate(() => { const b = document.querySelector('.rtv-agenda').getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1 }))
} catch (e) { ok(String(e.message).split('\n').slice(0, 3).join(' '), false); await P.screenshot({ path: out + '/rfail.png' }) }
if (r) await api(A, 'DELETE', '/r/' + r.token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M, S].map((p) => p.close()))
