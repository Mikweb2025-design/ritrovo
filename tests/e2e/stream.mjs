// A livestream: a few speak, the others watch, ask, and are asked up. node tests/e2e/stream.mjs <dir>
import { person, api, problems, playing, tool } from './lib.mjs'
const dir = process.argv[2]; let bad = 0
const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', n, x) }
const until = async (f, ms = 12000) => { const e = Date.now() + ms; for (;;) { const v = await f().catch(() => null); if (v || Date.now() > e) return v; await new Promise((r) => setTimeout(r, 200)) } }
const has = (p, s, ms) => until(async () => (await p.page.locator(s).count()) > 0, ms)
const shot = (p, n) => p.page.screenshot({ path: `${dir}/st-${n}.png` })
const [A, M, V, W] = await Promise.all([person('anna'), person('marco'), person('sofia', { guest: true }), person('jonas', { guest: true, w: 390, h: 844 })])
try {
	await A.page.evaluate(() => 1)
	const { token } = await api(A, 'POST', '/rooms', { name: 'Winter premiere', kind: 'space', cast: true, speakers: ['marco'], guests: true, lobby: false })
	const seat = async (p, name) => { await p.app('/r/' + token); await p.page.fill('.rtv-gate input', name); await p.page.click('.rtv-gate .rtv-btn.go') }
	await Promise.all([seat(V, 'Vera'), seat(W, 'Will')])
	ok('the audience waits in the foyer', await has(V, '.rtv-foyer h1'))
	await shot(V, '1-foyer'); await shot(W, '1-foyer-phone')
	const join = async (p) => { await p.app('/r/' + token); await p.page.click('.rtv-room header .rtv-btn.go'); await p.page.click('.rtv-pre .rtv-btn.go') }
	await join(A); await join(M)
	ok('the people on stage are backstage', await has(A, '.rtv-backstage .golive') && await has(M, '.rtv-backstage'))
	ok('only a moderator can go live', await M.page.locator('.golive').count() === 0)
	ok('the stage sees each other', await until(async () => (await playing(A.page)).filter((x) => x.w > 0).length === 2, 20000))
	ok('those who wait are counted', await until(async () => (await A.page.textContent('.rtv-onair em')).includes('2')))
	const raw = (p, m, path, body) => p.page.evaluate(async ([m, u, b]) => { const k = window.__conn; const r = await fetch(u, { method: m, headers: { 'Content-Type': 'application/json', requesttoken: OC.requestToken, ...k }, body: JSON.stringify(b ?? {}) }); return { status: r.status, body: await r.json().catch(() => null) } }, [m, '/index.php/apps/roundtable/api/r/' + token + path, body])
	// The key of the seat, as somebody who wants to cheat would take it from their own browser.
	const keyOf = async (p) => { const q = p.page.waitForRequest((r) => r.url().includes('/sync')); const h = (await q).headers(); await p.page.evaluate((h) => { window.__conn = h }, { 'X-RoundTable-Sid': h['x-roundtable-sid'], 'X-RoundTable-Key': h['x-roundtable-key'] }); return h['x-roundtable-sid'] }
	const vs = await keyOf(V)
	ok('nothing of the backstage reaches the audience', (await raw(V, 'POST', '/media')).status === 409 && (await V.page.evaluate(async (t) => (await (await fetch(`/index.php/apps/roundtable/api/r/${t}/state`, { headers: { requesttoken: OC.requestToken, ...window.__conn } })).json()).call, token)) === null)
	await shot(A, '2-backstage')
	await A.page.click('.golive')
	ok('everybody on stage counts down', await has(M, '.rtv-count span', 4000)); await shot(M, '3-count')
	ok('the audience is taken in by itself', await has(V, '.rtv-stage.watch', 15000) && await has(W, '.rtv-stage.watch', 15000))
	ok('the audience sees both', await until(async () => (await playing(V.page)).filter((x) => x.w > 0).length === 2, 25000), JSON.stringify(await playing(V.page)))
	ok('so does the phone', await until(async () => (await playing(W.page)).filter((x) => x.w > 0).length === 2, 25000))
	ok('no camera or microphone of the audience runs', await V.page.evaluate(() => !window.__rtvCall.mic && !window.__rtvCall.cam && window.__rtvCall.seat))
	ok('there is no button for them either', await V.page.locator('[aria-label*="Camera"], [aria-label*="nmute"], [aria-label*="Share your screen"]').count() === 0)
	ok('the stage shows only those who speak', await A.page.locator('.rtv-stage .rtv-tile').count() === 2)
	ok('both are counted as watching', await until(async () => (await A.page.textContent('.rtv-onair em')).includes('2')))
	for (const [n, m, p, b] of [['write in the chat', 'POST', '/messages', { body: 'hello' }], ['mark a decision', 'POST', '/moments', { kind: 'decision', body: 'x' }], ['go live', 'POST', '/cast/live'], ['step up uninvited', 'POST', '/cast/stage', { sid: vs, on: true }], ['send speech', 'POST', '/speech', {}]]) { const r = await raw(V, m, p, b); ok(`the server refuses: ${n}`, r.status === 403 || r.status === 401, r.status) }
	await new Promise((r) => setTimeout(r, 2600)); await shot(A, '4-live'); await shot(V, '4-watch'); await shot(W, '4-watch-phone')
	// Questions
	const ask = async (p, x, quiet) => { if (!await p.page.locator('.rtv-asks textarea').count()) await p.page.click('.watch .ask'); await p.page.fill('.rtv-asks textarea', x); if (quiet) await p.page.locator('.rtv-asks form [role=switch], .rtv-asks form input[type=checkbox]').first().click({ force: true }); await p.page.click('.rtv-asks form .go') }
	await ask(V, 'When does the new library open?'); await ask(W, 'Can I bring my dog?', true)
	ok('the asker sees that it waits', await has(V, '.rtv-asks li.wait'))
	await new Promise((r) => setTimeout(r, 3500))
	ok('nobody else in the audience sees it', await W.page.locator('text=When does the new library open?').count() === 0)
	ok('nor does a speaker who does not moderate', !(await M.page.evaluate(() => JSON.stringify(window.__rtvCall.conn.cast.asks))).includes('library'))
	await A.page.locator('footer').getByRole('button', { name: /^Chat, / }).click(); await A.page.locator('.rtv-ptabs').getByRole('tab', { name: 'Livestream' }).click()
	ok('the moderator reads both', await until(async () => await A.page.locator('.rtv-asks ul.new li').count() === 2))
	ok('one without a name, for the moderator too', (await A.page.textContent('.rtv-asks ul.new')).includes('Without a name') && !(await A.page.evaluate(() => JSON.stringify(window.__rtvCall.conn.cast.asks))).includes('Will'))
	await shot(A, '5-moderate')
	await A.page.locator('.rtv-asks ul.new li', { hasText: 'library' }).getByRole('button', { name: 'Allow' }).click()
	ok('allowed, the others see it', await has(W, '.rtv-asks li.open >> text=library'))
	await W.page.locator('.rtv-asks li.open .up').first().click()
	ok('and vote it up', await until(async () => (await V.page.locator('.rtv-asks li.open .up b').first().textContent()) === '1'))
	await W.page.click('.rtv-panel > header .rtv-ib')
	await A.page.locator('.rtv-asks li.open').getByRole('button', { name: 'Onto the screen' }).click()
	ok('the question stands on every screen', await has(V, '.rtv-onscreen') && await has(W, '.rtv-onscreen') && await has(M, '.rtv-onscreen'))
	await A.page.locator('.rtv-asks ul.new li').getByRole('button', { name: 'Decline' }).click()
	ok('a declined one is only told to the asker', await until(async () => W.page.evaluate(() => window.__rtvCall.conn.cast.asks.some((a) => a.state === 'no'))) && !(await V.page.evaluate(() => JSON.stringify(window.__rtvCall.conn.cast.asks))).includes('dog'))
	for (const e of ['👏', '❤️', '🎉', '👏']) await V.page.locator('.cheer button', { hasText: e }).click()
	ok('applause rises on the stage', await has(A, '.rtv-cheers i', 3000)); await shot(M, '6-stage'); await shot(A, '6-question'); await shot(V, '6-question'); await shot(W, '6-question-phone')
	// Up onto the stage and back
	await V.page.click('.watch [aria-label="I would like to speak"]')
	await A.page.locator('.rtv-asks [role=tab]').nth(1).click()
	ok('the moderator sees the hand', await has(A, '.folk .hand')); await shot(A, '7-audience')
	await A.page.locator('.folk .hand').getByRole('button', { name: 'Bring on stage' }).click()
	ok('the viewer is asked', await has(V, '.rtv-invited')); await shot(V, '7-invited')
	ok('and nothing runs before the yes', await V.page.evaluate(() => !window.__rtvCall.mic && !window.__rtvCall.cam))
	await V.page.locator('.rtv-invited .go').click()
	ok('on stage, seen by the others and the audience', await until(async () => (await playing(A.page)).filter((x) => x.w > 0).length === 3, 25000) && await until(async () => (await playing(W.page)).filter((x) => x.w > 0).length === 3, 25000), JSON.stringify(await playing(W.page)))
	await shot(V, '8-up'); await shot(A, '8-up')
	await A.page.locator('.folk li', { hasText: 'Vera' }).getByRole('button', { name: 'Back to the audience' }).click()
	ok('back in the seat, everything off', await has(V, '.rtv-stage.watch') && await until(() => V.page.evaluate(() => !window.__rtvCall.mic && !window.__rtvCall.cam)))
	ok('and still watching', await until(async () => (await playing(V.page)).filter((x) => x.w > 0).length === 2, 25000), JSON.stringify(await playing(V.page)))
	// The end
	await tool(A.page, 'End for everyone')
	ok('the end is the end for all', await has(V, '.rtv-foyer') && await has(W, '.rtv-foyer') && await until(async () => (await V.page.textContent('.rtv-foyer')).includes('is over')))
	await shot(V, '9-over')
	await api(A, 'DELETE', '/r/' + token)
} catch (e) { bad++; console.log('FAIL', e.message.slice(0, 600)); await Promise.all([A, M, V, W].map((p, i) => shot(p, 'fail-' + i).catch(() => {}))) }
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M, V, W].map((p) => p.close()))
