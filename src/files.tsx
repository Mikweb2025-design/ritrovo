import { createPortal } from 'preact/compat'
import { useEffect, useRef, useState } from 'preact/hooks'
import { Travel } from './light'
import { inLine } from './line'
import { n, t, url, when } from './nc'
import { drawn, ending, kindOf as kindOfFile, readable } from './papers/kind'
import { bytes as size } from './parcels'
import { call as api, type RoomConn } from './room'
import type { Message } from './types'
import { Icon, Later, Modal, attempt, stale, toast } from './ui'
import { Viewer, save, viewable } from './viewer'

export function systemText(m: Message): string {
	const x = m.meta ?? {}, who = m.name
	switch (m.body) {
		case 'created': return t('{who} opened this room', { who })
		case 'call_started': return t('{who} started a call', { who })
		case 'call_ended': return n('Call ended after %n minute', 'Call ended after %n minutes', Math.max(1, Math.round((x.seconds ?? 0) / 60)))
		case 'settled': return t('“{title}” is settled. {n} minutes given back.', { title: x.title, n: x.minutes })
		case 'moved': return t('The meeting moved to {when}', { when: when(x.at) })
		case 'reshaped': return x.minutes < x.before ? t('The meeting now takes {n} instead of {b} minutes', { n: x.minutes, b: x.before }) : t('The meeting now takes {n} minutes', { n: x.minutes })
		case 'cancelled': return t('{who} called the meeting off. {n} minutes for everyone.', { who, n: x.minutes })
		case 'added': return t('{who} added {names}', { who, names: (x.names ?? []).join(', ') })
		case 'transcript_on': return t('{who} turned on the transcript', { who })
		case 'transcript_off': return t('{who} turned off the transcript', { who })
		case 'groups_on': return n('{who} split the call into %n group', '{who} split the call into %n groups', x.n).replace('{who}', who)
		case 'picture': return t('{who} changed the picture', { who })
		case 'left': return t('{who} left the room', { who })
	}
	return m.body
}

/** A document shows its first page. Drawn by the server where it can, otherwise by the browser, and only once it comes near. */
function Front({ m, conn, none }: { m: Message, conn: RoomConn, none: () => void }) {
	const [src, setSrc] = useState(conn.local.get(m.id) ?? ''), [own, setOwn] = useState(false), box = useRef<HTMLSpanElement>(null), k = kindOfFile(m)
	useEffect(() => {
		if (src) return
		let on = true
		// A server that has never drawn this file can take long; a small one is quicker drawn here.
		const light = readable(m) && (m.meta?.size ?? 0) < 4e6, self = () => { if (!on) return; light ? setOwn(true) : none() }
		const o = new IntersectionObserver((e) => {
			if (!e.some((x) => x.isIntersecting)) return
			o.disconnect()
			if (!drawn(k)) return self()
			// The tiny pictures some files carry inside are no use here.
			inLine(() => box.current, () => conn.fetch(`/files/${m.id}/preview`, AbortSignal.timeout(light ? 3000 : 15000)).then((r) => r.blob()), 'papers').then(async (b) => { const i = await createImageBitmap(b), w = i.width; i.close(); if (w < 300) throw new Error('small'); const u = conn.local.get(m.id) ?? URL.createObjectURL(b); conn.local.set(m.id, u); if (on) setSrc(u) }).catch(self)
		}, { root: box.current?.closest('.log, .scroll') ?? null, rootMargin: '500px' })
		o.observe(box.current!)
		return () => { on = false; o.disconnect() }
	}, [m.id])
	return <span class="front" ref={box}>{src ? <img src={src} alt="" /> : own ? <Later get={() => import('./papers/cover').then((c) => c.Cover)} lost={none} m={m} conn={conn} done={setSrc} fail={none} /> : null}</span>
}
export function FileCard({ m, conn, small }: { m: Message, conn: RoomConn, small?: boolean }) {
	const [open, setOpen] = useState(false), [bare, setBare] = useState(false), film = String(m.meta?.mime ?? '').startsWith('video/'), notes = m.meta?.minutes || m.meta?.transcript
	const read = readable(m), can = read || viewable(m), k = kindOfFile(m), front = !small && !notes && !bare && m.id > 0 && !!k && (read || drawn(k)), end = ending(m.body)
	const get = () => attempt(() => save(conn, m))
	return <><div class={'rtv-file' + (film ? ' film' : '') + (front ? ' doc' : '')}><button class="see" disabled={m.id < 0} onClick={() => (can ? setOpen(true) : get())} title={can ? t('Open') : t('Download')}>
		{front && <Front m={m} conn={conn} none={() => setBare(true)} />}
		{!notes && k && end ? <i class={'kind ' + k} aria-hidden="true">{end.slice(0, 4)}</i> : <Icon name={m.meta?.minutes ? 'list' : m.meta?.transcript ? 'quote' : film ? 'play' : 'doc'} />}
		<span class="nm"><b>{m.meta?.minutes ? t('Meeting notes') : m.meta?.transcript ? t('Transcript') : m.body}</b><small>{notes ? m.body : film && m.meta?.call ? `${t('Recording with transcript')} · ${size(m.meta?.size ?? 0)}` : size(m.meta?.size ?? 0)}</small></span></button>
		{m.id < 0 ? <Travel m={m} conn={conn} /> : <button class="rtv-ib" aria-label={t('Download')} title={t('Download')} onClick={get}><Icon name="down" /></button>}</div>
		{open && (read ? createPortal(<Later get={() => import('./reader').then((x) => x.Reader)} lost={() => { setOpen(false); toast(stale()) }} m={m} conn={conn} onClose={() => setOpen(false)} />, document.body) : <Viewer m={m} conn={conn} onClose={() => setOpen(false)} />)}</>
}

/** The own files, the last ones first. Several can go at once. */
export function FilePicker({ onPick, onClose }: { onPick: (ids: number[]) => void, onClose: () => void }) {
	const [path, setPath] = useState(''), [q, setQ] = useState('')
	const [items, setItems] = useState<any[] | null>(null), [some, setSome] = useState<Map<number, string>>(new Map())
	useEffect(() => { let on = true; setItems(null); setQ(''); api('GET', '/files?path=' + encodeURIComponent(path)).then((r) => on && setItems(r.items)).catch(() => on && setItems([])); return () => { on = false } }, [path])
	const turn = (f: any) => setSome((m) => { const x = new Map(m); x.has(f.id) ? x.delete(f.id) : x.size < 30 && x.set(f.id, f.name); return x })
	const list = (items ?? []).filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())), pic = (f: any) => /^(image|video)\//.test(f.mime ?? '') && f.mime !== 'image/svg+xml'
	return <Modal title={t('Share from Nextcloud')} onClose={onClose}>
		<div class="rtv-picker files">
			<div class="rtv-seg" role="tablist"><button role="tab" aria-selected={!path} onClick={() => setPath('')}>{t('Recent')}</button><button role="tab" aria-selected={!!path} onClick={() => setPath('/')}>{t('All files')}</button></div>
			<p class="path">{path.length > 1 && <><button class="rtv-ib" aria-label={t('Back')} onClick={() => setPath(path.replace(/\/[^/]+\/?$/, '') || '/')}><Icon name="back" /></button>{path}</>}</p>
			<input type="search" value={q} placeholder={t('Find a file')} aria-label={t('Find a file')} onInput={(e) => setQ(e.currentTarget.value)} />
			{!items ? <div class="rtv-wait" /> : list.length === 0 ? <p class="none">{q ? t('Nothing found.') : path ? t('This folder is empty.') : t('No files yet.')}</p> :
				<ul>{list.map((f) => <li key={f.id}><button disabled={!f.ok} aria-pressed={f.dir ? undefined : some.has(f.id)} onClick={() => (f.dir ? setPath((path === '/' ? '' : path) + '/' + f.name) : turn(f))}>{pic(f) ? <Peek id={f.id} film={f.mime.startsWith('video/')} /> : <Icon name={f.dir ? 'folder' : 'doc'} />}<span>{f.name}</span><small>{f.dir ? '' : f.ok ? size(f.size) : t('may not be shared')}</small>{!f.dir && f.ok && <i class="tick">{some.has(f.id) && <Icon name="check" />}</i>}</button></li>)}</ul>}
			<footer><button class="rtv-btn go" disabled={!some.size} onClick={() => onPick([...some.keys()])}>{some.size ? n('Share %n file', 'Share %n files', some.size) : t('Share')}</button></footer>
		</div>
	</Modal>
}
function Peek({ id, film }: { id: number, film: boolean }) {
	const [bad, setBad] = useState(false)
	return bad ? <Icon name={film ? 'play' : 'photo'} /> : <img src={`${url('').replace(/\/apps\/roundtable.*$/, '')}/core/preview?fileId=${id}&x=128&y=128&a=0&forceIcon=0`} alt="" loading="lazy" onError={() => setBad(true)} />
}
