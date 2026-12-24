import { useEffect, useRef, useState } from 'preact/hooks'
import { asker, home, languages, prepare, useReading } from './lang'
import type { Call, Caption } from './media/call'
import { t } from './nc'
import type { RoomConn } from './room'
import type { State } from './types'
import { Icon } from './ui'
import type { Voice } from './voice'

export interface Pair { me: string, you: string, turn: 'me' | 'you' }
const KEY = 'roundtable.bridge'
export const loadPair = (): Pair => {
	let p: Partial<Pair> = {}
	try { p = JSON.parse(localStorage.getItem(KEY) ?? '{}') } catch { /* begin anew */ }
	const me = p.me || home()
	return { me, you: p.you && p.you !== me ? p.you : me === 'en' ? 'de' : 'en', turn: 'me' }
}

/** Letters fly from the one who speaks through the ring to the one who listens, and change their colour on the way. */
function Flow({ call, turn }: { call: Call, turn: 'me' | 'you' }) {
	const box = useRef<HTMLCanvasElement>(null), last = useRef(''), fly = useRef<{ c: string, x: number, t: number, s: number, up: boolean, w: number }[]>([]), raf = useRef(0)
	useEffect(() => () => cancelAnimationFrame(raf.current), [])
	useEffect(() => {
		const c = [...call.captions].reverse().find((x) => x.sid === call.conn.sid), key = c ? c.n + c.body : ''
		if (!c || key === last.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return
		last.current = key
		const el = box.current!, g = el.getContext('2d')!, w = el.width = el.clientWidth, h = el.height = el.clientHeight
		for (const l of [...c.body.replace(/\s+/g, '').slice(-16)]) fly.current.push({ c: l, x: (Math.random() - 0.5) * w * 0.7, t: -Math.random() * 0.55, s: 15 + Math.random() * 17, up: turn === 'me', w: Math.random() * 6 })
		fly.current = fly.current.slice(-90)
		if (raf.current) return
		let was = performance.now()
		const draw = (now: number) => {
			const dt = Math.min(0.05, (now - was) / 1000); was = now
			g.clearRect(0, 0, w, h); g.textAlign = 'center'
			fly.current = fly.current.filter((p) => (p.t += dt / 1.7) < 1)
			for (const p of fly.current) {
				if (p.t < 0) continue
				const e = p.t * p.t * (3 - 2 * p.t), k = Math.abs(2 * e - 1), y = (p.up ? 1 - e : e) * h
				g.globalAlpha = Math.min(1, p.t * 6, (1 - p.t) * 5)
				g.fillStyle = e < 0.5 ? '#ffc65c' : '#5fe6cd'; g.shadowColor = g.fillStyle; g.shadowBlur = 12
				g.font = `700 ${p.s * (0.65 + 0.35 * k)}px Bricolage, sans-serif`
				g.fillText(p.c, w / 2 + p.x * (0.1 + 0.9 * k * k) + Math.sin(p.t * 7 + p.w) * 9 * k, y)
			}
			raf.current = fly.current.length ? requestAnimationFrame(draw) : 0
			if (!raf.current) g.clearRect(0, 0, w, h)
		}
		raf.current = requestAnimationFrame(draw)
	})
	return <canvas ref={box} class="flow" aria-hidden="true" />
}

/** Two people, two languages, one telephone between them on the table. Each speaks into their half and hears the other in their own language. */
export function Babel({ call, conn, s, voice, pair, setPair, close, facing, setFacing }: { call: Call, conn: RoomConn, s: State, voice: Voice, pair: Pair, setPair: (p: Pair) => void, close: () => void, facing: boolean, setFacing: (v: boolean) => void }) {
	const lines = call.captions.map((c) => ({ ...c, key: c.sid + ':' + c.n })), ask = asker(conn, s.speech)
	const read = { me: useReading(lines, pair.me, ask, s.speech.ai), you: useReading(lines, pair.you, ask, s.speech.ai) }
	const names = new Map(conn.sessions.map((x) => [x.sid, x.name])), change = (p: Pair) => { try { localStorage.setItem(KEY, JSON.stringify(p)) } catch { /* private window */ } if (p.me !== pair.me || p.you !== pair.you) { prepare(p.me, p.you).catch(() => {}); prepare(p.you, p.me).catch(() => {}) } setPair(p) }
	useEffect(() => { call.tongue = pair[pair.turn] }, [pair.turn, pair.me, pair.you])
	useEffect(() => () => { call.tongue = '' }, [])
	useEffect(() => { const f = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }; addEventListener('keydown', f, true); return () => removeEventListener('keydown', f, true) }, [])
	const half = (side: 'me' | 'you') => {
		const lang = pair[side], mine = pair.turn === side, other = side === 'me' ? 'you' : 'me'
		const text = (c: Caption & { key: string }) => (c.lang === lang ? c.body : read[side](c))
		const shown = lines.filter((c) => c.body).slice(-3)
		return <section class={`half ${side}${mine ? ' turn' : ''}${facing && side === 'you' ? ' flipped' : ''}`} lang={lang}>
			<header><select aria-label={side === 'me' ? t('My language') : t('The language of the other person')} value={lang} onChange={(e) => { const v = e.currentTarget.value; change(v === pair[other] ? { ...pair, [side]: v, [other]: lang } : { ...pair, [side]: v }) }}>{languages().map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select>
				{!voice.possible(lang) && <small>{t('No voice for this language, only text')}</small>}</header>
			<div class="says" aria-live={side === 'me' ? 'polite' : 'off'}>{shown.map((c, i) => { const x = text(c); return <p key={c.key} dir="auto" class={(c.lang === lang ? 'own' : 'new') + (i === shown.length - 1 ? ' last' : '')}>{c.sid !== conn.sid && <b>{names.get(c.sid)}</b>}{x || '…'}</p> })}</div>
			<button class="say" data-voice={mine ? conn.sid : undefined} aria-pressed={mine} onClick={() => { if (!call.mic?.enabled) call.setMic(true); if (voice.mute) voice.start(pair[other]); change({ ...pair, turn: side }) }}><i /><Icon name={mine && voice.speaks ? 'ear' : 'mic'} /><span>{mine ? voice.speaks ? t('Being read aloud') : t('Speak now') : t('Tap to speak')}</span></button>
		</section>
	}
	return <div class="rtv-babel" role="dialog" aria-label={t('Bridge of languages')}>
		{half('you')}
		<div class="river"><button class="rtv-ib" aria-label={t('Turn the upper half round')} title={t('Turn the upper half round')} aria-pressed={facing} onClick={() => setFacing(!facing)}><Icon name="again" /></button><i class="ring" /><button class="rtv-ib" aria-label={t('Close')} title={t('Close')} onClick={close}><Icon name="x" /></button></div>
		{half('me')}
		<Flow call={call} turn={pair.turn} />
		{!call.writeMe && <p class="mute" role="alert">{t('You left your voice out, so nothing can be translated.')} <button class="rtv-btn s" onClick={() => { call.writeMe = true; conn.emit() }}>{t('Write my voice down')}</button></p>}
		{voice.mute && call.writeMe && <p class="mute" role="alert">{t('The voice is silent. Turn up the volume and tap a half once more.')}</p>}
	</div>
}
