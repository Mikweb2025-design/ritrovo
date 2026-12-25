type G = CanvasRenderingContext2D
/** What lies on the table besides faces and screens. The stage tells it, because it lives there. */
export interface Show {
	board: { open: () => boolean, paint: (g: G, x: number, y: number, w: number) => void } | null
	poll: { q: string, a: string[], n: number[], t: number, of: number, shown: boolean, end: number } | null
	gauge: { q: string, a: string, b: string, at: number[] } | null
}

export const kind = () => (typeof MediaRecorder === 'undefined' ? '' : [...((navigator.hardwareConcurrency || 2) >= 8 ? ['video/webm;codecs=vp9,opus'] : []), 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((x) => MediaRecorder.isTypeSupported(x)) ?? '')
/** A telephone would get hot and stop as soon as it is locked; it can record when asked to, but nobody relies on it. */
export const capable = () => !!kind() && !!window.Worker && !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) && !(matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches)
