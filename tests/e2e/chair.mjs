// Somebody who can not come leaves a video, it speaks at the table, and the answer comes back. node tests/e2e/chair.mjs <dir>
import { person, api, problems } from './lib.mjs'
const dir = process.argv[2]; let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x) }
const until = async (f, ms = 15000) => { const e = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v || Date.now() > e) return v; await new Promise((r) => setTimeout(r, 150)) } }
const has = (p, s, ms) => until(async () => (await p.page.locator(s).count()) > 0, ms), wait = (ms) => new Promise((r) => setTimeout(r, ms))
const plays = (p, s) => until(() => p.page.evaluate((s) => { const v = document.querySelector(s); return !!v && v.videoWidth > 0 && v.currentTime > 0.4 }, s))
const [A, M, S] = await Promise.all([person('anna'), person('marco'), person('sofia')])
let token
try {
	;({ token } = await api(A, 'POST', '/rooms', { name: 'School board', kind: 'meeting', members: ['marco', 'sofia'], startsAt: Math.floor(Date.now() / 1000) + 600, points: [{ title: 'Library', minutes: 10 }, { title: 'Garden', minutes: 5 }] }))
	const state = () => api(A, 'GET', '/r/' + token + '/state')
	const r0 = await state(); ok('topics are there', r0.points?.length === 2, JSON.stringify(r0.error ?? ''))
	// Marco can not come.
	await M.app('/r/' + token); await has(M, '.rtv-leave', 8000) || await M.page.locator('[role=tab]', { hasText: 'Topics' }).click()
	await M.page.locator('.rtv-leave').first().scrollIntoViewIfNeeded(); await M.page.screenshot({ path: `${dir}/ch-1-topic.png` })
	await M.page.locator('.rtv-leave').first().click()
	ok('the studio shows the camera', await until(() => M.page.evaluate(() => document.querySelector('.rtv-studio video')?.videoWidth > 0)))
	await M.page.click('.rtv-studio .go'); ok('three, two, one, recording', await has(M, '.rtv-studio .on')); await wait(4500); await M.page.screenshot({ path: `${dir}/ch-2-studio.png` })
	await M.page.click('.rtv-studio .stop'); ok('it can be looked at first', await has(M, '.rtv-studio.look video[controls]'))
	await M.page.click('.rtv-studio .go'); ok('sent', await has(M, '.rtv-chairs li', 40000)); ok('the camera is off again', await until(() => M.page.evaluate(() => !document.querySelector('.rtv-studio'))))
	let s = await state(), c = s.chairs[0]
	ok('the server knows it', c?.name && s.points.find((p) => p.id === c.pointId) && c.seconds >= 4 && c.seconds < 9, JSON.stringify(c)); ok('its words are written down', !!c.body, c.body)
	ok('the topic stays in the meeting', s.points.find((p) => p.id === c.pointId).stances.some((x) => x.stance === 'talk'))
	await M.page.screenshot({ path: `${dir}/ch-3-left.png` }); await M.app('/') // Marco goes away
	// The others meet.
	for (const p of [A, S]) { await p.app('/r/' + token); await p.page.click('.rtv-room header .rtv-btn.go'); await p.page.click('.rtv-pre .rtv-btn.go'); await has(p, '.rtv-stage') }
	ok('nothing is offered before the topic', !(await A.page.locator('.rtv-offer').count()))
	await api(A, 'POST', `/r/${token}/transcript`, { on: true }); await api(A, 'POST', `/r/${token}/points/${c.pointId}/go`)
	ok('the chair is offered with its topic', await has(A, '.rtv-offer') && await has(S, '.rtv-offer')); await wait(900); await S.page.screenshot({ path: `${dir}/ch-4-offer.png` })
	await S.page.click('.rtv-offer .go')
	ok('it speaks for both', (await Promise.all([plays(A, '.rtv-speaks video'), plays(S, '.rtv-speaks video')])).every(Boolean)); await wait(900)
	ok('with its words below', await has(A, '.rtv-speaks .words')); await A.page.screenshot({ path: `${dir}/ch-5-speaks.png` })
	ok('ends by itself, then asks for an answer', await until(async () => !(await A.page.locator('.rtv-speaks').count()) && (await S.page.locator('.rtv-offer.after').count()), 20000)); await wait(500); await A.page.screenshot({ path: `${dir}/ch-6-after.png` })
	s = await state(); ok('its words are in the transcript under the right name', s.speech.lines.some((l) => l.body === c.body && l.name === c.name)); ok('and it is not offered twice', !(await A.page.locator('.rtv-offer:not(.after)').count()))
	await A.page.click('.rtv-offer .go'); ok('the answer uses the running camera', await until(() => A.page.evaluate(() => document.querySelector('.rtv-studio video')?.videoWidth > 0)))
	await A.page.click('.rtv-studio .go'); await has(A, '.rtv-studio .on'); await wait(2500); await A.page.click('.rtv-studio .stop'); await has(A, '.rtv-studio.look'); await A.page.click('.rtv-studio .go')
	ok('answer sent', await until(async () => (await state()).chairs[0].answers.length === 1, 40000)); ok('the call goes on with camera and microphone', await A.page.evaluate(() => window.__rtvCall.cam?.readyState === 'live' && window.__rtvCall.mic?.readyState === 'live'))
	// Marco comes back.
	const note = await M.page.evaluate(async () => (await (await fetch('/ocs/v2.php/apps/notifications/api/v2/notifications?format=json', { headers: { 'OCS-APIRequest': 'true', requesttoken: OC.requestToken } })).json()).ocs.data)
	ok('Marco is told', note.some?.((x) => /answered you/.test(x.subject)), JSON.stringify(note.map?.((x) => x.subject)).slice(0, 200))
	await M.app('/r/' + token); await has(M, '.rtv-chairs .ans button'); await M.page.locator('.rtv-chairs').scrollIntoViewIfNeeded(); await M.page.screenshot({ path: `${dir}/ch-7-back.png` }); await M.page.click('.rtv-chairs .ans button')
	ok('and watches the answer', await plays(M, '.rtv-studio video')); await M.page.screenshot({ path: `${dir}/ch-8-answer.png` }); await M.page.click('.rtv-studio header .rtv-ib')
	ok('somebody else can not take it back', !!(await api(S, 'DELETE', `/r/${token}/chairs/${c.id}`)).error); await api(M, 'DELETE', `/r/${token}/chairs/${c.id}`); ok('Marco can', (await state()).chairs.length === 0)
} catch (e) { bad++; console.log('FAIL', e.message.slice(0, 600)); await Promise.all([A, M, S].map((p, i) => p.page.screenshot({ path: `${dir}/ch-fail-${i}.png` }).catch(() => {}))) }
if (token) await api(A, 'DELETE', '/r/' + token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M, S].map((p) => p.close()))
