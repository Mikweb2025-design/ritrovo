/** A hunting horn: a fifth up and held, made on the spot. */
export function hornSound(c: AudioContext) {
	try {
		if (c.state !== 'running') return
		const out = c.createGain(), f = c.createBiquadFilter(), now = c.currentTime + 0.02
		out.gain.value = 0.10; f.type = 'lowpass'; f.Q.value = 2; f.connect(out).connect(c.destination)
		for (const [at, len, hz] of [[0, 0.42, 174.6], [0.46, 1.7, 261.6]]) {
			f.frequency.setValueAtTime(260, now + at); f.frequency.linearRampToValueAtTime(1500, now + at + 0.16); f.frequency.linearRampToValueAtTime(420, now + at + len)
			for (const cents of [-5, 4]) {
				const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.detune.value = cents
				o.frequency.setValueAtTime(hz * 0.96, now + at); o.frequency.exponentialRampToValueAtTime(hz, now + at + 0.09)
				g.gain.setValueAtTime(0, now + at); g.gain.linearRampToValueAtTime(0.5, now + at + 0.07); g.gain.setValueAtTime(0.5, now + at + len * 0.6); g.gain.linearRampToValueAtTime(0, now + at + len)
				o.connect(g).connect(f); o.start(now + at); o.stop(now + at + len + 0.05)
			}
		}
	} catch { /* sound is a bonus */ }
}
