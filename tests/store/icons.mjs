// The pictures of the installed app, drawn from the logo. node tests/store/icons.mjs
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
const root = new URL('../../', import.meta.url).pathname, mark = readFileSync(root + 'img/app.svg', 'utf8').replaceAll('#fff', '#ffc65c')
const b = await chromium.launch({ channel: 'chrome' })
for (const [name, size, pad, round] of [['pwa-192', 192, .17, .23], ['pwa-512', 512, .17, .23], ['pwa-mask-512', 512, .25, 0], ['pwa-touch-180', 180, .17, 0]]) {
	const p = await b.newPage({ viewport: { width: size, height: size } })
	await p.setContent(`<style>body{margin:0;background:transparent}div{width:${size}px;height:${size}px;box-sizing:border-box;padding:${size * pad}px;border-radius:${size * round}px;background:radial-gradient(90% 70% at 50% 110%,#7d3f73,transparent),radial-gradient(90% 60% at 20% 0,#4a3a7c,transparent),#14163a}svg{width:100%;height:100%;display:block}</style><div>${mark}</div>`)
	await p.screenshot({ path: `${root}img/${name}.png`, omitBackground: true })
}
await b.close()
