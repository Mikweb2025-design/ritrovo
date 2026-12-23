import { useEffect, useRef, useState } from 'preact/hooks'
import type { Call } from './media/call'
import { t } from './nc'

const HOLD = 25_000
export const SIGNALS = { slow: { e: '🐢', name: () => t('Slower, please') }, lost: { e: '🧭', name: () => t('I lost the thread') }, loud: { e: '🔈', name: () => t('Hard to hear') }, on: { e: '⏩', name: () => t('We can move on') } } as const
export type Signal = keyof typeof SIGNALS

/** Quiet signs to whoever speaks. The room sees how many, not who; saying it aloud is what people do not dare to do. */
export function usePulse(call: Call, group: number) {
	const got = useRef(new Map<string, { v: Signal, at: number }>()), [, draw] = useState(0)
	const put = (from: string, v: Signal | '') => { if (v) got.current.set(from, { v, at: Date.now() }); else got.current.delete(from); draw((x) => x + 1) }
	useEffect(() => {
		const off = call.on('pu', (from, d) => { if (d.v === '' || (typeof d.v === 'string' && Object.hasOwn(SIGNALS, d.v))) put(from, d.v) })
		const i = setInterval(() => { let n = 0; for (const [k, x] of got.current) if (Date.now() - x.at > HOLD) { got.current.delete(k); n++ } if (n) draw((x) => x + 1) }, 1000)
		return () => { off(); clearInterval(i) }
	}, [call])
	useEffect(() => { got.current.clear() }, [group])
	const me = call.conn.sid, count = new Map<Signal, number>()
	got.current.forEach((x) => count.set(x.v, (count.get(x.v) ?? 0) + 1))
	return { mine: got.current.get(me)?.v, count: [...count].sort((a, b) => b[1] - a[1]), send: (v: Signal) => { const x = got.current.get(me)?.v === v ? '' : v; put(me, x); call.transport?.send({ k: 'pu', v: x }) } }
}

export const PulseBar = ({ p }: { p: ReturnType<typeof usePulse> }) => p.count.length ? <div class="rtv-pulse" role="status">{p.count.map(([v, n]) => <span key={v} style={{ '--n': Math.min(5, n) } as any}><em>{SIGNALS[v].e}</em><b>{n}</b>{SIGNALS[v].name()}</span>)}</div> : null
export const PulseAsk = ({ p, done }: { p: ReturnType<typeof usePulse>, done: () => void }) => <div class="quiet"><small>{t('A quiet sign, shown without your name')}</small><div>{(Object.keys(SIGNALS) as Signal[]).map((v) => <button key={v} aria-pressed={p.mine === v} onClick={() => { p.send(v); done() }}><em>{SIGNALS[v].e}</em>{SIGNALS[v].name()}</button>)}</div></div>
