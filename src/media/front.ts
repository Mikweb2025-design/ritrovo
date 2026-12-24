import { outline, ticker } from './look'

export type Side = 'left' | 'right'
/** The person cut out of the camera, standing in front of the screen they share. Put together here, so everybody simply gets one picture. */
export class Front {
	out: MediaStreamTrack
	shown = 0
	private screen = document.createElement('video')
	private cam = document.createElement('video')
	private from: MediaStreamTrack | null = null
	private canvas = document.createElement('canvas')
	private cut = document.createElement('canvas')
	private small = Object.assign(document.createElement('canvas'), { width: 256, height: 144 })
	private mask = Object.assign(document.createElement('canvas'), { width: 256, height: 144 })
	private maskAt = 0
	private busy = false
	private over = false
	private x = -1
	private writer: WritableStreamDefaultWriter<VideoFrame> | null = null
	private halt: () => void

	/** `person` gives the camera as the others see it, so a hidden room stays hidden here too. */
	constructor(readonly raw: MediaStreamTrack, private person: () => MediaStreamTrack | null, public side: Side, private fail: () => void) {
		for (const v of [this.screen, this.cam]) { v.muted = true; v.playsInline = true }
		this.screen.srcObject = new MediaStream([raw]); this.screen.play().catch(() => {})
		const G = (window as any).MediaStreamTrackGenerator
		if (G) { const g = new G({ kind: 'video' }); this.writer = g.writable.getWriter(); this.out = g } else this.out = (this.canvas as any).captureStream(15).getVideoTracks()[0]
		try { this.out.contentHint = 'detail' } catch { /* only a hint */ }
		this.halt = ticker(66, () => this.frame())
	}

	private look() {
		if (this.busy || this.cam.readyState < 2) return
		this.busy = true
		this.small.getContext('2d')!.drawImage(this.cam, 0, 0, 256, 144)
		outline(this.small, (m) => {
			const g = this.mask.getContext('2d')!
			g.clearRect(0, 0, 256, 144); g.drawImage(m, 0, 0, 256, 144); this.maskAt = performance.now()
		}).catch((e) => { console.error('roundtable: in front', e); if (!this.over && !this.maskAt) this.fail() }).finally(() => { this.busy = false })
	}

	private frame() {
		const s = this.screen, c = this.canvas, track = this.person()
		if (this.over || s.readyState < 2 || !s.videoWidth || (this.writer && (this.writer.desiredSize ?? 1) <= 0)) return
		if (track !== this.from) { this.from = track; this.maskAt = 0; this.cam.srcObject = track ? new MediaStream([track]) : null; if (track) this.cam.play().catch(() => {}) }
		const k = Math.min(1, 1920 / s.videoWidth), W = Math.round(s.videoWidth * k / 2) * 2, H = Math.round(s.videoHeight * k / 2) * 2
		if (c.width !== W || c.height !== H) { c.width = W; c.height = H }
		const g = c.getContext('2d')!
		g.drawImage(s, 0, 0, W, H)
		if (track) this.look()
		if (track && performance.now() - this.maskAt < 1200 && this.cam.videoWidth) {
			const h = Math.round(H * 0.46), w = Math.round(h * this.cam.videoWidth / this.cam.videoHeight), to = this.side === 'left' ? -w * 0.14 : W - w * 0.86
			// Walks over to the other side instead of jumping.
			this.x = this.x === -1 ? to : this.x + (to - this.x) * 0.22
			if (this.cut.width !== w || this.cut.height !== h) { this.cut.width = w; this.cut.height = h }
			const p = this.cut.getContext('2d')!
			p.globalCompositeOperation = 'copy'; p.drawImage(this.cam, 0, 0, w, h)
			p.globalCompositeOperation = 'destination-in'; p.drawImage(this.mask, 0, 0, w, h)
			g.save(); g.shadowColor = '#0009'; g.shadowBlur = H / 36; g.drawImage(this.cut, this.x, H - h); g.restore()
			this.shown++
		}
		if (this.writer) { const f = new VideoFrame(c, { timestamp: Math.round(performance.now() * 1000) }); this.writer.write(f).catch(() => f.close()) }
	}

	close() {
		if (this.over) return
		this.over = true; this.halt(); this.screen.srcObject = this.cam.srcObject = null; this.writer?.close().catch(() => {}); this.out.stop()
	}
}
