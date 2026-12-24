import { useEffect, useState } from 'preact/hooks'
import { Air } from './air'
import { RoundTable } from './table'
import { openMinutes } from './logic'
import { boot, day, n, t, time, when } from './nc'
import { call } from './room'
import type { Home as HomeData, HomeRoom } from './types'
import { Count, Icon, attempt, toast, useNow } from './ui'

const dayStart = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return Math.floor(+d / 1000) }

export function useHome(active: boolean) {
	const [home, set] = useState<HomeData | null>(null)
	const load = () => call<HomeData>('GET', `/home?from=${dayStart()}&to=${dayStart() + 86400}`).then(set).catch(() => {})
	useEffect(() => {
		load()
		const i = setInterval(() => { if (!document.hidden) load() }, active ? 12000 : 30000)
		return () => clearInterval(i)
	}, [active])
	return { home, load }
}

function Hero({ r, open }: { r: HomeRoom, open: (token: string, join?: boolean) => void }) {
	const now = useNow(5000)
	const min = Math.round((r.endsAt - r.startsAt) / 60), planned = Math.round((r.plannedEnd - r.startsAt) / 60)
	const todo = r.points.filter((p) => p.state === 'open' && !p.mine).length
	const soon = r.live || r.startsAt - now < 600
	return <section class={`rtv-hero h${r.hue}`}>
		<Air mood={{ phase: r.live ? 0.85 : Math.max(0, Math.min(0.8, 1 - (r.startsAt - now) / 36000)), late: 0, ring: -1 }} />
		<div class="txt">
			<p class="when">{r.live ? t('Live now') : when(r.startsAt)}</p>
			<h2>{r.name}</h2>
			<p class="len"><strong><Count to={min} /></strong> {t('minutes')}{r.savedMin > 0 && <s>{planned}</s>}</p>
			<p class="say">{r.points.length === 0 ? t('No topics yet. Add some and people can settle them beforehand.')
				: openMinutes(r.points) === 0 ? t('Everything is settled. This meeting may not be needed.')
					: todo ? n('%n topic waits for your answer. Agree now and the meeting gets shorter.', '%n topics wait for your answer. Agree now and the meeting gets shorter.', todo) : t('You have answered every topic. Thank you.')}</p>
			<div class="acts"><button class="rtv-btn go" onClick={() => open(r.token, !!soon)}>{soon ? t('Join') : t('Settle topics')}</button>{soon && <button class="rtv-btn clear" onClick={() => open(r.token)}>{t('Open')}</button>}</div>
		</div>
		<RoundTable points={r.points} height={360} onPick={() => open(r.token)} />
	</section>
}

export function HomeView({ home, open, plan, reload }: { home: HomeData | null, open: (token: string, join?: boolean) => void, plan: () => void, reload: () => void }) {
	const now = useNow(20000)
	const first = (boot().name ?? '').split(' ')[0]
	const h = new Date().getHours()
	const hello = h < 11 ? t('Good morning, {name}', { name: first }) : h < 18 ? t('Hello, {name}', { name: first }) : t('Good evening, {name}', { name: first })
	const start = () => attempt(async () => {
		const r = await call('POST', '/rooms', { name: t('Quick call, {time}', { time: time(now) }), kind: 'space', guests: true, lobby: true })
		open(r.token, true)
	})
	if (!home) return <main class="rtv-home"><div class="rtv-wait" aria-label={t('Loading')} /></main>
	const meetings = home.rooms.filter((r) => r.state === 'open' && r.kind === 'meeting' && (r.live || r.endsAt > now - 300)).sort((a, b) => (a.live ? 0 : a.startsAt) - (b.live ? 0 : b.startsAt))
	const next = meetings[0]
	const live = home.rooms.filter((r) => r.live && r !== next)
	const events = home.day.filter((e) => !e.allDay && e.end > now - 900)
	const saved = home.savedMinutes
	return <main class="rtv-home">
		<header>
			<div><h1>{hello}</h1><p>{day(now)}</p></div>
			<div class="acts"><button class="rtv-btn" onClick={start}><Icon name="cam" />{t('Start now')}</button><button class="rtv-btn go" onClick={plan}><Icon name="plus" />{t('Plan a meeting')}</button></div>
		</header>
		{live.map((r) => <button class="rtv-livebar" key={r.token} onClick={() => open(r.token, true)}><i />{t('{room} is live', { room: r.name })}<span>{r.live!.people.join(', ')}</span><b>{t('Join')}</b></button>)}
		{next ? <Hero r={next} open={open} /> : <section class="rtv-hero empty"><Air mood={{ phase: 0.45, late: 0, ring: -1 }} /><div class="txt"><h2>{t('Nothing planned')}</h2><p class="say">{t('Plan a meeting with topics. Whatever people settle beforehand disappears from it, and from the calendar.')}</p><div class="acts"><button class="rtv-btn go" onClick={plan}>{t('Plan a meeting')}</button></div></div>
			<RoundTable points={[{ id: 1, title: t('Budget'), minutes: 20, state: 'open' }, { id: 2, title: t('Date'), minutes: 10, state: 'open' }, { id: 3, title: t('Name'), minutes: 6, state: 'open' }]} height={330} /></section>}
		<div class="cols">
			<section class="rtv-day"><h3>{t('Rest of the day')}</h3>
				{events.length === 0 && <p class="none">{t('Your calendar is free.')}</p>}
				<ol>{events.map((e) => <li key={e.start + e.title} class={e.start <= now ? 'now' : ''}><time>{time(e.start)}</time><div><b>{e.title || t('Busy')}</b><small>{time(e.start)} – {time(e.end)}{e.location && !/^https?:/.test(e.location) ? ` · ${e.location}` : ''}</small></div>
					{e.token ? <button class="rtv-btn s" onClick={() => open(e.token, e.start - now < 600)}>{t('Open')}</button> : /^https:\/\//.test(e.location) ? <a class="rtv-btn s" href={e.location} target="_blank" rel="noopener noreferrer">{t('Link')}</a> : null}</li>)}</ol>
			</section>
			<section class="rtv-side">
				<div class="saved"><strong><Count to={saved} /></strong><p>{saved ? n('minute your meetings gave back', 'minutes your meetings gave back', saved) : t('Minutes given back will appear here once a topic is settled beforehand.')}</p></div>
				{meetings.length > 1 && <><h3>{t('Coming up')}</h3><ul class="up">{meetings.slice(1, 6).map((r) => <li key={r.token}><button onClick={() => open(r.token)}><b>{r.name}</b><small>{when(r.startsAt)} · {t('{n} min', { n: Math.round((r.endsAt - r.startsAt) / 60) })}</small></button></li>)}</ul></>}
				{home.tasks.length > 0 && <><h3>{t('Tasks for you')}</h3><ul class="tasks">{home.tasks.map((x) => <li key={x.id}><div><b>{x.title}</b><small>{x.room}{x.due ? ` · ${x.due}` : ''}</small></div><button class="rtv-btn s" onClick={() => attempt(async () => { const r = await call('POST', `/tasks/${x.id}`); toast(r.added ? t('Added to your tasks') : t('You have no task list yet. Open the Tasks app once to create one.')); reload() })}>{t('Add')}</button></li>)}</ul></>}
			</section>
		</div>
	</main>
}
