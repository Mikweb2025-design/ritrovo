// The chair in a livestream, on a phone, and without a camera. node tests/e2e/chair2.mjs <dir>
import { person, api, problems } from './lib.mjs'
const dir = process.argv[2]; let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x) }
const until = async (f, ms = 15000) => { const e = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v || Date.now() > e) return v; await new Promise((r) => setTimeout(r, 150)) } }
const has = (p, s, ms) => until(async () => (await p.page.locator(s).count()) > 0, ms), wait = (ms) => new Promise((r) => setTimeout(r, ms))
const [A, M, V] = await Promise.all([person('anna'), person('marco'), person('sofia', { guest: true })])
let token
try {
	;({ token } = await api(A, 'POST', '/rooms', { name: 'Town evening', kind: 'space', members: ['marco'], guests: true, cast: true, points: [{ title: 'Playground', minutes: 10 }] }))
	const state = () => api(A, 'GET', '/r/' + token + '/state')
	await M.page.setViewportSize({ width: 390, height: 844 }); await V.page.setViewportSize({ width: 390, height: 844 })
	if (!(await state()).points.length) await api(A, 'POST', `/r/${token}/points`, { title: 'Playground', minutes: 10 })
	const point = (await state()).points[0].id
	// Marco has no camera today.
	await M.page.addInitScript(() => { const g = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices); navigator.mediaDevices.getUserMedia = (c) => (c.video ? Promise.reject(new DOMException('none', 'NotFoundError')) : g(c)) })
	await M.app('/r/' + token); await has(M, '.rtv-ib.only-s'); await M.page.click('.rtv-ib.only-s')
	await M.page.locator('.rtv-extra > summary').first().click(); await has(M, '.rtv-leave'); await M.page.locator('.rtv-leave').first().scrollIntoViewIfNeeded(); await M.page.screenshot({ path: `${dir}/cp-1-topic.png` }); await M.page.locator('.rtv-leave').first().click()
	ok('without a camera the voice is enough', await has(M, '.rtv-studio .blind')); await M.page.click('.rtv-studio .go'); await has(M, '.rtv-studio .on'); await wait(20000); await M.page.screenshot({ path: `${dir}/cp-2-voice.png` }); await M.page.click('.rtv-studio .stop'); await has(M, '.rtv-studio.look'); await M.page.click('.rtv-studio .go')
	const c = await until(async () => (await state()).chairs?.[0], 30000); ok('sent from the phone', !!c)
	await A.app('/r/' + token); await A.page.click('.rtv-room header .rtv-btn.go'); await A.page.click('.rtv-pre .rtv-btn.go'); await has(A, '.rtv-backstage')
	await V.app('/r/' + token); await V.page.fill('.rtv-gate input', 'Vera'); await V.page.click('.rtv-gate .rtv-btn.go'); await has(V, '.rtv-foyer')
	const film = () => V.page.evaluate((id) => window.__rtvConn.fetch('/chairs/' + id).then((r) => r.status, (e) => e.status), c.id)
	ok('the audience can not fetch it beforehand', await film() === 404)
	await api(A, 'POST', `/r/${token}/cast/live`); ok('on air', await has(V, '.rtv-stage.watch', 20000)); ok('still not', await film() === 404)
	await api(A, 'POST', `/r/${token}/points/${point}/go`); await has(A, '.rtv-offer'); await A.page.click('.rtv-offer .go')
	ok('the audience sees the chair speak', await until(() => V.page.evaluate(() => { const v = document.querySelector('.rtv-speaks video'); return v?.currentTime > 0.4 }))); await V.page.screenshot({ path: `${dir}/cp-3-watch.png` })
	await V.page.reload(); await V.page.click('.rtv-gate .rtv-btn.go'); ok('whoever comes in the middle joins in', await until(() => V.page.evaluate(() => { const v = document.querySelector('.rtv-speaks video'); return v?.currentTime > 2.5 }), 12000))
	ok('the buttons stay within reach', await A.page.evaluate(() => { const b = document.querySelector('.rtv-stage > footer button').getBoundingClientRect(); return !!document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('footer') }))
	await A.page.locator('.rtv-speaks > .rtv-btn').click(); ok('stopped for everybody', await until(async () => !(await V.page.locator('.rtv-speaks').count()))); ok('nobody in the audience is asked to answer', !(await V.page.locator('.rtv-offer').count()))
} catch (e) { bad++; console.log('FAIL', e.message.slice(0, 600)); await Promise.all([A, M, V].map((p, i) => p.page.screenshot({ path: `${dir}/cp-fail-${i}.png` }).catch(() => {}))) }
if (token) await api(A, 'DELETE', '/r/' + token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M, V].map((p) => p.close()))
