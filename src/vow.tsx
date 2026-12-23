import { useEffect, useRef, useState } from 'preact/hooks'
import { promised } from './logic'
import type { Call } from './media/call'
import { t } from './nc'
import type { RoomConn } from './room'
import type { State } from './types'
import { Icon, attempt, toast } from './ui'

const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? [])
const alike = (a: string, b: string) => { const x = words(a), y = words(b); let n = 0; for (const w of x) if (y.has(w)) n++; return n / Math.max(1, Math.min(x.size, y.size)) > 0.7 }

/** Heard somebody take something on? Then they, and only they, are asked whether it should become a task. */
export function Vow({ call, conn, s }: { call: Call, conn: RoomConn, s: State }) {
	const seen = useRef(new Set<number>()), [v, set] = useState<{ body: string, due: string } | null>(null), [touched, touch] = useState(false)
	useEffect(() => {
		for (const c of call.captions) {
			if (c.sid !== conn.sid || !c.end || seen.current.has(c.n)) continue
			seen.current.add(c.n)
			const p = promised(c.body, new Date())
			if (p && !v && !s.moments.some((m) => m.kind === 'task' && alike(m.body, p.body))) { touch(false); set(p) }
		}
	}, [call.captions])
	useEffect(() => { if (!v || touched) return; const i = setTimeout(() => set(null), 20000); return () => clearTimeout(i) }, [v?.body, touched])
	if (!v || !conn.member) return null
	const keep = async (e: Event) => { e.preventDefault(); if (v.body.trim() && await attempt(() => conn.act('POST', '/moments', { kind: 'task', body: v.body.trim(), assignee: s.me.id, due: v.due }))) { toast(t('It is on your list and in the meeting notes.')); set(null) } }
	return <form class="rtv-vow" onSubmit={keep} onFocusCapture={() => touch(true)}>
		<Icon name="decide" /><div><small role="status">{t('Sounds like you took something on. Shall it become a task for you?')}</small>
			<input value={v.body} maxLength={300} aria-label={t('Task')} onInput={(e) => set({ ...v, body: e.currentTarget.value })} />
			<div class="row"><input type="date" value={v.due} aria-label={t('Due')} onInput={(e) => set({ ...v, due: e.currentTarget.value })} /><button type="submit" class="rtv-btn go s">{t('Make it a task')}</button><button type="button" class="rtv-btn s" onClick={() => set(null)}>{t('No')}</button></div></div>
	</form>
}
