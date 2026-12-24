// Asks for the room while the app itself is still on its way, so both arrive together.
const w = window as any
try {
	const b = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob((document.getElementById('initial-state-roundtable-boot') as HTMLInputElement).value), (c) => c.charCodeAt(0))))
	if (b.uid && b.token) {
		const answer = fetch(w.OC.generateUrl(`/apps/roundtable/api/r/${b.token}/join`), { method: 'POST', headers: { requesttoken: document.head.dataset.requesttoken!, Accept: 'application/json', 'Content-Type': 'application/json' }, body: '{"member":true}' })
		answer.catch(() => {})
		w.__rtvEarly = { token: b.token, answer }
	}
	if (b.uid && !b.token && !b.chat) {
		const d = new Date().setHours(0, 0, 0, 0) / 1000
		const answer = fetch(w.OC.generateUrl(`/apps/roundtable/api/home?from=${d}&to=${d + 86400}`), { headers: { requesttoken: document.head.dataset.requesttoken!, Accept: 'application/json' } })
		answer.catch(() => {})
		w.__rtvHome = answer
	}
	if (b.uid && b.chat) import('./chat').catch(() => {})
} catch { /* the app asks by itself */ }
import('./app')
