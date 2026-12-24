"""Builds and renders the still places behind people, from nothing but shapes.
blender -b --factory-startup -P tests/store/places.py -- <dir> <samples> [name ...]"""
import bpy, math, random, sys
from mathutils import Vector
out, samples, *want = sys.argv[sys.argv.index('--') + 1:]
D = bpy.data; S = lambda: bpy.context.scene

def mat(name, color, rough=.5, metal=0., glow=0., kind='', scale=6., second=None, bump=.0, clear=0.):
	if name in D.materials: return D.materials[name]
	m = D.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links
	b = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
	b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
	if clear: b.inputs['Coat Weight'].default_value = clear
	if glow: b.inputs['Emission Color'].default_value = (*color, 1); b.inputs['Emission Strength'].default_value = glow
	if kind:
		co = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); l.new(co.outputs['Object'], mp.inputs['Vector'])
		if kind == 'wood':
			mp.inputs['Scale'].default_value = (scale * 5, scale * .35, scale * 5); t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 1.; t.inputs['Detail'].default_value = 8; f = t.outputs[0]
		elif kind == 'stone':
			mp.inputs['Scale'].default_value = (1, 1, 1); mp.inputs['Rotation'].default_value = (math.pi / 2, 0, 0); t = n.new('ShaderNodeTexBrick'); t.inputs['Scale'].default_value = scale; t.inputs['Mortar Size'].default_value = .012; t.inputs['Mortar Smooth'].default_value = .4
			t.inputs['Color1'].default_value = (1, 1, 1, 1); t.inputs['Color2'].default_value = (.45, .45, .45, 1); t.inputs['Mortar'].default_value = (0, 0, 0, 1); f = t.outputs['Color']
		elif kind == 'floor':
			t = n.new('ShaderNodeTexChecker'); t.inputs['Scale'].default_value = scale; f = t.outputs['Fac']
		else: t = n.new('ShaderNodeTexNoise'); mp.inputs['Scale'].default_value = (scale,) * 3; t.inputs['Detail'].default_value = 6; f = t.outputs[0]
		l.new(mp.outputs[0], t.inputs['Vector']); mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; ins = [i for i in mix.inputs if i.type == 'RGBA']; ins[0].default_value = (*(second or [c * .45 for c in color]), 1); ins[1].default_value = (*color, 1)
		l.new(f, mix.inputs[0]); l.new([o for o in mix.outputs if o.type == 'RGBA'][0], b.inputs['Base Color'])
		if bump: bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .02; l.new(f, bp.inputs['Height']); l.new(bp.outputs[0], b.inputs['Normal'])
	return m
def glass_window(name, strength):
	"""Stained glass: cells of jewel colours in lead, lit from outside."""
	if name in D.materials: return D.materials[name]
	m = D.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
	co = n.new('ShaderNodeTexCoord'); v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = 5.5; e = n.new('ShaderNodeTexVoronoi'); e.feature = 'DISTANCE_TO_EDGE'; e.inputs['Scale'].default_value = 5.5
	for x in (v, e): l.new(co.outputs['Object'], x.inputs['Vector'])
	sep = n.new('ShaderNodeSeparateColor'); l.new(v.outputs['Color'], sep.inputs[0]); r = n.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = 'CONSTANT'; cr = r.color_ramp.elements
	for i, c in enumerate([(.02, .06, .42), (.45, .015, .03), (.85, .42, .05), (.02, .26, .16), (.10, .24, .62), (.30, .05, .36)]):
		el = cr[i] if i < 2 else cr.new(i / 6); el.position = i / 6; el.color = (*c, 1)
	l.new(sep.outputs[0], r.inputs[0]); g = n.new('ShaderNodeMath'); g.operation = 'GREATER_THAN'; g.inputs[1].default_value = .035; l.new(e.outputs['Distance'], g.inputs[0]); k = n.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = strength; l.new(g.outputs[0], k.inputs[0])
	em = n.new('ShaderNodeEmission'); l.new(r.outputs[0], em.inputs[0]); l.new(k.outputs[0], em.inputs[1]); o = n.new('ShaderNodeOutputMaterial'); l.new(em.outputs[0], o.inputs[0]); return m

def box(x, y, z, sx, sy, sz, m, bev=.01, rot=(0, 0, 0)):
	"""Middle in x and y, foot in z."""
	bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + sz / 2), rotation=rot); o = bpy.context.object; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); o.data.materials.append(m)
	if bev: b = o.modifiers.new('b', 'BEVEL'); b.width = min(bev, sx / 3, sy / 3, sz / 3); b.segments = 3
	return o
def cyl(x, y, z, r, h, m, r2=None, rot=(0, 0, 0), sides=48):
	bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=r, radius2=r if r2 is None else r2, depth=h, location=(x, y, z + h / 2), rotation=rot); o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth_by_angle(angle=.7); return o
def ball(x, y, z, r, m, s=(1, 1, 1)):
	bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, radius=r, location=(x, y, z)); o = bpy.context.object; o.scale = s; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def ring(x, y, z, R, r, m, rot=(0, 0, 0)):
	bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=96, minor_segments=16, location=(x, y, z), rotation=rot); o = bpy.context.object; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def flat(points, m, y0=0., thick=.03, rot=(0, 0, 0), at=(0, 0, 0)):
	"""A shape cut out of a board: points as x and z."""
	k = len(points); v = [(x, -thick / 2, z) for x, z in points] + [(x, thick / 2, z) for x, z in points]
	f = [tuple(range(k))[::-1], tuple(range(k, 2 * k))] + [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)]
	me = D.meshes.new('f'); me.from_pydata(v, [], f); me.validate(); me.update(); o = D.objects.new('f', me); S().collection.objects.link(o); o.location = at; o.rotation_euler = rot; me.materials.append(m)
	bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); return o
def area(x, y, z, sx, sy, power, color=(1, 1, 1), to=(0, 3, 1)):
	l = D.lights.new('a', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.energy = power; l.color = color; o = D.objects.new('a', l); o.location = (x, y, z); o.rotation_euler = (Vector(to) - Vector((x, y, z))).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; S().collection.objects.link(o)
def lamp(x, y, z, power, color=(1, .62, .28), r=.05):
	l = D.lights.new('p', 'POINT'); l.energy = power; l.color = color; l.shadow_soft_size = r; o = D.objects.new('p', l); o.location = (x, y, z); S().collection.objects.link(o)
def arch(w, h, n=24, point=1.25):
	"""A gothic arch: two circles that meet in a point."""
	R = w * point; c = w / 2 - R; top = math.acos((R - w / 2) / R); p = [(-w / 2, 0), (w / 2, 0)]
	p += [(c + R * math.cos(top * i / n), h + R * math.sin(top * i / n)) for i in range(n + 1)]; return p + [(-x, z) for x, z in p[-2:1:-1]]

def room(w, d, h, wall, floor, ceil, back=True):
	box(0, d / 2, -.1, w + 1, d + 6, .1, floor, 0); box(0, d / 2, h, w + 1, d + 6, .1, ceil, 0); box(-w / 2 - .05, d / 2, 0, .1, d + 6, h, wall, 0); box(w / 2 + .05, d / 2, 0, .1, d + 6, h, wall, 0)
	if back: box(0, d + .05, 0, w, .1, h, wall, 0)
def plant(x, y, h, seed=1, pot=None):
	random.seed(seed); cyl(x, y, 0, .17, .36, pot or mat('pot', (.78, .76, .72), .6), .21); cyl(x, y, .34, .19, .02, mat('soil', (.03, .02, .015), 1)); g = mat('leaf', (.035, .15, .045), .38, kind='n', scale=8, second=(.02, .08, .03), clear=.2)
	for i in range(26):
		a, t, k = i * 2.4 + random.random() * .5, random.uniform(.25, .95), random.uniform(.5, 1); L = h * .42 * k; p = [(0, 0)] + [(L * s, .085 * math.sin(math.pi * s) ** .8 * (1.2 - .4 * s)) for s in (.2, .4, .6, .8)] + [(L, 0)] + [(L * s, -.085 * math.sin(math.pi * s) ** .8 * (1.2 - .4 * s)) for s in (.8, .6, .4, .2)]
		z = .36 + (h - .5) * t; flat(p, g, thick=.004, rot=(math.pi / 2, -t * 1.0 + random.uniform(-.2, .1), a), at=(x, y, z))
		cyl(x, y, .34, .008, z - .34, g)
def books(x, y, z, w, seed=3, h=.27):
	random.seed(seed); at = x - w / 2
	while at < x + w / 2 - .05:
		b, k = random.uniform(.022, .05), random.uniform(.7, 1) * h; c = random.choice([(.10, .16, .22), (.5, .42, .3), (.32, .07, .05), (.62, .60, .55), (.05, .12, .09), (.16, .14, .13), (.55, .30, .10)]); box(at + b / 2, y, z, b, .17, k, mat('book%.2f' % c[0], c, .6), .003); at += b + .003
		if random.random() < .10: at += random.uniform(.06, .16)
def chair(x, y, turn, m, metal):
	o = [box(0, 0, .44, .46, .46, .07, m, .03), box(0, .22, .56, .44, .05, .46, m, .025), cyl(0, 0, .10, .025, .36, metal)] + [box(.13 * math.cos(a), .13 * math.sin(a), .05, .30, .035, .03, metal, .008, (0, 0, a)) for a in [i * 2 * math.pi / 5 for i in range(5)]]
	e = D.objects.new('c', None); S().collection.objects.link(e)
	for q in o: q.parent = e
	e.location = (x, y, 0); e.rotation_euler = (0, 0, turn)
def city(d, dusk=False):
	"""What one sees outside: far houses in haze."""
	random.seed(8); box(0, d + 60, -30, 220, .1, 110, mat('sky', (.62, .78, 1) if not dusk else (.25, .22, .5), 1, glow=1.6 if not dusk else .8), 0)
	for i in range(46):
		y = d + random.uniform(14, 46); w = random.uniform(3, 8); f = (y - d) / 50; h = random.uniform(8, 30); c = random.uniform(.32, .5)
		box(random.uniform(-52, 52), y, -22, w, w, h, mat('house%d' % (i % 9), (c + .2 * f, c + .06 + .22 * f, c + .12 + .28 * f), .6, glow=.35 + .5 * f), 0)
def frames(x0, x1, y, h, n, m):
	for i in range(n + 1): box(x0 + (x1 - x0) * i / n, y, 0, .05, .08, h, m, .004)
	for z in (0, h - .05): box((x0 + x1) / 2, y, z, x1 - x0, .08, .05, m, .004)

def office():
	white, oak, dark = mat('white', (.82, .81, .79), .7), mat('oak', (.50, .32, .17), .35, kind='wood', scale=2.2, second=(.33, .20, .10), clear=.2), mat('dark', (.03, .032, .036), .4, .6)
	room(9, 8, 3.0, white, oak, white, False); city(8); frames(-4.5, 4.5, 8, 3.0, 5, dark)
	desk, seat, lit = mat('desk', (.86, .85, .83), .35), mat('seat', (.10, .17, .22), .8), mat('lit', (1, .93, .84), glow=9)
	for y, x in ((4.4, 2.7), (6.2, 2.5), (6.4, -2.4)):
		box(x, y, .72, 1.7, .8, .04, desk, .008); [box(x + a, y, 0, .05, .7, .72, dark, .005) for a in (-.78, .78)]; box(x + .1, y + .12, 1.0, .72, .025, .42, dark, .01); box(x + .1, y + .105, 1.02, .68, .005, .38, mat('screen', (.16, .34, .60), .3, glow=.9), 0); cyl(x + .1, y + .15, .76, .02, .3, dark); chair(x, y - .6, .3 + math.pi, seat, dark); cyl(x - .6, y, .76, .04, .1, white)
	for x in (-2.4, 0, 2.6): box(x, 5, 2.82, .10, 4.4, .05, lit, .01)
	for y in (4.4, 6.2): cyl(3.0, y, 2.0, .17, .22, mat('shade', (.75, .42, .12), .4), .06); cyl(3.0, y, 2.2, .006, .8, dark)
	box(-4.25, 4.7, 0, .38, 2.6, 2.1, oak, .01); [box(-4.08, 4.7, z, .12, 2.46, .34, mat('hole', (.12, .08, .05), .8), 0) for z in (.35, .78, 1.21, 1.64)]
	for i, z in enumerate((.35, .78, 1.21, 1.64)):
		random.seed(i); [box(-3.98, 3.7 + j * .07 + (j // 6) * .16, z, .16, .045, random.uniform(.2, .3), mat('bk%d' % (j % 5), [(.62, .6, .55), (.10, .2, .28), (.55, .3, .1), (.3, .07, .06), (.08, .16, .12)][j % 5], .6), .003) for j in range(24) if random.random() < .8]
	plant(-3.2, 6.6, 1.9, 4); plant(-3.35, 2.9, 1.5, 2, mat('potd', (.05, .06, .07), .5)); plant(4.0, 7.3, 1.7, 9)
	area(0, 7.8, 1.9, 8.6, 2.4, 420, (.86, .93, 1), (0, 2, .6)); area(0, 1.2, 2.8, 5, 2, 60, (1, .92, .82), (0, 5, 1)); return .0
def meeting():
	white, slat, dark = mat('white2', (.80, .79, .77), .7), mat('slat', (.36, .20, .10), .42, kind='wood', scale=2.6, second=(.20, .10, .045)), mat('dark', (.03, .032, .036), .4, .6)
	room(7.6, 8, 3.0, white, mat('carpet', (.13, .15, .19), .95, kind='n', scale=60, second=(.09, .105, .14)), white)
	box(0, 7.92, 0, 7.6, .06, 3, mat('felt', (.045, .05, .06), .9), 0); [box(-3.75 + i * .085, 7.86, 0, .045, .06, 3.0, slat, .006) for i in range(89)]
	box(0, 7.78, .95, 2.9, .06, 1.62, dark, .012); s = mat('show', (.10, .16, .42), .3, glow=.55, kind='n', scale=.35, second=(.30, .07, .16)); box(0, 7.745, .985, 2.82, .01, 1.55, s, 0)
	b = next(x for x in s.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); s.node_tree.links.new(b.inputs['Base Color'].links[0].from_socket, b.inputs['Emission Color'])
	top = mat('top', (.30, .17, .085), .22, kind='wood', scale=1.4, second=(.18, .09, .04), clear=.6); box(0, 5.0, .71, 1.6, 3.9, .05, top, .02); [box(0, y, 0, .7, .12, .71, dark, .01) for y in (3.8, 6.2)]
	leather, steel = mat('leather', (.055, .05, .05), .38), mat('steel', (.6, .6, .62), .25, 1)
	for y in (3.7, 4.6, 5.5, 6.4): chair(-1.18, y, math.pi / 2, leather, steel); chair(1.18, y, -math.pi / 2, leather, steel)
	for y in (3.9, 4.9, 5.9): box(-.42, y, .76, .3, .21, .012, mat('paper', (.85, .84, .8), .8), .002); cyl(.45, y, .76, .032, .13, mat('water', (.75, .85, .9), .05), .036)
	box(0, 5, 2.05, .07, 3.0, .05, mat('line', (1, .88, .70), glow=14), .01); [cyl(0, y, 2.1, .004, .9, dark) for y in (3.7, 6.3)]
	box(3.85, 5, 0, .02, 6.5, 3, mat('day', (.80, .89, 1), glow=2.3), 0); [box(3.78, 1.8 + i * 1.3, 0, .07, .06, 3, dark, .004) for i in range(6)]; [box(3.70, 5, .5 + i * .115, .05, 6.4, .012, white, 0, (0, .5, 0)) for i in range(22)]
	plant(-3.1, 7.0, 1.9, 5); plant(3.0, 7.1, 1.6, 7); area(3.6, 4.6, 1.6, 2.6, 5, 200, (.88, .94, 1), (-1, 5, .7)); area(-1, 1.5, 2.85, 4, 2, 70, (1, .9, .78), (0, 6, 1)); [area(x, 7.4, 2.9, .5, .3, 14, (1, .78, .5), (x, 7.8, .8)) for x in (-3, -2, 2, 3)]; return .0
def lounge():
	wall, slat, brass = mat('green', (.050, .085, .080), .75), mat('walnut', (.30, .16, .08), .4, kind='wood', scale=2.8, second=(.15, .07, .035)), mat('brass', (.80, .55, .24), .25, 1)
	room(7.4, 4.6, 2.9, wall, mat('floor3', (.32, .20, .11), .3, kind='wood', scale=1.8, second=(.2, .115, .06), clear=.3), mat('white2', (.80, .79, .77), .7))
	[box(-3.6 + i * .075, 4.5, 0, .04, .05, 2.9, slat, .006) for i in range(33)]; box(-1.10, 4.52, 0, .02, .02, 2.9, mat('led', (1, .66, .34), glow=16), 0)
	for i, z in enumerate((1.0, 1.52, 2.04)):
		box(1.85, 4.42, z, 2.7, .28, .04, slat, .006); box(1.85, 4.53, z - .015, 2.6, .012, .012, mat('led', (1, .66, .34), glow=16), 0); books(1.2 + i * .35, 4.42, z + .04, .95, 5 + i); ball(2.75 - i * .7, 4.4, z + .15, .11, [brass, mat('clay', (.62, .33, .2), .7), mat('cream', (.82, .76, .66), .6)][i], (1, 1, 1)); cyl(.75 + i * .1, 4.4, z + .04, .06, .22, [mat('cream', (.82, .76, .66), .6), brass, mat('ink', (.04, .05, .07), .3)][i], .035)
	box(1.85, 4.32, 0, 2.7, .42, .62, slat, .01); [box(1.85 + a, 4.105, .06, .87, .012, .5, mat('door', (.24, .125, .06), .4, kind='wood', scale=2.8, second=(.13, .06, .03)), .004) for a in (-.9, 0, .9)]
	vel = mat('velvet', (.42, .17, .06), .85); box(-2.35, 3.7, .22, .82, .78, .22, vel, .09); box(-2.35, 4.02, .36, .82, .2, .62, vel, .09, (-.12, 0, 0)); [box(-2.35 + a, 3.7, .24, .15, .78, .38, vel, .07) for a in (-.42, .42)]; [cyl(-2.35 + a, 3.7 + b, 0, .018, .24, brass) for a in (-.32, .32) for b in (-.3, .3)]
	cyl(-3.15, 4.1, 0, .15, .02, brass); cyl(-3.15, 4.1, 0, .012, 1.65, brass); cyl(-3.15, 4.1, 1.5, .2, .27, mat('silk', (1, .72, .42), glow=3.2), .13); lamp(-3.15, 3.8, 1.55, 28)
	plant(3.2, 3.5, 1.9, 6, mat('potd', (.05, .06, .07), .5)); area(-2, .6, 2.6, 3, 2, 95, (1, .90, .78), (.5, 4.5, 1.1)); area(3.4, 1.4, 1.6, 1.2, 2, 60, (.75, .86, 1), (0, 4.5, 1)); area(1.8, 3.4, 2.85, 2.4, .3, 24, (1, .78, .5), (1.8, 4.5, 1)); return .0

def candle(x, y, z, h=.16, p=3.):
	cyl(x, y, z, .022, h, mat('wax', (.85, .74, .55), .5)); ball(x, y, z + h + .032, .013, mat('fire', (1, .55, .16), glow=60), (1, 1, 2.4)); lamp(x, y, z + h + .05, p)
def stand(x, y, h=1.55, p=3.):
	iron = mat('iron', (.03, .028, .026), .5, .8); cyl(x, y, 0, .2, .03, iron); cyl(x, y, 0, .018, h, iron)
	for a in range(5): b = a * 2 * math.pi / 5; r = .19; cyl(x + r * math.cos(b), y + r * math.sin(b), h + .02, .045, .015, iron, .055); candle(x + r * math.cos(b), y + r * math.sin(b), h + .035, .12 + .05 * (a % 3), p)
	ring(x, y, h + .01, .19, .01, iron); candle(x, y, h, .22, p)
def sword(x, y, z, L, rot, steel, gold):
	e = D.objects.new('s', None); S().collection.objects.link(e); w = L * .032
	for o in (flat([(-w, 0), (w, 0), (w * .75, L * .68), (0, L * .76), (-w * .75, L * .68)], steel, thick=.014), box(0, 0, -L * .028, L * .27, .03, L * .028, gold, .006), cyl(0, 0, -L * .19, .014, L * .165, mat('grip', (.12, .03, .03), .7)), ball(0, 0, -L * .205, L * .026, gold)): o.parent = e
	e.location = (x, y, z); e.rotation_euler = (0, rot, 0)
def banner(x, y, z, w, h, c, gold, turn=0.):
	flat([(-w / 2, 0), (0, -w * .32), (w / 2, 0), (w / 2, h), (-w / 2, h)], mat('cloth%.2f' % c[0], c, .85, kind='n', scale=30, second=[k * .7 for k in c]), thick=.012, at=(x, y, z), rot=(0, 0, turn)); cyl(x - w * .6, y, z + h, .017, w * 1.2, gold, rot=(0, math.pi / 2, turn))
	r = D.objects[-1]; bpy.context.object.location = (x, y, z + h)
	dx, dy = math.sin(turn) * .012, -math.cos(turn) * .012; o = ring(x + dx, y + dy, z + h * .55, w * .27, w * .022, gold, (math.pi / 2, 0, turn)); f = flat([(-.022 * w, -.42 * w), (0, -.5 * w), (.022 * w, -.42 * w), (.022 * w, .30 * w), (.17 * w, .30 * w), (.17 * w, .35 * w), (.022 * w, .35 * w), (.022 * w, .5 * w), (-.022 * w, .5 * w), (-.022 * w, .35 * w), (-.17 * w, .35 * w), (-.17 * w, .30 * w), (-.022 * w, .30 * w)], gold, thick=.012, at=(x + dx, y + dy, z + h * .55), rot=(0, 0, turn))
def throne(x, y, turn, wood, gold, vel):
	o = [box(0, 0, .38, .60, .56, .10, wood, .02), box(0, -.02, .47, .50, .46, .07, vel, .03), flat([(-.30, 0), (.30, 0), (.30, 1.0), (.17, 1.16), (0, 1.36), (-.17, 1.16), (-.30, 1.0)], wood, thick=.07, at=(0, .28, .42)), flat([(-.21, .08), (.21, .08), (.21, .92), (.11, 1.04), (0, 1.16), (-.11, 1.04), (-.21, .92)], vel, thick=.05, at=(0, .25, .44)), ball(0, .28, 1.84, .05, gold)]
	o += [box(a, 0, 0, .07, .07, .40, wood, .012, ) for a in (-.26, .26)] + [ball(a, .28, 1.50, .038, gold) for a in (-.30, .30)] + [box(a, -.02, .68, .07, .54, .05, wood, .02) for a in (-.29, .29)] + [box(a, -.25, .40, .05, .05, .30, wood, .01) for a in (-.29, .29)] + [ball(a, -.29, .72, .042, gold) for a in (-.29, .29)]
	e = D.objects.new('t', None); S().collection.objects.link(e)
	for q in o: q.parent = e
	e.location = (x, y, 0); e.rotation_euler = (0, 0, turn)
def old():
	return dict(stone=mat('stone', (.34, .29, .25), .85, kind='stone', scale=1.5, second=(.15, .125, .11), bump=.55), wood=mat('oldwood', (.24, .115, .05), .42, kind='wood', scale=3, second=(.09, .04, .018), clear=.25), gold=mat('gold', (.95, .62, .22), .24, 1), steel=mat('blade', (.75, .77, .80), .16, 1), red=mat('redv', (.36, .02, .035), .8), blue=mat('bluev', (.035, .06, .26), .8), flag=mat('flag', (.30, .25, .22), .32, kind='floor', scale=1.1, second=(.10, .085, .085), clear=.4))
def window(x, y, z, w, h, m, power, stone):
	flat(arch(w, h), glass_window('stain', power), thick=.02, at=(x, y, z)); outer = arch(w * 1.26, h * 1.03); inner = arch(w, h); inner.sort(key=lambda p: 0)
	pts = [p for p in outer]; k = len(pts); ip = arch(w, h); me = D.meshes.new('fr'); v = [(a, -.16, b) for a, b in pts] + [(a, -.16, b) for a, b in ip] + [(a, .02, b) for a, b in ip]; f = [(i, (i + 1) % k, (i + 1) % k + k, i + k) for i in range(k)] + [(i + k, (i + 1) % k + k, (i + 1) % k + 2 * k, i + 2 * k) for i in range(k)]; me.from_pydata(v, [], f); o = D.objects.new('fr', me); S().collection.objects.link(o); o.location = (x, y, z); me.materials.append(m); box(x, y - .03, z, .035, .05, h + w * .8, stone, .005); [box(x, y - .03, z + h * t, w, .05, .03, stone, .005) for t in (.33, .66, 1.0)]
def hall():
	o = old(); room(10, 9.5, 5.2, o['stone'], o['flag'], o['wood']); frame = mat('trim', (.42, .37, .32), .8, kind='n', scale=9, second=(.28, .24, .21), bump=.3)
	for x in (-3.4, 0, 3.4): window(x, 9.42, 1.25, 1.45, 1.75, frame, 1.5, o['wood'])
	for x in (-1.72, 1.72, -4.8, 4.8): cyl(x, 9.2, 0, .22, 5.2, frame); cyl(x, 9.2, 0, .32, .3, frame, .24); cyl(x, 9.2, 3.5, .23, .28, frame, .34)
	for y in (3.5, 6.5): [box(0, y, 4.72, 10, .3, .42, o['wood'], .02)]
	banner(-4.75, 6.3, 1.5, 1.0, 2.4, (.34, .02, .03), o['gold'], math.pi / 2); banner(4.75, 6.3, 1.5, 1.0, 2.4, (.03, .05, .28), o['gold'], -math.pi / 2)
	cy, R = 5.0, 1.85; cyl(0, cy, .70, R, .13, o['wood'], sides=96); ring(0, cy, .82, R, .045, o['gold']); ring(0, cy, .72, R, .03, o['gold']); cyl(0, cy, 0, .5, .7, o['wood'], .35)
	for i, c in enumerate([(.40, .02, .035), (.02, .20, .13), (.04, .07, .34), (.62, .36, .07), (.02, .20, .13), (.40, .02, .035)]):
		a0, a1 = i * math.pi / 3, (i + 1) * math.pi / 3; p = [(0, 0)] + [(R * .93 * math.cos(a0 + (a1 - a0) * k / 20), R * .93 * math.sin(a0 + (a1 - a0) * k / 20)) for k in range(21)]; flat(p, mat('enamel%d' % i, c, .22, clear=.8), thick=.012, at=(0, cy, .838), rot=(math.pi / 2, 0, 0)); box(R * .47 * math.cos(a0), cy + R * .47 * math.sin(a0), .84, R * .93, .02, .008, o['gold'], 0, (0, 0, a0))
	cyl(0, cy, .84, .36, .015, o['gold']); cyl(0, cy, .853, .30, .012, mat('enamel0', (.40, .02, .035), .22, clear=.8))
	for i in range(8):
		a = math.pi / 8 + i * math.pi / 4; throne((R + .55) * math.cos(a), cy + (R + .55) * math.sin(a), a - math.pi / 2, o['wood'], o['gold'], o['red'] if i % 2 else o['blue'])
	ring(0, cy, 3.15, 1.15, .035, mat('iron', (.03, .028, .026), .5, .8)); [candle(1.15 * math.cos(a), cy + 1.15 * math.sin(a), 3.18, .15, 9) for a in [i * math.pi / 5 for i in range(10)]]; [cyl(1.15 * math.cos(a) / 2, cy + 1.15 * math.sin(a) / 2, 3.15, .008, 1.94, mat('iron', (0, 0, 0)), rot=(-math.sin(a) * -.55, -math.cos(a) * .55, 0)) for a in (0, 2.1, 4.2)]
	stand(-3.7, 4.0, 1.5, 7); stand(3.7, 4.0, 1.5, 7); [area(x, 9.1, 2.6, 1.3, 2.4, 130, c, (x * .3, 4, 0)) for x, c in ((-3.4, (.6, .7, 1)), (0, (1, .8, .7)), (3.4, (.7, .7, 1)))]; area(0, .8, 4, 5, 2, 70, (1, .72, .46), (0, 6, 1)); return .25
def chamber():
	o = old(); room(7.6, 5.2, 3.5, o['stone'], mat('plank', (.22, .11, .05), .4, kind='wood', scale=1.6, second=(.10, .045, .02), clear=.2), o['wood']); trim = mat('trim', (.42, .37, .32), .8, kind='n', scale=9, second=(.28, .24, .21), bump=.3)
	for x in (-2.6, 0, 2.6): box(x, 2.6, 3.2, .26, 8, .3, o['wood'], .02)
	fx = 2.0; box(fx, 4.95, 0, 1.9, .5, 1.35, trim, .02); box(fx, 4.75, 0, 1.2, .3, .92, mat('soot', (.012, .01, .009), .95), 0); box(fx, 4.86, 1.35, 2.15, .66, .13, o['wood'], .02); box(fx, 5.05, 1.48, 1.45, .32, 2.1, trim, .02)
	random.seed(2); f = [mat('f%d' % i, c, glow=g) for i, (c, g) in enumerate([((1, .09, .0), 1.5), ((1, .20, .0), 2.2), ((1, .42, .02), 3.0)])]
	for i in range(3): cyl(fx - .36 + i * .1, 4.58 + i * .03, .10 + i * .06, .055, .7, mat('log', (.03, .013, .007), 1.), rot=(0, math.pi / 2, .15 * (i - 1)))
	for i in range(17): k = random.random(); h = random.uniform(.12, .42) * (1 - abs(k - .5)); flat([(-.045, 0), (.045, 0), (.05, h * .4), (.012, h), (-.045, h * .45)], f[i % 3], thick=.02, at=(fx - .38 + k * .76, 4.60 + random.uniform(-.06, .06), .16), rot=(0, random.uniform(-.2, .2), random.uniform(0, 3)))
	lamp(fx, 4.30, .75, 60, (1, .45, .14), .2)
	sh = [(-.34, .42), (0, .47), (.34, .42), (.33, .05), (.2, -.28), (0, -.46), (-.2, -.28), (-.33, .05)]; flat(sh, o['gold'], thick=.05, at=(fx, 4.84, 2.35)); flat([(a * .9, b * .9) for a, b in sh], o['red'], thick=.07, at=(fx, 4.83, 2.35)); flat([(-.03, -.38), (.03, -.38), (.03, .06), (.27, .06), (.27, .13), (.03, .13), (.03, .38), (-.03, .38), (-.03, .13), (-.27, .13), (-.27, .06), (-.03, .06)], o['gold'], thick=.09, at=(fx, 4.825, 2.35))
	sword(fx - .52, 4.86, 1.83, 1.5, .78, o['steel'], o['gold']); sword(fx + .52, 4.86, 1.83, 1.5, -.78, o['steel'], o['gold'])
	window(-.55, 5.13, 1.05, .95, 1.1, trim, 1.3, o['wood']); banner(-1.75, 5.1, 1.0, .72, 1.9, (.03, .05, .28), o['gold'])
	box(-3.0, 4.95, 0, 1.45, .4, 2.5, o['wood'], .015)
	for i in range(5): z = .2 + i * .45; box(-3.0, 4.80, z, 1.32, .16, .36, mat('soot', (.012, .01, .009), .95), 0); books(-3.0, 4.74, z, 1.26, 20 + i, .3)
	throne(-1.75, 3.9, .35, o['wood'], o['gold'], o['red']); box(3.35, 3.6, 0, .55, .55, .78, o['wood'], .02); [candle(3.35 + a, 3.6 + b, .78, h, 6) for a, b, h in ((-.12, .05, .2), (.08, -.1, .13), (.12, .12, .27))]; cyl(.55, 4.7, 1.0, .001, .001, o['gold']); [candle(fx + a, 4.62, 1.48, h, 4) for a, h in ((-.9, .2), (-.78, .13), (.86, .24))]
	stand(-3.35, 3.4, 1.45, 5); area(-.5, 4.9, 1.8, .9, 1.3, 40, (.65, .75, 1), (-.5, 2, .5)); area(-1, .5, 2.9, 3, 2, 42, (1, .70, .44), (0, 5, 1.2)); return .05
def stage():
	black, blue = mat('blk', (.012, .013, .02), .6), mat('truss', (.25, .26, .3), .35, .9); room(13, 9, 5.4, black, mat('gloss', (.02, .022, .035), .12, clear=1.), black)
	s = mat('led', (.05, .10, .55), .4, glow=.8, kind='n', scale=.13, second=(.42, .04, .24)); b = next(x for x in s.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); s.node_tree.links.new(b.inputs['Base Color'].links[0].from_socket, b.inputs['Emission Color'])
	box(0, 8.6, .9, 7.4, .1, 3.7, s, 0); gold = mat('sign', (1, .56, .14), glow=2.6); ring(0, 8.5, 2.85, .82, .055, gold, (math.pi / 2, 0, 0)); flat([(-.05, -.95), (0, -1.1), (.05, -.95), (.05, .62), (.36, .62), (.36, .74), (.05, .74), (.05, 1.1), (-.05, 1.1), (-.05, .74), (-.36, .74), (-.36, .62), (-.05, .62)], gold, thick=.05, at=(0, 8.45, 2.85))
	box(0, 6.6, 0, 9.6, 4.4, .34, mat('deck', (.03, .032, .045), .25, clear=.8), .02); box(0, 4.385, .29, 9.6, .02, .03, mat('edge', (1, .72, .36), glow=9), 0)
	for i, x in enumerate((-5.4, -4.5, 4.5, 5.4)): box(x, 7.6 - (i in (0, 3)) * 1.1, .34 * (abs(x) < 5), .10, .10, 4.4, mat('tube%d' % (i % 2), [(1, .55, .25), (.35, .45, 1)][i % 2], glow=6), .02)
	for z in (4.75, 5.05): box(0, 5.2, z, 12, .06, .06, blue, .01)
	for i in range(30): box(-5.8 + i * .4, 5.2, 4.75, .03, .03, .36, blue, 0, (0, .75 * (1 if i % 2 else -1), 0))
	for i in range(9): x = -4.8 + i * 1.2; cyl(x, 5.15, 4.42, .13, .28, black, .1); cyl(x, 5.13, 4.41, .105, .015, mat('beam%d' % (i % 3), [(1, .8, .55), (.55, .65, 1), (1, .5, .6)][i % 3], glow=26))
	box(-2.9, 5.6, .34, .62, .42, 1.12, mat('desk5', (.20, .10, .05), .3, kind='wood', scale=2.4, second=(.1, .05, .02), clear=.5), .03); ring(-2.9, 5.375, 1.0, .15, .012, gold, (math.pi / 2, 0, 0)); cyl(-2.9, 5.5, 1.46, .008, .3, blue, rot=(.35, 0, 0)); [chair(x, 6.3, a, mat('cr', (.72, .68, .62), .8), blue) for x, a in ((2.1, .25), (3.1, -.05), (4.0, -.35))]
	for o in D.objects:
		if o.type == 'EMPTY' and o.name.startswith('c'): o.location.z = .34
	area(-3, 2.5, 5, 1.5, 1.5, 190, (1, .82, .62), (-3, 6, 1)); area(3, 2.5, 5, 1.5, 1.5, 190, (.75, .82, 1), (3, 6.4, 1)); area(0, 7.6, 5.2, 7, .4, 90, (.5, .55, 1), (0, 7, 0)); return .15

SCENES = dict(office=office, meeting=meeting, lounge=lounge, stage=stage, hall=hall, chamber=chamber)
p = bpy.context.preferences.addons['cycles'].preferences
try: p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]
except TypeError: pass
for name in want or SCENES:
	bpy.ops.wm.read_factory_settings(use_empty=True); s = S(); s.render.engine = 'CYCLES'; s.cycles.device = 'GPU'; s.cycles.samples = int(samples); s.cycles.use_denoising = True; s.cycles.max_bounces = 7; s.cycles.sample_clamp_indirect = 6; s.cycles.caustics_reflective = False
	s.world = D.worlds.new('w'); s.world.use_nodes = True; next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.02, .022, .03, 1)
	lift = SCENES[name](); c = D.cameras.new('c'); o = D.objects.new('c', c); s.collection.objects.link(o); s.camera = o; o.location = (0, 0, 1.42 + lift); o.rotation_euler = (math.pi / 2 - .01, 0, 0); c.lens = 27; c.dof.use_dof = True; c.dof.focus_distance = 2.6; c.dof.aperture_fstop = 1.6
	small = int(samples) < 40; s.render.resolution_x, s.render.resolution_y = (800, 450) if small else (1280, 720); s.view_settings.view_transform = 'AgX'; s.view_settings.look = next((l for l in ('AgX - Medium High Contrast', 'Medium High Contrast') if l in [i.identifier for i in s.view_settings.bl_rna.properties['look'].enum_items]), s.view_settings.look)
	s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 84; s.render.filepath = f'{out}/{name}.jpg'; bpy.ops.render.render(write_still=True); print('DONE', name)
