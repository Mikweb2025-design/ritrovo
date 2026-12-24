// The whole meeting on film: by itself, with everybody, safe when the recorder vanishes, and never in secret.
// node tests/e2e/record.mjs <folder for films and pictures>. ROUNDTABLE_BOX=<container> lets time pass quickly for what is cleaned up later.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { api, person, problems, tool, URL_ } from './lib.mjs'
const dir = process.argv[2] ?? '.', box = process.env.ROUNDTABLE_BOX, only = process.argv[3] ?? ''; mkdirSync(dir, { recursive: true })
let bad = 0; const ok = (what, good, more = '') => { if (!good) bad++; console.log(good ? 'ok  ' : 'FAIL', what, more) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const has = (p, sel, ms = 9000) => (p.page ?? p).locator(sel).first().waitFor({ timeout: ms }).then(() => true, () => false)
const run = (cmd, ...a) => execFileSync(cmd, a, { encoding: 'buffer', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 })
const sql = (q) => execFileSync('docker', ['exec', box + '-db', 'sh', '-c', `psql -U $POSTGRES_USER $POSTGRES_DB -tAc "${q}"`]).toString().trim()
const occ = (...a) => execFileSync('docker', ['exec', '-u', 'www-data', box, 'php', 'occ', ...a]).toString()
const probe = (f, what) => run('ffprobe', '-v', 'error', '-show_entries', what, '-of', 'csv=p=0', f).toString().trim()
const loud = (f, at, s) => { let e = ''; try { execFileSync('sh', ['-c', `ffmpeg -hide_banner -ss ${at} -t ${s} -i '${f}' -vn -af volumedetect -f null - 2>&1`], { encoding: 'utf8' }).split('\n').forEach((l) => { e += l + '\n' }) } catch { return -99 } return +(e.match(/mean_volume: (-?[\d.]+)/)?.[1] ?? -99) }
/** A small grey picture of one moment. */
const grey = (f, at) => run('ffmpeg', '-v', 'error', '-ss', String(at), '-i', f, '-frames:v', '1', '-vf', 'scale=64:36,format=gray', '-f', 'rawvideo', '-')
const mean = (b) => b.reduce((a, v) => a + v, 0) / b.length, differ = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length
const frame = (f, at, name) => run('ffmpeg', '-v', 'error', '-y', '-ss', String(at), '-i', f, '-frames:v', '1', `${dir}/${name}.png`)
const films = async (p, token) => { const s = await api(p, 'GET', `/r/${token}/state`); return s.messages.filter((m) => m.kind === 'file' && m.meta?.call && /video/.test(m.meta.mime)).sort((a, b) => a.meta.from - b.meta.from) }
const fetchFilm = async (p, token, m, name) => { const b = await p.page.evaluate(async (u) => { const r = await fetch(u, { headers: { requesttoken: OC.requestToken } }), a = new Uint8Array(await r.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode(...a.subarray(i, i + 32768)); return btoa(s) }, `${URL_}/index.php/apps/roundtable/api/r/${token}/files/${m.id}`); const f = `${dir}/${name}.webm`; writeFileSync(f, Buffer.from(b, 'base64')); return f }
const join = async (p) => { await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click({ timeout: 25000 }); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage', { timeout: 20000 }) }
const mic = (p, on) => p.page.evaluate((v) => window.__rtvCall.setMic(v), on)
const at = (p) => p.page.evaluate(() => { const c = window.__rtvCall; return c.recorder ? c.conn.now() - c.recorder.startedAt : -1 })

const [A, M, S, G] = await Promise.all([person('anna'), person('marco'), person('sofia'), person('jonas', { guest: true })])
const room = { name: 'The spring campaign', kind: 'space', guests: true, lobby: false, members: ['marco', 'sofia'], points: [{ title: 'Budget for the spring', minutes: 10 }], tape: true }
const { token } = await api(A, 'POST', '/rooms', room)
for (const p of [A, M, S, G]) p.page.setDefaultTimeout(30000) // other things may run on this machine

// ---- told before anybody comes in
await A.app('/r/' + token); await A.page.locator('.rtv-room .acts .go').first().click()
ok('the pre-join screen says it', await has(A, '.rtv-pre .rtv-told')); await A.page.screenshot({ path: dir + '/1-before.png' })
await A.page.locator('.rtv-pre .x').click()
await G.page.goto(`${URL_}/index.php/apps/roundtable/r/${token}`)
ok('the door for guests says it', await has(G, '.rtv-gate .warn')); await G.page.screenshot({ path: dir + '/2-door.png' })

// The spoken films of the cast have long pauses: for the ears of this test both voices are steady tones.
for (const [p, hz] of [[A, 330], [M, 520]]) await p.page.addInitScript((hz) => { const real = navigator.mediaDevices?.getUserMedia.bind(navigator.mediaDevices); if (real) navigator.mediaDevices.getUserMedia = async (c) => { const s = await real(c); if (!c.audio) return s; s.getAudioTracks().forEach((x) => { x.stop(); s.removeTrack(x) }); const a = new AudioContext(), o = a.createOscillator(), g = a.createGain(), d = a.createMediaStreamDestination(); o.frequency.value = hz; g.gain.value = 0.3; o.connect(g).connect(d); o.start(); s.addTrack(d.stream.getAudioTracks()[0]); return s } }, hz)
await A.app('/r/' + token); await has(A, '.rtv-room .acts')

// ---- records by itself
await join(A); ok('it begins by itself', await has(A, '.rtv-tape.on', 15000)); await A.page.waitForFunction(() => window.__rtvCall.recorder)
await M.app('/r/' + token); await join(M)
ok('marco sees it in the call', await has(M, '.rtv-tape.on')); await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 2); await wait(2500)
ok('only one records', await M.page.evaluate(() => !window.__rtvCall.recorder))
await mic(M, false); await wait(700); const aAlone = await at(A); await wait(4000)
await mic(M, true); await mic(A, false); await wait(900); const mAlone = await at(A); await wait(4000)
await mic(M, false); await wait(900); const quiet = await at(A); await wait(3000); await mic(M, true); await mic(A, true)
const topic = (await api(A, 'GET', `/r/${token}/state`)).points[0]; await api(A, 'POST', `/r/${token}/points/${topic.id}/go`); await wait(500)
const before = await at(A)
await G.page.locator('input:visible').first().fill('Gwen'); await G.page.keyboard.press('Enter'); await join(G)
ok('the guest sees it in the call', await has(G, '.rtv-tape.on')); await G.page.screenshot({ path: dir + '/3-guest.png' })
await S.app('/r/' + token); await join(S); await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 4); await wait(3500)
const late = await at(A)

// ---- nobody else may add to it
const tape = (await api(M, 'GET', `/r/${token}/state`)).tape
const push = (p, id, head = {}) => p.page.evaluate(async ([u, h]) => { const d = new FormData(); d.append('seq', '0'); d.append('file', new Blob([new Uint8Array(200)]), 'x'); return (await fetch(u, { method: 'POST', body: d, headers: { requesttoken: OC.requestToken, ...h } })).status }, [`${URL_}/index.php/apps/roundtable/api/r/${token}/tapes/${id}`, head])
ok('another member can not add to it', (await push(M, tape.on[0].id, { 'X-RoundTable-Tape': 'x' })) === 403)
ok('nor the same person without the key', (await push(A, tape.on[0].id)) === 403)
ok('nor a guest', [401, 403, 404].includes(await push(G, tape.on[0].id)))
ok('nobody else can end it', (await M.page.evaluate(async (u) => (await fetch(u, { method: 'POST', headers: { requesttoken: OC.requestToken, 'X-RoundTable-Tape': 'x' } })).status, `${URL_}/index.php/apps/roundtable/api/r/${token}/tapes/${tape.on[0].id}/stop`)) === 403)
ok('a member can not switch it off for all', (await M.page.evaluate(async (u) => (await fetch(u, { method: 'POST', headers: { requesttoken: OC.requestToken } })).status, `${URL_}/index.php/apps/roundtable/api/r/${token}/tapes/off`)) === 403)

// ---- a screen with sound, the board, a decision
await M.page.evaluate(() => { navigator.mediaDevices.getDisplayMedia = async () => {
	const c = Object.assign(document.createElement('canvas'), { width: 1280, height: 720 }), g = c.getContext('2d'); let n = 0
	setInterval(() => { g.fillStyle = '#f7f7fb'; g.fillRect(0, 0, 1280, 720); g.fillStyle = '#2b2f77'; g.fillRect(0, 0, 1280, 90); g.fillStyle = '#fff'; g.font = '700 40px sans-serif'; g.fillText('Spring campaign: numbers', 40, 60); for (let i = 0; i < 7; i++) { g.fillStyle = i === 4 ? '#e2483d' : '#3f82d4'; const h = 120 + ((i * 97) % 300); g.fillRect(90 + i * 160, 650 - h, 100, h) } g.fillStyle = '#e2483d'; g.fillRect((n++ * 8) % 1280, 690, 60, 12) }, 66)
	const a = new AudioContext(), o = a.createOscillator(), d = a.createMediaStreamDestination(); o.frequency.value = 1000; o.connect(d); o.start()
	return new MediaStream([...c.captureStream(15).getTracks(), ...d.stream.getTracks()])
} })
await M.page.evaluate(() => window.__rtvCall.setScreen(true)); await has(A, '[data-tile="screen"]'); await wait(1500)
await mic(M, false); await mic(A, false); await mic(S, false); await mic(G, false); await wait(900); const tone = await at(A); await wait(3000)
await M.page.evaluate(() => { let i = 0; const f = setInterval(() => { window.__rtvCall.transport.send({ k: 'pt', o: window.__rtvCall.conn.sid, x: 0.3 + i * 0.012, y: 0.4 + Math.sin(i / 4) * 0.12 }); if (++i > 26) clearInterval(f) }, 80) })
await wait(1500); const screen = await at(A); await wait(1200)
await api(M, 'POST', `/r/${token}/moments`, { kind: 'decision', body: 'We start the campaign on the first of March, with the smaller budget' })
await wait(3500); const decided = await at(A); await wait(500)
await M.page.evaluate(() => window.__rtvCall.setScreen(false)); for (const p of [A, M, S, G]) await mic(p, true)
await wait(2500)

if (box && only !== 'short') {
	// ---- the network of the recorder is gone for a while: nothing is missing afterwards
	await A.ctx.setOffline(true); await wait(9000); await A.ctx.setOffline(false); await wait(6000)
}
// ---- its window dies in the middle, without a word
const died = await at(A), cdp = await A.ctx.newCDPSession(A.page); cdp.send('Page.crash').catch(() => {}); const t0 = Date.now()
ok('somebody else goes on', await M.page.waitForFunction(() => !!window.__rtvCall.recorder, null, { timeout: 75000 }).then(() => true, () => false) || await S.page.evaluate(() => !!window.__rtvCall.recorder), `after ${Math.round((Date.now() - t0) / 1000)} s`)
const R = await M.page.evaluate(() => !!window.__rtvCall.recorder) ? M : S
ok('still said to all', await has(G, '.rtv-tape.on')); await wait(9000)

// ---- a hidden window goes on filming
if (await R.page.evaluate(() => { const c = window.__rtvCall; return !!c.recorder })) { const other = await R.ctx.newPage(); await other.goto('about:blank'); await other.bringToFront(); await wait(5000); await other.close() }
const second = await at(R)
await tool(R.page, 'Stop recording'); await R.page.waitForFunction(() => !window.__rtvCall.saving && !window.__rtvCall.recorder, null, { timeout: 30000 })
const other = R === M ? S : M
if (R === M) ok('whoever stops is not asked again, the next one goes on', await other.page.waitForFunction(() => !!window.__rtvCall.recorder, null, { timeout: 25000 }).then(() => true, () => false))
await wait(4000)
for (const p of [M, S, G]) await p.page.evaluate(() => { window.__rtvCall.farewell(); return window.__rtvCall.stop() }).catch(() => {})
for (const p of [M, S, G]) await p.page.goto('about:blank').catch(() => {})
if (box) { sql(`update oc_rtv_tapes set seen_at=seen_at-4000 where state='on'`); sql(`update oc_rtv_sessions set seen_at=seen_at-4000`) } else await wait(200000)
await S.app('/r/' + token)
let l = []; for (let i = 0; i < 40 && l.length < 3; i++) { await wait(1000); l = await films(S, token) }
ok('the films are in the conversation', l.length === 3, l.map((m) => m.body).join(' | '))

// ---- what is in them
const f = await fetchFilm(S, token, l[0], 'one'), long = +probe(f, 'format=duration')
ok('the first one ends when its window died', Math.abs(long - died) < 5, `${long.toFixed(1)} s of ${died.toFixed(1)} s`)
ok('it belongs to the call', l.every((m) => m.meta.call === l[0].meta.call && m.meta.from > 1e9))
ok('it can be read to the end', !execFileSync('sh', ['-c', `ffmpeg -v error -i '${f}' -fps_mode passthrough -f null - 2>&1 | grep -v monoton || true`]).toString().trim())
const v = [aAlone, mAlone, quiet, tone].map((x) => loud(f, x + 0.4, 2.4)); ok('anna is heard', v[0] > -45, v[0]); ok('marco is heard', v[1] > -45, v[1]); ok('nothing when both are silent', v[2] < -60, v[2]); ok('the sound of the screen', v[3] > -45, v[3])
const p = [2, before - 0.6, late - 0.5, screen, decided].map((x) => grey(f, x)); ok('no picture is black', p.every((x) => mean(x) > 14), p.map((x) => mean(x).toFixed(0)).join(' '))
ok('late comers are in it', differ(p[1], p[2]) > 8, differ(p[1], p[2]).toFixed(1)); ok('the shared screen is in it', mean(p[3]) > mean(p[2]) + 25 || differ(p[2], p[3]) > 20, differ(p[2], p[3]).toFixed(1))
;[['a-title', 2], ['b-two', before - 0.6], ['c-four', late - 0.5], ['d-screen', screen], ['e-decision', decided]].forEach(([n, x]) => frame(f, x, n))
const shots = run('ffprobe', '-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', f).toString().trim(); ok('smooth', parseInt(shots) / long > 12, `${(parseInt(shots) / long).toFixed(1)} pictures a second`)
const jump = Date.now(); frame(f, long - 3, 'f-end'); ok('one can jump in it', Date.now() - jump < 4000)
const f2 = await fetchFilm(S, token, l[1], 'two'), long2 = +probe(f2, 'format=duration'); ok('the second one is as long as it ran', Math.abs(long2 - second) < 4, `${long2.toFixed(1)} s of ${second.toFixed(1)} s`)
const hid = [long2 - 4, long2 - 2.5, long2 - 1].map((x) => grey(f2, x)); ok('the hidden window went on filming', differ(hid[0], hid[1]) + differ(hid[1], hid[2]) > 0.05, differ(hid[0], hid[1]).toFixed(2)); frame(f2, long2 - 2, 'g-hidden')

// ---- it can be watched, with the words of the call beside it
await S.app('/chat/' + token); await S.page.locator('.rtv-file .see', { hasText: '.webm' }).first().click(); await wait(2500); await S.page.screenshot({ path: dir + '/4-replay.png' })
ok('it plays in the conversation', await S.page.evaluate(() => { const v = [...document.querySelectorAll('video')].find((x) => x.videoWidth === 1280); return !!v && Number.isFinite(v.duration) && v.duration > 10 }))
if (box) { occ('background-job:list', '-c', 'OCA\\RoundTable\\BackgroundJob\\Sweep'); ok('nothing is left behind', sql(`select count(*) from oc_rtv_tapes where state<>'done'`) === '0', sql(`select id,state,parts,tries from oc_rtv_tapes where state<>'done'`)) }
await api(S, 'DELETE', '/r/' + token).catch(() => {})
const real = problems.filter((x) => !/ERR_INTERNET_DISCONNECTED|Failed to fetch|crash/i.test(x)); if (real.length) console.log('problems', [...new Set(real)])
await Promise.all([A, M, S, G].map((x) => x.close().catch(() => {}))); console.log('FAILED', bad); process.exit(bad ? 1 : 0)
