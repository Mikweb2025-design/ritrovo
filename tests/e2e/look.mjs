// Backgrounds, filters, shared places, being away, templates. node tests/e2e/look.mjs <dir for pictures>
import { api, person, problems, URL_ } from './lib.mjs'
const dir = process.argv[2]; let bad = 0
const step = async (n, f) => { try { const r = await f(); console.log('ok', n, r ?? '') } catch (e) { bad++; console.log('FAIL', n, String(e.message ?? e).split('\n')[0]) } }
const must = (c, m) => { if (!c) throw new Error(typeof m === 'string' ? m : JSON.stringify(m)) }
const [A, M] = await Promise.all([person('anna'), person('marco')])
const shot = (p, n) => p.page.screenshot({ path: `${dir}/${n}.png` })
/** Average colour of a part of a video, and how much changes inside it. */
const see = (page, sel, [x, y, w, h]) => page.evaluate(([s, x, y, w, h]) => { const v = document.querySelector(s), c = document.createElement('canvas'); c.width = 32; c.height = 32; const g = c.getContext('2d'); g.drawImage(v, x * v.videoWidth, y * v.videoHeight, w * v.videoWidth, h * v.videoHeight, 0, 0, 32, 32); const d = g.getImageData(0, 0, 32, 32).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < 4096; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2] } return [r, gg, b].map((q) => Math.round(q / 1024)) }, [sel, x, y, w, h])
/** How much of the edges of the own room can still be found: correlation of both pictures' edges, over several moments so snow cancels out. */
let room = null
const edges = (page, sel, [x, y, w, h]) => page.evaluate(async ([s, x, y, w, h]) => { const v = document.querySelector(s), c = document.createElement('canvas'), W = 96, H = 96; c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }), sum = new Float64Array(W * H); for (let k = 0; k < 8; k++) { g.drawImage(v, x * v.videoWidth, y * v.videoHeight, w * v.videoWidth, h * v.videoHeight, 0, 0, W, H); const d = g.getImageData(0, 0, W, H).data; for (let i = 0; i < W * H; i++) sum[i] += (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 24; await new Promise((ok) => setTimeout(ok, 60)) } const e = []; for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) e.push(Math.hypot(sum[j * W + i + 1] - sum[j * W + i - 1], sum[(j + 1) * W + i] - sum[(j - 1) * W + i])); return e }, [sel, x, y, w, h])
const detail = async (page, sel, box) => { const e = await edges(page, sel, box), n = e.length, m = (q) => q.reduce((a, b) => a + b, 0) / n, a = m(room), b = m(e); let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { ab += (room[i] - a) * (e[i] - b); aa += (room[i] - a) ** 2; bb += (e[i] - b) ** 2 } return +(ab / Math.sqrt(aa * bb || 1)).toFixed(3) }
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const CORNER = [0.02, 0.05, 0.14, 0.3], FACE = [0.42, 0.25, 0.16, 0.3]
await step('a template fills the plan', async () => {
	await A.app('/'); await A.page.getByRole('button', { name: /Plan a meeting|Plan/ }).first().click()
	await A.page.getByRole('button', { name: 'Decision' }).click()
	must(await A.page.locator('.rtv-compose aside .len strong').textContent() === '30', 'length'); must(await A.page.getByLabel('What is it about?').inputValue() === 'Decision', 'name')
	await A.page.getByLabel('What is it about?').fill('Our own round'); await A.page.getByRole('button', { name: 'Keep as a template' }).click()
	await A.page.locator('.pats .own button', { hasText: 'Our own round' }).waitFor(); await A.page.waitForTimeout(900); await shot(A, '90-templates')
	await A.page.getByRole('button', { name: 'Remove Our own round' }).click(); await A.page.keyboard.press('Escape')
})
const r = await api(A, 'POST', '/rooms', { name: 'Looks', kind: 'space', members: ['marco'], points: [], start: 0, minutes: 30, guests: false, lobby: false, password: '', emails: [], autoShrink: false, calendar: false, mail: false })
await Promise.all([A, M].map((p) => p.app('/r/' + r.token)))
await Promise.all([A, M].map((p) => p.page.getByRole('button', { name: /^(Start call|Join|Start|Call|Join the call)$/ }).first().click()))
const pre = A.page.locator('.rtv-pre'); await pre.waitFor()
let plain, face
await step('own room at first', async () => { await A.page.waitForFunction(() => document.querySelector('.rtv-pre video')?.videoWidth > 0); await A.page.waitForTimeout(500); plain = await see(A.page, '.rtv-pre video', CORNER); face = await see(A.page, '.rtv-pre video', FACE); room = await edges(A.page, '.rtv-pre video', [0.76, 0.1, 0.2, 0.5]); return JSON.stringify([plain, face]) })
await A.page.getByRole('button', { name: 'Background and filters' }).click()
for (const [k, name] of [['studio', 'Studio'], ['shelves', 'Library'], ['loft', 'Sunny loft'], ['winter', 'Winter night'], ['aurora', 'Northern lights'], ['blur', 'Blurred']]) await step(`background ${k}`, async () => {
	const t0 = Date.now(); await A.page.getByRole('radio', { name, exact: true }).click()
	await A.page.waitForTimeout(k === 'studio' ? 5000 : 1500)
	const c = await see(A.page, '.rtv-pre video', CORNER), f = await see(A.page, '.rtv-pre video', FACE); await shot(A, `91-${k}`)
	must(k === 'blur' || far(c, plain) > 12, ['corner', c, plain]); must(far(f, face) < 45, ['face lost', f, face]); return JSON.stringify([c, f, Date.now() - t0])
})
await A.page.getByRole('radio', { name: 'Winter night' }).click()
for (const [k, name] of [['mono', 'Black and white'], ['film', 'Film'], ['dream', 'Dream'], ['comic', 'Comic'], ['neon', 'Neon'], ['warm', 'Warm']]) await step(`filter ${k}`, async () => { await A.page.getByRole('radio', { name, exact: true }).click(); await A.page.waitForTimeout(500); await A.page.locator('.rtv-pre .mirrorbox').screenshot({ path: `${dir}/92-${k}.png` }); const f = await see(A.page, '.rtv-pre video', FACE); const w = await detail(A.page, '.rtv-pre video', [0.76, 0.1, 0.2, 0.5]); must(Math.abs(w) < 0.12, ['the room shines through', w]); if (k === 'mono') must(Math.abs(f[0] - f[2]) < 5, f); return JSON.stringify([f, w]) })
await A.page.getByRole('radio', { name: 'Natural' }).click(); await A.page.getByRole('switch', { name: 'Better light' }).click(); await A.page.getByRole('switch', { name: 'Glow while I speak' }).click()
await A.page.waitForTimeout(1500); await shot(A, '93-light')
await Promise.all([A, M].map((p) => p.page.locator('.rtv-pre .xl').click()))
await step('the other one sees the place, not the room', async () => { const s = '.rtv-tile[data-name^="Anna" i] video'; await M.page.waitForFunction((s) => document.querySelector(s)?.videoWidth > 0, s, { timeout: 25000 }); await M.page.waitForTimeout(3000); const c = await see(M.page, s, CORNER); must(far(c, plain) > 12, [c, plain]); await shot(M, '94-remote'); return JSON.stringify(c) })
await step('changing it during the call', async () => { await A.page.keyboard.press('b'); await A.page.getByRole('radio', { name: 'Northern lights' }).click(); await A.page.waitForTimeout(1500); await shot(A, '95-panel') })
await step('inviting everyone to the same place', async () => { await A.page.getByRole('button', { name: 'Invite everyone to this place' }).click(); await M.page.getByRole('button', { name: 'Come along' }).click(); await M.page.waitForTimeout(5000); await A.page.keyboard.press('b'); await A.page.waitForTimeout(1200); await shot(A, '96-together') })
await step('a hidden window keeps sending', async () => { const other = await A.ctx.newPage(); await other.goto('about:blank'); await other.bringToFront(); const q = '.rtv-tile[data-name^="Anna" i] video', n = () => M.page.evaluate((s) => document.querySelector(s).getVideoPlaybackQuality().totalVideoFrames, q); const a = await n(); await M.page.waitForTimeout(3000); const b = await n(); await other.close(); must(b - a > 25, [a, b]); return b - a })
await step('camera off means really off, and on again', async () => { await A.page.bringToFront(); await A.page.getByRole('button', { name: /^Camera off/ }).click(); await A.page.waitForTimeout(500); await A.page.getByRole('button', { name: /^Camera on/ }).click(); await A.page.waitForTimeout(2500); const c = await see(A.page, '.rtv-tile video.mirror', CORNER); must(far(c, plain) > 12, [c, plain]) })
await step('back to the own room', async () => { await A.page.keyboard.press('b'); await A.page.getByRole('radio', { name: 'My room' }).click(); await A.page.waitForTimeout(1500); const c = await see(A.page, '.rtv-tile video.mirror', CORNER); must(far(c, plain) < 30, [c, plain]) })
await api(A, 'DELETE', `/r/${r.token}`).catch(() => {})
console.log('problems', [...new Set(problems)], 'FAILED', bad)
await Promise.all([A.close(), M.close()])
