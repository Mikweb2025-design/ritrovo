import { chromium } from 'playwright-core'
import { existsSync, readFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
export const URL_ = process.env.ROUNDTABLE_URL ?? 'http://localhost:8495'
export const PASS = process.env.ROUNDTABLE_PASS ?? readFileSync(homedir() + '/.roundtable-testpass', 'utf8').trim()
export const CAST = process.env.ROUNDTABLE_CAST
export const problems = []
/** One browser per person, because the fake camera is a browser-wide switch. */
export async function person(id, { w = 1440, h = 900, guest = false, dark = false, lang = 'en-GB', video, sharp = 1 } = {}) {
	const browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', ...(CAST ? [`--use-file-for-fake-video-capture=${CAST}/${id}.mjpeg`, `--use-file-for-fake-audio-capture=${CAST}/${id}.wav`] : []),
		'--autoplay-policy=no-user-gesture-required', '--auto-select-desktop-capture-source=Entire screen', '--disable-features=WebRtcHideLocalIpsWithMdns', '--window-position=0,0'] })
	const jar = `${process.env.TMPDIR ?? tmpdir()}/roundtable-e2e-${id}.json`, known = !guest && existsSync(jar) // one login per person, reused by later runs
	const ctx = await browser.newContext({ ...(known ? { storageState: jar } : {}), viewport: { width: w, height: h }, deviceScaleFactor: sharp, permissions: ['camera', 'microphone', 'screen-wake-lock', 'clipboard-read', 'clipboard-write'], colorScheme: dark ? 'dark' : 'light', locale: lang, timezoneId: 'Europe/Berlin', ...(video ? { recordVideo: { dir: video, size: { width: w, height: h } } } : {}) })
	const page = await ctx.newPage(); page.setDefaultTimeout(9000)
	page.on('pageerror', (e) => problems.push(`${id}: ${e.message}`))
	page.on('console', (m) => { if (m.type() === 'error' && !/favicon|status of 40[1349]|user_status|heartbeat/i.test(m.text())) problems.push(`${id} console: ${m.text().slice(0, 300)} ${m.location().url?.slice(0, 160) ?? ''}`) })
	page.on('response', (r) => { if (r.status() >= 500) problems.push(`${id}: ${r.status()} ${r.url()}`) })
	if (!guest) {
		await page.goto(URL_ + '/index.php/apps/roundtable/', { waitUntil: 'domcontentloaded', timeout: 40000 })
		if (page.url().includes('/login')) {
			await page.fill('#user', id); await page.fill('#password', PASS); await page.press('#password', 'Enter')
			await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 45000, waitUntil: 'domcontentloaded' })
			await ctx.storageState({ path: jar })
		}
	}
	return { id, browser, ctx, page, app: (p = '/') => page.goto(URL_ + '/index.php/apps/roundtable' + p), close: () => browser.close() }
}
export async function api(p, method, path, body) {
	return p.page.evaluate(async ([m, u, b]) => { while (!window.OC?.generateUrl) await new Promise((r) => setTimeout(r, 30)); const r = await fetch(OC.generateUrl('/apps/roundtable/api' + u), { method: m, headers: { 'Content-Type': 'application/json', requesttoken: OC.requestToken }, body: b ? JSON.stringify(b) : undefined }); return r.json() }, [method, path, body])
}
/** Bytes really received per remote person: the honest answer to "does the video arrive?" */
export const playing = (page) => page.evaluate(() => [...document.querySelectorAll('.rtv-stage .rtv-tile')].map((t) => { const v = t.querySelector('video'); return { name: t.dataset.name, w: v?.videoWidth ?? 0, t: v?.currentTime ?? 0, hidden: v?.hidden, link: t.querySelector('.link')?.textContent ?? '' } }))
/** Opens the tools of a call and picks one by its name, on whichever of the three pages it stands. */
export const tool = async (p, text) => {
	const P = p.page ?? p; if (!await P.locator('.rtv-more').count()) await P.locator('.rtv-stage > footer').getByRole('button', { name: 'More', exact: true }).click()
	const b = P.locator('.rtv-more .tiles3 button', { hasText: text })
	for (const t of ['Together', 'Just for you', 'This meeting']) { await P.locator('.rtv-more').getByRole('tab', { name: t }).click(); if (await b.count()) return b.first().click() }
	throw new Error('no tool ' + text)
}
/** Another way to look at the call: a layout, a surrounding, or full screen and small. */
export const view = async (p, name) => { const P = p.page ?? p; if (!await P.locator('.rtv-views').count()) await P.locator('.rtv-viewb, .rtv-view[data-opens]').click(); const v = P.locator('.rtv-views'), r = v.getByRole('radio', { name, exact: true }); await (await r.count() ? r : v.getByRole('button', { name })).click(); if (await v.count()) await P.keyboard.press('Escape') }
