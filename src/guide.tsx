import { useEffect, useRef, useState } from 'preact/hooks'
import book from '../docs/guide/content.json'
import { asset, lang, t } from './nc'
import { Icon, Modal } from './ui'

interface Words { title: string, what: string, how: string[], good: string[] }
interface Item { id: string, pics: string[], de: Words, en: Words }
const TALL = /^(phones|chatphone|chatlist)$/
/** The names of buttons stand between two stars. */
const rich = (s: string) => s.split('**').map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x))

/** The whole guide inside the app: every function explained, with a picture, and a search. German or English. */
export function Guide({ close, at }: { close: () => void, at?: string }) {
	const [l, setL] = useState<'de' | 'en'>(lang() === 'de' ? 'de' : 'en'), [q, setQ] = useState(''), [big, setBig] = useState(''), [toc, setToc] = useState(false), text = useRef<HTMLDivElement>(null)
	const w = q.trim().toLowerCase(), hit = (i: Item) => !w || w.split(/\s+/).every((x) => [i[l].title, i[l].what, ...i[l].how, ...i[l].good].join(' ').replaceAll('**', '').toLowerCase().includes(x))
	const chapters = (book.chapters as { id: string, de: string, en: string, items: Item[] }[]).map((c) => ({ ...c, items: c.items.filter(hit) })).filter((c) => c.items.length)
	const go = (id: string) => text.current?.querySelector(`[data-g="${id}"]`)?.scrollIntoView({ block: 'start' })
	useEffect(() => { if (at) go(at) }, [])
	useEffect(() => { if (w) text.current?.scrollTo(0, 0) }, [w, l])
	return <Modal title={t('Guide')} onClose={close} wide>
		<div class="rtv-guide" lang={l}>
			<nav aria-label={book[l].toc}>
				<input type="search" value={q} placeholder={t('What are you looking for?')} aria-label={t('What are you looking for?')} onInput={(e) => setQ(e.currentTarget.value)} />
				<div class="rtv-seg" role="group" aria-label={t('Language')}>{(['de', 'en'] as const).map((x) => <button key={x} aria-pressed={l === x} class={l === x ? 'on' : ''} onClick={() => setL(x)}>{x === 'de' ? 'Deutsch' : 'English'}</button>)}</div>
				<button type="button" class="toc" aria-expanded={toc} onClick={() => setToc(!toc)}><Icon name={toc ? 'up' : 'down'} />{book[l].toc}</button>
				<div class={'list' + (toc ? ' on' : '')}>{chapters.map((c) => <details key={c.id} open={!!w || c.id === 'start'}><summary>{c[l]}</summary>{c.items.map((i) => <button key={i.id} onClick={() => { setToc(false); requestAnimationFrame(() => go(i.id)) }}>{i[l].title}</button>)}</details>)}</div>
			</nav>
			<div class="text" ref={text} tabIndex={0}>
				{!chapters.length && <p>{t('Nothing found.')}</p>}
				{chapters.map((c) => <section key={c.id}><h3>{c[l]}</h3>{c.items.map((i) => <article key={i.id} data-g={i.id}><h4>{i[l].title}</h4><p class="what">{rich(i[l].what)}</p>
					{i.pics.length > 0 && <div class={'pics' + (TALL.test(i.pics[0]) ? ' tall' : '')}>{i.pics.map((n) => <button key={n} class={big === n ? 'big' : ''} aria-label={t('Make the picture bigger or smaller')} onClick={() => setBig(big === n ? '' : n)}><img src={asset(`img/guide/${l}/${n}.webp`)} alt={i[l].title} loading="lazy" width={TALL.test(n) ? 412 : 1440} height={TALL.test(n) ? 860 : n === 'ai' || n === 'connections' ? 1000 : 900} /></button>)}</div>}
					{i.id === 'keys' ? <ul class="keys">{i[l].how.map((h) => <li key={h}>{rich(h.replace(/^([^:]{1,40}):/, '**$1**:'))}</li>)}</ul> : <ol>{i[l].how.map((h) => <li key={h}>{rich(h)}</li>)}</ol>}
					{i[l].good.length > 0 && <div class="good"><b>{book[l].goodLabel}</b><ul>{i[l].good.map((g) => <li key={g}>{rich(g)}</li>)}</ul></div>}</article>)}</section>)}
			</div>
		</div>
	</Modal>
}
