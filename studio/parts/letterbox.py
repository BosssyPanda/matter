# Front door, letterbox, numerals, enamel plates and flap for "Through the letterbox". Seen dead straight, one lamp at the top left, a big cool sky on the right.
# node scripts/blend.mjs studio/parts/letterbox.py <shade|gloss|furn|flap|compose|all> [quick] [noflap]
# Runs from scratch: the two masks (numerals, flap letters) are made by the node helper written below, set in Young Serif.
# CPU rendering on purpose (Cycles, 6 threads). Everything in metres; the door is the XZ plane, the camera stands at y = -3.2 and looks along +y.
# The door is delivered as THREE pictures so the paint can be any colour: shade (grey light, multiplied by the paint), gloss (reflections only, laid on with screen) and brass (everything metal and enamel, on top).
import sys, os, math, subprocess, json
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import numpy as np

WHAT = ARGS[0] if ARGS else 'compose'
QUICK = 'quick' in ARGS
HALF = 'half' in ARGS
OUT = os.path.join(ROOT, 'public/assets/parts/letterbox')
TMP = os.path.join(ROOT, '.cache/letterbox-scratch')
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)

MASKS_MJS = r"""
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
const [tmp, root] = process.argv.slice(2);
const { withBrowser } = await import(pathToFileURL(root + '/scripts/browser.mjs').href);
const woff = readFileSync(root + '/public/fonts/young-serif.woff2').toString('base64');
const shot = async (page, text, size, spacing) => {
  await page.setContent(`<style>@font-face{font-family:YS;src:url(data:font/woff2;base64,${woff}) format("woff2")}html,body{margin:0;background:#000}div{width:3200px;height:900px;display:flex;align-items:center;justify-content:center;color:#fff;font:${size}px YS;font-variant-numeric:lining-nums;letter-spacing:${spacing}em;white-space:nowrap}</style><div>${text}</div>`);
  await page.evaluate((sz) => document.fonts.load(sz + 'px YS', '14LETTERS'), size); await page.evaluate(() => document.fonts.ready);
  return page.screenshot({ clip: { x: 0, y: 0, width: 3200, height: 900 } });
};
const bbox = async (png) => {
  const { data, info } = await sharp(png).greyscale().raw().toBuffer({ resolveWithObject: true });
  let x0 = info.width, x1 = 0, y0 = info.height, y1 = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[y * info.width + x] > 128) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
};
const make = async (page, name, text, spacing, by, target, W, H) => {
  const b0 = await bbox(await shot(page, text, 400, spacing));
  const size = Math.round(400 * target / (by === 'h' ? b0.height : b0.width));
  const png = await shot(page, text, size, spacing); const b = await bbox(png);
  const crop = await sharp(png).extract(b).png().toBuffer();
  await sharp({ create: { width: W, height: H, channels: 3, background: '#000' } }).composite([{ input: crop, left: Math.round((W - b.width) / 2), top: Math.round((H - b.height) / 2) }]).png().toFile(tmp + '/' + name);
  console.log('MATTER mask', name, size, b.width, b.height);
};
await withBrowser(async (browser) => {
  const ctx = await browser.newContext({ viewport: { width: 3200, height: 900 } }); const page = await ctx.newPage();
  await make(page, 'num.png', '14', 0, 'h', 455, 759, 680);
  await make(page, 'letters.png', 'LETTERS', 0.12, 'w', 1500, 1760, 344);
  await ctx.close();
});
"""
def ensure_masks():
    if all(os.path.exists(os.path.join(TMP, n)) for n in ('num.png', 'letters.png')): return
    p = os.path.join(TMP, 'masks.mjs'); open(p, 'w').write(MASKS_MJS)
    r = subprocess.run(['node', p, TMP, ROOT], capture_output=True, text=True); print(r.stdout, r.stderr[-600:], flush=True)
    if r.returncode: raise RuntimeError('masks failed')
ensure_masks()
W, H = 1728, 1152                  # 1440 x 960 design units at 1.2 px each; 1 m = 1440 render px = 1200 design px
CAMZ = 3.2
CX, CZ = 0.12, -0.0825             # letterbox plate centre
PW, PH = 0.40, 0.115               # plate
AX, AH = 0.30, 0.044               # aperture
AZC = -0.083                       # aperture centre height
ZH = -0.054                        # hinge axis height
FL, FW = 0.068, 0.32               # flap length, width
NUMC = (0.12, 0.062)               # numerals centre
PLATE_A = dict(cx=0.472, cz=0.058, w=0.19, h=0.085)   # address plate
PLATE_B = dict(cx=0.472, cz=-0.082, w=0.19, h=0.10)   # hours plate
ANGLES = [0, 4, 9, 15, 22, 30, 38, 46, 54, 62, 70, 78]

# ------------------------------------------------------------------ node helpers
def N(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def L(t, a, b): t.links.new(a, b)
def M(t, op, a=None, b=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    for i, v in ((0, a), (1, b)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: L(t, v, n.inputs[i])
    return n.outputs[0]
def RANGE(t, v, a, b, c=0.0, d=1.0, smooth=False):
    n = N(t, 'ShaderNodeMapRange'); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b; n.inputs['To Min'].default_value = c; n.inputs['To Max'].default_value = d; n.clamp = True
    if smooth: n.interpolation_type = 'SMOOTHSTEP'
    L(t, v, n.inputs['Value']); return n.outputs['Result']
def SEP(t, vec):
    s = N(t, 'ShaderNodeSeparateXYZ'); L(t, vec, s.inputs[0]); return s.outputs[0], s.outputs[1], s.outputs[2]
def MIXC(t, fac, a, b):
    n = N(t, 'ShaderNodeMix', data_type='RGBA')
    if isinstance(fac, (int, float)): n.inputs['Factor'].default_value = fac
    else: L(t, fac, n.inputs['Factor'])
    for k, v in (('A', a), ('B', b)):
        if isinstance(v, tuple): n.inputs[k].default_value = (*v, 1) if len(v) == 3 else v
        else: L(t, v, n.inputs[k])
    return n.outputs['Result']
def NOISE(t, vec, scale, det=3, rg=0.55, mp_scale=(1, 1, 1), loc=(0, 0, 0)):
    mp = N(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = mp_scale; mp.inputs['Location'].default_value = loc; L(t, vec, mp.inputs['Vector'])
    n = N(t, 'ShaderNodeTexNoise', Scale=scale, Detail=det, Roughness=rg); L(t, mp.outputs['Vector'], n.inputs['Vector']); return n.outputs['Fac']

def srgb(c):
    c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
def blur(a, sigma):
    h, w = a.shape; fy = np.fft.fftfreq(h)[:, None]; fx = np.fft.rfftfreq(w)[None, :]
    return np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * sigma ** 2 * (fx ** 2 + fy ** 2)), s=(h, w)).astype(np.float32)
def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def load_gray(path):
    img = bpy.data.images.load(path); img.colorspace_settings.name = 'Non-Color'
    a = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)[..., 0]; w, h = img.size; bpy.data.images.remove(img)
    return a[::-1].copy()   # row 0 = top
def to_image(name, arr):
    h, w = arr.shape
    img = bpy.data.images.new(name, w, h, alpha=False, float_buffer=False); img.colorspace_settings.name = 'Non-Color'
    rgba = np.empty((h, w, 4), np.float32); rgba[..., 0] = rgba[..., 1] = rgba[..., 2] = arr[::-1]; rgba[..., 3] = 1
    img.pixels.foreach_set(rgba.ravel()); img.pack(); return img

# ------------------------------------------------------------------ the door as a height field
GX0, GX1, GZ0, GZ1 = -0.65, 0.65, -0.45, 0.45
# two columns of panels on the left, a wide hanging stile on the right: the enamel plates sit completely on it
PANELS = [(-0.50, -0.14, 0.14, 0.64), (-0.06, 0.30, 0.14, 0.64), (-0.50, -0.14, -0.64, -0.20), (-0.06, 0.30, -0.64, -0.20)]
RAILX = (-0.50, 0.30)
# ogee, fillet, quirk, sunk bevel, raised field: one clean profile all round
KD = [0, .002, .008, .012, .016, .018, .021, .050, .080, .100, .130]
KH = [0, .0003, .0040, .0052, .0050, -.0030, -.0115, -.0125, -.0040, .0020, .0025]
CHIP = (0.205, -0.2085, 0.0013)    # one tiny chip on a moulding edge

def cos_interp(d, kd, kh):
    kd = np.array(kd); kh = np.array(kh)
    i = np.clip(np.searchsorted(kd, d, 'right') - 1, 0, len(kd) - 2)
    t = np.clip((d - kd[i]) / (kd[i + 1] - kd[i]), 0, 1); s = (1 - np.cos(np.pi * t)) / 2
    return kh[i] + (kh[i + 1] - kh[i]) * s

def door_field(nxv, nyv):
    xs = np.linspace(GX0, GX1, nxv, dtype=np.float32); zs = np.linspace(GZ0, GZ1, nyv, dtype=np.float32)
    X, Z = np.meshgrid(xs, zs)
    h = np.zeros_like(X); hor = np.zeros_like(X); mould = np.zeros_like(X)
    hor[(X > RAILX[0]) & (X < RAILX[1]) & (Z > -0.20) & (Z < 0.14)] = 1.0
    for (x0, x1, z0, z1) in PANELS:
        dl, dr, db, dt = X - x0, x1 - X, Z - z0, z1 - Z
        ds = np.stack([dl, dr, db, dt]); srt = np.sort(ds, axis=0); d = srt[0]
        inside = d > 0
        h = np.where(inside, cos_interp(np.maximum(d, 0), KD, KH), h).astype(np.float32)
        # the mitre: a hairline along the diagonal of every corner
        gap = srt[1] - srt[0]
        h -= (0.00030 * np.exp(-(gap / 0.0007) ** 2) * (d < 0.05) * inside).astype(np.float32)
        along_h = (np.minimum(db, dt) <= np.minimum(dl, dr))
        hor = np.where(inside & (d < 0.1), along_h.astype(np.float32), hor)
        hor = np.where(inside & (d >= 0.1), 0.0, hor)
        mould = np.maximum(mould, (inside & (d < 0.115)).astype(np.float32))
    # joints where the rails meet the stiles: a hairline filled with paint
    for jx in RAILX:
        band = (Z > -0.20) & (Z < 0.14)
        h -= (0.00045 * np.exp(-((X - jx) ** 2) / (2 * 0.0009 ** 2)) * band).astype(np.float32)
    # a few tiny paint runs that start in the groove
    rng = np.random.RandomState(7)
    runs = [(rng.uniform(-0.46, 0.26), 0.163 + rng.uniform(-.001, .001), rng.uniform(0.008, 0.016)) for k in range(3)] + [(rng.uniform(-0.46, 0.26), 0.224, rng.uniform(0.006, 0.012)) for k in range(2)]
    for (rx, rz, ln) in runs:
        dx = X - rx; dz = rz - Z; s_ = np.clip(dz / ln, 0, 1)
        ridge = 0.00030 * np.exp(-dx ** 2 / (2 * (0.0011 + 0.0006 * s_) ** 2)) * (0.35 + 0.65 * s_) * ((dz > 0) & (dz < ln))
        blob = 0.00045 * np.exp(-(dx ** 2 + (dz - ln) ** 2) / (2 * 0.0017 ** 2))
        h += (ridge + blob).astype(np.float32)
    # the chip: a small dent on the edge of one moulding
    cx, cz, cr = CHIP
    h -= (0.00060 * np.exp(-((X - cx) ** 2 + (Z - cz) ** 2) / (2 * cr ** 2))).astype(np.float32)
    h = blur(h, 0.8)    # thick old paint, soft edges, the mitre stays a line
    return X, Z, h, hor, blur(mould, 3.0)

def wear_map():
    """Soft scuffs under the letterbox and the chip, as a picture: 1 = scuffed."""
    X0, X1, Z0, Z1 = -0.12, 0.34, -0.28, -0.12; ppm = 3000
    w, h = int((X1 - X0) * ppm), int((Z1 - Z0) * ppm); acc = np.zeros((h, w), np.float32)
    def seg(cx, cz, ln, ang, amp):
        n = int(ln * ppm * 1.5) + 2; t = np.linspace(-ln / 2, ln / 2, n)
        x = (cx - X0 + np.cos(ang) * t) * ppm; y = (Z1 - (cz + np.sin(ang) * t)) * ppm
        fade = np.sin(np.pi * np.linspace(0, 1, n)) ** 0.6
        xi = np.clip(np.rint(x).astype(int), 0, w - 1); yi = np.clip(np.rint(y).astype(int), 0, h - 1)
        np.maximum.at(acc, (yi, xi), (amp * fade).astype(np.float32))
    for (cx, cz, ln, deg, amp) in ((-0.01, -0.168, 0.045, -6, 0.55), (0.10, -0.180, 0.060, 3, 0.62), (0.19, -0.160, 0.038, -12, 0.50), (0.26, -0.186, 0.050, 8, 0.58)):
        seg(cx, cz, ln, math.radians(deg), amp)
    acc = np.clip(blur(acc, 4.0) * 9.0, 0, 0.7)
    yy, xx = np.mgrid[0:h, 0:w]; px = X0 + xx / ppm; pz = Z1 - yy / ppm
    chip = np.exp(-((px - CHIP[0]) ** 2 + (pz - CHIP[1]) ** 2) / (2 * 0.0016 ** 2)).astype(np.float32)
    return np.clip(acc + chip, 0, 1), (X0, X1, Z0, Z1)

def make_door():
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=1300, y_subdivisions=900, size=2)
    o = bpy.context.object; o.name = 'Door'; me = o.data
    n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(n, 3)
    nxv = len(np.unique(np.round(co[:, 0], 4))); nyv = len(np.unique(np.round(co[:, 1], 4)))
    X, Z, h, hor, mould = door_field(nxv, nyv)
    ux = (co[:, 0] - co[:, 0].min()) / np.ptp(co[:, 0]); uy = (co[:, 1] - co[:, 1].min()) / np.ptp(co[:, 1])
    ix = np.rint(ux * (nxv - 1)).astype(int); iy = np.rint(uy * (nyv - 1)).astype(int)
    co[:, 0] = X[iy, ix]; co[:, 1] = Z[iy, ix]; co[:, 2] = h[iy, ix]
    me.vertices.foreach_set('co', co.ravel()); me.update()
    at = me.color_attributes.new('hor', 'FLOAT_COLOR', 'POINT'); v = np.repeat(blur(hor, 1.5)[iy, ix][:, None], 4, axis=1).astype(np.float32); v[:, 3] = 1
    at.data.foreach_set('color', v.ravel())
    at2 = me.color_attributes.new('mould', 'FLOAT_COLOR', 'POINT'); v2 = np.repeat(mould[iy, ix][:, None], 4, axis=1).astype(np.float32); v2[:, 3] = 1
    at2.data.foreach_set('color', v2.ravel())
    o.rotation_euler = (math.pi / 2, 0, 0)
    bpy.ops.object.shade_smooth()
    return o

# ------------------------------------------------------------------ materials
def gauss(t, x, z, cx, cz, rx, rz):
    dx = M(t, 'DIVIDE', M(t, 'SUBTRACT', x, cx), rx); dz = M(t, 'DIVIDE', M(t, 'SUBTRACT', z, cz), rz)
    q = M(t, 'ADD', M(t, 'MULTIPLY', dx, dx), M(t, 'MULTIPLY', dz, dz))
    return M(t, 'POWER', 2.718, M(t, 'MULTIPLY', q, -1.0))

def door_bump(t, wear_img, box):
    tc = N(t, 'ShaderNodeTexCoord'); obj = tc.outputs['Object']
    hor = N(t, 'ShaderNodeAttribute', attribute_name='hor', attribute_type='GEOMETRY').outputs['Fac']
    mould = N(t, 'ShaderNodeAttribute', attribute_name='mould', attribute_type='GEOMETRY').outputs['Fac']
    flat = M(t, 'SUBTRACT', 1.0, mould)
    # brush marks: along the wood, 0.02 mm deep, only on the flat parts; none on the mouldings
    sh = NOISE(t, obj, 1.0, 3, 0.6, (4, 420, 1), (3.1, 1.7, 0)); sv = NOISE(t, obj, 1.0, 3, 0.6, (420, 4, 1), (8.3, 2.2, 0))
    streak = M(t, 'ADD', M(t, 'MULTIPLY', sh, hor), M(t, 'MULTIPLY', sv, M(t, 'SUBTRACT', 1.0, hor)))
    brush = M(t, 'MULTIPLY', streak, flat)
    peel = NOISE(t, obj, 520.0, 1, 0.5)
    mp = N(t, 'ShaderNodeMapping'); x0, x1, z0, z1 = box
    mp.inputs['Scale'].default_value = (1 / (x1 - x0), 1 / (z1 - z0), 1); mp.inputs['Location'].default_value = (-x0 / (x1 - x0), -z0 / (z1 - z0), 0); L(t, obj, mp.inputs['Vector'])
    im = N(t, 'ShaderNodeTexImage'); im.image = wear_img; im.extension = 'CLIP'; im.interpolation = 'Linear'; L(t, mp.outputs['Vector'], im.inputs['Vector'])
    scr = im.outputs['Color']
    x, y, z = SEP(t, obj)
    # a rubbed, slightly duller patch below the flap and round the number
    w1 = gauss(t, x, y, CX, CZ - 0.075, 0.20, 0.060); w2 = gauss(t, x, y, NUMC[0], NUMC[1], 0.115, 0.065)
    wear = M(t, 'MULTIPLY', M(t, 'MAXIMUM', w1, w2), RANGE(t, NOISE(t, obj, 9.0, 2), 0.2, 0.8, 0.6, 1.0))
    height = M(t, 'ADD', brush, M(t, 'MULTIPLY', peel, 0.4))
    bump = N(t, 'ShaderNodeBump', Strength=1.0, Distance=0.00002); L(t, height, bump.inputs['Height'])
    return bump.outputs['Normal'], scr, wear, (x, y), brush

def door_material(kind, wear_img, box):
    m = bpy.data.materials.new('Door-' + kind); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial')
    normal, scr, wear, (x, y), brush = door_bump(t, wear_img, box)
    if kind == 'shade':
        d = N(t, 'ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = (0.8, 0.8, 0.8, 1); L(t, normal, d.inputs['Normal']); L(t, d.outputs[0], out.inputs['Surface']); return m
    b = N(t, 'ShaderNodeBsdfPrincipled'); b.inputs['IOR'].default_value = 1.5
    if kind == 'gloss':
        # lacquer on black: only the clear coat shows, nothing else
        b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Specular IOR Level'].default_value = 0.0; b.inputs['Roughness'].default_value = 0.5
        b.inputs['Coat Weight'].default_value = 1.0; b.inputs['Coat IOR'].default_value = 1.5
        cr = M(t, 'ADD', 0.10, M(t, 'ADD', M(t, 'MULTIPLY', wear, 0.20), M(t, 'ADD', M(t, 'MULTIPLY', scr, 0.18), M(t, 'MULTIPLY', brush, 0.025))))
        L(t, cr, b.inputs['Coat Roughness']); L(t, normal, b.inputs['Normal']); L(t, normal, b.inputs['Coat Normal'])
        # scuffed and rubbed paint is a little paler, whatever the light
        b.inputs['Emission Color'].default_value = (1, 1, 1, 1); L(t, M(t, 'ADD', M(t, 'MULTIPLY', wear, 0.006), M(t, 'MULTIPLY', scr, 0.030)), b.inputs['Emission Strength'])
        L(t, b.outputs[0], out.inputs['Surface']); return m
    # furn: the door is only here to give the brass red light to bounce; the camera sees through it, except in the slot
    b.inputs['Base Color'].default_value = (0.13, 0.006, 0.008, 1); b.inputs['Roughness'].default_value = 0.06; L(t, normal, b.inputs['Normal'])
    real = b.outputs[0]
    hole = M(t, 'MULTIPLY', M(t, 'LESS_THAN', M(t, 'ABSOLUTE', M(t, 'SUBTRACT', x, CX)), AX / 2 + 0.005), M(t, 'LESS_THAN', M(t, 'ABSOLUTE', M(t, 'SUBTRACT', y, AZC)), AH / 2 + 0.006))
    cam_look = N(t, 'ShaderNodeMixShader'); L(t, hole, cam_look.inputs[0]); L(t, N(t, 'ShaderNodeHoldout').outputs[0], cam_look.inputs[1]); L(t, N(t, 'ShaderNodeBsdfTransparent').outputs[0], cam_look.inputs[2])
    lp = N(t, 'ShaderNodeLightPath'); fin = N(t, 'ShaderNodeMixShader'); L(t, lp.outputs['Is Camera Ray'], fin.inputs[0]); L(t, real, fin.inputs[1]); L(t, cam_look.outputs[0], fin.inputs[2])
    L(t, fin.outputs[0], out.inputs['Surface']); return m

def proxy_material(cut=False):
    m = bpy.data.materials.new('Proxy'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); d = N(t, 'ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = (0.0, 0.0, 0.0, 1)
    if cut:
        g = N(t, 'ShaderNodeNewGeometry'); _, _, z = SEP(t, N(t, 'ShaderNodeTexCoord').outputs['Object'])
        mx = N(t, 'ShaderNodeMixShader'); L(t, M(t, 'GREATER_THAN', z, 0.0004), mx.inputs[0]); L(t, N(t, 'ShaderNodeBsdfTransparent').outputs[0], mx.inputs[1]); L(t, d.outputs[0], mx.inputs[2]); L(t, mx.outputs[0], out.inputs['Surface'])
    else: L(t, d.outputs[0], out.inputs['Surface'])
    return m

def brass_material(lip=False, face=False, tone=1.0, cut=False):
    m = bpy.data.materials.new('Brass'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); b = N(t, 'ShaderNodeBsdfPrincipled')
    tc = N(t, 'ShaderNodeTexCoord'); obj = tc.outputs['Object']
    if cut:
        _, _, cz_ = SEP(t, obj); mx_ = N(t, 'ShaderNodeMixShader'); L(t, M(t, 'GREATER_THAN', cz_, 0.0004), mx_.inputs[0]); L(t, N(t, 'ShaderNodeBsdfTransparent').outputs[0], mx_.inputs[1]); L(t, b.outputs[0], mx_.inputs[2]); L(t, mx_.outputs[0], out.inputs['Surface'])
    else: L(t, b.outputs[0], out.inputs['Surface'])
    bev = N(t, 'ShaderNodeBevel'); bev.samples = 6; bev.inputs['Radius'].default_value = 0.0013
    geo = N(t, 'ShaderNodeNewGeometry')
    dt = N(t, 'ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(t, geo.outputs['Normal'], dt.inputs[0]); L(t, bev.outputs[0], dt.inputs[1])
    edge = RANGE(t, dt.outputs['Value'], 0.995, 0.93)
    ao = N(t, 'ShaderNodeAmbientOcclusion'); ao.samples = 6; ao.inputs['Distance'].default_value = 0.010; ao.only_local = False
    corner = M(t, 'SUBTRACT', 1.0, ao.outputs['AO'])
    blot = NOISE(t, obj, 38.0, 4, 0.6); fine = NOISE(t, obj, 700.0, 2, 0.5); scratch = NOISE(t, obj, 1.0, 2, 0.6, (60, 900, 6), (1.7, 3.3, 0.5)) if True else None
    tar = M(t, 'ADD', M(t, 'MULTIPLY', corner, 1.0), M(t, 'MULTIPLY', RANGE(t, blot, 0.35, 0.75), 0.34))
    bright = M(t, 'ADD', M(t, 'MULTIPLY', edge, 1.1), 0.22)
    lipw = None
    if lip:
        _, ly_, lz = SEP(t, obj); lipw = RANGE(t, ly_ if face else lz, 0.004, -0.0325, 0.0, 1.0, True)
        bright = M(t, 'ADD', bright, M(t, 'MULTIPLY', lipw, 0.9))
    mk = N(t, 'ShaderNodeAttribute', attribute_name='m', attribute_type='GEOMETRY').outputs['Fac'] if face else None
    f = M(t, 'ADD', M(t, 'SUBTRACT', 0.47, M(t, 'MULTIPLY', tar, 0.75)), M(t, 'MULTIPLY', bright, 0.55)); f = M(t, 'ADD', f, M(t, 'MULTIPLY', RANGE(t, blot, 0.45, 0.65, -0.05, 0.12), 1.0)); f = M(t, 'ADD', f, M(t, 'MULTIPLY', RANGE(t, fine, 0.3, 0.7, -0.06, 0.06), 1.0))
    if face:   # raised letters and ring: polished flat tops; everything round them is dark patina
        f = M(t, 'ADD', M(t, 'MULTIPLY', M(t, 'MULTIPLY', f, 0.24), M(t, 'SUBTRACT', 1.0, mk)), M(t, 'MULTIPLY', mk, 0.95))
    f = RANGE(t, f, 0.0, 1.0)
    dark = (0.20, 0.085, 0.030); mid = (0.62, 0.36, 0.105); hi = (0.97, 0.72, 0.30)
    c1 = MIXC(t, RANGE(t, f, 0.0, 0.5), dark, mid); col = MIXC(t, RANGE(t, f, 0.45, 1.0), c1, hi)
    L(t, col, b.inputs['Base Color']); b.inputs['Metallic'].default_value = 1.0
    rough = M(t, 'ADD', M(t, 'MULTIPLY', tar, 0.34), M(t, 'ADD', M(t, 'MULTIPLY', M(t, 'SUBTRACT', 1.0, edge), 0.0), 0.16)); rough = M(t, 'ADD', rough, M(t, 'MULTIPLY', RANGE(t, fine, 0.3, 0.7, -0.05, 0.07), 1.0))
    if lipw is not None: rough = M(t, 'SUBTRACT', rough, M(t, 'MULTIPLY', lipw, 0.10))
    if face: rough = M(t, 'ADD', M(t, 'MULTIPLY', rough, M(t, 'SUBTRACT', 1.0, mk)), M(t, 'ADD', M(t, 'MULTIPLY', M(t, 'SUBTRACT', 1.0, mk), 0.22), M(t, 'MULTIPLY', mk, 0.30)))
    L(t, M(t, 'MAXIMUM', rough, 0.07), b.inputs['Roughness'])
    hb = M(t, 'ADD', M(t, 'MULTIPLY', scratch, 0.45), M(t, 'MULTIPLY', fine, 0.25))
    bump = N(t, 'ShaderNodeBump', Strength=0.55, Distance=0.00035); L(t, hb, bump.inputs['Height']); L(t, bump.outputs['Normal'], b.inputs['Normal'])
    return m

def enamel_material(w, h):
    m = bpy.data.materials.new('Enamel'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); b = N(t, 'ShaderNodeBsdfPrincipled'); L(t, b.outputs[0], out.inputs['Surface'])
    obj = N(t, 'ShaderNodeTexCoord').outputs['Object']; x, _, z = SEP(t, obj)
    d = M(t, 'MINIMUM', M(t, 'SUBTRACT', w / 2, M(t, 'ABSOLUTE', x)), M(t, 'SUBTRACT', h / 2, M(t, 'ABSOLUTE', z)))
    line = M(t, 'SUBTRACT', RANGE(t, d, 0.0066, 0.0072), RANGE(t, d, 0.0092, 0.0098))
    nz = NOISE(t, obj, 160.0, 3, 0.6); nz2 = NOISE(t, obj, 24.0, 3, 0.6)
    chip = M(t, 'MULTIPLY', RANGE(t, M(t, 'ADD', nz, M(t, 'MULTIPLY', nz2, 0.6)), 1.12, 1.19), RANGE(t, d, 0.0105, 0.0030))
    ring = M(t, 'MULTIPLY', RANGE(t, M(t, 'ADD', nz, M(t, 'MULTIPLY', nz2, 0.6)), 1.04, 1.12), RANGE(t, d, 0.012, 0.0030))
    blue = (0.003, 0.016, 0.075); white = (0.78, 0.80, 0.78); iron = (0.014, 0.013, 0.013); rust = (0.30, 0.095, 0.030)
    c = MIXC(t, line, blue, white); c = MIXC(t, ring, c, rust); c = MIXC(t, chip, c, iron)
    L(t, c, b.inputs['Base Color']); b.inputs['IOR'].default_value = 1.5
    L(t, M(t, 'ADD', 0.05, M(t, 'MULTIPLY', chip, 0.55)), b.inputs['Roughness']); L(t, M(t, 'SUBTRACT', 1.0, chip), b.inputs['Coat Weight']); b.inputs['Coat Roughness'].default_value = 0.03
    bump = N(t, 'ShaderNodeBump', Strength=0.5, Distance=0.0004); L(t, M(t, 'ADD', M(t, 'MULTIPLY', chip, -1.0), M(t, 'MULTIPLY', nz2, 0.2)), bump.inputs['Height']); L(t, bump.outputs['Normal'], b.inputs['Normal'])
    return m

def emission_material(name, color, strength):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); e = N(t, 'ShaderNodeEmission'); e.inputs['Color'].default_value = (*color, 1); e.inputs['Strength'].default_value = strength
    L(t, e.outputs[0], out.inputs['Surface']); return m

def hall_material():
    m = bpy.data.materials.new('Hall'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); e = N(t, 'ShaderNodeEmission'); L(t, e.outputs[0], out.inputs['Surface'])
    _, _, z = SEP(t, N(t, 'ShaderNodeTexCoord').outputs['Object']); x, _, _ = SEP(t, N(t, 'ShaderNodeTexCoord').outputs['Object'])
    g = RANGE(t, M(t, 'ADD', M(t, 'MULTIPLY', z, 1.0), M(t, 'MULTIPLY', M(t, 'ABSOLUTE', x), -0.25)), -0.5, 0.5)
    L(t, MIXC(t, g, (0.020, 0.012, 0.007), (0.002, 0.0015, 0.0012)), e.inputs['Color']); e.inputs['Strength'].default_value = 1.0
    return m

# ------------------------------------------------------------------ the scene
def new_scene(samples, transparent=False):
    s = fresh(W, H, samples=(24 if QUICK else (48 if HALF else samples)), transparent=transparent, bounces=6)
    s.cycles.device = 'CPU'; s.render.threads_mode = 'FIXED'; s.render.threads = 6
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'
    s.cycles.use_adaptive_sampling = True; s.cycles.adaptive_threshold = 0.01; s.cycles.sample_clamp_direct = 60; s.cycles.sample_clamp_indirect = 8
    s.cycles.transparent_max_bounces = 10
    s.render.image_settings.file_format = 'OPEN_EXR'; s.render.image_settings.color_depth = '16'; s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    s.render.resolution_percentage = 25 if QUICK else (50 if HALF else 100)
    c = bpy.data.cameras.new('Camera'); c.lens = 36 * CAMZ / 1.2; c.sensor_fit = 'HORIZONTAL'; c.sensor_width = 36
    o = bpy.data.objects.new('Camera', c); bpy.context.collection.objects.link(o); o.location = (0, -CAMZ, 0); o.rotation_euler = (math.pi / 2, 0, 0); s.camera = o
    bg = s.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.010, 0.013, 0.030, 1); bg.inputs[1].default_value = 1.0
    return s

def lights_brass(skyk=1.0):
    # the big cool sky on the right, soft towards the middle
    bpy.ops.mesh.primitive_plane_add(size=1); sky = bpy.context.object; sky.name = 'Sky'; sky.scale = (3.0, 3.6, 1); sky.location = (1.5, -1.5, 0.2)
    sky.rotation_mode = 'QUATERNION'; sky.rotation_quaternion = aim((0.0, 0.0, 0.0), sky.location); sky.visible_camera = False
    m = bpy.data.materials.new('Sky'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = N(t, 'ShaderNodeOutputMaterial'); e = N(t, 'ShaderNodeEmission'); L(t, e.outputs[0], out.inputs['Surface'])
    p = N(t, 'ShaderNodeNewGeometry').outputs['Position']; px, _, pz = SEP(t, p)
    f = M(t, 'MULTIPLY', M(t, 'POWER', RANGE(t, px, 0.30, 1.15, 0, 1, True), 1.3), M(t, 'ADD', 0.45, M(t, 'MULTIPLY', RANGE(t, pz, -1.0, 1.1, 0, 1, True), 0.55)))
    e.inputs['Color'].default_value = (0.52, 0.72, 1.0, 1)
    lp = N(t, 'ShaderNodeLightPath'); k = 26.0 * skyk
    L(t, M(t, 'MULTIPLY', f, k), e.inputs['Strength'])
    sky.data.materials.append(m)
    # one street lamp, top left, warm
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.045, segments=32, ring_count=16, location=(-0.85, -1.25, 0.55)); lamp = bpy.context.object; lamp.name = 'Lamp'; lamp.visible_camera = False
    lamp.data.materials.append(emission_material('Lamp', (1.0, 0.58, 0.26), 420.0))

def world_gradient(ground, low, high, strength=1.0):
    """The evening street: a dark warm ground, a dim cold sky that is a little lighter at the horizon."""
    w = bpy.context.scene.world; t = w.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputWorld'); bg = N(t, 'ShaderNodeBackground'); L(t, bg.outputs[0], out.inputs['Surface']); bg.inputs['Strength'].default_value = strength
    _, _, z = SEP(t, N(t, 'ShaderNodeTexCoord').outputs['Generated'])
    up = MIXC(t, RANGE(t, z, 0.0, 0.8, 0, 1, True), low, high)
    L(t, MIXC(t, RANGE(t, z, -0.02, 0.02, 0, 1, True), ground, up), bg.inputs['Color'])

def card(name, size, at, look, mat):
    bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.object; o.name = name; o.scale = (size[0], size[1], 1); o.location = at
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim(look, at); o.visible_camera = False; o.data.materials.append(mat); return o

def flat_emission(name, color, strength):
    return emission_material(name, color, strength)

def lights_shade():
    """White diffuse lighting only, for the shade picture: a soft even fill and one lamp from the top left that carves the mouldings."""
    bg = bpy.context.scene.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.8, 0.8, 0.82, 1); bg.inputs[1].default_value = 0.24
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.12, segments=32, ring_count=16, location=(-1.4, -1.0, 0.75)); lamp = bpy.context.object; lamp.name = 'Lamp'; lamp.visible_camera = False
    lamp.data.materials.append(emission_material('Lamp', (1.0, 0.92, 0.84), 190.0))

def lights_gloss():
    """What a gloss door at dusk mirrors. Flat paint only sees the street straight in front, dark; the window of the house opposite is one soft, tall, faint reflection;
    the mouldings turn the sky above and one warm lamp to the left into narrow lines."""
    world_gradient((0.040, 0.034, 0.030), (0.060, 0.075, 0.105), (0.020, 0.032, 0.070))
    # the window opposite: mirrored at the camera plane, twice the size and twice the distance of its reflection; tall, a cross of bars, feathered
    m = bpy.data.materials.new('Window'); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); out = N(t, 'ShaderNodeOutputMaterial'); e = N(t, 'ShaderNodeEmission'); L(t, e.outputs[0], out.inputs['Surface'])
    uv = N(t, 'ShaderNodeTexCoord').outputs['UV']; u, v, _ = SEP(t, uv)
    fe = lambda c: M(t, 'MULTIPLY', RANGE(t, c, 0.0, 0.16, 0, 1, True), RANGE(t, c, 1.0, 0.84, 0, 1, True))
    bar = lambda c, at, wd: RANGE(t, M(t, 'ABSOLUTE', M(t, 'SUBTRACT', c, at)), wd * 0.55, wd, 0, 1, True)
    pane = M(t, 'MULTIPLY', M(t, 'MULTIPLY', fe(u), fe(v)), M(t, 'MULTIPLY', bar(u, 0.42, 0.085), bar(v, 0.52, 0.07)))
    e.inputs['Color'].default_value = (0.78, 0.90, 1.0, 1); L(t, M(t, 'MULTIPLY', pane, 0.55), e.inputs['Strength'])
    w = card('Window', (0.46, 0.62), (0.25, -CAMZ, 0.54), (0.25, 0.0, 0.54), m); w.rotation_mode = 'XYZ'; w.rotation_euler = (-math.pi / 2, math.radians(3), 0)
    # sky above, a cold band: turns into lines along the bevels that face up
    card('Top', (3.0, 1.4), (0.0, -1.0, 1.15), (0.0, 0.0, 0.0), emission_material('Top', (0.72, 0.84, 1.0), 4.5))
    # a dim cold gap between the houses on the right: the lines along bevels that face right
    card('Right', (0.8, 1.6), (1.9, -1.4, 0.1), (0.0, 0.0, 0.0), emission_material('Right', (0.62, 0.78, 1.0), 4.0))
    # one street lamp, warm, low on the left
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.10, segments=32, ring_count=16, location=(-1.9, -1.2, 0.5)); lamp = bpy.context.object; lamp.name = 'Lamp'; lamp.visible_camera = False
    lamp.data.materials.append(emission_material('Lamp', (1.0, 0.58, 0.26), 14.0))

def apply_mat(o, m):
    o.data.materials.clear(); o.data.materials.append(m)

def cyl(radius, length, at, mat, vertices=40, name='Cyl'):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=length, vertices=vertices, location=at, rotation=(0, math.pi / 2, 0)); o = bpy.context.object; o.name = name; bpy.ops.object.shade_smooth(); o.data.materials.append(mat); return o

def modbox(size, at, bevel, mat, name, seg=4, limit=True):
    o = box(size, at, bevel=0, mat=mat, name=name)
    if bevel:
        b = o.modifiers.new('Bevel', 'BEVEL'); b.width = bevel; b.segments = seg; b.limit_method = 'ANGLE' if limit else 'NONE'; b.angle_limit = math.radians(25)
    bpy.ops.object.shade_smooth()
    return o

YP = -0.0065   # front of the plate slab
YT = -0.0110   # front of the raised tier
YH = -0.0135   # hinge axis of the flap

def plate_parts(mat):
    cut = box((AX, 0.06, AH), (CX, -0.01, AZC), bevel=0, name='Cut'); cut.hide_render = True; cut.display_type = 'WIRE'
    objs = []
    slab = modbox((PW, 0.0065, PH), (CX, -0.00325, CZ), 0.0024, mat, 'Slab', 4, limit=False)
    tier = modbox((0.344, 0.0045, 0.074), (CX, YP - 0.00225, AZC + 0.0035), 0.0020, mat, 'Tier', 4, limit=False)
    for o in (slab, tier):
        bo = o.modifiers.new('Cut', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.object = cut; bo.solver = 'EXACT'
        o.modifiers.move(len(o.modifiers) - 1, 0)
        objs.append(o)
    # two slotted screws, one a little crooked
    for k, sx in enumerate((-1, 1)):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=36, ring_count=18, location=(CX + sx * 0.1835, YP - 0.0006, CZ)); sc = bpy.context.object; sc.name = 'Screw'
        sc.scale = (0.0069, 0.0040, 0.0069); bpy.ops.object.transform_apply(scale=True); bpy.ops.object.shade_smooth(); sc.data.materials.append(mat)
        slot = box((0.0150, 0.0036, 0.0016), (CX + sx * 0.1835, YP - 0.0046, CZ), bevel=0, name='Slot', turn=0); slot.hide_render = True; slot.display_type = 'WIRE'
        slot.rotation_euler = (0, math.radians((8, -61)[k]), 0)
        bo = sc.modifiers.new('Slot', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.object = slot; bo.solver = 'EXACT'
        objs.append(sc)
    return objs, cut

def numerals(mat):
    a = load_gray(os.path.join(TMP, 'num.png')); ys, xs = np.where(a > 0.5); y0, y1, x0, x1 = ys.min() - 8, ys.max() + 8, xs.min() - 8, xs.max() + 8
    a = a[y0:y1, x0:x1]; ppm = 4550.0
    hgt, wid = a.shape
    f = blur(a, 3.0); f2 = blur(a, 16.0)
    h = (0.0072 * smooth(f, 0.10, 0.80) + 0.0016 * f2 * (f > 0.5)).astype(np.float32)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=wid - 1, y_subdivisions=hgt - 1, size=2); o = bpy.context.object; o.name = 'Numerals'; me = o.data
    n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(n, 3)
    nxv = len(np.unique(np.round(co[:, 0], 4))); nyv = len(np.unique(np.round(co[:, 1], 4)))
    if (nxv, nyv) != (wid, hgt):
        a2 = a[:nyv, :nxv]; h = h[:nyv, :nxv]; hgt, wid = nyv, nxv
    ux = (co[:, 0] - co[:, 0].min()) / np.ptp(co[:, 0]); uy = (co[:, 1] - co[:, 1].min()) / np.ptp(co[:, 1])
    ix = np.rint(ux * (wid - 1)).astype(int); iy = np.rint((1 - uy) * (hgt - 1)).astype(int)
    co[:, 0] = NUMC[0] + (ix - (wid - 1) / 2) / ppm; co[:, 1] = NUMC[1] + (((hgt - 1) / 2) - iy) / ppm; co[:, 2] = h[iy, ix]
    me.vertices.foreach_set('co', co.ravel()); me.update(); o.rotation_euler = (math.pi / 2, 0, 0); bpy.ops.object.shade_smooth()
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me); gone = [f for f in bm.faces if max(v.co.z for v in f.verts) < 0.0003]; bmesh.ops.delete(bm, geom=gone, context='FACES'); bm.to_mesh(me); bm.free()
    o.data.materials.append(mat); return o

def enamel_plate(p, mat_fn, screw_mat):
    w, h = p['w'], p['h']
    o = modbox((w, 0.0042, h), (p['cx'], -0.0021, p['cz']), 0.0042, mat_fn(w, h), 'Plate', 6, limit=False)
    objs = [o]
    for sx in (-1, 1):
        for sz in (-1, 1):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=28, ring_count=14, location=(p['cx'] + sx * (w / 2 - 0.0135), -0.0042 - 0.0004, p['cz'] + sz * (h / 2 - 0.0135))); sc = bpy.context.object
            sc.scale = (0.0052, 0.0030, 0.0052); bpy.ops.object.transform_apply(scale=True); bpy.ops.object.shade_smooth(); sc.data.materials.append(screw_mat); objs.append(sc)
    return objs

def tunnel():
    objs = []
    wall = emission_material('Wall', (0.012, 0.007, 0.004), 1.0); floor = emission_material('Floor', (0.040, 0.026, 0.014), 1.0)
    d = 0.050; y = d / 2
    objs.append(box((AX, d, 0.002), (CX, y, AZC + AH / 2 + 0.001), bevel=0, mat=wall, name='Top'))
    objs.append(box((AX, d, 0.002), (CX, y, AZC - AH / 2 - 0.001), bevel=0, mat=floor, name='Bottom'))
    objs.append(box((0.002, d, AH), (CX - AX / 2 - 0.001, y, AZC), bevel=0, mat=wall, name='Left'))
    objs.append(box((0.002, d, AH), (CX + AX / 2 + 0.001, y, AZC), bevel=0, mat=wall, name='Right'))
    hall = box((AX + 0.01, 0.002, AH + 0.01), (CX, d + 0.001, AZC), bevel=0, mat=hall_material(), name='Hall'); objs.append(hall)
    return objs

def flap_face(mat):
    """The face of the flap as a height field: raised letters and a raised ring with flat tops. `m` marks them for the shader."""
    a = load_gray(os.path.join(TMP, 'letters.png')); hgt, wid = a.shape; ppm = 5550.0
    yy, xx = np.mgrid[0:hgt, 0:wid]; d = np.minimum(np.minimum(xx, wid - 1 - xx), np.minimum(yy, hgt - 1 - yy)) / ppm
    ring = smooth(d, 0.0030, 0.0034) * (1 - smooth(d, 0.0048, 0.0052))
    m = np.clip(a + ring, 0, 1); h = (0.0013 * smooth(blur(m, 1.0), 0.25, 0.75)).astype(np.float32); mc = blur(m, 0.7)
    bpy.ops.mesh.primitive_grid_add(x_subdivisions=wid - 1, y_subdivisions=hgt - 1, size=2); o = bpy.context.object; o.name = 'FlapFace'; me = o.data
    n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(n, 3)
    nxv = len(np.unique(np.round(co[:, 0], 4))); nyv = len(np.unique(np.round(co[:, 1], 4)))
    assert (nxv, nyv) == (wid, hgt), (nxv, nyv, wid, hgt)
    ux = (co[:, 0] - co[:, 0].min()) / np.ptp(co[:, 0]); uy = (co[:, 1] - co[:, 1].min()) / np.ptp(co[:, 1])
    ix = np.rint(ux * (wid - 1)).astype(int); iy = np.rint((1 - uy) * (hgt - 1)).astype(int)
    zc = -(FL - 0.003) / 2 - 0.001
    co[:, 0] = (ix - (wid - 1) / 2) / ppm; co[:, 1] = zc + (((hgt - 1) / 2) - iy) / ppm; co[:, 2] = h[iy, ix]
    me.vertices.foreach_set('co', co.ravel()); me.update()
    at = me.color_attributes.new('m', 'FLOAT_COLOR', 'POINT'); v = np.repeat(mc[iy, ix][:, None], 4, axis=1).astype(np.float32); v[:, 3] = 1; at.data.foreach_set('color', v.ravel())
    o.rotation_euler = (math.pi / 2, 0, 0); o.location = (0, -0.00175 - 0.00004, 0); bpy.ops.object.shade_smooth(); o.data.materials.append(mat); return o

def flap_objects(mat_flap, mat_barrel, mat_face):
    """The flap hangs from its hinge axis (object origin). Returns the parent empty."""
    yh = YH
    root = bpy.data.objects.new('FlapRoot', None); bpy.context.collection.objects.link(root); root.location = (CX, yh, ZH)
    parts = []
    fl = modbox((FW, 0.0035, FL - 0.003), (0, 0.0, -(FL - 0.003) / 2 - 0.001), 0.0013, mat_flap, 'Flap', 4, limit=False); parts.append(fl)
    parts.append(flap_face(mat_face))
    lipo = cyl(0.0030, FW - 0.002, (0, 0, -FL + 0.0012), mat_flap, 28, 'Lip'); parts.append(lipo)
    bar = cyl(0.0056, FW + 0.012, (0, 0, 0), mat_barrel, 40, 'Barrel'); parts.append(bar)
    for sx in (-1, 1):
        cap = cyl(0.0070, 0.0035, (sx * (FW / 2 + 0.0085), 0, 0), mat_barrel, 36, 'Cap'); parts.append(cap)
    for k in range(-2, 3):   # the knuckle joints
        ring = cyl(0.0058, 0.00045, (k * 0.0575 + 0.029, 0, 0), mat_barrel, 36, 'Ring'); parts.append(ring)
    for p_ in parts: p_.parent = root
    return root, parts

# ------------------------------------------------------------------ passes
def read_exr(name):
    img = bpy.data.images.load(os.path.join(TMP, name + '.exr')); img.colorspace_settings.name = 'Non-Color'
    w, h = img.size; a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1].copy(); bpy.data.images.remove(img); return a

def write_png(name, rgb, alpha=None):
    h, w = rgb.shape[:2]; img = bpy.data.images.new(name, w, h, alpha=True); img.colorspace_settings.name = 'Non-Color'; img.alpha_mode = 'STRAIGHT'
    a = np.ones((h, w, 4), np.float32); a[..., :3] = rgb
    if alpha is not None: a[..., 3] = alpha
    img.pixels.foreach_set(a[::-1].ravel()); p = os.path.join(TMP, name + '.png'); img.filepath_raw = p; img.file_format = 'PNG'; img.save(); bpy.data.images.remove(img); return p

def webp(src, name, q, alpha=False):
    dst = os.path.join(OUT, name + '.webp')
    cmd = ['cwebp', '-q', str(q), '-m', '6', '-quiet', src, '-o', dst]
    if alpha: cmd[1:1] = ['-alpha_q', '85', '-exact']
    if not alpha: cmd[1:1] = ['-sharp_yuv']
    subprocess.run(cmd, check=True); print('MATTER size', name, os.path.getsize(dst), flush=True)

def pct(a, label):
    g = a[..., :3].mean(axis=2); print('MATTER stats', label, 'p1 %.4f p50 %.4f p90 %.4f p98 %.4f p99.9 %.4f' % tuple(np.percentile(g, [1, 50, 90, 98, 99.9])), flush=True)

def do_door(kind):
    new_scene(96 if kind == 'shade' else 256)
    if kind == 'shade': lights_shade()
    else: lights_gloss()
    scr, box_ = wear_map(); img = to_image('wear', scr)
    door = make_door(); apply_mat(door, door_material(kind, img, box_))
    prox = proxy_material()
    objs, cut = plate_parts(prox); numerals(prox)
    for p in (PLATE_A, PLATE_B): enamel_plate(p, lambda w, h: prox, prox)
    save(os.path.join(TMP, kind))
    a = read_exr(kind); pct(a, kind)
    if kind == 'shade':
        g = a[..., :3].mean(axis=2); sc = 1.0 / np.percentile(g, 50); print('MATTER shade scale', sc)
        o = srgb(np.clip(a[..., :3] * sc, 0, 1))
        rnd = (np.random.RandomState(1).rand(*o.shape[:2]) + np.random.RandomState(2).rand(*o.shape[:2]) - 1)[..., None] * (0.7 / 255)
        write_png('shade', np.clip(o + rnd, 0, 1))
    else:
        o = srgb(1 - np.exp(-1.15 * a[..., :3]))
        g = o.mean(axis=2); print('MATTER gloss share above 12 percent: %.3f, above 40 percent: %.4f' % ((g > 0.12).mean(), (g > 0.40).mean()), flush=True)
        write_png('gloss', o)

def do_furn():
    new_scene(256, transparent=True)
    lights_brass(0.25); scr, box_ = wear_map(); img = to_image('wear', scr)
    door = make_door(); apply_mat(door, door_material('furn', img, box_))
    brass = brass_material(); objs, cut = plate_parts(brass); numerals(brass_material())
    for p in (PLATE_A, PLATE_B): enamel_plate(p, enamel_material, brass)
    tunnel()
    save(os.path.join(TMP, 'furn'))
    a = read_exr('furn'); al = np.clip(a[..., 3], 0, 1); rgb = np.where(al[..., None] > 1e-4, a[..., :3] / np.maximum(al[..., None], 1e-4), 0)
    pct(np.concatenate([rgb, al[..., None]], axis=2), 'furn')
    write_png('furn', srgb(1 - np.exp(-1.15 * rgb)), al)

def do_flap():
    new_scene(160, transparent=True)
    lights_brass(0.25)
    door = make_door(); door.is_shadow_catcher = True
    brass = brass_material(); objs, cut = plate_parts(brass)
    for o in objs: o.is_shadow_catcher = True
    ff = brass_material(lip=True); fface = brass_material(lip=True, face=True); barrel = brass_material()
    root, parts = flap_objects(ff, barrel, fface)
    s = bpy.context.scene; r = s.render; r.use_border = True; r.use_crop_to_border = True
    X0, X1, Z0, Z1 = CX - 0.19, CX + 0.19, -0.155, -0.035
    r.border_min_x = (X0 + 0.6) / 1.2; r.border_max_x = (X1 + 0.6) / 1.2; r.border_min_y = (Z0 + 0.4) / 0.8; r.border_max_y = (Z1 + 0.4) / 0.8
    frames = []
    angles = ANGLES[::3] if QUICK else ANGLES
    for k, ang in enumerate(angles):
        root.rotation_euler = (-math.radians(ang), 0, 0)
        save(os.path.join(TMP, 'flap%02d' % k))
        a = read_exr('flap%02d' % k); al = np.clip(a[..., 3], 0, 1); rgb = np.where(al[..., None] > 1e-4, a[..., :3] / np.maximum(al[..., None], 1e-4), 0)
        frames.append((srgb(1 - np.exp(-1.15 * rgb)), al))
    fh, fw = frames[0][1].shape
    rgb = np.concatenate([f[0] for f in frames], axis=0); al = np.concatenate([f[1] for f in frames], axis=0)
    write_png('flap', rgb, al); print('MATTER flap frame', fw, fh, len(frames))

def landmarks():
    f = lambda x, z: (round((x + 0.6) * 1200, 1), round((0.4 - z) * 1200, 1))
    lm = {'plate': [f(CX - PW / 2, CZ + PH / 2), f(CX + PW / 2, CZ - PH / 2)], 'aperture': [f(CX - AX / 2, AZC + AH / 2), f(CX + AX / 2, AZC - AH / 2)], 'hinge': f(CX, ZH), 'flapBox': [f(CX - 0.19, -0.035), f(CX + 0.19, -0.155)],
          'plateA': [f(PLATE_A['cx'] - PLATE_A['w'] / 2, PLATE_A['cz'] + PLATE_A['h'] / 2), f(PLATE_A['cx'] + PLATE_A['w'] / 2, PLATE_A['cz'] - PLATE_A['h'] / 2)],
          'plateB': [f(PLATE_B['cx'] - PLATE_B['w'] / 2, PLATE_B['cz'] + PLATE_B['h'] / 2), f(PLATE_B['cx'] + PLATE_B['w'] / 2, PLATE_B['cz'] - PLATE_B['h'] / 2)]}
    # the lip of the flap at each angle, as the camera sees it (small perspective included)
    yh = YH; lips = []
    for ang in ANGLES:
        a = math.radians(ang); yy = yh - FL * math.sin(a); zz = ZH - FL * math.cos(a); k = CAMZ / (CAMZ + yy); lips.append(round((0.4 - zz * k) * 1200, 1))
    lm['lipY'] = lips; print('MATTER landmarks', json.dumps(lm))

def do_compose():
    def rd(n):
        img = bpy.data.images.load(os.path.join(TMP, n + '.png')); img.colorspace_settings.name = 'Non-Color'; w, h = img.size
        return np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::-1].copy()
    sh, gl, fu = rd('shade'), rd('gloss'), rd('furn')
    for hexc_, name in (('#6E1418', 'ox'), ('#134032', 'green'), ('#1A2C5B', 'blue'), ('#1D1D21', 'black')):
        pc = np.array([int(hexc_[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
        base = sh[..., :3] * pc; out = 1 - (1 - base) * (1 - gl[..., :3]); al = fu[..., 3:4]
        out = out * (1 - al) + fu[..., :3] * al
        write_png('preview-' + name, out)

STEPS = {'shade': lambda: do_door('shade'), 'gloss': lambda: do_door('gloss'), 'furn': do_furn, 'flap': do_flap, 'compose': do_compose}
if WHAT == 'all':
    for k in ('shade', 'gloss', 'furn'): STEPS[k]()
    if 'noflap' not in ARGS: do_flap()
    do_compose(); landmarks()
elif WHAT == 'ship':
    for n, q, al in (('shade', 90, False), ('gloss', 90, False), ('furn', 86, True), ('flap', 86, True)):
        p = os.path.join(TMP, n + '.png')
        if os.path.exists(p): webp(p, {'shade': 'door-shade', 'gloss': 'door-gloss', 'furn': 'door-brass', 'flap': 'flap'}[n], q, al)
    landmarks()
else:
    STEPS[WHAT]()
    if WHAT == 'compose': landmarks()
