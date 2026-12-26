// Draws the signs that are pressed into the wax. node tests/store/seals.mjs <dir>
import { chromium } from 'playwright-core'
const L = 'fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"', at = (a, r) => [50 + r * Math.sin(a * Math.PI / 180), 50 - r * Math.cos(a * Math.PI / 180)].map((x) => x.toFixed(1)).join(' ')
const star = Array.from({ length: 10 }, (_, i) => at(i * 36, i % 2 ? 13.5 : 31)).join(' L')
const S = {
	agreed: `<g ${L} stroke-width="9"><circle cx="38" cy="50" r="19"/><circle cx="62" cy="50" r="19"/></g><path d="M43.500 31.800 A19 19 0 0 1 50 35.300 M43.700 54.500 A19 19 0 0 0 50 64.700" stroke="#000" stroke-width="0"/>`,
	done: `<path d="M27 52 L43 68 74 33" ${L} stroke-width="11"/>`,
	thanks: `<path fill="#fff" d="M50 77 C24 58 22 44 25 36 C29 25 44 24 50 36 C56 24 71 25 75 36 C78 44 76 58 50 77Z"/>`,
	great: `<path fill="#fff" d="M24 66 L20 35 36 48 50 25 64 48 80 35 76 66Z"/><rect fill="#fff" x="24" y="70" width="52" height="7" rx="3"/><g fill="#fff"><circle cx="20" cy="32" r="4"/><circle cx="50" cy="21" r="4.500"/><circle cx="80" cy="32" r="4"/></g>`,
	star: `<path fill="#fff" d="M${star}Z"/>`,
	cheers: `<path fill="#fff" d="M29 24 H71 C71 46 63 55 54 57 V68 C61 69 65 72 66 77 H34 C35 72 39 69 46 68 V57 C37 55 29 46 29 24Z"/><path d="M29 30 C17 29 18 45 33 47 M71 30 C83 29 82 45 67 47" ${L} stroke-width="4.500"/>`,
	moment: `<g fill="#fff"><rect x="29" y="21" width="42" height="6.500" rx="3"/><rect x="29" y="72.500" width="42" height="6.500" rx="3"/><path d="M43 41 H57 L51.500 48 V58 C58 61 62 65 63 70 H37 C38 65 42 61 48.500 58 V48Z"/></g><path d="M34 28 C34 42 45 46 45 50 C45 54 34 58 34 72 M66 28 C66 42 55 46 55 50 C55 54 66 58 66 72" ${L} stroke-width="4.500"/>`,
	coming: `<path d="M36 76 C20 54 24 22 50 22 C76 22 80 54 64 76" ${L} stroke-width="17" stroke-linecap="butt"/><g fill="#000">${[[28,58],[27,45],[33,33],[67,33],[73,45],[72,58]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.300"/>`).join('')}</g>`,
	question: `<path d="M35 38 C35 20 66 20 66 38 C66 49 50 49 50 61" ${L} stroke-width="10"/><circle cx="50" cy="75.500" r="6" fill="#fff"/>`,
	against: `<path fill="#fff" d="M50 19 C59 26 68 28 77 28 C77 53 70 70 50 81 C30 70 23 53 23 28 C32 28 41 26 50 19Z"/><path d="M27 36 L66 72" stroke="#000" stroke-width="9" fill="none"/>`,
	morning: `<circle cx="50" cy="50" r="14" fill="#fff"/><g ${L} stroke-width="6">${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<path d="M${at(a, 22)} L${at(a, a % 90 ? 29 : 32)}"/>`).join('')}</g>`,
	night: `<path fill="#fff" d="M60 21 A30 30 0 1 0 79 61 A25 25 0 0 1 60 21Z"/><path fill="#fff" d="M71 29 L73.500 36 80.500 38.500 73.500 41 71 48 68.500 41 61.500 38.500 68.500 36Z"/>`,
}
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: 1024, height: 1024 } })
// The sign fills the inner field of the stamp, which is about half as wide as the picture.
for (const [k, v] of Object.entries(S)) { await p.setContent(`<body style="margin:0;background:#000"><svg width="1024" height="1024" viewBox="-36 -36 172 172">${v}</svg>`); await p.screenshot({ path: `${process.argv[2]}/${k}.png` }) }
await b.close()
