# Knife switch: porcelain base, copper blade and jaws, brass hardware, bakelite handle, two filament lamps' worth of glass.
# node scripts/blend.mjs studio/parts/knife-switch.py <what...> [quick]
#   what: preview (everything, one picture), sprites (all layers for the part)
# Picture frame: 1340 x 810 design units (du), 1.5 px per du, camera straight in front, light from the top left.
import sys, os, json, math, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
from mathutils import Vector

PAR = dict(a.split('=') for a in ARGS if '=' in a)
def par(k, d): return float(PAR.get(k, d))
WHAT = [a for a in ARGS if a != 'quick' and '=' not in a] or ['preview']
TAG = PAR.get('tag', '')
QUICK = 'quick' in ARGS
OUT = os.path.join(ROOT, 'public/assets/parts/knife-switch'); TMP = os.path.join(ROOT, '.cache/studio/knife-switch')
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
T0 = time.time()
def tick(m): print('MATTER t', m, round(time.time() - T0, 1), flush=True)

PPU = 1.5; FX0, FX1, FY0, FY1 = -670, 670, -345, 465; RW, RH = int((FX1 - FX0) * PPU), int((FY1 - FY0) * PPU)
PX, PY = -470, -135                      # hinge pin
SLAB = (1250, 760, 30, 40)               # width, height, corner radius, thickness; centred on (0, 060)
SLAB_CY = 60
ZB = 60                                  # underside of the blade; the blade is 14 thick
LAMPS = [255, 380, 505]

# ---------------------------------------------------------------- helpers
def N(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def L(t, a, b): t.links.new(a, b)
def M(t, op, a=None, b=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    if isinstance(a, (int, float)): n.inputs[0].default_value = a
    elif a is not None: L(t, a, n.inputs[0])
    if isinstance(b, (int, float)): n.inputs[1].default_value = b
    elif b is not None: L(t, b, n.inputs[1])
    return n.outputs[0]
def ramp(t, val, a, b, ca=None, cb=None):
    n = N(t, 'ShaderNodeMapRange'); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b; L(t, val, n.inputs['Value']); return n.outputs['Result']
GROUPS = {}
def reg(g, o):
    GROUPS.setdefault(g, []).append(o); return o

def finish(o, bevel=0, segs=3, sharp=34, ang=30):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    if bevel:
        m = o.modifiers.new('Bv', 'BEVEL'); m.width = bevel; m.segments = segs; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(ang)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.shade_smooth()
    try: o.data.set_sharp_from_angle(angle=math.radians(sharp))
    except Exception as e: print('sharp?', e)
    o.select_set(False); return o

def prism(pts, z0, z1, name, mat, axis='z', at=(0, 0, 0)):
    """Closed outline (list of 2D points) pushed straight along z (or x with axis='x': points are (y, z))."""
    bm = bmesh.new()
    if axis == 'z': vs = [bm.verts.new((x, y, z0)) for x, y in pts]; vec = (0, 0, z1 - z0)
    else: vs = [bm.verts.new((z0, y, z)) for y, z in pts]; vec = (z1 - z0, 0, 0)
    f = bm.faces.new(vs); r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=vec)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.location = at
    if mat: me.materials.append(mat)
    return o

def rrect(w, h, r, cx=0, cy=0, seg=10):
    pts = []
    for (ax, ay, a0) in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg); pts.append((cx + ax + r * math.cos(a), cy + ay + r * math.sin(a)))
    return pts

def cyl(r, z0, z1, at, mat, name='Cyl', verts=48, bevel=0.0, rot=0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=z1 - z0, location=(at[0], at[1], (z0 + z1) / 2)); o = bpy.context.object; o.name = name; o.rotation_euler[2] = math.radians(rot)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    o.data.materials.append(mat); return finish(o, bevel, 3) if bevel else finish(o)

def cut(o, size, at, turn=0, depth_ok=True):
    c = box(size, at, 0, None, 'cut', turn)
    m = o.modifiers.new('Slot', 'BOOLEAN'); m.object = c; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='Slot'); bpy.data.objects.remove(c, do_unlink=True)

# ---------------------------------------------------------------- materials
def porcelain():
    m = bpy.data.materials.new('Porcelain'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = 0.5; b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat Roughness'].default_value = 0.03
    tc = N(t, 'ShaderNodeTexCoord')
    big = N(t, 'ShaderNodeTexNoise', Scale=0.0035, Detail=3); L(t, tc.outputs['Object'], big.inputs['Vector'])
    sw = N(t, 'ShaderNodeTexNoise', Scale=0.0065, Detail=1); L(t, tc.outputs['Object'], sw.inputs['Vector'])
    pe = N(t, 'ShaderNodeTexNoise', Scale=0.30, Detail=1); L(t, tc.outputs['Object'], pe.inputs['Vector'])
    h = M(t, 'ADD', M(t, 'MULTIPLY', sw.outputs['Fac'], 1.0), M(t, 'MULTIPLY', pe.outputs['Fac'], 0.03))
    bump = N(t, 'ShaderNodeBump', Strength=1.0, Distance=3.6); L(t, h, bump.inputs['Height']); L(t, bump.outputs['Normal'], b.inputs['Normal']); L(t, bump.outputs['Normal'], b.inputs['Coat Normal'])
    mix = N(t, 'ShaderNodeMix', data_type='RGBA'); mix.inputs['A'].default_value = (*hexc('#d9cfb6'), 1); mix.inputs['B'].default_value = (*hexc('#ece3cc'), 1); L(t, big.outputs['Fac'], mix.inputs['Factor']); pool = N(t, 'ShaderNodeAmbientOcclusion', samples=8, inside=True, only_local=True); pool.inputs['Distance'].default_value = 10
    pm = N(t, 'ShaderNodeMix', data_type='RGBA'); L(t, mix.outputs['Result'], pm.inputs['A']); pm.inputs['B'].default_value = (*hexc('#d8c99d'), 1); L(t, ramp(t, M(t, 'SUBTRACT', 1.0, pool.outputs['AO']), 0.02, 0.5), pm.inputs['Factor']); L(t, pm.outputs['Result'], b.inputs['Base Color'])
    return m

def metal(name, bright, aged, rough=0.30, wear_rough=0.10, patina=0.9, edge=None, streak_scale=(0.015, 1.4, 1.4)):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); b = N(t, 'ShaderNodeBsdfPrincipled'); L(t, b.outputs['BSDF'], out.inputs['Surface'])
    b.inputs['Metallic'].default_value = 1.0
    tc = N(t, 'ShaderNodeTexCoord')
    big = N(t, 'ShaderNodeTexNoise', Scale=0.016, Detail=5, Roughness=0.6); L(t, tc.outputs['Object'], big.inputs['Vector'])
    mid = N(t, 'ShaderNodeTexNoise', Scale=0.07, Detail=6, Roughness=0.65); L(t, tc.outputs['Object'], mid.inputs['Vector'])
    mp = N(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = streak_scale; L(t, tc.outputs['Object'], mp.inputs['Vector'])
    st = N(t, 'ShaderNodeTexNoise', Scale=1.0, Detail=5, Roughness=0.7); L(t, mp.outputs['Vector'], st.inputs['Vector'])
    fine = N(t, 'ShaderNodeTexNoise', Scale=0.9, Detail=8, Roughness=0.7); L(t, tc.outputs['Object'], fine.inputs['Vector'])
    age = ramp(t, M(t, 'ADD', M(t, 'MULTIPLY', big.outputs['Fac'], 1.0), M(t, 'MULTIPLY', mid.outputs['Fac'], 0.25)), 0.55, 0.95)
    age = M(t, 'MULTIPLY', age, patina, clamp=True)
    ao = N(t, 'ShaderNodeAmbientOcclusion', samples=10, inside=True, only_local=True); ao.inputs['Distance'].default_value = 2.4
    edgem = ramp(t, M(t, 'SUBTRACT', 1.0, ao.outputs['AO']), 0.03, 0.42)
    patch = ramp(t, mid.outputs['Fac'], 0.30, 0.62)
    wear = M(t, 'MULTIPLY', edgem, M(t, 'ADD', 0.55, M(t, 'MULTIPLY', patch, 0.45)), clamp=True)
    c1 = N(t, 'ShaderNodeMix', data_type='RGBA'); c1.inputs['A'].default_value = (*bright, 1); c1.inputs['B'].default_value = (*aged, 1); L(t, age, c1.inputs['Factor'])
    c2 = N(t, 'ShaderNodeMix', data_type='RGBA'); L(t, c1.outputs['Result'], c2.inputs['A']); c2.inputs['B'].default_value = (*(edge or bright), 1); L(t, wear, c2.inputs['Factor'])
    L(t, c2.outputs['Result'], b.inputs['Base Color'])
    r0 = M(t, 'ADD', rough, M(t, 'MULTIPLY', st.outputs['Fac'], 0.16)); r0 = M(t, 'ADD', r0, M(t, 'MULTIPLY', age, 0.12))
    rr = N(t, 'ShaderNodeMix', data_type='FLOAT'); L(t, r0, rr.inputs['A']); rr.inputs['B'].default_value = wear_rough; L(t, wear, rr.inputs['Factor']); L(t, rr.outputs['Result'], b.inputs['Roughness'])
    h = M(t, 'ADD', M(t, 'MULTIPLY', st.outputs['Fac'], 0.55), M(t, 'MULTIPLY', fine.outputs['Fac'], 0.25))
    bump = N(t, 'ShaderNodeBump', Strength=0.35, Distance=0.5); L(t, h, bump.inputs['Height']); L(t, bump.outputs['Normal'], b.inputs['Normal'])
    return m

def bakelite():
    m = bpy.data.materials.new('Bakelite'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    tc = N(t, 'ShaderNodeTexCoord'); n = N(t, 'ShaderNodeTexNoise', Scale=0.05, Detail=4); L(t, tc.outputs['Object'], n.inputs['Vector'])
    mx = N(t, 'ShaderNodeMix', data_type='RGBA'); mx.inputs['A'].default_value = (*hexc('#170a06'), 1); mx.inputs['B'].default_value = (*hexc('#3a190d'), 1); L(t, n.outputs['Fac'], mx.inputs['Factor']); L(t, mx.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.30; b.inputs['Coat Weight'].default_value = 0.65; b.inputs['Coat Roughness'].default_value = 0.07
    f = N(t, 'ShaderNodeTexNoise', Scale=0.8, Detail=6); L(t, tc.outputs['Object'], f.inputs['Vector'])
    bump = N(t, 'ShaderNodeBump', Strength=0.12, Distance=0.2); L(t, f.outputs['Fac'], bump.inputs['Height']); L(t, bump.outputs['Normal'], b.inputs['Normal'])
    return m

def glass():
    m = bpy.data.materials.new('Glass'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); g = N(t, 'ShaderNodeBsdfGlass', Roughness=0.015, IOR=1.46); g.inputs['Color'].default_value = (0.97, 0.985, 0.97, 1)
    tr = N(t, 'ShaderNodeBsdfTransparent'); lp = N(t, 'ShaderNodeLightPath'); mx = N(t, 'ShaderNodeMixShader')
    L(t, lp.outputs['Is Shadow Ray'], mx.inputs['Fac']); L(t, g.outputs['BSDF'], mx.inputs[1]); L(t, tr.outputs['BSDF'], mx.inputs[2]); L(t, mx.outputs['Shader'], out.inputs['Surface'])
    return m

def filament():
    m = bpy.data.materials.new('Filament'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0.2, 0.18, 0.16, 1); b.inputs['Metallic'].default_value = 1; b.inputs['Roughness'].default_value = 0.25
    b.inputs['Emission Color'].default_value = (1.0, 0.55, 0.2, 1); b.inputs['Emission Strength'].default_value = 0.0
    return m

# ---------------------------------------------------------------- the scene
s = fresh(RW, RH, samples=int(par('samples', 150)), transparent=True, bounces=10)
s.render.image_settings.color_mode = 'RGBA'; s.view_settings.exposure = par('expo', -0.35)
try: s.cycles.film_transparent_glass = False
except Exception: pass
sun(elevation=27, azimuth=135, strength=par('sun', 0.8), softness=1.6, color=(1.0, 0.955, 0.88))

area((-1300, 1500, 1500), (0, 60, 0), size=380, watts=par('area', 2.6e8), color=(1.0, 0.95, 0.86))
def softbox(name, at, size, strength, color=(1, 1, 1), look=(0, 60, 40)):
    bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.object; o.name = name; o.scale = (size[0], size[1], 1); o.location = at
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim(at, look)
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = N(t, 'ShaderNodeEmission', Strength=strength); e.inputs['Color'].default_value = (*color, 1); out = N(t, 'ShaderNodeOutputMaterial'); L(t, e.outputs[0], out.inputs[0])
    o.data.materials.append(m); o.visible_camera = False; o.visible_shadow = False; return o
def studio_world():
    """The room, as directions: a big soft key just above and left of the camera (so the glaze and the flat metal show a gradient from the top left to the bottom right), a cool strip at the right, a warm floor."""
    w = s.world; w.use_nodes = True; t = w.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputWorld'); bgn = N(t, 'ShaderNodeBackground'); L(t, bgn.outputs[0], out.inputs[0])
    tc = N(t, 'ShaderNodeTexCoord')
    def blob(k, a, b, smooth=True):
        v = N(t, 'ShaderNodeVectorMath', operation='DOT_PRODUCT'); n = Vector(k).normalized(); v.inputs[1].default_value = (n.x, n.y, n.z); L(t, tc.outputs['Object'], v.inputs[0])
        r = N(t, 'ShaderNodeMapRange'); r.interpolation_type = 'SMOOTHSTEP'; r.clamp = True; r.inputs['From Min'].default_value = a; r.inputs['From Max'].default_value = b; L(t, v.outputs['Value'], r.inputs['Value']); return r.outputs['Result']
    key = blob((-0.24, 0.27, 0.93), 0.925, 0.992)
    keyb = blob((-0.55, 0.05, 0.83), 0.93, 0.995)
    strip = blob((0.78, 0.12, 0.62), 0.965, 0.995)
    rim = blob((0.1, 0.95, 0.3), 0.93, 0.99)
    floor = blob((0.0, -1.0, 0.25), 0.55, 0.95)
    st = M(t, 'ADD', 0.045, M(t, 'MULTIPLY', key, KEY_K))
    st = M(t, 'ADD', st, M(t, 'MULTIPLY', keyb, KEY_K * 0.22)); st = M(t, 'ADD', st, M(t, 'MULTIPLY', strip, 2.2)); st = M(t, 'ADD', st, M(t, 'MULTIPLY', rim, 2.4)); st = M(t, 'ADD', st, M(t, 'MULTIPLY', floor, 0.16))
    bgn.inputs['Color'].default_value = (1.0, 0.95, 0.88, 1)
    # the room is only in the reflections; what lights the plate is the lamp and the sun, so the light falls off across it
    lp = N(t, 'ShaderNodeLightPath'); amb = N(t, 'ShaderNodeBackground', Strength=AMB); amb.inputs['Color'].default_value = (1.0, 0.95, 0.9, 1)
    g = N(t, 'ShaderNodeBackground'); g.inputs['Color'].default_value = (1.0, 0.95, 0.88, 1); L(t, st, g.inputs['Strength'])
    mx = N(t, 'ShaderNodeMixShader'); L(t, lp.outputs['Is Glossy Ray'], mx.inputs['Fac']); L(t, amb.outputs[0], mx.inputs[1]); L(t, g.outputs[0], mx.inputs[2])
    t.links.remove(bgn.outputs[0].links[0]); L(t, mx.outputs[0], out.inputs[0])
KEY_K = par('key', 13.0); AMB = par('amb', 0.22)
studio_world()

mat_p = porcelain()
CU = dict(bright=hexc('#d4642b'), aged=hexc('#5c2010'), edge=hexc('#ffd0a8'))
mat_cu = metal('Copper', CU['bright'], CU['aged'], 0.24, 0.08, 0.38, CU['edge'])
mat_cu2 = metal('Copper blade', hexc('#d96a30'), hexc('#6a2812'), 0.22, 0.07, 0.30, hexc('#ffd8b8'))
mat_br = metal('Brass', hexc('#f2b84a'), hexc('#8a5c1a'), 0.22, 0.09, 0.35, hexc('#fff0b8'))
mat_bk = bakelite(); mat_gl = glass(); mat_fil = filament()

# ---- slab
W, H, R, T = SLAB
slab = prism(rrect(W, H, R, 0, SLAB_CY, 12), 0, T, 'Slab', mat_p); finish(slab, 7, 6, 38); reg('slab', slab)
for sx in (-1, 1):
    for yy in (-274, 394):
        x = sx * 579
        reg('hw', cyl(32, 40, 44, (x, yy), mat_br, 'CupWasher', bevel=1.2))
        head = lathe([(0, 44), (20, 44), (22, 47), (22, 49), (19, 55), (11, 59), (0, 60)], at=(x, yy, 0), mat=mat_br, steps=48, name='ScrewHead'); finish(head, 0)
        cut(head, (50, 4.5, 8), (x, yy, 58), turn=[23, -17, 41, -9][(sx + 1) // 2 * 2 + (1 if yy > 0 else 0)])
        reg('hw', head)

# ---- bus bars
def bar(x0, x1, y0, y1, name):
    o = prism(rrect(x1 - x0, y1 - y0, 20, (x0 + x1) / 2, (y0 + y1) / 2, 8), 40, 48, name, mat_cu); finish(o, 2.2, 3, 38); return reg('hw', o)
bar(-541, -399, -276, -80, 'Lug'); bar(-110, 150, -262, -87, 'JawBlock')
# raised backing pad under the jaws and a spacer under the blade at the hinge
pad = prism(rrect(228, 92, 8, 15, -150, 6), 48, 58, 'Pad', mat_cu); finish(pad, 1.6, 3, 38); reg('hw', pad)
reg('hw', cyl(31, 48, ZB, (PX, PY), mat_br, 'Spacer', bevel=1.4))
def post(x, y):
    reg('hw', cyl(38, 48, 54, (x, y), mat_br, 'PostWasher', bevel=1.5))
    cap = lathe([(0, 54), (27, 54), (29, 58), (29, 70), (26, 75), (20, 78), (0, 79)], at=(x, y, 0), mat=mat_br, steps=64, name='PostCap'); finish(cap, 0)
    cut(cap, (62, 6, 10), (x, y, 79), turn=-24); reg('hw', cap)
post(-470, -228); post(110, -215)

# ---- the blade (local to the hinge pin, drawn lying along +x)
BL = 700; BW = 33
bpts = [(BW * math.cos(math.radians(a)), BW * math.sin(math.radians(a))) for a in range(90, 271, 6)]
bpts = [(x, -y) for x, y in bpts][::-1] if False else bpts
outline = [(0, BW)] + [(x, y) for x, y in bpts[1:-1]] + [(0, -BW), (BL - 12, -BW), (BL, -BW + 12), (BL, BW - 12), (BL - 12, BW)]
blade = prism(outline, ZB, ZB + 14, 'Blade', mat_cu2); finish(blade, 1.8, 3, 38); reg('blade', blade)
# a stamped dimple pair near the hinge, small and not quite level: the maker's mark is left out on purpose
blade.parent = None

# ---- handle: brass collar, bakelite grip, brass cap; drawn at the free end, local x = 635
KX = 635
collar = lathe([(0, ZB + 14), (30, ZB + 14), (31, ZB + 17), (31, ZB + 26), (27, ZB + 28), (0, ZB + 28)], at=(KX, 0, 0), mat=mat_br, steps=64, name='Collar'); finish(collar, 0); reg('knob', collar)
kz = ZB + 26
prof = [(0, kz), (46, kz), (49, kz + 3), (51, kz + 8), (51, kz + 22), (49.5, kz + 24), (49.5, kz + 27), (52, kz + 29), (55.5, kz + 36), (56.5, kz + 46), (55, kz + 56),
        (51, kz + 64), (49.5, kz + 66), (49.5, kz + 68), (50.5, kz + 70), (47, kz + 76), (38, kz + 83), (24, kz + 88), (0, kz + 90)]
grip = lathe(prof, at=(KX, 0, 0), mat=mat_bk, steps=128, name='Grip'); finish(grip, 0, 3, 50); reg('knob', grip)
capz = kz + 89
cap = lathe([(0, capz + 2.6), (13, capz + 1.8), (15, capz - 0.5), (15.5, capz - 2.5), (0, capz - 2.5)], at=(KX, 0, 0), mat=mat_br, steps=48, name='GripCap'); finish(cap, 0, 3, 50); cut(cap, (30, 3.2, 5), (KX, 0, capz + 2.4), turn=-12); reg('knob', cap)

# the blade and the handle turn together on an empty at the hinge pin
pin = bpy.data.objects.new('Pin', None); bpy.context.collection.objects.link(pin); pin.location = (PX, PY, 0)
for o in GROUPS['blade'] + GROUPS['knob']: o.parent = pin

# ---- hinge nut: washer, hex nut, bolt end (does not turn)
reg('nut', cyl(45, ZB + 14, ZB + 19, (PX, PY), mat_br, 'Washer', bevel=1.4))
bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=38, depth=22, location=(PX, PY, ZB + 19 + 11)); hexn = bpy.context.object; hexn.name = 'Nut'; hexn.rotation_euler[2] = math.radians(17)
bpy.ops.object.transform_apply(location=False, rotation=True, scale=False); hexn.data.materials.append(mat_br); finish(hexn, 3.6, 4, 38); reg('nut', hexn)
bolt = lathe([(0, ZB + 40), (12.5, ZB + 40), (13, ZB + 44), (11, ZB + 49), (0, ZB + 51)], at=(PX, PY, 0), mat=mat_br, steps=48, name='BoltEnd'); finish(bolt, 0, 3, 50); reg('nut', bolt)

# ---- spring plates of the jaws: a flat leaf standing 16 above the blade and a lip curling up and out
def plate(x0, x1, name, rivets):
    y0, y1 = -192, -122; zt = ZB + 16; th = 8
    prof = [(y0, zt)] + [(y1 + (14 * math.sin(math.radians(a))) * 1.0 * 0 + 28 * (1 - math.cos(math.radians(a))) * 0 , zt) for a in ()]
    # centre line: flat, then a curl towards the viewer
    cl = [(y0, zt + th / 2), (y1 - 6, zt + th / 2)]
    for i in range(1, 11):
        a = math.radians(i * 9); cl.append((y1 - 6 + 30 * math.sin(a), zt + th / 2 + 30 * (1 - math.cos(a)) * 1.25))
    up = []; dn = []
    for i, (y, z) in enumerate(cl):
        j = min(i + 1, len(cl) - 1); k = max(i - 1, 0); dy, dz = cl[j][0] - cl[k][0], cl[j][1] - cl[k][1]; l = math.hypot(dy, dz) or 1; ny, nz = -dz / l, dy / l
        up.append((y + ny * th / 2, z + nz * th / 2)); dn.append((y - ny * th / 2, z - nz * th / 2))
    pts = dn + up[::-1]
    o = prism(pts, x0, x1, name, mat_cu, axis='x'); finish(o, 1.6, 3, 38)
    # lead-in notch at both ends is not needed; rivets pin the leaf to its stands
    for rx in rivets:
        rv = lathe([(0, zt + th + 5), (9, zt + th + 4), (11, zt + th), (11, zt + th - 1), (0, zt + th - 1)], at=(rx, y0 + 18, 0), mat=mat_br, steps=32, name='Rivet'); finish(rv, 0, 3, 50); GROUPS.setdefault(name, []).append(rv)
    return reg(name, o)
plate(-80, 20, 'plateA', (-62, 2)); plate(32, 130, 'plateB', (50, 112))

# ---- lamps: porcelain saddle, holder, brass cap, glass, filament
FIL = []; FMATS = []
def lamp(x):
    fm = filament(); FMATS.append(fm)
    y0 = 40
    saddle = prism(rrect(74, 76, 14, x, y0 + 30, 6), 40, 86, 'Saddle', mat_p); finish(saddle, 4, 4, 38); reg('lamp', saddle)
    def up(o, zc=96):                      # a thing built along z turned to stand along y, its axis 96 above the base
        o.rotation_euler[0] = math.radians(-90); o.location = (x, y0, zc); return o
    hold = lathe([(0, 0), (35, 0), (36, 3), (36, 62), (33, 66), (0, 66)], mat=mat_p, steps=64, name='Holder'); finish(hold, 0, 3, 50); up(hold); reg('lamp', hold)
    capm = lathe([(0, 66), (29, 66), (30, 69), (30, 74), (27, 77), (30, 80), (27, 83), (30, 86), (27, 89), (30, 92), (27, 95), (24, 98), (0, 98)], mat=mat_br, steps=64, name='LampCap'); finish(capm, 0, 3, 50); up(capm); reg('lamp', capm)
    gl = [(24.5, 98), (25, 112), (30, 126), (42, 142), (51, 162), (52.5, 178), (47, 200), (35, 218), (20, 230), (0, 234)]
    outer = lathe(gl + [], mat=mat_gl, steps=96, name='Glass', close=False); finish(outer, 0, 3, 60); up(outer); reg('lamp', outer)
    inner = lathe([(r - 1.7, z) for r, z in gl[::-1]][::-1], mat=mat_gl, steps=96, name='GlassIn'); 
    finish(inner, 0, 3, 60); up(inner); reg('lamp', inner)
    # filament: a coil between two lead wires
    pts = []
    for i in range(0, 15 * 12 + 1):
        a = i / 12 * 2 * math.pi; zz = 128 + i / (15 * 12) * 64; pts.append((9 * math.cos(a), 4 + 9 * math.sin(a) * 0.55, zz))
    cv = bpy.data.curves.new('Coil', 'CURVE'); cv.dimensions = '3D'; cv.bevel_depth = 1.5; cv.bevel_resolution = 3
    sp = cv.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for k, p in enumerate(pts): sp.points[k].co = (*p, 1)
    def lead(x0, zs0, z1):
        c2 = bpy.data.curves.new('Lead', 'CURVE'); c2.dimensions = '3D'; c2.bevel_depth = 1.0; sp2 = c2.splines.new('POLY'); sp2.points.add(1)
        sp2.points[0].co = (x0, 0, zs0, 1); sp2.points[1].co = (x0 * 0.55, 0, z1, 1)
        o2 = bpy.data.objects.new('Lead', c2); bpy.context.collection.objects.link(o2); c2.materials.append(fm); o2.rotation_euler[0] = math.radians(-90); o2.location = (x, y0, 96); return o2
    co = bpy.data.objects.new('Coil', cv); bpy.context.collection.objects.link(co); cv.materials.append(fm); co.rotation_euler[0] = math.radians(-90); co.location = (x, y0, 96)
    reg('lamp', co); reg('lamp', lead(-8, 100, 130)); reg('lamp', lead(8, 100, 190)); FIL.append(co)
    pl = bpy.data.lights.new('Fil', 'POINT'); pl.energy = 0; pl.color = (1.0, 0.6, 0.28); pl.shadow_soft_size = 9
    po = bpy.data.objects.new('Fil', pl); bpy.context.collection.objects.link(po); po.location = (x, y0 + 165, par('filz', 172)); GROUPS.setdefault('fil_light', []).append(po)
for lx in LAMPS: lamp(lx)

# ---------------------------------------------------------------- rendering
cam = camera((0, SLAB_CY, 2605.6), (0, SLAB_CY, 0), lens=70); cam.data.clip_start = 100; cam.data.clip_end = 20000
def lamps_on(on):
    which = range(len(FMATS)) if on is True else ([] if on is False else on)
    for i, fm in enumerate(FMATS): fm.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 90.0 if i in which else 0.0
    for i, po in enumerate(GROUPS['fil_light']): po.data.energy = par('fil', 1.5e6) if i in which else 0.0

def set_pass(cam_g, ray_g):
    for g, objs in GROUPS.items():
        for o in objs:
            if o.type == 'LIGHT': continue
            vis = g in ray_g or g in cam_g
            o.visible_camera = g in cam_g
            for a in ('visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter'): setattr(o, a, vis)
    # parents inherit nothing: set on every object explicitly above

def sprite(name, rect, cam_g, ray_g, scale=None):
    set_pass(cam_g, ray_g)
    x0, y0, x1, y1 = rect
    px0 = max(0, math.floor((x0 - FX0) * PPU)); px1 = min(RW, math.ceil((x1 - FX0) * PPU)); py0 = max(0, math.floor((FY1 - y1) * PPU)); py1 = min(RH, math.ceil((FY1 - y0) * PPU))
    r = s.render; r.use_border = True; r.use_crop_to_border = True
    r.border_min_x = px0 / RW; r.border_max_x = px1 / RW; r.border_min_y = 1 - py1 / RH; r.border_max_y = 1 - py0 / RH
    out = os.path.join(TMP, name + '.png'); tick('render ' + name); save(out)
    info = dict(file=name + '.webp', left=px0 / PPU + FX0, top=FY1 - py0 / PPU, width=(px1 - px0) / PPU, height=(py1 - py0) / PPU, px=[px1 - px0, py1 - py0])
    if not QUICK:
        q = {'base': '80', 'lamps-on': '82'}.get(name, '86')
        subprocess.run(['cwebp', '-q', q, '-alpha_q', '90', '-m', '6', '-quiet', out, '-o', os.path.join(OUT, name + '.webp')], check=True)
    return info

def show_blade(deg): pin.rotation_euler[2] = math.radians(deg)
everything = list(GROUPS.keys())
if QUICK: quick(40, 40)
INFO = {}
ALL = ['slab', 'hw', 'blade', 'knob', 'nut', 'plateA', 'plateB', 'lamp']
if 'preview' in WHAT:
    show_blade(0); lamps_on(False); set_pass(ALL, ALL); r = s.render; r.use_border = False
    save(os.path.join(TMP, 'preview-on%s.png' % TAG))
    show_blade(52); lamps_on(True); save(os.path.join(TMP, 'preview-off%s.png' % TAG))
if 'lamps' in WHAT:
    show_blade(0)
    for i, lx in enumerate(LAMPS):
        lamps_on([i]); INFO['lamp%d' % i] = sprite('lamp-on-%d' % i, (lx - 92, 0, min(622, lx + 92), 338), ['lamp'], ['slab', 'hw', 'lamp'])
    json.dump(INFO, open(os.path.join(TMP, 'lamps.json'), 'w'), indent=1); print('MATTER lamps', json.dumps(INFO))
if 'base' in WHAT:
    show_blade(0); lamps_on(False); INFO['base'] = sprite('base', (-640, -332, 640, 452), ['slab', 'hw', 'lamp'], ['slab', 'hw', 'lamp']); print('MATTER base', json.dumps(INFO['base']))
if 'sprites' in WHAT:
    show_blade(0); lamps_on(False)
    INFO['base'] = sprite('base', (-640, -332, 640, 452), ['slab', 'hw', 'lamp'], ['slab', 'hw', 'lamp'])
    INFO['blade'] = sprite('blade', (PX - 45, PY - 45, PX + BL + 12, PY + 45), ['blade'], ['blade', 'slab'])
    INFO['knob'] = sprite('knob', (PX + KX - 72, PY - 72, PX + KX + 72, PY + 72), ['knob'], ['knob', 'slab'])
    INFO['nut'] = sprite('nut', (PX - 62, PY - 62, PX + 62, PY + 62), ['nut'], ['nut', 'slab'])
    INFO['plateA'] = sprite('plate-a', (-100, -205, 36, -80), ['plateA'], ['plateA', 'slab'])
    INFO['plateB'] = sprite('plate-b', (12, -205, 148, -80), ['plateB'], ['plateB', 'slab'])
    json.dump(dict(frame=[FX0, FY1, FX1 - FX0, FY1 - FY0], pin=[PX, PY], sprites=INFO), open(os.path.join(TMP, 'layout.json'), 'w'), indent=1)
    print('MATTER layout', json.dumps(INFO))
if 'light' in WHAT:
    # the board lit by its own three lamps and by nothing else: laid over the evening board as light
    for o in bpy.data.objects:
        if o.type == 'LIGHT' and o.name.startswith(('Sun', 'Area')): o.hide_render = True
    t = s.world.node_tree
    for l in list(t.links):
        if l.to_node.type == 'OUTPUT_WORLD': t.links.remove(l)
    show_blade(0); lamps_on(True); INFO['light'] = sprite('light' + TAG, (-640, -332, 640, 452), ['slab', 'hw', 'lamp'], ['slab', 'hw', 'lamp']); print('MATTER light', json.dumps(INFO['light']))
tick('done')
