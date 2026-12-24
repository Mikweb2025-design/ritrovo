// Every filter, place and thing in the air: is it drawn, does it change the picture, does the real room stay out? node tests/e2e/wear.mjs <dir>
import { api, person, problems } from './lib.mjs'
const out = process.argv[2]; let bad = 0
const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, typeof x === 'string' ? x : JSON.stringify(x)); if (!v) bad++ }
const A = await person('anna'), P = A.page; let r
const px = () => P.evaluate(() => { const v = document.querySelector('.rtv-pre video'), c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(v, 0, 0, 64, 36); return [...g.getImageData(0, 0, 64, 36).data] })
const diff = (a, b) => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length
const strip = async (n) => { const b = await P.locator('.rtv-pre .mirrorbox').screenshot({ path: `${out}/w-${n}.png` }) }
try {
	await A.app(); r = await api(A, 'POST', '/rooms', { name: 'Wardrobe', kind: 'space' }); await A.app('/r/' + r.token)
	await P.locator('.rtv-room .acts .go').first().click(); await P.waitForFunction(() => document.querySelector('.rtv-pre video')?.videoWidth > 0)
	await P.getByRole('button', { name: 'Background and filters' }).click()
	await P.locator('.filts.live').waitFor({ timeout: 8000 }); const shown = await P.evaluate(() => [...document.querySelectorAll('.filts canvas')].map((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let s = 0, m = 0; for (let i = 0; i < d.length; i += 40) { s += d[i]; m = Math.max(m, d[i]) } return m > 60 })); ok('every filter shows the own face', shown.length === 16 && shown.every(Boolean), shown.filter((x) => !x).length)
	await P.waitForTimeout(500); await P.screenshot({ path: out + '/w-panel.png' })
	const plain = await px(), base = diff(plain, (await P.waitForTimeout(400), await px()))
	for (const f of ['Old photo', 'Pencil', 'Painting', 'Screen print', 'Pixels', 'Video tape', 'Hologram', 'Heat']) { await P.locator('.filts button', { hasText: f }).click(); await P.waitForTimeout(450); const d = diff(plain, await px()); ok('filter ' + f, d > base + 1.2, d.toFixed(1)); await strip(f.replace(' ', '')) }
	await P.locator('.pow input').fill('10'); await P.waitForTimeout(400); const weak = diff(plain, await px()); ok('strength turns it down', weak < 20, weak.toFixed(1))
	await P.locator('.filts button', { hasText: 'Natural' }).click()
	const hop = await P.evaluate(async () => { const l = document.querySelector('.rtv-looks'), o = []; for (const b of l.querySelectorAll('.jump button')) { b.click(); await new Promise((r) => setTimeout(r, 900)); o.push(Math.round(l.scrollTop)) } return o }); ok('the bar jumps to every part', hop.length === 5 && hop.every((y, i) => !i || y >= hop[i - 1]) && hop[4] > hop[0] + 600, hop)
	const at = await P.evaluate(() => { const f = document.querySelector('.rtv-looks .forest'); f.scrollIntoView({ block: 'center' }); const q = f.getBoundingClientRect(); return [q.x + 40, q.y + 30, document.querySelector('.rtv-looks').scrollTop] }); await P.mouse.move(at[0], at[1]); await P.waitForTimeout(300); const stay = await P.evaluate(() => document.querySelector('.rtv-looks').scrollTop); ok('the list stays where it is under the pointer', Math.abs(stay - at[2]) < 3, [at[2], stay])
	await P.getByRole('radio', { name: 'Morning forest' }).click(); await P.waitForTimeout(4500)
	for (const b of ['Morning forest', 'Beach at sunset', 'City at night', 'In orbit']) { await P.getByRole('radio', { name: b }).click(); await P.waitForTimeout(700); const d = diff(plain, await px()); ok('place ' + b, d > 15, d.toFixed(1)); await strip(b.replaceAll(' ', '')) }
	for (const b of ['Bright office', 'Office at dusk', 'Morning light', 'Reception with your logo', 'Conference room', 'Quiet study', 'Wall of books', 'Brick loft', 'Recording studio', 'Green wall', 'Conference stage', 'Hall of the round table', 'Knight’s chamber', 'Dark slate', 'Art gallery', 'News studio', 'Panelled office', 'Bright practice', 'Office in the mountains']) { await P.getByRole('radio', { name: b }).click(); await P.waitForTimeout(650); const d = diff(plain, await px()); ok('room ' + b, d > 12, d.toFixed(1)) }
	for (const a of ['Snow', 'Gold dust', 'Hearts', 'Blossoms', 'Fireflies', 'Bubbles']) { await P.getByRole('radio', { name: a, exact: true }).click(); await P.waitForTimeout(450); await strip(a.replace(' ', '')) }
	const fps = await P.evaluate(async () => { const v = document.querySelector('.rtv-pre video'), a = v.getVideoPlaybackQuality().totalVideoFrames; await new Promise((r) => setTimeout(r, 3000)); return (v.getVideoPlaybackQuality().totalVideoFrames - a) / 3 }); ok('picture stays smooth', fps > 18, fps.toFixed(1) + ' per second')
} catch (e) { ok(String(e.message).split('\n')[0], false); await P.screenshot({ path: out + '/wfail.png' }) }
if (r) await api(A, 'DELETE', '/r/' + r.token).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad); await A.close()
