import { useEffect, useRef, useState } from 'preact/hooks'
import { asset, n, t, when } from './nc'
import { Rich } from './rich'
import type { RoomConn } from './room'
import type { Coin, Message } from './types'
import { Avatar, Icon, Later } from './ui'

export interface WellMeta { due: number, moment: number, came?: boolean, by?: string }
/** How many lie nearest to what came true. */
export const nearest = (coins: Coin[], came: boolean) => { const off = (c: Coin) => Math.abs((c.pct ?? 50) - (came ? 100 : 0)), best = Math.min(...coins.map(off)); return coins.filter((c) => off(c) === best && best < 50) }

/** A well in the conversation: what is asked, who has thrown a coin, and when they rise. */
export function WellCard({ m, conn, names, changed }: { m: Message, conn: RoomConn, names: string[], changed?: () => void }) {
	const [open, setOpen] = useState(false), w = m.meta.well as WellMeta, coins = m.coins ?? [], me = conn.state!.me.id, thrown = coins.some((c) => c.id === me), told = !m.wants && w.came !== undefined, ripe = !told && w.due <= conn.now()
	const [, look] = useState(0), left = told || ripe ? 0 : w.due - conn.now() // the day may come while the chat is open
	useEffect(() => { if (!left || left > 86400) return; const i = window.setTimeout(() => look((x) => x + 1), left * 1000 + 500); return () => clearTimeout(i) }, [w.due, !left])
	const best = told ? nearest(coins, w.came!) : []
	return <div class={'rtv-well' + (told ? ' told' : ripe ? ' ripe' : thrown ? '' : ' wait')} style={{ '--well': `url(${asset('img/hall/well.webp')})` } as any}>
		<button class="eye" aria-label={t('Look into the well')} onClick={() => setOpen(true)} disabled={m.id < 0}><i /></button>
		<div class="in"><small>{told ? (w.came ? t('It came true') : t('It did not come true')) : ripe ? t('Did it come true?') : t('Will it come true?')}</small><div class="txt" dir="auto"><Rich text={m.body} names={names} /></div>
			<p class="who">{(told && best.length ? best : coins).slice(0, 7).map((c) => <Avatar key={c.id} id={c.id} name={c.name} size={22} />)}<span>{told ? (best.length ? t('{names} felt it best', { names: best.slice(0, 3).map((c) => (c.id === me ? t('You') : c.name)).join(', ') }) : t('Nobody saw it coming')) : coins.length ? n('%n coin in the well', '%n coins in the well', coins.length) : t('No coin in the well yet')}</span></p>
			<footer>{!told && <small>{ripe ? t('The day has come.') : t('The coins rise: {date}', { date: when(w.due) })}</small>}<button class={'rtv-btn s' + (told || (thrown && !ripe) ? '' : ' go')} onClick={() => setOpen(true)} disabled={m.id < 0}>{told ? t('What everybody thought') : ripe ? t('Let them rise') : thrown ? t('My coin') : t('Throw a coin')}</button></footer></div>
		{open && <Later get={() => import('./well').then((x) => x.Well)} m={m} conn={conn} changed={changed} close={() => setOpen(false)} />}
	</div>
}
/** Wells that are still waiting, next to the decisions. */
export function Wells({ conn }: { conn: RoomConn }) {
	const [open, setOpen] = useState(0), l = conn.state!.wells ?? [], last = useRef<Message | null>(null), now = l.find((x) => x.id === open) ?? conn.state!.messages.find((x) => x.id === open); if (now) last.current = now
	const m = open ? now ?? last.current : null
	if (!l.length && !m) return null
	return <div class="rtv-wells"><h4>{t('In the well')}</h4>{l.map((x) => <button key={x.id} class={x.meta.well.due <= conn.now() ? 'ripe' : ''} onClick={() => setOpen(x.id)}><Icon name="well" /><span dir="auto">{x.body}</span><small>{x.meta.well.due <= conn.now() ? t('The day has come.') : when(x.meta.well.due)}</small></button>)}
		{m && <Later get={() => import('./well').then((x) => x.Well)} m={m} conn={conn} close={() => setOpen(0)} />}</div>
}
