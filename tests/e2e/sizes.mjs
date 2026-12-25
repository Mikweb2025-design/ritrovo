// Several people through the media server: does everybody get the picture size that fits, and does the line rest when nobody looks? node tests/e2e/sizes.mjs <dir>
import { api, person, problems, URL_ } from './lib.mjs'
const D = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0
const check = (ok, what, more = '') => { console.log(ok ? 'ok  ' : 'FAIL', what, more); if (!ok) bad++ }
const N = +(process.env.N ?? 4), ids = ['anna', 'marco', 'sofia', 'jonas', 'anna2', 'marco2', 'sofia2', 'jonas2'].slice(0, N)
const P = await Promise.all(ids.map((id, i) => person(id, { guest: i > 0, w: 1280, h: 800 })))
const [A] = P
const { token } = await api(A, 'POST', '/rooms', { name: 'Sizes', kind: 'space', guests: true, members: [] })
await api(A, 'PUT', '/r/' + token, { lobby: false }).catch(() => {})
/** What arrives: bits a second of picture and sound, and the size of every picture. */
const flow = (p) => p.page.evaluate(async () => {
	const T = window.__rtvCall.transport, get = async () => { const o = { bytes: 0, voice: 0, h: [] }; for (const x of [...(T.subs?.values() ?? [])]) for (const s of (await x.pc.getStats()).values()) if (s.type === 'inbound-rtp') { if (s.kind === 'video') { o.bytes += s.bytesReceived; o.h.push(s.frameHeight ?? 0) } else o.voice += s.bytesReceived } return o }
	const a = await get(); await new Promise((r) => setTimeout(r, 3000)); const b = await get(); return { kind: T.kind, kbit: Math.round((b.bytes - a.bytes) * 8 / 3000), voice: Math.round((b.voice - a.voice) * 8 / 3000), h: b.h }
})
try {
	await Promise.all(P.map(async ({ page: p }, i) => {
		await p.goto(`${URL_}/index.php/apps/roundtable/r/${token}`, { waitUntil: 'domcontentloaded', timeout: 25000 })
		if (i) { await p.getByLabel('Your name').fill('Guest ' + i); await p.keyboard.press('Enter') }
		await p.waitForSelector('.rtv-room, .rtv-pre'); if (!await p.locator('.rtv-pre').count()) await p.locator('.rtv-room .acts .go').first().click()
		await p.locator('.rtv-pre .go').click(); await p.waitForSelector('.rtv-stage')
	}))
	await A.page.waitForFunction((n) => [...document.querySelectorAll('.rtv-stage video')].filter((v) => v.videoWidth > 0 && v.currentTime > 0).length >= n, N, { timeout: 40000 })
	await sleep(4500)
	const grid = await flow(A); check(grid.kind === 'server', 'through the media server', JSON.stringify(grid))
	const out = await A.page.evaluate(async () => [...(await window.__rtvCall.transport.pubs.get('video').pc.getStats()).values()].filter((s) => s.type === 'outbound-rtp' && s.kind === 'video').map((s) => [s.rid, s.active, s.frameWidth, s.frameHeight, s.framesPerSecond]))
	console.log('sends', JSON.stringify(out)); check(out.length === 3 && out.every((x) => x[1]), 'three sizes leave')
	await A.page.setViewportSize({ width: 480, height: 420 }); await sleep(5500)
	const small = await flow(A); check(small.kbit < grid.kbit * 0.6 && small.kbit > 0, 'a small window needs a small line', JSON.stringify(small))
	await A.page.setViewportSize({ width: 1280, height: 800 }); await sleep(4500)
	const again = await flow(A); check(Math.max(...again.h) >= Math.max(...grid.h), 'large again', JSON.stringify(again)); if (D) await A.page.screenshot({ path: `${D}/sizes.png` })
	await A.page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')) }); await sleep(4500)
	const away = await flow(A); check(away.kbit < 5 && away.voice > 8, 'nobody looks: only the voices come', JSON.stringify(away))
	const frames = () => A.page.evaluate(async () => { const o = []; for (const [id, x] of window.__rtvCall.transport.subs) for (const s of (await x.pc.getStats()).values()) if (s.type === 'inbound-rtp' && s.kind === 'video') o.push(s.framesDecoded); return o })
	const was = await frames(); await A.page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')) }); const t0 = Date.now()
	while (Date.now() - t0 < 9000 && (await frames()).some((x, i) => x <= was[i])) await sleep(60)
	check(Date.now() - t0 < 2500, 'pictures are back', Date.now() - t0 + ' ms')
	for (const x of P.slice(2)) await x.page.locator('.rtv-round-b.hang').click(); await sleep(4500)
	const two = await flow(A); check(two.kbit > 100, 'two people: the full picture', JSON.stringify(two))
	await P[1].page.keyboard.press('v'); await sleep(1500); const subs = () => A.page.evaluate(() => [...window.__rtvCall.transport.subs.values()].map((x) => x.streamId).join()), was2 = await subs(); await A.page.evaluate(() => { window.__rtvCall.recorder = {} }); await sleep(12000)
	check(await subs() === was2 && (await flow(A)).voice > 5, 'camera off while recording: the voice is left alone'); await A.page.evaluate(() => { window.__rtvCall.recorder = null })
} catch (e) { check(false, 'ran through', e.message.slice(0, 300)); if (D) await A.page.screenshot({ path: `${D}/sizes-fail.png` }) }
await api(A, 'DELETE', '/r/' + token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all(P.map((p) => p.close()))
