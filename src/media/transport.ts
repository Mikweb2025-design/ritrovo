export interface Tracks { audio: MediaStreamTrack | null, video: MediaStreamTrack | null, screen: MediaStreamTrack | null }
export interface Remote { sid: string, cam: MediaStream, screen: MediaStream, ready: boolean, failed: boolean }

/** Either browser to browser or through a media server; the call does not need to know which. */
export interface Transport {
	readonly kind: 'direct' | 'server'
	remotes: Map<string, Remote>
	onChange: () => void
	onData: (from: string, data: any) => void
	setTracks(t: Tracks): void
	/** who is in the call right now */
	update(sids: string[]): void
	signal(from: string, data: any): void
	send(data: any): void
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
