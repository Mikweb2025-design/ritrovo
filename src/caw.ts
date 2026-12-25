/** A raven, made on the spot: a rough reed with a throat behind it, twice. */
export function cawSound(c: AudioContext, loud = 0.16) {
	try {
		if (c.state !== 'running') return
		const out = c.createGain(), now = c.currentTime + 0.02; out.gain.value = loud; out.connect(c.destination)
		const n = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
		for (const [at, len, hz] of [[0, 0.30, 236], [0.42, 0.40, 218]]) {
			const g = c.createGain(), t = now + at
			g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + 0.025); g.gain.setValueAtTime(0.85, t + len * 0.55); g.gain.exponentialRampToValueAtTime(0.001, t + len); g.connect(out)
			const o = c.createOscillator(), r = c.createOscillator(), rg = c.createGain(), breath = c.createBufferSource(), bg = c.createGain()
			o.type = 'sawtooth'; o.frequency.setValueAtTime(hz * 1.05, t); o.frequency.linearRampToValueAtTime(hz * 1.22, t + len * 0.3); o.frequency.linearRampToValueAtTime(hz * 0.82, t + len)
			r.frequency.value = 71; rg.gain.value = 60; r.connect(rg).connect(o.frequency); breath.buffer = n; bg.gain.value = 0.35; breath.connect(bg)
			for (const [f, q, v] of [[1050, 5, 1], [1700, 6, 0.8], [2900, 5, 0.35]]) { const b = c.createBiquadFilter(), bv = c.createGain(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; bv.gain.value = v; o.connect(b); bg.connect(b); b.connect(bv).connect(g) }
			for (const x of [o, r, breath]) { x.start(t); x.stop(t + len + 0.02) }
		}
	} catch { /* sound is a bonus */ }
}
