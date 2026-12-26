import { useEffect, useState } from 'preact/hooks'
import { t } from './nc'
import { call } from './room'
import { sweepShelf } from './talk'
import { Modal, attempt } from './ui'

/** Leaving a group. Whoever looks after it hands it over first, so that it goes on without them. */
export function Leave({ token, name, me, close, left }: { token: string, name: string, me: string, close: () => void, left: () => void }) {
	const [all, setAll] = useState<{ id: string, name: string, role: string }[] | null>(null), [to, setTo] = useState(''), [end, setEnd] = useState(false), [busy, setBusy] = useState(false)
	useEffect(() => { attempt(async () => { const l = await call('GET', `/r/${token}/members`); setAll(l); setTo((l.find((m: any) => m.id !== me && m.role === 'moderator') ?? l.find((m: any) => m.id !== me))?.id ?? '') }).then((ok) => { if (!ok) close() }) }, [])
	const owner = all?.find((m) => m.id === me)?.role === 'owner', others = (all ?? []).filter((m) => m.id !== me), gone = end || (owner && !others.length)
	const go = async () => { setBusy(true); if (await attempt(() => call('DELETE', `/r/${token}`, end ? {} : { leave: true, to }))) { sweepShelf(token); close(); left() } else setBusy(false) }
	return <Modal title={gone ? t('Delete “{name}”?', { name }) : t('Leave “{name}”?', { name })} onClose={close}><div class="rtv-goodbye">
		{!all ? <div class="rtv-wait" /> : <>
			<p>{end ? t('Everything that was written here will be gone for everybody. Files stay with whoever shared them.') : gone ? t('You are the last one here. The group and everything written in it will be gone.') : t('You will not get any more messages from here. Somebody in the group can add you again.')}</p>
			{owner && !gone && <label class="f"><span>{t('Who looks after the group from now on?')}</span><select value={to} onChange={(e) => setTo(e.currentTarget.value)}>{others.map((m) => <option value={m.id} key={m.id}>{m.name}</option>)}</select></label>}
			<footer>{owner && others.length > 0 && !end && <button type="button" class="rtv-btn all" onClick={() => setEnd(true)}>{t('Delete it for everybody')}</button>}
				<button type="button" class="rtv-btn" onClick={() => (end ? setEnd(false) : close())}>{end ? t('Back') : t('Stay')}</button><button type="button" class="rtv-btn bad" disabled={busy} onClick={go}>{gone ? t('Delete') : t('Leave')}</button></footer></>}
	</div></Modal>
}
