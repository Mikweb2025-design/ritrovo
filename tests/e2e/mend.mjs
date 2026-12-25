// Broken lines, long sleeps, lost sign-ins: nothing gets lost or said twice. node tests/e2e/mend.mjs <dir> [chat|call]
import { execFileSync } from 'node:child_process'
import { api, person, problems } from './lib.mjs'
const sql = (q) => execFileSync('docker', ['exec', 'nc-roundtable-db', 'psql', '-U', 'nc', '-d', 'nc', '-Atc', q], { encoding: 'utf8' }).trim(), wait = (ms) => new Promise((r) => setTimeout(r, ms))
const dir = process.argv[2], part = process.argv[3] ?? 'all'
let bad = 0; const ok = (n, x, more = '') => { console.log(x ? 'ok   ' : 'FAIL ', n, x ? '' : more); if (!x) bad++ }
const until = async (f, ms = 12000) => { for (const end = Date.now() + ms; Date.now() < end; await wait(200)) if (await f().catch(() => false)) return true; return false }
const [A, M] = await Promise.all([person('anna'), person('marco')]), P = A.page
if (part !== 'call') {
	const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Mending', kind: 'space', members: ['marco'], points: [{ title: 'Boat', minutes: 10 }] }), room = sql(`select id from oc_rtv_rooms where token='${tk}'`)
	const read = () => +sql(`select last_read from oc_rtv_members where room_id=${room} and uid='anna'`)
	const m = await api(M, 'POST', `/r/${tk}/messages`, { body: 'Unread so far' })
	await A.app('/r/' + tk); await P.locator('.rtv-tabs').waitFor(); await wait(3000)
	ok('topics open: the message is not read yet', read() < m.id, read() + ' ' + m.id)
	ok('and the conversation says so', await P.locator('.rtv-tabs .dot').count() === 1)
	await P.getByRole('tab', { name: 'Conversation' }).click(); ok('looked at, it is read', await until(async () => read() >= m.id))
	await A.app('/chat/' + tk); const box = P.locator('.rtv-chat textarea').first(); await box.waitFor(); await wait(1200)
	// The answer to a message is lost, the message is not.
	let cut = true
	await P.route('**/messages', async (r) => { if (r.request().method() === 'POST' && cut) { cut = false; await r.fetch(); await r.abort() } else await r.continue() })
	await box.fill('Only once please'); await box.press('Enter'); await wait(4500)
	ok('a lost answer: the message is there once', sql(`select count(*) from oc_rtv_messages where room_id=${room} and body='Only once please'`) === '1' && await P.locator('.rtv-chat article', { hasText: 'Only once please' }).count() === 1)
	ok('and the box is empty', await box.inputValue() === '')
	await P.unroute('**/messages')
	const root = sql(`select id from oc_rtv_messages where room_id=${room} and body='Unread so far'`); cut = true
	await P.route('**/messages', async (r) => { if (r.request().method() === 'POST' && cut) { cut = false; await r.fetch(); await r.abort() } else await r.continue() })
	await P.evaluate(([b, t]) => window.__rtvConn.say(b, 0, t), ['Also once', +root]); ok('the same in a thread', sql(`select count(*) from oc_rtv_messages where room_id=${room} and body='Also once'`) === '1'); await P.unroute('**/messages')
	// The token ran out, the sign-in did not.
	let old = true; await P.route('**/sync', (r) => (old ? (old = false, r.fulfill({ status: 412, body: '{"message":"CSRF check failed"}' })) : r.continue())); await wait(6000)
	ok('an old token: a new one, and nobody notices', !old && await P.evaluate(() => !window.__rtvConn.over && !window.__rtvConn.error)); await P.unroute('**/sync')
	// Editing far up shows at once.
	const cols = "room_id,actor,actor_name,kind,meta,reply_to,created_at,edited_at,deleted", first = sql(`select min(id) from oc_rtv_messages where room_id=${room} and body='Unread so far'`)
	sql(`insert into oc_rtv_messages (body, ${cols}) select 'Slept ' || g, ${cols} from oc_rtv_messages, generate_series(1, 260) g where id = ${first}`)
	await until(async () => await P.locator('article', { hasText: 'Slept 260' }).count() > 0)
	for (let i = 0; i < 12 && !await P.locator('article', { hasText: /Slept 1$/ }).count(); i++) { await P.evaluate(() => { document.querySelector('.rtv-chat .log').scrollTop = 0 }); await wait(700) }
	const all = await P.locator('.rtv-chat .main article').evaluateAll((l) => l.map((x) => x.innerText.match(/Slept (\d+)/)?.[1]).filter(Boolean).map(Number))
	ok('260 messages missed: no hole and none twice', all.length === 260 && all.every((x, i) => x === i + 1), all.length + ' ' + all.slice(0, 3))
	// A voice message whose way is cut off stays and goes again.
	let down = true
	await P.route('**/upload', (r) => (down ? r.abort() : r.continue()))
	await P.getByRole('button', { name: 'Record a voice message' }).click(); await wait(1800); await P.getByRole('button', { name: 'Send the voice message' }).click()
	const again = P.locator('.rtv-chat').getByRole('button', { name: 'Again' }); ok('a voice message that did not get through is still there', await until(async () => await again.count() === 1))
	down = false; await again.click(); ok('and goes with a second try', await until(async () => sql(`select count(*) from oc_rtv_messages where room_id=${room} and meta like '%"voice"%'`) === '1' && await P.locator('.rtv-voice .sp').count() === 1))
	// Two quick clicks.
	const n0 = +sql(`select count(*) from oc_rtv_points where room_id=${room}`)
	await A.app('/r/' + tk); const add = P.locator('.rtv-addt input').first(); await add.waitFor(); await P.route('**/points', async (r) => { await wait(500); await r.continue() })
	await add.fill('Harbour 5'); await add.press('Enter'); await add.press('Enter'); await wait(2500); ok('Enter twice adds one topic', +sql(`select count(*) from oc_rtv_points where room_id=${room}`) === n0 + 1); await P.unroute('**/points')
	// Taken out, and signed out.
	await api(M, 'DELETE', '/r/' + tk + '/leave').catch(() => {})
	await M.app('/chat/' + tk); await M.page.locator('.rtv-chat textarea').first().waitFor(); await api(A, 'DELETE', `/r/${tk}/members/marco`); ok('whoever was taken out is told', await until(async () => /does not exist or is closed/.test(await M.page.locator('body').innerText())))
	await A.app('/chat/' + tk); await box.waitFor(); await box.fill('A thought'); await A.ctx.clearCookies(); ok('signed out: it says so', await until(async () => await P.locator('.rtv-off.out').count() === 1, 15000)); await P.screenshot({ path: dir + '/mend-out.png' })
}
if (part !== 'chat') {
	const B = part === 'call' ? A : await person('jonas'), Q = B.page, C = M.page
	const { token: tk } = await api(B, 'POST', '/rooms', { name: 'Mending call', kind: 'space', members: ['marco'], points: [] }), room = sql(`select id from oc_rtv_rooms where token='${tk}'`)
	for (const p of [B, M]) { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click() }
	await Promise.all([B, M].map((p) => p.page.locator('.rtv-pre .xl').click()))
	const sees = (p) => until(async () => p.evaluate(() => [...(window.__rtvCall?.transport?.remotes.values() ?? [])].some((r) => r.ready)), 20000)
	ok('two came in at the same moment and see each other', await sees(Q) && await sees(C)); ok('it is one call', sql(`select count(*) from oc_rtv_calls where room_id=${room}`) === '1')
	const both = JSON.parse(sql(`select people from oc_rtv_calls where room_id=${room}`)); ok('both are in the notes', both.length === 2, both)
	// Slept too long: the server has forgotten this window.
	const old = await C.evaluate(() => window.__rtvConn.sid); sql(`delete from oc_rtv_sessions where sid='${old}'`)
	ok('forgotten by the server: comes back with a new name', await until(async () => await C.evaluate((o) => window.__rtvConn.sid && window.__rtvConn.sid !== o, old), 15000))
	ok('and the two see each other again', await until(async () => await C.evaluate(() => { const c = window.__rtvCall; return c.transport?.sid === window.__rtvConn.sid && [...c.transport.remotes.values()].length === 1 && [...c.transport.remotes.values()][0].ready }), 25000) && await sees(Q))
	// An offer that never arrives.
	const up = [B, M].sort((a, b) => 0); void up
	await Promise.all([Q, C].map((p) => p.evaluate(() => { const t = window.__rtvCall.transport, o = t.out; let n = 0; t.out = (to, d) => { if ((d.t === 'offer' || d.t === 'answer') && n++ < 1) return; o(to, d) }; for (const s of [...t.links.keys()]) t.drop(s) })))
	ok('letters lost on the way: connected all the same', await until(async () => await Q.evaluate(() => [...window.__rtvCall.transport.remotes.values()].some((r) => r.ready)) && await C.evaluate(() => [...window.__rtvCall.transport.remotes.values()].some((r) => r.ready)), 40000))
	// The headset is pulled out.
	const mic = await Q.evaluate(() => { const c = window.__rtvCall, t = c.mic; t.stop(); t.dispatchEvent(new Event('ended')); return t.id }); ok('microphone gone: another one takes over', await until(async () => await Q.evaluate((id) => window.__rtvCall.mic?.readyState === 'live' && window.__rtvCall.mic.id !== id, mic)))
	// Taken out in the middle of the call.
	await api(B, 'DELETE', `/r/${tk}/members/marco`); ok('taken out of the room: out of the call', await until(async () => sql(`select count(*) from oc_rtv_sessions where room_id=${room} and actor='marco'`) === '0') && await until(async () => await Q.evaluate(() => window.__rtvCall.transport.remotes.size) === 0))
	ok('and their own window has left it', await until(async () => await C.locator('.rtv-stage').count() === 0))
	// The same in a room whose link is open to visitors.
	await api(B, 'PUT', `/r/${tk}`, { guests: true, lobby: false }); await api(B, 'POST', `/r/${tk}/members`, { members: ['marco'] }); await M.app('/r/' + tk); await C.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await C.locator('.rtv-pre .xl').click(); ok('back in', await sees(C))
	await api(B, 'DELETE', `/r/${tk}/members/marco`); await until(async () => await C.locator('.rtv-stage').count() === 0); await wait(5000); ok('taken out of an open room: not back by oneself', await C.locator('.rtv-stage').count() === 0 && sql(`select count(*) from oc_rtv_sessions where room_id=${room} and actor='marco'`) === '0', await C.locator('body').innerText().then((x) => x.slice(0, 200)))
	// Planning from the chat inside a call opens on top of it.
	await Q.evaluate((t) => dispatchEvent(new CustomEvent('rtv-plan', { detail: t })), tk); const dlg = Q.locator('dialog[open]'); await dlg.waitFor({ timeout: 6000 }).catch(() => {}); ok('planning a meeting in a call shows its window', await dlg.count() === 1 && (await dlg.boundingBox())?.height > 200); await Q.screenshot({ path: dir + '/mend-plan.png' }); await Q.keyboard.press('Escape')
	await Q.screenshot({ path: dir + '/mend-call.png' }); await api(B, 'POST', `/r/${tk}/call/end`).catch(() => {}); await api(B, 'DELETE', '/r/' + tk)
	if (B !== A) await B.close()
}
console.log('problems', [...new Set(problems)].slice(0, 6), 'FAILED', bad); await Promise.all([A, M].map((p) => p.close()))
