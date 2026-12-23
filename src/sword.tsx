import { useEffect, useRef, useState } from 'preact/hooks'
import type { Call } from './media/call'
import { nextUp } from './logic'
import { clock, t } from './nc'
import type { Session } from './types'
import { Avatar, Icon, toast } from './ui'

interface Held { to: string, n: number, at: number }
/**
 * One sword for the whole table: whoever holds it has the word and passes it on. Nobody is muted by it.
 * It lives in the browsers of this call; the holder repeats it for those who come later.
 */
export function useSword(call: Call, all: Session[], group: number) {
	const [held, set] = useState<Held | null>(null), now = useRef<Held | null>(null), last = useRef(0), people = useRef(all)
	people.current = all
	const me = call.conn.sid, put = (x: Held | null) => { now.current = x; set(x) }
	const tell = () => { const x = now.current; if (x) call.transport?.send({ k: 'sw', to: x.to, n: x.n, at: x.at }) }
	/** Higher numbers win, and they grow with the clock, so an old message never brings the sword back. */
	const give = (to: string) => {
		const n = last.current = Math.max(last.current + 1, Math.floor(call.conn.now() * 10)), at = call.conn.now()
		call.transport?.send({ k: 'sw', to, n, at }); put(to ? { to, n, at } : null)
	}
	useEffect(() => {
		const off = call.on('sw', (from, d) => {
			if (typeof d.to !== 'string' || !Number.isFinite(d.n) || !Number.isFinite(d.at) || d.n <= last.current || d.n > call.conn.now() * 10 + 600) return
			const x = now.current, gone = x && !people.current.some((p) => p.sid === x.to)
			if (x && x.to !== from && !gone && !call.leads(from)) return
			if (d.to && d.to !== me && !people.current.some((p) => p.sid === d.to)) return // not on the list yet; the holder says it again
			last.current = d.n
			put(d.to ? { to: d.to, n: d.n, at: Math.min(d.at, call.conn.now()) } : null)
			if (d.to === me && x?.to !== me) toast(t('The sword is with you. You have the word.'))
		})
		const i = setInterval(() => {
			const x = now.current
			if (!x) return
			if (x.to === me) tell()
			// Whoever leaves can not pass it on any more: the first of the others does it for them.
			else if (!people.current.some((p) => p.sid === x.to) && [...people.current].sort((a, b) => (a.sid < b.sid ? -1 : 1))[0]?.sid === me) give(nextUp(people.current, x.to, call.flow.talk)?.sid ?? '')
		}, 2500)
		return () => { off(); clearInterval(i) }
	}, [call])
	useEffect(() => { put(null) }, [group])
	const may = !!held && (held.to === me || call.leads(me)), next = held ? nextUp(all, held.to, call.flow.talk) : undefined
	return { held, may, next, give, start: () => give(me) }
}

/** Lies flat on the table, so it is drawn from above and pressed together the way the table is. */
export const Sword = ({ held, turn }: { held: boolean, turn: number }) => <div class={'lies' + (held ? ' held' : '')}><div class="turns" style={{ rotate: `${turn}deg` }}>
	{held && <i class="beam" />}
	<svg viewBox="0 0 80 400"><defs>
		<linearGradient id="rtv-s1"><stop stop-color="#8fa3c8" /><stop offset=".3" stop-color="#f6f9ff" /><stop offset=".495" stop-color="#c3cfe8" /><stop offset=".505" stop-color="#6f7fa6" /><stop offset=".8" stop-color="#dfe7f8" /><stop offset="1" stop-color="#7685aa" /></linearGradient>
		<linearGradient id="rtv-s2" x2="0" y2="1"><stop stop-color="#fff1bd" /><stop offset=".4" stop-color="#f2b53f" /><stop offset=".75" stop-color="#a3631a" /><stop offset="1" stop-color="#ffd777" /></linearGradient>
		<radialGradient id="rtv-s3" cx=".35" cy=".3"><stop stop-color="#ffd3da" /><stop offset=".35" stop-color="#ff4d68" /><stop offset="1" stop-color="#6d0b22" /></radialGradient></defs>
		<path d="M29 104h22l-2 236-9 52-9-52Z" fill="url(#rtv-s1)" /><path class="rune" d="M40 116v196M36 140l4 6 4-6M36 172h8M36 200l8 8M44 200l-8 8M36 236l4-6 4 6M36 262h8M36 288l4 6 4-6" />
		<path d="M34 40h12v52H34Z" fill="#4a2413" /><path d="M34 47l12 5M34 57l12 5M34 67l12 5M34 77l12 5" stroke="#e7b04a" stroke-width="2" />
		<path d="M4 88q8-4 15 3 21 7 42 0 7-7 15-3-1 14-14 14-22 8-44 0-13 0-14-14Z" fill="url(#rtv-s2)" /><circle cx="40" cy="26" r="16" fill="url(#rtv-s2)" /><circle cx="40" cy="26" r="8" fill="url(#rtv-s3)" /><circle cx="40" cy="97" r="5" fill="url(#rtv-s3)" />
	</svg></div></div>

const Blade = () => <svg class="blade" viewBox="0 0 40 200" aria-hidden="true"><circle cx="20" cy="10" r="7" /><path d="M17 17h6v30h-6ZM2 47q18 7 36 0v8q-18 6-36 0ZM14 58h12v112l-6 24-6-24Z" /></svg>

export function SwordBar({ x, all, call, now }: { x: ReturnType<typeof useSword>, all: Session[], call: Call, now: number }) {
	const h = x.held, p = h && all.find((s) => s.sid === h.to)
	if (!h || !p) return null
	const me = h.to === call.conn.sid
	return <div class={'rtv-swordbar' + (me ? ' me' : '')} role="status"><Blade /><Avatar id={p.actor} name={p.name} size={34} />
		<span><b>{me ? t('You have the word') : t('{name} has the word', { name: p.name })}</b><small>{clock(Math.max(0, now - h.at))}{x.next && ' · ' + t('Next: {name}', { name: x.next.sid === call.conn.sid ? t('You') : x.next.name })}</small></span>
		{!x.may && <button class="rtv-btn s" aria-pressed={!!call.conn.live.hand} onClick={() => call.hand(!call.conn.live.hand)}><Icon name="hand" />{call.conn.live.hand ? t('You are in line') : t('I am next')}</button>}
		{x.may && x.next && <button class="rtv-btn go s" onClick={() => { x.give(x.next!.sid); if (me && call.conn.live.hand) call.hand(false) }}>{t('Pass it on')}</button>}
		{x.may && <button class="rtv-ib" aria-label={t('Put the sword away')} title={t('Put the sword away')} onClick={() => x.give('')}><Icon name="x" /></button>}
	</div>
}
