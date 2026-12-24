import type { ComponentChildren } from 'preact'

const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** *bold*, _slanted_, ~struck~, `code`, links and names. Everything else stays plain text, nothing can run. */
function inline(text: string, names: string[], key = ''): ComponentChildren[] {
	const people = ['all', 'alle', 'tutti', 'everyone', ...names.filter(Boolean).sort((a, b) => b.length - a.length).map(esc)].join('|')
	const re = new RegExp('(`[^`\\n]+`)|(https?:\\/\\/[^\\s<>"]*[^\\s<>".,;:!?)*_~])|((?<![\\p{L}\\d])@(?:' + people + ')(?![\\p{L}\\d]))|(?<![\\p{L}\\d*])\\*(?!\\s)([^*\\n]+?)(?<!\\s)\\*(?![\\p{L}\\d*])|(?<![\\p{L}\\d_])_(?!\\s)([^_\\n]+?)(?<!\\s)_(?![\\p{L}\\d_])|(?<![\\p{L}\\d~])~(?!\\s)([^~\\n]+?)(?<!\\s)~(?![\\p{L}\\d~])', 'giu')
	const out: ComponentChildren[] = []
	let at = 0
	for (const m of text.matchAll(re)) {
		if (m.index > at) out.push(text.slice(at, m.index))
		const k = key + m.index
		out.push(m[1] ? <code key={k}>{m[1].slice(1, -1)}</code> : m[2] ? <a key={k} href={m[2]} target="_blank" rel="noopener noreferrer">{m[2].replace(/^https?:\/\/(www\.)?/, '').slice(0, 80)}</a> : m[3] ? <mark key={k}>{m[3]}</mark>
			: m[4] ? <b key={k}>{inline(m[4], names, k + 'b')}</b> : m[5] ? <i key={k}>{inline(m[5], names, k + 'i')}</i> : <s key={k}>{inline(m[6], names, k + 's')}</s>)
		at = m.index + m[0].length
	}
	if (at < text.length) out.push(text.slice(at))
	return out
}

export function Rich({ text, names }: { text: string, names: string[] }) {
	const parts = text.split(/```\n?([\s\S]*?)\n?```/)
	return <>{parts.map((p, i) => {
		if (i % 2) return <pre key={i}>{p}</pre>
		if (!p.trim() && parts.length > 1) return null
		const out: ComponentChildren[] = [], lines = p.split('\n')
		for (let k = 0; k < lines.length; k++) {
			const kind = /^\s*[-•]\s+\S/.test(lines[k]) ? 'ul' : /^>\s?/.test(lines[k]) ? 'q' : ''
			if (!kind) { out.push(inline(lines[k], names, `${i}.${k}.`)); if (k < lines.length - 1) out.push('\n'); continue }
			const run = []
			for (; k < lines.length && (kind === 'ul' ? /^\s*[-•]\s+\S/ : /^>\s?/).test(lines[k]); k++) run.push(lines[k].replace(kind === 'ul' ? /^\s*[-•]\s+/ : /^>\s?/, ''))
			k--
			out.push(kind === 'ul' ? <ul key={'u' + k}>{run.map((x, j) => <li key={j}>{inline(x, names, `${i}.${k}.${j}.`)}</li>)}</ul> : <blockquote key={'q' + k}>{run.map((x, j) => <span key={j}>{inline(x, names, `${i}.${k}.${j}.`)}{'\n'}</span>)}</blockquote>)
		}
		return <span key={i}>{out}</span>
	})}</>
}

/** One to three emoji and nothing else are shown large. */
export const large = (s: string) => /^(?:\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*\s*){1,3}$/u.test(s)
/** Without the signs, for lists and notifications. */
export const plain = (s: string) => s.replace(/```/g, '').replace(/(?<![\p{L}\d])([*_~`])(\S(?:[^\n]*?\S)?)\1(?![\p{L}\d])/gu, '$2').replace(/\s+/g, ' ')
