// Pictures of the look, for judging by eye. node tests/e2e/looks.mjs <outdir>
import { api, person, problems } from './lib.mjs'
const out = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const [A, M, S] = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x)))
await A.app()
console.log(await A.page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true }); return g ? g.getParameter(g.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? g.RENDERER) : 'none' }))
const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Spring festival', kind: 'meeting', start: Math.floor(Date.now() / 1000) + 300, members: ['marco', 'sofia'], points: [{ title: 'Budget for the stage', minutes: 20 }, { title: 'Date', minutes: 10 }, { title: 'Name', minutes: 6 }, { title: 'Posters', minutes: 8 }, { title: 'Music', minutes: 14 }] })
const st = await api(A, 'GET', `/r/${tk}/state`), id = (n) => st.points.find((p) => p.title === n).id
await api(M, 'POST', `/r/${tk}/points/${id('Date')}/stance`, { stance: 'ok' }); await api(S, 'POST', `/r/${tk}/points/${id('Date')}/stance`, { stance: 'ok' }); console.log(JSON.stringify(await api(S, 'POST', `/r/${tk}/points/${id('Music')}/stance`, { stance: 'talk' })).slice(0, 80))
await A.app(); await A.page.waitForSelector('.rtv-hero'); await sleep(2500); await A.page.screenshot({ path: out + '/70-home.png' })
await A.app('/r/' + tk); await sleep(2500); await A.page.screenshot({ path: out + '/71-room.png' })
await api(A, 'POST', `/r/${tk}/points/${id('Date')}/stance`, { stance: 'ok' }); await A.page.waitForSelector('.rtv-b.gone', { timeout: 15000 }).catch(() => console.log('no melt')); await sleep(650); await A.page.screenshot({ path: out + '/72-melt.png' })
for (const p of [A, M, S]) { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); if (p === A) { await sleep(1500); await A.page.screenshot({ path: out + '/73-pre.png' }) } await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 3 && !document.querySelector('.rtv-stage .link'))
await A.page.locator('.rtv-rail li').first().locator('button').click(); await sleep(2500); await A.page.screenshot({ path: out + '/74-grid.png' })
await A.page.getByRole('radio', { name: 'Round table' }).click(); await sleep(2000); await A.page.screenshot({ path: out + '/75-table.png' })
await A.page.getByRole('radio', { name: 'Speaker' }).click(); await sleep(1500); await A.page.screenshot({ path: out + '/76-focus.png' })
await A.page.setViewportSize({ width: 390, height: 800 }); await A.page.getByRole('radio', { name: 'Round table' }).click(); await sleep(1500); await A.page.screenshot({ path: out + '/77-phone.png' }); await A.page.setViewportSize({ width: 1440, height: 900 })
console.log('fps', await A.page.evaluate(() => new Promise((ok) => { let n = 0; const t = performance.now(); const f = () => { n++; performance.now() - t < 2000 ? requestAnimationFrame(f) : ok(n / 2) }; requestAnimationFrame(f) })))
console.log('problems', [...new Set(problems)]); await Promise.all([A, M, S].map((x) => x.close()))
