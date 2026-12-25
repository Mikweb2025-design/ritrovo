import { useEffect, useMemo, useRef } from 'preact/hooks'
import type { useBoard } from './board'
import type { useGauge } from './gauge'
import type { Call } from './media/call'
import { capable } from './media/capable'
import { t } from './nc'
import type { RoomConn } from './room'
import type { Session, State } from './types'
import { Icon, attempt, toast } from './ui'
import type { usePoll } from './votes'

/** Whether this call is meant to be recorded by itself. */
const wanted = (s: State) => s.tape.every && !s.tape.off && (!s.cast || s.cast.live)
/** Who has said no in this window; then the next one is asked. */
const refused = new WeakSet<Call>()

/**
 * In a room where every meeting is recorded, one browser takes it on: first those who run the room, then whoever is here longest. If it goes away
 * the next one goes on. Everybody waits a little longer than the one before them, and the server lets only one begin.
 */
export function useTape(call: Call, conn: RoomConn, s: State, on: { board: ReturnType<typeof useBoard>, poll: ReturnType<typeof usePoll>, gauge: ReturnType<typeof useGauge> }) {
	const paint = useMemo(() => { // drawing the board into a film is only fetched when a film shows one
		let m: ReturnType<typeof import('./boardview').mural> | null = null, again = 0
		return (g: CanvasRenderingContext2D, x: number, y: number, w: number) => { if (m) return m(g, x, y, w); if (performance.now() > again) { again = performance.now() + 15000; import('./boardview').then((b) => { m = b.mural(on.board.ink) }).catch(() => { /* tried again a little later */ }) } }
	}, [on.board.ink]), able = useMemo(capable, []), ink = on.board.ink, p = on.poll.p, g = on.gauge.g
	call.show = {
		board: { open: () => ink.open || [...ink.viewers.values()].some((v) => v.open && Date.now() - v.at < 9000), paint },
		poll: p && { q: p.q, a: p.a, n: on.poll.n, t: on.poll.t, of: on.poll.of, shown: on.poll.visible, end: p.end?.at ?? 0 },
		gauge: g && { q: g.q, a: g.a, b: g.b, at: Object.values(g.pos) },
	}
	const group = conn.sessions.find((x) => x.sid === conn.sid)?.group ?? 0
	const rank = conn.sessions.filter((x) => x.inCall && x.admitted && s.members.some((m) => m.id === x.actor))
		.sort((a, b) => Number(call.leads(b.sid)) - Number(call.leads(a.sid)) || a.joinedAt - b.joinedAt || (a.sid < b.sid ? -1 : 1)).findIndex((x) => x.sid === conn.sid)
	const free = able && conn.member && rank >= 0 && !!s.call && wanted(s) && !s.tape.on.length && !group && !call.recorder && !call.saving && !refused.has(call)
	const now = useRef(free); now.current = free
	useEffect(() => {
		if (!free) return
		let off = 0
		const go = async () => {
			if (!now.current) return
			if (await call.record(true)) toast(t('This meeting is recorded, as set for this room. The film goes to your files and into the chat.'))
			else off = window.setTimeout(go, 8000 + rank * 3000)
		}
		off = window.setTimeout(go, 700 + rank * 3500 + Math.random() * 400)
		return () => clearTimeout(off)
	}, [free, rank])
	// Somebody in charge has stopped it, or switched it off for the room.
	const own = call.recorder
	useEffect(() => { if (own?.auto && (s.tape.off || !s.tape.every)) own.stop() }, [own, s.tape.off, s.tape.every])
	const stop = () => {
		if (own?.auto) refused.add(call)
		own?.stop()
		// Whoever runs the room stops it for this call, everybody else only in their own window.
		if ((own?.auto || !own) && conn.moderator) attempt(() => conn.act('POST', '/tapes/off', { off: true }))
	}
	return { stop, other: conn.moderator && !own && s.tape.on.some((x) => x.auto) }
}

const names = (s: State, all: Session[]) => [...new Set([...s.tape.on.map((x) => x.name), ...all.filter((x) => x.rec).map((x) => x.name)])].join(', ')

/** The red light. Whoever is in the call sees it as long as a recording runs, guests and audience too. */
export function Lamp({ s, all }: { s: State, all: Session[] }) {
	const who = names(s, all), will = !who && !!s.call && wanted(s)
	if (!who && !will) return null
	const say = who ? t('{name} records this meeting: picture, sound and what is shared', { name: who }) : t('Every meeting in this room is recorded. It begins in a moment.')
	return <span class={'rtv-tape' + (who ? ' on' : '')} role="status" title={say} aria-label={say}><i /><b>{who ? t('Recording') : t('Will be recorded')}</b></span>
}

/** Before one comes in: nobody finds out only afterwards. */
export function Told({ s, all = [] }: { s: State, all?: Session[] }) {
	const who = names(s, all)
	if (!who && !(s.tape.every && !s.tape.off)) return null
	return <Notice text={who ? t('{name} is recording this meeting right now.', { name: who }) : t('Every meeting in this room is recorded.')} />
}
export const Notice = ({ text }: { text: string }) => <p class="rtv-told" role="note"><Icon name="rec" /><span><b>{text}</b> {t('Whoever takes part can be seen and heard in it. Afterwards the film is in the chat of this room.')}</span></p>
