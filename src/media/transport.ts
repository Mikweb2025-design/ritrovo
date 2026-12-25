export interface Tracks { audio: MediaStreamTrack | null, video: MediaStreamTrack | null, screen: MediaStreamTrack | null }
export type Size = 0 | 1 | 2 | 3
export interface Remote { sid: string, cam: MediaStream, screen: MediaStream, ready: boolean, failed: boolean }

/** Either browser to browser or through a media server; the call does not need to know which. */
export interface Transport {
	readonly kind: 'direct' | 'server'
	remotes: Map<string, Remote>
	onChange: () => void
	onData: (from: string, data: any) => void
	setTracks(t: Tracks): void
	/** who is in the call right now */
	update(sids: string[], sharing?: string[]): void
	signal(from: string, data: any): void
	send(data: any): void
	/** How large the picture of somebody is wanted: 0 not at all, 1 small, 2 middle, 3 full. */
	size?(sid: string, size: Size): void
	/** Whether somebody only watches who is not among the remotes. */
	crowd?(on: boolean): void
	close(): void
}

export const remote = (sid: string): Remote => ({ sid, cam: new MediaStream(), screen: new MediaStream(), ready: false, failed: false })

/** Speech stays intelligible on weak lines: audio first, screens sharp, faces smooth. */
export function tune(sender: RTCRtpSender, kind: 'audio' | 'video' | 'screen', peers: number) {
	const p = sender.getParameters()
	if (!p.encodings?.length) return
	const e = p.encodings[0]
	e.networkPriority = e.priority = kind === 'audio' ? 'high' : kind === 'screen' ? 'medium' : 'low'
	if (kind === 'video') e.maxBitrate = peers > 4 ? 250_000 : peers > 2 ? 500_000 : 1_200_000
	// Every direct connection encodes for itself; with more people the tiles are small and so are the pictures.
	if (kind === 'video') e.scaleResolutionDownBy = peers > 1 ? Math.max(1, (sender.track?.getSettings().height ?? 360) / 360) : 1
	if (kind === 'screen') { e.maxBitrate = 2_000_000; e.maxFramerate = 15 }
	sender.setParameters(p).catch(() => {})
}

/** The picture leaves in three sizes, so that everybody can take the one that fits their window. The sum stays below what media servers allow by default. */
const LAYERS = [{ rid: 'h', scaleResolutionDownBy: 1, maxBitrate: 620_000 }, { rid: 'm', scaleResolutionDownBy: 2, maxBitrate: 230_000 }, { rid: 'l', scaleResolutionDownBy: 4, maxBitrate: 90_000 }]
export const layers = (): RTCRtpEncodingParameters[] => LAYERS.map((x) => ({ ...x }))

/** With one other person there is only one size to choose: then all of the line goes into it. */
export function spread(sender: RTCRtpSender, many: boolean) {
	const p = sender.getParameters()
	if ((p.encodings?.length ?? 0) < 3) return false
	p.encodings.forEach((e, i) => { e.active = many || i === 0; e.maxBitrate = !many && i === 0 ? 1_000_000 : LAYERS[i].maxBitrate; e.networkPriority = e.priority = 'low' })
	sender.setParameters(p).catch(() => {})
	return true
}

/** Which of the three sizes fits a picture this many real pixels high. */
export const sizeFor = (px: number): Size => px <= 0 ? 0 : px <= 230 ? 1 : px <= 480 ? 2 : 3
