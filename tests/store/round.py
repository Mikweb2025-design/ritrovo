"""The hall of a call, seen from one's own seat: the table, a chair for everybody, and where the pictures belong.
blender -b --factory-startup -P tests/store/round.py -- <dir> <samples> <chairs>[p] ...   (p: for a telephone held upright)
Next to every picture goes a .json with the corners of each back, of the words on the wood and of one's own frame, as parts of the picture."""
import bpy, json, math, os, sys
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view as seen
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'places.py')).read(); exec(src[:src.index('\nSCENES = ')]); samples = int(samples)

def group(parts, x, y, turn, lean=0., size=1.):
	e = D.objects.new('g', None); S().collection.objects.link(e)
	for q in parts: q.parent = e
	e.location = (x, y, 0); e.rotation_euler = (lean, 0, turn); e.scale = (size,) * 3; return e
def leather(name, c): return mat(name, c, .38, kind='n', scale=38, second=[k * .62 for k in c], bump=.18, clear=.15)
W, H, Z = 1.16, .87, .84   # the back of a chair: a picture of four by three
def tufts(w, h, z, m):
	"""Buttoned leather: soft diamonds that meet in deep folds."""
	if 'tufts' not in D.meshes:
		nx, nz = 150, 112; v = []
		for j in range(nz + 1):
			for i in range(nx + 1):
				u, q = (i / nx - .5) * w, (j / nz - .5) * h; a, b = (u / .145 + q / .145) / 2, (u / .145 - q / .145) / 2; k = (abs(math.sin(math.pi * a)) * abs(math.sin(math.pi * b))) ** .42; edge = min(1, (w / 2 - abs(u)) / .035, (h / 2 - abs(q)) / .035); v.append((u, -.004 - .040 * k * max(0, edge) ** .6, q))
		me = D.meshes.new('tufts'); me.from_pydata(v, [], [(j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i) for j in range(nz) for i in range(nx)]); me.materials.append(m); me.shade_smooth()
	o = D.objects.new('tufts', D.meshes['tufts']); o.location = (0, 0, z + h / 2 + .002); S().collection.objects.link(o); return o
def standing(x, y, z, w, wood, brass, black):
	"""A small frame that stands on the table: oneself."""
	h, f = w * .75, .030; o = [box(0, 0, f, w, .012, h, black, 0), box(0, .0, 0, w + 2 * f, .03, f, wood, .006), box(0, .0, f + h, w + 2 * f, .03, f, wood, .006)] + [box(a * (w + f) / 2, .0, 0, f, .03, h + 2 * f, wood, .006) for a in (-1, 1)] + [box(0, .09, 0, .05, .16, .02, wood, .004)]
	o += [box(0, -.016, f - .005, w + .01, .004, .005, brass, 0), box(0, -.016, f + h, w + .01, .004, .005, brass, 0)] + [box(a * (w / 2 + .0025), -.016, f, .005, .004, h, brass, 0) for a in (-1, 1)]
	e = group(o, x, y, 0); e.location.z = z; e.rotation_euler = (-.20, 0, 0); bpy.context.view_layer.update(); return [e.matrix_world @ Vector((a * w / 2, -.008, q)) for a, q in ((-1, f + h), (1, f + h), (1, f), (-1, f))]
def seat(x, y, turn, wood, brass, hide, size=1.):
	"""A high chair of dark wood. Its back holds the picture; without one it is buttoned leather."""
	f, d = .055, .07; o = []
	for a in (-1, 1): # posts from the floor to the crown, arms and front legs
		px = a * (W / 2 + f / 2); o += [box(px, 0, 0, f, d, Z + H + f + .05, wood, .012), cyl(px, 0, Z + H + f + .05, .030, .02, brass), ball(px, 0, Z + H + f + .095, .034, brass), box(px, -.36, .60, f * 1.15, .66, .045, wood, .016), box(px, -.64, 0, f, f, .60, wood, .012), cyl(px, -.64, .645, .034, .022, brass)]
	o += [box(0, 0, Z - f, W, d, f, wood, .01), box(0, 0, Z + H, W, d, f, wood, .01), box(0, 0, .40, W, .05, .05, wood, .01), box(0, -.64, .36, W, .05, .07, wood, .01)]
	o += [box(0, .012, Z, W, .03, H, hide, .008), box(0, -.33, .42, W - .02, .60, .13, hide, .055)]
	t = .010; y0 = -d / 2 - .001; o += [box(0, y0, Z - t, W + 2 * t, .012, t, brass, .002), box(0, y0, Z + H, W + 2 * t, .012, t, brass, .002)] + [box(a * (W / 2 + t / 2), y0, Z, t, .012, H, brass, .002) for a in (-1, 1)]
	o.append(tufts(W - .004, H - .004, Z, hide)); a, b = .145, .145
	for i in range(-8, 9):
		for k in range(-8, 9):
			u, v = (i + k) * a, (i - k) * b
			if abs(u) < W / 2 - .05 and abs(v) < H / 2 - .05: o.append(ball(u, -.012, Z + H / 2 + v, .013, brass, (1, .55, 1)))
	n_ = 28; c = [(-(W / 2 + f) + (W + 2 * f) * q / n_, .06 + .15 * math.sin(math.pi * q / n_) ** 1.5) for q in range(n_ + 1)]; o.append(flat([(W / 2 + f, 0), (-(W / 2 + f), 0)] + c, wood, thick=d * .8, at=(0, 0, Z + H + f - .02)))
	o += [ring(0, y0 + .004, Z + H + f + .085, .050, .007, brass, (math.pi / 2, 0, 0)), ring(0, y0 + .004, Z + H + f + .085, .026, .004, brass, (math.pi / 2, 0, 0)), ball(0, y0 + .002, Z + H + f + .085, .012, brass, (1, .6, 1))]
	e = group(o, x, y, turn, 0, size); bpy.context.view_layer.update()
	return [e.matrix_world @ Vector((a * W / 2, -.012, z)) for a, z in ((-1, Z + H), (1, Z + H), (1, Z), (-1, Z))]
def table(R, wood, dark, brass):
	cyl(0, 0, .70, R, .05, wood, sides=160); ring(0, 0, .725, R, .028, dark); ring(0, 0, .7515, R * .93, .006, brass); ring(0, 0, .7515, R * .60, .004, brass); cyl(0, 0, .62, R * .90, .08, dark, sides=128)
	tone = [mat('veneer%d' % k, c, .24, kind='n', scale=(26 if k else 22), second=[q * .55 for q in c], clear=.6) for k, c in enumerate([(.125, .050, .022), (.060, .024, .012)])]
	for i in range(24): # slices of lighter and darker wood, parted by brass
		a0, a1 = i * math.pi / 12, (i + 1) * math.pi / 12; r0, r1 = R * .60, R * .93; arc = [a0 + (a1 - a0) * k / 8 for k in range(9)]
		flat([(r1 * math.cos(a), r1 * math.sin(a)) for a in arc] + [(r0 * math.cos(a), r0 * math.sin(a)) for a in arc[::-1]], tone[i % 2], thick=.0016, at=(0, 0, .7505), rot=(-math.pi / 2, 0, 0)); m = (r0 + r1) / 2; box(m * math.cos(a0), m * math.sin(a0), .7508, r1 - r0, .006, .0014, brass, 0, (0, 0, a0))
	cyl(0, 0, .10, .42, .55, dark, .30); cyl(0, 0, 0, .95, .10, dark, .80)
def scene(n, tall):
	walnut = mat('walnut', (.100, .040, .018), .22, kind='wood', scale=1.5, second=(.042, .016, .008), clear=.6); wood = mat('chair', (.115, .046, .020), .28, kind='woodz', scale=3.4, second=(.026, .010, .006), clear=.4); dark = mat('dark', (.050, .022, .012), .3, clear=.4)
	brass = mat('brass', (.80, .52, .20), .24, 1.); hide = leather('hide', (.075, .0085, .011)); stone = mat('wall', (.23, .20, .18), .9, kind='stone', scale=1.5, second=(.12, .105, .10), bump=.6); floor = mat('floor', (.115, .095, .080), .22, kind='n', scale=2.2, second=(.055, .046, .042), clear=.35); iron = mat('iron', (.02, .02, .022), .4, .8)
	R = {1: .90, 2: 1.10, 3: 1.25, 4: 1.45, 5: 1.98, 6: 2.28, 7: 2.78, 9: 3.55}[n]; back = R + 5.2; wide = 2 * back + 4
	box(0, 0, -.1, wide, 30, .1, floor, 0); box(0, back, 0, wide, .3, 7, stone, 0); box(0, 0, 7, wide, 30, .1, dark, 0); [box(a * wide / 2, 0, 0, .3, 30, 7, stone, 0) for a in (-1, 1)]
	cool = mat('dusk', (.10, .20, .52), glow=.5)
	for i in range(-3, 4): # tall windows with the last light of the day
		x = i * 2.6; flat(arch(1.25, 1.55), cool, thick=.02, at=(x, back - .17, 1.75)); [box(x + a, back - .20, 1.75, .035, .05, 2.5, iron, 0) for a in (-.31, 0, .31)]; [box(x, back - .20, z, 1.25, .05, .03, iron, 0) for z in (2.3, 2.85, 3.3)]; box(x, back - .22, 1.63, 1.5, .24, .10, stone, .01)
		if i < 3: q = x + 1.3; box(q, back - .30, 0, .34, .4, 7, stone, .02); cyl(q, back - .60, 2.45, .05, .10, brass, .07); ball(q, back - .60, 2.62, .035, mat('flame', (1, .55, .18), glow=26), (1, 1, 2)); lamp(q, back - .75, 2.66, 26, (1, .56, .24), .06)
	table(R, walnut, dark, brass)
	# for whom the chairs are, from left to right; after them the ones that stay empty
	if n < 3: spread = [[90, 38, 142], [120, 60, 36, 144]][n - 1]
	else: low, high = (30, 150) if n < 4 else (24, 156) if n < 6 else (17, 163) if n < 9 else (12, 168); low -= 12 * (tall and n > 3); high = 180 - low; spread = [high + (low - high) * i / (n - 1) for i in range(n)]
	quads = [((R + (.30 if i < n else (1.15, 1.45)[n - 1])) * math.cos(a), (R + (.30 if i < n else (1.15, 1.45)[n - 1])) * math.sin(a), a) for i, a in enumerate(map(math.radians, spread))]
	cam = D.cameras.new('c'); co = D.objects.new('c', cam); S().collection.objects.link(co); S().camera = co
	away, up, look, lens = (R + 1.35 + .15 * R, 1.72 + .05 * R, (0, .55 * R, 1.02), 24) if not tall else (R + 1.5 + .35 * max(0, R - 1.3), 3.3, (0, .02 * R, .55), 25 if n < 5 else 22)
	if n < 3 and not tall: away, up, look, lens = R + (1.40, 1.45)[n - 1], (1.56, 1.60)[n - 1], (0, .6 * R, 1.02), (30, 27)[n - 1]
	co.location = (0, -away, up); co.rotation_euler = (Vector(look) - co.location).to_track_quat('-Z', 'Y').to_euler(); cam.lens = lens; cam.sensor_width = 36
	corners = []
	for x, y, a in quads: # everybody turns to the middle, and a little to me
		mid = math.atan2(-y, -x); me = math.atan2(-away - y, -x); k = (me - mid + math.pi) % (2 * math.pi) - math.pi; corners.append(seat(x, y, mid + k * .70 + math.pi / 2, wood, brass, hide))
	# candles where nobody reads and nobody looks through them
	for x, y in ((-.50, .34), (.50, .34)): candle(R * x, R * y + .25 * R, .752, .13, 2.2)
	area(0, -1, 5.6, 4.5, 3.5, 330, (1, .80, .58), (0, .4 * R, .7)); area(-5, -2.5, 3.6, 2, 2.5, 130, (.50, .65, 1), (0, R, 1)); area(4.6, -2.2, 3.4, 2, 2.5, 110, (1, .72, .46), (0, R, 1))
	for o in D.objects:
		if o.type == 'LIGHT' and o.data.type == 'AREA': o.visible_glossy = False
	cam.dof.use_dof = True; cam.dof.focus_distance = away + R * .7; cam.dof.aperture_fstop = 2.8
	mine = standing(0, -(.90 if n < 3 and not tall else .80) * R, .752, (.17 if n < 3 and not tall else .24) + .11 * R + (.16 + .05 * R) * tall, wood, brass, dark)
	bpy.context.view_layer.update(); at = lambda v: [round(q, 5) for q in (lambda c: (c.x, 1 - c.y))(seen(S(), co, Vector(v)))]
	w, h, y = R * .52, R * .28, .04 * R
	return dict(seats=[[at(v) for v in q] for q in corners[:n]], spare=[[at(v) for v in q] for q in corners[n:]], mine=[at(v) for v in mine], words=[at((a, b, .753)) for a, b in ((-w, y + h), (w, y + h), (w, y - h), (-w, y - h))], front=at((0, -R, .75)))
def gpu(): # the settings are forgotten with every new scene
	p = bpy.context.preferences.addons['cycles'].preferences
	try: p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', d.type == 'METAL') for d in p.devices]
	except TypeError: pass
os.makedirs(out, exist_ok=True)
for name in want:
	tall = name.endswith('p'); n = int(name.rstrip('p')); bpy.ops.wm.read_factory_settings(use_empty=True); gpu(); s = S(); s.render.engine = 'CYCLES'; s.cycles.device = 'GPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 7; s.cycles.sample_clamp_indirect = 6; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
	s.world = D.worlds.new('w'); s.world.use_nodes = True; next(q for q in s.world.node_tree.nodes if q.type == 'BACKGROUND').inputs[0].default_value = (.018, .020, .032, 1)
	small = samples < 40; w, h = (1080, 1620) if tall else (2000, 1200); s.render.resolution_x, s.render.resolution_y = (w // 2, h // 2) if small else (w, h)
	info = scene(n, tall); s.view_settings.exposure = .45; s.view_settings.view_transform = 'AgX'; s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 88; s.render.filepath = f'{out}/{name}.jpg'
	try: s.view_settings.look = 'AgX - Medium High Contrast'
	except TypeError: pass
	json.dump(info, open(f'{out}/{name}.json', 'w'))
	if samples: bpy.ops.render.render(write_still=True) # 0 samples: only where things are
	print('DONE', name)
