// How quickly things answer on a slow device: milliseconds from the touch to the next picture. node tests/e2e/feel.mjs
import { execFileSync } from 'node:child_process'
import { api, person } from './lib.mjs'
const sql = (q) => execFileSync('docker', ['exec', 'nc-roundtable-db', 'psql', '-U', 'nc', '-d', 'nc', '-Atc', q], { encoding: 'utf8' }).trim(), wait = (ms) => new Promise((r) => setTimeout(r, ms)), has = (p, q) => p.page.locator(q).first().waitFor({ timeout: 15000 }).then(() => true)
const enter = async (p, tk) => { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').waitFor(); await p.page.getByRole('button', { name: 'Microphone' }).click(); await p.page.locator('.rtv-pre .go').click(); await has(p, '.rtv-stage') }
const A = await person('anna'), P = A.page, R = {}, mk = async (name, n) => { const tk = (await api(A, 'POST', '/rooms', { kind: 'space', name, members: ['marco'], points: [{ title: 'Budget', minutes: 10 }, { title: 'Date', minutes: 5 }] })).token, id = sql(`select id from oc_rtv_rooms where token='${tk}'`), m = await api(A, 'POST', `/r/${tk}/messages`, { body: 'First *line* with https://example.org/page and more words' }), cols = sql("select string_agg(column_name, ',') from information_schema.columns where table_name = 'oc_rtv_messages' and column_name not in ('id','body','actor')"); sql(`insert into oc_rtv_messages (body, actor, ${cols}) select 'Line ' || g || ' with a few more words, *some* of them bold and a link https://example.org/' || g, case when g % 3 = 0 then 'anna' else 'marco' end, ${cols} from oc_rtv_messages, generate_series(1, ${n}) g where id = ${m.id}`); return tk }
const one = await mk('Long talk', 400), two = await mk('Other talk', 200), cdp = await A.ctx.newCDPSession(P), slow = (rate) => cdp.send('Emulation.setCPUThrottlingRate', { rate })
await P.addInitScript(() => { window.__ev = []; new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__ev.push([e.name, Math.round(e.duration), Math.round(e.processingEnd - e.processingStart)]))).observe({ type: 'event', durationThreshold: 16, buffered: true }) })
const feel = async (name, act, n = 1) => { await P.evaluate(() => { window.__ev.length = 0; window.__lt = 0; window.__lo?.disconnect(); window.__lo = new PerformanceObserver((l) => l.getEntries().forEach((e) => { window.__lt += e.duration })); window.__lo.observe({ type: 'longtask' }) }); await act(); await wait(700); const r = await P.evaluate(() => ({ worst: Math.max(0, ...window.__ev.map((e) => e[1])), long: Math.round(window.__lt) })); R[name] = r.worst + ' ms, busy ' + Math.round(r.long / n) + ' ms' }
await A.app('/chat/' + one); await has(A, '.rtv-chat article'); await wait(1500); await slow(4)
await feel('typing, each letter', () => P.locator('.rtv-chat textarea').pressSequentially('A sentence of some length', { delay: 60 }), 25)
await feel('sending', () => P.locator('.rtv-chat textarea').press('Enter'))
await feel('message menu', async () => { const m = P.locator('.rtv-chat .main article').last(); await m.hover(); await m.getByRole('button', { name: 'More', exact: true }).click() }); await P.keyboard.press('Escape')
await feel('other conversation', async () => { await P.locator('.rtv-list li', { hasText: 'Other talk' }).locator('button').first().click(); await P.locator('header', { hasText: 'Other talk' }).first().waitFor() })
await feel('and back', async () => { await P.locator('.rtv-list li', { hasText: 'Long talk' }).locator('button').first().click(); await wait(400) })
await feel('somebody writes', async () => { sql(`update oc_rtv_rooms set rev = rev + 1 where token = '${one}'`); await wait(6000) })
await feel('quiet, ten seconds', () => wait(10000), 10)
await slow(1); await enter(A, one); await wait(5000); await slow(4)
await feel('call: tools', async () => { await P.locator('.rtv-stage > footer').getByRole('button', { name: 'More', exact: true }).click(); await has(A, '.rtv-more') }); await P.keyboard.press('Escape')
await feel('call: chat panel', async () => { await P.locator('.rtv-stage > footer').getByRole('button', { name: /Chat/ }).first().click(); await has(A, '.rtv-panel') })
await feel('call: typing', () => P.locator('.rtv-panel textarea').first().pressSequentially('Hello everybody here', { delay: 60 }), 20)
await feel('call: hand', () => P.locator('.rtv-stage > footer').getByRole('button', { name: /hand/i }).first().click())
await feel('call: quiet, ten seconds', () => wait(10000), 10)
console.log(JSON.stringify(R, null, 1)); await slow(1); await api(A, 'DELETE', '/r/' + one); await api(A, 'DELETE', '/r/' + two); await A.close()
