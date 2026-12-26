import { useRef, useState } from 'preact/hooks'
import { asset, t } from './nc'
import type { RoomConn } from './room'
import type { Message } from './types'
import { Avatar, Icon, attempt } from './ui'

/** Seals of wax: what one often says, pressed into the conversation with one touch. The signs are the same as on the server. */
export const SEALS: [string, string, () => string][] = [
	['agreed', '🤝', () => t('Agreed')], ['done', '✅', () => t('Done')], ['thanks', '❤️', () => t('Thank you')], ['great', '👑', () => t('Splendid')],
	['star', '⭐', () => t('Congratulations')], ['cheers', '🍻', () => t('Cheers')], ['moment', '⏳', () => t('One moment')], ['coming', '🐎', () => t('On my way')],
	['question', '❓', () => t('I have a question')], ['against', '🛡️', () => t('Not with me')], ['morning', '☀️', () => t('Good morning')], ['night', '🌙', () => t('Good night')]]

export function SealCard({ m, conn }: { m: Message, conn: RoomConn }) {
	const x = SEALS.find((s) => s[0] === m.meta.seal), [fresh] = useState(() => conn.now() - m.at < 12)
	if (!x) return <div class="txt large">{m.body}</div>
	return <figure class={'rtv-waxed' + (fresh ? ' press' : '')}><img src={asset(`img/seals/${x[0]}.webp`)} width="132" height="132" alt="" decoding="async" /><figcaption>{x[2]()}</figcaption></figure>
}

interface Item { id: number, text: string, by: string }
/** A list everybody ticks off together. */
export function ListCard({ m, conn, changed }: { m: Message, conn: RoomConn, changed?: () => void }) {
	const s = conn.state!, items = m.meta.list.items as Item[], ticks = m.ticks ?? {}, done = items.filter((i) => ticks[i.id]).length, line = useRef<Promise<unknown>>(Promise.resolve()), [more, setMore] = useState(''), [busy, setBusy] = useState(false)
	const live = conn.member && m.id > 0, name = (id: string) => (id === s.me.id ? t('You') : s.members.find((x) => x.id === id)?.name ?? t('Somebody'))
	const turn = (i: Item) => {
		const on = !ticks[i.id]
		const was = ticks[i.id], put = (who?: string) => conn.touch(m.id, (x) => { const now = { ...x.ticks }; if (who) now[i.id] = who; else delete now[i.id]; return { ...x, ticks: now } })
		put(on ? s.me.id : undefined)
		line.current = line.current.then(() => attempt(async () => { try { await conn.act('PUT', `/messages/${m.id}/list/${i.id}`, { on }) } catch (e) { put(was); throw e } finally { changed?.() } }))
	}
	const add = async (e: Event) => { e.preventDefault(); const text = more.trim(); if (!text || busy) return; setBusy(true); if (await attempt(() => conn.act('POST', `/messages/${m.id}/list`, { text }))) { setMore(''); changed?.() } setBusy(false) }
	return <div class={'rtv-tick' + (items.length && done === items.length ? ' all' : '')}>
		<div class="hd"><Icon name="list" /><strong dir="auto">{m.body}</strong><span class="n" aria-label={t('{n} of {all} done', { n: done, all: items.length })}>{done}/{items.length}</span></div>
		<div class="bar" aria-hidden="true"><i style={{ transform: `scaleX(${items.length ? done / items.length : 0})` }} /></div>
		<ul>{items.map((i) => <li key={i.id} class={ticks[i.id] ? 'on' : ''}><button type="button" role="checkbox" aria-checked={!!ticks[i.id]} disabled={!live} onClick={() => turn(i)}><i class="box"><Icon name="check" /></i><span dir="auto">{i.text}</span>{ticks[i.id] && <em title={t('Done by {name}', { name: name(ticks[i.id]) })}><Avatar id={ticks[i.id]} name={name(ticks[i.id])} size={22} /></em>}</button>
			{live && (i.by === s.me.id || m.actor === s.me.id || (conn.moderator && s.room.kind !== 'direct')) && <button type="button" class="out" aria-label={t('Take “{name}” off the list', { name: i.text })} title={t('Take off the list')} onClick={() => attempt(() => conn.act('DELETE', `/messages/${m.id}/list/${i.id}`).finally(() => changed?.()))}><Icon name="x" /></button>}</li>)}</ul>
		{live && items.length < 60 && <form onSubmit={add}><Icon name="plus" /><input value={more} maxLength={200} dir="auto" placeholder={t('Something is missing?')} aria-label={t('Add to the list')} onInput={(e) => setMore(e.currentTarget.value)} />{more.trim() && <button class="rtv-btn s" disabled={busy}>{t('Add')}</button>}</form>}
	</div>
}
