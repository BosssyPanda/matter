# Shadow board: six real tools, their shadows, their painted outlines, the hooks they rest on, and the painted wall they hang on.
# node scripts/blend.mjs studio/parts/shadow-board.py <mode> [only=hammer,brace] [quick]
#   preview   all tools on a grey wall at test positions, one picture, to judge the modelling (writes .cache/studio/shadow-board/preview.png)
#   tools     per tool: beauty, near shadow, far shadow, outline, pegs, hit shape   -> public/assets/parts/shadow-board/
#   board     the wall as a grey light picture (the page paints it), and the screws
# Camera: orthographic, straight onto the wall. 1 unit = 1 cm. 20 px per cm for tools. Lamp: one big softbox, top left, 44 degrees up.
# Every tool is built flat on its back (z = 0 is the face against the hooks), turned to its hanging angle and centred on the origin.
import sys, os, json, math, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
import numpy as np
from mathutils import Vector, Quaternion, Matrix

PAR = dict(a.split('=') for a in ARGS if '=' in a)
MODE = next((a for a in ARGS if a in ('preview', 'tools', 'board', 'screws')), 'preview')
QUICK = 'quick' in ARGS
SH_ONLY = 'shadowsonly' in ARGS
ONLY = PAR['only'].split(',') if 'only' in PAR else None
TMP = os.path.join(ROOT, '.cache/studio/shadow-board'); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(ROOT, 'public/assets/parts/shadow-board') if not QUICK else os.path.join(TMP, 'quick'); os.makedirs(OUT, exist_ok=True)
MANI = os.path.join(TMP, 'manifest.json')
manifest = json.load(open(MANI)) if os.path.exists(MANI) else {}
T0 = time.time()
def tick(m): print('MATTER t', m, round(time.time() - T0, 1), flush=True)

WALL_W, WALL_H = 118.75, 62.5          # cm, what the camera sees (1900 x 1000 units of 16 per cm)
PPC = 20                                # pixels per cm for tools
PCT = int(PAR['pct']) if 'pct' in PAR else (40 if QUICK else 125)              # render percentage of 1900 x 1000
PCT_FULL = PCT
Z0 = 3.4                                # the back of every tool stands this far off the wall
HF = 10.0                               # how far a lifted tool is from the wall for the far shadow
KEY_AT = (-96.7, 81.3, 113.7)
BLUE = '#1E4E8C'

# ---------------------------------------------------------------- node helpers
def N(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def Lk(t, a, b): t.links.new(a, b)
def put(t, sock, v):
    if isinstance(v, (int, float)): sock.default_value = v
    elif isinstance(v, (tuple, list)): sock.default_value = (*v, 1) if len(v) == 3 else v
    else: Lk(t, v, sock)
def MA(t, op, a=None, b=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is not None: put(t, n.inputs[i], v)
    return n.outputs[0]
def MX(t, fac, a, b):
    n = N(t, 'ShaderNodeMix', data_type='RGBA'); put(t, n.inputs[0], fac); put(t, n.inputs[6], a); put(t, n.inputs[7], b); return n.outputs[2]
def cramp(t, fac, stops):
    n = t.nodes.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
    e[0].position = stops[0][0]; e[0].color = (*stops[0][1], 1); e[-1].position = stops[-1][0]; e[-1].color = (*stops[-1][1], 1)
    for p, c in stops[1:-1]: x = e.new(p); x.color = (*c, 1)
    Lk(t, fac, n.inputs['Fac']); return n.outputs['Color']
def noise(t, vec, sc, det=3, rg=.5, dist=0.0):
    n = N(t, 'ShaderNodeTexNoise', Scale=sc, Detail=det, Roughness=rg, Distortion=dist); Lk(t, vec, n.inputs['Vector']); return n.outputs['Fac']
def mapping(t, vec, scale=(1, 1, 1), loc=(0, 0, 0)):
    m = N(t, 'ShaderNodeMapping'); m.inputs['Scale'].default_value = scale; m.inputs['Location'].default_value = loc; Lk(t, vec, m.inputs['Vector']); return m.outputs['Vector']
def edge_mask(t, radius=0.05, k=8):
    bv = N(t, 'ShaderNodeBevel', Radius=radius); bv.samples = 8
    gn = N(t, 'ShaderNodeNewGeometry'); dt = N(t, 'ShaderNodeVectorMath', operation='DOT_PRODUCT')
    Lk(t, bv.outputs['Normal'], dt.inputs[0]); Lk(t, gn.outputs['Normal'], dt.inputs[1])
    return MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', 1.0, dt.outputs['Value']), k, True)
def smooth(t, x, a, b): return MA(t, 'SMOOTH_MIN', x, x) if False else MA(t, 'DIVIDE', MA(t, 'SUBTRACT', MA(t, 'MAXIMUM', MA(t, 'MINIMUM', x, b), a), a), b - a)
def newmat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m
def BSDF(m): return m.node_tree.nodes['Principled BSDF']
def lin(h): return hexc(h)

# ---------------------------------------------------------------- materials
def steel(name, base=(0.50, 0.51, 0.53), bright=(0.86, 0.87, 0.89), rough=0.30, stretch=(0.25, 30, 30), brushed=0.10, edge_r=0.05, edge_k=8, vary=0.12, pit=0.0):
    m = newmat(name); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    mp = mapping(t, tc.outputs['Object'], stretch)
    st = noise(t, mp, 16, 4, .55); big = noise(t, tc.outputs['Object'], .23, 3, .5)
    edge = edge_mask(t, edge_r, edge_k)
    lo = tuple(c * (1 - vary) for c in base); hi = tuple(min(1, c * (1 + vary * .5)) for c in base)
    body = MX(t, big, lo, hi)
    if pit: body = MX(t, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', noise(t, tc.outputs['Object'], 9, 6, .7), .55, True), pit * 6, True), body, tuple(c * .25 for c in base))
    col = MX(t, edge, body, bright)
    r = MA(t, 'ADD', rough, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', st, .5), brushed))
    r = MA(t, 'ADD', MA(t, 'MULTIPLY', r, MA(t, 'SUBTRACT', 1.0, edge)), MA(t, 'MULTIPLY', .13, edge))
    Lk(t, col, b.inputs['Base Color']); Lk(t, r, b.inputs['Roughness']); b.inputs['Metallic'].default_value = 1.0
    bp = N(t, 'ShaderNodeBump', Strength=0.25, Distance=0.006); Lk(t, st, bp.inputs['Height']); Lk(t, bp.outputs['Normal'], b.inputs['Normal'])
    return m

def brass(name, rough=0.30):
    m = newmat(name); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    mp = mapping(t, tc.outputs['Object'], (1, 22, 22)); st = noise(t, mp, 20, 3, .5); big = noise(t, tc.outputs['Object'], .6, 3, .5)
    edge = edge_mask(t, 0.04, 8)
    body = MX(t, big, (0.62, 0.40, 0.12), (0.80, 0.55, 0.19))
    Lk(t, MX(t, edge, body, (0.93, 0.74, 0.36)), b.inputs['Base Color'])
    Lk(t, MA(t, 'ADD', rough, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', st, .5), .16)), b.inputs['Roughness']); b.inputs['Metallic'].default_value = 1.0
    bp = N(t, 'ShaderNodeBump', Strength=0.2, Distance=0.005); Lk(t, st, bp.inputs['Height']); Lk(t, bp.outputs['Normal'], b.inputs['Normal'])
    return m

def wood(name, light, dark, rough=0.42, coat=0.18, stretch=(0.22, 5, 5), rings=3.0, hand=None, dents=0.5, pore=1.0, ringmix=0.55, bump=0.5):
    m = newmat(name); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    mp = mapping(t, tc.outputs['Object'], stretch)
    streak = noise(t, mp, 1.0, 6, .6, 0.3)
    wv = N(t, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='Y', Scale=rings, Distortion=3.0, Detail=2.0); wv.inputs['Detail Roughness'].default_value = 0.6
    Lk(t, mapping(t, tc.outputs['Object'], (1, 1, 1)), wv.inputs['Vector'])
    gr = MA(t, 'ADD', MA(t, 'MULTIPLY', streak, 1 - ringmix), MA(t, 'MULTIPLY', wv.outputs['Fac'], ringmix))
    pores = noise(t, mapping(t, tc.outputs['Object'], (0.5, 40, 40)), 12, 2, .5)
    col = cramp(t, gr, [(0.25, light), (0.5, tuple(a * .5 + b_ * .5 for a, b_ in zip(light, dark))), (0.8, dark)])
    col = MX(t, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', pores, .5, True), 3.0 * pore), col, tuple(c * .55 for c in dark))
    if hand:  # darker where hands hold it: along local x
        sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs[0])
        x = sp.outputs['X']
        k = MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', 1.0, MA(t, 'ABSOLUTE', MA(t, 'DIVIDE', MA(t, 'SUBTRACT', x, hand[0]), hand[1]))), 1.0, True), hand[2], True)
        col = MX(t, k, col, tuple(c * .42 for c in dark))
    vor = N(t, 'ShaderNodeTexVoronoi', Scale=1.1); Lk(t, tc.outputs['Object'], vor.inputs['Vector'])
    dn = MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', 1.0, MA(t, 'DIVIDE', vor.outputs['Distance'], 0.14, True)), MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', noise(t, tc.outputs['Object'], .9, 2, .5), .52), 12, True), True)
    dent = MA(t, 'MULTIPLY', dn, 4 * dents, True)
    col = MX(t, MA(t, 'MULTIPLY', dent, .7), col, tuple(c * .5 for c in dark))
    Lk(t, col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = 0.22
    h = MA(t, 'SUBTRACT', MA(t, 'ADD', MA(t, 'MULTIPLY', pores, 0.4 * pore), MA(t, 'MULTIPLY', streak, .5)), MA(t, 'MULTIPLY', dent, 1.6))
    bp = N(t, 'ShaderNodeBump', Strength=bump, Distance=0.012); Lk(t, h, bp.inputs['Height']); Lk(t, bp.outputs['Normal'], b.inputs['Normal'])
    return m

def lacquer(name, paint, under, rough=0.24, wear=0.55):
    """Lacquer over wood or iron. Worn through at the edges and in a few chips."""
    m = newmat(name); t = m.node_tree; t.nodes.clear(); tc = N(t, 'ShaderNodeTexCoord'); out = N(t, 'ShaderNodeOutputMaterial')
    p = N(t, 'ShaderNodeBsdfPrincipled'); u = N(t, 'ShaderNodeBsdfPrincipled'); mix = N(t, 'ShaderNodeMixShader')
    big = noise(t, tc.outputs['Object'], .5, 3, .5); fine = noise(t, mapping(t, tc.outputs['Object'], (.5, 6, 6)), 5, 4, .6)
    Lk(t, MX(t, big, tuple(c * .8 for c in paint), tuple(min(1, c * 1.1) for c in paint)), p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough; p.inputs['Coat Weight'].default_value = 0.6; p.inputs['Coat Roughness'].default_value = 0.08
    Lk(t, MA(t, 'ADD', .08, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', 1.0, MA(t, 'MULTIPLY', fine, 1.5, True)), .1)), p.inputs['Coat Roughness']) if False else None
    u.inputs['Base Color'].default_value = (*under, 1); u.inputs['Roughness'].default_value = 0.5
    edge = edge_mask(t, 0.04, 6)
    chips = MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', noise(t, tc.outputs['Object'], 2.2, 5, .6), .62, True), 9, True)
    fac = MA(t, 'MULTIPLY', MA(t, 'ADD', MA(t, 'MULTIPLY', edge, wear * 1.7), chips), 1.0, True)
    bp = N(t, 'ShaderNodeBump', Strength=0.35, Distance=0.01); Lk(t, MA(t, 'ADD', fine, MA(t, 'MULTIPLY', fac, -1.0)), bp.inputs['Height'])
    Lk(t, bp.outputs['Normal'], p.inputs['Normal']); Lk(t, bp.outputs['Normal'], u.inputs['Normal'])
    Lk(t, fac, mix.inputs['Fac']); Lk(t, p.outputs['BSDF'], mix.inputs[1]); Lk(t, u.outputs['BSDF'], mix.inputs[2]); Lk(t, mix.outputs['Shader'], out.inputs['Surface'])
    return m

def japan(name):
    """Black cast-iron japanning: glossy, chipped to bare iron and a little rust at the edges."""
    return lacquer(name, lin('#0f2f26'), (0.14, 0.12, 0.10), rough=0.2, wear=0.7)

def flat(name, color, rough=0.5):
    m = newmat(name); b = BSDF(m); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; return m

def boxwood(name, seg_w):
    """Pale yellow boxwood with fine grain and a printed scale on both edges. Local x runs along the length."""
    m = wood(name, lin('#e8cf93'), lin('#b8893f'), rough=0.38, coat=0.25, stretch=(0.3, 9, 9), rings=2.5, ringmix=.4, dents=0.25, pore=0.6, bump=.25)
    t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord'); sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs[0])
    x, y = sp.outputs['X'], sp.outputs['Y']
    ay = MA(t, 'ABSOLUTE', y)
    mm = MA(t, 'MULTIPLY', MA(t, 'LESS_THAN', MA(t, 'FRACT', MA(t, 'MULTIPLY', x, 10.0)), 0.16), MA(t, 'GREATER_THAN', ay, seg_w * .5 - .30))
    cm = MA(t, 'MULTIPLY', MA(t, 'LESS_THAN', MA(t, 'FRACT', x), 0.07), MA(t, 'GREATER_THAN', ay, seg_w * .5 - .52))
    mid = MA(t, 'MULTIPLY', MA(t, 'LESS_THAN', MA(t, 'ABSOLUTE', MA(t, 'SUBTRACT', MA(t, 'FRACT', MA(t, 'MULTIPLY', x, 2.0)), .5)), 0.04), MA(t, 'GREATER_THAN', ay, seg_w * .5 - .40))
    tick = MA(t, 'MINIMUM', MA(t, 'MAXIMUM', MA(t, 'MAXIMUM', mm, cm), mid), 1.0)
    tick = MA(t, 'MULTIPLY', tick, MA(t, 'LESS_THAN', MA(t, 'ABSOLUTE', MA(t, 'SUBTRACT', x, seg_w * 0)), 400))
    link = b.inputs['Base Color'].links[0].from_socket
    Lk(t, MX(t, MA(t, 'MULTIPLY', tick, 0.92), link, (0.012, 0.01, 0.008)), b.inputs['Base Color'])
    return m

# ---------------------------------------------------------------- geometry helpers
def mk(name, vs, fs, mat=None):
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.validate(); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    if mat: me.materials.append(mat)
    return o

def finish(o, bevel=0.0, segs=3, ang=35, sharp=40):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    if bevel:
        md = o.modifiers.new('Bv', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(ang)
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.shade_smooth()
    try: o.data.set_sharp_from_angle(angle=math.radians(sharp))
    except Exception: pass
    o.select_set(False); return o

def prism(pts, z0, z1, mat, bevel=0.1, name='Prism', segs=3):
    """A flat shape pulled up from z0 to z1. pts: (x, y) going round."""
    bm = bmesh.new(); vs = [bm.verts.new((x, y, z0)) for x, y in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, z1 - z0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat)
    return finish(o, bevel, segs)

def circ(cx, cy, r, n=64): return [(cx + r * math.cos(2 * math.pi * i / n), cy + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
def arc(cx, cy, r, a0, a1, n=12): return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
def rrect(x0, y0, x1, y1, r, n=6):
    return arc(x1 - r, y1 - r, r, 0, 90, n) + arc(x0 + r, y1 - r, r, 90, 180, n) + arc(x0 + r, y0 + r, r, 180, 270, n) + arc(x1 - r, y0 + r, r, 270, 360, n)
def catmull(pts, n=8):
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(n):
            t = k / n; t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in range(2)))
    out.append(pts[-1]); return out

def lathe_x(profile, mat, at=(0, 0, 0), axis='x', steps=96, name='Turned'):
    """profile: (radius, distance along the axis). Axis x (default), y or z. at: where distance 0 stands."""
    o = lathe([(r, d) for r, d in profile], (0, 0, 0), mat, steps, name)
    bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    if axis == 'x': o.rotation_euler = (0, math.radians(90), 0)
    elif axis == 'y': o.rotation_euler = (math.radians(-90), 0, 0)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.transform_apply(rotation=True); o.select_set(False)
    o.location = at; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.shade_smooth(); o.select_set(False)
    try: o.data.set_sharp_from_angle(angle=math.radians(50))
    except Exception: pass
    return o

def smoothstep_interp(xs, ys, x):
    if x <= xs[0]: return ys[0]
    if x >= xs[-1]: return ys[-1]
    for i in range(len(xs) - 1):
        if xs[i] <= x <= xs[i + 1]:
            u = (x - xs[i]) / (xs[i + 1] - xs[i]); u = u * u * (3 - 2 * u); return ys[i] + (ys[i + 1] - ys[i]) * u

def loft_x(secs, mat, cz, seg=36, name='Loft'):
    """secs: (x, width across y, thickness z). Superellipse sections along x; the ends close in a dome."""
    vs, fs = [], []
    for x, w, t in secs:
        for k in range(seg):
            a = 2 * math.pi * k / seg; c, s = math.cos(a), math.sin(a)
            e = 2.6; vs.append((x, w / 2 * math.copysign(abs(c) ** (2 / e), c), cz + t / 2 * math.copysign(abs(s) ** (2 / e), s)))
    n = len(secs)
    for i in range(n - 1):
        for k in range(seg): j = (k + 1) % seg; fs.append((i * seg + k, i * seg + j, (i + 1) * seg + j, (i + 1) * seg + k))
    vs.append((secs[0][0], 0, cz)); vs.append((secs[-1][0], 0, cz)); a0, a1 = len(vs) - 2, len(vs) - 1
    for k in range(seg): j = (k + 1) % seg; fs.append((a0, j, k)); fs.append((a1, (n - 1) * seg + k, (n - 1) * seg + j))
    o = mk(name, vs, fs, mat); return o

def rod(points, radius, mat, rr=1.6, name='Rod'):
    """A round bar along a polyline with rounded corners."""
    pts = [Vector(p) for p in points]; out = [pts[0]]
    for i in range(1, len(pts) - 1):
        a, b, c = pts[i - 1], pts[i], pts[i + 1]; d1 = (a - b).normalized(); d2 = (c - b).normalized()
        ang = d1.angle(d2); t = min(rr / math.tan(ang / 2), (a - b).length * .49, (c - b).length * .49)
        p1, p2 = b + d1 * t, b + d2 * t
        for k in range(9):
            u = k / 8; q = (1 - u) ** 2 * p1 + 2 * u * (1 - u) * b + u ** 2 * p2; out.append(q)
    out.append(pts[-1])
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; sp = cu.splines.new('POLY'); sp.points.add(len(out) - 1)
    for p, q in zip(sp.points, out): p.co = (q.x, q.y, q.z, 1)
    cu.bevel_depth = radius; cu.bevel_resolution = 8; cu.use_fill_caps = True; cu.resolution_u = 4
    o = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(o); cu.materials.append(mat); return o

def boolean(a, b, op='UNION'):
    md = a.modifiers.new('B', 'BOOLEAN'); md.operation = op; md.object = b; md.solver = 'EXACT'
    bpy.context.view_layer.objects.active = a; bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.data.objects.remove(b, do_unlink=True); return a

# ---------------------------------------------------------------- the tools. Each returns (objects, hanging angle in degrees). x along the length, z up from the back.
def tool_hammer():
    ash = wood('ash', lin('#d3b185'), lin('#94673c'), rough=0.40, coat=0.2, stretch=(0.18, 6, 6), rings=2.6, hand=(14, 9, 0.55), dents=0.7)
    forged = steel('forged', base=(0.085, 0.09, 0.098), bright=(0.78, 0.79, 0.81), rough=0.42, stretch=(1, 6, 6), brushed=0.12, edge_r=0.07, edge_k=9, vary=0.25, pit=0.5)
    ground = steel('ground', base=(0.60, 0.61, 0.63), bright=(0.9, 0.91, 0.93), rough=0.22, stretch=(0.15, 4, 40), brushed=0.14, edge_r=0.05)
    HX, CZ = 32.4, 1.75; objs = []
    xs = [0, 1.5, 6, 12, 20, 27, 31]; ws = [3.5, 3.6, 3.0, 2.6, 2.5, 2.7, 2.9]; ts = [2.5, 2.7, 2.5, 2.3, 2.3, 2.6, 2.9]
    secs = [(-0.0, 0.5, 0.4)] + [(0.18, 2.0, 1.7)] + [(x, smoothstep_interp(xs, ws, x), smoothstep_interp(xs, ts, x)) for x in np.arange(0.5, 33.5, 0.75)]
    secs[1] = (0.15, 2.6, 2.0); secs[0] = (-0.15, 0.9, 0.7)
    objs.append(loft_x(secs, ash, CZ, 40, 'Handle'))
    objs.append(finish(prism(rrect(HX - 1.9, -2.5, HX + 1.9, 2.9, 0.7), CZ - 1.8, CZ + 1.8, forged, 0.55, 'Cheek', 4)))
    face = lathe_x([(0, -2.0), (2.0, -2.0), (2.05, -3.0), (1.75, -3.7), (1.52, -4.3), (1.5, -6.3), (1.38, -6.62), (1.0, -6.8), (0.0, -6.82)], ground, (HX, 0, CZ), 'y', 96); objs.append(face)
    R = 10.0; cx, cy = HX - R, 1.4; pts_o, pts_i = [], []
    for i in range(0, 41):
        a = math.radians(i * 52 / 40); u = i / 40; w = 1.9 * (1 - u) ** 0.8 + 0.28 * u
        pts_o.append((cx + (R + w) * math.cos(a), cy + (R + w) * math.sin(a))); pts_i.append((cx + (R - w) * math.cos(a), cy + (R - w) * math.sin(a)))
    claw = prism(pts_o + pts_i[::-1], CZ - 1.35, CZ + 1.35, forged, 0.5, 'Claw', 4); objs.append(claw)
    return objs, 90.0

def tool_brace():
    nickel = steel('nickel', base=(0.66, 0.67, 0.68), bright=(0.93, 0.94, 0.95), rough=0.17, stretch=(.15, 18, 18), brushed=.12, edge_r=0.05, vary=0.1)
    br = brass('brass'); dk = wood('rosewood', lin('#5a2a1c'), lin('#2a100a'), rough=0.34, coat=0.3, stretch=(.3, 5, 5), rings=2.8, dents=0.6, ringmix=.5)
    ash = wood('ash2', lin('#cfa878'), lin('#8e603a'), rough=0.4, coat=0.2, stretch=(.2, 5, 5), rings=2.8, dents=0.6)
    objs = []; Zc = 2.2; S = 9.8; a, b = 12.5, 25.5
    objs.append(rod([(5.5, 0, Zc), (a, 0, Zc), (a, S, Zc), (b, S, Zc), (b, 0, Zc), (b + 4.5, 0, Zc)], 0.52, nickel, 1.9, 'Crank'))
    objs.append(lathe_x([(0, 0), (0.95, 0), (1.12, .5), (1.4, 1.8), (1.78, 4.2), (1.9, 6.0), (1.78, 8.0), (1.4, 9.6), (1.12, 10.6), (0.95, 11.0), (0, 11.0)], ash, (a + 1.0, S, Zc), 'x', 80))
    objs.append(lathe_x([(0.62, 0), (1.12, 0), (1.12, .45), (0.62, .45)], br, (a + 0.55, S, Zc), 'x', 48)); objs.append(lathe_x([(0.62, 0), (1.05, 0), (1.05, .45), (0.62, .45)], br, (b - 1.0, S, Zc), 'x', 48))
    objs.append(lathe_x([(0, 0), (2.5, 0), (3.35, .35), (3.5, 1.4), (3.2, 2.9), (2.2, 4.1), (0.0, 4.9)], dk, (b + 2.4, 0, Zc), 'x', 96))
    objs.append(lathe_x([(1.0, 0), (2.7, 0), (2.7, .5), (1.0, .5)], br, (b + 2.0, 0, Zc), 'x', 64))
    objs.append(lathe_x([(0, 0), (1.35, 0), (1.9, 1.4), (2.05, 3.2), (2.15, 3.3), (2.15, 6.2), (2.0, 6.3), (2.0, 7.2)], nickel, (-2.0, 0, Zc), 'x', 96))
    objs.append(lathe_x([(1.7, 7.0), (2.45, 7.0), (2.45, 7.9), (1.7, 7.9)], br, (-2.0, 0, Zc), 'x', 64))
    objs.append(lathe_x([(0, 0.0), (0.7, 0), (0.7, .1)], flat('hole', (0.004, 0.004, 0.004), .8), (-2.05, 0, Zc), 'x', 32))
    return objs, 4.0

def tool_plane():
    beech = wood('beech', lin('#efd9b0'), lin('#c8a572'), rough=0.46, coat=0.06, stretch=(0.2, 6, 6), rings=2.4, hand=(12, 8, 0.7), dents=0.9, ringmix=0.5, bump=0.5)
    pale = wood('beech2', lin('#e6caa0'), lin('#b88f5c'), rough=0.5, coat=0.05, stretch=(0.22, 5, 5), rings=2.0, dents=0.8, ringmix=0.5, bump=0.5)
    rose = wood('walnut', lin('#6b3a24'), lin('#2e170d'), rough=0.34, coat=0.3, stretch=(.3, 5, 5), rings=3.0, dents=0.7, ringmix=.5, bump=.4)
    iron = steel('iron', base=(0.62, 0.63, 0.65), bright=(0.94, 0.95, 0.96), rough=0.2, stretch=(.2, 14, 14), edge_r=.045)
    brs = brass('brass2'); objs = []
    BH = 6.2
    objs.append(prism(rrect(0, 0, 25.6, BH, 0.55), 0, 5.4, beech, 0.34, 'Body', 4))
    objs.append(prism([(0.25, 0), (25.35, 0), (25.35, 0.5), (0.25, 0.5)], 0, 5.45, pale, 0.2, 'Sole', 2))
    ux, uy = -0.574, 0.819; nx, ny = 0.819, 0.574
    def on(t, o=0.0): return (19.0 + ux * t + nx * o, uy * t + ny * o)
    ipts = [on(7.0), on(15.2), on(15.2, 0.55), on(7.0, 0.55)]
    objs.append(prism(ipts, 0.7, 4.7, iron, 0.06, 'Iron', 2))
    wedge = [(15.2, BH - .05), (19.0, BH - .05), (14.35, 9.3), (13.3, 8.9)]
    objs.append(prism(wedge, 1.0, 4.4, pale, 0.2, 'Wedge', 3))
    objs.append(prism([(13.3, 8.9), (14.35, 9.3), (14.35, 9.8), (13.3, 9.4)], 1.0, 4.4, iron, 0.05, 'Cap', 2))
    objs.append(lathe_x([(0, BH - .1), (0.8, BH - .1), (0.95, BH + .6), (0.7, BH + 1.3), (0.2, BH + 1.5), (0, BH + 1.52)], rose, (23.6, 0, 2.7), 'y', 64))
    outer = catmull([(0.9, BH - .2), (0.5, 8.6), (1.0, 11.9), (2.6, 14.5), (4.8, 15.5), (6.9, 15.0), (8.0, 13.3), (8.5, 10.4), (8.6, BH - .2)], 8)
    inner = catmull([(3.0, BH + .3), (2.9, 9.8), (3.7, 12.2), (5.0, 13.0), (6.2, 12.0), (6.6, 9.4), (6.6, BH + .3)], 8)
    tote = boolean(prism(outer, 1.3, 4.1, rose, 0, 'Tote', 2), prism(inner, 0.5, 5.3, rose, 0, 'Hole', 2), 'DIFFERENCE'); objs.append(finish(tote, 0.34, 3))
    objs.append(lathe_x([(0, 0), (0.62, 0), (0.7, .12), (0.7, .3), (0, .36)], brs, (21.6, 3.0, 5.4), 'z', 32))
    return objs, 0.0

def tool_spanner():
    """A forged combination spanner: a round ring, a domed jaw, a shank with a sunk panel, all grown into each other; the hole and the mouth are cut last and stay crisp."""
    cv = steel('crv', base=(0.55, 0.56, 0.58), bright=(0.95, 0.96, 0.97), rough=0.23, stretch=(.16, 26, 26), brushed=.12, edge_r=.05, vary=.12, pit=.12)
    L = 24.0
    ring = lathe_x([(0, 0), (2.42, 0), (2.58, .22), (2.6, .5), (2.5, .92), (2.28, 1.2), (1.98, 1.34), (1.7, 1.3), (1.3, 1.1), (0, 1.1)], cv, (0, 0, 0), 'z', 120, name='Ring')
    jaw = lathe_x([(0, 0), (2.28, 0), (2.42, .2), (2.45, .45), (2.33, .82), (2.02, 1.08), (1.5, 1.24), (.8, 1.31), (0, 1.33)], cv, (L, 0, 0), 'z', 120, name='Jaw')
    # the shank: a rounded bar, narrower in the middle; its cross-section is a flat-bottomed half oval
    n, k = 60, 30; bm = bmesh.new(); rows = []
    for i in range(n + 1):
        x = L * i / n; u = abs(i / n - .5) * 2; w = .95 + .42 * u ** 1.6; h = .92 + .14 * u ** 2
        rows.append([bm.verts.new((x, w * math.cos(math.pi * q / k) * (1 if 0 < q < k else 1), h * math.sin(math.pi * q / k) ** .62)) for q in range(k + 1)])
    for a, b in zip(rows, rows[1:]):
        for q in range(k): bm.faces.new((a[q], a[q + 1], b[q + 1], b[q]))
        bm.faces.new((a[k], a[0], b[0], b[k]))
    bm.faces.new(rows[0]); bm.faces.new(list(reversed(rows[-1]))); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('Shank'); bm.to_mesh(me); bm.free(); shank = bpy.data.objects.new('Shank', me); bpy.context.collection.objects.link(shank); me.materials.append(cv)
    x0, x1, r0, r1 = 4.6, L - 4.9, .58, .52
    slot = arc(x0, 0, r0, 90, 270, 16) + arc(x1, 0, r1, -90, 90, 16)
    shank = boolean(shank, prism(slot, .62, 2.0, cv, 0, 'Panel', 1), 'DIFFERENCE')
    for o in (ring, jaw, shank): o.select_set(True)
    bpy.context.view_layer.objects.active = shank; bpy.ops.object.join(); a = shank
    md = a.modifiers.new('R', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = .055; md.use_smooth_shade = True; bpy.ops.object.modifier_apply(modifier=md.name)
    md = a.modifiers.new('S', 'SMOOTH'); md.factor = .5; md.iterations = 9; bpy.ops.object.modifier_apply(modifier=md.name)
    star = []
    for i in range(24): ang = 2 * math.pi * i / 24; r = 1.62 if i % 2 == 0 else 1.38; star.append((r * math.cos(ang), r * math.sin(ang)))
    a = boolean(a, prism(star, -0.5, 2.2, cv, 0, 'Hole'), 'DIFFERENCE')
    a = boolean(a, prism([(L - 1.55, -1.0), (L + 3.4, -1.0), (L + 3.4, 1.0), (L - 1.55, 1.0)], -0.5, 2.2, cv, 0, 'Slot'), 'DIFFERENCE')
    return [finish(a, 0.05, 2, 48, 46)], -24.0

def tool_chisel():
    st = steel('blade', base=(0.60, 0.61, 0.63), bright=(0.93, 0.94, 0.95), rough=0.22, stretch=(.15, 3, 40), brushed=.16, edge_r=.04)
    red = lacquer('redlacquer', lin('#D5321F'), lin('#c79a63'), rough=0.2, wear=0.7)
    br = brass('brass3'); objs = []
    bm = bmesh.new(); prof = [(0, 0.0), (13.2, 0.0), (13.2, 0.62), (2.4, 0.62), (0.0, 0.05)]
    vs = [bm.verts.new((x, -1.0, z)) for x, z in prof]; f = bm.faces.new(vs); r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 2.0, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('Blade'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('Blade', me); bpy.context.collection.objects.link(o); me.materials.append(st)
    objs.append(finish(o, 0.07, 2))
    objs.append(lathe_x([(0.05, 12.8), (0.55, 12.8), (0.6, 13.6), (0.95, 14.6), (1.12, 16.4), (1.15, 17.6), (0, 17.6)], st, (0, 0, 0.32), 'x', 72))
    objs.append(lathe_x([(0, 0), (0.95, 0), (1.18, 0.6), (1.42, 2.2), (1.52, 4.6), (1.46, 7.3), (1.3, 9.8), (1.2, 11.0), (1.28, 11.5), (1.18, 12.0), (0.6, 12.3), (0, 12.3)], red, (16.6, 0, 0.32), 'x', 96))
    objs.append(lathe_x([(1.19, 0), (1.3, 0), (1.3, .5), (1.19, .5)], br, (16.5, 0, 0.32), 'x', 64))
    return objs, -28.0

def tool_rule():
    L, W, A = 12.4, 2.1, math.radians(33); T = 0.36
    br = brass('brass4'); objs = []; piv = [(0, 0)]
    for i in range(4): s = 1 if i % 2 == 0 else -1; piv.append((piv[-1][0] + L * math.cos(A), piv[-1][1] + s * L * math.sin(A)))
    for i in range(4):
        (x0, y0), (x1, y1) = piv[i], piv[i + 1]; ang = math.atan2(y1 - y0, x1 - x0)
        pts = arc(L, 0, W / 2, -90, 90, 14) + arc(0, 0, W / 2, 90, 270, 14)
        o = prism(pts, (i % 2) * T, (i % 2) * T + T, boxwood('boxwood%d' % i, W), 0.05, 'Seg%d' % i, 2)
        o.location = (x0, y0, 0); o.rotation_euler = (0, 0, ang); objs.append(o)
        for n in range(1, 12):
            cu = bpy.data.curves.new('n%d' % n, 'FONT'); cu.body = str(n); cu.size = 0.42; cu.align_x = 'CENTER'; cu.align_y = 'CENTER'; cu.extrude = 0.0
            tx = bpy.data.objects.new('n', cu); bpy.context.collection.objects.link(tx); cu.materials.append(flat('print', (0.012, 0.01, 0.008), .6))
            tx.parent = o; tx.location = (n, 0.0, (i % 2) * T + T + 0.004)
    for i, (x, y) in enumerate(piv):
        top = 2 * T + 0.0
        objs.append(lathe_x([(0, 0), (0.64, 0), (0.7, .06), (0.7, .12), (0.2, .16), (0, .2)], br, (x, y, 0), 'z', 48)); objs[-1].location.z = 2 * T + 0.0
        objs.append(lathe_x([(0, 0), (0.2, 0), (0.2, .1), (0.0, .14)], steel('rivet%d' % i), (x, y, 2 * T + 0.2), 'z', 24))
    return objs, -20.0

TOOLS = {'hammer': tool_hammer, 'brace': tool_brace, 'plane': tool_plane, 'spanner': tool_spanner, 'chisel': tool_chisel, 'rule': tool_rule}
ORDER = ['hammer', 'brace', 'rule', 'plane', 'chisel', 'spanner']

# ---------------------------------------------------------------- scene
def scene(blue=True, grey=False):
    s = fresh(1900, 1000, 64, transparent=True, bounces=6)
    s.cycles.device = 'CPU'
    s.render.resolution_percentage = PCT
    sky((0.72, 0.80, 0.92), 0.06)
    k = area(KEY_AT, (0, 0, 0), 1, 150000, (1.0, 0.95, 0.88)); k.data.shape = 'RECTANGLE'; k.data.size = 30; k.data.size_y = 22
    # a graded overhead card that only shows in reflections: bright toward the top left, dim toward the bottom right
    bpy.ops.mesh.primitive_plane_add(size=1, location=(-20, 14, 110)); c = bpy.context.object; c.scale = (170, 120, 1); c.name = 'Card'
    cm = newmat('card'); t = cm.node_tree; t.nodes.clear(); out = N(t, 'ShaderNodeOutputMaterial'); em = N(t, 'ShaderNodeEmission'); tc = N(t, 'ShaderNodeTexCoord')
    sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Generated'], sp.inputs[0])
    g = MA(t, 'MULTIPLY', MA(t, 'ADD', MA(t, 'SUBTRACT', 1.0, sp.outputs['X']), sp.outputs['Y']), .5)
    lp = N(t, 'ShaderNodeLightPath')
    Lk(t, MA(t, 'MULTIPLY', MA(t, 'ADD', .12, MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', g, g), 2.6)), lp.outputs['Is Glossy Ray']), em.inputs['Strength']); em.inputs['Color'].default_value = (1, .98, .95, 1)
    Lk(t, em.outputs['Emission'], out.inputs['Surface']); c.data.materials.append(cm)
    for a in ('visible_camera', 'visible_diffuse', 'visible_shadow', 'visible_transmission', 'visible_volume_scatter'): setattr(c, a, False)
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0)); f = bpy.context.object; f.name = 'Floor'; f.scale = (400, 400, 1)
    fm = newmat('wall'); b = BSDF(fm); b.inputs['Base Color'].default_value = (0.18, 0.18, 0.18, 1) if grey else (*lin(BLUE), 1)
    b.inputs['Roughness'].default_value = 0.36; b.inputs['Coat Weight'].default_value = 0.25; b.inputs['Coat Roughness'].default_value = 0.22
    f.data.materials.append(fm); f.visible_camera = False
    camera((0, 0, 300), (0, 0, 0), lens=50, ortho=WALL_W).data.clip_end = 1000
    return s, f

def standard_view(on):
    v = bpy.context.scene.view_settings
    if on: v.view_transform = 'Standard'; v.look = 'None'
    else: v.view_transform = 'AgX'; v.look = 'AgX - Medium High Contrast'

def ppc(): return 1900 * PCT / 100 / WALL_W

def gray_bytes(png):
    r = subprocess.run(['magick', png, '-alpha', 'extract', '-depth', '8', 'gray:-'], capture_output=True)
    return r.stdout

def bbox_of(png, W, H):
    a = np.frombuffer(gray_bytes(png), dtype=np.uint8).reshape(H, W) > 40
    ys, xs = np.where(a); return a, xs.min(), xs.max() + 1, ys.min(), ys.max() + 1

def border(x0, x1, y0, y1, W, H, pad=0):
    s = bpy.context.scene.render
    x0, y0, x1, y1 = max(0, x0 - pad), max(0, y0 - pad), min(W, x1 + pad), min(H, y1 + pad)
    s.use_border = True; s.use_crop_to_border = True
    s.border_min_x, s.border_max_x, s.border_min_y, s.border_max_y = x0 / W, x1 / W, 1 - y1 / H, 1 - y0 / H
    return x0, x1, y0, y1

def no_border():
    s = bpy.context.scene.render; s.use_border = False; s.use_crop_to_border = False

def webp(png, dst, q=80, alpha_q=85):
    subprocess.run(['cwebp', '-q', str(q), '-alpha_q', str(alpha_q), '-m', '6', '-quiet', png, '-o', dst], check=True)
    return round(os.path.getsize(dst) / 1024, 1)

def region_cm(x0, y0, x1, y1, W, H):
    k = WALL_W / W
    return dict(x=round((x0 - W / 2) * k, 3), y=round((H / 2 - y0) * k, 3), w=round((x1 - x0) * k, 3), h=round((y1 - y0) * k, 3))


def read16(png):
    w, h = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', png], capture_output=True, text=True).stdout.split())
    return np.frombuffer(subprocess.run(['magick', png, '-colorspace', 'Gray', '-depth', '16', 'gray:-'], capture_output=True).stdout, dtype='>u2').reshape(h, w).astype(np.float32) / 65535

def shadow_diff(casters, floor, box, scale, W, H, base):
    """Lights the wall with and without the casters (hidden from the camera, still throwing shadow). Returns the region and the shadow as 0..1."""
    s = bpy.context.scene; r = s.render; v = s.view_settings
    keep = (v.view_transform, v.look, v.exposure, r.film_transparent, r.image_settings.color_depth, r.resolution_percentage, s.cycles.samples, floor.data.materials[0], r.use_border, s.cycles.use_adaptive_sampling, s.cycles.use_denoising)
    grey = flat('grey', (0.4, 0.4, 0.4), 0.9); floor.data.materials[0] = grey; floor.visible_camera = True
    v.view_transform = 'Raw'; v.look = 'None'; r.film_transparent = False; r.image_settings.color_depth = '16'; s.cycles.samples = 512; s.cycles.use_adaptive_sampling = False; s.cycles.use_denoising = False
    x0, x1, y0, y1 = border(*box, W, H); r.resolution_percentage = max(2, int(PCT * scale))
    states = [(o, o.visible_camera, o.hide_render) for o in casters]
    for o in casters: o.visible_camera = False; o.hide_render = True
    pb = base + '-B.png'; v.exposure = 0.0; save(pb); m = float(read16(pb).mean()); v.exposure = math.log2(0.5 / max(m, 1e-4)); save(pb); B = read16(pb)
    for o in casters: o.hide_render = False
    pa = base + '-A.png'; save(pa); A = read16(pa)
    for o, c, hr in states: o.visible_camera, o.hide_render = c, hr
    (v.view_transform, v.look, v.exposure, r.film_transparent, r.image_settings.color_depth, r.resolution_percentage, s.cycles.samples, floor.data.materials[0], r.use_border, s.cycles.use_adaptive_sampling, s.cycles.use_denoising) = keep
    v.exposure = 0.0; floor.visible_camera = False
    return x0, x1, y0, y1, np.clip((1 - A / np.maximum(B, 1e-4) - 0.02) / 0.98, 0, 1)

def alpha_webp(alpha, dst, q):
    h, w = alpha.shape; a8 = (np.clip((alpha - 0.015) / 0.985, 0, 1) * 255 + .5).astype(np.uint8); tmp = dst.replace('.webp', '-a.png'); sp = dst.replace('.webp', '-s.png')
    subprocess.run(['magick', '-size', '%dx%d' % (w, h), '-depth', '8', 'gray:-', '-blur', '0x1.1', tmp], input=a8.tobytes(), check=True)
    subprocess.run(['magick', '-size', '%dx%d' % (w, h), 'xc:black', tmp, '-compose', 'CopyOpacity', '-composite', sp], check=True)
    return webp(sp, dst, q, 70)

def hull(a, step=5):
    ys, xs = np.where(a[::step, ::step]); pts = sorted(set(zip((xs * step).tolist(), (ys * step).tolist())))
    def cross(o, p, q): return (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]

# ---------------------------------------------------------------- build one tool in a fresh scene, turned and centred
def build(name):
    s, floor = scene(); before = set(bpy.data.objects); objs, rot = TOOLS[name]()
    root = bpy.data.objects.new('Tool', None); bpy.context.collection.objects.link(root)
    for o in list(bpy.data.objects):
        if o not in before and o is not root and o.parent is None: o.parent = root
    root.rotation_euler = (0, 0, math.radians(rot)); root.location = (0, 0, Z0)
    return s, floor, root, rot

def all_children(root):
    out = []
    def walk(o):
        for c in o.children: out.append(c); walk(c)
    walk(root); return out

def silhouette(root, W, H, path):
    s = bpy.context.scene; kids = all_children(root)
    white = newmat('white'); t = white.node_tree; t.nodes.clear(); e = N(t, 'ShaderNodeEmission'); o = N(t, 'ShaderNodeOutputMaterial'); Lk(t, e.outputs['Emission'], o.inputs['Surface'])
    v = bpy.context.view_layer; v.material_override = white
    keep = (s.cycles.samples, s.view_settings.view_transform, s.view_settings.look, s.cycles.use_denoising)
    s.cycles.samples = 4; s.cycles.use_denoising = False; s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'
    no_border(); save(path)
    v.material_override = None; s.cycles.samples, s.view_settings.view_transform, s.view_settings.look, s.cycles.use_denoising = keep

def depth_grid():
    """Height of whatever is visible, seen from above, in cm from the wall (0 where nothing is). Whole wall, about 8 pixels a cm."""
    no_border(); p = os.path.join(TMP, 'depth.png'); depth(p, 288, 300)
    w, h = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', p], capture_output=True, text=True).stdout.split())
    g = np.frombuffer(subprocess.run(['magick', p, '-alpha', 'off', '-colorspace', 'Gray', '-depth', '8', 'gray:-'], capture_output=True).stdout, dtype=np.uint8).reshape(h, w).astype(np.float32) / 255 * 12.0
    return g, w / WALL_W

def lamp_samples(n=5):
    kp = Vector(KEY_AT); nr = (-kp).normalized(); e1 = nr.cross(Vector((0, 0, 1))).normalized(); e2 = nr.cross(e1).normalized(); out = []
    for a in range(n):
        for b in range(n): out.append(np.array(kp + e1 * (((a + .5) / n - .5) * 30) + e2 * (((b + .5) / n - .5) * 22)))
    return np.array(out)

def boxblur(a, r):
    r = max(1, int(r))
    for ax in (0, 1):
        for _ in range(3):
            c = np.cumsum(np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in range(2)], mode='edge'), axis=ax)
            a = (np.take(c, range(2 * r + 1, c.shape[ax]), axis=ax) - np.take(c, range(0, c.shape[ax] - 2 * r - 1), axis=ax)) / (2 * r + 1)
    return a

def cast(top, bot, ppd, box_cm, lift=0.0, key=0.80, ao=0.26):
    """The shadow of a slab (underside at height bot, top surface top) on the wall, by marching rays to 25 points of the lamp."""
    hh, ww = top.shape
    x0, x1, y0, y1 = box_cm
    j0, j1 = max(0, int((x0 + WALL_W / 2) * ppd)), min(ww, int((x1 + WALL_W / 2) * ppd)); i0, i1 = max(0, int((WALL_H / 2 - y1) * ppd)), min(hh, int((WALL_H / 2 - y0) * ppd))
    ii, jj = np.mgrid[i0:i1, j0:j1]; X = ((jj + .5) / ppd - WALL_W / 2).ravel(); Y = (WALL_H / 2 - (ii + .5) / ppd).ravel()
    P = np.stack([X, Y, np.zeros_like(X)], 1).astype(np.float32); tp = np.where(top > 0.03, top + lift, 0.0).astype(np.float32)
    zmax = float(tp.max()) + 0.1; hits = np.zeros(len(X), np.float32); smp = lamp_samples(5); ds = 0.16
    for Q in smp:
        d = Q.astype(np.float32) - P; d /= np.linalg.norm(d, axis=1, keepdims=True); hit = np.zeros(len(X), bool); t = ds; tmax = zmax / max(0.25, float(d[:, 2].min()))
        while t < tmax:
            r = P + d * t
            ix = np.clip(((r[:, 0] + WALL_W / 2) * ppd).astype(np.int32), 0, ww - 1); iy = np.clip(((WALL_H / 2 - r[:, 1]) * ppd).astype(np.int32), 0, hh - 1)
            hit |= (r[:, 2] < tp[iy, ix]) & (r[:, 2] > bot); t += ds
        hits += hit
    a = (key * hits / len(smp)).reshape(i1 - i0, j1 - j0)
    fp = (tp[i0:i1, j0:j1] > 0).astype(np.float32); a = np.maximum(a, ao * math.exp(-lift / 2.2) * boxblur(fp, 1.1 * ppd))
    return j0 / ppd - WALL_W / 2, WALL_H / 2 - i0 / ppd, (j1 - j0) / ppd, (i1 - i0) / ppd, a

def shadow_webp(top, bot, ppd, box_cm, lift, dst, q, key=0.80):
    x, y, w, h, a = cast(top, bot, ppd, box_cm, lift, key=key)
    kb = alpha_webp(a, dst, q); return dict(file=os.path.basename(dst), kb=kb, x=round(x, 3), y=round(y, 3), w=round(w, 3), h=round(h, 3))

def run_tool(name):
    W, H = int(1900 * PCT / 100), int(1000 * PCT / 100); P = ppc(); rs = PCT / 100
    s, floor, root, rot = build(name); sil = os.path.join(TMP, name + '-sil.png')
    silhouette(root, W, H, sil); a, x0, x1, y0, y1 = bbox_of(sil, W, H)
    cx, cy = (x0 + x1) / 2 - W / 2, H / 2 - (y0 + y1) / 2; root.location = (-cx / P, -cy / P, Z0)
    bpy.context.view_layer.update(); silhouette(root, W, H, sil); a, x0, x1, y0, y1 = bbox_of(sil, W, H)
    tick('%s silhouette %dx%d cm' % (name, (x1 - x0) / P, (y1 - y0) / P))
    ent = dict(manifest.get(name, {})) if SH_ONLY else dict(rot=rot, size=[round((x1 - x0) / P, 2), round((y1 - y0) / P, 2)])
    cols = np.where(a.any(axis=0))[0]; lowest = {c: np.where(a[:, c])[0].max() for c in cols}
    xa, xb = x0 + (x1 - x0) * 0.2, x0 + (x1 - x0) * 0.8; pegs = []
    for xt in (xa, xb):
        c = min(lowest, key=lambda k: abs(k - xt)); pegs.append(((c - W / 2) / P, (H / 2 - lowest[c]) / P))
    ent['pegs'] = [[round(px, 2), round(py, 2)] for px, py in pegs]
    kids = all_children(root); floor.visible_camera = False; standard_view(False)
    if not SH_ONLY:
        bx0, bx1, by0, by1 = border(x0, x1, y0, y1, W, H, pad=int(0.5 * P))
        png = os.path.join(TMP, name + '.png'); save(png); k = webp(png, os.path.join(OUT, name + '.webp'), 80, 90)
        ent['tool'] = dict(file=name + '.webp', kb=k, **region_cm(bx0, by0, bx1, by1, W, H))
        hl = hull(a[by0:by1, bx0:bx1]); ent['hull'] = [[round(p[0] / (bx1 - bx0) * 100, 1), round(p[1] / (by1 - by0) * 100, 1)] for p in hl]
        tick('%s beauty %s kb' % (name, k))
    # ---- shadows: the height of the tool seen from above, then rays to the lamp
    top, ppd = depth_grid(); xl, xr, yt, yb = (x0 - W / 2) / P, (x1 - W / 2) / P, (H / 2 - y0) / P, (H / 2 - y1) / P
    for nm, lift, q, key in (('sh', 0.0, 68, 0.80), ('far', HF, 60, 0.58)):
        reach = (float(top.max()) + lift) * 1.25 + 2.5
        ent[nm] = shadow_webp(top, Z0 + lift, ppd, (xl - 1.5, xr + reach, yb - reach, yt + 1.0), lift, os.path.join(OUT, name + '-' + nm + '.webp'), q, key); tick('%s shadow %s %s kb' % (name, nm, ent[nm]['kb']))
    # ---- the hooks themselves, each with its own shadow on the wall
    for o in kids: o.hide_render = True
    steelp = steel('peg', base=(0.58, 0.59, 0.61), bright=(0.9, 0.91, 0.93), rough=0.3, stretch=(1, 20, 20), edge_r=0.04)
    pegobjs = [lathe_x([(0, 0), (1.0, 0), (1.0, 0.18), (0.62, 0.24), (0.55, Z0 - 0.5), (0.5, Z0 - 0.2), (0.34, Z0 - 0.05), (0, Z0 - 0.02)], steelp, (px, py - 0.2, 0), 'z', 64, name='Peg') for (px, py) in pegs]
    pegfiles = []
    for i, (px, py) in enumerate(pegs):
        for j, o in enumerate(pegobjs): o.hide_render = (j != i)
        box = (int(px * P + W / 2 - 3.2 * P), int(px * P + W / 2 + 5.0 * P), int(H / 2 - py * P - 3.2 * P), int(H / 2 - py * P + 5.0 * P))
        pt, ppd = depth_grid(); bx = ((box[0] - W / 2) / P, (box[1] - W / 2) / P, (H / 2 - box[3]) / P, (H / 2 - box[2]) / P)
        x, y, w, h, al = cast(pt, 0.0, ppd, bx, 0.0)
        alpha_webp(al, os.path.join(TMP, 'pegsh.webp'), 70)
        qx0, qx1, qy0, qy1 = border(*box, W, H); png = os.path.join(TMP, '%s-peg%d.png' % (name, i))
        if not SH_ONLY: save(png)
        # the shadow region and the peg picture cover the same patch of wall (to a pixel): lay one over the other
        sh = os.path.join(TMP, 'pegsh-s.png'); comp = os.path.join(TMP, '%s-peg%d-c.png' % (name, i))
        pw, ph = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', png], capture_output=True, text=True).stdout.split())
        subprocess.run(['magick', png, '(', sh, '-resize', '%dx%d!' % (pw, ph), ')', '-compose', 'DstOver', '-composite', comp], check=True)
        kb = webp(comp, os.path.join(OUT, '%s-peg%d.webp' % (name, i)), 82, 88)
        pegfiles.append(dict(file='%s-peg%d.webp' % (name, i), kb=kb, **region_cm(qx0, qy0, qx1, qy1, W, H)))
    ent['peg'] = pegfiles
    if not SH_ONLY:
        no_border(); x0e, x1e, y0e, y1e = max(0, x0 - 60), min(W, x1 + 60), max(0, y0 - 60), min(H, y1 + 60)
        ow, oh = x1e - x0e, y1e - y0e; gap, stroke = 1.45 * P, 0.46 * P
        crop = os.path.join(TMP, name + '-m.png')
        subprocess.run(['magick', sil, '-alpha', 'extract', '-crop', '%dx%d+%d+%d' % (ow, oh, x0e, y0e), '+repage', '-blur', '0x1.6', '-threshold', '50%', crop], check=True)
        out_png = os.path.join(TMP, name + '-line.png')
        subprocess.run(['magick', crop, '(', '+clone', '-morphology', 'Dilate', 'Disk:%d' % round(gap + stroke), ')', '(', '-clone', '0', '-morphology', 'Dilate', 'Disk:%d' % round(gap), '-negate', ')', '-delete', '0', '-compose', 'Multiply', '-composite', '-blur', '0x0.7', '-level', '0,85%', out_png], check=True)
        lw = os.path.join(TMP, name + '-line-w.png')
        subprocess.run(['magick', '-size', '%dx%d' % (ow, oh), 'xc:white', out_png, '-compose', 'CopyOpacity', '-composite', lw], check=True)
        kb = webp(lw, os.path.join(OUT, name + '-line.webp'), 90, 92)
        ent['line'] = dict(file=name + '-line.webp', kb=kb, **region_cm(x0e, y0e, x1e, y1e, W, H))
    manifest[name] = ent; json.dump(manifest, open(MANI, 'w'), indent=1); tick('%s done' % name)

def run_preview():
    W, H = int(1900 * PCT / 100), int(1000 * PCT / 100)
    s, floor = scene(blue=True)
    spots = dict(hammer=(-40, -3), brace=(-12, 17), rule=(28, 14), plane=(-8, -12), chisel=(20, -6), spanner=(36, -19))
    for n in (ONLY or ORDER):
        before = set(bpy.data.objects); objs, rot = TOOLS[n]()
        root = bpy.data.objects.new('T' + n, None); bpy.context.collection.objects.link(root)
        for o in list(bpy.data.objects):
            if o not in before and o is not root and o.parent is None: o.parent = root
        # approximate centre of the tool, only for the preview
        root.rotation_euler = (0, 0, math.radians(rot)); root.location = (*spots[n], Z0)
    floor.visible_camera = True; standard_view(False)
    save(os.path.join(TMP, 'preview.png'))

def run_board():
    s, floor = scene(grey=True); s.render.resolution_percentage = 100; floor.visible_camera = True; standard_view(True)
    s.cycles.samples = 48; no_border()
    png = os.path.join(TMP, 'light.png'); save(png)
    mean = float(subprocess.run(['magick', png, '-gravity', 'center', '-crop', '1000x500+0+0', '+repage', '-colorspace', 'Gray', '-format', '%[fx:mean]', 'info:'], capture_output=True, text=True).stdout)
    lin_t = 0.5 ** 2.2; lin_m = mean ** 2.2; k = lin_t / lin_m
    subprocess.run(['magick', png, '-colorspace', 'RGB', '-evaluate', 'Multiply', str(k), '-colorspace', 'sRGB', '-colorspace', 'Gray', '-quality', '90', os.path.join(TMP, 'light-n.png')], check=True)
    kb = webp(os.path.join(TMP, 'light-n.png'), os.path.join(OUT, 'light.webp'), 72, 100)
    manifest['light'] = dict(file='light.webp', kb=kb, mean=round(mean, 3), gain=round(k, 3)); json.dump(manifest, open(MANI, 'w'), indent=1); tick('light %s kb mean %s gain %s' % (kb, mean, k))

def run_screws():
    W, H = int(1900 * PCT / 100), int(1000 * PCT / 100); P = ppc(); out = {}
    for i, ang in enumerate((25, 80, 140)):
        s, floor = scene(); zinc = steel('zinc', base=(0.50, 0.52, 0.54), bright=(0.9, 0.91, 0.93), rough=0.34, stretch=(1, 14, 14), edge_r=0.04, pit=0.3)
        h = lathe_x([(0, 0), (1.3, 0), (1.35, .2), (1.15, .62), (0.72, .84), (0, .88)], zinc, (0, 0, 0), 'z', 64, name='Screw')
        sl = prism([(-1.7, -0.17), (1.7, -0.17), (1.7, 0.17), (-1.7, 0.17)], 0.42, 1.2, zinc, 0, 'Slot', 1); sl.rotation_euler[2] = math.radians(ang)
        bpy.context.view_layer.update(); h = boolean(h, sl, 'DIFFERENCE'); finish(h, 0.04, 2)
        box = (int(W / 2 - 3.4 * P), int(W / 2 + 4.6 * P), int(H / 2 - 3.4 * P), int(H / 2 + 4.6 * P))
        top, ppd = depth_grid(); bx = ((box[0] - W / 2) / P, (box[1] - W / 2) / P, (H / 2 - box[3]) / P, (H / 2 - box[2]) / P)
        x, y, w, hh, al = cast(top, 0.0, ppd, bx, 0.0); alpha_webp(al, os.path.join(TMP, 'screwsh.webp'), 70)
        standard_view(False); s.render.film_transparent = True; floor.visible_camera = False
        qx0, qx1, qy0, qy1 = border(*box, W, H); png = os.path.join(TMP, 'screw%d.png' % i); save(png)
        pw, ph = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', png], capture_output=True, text=True).stdout.split())
        comp = os.path.join(TMP, 'screw%d-c.png' % i); subprocess.run(['magick', png, '(', os.path.join(TMP, 'screwsh-s.png'), '-resize', '%dx%d!' % (pw, ph), ')', '-compose', 'DstOver', '-composite', comp], check=True)
        kb = webp(comp, os.path.join(OUT, 'screw%d.webp' % i), 84, 90); out['screw%d' % i] = dict(file='screw%d.webp' % i, kb=kb, **region_cm(qx0, qy0, qx1, qy1, W, H))
    manifest['screws'] = out; json.dump(manifest, open(MANI, 'w'), indent=1); tick('screws %s' % json.dumps(out)[:160])

if MODE == 'preview': run_preview()
elif MODE == 'tools':
    for n in (ONLY or ORDER): run_tool(n)
elif MODE == 'board': run_board()
elif MODE == 'screws': run_screws()
tick('end')
