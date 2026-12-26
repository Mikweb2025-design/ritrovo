// The guide inside the app: opens from the start page and from a call, every picture is there, search, both languages. node tests/e2e/guide.mjs <dir>
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { api, person, problems } from './lib.mjs'
const dir = process.argv[2], wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0
const ok = (n, x, more = '') => { if (!x) bad++; console.log(x ? 'ok  ' : 'FAIL', n, x ? '' : more) }
const book = JSON.parse(readFileSync(new URL('../../docs/guide/content.json', import.meta.url))), all = book.chapters.flatMap((c) => c.items)
const speak = (l) => { for (const k of ['lang', 'locale']) execFileSync('docker', ['exec', '-u', 'www-data', 'nc-roundtable', 'php', 'occ', 'user:setting', 'marco', 'core', k, l]) }
speak('de')
const [A, G] = await Promise.all([person('anna'), person('marco', { lang: 'de-DE', w: 390, h: 800 })]), P = A.page
await A.app(); await P.getByRole('button', { name: 'Guide', exact: true }).click(); await P.locator('.rtv-guide article').first().waitFor(); await wait(900); await P.screenshot({ path: `${dir}/gu1.png` })
ok('every function is in it', await P.locator('.rtv-guide article').count() === all.length)
const lost = await P.evaluate(async () => { const r = []; for (const i of document.querySelectorAll('.rtv-guide img')) { const x = await fetch(i.src); if (!x.ok || !/webp/.test(x.headers.get('content-type'))) r.push(i.src.split('/').slice(-2).join('/')) } return r }); ok('every picture is there', !lost.length, lost.join(' '))
await P.locator('.rtv-guide input[type=search]').fill('raven'); await wait(300); ok('one finds things', (await P.locator('.rtv-guide h4').allInnerTexts()).includes('The raven') || (await P.locator('.rtv-guide h4').allInnerTexts()).some((x) => /raven/i.test(x))); ok('and only those', await P.locator('.rtv-guide article').count() < 12)
await P.locator('.rtv-guide input[type=search]').fill('xyzzy'); ok('it says when there is nothing', await P.getByText('Nothing found.').isVisible()); await P.locator('.rtv-guide input[type=search]').fill('')
await P.getByRole('button', { name: 'Deutsch' }).click(); ok('in German, too', await P.locator('.rtv-guide h4', { hasText: 'Was war das?' }).count() === 1)
await P.locator('.rtv-guide .list summary').nth(1).click(); await P.locator('.rtv-guide .list button', { hasText: 'Barometer' }).click(); await wait(700); ok('a click leads there', await P.evaluate(() => { const e = document.querySelector('[data-g=barometer]').getBoundingClientRect(), t = document.querySelector('.rtv-guide .text').getBoundingClientRect(); return Math.abs(e.top - t.top) < 60 }))
await P.keyboard.press('Escape'); ok('Escape closes it', await P.locator('.rtv-guide').count() === 0)
const { token } = await api(A, 'POST', '/rooms', { name: 'Guide', kind: 'space' }); await A.app('/r/' + token); await P.locator('.rtv-room .acts .go').first().click(); await P.locator('.rtv-pre .go').click(); await P.waitForSelector('.rtv-stage'); await P.locator('.rtv-stage > footer').getByRole('button', { name: 'More', exact: true }).click(); await wait(400); await P.screenshot({ path: `${dir}/gu2.png` }); await P.locator('.rtv-more .guide').click(); await P.locator('.rtv-guide article').first().waitFor(); await wait(900); await P.screenshot({ path: `${dir}/gu3.png` })
ok('from a call, at the right place', await P.evaluate(() => { const e = document.querySelector('[data-g^=menu_]').getBoundingClientRect(); return e.top < innerHeight && !!document.querySelector('.rtv-stage') })); await api(A, 'DELETE', '/r/' + token)
await G.app(); await G.page.getByRole('button', { name: 'Anleitung', exact: true }).click(); await G.page.locator('.rtv-guide article').first().waitFor(); await wait(900); await G.page.screenshot({ path: `${dir}/gu4.png` }); ok('it fits a phone', await G.page.evaluate(() => { const d = document.querySelector('.rtv-modal'); return d.scrollWidth <= d.clientWidth + 1 && document.querySelector('.rtv-guide .text').clientHeight > 380 })); ok('and speaks German there', await G.page.locator('.rtv-guide h3', { hasText: 'Loslegen' }).count() === 1)
await A.close(); await G.close()
// Nextcloud keeps the language of the first visit; the other tests speak English.
speak('en_GB')
 console.log('problems', problems, 'FAILED', bad)
