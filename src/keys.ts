import { useEffect } from 'preact/hooks'

/** While the keyboard of a phone is up, everything moves into the part of the screen that is left. */
export function useKeys(box: { current: HTMLElement | null }) {
	useEffect(() => {
		const v = window.visualViewport; if (!v) return
		const fit = () => { const e = box.current; if (!e) return; const up = innerHeight - v.height > 120 && e.contains(document.activeElement); e.classList.toggle('keys', up); e.style.setProperty('--top', v.offsetTop + 'px'); e.style.setProperty('--high', v.height + 'px'); if (up) document.activeElement!.scrollIntoView({ block: 'center' }) }
		v.addEventListener('resize', fit); v.addEventListener('scroll', fit); return () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit) }
	})
}
