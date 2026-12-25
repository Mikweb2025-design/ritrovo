/** What a document is made of here. Only text, numbers and pictures come out of a file; nothing of it can run. */
export interface Run { t: string, b?: boolean, i?: boolean, u?: boolean, s?: boolean, size?: number, color?: string, mark?: string, href?: string, img?: string, w?: number, sup?: 1 | -1 }
export interface Para { k: 'p', runs: Run[], h?: number, align?: string, li?: string, lvl?: number, fill?: string }
export interface Table { k: 't', rows: { cells: { body: Block[], span?: number, down?: number, fill?: string }[] }[] }
export type Block = Para | Table | { k: 'break' }
export interface Cell { v: string, num?: boolean, b?: boolean, i?: boolean, fill?: string, color?: string, span?: number, down?: number, gone?: boolean, align?: string }
export interface Grid { name: string, cols: number[], rows: { n: number, cells: (Cell | undefined)[] }[], more: boolean }
export interface Shape { x: number, y: number, w: number, h: number, body?: Para[], img?: string, fill?: string, line?: string, round?: boolean, v?: 'ctr' | 'b' | 't', turn?: number }
export interface Slide { bg?: string, shapes: Shape[] }
export type Paper = { k: 'text', pages: Block[][], width: number, pad: number } | { k: 'grid', sheets: Grid[] } | { k: 'slides', slides: Slide[], w: number, h: number }

const EL = (n: Node): n is Element => n.nodeType === 1
export const kids = (e: Element | null | undefined, name?: string) => (e ? [...e.childNodes].filter((n): n is Element => EL(n) && (!name || n.localName === name)) : [])
export const kid = (e: Element | null | undefined, ...path: string[]): Element | undefined => { let x: Element | undefined = e ?? undefined; for (const p of path) x = kids(x, p)[0]; return x }
export const all = (e: Element | Document | null | undefined, name: string) => (e ? [...e.getElementsByTagNameNS('*', name)] : [])
/** An attribute, whatever letters stand before its name. */
export const at = (e: Element | null | undefined, name: string): string | undefined => { if (!e) return undefined; for (const a of e.attributes) if (a.localName === name) return a.value; return undefined }
export const hex = (c?: string) => (c && /^#?[0-9a-f]{6}$/i.test(c) ? '#' + c.replace('#', '') : undefined)
export const web = (u?: string | null) => (u && /^(https?:\/\/|mailto:)/i.test(u) ? u : undefined)
const PIC: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' }
/** Pictures live as long as the reader is open. An SVG could carry more than a picture and stays out. */
export class Pictures {
	private known = new Map<string, string>()
	async of(name: string, read: () => Promise<Uint8Array<ArrayBuffer> | null>) {
		const type = PIC[name.split('.').pop()?.toLowerCase() ?? '']; if (!type) return undefined
		if (!this.known.has(name)) { const b = await read(); if (!b) return undefined; this.known.set(name, URL.createObjectURL(new Blob([b], { type }))) }
		return this.known.get(name)
	}
	free() { for (const u of this.known.values()) URL.revokeObjectURL(u); this.known.clear() }
}
export const joined = (dir: string, target: string) => { if (target.startsWith('/')) return target.slice(1); const out = dir.split('/').filter(Boolean); for (const p of target.split('/')) p === '..' ? out.pop() : p !== '.' && out.push(p); return out.join('/') }
