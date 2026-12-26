// The chat: private, groups, threads, files, links to meetings, search, phone. node tests/e2e/chat.mjs <dir> [talk|more]
import { api, person, problems, URL_ } from './lib.mjs'
const dir = process.argv[2], wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0
const ok = (n, x, more = '') => { console.log(x ? 'ok   ' : 'FAIL ', n, x ? '' : more); if (!x) bad++ }
const half = process.argv[3], MORE = ['a call out of the chat', 'a phone', 'installing']
const step = async (n, f) => { if (half && (half === 'more') !== MORE.includes(n)) return; try { await f() } catch (e) { bad++; console.log('FAIL ', n, String(e.message).split('\n').slice(0, 4).join(' | ')); await A.page.screenshot({ path: `${dir}/ch-fail-${half ?? ''}${bad}.png` }) } }
const [A, M, S] = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x))), P = A.page, Q = M.page
const box = (p) => p.page.locator('.rtv-chat .main textarea'), say = async (p, x) => { await box(p).fill(x); await box(p).press('Enter') }
const row = (p, x) => p.page.locator('.rtv-chat .main article', { hasText: x }).last()
const sees = (p, x, ms = 7000) => row(p, x).waitFor({ timeout: ms }).then(() => true, () => false)
const menu = async (p, x, item) => { await row(p, x).hover(); await row(p, x).getByRole('button', { name: 'More', exact: true }).click(); await p.page.getByRole('menuitem', { name: item, exact: true }).click() }
const shot = async (p, n) => { await wait(260); return p.page.screenshot({ path: `${dir}/ch-${n}.png` }) }
let two, group
await Promise.all([A.app('/chat'), M.app('/chat'), S.app('/chat')])
if (half === 'more') {
	two = group = (await api(A, 'POST', '/rooms', { kind: 'space', chat: true, name: 'Harbour evening', members: ['marco', 'sofia'] })).token
	await api(A, 'POST', `/r/${two}/messages`, { body: 'Are the posters ready?' }); const m = await api(A, 'POST', `/r/${group}/messages`, { body: 'Where do we put the stage?' }); await api(S, 'POST', `/r/${group}/messages`, { body: 'On quay 4', thread: m.id }); await api(A, 'POST', `/r/${group}/meet`)
	await Promise.all([A.app('/chat/' + two), M.app('/chat/' + two), S.app('/chat/' + group)])
}
await step('a private conversation', async () => {
	await P.locator('.rtv-list').waitFor(); await shot(A, '0-empty')
	await P.locator('.rtv-list .find input').fill('Marco'); await P.locator('.rtv-list li button', { hasText: 'Start a conversation' }).first().click()
	await box(A).waitFor(); two = P.url().match(/chat\/(\w+)/)[1]; await say(A, 'Hello Marco, are the *posters* ready?')
	ok('my message is there', await sees(A, 'posters'))
	ok('bold is bold', await row(A, 'posters').locator('strong, b:text("posters")').count() > 0)
	await Q.locator('.rtv-list li button', { hasText: 'Anna' }).first().waitFor({ timeout: 9000 }); ok('the other one sees it is unread', await Q.locator('.rtv-list li button', { hasText: 'Anna' }).locator('em').first().innerText() === '1')
	ok('the title counts too', /^\(1\)/.test(await Q.title()), await Q.title())
	await Q.locator('.rtv-list li button', { hasText: 'Anna' }).first().click(); ok('it can be read', await sees(M, 'posters'))
	await box(M).pressSequentially('Almost', { delay: 40 }); ok('I see that Marco is writing', await P.locator('.main .typing.on').waitFor({ timeout: 6000 }).then(() => true, () => false))
	await box(M).press('Enter'); ok('the answer arrives', await sees(A, 'Almost'))
	ok('read by Marco', await P.locator('.rtv-chat .seen').first().waitFor({ timeout: 8000 }).then(() => true, () => false))
	await say(A, '🎉🎉'); ok('only emoji are large', await P.locator('.txt.large').waitFor({ timeout: 6000 }).then(() => true, () => false))
	const r = await api(S, 'GET', `/r/${two}/messages?before=99999999`); ok('a third person gets nothing', !r.messages, JSON.stringify(r).slice(0, 120))
	const g = await api(A, 'PUT', `/r/${two}`, { guests: true }), inv = await api(A, 'POST', `/r/${two}/members`, { members: ['sofia'] }); ok('nobody else can come into a private conversation', inv.error === 'between_two' && (await api(A, 'GET', `/r/${two}/state`)).room.guests !== true, JSON.stringify([g, inv]))
	const again = await api(M, 'POST', '/chats/direct', { uid: 'anna' }); ok('there is only one conversation for two', again.token === two)
})
await step('a group with threads', async () => {
	await P.getByRole('button', { name: 'New conversation' }).click(); const d = P.locator('dialog[open]')
	for (const x of ['Marco', 'Sofia']) { await d.locator('input').first().fill(x); await d.locator('[role=option], .rtv-people li button, ul li button').filter({ hasText: x }).first().click() }
	await d.getByLabel('Name of the group (optional)').fill('Harbour concert'); await shot(A, '1-new'); await d.getByRole('button', { name: 'Start the group' }).click()
	await box(A).waitFor(); await P.waitForURL((u) => /chat\/\w+/.test(u.pathname) && !u.pathname.includes(two)); await P.locator('.rtv-talk main h2', { hasText: 'Harbour' }).waitFor(); group = P.url().match(/chat\/(\w+)/)[1]
	await say(A, 'Where do we put the stage?'); await sees(A, 'stage')
	await S.page.locator('.rtv-list li button', { hasText: 'Harbour concert' }).click({ timeout: 12000 }); await sees(S, 'stage')
	await row(S, 'stage').hover(); await row(S, 'stage').getByRole('button', { name: 'Answer in a thread' }).click(); await S.page.locator('.rtv-thread textarea').fill('On quay 4, @Anna '); await S.page.locator('.rtv-thread textarea').press('Enter')
	ok('the thread has the answer', await S.page.locator('.rtv-thread article', { hasText: 'quay 4' }).waitFor({ timeout: 6000 }).then(() => true, () => false))
	ok('the conversation only counts it', await P.locator('.rtv-chat .main .thr', { hasText: '1 answer' }).waitFor({ timeout: 8000 }).then(() => true, () => false) && await P.locator('.main article', { hasText: 'quay 4' }).count() === 0)
	await P.locator('.rtv-chat .main .thr').click(); ok('and opens it', await P.locator('.rtv-thread article', { hasText: 'quay 4' }).waitFor({ timeout: 6000 }).then(() => true, () => false)); await shot(A, '2-thread'); await P.getByRole('button', { name: 'Close the thread' }).click()
})
await step('what one can do with a message', async () => {
	await row(A, 'stage').hover(); await row(A, 'stage').getByRole('button', { name: '👍' }).click(); ok('a reaction', await row(A, 'stage').locator('.reacts button').waitFor({ timeout: 5000 }).then(() => true, () => false))
	await menu(A, 'stage', 'Pin for everyone'); ok('pinned for everyone', await S.page.locator('.rtv-chat .pins', { hasText: 'stage' }).waitFor({ timeout: 8000 }).then(() => true, () => false))
	await menu(A, 'stage', 'Star for me'); await wait(600); await P.getByRole('button', { name: 'Starred' }).click(); ok('found among the starred', await P.locator('.rtv-list .found', { hasText: 'stage' }).waitFor({ timeout: 6000 }).then(() => true, () => false)); await P.getByRole('button', { name: 'Starred' }).click()
	await P.getByRole('button', { name: 'Mentions' }).click(); ok('found among the mentions', await P.locator('.rtv-list .found', { hasText: 'quay 4' }).waitFor({ timeout: 6000 }).then(() => true, () => false)); await P.locator('.rtv-list .found button').first().click(); await P.getByRole('button', { name: 'Mentions' }).click(); const shut = P.getByRole('button', { name: 'Close the thread' }); if (await shut.waitFor({ timeout: 3000 }).then(() => true, () => false)) await shut.click() // it was said in a thread
	await menu(A, 'stage', 'Edit'); await P.locator('.ctx', { hasText: 'Editing' }).waitFor(); await box(A).fill('Where do we put the big stage?'); await box(A).press('Enter'); ok('edited', await sees(S, 'big stage'))
	await menu(A, 'big stage', 'Put it on the round table'); await wait(900); const st = await api(A, 'GET', `/r/${group}/state`); ok('it is a topic of the round table', JSON.stringify(st).includes('Where do we put the big stage?') && st.points?.length === 1, JSON.stringify(st).slice(0, 200))
	await menu(A, 'big stage', 'Forward'); await P.locator('dialog[open] li button', { hasText: 'Marco' }).click(); ok('forwarded', await sees(M, 'big stage', 9000)); await shot(M, '3-forward')
	await say(A, 'to delete'); await sees(A, 'to delete'); await menu(A, 'to delete', 'Delete'); ok('deleted', await sees(A, 'Deleted message'))
})
await step('files, voice, meeting link, later', async () => {
	await P.locator('.main input.any').setInputFiles({ name: 'plan.txt', mimeType: 'text/plain', buffer: Buffer.from('the plan') }); await P.locator('.rtv-tray li:not(.add)').waitFor(); await P.locator('.rtv-chat .send').click(); ok('a file', await P.locator('.main .rtv-file', { hasText: 'plan' }).waitFor({ timeout: 9000 }).then(() => true, () => false))
	await P.getByRole('button', { name: 'Record a voice message' }).click(); await P.locator('.rtv-rec').waitFor(); await wait(2600); await shot(A, '4-rec'); await P.getByRole('button', { name: 'Send the voice message' }).click()
	ok('a voice message', await S.page.locator('.rtv-voice').waitFor({ timeout: 12000 }).then(() => true, () => false)); await S.page.getByRole('button', { name: 'Play the voice message' }).click(); await wait(1200); ok('it can be heard', await S.page.evaluate(() => { const i = document.querySelector('.rtv-voice input'); return +i.value > 0 }))
	await P.getByRole('button', { name: 'Add something' }).click(); await shot(A, '5-plus'); await P.getByRole('menuitem', { name: 'Link to a video call' }).click(); ok('a link to a video call', await S.page.locator('.rtv-meet').first().waitFor({ timeout: 9000 }).then(() => true, () => false))
	await box(A).fill('Good morning everybody'); await P.getByRole('button', { name: 'Add something' }).click(); await P.getByRole('menuitem', { name: 'Send later' }).click(); await P.locator('dialog[open]').getByRole('button', { name: /Tomorrow morning/ }).click()
	ok('it waits', await P.locator('.ctx', { hasText: 'Good morning' }).waitFor({ timeout: 6000 }).then(() => true, () => false)); ok('nobody else sees it', await S.page.locator('article', { hasText: 'Good morning' }).count() === 0)
	await P.getByRole('button', { name: 'Do not send' }).click(); await P.locator('.ctx', { hasText: 'Good morning' }).waitFor({ state: 'detached', timeout: 6000 }); await box(A).fill('')
	await P.getByRole('button', { name: 'Emoji', exact: true }).click(); await P.locator('.rtv-emoji').waitFor(); await shot(A, '6-emoji'); await P.keyboard.press('Escape'); await wait(300)
})
await step('details and search', async () => {
	await P.getByRole('button', { name: 'Details' }).click(); ok('shared files are listed', await P.locator('.rtv-details .files', { hasText: 'plan' }).waitFor({ timeout: 6000 }).then(() => true, () => false)); await shot(A, '7-details')
	await P.locator('.rtv-details').getByRole('switch', { name: /Favourite/ }).or(P.locator('.rtv-details label', { hasText: 'Favourite' })).first().click(); ok('a favourite', await P.locator('.rtv-list h3', { hasText: 'Favourites' }).waitFor({ timeout: 6000 }).then(() => true, () => false))
	await P.locator('.rtv-details').getByLabel('Tell me about').selectOption('none'); await P.locator('.rtv-details').getByRole('button', { name: 'Close' }).click()
	await P.locator('.rtv-list .find input').fill('posters'); ok('search finds the message', await P.locator('.rtv-list .found', { hasText: 'posters' }).waitFor({ timeout: 6000 }).then(() => true, () => false)); await P.locator('.rtv-list .found button').first().click(); ok('and goes there', await sees(A, 'posters') && P.url().includes(two)); await P.locator('.rtv-list .find input').fill('')
})
await step('a call out of the chat', async () => {
	await S.page.locator('.rtv-meet').first().getByRole('button', { name: 'Join' }).click(); await S.page.locator('.rtv-pre .xl').click(); ok('the link leads into the call', await S.page.locator('.rtv-stage').waitFor({ timeout: 15000 }).then(() => true, () => false)); await S.page.locator('.rtv-stage footer .bye, .rtv-stage footer .leave, .rtv-stage footer .red').or(S.page.getByRole('button', { name: 'Leave' })).first().click()
	await P.locator('.rtv-talk main header').getByRole('button', { name: 'Call', exact: true }).click(); await P.locator('.rtv-pre .xl').click(); await P.locator('.rtv-stage').waitFor({ timeout: 15000 }); ok('the other is told', await Q.locator('.rtv-talk main header').getByRole('button', { name: 'Join' }).waitFor({ timeout: 9000 }).then(() => true, () => false))
	await P.locator('.rtv-stage > footer').getByRole('button', { name: /^Chat/ }).click(); await wait(900); await shot(A, '8-call'); ok('the same conversation beside the call', await P.locator('.rtv-panel article', { hasText: 'posters' }).count() > 0)
	await P.getByRole('button', { name: 'Leave' }).first().click(); await wait(800)
})
await step('a phone', async () => {
	await Q.setViewportSize({ width: 390, height: 780 }); await Q.goto(URL_ + '/index.php/apps/roundtable/chat'); await Q.locator('.rtv-list li button').first().waitFor(); await wait(500); await shot(M, '9-phone-list')
	await Q.locator('.rtv-list li button', { hasText: half ? 'Harbour evening' : 'Harbour' }).first().click(); await box(M).waitFor(); await wait(900); await shot(M, '10-phone-talk'); ok('nothing sticks out', await Q.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('.rtv-talk main *')].every((e) => e.getBoundingClientRect().right < innerWidth + 2 || getComputedStyle(e).position === 'absolute')))
	await Q.locator('.main .thr').click(); await Q.locator('.rtv-thread').waitFor(); await wait(400); await shot(M, '11-phone-thread'); await Q.getByRole('button', { name: 'Close the thread' }).click(); await Q.getByRole('button', { name: 'All conversations' }).click(); ok('back to the list', await Q.locator('.rtv-list').isVisible())
	await Q.getByRole('button', { name: 'Install as an app' }).click(); await Q.locator('.rtv-how').waitFor(); await wait(400); await shot(M, '12-phone-install')
})
await step('installing', async () => {
	await P.goto(URL_ + '/apps/roundtable/chat'); await wait(1500); const again = await P.reload(); ok('the page comes through the worker', again.fromServiceWorker() && again.status() === 200 && await P.locator('.rtv-list').waitFor().then(() => true, () => false))
	const man = await P.evaluate(async () => { const l = document.querySelectorAll('link[rel=manifest]'); return { n: l.length, m: await (await fetch(l[0].href)).json(), touch: (await fetch(document.querySelector('link[rel=apple-touch-icon]').href)).status, sw: (await navigator.serviceWorker.ready).active.scriptURL } })
	ok('one manifest, with pictures', man.n === 1 && man.m.icons.length === 3 && man.touch === 200, JSON.stringify(man)); ok('the worker runs', man.sw.includes('/chat/worker.js'))
	await A.ctx.setOffline(true); const off = await P.goto(URL_ + '/apps/roundtable/chat').catch((e) => null); ok('a kind page without a network', off && (await P.content()).includes('Offline')); await A.ctx.setOffline(false); await P.goto(URL_ + '/apps/roundtable/chat')
	const cdp = await A.ctx.newCDPSession(P), e = await cdp.send('Page.getInstallabilityErrors'); ok('the browser finds nothing against installing', e.installabilityErrors.filter((x) => x.errorId !== 'in-incognito').length === 0, JSON.stringify(e))
	await A.app('/chat'); await P.getByRole('button', { name: 'Install as an app' }).click(); await P.locator('.rtv-how .qr').waitFor(); await wait(400); await shot(A, '13-install')
	const code = await P.evaluate(async () => { if (!('BarcodeDetector' in window)) return 'none'; const s = document.querySelector('.rtv-how .qr'), i = new Image(), c = document.createElement('canvas'); c.width = c.height = 600; const x = s.cloneNode(true); x.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); x.setAttribute('width', 600); x.setAttribute('height', 600); i.src = 'data:image/svg+xml,' + encodeURIComponent(x.outerHTML); await i.decode(); c.getContext('2d').drawImage(i, 0, 0, 600, 600); return (await new BarcodeDetector({ formats: ['qr_code'] }).detect(c)).map((r) => r.rawValue).join() })
	ok('the code can be read', code === URL_ + '/index.php/apps/roundtable/chat' || code === URL_ + '/apps/roundtable/chat', code)
})
for (const r of [two && [M, two, 'hide'], group && [A, group]]) if (r) await api(r[0], r[2] ? 'PUT' : 'DELETE', `/r/${r[1]}${r[2] ? '/mine' : ''}`, r[2] ? { hidden: true } : undefined).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A, M, S].map((p) => p.close()))
