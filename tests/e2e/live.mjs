// Captions while somebody is still speaking, in a language nobody has chosen, translated for the reader, improved after the call.
// Needs tests/speech/app with the slow provider preferred and the fast one chosen for captions. node tests/e2e/live.mjs <outdir>
import { api, person, problems } from './lib.mjs'
const out = process.argv[2], sleep = (ms) => new Promise((r) => setTimeout(r, ms)); let bad = 0
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, x); if (!v) bad++ }
const [A, M] = await Promise.all([person('anna'), person('marco')])
try {
	for (const p of [A, M]) await p.page.addInitScript(() => { delete window.Translator; if (location.search.includes('x')) return; localStorage.removeItem('roundtable.speak') })
	await A.app(); await M.app(); await M.page.evaluate(() => localStorage.setItem('roundtable.read', 'it'))
	const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Live words', kind: 'space', members: ['marco'] }), state = () => api(A, 'GET', `/r/${tk}/state`)
	for (const p of [A, M]) { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go').click(); if (p === M) await p.page.getByRole('button', { name: 'Microphone' }).click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
	await A.page.waitForFunction(() => document.querySelectorAll('.rtv-tile').length === 2 && !document.querySelector('.rtv-stage .link'))
	for (const p of [A, M]) await p.page.evaluate(() => { window.seen = []; let voice = 0; setInterval(() => { const t = performance.now(), c = [...document.querySelectorAll('.rtv-caps p:not(.ear)')].map((p) => (p.className.includes('now') ? '~' : '=') + p.querySelector('span[dir]').innerText.trim()).join(' / '); if (c && window.seen.at(-1)?.[1] !== c) window.seen.push([Math.round(t), c]) }, 50) })
	await tool(A.page, 'Captions and translation'); await A.page.getByRole('radio', { name: /original/i }).first().click(); const t0 = await A.page.evaluate(() => performance.now())
	await sleep(24000); await M.page.screenshot({ path: out + '/98-live.png' })
	const a = await A.page.evaluate(() => window.seen), m = await M.page.evaluate(() => window.seen)
	console.log('first words after', Math.round(a[0]?.[0] - t0), 'ms'); for (const [t, c] of a.slice(0, 12)) console.log('   A', Math.round(t - t0), c.slice(0, 150)); for (const [t, c] of m.slice(0, 8)) console.log('   M', c.slice(0, 150))
	ok('words appear while still speaking', a.some(([, c]) => c.includes('~'))); ok('they grow several times', a.filter(([, c]) => c.includes('~')).length >= 2); ok('the other one sees them too', m.some(([, c]) => c.includes('~')) || m.length > 2)
	const s = await state(), l = s.speech.lines; console.log(l.map((x) => `   ${x.lang}: ${x.body}`).join('\n')); ok('language recognised without choosing', l.length > 0 && l.every((x) => x.lang === (process.env.EXPECT ?? 'en')), [...new Set(l.map((x) => x.lang))].join())
	ok('reader gets the translation of the server', m.some(([, c]) => c.includes('-it»'))); ok('no line is shown twice', !a.some(([, c]) => { const p = c.split(' / ').map((x) => x.slice(1)); return new Set(p).size < p.length }))
	await A.page.locator('.rtv-stage footer').getByRole('button', { name: 'Hide the captions' }).click(); ok('captions can be hidden', await A.page.locator('.rtv-caps').count() === 0)
	await api(A, 'POST', `/r/${tk}/call/end`); await sleep(1500)
	await A.page.locator('.rtv-file', { hasText: 'Transcript' }).waitFor({ timeout: 45000 }); ok('transcript file right after the call', true); console.log('token', tk)
	const { execSync } = await import('node:child_process'); console.log('worker', execSync('docker exec -u www-data nc-roundtable php /tmp/worker.php').toString().trim())
	const s2 = await state(); ok('thorough recognition replaced the draft', s2.speech.lines.every((x) => x.body.startsWith('Heard again')), s2.speech.lines.length)
	ok('no sound is left', await A.page.evaluate(async () => { const d = await (await fetch('/remote.php/dav/files/anna/.roundtable-speech/', { method: 'PROPFIND', headers: { Depth: '1', requesttoken: OC.requestToken } })).text(); return d.split('<d:response>').length === 2 }))
	await api(A, 'DELETE', '/r/' + tk)
} catch (e) { bad++; console.log('FAIL', String(e.message).split('\n').slice(0, 4).join(' | ')); await A.page.screenshot({ path: out + '/live-fail.png' }) }
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A.close(), M.close()]); process.exit(bad ? 1 : 0)
