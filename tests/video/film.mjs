// Plays a whole meeting and films it, scene by scene. node tests/video/film.mjs <dir>  (then cut.py makes the film)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { api, person, problems, URL_ } from '../e2e/lib.mjs'
const out = process.argv[2]; rmSync(out + '/f', { recursive: true, force: true }); mkdirSync(out + '/f', { recursive: true })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), size = { w: 1600, h: 900 }
const [A, M, S, J] = await Promise.all(['anna', 'marco', 'sofia', 'jonas'].map((x) => person(x, size)))
for (const p of [A, J]) await p.ctx.addInitScript(() => addEventListener('DOMContentLoaded', () => {
	const c = document.createElement('div'); c.id = 'film-cursor'; c.innerHTML = '<svg width="30" height="30" viewBox="0 0 24 24"><path d="M5 2.500 19 13.500l-6.300.6 3.600 6.700-2.700 1.400-3.500-6.800L5.700 20Z" fill="#111" stroke="#fff" stroke-width="1.600" stroke-linejoin="round"/></svg>'
	c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(800px,960px)'; document.documentElement.append(c)
	addEventListener('mousemove', (e) => { c.style.transform = `translate(${e.clientX - 5}px,${e.clientY - 3}px)` }, true)
	addEventListener('mousedown', () => c.firstChild.animate([{ transform: 'scale(1)' }, { transform: 'scale(.72)' }, { transform: 'scale(1)' }], 260), true)
}))
// Marco shares a drawn poster instead of a screen.
await M.ctx.addInitScript(() => { const go = () => { navigator.mediaDevices.getDisplayMedia = async () => { const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const g = c.getContext('2d'); let k = 0; const draw = () => { k++; g.fillStyle = '#f7efe0'; g.fillRect(0, 0, 1600, 900); for (let i = 0; i < 7; i++) { g.beginPath(); g.fillStyle = ['#e0644e', '#f0b63f', '#3f7f91', '#7560a8', '#6c9a72', '#ff9d7a', '#22314f'][i]; const r = 90 + i * 22; g.arc(1130 + Math.cos(k / 50 + i * 0.9) * (90 + i * 26), 450 + Math.sin(k / 50 + i * 0.9) * (70 + i * 22), r * 0.62, 0, 7); g.fill() } g.fillStyle = '#22314f'; g.font = '800 150px Bricolage, sans-serif'; g.fillText('Spring', 110, 360); g.fillText('begins', 110, 510); g.font = '500 46px Bricolage, sans-serif'; g.fillText('21 March, town square', 118, 610); g.font = '500 30px sans-serif'; g.fillStyle = '#6b6f80'; g.fillText('Poster, draft 3', 118, 800); requestAnimationFrame(draw) }; draw(); return c.captureStream(20) } }; if (navigator.mediaDevices) go() })

const at = new Map(), cuts = []
const glide = async (p, x, y) => { const f = at.get(p) ?? { x: 800, y: 960 }, n = 22; for (let i = 1; i <= n; i++) { const k = i / n, e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2; await p.page.mouse.move(f.x + (x - f.x) * e, f.y + (y - f.y) * e); await sleep(12) } at.set(p, { x, y }) }
const tap = async (p, l) => { l = typeof l === 'string' ? p.page.getByRole('button', { name: l }).first() : l; await l.waitFor(); await l.scrollIntoViewIfNeeded().catch(() => {}); const b = await l.boundingBox(); await glide(p, b.x + b.width / 2, b.y + b.height / 2); await sleep(130); await p.page.mouse.down(); await sleep(60); await p.page.mouse.up(); await sleep(150) }
const type = (p, s) => p.page.keyboard.type(s, { delay: 34 })
let skips = []
/** Waiting for a server is cut out of the film. */
const fast = async (p) => { const a = Date.now() / 1000 + 0.4; try { return await p } finally { const b = Date.now() / 1000; if (b > a) skips.push([a, b]) } }
/** Films what fn does on this person's screen. */
const scene = async (id, p, title, text, fn) => {
	const dir = `${out}/f/${id}`; mkdirSync(dir, { recursive: true })
	const cdp = await p.ctx.newCDPSession(p.page), frames = []; let n = 0
	cdp.on('Page.screencastFrame', (e) => { cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {}); const f = `${String(n++).padStart(5, '0')}.jpg`; frames.push([f, e.metadata.timestamp]); writeFileSync(`${dir}/${f}`, Buffer.from(e.data, 'base64')) })
	await p.page.bringToFront(); await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 88, maxWidth: size.w, maxHeight: size.h, everyNthFrame: 2 })
	let err = ''; skips = []
	try { await fn() } catch (e) { err = String(e.message).split('\n').slice(0, 3).join(' | '); await p.page.screenshot({ path: `${out}/err-${id}.png` }).catch(() => {}) }
	const end = Date.now() / 1000; await cdp.send('Page.stopScreencast'); await cdp.detach()
	cuts.push({ id, title, text, frames, end, skips }); console.log(err ? 'FAIL' : 'ok  ', id, frames.length + ' frames', err)
}
const more = async (p, t) => { await tap(p, 'More'); await sleep(250); await tap(p, p.page.locator('.rtv-more button', { hasText: t })) }

await A.app(); await A.page.waitForSelector('.rtv-home h1')
for (const p of [A, M, S, J]) { if (p !== A) await p.app(); for (const r of (await api(p, 'GET', '/home?from=0&to=1')).rooms) await api(p, 'DELETE', '/r/' + r.token) }
const now = Math.floor(Date.now() / 1000)
for (const [name, h, pts] of [['Website relaunch', 3600, [{ title: 'Structure', minutes: 15 }, { title: 'Photos', minutes: 10 }, { title: 'Text', minutes: 20 }, { title: 'Go live', minutes: 8 }, { title: 'Forms', minutes: 6 }]], ['Volunteers', 86400, [{ title: 'Shifts', minutes: 20 }]]]) await api(A, 'POST', '/rooms', { name, kind: 'meeting', start: now + h, calendar: true, members: ['marco', 'sofia'], points: pts })
await A.app(); await A.page.waitForSelector('.rtv-hero'); await sleep(1800)
await scene('01', A, 'Your day', 'Every point of a meeting is a drop. Its size is its minutes.', async () => { await sleep(700); await glide(A, 1010, 420); await glide(A, 1330, 330); await sleep(900) })
await scene('02', A, 'Plan in seconds', 'Type points and minutes. The length follows by itself.', async () => {
	await tap(A, 'Plan a meeting'); await A.page.getByLabel('What is it about?').click(); await type(A, 'Spring festival')
	for (const x of ['mar', 'sof', 'jon']) { await A.page.getByLabel('Add people').fill(x); await A.page.locator('#rtv-hits li').first().click() }
	const i = A.page.locator('.rtv-compose input[placeholder^="For example"]'); await i.click(); for (const l of ['Budget 20', 'Date 15', 'Name 10', 'Poster 10']) { await type(A, l); await A.page.keyboard.press('Enter'); await sleep(420) }
	await sleep(1200) })
const start = Math.floor(Date.now() / 1000) + 200
await A.page.keyboard.press('Escape')
const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Spring festival', kind: 'meeting', start, guests: true, lobby: true, calendar: true, autoShrink: true, members: ['marco', 'sofia', 'jonas'], points: [{ title: 'Budget', minutes: 20 }, { title: 'Date', minutes: 15 }, { title: 'Name', minutes: 10 }, { title: 'Poster', minutes: 10 }] })
const st = await api(A, 'GET', `/r/${tk}/state`), id = (t) => st.points.find((p) => p.title === t).id
await Promise.all([A, M, S, J].map((p) => p.app('/r/' + tk).then(() => p.page.waitForSelector('.rtv-room h1')))); await sleep(1600)
await scene('03', A, 'Meetings that shrink', 'Who agrees melts into the drop. When all agree, it evaporates.', async () => {
	for (const p of [M, S, J]) { await api(p, 'POST', `/r/${tk}/points/${id('Name')}/stance`, { stance: 'ok' }); await sleep(500) }
	await tap(A, A.page.locator('.rtv-b', { hasText: 'Name' }).locator('text').first()); await sleep(1400); await tap(A, A.page.locator('.choice .ok')); await A.page.locator('.rtv-b.gone').waitFor({ timeout: 6000 }); await sleep(2900) })
await A.page.goto(URL_ + '/index.php/apps/calendar/timeGridDay/now'); await A.page.locator('.fc-event', { hasText: 'Spring festival' }).first().waitFor({ timeout: 15000 }).catch(() => {}); await sleep(900)
await scene('04', A, 'The calendar gets shorter too', '45 minutes instead of 55, for everybody who was invited.', async () => { const b = await A.page.locator('.fc-event', { hasText: 'Spring festival' }).first().boundingBox(); await glide(A, b.x + 330, b.y + b.height / 2); await sleep(2100) })
await scene('05', J, 'Call me when this starts', 'Only one topic is yours? Stay out until it comes up.', async () => { await tap(J, J.page.locator('.rtv-b', { hasText: 'Budget' }).locator('text').first()); await sleep(600); await tap(J, J.page.locator('.rtv-card .rtv-sw')); await sleep(1500) })
await J.page.goto(URL_ + '/index.php/apps/files')
await A.app('/r/' + tk); await A.page.waitForSelector('.rtv-room h1'); await sleep(900)
const enter = async (p) => { await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
let T0 = 0
await scene('06', A, 'Your light fills the room', 'The picture throws its colours on the wall, brighter as you speak.', async () => { await tap(A, A.page.locator('.rtv-room .acts .go')); await sleep(2600); await tap(A, A.page.locator('.rtv-pre .go')); T0 = Date.now(); await sleep(500) })
await scene('07', A, 'People condense out of the air', 'Up to six directly, larger calls through your Talk media server.', async () => { await sleep(200); await Promise.all([enter(M), enter(S)]); await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 3 && !document.querySelector('.rtv-stage .link'), null, { timeout: 15000 }); await sleep(1800) })
await scene('08', A, 'The agenda is a river of time', 'Night when you begin, dawn when you end. No clock needed.', async () => { await tap(A, A.page.locator('.rtv-rail li', { hasText: 'Date' }).locator('button')); await sleep(2200) })
await scene('09', A, 'The round table', 'Voices come from where people sit. The wood reflects their faces.', async () => { await tap(A, A.page.getByRole('radio', { name: 'Round table' })); await sleep(700); await glide(A, 800, 870); await sleep(3200) })
await scene('10', A, 'A transcript that knows who spoke', 'Written down on your own server. Anyone can leave their voice out.', async () => { await more(A, 'Write down what is said'); await glide(A, 1500, 870); await sleep(1200); await fast(A.page.locator('.rtv-caps p').first().waitFor({ timeout: 25000 })); await sleep(3600) })
await A.page.locator('.tell button', { hasText: 'Fine' }).click().catch(() => {})
await scene('11', A, 'Fair hands', 'Whoever has spoken least comes first.', async () => { await M.page.getByRole('button', { name: 'Raise hand' }).click(); await sleep(500); await S.page.getByRole('button', { name: 'Raise hand' }).click(); await sleep(1500); await S.page.getByRole('button', { name: 'React' }).first().click(); for (const k of [0, 4, 2]) { await S.page.locator('.rtv-faces button').nth(k).click(); await sleep(350) } await sleep(1300) })
await S.page.getByRole('button', { name: 'React' }).first().click(); for (const p of [M, S]) await p.page.getByRole('button', { name: 'Raise hand' }).click()
await scene('12', A, 'Silent round', 'All answers are turned over at once, so the first voice does not decide.', async () => {
	await more(A, 'Silent round'); await type(A, 'Which day do we start?'); await A.page.keyboard.press('Enter'); await sleep(500)
	for (const [p, x] of [[M, '1 April'], [S, '21 March, first day of spring']]) { await p.page.getByLabel('Your answer').fill(x); await p.page.keyboard.press('Enter'); await sleep(300) }
	await A.page.getByLabel('Your answer').click(); await type(A, '21 March'); await A.page.keyboard.press('Enter'); await sleep(900); await tap(A, 'Turn all over'); await sleep(2600) })
for (const p of [A, M, S]) await p.page.locator('.rtv-round.revealed .x').click({ timeout: 5000 }).catch(() => {})
await scene('13', A, 'Notes that write themselves', 'Press D for a decision, T for a task. That is all.', async () => { await A.page.locator('.rtv-stage > header .ti').click(); await A.page.keyboard.press('d'); await sleep(350); await A.page.locator('.rtv-mark input').first().click(); await type(A, 'We start on 21 March'); await A.page.keyboard.press('Enter'); await sleep(1300); await A.page.locator('.rtv-stage > header .ti').click(); await A.page.keyboard.press('t'); await sleep(300); await A.page.locator('.rtv-mark input').first().click(); await type(A, 'Book the photographer'); await A.page.locator('.rtv-mark select').selectOption('sofia'); await A.page.locator('.rtv-mark input').first().press('Enter'); await sleep(1500) })
await scene('14', A, 'Share your screen', 'The poster large, everyone still in sight.', async () => { await M.page.getByRole('button', { name: 'Share your screen' }).click(); await A.page.locator('.rtv-tile.screen').waitFor({ timeout: 12000 }); await sleep(3000) })
await M.page.getByRole('button', { name: 'Stop sharing' }).click()
const G = await person('jonas', { guest: true, w: 390, h: 844 }); await G.page.goto(`${URL_}/index.php/apps/roundtable/r/${tk}`)
await scene('15', A, 'Guests knock', 'A link is enough, no account. You decide who comes in.', async () => { await G.page.getByLabel('Your name').fill('Lena from the agency'); await G.page.keyboard.press('Enter'); await tap(A, A.page.locator('.over button', { hasText: 'Let in' })); await sleep(500); await fast(G.page.waitForSelector('.rtv-room, .rtv-pre', { timeout: 12000 })); if (!await G.page.locator('.rtv-pre').count()) await G.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await sleep(500); await G.page.locator('.rtv-pre .go').click(); await fast(A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 4 && !document.querySelector('.rtv-stage .link'), null, { timeout: 15000 })); await sleep(1800) })
await scene('16', A, 'Record into your own files', 'Everyone sees that it runs.', async () => { await more(A, 'Record to my files'); await sleep(2600) })
await sleep(Math.max(0, 62000 - (Date.now() - T0)))
await scene('17', J, 'Your topic is up', 'Jonas works in Files. Round Table rings when his point begins.', async () => { await sleep(500); await A.page.locator('.rtv-rail li', { hasText: 'Budget' }).locator('button').click(); await fast(J.page.locator('.roundtable-ring').waitFor({ timeout: 20000 })); await sleep(1500); await tap(J, J.page.locator('.roundtable-ring a')); await sleep(300) })
await J.page.locator('.rtv-pre .go').waitFor({ timeout: 15000 }); await sleep(900)
await scene('18', J, 'Late, but up to date', 'What was decided while you were away, at a glance.', async () => { await tap(J, J.page.locator('.rtv-pre .go')); await J.page.locator('.rtv-catch').waitFor({ timeout: 12000 }); await sleep(3000) })
await scene('19', A, 'Everybody at one table', '', async () => { await tap(A, A.page.getByRole('radio', { name: 'Round table' })); await glide(A, 1560, 870); await sleep(3400) })
await A.page.screenshot({ path: out + '/still-table.png' })
await more(A, 'Stop recording'); await A.page.waitForFunction(() => !document.body.innerText.includes('Saving the recording'), null, { timeout: 20000 }); await sleep(500)
await scene('20', A, 'Afterwards, nothing to do', 'Minutes, transcript and recording are in the room and in your files.', async () => { await more(A, 'End for everyone'); await fast(A.page.locator('.rtv-file', { hasText: 'Transcript' }).waitFor({ timeout: 40000 })); await sleep(900); await tap(A, A.page.getByRole('tab', { name: 'Meeting notes' })); await sleep(2200) })
await scene('21', A, 'A summary, only if you ask', 'And the minutes go to everyone by mail with one click.', async () => { const b = A.page.getByRole('button', { name: 'Summarise' }); await tap(A, b); await sleep(700); await fast(A.page.locator('.rtv-card.sum').waitFor({ timeout: 40000 })); await A.page.locator('.rtv-card.sum').scrollIntoViewIfNeeded(); await sleep(2800) })
await A.page.goto(URL_ + '/index.php/apps/dashboard/'); await sleep(1800)
await scene('22', A, 'Part of your Nextcloud', 'Dashboard, search, contacts, tasks, files and calendar.', async () => { await glide(A, 640, 420); await sleep(500); await glide(A, 980, 520); await sleep(1800) })
await G.page.close().catch(() => {})
writeFileSync(out + '/cuts.json', JSON.stringify(cuts)); console.log('problems', [...new Set(problems)]); await Promise.all([A, M, S, J, G].map((p) => p.close()))
