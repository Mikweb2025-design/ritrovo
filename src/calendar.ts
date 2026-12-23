import { t, url } from './nc'

declare const OC: { requestToken: string }

/**
 * Runs inside the Calendar app: a Ritrovo call can be added to any event, next to the button for Talk.
 * The event itself invites everybody by mail, so the link goes into its place and its description.
 */
const LINK = /https?:\/\/[^\s<>"]*\/apps\/ritrovo\/r\/([A-Za-z0-9]{8,24})/
const ICON = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="4.200"/><circle cx="12" cy="4" r="2"/><circle cx="12" cy="20" r="2"/><circle cx="4" cy="12" r="2"/><circle cx="20" cy="12" r="2"/></svg>'
const made = new Set<string>()

const field = (box: Element, kind: string) => box.querySelector<HTMLTextAreaElement>(`.property-${kind} textarea`)
/** Texts with a link are shown as text until somebody clicks on them. */
async function open(box: Element, kind: string) {
	if (!field(box, kind)) { box.querySelector<HTMLElement>(`.property-${kind} .property-text__input > *`)?.click(); await new Promise((r) => setTimeout(r, 60)) }
	return field(box, kind)
}
/** Types like a person would, so the editor notices. */
function type(el: HTMLTextAreaElement, text: string) {
	Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, text)
	el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }))
}
const words = (box: Element) => ['location', 'description'].map((k) => field(box, k)?.value ?? box.querySelector(`.property-${k}`)?.textContent ?? '').join('\n')
const ask = (method: string, path: string, body?: object) => fetch(url('/api' + path), { method, headers: { 'Content-Type': 'application/json', requesttoken: OC.requestToken, Accept: 'application/json' }, body: body && JSON.stringify(body) }).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() })

async function add(box: Element, b: HTMLButtonElement) {
	b.disabled = true
	try {
		const name = box.querySelector<HTMLInputElement>('.property-title input')?.value.trim() || t('Meeting')
		const { token } = await ask('POST', '/rooms', { name, kind: 'meeting', guests: true, lobby: true, autoShrink: true, fromCalendar: true })
		made.add(token)
		const link = new URL(url('/r/' + token), location.origin).toString(), place = field(box, 'location'), about = field(box, 'description')
		if (place && !place.value.trim()) type(place, link)
		if (about) type(about, [about.value.trim(), t('Join the video call') + ':\n' + link].filter(Boolean).join('\n\n'))
		else if (place && !LINK.test(place.value)) type(place, `${place.value} ${link}`)
	} catch { b.querySelector('span')!.textContent = t('That did not work. Try again.') }
	b.disabled = false
	look()
}

async function drop(box: Element, token: string, link: string) {
	const place = await open(box, 'location')
	if (place) type(place, place.value.replace(link, '').trim())
	const about = await open(box, 'description')
	if (about) type(about, about.value.replace(`${t('Join the video call')}:\n${link}`, '').replace(link, '').trim())
	// Only a room of this very moment goes with it; one that people may already use stays.
	if (made.delete(token)) ask('DELETE', '/r/' + token).catch(() => {})
	look()
}

function look() {
	document.querySelectorAll('.property-location').forEach((at) => {
		const box = at.closest('.app-full, .event-popover, .event-popover__inner, .modal-container, .v-popper__inner') ?? at.parentElement!
		const found = words(box).match(LINK), hit = found && new URL(found[0]).origin === location.origin ? found : null, edit = !!box.querySelector('.property-title input')
		let row = at.nextElementSibling?.classList.contains('ritrovo-cal') ? at.nextElementSibling as HTMLElement : null
		const want = hit ? 'join:' + hit[1] + edit : edit ? 'add' : ''
		if (row?.dataset.is === want) return
		row?.remove()
		if (!want) return
		row = document.createElement('div'); row.className = 'ritrovo-cal'; row.dataset.is = want; row.innerHTML = ICON
		if (hit) {
			const a = document.createElement('a'); a.href = hit[0]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = t('Join the video call'); row.append(a)
			if (edit) { const x = document.createElement('button'); x.type = 'button'; x.className = 'off'; x.textContent = t('Remove'); x.onclick = () => drop(box, hit[1], hit[0]); row.append(x) }
			const s = document.createElement('small'); s.textContent = t('Everybody you invite gets the link by mail.'); if (edit) row.append(s)
		} else {
			const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<span></span>'; b.firstElementChild!.textContent = t('Add a Ritrovo video call'); b.onclick = () => add(box, b); row.append(b)
		}
		at.after(row)
	})
}
let due = 0
const soon = () => { if (!due) due = window.setTimeout(() => { due = 0; look() }, 80) }
new MutationObserver(soon).observe(document.body, { childList: true, subtree: true })
document.addEventListener('input', soon, true)
soon()
