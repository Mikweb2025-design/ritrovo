import { useEffect, useState } from 'preact/hooks'
import { t } from './nc'
import { chooseVoice, chosenVoice } from './lang'
import { rankVoice } from './logic'
import { NATURAL, voices, type Voice } from './voice'

const HELLO: Record<string, string> = { en: 'Hello, this is how I sound when I read to you.', it: 'Ciao, ecco come suona la mia voce quando leggo per te.', de: 'Hallo, so klinge ich, wenn ich dir vorlese.', fr: 'Bonjour, voici ma voix quand je lis pour vous.', es: 'Hola, así suena mi voz cuando leo para ti.', pt: 'Olá, é assim que soa a minha voz quando leio para si.', nl: 'Hallo, zo klink ik als ik je voorlees.', pl: 'Cześć, tak brzmi mój głos, kiedy czytam.' }
/** Who reads aloud. Choosing one lets it say a sentence at once. */
export function VoicePick({ to, voice, has }: { to: string, voice: Voice, has: string[] }) {
	const [, fresh] = useState(0)
	useEffect(() => { const f = () => fresh((n) => n + 1), s = window.speechSynthesis; s?.addEventListener?.('voiceschanged', f); return () => s?.removeEventListener?.('voiceschanged', f) }, [])
	const natural = has.includes(to) || has.includes('*'), all = voices(to), good = all.filter((v) => rankVoice(v) > 0), list = good.length ? good : all, now = chosenVoice(to)
	if (list.length + (natural ? 1 : 0) < 2) return null
	return <label><span>{t('Voice')}</span><select aria-label={t('Who reads aloud')} value={list.some((v) => v.voiceURI === now) || (natural && now === NATURAL) ? now : ''} onChange={(e) => { chooseVoice(to, e.currentTarget.value); fresh((n) => n + 1); voice.sample(HELLO[to] ?? new Intl.DisplayNames([to], { type: 'language' }).of(to) ?? to, to) }}>
		<option value="">{t('The best one')}</option>{natural && <option value={NATURAL}>{t('Natural voice')}</option>}
		{list.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{v.name.replace(/\s*\(.*\)$/, (x) => (/premium|enhanced|natural/i.test(x) ? x : ''))}{v.localService ? '' : ' · ' + t('over the internet')}</option>)}</select></label>
}
