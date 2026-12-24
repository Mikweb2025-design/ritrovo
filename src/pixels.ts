export type Pixels = CanvasImageSource & { width: number, height: number, close: () => void }
const MOST = 4096 // an iPhone refuses larger surfaces

/** Opens a picture the right way up. Older Safari knows neither the option nor every format here, but its own <img> does. */
export async function pixels(file: Blob): Promise<Pixels> {
	try { const b = await createImageBitmap(file, { imageOrientation: 'from-image' }); if (b.width && b.height) return b } catch { /* the long way round */ }
	const src = URL.createObjectURL(file), img = new Image()
	try {
		await new Promise<void>((ok, no) => { img.onload = () => ok(); img.onerror = () => no(new Error('no picture')); img.src = src })
		const w = img.naturalWidth || 1024, h = img.naturalHeight || 1024, k = Math.min(1, MOST / Math.max(w, h)), c = document.createElement('canvas')
		c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
		return Object.assign(c, { close: () => { c.width = c.height = 0 } })
	} finally { URL.revokeObjectURL(src) }
}
