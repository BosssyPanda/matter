# A pine plank for the colour part "neighbours": one face (straight tight grain, two small knots, end grain at the top) and its long edge.
#   node scripts/blend.mjs studio/parts/neighbours.py quick     small test, .cache/studio/neighbours/*-q.png
#   node scripts/blend.mjs studio/parts/neighbours.py full      final PNGs in .cache/studio/neighbours (turned into WebP in the shell)
# Real structure, not noise on a fill: growth rings run straight down the plank with uneven spacing, every ring has its own latewood line,
# resin pores run along the grain, the rings bend round two small knots, the top 26 mm is sawn end grain. The light is a real lamp from the top left.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import numpy as np

MODE = ARGS[0] if ARGS else 'quick'
OUT = os.path.join(ROOT, '.cache/studio/neighbours'); os.makedirs(OUT, exist_ok=True)
W, H = 512, 2304            # texels; board is 400 mm wide, 1800 mm long
MMX, MMY = 400.0 / W, 1800.0 / H
rng = np.random.default_rng(23)
X = (np.arange(W)[None, :] + 0.5) * MMX * np.ones((H, 1))
Y = (np.arange(H)[:, None] + 0.5) * MMY * np.ones((1, W))   # row 0 is the top of the board

def vnoise(cy, cx, seed):
    r = np.random.default_rng(seed); gh, gw = int(H / cy) + 3, int(W / cx) + 3; g = r.random((gh, gw))
    ys = np.arange(H) / cy; xs = np.arange(W) / cx; y0 = ys.astype(int); x0 = xs.astype(int)
    fy = ys - y0; fx = xs - x0; fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    a = g[y0][:, x0]; b = g[y0][:, x0 + 1]; c = g[y0 + 1][:, x0]; d = g[y0 + 1][:, x0 + 1]
    return (a * (1 - fx)[None, :] + b * fx[None, :]) * (1 - fy)[:, None] + (c * (1 - fx)[None, :] + d * fx[None, :]) * fy[:, None]

def fbm(cy, cx, seed, octaves=4):
    t = 0; a = 1; s = 0
    for i in range(octaves):
        t = t + a * vnoise(max(1, cy / 2 ** i), max(1, cx / 2 ** i), seed + i * 17); s += a; a *= 0.5
    return t / s

def blur(a, n, axis):
    if n <= 1: return a
    pad = [(0, 0), (0, 0)]; pad[axis] = (n // 2, n - n // 2 - 1)
    p = np.pad(a, pad, mode='reflect'); c = np.cumsum(p, axis=axis, dtype=np.float64)
    z = np.zeros_like(np.take(c, [0], axis=axis)); c = np.concatenate([z, c], axis=axis)
    hi = np.take(c, np.arange(n, a.shape[axis] + n), axis=axis); lo = np.take(c, np.arange(0, a.shape[axis]), axis=axis)
    return ((hi - lo) / n).astype(np.float32)

def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def srgb(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], dtype=np.float32)


# ---------- straight, tight growth rings: the board is cut near the quarter, so the rings are lines, not arches
def knot_field(knots):
    shift = np.zeros((H, W), dtype=np.float32); core = np.zeros((H, W), dtype=np.float32); halo = np.zeros((H, W), dtype=np.float32); rings = np.zeros((H, W), dtype=np.float32)
    for kx, ky, kr, sd in knots:
        dx = X - kx; dy = (Y - ky) / 2.1                                  # a knot is a spindle along the grain
        d = np.sqrt(dx * dx + dy * dy)
        shift += np.sign(dx) * kr * 3.4 * np.exp(-(d / (kr * 3.8)) ** 2) * (1 - np.exp(-(np.abs(dx) / (kr * 0.7)) ** 2))   # the rings are pushed round it
        core = np.maximum(core, smooth(kr * 1.0, kr * 0.62, d))
        halo = np.maximum(halo, np.exp(-((d - kr * 1.25) / (kr * 0.34)) ** 2))
        kp = d / (kr * 0.26); rings = np.maximum(rings, (kp - np.floor(kp)) ** 2 * smooth(kr * 1.0, kr * 0.5, d))
    return shift, core, halo, rings
KNOTS = [(150, 540, 8.4, 3), (312, 1500, 5.8, 5)]
ksh, kcore, khalo, krings = knot_field(KNOTS)

bend = 6.0 * (fbm(900, 150, 11) - 0.5) + 1.4 * (fbm(120, 40, 21) - 0.5) + 2.2 * np.sin(Y / 410.0 + X / 140.0)     # the lines wander a little, never arch
rho = X + bend + ksh
rho = rho + 7.5 * np.sin(rho / 41.0 + 0.8) + 3.4 * np.sin(rho / 15.3 + 2.0)                                        # uneven spacing: wide summer wood next to tight bands
ph = rho / 4.4
ring = np.floor(ph); f = ph - ring
rnd = (np.sin(ring * 12.9898 + 3.7) * 43758.5453) % 1.0
late = f ** 4.5 * (0.55 + 0.8 * rnd)
late = np.maximum(late, np.exp(-((f - 0.97) / 0.035) ** 2) * (0.5 + 0.6 * rnd))                                       # the crisp dark line at the end of each ring
fine = (rho + 0.8 * (fbm(60, 24, 5) - 0.5)) / 1.35; fine = fine - np.floor(fine); late = late + 0.1 * fine ** 2
amp = 0.5 + 0.95 * fbm(1100, 240, 31) + 0.25 * (fbm(300, 60, 8) - 0.5)       # dense dark bands next to pale open stretches
mottle = fbm(240, 110, 63) - 0.5

pores = blur(rng.random((H, W)).astype(np.float32), 15, 0); pores = (pores - pores.mean()) / pores.std()     # resin canals: long thin dashes along the grain
pore_dark = smooth(1.2, 2.5, pores) * (0.4 + 0.6 * late)
fibre = blur(rng.random((H, W)).astype(np.float32), 31, 0); fibre = blur(fibre, 2, 1); fibre = (fibre - fibre.mean()) / fibre.std()
resin = smooth(1.5, 2.9, fibre)
flecks = blur(rng.random((H, W)).astype(np.float32), 3, 1); flecks = (flecks - flecks.mean()) / flecks.std(); fleck = smooth(2.0, 3.2, flecks)

# ---------- colour: pale yellow earlywood, amber latewood, darker resin dashes, brown knots with their own small rings
early = srgb('#ecd29b'); latec = srgb('#b9783a'); pore_c = srgb('#94622d'); knot_c = srgb('#4d2c14'); halo_c = srgb('#8a5428'); resin_c = srgb('#c99a56')
t = np.clip(late * amp * 1.05, 0, 1)[..., None]
col = early[None, None, :] * (1 - t) + latec[None, None, :] * t
col = col * (1 + (mottle * 0.07)[..., None])
col = col * (1 - 0.2 * pore_dark[..., None])
col = col * (1 - resin[..., None] * 0.16) + resin_c[None, None, :] * resin[..., None] * 0.16
col = col * (1 - fleck[..., None] * 0.1)
col = col * (1 - khalo[..., None] * 0.34) + halo_c[None, None, :] * khalo[..., None] * 0.34
kc = knot_c[None, None, :] * (1 - 0.4 * krings[..., None]) + srgb('#7a4a22')[None, None, :] * 0.4 * krings[..., None]
col = col * (1 - kcore[..., None] * 0.95) + kc * kcore[..., None] * 0.95

# a hairline check (a short drying crack) running out of the upper knot along the grain
crack = np.exp(-((X - (150 + 2.4 * np.sin(Y / 17.0))) / 0.7) ** 2) * smooth(560, 620, Y) * smooth(780, 700, Y)
col = col * (1 - 0.5 * crack[..., None]) + knot_c[None, None, :] * 0.5 * crack[..., None]

# ---------- sawn end grain across the top 26 mm: darker, thirsty, shallow arcs from the log, a rounded arris under it
TOP = 26.0
endr = np.sqrt((X - 215.0) ** 2 + (Y * 0.9 + 330.0) ** 2) ; ep = endr / 4.4 + 0.9 * (fbm(40, 30, 9) - 0.5); ering = np.floor(ep); ef = ep - ering
erand = (np.sin(ering * 7.77) * 43758.5453) % 1.0; elate = ef ** 3.0 * (0.5 + 0.8 * erand)
epores = smooth(1.0, 2.2, (lambda a: (a - a.mean()) / a.std())(blur(rng.random((H, W)).astype(np.float32), 3, 1)))
end_mask = smooth(TOP + 0.8, TOP - 0.8, Y)
ecolr = srgb('#d9b07a')[None, None, :] * (1 - np.clip(elate * 0.95, 0, 1)[..., None]) + srgb('#96602e')[None, None, :] * np.clip(elate * 0.95, 0, 1)[..., None]
ecolr = ecolr * (1 - 0.16 * epores[..., None])
col = col * (1 - end_mask[..., None]) + ecolr * end_mask[..., None]
arris = np.exp(-((Y - TOP) / 0.9) ** 2)
col = col * (1 - 0.35 * arris[..., None]) + knot_c[None, None, :] * 0.35 * arris[..., None] * 0.3
topline = np.exp(-(Y / 1.1) ** 2)
col = col * (1 + 0.18 * topline[..., None])

# ---------- the long edges of the plank: a lit left arris and a shaded right one
lit = np.exp(-(X / 2.2) ** 2); dim = np.exp(-((400.0 - X) / 3.4) ** 2)
col = col * (1 + 0.2 * lit[..., None]) ; col = col * (1 - 0.36 * dim[..., None])
col = np.clip(col, 0, 1)

# ---------- height: latewood stands a hair proud after sanding, pores and cracks are pits, knots sit a touch hard, end grain is rougher
sand = blur(rng.random((H, W)).astype(np.float32), 25, 1); sand = (sand - sand.mean()) / sand.std()
buckle = fbm(900, 330, 3) - 0.5
rough_end = (rng.random((H, W)).astype(np.float32) - 0.5)
height = 0.42 * late * amp - 1.0 * pore_dark + 0.16 * sand + 0.5 * buckle + 0.35 * kcore - 1.8 * crack - 0.4 * khalo
height = height + end_mask * (0.5 * rough_end - 0.9) - 1.2 * arris
height = height - 5.0 * np.exp(-(X / 2.6) ** 2) * 0 
height = height - height.min(); height = height / height.max()
print('MATTER maps colour nan', np.isnan(col).any(), 'mean', col.mean(axis=(0, 1)), 'height nan', np.isnan(height).any())

def put(name, arr, data=False):
    im = bpy.data.images.new(name, W, H, alpha=True, float_buffer=True, is_data=data)
    im.colorspace_settings.name = 'Non-Color' if data else 'Linear Rec.709'      # before the pixels: changing it later wipes them
    a = np.ones((H, W, 4), dtype=np.float32)
    if arr.ndim == 2: a[..., :3] = arr[..., None]
    else: a[..., :3] = arr if data else np.where(arr <= 0.04045, arr / 12.92, ((arr + 0.055) / 1.055) ** 2.4)
    im.pixels.foreach_set(np.flipud(a).ravel()); im.update()
    return im
# ---------- the board, lit from the top left (fresh() wipes the file, so the images are made after it)
s = fresh(W, H, samples=24 if MODE == 'quick' else 160, bounces=3)
colour_img = put('PlyColour', col.astype(np.float32)); height_img = put('PlyHeight', height.astype(np.float32), True)
s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.view_settings.exposure = -0.2
sky((0.80, 0.86, 0.95), 0.55)
sun(elevation=33, azimuth=135, strength=4.4, softness=1.4, color=(1.0, 0.95, 0.88))
m = bpy.data.materials.new('Pine'); m.use_nodes = True; t_ = m.node_tree; n = t_.nodes; bs = n['Principled BSDF']
ci = n.new('ShaderNodeTexImage'); ci.image = colour_img; ci.interpolation = 'Linear'; ci.extension = 'EXTEND'
hi = n.new('ShaderNodeTexImage'); hi.image = height_img; hi.interpolation = 'Linear'; hi.extension = 'EXTEND'
bm = n.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 1.0; bm.inputs['Distance'].default_value = 0.0013
t_.links.new(hi.outputs['Color'], bm.inputs['Height']); t_.links.new(bm.outputs['Normal'], bs.inputs['Normal']); t_.links.new(ci.outputs['Color'], bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value = 0.66; bs.inputs['Specular IOR Level'].default_value = 0.45
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0)); p = bpy.context.object; p.scale = (0.4, 1.8, 1); p.data.materials.append(m)
camera((0, 0, 4.0), (0, 0, 0), ortho=1.8)
if MODE == 'quick': quick(100, 24)
save(os.path.join(OUT, 'board-q.png' if MODE == 'quick' else 'board.png'))

# ---------- the long edge: solid pine seen from the side, the rings of a plank cross-cut as lines running the length. 64 texels across 18 mm.
EW = 64
ey = (np.arange(H)[:, None] + 0.5) * MMY * np.ones((1, EW)); ez = (np.arange(EW)[None, :] + 0.5) * (18.0 / EW) * np.ones((H, 1))
r2 = np.random.default_rng(9)
ebend = 1.6 * np.sin(ey / 260.0) + 1.1 * np.sin(ey / 77.0 + 1.0)
er = ez + ebend + 0.8 * np.sin((ez + 3.0) / 1.9 + ey / 400.0)
eph = (er + 3.1) / 3.3; efl = np.floor(eph); eff = eph - efl
ernd = (np.sin(efl * 9.1) * 43758.5453) % 1.0
elt = eff ** 4.0 * (0.5 + 0.7 * ernd) + np.exp(-((eff - 0.97) / 0.05) ** 2) * 0.5
ecol = srgb('#e3c58e')[None, None, :] * (1 - np.clip(elt, 0, 1)[..., None]) + srgb('#a96b32')[None, None, :] * np.clip(elt, 0, 1)[..., None]
epr = blur(r2.random((H, EW)).astype(np.float32), 15, 0); epr = (epr - epr.mean()) / epr.std(); ecol = ecol * (1 - 0.2 * smooth(1.2, 2.5, epr)[..., None])
ecol = ecol * (1 - 0.12 * (ez / 18.0)[..., None])
ecol = np.clip(ecol, 0, 1)
print('MATTER edge nan', np.isnan(ecol).any(), ecol.mean(axis=(0, 1)))
ei = bpy.data.images.new('PineEdge', EW, H, alpha=True); ea = np.ones((H, EW, 4), dtype=np.float32); ea[..., :3] = ecol
ei.pixels.foreach_set(np.flipud(ea).ravel()); ei.update()
ei.filepath_raw = os.path.join(OUT, 'edge.png'); ei.file_format = 'PNG'; ei.save()
print('MATTER saved', os.path.join(OUT, 'edge.png'))
