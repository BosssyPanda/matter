# Cast-iron weights and the white enamel counter for the "Cast-iron prices" section.
# node scripts/blend.mjs studio/parts/cast-weights.py <weights|counter> [quick]
# After a new counter: melt its last 400 px into its first 400, so it meets itself without a seam (2400 wide becomes 2000, and style.css says 2000).
import sys, os, json, math, subprocess
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh, time
T0=time.time()
def tick(m): print('MATTER t', m, round(time.time()-T0,1), flush=True)
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view

WHAT = ARGS[0] if ARGS else 'weights'
QUICK = 'quick' in ARGS
OUT = os.path.join(ROOT, 'public/assets/parts/cast-weights')
TMP = os.path.join(ROOT, '.cache/studio/cast-weights')
PPU = 170          # pixels per unit; 1 unit is 100 css px at nominal size
ELEV = math.radians(12)
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)

def N(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def L(t, a, b): t.links.new(a, b)
def math_(t, op, a=None, b=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    return n

def iron(name='Iron', scale=1.0, tint=(0.92, 0.96, 1.08)):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); bsdf = N(t, 'ShaderNodeBsdfPrincipled')
    L(t, bsdf.outputs['BSDF'], out.inputs['Surface'])
    tc = N(t, 'ShaderNodeTexCoord'); mp = N(t, 'ShaderNodeMapping'); L(t, tc.outputs['Object'], mp.inputs['Vector'])
    def noise(sc, det, rough=0.55, off=(0, 0, 0)):
        n = N(t, 'ShaderNodeTexNoise', Scale=sc, Detail=det, Roughness=rough); L(t, mp.outputs['Vector'], n.inputs['Vector']); return n
    big = noise(2.2 / scale, 4); mid = noise(16 / scale, 6); fine = noise(70 / scale, 3, .7); wav = noise(5 / scale, 3)
    vor = N(t, 'ShaderNodeTexVoronoi', Scale=34 / scale); L(t, mp.outputs['Vector'], vor.inputs['Vector'])
    # pits where the sand mould left holes
    pit = N(t, 'ShaderNodeMapRange'); pit.inputs['From Min'].default_value = 0.0; pit.inputs['From Max'].default_value = 0.16; pit.inputs['To Min'].default_value = 1; pit.inputs['To Max'].default_value = 0
    L(t, vor.outputs['Distance'], pit.inputs['Value'])
    pitm = N(t, 'ShaderNodeTexNoise', Scale=3 / scale, Detail=1); L(t, mp.outputs['Vector'], pitm.inputs['Vector'])
    pitg = N(t, 'ShaderNodeMapRange'); pitg.inputs['From Min'].default_value = 0.55; pitg.inputs['From Max'].default_value = 0.65
    L(t, pitm.outputs['Fac'], pitg.inputs['Value'])
    pits = math_(t, 'MULTIPLY'); L(t, pit.outputs['Result'], pits.inputs[0]); L(t, pitg.outputs['Result'], pits.inputs[1])
    # height: sand grain, medium roughness, slow waviness, pits cut down
    h1 = math_(t, 'MULTIPLY'); L(t, fine.outputs['Fac'], h1.inputs[0]); h1.inputs[1].default_value = 0.55
    h2 = math_(t, 'MULTIPLY'); L(t, mid.outputs['Fac'], h2.inputs[0]); h2.inputs[1].default_value = 0.35
    h3 = math_(t, 'MULTIPLY'); L(t, wav.outputs['Fac'], h3.inputs[0]); h3.inputs[1].default_value = 0.5
    s1 = math_(t, 'ADD'); L(t, h1.outputs[0], s1.inputs[0]); L(t, h2.outputs[0], s1.inputs[1])
    s2 = math_(t, 'ADD'); L(t, s1.outputs[0], s2.inputs[0]); L(t, h3.outputs[0], s2.inputs[1])
    pm = math_(t, 'MULTIPLY'); L(t, pits.outputs[0], pm.inputs[0]); pm.inputs[1].default_value = 0.9
    s3 = math_(t, 'SUBTRACT'); L(t, s2.outputs[0], s3.inputs[0]); L(t, pm.outputs[0], s3.inputs[1])
    bump = N(t, 'ShaderNodeBump', Strength=0.55, Distance=0.012); L(t, s3.outputs[0], bump.inputs['Height']); L(t, bump.outputs['Normal'], bsdf.inputs['Normal'])
    # wear: convex edges polished by hands, patchy
    geo = N(t, 'ShaderNodeNewGeometry')
    pw = N(t, 'ShaderNodeMapRange'); pw.inputs['From Min'].default_value = 0.50; pw.inputs['From Max'].default_value = 0.585
    L(t, geo.outputs['Pointiness'], pw.inputs['Value'])
    patch = N(t, 'ShaderNodeMapRange'); patch.inputs['From Min'].default_value = 0.30; patch.inputs['From Max'].default_value = 0.62
    L(t, mid.outputs['Fac'], patch.inputs['Value'])
    wear = math_(t, 'MULTIPLY'); L(t, pw.outputs['Result'], wear.inputs[0]); L(t, patch.outputs['Result'], wear.inputs[1])
    ao = N(t, 'ShaderNodeAmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = 0.35
    # f drives the colour ramp: variation + wear
    var = math_(t, 'MULTIPLY'); L(t, big.outputs['Fac'], var.inputs[0]); var.inputs[1].default_value = 0.42
    gr = math_(t, 'MULTIPLY'); L(t, fine.outputs['Fac'], gr.inputs[0]); gr.inputs[1].default_value = 0.10
    f1 = math_(t, 'ADD'); L(t, var.outputs[0], f1.inputs[0]); L(t, gr.outputs[0], f1.inputs[1])
    wv = math_(t, 'MULTIPLY'); L(t, wear.outputs[0], wv.inputs[0]); wv.inputs[1].default_value = 0.65
    f2 = math_(t, 'ADD'); L(t, f1.outputs[0], f2.inputs[0]); L(t, wv.outputs[0], f2.inputs[1])
    f3 = math_(t, 'MULTIPLY'); L(t, f2.outputs[0], f3.inputs[0]); L(t, ao.outputs['AO'], f3.inputs[1])
    ramp = N(t, 'ShaderNodeValToRGB'); r = ramp.color_ramp
    r.elements[0].position = 0.0; r.elements[0].color = (0.022 * tint[0], 0.022 * tint[1], 0.026 * tint[2], 1)
    for pos, c in ((0.20, (0.040, 0.040, 0.044)), (0.34, (0.070, 0.068, 0.070)), (0.46, (0.095, 0.092, 0.092)), (0.62, (0.20, 0.195, 0.20)), (0.8, (0.42, 0.42, 0.44))):
        e = r.elements.new(pos); e.color = (*c, 1)
    r.elements[1].position = 0.2; r.elements[-1].position = 0.95
    L(t, f3.outputs[0], ramp.inputs['Fac']); L(t, ramp.outputs['Color'], bsdf.inputs['Base Color'])
    rg = N(t, 'ShaderNodeMapRange'); rg.inputs['From Min'].default_value = 0.2; rg.inputs['From Max'].default_value = 0.55; rg.inputs['To Min'].default_value = 0.58; rg.inputs['To Max'].default_value = 0.24
    L(t, f3.outputs[0], rg.inputs['Value'])
    gj = math_(t, 'MULTIPLY'); L(t, fine.outputs['Fac'], gj.inputs[0]); gj.inputs[1].default_value = 0.22
    rr = math_(t, 'ADD'); L(t, rg.outputs['Result'], rr.inputs[0]); L(t, gj.outputs[0], rr.inputs[1])
    L(t, rr.outputs[0], bsdf.inputs['Roughness'])
    mg = N(t, 'ShaderNodeMapRange'); mg.inputs['From Min'].default_value = 0.2; mg.inputs['From Max'].default_value = 0.6; mg.inputs['To Min'].default_value = 0.55; mg.inputs['To Max'].default_value = 1.0
    L(t, f3.outputs[0], mg.inputs['Value']); L(t, mg.outputs['Result'], bsdf.inputs['Metallic'])
    return m

def prism(Wb, Wt, Db, Dt, H, name):
    v = [(-Wb/2, -Db/2, 0), (Wb/2, -Db/2, 0), (Wb/2, Db/2, 0), (-Wb/2, Db/2, 0), (-Wt/2, -Dt/2, H), (Wt/2, -Dt/2, H), (Wt/2, Dt/2, H), (-Wt/2, Dt/2, H)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me = bpy.data.meshes.new(name); me.from_pydata(v, [], f); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    return o

def apply_mods(o):
    bpy.context.view_layer.objects.active = o
    for o2 in bpy.data.objects: o2.select_set(False)
    o.select_set(True)
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)

def bevel(o, w, seg, ang=30, harden=False):
    b = o.modifiers.new('Bevel', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(ang); b.harden_normals = harden; return b

def lights(frame_center):
    c = Vector(frame_center)
    area((c.x - 8.0, c.y - 3.5, c.z + 6.0), c, size=4.5, watts=3600, color=(1.0, 0.95, 0.88))   # the lamp: top left, in front
    area((c.x + 6.0, c.y - 4.0, c.z + 0.2), c, size=4.0, watts=300, color=(1.0, 0.82, 0.38))    # bounce from the yellow wall and the counter
    area((c.x - 3.0, c.y + 4.5, c.z + 5.0), c, size=3.0, watts=1100, color=(1.0, 0.96, 0.9))     # rim from behind, same side
    sky((0.85, 0.80, 0.68), 0.35)

def weight(spec):
    name, Wb, Hb, R, r, plinth, bands = spec['name'], spec['W'], spec['H'], spec['R'], spec['r'], spec['plinth'], spec['bands']
    s = fresh(10, 10, samples=(40 if QUICK else 110), transparent=True)
    mat = iron(name)
    Db = Wb * 0.60; k = 0.25
    Wt, Dt = Wb * (1 - k), Db * (1 - k * 0.8)
    body = prism(Wb, Wt, Db, Dt, Hb, 'Body'); body.data.materials.append(mat)
    bevel(body, Wb * 0.042, 6, 30, True)
    # label recess on the front: where the numerals sit
    slope = (Db - Dt) / 2 / Hb
    pz0, pz1 = Hb * 0.34, Hb * 0.90
    pw = (Wb - (Wb - Wt) * (((pz0 + pz1) / 2) / Hb)) * 0.80
    zc = (pz0 + pz1) / 2; yc = -(Db / 2 - slope * zc)
    cut = box((pw, 0.10, pz1 - pz0), (0, yc, zc), 0, None, 'Cut')
    cut.rotation_euler[0] = -math.atan(slope)
    bm = body.modifiers.new('Cut', 'BOOLEAN'); bm.operation = 'DIFFERENCE'; bm.object = cut; bm.solver = 'EXACT'
    # shallow: the cutter is 0.10 deep and centred on the surface, so it cuts 0.05
    apply_mods_boolean = True
    bevel(body, Wb * 0.010, 3, 50)
    bpy.context.view_layer.objects.active = body
    cut.hide_render = True
    tick('before apply')
    apply_mods(body); tick('applied')
    # seam: the flash line where the two halves of the mould met
    zs = Hb * 0.27
    wz = Wb - (Wb - Wt) * (zs / Hb); dz = Db - (Db - Dt) * (zs / Hb)
    seam = prism(wz + 0.03 * Wb, wz + 0.03 * Wb - (Wb - Wt) * 0.02, dz + 0.03 * Wb, dz + 0.03 * Wb - (Db - Dt) * 0.02, Hb * 0.024, 'Seam'); seam.location = (0, 0, zs); seam.data.materials.append(mat)
    bevel(seam, Hb * 0.007, 2, 30)
    parts = [body, seam]
    for i in range(bands):
        zb = Hb * (0.045 if plinth else 0.0) + 0.0
    if plinth:
        pl = prism(Wb * 1.05, Wb * 1.05 - (Wb - Wt) * 0.06, Db * 1.05, Db * 1.05 - (Db - Dt) * 0.06, Hb * 0.075, 'Plinth'); pl.data.materials.append(mat); bevel(pl, Wb * 0.02, 5, 30, True); parts.append(pl)
    # boss and ring handle
    topw = Wt
    boss = bpy.ops.mesh.primitive_cylinder_add(radius=r * 2.5, depth=r * 1.6, location=(0, 0, Hb + r * 0.7), vertices=64); boss = bpy.context.object; boss.data.materials.append(mat); bevel(boss, r * 0.35, 5, 30, True)
    for p in boss.data.polygons: p.use_smooth = True
    collar = bpy.ops.mesh.primitive_cone_add(radius1=r * 3.5, radius2=r * 2.3, depth=r * 1.1, location=(0, 0, Hb + r * 0.45), vertices=64); collar = bpy.context.object; collar.data.materials.append(mat); bevel(collar, r * 0.3, 5, 30, True)
    for p in collar.data.polygons: p.use_smooth = True
    zr = Hb + r * 1.2 + R - r * 0.6
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=96, minor_segments=40, location=(0, 0, zr), rotation=(math.pi / 2, 0, 0))
    ring = bpy.context.object; ring.data.materials.append(mat)
    for p in ring.data.polygons: p.use_smooth = True
    # a thin cast seam over the ring as well
    parts += [boss, collar, ring]
    # tiny sand-hole imperfections are in the shader. Camera and lights:
    Ht = zr + R + r
    cx, cz = 0, Ht / 2
    cam_dist = 40
    campos = (0, -cam_dist * math.cos(ELEV), cz + cam_dist * math.sin(ELEV))
    pad = 0.18
    bw = Wb * 1.05 + pad * 2
    bh = Ht * math.cos(ELEV) + Db * math.sin(ELEV) + pad * 2
    rw, rh = int(bw * PPU), int(bh * PPU)
    s.render.resolution_x, s.render.resolution_y = rw, rh
    cam = camera(campos, (0, 0, cz), lens=50, ortho=max(bw, bh))
    # shift so the picture is centred on the object including the top face
    cam.data.shift_y = 0.0
    lights((0, 0, Ht * 0.5))
    if QUICK: quick(55, 40)
    out = os.path.join(TMP, name + '.png')
    tick('render start')
    save(out); tick('render done')
    # where things are in the picture, as fractions (y from the top)
    sc = bpy.context.scene
    def P(x, y, z):
        c = world_to_camera_view(sc, cam, Vector((x, y, z))); return [round(c.x, 4), round(1 - c.y, 4)]
    info = {
        'px': [rw, rh], 'baseFront': P(0, -Db / 2, 0), 'baseBack': P(0, Db / 2, 0), 'baseL': P(-Wb / 2, -Db / 2, 0), 'baseR': P(Wb / 2, -Db / 2, 0),
        'panel': [P(-pw / 2, yc, pz1), P(pw / 2, yc, pz0)], 'ring': [P(-R - r, 0, zr + R + r), P(R + r, 0, zr - R - r)], 'hole': [P(-R + r, 0, zr + R - r), P(R - r, 0, zr - R + r)],
        'seam': P(0, -dz / 2, zs), 'top': P(0, 0, Ht), 'plinthTop': P(0, -Db / 2, Hb * 0.075),
    }
    json.dump(info, open(os.path.join(TMP, name + '.json'), 'w'))
    if not QUICK:
        subprocess.run(['cwebp', '-q', '84', '-alpha_q', '92', '-m', '6', '-quiet', out, '-o', os.path.join(OUT, 'weight-' + name + '.webp')], check=True)

SPECS = {
    'small': dict(name='small', W=1.20, H=0.95, R=0.34, r=0.085, plinth=False, bands=0),
    'middle': dict(name='middle', W=1.85, H=1.50, R=0.50, r=0.12, plinth=True, bands=1),
    'large': dict(name='large', W=2.70, H=2.20, R=0.74, r=0.18, plinth=True, bands=2),
}

if WHAT == 'weights':
    which = ARGS[1] if len(ARGS) > 1 and ARGS[1] in SPECS else None
    for k, sp in SPECS.items():
        if which and k != which: continue
        weight(sp)


def counter():
    s = fresh(10, 10, samples=(40 if QUICK else 52), transparent=True)
    D, Hf, X = 3.6, 5.0, 14.12; HfV = 3.4     # top depth, height of the front, width of one tile in units
    ew = bpy.data.materials.new('Enamel'); ew.use_nodes = True; t = ew.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*hexc('#f4f2e9'), 1); b.inputs['Roughness'].default_value = 0.2
    b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat Roughness'].default_value = 0.12
    tc = N(t, 'ShaderNodeTexCoord'); nz = N(t, 'ShaderNodeTexNoise', Scale=420, Detail=2, Roughness=.6); L(t, tc.outputs['Object'], nz.inputs['Vector'])
    bm = N(t, 'ShaderNodeBump', Strength=0.05, Distance=0.004); L(t, nz.outputs['Fac'], bm.inputs['Height']); L(t, bm.outputs['Normal'], b.inputs['Normal'])
    wv = N(t, 'ShaderNodeTexNoise', Scale=1.3, Detail=2); L(t, tc.outputs['Object'], wv.inputs['Vector'])
    sh = N(t, 'ShaderNodeMapRange'); sh.inputs['To Min'].default_value = 0.78; sh.inputs['To Max'].default_value = 0.86; L(t, wv.outputs['Fac'], sh.inputs['Value'])
    # cobalt enamel with chips down to the iron
    cm = bpy.data.materials.new('Cobalt'); cm.use_nodes = True; ct = cm.node_tree; ct.nodes.clear()
    out = N(ct, 'ShaderNodeOutputMaterial'); mix = N(ct, 'ShaderNodeMixShader')
    cb = N(ct, 'ShaderNodeBsdfPrincipled'); cb.inputs['Base Color'].default_value = (*hexc('#1b3aa6'), 1); cb.inputs['Roughness'].default_value = 0.2; cb.inputs['Coat Weight'].default_value = 1.0; cb.inputs['Coat Roughness'].default_value = 0.03
    ib = N(ct, 'ShaderNodeBsdfPrincipled'); ib.inputs['Base Color'].default_value = (0.03, 0.03, 0.034, 1); ib.inputs['Roughness'].default_value = 0.5; ib.inputs['Metallic'].default_value = 0.7
    tc2 = N(ct, 'ShaderNodeTexCoord'); n1 = N(ct, 'ShaderNodeTexNoise', Scale=3.2, Detail=3, Roughness=.7); n2 = N(ct, 'ShaderNodeTexNoise', Scale=26, Detail=2)
    L(ct, tc2.outputs['Object'], n1.inputs['Vector']); L(ct, tc2.outputs['Object'], n2.inputs['Vector'])
    ad = math_(ct, 'ADD'); L(ct, n1.outputs['Fac'], ad.inputs[0]); L(ct, n2.outputs['Fac'], ad.inputs[1])
    ch = N(ct, 'ShaderNodeMapRange'); ch.inputs['From Min'].default_value = 1.23; ch.inputs['From Max'].default_value = 1.245; L(ct, ad.outputs[0], ch.inputs['Value'])
    L(ct, ch.outputs['Result'], mix.inputs['Fac']); L(ct, cb.outputs['BSDF'], mix.inputs[1]); L(ct, ib.outputs['BSDF'], mix.inputs[2]); L(ct, mix.outputs['Shader'], out.inputs['Surface'])
    body = box((X + 6, D, Hf), (0, 0, -Hf / 2), 0.035, ew, 'Counter')
    lip = bpy.ops.mesh.primitive_cylinder_add(radius=0.115, depth=X + 6, vertices=48, location=(0, -D / 2 + 0.02, -0.07), rotation=(0, math.pi / 2, 0)); lip = bpy.context.object; lip.data.materials.append(cm)
    for p_ in lip.data.polygons: p_.use_smooth = True
    back = box((X + 6, 0.12, 0.17), (0, D / 2 - 0.06, 0.07), 0.04, cm, 'Back')
    wall = bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 6, 4), rotation=(math.pi / 2, 0, 0)); wall = bpy.context.object; wall.scale = (60, 30, 1); wall.visible_camera = False
    wm = bpy.data.materials.new('Wall'); wm.use_nodes = True; wt = wm.node_tree; wt.nodes.clear(); we = N(wt, 'ShaderNodeEmission', Strength=1.6); we.inputs['Color'].default_value = (*hexc('#F2C230'), 1); wo = N(wt, 'ShaderNodeOutputMaterial'); L(wt, we.outputs['Emission'], wo.inputs['Surface']); wall.data.materials.append(wm)
    ppu = PPU
    top = D * math.sin(ELEV); face = HfV * math.cos(ELEV)
    bw, bh = X, top + face + 0.4
    # centre the picture on x=0 over one tile; vertical window from just above the back rim
    zc = -(HfV / 2) + 0.0
    cam_dist = 40
    campos = (0, -cam_dist * math.cos(ELEV), zc + cam_dist * math.sin(ELEV))
    rw, rh = int(bw * ppu), int(bh * ppu)
    s.render.resolution_x, s.render.resolution_y = rw, rh
    cam = camera(campos, (0, 0, zc), lens=50, ortho=max(bw, bh))
    sun(elevation=52, azimuth=218, strength=2.7, softness=3.0, color=(1.0, 0.95, 0.88))
    sun(elevation=14, azimuth=330, strength=0.55, softness=8.0, color=(1.0, 0.84, 0.45))
    sky((0.9, 0.86, 0.76), 0.55)
    # make the light and its reflections identical along the whole tile: the lamps are far and wide
    if QUICK: quick(40, 32)
    out_ = os.path.join(TMP, 'counter.png'); save(out_)
    sc = bpy.context.scene
    def P(x, y, z):
        c = world_to_camera_view(sc, cam, Vector((x, y, z))); return [round(c.x, 4), round(1 - c.y, 4)]
    json.dump({'px': [rw, rh], 'backTop': P(0, D / 2, 0.16), 'backFloor': P(0, D / 2, 0), 'frontFloor': P(0, -D / 2, 0), 'lipBottom': P(0, -D / 2 + .02, -0.19), 'u': 170}, open(os.path.join(TMP, 'counter.json'), 'w'))
    if not QUICK:
        subprocess.run(['cwebp', '-q', '80', '-alpha_q', '90', '-m', '6', '-quiet', out_, '-o', os.path.join(OUT, 'counter.webp')], check=True)

if WHAT == 'counter': counter()
