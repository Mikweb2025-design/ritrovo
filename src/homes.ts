import { useEffect, useRef, useState } from 'preact/hooks'
import { boot } from './nc'
import { call } from './room'
import type { Home as HomeData, HomeRoom } from './types'

/** Midnight. Not counted in hours: a day may have 23 or 25. */
const dayStart = (on = 0) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + on); return Math.floor(+d / 1000) }

/** What the page brought along: it is there before anything has been asked for. */
let brought = boot().home ?? null
export function useHome(active: boolean, idle = false) {
	const [home, set] = useState<HomeData | null>(() => { const h = brought; brought = null; return h?.from === dayStart() ? h.data : null }), had = useRef(!!home)
	const load = () => call<HomeData>('GET', `/home?from=${dayStart()}&to=${dayStart(1)}`).then(set).catch(() => {})
	useEffect(() => {
		if (idle) return // the chat has its own list
		const early = (window as any).__rtvHome as Promise<HomeData> | undefined
		delete (window as any).__rtvHome
		if (early) early.then(set).catch(load); else if (!had.current) load()
		had.current = false
		const i = setInterval(() => { if (!document.hidden) load() }, active ? 12000 : 120000)
		return () => clearInterval(i)
	}, [active, idle])
	return { home, load }
}

export const isPast = (r: HomeRoom) => r.kind === 'meeting' && !r.live && (r.state !== 'open' || r.endsAt < Date.now() / 1000 - 3600)
