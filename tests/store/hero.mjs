// The hero picture in the format of the sister apps, 1600 x 900. node tests/store/hero.mjs <picture of a call at the table> <out.png>
// Every mark in the comparison comes from docs/COMPARISON.md: what is not listed there is not claimed here.
import { chromium } from 'playwright-core'
import { readFileSync } from 'node:fs'
const [, , scene, out] = process.argv, root = new URL('../../', import.meta.url).pathname, data = (p, t) => `data:${t};base64,${readFileSync(p).toString('base64')}`
const mark = readFileSync(root + 'img/app.svg', 'utf8').replace('fill="#fff"', 'fill="currentColor"')
const rows = [
	['Agree first, meet shorter', 'The calendar entry shrinks with it', [2, 0, 0, 0]],
	['Minutes for every topic', 'You see when you will be done', [2, 0, 1, 0], 'timer only'],
	['Your empty chair speaks', 'Your video plays at your topic', [2, 0, 0, 0]],
	['Decisions under seal', 'Everybody signs by hand', [2, 0, 0, 0]],
	['“What was that?”', 'Hear the last seconds again', [2, 0, 0, 0]],
	['Your server, your data', 'Runs inside your own Nextcloud', [2, 2, 0, 0]],
]
const cell = (v, us, note) => `<td class="${us ? 'us' : ''}"><i class="v${v}">${v === 2 ? '<svg viewBox="0 0 24 24"><path d="M5 12.500 10 17.500 19.500 7"/></svg>' : ''}</i>${v === 1 ? `<small>${note}</small>` : ''}</td>`
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><style>
@font-face{font-family:B;src:url(${data(root + 'css/fonts/bricolage-grotesque-latin-wght-normal.woff2', 'font/woff2')});font-weight:200 800}
*{box-sizing:border-box;margin:0}body{position:relative;width:1600px;height:900px;overflow:hidden;font-family:B;color:#fff;-webkit-font-smoothing:antialiased;background:radial-gradient(900px 620px at 100% 0,#3a2a78 0,transparent 62%),radial-gradient(900px 620px at 0 100%,#6b2f10 0,transparent 60%),radial-gradient(700px 500px at 0 0,#232a6e 0,transparent 65%),#0b0c1f}
.scene{position:absolute;left:0;top:282px;width:1010px;height:568px;-webkit-mask:linear-gradient(#0000 7%,#000 17%,#000 74%,#0000 88%),linear-gradient(90deg,#000 84%,#0000);-webkit-mask-composite:source-in}.scene img{width:100%;display:block}
.warm{position:absolute;left:180px;top:440px;width:640px;height:360px;border-radius:50%;background:#ff9d3c;opacity:.16;filter:blur(90px)}
.logo{position:absolute;left:84px;top:44px;display:flex;gap:13px;align-items:center;font-size:29px;font-weight:680;letter-spacing:-.02em}.logo svg{width:38px;height:38px;color:#ffc65c}
h1{position:absolute;left:82px;top:98px;font-size:80px;line-height:1;letter-spacing:-.042em;font-weight:760}h1 em{font-style:normal;background:linear-gradient(95deg,#ffe2a6,#ffc65c 45%,#ff9d5c);-webkit-background-clip:text;color:transparent;padding-right:.05em}
.sub{position:absolute;left:86px;top:284px;width:850px;font-size:26px;line-height:1.35;font-weight:460;color:#cfd2f3;text-shadow:0 2px 18px #0b0c1f}.sub b{color:#fff;font-weight:680}
.badge{position:absolute;right:64px;top:44px;display:flex;gap:11px;align-items:center;padding:11px 20px;border-radius:99px;font-size:20px;font-weight:630;color:#ffe2a6;background:#ffc65c1f;border:1px solid #ffc65c80}.badge svg{width:22px;height:22px}
.vs{position:absolute;left:962px;top:122px;width:574px;border-radius:28px;padding:8px 22px 6px 26px;background:linear-gradient(135deg,#262a5cf2,#14163af2);border:1px solid #ffffff2e;box-shadow:0 30px 80px #04051499}
table{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed}col.a{width:248px}col.u{width:84px}thead td{height:66px;text-align:center;vertical-align:middle;font-size:18px;line-height:1.05;font-weight:640;color:#c6c8ea}
thead .us{color:#2a1c00;font-weight:740;background:linear-gradient(#ffe2a6,#ffc65c);border-radius:16px 16px 0 0}th{height:82px;text-align:left;vertical-align:middle;padding-right:10px;font-size:21px;line-height:1.12;font-weight:680;letter-spacing:-.015em;border-top:1px solid #ffffff1f}th small{display:block;margin-top:4px;font-size:15px;font-weight:440;letter-spacing:0;color:#b4b7e0}
tbody td{text-align:center;vertical-align:middle;border-top:1px solid #ffffff1f}tbody .us{background:#ffc65c21;border-top-color:#ffc65c47;border-inline:2px solid #ffc65c}tbody tr:last-child .us{border-bottom:2px solid #ffc65c;border-radius:0 0 16px 16px}
i{display:inline-grid;place-items:center;width:34px;height:34px;border-radius:50%}.v2{background:#9297dd}.us .v2{background:#ffc65c;box-shadow:0 0 24px #ffc65c8c}.v2 svg{width:23px;fill:none;stroke:#14163a;stroke-width:3.800;stroke-linecap:round;stroke-linejoin:round}.v0{width:18px;height:4px;border-radius:2px;background:#6d72ad}.v1{border:3px solid #9297dd;background:linear-gradient(90deg,#9297dd 50%,#0000 50%);width:26px;height:26px}td small{display:block;font-size:13px;color:#b4b7e0;margin-top:2px}
.src{position:absolute;left:988px;top:704px;width:530px;font-size:14px;line-height:1.35;color:#a5a9d8}
.chips{position:absolute;left:64px;right:64px;bottom:40px;display:flex;justify-content:space-between}.chips span{display:flex;white-space:nowrap;gap:9px;align-items:center;padding:11px 17px;border-radius:99px;font-size:19px;font-weight:620;background:#1d2050e6;border:1px solid #ffffff33}.chips i{width:10px;height:10px}
</style><div class="warm"></div><div class="scene"><img src="${data(scene, 'image/png')}"></div>
<div class="logo">${mark}Round Table</div><h1>They hold meetings.<br><em>We make them shorter.</em></h1>
<p class="sub"><b>Video calls and chat for Nextcloud</b>, at one round table.</p>
<div class="badge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.500 8-8 9-4.500-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-5"/></svg>Private · runs on your own Nextcloud</div>
<div class="vs"><table><colgroup><col class="a"><col class="u"><col><col><col></colgroup><thead><tr><td></td><td class="us">Round Table</td><td>Talk</td><td>Meet</td><td>Teams</td></tr></thead><tbody>${rows.map(([a, b, v, n]) => `<tr><th>${a}<small>${b}</small></th>${v.map((x, i) => cell(x, !i, n)).join('')}</tr>`).join('')}</tbody></table></div>
<p class="src">Dash: not found in the public help pages of Nextcloud Talk, Google Meet and Microsoft Teams, December 2026. Captions, translation and AI notes need a speech or AI service. Sources: docs/COMPARISON.md</p>
<div class="chips">${[['Live captions', '#7dd3fc'], ['Spoken translation', '#c4b5fd'], ['AI notes', '#ffc65c'], ['Recording', '#ff7d6b'], ['Breakouts', '#6ee7b7'], ['Livestream', '#f9a8d4'], ['Group chat', '#93c5fd'], ['Guests by mail', '#fde68a']].map(([x, c]) => `<span><i style="background:${c}"></i>${x}</span>`).join('')}</div>`
const b = await chromium.launch({ channel: 'chrome' }), p = await b.newPage({ viewport: { width: 1600, height: 900 } }); await p.setContent(html); await p.evaluate(() => document.fonts.ready)
console.log(await p.evaluate(() => [...document.querySelectorAll('.vs,.src,.chips,.sub,h1')].map((e) => { const r = e.getBoundingClientRect(); return e.className + e.tagName + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round) }).join(' | ')))
await p.screenshot({ path: out }); await b.close()
