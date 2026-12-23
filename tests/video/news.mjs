// Films what is new since 0.2.0. node tests/video/news.mjs <dir>  (then cut.py makes the film)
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

const ORDER = ['00', '13', '10', '11', '12', '01', '02', '03', '04', '05', '06', '07', '08', '09']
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

const cal = Math.floor(Date.now() / 86400000) * 86400 + 2 * 86400 + 9 * 3600
await A.page.goto(`${URL_}/index.php/apps/calendar/timeGridDay/now/new/full/0/${cal}/${cal + 3600}`); await A.page.getByRole('button', { name: 'Add a Round Table video call' }).waitFor({ timeout: 25000 }); await A.page.locator('.property-title input').fill('Harbour cinema'); await sleep(500)
await scene('00', A, 'Straight from the calendar', 'One click adds the video call. Everybody invited gets the link by mail.', async () => {
	await tap(A, 'Add a Round Table video call'); await sleep(900); const s = A.page.locator('.invitees-search input, .invitees-list input[type=search]').first()
	for (const who of ['marco', 'guest@outside.test']) { await tap(A, s); await type(A, who); await A.page.locator('[role=listbox] [role=option]:visible').first().waitFor(); await sleep(900); await A.page.locator('[role=listbox] [role=option]:visible').first().click() }
	await sleep(1600) })
await A.app()
await scene('13', A, 'Start from a template', 'Ten kinds of meetings, and your own.', async () => { await tap(A, A.page.getByRole('button', { name: /Plan/ }).first()); for (const w of ['Decision', 'Looking back', 'Project start']) { await tap(A, w); await sleep(1100) } })
await A.app()
const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Harbour cinema', kind: 'meeting', start: Math.floor(Date.now() / 1000) + 60, members: ['marco', 'sofia', 'jonas'], points: [{ title: 'Programme', minutes: 15 }, { title: 'Name', minutes: 10 }] })
const all = [A, M, S, J], tiles = (p, n) => p.page.waitForFunction((n) => document.querySelectorAll('.rtv-stage .rtv-tile:not(.screen)').length === n && !document.querySelector('.rtv-stage .link'), n, { timeout: 25000 })
await Promise.all(all.map(async (p) => { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }))
await Promise.all(all.map((p) => tiles(p, 4))); await more(A, 'Record to my files'); await more(A, 'Write down what is said'); await A.page.locator('.tell button', { hasText: 'Fine' }).click().catch(() => {})
for (const p of [M, S, J]) await p.page.locator('.tell button', { hasText: 'Fine' }).click({ timeout: 4000 }).catch(() => {})
await sleep(800)
const looks = async (names, pause) => { for (const w of names) { await tap(A, A.page.locator('.rtv-looks').getByRole('radio', { name: w, exact: true })); await sleep(pause) } }
await A.page.keyboard.press('b'); await looks(['Studio'], 5000)
await scene('10', A, 'Another place behind you', 'Nine living places, blur or your own picture. Worked out on your own computer.', async () => { await looks(['Library', 'Sunny loft', 'Winter night', 'Northern lights'], 1300) })
await scene('11', A, 'Filters', 'Film, comic, neon, and better light in dark rooms.', async () => { await looks(['Film', 'Comic', 'Neon'], 1100); await looks(['Natural'], 300) })
await tap(A, A.page.getByRole('switch', { name: 'Glow while I speak' }))
await scene('12', A, 'All in the same place', 'One invites, the others come along. Whoever speaks glows.', async () => { await tap(A, 'Invite everyone to this place'); await sleep(500); for (const p of [M, S, J]) { await p.page.getByRole('button', { name: 'Come along' }).click(); await sleep(350) } await A.page.keyboard.press('b'); await sleep(6500) })
await scene('01', A, 'Meet somewhere else', 'Northern lights, the sea, the stars or rain on the window.', async () => { for (const w of ['Northern lights', 'Under the sea', 'Among the stars']) { await more(A, 'Surroundings'); await sleep(350); await tap(A, A.page.getByRole('radio', { name: w })); await sleep(1700) } })
await scene('02', A, 'Panorama', 'Everybody on one curved wall that follows your view.', async () => { await tap(A, A.page.getByRole('radio', { name: 'Panorama' })); await sleep(500); await glide(A, 300, 420); await glide(A, 1300, 420); await sleep(500) })
await A.page.getByRole('radio', { name: 'Everyone' }).click().catch(() => {})
await M.page.locator('footer').getByRole('button', { name: /Share/ }).first().click(); await A.page.waitForSelector('.rtv-tile.screen video'); await sleep(1500)
await scene('03', A, 'Everybody can point', 'Hold the mouse button on a shared screen: your light runs across it for all.', async () => {
	const b = await A.page.locator('.rtv-tile.screen').boundingBox(), at = (a, r) => [b.x + b.width * (0.42 + r * Math.cos(a)), b.y + b.height * (0.5 + r * 1.4 * Math.sin(a))]
	const sb = await S.page.locator('.rtv-tile.screen').boundingBox(); await glide(A, ...at(0, 0.17)); await A.page.mouse.down(); await S.page.mouse.move(sb.x + sb.width * 0.62, sb.y + sb.height * 0.3); await S.page.mouse.down()
	for (let i = 0; i < 95; i++) { await A.page.mouse.move(...at(i / 9, 0.17)); await S.page.mouse.move(sb.x + sb.width * (0.72 + 0.1 * Math.sin(i / 7)), sb.y + sb.height * (0.3 + i / 240)); await sleep(22) }
	await A.page.mouse.up(); await S.page.mouse.up(); await sleep(900) })
await M.page.locator('footer').getByRole('button', { name: /Stop sharing|Share/ }).first().click(); await A.page.locator('.rtv-tile.screen').waitFor({ state: 'detached', timeout: 9000 }); await sleep(500)
await scene('04', A, 'Barometer', 'Put your face where you stand. The room sees at once whether it agrees.', async () => {
	await more(A, 'Barometer'); await sleep(400); await type(A, 'Do we open in June?'); await A.page.keyboard.press('Enter'); await sleep(500)
	const put = async (p, k) => { const f = await p.page.locator('.rtv-gauge .field').boundingBox(); await p.page.mouse.click(f.x + f.width * k, f.y + f.height * 0.5) }
	await put(M, 0.2); await sleep(450); await put(S, 0.86); await sleep(450); await put(J, 0.62); await sleep(500)
	const f = await A.page.locator('.rtv-gauge .field').boundingBox(); await glide(A, f.x + f.width * 0.5, f.y + 120); await A.page.mouse.down(); await glide(A, f.x + f.width * 0.76, f.y + 120); await A.page.mouse.up(); await sleep(500); await put(M, 0.68); await sleep(1500); await tap(A, 'Into the meeting notes'); await sleep(500) })
await scene('05', A, 'Split into groups', 'With a task and a timer. The groups can not hear each other.', async () => {
	await more(A, 'Groups'); await sleep(500); while (!(await A.page.locator('.rtv-groups .many b').innerText()).startsWith('2')) { await A.page.getByRole('button', { name: 'Fewer groups' }).click(); await sleep(150) }
	await tap(A, A.page.getByLabel('What should they work on?')); await type(A, 'Three names for the cinema'); await tap(A, A.page.locator('.rtv-groups .go')); await Promise.all(all.map((p) => tiles(p, 2))); await sleep(2200) })
const g = await A.page.locator('.rtv-gbar > b').innerText(); let near, far
for (const p of [M, S, J]) if ((await p.page.locator('.rtv-gbar > b').innerText()) === g) near = p; else far ??= p
for (const [p, x] of [[near, 'Aurora, Tide or Ember'], [far, 'Something with light']]) { await p.page.getByRole('button', { name: 'Write our result' }).click(); await p.page.getByLabel('Our result').fill(x); await p.page.keyboard.press('Enter') }
await sleep(1500)
await scene('06', A, 'Back together, with results', 'What every group found is shown to all and lands in the minutes.', async () => { await tap(A, 'Bring everybody back'); await A.page.locator('.rtv-harvest li').nth(1).waitFor({ timeout: 9000 }); await sleep(2600) })
await A.page.locator('.rtv-harvest').getByRole('button', { name: 'Close' }).click().catch(() => {}); await A.page.locator('.rtv-panel > header').getByRole('button', { name: 'Close' }).click().catch(() => {})
await api(A, 'POST', `/r/${tk}/moments`, { kind: 'decision', body: 'We open on 3 June' }); await sleep(6000)
await more(A, 'Stop recording'); await A.page.waitForFunction(() => !document.body.innerText.includes('Saving the recording'), null, { timeout: 20000 })
await scene('07', A, 'Hang up and it is over', 'No waiting: the call is gone the moment you click.', async () => { await more(A, 'End for everyone'); await sleep(1500) })
await A.page.locator('.rtv-file.film .see').waitFor({ timeout: 15000 }); await sleep(3000)
await scene('08', A, 'A recording you can read', 'A ribbon for every voice, decisions as pins, the words beside it.', async () => { await tap(A, A.page.locator('.rtv-file.film .see')); await fast(A.page.locator('.rtv-replay .lane i').first().waitFor({ timeout: 15000 })); await sleep(1500); await tap(A, A.page.locator('.rtv-replay li button').last()); await sleep(2400) })
await A.page.keyboard.press('Escape'); await A.page.getByRole('tab', { name: 'Meeting notes' }).click()
await scene('09', A, 'A poster of every meeting', 'A ring for every voice, a lamp for every decision.', async () => { await tap(A, 'Make a poster'); await sleep(3000) })
cuts.sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)); writeFileSync(out + '/cuts.json', JSON.stringify(cuts)); console.log('problems', [...new Set(problems)]); await Promise.all(all.map((p) => p.close()))
