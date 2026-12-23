import { api, person, playing, problems } from './lib.mjs'
const out = process.argv[2]
const start = (Math.floor(Date.now() / 3600e3) + 2) * 3600
const [anna, marco] = await Promise.all([person('anna'), person('marco', { dark: true })])
await anna.app()
await anna.page.waitForSelector('.rtv-home header h1')
await anna.page.waitForTimeout(800); await anna.page.screenshot({ path: out + '/01-home-empty.png' })
await anna.page.getByRole('button', { name: 'Plan a meeting' }).first().click()
await anna.page.getByLabel('What is it about?').fill('Spring launch')
await anna.page.getByLabel('Add people').fill('mar'); await anna.page.locator('#rtv-hits li').first().click()
await anna.page.getByLabel('Add people').fill('sof'); await anna.page.locator('#rtv-hits li').first().click()
for (const l of ['Budget 20', 'Launch date 15', 'Name of the product 10', 'Photos 5']) { await anna.page.locator('.rtv-compose input[placeholder^="For example"]').fill(l); await anna.page.keyboard.press('Enter') }
await anna.page.waitForTimeout(1800); await anna.page.screenshot({ path: out + '/02-composer.png' })
await anna.page.getByRole('button', { name: 'Plan it' }).click()
await anna.page.waitForSelector('.rtv-room h1'); await anna.page.waitForTimeout(1200)
await anna.page.screenshot({ path: out + '/03-room.png' })
const token = anna.page.url().split('/r/')[1].split('#')[0]
await marco.app('/r/' + token); await marco.page.waitForSelector('.rtv-room h1'); await marco.page.waitForTimeout(1000); await marco.page.screenshot({ path: out + '/04-room-dark.png' })
await anna.page.getByRole('button', { name: 'Start call' }).click(); await anna.page.waitForTimeout(1500); await anna.page.screenshot({ path: out + '/05-prejoin.png' })
await anna.page.locator('.rtv-pre .go').click(); await anna.page.waitForSelector('.rtv-stage')
await marco.page.locator('.rtv-room .acts .go').click(); await marco.page.waitForTimeout(900); await marco.page.locator('.rtv-pre .go').click()
const t0 = Date.now()
await anna.page.waitForFunction(() => [...document.querySelectorAll('.rtv-stage .rtv-tile')].length === 2 && !document.querySelector('.rtv-stage .link'), null, { timeout: 25000 }).then(() => console.log('connected after', Date.now() - t0, 'ms')).catch(() => console.log('NOT CONNECTED'))
await anna.page.waitForTimeout(2500)
console.log(JSON.stringify(await playing(anna.page)), JSON.stringify(await playing(marco.page)))
await anna.page.screenshot({ path: out + '/06-call.png' })
await anna.page.getByRole('radio', { name: 'Round table' }).click(); await anna.page.waitForTimeout(1200); await anna.page.screenshot({ path: out + '/07-table.png' })
console.log(token); console.log('problems', problems)
await Promise.all([anna.close(), marco.close()])
