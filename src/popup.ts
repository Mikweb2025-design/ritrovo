/** Opens to the side with more room, and is never larger than that room. */
export function roomFor(b: HTMLElement) {
	const by = b.parentElement!.getBoundingClientRect(), log = b.closest('.log')?.getBoundingClientRect() ?? { top: 8, bottom: innerHeight - 8 }
	const below = log.bottom - by.bottom - 10, above = by.top - log.top - 10, up = b.scrollHeight > below && above > below
	b.style.maxHeight = Math.max(150, up ? above : below) + 'px'
	return up
}

