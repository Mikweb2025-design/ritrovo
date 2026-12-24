import type { ComponentChildren } from 'preact'
import { createPortal } from 'preact/compat'
import { useEffect, useRef, useState } from 'preact/hooks'

const dpip = () => (window as any).documentPictureInPicture
export const canFloat = () => !!dpip()

/** A small window that stays above everything else. The browser opens it by itself when one looks at another tab. */
export function useFloat() {
	const [win, set] = useState<Window | null>(null), now = useRef<Window | null>(null), busy = useRef(false)
	const open = async () => {
		if (now.current || busy.current || !dpip()) return
		busy.current = true
		try {
			const w: Window = await dpip().requestWindow({ width: 400, height: 300 })
			for (const l of document.querySelectorAll<HTMLElement>('link[rel=stylesheet], style')) if (l.tagName === 'STYLE' || /roundtable/.test((l as HTMLLinkElement).href)) w.document.head.append(l.cloneNode(true))
			w.document.documentElement.lang = document.documentElement.lang; w.document.documentElement.dir = document.documentElement.dir; w.document.title = document.title
			w.document.body.className = 'rtv-floats'
			w.addEventListener('pagehide', () => { now.current = null; set(null) })
			now.current = w; set(w)
		} catch { /* the browser wants a click first */ } finally { busy.current = false }
	}
	const close = () => { now.current?.close(); now.current = null; set(null) }
	useEffect(() => {
		const m = navigator.mediaSession as any
		try { m?.setActionHandler('enterpictureinpicture', open) } catch { /* not every browser knows it */ }
		const back = () => { if (document.visibilityState === 'visible') close() }
		document.addEventListener('visibilitychange', back)
		return () => { try { m?.setActionHandler('enterpictureinpicture', null) } catch { /* as above */ } document.removeEventListener('visibilitychange', back); close() }
	}, [])
	return { win, open, close }
}
export const Float = ({ win, children }: { win: Window, children: ComponentChildren }) => createPortal(<div class="rtv rtv-float">{children}</div>, win.document.body)
