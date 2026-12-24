// The media server dies during a call, then a third person joins: everybody must still see everybody. ROUNDTABLE_DROP is the command that stops it.
import { execSync } from 'node:child_process'
import { api, person, playing, problems } from './lib.mjs'
const [A, M, S] = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x)))
await A.app(); const { token } = await api(A, 'POST', '/rooms', { name: 'Drop', kind: 'space', members: ['marco', 'sofia'] })
const join = async (p) => { await p.app('/r/' + token); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
const sees = (p, n) => p.page.waitForFunction((n) => document.querySelectorAll('.rtv-tile').length === n && !document.querySelector('.rtv-stage .link'), n, { timeout: 20000 }).then(() => true, () => false)
await join(A); await join(M); console.log('two', await sees(A, 2), await A.page.locator('.rtv-stage header .ti small').innerText())
execSync(process.env.ROUNDTABLE_DROP); const t = Date.now(); await A.page.waitForFunction(() => document.querySelector('.rtv-stage header .ti small').textContent.includes('direct'), null, { timeout: 20000 })
console.log('after the drop', await sees(A, 2), await sees(M, 2), Date.now() - t + 'ms'); await join(S); console.log('third', await sees(A, 3), await sees(S, 3))
await A.page.waitForTimeout(2000); console.log(JSON.stringify((await playing(A.page)).map((x) => [x.name, x.w, x.t.toFixed(1)]))); console.log('problems', [...new Set(problems)])
await Promise.all([A, M, S].map((p) => p.close()))
