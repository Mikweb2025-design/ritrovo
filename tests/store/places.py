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
		if kind.startswith('wood'): # the grain runs along y, or along the letter behind it
			mp.inputs['Scale'].default_value = tuple(scale * (.35 if a == (kind[4:] or 'y') else 5) for a in 'xyz'); t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 1.; t.inputs['Detail'].default_value = 8; f = t.outputs[0]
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
def blade(L, W, bend, m, key):
	"""A leaf: folded along the middle and hanging over. Shared by all that look alike."""
	if key in D.meshes: return D.meshes[key]
	n = 12; v, f, x, z, a = [], [], 0., 0., 0.
	for i in range(n + 1):
		s = i / n; w = W * max(.02, math.sin(math.pi * min(1, s * .97 + .02) ** .85)) ** .8; v += [(x, -w, z + w * .30), (x, -w * .5, z + w * .06), (x, 0, z), (x, w * .5, z + w * .06), (x, w, z + w * .30)]
		a -= bend / n; x += L / n * math.cos(a); z += L / n * math.sin(a)
	for i in range(n): f += [(i * 5 + k, i * 5 + k + 1, i * 5 + k + 6, i * 5 + k + 5) for k in range(4)]
	me = D.meshes.new(key); me.from_pydata(v, [], f); me.materials.append(m); me.shade_smooth(); return me
def leaf(me, at, tilt, turn, size=1., roll=0.):
	o = D.objects.new('leaf', me); o.location = at; o.rotation_euler = (roll, -tilt, turn); o.scale = (size,) * 3; S().collection.objects.link(o); return o
def green_(): return [mat('leaf%d' % i, c, .34, kind='n', scale=5, second=[k * .55 for k in c], clear=.25) for i, c in enumerate([(.040, .125, .035), (.060, .165, .045), (.028, .095, .038)])]
def plant(x, y, h, seed=1, pot=None, kind='fig'):
	random.seed(seed); cyl(x, y, 0, .15, .36, pot or mat('pot', (.78, .76, .72), .6), .20); cyl(x, y, .335, .185, .02, mat('soil', (.03, .02, .015), 1)); g = green_(); stem = mat('stem', (.10, .075, .04), .8)
	if kind == 'bird':
		for i in range(13):
			a, k = i * 2.4 + random.uniform(-.3, .3), random.uniform(.55, 1); top = (x + .30 * k * math.cos(a), y + .30 * k * math.sin(a), .36 + (h - .75) * k); d = Vector(top) - Vector((x, y, .34))
			bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=.010, depth=d.length, location=(Vector(top) + Vector((x, y, .34))) / 2, rotation=d.to_track_quat('Z', 'Y').to_euler()); bpy.context.object.data.materials.append(g[1]); leaf(blade(.62, .125, 1.1, g[i % 3], 'bird%d' % (i % 3)), top, 1.15 - .5 * (1 - k), a, .75 + .4 * k, random.uniform(-.3, .3))
		return
	for s in range(3):
		a = s * 2.1; lean = .10 * (s > 0); H = h * (1 - .22 * s); cyl(x + lean * .5 * math.cos(a), y + lean * .5 * math.sin(a), .34, .012, H - .40, stem, .006, rot=(-lean * math.sin(a), lean * math.cos(a), 0))
		for i in range(int(H * 15)):
			t = i / (H * 15); b = i * 2.4 + s; z = .62 + (H - .66) * t; q = lean * (z - .34); leaf(blade(.27, .085, .9, g[(i + s) % 3], 'fig%d' % ((i + s) % 3)), (x + q * math.cos(a), y + q * math.sin(a), z), .15 + .75 * t + random.uniform(-.2, .2), b, random.uniform(.7, 1.05) * (1 - .25 * t), random.uniform(-.4, .4))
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
def nodes(m):
	m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; n.clear()
	def add(kind, op=None, a=None, b=None):
		x = n.new(kind)
		if op: x.operation = op
		for i, v in enumerate((a, b)):
			if v is None: continue
			if hasattr(v, 'links') or hasattr(v, 'node'): l.new(v, x.inputs[i])
			else: x.inputs[i].default_value = v
		return x
	return n, l, add
def facade(i, night, haze):
	key = f'facade{i}{night}{haze:.1f}'
	if key in D.materials: return D.materials[key]
	random.seed(i); m = D.materials.new(key); n, l, add = nodes(m); M = 'ShaderNodeMath'
	c = n.new('ShaderNodeSeparateXYZ'); l.new(n.new('ShaderNodeTexCoord').outputs['Object'], c.inputs[0]); info = n.new('ShaderNodeObjectInfo'); W, F = (random.choice([.8, 1.0, 1.3]), 2.6) if night else (random.choice([1.3, 1.7, 2.4]), 3.3)
	side = add(M, 'ADD', c.outputs[0], c.outputs[1]).outputs[0]; u, v = add(M, 'DIVIDE', side, W).outputs[0], add(M, 'DIVIDE', c.outputs[2], F).outputs[0]
	cell = n.new('ShaderNodeCombineXYZ')
	for k, x in enumerate((u, v)): l.new(add(M, 'FLOOR', x).outputs[0], cell.inputs[k])
	l.new(info.outputs['Random'], cell.inputs[2]); w = n.new('ShaderNodeTexWhiteNoise'); l.new(cell.outputs[0], w.inputs[0])
	pane = add(M, 'MULTIPLY', add(M, 'GREATER_THAN', add(M, 'FRACT', u).outputs[0], random.uniform(.10, .35)).outputs[0], add(M, 'GREATER_THAN', add(M, 'FRACT', v).outputs[0], random.uniform(.22, .45)).outputs[0]).outputs[0]
	b = n.new('ShaderNodeBsdfPrincipled'); wall = random.choice([(.42, .40, .38), (.30, .33, .38), (.55, .50, .44), (.24, .27, .33)]); mix = n.new('ShaderNodeMix'); mix.data_type = 'RGBA'; r = [k for k in mix.inputs if k.type == 'RGBA']; l.new(pane, mix.inputs[0]); r[0].default_value = (*(k * (.10 if night else 1) for k in wall), 1); r[1].default_value = (.02, .03, .05, 1) if night else (.10, .17, .26, 1)
	res = [o for o in mix.outputs if o.type == 'RGBA'][0]; l.new(res, b.inputs['Base Color']); b.inputs['Roughness'].default_value = .3
	if night:
		lit = add(M, 'MULTIPLY', pane, add(M, 'GREATER_THAN', w.outputs[0], random.uniform(.62, .84)).outputs[0]).outputs[0]; ramp = n.new('ShaderNodeValToRGB'); sp = n.new('ShaderNodeSeparateColor'); l.new(w.outputs[1], sp.inputs[0]); l.new(sp.outputs[1], ramp.inputs[0]); e = ramp.color_ramp.elements; e[0].color = (1, .42, .12, 1); e[1].color = (.75, .85, 1, 1); e[1].position = 1; k = ramp.color_ramp.elements.new(.72); k.color = (1, .66, .34, 1)
		l.new(ramp.outputs[0], b.inputs['Emission Color']); l.new(add(M, 'MULTIPLY', lit, add(M, 'ADD', add(M, 'MULTIPLY', sp.outputs[2], 5.).outputs[0], .5).outputs[0]).outputs[0], b.inputs['Emission Strength']); out = b.outputs[0]
	else:
		em = n.new('ShaderNodeEmission'); em.inputs[0].default_value = (.60, .74, .92, 1); em.inputs[1].default_value = 1.5; ms = n.new('ShaderNodeMixShader'); ms.inputs[0].default_value = haze; l.new(b.outputs[0], ms.inputs[1]); l.new(em.outputs[0], ms.inputs[2]); out = ms.outputs[0]
	l.new(out, n.new('ShaderNodeOutputMaterial').inputs[0]); return m
def sky(y, night):
	m = D.materials.new('sky'); n, l, add = nodes(m); c = n.new('ShaderNodeSeparateXYZ'); l.new(n.new('ShaderNodeTexCoord').outputs['Object'], c.inputs[0]); r = n.new('ShaderNodeValToRGB'); l.new(add('ShaderNodeMath', 'DIVIDE', add('ShaderNodeMath', 'ADD', c.outputs[2], 30.).outputs[0], 90.).outputs[0], r.inputs[0]); e = r.color_ramp.elements
	stops = [(0, (.55, .20, .10)), (.30, (.80, .30, .13)), (.40, (.42, .17, .24)), (.55, (.10, .09, .24)), (.9, (.018, .03, .10))] if night else [(0, (.80, .88, .97)), (.32, (.78, .88, 1)), (.6, (.36, .60, .95)), (.95, (.15, .36, .80))]
	for i, (p, k) in enumerate(stops): q = e[i] if i < 2 else e.new(p); q.position = p; q.color = (*k, 1)
	em = n.new('ShaderNodeEmission'); l.new(r.outputs[0], em.inputs[0]); em.inputs[1].default_value = .75 if night else 2.1; l.new(em.outputs[0], n.new('ShaderNodeOutputMaterial').inputs[0]); box(0, y, -30, 420, .1, 120, m, 0); D.objects[bpy.context.object.name].location.z = 30
def city(d, night=False, level=-34.):
	"""What one sees outside: towers one behind the other, fading into the air."""
	sky(d + 190, night); random.seed(12)
	for row, (y, c) in enumerate(((52, 13), (82, 17), (118, 22), (158, 26))):
		for i in range(c):
			x = (i - c / 2 + random.uniform(-.3, .3)) * (y * 1.9 / c + 2.2); w, q = random.uniform(9, 16), random.uniform(9, 16); t = random.uniform(16, 37) + (row * 7) * random.uniform(.5, 1.2)
			if row == 0: t = random.uniform(12, 25)
			o = box(x, d + y + random.uniform(-6, 6), level, w, q, t, facade(random.randrange(9), night, round(min(.72, .12 + row * .19), 1)), 0)
	if not night: l = D.lights.new('sun', 'SUN'); l.energy = 3.2; l.angle = .02; l.color = (1, .93, .82); o = D.objects.new('sun', l); o.rotation_euler = (.9, .2, .6); S().collection.objects.link(o)
def pane(y, w, h):
	"""Glass that lets everything through and mirrors a little of the room."""
	m = D.materials.new('pane'); n, l, add = nodes(m); t, g, x = n.new('ShaderNodeBsdfTransparent'), n.new('ShaderNodeBsdfGlossy'), n.new('ShaderNodeMixShader'); g.inputs['Roughness'].default_value = .02; x.inputs[0].default_value = .055; l.new(t.outputs[0], x.inputs[1]); l.new(g.outputs[0], x.inputs[2]); l.new(x.outputs[0], n.new('ShaderNodeOutputMaterial').inputs[0]); box(0, y, 0, w, .012, h, m, 0)
def frames(x0, x1, y, h, n, m):
	for i in range(n + 1): box(x0 + (x1 - x0) * i / n, y, 0, .05, .08, h, m, .004)
	for z in (0, h - .05): box((x0 + x1) / 2, y, z, x1 - x0, .08, .05, m, .004)

def office():
	white, oak, dark = mat('white', (.82, .81, .79), .7), mat('oak', (.50, .32, .17), .35, kind='wood', scale=2.2, second=(.33, .20, .10), clear=.2), mat('dark', (.03, .032, .036), .4, .6)
	box(0, 3.2, -.1, 10, 9.6, .1, oak, 0); box(0, 3.2, 3.0, 10, 9.6, .1, white, 0); [box(a, 3.2, 0, .1, 9.6, 3, white, 0) for a in (-4.55, 4.55)]; city(8); pane(8.02, 9, 3); frames(-4.5, 4.5, 8, 3.0, 5, dark)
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
	white, slat, dark = mat('white2', (.80, .79, .77), .7), mat('slat', (.36, .20, .10), .42, kind='woodz', scale=2.6, second=(.20, .10, .045)), mat('dark', (.03, .032, .036), .4, .6)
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
	wall, slat, brass = mat('green', (.050, .085, .080), .75), mat('walnut', (.30, .16, .08), .4, kind='woodz', scale=2.8, second=(.15, .07, .035)), mat('brass', (.80, .55, .24), .25, 1)
	room(7.4, 4.6, 2.9, wall, mat('floor3', (.32, .20, .11), .3, kind='wood', scale=1.8, second=(.2, .115, .06), clear=.3), mat('white2', (.80, .79, .77), .7))
	[box(-3.6 + i * .075, 4.5, 0, .04, .05, 2.9, slat, .006) for i in range(33)]; box(-1.10, 4.52, 0, .02, .02, 2.9, mat('led', (1, .66, .34), glow=16), 0)
	for i, z in enumerate((1.0, 1.52, 2.04)):
		box(1.85, 4.42, z, 2.7, .28, .04, slat, .006); box(1.85, 4.53, z - .015, 2.6, .012, .012, mat('led', (1, .66, .34), glow=16), 0); books(1.2 + i * .35, 4.42, z + .04, .95, 5 + i); ball(2.75 - i * .7, 4.4, z + .15, .11, [brass, mat('clay', (.62, .33, .2), .7), mat('cream', (.82, .76, .66), .6)][i], (1, 1, 1)); cyl(.75 + i * .1, 4.4, z + .04, .06, .22, [mat('cream', (.82, .76, .66), .6), brass, mat('ink', (.04, .05, .07), .3)][i], .035)
	box(1.85, 4.32, 0, 2.7, .42, .62, slat, .01); [box(1.85 + a, 4.105, .06, .87, .012, .5, mat('door', (.24, .125, .06), .4, kind='woodz', scale=2.8, second=(.13, .06, .03)), .004) for a in (-.9, 0, .9)]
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
	return dict(stone=mat('stone', (.34, .29, .25), .85, kind='stone', scale=1.5, second=(.15, .125, .11), bump=.55), wood=mat('oldwood', (.24, .115, .05), .42, kind='woodz', scale=3, second=(.09, .04, .018), clear=.25), gold=mat('gold', (.95, .62, .22), .24, 1), steel=mat('blade', (.75, .77, .80), .16, 1), red=mat('redv', (.36, .02, .035), .8), blue=mat('bluev', (.035, .06, .26), .8), flag=mat('flag', (.30, .25, .22), .32, kind='floor', scale=1.1, second=(.10, .085, .085), clear=.4))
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
	box(-2.9, 5.6, .34, .62, .42, 1.12, mat('desk5', (.20, .10, .05), .3, kind='woodz', scale=2.4, second=(.1, .05, .02), clear=.5), .03); ring(-2.9, 5.375, 1.0, .15, .012, gold, (math.pi / 2, 0, 0)); cyl(-2.9, 5.5, 1.46, .008, .3, blue, rot=(.35, 0, 0)); [chair(x, 6.3, a, mat('cr', (.72, .68, .62), .8), blue) for x, a in ((2.1, .25), (3.1, -.05), (4.0, -.35))]
	for o in D.objects:
		if o.type == 'EMPTY' and o.name.startswith('c'): o.location.z = .34
	area(-3, 2.5, 5, 1.5, 1.5, 190, (1, .82, .62), (-3, 6, 1)); area(3, 2.5, 5, 1.5, 1.5, 190, (.75, .82, 1), (3, 6.4, 1)); area(0, 7.6, 5.2, 7, .4, 90, (.5, .55, 1), (0, 7, 0)); return .15

def shell(w, d, h, wall, floor, ceil):
	"""Floor, ceiling and side walls that end at the window, so the city stays free."""
	box(0, d / 2 - 1.5, -.1, w + .2, d + 3, .1, floor, 0); box(0, d / 2 - 1.5, h, w + .2, d + 3, .1, ceil, 0); [box(a * (w / 2 + .05), d / 2 - 1.5, 0, .1, d + 3, h, wall, 0) for a in (-1, 1)]
def armchair(x, y, turn, m, leg):
	o = [box(0, 0, .20, .70, .68, .20, m, .07), box(0, .30, .34, .70, .16, .50, m, .07, (-.16, 0, 0)), box(0, -.04, .36, .52, .54, .12, m, .05)] + [box(a, -.02, .22, .13, .66, .36, m, .06) for a in (-.37, .37)] + [cyl(a, b, 0, .014, .22, leg) for a in (-.29, .29) for b in (-.27, .27)]
	e = D.objects.new('e', None); S().collection.objects.link(e)
	for q in o: q.parent = e
	e.location = (x, y, 0); e.rotation_euler = (0, 0, turn)
def slats(x0, x1, y, h, m, back):
	box((x0 + x1) / 2, y, 0, x1 - x0, .04, h, back, 0); n = int((x1 - x0) / .075); [box(x0 + (i + .5) * (x1 - x0) / n, y - .04, 0, .040, .045, h, m, .005) for i in range(n)]
def vase(x, y, z, r, h, m, twigs=0, seed=1):
	random.seed(seed); prof = [(0, 0), (.62, 0), (.95, .22), (1, .42), (.72, .72), (.36, .88), (.42, 1), (.34, 1), (.28, .88)]; k = 40; v = [(r * a * math.cos(2 * math.pi * i / k), r * a * math.sin(2 * math.pi * i / k), h * b) for a, b in prof for i in range(k)]
	f = [(j * k + i, j * k + (i + 1) % k, (j + 1) * k + (i + 1) % k, (j + 1) * k + i) for j in range(len(prof) - 1) for i in range(k)]; me = D.meshes.new('vase'); me.from_pydata(v, [], f); me.materials.append(m); me.shade_smooth(); o = D.objects.new('vase', me); o.location = (x, y, z); S().collection.objects.link(o)
	bark, bud = mat('bark', (.10, .06, .035), .8), mat('bud', (.80, .72, .60), .8)
	for i in range(twigs):
		p = Vector((x, y, z + h * .9)); a = random.uniform(0, 6.28); d = Vector((math.cos(a) * .32, math.sin(a) * .12, 1)).normalized()
		for s in range(6):
			q = p + d * .13; e = q - p; bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=.0045 - s * .0005, depth=e.length, location=(p + q) / 2, rotation=e.to_track_quat('Z', 'Y').to_euler()); bpy.context.object.data.materials.append(bark); p = q; d = (d + Vector((random.uniform(-.25, .25), random.uniform(-.1, .1), .1))).normalized()
			if s > 1: ball(p.x + random.uniform(-.02, .02), p.y, p.z, random.uniform(.012, .022), bud)
def art(x, y, z, w, h, frame, shapes, paper=(.80, .76, .68)):
	box(x, y, z, w, .035, h, frame, .004); box(x, y - .012, z + .02, w - .04, .03, h - .04, mat('mount', (.86, .85, .82), .9), 0); box(x, y - .016, z + h * .1, w * .8, .03, h * .8, mat('paper%.2f' % paper[0], paper, .9), 0)
	for i, (a, b, r, c) in enumerate(shapes): cyl(x + a * w, y - .033 - i * .001, z + b * h - .001, r * w, .002, mat('ink%.2f%.2f' % (c[0], c[2]), c, .9), rot=(math.pi / 2, 0, 0))
def desk_lamp(x, y, z, m, power=9):
	cyl(x, y, z, .075, .012, m); cyl(x, y, z, .008, .36, m); cyl(x, y, z + .33, .12, .15, mat('silk', (1, .70, .40), glow=2.6), .075); lamp(x, y - .02, z + .30, power, (1, .66, .36), .06)

def evening():
	"""The corner office at the blue hour."""
	wal, black, brass = mat('walnut', (.26, .135, .065), .38, kind='woodz', scale=2.6, second=(.13, .06, .03), clear=.2), mat('black', (.018, .018, .02), .35, .6), mat('brass', (.80, .55, .24), .25, 1)
	shell(8, 5.4, 2.95, mat('warm', (.30, .26, .23), .8), mat('dfloor', (.13, .075, .045), .22, kind='wood', scale=1.7, second=(.07, .038, .022), clear=.5), mat('ceil', (.32, .30, .29), .8)); city(5.4, True); pane(5.42, 8, 2.95); frames(-4, 4, 5.4, 2.95, 4, black)
	slats(-4.0, -2.45, 5.1, 2.95, wal, black); box(-2.42, 5.08, 0, .015, .015, 2.95, mat('led', (1, .62, .30), glow=14), 0)
	box(2.35, 4.45, .70, 2.3, .85, .045, wal, .01); [box(2.35 + a, 4.45, 0, .05, .75, .70, black, .006) for a in (-1.0, 1.0)]; desk_lamp(3.1, 4.55, .745, brass, 13); box(2.1, 4.60, .98, .74, .025, .42, black, .01); cyl(2.1, 4.63, .74, .016, .28, black); cyl(2.1, 4.63, .742, .11, .012, black); books(1.55, 4.5, .745, .22, 4, .22)
	armchair(-2.75, 3.9, .5, mat('cognac', (.34, .13, .045), .42, clear=.15), brass); plant(3.55, 5.0, 1.75, 3, mat('potd', (.05, .06, .07), .5), 'bird'); plant(-1.95, 4.95, 1.45, 5, mat('potd', (.05, .06, .07), .5))
	for x in (-.9, .55, 2.0): cyl(x, 3.6, 2.93, .05, .02, mat('spot', (1, .72, .44), glow=20)); area(x, 3.6, 2.9, .1, .1, 9, (1, .74, .48), (x, 4.3, 0))
	area(0, .3, 2.6, 4, 1.6, 58, (1, .80, .62), (0, 5, .9)); area(0, 5.2, 1.6, 7.5, 2.4, 24, (.50, .45, 1), (0, 1, .3))
	for o in D.objects:
		if o.type == 'LIGHT' and o.data.type == 'AREA': o.visible_glossy = False # no lamps mirrored in the window
	return 0.
def plaster():
	"""A quiet light wall with the sun coming in from the side."""
	oak, black = mat('oak', (.46, .29, .155), .4, kind='woodx', scale=2.4, second=(.31, .185, .09), clear=.15), mat('black', (.018, .018, .02), .35, .6)
	room(7, 3.9, 3.0, mat('plasterw', (.74, .695, .635), .92, kind='n', scale=2.2, second=(.69, .645, .585), bump=.12), mat('floorw', (.47, .34, .22), .35, kind='wood', scale=1.7, second=(.36, .25, .155), clear=.25), mat('white2', (.80, .79, .77), .8))
	box(1.95, 3.62, .16, 2.3, .46, .58, oak, .012); [box(1.95 + a, 3.385, .19, .74, .012, .52, mat('oakd', (.50, .32, .175), .4, kind='woodx', scale=2.4, second=(.35, .21, .105), clear=.15), .004) for a in (-.76, 0, .76)]; [box(1.95 + a, 3.62, 0, .04, .36, .16, black, .004) for a in (-1, 1)]
	vase(1.35, 3.62, .74, .115, .30, mat('clay', (.55, .27, .16), .75, kind='n', scale=14, second=(.45, .21, .12)), 8, 3); vase(1.68, 3.58, .74, .075, .15, mat('cream', (.80, .74, .64), .6)); [box(2.55, 3.60, .74 + i * .035, .30 - i * .02, .21, .033, mat('b%d' % i, c, .7), .004) for i, c in enumerate([(.10, .15, .20), (.62, .56, .46), (.45, .17, .08)])]; ball(2.55, 3.60, .905, .055, mat('brass', (.80, .55, .24), .25, 1))
	art(2.35, 3.87, 1.30, .72, .96, oak, [(.02, .56, .24, (.62, .24, .10)), (-.12, .36, .17, (.10, .17, .19)), (.16, .33, .10, (.80, .55, .24))]); plant(-2.35, 3.35, 2.05, 7, mat('potw', (.70, .66, .60), .8)); armchair(-1.25 - .05, 3.35, -.25, mat('boucle', (.72, .67, .59), .95, kind='n', scale=60, second=(.60, .55, .48), bump=.35), oak)
	l = D.lights.new('sun', 'SUN'); l.energy = 5.5; l.angle = .012; l.color = (1, .84, .64); o = D.objects.new('sun', l); o.rotation_euler = (Vector((.55, 3.9, 1.25)) - Vector((-4.2, -1.2, 5.2))).to_track_quat('-Z', 'Y').to_euler(); S().collection.objects.link(o)
	for k in [k for k in D.objects if k.type == 'MESH' and (k.location.x < -3.5 or k.location.z > 2.95)]: k.visible_shadow = False
	d = (Vector((.55, 3.9, 1.25)) - Vector((-4.2, -1.2, 5.2))).normalized(); c = Vector((.35, 3.9, 1.55)) - d * 5.2; q = d.to_track_quat('-Z', 'Y'); right, up = q @ Vector((1, 0, 0)), q @ Vector((0, 1, 0))
	def bar(a, b, w, h): bpy.ops.mesh.primitive_cube_add(size=1, location=c + right * a + up * b, rotation=q.to_euler()); k = bpy.context.object; k.scale = (w, h, .01); k.visible_camera = False; k.visible_diffuse = False; k.visible_glossy = False
	[bar(a, 0, 6, 8) for a in (-4.0, 4.0)]; [bar(0, b, 8, 6) for b in (-4.05, 4.05)]; [bar(a, 0, .055, 3) for a in (-.36, .36)]; [bar(0, b, 3, .055) for b in (-.35, .35)]
	area(-3.2, 1.4, 1.9, 1.6, 2.4, 62, (.86, .92, 1), (.8, 3.9, 1.2)); area(1.5, .4, 2.8, 3, 1.6, 26, (1, .92, .82), (.5, 3.9, 1)); return 0.
def bookwall():
	"""Books up to the ceiling, every shelf with its own light."""
	oak = mat('oakb', (.33, .185, .09), .42, kind='woodx', scale=2.4, second=(.19, .10, .045), clear=.15); black = mat('black', (.018, .018, .02), .35, .6); brass = mat('brass', (.80, .55, .24), .25, 1); led = mat('led', (1, .64, .32), glow=9)
	room(8, 4.1, 3.0, mat('ink2', (.055, .07, .085), .85), mat('dfloor', (.20, .12, .07), .3, kind='wood', scale=1.7, second=(.12, .068, .038), clear=.4), mat('ceil', (.55, .53, .50), .8)); box(0, 4.08, 0, 7.8, .03, 3, mat('backw', (.12, .07, .038), .6, kind='wood', scale=2, second=(.075, .042, .022)), 0)
	xs = [-3.72 + i * 1.24 for i in range(7)]; [box(x, 3.88, 0, .045, .38, 3, oak, .004) for x in xs]; zs = [.05, .62, 1.04, 1.46, 1.88, 2.30, 2.72]
	things = [mat('clay', (.62, .33, .2), .7), mat('cream', (.82, .76, .66), .6), brass, mat('inkv', (.04, .07, .10), .3)]
	for r, z in enumerate(zs):
		box(0, 3.88, z, 7.44, .38, .035, oak, .004); 
		if r: box(0, 3.72, z - .010, 7.36, .012, .009, led, 0)
		if r == len(zs) - 1: continue
		for i in range(6):
			random.seed(r * 17 + i * 5); mid = (xs[i] + xs[i + 1]) / 2; k = random.random()
			if r == 0: box(mid, 3.70, z + .04, 1.17, .02, .50, oak, .006); ball(mid + .5, 3.68, z + .30, .014, brass); continue
			if k < .60: books(mid, 3.86, z + .035, 1.10, r * 31 + i, .33)
			elif k < .82: s = random.choice((-1, 1)); books(mid + s * .22, 3.86, z + .035, .66, r * 29 + i, .32); vase(mid - s * .36, 3.84, z + .035, .085, random.uniform(.16, .27), things[(r + i) % 4])
			else: books(mid - .25, 3.86, z + .035, .52, r * 23 + i, .31); art(mid + .28, 3.90, z + .035, .26, .33, black, [(0, .5, .26, random.choice([(.62, .24, .10), (.10, .22, .24)]))])
	armchair(-2.55, 2.95, .45, mat('forestv', (.045, .12, .095), .9), brass); cyl(-3.35, 3.30, 0, .15, .02, brass); cyl(-3.35, 3.30, 0, .011, 1.52, brass); cyl(-3.35, 3.30, 1.40, .19, .25, mat('silk', (1, .70, .40), glow=2.8), .12); lamp(-3.35, 3.1, 1.45, 20); plant(3.35, 3.05, 1.65, 4, mat('potd', (.05, .06, .07), .5), 'bird')
	area(-.5, .4, 2.75, 4, 1.8, 62, (1, .86, .70), (0, 4, 1.3)); area(3.6, 1.6, 1.8, 1.2, 2, 34, (.76, .86, 1), (0, 4, 1.2)); return 0.
def brick():
	"""A loft with old brick and steel windows."""
	wall = mat('brickw', (.36, .135, .080), .88, kind='stone', scale=2.1, second=(.21, .075, .048), bump=.75); next(n for n in wall.node_tree.nodes if n.type == 'TEX_BRICK').inputs['Mortar'].default_value = (.6, .6, .6, 1); t = next(n for n in wall.node_tree.nodes if n.type == 'TEX_BRICK'); t.inputs['Brick Width'].default_value = .50; t.inputs['Row Height'].default_value = .155; t.inputs['Mortar Size'].default_value = .014; t.inputs['Color1'].default_value = (1, 1, 1, 1); t.inputs['Color2'].default_value = (.1, .1, .1, 1)
	black, oak, white = mat('black', (.018, .018, .02), .4, .6), mat('oak', (.42, .25, .13), .4, kind='wood', scale=2.2, second=(.27, .15, .07), clear=.2), mat('white2', (.72, .70, .67), .8)
	box(0, 2.4, -.1, 9, 8, .1, mat('conc', (.32, .31, .30), .32, kind='n', scale=2.5, second=(.25, .24, .235), clear=.25), 0); box(0, 2.4, 3.5, 9, 8, .1, white, 0); box(4.3, 2.4, 0, .1, 8, 3.5, white, 0); box(-4.3, 2.4, 0, .1, 8, 3.5, white, 0)
	box(1.95, 4.75, 0, 4.6, .3, 3.5, wall, 0); box(-3.95, 4.75, 0, .6, .3, 3.5, wall, 0); box(-2.0, 4.75, 0, 3.3, .3, .55, wall, 0); box(-2.0, 4.75, 3.15, 3.3, .3, .35, wall, 0); [box(-3.65 + i * .66, 4.72, .55, .035, .06, 2.6, black, .003) for i in range(6)]; [box(-2.0, 4.72, .55 + i * .52, 3.3, .06, .03, black, .003) for i in range(6)]
	city(5, level=-26.); [box(0, y, 3.22, 9, .12, .24, black, .01) for y in (2.6, 4.2)]; cyl(4.2, 3.9, 3.0, .11, 8.4, mat('pipe', (.55, .55, .56), .35, .9), rot=(0, -math.pi / 2, 0)); D.objects[bpy.context.object.name].location = (0, 3.9, 2.95)
	lea = mat('cognac', (.36, .15, .055), .40, kind='n', scale=5, second=(.27, .10, .035), clear=.15); o = [box(0, 0, .20, 2.0, .85, .22, lea, .06), box(0, .33, .38, 2.0, .20, .46, lea, .07, (-.12, 0, 0))] + [box(a, -.04, .40, .84, .66, .14, lea, .05) for a in (-.43, .43)] + [box(a, 0, .22, .16, .85, .42, lea, .06) for a in (-1.0, 1.0)] + [box(a, b, 0, .04, .04, .22, black, .004) for a in (-.9, .9) for b in (-.32, .32)]; [setattr(q, 'location', q.location + Vector((2.35, 3.85, 0))) for q in o]
	art(1.75, 4.57, 1.45, .62, .84, black, [(-.05, .52, .25, (.07, .14, .17)), (.13, .40, .15, (.68, .34, .12))]); art(2.55, 4.57, 1.45, .62, .84, black, [(.06, .45, .27, (.62, .24, .10))], (.72, .70, .64)); art(3.35, 4.57, 1.45, .62, .84, black, [(0, .60, .18, (.80, .55, .24)), (0, .34, .22, (.12, .13, .14))])
	for x, z in ((-.35, 2.25), (.35, 2.02), (.98, 2.32)): cyl(x, 3.7, z + .1, .004, 3.4 - z, black); cyl(x, 3.7, z + .08, .022, .06, mat('brass', (.80, .55, .24), .25, 1)); ball(x, 3.7, z + .03, .055, mat('bulb', (1, .58, .24), glow=9)); lamp(x, 3.66, z + .02, 7, (1, .62, .30), .05)
	plant(-.10, 4.25, 1.95, 6, mat('potd', (.05, .06, .07), .5)); plant(-3.55, 3.9, 1.8, 9, None, 'bird'); area(-2.0, 4.5, 1.9, 3.1, 2.4, 150, (.86, .93, 1), (.8, 1.5, .4)); area(1.5, .2, 3, 4, 2, 95, (1, .88, .74), (1.5, 4.8, 1.2)); return 0.
def podcast():
	"""A small recording studio."""
	black, brass = mat('black', (.018, .018, .02), .35, .6), mat('brass', (.80, .55, .24), .25, 1); wal = mat('walnut', (.30, .16, .08), .4, kind='woodz', scale=2.8, second=(.15, .07, .035))
	room(7, 3.6, 2.9, mat('deep', (.030, .050, .070), .9), mat('dfloor', (.13, .075, .045), .3, kind='wood', scale=1.7, second=(.07, .038, .022), clear=.4), mat('ceil2', (.03, .035, .045), .9)); felt = [mat('felt%d' % i, c, .97, kind='n', scale=70, second=[k * .75 for k in c], bump=.15) for i, c in enumerate([(.055, .115, .135), (.08, .165, .185), (.035, .07, .095), (.42, .20, .07)])]
	random.seed(6)
	for r in range(7):
		for c in range(6):
			x, z = -1.52 + c * .50 + (r % 2) * .25, .32 + r * .43; k = 3 if (r, c) in ((2, 1), (4, 4), (5, 1)) else random.randrange(3); d = random.choice((.04, .06, .09)); o = cyl(x, 3.55 - d / 2, z - d / 2, .272, d, felt[k], rot=(math.pi / 2, 0, 0), sides=6); o.rotation_euler = (math.pi / 2, math.pi / 6, 0); b = o.modifiers.new('b', 'BEVEL'); b.width = .012; b.segments = 3
	slats(-3.5, -1.95, 3.52, 2.9, wal, black); slats(1.75, 3.5, 3.52, 2.9, wal, black); [box(x, 3.46, 0, .014, .014, 2.9, mat('led%d' % i, c, glow=11), 0) for i, (x, c) in enumerate(((-1.93, (1, .50, .20)), (1.73, (1, .50, .20))))]
	for z in (1.05, 1.60): box(2.65, 3.34, z, 1.3, .24, .035, wal, .005); box(2.65, 3.42, z - .012, 1.22, .01, .01, mat('ledw', (1, .64, .32), glow=12), 0)
	books(2.42, 3.34, 1.085, .55, 8, .25); vase(2.98, 3.33, 1.085, .08, .22, mat('cream', (.82, .76, .66), .6)); ball(2.28, 3.33, 1.735, .10, brass); books(2.85, 3.34, 1.635, .52, 11, .26); box(2.65, 3.25, 0, 1.5, .42, .66, wal, .01); desk_lamp(3.05, 3.2, .66, brass, 7)
	for x, y, z in ((-2.75, 2.75, 1.36),): cyl(x, y, 0, .15, .02, black); cyl(x, y, 0, .013, z + .1, black); cyl(x + .22, y - .02, z + .02, .010, .5, black, rot=(0, math.pi / 2.4, 0)); o = cyl(x + .46, y - .04, z - .13, .042, .17, mat('micb', (.05, .05, .055), .3, .8)); ball(x + .46, y - .04, z + .055, .046, mat('grille', (.45, .45, .47), .35, 1, kind='n', scale=160, second=(.05, .05, .05))); ring(x + .46, y - .04, z - .03, .075, .006, black)
	plant(-3.15, 3.15, 1.55, 3, mat('potd', (.05, .06, .07), .5)); area(-1.6, .5, 2.7, 1.6, 1.6, 88, (1, .80, .60), (.4, 3.6, 1.2)); area(2.8, .9, 2.4, 1.2, 1.6, 48, (.50, .62, 1), (0, 3.6, 1.3)); area(0, 3.2, 2.85, 2.8, .12, 16, (1, .74, .48), (0, 3.55, .4)); return 0.
def reception():
	"""The entrance of a company. The wall on the right stays free for its sign."""
	wal, black, brass = mat('walnut', (.26, .135, .065), .4, kind='woodz', scale=2.6, second=(.13, .06, .03), clear=.15), mat('black', (.018, .018, .02), .35, .6), mat('brass', (.80, .55, .24), .25, 1); stone = mat('trav', (.62, .56, .48), .45, kind='n', scale=1.1, second=(.47, .41, .34), bump=.03, clear=.2)
	room(9, 5, 3.3, stone, mat('terr', (.56, .53, .49), .12, kind='n', scale=9, second=(.47, .44, .40), clear=.5), mat('white2', (.80, .79, .77), .8)); [box(-4.5 + 1.5 * i, 4.985, 0, .008, .04, 3.3, mat('gap', (.10, .085, .07), .9), 0) for i in range(7)]; [box(0, 4.985, z, 9, .04, .008, mat('gap', (.10, .085, .07), .9), 0) for z in (1.1, 2.2)]
	box(2.15, 4.86, 1.30, 2.0, .10, 1.10, mat('panel', (.050, .055, .062), .55, .2), .008); hl = mat('halo', (1, .72, .44), glow=12); [box(2.15, 4.93, z, 1.92, .02, .015, hl, 0) for z in (1.32, 2.365)]; [box(2.15 + a, 4.93, 1.32, .015, .02, 1.05, hl, 0) for a in (-.96, .96)]
	slats(-4.5, -2.5, 4.9, 3.3, wal, black); box(1.95, 4.05, 0, 3.0, .62, .98, wal, .015); box(1.95, 4.0, .98, 3.16, .74, .05, mat('top', (.80, .78, .74), .2, kind='n', scale=2, second=(.70, .67, .62), clear=.5), .01); box(1.95, 3.735, .03, 2.96, .015, .015, hl, 0); [box(.55 + i * .1, 3.73, .06, .05, .02, .9, wal, .004) for i in range(29)]
	vase(3.05, 4.0, 1.03, .11, .27, mat('cream', (.82, .76, .66), .6), 7, 5); box(1.15, 4.0, 1.03, .36, .24, .015, mat('slate', (.05, .055, .06), .3), .004)
	armchair(-3.2, 3.75, .5, mat('boucle', (.72, .67, .59), .95, kind='n', scale=60, second=(.60, .55, .48), bump=.35), brass); armchair(-1.95, 4.15, -.15, mat('boucle', (.72, .67, .59), .95), brass); cyl(-2.55, 3.45, 0, .16, .02, brass); cyl(-2.55, 3.45, 0, .014, .45, brass); cyl(-2.55, 3.45, .45, .24, .02, stone); plant(-4.05, 4.35, 2.1, 7, mat('potd', (.05, .06, .07), .5), 'bird'); plant(4.05, 4.3, 1.9, 8, mat('potd', (.05, .06, .07), .5))
	for x in (-2.4, 0, 2.4): box(x, 2.8, 3.27, .07, 4.4, .04, mat('lit', (1, .90, .78), glow=8), .005)
	[area(x, 4.4, 3.1, .3, .2, 10, (1, .84, .64), (x, 4.86, 1.8)) for x in (1.6, 2.7)]
	area(0, .3, 3.0, 5, 2, 90, (1, .92, .82), (0, 5, 1)); area(-4.2, 2.4, 1.8, 1.5, 2.6, 70, (.84, .91, 1), (0, 4.6, 1)); return .05
def garden():
	"""A wall of living plants between concrete and oak."""
	oak, black = mat('oak', (.46, .29, .155), .4, kind='wood', scale=2.4, second=(.31, .185, .09), clear=.15), mat('black', (.018, .018, .02), .35, .6); conc = mat('conc', (.50, .49, .47), .8, kind='n', scale=1.6, second=(.41, .40, .385), bump=.08)
	room(8, 3.9, 3.0, conc, mat('floorw', (.47, .34, .22), .35, kind='wood', scale=1.7, second=(.36, .25, .155), clear=.25), mat('white2', (.80, .79, .77), .8)); W0, W1 = -2.35, 2.35; box((W0 + W1) / 2, 3.84, .42, W1 - W0, .12, 2.4, mat('soilw', (.012, .025, .010), 1), 0)
	for a in (W0 - .03, W1 + .03): box(a, 3.76, .39, .05, .30, 2.46, oak, .006)
	for z in (.36, 2.82): box(0, 3.76, z, W1 - W0 + .11, .30, .05, oak, .006)
	g = green_() + [mat('leafl', (.13, .26, .06), .36, kind='n', scale=5, second=(.08, .17, .04), clear=.25)]; random.seed(4); kinds = [(.20, .055, 1.3), (.14, .060, .8), (.30, .018, 1.7), (.17, .075, 1.0)]
	for i in range(3000):
		x, z = random.uniform(W0 + .03, W1 - .03), random.uniform(.44, 2.78); zone = math.sin(x * 1.9 + math.sin(z * 2.1) * 1.4) + math.sin(z * 2.7 + x * .8); k = 0 if zone > .8 else 1 if zone > .0 else 3 if zone > -.9 else 2; L, W, B = kinds[k]; c = (k + (random.random() < .25)) % 4
		leaf(blade(L, W, B, g[c], f'g{k}{c}'), (x, 3.77 - random.uniform(0, .07), z), random.uniform(.05, .85), -math.pi / 2 + random.uniform(-1.05, 1.05), random.uniform(.65, 1.15), random.uniform(-.5, .5))
	box(3.15, 3.55, .0, .9, .5, .46, oak, .012); vase(3.05, 3.55, .46, .11, .30, mat('cream', (.82, .76, .66), .6), 7, 8); armchair(-3.05, 3.15, .45, mat('sand', (.55, .44, .32), .95), black); [cyl(x, 3.0, 2.93, .05, .02, mat('spot', (1, .85, .66), glow=18)) for x in (-1.6, 0, 1.6)]; [area(x, 2.95, 2.9, .5, .2, 44, (1, .90, .76), (x, 3.85, 1.2)) for x in (-1.6, 0, 1.6)]
	area(-3.4, 1.2, 1.9, 1.6, 2.4, 66, (.88, .94, 1), (.4, 3.9, 1.2)); area(1.4, .3, 2.8, 3, 1.6, 34, (1, .92, .82), (.3, 3.9, 1)); return 0.

def slate():
	"""One dark wall of slate, a line of light and a single branch: nothing that distracts."""
	oak, black = mat('oak', (.40, .24, .125), .4, kind='woodx', scale=2.4, second=(.26, .15, .07), clear=.2), mat('black', (.018, .018, .02), .35, .6); st = mat('slatew', (.060, .068, .078), .62, kind='n', scale=1.7, second=(.032, .037, .044), bump=.22)
	room(8, 4, 3.0, mat('side', (.10, .11, .12), .85), mat('dfloor', (.17, .10, .06), .28, kind='wood', scale=1.7, second=(.10, .058, .032), clear=.5), mat('ceil3', (.12, .125, .13), .9), back=False)
	random.seed(3); [box(-4 + (i + .5) * 1.34, 4.06 - .012 * random.random(), z, 1.328, .10, h - .012, st, .004) for i in range(6) for z, h in ((0, 1.0), (1.0, 1.0), (2.0, 1.0))]
	box(0, 3.99, 2.93, 8, .06, .02, mat('led', (1, .70, .42), glow=16), 0); area(0, 3.86, 2.9, 7.6, .10, 46, (1, .72, .46), (0, 4.0, .6))
	box(1.7, 3.72, .34, 3.3, .44, .40, oak, .012); box(1.7, 3.80, .325, 3.1, .02, .012, mat('led', (1, .70, .42), glow=16), 0); vase(2.75, 3.70, .74, .15, .40, mat('cream', (.80, .75, .66), .65), 10, 6); vase(2.30, 3.66, .74, .085, .17, mat('clay', (.50, .25, .15), .75)); [box(.72, 3.70, .74 + i * .036, .32 - i * .025, .22, .034, mat('sb%d' % i, c, .7), .004) for i, c in enumerate([(.60, .55, .46), (.08, .12, .16), (.40, .14, .06)])]
	armchair(-2.45, 3.15, .4, mat('greyv', (.30, .31, .32), .95, kind='n', scale=60, second=(.23, .24, .25), bump=.3), black); area(-3.2, .8, 2.2, 1.4, 2, 84, (.74, .84, 1), (0, 4, 1.2)); area(1.5, .3, 2.8, 3, 1.4, 52, (1, .86, .72), (.5, 4, 1)); return 0.
def canvas(x, y, z, w, h, seed, ground, inks):
	"""A large painting: fields of colour with a hand in them."""
	random.seed(seed); box(x, y, z, w + .05, .05, h + .05, mat('float', (.05, .045, .04), .6), .003); box(x, y - .02, z + .025, w, .05, h, mat('ground%d' % seed, ground, .9, kind='n', scale=2.2, second=[k * .82 for k in ground], bump=.15), .002)
	for i, (a, b, u, v, c) in enumerate(inks):
		k = 22; pts = [(x + (a + u * math.cos(t) * (1 + .10 * math.sin(3 * t + seed + i))) * w, z + (b + v * math.sin(t) * (1 + .12 * math.cos(2 * t + i))) * h) for t in [2 * math.pi * j / k for j in range(k)]]
		pts = [(min(x + w * .47, max(x - w * .47, px)), min(z + h * .97, max(z + h * .05, pz))) for px, pz in pts]; flat(pts, mat('paint%d%d' % (seed, i), c, .75, kind='n', scale=7, second=[q * .7 for q in c], bump=.25), thick=.006, at=(0, y - .050 - i * .004, 0))
def gallery():
	"""White walls, large paintings, light from above."""
	white = mat('gal', (.80, .79, .77), .92); black = mat('black', (.018, .018, .02), .35, .6); room(11, 5.4, 3.7, white, mat('concl', (.42, .41, .395), .22, kind='n', scale=1.3, second=(.35, .34, .33), clear=.5), mat('white2', (.74, .73, .71), .9))
	canvas(-2.75, 5.32, .85, 2.5, 1.95, 1, (.78, .70, .56), [(-.12, .52, .28, .33, (.62, .16, .07)), (.22, .60, .17, .24, (.05, .10, .17)), (.10, .26, .30, .11, (.80, .52, .16))]); canvas(2.35, 5.32, .85, 2.9, 1.95, 2, (.07, .13, .20), [(.16, .56, .24, .34, (.83, .60, .30)), (-.22, .42, .20, .28, (.70, .74, .72)), (-.02, .24, .34, .08, (.55, .13, .07))])
	box(5.0, 3.0, 0, .12, 3.0, 3.7, white, 0)
	oak = mat('oak', (.42, .26, .135), .4, kind='woodx', scale=2.4, second=(.28, .165, .08), clear=.2); box(-.35, 4.0, .36, 1.7, .46, .09, oak, .01); [box(-.35 + a, 4.0, 0, .06, .42, .36, black, .004) for a in (-.7, .7)]
	box(4.05, 4.55, 0, .52, .52, 1.02, white, .006); ring(4.05, 4.55, 1.30, .19, .052, mat('bronze', (.50, .27, .10), .28, 1), (math.pi / 2, .5, .3)); cyl(4.05, 4.55, 1.02, .09, .05, black)
	box(0, 3.5, 3.55, 9.4, .035, .035, black, .003)
	for x in (-3.5, -2.75, -2.0, 1.4, 2.35, 3.3): cyl(x, 3.54, 3.34, .045, .17, black, rot=(-.5, 0, 0)); area(x, 3.6, 3.36, .12, .12, 27, (1, .88, .72), (x * .97, 5.35, 1.7))
	box(0, 2.6, 3.69, 5.4, 1.3, .02, mat('skyl', (.88, .94, 1), glow=3), 0); area(0, 2.6, 3.6, 5.2, 1.2, 120, (.90, .95, 1), (0, 3.6, 0)); area(-1, .2, 2.8, 4, 1.6, 40, (1, .94, .86), (0, 5, 1.2)); return .05
def news():
	"""A studio for the camera: a curved wall of light, a desk line, deep blue."""
	black = mat('blk', (.010, .012, .022), .5); room(12, 6.4, 4.2, black, mat('gloss', (.012, .018, .045), .08, clear=1.), black); cold, warm = mat('cold', (.16, .42, 1), glow=9), mat('warm2', (1, .42, .14), glow=9)
	scr = D.materials.new('screen'); n, l, add = nodes(scr); M = 'ShaderNodeMath'; c = n.new('ShaderNodeSeparateXYZ'); l.new(n.new('ShaderNodeTexCoord').outputs['Object'], c.inputs[0]); w = n.new('ShaderNodeTexNoise'); w.inputs['Scale'].default_value = .42; w.inputs['Detail'].default_value = 2; l.new(n.new('ShaderNodeNewGeometry').outputs['Position'], w.inputs['Vector'])
	r = n.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; cols = [(0, (.004, .012, .06)), (.44, (.006, .028, .16)), (.60, (.014, .085, .40)), (.76, (.10, .32, .85))]
	for i, (p, k) in enumerate(cols): q = e[i] if i < 2 else e.new(p); q.position = p; q.color = (*k, 1)
	l.new(w.outputs[0], r.inputs[0]); dots = add(M, 'MULTIPLY', add(M, 'GREATER_THAN', add(M, 'FRACT', add(M, 'MULTIPLY', c.outputs[0], 34.).outputs[0]).outputs[0], .10).outputs[0], add(M, 'GREATER_THAN', add(M, 'FRACT', add(M, 'MULTIPLY', c.outputs[2], 34.).outputs[0]).outputs[0], .10).outputs[0]); em = n.new('ShaderNodeEmission'); l.new(r.outputs[0], em.inputs[0]); l.new(add(M, 'ADD', add(M, 'MULTIPLY', dots.outputs[0], 1.0).outputs[0], .55).outputs[0], em.inputs[1]); l.new(em.outputs[0], n.new('ShaderNodeOutputMaterial').inputs[0])
	for i in range(-4, 5):
		a = i * .155; R = 7.4; x, y = R * math.sin(a), -1.4 + R * math.cos(a); box(x, y, .85, 1.10, .08, 2.55, scr, .004, (0, 0, -a)); box(x, y - .02, 3.43, 1.12, .06, .025, cold, 0, (0, 0, -a)); box(x, y - .02, .80, 1.12, .06, .025, warm if abs(i) < 2 else cold, 0, (0, 0, -a))
	for x, t in ((-3.75, -.35), (3.75, .35)): box(x, 4.35, 0, .16, .5, 3.5, mat('fin', (.05, .06, .10), .25, .6), .01, (0, 0, t)); box(x * .972, 4.12, .1, .022, .022, 3.3, warm, 0)
	for i in range(3): ring(0, 3.9, 3.72 + i * .10, 2.5 - i * .35, .018, cold if i % 2 else warm)
	box(0, 4.6, 0, 6.2, 1.2, .16, mat('deck2', (.02, .026, .06), .15, clear=1.), .02); box(0, 3.99, .13, 6.2, .02, .022, cold, 0)
	area(-3, 1.4, 3.4, 1.4, 1.4, 70, (.45, .62, 1), (-1, 5, 1)); area(3, 1.4, 3.4, 1.4, 1.4, 60, (1, .66, .44), (1, 5, 1)); return .10
def panelled():
	"""An old office with panelled walls, a green lamp and heavy books."""
	mah = mat('mah', (.20, .070, .032), .32, kind='woodz', scale=2.6, second=(.10, .032, .015), clear=.45); mahx = mat('mahx', (.20, .070, .032), .32, kind='woodx', scale=2.6, second=(.10, .032, .015), clear=.45); brass, black = mat('brass', (.80, .55, .24), .25, 1), mat('black', (.018, .018, .02), .35, .6)
	room(8, 4.1, 3.05, mah, mat('dfloor', (.15, .078, .042), .25, kind='wood', scale=1.7, second=(.085, .042, .022), clear=.5), mat('cream2', (.62, .57, .48), .85))
	for x in [-3.6 + i * 1.2 for i in range(7)]:
		if -.5 < x - 2.4 < .7: continue
		for z, h in ((.22, .66), (1.06, 1.52)):
			box(x, 4.06, z, 1.0, .05, h, mah, .012); box(x, 4.035, z + .09, .80, .05, h - .18, mah, .03)
	[box(0, 4.03, z, 8, .09, .055, mahx, .015) for z in (.93, 2.66)]; box(0, 4.0, 2.86, 8, .20, .19, mahx, .04); box(0, 4.04, 0, 8, .08, .17, mahx, .02)
	box(2.5, 3.92, 0, 2.05, .34, 2.72, mah, .01)
	for i in range(5): z = .30 + i * .47; box(2.5, 3.79, z, 1.86, .14, .41, mat('soot', (.02, .010, .006), .9), 0); books(2.5, 3.76, z, 1.80, 40 + i, .33); box(2.5, 3.72, z + .405, 1.86, .010, .010, mat('ledw', (1, .60, .28), glow=8), 0)
	art(-1.2, 3.985, 1.22, .92, 1.16, brass, [(-.05, .46, .26, (.10, .16, .13)), (.14, .60, .15, (.66, .42, .17)), (-.10, .30, .16, (.30, .10, .06))], (.52, .44, .32)); area(-1.2, 3.55, 2.62, .4, .1, 14, (1, .78, .50), (-1.2, 4.0, 1.6)); cyl(-1.2, 3.86, 2.50, .018, .42, brass, rot=(0, math.pi / 2, 0))
	box(-2.7, 3.55, 0, 1.5, .56, .78, mah, .015); gl = mat('banker', (.02, .30, .12), .15, glow=.9, clear=1.); cyl(-2.95, 3.5, .78, .085, .02, brass); cyl(-2.95, 3.5, .78, .010, .34, brass); o = cyl(-2.95, 3.44, 1.0, .075, .34, gl, rot=(0, math.pi / 2, 0)); lamp(-2.95, 3.40, 1.02, 8, (1, .76, .42), .06); [box(-2.35, 3.5, .78 + i * .045, .34 - i * .02, .24, .043, mat('lb%d' % i, c, .55), .005) for i, c in enumerate([(.24, .045, .03), (.04, .10, .07), (.30, .19, .08)])]
	armchair(-.05, 3.15, .15, mat('oxblood', (.20, .035, .025), .35, clear=.3), brass); plant(3.72, 3.2, 1.6, 4, mat('potb', (.09, .07, .05), .4, .5)); area(0, .4, 2.8, 4, 1.6, 74, (1, .82, .62), (0, 4, 1.2)); area(-3.6, 1.2, 2, 1.2, 2, 34, (.78, .86, 1), (0, 4, 1.2)); return 0.
def clinic():
	"""A bright practice: white, light wood and a calm green."""
	white, oak = mat('cw', (.80, .81, .80), .55, clear=.1), mat('oakl', (.58, .41, .24), .4, kind='woodz', scale=2.4, second=(.45, .30, .165), clear=.15); black, sage = mat('steel2', (.55, .57, .58), .3, .9), mat('sage', (.36, .47, .41), .85)
	room(8, 4.2, 2.9, white, mat('floorc', (.56, .53, .48), .3, kind='n', scale=7, second=(.51, .48, .43), clear=.3), mat('white2', (.80, .80, .79), .85)); box(-1.35, 4.17, 0, 5.3, .04, 2.9, sage, 0)
	slats(-1.0, 1.28, 4.13, 2.9, oak, mat('oakdk', (.22, .14, .075), .8)); box(1.31, 4.10, 0, .016, .016, 2.9, mat('ledn', (1, .90, .76), glow=9), 0)
	box(2.65, 3.95, 0, 2.4, .46, .86, white, .008); box(2.65, 3.93, .86, 2.44, .52, .035, oak, .006); [box(2.65 + a, 3.712, .06, .012, .008, .76, black, 0) for a in (-.6, 0, .6)]
	box(2.65, 4.05, 1.52, 2.4, .30, .90, mat('cabin', (.70, .72, .72), .5), .006); box(2.65, 3.90, 1.55, 2.32, .02, .84, mat('soft', (.93, .97, 1), glow=.35), 0)
	for z in (1.55, 1.98): box(2.65, 3.86, z, 2.34, .16, .02, white, 0); [cyl(1.62 + i * .16, 3.84, z + .02, .042, random.Random(i + int(z * 9)).uniform(.13, .24), mat('jar%d' % (i % 4), [(.80, .83, .84), (.46, .60, .54), (.88, .87, .82), (.62, .44, .27)][i % 4], .25, clear=.6)) for i in range(13)]
	vase(3.25, 3.9, .895, .10, .24, mat('cream', (.84, .80, .72), .6), 7, 3); art(-2.35, 4.13, 1.28, .70, .92, oak, [(0, .52, .27, (.27, .42, .36)), (.12, .38, .14, (.80, .62, .42))], (.84, .83, .79)); armchair(-2.1, 3.35, .3, mat('linen', (.70, .68, .63), .95, kind='n', scale=60, second=(.60, .58, .53), bump=.3), oak); plant(-3.35, 3.55, 1.95, 7, mat('potw', (.78, .77, .74), .7)); cyl(-1.25, 3.45, 0, .16, .02, oak); cyl(-1.25, 3.45, 0, .016, .46, oak); cyl(-1.25, 3.45, .46, .23, .02, oak)
	for x in (-2, .4, 2.8): box(x, 2.9, 2.88, .9, .9, .02, mat('panelL', (.95, .98, 1), glow=3.2), .005); area(x, 2.9, 2.84, .85, .85, 34, (.95, .98, 1), (x, 3.4, 0))
	area(-3.4, .8, 1.9, 1.6, 2.4, 60, (.88, .95, 1), (0, 4, 1.2)); area(1.2, .3, 2.6, 3, 1.4, 30, (1, .95, .88), (.3, 4, 1)); return 0.
def alps():
	"""An office in the mountains, snow on the peaks and wood all around."""
	pine = mat('pine', (.44, .25, .115), .45, kind='wood', scale=2.0, second=(.30, .155, .065), clear=.12); pinez = mat('pinez', (.44, .25, .115), .45, kind='woodz', scale=2.0, second=(.30, .155, .065), clear=.12); black = mat('black', (.018, .018, .02), .35, .6)
	shell(8, 5.2, 3.0, pinez, mat('dfloor', (.24, .14, .075), .3, kind='wood', scale=1.7, second=(.155, .085, .042), clear=.35), pine); sky(330, False); from mathutils import noise as N
	def high(x, y):
		v, a, f = 0., 1., 1.
		for i in range(7): v += a * (1 - abs(N.noise(Vector((x * .0088 * f + 7.3, y * .0088 * f + 2.1, i * 3.7))) * 2)) ** 2; a *= .47; f *= 2.05
		return v
	k, W0, D0 = 420, 300., 230.; v = [((i / k - .5) * W0, 45 + j / k * D0, 0) for j in range(k + 1) for i in range(k + 1)]; v = [(x, y, -46 + 44 * high(x, y) * min(1, ((y - 45) / 105) ** 1.15) * (1 - .20 * math.exp(-((x - 8) / 38) ** 2))) for x, y, _ in v]
	f = [(j * (k + 1) + i, j * (k + 1) + i + 1, (j + 1) * (k + 1) + i + 1, (j + 1) * (k + 1) + i) for j in range(k) for i in range(k)]; me = D.meshes.new('alps'); me.from_pydata(v, [], f); me.shade_smooth(); o = D.objects.new('alps', me); S().collection.objects.link(o)
	m = D.materials.new('alps'); n, l, add = nodes(m); M = 'ShaderNodeMath'; g = n.new('ShaderNodeNewGeometry'); a = n.new('ShaderNodeSeparateXYZ'); l.new(g.outputs['Normal'], a.inputs[0]); q = n.new('ShaderNodeSeparateXYZ'); l.new(g.outputs['Position'], q.inputs[0]); t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = .09; t.inputs['Detail'].default_value = 9; l.new(g.outputs['Position'], t.inputs['Vector'])
	flatn = add(M, 'ADD', a.outputs[2], add(M, 'MULTIPLY', t.outputs[0], .55).outputs[0]).outputs[0]; hi = add(M, 'ADD', add(M, 'MULTIPLY', add(M, 'ADD', q.outputs[2], 9.).outputs[0], .034).outputs[0], flatn).outputs[0]; r = n.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; cols = [(0, (.020, .045, .025)), (.30, (.035, .075, .035)), (.36, (.16, .16, .17)), (.455, (.24, .25, .28)), (.485, (.90, .93, .99))]
	for i, (p, c) in enumerate(cols): z = e[i] if i < 2 else e.new(p); z.position = p; z.color = (*c, 1)
	l.new(add(M, 'DIVIDE', hi, 2.1).outputs[0], r.inputs[0]); b = n.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value = .85; l.new(r.outputs[0], b.inputs['Base Color']); em = n.new('ShaderNodeEmission'); em.inputs[0].default_value = (.52, .70, .95, 1); em.inputs[1].default_value = 1.25; mx = n.new('ShaderNodeMixShader'); far = add(M, 'MULTIPLY', add(M, 'SUBTRACT', q.outputs[1], 60.).outputs[0], .0013); far.use_clamp = True; l.new(far.outputs[0], mx.inputs[0]); l.new(b.outputs[0], mx.inputs[1]); l.new(em.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], n.new('ShaderNodeOutputMaterial').inputs[0]); me.materials.append(m)
	x = D.lights.new('sun', 'SUN'); x.energy = 6.5; x.angle = .01; x.color = (1, .88, .72); o = D.objects.new('sun', x); o.rotation_euler = (.5, 1.0, .2); S().collection.objects.link(o)
	pane(5.22, 8, 3.0); [box(a, 5.2, 0, .11, .14, 3.0, pinez, .01) for a in (-3.95, -1.35, 1.35, 3.95)]; [box(0, 5.2, z, 8, .14, .12, pine, .01) for z in (0, 2.88)]; [box(a, 2.9, 2.74, .20, 5, .24, pine, .02) for a in (-2.7, 0, 2.7)]
	box(2.45, 4.45, .71, 2.2, .82, .06, pine, .015); [box(2.45 + a, 4.45, 0, .07, .7, .71, black, .006) for a in (-.95, .95)]; desk_lamp(3.2, 4.5, .77, black, 9); books(1.85, 4.5, .77, .26, 4, .23); vase(2.5, 4.5, .77, .075, .19, mat('cream', (.82, .76, .66), .6), 6, 4)
	armchair(-2.75, 4.0, .5, mat('wool', (.58, .54, .47), .97, kind='n', scale=60, second=(.47, .43, .37), bump=.45), pinez); cyl(-3.45, 4.35, 0, .20, .42, pinez, sides=24); plant(3.6, 4.9, 1.45, 5, mat('potd', (.05, .06, .07), .5)); area(0, .3, 2.5, 4, 1.6, 150, (1, .88, .74), (0, 5, .9)); area(0, 5.0, 1.8, 7, 2.4, 110, (.80, .90, 1), (0, 1, .3))
	for o in D.objects:
		if o.type == 'LIGHT' and o.data.type == 'AREA': o.visible_glossy = False
	return .05

SCENES = dict(slate=slate, gallery=gallery, news=news, panelled=panelled, clinic=clinic, alps=alps, office=office, evening=evening, plaster=plaster, bookwall=bookwall, brick=brick, podcast=podcast, reception=reception, garden=garden, meeting=meeting, lounge=lounge, stage=stage, hall=hall, chamber=chamber)
# steps back from the wall, and how soft everything behind the person is
BACK = dict(slate=(.9, 1.4), gallery=(.9, 1.5), news=(.3, 1.2), panelled=(.9, 1.3), clinic=(.8, 1.4), alps=(.7, 1.3), evening=(.7, .9), plaster=(1.0, 1.4), bookwall=(.6, 1.2), brick=(.8, 1.4), podcast=(1.0, 1.4), reception=(.5, 1.5), garden=(.7, 1.3), office=(0, 1.3))
p = bpy.context.preferences.addons['cycles'].preferences
try: p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]
except TypeError: pass
for name in want or SCENES:
	bpy.ops.wm.read_factory_settings(use_empty=True); s = S(); s.render.engine = 'CYCLES'; s.cycles.device = 'GPU'; s.cycles.samples = int(samples); s.cycles.use_denoising = True; s.cycles.max_bounces = 7; s.cycles.sample_clamp_indirect = 6; s.cycles.caustics_reflective = False
	s.world = D.worlds.new('w'); s.world.use_nodes = True; next(n for n in s.world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.02, .022, .03, 1)
	lift = SCENES[name](); c = D.cameras.new('c'); o = D.objects.new('c', c); s.collection.objects.link(o); s.camera = o; away, stop = BACK.get(name, (0, 1.6)); o.location = (0, -away, 1.42 + lift); o.rotation_euler = (math.pi / 2 - .01, 0, 0); c.lens = 27; c.dof.use_dof = True; c.dof.focus_distance = 2.6; c.dof.aperture_fstop = stop
	small = int(samples) < 40; s.render.resolution_x, s.render.resolution_y = (800, 450) if small else (1280, 720); s.view_settings.view_transform = 'AgX'; s.view_settings.look = next((l for l in ('AgX - Medium High Contrast', 'Medium High Contrast') if l in [i.identifier for i in s.view_settings.bl_rna.properties['look'].enum_items]), s.view_settings.look)
	s.render.image_settings.file_format = 'JPEG'; s.render.image_settings.quality = 84; s.render.filepath = f'{out}/{name}.jpg'; bpy.ops.render.render(write_still=True); print('DONE', name)
