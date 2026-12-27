# Record crate: a dark birch plywood crate, seen from 24 degrees above, straight on. Orthographic, 24 px per cm, lamp top left.
# Three pictures, same camera: back (back board, floor, soft shadow on the ground), front (front board + two sloped sides, finger joints, plies on every cut edge), mask (where the stain goes: faces only).
# node scripts/blend.mjs studio/parts/record-crate.py <back|front|mask ...> [quick]
import sys, os, json, math, subprocess, re
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
from mathutils import Vector

QUICK = 'quick' in ARGS
WHAT = [a for a in ARGS if a != 'quick'] or ['front']
TMP = os.path.join(ROOT, '.cache/studio/record-crate'); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(ROOT, 'public/assets/parts/record-crate') if not QUICK else os.path.join(TMP, 'quick'); os.makedirs(OUT, exist_ok=True)
MANI = os.path.join(TMP, 'manifest.json'); manifest = json.load(open(MANI)) if os.path.exists(MANI) else {}
PPU = 24; E = math.radians(24); SE, CE = math.sin(E), math.cos(E)
FW, FH = 960, 744; VC = 9.4          # frame in px; VC = height on the screen of the frame's centre, cm
T = 1.9; HW = 16.4; OW = HW + T      # board thickness, inner half width, outer half width
ZF, ZFI, ZB, ZBI = 9.0, 7.5, -9.0, -7.5   # front outer/inner, back outer/inner (toward the viewer is positive)
HF, HB = 6.8, 22.0; FLOOR = 1.5; FING = 1.7
def W(x, y, z): return (x, -z, y)    # my scene (x right, y up, z toward the viewer) to Blender (x, y away, z up)
def ytop(z): return HF + (ZF - z) * (HB - HF) / (ZF - ZB)

def mesh_prism(name, pts, axis, c0, c1):
    """pts: polygon in the plane perpendicular to axis ('z': points are (x,y); 'x': points are (z,y)); extruded from c0 to c1."""
    bm = bmesh.new()
    if axis == 'z': a = [bm.verts.new(W(x, y, c0)) for x, y in pts]
    else: a = [bm.verts.new(W(c0, y, z)) for z, y in pts]
    f = bm.faces.new(a)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    vs = [v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=vs, vec=(0, -(c1 - c0), 0) if axis == 'z' else (c1 - c0, 0, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o

def N(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def L(t, a, b): t.links.new(a, b)

def veneer(name, grain, seed, flat=None, knots=None):
    """Light birch veneer. grain: world axis index the fibres run along (0 x, 1 y). flat: a plain colour (mask passes)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    if flat is not None:
        t.nodes.clear(); out = N(t, 'ShaderNodeOutputMaterial'); e = N(t, 'ShaderNodeEmission'); e.inputs['Color'].default_value = (*flat, 1); e.inputs['Strength'].default_value = 1; L(t, e.outputs[0], out.inputs[0]); return m
    tc = N(t, 'ShaderNodeTexCoord'); off = ((seed * 7.31) % 13.0, (seed * 3.17) % 9.0, (seed * 5.43) % 11.0)
    sep = N(t, 'ShaderNodeSeparateXYZ'); L(t, tc.outputs['Object'], sep.inputs[0])
    gco, pco = sep.outputs[grain], sep.outputs[2]
    def M(op, a_, b_=None, c_=None, clamp=False):
        n = N(t, 'ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a_, b_, c_)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: L(t, v, n.inputs[i])
        return n.outputs[0]
    # a few knots: the fibres bend round them and the wood is dark in the middle
    dev, kmin = pco, None
    for (g0, p0, ag, ap) in (knots or []):
        u = M('DIVIDE', M('SUBTRACT', gco, g0), ag); v = M('DIVIDE', M('SUBTRACT', pco, p0), ap)
        r2 = M('ADD', M('MULTIPLY', u, u), M('MULTIPLY', v, v))
        f = M('DIVIDE', 1.0, M('ADD', M('MULTIPLY', r2, 2.4), 1.0))
        dev = M('ADD', dev, M('MULTIPLY', M('MULTIPLY', v, f), ap * 1.3))
        kr = N(t, 'ShaderNodeValToRGB'); kr.color_ramp.elements[0].position = 0.0; kr.color_ramp.elements[0].color = (0.22, 0.22, 0.22, 1); kr.color_ramp.elements[1].position = 1.0; kr.color_ramp.elements[1].color = (1, 1, 1, 1)
        e1 = kr.color_ramp.elements.new(0.2); e1.color = (0.42, 0.42, 0.42, 1); e2 = kr.color_ramp.elements.new(0.55); e2.color = (0.86, 0.86, 0.86, 1)
        L(t, r2, kr.inputs['Fac'])
        kc = N(t, 'ShaderNodeSeparateColor'); L(t, kr.outputs['Color'], kc.inputs[0]); kk = kc.outputs[0]
        kmin = kk if kmin is None else M('MINIMUM', kmin, kk)
    comp = [sep.outputs[0], sep.outputs[1], sep.outputs[2]]; comp[2] = dev
    cx = N(t, 'ShaderNodeCombineXYZ'); L(t, comp[0], cx.inputs[0]); L(t, comp[1], cx.inputs[1]); L(t, comp[2], cx.inputs[2]); vec = cx.outputs[0]
    sc = [9.0, 9.0, 9.0]; sc[grain] = 0.16
    mp = N(t, 'ShaderNodeMapping'); mp.inputs['Location'].default_value = off; mp.inputs['Scale'].default_value = tuple(sc); L(t, vec, mp.inputs['Vector'])
    fine = [1.0, 1.0, 1.0]; fine[grain] = 0.012
    mf = N(t, 'ShaderNodeMapping'); mf.inputs['Location'].default_value = (off[1], off[2], off[0]); mf.inputs['Scale'].default_value = tuple(f_ * 70 for f_ in fine); L(t, vec, mf.inputs['Vector'])
    n1 = N(t, 'ShaderNodeTexNoise', Scale=1.0, Detail=6.0, Roughness=0.55, Distortion=0.35); L(t, mp.outputs[0], n1.inputs['Vector'])
    n2 = N(t, 'ShaderNodeTexNoise', Scale=1.0, Detail=3.0, Roughness=0.6); L(t, mf.outputs[0], n2.inputs['Vector'])
    r1 = N(t, 'ShaderNodeValToRGB'); r1.color_ramp.elements[0].position = 0.38; r1.color_ramp.elements[1].position = 0.68; L(t, n1.outputs['Fac'], r1.inputs['Fac'])
    r2_ = N(t, 'ShaderNodeValToRGB'); r2_.color_ramp.elements[0].position = 0.35; r2_.color_ramp.elements[1].position = 0.7; L(t, n2.outputs['Fac'], r2_.inputs['Fac'])
    wv = N(t, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='Z', wave_profile='SIN'); wv.inputs['Scale'].default_value = 2.4; wv.inputs['Distortion'].default_value = 1.6; wv.inputs['Detail'].default_value = 1.0
    mw = N(t, 'ShaderNodeMapping'); mw.inputs['Location'].default_value = off; sw = [0.04, 0.04, 0.04]; sw[2] = 1.0; mw.inputs['Scale'].default_value = tuple(sw); L(t, vec, mw.inputs['Vector']); L(t, mw.outputs[0], wv.inputs['Vector'])
    rw = N(t, 'ShaderNodeValToRGB'); rw.color_ramp.elements[0].position = 0.3; rw.color_ramp.elements[1].position = 0.8; L(t, wv.outputs['Fac'], rw.inputs['Fac'])
    big = N(t, 'ShaderNodeTexNoise', noise_dimensions='4D', Scale=0.09, Detail=2.0, Roughness=0.5); L(t, tc.outputs['Object'], big.inputs['Vector']); big.inputs['W'].default_value = seed
    tone = M('ADD', M('ADD', M('MULTIPLY', r1.outputs[0], 0.3), M('MULTIPLY', r2_.outputs[0], 0.2)), M('ADD', M('MULTIPLY', rw.outputs[0], 0.42), M('MULTIPLY', big.outputs['Fac'], 0.22)))
    if kmin is not None: tone = M('ADD', tone, M('MULTIPLY_ADD', kmin, -0.8, 0.8), clamp=True)
    cr = N(t, 'ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.0; cr.color_ramp.elements[0].color = (*hexc('#ecd3a6'), 1); cr.color_ramp.elements[1].position = 1.0; cr.color_ramp.elements[1].color = (*hexc('#8c6232'), 1)
    L(t, tone, cr.inputs['Fac']); L(t, cr.outputs['Color'], b.inputs['Base Color'])
    bump = N(t, 'ShaderNodeBump', Strength=0.12, Distance=0.02); L(t, n2.outputs['Fac'], bump.inputs['Height']); L(t, bump.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.42; b.inputs['Specular IOR Level'].default_value = 0.4; b.inputs['Coat Weight'].default_value = 0.22; b.inputs['Coat Roughness'].default_value = 0.18
    return m

def plies(name, thick, seed, flat=None):
    """The cut edge of 9 ply plywood: layers stacked along the thickness axis (world axis index thick), thin dark glue lines, each ply a little different."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    if flat is not None:
        t.nodes.clear(); out = N(t, 'ShaderNodeOutputMaterial'); e = N(t, 'ShaderNodeEmission'); e.inputs['Color'].default_value = (*flat, 1); L(t, e.outputs[0], out.inputs[0]); return m
    tc = N(t, 'ShaderNodeTexCoord'); sp = N(t, 'ShaderNodeSeparateXYZ'); L(t, tc.outputs['Object'], sp.inputs[0])
    ax = sp.outputs[thick]
    sh = N(t, 'ShaderNodeMath', operation='ADD'); sh.inputs[1].default_value = 0.37 + seed * 0.011; L(t, ax, sh.inputs[0])
    dv = N(t, 'ShaderNodeMath', operation='DIVIDE'); dv.inputs[1].default_value = T / 9.0; L(t, sh.outputs[0], dv.inputs[0])
    fr = N(t, 'ShaderNodeMath', operation='FRACT'); L(t, dv.outputs[0], fr.inputs[0])
    fl = N(t, 'ShaderNodeMath', operation='FLOOR'); L(t, dv.outputs[0], fl.inputs[0])
    wn = N(t, 'ShaderNodeTexWhiteNoise', noise_dimensions='1D'); L(t, fl.outputs[0], wn.inputs['W'])
    glue = N(t, 'ShaderNodeMath', operation='LESS_THAN'); glue.inputs[1].default_value = 0.13; L(t, fr.outputs[0], glue.inputs[0])
    tone = N(t, 'ShaderNodeValToRGB'); tone.color_ramp.elements[0].color = (*hexc('#d9bd8c'), 1); tone.color_ramp.elements[1].color = (*hexc('#f1dfb9'), 1); L(t, wn.outputs['Value'], tone.inputs['Fac'])
    # fine pores along the cut
    tcp = N(t, 'ShaderNodeTexNoise', Scale=26.0, Detail=4.0, Roughness=0.6); L(t, tc.outputs['Object'], tcp.inputs['Vector'])
    pr = N(t, 'ShaderNodeMix', data_type='RGBA', blend_type='MULTIPLY'); pr.inputs['Factor'].default_value = 0.0
    g = N(t, 'ShaderNodeMix', data_type='RGBA'); g.inputs[7].default_value = (*hexc('#6b4a28'), 1)
    L(t, glue.outputs[0], g.inputs['Factor']); L(t, tone.outputs['Color'], g.inputs[6])
    dk = N(t, 'ShaderNodeMath', operation='MULTIPLY'); dk.inputs[1].default_value = 0.0; 
    L(t, g.outputs[2], b.inputs['Base Color'])
    bump = N(t, 'ShaderNodeBump', Strength=0.25, Distance=0.02); L(t, tcp.outputs['Fac'], bump.inputs['Height']); L(t, bump.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.55; b.inputs['Specular IOR Level'].default_value = 0.25
    return m

def finish(o, bevel=0.05):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    md = o.modifiers.new('Bv', 'BEVEL'); md.width = bevel; md.segments = 2; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(35)
    bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.shade_smooth()
    try: o.data.set_sharp_from_angle(angle=math.radians(35))
    except Exception: pass
    o.select_set(False); return o

def board(name, pts, axis, c0, c1, grain, thick, seed, mask=False, knots=None):
    o = mesh_prism(name, pts, axis, c0, c1)
    if mask: mv, me = veneer('v' + name, grain, seed, flat=(1, 1, 1)), plies('p' + name, thick, seed, flat=(0, 0, 0))
    else: mv, me = veneer('v' + name, grain, seed, knots=knots), plies('p' + name, thick, seed)
    o.data.materials.append(mv); o.data.materials.append(me)
    ax = Vector((1, 0, 0)) if axis == 'x' else Vector((0, 1, 0))
    for p in o.data.polygons: p.material_index = 0 if abs(p.normal.dot(ax)) > 0.9 else 1
    return finish(o)

def crate(kind, mask=False):
    """kind: 'front' (front board, both sides) or 'back' (back board and floor). Returns the objects that show."""
    objs = []
    if kind == 'front':
        F = FING
        fp = [(-OW, 0), (OW, 0), (OW, F), (HW, F), (HW, 2 * F), (OW, 2 * F), (OW, 3 * F), (HW, 3 * F), (HW, HF), (-HW, HF), (-HW, 3 * F), (-OW, 3 * F), (-OW, 2 * F), (-HW, 2 * F), (-HW, F), (-OW, F)]
        objs.append(board('front', fp, 'z', ZFI, ZF, 0, 1, 1, mask, knots=[(-11.8, 4.5, 3.0, 0.95), (6.4, 5.3, 2.4, 0.8), (13.3, 2.1, 2.6, 0.85)]))
        sp = [(ZB, 0), (ZFI, 0), (ZFI, FING), (ZF, FING), (ZF, 2 * FING), (ZFI, 2 * FING), (ZFI, 3 * FING), (ZF, 3 * FING), (ZF, ytop(ZF)), (ZB, HB)]
        objs.append(board('sideR', sp, 'x', HW, OW, 1, 0, 2, mask)); objs.append(board('sideL', sp, 'x', -OW, -HW, 1, 0, 3, mask))
    else:
        objs.append(board('back', [(-HW, 0), (HW, 0), (HW, HB), (-HW, HB)], 'z', ZB, ZBI, 0, 1, 4, mask))
        objs.append(board('floor', [(-HW, 0), (HW, 0), (HW, FLOOR), (-HW, FLOOR)], 'z', ZBI, ZFI, 0, 1, 5, mask))
    return objs

def hidden(o, shade=True):
    if not shade: o.visible_shadow = False
    for a in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission'): setattr(o, a, False)

def lamp():
    s = bpy.context.scene; bg = s.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.42, 0.52, 0.68, 1); bg.inputs[1].default_value = 0.34
    k = area(W(-46, 44, 40), W(0, 6, 0), 1, 26000, (1.0, 0.95, 0.88)); k.data.shape = 'RECTANGLE'; k.data.size = 30; k.data.size_y = 24; k.visible_camera = False

def frame_cam():
    look = Vector((0, VC * SE, VC * CE)); at = look + Vector((0, -CE, SE)) * 500
    c = camera(tuple(at), tuple(look), lens=50, ortho=max(FW, FH) / PPU); c.data.clip_start = 1; c.data.clip_end = 3000
    return c

def trim(png):
    r = subprocess.run(['magick', png, '-alpha', 'extract', '-fuzz', '1%', '-format', '%@', 'info:'], capture_output=True, text=True).stdout.strip()
    m = re.match(r'(\d+)x(\d+)\+(\d+)\+(\d+)', r); return tuple(int(v) for v in m.groups())

def emit(png, name, q=78, alpha_only=False):
    pct = 35 if QUICK else 100; rs = pct / 100
    if alpha_only:   # white where the mask is white, alpha = coverage x whiteness
        subprocess.run(['magick', png, '(', '-clone', '0', '-channel', 'R', '-separate', '+channel', ')', '(', '-clone', '0', '-alpha', 'extract', ')', '-delete', '0', '-compose', 'Multiply', '-composite', '-colorspace', 'sRGB', 'tmp-a.png'], cwd=TMP, check=True)
        subprocess.run(['magick', '-size', '%dx%d' % (int(FW * rs), int(FH * rs)), 'xc:white', os.path.join(TMP, 'tmp-a.png'), '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', png], check=True)
    if name == 'crate-back': subprocess.run(['magick', png, '-channel', 'RGB', '-evaluate', 'Multiply', '0.42', '+channel', png], check=True)
    w, h, x, y = trim(png); pad = 2; x = max(0, x - pad); y = max(0, y - pad); w = min(int(FW * rs) - x, w + 2 * pad); h = min(int(FH * rs) - y, h + 2 * pad)
    tmp = png.replace('.png', '-c.png'); subprocess.run(['magick', png, '-crop', '%dx%d+%d+%d' % (w, h, x, y), '+repage', tmp], check=True)
    dst = os.path.join(OUT, name + '.webp')
    subprocess.run(['cwebp', '-q', str(q), '-alpha_q', '70', '-m', '6', '-quiet', tmp, '-o', dst], check=True)
    X, Y, Wp, Hp = x / rs, y / rs, w / rs, h / rs
    manifest[name] = dict(file=name + '.webp', left=round((X - FW / 2) / PPU, 3), top=round(VC + (FH / 2 - Y) / PPU, 3), w=round(Wp / PPU, 3), h=round(Hp / PPU, 3), kb=round(os.path.getsize(dst) / 1024, 1))
    json.dump(manifest, open(MANI, 'w'), indent=1); print('MATTER emit', name, manifest[name])

def run(kind):
    s = fresh(FW, FH, 64 if not QUICK else 20, transparent=True); s.cycles.device = 'CPU'; s.render.threads = 6
    s.render.resolution_percentage = 35 if QUICK else 100
    mask = kind == 'mask'
    if mask: s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.cycles.samples = 8; s.cycles.use_denoising = False
    else: lamp()
    frame_cam()
    if kind == 'back':
        crate('back')
        for o in crate('front'): hidden(o)
    else:
        crate('front', mask)
        if not mask:
            for o in crate('back'): hidden(o, shade=False)
    png = os.path.join(TMP, kind + ('-q' if QUICK else '') + '.png'); save(png)
    emit(png, 'crate-' + kind if kind != 'mask' else 'crate-mask', alpha_only=mask, q=82 if kind == 'front' else 70)

for k in WHAT: run(k)
