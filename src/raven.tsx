import { useEffect, useRef, useState } from 'preact/hooks'
import { cawSound } from './caw'
import { asset, t, time } from './nc'
import type { RoomConn } from './room'
import type { Raven, State } from './types'
import { Icon, Modal, attempt, toast } from './ui'

export const perch = () => asset('img/raven/perch.webp')

/** What shall it listen for? */
export function RavenAsk({ s, conn, close, sent, leaving }: { s: State, conn: RoomConn, close: () => void, sent?: () => void, leaving?: boolean }) {
	const r = s.raven, [name, setName] = useState(r?.name ?? true), [topic, setTopic] = useState(r?.topic ?? true), [decision, setDecision] = useState(r?.decision ?? false), [words, setWords] = useState(r?.words ?? ''), [busy, setBusy] = useState(false)
	const go = async (e: Event) => { e.preventDefault(); if (busy) return; setBusy(true); const ok = await attempt(async () => { await conn.act('POST', '/raven', { name, topic, decision, words }); return true }); setBusy(false); if (ok) { toast(t('Your raven sits at the table.')); close(); sent?.() } }
	const row = (on: boolean, set: (v: boolean) => void, title: string, hint: string) => <label class={on ? 'on' : ''}><input type="checkbox" checked={on} onChange={(e) => set(e.currentTarget.checked)} /><span><b>{title}</b><small>{hint}</small></span></label>
	return <Modal title={t('Send your raven')} onClose={close}><form class="rtv-ravenask" onSubmit={go}>
		<div class="bird"><img src={perch()} alt="" /><p>{t('It stays at the table while you do something else, and flies to you when it matters. It brings the very sentence. Everybody at the table sees that it is listening for you.')}</p></div>
		{row(name, setName, t('When somebody speaks of me'), t('Your name is said out loud.'))}
		{row(topic, setTopic, t('When one of my topics begins'), t('Topics that belong to you, or that have one of your words in them.'))}
		{row(decision, setDecision, t('When something is decided'), t('Every decision that is written down.'))}
		<label class="w"><b>{t('And when they speak about')}</b><input dir="auto" value={words} maxLength={240} placeholder={t('For example: budget, Berlin, new website')} onInput={(e) => setWords(e.currentTarget.value)} /></label>
		{s.speech.can ? s.call && !s.call.transcript && <p class="hint">{t('It understands names and words only while the call is written down.')} {leaving && <button type="button" class="rtv-btn s" onClick={() => attempt(() => conn.act('POST', '/transcript', { on: true }))}>{t('Write down what is said')}</button>}</p> : <p class="hint">{t('This Nextcloud has no speech recognition, so it can only watch topics and decisions.')}</p>}
		<div class="acts"><button type="button" class="rtv-btn" onClick={close}>{t('Cancel')}</button><button class="rtv-btn go" disabled={busy || (!name && !topic && !decision && !words.trim())}><Icon name="raven" />{leaving ? t('Send it and leave') : t('Send your raven')}</button></div>
	</form></Modal>
}

const line = (x: Raven['news'][number]) => x.kind === 'topic' ? t('Your topic began') : x.kind === 'decision' ? t('{name} wrote down a decision', { name: x.by }) : x.kind === 'word' ? t('{name} on “{topic}”', { name: x.by, topic: x.hit }) : t('{name} spoke of you', { name: x.by })
export const News = ({ r }: { r: Raven }) => <ul class="news">{[...r.news].reverse().map((x, i) => <li key={x.at + ':' + i}><small>{line(x)} · {time(x.at)}</small><p dir="auto">{x.kind === 'topic' || x.kind === 'decision' ? x.text : `“${x.text}”`}</p></li>)}</ul>

/** In the room, for those who are not at the table: send it, read what it brought, let it carry an answer back. */
export function RavenNest({ s, conn, join }: { s: State, conn: RoomConn, join: () => void }) {
	const r = s.raven, [ask, setAsk] = useState(false), [text, setText] = useState(''), heard = useRef(r?.news.length ?? 0), busy = useRef(false), top = r?.out ? r.news.length : 0, past = !!r && !r.out && r.news.length > 0 && !s.call
	useEffect(() => { if (top > heard.current) { const c = new AudioContext(); cawSound(c); setTimeout(() => void c.close(), 1500) } heard.current = top }, [top])
	if (s.cast?.seat || s.room.kind === 'direct' || s.room.state !== 'open') return null
	const say = async (e: Event) => { e.preventDefault(); const x = text.trim(); if (busy.current) return; busy.current = true; if (x && await attempt(async () => { await conn.act('POST', '/raven/say', { text: x }); return true })) { setText(''); toast(t('Your raven tells them.')) } busy.current = false }
	if (past) return <section class="rtv-nest has"><header><img src={asset('img/raven/perch2.webp')} alt="" /><div><h3>{t('What your raven heard')}</h3><p>{t('The meeting is over.')}</p></div></header><News r={r!} /><div class="acts"><button class="rtv-btn go s" onClick={() => attempt(() => conn.act('DELETE', '/raven'))}>{t('Thank you')}</button></div></section>
	if (!r?.out) return <>{(s.call || s.room.startsAt > conn.now() - 3600) && <button class="rtv-nestb" onClick={() => setAsk(true)}><img src={perch()} alt="" /><span><b>{s.call ? t('No time now? Send your raven') : t('Can’t come? Send your raven')}</b><small>{t('It listens for you and calls you when it matters.')}</small></span></button>}{ask && <RavenAsk s={s} conn={conn} close={() => setAsk(false)} />}</>
	const for_ = [r.name && t('your name'), r.topic && t('your topics'), r.decision && t('decisions'), ...r.words.split(',').map((x) => x.trim() && `“${x.trim()}”`)].filter(Boolean).join(', ')
	return <section class={'rtv-nest' + (r.news.length ? ' has' : '')}><header><img src={asset(`img/raven/${r.news.length ? 'perch2' : 'perch'}.webp`)} alt="" /><div><h3>{r.news.length ? t('Your raven has something to tell') : s.call ? t('Your raven is listening') : t('Your raven waits for the meeting')}</h3><p>{t('It listens for: {list}', { list: for_ })}</p></div></header>
		{r.news.length > 0 && <News r={r} />}
		{s.call && <form onSubmit={say}><input dir="auto" value={text} maxLength={300} placeholder={t('A few words for the table …')} aria-label={t('A few words for the table …')} onInput={(e) => setText(e.currentTarget.value)} /><button class="rtv-btn s" disabled={!text.trim()}><Icon name="raven" />{t('Let it fly')}</button></form>}
		<div class="acts">{s.call && <button class="rtv-btn go s" onClick={join}>{t('Come in yourself')}</button>}<button class="rtv-btn s" onClick={() => setAsk(true)}>{t('Change')}</button><button class="rtv-btn s" onClick={() => attempt(() => conn.act('DELETE', '/raven'))}>{t('Call it back')}</button></div>
		{ask && <RavenAsk s={s} conn={conn} close={() => setAsk(false)} />}
	</section>
}
