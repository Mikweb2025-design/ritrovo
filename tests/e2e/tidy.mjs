// Quick fingers, messages above dialogs, a link taken back out of a saved event. node tests/e2e/tidy.mjs <dir>
import { execFileSync } from 'node:child_process'
import { api, person, problems } from './lib.mjs'
const sql = (q) => execFileSync('docker', ['exec', 'nc-roundtable-db', 'psql', '-U', 'nc', '-d', 'nc', '-Atc', q], { encoding: 'utf8' }).trim(), wait = (ms) => new Promise((r) => setTimeout(r, ms))
let bad = 0; const ok = (n, x, more = '') => { console.log(x ? 'ok   ' : 'FAIL ', n, x ? '' : more); if (!x) bad++ }
const A = await person('anna'), P = A.page, dir = process.argv[2]
const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Tidy', kind: 'space', members: [] })
await A.app('/r/' + tk); await P.getByRole('tab', { name: 'People' }).click(); const box = P.locator('.rtv-members .addp input'); await box.waitFor()
// The answer for "m" is slow, Enter comes before the one for "marco".
await P.route('**/people?q=*', async (r) => { const q = new URL(r.request().url()).searchParams.get('q'); await wait(q === 'marco' ? 500 : 900); await r.continue() })
await box.click(); await box.pressSequentially('s', { delay: 10 }); await wait(250); await box.fill('marco'); await box.press('Enter')
await P.locator('.rtv-members .addp .chip').waitFor({ timeout: 6000 }).catch(() => {}); await wait(900)
const chips = await P.locator('.rtv-members .addp .chip').allInnerTexts(); ok('Enter before the answer takes the right person', chips.length === 1 && /marco/i.test(chips[0]), JSON.stringify(chips)); await P.unroute('**/people?q=*')
await box.fill('so'); await P.locator('#rtv-hits li').first().waitFor(); ok('the chosen name is announced', await box.evaluate((e) => !!e.getAttribute('aria-activedescendant') && !!document.getElementById(e.getAttribute('aria-activedescendant')))); await box.fill('')
// A message while a dialog is open.
await A.app('/'); await P.getByRole('button', { name: /^(Plan|New|New meeting.*|Plan a meeting.*)$/ }).first().click(); await P.locator('dialog[open]').waitFor()
await P.route('**/api/rooms', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 400, contentType: 'application/json', body: '{"error":"bad_time"}' }) : r.continue()))
const name = P.locator('dialog[open] input').first(); await name.fill('Too late'); await P.locator('dialog[open] form button[type=submit], dialog[open] .rtv-btn.go').last().click()
const toast = P.locator('.rtv-toasts p').first(); await toast.waitFor({ timeout: 5000 }).catch(() => {}); await wait(200)
// What lies outside a dialog can not be touched, so ask the order of the layers: open as a popover, and opened after the dialog.
ok('an error lies above the dialog', await P.evaluate(() => document.querySelector('.rtv-toasts').matches(':popover-open')) && (await toast.boundingBox())?.width > 40); await P.screenshot({ path: dir + '/tidy-toast.png' })
ok('and is heard inside it', await P.locator('dialog[open] .rtv-heard').count() === 1); await wait(4600); ok('and goes again', await P.locator('.rtv-toasts p').count() === 0 && !await P.locator('.rtv-toasts').evaluate((e) => e.matches(':popover-open'))); await P.unroute('**/api/rooms')
// The calendar takes its link back.
const draft = await api(A, 'POST', '/rooms', { name: 'Draft', kind: 'meeting', startsAt: Math.floor(Date.now() / 1000) + 7200, minutes: 30, draft: true }), n = (t) => sql(`select count(*) from oc_rtv_rooms where token='${t}'`)
if (sql(`select cal_uri from oc_rtv_rooms where token='${draft.token}'`) !== '*') sql(`update oc_rtv_rooms set cal_uri='*' where token='${draft.token}'`)
sql(`update oc_rtv_rooms set cal_uri='mail' where token='${draft.token}'`); await api(A, 'DELETE', `/r/${draft.token}?draft=1`); ok('a saved meeting stays when only the link is removed', n(draft.token) === '1')
sql(`update oc_rtv_rooms set cal_uri='*' where token='${draft.token}'`); await api(A, 'DELETE', `/r/${draft.token}?draft=1`); ok('one that was never saved goes', n(draft.token) === '0')
// Alone in a call: one's own words can be heard again, too.
await A.app('/r/' + tk); await P.locator('.rtv-room .acts .go').click(); await P.locator('.rtv-pre .go').click(); await P.waitForSelector('.rtv-stage'); await wait(6000); await P.keyboard.press('r'); await P.locator('.rtv-again').waitFor(); await wait(900)
ok('alone: what one said oneself plays again', await P.evaluate(() => { const a = document.querySelector('.rtv-again audio'); return !!a && a.currentTime > 0.3 && !a.paused }), await P.locator('.rtv-again').innerText()); await P.getByRole('button', { name: 'Back to now' }).click().catch(() => {}); ok('and is gone at one touch', await P.locator('.rtv-again').count() === 0)
ok('no style rule leaks into other parts: a ring is only styled where it belongs', await P.evaluate(() => [...document.styleSheets].filter((x) => /roundtable/.test(x.href ?? '')).flatMap((x) => [...x.cssRules]).filter((r) => r.selectorText?.split(',').some((q) => /^\s*\.ring\b/.test(q))).length === 0))
await api(A, 'DELETE', '/r/' + tk); const p = [...new Set(problems)].filter((x) => !/status of 400/.test(x)); ok('no errors in the browser', p.length === 0, JSON.stringify(p)); console.log('FAILED', bad); await A.close()
