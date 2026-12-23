// Takes the pictures behind the presentation from the running app. node tests/store/shots.mjs <dir> [looks|call|plan ...]
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { api, person, problems, URL_ } from '../e2e/lib.mjs'
const out = process.argv[2], want = process.argv.slice(3), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), size = { w: 1600, h: 900 }
const shot = (p, n) => p.page.screenshot({ path: `${out}/${n}.png` }).then(() => console.log('ok  ', n))
const tile = (n) => `.rtv-tile[data-name^="${n}" i]`
const enter = async (p, tk) => { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .xl').click(); await p.page.waitForSelector('.rtv-stage') }
const gone = []
const parts = {
	async looks() {
		const A = await person(process.env.WHO ?? 'anna', size), P = A.page; await A.app(); const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space' }); gone.push([A, r.token]); await A.app('/r/' + r.token)
		await P.locator('.rtv-room .acts .go').first().click(); await P.waitForFunction(() => document.querySelector('.rtv-pre video')?.videoWidth > 0); await P.getByRole('button', { name: 'Background and filters' }).click(); await P.locator('.filts.live').waitFor()
		await P.addStyleTag({ content: '.rtv-pre .mirrorbox > :not(video) { visibility: hidden !important }' })
		const snap = (n) => P.locator('.rtv-pre .mirrorbox video').screenshot({ path: `${out}/l-${n}.png` })
		for (const f of ['Painting', 'Pencil', 'Screen print', 'Video tape', 'Hologram', 'Pixels', 'Old photo', 'Heat', 'Neon']) { await P.locator('.filts button', { hasText: f }).click(); await sleep(500); await snap(f.replaceAll(' ', '')) }
		await P.locator('.filts button', { hasText: 'Natural' }).click(); await P.getByRole('radio', { name: 'Studio' }).click(); await sleep(4000)
		for (const b of ['Morning forest', 'Beach at sunset', 'City at night', 'In orbit', 'Northern lights', 'Library', 'Under the sea', 'Winter night', 'Rain on the window', 'Among the stars']) { await P.getByRole('radio', { name: b }).click(); await sleep(1300); await snap(b.replaceAll(' ', '')) }
		console.log('ok   looks', A.id); await api(A, 'DELETE', '/r/' + r.token)
		await A.close()
	},
	async call() {
		const all = await Promise.all(['anna', 'marco', 'sofia', 'jonas'].map((x) => person(x, size))), [A, M, S, J] = all; await A.app()
		const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space', members: ['marco', 'sofia', 'jonas'] }); for (const p of all) await enter(p, r.token)
		for (const p of all) await p.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 4 && !document.querySelector('.rtv-tile .link'), null, { timeout: 25000 })
		const view = (n) => A.page.getByRole('radio', { name: n }).click()
		await view('Round table'); await sleep(9000); await shot(A, 'table')
		await view('Constellation'); await sleep(9000); await shot(A, 'stars')
		await view('Everyone'); await A.page.keyboard.press('r'); await A.page.locator('.rtv-again .wave').waitFor(); await sleep(3500); await shot(A, 'again'); await A.page.keyboard.press('r')
		for (const p of [M, S, J]) { await p.page.getByRole('button', { name: 'React' }).first().click(); await p.page.getByRole('button', { name: p === J ? 'Hard to hear' : 'Slower, please' }).click() }
		await A.page.getByRole('button', { name: 'React' }).first().click(); await sleep(900); await shot(A, 'signs'); await A.page.getByRole('button', { name: 'React' }).first().click()
		await A.page.locator(tile('marco')).hover(); await A.page.locator(tile('marco') + ' .wb').click(); await M.page.getByRole('button', { name: 'Answer quietly' }).click({ timeout: 12000 }); await A.page.mouse.move(800, 896); await sleep(2500); await shot(A, 'whisper'); await A.page.getByRole('button', { name: 'Back to everyone' }).click()
		await api(A, 'DELETE', '/r/' + r.token); await Promise.all(all.map((p) => p.close()))
	},
	async minutes() {
		const A = await person('anna', size); await A.app(); const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space', members: ['marco', 'sofia'] })
		execFileSync('docker', ['exec', '-i', '-u', 'www-data', 'nc-ritrovo', 'php', '--', tk], { input: readFileSync(new URL('minutes.php', import.meta.url)) })
		await A.page.setViewportSize({ width: 1600, height: 1300 }); await A.app('/r/' + tk); await A.page.getByRole('tab', { name: 'Meeting notes' }).click(); await A.page.locator('.rtv-proto .sum3').waitFor(); await sleep(1200); await A.page.locator('.rtv-proto').screenshot({ path: `${out}/minutes.png` }); console.log('ok   minutes')
		await A.page.getByRole('button', { name: 'Make a poster of it' }).click(); await A.page.locator('.rtv-poster .rtv-btn.go:enabled').waitFor(); await sleep(500); writeFileSync(`${out}/poster.png`, Buffer.from((await A.page.evaluate(() => document.querySelector('.rtv-poster canvas').toDataURL('image/png'))).split(',')[1], 'base64')); console.log('ok   poster')
		await api(A, 'DELETE', '/r/' + tk); await A.close()
	},
	async plan() {
		const [A, M, S] = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x, size))); await A.app()
		const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'meeting', start: Math.floor(Date.now() / 1000) + 5400, members: ['marco', 'sofia'], points: [['Budget for the stage', 20], ['Date', 10], ['Name', 8], ['Posters', 8], ['Music', 14]].map(([title, minutes]) => ({ title, minutes })) })
		const st = await api(A, 'GET', `/r/${tk}/state`), id = (n) => st.points.find((p) => p.title === n).id, say = (p, n, stance) => api(p, 'POST', `/r/${tk}/points/${id(n)}/stance`, { stance })
		await api(M, 'POST', `/r/${tk}/messages`, { body: 'I have read everything. The date works for me.' }).catch(() => {}); await say(M, 'Date', 'ok'); await say(S, 'Date', 'ok'); await say(S, 'Music', 'talk')
		await A.app('/r/' + tk); await sleep(1500); await A.page.locator('.rtv-howto .x').click({ timeout: 2500 }).catch(() => {}); await sleep(2500); await shot(A, 'plan'); await say(A, 'Date', 'ok'); await A.page.waitForSelector('.rtv-b.gone', { timeout: 15000 }).catch(() => {}); await sleep(600); await shot(A, 'melt')
		await api(A, 'DELETE', '/r/' + tk)
		const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(11, 0, 0, 0)
		await A.page.goto(`${URL_}/index.php/apps/calendar/timeGridWeek/${d.toISOString().slice(0, 10)}/new/popover/0/${d / 1000}/${d / 1000 + 3600}`); const pop = A.page.locator('.event-popover, .popover').first()
		const add = pop.getByRole('button', { name: 'Add a Round Table video call' }); await add.waitFor({ timeout: 25000 }); await pop.locator('.property-title input, input[type=text]').first().fill('Harbour concert'); await sleep(900); await shot(A, 'calendar'); await add.click(); await sleep(1500)
		await A.page.evaluate(() => { for (const x of document.querySelectorAll('a, input, textarea')) { if (x.value?.includes('localhost')) x.value = x.value.replace(/http:\/\/localhost:\d+/g, 'https://cloud.example.com'); for (const n of x.childNodes) if (n.nodeType === 3) n.data = n.data.replace(/http:\/\/localhost:\d+/, 'https://cloud.example.com').replace(/(\/r\/\w{4})\w+/, '$1') } }); await shot(A, 'calendar2')
		await Promise.all([A, M, S].map((p) => p.close()))
	},
}
for (const k of want.length ? want : Object.keys(parts)) await parts[k]().catch((e) => { console.log('FAIL', k, String(e.message).split('\n').slice(0, 3).join(' ')); process.exitCode = 1 })
console.log('problems', [...new Set(problems)]); process.exit()
