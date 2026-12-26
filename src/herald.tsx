import { useEffect, useState } from 'preact/hooks'
import { asset, n, t, when } from './nc'
import type { RoomConn } from './room'
import type { State } from './types'
import { Avatar, Icon, Modal, attempt, toast, useCalm } from './ui'

interface One { who: string, name: string, out: boolean, mail: boolean, tasks: number, refused: string[], more: boolean, post: '' | 'wait' | 'going' | 'sent' | 'failed' | 'none', sentAt: number, seenAt: number, doneAt: number, remark: string, link: string }
interface View { callId: number, at: number, writing: boolean, loose: number, people: One[] }

/** Whom the herald rides to, and what they bring back. */
export function Herald({ conn, s, onClose }: { conn: RoomConn, s: State, onClose: () => void }) {
	const [x, setX] = useState<View | null>(null), [none, setNone] = useState(false), [off, setOff] = useState<string[]>([]), [busy, setBusy] = useState(false)
	const load = () => conn.api('GET', '/herald').then((r: { scroll: View | null }) => { setX(r.scroll); setNone(!r.scroll) })
	useCalm(() => { void attempt(load) }, [], s.room.rev)
	const rest = (x?.people ?? []).filter((p) => !p.doneAt || p.more), to = rest.filter((p) => !off.includes(p.who)), sent = (x?.people ?? []).filter((p) => p.post), done = sent.filter((p) => p.doneAt)
	const go = async () => { setBusy(true); await attempt(async () => { const r = await conn.api('POST', '/herald', { to: to.map((p) => p.who) }); await load(); toast(r.unsent ? n('%n scroll could not be mailed. Copy the link and send it yourself.', '%n scrolls could not be mailed. Copy the links and send them yourself.', r.unsent) : t('The herald is on the way.')) }); setBusy(false) }
	const state = (p: One) => p.more ? t('has sealed it before the last tasks came') : p.doneAt ? t('has sealed it, {when}', { when: when(p.doneAt) }) : p.seenAt ? t('has read it, not sealed yet') : p.post === 'sent' ? t('is on the way to them') : p.post === 'wait' || p.post === 'going' ? t('leaves in a moment') : p.post === 'failed' ? t('The mail could not be sent.') : p.post === 'none' || !p.mail ? (p.out ? t('no mail address') : t('no mail address; they find it here in the room')) : p.tasks ? n('%n promise', '%n promises', p.tasks) : t('only the decisions')
	return <Modal title={t('Send the herald')} onClose={onClose}><div class="rtv-herald" style={{ '--roll': `url(${asset('img/hall/roll.webp')})`, '--skin': `url(${asset('img/hall/skin.webp')})` } as any}>
		<div class="lead"><i /><p>{t('Everybody gets a scroll of their own: what was decided, what they promised, and a seal to say that they have read it. No account needed.')}</p></div>
		{none && <p class="none">{t('There has been no meeting here yet.')}</p>}
		{sent.length > 0 && <p class="sum" role="status"><b>{t('{a} of {b}', { a: done.length, b: sent.length })}</b> {t('have sealed it')}<span><i style={{ width: `${done.length / sent.length * 100}%` }} /></span></p>}
		<ul>{x?.people.map((p) => <li key={p.who} class={p.doneAt ? 'done' : p.post === 'failed' ? 'bad' : ''}><label>
			{p.doneAt && !p.more ? <i class="ok"><Icon name="check" /></i> : <input type="checkbox" checked={!off.includes(p.who)} onChange={() => setOff(off.includes(p.who) ? off.filter((w) => w !== p.who) : [...off, p.who])} />}
			<Avatar id={p.out ? '' : p.who} name={p.name} size={36} /><span><b dir="auto">{p.name}</b><small>{p.out && t('Guest') + ' · '}{state(p)}</small></span></label>
			{p.link && !p.doneAt && <button class="rtv-ib" title={t('Copy the link')} aria-label={t('Copy the link for {name}', { name: p.name })} onClick={() => attempt(async () => { await navigator.clipboard.writeText(p.link); toast(t('Link copied. It is only for {name}.', { name: p.name })) })}><Icon name="link" /></button>}
			{p.refused.map((r, i) => <p class="no" key={i} dir="auto"><b>{t('cannot do:')}</b> {r}</p>)}{p.remark && <blockquote dir="auto">{p.remark}</blockquote>}</li>)}</ul>
		{!!x?.loose && <p class="hint">{n('%n task belongs to nobody yet. It stands in every scroll.', '%n tasks belong to nobody yet. They stand in every scroll.', x.loose)}</p>}
		{x?.writing && <p class="hint" role="status">{t('The meeting notes are still being written. The herald waits for them.')}</p>}
		{rest.length > 0 && <footer><button class="rtv-btn go" disabled={busy || !to.length || x!.writing} onClick={go}><Icon name="mail" />{sent.length ? n('Send it to %n person again', 'Send it to %n people again', to.length) : n('Send to %n person', 'Send to %n people', to.length)}</button></footer>}
	</div></Modal>
}
