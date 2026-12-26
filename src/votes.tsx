import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { burst } from './burst'
import { still } from './gl'
import type { Call } from './media/call'
import { n, t } from './nc'
import type { RoomConn } from './room'
import type { Session } from './types'
import { Avatar, Icon, Switch, attempt, focus, toast } from './ui'

/** What comes from another browser: one line, no control or direction signs, never longer than allowed. */
const clip = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max * 4).replace(/[\u202a-\u202e\u2066-\u2069]/g, '').replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max).trim() : '')
const int = (x: unknown, max: number): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) <= max
const age = (x: unknown) => Date.now() - (int(x, 864e5) ? x : 0)

/** Who sits in this call, and in this group, right now. */
const here = (c: Call, g: number) => new Set([c.conn.sid, ...c.conn.sessions.filter((s) => s.inCall && (s.group ?? 0) === g).map((s) => s.sid), ...(c.conn.cast?.seats ?? []).map((s) => s.sid)])
const face = (c: Call, sid: string) => { const s = c.conn.sessions.find((x) => x.sid === sid) ?? c.conn.cast?.seats?.find((x) => x.sid === sid), me = sid === c.conn.sid ? c.conn.state?.me : undefined; return { id: s?.actor ?? me?.id ?? '', name: s?.name ?? me?.name ?? '' } }
const moderates = (c: Call, sid: string) => { const id = face(c, sid).id; return !!id && !!c.conn.state?.members.some((m) => m.id === id && m.role !== 'member') }
/** The asker and moderators lead. Has the asker left, anybody may, or it would stay open for ever. */
/** Somebody who only watches a livestream answers, but never leads. */
const watches = (c: Call, sid: string) => !!c.conn.cast && (sid === c.conn.sid ? c.conn.seat : !c.conn.sessions.some((s) => s.sid === sid))
const may = (c: Call, g: number, sid: string, owner: string) => !watches(c, sid) && (sid === owner || moderates(c, sid) || !here(c, g).has(owner))
const noted = (conn: RoomConn, body: string) => !!conn.state?.moments.some((m) => m.body === body && m.callId === conn.state?.call?.id)

/* Polls */

interface Face { sid: string, id: string, name: string, v: number[] }
/** The official result: counted once by whoever closed the poll, so that everybody reads the same numbers. */
interface End { n: number[], t: number, of: number, c: string, at: number, faces: Face[] }
export interface Poll { id: string, by: string, q: string, a: string[], many: boolean, secret: boolean, late: boolean, shown: boolean, at: number, got: number, votes: Record<string, number[]>, end: End | null }
export interface PollRules { many?: boolean, secret?: boolean, late?: boolean }

const ownerOf = (id: string) => id.slice(id.indexOf('-') + 1)
const wire = (p: Poll) => ({ id: p.id, by: p.by, q: p.q, a: p.a, m: +p.many, h: +p.secret, l: +p.late, s: +p.shown, e: Date.now() - p.at })
function read(d: any): Poll | null {
	const id = typeof d.id === 'string' && /^[0-9a-z]{1,14}-[^\s]{1,100}$/.test(d.id) ? d.id as string : '', q = clip(d.q, 200), a = Array.isArray(d.a) && d.a.length >= 2 && d.a.length <= 6 ? d.a.map((x: unknown) => clip(x, 80)) as string[] : []
	return id && q && a.length && a.every(Boolean) ? { id, q, a, by: clip(d.by, 60), many: !!d.m, secret: !!d.h, late: !!d.l, shown: !!d.s, at: age(d.e), got: Date.now(), votes: {}, end: null } : null
}
function readEnd(d: any, len: number): End | null {
	return Array.isArray(d.n) && d.n.length === len && int(d.t, 999) && int(d.of, 999) && d.n.every((x: unknown) => int(x, d.t)) && typeof d.c === 'string' && d.c && d.c.length <= 100 ? { n: [...d.n], t: d.t, of: Math.max(d.t, d.of), c: d.c, at: age(d.g), faces: [] } : null
}
const count = (p: Poll, faces: Face[]) => p.a.map((_, i) => faces.filter((f) => f.v.includes(i)).length)
const result = (p: Poll, by: number[]) => `${p.q}${/[?!.:…]$/.test(p.q) ? '' : ':'} ${p.a.map((x, i) => `${x} ${by[i]}`).join(', ')}`

/** Survives leaving and coming back in the same window: the others count on the asker to know the poll. */
const kept = new WeakMap<RoomConn, { room: number, group: number, p: Poll | null }>()

/** One poll at a time. It lives only in the browsers of this call. */
export function usePoll(call: Call, group: number) {
	const [p, set] = useState<Poll | null>(null), [aside, setAside] = useState(false), now = useRef(p), over = useRef(new Map<string, Poll>()), answered = useRef(0), g = useRef(group), fresh = useRef(true)
	g.current = group
	const me = () => call.conn.sid, send = (d: any) => call.transport?.send(d), present = () => here(call, g.current), can = (sid: string, id: string) => may(call, g.current, sid, ownerOf(id))
	const remember = (x: Poll) => { over.current.set(x.id, x); if (over.current.size > 20) over.current.delete(over.current.keys().next().value!) }
	const put = (x: Poll | null) => { now.current = x; if (x?.end) remember(x); set(x); kept.set(call.conn, { room: call.conn.state?.call?.id ?? 0, group: g.current, p: x }) }
	const facesOf = (x: Poll): Face[] => { const s = present(); return Object.keys(x.votes).filter((k) => s.has(k)).map((sid) => ({ sid, ...face(call, sid), v: x.votes[sid] })) }
	/** Only one speaks for the poll: the asker, or everybody once the asker is gone. */
	const speaks = (sid: string) => sid === me() || !present().has(sid)
	const tellEnd = (x: Poll) => { const e = x.end!; if (speaks(e.c) && can(me(), x.id)) send({ ...wire(x), k: 'vx', n: e.n, t: e.t, of: e.of, c: e.c, g: Date.now() - e.at }) }
	/** Somebody still votes on what is closed: their browser missed the end. */
	const correct = (old: Poll) => { if (Date.now() - answered.current > 2000) { answered.current = Date.now(); tellEnd(old) } }
	const tell = (x: Poll) => {
		if (x.end) { if (Date.now() - x.end.at < 60_000) tellEnd(x); return }
		if (speaks(ownerOf(x.id)) || (x.late && x.shown && can(me(), x.id))) send({ k: 'vq', ...wire(x) })
		if (x.votes[me()]) send({ k: 'vp', id: x.id, v: x.votes[me()] })
	}
	/** Everybody has voted: the asker's browser turns the result over for all, so it can not differ from one to the next. */
	const check = () => {
		const x = now.current
		if (!x || x.end || !x.late || x.shown || !speaks(ownerOf(x.id))) return
		const s = [...present()]
		if (s.length > 1 && s.every((k) => x.votes[k])) { const y = { ...x, shown: true }; put(y); tell(y) }
	}
	useEffect(() => {
		const off = [
			call.on('vq', (from, d) => {
				const x = read(d), cur = now.current
				if (!x) return
				const old = over.current.get(x.id)
				if (old) { correct(old); return }
				if (cur?.id === x.id) { if (x.shown && !cur.shown && can(from, x.id)) put({ ...cur, shown: true }); return }
				// Nobody speaks for an asker who is here and can speak for themselves.
				if (from !== ownerOf(x.id) && present().has(ownerOf(x.id))) return
				// Two at the same time: the older one stays. One that is well under way is not pushed aside at all.
				if (cur && !cur.end) { const gap = x.at - cur.at; if (Date.now() - cur.got > 6000 || (Math.abs(gap) > 1500 ? gap > 0 : x.id > cur.id)) return }
				put(x); setAside(false)
			}),
			call.on('vp', (from, d) => {
				const x = now.current, old = over.current.get(d.id)
				if (old) { correct(old); return }
				if (!x || x.end || x.id !== d.id || !Array.isArray(d.v) || d.v.length > (x.many ? x.a.length : 1) || !d.v.every((i: unknown) => int(i, x.a.length - 1))) return
				const v = [...new Set<number>(d.v)].sort(), votes = { ...x.votes }
				if (v.join() === (votes[from] ?? []).join()) return
				if (v.length) votes[from] = v; else delete votes[from]
				put({ ...x, votes }); check()
			}),
			call.on('vx', (from, d) => {
				const x = read(d), e = x && readEnd(d, x.a.length), cur = now.current
				if (!x || !e || (from !== e.c && present().has(e.c)) || !can(from, x.id)) return
				const old = over.current.get(x.id)
				if (old && old.end!.c <= e.c) return // two closed it at once: all settle on the same count
				const seen = cur?.id === x.id ? cur : null
				if (seen) e.faces = seen.end?.faces ?? facesOf(seen)
				const y = { ...(seen ?? x), shown: true, end: e }
				if (seen || (!old && !cur)) put(y); else remember(y)
			}),
		]
		let beat = 0
		const i = setInterval(() => { check(); const x = now.current ?? [...over.current.values()].pop(); if (++beat % 3 === 0 && x) tell(x) }, 1000) // also what this window has put away: newcomers hear the result from whoever closed it
		return () => { off.forEach((f) => f()); clearInterval(i) }
	}, [call])
	useEffect(() => {
		const k = fresh.current ? kept.get(call.conn) : undefined
		fresh.current = false; over.current.clear(); setAside(false)
		// Only the asker brings it back; everybody else hears it from the others, and whether it is still open.
		put(k?.p && k.room && k.room === call.conn.state?.call?.id && k.group === group && ownerOf(k.p.id) === me() ? k.p : null)
	}, [call, group]) // what a group votes on stays in the group
	const faces = p ? p.end?.faces ?? facesOf(p) : []
	return { p, aside, faces, mine: p?.votes[me()], may: !!p && can(me(), p.id), visible: !!p && (!!p.end || (!call.seat && (p.shown || !p.late))), // the audience does not see every vote, only the count of whoever closes the poll
		n: p ? p.end?.n ?? count(p, faces) : [], t: p?.end?.t ?? faces.length, of: p?.end?.of ?? present().size,
		ask: (q: string, a: string[], rules: PollRules = {}) => {
			if (now.current && !now.current.end) return false
			const x = read({ id: `${Date.now().toString(36)}-${me()}`, by: call.conn.state?.me.name, q, a, m: rules.many, h: rules.secret, l: rules.late, e: 0 })
			if (!x) return false
			put(x); setAside(false); tell(x); return true
		},
		vote: (v: number[], id = now.current?.id) => {
			const x = now.current
			if (!x || x.end || x.id !== id) return
			const votes = { ...x.votes }
			if (v.length) votes[me()] = [...v].sort(); else delete votes[me()]
			put({ ...x, votes }); send({ k: 'vp', id: x.id, v }); check()
		},
		show: () => { const x = now.current; if (x && !x.end && can(me(), x.id)) { const y = { ...x, shown: true }; put(y); tell(y) } },
		close: () => {
			const x = now.current
			if (!x || x.end || !can(me(), x.id)) return
			const f = facesOf(x), y = { ...x, shown: true, end: { n: count(x, f), t: f.length, of: present().size, c: me(), at: Date.now(), faces: f } }
			put(y); tellEnd(y)
		},
		/** Only for this window: an open poll waits at the edge, a finished one is gone. */
		dismiss: () => { if (now.current?.end) put(null); else setAside(true) },
		open: () => setAside(false) }
}

const cheered = new Set<string>()
export function PollView({ x, conn }: { x: ReturnType<typeof usePoll>, conn: RoomConn, all: Session[] }) {
	if (!x.p) return null
	if (x.aside && !x.p.end) return <button class="rtv-poll tab" onClick={x.open}><Icon name="list" /><span>{x.p.q}</span>{!x.mine && <i>{t('Your vote is missing')}</i>}</button>
	return <PollCard key={x.p.id} x={x} conn={conn} />
}

function PollCard({ x, conn }: { x: ReturnType<typeof usePoll>, conn: RoomConn }) {
	const p = x.p!, end = p.end, box = useRef<HTMLElement>(null), byKey = useRef(false), later = useRef(0)
	const [draft, setDraft] = useState<number[] | null>(null), [say, setSay] = useState(''), [busy, setBusy] = useState(false)
	const sel = draft ?? x.mine ?? [], top = Math.max(0, ...x.n), body = result(p, x.n), done = !!end && noted(conn, body)
	const agree = !!end && end.t > 1 && end.t === end.of && end.n.filter(Boolean).length === 1 && top === end.t
	const told = !!end || (p.late && p.shown)
	useEffect(() => { setSay(told ? `${end ? t('Result') : t('So far')}: ${body}` : `${t('{name} asks', { name: p.by })}: ${p.q}`) }, [told, !!end])
	useEffect(() => {
		if (!agree || cheered.has(p.id) || Date.now() - end!.at > 15_000) return
		cheered.add(p.id)
		const host = box.current?.closest<HTMLElement>('.rtv-stage')
		if (host) burst(host, 0.5, 0.7)
	}, [agree])
	const commit = (v: number[]) => { clearTimeout(later.current); x.vote(v, p.id); setDraft(null) }
	const pick = (i: number) => {
		if (p.many) { setDraft(sel.includes(i) ? sel.filter((k) => k !== i) : [...sel, i].sort()); return }
		// The arrow keys walk over every answer on the way; only where they rest is the vote.
		if (byKey.current) { setDraft([i]); clearTimeout(later.current); later.current = window.setTimeout(() => commit([i]), 800) } else commit([i])
	}
	const note = async (kind: 'note' | 'decision') => { setBusy(true); if (await attempt(() => conn.act('POST', '/moments', { kind, body }))) toast(t('It is in the meeting notes.')); setBusy(false) }
	const inner = (a: string, i: number) => { const sits = p.secret ? [] : x.faces.filter((f) => f.v.includes(i)).slice(0, Math.min(40, x.n[i])); return <>
		<span class="a" dir="auto">{a}</span>{x.visible && <b class="c">{x.n[i]}<small>{x.t ? Math.round((x.n[i] / x.t) * 100) : 0} %</small></b>}
		{x.visible && <span class="track" aria-hidden="true"><span class="bar" style={{ width: `${x.t ? (x.n[i] / x.t) * 100 : 0}%` }}>{sits.map((f, k) => <span key={f.sid} class="sit" style={{ left: `${((k + 0.5) / sits.length) * 100}%` }}><Avatar id={f.id} name={f.name} size={30} /></span>)}</span></span>}
		{end && sits.length > 0 && <span class="sr">{sits.map((f) => f.name).join(', ')}</span>}</> }
	const cls = (i: number) => 'row' + (x.visible && top > 0 && x.n[i] === top ? ' lead' : '') + (sel.includes(i) ? ' mine' : '')
	return <section ref={box} class={`rtv-poll card${x.visible ? ' res' : ''}${end ? ' end' : ''}${agree ? ' agree' : ''}`} aria-label={t('Poll')}>
		<button class="rtv-ib x" aria-label={end ? t('Close') : t('Put aside')} title={end ? t('Close') : t('Put aside')} onClick={x.dismiss}><Icon name={end ? 'x' : 'minus'} /></button>
		<small>{end ? t('Result') : t('{name} asks', { name: p.by })}{p.secret && <span title={t('Names are not shown. The votes still travel directly between the browsers of this call.')}> · {t('only numbers, no names')}</span>}</small><h3 dir="auto">{p.q}</h3>
		<p class="sr" role="status" aria-live="polite">{say}</p>
		{end ? <ul class="rows">{p.a.map((a, i) => <li key={i} class={cls(i)}>{inner(a, i)}</li>)}</ul>
			: <fieldset class="rows" onKeyDown={() => { byKey.current = true }} onPointerDown={() => { byKey.current = false }}><legend class="sr">{p.q}{p.many ? ` (${t('several answers possible')})` : ''}</legend>
				{p.a.map((a, i) => <label key={i} class={cls(i)}><input type={p.many ? 'checkbox' : 'radio'} name="rtv-poll" checked={sel.includes(i)} onChange={() => pick(i)} /><i class={p.many ? 'sq' : ''}><Icon name="check" /></i>{inner(a, i)}</label>)}</fieldset>}
		{!x.visible && !p.secret && x.faces.length > 0 && <div class="been" aria-hidden="true">{x.faces.slice(0, 14).map((f) => <Avatar key={f.sid} id={f.id} name={f.name} size={26} />)}</div>}
		{agree ? <p class="info all"><Icon name="spark" />{t('You all agree.')}</p> : <p class="info">{end && !end.t ? t('Nobody voted.') : t('{a} of {b} have voted', { a: x.t, b: x.of })}{!x.visible && ` · ${t('The result shows when everybody has voted.')}`}</p>}
		<div class="acts">
			{!end && p.many && <button class="rtv-btn s go" disabled={!draft || draft.join() === (x.mine ?? []).join()} onClick={() => commit(sel)}>{x.mine ? t('Change my vote') : t('Vote')}</button>}
			{!end && x.may && !x.visible && <button class="rtv-btn s" onClick={x.show}>{t('Turn the result over')}</button>}
			{!end && x.may && <button class="rtv-btn s" onClick={x.close}><Icon name="check" />{t('Close the poll')}</button>}
			{end && end.t > 0 && conn.member && (done ? <span class="ok"><Icon name="check" />{t('In the meeting notes')}</span> : <>
				<button class="rtv-btn s" disabled={busy} onClick={() => note('decision')}><Icon name="decide" />{t('Write down as a decision')}</button>
				<button class="rtv-btn s" disabled={busy} onClick={() => note('note')}><Icon name="edit" />{t('Into the meeting notes')}</button></>)}
		</div></section>
}

export function PollAsk({ ask, close }: { ask: (q: string, a: string[], rules: PollRules) => boolean, close: () => void }) {
	const [q, setQ] = useState(''), [a, setA] = useState(['', '']), [many, setMany] = useState(false), [secret, setSecret] = useState(false), [late, setLate] = useState(false), form = useRef<HTMLFormElement>(null)
	const room = (l: string[]) => { const x = l.map((s) => s.slice(0, 80)); while (x.length > 2 && !x[x.length - 1].trim() && !x[x.length - 2].trim()) x.pop(); while (x.length < 2 || (x.length < 6 && x[x.length - 1].trim())) x.push(''); return x.slice(0, 6) }
	// Left empty it is a yes or no; the same answer twice counts once.
	const given = a.map((s) => clip(s, 80)).filter((s, i, l) => s && l.findIndex((o) => o.toLowerCase() === s.toLowerCase()) === i), answers = a.some((s) => s.trim()) ? given : [t('Yes'), t('No')]
	const ready = !!clip(q, 200) && answers.length > 1
	/** A list from anywhere, pasted into one field, fills the fields below as well. */
	const paste = (e: ClipboardEvent, at: number) => {
		const lines = (e.clipboardData?.getData('text') ?? '').split(/\r?\n/).map((s) => clip(s.replace(/^\s*([-*•–]|\d{1,2}[.)])\s+/, ''), 200)).filter(Boolean)
		if (lines.length < 2) return
		e.preventDefault()
		const first = at < 0 && !q.trim() ? lines.shift()! : ''
		if (first) setQ(first)
		setA((l) => { const x = [...l]; let i = Math.max(0, at); for (const s of lines) { while (i < 6 && x[i]?.trim()) i++; if (i < 6) x[i] = s } return room(Array.from(x, (s) => s ?? '')) })
	}
	const next = (e: KeyboardEvent) => {
		const el = e.currentTarget as HTMLInputElement
		if (e.key !== 'Enter' || e.isComposing || !el.value.trim()) return
		const all = [...form.current!.querySelectorAll<HTMLInputElement>('input.f')], to = all[all.indexOf(el) + 1]
		if (to) { e.preventDefault(); to.focus() }
	}
	return <div class="rtv-round rtv-poll ask" onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }}><button class="rtv-ib x" aria-label={t('Close')} onClick={close}><Icon name="x" /></button><h3>{t('Poll')}</h3>
		<form ref={form} onSubmit={(e) => { e.preventDefault(); if (!ready) return; if (ask(clip(q, 200), answers, { many, secret, late })) close(); else toast(t('Another poll is running. Ask yours when it has ended.')) }}>
			<input class="f" ref={focus} value={q} maxLength={200} placeholder={t('Your question')} aria-label={t('Your question')} onKeyDown={next} onPaste={(e) => paste(e, -1)} onInput={(e) => setQ(e.currentTarget.value)} />
			<div class="list">{a.map((s, i) => <input key={i} class="f" value={s} maxLength={80} placeholder={i > 1 || a.some((y) => y.trim()) ? t('Answer {n}', { n: i + 1 }) : i ? t('No') : t('Yes')} aria-label={t('Answer {n}', { n: i + 1 })} onKeyDown={next} onPaste={(e) => paste(e, i)} onInput={(e) => { const v = e.currentTarget.value; setA((l) => room(l.map((o, k) => (k === i ? v : o)))) }} />)}</div>
			<div class="how"><Switch on={many} set={setMany} label={t('Several answers possible')} />
				<Switch on={secret} set={setSecret} label={t('Secret: only numbers')} hint={t('Names are not shown. The votes still travel directly between the browsers of this call.')} />
				<Switch on={late} set={setLate} label={t('Show the result later')} hint={t('When everybody has voted, or when you turn it over.')} /></div>
			<button class="rtv-btn go" disabled={!ready}>{t('Ask everybody')}</button></form></div>
}

/* Questions */

interface Q { id: string, b: string, z: boolean, d: boolean, by: string, who: string, at: number }
export interface Question extends Q { up: number, voted: boolean, mine: boolean, may: boolean, drop: boolean }
const EACH = 12, ALL = 100
const askerOf = (id: string) => id.slice(0, id.lastIndexOf(':'))
const boards = new WeakMap<RoomConn, { room: number, group: number, qs: Map<string, Q>, votes: Map<string, Set<string>> }>()

/** Questions from the room. Every browser repeats its own questions and votes; for those who left, the others do. */
export function useQuestions(call: Call, group: number) {
	const [, tickle] = useState(0), qs = useRef(new Map<string, Q>()), votes = useRef(new Map<string, Set<string>>()), gone = useRef(new Set<string>()), seen = useRef(new Map<string, number>()), last = useRef(0), g = useRef(group), fresh = useRef(true)
	g.current = group
	const me = () => call.conn.sid, send = (d: any) => call.transport?.send(d), present = () => here(call, g.current)
	const draw = () => { boards.set(call.conn, { room: call.conn.state?.call?.id ?? 0, group: g.current, qs: qs.current, votes: votes.current }); tickle((x) => x + 1) }
	const from = (sid: string) => [...qs.current.values()].filter((q) => askerOf(q.id) === sid)
	const add = (q: Q) => {
		if (qs.current.has(q.id) || gone.current.has(q.id) || qs.current.size >= ALL) return false
		const own = from(askerOf(q.id))
		if (own.length >= EACH) { const old = own.filter((o) => o.d).sort((a, b) => a.at - b.at)[0]; if (!old) return false; qs.current.delete(old.id) }
		qs.current.set(q.id, q); return true
	}
	const remove = (id: string) => { if (gone.current.size > 500) gone.current.clear(); gone.current.add(id); qs.current.delete(id) }
	const tellMine = () => { const l = from(me()); if (l.length) send({ k: 'ql', l: l.map((q) => ({ i: +q.id.slice(q.id.lastIndexOf(':') + 1), b: q.b, z: +q.z, d: +q.d, e: Date.now() - q.at })) }) }
	const tellVotes = () => send({ k: 'qu', l: [...votes.current.get(me()) ?? []].filter((id) => qs.current.has(id)).slice(0, ALL) })
	const tellLeft = () => { const s = present(), l = [...qs.current.values()].filter((q) => !s.has(askerOf(q.id))); for (let i = 0; i < l.length; i += 20) send({ k: 'qr', l: l.slice(i, i + 20).map((q) => ({ id: q.id, b: q.b, z: +q.z, d: +q.d, by: q.by, e: Date.now() - q.at })) }) }
	const list = (d: any, max: number): any[] => (Array.isArray(d.l) ? d.l.slice(0, max).filter((x: unknown) => x !== null && x !== undefined) : [])
	useEffect(() => {
		const off = [
			call.on('ql', (sid, d) => {
				let news = false
				for (const x of list(d, EACH)) {
					const b = clip(x.b, 300), id = `${sid}:${x.i}`, old = qs.current.get(id)
					if (!b || !int(x.i, 1e14)) continue
					if (old) { if (old.d !== !!x.d) { qs.current.set(id, { ...old, d: !!x.d }); news = true } continue }
					const f = x.z ? { id: '', name: '' } : face(call, sid)
					news = add({ id, b, z: !!x.z, d: !!x.d, by: f.name, who: f.id, at: age(x.e) }) || news
				}
				if (news) draw()
			}),
			call.on('qr', (_, d) => {
				const s = present(); let news = false
				for (const x of list(d, 20)) {
					const b = clip(x.b, 300)
					if (!b || typeof x.id !== 'string' || !/^\S{1,100}:\d{1,15}$/.test(x.id) || s.has(askerOf(x.id))) continue
					news = add({ id: x.id, b, z: !!x.z, d: !!x.d, by: x.z ? '' : clip(x.by, 60), who: '', at: age(x.e) }) || news
				}
				if (news) draw()
			}),
			call.on('qu', (sid, d) => {
				const v = new Set<string>(list(d, ALL).filter((x) => typeof x === 'string' && x.length <= 120)), old = votes.current.get(sid)
				if (old && old.size === v.size && [...v].every((x) => old.has(x))) return
				votes.current.set(sid, v); draw()
			}),
			call.on('qd', (sid, d) => {
				const q = qs.current.get(d.id)
				if (!q || q.d === !!d.on || !may(call, g.current, sid, askerOf(q.id))) return
				qs.current.set(q.id, { ...q, d: !!d.on }); draw()
				if (askerOf(q.id) === me()) tellMine()
			}),
			call.on('qx', (sid, d) => { if (typeof d.id === 'string' && d.id.length <= 120 && (askerOf(d.id) === sid || moderates(call, sid))) { const had = qs.current.has(d.id); remove(d.id); if (had) draw() } }),
		]
		let beat = 0
		const i = setInterval(() => {
			const s = present(), at = Date.now()
			for (const k of s) if (!seen.current.has(k)) seen.current.set(k, at)
			for (const k of seen.current.keys()) if (!s.has(k)) seen.current.delete(k)
			// Often while somebody is new, now and then otherwise, in case something got lost.
			const young = [...seen.current].some(([k, a]) => k !== me() && at - a < 20_000)
			beat++
			if (qs.current.size && (young ? beat % 3 === 0 : beat % 15 === 0)) { tellMine(); tellVotes(); if (young) tellLeft() }
		}, 1000)
		return () => { off.forEach((f) => f()); clearInterval(i) }
	}, [call])
	useEffect(() => {
		const k = fresh.current ? boards.get(call.conn) : undefined, same = !!k && !!k.room && k.room === call.conn.state?.call?.id && k.group === group
		fresh.current = false; gone.current.clear(); seen.current.clear()
		qs.current = same ? k!.qs : new Map(); votes.current = same ? k!.votes : new Map()
		draw()
	}, [call, group])
	const s = present(), mine = votes.current.get(me())
	const all: Question[] = [...qs.current.values()].map((q) => { const a = askerOf(q.id); let up = 0; votes.current.forEach((v, sid) => { if (sid !== a && s.has(sid) && v.has(q.id)) up++ }); return { ...q, up, voted: !!mine?.has(q.id), mine: a === me(), may: may(call, group, me(), a), drop: a === me() || moderates(call, me()) } })
	all.sort((a, b) => +a.d - +b.d || b.up - a.up || a.at - b.at || (a.id < b.id ? -1 : 1))
	return { list: all, open: all.filter((q) => !q.d).length,
		/** False when there is no room for one more. */
		ask: (text: string, anonymous = false) => {
			const b = clip(text, 300), f = anonymous ? { id: '', name: '' } : face(call, me())
			last.current = Math.max(Date.now(), last.current + 1)
			if (!b || !add({ id: `${me()}:${last.current}`, b, z: anonymous, d: false, by: f.name, who: f.id, at: Date.now() })) return false
			draw(); tellMine(); return true
		},
		up: (id: string) => { if (!qs.current.has(id) || askerOf(id) === me()) return; const v = new Set(votes.current.get(me())); if (!v.delete(id)) v.add(id); votes.current.set(me(), v); draw(); tellVotes() },
		/** Marks as answered, or opens it again. */
		done: (id: string) => { const q = qs.current.get(id); if (!q || !may(call, g.current, me(), askerOf(id))) return; qs.current.set(id, { ...q, d: !q.d }); draw(); send({ k: 'qd', id, on: !q.d }) },
		drop: (id: string) => { if (askerOf(id) !== me() && !moderates(call, me())) return; remove(id); draw(); send({ k: 'qx', id }) } }
}

export function Questions({ x, conn }: { x: ReturnType<typeof useQuestions>, conn: RoomConn, all: Session[] }) {
	const [text, setText] = useState(''), [quiet, setQuiet] = useState(false), [busy, setBusy] = useState(''), ul = useRef<HTMLUListElement>(null), was = useRef(new Map<string, number>()), hot = useRef<HTMLElement | null>(null)
	const add = () => { if (!text.trim()) return; if (x.ask(text, quiet)) setText(''); else toast(t('That is enough for now. Wait until some questions are answered.')) }
	// Whoever gains votes glides up past the others, and the keyboard stays where it was.
	useLayoutEffect(() => {
		const now = new Map<string, number>(), calm = still()
		x.list.forEach((q, i) => {
			const el = ul.current?.children[i] as HTMLElement | undefined
			if (!el) return
			const a = was.current.get(q.id), b = el.offsetTop
			now.set(q.id, b)
			if (!calm && a !== undefined && Math.abs(a - b) > 2) el.animate([{ transform: `translateY(${a - b}px)` }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' })
		})
		was.current = now
		if (hot.current?.isConnected && document.activeElement === document.body) hot.current.focus({ preventScroll: true })
		hot.current = null
	})
	const act = (e: Event, f: () => void) => { hot.current = e.currentTarget as HTMLElement; f() }
	const note = async (q: Question) => { setBusy(q.id); if (await attempt(() => conn.act('POST', '/moments', { kind: 'question', body: q.b }))) toast(t('It is in the meeting notes.')); setBusy('') }
	return <div class="rtv-qs">
		<form onSubmit={(e) => { e.preventDefault(); add() }}>
			<textarea rows={2} value={text} maxLength={300} placeholder={t('What would you like to know?')} aria-label={t('Your question')} onInput={(e) => setText(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); add() } }} />
			<div class="foot"><Switch on={quiet} set={setQuiet} label={t('Without my name')} /><button class="rtv-btn s go" disabled={!text.trim()}>{t('Ask')}</button></div>
			{quiet && <small>{t('Nobody sees your name next to it. The browsers of the others still receive it from yours.')}</small>}
		</form>
		<p class="sum" role="status">{x.open > 0 ? n('%n open question', '%n open questions', x.open) : ''}</p>
		{x.list.length === 0 && <p class="none">{t('No questions yet. Ask one, and the others can vote it up.')}</p>}
		<ul ref={ul}>{x.list.map((q) => { const by = q.mine ? (q.z ? t('You, without your name') : t('You')) : q.z ? t('Without a name') : q.by; return <li key={q.id} class={q.d ? 'done' : ''}>
			<button class="up" aria-pressed={q.voted} disabled={q.mine || q.d} aria-label={`${t('I want to know that too')} (${q.up})`} title={q.mine ? t('The others can vote for your question') : t('I want to know that too')} onClick={(e) => act(e, () => x.up(q.id))}><Icon name={q.d ? 'check' : 'up'} /><b key={q.up}>{q.up}</b></button>
			<div><p dir="auto">{q.b}</p><small>{!q.z && <Avatar id={q.who} name={q.by} size={18} />}<span>{by}{q.d && ` · ${t('Answered')}`}</span></small>
				<div class="acts">
					{q.may && <button onClick={(e) => act(e, () => x.done(q.id))}><Icon name={q.d ? 'back' : 'check'} />{q.d ? t('Still open') : t('Answered')}</button>}
					{conn.member && !q.d && !(q.mine && q.z) && (noted(conn, q.b) ? <span class="ok"><Icon name="check" />{t('In the meeting notes')}</span> : <button disabled={busy === q.id} onClick={(e) => act(e, () => note(q))}><Icon name="edit" />{t('Into the meeting notes')}</button>)}
					{q.drop && <button class="bin" aria-label={t('Delete')} title={t('Delete')} onClick={() => x.drop(q.id)}><Icon name="trash" /></button>}
				</div></div></li> })}</ul></div>
}
