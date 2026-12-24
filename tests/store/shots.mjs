// Takes the pictures behind the presentation from the running app. node tests/store/shots.mjs <dir> [looks|call|plan ...]
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { api, person, problems, tool, URL_, view as pickView } from '../e2e/lib.mjs'
const out = process.argv[2], want = process.argv.slice(3), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), size = { w: 1600, h: 900 }
const shot = (p, n) => p.page.screenshot({ path: `${out}/${n}.png` }).then(() => console.log('ok  ', n))
const tile = (n) => `.rtv-tile[data-name^="${n}" i]`
const enter = async (p, tk) => { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .xl').click(); await p.page.waitForSelector('.rtv-stage') }
const gone = []
const parts = {
	async looks() {
		const A = await person(process.env.WHO ?? 'anna', size), P = A.page; await A.app(); const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space' }); gone.push([A, r.token]); await A.app('/r/' + r.token)
		await P.locator('.rtv-room .acts .go').first().click(); await P.waitForFunction(() => document.querySelector('.rtv-pre video')?.videoWidth > 0); await P.getByRole('button', { name: 'Background and filters' }).click(); await P.locator('.filts.live').waitFor()
		await P.addStyleTag({ content: '.rtv-pre .mirrorbox > :not(video) { visibility: hidden !important }' })
		const snap = (n) => P.locator('.rtv-pre .mirrorbox video').screenshot({ path: `${out}/l-${n}.png` })
		for (const f of ['Painting', 'Pencil', 'Screen print', 'Video tape', 'Hologram', 'Pixels', 'Old photo', 'Heat', 'Neon']) { await P.locator('.filts button', { hasText: f }).click(); await sleep(500); await snap(f.replaceAll(' ', '')) }
		await P.locator('.filts button', { hasText: 'Natural' }).click(); await P.getByRole('radio', { name: 'Studio' }).click(); await sleep(4000)
		for (const b of ['Morning forest', 'Beach at sunset', 'City at night', 'In orbit', 'Northern lights', 'Library', 'Under the sea', 'Winter night', 'Rain on the window', 'Among the stars']) { await P.getByRole('radio', { name: b }).click(); await sleep(1300); await snap(b.replaceAll(' ', '')) }
		console.log('ok   looks', A.id); await api(A, 'DELETE', '/r/' + r.token)
		await A.close()
	},
	async rooms() {
		const A = await person(process.env.WHO ?? 'anna', size), P = A.page; await A.app(); const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space' }); gone.push([A, r.token]); await A.app('/r/' + r.token)
		await P.locator('.rtv-room .acts .go').first().click(); await P.waitForFunction(() => document.querySelector('.rtv-pre video')?.videoWidth > 0); await P.getByRole('button', { name: 'Background and filters' }).click()
		await P.getByRole('radio', { name: 'Office at dusk' }).click(); await sleep(4000); await shot(A, 'pick')
		await P.addStyleTag({ content: '.rtv-pre .mirrorbox > :not(video) { visibility: hidden !important }' })
		for (const b of ['Bright office', 'Office at dusk', 'Morning light', 'Reception with your logo', 'Conference room', 'Quiet study', 'Wall of books', 'Brick loft', 'Recording studio', 'Green wall', 'Conference stage', 'Hall of the round table', 'Knight’s chamber', 'Dark slate', 'Art gallery', 'News studio', 'Panelled office', 'Bright practice', 'Office in the mountains']) { await P.getByRole('radio', { name: b }).click(); await sleep(1300); await P.locator('.rtv-pre .mirrorbox video').screenshot({ path: `${out}/l-${b.replace(/\W/g, '')}.png` }) }
		console.log('ok   rooms', A.id); await api(A, 'DELETE', '/r/' + r.token); await A.close()
	},
	async chat() {
		const [A, M, S] = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x, { ...size, sharp: 2 }))); await Promise.all([A, M, S].map((p) => p.app('/chat')))
		const room = (name, more) => api(A, 'POST', '/rooms', { kind: 'space', chat: true, name, members: ['marco', 'sofia'], ...more }), say = (p, t, body, more = {}) => api(p, 'POST', `/r/${t}/messages`, { body, ...more })
		const [w, l, g] = [await room('Winter market'), await room('Lantern makers'), await room('Harbour concert')]; await say(S, w.token, 'The stalls are booked until Sunday'); await say(M, l.token, 'Forty lanterns are ready 🏮')
		const d = await api(A, 'POST', '/chats/direct', { uid: 'marco' }), e = await api(A, 'POST', '/chats/direct', { uid: 'sofia' }); await say(M, d.token, 'Coffee before the rehearsal?'); await say(S, e.token, 'Thank you! ❤️')
		const q = await say(M, g.token, 'Where do we put the big stage?'); await say(S, g.token, 'On quay 4, close to the power', { thread: q.id }); await say(A, g.token, 'Then nobody has to cross the road', { thread: q.id })
		const x = await say(S, g.token, 'The *posters* are printed, they look wonderful'); await api(A, 'POST', `/r/${g.token}/messages/${x.id}/react`, { emoji: '🎉' }); await api(M, 'POST', `/r/${g.token}/messages/${x.id}/react`, { emoji: '🎉' })
		await say(A, g.token, 'Great! Shall we go through the evening once?'); await api(M, 'POST', `/r/${g.token}/meet`); await say(A, g.token, 'See you there')
		await A.app('/chat/' + g.token); await A.page.locator('.rtv-chat .main article', { hasText: 'See you there' }).waitFor(); await A.page.locator('.main .thr').first().click(); await sleep(1800); await A.page.locator('.rtv-install .x, .rtv-inst .x').first().click({ timeout: 800 }).catch(() => {}); await sleep(500); await shot(A, 'chat')
		await S.page.setViewportSize({ width: 390, height: 820 }); await S.app('/chat/' + g.token); await S.page.locator('.rtv-chat .main article', { hasText: 'See you there' }).waitFor(); await sleep(1500); await shot(S, 'chatphone')
		await S.app('/chat'); await S.page.locator('.rtv-list li button').first().waitFor(); await sleep(1200); await shot(S, 'chatlist')
		for (const r of [w, l, g]) await api(A, 'DELETE', '/r/' + r.token); await Promise.all([A, M, S].map((p) => p.close()))
	},
	async call() {
		const all = await Promise.all(['anna', 'marco', 'sofia', 'jonas'].map((x) => person(x, size))), [A, M, S, J] = all; await A.app()
		const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space', members: ['marco', 'sofia', 'jonas'] }); for (const p of all) await enter(p, r.token)
		for (const p of all) await p.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 4 && !document.querySelector('.rtv-tile .link'), null, { timeout: 25000 })
		const view = (n) => pickView(A, n)
		await view('Round table'); await sleep(9000); await shot(A, 'table')
		await view('Constellation'); await sleep(9000); await shot(A, 'stars')
		await view('Everyone'); await A.page.keyboard.press('r'); await A.page.locator('.rtv-again .wave').waitFor(); await sleep(3500); await shot(A, 'again'); await A.page.keyboard.press('r')
		for (const p of [M, S, J]) { await p.page.getByRole('button', { name: 'React' }).first().click(); await p.page.getByRole('button', { name: p === J ? 'Hard to hear' : 'Slower, please' }).click() }
		await A.page.getByRole('button', { name: 'React' }).first().click(); await sleep(900); await shot(A, 'signs'); await A.page.getByRole('button', { name: 'React' }).first().click()
		await A.page.locator(tile('marco')).hover(); await A.page.locator(tile('marco') + ' .wb').click(); await M.page.getByRole('button', { name: 'Answer quietly' }).click({ timeout: 12000 }); await A.page.mouse.move(800, 896); await sleep(2500); await shot(A, 'whisper'); await A.page.getByRole('button', { name: 'Back to everyone' }).click()
		await api(A, 'DELETE', '/r/' + r.token); await Promise.all(all.map((p) => p.close()))
	},
	async news() {
		const all = await Promise.all(['anna', 'marco', 'sofia', 'jonas'].map((x) => person(x, size))), [A, M, S, J] = all, P = A.page; await A.app()
		const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space', members: ['marco', 'sofia', 'jonas'] }); for (const p of all) await enter(p, r.token)
		for (const p of all) await p.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 4 && !document.querySelector('.rtv-tile .link'), null, { timeout: 25000 })
		const more = tool
		await more(A, 'The sword goes round'); await J.page.keyboard.press('h'); await S.page.keyboard.press('h'); await P.locator('.rtv-swordbar').getByRole('button', { name: 'Pass it on' }).click(); await P.mouse.move(800, 896); await sleep(6500); await shot(A, 'sword'); await P.getByRole('button', { name: 'Put the sword away' }).click(); for (const p of [J, S]) await p.page.keyboard.press('h')
		await more(A, 'Board'); await P.locator('.rtv-board').waitFor(); await sleep(1500); const tool = (n) => P.locator('.rtv-board').getByRole('button', { name: n, exact: true }).click(), b = await P.locator('.rtv-board .page').boundingBox(), at = (x, y) => [b.x + b.width * x, b.y + b.height * y]
		const line = async (f, n = 40) => { await P.mouse.move(...at(...f(0))); await P.mouse.down(); for (let i = 1; i <= n; i++) await P.mouse.move(...at(...f(i / n))); await P.mouse.up() }
		await tool('Dark slate'); await tool('Yellow'); await line((k) => [.10 + k * .36, .62 - Math.sin(k * Math.PI) * .28]); for (const x of [.16, .22, .28, .34, .40]) await line((k) => [x, .62 - k * Math.sin((x - .10) / .36 * Math.PI) * .28], 10)
		await tool('White'); await line((k) => [.07 + k * .42, .62], 12); await tool('Blue'); for (const y of [.70, .76]) await line((k) => [.06 + k * .44, y + Math.sin(k * 22) * .012], 70)
		await tool('Red'); await tool('Arrow'); await line((k) => [.66 - k * .15, .30 + k * .16], 8)
		for (const [x, y, c, w] of [[.68, .14, 'Yellow', 'Stage on quay 4!'], [.80, .42, 'Green', 'Rain: big hall'], [.62, .60, 'Blue', 'Boats for 300 people?']]) { await P.keyboard.press('Tab'); await tool('Sticky note'); await P.locator('.rtv-board .inks').getByRole('button').nth({ Yellow: 0, Green: 3, Blue: 4 }[c]).click(); await P.mouse.click(...at(x + .07, y + .12)); await sleep(150); await P.keyboard.type(w); await sleep(200) }
		await sleep(700); await P.mouse.move(800, 896); await sleep(700); await shot(A, 'board'); for (const p of all) await p.page.locator('.rtv-board').getByRole('button', { name: 'Close the board for me' }).click()
		await P.evaluate(() => { navigator.mediaDevices.getDisplayMedia = async () => { const c = Object.assign(document.createElement('canvas'), { width: 1600, height: 900 }), g = c.getContext('2d'); const d = () => { const l = g.createLinearGradient(0, 0, 1600, 900); l.addColorStop(0, '#fff6e4'); l.addColorStop(1, '#ffd9b0'); g.fillStyle = l; g.fillRect(0, 0, 1600, 900); for (const [i, h] of [170, 260, 330, 470, 610].entries()) { g.fillStyle = ['#8a7ff0', '#7a6eea', '#6a5ce0', '#ff8a5c', '#ff6b5e'][i]; g.beginPath(); g.roundRect(110 + i * 160, 830 - h, 118, h, [22, 22, 0, 0]); g.fill() } g.fillStyle = '#2b1c38'; g.font = '700 92px sans-serif'; g.fillText('Three times', 110, 150); g.fillText('the audience', 110, 245) }; d(); setInterval(d, 60); return c.captureStream(15) } })
		await P.locator('footer').getByRole('button', { name: 'Share your screen' }).click(); await P.getByRole('button', { name: 'Stand in front of it' }).click(); await sleep(4000); await M.page.mouse.move(800, 896); await sleep(600); await shot(M, 'front'); await P.locator('footer').getByRole('button', { name: 'Stop sharing' }).click(); await sleep(1500)
		// The words are written by hand here, so the picture is about something.
		await P.evaluate(() => { window.speechSynthesis.speak = (u) => { setTimeout(() => u.onstart?.(), 10) }; const T = { 'El puerto cierra el lunes por la tarde.': 'The harbour closes on Monday afternoon.', 'Entonces montamos el escenario el domingo.': 'Then we build the stage on Sunday.' }; window.Translator = { availability: async () => 'available', create: async () => ({ translate: async (s) => T[s] ?? s }) }; const c = window.__rtvCall; const real = Object.getPrototypeOf(c).caption; c.caption = () => {}; c.writeMe = false; void real })
		for (const p of [M, S, J]) await p.page.evaluate(() => { window.__rtvCall.writeMe = false })
		await more(A, 'Captions and translation'); await P.getByRole('radio', { name: 'Read aloud' }).click(); await P.locator('.rtv-caps select').selectOption('en'); await P.locator('.tell button', { hasText: 'Fine' }).click(); await sleep(5500)
		for (const [p, w] of [[S, 'El puerto cierra el lunes por la tarde.'], [M, 'Entonces montamos el escenario el domingo.']]) { const sid = await p.page.evaluate(() => window.__rtvCall.conn.sid); await P.evaluate(([sid, body]) => { const c = window.__rtvCall; c.captions = [...c.captions, { sid, n: 90000 + body.length, id: 0, body, lang: 'es', end: true, at: c.conn.now() }]; c.conn.emit() }, [sid, w]); await sleep(500) }
		await P.mouse.move(800, 896); await sleep(1200); await shot(A, 'follow')
		await api(A, 'DELETE', '/r/' + r.token); await Promise.all(all.map((p) => p.close()))
	},
	async sky() {
		const all = await Promise.all(['anna', 'marco', 'sofia', 'jonas'].map((x) => person(x, size))), [A, M] = all; await A.app()
		const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space', members: ['marco', 'sofia', 'jonas'] }), R = '/r/' + r.token; for (const p of all.filter((x) => x !== M)) await enter(p, r.token)
		await tool(A.page, /Blow the horn/); await A.page.getByLabel('Why?').fill('Five minutes for the budget, please'); await A.page.locator('.rtv-hornc .go').click(); await A.page.locator('.rtv-hornc.blown').waitFor(); await sleep(1100); await shot(A, 'horn')
		await enter(M, r.token); await sleep(2500); await api(A, 'POST', R + '/rounds', { question: 'What do you take with you?', sky: true }); const id = (await api(A, 'GET', R + '/state')).rounds.at(-1).id; for (const p of all) await p.page.locator('.rtv-sky').waitFor()
		for (const [i, w] of ['We are really doing this!', 'I order the lanterns tomorrow', 'Thank you, Jonas, for the boats', 'See you on the big stage'].entries()) await api(all[i], 'POST', `${R}/rounds/${id}/answer`, { body: w })
		await A.page.locator('.rtv-sky.up').waitFor(); await A.page.mouse.move(800, 896); await sleep(8500); await shot(A, 'sky'); await api(A, 'DELETE', R); await Promise.all(all.map((p) => p.close()))
	},
	async rites() {
		const all = await Promise.all(['anna', 'marco', 'sofia', 'jonas'].map((x) => person(x, size))), [A] = all; await A.app()
		const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space', members: ['marco', 'sofia', 'jonas'] }), R = '/r/' + r.token; for (const p of all) await enter(p, r.token)
		for (const p of all) await p.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 4 && !document.querySelector('.rtv-tile .link'), null, { timeout: 25000 })
		await api(A, 'PUT', R + '/grail', { text: 'Date, stage and budget of the concert are fixed' }); await api(A, 'POST', R + '/moments', { kind: 'decision', body: 'The concert is on 20 June, on the big stage.' })
		const id = (await api(A, 'GET', R + '/state')).moments.at(-1).id; await api(A, 'POST', R + '/seal', { id }); for (const p of all) await p.page.locator('.rtv-seal').waitFor()
		for (const p of all) { await sleep(300); await api(p, 'POST', `${R}/seal/${id}`, { yes: true }) } await A.page.locator('.rtv-seal.done').waitFor(); await A.page.mouse.move(800, 896); await sleep(2600); await shot(A, 'seal'); await A.page.locator('.rtv-seal.done button').click()
		for (const p of all.slice(1)) await api(p, 'POST', R + '/grail/yes', { yes: true, goal: 'Date, stage and budget of the concert are fixed' }); await A.page.locator('.rtv-feast').waitFor(); await A.page.mouse.move(800, 896); await sleep(4200); await shot(A, 'grail')
		await api(A, 'DELETE', R); await Promise.all(all.map((p) => p.close()))
	},
	async joust() {
		const all = await Promise.all(['anna', 'marco', 'sofia', 'jonas'].map((x) => person(x, size))), [A, M, S, J] = all; await A.app()
		const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space', members: ['marco', 'sofia', 'jonas'] }), R = '/r/' + r.token; for (const p of all) await enter(p, r.token)
		await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 4 && !document.querySelector('.rtv-tile .link'), null, { timeout: 25000 })
		const { id } = await api(A, 'POST', R + '/joust', { a: 'Open air by the harbour', b: 'Inside the old brewery' }), go = (p, state, side, why = '') => api(p, 'POST', `${R}/joust/${id}`, { state, side, why })
		await go(A, 'first', 1, 'x'); await go(M, 'first', 2, 'y'); await go(S, 'first', 2, 'z'); await go(J, 'first', 2); await go(M, 'second', 1); await go(S, 'second', 1); await go(J, 'second', 2); await A.page.locator('.rtv-joust.second').waitFor(); await sleep(1500); await go(A, 'second', 1)
		await A.page.locator('.rtv-joust.fin').waitFor({ timeout: 15000 }); await A.page.mouse.move(800, 896); await sleep(260); await shot(A, 'joust'); await api(A, 'DELETE', R); await Promise.all(all.map((p) => p.close()))
	},
	async knight() {
		const all = await Promise.all(['anna', 'marco', 'sofia', 'jonas'].map((x) => person(x, size))), [A, M, S] = all, php = (...a) => execFileSync('docker', ['exec', '-u', 'www-data', 'nc-roundtable', 'php', '/tmp/merlin.php', ...a]); await A.app(); execFileSync('docker', ['cp', '-q', new URL('../e2e/merlin.php', import.meta.url).pathname, 'nc-roundtable:/tmp/merlin.php']); php('ai')
		const r = await api(A, 'POST', '/rooms', { name: 'Summer party', kind: 'space', members: ['marco', 'sofia', 'jonas'] }), R = '/r/' + r.token, task = (b) => api(A, 'POST', R + '/moments', { kind: 'task', ...b }), started = () => A.page.waitForFunction(() => window.__rtvCall && document.querySelector('.rtv-stage')).then(() => sleep(1500))
		await enter(A, r.token); await started(); await task({ body: 'Order fifty lanterns for the harbour', assignee: 'jonas' }); await task({ body: 'Find out what a band costs', assignee: 'sofia', due: '2027-01-15' }); await task({ body: 'Send the letter to the neighbours', assignee: 'marco', due: '2027-01-08' }); await task({ body: 'Ask the town hall for two tents', assignee: 'anna' }); await api(A, 'POST', R + '/call/end'); await sleep(1500)
		for (const p of all) await enter(p, r.token)
		await started(); await api(A, 'POST', R + '/quests', { on: true }); await A.page.locator('.rtv-quests .banner').nth(3).waitFor(); await sleep(3000); const q = (await api(A, 'GET', R + '/state')).call.quests; await api(A, 'POST', `${R}/quests/${q.find((x) => x.who === 'anna').id}`, { what: 'done' }); await A.page.mouse.move(800, 896); await sleep(650); await shot(A, 'quests'); await api(A, 'POST', R + '/quests', { on: false })
		const { id } = await api(A, 'POST', R + '/knight', { body: 'We celebrate in the harbour garden on 20 June.' }); await A.page.locator('.rtv-knight.fight li').first().waitFor(); await api(A, 'POST', `${R}/knight/${id}`, { blow: 0, text: 'We hire two tents. Anna asks the town hall this week.' }); await sleep(3500); await shot(A, 'knight')
		await api(A, 'DELETE', R); php('noai'); await Promise.all(all.map((p) => p.close()))
	},
	async realm() {
		const A = await person('anna', size), php = (...a) => execFileSync('docker', ['exec', '-u', 'www-data', 'nc-roundtable', 'php', '/tmp/merlin.php', ...a]); await A.app()
		const r = await api(A, 'POST', '/rooms', { name: 'Summer party', kind: 'space' }), R = '/r/' + r.token; execFileSync('docker', ['cp', '-q', new URL('../e2e/merlin.php', import.meta.url).pathname, 'nc-roundtable:/tmp/merlin.php']); php('ai')
		await enter(A, r.token); await A.page.evaluate(() => { window.__rtvCall.writeMe = false }); await api(A, 'POST', R + '/transcript', { on: true })
		for (const [n, l] of [['Marco', 'So the harbour garden it is, agreed.'], ['Sofia', 'The budget is three thousand euros, is that enough?'], ['Marco', 'And what if there is rain that evening?'], ['Anna', 'We could hire two tents.'], ['Sofia', 'I would love a band.'], ['Anna', 'Everybody brings something for the grill.'], ['Marco', 'Fine, the date is the twentieth of June.']]) php('say', r.token, n, l)
		await tool(A.page, /Map of the realm/)
		await A.page.locator('.rtv-realm .tags li').nth(6).waitFor({ timeout: 25000 }); await sleep(5000); await A.page.locator('.rtv-realm .tags').getByRole('button', { name: /Thunderstorm/ }).click(); await sleep(2200); await A.page.mouse.move(800, 896); await shot(A, 'realm')
		await api(A, 'DELETE', R); php('noai'); await A.close()
	},
	async merlin() {
		const all = await Promise.all(['anna', 'marco', 'sofia', 'jonas'].map((x) => person(x, size))), [A] = all; await A.app()
		const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space', members: ['marco', 'sofia', 'jonas'] }), php = (...a) => execFileSync('docker', ['exec', '-u', 'www-data', 'nc-roundtable', 'php', '/tmp/merlin.php', ...a])
		execFileSync('docker', ['cp', '-q', new URL('../e2e/merlin.php', import.meta.url).pathname, 'nc-roundtable:/tmp/merlin.php']); php('ai')
		php('old', r.token, '20', 'The lanterns along the harbour wall will be gold.', 'I would say gold lanterns along the harbour wall, that looks warm on the water.')
		for (const p of all) await enter(p, r.token)
		for (const p of all) { await p.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 4 && !document.querySelector('.rtv-tile .link'), null, { timeout: 25000 }); await p.page.evaluate(() => { window.__rtvCall.writeMe = false }) }
		await api(A, 'POST', `/r/${r.token}/transcript`, { on: true }); await A.page.locator('.tell button', { hasText: 'Fine' }).click(); await A.page.locator('.rtv-caps').getByRole('button', { name: 'Close the captions' }).click().catch(() => {})
		await sleep(1500); php('say', r.token, 'Marco', 'I think we should make the lanterns blue, blue fits the harbour much better.'); await A.page.locator('.rtv-merlin').waitFor({ timeout: 25000 }); await A.page.mouse.move(800, 896); await sleep(3500); await shot(A, 'merlin')
		await api(A, 'DELETE', '/r/' + r.token); php('noai'); await Promise.all(all.map((p) => p.close()))
	},
	async chair() {
		const all = await Promise.all(['anna', 'marco', 'sofia', 'jonas'].map((x) => person(x, size))), [A, M, S, J] = all; await A.app()
		const r = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space', members: ['marco', 'sofia', 'jonas'], points: [{ title: 'Stage', minutes: 15 }, { title: 'Boats', minutes: 10 }] })
		const state = () => api(A, 'GET', `/r/${r.token}/state`); if (!(await state()).points.length) await api(A, 'POST', `/r/${r.token}/points`, { title: 'Stage', minutes: 15 })
		await M.app('/r/' + r.token); await M.page.locator('.rtv-extra > summary').first().click(); await M.page.locator('.rtv-leave').first().click(); await sleep(1500); await M.page.click('.rtv-studio .go'); await M.page.locator('.rtv-studio .on').waitFor(); await sleep(9000); await M.page.click('.rtv-studio .stop'); await M.page.click('.rtv-studio .go'); await M.page.locator('.rtv-chairs li').waitFor({ timeout: 40000 }); await M.app()
		const c = (await state()).chairs[0]
		// The words are written by hand here, so the picture is about something.
		execFileSync('docker', ['exec', 'nc-roundtable-db', 'psql', '-U', 'nc', '-d', 'nc', '-qc', `update oc_rtv_chairs set body='I am on the train, so here is my part: take the big stage, I pay for it.', lang='en' where id=${+c.id}`])
		for (const p of [A, S, J]) await enter(p, r.token)
		await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 3 && !document.querySelector('.rtv-tile .link'), null, { timeout: 25000 })
		await api(A, 'POST', `/r/${r.token}/points/${c.pointId}/go`); await A.page.locator('.rtv-offer .go').click(); await A.page.locator('.rtv-speaks .words').waitFor(); await A.page.mouse.move(800, 896); await sleep(3200); await shot(A, 'chair')
		await api(A, 'DELETE', '/r/' + r.token); await Promise.all(all.map((p) => p.close()))
	},
	async minutes() {
		const A = await person('anna', size); await A.app(); const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'space', members: ['marco', 'sofia'] })
		execFileSync('docker', ['exec', '-i', '-u', 'www-data', 'nc-roundtable', 'php', '--', tk], { input: readFileSync(new URL('minutes.php', import.meta.url)) })
		await A.page.setViewportSize({ width: 1600, height: 1300 }); await A.app('/r/' + tk); await A.page.getByRole('tab', { name: 'Meeting notes' }).click(); await A.page.locator('.rtv-proto .sum3').waitFor(); await sleep(1200); await A.page.locator('.rtv-proto').screenshot({ path: `${out}/minutes.png` }); console.log('ok   minutes')
		await A.page.getByRole('button', { name: 'Make a poster of it' }).click(); await A.page.locator('.rtv-poster .rtv-btn.go:enabled').waitFor(); await sleep(500); writeFileSync(`${out}/poster.png`, Buffer.from((await A.page.evaluate(() => document.querySelector('.rtv-poster canvas').toDataURL('image/png'))).split(',')[1], 'base64')); console.log('ok   poster')
		await api(A, 'DELETE', '/r/' + tk); await A.close()
	},
	async plan() {
		const [A, M, S] = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x, { ...size, sharp: 2 }))); await A.app()
		const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Harbour concert', kind: 'meeting', start: Math.floor(Date.now() / 1000) + 5400, members: ['marco', 'sofia'], points: [['Budget for the stage', 20], ['Date', 10], ['Name', 8], ['Posters', 8], ['Music', 14]].map(([title, minutes]) => ({ title, minutes })) })
		const st = await api(A, 'GET', `/r/${tk}/state`), id = (n) => st.points.find((p) => p.title === n).id, say = (p, n, stance) => api(p, 'POST', `/r/${tk}/points/${id(n)}/stance`, { stance })
		await api(M, 'POST', `/r/${tk}/messages`, { body: 'I have read everything. The date works for me.' }).catch(() => {}); await say(M, 'Date', 'ok'); await say(S, 'Date', 'ok'); await say(S, 'Music', 'talk')
		await A.app('/r/' + tk); await sleep(1500); await A.page.locator('.rtv-howto .x').click({ timeout: 2500 }).catch(() => {}); await sleep(2500); await shot(A, 'plan'); await A.app(); await A.page.locator('.rtv-tables').waitFor(); await sleep(1800); await shot(A, 'home'); await A.app('/r/' + tk); await sleep(2500); await say(A, 'Date', 'ok'); await A.page.waitForSelector('.rtv-b.gone', { timeout: 15000 }).catch(() => {}); await sleep(600); await shot(A, 'melt')
		await api(A, 'DELETE', '/r/' + tk)
		const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(11, 0, 0, 0)
		await A.page.goto(`${URL_}/index.php/apps/calendar/timeGridWeek/${d.toISOString().slice(0, 10)}/new/popover/0/${d / 1000}/${d / 1000 + 3600}`); const pop = A.page.locator('.event-popover, .popover').first()
		const add = pop.getByRole('button', { name: 'Add a Round Table video call' }); await add.waitFor({ timeout: 25000 }); await pop.locator('.property-title input, input[type=text]').first().fill('Harbour concert'); await sleep(900); await shot(A, 'calendar'); await add.click(); await sleep(1500)
		await A.page.evaluate(() => { for (const x of document.querySelectorAll('a, input, textarea')) { if (x.value?.includes('localhost')) x.value = x.value.replace(/http:\/\/localhost:\d+/g, 'https://cloud.example.com'); for (const n of x.childNodes) if (n.nodeType === 3) n.data = n.data.replace(/http:\/\/localhost:\d+/, 'https://cloud.example.com').replace(/(\/r\/\w{4})\w+/, '$1') } }); await shot(A, 'calendar2')
		await Promise.all([A, M, S].map((p) => p.close()))
	},
}
for (const k of want.length ? want : Object.keys(parts)) await parts[k]().catch((e) => { console.log('FAIL', k, String(e.message).split('\n').slice(0, 3).join(' ')); process.exitCode = 1 })
console.log('problems', [...new Set(problems)]); process.exit()
