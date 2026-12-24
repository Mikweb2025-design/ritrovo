import { useEffect, useState } from 'preact/hooks'
import { home, mine } from './lang'
import { t } from './nc'
import type { RoomConn } from './room'
import { Icon } from './ui'

/** The old runes, for the first letter of the word. */
const RUNES: Record<string, string> = { a: 'M9 3v26M9 5l9 7M9 13l9 7', b: 'M8 3v26M8 3l10 6-10 7 10 6-10 7', c: 'M17 7 8 16l9 9', d: 'M6 5v22M18 5v22M6 5l12 22M18 5 6 27', e: 'M6 29V4l6 7 6-7v25', f: 'M8 3v26M8 12l10-8M8 20l10-8', g: 'M5 5l14 22M19 5 5 27', h: 'M6 3v26M18 3v26M6 12l12 8', i: 'M12 3v26', j: 'M12 4 6 10l6 6M12 28l6-6-6-6', k: 'M17 7 8 16l9 9', l: 'M8 3v26M8 3l10 9', m: 'M6 29V3l12 11M18 29V3L6 14', n: 'M12 3v26M6 12l12 8', o: 'M5 28 17 14l-5-9-5 9 12 14', p: 'M18 3l-4 6-6-6v26l6-6 4 6', r: 'M8 29V3l10 7-10 6 10 13', s: 'M17 3 8 11l9 8-9 10', t: 'M12 3v26M12 3l-7 8M12 3l7 8', u: 'M6 29V4l12 8v17', v: 'M8 3v26M8 3l9 7-9 7', w: 'M8 3v26M8 3l9 7-9 7', x: 'M12 29V13M12 13V3M12 13 5 5M12 13l7-8', z: 'M12 29V13M12 13V3M12 13 5 5M12 13l7-8' }

export interface Asked { word: string, body: string }
/** The word under the finger, without its commas. */
export const wordAt = (e: MouseEvent): string => ((e.target as Element).closest?.('i')?.textContent ?? '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')

/** A word nobody dares to ask about: touched in the captions, it is explained to this one person alone. */
export function Rune({ conn, ask, close }: { conn: RoomConn, ask: Asked, close: () => void }) {
	const [text, setText] = useState(''), [bad, setBad] = useState(false)
	useEffect(() => {
		let on = true; setText(''); setBad(false)
		conn.api('POST', '/explain', { ...ask, to: mine.read || home() }).then((x) => { if (on) setText(x.body) }, () => { if (on) setBad(true) })
		return () => { on = false }
	}, [ask.word, ask.body])
	useEffect(() => { if (!text) return; const i = window.setTimeout(close, 9000 + text.length * 70); return () => clearTimeout(i) }, [text])
	const first = ask.word.normalize('NFD').slice(0, 1).toLowerCase()
	return <section class={'rtv-rune' + (text ? ' lit' : '')} role="status">
		<svg viewBox="0 0 24 32" aria-hidden="true"><path key={ask.word} pathLength={1} d={RUNES[first] ?? RUNES.x} /></svg>
		<div><b dir="auto">{ask.word}</b><p dir="auto">{bad ? t('The AI gave no answer. Try again in a moment.') : text || t('The rune is being read …')}</p><small>{t('Only you see this.')}</small></div>
		<button class="rtv-ib" aria-label={t('Close')} onClick={close}><Icon name="x" /></button>
	</section>
}
