"""The parchment roll of the herald's scroll. Blender -b -P scroll.py -- <out dir> <samples> <width>"""
import bpy, math, sys, random
out, samples, width = sys.argv[sys.argv.index('--') + 1:][:3]
bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; random.seed(7)
def mat(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = next(n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'); build(t, b); return m
def noise(t, scale, detail=8, stretch=(1, 1, 1)):
    c, p, n = t.nodes.new('ShaderNodeTexCoord'), t.nodes.new('ShaderNodeMapping'), t.nodes.new('ShaderNodeTexNoise')
    p.inputs['Scale'].default_value = stretch; n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
    t.links.new(c.outputs['Object'], p.inputs['Vector']); t.links.new(p.outputs['Vector'], n.inputs['Vector']); return n.outputs['Fac'] if 'Fac' in n.outputs else n.outputs[0]
def ramp(t, fac, stops):
    r = t.nodes.new('ShaderNodeValToRGB'); e = r.color_ramp.elements
    while len(e) < len(stops): e.new(.5)
    for x, (p, c) in zip(e, stops): x.position = p; x.color = (*c, 1)
    t.links.new(fac, r.inputs[0]); return r.outputs[0]
def bump(t, b, fac, k):
    n = t.nodes.new('ShaderNodeBump'); n.inputs['Strength'].default_value = k; n.inputs['Distance'].default_value = .02; t.links.new(fac, n.inputs['Height']); t.links.new(n.outputs[0], b.inputs['Normal'])
def vellum(t, b):
    f = noise(t, 2.2, 10, (.5, 3, 3)); t.links.new(ramp(t, f, [(.28, (.40, .23, .09)), (.5, (.74, .55, .31)), (.72, (.88, .73, .49))]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .72; bump(t, b, noise(t, 14, 12, (.4, 3, 3)), .35)
def walnut(t, b):
    f = noise(t, 3, 12, (1.2, 9, 9)); t.links.new(ramp(t, f, [(.3, (.030, .011, .004)), (.55, (.13, .050, .017)), (.8, (.26, .11, .040))]), b.inputs['Base Color']); b.inputs['Roughness'].default_value = .27; bump(t, b, f, .12)
def brass(t, b):
    b.inputs['Base Color'].default_value = (.86, .56, .20, 1); b.inputs['Metallic'].default_value = 1; f = noise(t, 9); t.links.new(ramp(t, f, [(.3, (.16, .16, .16)), (.7, (.38, .38, .38))]), b.inputs['Roughness'])
V, W, B = mat('vellum', vellum), mat('walnut', walnut), mat('brass', brass)
def turned(profile, m, name):
    """profile: (x, radius) along the rod"""
    v, f, n = [], [], 96
    for x, r in profile:
        for i in range(n): a = i / n * math.tau; v.append((x, math.cos(a) * r, math.sin(a) * r))
    for j in range(len(profile) - 1):
        for i in range(n): f.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.materials.append(m); o = bpy.data.objects.new(name, me); s.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    me.update(); bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); o.select_set(False); return o
L = 5.0
# the roll: many turns of skin whose edges do not lie exactly on each other
for k in range(9):
    r = .30 + k * .012; e = L - random.uniform(0, .05) - (0 if k == 8 else .02); prof = [(-e, r - .010), (-e, r)] + [(-e + 2 * e * i / 160, r + .004 * math.sin(i * .21 + k) + .003 * math.sin(i * .77)) for i in range(1, 160)] + [(e, r), (e, r - .010)]
    turned(prof, V, f'turn{k}')
def knob(x0, d):
    p = [(0, .13), (.10, .13), (.12, .24), (.17, .27), (.22, .24), (.25, .15), (.32, .12), (.40, .17), (.52, .235), (.62, .235), (.72, .17), (.78, .11), (.80, .12)]
    fine = []
    for (a, ra), (c, rc) in zip(p, p[1:]):
        for i in range(8): u = i / 8; w = u * u * (3 - 2 * u); fine.append((a + (c - a) * u, ra + (rc - ra) * w))
    turned([(x0 + d * x, r) for x, r in fine + [p[-1]]], W, 'knob')
    turned([(x0 + d * x, r) for x, r in [(-.02, .02), (-.02, .335), (0, .35), (.045, .35), (.065, .335), (.065, .1)]], B, 'plate')
    turned([(x0 + d * (.78 + .10 * math.sin(i / 16 * math.pi / 2)), .115 * math.cos(i / 16 * math.pi / 2) + .0005) for i in range(17)], B, 'cap')
knob(L, 1); knob(-L, -1)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); s.collection.objects.link(cam); s.camera = cam; cam.location = (0, -12, .0); cam.rotation_euler = (math.pi / 2, 0, 0); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 12.1
def area(loc, rot, size, power, col):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = power; l.size = size; l.color = col; l.shape = 'RECTANGLE'; l.size_y = 1.2; o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = rot; s.collection.objects.link(o)
area((-2, -5, 6), (math.radians(40), 0, math.radians(-8)), 9, 620, (1, .86, .66)); area((4, -7, .5), (math.radians(86), 0, math.radians(28)), 5, 130, (.72, .80, 1)); area((0, -4, -5), (math.radians(140), 0, 0), 9, 90, (1, .55, .25))
w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.10, .075, .06, 1)
s.render.engine = 'CYCLES'; s.cycles.samples = int(samples); s.cycles.use_denoising = True; s.render.film_transparent = True; s.render.resolution_x = int(width); s.render.resolution_y = round(int(width) * .0675); s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'
try:
    c = bpy.context.preferences.addons['cycles'].preferences; c.compute_device_type = 'METAL'; c.get_devices(); [setattr(d, 'use', True) for d in c.devices]; s.cycles.device = 'GPU'
except Exception as e: print('CPU', e)
s.view_settings.view_transform = next((x for x in ('AgX', 'Filmic', 'Standard') if x in [i.identifier for i in s.view_settings.bl_rna.properties['view_transform'].enum_items]), s.view_settings.view_transform)
s.render.filepath = out + '/roll.png'; bpy.ops.render.render(write_still=True); print('DONE')
