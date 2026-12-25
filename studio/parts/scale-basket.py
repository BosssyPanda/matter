# Scale basket: a mint enamel shop scale, its chrome pan, glass, needle, and five things to weigh. Every layer is its own picture, same camera, same lamp.
# node scripts/blend.mjs studio/parts/scale-basket.py <what...> [quick]
#   what: calib | body | pan | counter | needle | goods | good=lemon | preview
# Camera: orthographic, 20 degrees above the counter, straight on. 1 unit = 1 cm. 20 px per cm for objects, 10 for shadows. Lamp: big softbox, top left, low.
import sys, os, json, math, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
from mathutils import Vector, Quaternion, Matrix

PAR = dict(a.split('=') for a in ARGS if '=' in a)
WHAT = [a for a in ARGS if a != 'quick' and '=' not in a] or ['body']
QUICK = 'quick' in ARGS
TMP = os.path.join(ROOT, '.cache/studio/scale-basket'); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(ROOT, 'public/assets/parts/scale-basket') if not QUICK else os.path.join(TMP, 'quick'); os.makedirs(OUT, exist_ok=True)
MANI = os.path.join(TMP, 'manifest.json'); GAINF = os.path.join(TMP, 'gain.json')
manifest = json.load(open(MANI)) if os.path.exists(MANI) else {}
T0 = time.time()
def tick(m): print('MATTER t', m, round(time.time() - T0, 1), flush=True)

EL = math.radians(20); CE, SE = math.cos(EL), math.sin(EL); PPU = 26; PPS = 10
PCT = 35 if QUICK else 100
ENAMEL = '#86d3b5'; IVORY = '#f1e9d3'
FACE_Y0 = -12.5; BODY_Z0, BODY_Z1 = 2.0, 30.0; SHIFT = (BODY_Z1 - BODY_Z0) * math.tan(EL)
DIAL = Vector((0, FACE_Y0 + 15.1 * SE, BODY_Z0 + 15.1 * CE))     # centre of the dial on the tilted face
STEM_Y = (FACE_Y0 + SHIFT + 12.5) / 2                              # middle of the top
FACE_R = 10.6

# ---------------------------------------------------------------- small helpers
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
def cramp(t, fac, stops):
    n = t.nodes.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
    e[0].position = stops[0][0]; e[0].color = (*stops[0][1], 1); e[-1].position = stops[-1][0]; e[-1].color = (*stops[-1][1], 1)
    for p, c in stops[1:-1]: x = e.new(p); x.color = (*c, 1)
    Lk(t, fac, n.inputs['Fac']); return n.outputs['Color']
def P(name, base=(0.8, 0.8, 0.8), rough=0.5, metal=0.0, spec=0.5, coat=0.0, coat_rough=0.03, ior=1.45, trans=0.0, sss=0.0, sss_rad=(1, .5, .3), sss_scale=0.2):
    m = bpy.data.materials.new(name); m.use_nodes = True; I = m.node_tree.nodes['Principled BSDF'].inputs
    I['Base Color'].default_value = (*base, 1); I['Roughness'].default_value = rough; I['Metallic'].default_value = metal; I['Specular IOR Level'].default_value = spec
    I['Coat Weight'].default_value = coat; I['Coat Roughness'].default_value = coat_rough; I['IOR'].default_value = ior; I['Transmission Weight'].default_value = trans
    if sss: I['Subsurface Weight'].default_value = sss; I['Subsurface Radius'].default_value = sss_rad; I['Subsurface Scale'].default_value = sss_scale
    return m
def BSDF(m): return m.node_tree.nodes['Principled BSDF']
def setmat(o, m):
    if o.data.materials: o.data.materials[0] = m
    else: o.data.materials.append(m)

def finish(o, bevel=0, segs=4, sharp=40, ang=30):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    if bevel:
        m = o.modifiers.new('Bv', 'BEVEL'); m.width = bevel; m.segments = segs; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(ang)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.shade_smooth()
    try: o.data.set_sharp_from_angle(angle=math.radians(sharp))
    except Exception as e: print('sharp?', e)
    o.select_set(False); return o

def prism_x(pts, x0, x1, name='Prism'):
    bm = bmesh.new(); vs = [bm.verts.new((x0, y, z)) for y, z in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(x1 - x0, 0, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o

def prism_z(pts, z0, z1, name='Prism'):
    bm = bmesh.new(); vs = [bm.verts.new((x, y, z0)) for x, y in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, 0, z1 - z0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o

def arc(cx, cz, r, a0, a1, n=10):
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]

def place(o, at=(0, 0, 0), rotz=0.0, dial=False):
    """On the tilted face (dial=True: local z is the face normal) or loose in the world."""
    o.rotation_mode = 'XYZ'
    if dial: o.matrix_world = Matrix.Translation(DIAL) @ Matrix.Rotation(math.radians(90 - 20), 4, 'X') @ Matrix.Rotation(math.radians(rotz), 4, 'Z') @ Matrix.Translation(at)
    else: o.location = at; o.rotation_euler[2] = math.radians(rotz)
    return o

def catmull(pts, n=10):
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(n):
            t = k / n; t2, t3 = t * t, t * t * t
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in range(2)))
    out.append(pts[-1]); return out

# ---------------------------------------------------------------- frames and camera
class Frame:
    def __init__(self, look, W, H, ppu, roll=0.0, rel=False):
        self.look = Vector(look); self.W, self.H, self.ppu, self.roll, self.rel = W, H, ppu, roll, rel
        up = Vector((0, SE, CE)); self.uc = self.look.x; self.vc = self.look.dot(up)
def make_cam(fr):
    s = bpy.context.scene; s.render.resolution_x, s.render.resolution_y = fr.W, fr.H; s.render.resolution_percentage = PCT
    at = fr.look + Vector((0, -CE, SE)) * 500
    c = camera(tuple(at), tuple(fr.look), lens=50, ortho=max(fr.W, fr.H) / fr.ppu); c.data.clip_start = 1; c.data.clip_end = 3000
    if fr.roll: c.rotation_quaternion = c.rotation_quaternion @ Quaternion((0, 0, 1), math.radians(fr.roll))
    return c

def body_frame(): return Frame((0, 0, (50 * PPU / 2 - 6 * PPU) / (CE * PPU)), 35 * PPU, 50 * PPU, PPU)

def trimbox(png, rs):
    r = subprocess.run(['magick', png, '-alpha', 'extract', '-fuzz', '2%', '-format', '%@', 'info:'], capture_output=True, text=True).stdout.strip()
    w, rest = r.split('x'); h, x, y = rest.replace('+', ' +').replace('-', ' -').split()
    return int(w), int(h), int(x), int(y)

def emit(png, name, fr, q=82, shadow=False):
    """Crops to what is there, writes webp, remembers where it goes (screen units, origin = foot of the world, up is positive)."""
    rs = PCT / 100
    if shadow:   # keep only the alpha: black with that alpha
        a = png.replace('.png', '-a.png'); subprocess.run(['magick', png, '-alpha', 'extract', a], check=True)
        subprocess.run(['magick', '-size', '%dx%d' % (int(fr.W * rs), int(fr.H * rs)), 'xc:black', a, '-compose', 'CopyOpacity', '-composite', png], check=True)
    w, h, x, y = trimbox(png, rs)
    pad = 2; x = max(0, x - pad); y = max(0, y - pad); w = min(int(fr.W * rs) - x, w + 2 * pad); h = min(int(fr.H * rs) - y, h + 2 * pad)
    tmp = png.replace('.png', '-c.png'); subprocess.run(['magick', png, '-crop', '%dx%d+%d+%d' % (w, h, x, y), '+repage', tmp], check=True)
    dst = os.path.join(OUT, name + '.webp')
    subprocess.run(['cwebp', '-q', str(q), '-alpha_q', '85', '-m', '6', '-quiet', tmp, '-o', dst], check=True)
    X, Y, Wp, Hp = x / rs, y / rs, w / rs, h / rs
    u = (X - fr.W / 2) / fr.ppu + (0 if fr.rel else fr.uc); v = (fr.H / 2 - Y) / fr.ppu + (0 if fr.rel else fr.vc)
    manifest[name] = dict(file=name + '.webp', u=round(u, 3), v=round(v, 3), w=round(Wp / fr.ppu, 3), h=round(Hp / fr.ppu, 3), kb=round(os.path.getsize(dst) / 1024, 1))
    json.dump(manifest, open(MANI, 'w'), indent=1); tick('emit %s %s' % (name, manifest[name]))

# ---------------------------------------------------------------- light
KEY = dict(at=(-82, -30, 58), look=(0, -2, 17), w=36.0, h=24.0, watts=60000.0)
def lights(gain):
    s = bpy.context.scene; bg = s.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.62, 0.72, 0.68, 1); bg.inputs[1].default_value = 0.10 * gain
    k = area(KEY['at'], KEY['look'], 1, KEY['watts'] * gain, (1.0, 0.95, 0.88)); k.data.shape = 'RECTANGLE'; k.data.size = KEY['w']; k.data.size_y = KEY['h']
    f = area((105, -50, 26), (0, 0, 16), 1, 2600 * gain, (0.86, 0.93, 1.0)); f.data.shape = 'RECTANGLE'; f.data.size = 60; f.data.size_y = 60            # right card, lifts the shade side
    t = area((10, 6, 130), (0, 0, 10), 1, 11000 * gain, (1, 1, 1)); t.data.shape = 'RECTANGLE'; t.data.size = 90; t.data.size_y = 70                       # overhead
    r = area((70, 90, 40), (0, 0, 20), 1, 22000 * gain, (1, .97, .93)); r.data.shape = 'RECTANGLE'; r.data.size = 90; r.data.size_y = 10                      # thin strip behind right: edge light
    for o in (k, f, t, r): o.visible_camera = False
    ff = area((-38, -160, 78), (0, 0, 14), 1, 4200 * gain, (1, .98, .95)); ff.data.shape = 'RECTANGLE'; ff.data.size = 80; ff.data.size_y = 50; ff.visible_camera = False    # soft front lamp: lifts what faces us
    bk = area((0, 150, 92), (0, 0, 20), 1, 14000 * gain, (1, .97, .92)); bk.data.shape = 'RECTANGLE'; bk.data.size = 120; bk.data.size_y = 60; bk.visible_camera = False       # behind: the tops catch it
    n = Vector((0, -CE, SE)); up = Vector((0, SE, CE))
    # cards that only show in reflections: a window for the glass dome, a long strip for the bezel
    pv = Vector((-0.85, 0, 0)) + up * 0.53
    card(tuple(DIAL + (n + pv * 0.31).normalized() * 320), tuple(DIAL), 34, 230, 9.0, 32)
    card(tuple(DIAL + (n + pv * 0.17).normalized() * 320), tuple(DIAL), 8, 230, 7.0, 32)
    card(tuple(DIAL + (n + Vector((0.55, 0, 0)) - up * 0.35).normalized() * 320), tuple(DIAL), 60, 200, 2.2, 0)
def card(at, look, w, h, strength, roll=0, color=(1, 1, 1)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=at); o = bpy.context.object; o.scale = (w, h, 1)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim(look, at) @ Quaternion((0, 0, 1), math.radians(roll))
    m = bpy.data.materials.new('card'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = N(t, 'ShaderNodeOutputMaterial'); e = N(t, 'ShaderNodeEmission', Strength=strength); e.inputs['Color'].default_value = (*color, 1)
    Lk(t, e.outputs['Emission'], out.inputs['Surface']); o.data.materials.append(m)
    for a in ('visible_camera', 'visible_diffuse', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter'): setattr(o, a, False)
    return o
def view(transform='Standard', exposure=0.0):
    v = bpy.context.scene.view_settings; v.exposure = exposure
    if transform == 'Standard': v.view_transform = 'Standard'; v.look = 'None'
    else: v.view_transform = 'AgX'; v.look = 'AgX - Medium High Contrast'

def floor(shadow=False):
    p = bpy.data.materials.new('floor'); p.use_nodes = True; b = BSDF(p); b.inputs['Base Color'].default_value = (0.48, 0.64, 0.56, 1); b.inputs['Roughness'].default_value = 0.9
    bpy.ops.mesh.primitive_plane_add(size=1000, location=(0, 0, 0)); o = bpy.context.object; o.name = 'Floor'; o.data.materials.append(p)
    if shadow: o.is_shadow_catcher = True
    else: o.visible_camera = False
    return o

# ---------------------------------------------------------------- the scale
def build_scale(M):
    G = {}
    f, sh = FACE_Y0, SHIFT
    body = prism_x([(f, BODY_Z0), (f + sh, BODY_Z1), (12.5, BODY_Z1), (12.5, BODY_Z0)], -15.5, 15.5, 'Body'); setmat(body, M['enamel']); finish(body, 2.7, 10, 40, 30); G['enamel'] = [body]
    band = prism_x([(f - 0.4, 0), (f - 0.4, 2.7), (12.9, 2.7), (12.9, 0)], -15.9, 15.9, 'Band'); setmat(band, M['graphite']); finish(band, 0.7, 4, 40, 30)
    # chrome bezel round the dial
    prof = [(12.5, -0.2), (12.5, 1.9)] + arc(11.6, 1.9, 0.9, 0, 180, 12)[1:] + [(10.7, 1.9), (10.7, 0.8), (FACE_R, 0.7), (FACE_R, 0.3)]
    bez = lathe(prof, (0, 0, 0), M['chrome'], 160, 'Bezel'); place(bez, (0, 0, 0), 0, True)
    # the collar the pan's stem goes into
    cp = [(5.4, 29.7), (5.4, 31.5)] + arc(5.0, 31.5, 0.4, 0, 90, 5)[1:] + [(3.4, 31.9)] + arc(3.4, 31.5, 0.4, 90, 180, 5)[1:] + [(3.0, 30.2), (0, 30.2)]
    col = lathe(cp, (0, STEM_Y, 0), M['chrome'], 96, 'Collar')
    # face of the dial: a disc
    face = lathe([(0, 0.35), (FACE_R, 0.35)], (0, 0, 0), M['ivory'], 160, 'Face'); place(face, (0, 0, 0), 0, True)
    # two screws low on the face
    scr = []
    for sx in (-12.3, 12.3):
        sp = [(0, 0.6), (0.9, 0.6)] + arc(0.9, 0.3, 0.3, 90, 0, 4)[:] + [(1.2, 0.0)]
        o = lathe([(0, 0.62), (0.7, 0.62), (0.95, 0.5), (1.05, 0.0)], (0, 0, 0), M['chrome'], 40, 'Screw'); place(o, (sx, -13.7, 0), 0, True); scr.append(o)
    G['fixed'] = [band, bez, col] + scr; G['face'] = [face]
    # glass: a thick low dome, two surfaces
    outer = [(r, 1.55 + 1.25 * (1 - (r / 10.5) ** 2)) for r in [10.5 * i / 24 for i in range(25)]][::-1]
    outer = [(0, 2.8)] + [(10.5 * i / 24, 1.55 + 1.25 * (1 - (10.5 * i / 24 / 10.5) ** 2)) for i in range(1, 25)]
    gl = lathe(outer + [(10.62, 1.5), (10.62, 0.9)], (0, 0, 0), M['glass'], 160, 'Glass'); place(gl, (0, 0, 0), 0, True); G['glass'] = [gl]
    # pan and stem
    z0, zf = 39.0, 39.4
    pp = [(0, z0), (11.4, z0)] + arc(11.4, 40.6, 1.6, -90, 0, 10)[1:] + [(13.0, 41.0)] + arc(12.3, 41.0, 0.7, 0, 180, 14)[1:] + [(11.6, 40.0)] + arc(11.0, 40.0, 0.6, 0, -90, 6)[1:] + [(0, zf)]
    pan = lathe(pp, (0, STEM_Y, 0), M['chrome'], 160, 'Pan')
    sp = [(0, 30.3), (2.3, 30.3)]
    for i in range(0, 36):
        z = 30.3 + (35.9 - 30.3) * i / 35
        sp.append((2.3 + (0.55 * (0.5 + 0.5 * math.cos(2 * math.pi * (z - 32.4) / 1.35)) ** 2 if 32.4 <= z <= 35.5 else 0), z))
    sp += [(2.3, 36.0)] + arc(4.8, 36.0, 2.5, 180, 90, 8)[1:] + [(5.1, 38.9), (0, 38.9)]
    stem = lathe(sp, (0, STEM_Y, 0), M['chrome'], 96, 'Stem'); G['pan'] = [pan, stem]
    # needle (local: x right, y up the dial, z out of the face); hub cap
    zb = 1.2
    pts = [(0.09, 9.9), (0.9, 1.3), (1.02, 0.0), (0.82, -2.0), (0.46, -2.75), (-0.46, -2.75), (-0.82, -2.0), (-1.02, 0.0), (-0.9, 1.3), (-0.09, 9.9)]
    bl = prism_z(pts, zb, zb + 0.32, 'Blade'); setmat(bl, M['blade']); finish(bl, 0.07, 3, 40, 25)
    cw = lathe([(0, zb + 0.32), (1.12, zb + 0.32), (1.12, zb)], (0, -3.15, 0), M['blade'], 48, 'Weight'); cw.parent = None
    hub = lathe([(r, 1.55 + 1.0 * math.sqrt(max(0.0, 1 - (r / 1.9) ** 2))) for r in [1.9 * i / 16 for i in range(0, 16)]] + [(1.9, 1.55), (2.0, 1.2)], (0, 0, 0), M['chrome'], 64, 'Hub')
    place(bl, (0, 0, 0), 0, True); place(cw, (0, 0, 0), 0, True); place(hub, (0, 0, 0), 0, True)
    G['blade'] = [bl, cw]; G['hub'] = [hub]
    return G

def materials():
    M = {}
    M['white'] = P('white', (0.8, 0.8, 0.8), 1.0, 0, 0.0)
    M['specblack'] = P('specblack', (0, 0, 0), 0.22, 0, 0.5, coat=1.0, coat_rough=0.04)
    M['enamel'] = P('enamel', hexc(ENAMEL), 0.3, 0, 0.5, coat=1.0, coat_rough=0.05)
    M['grey'] = P('grey', (0.5, 0.6, 0.55), 0.4, 0, 0.5)
    M['chrome'] = P('chrome', (0.93, 0.93, 0.95), 0.045, 1.0)
    M['graphite'] = P('graphite', (0.025, 0.03, 0.03), 0.38, 0, 0.5, coat=0.3, coat_rough=0.1)
    M['ivory'] = P('ivory', hexc(IVORY), 0.55, 0, 0.35)
    M['blade'] = P('blade', hexc('#ff4a1c'), 0.3, 0, 0.5, coat=0.6, coat_rough=0.06)
    g = bpy.data.materials.new('glass'); g.use_nodes = True; t = g.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); tr = N(t, 'ShaderNodeBsdfTransparent'); fr = N(t, 'ShaderNodeFresnel', IOR=1.5); mx = N(t, 'ShaderNodeMixShader')
    rf = N(t, 'ShaderNodeBsdfPrincipled'); rf.inputs['Metallic'].default_value = 1.0; rf.inputs['Roughness'].default_value = 0.02; rf.inputs['Base Color'].default_value = (1, 1, 1, 1)
    Lk(t, fr.outputs['Fac'], mx.inputs['Fac']); Lk(t, tr.outputs['BSDF'], mx.inputs[1]); Lk(t, rf.outputs['BSDF'], mx.inputs[2]); Lk(t, mx.outputs['Shader'], out.inputs['Surface']); M['glass'] = g
    return M

def state(objs, how):
    for o in objs:
        o.hide_render = (how == 'hide'); o.is_holdout = (how == 'hold'); o.visible_camera = how in ('show', 'hold')

def start(fr, samples, transform, exposure=0.0, gain=1.0, shadow=None):
    s = fresh(fr.W, fr.H, samples=(24 if QUICK else samples), transparent=True); view(transform, exposure); lights(gain); make_cam(fr)
    s.render.resolution_percentage = PCT
    floor(shadow is not None)
    return s

def gain_now():
    return json.load(open(GAINF))['gain'] if os.path.exists(GAINF) else 1.0

def shot(name, fr, **kw):
    p = os.path.join(TMP, name + ('-q' if QUICK else '') + '.png'); tick('render ' + name); save(p); return p

# ---------------------------------------------------------------- passes
def do_body(gain):
    fr = body_frame(); out = {}
    def go(name, tf, roles, mats, samples=110, q=82, exp=0.0):
        s = start(fr, samples, tf, exp, gain); M = materials(); G = build_scale(M)
        for role, how in roles.items(): state(G[role], how)
        for role, key in mats.items():
            for o in G[role]: setmat(o, M[key])
        p = shot(name, fr); emit(p, name, fr, q); return p
    hold_fixed = {'fixed': 'hold', 'face': 'hold', 'glass': 'hide', 'pan': 'hide', 'blade': 'hide', 'hub': 'hide'}
    go('body-diff', 'Standard', {**hold_fixed, 'enamel': 'show'}, {'enamel': 'white'}, q=84)
    go('body-spec', 'Standard', {**hold_fixed, 'enamel': 'show'}, {'enamel': 'specblack'}, q=84)
    go('face-light', 'Standard', {'fixed': 'hold', 'enamel': 'hold', 'face': 'show', 'glass': 'hide', 'pan': 'hide', 'blade': 'hide', 'hub': 'hide'}, {'face': 'white'}, q=84, exp=1.0)
    go('fixed', 'AgX', {'fixed': 'show', 'enamel': 'hold', 'face': 'hold', 'glass': 'hide', 'pan': 'hide', 'blade': 'hide', 'hub': 'hide'}, {'enamel': 'grey'}, q=84)
    go('glass', 'AgX', {'fixed': 'hold', 'enamel': 'hold', 'face': 'hold', 'glass': 'show', 'pan': 'hide', 'blade': 'hide', 'hub': 'hide'}, {'enamel': 'grey'}, q=80)
    # shadow of the body on the counter
    fs = Frame((22, 0, 0), 900, 240, PPS)
    s = start(fs, 64, 'Standard', 0, gain, shadow=True); M = materials(); G = build_scale(M)
    for role in ('fixed', 'enamel', 'face'): state(G[role], 'show'); [setattr(o, 'visible_camera', False) for o in G[role]]
    for role in ('glass', 'pan', 'blade', 'hub'): state(G[role], 'hide')
    p = shot('shadow-body', fs); emit(p, 'shadow-body', fs, 80, shadow=True)

def do_pan(gain):
    fr = body_frame()
    s = start(fr, 110, 'AgX', 0, gain); M = materials(); G = build_scale(M)
    for r in ('enamel', 'face'): state(G[r], 'hold')
    for o in G['fixed']: state([o], 'hold')
    G['fixed'][2].is_holdout = False; G['fixed'][2].visible_camera = False   # the collar: no hole, no picture; it still shows in the chrome
    for r in ('glass', 'blade', 'hub'): state(G[r], 'hide')
    setmat(G['enamel'][0], M['grey']); p = shot('pan', fr); emit(p, 'pan', fr, 84)
    fs = Frame((22, 0, 0), 900, 240, PPS)
    s = start(fs, 64, 'Standard', 0, gain, shadow=True); M = materials(); G = build_scale(M)
    for r in ('enamel', 'face', 'fixed', 'glass', 'blade', 'hub'): state(G[r], 'hide')
    for o in G['pan']: o.visible_camera = False
    p = shot('shadow-pan', fs); emit(p, 'shadow-pan', fs, 80, shadow=True)

def do_needle(gain):
    for a in (-150, 0, 150):
        fr = Frame(DIAL, 26 * PPU, 26 * PPU, PPU, roll=-a, rel=True)
        for kind, mk, tf in (('d', 'white', 'Standard'), ('s', 'specblack', 'Standard')):
            s = start(fr, 100, tf, 0, gain); M = materials(); G = build_scale(M)
            for r in ('enamel', 'face', 'fixed'): state(G[r], 'hold')
            for r in ('glass', 'pan', 'hub'): state(G[r], 'hide')
            for o in G['blade']: setmat(o, M[mk])
            place(G['blade'][0], (0, 0, 0), -a, True)
            G['blade'][1].matrix_world = Matrix.Translation(DIAL) @ Matrix.Rotation(math.radians(70), 4, 'X') @ Matrix.Rotation(math.radians(-a), 4, 'Z') @ Matrix.Translation((0, -3.15, 0))
            p = shot('needle-%s%d' % (kind, a), fr); emit(p, 'needle-%s%d' % (kind, a), fr, 86)
            if kind == 'd' and a == 0:   # the silhouette for its shadow
                sh = os.path.join(TMP, 'needle-shadow.png'); subprocess.run(['magick', p, '-alpha', 'extract', '-blur', '0x%d' % (3 if not QUICK else 1), '-level', '0,70%', sh], check=True)
                subprocess.run(['magick', '-size', '%dx%d' % (int(fr.W * PCT / 100), int(fr.H * PCT / 100)), 'xc:black', sh, '-compose', 'CopyOpacity', '-composite', sh], check=True)
                emit(sh, 'needle-shadow', fr, 80)
    fr = Frame(DIAL, 10 * PPU, 10 * PPU, PPU, rel=True)
    s = start(fr, 100, 'AgX', 0, gain); M = materials(); G = build_scale(M)
    for r in ('enamel', 'face', 'fixed'): state(G[r], 'hold')
    for r in ('glass', 'pan'): state(G[r], 'hide')
    for o in G['blade']: o.is_holdout = True
    p = shot('hub', fr); emit(p, 'hub', fr, 86)

# ---------------------------------------------------------------- the goods
def mesh_obj(name, verts, faces, mat):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.validate(); me.update(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    return o
def sphere(name, segs=96, rings=64):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1); o = bpy.context.object; o.name = name; return o
def drop_to_floor(o):
    me = o.data; mw = o.matrix_world; zmin = min((mw @ v.co).z for v in me.vertices)
    for v in me.vertices: v.co.z -= zmin
    o.matrix_world = Matrix.Identity(4)
def apply_all(o):
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); bpy.ops.object.shade_smooth(); o.select_set(False)

def good_lemon():
    o = sphere('Lemon', 120, 80)
    for v in o.data.vertices:
        x, y, z = v.co; rad2 = y * y + z * z; tip = (0.62 * math.exp(-rad2 / 0.022) * (1 if x > 0 else -1)) if abs(x) > 0.55 else 0.0
        k = 1 - 0.07 * abs(x) ** 3; v.co = Vector((x * 3.5 + tip, y * 2.65 * k, z * 2.55 * k))
    o.rotation_euler = (0, math.radians(-9), math.radians(6)); bpy.context.view_layer.update(); apply_all(o); drop_to_floor(o)
    m = P('lemon', hexc('#f0c20a'), 0.4, 0, 0.5, coat=0.35, coat_rough=0.14, sss=0.25, sss_rad=(1.0, 0.55, 0.08), sss_scale=0.3); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord')
    nz = N(t, 'ShaderNodeTexNoise', Scale=0.9, Detail=3); Lk(t, tc.outputs['Object'], nz.inputs['Vector'])
    Lk(t, cramp(t, nz.outputs['Fac'], [(0.3, hexc('#e3a800')), (0.5, hexc('#f4c70e')), (0.75, hexc('#fbe04a'))]), b.inputs['Base Color'])
    vr = N(t, 'ShaderNodeTexVoronoi', Scale=7.5); Lk(t, tc.outputs['Object'], vr.inputs['Vector']); vr.feature = 'F1'
    n2 = N(t, 'ShaderNodeTexNoise', Scale=2.2, Detail=5); Lk(t, tc.outputs['Object'], n2.inputs['Vector'])
    h = MA(t, 'ADD', MA(t, 'MULTIPLY', vr.outputs['Distance'], 0.9), MA(t, 'MULTIPLY', n2.outputs['Fac'], 0.5))
    bp = N(t, 'ShaderNodeBump', Strength=0.55, Distance=0.12); Lk(t, h, bp.inputs['Height']); Lk(t, bp.outputs['Normal'], b.inputs['Normal'])
    o.data.materials.append(m); return [o]

def good_loaf():
    o = sphere('Loaf', 128, 80)
    for v in o.data.vertices:
        x, y, z = v.co; zz = z * 0.38 if z < 0 else z ** 1.15
        v.co = Vector((x * 7.6, y * 6.5, zz * 5.4))
    apply_all(o); drop_to_floor(o)
    m = P('crust', hexc('#c98a3a'), 0.62, 0, 0.35, coat=0.0, sss=0.08, sss_rad=(1, .6, .3), sss_scale=0.2); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord'); sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs['Vector'])
    nz = N(t, 'ShaderNodeTexNoise', Scale=0.7, Detail=4); Lk(t, tc.outputs['Object'], nz.inputs['Vector'])
    zt = MA(t, 'DIVIDE', sp.outputs['Z'], 5.4, True)
    crust = cramp(t, MA(t, 'ADD', MA(t, 'MULTIPLY', nz.outputs['Fac'], 0.6), MA(t, 'MULTIPLY', zt, 0.55)), [(0.0, hexc('#4a1f08')), (0.35, hexc('#8c4c14')), (0.62, hexc('#c98230')), (0.9, hexc('#e8b45e'))])
    tt = MA(t, 'DIVIDE', MA(t, 'ADD', sp.outputs['X'], sp.outputs['Y']), 1.41421)
    dist = MA(t, 'ABSOLUTE', MA(t, 'SUBTRACT', MA(t, 'PINGPONG', MA(t, 'ADD', tt, 5.4), 3.6), 1.8))   # distance to the nearest cut, three cuts
    cutmask = N(t, 'ShaderNodeMapRange'); cutmask.inputs['From Min'].default_value = 0.0; cutmask.inputs['From Max'].default_value = 0.5; cutmask.inputs['To Min'].default_value = 1.0; cutmask.inputs['To Max'].default_value = 0.0; cutmask.clamp = True; Lk(t, dist, cutmask.inputs['Value'])
    top = N(t, 'ShaderNodeMapRange'); top.inputs['From Min'].default_value = 3.2; top.inputs['From Max'].default_value = 4.4; Lk(t, sp.outputs['Z'], top.inputs['Value']); top.clamp = True
    side = N(t, 'ShaderNodeMapRange'); side.inputs['From Min'].default_value = 6.2; side.inputs['From Max'].default_value = 5.0; Lk(t, MA(t, 'ABSOLUTE', tt), side.inputs['Value']); side.clamp = True
    cm = MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', cutmask.outputs['Result'], top.outputs['Result']), side.outputs['Result'])
    mixc = N(t, 'ShaderNodeMix', data_type='RGBA'); Lk(t, crust, mixc.inputs['A']); mixc.inputs['B'].default_value = (*hexc('#efd29a'), 1); Lk(t, cm, mixc.inputs['Factor'])
    fl = N(t, 'ShaderNodeTexNoise', Scale=4.0, Detail=9, Roughness=0.7); Lk(t, tc.outputs['Object'], fl.inputs['Vector'])
    flm = MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', fl.outputs['Fac'], 0.52, True), top.outputs['Result'])
    flour = N(t, 'ShaderNodeMix', data_type='RGBA'); Lk(t, mixc.outputs['Result'], flour.inputs['A']); flour.inputs['B'].default_value = (*hexc('#efe6d2'), 1); Lk(t, MA(t, 'MULTIPLY', flm, 4.5, True), flour.inputs['Factor'])
    Lk(t, flour.outputs['Result'], b.inputs['Base Color'])
    n3 = N(t, 'ShaderNodeTexNoise', Scale=3.5, Detail=8); Lk(t, tc.outputs['Object'], n3.inputs['Vector'])
    h = MA(t, 'SUBTRACT', MA(t, 'MULTIPLY', n3.outputs['Fac'], 0.35), MA(t, 'MULTIPLY', cm, 0.9))
    bp = N(t, 'ShaderNodeBump', Strength=1.0, Distance=0.5); Lk(t, h, bp.inputs['Height']); Lk(t, bp.outputs['Normal'], b.inputs['Normal'])
    o.data.materials.append(m); return [o]

def good_jar(M=None):
    glass = P('jarglass', (1, 1, 1), 0.02, 0, 0.5, ior=1.5, trans=1.0); jam = P('jam', hexc('#c2102f'), 0.14, 0, 0.5, coat=0.5, coat_rough=0.03, sss=0.85, sss_rad=(1.6, 0.14, 0.1), sss_scale=0.6)
    out = [(0, 0.0), (3.55, 0.0)] + arc(3.55, 0.55, 0.55, -90, 0, 6)[1:] + [(4.1, 7.2)] + arc(3.5, 7.2, 0.6, 0, 70, 6)[1:] + [(3.2, 8.6), (3.15, 9.5), (3.3, 9.7), (3.3, 10.0)]
    gin = [(r - 0.28, z + 0.0) if z > 0.4 else (r, 0.35) for r, z in out[1:]][::-1]
    jar = lathe(out + [(3.0, 10.0)] + gin[:-1] + [(0, 0.35)], (0, 0, 0), glass, 128, 'Jar')
    jm = lathe([(0, 0.4), (3.5, 0.4), (3.65, 3), (3.7, 6.2), (3.6, 7.2), (3.3, 8.1), (2.9, 8.6), (0, 8.7)], (0, 0, 0), jam, 96, 'Jam')
    lid = lathe([(0, 10.9)] + [(3.15 - 0.3 * (1 - i / 5) ** 2 + 0.0, 10.9 - 0.0) for i in range(0, 1)] + [(3.1, 10.9)] + arc(2.85, 10.6, 0.3, 60, 0, 3)[1:] + [(3.45, 10.55), (3.5, 9.45), (3.35, 9.3), (0, 9.3)], (0, 0, 0), P('lid', hexc('#d7a23b'), 0.28, 1.0), 128, 'Lid')
    lab = lathe([(4.14, 2.3), (4.14, 5.7)], (0, 0, 0), P('label', hexc('#f0e2c0'), 0.8), 128, 'Label')
    r1 = lathe([(4.15, 2.45), (4.15, 2.6)], (0, 0, 0), P('red', hexc('#c0243a'), 0.7), 128, 'R1'); r2 = lathe([(4.15, 5.4), (4.15, 5.55)], (0, 0, 0), P('red2', hexc('#c0243a'), 0.7), 128, 'R2')
    return [jar, jm, lid, lab, r1, r2]

def good_pear():
    prof = [(0.0, 0.0), (1.4, 0.05), (2.7, 0.6), (3.45, 1.7), (3.7, 3.0), (3.45, 4.3), (2.85, 5.6), (2.25, 6.9), (1.85, 8.1), (1.55, 9.2), (1.15, 10.1), (0.55, 10.55), (0.0, 10.25)]
    sm = catmull([(z, r) for r, z in prof], 8)
    pear = lathe([(r, z) for z, r in sm], (0, 0, 0), None, 128, 'Pear')
    me = pear.data
    for v in me.vertices:
        x, y, z = v.co; k = (z / 10.5) ** 2; v.co.x = x + 0.55 * k - 0.1 * math.sin(z * 0.6); v.co.y = y * (1 + 0.04 * math.sin(math.atan2(y, x) * 3 + z * 0.4))
    m = P('pear', hexc('#c8c23a'), 0.42, 0, 0.5, coat=0.3, coat_rough=0.15, sss=0.18, sss_rad=(0.8, 0.8, 0.2), sss_scale=0.3); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord'); sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs['Vector'])
    nz = N(t, 'ShaderNodeTexNoise', Scale=0.8, Detail=4); Lk(t, tc.outputs['Object'], nz.inputs['Vector'])
    skin = cramp(t, nz.outputs['Fac'], [(0.3, hexc('#b3b02a')), (0.55, hexc('#d1cd3c')), (0.8, hexc('#e4d95a'))])
    blush = MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', 0.8, sp.outputs['X'], True), MA(t, 'SUBTRACT', 1.0, MA(t, 'DIVIDE', sp.outputs['Z'], 8.0, True), True))
    bl = N(t, 'ShaderNodeMix', data_type='RGBA'); Lk(t, skin, bl.inputs['A']); bl.inputs['B'].default_value = (*hexc('#d4571f'), 1)
    Lk(t, MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', blush, 0.55, True), cramp_n(t, nz, 0.35, 0.7)), bl.inputs['Factor']);
    vr = N(t, 'ShaderNodeTexVoronoi', Scale=9.0); Lk(t, tc.outputs['Object'], vr.inputs['Vector'])
    dots = N(t, 'ShaderNodeMix', data_type='RGBA'); Lk(t, bl.outputs['Result'], dots.inputs['A']); dots.inputs['B'].default_value = (*hexc('#6d4a14'), 1)
    Lk(t, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', 0.12, vr.outputs['Distance'], True), 6.0, True), dots.inputs['Factor'])
    Lk(t, dots.outputs['Result'], b.inputs['Base Color'])
    h = MA(t, 'MULTIPLY', nz.outputs['Fac'], 0.4); bp = N(t, 'ShaderNodeBump', Strength=0.4, Distance=0.1); Lk(t, h, bp.inputs['Height']); Lk(t, bp.outputs['Normal'], b.inputs['Normal'])
    pear.data.materials.append(m)
    stem = lathe([(0.0, 0.0), (0.22, 0.0), (0.17, 1.2), (0.13, 2.2), (0.0, 2.25)], (0, 0, 0), P('stem', hexc('#4a2f14'), 0.7), 24, 'Stem')
    for v in stem.data.vertices: v.co.x += 0.5 * (v.co.z / 2.25) ** 2; v.co.z += 10.1
    return [pear, stem]

def good_candle():
    prof = [(0, 0.0), (3.35, 0.0)] + arc(3.35, 0.2, 0.2, -90, 0, 3)[1:] + [(3.55, 11.6)] + arc(3.35, 11.6, 0.2, 0, 90, 3)[1:] + [(3.0, 12.0), (2.0, 11.2), (0.8, 10.6), (0, 10.55)]
    o = lathe(prof, (0, 0, 0), None, 128, 'Candle')
    for v in o.data.vertices:
        x, y, z = v.co; th = math.atan2(y, x); r = math.hypot(x, y)
        if z > 10.4: v.co.z = z - (0.7 * (0.5 + 0.5 * math.cos(th - 2.4)) ** 2) * min(1, (z - 10.4) / 1.2) * (r / 3.5)
        g = math.exp(-((th - 0.5) / 0.16) ** 2) * math.exp(-((z - 9.6) / 2.6) ** 2); rr = r + 0.22 * g * (1 if r > 3 else 0); v.co.x = rr * math.cos(th) if r > 0 else x; v.co.y = rr * math.sin(th) if r > 0 else y
    m = P('wax', hexc('#2f4bb7'), 0.3, 0, 0.5, coat=0.35, coat_rough=0.08, sss=0.6, sss_rad=(0.2, 0.35, 1.0), sss_scale=0.7); t = m.node_tree; b = BSDF(m); tc = N(t, 'ShaderNodeTexCoord'); sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs['Vector'])
    nz = N(t, 'ShaderNodeTexNoise', Scale=0.5, Detail=3); Lk(t, tc.outputs['Object'], nz.inputs['Vector'])
    Lk(t, cramp(t, MA(t, 'ADD', MA(t, 'DIVIDE', sp.outputs['Z'], 15.0, True), MA(t, 'MULTIPLY', nz.outputs['Fac'], 0.35)), [(0.0, hexc('#1a2f8a')), (0.5, hexc('#2f4bb7')), (1.0, hexc('#5a82f0'))]), b.inputs['Base Color'])
    h = MA(t, 'MULTIPLY', nz.outputs['Fac'], 0.3); bp = N(t, 'ShaderNodeBump', Strength=0.25, Distance=0.1); Lk(t, h, bp.inputs['Height']); Lk(t, bp.outputs['Normal'], b.inputs['Normal'])
    o.data.materials.append(m)
    wick = lathe([(0, 0.0), (0.12, 0.0), (0.1, 1.3), (0.0, 1.35)], (0, 0, 10.4), P('wick', (0.02, 0.02, 0.02), 0.8), 16, 'Wick')
    for v in wick.data.vertices: v.co.x += 0.35 * (v.co.z / 1.35) ** 2 * 0.6
    return [o, wick]

def cramp_n(t, nz, a, b):
    n = N(t, 'ShaderNodeMapRange'); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b; n.clamp = True; Lk(t, nz.outputs['Fac'], n.inputs['Value']); return n.outputs['Result']

GOODS = {'lemon': good_lemon, 'loaf': good_loaf, 'jar': good_jar, 'pear': good_pear, 'candle': good_candle}
def do_good(name, gain):
    fr = Frame((0, 0, (6.5 * PPU) / (CE * PPU)), 20 * PPU, 20 * PPU, PPU)
    s = start(fr, 120, 'AgX', 0, gain); objs = GOODS[name](); p = shot('good-' + name, fr); emit(p, 'good-' + name, fr, 86)
    fs = Frame((10, 0, 0), 340, 160, PPS)
    s = start(fs, 64, 'Standard', 0, gain, shadow=True); objs = GOODS[name]()
    for o in objs: o.visible_camera = False
    p = shot('shade-' + name, fs); emit(p, 'shade-' + name, fs, 80, shadow=True)

def do_calib():
    """Brightest part of the white enamel must come out near 0.95, so the multiplication with any colour keeps its top."""
    g = gain_now()
    for i in range(3):
        fr = body_frame(); s = start(fr, 16, 'Standard', 0, g); M = materials(); G = build_scale(M)
        for r in ('fixed', 'face'): state(G[r], 'hold')
        for r in ('glass', 'pan', 'blade', 'hub'): state(G[r], 'hide')
        setmat(G['enamel'][0], M['white']); s.render.resolution_percentage = 25; p = os.path.join(TMP, 'calib.png'); save(p)
        mx = float(subprocess.run(['magick', p, '-background', 'black', '-alpha', 'remove', '-colorspace', 'Gray', '-blur', '0x2', '-format', '%[fx:maxima]', 'info:'], capture_output=True, text=True).stdout)
        lin = lambda c: ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92
        tick('calib gain %.3f -> max %.3f' % (g, mx)); json.dump({'gain': g}, open(GAINF, 'w'))
        if abs(mx - 0.95) < 0.03: break
        g = g * lin(0.95) / max(lin(mx), 1e-4)
    json.dump({'gain': g}, open(GAINF, 'w'))

# ---------------------------------------------------------------- the counter everything stands on
def do_counter(gain):
    """The same all along its length, so only its profile is kept: three strips of a few pixels, stretched to any width."""
    import numpy as np
    fr = Frame((0, 0, -11 / CE), 64, 36 * PPU, PPU); s = start(fr, 128, 'Standard', 0, gain)
    top = P('top', (0.78, 0.78, 0.78), 0.42, 0, 0.5, coat=0.5, coat_rough=0.16); trim = P('trim', (0.86, 0.87, 0.89), 0.17, 1.0); front = P('front', (0.42, 0.42, 0.42), 0.32, 0, 0.5, coat=1.0, coat_rough=0.06)
    a = prism_x([(-16.0, 0), (14.0, 0), (14.0, -1.4), (-16.0, -1.4)], -260, 260, 'Top'); setmat(a, top); finish(a, 0.18, 4, 40, 30)
    pts = [(-15.4, 0.16), (-16.1, 0.16)]
    for z in (-0.42, -1.5, -2.58): pts += arc(-16.1, z, 0.5, 90, 270, 14)
    b = prism_x(pts + [(-15.4, -3.14)], -260, 260, 'Trim'); setmat(b, trim); finish(b, 0, 1, 25)
    c = prism_x([(-15.75, -2.9), (-15.75, -60), (-13.5, -60), (-13.5, -2.9)], -260, 260, 'Front'); setmat(c, front); finish(c, 0.05, 2)
    p = shot('counter', fr); im = bpy.data.images.load(p); h, w = im.size[1], im.size[0]; px = np.array(im.pixels[:], dtype=np.float64).reshape(h, w, 4)[::-1]
    col = px[:, int(w * .3):int(w * .7), :].mean(axis=1); al = col[:, 3:4]; rgb = np.where(al > 0.01, col[:, :3] / np.maximum(al, 0.01), 0); row = lambda v: int(round((fr.vc + h / PPU / 2 - v) * PPU * h / (36 * PPU)))
    edge = {'top': (14 * SE, -16.0 * SE + 0.16 * CE), 'trim': (-16.0 * SE + 0.16 * CE, -15.95 * SE - 3.1 * CE), 'front': (-15.95 * SE - 3.1 * CE, -27.0)}
    for name, (v0, v1) in edge.items():
        s0 = rgb[row(v0) + 1:row(v1)]; lum = s0.mean(axis=1)
        if name == 'top':   # the few pixels across leave grain between the rows: smooth it, but keep the two edges sharp
            k = np.exp(-0.5 * (np.arange(-18, 19) / 6.0) ** 2); k /= k.sum(); pad = np.pad(s0, ((18, 18), (0, 0)), 'edge'); sm = np.stack([np.convolve(pad[:, c], k, 'valid') for c in range(3)], 1)
            keep = np.ones(len(s0)); keep[6:-7] = 0; out = np.where(keep[:, None] > 0, s0, sm); out = 0.32 + 0.66 * np.clip(out / max(1e-3, np.percentile(lum, 90)), 0, 1)
        elif name == 'front':
            flat = np.median(lum); k = np.where(lum < flat, 0.5 * lum / flat, 0.5 + 0.5 * (lum - flat) / (1 - flat)); out = np.repeat(k[:, None], 3, 1)
        else: out = np.clip((s0 - 0.09) * 2.7, 0, 1)
        out = np.clip(out, 0, 1); n = out.shape[0]; g = bpy.data.images.new(name, 4, n, alpha=False); g.colorspace_settings.name = 'Non-Color'
        full = np.ones((n, 4, 4)); full[:, :, :3] = out[:, None, :]; g.pixels = full[::-1].reshape(-1).tolist(); q = os.path.join(TMP, 'counter-%s.png' % name); g.filepath_raw = q; g.file_format = 'PNG'; g.save()
        dst = os.path.join(OUT, 'counter-%s.webp' % name); subprocess.run(['cwebp', '-lossless', '-quiet', q, '-o', dst], check=True)
        print('MATTER counter', name, 'v', round(v0, 2), round(v1, 2), 'rows', n, 'bytes', os.path.getsize(dst), 'light', [round(float(x), 2) for x in out[:: max(1, n // 12), 1]], flush=True)

if 'calib' in WHAT: do_calib()
G0 = gain_now()
if 'body' in WHAT: do_body(G0)
if 'pan' in WHAT: do_pan(G0)
if 'counter' in WHAT: do_counter(G0)
if 'needle' in WHAT: do_needle(G0)
if 'goods' in WHAT:
    for n in GOODS: do_good(n, G0)
for w in WHAT:
    if w.startswith('good=') or (w in GOODS): do_good(w.split('=')[-1], G0)
