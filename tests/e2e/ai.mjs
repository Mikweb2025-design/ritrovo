// AI services: set up by the administrator, used for captions, translation, summary and questions. Needs tests/speech/speech.py.
// node tests/e2e/ai.mjs <outdir>     KEEP=1 leaves the services in place
import { api, person, problems, PASS, URL_ } from './lib.mjs'
const out = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, x); if (!v) bad++ }
// A model that was not used for a while takes its time once; that is not what is measured here.
const warm = new FormData(); warm.append('model', 'ears'); warm.append('file', new Blob([(await import('node:fs')).readFileSync(new URL('../speech/de.webm', import.meta.url))]), 'a.webm'); await fetch('http://localhost:8496/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: 'Bearer test-key' }, body: warm })
const [D, A, M] = await Promise.all([person('admin', { w: 1200, h: 1000 }), person('anna'), person('marco')]), HOST = 'http://host.docker.internal:8496'
const settings = async () => { await D.page.goto(URL_ + '/index.php/settings/admin/roundtable'); await D.page.locator('#rtv-aisave').waitFor() }
const confirm = async () => { const f = D.page.locator('[role=dialog] input[type=password]'); await f.waitFor({ timeout: 2500 }).catch(() => {}); if (await f.count()) { await f.fill(PASS); await f.press('Enter') } }
const box = (name) => D.page.locator('.rtv-ai', { has: D.page.locator('legend', { hasText: name }) })
try {
	await settings(); while (await D.page.getByRole('button', { name: 'Remove', exact: true }).count()) await D.page.getByRole('button', { name: 'Remove', exact: true }).first().click()
	await D.page.getByRole('button', { name: 'IONOS AI Model Hub' }).click(); let b = box('IONOS')
	ok('models are filled in', await b.getByLabel('Model that listens').inputValue() === 'openai/whisper-large-v3')
	await b.getByLabel('Address').fill(HOST + '/v1'); await b.getByLabel('API key').fill('nope'); await b.getByRole('button', { name: 'Test' }).click(); await confirm()
	await b.getByText('wrong key').waitFor(); ok('a wrong key is reported', true)
	await b.getByLabel('API key').fill('test-key'); await b.getByRole('button', { name: 'Test' }).click(); await b.getByText('2 models').waitFor(); ok('models are loaded', true)
	await b.getByLabel('Model that listens').fill('ears'); await b.getByLabel('Model that writes').fill('pen')
	await D.page.getByRole('button', { name: 'Claude', exact: true }).click(); b = box('Claude'); ok('Claude has no ears', await b.getByLabel('Model that listens').count() === 0)
	await b.getByLabel('Address').fill(HOST); await b.getByLabel('API key').fill('test-key'); await D.page.locator('#roundtable-ai').screenshot({ path: out + '/ai-settings.png' })
	await D.page.locator('#rtv-aisave').click(); await confirm(); await D.page.locator('#rtv-aisaved', { hasText: 'Saved' }).waitFor()
	await settings(); ok('two services saved', await D.page.locator('.rtv-ai').count() === 2); ok('the key never comes back', !(await D.page.content()).includes('test-key'))
	ok('nobody but an administrator', (await A.page.evaluate(async () => (await fetch(OC.generateUrl('/apps/roundtable/api/admin/ais'), { method: 'POST', headers: { requesttoken: OC.requestToken } })).status)) === 403)
	const moved = await D.page.evaluate(async () => { const a = JSON.parse(document.getElementById('roundtable-ai').dataset.ai).ais[0]; return (await fetch(OC.generateUrl('/apps/roundtable/api/admin/models'), { method: 'POST', headers: { 'Content-Type': 'application/json', requesttoken: OC.requestToken }, body: JSON.stringify({ ai: { ...a, url: a.url.replace('host.docker.internal', 'localhost') } }) })).json() }); ok('a stored key does not follow a changed address', !moved.models?.length)

	for (const p of [A, M]) await p.page.addInitScript(() => { delete window.Translator; localStorage.removeItem('roundtable.speak') })
	await A.app(); await M.app(); await M.page.evaluate(() => localStorage.setItem('roundtable.read', 'it'))
	const { token: tk } = await api(A, 'POST', '/rooms', { name: 'With an AI', kind: 'space', members: ['marco'] }), state = () => api(A, 'GET', `/r/${tk}/state`)
	for (const p of [A, M]) { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go').click(); if (p === M) await p.page.getByRole('button', { name: 'Microphone' }).click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
	await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 2 && !document.querySelector('.rtv-stage .link'))
	for (const p of [A, M]) await p.page.evaluate(() => { window.seen = []; setInterval(() => { const c = [...document.querySelectorAll('.rtv-caps p:not(.ear)')].map((p) => (p.className.includes('now') ? '~' : '=') + p.querySelector('span[dir]').innerText.trim()).join(' / '); if (c && window.seen.at(-1)?.[1] !== c) window.seen.push([performance.now(), c]) }, 50) })
	await tool(A.page, 'Captions and translation'); await A.page.getByRole('radio', { name: /original/i }).first().click(); const t0 = await A.page.evaluate(() => performance.now())
	await sleep(16000); await M.page.screenshot({ path: out + '/ai-live.png' })
	const a = await A.page.evaluate(() => window.seen), m = await M.page.evaluate(() => window.seen), gaps = a.slice(1).map(([t], i) => Math.round(t - a[i][0]))
	console.log('first words after', Math.round(a[0]?.[0] - t0), 'ms, updates', a.length, 'median gap', gaps.sort((x, y) => x - y)[gaps.length >> 1])
	for (const [t, c] of a.slice(0, 8)) console.log('   A', Math.round(t - t0), c.slice(0, 130)); for (const [, c] of m.slice(0, 8)) console.log('   M', c.slice(0, 130))
	ok('words grow while speaking', a.filter(([, c]) => c.includes('~')).length >= 2, a.length); ok('translated while still speaking', m.some(([, c]) => /~<Italian>/.test(c)))
	await A.page.locator('.rtv-stage footer').getByRole('button', { name: 'Ask the AI' }).click(); const ask = A.page.locator('.rtv-ask')
	await ask.waitFor(); await ask.getByRole('button', { name: 'What did I miss?' }).click(); await ask.getByText('Answer to: What did I miss? | heard: True').waitFor(); ok('questions during the call', true); await A.page.screenshot({ path: out + '/ai-ask.png' })
	await api(A, 'POST', `/r/${tk}/call/end`); await sleep(2500)
	const s = await state(); ok('no second listening needed', s.speech.lines.length > 0 && s.speech.waiting === 0, s.speech.lines.length)
	await A.page.getByRole('tab', { name: 'Meeting notes' }).click(); await A.page.locator('.rtv-proto .sum3').waitFor({ timeout: 20000 }); await sleep(1500); await A.page.screenshot({ path: out + '/ai-minutes.png' })
	const p = await state(), by = p.moments.filter((m) => m.actor === 'bot:minutes'); ok('minutes by themselves', p.speech.summaryState === 2 && JSON.parse(p.speech.summary).topics.length === 1)
	ok('a to-do for the right person', by.some((m) => m.kind === 'task' && m.body === 'Order two trees' && ['anna', 'marco'].includes(m.assignee) && m.due === '2027-01-15')); ok('an unknown name stays in the text, a vague date goes', by.some((m) => m.body === 'Ask the neighbours (Grandma)' && !m.assignee && !m.due)); ok('decision and open question', by.filter((m) => m.kind === 'decision').length === 1 && by.filter((m) => m.kind === 'question').length === 1)
	const files = p.messages.filter((m) => m.meta?.minutes); ok('one file with the minutes', files.length === 1, files.length)
	await api(A, 'POST', `/r/${tk}/calls/${s.speech.callId}/summary`); const p2 = await state(); ok('written again without doubles', p2.moments.filter((m) => m.actor === 'bot:minutes').length === by.length && p2.messages.filter((m) => m.meta?.minutes).length === 1)
	// The same through the way Claude talks
	await settings(); await D.page.locator('#rtv-aiuse-text').selectOption({ label: 'Claude' }); await D.page.locator('#rtv-aisave').click(); await confirm(); await D.page.locator('#rtv-aisaved', { hasText: 'Saved' }).waitFor()
	ok('Claude answers', (await api(A, 'POST', `/r/${tk}/ask`, { question: 'Who?' })).body?.startsWith('Answer to: Who?')); ok('an empty question is refused', !(await api(A, 'POST', `/r/${tk}/ask`, { question: ' ' })).body)
	const J = await person('jonas'); ok('strangers can not ask', !(await api(J, 'POST', `/r/${tk}/ask`, { question: 'Who?' })).body); await J.close()
	await api(A, 'DELETE', '/r/' + tk)
	if (!process.env.KEEP) { while (await D.page.getByRole('button', { name: 'Remove', exact: true }).count()) await D.page.getByRole('button', { name: 'Remove', exact: true }).first().click(); await D.page.locator('#rtv-aisave').click(); await confirm(); await settings(); ok('services can be removed', await D.page.locator('.rtv-ai').count() === 0) }
} catch (e) { bad++; console.log('FAIL', String(e.message).split('\n').slice(0, 5).join(' | ')); for (const p of [D, A, M]) await p.page.screenshot({ path: `${out}/ai-fail-${p.id}.png` }) }
console.log('problems', [...new Set(problems)].filter((x) => !/409.*ask/.test(x)), 'FAILED', bad); await Promise.all([D.close(), A.close(), M.close()]); process.exit(bad ? 1 : 0)
