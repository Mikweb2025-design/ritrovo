/** A small QR code for an address of up to 106 letters: byte mode, correction level L, versions 1 to 5. */
const SIZE = [[19, 7], [34, 10], [55, 15], [80, 20], [108, 26]]
export function qr(text: string): boolean[][] | null {
	const data = [...new TextEncoder().encode(text)], v = SIZE.findIndex(([d]) => data.length + 2 <= d)
	if (v < 0) return null
	const [room, extra] = SIZE[v], n = 21 + v * 4
	let bits = '0100' + data.length.toString(2).padStart(8, '0') + data.map((b) => b.toString(2).padStart(8, '0')).join('') + '0000'
	const words = bits.match(/.{8}/g)!.map((b) => parseInt(b, 2))
	for (let i = 0; words.length < room; i++) words.push(i % 2 ? 17 : 236)
	// Reed-Solomon over GF(256)
	const exp: number[] = [], log: number[] = []
	for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x = x * 2 ^ (x > 127 ? 285 : 0) }
	const mul = (a: number, b: number) => (a && b ? exp[(log[a] + log[b]) % 255] : 0)
	let gen = [1]
	for (let i = 0; i < extra; i++) { const next = [...gen, 0]; gen.forEach((g, k) => { next[k + 1] ^= mul(g, exp[i]) }); gen = next }
	const rest = [...words, ...Array(extra).fill(0)]
	for (let i = 0; i < room; i++) { const f = rest[i]; gen.forEach((g, k) => { rest[i + k] ^= mul(g, f) }) }
	bits = [...words, ...rest.slice(room)].map((b) => b.toString(2).padStart(8, '0')).join('')
	const m: (boolean | null)[][] = Array.from({ length: n }, () => Array(n).fill(null))
	const set = (x: number, y: number, on: boolean) => { if (x >= 0 && y >= 0 && x < n && y < n) m[y][x] = on }
	for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const r = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, r !== 2 && r !== 4) }
	if (v) for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(n - 7 + x, n - 7 + y, Math.max(Math.abs(x), Math.abs(y)) !== 1)
	for (let i = 8; i < n - 8; i++) { set(i, 6, i % 2 === 0); set(6, i, i % 2 === 0) }
	const f = '111011111000100' // level L, mask 0
	for (let i = 0; i < 15; i++) {
		const on = f[i] === '1'
		if (i < 6) set(i, 8, on); else if (i < 8) set(i + 1, 8, on); else if (i === 8) set(8, 7, on); else set(8, 14 - i, on)
		if (i < 7) set(8, n - 1 - i, on); else set(n - 15 + i, 8, on)
	}
	set(8, n - 8, true)
	let k = 0, up = true
	for (let x = n - 1; x > 0; x -= 2) {
		if (x === 6) x--
		for (let i = 0; i < n; i++) { const y = up ? n - 1 - i : i; for (const c of [x, x - 1]) if (m[y][c] === null) m[y][c] = (bits[k++] === '1') !== ((y + c) % 2 === 0) }
		up = !up
	}
	return m as boolean[][]
}
