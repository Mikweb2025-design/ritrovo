import { useEffect, useRef, useState } from 'preact/hooks'
import { asset, boot, day, t, n } from './nc'
import { call as api } from './room'
import { Wax } from './rites'
import { still } from './gl'
import { Icon, Toasts, attempt, explain, focus } from './ui'

interface Deed { id: number, text: string, due: string, given: '' | 'yes' | 'no' }
interface Leaf {
	room: string, hue: number, name: string, host: string, at: number, minutes: number, people: string[], goal: string, won: boolean
	decisions: { text: string, seal: string[] }[], mine: Deed[], others: { text: string, due: string, name: string }[], open: string[]
	topics: { title: string, points: string[], result: string }[], doneAt: number, remark: string
}
const HOLD = 1100
const dueDay = (d: string) => t('by {day}', { day: day(Date.parse(d + 'T12:00') / 1000) })

/** The seal below: a hand rests on the wax until it takes the print. */
function Seal({ done, give }: { done: boolean, give: () => Promise<unknown> }) {
	const [heat, setHeat] = useState(0), [busy, setBusy] = useState(false), from = useRef(0), raf = useRef(0)
	useEffect(() => () => cancelAnimationFrame(raf.current), [])
	const set = async () => { setBusy(true); await give(); setBusy(false); setHeat(0) }
	const stop = () => { if (!from.current) return; cancelAnimationFrame(raf.current); from.current = 0; setHeat(0) }
	const press = () => {
		if (from.current || busy || done) return
		from.current = performance.now()
		const go = () => { const k = Math.min(1, (performance.now() - from.current) / HOLD); setHeat(k); if (k < 1) { raf.current = requestAnimationFrame(go); return } from.current = 0; navigator.vibrate?.(40); void set() }
		raf.current = requestAnimationFrame(go)
	}
	const keys = (e: KeyboardEvent) => e.key === 'Enter' || e.key === ' '
	return <button class={'wax' + (done ? ' set' : '')} disabled={busy || done} aria-label={done ? t('Sealed') : t('Hold to seal')} style={{ '--k': heat } as any}
		onPointerDown={(e) => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); press() }} onPointerUp={stop} onPointerCancel={stop} onContextMenu={(e) => e.preventDefault()} onBlur={stop}
		onKeyDown={(e) => { if (keys(e)) { e.preventDefault(); if (!e.repeat) press() } }} onKeyUp={(e) => { if (keys(e)) { e.preventDefault(); stop() } }} onClick={(e) => { if (e.detail === 0 && !busy && !from.current) void set() }}>
		<Wax heat={heat} set={done} /></button>
}

/** The page behind the link from the mail: one person, one scroll. */
export function Scroll() {
	const { token } = boot(), [code] = useState(() => location.hash.slice(1)), [x, setX] = useState<Leaf | null>(null), [bad, setBad] = useState(''), [other, setOther] = useState(false), [remark, setRemark] = useState(''), [fresh, setFresh] = useState(false)
	const sheet = useRef<HTMLDivElement>(null), [open, setOpen] = useState(false)
	const say = (path: string, b: object = {}) => api('POST', `/h/${token}${path}`, { code, ...b })
	useEffect(() => { say('').then((d: Leaf) => { setX(d); document.title = `${d.room} – Round Table` }, (e) => setBad(e.message === 'not_found' ? t('This scroll is no longer there. Ask the person who sent it.') : explain(e))) }, [])
	// It unrolls to exactly its own length and may grow afterwards.
	useEffect(() => {
		const el = sheet.current
		if (!x || open || !el) return
		if (still()) { setOpen(true); return }
		const a = el.animate([{ height: '0px' }, { height: el.scrollHeight + 'px' }], { duration: Math.min(2600, 1300 + el.scrollHeight * .5), easing: 'cubic-bezier(.3,.05,.2,1)' })
		a.onfinish = () => setOpen(true)
		return () => a.cancel()
	}, [!!x])
	useEffect(() => { const f = () => location.reload(); addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
	const vow = (m: Deed, given: Deed['given']) => attempt(async () => { const v = m.given === given ? '' : given; await say('/vow', { id: m.id, say: v }); setX((o) => o && ({ ...o, mine: o.mine.map((d) => (d.id === m.id ? { ...d, given: v } : d)) })) })
	const seal = () => attempt(async () => { setX(await say('/seal', { remark: remark.trim() })); setOther(false); setFresh(true) })
	const art = { '--roll': `url(${asset('img/hall/roll.webp')})`, '--skin': `url(${asset('img/hall/skin.webp')})`, '--hall': `url(${asset('img/hall/1.jpg')})` } as any
	if (bad) return <main class="rtv rtv-scroll" style={art}><section class="lost"><h1>{t('The scroll cannot be opened')}</h1><p>{bad}</p></section></main>
	if (!x) return <main class="rtv rtv-scroll" style={art}><div class="rtv-wait" aria-label={t('Loading')} /></main>
	const unsaid = x.mine.filter((m) => !m.given).length
	return <main class={'rtv rtv-scroll' + (open ? ' open' : '')} style={art}><Toasts />
		<article><i class="rod" /><div class="sheet" ref={sheet}><div class="text">
			<header><small>{day(x.at)}{x.minutes > 0 && ' · ' + n('%n minute', '%n minutes', x.minutes)}</small><h1 dir="auto">{x.room}</h1><p>{t('{name}, this is your scroll from the round table.', { name: x.name })}</p></header>
			{x.goal && <p class="goal" dir="auto"><small>{x.won ? t('We wanted this, and reached it') : t('What we came together for')}</small>{x.goal}</p>}
			<section class="mine"><h2>{x.mine.length ? t('What you promised') : t('You promised nothing this time')}</h2>
				{x.mine.length === 0 && <p>{t('Nothing is waiting for you. Only read what was decided.')}</p>}
				<ul>{x.mine.map((m) => <li key={m.id} class={m.given}><p dir="auto">{m.text}{m.due && <small>{dueDay(m.due)}</small>}</p>
					{x.doneAt ? m.given && <em>{m.given === 'yes' ? t('I will do it') : t('I cannot')}</em>
						: <span class="say" role="group" aria-label={m.text}><button aria-pressed={m.given === 'yes'} onClick={() => vow(m, 'yes')}><Icon name="check" />{t('I will do it')}</button><button class="no" aria-pressed={m.given === 'no'} onClick={() => vow(m, 'no')}>{t('I cannot')}</button></span>}</li>)}</ul></section>
			{x.decisions.length > 0 && <section><h2>{t('What was decided')}</h2><ol>{x.decisions.map((d, i) => <li key={i}><p dir="auto">{d.text}</p>{d.seal.length > 0 && <small>{t('Sealed by {names}', { names: d.seal.join(', ') })}</small>}</li>)}</ol></section>}
			{x.others.length > 0 && <section><h2>{t('What the others do')}</h2><ul class="plain">{x.others.map((o, i) => <li key={i}><p dir="auto">{o.name && <b>{o.name}: </b>}{o.text}</p>{o.due && <small>{dueDay(o.due)}</small>}</li>)}</ul></section>}
			{x.open.length > 0 && <section><h2>{t('Still open')}</h2><ul class="plain">{x.open.map((o, i) => <li key={i}><p dir="auto">{o}</p></li>)}</ul></section>}
			{x.topics.length > 0 && <details><summary>{t('What was talked about')}</summary>{x.topics.map((p, i) => <div key={i}><h3 dir="auto">{p.title}</h3><ul class="plain">{p.points.map((q, j) => <li key={j}><p dir="auto">{q}</p></li>)}</ul>{p.result && <p dir="auto"><b>{p.result}</b></p>}</div>)}</details>}
			<footer class={fresh ? 'fresh' : ''}>
				<Seal done={x.doneAt > 0} give={seal} />
				{x.doneAt ? <div><h2 tabIndex={-1} ref={fresh ? focus : undefined}>{t('Sealed. Thank you, {name}.', { name: x.name })}</h2>{x.host !== x.name && <p>{t('{name} sees that you have read it.', { name: x.host })}</p>}{x.remark && <blockquote dir="auto">{x.remark}</blockquote>}</div>
					: <div><h2>{t('Hold the wax to seal it')}</h2><p>{unsaid ? n('You have not answered to %n promise yet.', 'You have not answered to %n promises yet.', unsaid) : t('That says: I have read it, and that is how I remember it.')}</p>
						{other ? <label><span>{t('What do you remember differently?')}</span><textarea ref={focus} dir="auto" rows={3} maxLength={900} value={remark} onInput={(e) => setRemark(e.currentTarget.value)} /><small>{t('It goes to everybody in the room, together with your seal.')}</small></label> : <button class="other" onClick={() => setOther(true)}>{t('Something is different')}</button>}</div>}
			</footer>
		</div></div><i class="rod low" /></article>
	</main>
}
