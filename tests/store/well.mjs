// Takes the picture for the card: a well whose coins have risen. node tests/store/well.mjs <dir>
import { api, person } from '../e2e/lib.mjs'
const [A, M, S] = await Promise.all(['anna', 'marco', 'sofia'].map((x) => person(x, { sharp: 2 }))), P = A.page, wait = (ms) => new Promise((r) => setTimeout(r, ms))
const tk = (await api(A, 'POST', '/rooms', { kind: 'space', name: 'Harbour house', members: ['marco', 'sofia'] })).token, W = `/r/${tk}/wells`, { id } = await api(A, 'POST', W, { body: 'The harbour house is open on the first of May', due: (Date.now() / 1000 | 0) + 9000 })
await api(A, 'POST', `${W}/${id}/coin`, { pct: 80 }); await api(M, 'POST', `${W}/${id}/coin`, { pct: 20 }); await api(S, 'POST', `${W}/${id}/coin`, { pct: 95 }); await api(A, 'POST', `${W}/${id}/tell`, { came: true })
await A.app('/chat/' + tk); await P.locator('.rtv-well .rtv-btn').click(); await P.locator('.rtv-wellsee .coin.best').waitFor(); await P.addStyleTag({ content: '.rtv-wellsee .eye { position: fixed !important; inset: 0 auto auto 0; width: 850px !important; height: 850px; z-index: 9; } .rtv-modal { transform: none !important; } .rtv-wellsee .coin { zoom: 1.7; }' }); await wait(5000)
await P.locator('.rtv-wellsee .eye').screenshot({ path: `${process.argv[2]}/well.png` }); await api(A, 'DELETE', '/r/' + tk); await Promise.all([A, M, S].map((p) => p.close()))
