# One room, one day: a table under a window, rendered six times with only the light changed.
# node scripts/blend.mjs studio/parts/one-room-one-day.py [test] [hours=0,3] [scale=100] [samples=128] [fog=0.012]
import sys, os, math, json, random
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

OPT = {a.split('=')[0]: (a.split('=')[1] if '=' in a else '1') for a in ARGS}
random.seed(7)
W, H = 1440, 900
s = fresh(W, H, samples=int(OPT.get('samples', 128)), bounces=7)
s.cycles.sample_clamp_indirect = 8
s.cycles.sample_clamp_direct = 0
s.cycles.max_bounces = 6; s.cycles.transmission_bounces = 4; s.cycles.glossy_bounces = 3; s.cycles.diffuse_bounces = 4; s.cycles.volume_bounces = 0; s.cycles.caustics_reflective = False; s.cycles.caustics_refractive = False
s.view_settings.look = 'AgX - Medium High Contrast'
if 'scale' in OPT: s.render.resolution_percentage = int(OPT['scale'])

# ---------- small node helpers ----------
def N(m): return m.node_tree.nodes, m.node_tree.links
def ramp(n, l, stops, fac=None, interp='LINEAR'):
    r = n.new('ShaderNodeValToRGB'); r.color_ramp.interpolation = interp
    e = r.color_ramp.elements
    while len(e) < len(stops): e.new(0.5)
    for el, (p, c) in zip(e, stops):
        el.position = p; el.color = (*(hexc(c) if isinstance(c, str) else c), 1)
    if fac is not None: l.new(fac, r.inputs['Fac'])
    return r
def noise(n, l, co, scale, detail=6, rough=0.55, dist=0.0):
    t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail
    t.inputs['Roughness'].default_value = rough; t.inputs['Distortion'].default_value = dist
    l.new(co, t.inputs['Vector']); return t
def mapping(n, l, scale=(1, 1, 1), loc=(0, 0, 0), kind='OBJECT'):
    tc = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = scale; mp.inputs['Location'].default_value = loc
    if kind == 'WORLD':
        g = n.new('ShaderNodeNewGeometry'); l.new(g.outputs['Position'], mp.inputs['Vector'])
    else: l.new(tc.outputs['Object'], mp.inputs['Vector'])
    return mp.outputs['Vector']
def bump(n, l, height, strength=0.2, dist=0.01, b=None):
    k = n.new('ShaderNodeBump'); k.inputs['Strength'].default_value = strength; k.inputs['Distance'].default_value = dist
    l.new(height, k.inputs['Height']); return k.outputs['Normal']
def maprange(n, l, v, a, b, c=0, d=1):
    m = n.new('ShaderNodeMapRange'); m.inputs['From Min'].default_value = a; m.inputs['From Max'].default_value = b
    m.inputs['To Min'].default_value = c; m.inputs['To Max'].default_value = d; l.new(v, m.inputs['Value']); return m.outputs['Result']
def zof(n, l, scale=1.0, off=0.0):
    tc = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); l.new(tc.outputs['Object'], sp.inputs['Vector'])
    return maprange(n, l, sp.outputs['Z'], off, off + scale)
def principled(m): return m.node_tree.nodes['Principled BSDF']

def spline(pts, per=6):
    """Catmull-Rom through points, for hand-drawn profiles."""
    P = [pts[0]] + list(pts) + [pts[-1]]; out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(per):
            t = k / per; t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in (0, 1)))
    out.append(pts[-1]); return out
def rim(r0, r1, z, n=5):
    """Rounded lip between an outer and an inner wall at height z."""
    c = ((r0 + r1) / 2, z); w = (r1 - r0) / 2
    return [(c[0] - w * math.cos(math.pi * k / n), z + w * math.sin(math.pi * k / n) * 0.9) for k in range(n + 1)]

# ---------- materials ----------
def plaster():
    m = material('Plaster', hexc('#e0d6c3'), 0.92); n, l = N(m); b = principled(m)
    co = mapping(n, l, (1, 1, 1), kind='WORLD')
    big = noise(n, l, co, 2.2, 7, 0.62, 0.5); fine = noise(n, l, co, 90, 9, 0.62)
    r = ramp(n, l, [(0.28, '#d2c3a6'), (0.5, '#e4d8c0'), (0.74, '#f2e9d8')], big.outputs['Fac']); l.new(r.outputs['Color'], b.inputs['Base Color'])
    l.new(bump(n, l, fine.outputs['Fac'], 0.35, 0.003), b.inputs['Normal'])
    return m
def wood(name, shift, tone=0):
    m = material(name, hexc('#a87a4a'), 0.5, coat=0.15, coat_rough=0.4); n, l = N(m); b = principled(m)
    co = mapping(n, l, (0.025, 1, 1), (shift * 2.3, shift * 3.1, shift))
    w = n.new('ShaderNodeTexWave'); w.wave_type = 'BANDS'; w.bands_direction = 'Y'; w.wave_profile = 'SIN'
    for k, v in (('Scale', 3.2), ('Distortion', 9), ('Detail', 5), ('Detail Scale', 2.2), ('Detail Roughness', 0.7)): w.inputs[k].default_value = v
    l.new(co, w.inputs['Vector'])
    fib = noise(n, l, mapping(n, l, (0.018, 1, 1), (shift * 2.3, shift * 3.1, shift)), 70, 8, 0.7, 0.4)
    tone_ = noise(n, l, mapping(n, l, (0.05, 1, 1), (shift, 0, 0)), 4, 5, 0.55, 0.6)
    r = ramp(n, l, [(0.0, '#c18f5b'), (0.55, '#c99762'), (1.0, '#d3a06a')], w.outputs['Fac'])
    r2 = ramp(n, l, [(0.34, '#c9ad8d'), (0.5, '#e6d6c2'), (0.66, '#fbf3e8')], fib.outputs['Fac'])
    r3 = ramp(n, l, [(0.2, '#e4cfb0'), (0.8, '#fff6ea')], tone_.outputs['Fac'])
    m1 = n.new('ShaderNodeMix'); m1.data_type = 'RGBA'; m1.blend_type = 'MULTIPLY'; m1.inputs[0].default_value = 0.85
    l.new(r.outputs['Color'], m1.inputs[6]); l.new(r2.outputs['Color'], m1.inputs[7])
    m2 = n.new('ShaderNodeMix'); m2.data_type = 'RGBA'; m2.blend_type = 'MULTIPLY'; m2.inputs[0].default_value = 0.9
    l.new(m1.outputs[2], m2.inputs[6]); l.new(r3.outputs['Color'], m2.inputs[7]); l.new(m2.outputs[2], b.inputs['Base Color'])
    pores = noise(n, l, mapping(n, l, (0.02, 1, 1), (shift, 0, 0)), 420, 3, 0.6)
    l.new(bump(n, l, fib.outputs['Fac'], 0.35, 0.0012), b.inputs['Normal'])
    return m
def glaze(name, glaze_c, clay_c, foot=0.012, h=0.27, rough=0.18, var=0.06):
    m = material(name, hexc(glaze_c), rough, coat=0.5, coat_rough=0.06); n, l = N(m); b = principled(m)
    z = zof(n, l, h); co = mapping(n, l, (1, 1, 1))
    nz = noise(n, l, co, 9, 5, 0.5, 0.5)
    g = hexc(glaze_c); dark = tuple(max(0, c * 0.62) for c in g)
    r = ramp(n, l, [(0.0, hexc(clay_c)), (foot / h, hexc(clay_c)), (foot / h + 0.004, dark), (0.5, g), (1.0, tuple(min(1, c * 1.1) for c in g))], z, 'LINEAR')
    r.color_ramp.elements[1].position = foot / h; r.color_ramp.elements[2].position = foot / h + 0.01
    mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = var * 4
    r2 = ramp(n, l, [(0.0, '#d8d8d8'), (1.0, '#ffffff')], nz.outputs['Fac'])
    l.new(r.outputs['Color'], mx.inputs[6]); l.new(r2.outputs['Color'], mx.inputs[7]); l.new(mx.outputs[2], b.inputs['Base Color'])
    rr = ramp(n, l, [(0.0, (0.9, 0.9, 0.9)), (foot / h, (0.9, 0.9, 0.9)), (foot / h + 0.012, (rough, rough, rough))], z)
    l.new(rr.outputs['Color'], b.inputs['Roughness'])
    l.new(bump(n, l, nz.outputs['Fac'], 0.08, 0.002), b.inputs['Normal'])
    return m
def glass_mat(name, tint=(1, 1, 1), ior=1.45, rough=0.0, shadow=True, clear=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n, l = N(m); n.clear()
    g = n.new('ShaderNodeBsdfGlass'); g.inputs['IOR'].default_value = ior; g.inputs['Roughness'].default_value = rough; g.inputs['Color'].default_value = (*tint, 1)
    t = n.new('ShaderNodeBsdfTransparent'); t.inputs['Color'].default_value = (*[min(1, 0.5 + c * 0.5) for c in tint], 1)
    lp = n.new('ShaderNodeLightPath'); mx = n.new('ShaderNodeMixShader'); o = n.new('ShaderNodeOutputMaterial')
    if shadow:
        cm = n.new('ShaderNodeMath'); cm.operation = 'MAXIMUM'; l.new(lp.outputs['Is Shadow Ray'], cm.inputs[0]); cm.inputs[1].default_value = clear
        l.new(cm.outputs[0], mx.inputs[0]); l.new(g.outputs[0], mx.inputs[1]); l.new(t.outputs[0], mx.inputs[2]); l.new(mx.outputs[0], o.inputs['Surface'])
    else:
        l.new(g.outputs[0], o.inputs['Surface'])
    return m
def paint(name, c, rough=0.5):
    m = material(name, hexc(c), rough, coat=0.1, coat_rough=0.3); n, l = N(m); b = principled(m)
    co = mapping(n, l); fine = noise(n, l, co, 60, 5, 0.6); l.new(bump(n, l, fine.outputs['Fac'], 0.12, 0.002), b.inputs['Normal']); return m

# ---------- geometry helpers ----------
def tube(points, radius, mat, name='Tube'):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = 6; cu.fill_mode = 'FULL'
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points): bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(o); cu.materials.append(mat); return o
def solid(outer, inner, at, mat, steps=96, name='Solid', lip=None):
    prof = list(outer) + (lip or []) + list(reversed(inner))
    return lathe(prof, at, mat, steps, name)
def lemon(at, turn, tilt, mat, k=1.0):
    pr = []
    for i in range(0, 31):
        th = math.pi * i / 30
        r = 0.0265 * k * (math.sin(th) ** 0.82) * (1 + 0.07 * math.cos(th))
        z = -0.046 * k * math.cos(th)
        if th < 0.35: z += 0.0075 * k * math.exp(-th * 7)
        if th > math.pi - 0.28: z -= 0.0035 * k * math.exp(-(math.pi - th) * 8)
        pr.append((max(r, 0.0), z))
    o = lathe(pr, at, mat, 72, 'Lemon'); o.rotation_euler = (math.radians(tilt[0]), math.radians(tilt[1]), math.radians(turn)); return o
def lemon_mat():
    m = material('Lemon', hexc('#e3b816'), 0.42, coat=0.25, coat_rough=0.25, subsurface=0.25); n, l = N(m); b = principled(m)
    co = mapping(n, l); pores = n.new('ShaderNodeTexVoronoi'); pores.inputs['Scale'].default_value = 520; l.new(co, pores.inputs['Vector'])
    big = noise(n, l, co, 14, 4, 0.5, 0.4)
    r = ramp(n, l, [(0.25, '#d6a812'), (0.55, '#e6bb1a'), (0.8, '#e9cc3a')], big.outputs['Fac']); l.new(r.outputs['Color'], b.inputs['Base Color'])
    l.new(bump(n, l, pores.outputs['Distance'], 0.5, 0.0012), b.inputs['Normal'])
    try: b.inputs['Subsurface Radius'].default_value = (0.5, 0.35, 0.05)
    except Exception: pass
    return m

# ---------- the room: a back wall, and a left wall with the window in it ----------
WALL_X, WALL_T, BACK_Y = -1.78, 0.2, 1.25
WIN = dict(y0=0.34, y1=1.14, z0=0.98, z1=2.36)
TABLE_Z = 0.78
pl = plaster()
box((8.4, 0.2, 3.4), (0.7, BACK_Y + 0.1, 1.4), 0, pl, 'WallBack')
def lw(y0, y1, z0, z1, name): return box((WALL_T, y1 - y0, z1 - z0), (WALL_X - WALL_T / 2, (y0 + y1) / 2, (z0 + z1) / 2), 0, pl, name)
lw(-4.0, WIN['y0'], -0.2, 3.1, 'WallLF'); lw(WIN['y1'], BACK_Y + 0.2, -0.2, 3.1, 'WallLB'); lw(WIN['y0'], WIN['y1'], -0.2, WIN['z0'], 'WallLLow'); lw(WIN['y0'], WIN['y1'], WIN['z1'], 3.1, 'WallLHigh')
box((0.1, 5.2, 3.4), (3.6, -1.2, 1.4), 0, pl, 'WallRight'); box((5.6, 0.1, 3.4), (0.9, -3.6, 1.4), 0, pl, 'WallFront'); box((5.6, 5.0, 0.1), (0.9, -1.1, 3.05), 0, pl, 'Ceiling')
fl = material('Floor', hexc('#4a3220'), 0.55); n, l = N(fl); b = principled(fl)
brick = n.new('ShaderNodeTexBrick'); brick.offset = 0.5; brick.inputs['Scale'].default_value = 5; brick.inputs['Mortar Size'].default_value = 0.004; brick.inputs['Brick Width'].default_value = 2.2; brick.inputs['Row Height'].default_value = 0.17
brick.inputs['Color1'].default_value = (*hexc('#4f3523'), 1); brick.inputs['Color2'].default_value = (*hexc('#3b2616'), 1); l.new(mapping(n, l), brick.inputs['Vector']); l.new(brick.outputs['Color'], b.inputs['Base Color'])
box((5.6, 5.0, 0.1), (0.9, -1.1, -0.05), 0, fl, 'Floor')
box((0.03, 5.0, 0.14), (WALL_X + 0.015, -1.1, 0.07), 0.004, paint('Skirt', '#d8d2c4', 0.6), 'SkirtL')
box((5.6, 0.03, 0.14), (0.9, BACK_Y - 0.015, 0.07), 0.004, paint('Skirt2', '#d8d2c4', 0.6), 'SkirtB')

# the window: frame, bars, sill and glass, in the plane of the left wall
white = paint('WindowPaint', '#e6e1d4', 0.42)
fw, fd = 0.055, 0.07; cy = (WIN['y0'] + WIN['y1']) / 2; cz = (WIN['z0'] + WIN['z1']) / 2; ww = WIN['y1'] - WIN['y0']; wh = WIN['z1'] - WIN['z0']; fx = WALL_X - 0.07
iw = ww - 2 * fw; ih = wh - 2 * fw
bars = [(ww, fw, cy, WIN['z0'] + fw / 2), (ww, fw, cy, WIN['z1'] - fw / 2), (fw, ih, WIN['y0'] + fw / 2, cz), (fw, ih, WIN['y1'] - fw / 2, cz), (0.04, ih, cy, cz)]
for k in (1, 2):
    for sgn in (-1, 1):
        seg = (iw - 0.04) / 2; bars.append((seg, 0.04, cy + sgn * (0.02 + seg / 2), WIN['z0'] + wh * k / 3))
for (sy, sz, py, pz) in bars:
    box((fd, sy, sz), (fx, py, pz), 0.003, white, 'Bar')
box((0.34, ww + 0.16, 0.04), (WALL_X - 0.03, cy, WIN['z0'] - 0.02), 0.006, white, 'Sill')
gl = glass_mat('Pane', (0.93, 0.97, 0.96), 1.5, 0.0, True)
box((0.006, ww, wh), (fx, cy, cz), 0, gl, 'Pane')

# outside: a facade across the street, in shade, whose windows can light up at night
outs = []
fac = material('Facade', hexc('#8d8578'), 0.9); n, l = N(fac); b = principled(fac)
b.inputs['Base Color'].default_value = (*hexc('#6f7a84'), 1)
nightv = n.new('ShaderNodeValue'); nightv.outputs[0].default_value = 0.0; nightv.label = 'night'
facade = box((1, 90, 34), (-24, 10, 11), 0, fac, 'Facade'); outs.append(facade)
gnd = box((80, 120, 0.2), (-60, 10, -3.1), 0, material('Yard', hexc('#3d433a'), 0.95), 'Yard'); outs.append(gnd)
wdark = material('WinDark', hexc('#1c232b'), 0.15)
wlit = material('WinLit', hexc('#ffb866'), 0.5); wn_ = wlit.node_tree.nodes; wb = principled(wlit); nv = wn_.new('ShaderNodeValue'); nv.label = 'winlit'; wlit.node_tree.links.new(nv.outputs[0], wb.inputs['Emission Strength']); wb.inputs['Emission Color'].default_value = (*hexc('#ffb866'), 1)
rnd = random.Random(11)
for gy in range(-4, 18, 3):
    for gz in range(-1, 11, 3):
        on = rnd.random() < 0.3
        o = box((0.1, 1.5, 2.0), (-23.4, gy + rnd.uniform(-0.2, 0.2), gz + 0.5), 0, wlit if on else wdark, 'Win'); outs.append(o)
for o in outs:
    try: o.visible_shadow = False
    except Exception: pass


# ---------- the table and what is on it ----------
planks = [(-1.5, -0.62, 0.62), (-0.88, 0, 0.58), (-0.3, 0.6, 0.66), (0.36, 1.1, 0.60), (0.96, 1.7, 0.62), (1.58, 2.3, 0.6)]
tx0, tx1 = -1.9, 1.9
ys = [-0.62, 0.0, 0.58, 1.16]
for i in range(3):
    y0, y1 = ys[i] + 0.002, ys[i + 1] - 0.002
    box((tx1 - tx0, y1 - y0, 0.045), (0, (y0 + y1) / 2, TABLE_Z - 0.0225), 0.004, wood(f'Oak{i}', i * 0.37 + 0.11), f'Plank{i}')
wd = wood('Leg', 0.77)
for lx in (-1.75, 1.75):
    for ly in (-0.5, 1.0): box((0.07, 0.07, TABLE_Z - 0.045), (lx, ly, (TABLE_Z - 0.045) / 2), 0.004, wd, 'Leg')
box((tx1 - tx0 - 0.2, 0.025, 0.09), (0, -0.5, TABLE_Z - 0.09), 0.003, wd, 'Apron')
KEEP = set(bpy.data.objects.keys())
# a ring left by a cup
ring = material('Ring', (0.12, 0.06, 0.03), 0.3); n, l = N(ring); b = principled(ring)
tc = n.new('ShaderNodeTexCoord'); gr = n.new('ShaderNodeTexGradient'); gr.gradient_type = 'SPHERICAL'; l.new(tc.outputs['Generated'], gr.inputs['Vector'])
al = ramp(n, l, [(0.0, (0, 0, 0)), (0.42, (0, 0, 0)), (0.46, (0.5, 0.5, 0.5)), (0.5, (0.35, 0.35, 0.35)), (0.52, (0, 0, 0))], gr.outputs['Fac'])
l.new(al.outputs['Color'], b.inputs['Alpha'])
bpy.ops.mesh.primitive_plane_add(size=0.18, location=(-0.62, -0.28, TABLE_Z + 0.0004)); rg = bpy.context.object; rg.data.materials.append(ring)

# books, pages toward the room
def book(size, at, turn, cover, name):
    w, d, h = size; pg = material('Pages' + name, hexc('#e9e0cc'), 0.9); n, l = N(pg); b = principled(pg)
    wv = n.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'Z'; wv.inputs['Scale'].default_value = 520; wv.inputs['Distortion'].default_value = 1.5; l.new(mapping(n, l), wv.inputs['Vector'])
    l.new(bump(n, l, wv.outputs['Fac'], 0.6, 0.0012), b.inputs['Normal'])
    rp = ramp(n, l, [(0.0, '#cfc3a8'), (1.0, '#f1e9d6')], wv.outputs['Fac']); l.new(rp.outputs['Color'], b.inputs['Base Color'])
    ox, oy, oz = at; c = math.cos(math.radians(turn)); sn = math.sin(math.radians(turn))
    parts = []
    parts.append(box((w, d, h - 0.008), (ox, oy, oz + h / 2), 0.0015, pg, name + 'Pages'))
    parts.append(box((w + 0.004, d + 0.006, 0.004), (ox, oy, oz + 0.002), 0.001, cover, name + 'Back'))
    parts.append(box((w + 0.004, d + 0.006, 0.004), (ox, oy, oz + h - 0.002), 0.001, cover, name + 'Front'))
    parts.append(box((0.008, d + 0.006, h), (ox - w / 2 + 0.0, oy + 0.0, oz + h / 2), 0.002, cover, name + 'Spine'))
    for p in parts:
        p.location = (p.location.x, p.location.y, p.location.z)
    root = bpy.data.objects.new(name + 'Root', None); bpy.context.collection.objects.link(root); root.location = (ox, oy, 0); root.rotation_euler[2] = math.radians(turn)
    for p in parts:
        p.parent = root; p.location = (p.location.x - ox, p.location.y - oy, p.location.z)
    return h
def cloth(name, c, rough=0.8):
    m = material(name, hexc(c), rough, sheen=0.3); n, l = N(m); b = principled(m)
    w1 = n.new('ShaderNodeTexWave'); w1.inputs['Scale'].default_value = 900; w1.inputs['Distortion'].default_value = 0.4; l.new(mapping(n, l), w1.inputs['Vector'])
    nz = noise(n, l, mapping(n, l), 30, 6); l.new(bump(n, l, w1.outputs['Fac'], 0.15, 0.001), b.inputs['Normal'])
    return m
bx, by = -1.0, 0.56
hs = 0.0
for i, (sz, dx, dy, tn, col, nm) in enumerate([((0.30, 0.215, 0.044), 0.0, 0.0, 4, '#6a2822', 'A'), ((0.26, 0.19, 0.031), 0.012, -0.006, -3, '#38463a', 'B'), ((0.22, 0.155, 0.026), -0.01, 0.01, 6, '#1f2a3d', 'C')]):
    book(sz, (bx + dx, by + dy, TABLE_Z + hs), tn, cloth('Cover' + nm, col), 'Book' + nm); hs += sz[2]
# tea bowl on the books
tea = glaze('Tea', '#e7e1d3', '#c8a37c', 0.008, 0.055, 0.25)
op = spline([(0, 0), (0.026, 0.0), (0.03, 0.004), (0.036, 0.02), (0.046, 0.045), (0.05, 0.056)], 5)
ip = spline([(0.0, 0.007), (0.026, 0.009), (0.034, 0.022), (0.043, 0.046), (0.046, 0.0565)], 5)
solid(op, ip, (bx + 0.0, by - 0.005, TABLE_Z + hs), tea, 80, 'TeaBowl', rim(0.046, 0.05, 0.056, 4))

# pitcher
pit = glaze('Pitcher', '#9fb3a2', '#c9aa86', 0.012, 0.27, 0.16)
po = spline([(0, 0), (0.07, 0), (0.077, 0.008), (0.091, 0.05), (0.098, 0.115), (0.088, 0.18), (0.066, 0.226), (0.058, 0.25), (0.062, 0.268), (0.07, 0.276)], 6)
pi_ = spline([(0.0, 0.012), (0.06, 0.012), (0.088, 0.06), (0.09, 0.115), (0.08, 0.18), (0.058, 0.226), (0.05, 0.25), (0.054, 0.268), (0.06, 0.2745)], 6)
pitcher = solid(po, pi_, (-0.46, 0.8, TABLE_Z), pit, 112, 'Pitcher', rim(0.06, 0.07, 0.2765, 4))
hd = tube([(0.088, 0, 0.215), (0.138, 0, 0.225), (0.158, 0, 0.165), (0.128, 0, 0.1), (0.096, 0, 0.065)], 0.0105, pit, 'Handle'); hd.location = pitcher.location; hd.rotation_euler[2] = math.radians(-8)
# bowl of lemons
bowl = glaze('Bowl', '#1c3f8a', '#c9a98a', 0.014, 0.085, 0.14, 0.1)
bo = spline([(0, 0), (0.055, 0), (0.06, 0.006), (0.075, 0.02), (0.105, 0.05), (0.132, 0.082)], 6)
bi = spline([(0.0, 0.012), (0.06, 0.014), (0.09, 0.034), (0.118, 0.062), (0.1265, 0.0835)], 6)
solid(bo, bi, (0.02, 0.5, TABLE_Z), bowl, 112, 'Bowl', rim(0.1265, 0.132, 0.0835, 5))
lm = lemon_mat()
for (dx, dy, dz, turn, tilt) in [(-0.045, 0.01, 0.062, 20, (70, 12)), (0.04, -0.03, 0.064, 110, (80, -20)), (0.03, 0.05, 0.066, 200, (60, 25)), (-0.02, -0.05, 0.07, 70, (88, 5)), (0.0, 0.01, 0.1, 150, (50, -10))]:
    lemon((0.02 + dx, 0.5 + dy, TABLE_Z + dz), turn, tilt, lm)
lemon((0.24, 0.1, TABLE_Z + 0.0266), 35, (90, 0), lm)
# a tumbler of water
gl2 = glass_mat('Glass', (0.96, 1.0, 0.98), 1.47, 0.0, True, 0.35)
go = spline([(0.0, 0.0), (0.03, 0.0), (0.033, 0.003), (0.036, 0.05), (0.0385, 0.108)], 5)
gi = spline([(0.0, 0.011), (0.0285, 0.012), (0.031, 0.05), (0.0355, 0.1075)], 5)
solid(go, gi, (0.36, 0.2, TABLE_Z), gl2, 72, 'Tumbler', rim(0.0355, 0.0385, 0.108, 4))
wa = glass_mat('Water', (0.9, 0.98, 0.96), 1.333, 0.0, True, 0.65)
wo = [(0.0, 0.0115), (0.0283, 0.0125), (0.0305, 0.05), (0.0338, 0.082)]
lathe(wo + [(0.0, 0.082)], (0.36, 0.2, TABLE_Z), wa, 72, 'Water')

# the lamp: brass foot, stem, paper shade
brass = material('Brass', hexc('#b98b3e'), 0.28, 1.0); n, l = N(brass); b = principled(brass)
wr = noise(n, l, mapping(n, l), 250, 6, 0.6); l.new(bump(n, l, wr.outputs['Fac'], 0.06, 0.001), b.inputs['Normal'])
LX, LY, LZ = 0.72, 0.7, TABLE_Z
foot = [(0, 0), (0.085, 0), (0.09, 0.005), (0.088, 0.012), (0.07, 0.022), (0.04, 0.034), (0.02, 0.046), (0.0125, 0.062), (0.0115, 0.2), (0.016, 0.205), (0.016, 0.22), (0.0, 0.22)]
lathe(spline(foot, 3), (LX, LY, LZ), brass, 96, 'LampFoot')
shade = material('Shade', hexc('#e6dcc6'), 0.9); n, l = N(shade); sb = principled(shade)
sh_emit = n.new('ShaderNodeValue'); sh_emit.outputs[0].default_value = 0.0; sh_emit.label = 'shade glow'
mx = n.new('ShaderNodeMath'); mx.operation = 'MULTIPLY'; mx.inputs[1].default_value = 1.0; l.new(sh_emit.outputs[0], mx.inputs[0])
sb.inputs['Emission Color'].default_value = (*hexc('#ffb768'), 1); l.new(mx.outputs[0], sb.inputs['Emission Strength'])
try: sb.inputs['Transmission Weight'].default_value = 0.0
except Exception: pass
sp_ = [(0.074, 0.0), (0.0755, 0.0), (0.12, 0.195), (0.1195, 0.1955)]
sh_out = [(0.071, 0.215), (0.129, 0.0)]
shade_o = lathe([(0.0755, 0.355), (0.1295, 0.185), (0.1285, 0.184), (0.0745, 0.354)], (LX, LY, LZ), shade, 96, 'Shade')
bulb = material('Bulb', (1, 1, 1), 0.2); bn, bl = N(bulb); bb = principled(bulb); bulb_e = bn.new('ShaderNodeValue'); bulb_e.label = 'bulb'; bulb_e.outputs[0].default_value = 0.0
bb.inputs['Emission Color'].default_value = (*hexc('#ffc27a'), 1); bl.new(bulb_e.outputs[0], bb.inputs['Emission Strength'])
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.034, location=(LX, LY, LZ + 0.275), segments=32, ring_count=16); bulb_o = bpy.context.object; bulb_o.data.materials.append(bulb)
lampL = bpy.data.lights.new('Lamp', 'POINT'); lampL.energy = 0; lampL.shadow_soft_size = 0.05; lampL.color = hexc('#ffb36a')
lamp_o = bpy.data.objects.new('Lamp', lampL); bpy.context.collection.objects.link(lamp_o); lamp_o.location = (LX, LY, LZ + 0.275)
shade_blocker = lamp_o

# a pencil and a second lemon seed of detail: pencil lying in the foreground
pen = material('Pencil', hexc('#2e5b4a'), 0.35, coat=0.6, coat_rough=0.1)
bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.0036, depth=0.17, location=(-0.1, -0.2, TABLE_Z + 0.0033)); pc = bpy.context.object; pc.rotation_euler = (0, math.radians(90), math.radians(-12)); pc.data.materials.append(pen)
tipm = material('Graphite', hexc('#d7b98f'), 0.7)
bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.0036, radius2=0.0004, depth=0.014, location=(-0.1 - 0.092 * math.cos(math.radians(-12)), -0.2 - 0.092 * math.sin(math.radians(-12)), TABLE_Z + 0.0033)); tp = bpy.context.object; tp.rotation_euler = (0, math.radians(-90), math.radians(-12)); tp.data.materials.append(tipm)

# everything on the table is a little larger than life, so the still life reads from across a page
props = bpy.data.objects.new('Props', None); bpy.context.collection.objects.link(props); props.location = (0.1, 0.6, TABLE_Z)
bpy.context.view_layer.update()
for o in list(bpy.data.objects):
    if o.name not in KEEP and o is not props and o.parent is None and o.type in ('MESH', 'CURVE', 'LIGHT', 'EMPTY'):
        o.parent = props; o.matrix_parent_inverse = props.matrix_world.inverted()
props.scale = (1.3, 1.3, 1.3)
bpy.context.view_layer.update()
# ---------- lights, world, camera ----------
def vec_sun(el, az):  # towards the sun, which stands outside the left wall. az: 0 = straight from the left, negative = from the front
    e, a = math.radians(el), math.radians(az); return Vector((-math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
sunl = bpy.data.lights.new('Sun', 'SUN'); sunl.angle = math.radians(0.9); sun_o = bpy.data.objects.new('Sun', sunl); bpy.context.collection.objects.link(sun_o); sun_o.rotation_mode = 'QUATERNION'
fill = bpy.data.lights.new('Fill', 'AREA'); fill.size = 3.6; fill.shape = 'RECTANGLE'; fill.size_y = 2.2
fill_o = bpy.data.objects.new('Fill', fill); bpy.context.collection.objects.link(fill_o); fill_o.location = (-0.3, -2.9, 2.75); fill_o.rotation_mode = 'QUATERNION'; fill_o.rotation_quaternion = aim(fill_o.location, (0.0, 0.5, 0.8))
portal = bpy.data.lights.new('Portal', 'AREA'); portal.shape = 'RECTANGLE'; portal.size = ww; portal.size_y = wh
try: portal.cycles.is_portal = True
except Exception:
    try: portal.is_portal = True
    except Exception: pass
port_o = bpy.data.objects.new('Portal', portal); bpy.context.collection.objects.link(port_o); port_o.location = (WALL_X - 0.3, cy, cz); port_o.rotation_mode = 'QUATERNION'; port_o.rotation_quaternion = aim(port_o.location, (WALL_X + 1, cy, cz))

# the sky, drawn by hand: horizon, zenith, a glow on the sun's side, ground
wn = s.world.node_tree; wn.nodes.clear()
tcw = wn.nodes.new('ShaderNodeTexCoord'); sepw = wn.nodes.new('ShaderNodeSeparateXYZ'); wn.links.new(tcw.outputs['Generated'], sepw.inputs['Vector'])
vn = wn.nodes.new('ShaderNodeVectorMath'); vn.operation = 'NORMALIZE'; wn.links.new(tcw.outputs['Generated'], vn.inputs[0])
tr = wn.nodes.new('ShaderNodeVectorMath'); tr.operation = 'SUBTRACT'; tr.inputs[1].default_value = (0.5, 0.5, 0.5); wn.links.new(tcw.outputs['Generated'], tr.inputs[0])
nm = wn.nodes.new('ShaderNodeVectorMath'); nm.operation = 'NORMALIZE'; wn.links.new(tr.outputs[0], nm.inputs[0])
sp = wn.nodes.new('ShaderNodeSeparateXYZ'); wn.links.new(nm.outputs[0], sp.inputs[0])
hz = wn.nodes.new('ShaderNodeMath'); hz.operation = 'POWER'; hz.use_clamp = True; hz.inputs[1].default_value = 0.55
ab = wn.nodes.new('ShaderNodeMath'); ab.operation = 'MAXIMUM'; ab.inputs[1].default_value = 0.0; wn.links.new(sp.outputs['Z'], ab.inputs[0]); wn.links.new(ab.outputs[0], hz.inputs[0])
skyr = wn.nodes.new('ShaderNodeValToRGB'); wn.links.new(hz.outputs[0], skyr.inputs['Fac'])
dotn = wn.nodes.new('ShaderNodeVectorMath'); dotn.operation = 'DOT_PRODUCT'; wn.links.new(nm.outputs[0], dotn.inputs[0]); dotn.inputs[1].default_value = (0, 1, 0)
gl_ = wn.nodes.new('ShaderNodeMath'); gl_.operation = 'POWER'; gl_.inputs[1].default_value = 6.0; gl_.use_clamp = True
dmax = wn.nodes.new('ShaderNodeMath'); dmax.operation = 'MAXIMUM'; dmax.inputs[1].default_value = 0.0; wn.links.new(dotn.outputs['Value'], dmax.inputs[0]); wn.links.new(dmax.outputs[0], gl_.inputs[0])
glc = wn.nodes.new('ShaderNodeRGB'); gm = wn.nodes.new('ShaderNodeMix'); gm.data_type = 'RGBA'; gm.blend_type = 'ADD'; gm.inputs[0].default_value = 1.0
glm = wn.nodes.new('ShaderNodeMix'); glm.data_type = 'RGBA'; glm.blend_type = 'MULTIPLY'; glm.inputs[0].default_value = 1.0
glk = wn.nodes.new('ShaderNodeMath'); glk.operation = 'MULTIPLY'; wn.links.new(gl_.outputs[0], glk.inputs[0])
wn.links.new(glc.outputs[0], glm.inputs[6]); wn.links.new(glk.outputs[0], glm.inputs[7])
wn.links.new(skyr.outputs['Color'], gm.inputs[6]); wn.links.new(glm.outputs[2], gm.inputs[7])
bg = wn.nodes.new('ShaderNodeBackground'); wo_ = wn.nodes.new('ShaderNodeOutputWorld'); wn.links.new(gm.outputs[2], bg.inputs['Color']); wn.links.new(bg.outputs[0], wo_.inputs['Surface'])

cam = camera((0.42, -1.25, 1.33), (-0.18, 0.6, 1.07), lens=float(OPT.get('lens', 25)), fstop=4.0, focus=2.1)
cam.data.dof.use_dof = True
cam.data.sensor_width = 36
s.render.resolution_x, s.render.resolution_y = W, H

fog = None
if float(OPT.get('fog', 0)) > 0:
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -0.5, 1.5)); fog = bpy.context.object; fog.scale = (6.6, 3.8, 3.0); fog.name = 'Air'
    fm = bpy.data.materials.new('Air'); fm.use_nodes = True; fn, fl_ = N(fm); fn.clear(); vs = fn.new('ShaderNodeVolumeScatter'); vs.inputs['Density'].default_value = float(OPT['fog']); vs.inputs['Anisotropy'].default_value = 0.55
    fo = fn.new('ShaderNodeOutputMaterial'); fl_.new(vs.outputs[0], fo.inputs['Volume']); fog.data.materials.append(fm); fog.display_type = 'WIRE'
    try: fog.visible_shadow = False
    except Exception: pass

# ---------- the six hours ----------
HOURS = [
  dict(name='dawn', time='06:10', el=4.5, az=-24, sun='#ff9159', sunw=1.9, hor='#ffb08a', zen='#44559a', glow='#ff7a45', glw=1.2, skyw=1.0, fill='#8fa2ff', fillw=48, exp=0.8, lamp=0, night=0, moon=None),
  dict(name='morning', time='09:20', el=21, az=-30, sun='#ffdba6', sunw=4.8, hor='#dce6f2', zen='#5f9de2', glow='#ffd8a8', glw=0.4, skyw=1.1, fill='#cfe0ff', fillw=70, exp=0.4, lamp=0, night=0, moon=None),
  dict(name='noon', time='12:40', el=54, az=-12, sun='#fff7ea', sunw=6.4, hor='#eaf1f8', zen='#4f93e6', glow='#ffffff', glw=0.2, skyw=1.3, fill='#e8f0ff', fillw=120, exp=0.7, lamp=0, night=0, moon=None),
  dict(name='afternoon', time='16:00', el=30, az=18, sun='#ffd08a', sunw=5.2, hor='#ecdfc6', zen='#5b8bd0', glow='#ffd08f', glw=0.5, skyw=1.1, fill='#eadfcf', fillw=75, exp=0.3, lamp=0, night=0, moon=None),
  dict(name='evening', time='19:30', el=11, az=-8, sun='#ff7430', sunw=7.5, hor='#ff9a62', zen='#46508e', glow='#ff5a28', glw=1.4, skyw=0.85, fill='#8a8ed8', fillw=26, exp=0.5, lamp=0.55, night=0.25, moon=None),
  dict(name='night', time='22:10', el=-8, az=0, sun='#7f98ff', sunw=0.0, hor='#1a2650', zen='#05081a', glow='#2a3a8c', glw=0.15, skyw=0.3, fill='#6a84e8', fillw=24, exp=0.15, lamp=1.0, night=1.0, moon=dict(el=38, az=-14, c='#8aa4ff', w=1.0)),
]
def setv(mat, label, v):
    for nd in mat.node_tree.nodes:
        if nd.label == label: nd.outputs[0].default_value = v
def apply(h):
    d = vec_sun(h['el'], h['az']) if not h['moon'] else vec_sun(h['moon']['el'], h['moon']['az'])
    sun_o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    sunl.color = hexc(h['sun'] if not h['moon'] else h['moon']['c']); sunl.energy = h['sunw'] if not h['moon'] else h['moon']['w']
    sk = skyr.color_ramp; sk.elements[0].position = 0; sk.elements[0].color = (*hexc(h['hor']), 1); sk.elements[1].position = 1; sk.elements[1].color = (*hexc(h['zen']), 1)
    glc.outputs[0].default_value = (*hexc(h['glow']), 1); gl_.inputs[1].default_value = 5.0; glk.inputs[1].default_value = h['glw']; dotn.inputs[1].default_value = (d.x, d.y, d.z)
    bg.inputs['Strength'].default_value = h['skyw']
    fill.color = hexc(h['fill']); fill.energy = h['fillw']; portal.energy = 0
    s.view_settings.exposure = h['exp']
    setv(wlit, 'winlit', 14.0 * h['night'])
    le = h['lamp']; lampL.energy = 40 * le; setv(bulb, 'bulb', 60 * le); setv(shade, 'shade glow', 7.5 * le)
    if fog: fog.data.materials[0].node_tree.nodes[0].inputs['Density'].default_value = float(OPT['fog']) * (0.0 if h['moon'] else 1.0) * (1.0 + (1 if h['el'] < 8 else 0))
    # the sun patch, where the window falls on the table
    pts = []
    if not h['moon']:
        for (py, pz) in [(WIN['y0'], WIN['z0']), (WIN['y1'], WIN['z0']), (WIN['y1'], WIN['z1']), (WIN['y0'], WIN['z1'])]:
            p = Vector((WALL_X, py, pz)); t = (p.z - TABLE_Z) / d.z
            q = p - d * t
            pts.append(q)
    return pts

bpy.context.view_layer.update()
def project(p):
    v = world_to_camera_view(s, cam, Vector(p)); return [round(v.x, 4), round(1 - v.y, 4)]
info = {'window': [project((WALL_X, py, pz)) for py, pz in [(WIN['y0'], WIN['z0']), (WIN['y1'], WIN['z0']), (WIN['y1'], WIN['z1']), (WIN['y0'], WIN['z1'])]],
        'lampTop': project((LX, LY, LZ + 0.37)), 'lampBase': project((LX, LY, LZ)), 'lampShade': project((LX, LY, LZ + 0.27)), 'bowl': project((0.02, 0.5, LZ + 0.05)), 'pitcher': project((-0.46, 0.8, LZ + 0.15)), 'hours': {}}
which = [int(x) for x in OPT['hours'].split(',')] if 'hours' in OPT else range(len(HOURS))
if 'test' in OPT: s.render.resolution_percentage = 45; s.cycles.samples = min(s.cycles.samples, 48)
outdir = '.cache/room'
for i in which:
    h = HOURS[i]; poly = apply(h)
    info['hours'][h['name']] = {'time': h['time'], 'patch': [project(p) for p in poly]}
    save(f"{outdir}/{i}-{h['name']}.png")
with open(os.path.join(ROOT, outdir, 'room.json' if len(list(which)) == 6 else 'room-part.json'), 'w') as f: json.dump(info, f)
