import { useEffect, useRef, useState } from 'preact/hooks'
import { t } from './nc'
import { AIRS, Dresser, dresser, FILTERS, isPlace, keepPicture, KNIGHTS, NATURE, ownPicture, roomPicture, WORK, type Airy, type Back, type Filter, type Look } from './media/look'
import { Icon, attempt } from './ui'

export const backName: Record<Back, () => string> = {
	none: () => t('My room'), soft: () => t('Slightly blurred'), blur: () => t('Blurred'), studio: () => t('Studio'), shelves: () => t('Library'), loft: () => t('Sunny loft'), winter: () => t('Winter night'),
	dusk: () => t('Dusk'), aurora: () => t('Northern lights'), sea: () => t('Under the sea'), cosmos: () => t('Among the stars'), rain: () => t('Rain on the window'), own: () => t('Own picture'),
	forest: () => t('Morning forest'), beach: () => t('Beach at sunset'), skyline: () => t('City at night'), orbit: () => t('In orbit'),
	slate: () => t('Dark slate'), gallery: () => t('Art gallery'), news: () => t('News studio'), panelled: () => t('Panelled office'), clinic: () => t('Bright practice'), alps: () => t('Office in the mountains'),
	office: () => t('Bright office'), evening: () => t('Office at dusk'), plaster: () => t('Morning light'), reception: () => t('Reception with your logo'), bookwall: () => t('Wall of books'), brick: () => t('Brick loft'), podcast: () => t('Recording studio'), garden: () => t('Green wall'), meeting: () => t('Conference room'), lounge: () => t('Quiet study'), stage: () => t('Conference stage'), hall: () => t('Hall of the round table'), chamber: () => t('Knight’s chamber'),
}
const filterName: Record<Filter, () => string> = { none: () => t('Natural'), warm: () => t('Warm'), cool: () => t('Cool'), mono: () => t('Black and white'), film: () => t('Film'), dream: () => t('Dream'), comic: () => t('Comic'), neon: () => t('Neon'),
	vintage: () => t('Old photo'), sketch: () => t('Pencil'), paint: () => t('Painting'), pop: () => t('Screen print'), pixel: () => t('Pixels'), vhs: () => t('Video tape'), holo: () => t('Hologram'), heat: () => t('Heat') }
const airName: Record<Airy, () => string> = { none: () => t('Nothing'), snow: () => t('Snow'), gold: () => t('Gold dust'), hearts: () => t('Hearts'), petals: () => t('Blossoms'), fireflies: () => t('Fireflies'), bubbles: () => t('Bubbles') }
const airSign: Record<Airy, string> = { none: '–', snow: '❄️', gold: '✨', hearts: '❤️', petals: '🌸', fireflies: '🌟', bubbles: '🫧' }

/** Choosing how one appears. The picture itself is the preview, so nothing is explained twice. */
export function Looks({ look, set, invite, cam }: { cam?: MediaStreamTrack | null, look: Look, set: (l: Look) => void, invite?: (b: Back) => void }) {
	const file = useRef<HTMLInputElement>(null), [pic, setPic] = useState(ownPicture())
	const back = (b: Back) => { if (b === 'own' && !pic) file.current?.click(); else set({ ...look, back: b }) }
	// Every filter shows the own face, one after the other, so choosing costs the computer next to nothing.
	const list = useRef<HTMLDivElement>(null), [live, setLive] = useState(false)
	useEffect(() => {
		setLive(false)
		if (!cam || cam.readyState === 'ended') return
		let own: MediaStreamTrack | null = null, spare: Dresser | null = null, i = 0, good = 0, next = 0
		if (!dresser(cam)) try { own = cam.clone(); spare = new Dresser(own, { back: 'none', filter: 'none', light: false, aura: false, air: 'none', power: 1 }, true) } catch { own?.stop(); return }
		const id = window.setInterval(() => {
			if (document.hidden || performance.now() < next) return
			const d = dresser(cam) ?? spare, c = list.current?.querySelectorAll('canvas')[i % FILTERS.length]
			try { if (d && c && d.sample(FILTERS[i % FILTERS.length], c)) { i++; if (++good === FILTERS.length) setLive(true); next = performance.now() + (d.stats.draw > 14 ? 600 : good >= FILTERS.length ? 200 : 0) } } catch { /* the plain swatches stay */ }
		}, 70)
		return () => { clearInterval(id); spare?.close(); own?.stop() }
	}, [cam])
	const box = useRef<HTMLDivElement>(null), jump = (k: string) => { const l = box.current!, e = l.querySelector<HTMLElement>(`[data-part=${k}]`); if (e) l.scrollTo({ top: l.scrollTop + e.getBoundingClientRect().top - l.getBoundingClientRect().top - (l.querySelector('.jump')!.clientHeight + 8), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }) }
	return <div class="rtv-looks" ref={box}>
		<div class="jump">{([['work', t('For work')], ['knights', t('At the round table')], ['nature', t('Living places')], ['filter', t('Filter')], ['air', t('In the air')]]).map(([k, name]) => <button key={k} type="button" onClick={() => jump(k)}>{name}</button>)}</div>
		<h3 id="rtv-lb">{t('Background')}</h3>
		<div role="radiogroup" aria-labelledby="rtv-lb">{([['', ['none', 'soft', 'blur', 'own']], [t('For work'), WORK], [t('At the round table'), KNIGHTS], [t('Living places'), NATURE]] as [string, Back[]][]).map(([name, l]) => <>{name && <h4 data-part={l === WORK ? 'work' : l === KNIGHTS ? 'knights' : 'nature'}>{name}</h4>}<div class={'backs' + (l === WORK || l === KNIGHTS ? ' two' : '')}>{l.map((b) => <button key={b} type="button" role="radio" aria-checked={look.back === b} class={b}
			style={b === 'own' ? (pic ? { backgroundImage: `url(${pic})` } : undefined) : WORK.includes(b) || KNIGHTS.includes(b) ? { backgroundImage: `url(${roomPicture(b, true)})` } : undefined} onClick={() => back(b)}>{b === 'own' && !pic && <Icon name="plus" />}<span>{backName[b]()}</span></button>)}</div></>)}</div>
		<input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const el = e.currentTarget, f = el.files?.[0]; el.value = ''; if (f) attempt(async () => { await keepPicture(f); setPic(ownPicture()); set({ ...look, back: 'own' }) }) }} />
		{look.back === 'own' && <button type="button" class="ln" onClick={() => file.current?.click()}>{t('Choose another picture')}</button>}
		{invite && isPlace(look.back) && <button type="button" class="ln" onClick={() => invite(look.back)}><Icon name="people" />{t('Invite everyone to this place')}</button>}
		<h3 id="rtv-lf" data-part="filter">{t('Filter')}</h3>
		<div ref={list} class={'filts' + (live ? ' live' : '')} role="radiogroup" aria-labelledby="rtv-lf">{FILTERS.map((f) => <button key={f} type="button" role="radio" aria-checked={look.filter === f} onClick={() => set({ ...look, filter: f })}><i class={f} /><canvas aria-hidden="true" /><span>{filterName[f]()}</span></button>)}</div>
		{look.filter !== 'none' && <label class="pow"><span>{t('Strength')}</span><input type="range" min={10} max={100} value={Math.round(look.power * 100)} onInput={(e) => set({ ...look, power: +e.currentTarget.value / 100 })} /></label>}
		<h3 id="rtv-la" data-part="air">{t('In the air')}</h3>
		<div class="airs" role="radiogroup" aria-labelledby="rtv-la">{AIRS.map((a) => <button key={a} type="button" role="radio" aria-checked={look.air === a} aria-label={airName[a]()} title={airName[a]()} onClick={() => set({ ...look, air: a })}>{airSign[a]}</button>)}</div>
		{look.air !== 'none' && look.back === 'none' && <small>{t('With a background, some of it also falls behind you.')}</small>}
		<div class="sw">
			<button type="button" role="switch" aria-checked={look.light} onClick={() => set({ ...look, light: !look.light })}><i />{t('Better light')}</button>
			<button type="button" role="switch" aria-checked={look.aura && look.back !== 'none'} disabled={look.back === 'none'} onClick={() => set({ ...look, aura: !look.aura })}><i />{t('Glow while I speak')}</button>
		</div>
		<small>{t('Your picture is changed on this computer. With another background, your real room never leaves it.')}</small>
	</div>
}
