// A question in the chat, for the store. node tests/store/ask.mjs <dir>
import { person, api } from '../e2e/lib.mjs'
const dir = process.argv[2], ids = ['anna', 'marco', 'sofia', 'jonas'], wait = (ms) => new Promise((r) => setTimeout(r, ms)), all = []
for (const id of ids) all.push(await person(id, { sharp: 2 }))
const [A, M, S, J] = all; for (const p of all) await p.page.setViewportSize({ width: 390, height: 800 })
await A.app('/chat'); const tk = (await api(A, 'POST', '/rooms', { kind: 'space', chat: true, name: 'Summer party', members: ids.slice(1) })).token, R = '/r/' + tk
for (const p of [M, S, J]) await p.app('/chat')
await api(M, 'POST', R + '/messages', { body: 'The tents are ordered.' }); await api(S, 'POST', R + '/messages', { body: 'And the lanterns are here!' })
const q = await api(A, 'POST', R + '/question', { body: 'When do we build it all up?', options: ['Thursday evening', 'Friday morning', 'I can not help'] })
await api(M, 'POST', `${R}/messages/${q.id}/vote`, { n: 1 }); await api(S, 'POST', `${R}/messages/${q.id}/vote`, { n: 1 }); await api(A, 'POST', `${R}/messages/${q.id}/vote`, { n: 0 })
const clean = (p) => p.page.addStyleTag({ content: '#header{visibility:hidden!important;height:0!important}#content,#content-vue,.rtv{margin:0!important;top:0!important;height:100vh!important;border-radius:0!important}.rtv-toasts,.toastify{display:none!important}' })
await A.app('/chat/' + tk); await A.page.locator('.rtv-ask').waitFor(); await clean(A); await wait(900); await A.page.screenshot({ path: `${dir}/ask-phone.png` })
await J.app('/chat'); await J.page.getByRole('button', { name: /To answer/ }).click(); await J.page.locator('.found .quick').waitFor(); await clean(J); await wait(700); await J.page.screenshot({ path: `${dir}/ask-list.png` })
await api(A, 'DELETE', R); await Promise.all(all.map((p) => p.close()))
