import { useEffect, useRef, useState } from 'preact/hooks'
import { cawSound } from './caw'
import { cuesOn } from './cues'
import { still } from './gl'
import { audio } from './media/devices'
import { asset, t } from './nc'
import { News, perch } from './raven'
import type { RoomConn } from './room'
import type { State } from './types'
import { Icon, attempt } from './ui'

const first = (name: string) => name.split(' ')[0]

/** At the table: whose raven sits here, one flying in with a letter, one flying off to call somebody. */
export function Ravens({ s, conn, chairs }: { s: State, conn: RoomConn, chairs: boolean }) {
	const list = s.call?.ravens ?? [], [open, setOpen] = useState(''), [fly, setFly] = useState<{ id: number, name: string, text: string, off: boolean } | null>(null), queue = useRef<NonNullable<typeof fly>[]>([]), seq = useRef(0)
	const upTo = useRef(s.lastId), rang = useRef(new Map(list.map((r) => [r.uid, r.rang])))
	const next = () => setFly(queue.current.shift() ?? null)
	const start = (x: NonNullable<typeof fly>) => { queue.current.push(x); setFly((f) => f ?? queue.current.shift()!) }
	const top = s.messages[s.messages.length - 1]?.id ?? 0
	useEffect(() => { for (const m of s.messages) if (m.id > upTo.current && m.meta?.raven && !m.deleted) start({ id: ++seq.current, name: m.name, text: m.body, off: false }); upTo.current = Math.max(upTo.current, top) }, [top])
	useEffect(() => { for (const r of list) { const was = rang.current.get(r.uid); if (was !== undefined && r.rang > was) start({ id: ++seq.current, name: r.name, text: '', off: true }) } rang.current = new Map(list.map((r) => [r.uid, r.rang])) }, [list.map((r) => r.uid + r.rang).join()])
	useEffect(() => { if (!fly) return; if (cuesOn()) cawSound(audio(), fly.off ? 0.07 : 0.13); const i = setTimeout(next, still() ? 7000 : fly.off ? 3600 : 10500); return () => clearTimeout(i) }, [fly?.id])
	const who = list.find((r) => r.uid === open)
	return <>
		{list.length > 0 && !chairs && <div class="rtv-perch">{list.slice(0, 5).map((r) => <button key={r.uid} class={fly?.off && fly.name === r.name ? 'off' : ''} aria-expanded={open === r.uid} aria-label={t('{name}’s raven is listening', { name: r.name })} title={t('{name}’s raven is listening', { name: r.name })} onClick={() => setOpen(open === r.uid ? '' : r.uid)}><img src={perch()} alt="" /><em>{first(r.name)}</em></button>)}{list.length > 5 && <span>+{list.length - 5}</span>}</div>}
		{who && !chairs && <div class="rtv-perchi" role="status"><p><b>{t('{name}’s raven is listening', { name: who.name })}</b> {t('It calls {name} when it hears their name, their topic or a word they chose.', { name: first(who.name) })}</p><div>{conn.moderator && <button class="rtv-btn s" onClick={() => { setOpen(''); void attempt(() => conn.act('POST', '/raven/out', { uid: who.uid })) }}>{t('Send it out')}</button>}<button class="rtv-btn s" onClick={() => setOpen('')}>{t('Close')}</button></div></div>}
		{fly && <div class={'rtv-flight' + (fly.off ? ' off' : '')} key={fly.id} role="status"><i class="bird" style={{ backgroundImage: `url("${asset('img/raven/fly.webp')}")` }} />{fly.off ? <p class="gone">{t('A raven flies to {name}', { name: first(fly.name) })}</p> : <blockquote onClick={next}><img src={asset('img/raven/perch2.webp')} alt="" /><small>{t('{name}’s raven says', { name: fly.name })}</small><p dir="auto">{fly.text}</p></blockquote>}</div>}
	</>
}

/** Back at the table: what it heard in the meantime. */
export function RavenHome({ s, conn }: { s: State, conn: RoomConn }) {
	const r = s.raven, [shut, setShut] = useState(false)
	if (!r || r.out || shut || !r.news.length) return null
	return <section class="rtv-ravenback"><header><img src={perch()} alt="" /><h3>{t('While you were away')}</h3><button class="rtv-ib" aria-label={t('Close')} onClick={() => { setShut(true); void conn.act('DELETE', '/raven').catch(() => {}) }}><Icon name="x" /></button></header><News r={r} /></section>
}
