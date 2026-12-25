import { useState } from 'preact/hooks'
import { enamel } from './logic'
import { url } from './nc'

const ENAMEL = ['#1d6354', '#a02437', '#3a4bb0']
/** A room as a small round table: its topics are the places, as wide as their minutes. */
export function Token({ points, hue, live, size = 58, pic }: { pic?: string, points: { minutes: number, state: string }[], hue: number, live?: boolean, size?: number }) {
	const [lost, setLost] = useState('')
	const open = points.filter((p) => p.state === 'open' || p.state === 'active'), sum = open.reduce((a, p) => a + p.minutes, 0)
	let at = 0
	const parts = open.flatMap((p, i) => { const a = at / sum * 360; at += p.minutes; const b = at / sum * 360; return open.length > 1 ? [`#e5b45f ${a}deg ${a + 5}deg`, `${ENAMEL[enamel(i, open.length)]} ${a + 5}deg ${b}deg`] : [`${ENAMEL[0]} 0deg 360deg`] })
	if (pic && pic !== lost) return <i class={`rtv-token pic${live ? ' live' : ''}`} style={{ '--s': size + 'px' } as any} aria-hidden="true"><img src={pic} alt="" loading="lazy" onError={() => setLost(pic)} /></i>
	return <i class={`rtv-token h${hue}${live ? ' live' : ''}`} style={{ '--s': size + 'px', ...(parts.length ? { '--top': `conic-gradient(${parts.join()})` } : {}) } as any} aria-hidden="true" />
}
/** Where the picture of a room or a group lies. */
export const portrait = (token: string, mark?: string) => (mark ? url(`/api/r/${token}/picture`) + `?v=${mark}` : '')
