// The grail (goal of a call) and the seal (everybody stands by a decision). Needs tests/speech/speech.py. node tests/e2e/rites.mjs <dir>
import { execFileSync } from 'node:child_process'
import { person, api, problems } from './lib.mjs'
const dir = process.argv[2]; let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, c ? '' : x) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 15000) => { const e = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v || Date.now() > e) return v; await wait(150) } }
const has = (p, s, ms) => until(async () => (await p.page.locator(s).count()) > 0, ms), gone = (p, s) => until(async () => !(await p.page.locator(s).count()))
execFileSync('docker', ['cp', '-q', new URL('merlin.php', import.meta.url).pathname, 'nc-ritrovo:/tmp/merlin.php'])
const php = (...a) => execFileSync('docker', ['exec', '-u', 'www-data', 'nc-ritrovo', 'php', '/tmp/merlin.php', ...a], { encoding: 'utf8' })
const [A, M, V, O] = await Promise.all([person('anna'), person('marco'), person('vera', { guest: true }), person('sofia')]); let tk
const http = (p, m, path, b = '{}') => p.page.evaluate(async ([m, u, b]) => (await fetch(OC.generateUrl('/apps/ritrovo/api' + u), { method: m, headers: { 'Content-Type': 'application/json', requesttoken: OC.requestToken }, body: m === 'GET' ? undefined : b })).status, [m, path, b])
const drawn = (p, s) => p.page.evaluate((s) => { const c = document.querySelector(s + ' canvas'); return !!c && c.width > 60 && !c.parentElement.classList.contains('flat') }, s)
const reach = (p, s) => p.page.evaluate((s) => [...document.querySelectorAll(s + ' button')].filter((b) => b.offsetParent).every((b) => { const r = b.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('button') === b }), s)
const hold = async (p, ms = 1500) => { const b = await p.page.locator('.rtv-seal .hold').boundingBox(); await p.page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await p.page.mouse.down(); await wait(ms); await p.page.mouse.up() }
try {
	php('ai'); tk = (await api(A, 'POST', '/rooms', { name: 'Summer party', kind: 'space', members: ['marco'], guests: true })).token
	const state = () => api(A, 'GET', `/r/${tk}/state`), R = `/r/${tk}`
	ok('no goal without a call', (await http(A, 'PUT', R + '/grail', '{"text":"x"}')) === 409)
	for (const p of [A, M]) { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go').click(); await p.page.locator('.rtv-pre .go').waitFor(); await p.page.getByRole('button', { name: 'Microphone' }).click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
	await V.app('/r/' + tk); await V.page.fill('.rtv-gate input', 'Vera'); await V.page.click('.rtv-gate .rtv-btn.go'); await has(V, '.rtv-btn.go'); if (!(await has(V, '.rtv-stage', 2500))) { await V.page.getByRole('button', { name: 'Join' }).first().click().catch(() => {}); await V.page.locator('.rtv-pre .go').click().catch(() => {}) }
	ok('three at the table', await has(V, '.rtv-stage'))
	ok('strangers may do nothing', (await http(O, 'PUT', R + '/grail', '{"text":"x"}')) >= 400 && (await http(O, 'POST', R + '/seal', '{"id":1}')) >= 400 && (await http(O, 'POST', R + '/grail/yes')) >= 400)
	// the goal
	await A.page.getByRole('button', { name: 'More', exact: true }).click(); await A.page.getByRole('button', { name: /Goal of the meeting/ }).click(); await has(A, '.rtv-goal'); await A.page.getByLabel('The goal of this meeting').fill('Date, place and budget of the summer party are fixed'); await wait(1800); await A.page.screenshot({ path: `${dir}/r1-goal.png` })
	ok('the form can be reached', await reach(A, '.rtv-goal')); await A.page.locator('.rtv-goal .go').click()
	ok('everybody sees the grail', await has(M, '.rtv-grail') && await has(V, '.rtv-grail')); ok('it is empty', (await state()).call.grail.fill === 0)
	await A.page.getByRole('button', { name: 'More', exact: true }).click(); await A.page.getByRole('button', { name: /Write down what is said/ }).click(); await until(async () => (await state()).call?.transcript)
	php('say', tk, 'Marco', 'Fine, so the date is Saturday the twentieth of June, agreed.'); ok('it fills by itself', await until(async () => (await state()).call.grail.fill > 20, 40000), JSON.stringify((await state()).call.grail)); ok('and says what is missing', (await state()).call.grail.left.includes('budget'))
	await A.page.locator('.rtv-grail .cupb').click(); await wait(2500); await A.page.screenshot({ path: `${dir}/r2-grail.png` }); ok('really drawn', await drawn(A, '.rtv-grail')); ok('its buttons can be reached', await reach(A, '.rtv-grail'))
	ok('view buttons stay reachable', await reach(A, '.rtv-stage > header'))
	php('say', tk, 'Sofia', 'Then the place is the harbour garden and the budget is three thousand euros, agreed.'); ok('it never fills to the brim alone', await until(async () => (await state()).call.grail.fill === 85, 45000), JSON.stringify((await state()).call.grail)); ok('nothing is won yet', !(await state()).call.grail.won)
	// the seal
	await api(A, 'POST', R + '/moments', { kind: 'decision', body: 'The summer party is on 20 June in the harbour garden.' }); await api(A, 'POST', R + '/moments', { kind: 'note', body: 'Bring lights' })
	const [d, note] = (await state()).moments.slice(-2); ok('only decisions are sealed', (await http(A, 'POST', R + '/seal', JSON.stringify({ id: note.id }))) === 404)
	await api(A, 'DELETE', `${R}/moments/${note.id}`); await A.page.locator('.rtv-last').getByRole('button', { name: 'Seal it together' }).click()
	ok('the wax lies before everybody', await has(A, '.rtv-seal') && await has(M, '.rtv-seal') && await has(V, '.rtv-seal')); ok('one at a time', (await http(M, 'POST', R + '/seal', JSON.stringify({ id: d.id }))) === 409)
	ok('nobody can press on something else', (await http(M, 'POST', `${R}/seal/${d.id + 99}`)) === 409); ok('nor from outside the call', (await http(O, 'POST', `${R}/seal/${d.id}`)) >= 400)
	await wait(1000); await hold(A, 350); await wait(700); ok('a short press is no promise', (await state()).call.seal.hands.length === 0)
	const b = await A.page.locator('.rtv-seal .hold').boundingBox(); await A.page.mouse.move(b.x + 30, b.y + 20); await A.page.mouse.down(); await wait(750); await A.page.screenshot({ path: `${dir}/r3-press.png` }); await wait(700); await A.page.mouse.up()
	ok('her hand is on it', await until(async () => (await state()).call.seal.hands.length === 1)); ok('drawn', await drawn(A, '.rtv-seal')); ok('reachable', await reach(V, '.rtv-seal'))
	await M.page.getByRole('button', { name: 'I cannot agree yet' }).click(); await M.page.getByLabel('What is missing for you?').fill('Who carries the tables?'); await M.page.locator('.rtv-seal form .go').click()
	ok('his reason is heard', await until(async () => (await A.page.locator('.rtv-seal .why').innerText()).includes('Who carries the tables?'))); await hold(V); await until(async () => (await state()).call.seal?.hands.length === 3); await wait(900)
	ok('one no holds it up', !(await state()).moments.find((m) => m.id === d.id).sealed); await A.page.screenshot({ path: `${dir}/r4-no.png` })
	await V.page.setViewportSize({ width: 390, height: 844 }); await wait(700); await V.page.screenshot({ path: `${dir}/r5-phone.png` }); ok('fits the phone', await V.page.evaluate(() => { const r = document.querySelector('.rtv-seal').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && document.documentElement.scrollWidth <= innerWidth }))
	await hold(M); ok('now it is sealed', await until(async () => (await state()).moments.find((m) => m.id === d.id).sealed > 0)); ok('everybody sees it', await has(A, '.rtv-seal.done') && await has(M, '.rtv-seal.done') && await has(V, '.rtv-seal.done')); await wait(1500); await A.page.screenshot({ path: `${dir}/r6-sealed.png` })
	ok('with all names', (await state()).moments.find((m) => m.id === d.id).seal.sort().join() === 'Anna,Marco,Vera', JSON.stringify((await state()).moments)); await A.page.locator('.rtv-seal.done button').click(); await gone(A, '.rtv-seal')
	const found = (await api(A, 'GET', R + '/memory?q=harbour')).found[0]; ok('Merlin knows it', found?.seal?.length === 3, JSON.stringify(found))
	// what must not happen
	const D = async (body) => { await api(A, 'POST', R + '/moments', { kind: 'decision', body }); return (await state()).moments.at(-1).id }, press = (p, id, yes = true) => p.page.evaluate(async ([t, id, yes]) => { try { await window.__rtvConn.api('POST', `/seal/${id}`, { yes, why: '' }); return true } catch { return false } }, [tk, id, yes])
	const two = await D('The band starts at eight.'); await api(A, 'POST', R + '/seal', { id: two }); await press(A, two); await press(M, two); await wait(400)
	await api(A, 'POST', R + '/groups', { count: 2, minutes: 10 }).catch(() => {}); const split = await until(async () => (await state()).call.groups, 5000)
	if (split) { await wait(2500); ok('groups do not seal it without her', !(await state()).moments.find((m) => m.id === two).sealed); ok('nor can it be laid while they talk apart', (await http(M, 'POST', R + '/seal', JSON.stringify({ id: d.id }))) === 409); await api(A, 'DELETE', R + '/groups'); await until(async () => !(await state()).call.groups) } else ok('groups open', false)
	ok('back at the table her hand is still missing', (await state()).call.seal?.hands.length === 2); await api(A, 'DELETE', `${R}/moments/${two}`); ok('a deleted decision frees the table', (await state()).call.seal === null)
	const three = await D('Entry is free.'); ok('and the next one can be laid', (await http(A, 'POST', R + '/seal', JSON.stringify({ id: three }))) === 200); await api(A, 'DELETE', R + '/seal'); ok('taken off again', (await state()).call.seal === null); await api(A, 'DELETE', `${R}/moments/${three}`)
	ok('no yes to a goal nobody showed', (await http(M, 'POST', R + '/grail/yes', '{"goal":"Another goal"}')) === 409)
	// reaching it
	await V.page.screenshot({ path: `${dir}/r7-phone-grail.png` }); await V.page.setViewportSize({ width: 1440, height: 900 }); if (!(await A.page.locator('.rtv-grail.open').count())) await A.page.locator('.rtv-grail .cupb').click()
	await A.page.getByRole('button', { name: 'For me we are there' }).click(); ok('one of three is not enough', await until(async () => { const g = (await state()).call.grail; return g.yes.length === 1 && !g.won && g.fill > 85 }))
	await V.page.locator('.rtv-grail .cupb').click(); await V.page.getByRole('button', { name: 'For me we are there' }).click(); ok('two are', await until(async () => (await state()).call.grail.won > 0)); ok('and all celebrate', await has(A, '.rtv-feast') && await has(M, '.rtv-feast') && await has(V, '.rtv-feast')); await wait(2600); await A.page.screenshot({ path: `${dir}/r8-feast.png` })
	ok('a visitor cannot end it', !(await V.page.getByRole('button', { name: 'End for everyone' }).count())); await M.page.getByRole('button', { name: 'Keep talking' }).click(); await gone(M, '.rtv-feast')
	await M.page.getByRole('button', { name: 'Meeting notes', exact: true }).first().click().catch(() => {}); await wait(700); await M.page.screenshot({ path: `${dir}/r9-notes.png` }); ok('the notes show the seal', await has(M, '.rtv-mom .sealed'))
	ok('Marco cannot delete it', (await http(M, 'DELETE', `${R}/moments/${d.id}`)) >= 400)
	const doc = JSON.stringify(await api(A, 'GET', R + '/minutes')); ok('the written notes too', /sealed by (Anna|Marco|Vera), /.test(doc) && doc.includes('Goal: Date, place'), doc)
	await A.page.locator('.rtv-feast').getByRole('button', { name: 'End for everyone' }).click(); ok('the call is over', await until(async () => !(await state()).call))
} catch (e) { bad++; console.log('FAIL', e.message.slice(0, 400)); await Promise.all([A, M, V].map((p) => p.page.screenshot({ path: `${dir}/fail-rites-${p.id}.png` }).catch(() => {}))) }
if (tk) await api(A, 'DELETE', `/r/${tk}`).catch(() => {}); php('noai')
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M, V, O].map((p) => p.close()))
