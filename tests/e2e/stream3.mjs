// What an audience must not get at, invitations before the beginning, and roles that change. node tests/e2e/stream3.mjs <dir>
import { execFileSync } from 'node:child_process'
import { person, api, problems, playing } from './lib.mjs'
const dir = process.argv[2]; let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x) }
const until = async (f, ms = 15000) => { const e = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v || Date.now() > e) return v; await new Promise((r) => setTimeout(r, 200)) } }
const has = (p, s, ms) => until(async () => (await p.page.locator(s).count()) > 0, ms)
const sql = (q) => execFileSync('docker', ['exec', 'nc-roundtable-db', 'psql', '-U', 'nc', '-d', 'nc', '-qAtc', q]).toString().trim()
const now = () => Math.floor(Date.now() / 1000)
const [A, M, V] = await Promise.all([person('anna'), person('marco'), person('sofia', { guest: true })])
let token
try {
	;({ token } = await api(A, 'POST', '/rooms', { name: 'Closed doors', kind: 'space', members: ['marco'], guests: true }))
	const room = sql(`select id from oc_rtv_rooms where token='${token}'`)
	const say = (call, at, body) => sql(`insert into oc_rtv_lines (room_id,call_id,point_id,actor,actor_name,at,seconds,body,state,uid,file_id,lang) values (${room},${call},0,'anna','Anna',${at},2,'${body}','ok','anna',0,'en') returning id`).split('\n')[0]
	const old = sql(`insert into oc_rtv_calls (room_id,started_at,ended_at,starter,starter_name,people,minutes_file,transcript) values (${room},${now() - 900},${now() - 600},'anna','Anna','[]',0,2) returning id`).split('\n')[0]
	const past = say(old, now() - 800, 'Secret of last week')
	await api(A, 'POST', `/r/${token}/cast`, { on: true })
	await A.app('/r/' + token); await A.page.click('.rtv-room header .rtv-btn.go'); await A.page.click('.rtv-pre .rtv-btn.go'); await has(A, '.rtv-backstage')
	await V.app('/r/' + token); await V.page.fill('.rtv-gate input', 'Vera'); await V.page.click('.rtv-gate .rtv-btn.go'); await has(V, '.rtv-foyer')
	const mine = (m, p, b) => V.page.evaluate(async ([m, p, b]) => { const c = window.__rtvConn; try { return { ok: await c.api(m, p, b) } } catch (e) { return { no: e.code ?? e.message } } }, [m, p, b])
	const state = async () => JSON.stringify(await mine('GET', '/state'))
	ok('a guest sees nothing of an earlier call', !(await state()).includes('Secret'))
	const call = sql(`select id from oc_rtv_calls where room_id=${room} and ended_at=0`)
	sql(`update oc_rtv_calls set transcript=1 where id=${call}`); const behind = say(call, now() - 1, 'Backstage gossip')
	// Invited before the beginning.
	const sid = sql(`select sid from oc_rtv_sessions where room_id=${room} and actor_name='Vera'`)
	await api(A, 'POST', `/r/${token}/cast/stage`, { sid, on: true })
	ok('the invitation is seen in the foyer', await has(V, '.rtv-invited')); await new Promise((r) => setTimeout(r, 700)); await V.page.screenshot({ path: `${dir}/st-8-foyer-invited.png` })
	await V.page.click('.rtv-invited .go'); ok('and leads to the camera check', await has(V, '.rtv-pre .rtv-btn.go'))
	await V.page.click('.rtv-pre .rtv-btn.go'); ok('then backstage', await has(V, '.rtv-backstage') && await until(async () => (await playing(A.page)).filter((x) => x.w > 0).length === 2))
	await api(A, 'POST', `/r/${token}/cast/stage`, { sid, on: false })
	ok('sent back: camera and microphone are off', await until(() => V.page.evaluate(() => !window.__rtvCall?.cam && !window.__rtvCall?.mic)))
	ok('nothing is heard from behind the curtain', await until(async () => !(await playing(V.page)).some((x) => x.w > 0)))
	await new Promise((r) => setTimeout(r, 1100)); await api(A, 'POST', `/r/${token}/cast/live`); await until(async () => (await state()).includes('"live":true'))
	await new Promise((r) => setTimeout(r, 1100)); const on = say(call, now(), 'Welcome everybody')
	const st = await state(); ok('on air: only what was said on air', st.includes('Welcome everybody') && !st.includes('gossip') && !st.includes('Secret'))
	for (const [n, id, w] of [['last week', past, false], ['backstage', behind, false], ['on air', on, true]]) { const r = await mine('POST', `/lines/${id}/translate`, { to: 'xx' }); ok('translation: ' + n, w ? r.no !== 'not_found' : r.no === 'not_found', JSON.stringify(r)) }
	// Ordinary meeting: the stage can not be used to put somebody anywhere.
	await api(A, 'POST', `/r/${token}/cast`, { on: false })
	ok('no stage in an ordinary meeting', await api(A, 'POST', `/r/${token}/cast/stage`, { sid, on: true }).catch(() => {}).then(() => sql(`select speaks from oc_rtv_sessions where room_id=${room} and sid='${sid}'`) === '0'))
} catch (e) { bad++; console.log('FAIL', e.message.slice(0, 600)); await Promise.all([A, M, V].map((p, i) => p.page.screenshot({ path: `${dir}/st3-fail-${i}.png` }).catch(() => {}))) }
if (token) await api(A, 'DELETE', '/r/' + token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M, V].map((p) => p.close()))
