/* SPDX-License-Identifier: AGPL-3.0-or-later */
document.addEventListener('DOMContentLoaded', () => {
	const $ = (id) => document.getElementById(id)
	const test = $('rtv-test')
	if (test) test.addEventListener('click', () => {
		const say = (x) => { clearTimeout(late); $('rtv-tested').textContent = x; test.disabled = false; ws.close() }
		test.disabled = true
		$('rtv-tested').textContent = '…'
		let ws
		// A page on https may not talk to an address on http: the browser refuses at once.
		try { ws = new WebSocket(test.dataset.url.replace(/^http/, 'ws') + '/spreed') } catch {
			$('rtv-tested').textContent = t('roundtable', 'The media server can not be reached from this browser.'); test.disabled = false; return
		}
		const late = setTimeout(() => say(t('roundtable', 'The media server does not answer.')), 9000)
		ws.onerror = () => say(t('roundtable', 'The media server can not be reached from this browser.'))
		// A ticket that can not be valid: when this Nextcloud itself turns it down, the whole way there and back works.
		ws.onopen = () => ws.send(JSON.stringify({ id: '1', type: 'hello', hello: { version: '1.0', auth: { url: test.dataset.backend, params: { ticket: 'test' } } } }))
		ws.onmessage = (e) => {
			const m = JSON.parse(e.data)
			if (m.type !== 'error') return
			const c = m.error.code
			say(c === 'invalid_ticket' ? t('roundtable', 'Works. Calls run through the media server.')
				: c === 'invalid_request' ? t('roundtable', 'The secret does not match the one of the media server.')
					: c === 'invalid_backend' ? t('roundtable', 'The media server does not know this Nextcloud address.')
						: t('roundtable', 'The media server can not reach this Nextcloud ({code}).', { code: c }))
		}
	})
	const button = $('rtv-save')
	if (!button) return
	button.addEventListener('click', () => {
		const save = async () => {
			const body = {
				useTalk: $('rtv-usetalk') ? $('rtv-usetalk').checked : true, stun: $('rtv-stun').value, turnHost: $('rtv-turn').value,
				turnSecret: $('rtv-turnsecret').value, hpbUrl: $('rtv-hpb').value, hpbSecret: $('rtv-hpbsecret').value, 
			}
			if ($('rtv-live')) body.live = $('rtv-live').value
			const r = await fetch(OC.generateUrl('/apps/roundtable/api/admin'), {
				method: 'POST', headers: { 'Content-Type': 'application/json', requesttoken: OC.requestToken }, body: JSON.stringify(body),
			})
			const e = r.ok ? '' : (await r.json().catch(() => ({}))).error
			$('rtv-saved').textContent = r.ok ? t('roundtable', 'Saved') : e === 'bad_host' ? t('roundtable', 'Write a STUN or TURN server like this: turn.example.org:3478') : t('roundtable', 'Could not be saved')
		}
		confirmed(() => save().catch(() => { $('rtv-saved').textContent = t('roundtable', 'Could not be saved') }))
	})
})

function confirmed(go) {
	if (OC.PasswordConfirmation && OC.PasswordConfirmation.requiresPasswordConfirmation()) OC.PasswordConfirmation.requirePasswordConfirmation(go)
	else go()
}

/* The AI services: a list of cards, and which of them does what. */
document.addEventListener('DOMContentLoaded', () => {
	const root = document.getElementById('roundtable-ai')
	if (!root) return
	const $ = (id) => document.getElementById(id)
	const KINDS = [
		{ name: 'IONOS AI Model Hub', url: 'https://openai.inference.de-txl.ionos.com/v1', speech: 'openai/whisper-large-v3', text: 'meta-llama/Llama-3.3-70B-Instruct' },
		{ name: 'Claude', kind: 'claude', url: 'https://api.anthropic.com', text: 'claude-opus-5-6', hint: t('roundtable', 'Needs an API key from the Claude Console. The sign-in of Claude Code or a Claude subscription does not work here. Claude does not listen to sound, so choose another service for the captions.') },
		{ name: 'OpenAI', url: 'https://api.openai.com/v1', speech: 'whisper-1', voice: 'tts-1@alloy/nova/onyx/shimmer' },
		{ name: 'Mistral', url: 'https://api.mistral.ai/v1' },
		{ name: 'OpenRouter', url: 'https://openrouter.ai/api/v1' },
		{ name: 'Ollama', url: 'http://localhost:11434/v1', hint: t('roundtable', 'Runs on your own computer. No key needed.') },
		{ name: 'LocalAI', url: 'http://localhost:8080/v1', hint: t('roundtable', 'Runs on your own computer. No key needed.') },
		{ name: '', label: t('roundtable', 'Another one'), url: '', hint: t('roundtable', 'Any service that speaks the language of OpenAI.') },
	]
	let ais = [], use = { speech: '', text: '', voice: '' }, serial = 0
	const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }
	const send = async (path, body) => {
		const r = await fetch(OC.generateUrl('/apps/roundtable/api/admin/' + path), { method: 'POST', headers: { 'Content-Type': 'application/json', requesttoken: OC.requestToken }, body: JSON.stringify(body) })
		const x = await r.json().catch(() => ({}))
		if (!r.ok) throw new Error(x.error === 'bad_address' ? t('roundtable', 'An address has to start with https:// or http://.') : t('roundtable', 'Could not be saved'))
		return x
	}
	const field = (a, key, label, more = {}) => {
		const id = 'rtv-ai-' + a.id + '-' + key
		const input = el('input', { type: 'text', id, value: a[key] || '', autocomplete: 'off', ...more })
		input.addEventListener('input', () => { a[key] = input.value; if (key === 'name') roles() })
		return el('p', {}, el('label', { htmlFor: id, textContent: label }), el('br'), input)
	}
	const card = (a) => {
		const list = el('datalist', { id: 'rtv-ai-' + a.id + '-models' }), said = el('span')
		said.setAttribute('role', 'status')
		const test = el('button', { type: 'button', textContent: t('roundtable', 'Test and load models') })
		test.addEventListener('click', () => confirmed(async () => {
			test.disabled = true; said.textContent = '…'
			try {
				const r = await send('models', { ai: a })
				list.replaceChildren(...r.models.map((m) => el('option', { value: m })))
				said.textContent = r.problem ? r.problem : n('roundtable', 'Works. %n model to choose from.', 'Works. %n models to choose from.', r.models.length)
			} catch (e) { said.textContent = e.message }
			test.disabled = false
		}))
		const gone = el('button', { type: 'button', textContent: t('roundtable', 'Remove') })
		gone.addEventListener('click', () => { ais = ais.filter((x) => x !== a); for (const k of ['speech', 'text', 'voice']) if (use[k] === a.id) use[k] = ''; draw() })
		const box = el('fieldset', { className: 'rtv-ai' }, el('legend', { textContent: a.name || t('roundtable', 'Another one') }))
		if (a.hint) box.append(el('p', { className: 'settings-hint', textContent: a.hint }))
		box.append(field(a, 'name', t('roundtable', 'Name')), field(a, 'url', t('roundtable', 'Address'), { placeholder: 'https://ai.example.org/v1' }),
			field(a, 'key', t('roundtable', 'API key'), { type: 'password', autocomplete: 'new-password', placeholder: a.hasKey ? t('roundtable', 'Saved. Leave empty to keep it.') : '' }))
		if (a.kind !== 'claude') { const f = field(a, 'speech', t('roundtable', 'Model that listens')); f.lastChild.setAttribute('list', list.id); f.lastChild.addEventListener('input', roles); box.append(f) }
		const f = field(a, 'text', t('roundtable', 'Model that writes')); f.lastChild.setAttribute('list', list.id); f.lastChild.addEventListener('input', roles)
		if (a.kind !== 'claude') { const v = field(a, 'voice', t('roundtable', 'Voice that reads translations aloud'), { placeholder: 'tts-1@alloy/nova' }); v.lastChild.addEventListener('input', roles); v.append(el('br'), el('small', { textContent: t('roundtable', 'Model, and its voices after @. Or one model for each language: it=model-one, de=model-two') })); box.append(v) }
		box.append(f, list, el('p', {}, test, ' ', gone, ' ', said))
		return box
	}
	const roles = () => {
		const pick = (key, label, none) => {
			const s = el('select', { id: 'rtv-aiuse-' + key }, el('option', { value: '', textContent: none || t('roundtable', 'What this Nextcloud has') }), ...ais.filter((a) => a[key]).map((a) => el('option', { value: a.id, textContent: a.name || a.url })))
			s.value = use[key]
			if (s.selectedIndex < 0) s.value = ''
			s.addEventListener('change', () => { use[key] = s.value })
			return el('p', {}, el('label', { htmlFor: s.id, textContent: label }), el('br'), s)
		}
		$('rtv-aiuse').replaceChildren(pick('speech', t('roundtable', 'Captions and transcript')), pick('text', t('roundtable', 'Translation, summary and questions')), pick('voice', t('roundtable', 'Reading translations aloud'), t('roundtable', 'The voices of each computer')))
	}
	const draw = () => { $('rtv-ais').replaceChildren(...ais.map(card)); roles() }
	const take = (v) => { ais = v.ais; use = { speech: v.speech, text: v.text, voice: v.voice || '' }; draw() }
	$('rtv-aiadd').append(t('roundtable', 'Add:'), ...KINDS.flatMap((k) => {
		const b = el('button', { type: 'button', textContent: k.label || k.name })
		b.addEventListener('click', () => {
			const a = { kind: 'openai', key: '', speech: '', text: '', voice: '', ...k, id: 'n' + Date.now().toString(36) + (serial++) }
			ais.push(a)
			for (const key of ['speech', 'text', 'voice']) if (!use[key] && a[key]) use[key] = a.id
			draw(); $('rtv-ai-' + a.id + '-' + (a.url ? 'key' : 'name')).focus()
		})
		return [' ', b]
	}))
	$('rtv-aisave').addEventListener('click', () => confirmed(async () => {
		try { take(await send('ais', { ais, ...use, minutes: $('rtv-autominutes').checked })); $('rtv-aisaved').textContent = t('roundtable', 'Saved') } catch (e) { $('rtv-aisaved').textContent = e.message }
	}))
	take(JSON.parse(root.dataset.ai))
})
