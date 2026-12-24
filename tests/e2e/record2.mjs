// What lies on the table is in the film too, and what is meant for few is not. By hand. node tests/e2e/record2.mjs <folder>
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { api, person, problems, tool, URL_ } from './lib.mjs'
const dir = process.argv[2] ?? '.'; mkdirSync(dir, { recursive: true })
let bad = 0; const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', what, more) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), at = (p) => p.page.evaluate(() => { const c = window.__rtvCall; return c.conn.now() - c.recorder.startedAt })
const loud = (f, x, s) => +(execFileSync('sh', ['-c', `ffmpeg -hide_banner -ss ${x} -t ${s} -i '${f}' -vn -af volumedetect -f null - 2>&1`], { encoding: 'utf8' }).match(/mean_volume: (-?[\d.]+)/)?.[1] ?? -99)
const grey = (f, x) => execFileSync('ffmpeg', ['-v', 'error', '-ss', String(x), '-i', f, '-frames:v', '1', '-vf', 'scale=64:36,format=gray', '-f', 'rawvideo', '-']), differ = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length
const [A, M] = await Promise.all([person('anna'), person('marco')]), { token } = await api(A, 'POST', '/rooms', { name: 'Garden party', kind: 'space', members: ['marco'], points: [] })
for (const p of [A, M]) p.page.setDefaultTimeout(30000) // other things may run on this machine
for (const p of [A, M]) { await p.app('/r/' + token); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click({ timeout: 25000 }); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage', { timeout: 20000 }) }
await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 2, null, { timeout: 20000 }); await wait(2000)
ok('nothing is recorded unless the room wants it', await A.page.evaluate(() => !window.__rtvCall.recorder && !document.querySelector('.rtv-tape')))
await tool(A.page, 'Record to my files'); await A.page.waitForFunction(() => window.__rtvCall.recorder); ok('marco sees it', await M.page.locator('.rtv-tape.on').waitFor({ timeout: 8000 }).then(() => true, () => false)); await wait(6000)
// the board and a vote
await tool(M.page, 'Board'); const area = await M.page.locator('.rtv-board .area').boundingBox(), m = M.page.mouse
const X = (x) => area.x + area.width * x, Y = (y) => area.y + area.height * y
for (let k = 0; k < 3; k++) { await m.move(X(.2 + k * .2), Y(.3)); await m.down(); for (let i = 0; i <= 24; i++) await m.move(X(.2 + k * .2 + .07 * Math.sin(i / 24 * 6.28)), Y(.4 - .1 * Math.cos(i / 24 * 6.28))); await m.up() }
await wait(1500); const board = await at(A)
await tool(A.page, 'Poll'); const f = A.page.locator('.rtv-poll input:not([type=checkbox])'); await f.nth(0).fill('Where do we meet?'); await f.nth(1).fill('In the garden'); await f.nth(2).fill('In the hall'); await A.page.locator('.rtv-poll .go').first().click(); await wait(1500)
await M.page.locator('.rtv-board').getByRole('button', { name: /close/i }).first().click(); await M.page.locator('.rtv-poll').getByText('In the garden').click(); await wait(1200)
// words: this server has no speech recognition, so they are put in as they would arrive
await A.page.evaluate(() => { const c = window.__rtvCall, s = c.conn.state; s.call.transcript = true; const o = c.conn.sessions.find((x) => x.sid !== c.conn.sid).sid; c.captions = [{ sid: o, n: 1, id: 1, body: 'If it stays dry we could put the long table under the apple tree and light the lanterns.', lang: 'en', end: true, at: c.conn.now() }] }); await wait(700); const vote = await at(A)
await A.page.evaluate(() => { window.__rtvCall.conn.state.call.transcript = false }); await wait(800)
// a whisper is for one
await M.page.evaluate(() => window.__rtvCall.startWhisper(window.__rtvCall.conn.sessions.find((s) => s.sid !== window.__rtvCall.conn.sid).sid)); await A.page.evaluate(() => window.__rtvCall.setMic(false)); await wait(1800); const quiet = await at(A); await wait(3500); await M.page.evaluate(() => window.__rtvCall.hangWhisper(true, true)); await A.page.evaluate(() => window.__rtvCall.setMic(true)); await wait(1500)
// a group is among itself
await api(A, 'POST', `/r/${token}/groups`, { count: 2, minutes: 5 }); await A.page.waitForFunction(() => window.__rtvCall.group > 0, null, { timeout: 15000 }); await wait(1200); const group = await at(A); await wait(4000)
await A.page.screenshot({ path: dir + '/h-stage.png' })
await A.page.evaluate(async (u) => fetch(u, { method: 'DELETE', headers: { requesttoken: OC.requestToken } }), `${URL_}/index.php/apps/roundtable/api/r/${token}/groups`); await A.page.waitForFunction(() => window.__rtvCall.group === 0, null, { timeout: 15000 }); await wait(5000)
const end = await at(A); await tool(A.page, 'Stop recording'); await A.page.waitForFunction(() => !window.__rtvCall.saving && !window.__rtvCall.recorder, null, { timeout: 30000 })
ok('the light goes out', await M.page.locator('.rtv-tape').waitFor({ state: 'detached', timeout: 8000 }).then(() => true, () => false))
const film = (await api(A, 'GET', `/r/${token}/state`)).messages.find((x) => x.meta?.call && x.kind === 'file'), name = dir + '/hand.webm'
writeFileSync(name, Buffer.from(await A.page.evaluate(async (u) => { const a = new Uint8Array(await (await fetch(u, { headers: { requesttoken: OC.requestToken } })).arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s) }, `${URL_}/index.php/apps/roundtable/api/r/${token}/files/${film.id}`), 'base64'))
const long = +execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', name]); ok('as long as it ran', Math.abs(long - end) < 2.5, `${long.toFixed(1)} of ${end.toFixed(1)}`)
const g = [5.5, board, vote, group + 2].map((x) => grey(name, x)); ok('the board is in it', differ(g[0], g[1]) > 20, differ(g[0], g[1]).toFixed(1)); ok('poll and words are in it', differ(g[1], g[2]) > 3, differ(g[1], g[2]).toFixed(1))
ok('the whisper is not', loud(name, quiet, 3) < -60, loud(name, quiet, 3)); ok('nor what a group says', loud(name, group, 3.5) < -60, loud(name, group, 3.5)); ok('then all are heard again', loud(name, long - 2.5, 2) > -50, loud(name, long - 2.5, 2))
;[['h-board', board], ['i-vote', vote], ['j-group', group + 2], ['k-again', long - 1]].forEach(([n, x]) => execFileSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(x), '-i', name, '-frames:v', '1', `${dir}/${n}.png`]))
await api(A, 'DELETE', '/r/' + token).catch(() => {}); if (problems.length) console.log('problems', [...new Set(problems)])
await Promise.all([A, M].map((x) => x.close())); console.log('FAILED', bad); process.exit(bad ? 1 : 0)
