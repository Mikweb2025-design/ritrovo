// How cleanly is the person cut out of the room? Rendered people with a known outline (cut/person.py), this version against an older one. Needs no Nextcloud.
// node tests/e2e/cut.mjs <dir for pictures> [scene,...]   BASE=<commit> what to compare with, ONLY=new|old
import { chromium } from 'playwright-core'
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const here = dirname(fileURLToPath(import.meta.url)), top = resolve(here, '../..'), out = process.argv[2], pick = process.argv[3]?.split(','), base = process.env.BASE ?? '078c479'
// The outline as the finished picture uses it can be asked for with one switch more in the last shader.
const bare = (s) => { const t = s.replace('uniform int cut, filt', 'uniform int bare; uniform int cut, filt').replace(/float seen = 1\.;/, 'float seen = 1., bareA = 0.;').replace('seen = smoothstep(', 'bareA = m; seen = smoothstep(').replace('o = vec4(clamp(c, 0., 1.), 1.);', 'o = vec4(clamp(c, 0., 1.), 1.); if (bare == 1) o = vec4(vec3(bareA), 1.);'); if (t.split('bareA').length !== 4) throw new Error('the last shader looks different, adapt cut.mjs'); return t }
const pack = async (old) => (await build({ stdin: { contents: old ? execFileSync('git', ['show', base + ':src/media/look.ts'], { cwd: top, encoding: 'utf8' }) : readFileSync(top + '/src/media/look.ts', 'utf8'), resolveDir: top + '/src/media', loader: 'ts' }, bundle: true, write: false, format: 'esm', jsx: 'automatic', jsxImportSource: 'preact', define: { 'process.env.NODE_ENV': '"production"' } })).outputFiles[0].text
const code = { '/old.js': bare(await pack(true)), '/new.js': bare(await pack(false)) }
const type = { js: 'text/javascript', wasm: 'application/wasm', jpg: 'image/jpeg', webp: 'image/webp', tflite: 'application/octet-stream' }
const server = createServer((q, a) => {
	const p = q.url.split('?')[0]; let body
	try { body = p === '/' ? '<!doctype html><script src="/roundtable/js/roundtable-main.js"></script>' : p.endsWith('roundtable-main.js') ? '' : code[p] ?? readFileSync(p.startsWith('/cut/') ? here + p : top + p.replace('/roundtable', '')) } catch { a.writeHead(404); return a.end() }
	a.writeHead(200, { 'Content-Type': p === '/' ? 'text/html' : type[p.split('.').pop()] ?? 'text/plain' }); a.end(body)
}).listen(0, '127.0.0.1'); await new Promise((r) => server.once('listening', r))
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
const SCENES = {
	hair: { who: 'anna', room: 'brick' }, // long hair in front of windows and a wall
	quick: { who: 'anna', room: 'bookwall', dx: 170, every: 1.3, hand: 1 }, // leans to and fro and waves
	dark: { who: 'marco', room: 'evening', dx: 8, every: 5 }, // black in front of black
	same: { who: 'anna', room: 'plaster', dx: 8, every: 5 }, // clothes like the wall
	far: { who: 'marco', room: 'office', size: 0.5, dx: 60, every: 5 }, // sits back
	upright: { who: 'anna', room: 'meeting', w: 720, h: 1280, size: 0.85, dx: 30, every: 4 }, // a telephone
	slow: { who: 'anna', room: 'bookwall', dx: 120, every: 2.2, hand: 1, wait: 45 }, // a weak machine
}
async function run(which, name, sc) {
	const ctx = await browser.newContext(), page = await ctx.newPage(); page.on('pageerror', (e) => console.log('  page', e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) console.log('  console', m.text().slice(0, 300)) })
	// Work of the page's script and of the browser's graphics process, in milliseconds since they began
	const cdp = await ctx.newCDPSession(page), all = await browser.newBrowserCDPSession(); await cdp.send('Performance.enable')
	await page.exposeFunction('meter', async () => { const m = (await cdp.send('Performance.getMetrics')).metrics.find((x) => x.name === 'TaskDuration').value, p = (await all.send('SystemInfo.getProcessInfo')).processInfo; return [m * 1000, p.filter((x) => x.type === 'GPU').reduce((n, x) => n + x.cpuTime * 1000, 0)] })
	await page.goto(`http://127.0.0.1:${server.address().port}/`)
	const r = await page.evaluate(async ([which, sc]) => {
		const load = async (u) => { const i = new Image(); i.src = u; await i.decode(); return createImageBitmap(i) }, sleep = (ms) => new Promise((r) => setTimeout(r, ms))
		const W = sc.w ?? 1280, H = sc.h ?? 720, who = await load(`/cut/${sc.who}.webp`), hand = await load('/cut/hand.webp'), room = await load(`/roundtable/img/places/${sc.room}.jpg`), size = sc.size ?? 1
		const cv = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
		// The grain of a real camera, half brighter and half darker
		const grain = [...Array(4)].map((_, k) => { const c = cv(256, 256), g = c.getContext('2d'), d = g.createImageData(256, 256); let s = k * 977 + 1; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647); for (let i = 0; i < d.data.length; i += 4) { const v = rnd() < 0.5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = rnd() * 16 } g.putImageData(d, 0, 0); return c })
		const pose = (g, n) => { // the person alone
			const t = n / 30, x = (sc.dx ?? 0) * Math.sin(t * 6.283 / (sc.every ?? 1)), k = H * size * (W < H ? 0.62 : 1), w = k * who.width / who.height
			g.drawImage(who, W / 2 - w / 2 + x, H - k, w, k)
			if (sc.hand) { g.save(); g.translate(W * 0.80 + x * 0.6, H * 0.98); g.rotate(0.28 * Math.sin(t * 7)); g.drawImage(hand, -115, -370, 230, 350); g.restore() }
		}
		const src = cv(W, H), g = src.getContext('2d'); let n = 0; const born = {}
		const k = Math.max(W / room.width, H / room.height)
		const draw = () => { n++; g.filter = 'none'; g.drawImage(room, (W - room.width * k) / 2, (H - room.height * k) / 2, room.width * k, room.height * k); pose(g, n); g.fillStyle = g.createPattern(grain[n % 4], 'repeat'); g.fillRect(0, 0, W, H); for (let b = 0; b < 10; b++) { g.fillStyle = n >> b & 1 ? '#fff' : '#000'; g.fillRect(b * 8, 0, 8, 8) } born[n] = performance.now() }
		draw(); const iv = setInterval(draw, 33), track = src.captureStream(30).getVideoTracks()[0]
		const bg = cv(W, H), b = bg.getContext('2d'), gr = b.createLinearGradient(0, 0, W, H); gr.addColorStop(0, '#2f8f86'); gr.addColorStop(1, '#c9e2d8'); b.fillStyle = gr; b.fillRect(0, 0, W, H); localStorage.setItem('roundtable.picture', bg.toDataURL('image/png'))
		const { Dresser } = await import(`/${which}.js`)
		if (sc.wait) { const id = setInterval(() => { const S = window.SelfieSegmentation; if (S && !S.prototype.held) { S.prototype.held = true; const s = S.prototype.send; S.prototype.send = async function (x) { const e = performance.now() + sc.wait; while (performance.now() < e); return s.call(this, x) }; clearInterval(id) } }, 1) }
		const d = new Dresser(track, { back: 'own', filter: 'none', light: false, aura: false, air: 'none', power: 1 }), gl = d.gl, shots = [], hand_ = d.hand.bind(d); let on = false, last = 0
		d.enough = H; Object.defineProperty(d, 'top', { get: () => H, set() {} }) // looking so closely is slow, the picture stays large all the same
		const fb = gl.createFramebuffer(), tap = gl.createTexture(), tf = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, tap); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, tf); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tap, 0)
		const which_ = () => { const mark = new Uint8Array(80 * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, d.tex.cam, 0); gl.readPixels(0, 4, 80, 1, gl.RGBA, gl.UNSIGNED_BYTE, mark); let id = 0; for (let b = 0; b < 10; b++) if (mark[(b * 8 + 4) * 4] > 128) id |= 1 << b; return id }
		let clock = null
		d.hand = (f) => {
			if (clock) clock.push(performance.now() - born[which_()])
			if (!on || shots.length >= 40) return hand_(f)
			const u = d.progs.final.u('bare'), px = new Uint8Array(W * H * 4), pic = new Uint8Array(W * H * 4)
			gl.bindFramebuffer(gl.FRAMEBUFFER, tf); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pic)
			gl.uniform1i(u, 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.uniform1i(u, 0)
			const id = which_()
			if (id !== last) { last = id; shots.push({ id, a: px.filter((_, i) => i % 4 === 0), pic }) }
			return hand_(f)
		}
		const t0 = performance.now(); while (d.stats.masks < 25 && performance.now() - t0 < 15000) await sleep(50)
		d.amb = [1, 1, 1, 1, 1, 1]
		// The cost first, without looking at every picture: everything until the graphics card is done, too
		await sleep(700); const f0 = d.stats.frames, m0 = d.stats.masks, w0 = await window.meter(), t1 = performance.now(); await sleep(3000); const w1 = await window.meter()
		const secs = (performance.now() - t1) / 1000, fps = (d.stats.frames - f0) / secs, masks = (d.stats.masks - m0) / secs, cost = { draw: d.stats.draw, cut: d.stats.cut, page: (w1[0] - w0[0]) / secs, card: (w1[1] - w0[1]) / secs }
		clock = []; await sleep(900); const late = clock.sort((a, b) => a - b)[clock.length >> 1]; clock = null
		const one = new Uint8Array(4), real = d.finish.bind(d); let gpu = 0, runs = 0
		const wait = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one) }
		d.finish = (...a) => { wait(); const t = performance.now(); for (let i = 0; i < 4; i++) { if (d.matte) d.matte(); real(...a) } wait(); gpu += performance.now() - t; runs++ }
		await sleep(700); d.finish = real; on = true
		const t2 = performance.now(); while (shots.length < 40 && performance.now() - t2 < 7000) await sleep(50)
		// The model breaks: nothing of the room may be seen through the last outline
		on = false; let bare = 0; window.SelfieSegmentation.prototype.send = () => Promise.reject(new Error('broken on purpose')); await sleep(1900)
		d.hand = (f) => { const u = d.progs.final.u('bare'), px = new Uint8Array(W * H * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, tf); gl.uniform1i(u, 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.uniform1i(u, 0); bare = Math.max(bare, px.reduce((m, v, i) => (i % 4 || v <= m ? m : v), 0) + 1); return hand_(f) }
		await sleep(300); clearInterval(iv); d.close(); track.stop()
		// Against the truth
		const c = cv(W, H).getContext('2d', { willReadFrequently: true }), back = b.getImageData(0, 0, W, H).data, S = { band: 0, nb: 0, wide: 0, hole: 0, ni: 0, leak: 0, no: 0, seen: 0, flick: 0, nf: 0 }, R = 10
		const slide = (src, w, h, up) => { const t = new Uint8Array(w * h), o = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = up ? 0 : 255; for (let k = Math.max(0, x - R); k <= Math.min(w - 1, x + R); k++) { const q = src[y * w + k]; if (up ? q > v : q < v) v = q } t[y * w + x] = v } for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) { let v = up ? 0 : 255; for (let k = Math.max(0, y - R); k <= Math.min(h - 1, y + R); k++) { const q = t[k * w + x]; if (up ? q > v : q < v) v = q } o[y * w + x] = v } return o }
		const pics = []; let prev = null, count = 0
		for (let s = 0; s < shots.length; s++) {
			const q = shots[s]; if (s % 2 && sc.dx > 10) { prev = q; continue }
			c.clearRect(0, 0, W, H); pose(c, q.id); const T = c.getImageData(0, 0, W, H).data, w = W / 2, h = H / 2, a = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = T[(y * 2 * W + x * 2) * 4 + 3]
			const R2 = slide(a, w, h, true), L2 = slide(a, w, h, false); count++
			for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
				const i = y * w + x, j = (H - 1 - y * 2) * W + x * 2, m = q.a[j] / 255, t = a[i] / 255, e = Math.abs(m - t)
				if (R2[i] > 12 && L2[i] < 242) {
					S.band += e; S.nb++; let v = 0; const p = (y * 2 * W + x * 2) * 4; for (let k = 0; k < 3; k++) v += Math.abs(q.pic[j * 4 + k] - (T[p + k] * t + back[p + k] * (1 - t))); S.seen += v / 3
					if (prev && !(sc.dx > 10)) { S.flick += Math.abs(q.a[j] - prev.a[j]) / 255; S.nf++ }
				} else if (t > 0.98) { S.hole += m < 0.85 ? 1 : 0; S.ni++ } else { S.leak += m > 0.15 ? 1 : 0; S.no++ }
			}
			prev = q
			if (s === 20 || s === 28) { const o = cv(W, H), z = o.getContext('2d'), I = z.createImageData(W, H), M = cv(W, H), y_ = M.getContext('2d'), J = y_.createImageData(W, H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) { I.data[(y * W + x) * 4 + k] = k === 3 ? 255 : q.pic[((H - 1 - y) * W + x) * 4 + k]; J.data[(y * W + x) * 4 + k] = k === 3 ? 255 : q.a[(H - 1 - y) * W + x] } z.putImageData(I, 0, 0); y_.putImageData(J, 0, 0); pics.push(o.toDataURL('image/jpeg', 0.92), M.toDataURL('image/jpeg', 0.9)) }
		}
		const x = gl.getExtension('WEBGL_debug_renderer_info')
		return { shots: shots.length, open: bare - 1, edge: S.band / S.nb * 100, seen: S.seen / S.nb, holes: S.hole / S.ni * 100, leak: S.leak / S.no * 100, flicker: S.nf ? S.flick / S.nf * 100 : null, late, fps, masks, draw: cost.draw, cut: cost.cut, gpu: gpu / Math.max(1, runs), page: cost.page, card: cost.card, pics }
	}, [which, sc])
	r.pics.forEach((p, i) => writeFileSync(`${out}/cut-${name}-${which}-${['a', 'am', 'b', 'bm'][i]}.jpg`, Buffer.from(p.split(',')[1], 'base64'))); delete r.pics; await ctx.close(); return r
}
const tell = { edge: 'edge error %', seen: 'edge colour error /255', holes: 'holes inside %', leak: 'room left over %', flicker: 'flicker %', late: 'ms behind camera', fps: 'pictures/s', masks: 'outlines/s', cut: 'ms per outline', draw: 'ms per picture (script)', gpu: 'ms for four pictures (gpu)', page: 'ms script per second', card: 'ms graphics process per second' }
let bad = 0
for (const [name, sc] of Object.entries(SCENES)) {
	if (pick && !pick.includes(name)) continue
	const o = process.env.ONLY === 'new' ? null : await run('old', name, sc), n = process.env.ONLY === 'old' ? null : await run('new', name, sc)
	console.log(name.padEnd(9) + Object.keys(tell).map((k) => `${k} ${o ? o[k]?.toFixed(2) ?? '-' : ''}>${n ? n[k]?.toFixed(2) ?? '-' : ''}`).join('  ') + `  (${(n ?? o).shots})  broken model shows ${(n ?? o).open}`)
	if (o && n && (n.edge > o.edge * 1.05 || n.shots < 5 || n.open !== 0)) { bad++; console.log('FAIL', name) }
}
console.log(tell, 'FAILED', bad); await browser.close(); server.close(); process.exit(bad ? 1 : 0)
