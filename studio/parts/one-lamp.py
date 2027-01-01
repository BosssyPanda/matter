# One lamp for the shelf Styles: the same lamp in several materials, always from the same camera.
# node scripts/blend.mjs studio/parts/one-lamp.py plain|clay|chrome|relief [quick]
# plain: day (soft window light), bulb (only the lamp's own light), ids (what is paint, metal, wall), depth. 1 unit = 10 cm.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
from mathutils import Vector
WHAT = [a for a in ARGS if a != 'quick'] or ['plain']; Q = 'quick' in ARGS
TMP = '.cache/studio/one-lamp' + ('/quick' if Q else '')
W, H = 1920, 1080
def scene(transparent=False, samples=72):
    s = fresh(W, H, samples=24 if Q else samples, transparent=transparent, bounces=8)
    if Q: s.render.resolution_percentage = 40
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'
    camera((0.2, -24, 3.3), (0.2, 0, 2.55), lens=75)
    return s
def smooth(o, bevel=0, seg=4):
    if bevel: b = o.modifiers.new('B', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE'
    for p in o.data.polygons: p.use_smooth = True
    return o
def rod(a, b, r, mat, ends=True):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=r, depth=d.length, location=(a + b) / 2)
    o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); o.data.materials.append(mat); smooth(o, r * .3)
    if ends:
        for p in (a, b): ball(p, r * .98, mat)
    return o
def ball(p, r, mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=r, location=p); o = bpy.context.object; o.data.materials.append(mat); return smooth(o)
def disc(p, r, w, mat, bevel=.03):
    bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=r, depth=w, location=p, rotation=(math.pi / 2, 0, 0)); o = bpy.context.object; o.data.materials.append(mat); return smooth(o, bevel)
BASE, ELB, HEAD = Vector((2.35, 0, 0)), Vector((3.55, 0, 3.0)), Vector((1.25, 0, 4.72)); AX = Vector((-.52, -.4, -.76)).normalized() # where the shade looks
def lamp(paint, metal, inner, bulb, fat=1.0):
    """fat 1 is the real lamp, 2.4 the one a child would roll from clay"""
    k = fat; o = []
    o.append(smooth(lathe([(0, 0), (1.02, 0), (1.06, .03), (1.06, .17 * k), (1.0, .23 * k), (.3, .27 * k), (.16, .34 * k), (.14, .5 * k), (0, .5 * k)], BASE, paint, 192)))
    lo = BASE + Vector((0, 0, .42 * k)); d = (HEAD - ELB).normalized(); tail = ELB - d * (.95 if k < 1.5 else .8)
    if k < 1.5:
        for y in (-.1, .1): o.append(rod(lo + Vector((0, y, 0)), ELB + Vector((0, y, 0)), .045, metal)); o.append(rod(tail + Vector((0, y * .5, 0)), HEAD + Vector((0, y * .5, 0)), .045, metal))
    else: o.append(rod(lo, ELB, .2, metal)); o.append(rod(tail, HEAD, .2, metal))
    o.append(disc(lo, .17 * (k ** .5), .34, metal)); o.append(disc(ELB, .25 * (k ** .6), .36 * (k ** .5), paint)); o.append(disc(HEAD, .15 * (k ** .5), .34, metal))
    c = rod(tail - d * .28, tail + d * .28, .27 * (k ** .4), paint, False); o.append(c)
    # the shade: a bell turned round its own axis, open at the front
    t = .035 * (1 if k < 1.5 else 3.2); R0, R1, L = .36 * (k ** .2), 1.22, 1.62
    out = [(0, -.14), (.27, -.14), (.31, -.1), (.31, -.06), (.31, .3), (.33, .36), (.5, .46), (.56, .54), (.74, .86), (1.0, 1.26), (R1, L)]; inn = [(R1 - t, L), (1.0 - t, 1.26), (.74 - t, .86), (.5, .56), (.26, .46), (0, .46)]
    q = AX.to_track_quat('Z', 'Y')
    for prof, m in ((out, paint), (inn, inner), ([(R1 - t, L), (R1 - t * .5, L + t * .45), (R1, L)], paint)):
        s = lathe(prof, HEAD + Vector((0, 0, 0)), m, 192); s.rotation_mode = 'QUATERNION'; s.rotation_quaternion = q; sm = s.modifiers.new('S', 'SUBSURF'); sm.levels = sm.render_levels = 2; o.append(s)
    b = ball(HEAD + AX * 1.06, .36, bulb); o.append(b); o.append(rod(HEAD + AX * .3, HEAD + AX * .75, .17, metal, False))
    return o, b
def room(mat):
    """A wall and a table that run into each other without an edge."""
    n, r = 24, 1.6; pr = [(-30, 0)] + [(2.6 + r * math.sin(a), r - r * math.cos(a)) for a in [i / n * math.pi / 2 for i in range(n + 1)]] + [(2.6 + r, 22)]
    vs = [(x, y, z) for x in (-40, 40) for y, z in pr]; m = len(pr); me = bpy.data.meshes.new('Room'); me.from_pydata(vs, [], [(i, i + m, i + m + 1, i + 1) for i in range(m - 1)]); o = bpy.data.objects.new('Room', me); bpy.context.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    me.materials.append(mat); return o
def plaster(name, v=.55, bump=.1, color=None):
    m = material(name, color or (v, v, v), .82); t = m.node_tree; b = t.nodes['Principled BSDF']; c = t.nodes.new('ShaderNodeTexCoord')
    n1 = t.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = .9; n1.inputs['Detail'].default_value = 6; n2 = t.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 26; n2.inputs['Detail'].default_value = 4
    mx = t.nodes.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = .35; bm = t.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = bump; bm.inputs['Distance'].default_value = .12
    t.links.new(c.outputs['Object'], n1.inputs['Vector']); t.links.new(c.outputs['Object'], n2.inputs['Vector']); t.links.new(n2.outputs['Fac'], mx.inputs[0]); t.links.new(n1.outputs['Fac'], mx.inputs[2]); t.links.new(mx.outputs[0], bm.inputs['Height']); t.links.new(bm.outputs['Normal'], b.inputs['Normal']); return m
def glow(name, v):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial'); e.inputs[0].default_value = (1, 1, 1, 1); e.inputs[1].default_value = v; t.links.new(e.outputs[0], o.inputs['Surface']); return m
def flat(name, v):
    m = glow(name, 1); m.node_tree.nodes['Emission'].inputs[0].default_value = (v, v, v, 1); return m

if 'plain' in WHAT:
    paint = lambda: material('Paint', (.5, .5, .5), .3, coat=.6, coat_rough=.08); steel = lambda: material('Steel', (.62, .62, .62), .22, 1.0); white = lambda: material('In', (.86, .86, .86), .5)
    s = scene(); sky((1, 1, 1), .05); lamp(paint(), steel(), white(), material('Glass', (.8, .8, .8), .15)); room(plaster('Wall', .55)); area((-9, -7, 9), (1, 0, 2), 5, 1500); area((9, -9, 5), (2, 0, 2), 3, 120); save(f'{TMP}/day.png')
    s = scene(); sky((1, 1, 1), 0); lamp(paint(), steel(), white(), glow('Bulb', 42)); room(plaster('Wall', .55)); s.cycles.max_bounces = 12; save(f'{TMP}/bulb.png')
    s = scene(); sky((0, 0, 0), 0); lamp(flat('a', 1), flat('b', .55), flat('c', .8), flat('d', .3)); s.view_settings.view_transform = 'Raw'; s.cycles.use_denoising = False; s.cycles.samples = 32; save(f'{TMP}/ids.png')
    s = scene(); lamp(paint(), steel(), white(), white()); depth(f'{TMP}/depth.png', 22.4, 26)

if 'relief' in WHAT: # pressed out of the same plastic as the page; once with the lamp, once without, so that the picture can be made neutral
    for f in ('relief', 'relief-flat'):
        s = scene(samples=128); m = material('Same', (.7, .7, .7), .42); sky((1, 1, 1), .35)
        if f == 'relief':
            keep = AX; AX = Vector((-.56, 0, -.83)).normalized(); o, b = lamp(m, m, m, m, 1.9); AX = keep; e = bpy.data.objects.new('Flat', None); bpy.context.collection.objects.link(e)
            for x in o: x.parent = e
            e.scale = (1, .34, 1)
        bpy.ops.mesh.primitive_plane_add(size=80, location=(0, .05, 0), rotation=(math.pi / 2, 0, 0)); bpy.context.object.data.materials.append(m)
        area((-5, -8, 17), (1, 0, 2), 3.4, 2900); save(f'{TMP}/{f}.png')
if 'clay' in WHAT:
    def clay(name, c):
        m = plaster(name, 0, .55, hexc(c)); I = m.node_tree.nodes['Principled BSDF'].inputs; I['Roughness'].default_value = .62; I['Subsurface Weight'].default_value = .35; I['Subsurface Radius'].default_value = (.3, .12, .08); I['Subsurface Scale'].default_value = .5; return m
    def lumpy(o, amount, size):
        if len(o.data.vertices) < 3000: sd = o.modifiers.new('S2', 'SUBSURF'); sd.subdivision_type = 'SIMPLE'; sd.levels = sd.render_levels = 3
        x = bpy.data.textures.new('Dents', 'CLOUDS'); x.noise_scale = size; x.noise_depth = 1; d = o.modifiers.new('Dents', 'DISPLACE'); d.texture = x; d.strength = amount; d.mid_level = .5; d.texture_coords = 'GLOBAL'
    for f, lit in (('clay-day', False), ('clay-bulb', True)):
        s = scene(); sky((1, .93, .95), 0 if lit else .28); yellow, green, white, blue, red = [clay(n, c) for n, c in (('Y', '#f0a913'), ('G', '#1c6b45'), ('W', '#f3ead6'), ('B', '#4c9fd0'), ('R', '#cf2f22'))]
        o, b = lamp(yellow, white, clay('In', '#fff0cf'), glow('Bulb', 42) if lit else clay('Bu', '#fff7e6'), 2.3)
        for i, m in ((0, green), (2, blue), (4, red), (6, red), (3, white), (5, red)): o[i].data.materials[0] = m
        for i, x in enumerate(o): lumpy(x, .035 if i in (7, 8, 9) else .07, .5)
        lumpy(o[0], .09, 1.1); r = room(clay('Floor', '#e0718c')); r.data.materials[0].node_tree.nodes['Bump'].inputs['Strength'].default_value = .9
        if not lit: area((-9, -9, 10), (1, 0, 2), 5, 2300, (1, .97, .92)); area((10, -8, 4), (2, 0, 2), 5, 260, (.9, .95, 1))
        save(f'{TMP}/{f}.png')
if 'chrome' in WHAT:
    s = scene(True); m = material('Chrome', (.92, .93, .95), .035, 1.0); w = s.world.node_tree; bg = w.nodes['Background']; tc = w.nodes.new('ShaderNodeTexCoord'); sp = w.nodes.new('ShaderNodeSeparateXYZ'); r = w.nodes.new('ShaderNodeValToRGB'); ad = w.nodes.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = .5; ad.inputs[2].default_value = .5
    w.links.new(tc.outputs['Generated'], sp.inputs[0]); w.links.new(sp.outputs['Z'], ad.inputs[0]); w.links.new(ad.outputs[0], r.inputs[0]); w.links.new(r.outputs[0], bg.inputs[0]); e = r.color_ramp.elements
    st = [(0, .02), (.3, .1), (.44, .55), (.49, .95), (.5, .03), (.56, .12), (.7, .6), (.82, 1), (1, .7)]; e[0].position, e[0].color = 0, (.02, .02, .03, 1); e[1].position, e[1].color = 1, (.75, .85, 1, 1)
    for p, v in st[1:-1]: x = e.new(p); x.color = (v * (.9 if p > .5 else 1), v * .95, v * (1 if p > .5 else .86), 1)
    lamp(m, m, m, glow('Bulb', 3), 1.0); save(f'{TMP}/chrome.png')

if 'masks' in WHAT: # paint alone, and the whole lamp
    for f, v in (('paint', (1, 0, 0, 0)), ('whole', (1, 1, 1, 1))):
        s = scene(samples=32); sky((0, 0, 0), 0); lamp(*[flat('m%d' % i, x) for i, x in enumerate(v)]); s.view_settings.view_transform = 'Raw'; s.cycles.use_denoising = False; save(f'{TMP}/{f}.png')

if 'low' in WHAT: # the same light thirteen times weaker, so that the inside of the shade is not one white patch
    s = scene(); sky((1, 1, 1), 0); lamp(material('Paint', (.5, .5, .5), .3, coat=.6, coat_rough=.08), material('Steel', (.62, .62, .62), .22, 1.0), material('In', (.86, .86, .86), .5), glow('Bulb', 3.2)); room(plaster('Wall', .55)); s.cycles.max_bounces = 12; save(f'{TMP}/low.png')
