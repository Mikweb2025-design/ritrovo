import { t, token, url } from './nc'

/**
 * Runs inside the Calendar app: a Round Table call can be added to any event, next to the button for Talk.
 * The event itself invites everybody by mail, so the link goes into its place and its description.
 */
const LINK = /https?:\/\/[^\s<>"]*\/apps\/roundtable\/r\/([A-Za-z0-9]{8,24})/
const ICON = '<svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"><path d="M13.3 3.7a8 8 0 1 1-6.600 0" fill="none" stroke="#000" stroke-width="1.900" stroke-linecap="round"/><circle cx="10" cy="1.600" r="1.300"/><path d="M9.300 2.500h1.400v2.700H9.300ZM6.700 5.100h6.600a.8.8 0 0 1 0 1.600H6.700a.8.8 0 0 1 0-1.600ZM8.800 6.900h2.400v7.600L10 16.700l-1.200-2.200Z"/></svg>'
const made = new Set<string>()

/** The large editor names its rows; the small window next to the event only has the row with the place and, after it, the description. */
const part = (box: Element, kind: string) => box.querySelector(`.property-${kind}`) ?? box.querySelector(kind === 'location' ? '.event-popover__location-row .property-text' : '.event-popover__location-row ~ .property-text')
const field = (box: Element, kind: string) => part(box, kind)?.querySelector<HTMLTextAreaElement>('textarea') ?? null
/** A call of Talk that already stands in the place. */
const TALK = /https?:\/\/[^\s<>"]*\/call\/[A-Za-z0-9]{4,32}/
/** Texts with a link are shown as text until somebody clicks on them. */
async function open(box: Element, kind: string) {
	if (!field(box, kind)) { part(box, kind)?.querySelector<HTMLElement>('.property-text__input > *')?.click(); await new Promise((r) => setTimeout(r, 60)) }
	return field(box, kind)
}
/** Types like a person would, so the editor notices. */
function type(el: HTMLTextAreaElement, text: string) {
	Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, text)
	el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }))
}
const words = (box: Element) => ['location', 'description'].map((k) => field(box, k)?.value ?? part(box, k)?.textContent ?? '').join('\n')
const ask = (method: string, path: string, body?: object) => fetch(url('/api' + path), { method, headers: { 'Content-Type': 'application/json', requesttoken: token(), Accept: 'application/json' }, body: body && JSON.stringify(body) }).then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return r.json() })

/** Lets go of a text now, so the window takes its height before the next click and not during it. */
const settle = (box: Element) => { const e = document.activeElement; if (e instanceof HTMLTextAreaElement && box.contains(e)) e.blur() }
/** While both texts are being changed the row stays as it is; half of a change is nothing to click on. */
let working = false
async function add(box: Element, b: HTMLButtonElement) {
	working = true
	b.disabled = true
	try {
		const name = box.querySelector<HTMLInputElement>('.property-title input')?.value.trim() || t('Meeting')
		const { token } = await ask('POST', '/rooms', { name, kind: 'meeting', guests: true, lobby: true, autoShrink: true, fromCalendar: true })
		made.add(token)
		const link = new URL(url('/r/' + token), location.origin).toString(), place = await open(box, 'location'), about = await open(box, 'description')
		if (place && (!place.value.trim() || TALK.test(place.value))) type(place, place.value.replace(TALK, '').trim() ? place.value.replace(TALK, link) : link)
		if (about) type(about, [about.value.replace(TALK, '').trim(), t('Join the video call') + ':\n' + link].filter(Boolean).join('\n\n'))
		else if (place && !LINK.test(place.value)) type(place, `${place.value} ${link}`)
	} catch { b.querySelector('span')!.textContent = t('That did not work. Try again.') }
	b.disabled = false; working = false; settle(box)
	look()
}

async function drop(box: Element, token: string, link: string) {
	if (working) return
	working = true
	// The editor turns a text back into a link while one is still at it, so look again whether it is really gone.
	try { for (let i = 0; i < 4 && (!i || words(box).includes(link)); i++) {
		const place = await open(box, 'location')
		if (place?.value.includes(link)) type(place, place.value.replace(link, '').trim())
		const about = await open(box, 'description')
		if (about?.value.includes(link)) type(about, about.value.replace(`${t('Join the video call')}:\n${link}`, '').replace(link, '').trim())
		await new Promise((r) => setTimeout(r, 120))
	} } catch { /* the calendar changed underneath; the row shows what is there now */ }
	// Only a room of this very moment goes with it. Once the event was saved people may already use it, and the server keeps it.
	if (made.delete(token)) ask('DELETE', '/r/' + token + '?draft=1').catch(() => {})
	working = false; settle(box)
	look()
}

function look() {
	if (working) return
	document.querySelectorAll('.property-location, .event-popover__location-row').forEach((at) => {
		const box = at.closest('.app-full, .event-popover, .event-popover__inner, .modal-container, .v-popper__inner') ?? at.parentElement!
		const found = words(box).match(LINK), hit = found && new URL(found[0]).origin === location.origin ? found : null, edit = !!box.querySelector('.property-title input')
		let row = at.nextElementSibling?.classList.contains('roundtable-cal') ? at.nextElementSibling as HTMLElement : null
		const talk = !hit && TALK.test(words(box)), want = hit ? 'join:' + hit[1] + edit : edit ? talk ? 'swap' : 'add' : ''
		if (row?.dataset.is === want) return
		row?.remove()
		if (!want) return
		row = document.createElement('div'); row.className = 'roundtable-cal'; row.dataset.is = want; row.innerHTML = ICON
		// Leaving a text makes it a link of another height; the button would slip away from under the pointer.
		row.onmousedown = (e) => { if ((e.target as Element).closest('button')) e.preventDefault() }
		if (hit) {
			const a = document.createElement('a'); a.href = hit[0]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = t('Join the video call'); row.append(a)
			if (edit) { const x = document.createElement('button'); x.type = 'button'; x.className = 'off'; x.textContent = t('Remove'); x.onclick = () => drop(box, hit[1], hit[0]); row.append(x) }
			const s = document.createElement('small'); s.textContent = t('Everybody you invite gets the link by mail.'); if (edit) row.append(s)
		} else {
			const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<span></span>'; b.firstElementChild!.textContent = talk ? t('Use Round Table instead of Talk') : t('Add a Round Table video call'); b.onclick = () => add(box, b); row.append(b)
		}
		at.after(row)
	})
}
let due = 0
const soon = () => { if (!due) due = window.setTimeout(() => { due = 0; look() }, 80) }
new MutationObserver(soon).observe(document.body, { childList: true, subtree: true })
document.addEventListener('input', soon, true)
soon()
