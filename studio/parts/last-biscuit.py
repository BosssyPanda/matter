# The last biscuit: a flat chocolate digestive on a chipped enamel plate on a dark walnut table. Every layer is its own picture, same camera, same lamp.
# node scripts/blend.mjs studio/parts/last-biscuit.py <what...> [quick] [exp=0.3]
#   what: table | plate | biscuit (whole, four pieces, five shadows) | crumbs | wall | comp
# Camera: orthographic, 55 degrees above the table, looking along +y. 1 cm = 105.6 px in the plate frame (1920 x 1562), shown at 1.6 px per px.
# Lamp: one low warm softbox-sized sun from the left and a little from behind, a dim cool fill from the front right.
import sys, os, math, json, subprocess, time, random
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
from mathutils import Vector, noise as mn

PAR = dict(a.split('=') for a in ARGS if '=' in a)
def parn(k, d): return tuple(float(v) for v in PAR[k].split(',')) if k in PAR else d
WHAT = [a for a in ARGS if a != 'quick' and '=' not in a] or ['table']
QUICK = 'quick' in ARGS
TMP = os.path.join(ROOT, '.cache/studio/last-biscuit'); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(ROOT, 'public/assets/parts/last-biscuit'); os.makedirs(OUT, exist_ok=True)
PCT = 40 if QUICK else 100
EXP = float(PAR.get('exp', -0.2))
T0 = time.time()
def tick(m): print('MATTER t', m, round(time.time() - T0, 1), flush=True)

EL = math.radians(55); SE, CE = math.sin(EL), math.cos(EL)
DF = 1.6; PPU = 66.0 * DF
FW, FH = 1920, 1562
TARGET = Vector((0, 0, 0.6))
# the biscuit: 8.6 cm across, 1.0 cm of dough under a 0.2 cm coat of chocolate, an edge rounded 1.6 mm, 36 flutes round the rim
RB = 4.3; TD = 1.0; CHT = 0.2; TH = TD + CHT; RC = 0.16; S1 = 1 - RC / RB; NFL = 36
C0 = (0.04, -0.06)
A0 = [math.radians(a) for a in (14, 104, 193, 285)]
WIN = parn('win', (-12, 48, 62, 26, 9000)); BWORLD = parn('bw', (0.42, 0.36, 0.30)); BK = float(PAR.get('bk', 0.40))
SKY = '#5FA9E6'; NAVY = '#1b3555'

def nz(x, y=0.0, z=0.0): return mn.noise(Vector((x, y, z)))
def smooth(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def px(x, y, z): return FW / 2 + PPU * x, FH / 2 - PPU * (y * SE + (z - TARGET.z) * CE)

# ---------------------------------------------------------------- node helpers
def nd(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def lk(t, a, b): t.links.new(a, b)
def ramp(t, fac, stops):
    n = t.nodes.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
    e[0].position = stops[0][0]; e[0].color = (*stops[0][1], 1); e[1].position = stops[-1][0]; e[1].color = (*stops[-1][1], 1)
    for p, c in stops[1:-1]: x = e.new(p); x.color = (*c, 1)
    lk(t, fac, n.inputs['Fac']); return n.outputs['Color']
def mrange(t, v, a, b, c=0.0, d=1.0, smooth_=True):
    n = nd(t, 'ShaderNodeMapRange'); n.interpolation_type = 'SMOOTHSTEP' if smooth_ else 'LINEAR'
    n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b; n.inputs['To Min'].default_value = c; n.inputs['To Max'].default_value = d
    lk(t, v, n.inputs['Value']); return n.outputs['Result']
def noise3(t, vec, scale, detail=4, rough=0.55, dist=0.0):
    n = nd(t, 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough; n.inputs['Distortion'].default_value = dist
    lk(t, vec, n.inputs['Vector']); return n.outputs['Fac']
def bsdf(t, base, rough=0.5, metal=0.0, spec=0.5, coat=0.0, coat_rough=0.05, trans=0.0, ior=1.45, sss=0.0):
    b = nd(t, 'ShaderNodeBsdfPrincipled'); I = b.inputs
    I['Roughness'].default_value = rough; I['Metallic'].default_value = metal; I['Specular IOR Level'].default_value = spec
    I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = coat_rough; I['Transmission Weight'].default_value = trans; I['IOR'].default_value = ior
    if sss: I['Subsurface Weight'].default_value = sss; I['Subsurface Radius'].default_value = (0.5, 0.35, 0.2); I['Subsurface Scale'].default_value = 0.12
    if isinstance(base, tuple): I['Base Color'].default_value = (*base, 1)
    else: lk(t, base, I['Base Color'])
    return b
def newmat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree
    for n in list(t.nodes): t.nodes.remove(n)
    out = nd(t, 'ShaderNodeOutputMaterial'); return m, t, out
def bump(t, height, strength, dist):
    b = nd(t, 'ShaderNodeBump'); b.inputs['Strength'].default_value = strength; b.inputs['Distance'].default_value = dist; lk(t, height, b.inputs['Height']); return b.outputs['Normal']
def mixsh(t, fac, a, b):
    m = nd(t, 'ShaderNodeMixShader'); lk(t, fac, m.inputs['Fac']); lk(t, a, m.inputs[1]); lk(t, b, m.inputs[2]); return m.outputs['Shader']

# ---------------------------------------------------------------- materials
def m_walnut():
    m, t, out = newmat('Walnut'); tc = nd(t, 'ShaderNodeTexCoord')
    mp = nd(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.22, 1.0, 1); lk(t, tc.outputs['Object'], mp.inputs['Vector'])
    wv = nd(t, 'ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'Y'; wv.wave_profile = 'SAW'
    wv.inputs['Scale'].default_value = 0.8; wv.inputs['Distortion'].default_value = 5; wv.inputs['Detail'].default_value = 2; wv.inputs['Detail Scale'].default_value = 1.1; wv.inputs['Detail Roughness'].default_value = 0.6
    lk(t, mp.outputs['Vector'], wv.inputs['Vector'])
    big = noise3(t, mp.outputs['Vector'], 0.9, 3)
    col = ramp(t, wv.outputs['Fac'], [(0.0, (0.060, 0.021, 0.0055)), (0.55, (0.030, 0.0095, 0.0027)), (1.0, (0.012, 0.0035, 0.001))])
    tone = ramp(t, big, [(0.2, (0.55, 0.55, 0.55)), (0.8, (1.0, 1.0, 1.0))])
    mx = nd(t, 'ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
    lk(t, col, mx.inputs[6]); lk(t, tone, mx.inputs[7])
    pores = noise3(t, mp.outputs['Vector'], 40, 3, 0.6)
    b = bsdf(t, mx.outputs[2], rough=0.5, spec=0.4, coat=0.12, coat_rough=0.25); lk(t, bump(t, pores, 0.25, 0.01), b.inputs['Normal'])
    lk(t, b.outputs['BSDF'], out.inputs['Surface']); return m

def m_plate(enamel=True):
    m, t, out = newmat('Plate'); tc = nd(t, 'ShaderNodeTexCoord'); sp = nd(t, 'ShaderNodeSeparateXYZ'); lk(t, tc.outputs['Object'], sp.inputs['Vector'])
    flat = nd(t, 'ShaderNodeCombineXYZ'); lk(t, sp.outputs['X'], flat.inputs['X']); lk(t, sp.outputs['Y'], flat.inputs['Y'])
    r = nd(t, 'ShaderNodeVectorMath'); r.operation = 'LENGTH'; lk(t, flat.outputs['Vector'], r.inputs[0])
    wob = noise3(t, tc.outputs['Object'], 2.2, 2); wob = mrange(t, wob, 0.3, 0.7, -0.05, 0.05)
    rw = nd(t, 'ShaderNodeMath'); rw.operation = 'ADD'; lk(t, r.outputs['Value'], rw.inputs[0]); lk(t, wob, rw.inputs[1])
    rim = mrange(t, rw.outputs['Value'], 6.88, 6.98)
    def chip(ang, rad, size, seed):
        a = math.radians(ang); c = nd(t, 'ShaderNodeCombineXYZ'); c.inputs['X'].default_value = rad * math.cos(a); c.inputs['Y'].default_value = rad * math.sin(a)
        d = nd(t, 'ShaderNodeVectorMath'); d.operation = 'DISTANCE'; lk(t, flat.outputs['Vector'], d.inputs[0]); lk(t, c.outputs['Vector'], d.inputs[1])
        nn = noise3(t, tc.outputs['Object'], 9 + seed, 3, 0.6)
        ad = nd(t, 'ShaderNodeMath'); ad.operation = 'ADD'; lk(t, d.outputs['Value'], ad.inputs[0]); lk(t, nn, ad.inputs[1]); ad.inputs[1].default_value = 0
        sc = nd(t, 'ShaderNodeMath'); sc.operation = 'MULTIPLY'; lk(t, nn, sc.inputs[0]); sc.inputs[1].default_value = size * 0.55
        ad2 = nd(t, 'ShaderNodeMath'); ad2.operation = 'SUBTRACT'; lk(t, d.outputs['Value'], ad2.inputs[0]); lk(t, sc.outputs['Value'], ad2.inputs[1])
        return mrange(t, ad2.outputs['Value'], size * 0.55, size * 0.62, 1.0, 0.0)
    c1 = chip(-58, 6.98, 0.36, 1); c2 = chip(193, 6.55, 0.22, 3); c3 = chip(-141, 7.08, 0.13, 5)
    cm = nd(t, 'ShaderNodeMath'); cm.operation = 'MAXIMUM'; lk(t, c1, cm.inputs[0]); lk(t, c2, cm.inputs[1])
    cm2 = nd(t, 'ShaderNodeMath'); cm2.operation = 'MAXIMUM'; lk(t, cm.outputs['Value'], cm2.inputs[0]); lk(t, c3, cm2.inputs[1]); chipm = cm2.outputs['Value']
    peel = noise3(t, tc.outputs['Object'], 55, 2, 0.5); slow = noise3(t, tc.outputs['Object'], 1.4, 2)
    sky = ramp(t, slow, [(0.3, hexc(SKY)), (0.7, tuple(c * 0.93 for c in hexc(SKY)))]); nav = ramp(t, slow, [(0.3, hexc(NAVY)), (0.7, tuple(c * 1.25 for c in hexc(NAVY)))])
    bs = bsdf(t, sky, rough=0.16, spec=0.5, coat=0.35, coat_rough=0.06); bn = bsdf(t, nav, rough=0.14, spec=0.5, coat=0.4, coat_rough=0.05)
    # iron under a chip: dark, a little rust at the fringe
    fr = mrange(t, chipm, 0.0, 0.5); rust = ramp(t, fr, [(0.0, (0.05, 0.02, 0.01)), (1.0, (0.015, 0.014, 0.014))])
    bi = bsdf(t, rust, rough=0.55, metal=0.4, spec=0.4)
    enam = mixsh(t, rim, bs.outputs['BSDF'], bn.outputs['BSDF'])
    fin = mixsh(t, mrange(t, chipm, 0.45, 0.55), enam, bi.outputs['BSDF'])
    hgt = nd(t, 'ShaderNodeMath'); hgt.operation = 'MULTIPLY'; lk(t, chipm, hgt.inputs[0]); hgt.inputs[1].default_value = -1.0
    pk = nd(t, 'ShaderNodeMath'); pk.operation = 'ADD'; lk(t, hgt.outputs['Value'], pk.inputs[0]); lk(t, peel, pk.inputs[1])
    nrm = bump(t, pk.outputs['Value'], 0.22, 0.02)
    for b in (bs, bn, bi): lk(t, nrm, b.inputs['Normal'])
    lk(t, fin, out.inputs['Surface']); return m

def mixc(t, fac, a, b):
    m = nd(t, 'ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = 'MIX'
    if isinstance(fac, (int, float)): m.inputs['Factor'].default_value = fac
    else: lk(t, fac, m.inputs['Factor'])
    for i, v in ((6, a), (7, b)):
        if isinstance(v, tuple): m.inputs[i].default_value = (*v, 1)
        else: lk(t, v, m.inputs[i])
    return m.outputs[2]
def mulc(t, a, b):
    m = nd(t, 'ShaderNodeMix'); m.data_type = 'RGBA'; m.blend_type = 'MULTIPLY'; m.inputs['Factor'].default_value = 1.0
    for i, v in ((6, a), (7, b)):
        if isinstance(v, tuple): m.inputs[i].default_value = (*v, 1)
        else: lk(t, v, m.inputs[i])
    return m.outputs[2]

def m_biscuit():
    """slot 0: the outside, dough or chocolate by the point attribute 'choc'; slot 1: the broken faces, light crumb or the thin dark chocolate line by the same attribute."""
    def outer():
        m, t, out = newmat('Biscuit'); tc = nd(t, 'ShaderNodeTexCoord'); at = nd(t, 'ShaderNodeAttribute'); at.attribute_name = 'choc'
        co = tc.outputs['Object']
        # dough: golden, darker where it was baked at the rim, bran specks and fine pores of 0.3 to 1 mm
        sp = nd(t, 'ShaderNodeSeparateXYZ'); lk(t, co, sp.inputs['Vector']); fl = nd(t, 'ShaderNodeCombineXYZ'); lk(t, sp.outputs['X'], fl.inputs['X']); lk(t, sp.outputs['Y'], fl.inputs['Y'])
        rr = nd(t, 'ShaderNodeVectorMath'); rr.operation = 'LENGTH'; lk(t, fl.outputs['Vector'], rr.inputs[0])
        edge = mrange(t, rr.outputs['Value'], RB - 0.75, RB - 0.03)
        gold = ramp(t, noise3(t, co, 0.7, 3), [(0.30, (0.470, 0.255, 0.085)), (0.70, (0.575, 0.325, 0.120))])
        baked = mulc(t, gold, (0.60, 0.43, 0.30))
        col = mixc(t, edge, gold, baked)
        bran = mrange(t, noise3(t, co, 80, 2, 0.5), 0.60, 0.67)
        col = mixc(t, mulc(t, bran, (0.9, 0.9, 0.9)) if False else bran, col, (0.20, 0.085, 0.028))
        pore = mrange(t, noise3(t, co, 46, 2, 0.6), 0.62, 0.74)
        col = mixc(t, pore, col, (0.26, 0.115, 0.04))
        hd = nd(t, 'ShaderNodeMath'); hd.operation = 'MULTIPLY'; lk(t, pore, hd.inputs[0]); hd.inputs[1].default_value = -1.0
        dough = bsdf(t, col, rough=0.72, spec=0.22); lk(t, bump(t, hd.outputs['Value'], 0.9, 0.012), dough.inputs['Normal'])
        # chocolate: smooth, glossy, no texture of its own; the waves are in the shape
        cc = ramp(t, noise3(t, co, 0.6, 2), [(0.3, (0.040, 0.0120, 0.0046)), (0.7, (0.050, 0.0160, 0.0066))])
        ch = bsdf(t, cc, rough=0.30, spec=0.5, coat=0.55, coat_rough=0.11)
        lk(t, mixsh(t, mrange(t, at.outputs['Fac'], 0.35, 0.65), dough.outputs['BSDF'], ch.outputs['BSDF']), out.inputs['Surface']); return m
    def wall():
        m, t, out = newmat('Crumb'); tc = nd(t, 'ShaderNodeTexCoord'); at = nd(t, 'ShaderNodeAttribute'); at.attribute_name = 'choc'; co = tc.outputs['Object']
        n1 = noise3(t, co, 1.8, 3)
        vo = nd(t, 'ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 34; vo.inputs['Randomness'].default_value = 1.0; lk(t, co, vo.inputs['Vector'])
        vo2 = nd(t, 'ShaderNodeTexVoronoi'); vo2.inputs['Scale'].default_value = 90; lk(t, co, vo2.inputs['Vector'])
        crumb = ramp(t, n1, [(0.3, (0.84, 0.36, 0.095)), (0.7, (0.95, 0.43, 0.125))])
        pore = ramp(t, vo.outputs['Distance'], [(0.0, (0.40, 0.22, 0.11)), (0.13, (1.0, 1.0, 1.0))])
        fine = ramp(t, vo2.outputs['Distance'], [(0.0, (0.62, 0.45, 0.32)), (0.10, (1.0, 1.0, 1.0))])
        col = mulc(t, mulc(t, crumb, pore), fine)
        b = bsdf(t, col, rough=0.9, spec=0.15)
        hh = nd(t, 'ShaderNodeMath'); hh.operation = 'ADD'; lk(t, vo.outputs['Distance'], hh.inputs[0]); lk(t, vo2.outputs['Distance'], hh.inputs[1])
        lk(t, bump(t, hh.outputs['Value'], 1.1, 0.05), b.inputs['Normal'])
        c = bsdf(t, (0.022, 0.0066, 0.0028), rough=0.6, spec=0.1)
        lk(t, mixsh(t, mrange(t, at.outputs['Fac'], 0.3, 0.7), b.outputs['BSDF'], c.outputs['BSDF']), out.inputs['Surface']); return m
    return outer(), wall()

def m_salt():
    m, t, out = newmat('Salt'); b = bsdf(t, (0.78, 0.77, 0.73), rough=0.25, spec=0.6, trans=0.3, ior=1.54, sss=0.1); lk(t, b.outputs['BSDF'], out.inputs['Surface']); return m
def m_plain(col, rough=0.5):
    m, t, out = newmat('Plain'); b = bsdf(t, col, rough=rough); lk(t, b.outputs['BSDF'], out.inputs['Surface']); return m

# ---------------------------------------------------------------- scene
def setup(W, H, ppu=PPU, target=TARGET, samples=64, transparent=True, strength=5.0, fillw=42000, fillc=(0.74, 0.8, 0.96), spot=(70, 0.9), world=(0.36, 0.33, 0.40), window=None, softw=46000, worldk=0.22):
    s = fresh(W, H, samples=(20 if QUICK else samples), transparent=transparent)
    try: s.view_settings.look = PAR.get('look', 'AgX - Punchy')
    except Exception as e: print('look?', e); s.view_settings.look = 'None'
    s.view_settings.exposure = EXP
    s.render.resolution_percentage = PCT
    d = Vector((0, -CE, SE)) * 60
    c = camera(tuple(target + d), tuple(target), ortho=W / ppu); c.data.clip_start = 1; c.data.clip_end = 300
    sky(world, worldk)
    l = bpy.data.lights.new('Key', 'SPOT'); at = Vector((-54, 26, 48)); l.energy = strength * 4 * math.pi ** 2 * at.length ** 2; l.spot_size = math.radians(spot[0]); l.spot_blend = spot[1]; l.shadow_soft_size = 6.0; l.color = (1.0, 0.87, 0.70)
    o = bpy.data.objects.new('Key', l); link(o); o.location = at; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim(tuple(at), (0, 0, 0.8))
    top_ = area((-10, 42, 58), (0, 0, 0.8), size=50, watts=softw, color=(1.0, 0.9, 0.78))
    if window:
        # the biscuit is shiny: it should mirror ONE window, not the whole ceiling. The big softbox stays for the light, the window is only seen in glossy reflections.
        top_.visible_glossy = False
        wx, wy, wz, ws, ww = window; w_ = area((wx, wy, wz), (0, 0, 0.8), size=ws, watts=ww, color=(1.0, 0.92, 0.80)); w_.visible_diffuse = False; w_.visible_camera = False
    area((40, -55, 35), (0, 0, 0.5), size=60, watts=fillw, color=fillc)
    return s

def frame_border(s, x0, y0, x1, y1):
    r = s.render; r.use_border = True; r.use_crop_to_border = True
    r.border_min_x = max(0, x0 / FW); r.border_max_x = min(1, x1 / FW); r.border_min_y = max(0, 1 - y1 / FH); r.border_max_y = min(1, 1 - y0 / FH)

def link(o, coll=None): bpy.context.collection.objects.link(o); return o
def mesh_obj(name, verts, faces, mats=(), smooth_=True, attrs=None, mat_idx=None):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.validate(); me.update()
    for m in mats: me.materials.append(m)
    if mat_idx: me.polygons.foreach_set('material_index', mat_idx)
    for p in me.polygons: p.use_smooth = smooth_
    for k, v in (attrs or {}).items():
        a = me.attributes.new(k, 'FLOAT', 'POINT'); a.data.foreach_set('value', v)
    o = bpy.data.objects.new(name, me); link(o); return o

def spline(pts, n=10):
    P = [pts[0]] + pts + [pts[-1]]; out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(n):
            t = j / n; t2 = t * t; t3 = t2 * t
            out.append(tuple(0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3) for c in (0, 1)))
    out.append(pts[-1]); return out

def make_plate():
    pts = [(0, 0), (3.6, 0), (4.1, 0.02), (4.4, 0.10), (5.2, 0.38), (6.2, 0.82), (6.9, 1.12), (7.18, 1.26), (7.30, 1.38), (7.24, 1.47), (7.08, 1.50), (6.90, 1.46),
           (6.45, 1.18), (5.9, 0.80), (5.2, 0.52), (4.4, 0.42), (3.0, 0.40), (1.5, 0.395), (0, 0.39)]
    o = lathe(spline(pts, 8), mat=m_plate(), steps=240, name='Plate'); return o

# ---- the biscuit: four pieces made from one parametrisation, so the cracks fit exactly
# k piece, s 0..1 from the middle to the rim (the rounded edge is the last 0.037), u 0..1 from one crack to the next
BZ = 0.415
def bound(k, s):
    w = min(1.0, s * 3.0)
    return A0[k % 4] + (2 * math.pi if k >= 4 else 0) + w * (0.22 * nz(s * 2.1 + k * 9.7, k * 3.3, 0.5) + 0.04 * nz(s * 9 + k * 5, 3.3 + k, 1.0) + 0.010 * nz(s * 31 + k, 1.3 + k, 2.0))
def Ro(th): return RB * (1 + 0.0025 * nz(math.cos(th) * 1.1 + 7, math.sin(th) * 1.1, 1.3))
def xyof(th, rho): return C0[0] + rho * math.cos(th), C0[1] + rho * math.sin(th)
def adif(a, b): return (a - b + math.pi) % (2 * math.pi) - math.pi
_r = random.Random(41)
NOTCH = [(_r.uniform(0, 6.28), _r.uniform(0.02, 0.045)) for _ in range(9)]
DRIP = [(math.radians(262), 0.080, 0.58), (math.radians(300), 0.055, 0.36)]
CHIPS = [[(_r.uniform(0.38, 0.84), _r.uniform(0.7, 1.3)) for _ in range(2)] for _ in range(4)]
def flute(th, s): return (0.022 * math.cos(NFL * th + 0.4) + 0.006 * math.cos(NFL * 2 * th + 1.1) + 0.010 * nz(th * 5, 2.2, 1.0)) * smooth(0.90, 0.985, s)
def notch(th, s): return -sum(d * math.exp(-(adif(th, a) / 0.010) ** 2) for a, d in NOTCH) * smooth(0.955, 0.985, s)
def coat(th):
    """where the chocolate stops (as a share of the radius) and how far a drip runs down the side, in cm"""
    c = math.cos(th); sn = math.sin(th)
    base = 0.930 + 0.011 * nz(c * 1.7 + 11, sn * 1.7, 2.0) + 0.004 * nz(c * 6 + 3, sn * 6, 3.0)
    a = 0.0; Ld = 0.0
    for ca, sg, L in DRIP:
        g = math.exp(-(adif(th, ca) / sg) ** 2); a = max(a, smooth(0.25, 0.6, g)); Ld = max(Ld, L * smooth(0.45, 0.8, g))
    return base + a * (1.12 - base), Ld
def thick(s): return CHT * (1 - 0.62 * smooth(0.965, 1.0, s))

def top(k, s, u):
    t0, t1 = bound(k, s), bound(k + 1, s); th = t0 + u * (t1 - t0); R = Ro(th)
    if s <= S1: rho = s * R; zd = TD + 0.030 * (1 - (s / S1) ** 2); nr, nzz = 0.0, 1.0
    else:
        ph = (s - S1) / (1 - S1) * math.pi / 2; rho = S1 * R + RC * math.sin(ph); zd = TD - RC + RC * math.cos(ph); nr, nzz = math.sin(ph), math.cos(ph)
    rho += flute(th, s) + notch(th, s)
    x, y = xyof(th, rho)
    zd += 0.008 * nz(x * 1.1, y * 1.1, 3.0)
    sc, Ld = coat(th); c = smooth(sc + 0.011, sc - 0.011, s)
    # the factory comb: seven shallow waves 12 mm apart, 0.5 mm high, a little bent
    v = y + 0.09 * x - 0.018 * x * x
    wave = 0.021 * math.sin(2 * math.pi * v / 1.2 + 0.7) * c * smooth(sc - 0.004, sc - 0.045, s) * (1 - smooth(S1 - 0.05, S1, s))
    und = 0.007 * nz(x * 0.6, y * 0.6, 4.0) * c
    th_ = thick(s) * c
    z = zd + th_ * nzz + wave + und; rr = rho + th_ * nr
    # hairline cracks along the four crack lines: 0.4 mm wide, with a few tiny chips
    W = (t1 - t0) * R * max(s, 0.02); d = min(u, 1 - u) * W
    g = 0.024 * math.exp(-(d / 0.012) ** 2) * min(1.0, s * 5) * (1 - 0.6 * smooth(0.97, 1.0, s))
    for kb, db in ((k, u * W), (k + 1, (1 - u) * W)):
        for sc_, sz in CHIPS[kb % 4]:
            g += 0.030 * sz * math.exp(-(db / (0.05 + 0.04 * sz)) ** 2) * math.exp(-(((s - sc_) * R) / (0.12 * sz + 0.05)) ** 2)
    z -= g
    x, y = xyof(th, rr)
    return x, y, z, c
def bot(k, s, u):
    t0, t1 = bound(k, s), bound(k + 1, s); th = t0 + u * (t1 - t0); R = Ro(th)
    if s <= S1: rho = s * R; z = 0.0
    else: ph = (s - S1) / (1 - S1) * math.pi / 2; rho = S1 * R + RC * math.sin(ph); z = RC - RC * math.cos(ph)
    rho += flute(th, s) + notch(th, s)
    x, y = xyof(th, rho); return x, y, z

def make_piece(k, NS=140, NU=120, M=9, NR=30):
    ss = [1 - (1 - i / NS) ** 2.0 for i in range(NS + 1)]; us = [0.6 * j / NU + 0.4 * 0.5 * (1 - math.cos(math.pi * j / NU)) for j in range(NU + 1)]
    V = []; ch = []; F = []; MI = []
    def add(v, c): V.append(v); ch.append(c); return len(V) - 1
    tp = [[None] * (NU + 1) for _ in range(NS + 1)]; bt = [[None] * (NU + 1) for _ in range(NS + 1)]
    for i, s in enumerate(ss):
        for j, u in enumerate(us):
            x, y, z, c = top(k, s, u); tp[i][j] = add((x, y, z), c)
            x2, y2, zb = bot(k, s, u); bt[i][j] = add((x2, y2, zb), 0.0)
    for i in range(NS):
        for j in range(NU):
            F.append((tp[i][j], tp[i][j + 1], tp[i + 1][j + 1], tp[i + 1][j])); MI.append(0)
            F.append((bt[i][j], bt[i + 1][j], bt[i + 1][j + 1], bt[i][j + 1])); MI.append(0)
    # the straight side, with the drips where the chocolate rolled over the rim
    rows = [[None] * (NU + 1) for _ in range(NR + 1)]
    for j, u in enumerate(us):
        xt, yt, zt, c1 = top(k, 1.0, u); xb, yb, zb = bot(k, 1.0, u)
        t0, t1 = bound(k, 1.0), bound(k + 1, 1.0); th = t0 + u * (t1 - t0); sc, Ld = coat(th)
        if c1 > 0.01: Ld = max(Ld, 0.07)
        for r in range(NR + 1):
            f = r / NR; dz = f * (zt - zb); cs = c1 * smooth(Ld, Ld - 0.24, dz) if Ld > 0 else 0.0
            rr = math.hypot(xt - C0[0], yt - C0[1]); rb = math.hypot(xb - C0[0], yb - C0[1])
            rad = rb if r == NR else rr if r == 0 else rb + (rr - rb) * cs
            xx, yy = xyof(th, rad); rows[r][j] = add((xx, yy, zt + (zb - zt) * f), cs if r else c1)
    for r in range(NR):
        for j in range(NU): F.append((rows[r][j], rows[r + 1][j], rows[r + 1][j + 1], rows[r][j + 1])); MI.append(0)
    # the two crack faces: ragged, light crumb inside, the coat a thin dark line on top
    for j, b in ((0, 0), (NU, 1)):
        u = us[j]; col = []
        for i, s in enumerate(ss):
            xt, yt, zt, c = top(k, s, u); _, _, zb = bot(k, s, u); th = bound(k + b, s)
            nx, ny = -math.sin(th), math.cos(th); rws = []
            h1 = zt - thick(s) * c * 1.05 - 0.010
            zs = [zt, h1, h1 - 0.022] + [h1 - 0.022 + (zb - (h1 - 0.022)) * (m / (M - 2)) for m in range(1, M - 1)]
            for r, zz in enumerate(zs[:M]):
                jag = (0.055 * nz(i * 0.09, r * 0.8, k * 4 + b) + 0.024 * nz(i * 0.4, r * 2.1, 9 + k + b * 3)) * min(1.0, s * 4) * (1 - smooth(0.97, 1.0, s)) * math.sin(math.pi * min(1.0, max(0.0, (zt - zz) / max(zt - zb, 0.05)))) ** 0.5
                zz = zz if r < M - 1 else zb
                rws.append(add((xt + nx * jag, yt + ny * jag, zz), c if r < 2 else 0.0))
            col.append(rws)
        for i in range(NS):
            for r in range(M - 1):
                q = (col[i][r], col[i + 1][r], col[i + 1][r + 1], col[i][r + 1])
                F.append(q if b == 0 else q[::-1]); MI.append(1)
    bm = bmesh.new(); lay = bm.verts.layers.float.new('choc'); vs = [bm.verts.new(v) for v in V]
    for v, c in zip(vs, ch): v[lay] = c
    for f, mi in zip(F, MI):
        try: ff = bm.faces.new([vs[i] for i in f]); ff.material_index = mi; ff.smooth = True
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0003)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new('Piece%d' % k); bm.to_mesh(me); bm.free()
    for m in MATS: me.materials.append(m)
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new('Piece%d' % k, me); link(o); return o

def make_flakes(rng):
    """eleven thin flat flakes of salt in three sizes, lying on the chocolate"""
    out = [[] for _ in range(4)]; placed = []; salt = m_salt()
    for rad in [0.17] * 3 + [0.115] * 4 + [0.07] * 4:
        for _ in range(400):
            k = rng.randrange(4); s = rng.uniform(0.14, 0.72); u = rng.uniform(0.2, 0.8)
            x, y, z, c = top(k, s, u); t0, t1 = bound(k, s), bound(k + 1, s); W = (t1 - t0) * Ro(t0) * s
            if c < 0.97 or min(u, 1 - u) * W < 0.35 or any((x - a) ** 2 + (y - b) ** 2 < (0.5 + rad) ** 2 for a, b in placed): continue
            break
        else: continue
        placed.append((x, y)); n = rng.choice([5, 6, 7]); h = rng.uniform(0.022, 0.034) * (rad / 0.1) ** 0.5; ph = rng.uniform(0, 6.28)
        ring = [(rad * rng.uniform(0.72, 1.18) * math.cos(ph + 2 * math.pi * i / n), rad * rng.uniform(0.72, 1.18) * math.sin(ph + 2 * math.pi * i / n) * rng.uniform(0.7, 1.0)) for i in range(n)]
        verts = [(a, b, 0) for a, b in ring] + [(a * 0.82, b * 0.82, h) for a, b in ring]
        faces = [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        me = bpy.data.meshes.new('Flake'); me.from_pydata(verts, [], faces); me.update(); me.materials.append(salt)
        bv = bmesh.new(); bv.from_mesh(me)
        try: bmesh.ops.bevel(bv, geom=list(bv.edges), offset=0.006, segments=1, affect='EDGES')
        except Exception as e: print('bevel?', e)
        bv.to_mesh(me); bv.free()
        for p in me.polygons: p.use_smooth = False
        o = bpy.data.objects.new('Flake', me); link(o); o.location = (x, y, z - 0.004 + BZ); o.rotation_euler = (rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), rng.uniform(0, 6.28))
        out[k].append(o)
    return out

MATS = None
def hide(o, cam=True, shadow=True, catcher=False):
    o.visible_camera = cam; o.visible_shadow = shadow; o.is_shadow_catcher = catcher
    o.visible_glossy = cam      # the plate lights the biscuit from below, but the shiny chocolate must not mirror its blue
    o.hide_render = False

# ---------------------------------------------------------------- post: bleed the edge colour, feather the shadows, write webp
def rd(png):
    import numpy as np
    w, h = [int(v) for v in subprocess.run(['magick', 'identify', '-format', '%w %h', png], capture_output=True, text=True).stdout.split()]
    raw = subprocess.run(['magick', png, '-depth', '8', 'rgba:-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.uint8).reshape(h, w, 4).astype(np.float32) / 255.0
def wr(a, dst, q, aq):
    import numpy as np
    h, w = a.shape[:2]
    subprocess.run(['magick', '-size', '%dx%d' % (w, h), '-depth', '8', 'rgba:-', '-define', 'webp:alpha-quality=%d' % aq, '-quality', str(q), dst], input=(np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes(), check=True)
def bleed(a, n=6):
    """the colour of every half-transparent or empty pixel next to the picture becomes the colour of the picture beside it, so no dark or blue edge is left when the edge is smoothed"""
    import numpy as np
    rgb = a[:, :, :3].copy(); known = a[:, :, 3] > 0.96
    for _ in range(n):
        sm = np.zeros_like(rgb); cnt = np.zeros(known.shape, np.float32); kf = known.astype(np.float32)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx or dy: sm += np.roll(np.roll(rgb * kf[:, :, None], dy, 0), dx, 1); cnt += np.roll(np.roll(kf, dy, 0), dx, 1)
        new = (~known) & (cnt > 0); rgb[new] = sm[new] / cnt[new][:, None]; known = known | new
    out = a.copy(); soft = a[:, :, 3] < 0.96; out[:, :, :3][soft] = rgb[soft]; return out
def ramp2(n, px_):
    import numpy as np
    d = np.minimum(np.arange(n), np.arange(n)[::-1]).astype(np.float32); t = np.clip(d / max(1.0, px_), 0, 1); return t * t * (3 - 2 * t)

SHC = None
def shadow_post(a, gain=None):
    """the shadow becomes a deep blue with an alpha that falls to nothing; the alpha has a floor taken off so the tail never ends in a step"""
    import numpy as np
    global SHC
    al = np.clip((a[:, :, 3] - 0.03) / 0.97, 0, 1)
    h, w = al.shape; k = PCT / 200.0
    for _ in range(3):
        for ax in (0, 1): al = (np.roll(al, 1, ax) + al * 2 + np.roll(al, -1, ax)) / 4
    al = al * ramp2(h, 90 * k)[:, None] * ramp2(w, 90 * k)[None, :]
    if SHC is None: SHC = min(1.7, 0.88 / max(0.05, float(al.max())))
    al = np.clip(al * SHC, 0, 1)
    out = np.zeros_like(a); out[:, :, 0] = 16 / 255; out[:, :, 1] = 40 / 255; out[:, :, 2] = 92 / 255; out[:, :, 3] = al
    print('MATTER shadow max alpha', round(float(al.max()), 3), 'gain', round(SHC, 3)); return out

def to_webp(png, name, origin=(0, 0), q=80, scale=1.0, alpha_q=90, trim=True, fuzz=0.012, post=None, bleed_n=5, pad=0):
    import numpy as np
    a = rd(png)
    if post: a = post(a)
    x0 = y0 = 0
    if trim:
        ys, xs = np.where(a[:, :, 3] > fuzz); x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1; a = a[y0:y1, x0:x1]
    if bleed_n: a = bleed(a, bleed_n)
    if pad:
        a = np.pad(a, ((pad, pad), (pad, pad), (0, 0))); x0 -= pad; y0 -= pad
    dst = os.path.join(OUT if not QUICK else TMP, name + '.webp'); wr(a, dst, q, alpha_q)
    k = 1.0 / (PCT / 100.0) / scale
    return {'x': round(origin[0] + x0 * k), 'y': round(origin[1] + y0 * k), 'w': round(a.shape[1] * k), 'h': round(a.shape[0] * k), 'kb': round(os.path.getsize(dst) / 1024, 1)}

LAY = os.path.join(TMP, 'layout.json'); layout = json.load(open(LAY)) if os.path.exists(LAY) else {}
def note(k, v): layout[k] = v; json.dump(layout, open(LAY, 'w'), indent=1)
def snap(name): p = os.path.join(TMP, name + ('-q' if QUICK else '') + '.png'); tick('render ' + name); save(p); return p
def floor_tb(): 
    tb = bpy.data.objects.new('Table', bpy.data.meshes.new('T')); tb.data.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)]); tb.data.update(); tb.data.materials.append(m_plain((0.03, 0.012, 0.005), 0.5)); link(tb); return tb

# ---------------------------------------------------------------- jobs
def job_table():
    TW, THH, TP = 1980, 1264, 72.6
    s = setup(TW, THH, ppu=TP, target=Vector((0, 0.42, 0)), samples=48, transparent=False, strength=float(PAR.get('str', 5.0)), spot=(float(PAR.get('spot', 32)), 1.0), softw=float(PAR.get('sw', 3000)), fillw=float(PAR.get('fw', 2500)), worldk=float(PAR.get('wk', 0.03)), world=(0.42, 0.34, 0.26))
    s.view_settings.exposure = EXP + float(PAR.get('texp', 0.38))
    pl = bpy.data.objects.new('Table', bpy.data.meshes.new('T')); me = pl.data
    me.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)]); me.update(); me.materials.append(m_walnut()); link(pl)
    p = snap('table'); note('table', {'w': TW, 'h': THH, 'kb': to_webp(p, 'table', trim=False, q=60, bleed_n=0)['kb']})

def plate_post(a):
    """the plate is opaque; the soft shadow it throws on the table falls to nothing well before the edge of the picture, and is a deep brown, not black"""
    import numpy as np
    h, w = a.shape[:2]
    d = np.minimum(np.minimum(np.arange(h)[:, None], np.arange(h)[::-1][:, None]), np.minimum(np.arange(w)[None, :], np.arange(w)[::-1][None, :])).astype(np.float32)
    k = PCT / 100.0; t = np.clip((d - 18 * k) / (150 * k), 0, 1); v = t * t * (3 - 2 * t)
    sh = (a[:, :, 3] < 0.985) & (a[:, :, :3].max(axis=2) < 0.10)
    a[:, :, 3] = np.where(sh, a[:, :, 3] * v, a[:, :, 3])
    for c, val in enumerate((11 / 255, 5 / 255, 2 / 255)): a[:, :, c] = np.where(sh, val, a[:, :, c])
    return a

def job_plate():
    s = setup(FW, FH, samples=96)
    tb = floor_tb(); hide(tb, catcher=True)
    make_plate(); p = snap('plate'); note('plate', to_webp(p, 'plate', trim=True, q=int(PAR.get('pq', 76)), post=plate_post, bleed_n=3))

def job_biscuit():
    global MATS
    s = setup(FW, FH, samples=110, strength=5.2, fillc=(0.95, 0.91, 0.87), world=BWORLD, worldk=BK, window=WIN)
    MATS = m_biscuit()
    pieces = [make_piece(k) for k in range(4)]; tick('pieces built')
    flakes = make_flakes(random.Random(5))
    for o in pieces: o.location.z = BZ
    pl = make_plate()
    cx, cy = px(C0[0], C0[1], TD + BZ)
    bx0 = int(cx - (RB + 1.0) * PPU); bx1 = min(FW, int(cx + (RB + 3.2) * PPU)); by0 = int(cy - (RB * SE + 1.4) * PPU); by1 = min(FH, int(cy + (RB * SE + 2.4) * PPU))
    frame_border(s, bx0, by0, bx1, by1)
    def show(kset, cam_plate=False, shadow_only=None):
        for k in range(4):
            on = k in kset
            for o in [pieces[k]] + flakes[k]:
                hide(o, cam=on and shadow_only is None, shadow=on)
        hide(pl, cam=cam_plate, shadow=False, catcher=cam_plate)
    show({0, 1, 2, 3}); note('whole', to_webp(snap('whole'), 'whole', origin=(bx0, by0), q=int(PAR.get('bq', 82))))
    ps = []
    for k in range(4):
        show({k}); ps.append(to_webp(snap('piece%d' % k), 'piece%d' % k, origin=(bx0, by0), q=int(PAR.get('bq', 82))))
    note('pieces', ps)
    # shadows on the plate, at half size: one for the whole biscuit, one for each piece
    s.render.resolution_percentage = max(10, PCT // 2); sh = []
    def shadow_of(kset, name):
        for kk in range(4):
            for o in [pieces[kk]] + flakes[kk]: hide(o, cam=False, shadow=(kk in kset))
        hide(pl, cam=True, shadow=False, catcher=True)
        return to_webp(snap(name), name, origin=(bx0, by0), q=66, scale=0.5, alpha_q=85, fuzz=0.0, post=shadow_post, bleed_n=0, pad=max(4, round(16 * PCT / 200.0)))
    note('shadowW', shadow_of({0, 1, 2, 3}, 'shadow'))
    for k in range(4): sh.append(shadow_of({k}, 'shadow%d' % k))
    note('shadows', sh)
    note('centre', {'x': round(cx), 'y': round(cy), 'r': round(RB * PPU)})
    cents = []
    for k in range(4):
        t0, t1 = bound(k, 0.6), bound(k + 1, 0.6); x, y = xyof((t0 + t1) / 2, 0.55 * Ro((t0 + t1) / 2)); cents.append([round(px(x, y, TD + BZ)[0]), round(px(x, y, TD + BZ)[1])])
    note('cents', cents)

def job_look():
    global MATS
    s = setup(FW, FH, samples=110, strength=5.2, fillc=(0.95, 0.91, 0.87), world=BWORLD, worldk=BK, window=WIN)
    MATS = m_biscuit(); pieces = [make_piece(k) for k in range(4)]; flakes = make_flakes(random.Random(5))
    for o in pieces: o.location.z = BZ
    pl = make_plate(); hide(pl, cam=False, shadow=False)
    cx, cy = px(C0[0], C0[1], TD + BZ)
    frame_border(s, int(cx - (RB + 1.0) * PPU), int(cy - (RB * SE + 1.4) * PPU), int(cx + (RB + 1.5) * PPU), int(cy + (RB * SE + 1.4) * PPU)); snap('look' + PAR.get('tag', ''))
def job_crumbs():
    TILE = 92; CW, CH = 8 * TILE, TILE
    s = setup(CW, CH, target=Vector((0, 0, 0.12)), samples=64, fillc=(0.95, 0.91, 0.87), world=BWORLD, worldk=BK, window=WIN)
    tb = floor_tb(); hide(tb, cam=False, shadow=False)
    global MATS; MATS = m_biscuit(); rng = random.Random(11); objs = []
    for i in range(8):
        r0 = rng.uniform(0.10, 0.17) * (1.0 if i != 7 else 1.3)
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=3, radius=r0)
        for v in bm.verts:
            p = v.co; f = 1 + 0.36 * nz(p.x * 7 + i * 3, p.y * 7, p.z * 7 + i) + 0.10 * nz(p.x * 23, p.y * 23, p.z * 23 + i)
            v.co = Vector((p.x * f * rng.uniform(1, 1.35), p.y * f, max(p.z * f * 0.5, -r0 * 0.1)))
        me = bpy.data.meshes.new('Crumb'); bm.to_mesh(me); bm.free()
        me.materials.append(m_plain((0.05, 0.016, 0.007), 0.3) if i in (3, 6) else MATS[1])
        for p in me.polygons: p.use_smooth = True
        o = bpy.data.objects.new('Crumb', me); link(o)
        o.location = (-(CW / PPU) / 2 + (i + 0.5) * TILE / PPU, 0.0, r0 * 0.25); o.rotation_euler = (rng.uniform(0, 6), rng.uniform(0, 6), rng.uniform(0, 6)); objs.append(o)
    p1 = snap('crumbs')
    for o in objs: hide(o, cam=False, shadow=True)
    hide(tb, cam=True, shadow=False, catcher=True); p2 = snap('crumbshadow')
    import numpy as np
    c = rd(p1); sd = rd(p2); al = sd[:, :, 3].copy()
    for _ in range(2):
        for ax in (0, 1): al = (np.roll(al, 1, ax) + al * 2 + np.roll(al, -1, ax)) / 4
    sa = np.clip(al * 0.55, 0, 1); ca = c[:, :, 3:4]
    out = np.zeros_like(c); out[:, :, 3] = ca[:, :, 0] + sa * (1 - ca[:, :, 0])
    prem = c[:, :, :3] * ca + np.array([16, 40, 92], np.float32) / 255 * (sa * (1 - ca[:, :, 0]))[:, :, None]
    out[:, :, :3] = prem / np.maximum(out[:, :, 3:4], 1e-4)
    p3 = os.path.join(TMP, 'crumbs-c.png'); subprocess.run(['magick', '-size', '%dx%d' % (c.shape[1], c.shape[0]), '-depth', '8', 'rgba:-', p3], input=(np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8).tobytes(), check=True)
    note('crumbs', {'w': CW, 'h': CH, 'tile': TILE, 'kb': to_webp(p3, 'crumbs', trim=False, q=80, bleed_n=0)['kb']})

def job_wall():
    WW, WH = 640, 127
    s = setup(WW, WH, ppu=PPU, target=Vector((0, 0, TH / 2)), samples=64, strength=3.0, fillw=40000, fillc=(0.95, 0.91, 0.87), world=BWORLD, worldk=BK)
    area((-34, -50, 30), (0, 0, 0.6), size=40, watts=float(PAR.get('ww', 400000)), color=(1.0, 0.88, 0.72))
    cam = bpy.context.scene.camera; cam.location = (0, -60, TH / 2); cam.rotation_mode = 'QUATERNION'; cam.rotation_quaternion = aim((0, -60, TH / 2), (0, 0, TH / 2))
    global MATS; MATS = m_biscuit()
    nx, nz_ = 200, 40; V = []; F = []; ch = []; zt = TH
    for j in range(nz_ + 1):
        for i in range(nx + 1):
            x = -3.3 + 6.6 * i / nx; z = zt * j / nz_; zn = zt - z
            jag = 0.04 * nz(x * 3.1, z * 3.1, 2.0) + 0.015 * nz(x * 13, z * 13, 5.0)
            V.append((x, jag, z)); ch.append(1.0 if zn < CHT else 0.0)
    for j in range(nz_):
        for i in range(nx): F.append((j * (nx + 1) + i, j * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i + 1, (j + 1) * (nx + 1) + i))
    o = mesh_obj('Wall', V, F, [MATS[1]], attrs={'choc': ch}); p = snap('wall')
    def shade(a):
        import numpy as np
        h = a.shape[0]; g = np.linspace(1.0, 0.70, h, dtype=np.float32)[:, None, None]; a[:, :, :3] *= g; return a
    note('wall', {'w': WW, 'h': WH, 'kb': to_webp(p, 'wall', trim=False, q=80, post=shade, bleed_n=0)['kb']})

def job_comp():
    L = layout; f = 1 / DF; tmp = os.path.join(TMP, 'comp.png'); cmd = ['magick', '-size', '1800x1150', 'xc:#0e0805']
    d = OUT if not QUICK else TMP
    cmd += [os.path.join(d, 'table.webp'), '-resize', '1800x1150!', '-composite']
    ox, oy = 300, 87
    def put(name, box, op=1.0): return ['(', os.path.join(d, name + '.webp'), '-resize', '%dx%d!' % (round(box['w'] * f), round(box['h'] * f)), ')', '-geometry', '+%d+%d' % (round(ox + box['x'] * f), round(oy + box['y'] * f)), '-composite']
    cmd += put('plate', L['plate']); cmd += put('shadow', L['shadowW']); cmd += put('whole', L['whole'])
    cmd += [tmp]; subprocess.run(cmd, check=True); subprocess.run(['magick', tmp, '-quality', '92', os.path.join(TMP, 'comp.jpg')], check=True)

for w in WHAT: globals()['job_' + w]()
tick('done')
