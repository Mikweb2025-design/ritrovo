import { createRequire } from 'node:module'; const require = createRequire('/')
import { expect, test, vi } from 'vitest'
;(globalThis as any).window = globalThis; (globalThis as any).matchMedia = () => ({ matches: false })
const { Ink, clean } = await import('../src/board'), { hit } = await import('../src/boardview')
vi.useFakeTimers()
let worst = 0, sentN = 0
function net(names: string[], loss = 0) {
	const peers: any[] = []
	const add = (sid: string) => {
		const p: any = { sid }
		const call: any = { group: 0, conn: { sid, now: () => Date.now() / 1000, get sessions() { return peers.map((q) => ({ sid: q.sid, name: q.sid, actor: q.sid, inCall: true, group: 0 })) } },
			transport: { get remotes() { return new Map(peers.filter((q) => q !== p).map((q) => [q.sid, 1])) }, send: (d: any) => { const s = JSON.stringify(d); worst = Math.max(worst, new TextEncoder().encode(s).length); sentN++; for (const q of peers) if (q !== p && Math.random() >= loss) setTimeout(() => { const m = JSON.parse(s), f = ({ bh: 'heard', bq: 'asked', bm: 'got' } as any)[m.k]; q.ink[f](sid, m) }, 40 + (sid.charCodeAt(0) * q.sid.charCodeAt(0)) % 150) } } }
		p.ink = new Ink(call, 0); p.call = call; setInterval(() => p.ink.beat(), 3000); peers.push(p); return p
	}
	names.forEach(add); return { peers, add }
}
const note = (ink: any, x = '') => ({ i: ink.newId(), v: 0, w: '', k: 'note', o: ink.tick(), c: 1, p: [10, 10, 0], x, b: 'é'.repeat(60), f: 0 })
const line = (ink: any, n: number) => { const tag = {}; ink.begin('pen', 1, [1500, 800, 50]); for (let i = 0; i < n; i++) ink.draw([1000 + i % 500, 800, 50], tag); ink.lift(tag); return tag }
const state = (i: any) => JSON.stringify([[...i.all.values()].sort((a: any, b: any) => (a.i < b.i ? -1 : 1)), i.slate, i.wiped])
const run = (s: number) => vi.advanceTimersByTimeAsync(s * 1000)
const same = (ps: any[]) => { for (const p of ps) expect(state(p.ink)).toBe(state(ps[0].ink)) }

test('random actions with a third lost converge, late comer too', async () => {
	for (let round = 0; round < 6; round++) {
		const { peers, add } = net(['anna', 'ben', 'cleo', 'dora'], 0.3); peers[0].ink.show()
		for (let s = 0; s < 250; s++) {
			const ink = peers[Math.floor(Math.random() * 4)].ink, live = [...ink.all.values()].filter((o: any) => o.k !== 'gone') as any[], any = live[Math.floor(Math.random() * live.length)], r = Math.random()
			if (r < 0.45) line(ink, 5 + Math.random() * 40); else if (r < 0.6) ink.write([note(ink, 'hallo')], {}); else if (r < 0.75 && any) ink.erase([any], {}); else if (r < 0.88) ink.undo(); else if (r < 0.9) ink.clear(); else if (r < 0.93) ink.turn(); else if (any?.k === 'note') ink.write([{ ...any, x: 'x' + s }], {})
			await run(Math.random() * 0.15)
		}
		await run(20); const late = add('emil'); await run(90); same(peers); expect(late.ink.open).toBe(true); expect(late.ink.alive).toBe([...late.ink.all.values()].filter((o: any) => o.k !== 'gone').length)
		const calm = sentN; await run(30); expect(sentN - calm).toBeLessThanOrEqual(55); peers.length = 0; vi.clearAllTimers()
	}
}, 60000)
test('full board reaches a late comer; sizes and pace', async () => {
	const { peers, add } = net(['anna', 'ben', 'cleo']); const a = peers[0].ink; a.show()
	for (let i = 0; i < 1500; i++) line(a, 40); line(a, 1500)
	for (let i = 0; i < 50; i++) a.write([note(a, '漢'.repeat(300))], {})
	await run(120); same(peers); add('emil'); const n = sentN; await run(100); same(peers); require('fs').writeFileSync('/private/tmp/claude-501/s/419871224588/scratchpad/n.txt', [worst, sentN - n, peers[3].ink.alive, peers[0].ink.alive].join())
	expect(worst).toBeLessThan(8192); peers.length = 0; vi.clearAllTimers()
}, 60000)
test('undo', async () => {
	const { peers } = net(['anna', 'ben']); const [a, b] = peers.map((p) => p.ink)
	line(a, 1000); expect(a.alive).toBe(3); a.undo(); expect(a.alive).toBe(0)
	line(a, 5); const o = note(a, 'one'); a.write([o], {}); a.write([{ ...a.all.get(o.i), x: 'two' }], {}); await run(1)
	b.clear(); await run(1); expect(a.alive).toBe(0); b.undo(); await run(1); expect(a.alive).toBe(2); expect(a.all.get(o.i).x).toBe('two'); same(peers)
	const c = net(['x', 'y']); const x = c.peers[0].ink; line(x, 5); const m = note(x, 'one'); x.write([m], {}); x.write([{ ...x.all.get(m.i), x: 'two' }], {}); x.clear()
	x.undo(); expect(x.alive).toBe(2); x.undo(); expect(x.all.get(m.i).x).toBe('one'); x.undo(); expect(x.alive).toBe(1); x.undo(); expect(x.alive).toBe(0)
	// closing is for oneself, and coming back does not call the others
	a.show(); await run(1); expect(b.open).toBe(true); b.hide(); await run(7); expect(b.open).toBe(false); a.hide(); await run(1); b.show(); await run(1); expect(a.open).toBe(true)
	peers.length = 0; vi.clearAllTimers()
})
test('rubbish', () => {
	const { peers } = net(['anna', 'ben']); const a = peers[0].ink
	for (const l of [null, 5, [null, 1, {}, { i: '__proto__' }], [{ i: 'abcd', v: 1, w: 'a', k: 'pen', o: 1, c: 0, p: [1, 2, NaN] }], [{ i: 'abcd', v: 9e15, w: 'a', k: 'gone' }]]) a.got('ben', { l, s: l, c: l, z: l })
	a.heard('ben', { t: 'x', c: 9e15, u: -1, h: {} }); a.asked('ben', { to: 'anna', h: 'z,z' }); expect(a.all.size).toBe(0); expect(a.wiped).toBe(0)
	const ok = { i: 'abcd', v: 5, w: 'a', k: 'round', o: 4, c: 0, p: [100, 100, 0, 300, 200, 0] }; const o = clean(ok, 10)!; expect(hit(o, 200, 100)).toBe(true); expect(hit(o, 200, 150)).toBe(false)
})
