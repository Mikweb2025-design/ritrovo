// Four people move to the same place together; everybody's picture must keep running for everybody. node tests/e2e/place.mjs <dir>
import { api, person, problems } from './lib.mjs'
const names = (process.env.WHO ?? 'anna,marco,sofia,jonas').split(','), all = await Promise.all(names.map((n) => person(n))), [A, ...rest] = all; let bad = 0
const { token } = await api(A, 'POST', '/rooms', { name: 'Place', kind: 'space', members: names.slice(1), points: [] })
const frames = (p) => p.page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.rtv-stage .rtv-tile')].map((t) => [t.querySelector('video').classList.contains('mirror') ? 'me' : t.dataset.name, t.querySelector('video').getVideoPlaybackQuality().totalVideoFrames])))
const check = async (what) => { const a = await Promise.all(all.map(frames)); await A.page.waitForTimeout(3000); const b = await Promise.all(all.map(frames)); const d = b.map((x, i) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, v - (a[i][k] ?? 0)]))), ok = d.every((x) => Object.keys(x).length === names.length && Object.values(x).every((v) => v > 8)); if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', what, JSON.stringify(d)) }
await Promise.all(all.map(async (p) => { await p.page.evaluate((m) => { localStorage.removeItem('roundtable.look');  }, process.env.MODE ?? ''); await p.app('/r/' + token); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }))
await A.page.waitForFunction((n) => document.querySelectorAll('.rtv-tile').length === n && !document.querySelector('.rtv-stage .link'), names.length, { timeout: 25000 })
await A.page.waitForTimeout(1500); await check('own rooms')
if (process.env.FILTER) { for (const p of all) { await p.page.keyboard.press('b'); await p.page.getByRole('radio', { name: process.env.FILTER, exact: true }).click() } }
else { await A.page.keyboard.press('b'); await A.page.getByRole('radio', { name: 'Northern lights', exact: true }).click(); await A.page.getByRole('button', { name: 'Invite everyone to this place' }).click()
for (const p of rest) await p.page.getByRole('button', { name: 'Come along' }).click() }
for (let k = 0; k < +(process.env.LONG ?? 1); k++) { await A.page.waitForTimeout(5000); await check('all in the same place') }
console.log(await A.page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); return g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL) }))
await A.page.screenshot({ path: process.argv[2] + '/98-place.png' }).catch(() => console.log('no picture'))
await api(A, 'DELETE', '/r/' + token).catch(() => {}); console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all(all.map((p) => p.close()))
