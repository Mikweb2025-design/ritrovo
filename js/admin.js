/* SPDX-License-Identifier: AGPL-3.0-or-later */
document.addEventListener('DOMContentLoaded', () => {
	const $ = (id) => document.getElementById(id)
	const test = $('rtv-test')
	if (test) test.addEventListener('click', () => {
		const say = (x) => { clearTimeout(late); $('rtv-tested').textContent = x; test.disabled = false; ws.close() }
		test.disabled = true
		$('rtv-tested').textContent = '…'
		const ws = new WebSocket(test.dataset.url.replace(/^http/, 'ws') + '/spreed')
		const late = setTimeout(() => say(t('ritrovo', 'The media server does not answer.')), 9000)
		ws.onerror = () => say(t('ritrovo', 'The media server can not be reached from this browser.'))
		// A ticket that can not be valid: when this Nextcloud itself turns it down, the whole way there and back works.
		ws.onopen = () => ws.send(JSON.stringify({ id: '1', type: 'hello', hello: { version: '1.0', auth: { url: test.dataset.backend, params: { ticket: 'test' } } } }))
		ws.onmessage = (e) => {
			const m = JSON.parse(e.data)
			if (m.type !== 'error') return
			const c = m.error.code
			say(c === 'invalid_ticket' ? t('ritrovo', 'Works. Calls run through the media server.')
				: c === 'invalid_request' ? t('ritrovo', 'The secret does not match the one of the media server.')
					: c === 'invalid_backend' ? t('ritrovo', 'The media server does not know this Nextcloud address.')
						: t('ritrovo', 'The media server can not reach this Nextcloud ({code}).', { code: c }))
		}
	})
	const button = $('rtv-save')
	if (!button) return
	button.addEventListener('click', () => {
		const save = async () => {
			const body = {
				useTalk: $('rtv-usetalk') ? $('rtv-usetalk').checked : true, stun: $('rtv-stun').value, turnHost: $('rtv-turn').value,
				turnSecret: $('rtv-turnsecret').value, hpbUrl: $('rtv-hpb').value, hpbSecret: $('rtv-hpbsecret').value,
			}
			const r = await fetch(OC.generateUrl('/apps/ritrovo/api/admin'), {
				method: 'POST', headers: { 'Content-Type': 'application/json', requesttoken: OC.requestToken }, body: JSON.stringify(body),
			})
			$('rtv-saved').textContent = r.ok ? t('ritrovo', 'Saved') : t('ritrovo', 'Could not be saved')
		}
		if (OC.PasswordConfirmation && OC.PasswordConfirmation.requiresPasswordConfirmation()) OC.PasswordConfirmation.requirePasswordConfirmation(save)
		else save()
	})
})
