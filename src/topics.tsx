import type { ComponentChildren } from 'preact'
import { useEffect, useRef, useState } from 'preact/hooks'
import { nextMinutes, parsePoint } from './logic'
import { t } from './nc'
import type { RoomConn } from './room'
import type { Point } from './types'
import { enamel } from './logic'
import { Icon, attempt } from './ui'

/** Minutes with − and +, or typed. */
export function Minutes({ value, set, name }: { value: number, set: (n: number) => void, name: string }) {
	const [text, setText] = useState<string | null>(null)
	const put = (s: string) => { const v = parseInt(s, 10); setText(null); if (v > 0) set(Math.min(240, v)) }
	return <span class="rtv-min" role="group" aria-label={t('Minutes for {title}', { title: name })}>
		<button type="button" aria-label={t('Less time')} disabled={value <= 1} onClick={() => set(nextMinutes(value, -1))}>−</button>
		<label><input type="text" inputMode="numeric" maxLength={3} aria-label={t('Minutes for {title}', { title: name })} value={text ?? String(value)} onFocus={(e) => e.currentTarget.select()} onInput={(e) => setText(e.currentTarget.value.replace(/\D/g, ''))} onBlur={(e) => { if (text !== null) put(e.currentTarget.value) }}
			onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); put(e.currentTarget.value) } if (e.key === 'ArrowUp') { e.preventDefault(); setText(null); set(nextMinutes(value, 1)) } if (e.key === 'ArrowDown') { e.preventDefault(); setText(null); set(nextMinutes(value, -1)) } }} /><small>{t('min')}</small></label>
		<button type="button" aria-label={t('More time')} disabled={value >= 240} onClick={() => set(nextMinutes(value, 1))}>+</button>
	</span>
}

/** Minutes of a topic that everybody sees. Waits until the clicking is over, because every change also moves the calendar entry. */
export function PointMinutes({ conn, p }: { conn: RoomConn, p: Point }) {
	const [v, setV] = useState(p.minutes), due = useRef(0), mine = useRef(p.minutes)
	const send = () => { due.current = 0; const minutes = mine.current; void attempt(() => conn.act('PUT', `/points/${p.id}`, { minutes })) }
	useEffect(() => { if (!due.current) { setV(p.minutes); mine.current = p.minutes } }, [p.minutes])
	useEffect(() => () => { if (due.current) { clearTimeout(due.current); send() } }, [])
	return <Minutes name={p.title} value={v} set={(x) => { setV(x); mine.current = x; clearTimeout(due.current); due.current = window.setTimeout(send, 600) }} />
}

/** A topic and its minutes side by side. "Budget 20" still works: the number moves over to the minutes. */
export function AddTopic({ add, hint, focus, draft }: { add: (p: { title: string, minutes: number }[]) => unknown, hint?: string, focus?: boolean, draft?: (p: { title: string, minutes: number } | null) => void }) {
	const [line, setLine] = useState(''), [m, setM] = useState(10), box = useRef<HTMLInputElement>(null)
	const now = parsePoint(line, m)
	useEffect(() => { if (focus) box.current?.focus() }, [])
	useEffect(() => draft?.(now), [line, m])
	const busy = useRef(false), typed = useRef(''); typed.current = line
	const done = async () => {
		if (!now || busy.current) return
		busy.current = true
		try { if (await add([now]) !== false) { if (typed.current === line) setLine(''); box.current?.focus() } } finally { busy.current = false }
	}
	return <div class="rtv-addt">
		<input ref={box} value={line} maxLength={250} placeholder={hint ?? t('Add a topic')} aria-label={t('Add a topic')} onInput={(e) => setLine(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); void done() } }}
			onPaste={(e) => { const s = e.clipboardData?.getData('text') ?? ''; if (s.includes('\n')) { e.preventDefault(); const all = s.split('\n').map((x) => parsePoint(x, m)).filter((x) => x !== null).slice(0, 40); if (all.length) void add(all) } }} />
		<Minutes name={now?.title ?? t('the new topic')} value={now?.minutes ?? m} set={(x) => { if (now && now.title !== line.trim()) setLine(now.title); setM(x) }} />
		<button type="button" class="rtv-ib go" aria-label={t('Add')} title={t('Add')} disabled={!now} onClick={() => void done()}><Icon name="plus" /></button>
	</div>
}

/** The open topics as a list: change the minutes, the order, or take one out. */
export function TopicList({ conn, open, picked, pick, detail }: { conn: RoomConn, open: Point[], picked?: number, pick?: (id: number) => void, detail?: (p: Point) => ComponentChildren }) {
	const all = open.filter((p) => p.state === 'open')
	if (!all.length) return null
	return <ul class="rtv-tlist" aria-label={t('Topics and their minutes')}>{all.map((x) => <li key={x.id} class={'k' + enamel(open.indexOf(x), open.length) + (picked === x.id ? ' on' : '')}><i />{pick ? <button type="button" class="ttl" aria-expanded={picked === x.id} title={x.title} onClick={() => pick(picked === x.id ? -1 : x.id)}>{x.title}</button> : <span title={x.title}>{x.title}</span>}
		<PointMinutes conn={conn} p={x} />
		{conn.moderator && <><button type="button" class="rtv-ib" aria-label={t('Move {title} up', { title: x.title })} disabled={x === all[0]} onClick={() => attempt(() => conn.act('PUT', `/points/${x.id}`, { move: -1 }))}><Icon name="up" /></button>
			<button type="button" class="rtv-ib" aria-label={t('Remove {title}', { title: x.title })} onClick={() => attempt(() => conn.act('DELETE', `/points/${x.id}`))}><Icon name="trash" /></button></>}{picked === x.id && detail?.(x)}</li>)}</ul>
}
