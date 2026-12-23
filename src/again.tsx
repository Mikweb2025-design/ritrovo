import { useEffect, useRef, useState } from 'preact/hooks'
import { hueOf } from './logic'
import { hush, type Call } from './media/call'
import { t } from './nc'
import type { Session } from './types'
import { Icon } from './ui'

const INK = ['#a596ff', '#3fe0d0', '#ff8398', '#6bb4ff', '#e59aff', '#86e89d']

/** “What was that?”: the last half minute once more, a little faster, while the others go on quietly. */
export function Again({ call, all, close }: { call: Call, all: Session[], close: () => void }) {
	const [take] = useState(() => call.rewind.take()), a = useRef<HTMLAudioElement>(null), pic = useRef<HTMLCanvasElement>(null), raf = useRef(0)
	const [at, setAt] = useState(0), [who, setWho] = useState('')
	const end = useRef(close); end.current = close
	useEffect(() => {
		if (!take) { const i = window.setTimeout(() => end.current(), 2600); return () => clearTimeout(i) }
		const el = a.current!, on = hush(0.14)
		el.preservesPitch = true; el.playbackRate = 1.2; el.currentTime = Math.max(0, take.seconds - 15); el.play().catch(() => {})
		const step = () => {
			raf.current = requestAnimationFrame(step); setAt(el.currentTime)
			const s = [...take.shots].reverse().find((x) => x.at <= el.currentTime + 0.25) ?? take.shots[0]
			if (s && pic.current) { pic.current.getContext('2d')!.drawImage(s.pic, 0, 0); setWho(s.name) }
		}
		step()
		return () => { cancelAnimationFrame(raf.current); on(); el.pause(); URL.revokeObjectURL(take.url) }
	}, [])
	if (!take) return <div class="rtv-again" role="status"><p>{t('Nothing has been said yet.')}</p></div>
	const top = Math.max(0.05, ...take.wave.map((w) => w.v)), jump = (s: number) => { a.current!.currentTime = Math.max(0, Math.min(take.seconds - 0.1, s)); a.current!.play().catch(() => {}) }
	const ink = (sid: string) => { const p = all.find((x) => x.sid === sid); return p ? INK[hueOf(p.actor.startsWith('guest:') ? p.name : p.actor)] : '#8d92c4' }
	return <section class="rtv-again" aria-label={t('What was that?')}>
		<audio ref={a} src={take.url} onEnded={() => end.current()} />
		{take.shots.length > 0 && <div class="pic"><canvas ref={pic} width={256} height={144} /><span>{who}</span></div>}
		<div class="mid"><header><b>{t('What was that?')}</b><small>{t('{n} seconds ago', { n: Math.max(0, Math.round(take.seconds - at)) })}</small></header>
			<div class="wave" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); jump(((e.clientX - b.left) / b.width) * take.seconds) }} aria-hidden="true">{take.wave.map((w, i) => <i key={i} class={i / take.wave.length <= at / take.seconds ? 'on' : ''} style={{ '--h': Math.max(0.06, w.v / top), '--c': ink(w.sid) } as any} />)}</div>
			<small class="priv">{t('Only in the memory of this window. Nothing is stored.')}</small></div>
		<div class="acts"><button class="rtv-round-b" aria-label={t('Five seconds back')} title={t('Five seconds back')} onClick={() => jump(at - 5)}><Icon name="again" /></button><button class="rtv-btn go" onClick={close}>{t('Back to now')}</button></div>
	</section>
}
