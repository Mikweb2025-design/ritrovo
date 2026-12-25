import { useEffect, useRef } from 'preact/hooks'
import { audio } from './media/devices'
import { t } from './nc'
import type { RoomConn } from './room'
import type { Session } from './types'
import { toast } from './ui'

/* Small sounds of a call, made on the spot: wood for a raised hand, bells for coming and going. Only the one who hears them decides about them. */
export type Cue = 'hand' | 'come' | 'go' | 'note' | 'late' | 'glass' | 'whole' | 'drop'
const KEY = 'roundtable.cues', last = new Map<Cue, number>()
let on = (() => { try { return localStorage.getItem(KEY) !== 'off' } catch { return true } })()
export const cuesOn = () => on
export const setCues = (v: boolean) => { on = v; try { localStorage.setItem(KEY, v ? 'on' : 'off') } catch { /* private window */ } if (v) cue('hand') }

/** A struck bell or bowl: a tone, a softer one above it, and how long it rings. */
function bell(c: AudioContext, out: AudioNode, at: number, hz: number, long: number, loud: number) {
	for (const [k, v, l] of [[1, 1, 1], [2.76, 0.28, 0.45], [5.4, 0.10, 0.2]]) {
		const o = c.createOscillator(), g = c.createGain(); o.frequency.value = hz * k
		g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud * v, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + long * l)
		o.connect(g).connect(out); o.start(at); o.stop(at + long * l + 0.02)
	}
}
/** A knuckle on the table. */
function knock(c: AudioContext, out: AudioNode, at: number, loud: number) {
	for (const [hz, v, l] of [[190, 1, 0.13], [410, 0.5, 0.06], [980, 0.22, 0.025]]) {
		const o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(hz * 1.25, at); o.frequency.exponentialRampToValueAtTime(hz, at + 0.03)
		g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud * v, at + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, at + l)
		o.connect(g).connect(out); o.start(at); o.stop(at + l + 0.02)
	}
}
/** Plays one, at most once a second of a kind. True when it was played. */
export function cue(what: Cue) {
	try {
		const c = audio(), t0 = performance.now()
		if (!on || c.state !== 'running' || t0 - (last.get(what) ?? -1e9) < 1000) return false
		last.set(what, t0); const out = c.createGain(), at = c.currentTime + 0.02; out.gain.value = 0.34; out.connect(c.destination); window.setTimeout(() => out.disconnect(), 3500)
		if (what === 'hand') { knock(c, out, at, 0.9); knock(c, out, at + 0.17, 1); bell(c, out, at + 0.36, 880, 1.3, 0.34) }
		else if (what === 'come') { bell(c, out, at, 523.25, 0.7, 0.22); bell(c, out, at + 0.11, 783.99, 1.0, 0.22) }
		else if (what === 'go') { bell(c, out, at, 783.99, 0.6, 0.16); bell(c, out, at + 0.11, 523.25, 0.9, 0.16) }
		else if (what === 'note') bell(c, out, at, 1174.66, 0.5, 0.15)
		else if (what === 'glass') { knock(c, out, at, 0.5); for (let i = 0; i < 9; i++) bell(c, out, at + 0.02 + 0.5 * (i / 9) ** 1.6, 1900 + ((i * 1327) % 2600), 0.35 + ((i * 7) % 5) / 9, 0.11) }
		else if (what === 'drop') { // a coin meets water, and the walls answer
			for (const [d, hz, v] of [[0, 950, .5], [.07, 1450, .26], [.19, 700, .3], [.34, 1150, .14], [.62, 820, .08]]) { const o = c.createOscillator(), g = c.createGain(); o.frequency.setValueAtTime(hz * .45, at + d); o.frequency.exponentialRampToValueAtTime(hz, at + d + .07); g.gain.setValueAtTime(0, at + d); g.gain.linearRampToValueAtTime(v, at + d + .008); g.gain.exponentialRampToValueAtTime(.0001, at + d + .22); o.connect(g).connect(out); o.start(at + d); o.stop(at + d + .25) }
		} else if (what === 'whole') [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => bell(c, out, at + i * 0.1, hz, 1.8, 0.17))
		else { bell(c, out, at, 392, 2.2, 0.3); bell(c, out, at + 0.5, 392, 2.4, 0.24) }
		document.dispatchEvent(new CustomEvent('roundtable:cue', { detail: what })); return true
	} catch { return false /* sound is a bonus */ }
}

/** Listens to what happens in the call. `all` are the people here, `group` the group one is in, `late` whether the topic ran out of time. */
export function useCues(conn: RoomConn, all: Session[], group: number, late: boolean, reading: boolean) {
	const was = useRef<{ group: number, here: Map<string, number>, note: number, late: boolean, seats: Set<string> } | null>(null)
	const s = conn.state, seats = conn.moderator ? s?.cast?.seats?.filter((x) => x.hand && !x.asked) ?? [] : [], note = s?.messages.reduce((a, m) => (m.id > a ? m.id : a), 0) ?? 0
	useEffect(() => {
		const now = { group, here: new Map(all.map((x) => [x.sid, x.hand ?? 0])), note, late, seats: new Set(seats.map((x) => x.sid)) }, old = was.current; was.current = now
		if (!old || old.group !== group) return // just arrived: everything is new
		const up = [...all.filter((x) => (x.hand ?? 0) > 0 && old.here.has(x.sid) && !old.here.get(x.sid)), ...seats.filter((x) => !old.seats.has(x.sid))], others = up.filter((x) => x.sid !== conn.sid)
		if (others.length) toast(others.length === 1 ? t('{name} raises a hand', { name: others[0].name }) : t('Several people raise a hand'))
		if (up.length) cue('hand')
		if (all.length <= 12) { // in a crowd the door would never be quiet
			if (all.some((x) => x.sid !== conn.sid && !old.here.has(x.sid))) cue('come')
			else if ([...old.here.keys()].some((k) => k !== conn.sid && !now.here.has(k))) cue('go')
		}
		if (late && !old.late) cue('late')
		if (note > old.note && !reading && s!.messages.some((m) => m.id > old.note && m.actor !== s!.me.id && m.kind !== 'system')) cue('note')
	}, [all.map((x) => x.sid + ':' + ((x.hand ?? 0) > 0)).join(), seats.map((x) => x.sid).join(), group, late, note])
}
