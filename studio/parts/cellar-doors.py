# Pavement, steel, diamond plate, frame, underside, steps and hardware for "Cellar doors". Everything is seen from straight above, one low key lamp at the top left.
# node scripts/blend.mjs studio/parts/cellar-doors.py <paving|steel|diamond|frame|inside|steps|cup|ring|hinge|strap> [quick]
# Grey pictures are shading maps: the part colours them with the page (a gradient map), so they are rendered neutral. 30 px = 10 cm throughout.
import sys, os, math, random, subprocess
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import numpy as np
from mathutils import Vector

WHAT = ARGS[0] if ARGS else 'steel'
QUICK = 'quick' in ARGS
OUT = os.path.join(ROOT, 'public/assets/parts/cellar-doors')
TMP = os.path.join(ROOT, '.cache/studio/cellar-doors')
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
PPU = 30.0
ELEV, AZ = 27, 135

def N(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def L(t, a, b): t.links.new(a, b)
def M(t, op, a=None, b=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    if a is not None:
        if isinstance(a, (int, float)): n.inputs[0].default_value = a
        else: L(t, a, n.inputs[0])
    if b is not None:
        if isinstance(b, (int, float)): n.inputs[1].default_value = b
        else: L(t, b, n.inputs[1])
    return n.outputs[0]
def RANGE(t, v, a, b, c=0.0, d=1.0):
    n = N(t, 'ShaderNodeMapRange'); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b; n.inputs['To Min'].default_value = c; n.inputs['To Max'].default_value = d; n.clamp = True
    L(t, v, n.inputs['Value']); return n.outputs['Result']

def env(peak=9.0, base=0.10, el=ELEV, az=AZ, cool=(0.52, 0.64, 0.9), warm=(1.0, 0.93, 0.8), power=2.0, lo=0.55):
    """A world that is dim and cool everywhere and one big warm softbox at the lamp's side, so metal and wet stone have something to mirror."""
    w = bpy.context.scene.world; t = w.node_tree; t.nodes.clear()
    e, a = math.radians(el), math.radians(az)
    d = (math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e))
    tc = N(t, 'ShaderNodeTexCoord'); vn = N(t, 'ShaderNodeVectorMath', operation='NORMALIZE'); L(t, tc.outputs['Generated'], vn.inputs[0])
    dt = N(t, 'ShaderNodeVectorMath', operation='DOT_PRODUCT'); L(t, vn.outputs[0], dt.inputs[0]); dt.inputs[1].default_value = d
    k = RANGE(t, dt.outputs['Value'], lo, 1.0)
    k = M(t, 'POWER', k, power)
    st = M(t, 'MULTIPLY', k, peak - base); st = M(t, 'ADD', st, base)
    mx = N(t, 'ShaderNodeMix', data_type='RGBA'); mx.inputs['A'].default_value = (*cool, 1); mx.inputs['B'].default_value = (*warm, 1); L(t, k, mx.inputs['Factor'])
    bg = N(t, 'ShaderNodeBackground'); L(t, mx.outputs['Result'], bg.inputs['Color']); L(t, st, bg.inputs['Strength'])
    out = N(t, 'ShaderNodeOutputWorld'); L(t, bg.outputs['Background'], out.inputs['Surface'])

def stats(path, label):
    img = bpy.data.images.load(path); img.colorspace_settings.name = 'Non-Color'
    a = np.array(img.pixels[:], dtype=np.float32).reshape(img.size[1], img.size[0], 4)
    g = a[..., :3].mean(axis=2)
    print('MATTER stats', label, 'p1 %.2f p10 %.2f p50 %.2f p90 %.2f p99 %.2f' % tuple(np.percentile(g, [1, 10, 50, 90, 99])), flush=True)
    bpy.data.images.remove(img)

def scratches(a, seed, long_n=5, short_n=16, amp=0.75):
    h, w = a.shape[:2]; R = random.Random(seed); acc = np.zeros((h, w), np.float32)
    def line(x0, y0, ang, ln, v):
        n = int(ln * 1.5); t = np.linspace(0, ln, n)
        x = x0 + np.cos(ang) * t; y = y0 + np.sin(ang) * t
        fade = np.sin(np.pi * np.linspace(0, 1, n)) ** 0.6
        xi = np.floor(x).astype(int); yi = np.floor(y).astype(int); fx = (x - xi); fy = (y - yi)
        for dx, dy, wt in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
            np.add.at(acc, ((yi + dy) % h, (xi + dx) % w), (v * fade * wt).astype(np.float32))
    for _ in range(long_n):
        line(R.uniform(0, w), R.uniform(0, h), R.gauss(0.05, 0.5), R.uniform(140, 420), R.choice((1, 1, -1)) * R.uniform(0.05, 0.13) * amp)
    for _ in range(short_n):
        cx, cy = R.uniform(0, w), R.uniform(0, h); ang = R.gauss(0.1, 0.9)
        for _ in range(R.randint(2, 5)):
            line(cx + R.uniform(-14, 14), cy + R.uniform(-14, 14), ang + R.gauss(0, 0.12), R.uniform(14, 60), R.choice((1, -1, 1)) * R.uniform(0.03, 0.07) * amp)
    a[..., :3] += acc[..., None]
    return a

def post(path, seamless=False, grey=True, gain=1.0, lift=0.0, scratch=0, stretch=None):
    img = bpy.data.images.load(path); img.colorspace_settings.name = 'Non-Color'
    w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
    if grey:
        g = a[..., :3].mean(axis=2); a[..., 0] = g; a[..., 1] = g; a[..., 2] = g
    if seamless:
        mean = a[..., :3].mean(axis=(0, 1))
        for axis, n in ((1, w), (0, h)):
            t = np.linspace(0, 1, n); wt = np.sin(np.pi * t) ** 2
            wt = wt[None, :, None] if axis == 1 else wt[:, None, None]
            b = np.roll(a, n // 2, axis=axis)
            m = a.copy(); m[..., :3] = a[..., :3] * wt + b[..., :3] * (1 - wt)
            amp = 1.0 / np.sqrt(wt * wt + (1 - wt) * (1 - wt))
            m[..., :3] = mean + (m[..., :3] - mean) * amp
            a = m
    if scratch: a = scratches(a, scratch)
    if stretch == 'auto':
        v = a[..., 0]; lo, hi = np.percentile(v, 4), np.percentile(v, 99.6)
        a[..., :3] = 0.2 + 0.8 * np.clip((a[..., :3] - lo) / (hi - lo), 0, 1) ** 1.1
    elif stretch:
        a[..., :3] = np.clip((a[..., :3] - stretch[0]) / (stretch[1] - stretch[0]), 0, 1) ** 1.9
        fall = np.linspace(1.0, 0.62, h)[:, None, None]; a[..., :3] *= fall
    a[..., :3] = np.clip(a[..., :3] * gain + lift, 0, 1)
    o = bpy.data.images.new('o', w, h, alpha=True); o.colorspace_settings.name = 'Non-Color'
    o.pixels.foreach_set(a.ravel()); o.filepath_raw = path; o.file_format = 'PNG'; o.save()
    bpy.data.images.remove(o); bpy.data.images.remove(img)

def finish(name, q=78, alpha=False):
    p = os.path.join(TMP, name + '.png')
    stats(p, name)
    if not QUICK:
        cmd = ['cwebp', '-q', str(q), '-m', '6', '-quiet', p, '-o', os.path.join(OUT, name + '.webp')]
        if alpha: cmd[1:1] = ['-alpha_q', '90']
        subprocess.run(cmd, check=True)
        print('MATTER size', name, os.path.getsize(os.path.join(OUT, name + '.webp')), flush=True)

def steel_material(name='Steel', tone=0.40, scratch=1.0, rough=0.34, scale=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); b = N(t, 'ShaderNodeBsdfPrincipled'); L(t, b.outputs['BSDF'], out.inputs['Surface'])
    tc = N(t, 'ShaderNodeTexCoord')
    def noise(sc, det=3, rg=0.55, rot=0.0, sy=1.0):
        mp = N(t, 'ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, rot); mp.inputs['Scale'].default_value = (1, sy, 1); mp.inputs['Location'].default_value = (137.31, 91.77, 15.1); L(t, tc.outputs['Object'], mp.inputs['Vector'])
        n = N(t, 'ShaderNodeTexNoise', Scale=sc, Detail=det, Roughness=rg); L(t, mp.outputs['Vector'], n.inputs['Vector']); return n.outputs['Fac']
    slow = noise(0.22 / scale, 2); mid = noise(0.9 / scale, 4); grain = noise(34, 3, 0.65); blot = noise(0.5 / scale, 5)
    sc_ = N(t, 'ShaderNodeValue').outputs[0]
    h = M(t, 'ADD', M(t, 'MULTIPLY', slow, 0.30), M(t, 'MULTIPLY', mid, 0.10))
    h = M(t, 'ADD', h, M(t, 'MULTIPLY', grain, 0.05)); h = M(t, 'ADD', h, M(t, 'MULTIPLY', sc_, 2.2))
    bump = N(t, 'ShaderNodeBump', Strength=0.8, Distance=0.04); L(t, h, bump.inputs['Height']); L(t, bump.outputs['Normal'], b.inputs['Normal'])
    # tone: slow patina patches, a little fine variation, scratches catch light
    tn = M(t, 'ADD', M(t, 'MULTIPLY', RANGE(t, blot, 0.25, 0.75, -0.09, 0.08), 1.0), M(t, 'MULTIPLY', RANGE(t, mid, 0.3, 0.7, -0.03, 0.03), 1.0))
    tn = M(t, 'ADD', tn, M(t, 'MULTIPLY', RANGE(t, grain, 0.3, 0.7, -0.03, 0.03), 1.0)); tn = M(t, 'ADD', tn, M(t, 'MULTIPLY', sc_, 0.5)); tn = M(t, 'ADD', tn, tone)
    col = N(t, 'ShaderNodeCombineColor'); L(t, M(t, 'MULTIPLY', tn, 0.94), col.inputs[0]); L(t, tn, col.inputs[1]); L(t, M(t, 'MULTIPLY', tn, 1.06), col.inputs[2])
    L(t, col.outputs[0], b.inputs['Base Color']); b.inputs['Metallic'].default_value = 1.0
    rr = M(t, 'ADD', rough, M(t, 'MULTIPLY', RANGE(t, mid, 0.3, 0.7, -0.08, 0.10), 1.0)); rr = M(t, 'ADD', rr, M(t, 'MULTIPLY', sc_, 0.25))
    L(t, rr, b.inputs['Roughness'])
    return m

def setup_flat(px, ortho, strength=3.2, transparent=False, samples=64, peak=7.0, base=0.06, el=ELEV, az=AZ, lo=0.30):
    s = fresh(px, px, samples=(24 if QUICK else samples), transparent=transparent)
    env(peak=peak, base=base, el=el, az=az, lo=lo)
    sun(elevation=el, azimuth=az, strength=strength, softness=1.2)
    camera((ortho / 2, ortho / 2, 40), (ortho / 2, ortho / 2, 0), lens=50, ortho=ortho)
    return s

def render(name, grey=True, seamless=False, gain=1.0, lift=0.0, scratch=0):
    p = os.path.join(TMP, name + '.png')
    bpy.context.scene.render.image_settings.color_mode = 'RGBA' if bpy.context.scene.render.film_transparent else 'RGB'
    save(p)
    if not bpy.context.scene.render.film_transparent: post(p, seamless, grey, gain, lift, scratch)

# ---------------------------------------------------------------- the paving
def paving():
    PX = 1536; TILE = 1024 / PPU
    s = setup_flat(PX, TILE, strength=8.5, peak=3.2, base=0.16, el=25, lo=0.55)
    R = random.Random(11)
    rh = []; tot = 0
    while tot < TILE - 1.2: v = R.uniform(1.45, 2.05); rh.append(v); tot += v
    rh = [v * TILE / tot for v in rh]; rows = len(rh); ys = [sum(rh[:i]) for i in range(rows)]
    data = []
    for r in range(rows):
        ls = []; tot = 0
        while tot < TILE - 1.4:
            l = R.uniform(1.35, 2.35) * (rh[r] / 1.7) ** 0.5; ls.append(l); tot += l
        f = TILE / tot; x = R.uniform(0, 1.5); seq = []
        # rotate the start so no two rows begin together
        for l in ls: seq.append((x, l * f)); x += l * f
        sh = R.uniform(0, TILE); seq = [((a + sh) % TILE, w) for a, w in seq]
        data.append(seq)
    # basalt
    m = bpy.data.materials.new('Basalt'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); b = N(t, 'ShaderNodeBsdfPrincipled'); L(t, b.outputs['BSDF'], out.inputs['Surface'])
    oi = N(t, 'ShaderNodeObjectInfo'); wn = N(t, 'ShaderNodeTexWhiteNoise', noise_dimensions='1D'); L(t, oi.outputs['Object Index'], wn.inputs['W'])
    wv = N(t, 'ShaderNodeTexWhiteNoise', noise_dimensions='1D'); L(t, M(t, 'ADD', oi.outputs['Object Index'], 17.0), wv.inputs['W'])
    rv = wn.outputs['Value']; rw = wv.outputs['Value']
    tc = N(t, 'ShaderNodeTexCoord'); mp = N(t, 'ShaderNodeMapping'); L(t, tc.outputs['Object'], mp.inputs['Vector'])
    off = N(t, 'ShaderNodeCombineXYZ'); L(t, M(t, 'MULTIPLY', rv, 40.0), off.inputs[0]); L(t, M(t, 'MULTIPLY', rw, 40.0), off.inputs[1]); L(t, off.outputs[0], mp.inputs['Location'])
    def nz(sc, det=4, rg=0.6):
        n = N(t, 'ShaderNodeTexNoise', Scale=sc, Detail=det, Roughness=rg); L(t, mp.outputs['Vector'], n.inputs['Vector']); return n.outputs['Fac']
    big = nz(0.9, 4); fine = nz(20, 6, 0.72); chip = nz(3.4, 6, 0.66)
    vor = N(t, 'ShaderNodeTexVoronoi', Scale=11); L(t, mp.outputs['Vector'], vor.inputs['Vector'])
    pit = RANGE(t, vor.outputs['Distance'], 0.0, 0.16, 1.0, 0.0)
    pit = M(t, 'MULTIPLY', pit, RANGE(t, nz(1.4, 2), 0.5, 0.62))
    h = M(t, 'ADD', M(t, 'MULTIPLY', chip, 0.9), M(t, 'MULTIPLY', fine, 0.42)); h = M(t, 'SUBTRACT', h, M(t, 'MULTIPLY', pit, 0.8))
    bump = N(t, 'ShaderNodeBump', Strength=1.0, Distance=0.085); L(t, h, bump.inputs['Height']); L(t, bump.outputs['Normal'], b.inputs['Normal'])
    base = M(t, 'ADD', M(t, 'MULTIPLY', M(t, 'POWER', rv, 1.5), 0.26), 0.05)
    base = M(t, 'ADD', base, M(t, 'MULTIPLY', RANGE(t, big, 0.3, 0.7, -0.018, 0.02), 1.0))
    base = M(t, 'ADD', base, M(t, 'MULTIPLY', RANGE(t, fine, 0.56, 0.78, 0.0, 0.10), 1.0))   # light grains in the stone
    base = M(t, 'MULTIPLY', base, M(t, 'SUBTRACT', 1.0, M(t, 'MULTIPLY', pit, 0.7)))
    col = N(t, 'ShaderNodeCombineColor'); L(t, M(t, 'MULTIPLY', base, 0.96), col.inputs[0]); L(t, base, col.inputs[1]); L(t, M(t, 'MULTIPLY', base, 1.06), col.inputs[2])
    L(t, col.outputs[0], b.inputs['Base Color'])
    wet = RANGE(t, rw, 0.0, 1.0, 0.0, 1.0)
    rough = M(t, 'ADD', M(t, 'MULTIPLY', wet, 0.26), 0.30); rough = M(t, 'ADD', rough, M(t, 'MULTIPLY', RANGE(t, chip, 0.3, 0.7, 0.0, 0.14), 1.0)); rough = M(t, 'ADD', rough, M(t, 'MULTIPLY', pit, 0.4))
    L(t, rough, b.inputs['Roughness']); b.inputs['Coat Weight'].default_value = 0.0; b.inputs['Specular IOR Level'].default_value = 0.7
    L(t, M(t, 'MULTIPLY', RANGE(t, rw, 0.62, 1.0, 0.0, 1.0), 0.55), b.inputs['Coat Weight']); b.inputs['Coat Roughness'].default_value = 0.12
    # coarse wet sand in the joints: light grains, dark water
    sand = bpy.data.materials.new('Sand'); sand.use_nodes = True; st = sand.node_tree; sb = st.nodes['Principled BSDF']; sc = N(st, 'ShaderNodeTexCoord')
    gn = N(st, 'ShaderNodeTexNoise', Scale=26, Detail=5, Roughness=0.75); L(st, sc.outputs['Object'], gn.inputs['Vector']); gs = N(st, 'ShaderNodeTexNoise', Scale=0.7, Detail=3); L(st, sc.outputs['Object'], gs.inputs['Vector'])
    gv = M(st, 'ADD', RANGE(st, gn.outputs['Fac'], 0.42, 0.72, 0.02, 0.32), RANGE(st, gs.outputs['Fac'], 0.3, 0.7, -0.01, 0.03)); gc = N(st, 'ShaderNodeCombineColor'); [L(st, gv, gc.inputs[q]) for q in range(3)]; L(st, gc.outputs[0], sb.inputs['Base Color'])
    gb = N(st, 'ShaderNodeBump', Strength=1.0, Distance=0.12); L(st, gn.outputs['Fac'], gb.inputs['Height']); L(st, gb.outputs['Normal'], sb.inputs['Normal']); L(st, RANGE(st, gs.outputs['Fac'], 0.42, 0.62, 0.16, 0.85), sb.inputs['Roughness'])
    g = bpy.ops.mesh.primitive_plane_add(size=60, location=(TILE / 2, TILE / 2, -0.22)); g = bpy.context.object; g.data.materials.append(sand)
    from mathutils import noise
    def hn(x, y, f, o): return noise.noise(Vector((x * f + o * 1.37, y * f - o * 0.73, o * 0.31)))
    def st01(v): v = min(1.0, max(0.0, v)); return v * v * (3 - 2 * v)
    gap = 0.17; TAU = 2 * math.pi
    def warp(x, y):
        return (x + 0.16 * math.sin(TAU * 3 * y / TILE + 1.3) + 0.10 * math.sin(TAU * 5 * y / TILE), y + 0.26 * math.sin(TAU * 2 * x / TILE + 0.4) + 0.12 * math.sin(TAU * 4 * x / TILE + 2.0))
    NG = 16
    for ry in range(-2, rows + 2):
        r = ry % rows; y0 = ys[r] + (ry // rows) * TILE; pitch = rh[r]
        for idx, (x0, wd) in enumerate(data[r]):
            ident = r * 40 + idx + 1
            rr = random.Random(ident * 7919)
            for sx in (-TILE, 0, TILE):
                xa = x0 + sx
                if xa + wd < -4 or xa > TILE + 4: continue
                W, D = wd - gap, pitch - gap
                hz = rr.uniform(-0.10, 0.14); dome = rr.uniform(0.04, 0.11)
                cx, cy = xa + wd / 2, y0 + pitch / 2
                ang = math.radians(rr.uniform(-3.5, 3.5)); ca, sa = math.cos(ang), math.sin(ang)
                lean = (rr.uniform(-0.05, 0.05), rr.uniform(-0.05, 0.05))
                vs = []; fs = []
                for j in range(NG + 1):
                    for i in range(NG + 1):
                        u = i / NG * 2 - 1; v = j / NG * 2 - 1; sq = max(abs(u), abs(v)); rad = (abs(u) ** 3 + abs(v) ** 3) ** (1 / 3)
                        lx, ly = u * W / 2, v * D / 2
                        # split faces are rough, edges are knocked off here and there
                        edge = st01((sq - 0.60) / 0.40); knock = max(0.0, hn(lx, ly, 0.9, ident) - 0.12) * 0.62 * edge
                        z = hz + dome * (1 - min(1, rad) ** 3.0) * 0.9 - 0.20 * st01((sq - 0.86) / 0.14) + lean[0] * u * W / 2 + lean[1] * v * D / 2
                        z += 0.085 * hn(lx, ly, 0.75, ident + 50) + 0.042 * hn(lx, ly, 2.1, ident + 80) + 0.020 * hn(lx, ly, 5.2, ident + 90) - knock * 0.55
                        pull = 1 - 0.10 * knock - 0.045 * edge * (0.5 + hn(u * 1.9, v * 1.9, 1.0, ident + 20))
                        lx *= pull; ly *= pull
                        X, Y = cx + lx * ca - ly * sa, cy + lx * sa + ly * ca
                        X2, Y2 = warp(X, Y)
                        vs.append((X2, Y2, z))
                for j in range(NG):
                    for i in range(NG): fs.append((j * (NG + 1) + i, j * (NG + 1) + i + 1, (j + 1) * (NG + 1) + i + 1, (j + 1) * (NG + 1) + i))
                # side walls down to the sand
                border = [j * (NG + 1) for j in range(NG + 1)] + [NG * (NG + 1) + i for i in range(1, NG + 1)] + [j * (NG + 1) + NG for j in range(NG - 1, -1, -1)] + [i for i in range(NG - 1, 0, -1)]
                base = len(vs)
                for bi in border: vs.append((vs[bi][0], vs[bi][1], -0.7))
                nb = len(border)
                for k in range(nb): fs.append((border[k], border[(k + 1) % nb], base + (k + 1) % nb, base + k))
                me = bpy.data.meshes.new('s'); me.from_pydata(vs, [], fs); me.update()
                for q in me.polygons: q.use_smooth = True
                o = bpy.data.objects.new('s', me); bpy.context.collection.objects.link(o); o.pass_index = ident
                me.materials.append(m)
    render('paving', seamless=False)

# ---------------------------------------------------------------- plain steel
def steel():
    PX = 512
    s = setup_flat(PX, PX / PPU, strength=3.0)
    p = bpy.ops.mesh.primitive_plane_add(size=60, location=(0, 0, 0)); p = bpy.context.object; p.location = (PX / PPU / 2 + 3.3, PX / PPU / 2 + 2.1, 0); p.data.materials.append(steel_material('Steel', tone=0.40))
    render('steel', seamless=True, scratch=5)

# ---------------------------------------------------------------- diamond plate
def diamond():
    PX = 720; S = 2.0
    s = setup_flat(PX, PX / PPU, strength=3.4)
    mat = steel_material('Plate', tone=0.40, scratch=0.6, rough=0.36, scale=0.7)
    p = bpy.ops.mesh.primitive_plane_add(size=60, location=(PX / PPU / 2 + 3.3, PX / PPU / 2 + 2.1, 0)); p = bpy.context.object; p.data.materials.append(mat)
    lug = steel_material('Lug', tone=0.48, scratch=0.25, rough=0.26, scale=0.5)
    n = int(PX / PPU / S)
    for i in range(-3, n + 3):
        for j in range(-3, n + 3):
            x = (i + 0.5) * S; y = (j + 0.5) * S
            bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=10, radius=1, location=(x, y, 0.0)); o = bpy.context.object
            o.scale = (0.72, 0.24, 0.17); o.rotation_euler[2] = math.radians(45 if (i + j) % 2 == 0 else -45)
            for q in o.data.polygons: q.use_smooth = True
            o.data.materials.append(lug)
    render('diamond', seamless=True, scratch=9)

# ---------------------------------------------------------------- the frame: nine-slice, 144 px, 12 px of shadow around 18 px of angle iron
def frame():
    PX = 144; U = PX / PPU
    s = setup_flat(PX, U, strength=3.4, transparent=True, samples=96)
    mat = steel_material('Iron', tone=0.46, scratch=0.5, rough=0.40, scale=0.8)
    o0, o1, i0, i1 = 0.4, U - 0.4, 1.0, U - 1.0
    top = 0.14
    def bar(x0, y0, x1, y1):
        box((x1 - x0, y1 - y0, 0.6), ((x0 + x1) / 2, (y0 + y1) / 2, top - 0.3), 0.09, mat, 'Bar')
    bar(o0, o0, o1, i0); bar(o0, i1, o1, o1); bar(o0, i0 - 0.05, i0, i1 + 0.05); bar(i1, i0 - 0.05, o1, i1 + 0.05)
    for (x0, y0, x1, y1) in ((0, 0, U, o0 + 0.4), (0, o1 - 0.4, U, U), (0, o0 + 0.4, o0 + 0.4, o1 - 0.4), (o1 - 0.4, o0 + 0.4, U, o1 - 0.4)):
        pl = bpy.ops.mesh.primitive_plane_add(size=1, location=((x0 + x1) / 2, (y0 + y1) / 2, 0)); pl = bpy.context.object; pl.scale = (x1 - x0, y1 - y0, 1)
        pl.is_shadow_catcher = True
    render('frame')

# ---------------------------------------------------------------- the underside of a door: 256 px, 40 px of flange
def inside():
    PX = 256; U = PX / PPU
    s = setup_flat(PX, U, strength=3.0, el=30, az=90, peak=5.0, base=0.12)
    bpy.context.scene.camera.location = (0, 0, 40)
    mat = steel_material('Under', tone=0.50, scratch=0.5, rough=0.42, scale=0.9)
    p = bpy.ops.mesh.primitive_plane_add(size=U + 6, location=(0.9, 0.6, 0)); p = bpy.context.object; p.data.materials.append(mat)
    hw = U / 2; f = 1.0
    def bar(x0, y0, x1, y1, h=0.55):
        box((x1 - x0, y1 - y0, h), ((x0 + x1) / 2, (y0 + y1) / 2, h / 2), 0.07, mat, 'Flange')
    bar(-hw, hw - f, hw, hw); bar(-hw, -hw, hw, -hw + f); bar(-hw, -hw + f, -hw + f, hw - f); bar(hw - f, -hw + f, hw, hw - f)
    for sx in (-1, 1):
        for sy in (-1, 1):
            g = box((0.9, 0.9, 0.5), (sx * (hw - f - 0.45), sy * (hw - f - 0.45), 0.25), 0.1, mat, 'Gusset'); g.rotation_euler[2] = math.radians(45)
    for k in range(-3, 4):
        for (cx, cy) in ((k * 1.25, hw - f / 2), (k * 1.25, -hw + f / 2), (hw - f / 2, k * 1.25), (-hw + f / 2, k * 1.25)):
            bpy.ops.mesh.primitive_cylinder_add(radius=0.2, depth=0.2, vertices=6, location=(cx, cy, 0.64)); bpy.context.object.data.materials.append(mat)
    render('inside', scratch=3)

# ---------------------------------------------------------------- steps going down into the light
def steps():
    s = fresh(256, 384, samples=(24 if QUICK else 96))
    s.view_settings.look = 'AgX - Base Contrast'
    sky((0.5, 0.5, 0.52), 0.45)
    stone = steel_material('Tread', tone=0.46, scratch=0.4, rough=0.62, scale=0.8)
    stone.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.0
    W = 11.0; n = 11; tread = 1.6; rise = 0.95
    for i in range(n):
        y = i * tread; z = i * rise
        box((W, tread + 0.04, z + 0.6), (0, y + tread / 2, (z - 0.6) / 2 + 0.3), 0.05, stone, 'Step')
    for sx in (-1, 1):
        box((1.2, n * tread + 4, 12), (sx * (W / 2 + 0.6), n * tread / 2, 5), 0.0, stone, 'Wall')
    area((0, -2.2, 2.6), (0, 6, 4.2), size=9, watts=3600, color=(1, 0.93, 0.8))
    cam = camera((0, -3.6, 1.55), (0, 7.5, 5.2), lens=30)
    p = os.path.join(TMP, 'steps.png'); save(p); post(p, False, True, 1.0, 0.0, 0, 'auto')

# ---------------------------------------------------------------- hardware, on transparent
def hardware(kind):
    if kind == 'cup':
        PX = 176; U = PX / PPU
        s = setup_flat(PX, U, strength=3.4, transparent=True, samples=96); bpy.context.scene.camera.location = (0, 0, 40)
        mat = steel_material('Cup', tone=0.50, scratch=0.5, rough=0.38, scale=0.5)
        lathe([(2.82, -0.05), (2.82, 0.26), (2.66, 0.40), (2.32, 0.40), (2.10, 0.30), (1.98, 0.02), (1.80, -0.16), (0.0, -0.16)], (0, 0, 0), mat, 160)
        box((1.5, 0.7, 0.5), (0, 1.8, 0.22), 0.1, mat, 'Bracket')
        render('cup')
    elif kind == 'ring':
        PX = 176; U = PX / PPU
        s = setup_flat(PX, U, strength=3.4, transparent=True, samples=96); bpy.context.scene.camera.location = (0, 0, 40)
        mat = steel_material('Ring', tone=0.58, scratch=0.45, rough=0.30, scale=0.4)
        bpy.ops.mesh.primitive_torus_add(major_radius=1.8, minor_radius=0.26, major_segments=96, minor_segments=24, location=(0, -0.15, 0.32)); r = bpy.context.object; r.data.materials.append(mat)
        for q in r.data.polygons: q.use_smooth = True
        box((0.95, 0.75, 0.46), (0, 1.78, 0.3), 0.14, mat, 'Eye')
        pl = bpy.ops.mesh.primitive_plane_add(size=9, location=(0, 0, -0.02)); pl = bpy.context.object; pl.is_shadow_catcher = True
        render('ring')
    elif kind == 'hinge':
        PX = 192; U = PX / PPU
        s = setup_flat(PX, U, strength=3.4, transparent=True, samples=96); bpy.context.scene.camera.location = (0, 0, 40)
        mat = steel_material('Hinge', tone=0.52, scratch=0.5, rough=0.36, scale=0.4)
        w = U
        box((w * 0.93, 1.75, 0.34), (0, 2.1, 0.17), 0.09, mat, 'Leaf')
        bpy.ops.mesh.primitive_cylinder_add(radius=0.62, depth=w * 0.93, vertices=48, location=(0, 0.4, 0.62), rotation=(0, math.pi / 2, 0)); b = bpy.context.object; b.data.materials.append(mat)
        for q in b.data.polygons: q.use_smooth = True
        for sx in (-1, 1):
            bpy.ops.mesh.primitive_cylinder_add(radius=0.2, depth=0.2, vertices=6, location=(sx * w * 0.36, 2.15, 0.43)); bpy.context.object.data.materials.append(mat)
        pl = bpy.ops.mesh.primitive_plane_add(size=9, location=(0, 0, 0)); pl = bpy.context.object; pl.is_shadow_catcher = True
        render('hinge')
    elif kind == 'strap':
        PX = 192; U = PX / PPU
        s = setup_flat(PX, U, strength=3.4, transparent=True, samples=96); bpy.context.scene.camera.location = (0, 0, 40)
        mat = steel_material('Strap', tone=0.50, scratch=0.5, rough=0.38, scale=0.4)
        w = U
        box((w * 0.93, 4.2, 0.22), (0, 0.4, 0.11), 0.07, mat, 'Strap')
        for sx in (-1, 1):
            for yy in (-1.1, 1.0):
                bpy.ops.mesh.primitive_cylinder_add(radius=0.22, depth=0.2, vertices=6, location=(sx * w * 0.33, yy, 0.3)); bpy.context.object.data.materials.append(mat)
        pl = bpy.ops.mesh.primitive_plane_add(size=9, location=(0, 0, -0.04)); pl = bpy.context.object; pl.is_shadow_catcher = True
        render('strap')

{'paving': paving, 'steel': steel, 'diamond': diamond, 'frame': frame, 'inside': inside, 'steps': steps}.get(WHAT, lambda: hardware(WHAT))()
if WHAT in ('paving', 'steel', 'diamond', 'inside', 'steps'): finish(WHAT, q=66 if WHAT == 'paving' else 80)
else: finish(WHAT, q=82, alpha=True)
