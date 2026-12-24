// The button that tests the media server tells the truth. node tests/e2e/admin.mjs <screenshot.png>
import { person, URL_ } from './lib.mjs'
const A = await person('admin', { w: 1300, h: 900 }), p = A.page
await p.goto(URL_ + '/index.php/settings/admin/roundtable'); const b = p.getByRole('button', { name: 'Test the media server' }); await b.waitFor()
const said = async (label) => { await b.click(); await p.waitForTimeout(2500); console.log(label, '=>', (await b.locator('xpath=..').innerText()).replace(/\s+/g, ' ').slice(0, 300)) }
await said('good server'); await p.screenshot({ path: process.argv[2] })
await p.evaluate(() => { const W = WebSocket; window.WebSocket = class extends W { constructor() { super('ws://localhost:1/spreed') } } }); await said('dead server'); await A.close()
