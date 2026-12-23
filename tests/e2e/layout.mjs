// Buttons survive renders, and captions never push the room aside. node tests/e2e/layout.mjs <screenshot.png>
import { api, person } from './lib.mjs'
const [A, M] = await Promise.all(['anna', 'marco'].map((x) => person(x, { w: 1600, h: 900 })))
await A.app(); const { token } = await api(A, 'POST', '/rooms', { name: 'Caps', kind: 'space', members: ['marco'] })
for (const p of [A, M]) { await p.app('/r/' + token); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
await A.page.waitForTimeout(1500); const box = () => A.page.evaluate(() => ['.rtv-stage > header', '.rtv-stage > .room', '.rtv-stage > footer', '.rtv-panel'].map((q) => { const b = document.querySelector(q)?.getBoundingClientRect(); return b && [b.x, b.y, b.width, b.height].map(Math.round).join(',') }))
await A.page.evaluate(() => { window.B0 = document.querySelector('.rtv-stage footer button') }); await A.page.waitForTimeout(2500)
console.log('same button after renders', await A.page.evaluate(() => window.B0 === document.querySelector('.rtv-stage footer button')))
for (const l of ['Round table', 'Speaker', 'Everyone']) { await A.page.getByRole('radio', { name: l }).click(); const a = await box(); await A.page.evaluate(() => { const d = document.createElement('div'); d.className = 'rtv-caps'; d.id = 'X'; d.innerHTML = '<p>hello</p>'; document.querySelector('.rtv-stage').append(d) }); const b = await box(); await A.page.evaluate(() => document.querySelector('#X').remove()); console.log(l, 'bars stay:', [0, 2, 3].every((i) => a[i] === b[i]), a.join(' | ')) }
await A.page.getByRole('button', { name: 'Chat (C)' }).click(); await A.page.waitForTimeout(500); console.log('panel', (await box()).join(' | ')); await A.page.screenshot({ path: process.argv[2] })
await Promise.all([A, M].map((p) => p.close()))
