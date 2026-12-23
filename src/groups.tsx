import { useEffect, useRef, useState } from 'preact/hooks'
import type { Call } from './media/call'
import { clock, n, t } from './nc'
import type { RoomConn } from './room'
import type { Session, State } from './types'
import { Avatar, Icon, Switch, attempt, focus, toast } from './ui'

export const groupHue = (g: number) => (g - 1) % 6
const place = (conn: RoomConn, sid: string, to: number) => attempt(() => conn.act('POST', '/groups/move', { sid, to }))

/** Each group is a small table seen from above, with its people around it. */
function Island({ g, who, conn, s, mine }: { g: number, who: Session[], conn: RoomConn, s: State, mine: number }) {
	const x = s.call!.groups!, [over, setOver] = useState(false)
	const may = conn.moderator || x.free, help = x.help.includes(g), found = x.results.find((r) => r.group === g)
	return <section class={`rtv-isle g${groupHue(g)}${over ? ' over' : ''}${help ? ' help' : ''}`} onDragOver={(e) => { if (conn.moderator) { e.preventDefault(); setOver(true) } }} onDragLeave={() => setOver(false)}
		onDrop={(e) => { e.preventDefault(); setOver(false); const sid = e.dataTransfer?.getData('text/plain'); if (sid) place(conn, sid, g) }}>
		<div class="disc" aria-hidden="true"><b>{g}</b>{who.map((p, i) => { const a = (i / Math.max(1, who.length)) * 2 * Math.PI - Math.PI / 2; return <span key={p.sid} style={{ left: `${50 + 40 * Math.cos(a)}%`, top: `${50 + 40 * Math.sin(a)}%` }}><Avatar id={p.actor} name={p.name} size={34} /></span> })}</div>
		<div class="txt"><h3>{t('Group {n}', { n: g })}{help && <em><Icon name="hand" />{t('asks for help')}</em>}</h3>
			<ul>{who.map((p) => <li key={p.sid} draggable={conn.moderator} onDragStart={(e) => e.dataTransfer?.setData('text/plain', p.sid)}><span>{p.name}</span>{conn.moderator && <select aria-label={t('Move {name}', { name: p.name })} value={g} onChange={(e) => place(conn, p.sid, +e.currentTarget.value)}><option value={0}>{t('Main room')}</option>{Array.from({ length: x.count }, (_, i) => <option key={i} value={i + 1}>{t('Group {n}', { n: i + 1 })}</option>)}</select>}</li>)}{who.length === 0 && <li class="none">{t('Nobody here')}</li>}</ul>
			{found?.body && <p class="res">{found.body}</p>}
			{may && mine !== g && <button class="rtv-btn s" onClick={() => place(conn, conn.sid, g)}>{conn.moderator ? t('Visit') : t('Go there')}</button>}</div>
	</section>
}

export function Groups({ conn, s, all }: { conn: RoomConn, s: State, all: Session[] }) {
	const here = all.length, [count, setCount] = useState(Math.max(2, Math.min(20, Math.round(here / 3)))), [min, setMin] = useState(10), [task, setTask] = useState(''), [free, setFree] = useState(false)
	const x = s.call?.groups, mine = all.find((p) => p.sid === conn.sid)?.group ?? 0
	if (x) {
		const main = all.filter((p) => !p.group)
		return <div class="rtv-groups">
			{x.task && <p class="task">{x.task}</p>}
			{main.length > 0 && <p class="main"><b>{t('Main room')}</b> {main.map((p) => <span key={p.sid} draggable={conn.moderator} onDragStart={(e) => e.dataTransfer?.setData('text/plain', p.sid)}>{p.name}</span>)}</p>}
			{Array.from({ length: x.count }, (_, i) => <Island key={i} g={i + 1} who={all.filter((p) => p.group === i + 1)} conn={conn} s={s} mine={mine} />)}
			{conn.moderator && <button class="rtv-btn go" onClick={() => attempt(() => conn.act('DELETE', '/groups'))}>{t('Bring everybody back')}</button>}
		</div>
	}
	if (!conn.moderator) return <p class="none">{t('Moderators can split the call into groups.')}</p>
	return <form class="rtv-groups" onSubmit={(e) => { e.preventDefault(); attempt(() => conn.act('POST', '/groups', { count, minutes: min, task, free })) }}>
		<p>{t('Everybody works in small groups for a while. The groups can not hear each other. What they find goes into the meeting notes.')}</p>
		<div class="many"><button type="button" class="rtv-ib" aria-label={t('Fewer groups')} disabled={count <= 2} onClick={() => setCount(count - 1)}><Icon name="minus" /></button><b>{n('%n group', '%n groups', count)}</b><button type="button" class="rtv-ib" aria-label={t('More groups')} disabled={count >= 20} onClick={() => setCount(count + 1)}><Icon name="plus" /></button></div>
		<label class="f"><span>{t('What should they work on?')}</span><input value={task} maxLength={300} placeholder={t('For example: three ideas for the title')} onInput={(e) => setTask(e.currentTarget.value)} /></label>
		<label class="f"><span>{t('How long?')}</span><select value={min} onChange={(e) => setMin(+e.currentTarget.value)}>{[3, 5, 10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{n('%n minute', '%n minutes', m)}</option>)}<option value={0}>{t('Until I bring them back')}</option></select></label>
		<Switch on={free} set={setFree} label={t('Everybody chooses a group')} hint={t('Otherwise Round Table mixes people at random.')} />
		<button class="rtv-btn go">{t('Split up now')}</button>
	</form>
}

/** What a group sees while it works, and the way back. */
export function GroupBar({ conn, s, call, mine, now, open }: { conn: RoomConn, s: State, call: Call, mine: number, now: number, open: () => void }) {
	const x = s.call?.groups, [res, setRes] = useState(''), [write, setWrite] = useState(false)
	const [harvest, setHarvest] = useState<{ group: number, body: string }[]>([])
	const was = useRef(0)
	useEffect(() => {
		if (x) { was.current = now; return }
		if (!was.current) return
		// Everybody is back: the first thing they see is what the others found.
		const since = was.current - 5; was.current = 0
		setWrite(false); setRes('')
		setHarvest(s.moments.filter((m) => m.at >= since && /^#\d+: /.test(m.body)).map((m) => ({ group: parseInt(m.body.slice(1), 10), body: m.body.replace(/^#\d+: /, '') })))
	}, [!!x, s.room.rev])
	if (!x) return harvest.length ? <div class="rtv-harvest"><button class="rtv-ib x" aria-label={t('Close')} onClick={() => setHarvest([])}><Icon name="x" /></button><h3>{t('What the groups found')}</h3><ul>{harvest.map((h, i) => <li key={i} class={`g${groupHue(h.group)}`} style={{ '--i': i } as any}><b>{h.group}</b><p>{h.body}</p></li>)}</ul><small>{t('It is in the meeting notes.')}</small></div> : null
	const left = x.endsAt ? x.endsAt - now : 0, own = x.results.find((r) => r.group === mine), help = x.help.includes(mine)
	return <div class={`rtv-gbar ${mine ? 'g' + groupHue(mine) : 'main'}${x.endsAt && left < 60 ? ' soon' : ''}`}>
		<b>{mine ? t('Group {n}', { n: mine }) : t('Main room')}</b>
		{x.endsAt > 0 && <time>{clock(Math.max(0, left))}</time>}
		{x.task && <span>{x.task}</span>}
		{mine > 0 && !write && <button onClick={() => { setRes(own?.body ?? ''); setWrite(true) }}><Icon name="edit" />{own?.body ? t('Change our result') : t('Write our result')}</button>}
		{mine > 0 && !conn.moderator && <button aria-pressed={help} onClick={() => attempt(() => conn.act('POST', '/groups/help', { on: !help }))}><Icon name="hand" />{help ? t('Help is on its way') : t('Ask for help')}</button>}
		{mine > 0 && (conn.moderator || x.free) && <button onClick={() => place(conn, conn.sid, 0)}>{t('To the main room')}</button>}
		{(conn.moderator || (!mine && x.free)) && <button onClick={open}><Icon name="groups" />{mine || conn.moderator ? t('All groups') : t('Choose a group')}{x.help.length > 0 && conn.moderator && <i class="dot">{x.help.length}</i>}</button>}
		{write && <form onSubmit={async (e) => { e.preventDefault(); if (await attempt(() => conn.act('POST', '/groups/result', { body: res }))) { setWrite(false); toast(t('Saved. Everybody sees it when the groups come back.')) } }}><input ref={focus} value={res} maxLength={1000} aria-label={t('Our result')} placeholder={t('Our result')} onInput={(e) => setRes(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Escape') setWrite(false) }} /><button class="rtv-btn go s">{t('Save')}</button></form>}
	</div>
}
