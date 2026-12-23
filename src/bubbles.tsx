import { useEffect, useRef, useState } from 'preact/hooks'
import { pack } from './logic'
import { n, t } from './nc'
import type { Stance } from './types'

export interface BubblePoint { id: number, title: string, minutes: number, state: string, stances?: Stance[], mine?: string }

/**
 * The agenda as liquid: every point is a drop, its size is its minutes.
 * When everybody agrees the drop evaporates and the meeting really gets shorter.
 */
export function Bubbles({ points, members, height, onPick, picked, compact }: { points: BubblePoint[], members?: { id: string, name: string }[], height: number, onPick?: (id: number) => void, picked?: number, compact?: boolean }) {
	const box = useRef<HTMLDivElement>(null)
	const [w, setW] = useState(0)
	const before = useRef<Map<number, string>>(new Map())
	const [going, setGoing] = useState<number[]>([])
	useEffect(() => {
		const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
		o.observe(box.current!)
		return () => o.disconnect()
	}, [])
	useEffect(() => {
		const melted = points.filter((p) => p.state === 'settled' && before.current.get(p.id) === 'open').map((p) => p.id)
		before.current = new Map(points.map((p) => [p.id, p.state]))
		if (!melted.length) return
		setGoing((g) => [...g, ...melted])
		setTimeout(() => setGoing((g) => g.filter((x) => !melted.includes(x))), 2300)
	}, [points])
	const shown = points.filter((p) => p.state === 'open' || p.state === 'active' || going.includes(p.id))
	const at = w ? pack(shown.map((p) => p.minutes), w, height, compact ? 26 : 38) : []
	return <div class={'rtv-bubbles' + (compact ? ' compact' : '')} ref={box} style={{ height: height + 'px' }}>
		{at.map((b, i) => {
			const p = shown[i]
			const gone = going.includes(p.id)
			const ring = members?.map((m) => p.stances?.find((s) => s.id === m.id)?.stance ?? '') ?? []
			const step = 360 / Math.max(1, ring.length)
			const conic = ring.length ? `conic-gradient(${ring.map((s, k) => `${s === 'ok' ? 'var(--sea)' : s === 'talk' ? 'var(--coral)' : 'var(--ring)'} ${k * step + (ring.length > 1 ? 3 : 0)}deg ${(k + 1) * step - (ring.length > 1 ? 3 : 0)}deg, transparent 0 ${(k + 1) * step + 3}deg`).join(',')})` : 'none'
			const label = `${p.title}, ${n('%n minute', '%n minutes', p.minutes)}`
			return <button key={p.id} type="button" class={`rtv-b${gone ? ' gone' : ''}${picked === p.id ? ' on' : ''}${p.mine ? ' ' + p.mine : ''}`} aria-label={label} aria-pressed={picked === p.id} disabled={!onPick}
				style={{ width: `${b.r * 2}px`, height: `${b.r * 2}px`, transform: `translate(${b.x - b.r}px, ${b.y - b.r}px)`, '--d': `${(p.id % 7) * -1.3}s`, '--fs': `${Math.max(11, Math.min(18, b.r / 4.2))}px` } as any} onClick={() => onPick?.(p.id)}>
				<span class="drop"><i class="ringy" style={{ background: conic }} /><b>{p.title}</b><em>{t('{n} min', { n: p.minutes })}</em></span>
				{gone && Array.from({ length: 14 }, (_, k) => <i class="mist" key={k} style={{ '--a': `${k * 25.7}deg`, '--l': `${b.r * (0.5 + (k % 4) * 0.22)}px`, '--t': `${(k % 5) * 0.09}s` } as any} />)}
			</button>
		})}
	</div>
}
