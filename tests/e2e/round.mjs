// The round table in a call: 2, 4 and 8 people in four windows. Nobody covers anybody, the words, or the controls. node tests/e2e/round.mjs <dir>
import { api, person, problems, tool, URL_, view } from './lib.mjs'
const out = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms)), most = +(process.env.WHO ?? 8); let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x) }
const NAMES = ['marco', 'sofia', 'jonas'], SIZES = [[1280, 800], [1920, 1080], [1000, 700], [393, 780]]
const A = await person('anna'), P = A.page, others = []
await A.app(); const { token } = await api(A, 'POST', '/rooms', { name: 'Spring launch', kind: 'meeting', members: NAMES, guests: true, lobby: false, points: [{ title: 'Launch date', minutes: 15 }, { title: 'Budget', minutes: 20 }] })
const enter = async (p) => { p.page.setDefaultNavigationTimeout(30000); await p.app('/r/' + token); if (p.guest) { await p.page.fill('.rtv-gate input', p.guest); await p.page.click('.rtv-gate .rtv-btn.go') } const pre = p.page.locator('.rtv-pre .go'); if (!await pre.waitFor({ timeout: 3500 }).then(() => 1, () => 0)) { await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await pre.waitFor() } await p.page.waitForFunction(() => document.querySelector('.rtv-pre video')?.videoWidth, null, { timeout: 8000 }).catch(() => {}); await pre.click(); await p.page.waitForSelector('.rtv-stage') }
const geometry = () => P.evaluate(() => {
	const box = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom } }, hit = (a, b, m = 1) => a.l < b.r - m && a.r > b.l + m && a.t < b.b - m && a.b > b.t + m
	const tiles = [...document.querySelectorAll('.rtv-stage .slot')]; if (innerWidth < 600 && tiles.length > 3) return { w: document.querySelector('.rtv-stage.grid') ? [] : ['no grid for a crowd on a phone'], n: tiles.length, size: 0 }
	const T = tiles.map(box), words = box(document.querySelector('.tbl .top')), bars = ['header', 'footer', '.over .rtv-swordbar'].map((q) => document.querySelector('.rtv-stage > ' + q)).filter(Boolean).map(box), w = []
	T.forEach((a, i) => { const n = tiles[i].querySelector('.rtv-tile').dataset.name + i; if (a.l < 0 || a.r > innerWidth || a.t < 0 || a.b > innerHeight) w.push(n + ' outside'); if (hit(a, words, 3)) w.push(n + ' on the words'); if (bars.some((b) => hit(a, b))) w.push(n + ' under a bar'); T.slice(i + 1).forEach((b, j) => { if (hit(a, b, 0.14 * Math.min(a.r - a.l, b.r - b.l))) w.push(`${n} on ${i + 1 + j}`) })
		const nm = tiles[i].querySelector('.nm'), b = nm.getBoundingClientRect(); if (!nm.contains(document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2))) w.push(n + ' name hidden') })
	for (const b of document.querySelectorAll('.rtv-stage > footer button')) { const q = b.getBoundingClientRect(); if (q.width && document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)?.closest('button') !== b) w.push('button covered') }
	const me = document.querySelector('.rtv-stage .slot:has(video.mirror)').getBoundingClientRect(); if (T.some((x) => x.b > me.bottom + 14)) w.push('I do not sit in front')
	return { w, n: T.length, size: Math.round(Math.min(...T.map((a) => a.r - a.l))) } })
const cost = async () => {
	const c = await A.ctx.newCDPSession(P); await c.send('Performance.enable'); const m = async () => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])), a = await m()
	const f = await P.evaluate(() => new Promise((ok) => { let n = 0, slow = 0, last = performance.now(); const t0 = last, g = (t) => { if (t - last > 34) slow++; last = t; n++; t - t0 < 4000 ? requestAnimationFrame(g) : ok({ fps: Math.round(n / 4), slow }) }; requestAnimationFrame(g) })), b = await m(), pc = (k) => ((b[k] - a[k]) / (b.Timestamp - a.Timestamp) * 100).toFixed(1) + '%'
	await c.detach(); return { ...f, busy: pc('TaskDuration'), script: pc('ScriptDuration') } }
try {
	await enter(A)
	for (const n of [2, 4, 8].filter((x) => x <= most && x >= +(process.env.FROM ?? 2))) {
		while (others.length < n - 1) { const i = others.length, p = i < 3 ? await person(NAMES[i], { w: 640, h: 480 }) : await person(NAMES[i % 3], { guest: true, w: 640, h: 480 }); if (i >= 3) p.guest = ['Lena', 'Paul', 'Mira', 'Theo'][i - 3]; await enter(p); others.push(p) }
		await P.waitForFunction((n) => document.querySelectorAll('.rtv-stage .rtv-tile').length === n && !document.querySelector('.rtv-stage .link'), n, { timeout: 40000 }).catch(() => ok(`${n} people are connected`, false))
		for (let i = 0; i < 4 && !await P.locator('.rtv-rail li.active').count(); i++) { await P.locator('.rtv-rail li').first().locator('button').click(); await P.locator('.rtv-rail li.active').waitFor({ timeout: 9000 }).catch(() => {}) }
		await view(A, 'Round table')
		for (const [w, h] of SIZES) { await P.setViewportSize({ width: w, height: h }); await sleep(2300); const g = await geometry(); ok(`${n} people in ${w}x${h}`, !g.w.length && g.n === n, g.w.join(', ') || `smallest picture ${g.size}px`); await P.screenshot({ path: `${out}/r${n}-${w}.png` }) }
		await P.setViewportSize({ width: 1280, height: 800 }); await sleep(1500); console.log('     cost with', n, JSON.stringify(await cost()))
	}
	ok('the picture of the hall is there', await P.evaluate(() => { const i = document.querySelector('.rtv-hall3 img.on'); return !!i && i.naturalWidth > 900 }))
	await tool(A, 'The sword goes round'); await P.locator('.rtv-swordbar.me').waitFor(); await P.locator('.rtv-swordbar').getByRole('button', { name: 'Pass it on' }).click(); await sleep(2200)
	for (const [w, h] of SIZES) { await P.setViewportSize({ width: w, height: h }); await sleep(2000); const g = await geometry(); ok(`with the sword in ${w}x${h}`, !g.w.length, g.w.join(', ')); await P.screenshot({ path: `${out}/rs-${w}.png` }) }
	await P.setViewportSize({ width: 1280, height: 800 }); await P.locator('.rtv-swordbar').getByRole('button', { name: 'Put the sword away' }).click(); await sleep(900)
	await P.locator('.rtv-stage .slot').nth(1).dblclick({ position: { x: 60, y: 90 } }); ok('a double click pins', await P.locator('.rtv-stage.focus .slot.main').waitFor({ timeout: 4000 }).then(() => 1, () => 0)); ok('the hall is put away', !await P.locator('.rtv-hall3').count())
	await view(A, 'Round table'); await sleep(900); ok('the hall comes back', await P.locator('.rtv-hall3 img.on').waitFor({ timeout: 4000 }).then(() => 1, () => 0))
} catch (e) { bad++; console.log('FAIL', String(e.message).split('\n').slice(0, 4).join(' | ')); await P.screenshot({ path: `${out}/round-fail.png` }) }
await api(A, 'POST', `/r/${token}/call/end`).catch(() => {}); await api(A, 'DELETE', '/r/' + token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, ...others].map((p) => p.close()))
