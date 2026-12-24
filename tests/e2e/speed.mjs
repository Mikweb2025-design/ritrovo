// How fast a call closes, the light pointer and the barometer. node tests/e2e/speed.mjs <dir>
import { api, person, problems, tool } from './lib.mjs'
const out = process.argv[2]; let bad = 0
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, x); if (!v) bad++ }
const [A, M] = await Promise.all(['anna', 'marco'].map((x) => person(x)))
try {
	await A.app(); const r = await api(A, 'POST', '/rooms', { name: 'Quick exit', kind: 'space', members: ['marco'] })
	for (const p of [A, M]) await p.ctx.addInitScript(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); window.TR = []; navigator.mediaDevices.getUserMedia = async (c) => { const s = await g(c); window.TR.push(...s.getTracks()); return s }
		navigator.mediaDevices.getDisplayMedia = async () => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); let k = 0; setInterval(() => { x.fillStyle = '#f4f1ea'; x.fillRect(0, 0, 1280, 720); x.fillStyle = '#223'; x.font = '60px sans-serif'; x.fillText('Plan for June', 90, 140); x.fillRect(90, 200 + (k++ % 2), 700, 14) }, 100); return c.captureStream(10) } })
	const join = async (p) => { await p.app('/r/' + r.token); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
	const both = () => A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length >= 2 && !document.querySelector('.rtv-stage .link'), null, { timeout: 20000 })
	// Time from the click to the moment the stage is gone and the devices are off.
	const timed = (p, sel) => p.page.evaluate((sel) => new Promise((res) => { const t = performance.now(), b = typeof sel === 'string' ? document.querySelector(sel) : null; b.click(); const f = () => { if (!document.querySelector('.rtv-stage') && window.TR.every((x) => x.readyState === 'ended')) res(Math.round(performance.now() - t)); else if (performance.now() - t > 9000) res(9999); else setTimeout(f, 4) }; f() }), sel)
	const goneFor = (p, t0, fn) => p.page.waitForFunction(fn, null, { polling: 20, timeout: 9000 }).then(() => Date.now() - t0, () => 9999)
	await join(A); await join(M); await both()

	await M.page.locator('footer').getByRole('button', { name: /Share/ }).first().click()
	await A.page.waitForSelector('.rtv-tile.screen video', { timeout: 15000 }); await A.page.waitForTimeout(1500)
	const b = await A.page.locator('.rtv-tile.screen').boundingBox(), P = A.page.mouse
	await P.move(b.x + b.width * 0.3, b.y + b.height * 0.5); await P.down()
	for (let i = 0; i < 24; i++) { await P.move(b.x + b.width * (0.3 + 0.016 * i), b.y + b.height * (0.5 + 0.13 * Math.sin(i / 3))); await A.page.waitForTimeout(25) }
	const lit = (p) => p.page.evaluate(() => { const c = document.querySelector('.rtv-points-at'); if (!c?.width) return 0; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 60) n++; return n })
	const [la, lm] = await Promise.all([lit(A), lit(M)]); await M.page.screenshot({ path: out + '/90-pointer.png' }); await P.up()
	ok('pointer is seen by both', la > 200 && lm > 200, `${la} ${lm}`)
	await A.page.waitForTimeout(1500); ok('pointer fades', await lit(M) === 0)

	await tool(A.page, 'Barometer')
	await A.page.getByPlaceholder('Your question').fill('Do we open in June?'); await A.page.keyboard.press('Enter')
	await M.page.waitForSelector('.rtv-gauge')
	const put = async (p, k) => { const f = await p.page.locator('.rtv-gauge .field').boundingBox(); await p.page.mouse.click(f.x + f.width * k, f.y + f.height * 0.6) }
	await put(A, 0.8); await put(M, 0.6); await A.page.waitForFunction(() => document.querySelectorAll('.rtv-gauge .field > span').length === 2)
	await A.page.waitForTimeout(500); await A.page.screenshot({ path: out + '/91-barometer.png' })
	const left = await M.page.locator('.rtv-gauge .field > span').evaluateAll((l) => l.map((x) => Math.round(parseFloat(x.style.left))).sort()); ok('both faces stand where they were put', Math.abs(left[0] - 60) < 3 && Math.abs(left[1] - 80) < 3, left.join())
	await A.page.getByRole('button', { name: 'Into the meeting notes' }).click(); await M.page.waitForSelector('.rtv-gauge', { state: 'detached' }); ok('closed for everybody', true)
	const st = JSON.stringify(await api(A, 'GET', `/r/${r.token}/state`).catch((e) => String(e))); ok('result is in the minutes', st.includes('Do we open in June? 30 %'), st.includes('Do we open') ? '' : st.slice(0, 200))

	let t0 = Date.now(); const other = goneFor(A, t0, () => document.querySelectorAll('.rtv-tile').length === 1), ms = await timed(M, 'footer .hang')
	ok('leaving closes at once', ms < 150, ms + ' ms'); const o = await other; ok('the other sees it at once', o < 700, o + ' ms')
	await A.page.waitForTimeout(3500); ok('who left does not come back', await A.page.locator('.rtv-tile').count() === 1)
	await join(M); t0 = Date.now(); await both(); ok('joining again works', true, `picture after ${Date.now() - t0} ms`)

	await A.page.locator('footer').getByRole('button', { name: 'More', exact: true }).click(); await A.page.getByRole('tab', { name: 'This meeting' }).click()
	const end = A.page.getByRole('button', { name: 'End for everyone' })
	// Counted from the real click: the test tool itself may first wait until nothing moves under the pointer.
	await A.page.evaluate(() => { window.hit = 0; addEventListener('click', (e) => { window.hit ||= Date.now(); window.over = e.target.closest('button')?.innerText }, true) })
	t0 = Date.now(); const m2 = goneFor(M, t0, () => !document.querySelector('.rtv-stage')), a2 = goneFor(A, t0, () => !document.querySelector('.rtv-stage')); await end.click()
	let [x, y] = await Promise.all([a2, m2]); const late = await A.page.evaluate(() => window.hit) - t0; x -= late; y -= late; console.log('     the click came after', late, 'ms'); ok('ending for everyone closes both', x < 400 && y < 900, `${x} ms, ${y} ms`)
	await A.page.waitForTimeout(2500); ok('nobody is pulled back in', !await A.page.locator('.rtv-stage').count() && !await M.page.locator('.rtv-stage').count())
} catch (e) { bad++; console.log('FAIL', String(e.message).split('\n').slice(0, 4).join(' | ')); await A.page.screenshot({ path: out + '/speed-a.png' }); await M.page.screenshot({ path: out + '/speed-m.png' }) }
console.log('problems', problems.filter((p) => !/405/.test(p)), 'FAILED', bad); await Promise.all([A.close(), M.close()]); process.exit(bad ? 1 : 0)
