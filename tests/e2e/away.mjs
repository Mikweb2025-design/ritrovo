// Whoever leaves the chair is shown as away by themselves. The camera of anna shows an empty room.
import { api, person, problems } from './lib.mjs'
const [A, M] = await Promise.all([person('anna'), person('marco')])
let bad = 0
try {
	const r = await api(A, 'POST', '/rooms', { name: 'Away', kind: 'space', members: ['marco'], points: [], start: 0, minutes: 30, guests: false, lobby: false, password: '', emails: [], autoShrink: false, calendar: false, mail: false })
	await A.page.evaluate(() => localStorage.setItem('roundtable.look', JSON.stringify({ back: 'studio' })))
	await Promise.all([A, M].map((p) => p.app('/r/' + r.token)))
	await Promise.all([A, M].map((p) => p.page.getByRole('button', { name: /^(Start call|Join|Start|Call|Join the call)$/ }).first().click()))
	await Promise.all([A, M].map((p) => p.page.locator('.rtv-pre .xl').click()))
	await M.page.getByText('Back in a moment').waitFor({ timeout: 25000 }); await A.page.getByText('The others see that you are away').waitFor()
	await M.page.screenshot({ path: process.argv[2] + '/97-away.png' }); console.log('ok away is noticed')
	await A.page.keyboard.press('v'); await M.page.getByText('Back in a moment').waitFor({ state: 'detached' }); console.log('ok gone again without camera')
	await A.page.evaluate(() => localStorage.removeItem('roundtable.look')); await api(A, 'DELETE', `/r/${r.token}`).catch(() => {})
} catch (e) { bad++; console.log('FAIL away', String(e.message).split('\n')[0]) }
console.log('problems', [...new Set(problems)], 'FAILED', bad)
await Promise.all([A.close(), M.close()])
