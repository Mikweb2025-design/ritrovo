import { useEffect, useRef, useState } from 'preact/hooks'
import type { World } from './air'
import { WORLDS } from './air'
import { t } from './nc'
import { Icon } from './ui'

/** One thing to do in a call. Falsy entries are left out, so a list reads like its conditions. */
export interface Tool { icon: string, label: string, hint: string, run: () => void, off?: boolean, crossed?: boolean, bad?: boolean, badge?: number }
export type Tab = 'group' | 'you' | 'meet'

/** Closes on Escape and on a click anywhere else, except on the button that opened it. */
function useAway(close: () => void) {
	const box = useRef<HTMLDivElement>(null), shut = useRef(close)
	shut.current = close
	useEffect(() => {
		const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); shut.current() } }
		const down = (e: PointerEvent) => { const at = e.target as Element; if (!box.current?.contains(at) && !at.closest?.('[data-opens]')) shut.current() }
		document.addEventListener('keydown', key, true); document.addEventListener('pointerdown', down)
		return () => { document.removeEventListener('keydown', key, true); document.removeEventListener('pointerdown', down) }
	}, [])
	return box
}

/** Everything that is not needed all the time: three short pages instead of one long list. */
export function Tools({ tab, setTab, pages, close }: { tab: Tab, setTab: (t: Tab) => void, pages: Record<Tab, (Tool | false | null | undefined)[]>, close: () => void }) {
	const box = useAway(close), [at, setAt] = useState<Tool | null>(null)
	const tabs: [Tab, string, string][] = [['group', t('Together'), t('Everybody sees what you start here.')], ['you', t('Just for you'), t('Only you see this. Captions also switch the transcript on, and everybody is told.')], ['meet', t('This meeting'), t('What the meeting is for, and what stays of it.')]]
	const move = (e: KeyboardEvent) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = (tabs.findIndex((x) => x[0] === tab) + d + 3) % 3; setTab(tabs[i][0]); setAt(null); (box.current?.querySelectorAll('[role=tab]')[i] as HTMLElement)?.focus() }
	return <div class={'rtv-more ' + tab} ref={box}>
		<div class="tabs" role="tablist" onKeyDown={move}>{tabs.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} onClick={() => { setTab(k); setAt(null) }}>{l}</button>)}</div>
		<div class="tiles3" role="tabpanel" key={tab}>{pages[tab].map((x, i) => x && <button key={x.label} class={x.bad ? 'bad' : ''} style={{ '--i': i } as any} disabled={x.off} title={x.hint} onPointerEnter={() => setAt(x)} onPointerLeave={() => setAt(null)} onFocus={() => setAt(x)} onBlur={() => setAt(null)} onClick={() => { close(); x.run() }}><Icon name={x.icon} off={x.crossed} /><span>{x.label}</span>{!!x.badge && <i class="dot">{x.badge}</i>}</button>)}</div>
		<p class="hint" aria-hidden="true">{at?.hint || tabs.find((x) => x[0] === tab)![2]}</p>
		<button class="guide" onClick={() => { close(); dispatchEvent(new CustomEvent('rtv-guide', { detail: { group: 'menu_together', you: 'menu_foryou', meet: 'menu_meeting' }[tab] })) }}>{t('What does all of this do? Open the guide')}</button>
	</div>
}

export function Views<L extends string>({ views, at, pick, world, setWorld, worldName, also, close }: { views: [L, string][], at: L, pick: (l: L) => void, world: World, setWorld: (w: World) => void, worldName: Record<World, () => string>, also: (Tool | false)[], close: () => void }) {
	const box = useAway(close)
	return <div class="rtv-views" ref={box}>
		<div class="v" role="radiogroup" aria-label={t('View')}>{views.map(([k, l]) => <button key={k} role="radio" aria-checked={at === k} onClick={() => { pick(k); close() }}><i class={'pic ' + k} aria-hidden="true">{[0, 1, 2, 3, 4].map((x) => <b key={x} />)}</i><span>{l}</span></button>)}</div>
		<h3>{t('Surroundings')}</h3>
		<div class="w" role="radiogroup" aria-label={t('Surroundings')}>{WORLDS.map((w) => <button key={w} role="radio" aria-checked={world === w} aria-label={worldName[w]()} title={worldName[w]()} class={w} onClick={() => setWorld(w)} />)}</div>
		<div class="a">{also.map((x) => x && <button key={x.label} onClick={() => { close(); x.run() }}><Icon name={x.icon} />{x.label}</button>)}</div>
	</div>
}
