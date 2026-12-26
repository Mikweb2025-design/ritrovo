import { useEffect, useRef, useState } from 'preact/hooks'
import { asset, t, when } from './nc'
import { Rich } from './rich'
import { call as api, type RoomConn } from './room'
import { SEALS } from './sealed'
import type { Message, Talk } from './types'
import { Icon, Modal, attempt, focus } from './ui'

/** A list for everybody. Enter makes the next line, and several pasted lines become several things to do. */
export function ListForm({ conn, thread, first, close, done }: { conn: RoomConn, thread: number, first: string, close: () => void, done: () => void }) {
	const lines = first.split('\n').map((x) => x.replace(/^\s*[-•*]\s+/, '').trim()).filter(Boolean)
	const [title, setTitle] = useState(lines[0] ?? ''), [items, setItems] = useState(lines.length > 1 ? [...lines.slice(1), ''] : ['', '']), [busy, setBusy] = useState(false), box = useRef<HTMLDivElement>(null)
	const good = items.map((x) => x.trim()).filter(Boolean), line = (i: number) => box.current?.querySelectorAll<HTMLInputElement>('.o input')[i], at = (i: number) => { const e = line(i); if (e) e.focus(); else requestAnimationFrame(() => line(i)?.focus()) }
	const set = (i: number, v: string) => setItems((l) => { const n = l.map((x, k) => (k === i ? v : x)); return i === l.length - 1 && v && l.length < 60 ? [...n, ''] : n })
	const send = async () => { if (busy || !title.trim() || !good.length) return; setBusy(true); if (await attempt(() => conn.act('POST', '/list', { body: title.trim(), items: good, thread }))) done(); else setBusy(false) }
	return <Modal title={t('List for everybody')} onClose={close}><div class="rtv-askform" ref={box}>
		<label class="f"><span>{t('What is it for?')}</span><input ref={focus as any} value={title} maxLength={200} dir="auto" placeholder={t('For the summer party')} onInput={(e) => setTitle(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); at(0) } }} /></label>
		<div class="f"><span>{t('What is on it')}</span>{items.map((x, i) => <div class="o" key={i}><input value={x} maxLength={200} dir="auto" aria-label={t('Line {n}', { n: i + 1 })} onInput={(e) => set(i, e.currentTarget.value)}
			onPaste={(e) => { const l = (e.clipboardData?.getData('text') ?? '').split('\n').map((y) => y.replace(/^\s*(?:[-•*]|\d+[.)]|\[[ x]?\])\s+/i, '').trim()).filter(Boolean); if (l.length > 1) { e.preventDefault(); setItems((n) => [...n.slice(0, i), ...(n[i].trim() ? [n[i]] : []), ...l, ...n.slice(i + 1).filter((y) => y.trim())].concat('')) } }}
			onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (e.currentTarget.value.trim()) at(i + 1); else void send() } if (e.key === 'Backspace' && !e.currentTarget.value && items.length > 1) { e.preventDefault(); at(Math.max(0, i - 1)); setItems(items.filter((_, k) => k !== i)) } }} /></div>)}</div>
		<footer><button type="button" class="rtv-btn" onClick={close}>{t('Cancel')}</button><button type="button" class="rtv-btn go" onClick={send} disabled={busy || !title.trim() || !good.length}>{t('Send the list')}</button></footer></div></Modal>
}

export function SealPicker({ pick, close }: { pick: (k: string) => void, close: () => void }) {
	return <Modal title={t('Press a seal')} onClose={close}><div class="rtv-seals">{SEALS.map(([k, , name]) => <button type="button" key={k} onClick={() => pick(k)}><img src={asset(`img/seals/${k}.webp`)} width="104" height="104" alt="" /><span>{name()}</span></button>)}</div></Modal>
}

/** What a message said before. */
export function Was({ m, conn, names, close }: { m: Message, conn: RoomConn, names: string[], close: () => void }) {
	const [l, set] = useState<{ at: number, body: string }[] | null>(null)
	useEffect(() => { conn.api('GET', `/messages/${m.id}/was`).then(set).catch(() => set([])) }, [m.id, m.body])
	return <Modal title={t('What it said before')} onClose={close}>{!l ? <div class="rtv-wait" /> : <ol class="rtv-was">{l.map((x) => <li key={x.at}><small>{when(x.at)}</small><div dir="auto"><Rich text={x.body} names={names} /></div></li>)}<li class="now"><small>{t('Now')}</small><div dir="auto"><Rich text={m.body} names={names} /></div></li></ol>}</Modal>
}

/** Into which folder does this conversation go? */
export function Folder({ c, chats, close }: { c: Talk, chats: Talk[], close: () => void }) {
	const [name, setName] = useState(''), all = [...new Set(chats.map((x) => x.folder).filter(Boolean))].sort((a, b) => a!.localeCompare(b!)) as string[]
	const put = (folder: string) => attempt(async () => { await api('PUT', `/r/${c.token}/mine`, { folder }); dispatchEvent(new Event('rtv-chats')); close() })
	return <Modal title={t('Put it into a folder')} onClose={close}><form class="rtv-later" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void put(name.trim()) }}>
		{all.map((f) => <button type="button" key={f} aria-pressed={f === c.folder} onClick={() => put(f)}><b><Icon name="folder" /> {f}</b>{f === c.folder && <Icon name="check" />}</button>)}
		<label class="f"><span>{t('New folder')}</span><input value={name} maxLength={40} placeholder={t('Clients, for example')} ref={focus as any} onInput={(e) => setName(e.currentTarget.value)} /></label>
		<footer>{c.folder && <button type="button" class="rtv-btn" onClick={() => put('')}>{t('Take it out of the folder')}</button>}<button class="rtv-btn go" disabled={!name.trim()}>{t('Make it')}</button></footer></form></Modal>
}
