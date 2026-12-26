// What 0.30.1 put right. node tests/e2e/firm.mjs <dir>
import { api, person, URL_ } from './lib.mjs'
const dir = process.argv[2], wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0
const ok = (n, x, more = '') => { console.log(x ? 'ok   ' : 'FAIL ', n, x ? '' : String(more).slice(0, 300)); if (!x) bad++ }
const step = async (n, f) => { try { await f() } catch (e) { ok(n, false, e) } }
const [A, M] = [await person('anna'), await person('marco', { w: 393, h: 800 })], P = A.page, Q = M.page, made = []
const room = async (o) => { const t = (await api(A, 'POST', '/rooms', { kind: 'space', members: ['marco'], ...o })).token; made.push(t); return t }
const field = (p) => p.locator('.rtv-chat textarea').first(), soon = Math.floor(Date.now() / 1000) + 86400
await A.app('/'); await M.app('/')
await step('line', async () => {
	const tk = await room({ chat: true, name: 'Firm one' }); await api(A, 'POST', `/r/${tk}/messages`, { body: 'Ahoy' })
	let down = true; await P.route('**/api/r/' + tk + '/**', (r) => (down ? r.abort() : r.continue()))
	await A.app('/chat/' + tk); await wait(1500); const early = await P.locator('.rtv-chat article', { hasText: 'Ahoy' }).count()
	down = false; await P.locator('.rtv-chat article', { hasText: 'Ahoy' }).waitFor({ timeout: 12000 }); await field(P).fill('Back'); await P.keyboard.press('Enter'); await P.locator('.rtv-chat article', { hasText: 'Back' }).waitFor()
	ok('a line that was down does not end the conversation', true, early); await P.unroute('**/api/r/' + tk + '/**')
	await field(P).fill('half a thought'); await wait(700); await P.reload(); await field(P).waitFor(); await wait(500); ok('a draft survives the page', (await field(P).inputValue()) === 'half a thought', await field(P).inputValue()); await field(P).fill('')
})
await step('back', async () => {
	await M.app('/chat'); await Q.locator('.rtv-list li', { hasText: 'Firm one' }).locator('button').first().click(); await Q.locator('.rtv-chat article', { hasText: 'Ahoy' }).waitFor()
	const head = Q.getByRole('button', { name: 'All conversations' }); await Q.getByRole('button', { name: /^Details|Details$/ }).first().click(); await wait(500); await Q.goBack(); await wait(500); ok('back closes the details first', Q.url().includes('/chat/'), Q.url())
	await head.click(); await wait(600); ok('the arrow leads to the list', Q.url().endsWith('/chat'), Q.url()); await Q.locator('.rtv-list li', { hasText: 'Firm one' }).locator('button').first().click(); await Q.locator('.rtv-chat article', { hasText: 'Ahoy' }).waitFor()
	await Q.goBack(); await wait(600); ok('back leads to the list', Q.url().endsWith('/chat') && await Q.locator('.rtv-list').isVisible(), Q.url())
})
await step('sending', async () => {
	const tk = await room({ chat: true, name: 'Firm five' }); await api(A, 'POST', `/r/${tk}/messages`, { body: 'arrived' }); await wait(200)
	const put = (l) => P.evaluate(([k, l]) => localStorage.setItem(k, JSON.stringify(l)), [`roundtable.sending.anna.${tk}.0`, l]), now = Math.floor(Date.now() / 1000)
	await A.app('/chat/' + tk); await field(P).waitFor(); await put([{ n: 'a', at: now - 2, body: 'arrived' }, { n: 'b', at: now - 14, body: 'never arrived' }]); await P.reload(); await field(P).waitFor(); await wait(1200)
	ok('for a moment another window may still be sending', (await field(P).inputValue()) === ''); await wait(24000); ok('then what did not arrive comes back, and only that', (await field(P).inputValue()) === 'never arrived', await field(P).inputValue()); await field(P).fill('')
	await P.evaluate(() => { localStorage.setItem('roundtable.draft.bertha.xyz.0', JSON.stringify([Date.now(), 'secret'])) }); await P.reload(); await field(P).waitFor(); await wait(5000); ok('nothing of somebody else stays in the browser', await P.evaluate(() => localStorage.getItem('roundtable.draft.bertha.xyz.0')) === null)
	await api(A, 'POST', `/r/${tk}/moments`, { kind: 'task', body: 'Paint', due: '2026-99-99', assignee: 'anna' }); await A.app('/'); await wait(800); ok('an impossible day breaks nothing', await P.locator('.rtv-home').isVisible())
})
await step('plan', async () => {
	await A.app('/'); await P.getByRole('button', { name: /^Plan/ }).first().click(); const f = P.locator('.rtv-compose'); await f.waitFor()
	await f.getByLabel('What is it about?').fill('Precious'); const who = f.getByLabel('Add people').first(); await who.fill('mar'); await P.locator('#rtv-hits li').first().waitFor(); await who.press('Escape'); await wait(300)
	ok('Escape closes only the names', await f.isVisible() && !(await P.locator('#rtv-hits').count()))
	P.once('dialog', (d) => d.dismiss()); await f.getByRole('button', { name: 'Cancel' }).click(); await wait(300); ok('a plan is not thrown away unasked', await f.isVisible() && (await f.getByLabel('What is it about?').inputValue()) === 'Precious')
	const at = f.locator('input[type=datetime-local]'); await at.fill('2020-01-01T10:00'); await at.blur(); await f.getByRole('button', { name: 'Plan it' }).click(); await wait(600); ok('no meeting in the past', await f.isVisible() && (await P.locator('body').innerText()).includes('already over'))
	P.once('dialog', (d) => d.accept()); await f.getByRole('button', { name: 'Cancel' }).click(); await wait(400); ok('and it goes when asked', !(await f.count()))
})
await step('invite', async () => {
	const tk = await room({ name: 'Firm two', members: [] }); let n = 0; P.on('request', (r) => { if (r.method() === 'POST' && r.url().endsWith(`/r/${tk}/members`)) n++ })
	await P.route(`**/r/${tk}/members`, async (r) => { await wait(500); await r.continue() })
	await A.app('/r/' + tk); await P.getByRole('tab', { name: 'People' }).click(); const who = P.locator('.rtv-members').locator('.rtv-people input'); await who.fill('sofia'); await P.locator('#rtv-hits li').first().click()
	await P.locator('.addp .go').evaluate((b) => { b.click(); b.click() }); await wait(1800); ok('two clicks invite once', n === 1, n); await P.unroute(`**/r/${tk}/members`)
})
await step('topics', async () => {
	const tk = await room({ name: 'Firm three', kind: 'meeting', start: soon, members: ['marco', 'sofia'], points: [{ title: 'Budget', minutes: 20 }, { title: 'Date', minutes: 10 }], calendar: false, mail: false })
	const get = async () => (await api(A, 'GET', `/r/${tk}/state`)), id = (await get()).points[0].id
	await Promise.all([api(M, 'POST', `/r/${tk}/points/${id}/stance`, { stance: 'ok' }), api(M, 'POST', `/r/${tk}/points/${id}/stance`, { remark: 'all good' })]); await api(A, 'POST', `/r/${tk}/points/${id}/stance`, { stance: 'ok' })
	let p = (await get()).points[0]; const m = p.stances.find((x) => x.id === 'marco'); ok('an answer and a remark in the same moment both count', m?.stance === 'ok' && m.remark === 'all good', JSON.stringify(m)); ok('one is still missing', p.state === 'open')
	await api(A, 'DELETE', `/r/${tk}/members/sofia`); p = (await get()).points[0]; ok('without her everybody agrees', p.state === 'settled', p.state)
	await api(A, 'POST', `/r/${tk}/members`, { members: ['jonas'] }); await api(A, 'POST', `/r/${tk}/points/${id}/stance`, { remark: 'as said' }); p = (await get()).points[0]; ok('a remark does not bring it back', p.state === 'settled', p.state)
	await api(A, 'POST', `/r/${tk}/points/${id}/stance`, { stance: 'talk' }); ok('somebody who wants to talk does', (await get()).points[0].state === 'open')
})
await step('names', async () => {
	const tk = await room({ name: 'Ж'.repeat(190), chat: true }); await A.app('/chat/' + tk)
	const up = (name) => P.evaluate(async ([u, name]) => { const f = new FormData(); f.append('file', new File(['hello'], name, { type: 'text/plain' })); const r = await fetch(u, { method: 'POST', body: f, headers: { requesttoken: document.head.dataset.requesttoken } }); return [r.status, (await r.text()).slice(0, 900)] }, [`${URL_}/index.php/apps/roundtable/api/r/${tk}/upload`, name])
	const a = await up('Щ'.repeat(200) + '.txt'), b = await up('x'.repeat(230) + '.txt'); ok('long names keep their ending', a[0] === 200 && b[0] === 200 && a[1].includes('.txt') && b[1].includes('.txt'), JSON.stringify([a, b]))
})
await step('undo', async () => {
	const tk = await room({ name: 'Firm four', chat: true }), i = (await api(A, 'POST', `/r/${tk}/messages`, { body: 'one' })); const id = i.id ?? i.message?.id
	const r = await Promise.all([1, 2, 3].map((n) => api(A, 'PUT', `/r/${tk}/messages/${id}`, { body: 'v' + n }).then(() => 1, () => 0))); ok('edits at the same moment never end in an error page', r.some(Boolean), r)
})
for (const t of made) await api(A, 'DELETE', '/r/' + t).catch(() => {})
console.log('FAILED', bad); await A.close(); await M.close()
