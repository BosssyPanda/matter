# Conveyor: a clean, well used belt conveyor seen from the side and 12 degrees above, rendered as separate pictures with one camera and one lamp.
# node scripts/blend.mjs studio/parts/conveyor.py <mode> [name] [quick]
#   crate <wood|plastic|card|metal|fibre>   one crate with its own contact shadow and soft reflection on the belt  -> crate-<name>.webp
#   belt                                    the rubber belt as a seamless tile                                     -> belt.webp
#   frame                                   the painted steel frame: grey light (multiplied by the paint) + everything that is not paint -> frame-shade.webp, frame-detail.webp
#   wall                                    painted concrete as a grey light picture (hard-light on any paint colour)   -> wall.webp
# Run all of them, one after the other (never two at once). The sizes the page needs are printed as MATTER lines and copied into SPR in parts/motion/conveyor/script.js.
# Camera: orthographic (the long lens of the brief), 12 degrees above the horizon. Lamp: one big window, top left and in front, 45 degrees up.
# Units are centimetres. 1 cm = 3 design pixels, rendered at 2x (6 px per cm). CPU Cycles on purpose, one job at a time.
import sys, os, math, json, subprocess, random
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
import numpy as np
from mathutils import Vector, Matrix, noise as mnoise

MODE = ARGS[0] if ARGS else ''
NAME = ARGS[1] if len(ARGS) > 1 and ARGS[1] != 'quick' else None
QUICK = 'quick' in ARGS
PCT = 45 if QUICK else 100
TMP = os.path.join(ROOT, '.cache/studio/conveyor'); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(ROOT, 'public/assets/parts/conveyor') if not QUICK else os.path.join(TMP, 'quick'); os.makedirs(OUT, exist_ok=True)
MANI = os.path.join(TMP, 'manifest.json')
manifest = json.load(open(MANI)) if os.path.exists(MANI) else {}

PHI = math.radians(12); CP, SP = math.cos(PHI), math.sin(PHI)
K = 6.0                       # render pixels per cm (2x of the 3 design pixels per cm)
DENS = K / 3.0
ZB = 64.0                     # belt top, cm above the floor
BW = 90.0                     # belt width = how deep the belt is
RR = 7.0                      # roller radius
RZ = ZB - 1.8 - RR            # roller axis height
PITCH = 30.0                  # roller pitch
PERIOD = 180.0                # frame tile
BPERIOD = 90.0                # belt tile
PAINT = '#F2B70F'
SAMPLES = 40 if QUICK else 110

def log(*a): print('MATTER', *a, flush=True)

# ------------------------------------------------------------------ node helpers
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
def ao(t, dist=1.0):
    n = N(t, 'ShaderNodeAmbientOcclusion', Distance=dist); n.samples = 8; return n.outputs['AO']
def sep(t, vec):
    s = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, vec, s.inputs[0]); return s.outputs['X'], s.outputs['Y'], s.outputs['Z']
def band(t, x, a, b): return MA(t, 'DIVIDE', MA(t, 'SUBTRACT', MA(t, 'MAXIMUM', MA(t, 'MINIMUM', x, b), a), a), b - a)   # 0 below a, 1 above b
def newmat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m
def BSDF(m): return m.node_tree.nodes['Principled BSDF']
def lin(h): return hexc(h)
def scale3(c, k): return tuple(min(1, x * k) for x in c)
def bump(t, b, height, strength, dist):
    bp = N(t, 'ShaderNodeBump', Strength=strength, Distance=dist); Lk(t, height, bp.inputs['Height']); Lk(t, bp.outputs['Normal'], b.inputs['Normal'])

# ------------------------------------------------------------------ materials
def dusted(t, col, amount=0.5, tone=(0.46, 0.45, 0.42)):
    """Light dust on every upward facing surface and a little everywhere: col is a colour socket."""
    gn = N(t, 'ShaderNodeNewGeometry'); nx, ny, nz = sep(t, gn.outputs['Normal'])
    tc = N(t, 'ShaderNodeTexCoord'); n1 = noise(t, tc.outputs['Object'], 0.35, 3, .5); n2 = noise(t, tc.outputs['Object'], 5.0, 4, .6)
    up = band(t, nz, 0.55, 0.98)
    m = MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', up, MA(t, 'ADD', .35, MA(t, 'MULTIPLY', n1, .9))), MA(t, 'ADD', .6, MA(t, 'MULTIPLY', n2, .6)))
    return MX(t, MA(t, 'MULTIPLY', m, amount), col, tone)

def wood_mat(name, light, dark, axis='x', rough=0.46, seed=0, end=False, tone=1.0, face='front'):
    m = newmat(name); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    off = (seed * 7.31, seed * 3.17, seed * 5.53)
    if end:
        wv = N(t, 'ShaderNodeTexWave', wave_type='RINGS', rings_direction='Y', Scale=0.9, Distortion=3.2, Detail=3.0); wv.inputs['Detail Roughness'].default_value = 0.6
        Lk(t, mapping(t, tc.outputs['Object'], (1, 1, 1), (off[0] + 0.7, 0, off[2] - 1.1)), wv.inputs['Vector'])
        gr = MA(t, 'ADD', MA(t, 'MULTIPLY', wv.outputs['Fac'], .8), MA(t, 'MULTIPLY', noise(t, mapping(t, tc.outputs['Object'], (4, 4, 4), off), 2, 3), .25))
        col = cramp(t, gr, [(0.2, scale3(dark, .78 * tone)), (0.55, scale3(dark, .55 * tone)), (0.9, scale3(dark, .34 * tone))])
        b.inputs['Roughness'].default_value = 0.78
        Lk(t, col, b.inputs['Base Color'])
        bump(t, b, MA(t, 'MULTIPLY', gr, .6), 0.35, 0.02)
        return m
    st = {'x': (0.05, 1.0, 1.0), 'y': (1.0, 0.05, 1.0)}[axis]
    streak = noise(t, mapping(t, tc.outputs['Object'], st, off), 1.0, 6, .55, 0.15)
    wv = N(t, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction=('Z' if face == 'front' else 'Y') if axis == 'x' else 'X', Scale=0.62, Distortion=2.6, Detail=3.0); wv.inputs['Detail Roughness'].default_value = 0.7
    Lk(t, mapping(t, tc.outputs['Object'], (0.35, 1, 1) if axis == 'x' else (1, 0.35, 1), off), wv.inputs['Vector'])
    wv2 = N(t, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction=('Z' if face == 'front' else 'Y') if axis == 'x' else 'X', Scale=0.19, Distortion=2.0, Detail=1.0)
    Lk(t, mapping(t, tc.outputs['Object'], (0.2, 1, 1) if axis == 'x' else (1, 0.2, 1), (off[2], off[1], off[0])), wv2.inputs['Vector'])
    gr = MA(t, 'ADD', MA(t, 'MULTIPLY', streak, .28), MA(t, 'ADD', MA(t, 'MULTIPLY', wv.outputs['Fac'], .50), MA(t, 'MULTIPLY', wv2.outputs['Fac'], .22)))
    pst = (0.2, 30, 30) if axis == 'x' else (30, 0.2, 30)
    pores = noise(t, mapping(t, tc.outputs['Object'], pst, off), 6, 2, .5)
    big = noise(t, mapping(t, tc.outputs['Object'], (.12, .12, .12), off), 1.0, 3, .5)
    col = cramp(t, gr, [(0.30, scale3(light, tone)), (0.52, tuple((a * .5 + c * .5) * tone for a, c in zip(light, dark))), (0.78, scale3(dark, tone))])
    col = MX(t, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', pores, .6, True), 1.1), col, scale3(dark, .6 * tone))
    col = MX(t, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', big, .45, True), .5), col, scale3(light, 1.12))
    col = dusted(t, col, .35)
    Lk(t, col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Coat Weight'].default_value = 0.12; b.inputs['Coat Roughness'].default_value = 0.3
    bump(t, b, MA(t, 'ADD', MA(t, 'MULTIPLY', pores, .3), MA(t, 'MULTIPLY', streak, .35)), 0.3, 0.015)
    return m

def steel(name, base=(0.50, 0.51, 0.53), bright=(0.86, 0.87, 0.89), rough=0.30, stretch=(0.25, 30, 30), brushed=0.10, edge_r=0.05, edge_k=8, vary=0.12):
    m = newmat(name); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    st = noise(t, mapping(t, tc.outputs['Object'], stretch), 16, 4, .55); big = noise(t, tc.outputs['Object'], .23, 3, .5)
    edge = edge_mask(t, edge_r, edge_k)
    body = MX(t, big, scale3(base, 1 - vary), scale3(base, 1 + vary * .5))
    Lk(t, MX(t, edge, body, bright), b.inputs['Base Color'])
    r = MA(t, 'ADD', rough, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', st, .5), brushed))
    Lk(t, r, b.inputs['Roughness']); b.inputs['Metallic'].default_value = 1.0
    bump(t, b, st, 0.25, 0.006)
    return m

def lacquer(name, paint, under, rough=0.34, wear=0.6, scratches=0.0, seedv=0.0):
    """Paint over primer. Worn through at the edges, in chips and in long scratches."""
    m = newmat(name); t = m.node_tree; t.nodes.clear(); tc = N(t, 'ShaderNodeTexCoord'); out = N(t, 'ShaderNodeOutputMaterial')
    p = N(t, 'ShaderNodeBsdfPrincipled'); u = N(t, 'ShaderNodeBsdfPrincipled'); mix = N(t, 'ShaderNodeMixShader')
    off = (seedv, seedv * .7, seedv * 1.3)
    big = noise(t, mapping(t, tc.outputs['Object'], (1, 1, 1), off), .22, 3, .5); fine = noise(t, mapping(t, tc.outputs['Object'], (1, 1, 1), off), 9, 3, .55)
    Lk(t, MX(t, big, scale3(paint, .86), scale3(paint, 1.06)), p.inputs['Base Color'])
    p.inputs['Roughness'].default_value = rough; p.inputs['Coat Weight'].default_value = 0.35; p.inputs['Coat Roughness'].default_value = 0.16
    u.inputs['Base Color'].default_value = (*under, 1); u.inputs['Roughness'].default_value = 0.55
    edge = edge_mask(t, 0.05, 7)
    chips = MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', noise(t, mapping(t, tc.outputs['Object'], (1, 1, 1), off), 1.5, 5, .6), .66, True), 10, True)
    fac = MA(t, 'ADD', MA(t, 'MULTIPLY', edge, wear * 1.6), chips)
    if scratches:
        sc = noise(t, mapping(t, tc.outputs['Object'], (0.035, 7, 7), off), 3.0, 2, .5)
        sc2 = noise(t, mapping(t, tc.outputs['Object'], (0.5, 0.03, 9), (off[1], off[0], off[2])), 4.0, 2, .5)
        lines = MA(t, 'ADD', MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', sc, .70, True), 40, True), MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', sc2, .715, True), 34, True))
        fac = MA(t, 'ADD', fac, MA(t, 'MULTIPLY', lines, scratches))
    fac = MA(t, 'MULTIPLY', fac, 1.0, True)
    bp = N(t, 'ShaderNodeBump', Strength=0.12, Distance=0.006); Lk(t, MA(t, 'ADD', fine, MA(t, 'MULTIPLY', fac, -1.0)), bp.inputs['Height'])
    Lk(t, bp.outputs['Normal'], p.inputs['Normal']); Lk(t, bp.outputs['Normal'], u.inputs['Normal'])
    Lk(t, fac, mix.inputs['Fac']); Lk(t, p.outputs['BSDF'], mix.inputs[1]); Lk(t, u.outputs['BSDF'], mix.inputs[2]); Lk(t, mix.outputs['Shader'], out.inputs['Surface'])
    return m

def flat(name, color, rough=0.5, metal=0.0):
    m = newmat(name); b = BSDF(m); b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m

def plastic_mat(name, color, rough=0.34):
    m = newmat(name); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    big = noise(t, tc.outputs['Object'], .12, 3, .5); fine = noise(t, tc.outputs['Object'], 3.5, 5, .6)
    edge = edge_mask(t, 0.12, 6)
    x, y, z = sep(t, tc.outputs['Object'])
    low = MA(t, 'SUBTRACT', 1.0, band(t, z, 0.3, 4.0))                      # dust and scuffing near the floor
    avo = MA(t, 'SUBTRACT', 1.0, ao(t, 0.8))
    base = MX(t, big, scale3(color, .90), scale3(color, 1.06))
    base = MX(t, MA(t, 'MULTIPLY', edge, .55), base, tuple(c * .45 + .5 * .55 for c in color))
    base = MX(t, MA(t, 'MULTIPLY', MA(t, 'MAXIMUM', low, MA(t, 'MULTIPLY', avo, .7)), .55), base, (0.07, 0.075, 0.08))
    base = dusted(t, base, .42, (0.30, 0.31, 0.34))
    Lk(t, base, b.inputs['Base Color'])
    r = MA(t, 'ADD', rough, MA(t, 'MULTIPLY', fine, .10)); r = MA(t, 'ADD', r, MA(t, 'MULTIPLY', edge, .22))
    Lk(t, r, b.inputs['Roughness']); b.inputs['Coat Weight'].default_value = 0.45; b.inputs['Coat Roughness'].default_value = 0.14
    bump(t, b, MA(t, 'ADD', fine, MA(t, 'MULTIPLY', big, .6)), 0.07, 0.01)
    return m

def card_mat(name, tint=1.0, tape=False):
    m = newmat(name); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    base = lin('#8b5a2b') if tape else lin('#b68b57')
    big = noise(t, tc.outputs['Object'], .09, 3, .5); fib = noise(t, mapping(t, tc.outputs['Object'], (1, 1, 1)), 7, 6, .65)
    fib2 = noise(t, mapping(t, tc.outputs['Object'], (1, 14, 1)), 5, 3, .6)
    x, y, z = sep(t, tc.outputs['Object'])
    col = MX(t, big, scale3(base, .84 * tint), scale3(base, 1.08 * tint)); col = MX(t, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', fib, .48, True), 1.4), col, scale3(base, .62 * tint))
    low = MA(t, 'SUBTRACT', 1.0, band(t, z, 0.2, 5.0)); col = MX(t, MA(t, 'MULTIPLY', low, .42), col, scale3(base, .35))
    avo = MA(t, 'SUBTRACT', 1.0, ao(t, 1.5)); col = MX(t, MA(t, 'MULTIPLY', avo, .5), col, scale3(base, .4))
    edge = edge_mask(t, 0.2, 5); col = MX(t, MA(t, 'MULTIPLY', edge, .5 if not tape else .2), col, scale3(base, 1.45))
    spk = noise(t, tc.outputs['Object'], 38, 2, .5); col = MX(t, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', spk, .6, True), 2.0), col, scale3(base, .55))
    col = dusted(t, col, .30)
    Lk(t, col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.40 if tape else 0.82
    if tape: b.inputs['Coat Weight'].default_value = 0.2; b.inputs['Coat Roughness'].default_value = 0.35
    flutes = N(t, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z', Scale=1.9, Distortion=0.4); Lk(t, tc.outputs['Object'], flutes.inputs['Vector'])
    h = MA(t, 'ADD', MA(t, 'MULTIPLY', fib, .5), MA(t, 'ADD', MA(t, 'MULTIPLY', fib2, .3), MA(t, 'MULTIPLY', spk, .5))); h = MA(t, 'ADD', h, MA(t, 'MULTIPLY', flutes.outputs['Fac'], .07 if not tape else .0))
    bump(t, b, h, 0.25, 0.02)
    return m

def powder_mat(name, color, grime=1.0):
    """White powder coat: orange peel, scuffs, grime where hands and floor reach, bare steel at the edges."""
    m = newmat(name); t = m.node_tree; t.nodes.clear(); tc = N(t, 'ShaderNodeTexCoord'); out = N(t, 'ShaderNodeOutputMaterial')
    p = N(t, 'ShaderNodeBsdfPrincipled'); u = N(t, 'ShaderNodeBsdfPrincipled'); mix = N(t, 'ShaderNodeMixShader')
    x, y, z = sep(t, tc.outputs['Object'])
    big = noise(t, tc.outputs['Object'], .10, 3, .5); peel = noise(t, tc.outputs['Object'], 9, 4, .6)
    scuff = noise(t, mapping(t, tc.outputs['Object'], (0.22, 1.2, 0.9)), 2.2, 4, .6)
    marks = MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', scuff, .6, True), 5, True)
    low = MA(t, 'SUBTRACT', 1.0, band(t, z, 0.2, 5.5)); avo = MA(t, 'SUBTRACT', 1.0, ao(t, 1.2))
    col = MX(t, big, scale3(color, .93), scale3(color, 1.0))
    col = MX(t, MA(t, 'MULTIPLY', MA(t, 'ADD', MA(t, 'MULTIPLY', low, .45), MA(t, 'MULTIPLY', avo, .75)), .35 * grime), col, (0.16, 0.16, 0.15))
    col = MX(t, MA(t, 'MULTIPLY', marks, .55 * grime), col, (0.06, 0.06, 0.06))
    col = dusted(t, col, .22, (0.52, 0.51, 0.48))
    Lk(t, col, p.inputs['Base Color']); p.inputs['Roughness'].default_value = 0.30; p.inputs['Coat Weight'].default_value = 0.35; p.inputs['Coat Roughness'].default_value = 0.12
    u.inputs['Base Color'].default_value = (0.30, 0.30, 0.31, 1); u.inputs['Metallic'].default_value = 0.6; u.inputs['Roughness'].default_value = 0.5
    edge = edge_mask(t, 0.05, 9); chips = MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', noise(t, tc.outputs['Object'], 1.8, 5, .6), .66, True), 8, True)
    fac = MA(t, 'MULTIPLY', MA(t, 'ADD', MA(t, 'MULTIPLY', edge, .7), chips), 1.0, True)
    bp = N(t, 'ShaderNodeBump', Strength=0.18, Distance=0.01); Lk(t, MA(t, 'ADD', peel, MA(t, 'MULTIPLY', fac, -1.0)), bp.inputs['Height'])
    Lk(t, bp.outputs['Normal'], p.inputs['Normal']); Lk(t, bp.outputs['Normal'], u.inputs['Normal'])
    Lk(t, fac, mix.inputs['Fac']); Lk(t, p.outputs['BSDF'], mix.inputs[1]); Lk(t, u.outputs['BSDF'], mix.inputs[2]); Lk(t, mix.outputs['Shader'], out.inputs['Surface'])
    return m

def fibre_mat(name, color):
    m = newmat(name); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    big = noise(t, tc.outputs['Object'], .10, 3, .5); pebble = noise(t, tc.outputs['Object'], 3.2, 5, .7); fib = noise(t, mapping(t, tc.outputs['Object'], (1, 1, 1)), 14, 3, .5)
    x, y, z = sep(t, tc.outputs['Object']); edge = edge_mask(t, 0.1, 7); avo = MA(t, 'SUBTRACT', 1.0, ao(t, 1.0))
    low = MA(t, 'SUBTRACT', 1.0, band(t, z, 0.2, 4.5))
    col = MX(t, big, scale3(color, .85), scale3(color, 1.1)); col = MX(t, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', pebble, .5, True), .5), col, scale3(color, .6))
    col = MX(t, MA(t, 'MULTIPLY', edge, .6), col, (0.42, 0.20, 0.15))
    col = MX(t, MA(t, 'MULTIPLY', MA(t, 'MAXIMUM', low, avo), .5), col, (0.05, 0.03, 0.03))
    col = dusted(t, col, .33, (0.40, 0.33, 0.30))
    Lk(t, col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = 0.44; b.inputs['Coat Weight'].default_value = 0.30; b.inputs['Coat Roughness'].default_value = 0.28
    bump(t, b, MA(t, 'ADD', pebble, MA(t, 'MULTIPLY', fib, .4)), 0.55, 0.03)
    return m

def rubber_mat(name):
    """Belt rubber: near black, lighter and smoother in the worn track, grey dust packed into the ribs."""
    m = newmat(name); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    x, y, z = sep(t, tc.outputs['Object'])
    track = MA(t, 'MULTIPLY', band(t, MA(t, 'ABSOLUTE', MA(t, 'SUBTRACT', y, 45.0)), 7.0, 23.0), -1.0)
    track = MA(t, 'ADD', 1.0, track)                                            # 1 in the middle, 0 near the edges
    big = noise(t, mapping(t, tc.outputs['Object'], (.5, 1.3, 1)), .09, 3, .5); fine = noise(t, tc.outputs['Object'], 6, 5, .65); speck = noise(t, tc.outputs['Object'], 23, 3, .5)
    edge = edge_mask(t, 0.10, 6)
    avo = MA(t, 'SUBTRACT', 1.0, ao(t, 0.9))
    col = MX(t, MA(t, 'MULTIPLY', track, MA(t, 'ADD', .45, MA(t, 'MULTIPLY', big, .8))), (0.0055, 0.0055, 0.0065), (0.040, 0.040, 0.043))
    col = MX(t, MA(t, 'MULTIPLY', edge, .5), col, (0.07, 0.07, 0.072))
    dust = MA(t, 'ADD', MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', avo, avo), 1.6), MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', speck, .52, True), 2.4))
    dust = MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', dust, MA(t, 'ADD', .55, MA(t, 'MULTIPLY', big, .9))), 1.0, True)
    col = MX(t, MA(t, 'MULTIPLY', dust, .66), col, (0.14, 0.14, 0.135))
    Lk(t, col, b.inputs['Base Color'])
    r = MA(t, 'ADD', .66, MA(t, 'MULTIPLY', track, -.20)); r = MA(t, 'ADD', r, MA(t, 'MULTIPLY', dust, .30))
    Lk(t, r, b.inputs['Roughness']); b.inputs['Specular IOR Level'].default_value = 0.30
    # ply lines on the front edge of the belt
    ply = MA(t, 'LESS_THAN', MA(t, 'ABSOLUTE', MA(t, 'SUBTRACT', MA(t, 'FRACT', MA(t, 'MULTIPLY', z, 1.0 / 0.42)), .5)), .09)
    bump(t, b, MA(t, 'ADD', MA(t, 'MULTIPLY', fine, .5), MA(t, 'MULTIPLY', speck, .25)), 0.22, 0.01)
    return m

def white_diffuse():
    m = newmat('white'); t = m.node_tree; t.nodes.clear(); e = N(t, 'ShaderNodeBsdfDiffuse'); o = N(t, 'ShaderNodeOutputMaterial')
    e.inputs['Color'].default_value = (0.8, 0.8, 0.8, 1); Lk(t, e.outputs['BSDF'], o.inputs['Surface']); return m

# ------------------------------------------------------------------ geometry helpers
def finish(o, bevel=0.0, segs=3, ang=35, sharp=40):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    if bevel:
        md = o.modifiers.new('Bv', 'BEVEL'); md.width = bevel; md.segments = segs; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(ang)
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.shade_smooth()
    try: o.data.set_sharp_from_angle(angle=math.radians(sharp))
    except Exception: pass
    o.select_set(False); return o

def mkobj(name, vs, fs, mat=None):
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.validate(); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o

def prism(pts, a0, a1, mat, bevel=0.1, name='Prism', segs=3, axis='z', ang=35):
    """A flat polygon pulled from a0 to a1. axis z: pts are (x, y); axis y: pts are (x, z), pulled along y."""
    bm = bmesh.new()
    if axis == 'z': vs = [bm.verts.new((x, y, a0)) for x, y in pts]
    else: vs = [bm.verts.new((x, a0, z)) for x, z in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, a1 - a0) if axis == 'z' else (0, a1 - a0, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat)
    return finish(o, bevel, segs, ang) if bevel else finish(o, 0)

def bx(x0, x1, y0, y1, z0, z1, mat, bevel=0.15, name='Box', segs=3):
    return box(size=(x1 - x0, y1 - y0, z1 - z0), at=((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), bevel=min(bevel, (x1 - x0) / 2.2, (y1 - y0) / 2.2, (z1 - z0) / 2.2) if bevel else 0, mat=mat, name=name)

def arc(cx, cy, r, a0, a1, n=12): return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
def rrect(x0, y0, x1, y1, r, n=7):
    return arc(x1 - r, y1 - r, r, 0, 90, n) + arc(x0 + r, y1 - r, r, 90, 180, n) + arc(x0 + r, y0 + r, r, 180, 270, n) + arc(x1 - r, y0 + r, r, 270, 360, n)

def boolean(a, b, op='DIFFERENCE'):
    bpy.context.view_layer.objects.active = a; a.select_set(True)
    md = a.modifiers.new('B', 'BOOLEAN'); md.operation = op; md.object = b; md.solver = 'EXACT'
    bpy.ops.object.modifier_apply(modifier=md.name); a.select_set(False)
    bpy.data.objects.remove(b, do_unlink=True); return a

def lathe_y(profile, mat, at=(0, 0, 0), steps=72, name='Turned'):
    """profile: (radius, distance along y). The axis runs along y, into the picture."""
    o = lathe(profile, (0, 0, 0), mat, steps, name)
    bpy.context.view_layer.objects.active = o
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    o.rotation_euler = (math.radians(-90), 0, 0)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.ops.object.transform_apply(rotation=True)
    o.location = at; bpy.ops.object.shade_smooth(); o.select_set(False)
    try: o.data.set_sharp_from_angle(angle=math.radians(50))
    except Exception: pass
    return o

def hexbolt(x, y, z, mat, r=0.95, h=0.7, washer=1.5, wmat=None, name='Bolt'):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=r, depth=h, location=(x, y - h / 2, z), rotation=(math.radians(90), 0, math.radians(random.random() * 60)))
    o = bpy.context.object; o.name = name; o.data.materials.append(mat); finish(o, 0.08, 2)
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=washer, depth=0.16, location=(x, y - 0.08, z), rotation=(math.radians(90), 0, 0))
    w = bpy.context.object; w.name = name + 'W'; w.data.materials.append(wmat or mat); finish(w, 0.03, 2)
    return o, w

def rivet(x, y, z, mat, r=0.5, flat=0.55, face='y'):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, radius=r, location=(x, y, z))
    o = bpy.context.object; o.scale = (1, flat, 1) if face == 'y' else (1, 1, flat); o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o

# ------------------------------------------------------------------ scene, light, camera
def setup(w=64, h=64, samples=None):
    s = fresh(w, h, samples or SAMPLES, transparent=True, bounces=7)
    s.cycles.device = 'CPU'; s.render.threads_mode = 'FIXED'; s.render.threads = 6
    s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'
    s.cycles.sample_clamp_indirect = 5; s.cycles.adaptive_threshold = 0.01
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'
    sky((0.80, 0.86, 0.95), 0.17)
    return s

def window_light(center, strength=30.0, size=(330, 250)):
    """One big window, top left and in front of the scene, 45 degrees up, with muntins. It is also what shows in every shiny thing."""
    at = Vector(center) + Vector((-470, -170, 470)); look = Vector(center)
    bpy.ops.mesh.primitive_plane_add(size=1, location=at); o = bpy.context.object; o.name = 'Window'; o.scale = (size[0], size[1], 1)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (look - at).to_track_quat('Z', 'Y')
    m = newmat('window'); t = m.node_tree; t.nodes.clear(); out = N(t, 'ShaderNodeOutputMaterial'); em = N(t, 'ShaderNodeEmission'); tc = N(t, 'ShaderNodeTexCoord')
    X, Y, Z = sep(t, tc.outputs['UV'])
    def bar(v, n, wd):
        f = MA(t, 'FRACT', MA(t, 'MULTIPLY', v, n)); d = MA(t, 'MINIMUM', f, MA(t, 'SUBTRACT', 1.0, f)); return MA(t, 'LESS_THAN', d, wd)
    bars = MA(t, 'MAXIMUM', bar(X, 3, .022), bar(Y, 2, .03))
    g = MA(t, 'ADD', MA(t, 'MULTIPLY', X, .55), MA(t, 'MULTIPLY', Y, -.40))
    bright = MA(t, 'SUBTRACT', 1.15, MA(t, 'MULTIPLY', g, 1.0)); bright = MA(t, 'MAXIMUM', bright, .18)
    Lk(t, MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', 1.0, bars), bright), strength), em.inputs['Strength']); em.inputs['Color'].default_value = (1.0, 0.96, 0.90, 1)
    Lk(t, em.outputs['Emission'], out.inputs['Surface']); o.data.materials.append(m); o.visible_camera = False
    return o

def region_camera(u0, v0, u1, v1):
    """Orthographic camera looking 12 degrees down. u: right (cm). v: up in the picture (cm), 0 at the floor on the front plane y = 0."""
    W, H = int(round((u1 - u0) * K)), int(round((v1 - v0) * K))
    uc, vc = (u0 + u1) / 2, (v0 + v1) / 2
    target = Vector((uc, 0, vc / CP)); d = Vector((0, CP, -SP))
    c = camera(tuple(target - d * 700), tuple(target), lens=50, ortho=max(u1 - u0, v1 - v0) * W / (W if (u1 - u0) >= (v1 - v0) else H) if False else max(u1 - u0, v1 - v0))
    c.data.clip_end = 4000
    s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = W, H; s.render.resolution_percentage = PCT
    return W, H, target

def render(path):
    save(path)

def read(path):
    w, h = map(int, subprocess.run(['magick', 'identify', '-format', '%w %h', path], capture_output=True, text=True).stdout.split())
    raw = subprocess.run(['magick', path, '-depth', '16', '-endian', 'MSB', 'rgba:-'], capture_output=True).stdout
    return np.frombuffer(raw, dtype='>u2').reshape(h, w, 4).astype(np.float32) / 65535

def write_webp(rgba, dst, q=82, aq=80):
    h, w = rgba.shape[:2]; a8 = (np.clip(rgba, 0, 1) * 255 + .5).astype(np.uint8); tmp = dst.replace('.webp', '.tmp.png')
    subprocess.run(['magick', '-size', '%dx%d' % (w, h), '-depth', '8', 'rgba:-', tmp], input=a8.tobytes(), check=True)
    subprocess.run(['cwebp', '-q', str(q), '-alpha_q', str(aq), '-m', '6', '-quiet', tmp, '-o', dst], check=True); os.remove(tmp)
    kb = round(os.path.getsize(dst) / 1024, 1); log('webp', os.path.basename(dst), w, h, kb, 'KB'); return kb

def solve(B0, B1, amin=None):
    """The layer that, laid over B0, gives B1. Colour C and alpha a, minimal alpha, so shadows are black at some alpha and light is white at some alpha."""
    d = B1 - B0
    up = np.clip(d, 0, None) / np.maximum(1 - B0, 1e-3); dn = np.clip(-d, 0, None) / np.maximum(B0, 1e-3)
    a = np.clip(np.max(np.where(d > 0, up, dn), axis=2), 0, 1)
    a = np.clip((a - 0.02) / 0.98, 0, 1)
    if amin is not None: a = np.maximum(a, amin)
    C = np.clip((B1 - (1 - a)[..., None] * B0) / np.maximum(a, 1e-3)[..., None], 0, 1)
    return C, a

def over(c_top, a_top, c_bot, a_bot):
    a = a_top + a_bot * (1 - a_top); c = (c_top * a_top[..., None] + c_bot * (a_bot * (1 - a_top))[..., None]) / np.maximum(a, 1e-4)[..., None]
    return c, a

def hide(objs, on=True):
    for o in objs: o.hide_render = on
def cam_only(objs, on):
    for o in objs: o.visible_camera = on

def catcher(x0, x1, y0, y1, z, name='Catcher', color=0.32, rough=0.5, spec=0.5):
    bpy.ops.mesh.primitive_plane_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, z)); o = bpy.context.object; o.name = name; o.scale = (x1 - x0, y1 - y0, 1)
    m = newmat(name); b = BSDF(m); b.inputs['Base Color'].default_value = (color, color, color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = spec
    o.data.materials.append(m); return o

# ------------------------------------------------------------------ the crates. Local frame: x right, y into the picture (0 = front face), z up (0 = bottom).
def crate_wood():
    W, H, D, t = 62.0, 44.0, 40.0, 1.8; random.seed(4)
    light, dark = lin('#dcb273'), lin('#9a6a35'); objs = []
    endm = wood_mat('end', light, dark, end=True, seed=2)
    rows, rh = 4, 10.0
    for i in range(rows):
        z0, z1 = i * rh + .08, (i + 1) * rh - .08; tone = .93 + random.random() * .14
        fm = wood_mat('b%d' % i, light, dark, 'x', seed=i * 1.7 + 1, tone=tone)
        objs.append(bx(t, W - t, 0, t, z0, z1, fm, .12, 'board%d' % i))
        for side in (0, 1):
            def X(x): return x if side == 0 else W - x
            h = z1 - z0; wo, wi = 2.7, 2.0; zc1, zc2 = z0 + 0.9 + wo / 2, z1 - 0.9 - wo / 2
            for zc in (zc1, zc2):
                pts = [(X(0), zc - wo / 2), (X(t), zc - wi / 2), (X(t), zc + wi / 2), (X(0), zc + wo / 2)]
                if side: pts = pts[::-1]
                objs.append(prism(pts, 0, t, fm, .07, 'tail', 2, 'y', 20))
            objs.append(bx(min(X(0), X(t)), max(X(0), X(t)), 0.07, t, z0, z1, endm, .0, 'pins'))
    fill = bx(t, W - t, t, D, 0, 40, wood_mat('fill', light, dark, 'x', seed=9), .0, 'fill'); objs.append(fill)
    cm = wood_mat('cleat', light, dark, 'y', seed=5)
    for x0, x1 in ((3, 9), (W - 9, W - 3)): objs.append(bx(x0, x1, 1.6, D - 1.6, 40, 42.1, cm, .1, 'cleat'))
    n = 3; pw = (D + 1.6) / n
    for k in range(n):
        pm = wood_mat('lid%d' % k, light, dark, 'x', seed=20 + k * 2.3, tone=.94 + random.random() * .12, face='top')
        objs.append(bx(-0.8, W + 0.8, -0.8 + k * pw + .15, -0.8 + (k + 1) * pw - .15, 42.1, H, pm, .16, 'plank%d' % k))
        for xn in (6.0, W - 6.0):
            for yn in (-0.8 + (k + .5) * pw - 2.2, -0.8 + (k + .5) * pw + 2.2):
                bpy.ops.mesh.primitive_cylinder_add(vertices=14, radius=.42, depth=.12, location=(xn, yn, H + .02)); nl = bpy.context.object; nl.data.materials.append(steel('nail', (0.30, 0.30, 0.31), (0.6, 0.6, 0.6), .45)); bpy.ops.object.shade_smooth(); objs.append(nl)
    return dict(W=W, H=H, D=D, objs=objs, face=(8, 10.3, 54, 33.0), up=0.0)

def crate_plastic():
    W, H, D, R, wl = 56.0, 34.0, 38.0, 2.4, 1.5
    pm = plastic_mat('cobalt', lin('#1b49b8'))
    outer = prism(rrect(0, 0, W, D, R), 0, H - 2.6, pm, .35, 'shell', 3, 'z')
    rim = prism(rrect(-0.55, -0.55, W + 0.55, D + 0.55, R + .55), H - 2.8, H, pm, .45, 'rim', 3, 'z')
    objs = [outer, rim]
    # a shallow plaque for the word, and the handle slot
    plaque = bx(15.5, 40.5, -1.0, 0.32, 4.6, 21.0, pm, .6, 'plaqueCut'); boolean(outer, plaque)
    slot = prism(rrect(W / 2 - 8.0, H - 10.6, W / 2 + 8.0, H - 5.8, 2.3), -1, wl + .5, pm, 0, 'slot', 0, 'y'); boolean(outer, slot)
    inner = prism(rrect(wl, wl, W - wl, D - wl, R - .6), 2.2, H + 1, pm, 0, 'cavity', 0, 'z')
    big = prism(rrect(wl, wl, W - wl, D - wl, R - .6), H - 4, H + 1, pm, 0, 'cavity2', 0, 'z')
    boolean(rim, big); boolean(outer, inner)
    # lug-crate vent slots in the two side panels, cut in one go
    cut = []
    for x0 in (4.2, W - 4.2 - 4 * 3.0 + 1.4):
        for c in range(4):
            for r_ in range(3):
                cut.append(bx(x0 + c * 3.0, x0 + c * 3.0 + 1.6, -1.0, wl + 1.0, 5.4 + r_ * 6.2, 5.4 + r_ * 6.2 + 4.6, pm, .0, 'slotcut'))
    bpy.ops.object.select_all(action='DESELECT')
    for c in cut: c.select_set(True)
    bpy.context.view_layer.objects.active = cut[0]; bpy.ops.object.join(); cutter = bpy.context.view_layer.objects.active
    boolean(outer, cutter)
    objs.append(bx(-0.35, W + 0.35, -0.5, 0.2, H - 12.6, H - 11.1, pm, .35, 'ridge'))
    objs.append(bx(W / 2 - 9.5, W / 2 + 9.5, 1.15, 1.8, H - 11.6, H - 5.0, flat('void', (0.004, 0.005, 0.014), .6), 0.0, 'liner'))
    return dict(W=W, H=H, D=D, objs=objs, face=(17.5, 6.2, 38.5, 19.6), up=0.0)

def deform_card(co, W, H, D):
    v = Vector(co)
    # a new box: only its near corner is a little soft
    n = Vector((1, -1, 1)).normalized(); dist = (v - Vector((W, 0, H))).dot(n)
    if dist > -0.9: v -= n * (dist + 0.9) * 0.8
    v += Vector((mnoise.noise(v * .07 + Vector((5, 1, 2))), mnoise.noise(v * .07 + Vector((1, 7, 3))), mnoise.noise(v * .07 + Vector((9, 4, 8))))) * .10
    return v

def crate_card():
    W, H, D = 44.0, 46.0, 52.0; cm = card_mat('card'); tm = card_mat('tape', 1.0, True)
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * W + W / 2, v.co.y * D + D / 2, v.co.z * H + H / 2))
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=64, use_grid_fill=True)
    me = bpy.data.meshes.new('carton'); bm.to_mesh(me); bm.free(); me.materials.append(cm)
    o = bpy.data.objects.new('carton', me); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    md = o.modifiers.new('Bv', 'BEVEL'); md.width = 0.38; md.segments = 2; md.limit_method = 'ANGLE'; bpy.ops.object.modifier_apply(modifier='Bv')
    for v in o.data.vertices: v.co = deform_card(v.co, W, H, D)
    bpy.ops.object.shade_smooth(); o.select_set(False)
    # brown paper tape: over the top seam and down the front
    nx, tw = 16, 7.0; prof = [(D + .2, H + .09)]
    for i in range(1, 60): prof.append((D * (1 - i / 59) + .2 * (1 - i / 59), H + .09))
    path = [(y, H + .09) for y in np.linspace(D, 1.0, 40)] + [(1.0 - 1.0 * math.sin(a), H + .09 - 1.0 + 1.0 * math.cos(a)) for a in np.linspace(0, math.pi / 2, 8)[1:]] + [(-0.09, z) for z in np.linspace(H - 1.0, H - 12.0, 24)]
    vs, fs = [], []; cx = W / 2 + 0.7
    for i in range(nx + 1):
        for j, (y, z) in enumerate(path): vs.append(deform_card(Vector((cx - tw / 2 + tw * i / nx, y, z + ((0.45 if (i % 2) else 0.0) if j == len(path) - 1 else 0))), W, H, D))
    for i in range(nx):
        for j in range(len(path) - 1): a = i * len(path) + j; fs.append((a, a + len(path), a + len(path) + 1, a + 1))
    tp = mkobj('tape', vs, fs, tm)
    for p in tp.data.polygons: p.use_smooth = True
    sol = tp.modifiers.new('Sol', 'SOLIDIFY'); sol.thickness = 0.05; sol.offset = 1
    objs = [o, tp]
    return dict(W=W, H=H, D=D, objs=objs, face=(7.5, 6.0, W - 7.5, 25.0), up=0.0)

def crate_metal():
    W, H, D, R, SZ = 70.0, 30.0, 36.0, 3.2, 19.0
    pm = powder_mat('white', lin('#e9e6dd')); zinc = steel('zinc', (0.55, 0.56, 0.58), (0.9, 0.9, 0.92), .26); chrome = steel('chrome', (0.8, 0.8, 0.82), (0.96, 0.96, 0.97), .12, vary=.03, brushed=.03)
    body = prism(rrect(0, 0, W, D, R), 0.0, SZ - .06, pm, .32, 'body', 3, 'z'); lid = prism(rrect(-.3, -.3, W + .3, D + .3, R + .3), SZ + .06, H, pm, .5, 'lid', 4, 'z')
    objs = [body, lid]
    for x in (0.2, W - 0.2):                       # corner caps
        for z0 in (0.0, H - 4.4): objs.append(bx(x - 2.3, x + 2.3, -0.4, 3.0, z0, z0 + 4.4, chrome, .7, 'cap'))
    for xc in (18.0, W - 18.0):
        objs.append(bx(xc - 2.9, xc + 2.9, -0.5, 0.1, 9.8, 17.6, zinc, .5, 'catchplate'))
        objs.append(bx(xc - 2.0, xc + 2.0, -0.95, -0.5, 13.2, 23.2, chrome, .6, 'lever'))
        objs.append(bx(xc - 1.8, xc + 1.8, -0.8, -0.3, 19.6, 23.6, zinc, .4, 'loop'))
        for dx in (-2.1, 2.1):
            for z in (10.8, 16.6): objs.append(rivet(xc + dx, -0.55, z, chrome, .42, .6))
    objs.append(bx(4.0, W - 4.0, -0.4, 0.15, 4.2, 5.6, pm, .4, 'bead'))
    objs.append(bx(4.0, W - 4.0, -0.4, 0.15, 25.2, 26.6, pm, .4, 'bead2'))
    return dict(W=W, H=H, D=D, objs=objs, face=(26, 3.0, W - 26, SZ - 3.0), up=0.0)

def crate_fibre():
    W, H, D = 64.0, 40.0, 22.0; red = fibre_mat('fibre', lin('#a1221c')); steelm = steel('nickel', (0.62, 0.63, 0.65), (0.93, 0.93, 0.95), .22, vary=.05); brass = steel('brass', (0.72, 0.52, 0.2), (0.95, 0.8, 0.45), .28, vary=.06)
    body = prism(rrect(0, 0, W, D, 1.8), 0, H, red, .55, 'body', 3, 'z'); objs = [body]
    seam = 24.0
    objs.append(bx(-0.1, W + 0.1, -0.35, 0.0, seam - 0.7, seam + 0.7, steelm, .12, 'band'))
    for k in range(10): objs.append(rivet(3.2 + k * 6.4, -0.38, seam, steelm, .45, .6))
    for x0 in (0.0, W - 7.4):
        for z0 in (0.0, H - 7.4):
            objs.append(bx(x0 - 0.1, x0 + 7.5, -0.55, 0.0, z0 - 0.1 if z0 == 0 else z0, z0 + 7.5 if z0 == 0 else z0 + 7.5, steelm, .4, 'guard'))
            for dx, dz in ((1.8, 1.8), (5.4, 1.8), (1.8, 5.4), (5.4, 5.4)): objs.append(rivet(x0 + dx, -0.58, z0 + dz, steelm, .5, .55))
    for xc in (13.0, W - 13.0):
        objs.append(bx(xc - 2.6, xc + 2.6, -0.8, -0.35, seam - 4.2, seam + 3.6, brass, .5, 'latch'))
        objs.append(rivet(xc, -0.9, seam + 1.6, brass, .6, .5)); objs.append(rivet(xc, -0.9, seam - 2.8, brass, .6, .5))
    objs.append(bx(W / 2 - 3.6, W / 2 + 3.6, -0.9, -0.35, seam - 4.6, seam + 4.2, brass, .6, 'lock'))
    for dx in (-2.6, 2.6): objs.append(rivet(W / 2 + dx, -0.95, seam + 2.7, brass, .45, .5))
    # leather handle: two small mounts and an arch
    hm = flat('leather', lin('#1a1412'), .55); objs.append(bx(W / 2 - 11.5, W / 2 - 7.5, D / 2 - 1.6, D / 2 + 1.6, H - 0.1, H + 0.55, steelm, .2, 'mount')); objs.append(bx(W / 2 + 7.5, W / 2 + 11.5, D / 2 - 1.6, D / 2 + 1.6, H - 0.1, H + 0.55, steelm, .2, 'mount'))
    cu = bpy.data.curves.new('h', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = .7; cu.bevel_resolution = 4; sp = cu.splines.new('BEZIER'); sp.bezier_points.add(2)
    pts = [(W / 2 - 9.5, D / 2, H + .4), (W / 2, D / 2, H + 7.0), (W / 2 + 9.5, D / 2, H + .4)]
    for bp, p in zip(sp.bezier_points, pts): bp.co = p; bp.handle_left_type = bp.handle_right_type = 'AUTO'
    ho = bpy.data.objects.new('handle', cu); bpy.context.collection.objects.link(ho); cu.materials.append(hm); ho.scale = (1, 1, 1); objs.append(ho)
    return dict(W=W, H=H, D=D, objs=objs, face=(18, 4.0, W - 18, seam - 5.4), up=7.5)

CRATES = dict(wood=crate_wood, plastic=crate_plastic, card=crate_card, metal=crate_metal, fibre=crate_fibre)

def do_crate(name):
    s = setup(); data = CRATES[name]()
    W, H, D, up = data['W'], data['H'], data['D'], data['up']
    yf = (BW - D) / 2.0
    root = bpy.data.objects.new('root', None); bpy.context.collection.objects.link(root)
    for o in data['objs']:
        if o.parent is None: o.parent = root
    for o in bpy.data.objects:
        if o.parent is None and o is not root and o.type in ('MESH', 'CURVE'): o.parent = root
    root.location = (0, yf, ZB)
    vc = ZB * CP + yf * SP
    u0, u1 = -3.5, W + 1.1 * (H + up) + 6.0
    v0, v1 = vc - 7.0, (ZB + H + up) * CP + (yf + D) * SP + 3.0
    W_px, H_px, target = region_camera(u0, v0, u1, v1)
    ctr = Vector(((u0 + u1) / 2, yf + D / 2, ZB + H / 2)); window_light(ctr)
    cat = catcher(-400, 500, -1.5, BW, ZB, 'Belt'); crates = [o for o in bpy.data.objects if o.parent is root]
    # a: crate alone, belt hidden from the camera (it still lights and shadows)
    cat.visible_camera = False; p = os.path.join(TMP, 'a.png'); render(p); A = read(p)
    cat.visible_camera = True; p = os.path.join(TMP, 'b1.png'); s.render.film_transparent = False; render(p); B1 = read(p)[..., :3]
    hide(crates, True); hide([root], True); p = os.path.join(TMP, 'b0.png'); render(p); B0 = read(p)[..., :3]
    ga = A[..., 3]; C, a = solve(B0, B1, amin=ga)
    # the crate's own colour where it is solid comes from the transparent render; the layer under it is the shadow and the reflection
    out_c = np.where((ga > 0.5)[..., None], A[..., :3], C); out_a = np.clip(np.maximum(a, ga), 0, 1)
    rgba = np.concatenate([out_c, out_a[..., None]], axis=2)
    q = 80; kb = write_webp(rgba, os.path.join(OUT, 'crate-%s.webp' % name), q, 78)
    manifest['crate-' + name] = dict(vc=round(vc, 3), w=rgba.shape[1], h=rgba.shape[0], dw=round(rgba.shape[1] / DENS, 1), dh=round(rgba.shape[0] / DENS, 1), left=round(u0 * 3, 1), bottom=round((v0 - vc) * 3, 1),
                                      W=round(W * 3, 1), H=round(H * 3, 1), face=[round(x * 3, 1) for x in data['face']], kb=kb)
    json.dump(manifest, open(MANI, 'w'), indent=1); log('crate', name, manifest['crate-' + name])

# ------------------------------------------------------------------ the belt
def build_belt(x0, x1, mat):
    p = 5.0; hr = 0.55
    prof = [(0.0, 0.0), (2.0, 0.0), (2.55, 1.0), (3.75, 1.0), (4.3, 0.0), (5.0, 0.0)]      # one rib: valley, flank, flat top, flank
    nrib = int(math.ceil((x1 - x0) / p)) + 1; xs = []
    for k in range(nrib):
        for (dx, hh) in prof[:-1]: xs.append((x0 + k * p + dx, hh))
    xs.append((x0 + nrib * p, 0.0))
    ys = [-1.5, 0.0] + [2.0 + i * 2.0 for i in range(44)] + [BW]
    def height(y):                                  # ribs wear down in the track the crates ride on
        d = abs(y - 45.0); w = min(1, max(0, (d - 7.0) / 16.0)); return hr * (0.22 + 0.78 * w)
    vs, fs = [], []; nx = len(xs)
    for y in ys:
        for (x, hh) in xs: vs.append((x, y, ZB - hr + hh * height(y) + (0 if hh else 0)))
    for j in range(len(ys) - 1):
        for i in range(nx - 1): a = j * nx + i; fs.append((a, a + 1, a + 1 + nx, a + nx))
    base = len(vs)
    for (x, hh) in xs: vs.append((x, -1.5, ZB - 1.9))
    for i in range(nx - 1): fs.append((i, base + i, base + i + 1, i + 1))
    o = mkobj('belt', vs, fs, mat)
    for p_ in o.data.polygons: p_.use_smooth = False
    return o

def do_belt():
    s = setup(); P = BPERIOD; mat = rubber_mat('rubber'); u0 = 0.0; u1 = P * 1.5
    o = build_belt(u0 - 10, u1 + 10, mat)
    v0, v1 = (ZB - 2.0) * CP - 1.5 * SP - 0.5, ZB * CP + BW * SP + 0.6
    W_px, H_px, target = region_camera(u0, v0, u1, v1); window_light(Vector(((u0 + u1) / 2, 40, ZB)))
    p = os.path.join(TMP, 'belt.png'); render(p); A = read(p)
    per = int(round(P * K)); half = per // 2; W = A.shape[1]
    pm = A.copy(); pm[..., :3] *= pm[..., 3:4]                      # premultiplied for blending
    wgt = (np.arange(half) / half); wgt = (wgt * wgt * (3 - 2 * wgt))[None, :, None]
    tile = pm[:, :per].copy(); tile[:, :half] = (1 - wgt) * pm[:, per:per + half] + wgt * pm[:, :half]
    al = tile[..., 3:4]; col = tile[..., :3] / np.maximum(al, 1e-4); out = np.concatenate([col, al], axis=2)
    kb = write_webp(out, os.path.join(OUT, 'belt.webp'), 80, 82)
    vtop = ZB * CP + BW * SP
    manifest['belt'] = dict(w=out.shape[1], h=out.shape[0], dw=round(out.shape[1] / DENS, 1), dh=round(out.shape[0] / DENS, 1), v0=round(v0, 3), v1=round(v1, 3), period=round(P * 3, 1), kb=kb)
    json.dump(manifest, open(MANI, 'w'), indent=1); log('belt', manifest['belt'])

# ------------------------------------------------------------------ the frame
def build_frame(x0, x1, paint, primer):
    objs = []; steelm = steel('zinc', (0.55, 0.56, 0.58), (0.9, 0.9, 0.92), .30); dark = steel('dark', (0.2, 0.2, 0.21), (0.5, 0.5, 0.5), .5)
    black = lacquer('black', (0.012, 0.012, 0.013), primer, .4, .8, 0.5, 3.0)
    ZT, ZL = RZ + RR + 0.3 - 0.0, 30.5; ZT = ZB - 1.9 - 0.0 - 0.3; nr = RR + 1.4; sx0 = math.floor(x0 / PITCH) * PITCH
    # near rail: one outline with a round-bottomed notch for every roller
    pts = [(x0, ZL), (x1, ZL), (x1, ZT)]
    cents = [c for c in np.arange(sx0 - PITCH, x1 + PITCH * 2, PITCH) if x0 - 10 < c + PITCH / 2 and c - PITCH / 2 < x1 + 10]
    cents = [15.0 + PITCH * k for k in range(int(math.floor((x0 - 20) / PITCH)), int(math.ceil((x1 + 20) / PITCH)) + 1)]
    cents = [c for c in cents if x0 - 20 < c < x1 + 20]
    for c in sorted(cents, reverse=True):
        top = [(c + nr, ZT)] + [(c + nr * math.cos(a), RZ + nr * math.sin(a) * 1.0) for a in np.linspace(math.radians(0.01), -math.pi - math.radians(0.01), 22)] + [(c - nr, ZT)]
        pts += [(x, z) for x, z in top if x0 - 1 <= x <= x1 + 1 or True]
    pts.append((x0, ZT))
    clean = []
    for pt in pts:
        if not clean or abs(pt[0] - clean[-1][0]) + abs(pt[1] - clean[-1][1]) > 1e-4: clean.append(pt)
    rail = prism(clean, 0.0, 0.45, paint, .05, 'rail', 2, 'y', 40); objs.append(rail)
    objs.append(bx(x0, x1, 0.0, 4.2, ZL - 0.4, ZL, paint, .06, 'lowerflange'))
    xs = sorted(cents)
    for a, b in zip(xs[:-1], xs[1:]): objs.append(bx(a + nr + 0.0, b - nr, 0.0, 4.0, ZT - 0.42, ZT, paint, .06, 'topflange'))
    # hazard edge: black stripes on the lower 6 cm of the rail
    k = 0
    for xs0 in np.arange(math.floor(x0 / 7.5) * 7.5 - 7.5, x1 + 7.5, 7.5):
        zA, zB = ZL + 0.9, ZL + 6.9
        pts2 = [(xs0, zA), (xs0 + 3.75, zA), (xs0 + 3.75 + 6.0, zB), (xs0 + 6.0, zB)]
        objs.append(prism(pts2, -0.05, 0.0, black, .0, 'stripe', 0, 'y'))
    # bolts: two rows in every gap between rollers
    for c in cents:
        xb = c + PITCH / 2
        if x0 < xb < x1:
            for zb in (ZT - 4.2, 44.0): objs += list(hexbolt(xb, 0.0, zb, steelm, .98, .7, 1.55, steelm))
    # rollers with a turned end: the paint mark is added later by the page
    prof = [(0.0, 0.55), (1.9, 0.55), (1.9, 1.0), (3.5, 1.0), (3.5, 1.5), (3.95, 1.5), (3.95, 1.0), (RR - .6, 1.0), (RR, 1.5), (RR, 86.5), (RR - .6, 87.0), (0.0, 87.0)]
    rs = steel('roller', (0.50, 0.51, 0.53), (0.9, 0.9, 0.92), .26, stretch=(30, 0.25, 30))
    for c in cents:
        objs.append(lathe_y(prof, rs, (c, 0, RZ), 72, 'roller'))
        bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=1.15, depth=0.5, location=(c, 0.42, RZ), rotation=(math.radians(90), 0, math.radians(15))); nut = bpy.context.object; nut.data.materials.append(steelm); finish(nut, .06, 2); objs.append(nut)
    # legs: near and far, and a foot plate with a levelling bolt
    for lx in np.arange(math.floor(x0 / 90) * 90 + 45.0, x1 + 90, 90.0):
        if not (x0 - 10 < lx < x1 + 10): continue
        for yy in (3.0, BW - 10.0):
            objs.append(bx(lx - 3.6, lx + 3.6, yy, yy + 7.0, 1.0, ZL + 0.2, paint, .25, 'leg'))
            objs.append(bx(lx - 7.2, lx + 7.2, yy - 3.6, yy + 10.6, 0.0, 0.9, paint, .15, 'foot'))
            for dx, dy in ((-5.4, -1.6), (5.4, -1.6), (-5.4, 8.6), (5.4, 8.6)):
                if yy < 10: objs += list(hexbolt(lx + dx, yy + dy - 0.0, 0.9, steelm, .75, .5, 1.1, steelm)) if False else []
        objs.append(bx(lx - 3.6, lx + 3.6, 3.0, 4.0, 11.0, 14.4, paint, .12, 'brace')) if False else None
    return objs, cents

def do_frame():
    s = setup(); P = PERIOD; u0, u1 = 0.0, P * 1.5
    paint = lacquer('yellow', lin(PAINT), (0.11, 0.115, 0.12), .34, .95, 1.0, 1.0); primer = (0.11, 0.115, 0.12)
    objs, cents = build_frame(u0 - 25, u1 + 25, paint, primer)
    v0, v1 = -2.0, (ZB - 1.9 + 0.3) * CP + 0.6
    W_px, H_px, target = region_camera(u0, v0, u1, v1); window_light(Vector(((u0 + u1) / 2, 20, 40)))
    belt = bx(u0 - 60, u1 + 60, -1.5, BW, ZB - 1.9, ZB, flat('b', (0.03, 0.03, 0.03), .6), .0, 'beltcaster')
    floor = catcher(-400, 600, -200, 300, 0.0, 'Floor', .36, .65, .3)
    hide([floor], False)
    s.render.film_transparent = True
    # alpha of the machine
    cam_only([floor, belt], False); p = os.path.join(TMP, 'fa.png'); render(p); A = read(p)
    # beauty with the floor, then the floor alone
    cam_only([floor], True); s.render.film_transparent = False; p = os.path.join(TMP, 'fb1.png'); render(p); B1 = read(p)[..., :3]
    hide(objs + [belt], True); p = os.path.join(TMP, 'fb0.png'); render(p); B0 = read(p)[..., :3]
    hide(objs + [belt], False); cam_only([belt], False); s.render.film_transparent = True; p = os.path.join(TMP, 'fc.png'); cam_only([floor], False); render(p); Bc = read(p)       # machine in its own colour on nothing
    ga = A[..., 3]; C1, a1 = solve(B0, B1, amin=ga)
    layer_c = np.where((ga > 0.5)[..., None], Bc[..., :3], C1); layer_a = np.maximum(a1, ga)
    # split the beauty into "paint times light" and "everything that is not paint", so that the frame can take any colour:
    #   beauty = k * PAINT + N.  k: how yellow a pixel is.  N: what is left (steel, black, dust, highlights), always neutral.
    P0 = np.array(lin_to_srgb(lin(PAINT)), dtype=np.float32); Bc3 = Bc[..., :3]
    k = np.clip((Bc3[..., 0] - Bc3[..., 2]) / (P0[0] - P0[2]), 0, 1); k = np.where(ga > 0.02, k, 0)
    left = np.clip(Bc3 - k[..., None] * P0[None, None, :], 0, 1); grey = left.mean(axis=2, keepdims=True); left = grey + (left - grey) * .35
    aD = np.clip(left.max(axis=2), 0, 1); CD = np.clip(left / np.maximum(aD, 1e-3)[..., None], 0, 1); Sp = np.clip(k / np.maximum(1 - aD, 1e-3), 0, 1)
    log('paint share', round(float(k[ga > 0.9].mean()), 3), 'neutral share', round(float(aD[ga > 0.9].mean()), 3))
    on = (ga > 0.02)[..., None]; aD = np.where(ga > 0.02, aD * np.clip(ga, 0, 1), layer_a); CD = np.where(on, CD, layer_c)
    CD = np.where((aD < 0.004)[..., None], 0.0, CD)
    shade = np.concatenate([np.repeat(Sp[..., None], 3, axis=2), ga[..., None]], axis=2)
    detail = np.concatenate([CD, aD[..., None]], axis=2)
    per = int(round(P * K)); half = per // 2
    def tile(img):
        pm = img.copy(); pm[..., :3] *= pm[..., 3:4]
        wgt = (np.arange(half) / half); wgt = (wgt * wgt * (3 - 2 * wgt))[None, :, None]
        t_ = pm[:, :per].copy(); t_[:, :half] = (1 - wgt) * pm[:, per:per + half] + wgt * pm[:, :half]
        al = t_[..., 3:4]; return np.concatenate([t_[..., :3] / np.maximum(al, 1e-4), al], axis=2)
    k1 = write_webp(tile(shade), os.path.join(OUT, 'frame-shade.webp'), 72, 80); k2 = write_webp(tile(detail), os.path.join(OUT, 'frame-detail.webp'), 80, 82)
    wins = [round((c - 0.0) * 3, 1) for c in cents if 0 <= c < P]
    manifest['frame'] = dict(w=per, h=shade.shape[0], dw=round(per / DENS, 1), dh=round(shade.shape[0] / DENS, 1), v0=v0, v1=v1, period=round(P * 3, 1), kb=[k1, k2], rollers=wins, rollerR=round(RR * 3, 1), rollerZ=round(RZ, 2),
                             rollerV=round(RZ * CP, 3), paint=PAINT)
    json.dump(manifest, open(MANI, 'w'), indent=1); log('frame', manifest['frame'])

def lin_to_srgb(c): return tuple((12.92 * x if x <= 0.0031308 else 1.055 * x ** (1 / 2.4) - 0.055) for x in c)

# ------------------------------------------------------------------ the wall
def do_wall():
    rng = np.random.default_rng(7); Wp, Hp = 1280, 560
    def fbm(beta, scale=1.0):
        f = np.fft.fftfreq(Hp)[:, None] ** 2 + np.fft.fftfreq(Wp)[None, :] ** 2; f[0, 0] = 1
        z = (rng.standard_normal((Hp, Wp)) + 1j * rng.standard_normal((Hp, Wp))) / (f ** (beta / 2)) / scale; z[0, 0] = 0
        a = np.real(np.fft.ifft2(z)); return (a - a.mean()) / a.std()
    big = fbm(2.6); mid = fbm(1.6); fine = fbm(.6)
    yy, xx = np.mgrid[0:Hp, 0:Wp].astype(np.float32); xn, yn = xx / Wp, yy / Hp
    roller = np.sin(xx * 0.9 + big * 3) * 0.0 + (fbm(3.4) * 0.5)
    g = 0.5 + 0.030 * big + 0.020 * mid + 0.014 * fine + 0.012 * roller
    pool = np.exp(-(((xn - 0.12) / 0.42) ** 2 + ((yn - 0.05) / 0.55) ** 2)); g += 0.085 * pool                 # the window light on the wall
    mull = np.exp(-(((xn - 0.12) % 0.16 - 0.08) ** 2) / 0.00025) * 0.0
    g += -0.016 * pool * np.clip(np.sin((xn * 3.2 + 0.1) * math.pi * 2) * 1.5, 0, 1) * (yn < 0.7)           # faint muntin shadows inside the pool
    # pits: small dark holes with a lit rim toward the top left
    for _ in range(220):
        cx, cy = rng.uniform(0, Wp), rng.uniform(0, Hp); r = rng.uniform(.8, 2.6)
        d2 = (xx - cx) ** 2 + (yy - cy) ** 2; hole = np.exp(-d2 / (2 * r * r)); rim = np.exp(-((xx - cx + r * .7) ** 2 + (yy - cy + r * .7) ** 2) / (2 * (r * .9) ** 2))
        g += -0.11 * hole * rng.uniform(.4, 1) + 0.04 * np.clip(rim - hole, 0, 1)
    # form-tie holes, in a grid, painted over
    for tx in (0.23, 0.53, 0.83):
        for ty in (0.22, 0.78):
            cx, cy = tx * Wp, ty * Hp; r = 4.2
            d2 = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2); g += -0.09 * np.exp(-(d2 / r) ** 4) + 0.045 * np.exp(-(((xx - cx + 1.2) ** 2 + (yy - cy + 1.2) ** 2) ** .5 - r) ** 2 / 2.5) * (d2 > r)
    # the worn line: a pale scuffed stripe where trolleys have brushed the wall
    wl = 0.60 + 0.012 * big[:, :1]; edge = np.exp(-((yn - 0.56) / 0.016) ** 2)
    streak = np.clip(0.5 + 0.9 * fbm(1.0)[:, :] * 0.0 + 0.5 * np.sin(xx / 5.0 + fbm(2.0) * 4) * 0.2, 0, 1)
    scuff = np.clip(fbm(1.2) * .5 + .45, 0, 1) * edge; g += 0.060 * scuff + 0.012 * edge
    g = np.clip(g, 0.02, 0.98)
    rgba = np.concatenate([np.repeat(g[..., None], 3, axis=2), np.ones((Hp, Wp, 1), np.float32)], axis=2)
    h, w = g.shape; a8 = (g * 255 + .5).astype(np.uint8); tmp = os.path.join(TMP, 'wall.png')
    subprocess.run(['magick', '-size', '%dx%d' % (w, h), '-depth', '8', 'gray:-', tmp], input=a8.tobytes(), check=True)
    dst = os.path.join(OUT, 'wall.webp'); subprocess.run(['cwebp', '-q', '58', '-m', '6', '-quiet', tmp, '-o', dst], check=True)
    kb = round(os.path.getsize(dst) / 1024, 1); log('webp wall', w, h, kb, 'KB'); manifest['wall'] = dict(w=w, h=h, kb=kb); json.dump(manifest, open(MANI, 'w'), indent=1)

if MODE == 'crate': do_crate(NAME)
elif MODE == 'belt': do_belt()
elif MODE == 'frame': do_frame()
elif MODE == 'wall': do_wall()
else: raise SystemExit('Name a mode: crate <wood|plastic|card|metal|fibre> | belt | frame | wall')
