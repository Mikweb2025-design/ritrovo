import { useEffect, useState } from 'preact/hooks'
import { short } from './chat'
import { FileCard } from './files'
import { InstallLink } from './install'
import { Leave } from './leave'
import { Light, Snap, isPic } from './light'
import { Walls } from './chatmore'
import { boot, n, t } from './nc'
import { People, PeoplePicker } from './people'
import { PickPortrait, RoomPortrait, setPortrait } from './portrait'
import { canPush, pushState, setPush, type PushState } from './pwa'
import { call as api, type RoomConn } from './room'
import type { Level, Message, Person, State, Talk } from './types'
import { Icon, Modal, Switch, attempt, unsent } from './ui'

export function Group({ close, open, group, first = [] }: { close: () => void, open: (t: string) => void, group?: boolean, first?: Person[] }) {
	const [who, setWho] = useState<Person[]>(first), [name, setName] = useState(''), [face, setFace] = useState<{ b: Blob, src: string } | null>(null), [busy, setBusy] = useState(false)
	useEffect(() => () => { if (face) URL.revokeObjectURL(face.src) }, [face])
	const one = !group && who.length === 1 && !who[0].group && !who[0].mail && !name.trim()
	const start = async () => {
		setBusy(true)
		await attempt(async () => {
			const r = one ? await api('POST', '/chats/direct', { uid: who[0].id }) : await api('POST', '/rooms', { kind: 'space', chat: true, name: name.trim() || who.map((p) => p.name.split(' ')[0]).slice(0, 4).join(', ') || t('New group'), members: who.map((p) => p.id) })
			if (face && !one) await attempt(() => setPortrait(r.token, face.b))
			close(); open(r.token); unsent(r.unsent)
		})
		setBusy(false)
	}
	return <Modal title={group ? t('New group') : t('New conversation')} onClose={close}><form class="rtv-newchat" onSubmit={(e) => { e.preventDefault(); if (who.length || name.trim()) start() }}>
		{group && <PickPortrait src={face?.src ?? ''} set={(b) => setFace({ b, src: URL.createObjectURL(b) })} clear={() => setFace(null)} />}
		{group && <label class="f"><span>{t('Name of the group')}</span><input value={name} maxLength={200} placeholder={t('Summer party, for example')} autofocus onInput={(e) => setName(e.currentTarget.value)} /></label>}
		<div class="f"><span>{group ? t('Who is in it?') : t('With whom?')}</span><PeoplePicker mail value={who} set={setWho} />{group && <small>{t('For somebody without an account here, just write the mail address. The link in the mail is all they need.')}</small>}</div>
		{!group && (who.length > 1 || who.some((p) => p.group || p.mail) || name) && <label class="f"><span>{t('Name of the group (optional)')}</span><input value={name} maxLength={200} onInput={(e) => setName(e.currentTarget.value)} /></label>}
		<p class="none">{group ? t('Everybody in the group sees everything written in it. You can add more people later.') : one || !who.length ? t('One person makes a private conversation, several make a group. A group can meet at its round table at any time.') : t('Everybody in the group sees everything written in it.')}</p>
		<footer>{group ? <button type="button" class="rtv-btn" onClick={close}>{t('Cancel')}</button> : <button type="button" class="rtv-btn" onClick={() => attempt(async () => { const r = await api('POST', '/chats/direct', { uid: boot().uid }); close(); open(r.token) })}>{t('Notes to myself')}</button>}<button class="rtv-btn go" disabled={busy || (!who.length && !name.trim())}>{one ? t('Write') : t('Start the group')}</button></footer>
	</form></Modal>
}

export function Details({ conn, s, c, close, left, open }: { open: (t: string) => void, conn: RoomConn, s: State, c?: Talk, close: () => void, left: () => void }) {
	const [shared, setShared] = useState<{ files: Message[], links: { url: string, name: string, at: number, id: number }[] } | null>(null), [push, setPushed] = useState<PushState>('no'), [sure, setSure] = useState(false), [group, setGroup] = useState(false)
	// Only what was handed around changes this list, not every word.
	const handed = s.messages.filter((m) => m.kind === 'file' || m.body.includes('http')).map((m) => m.id + (m.deleted ? 'x' : '')).join()
	useEffect(() => { let on = true; conn.api('GET', '/shared').then((r) => { if (on) setShared({ ...r, files: r.files.filter((m: Message) => !m.meta?.voice) }) }).catch(() => { if (on) setShared({ files: [], links: [] }) }); return () => { on = false } }, [conn.token, handed])
	useEffect(() => { pushState().then(setPushed) }, [])
	const mine = (b: object) => attempt(async () => { await conn.act('PUT', '/mine', b); dispatchEvent(new Event('rtv-chats')) }), two = s.room.kind === 'direct'
	const [look, setLook] = useState(0), pics = (shared?.files ?? []).filter(isPic), docs = (shared?.files ?? []).filter((m) => !isPic(m))
	const levels: [Level, string][] = [['all', t('Every message')], ['mention', t('Only what concerns me')], ['none', t('Nothing')]]
	return <aside class="rtv-details" aria-label={t('Details')}><header><h3>{t('Details')}</h3><button class="rtv-ib" aria-label={t('Close')} onClick={close}><Icon name="x" /></button></header><div class="scroll">
		{!two && conn.moderator && <RoomPortrait token={conn.token} mark={s.room.picture} fresh={() => conn.refresh()} />}
		<button class="rtv-btn s seekit" onClick={() => { close(); dispatchEvent(new Event('rtv-find')) }}><Icon name="search" />{t('Search in this conversation')}</button>
		<label class="f"><span>{t('Tell me about')}</span><select value={s.me.notify} onChange={(e) => mine({ notify: e.currentTarget.value })}>{levels.map(([k, l]) => <option value={k} key={k}>{l}</option>)}</select></label>
		<Switch on={!!s.me.fav} set={(fav) => mine({ fav })} label={t('Favourite')} />
		{canPush() && push !== 'no' && <Switch on={push === 'on'} set={async (on) => setPushed(await setPush(on))} label={t('Notifications on this device')} hint={t('For all conversations, even when the app is closed.')} />}
		<Walls token={conn.token} />
		{conn.moderator && <label class="f"><span>{t('New messages disappear')}</span><select value={s.room.expire} onChange={(e) => attempt(() => conn.act('PUT', '', { expire: +e.currentTarget.value }))}>{([[0, t('never')], [86400, t('after a day')], [604800, t('after a week')], [2592000, t('after a month')]] as [number, string][]).map(([k, l]) => <option value={k} key={k}>{l}</option>)}</select></label>}
		{!two && <details open={s.members.length < 7}><summary>{n('%n person', '%n people', s.members.length + s.outside.length)}</summary><People conn={conn} s={s} /></details>}
		{pics.length > 0 && <details open><summary>{t('Photos and videos')} ({pics.length})</summary><div class="wall">{pics.slice(0, 60).map((m) => <Snap key={m.id} m={m} conn={conn} on={false} go={() => setLook(m.id)} />)}</div></details>}{look > 0 && <Light conn={conn} start={look} own={pics} close={() => setLook(0)} />}
		<details open><summary>{t('Files')} {shared ? `(${docs.length})` : ''}</summary>{shared && !docs.length && <p class="none">{t('No files yet.')}</p>}<div class="files">{docs.slice(0, 30).map((m) => <FileCard small key={m.id} m={m} conn={conn} />)}</div></details>
		<details open={!!shared?.links.length}><summary>{t('Links')} {shared ? `(${shared.links.length})` : ''}</summary><ul class="links">{shared?.links.slice(0, 40).map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.url.replace(/^https?:\/\/(www\.)?/, '')}</a><small>{l.name} · {short(l.at)}</small></li>)}</ul></details>
		<div class="acts"><InstallLink /><button class="rtv-btn s" onClick={() => attempt(async () => { await conn.api('PUT', '/mine', { hidden: true }); left() })}>{t('Hide until something new comes')}</button>
			{two && !c?.self && <button class="rtv-btn s" onClick={() => setGroup(true)}><Icon name="plus" />{t('New group with {name}', { name: c?.name ?? s.room.name })}</button>}
			{!two && <button class="rtv-btn bad s" onClick={() => setSure(true)}><Icon name="door" />{t('Leave the group')}</button>}</div>
		{sure && <Leave token={conn.token} name={s.room.name} me={s.me.id} close={() => setSure(false)} left={left} />}{group && <Group group first={s.members.filter((m) => m.id !== s.me.id).map((m) => ({ id: m.id, name: m.name }))} close={() => setGroup(false)} open={open} />}
		{c?.kind === 'direct' && c.status?.text && <p class="none">{c.status.icon} {c.status.text}</p>}
	</div></aside>
}

export { Leave, RoomPortrait }
