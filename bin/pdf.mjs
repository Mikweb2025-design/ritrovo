// The parts of the PDF reader a browser fetches by itself. Fonts and character maps get an ending Nextcloud hands out.
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
const from = 'node_modules/pdfjs-dist/', to = 'js/pdf/'
rmSync(to, { recursive: true, force: true }); for (const d of ['', 'fonts', 'cmaps', 'wasm']) mkdirSync(to + d, { recursive: true })
cpSync(from + 'legacy/build/pdf.worker.min.mjs', to + 'worker.mjs')
for (const f of readdirSync(from + 'standard_fonts')) cpSync(from + 'standard_fonts/' + f, to + 'fonts/' + (/\.pfb$/.test(f) ? f + '.ttf' : /^LICENSE/.test(f) ? f + '.txt' : f))
for (const f of readdirSync(from + 'cmaps')) cpSync(from + 'cmaps/' + f, to + 'cmaps/' + (/\.bcmap$/.test(f) ? f + '.ttf' : f + '.txt'))
for (const f of readdirSync(from + 'wasm')) if (!/quickjs/i.test(f)) cpSync(from + 'wasm/' + f, to + 'wasm/' + (/^LICENSE/.test(f) ? f + '.txt' : f))
