# Flask in layers: a red enamel steel flask, each piece rendered on its own, same camera, same lamp, closed position.
# node scripts/blend.mjs studio/parts/flask-in-layers.py [all | base shell glass seal stopper cup shadows comp] [quick]
# Camera: orthographic, straight on. 1 unit = 1 cm. The flask axis leans 12 degrees up to the right and 28 degrees towards the lens, so every mouth opens towards us.
import sys, os, json, math, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
from mathutils import Vector, Matrix

WHAT = [a for a in ARGS if a != 'quick' and '=' not in a] or ['all']
PAR = dict(a.split('=') for a in ARGS if '=' in a)
QUICK = 'quick' in ARGS
TMP = os.path.join(ROOT, '.cache/studio/flask-in-layers'); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(ROOT, 'public/assets/parts/flask-in-layers') if not QUICK else os.path.join(TMP, 'quick'); os.makedirs(OUT, exist_ok=True)
MANI = os.path.join(TMP, 'manifest-q.json' if QUICK else 'manifest.json')
manifest = json.load(open(MANI)) if os.path.exists(MANI) else {}
T0 = time.time()
def tick(m): print('MATTER t', m, round(time.time() - T0, 1), flush=True)

TH, PH = math.radians(12), math.radians(28)
AX = Vector((math.cos(PH) * math.cos(TH), -math.sin(PH), math.cos(PH) * math.sin(TH)))
CAM = Vector((0, -1, 0))
XL = (CAM - AX * CAM.dot(AX)).normalized(); YL = AX.cross(XL)
ROT = Matrix(((XL.x, YL.x, AX.x, 0), (XL.y, YL.y, AX.y, 0), (XL.z, YL.z, AX.z, 0), (0, 0, 0, 1)))
ZC = 14.5
PPU = 52; FW, FH = 40, 28; W, H = FW * PPU, FH * PPU
PCT = 40 if QUICK else 100
SPPU, SW, SH = 9, 100, 70
GAIN = float(PAR.get('gain', 1.0))
BACK = float(PAR.get('back', 1.3))
RED = '#c81f1a'
WALL_Y = 14.0

# ------------------------------------------------------------ small helpers
def N(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def Lk(t, a, b): t.links.new(a, b)
def MA(t, op, a=None, b=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: Lk(t, v, n.inputs[i])
    return n.outputs[0]
def ramp(t, fac, stops):
    n = t.nodes.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
    e[0].position = stops[0][0]; e[0].color = (*stops[0][1], 1); e[-1].position = stops[-1][0]; e[-1].color = (*stops[-1][1], 1)
    for p, c in stops[1:-1]: x = e.new(p); x.color = (*c, 1)
    Lk(t, fac, n.inputs['Fac']); return n.outputs['Color']
def maprange(t, v, a0, a1, b0=0.0, b1=1.0):
    n = N(t, 'ShaderNodeMapRange'); n.clamp = True
    n.inputs['From Min'].default_value = a0; n.inputs['From Max'].default_value = a1; n.inputs['To Min'].default_value = b0; n.inputs['To Max'].default_value = b1
    if isinstance(v, (int, float)): n.inputs['Value'].default_value = v
    else: Lk(t, v, n.inputs['Value'])
    return n.outputs['Result']
def P(name, base=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, spec=0.5, coat=0.0, coat_rough=0.03, aniso=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; I = m.node_tree.nodes['Principled BSDF'].inputs
    I['Base Color'].default_value = (*base, 1); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal; I['Specular IOR Level'].default_value = spec
    I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = coat_rough
    if aniso: I['Anisotropic'].default_value = aniso
    return m
def BSDF(m): return m.node_tree.nodes['Principled BSDF']
def setmat(o, m):
    if o.data.materials: o.data.materials[0] = m
    else: o.data.materials.append(m)

# ------------------------------------------------------------ profiles turned round the axis
def fillet_loop(pts):
    """pts: (r, z, radius). Closed loop, corners rounded by a quadratic curve. Corners on the axis stay sharp."""
    n = len(pts); out = []
    for i in range(n):
        r, z, rad = pts[i]; p = Vector((r, z)); a = Vector(pts[i - 1][:2]); b = Vector(pts[(i + 1) % n][:2])
        if rad <= 0 or r < 1e-6:
            out.append((r, z)); continue
        d1 = (a - p); d2 = (b - p); t = min(rad, d1.length * 0.5, d2.length * 0.5); d1.normalize(); d2.normalize()
        s, e = p + d1 * t, p + d2 * t
        for k in range(9):
            u = k / 8; q = (1 - u) ** 2 * s + 2 * (1 - u) * u * p + u * u * e; out.append((q.x, q.y))
    out.append(out[0]); return out
def open_path(pts):
    out = []; n = len(pts)
    for i in range(n):
        r, z, rad = pts[i]
        if rad <= 0 or i in (0, n - 1): out.append((r, z)); continue
        p = Vector((r, z)); a = Vector(pts[i - 1][:2]); b = Vector(pts[i + 1][:2]); d1 = a - p; d2 = b - p; t = min(rad, d1.length * 0.5, d2.length * 0.5); d1.normalize(); d2.normalize()
        s, e = p + d1 * t, p + d2 * t
        for k in range(9):
            u = k / 8; q = (1 - u) ** 2 * s + 2 * (1 - u) * u * p + u * u * e; out.append((q.x, q.y))
    return out
def resample(pts, seg):
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        L = math.hypot(b[0] - a[0], b[1] - a[1]); k = max(1, int(math.ceil(L / seg)))
        for j in range(1, k + 1): out.append((a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k))
    return out
def area2(p): return sum(p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1] for i in range(len(p) - 1))

def turn(profile, a0=0, a1=360, steps=192, mod=None, seg=0.1, name='T', loop=True, sharp=38):
    pts = fillet_loop(profile) if loop else open_path(profile)
    if loop and area2(pts) < 0: pts = pts[::-1]
    pts = resample(pts, seg)
    full = abs(a1 - a0) >= 359.9; rings = steps if full else steps + 1
    bm = bmesh.new(); vs = []
    for i in range(rings):
        ang = math.radians(a0 + (a1 - a0) * i / steps); ca, sa = math.cos(ang), math.sin(ang)
        vs.append([bm.verts.new(((mod(r, z, ang) if mod else r) * ca, (mod(r, z, ang) if mod else r) * sa, z - ZC)) for r, z in pts])
    for i in range(rings if full else rings - 1):
        j = (i + 1) % rings
        for k in range(len(pts) - 1):
            try: bm.faces.new((vs[i][k], vs[j][k], vs[j][k + 1], vs[i][k + 1]))
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    o.matrix_world = ROT
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth()
    if sharp:
        try: o.data.set_sharp_from_angle(angle=math.radians(sharp))
        except Exception as e: print('sharp?', e)
    o.select_set(False); return o

# ------------------------------------------------------------ materials
def enamel(name, chips=(), band=None, scuff=0.0, seed=0.0):
    """Red enamel over steel. chips: (point in object space, size); bare steel shows where enamel came off. scuff: patches where the gloss was rubbed dull."""
    m = P(name, hexc(RED), 0.27, 0, 0.5, coat=1.0, coat_rough=0.05); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    nz = N(t, 'ShaderNodeTexNoise', Scale=230.0, Detail=3.0); Lk(t, tc.outputs['Object'], nz.inputs['Vector'])
    bp = N(t, 'ShaderNodeBump', Strength=0.05, Distance=0.02); Lk(t, nz.outputs['Fac'], bp.inputs['Height']); Lk(t, bp.outputs['Normal'], b.inputs['Normal'])
    n2 = N(t, 'ShaderNodeTexNoise', Scale=0.6, Detail=2.0); Lk(t, tc.outputs['Object'], n2.inputs['Vector'])
    base = ramp(t, n2.outputs['Fac'], [(0.3, hexc('#c21d19')), (0.7, hexc('#cd2a20'))])
    metal = 0.0; col = base
    steel = hexc('#8d8f90')
    if scuff:   # streaks rubbed dull, in patches: stretched noise along the axis, only where a second soft noise allows it
        mp = N(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (46.0, 46.0, 1.4); mp.inputs['Location'].default_value = (seed, seed * 0.7, 0.0); Lk(t, tc.outputs['Object'], mp.inputs['Vector'])
        sn = N(t, 'ShaderNodeTexNoise', Scale=1.0, Detail=5.0, Roughness=0.62); Lk(t, mp.outputs['Vector'], sn.inputs['Vector'])
        pn = N(t, 'ShaderNodeTexNoise', Scale=0.42, Detail=1.0, noise_dimensions='4D'); Lk(t, tc.outputs['Object'], pn.inputs['Vector']); pn.inputs['W'].default_value = seed
        sm = MA(t, 'MULTIPLY', maprange(t, sn.outputs['Fac'], 0.52, 0.66), maprange(t, pn.outputs['Fac'], 0.5, 0.64)); sm = MA(t, 'MULTIPLY', sm, scuff)
        Lk(t, MA(t, 'ADD', 0.27, MA(t, 'MULTIPLY', sm, 0.34)), b.inputs['Roughness']); Lk(t, MA(t, 'SUBTRACT', 1.0, MA(t, 'MULTIPLY', sm, 0.9)), b.inputs['Coat Weight'])
    if band is not None:
        sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs['Vector'])
        bn = N(t, 'ShaderNodeTexNoise', Scale=9.0, Detail=3.0); Lk(t, tc.outputs['Object'], bn.inputs['Vector'])
        edge = MA(t, 'ADD', MA(t, 'ABSOLUTE', MA(t, 'SUBTRACT', sp.outputs['Z'], band[0])), MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', bn.outputs['Fac'], 0.5), band[1] * 1.3))
        bm = maprange(t, edge, band[1], band[1] * 0.55, 0.0, 1.0)
        mx = N(t, 'ShaderNodeMix', data_type='RGBA'); Lk(t, col, mx.inputs['A']); mx.inputs['B'].default_value = (*steel, 1); Lk(t, bm, mx.inputs['Factor']); col = mx.outputs['Result']; metal = bm
    for c, sz in chips:
        d = N(t, 'ShaderNodeVectorMath', operation='DISTANCE'); Lk(t, tc.outputs['Object'], d.inputs[0]); d.inputs[1].default_value = c
        n3 = N(t, 'ShaderNodeTexNoise', Scale=16.0, Detail=5.0); Lk(t, tc.outputs['Object'], n3.inputs['Vector'])
        dd = MA(t, 'SUBTRACT', d.outputs['Value'], MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', n3.outputs['Fac'], 0.5), sz * 1.6))
        cm = maprange(t, dd, sz, sz * 1.35, 1.0, 0.0)
        mx2 = N(t, 'ShaderNodeMix', data_type='RGBA'); Lk(t, col, mx2.inputs['A']); mx2.inputs['B'].default_value = (*hexc('#3e4142'), 1); Lk(t, cm, mx2.inputs['Factor']); col = mx2.outputs['Result']
        metal = cm if metal == 0.0 else MA(t, 'MAXIMUM', metal, cm)
    Lk(t, col, b.inputs['Base Color'])
    if metal != 0.0:
        Lk(t, metal, b.inputs['Metallic'])
    return m

def brushed(name, base=(0.8, 0.82, 0.83), rough=0.3, aniso=0.75, glow=0.0, wear=None):
    """wear: dict(scratch=amount, dent=(point, radius, depth), ring=amount)"""
    m = P(name, base, rough, 1.0, 0.5, aniso=aniso); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    tg = N(t, 'ShaderNodeTangent', direction_type='RADIAL', axis='Z'); Lk(t, tg.outputs['Tangent'], b.inputs['Tangent'])
    mp = N(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (2.0, 2.0, 180.0); Lk(t, tc.outputs['Object'], mp.inputs['Vector'])
    nz = N(t, 'ShaderNodeTexNoise', Scale=3.0, Detail=4.0, Roughness=0.7); Lk(t, mp.outputs['Vector'], nz.inputs['Vector'])
    rr = ramp(t, nz.outputs['Fac'], [(0.2, (rough * 0.7,) * 3), (0.8, (rough * 1.35,) * 3)])
    n2 = N(t, 'ShaderNodeTexNoise', Scale=0.35, Detail=2.0); Lk(t, tc.outputs['Object'], n2.inputs['Vector'])
    bc = ramp(t, n2.outputs['Fac'], [(0.3, (base[0] * 0.86, base[1] * 0.87, base[2] * 0.9)), (0.7, (base[0] * 1.08, base[1] * 1.08, base[2] * 1.06))])
    bp = N(t, 'ShaderNodeBump', Strength=0.08, Distance=0.01); Lk(t, nz.outputs['Fac'], bp.inputs['Height'])
    hgt = None
    if wear:
        if wear.get('scratch'):   # long scratches along the axis, only in two or three patches of the body
            sm = N(t, 'ShaderNodeMapping'); sm.inputs['Scale'].default_value = (70.0, 70.0, 0.35); sm.inputs['Location'].default_value = (3.1, 1.7, 0.0); Lk(t, tc.outputs['Object'], sm.inputs['Vector'])
            sn = N(t, 'ShaderNodeTexNoise', Scale=1.0, Detail=2.0, Roughness=0.5); Lk(t, sm.outputs['Vector'], sn.inputs['Vector'])
            pn = N(t, 'ShaderNodeTexNoise', Scale=0.5, Detail=1.0, noise_dimensions='4D'); Lk(t, tc.outputs['Object'], pn.inputs['Vector']); pn.inputs['W'].default_value = 4.2
            sc = MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', maprange(t, sn.outputs['Fac'], 0.6, 0.66), maprange(t, pn.outputs['Fac'], 0.56, 0.64)), wear['scratch'])
            rr = MA(t, 'ADD', rr, MA(t, 'MULTIPLY', sc, 0.18))
            bc = mixc(t, bc, (0.95, 0.96, 0.97), MA(t, 'MULTIPLY', sc, 0.35))
            hgt = MA(t, 'MULTIPLY', sc, 0.25)
        if wear.get('dent'):
            c, rad, dep = wear['dent']
            d = N(t, 'ShaderNodeVectorMath', operation='DISTANCE'); Lk(t, tc.outputs['Object'], d.inputs[0]); d.inputs[1].default_value = c
            dn = N(t, 'ShaderNodeTexNoise', Scale=1.4, Detail=2.0); Lk(t, tc.outputs['Object'], dn.inputs['Vector'])
            dd = MA(t, 'ADD', d.outputs['Value'], MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', dn.outputs['Fac'], 0.5), rad * 0.5))
            dm = MA(t, 'MULTIPLY', maprange(t, dd, rad, 0.0), dep); hgt = dm if hgt is None else MA(t, 'ADD', hgt, dm)
            bc = mixc(t, bc, (0.55, 0.57, 0.6), MA(t, 'MULTIPLY', maprange(t, dd, rad * 0.9, rad * 0.3), 0.32))   # the dent catches grime at its rim
        if wear.get('ring'):   # a brown line where tea stood: only on the inside, just under the lip
            sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs['Vector'])
            rad2 = MA(t, 'POWER', MA(t, 'ADD', MA(t, 'MULTIPLY', sp.outputs['X'], sp.outputs['X']), MA(t, 'MULTIPLY', sp.outputs['Y'], sp.outputs['Y'])), 0.5)
            rn = N(t, 'ShaderNodeTexNoise', Scale=6.0, Detail=3.0); Lk(t, tc.outputs['Object'], rn.inputs['Vector'])
            zz = MA(t, 'ADD', sp.outputs['Z'], MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', rn.outputs['Fac'], 0.5), 0.9))
            ringm = MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', maprange(t, rad2, 3.2, 3.05), maprange(t, zz, 19.05 - ZC, 19.45 - ZC, 1.0, 0.0)), maprange(t, zz, 17.4 - ZC, 18.6 - ZC)); ringm = MA(t, 'MULTIPLY', ringm, wear['ring'])
            bc = mixc(t, bc, (0.30, 0.20, 0.10), ringm)
    Lk(t, rr, b.inputs['Roughness']); Lk(t, bc, b.inputs['Base Color'])
    if hgt is not None:
        bp2 = N(t, 'ShaderNodeBump', Strength=1.0, Distance=0.12); Lk(t, hgt, bp2.inputs['Height']); Lk(t, bp.outputs['Normal'], bp2.inputs['Normal']); Lk(t, bp2.outputs['Normal'], b.inputs['Normal'])
    else:
        Lk(t, bp.outputs['Normal'], b.inputs['Normal'])
    if glow:   # the inside of a tube is lit by what the opening lets in: brighter near the mouth, dark in the depth
        sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs['Vector']); sn = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Normal'], sn.inputs['Vector'])
        dot = MA(t, 'ADD', MA(t, 'MULTIPLY', sp.outputs['X'], sn.outputs['X']), MA(t, 'MULTIPLY', sp.outputs['Y'], sn.outputs['Y']))
        inside = maprange(t, dot, 0.05, -0.8)
        ao = N(t, 'ShaderNodeAmbientOcclusion', Distance=5.0, samples=6); ao.inputs['Color'].default_value = (1, 1, 1, 1)
        b.inputs['Emission Color'].default_value = (0.78, 0.86, 0.82, 1); Lk(t, MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', inside, ao.outputs['AO']), glow), b.inputs['Emission Strength'])
    return m

def mixc(t, a, rgb, fac):
    """a (colour socket or rgb tuple) mixed towards rgb by fac (socket or number)."""
    mx = N(t, 'ShaderNodeMix', data_type='RGBA')
    if isinstance(a, tuple): mx.inputs['A'].default_value = (*a, 1)
    else: Lk(t, a, mx.inputs['A'])
    mx.inputs['B'].default_value = (*rgb, 1)
    if isinstance(fac, (int, float)): mx.inputs['Factor'].default_value = fac
    else: Lk(t, fac, mx.inputs['Factor'])
    return mx.outputs['Result']

def worn(m, amount=0.5, scale=40.0, lighten=0.12, seed=0.0):
    """Dull, lighter scuffing on plastic or rubber, in patches."""
    t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    n = N(t, 'ShaderNodeTexNoise', Scale=scale, Detail=5.0, Roughness=0.7, noise_dimensions='4D'); Lk(t, tc.outputs['Object'], n.inputs['Vector']); n.inputs['W'].default_value = seed
    p = N(t, 'ShaderNodeTexNoise', Scale=0.7, Detail=1.0, noise_dimensions='4D'); Lk(t, tc.outputs['Object'], p.inputs['Vector']); p.inputs['W'].default_value = seed + 2.0
    f = MA(t, 'MULTIPLY', maprange(t, n.outputs['Fac'], 0.5, 0.68), maprange(t, p.outputs['Fac'], 0.45, 0.62)); f = MA(t, 'MULTIPLY', f, amount)
    base = b.inputs['Base Color'].default_value
    b.inputs['Base Color'].default_value = base
    Lk(t, mixc(t, tuple(base[:3]), (base[0] + lighten, base[1] + lighten, base[2] + lighten * 1.05), f), b.inputs['Base Color'])
    Lk(t, MA(t, 'ADD', b.inputs['Roughness'].default_value, MA(t, 'MULTIPLY', f, 0.45)), b.inputs['Roughness'])
    return m

def glass_mat():
    g = bpy.data.materials.new('glass'); g.use_nodes = True; t = g.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); tr = N(t, 'ShaderNodeBsdfTransparent'); fr = N(t, 'ShaderNodeFresnel', IOR=1.5); mx = N(t, 'ShaderNodeMixShader')
    rf = N(t, 'ShaderNodeBsdfPrincipled'); rf.inputs['Metallic'].default_value = 1.0; rf.inputs['Roughness'].default_value = 0.025; rf.inputs['Base Color'].default_value = (1, 1, 1, 1)
    lp = N(t, 'ShaderNodeLightPath'); Lk(t, MA(t, 'MULTIPLY', fr.outputs['Fac'], lp.outputs['Is Camera Ray']), mx.inputs['Fac']);   # only what the camera sees reflects off the glass: the silver's own reflection passes through it, no trapped light between two mirrors
    Lk(t, tr.outputs['BSDF'], mx.inputs[1]); Lk(t, rf.outputs['BSDF'], mx.inputs[2]); Lk(t, mx.outputs['Shader'], out.inputs['Surface']); return g

def silver_film():
    """The silver between the two glass walls: a mirror, stopping in a ragged line below the mouth, with a few pinholes where the coating did not take."""
    m = bpy.data.materials.new('film'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); mr = N(t, 'ShaderNodeBsdfPrincipled'); tr = N(t, 'ShaderNodeBsdfTransparent'); mx = N(t, 'ShaderNodeMixShader')
    I = mr.inputs; I['Base Color'].default_value = (0.94, 0.95, 0.96, 1); I['Metallic'].default_value = 1.0; I['Roughness'].default_value = 0.045; I['Specular IOR Level'].default_value = 0.5
    tc = N(t, 'ShaderNodeTexCoord'); sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs['Vector'])
    en = N(t, 'ShaderNodeTexNoise', Scale=6.5, Detail=3.0); Lk(t, tc.outputs['Object'], en.inputs['Vector'])
    zz = MA(t, 'ADD', sp.outputs['Z'], MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', en.outputs['Fac'], 0.5), 0.55))
    cover = maprange(t, zz, 17.35 - ZC, 17.15 - ZC, 0.0, 1.0)             # 1 below the ragged edge
    hn = N(t, 'ShaderNodeTexNoise', Scale=46.0, Detail=1.0, Roughness=0.4, noise_dimensions='4D'); Lk(t, tc.outputs['Object'], hn.inputs['Vector']); hn.inputs['W'].default_value = 3.3
    holes = maprange(t, hn.outputs['Fac'], 0.76, 0.8, 1.0, 0.0)          # 0 in a pinhole
    thin = N(t, 'ShaderNodeTexNoise', Scale=0.9, Detail=3.0, noise_dimensions='4D'); Lk(t, tc.outputs['Object'], thin.inputs['Vector']); thin.inputs['W'].default_value = 7.0
    worn_ = maprange(t, thin.outputs['Fac'], 0.3, 0.7, 0.93, 1.0)           # the silver is a little thinner in places
    Lk(t, MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', cover, holes), worn_), mx.inputs['Fac'])
    Lk(t, tr.outputs['BSDF'], mx.inputs[1]); Lk(t, mr.outputs['BSDF'], mx.inputs[2]); Lk(t, mx.outputs['Shader'], out.inputs['Surface'])
    return m

def materials():
    M = {}
    M['enamel'] = enamel('enamel')
    a = math.radians
    M['cup'] = enamel('cup', chips=[((4.25 * math.cos(a(-38)), 4.25 * math.sin(a(-38)), 25.6 - ZC), 0.2), ((4.25 * math.cos(a(152)), 4.25 * math.sin(a(152)), 19.3 - ZC), 0.1)], band=(25.6 - ZC, 0.12), scuff=1.0, seed=1.3)
    M['base'] = enamel('basered', chips=[((4.55 * math.cos(a(205)), 4.55 * math.sin(a(205)), 1.9 - ZC), 0.16)], band=(0.05 - ZC, 0.55), scuff=0.9, seed=5.1)
    M['steel'] = brushed('steel', glow=0.09, wear=dict(scratch=0.8, dent=((4.3 * math.cos(a(-62)), 4.3 * math.sin(a(-62)), 9.6 - ZC), 1.9, 0.55), ring=0.55))
    M['steelin'] = brushed('steelin', (0.42, 0.44, 0.46), 0.38, 0.4)
    M['rubber'] = worn(P('rubber', (0.012, 0.013, 0.013), 0.5, 0, 0.5, coat=0.15, coat_rough=0.3), 0.7, 55.0, 0.05, 2.0)
    M['plastic'] = worn(P('plastic', (0.02, 0.022, 0.022), 0.33, 0, 0.5, coat=0.5, coat_rough=0.1), 0.9, 38.0, 0.16, 6.0)
    M['film'] = silver_film()
    M['glass'] = glass_mat()
    M['hold'] = P('hold', (0.5, 0.5, 0.5), 0.5)
    return M

# ------------------------------------------------------------ the pieces (axial height z in cm from the bottom of the base)
def thread(r, z, ang):
    if 3.36 < r < 3.5 and 18.4 < z < 19.95:
        x = z / 0.62 - ang / (2 * math.pi); w = max(0.0, min(1.0, (math.cos(2 * math.pi * x) + 0.15) * 2.2))
        e = max(0, min(1, (z - 18.4) / 0.3)) * max(0, min(1, (19.95 - z) / 0.3)); return r + 0.17 * w * e
    return r
def flutes(r, z, ang):
    if r > 2.95 and 21.85 < z < 23.45: return r + 0.07 * max(-0.6, math.cos(34 * ang))
    return r

BASE = [(0, 0, 0), (4.55, 0, 0.6), (4.55, 2.6, 0.32), (3.95, 2.6, 0.12), (3.95, 2.0, 0.16), (0, 2.0, 0)]
PAD = [(0, 2.0, 0), (3.5, 2.0, 0), (3.5, 2.28, 0.12), (0, 2.28, 0)]
SHELL = [(0, 2.6, 0), (4.3, 2.6, 0.55), (4.3, 15.3, 2.0), (3.4, 18.3, 1.3), (3.4, 20.2, 0.13), (3.0, 20.2, 0.13), (3.0, 18.5, 1.2), (3.95, 15.0, 1.8), (3.95, 3.2, 0.4), (0, 3.2, 0)]
GLASS = [(0, 3.4, 0), (3.7, 3.4, 0.9), (3.7, 14.3, 1.8), (2.72, 17.7, 1.2), (2.72, 20.2, 0.16), (2.05, 20.2, 0.16), (2.05, 17.4, 1.2), (3.0, 14.0, 1.6), (3.0, 4.1, 0.7), (0, 4.1, 0)]
FILM = [(0, 3.75, 0), (3.35, 3.75, 0.9), (3.35, 14.2, 1.7), (2.385, 17.5, 1.2), (2.385, 19.95, 0)]
SEAL = [(2.0, 20.2, 0), (2.74, 20.2, 0.04), (2.74, 19.5, 0.08), (2.98, 19.5, 0.08), (2.98, 20.2, 0.04), (3.7, 20.2, 0.1), (3.7, 20.95, 0.3), (2.4, 20.95, 0.05), (2.4, 21.2, 0.14), (2.0, 21.2, 0.14)]
STOP = [(0, 19.5, 0), (1.85, 19.5, 0.16), (1.85, 19.95, 0), (1.97, 20.0, 0.03), (1.97, 20.25, 0.03), (1.85, 20.3, 0), (1.85, 20.6, 0), (1.97, 20.65, 0.03), (1.97, 20.9, 0.03), (1.85, 20.95, 0), (1.85, 21.2, 0), (3.1, 21.2, 0.16), (3.1, 21.75, 0.2), (3.0, 21.75, 0.1), (3.0, 23.45, 0.35), (0, 23.6, 0)]
DISC = [(0, 23.55, 0), (2.0, 23.55, 0.06), (2.0, 23.72, 0.08), (0, 23.78, 0)]
CUP = [(0, 23.95, 0), (3.74, 23.95, 0.22), (3.74, 17.15, 0.1), (4.25, 17.15, 0.2), (4.25, 25.6, 0.17), (3.93, 25.6, 0.14), (3.93, 24.35, 0.3), (0, 24.35, 0)]

def build(M, which):
    G = {}
    if 'base' in which:
        b = turn(BASE, name='Base'); setmat(b, M['base']); p = turn(PAD, name='Pad'); setmat(p, M['rubber']); G['base'] = [b, p]
    if 'shell' in which:
        f = turn(SHELL, 90, 270, 120, thread, name='ShellFar'); n = turn(SHELL, -90, 90, 120, thread, name='ShellNear'); setmat(f, M['steel']); setmat(n, M['steel']); G['shellfar'] = [f]; G['shellnear'] = [n]
    if 'glass' in which:
        g = turn(GLASS, name='Glass', seg=0.06, steps=256, sharp=0); setmat(g, M['glass']); fl = turn(FILM, name='Film', loop=False, seg=0.06, steps=256, sharp=0); setmat(fl, M['film']); G['glass'] = [g, fl]
    if 'seal' in which:
        s = turn(SEAL, name='Seal'); setmat(s, M['rubber']); G['seal'] = [s]
    if 'stopper' in which:
        s = turn(STOP, mod=flutes, name='Stopper'); setmat(s, M['plastic']); d = turn(DISC, name='Disc'); setmat(d, M['steel']); G['stopper'] = [s, d]
    if 'cup' in which:
        c = turn(CUP, name='Cup'); setmat(c, M['cup']); G['cup'] = [c]
    return G

# ------------------------------------------------------------ light, camera, frame
def view(): v = bpy.context.scene.view_settings; v.view_transform = 'AgX'; v.look = 'AgX - Medium High Contrast'; v.exposure = 0.0
def strip(radial, w, length, dist, z0, strength, turn_deg=0.0):
    """A long emission card that runs parallel to the axis; it only shows in the metal and the glass, it lights nothing else."""
    bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.object; o.scale = (w, length, 1)
    rad = (XL * math.cos(math.radians(radial)) + YL * math.sin(math.radians(radial))).normalized()
    at = rad * dist + AX * z0
    face = (-rad).normalized()      # normal of the card looks at the axis
    # plane local: x across, y along, z normal  ->  across = AX x face, along = AX
    across = AX.cross(face).normalized(); m = Matrix(((across.x, AX.x, face.x, at.x), (across.y, AX.y, face.y, at.y), (across.z, AX.z, face.z, at.z), (0, 0, 0, 1)))
    o.matrix_world = m
    mt = bpy.data.materials.new('strip'); mt.use_nodes = True; t = mt.node_tree; t.nodes.clear(); out = N(t, 'ShaderNodeOutputMaterial'); e = N(t, 'ShaderNodeEmission', Strength=strength); e.inputs['Color'].default_value = (1, 1, 1, 1)
    Lk(t, e.outputs['Emission'], out.inputs['Surface']); o.data.materials.append(mt)
    for a in ('visible_camera', 'visible_diffuse', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter'): setattr(o, a, False)
    return o
def lights(gain, key_only=False, floor=None):
    s = bpy.context.scene; w = s.world; t = w.node_tree; bg = t.nodes['Background']
    tc = N(t, 'ShaderNodeTexCoord'); sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Generated'], sp.inputs['Vector'])
    Lk(t, ramp(t, maprange(t, sp.outputs['Z'], -0.35, 0.45), [(0.0, floor or (0.07, 0.10, 0.09)), (0.3, (0.55, 0.66, 0.6) if floor else (0.42, 0.53, 0.48)), (0.55, (0.93, 0.99, 0.95)), (1.0, (1.0, 1.0, 0.98))]), bg.inputs[0]); bg.inputs[1].default_value = 1.0 * gain
    def rect(at, look, w, h, watts, col=(1, 1, 1)):
        a = area(at, look, 1, watts * gain, col); a.data.shape = 'RECTANGLE'; a.data.size = w; a.data.size_y = h; a.visible_camera = False; return a
    rect((-90, -100, 80), (0, 0, 0), 70, 46, 60000, (1.0, 0.95, 0.88))           # key: big softbox, top left in front
    rect((115, -80, 25), (0, 0, 0), 60, 60, 5000, (0.86, 0.93, 1.0))             # right card, lifts the shade side
    rect((85, 100, 55), (0, 0, 0), 100, 12, 45000, (1, 0.97, 0.93))              # rim strip behind right
    strip(-115, 16, 150, 70, 0, 9.0)      # long bright strip at the lit side
    strip(-45, 7, 150, 70, 0, 5.0)        # thin second strip beside it
    strip(60, 10, 150, 70, 0, 2.6)        # weak strip on the shade side
    strip(150, 12, 150, 70, 0, 4.0)       # rim behind
def wall():
    m = P('wall', (0.48, 0.64, 0.56), 0.9)
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, WALL_Y, 0)); o = bpy.context.object; o.rotation_euler[0] = math.radians(90); o.data.materials.append(m); return o
def backdrop():
    """The mint wall as something the mirror can reflect (the camera never sees it: the page draws the wall)."""
    bpy.ops.mesh.primitive_plane_add(size=900, location=(0, WALL_Y + 0.5, 0)); o = bpy.context.object; o.rotation_euler[0] = math.radians(90)
    m = bpy.data.materials.new('backdrop'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = N(t, 'ShaderNodeOutputMaterial'); e = N(t, 'ShaderNodeEmission', Strength=BACK); e.inputs['Color'].default_value = (0.5, 0.68, 0.58, 1)
    Lk(t, e.outputs['Emission'], out.inputs['Surface']); o.data.materials.append(m)
    for a in ('visible_camera', 'visible_shadow'): setattr(o, a, False)
def cam(ppu, w, h):
    s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = w, h; s.render.resolution_percentage = PCT
    c = camera((0, -500, 0), (0, 0, 0), lens=50, ortho=max(w, h) / ppu); c.data.clip_start = 1; c.data.clip_end = 3000; return c

def trimbox(png, fuzz):
    r = subprocess.run(['magick', png, '-alpha', 'extract', '-fuzz', fuzz, '-format', '%@', 'info:'], capture_output=True, text=True).stdout.strip()
    w, rest = r.split('x'); h, x, y = rest.replace('+', ' +').replace('-', ' -').split(); return int(w), int(h), int(x), int(y)

def emit(png, name, ppu, w, h, q=80, shadow=None):
    rs = PCT / 100
    if shadow:   # gray image: white where nothing, darker with the shadow
        a = png.replace('.png', '-a.png'); subprocess.run(['magick', png, '-alpha', 'extract', a], check=True)
        g = png.replace('.png', '-g.png'); subprocess.run(['magick', a, '-blur', '0x2.2', '-evaluate', 'Multiply', str(shadow), '-negate', '-colorspace', 'sRGB', '-type', 'TrueColor', g], check=True)
        cw, ch, cx, cy = trimbox(png, '9%'); src = g
    else:
        cw, ch, cx, cy = trimbox(png, '1%'); src = png
    pad = 3; cx = max(0, cx - pad); cy = max(0, cy - pad); cw = min(int(w * rs) - cx, cw + 2 * pad); ch = min(int(h * rs) - cy, ch + 2 * pad)
    tmp = png.replace('.png', '-c.png'); subprocess.run(['magick', src, '-crop', '%dx%d+%d+%d' % (cw, ch, cx, cy), '+repage', tmp], check=True)
    dst = os.path.join(OUT, name + '.webp')
    if shadow: subprocess.run(['cwebp', '-q', '70', '-m', '6', '-quiet', tmp, '-o', dst], check=True)
    else: subprocess.run(['cwebp', '-q', str(q), '-alpha_q', '85', '-m', '6', '-quiet', tmp, '-o', dst], check=True)
    X, Y, Wp, Hp = cx / rs, cy / rs, cw / rs, ch / rs
    manifest[name] = dict(file=name + '.webp', u=round((X - w / 2) / ppu, 3), v=round((h / 2 - Y) / ppu, 3), w=round(Wp / ppu, 3), h=round(Hp / ppu, 3), kb=round(os.path.getsize(dst) / 1024, 1))
    json.dump(manifest, open(MANI, 'w'), indent=1); tick('emit %s %s' % (name, manifest[name]))

def fresh_scene(w, h, samples, ppu, gain=None, key_only=False, floor=None):
    s = fresh(w, h, samples=(24 if QUICK else samples), transparent=True); view(); lights(GAIN if gain is None else gain, floor=floor); cam(ppu, w, h); s.render.resolution_percentage = PCT; return s
def shot(name):
    p = os.path.join(TMP, name + ('-q' if QUICK else '') + '.png'); tick('render ' + name); save(p); return p

LAYERS = {'base': ['base'], 'shell': ['shellfar', 'shellnear'], 'glass': ['glass'], 'seal': ['seal'], 'stopper': ['stopper'], 'cup': ['cup']}
def do_piece(which):
    for lay in LAYERS[which]:
        fresh_scene(W, H, 120, PPU, floor=((0.16, 0.23, 0.2) if which == 'glass' else None)); wall().visible_camera = False
        if which == 'glass': backdrop()
        M = materials(); G = build(M, [which])
        if which == 'shell':
            other = 'shellnear' if lay == 'shellfar' else 'shellfar'
            for o in G[other]: o.is_holdout = True
        p = shot(lay); emit(p, lay, PPU, W, H, 84 if lay != 'glass' else 82)

def do_shadows():
    for which in LAYERS:
        s = fresh(SW * SPPU, SH * SPPU, samples=(16 if QUICK else 96), transparent=True); view(); cam(SPPU, SW * SPPU, SH * SPPU); s.render.resolution_percentage = PCT
        bg = s.world.node_tree.nodes['Background']; bg.inputs[1].default_value = 0.0
        sn = sun(elevation=50, azimuth=0, strength=3.0, softness=5.0)   # replaced just below: direction from the top left, mostly from the lens
        d = Vector((0.08, 0.97, -0.17)).normalized(); sn.rotation_mode = 'QUATERNION'; sn.rotation_quaternion = d.to_track_quat('-Z', 'Y') if False else (-d).to_track_quat('Z', 'Y')
        w = wall(); w.is_shadow_catcher = True
        M = materials(); G = build(M, [which])
        for lay in LAYERS[which]:
            for o in G[lay]: o.visible_camera = False
        p = shot('shadow-' + which); emit(p, 'shadow-' + which, SPPU, SW * SPPU, SH * SPPU, shadow=0.22)

def comp():
    """Quick look: closed and apart, put together on the mint ground."""
    D = dict(base=-3.2, shell=0, glass=19.8, seal=22.4, stopper=26.3, cup=34.4)
    for state in ('closed', 'apart'):
        cw, ch = 1800, 900; k = PPU * 0.5 if state == 'apart' else PPU * 0.85
        dx, dy = AX.x, -AX.z
        def pos(name, piece, rel=1.0):
            m = manifest[name]; d = D[piece] * (1 if state == 'apart' else 0)
            return int(cw / 2 + (m['u'] + d * AX.x) * k + (-150 if state == 'apart' else 0)), int(ch / 2 + (-m['v'] - d * AX.z) * k + (0 if state == 'apart' else 0))
        cmd = ['magick', '-size', '%dx%d' % (cw, ch), 'xc:#BFD9CB']
        sh = ['magick', '-size', '%dx%d' % (cw, ch), 'xc:white']
        for piece in D:
            n = 'shadow-' + piece
            if n in manifest:
                m = manifest[n]; d = D[piece] * (1 if state == 'apart' else 0)
                sx, sz = 0.14 * -AX.y * d * 0 + (AX.x + (-AX.y / 0.97) * 0.08) * d, (AX.z + (-AX.y / 0.97) * -0.17) * d
                x = int(cw / 2 + (m['u'] + sx) * k); y = int(ch / 2 + (-m['v'] - sz) * k)
                sh += ['(', os.path.join(OUT, m['file']), '-resize', '%d%%' % int(100 * k / SPPU / (PCT / 100)), ')', '-geometry', '%+d%+d' % (x, y), '-compose', 'darken', '-composite']
        sh += [os.path.join(TMP, 'sh-%s.png' % state)]; subprocess.run(sh, check=True)
        cmd += [os.path.join(TMP, 'sh-%s.png' % state), '-compose', 'multiply', '-composite']
        for name, piece in (('base', 'base'), ('shellfar', 'shell'), ('glass', 'glass'), ('shellnear', 'shell'), ('seal', 'seal'), ('stopper', 'stopper'), ('cup', 'cup')):
            if name not in manifest: continue
            x, y = pos(name, piece)
            cmd += ['(', os.path.join(OUT, manifest[name]['file']), '-resize', '%d%%' % int(100 * k / PPU / (PCT / 100)), ')', '-geometry', '%+d%+d' % (x, y), '-compose', 'over', '-composite']
        cmd += [os.path.join(TMP, 'comp-%s%s.png' % (state, '-q' if QUICK else ''))]; subprocess.run(cmd, check=True); tick('comp ' + state)

todo = ['base', 'shell', 'glass', 'seal', 'stopper', 'cup'] if 'all' in WHAT else [w for w in WHAT if w in LAYERS]
for w_ in todo: do_piece(w_)
if 'all' in WHAT or 'shadows' in WHAT: do_shadows()
if 'all' in WHAT or 'comp' in WHAT:
    manifest['_axis'] = dict(ax=round(AX.x, 5), ay=round(AX.y, 5), az=round(AX.z, 5), ppu=PPU)
    json.dump(manifest, open(MANI, 'w'), indent=1); comp()
