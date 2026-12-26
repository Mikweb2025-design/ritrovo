// Links into threads, told again after mute, a sheet that wants to freeze the chat, details of the right room. node tests/e2e/path.mjs <dir>
import { execFileSync } from 'node:child_process'
import { api, person, problems, URL_ } from './lib.mjs'
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), dir = process.argv[2], NAME = 'Path ' + Date.now() % 1e6 // one that broke off leaves its room behind
let bad = 0; const ok = (n, x, more = '') => { console.log(x ? 'ok   ' : 'FAIL ', n, x ? '' : more); if (!x) bad++ }
const until = async (f, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms; await wait(150)) if (await f().catch(() => false)) return true; return false }
const [A, M] = await Promise.all([person('anna'), person('marco')]), P = M.page; await A.app(); await M.app()
const { token: tk } = await api(A, 'POST', '/rooms', { name: NAME, kind: 'space', chat: true, members: ['marco'] }), { token: t2 } = await api(A, 'POST', '/rooms', { name: 'Other path', kind: 'space', chat: true, members: ['marco'] }), R = '/r/' + tk
const say = (body, thread = 0) => api(A, 'POST', `${R}/messages`, { body, thread }), last = (x) => A.page.evaluate(async ([t, th]) => { const r = await fetch(OC.generateUrl(`/apps/roundtable/api/r/${t}/messages${th ? '?thread=' + th : ''}`), { headers: { requesttoken: OC.requestToken } }).then((r) => r.json()); return r.messages.at(-1).id }, [tk, x])
await say('The beginning'); const root = await last(0); for (let i = 0; i < 100; i++) await say('filler ' + i); await say('Deep answer', root); const deep = await last(root)
const inThread = () => P.locator('#t' + deep).isVisible()
await M.app(`/chat/${tk}#m${root}.${deep}`); ok('a link leads into the thread', await until(inThread, 12000)); ok('without a complaint', await P.getByText('This message is not here any more.').count() === 0); await P.screenshot({ path: dir + '/path-thread.png' })
await M.app('/chat/' + t2); await P.evaluate((x) => dispatchEvent(new CustomEvent('rtv-goto', { detail: x })), `${URL_}/index.php/apps/roundtable/chat/${tk}#m${root}.${deep}`); ok('from another conversation as well', await until(inThread, 12000))
// Mute, and told again as before.
const level = async () => (await api(M, 'GET', '/chats')).chats.find((c) => c.token === tk).notify; ok('a group tells everything', await level() === 'all', await level())
await M.app('/chat'); const menu = async (name) => { await P.getByRole('button', { name: 'More about ' + NAME, exact: true }).click(); await P.getByRole('menuitem', { name }).or(P.locator('.rtv-menu button', { hasText: name })).first().click() }
await menu('Mute'); ok('muted', await until(async () => await level() === 'none')); await menu('Tell me again'); ok('told again as before', await until(async () => await level() === 'all'), await level())
// A tiny sheet that asks for a hundred million billion columns.
const file = execFileSync('python3', ['-c', `
import zipfile,io,sys
b=io.BytesIO(); z=zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED); m='http://schemas.openxmlformats.org/spreadsheetml/2006/main'; r='http://schemas.openxmlformats.org/officeDocument/2006/relationships'; p='http://schemas.openxmlformats.org/package/2006/relationships'
z.writestr('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/></Types>')
z.writestr('_rels/.rels',f'<Relationships xmlns="{p}"><Relationship Id="r1" Type="{r}/officeDocument" Target="xl/workbook.xml"/></Relationships>')
z.writestr('xl/workbook.xml',f'<workbook xmlns="{m}" xmlns:r="{r}"><sheets><sheet name="S" sheetId="1" r:id="r1"/></sheets></workbook>'); z.writestr('xl/_rels/workbook.xml.rels',f'<Relationships xmlns="{p}"><Relationship Id="r1" Type="{r}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
z.writestr('xl/worksheets/sheet1.xml',f'<worksheet xmlns="{m}"><cols><col min="-1e17" max="3" width="20"/></cols><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Alive</t></is></c></row><row r="2"><c r="B2" t="inlineStr"><is><t>Beside</t></is></c></row></sheetData><mergeCells><mergeCell ref="A1:A2"/></mergeCells></worksheet>'); z.close(); sys.stdout.buffer.write(b.getvalue())`])
await A.app('/chat/' + tk); await A.page.locator('input[type=file]').first().setInputFiles({ name: 'freeze.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: file }); await A.page.locator('.rtv-tray li:not(.add)').first().waitFor(); await A.page.locator('.rtv-chat .send').click()
await M.app('/chat/' + tk); const card = P.locator('.rtv-file', { hasText: 'freeze.xlsx' }); ok('the sheet arrives', await until(() => card.isVisible(), 15000)); await wait(1500)
ok('and the page is alive', await Promise.race([P.evaluate(() => true), wait(4000).then(() => false)])); await card.locator('.see').click(); ok('it can be read', await until(() => P.getByRole('cell', { name: 'Alive' }).isVisible(), 9000))
const col = await P.evaluate(() => { const f = (s) => [...document.querySelectorAll('dialog td')].find((x) => x.textContent === s)?.getBoundingClientRect().left; return f('Beside') > f('Alive') }); ok('beside a joined cell stands beside it', col); await P.screenshot({ path: dir + '/path-sheet.png' })
// A new name goes to the calendar; shortening that is switched on late looks at what is settled already.
const { token: t3 } = await api(A, 'POST', '/rooms', { name: 'Old name', kind: 'meeting', calendar: true, start: Math.floor(Date.now() / 1000) + 90000, minutes: 60, members: ['marco'], points: [{ title: 'a', minutes: 30 }, { title: 'b', minutes: 30 }] }), S = async () => (await api(A, 'GET', `/r/${t3}/state`))
await api(A, 'PUT', '/r/' + t3, { name: 'New name' }); const cal = await A.page.evaluate(() => fetch('/remote.php/dav/calendars/anna/personal/?export', { headers: { requesttoken: OC.requestToken } }).then((r) => r.text())); ok('the calendar knows the new name', cal.includes('SUMMARY:New name') && !cal.includes('SUMMARY:Old name'))
const pt = (await S()).points[0].id; for (const X of [A, M]) await api(X, 'PUT', `/r/${t3}/points/${pt}/stance`, { stance: 'ok' }).catch(() => api(X, 'POST', `/r/${t3}/points/${pt}/stance`, { stance: 'ok' })); const long = async () => { const r = (await S()).room; return Math.round((r.endsAt - r.startsAt) / 60) }
ok('nothing shrinks unasked', await long() === 60, await long()); await api(A, 'PUT', '/r/' + t3, { autoShrink: true }); ok('switched on late, it shrinks at once', await long() === 30, await long()); await api(A, 'DELETE', '/r/' + t3)
await api(A, 'DELETE', R); await api(A, 'DELETE', '/r/' + t2)
console.log('problems', JSON.stringify([...new Set(problems)]), 'FAILED', bad); await Promise.all([A.close(), M.close()])
