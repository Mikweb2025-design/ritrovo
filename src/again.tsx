import { useEffect, useRef, useState } from 'preact/hooks'
import { hueOf } from './logic'
import { hush, type Call } from './media/call'
import { n, t } from './nc'
import type { Session } from './types'
import { Icon, useEscape } from './ui'

const INK = ['#a596ff', '#3fe0d0', '#ff8398', '#6bb4ff', '#e59aff', '#86e89d']

/** “What was that?”: the last thing that was said once more, a little faster, while the others go on quietly. */
export function Again({ call, all, close }: { call: Call, all: Session[], close: () => void }) {
	const [take] = useState(() => call.rewind.take()), a = useRef<HTMLAudioElement>(null), pic = useRef<HTMLCanvasElement>(null), raf = useRef(0), run = useRef(() => {})
	const [at, setAt] = useState(take?.from ?? 0), [who, setWho] = useState(''), [on, setOn] = useState(false), [done, setDone] = useState(false)
	const end = useRef(close), free = useRef(false); end.current = close
	const [words] = useState(() => { const t0 = call.conn.now() - (take?.seconds ?? 0); return call.captions.filter((c) => c.body).map((c) => ({ at: c.at - t0, body: c.body, sid: c.sid })) })
	const nothing = !take || take.silent
	useEscape(true, close)
	useEffect(() => {
		if (nothing) { if (take) URL.revokeObjectURL(take.url); const i = window.setTimeout(() => end.current(), 5000); return () => clearTimeout(i) }
		const el = a.current!
		el.preservesPitch = true; el.playbackRate = 1.1; el.currentTime = take.from; el.play().catch(() => {})
		let told = 0, shown: unknown = null
		// It only runs while it is played, and the words need no more than ten looks a second.
		const step = () => {
			cancelAnimationFrame(raf.current)
			if (el.paused || performance.now() - told > 95) { told = performance.now(); setAt(el.currentTime) }
			// What comes after it is only silence. Who jumps about in the picture may hear that, too.
			if (!free.current && !el.paused && el.currentTime >= take.to) { el.pause(); setDone(true) }
			const s = [...take.shots].reverse().find((x) => x.at <= el.currentTime + 0.25) ?? take.shots[0]
			if (s && s !== shown && pic.current) { shown = s; pic.current.getContext('2d')!.drawImage(s.pic, 0, 0); setWho(s.name) }
			if (!el.paused) raf.current = requestAnimationFrame(step)
		}
		run.current = step; step()
		return () => { cancelAnimationFrame(raf.current); el.pause(); URL.revokeObjectURL(take.url) }
	}, [])
	// The others are only quiet while this one speaks.
	useEffect(() => (on ? hush(0.14) : undefined), [on])
	useEffect(() => { if (!done) return; const i = window.setTimeout(() => end.current(), 6000); return () => clearTimeout(i) }, [done])
	if (nothing) return <div class="rtv-again" role="status"><p>{t('Nobody has said anything in the last 30 seconds. As soon as somebody speaks, you can hear it again here.')}</p></div>
	const top = Math.max(0.05, ...take.wave.map((w) => w.v)), jump = (s: number) => { free.current = s > take.to; setDone(false); a.current!.currentTime = Math.max(0, Math.min(take.seconds - 0.1, s)); a.current!.play().catch(() => {}) }
	const ink = (sid: string) => { const p = all.find((x) => x.sid === sid); return p ? INK[hueOf(p.actor.startsWith('guest:') ? p.name : p.actor)] : '#8d92c4' }
	const word = words.find((w) => w.at >= at)
	return <section class="rtv-again" aria-label={t('What was that?')}>
		<audio ref={a} src={take.url} onPlay={() => { setOn(true); run.current() }} onPause={() => setOn(false)} onEnded={() => { setOn(false); setDone(true) }} />
		{take.shots.length > 0 && <div class="pic"><canvas ref={pic} width={256} height={144} /><span>{who}</span></div>}
		<div class="mid"><header><b>{t('What was that?')}</b><small>{n('%n second ago', '%n seconds ago', Math.max(0, Math.round(take.seconds - at)))}</small></header>
			<div class="wave" title={t('Click to jump')} onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); jump(((e.clientX - b.left) / b.width) * take.seconds) }} aria-hidden="true">{take.wave.map((w, i) => <i key={i} class={i / take.wave.length <= at / take.seconds ? 'on' : ''} style={{ '--h': Math.max(0.06, w.v / top), '--c': ink(w.sid) } as any} />)}</div>
			{word ? <p class="word" dir="auto">{word.body}</p> : <small class="priv">{t('You hear what was just said once more. Only you, and nothing is stored.')}</small>}</div>
		<div class="acts"><button class="rtv-round-b" aria-label={t('Five seconds back')} title={t('Five seconds back')} onClick={() => jump(at - 5)}><Icon name="again" /></button>
			{!on && <button class="rtv-btn" onClick={() => jump(done ? take.from : at)}><Icon name="play" />{done ? t('Once more') : t('Play')}</button>}
			<button class="rtv-btn go" onClick={close}>{t('Back to now')}</button></div>
	</section>
}
