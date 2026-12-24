/** iPhone and iPad. Their cameras deliver a picture lying on its side together with a note to turn it. */
export const apple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))

/** The size and place of a picture that fills a box and loses only its edges. */
export function cover(pw: number, ph: number, w: number, h: number) {
	const k = Math.max(w / pw, h / ph), cw = Math.ceil(pw * k - 0.01), ch = Math.ceil(ph * k - 0.01)
	return { left: Math.round((w - cw) / 2) || 0, top: Math.round((h - ch) / 2) || 0, width: cw, height: ch }
}

/**
 * Safari puts a turned camera picture in the wrong place as soon as it has to crop it by itself (`object-fit: cover`).
 * So the element gets the shape of the picture, and the frame around it does the cropping.
 */
export function fit(el: HTMLVideoElement): () => void {
	const box = el.parentElement
	if (!apple() || !box || box.matches('.screen, .sc')) return () => {}
	const place = () => {
		if (!el.videoWidth || !box.clientWidth) return
		for (const [k, v] of Object.entries(cover(el.videoWidth, el.videoHeight, box.clientWidth, box.clientHeight))) el.style.setProperty(k, v + 'px')
		el.classList.add('fit')
	}
	const seen = new ResizeObserver(place), wake = () => { if (!document.hidden && el.srcObject) { el.play().catch(() => {}); place() } }
	seen.observe(box); el.addEventListener('loadedmetadata', place); el.addEventListener('resize', place); document.addEventListener('visibilitychange', wake); place()
	return () => { seen.disconnect(); el.removeEventListener('loadedmetadata', place); el.removeEventListener('resize', place); document.removeEventListener('visibilitychange', wake) }
}
