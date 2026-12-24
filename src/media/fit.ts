/** iPhone and iPad. Their cameras deliver a picture lying on its side together with a note to turn it. */
export const apple = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))

/** The size and place of a picture that fills a box and loses only its edges. */
export function cover(pw: number, ph: number, w: number, h: number) {
	const k = Math.max(w / pw, h / ph), cw = Math.ceil(pw * k - 0.01), ch = Math.ceil(ph * k - 0.01)
	return { left: Math.round((w - cw) / 2) || 0, top: Math.round((h - ch) / 2) || 0, width: cw, height: ch }
}

/**
 * Safari misplaces a turned camera picture when it crops it (`object-fit: cover`) and squeezes it when it is stretched to the right shape.
 * So the video only delivers, and every frame is drawn onto a canvas above it, where the picture is upright and keeps its proportions.
 */
export function fit(el: HTMLVideoElement): () => void {
	const box = el.parentElement
	if (!apple() || !box || box.matches('.screen, .sc')) return () => {}
	const c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false })!
	c.className = 'fit' + (el.classList.contains('mirror') ? ' mirror' : ''); c.setAttribute('aria-hidden', 'true')
	el.after(c)
	let on = true, w = 0, h = 0, wait = 0
	const each = typeof el.requestVideoFrameCallback === 'function'
	const size = () => {
		const k = Math.min(window.devicePixelRatio || 1, 2, 1100 / Math.max(1, box.clientWidth, box.clientHeight))
		w = Math.round(box.clientWidth * k); h = Math.round(box.clientHeight * k)
		if (w && h && (c.width !== w || c.height !== h)) { c.width = w; c.height = h }
		draw()
	}
	const draw = () => {
		if (!w || !h || el.hidden || !el.videoWidth || el.readyState < 2) return
		const p = cover(el.videoWidth, el.videoHeight, w, h)
		g.drawImage(el, p.left, p.top, p.width, p.height)
		if (!el.classList.contains('drawn')) el.classList.add('drawn') // from now on the canvas is what one sees
	}
	const next = () => { if (on) wait = each ? el.requestVideoFrameCallback(tick) : requestAnimationFrame(tick) }
	const tick = () => { draw(); next() }
	// A camera that is switched off must not leave its last picture behind.
	const off = new MutationObserver(() => { if (el.hidden) { el.classList.remove('drawn'); g.fillRect(0, 0, w, h) } })
	off.observe(el, { attributes: true, attributeFilter: ['hidden'] })
	const seen = new ResizeObserver(size), wake = () => { if (!document.hidden && el.srcObject) { el.play().catch(() => {}); size() } }
	seen.observe(box); el.addEventListener('loadedmetadata', size); el.addEventListener('resize', size); document.addEventListener('visibilitychange', wake); size(); next()
	return () => {
		on = false; if (each) el.cancelVideoFrameCallback(wait); else cancelAnimationFrame(wait)
		seen.disconnect(); off.disconnect(); el.removeEventListener('loadedmetadata', size); el.removeEventListener('resize', size); document.removeEventListener('visibilitychange', wake); c.remove(); el.classList.remove('drawn')
	}
}
