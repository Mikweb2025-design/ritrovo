// The reception shows the logo of this Nextcloud: for members, for guests, readable, and nothing when there is none.
// node tests/e2e/sign.mjs <dir>   needs a dark logo set with `occ theming:config logo`; SIGN=none expects an empty wall
import { api, person, problems, URL_ } from './lib.mjs'
const out = process.argv[2], none = process.env.SIGN === 'none'; let bad = 0
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)); if (!v) bad++ }
const [A, G] = await Promise.all([person('anna'), person('marco', { guest: true })]); let r
/** How many points on the sign are bright, and whether the own picture is mirrored. */
const wall = (P) => P.evaluate(() => { const v = document.querySelector('.rtv-pre video'), c = document.createElement('canvas'); c.width = 640; c.height = 360; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 640, 360); const d = g.getImageData(425, 95, 179, 92).data; let n = 0; for (let i = 0; i < d.length; i += 4) if ((d[i] + d[i + 1] + d[i + 2]) / 3 > 150) n++; return { bright: n, turned: getComputedStyle(v).transform } })
try {
	await A.app(); r = await api(A, 'POST', '/rooms', { name: 'Front desk', kind: 'space', guests: true })
	for (const [who, X] of [['member', A], ['guest', G]]) {
		const P = X.page
		if (X === A) { await A.app('/r/' + r.token); await P.locator('.rtv-room .acts .go').first().click() } else { await P.goto(`${URL_}/index.php/apps/roundtable/r/${r.token}`); await P.locator('input:visible').first().fill('Visitor'); await P.keyboard.press('Enter'); await P.locator('.rtv-room .acts .go, .rtv-room .acts .live').first().click() }
		await P.waitForFunction(() => document.querySelector('.rtv-pre video')?.videoWidth > 0, null, { timeout: 12000 })
		await P.getByRole('button', { name: 'Background and filters' }).click(); await P.getByRole('radio', { name: 'Reception with your logo' }).click()
		await P.waitForTimeout(3500); const w = await wall(P); await P.locator('.rtv-pre .mirrorbox').screenshot({ path: `${out}/sign-${who}.png` })
		ok(who + (none ? ': the wall stays empty' : ': the logo hangs there, light on dark'), none ? w.bright < 40 : w.bright > 250, w); ok(who + (none ? ': mirrored as always' : ': it can be read'), none ? w.turned !== 'none' : w.turned === 'none')
		if (!none) { const seen = await P.evaluate(async () => { const s = new Set(), v = document.querySelector('.rtv-pre video'), i = setInterval(() => s.add(getComputedStyle(v).transform), 5); const f = [...document.querySelectorAll('.filts button')]; for (const k of [1, 2, 0]) { f[k].click(); await new Promise((r) => setTimeout(r, 250)) } clearInterval(i); return [...s] }); ok(who + ': a filter does not flip the picture', seen.length === 1 && seen[0] === 'none', seen) }
		await P.getByRole('radio', { name: 'My room', exact: true }).click(); await P.waitForTimeout(500); ok(who + ': the plain camera is a mirror again', await P.evaluate(() => !document.documentElement.hasAttribute('data-rtv-sign') && getComputedStyle(document.querySelector('.rtv-pre video')).transform !== 'none'))
		await P.getByRole('radio', { name: 'Bright office' }).click(); await P.waitForTimeout(700); ok(who + ': elsewhere the mirror is back', (await wall(P)).turned !== 'none')
	}
} catch (e) { ok(String(e.message).split('\n')[0], false); await A.page.screenshot({ path: out + '/signfail-a.png' }); await G.page.screenshot({ path: out + '/signfail-g.png' }) }
if (r) await api(A, 'DELETE', '/r/' + r.token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await Promise.all([A.close(), G.close()])
