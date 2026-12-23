// Draws four illustrated people as fake webcams (no real faces) and gives each a synthetic voice.
import { chromium } from 'playwright-core'
import { execFileSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
const out = process.argv[2]
const cast = [
	{ id: 'anna', skin: '#f1c5a2', hair: '#7a3b1f', top: '#e0644e', bg: ['#ffd9a0', '#c97f63'], style: 'bob', voice: 'Samantha', text: 'Good morning everyone. Let us start with the date, and then we choose the name together. I think we are nearly there.' },
	{ id: 'marco', skin: '#d9a273', hair: '#221a1a', top: '#2f5d8a', bg: ['#a9d8dd', '#3f7f91'], style: 'short', beard: true, voice: 'Daniel', text: 'The fifteenth of January works for the printer. After that it gets tight, so I would keep it.' },
	{ id: 'sofia', skin: '#8d5a3c', hair: '#1c1213', top: '#f0b63f', bg: ['#cfc0ee', '#7560a8'], style: 'curly', glasses: true, voice: 'Karen', text: 'I like the second name most. It is short, and people remember it.' },
	{ id: 'jonas', skin: '#f3d3bb', hair: '#d9a441', top: '#4d7a55', bg: ['#cfe3b8', '#6c9a72'], style: 'wavy', voice: 'Moira', text: 'Then I will prepare the page this week, and send it to everybody for a last look.' },
]
const b = await chromium.launch({ channel: 'chrome' })
await Promise.all(cast.map(async (c) => {
	const p = await b.newPage()
	const frames = await p.evaluate(async (c) => {
		const W = 960, H = 540, cv = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = cv.getContext('2d'), out = []
		const el = (x, y, rx, ry, f, r = 0) => { g.fillStyle = f; g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, 7); g.fill() }
		const N = 96
		for (let i = 0; i < N; i++) {
			const t = (i / N) * Math.PI * 2, sx = Math.sin(t) * 9, sy = Math.sin(t * 2) * 4, tilt = Math.sin(t) * 0.035
			const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, c.bg[0]); bg.addColorStop(1, c.bg[1]); g.fillStyle = bg; g.fillRect(0, 0, W, H)
			g.fillStyle = '#ffffff55'; g.beginPath(); g.roundRect(70, 60, 190, 230, 12); g.fill(); g.fillStyle = c.bg[1] + '88'; g.fillRect(161, 60, 8, 230); g.fillRect(70, 170, 190, 8)
			g.fillStyle = '#00000022'; g.fillRect(700, 210, 210, 12); for (let k = 0; k < 7; k++) { g.fillStyle = ['#ffffff77', '#00000033', c.top + 'aa'][k % 3]; g.fillRect(716 + k * 26, 210 - 60 - (k % 3) * 16, 20, 60 + (k % 3) * 16) }
			g.save(); g.translate(W / 2 + sx, 0)
			g.fillStyle = c.top; g.beginPath(); g.moveTo(-235, H); g.bezierCurveTo(-225, 415, -120, 400, -62, 388); g.lineTo(62, 388); g.bezierCurveTo(120, 400, 225, 415, 235, H); g.fill()
			g.translate(0, 390); g.rotate(tilt); g.translate(0, -390 + sy)
			const hy = 232
			if (c.style === 'bob') { g.fillStyle = c.hair; g.beginPath(); g.roundRect(-132, hy - 130, 264, 285, [130, 130, 60, 60]); g.fill() }
			if (c.style === 'curly') for (let k = 0; k < 15; k++) { const a = Math.PI * (0.86 + (k / 14) * 1.28); el(Math.cos(a) * 118, hy - 22 + Math.sin(a) * 118, 52, 52, c.hair) }
			g.fillStyle = c.skin; g.fillRect(-42, 310, 84, 90); g.fillStyle = '#00000018'; g.beginPath(); g.ellipse(0, 338, 44, 24, 0, 0, Math.PI); g.fill()
			el(-103, hy + 8, 18, 26, c.skin); el(103, hy + 8, 18, 26, c.skin); el(0, hy, 104, 122, c.skin)
			if (c.beard) { g.fillStyle = c.hair + 'dd'; g.beginPath(); g.moveTo(-103, hy + 6); g.bezierCurveTo(-104, hy + 150, 104, hy + 150, 103, hy + 6); g.bezierCurveTo(80, hy + 52, -80, hy + 52, -103, hy + 6); g.fill() }
			g.fillStyle = c.hair; g.beginPath()
			if (c.style === 'short') { g.moveTo(-108, hy - 8); g.bezierCurveTo(-122, hy - 160, 122, hy - 160, 108, hy - 8); g.bezierCurveTo(98, hy - 74, 40, hy - 78, -40, hy - 74); g.bezierCurveTo(-90, hy - 70, -100, hy - 40, -108, hy - 8) }
			else if (c.style === 'bob') { g.moveTo(-108, hy - 2); g.bezierCurveTo(-126, hy - 162, 126, hy - 162, 108, hy - 2); g.bezierCurveTo(92, hy - 80, 20, hy - 60, -50, hy - 88); g.bezierCurveTo(-90, hy - 62, -100, hy - 40, -108, hy - 2) }
			else if (c.style === 'wavy') { g.moveTo(-110, hy + 12); g.bezierCurveTo(-142, hy - 176, 142, hy - 176, 110, hy + 12); g.bezierCurveTo(112, hy - 60, 66, hy - 96, 10, hy - 66); g.bezierCurveTo(-40, hy - 46, -96, hy - 60, -110, hy + 12) }
			else { g.moveTo(-106, hy - 20); g.bezierCurveTo(-100, hy - 142, 100, hy - 142, 106, hy - 20); g.bezierCurveTo(70, hy - 88, -70, hy - 88, -106, hy - 20) }
			g.fill()
			const blink = i % 48 > 44 ? 0.12 : 1
			for (const x of [-40, 40]) { el(x, hy - 4, 15, 11 * blink, '#fff'); el(x + sx * 0.25, hy - 4, 7, 8 * blink, '#2a1a14'); g.strokeStyle = c.style === 'wavy' ? '#a97a2a' : c.hair; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 18, hy - 29 + Math.sin(t * 3) * 1.5); g.quadraticCurveTo(x, hy - 37, x + 18, hy - 29); g.stroke() }
			if (c.glasses) { g.strokeStyle = '#2a1a14'; g.lineWidth = 5; for (const x of [-41, 41]) { g.beginPath(); g.roundRect(x - 29, hy - 27, 58, 46, 18); g.stroke() } g.beginPath(); g.moveTo(-12, hy - 8); g.lineTo(12, hy - 8); g.stroke() }
			g.strokeStyle = '#00000030'; g.lineWidth = 5; g.beginPath(); g.moveTo(2, hy + 8); g.quadraticCurveTo(14, hy + 34, -4, hy + 35); g.stroke()
			const m = Math.abs(Math.sin(i * 0.9) * Math.sin(i * 0.37)); g.fillStyle = '#7c2f2b'; g.beginPath(); g.moveTo(-27, hy + 60); g.quadraticCurveTo(0, hy + 66, 27, hy + 60); g.quadraticCurveTo(0, hy + 74 + m * 24, -27, hy + 60); g.fill()
			el(-62, hy + 38, 17, 10, '#ff6b5e2e'); el(62, hy + 38, 17, 10, '#ff6b5e2e')
			g.restore()
			out.push(cv.toDataURL('image/jpeg', 0.9).split(',')[1])
		}
		return out
	}, c)
	const d = `${out}/${c.id}`
	mkdirSync(d, { recursive: true })
	frames.forEach((f, i) => writeFileSync(`${d}/${String(i).padStart(3, '0')}.jpg`, Buffer.from(f, 'base64')))
	execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '12', '-i', `${d}/%03d.jpg`, '-vf', 'fps=24', '-c:v', 'mjpeg', '-q:v', '4', `${out}/${c.id}.mjpeg`])
	execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${d}/000.jpg`, '-vf', 'crop=400:400:280:70', `${out}/${c.id}.png`])
	rmSync(d, { recursive: true })
	execFileSync('say', ['-v', c.voice, '-o', `${out}/${c.id}.aiff`, c.text])
	const n = cast.indexOf(c)
	execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${out}/${c.id}.aiff`, '-af', `adelay=${n * 7000}:all=1,apad=whole_dur=30`, '-ar', '48000', '-ac', '1', `${out}/${c.id}.wav`])
}))
await b.close()
