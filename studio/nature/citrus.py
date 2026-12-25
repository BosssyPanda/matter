# Cut citrus on hot pink, seen from above. Every segment is filled with real juice sacs: long translucent spindles
# in a few layers, white membranes between segments, a thick spongy pith ring, a thin coloured peel rim.
import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
rng = np.random.default_rng(42)
s = fresh(1600, 1600, samples=96, bounces=10)
s.cycles.transmission_bounces = 8; s.cycles.transparent_max_bounces = 8; s.cycles.glossy_bounces = 4; s.cycles.diffuse_bounces = 3
s.cycles.sample_clamp_indirect = 8
s.view_settings.view_transform = 'Khronos PBR Neutral'; s.view_settings.look = 'None'
world_split('#f2447e', 1.0, '#f2447e', 0.25)

def noise_bump(m, scale, strength, dist, src='Object', kind='noise', detail=4):
    t = m.node_tree; n = t.nodes; co = n.new('ShaderNodeTexCoord')
    tx = n.new('ShaderNodeTexVoronoi' if kind == 'voronoi' else 'ShaderNodeTexNoise')
    tx.inputs['Scale'].default_value = scale
    if kind == 'noise': tx.inputs['Detail'].default_value = detail
    t.links.new(co.outputs[src], tx.inputs['Vector'])
    bm = n.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = strength; bm.inputs['Distance'].default_value = dist
    t.links.new(tx.outputs['Distance' if kind == 'voronoi' else 'Fac'], bm.inputs['Height'])
    t.links.new(bm.outputs['Normal'], n['Principled BSDF'].inputs['Normal'])
    return tx

def mat_sac(name, c1, c2, glow):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; bs = n['Principled BSDF']
    at = n.new('ShaderNodeVertexColor'); at.layer_name = 'rnd'; sp = n.new('ShaderNodeSeparateColor'); t.links.new(at.outputs['Color'], sp.inputs['Color'])
    cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (*hexc(c1), 1); cr.color_ramp.elements[1].color = (*hexc(c2), 1)
    t.links.new(sp.outputs['Red'], cr.inputs['Fac'])
    lw = n.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
    fr = n.new('ShaderNodeMapRange'); fr.inputs['From Min'].default_value = 0.2; fr.inputs['From Max'].default_value = 1.0; fr.inputs['To Min'].default_value = 0.7; fr.inputs['To Max'].default_value = 1.15
    t.links.new(lw.outputs['Facing'], fr.inputs['Value'])
    mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
    t.links.new(cr.outputs['Color'], mx.inputs['A']); t.links.new(fr.outputs['Result'], mx.inputs['B'])
    t.links.new(mx.outputs['Result'], bs.inputs['Base Color'])
    t.links.new(mx.outputs['Result'], bs.inputs['Emission Color']); bs.inputs['Emission Strength'].default_value = glow
    bs.inputs['Roughness'].default_value = 0.05; bs.inputs['IOR'].default_value = 1.36
    bs.inputs['Transmission Weight'].default_value = 0.12
    bs.inputs['Subsurface Weight'].default_value = 0.95; bs.inputs['Subsurface Radius'].default_value = (1.0, 0.45, 0.25); bs.inputs['Subsurface Scale'].default_value = 0.12
    bs.inputs['Coat Weight'].default_value = 0.6; bs.inputs['Coat Roughness'].default_value = 0.02
    return m
def mat_floor(name, c):
    m = material(name, hexc(c), 0.5); b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Emission Color'].default_value = (*hexc(c), 1); b.inputs['Emission Strength'].default_value = 0.55; return m
def mat_white(name, hx, rough=0.6, ss=0.4):
    m = material(name, hexc(hx), rough, subsurface=ss, sheen=0.3)
    b = m.node_tree.nodes['Principled BSDF']; b.inputs['Subsurface Radius'].default_value = (1.0, 0.7, 0.4); b.inputs['Subsurface Scale'].default_value = 0.08
    return m
def mat_peel(name, hx, rough=0.4):
    m = material(name, hexc(hx), rough, coat=0.3, coat_rough=0.25, subsurface=0.15)
    noise_bump(m, 160, 0.55, 0.012, kind='voronoi'); return m

ground = material('Pink', hexc('#F24FAC'), 0.62); ground.node_tree.nodes['Principled BSDF'].inputs['Specular IOR Level'].default_value = 0.15
noise_bump(ground, 380, 0.12, 0.004, detail=4)

KINDS = {
 'grapefruit': dict(R=1.0, nseg=11, c=('#e8344c', '#ff8088'), floor='#d81c40', peel='#f0b64e', pith=0.085, L=0.21, W=0.052, glow=0.16, seeds=4),
 'orange':     dict(R=0.8, nseg=10, c=('#ee6400', '#ffa622'), floor='#ff7a10', peel='#f58a00', pith=0.055, L=0.17, W=0.045, glow=0.16, seeds=3),
 'lemon':      dict(R=0.6, nseg=9,  c=('#eccb12', '#fbe55a'), floor='#f5d020', peel='#f8db27', pith=0.10, L=0.14, W=0.036, glow=0.14, seeds=3),
 'lime':       dict(R=0.5, nseg=8,  c=('#76ae12', '#b6dc36'), floor='#9ccc20', peel='#4f9a26', pith=0.06, L=0.12, W=0.034, glow=0.14, seeds=2),
}
sac_proto = None
def proto(nu=12, nv=8):
    V = [(1, 0, 0)]
    for j in range(1, nv):
        th = math.pi * j / nv
        for i in range(nu):
            ph = 2 * math.pi * i / nu; V.append((math.cos(th), math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph)))
    V.append((-1, 0, 0)); F = []
    for i in range(nu): F.append((0, 1 + i, 1 + (i + 1) % nu))
    for j in range(nv - 2):
        for i in range(nu):
            a = 1 + j * nu + i; b = 1 + j * nu + (i + 1) % nu; F.append((a, a + nu, b + nu, b))
    last = len(V) - 1
    for i in range(nu): F.append((last, 1 + (nv - 2) * nu + (i + 1) % nu, 1 + (nv - 2) * nu + i))
    return np.array(V, dtype=np.float32), np.array([list(f) + [f[-1]] if len(f) == 3 else list(f) for f in F])
PV, PF = proto()

def rotz(a): c, s_ = np.cos(a), np.sin(a); z, o = np.zeros_like(a), np.ones_like(a); return np.stack([np.stack([c, -s_, z], -1), np.stack([s_, c, z], -1), np.stack([z, z, o], -1)], -2)
def roty(a): c, s_ = np.cos(a), np.sin(a); z, o = np.zeros_like(a), np.ones_like(a); return np.stack([np.stack([c, z, s_], -1), np.stack([z, o, z], -1), np.stack([-s_, z, c], -1)], -2)
def rotx(a): c, s_ = np.cos(a), np.sin(a); z, o = np.zeros_like(a), np.ones_like(a); return np.stack([np.stack([o, z, z], -1), np.stack([z, c, -s_], -1), np.stack([z, s_, c], -1)], -2)

def sacs_mesh(name, P, yaw, pitch, roll, L, W, H, rndv, mat):
    n = len(P); R = rotz(yaw) @ roty(-pitch) @ rotx(roll)
    v = PV[None] * (0.5 * np.stack([L, W, H], -1))[:, None, :]
    taper = (1 - 0.30 * PV[:, 0])[None, :, None]; v = v * np.array([1, 1, 1])[None, None] ; v[:, :, 1:] *= taper
    w = np.einsum('nij,nmj->nmi', R, v) + P[:, None, :]
    F = (PF[None] + (np.arange(n) * len(PV))[:, None, None]).reshape(-1, 4)
    o = mesh_obj(name, w.reshape(-1, 3), F)
    vcol(o.data, 'rnd', np.repeat(rndv, len(PV))[:, None] * np.ones((1, 3)))
    o.data.materials.append(mat)
    sd = o.modifiers.new('Sub', 'SUBSURF'); sd.levels = 1; sd.render_levels = 1
    return o

def slab(cx, cy, z0, ang, length, thick, height):
    """A thin upright wall along direction ang, centre cx,cy; returns verts, faces."""
    hl, ht = length / 2, thick / 2
    pts = np.array([[-hl, -ht, 0], [hl, -ht, 0], [hl, ht, 0], [-hl, ht, 0], [-hl, -ht, height], [hl, -ht, height], [hl, ht, height], [-hl, ht, height]])
    c, s_ = math.cos(ang), math.sin(ang); R = np.array([[c, -s_, 0], [s_, c, 0], [0, 0, 1]])
    return pts @ R.T + np.array([cx, cy, z0]), [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]

def half(kind, at, rot, tilt):
    K = KINDS[kind]; R = K['R']; nseg = K['nseg']; Hc = 0.8 * R
    peel = mat_peel(kind + 'Peel', K['peel']); pith = mat_white(kind + 'Pith', '#f8f1e2', 0.7, 0.5)
    pith.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*hexc('#fbf6ea'), 1)
    noise_bump(pith, 55, 0.5, 0.01, kind='voronoi'); 
    memb = mat_white(kind + 'Memb', '#f3e4c0', 0.45, 0.6)
    floor = mat_floor(kind + 'Floor', K['floor']); sacm = mat_sac(kind + 'Sac', *K['c'], K['glow'])
    objs = []
    # dome (bottom, mostly hidden): lathe of the peel
    prof = [(0.0, -Hc)] + [(R * math.sin(q), Hc * (math.cos(q) - 1) * -1 * -1 * 1) for q in []]
    prof = [(R * math.sin(q), -Hc * math.cos(q)) for q in np.linspace(0.0, math.pi / 2, 18)]
    prof = [(r, z) for r, z in prof]; prof[-1] = (R, 0.0)
    objs.append(lathe([(max(r, 1e-4), z) for r, z in prof] , mat=peel, steps=96, name=kind + 'Dome'))
    # rim: peel band then pith band, slightly dished
    rp = R * 0.968; rpi = R * (1 - K['pith']) - R * 0.03
    objs.append(lathe([(R, 0.0), (R, 0.004 * R), (rp, 0.006 * R)], mat=peel, steps=96, name='Lip'))
    objs.append(lathe([(rp, 0.006 * R), (rp * 0.995, 0.012 * R), ((rp + rpi) / 2, 0.02 * R), (rpi, 0.014 * R)], mat=pith, steps=96, name='Pith'))
    # floor of the segments
    objs.append(lathe([(1e-4, 0.0), (rpi, 0.0), (rpi, 0.014 * R)] , mat=floor, steps=96, name='Floor'))
    r0 = R * 0.075; r1 = rpi
    base_ang = rng.uniform(0, 2 * math.pi)
    cuts = base_ang + 2 * math.pi * (np.arange(nseg + 1) / nseg) + rng.normal(0, 0.03, nseg + 1); cuts[-1] = cuts[0] + 2 * math.pi
    # membranes and core
    V, F = [], []
    for k in range(nseg):
        a = cuts[k]; L_ = r1 - r0 * 0.5
        vv, ff = slab(math.cos(a) * (r0 * 0.5 + r1) / 2, math.sin(a) * (r0 * 0.5 + r1) / 2, 0.0, a, r1 - r0 * 0.5 + 0.03 * R, 0.022 * R, 0.085 * R)
        b = len(V); V.extend(vv.tolist()); F.extend([tuple(x + b for x in f) for f in ff])
    ncore = 36; b = len(V)
    for j in range(ncore):
        a = 2 * math.pi * j / ncore; rr = r0 * (1.0 + 0.5 * math.cos(nseg * a))
        V.append((rr * math.cos(a), rr * math.sin(a), 0.0)); V.append((rr * 0.9 * math.cos(a), rr * 0.9 * math.sin(a), 0.085 * R))
    for j in range(ncore):
        k = (j + 1) % ncore; F.append((b + 2 * j, b + 2 * k, b + 2 * k + 1, b + 2 * j + 1))
    F.append(tuple(b + 2 * j + 1 for j in range(ncore)))
    mm = mesh_obj(kind + 'Memb', np.array(V), F, memb, smooth=False); objs.append(mm)
    # sacs
    P, yaw, pitch, roll, Ls, Ws, Hs, rv = [], [], [], [], [], [], [], []
    L0, W0 = K['L'], K['W']
    for k in range(nseg):
        a0, a1 = cuts[k], cuts[k + 1]; am = (a0 + a1) / 2
        area = 0.5 * (a1 - a0) * (r1 ** 2 - r0 ** 2)
        for layer in range(4):
            n = int(area / (L0 * W0 * 0.42))
            r = np.sqrt(rng.uniform((r0 + 0.30 * L0) ** 2, (r1 - 0.10 * L0) ** 2, n))
            g = (0.55 * W0 + 0.016 * R) / r
            wdt = (a1 - a0) - 2 * g; ok = wdt > 1e-3
            a = a0 + g + rng.uniform(0, 1, n) * np.clip(wdt, 0, None)
            ed = np.clip(np.minimum.reduce([r - r0, r1 - r, r * (a - a0), r * (a1 - a)]) / (0.16 * R), 0, 1)
            H0 = 1.0 * W0
            lz = H0 * (0.45 + 0.42 * layer) + 0.7 * H0 * ed ** 0.7 + rng.uniform(0, 0.2 * H0, n)
            px, py = r * np.cos(a), r * np.sin(a)
            yw = (0.35 * a + 0.65 * am) + rng.normal(0, 0.3, n)
            sel = ok if isinstance(ok, np.ndarray) else np.full(n, bool(ok))
            P.append(np.stack([px, py, 0.014 * R + lz], 1)[sel]); yaw.append(yw[sel]); m_ = int(sel.sum())
            pitch.append(rng.normal(0.05, 0.14, m_)); roll.append(rng.uniform(-0.4, 0.4, m_))
            sz = rng.uniform(0.85, 1.15, m_); Ls.append(L0 * sz * rng.uniform(0.8, 1.15, m_)); Ws.append(W0 * sz * rng.uniform(0.9, 1.2, m_)); Hs.append(H0 * sz * rng.uniform(0.9, 1.15, m_))
            rv.append(rng.uniform(0, 1, m_))
    cat = lambda x: np.concatenate(x)
    sc = sacs_mesh(kind + 'Sacs', cat(P), cat(yaw), cat(pitch), cat(roll), cat(Ls), cat(Ws), cat(Hs), cat(rv), sacm); objs.append(sc)
    # pips, pale and glossy, lying on the juice
    pip = material('Pip', hexc('#efe3bd'), 0.3, coat=0.6)
    for _ in range(K['seeds']):
        a = rng.uniform(0, 2 * math.pi); rr_ = R * rng.uniform(0.2, 0.55)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=18, ring_count=10); sp = bpy.context.object
        sp.scale = (R * 0.075, R * 0.04, R * 0.022); sp.rotation_euler = (0, 0, a + rng.normal(0, 0.4)); sp.location = (rr_ * math.cos(a), rr_ * math.sin(a), 0.062 * R)
        sp.data.materials.append(pip)
        for pp in sp.data.polygons: pp.use_smooth = True
        objs.append(sp)
    for o in objs:
        o.location = (at[0], at[1], Hc * 0.97); o.rotation_euler = (tilt[0], tilt[1], rot)
    return objs

ONE = MODE == 'one'
items = [('grapefruit', 1.0), ('grapefruit', 0.96), ('orange', 0.8), ('orange', 0.78), ('lemon', 0.6), ('lemon', 0.58), ('lime', 0.5), ('lime', 0.5), ('orange', 0.74), ('lemon', 0.55)]
if ONE: items = [(ARGS[2], KINDS[ARGS[2]]['R'])]
pos = np.array([[rng.normal(0, 1.8), rng.normal(0, 1.8)] for _ in items]); rad = np.array([r for _, r in items])
for it in range(900):
    for i in range(len(items)):
        pos[i] *= 0.985
        for j in range(i + 1, len(items)):
            d = pos[j] - pos[i]; Ld = np.linalg.norm(d) + 1e-6; need = rad[i] + rad[j] + 0.03
            if Ld < need: push = (need - Ld) / 2 * d / Ld; pos[i] -= push; pos[j] += push
print('MATTER extent', np.abs(pos).max() + rad.max())
for (kind, r), (x, y) in zip(items, pos):
    half(kind, (x, y), rng.uniform(0, 6.28), (math.radians(rng.normal(0, 1.5)), math.radians(rng.normal(0, 1.5))))

# juice on the table: drops and a few thin glossy puddles, plus stray sacs
dm = bpy.data.materials.new('Juice'); dm.use_nodes = True; db = dm.node_tree.nodes['Principled BSDF']
db.inputs['Base Color'].default_value = (*hexc('#ffc9a0'), 1); db.inputs['Transmission Weight'].default_value = 1.0; db.inputs['Roughness'].default_value = 0.02; db.inputs['IOR'].default_value = 1.35
for k in range(30):
    i = rng.integers(0, len(items)); a = rng.uniform(0, 6.28); d = rad[i] + rng.uniform(0.04, 0.6)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=1, segments=16, ring_count=10); dr = bpy.context.object; rr_ = rng.uniform(0.015, 0.06)
    dr.scale = (rr_, rr_ * rng.uniform(0.8, 1.3), rr_ * 0.45); dr.location = (pos[i][0] + d * math.cos(a), pos[i][1] + d * math.sin(a), rr_ * 0.4); dr.data.materials.append(dm)
    for pp in dr.data.polygons: pp.use_smooth = True
box((16, 16, 0.2), (0, 0, -0.1), 0, ground)

sun(elevation=60, azimuth=125, strength=3.4, softness=0.3, color=hexc('#fff3e4'))
camera((0, 0, 13.6), (0, 0, 0), lens=(85 * 2.4 if ONE else 85))
import time; print('MATTER built', time.process_time())
if ONE:
    s.cycles.samples = 40; quick(SCALE, 40); save(os.path.join(CACHE, 'citrus-one.png'))
elif MODE == 'crop':
    x0, y0, x1, y1 = [float(v) for v in ARGS[2:6]]; r_ = s.render; r_.use_border = True; r_.use_crop_to_border = True
    r_.border_min_x, r_.border_max_x, r_.border_min_y, r_.border_max_y = x0, x1, 1 - y1, 1 - y0
    s.cycles.samples = int(ARGS[6]) if len(ARGS) > 6 else 48; save(os.path.join(CACHE, 'citrus-crop.png')); sys.exit(0) if False else None
else:
  go('citrus', 11.7, 13.8, 'Halved grapefruit, orange, lemon and lime packed tightly together and seen from directly above on a hot pink surface, every segment full of glistening translucent juice sacs, with white pith, thin peel and hard noon shadows.', 'Citrus Halves', (0.5, 0.5), samples=96)
