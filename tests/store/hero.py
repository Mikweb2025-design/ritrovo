"""The scene of the hero picture: the sword in the round table, light running round the rim, people on their chairs, one chair waiting.
blender -b --factory-startup -P tests/store/hero.py -- <dir with anna, marco, sofia, jonas.png> <samples> <out.jpg>"""
import os, sys
people, count, target = sys.argv[sys.argv.index('--') + 1:]
mine = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'round.py')).read(); exec(mine[:mine.index('\ndef scene(')]); exec(mine[mine.index('\ndef gpu()'):mine.index('\nos.makedirs')])
samples = int(count); bpy.ops.wm.read_factory_settings(use_empty=True); gpu(); s = S(); s.render.engine = 'CYCLES'; s.cycles.device = 'GPU'; s.cycles.samples = samples; s.cycles.use_denoising = True; s.cycles.max_bounces = 7; s.cycles.sample_clamp_indirect = 6; s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
s.world = D.worlds.new('w'); s.world.use_nodes = True; next(q for q in s.world.node_tree.nodes if q.type == 'BACKGROUND').inputs[0].default_value = (.010, .012, .026, 1)
walnut = mat('walnut', (.100, .040, .018), .20, kind='wood', scale=1.5, second=(.042, .016, .008), clear=.7); wood = mat('chair', (.115, .046, .020), .28, kind='woodz', scale=3.4, second=(.026, .010, .006), clear=.4); dark = mat('dark', (.050, .022, .012), .3, clear=.4)
brass = mat('brass', (.80, .52, .20), .24, 1.); hide = leather('hide', (.17, .012, .018)); stone = mat('wall', (.20, .18, .19), .9, kind='stone', scale=1.5, second=(.10, .09, .10), bump=.6); floor = mat('floor', (.10, .085, .085), .18, kind='n', scale=2.2, second=(.045, .038, .042), clear=.4); iron = mat('iron', (.02, .02, .022), .4, .8)
steel = mat('blade', (.86, .90, 1.), .30, 1, glow=.10); gold = mat('gold', (.98, .64, .22), .20, 1); fire = mat('fire', (1, .50, .10), glow=7.5); ember = mat('ember', (1, .42, .07), .4, glow=.55)
R = 1.98; back = R + 5.4
box(0, 0, -.1, 34, 34, .1, floor, 0); box(0, back, 0, 34, .3, 9, stone, 0)
dusk = mat('dusk', (.09, .20, .62), glow=.75)
for i in range(-5, 5):
	x = i * 2.6 + .4; flat(arch(1.25, 2.1), dusk, thick=.02, at=(x, back - .17, 1.6)); [box(x + a, back - .20, 1.6, .035, .05, 3.0, iron, 0) for a in (-.31, 0, .31)]; [box(x, back - .20, z, 1.25, .05, .03, iron, 0) for z in (2.2, 2.8, 3.4)]
	q = x + 1.3; box(q, back - .30, 0, .34, .4, 9, stone, .02); cyl(q, back - .60, 2.45, .05, .10, brass, .07); ball(q, back - .60, 2.62, .035, mat('flame', (1, .55, .18), glow=26), (1, 1, 2)); lamp(q, back - .75, 2.66, 34, (1, .52, .20), .06)
table(R, walnut, dark, brass)
# Light runs round the rim: how long it takes now. The dark part is the time everybody got back.
def arc(r0, r1, a0, a1, m, z=.7535, n=60):
	t = [a0 + (a1 - a0) * k / n for k in range(n + 1)]; return flat([(r1 * math.cos(a), r1 * math.sin(a)) for a in t] + [(r0 * math.cos(a), r0 * math.sin(a)) for a in t[::-1]], m, thick=.004, at=(0, 0, z), rot=(-math.pi / 2, 0, 0))
top = -math.pi / 2; turn = 2 * math.pi; arc(R * .945, R * .985, top, top + turn * 38 / 60, fire); arc(R * .945, R * .985, top + turn * 38 / 60 + .02, top + turn - .02, mat('spent', (.10, .11, .20), .4))
for k in range(12): a = top + turn * k / 12; box(R * .90 * math.cos(a), R * .90 * math.sin(a), .753, .10, .012, .004, gold, 0, (0, 0, a))
ring(0, 0, .756, .30, .012, fire); ring(0, 0, .756, .36, .005, gold)
# The sword stands in the middle of the table, point down.
e = D.objects.new('sw', None); s.collection.objects.link(e); L = 1.75; w = .072
ridge = D.meshes.new('b'); h1, h2 = 1.12, 0.; t = .017
ridge.from_pydata([(-w, 0, h1), (0, -t, h1), (w, 0, h1), (0, t, h1), (-w * .72, 0, .16), (0, -t, .16), (w * .72, 0, .16), (0, t, .16), (0, 0, -.06)], [], [(0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0), (4, 8, 5), (5, 8, 6), (6, 8, 7), (7, 8, 4), (0, 1, 2, 3)]); ridge.materials.append(steel); b = D.objects.new('b', ridge); s.collection.objects.link(b)
parts = [b, box(0, 0, h1, .46, .05, .055, gold, .018), ball(-.235, 0, h1 + .028, .040, gold), ball(.235, 0, h1 + .028, .040, gold), cyl(0, 0, h1 + .055, .021, .27, mat('grip', (.16, .02, .03), .55)), ball(0, 0, h1 + .365, .052, gold), ball(0, -.045, h1 + .365, .020, mat('gem', (.9, .05, .08), .05, clear=1, glow=.6))] + [ring(0, 0, h1 + .09 + k * .045, .022, .004, gold) for k in range(6)]
for q in parts: q.parent = e
e.location = (0, 0, .752); e.rotation_euler = (0, math.radians(4), math.radians(-4)); e.scale = (1.28, 1.28, 1.16)
def screen(name):
	m = D.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear(); i = n.new('ShaderNodeTexImage'); i.image = D.images.load(f'{people}/{name}.png'); em = n.new('ShaderNodeEmission'); em.inputs[1].default_value = .95; l.new(i.outputs[0], em.inputs[0]); o = n.new('ShaderNodeOutputMaterial'); l.new(em.outputs[0], o.inputs[0]); return m
def show(name, q):
	im = D.images.load(f'{people}/{name}.png', check_existing=True); a = im.size[0] / im.size[1]; k = (W / H) / a; u0, u1, v0, v1 = (.5 - k / 2, .5 + k / 2, 0, 1) if k < 1 else (0, 1, .5 - .5 / k, .5 + .5 / k)
	mid = sum(q, Vector()) / 4; nor = (q[1] - q[0]).cross(q[3] - q[0]).normalized() * .055; nor = nor if nor.dot(-mid) > 0 else -nor
	me = D.meshes.new(name); me.from_pydata([p + nor for p in q], [], [(0, 1, 2, 3)]); uv = me.uv_layers.new(); [setattr(uv.data[i], 'uv', c) for i, c in enumerate([(u0, v1), (u1, v1), (u1, v0), (u0, v0)])]; me.materials.append(screen(name)); o = D.objects.new(name, me); s.collection.objects.link(o)
eye = Vector((-.55, -(R + 2.55), 2.75))
for deg, who in ((150, 'jonas'), (117, 'sofia'), (85, 'marco'), (53, ''), (19, 'anna')):
	a = math.radians(deg); x, y = (R + .34) * math.cos(a), (R + .34) * math.sin(a); mid = math.atan2(-y, -x); me_ = math.atan2(eye.y - y, eye.x - x); k = (me_ - mid + math.pi) % (2 * math.pi) - math.pi; q = seat(x, y, mid + k * .55 + math.pi / 2, wood, brass, hide)
	if who: show(who, q)
	else: lamp(x * .72, y * .72, 2.0, 38, (1, .60, .22), .12); D.objects[bpy.context.scene.collection.objects[-1].name].visible_glossy = False # nobody there, and still it speaks
for x, y in ((-.95, .55), (.92, .62), (-1.05, -.55), (1.1, -.5)): candle(x, y, .752, .15, 2.4)
spot = D.lights.new('sun', 'SPOT'); spot.energy = 900; spot.color = (1, .80, .52); spot.spot_size = .50; spot.spot_blend = .8; spot.shadow_soft_size = .25; o = D.objects.new('sun', spot); o.location = (.3, .4, 6.2); o.visible_glossy = False; o.rotation_euler = (Vector((0, 0, .7)) - o.location).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(o)
area(-6, -2.5, 4, 3, 3, 210, (.42, .58, 1), (0, 1, 1)); area(5, -3, 4, 3, 3, 170, (1, .66, .38), (0, 1, 1)); area(-1.2, -4.2, 2.2, 1.2, 2.4, 60, (.80, .88, 1), (0, 0, 1.5)); area(0, -2, 6, 5, 4, 120, (1, .82, .62), (0, 1, .7))
for q in D.objects:
	if q.type == 'LIGHT' and q.data.type == 'AREA': q.visible_glossy = False
cam = D.cameras.new('c'); co = D.objects.new('c', cam); s.collection.objects.link(co); s.camera = co; co.location = eye; co.rotation_euler = (Vector((0, .35, 1.02)) - eye).to_track_quat('-Z', 'Y').to_euler(); cam.lens = 21.5; cam.sensor_width = 36; cam.shift_x = -.200; cam.shift_y = -.085; cam.dof.use_dof = True; cam.dof.focus_distance = (Vector((0, .2, 1.2)) - eye).length; cam.dof.aperture_fstop = 3.2
small = samples < 60; s.render.resolution_x, s.render.resolution_y = (960, 540) if small else (2400, 1350)
s.view_settings.exposure = .5; s.view_settings.view_transform = 'AgX'
try: s.view_settings.look = 'AgX - Medium High Contrast'
except TypeError: pass
s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 93; s.render.filepath = target; bpy.ops.render.render(write_still=True); print('DONE')
