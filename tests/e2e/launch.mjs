// The installed app begins with the chat. node tests/e2e/launch.mjs <dir>
import { api, person, URL_ } from './lib.mjs'
const dir = process.argv[2], wait = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0
const ok = (n, x, more = '') => { console.log(x ? 'ok   ' : 'FAIL ', n, x ? '' : more); if (!x) bad++ }
const A = await person('anna', { w: 393, h: 800 }), P = A.page, C = P.context()
try {
	await A.app('/'); await wait(500); ok('in the browser the tables stay the beginning', !P.url().includes('/chat'))
	const tk = (await api(A, 'POST', '/rooms', { kind: 'space', chat: true, name: 'Harbour', members: ['marco'] })).token; await api(A, 'POST', `/r/${tk}/messages`, { body: 'Ahoy' })
	await C.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
	const begin = async (path = '/') => { const p = await C.newPage(); await p.setViewportSize({ width: 393, height: 800 }); await p.goto(URL_ + '/index.php/apps/roundtable' + path); await p.locator('.rtv-talk, .rtv-home, .rtv-room').first().waitFor(); await wait(700); return p }
	let p = await begin(); ok('the app begins with the chat', p.url().endsWith('/chat') && await p.locator('.rtv-list').isVisible(), p.url()); await p.screenshot({ path: `${dir}/la1.png` })
	await p.locator('.rtv-list li', { hasText: 'Harbour' }).locator('button').first().click(); await p.locator('.rtv-chat article', { hasText: 'Ahoy' }).waitFor(); await p.close()
	p = await begin(); ok('closed for a moment, it goes on in the conversation', p.url().endsWith('/chat/' + tk) && await p.locator('.rtv-chat article', { hasText: 'Ahoy' }).isVisible(), p.url()); await p.goBack(); await wait(500); ok('one step back is the list', p.url().endsWith('/chat') && await p.locator('.rtv-list').isVisible(), p.url())
	await p.getByRole('button', { name: 'To the tables' }).click(); await wait(500); await p.reload(); await wait(900); ok('whoever goes to the tables stays there', !p.url().includes('/chat'), p.url()); await p.close()
	p = await begin('/#tables'); ok('the shortcut to the tables leads there', !p.url().includes('/chat'), p.url()); await p.close(); p = await begin('/r/' + tk); ok('a link to a room leads to the room', p.url().endsWith('/r/' + tk), p.url()); await p.close()
	await api(A, 'DELETE', '/r/' + tk)
	p = await begin(); ok('a room that is gone does not matter', p.url().includes('/chat') && !(await p.locator('body').innerText()).includes('undefined')); await p.close()
} catch (e) { ok('no crash', false, String(e).slice(0, 500)); await P.screenshot({ path: `${dir}/launch-fail.png` }) }
console.log('FAILED', bad); await A.close()
