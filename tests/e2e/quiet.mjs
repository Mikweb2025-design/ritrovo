// Whispering, quiet signs, listening again, the constellation. node tests/e2e/quiet.mjs <dir>
import { api, person, problems } from './lib.mjs'
const out = process.argv[2]; let bad = 0
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)); if (!v) bad++ }
const [A, M, S] = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x)))
const all = [A, M, S], shot = (p, n) => p.page.screenshot({ path: `${out}/${n}.png` })
let r
/** Loudest moment of what arrives from somebody, measured on the received track itself. */
const hears = (p, sel, ms = 2500) => p.page.evaluate(async ([sel, ms]) => { const el = document.querySelector(sel), tr = el?.srcObject?.getAudioTracks()[0]; if (!tr) return -1; const c = new AudioContext(), s = c.createMediaStreamSource(new MediaStream([tr])), a = c.createAnalyser(); a.fftSize = 2048; s.connect(a); const b = new Float32Array(2048); let m = 0; for (const t = Date.now(); Date.now() - t < ms;) { a.getFloatTimeDomainData(b); for (const v of b) m = Math.max(m, Math.abs(v)); await new Promise((r) => setTimeout(r, 30)) } c.close(); return +m.toFixed(3) }, [sel, ms])
const tile = (n) => `.rtv-tile[data-name^="${n}" i]`
try {
	await A.app(); r = await api(A, 'POST', '/rooms', { name: 'Quiet corner', kind: 'space', members: ['marco', 'sofia'] })
	for (const p of all) { await p.app('/r/' + r.token); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .xl').click(); await p.page.waitForSelector('.rtv-stage') }
	for (const p of all) await p.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 3 && !document.querySelector('.rtv-tile .link'), null, { timeout: 25000 })
	await S.page.waitForTimeout(4000)
	const before = await Promise.all([hears(M, tile('anna') + ' video'), hears(S, tile('anna') + ' video')]); ok('everybody hears Anna at first', before.every((v) => v > 0.03), before)

	await A.page.locator(tile('marco')).hover(); const t0 = Date.now(); await A.page.locator(tile('marco') + ' .wb').click()
	await A.page.locator('.rtv-whisper', { hasText: 'Only Marco hears you' }).waitFor(); await M.page.locator('.rtv-whisper', { hasText: 'Anna whispers to you' }).waitFor({ timeout: 12000 })
	await M.page.waitForFunction(() => document.querySelector('.rtv-whisper audio')?.srcObject?.getAudioTracks().length && !/Connecting/.test(document.querySelector('.rtv-whisper').textContent), null, { timeout: 15000 }); console.log('     line stands after', Date.now() - t0, 'ms')
	await A.page.waitForTimeout(800)
	const [ear, room, room2] = await Promise.all([hears(M, '.rtv-whisper audio', 4000), hears(S, tile('anna') + ' video', 4000), hears(M, tile('anna') + ' video', 4000)])
	ok('Marco hears the whisper', ear > 0.03, ear); ok('the room hears nothing of it', room < 0.004 && room2 < 0.004, [room, room2])
	ok('the room sees that she whispers, not with whom', await S.page.locator(tile('anna') + ' .wh').isVisible() && !await S.page.locator('.rtv-whisper').count())
	await A.page.keyboard.press('m'); await A.page.waitForTimeout(600); ok('M does not open the microphone by mistake', await hears(S, tile('anna') + ' video', 2500) < 0.004)
	await M.page.getByRole('button', { name: 'Answer quietly' }).click(); await A.page.waitForTimeout(1200); await shot(A, 'q1-whisper'); await shot(M, 'q2-whisper')
	const [back, mr] = await Promise.all([hears(A, '.rtv-whisper audio', 4000), hears(S, tile('marco') + ' video', 4000)]); ok('Marco answers quietly', back > 0.03 && mr < 0.004, [back, mr])
	await S.page.locator(tile('marco')).hover(); await S.page.locator(tile('marco') + ' .wb').click(); await S.page.locator('.over .bad', { hasText: 'whispering with somebody else' }).waitFor({ timeout: 9000 }); ok('a third one can not get in', !await S.page.locator('.rtv-whisper').count())
	await A.page.getByRole('button', { name: 'Back to everyone' }).click(); await M.page.locator('.rtv-whisper').waitFor({ state: 'detached', timeout: 9000 })
	await M.page.waitForTimeout(500); ok('whoever did not end it stays silent and is told so', await hears(S, tile('marco') + ' video', 3000) < 0.004 && await M.page.getByText('The whisper is over').isVisible()); await M.page.keyboard.press('m'); await S.page.waitForTimeout(1500)
	const after = await Promise.all([hears(S, tile('anna') + ' video', 4000), hears(S, tile('marco') + ' video', 4000)]); ok('afterwards everybody hears both again', after.every((v) => v > 0.03), after)

	await A.page.keyboard.press('r'); await A.page.locator('.rtv-again .wave').waitFor(); await A.page.waitForTimeout(1600)
	const a1 = await A.page.evaluate(() => { const a = document.querySelector('.rtv-again audio'); return { t: a.currentTime, d: a.duration, paused: a.paused, vol: [...document.querySelectorAll('.rtv-stage video')].map((v) => v.volume), loud: [...document.querySelectorAll('.rtv-again .wave i')].filter((i) => +i.style.getPropertyValue('--h') > 0.2).length } })
	await shot(A, 'q3-again'); ok('the last seconds play again, the call is quieter', a1.d > 8 && !a1.paused && a1.vol.every((v) => v < 0.2) && a1.loud > 10, a1)
	await A.page.getByRole('button', { name: 'Back to now' }).click(); await A.page.waitForTimeout(200); ok('and the call is as loud as before', (await A.page.evaluate(() => [...document.querySelectorAll('.rtv-stage video')].map((v) => v.volume))).every((v) => v === 1))

	for (const p of [M, S]) { await p.page.getByRole('button', { name: 'React' }).first().click(); await p.page.getByRole('button', { name: 'Slower, please' }).click() }
	await A.page.locator('.rtv-pulse', { hasText: '2' }).waitFor({ timeout: 5000 }); const tx = await A.page.locator('.rtv-pulse').innerText(); ok('quiet signs are counted without names', /Slower/.test(tx) && !/marco|sofia/i.test(tx), tx.replace(/\n/g, ' ')); await shot(A, 'q4-signs')

	for (const p of [A, M]) await p.page.getByRole('radio', { name: 'Constellation' }).click()
	await A.page.waitForTimeout(6000); await shot(A, 'q5-stars')
	const over = await A.page.evaluate(() => { const b = [...document.querySelectorAll('.rtv-stage .slot')].map((x) => x.getBoundingClientRect()).map((x) => [x.left + x.width / 2, x.top + x.height / 2, x.width / 2]); return b.some((p, i) => b.slice(i + 1).some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < p[2] + q[2] - 2)) || b.some((p) => p[2] < 40) }); ok('nobody covers anybody', !over)
	await A.page.getByRole('radio', { name: 'Everyone' }).click()
	await S.page.locator(tile('anna')).hover(); await S.page.locator(tile('anna') + ' .wb').click(); await A.page.locator('.rtv-whisper').waitFor({ timeout: 9000 }); await S.page.locator('footer .hang').click()
	await A.page.locator('.rtv-whisper').waitFor({ state: 'detached', timeout: 9000 }); ok('leaving ends a whisper', true)
} catch (e) { ok(String(e.message).split('\n').slice(0, 3).join(' '), false); for (const p of all) await shot(p, 'qfail-' + p.id).catch(() => {}) }
if (r) await api(A, 'DELETE', '/r/' + r.token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad)
await Promise.all(all.map((p) => p.close()))
