# Small television: a portable set from the seventies in glossy orange plastic on a dark wooden sideboard. Front, 10 degrees above, orthographic, 24.5 px per cm, frame 1600 x 1056.
# node scripts/blend.mjs studio/parts/small-television.py <test|room|glow|mask|knob|pack> [px=1600] [samples=96] [quick]
#   room  the lit set with the room lamps (the wall is dark warm #2a1b14; alpha = the opening of the tube)
#   glow  the same set lit only by the white light of the tube (the page colours it with the film)
#   wall  the same with the wall neutral grey 0.5: its light field, a small file the page multiplies by the wall colour
#   mask  R = plastic, G = wall, B = wood (flat colours)
#   knob  13 pictures of the big knob (-48 to +48 degrees, 8 apart) as one sheet with alpha
#   test  room + glow + mask small, into the scratch folder          pack  webp files into public/assets/parts/small-television
import sys, os, json, math, subprocess, time, random
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
from mathutils import Vector, Matrix

PAR = dict(a.split('=') for a in ARGS if '=' in a)
WHAT = [a for a in ARGS if '=' not in a and a != 'quick'] or ['test']
QUICK = 'quick' in ARGS
SCR = '/private/tmp/claude-503/s/406312276237/scratchpad/round5-television'; os.makedirs(SCR, exist_ok=True)
OUT = os.path.join(ROOT, 'public/assets/parts/small-television')
T0 = time.time()
def tick(m): print('MATTER t', m, round(time.time() - T0, 1), flush=True)

E = math.radians(10.0); SE, CE = math.sin(E), math.cos(E)
PPU = 24.5; FW, FH = 1600, 1056; VC = 13.55            # px per cm, frame, screen height (cm) of the frame's centre
PX = int(PAR.get('px', 1600)); SAMPLES = int(PAR.get('samples', 96))
def to_px(x, y, z): return (FW / 2 + x * PPU, FH / 2 - ((z * CE + y * SE) - VC) * PPU)

# the set, all in cm: x right, y away from the viewer, z up. Board top at z = 0.
BX0, BX1 = -22.0, 22.0; BY0, BY1 = -11.5, 11.5; BZ0, BZ1 = 1.0, 31.0
MCX, MCZ = -5.1, 17.7                                   # tube centre
MW, MH, GW, GH = 30.2, 22.6, 22.4, 16.8                # rubber mask outside, glass
KCX, KCZ = 16.0, 14.0                                   # big knob
SPX, SPZ = 16.0, 24.0                                   # loudspeaker
ANG0, ANG1 = -48.0, 48.0

def N(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def L(t, a, b): t.links.new(a, b)

def mat(name, color, rough=0.5, metal=0.0, **more):
    m = material(name, color, rough, metal, **more); return m

def bump_noise(m, scale, strength, dist=0.02):
    t = m.node_tree; b = t.nodes['Principled BSDF']
    n = N(t, 'ShaderNodeTexNoise', Scale=scale, Detail=5.0, Roughness=0.6); bm = N(t, 'ShaderNodeBump', Strength=strength, Distance=dist)
    tc = N(t, 'ShaderNodeTexCoord'); L(t, tc.outputs['Object'], n.inputs['Vector']); L(t, n.outputs['Fac'], bm.inputs['Height']); L(t, bm.outputs[0], b.inputs['Normal'])

def walnut():
    m = bpy.data.materials.new('Wood'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    tc = N(t, 'ShaderNodeTexCoord'); mp = N(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.045, 1.5, 0.6); mp.inputs['Location'].default_value = (3.1, 1.7, 0.4)
    L(t, tc.outputs['Object'], mp.inputs['Vector'])
    big = N(t, 'ShaderNodeTexNoise', Scale=1.0, Detail=4.0, Roughness=0.55, Distortion=0.8); L(t, mp.outputs[0], big.inputs['Vector'])
    w = N(t, 'ShaderNodeTexWave', wave_type='BANDS', bands_direction='Y', wave_profile='SAW'); w.inputs['Scale'].default_value = 3.2; w.inputs['Distortion'].default_value = 5.5; w.inputs['Detail'].default_value = 3.0; w.inputs['Detail Scale'].default_value = 1.4
    mw = N(t, 'ShaderNodeMapping'); mw.inputs['Scale'].default_value = (0.02, 0.7, 0.7); mw.inputs['Location'].default_value = (1.3, 0.2, 0.9); L(t, tc.outputs['Object'], mw.inputs['Vector']); L(t, mw.outputs[0], w.inputs['Vector'])
    fine = N(t, 'ShaderNodeTexNoise', Scale=1.0, Detail=2.0, Roughness=0.7); mf = N(t, 'ShaderNodeMapping'); mf.inputs['Scale'].default_value = (0.4, 22.0, 6.0); L(t, tc.outputs['Object'], mf.inputs['Vector']); L(t, mf.outputs[0], fine.inputs['Vector'])
    mix1 = N(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); L(t, w.outputs['Fac'], mix1.inputs[0]); mix1.inputs[1].default_value = 0.42; L(t, big.outputs['Fac'], mix1.inputs[2])
    mix2 = N(t, 'ShaderNodeMath', operation='MULTIPLY_ADD'); L(t, fine.outputs['Fac'], mix2.inputs[0]); mix2.inputs[1].default_value = 0.18; L(t, mix1.outputs[0], mix2.inputs[2])
    cr = N(t, 'ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.28; cr.color_ramp.elements[0].color = (*hexc('#1a0c06'), 1); cr.color_ramp.elements[1].position = 0.95; cr.color_ramp.elements[1].color = (*hexc('#583218'), 1)
    L(t, mix2.outputs[0], cr.inputs['Fac']); L(t, cr.outputs['Color'], b.inputs['Base Color'])
    bn = N(t, 'ShaderNodeBump', Strength=0.08, Distance=0.01); L(t, fine.outputs['Fac'], bn.inputs['Height']); L(t, bn.outputs[0], b.inputs['Normal'])
    b.inputs['Roughness'].default_value = 0.34; b.inputs['Coat Weight'].default_value = 0.5; b.inputs['Coat Roughness'].default_value = 0.1; b.inputs['Specular IOR Level'].default_value = 0.5
    return m

# ------------------------------------------------------------------ geometry
def rr_pts(w, h, r, n=12):
    pts = []
    for (cx, cz, a0) in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n); pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts

def prism(pts, y0, y1, cx, cz, name='P', mat_=None, bevel=0.0, seg=3, tag=None):
    """Polygon in the x-z plane (points relative to cx, cz), from y0 to y1."""
    bm = bmesh.new(); vs = [bm.verts.new((cx + u, y0, cz + v)) for u, v in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); nv = [v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, verts=nv, vec=(0, y1 - y0, 0)); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if mat_: me.materials.append(mat_)
    if bevel: do_bevel(o, bevel, seg)
    if tag: o['tag'] = tag
    return o

def do_bevel(o, w, seg=3, angle=35):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    md = o.modifiers.new('Bv', 'BEVEL'); md.width = w; md.segments = seg; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(angle)
    bpy.ops.object.modifier_apply(modifier=md.name); bpy.ops.object.shade_smooth()
    try: o.data.set_sharp_from_angle(angle=math.radians(50))
    except Exception: pass
    o.select_set(False)

def cut(o, cutter, keep=False):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    md = o.modifiers.new('Cut', 'BOOLEAN'); md.operation = 'DIFFERENCE'; md.object = cutter; md.solver = 'EXACT'; md.material_mode = 'TRANSFER'
    bpy.ops.object.modifier_apply(modifier=md.name); o.select_set(False)
    if not keep: bpy.data.objects.remove(cutter, do_unlink=True)

def sbox(size, at, mat_, bevel=0.05, name='B'):
    o = box(size=size, at=at, bevel=bevel, mat=mat_, name=name); return o

def grid_mesh(name, verts, nu, nv, closed_u, mat_, smooth=True):
    fs = []
    for i in range(nu if closed_u else nu - 1):
        j = (i + 1) % nu
        for k in range(nv - 1): fs.append((i * nv + k, j * nv + k, j * nv + k + 1, i * nv + k + 1))
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], fs); me.validate(); me.update()
    for p in me.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if mat_: me.materials.append(mat_)
    return o

def knob_body(R, H, flutes, depth, mat_, white, name='Knob'):
    """A fluted knob on the local z axis (z toward the viewer after turning). Pointer straight up (local +y). Returns the body and the white pointer."""
    prof = [(R * 0.985, 0.0, 0.8), (R, 0.12, 1.0), (R, H * 0.72, 1.0), (R * 0.965, H * 0.86, 0.85), (R * 0.88, H * 0.95, 0.4), (R * 0.70, H * 0.998, 0.05), (R * 0.45, H, 0.0), (R * 0.22, H, 0.0), (0.001, H, 0.0)]
    def zr(r):
        for a, b in zip(prof, prof[1:]):
            if b[0] <= r <= a[0]: t = (a[0] - r) / max(a[0] - b[0], 1e-6); return a[1] + (b[1] - a[1]) * t
        return prof[-1][1]
    nu = flutes * 12; vs = []
    for i in range(nu):
        th = 2 * math.pi * i / nu; f = (0.5 + 0.5 * math.cos(flutes * th)) ** 0.8
        for (r, z, m) in prof:
            rr = r * (1 - depth * m * (1 - f)); vs.append((rr * math.sin(th), rr * math.cos(th), z))
    body = grid_mesh(name, vs, nu, len(prof), True, mat_)
    # the white line: a thin strip following the top, from the rim to near the middle
    hw = 0.085 * R; rs = [R * 0.93 - i * (R * 0.93 - R * 0.30) / 14 for i in range(15)]; sv = []
    for r in rs:
        for s_ in (-hw, hw): sv.append((s_, r, zr(r) + 0.022))
    st = grid_mesh(name + 'Line', sv, 15, 2, False, white)
    return body, st

def place(o, at, angle=0.0, axis_out=True):
    """Turn the local z axis toward the viewer (-y), then the pointer clockwise by angle degrees, then move."""
    o.matrix_world = Matrix.Translation(at) @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Rotation(math.radians(-angle), 4, 'Z')

# ------------------------------------------------------------------ the scene
def build(kind, angle=0.0):
    """kind: room, glow, mask, knob. Returns a dict of the named objects."""
    s = fresh(FW, FH, SAMPLES, transparent=True, bounces=7)
    s.cycles.device = 'CPU'; s.render.threads = 6; s.render.resolution_percentage = int(PX / FW * 100)
    s.cycles.sample_clamp_indirect = 4; s.cycles.filter_width = 1.4
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.view_settings.exposure = float(PAR.get('exp', 0.0))
    o = {}
    shell = mat('Shell', hexc('#EB5B17'), rough=0.36, coat=0.65, coat_rough=0.06); bump_noise(shell, 90.0, 0.012)
    rubber = mat('Rubber', (0.0065, 0.0065, 0.006), rough=0.6); rubber.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.28; bump_noise(rubber, 55.0, 0.08, 0.04)
    chrome = mat('Chrome', (0.93, 0.93, 0.95), rough=0.06, metal=1.0)
    knobm = mat('KnobPlastic', (0.014, 0.013, 0.012), rough=0.42, coat=0.22, coat_rough=0.16)
    white = mat('White', (0.62, 0.60, 0.54), rough=0.55)
    inlay = mat('Inlay', (0.024, 0.023, 0.022), rough=0.55)
    black = mat('Recess', (0.004, 0.004, 0.004), rough=0.9)
    wall = mat('Wall', (0.5, 0.5, 0.5) if kind in ('glow', 'wall') else hexc('#2a1b14'), rough=1.0)
    wood = walnut()
    # wall and board
    w = prism([(-90, 0), (90, 0), (90, 120), (-90, 120)], 24, 25, 0, -6, 'Wall', wall); w['tag'] = 'wall'
    # the board: a slab (x wide, y deep, z thick) with softly rounded edges
    bdo = box(size=(130, 66, 4.0), at=(0, -3.0, -2.0), bevel=0.55, mat=wood, name='Board'); bdo['tag'] = 'wood'
    # cabinet
    body = box(size=(BX1 - BX0, BY1 - BY0, BZ1 - BZ0), at=(0, 0, (BZ0 + BZ1) / 2), bevel=0, mat=shell, name='Body'); body['tag'] = 'shell'
    do_bevel(body, 4.2, 9, 30)
    # opening for the loudspeaker: pocket with a dark floor
    sp = prism(rr_pts(7.4, 9.4, 0.5, 5), BY0 - 0.2, BY0 + 0.7, SPX, SPZ, 'SpCut', black); cut(body, sp)
    # chin strip for the keys
    ch = prism(rr_pts(25.2, 2.9, 0.5, 5), BY0 - 0.2, BY0 + 0.45, -4.2, 3.6, 'ChinCut', inlay); cut(body, ch)
    # rubber mask: a thick frame round the glass, rounded
    mk = prism(rr_pts(MW, MH, 3.3, 12), BY0 - 1.25, BY0 + 0.15, MCX, MCZ, 'Mask', rubber)
    gl = prism(rr_pts(GW, GH, 2.4, 12), BY0 - 2.0, BY0 + 1.0, MCX, MCZ, 'GlassCut', rubber)
    cut(mk, gl); do_bevel(mk, 0.42, 4, 30); mk['tag'] = 'rubber'
    # thin chrome trim round the mask and round the loudspeaker
    tr = prism(rr_pts(MW + 1.3, MH + 1.3, 3.65, 12), BY0 - 0.35, BY0 + 0.1, MCX, MCZ, 'Trim', chrome)
    tc_ = prism(rr_pts(MW + 0.1, MH + 0.1, 3.35, 12), BY0 - 1.0, BY0 + 1.0, MCX, MCZ, 'TrimCut', chrome); cut(tr, tc_); do_bevel(tr, 0.07, 2, 30)
    sf = prism(rr_pts(8.2, 10.2, 0.8, 6), BY0 - 0.3, BY0 + 0.1, SPX, SPZ, 'SpTrim', chrome)
    sfc = prism(rr_pts(7.5, 9.5, 0.5, 6), BY0 - 1.0, BY0 + 1.0, SPX, SPZ, 'SpTrimCut', chrome); cut(sf, sfc); do_bevel(sf, 0.06, 2, 30)
    # loudspeaker ribs
    for i in range(16):
        z = SPZ - 4.2 + 0.56 * i + 0.14
        rb = sbox((7.5, 0.5, 0.27), (SPX, BY0 + 0.04, z), shell, 0.05, 'Rib'); rb['tag'] = 'shell'
    # glass: the lit screen (camera sees a hole, the room sees light)
    glass = prism(rr_pts(GW, GH, 2.4, 12), BY0 - 0.5, BY0 + 0.4, MCX, MCZ, 'Glass', None); bpy.context.view_layer.objects.active = glass; do_bevel(glass, 0.5, 3, 30)
    gm = bpy.data.materials.new('Screen'); gm.use_nodes = True; t = gm.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); hold = N(t, 'ShaderNodeHoldout'); em = N(t, 'ShaderNodeEmission'); lp = N(t, 'ShaderNodeLightPath'); mx = N(t, 'ShaderNodeMixShader')
    em.inputs['Color'].default_value = (1, 1, 1, 1); em.inputs['Strength'].default_value = 1.0 if kind == 'glow' else 0.0
    L(t, lp.outputs['Is Camera Ray'], mx.inputs['Fac']); L(t, em.outputs[0], mx.inputs[1]); L(t, hold.outputs[0], mx.inputs[2]); L(t, mx.outputs[0], out.inputs['Surface'])
    glass.data.materials.append(gm)
    # handle
    xa, xb, zt = -14.6, 4.4, 33.55; rad = 2.1
    hp = [(xa, 0, 30.8), (xa, 0, zt - rad)]
    for i in range(1, 13): a = math.pi / 2 * i / 12; hp.append((xa + rad * (1 - math.cos(a)), 0, zt - rad + rad * math.sin(a)))
    for i in range(0, 13): a = math.pi / 2 * i / 12; hp.append((xb - rad + rad * math.sin(a), 0, zt - rad + rad * math.cos(a)))
    hp += [(xb, 0, 30.8)]
    cu = bpy.data.curves.new('Handle', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.62; cu.bevel_resolution = 8; cu.use_fill_caps = True; cu.resolution_u = 6
    spl = cu.splines.new('POLY'); spl.points.add(len(hp) - 1)
    for p, c in zip(spl.points, hp): p.co = (c[0], c[1], c[2], 1)
    ho = bpy.data.objects.new('Handle', cu); bpy.context.collection.objects.link(ho); cu.materials.append(chrome)
    for xx in (xa, xb):
        pl = sbox((2.4, 1.9, 0.55), (xx, 0, BZ1 + 0.1), chrome, 0.2, 'Foot')
    # feet
    for xx in (-18.5, 18.5):
        for yy in (-9.5, 9.5):
            sbox((2.4, 1.6, 1.05), (xx, yy, 0.5), rubber, 0.2, 'Peg')
    # chrome ring round the big knob and the tick marks
    ring = lathe([(2.98, 0.0), (3.45, 0.0), (3.55, 0.12), (3.5, 0.3), (3.18, 0.42), (2.98, 0.34)], at=(0, 0, 0), mat=chrome, steps=96, name='KnobRing'); place(ring, Vector((KCX, BY0 + 0.0, KCZ)), 0)
    for a in (ANG0, ANG1):
        d = lathe([(0.0, 0.0), (0.2, 0.0), (0.2, 0.07), (0.0, 0.08)], mat=white, steps=24, name='Tick')
        place(d, Vector((KCX + 4.55 * math.sin(math.radians(a)), BY0, KCZ + 4.55 * math.cos(math.radians(a)))), 0)
    # small knobs
    for (x_, a_) in ((13.7, -30.0), (18.3, 40.0)):
        r_ = lathe([(1.5, 0.0), (1.7, 0.0), (1.75, 0.1), (1.6, 0.22), (1.5, 0.2)], mat=chrome, steps=64, name='SmallRing'); place(r_, Vector((x_, BY0, 7.8)), 0)
        b_, st_ = knob_body(1.32, 1.25, 12, 0.05, knobm, white, 'Small'); place(b_, Vector((x_, BY0 - 0.02, 7.8)), a_); place(st_, Vector((x_, BY0 - 0.02, 7.8)), a_)
    # big knob
    kb, kl = knob_body(2.85, 1.95, 18, 0.045, knobm, white, 'Big'); place(kb, Vector((KCX, BY0 - 0.05, KCZ)), angle); place(kl, Vector((KCX, BY0 - 0.05, KCZ)), angle)
    o.update(body=body, glass=glass, kb=kb, kl=kl, mask=mk, wall=w, board=bdo)
    # materials for the other passes
    if kind == 'mask':
        flat = {}
        def F(col):
            key = tuple(col)
            if key not in flat:
                m = bpy.data.materials.new('F'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = N(t, 'ShaderNodeOutputMaterial'); e = N(t, 'ShaderNodeEmission'); e.inputs['Color'].default_value = (*col, 1); L(t, e.outputs[0], out.inputs[0]); flat[key] = m
            return flat[key]
        cmap = {'Shell': (1, 0, 0), 'Wall': (0, 1, 0), 'Wood': (0, 0, 1)}
        for ob in bpy.data.objects:
            if ob.type in ('MESH', 'CURVE') and ob.data.materials is not None:
                for i, m in enumerate(ob.data.materials):
                    if m is not None: ob.data.materials[i] = F(cmap.get(m.name, (0, 0, 0)))
        glass.data.materials[0] = F((0, 0, 0))
        s.view_settings.view_transform = 'Standard'; s.cycles.use_denoising = False; s.cycles.samples = 24; s.cycles.max_bounces = 1
        sky(color=(0, 0, 0), strength=0.0)
    else:
        lights(kind)
    return o

def lights(kind):
    if kind == 'wall': kind = 'room'
    if kind == 'glow':
        bpy.data.materials['Rubber'].node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.72
        sky(color=(0, 0, 0), strength=0.0)
        # the tube is the lamp; two soft cheats spill a little of it upward and backward so the handle and the wall get some
        sp = area((MCX, BY0 - 4.0, MCZ + 14.0), (MCX, 0, MCZ + 18.0), 1, 1.0, (1, 1, 1)); sp.data.shape = 'RECTANGLE'; sp.data.size = 24; sp.data.size_y = 5; sp.data.energy = float(PAR.get('spill', 800)); sp.visible_camera = False
        ha = area((0, 4.0, MCZ + 6.0), (0, 30, MCZ + 6.0), 1, 1.0, (1, 1, 1)); ha.data.shape = 'RECTANGLE'; ha.data.size = 64; ha.data.size_y = 40; ha.data.energy = float(PAR.get('halo', 4200)); ha.visible_camera = False
        return
    sky(color=(0.56, 0.47, 0.40), strength=0.16)
    k = area((-62, -78, 60), (-2, 0, 15), 1, float(PAR.get('key', 140000)), (1.0, 0.95, 0.88)); k.data.shape = 'RECTANGLE'; k.data.size = 54; k.data.size_y = 38; k.visible_camera = False
    f = area((78, -62, 26), (0, 0, 14), 1, float(PAR.get('fill', 16000)), (0.82, 0.88, 1.0)); f.data.shape = 'RECTANGLE'; f.data.size = 70; f.data.size_y = 50; f.visible_camera = False
    r = area((6, 34, 74), (0, 0, 24), 1, float(PAR.get('rim', 14000)), (1.0, 0.93, 0.84)); r.data.shape = 'RECTANGLE'; r.data.size = 56; r.data.size_y = 14; r.visible_camera = False
    w = area((0, -50, 6), (0, 0, 8), 1, float(PAR.get('low', 6000)), (1.0, 0.9, 0.8)); w.data.shape = 'RECTANGLE'; w.data.size = 80; w.data.size_y = 10; w.visible_camera = False

def cam(look=None, ortho=None):
    look = look or Vector((0, 0, VC / CE)); at = look + Vector((0, -CE, SE)) * 500
    c = camera(tuple(at), tuple(look), lens=50, ortho=ortho or FW / PPU); c.data.clip_start = 1; c.data.clip_end = 3000
    return c

# ------------------------------------------------------------------ jobs
def png(name): return os.path.join(SCR, name + ('-q' if PX < 1600 else '') + '.png')

def run_room():
    build('room'); cam(); p = png('room'); save(p); return p
def run_wall():
    build('wall'); cam(); p = png('wall'); save(p); return p
def run_glow():
    build('glow'); cam(); p = png('glow'); save(p); return p
def run_mask():
    build('mask'); cam(); p = png('mask'); save(p); return p

def run_knob():
    S = 256; ORTHO = 7.0; frames = [ANG0 + 8 * i for i in range(13)]; done = []
    sheet = os.path.join(SCR, 'knob-sheet-q.png' if QUICK else 'knob-sheet.png')
    for i, a in enumerate(frames):
        o = build('room', a)
        for ob in bpy.data.objects:
            if ob.type in ('MESH', 'CURVE') and ob.name not in ('Big', 'BigLine'): ob.visible_camera = False
        s = bpy.context.scene; s.render.resolution_x = s.render.resolution_y = S if not QUICK else 96; s.render.resolution_percentage = 100; s.cycles.samples = 64 if not QUICK else 16
        cam(Vector((KCX, BY0 - 0.05, KCZ + 0.0)), ORTHO)
        # the camera looks at the knob centre; the main picture looks at (0,0,VC/CE): same direction, so the projection matches
        p = os.path.join(SCR, 'knob-%02d%s.png' % (i, '-q' if QUICK else '')); save(p); done.append(p)
    subprocess.run(['magick', 'montage'] + done + ['-tile', '5x3', '-geometry', '+0+0', '-background', 'none', sheet], check=True)
    print('MATTER sheet', sheet)

JOBS = {'room': run_room, 'wall': run_wall, 'glow': run_glow, 'mask': run_mask, 'knob': run_knob}
def pack():
    os.makedirs(OUT, exist_ok=True); info = {}
    def webp(src, dst, *flags): subprocess.run(['cwebp'] + list(flags) + ['-m', '6', '-quiet', src, '-o', os.path.join(OUT, dst)], check=True); info[dst] = round(os.path.getsize(os.path.join(OUT, dst)) / 1024, 1)
    webp(os.path.join(SCR, 'room.png'), 'room.webp', '-q', '92', '-alpha_q', '95', '-sharp_yuv')
    webp(os.path.join(SCR, 'mask.png'), 'mask.webp', '-q', '90', '-sharp_yuv')
    subprocess.run(['magick', os.path.join(SCR, 'wall.png'), '-background', 'black', '-alpha', 'remove', '-colorspace', 'sRGB', os.path.join(SCR, 'wall-flat.png')], check=True)
    webp(os.path.join(SCR, 'wall-flat.png'), 'wall.webp', '-q', '88')
    webp(os.path.join(SCR, 'glow.png'), 'glow.webp', '-q', '93', '-sharp_yuv')
    webp(os.path.join(SCR, 'knob-sheet.png'), 'knob.webp', '-q', '88', '-alpha_q', '90', '-sharp_yuv')
    print('MATTER packed', json.dumps(info), sum(info.values()), 'KB')

if 'pack' in WHAT: pack()
else:
    for k in (['room', 'glow', 'mask'] if 'test' in WHAT else WHAT):
        tick('start ' + k); JOBS[k](); tick('done ' + k)
    a = to_px(MCX, BY0 - 0.3, MCZ); print('MATTER anchors tube', a, 'knob', to_px(KCX, BY0, KCZ), 'chin', to_px(-4.2, BY0, 3.6))
