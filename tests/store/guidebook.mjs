// Makes the guide out of docs/guide/content.json and the pictures: a page for GitHub and a printable file. node tests/store/guidebook.mjs <dir with de/ and en/> <dir for the PDFs>
import { existsSync, mkdirSync, readdirSync, readFileSync, copyFileSync, writeFileSync, rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'
const [src, pdf] = process.argv.slice(2), root = fileURLToPath(new URL('../../', import.meta.url)), out = root + 'docs/guide/', book = JSON.parse(readFileSync(out + 'content.json', 'utf8')), b64 = (f) => `data:image/${f.endsWith('png') ? 'png' : 'jpeg'};base64,` + readFileSync(f).toString('base64')
const version = readFileSync(root + 'appinfo/info.xml', 'utf8').match(/<version>(.*?)</)[1]
const TALL = new Set(['phones', 'chatphone', 'chatlist'])
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), bold = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
const missing = []
for (const lang of ['de', 'en']) {
	const W = book[lang], dir = `${out}${lang}/`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true })
	const fix = (s) => s.replace(/\b0\.\d+\.\d+/, version), pics = (i) => i.pics.filter((n) => { const f = `${src}/${lang}/${n}.jpg`; if (!existsSync(f)) { missing.push(lang + '/' + n); return false } copyFileSync(f, `${dir}${n}.jpg`); return true })
	let md = `# ${W.title}\n\n${fix(W.intro)}\n\n## ${W.toc}\n\n`, html = '', toc = ''
	for (const c of book.chapters) { md += `- **${c[lang]}**: ` + c.items.map((i) => `[${i[lang].title}](#${i.id})`).join(' · ') + '\n' }
	for (const [n, c] of book.chapters.entries()) {
		md += `\n## ${c[lang]}\n`; toc += `<li><a href="#c-${c.id}"><i>${n + 1}</i>${esc(c[lang])}</a><p>${c.items.map((i) => `<a href="#${i.id}">${esc(i[lang].title)}</a>`).join(' · ')}</p></li>`
		html += `<section class="ch"><h2 id="c-${c.id}"><i>${n + 1}</i>${esc(c[lang])}</h2>`
		for (const i of c.items) {
			const x = i[lang], p = pics(i), keys = i.id === 'keys'
			md += `\n<a id="${i.id}"></a>\n\n### ${x.title}\n\n${x.what}\n\n` + p.map((n) => (TALL.has(n) ? `<img src="${lang}/${n}.jpg" width="260" alt="${x.title}"> ` : `![${x.title}](${lang}/${n}.jpg)\n`)).join('') + `\n**${W.howLabel}**\n\n` + x.how.map((h, k) => (keys ? '- ' + h.replace(/^([^:]{1,40}):/, '**$1**:') : `${k + 1}. ` + h)).join('\n') + '\n' + (x.good.length ? `\n**${W.goodLabel}**\n\n` + x.good.map((g) => '- ' + g).join('\n') + '\n' : '')
			html += `<article id="${i.id}"><h3>${esc(x.title)}</h3><p class="what">${bold(x.what)}</p>${p.length ? `<div class="pics n${p.length}${TALL.has(p[0]) ? ' tall' : ''}">${p.map((n) => `<img src="${b64(`${dir}${n}.jpg`)}">`).join('')}</div>` : ''}<div class="two${x.good.length ? '' : ' one'}"><div><h4>${esc(W.howLabel)}</h4>${keys ? `<ul class="keys">${x.how.map((h) => `<li>${bold(h.replace(/^([^:]{1,40}):/, '**$1**:'))}</li>`).join('')}</ul>` : `<ol>${x.how.map((h) => `<li>${bold(h)}</li>`).join('')}</ol>`}</div>${x.good.length ? `<div class="good"><h4>${esc(W.goodLabel)}</h4><ul>${x.good.map((g) => `<li>${bold(g)}</li>`).join('')}</ul></div>` : ''}</div></article>`
		}
		html += '</section>'
	}
	writeFileSync(`${out}${lang}.md`, md)
	const page = `<!doctype html><html lang="${lang}"><meta charset="utf-8"><title>${esc(W.title)}</title><style>
@page { size: A4; margin: 15mm 15mm 16mm } @page :first { margin: 0 }
* { box-sizing: border-box } body { margin: 0; font: 11.4pt/1.5 -apple-system, "Helvetica Neue", Arial, sans-serif; color: #1d1a33; -webkit-print-color-adjust: exact }
.cover { height: 296mm; background: linear-gradient(#0b0a1c22 30%, #0b0a1cee 72%), url(${b64(root + "img/places/hall.jpg")}) center/cover; color: #fff; display: flex; flex-direction: column; justify-content: flex-end; padding: 24mm 20mm; break-after: page }
.cover svg { width: 24mm; height: 24mm; margin-bottom: 8mm; color: #ffc65c } .cover h1 { font-size: 40pt; line-height: 1.05; margin: 0 0 6mm; letter-spacing: -.02em } .cover p { font-size: 13pt; max-width: 145mm; margin: 0; color: #e9e6ff }
.toc { break-after: page } .toc h2, .ch > h2 { font-size: 24pt; letter-spacing: -.02em; margin: 0 0 6mm; display: flex; align-items: center; gap: 4mm } .toc ol { list-style: none; margin: 0; padding: 0 } .toc li { padding: 2.1mm 0; border-top: .3mm solid #e4e0f2 } .toc li > a { font-weight: 700; font-size: 12.5pt } .toc p { font-size: 9.6pt; line-height: 1.42; margin: .6mm 0 0 9mm; color: #5d5878 } a { color: inherit; text-decoration: none }
i { font-style: normal; display: inline-grid; place-items: center; width: 6.6mm; height: 6.6mm; border-radius: 50%; background: #ffc65c; color: #1d1a33; font-size: 9pt; font-weight: 700; margin-right: 2.4mm } .ch > h2 i { width: 11mm; height: 11mm; font-size: 15pt; margin: 0 }
.ch { break-before: page } .toc + .ch { break-before: auto } article { break-inside: avoid; padding: 0 0 9mm } h3 { font-size: 19pt; margin: 0 0 1.2mm; letter-spacing: -.01em } .what { margin: 0 0 3.4mm; color: #4a4566; font-size: 12.4pt }
.pics { display: flex; gap: 3mm; margin-bottom: 3.6mm } .pics img { display: block; width: 100%; min-width: 0; flex: 1; border-radius: 2.6mm; border: .25mm solid #d9d4ea } .pics.n1 img { max-height: 125mm; width: auto; max-width: 100%; flex: none; margin: 0 auto } .pics.tall { justify-content: center } .pics.tall img { flex: none; width: auto; height: 135mm }
.two { display: grid; grid-template-columns: 1.5fr 1fr; gap: 6mm } .two.one { grid-template-columns: 1fr } h4 { margin: 0 0 1mm; font-size: 9pt; color: #8a5a00; letter-spacing: .02em } ol, ul { margin: 0; padding-left: 5mm } li { margin: .5mm 0 } .good { background: #fff6e2; border-radius: 2.6mm; padding: 3mm 4mm; align-self: start; font-size: 10.6pt } .keys { columns: 2; list-style: none; padding: 0 }
</style><body><div class="cover">${readFileSync(root + 'img/table.svg', 'utf8').replace(/fill="#fff(fff)?"/g, 'fill="currentColor"')}<h1>${esc(W.title)}</h1><p>${esc(fix(W.intro))}</p></div><nav class="toc"><h2>${esc(W.toc)}</h2><ol>${toc}</ol></nav>${html}</body></html>`
	const b = await chromium.launch({ channel: 'chrome' }), P = await b.newPage()
	// For the guide inside the app: smaller pictures.
	const small = `${root}img/guide/${lang}/`; rmSync(small, { recursive: true, force: true }); mkdirSync(small, { recursive: true })
	for (const f of readdirSync(dir)) { const x = await P.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); const k = Math.min(1, 1100 / i.width), c = Object.assign(document.createElement('canvas'), { width: i.width * k, height: i.height * k }), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL('image/webp', .72) }, b64(dir + f)); writeFileSync(small + f.replace('.jpg', '.webp'), Buffer.from(x.split(',')[1], 'base64')) }
	if (pdf) { await P.setContent(page, { waitUntil: 'load' }); await P.pdf({ path: `${pdf}/Round-Table-${lang === 'de' ? 'Anleitung' : 'Guide'}-${lang}.pdf`, preferCSSPageSize: true, printBackground: true, displayHeaderFooter: true, headerTemplate: '<i></i>', footerTemplate: '<div style="font:8px Arial;width:100%;text-align:center;color:#8a86a0"><span class="pageNumber"></span></div>', outline: true, tagged: true }) }
	await b.close()
}
console.log('missing pictures', missing)
