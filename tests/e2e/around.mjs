// Everything around the call: calendar, dashboard, search, admin, small screens. node tests/e2e/around.mjs <outdir>
import { api, person, problems, URL_ } from './lib.mjs'
const out = process.argv[2]; let bad = 0
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const [S, D] = await Promise.all([person('sofia'), person('admin')])
const step = async (name, fn) => { try { const r = await fn(); if (r === false) throw new Error('false'); console.log('ok  ', name, typeof r === 'string' ? r : '') } catch (e) { bad++; console.log('FAIL', name, String(e.message).split('\n').slice(0, 3).join(' | ')); await S.page.screenshot({ path: `${out}/afail-${bad}.png` }).catch(() => {}) } }
const shot = (n, p = S) => p.page.screenshot({ path: `${out}/${n}.png` })
await S.app(); await S.page.waitForSelector('.rtv-home h1')
for (const r of (await api(S, 'GET', '/home?from=0&to=1')).rooms) await api(S, 'DELETE', '/r/' + r.token)
const start = Math.ceil(Date.now() / 1800e3) * 1800 + 3600
const mk = (b) => api(S, 'POST', '/rooms', { kind: 'meeting', calendar: true, autoShrink: true, start, ...b })
const r = await mk({ name: 'Website relaunch', members: ['marco', 'anna'], points: [{ title: 'Colours', minutes: 15 }, { title: 'Texts', minutes: 25 }, { title: 'Hosting', minutes: 10 }] })
await mk({ name: 'Team lunch', members: ['jonas'], start: start + 7200, points: [{ title: 'Where', minutes: 5 }] })
await api(S, 'POST', '/rooms', { name: 'Studio', kind: 'space', members: ['anna', 'marco', 'jonas'] })
await step('home', async () => { await S.app(); await S.page.locator('.rtv-hero h2').waitFor(); await sleep(1500); await shot('30-home') })
await step('calendar app shows the event', async () => { await S.page.goto(URL_ + '/index.php/apps/calendar/timeGridDay/now'); const ev = S.page.locator('.fc-event', { hasText: 'Website relaunch' }).first(); await S.page.locator('.fc-timegrid-body').first().waitFor({ timeout: 25000 }); await sleep(3000)
	if (!await ev.count()) { const d = new Date(Date.now() + 864e5), f = (n) => String(n).padStart(2, '0'); await S.page.goto(`${URL_}/index.php/apps/calendar/timeGridDay/${d.getFullYear()}-${f(d.getMonth() + 1)}-${f(d.getDate())}`) } // late in the evening it is tomorrow's
	await ev.waitFor({ timeout: 25000 }); await sleep(1200); await shot('31-calendar') })
await step('dashboard widget', async () => { await S.page.goto(URL_ + '/index.php/apps/dashboard/'); await sleep(2500); const w = S.page.locator('.panel', { hasText: 'Meetings and rooms' }); if (!await w.count()) { await S.page.getByRole('button', { name: /Customi[sz]e/ }).click(); await S.page.locator('label', { hasText: 'Meetings and rooms' }).first().click(); await S.page.keyboard.press('Escape'); await sleep(2500) } await shot('32-dashboard'); return await w.getByText('Website relaunch').count() > 0 })
await step('unified search', async () => { await S.page.keyboard.press('Meta+k'); await sleep(600); await S.page.keyboard.type('relaunch'); await S.page.getByText('Website relaunch').first().waitFor({ timeout: 12000 }); await sleep(1500); await shot('33-search'); await S.page.keyboard.press('Escape') })
await step('contacts menu offers a meeting', async () => { await S.app(); await S.page.locator('#contactsmenu button, .contactsmenu button').first().click(); await S.page.locator('.contact', { hasText: 'Marco' }).first().waitFor(); await sleep(1200); const row = S.page.locator('.contact', { hasText: 'Marco' }).first(); await row.locator('button').last().click(); await sleep(700); await shot('34-contacts'); return (await S.page.locator('body').innerText()).includes('Meet') || (await S.page.content()).includes('#with=marco') })
await step('start from contacts link', async () => { await S.page.goto(URL_ + '/index.php/apps/ritrovo/#with=marco'); await S.page.reload(); await S.page.locator('.rtv-compose', { hasText: 'Marco' }).waitFor() })
await step('admin page', async () => { await D.page.goto(URL_ + '/index.php/settings/admin/ritrovo'); await sleep(1200); await shot('35-admin', D); return (await D.page.locator('#app-content, #content').first().innerText()).includes('Round Table') })
await S.page.setViewportSize({ width: 390, height: 844 })
await step('phone: home, room, points, call', async () => {
	await S.app(); await S.page.locator('.rtv-hero').waitFor(); await sleep(1300); await shot('40-m-home')
	await S.app('/r/' + r.token); await S.page.waitForSelector('.rtv-room h1'); await S.page.getByRole('button', { name: 'Topics, meeting notes and people' }).click(); await sleep(1500); await shot('41-m-points')
	await S.page.locator('.rtv-room .acts .go').click(); await sleep(900); await S.page.locator('.rtv-pre .go').click(); await S.page.waitForSelector('.rtv-stage'); await sleep(800); await S.page.locator('.rtv-stage').getByRole('button', { name: 'More', exact: true }).click(); await sleep(400); await shot('42-m-call')
	const over = await S.page.locator('.rtv-stage > footer').evaluate((f) => [...f.querySelectorAll('button')].filter((b) => b.offsetWidth && (b.getBoundingClientRect().left < 0 || b.getBoundingClientRect().right > innerWidth)).length)
	await S.page.locator('.rtv-stage').getByRole('button', { name: 'More', exact: true }).click(); await S.page.locator('.rtv-stage').getByRole('button', { name: 'Leave', exact: true }).click(); if (over) throw new Error(over + ' buttons outside the screen')
})
console.log('problems', [...new Set(problems)]); console.log('FAILED', bad)
await Promise.all([S.close(), D.close()])
