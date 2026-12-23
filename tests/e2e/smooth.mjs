// How busy the browser is during a call, in every view. node tests/e2e/smooth.mjs <outdir>
import { api, person, problems } from './lib.mjs'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), names = (process.env.WHO ?? 'anna,marco,sofia').split(',')
const all = await Promise.all(names.map((n) => person(n))), A = all[0]
await A.app(); await A.page.evaluate((b) => b ? localStorage.setItem('ritrovo.look', JSON.stringify({ back: b, light: true, aura: true })) : localStorage.removeItem('ritrovo.look'), process.env.LOOK ?? ''); const { token: tk } = await api(A, 'POST', '/rooms', { name: 'Smooth', kind: 'space', members: names.slice(1), points: [{ title: 'One', minutes: 10 }] })
for (const p of all) { await p.app('/r/' + tk); await p.page.locator('.rtv-room .acts .go').click(); await p.page.locator('.rtv-pre .go').click(); await p.page.waitForSelector('.rtv-stage') }
await A.page.waitForFunction((n) => document.querySelectorAll('.rtv-tile').length === n && !document.querySelector('.rtv-stage .link'), names.length, { timeout: 20000 })
if (process.env.CAPS) await api(A, 'POST', `/r/${tk}/transcript`, { on: true })
await sleep(3000); const c = await A.ctx.newCDPSession(A.page); await c.send('Performance.enable'); if (process.env.SLOW) await c.send('Emulation.setCPUThrottlingRate', { rate: +process.env.SLOW })
const m = async () => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]))
for (const view of ['Everyone', 'Speaker', 'Round table', 'Panorama']) {
	await A.page.getByRole('radio', { name: view }).click(); await sleep(1500); const a = await m()
	const f = await A.page.evaluate(() => new Promise((ok) => { let n = 0, worst = 0, last = performance.now(), slow = 0; const t0 = last; const g = (t) => { const d = t - last; last = t; n++; if (d > 34) slow++; worst = Math.max(worst, d); if (t - t0 < 5000) requestAnimationFrame(g); else ok({ fps: Math.round(n / 5), slow, worst: Math.round(worst) }) }; requestAnimationFrame(g) }))
	const b = await m(), pc = (k) => ((b[k] - a[k]) / (b.Timestamp - a.Timestamp) * 100).toFixed(1) + '%'
	console.log(view.padEnd(12), JSON.stringify(f), 'busy', pc('TaskDuration'), 'script', pc('ScriptDuration'), 'style', pc('RecalcStyleDuration'), 'layout', pc('LayoutDuration'), 'styles/s', Math.round((b.RecalcStyleCount - a.RecalcStyleCount) / 5), 'heap', Math.round(b.JSHeapUsedSize / 1e6) + 'MB')
}
if (process.env.PROFILE) { await c.send('Profiler.enable'); await c.send('Profiler.start'); await sleep(5000); const { profile } = await c.send('Profiler.stop'), self = new Map(), dt = profile.timeDeltas, by = new Map(profile.nodes.map((n) => [n.id, n])); profile.samples.forEach((s, i) => { const n = by.get(s).callFrame, k = n.functionName + ' ' + n.url.split('/').pop().slice(0, 24) + ':' + n.columnNumber; self.set(k, (self.get(k) ?? 0) + dt[i] / 1000) }); console.log([...self].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `   ${Math.round(v)}ms ${k}`).join('\n')) }
await api(A, 'POST', `/r/${tk}/call/end`); await api(A, 'DELETE', '/r/' + tk); console.log('problems', [...new Set(problems)]); await Promise.all(all.map((p) => p.close()))
