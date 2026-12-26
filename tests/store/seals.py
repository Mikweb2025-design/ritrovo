"""The seals of the chat: wax with a sign pressed into it.
python3 tests/store/seals.py masks <dir>   draws the signs with a browser (needs playwright for node, see seals.mjs)
blender -b --factory-startup -P tests/store/seals.py -- <dir> <samples> [name ...]"""
import bpy, math, os, random, sys
import numpy as np
D = bpy.data; dir_, samples, *only = sys.argv[sys.argv.index('--') + 1:]
WAX = {'agreed': (.42, .012, .022), 'done': (.012, .16, .055), 'thanks': (.62, .035, .11), 'great': (.60, .27, .025), 'star': (.62, .30, .04), 'cheers': (.50, .16, .012),
	'moment': (.022, .075, .30), 'coming': (.20, .062, .018), 'question': (.15, .03, .33), 'against': (.022, .024, .040), 'morning': (.72, .22, .025), 'night': (.016, .026, .15)}
R = 512
def blur(a, r):
	k = np.exp(-np.linspace(-2.4, 2.4, 2 * r + 1) ** 2); k /= k.sum()
	return np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, 'valid'), 1, np.apply_along_axis(lambda v: np.convolve(np.pad(v, r, mode='edge'), k, 'valid'), 0, a))
def height(name, n):
	im = D.images.load(os.path.join(dir_, name + '.png')); im.scale(R, R); m = np.array(im.pixels[:]).reshape(R, R, 4)[:, :, 0]
	rnd = np.random.default_rng(n + 5); y, x = np.mgrid[0:R, 0:R] / (R - 1) * 2.3 - 1.15; d = np.hypot(x, y); a = np.arctan2(y, x)
	edge = .93 + sum(rnd.uniform(.008, .034) / (k ** .35) * np.sin(k * a + rnd.uniform(0, 6.3)) for k in (2, 3, 4, 5, 7, 9))
	e = np.clip((edge - d) / .17, 0, 1); body = .17 * np.sqrt(1 - (1 - e) ** 2)                      # a drop of wax, round at its edge
	lip = .055 * np.exp(-((d - .745) / .060) ** 2) * (1 + .22 * np.sin(3 * a + n) + .12 * np.sin(7 * a - n)) # what the stamp pushed aside
	inside = 1 / (1 + np.exp((d - .690) / .008)); h = body + lip * (e > 0) - .070 * inside
	ring = np.exp(-((d - .635) / .012) ** 2) + .8 * np.exp(-((d - .600) / .007) ** 2)
	beads = sum(np.clip(1 - np.hypot(x - .665 * math.cos(q), y - .665 * math.sin(q)) / .018, 0, 1) ** .5 for q in np.linspace(0, 2 * math.pi, 61)[:-1])
	slow = blur(np.pad(rnd.random((R // 32, R // 32)), 0).repeat(32, 0).repeat(32, 1), 24) - .5
	h += .020 * ring + .014 * beads * 0 + .062 * blur(m, 3) * inside + .018 * blur(m, 9) * inside + slow * .022 * (e > 0)
	return x, y, blur(h, 2), e
def wax(c):
	m = D.materials.new('wax'); m.use_nodes = True; b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'); i = b.inputs
	i['Base Color'].default_value = (*c, 1); i['Roughness'].default_value = .30; i['Subsurface Weight'].default_value = .28; i['Subsurface Radius'].default_value = (.10, .035, .025); i['Coat Weight'].default_value = .45; i['Coat Roughness'].default_value = .16
	t = m.node_tree; no = t.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = 26; bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = .10; bu.inputs['Distance'].default_value = .02
	t.links.new(no.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], i['Normal']); return m
def lamp(at, power, size, color):
	l = D.lights.new('l', 'AREA'); l.energy = power; l.size = size; l.color = color; o = D.objects.new('l', l); bpy.context.scene.collection.objects.link(o); o.location = at
	o.rotation_euler = (-o.location).to_track_quat('-Z', 'Y').to_euler()
for n, name in enumerate(WAX):
	if only and name not in only: continue
	bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; x, y, h, e = height(name, n)
	keep = e > 0; idx = -np.ones((R, R), int); idx[keep] = np.arange(keep.sum()); v = np.stack([x[keep], y[keep], h[keep]], 1)
	a, b, c, d = idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]; q = (a >= 0) & (b >= 0) & (c >= 0) & (d >= 0); f = np.stack([a[q], b[q], c[q], d[q]], 1)
	me = D.meshes.new('w'); me.from_pydata(v.tolist(), [], f.tolist()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.append(wax(WAX[name])); o = D.objects.new('w', me); s.collection.objects.link(o)
	lamp((-1.9, 2.3, 2.3), 105, .9, (1, .93, .82)); lamp((2.4, .4, 1.3), 34, 1.2, (.72, .82, 1)); lamp((.2, -2.6, 1.6), 26, 1.6, (1, .80, .62)); lamp((0, 0, 5), 34, 4, (1, 1, 1))
	w = D.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.30, .32, .42, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
	cam = D.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.14; co = D.objects.new('c', cam); co.location = (0, 0, 6); s.collection.objects.link(co); s.camera = co
	s.render.engine = 'CYCLES'; s.cycles.samples = int(samples); s.cycles.use_denoising = True; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = 384; s.view_settings.view_transform = 'Standard'
	try:
		p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(z, 'use', True) for z in p.devices]; s.cycles.device = 'GPU'
	except Exception: pass
	s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = os.path.join(dir_, 'out-' + name + '.png'); bpy.ops.render.render(write_still=True); print('DONE', name)
