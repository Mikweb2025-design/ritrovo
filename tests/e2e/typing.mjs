// The cursor is where one types, and what is asked in the first second belongs to the call. node tests/e2e/typing.mjs
import { api, person, tool } from './lib.mjs'
const A = await person('anna', { w: 1600, h: 900 }); A.page.on('response', (r) => { if (r.status() >= 400) console.log(r.status(), r.request().method(), r.url()) })
await A.app(); const { token } = await api(A, 'POST', '/rooms', { name: 'Focus', kind: 'space', members: [] }); await A.app('/r/' + token); await A.page.locator('.rtv-room .acts .go').first().click(); await A.page.locator('.rtv-pre .go').click(); await A.page.waitForSelector('.rtv-stage')
await tool(A.page, 'Silent round'); await A.page.keyboard.type('Which chat day?'); console.log('question:', await A.page.locator('.rtv-round input').inputValue()); await A.page.keyboard.press('Enter');  await A.page.getByLabel('Your answer').waitFor(); await A.page.keyboard.type('hmm, March'); console.log('answer:', await A.page.getByLabel('Your answer').inputValue(), '| chat opened:', await A.page.locator('.rtv-panel').count())
await tool(A.page, 'End for'); await A.page.waitForTimeout(3000); await A.close()
