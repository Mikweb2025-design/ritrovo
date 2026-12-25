/** Small pictures stand in line, a few at a time: what can be seen goes first, what is only near waits. Documents take longer and have a line of their own. */
type Wait = { el: () => Element | null, run: () => Promise<unknown>, go: (v: Promise<unknown>) => void }
const lines = { photos: { most: 5, busy: 0, wait: [] as Wait[] }, papers: { most: 2, busy: 0, wait: [] as Wait[] } }
const far = (e: Element) => { const r = e.getBoundingClientRect(); return r.bottom < 0 ? -r.bottom : r.top > innerHeight ? r.top - innerHeight : 0 }
function next(l: typeof lines.photos) {
	l.wait = l.wait.filter((w) => { if (w.el()) return true; w.go(Promise.reject(new Error('gone'))); return false }) // nobody waits for it any more
	while (l.busy < l.most && l.wait.length) {
		let best = 0, d = Infinity
		l.wait.forEach((w, i) => { const x = far(w.el()!); if (x < d) { d = x; best = i } })
		const [w] = l.wait.splice(best, 1), p = w.run()
		l.busy++; w.go(p); p.catch(() => {}).finally(() => { l.busy--; next(l) })
	}
}
export const inLine = <T>(el: () => Element | null, run: () => Promise<T>, which: keyof typeof lines = 'photos') => new Promise<T>((ok) => { lines[which].wait.push({ el, run, go: ok as any }); queueMicrotask(() => next(lines[which])) })
