// Sounds of a call: raised hand, coming and going, a message, and switched off. node tests/e2e/cues.mjs <dir>
import { api, person, problems, tool } from './lib.mjs'
const out = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x) }
const A = await person('anna'), M = await person('marco'), F = await person('sofia')
await A.app(); const { token } = await api(A, 'POST', '/rooms', { name: 'Sounds', kind: 'meeting', members: ['marco', 'sofia'] })
const enter = async (p) => { await p.app('/r/' + token); const pre = p.page.locator('.rtv-pre .go'); if (!await pre.waitFor({ timeout: 3500 }).then(() => 1, () => 0)) { await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await pre.waitFor() } await pre.click(); await p.page.waitForSelector('.rtv-stage'); await p.page.evaluate(() => { window.heard = []; document.addEventListener('roundtable:cue', (e) => window.heard.push(e.detail)) }) }
const heard = (p, what, ms = 7000) => p.page.waitForFunction((w) => window.heard.includes(w), what, { timeout: ms }).then(() => true, () => false), forget = () => Promise.all([A, M].map((p) => p.page.evaluate(() => { window.heard = [] })))
try {
	await enter(A); await enter(M); ok('Anna hears that Marco comes', await heard(A, 'come')); await sleep(1500); await forget()
	const h = Date.now(); await M.page.keyboard.press('h'); ok('Anna hears the raised hand', await heard(A, 'hand'), Date.now() - h + ' ms'); ok('and reads who it is', await A.page.getByText('Marco raises a hand').first().waitFor({ timeout: 3000 }).then(() => 1, () => 0)); ok('Marco hears himself knock', await heard(M, 'hand')); await A.page.screenshot({ path: out + '/cue-hand.png' })
	await sleep(1200); await forget(); await M.page.keyboard.press('h'); await sleep(2500); ok('taking it down is silent', !(await A.page.evaluate(() => window.heard)).length)
	await enter(F); ok('Sofia comes', await heard(A, 'come')); await forget(); await F.page.locator('.rtv-stage footer .off, .rtv-stage footer [aria-label*="eave"]').first().click(); await F.page.locator('.rtv-stage').waitFor({ state: 'detached', timeout: 6000 }).catch(() => {}); ok('Sofia goes', await heard(A, 'go', 12000)); await forget()
	await api(M, 'POST', `/r/${token}/messages`, { body: 'Hello', key: 'k' + Date.now() }); ok('a message', await heard(A, 'note'))
	await sleep(1200); await tool(A, 'Switch the sounds off'); await forget(); await M.page.keyboard.press('h'); ok('off for Anna: read, not heard', await A.page.getByText('Marco raises a hand').first().waitFor({ timeout: 7000 }).then(() => 1, () => 0) && !(await A.page.evaluate(() => window.heard)).length); ok('Marco still hears it', await heard(M, 'hand'))
} catch (e) { bad++; console.log('FAIL', String(e.message).split('\n').slice(0, 3).join(' | ')); await A.page.screenshot({ path: out + '/cues-fail.png' }) }
await api(A, 'POST', `/r/${token}/call/end`).catch(() => {}); await api(A, 'DELETE', '/r/' + token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M, F].map((p) => p.close()))
