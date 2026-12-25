import { useEffect, useRef, useState } from 'preact/hooks'
import { RoundTable, enamel } from './table'
import { AddTopic, Minutes } from './topics'
import { n, t, when } from './nc'
import { call } from './room'
import type { Person } from './types'
import { Avatar, Icon, Modal, Switch, attempt, focus, unsent } from './ui'

const MAIL = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>".]{2,}$/
/** Somebody from outside, from what was typed: an address, or "Some Body <address>". */
const outsider = (x: string): Person | null => { const m = x.trim().match(/^(.*?)\s*<([^>]+)>$/), mail = (m ? m[2] : x).trim().toLowerCase(), name = m ? m[1].replace(/"/g, '').trim() : ''; return MAIL.test(mail) ? { id: `mail:${mail}${name ? ' ' + name : ''}`, name: name || mail, mail } : null }

/** With `mail`, people without an account can be chosen, too. */
export function PeoplePicker({ value, set, exclude = [], mail }: { value: Person[], set: (p: Person[]) => void, exclude?: string[], mail?: boolean }) {
	const [q, setQ] = useState('')
	const [hits, setHits] = useState<Person[]>([]), [asked, setAsked] = useState(''), input = useRef<HTMLInputElement>(null)
	const [open, setOpen] = useState(false)
	const [at, setAt] = useState(0)
	useEffect(() => {
		if (!open) return
		const i = setTimeout(() => call<Person[]>('GET', '/people?q=' + encodeURIComponent(q) + (mail ? '&mail=1' : '')).then((h) => { setHits(h); setAsked(q); setAt(0) }).catch(() => setHits([])), 160)
		return () => clearTimeout(i)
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
		<input ref={input} value={q} placeholder={value.length ? '' : mail ? t('Names, groups or mail addresses') : t('Names or groups')} aria-label={t('Add people')} role="combobox" aria-expanded={open && list.length > 0} aria-controls="rtv-hits"
			onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onBlur={() => { if (mail && q.includes('@')) take(q); setTimeout(() => setOpen(false), 150) }} onPaste={(e) => { const x = e.clipboardData?.getData('text') ?? ''; if (mail && x.includes('@') && take(x)) e.preventDefault() }} onInput={(e) => { const x = e.currentTarget.value; if (mail && /[,;\s]$/.test(x) && take(x)) return; setQ(x); setOpen(true) }} // phones send no key for the comma
			onKeyDown={(e) => {
				if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setAt(Math.min(at + 1, list.length - 1)) }
				if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)) }
				if (e.key === 'Enter' && typed && !found.length) { e.preventDefault(); take(q); return }
				if (e.key === 'Enter' && q.trim()) e.preventDefault() // a half-written name must not send the form
				if (e.key === 'Enter' && open && list[at]) { e.preventDefault(); add(list[at]) }
				if (e.key === 'Backspace' && !q && value.length) set(value.slice(0, -1))
			}} />
		{open && list.length > 0 && <ul id="rtv-hits" role="listbox">{list.map((p, i) => <li key={p.id} role="option" aria-selected={i === at} onMouseDown={(e) => { e.preventDefault(); add(p) }}>{p.mail ? <i class="out"><Icon name="mail" /></i> : <Avatar id={p.group ? '' : p.id} name={p.name} size={26} />}{p.name}{p.group && <small>{t('Group')}</small>}{p.mail && <small>{p.name === p.mail ? t('Invite by mail, needs no account') : p.mail}</small>}</li>)}</ul>}
	</div>
}

/** What meetings are usually made of. Everything can still be changed after choosing one. */
const PATTERNS: { icon: string, name: () => string, points: () => [string, number][] }[] = [
	{ icon: '☀️', name: () => t('Daily round'), points: () => [[t('What is in the way?'), 8], [t('Who needs whom today?'), 5], [t('Anything else'), 2]] },
	{ icon: '👥', name: () => t('One on one'), points: () => [[t('How are you?'), 10], [t('What is going well, what is not?'), 10], [t('What do you need from me?'), 7], [t('Next steps'), 3]] },
	{ icon: '⚖️', name: () => t('Decision'), points: () => [[t('What exactly do we decide?'), 5], [t('The options'), 12], [t('What speaks against it?'), 8], [t('Decide'), 5]] },
	{ icon: '🔄', name: () => t('Looking back'), points: () => [[t('What went well?'), 10], [t('What was hard?'), 15], [t('What do we change?'), 15], [t('Who does what?'), 5]] },
	{ icon: '🚀', name: () => t('Project start'), points: () => [[t('Why are we doing this?'), 10], [t('Goal and limits'), 15], [t('Who does what?'), 10], [t('Risks'), 10], [t('Next steps'), 5]] },
	{ icon: '💡', name: () => t('Finding ideas'), points: () => [[t('The question'), 5], [t('Everyone writes silently'), 10], [t('Look at all ideas'), 15], [t('Choose the best three'), 10]] },
	{ icon: '🎓', name: () => t('Lesson'), points: () => [[t('What do we remember?'), 5], [t('New topic'), 15], [t('Practise in groups'), 15], [t('Questions'), 7], [t('What do we take with us?'), 3]] },
	{ icon: '🤝', name: () => t('Customer talk'), points: () => [[t('Getting to know each other'), 5], [t('What is it about?'), 15], [t('Our proposal'), 15], [t('Questions'), 7], [t('Next steps'), 3]] },
	{ icon: '🧭', name: () => t('Job interview'), points: () => [[t('Welcome'), 5], [t('About you'), 15], [t('About the work'), 10], [t('Your questions'), 10], [t('How it goes on'), 5]] },
	{ icon: '🏡', name: () => t('Family council'), points: () => [[t('What was nice?'), 5], [t('What is coming up?'), 10], [t('Wishes'), 10], [t('Who helps with what?'), 5]] },
]
type Own = { name: string, points: { title: string, minutes: number }[] }
const mineOf = (): Own[] => { try { const x = JSON.parse(localStorage.getItem('roundtable.patterns') ?? '[]'); return Array.isArray(x) ? x : [] } catch { return [] } }

const local = (s: number) => { const d = new Date(s * 1000); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) }

export function Composer({ onClose, onDone, start, people = [] }: { onClose: () => void, onDone: (token: string) => void, start?: number, people?: Person[] }) {
	const [mode, setMode] = useState<'meeting' | 'space'>('meeting'), [cast, setCast] = useState(false), [crowd, setCrowd] = useState<Person[]>([])
	const [name, setName] = useState('')
	const [who, setWho] = useState<Person[]>(people)
	const [points, setPoints] = useState<{ title: string, minutes: number }[]>([])
	const last = useRef<{ title: string, minutes: number } | null>(null), [own, setOwn] = useState(mineOf()), [chosen, choose] = useState('')
	const keep = (x: Own[]) => { setOwn(x); try { localStorage.setItem('roundtable.patterns', JSON.stringify(x)) } catch { /* private window */ } }
	const pick = (label: string, p: { title: string, minutes: number }[]) => { choose(label); setPoints(p); if (!name.trim() || name === chosen) setName(label) }
	const [at, setAt] = useState(start ?? (Math.ceil(Date.now() / 36e5) + 1) * 3600)
	const [slots, setSlots] = useState<{ start: number }[] | null>(null)
	const [guests, setGuests] = useState(false)
	const [lobby, setLobby] = useState(true)
	const [password, setPassword] = useState('')
	const [mail, setMail] = useState(true)
	const [shrink, setShrink] = useState(true)
	const [cal, setCal] = useState(true), [tape, setTape] = useState(false)
	const [busy, setBusy] = useState(false)
	const rows = useRef<HTMLUListElement>(null)
	const change = (i: number, x: Partial<{ title: string, minutes: number }>) => setPoints((all) => all.map((p, k) => k === i ? { ...p, ...x } : p))
	const out = [...who, ...(cast ? crowd : [])].some((p) => p.mail)
	const minutes = points.reduce((s, p) => s + p.minutes, 0) || 30
	useEffect(() => {
		if (mode !== 'meeting' || !who.length) { setSlots(null); return }
		const i = setTimeout(() => call('POST', '/slots', { members: who.filter((p) => !p.mail).map((p) => p.id), minutes, tz: Intl.DateTimeFormat().resolvedOptions().timeZone }).then(setSlots).catch(() => setSlots(null)), 500)
		return () => clearTimeout(i)
	}, [who, minutes, mode])
	const save = async (e: Event) => {
		e.preventDefault()
		const all = [...points, ...(last.current ? [last.current] : [])].filter((p) => p.title.trim())
		setBusy(true)
		await attempt(async () => {
			const r = await call('POST', '/rooms', {
				name: name.trim() || (who.length ? who.map((p) => p.name).join(', ') : t('Meeting')), kind: mode, cast, speakers: cast ? who.map((p) => p.id) : [], members: (cast ? [...who, ...crowd] : who).map((p) => p.id), points: mode === 'meeting' ? all : [],
				start: mode === 'meeting' ? at : 0, minutes: all.length ? 0 : 30, guests: guests || out, lobby, password, autoShrink: shrink, tape, calendar: cal, mail,
			})
			onDone(r.token); unsent(r.unsent)
		})
		setBusy(false)
	}
	return <Modal title={cast ? t('Plan a livestream') : mode === 'meeting' ? t('Plan a meeting') : t('New room')} onClose={onClose} wide>
		<form class="rtv-compose" onSubmit={save}>
			<div class="fields">
				<div class="rtv-seg" role="radiogroup" aria-label={t('Kind')}>
					<button type="button" role="radio" aria-checked={mode === 'meeting' && !cast} onClick={() => { setMode('meeting'); setCast(false) }}>{t('Meeting with a time')}</button>
					<button type="button" role="radio" aria-checked={mode === 'space'} onClick={() => { setMode('space'); setCast(false) }}>{t('Permanent room')}</button>
					<button type="button" role="radio" aria-checked={cast} onClick={() => { setMode('meeting'); setCast(true); setGuests(true); setLobby(false) }}><Icon name="cast" />{t('Livestream')}</button>
				</div>
				{cast && <p class="castnote"><Icon name="cast" /><span><b>{t('A few speak, everybody else watches')}</b>{t('The audience can clap, vote and send in questions. You read them first and decide which ones everybody sees.')}</span></p>}
				{mode === 'meeting' && !cast && <div class="f"><span id="rtv-pt">{t('Start from a template')}</span><div class="pats" role="group" aria-labelledby="rtv-pt">
					{own.map((x) => <span class="own" key={x.name}><button type="button" aria-pressed={chosen === x.name} onClick={() => pick(x.name, x.points)}><i>⭐</i>{x.name}</button><button type="button" class="rm" aria-label={t('Remove {name}', { name: x.name })} onClick={() => keep(own.filter((y) => y !== x))}><Icon name="x" /></button></span>)}
					{PATTERNS.map((x) => { const l = x.name(); return <button type="button" key={l} aria-pressed={chosen === l} onClick={() => pick(l, x.points().map(([title, minutes]) => ({ title, minutes })))}><i>{x.icon}</i>{l}</button> })}
				</div></div>}
				<label class="f"><span>{t('What is it about?')}</span><input ref={focus} value={name} maxLength={200} onInput={(e) => setName(e.currentTarget.value)} /></label>
				<div class="f"><span>{cast ? t('On stage with you') : t('Who')}</span><PeoplePicker mail value={who} set={setWho} exclude={crowd.map((p) => p.id)} />{!cast && <small>{t('For somebody without an account here, just write the mail address. The link in the mail is all they need.')}</small>}</div>
				{cast && <div class="f"><span>{t('Audience')}</span><PeoplePicker mail value={crowd} set={setCrowd} exclude={who.map((p) => p.id)} /></div>}
				{mode === 'meeting' && <>
					<div class="f"><span>{t('When')}</span>
						<input type="datetime-local" aria-label={t('When')} value={local(at)} onChange={(e) => { const d = new Date(e.currentTarget.value); if (+d) setAt(Math.floor(+d / 1000)) }} />
						{slots && slots.length > 0 && <div class="slots"><small>{t('Everyone is free')}</small>{slots.map((s) => <button type="button" class={s.start === at ? 'on' : ''} key={s.start} onClick={() => setAt(s.start)}>{when(s.start)}</button>)}</div>}
					</div>
					<div class="f"><span>{t('Topics and their minutes')}</span>
						{points.length > 0 && <ul class="rtv-tlist" ref={rows}>{points.map((p, i) => <li key={i} class={'k' + enamel(i, points.length)}><i /><input value={p.title} maxLength={250} aria-label={t('Topic')} onInput={(e) => change(i, { title: e.currentTarget.value })} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault() }} />
							<Minutes name={p.title} value={p.minutes} set={(minutes) => change(i, { minutes })} />
							<button type="button" class="rtv-ib" disabled={!i} aria-label={t('Move {title} up', { title: p.title })} onClick={() => setPoints(points.map((x, k) => k === i - 1 ? p : k === i ? points[i - 1] : x))}><Icon name="up" /></button>
							<button type="button" class="rtv-ib" aria-label={t('Remove {title}', { title: p.title })} onClick={() => setPoints(points.filter((_, k) => k !== i))}><Icon name="trash" /></button></li>)}</ul>}
						<AddTopic hint={t('For example: Budget')} add={(x) => setPoints((p) => [...p, ...x])} draft={(p) => { last.current = p }} />
						<small>{t('Set the minutes with − and +. The length of the meeting follows.')}</small>
					</div>
				</>}
				<Switch on={guests || out} set={setGuests} label={t('People without an account can join by link')} />
				{(guests || out) && <div class="sub">
					<Switch on={lobby} set={setLobby} label={t('Guests wait until someone lets them in')} />
					<label class="f"><span>{t('Password (optional)')}</span><input type="text" autocomplete="off" value={password} onInput={(e) => setPassword(e.currentTarget.value)} /></label>
				</div>}
				{!(mode === 'meeting' && cal) && who.length + crowd.length > 0 && <Switch on={mail} set={setMail} label={t('Send the invitation by mail too')} />}
				{mode === 'meeting' && <>
					<Switch on={cal} set={setCal} label={t('Put it into the calendar and invite everyone')} hint={t('Everybody gets the link to the video call by mail.')} />
					<Switch on={tape} set={setTape} label={t('Record every meeting')} hint={t('Everybody sees it, also before joining. The film is in the chat afterwards.')} />
					<Switch on={shrink} set={setShrink} label={t('Shorten the meeting when topics are settled')} hint={t('The calendar entry gets shorter for everybody.')} />
				</>}
			</div>
			{mode === 'meeting' && <aside>
				{!points.length && <div class="len"><strong>30</strong><span>{t('minutes')}</span></div>}
				{points.length ? <RoundTable points={points.map((p, i) => ({ ...p, id: i + 1, state: 'open' }))} height={330} onPick={(i) => rows.current?.querySelectorAll<HTMLInputElement>('li > input')[i - 1]?.focus()} />
					: <><RoundTable points={[]} height={250} /><p>{t('Every topic gets a place at the round table. The more minutes, the wider it is.')}</p></>}
				{points.length > 0 && !!name.trim() && !own.some((x) => x.name === name.trim()) && !PATTERNS.some((x) => x.name() === name.trim()) && <button type="button" class="rtv-btn s" onClick={() => { keep([{ name: name.trim(), points }, ...own].slice(0, 12)); choose(name.trim()) }}>{t('Keep as a template')}</button>}
			</aside>}
			<footer><button type="button" class="rtv-btn" onClick={onClose}>{t('Cancel')}</button><button class="rtv-btn go" disabled={busy}>{mode === 'meeting' ? t('Plan it') : t('Create room')}</button></footer>
		</form>
	</Modal>
}
