// The mirror with four faces, for the store. node tests/store/glass.mjs <dir>
import { person, api } from '../e2e/lib.mjs'
const dir = process.argv[2], ids = ['anna', 'marco', 'sofia', 'jonas'], wait = (ms) => new Promise((r) => setTimeout(r, ms))
const all = []; for (const id of ids) all.push(await person(id, { sharp: id === 'anna' ? 2 : 1 }))
const [A] = all, tk = (await api(A, 'POST', '/rooms', { name: 'Glass', kind: 'space', members: ids.slice(1) })).token
for (const p of all) { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click(); await p.page.locator('.rtv-pre .go').click(); await p.page.locator('.rtv-stage').waitFor() }
await wait(2500); await api(A, 'POST', `/r/${tk}/mirror`, { body: 'We order the tents next week.' })
const say = ['Marco orders two tents by Friday.', 'Anna orders them on Monday.', 'By Friday, two tents.', 'Two tents, Monday.']
for (const [i, p] of all.entries()) { await p.page.locator('.rtv-mirror textarea').fill(say[i]); await p.page.locator('.rtv-mirror .mine .go').click() }
await A.page.locator('.rtv-mirror.open').waitFor(); await wait(2500); await A.page.addStyleTag({ content: 'html,body,body *{background:transparent!important;box-shadow:none!important}.rtv-stage>*:not(.rtv-mirror),.rtv-mirror .deed,.rtv-mirror .out,.rtv-mirror .glass::before{visibility:hidden!important}' })
await A.page.locator('.rtv-mirror .glass canvas').screenshot({ path: `${dir}/mirror.png`, omitBackground: true }); await api(A, 'DELETE', '/r/' + tk); await Promise.all(all.map((p) => p.close()))
