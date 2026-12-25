import type { ComponentChildren } from 'preact'
import { Chairs, LeaveChair } from './chair'
import { RavenNest } from './raven'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks'
import { Hall } from './hall'
import { enamel } from './table'
import { AddTopic, TopicList } from './topics'
import { PeoplePicker } from './composer'
import { openMinutes } from './logic'
import { asset, day, n, t, time, url, when } from './nc'
import { call as api, type RoomConn } from './room'
import type { Call } from './media/call'
import type { Invitee, Line, Message, Moment, Person, Point, State } from './types'
import { Avatar, Icon, Later, Modal, Switch, attempt, toast, useNow } from './ui'
import { canTranslate, home, languages, mine, prepare, asker, useReading, type Readable } from './lang'
import { AskMerlin } from './merlin'
import { Chat } from './talk'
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

import { Travel } from './light'
import { Leave } from './leave'
import { RoomPortrait, portrait } from './portrait'
import { bytes as size } from './parcels'
export function FileCard({ m, conn }: { m: Message, conn: RoomConn }) {
	const [src, setSrc] = useState('')
	const image = String(m.meta?.mime ?? '').startsWith('image/')
	useEffect(() => {
		if (!image || m.id < 0) return
		let link = ''
		conn.fetch(`/files/${m.id}/preview`).then((r) => r.blob()).then((b) => { if (b) setSrc(link = URL.createObjectURL(b)) }).catch(() => {})
		return () => URL.revokeObjectURL(link)
	}, [m.id])
	const [open, setOpen] = useState(false), can = viewable(m), film = String(m.meta?.mime ?? '').startsWith('video/')
	const get = () => attempt(() => save(conn, m))
	return <><div class={'rtv-file' + (src ? ' pic' : '') + (film ? ' film' : '')}><button class="see" disabled={m.id < 0} onClick={() => (can ? setOpen(true) : get())} title={can ? t('Open') : t('Download')}>
		{src ? <img src={src} alt={m.body} /> : <Icon name={m.meta?.minutes ? 'list' : m.meta?.transcript ? 'quote' : film ? 'play' : 'doc'} />}
		<span><b>{m.meta?.minutes ? t('Meeting notes') : m.meta?.transcript ? t('Transcript') : m.body}</b><small>{m.meta?.minutes || m.meta?.transcript ? m.body : film && m.meta?.call ? `${t('Recording with transcript')} · ${size(m.meta?.size ?? 0)}` : size(m.meta?.size ?? 0)}</small></span></button>
		{m.id < 0 ? <Travel m={m} conn={conn} /> : <button class="rtv-ib" aria-label={t('Download')} title={t('Download')} onClick={get}><Icon name="down" /></button>}</div>
		{open && <Viewer m={m} conn={conn} onClose={() => setOpen(false)} />}</>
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

function PointCard({ p, conn, s }: { p: Point, conn: RoomConn, s: State }) {
	const mine = p.stances.find((x) => x.id === s.me.id)
	const [remark, setRemark] = useState(mine?.remark ?? '')
	useEffect(() => setRemark(mine?.remark ?? ''), [p.id])
	const say = (b: object) => attempt(() => conn.act('POST', `/points/${p.id}/stance`, b))
	const open = s.members.filter((m) => p.stances.find((x) => x.id === m.id)?.stance !== 'ok')
	return <div class="rtv-card">
		<h3>{p.title}</h3>
		<p class="sub">{p.ownerName}{p.state === 'open' && open.length > 0 && <>{p.ownerName && ' · '}{t('waiting for {names}', { names: open.slice(0, 3).map((m) => m.name.split(' ')[0]).join(', ') + (open.length > 3 ? ' …' : '') })}</>}</p>
		<div class="choice">
			<button class={'ok' + (mine?.stance === 'ok' ? ' on' : '')} aria-pressed={mine?.stance === 'ok'} onClick={() => say({ stance: mine?.stance === 'ok' ? '' : 'ok', remark })}><Icon name="check" /><span><b>{t('Fine with me')}</b><small>{t('No need to talk about it')}</small></span></button>
			<button class={'talk' + (mine?.stance === 'talk' ? ' on' : '')} aria-pressed={mine?.stance === 'talk'} onClick={() => say({ stance: mine?.stance === 'talk' ? '' : 'talk', remark })}><Icon name="chat" /><span><b>{t('Let’s talk')}</b><small>{t('Keep it in the meeting')}</small></span></button>
		</div>
		<label class="f"><span>{t('Anything the others should know')}</span><input value={remark} maxLength={1000} onInput={(e) => setRemark(e.currentTarget.value)} onBlur={() => { if (remark !== (mine?.remark ?? '')) say({ remark }) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} /></label>
		<details class="rtv-extra" open={!!mine?.callMe}><summary>{t('Can’t be there the whole time?')}</summary>{p.state === 'open' && <LeaveChair conn={conn} p={p} />}
		<Switch on={!!mine?.callMe} set={(callMe) => say({ callMe })} label={t('Call me when this starts')} hint={t('Stay out until then. Round Table rings you when the topic comes up.')} /></details>
		{p.stances.filter((x) => x.remark && x.id !== s.me.id).map((x) => <p class="remark" key={x.id}><Avatar id={x.id} name={x.name} size={24} /><span><b>{x.name}</b> {x.remark}</span></p>)}
	</div>
}

/** The idea behind topics is new to most people, so it explains itself where it is used. */
function HowTo({ close }: { close?: () => void }) {
	const steps: [string, string, string][] = [['plus', t('1. Write down what to talk about'), t('You decide how many minutes each topic gets, with − and + or by typing the number.')], ['check', t('2. Everybody answers beforehand'), t('“Fine with me” means it needs no talk. If all say so, the topic is done and the meeting gets shorter.')], ['clock', t('3. In the call it keeps the time'), t('The topics run along the top, one after the other. You see what is next and how much time is left.')]]
	return <section class="rtv-howto">{close && <button class="rtv-ib x" aria-label={t('Close')} onClick={close}><Icon name="x" /></button>}<h3>{t('What are topics?')}</h3><p>{t('The list of what you want to discuss.')}</p><ol>{steps.map(([i, a, b]) => <li key={i}><Icon name={i} /><span><b>{a}</b>{b}</span></li>)}</ol>{close && <button class="rtv-btn s" onClick={close}>{t('Understood')}</button>}</section>
}

export function Points({ conn, s, talk, people, join }: { conn: RoomConn, s: State, talk: () => void, people: () => void, join?: () => void }) {
	const [pick, setPick] = useState(0)
	const open = s.points.filter((p) => p.state === 'open' || p.state === 'active')
	const settled = s.points.filter((p) => p.state === 'settled'), done = s.points.filter((p) => p.state === 'done')
	const p = pick < 0 ? undefined : s.points.find((x) => x.id === pick && (x.state === 'open' || x.state === 'settled')) ?? open.find((x) => x.state === 'open' && !x.stances.find((y) => y.id === s.me.id)?.stance)
	useEffect(() => { if (s.points.find((x) => x.id === pick)?.state === 'settled') { const i = setTimeout(() => setPick(0), 2600); return () => clearTimeout(i) } }, [settled.length])
	const add = async (all: { title: string, minutes: number }[]) => { for (const x of all) if (!await attempt(() => conn.act('POST', '/points', x))) return false; return true }
	const [how, setHow] = useState(false)
	const total = openMinutes(s.points)
	return <div class="rtv-points">
		<Hall conn={conn} s={s} picked={p?.id} pick={setPick} talk={talk} people={people} />
		<div class="rtv-agd">
			<header><h2>{t('What you talk about')}</h2>{total > 0 && <b>{t('{n} min', { n: total })}</b>}</header>
			{conn.member && !conn.inCall && join && <RavenNest s={s} conn={conn} join={join} />}
			{!s.points.length && <HowTo />}
			{s.points.length > 0 && open.length === 0 && done.length === 0 && s.room.kind === 'meeting' && s.room.state === 'open' && <div class="rtv-free"><h3>{t('Nothing left to discuss')}</h3><p>{t('Everybody agrees on every topic. Give people their time back.')}</p>{conn.moderator ? <button class="rtv-btn go" onClick={() => attempt(() => conn.act('POST', '/cancel'))}>{t('Call it off')}</button> : <p>{t('Moderators can call it off now.')}</p>}</div>}
			{conn.member && s.room.state === 'open' ? <section class="rtv-plan">{open.filter((x) => x.state === 'active').map((x) => <p class="nowon" key={x.id}><i />{t('Now: {title}', { title: x.title })}</p>)}<TopicList conn={conn} open={open} picked={p?.id} pick={setPick} detail={(x) => <PointCard key={x.id} p={x} conn={conn} s={s} />} /><AddTopic add={add} /></section>
				: <ul class="rtv-tlist">{open.map((x, i) => <li key={x.id} class={'k' + enamel(i, open.length)}><i /><span>{x.title}</span><small>{t('{n} min', { n: x.minutes })}</small></li>)}</ul>}
			{p?.state === 'settled' && conn.member && <PointCard key={p.id} p={p} conn={conn} s={s} />}
			{(settled.length > 0 || done.length > 0) && <ul class="through">{[...settled, ...done].map((x) => <li key={x.id}><button onClick={() => setPick(x.id)} disabled={x.state === 'done'}><Icon name="check" /><b>{x.title}</b><small>{x.state === 'settled' ? t('settled beforehand') : t('{a} of {b} min', { a: Math.max(1, Math.round(x.spent / 60)), b: x.minutes })}</small></button></li>)}</ul>}
			<Chairs conn={conn} s={s} />
			{s.points.length > 0 && (how ? <HowTo close={() => setHow(false)} /> : <button class="rtv-howto-b" onClick={() => setHow(true)}><Icon name="question" />{t('How topics work')}</button>)}
		</div>
	</div>
}

const KIND: Record<Moment['kind'], [string, () => string]> = { decision: ['decide', () => t('Decision')], task: ['check', () => t('Task')], question: ['question', () => t('Open question')], note: ['edit', () => t('Note')] }
export const kindOf = (k: Moment['kind']) => ({ icon: KIND[k][0], label: KIND[k][1]() })

export function MomentRow({ m, conn, me }: { m: Moment, conn: RoomConn, me: string }) {
	const k = kindOf(m.kind)
	return <li class={'rtv-mom ' + m.kind + (m.replaced ? ' gone' : '') + (m.fate ? ' settled' : '')}><Icon name={k.icon} /><div><small>{k.label} · {m.name} · {time(m.at)}{m.replaced && ` · ${t('replaced by a newer decision')}`}</small><p>{m.body}</p>{m.sealed > 0 && <small class="sealed"><i />{t('sealed by {names}', { names: m.seal.join(', ') })}</small>}{m.fate && <small class="sealed fate">{m.fate === 'done' ? t('Fulfilled') : t('No longer needed')}</small>}{m.assigneeName && <small class="who"><Avatar id={m.assignee} name={m.assigneeName} size={18} />{m.assigneeName}{m.due && ` · ${m.due}`}{m.inTasks && ` · ${t('in the task list')}`}</small>}</div>
		{m.assignee && m.assignee === me && !m.inTasks && !m.fate && <button class="rtv-btn s" onClick={() => attempt(async () => { const r = await api('POST', `/tasks/${m.id}`); toast(r.added ? t('Added to your tasks') : t('You have no task list yet. Open the Tasks app once to create one.')); await conn.refresh() })}>{t('To my tasks')}</button>}
		{m.kind === 'decision' && !m.sealed && !m.replaced && conn.member && conn.inCall && conn.state?.call && !conn.state.call.groups && !conn.state.call.seal && <button class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', '/seal', { id: m.id }))}><Icon name="seal" />{t('Seal')}</button>}
		{m.kind === 'decision' && !m.replaced && conn.member && conn.inCall && conn.state?.realm.can && conn.state.call && !conn.state.call.groups && (!conn.state.call.knight || conn.state.call.knight.state === 'done') && !conn.mirrored && <button class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', '/knight', { moment: m.id }))}><Icon name="knight" />{t('Challenge')}</button>}
		{m.kind === 'decision' && !m.replaced && conn.member && conn.inCall && conn.state?.call && !conn.state.call.groups && (conn.state.call.people.length > 1) && !conn.mirrored && (!conn.state.call.knight || conn.state.call.knight.state === 'done') && <button class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', '/mirror', { moment: m.id }))}><Icon name="mirror" />{t('Same for all?')}</button>}
		{((m.actor === me && !m.sealed) || conn.moderator) && <button class="rtv-ib" aria-label={t('Delete')} onClick={() => attempt(() => conn.act('DELETE', `/moments/${m.id}`))}><Icon name="x" /></button>}</li>
}

/** Writes a decision, task, question or note while the talk goes on. */
export function Marker({ conn, s, kind, setKind }: { conn: RoomConn, s: State, kind: Moment['kind'] | '', setKind: (k: Moment['kind'] | '') => void }) {
	const [body, setBody] = useState(''), [who, setWho] = useState(''), [due, setDue] = useState('')
	const input = useRef<HTMLInputElement>(null)
	useEffect(() => { if (kind) input.current?.focus() }, [kind])
	return <form class="rtv-marker" onSubmit={async (e) => { e.preventDefault(); if (body.trim() && await attempt(() => conn.act('POST', '/moments', { kind: kind || 'note', body, assignee: who, due }))) { setBody(''); setWho(''); setDue(''); setKind('') } }}>
		<div class="kinds" role="radiogroup" aria-label={t('What is it?')}>{(Object.keys(KIND) as Moment['kind'][]).map((k) => <button type="button" role="radio" aria-checked={(kind || 'note') === k} key={k} onClick={() => setKind(k)}><Icon name={KIND[k][0]} />{KIND[k][1]()}</button>)}</div>
		<div class="row"><input ref={input} value={body} maxLength={2000} placeholder={kind === 'decision' ? t('What was decided?') : kind === 'task' ? t('What has to be done?') : kind === 'question' ? t('What stays open?') : t('Write it down')} aria-label={t('Text')} onInput={(e) => setBody(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Escape') setKind('') }} /><button class="rtv-ib send" aria-label={t('Save')} disabled={!body.trim()}><Icon name="check" /></button></div>
		{kind === 'task' && <div class="row"><select aria-label={t('Who does it?')} value={who} onChange={(e) => setWho(e.currentTarget.value)}><option value="">{t('Who does it?')}</option>{[...s.members, ...s.outside].map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select><input type="date" aria-label={t('Due')} value={due} onChange={(e) => setDue(e.currentTarget.value)} /></div>}
	</form>
}

/** Two questions that decide how good a transcript is: what do you speak, and what do you want to read? */
export function Reads({ s, read, set, speak }: { s: State, read: string, set: (v: string) => void, speak?: boolean }) {
	const all = languages(), [said, setSaid] = useState(mine.speak)
	const choose = (v: string) => {
		mine.read = v; set(v)
		const from = [...new Set([...s.speech.lines.map((l) => l.lang), home()])].filter((f) => f && f !== v) as string[]
		if (v) for (const f of from) prepare(f, v).catch(() => { if (!s.speech.tr) toast(t('Your browser can not translate this language.')) })
	}
	return <div class="rtv-reads">
		{speak && <label><span>{t('I speak')}</span><select value={said} onChange={(e) => { mine.speak = e.currentTarget.value; setSaid(mine.speak) }}><option value="">{t('Recognise it')}</option>{all.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select></label>}
		{canTranslate(s.speech) && <label><span>{t('I read')}</span><select value={read} onChange={(e) => choose(e.currentTarget.value)}><option value="">{t('As it was said')}</option>{all.map((l) => <option key={l.code} value={l.code}>{l.name}</option>)}</select></label>}
	</div>
}

/** What was said, everyone in their own words. */
/** Questions to the AI about this meeting. Question and answer stay with the one who asks. */
function Ask({ conn }: { conn: RoomConn }) {
	const [q, setQ] = useState(''), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ q: string, a: string } | null>(null)
	const go = async (question: string) => {
		if (busy || !question.trim()) return
		setBusy(true)
		await attempt(async () => { setSaid({ q: question, a: (await conn.api('POST', '/ask', { question })).body }); setQ('') })
		setBusy(false)
	}
	return <section class="rtv-ask" aria-busy={busy}>
		<form onSubmit={(e) => { e.preventDefault(); go(q) }}><Icon name="spark" /><input type="text" maxLength={500} value={q} placeholder={t('Ask about this meeting')} aria-label={t('Ask about this meeting')} onInput={(e) => setQ(e.currentTarget.value)} /><button class="rtv-btn s go" disabled={busy || !q.trim()}>{t('Ask')}</button></form>
		<p class="chips">{[t('What did I miss?'), t('What did we decide?'), t('What do I have to do?')].map((x) => <button type="button" key={x} disabled={busy} onClick={() => go(x)}>{x}</button>)}</p>
		<div role="status">{busy ? <p class="think">{t('Thinking …')}</p> : said && <div class="rtv-card"><small>{said.q}</small><p dir="auto">{said.a}</p><small>{t('Only you see this. A machine wrote it.')}</small></div>}</div>
	</section>
}

/** For those who want their own Claude with their own sign-in: the meeting goes to the clipboard, and only they paste it anywhere. */
const forClaude = async (s: State) => {
	const lines = s.speech.lines.map((l) => `${time(l.at)} ${l.name}: ${l.body}`), notes = [...s.moments].reverse().map((m) => `- ${m.kind}: ${m.body}`)
	await navigator.clipboard.writeText([s.room.name, notes.join('\n'), lines.join('\n')].filter(Boolean).join('\n\n'))
	toast(t('Copied. Paste it into Claude.')); window.open('https://claude.ai/new', '_blank', 'noopener')
}

export function Transcript({ conn, s, live }: { conn: RoomConn, s: State, live?: Call }) {
	const [q, setQ] = useState('')
	const [read, setRead] = useState(mine.read), [fix, setFix] = useState(0), [text, setText] = useState('')
	const x = s.speech, box = useRef<HTMLOListElement>(null)
	const lines = q.trim() ? x.lines.filter((l) => (l.name + ' ' + l.body).toLowerCase().includes(q.trim().toLowerCase())) : x.lines
	const now = live ? live.captions.filter((c) => !x.lines.some((l) => l.id === c.id) && conn.now() - c.at < 12) : []
	const reading = useReading([...x.lines.slice(-60), ...now.map((c) => ({ ...c, key: c.sid + c.n }))] as Readable[], read, asker(conn, s.speech), s.speech.ai)
	const shown = (l: Line) => reading({ ...l, key: 'l' + l.id })
	useLayoutEffect(() => { if (live && box.current) box.current.scrollTop = box.current.scrollHeight }, [x.lines.length, now.map((c) => c.body).join()])
	return <div class="rtv-said">
		{conn.member && x.ai && <Ask conn={conn} />}
		<Reads s={s} read={read} set={setRead} speak={!!live} />
		{x.lines.length > 5 && <input type="search" value={q} placeholder={t('Search in what was said')} aria-label={t('Search in what was said')} onInput={(e) => setQ(e.currentTarget.value)} />}
		{x.lines.length === 0 && now.length === 0 && <p class="none">{x.waiting ? t('Being written down …') : t('Nothing was said yet.')}</p>}
		<ol ref={box}>{lines.map((l, i) => { const same = lines[i - 1]?.actor === l.actor && l.at - lines[i - 1].at < 60; return <li key={l.id} class={same ? 'same' : ''}>{!same && <><Avatar id={l.actor} name={l.name} size={28} /><header><b>{l.name}</b><time>{time(l.at)}</time></header></>}{fix === l.id ? <form onSubmit={(e) => { e.preventDefault(); attempt(() => conn.act('PUT', `/lines/${l.id}`, { body: text })); setFix(0) }}><input ref={focus} value={text} aria-label={t('What was really said')} onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Escape') setFix(0) }} /><button class="rtv-ib" aria-label={t('Save')}><Icon name="check" /></button></form>
			: <p dir="auto">{shown(l) || l.body}{shown(l) && <small>{l.body}</small>}{(l.actor === s.me.id || conn.moderator) && <button class="fix" aria-label={t('Put it right')} title={t('Put it right')} onClick={() => { setFix(l.id); setText(l.body) }}><Icon name="edit" /></button>}</p>}</li> })}
			{!q && now.map((c) => { const p = conn.sessions.find((y) => y.sid === c.sid); return <li key={c.sid + c.n} class="now"><Avatar id={p?.actor ?? ''} name={p?.name ?? ''} size={28} /><header><b>{p?.name}</b></header><p dir="auto">{reading({ ...c, key: c.sid + c.n }) || c.body}{!c.end && ' …'}</p></li> })}</ol>
		{x.waiting > 0 && x.lines.length > 0 && <p class="none">{t('Being written down …')}</p>}
		{conn.member && x.lines.length > 0 && <button class="rtv-btn" onClick={() => attempt(() => forClaude(s))}><Icon name="quote" />{t('Copy and open Claude')}</button>}
		{x.ended && x.lines.length > 0 && conn.member && !x.minutes && (x.summary ? <div class="rtv-card sum"><small>{t('Summary, written by a machine from the transcript')}</small>{x.summary.split('\n').filter((p) => p.trim()).map((p, i) => <p key={i}>{p.replace(/^[\s*#•-]+/, '').replace(/\*\*/g, '')}</p>)}</div>
			: x.sum && <button class="rtv-btn" disabled={x.summaryState === 1} onClick={() => attempt(() => conn.act('POST', `/calls/${x.callId}/summary`))}><Icon name="spark" />{x.summaryState === 1 ? t('Summarising …') : x.summaryState === 3 ? t('That did not work. Try again') : t('Summarise')}</button>)}
	</div>
}

/** What the AI made of the call: every topic with what was said about it. Decisions and to-dos stand below with everybody's own. */
function Protocol({ conn, s }: { conn: RoomConn, s: State }) {
	const x = s.speech, was = useRef(x.summaryState)
	useEffect(() => { if (was.current === 1 && x.summaryState === 2) toast(t('The meeting notes are ready.')); was.current = x.summaryState }, [x.summaryState])
	const doc = useMemo<{ topics: { title: string, points: string[], result: string }[], next: string } | null>(() => { try { const d = JSON.parse(x.summary); return Array.isArray(d.topics) ? d : null } catch { return null } }, [x.summary])
	if (!x.minutes || !x.ended || !x.lines.length || s.call) return null
	const again = () => attempt(() => conn.act('POST', `/calls/${x.callId}/summary`))
	if (x.summaryState === 1) return <section class="rtv-proto busy" role="status"><h3><Icon name="edit" />{t('The AI is writing the meeting notes …')}</h3><p>{t('What was discussed, what was decided and who has to do what. This takes up to a minute.')}</p><i /><i /><i /></section>
	if (!doc) return conn.member ? <button class="rtv-btn go wide" onClick={again}><Icon name="edit" />{x.summaryState === 3 ? t('The meeting notes did not work. Try again') : t('Write detailed meeting notes')}</button> : null
	const mine = s.moments.filter((m) => m.callId === x.callId), todo = mine.filter((m) => m.kind === 'task'), done = mine.filter((m) => m.kind === 'decision')
	return <section class="rtv-proto"><header><h3><Icon name="edit" />{t('Notes of the call')}</h3><small>{t('Written by AI from the transcript. Please check what matters.')}</small></header>
		<div class="sum3"><span><b>{doc.topics.length}</b>{n('topic', 'topics', doc.topics.length)}</span><span><b>{done.length}</b>{n('decision', 'decisions', done.length)}</span><span class={todo.length ? 'todo' : ''}><b>{todo.length}</b>{n('to-do', 'to-dos', todo.length)}</span></div>
		{todo.length > 0 ? <ul class="todos">{todo.map((m) => <li key={m.id}><Icon name="check" /><div><p>{m.body}</p><small>{m.assigneeName || t('Nobody yet')}{m.due && ` · ${m.due}`}</small></div></li>)}</ul> : <p class="free">{t('Nothing is left to do.')}</p>}
		{doc.topics.map((d, i) => <details key={i} open={i < 3}><summary>{d.title}</summary><ul>{d.points.map((p, j) => <li key={j}>{p}</li>)}</ul>{d.result && <p class="res"><b>{t('Result')}</b> {d.result}</p>}</details>)}
		{doc.next && <p class="res"><b>{t('What comes next')}</b> {doc.next}</p>}
		{conn.member && <button class="rtv-btn s" onClick={again}><Icon name="spark" />{t('Write them again')}</button>}
	</section>
}

export function Minutes({ conn, s }: { conn: RoomConn, s: State }) {
	const [kind, setKind] = useState<Moment['kind'] | ''>('')
	const groups = useMemo(() => { const g = new Map<number, Moment[]>(); [...s.moments].reverse().forEach((m) => g.set(m.callId, [...(g.get(m.callId) ?? []), m])); return [...g] }, [s.moments])
	const [herald, setHerald] = useState(false), art = { '--roll': `url(${asset('img/hall/roll.webp')})`, '--skin': `url(${asset('img/hall/skin.webp')})` } as any
	const [ask, setAsk] = useState(false), [map, setMap] = useState(false), [poster, setPoster] = useState(0), [tap, setTap] = useState(0), last = Math.max(s.speech.lines.length ? s.speech.callId : 0, ...s.moments.map((m) => m.callId))
	return <div class="rtv-minutes">
		{poster > 0 && <Later get={() => import('./poster').then((m) => m.Poster)} conn={conn} s={s} call={poster} onClose={() => setPoster(0)} />}
		{tap > 0 && <Later get={() => import('./tapestry').then((m) => m.Tapestry)} conn={conn} s={s} call={tap} onClose={() => setTap(0)} />}
		<Marker conn={conn} s={s} kind={kind} setKind={setKind} />
		{conn.member && <button class="rtv-merl" onClick={() => setAsk(true)}><i /><span><b>{t('What did we decide about …?')}</b><small>{t('Merlin knows every decision from your rooms.')}</small></span></button>}{ask && <AskMerlin conn={conn} close={() => setAsk(false)} />}
		{s.herald?.mine && <a class="rtv-scrolled" style={art} href={s.herald.mine} target="_blank" rel="noopener"><i /><span><b>{t('Your scroll is here')}</b><small>{t('Read what was decided and seal it.')}</small></span></a>}
		{conn.moderator && !s.call && last > 0 && <button class="rtv-scrolled" style={art} onClick={() => setHerald(true)}><i /><span><b>{t('Send the herald')}</b><small>{s.herald?.sent ? t('{a} of {b} have sealed their scroll', { a: s.herald.done, b: s.herald.sent }) : t('Everybody gets their own scroll and confirms with one touch.')}</small></span></button>}
		{herald && <Later get={() => import('./herald').then((m) => m.Herald)} conn={conn} s={s} onClose={() => setHerald(false)} />}
		<Protocol conn={conn} s={s} />
		{last > 0 && !s.call && <button class="rtv-merl tap" onClick={() => setTap(last)}><i /><span><b>{t('The tapestry of the meeting')}</b><small>{t('What you decided, embroidered as a film for everybody who was not there.')}</small></span></button>}
		{s.rounds.filter((r) => r.state === 'revealed').slice(-3).reverse().map((r) => <div class="rtv-card" key={'r' + r.id}><small>{t('Silent round')}</small><h3>{r.question}</h3><ul class="answers">{r.answers.map((a, i) => <li key={i}><b>{a.name}</b> {a.body}</li>)}</ul></div>)}
		{groups.length === 0 && <p class="none">{t('What you decide, what has to be done and what stays open collects here. After the call it becomes the meeting notes, mailed to everybody.')}</p>}
		{groups.map(([id, list]) => <section key={id}><h4>{list[0] && when(list[list.length - 1].at)}</h4><ul>{list.map((m) => <MomentRow key={m.id} m={m} conn={conn} me={s.me.id} />)}</ul></section>)}
		{s.speech.lines.length > 0 && !s.call && <details class="said" open><summary>{t('Transcript')}</summary><Transcript conn={conn} s={s} /></details>}
		{map && <Later get={() => import('./realm').then((m) => m.RealmBox)} s={s} conn={conn} close={() => setMap(false)} />}
		{!s.call && (s.realm.places.length > 0 || last > 0) && <button class="rtv-btn" onClick={() => setMap(true)}><Icon name="realm" />{t('Map of the realm')}</button>}
		{last > 0 && <button class="rtv-btn" onClick={() => setPoster(last)}><Icon name="spark" />{t('Make a poster of it')}</button>}
	</div>
}

/** Their own link to send by any other way, the mail once more, or not at all. */
function Hands({ g, conn, load }: { g: Invitee, conn: RoomConn, load: () => Promise<unknown> }) {
	const name = g.name || g.email, lost = g.post === 'failed' && !g.seenAt && !g.reply
	return <><button class={lost ? 'rtv-btn s go' : 'rtv-ib'} title={t('Copy the link')} aria-label={t('Copy the link for {name}', { name })} onClick={() => attempt(async () => { await navigator.clipboard.writeText(g.link); toast(t('Link copied. It is only for {name}.', { name })) })}><Icon name="link" />{lost && t('Link')}</button>
		<button class="rtv-ib" title={t('Send the mail again')} aria-label={t('Send the mail to {name} again', { name })} onClick={() => attempt(async () => { const r = await conn.api('POST', `/invited/${g.id}`); await load(); toast(r.unsent ? t('The mail could not be sent. Copy the link and send it yourself.') : t('The invitation is on its way by mail.')) })}><Icon name="again" /></button>
		<button class="rtv-ib" title={t('Take the invitation back')} aria-label={t('Take the invitation of {name} back', { name })} onClick={() => attempt(async () => { await conn.act('DELETE', `/invited/${g.id}`); await load() })}><Icon name="x" /></button></>
}
const takes = (g: Invitee) => g.reply === 'yes' || (g.seenAt > 0 && g.reply !== 'no')

export function People({ conn, s }: { conn: RoomConn, s: State }) {
	const [add, setAdd] = useState<Person[]>([]), [fresh, setFresh] = useState(0)
	const invite = () => attempt(async () => { const r = await conn.api('POST', '/members', { members: add.map((p) => p.id) }); setAdd([]); setFresh((x) => x + 1); void conn.refresh(); if (r.unsent) toast(n('%n mail could not be sent. Copy the link and send it yourself.', '%n mails could not be sent. Copy the links and send them yourself.', r.unsent)); else if (r.invited) toast(t('The invitation is on its way by mail.')) })
	const [list, setList] = useState<Invitee[]>([]), look = conn.moderator && s.room.kind !== 'direct', load = async () => { if (look) await conn.api('GET', '/invited').then(setList).catch(() => {}) }
	useEffect(() => { void load() }, [conn.token, look, fresh + s.room.rev])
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

function RoomSettings({ conn, s, onClose, gone }: { conn: RoomConn, s: State, onClose: () => void, gone: () => void }) {
	const r = s.room
	const [name, setName] = useState(r.name), [pw, setPw] = useState(''), [sure, setSure] = useState(false), [leave, setLeave] = useState(false)
	const put = (b: object) => attempt(() => conn.act('PUT', '', b))
	return <Modal title={t('Room settings')} onClose={onClose}>
		<div class="rtv-compose one"><div class="fields">
			{conn.moderator && <>
				{r.kind !== 'direct' && <RoomPortrait token={conn.token} mark={r.picture} fresh={() => conn.refresh()} />}
				<label class="f"><span>{t('Name')}</span><input value={name} onInput={(e) => setName(e.currentTarget.value)} onBlur={() => { if (name.trim() && name !== r.name) put({ name }) }} /></label>
				{!s.call?.groups && <Switch on={!!s.cast} set={(on) => attempt(() => conn.act('POST', '/cast', { on }))} label={t('Livestream')} hint={t('A few people speak, everybody else watches and asks questions.')} />}
				<Switch on={r.guests} set={(guests) => put({ guests })} label={t('People without an account can join by link')} />
				{r.guests && <><Switch on={r.lobby} set={(lobby) => put({ lobby })} label={t('Guests wait until someone lets them in')} />
					<label class="f"><span>{r.hasPassword ? t('New password (a password is set)') : t('Password (optional)')}</span><input value={pw} autocomplete="off" onInput={(e) => setPw(e.currentTarget.value)} /></label>
					<div class="acts">{pw && <button class="rtv-btn s" onClick={async () => { if (await put({ password: pw })) { setPw(''); toast(t('Password saved')) } }}>{t('Save password')}</button>}{r.hasPassword && <button class="rtv-btn s" onClick={() => put({ password: '' })}>{t('Remove password')}</button>}</div></>}
				{r.kind !== 'direct' && <Switch on={s.tape.every} set={(tape) => put({ tape })} label={t('Record every meeting')} hint={t('The browser of a member records by itself, and everybody sees it, also before joining. The film is in the chat afterwards.')} />}
				{r.kind === 'meeting' && <Switch on={r.autoShrink} set={(autoShrink) => put({ autoShrink })} label={t('Shorten the meeting when topics are settled')} />}
				{r.kind === 'meeting' && r.state === 'open' && r.startsAt * 1000 > Date.now() && <button class="rtv-btn" onClick={() => attempt(async () => { await conn.act('POST', '/cancel'); onClose() })}>{t('Call the meeting off')}</button>}
			</>}
			{!sure ? <div class="acts"><button class="rtv-btn" onClick={() => setLeave(true)}><Icon name="door" />{t('Leave room')}</button>{s.me.role === 'owner' && <button class="rtv-btn bad" onClick={() => setSure(true)}>{t('Delete room')}</button>}</div>
				: <div class="acts"><p>{t('Chat, topics and meeting notes in this room will be gone for everyone. Files stay.')}</p><button class="rtv-btn" onClick={() => setSure(false)}>{t('Keep it')}</button><button class="rtv-btn bad" onClick={() => attempt(async () => { await conn.api('DELETE', ''); gone() })}>{t('Delete for good')}</button></div>}
			{leave && <Leave token={conn.token} name={r.name} me={s.me.id} close={() => setLeave(false)} left={gone} />}
		</div></div>
	</Modal>
}

export type Tab = 'points' | 'minutes' | 'people'
type View = Tab | 'chat'
export function RoomView({ conn, s, join, inCall, back, gone, rooms, chat }: { chat?: () => void, conn: RoomConn, s: State, join: () => void, inCall: boolean, back?: () => void, gone: () => void, rooms?: (close: () => void) => ComponentChildren }) {
	const now = useNow(5000)
	const waiting = conn.sessions.filter((x) => !x.admitted).length
	const [tab, setTab] = useState<View>(location.hash === '#minutes' ? 'minutes' : /^#m\d/.test(location.hash) ? 'chat' : s.room.kind === 'meeting' || s.points.length || s.call ? 'points' : 'chat')
	const [settings, setSettings] = useState(false), [others, setOthers] = useState(false)
	const lastMsg = s.messages[s.messages.length - 1]?.id ?? 0, [read, setRead] = useState(lastMsg)
	useEffect(() => { if (tab === 'chat') setRead(lastMsg) }, [tab, lastMsg])
	const unread = tab === 'chat' ? 0 : s.messages.filter((m) => m.id > read && m.kind !== 'system' && m.actor !== s.me.id).length
	const r = s.room
	const min = Math.round((r.endsAt - r.startsAt) / 60)
	const copy = async () => { try { await navigator.clipboard.writeText(r.link); toast(r.guests ? t('Link copied. Anyone with it can knock.') : t('Link copied. It works for members.')) } catch { toast(r.link) } }
	const views: [View, string, string, number][] = [['points', 'table', t('Topics'), 0], ['chat', 'chat', t('Conversation'), unread], ['minutes', 'doc', t('Meeting notes'), 0], ['people', 'people', t('People'), waiting]]
	const step = (e: KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (views.findIndex((x) => x[0] === tab) + d + 4) % 4; setTab(views[i][0]); ((e.currentTarget as HTMLElement).children[i] as HTMLElement).focus() }
	return <main class="rtv-room">
		<header class={`h${r.hue}`}>
			{back && <button class="rtv-ib back" aria-label={t('Back to today')} title={t('Back to today')} onClick={back}><Icon name="back" /></button>}
			<div class="ti">{r.picture && conn.member && <img class="rtv-roompic" src={portrait(conn.token, r.picture)} alt="" />}<h1>{rooms ? <button aria-expanded={others} title={t('Other rooms')} onClick={() => setOthers(!others)}>{r.name}<Icon name="up" /></button> : r.name}</h1><p>{r.state === 'cancelled' ? t('Called off. The time is yours.') : r.startsAt ? <>{when(r.startsAt)} · <b>{t('{n} min', { n: min })}</b>{r.savedMin > 0 && <span class="gain">{n('%n minute given back', '%n minutes given back', r.savedMin)}</span>}</> : n('%n person', '%n people', s.members.length + s.outside.length)}</p>
				{others && rooms!(() => setOthers(false))}</div>
			<div class="rtv-tabs" role="tablist" onKeyDown={step}>{views.map(([k, ic, l, b]) => <button role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} aria-label={l} title={l} key={k} onClick={() => setTab(k)}><Icon name={ic} /><span>{l}</span>{b > 0 && <i class="dot">{b}</i>}</button>)}</div>
			<div class="acts">
				{chat && tab === 'chat' && <button class="rtv-ib" aria-label={t('Open in the chat')} title={t('Open in the chat')} onClick={chat}><Icon name="forward" /></button>}
				<button class="rtv-ib" aria-label={t('Copy link')} title={t('Copy link')} onClick={copy}><Icon name="link" /></button>
				{conn.member && <button class="rtv-ib" aria-label={t('Room settings')} title={t('Room settings')} onClick={() => setSettings(true)}><Icon name="gear" /></button>}
				{!inCall && r.state === 'open' && <button class={'rtv-btn go' + (s.call ? ' live' : '')} onClick={join}><Icon name={s.cast ? 'cast' : 'cam'} />{s.cast?.seat ? s.cast.live ? t('Watch now') : t('Take a seat') : s.cast && !s.call ? t('Go backstage') : s.call ? t('Join') : t('Start call')}{s.call && !s.cast?.seat && <small>{n('%n inside', '%n inside', Math.max(1, conn.sessions.filter((x) => x.inCall).length))}</small>}</button>}
			</div>
		</header>
		<div class={'body ' + tab} role="tabpanel">{tab === 'points' ? <Points conn={conn} s={s} talk={() => setTab('chat')} people={() => setTab('people')} join={inCall ? undefined : join} /> : tab === 'chat' ? <Chat conn={conn} s={s} /> : tab === 'minutes' ? <div class="pane"><Minutes conn={conn} s={s} /></div> : <div class="pane"><People conn={conn} s={s} /></div>}</div>
		{settings && <RoomSettings conn={conn} s={s} onClose={() => setSettings(false)} gone={gone} />}
	</main>
}
