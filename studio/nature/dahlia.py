import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
rng = np.random.default_rng(11)
s = fresh(1600, 1600, samples=160, bounces=4)
world_split('#2A0F1F', 1.5, '#3a1830', 0.25)

N, NU, NV = 560, 15, 9
GA = math.pi * (3 - math.sqrt(5))
deep, mid, rim = np.array(hexc('#4A0620')), np.array(hexc('#C2143A')), np.array(hexc('#F4917B'))
def ramp(f):
    f = np.clip(f, 0, 1)[..., None]
    a = np.clip(f * 2, 0, 1); b = np.clip(f * 2 - 1, 0, 1)
    return deep * (1 - a) + mid * a * (1 - b) + rim * b * (a > 0) if False else np.where(f < .5, deep * (1 - f * 2) + mid * (f * 2), mid * (1 - (f - .5) * 2) + rim * ((f - .5) * 2))

V, C, UVs = [], [], []
uu = np.linspace(0, 1, NU)[:, None]; vv = np.linspace(-1, 1, NV)[None, :]
for i in range(N):
    sN = (i + 0.5) / N
    ph = i * GA + rng.normal(0, 0.03)
    er = np.array([math.cos(ph), math.sin(ph), 0]); et = np.array([-math.sin(ph), math.cos(ph), 0]); ez = np.array([0, 0, 1.0])
    L = (0.13 + 0.87 * sN ** 0.72) * rng.uniform(0.93, 1.07)
    W = 0.215 * L * rng.uniform(0.9, 1.12) * (1 + 0.25 * (1 - sN))
    th0 = math.radians(80 - 68 * sN ** 0.8 + rng.normal(0, 4))
    bend = math.radians(46 - 52 * sN + rng.normal(0, 7))
    cup = 1.0 - 0.55 * sN
    twist = rng.normal(0, 0.05)
    if rng.random() < 0.07:  # a few bent petals
        bend += math.radians(rng.choice([-1, 1]) * rng.uniform(25, 45)); twist += rng.normal(0, 0.25); L *= 0.95
    u1 = np.linspace(0, 1, NU)
    th = th0 + bend * u1 ** 1.25
    dl = L / (NU - 1)
    rc = np.concatenate([[0], np.cumsum(np.cos(th[:-1] + np.diff(th) / 2) * dl)]); zc = np.concatenate([[0], np.cumsum(np.sin(th[:-1] + np.diff(th) / 2) * dl)])
    w = W * np.sin(math.pi * u1 ** 0.78) ** 0.55
    x = vv * w[:, None]
    lift = cup * (x ** 2) / (W * 0.9)
    ripple = 0.035 * W * np.sin(vv * 5 + u1[:, None] * 9 + i) * (u1[:, None] ** 1.5)
    nr, nz = -np.sin(th)[:, None], np.cos(th)[:, None]
    rb = 0.40 * math.sqrt(sN); zb = 0.34 * (1 - sN) ** 1.3
    rr = rb + rc[:, None] + nr * (lift + ripple) + 0 * vv
    zz = zb + zc[:, None] + nz * (lift + ripple) + 0 * vv + x * twist * 3 * (u1[:, None])
    P = er[None, None, :] * rr[..., None] + ez[None, None, :] * zz[..., None] + et[None, None, :] * x[..., None]
    P = P.reshape(-1, 3)
    f = sN * 0.95 - 0.12 + 0.4 * (u1[:, None] - 0.5) + rng.normal(0, 0.05) + 0 * vv
    f = f - 0.07 * (np.abs(vv) ** 3) * 0  # keep
    C.append(ramp(f.reshape(-1))); V.append(P)
    UVs.append(np.stack([np.broadcast_to(vv * 0.5 + 0.5, (NU, NV)).reshape(-1), np.broadcast_to(u1[:, None], (NU, NV)).reshape(-1)], 1))
V = np.concatenate(V); C = np.concatenate(C); UVs = np.concatenate(UVs)

m = bpy.data.materials.new('Petal'); m.use_nodes = True; t = m.node_tree; n = t.nodes
bsdf = n['Principled BSDF']; out = n['Material Output']
col = n.new('ShaderNodeVertexColor'); col.layer_name = 'col'
uvn = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (70, 2.2, 1)
nz = n.new('ShaderNodeTexNoise'); nz.inputs['Detail'].default_value = 6; nz.inputs['Roughness'].default_value = .6
bm = n.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.22; bm.inputs['Distance'].default_value = 0.002
t.links.new(uvn.outputs['UV'], mp.inputs['Vector']); t.links.new(mp.outputs['Vector'], nz.inputs['Vector']); t.links.new(nz.outputs['Fac'], bm.inputs['Height'])
t.links.new(col.outputs['Color'], bsdf.inputs['Base Color']); t.links.new(bm.outputs['Normal'], bsdf.inputs['Normal'])
bsdf.inputs['Roughness'].default_value = 0.5
bsdf.inputs['Sheen Weight'].default_value = 0.7; bsdf.inputs['Sheen Roughness'].default_value = 0.4
bsdf.inputs['Subsurface Weight'].default_value = 0.2; bsdf.inputs['Subsurface Radius'].default_value = (0.6, 0.08, 0.05); bsdf.inputs['Subsurface Scale'].default_value = 0.05
tr = n.new('ShaderNodeBsdfTranslucent'); mx = n.new('ShaderNodeMixShader'); mx.inputs[0].default_value = 0.3
t.links.new(col.outputs['Color'], tr.inputs['Color'])
t.links.new(bsdf.outputs['BSDF'], mx.inputs[1]); t.links.new(tr.outputs['BSDF'], mx.inputs[2]); t.links.new(mx.outputs['Shader'], out.inputs['Surface'])

o = mesh_obj('Dahlia', V, grid_faces_np(NU, NV, N), m)
vcol(o.data, 'col', C); uvmap(o.data, 'UVMap', UVs)
pass
print('MATTER tris', len(o.data.polygons) * 4)

tgt = np.array([0.0, 0.0, 0.2]); el = math.radians(56); d = 7.6
cam = tgt + d * np.array([0, -math.cos(el), math.sin(el)])
camera(tuple(cam), tuple(tgt), lens=100, fstop=6.0, focus=d - 0.25)
rect_area((-3.6, 1.2, 5.2), (0, 0.1, 0.2), 3.8, 3.8, 850, hexc('#fff0e2'))
rect_area((3.4, 4.2, 1.4), (0, 0, 0.3), 0.35, 5.0, 2600, hexc('#ffb59a'))
rect_area((2.5, -3.0, 2.0), (0, 0, 0.2), 4, 4, 90, hexc('#c08aa6'))
o.rotation_euler = (math.radians(5), math.radians(-4), math.radians(20))
go('dahlia', 6.2, 8.8, 'A single huge coral-to-crimson dahlia seen close up, its cupped petals spiralling from a deep red heart to pale rims against a dark aubergine background.', 'Dahlia', (0.5, 0.45), samples=56)
