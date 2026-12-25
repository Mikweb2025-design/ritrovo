/** Office files are zip archives. The browser can unpack them by itself; only the list of what is inside has to be read. */
const MOST = 80e6
/** How much text and how many elements a part may have: for the picture in the conversation, and for reading. */
const PART = { few: [5e6, 2e5], full: [4e7, 2.5e6] } as const
export class Zip {
	private at = new Map<string, { how: number, from: number, size: number, full: number }>()
	private spent = 0
	constructor(private b: Uint8Array<ArrayBuffer>, private few = false) {
		const v = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = b.length - 22
		while (e >= 0 && e > b.length - 65600 && v.getUint32(e, true) !== 0x06054b50) e--
		if (e < 0 || v.getUint32(e, true) !== 0x06054b50) throw new Error('no zip')
		let p = v.getUint32(e + 16, true)
		for (let i = v.getUint16(e + 10, true); i > 0 && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; i--) {
			const n = v.getUint16(p + 28, true), name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + n))
			this.at.set(name, { how: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), full: v.getUint32(p + 24, true), from: v.getUint32(p + 42, true) })
			p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true)
		}
	}
	has(name: string) { return this.at.has(name) }
	get names() { return [...this.at.keys()] }
	/** A tiny file can unpack to more than a computer has: there is an end to it. */
	async bytes(name: string, most = MOST): Promise<Uint8Array<ArrayBuffer> | null> {
		const f = this.at.get(name); if (!f) return null
		const v = new DataView(this.b.buffer, this.b.byteOffset), s = f.from + 30 + v.getUint16(f.from + 26, true) + v.getUint16(f.from + 28, true), raw = this.b.subarray(s, s + f.size)
		if (f.how === 0) return raw
		if (f.how !== 8) return null
		const r = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), out: Uint8Array[] = []; let n = 0
		for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; this.spent += value.length; if (this.spent > MOST || n > most) { void r.cancel(); throw new Error('too large') } out.push(value) }
		const all = new Uint8Array(n); let o = 0; for (const x of out) { all.set(x, o); o += x.length }
		return all
	}
	async xml(name: string): Promise<Document | null> {
		const [size, tags] = PART[this.few ? 'few' : 'full'], b = await this.bytes(name, size); if (!b) return null
		// A few bytes in the archive can stand for millions of elements, and those cost far more than their letters.
		let k = b.length > size ? tags + 1 : 0; for (let i = 0; i < b.length && k <= tags; i++) if (b[i] === 60) k++
		if (k > tags) throw new Error('too large')
		const d = new DOMParser().parseFromString(new TextDecoder().decode(b), 'application/xml')
		return d.getElementsByTagName('parsererror').length ? null : d
	}
}
