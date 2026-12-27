# Plan chest: every steel piece of the chest, rendered flat and dead straight with one lamp at the top left, so that the lacquer can be any colour.
# node scripts/blend.mjs studio/parts/plan-chest.py <plate|body|tray|metal|pack> [quick]      (ship = pack + webp)
# Units: 1 unit = 1 design pixel. Blender axes: x right, y into the chest (back), z up. Camera views: front (looks +y), top (looks -z), side walls.
# Lacquer pieces come as TWO grey pictures: shade (diffuse light only, divided by the light on a flat front face, stored / 2) and gloss (reflections only, added on top).
# The pale inside is the same kind of grey picture; the metal (handle, label frame) is a picture with alpha. CPU, one render job at a time.
import sys, os, math, json, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import numpy as np

PAR = dict(a.split('=') for a in ARGS if '=' in a)
WHAT = [a for a in ARGS if a != 'quick' and '=' not in a] or ['plate']
QUICK = 'quick' in ARGS
TMP = os.path.join(ROOT, '.cache/studio/plan-chest'); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(ROOT, 'public/assets/parts/plan-chest'); os.makedirs(OUT, exist_ok=True)
SS = 1.0 if QUICK else float(PAR.get('ss', 2.0))          # pixels per unit for fine pieces
SAMP = 24 if QUICK else int(PAR.get('samples', 64))
T0 = time.time()
def tick(m): print('MATTER t', m, round(time.time() - T0, 1), flush=True)

SM = 2.0          # shade is stored divided by this
PW, PH, PT = 1056, 72, 14      # drawer front plate: width, height, thickness
CWID, CDEP, TOPT = 1100, 560, 24
BOXD, WALLH, WALLT = 500, 54, 8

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
def ramp(t, fac, stops):
    n = t.nodes.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
    e[0].position = stops[0][0]; e[0].color = (*stops[0][1], 1); e[1].position = stops[-1][0]; e[1].color = (*stops[-1][1], 1)
    for p, c in stops[1:-1]: x = e.new(p); x.color = (*c, 1)
    Lk(t, fac, n.inputs['Fac']); return n.outputs['Color']
def setin(b, name, v):
    for k in ([name] if isinstance(name, str) else name):
        if k in b.inputs: b.inputs[k].default_value = v; return

def scene(w, h, samples, transparent=True):
    s = fresh(w, h, samples, transparent)
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'NONE'
    for d in pr.devices: d.use = False
    s.cycles.device = 'CPU'; s.render.threads_mode = 'FIXED'; s.render.threads = int(PAR.get('threads', 5))
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'
    s.render.image_settings.color_depth = '16'; s.render.image_settings.color_mode = 'RGBA'
    s.cycles.max_bounces = 4; s.cycles.sample_clamp_indirect = 3.0; s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = 0.01
    return s

def view(kind, cx, cy, cz, width, height):
    """Orthographic camera. kind: front (looks +y), top (looks -z), left (looks -x, from the right), right (looks +x), back (looks -y)."""
    at = {'front': (cx, cy - 3000, cz), 'top': (cx, cy, cz + 3000), 'left': (cx + 3000, cy, cz), 'right': (cx - 3000, cy, cz), 'back': (cx, cy + 3000, cz)}[kind]
    o = camera(at, (cx, cy, cz), ortho=width); o.data.clip_start = 10; o.data.clip_end = 10000; o.data.sensor_fit = 'HORIZONTAL'
    return o

def lamp(sky=0.5, sun_strength=5.0):
    """One lamp, top left and a little in front (it comes from -x, -y and above), plus an even sky. Same rig for every piece, so pieces agree."""
    w = bpy.context.scene.world; t = w.node_tree; bg = t.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = sky
    l = bpy.data.lights.new('Lamp', 'SUN'); l.energy = sun_strength; l.angle = math.radians(5); l.color = (1, 1, 1)
    o = bpy.data.objects.new('Lamp', l); bpy.context.collection.objects.link(o)
    d = (-0.55, -0.40, 0.73); o.location = (-1000, -1000, 1000); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim((d[0] * 1000, d[1] * 1000, d[2] * 1000), (0, 0, 0))

def env_gloss(strength=1.0):
    """What the paint mirrors: bright up high and to the left, dim in front, dark low and to the right. (Object coordinates in a world shader are the direction.)"""
    w = bpy.context.scene.world; t = w.node_tree
    for n in list(t.nodes):
        if n.type != 'OUTPUT_WORLD': t.nodes.remove(n)
    tc = N(t, 'ShaderNodeTexCoord'); sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs[0])
    f = MA(t, 'ADD', MA(t, 'MULTIPLY', sp.outputs[0], -0.6), MA(t, 'ADD', MA(t, 'MULTIPLY', sp.outputs[2], 0.8), MA(t, 'MULTIPLY', sp.outputs[1], -0.15)))
    f = MA(t, 'ADD', MA(t, 'MULTIPLY', f, 0.5), 0.5, clamp=True)
    col = ramp(t, f, [(0, (0.02, 0.022, 0.025)), (0.35, (0.10, 0.105, 0.11)), (0.55, (0.34, 0.35, 0.36)), (0.75, (0.9, 0.9, 0.9)), (1, (1.6, 1.6, 1.55))])
    bg = N(t, 'ShaderNodeBackground'); bg.inputs['Strength'].default_value = strength; Lk(t, col, bg.inputs['Color'])
    out = [n for n in t.nodes if n.type == 'OUTPUT_WORLD'][0]; Lk(t, bg.outputs[0], out.inputs[0])

def to_img(name, arr, ch=1):
    h, w = arr.shape[:2]; img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=True)
    rgba = np.ones((h, w, 4), np.float32)
    rgba[..., 0] = arr; rgba[..., 1] = arr; rgba[..., 2] = arr
    img.pixels.foreach_set(rgba.ravel()); img.colorspace_settings.name = 'Non-Color'; return img

def field_obj(name, X, Y, Z):
    ny, nx = X.shape
    verts = np.stack([X, Y, Z], axis=-1).reshape(-1, 3).astype(np.float32)
    ii = (np.arange(ny - 1)[:, None] * nx + np.arange(nx - 1)[None, :]).ravel()
    faces = np.stack([ii, ii + 1, ii + nx + 1, ii + nx], axis=1).astype(np.int32)
    me = bpy.data.meshes.new(name); me.vertices.add(len(verts)); me.vertices.foreach_set('co', verts.ravel())
    me.loops.add(len(faces) * 4); me.polygons.add(len(faces))
    me.loops.foreach_set('vertex_index', faces.ravel()); me.polygons.foreach_set('loop_start', np.arange(len(faces), dtype=np.int32) * 4); me.polygons.foreach_set('loop_total', np.full(len(faces), 4, np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(len(faces), np.bool_)); me.update(); me.validate()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o

def grid(u0, u1, v0, v1, res):
    nu, nv = int(round((u1 - u0) * res)) + 1, int(round((v1 - v0) * res)) + 1
    u = np.linspace(u0, u1, nu, dtype=np.float32); v = np.linspace(v0, v1, nv, dtype=np.float32)
    return np.meshgrid(u, v)          # U[j,i], V[j,i]

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def sd_round(U, V, cx, cz, hw, hh, r):
    qx = np.abs(U - cx) - (hw - r); qz = np.abs(V - cz) - (hh - r)
    return np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qz, 0) ** 2) + np.minimum(np.maximum(qx, qz), 0) - r
def edge_drop(d, bw):
    """0 on the flat, up to bw at the very edge, round like a quarter circle."""
    dd = np.clip(d, 0, bw); return bw - np.sqrt(np.maximum(bw * bw - (bw - dd) ** 2, 0))

def paint(kind, bump=0.025, scale=1.1):
    """kind: shade (light on grey paint, no shine) | gloss (black paint with a clear coat that mirrors the room)."""
    m = bpy.data.materials.new('Lacquer-' + kind); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    tc = N(t, 'ShaderNodeTexCoord'); nz = N(t, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale * 6; nz.inputs['Detail'].default_value = 4; Lk(t, tc.outputs['Object'], nz.inputs['Vector'])
    nz2 = N(t, 'ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = scale * 0.5; nz2.inputs['Detail'].default_value = 2; Lk(t, tc.outputs['Object'], nz2.inputs['Vector'])
    bm = N(t, 'ShaderNodeBump'); bm.inputs['Strength'].default_value = bump * 8; bm.inputs['Distance'].default_value = 0.05; Lk(t, MA(t, 'ADD', nz.outputs['Fac'], MA(t, 'MULTIPLY', nz2.outputs['Fac'], 0.6)), bm.inputs['Height'])
    Lk(t, bm.outputs['Normal'], b.inputs['Normal'])
    if kind == 'shade':
        b.inputs['Base Color'].default_value = (0.5, 0.5, 0.5, 1); b.inputs['Roughness'].default_value = 0.9; setin(b, ['Specular IOR Level'], 0.0); setin(b, ['Coat Weight'], 0.0)
    else:
        b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Roughness'].default_value = 0.3; setin(b, ['Specular IOR Level'], 0.0); setin(b, ['Coat Weight'], 1.0); setin(b, ['Coat Roughness'], 0.07); setin(b, ['Coat IOR'], 1.5)
    return m

def paint_mask(kind, mask_img=None):
    return paint(kind)

def metal(name, base=(0.8, 0.8, 0.8), rough=0.26):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Metallic'].default_value = 1.0; b.inputs['Roughness'].default_value = rough
    return m

def cut_alpha(mat, o, mask_arr):
    """Makes the material see-through where the mask is 0. The mask lives on the vertices of the field object (one value per grid point)."""
    t = mat.node_tree; out = [n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'][0]; b = t.nodes['Principled BSDF']
    at = o.data.color_attributes.new('m', 'FLOAT_COLOR', 'POINT'); v = np.ones((mask_arr.size, 4), np.float32); v[:, :3] = mask_arr.reshape(-1, 1); at.data.foreach_set('color', v.ravel())
    vc = N(t, 'ShaderNodeVertexColor'); vc.layer_name = 'm'
    tr = N(t, 'ShaderNodeBsdfTransparent'); mx = N(t, 'ShaderNodeMixShader'); sp = N(t, 'ShaderNodeSeparateColor'); Lk(t, vc.outputs['Color'], sp.inputs[0])
    Lk(t, sp.outputs[0], mx.inputs['Fac']); Lk(t, tr.outputs[0], mx.inputs[1]); Lk(t, b.outputs[0], mx.inputs[2]); Lk(t, mx.outputs[0], out.inputs['Surface'])

def uv_for(o, nx, ny):
    me = o.data; uv = me.uv_layers.new(name='UV'); loops = me.loops
    idx = np.array([l.vertex_index for l in loops], np.int32)
    ix = idx % nx; iy = idx // nx
    uv.data.foreach_set('uv', np.stack([ix / (nx - 1), iy / (ny - 1)], axis=1).ravel().astype(np.float32))

def read(path):
    img = bpy.data.images.load(path); img.colorspace_settings.name = 'Non-Color'; w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1].copy(); bpy.data.images.remove(img); return a
def dec(e): return np.where(e <= 0.04045, e / 12.92, ((e + 0.055) / 1.055) ** 2.4)
def enc(l):
    l = np.clip(l, 0, 1); return np.where(l <= 0.0031308, l * 12.92, 1.055 * l ** (1 / 2.4) - 0.055)
def save_piece(name, arr):
    np.save(os.path.join(TMP, name + '.npy'), arr.astype(np.float32)); print('MATTER piece', name, arr.shape, flush=True)

NORM_FILE = os.path.join(TMP, 'norm.json')
def norm():
    return json.load(open(NORM_FILE)) if os.path.exists(NORM_FILE) else {'front': 0.45}

# ---------------------------------------------------------------- one lacquered piece: render shade + gloss, store both
def lacquer(name, build, cam_kind, centre, units_w, units_h, res, store_norm=False, extra=None):
    """build(mat) must add the geometry with that material. Renders shade, then gloss, saves two arrays."""
    W, H = int(round(units_w * res)), int(round(units_h * res))
    out = {}
    for kind in ('shade', 'gloss'):
        s = scene(W, H, SAMP if kind == 'shade' else SAMP)
        if kind == 'shade': lamp()
        else: env_gloss(1.0)
        s.cycles.use_denoising = True
        build(paint(kind))
        view(cam_kind, *centre, units_w, units_h)
        if extra: extra()
        p = os.path.join(TMP, f'{name}-{kind}.png'); save(p); a = read(p)
        lin = dec(a[..., :3]).mean(axis=2); out[kind] = (lin, a[..., 3]); tick(f'{name} {kind}')
    return out

def finish_lacquer(name, out, scale):
    sh = out['shade'][0] / scale / SM; gl = out['gloss'][0]
    rng = np.random.RandomState(7); dith = (rng.rand(*sh.shape) + rng.rand(*sh.shape) - 1)[..., ] * (0.8 / 255)
    save_piece(name + '-s', np.clip(enc(sh) + dith, 0, 1)); save_piece(name + '-g', np.clip(enc(gl) + dith, 0, 1))

# ---------------------------------------------------------------- the pieces
def do_plate():
    res = SS; U, V = grid(-PW / 2, PW / 2, -PH / 2, PH / 2, res)
    dE = np.minimum(np.minimum(U + PW / 2, PW / 2 - U), np.minimum(V + PH / 2, PH / 2 - V))
    Hf = PT - edge_drop(dE, 2.6)
    for cx in (-330, 330):                                  # pressed recess for each cup handle
        sd = sd_round(U, V, cx, -3, 71, 21, 13)
        Hf -= 7.5 * sstep(0.5, -3.4, sd) * (1 - 0.12 * sstep(-4, -16, sd))
    # a quiet pressed pad where the label frame sits
    sd = sd_round(U, V, 0, 0, 84, 28, 6); Hf -= 1.1 * sstep(0.4, -1.6, sd)
    def build(mat):
        o = field_obj('Plate', U, -Hf, V); o.data.materials.append(mat)
    out = lacquer('plate', build, 'front', (0, 0, 0), PW, PH, res, store_norm=True)
    m = out['shade'][0]; core = m[int(PH * res * 0.2):int(PH * res * 0.8), int(PW * res * 0.29):int(PW * res * 0.38)]
    flat = float(np.median(core)); json.dump({'front': flat}, open(NORM_FILE, 'w')); print('MATTER flat front light', flat, flush=True)
    # hands polish the paint round the handles a little: brighter shoulders, nothing else
    yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]]; ux = (xx / res) - PW / 2; vz = (yy / res) - PH / 2
    halo = np.zeros_like(m)
    for cx in (-330, 330): halo = np.maximum(halo, np.exp(-np.maximum(sd_round(ux, -vz, cx, -3, 71, 21, 13), 0) ** 2 / 90.0))
    out['gloss'] = (out['gloss'][0] * (1 + 0.55 * halo) + 0.012 * halo, out['gloss'][1])
    out['shade'] = (out['shade'][0] * (1 + 0.05 * halo), out['shade'][1])
    finish_lacquer('plate', out, flat)

def do_body():
    F = norm()['front']
    # --- the front face of the top slab (a lip), 1100 x 24, seen straight on
    res = SS; U, V = grid(-CWID / 2, CWID / 2, 0, TOPT, res)
    dE = np.minimum(np.minimum(U + CWID / 2, CWID / 2 - U), np.minimum(V, TOPT - V)); Hf = 8 - edge_drop(dE, 3.2)
    def b1(mat): o = field_obj('Lip', U, -Hf, V); o.data.materials.append(mat)
    finish_lacquer('lip', lacquer('lip', b1, 'front', (0, 0, TOPT / 2), CWID, TOPT, res), F)
    # --- the plinth: set back, 1100 x 46, in the shade of the body that overhangs it
    U, V = grid(-CWID / 2 + 14, CWID / 2 - 14, 0, 46, res); dE = np.minimum(np.minimum(U + CWID / 2 - 14, CWID / 2 - 14 - U), np.minimum(V, 46 - V)); Hf = -10 + 6 - edge_drop(dE, 2.4)
    def b2(mat):
        o = field_obj('Plinth', U, -Hf, V); o.data.materials.append(mat)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -10, 46 + 40)); ov = bpy.context.object; ov.scale = (3000, 28, 80); ov.visible_camera = False
    finish_lacquer('plinth', lacquer('plinth', b2, 'front', (0, 0, 23), CWID - 28, 46, res), F)
    # --- the front edge of the side panel, 22 wide, long (stretched over any height)
    U, V = grid(-11, 11, 0, 160, res); dE = np.minimum(U + 11, 11 - U); Hf = 8 - edge_drop(dE, 3.0) - 1.2 * sstep(1.5, 0.0, np.abs(np.abs(U) - 5.2) - 0.6)
    def b3(mat): o = field_obj('Side', U, -Hf, V); o.data.materials.append(mat)
    finish_lacquer('side', lacquer('side', b3, 'front', (0, 0, 80), 22, 160, res), F)
    # --- the top of the plate, seen from above (the folded rim): 1056 x 14, front edge toward the bottom of the picture
    U, V = grid(-PW / 2, PW / 2, -PT, 0, res); dE = np.minimum(np.minimum(U + PW / 2, PW / 2 - U), np.minimum(V + PT, -V)); dF = V + PT
    Hf = 0 - edge_drop(dF, 3.4) - edge_drop(np.minimum(U + PW / 2, PW / 2 - U), 2.6) - edge_drop(-V, 0.8)
    def b4(mat): o = field_obj('PlateTop', U, V, Hf); o.data.materials.append(mat)
    finish_lacquer('edge', lacquer('edge', b4, 'top', (0, -PT / 2, 0), PW, PT, res), F)
    # --- the top slab seen from above: 1100 x 566 (it overhangs the front by 6), a pressed bead round the field
    r2 = 1.0; U, V = grid(-CWID / 2, CWID / 2, -6, CDEP, r2); dE = np.minimum(np.minimum(U + CWID / 2, CWID / 2 - U), np.minimum(V + 6, CDEP - V))
    Hf = 0 - edge_drop(dE, 3.4)
    sdb = sd_round(U, V, 0, (CDEP - 6) / 2, CWID / 2 - 30, (CDEP + 6) / 2 - 30, 10); Hf += 1.1 * np.exp(-((np.abs(sdb) - 1.0) / 1.3) ** 2) - 0.0
    def b5(mat): o = field_obj('Top', U, V, Hf); o.data.materials.append(mat)
    finish_lacquer('top', lacquer('top', b5, 'top', (0, (CDEP - 6) / 2, 0), CWID, CDEP + 6, r2), F)

def tray_scene(kind):
    """The drawer's inside as a free standing tray: floor, two side walls, back wall, the plate. Pale paint (grey 0.5 here, any colour later)."""
    mat = paint(kind, bump=0.012, scale=0.8)
    def box(name, cx, cy, cz, sx, sy, sz, bev=2.4, visible=True):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, cz)); o = bpy.context.object; o.name = name; o.scale = (sx, sy, sz); bpy.ops.object.transform_apply(scale=True)
        b = o.modifiers.new('B', 'BEVEL'); b.width = bev; b.segments = 4; b.limit_method = 'ANGLE'; bpy.ops.object.shade_smooth(); o.data.materials.append(mat); o.visible_camera = visible; return o
    top = WALLH
    walls = {
        'floor': box('Floor', 0, BOXD / 2, -1.5, PW - 2, BOXD + 0.0, 3.0, 0.6),
        'L': box('WallL', -PW / 2 + WALLT / 2, BOXD / 2, (top - 2) / 2, WALLT, BOXD, top + 2, 2.6),
        'R': box('WallR', PW / 2 - WALLT / 2, BOXD / 2, (top - 2) / 2, WALLT, BOXD, top + 2, 2.6),
        'B': box('WallB', 0, BOXD + WALLT / 2, (top - 2) / 2, PW, WALLT, top + 2, 2.6),
        'P': box('PlateIn', 0, -PT / 2, 26, PW, PT, PH, 2.4)}   # the plate stands from z=-10 to z=62
    return walls

def do_tray():
    F = norm()['front']; res = 1.5
    for kind in ('shade',):
        pass
    # top view: floor, rims, back rim and the plate's top in one picture (x -528..528, y -14..508)
    def one(name, cam, cx, cy, cz, w, h, res, hide, flipx=False, ortho_w=None):
        W, H = int(round(w * res)), int(round(h * res)); s = scene(W, H, SAMP); lamp(); s.cycles.use_denoising = True
        ws = tray_scene('shade')
        for k in hide: ws[k].visible_camera = False
        view(cam, cx, cy, cz, w, h)
        p = os.path.join(TMP, name + '.png'); save(p); a = read(p); lin = dec(a[..., :3]).mean(axis=2) / F / SM
        lin = lin[:, ::-1] if flipx else lin
        rng = np.random.RandomState(3); d = (rng.rand(*lin.shape) + rng.rand(*lin.shape) - 1) * (0.8 / 255)
        save_piece(name, np.clip(enc(lin) + d, 0, 1)); tick(name)
        return lin
    top = one('tray-top', 'top', 0, (BOXD + WALLT - PT) / 2, 0, PW, BOXD + WALLT + PT, res, [])
    core = top[int((BOXD + WALLT - 360) * res):int((BOXD + WALLT - 160) * res), int(228 * res):int(828 * res)]
    flatfloor = float(np.median(core)); json.dump({'front': F, 'floor': flatfloor}, open(NORM_FILE, 'w')); print('MATTER flat floor (stored units, x2)', flatfloor, flush=True)
    r2 = 2.0
    one('wall-l', 'left', -PW / 2 + WALLT, BOXD / 2, (WALLH - 2) / 2, BOXD, WALLH + 2, r2, ['R'])                    # image x runs front to back
    one('wall-r', 'right', PW / 2 - WALLT, BOXD / 2, (WALLH - 2) / 2, BOXD, WALLH + 2, r2, ['L'])                  # image x runs back to front
    one('wall-b', 'front', 0, BOXD, (WALLH - 2) / 2, PW - 2 * WALLT, WALLH + 2, r2, ['P'])
    one('plate-in', 'back', 0, -PT, 26, PW - 2 * WALLT, PH, r2, ['B'], flipx=True)                                     # flipped so that x runs left to right

def do_metal():
    res = 3.0
    F = norm()['front']
    # --- cup handle 124 x 30 (stainless): raised rim, scooped bowl
    HW, HH = 62, 15; U, V = grid(-HW - 2, HW + 2, -HH - 2, HH + 2, res); sd = sd_round(U, V, 0, 0, HW, HH, 11)
    h = 2.0 * (sd < 0) + 9 * np.exp(-((sd + 2.2) / 2.0) ** 2) * (sd < 0.3) - 6.5 * sstep(-3.5, -9.5, sd) * (sd < 0)
    alpha = sstep(0.35, -0.35, sd)
    s = scene(int((2 * HW + 4) * res), int((2 * HH + 4) * res), SAMP); env_gloss(1.15)
    l = bpy.data.lights.new('Lamp', 'SUN'); l.energy = 2.4; l.angle = math.radians(6); lo = bpy.data.objects.new('Lamp', l); bpy.context.collection.objects.link(lo); lo.rotation_mode = 'QUATERNION'; lo.rotation_quaternion = aim((-550, -400, 730), (0, 0, 0))
    m = metal('Stainless', (0.72, 0.73, 0.74), 0.24)
    o = field_obj('Handle', U, -h, V); cut_alpha(m, o, alpha); o.data.materials.append(m)
    view('front', 0, 0, 0, 2 * HW + 4, 2 * HH + 4); p = os.path.join(TMP, 'handle.png'); save(p); a = read(p)
    save_piece('handle', np.concatenate([a[..., :3], a[..., 3:4]], axis=2)); tick('handle')
    # --- label frame 160 x 48 (grey metal, tinted brass or steel when it is used)
    FW, FH = 80, 24; U, V = grid(-FW - 2, FW + 2, -FH - 2, FH + 2, res); so = sd_round(U, V, 0, 0, FW, FH, 5); si = sd_round(U, V, 0, 0, FW - 6.4, FH - 6.4, 2.0)
    h = 4.6 * sstep(0.2, -2.4, so) - 2.6 * sstep(2.8, 0.0, si)
    h = np.where(si > 0, h, 0.6)
    for sx in (-1, 1):
        for sz in (-1, 1): h = h + 1.6 * np.exp(-(((U - sx * (FW - 3.2)) ** 2 + (V - sz * (FH - 3.2)) ** 2) / 1.3))
    alpha = np.minimum(sstep(0.35, -0.35, so), sstep(-0.35, 0.35, si))
    s = scene(int((2 * FW + 4) * res), int((2 * FH + 4) * res), SAMP); env_gloss(1.15)
    l = bpy.data.lights.new('Lamp', 'SUN'); l.energy = 2.4; l.angle = math.radians(6); lo = bpy.data.objects.new('Lamp', l); bpy.context.collection.objects.link(lo); lo.rotation_mode = 'QUATERNION'; lo.rotation_quaternion = aim((-550, -400, 730), (0, 0, 0))
    m = metal('FrameMetal', (0.82, 0.82, 0.82), 0.22)
    o = field_obj('Frame', U, -h, V); cut_alpha(m, o, alpha); o.data.materials.append(m)
    view('front', 0, 0, 0, 2 * FW + 4, 2 * FH + 4); p = os.path.join(TMP, 'frame.png'); save(p); a = read(p)
    save_piece('frame', np.concatenate([a[..., :3], a[..., 3:4]], axis=2)); tick('frame')

# ---------------------------------------------------------------- pack everything into atlases with room round every piece
def pack():
    def ld(n): return np.load(os.path.join(TMP, n + '.npy'))
    def atlas(pieces, width, name, rgba=False, pad=40):
        width = max(a.shape[1] for n, a in pieces) + 2 * pad
        # shelf packing, one piece per shelf row (they are all long), pieces keep `pad` pixels of their own edge colour round them
        y = pad; rects = {}; H = pad
        for n, a in pieces: H += a.shape[0] + 2 * pad
        im = np.zeros((H, width, 4 if rgba else 1), np.float32)
        for n, a in pieces:
            h, w = a.shape[:2]; arr = a if rgba else a[..., None]
            if not rgba and arr.shape[-1] != 1: arr = arr[..., :1]
            full = np.pad(arr, ((pad, pad), (pad, pad), (0, 0)), mode='edge')
            if rgba: full[:pad] *= 0; full[-pad:] *= 0; full[:, :pad] *= 0; full[:, -pad:] *= 0
            im[y - pad:y + h + pad, 0:w + 2 * pad] = full[:, :min(full.shape[1], width)]
            rects[n] = [pad, y, w, h]; y += h + 2 * pad
        return im, rects, H
    res = {}
    for kind in ('s', 'g'):
        pcs = [(n, ld(f'{n}-{kind}')) for n in ('plate', 'top', 'lip', 'plinth', 'side', 'edge')]
        im, rects, H = atlas(pcs, 2200, kind); res['lacq-' + kind] = (im, rects, H)
    pcs = [(n, ld(n)) for n in ('tray-top', 'wall-l', 'wall-r', 'wall-b', 'plate-in')]
    im, rects, H = atlas(pcs, 1700, 'inside'); res['inside'] = (im, rects, H)
    pcs = [('handle', ld('handle')), ('frame', ld('frame'))]
    im, rects, H = atlas(pcs, 600, 'metal', rgba=True); res['metal'] = (im, rects, H)
    info = {}
    for key, (im, rects, H) in res.items():
        W = im.shape[1]
        if im.shape[2] == 1:
            rgb = np.repeat(im, 3, axis=2); alpha = None
        else:
            rgb = im[..., :3]; alpha = im[..., 3]
        # PNG through Blender, then cwebp
        img = bpy.data.images.new(key, W, H, alpha=True); img.colorspace_settings.name = 'Non-Color'; img.alpha_mode = 'STRAIGHT'
        rgba = np.ones((H, W, 4), np.float32); rgba[..., :3] = rgb
        if alpha is not None: rgba[..., 3] = alpha
        img.pixels.foreach_set(rgba[::-1].ravel()); p = os.path.join(TMP, key + '.png'); img.filepath_raw = p; img.file_format = 'PNG'; img.save(); bpy.data.images.remove(img)
        dst = os.path.join(OUT, key + '.webp'); cmd = ['cwebp', '-q', '86' if alpha is None else '90', '-m', '6', '-quiet', p, '-o', dst]
        if alpha is None: cmd[1:1] = ['-sharp_yuv', '-noalpha']
        else: cmd[1:1] = ['-alpha_q', '92', '-exact']
        subprocess.run(cmd, check=True); print('MATTER size', key, os.path.getsize(dst), (W, H), flush=True)
        info[key] = {'w': W, 'h': H, 'rects': rects}
    nm = json.load(open(NORM_FILE)); info['norm'] = nm; info['res'] = {'fine': SS}
    json.dump(info, open(os.path.join(TMP, 'atlas.json'), 'w')); print('MATTER atlas', json.dumps(info), flush=True)

STEPS = {'dbg': lambda: None, 'plate': do_plate, 'body': do_body, 'tray': do_tray, 'metal': do_metal, 'pack': pack}
for w in WHAT:
    if w == 'all':
        for k in ('plate', 'body', 'tray', 'metal', 'pack'): STEPS[k]()
    else: STEPS[w]()

if 'dbg' in ARGS:
    a = np.zeros((40, 60), np.float32); a[10:30, 10:50] = 1.0
    img = to_img('dbgmask', a); print('MATTER dbg pixels', sum(img.pixels[:]) / 4, img.size[:], img.is_float, flush=True)
    img.filepath_raw = os.path.join(TMP, 'dbg.png'); img.file_format = 'PNG'; img.save()
