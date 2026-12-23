import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { still, surface } from './gl'
import { balls, LIQUID, MAX, step, type Drop } from './liquid'
import { pack } from './logic'
import { n, t } from './nc'
import type { Stance } from './types'

export interface BubblePoint { id: number, title: string, minutes: number, state: string, stances?: Stance[], mine?: string }
const PAD = 26

/**
 * The agenda as liquid: every point is a drop, its size is its minutes, every person a bead around it.
 * Who agrees melts in. When all have, the drop evaporates and the meeting really gets shorter.
 */
export function Bubbles({ points, members, height, onPick, picked, compact }: { points: BubblePoint[], members?: { id: string, name: string }[], height: number, onPick?: (id: number) => void, picked?: number, compact?: boolean }) {
	const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null)
	const [w, setW] = useState(0), [flat, setFlat] = useState(false)
	const before = useRef<Map<number, string>>(new Map())
	const [going, setGoing] = useState<number[]>([])
	const drops = useRef<Map<number, Drop>>(new Map()), mouse = useRef<{ x: number, y: number } | null>(null), skin = useRef<ReturnType<typeof surface>>(null)
	useEffect(() => {
		const o = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)))
		o.observe(box.current!)
		return () => o.disconnect()
	}, [])
	useEffect(() => {
		const data = new Float32Array(MAX * 4)
		skin.current = surface(canvas.current!, LIQUID, ({ gl, u, w, dt, time }) => {
			const all = [...drops.current.values()]
			step(all, dt, time, mouse.current, still())
			for (const d of all) { const el = box.current?.querySelector<HTMLElement>(`[data-drop="${d.id}"]`); if (el) el.style.transform = `translate(${(d.x - d.tr).toFixed(1)}px, ${(d.y - d.tr).toFixed(1)}px)` }
			gl.uniform1i(u('count'), balls(all, data, PAD)); gl.uniform4fv(u('b'), data)
			gl.uniform2f(u('eye'), mouse.current ? mouse.current.x + PAD : w * 0.3, mouse.current ? mouse.current.y + PAD - 60 : -40)
		})
		setFlat(!skin.current)
		return () => skin.current?.stop()
	}, [])
	useEffect(() => {
		const melted = points.filter((p) => p.state === 'settled' && before.current.get(p.id) === 'open').map((p) => p.id)
		before.current = new Map(points.map((p) => [p.id, p.state]))
		if (!melted.length) return
		setGoing((g) => [...g, ...melted])
		setTimeout(() => setGoing((g) => g.filter((x) => !melted.includes(x))), 2300)
	}, [points])
	const shown = points.filter((p) => p.state === 'open' || p.state === 'active' || going.includes(p.id))
	const room = members?.length ? 20 : 4 // the beads need air at the edge
	const at = w ? pack(shown.map((p) => p.minutes), w - room * 2, height - room * 2, compact ? 26 : 38).map((b) => ({ ...b, x: b.x + room, y: b.y + room })) : []
	useLayoutEffect(() => {
		if (!w) return
		const old = drops.current, now = new Map<number, Drop>()
		shown.forEach((p, i) => {
			const b = at[i], had = old.get(p.id), who = (members ?? []).slice(0, 9)
			const d: Drop = had ?? { id: p.id, x: b.x, y: height + b.r, r: b.r * 0.3, vx: 0, vy: 0, tx: 0, ty: 0, tr: 0, mood: 0, toMood: 0, beads: [], gone: -1, ph: (p.id * 2.39) % 6.28 }
			const say = p.stances?.filter((x) => x.stance) ?? [], ok = say.filter((x) => x.stance === 'ok').length, talk = say.filter((x) => x.stance === 'talk').length
			if (going.includes(p.id)) { if (d.gone < 0) d.gone = 0; d.toMood = 1 }
			else { d.tx = b.x; d.ty = b.y; d.tr = b.r; d.toMood = members?.length ? (talk ? -0.55 : ok / members.length * 0.9) : p.mine === 'talk' ? -0.55 : p.mine ? 0.6 : 0 }
			d.beads = who.map((m, k) => { const s = p.stances?.find((x) => x.id === m.id)?.stance ?? '', was = d.beads.find((x) => x.id === m.id); return was ? { ...was, stance: s } : { id: m.id, stance: s, a: k * 6.283 / who.length + d.ph, in: s === 'ok' ? 1 : 0 } })
			now.set(p.id, d)
		})
		drops.current = now; skin.current?.wake()
	})
	const move = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); mouse.current = { x: e.clientX - r.left, y: e.clientY - r.top } }
	return <div class={'rtv-bubbles' + (compact ? ' compact' : '') + (flat ? ' flat' : '')} ref={box} style={{ height: height + 'px' }} onPointerMove={move} onPointerLeave={() => { mouse.current = null }}>
		<canvas ref={canvas} aria-hidden="true" />
		{at.map((b, i) => {
			const p = shown[i], gone = going.includes(p.id)
			const say = members?.length ? ', ' + t('{a} of {b} agree', { a: p.stances?.filter((x) => x.stance === 'ok').length ?? 0, b: members.length }) : ''
			return <button key={p.id} type="button" data-drop={p.id} class={`rtv-b${gone ? ' gone' : ''}${picked === p.id ? ' on' : ''}${p.mine ? ' ' + p.mine : ''}`} aria-label={`${p.title}, ${n('%n minute', '%n minutes', p.minutes)}${say}`} aria-pressed={picked === p.id} disabled={!onPick}
				style={{ width: `${b.r * 2}px`, height: `${b.r * 2}px`, ...(flat || !drops.current.has(p.id) ? { transform: `translate(${b.x - b.r}px, ${b.y - b.r}px)` } : {}), '--fs': `${Math.max(11, Math.min(21, b.r / 4.1))}px` } as any} onClick={() => onPick?.(p.id)}>
				<span class="drop"><b>{p.title}</b><em>{t('{n} min', { n: p.minutes })}</em></span>
			</button>
		})}
	</div>
}
