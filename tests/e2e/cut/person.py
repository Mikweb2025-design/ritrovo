"""Renders the people of cut.mjs with their exact outline: blender -b --factory-startup -P person.py -- <dir> [samples]"""
import bpy, math, sys
import numpy as np
from mathutils import Vector, noise
out, samples = sys.argv[sys.argv.index('--') + 1], int((sys.argv[sys.argv.index('--') + 2:] or ['96'])[0])
S = bpy.context.scene
def clear():
	bpy.ops.wm.read_factory_settings(use_empty=True)
	global S; S = bpy.context.scene
	S.render.engine = 'CYCLES'; S.cycles.samples = samples; S.cycles.use_denoising = False; S.render.film_transparent = True
	try:
		p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices()
		for d in p.devices: d.use = d.type == 'METAL'
		S.cycles.device = 'GPU'
	except Exception as e: print('no gpu', e)
	S.view_settings.view_transform = 'Standard'
	w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; b = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); b.inputs[0].default_value = (.75, .82, 1, 1); b.inputs[1].default_value = .38
def mat(name, color, rough=.6, sss=0, noise_=0, scale=40, bump=0, metal=0):
	m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED')
	b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
	if sss: b.inputs['Subsurface Weight'].default_value = sss; b.inputs['Subsurface Radius'].default_value = (.03, .012, .006); b.inputs['Subsurface Scale'].default_value = 1
	if noise_ or bump:
		n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = 6; c = t.nodes.new('ShaderNodeTexCoord'); t.links.new(c.outputs['Object'], n.inputs['Vector'])
		if noise_:
			r = t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .7
			r.color_ramp.elements[0].color = (*[v * (1 - noise_) for v in color], 1); r.color_ramp.elements[1].color = (*[min(1, v * (1 + noise_)) for v in color], 1); t.links.new(n.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Base Color'])
		if bump: u = t.nodes.new('ShaderNodeBump'); u.inputs['Strength'].default_value = bump; u.inputs['Distance'].default_value = .01; t.links.new(n.outputs[0], u.inputs['Height']); t.links.new(u.outputs[0], b.inputs['Normal'])
	return m
def ball(at, size, rot=(0, 0, 0)):
	bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=32, location=at, rotation=rot); o = bpy.context.object; o.scale = size; return o
def limb(a, b, r1, r2):
	a, b = Vector(a), Vector(b); d = b - a; bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=r1, radius2=r2, depth=d.length, location=(a + b) / 2); o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y')
	return [o, ball(a, (r1,) * 3), ball(b, (r2,) * 3)]
def melt(parts, m, voxel=.012, smooth=14):
	bpy.ops.object.select_all(action='DESELECT')
	for p in parts: p.select_set(True)
	bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.join(); o = bpy.context.object
	r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.use_smooth_shade = True
	s = o.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = smooth
	o.data.materials.clear(); o.data.materials.append(m); return o
def one(o, m): o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def head(skin, lips, brow):
	melt([ball((0, 0, .06), (.74, .86, .84)), ball((0, -.18, -.34), (.56, .62, .56)), ball((0, -.44, -.70), (.25, .22, .17)), ball((-.34, -.38, -.22), (.23, .26, .26)), ball((.34, -.38, -.22), (.23, .26, .26)),
		ball((0, -.72, .16), (.42, .14, .12)), ball((0, -.86, -.06), (.075, .12, .24), (.25, 0, 0)), ball((0, -.95, -.20), (.10, .10, .08)), ball((-.09, -.86, -.22), (.07, .07, .05)), ball((.09, -.86, -.22), (.07, .07, .05)),
		*[p for s in (-1, 1) for p in (ball((s * .76, .02, -.08), (.05, .13, .21), (0, s * .2, s * -.4)), ball((s * .73, .0, -.24), (.05, .08, .09)))],
		*limb((0, .05, -.55), (0, .16, -1.35), .37, .42)], skin, .014, 9)
	white, iris, pupil = mat('w', (.80, .78, .75), .15), mat('i', (.10, .055, .025), .1), mat('p', (.005,) * 3, .05)
	for s in (-1, 1):
		one(ball((s * .27, -.70, .04), (.125, .10, .062)), white); one(ball((s * .27, -.775, .035), (.052, .03, .052)), iris); one(ball((s * .27, -.798, .035), (.024, .012, .024)), pupil)
		one(ball((s * .27, -.715, .098), (.155, .10, .030), (0, s * .10, 0)), skin); one(ball((s * .28, -.79, .235), (.165, .045, .026), (0, s * .14, s * .22)), brow)
	one(ball((0, -.80, -.415), (.165, .075, .032)), lips); one(ball((0, -.79, -.468), (.135, .080, .040)), lips); one(ball((0, -.862, -.440), (.15, .012, .007)), pupil)
def strands(n, long, color, seed, curl=.05, stray=.03):
	g = np.random.default_rng(seed); pts, k = [], 22
	while len(pts) < n:
		u = Vector(g.normal(size=3)).normalized()
		if u.z < -.25 or (u.y < -.42 and u.z < .62 + .5 * abs(u.x)): continue
		p = Vector((u.x * .75, u.y * .87, .06 + u.z * .85)); wild = g.random() < stray; ln = long * (.75 + .4 * g.random()); side = 1 if u.x >= 0 else -1; q = [p.copy()]; seedv = Vector(g.normal(size=3)) * 7
		d = (u + Vector((side * .3, .1, .35 if long > .6 else .1))).normalized(); step = ln / k; wind = Vector(g.normal(size=3)) * (.26 if wild else .07)
		for i in range(k):
			t = i / k; d = (d + Vector((0, .02, -.34 if long > .6 else -.10)) * (.8 if wild else 1) + noise.noise_vector(p * 2.2 + (seedv if wild else Vector((0, 0, 0)))) * (.30 if wild else curl * 2) + wind * .12).normalized(); p = p + d * step
			e = Vector((p.x / .80, p.y / .92, (p.z - .06) / .90)); L = e.length
			if L < 1.0 + .10 * t and p.z > -.75: e = e / L * (1.0 + .10 * t); p = Vector((e.x * .80, e.y * .92, e.z * .90 + .06))
			if p.y < -.35 and abs(p.x) < .62 and p.z < .45: p.x = side * .62
			q.append(p.copy())
		pts.append(q)
	c = bpy.data.hair_curves.new('hair'); c.add_curves([k + 1] * n); a = np.array([[tuple(v) for v in q] for q in pts], dtype=np.float32).reshape(-1); c.attributes['position'].data.foreach_set('vector', a)
	r = c.attributes.get('radius') or c.attributes.new('radius', 'FLOAT', 'POINT'); r.data.foreach_set('value', np.tile(np.linspace(.0030, .0007, k + 1, dtype=np.float32), n))
	m = bpy.data.materials.new('hair'); m.use_nodes = True; t = m.node_tree; b = next(x for x in t.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = .38; b.inputs['Specular IOR Level'].default_value = .7
	o = bpy.data.objects.new('hair', c); c.materials.append(m); S.collection.objects.link(o)
def lamp(at, size, power, color, aim=(0, 0, -.4)):
	l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; l.color = color; o = bpy.data.objects.new('l', l); o.location = at; o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)
def shoot(name, w, h, at, aim, lens):
	c = bpy.data.cameras.new('c'); c.lens = lens; o = bpy.data.objects.new('c', c); o.location = at; o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o); S.camera = o
	S.render.resolution_x, S.render.resolution_y = w, h; S.render.filepath = f'{out}/{name}.png'; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; bpy.ops.render.render(write_still=True)
def body(cloth, wide=1.0):
	parts = [ball((0, .22, -2.75), (1.05 * wide, .62, 1.35)), *limb((0, .2, -1.22), (0, .2, -1.6), .40, .66)]
	for s in (-1, 1): parts += limb((s * .25, .2, -1.30), (s * 1.12 * wide, .2, -1.78), .30, .36) + limb((s * 1.12 * wide, .2, -1.80), (s * 1.42 * wide, .05, -3.1), .36, .30)
	o = melt(parts, cloth, .03, 10); t = bpy.data.textures.new('folds', 'CLOUDS'); t.noise_scale = .55; d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = .11; d.texture_coords = 'GLOBAL'; return o
def light(): lamp((-3.2, -4, 2.6), 2.2, 330, (1, .93, .84)); lamp((3.6, -3, .6), 2.6, 120, (.80, .88, 1)); lamp((1.6, 3.4, 2.6), 1.4, 170, (1, .95, .9))
CAM = dict(at=(0, -7.6, -.30), aim=(0, 0, -.72), lens=53)
# Long loose hair, a sweater, a headset, the back of an office chair
clear(); light(); skin = mat('skin', (.62, .37, .26), .46, .25, .07, 9, .12); hair = (.045, .020, .010)
head(skin, mat('lips', (.50, .16, .14), .35), mat('brow', hair, .7)); strands(42000, 1.55, hair, 3); body(mat('knit', (.33, .30, .27), .9, 0, .18, 60, .5))
shoot('anna', 1120, 900, **CAM)
# Short hair, big headphones, a dark hoodie, the same dark in many rooms
clear(); light(); skin = mat('skin', (.40, .215, .135), .44, .2, .08, 9, .12); hair = (.012, .009, .008)
head(skin, mat('lips', (.30, .11, .09), .4), mat('brow', hair, .7)); strands(24000, .17, hair, 5, .12, .10); dark = mat('hood', (.028, .031, .038), .85, 0, .25, 50, .4); body(dark, 1.12)
bpy.ops.mesh.primitive_torus_add(major_radius=.62, minor_radius=.20, location=(0, .28, -1.18), rotation=(.35, 0, 0)); one(bpy.context.object, dark)
shell, pad = mat('shell', (.05, .05, .055), .3, metal=.3), mat('pad', (.02, .02, .02), .8)
bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=.055, location=(0, .04, .02), rotation=(math.pi / 2, 0, 0)); o = one(bpy.context.object, shell); o.scale = (.97, 1.04, 1.0)
cut = ball((0, 0, -1.6), (2, 2, 1.45)); cut.hide_render = True; x = o.modifiers.new('b', 'BOOLEAN'); x.object = cut; x.operation = 'DIFFERENCE'
for s in (-1, 1): one(ball((s * .97, .02, -.10), (.13, .27, .32)), shell); one(ball((s * .85, .02, -.10), (.10, .25, .30)), pad)
shoot('marco', 1120, 900, **CAM)
# An open hand and forearm
clear(); light(); skin = mat('skin', (.62, .37, .26), .46, .25, .07, 9, .12)
F = [((-.30, 0, .30), (-.44, -.03, .72), (-.50, -.05, 1.0), .088), ((-.10, 0, .36), (-.14, -.03, .86), (-.16, -.05, 1.20), .092), ((.10, 0, .34), (.15, -.03, .80), (.18, -.05, 1.10), .088), ((.28, 0, .26), (.40, -.03, .62), (.47, -.05, .86), .076), ((-.30, -.05, -.18), (-.62, -.12, .10), (-.80, -.14, .36), .105)]
melt([ball((0, 0, .06), (.38, .15, .40)), *[p for a, b, c, r in F for p in limb(a, b, r, r * .93) + limb(b, c, r * .93, r * .78)], *limb((0, 0, -.2), (.05, .05, -.9), .24, .23)], skin, .012, 6)
melt(limb((.04, .05, -.75), (.12, .1, -2.4), .33, .42), mat('knit', (.33, .30, .27), .9, 0, .18, 60, .5), .02, 4)
shoot('hand', 420, 640, (0, -7.6, 0), (0, 0, -.25), 78)
