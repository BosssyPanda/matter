# Reel deck: the hardware that stands on the brushed face. Keys (graphite and ivory, up and pressed), the head block, one tape roller, the red lamp.
# node scripts/blend.mjs studio/parts/reel-deck.py [quick]
# 1 BU = 100 design px (dp), 2 picture px per dp. Camera straight above, orthographic. Light: sun from the top left (azimuth 135, elevation 38) + soft sky.
# Every sprite is lit on its own and carries its own shadow as alpha (shadow catcher), so it can stand on any colour of face.
import sys, os, math, subprocess
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *

QUICK = 'quick' in ARGS
OUT = os.path.join(ROOT, 'public/assets/parts/reel-deck'); TMP = os.path.join(ROOT, '.cache/studio/reel-deck')
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
PPD = 2.0

def stage(w_dp, h_dp, cx, cy, samples=72):
    s = fresh(int(w_dp * PPD), int(h_dp * PPD), samples=samples, transparent=True)
    sky((0.80, 0.84, 0.92), 0.62)
    sun(38, 135, 4.2, 3.0)
    bpy.ops.mesh.primitive_plane_add(size=30, location=(0, 0, 0)); p = bpy.context.object; p.is_shadow_catcher = True
    camera((cx, cy, 10), (cx, cy, 0), ortho=max(w_dp, h_dp) / 100.0)
    return s

def finish_sprite(name):
    png = os.path.join(TMP, name + '.png')
    if QUICK: quick(60, 20)
    save(png)
    if not QUICK:
        subprocess.run(['cwebp', '-q', '84', '-alpha_q', '92', '-m', '6', '-quiet', png, '-o', os.path.join(OUT, name + '.webp')], check=True)

GRAPH = lambda: material('Graphite', hexc('#1d1b19'), 0.34, 0.0, coat=0.55, coat_rough=0.18)
IVORY = lambda: material('Ivory', hexc('#e6d9b8'), 0.42, 0.0, coat=0.25, coat_rough=0.3)

def bump(m, scale, strength, detail=8):
    t = m.node_tree; n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail
    b = t.nodes.new('ShaderNodeBump'); b.inputs['Strength'].default_value = strength
    t.links.new(n.outputs['Fac'], b.inputs['Height']); t.links.new(b.outputs['Normal'], t.nodes['Principled BSDF'].inputs['Normal'])

def brushed(color, rough=0.3, aniso=0.0):
    m = material('Brushed', hexc(color), rough, 1.0)
    t = m.node_tree; b = t.nodes['Principled BSDF']
    c = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (2.0, 260.0, 1.0)
    n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Detail'].default_value = 6; n.inputs['Scale'].default_value = 3.0
    bm = t.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.08; bm.inputs['Distance'].default_value = 0.02
    t.links.new(c.outputs['Object'], mp.inputs['Vector']); t.links.new(mp.outputs['Vector'], n.inputs['Vector'])
    t.links.new(n.outputs['Fac'], bm.inputs['Height']); t.links.new(bm.outputs['Normal'], b.inputs['Normal'])
    return m

def key(name, ivory, up):
    W, H = 1.30 * 100, 1.90 * 100
    stage(W, H, 0.11, -0.11)
    h, bv = (0.22, 0.085) if up else (0.10, 0.05)
    m = IVORY() if ivory else GRAPH()
    bump(m, 90, 0.03 if ivory else 0.015)
    box((0.84, 1.50, h), (0, 0, h / 2), bv, m, 'Key')
    finish_sprite(name)

def roller(name):
    W = H = 100 * 1.0
    stage(W, H, 0, 0)
    al = brushed('#cfc7b8', 0.26)
    dark = material('Dark', hexc('#171513'), 0.5, 0.0)
    lathe([(0, 0), (0.46, 0), (0.46, 0.10), (0.435, 0.15), (0.40, 0.155), (0.17, 0.155), (0, 0.155)], (0, 0, 0), al, 160)
    lathe([(0.20, 0.15), (0.385, 0.15), (0.39, 0.19), (0.37, 0.235), (0.30, 0.25), (0.22, 0.235), (0.20, 0.19)], (0, 0, 0), dark, 128)
    lathe([(0, 0.15), (0.17, 0.15), (0.17, 0.25), (0.14, 0.29), (0.06, 0.305), (0, 0.305)], (0, 0, 0), al, 96)
    finish_sprite(name)

def lamp(name, on):
    W = H = 90.0
    stage(W, H, 0, 0)
    chrome = brushed('#d8d2c6', 0.18)
    lathe([(0, 0), (0.42, 0), (0.42, 0.05), (0.40, 0.09), (0.34, 0.12), (0.30, 0.10), (0.30, 0.02), (0, 0.02)], (0, 0, 0), chrome, 128)
    if on:
        g = material('Glass', hexc('#ff3a22'), 0.12, 0.0, transmission=0.0)
        b = g.node_tree.nodes['Principled BSDF']; b.inputs['Emission Color'].default_value = (1.0, 0.05, 0.02, 1); b.inputs['Emission Strength'].default_value = 1.7
    else:
        g = material('Glass', hexc('#5a0d0a'), 0.08, 0.0, coat=1.0, coat_rough=0.03)
    lathe([(0, 0.02), (0.29, 0.02), (0.29, 0.07), (0.25, 0.14), (0.16, 0.19), (0, 0.205)], (0, 0, 0), g, 128)
    finish_sprite(name)

def head(name):
    # tape line at y = 0 (the top edge of everything that touches the tape); the housing hangs below it; x from -2.2 to 2.2
    W, H = 4.6 * 100, 1.9 * 100
    stage(W, H, 0, -0.62)
    gr = GRAPH(); bump(gr, 60, 0.02)
    al = brushed('#d3c7ae', 0.30)
    mu = brushed('#aeb2b4', 0.22)
    black = material('Black', hexc('#0b0a09'), 0.7, 0.0)
    brass = material('Brass', hexc('#b98f3c'), 0.3, 1.0)
    box((3.95, 1.10, 0.20), (0, -0.60, 0.10), 0.05, gr, 'Housing')
    box((2.20, 0.66, 0.14), (0, -0.30, 0.27), 0.04, al, 'Cover')
    for i, x in enumerate((-0.72, 0, 0.72)):
        box((0.46, 0.30, 0.20), (x, -0.20, 0.44), 0.035, mu, f'Head{i}')
        box((0.035, 0.10, 0.2), (x, -0.075, 0.45), 0.0, black, f'Gap{i}')     # the gap of the head at the front edge
        box((0.20, 0.025, 0.02), (x, -0.20, 0.55), 0.0, brass, f'Pole{i}')
    for sx in (-1, 1):
        # seat for each roller, and a guide post just inside it
        lathe([(0, 0), (0.52, 0), (0.52, 0.02), (0.50, 0.035), (0, 0.035)], (sx * 1.58, -0.36, 0.20), black, 96)
        lathe([(0, 0), (0.06, 0), (0.06, 0.26), (0.04, 0.29), (0, 0.29)], (sx * 1.12, -0.07, 0.20), al, 48)
        for sy in (-1, 1):
            lathe([(0, 0), (0.07, 0), (0.07, 0.03), (0.05, 0.045), (0, 0.045)], (sx * 1.82, -0.60 + sy * 0.38, 0.20), brass, 32)
    finish_sprite(name)

WHAT = [a for a in ARGS if a != 'quick'] or ['all']
if 'all' in WHAT or 'keys' in WHAT:
    key('key-graphite-up', False, True); key('key-graphite-down', False, False)
    key('key-ivory-up', True, True); key('key-ivory-down', True, False)
if 'all' in WHAT or 'head' in WHAT: head('head')
if 'all' in WHAT or 'roller' in WHAT: roller('roller')
if 'all' in WHAT or 'lamp' in WHAT: lamp('lamp-off', False); lamp('lamp-on', True)
print('MATTER done')
