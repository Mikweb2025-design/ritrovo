"""The well, seen from above at night. blender -b --factory-startup -P tests/store/well.py -- <dir> [samples]
The water is left dark and flat: the browser paints it. Prints how far the water reaches in the picture (0..1 of half its width)."""
import bpy, math, random, sys, json
out, samples = sys.argv[sys.argv.index('--') + 1], int((sys.argv[sys.argv.index('--') + 2:] or ['24'])[0])
random.seed(11); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
def mat(name, dark, light, rough, scale=6, bump=.35, moss=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = m.node_tree.nodes, m.node_tree.links; b = next(x for x in n if x.type == 'BSDF_PRINCIPLED'); b.inputs['Roughness'].default_value = rough
    co = n.new('ShaderNodeTexCoord'); inf = n.new('ShaderNodeObjectInfo'); add = n.new('ShaderNodeVectorMath'); l.new(co.outputs['Object'], add.inputs[0]); l.new(inf.outputs['Random'], add.inputs[1])
    a = n.new('ShaderNodeTexNoise'); a.inputs['Scale'].default_value = scale; a.inputs['Detail'].default_value = 12; a.inputs['Roughness'].default_value = .68; l.new(add.outputs[0], a.inputs['Vector'])
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .32; r.color_ramp.elements[1].position = .72; r.color_ramp.elements[0].color = (*dark, 1); r.color_ramp.elements[1].color = (*light, 1); l.new(a.outputs[0], r.inputs[0])
    hs = n.new('ShaderNodeHueSaturation'); mr = n.new('ShaderNodeMapRange'); mr.inputs[3].default_value = .55; mr.inputs[4].default_value = 1.35; l.new(inf.outputs['Random'], mr.inputs[0]); l.new(mr.outputs[0], hs.inputs['Value']); l.new(r.outputs[0], hs.inputs['Color']); col = hs.outputs[0]
    if moss:
        g = n.new('ShaderNodeTexNoise'); g.inputs['Scale'].default_value = 1.7; g.inputs['Detail'].default_value = 8; geo = n.new('ShaderNodeNewGeometry'); l.new(geo.outputs['Position'], g.inputs['Vector']); q = n.new('ShaderNodeValToRGB'); q.color_ramp.elements[0].position = .60 - moss * .12; q.color_ramp.elements[1].position = .66 - moss * .08; l.new(g.outputs[0], q.inputs[0])
        mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; l.new(q.outputs[0], mx.inputs[0]); l.new(col, mx.inputs[6]); mx.inputs[7].default_value = (.035, .062, .018, 1); col = mx.outputs[2]
    l.new(col, b.inputs['Base Color']); f = n.new('ShaderNodeTexNoise'); f.inputs['Scale'].default_value = scale * 5; f.inputs['Detail'].default_value = 10; l.new(add.outputs[0], f.inputs['Vector']); bu = n.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = bump; bu.inputs['Distance'].default_value = .02; l.new(f.outputs[0], bu.inputs['Height']); l.new(bu.outputs[0], b.inputs['Normal']); return m
rim = mat('rim', (.12, .10, .085), (.42, .36, .29), .72, 5, .5, .1); wall = mat('wall', (.045, .043, .045), (.17, .16, .15), .5, 5, .6, .5); floor = mat('floor', (.05, .047, .05), (.22, .19, .16), .7, 4, .5, .35); earth = mat('earth', (.012, .011, .010), (.04, .035, .028), .95, 9, .8, 1.3)
def wedge(r0, r1, a0, a1, z0, z1, m, gap=.012, jag=.012):
    vs, k = [], 5; j = lambda: random.uniform(-jag, jag)
    for z in (z0, z1):
        for r in (r0, r1):
            for i in range(k):
                a = a0 + (a1 - a0) * i / (k - 1); s = gap / r; a = a + s if i == 0 else a - s if i == k - 1 else a; vs.append(((r + j()) * math.cos(a), (r + j()) * math.sin(a), z + j()))
    at = lambda z, r, i: (z * 2 + r) * k + i; fs = []
    for i in range(k - 1): fs += [(at(1,0,i), at(1,1,i), at(1,1,i+1), at(1,0,i+1)), (at(0,0,i), at(0,0,i+1), at(0,1,i+1), at(0,1,i)), (at(0,0,i), at(1,0,i), at(1,0,i+1), at(0,0,i+1)), (at(0,1,i), at(0,1,i+1), at(1,1,i+1), at(1,1,i))]
    fs += [(at(0,0,0), at(0,1,0), at(1,1,0), at(1,0,0)), (at(0,0,k-1), at(1,0,k-1), at(1,1,k-1), at(0,1,k-1))]
    me = bpy.data.meshes.new('w'); me.from_pydata(vs, [], fs); me.update(); o = bpy.data.objects.new('w', me); sc.collection.objects.link(o); me.materials.append(m)
    b = o.modifiers.new('b', 'BEVEL'); b.width = .022; b.segments = 3; b.limit_method = 'ANGLE'; s = o.modifiers.new('s', 'SUBSURF'); s.levels = s.render_levels = 2; s.subdivision_type = 'SIMPLE'
    t = bpy.data.textures.new('t', 'CLOUDS'); t.noise_scale = .16; d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = .035; d.texture_coords = 'GLOBAL'
    for p in me.polygons: p.use_smooth = True
def ring(r0, r1, n, z0, z1, m, off=0, **k):
    cuts = [off]; [cuts.append(cuts[-1] + random.uniform(.8, 1.2)) for _ in range(n)]; s = 2 * math.pi / (cuts[-1] - off)
    for i in range(n): dz = random.uniform(-.02, .02); wedge(r0 + random.uniform(-.015, .015), r1 + random.uniform(-.03, .03), (cuts[i] - off) * s + off, (cuts[i+1] - off) * s + off, z0, z1 + dz, m, **k)
DEEP, R = -1.35, 1.0
ring(R, 1.42, 17, -.12, .30, rim)
for i in range(6): ring(R + .02, 1.30, 15, DEEP + i * .205 - .02, DEEP + (i + 1) * .205 - .03, wall, i * .37)
r = 1.50
for i in range(7): w = random.uniform(.26, .34); ring(r, r + w - .02, int(2 * math.pi * r / .42), -.25, -.02 + random.uniform(-.015, .01), floor, i * .7, gap=.018, jag=.022); r += w
me = bpy.data.meshes.new('e'); q = [(r * math.cos(i * math.pi / 32), r * math.sin(i * math.pi / 32), -.12) for r in (1.3, 9) for i in range(64)]; me.from_pydata(q, [], [(i, (i + 1) % 64, 64 + (i + 1) % 64, 64 + i) for i in range(64)]); me.materials.append(earth); sc.collection.objects.link(bpy.data.objects.new('e', me))
bpy.ops.mesh.primitive_circle_add(vertices=96, radius=R + .3, fill_type='NGON', location=(0, 0, DEEP + .05)); w = bpy.data.materials.new('water'); w.use_nodes = True; b = next(x for x in w.node_tree.nodes if x.type == 'BSDF_PRINCIPLED'); b.inputs['Base Color'].default_value = (.004, .008, .016, 1); b.inputs['Roughness'].default_value = .35; bpy.context.object.data.materials.append(w)
def light(kind, loc, power, col, size, to=(0, 0, 0)):
    from mathutils import Vector
    d = bpy.data.lights.new('l', kind); d.energy = power; d.color = col; o = bpy.data.objects.new('l', d); sc.collection.objects.link(o); o.location = loc; o.rotation_euler = (Vector(to) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    if kind == 'AREA': d.size = size
    elif kind == 'SPOT': d.shadow_soft_size = size
    else: d.shadow_soft_size = size
light('AREA', (2.2, 3.4, 5.8), 260, (.55, .68, 1), 1.0); light('POINT', (.2, 2.1, .7), 26, (1, .58, .22), .10)
light('POINT', (-1.95, -1.25, .75), 62, (1, .56, .20), .10); light('POINT', (1.95, -1.1, .7), 40, (1, .54, .18), .10)
light('POINT', (0, 0, DEEP + .30), 9, (.24, .60, 1), .5)
wd = bpy.data.worlds.new('w'); sc.world = wd; wd.use_nodes = True; next(x for x in wd.node_tree.nodes if x.type == 'BACKGROUND').inputs[0].default_value = (.010, .013, .030, 1)
H = 6.2; F = 1.62 # half the width that is seen at the rim's height
cam = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', cam); sc.collection.objects.link(o); o.location = (0, 0, H); cam.angle = 2 * math.atan(F / (H - .3)); sc.camera = o
sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.render.resolution_x = sc.render.resolution_y = 900
try:
    p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'METAL'; p.get_devices(); [setattr(d, 'use', True) for d in p.devices]; sc.cycles.device = 'GPU'
except Exception: pass
sc.view_settings.look = next((i.identifier for i in bpy.types.ColorManagedViewSettings.bl_rna.properties['look'].enum_items if 'Medium High' in i.identifier), sc.view_settings.look) if False else sc.view_settings.look
sc.view_settings.exposure = .6; sc.render.image_settings.file_format = 'PNG'; sc.render.filepath = f'{out}/well.png'; bpy.ops.render.render(write_still=True)
print('DONE', json.dumps({'water': (R + .02) / (H - DEEP - .05) / (F / (H - .3)), 'rim': R / (H - .3) / (F / (H - .3))}))
