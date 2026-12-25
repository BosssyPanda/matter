# Everything Blender makes for the motion part "hoist": a 60 kg painted steel board with two welded lugs, the bow shackle that hangs from each lug,
# a piece of real wire rope (one lay long, so it tiles) and the concrete wall behind. Everything is seen straight on, lit by one lamp at the top left.
#   node scripts/blend.mjs studio/parts/hoist.py quick plate|wall|rope|shackle     small test, .cache/studio/hoist/<name>-q.png
#   node scripts/blend.mjs studio/parts/hoist.py full  plate|wall|rope|shackle     final: PNG in .cache, WebP in public/assets/parts/hoist/
# The board is split in three layers so the page can paint it: steel (bare metal, lugs, welds, bolts), paint (light only: multiply it with any colour, alpha = where paint is)
# and gloss (the reflection, added). Sizes are in design pixels, one pixel = 0.01 Blender units.
import sys, os, subprocess; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import numpy as np

MODE = ARGS[0] if ARGS else 'quick'
WHAT = ARGS[1] if len(ARGS) > 1 else 'plate'
S = 1.0 if MODE == 'full' else 0.5
SC = 0.01
OUT = os.path.join(ROOT, '.cache/studio/hoist'); os.makedirs(OUT, exist_ok=True)
PUB = os.path.join(ROOT, 'public/assets/parts/hoist'); os.makedirs(PUB, exist_ok=True)

# ------------------------------------------------------------------ numpy helpers
def vnoise(ny, nx, cy, cx, seed):
    r = np.random.default_rng(seed); gh, gw = int(ny / cy) + 3, int(nx / cx) + 3; g = r.random((gh, gw)).astype(np.float32)
    ys = np.arange(ny) / cy; xs = np.arange(nx) / cx; y0 = ys.astype(int); x0 = xs.astype(int)
    fy = ys - y0; fx = xs - x0; fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
    return ((a * (1 - fx)[None, :] + b * fx[None, :]) * (1 - fy)[:, None] + (c * (1 - fx)[None, :] + d * fx[None, :]) * fy[:, None]).astype(np.float32)

def fbm(ny, nx, cell, seed, octaves=4, aniso=1.0):
    t = 0; a = 1; tot = 0
    for i in range(octaves):
        t = t + a * vnoise(ny, nx, max(1.0, cell * S / 2 ** i * aniso), max(1.0, cell * S / 2 ** i), seed + 17 * i); tot += a; a *= 0.5
    return t / tot

def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def srgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], dtype=np.float32)

def lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)

def rr(X, Y, w, h, r):
    qx = np.abs(X - w / 2) - (w / 2 - r); qy = np.abs(Y - h / 2) - (h / 2 - r)
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

def seg_dist(px, py, ax, ay, bx, by):
    pax, pay = px - ax, py - ay; bax, bay = bx - ax, by - ay
    h = np.clip((pax * bax + pay * bay) / (bax * bax + bay * bay + 1e-9), 0, 1)
    return np.hypot(pax - bax * h, pay - bay * h)

class Face:
    def __init__(self, w, h):
        self.w, self.h = w, h; self.nx, self.ny = int(w * S), int(h * S)
        self.X = (((np.arange(self.nx) + 0.5) / S)[None, :] * np.ones((self.ny, 1))).astype(np.float32)
        self.Y = (((np.arange(self.ny) + 0.5) / S)[:, None] * np.ones((1, self.nx))).astype(np.float32)
    def noise(self, cell, seed, octaves=4, aniso=1.0): return fbm(self.ny, self.nx, cell, seed, octaves, aniso)
    def stamp(self, arr, cx, cy, r, depth, power=0.7):
        x0 = int(max(0, (cx - r * 1.2) * S)); x1 = int(min(self.nx, (cx + r * 1.2) * S + 1)); y0 = int(max(0, (cy - r * 1.2) * S)); y1 = int(min(self.ny, (cy + r * 1.2) * S + 1))
        if x1 <= x0 or y1 <= y0: return
        xx = (np.arange(x0, x1) + 0.5) / S; yy = (np.arange(y0, y1) + 0.5) / S
        d = np.hypot(xx[None, :] - cx, yy[:, None] - cy) / r
        arr[y0:y1, x0:x1] -= depth * np.clip(1 - d * d, 0, 1) ** power

def box1(a, r, axis):
    r = int(max(1, r)); a = np.moveaxis(a, axis, 0)
    p = np.concatenate([np.repeat(a[:1], r + 1, 0), a, np.repeat(a[-1:], r, 0)], 0).astype(np.float64)
    c = np.cumsum(p, 0); out = (c[2 * r + 1:] - c[:-(2 * r + 1)]) / (2 * r + 1)
    return np.moveaxis(out.astype(np.float32), 0, axis)

def blur(a, r):
    r = max(1, int(round(r * S / 1.7)))
    return box1(box1(box1(box1(a, r, 0), r, 1), r, 0), r, 1)

def drip(a, length):
    out = a.copy(); k = float(np.exp(-1.0 / max(1.0, length * S)))
    for i in range(1, out.shape[0]): np.maximum(out[i], out[i - 1] * k, out=out[i])
    return out

def load(path):
    im = bpy.data.images.load(path); im.colorspace_settings.name = 'Non-Color'
    a = np.empty(len(im.pixels), dtype=np.float32); im.pixels.foreach_get(a)
    return np.flipud(a.reshape(im.size[1], im.size[0], 4))

def write(name, a, webp=True, q=84):
    ny, nx = a.shape[:2]
    a = np.clip(a, 0, 1).astype(np.float32)
    im = bpy.data.images.new('out-' + name, nx, ny, alpha=True, float_buffer=False); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'STRAIGHT'
    im.pixels.foreach_set(np.ascontiguousarray(np.flipud(a)).ravel())
    png = os.path.join(OUT, name + ('-q' if MODE != 'full' else '') + '.png')
    im.filepath_raw = png; im.file_format = 'PNG'; im.save()
    if MODE == 'full' and webp:
        subprocess.run(['/opt/homebrew/bin/cwebp', '-quiet', '-q', str(q), '-alpha_q', '92', '-m', '6', png, '-o', os.path.join(PUB, name + '.webp')], check=True)
    print('MATTER wrote', png, nx, ny)

def image(name, arr, data):
    ny, nx = arr.shape[:2]
    im = bpy.data.images.new(name, nx, ny, alpha=True, float_buffer=True, is_data=data)
    im.colorspace_settings.name = 'Non-Color' if data else 'Linear Rec.709'
    a = np.ones((ny, nx, 4), dtype=np.float32)
    if arr.ndim == 2: a[..., :3] = arr[..., None]
    else: a[..., :3] = arr if data else lin(arr)
    im.pixels.foreach_set(np.ascontiguousarray(np.flipud(a)).ravel()); im.update()
    return im

def height_mesh(name, H, w, h, vstep=1):
    Hs = H[::vstep, ::vstep]; ny, nx = Hs.shape
    xs = np.linspace(0, w, nx) * SC; ys = (h - np.linspace(0, h, ny)) * SC
    co = np.empty((ny, nx, 3), dtype=np.float32); co[..., 0] = xs[None, :]; co[..., 1] = ys[:, None]; co[..., 2] = Hs * SC
    j, i = np.meshgrid(np.arange(ny - 1), np.arange(nx - 1), indexing='ij')
    v00 = j * nx + i; quads = np.stack([v00, v00 + nx, v00 + nx + 1, v00 + 1], -1).reshape(-1, 4); nq = len(quads)
    me = bpy.data.meshes.new(name)
    me.vertices.add(ny * nx); me.vertices.foreach_set('co', co.ravel())
    me.loops.add(nq * 4); me.loops.foreach_set('vertex_index', quads.ravel())
    me.polygons.add(nq); me.polygons.foreach_set('loop_start', np.arange(nq, dtype=np.int32) * 4)
    try: me.polygons.foreach_set('loop_total', np.full(nq, 4, dtype=np.int32))
    except Exception: pass
    me.update(); me.validate()
    uv = me.uv_layers.new(name='UVMap')
    u = np.linspace(0, 1, nx)[None, :] * np.ones((ny, 1)); v = (1 - np.linspace(0, 1, ny))[:, None] * np.ones((1, nx))
    uv.data.foreach_set('uv', np.stack([u, v], -1).astype(np.float32).reshape(ny * nx, 2)[quads.ravel()].ravel())
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth()
    return o

def surface(name, albedo, rough, metal, micro, micro_dist, coat=0.0, coat_rough=0.05, spec=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; L = t.links; b = n['Principled BSDF']
    def tex(im):
        x = n.new('ShaderNodeTexImage'); x.image = im; x.interpolation = 'Linear'; x.extension = 'EXTEND'; return x
    L.new(tex(image(name + 'Col', albedo, False)).outputs['Color'], b.inputs['Base Color'])
    L.new(tex(image(name + 'Rough', rough, True)).outputs['Color'], b.inputs['Roughness'])
    L.new(tex(image(name + 'Metal', metal, True)).outputs['Color'], b.inputs['Metallic'])
    bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 1.0; bp.inputs['Distance'].default_value = micro_dist * SC
    mm = micro - micro.min(); mm = mm / max(1e-6, mm.max())
    L.new(tex(image(name + 'Micro', mm, True)).outputs['Color'], bp.inputs['Height']); L.new(bp.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = coat_rough; b.inputs['Specular IOR Level'].default_value = spec
    return m

def shoot(w, h, samples=64):
    s = fresh(int(w * S), int(h * S), samples=samples if MODE == 'full' else max(16, samples // 3), transparent=False, bounces=4)
    s.cycles.sample_clamp_indirect = 4
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'
    return s

def lamp(w, h, box=0.0, sun_strength=5.0, elevation=27, fill=0.32):
    sky((0.58, 0.70, 0.86), fill)
    sun(elevation=elevation, azimuth=135, strength=sun_strength, softness=1.3, color=(1.0, 0.95, 0.86))
    if box > 0: area((w * SC / 2 - 3.2, h * SC / 2 + 2.6, 38), (w * SC / 2, h * SC / 2, 0), size=18, watts=box, color=(1.0, 0.97, 0.92))

def shoot_height(name, macro, micro, micro_dist, albedo, rough, metal, w, h, vstep=2, coat=0.0, coat_rough=0.05, spec=0.5):
    mat = surface(name, albedo, rough, metal, micro, micro_dist, coat, coat_rough, spec)
    o = height_mesh(name, macro, w, h, vstep); o.data.materials.append(mat)
    camera((w * SC / 2, h * SC / 2, 10), (w * SC / 2, h * SC / 2, 0), ortho=max(w, h) * SC)
    path = os.path.join(OUT, name + '-render.png'); save(path)
    return load(path)

# ------------------------------------------------------------------ the board
PW, PH, HEAD, FLANGE = 2400, 1000, 170, 84
EYES = [190, PW - 190]; EYE_Y = -62

def plate_maps():
    f = Face(PW, PH + HEAD); X, Y = f.X, f.Y; PY = Y - HEAD
    rng = np.random.default_rng(5)
    din = -rr(X, PY, PW, PH, 70)
    inside = (din >= 0).astype(np.float32)
    # the two lugs: stadium plates overlapping the top edge, with a hole each
    lug_sd = np.full_like(X, 1e9); hole_sd = np.full_like(X, 1e9)
    for xl in EYES:
        lug_sd = np.minimum(lug_sd, seg_dist(X, PY, xl, EYE_Y, xl, 60) - 75)
        hole_sd = np.minimum(hole_sd, np.hypot(X - xl, PY - EYE_Y) - 30)
    lug_in = -lug_sd
    # rolled edge, flat flange, shoulder, recessed face
    d = np.maximum(din, 0)
    t = np.clip(d / 16, 0, 1); base = 11 * np.sqrt(1 - (1 - t) ** 2)
    base = base * (1 - smooth(62, 98, d)) - 1.6 * np.exp(-((d - 104) / 9) ** 2)
    wave = 6.0 * (f.noise(520, 3, 3) - 0.5) + 3.0 * (f.noise(210, 4, 3) - 0.5)
    base = (base + wave) * inside
    # lug on top of everything: flat, chamfered, with a countersunk hole
    lug = 26 * (1 - (1 - np.clip(lug_in / 10, 0, 1)) ** 2) * smooth(0, 9, hole_sd) * (lug_sd < 0)
    # fillet weld: a rippled bead 9 px outside the lug, on the plate
    bead_sd = lug_sd - 9
    ph = np.where(PY < 60, PY, 60 + 84 * np.abs(np.arctan2(PY - 60, X - 190) / 1.0)) * 0.55 + 4 * f.noise(40, 6, 2)
    bead = 8.5 * np.exp(-(bead_sd / 6.5) ** 2) * (0.62 + 0.38 * np.sin(ph)) * (PY > 3) * inside * (lug_sd > 0)
    # two bolts low on the face
    bolt_h = np.zeros_like(X); bolt_zone = np.zeros_like(X)
    for bx, by in [(130, PH - 130), (PW - 130, PH - 130)]:
        px, py = X - bx, PY - by
        hexs = np.max(np.stack([np.abs(px * math.cos(a) + py * math.sin(a)) for a in (math.radians(12 + k * 60) for k in range(3))]), 0) - 27
        head = 24 * (1 - (1 - np.clip(-hexs / 6, 0, 1)) ** 2) * (0.88 + 0.12 * smooth(24, 14, np.hypot(px, py)))
        wash = 6 * smooth(50, 47, np.hypot(px, py))
        bolt_h = np.maximum(bolt_h, np.maximum(head, wash)); bolt_zone = np.maximum(bolt_zone, smooth(56, 50, np.hypot(px, py)))
    macro = base + lug + bead + bolt_h
    # paint: everywhere on the plate except lugs, their weld and burn, and the bolts
    paint0 = inside * smooth(10, 14, lug_sd) * (1 - bolt_zone)
    # chips: along the edges and the flange, a few big hits, and speckle
    edge = np.exp(-d / 24.0) + 0.55 * np.exp(-((d - 40) / 22.0) ** 2)
    warp = 14 * (f.noise(34, 9, 2) - 0.5)
    n1 = fbm(f.ny, f.nx, 11, 12, 3) + 0.0 * warp
    thr = 0.87 - 0.20 * np.clip(edge, 0, 1.2)
    corner = sum(np.exp(-np.hypot(X - cx, PY - cy) / 130.0) for cx, cy in [(0, PH), (PW, PH), (0, 0), (PW, 0)])
    thr = thr - 0.10 * np.clip(corner, 0, 1) - 0.04 * smooth(500, 1000, PY)
    chip = smooth(thr - 0.012, thr + 0.012, n1) * inside
    def blob(cx, cy, rx, ry, rot, seed, wob=0.38):
        c, s_ = math.cos(rot), math.sin(rot); px, py = X - cx, PY - cy
        u = (px * c + py * s_) / rx; v = (-px * s_ + py * c) / ry
        a = np.arctan2(v, u); r = np.hypot(u, v)
        w = 1 + wob * (np.sin(a * 3 + seed) * 0.5 + np.sin(a * 7 + seed * 2.1) * 0.3 + np.sin(a * 13 + seed * 3.7) * 0.2) + 0.25 * (fbm(f.ny, f.nx, 12, int(seed * 10), 2) - 0.5)
        return smooth(1.0, 0.82, r / w)
    big = np.zeros_like(X)
    for (cx, cy, rx, ry, rot, sd) in [(70, PH - 50, 110, 46, 0.5, 1.3), (PW - 40, 480, 34, 190, 0.1, 2.1), (900, PH - 8, 150, 20, 0.0, 3.3), (360, 6, 90, 16, 0.0, 4.1),
                                        (PW - 520, PH - 30, 60, 26, 0.3, 5.7), (30, 330, 20, 120, 0.0, 6.9), (1500, 8, 210, 14, 0.0, 7.2), (PW - 260, 150, 70, 34, 0.7, 8.8), (240, PH - 250, 34, 26, 0.9, 9.4)]:
        big = np.maximum(big, blob(cx, cy, rx, ry, rot, sd))
    speck = np.zeros_like(X); spn = f.noise(7, 20, 1)
    for k in range(24):
        cx = rng.uniform(100, PW - 100); cy = rng.uniform(100, PH - 100); r = rng.choice([2.0, 3.0, 4.5, 6.0], p=[.15, .3, .35, .2])
        speck = np.maximum(speck, smooth(r + 0.7, r - 0.7, np.hypot(X - cx, PY - cy) + 2.0 * (spn - 0.5)))
    C = np.clip(np.maximum(np.maximum(chip, big), speck), 0, 1) * paint0
    paint = paint0 * (1 - C)
    # relief for light: orange peel, a paint lip at each chip, steel lower than paint
    lip = np.exp(-((blur(C, 1.2) - 0.5) / 0.22) ** 2)
    micro = (f.noise(5.5, 31, 2) - 0.5) * 0.16 - 0.9 * C + 0.35 * lip * paint0 + (f.noise(1.6, 32, 1) - 0.5) * 0.12
    micro += 0.10 * (f.noise(60, 33, 3) - 0.5)
    # rust and grime. The rust creeps under the paint around a chip and runs down from it.
    seed_rust = np.clip(blur(C, 3) * 1.6, 0, 1)
    rustzone = np.clip(blur(C, 13) * 2.4, 0, 1) * paint0 * (1 - C)
    run = drip(np.clip(C * edge + bolt_zone + (1 - smooth(10, 24, lug_sd)) * (PY > 0) * 0.8, 0, 1), 150) * (0.25 + 0.75 * fbm(f.ny, f.nx, 5, 41, 3, 5.0)) * paint0 * (1 - C)
    scorch = np.exp(-np.maximum(lug_sd - 12, 0) / 14.0) * (lug_sd > 12) * (PY > 0) * inside * paint0
    grime = (0.40 * np.clip(corner, 0, 1) * smooth(300, 900, PY) + 0.35 * smooth(520, 1000, PY) ** 2 + 0.55 * np.exp(-((d - 106) / 12) ** 2) + 0.18 * np.exp(-d / 30)
             + 0.15 * np.clip(f.noise(380, 43, 3) - 0.45, 0, 1) * 3 + 0.2 * fbm(f.ny, f.nx, 4, 44, 3, 6.0) * smooth(100, 700, PY))
    grime = np.clip(grime, 0, 0.8) * paint0
    return dict(f=f, X=X, PY=PY, din=din, inside=inside, macro=macro, micro=micro, paint=paint, C=C, lug_in=lug_in, hole_sd=hole_sd, bead=bead, bolt_zone=bolt_zone,
                rust=rustzone, run=run, scorch=scorch, grime=grime, seed_rust=seed_rust, d=d, lug_sd=lug_sd, paint0=paint0)

def render_plate():
    M = plate_maps(); f = M['f']; w, h = PW, PH + HEAD
    macro, micro = M['macro'], M['micro']; mdist = float(micro.max() - micro.min())
    sil = np.clip(M['inside'] + smooth(0, -2, M['lug_sd']) * (M['lug_sd'] < 1), 0, 1) * smooth(-2, 1.5, M['hole_sd']) * 1.0
    silh = np.clip(np.maximum(M['inside'], smooth(1.5, -1.5, M['lug_sd'])), 0, 1) * smooth(-1.5, 1.5, M['hole_sd'])
    # ---------------- layer 1: steel, lit with the lamp and a softbox so metal has something to reflect
    shoot(w, h, 64); lamp(w, h, box=26000)
    wearm = np.exp(-np.maximum(M['lug_in'], 0) / 3.5) * (M['lug_sd'] < 0)
    rustm = np.clip(M['seed_rust'] * 0.55 + M['rust'] * 0.30, 0, 1) * np.clip((f.noise(24, 51, 3) - 0.38) * 3.0, 0, 1)
    col = srgb('#3b3e43')[None, None, :] * (1 + 0.5 * (f.noise(40, 52, 3) - 0.5))[..., None]
    col = col * (1 - rustm[..., None]) + srgb('#5f2c14')[None, None, :] * rustm[..., None] * (0.7 + 0.6 * f.noise(7, 53, 2))[..., None]
    lugm = (M['lug_sd'] < 12).astype(np.float32)
    col = col * (1 - lugm[..., None]) + (srgb('#34373c')[None, None, :] * (1 - wearm[..., None]) + srgb('#a3a7ac')[None, None, :] * wearm[..., None]) * lugm[..., None]
    wd = np.clip(M['bead'] / 6, 0, 1)
    col = col * (1 - wd[..., None]) + (srgb('#8e8272')[None, None, :] * (0.8 + 0.4 * np.sin(M['PY'] * 0.9))[..., None]) * wd[..., None]
    bz = M['bolt_zone']; col = col * (1 - bz[..., None]) + srgb('#8d9296')[None, None, :] * bz[..., None] * (0.8 + 0.3 * f.noise(6, 54, 2))[..., None]
    rough = np.clip(0.5 + 0.38 * rustm + 0.12 * (f.noise(9, 55, 3) - 0.5) + 0.12 * lugm, 0.2, 1).astype(np.float32)
    metal = np.clip((0.92 - 0.4 * lugm) * (1 - rustm), 0, 1).astype(np.float32)
    r1 = shoot_height('plate-steel', macro, micro, mdist, np.clip(col, 0, 1), rough, metal, w, h)
    steel = np.concatenate([r1[..., :3], silh[..., None]], -1)
    # ---------------- layer 2: paint, the light on it, nothing else
    shoot(w, h, 64); lamp(w, h, box=0.0, sun_strength=5.0)
    tint = np.ones((f.ny, f.nx, 3), dtype=np.float32)
    gr = M['grime'][..., None]; tint *= 1 - gr * (1 - srgb('#7a6a4a')[None, None, :])
    rz = np.clip(M['rust'] * 0.9 + M['run'] * 0.45, 0, 1)[..., None]; tint *= 1 - rz * (1 - srgb('#a9582a')[None, None, :])
    sc = M['scorch'][..., None]; tint *= 1 - sc * (1 - srgb('#7a4a22')[None, None, :]) * 0.95
    tint *= (1 + 0.05 * (f.noise(8, 61, 2) - 0.5))[..., None]
    alb = np.clip(0.80 * tint, 0, 1)
    r2 = shoot_height('plate-paint', macro, micro, mdist, alb, np.full((f.ny, f.nx), 0.62, dtype=np.float32), np.zeros((f.ny, f.nx), dtype=np.float32), w, h, spec=0.0)
    L = r2[..., :3]
    ref = np.percentile(L[(M['paint'] > 0.99) & (M['din'] > 120)].mean(-1), 88)
    L = L / max(ref, 1e-4) * 0.98
    u = M['X'] / PW; v = M['PY'] / PH
    rr_ = np.hypot((u + 0.12) * 1.6, (v + 0.30))
    fall = np.clip(1.08 - 0.36 * rr_ ** 1.15, 0.54, 1.0)
    L = np.clip(L, 0, 1)
    pa = np.clip(M['paint'], 0, 1)
    paint = np.concatenate([L, pa[..., None]], -1)
    # ---------------- layer 3: gloss. Black paint that only reflects; added over the paint.
    shoot(w, h, 64); lamp(w, h, box=26000, sun_strength=6.0)
    r3 = shoot_height('plate-gloss', macro, micro * 0.5, mdist * 0.5, np.zeros((f.ny, f.nx, 3), dtype=np.float32), np.full((f.ny, f.nx), 0.2, dtype=np.float32), np.zeros((f.ny, f.nx), dtype=np.float32), w, h, coat=0.0, spec=0.7)
    G = r3[..., :3].mean(-1)
    G = G / max(np.percentile(G[(M['paint'] > 0.99)], 99.6), 1e-4) * 0.24
    G = np.clip(G * pa, 0, 1)
    gloss = np.concatenate([np.repeat(G[..., None], 3, -1), np.ones_like(G)[..., None]], -1)
    write('plate-steel', steel, q=70); write('plate-paint', paint, q=74); write('plate-gloss', gloss, q=62)

# ------------------------------------------------------------------ the wall
def render_wall():
    w, h = 1920, 1080
    f = Face(w, h); X, Y = f.X, f.Y; rng = np.random.default_rng(8)
    BH = 175
    k = np.floor(Y / BH).astype(int); off = rng.uniform(-1.3, 1.3, 12).astype(np.float32)
    macro = off[k] + 0.5 * (f.noise(160, 3, 3) - 0.5) * 4 - 1.5 * np.exp(-((Y % BH) / 2.2) ** 2) - 1.0 * np.exp(-(((Y % BH) - BH) / 2.2) ** 2)
    micro = (f.noise(6, 4, 3, 0.07) - 0.5) * 0.9 + (f.noise(40, 5, 3, 0.05) - 0.5) * 1.1 + (f.noise(2.0, 6, 2) - 0.5) * 0.4
    for tx in range(1, 4):
        for ty in (1.5, 4.5):
            cx, cy = 220 + 640 * (tx - 1) + 120, BH * ty
            dd = np.hypot(X - cx, Y - cy); macro -= 11 * smooth(26, 20, dd) + 2.2 * np.exp(-((dd - 30) / 4) ** 2)
    for q in range(520):
        cx = rng.uniform(4, w - 4); cy = rng.uniform(4, h - 4); r = rng.choice([0.8, 1.2, 1.8, 3.0, 5.0], p=[.38, .3, .18, .10, .04]) * rng.uniform(0.8, 1.3)
        f.stamp(micro, cx, cy, r, rng.uniform(0.6, 1.8))
    cx, cy = 1180.0, 0.0; pts = []
    for q in range(60): cx += rng.normal(0, 14); cy += rng.uniform(8, 20); pts.append((cx, cy))
    for (ax, ay), (bx, by) in zip(pts[:-1], pts[1:]): micro -= 1.1 * np.exp(-(seg_dist(X, Y, ax, ay, bx, by) / 1.3) ** 2)
    stain = np.clip(fbm(f.ny, f.nx, 70, 7, 3, 6.0) - 0.45, 0, 1) * 1.3
    for tx in range(1, 4):
        for ty in (1.5, 4.5):
            cx, cy = 220 + 640 * (tx - 1) + 120, BH * ty; stain += 0.6 * np.exp(-((X - cx) / 14) ** 2) * (Y > cy) * np.exp(-(Y - cy) / 180)
    col = np.array([0.60, 0.585, 0.56], dtype=np.float32)[None, None, :] * (1 + 0.16 * (f.noise(90, 8, 3) - 0.5) + 0.07 * (f.noise(12, 9, 3) - 0.5))[..., None]
    col = col * (1 - 0.24 * np.clip(stain, 0, 1)[..., None]) * (1 - 0.25 * smooth(0.3, 1.5, np.clip(-micro, 0, 3))[..., None])
    shoot(w, h, 48); lamp(w, h, sun_strength=4.6, elevation=23, fill=0.34)
    r = shoot_height('wall', macro, micro, float(micro.max() - micro.min()), np.clip(col, 0, 1), np.full((f.ny, f.nx), 0.94, dtype=np.float32), np.zeros((f.ny, f.nx), dtype=np.float32), w, h, vstep=2, spec=0.1)
    L = r[..., :3].mean(-1); L = L / max(np.percentile(L, 88), 1e-4)
    u = X / w; v = Y / h
    pool = np.exp(-(np.hypot((u + 0.06) * 1.55, (v + 0.14) * 0.95) / 0.78) ** 2.0)
    I = np.clip(L, 0, 1.25) * (0.32 + 0.86 * pool)
    warm = np.array([1.0, 0.955, 0.86], dtype=np.float32); cool = np.array([0.80, 0.88, 1.0], dtype=np.float32)
    rgb = I[..., None] * (cool[None, None, :] * (1 - pool[..., None]) + warm[None, None, :] * pool[..., None])
    write('wall', np.concatenate([np.clip(rgb, 0, 1), np.ones_like(I)[..., None]], -1), q=66)

# ------------------------------------------------------------------ wire rope: one lay long, so it tiles along its length
def wire(points, radius, mat):
    cu = bpy.data.curves.new('w', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = 3; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(points) - 1)
    for p, (x, y, z) in zip(sp.points, points): p.co = (x, y, z, 1)
    o = bpy.data.objects.new('w', cu); bpy.context.collection.objects.link(o); o.data.materials.append(mat); return o

def zinc(name='Zinc', c='#aeb3b8', rough=0.36):
    return material(name, hexc(c), rough, 0.92)

def rig_hardware(box=2600):
    s = bpy.context.scene
    sky((0.6, 0.68, 0.8), 0.5)
    sun(elevation=36, azimuth=135, strength=4.2, softness=1.0, color=(1.0, 0.95, 0.86))
    area((-9, 12, 22), (0, 0, 0), size=14, watts=box * 7, color=(1.0, 0.97, 0.92))
    area((7, -8, 14), (0, 0, 0), size=10, watts=box, color=(0.75, 0.85, 1.0))

def render_rope():
    D, LR, LS = 24.0, 150.0, 50.0
    S2 = 2.0
    s = fresh(int(40 * S2), int(LR * S2), samples=72 if MODE == 'full' else 24, transparent=True, bounces=6)
    rig_hardware(); mat = zinc()
    rs = D / 6; Rs = 2 * rs; rw = rs / 3
    ys = np.linspace(-LR, 2 * LR, 540)
    for j in range(7):
        for k in range(7):
            pts = []
            for y in ys:
                if j == 0: cx = cz = 0.0
                else:
                    phi = 2 * math.pi * (j - 1) / 6 + 2 * math.pi * y / LR; cx, cz = Rs * math.cos(phi), Rs * math.sin(phi)
                if k == 0: ox = oz = 0.0
                else:
                    psi = 2 * math.pi * (k - 1) / 6 - 2 * math.pi * y / LS * (1 if j else -1); ox, oz = 1.96 * rw * math.cos(psi), 1.96 * rw * math.sin(psi)
                pts.append(((cx + ox) * SC, y * SC, (cz + oz) * SC))
            wire(pts, rw * SC, mat)
    camera((0, LR / 2 * SC, 10), (0, LR / 2 * SC, 0), ortho=LR * SC)
    p = os.path.join(OUT, 'rope-render.png'); save(p)
    a = load(p); write('rope', a, q=90)

# ------------------------------------------------------------------ bow shackle with swaged sleeve, pin at the origin
def render_shackle():
    S2 = 2.0; x0, x1, y0, y1 = -70, 70, -56, 290
    s = fresh(int((x1 - x0) * S2), int((y1 - y0) * S2), samples=72 if MODE == 'full' else 24, transparent=True, bounces=6)
    rig_hardware(); zn = zinc('Zn', '#b4b9bd', 0.34); alu = zinc('Sleeve', '#c9ccd0', 0.30)
    red = material('Pin', hexc('#6a1206'), 0.42, 0.0, coat=0.25, coat_rough=0.12)
    steel = material('Dark', hexc('#3b3d41'), 0.45, 0.9)
    c1, r1, c2, r2 = (0, 118), 52, (0, 0), 40
    pts = []
    for th in np.linspace(0, 2 * math.pi, 361):
        u = (math.cos(th), math.sin(th)); h1 = c1[0] * u[0] + c1[1] * u[1] + r1; h2 = c2[0] * u[0] + c2[1] * u[1] + r2
        c, r = (c1, r1) if h1 >= h2 else (c2, r2)
        pts.append(((c[0] + r * u[0]) * SC, (c[1] + r * u[1]) * SC, 0))
    wire(pts, 13 * SC, zn)
    bpy.ops.mesh.primitive_cylinder_add(radius=20 * SC, depth=64 * SC, location=(0, 0, 0), vertices=48); pin = bpy.context.object; pin.data.materials.append(steel)
    bpy.ops.mesh.primitive_cylinder_add(radius=31 * SC, depth=14 * SC, location=(0, 0, 37 * SC), vertices=64); head = bpy.context.object; head.data.materials.append(red)
    b = head.modifiers.new('B', 'BEVEL'); b.width = 4 * SC; b.segments = 4
    bpy.ops.mesh.primitive_cylinder_add(radius=9 * SC, depth=6 * SC, location=(0, 0, 45 * SC), vertices=6); soc = bpy.context.object; soc.data.materials.append(steel)
    bpy.ops.mesh.primitive_cylinder_add(radius=19 * SC, depth=74 * SC, location=(0, 215 * SC, 0), vertices=48, rotation=(math.pi / 2, 0, 0)); sl = bpy.context.object; sl.data.materials.append(alu)
    b = sl.modifiers.new('B', 'BEVEL'); b.width = 5 * SC; b.segments = 4
    for yy in (190, 240):
        bpy.ops.mesh.primitive_torus_add(major_radius=19 * SC, minor_radius=2.2 * SC, location=(0, yy * SC, 0), rotation=(math.pi / 2, 0, 0)); tr = bpy.context.object; tr.data.materials.append(steel)
    bpy.ops.mesh.primitive_cylinder_add(radius=11.5 * SC, depth=60 * SC, location=(0, 270 * SC, 0), vertices=32, rotation=(math.pi / 2, 0, 0)); stub = bpy.context.object; stub.data.materials.append(zn)
    for o in bpy.data.objects:
        if o.type == 'MESH': bpy.context.view_layer.objects.active = o; bpy.ops.object.shade_smooth()
    cyc = (y0 + y1) / 2
    camera((0, cyc * SC, 10), (0, cyc * SC, 0), ortho=(y1 - y0) * SC)
    p = os.path.join(OUT, 'shackle-render.png'); save(p)
    write('shackle', load(p), q=90)

for what in (['plate', 'wall', 'rope', 'shackle'] if WHAT == 'all' else [WHAT]):
    {'plate': render_plate, 'wall': render_wall, 'rope': render_rope, 'shackle': render_shackle}[what]()
