# Four blocks for the motion part "dead-drop", each seen from straight above, lit by one lamp at the top left.
#   node scripts/blend.mjs studio/parts/dead-drop.py quick concrete     small test, .cache/studio/dead-drop/<name>-q.png
#   node scripts/blend.mjs studio/parts/dead-drop.py full concrete      final PNGs (top face and a strip for the sides)
# Names: concrete rubber steel enamel. Every surface is real relief: the top is a height field turned into a mesh, then lit by a
# sun and a softbox in Cycles, so edges catch light and holes throw shadow. Sizes are in design pixels, one pixel = 0.01 Blender units.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import numpy as np

MODE = ARGS[0] if ARGS else 'quick'
WHICH = ARGS[1] if len(ARGS) > 1 else 'concrete'
PART = ARGS[2] if len(ARGS) > 2 else 'top'          # top | side
FLAG = ARGS[3] if len(ARGS) > 3 else ''
OUT = os.path.join(ROOT, '.cache/studio/dead-drop'); os.makedirs(OUT, exist_ok=True)
S = 2 if MODE == 'full' else 1                       # texels per design pixel
SC = 0.01

# ---------------------------------------------------------------- numpy helpers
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

def rr(X, Y, w, h, r):
    """Signed distance to a rounded rectangle, negative inside."""
    qx = np.abs(X - w / 2) - (w / 2 - r); qy = np.abs(Y - h / 2) - (h / 2 - r)
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

class Face:
    """A rectangle of w x h design pixels sampled S times per pixel. Row 0 is the north edge."""
    def __init__(self, w, h):
        self.w, self.h = w, h; self.nx, self.ny = int(w * S), int(h * S)
        self.X = ((np.arange(self.nx) + 0.5) / S)[None, :] * np.ones((self.ny, 1), dtype=np.float32)
        self.Y = ((np.arange(self.ny) + 0.5) / S)[:, None] * np.ones((1, self.nx), dtype=np.float32)
        self.X = self.X.astype(np.float32); self.Y = self.Y.astype(np.float32)
    def noise(self, cell, seed, octaves=4, aniso=1.0): return fbm(self.ny, self.nx, cell, seed, octaves, aniso)
    def stamp(self, arr, cx, cy, r, depth, power=0.7):
        """Subtracts a smooth bowl (or adds, if depth is negative) of radius r."""
        x0 = int(max(0, (cx - r * 1.2) * S)); x1 = int(min(self.nx, (cx + r * 1.2) * S + 1)); y0 = int(max(0, (cy - r * 1.2) * S)); y1 = int(min(self.ny, (cy + r * 1.2) * S + 1))
        if x1 <= x0 or y1 <= y0: return
        xx = (np.arange(x0, x1) + 0.5) / S; yy = (np.arange(y0, y1) + 0.5) / S
        d = np.hypot(xx[None, :] - cx, yy[:, None] - cy) / r
        arr[y0:y1, x0:x1] -= depth * np.clip(1 - d * d, 0, 1) ** power
    def disc(self, cx, cy, r, soft=0.6):
        return smooth(r + soft, r - soft, np.hypot(self.X - cx, self.Y - cy))

def lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)

# ---------------------------------------------------------------- Blender helpers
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
    """Height field (design pixels, row 0 north) as a smooth mesh with UVs, spanning exactly w x h."""
    Hs = H[::vstep, ::vstep]; ny, nx = Hs.shape
    xs = np.linspace(0, w, nx) * SC; ys = (h - np.linspace(0, h, ny)) * SC
    co = np.empty((ny, nx, 3), dtype=np.float32); co[..., 0] = xs[None, :]; co[..., 1] = ys[:, None]; co[..., 2] = Hs * SC
    j, i = np.meshgrid(np.arange(ny - 1), np.arange(nx - 1), indexing='ij')
    v00 = j * nx + i; quads = np.stack([v00, v00 + nx, v00 + nx + 1, v00 + 1], -1).reshape(-1, 4)
    nq = len(quads)
    me = bpy.data.meshes.new(name)
    me.vertices.add(ny * nx); me.vertices.foreach_set('co', co.ravel())
    me.loops.add(nq * 4); me.loops.foreach_set('vertex_index', quads.ravel())
    me.polygons.add(nq); me.polygons.foreach_set('loop_start', np.arange(nq, dtype=np.int32) * 4)
    try: me.polygons.foreach_set('loop_total', np.full(nq, 4, dtype=np.int32))
    except Exception: pass
    me.update(); me.validate()
    uv = me.uv_layers.new(name='UVMap')
    u = (np.linspace(0, 1, nx))[None, :] * np.ones((ny, 1)); v = (1 - np.linspace(0, 1, ny))[:, None] * np.ones((1, nx))
    uvs = np.stack([u, v], -1).astype(np.float32).reshape(ny * nx, 2)[quads.ravel()]
    uv.data.foreach_set('uv', uvs.ravel())
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.shade_smooth()
    return o

def surface(name, albedo, rough, metal=None, micro=None, micro_dist=2.0, alpha=None, coat=0.0, coat_rough=0.05, spec=0.5, sheen=0.0, micro2=None, micro2_dist=0.5):
    """Principled material driven by maps. micro is a height map in design pixels, used as bump so fine detail needs no mesh."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; L = t.links; b = n['Principled BSDF']
    def tex(im, data=True):
        x = n.new('ShaderNodeTexImage'); x.image = im; x.interpolation = 'Linear'; x.extension = 'EXTEND'; return x
    L.new(tex(image(name + 'Col', albedo, False)).outputs['Color'], b.inputs['Base Color'])
    L.new(tex(image(name + 'Rough', rough, True)).outputs['Color'], b.inputs['Roughness'])
    if metal is not None: L.new(tex(image(name + 'Metal', metal, True)).outputs['Color'], b.inputs['Metallic'])
    prev = None
    if micro is not None and FLAG != 'nobump':
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 1.0; bp.inputs['Distance'].default_value = micro_dist * SC
        L.new(tex(image(name + 'Micro', (micro - micro.min()) / max(1e-6, 1.0) , True)).outputs['Color'], bp.inputs['Height']); prev = bp
    if alpha is not None: L.new(tex(image(name + 'Alpha', alpha, True)).outputs['Color'], b.inputs['Alpha'])
    if prev is not None: L.new(prev.outputs['Normal'], b.inputs['Normal'])
    b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = coat_rough
    b.inputs['Specular IOR Level'].default_value = spec
    if sheen: b.inputs['Sheen Weight'].default_value = sheen
    return m

def rig(cx, cy, size, sun_strength=3.4, box_watts=900, fill=0.55, elevation=40):
    """One lamp at the top left (sun), a big soft box above it for reflections, a cool bounce from the floor."""
    s = bpy.context.scene
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.view_settings.exposure = 0.0
    sky((0.62, 0.74, 0.82), fill)
    sun(elevation=elevation, azimuth=135, strength=sun_strength, softness=1.6, color=(1.0, 0.95, 0.88))
    area((cx - size * 0.9, cy + size * 0.9, size * 2.4), (cx, cy, 0), size=size * 1.6, watts=box_watts, color=(1.0, 0.97, 0.92))

def finish(name, w, h, flat_ok=True):
    path = os.path.join(OUT, name + ('-q.png' if MODE == 'quick' else '.png'))
    save(path)

def start(w, h, samples):
    s = fresh(w * S, h * S, samples=samples if MODE == 'full' else max(12, samples // 4), transparent=True, bounces=4)
    s.cycles.sample_clamp_indirect = 4
    return s

# ---------------------------------------------------------------- the four tops
def build_concrete():
    w, h = 420, 330
    f = Face(w, h); X, Y = f.X, f.Y; rng = np.random.default_rng(11)
    de = -rr(X, Y, w, h, 2.0)
    macro = -2.6 * (1 - smooth(0, 3.4, de)) ** 2 + (f.noise(150, 3) - 0.5) * 1.8
    pockets = [(86, 165), (334, 165)]
    for cx, cy in pockets: macro -= 12.5 * smooth(24.0, 21.0, np.hypot(X - cx, Y - cy))
    # a broken corner at the lower right: lower, rough, stones showing
    R = 50 + 26 * (f.noise(34, 5, 3) - 0.5)
    chip = smooth(R, R - 4, np.hypot(X - w, Y - h) * 1.0)
    macro -= chip * (6.0 + 5.0 * f.noise(18, 6, 3))
    # pores: air pockets along the upper part, more where the concrete was vibrated badly
    micro = np.zeros_like(macro)
    for k in range(330):
        cx = rng.uniform(6, w - 6); cy = rng.uniform(6, h - 6) if rng.random() < 0.55 else rng.uniform(10, 120)
        r = rng.choice([0.7, 1.0, 1.5, 2.4, 3.6], p=[.34, .30, .2, .12, .04]) * rng.uniform(0.7, 1.4)
        f.stamp(micro, cx, cy, r, rng.uniform(0.6, 2.6) * min(1.6, r / 1.2), power=rng.uniform(0.5, 1.2))
    # stones in the broken corner
    stones = np.zeros_like(macro); scol = np.zeros((f.ny, f.nx, 3), dtype=np.float32); smask = np.zeros_like(macro)
    palette = [srgb('#9a9388'), srgb('#7a766f'), srgb('#aca391'), srgb('#6b6862'), srgb('#8b8277')]
    for k in range(130):
        a = rng.uniform(0, np.pi / 2); rad = rng.uniform(6, 56)
        cx = w - rad * np.cos(a); cy = h - rad * np.sin(a)
        if cx < 0 or cy < 0 or cx > w or cy > h: continue
        r = rng.uniform(2.6, 7.0); c = palette[rng.integers(len(palette))]
        x0 = int(max(0, (cx - r * 1.3) * S)); x1 = int(min(f.nx, (cx + r * 1.3) * S + 1)); y0 = int(max(0, (cy - r * 1.3) * S)); y1 = int(min(f.ny, (cy + r * 1.3) * S + 1))
        if x1 <= x0 or y1 <= y0: continue
        xx = (np.arange(x0, x1) + .5) / S; yy = (np.arange(y0, y1) + .5) / S
        d = np.hypot(xx[None, :] - cx, yy[:, None] - cy) / r
        m = smooth(1.0, 0.8, d); stones[y0:y1, x0:x1] = np.maximum(stones[y0:y1, x0:x1], m * np.clip(1 - 0.3 * d * d, 0, 1) * rng.uniform(1.0, 2.2))
        smask[y0:y1, x0:x1] = np.maximum(smask[y0:y1, x0:x1], m)
        scol[y0:y1, x0:x1] = scol[y0:y1, x0:x1] * (1 - m[..., None]) + c[None, None, :] * m[..., None]
    micro += (f.noise(2.2, 8, 3) - 0.5) * 0.9 + (f.noise(5.5, 9, 3) - 0.5) * 1.1 + (f.noise(40, 10, 3) - 0.5) * 2.0
    micro += stones * chip * 2.0
    # float marks: faint arcs of the trowel
    arc = np.sin((np.hypot(X - 230, Y + 60) + 8 * (f.noise(70, 12, 3) - 0.5)) / 6.3) * 0.28 * smooth(0.0, 1.0, 1 - chip)
    micro += arc
    # albedo
    base = srgb('#908d86')
    m1 = f.noise(95, 21); m2 = f.noise(24, 22); m3 = f.noise(220, 23)
    tone = 1 + 0.20 * (m1 - 0.5) + 0.12 * (m2 - 0.5) + 0.10 * (m3 - 0.5)
    col = base[None, None, :] * tone[..., None]
    col = col * (1 + 0.035 * (m3 - 0.5))[..., None] * np.array([1.0, 0.99, 0.96], dtype=np.float32)[None, None, :] if False else col
    warm = (m3 - 0.5) * 0.06; col[..., 0] *= 1 + warm; col[..., 2] *= 1 - warm
    pore = np.clip(-micro * 0.9, 0, 1)
    col = col * (1 - 0.42 * smooth(0.4, 2.2, pore)[..., None])
    streak = np.zeros_like(macro)
    for sx in rng.uniform(20, w - 20, 9): streak += np.exp(-((X - sx - 9 * (f.noise(80, int(sx), 2) - .5)) / rng.uniform(3, 9)) ** 2) * rng.uniform(.4, 1.0)
    col *= (1 - 0.13 * np.clip(streak, 0, 1) * f.noise(110, 31, 3))[..., None]
    for cx, cy in pockets:
        d = np.hypot(X - cx, Y - cy)
        drip = np.zeros_like(macro)
        for dx in rng.uniform(-18, 18, 3): drip += np.exp(-((X - cx - dx - 5 * (f.noise(30, int(40 + cx + dx), 2) - .5)) / rng.uniform(1.6, 3.2)) ** 2) * (Y > cy) * np.exp(-np.clip(Y - cy, 0, None) / rng.uniform(25, 60))
        rust = np.clip(smooth(33, 22, d) * smooth(0.44, 0.62, f.noise(6, 40 + int(cx), 3)) * 0.8 + drip * 0.55, 0, 1) * smooth(21.5, 24.5, d)
        col = col * (1 - 0.45 * rust[..., None]) + srgb('#7a3f1e')[None, None, :] * 0.45 * rust[..., None]
        col *= (1 - 0.75 * smooth(23.5, 20.5, d))[..., None]
    col = col * (1 - smask[..., None] * chip[..., None]) + scol * (smask[..., None] * chip[..., None])
    col = col * (1 - 0.1 * chip[..., None])
    col = np.clip(col * (1 + 0.5 * stones[..., None] * 0.1), 0, 1)
    rough = np.clip(0.9 + 0.08 * (m2 - 0.5), 0, 1).astype(np.float32)
    return dict(w=w, h=h, macro=macro, micro=micro, albedo=col.astype(np.float32), rough=rough, extra='concrete', pockets=pockets, vstep=1, depth=52)

def build_rubber():
    w = h = 176
    f = Face(w, h); X, Y = f.X, f.Y; rng = np.random.default_rng(23)
    sd = rr(X, Y, w, h, 11.0); de = -sd
    alpha = smooth(0.4, -0.4, sd)
    macro = np.zeros((f.ny, f.nx), dtype=np.float32)
    ring = smooth(0, 3.0, de) * smooth(14.5, 11.5, de)          # the plain frame, edges rolled
    macro += 3.4 * smooth(0.0, 2.4, de) ** 0.7
    n = 13; lo = 14.0; pitch = (w - 2 * lo) / n
    plate = np.zeros_like(macro)
    inner = smooth(11.5, 14.5, de)                                # studs only inside the frame
    base = macro.copy()
    macro = base * (1 - inner) + (0.0 + 0.0) * inner
    for j in range(n):
        for i in range(n):
            cx = lo + pitch * (i + 0.5); cy = lo + pitch * (j + 0.5)
            d = np.hypot(X - cx, Y - cy) if False else None
            x0 = int(max(0, (cx - 8) * S)); x1 = int(min(f.nx, (cx + 8) * S)); y0 = int(max(0, (cy - 8) * S)); y1 = int(min(f.ny, (cy + 8) * S))
            xx = (np.arange(x0, x1) + .5) / S; yy = (np.arange(y0, y1) + .5) / S
            dd = np.hypot(xx[None, :] - cx, yy[:, None] - cy)
            stud = 3.4 * smooth(4.8, 3.0, dd) ** 0.8
            macro[y0:y1, x0:x1] = np.maximum(macro[y0:y1, x0:x1], stud)
    micro = (f.noise(1.5, 3, 3) - 0.5) * 0.5 + (f.noise(4, 4, 3) - 0.5) * 0.4
    # granules of recycled rubber in the orange
    col = srgb('#ea5a0c')[None, None, :] * (1 + 0.10 * (f.noise(70, 5) - 0.5) + 0.07 * (f.noise(14, 6) - 0.5))[..., None]
    fl = f.noise(1.1, 7, 2); fl2 = f.noise(1.2, 8, 2); fl3 = f.noise(1.0, 9, 2)
    for arr, c, lo_, hi_ in [(fl, '#ffb21a', .76, .84), (fl2, '#f3e1c4', .80, .88), (fl3, '#5a2208', .74, .83)]:
        mk = smooth(lo_ + 0.1, hi_ + 0.06, arr) if False else smooth(hi_ - 0.02, hi_ + 0.06, arr)
        col = col * (1 - 0.5 * mk[..., None]) + srgb(c)[None, None, :] * 0.5 * mk[..., None]
    # wear: a pale scuff along the top left edge where it was dragged, a dark burn at the lower right
    scuff = np.exp(-(((X - 40) * 0.7 + (Y - 12)) / 6.0) ** 2) * smooth(0, 1, f.noise(10, 12, 3)) * smooth(110, 40, X)
    col = col * (1 - 0.35 * scuff[..., None]) + srgb('#f7a56a')[None, None, :] * 0.35 * scuff[..., None]
    burn = smooth(0.58, 0.8, f.noise(30, 13, 3)) * smooth(110, 175, X + Y * 0.3) * 0.35
    col *= (1 - burn)[..., None]
    rough = np.clip(0.78 + 0.12 * (f.noise(3, 14, 3) - 0.5), 0, 1).astype(np.float32)
    return dict(w=w, h=h, macro=macro, micro=micro, albedo=np.clip(col, 0, 1).astype(np.float32), rough=rough, alpha=alpha.astype(np.float32), vstep=1, sheen=0.35, depth=30)

def build_steel():
    w = h = 96
    f = Face(w, h); X, Y = f.X, f.Y; rng = np.random.default_rng(31)
    de = -rr(X, Y, w, h, 1.2)
    macro = -3.2 * (1 - smooth(0, 4.2, de)) ** 1.5
    holes = [(22, 22), (74, 22), (22, 74), (74, 74)]
    for cx, cy in holes:
        d = np.hypot(X - cx, Y - cy)
        macro -= 13 * smooth(5.6, 4.9, d) + 1.1 * smooth(7.4, 5.6, d)
    d0 = np.hypot(X - 48, Y - 48)
    macro -= 0.9 * smooth(24.2, 23.2, d0) * smooth(21.6, 22.6, d0)   # a stamped ring
    macro -= 1.4 * smooth(2.0, 1.2, d0)                                 # centre punch
    micro = np.zeros_like(macro)
    # ground finish: two sets of fine lines crossing at about 60 degrees
    micro += (f.noise(40, 41, 3, 0.06) - 0.5) * 0.10 + (f.noise(36, 42, 3, 16.0) - 0.5) * 0.07
    micro += (f.noise(1.8, 44, 3) - 0.5) * 0.05
    for k in range(26):
        x0, y0 = rng.uniform(4, 92, 2); a = rng.uniform(0, 6.28); ln = rng.uniform(10, 46)
        t = np.linspace(0, ln, 80)
        for tt in t:
            f.stamp(micro, x0 + tt * np.cos(a), y0 + tt * np.sin(a), 0.5, 0.05)
    # black oxide: nearly black, but bright and bare where the edge has been handled
    wear = smooth(5.5, 0.4, de) ** 1.6 * (0.45 + 0.55 * f.noise(7, 45, 3))
    col = srgb('#111213')[None, None, :] * (1 + 0.45 * (f.noise(40, 46) - 0.5) + 0.25 * (f.noise(6, 47, 3) - 0.5))[..., None]
    col = col * (1 - wear[..., None]) + srgb('#8f9498')[None, None, :] * wear[..., None]
    pos = micro > 0.05; col = np.where(pos[..., None], col * 1.0 + 0.05 * (micro > 0.08)[..., None], col)
    metal = np.clip(0.88 - 0.1 * smooth(0.6, 0.9, f.noise(16, 48, 3)), 0, 1).astype(np.float32)
    rough = np.clip(0.36 + 0.18 * (f.noise(14, 49, 3) - 0.5) + 0.10 * (f.noise(2.5, 50, 3) - 0.5) + 0.22 * wear, 0, 1).astype(np.float32)
    for cx, cy in holes:
        d = np.hypot(X - cx, Y - cy); col *= (1 - 0.6 * smooth(6.5, 4.8, d))[..., None]
    return dict(w=w, h=h, macro=macro, micro=micro, albedo=np.clip(col, 0, 1).astype(np.float32), rough=rough, metal=metal, vstep=1, depth=64)

def build_enamel():
    w, h = 250, 128
    f = Face(w, h); X, Y = f.X, f.Y; rng = np.random.default_rng(47)
    sd = rr(X, Y, w, h, 9.0); de = -sd
    alpha = smooth(0.35, -0.35, sd)
    macro = np.zeros((f.ny, f.nx), dtype=np.float32)
    macro += 1.5 * smooth(5.2, 3.4, np.abs(de - 3.8)) * 1.0                      # the rolled rim
    macro -= 1.6 * (1 - smooth(0, 1.8, de))
    macro += 3.2 * (f.noise(78, 2, 3) - 0.5)
    holes = [(17, 17), (233, 17), (17, 111), (233, 111)]
    hole = np.zeros_like(macro)
    for cx, cy in holes:
        d = np.hypot(X - cx, Y - cy)
        macro += 1.2 * smooth(10.4, 8.6, d) * smooth(6.6, 7.6, d)               # collar round each hole
        hole = np.maximum(hole, smooth(6.9, 6.1, d))
    alpha = alpha * (1 - hole)
    micro = (f.noise(130, 3) - 0.5) * 0.7 + (f.noise(30, 4) - 0.5) * 0.15 + (f.noise(2.4, 5, 3) - 0.5) * 0.12
    yellow = srgb('#ffc20a'); steel = srgb('#1a1b1c'); rust = srgb('#7b3a1b')
    # chips: enamel flakes off near the holes and corners, steel and a little rust show under it
    near = np.minimum.reduce([np.hypot(X - cx, Y - cy) for cx, cy in holes] + [de * 2.2 + 10]) if True else None
    edgy = smooth(16, 3, np.minimum(de, np.min([np.hypot(X - cx, Y - cy) - 7 for cx, cy in holes], axis=0)))
    cn = f.noise(7, 61, 4); chipm = smooth(0.70, 0.76, cn + 0.16 * edgy) * smooth(0.0, 0.5, edgy)
    chipm = np.clip(chipm, 0, 1) * (1 - hole)
    # a few strikes in the middle of the sheet as well
    for k in range(5):
        cx, cy = rng.uniform(40, w - 40), rng.uniform(26, h - 26); r = rng.uniform(0.9, 2.2)
        chipm = np.maximum(chipm, f.disc(cx, cy, r, 0.5) * (1 - hole))
    macro -= 0.9 * chipm
    col = np.ones((f.ny, f.nx, 3), dtype=np.float32) * yellow[None, None, :] * (1 + 0.035 * (f.noise(60, 62) - 0.5))[..., None]
    col *= (1 - 0.10 * smooth(0.55, 0.9, f.noise(35, 63, 3)))[..., None] * np.array([1.0, 0.97, 0.9], dtype=np.float32)[None, None, :] if False else 1.0
    # the painted arrow: an arrowhead and a shaft cut by two stencil bridges
    ax = X - 44; ay = Y - 64
    shaft = (np.abs(ay) < 9.5) & (ax > 0) & (ax < 104)
    bridge = ((ax > 30) & (ax < 36.5)) | ((ax > 66) & (ax < 72.5))
    head = (ax >= 104) & (ax < 142) & (np.abs(ay) < (142 - ax) * 0.74 * 1.0 + 0.0)
    arrow = ((shaft & ~bridge) | head).astype(np.float32)
    arrow = (smooth(0.0, 1.0, vnoise(f.ny, f.nx, 1.0, 1.0, 5) * 0 + arrow))
    # blur edge a hair, then wear: the paint is chipped too
    wear_p = smooth(0.70, 0.78, f.noise(5.5, 64, 4)) * 0.8
    arrow = arrow * (1 - wear_p)
    paint = srgb('#0e0f10')
    col = col * (1 - arrow[..., None]) + paint[None, None, :] * arrow[..., None]
    col = col * (1 - 0.12 * (1 - smooth(0, 6, de)))[..., None] * 1.0                       # rim a shade deeper
    col = col * (1 - chipm[..., None]) + (steel[None, None, :] * (1 - 0.0) + rust[None, None, :] * (0.5 * smooth(0.5, 0.9, f.noise(3, 65, 3)))[..., None]) * chipm[..., None] * 1.0
    rough = np.clip(0.08 + 0.05 * (f.noise(8, 66) - 0.5) + 0.7 * chipm, 0, 1).astype(np.float32)
    metal = (chipm * 0.8).astype(np.float32)
    return dict(w=w, h=h, macro=macro, micro=micro, albedo=np.clip(col, 0, 1).astype(np.float32), rough=rough, metal=metal, alpha=alpha.astype(np.float32), coat=1.0, vstep=1, depth=12, wavy=True)

BUILD = dict(concrete=build_concrete, rubber=build_rubber, steel=build_steel, enamel=build_enamel)

def dump(d, tag):
    # raw 8-bit previews for the eye: node can turn these into pictures
    def u8(a): return (np.clip(a, 0, 1) * 255).astype(np.uint8)
    alb = u8(d['albedo']); alb.tofile(os.path.join(OUT, f'{WHICH}-{tag}-albedo.rgb'))
    m = d['macro']; mm = (m - m.min()) / max(1e-6, m.max() - m.min()); u8(mm).tofile(os.path.join(OUT, f'{WHICH}-{tag}-macro.g'))
    q = d['micro']; qq = (q - q.min()) / max(1e-6, q.max() - q.min()); u8(qq).tofile(os.path.join(OUT, f'{WHICH}-{tag}-micro.g'))
    print('MATTER dump', alb.shape, float(m.min()), float(m.max()), float(q.min()), float(q.max()), alb.reshape(-1, 3).mean(0))

def render_top():
    d = BUILD[WHICH](); w, h = d['w'], d['h']
    if MODE == 'maps': dump(d, 'top'); return
    start(w, h, 128)
    cx, cy = w * SC / 2, h * SC / 2
    LIGHT = dict(concrete=dict(sun_strength=3.3, box_watts=90, fill=0.20, elevation=28), rubber=dict(sun_strength=3.0, box_watts=70, fill=0.22, elevation=30),
                 steel=dict(sun_strength=2.6, box_watts=260, fill=0.05, elevation=32), enamel=dict(sun_strength=2.5, box_watts=330, fill=0.16, elevation=34))[WHICH]
    rig(cx, cy, max(w, h) * SC, **LIGHT)
    macro = d['macro']; micro = d['micro']
    mm = micro - micro.min(); mm = mm / max(1e-6, mm.max())                              # 0..1 for the bump map
    micro_scale = float(micro.max() - micro.min())
    mat = surface(WHICH.title(), d['albedo'], d['rough'], d.get('metal'), mm, micro_dist=micro_scale, alpha=d.get('alpha'), coat=d.get('coat', 0.0), coat_rough=0.03, sheen=d.get('sheen', 0.0))
    o = height_mesh(WHICH, macro, w, h, d.get('vstep', 1)); o.data.materials.append(mat)
    if d.get('extra') == 'concrete':
        for (px, py) in d['pockets']:
            bpy.ops.mesh.primitive_torus_add(major_radius=13.5 * SC, minor_radius=3.2 * SC, major_segments=64, minor_segments=20, location=(px * SC, (h - py) * SC, (-12.5 + 3.2 + 1.0) * SC), rotation=(np.radians(6), np.radians(-5), 0))
            t = bpy.context.object; bpy.ops.object.shade_smooth()
            t.data.materials.append(material('Loop', (0.12, 0.10, 0.09), 0.55, 0.85))
            bpy.ops.mesh.primitive_cylinder_add(radius=3.0 * SC, depth=15 * SC, location=((px + 17) * SC, (h - py) * SC, (-12.5 + 3.4) * SC), rotation=(0, np.radians(90), 0))
            bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(t.data.materials[0])
    if d.get('wavy'):
        pass
    camera((cx, cy, 10), (cx, cy, 0), ortho=max(w, h) * SC)
    if FLAG == 'debug':
        me = o.data; nz = np.zeros(len(me.polygons) * 3, dtype=np.float32); me.polygons.foreach_get('normal', nz); nz = nz.reshape(-1, 3)
        uvs = np.zeros(len(me.loops) * 2, dtype=np.float32); me.uv_layers[0].data.foreach_get('uv', uvs)
        im = [i for i in bpy.data.images if i.name.endswith('Col')][0]; px = np.zeros(len(im.pixels), dtype=np.float32); im.pixels.foreach_get(px)
        print('MATTER debug polys', len(me.polygons), 'verts', len(me.vertices), 'nz mean', nz[:, 2].mean(), 'uv', uvs.min(), uvs.max(), 'img', im.size[:], px.reshape(-1, 4).mean(0), 'bbox', [tuple(v) for v in (o.bound_box[0], o.bound_box[6])])
        return
    finish(WHICH + '-top', w, h)

def render_side():
    d = BUILD[WHICH](); L = max(d['w'], d['h']); T = d['depth']
    sw, sh = L, T
    f = Face(sw, sh); X, Y = f.X, f.Y; rng = np.random.default_rng(71)
    de = np.minimum(Y, sh - Y)                                   # distance to the top and bottom edge
    if WHICH == 'concrete':
        macro = -1.8 * (1 - smooth(0, 3.0, de)) ** 2 + (f.noise(120, 3, 3, 0.4) - 0.5) * 1.4
        for yb in (sh / 3, 2 * sh / 3): macro -= 1.6 * np.exp(-((Y - yb) / 0.9) ** 2)                 # board joints of the formwork
        micro = (f.noise(2.0, 8, 3) - 0.5) * 0.9 + (f.noise(30, 9, 3, 0.2) - 0.5) * 1.4
        grain = np.sin((Y + 14 * f.noise(60, 11, 3, 0.15)) * 2.6) * 0.22 * (0.4 + f.noise(24, 12, 3, 0.2))   # board grain, runs along the length
        micro += grain
        for k in range(110):
            cx = rng.uniform(2, sw - 2); cy = rng.uniform(2, sh - 2) if rng.random() < .5 else rng.uniform(sh * 0.6, sh - 2)
            r = rng.choice([0.8, 1.2, 1.8, 2.6]); f.stamp(micro, cx, cy, r, rng.uniform(0.5, 1.5))
        col = srgb('#85827b')[None, None, :] * (1 + 0.18 * (f.noise(70, 21, 3, 0.4) - 0.5) + 0.10 * (f.noise(16, 22, 3, 0.4) - 0.5))[..., None]
        col *= (1 - 0.28 * smooth(sh * 0.55, sh, Y) * (0.5 + f.noise(40, 23)))[..., None]            # damp near the ground
        col *= (1 - 0.45 * smooth(0.3, 1.6, np.clip(-micro, 0, 3)))[..., None]
        rough = np.full((f.ny, f.nx), 0.93, dtype=np.float32); metal = None; alpha = None; coat = 0.0
    elif WHICH == 'rubber':
        macro = -1.0 * (1 - smooth(0, 2.2, de)) ** 2 + 0.4 * np.exp(-((Y - sh / 2) / 0.7) ** 2)       # mould seam in the middle
        micro = (f.noise(1.4, 3, 3) - 0.5) * 0.5 + (f.noise(30, 4, 3, 0.2) - 0.5) * 0.4
        col = srgb('#d94e08')[None, None, :] * (1 + 0.12 * (f.noise(40, 5, 3, 0.4) - 0.5))[..., None]
        for c, lo_ in [('#ffb21a', .84), ('#f3e1c4', .88), ('#5a2208', .83)]:
            mk = smooth(lo_ - 0.02, lo_ + 0.06, f.noise(1.1, 7 + int(lo_ * 100), 2)); col = col * (1 - 0.45 * mk[..., None]) + srgb(c)[None, None, :] * 0.45 * mk[..., None]
        col *= (1 - 0.3 * smooth(sh * 0.55, sh, Y))[..., None]
        rough = np.full((f.ny, f.nx), 0.82, dtype=np.float32); metal = None; alpha = None; coat = 0.0
    elif WHICH == 'steel':
        macro = -2.2 * (1 - smooth(0, 3.4, de)) ** 1.5
        micro = (np.sin((X + 3 * f.noise(20, 3, 3, 0.2)) * 9.0) * 0.07 + (f.noise(1.6, 4, 3) - 0.5) * 0.14) * (0.5 + f.noise(18, 5, 3))     # saw and mill marks, vertical
        wear = smooth(5.0, 0.3, de) ** 1.5 * (0.4 + 0.6 * f.noise(6, 6, 3))
        col = srgb('#17181a')[None, None, :] * (1 + 0.4 * (f.noise(30, 7) - 0.5))[..., None]
        col = col * (1 - wear[..., None]) + srgb('#8f9498')[None, None, :] * wear[..., None]
        rough = np.clip(0.42 + 0.15 * (f.noise(10, 8, 3) - 0.5) + 0.2 * wear, 0, 1).astype(np.float32); metal = np.full((f.ny, f.nx), 0.88, dtype=np.float32); alpha = None; coat = 0.0
    else:
        macro = -0.6 * (1 - smooth(0, 1.6, de)) ** 2
        micro = (f.noise(60, 3, 3, 0.4) - 0.5) * 0.3
        yellow = srgb('#ffc20a'); steel = srgb('#1a1b1c')
        chipm = smooth(0.66, 0.74, f.noise(4.5, 61, 4, 0.5)) * smooth(0.0, 0.9, np.ones_like(Y))
        col = yellow[None, None, :] * np.ones((f.ny, f.nx, 3), dtype=np.float32); col = col * (1 - chipm[..., None]) + steel[None, None, :] * chipm[..., None]
        col *= (1 - 0.35 * smooth(sh * 0.6, sh, Y))[..., None] * 1.0
        rough = np.clip(0.1 + 0.7 * chipm, 0, 1).astype(np.float32); metal = (chipm * 0.8).astype(np.float32); alpha = None; coat = 1.0
    start(sw, sh, 96)
    cx, cy = sw * SC / 2, sh * SC / 2
    rig(cx, cy, max(sw, sh) * SC, sun_strength=2.0, box_watts=300, fill=0.45, elevation=62)
    mm = micro - micro.min(); mm = mm / max(1e-6, mm.max())
    mat = surface(WHICH.title() + 'Side', np.clip(col, 0, 1).astype(np.float32), rough, metal, mm, micro_dist=float(micro.max() - micro.min()), coat=coat, coat_rough=0.04)
    o = height_mesh(WHICH + 'Side', macro, sw, sh, 1); o.data.materials.append(mat)
    camera((cx, cy, 10), (cx, cy, 0), ortho=max(sw, sh) * SC)
    finish(WHICH + '-side', sw, sh)

for WHICH in (['concrete', 'rubber', 'steel', 'enamel'] if ARGS[1:2] == ['all'] else ARGS[1].split(',') if len(ARGS) > 1 else ['concrete']):
    for PART in (['top', 'side'] if (ARGS[2:3] == ['both']) else [ARGS[2] if len(ARGS) > 2 else 'top']):
        if PART == 'top': render_top()
        else: render_side()
