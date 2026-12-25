import type { Message } from '../types'

export type Kind = 'pdf' | 'word' | 'excel' | 'slides' | 'odf' | 'csv' | 'md' | 'text' | 'old'
const BY: Record<string, Kind> = { pdf: 'pdf', docx: 'word', docm: 'word', dotx: 'word', xlsx: 'excel', xlsm: 'excel', pptx: 'slides', pptm: 'slides', ppsx: 'slides', odt: 'odf', ott: 'odf', ods: 'odf', ots: 'odf', odp: 'odf', otp: 'odf', csv: 'csv', tsv: 'csv', md: 'md', markdown: 'md', doc: 'old', xls: 'old', ppt: 'old', rtf: 'old' }
const TEXT = /^(txt|log|json|jsonl|xml|ya?ml|toml|ini|conf|cfg|env|sh|bash|zsh|py|js|mjs|ts|tsx|jsx|css|scss|html?|php|java|kt|swift|c|h|cc|cpp|hpp|cs|go|rs|rb|pl|lua|sql|r|tex|srt|vtt|ics|vcf|diff|patch|svg)$/
export const ending = (name: string) => (name.includes('.') ? name.split('.').pop()!.toLowerCase() : '')
/** What can be read right here. The name decides, because servers often know no better than "some file". */
export function kindOf(m: Pick<Message, 'body' | 'meta'>): Kind | null {
	const e = ending(m.body), mime = String(m.meta?.mime ?? '')
	if (/^(image\/(?!svg)|video\/|audio\/)/.test(mime)) return null
	return BY[e] ?? (TEXT.test(e) ? 'text' : mime === 'application/pdf' ? 'pdf' : mime === 'text/markdown' ? 'md' : mime.startsWith('text/') ? 'text' : null)
}
export const MOST = 60e6
export const readable = (m: Message) => { const k = kindOf(m); return !!k && k !== 'old' && (m.meta?.size ?? 0) <= (k === 'text' || k === 'md' || k === 'csv' ? 8e6 : MOST) }
/** Office pages and PDFs a server may know how to draw; the others are quicker and sharper here. */
export const drawn = (k: Kind | null) => k === 'pdf' || k === 'word' || k === 'excel' || k === 'slides' || k === 'old'
