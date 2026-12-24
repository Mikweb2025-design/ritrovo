import { useEffect, useRef, useState } from 'preact/hooks'
import { hueOf, lanes } from './logic'
import { store } from './media/devices'
import { day, n, t } from './nc'
import type { RoomConn } from './room'
import { kindOf } from './roomview'
import type { Line, Moment, State } from './types'
import { Icon, Modal, attempt, toast } from './ui'

const INK = ['#8f7cf5', '#3fd0c4', '#ff7a8f', '#5fa8ff', '#d583ee', '#74d68c']
const PIN: Record<Moment['kind'], string> = { decision: '#ffc65c', task: '#3fd0c4', question: '#ff7a6b', note: '#fff6e0' }
interface Past { startedAt: number, endedAt: number, lines: Line[], moments: Pick<Moment, 'id' | 'kind' | 'body' | 'name' | 'at'>[] }

function wrap(g: CanvasRenderingContext2D, text: string, w: number, most: number): string[] {
	const out: string[] = []; let line = ''
	for (const x of text.split(/\s+/)) { if (line && g.measureText(line + ' ' + x).width > w) { out.push(line); line = x } else line = line ? line + ' ' + x : x }
	out.push(line)
	if (out.length > most) { out.length = most; out[most - 1] = out[most - 1].replace(/.{0,2}$/, ' …') }
	return out
}

/** A meeting as a planet with rings: one ring per voice, once around is the whole time, lamps are what came out of it. */
function draw(c: HTMLCanvasElement, name: string, past: Past) {
	const g = c.getContext('2d')!, W = c.width = 1920, H = c.height = 1080, disp = "Bricolage, sans-serif"
	const sky = g.createRadialGradient(560, 1250, 60, 700, 700, 1500); sky.addColorStop(0, '#f08a55'); sky.addColorStop(0.25, '#8a3f78'); sky.addColorStop(0.55, '#2a2560'); sky.addColorStop(1, '#0c0e26')
	g.fillStyle = sky; g.fillRect(0, 0, W, H)
	let seed = past.startedAt % 2147483647
	const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
	for (let i = 0; i < 260; i++) { g.globalAlpha = 0.15 + rnd() * 0.6; g.fillStyle = '#fff'; g.beginPath(); g.arc(rnd() * W, rnd() * H * 0.8, rnd() * 1.7, 0, 7); g.fill() }
	g.globalAlpha = 1
	const X = 560, Y = 540, len = Math.max(60, past.endedAt - past.startedAt), at = (s: number) => -Math.PI / 2 + Math.max(0, Math.min(1, (s - past.startedAt) / len)) * Math.PI * 2
	const rows = lanes(past.lines.map((l) => ({ ...l, from: l.at }))).slice(0, 7), step = Math.min(44, 230 / Math.max(1, rows.length)), first = 420 - step * (rows.length - 1)
	const core = g.createRadialGradient(X - 40, Y - 50, 10, X, Y, 170); core.addColorStop(0, '#fff3cf'); core.addColorStop(0.45, '#ffc65c'); core.addColorStop(1, '#e8674e')
	g.save(); g.shadowColor = '#ffb04c'; g.shadowBlur = 120; g.fillStyle = core; g.beginPath(); g.arc(X, Y, 142, 0, 7); g.fill(); g.restore()
	g.textAlign = 'center'; g.fillStyle = '#2a1230'; g.font = `750 96px ${disp}`; g.fillText(String(Math.max(1, Math.round(len / 60))), X, Y + 22); g.font = `600 28px ${disp}`; g.fillText(n('%n minute', '%n minutes', Math.max(1, Math.round(len / 60))).replace(/^\d+\s*/, ''), X, Y + 62)
	g.lineCap = 'round'
	rows.forEach((r, i) => {
		const R = first + i * step, ink = INK[hueOf(r.actor.startsWith('guest:') ? r.name : r.actor)]
		g.strokeStyle = '#ffffff1f'; g.lineWidth = 2; g.beginPath(); g.arc(X, Y, R, 0, 7); g.stroke()
		g.save(); g.strokeStyle = ink; g.shadowColor = ink; g.shadowBlur = 26; g.lineWidth = step * 0.5
		for (const p of r.parts) { const a = at(p.at); g.beginPath(); g.arc(X, Y, R, a, Math.max(a + 0.02, at(p.at + Math.max(2, p.seconds ?? 2)))); g.stroke() }
		g.restore()
	})
	for (const m of past.moments) { const a = at(m.at), x = X + Math.cos(a) * 468, y = Y + Math.sin(a) * 468; g.save(); g.fillStyle = PIN[m.kind]; g.shadowColor = PIN[m.kind]; g.shadowBlur = 34; g.beginPath(); g.arc(x, y, 13, 0, 7); g.fill(); g.restore() }
	g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `720 76px ${disp}`
	let y = 170
	for (const l of wrap(g, name, 740, 2)) { g.fillText(l, 1110, y); y += 82 }
	g.fillStyle = '#ffffffb8'; g.font = `500 30px ${disp}`; g.fillText(day(past.startedAt), 1110, y - 14); y += 40
	g.font = `600 28px ${disp}`; let x = 1110
	for (const r of rows) { const w = g.measureText(r.name).width + 58; if (x + w > 1860) { x = 1110; y += 46 } g.fillStyle = INK[hueOf(r.actor.startsWith('guest:') ? r.name : r.actor)]; g.beginPath(); g.arc(x + 12, y - 9, 11, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(r.name, x + 34, y); x += w }
	y += 78
	const main = past.moments.filter((m) => m.kind !== 'note'), list = main.length ? main : past.moments
	let shown = 0
	for (const m of list) {
		g.font = `600 33px ${disp}`
		const lines = wrap(g, m.body, 690, 2)
		if (y + lines.length * 42 > 980) break
		g.fillStyle = PIN[m.kind]; g.font = `650 22px ${disp}`; g.fillText(kindOf(m.kind).label, 1150, y - 8); g.fillRect(1110, y - 28, 6, 34 + lines.length * 42)
		g.fillStyle = '#fff'; g.font = `600 33px ${disp}`; for (const l of lines) { y += 40; g.fillText(l, 1150, y - 6) }
		y += 62; shown++
	}
	if (shown < list.length) { g.fillStyle = '#ffffffb8'; g.font = `500 28px ${disp}`; g.fillText(n('and %n more', 'and %n more', list.length - shown), 1150, y) }
}

export function Poster({ conn, s, call, onClose }: { conn: RoomConn, s: State, call: number, onClose: () => void }) {
	const c = useRef<HTMLCanvasElement>(null), [ready, setReady] = useState(false), [busy, setBusy] = useState(false)
	useEffect(() => { attempt(async () => { const p = await conn.api<Past>('GET', `/calls/${call}/replay`); await Promise.all(['500', '750'].map((w) => document.fonts.load(`${w} 40px Bricolage`).catch(() => {}))); if (c.current) { draw(c.current, s.room.name, p.endedAt ? p : { ...p, endedAt: conn.now() }); setReady(true) } }) }, [call])
	const blob = () => new Promise<Blob>((ok, no) => c.current!.toBlob((b) => (b ? ok(b) : no(new Error('empty'))), 'image/png'))
	const down = async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(await blob()); a.download = `${s.room.name}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
	const share = async () => { setBusy(true); if (await attempt(async () => { await store(conn, await blob(), s.room.name, 'png') })) { toast(t('The poster is in the chat.')); onClose() } setBusy(false) }
	return <Modal wide title={t('Poster of the meeting')} onClose={onClose}><div class="rtv-poster"><canvas ref={c} role="img" aria-label={t('Poster of the meeting')} />
		<p>{t('Once around is the whole meeting. Every ring is a voice, every lamp a decision, task or question.')}</p>
		<div class="acts"><button class="rtv-btn" disabled={!ready} onClick={down}><Icon name="down" />{t('Download')}</button>{conn.member && <button class="rtv-btn go" disabled={!ready || busy} onClick={share}>{t('Share in the room')}</button>}</div></div></Modal>
}
