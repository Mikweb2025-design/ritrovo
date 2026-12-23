import { useRef, useState } from 'preact/hooks'
import { t } from './nc'
import { BACKS, FILTERS, isPlace, keepPicture, ownPicture, type Back, type Filter, type Look } from './media/look'
import { Icon, attempt } from './ui'

export const backName: Record<Back, () => string> = {
	none: () => t('My room'), soft: () => t('Slightly blurred'), blur: () => t('Blurred'), studio: () => t('Studio'), shelves: () => t('Library'), loft: () => t('Sunny loft'), winter: () => t('Winter night'),
	dusk: () => t('Dusk'), aurora: () => t('Northern lights'), sea: () => t('Under the sea'), cosmos: () => t('Among the stars'), rain: () => t('Rain on the window'), own: () => t('Own picture'),
}
const filterName: Record<Filter, () => string> = { none: () => t('Natural'), warm: () => t('Warm'), cool: () => t('Cool'), mono: () => t('Black and white'), film: () => t('Film'), dream: () => t('Dream'), comic: () => t('Comic'), neon: () => t('Neon') }

/** Choosing how one appears. The picture itself is the preview, so nothing is explained twice. */
export function Looks({ look, set, invite }: { look: Look, set: (l: Look) => void, invite?: (b: Back) => void }) {
	const file = useRef<HTMLInputElement>(null), [pic, setPic] = useState(ownPicture())
	const back = (b: Back) => { if (b === 'own' && !pic) file.current?.click(); else set({ ...look, back: b }) }
	return <div class="rtv-looks">
		<h3 id="rtv-lb">{t('Background')}</h3>
		<div class="backs" role="radiogroup" aria-labelledby="rtv-lb">{BACKS.map((b) => <button key={b} type="button" role="radio" aria-checked={look.back === b} class={b} style={b === 'own' && pic ? { backgroundImage: `url(${pic})` } : undefined} onClick={() => back(b)}>{b === 'own' && !pic && <Icon name="plus" />}<span>{backName[b]()}</span></button>)}</div>
		<input ref={file} type="file" accept="image/*" hidden onChange={(e) => { const el = e.currentTarget, f = el.files?.[0]; el.value = ''; if (f) attempt(async () => { await keepPicture(f); setPic(ownPicture()); set({ ...look, back: 'own' }) }) }} />
		{look.back === 'own' && <button type="button" class="ln" onClick={() => file.current?.click()}>{t('Choose another picture')}</button>}
		{invite && isPlace(look.back) && <button type="button" class="ln" onClick={() => invite(look.back)}><Icon name="people" />{t('Invite everyone to this place')}</button>}
		<h3 id="rtv-lf">{t('Filter')}</h3>
		<div class="filts" role="radiogroup" aria-labelledby="rtv-lf">{FILTERS.map((f) => <button key={f} type="button" role="radio" aria-checked={look.filter === f} onClick={() => set({ ...look, filter: f })}><i class={f} />{filterName[f]()}</button>)}</div>
		<div class="sw">
			<button type="button" role="switch" aria-checked={look.light} onClick={() => set({ ...look, light: !look.light })}><i />{t('Better light')}</button>
			<button type="button" role="switch" aria-checked={look.aura && look.back !== 'none'} disabled={look.back === 'none'} onClick={() => set({ ...look, aura: !look.aura })}><i />{t('Glow while I speak')}</button>
		</div>
		<small>{t('Your picture is changed on this computer. With another background, your real room never leaves it.')}</small>
	</div>
}
