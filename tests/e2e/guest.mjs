// People without an account must see the same stage as everybody else.
import { api, person, problems, URL_ } from './lib.mjs'
let bad = 0; const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', what, more) }
const [A, G] = await Promise.all([person('anna'), person('marco', { guest: true })]), { token } = await api(A, 'POST', '/rooms', { name: 'Open door', kind: 'space', guests: true, members: [], points: [] })
await A.app('/r/' + token)
await G.page.goto(`${URL_}/index.php/apps/roundtable/r/${token}`); await G.page.locator('input:visible').first().fill('Guest'); await G.page.keyboard.press('Enter')
for (const p of [A, G]) { await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
await Promise.all([A, G].map((p) => p.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 2))); await G.page.waitForTimeout(2500)
const box = (p) => p.page.evaluate(() => { const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round) }; return { bar: r('.rtv-stage > footer'), room: r('.rtv-stage > .room') } })
const a = await box(A), g = await box(G)
ok('the bar stands below the pictures', g.room[1] + g.room[3] <= g.bar[1], JSON.stringify(g))
ok('and in the middle', Math.abs(g.bar[0] * 2 + g.bar[2] - 1440) < 4)
ok('the pictures have as much room as for members', Math.abs(a.room[3] - g.room[3]) < 4, JSON.stringify(a))
await G.page.screenshot({ path: process.argv[2] + '/99-guest.png' })
await api(A, 'DELETE', '/r/' + token).catch(() => {}); await Promise.all([A, G].map((p) => p.close()))
console.log('problems', problems, 'FAILED', bad); process.exit(bad ? 1 : 0)
