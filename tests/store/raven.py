"""The raven of the hall: grown feather by feather, in flight and sitting on the back of a chair.
blender -b --factory-startup -P tests/store/raven.py -- <dir> <samples> fly perch perch2 [fly3 ...]   (fly3: only the picture 3 of 12)
python3 tests/store/raven.py <dir>   puts the pictures together: img/raven/{fly,perch,perch2}.webp
One unit is ten centimetres. The bird looks to +x, its left is +y, up is +z."""
import math, os, sys
FRAMES, CELL, SIT, WIDE = 12, 320, 480, 4.5
def pack(src):
	from PIL import Image
	out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../img/raven'); os.makedirs(out, exist_ok=True)
	def small(name, n): # made smaller with the colours weighed by the alpha: no dark or bright seam
		return Image.open(f'{src}/{name}.png').convert('RGBA').convert('RGBa').resize((n, n), Image.LANCZOS).convert('RGBA')
	def save(im, name, q): im.save(f'{out}/{name}.webp', quality=q, alpha_quality=90, method=6); print(name, im.size, os.path.getsize(f'{out}/{name}.webp'))
	sheet = Image.new('RGBA', (CELL * FRAMES, CELL))
	for i in range(FRAMES): sheet.paste(small(f'fly{i}', CELL), (i * CELL, 0))
	save(sheet, 'fly', 86); [save(small(n, SIT), n, 90) for n in ('perch', 'perch2')]
if '--' not in sys.argv: pack(sys.argv[1]); sys.exit()

import bpy, random
import numpy as np
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view as seen
out, samples, *want = sys.argv[sys.argv.index('--') + 1:]; samples = int(samples); D = bpy.data; S = lambda: bpy.context.scene
V = lambda *a: np.array(a, float); rad = math.radians
def unit(a): return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-9)
def ease(a, b, x): k = np.clip((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k)
def spline(p, n):
	"""A smooth way through all the points of p."""
	p = np.array(p, float); q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]]); r = []
	for u in np.linspace(0, len(p) - 1, n): i = min(int(u), len(p) - 2); f = u - i; a, b, c, d = q[i:i + 4]; r.append(.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3))
	return np.array(r)

class Mesh:
	"""Collects surfaces; every point remembers where on its feather it is: across, along, which one."""
	def __init__(m): m.v, m.f, m.a, m.n = [], [], [], 0
	def grid(m, P, A, close=False):
		h, w = P.shape[:2]; i = np.arange(h * w).reshape(h, w) + m.n
		if close: i = np.hstack([i, i[:, :1]])
		m.f.append(np.stack([i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]], -1).reshape(-1, 4)); m.v.append(P.reshape(-1, 3)); m.a.append(A.reshape(-1, 3)); m.n += h * w
	def feather(m, C, side, up, half, lead=1., hollow=.25, tone=None):
		"""C: the shaft; side and up: its frame; half: the width of the vane; lead: how narrow the front vane is."""
		u = np.array([-1, -.55, 0, .55, 1.]); k = np.where(u < 0, lead, 1.) * u; w = half[:, None] * k[None]
		P = C[:, None] + side[:, None] * w[..., None] - up[:, None] * (hollow * np.abs(w) * np.abs(u)[None])[..., None]
		n = len(C); A = np.zeros((n, 5, 3)); A[..., 0] = u; A[..., 1] = np.linspace(0, 1, n)[:, None]; A[..., 2] = random.random() if tone is None else tone; m.grid(P, A)
	def tube(m, C, r, sides=10, flat=1.):
		C = np.array(C, float); T = unit(np.gradient(C, axis=0)); ref = V(0, 1, 0) if abs(T[0][1]) < .8 else V(0, 0, 1); s = unit(np.cross(T, ref)); b = np.cross(T, s); a = np.linspace(0, 2 * np.pi, sides, endpoint=False)
		r = np.array(r, float)[:, None, None]; m.grid(C[:, None] + r * (np.cos(a)[None, :, None] * s[:, None] * flat + np.sin(a)[None, :, None] * b[:, None]), np.zeros((len(C), sides, 3)), True)
	def make(m, name, material, bend=None):
		v = np.vstack(m.v); f = np.vstack(m.f)
		if bend: v = bend(v)
		me = D.meshes.new(name); me.from_pydata(v.tolist(), [], f.tolist()); at = me.attributes.new('fe', 'FLOAT_VECTOR', 'POINT'); at.data.foreach_set('vector', np.vstack(m.a).astype('f').ravel()); me.materials.append(material); me.shade_smooth()
		o = D.objects.new(name, me); S().collection.objects.link(o); return o

# ---- how wide a feather is from root to tip
def vane(v, point=.35, root=.35): return (root + (1 - root) * ease(0, .35, v)) * np.sqrt(np.clip(1 - np.clip((v - (1 - point)) / point, 0, 1) ** 2.2, 0, 1)) + .002

class Body:
	def __init__(b, keys):
		k = spline(keys, 600); b.c = np.stack([k[:, 0], 0 * k[:, 0], k[:, 1]], -1); b.r = np.maximum(k[:, 2:5], .015); T = unit(np.gradient(b.c, axis=0)); b.T = T; b.U = np.stack([T[:, 2], 0 * T[:, 0], -T[:, 0]], -1); b.t = np.linspace(0, 1, 600); b.speed = np.linalg.norm(np.gradient(b.c, axis=0), axis=1) * 599
	def at(b, a, t): return np.stack([np.interp(t, b.t, a[:, i]) for i in range(a.shape[1])], -1)
	def p(b, t, phi):
		c, U, r = b.at(b.c, t), b.at(b.U, t), b.at(b.r, t); co, si = np.cos(phi), np.sin(phi); return c + U * (co * np.where(co > 0, r[..., 1], r[..., 2]))[..., None] + V(0, 1, 0) * (si * r[..., 0])[..., None]
	def frame(b, t, phi):
		P = b.p(t, phi); a = unit(b.p(t + .004, phi) - b.p(t - .004, phi)); s = unit(b.p(t, phi + .02) - b.p(t, phi - .02)); return P, a, s, unit(np.cross(s, a)) * 1.
	def lay(b, m, t, phi, L, W, lift=.12, base=.0, n=6, turn=0., point=.5, tone=None):
		"""One feather that lies on the body and stands off a little at its tip."""
		v = np.linspace(0, 1, n); ts = np.clip(t + L * v * math.cos(turn) / np.interp(t, b.t, b.speed), 0, 1); ph = phi + L * v * math.sin(turn) / max(.12, float(np.interp(t, b.t, b.r[:, 0]))); P, a, s, N = b.frame(ts, ph); o = np.sign(np.sum(N * (P - b.at(b.c, ts)), -1))[:, None]; N = N * o
		base = base(ts) if callable(base) else base; m.feather(P + N * (base + lift * L * v ** 1.3)[:, None], s, N, W * vane(v, point), tone=tone, hollow=.35)
	def plumage(b, m, t0, t1, size, skip=lambda t, phi: False, lift=lambda t: .10):
		"""Rows like tiles, from the tail to the head."""
		t = t1
		while t > t0:
			L, W = size(t); r = b.at(b.r, np.array(t)); n = max(8, int(2 * math.pi * (r[0] + (r[1] + r[2]) / 2) / 2 / (W * 1.15))); off = random.random()
			for i in range(n):
				phi = 2 * math.pi * (i + off + random.uniform(-.25, .25)) / n - math.pi
				if skip(t, phi): continue
				b.lay(m, t + random.uniform(-.3, .3) * .4 * L / float(np.interp(t, b.t, b.speed)), phi, L * random.uniform(.85, 1.2), W * random.uniform(.85, 1.15), lift(t) * random.uniform(.4, 1.6), turn=random.gauss(0, .10))
			t -= .42 * L / float(np.interp(t, b.t, b.speed))
		q = np.linspace(0, 1, 90); a = np.linspace(0, 2 * np.pi, 40, endpoint=False); T, A = np.meshgrid(q, a, indexing='ij'); m.grid(b.p(T, A) - 0 * .01, np.zeros((90, 40, 3)), True)
	def head(b, m, beak, eye, gape):
		"""Hackles, bristles, beak and eyes. The first quarter of the spine is the head."""
		for i in range(330): # the shaggy throat
			t = random.uniform(.10, .40); phi = math.pi + random.gauss(0, .62); k = ease(.08, .2, t) * (1 - .45 * ease(.30, .42, t)); b.lay(m, t, phi, (.32 + .36 * k) * random.uniform(.8, 1.25), .040, .20 * k + .06, .01, turn=random.gauss(0, .16), point=.85, n=7)
		o, f, u = b.c[0], -b.T[0], b.U[0]; f = V(1, 0, -.13); u = unit(np.cross(f, V(0, 1, 0)) * -1); u = u if u[2] > 0 else -u; o = o - f * .16 + u * .01; y = V(0, 1, 0); L = .86
		s = np.linspace(0, 1, 26); top = .200 * (1 - .06 * s) - .225 * s ** 4; low = -.015 - .035 * s ** 3 - .035 * np.clip((s - .9) / .1, 0, 1); w = .140 * (1 - s) ** .55 * (1 - .15 * s) + .006; top = np.maximum(top, low + .012 * (1 - s) + .006)
		def half(lo, hi, w, s, keel, turn=0.): # a tent with a rounded ridge
			a = np.linspace(-1, 1, 15); z = lo[:, None] + (hi - lo)[:, None] * (1 - np.abs(a) ** keel)[None]; Y = w[:, None] * (np.sign(a) * np.abs(a) ** .62)[None]; x = s[:, None] * L * np.ones(15)[None]
			c, q = math.cos(turn), math.sin(turn); X, Z = (x - .16) * c + z * q + .16, -(x - .16) * q + z * c; P = o + X[..., None] * f + Y[..., None] * y + Z[..., None] * u; return P
		beak.grid(half(low, top, w, s, 2.3), np.zeros((26, 15, 3)), True); s2 = s * .93; beak.grid(half(-.02 - .05 * s ** 3, -.175 + .135 * s ** 2.2 - .02 * s, w * .90, s2, 2.6, gape), np.zeros((26, 15, 3)), True)
		if gape: k = np.linspace(.15, .72, 9); beak.tube([o + f * (.16 + (q - .16) * math.cos(gape * .7)) - u * ((q - .16) * math.sin(gape * .7) + .02) for q in k], .035 * np.sqrt(1 - np.linspace(0, .97, 9) ** 2), 8, .5)
		for i in range(260): # bristles over the nostrils
			q = random.uniform(-.02, .12); a = random.uniform(-1.25, 1.25); R = V(0, 0, 0) + o + f * (q + .05) + u * (.03 + .165 * math.cos(a)) + y * (.150 * math.sin(a)); l = random.uniform(.20, .36); v = np.linspace(0, 1, 5)
			d = unit(f + u * random.uniform(-.13, -.02) + y * random.uniform(-.06, .06)); N = unit(u * math.cos(a) + y * math.sin(a)); C = R + d * (l * v)[:, None] + N * (.008 * np.sin(v * 2.6))[:, None]; e = np.ones((5, 1)); m.feather(C, e * unit(np.cross(N, d)), e * N, .017 * (1.02 - v), hollow=0)
		for a in (-1, 1):
			P, _, _, N = b.frame(np.array([.082]), np.array([a * rad(76)])); N = N[0] * np.sign(N[0][1] * a); P = P[0] - N * .028; g, h = np.meshgrid(np.linspace(0, math.pi, 17), np.linspace(0, 2 * math.pi, 24, endpoint=False), indexing='ij'); r = .070
			eye.grid(P + r * np.stack([np.sin(g) * np.cos(h), np.sin(g) * np.sin(h), np.cos(g)], -1), np.zeros((17, 24, 3)), True)
			s1 = unit(np.cross(N, V(0, 0, 1))); s2 = np.cross(s1, N); q = np.linspace(0, 2 * math.pi, 21); beak.tube([P + N * .034 + .063 * (math.cos(x) * s1 * 1.08 + math.sin(x) * s2 * .92) for x in q], [.009] * 21, 6)

def tail(m, root, back, up, spread, n=12, L=2.35):
	"""A wedge: the middle ones are the longest and lie on top."""
	y = np.cross(up, back)
	for i in sorted(range(n), key=lambda i: -abs(i - (n - 1) / 2)):
		k = (i - (n - 1) / 2) / ((n - 1) / 2); a = k * spread; l = L * (1 - .27 * abs(k) ** 1.4); v = np.linspace(0, 1, 14); d = back * math.cos(a) + y * math.sin(a); s = unit(np.cross(up, d)); C = root + y * (.12 * k) + d * (l * v)[:, None] - up * (.05 * abs(k) + .10 * abs(k) * v + .10 * v ** 2)[:, None]
		if k > 0: s = -s
		m.feather(C, np.ones((14, 1)) * s, np.ones((14, 1)) * up, .215 * vane(v, .16, .4), .75, .05)

def wing(m, side, at, fold, arm, hand, tip, twist):
	"""An open wing. It is drawn flat (s: outwards, c: backwards) and then bent along the span, so nothing comes apart when it beats."""
	mix = lambda a, b: a + (b - a) * fold; ln = lambda p, l, a: p + l * V(math.cos(a), math.sin(a))
	sh = V(0, 0); a1, a2, a3 = rad(mix(24, 56)), rad(mix(-27, -52)), rad(mix(9, 52)); el = ln(sh, 1.0, a1); wr = ln(el, 1.3, a2); ha = ln(wr, 1.0, a3)
	g = np.linspace(-1, 8, 901); reach = wr[0]; e = rad(arm) + (rad(hand) - rad(arm)) * ease(reach * .55, reach * 1.35, g) + (rad(tip) - rad(hand)) * ease(ha[0] * .9, ha[0] + 3.3, g); e = np.where(g < 0, rad(arm), e); dy, dz = np.cumsum(np.cos(e)) * .01, np.cumsum(np.sin(e)) * .01; dy -= np.interp(0, g, dy); dz -= np.interp(0, g, dz)
	def bend(s, c, n):
		s, c, n = np.broadcast_arrays(*[np.asarray(q, float) for q in (s, c, n)]); E = np.interp(s, g, e); tw = rad(twist) * ease(.5, ha[0] + 1.5, s) ; N = np.stack([0 * E, -np.sin(E), np.cos(E)], -1); X = np.zeros_like(N); X[..., 0] = 1
		b = -X * np.cos(tw)[..., None] + N * np.sin(tw)[..., None]; q = N * np.cos(tw)[..., None] + X * np.sin(tw)[..., None]; P = np.stack([0 * s, np.interp(s, g, dy), np.interp(s, g, dz)], -1) + b * c[..., None] + q * n[..., None]; return (P + V(at[0], at[1], at[2])) * V(1, side, 1)
	def put(R, psi, L, W, n0, n1, lead=1., curl=.12, steps=12, hollow=.05, tone=None, sag=.05):
		v = np.linspace(0, 1, steps); a = psi + curl * (v - .3); st = L / (steps - 1); s = R[0] + np.concatenate([[0], np.cumsum(np.cos(a[:-1]) * st)]); c = R[1] + np.concatenate([[0], np.cumsum(np.sin(a[:-1]) * st)]); n = n0 + (n1 - n0) * v - sag * L * v ** 2
		C = bend(s, c, n); q = .01; Sd = unit(bend(s - np.sin(a) * q, c + np.cos(a) * q, n) - C); U = unit(bend(s, c, n + q) - C); m.feather(C, Sd, U, W, lead, hollow, tone)
	# roots and directions of the flight feathers: u runs 0 body, 1 elbow, 2 wrist, 3 end of the hand
	J = [V(-.25, .30), el, wr, ha]; root = lambda u: J[min(int(u), 2)] + (J[min(int(u), 2) + 1] - J[min(int(u), 2)]) * (u - min(int(u), 2)); p1, p10 = mix(74, 84), mix(13, 55)
	psi = lambda u: rad(np.interp(u, [0, 1, 2, 2.35, 2.7, 3], [104, 99, p1, p1 + (p10 - p1) * .42, p1 + (p10 - p1) * .74, p10]))
	F = [V(-.25, -.42), V((sh + wr)[0] * .5, min(0, wr[1]) * .5 - .17), wr + V(.02, -.13), ha + V(.05, -.05)]; front = lambda u: F[min(int(u), 2)] + (F[min(int(u), 2) + 1] - F[min(int(u), 2)]) * (u - min(int(u), 2))
	long = [2.15, 2.25, 2.42, 2.70, 3.02, 3.30, 3.44, 3.38, 3.02, 2.25]
	for i in range(9, -1, -1): # the hand: the outer ones are narrow from the middle on, the fingers
		u = 2 + (i + .3) / 9.7; v = np.linspace(0, 1, 18); w = .235 * vane(v, .20, .35) * (1 - (.50 if i > 3 else .12 * i / 3) * ease(.40, .60, v)); put(root(u), psi(u), long[i], w, -.004 * i, .02 - .006 * i, .55 if i > 3 else .75, .16, 18, .05, sag=.02 - .014 * (i - 5) / 4 * (i > 3))
	for i in range(11, -1, -1): u = 1 + (i + .3) / 12; v = np.linspace(0, 1, 13); put(root(u), psi(u) + random.gauss(0, .012), 2.02 + .10 * u - .12 * fold, .235 * vane(v, .16, .4), .004, .012 + .003 * (11 - i), .8, .10, 13)
	for i in range(6, -1, -1): u = (i + .3) / 7; v = np.linspace(0, 1, 12); put(root(u), psi(u), 1.45 + .55 * u, .235 * vane(v, .25, .4), .01, .03 + .005 * (6 - i), .9, .06)
	thick = lambda u, k: (.16 - .036 * u) * (np.sin(np.pi * np.clip(k, 0, 1) ** .55) ** .8)   # the arm under the feathers: k 0 at the front, 1 behind
	us, ks = np.linspace(0, 3, 40), np.linspace(0, 1, 12); top, bot = [], []
	for u in us: f, r = front(u), root(u) + V(math.cos(psi(u)), math.sin(psi(u))) * .3; q = f + (r - f) * ks[:, None]; h = thick(u, ks); top.append(bend(q[:, 0], q[:, 1], h)); bot.append(bend(q[:, 0], q[:, 1], -.45 * h)[::-1])
	m.grid(np.concatenate([np.array(top), np.array(bot)[:, 1:-1]], 1), np.zeros((40, 22, 3)), True)
	for way in (1, -1): # coverts above and below
		for row, (k, l, w, count) in enumerate([(1.0, 1.02, .165, 30), (.72, .66, .135, 34), (.50, .46, .115, 38), (.33, .34, .10, 42), (.17, .28, .09, 44), (.03, .24, .085, 46)]):
			for i in range(count):
				u = 3 * (i + random.uniform(.2, .8)) / count; f, r = front(u), root(u); R = f + (r - f) * k; h = thick(u, k * .8) * (1 if way > 0 else -.45); l1 = l * (1.25 if row == 0 and u > 2 else 1) * random.uniform(.9, 1.1); v = np.linspace(0, 1, 7); a = psi(u) + random.gauss(0, .05)
				put(R, a, l1, w * vane(v, .42, .5), h + way * .012, way * (.030 + .012 * (5 - row) * 0 + .012), 1., .08, 7, .25 * way, sag=.02)

def folded(b, m, side):
	"""The closed wing, laid on the flank: a from the bend of the wing to its tip, h from its upper to its lower edge."""
	A = lambda a: np.interp(a, [0, 1], [.335, 1.0]); hi = lambda a: np.interp(a, [0, .15, .4, .7, 1], [62, 34, 16, 6, 4]); lo = lambda a: np.interp(a, [0, .15, .4, .7, 1], [92, 118, 116, 98, 60])
	def on(a, h, up):
		phi = np.radians(hi(a) + (lo(a) - hi(a)) * h) * side; P, T, s, N = b.frame(np.minimum(A(a), .80), phi); C = b.at(b.c, np.minimum(A(a), .80)); N = N * np.sign(np.sum(N * (P - C), -1))[..., None]; over = np.maximum(A(a) - .80, 0) * REACH
		bulge = (.10 * np.sin(np.pi * np.clip(h, 0, 1)) ** .6 * (1 - .5 * a) + .03) * (.15 + .85 * ease(0, .22, a)); return P + N * (bulge + up)[..., None] + (OUT * V(1, side, 1)) * over[..., None], N
	def put(a0, h0, a1, h1, W, up0, up1, n=14, point=.2, lead=1., bow=0., tone=None, hollow=.15):
		v = np.linspace(0, 1, n); a = a0 + (a1 - a0) * v; h = h0 + (h1 - h0) * v + bow * np.sin(np.pi * v); C, N = on(a, h, (up0 + (up1 - up0) * v) * (.25 + .75 * ease(0, .22, a))); T = unit(np.gradient(C, axis=0)); s = unit(np.cross(N, T)) * side; m.feather(C, s, N, W * vane(v, point, .5), lead, hollow, tone)
	for i in range(8): k = i / 7; put(.30, .80 - .1 * k, .80 + .22 * k, .86 - .50 * k, .125, .010 + .012 * k, .015 + .010 * k, 18, .12, .7) # primaries, one long bundle
	for i in range(10): k = i / 9; put(.20, .92 - .72 * k, .74 - .02 * k + .03 * math.sin(k * 3), .84 - .74 * k, .150, .07 + .010 * k, .075 + .014 * k, 14, .16, .85) # secondaries, and the broad ones of the back
	for i in range(12): k = i / 11; put(.13, .95 - .85 * k, .47 - .05 * abs(k - .4), .93 - .84 * k, .135, .11 + .004 * i, .115 + .004 * i, 10, .30)
	for i in range(13): k = i / 12; put(.08, .96 - .88 * k, .335 - .03 * abs(k - .4), .95 - .87 * k, .125, .135 + .003 * i, .14 + .003 * i, 8, .42)
	for j in range(6): # the small ones of the shoulder
		for i in range(13): k = (i + .5 * (j % 2) + random.uniform(-.2, .2)) / 12.5; a0 = .15 - .035 * j; put(a0, 1.0 - .96 * k, a0 + .115 * random.uniform(.9, 1.15), 1.0 - .96 * k, .105, .145 + .004 * j, .165 + .004 * j, 7, .55, hollow=.3)
REACH, OUT = 1., V(-1, 0, 0)

def leg(m, skin, claw, hip, foot, side):
	"""Trousers, the scaled shank, three toes that grip over the edge and one behind."""
	ank = foot + V(-.12, 0, .46); q = spline([hip, hip + (ank - hip) * .55 + V(.05, 0, 0), ank + V(.02, 0, .02)], 9); m.tube(q, np.interp(np.linspace(0, 1, 9), [0, .5, 1], [.44, .30, .085]), 14)
	for i in range(300):
		k = random.uniform(.0, .96); c = np.array([np.interp(k, np.linspace(0, 1, 9), q[:, j]) for j in range(3)]); r = np.interp(k, [0, .5, 1], [.44, .30, .09]); a = random.uniform(0, 2 * math.pi); d = unit(ank - hip); s1 = unit(np.cross(d, V(0, 1, 0))); s2 = np.cross(d, s1); N = math.cos(a) * s1 + math.sin(a) * s2; v = np.linspace(0, 1, 6); l = random.uniform(.24, .38); e = np.ones((6, 1)); m.feather(c + N * r + (d * (l * v)[:, None]) + N * (.05 * v - (r * .55 * v if k > .5 else .10 * v))[:, None], e * np.cross(N, d), e * N, .040 * vane(v, .7))
	n = 22; t = np.linspace(0, 1, n); skin.tube(ank + (foot + V(0, 0, .07) - ank) * t[:, None], .066 + .007 * np.sin(t * 60) + .02 * (1 - t) ** 4 + .02 * t ** 6, 12)
	for a, l in ((-24, .50), (4, .62), (32, .48), (184, .40)):
		a = rad(a) * side; d = V(math.cos(a), math.sin(a), 0); k = np.linspace(0, 1, 26); drop = -.10 * np.clip((k - .62) / .38, 0, 1) ** 1.8 if abs(a) < 2 else -.10 * k ** 3; hump = .035 * np.sin(np.pi * np.clip(k * 1.1, 0, 1)); C = foot + V(0, 0, .062) + d * (l * k)[:, None] + V(0, 0, 1) * (hump + drop)[:, None]; skin.tube(C, .058 - .018 * k + .007 * np.sin(k * 42), 10)
		e = C[-1]; g = unit(C[-1] - C[-3]); k = np.linspace(0, 1, 9); claw.tube(e + g * (.15 * k)[:, None] + V(0, 0, -.09) * (k ** 2)[:, None] + V(0, 0, .02), .036 * (1.03 - k) ** .8, 8)

def looks(fly): # in flight the feathers are duller: a flat wing would flash like a mirror
	def new(name, **kw):
		m = D.materials.new(name); m.use_nodes = True; p = next(q for q in m.node_tree.nodes if q.type == 'BSDF_PRINCIPLED')
		for k, v in kw.items():
			i = p.inputs.get(k.replace('_', ' '))
			if i: i.default_value = v
		return m, p
	fe, p = new('feather', Roughness=.36, Specular_IOR_Level=.27 if fly else .50, Specular_Tint=(.52, .60, 1, 1), Coat_Weight=.0, Sheen_Weight=.05, Sheen_Roughness=.4, Sheen_Tint=(.45, .40, 1, 1)); t = fe.node_tree; N, K = t.nodes, t.links
	def math_(op, a, b=None, c=None):
		n = N.new('ShaderNodeMath'); n.operation = op
		for i, q in enumerate((a, b, c)):
			if q is None: continue
			if isinstance(q, (int, float)): n.inputs[i].default_value = q
			else: K.new(q, n.inputs[i])
		return n.outputs[0]
	at = N.new('ShaderNodeAttribute'); at.attribute_name = 'fe'; x = N.new('ShaderNodeSeparateXYZ'); K.new(at.outputs['Vector'], x.inputs[0]); u, v, r = x.outputs; au = math_('ABSOLUTE', u)
	barb = math_('SINE', math_('ADD', math_('MULTIPLY', v, 190.), math_('MULTIPLY', au, -26.))); shaft = math_('SUBTRACT', 1., math_('MINIMUM', math_('MULTIPLY', au, 9.), 1.)); no = N.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 9
	bu = N.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .22; bu.inputs['Distance'].default_value = .012; K.new(math_('ADD', math_('MULTIPLY', barb, .10), math_('MULTIPLY', shaft, .8)), bu.inputs['Height']); K.new(bu.outputs[0], p.inputs['Normal'])
	K.new(math_('ADD', math_('ADD', .43 if fly else .33, math_('MULTIPLY', r, .15)), math_('MULTIPLY', no.outputs[0], .14)), p.inputs['Roughness'])
	ra = N.new('ShaderNodeValToRGB'); ra.color_ramp.elements[0].color = (.0045, .0050, .0085, 1); ra.color_ramp.elements[1].color = (.012, .011, .020, 1); K.new(r, ra.inputs[0]); K.new(ra.outputs[0], p.inputs['Base Color'])
	be, _ = new('beak', Base_Color=(.010, .010, .011, 1), Roughness=.40, Specular_IOR_Level=.45, Specular_Tint=(.66, .72, 1, 1), Coat_Weight=.08, Coat_Roughness=.22); ey, _ = new('eye', Base_Color=(.010, .005, .003, 1), Roughness=.04, Specular_IOR_Level=.8, Coat_Weight=1., Coat_Roughness=.02); sk, _ = new('skin', Base_Color=(.012, .012, .014, 1), Roughness=.50, Specular_IOR_Level=.40, Specular_Tint=(.6, .68, 1, 1))
	return fe, be, ey, sk

def area(at, to, size, power, colour):
	l = D.lights.new('a', 'AREA'); l.size = size; l.energy = power; l.color = colour; o = D.objects.new('a', l); o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); S().collection.objects.link(o)

FLY = [(2.10, .30, .13, .11, .13), (1.97, .33, .23, .185, .205), (1.70, .35, .35, .31, .32), (1.38, .30, .37, .32, .38), (.95, .19, .47, .40, .50), (.40, .06, .64, .50, .66), (-.2, 0, .66, .50, .64), (-.8, .02, .50, .40, .46), (-1.4, .08, .31, .24, .27), (-1.9, .11, .18, .11, .12), (-2.2, .12, .06, .05, .05)]
SITS = [(2.06, 3.10, .13, .11, .13), (1.92, 3.14, .235, .19, .21), (1.62, 3.15, .37, .325, .33), (1.26, 2.97, .43, .37, .46), (.98, 2.58, .53, .44, .58), (.66, 2.10, .68, .53, .68), (.23, 1.61, .73, .56, .72), (-.26, 1.17, .64, .50, .58), (-.74, .82, .45, .36, .38), (-1.14, .57, .27, .2, .2), (-1.46, .40, .12, .1, .08)]
def size(t): k = float(np.interp(t, [0, .10, .25, .4, .6, .8, 1], [.10, .15, .24, .40, .50, .50, .40])); return k, k * float(np.interp(t, [0, .3, 1], [.28, .27, .26]))

def flying(p):
	"""p: 0..1 through one beat. Down with an open wing, up with a folded one; the hand follows the arm."""
	random.seed(4); w = 2 * math.pi * (p + .045 * math.sin(2 * math.pi * p)); b = Body(FLY); m, beak, eye = Mesh(), Mesh(), Mesh(); fold = max(0., -math.sin(w + .08)) ** 1.3 * .80
	arm = 14 + 41 * math.cos(w); hand = 6 + 50 * math.cos(w - .55); tip = 12 + 34 * math.cos(w - .55) + 40 * math.sin(w - .1); twist = 13 * math.sin(w - .1)
	b.plumage(m, .035, .97, size); b.head(m, beak, eye, 0.)
	for side in (-1, 1): random.seed(9); wing(m, side, (.62, .40, .30), fold, arm, hand, tip, twist)
	tail(m, V(-1.45, 0, .12), unit(V(-1, 0, .02 + .06 * math.sin(w))), V(0, 0, 1), rad(27 + 6 * math.sin(w)))
	fe, be, ey, _ = looks(True); lift = V(0, 0, -.20 * math.cos(w - .5)); go = lambda v: v + lift
	return [m.make('raven', fe, go), beak.make('beak', be, go), eye.make('eye', ey, go)]
def sitting(yaw, tilt, gape):
	global REACH, OUT
	random.seed(4); b = Body(SITS); m, beak, eye, skin, claw = [Mesh() for _ in range(5)]; H = Mesh(); REACH = 7.4; OUT = unit(V(-1, -.30, -.66))
	b.plumage(H, .035, .97, size, lift=lambda t: .10 + .05 * (t > .3)); b.head(H, beak, eye, gape)
	for t in np.linspace(.56, .27, 11): # the mantle falls over the edge of the wings
		for i in range(15): k = (i + random.uniform(-.3, .3)) / 7 - 1; b.lay(H, t + random.uniform(-.01, .01), k * rad(58), .46 * random.uniform(.85, 1.2), .125, .07, lambda q, k=k: .01 + .16 * ease(.29, .46, q) * (.5 + .5 * abs(k)), turn=-.12 * k + random.gauss(0, .08))
	for side in (-1, 1): random.seed(9); folded(b, m, side); leg(m, skin, claw, V(-.02, side * .34, 1.10), V(.22, side * .36, 0), side)
	tail(m, V(-1.0, 0, .73), unit(V(-1, 0, -.42)), unit(V(-.42, 0, 1)), rad(7.5), L=2.1)
	def turn(v): # the neck carries the head round, the breast stays
		piv = V(1.18, 0, 2.65); k = ease(2.30, 2.96, v[:, 2] + .30 * (v[:, 0] - 1.2)); a = rad(yaw) * k; t = rad(tilt) * k; q = v - piv; x, y, z = q.T; x, z = x * np.cos(t) + z * np.sin(t), z * np.cos(t) - x * np.sin(t); return np.stack([x * np.cos(a) - y * np.sin(a), x * np.sin(a) + y * np.cos(a), z], -1) + piv
	fe, be, ey, sk = looks(False); return [H.make('body', fe, turn), m.make('wings', fe), beak.make('beak', be, turn), eye.make('eye', ey, turn), skin.make('legs', sk), claw.make('claws', be)]

def gpu(): # the settings are forgotten with every new scene
	p = bpy.context.preferences.addons['cycles'].preferences
	try: p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', d.type == 'METAL') for d in p.devices]
	except TypeError: pass
def fresh():
	bpy.ops.wm.read_factory_settings(use_empty=True); gpu(); s = S(); s.render.engine = 'CYCLES'; s.cycles.device = 'GPU'; s.cycles.samples = max(1, samples); s.cycles.use_denoising = True; s.cycles.max_bounces = 5; s.cycles.sample_clamp_indirect = 4; s.render.film_transparent = True; s.cycles.seed = 1
	s.world = D.worlds.new('w'); s.world.use_nodes = True; next(q for q in s.world.node_tree.nodes if q.type == 'BACKGROUND').inputs[0].default_value = (.030, .034, .055, 1); s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
def camera(at, to, lens):
	c = D.cameras.new('c'); o = D.objects.new('c', c); S().collection.objects.link(o); S().camera = o; o.location = at; o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); c.lens = lens; c.sensor_width = 36; bpy.context.view_layer.update(); return o
def extent(cam, things):
	q = np.array([seen(S(), cam, o.matrix_world @ v.co)[:2] for o in things for v in o.data.vertices[:][::7]]); return q.min(0), q.max(0)
def shot(name, n): s = S(); s.render.resolution_x = s.render.resolution_y = n; s.render.filepath = f'{out}/{name}.png'; bpy.ops.render.render(write_still=True); print('DONE', name, flush=True)
FLYCAM = ((11.5, -16.5, 5.0), (0, 0, .2), 60)
def framing(): # one frame for the whole beat
	lo, hi = [], []; fresh(); S().render.resolution_x = S().render.resolution_y = 640; c = camera(*FLYCAM)
	for i in range(FRAMES): t = flying(i / FRAMES); a, b = extent(c, t); lo.append(a); hi.append(b); [D.objects.remove(o) for o in t]
	lo, hi = np.min(lo, 0), np.max(hi, 0); k = .97 / max(hi - lo); return k, (lo + hi) / 2 - .5
os.makedirs(out, exist_ok=True); fit = None
for name in want:
	for i in (range(FRAMES) if name == 'fly' else [int(name[3:])] if name.startswith('fly') else [None]):
		if i is not None:
			fit = fit or framing(); fresh(); flying(i / FRAMES); c = camera(*FLYCAM); c.data.lens *= fit[0]; c.data.shift_x, c.data.shift_y = fit[1] * fit[0]
			area((13, -8, 3), (0, 0, 0), 3.5, 1500, (1, .76, .54)); area((-7, 10, 6), (0, 0, 0), 9, 700, (1, .60, .30)); area((4, -13, 10), (0, 0, 0), 8, 2300, (.86, .84, 1)); area((4, 6, 12), (0, 0, 0), 5, 420, (.46, .55, 1)); area((-3, -11, -8), (0, 0, 0), 5, 900, (1, .62, .36)); S().view_settings.exposure = .50; shot(f'fly{i}', CELL * 2)
		else:
			fresh(); t = sitting(*((-24, 0, 0.) if name == 'perch' else (24, -3, rad(17)))); c = camera((15.5, 14, 5.0), (0, 0, 1.7), 100); c.data.type = 'ORTHO'; c.data.ortho_scale = WIDE; right = c.matrix_world.to_3x3() @ Vector((1, 0, 0)); up = c.matrix_world.to_3x3() @ Vector((0, 1, 0))
			S().render.resolution_x = S().render.resolution_y = 960; bpy.context.view_layer.update(); a, b = extent(c, t[4:]); a0, b0 = extent(c, t); print('LEGS', a, b, 'ALL', a0, b0); c.location += right * ((a[0] + b[0]) / 2 - .5) * WIDE + up * (a[1] - .04) * WIDE
			area((16, 0, 6), (0, 0, 2), 3, 2300, (1, .76, .54)); area((3, 17, 3), (0, 0, 2), 3, 1500, (1, .78, .58)); area((-10, 9, 5), (0, 0, 1.2), 2.5, 2300, (1, .60, .30)); area((1, -4, 13), (0, 0, 1), 5, 750, (.46, .55, 1)); S().view_settings.exposure = .25; shot(name, SIT * 2)
