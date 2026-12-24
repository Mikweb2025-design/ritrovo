import { useEffect, useState } from 'preact/hooks'
import { t, url } from './nc'
import { install, installable, phone, setPush, standalone, type PushState, canPush, pushState } from './pwa'
import { qr } from './qr'
import { Icon, Modal, toast } from './ui'

const Share = () => <svg viewBox="0 0 24 24" class="ic" aria-hidden="true"><path d="M12 15V3.5M8 7l4-4 4 4M7.5 10.5H5.5v10h13v-10h-2" /></svg>
const Plus = () => <svg viewBox="0 0 24 24" class="ic" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4" /><path d="M12 8.5v7M8.5 12h7" /></svg>

function Code() {
	const m = qr(location.origin + url('/chat'))
	if (!m) return null
	return <svg class="qr" viewBox={`-3 -3 ${m.length + 6} ${m.length + 6}`} role="img" aria-label={t('Code with the address of the chat')} shape-rendering="crispEdges"><rect x="-3" y="-3" width="100%" height="100%" fill="#fff" /><path fill="#12142b" d={m.map((r, y) => r.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('')} /></svg>
}

/** How the chat gets onto this phone or computer; every maker hides it somewhere else. */
function How({ close }: { close: () => void }) {
	const here = phone()
	const ios = <ol><li><Share /><span>{t('Open this page in Safari and press the share button.')}</span></li><li><Plus /><span>{t('Choose “Add to Home Screen”.')}</span></li><li><Icon name="bell" /><span>{t('Open the new app and press “Notify me” there.')}</span></li></ol>
	const android = <ol><li><Icon name="more" /><span>{t('Open this page in Chrome and press the menu with the three dots.')}</span></li><li><Icon name="install" /><span>{t('Choose “Install app” or “Add to Home screen”.')}</span></li><li><Icon name="bell" /><span>{t('Open the new app and press “Notify me” there.')}</span></li></ol>
	return <Modal title={t('The chat as an app')} onClose={close}><div class="rtv-how">
		{here ? <>{here === 'ios' ? ios : android}</> : <>
			{installable() && <button class="rtv-btn go" onClick={() => install().then((ok) => ok && close())}><Icon name="install" />{t('Install on this computer')}</button>}
			<div class="two"><Code /><div><h3>{t('On your phone')}</h3><p class="none">{t('Point the camera at the code, sign in, and then:')}</p><h4>iPhone</h4>{ios}<h4>Android</h4>{android}</div></div></>}
		<p class="none">{t('The app shows how many messages wait, tells you about new ones even when it is closed, and has the whole screen to itself.')}</p>
	</div></Modal>
}

const KEY = 'roundtable.noinstall'
export function InstallBar() {
	const [, again] = useState(0), [how, setHow] = useState(false), [push, setPushed] = useState<PushState>('no'), [off, setOff] = useState(() => { try { return !!localStorage.getItem(KEY) } catch { return false } })
	useEffect(() => { const h = () => again((x) => x + 1); addEventListener('rtv-installable', h); pushState().then(setPushed); return () => removeEventListener('rtv-installable', h) }, [])
	const app = standalone(), ask = canPush() && push === 'off'
	if (off || (app && !ask)) return null
	return <footer>
		{!app && <button class="rtv-btn go s" onClick={async () => { if (phone() && installable()) await install(); else setHow(true) }}><Icon name="install" />{t('Install as an app')}</button>}
		{ask && <button class="rtv-btn s" onClick={async () => { const x = await setPush(true); setPushed(x); toast(x === 'on' ? t('You are told about new messages, even when the app is closed.') : t('The browser did not allow it.')) }}><Icon name="bell" />{t('Notify me')}</button>}
		<button class="rtv-ib" aria-label={t('Do not show this again')} title={t('Do not show this again')} onClick={() => { try { localStorage.setItem(KEY, '1') } catch { /* private window */ } setOff(true) }}><Icon name="x" /></button>
		{how && <How close={() => setHow(false)} />}
	</footer>
}
/** The same way in, from the details of a conversation, where it can always be found. */
export function InstallLink() {
	const [how, setHow] = useState(false)
	if (standalone()) return null
	return <><button class="rtv-btn s" onClick={() => setHow(true)}><Icon name="install" />{t('Install as an app')}</button>{how && <How close={() => setHow(false)} />}</>
}
