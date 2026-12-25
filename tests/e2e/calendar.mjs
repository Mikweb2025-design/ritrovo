// A video call from inside the Calendar app, and every way an invitation leaves by mail.
// node tests/e2e/calendar.mjs <dir for pictures> <dir where the test mailbox puts its mails>
import { readdirSync, readFileSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { api, person, problems, URL_ } from './lib.mjs'
const [, , out, box] = process.argv; let bad = 0
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, x); if (!v) bad++ }
const decode = (s) => s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
const mails = () => readdirSync(box).sort().map((f) => { const raw = readFileSync(`${box}/${f}`, 'latin1'); const b64 = [...raw.matchAll(/base64\r?\n(?:[\w-]+:.*\r?\n)*\r?\n([A-Za-z0-9+/=\r\n]+)/g)].map((m) => Buffer.from(m[1], 'base64').toString()).join('\n'); return { to: f.slice(4, -4), subject: raw.match(/^Subject: (.*(?:\r?\n .*)*)/m)?.[1] ?? '', text: decode(raw) + b64 } })
const clear = () => readdirSync(box).forEach((f) => rmSync(`${box}/${f}`))
const until = async (fn, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms;) { const v = await fn(); if (v) return v; await new Promise((r) => setTimeout(r, 250)) } return null }
const occ = (...a) => execFileSync('docker', ['exec', '-u', 'www-data', 'nc-roundtable', 'php', 'occ', ...a])
const A = await person('anna'), P = A.page
try {
	clear(); const t0 = Math.floor(Date.now() / 86400000) * 86400 + 3 * 86400 + 9 * 3600, title = 'Garden plan ' + Date.now().toString(36)
	await P.goto(`${URL_}/index.php/apps/calendar/timeGridDay/now/new/full/0/${t0}/${t0 + 3600}`)
	const add = P.getByRole('button', { name: 'Add a Round Table video call' }); await add.waitFor({ timeout: 25000 }); await P.locator('.property-title input').fill(title); await P.waitForTimeout(400); await P.screenshot({ path: out + '/95-calendar-add.png' })
	await add.click(); await P.getByRole('link', { name: 'Join the video call' }).waitFor()
	const link = await P.getByRole('link', { name: 'Join the video call' }).getAttribute('href'); let tk = link.split('/r/')[1]; ok('link stands in place and text', !!tk && (await P.locator('.property-location').innerText()).includes(link) && (await P.locator('.property-description').innerText()).includes(link), link)
	await P.getByRole('button', { name: 'Remove', exact: true }).click(); await add.waitFor(); ok('can be taken out again', !(await P.locator('.property-description, .property-location').allInnerTexts()).join().includes(link)); await P.waitForTimeout(600)
	await add.click(); await P.getByRole('link', { name: 'Join the video call' }).waitFor(); tk = (await P.getByRole('link', { name: 'Join the video call' }).getAttribute('href')).split('/r/')[1]
	for (const who of ['marco', 'guest@outside.test']) { const s = P.locator('.invitees-search input, .invitees-list input[type=search]').first(); await s.click(); await s.fill(who); await P.waitForTimeout(1800); await P.locator('[role=listbox] [role=option]:visible').first().click() }
	await P.waitForTimeout(500); await P.screenshot({ path: out + '/96-calendar-ready.png' })
	await P.getByRole('button', { name: /^(Save|Send)/ }).last().click()
	const st = () => api(A, 'GET', `/r/${tk}/state`), room = await until(async () => { const s = await st(); return s.room.startsAt ? s : null })
	ok('room takes time and name from the event', room?.room.startsAt === t0 && room.room.endsAt === t0 + 3600 && room.room.name === title, room && `${room.room.name} ${room.room.startsAt - t0}`)
	ok('invited colleague is a member', room?.members.some((m) => m.id === 'marco'))
	const got = await until(() => { const l = mails(); return l.length >= 2 ? l : null }) ?? mails()
	ok('mail to colleague and to outside, with the link', ['marco@example.test', 'guest@outside.test'].every((x) => got.some((m) => m.to === x && m.text.includes('/apps/roundtable/r/' + tk))), got.map((m) => m.to).join())
	// Somebody drags the event to another hour, then deletes it.
	const dav = (method, path, body, h = {}) => P.evaluate(async ([m, p, b, h]) => { const r = await fetch('/remote.php/dav/calendars/anna/' + p, { method: m, body: b ?? undefined, headers: { requesttoken: OC.requestToken, 'Content-Type': 'text/calendar', ...h } }); return [r.status, await r.text()] }, [method, path, body, h])
	let mine; for (const cal of ['personal', 'tasks']) { const list = await dav('PROPFIND', cal + '/', '<d:propfind xmlns:d="DAV:"><d:prop><d:getetag/></d:prop></d:propfind>', { Depth: '1', 'Content-Type': 'application/xml' })
		for (const [, h] of list[1].matchAll(/calendars\/anna\/(\w+\/[^<]+\.ics)/g)) { const [, ics] = await dav('GET', h); if (ics.replace(/\r?\n[ \t]/g, '').includes(tk)) mine = [h, ics] } }
	const pad = (d) => new Date(d * 1000).toISOString().replace(/[-:]|\.\d+/g, ''), moved = mine[1].replace(/DTSTART[^\r\n]*/g, (x, i) => (i > mine[1].indexOf('BEGIN:VEVENT') ? 'DTSTART:' + pad(t0 + 7200) : x)).replace(/DTEND[^\r\n]*/, 'DTEND:' + pad(t0 + 9000)).replace(/SEQUENCE:(\d+)/, (_, n) => 'SEQUENCE:' + (+n + 1))
	clear(); const put = await dav('PUT', mine[0], moved); const s2 = await st(); ok('moving the event moves the room', s2.room.startsAt === t0 + 7200 && s2.room.endsAt === t0 + 9000, put[0]); ok('and it is said in the room', s2.messages.some((m) => m.body === 'moved')); ok('the change is mailed', await until(() => mails().some((m) => m.to === 'guest@outside.test')))
	clear(); await api(A, 'POST', `/r/${tk}/invite`, { emails: ['late@outside.test'] }); ok('later guest is mailed through the event', await until(() => mails().some((m) => m.to === 'late@outside.test' && m.text.includes(tk))), mails().map((m) => m.to).join())
	await api(A, 'POST', `/r/${tk}/members`, { members: ['sofia'] }); ok('later colleague too', await until(() => mails().some((m) => m.to === 'sofia@example.test' && m.text.includes(tk))))
	await dav('DELETE', mine[0]); ok('deleting the event calls the meeting off', (await st()).room.state === 'cancelled')

	clear(); const r2 = await api(A, 'POST', '/rooms', { name: 'Room without event', kind: 'space', members: ['marco'], emails: ['new@outside.test'], mail: true })
	const m2 = await until(() => { const l = mails(); return l.length >= 2 ? l : null }) ?? mails(); ok('room without event is mailed directly', m2.length === 2 && m2.every((m) => m.text.includes(r2.token)), m2.map((m) => `${m.to}: ${m.subject}`).join(' | '))
	clear(); const r3 = await api(A, 'POST', '/rooms', { name: 'Planned in Round Table', kind: 'meeting', start: t0, calendar: true, mail: true, members: ['marco'], emails: ['x@outside.test'], points: [{ title: 'Seeds', minutes: 15 }] })
	await P.waitForTimeout(2500); const m3 = mails(); ok('planned in Round Table: one mail each, with the link', m3.length === 2 && m3.every((m) => m.text.includes(r3.token)), m3.map((m) => m.to).join())
	// "Accept" in the mail, also when a second account has the organiser's address.
	const accept = m3.find((m) => m.to === 'x@outside.test')?.text.match(/\/apps\/dav\/invitation\/accept\/\w+/)?.[0]
	occ('user:setting', 'marco', 'settings', 'email', 'anna@example.test')
	const answer = async (how) => { const r = await A.ctx.request.get(URL_ + '/index.php' + accept.replace('accept', how)); return (await r.text()).includes('updated successfully') }, stat = async () => (await dav('GET', `personal/roundtable-${r3.token}.ics`))[1].replace(/\r?\n[ \t]/g, '').match(/ATTENDEE[^\r\n]*x@outside\.test/)?.[0].match(/PARTSTAT=([A-Z-]+)/)?.[1]
	try { const a = await answer('accept'), b = await stat(), c = await answer('decline'), d = await stat(); ok('answers from the mail arrive although two accounts share the address', a && b === 'ACCEPTED' && c && d === 'DECLINED', [a, b, c, d].join()) } finally { occ('user:setting', 'marco', 'settings', 'email', 'marco@example.test') }
	const again = await answer('accept'); ok('and with one account as before', again && await stat() === 'ACCEPTED')
	await A.app('/r/' + r2.token); await P.getByRole('tab', { name: 'People' }).click(); await P.locator('.rtv-members .rtv-people input').fill('friend@outside.test'); await P.keyboard.press('Enter'); await P.locator('.rtv-members .addp .go').click(); ok('invited from the people list', await until(() => mails().some((m) => m.to === 'friend@outside.test'))); await P.screenshot({ path: out + '/97-people.png' })
	for (const x of [tk, r2.token, r3.token]) await api(A, 'DELETE', '/r/' + x)
} catch (e) { bad++; console.log('FAIL', String(e.message).split('\n').slice(0, 5).join(' | ')); await P.screenshot({ path: out + '/calendar-fail.png' }) }
console.log('problems', problems, 'FAILED', bad); await A.close(); process.exit(bad ? 1 : 0)
