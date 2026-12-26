import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { hueOf, initials } from './logic'
import { n, root, t } from './nc'

/** As ref: puts the cursor there when the element appears. The attribute autofocus only works once per page. */
/** Where the cursor belongs when this appears; a window looks for the mark once it is open, before that nothing in it can be focused. */
export const focus = (el: HTMLElement | null) => { if (el) { el.dataset.first = ''; el.focus({ preventScroll: true }) } }

const paths: Record<string, string> = {
	mic: 'M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21',
	cam: 'M4 7h9a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM15 11l6-3.5v9L15 13',
	screen: 'M4 4h16a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 20 16H4a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 4 4ZM8.5 20h7M12 13V7.5M9.5 10 12 7.5l2.5 2.5',
	hand: 'M7 12V6.5a1.5 1.5 0 0 1 3 0V11m0-1V4.5a1.5 1.5 0 0 1 3 0V11m0-5.5a1.5 1.5 0 0 1 3 0V12m0-3.5a1.5 1.5 0 0 1 3 0V15a6.5 6.5 0 0 1-6.5 6.5c-3 0-4.500-1.300-5.800-3.500L3.900 14a1.500 1.500 0 0 1 2.500-1.600L7 13',
	leave: 'M3.500 14.500c-1-1-1.200-2.800 0-4C5.500 8.500 8.500 7.500 12 7.500s6.500 1 8.500 3c1.200 1.200 1 3 0 4l-.8.8a1 1 0 0 1-1.200.1l-2.700-1.700a1 1 0 0 1-.5-1l.2-1.700a11 11 0 0 0-7 0l.2 1.700a1 1 0 0 1-.5 1l-2.700 1.700a1 1 0 0 1-1.200-.1Z',
	plus: 'M12 5v14M5 12h14', check: 'm5 12.500 4.500 4.500L19 7.500', x: 'M6 6l12 12M18 6 6 18', chat: 'M4 5h16v11H9l-5 4Z',
	people: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM2.500 20c.5-3.500 3-5.500 6.500-5.500s6 2 6.500 5.500M16 4.500a3.500 3.500 0 0 1 0 6.200M18 14.800c2 .8 3.200 2.600 3.500 5.200',
	list: 'M9 6h11M9 12h11M9 18h11M4.500 6h.01M4.500 12h.01M4.500 18h.01', doc: 'M6 3h8l4 4v14H6ZM14 3v4h4M9 12h6M9 16h6',
	grid: 'M4 4h7v7H4ZM13 4h7v7h-7ZM4 13h7v7H4ZM13 13h7v7h-7Z', focus: 'M3 4h18v11H3ZM3 18h4.500v2.500H3ZM9.700 18h4.500v2.500H9.700ZM16.500 18H21v2.500h-4.500Z',
	table: 'M15.7 5a8.200 8.200 0 1 1-7.400 0M12 2.200v4.600M8.700 6.900h6.600M10.900 7v8.600l1.100 2 1.100-2V7',
	bell: 'M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15ZM10 20.500h4', send: 'M4 12 20 4l-5 16-3.500-6.500Z', clip: 'm8 12 6-6a3 3 0 0 1 4.200 4.200l-8 8a5 5 0 0 1-7-7l7.500-7.500',
	link: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.200 1.200M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.200-1.200', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.500 2',
	smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8.500 14c.8 1.300 2 2 3.500 2s2.700-.7 3.500-2M9 9.500h.01M15 9.500h.01', more: 'M4.2 12a0.8 0.8 0 1 0 1.6 0a0.8 0.8 0 1 0 -1.6 0M11.2 12a0.8 0.8 0 1 0 1.6 0a0.8 0.8 0 1 0 -1.6 0M18.2 12a0.8 0.8 0 1 0 1.6 0a0.8 0.8 0 1 0 -1.6 0', rec: 'M7 12a5 5 0 1 0 10 0a5 5 0 1 0 -10 0',
	mail: 'M3 6h18v12H3ZM3 7l9 6.500L21 7', cal: 'M4 5.500h16V20H4ZM4 10h16M8 3v4M16 3v4', question: 'M9 9a3 3 0 1 1 4.500 2.600c-1 .6-1.500 1.200-1.500 2.400M12 18h.01', gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM8 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5Z',
	back: 'M14.500 5.500 8 12l6.500 6.500', down: 'M12 4v11M7 11l5 5 5-5M5 20h14', folder: 'M3 6h6l2 2.500h10V19H3Z', small: 'M3 5h18v14H3ZM12 12h7v5h-7Z', reply: 'M9 7 4 12l5 5M4 12h9a7 7 0 0 1 7 7', trash: 'M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13', edit: 'M4 20l1-4L16.500 4.500l3 3L8 19Z',

	pin: 'M9 3.500h6l-1 6.500 3.500 3.500h-11L10 10ZM12 13.500V21', star: 'M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8Z', copy: 'M9 9h11v11H9ZM5 15H4V4h11v1', forward: 'M15 7l5 5-5 5M20 12h-9a7 7 0 0 0-7 7', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14ZM16 16l5 5', at: 'M12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM15.500 8.500V13a2.500 2.500 0 0 0 5 0v-1a8.500 8.500 0 1 0-3.500 6.900', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5M12 7.800h.01', mute: 'M6 16V11a6 6 0 0 1 9.500-4.900M18 11v5l1.500 2h-15ZM10 20.500h4M4 3.500 20 20.500', install: 'M7 3h10v18H7ZM12 7v6M9.500 11l2.500 2.500 2.500-2.500M11 18h2',
	again: 'M4 5v5h5M4.600 10a8 8 0 1 1-.6 4M12 8.500V13l3 2', whisper: 'M3.500 12c2.500-4 5.500-4.500 7-3 1.500-1.500 4.500-1 7 3-2.500 4-4.500 5-7 5s-4.500-1-7-5ZM3.500 12h14M20 6.500l1.500-1.500M21 10h1.500', stars: 'M5 7l7 3 6-5M12 10l-2 8M12 10l7 6M3.500 7a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0M10.500 10a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0M16.500 5a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0M8.500 18.500a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0M17.500 16.500a1.500 1.500 0 1 0 3 0a1.500 1.500 0 1 0-3 0',
	door: 'M13.500 4H5.500v16h8M10 12h10.500M17 8.500l3.500 3.500-3.500 3.500',
	photo: 'M3.500 5.500h17v13h-17ZM3.500 16l5-5 4 4 2.500-2.500 5.500 5M15.500 9.500h.01', camera: 'M4 8h3.500L9 5.500h6L16.500 8H20v11H4ZM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400Z',
	sword: 'M12 2.200v3M8 7.200h8M12 7.200v12l-1.600-2.200V7.200M12 19.200l1.600-2.200V7.200', board: 'M3 4.500h18v12H3ZM8 21l4-4.500 4 4.500M7 12.500c2-4 3.500-4 5-1.500s3 2 5-2', poll: 'M5 20v-7h3.500v7ZM10.300 20V5h3.500v15ZM15.600 20v-10h3.500v10Z', ear: 'M7 9.500a5 5 0 0 1 10 0c0 3.500-3.500 4-3.500 7a2.700 2.700 0 0 1-5 1.300M9.700 9.700a2.300 2.300 0 0 1 4.600 0c0 1.500-1.300 1.800-1.800 3', float: 'M3 5h18v14H3ZM13 12h6v5h-6ZM6 8l4 4M10 8.500V12H6.500', front: 'M3 4h18v12H3ZM12 21a4 4 0 0 1 8 0M16 16.500a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400Z',
	chair: 'M7.500 13V5.500a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2V13M5 13h14v3.500H5zM6.500 16.500v4M17.500 16.500v4M10 7.500h4',
	cast: 'M12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5ZM7.500 16.500a6.300 6.300 0 0 1 0-9M16.500 7.500a6.300 6.300 0 0 1 0 9M4.700 19.300a10.300 10.300 0 0 1 0-14.600M19.300 4.700a10.300 10.300 0 0 1 0 14.600',
	bridge: 'M2.500 17h19M4.500 17v-3a7.500 7.500 0 0 1 15 0v3M9 17v-2.500a3 3 0 0 1 6 0V17M12 3v2M7.500 4.200l.8 1.800M16.500 4.200l-.8 1.800M4 20.500c1.500-1 3-1 4 0s2.500 1 4 0 2.500-1 4 0 2.500 1 4 0',
	gauge: 'M4 17a8 8 0 1 1 16 0M12 17l4-6',
	groups: 'M4 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M14 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M9 17a3 3 0 1 0 6 0a3 3 0 1 0 -6 0', minus: 'M5 12h14',
	raven: 'M3 9.500c1.500-3 4-4.500 6.500-4.500 3 0 4.500 2 5 4.500l6.500 7.500h-6c-4 0-7.500-2-7.500-6.500ZM3 9.500l4.500.500M9.500 7.800v.100M12 17v3M10 20h4', lantern: 'M8 4h8l2 11c0 3-2.500 5-6 5s-6-2-6-5ZM6.500 12h11M12 14.500v2.500M9 20.500l.500 1.500h5l.500-1.500', horn: 'M4 5c1 8 6 13 14 13M4 5l3-.500c1 5 5 8.500 11 9M18 13.500V18M20.500 12.500v6.500M9 11.500l-1.500 1.200',
	well: 'M12 9c5 0 9 1.300 9 3s-4 3-9 3-9-1.300-9-3 4-3 9-3M3 12v5c0 1.700 4 3 9 3s9-1.300 9-3v-5M12 2.500a2 2 0 1 1 0 4a2 2 0 1 1 0-4',
	mirror: 'M12 3a7 8 0 1 1 0 16a7 8 0 1 1 0-16M12 19v3M8.500 22h7M12 3l-1 5 2.500 3-2 3 .5 5',
	knight: 'M6 9c0-4 2.500-6 6-6s6 2 6 6v7l-3 4H9l-3-4ZM6 10.500h12M12 10.500V20M9 14v2M15 14v2', banner: 'M4 4h16M6.500 4v15l5.500-3.500 5.500 3.500V4M9.500 9l2 2 3.500-3.500',
	joust: 'M5 4h5v5c0 3-1.200 4.500-2.500 5.500C6.200 13.500 5 12 5 9ZM14 4h5v5c0 3-1.200 4.500-2.500 5.500C15.200 13.500 14 12 14 9ZM4 20.500l16-4M20 20.500l-16-4', realm: 'M2.500 18.500c3-1.500 5-1.500 7.500 0s5 1.500 7.500 0c1.500-.900 2.700-1.100 4-.8M5 14.500V9l2-2 2 2v5.500M12 14.500l3.500-7.500 4 7.500ZM7 7V3.500l2.500 1L7 5.500',
	grail: 'M6 4h12c0 6-2.500 9-6 9s-6-3-6-9ZM12 13v6M8 20.500c1-1.300 2.300-1.500 4-1.500s3 .2 4 1.500ZM7 7.500h10', seal: 'M12 3l2 1.700 2.600-.3 1 2.400 2.400 1-.3 2.600L21.400 12l-1.700 2 .3 2.600-2.400 1-1 2.400-2.600-.3L12 21.400l-2-1.700-2.600.3-1-2.400-2.400-1 .3-2.600L2.600 12l1.700-2L4 7.400l2.400-1 1-2.400 2.600.3ZM12 8v7M10 10h4',
	wall: 'M3 6.500c6 2 12 2 18 0v11c-6-2-12-2-18 0ZM9 7.800v8.400M15 7.800v8.400', pause: 'M8.500 5v14M15.500 5v14', orb: 'M5 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0M8.200 9c.5-1.600 1.500-2.500 3-2.900M7 20.500h10M8.500 17.500l-1.500 3M15.500 17.500l1.500 3', world: 'M3 18c3-6 5-6 7-2 2-6 5-7 11 2ZM15.500 7a2 2 0 1 0 4 0a2 2 0 1 0 -4 0', play: 'M7 4.500v15l12-7.500Z', lang: 'M3 6h9M7.500 4v2M10 6c-.8 4-3.500 7-6.500 8.500M5.500 9c1.200 2.200 3 4 5 5M12.500 20l4-10 4 10M14 16.500h5',
	look: 'M12 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7ZM5 20a7 7 0 0 1 14 0M19 3v4M17 5h4',
	quote: 'M4 5h16v11H9l-5 4ZM8 9h8M8 12h5', spark: 'M12 3c.6 5 3.500 8.400 9 9-5.500.6-8.400 4-9 9-.6-5-3.500-8.400-9-9 5.500-.6 8.400-4 9-9Z',
	round: 'M12 3a9 9 0 1 0 9 9M12 8v4l3 2M17 3.500l3 1.500-1.500 3', decide: 'M12 3l2.600 5.600 6 .7-4.500 4.100 1.200 6L12 16.400 6.700 19.400l1.200-6L3.400 9.300l6-.7Z', up: 'M6 14.500 12 8.500l6 6',
}
export const Icon = ({ name, off }: { name: string, off?: boolean }) => (
	<svg class={'rtv-i' + (name === 'rec' ? ' solid' : '')} viewBox="0 0 24 24" aria-hidden="true"><path d={paths[name]} />{off && <path d="M4 3.500 20 20.500" />}</svg>
)

export const Avatar = ({ id, name, size = 32 }: { id: string, name: string, size?: number }) => {
	const [bad, setBad] = useState(false)
	const guest = id.startsWith('guest:') || !id
	return <span class={`rtv-av h${hueOf(id || name)}`} style={{ width: `${size}px`, height: `${size}px`, fontSize: `${size * 0.38}px` }} title={name}>
		{guest || bad ? initials(name) : <img src={`${root()}/index.php/avatar/${encodeURIComponent(id)}/${size > 64 ? 512 : 64}`} alt="" onError={() => setBad(true)} />}
	</span>
}

export function Modal({ title, onClose, children, wide }: { title: string, onClose: () => void, children: ComponentChildren, wide?: boolean }) {
	const ref = useRef<HTMLDialogElement>(null), last = useRef(onClose)
	last.current = onClose
	// Before anything else: opened a moment later, it would take the cursor out of a field somebody already types in and put it on the cross.
	useLayoutEffect(() => {
		const d = ref.current!
		if (!d.open) d.showModal()
		d.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true })
		// Nextcloud listens to Escape as well and keeps the browser from closing the dialog.
		const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && [...document.querySelectorAll('dialog.rtv-modal[open]')].pop() === d) { e.preventDefault(); last.current() } }
		window.addEventListener('keydown', esc)
		return () => { window.removeEventListener('keydown', esc); d.close() }
	}, [])
	return <dialog ref={ref} class={'rtv-modal' + (wide ? ' wide' : '')} aria-label={title} onCancel={(e) => { if (e.target !== ref.current) return; e.preventDefault(); onClose() }} onMouseDown={(e) => { if (e.target === ref.current) onClose() }}>
		<div class="in">
			<header><h2>{title}</h2><button type="button" class="rtv-ib" aria-label={t('Close')} onClick={onClose}><Icon name="x" /></button></header>
			{children}
		</div>
	</dialog>
}

export const Switch = ({ on, set, label, hint }: { on: boolean, set: (v: boolean) => void, label: string, hint?: string }) => (
	<label class="rtv-sw"><input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.currentTarget.checked)} /><i /><span>{label}{hint && <small>{hint}</small>}</span></label>
)

/** How many steps lie above the list in the history; none when the page began somewhere else. */
export const deeper = () => { const d = history.state?.depth; return d ? { depth: d + 1 } : {} }
/** The way back to the list is already on: nothing else may take steps of its own. */
export const way = { home: false }
/** On a phone the back button first closes what lies over the page. */
export function useBack(on: boolean, close: () => void) {
	const last = useRef(close); last.current = close
	useEffect(() => {
		if (!on || !matchMedia('(max-width: 800px)').matches) return
		const over = Math.random(); let done = false
		history.pushState({ over, ...deeper() }, '')
		const f = () => { if (!done && history.state?.over !== over) { done = true; last.current() } }
		addEventListener('popstate', f)
		return () => { removeEventListener('popstate', f); if (!done && !way.home && history.state?.over === over) history.back() }
	}, [on])
}

/** Asks at once when it is something new, and otherwise at most every few seconds, however often the room changes. */
export function useCalm(load: () => unknown, now: unknown[], rev: unknown) {
	const last = useRef(0), f = useRef(load); f.current = load
	const go = () => { last.current = Date.now(); void f.current() }, first = useRef(true)
	useEffect(go, now)
	useEffect(() => { if (first.current) { first.current = false; return } const i = setTimeout(go, Math.max(0, last.current + 5000 - Date.now())); return () => clearTimeout(i) }, [rev])
}

export function useNow(ms = 1000) {
	const [, set] = useState(0)
	useEffect(() => { const i = setInterval(() => set((x) => x + 1), ms); return () => clearInterval(i) }, [ms])
	return Date.now() / 1000
}

let toastFn: (s: string) => void = () => {}
export const toast = (s: string) => toastFn(s)
export function Toasts() {
	const [list, set] = useState<{ id: number, s: string }[]>([]), at = useRef<HTMLDivElement>(null)
	// An open dialog covers everything else on the page and silences it. As a popover, shown anew each time, a message lies on top;
	// and those who listen hear it from inside the dialog.
	useLayoutEffect(() => {
		const e = at.current; if (!e?.showPopover) return
		if (!list.length) { if (e.matches(':popover-open')) e.hidePopover(); return }
		if (e.matches(':popover-open')) e.hidePopover()
		e.showPopover()
		const d = [...document.querySelectorAll('dialog[open]')].pop(); if (!d) return
		const p = document.createElement('p'); p.className = 'rtv-heard'; p.setAttribute('role', 'alert'); d.append(p); const i = setTimeout(() => { p.textContent = list[list.length - 1].s }, 50)
		return () => { clearTimeout(i); p.remove() }
	}, [list])
	useEffect(() => { let id = 0; toastFn = (s) => { const x = { id: ++id, s }; set((l) => [...l.slice(-2), x]); setTimeout(() => set((l) => l.filter((y) => y !== x)), 4200) } }, [])
	return <div class="rtv-toasts" role="status" ref={at} popover={'showPopover' in HTMLElement.prototype ? 'manual' : undefined}>{list.map((x) => <p key={x.id}>{x.s}</p>)}</div>
}

const messages: Record<string, () => string> = {
	signed_out: () => t('You were signed out. Please load the page again.'), offline: () => t('No connection. Trying again …'), bad_password: () => t('That password is not right.'), not_found: () => t('This room does not exist or is closed to you.'),
	full: () => t('The room is full.'), between_two: () => t('This conversation belongs to two people. Start a group for more.'), bad_time: () => t('This time is already over.'), bad_address: () => t('This is not a web address.'), moderators_only: () => t('Only moderators can do that.'), round_running: () => t('A silent round is already running.'), file_gone: () => t('This file can not be opened any more. It may have been moved or deleted.'),
	long_message: () => t('This message is too long. Split it, or send it as a file.'), gone_by_then: () => t('This message will have disappeared by then. Choose an earlier time.'), sent_already: () => t('It has just been sent.'),
	long_line: () => t('One of the lines is too long. 200 characters fit into each.'),
	undo_late: () => t('It is too late to take this back. You can still delete it.'), list_full: () => t('The list is full.'),
	audience: () => t('This is only open to the people on stage.'), not_live: () => t('The livestream has not begun yet.'), chairs_full: () => t('There is no room for another video here. Take one back first.'), asks_wait: () => t('Three of your questions are still waiting. Give the hosts a moment.'), groups_running: () => t('First bring the groups back.'), cast_on: () => t('Groups do not work in a livestream.'),
	no_ai: () => t('The AI gave no answer. Try again in a moment.'), nothing_said: () => t('Nothing was said or written down yet.'), no_translation: () => t('This can not be translated right now.'),
	raven_what: () => t('Tell your raven what to listen for.'), horn_rest: () => t('The horn has just been blown for them. Give them a minute.'), sealed: () => t('This decision is sealed. Only a moderator can delete it.'), alone: () => t('A seal needs at least two people at the table.'), seal_running: () => t('Another decision is being sealed right now.'),
	mirror_alone: () => t('The mirror needs at least two people at the table.'), mirror_what: () => t('Say what it is about.'), mirror_here: () => t('A mirror is already held up.'), mirror_late: () => t('The time is over.'), mirror_few: () => t('Too few have written something. The mirror was put away.'), empty: () => t('There is nothing written yet.'),
	ask_two: () => t('A question needs at least two different answers.'), ask_over: () => t('This question is closed.'), well_over: () => t('This well is closed.'), well_known: () => t('Only people of this room and invited guests can throw a coin.'), well_sunk: () => t('Your coin has sunk. It can not be changed any more.'),
	knight_what: () => t('Say in one sentence what he shall challenge.'), knight_here: () => t('The black knight is already here.'), ai_failed: () => t('The AI service did not answer. Try again in a moment.'),
	two_sides: () => t('A joust needs two different proposals.'), joust_running: () => t('A joust is already running.'), joust_alone: () => t('A joust needs at least two people at the table.'), nobody_chose: () => t('Nobody has chosen a side yet.'),
	too_long: () => t('This is too long to be written down.'),
	not_now: () => t('This is not possible right now. Something may have changed in the meantime.'), not_yours: () => t('This belongs to somebody else.'), round_closed: () => t('The round is already over.'), bad_point: () => t('A topic needs a title, and a meeting holds at most 60 topics.'),
	not_planned: () => t('This meeting is over or was called off already.'), lobby: () => t('Somebody has to let you in first.'), busy: () => t('Several people are changing this right now. Try again in a moment.'), media_server: () => t('The media server does not answer.'),
	no_call: () => t('Nobody is in a call here right now.'), tape_full: () => t('There is not enough space in your files for a recording.'), slowly: () => t('That was a lot at once. Wait a minute and try again.'),
	no_speech: () => t('This Nextcloud has no speech recognition yet.'), bad_mail: () => t('This is not a mail address.'), many_mails: () => t('These are too many at once: 50 addresses at a time, 200 for a room.'), name_missing: () => t('A name is missing.'),	still_planned: () => t('A meeting of this room is still in your calendar. Call it off first, then you can leave.'), no_picture: () => t('This picture can not be opened. Please take another one.'), too_big: () => t('The file is too big.'), upload_failed: () => t('The upload did not work.'),
}
export const explain = (e: unknown) => (messages[(e as any)?.key] ?? ((e as any)?.status === 429 ? messages.slowly : undefined) ?? (() => t('That did not work. Please try again.')))()
/** A number that runs to its new value, so a shorter meeting is seen getting shorter. */
export function Count({ to }: { to: number }) {
	const [v, set] = useState(to), at = useRef(to)
	useEffect(() => {
		if (matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden) { at.current = to; set(to); return }
		const from = at.current, t0 = performance.now(); let f = 0
		const go = (t: number) => { const k = Math.min(1, (t - t0) / 1100), e = 1 - (1 - k) ** 4; at.current = from + (to - from) * e; set(Math.round(at.current)); if (k < 1) f = requestAnimationFrame(go) }
		if (from !== to) f = requestAnimationFrame(go)
		return () => cancelAnimationFrame(f)
	}, [to])
	return <>{v}</>
}
export const attempt = async (fn: () => Promise<unknown>) => { try { await fn(); return true } catch (e) { toast(explain(e)); return false } }

/** A part of the app that is fetched when it is first opened. */
/** `lost` says what happens instead of a fresh page when the part cannot be had. */
export function Later({ get, ready, lost, ...props }: { get: () => Promise<any>, ready?: any, lost?: () => void, [k: string]: any }) {
	const [C, set] = useState<any>(() => ready ?? null)
	useEffect(() => { if (C) return; get().then((c) => set(() => c)).catch(() => {
		if (lost) return lost()
		// The app was updated while this page was open: a fresh page has all its parts again. Nobody is thrown out of a call for it.
		let last = 0; try { last = +(sessionStorage.getItem('roundtable.fresh') ?? 0) } catch { /* private window */ }
		if (navigator.onLine && !document.querySelector('.rtv-stage') && Date.now() - last > 60000) { try { sessionStorage.setItem('roundtable.fresh', String(Date.now())) } catch { return toast(stale()) } location.reload() } else toast(stale())
	}) }, [])
	return C ? <C {...props} /> : null
}
export const stale = () => t('This part could not be loaded. Reload the page, Round Table may have been updated.')

/** Says so when an invitation did not leave; the people list has the links to send by hand. */
export const unsent = (many = 0) => { if (many) toast(n('%n mail could not be sent. Copy the link under “People” and send it yourself.', '%n mails could not be sent. Copy the links under “People” and send them yourself.', many)) }

let lying = 0
/** Something lies on top that Escape puts away first. */
export const covered = () => lying > 0

/** Escape puts away what lies on top of the call, unless a window or a field that is being filled in is meant. */
export function useEscape(on: boolean, f: () => void) {
	const now = useRef(f); now.current = f
	useEffect(() => {
		if (!on) return
		const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]') && !(e.target as HTMLInputElement).value) { e.preventDefault(); now.current() } }
		document.addEventListener('keydown', k); lying++; return () => { lying--; document.removeEventListener('keydown', k) }
	}, [on])
}
