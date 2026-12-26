import { useEffect, useRef, useState } from 'preact/hooks'
import { n, t, when } from './nc'
import { call as api, call, type RoomConn } from './room'
import type { Invitee, Person, State } from './types'
import { Avatar, Icon, attempt, toast, useCalm } from './ui'

const MAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]{2,}$/
/** Somebody from outside, from what was typed: an address, or "Some Body <address>". */
const outsider = (x: string): Person | null => { const m = x.trim().match(/^(.*?)\s*<([^>]+)>$/), mail = (m ? m[2] : x).trim().toLowerCase(), name = m ? m[1].replace(/"/g, '').trim() : ''; return MAIL.test(mail) ? { id: `mail:${mail}${name ? ' ' + name : ''}`, name: name || mail, mail } : null }

/** With `mail`, people without an account can be chosen, too. */
export function PeoplePicker({ value, set, exclude = [], mail }: { value: Person[], set: (p: Person[]) => void, exclude?: string[], mail?: boolean }) {
	const [q, setQ] = useState('')
	const [hits, setHits] = useState<Person[]>([]), [asked, setAsked] = useState(''), input = useRef<HTMLInputElement>(null)
	const [open, setOpen] = useState(false)
	const [at, setAt] = useState(0), hurry = useRef('') // Enter came before the answer
	useEffect(() => {
		if (!open) return
		let on = true // an answer for the letters before must not replace the one for these
		const i = setTimeout(() => call<Person[]>('GET', '/people?q=' + encodeURIComponent(q) + (mail ? '&mail=1' : '')).then((h) => { if (!on) return; setHits(h); setAsked(q); setAt(0); if (hurry.current === q && q) { hurry.current = ''; const one = h.find((x) => !has(x) && !exclude.includes(x.id)); if (one) add(one) } }).catch(() => { if (on) { hurry.current = ''; setHits([]); setAsked(q) } }), 160)
		return () => { on = false; clearTimeout(i) }
	}, [q, open])
	const has = (h: Person) => value.some((v) => v.id === h.id || (!!h.mail && v.mail === h.mail)), typed = mail ? outsider(q) : null
	// What was found for the letters before is no answer to a whole address.
	const found = (typed && asked !== q ? [] : hits).filter((h) => !has(h) && !exclude.includes(h.id)).slice(0, 7), list = typed && !has(typed) && !found.some((h) => h.mail === typed.mail) ? [...found, typed] : found
	/** Several addresses at once, as they come out of a mail program. */
	const take = (x: string) => {
		const parts = x.split(/[,;\n]+/).flatMap((p) => (p.includes('<') || !p.includes('@') ? [p] : p.split(/\s+/))).filter((p) => p.trim()), all = parts.map(outsider), fresh = all.filter((p, i): p is Person => !!p && !has(p) && all.findIndex((y) => y?.mail === p.mail) === i)
		if (!all.some(Boolean)) return false
		if (fresh.length) set([...value, ...fresh])
		setQ(parts.filter((_, i) => !all[i]).map((p) => p.trim()).join(', ')); setOpen(false) // what is no address stays, to be put right
		return true
	}
	useEffect(() => { input.current?.setCustomValidity(mail && q.includes('@') && !typed ? t('This is not a mail address.') : '') })
	const add = (p: Person) => { set([...value, p]); setQ(''); setOpen(false) } // the list would cover what comes next; a click or a letter brings it back
	return <div class="rtv-people">
		{value.map((p) => <span class="chip" key={p.id}>{p.mail ? <Icon name="mail" /> : <Avatar id={p.group ? '' : p.id} name={p.name} size={22} />}{p.name}<button type="button" aria-label={t('Remove {name}', { name: p.name })} onClick={() => set(value.filter((x) => x !== p))}><Icon name="x" /></button></span>)}
		<input ref={input} value={q} placeholder={value.length ? '' : mail ? t('Names, groups or mail addresses') : t('Names or groups')} aria-label={t('Add people')} role="combobox" aria-expanded={open && list.length > 0} aria-controls="rtv-hits" aria-autocomplete="list" aria-activedescendant={open && list[at] ? `rtv-hit-${at}` : undefined}
			onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => { if (mail && q.includes('@')) take(q); setTimeout(() => setOpen(false), 150) }} onPaste={(e) => { const x = e.clipboardData?.getData('text') ?? ''; if (mail && x.includes('@') && take(x)) e.preventDefault() }} onInput={(e) => { const x = e.currentTarget.value; hurry.current = ''; if (mail && /[,;\s]$/.test(x) && take(x)) return; setQ(x); setOpen(true) }} // phones send no key for the comma
			onKeyDown={(e) => {
				if (e.key === 'Escape' && open && list.length) { e.preventDefault(); e.stopPropagation(); setOpen(false); return } // only the list, not the window around it
				if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt(Math.min(at + 1, list.length - 1)) }
				if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)) }
				if (e.key === 'Enter' && typed && !found.length) { e.preventDefault(); take(q); return }
				if (e.key === 'Enter' && q.trim()) e.preventDefault() // a half-written name must not send the form
				if (e.key === 'Enter' && open && asked !== q) hurry.current = q // the names shown still belong to fewer letters
				else if (e.key === 'Enter' && open && list[at]) add(list[at])
				if (e.key === 'Backspace' && !q && value.length) set(value.slice(0, -1))
			}} />
		{open && list.length > 0 && <ul id="rtv-hits" role="listbox">{list.map((p, i) => <li key={p.id} id={`rtv-hit-${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); add(p) }}>{p.mail ? <i class="out"><Icon name="mail" /></i> : <Avatar id={p.group ? '' : p.id} name={p.name} size={26} />}{p.name}{p.group && <small>{t('Group')}</small>}{p.mail && <small>{p.name === p.mail ? t('Invite by mail, needs no account') : p.mail}</small>}</li>)}</ul>}
	</div>
}

function Hands({ g, conn, load }: { g: Invitee, conn: RoomConn, load: () => Promise<unknown> }) {
	const again = useRef(false), name = g.name || g.email, lost = g.post === 'failed' && !g.seenAt && !g.reply
	return <><button class={lost ? 'rtv-btn s go' : 'rtv-ib'} title={t('Copy the link')} aria-label={t('Copy the link for {name}', { name })} onClick={() => attempt(async () => { await navigator.clipboard.writeText(g.link); toast(t('Link copied. It is only for {name}.', { name })) })}><Icon name="link" />{lost && t('Link')}</button>
		<button class="rtv-ib" title={t('Send the mail again')} aria-label={t('Send the mail to {name} again', { name })} onClick={() => { if (again.current) return; again.current = true; void attempt(async () => { const r = await conn.api('POST', `/invited/${g.id}`); await load(); toast(r.unsent ? t('The mail could not be sent. Copy the link and send it yourself.') : t('The invitation is on its way by mail.')) }).then(() => { again.current = false }) }}><Icon name="again" /></button>
		<button class="rtv-ib" title={t('Take the invitation back')} aria-label={t('Take the invitation of {name} back', { name })} onClick={() => attempt(async () => { await conn.act('DELETE', `/invited/${g.id}`); await load() })}><Icon name="x" /></button></>
}
const takes = (g: Invitee) => g.reply === 'yes' || (g.seenAt > 0 && g.reply !== 'no')

export function People({ conn, s }: { conn: RoomConn, s: State }) {
	const [add, setAdd] = useState<Person[]>([]), [fresh, setFresh] = useState(0)
	const going = useRef(false)
	const invite = () => { if (going.current) return; going.current = true; const now = add; void attempt(async () => { const r = await conn.api('POST', '/members', { members: now.map((p) => p.id) }); setAdd((l) => l.filter((p) => !now.includes(p))); setFresh((x) => x + 1); void conn.refresh(); if (r.unsent) toast(n('%n mail could not be sent. Copy the link and send it yourself.', '%n mails could not be sent. Copy the links and send them yourself.', r.unsent)); else if (r.invited) toast(t('The invitation is on its way by mail.')) }).then(() => { going.current = false }) }
	const [list, setList] = useState<Invitee[]>([]), look = conn.moderator && s.room.kind !== 'direct', load = async () => { if (look) await conn.api('GET', '/invited').then(setList).catch(() => {}) }
	useCalm(load, [conn.token, look, fresh], s.room.rev)
	const here = new Set(conn.sessions.map((x) => x.actor)), open = list.filter((g) => !takes(g))
	const guests = conn.sessions.filter((x) => !s.outside.some((g) => g.id === x.actor) && (x.actor.startsWith('guest:') || !s.members.some((m) => m.id === x.actor)))
	const said = (g: { yes: boolean, id: string }) => [t('Guest'), here.has(g.id) ? t('here now') : g.yes ? t('has accepted') : t('was here before')].join(' · ')
	return <div class="rtv-members">
		{conn.moderator && guests.filter((g) => !g.admitted).map((g) => <div class="knock" key={g.sid}><Avatar id="" name={g.name} size={34} /><p><b>{g.name}</b><small>{t('is waiting outside')}</small></p><button class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', '/admit', { sid: g.sid, yes: false }))}>{t('No')}</button><button class="rtv-btn s go" onClick={() => attempt(() => conn.act('POST', '/admit', { sid: g.sid, yes: true }))}>{t('Let in')}</button></div>)}
		{conn.moderator && <div class="addp"><PeoplePicker mail value={add} set={setAdd} exclude={s.members.map((m) => m.id)} /><button class="rtv-btn go" disabled={!add.length} onClick={invite}>{t('Invite')}</button></div>}
		{conn.moderator && <small class="hint">{t('For somebody without an account here, just write the mail address. The link in the mail is all they need.')}</small>}
		<ul>{s.members.map((m) => <li key={m.id}><span class={here.has(m.id) ? 'here' : ''}><Avatar id={m.id} name={m.name} size={34} /></span><p><b>{m.name}</b><small>{m.role === 'owner' ? t('Owner') : m.role === 'moderator' ? t('Moderator') : here.has(m.id) ? t('here now') : ''}</small></p>
			{conn.moderator && m.role !== 'owner' && m.id !== s.me.id && <button class="rtv-ib" aria-label={t('Remove {name}', { name: m.name })} onClick={() => attempt(() => conn.act('DELETE', `/members/${encodeURIComponent(m.id)}`))}><Icon name="x" /></button>}</li>)}
			{s.outside.map((g) => { const x = list.find((i) => i.actor === g.id); return <li key={g.id} class="rtv-out"><span class={here.has(g.id) ? 'here' : ''}><Avatar id="" name={g.name} size={34} /></span><p><b dir="auto" title={x?.email}>{g.name}</b><small>{said(g)}</small></p>{x && <Hands g={x} conn={conn} load={load} />}</li> })}
			{guests.filter((g) => g.admitted).map((g) => <li key={g.sid}><span class="here"><Avatar id="" name={g.name} size={34} /></span><p><b>{g.name}</b><small>{t('Guest')}</small></p></li>)}</ul>
		{list.length > 0 && !s.room.guests && <p class="hint">{t('At the moment nobody without an account can come in. It is switched off in the settings of the room.')}</p>}
		{open.length > 0 && <section class="rtv-outside"><h4>{t('Invited by mail')}</h4><ul>{open.map((g) => <li key={g.id} class={(g.post === 'failed' && !g.reply) || g.reply === 'no' ? 'bad' : ''}><i class="out"><Icon name="mail" /></i><p><b dir="auto" title={g.email}>{g.name || g.email}</b><small>{g.name && <span class="ad">{g.email}</span>}{g.reply === 'no' ? t('has declined') : g.reply === 'maybe' ? t('may come') : g.post === 'failed' ? t('The mail could not be sent. Send the link yourself.') : g.post === 'wait' ? t('The mail is being sent') : t('invited, has not answered yet')}</small></p><Hands g={g} conn={conn} load={load} /></li>)}</ul></section>}
	</div>
}
