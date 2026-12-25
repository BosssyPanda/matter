import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
rng = np.random.default_rng(14)
s = fresh(1600, 1200, samples=64, bounces=5)
world_split('#9fb0b8', 1.0, '#aebcc2', 0.55)

# ---- settle stones on a height field, largest first, each at the lowest spot found
RES = 0.002; FW, FH = 0.62, 0.47
nx, ny = int(FW / RES), int(FH / RES)
field = np.zeros((ny, nx), dtype=np.float32)
sizes = np.concatenate([rng.lognormal(math.log(0.019), 0.42, 330), rng.lognormal(math.log(0.009), 0.3, 260)])
sizes = np.clip(sizes, 0.006, 0.058); sizes[::-1].sort(); sizes = sizes[:560]
stones = []
for sz in sizes:
    a = sz * rng.uniform(1.0, 1.35); b = sz * rng.uniform(0.7, 1.0); c = sz * rng.uniform(0.38, 0.62)
    yaw = rng.uniform(0, math.pi)
    R = int(max(a, b) / RES) + 2
    gy, gx = np.mgrid[-R:R + 1, -R:R + 1] * RES
    u = gx * math.cos(yaw) + gy * math.sin(yaw); v = -gx * math.sin(yaw) + gy * math.cos(yaw)
    q = (u / a) ** 2 + (v / b) ** 2; inside = q < 1
    prof = c * np.clip(1 - q, 0, 1) ** 0.42
    best = None
    for k in range(70):
        cx = rng.integers(R, nx - R); cy = rng.integers(R, ny - R)
        patch = field[cy - R:cy + R + 1, cx - R:cx + R + 1]
        zc = np.max(np.where(inside, patch + prof, -1))
        if best is None or zc < best[0]: best = (zc, cx, cy)
    zc, cx, cy = best
    patch = field[cy - R:cy + R + 1, cx - R:cx + R + 1]
    field[cy - R:cy + R + 1, cx - R:cx + R + 1] = np.where(inside, np.maximum(patch, zc + prof), patch)
    stones.append(((cx - nx / 2) * RES, -(cy - ny / 2) * RES, zc, a, b, c, yaw))
print('MATTER stones', len(stones))

# ---- one base mesh, noisy and bevelled by displacement; each stone is a transformed copy with its own mesh seed
def make_base(seed, sub=3):
    r = np.random.default_rng(seed)
    bm = bpy.data.meshes.new('P%d' % seed)
    import bmesh
    b = bmesh.new(); bmesh.ops.create_icosphere(b, subdivisions=sub, radius=1.0); 
    for v in b.verts:
        d = v.co.normalized(); n = 1 + 0.07 * math.sin(d.x * 4 + seed) * math.sin(d.y * 3 + seed * 2) + 0.05 * math.sin(d.z * 5 + seed * 3) + r.normal(0, 0.012)
        v.co = d * n
        # flatten like a pebble: rounded box feel
        v.co.x = math.copysign(abs(v.co.x) ** 0.92, v.co.x); v.co.y = math.copysign(abs(v.co.y) ** 0.92, v.co.y)
    b.to_mesh(bm); b.free()
    for p in bm.polygons: p.use_smooth = True
    return bm
bases = [make_base(i) for i in range(10)]

cols = {'slate': ['#3a4046', '#2f353b', '#4a5158', '#565d63'], 'chalk': ['#dcd8cb', '#cfcabb', '#e6e2d6'], 'ochre': ['#bd8f45', '#a97a34', '#cf9d52'],
        'rust': ['#9b4b2c', '#823c24', '#b2593a'], 'grey': ['#7b7e7f', '#92928c'], 'black': ['#1f2226']}
mats = []; veinset = set()
def stone_mat(name, hexs, veins):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; bs = n['Principled BSDF']
    co = n.new('ShaderNodeTexCoord'); oi = n.new('ShaderNodeObjectInfo')
    nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 5; nz.inputs['Detail'].default_value = 6
    t.links.new(co.outputs['Object'], nz.inputs['Vector'])
    cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (*hexc(hexs[0]), 1); cr.color_ramp.elements[1].color = (*hexc(hexs[-1]), 1)
    cr.color_ramp.elements[0].position = 0.35; cr.color_ramp.elements[1].position = 0.65
    rv = n.new('ShaderNodeMath'); rv.operation = 'ADD'; t.links.new(nz.outputs['Fac'], rv.inputs[0]); t.links.new(oi.outputs['Random'], rv.inputs[1]); rv.inputs[1].default_value = 0
    mixr = n.new('ShaderNodeMath'); mixr.operation = 'MULTIPLY_ADD'; t.links.new(nz.outputs['Fac'], mixr.inputs[0]); mixr.inputs[1].default_value = 0.35; mixr.inputs[2].default_value = 0.3
    t.links.new(mixr.outputs['Value'], cr.inputs['Fac'])
    base = cr.outputs['Color']
    if veins:
        wv = n.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 1.1; wv.inputs['Distortion'].default_value = 3; wv.inputs['Detail'].default_value = 2
        mp = n.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (rng.uniform(0, 3), rng.uniform(0, 3), rng.uniform(0, 3)); t.links.new(co.outputs['Object'], mp.inputs['Vector']); t.links.new(mp.outputs['Vector'], wv.inputs['Vector'])
        vr = n.new('ShaderNodeMapRange'); vr.inputs['From Min'].default_value = 0.955; vr.inputs['From Max'].default_value = 0.975; t.links.new(wv.outputs['Fac'], vr.inputs['Value'])
        mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs['B'].default_value = (*hexc('#efede6'), 1); t.links.new(base, mx.inputs['A']); t.links.new(vr.outputs['Result'], mx.inputs['Factor']); base = mx.outputs['Result']
    t.links.new(base, bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = 0.16; bs.inputs['Coat Weight'].default_value = 0.6; bs.inputs['Coat Roughness'].default_value = 0.03
    bmp = n.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value = 0.2; bmp.inputs['Distance'].default_value = 0.0006
    n2 = n.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 900; n2.inputs['Detail'].default_value = 3; t.links.new(co.outputs['Object'], n2.inputs['Vector']); t.links.new(n2.outputs['Fac'], bmp.inputs['Height']); t.links.new(bmp.outputs['Normal'], bs.inputs['Normal'])
    return m
for name, hl in cols.items():
    for vi, veins in enumerate((False, True)):
        if veins and name in ('chalk', 'ochre'): continue
        mats.append((name, stone_mat(f'{name}{vi}', hl, veins)))
        if veins: veinset.add(len(mats) - 1)
white = stone_mat('white', ['#fbfaf6', '#efede6'], False)
weights = {'slate': 5.5, 'chalk': 2.4, 'ochre': 2.0, 'rust': 1.5, 'grey': 1.8, 'black': 0.8}
names = [n_ for n_, _ in mats]
pw = np.array([weights[x] * (0.22 if k in veinset else 1.0) for k, x in enumerate(names)], dtype=float); pw /= pw.sum()
white_i = int(len(stones) * 0.47)
for i, (x, y, z, a, b, c, yaw) in enumerate(stones):
    o = bpy.data.objects.new('S%d' % i, bases[i % len(bases)]); bpy.context.collection.objects.link(o)
    o.location = (x, y, z); o.scale = (a * 1.0, b * 1.0, c * 1.05)
    o.rotation_euler = (rng.normal(0, 0.09), rng.normal(0, 0.09), yaw + rng.normal(0, 0.1))
    o.data.materials.clear() if False else None
    o.data = bases[i % len(bases)]
    mat = white if i == white_i else mats[rng.choice(len(mats), p=pw)][1]
    o.material_slots and None
    o.active_material = mat if o.data.users == 0 else None
    o.material_slots[0].link = 'OBJECT' if o.material_slots else None
    if not o.material_slots: o.data.materials.append(mat)
    o.material_slots[0].link = 'OBJECT'; o.material_slots[0].material = mat

# wet dark sand underneath
mg = bpy.data.materials.new('WetSand'); mg.use_nodes = True; mg.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*hexc('#1d1a17'), 1); mg.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.2
box((FW + .2, FH + .2, 0.01), (0, 0, -0.006), 0, mg)

# light: big soft box high at the upper left plus a small hard sun for wet highlights
rect_area((-0.35, 0.25, 0.9), (0, 0, 0), 0.9, 0.7, 22, hexc('#fff4e6'))
sun(elevation=58, azimuth=140, strength=1.5, softness=0.8, color=hexc('#fff0dc'))
camera((0, 0, 1.15), (0, 0, 0), lens=70)
bpy.context.scene.camera.data.sensor_width = 36
# crop to the field: view width = 36/70*1.15 = 0.59 m
go('pebbles', 1.05, 1.2, 'Tightly packed wet beach pebbles in slate, chalk, ochre and rust seen from directly above, with a single pure white stone among them.', 'Wet Pebbles', (0.5, 0.5), samples=80)
