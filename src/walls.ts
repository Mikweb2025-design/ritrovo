import { asset, t } from './nc'

/** The rooms of the house that make a calm background: dark enough for what is written on top. */
export const WALLS: [string, () => string][] = [['', () => t('Plain')], ['hall', () => t('Hall of the round table')], ['chamber', () => t('Knight’s chamber')], ['bookwall', () => t('Wall of books')], ['evening', () => t('Office at dusk')], ['garden', () => t('Green wall')], ['alps', () => t('Office in the mountains')]]
export const picture = (k: string, small = false) => asset(`img/places/${k}${small ? '-s' : ''}.jpg`)
const KEY = 'roundtable.wall.'
export const wall = (token: string) => { try { const x = localStorage.getItem(KEY + token) ?? ''; return WALLS.some(([k]) => k === x) ? x : '' } catch { return '' } }
export function setWall(token: string, k: string) {
	try { k ? localStorage.setItem(KEY + token, k) : localStorage.removeItem(KEY + token) } catch { /* private window */ }
	dispatchEvent(new CustomEvent('rtv-wall', { detail: { token, k } }))
}
