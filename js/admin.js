/* SPDX-License-Identifier: AGPL-3.0-or-later */
document.addEventListener('DOMContentLoaded', () => {
	const $ = (id) => document.getElementById(id)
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
