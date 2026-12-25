import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import bmesh
from mathutils import Vector, Matrix, Euler
rng = np.random.default_rng(31)
s = fresh(1200, 1600, samples=140, bounces=12)
s.cycles.transmission_bounces = 12; s.cycles.transparent_max_bounces = 12; s.cycles.volume_bounces = 2; s.cycles.sample_clamp_indirect = 8
world_split('#0b0b0d', 1.0, '#2b2a2e', 0.12)

def glass(name, tint_hex, dens, rough=0.04):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; bs = n['Principled BSDF']; out = n['Material Output']
    bs.inputs['Base Color'].default_value = (1, 1, 1, 1); bs.inputs['Transmission Weight'].default_value = 1.0; bs.inputs['Roughness'].default_value = rough; bs.inputs['IOR'].default_value = 1.545
    ab = n.new('ShaderNodeVolumeAbsorption'); ab.inputs['Color'].default_value = (*hexc(tint_hex), 1); ab.inputs['Density'].default_value = dens
    t.links.new(ab.outputs['Volume'], out.inputs['Volume'])
    # growth striations on the prism faces
    co = n.new('ShaderNodeTexCoord'); wv = n.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 90; wv.inputs['Distortion'].default_value = 2.5; wv.inputs['Detail'].default_value = 3
    mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (0.02, 0.02, 1.0); t.links.new(co.outputs['Object'], mp.inputs['Vector']); t.links.new(mp.outputs['Vector'], wv.inputs['Vector'])
    bm = n.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.08; bm.inputs['Distance'].default_value = 0.002; t.links.new(wv.outputs['Fac'], bm.inputs['Height']); t.links.new(bm.outputs['Normal'], bs.inputs['Normal'])
    return m
mats = {'smoky': glass('Smoky', '#8a7258', 0.45), 'smoky2': glass('Smoky2', '#6a5646', 0.8), 'citrine': glass('Citrine', '#f4b02a', 0.8), 'citrine2': glass('Citrine2', '#ee8e22', 0.6), 'clear': glass('Clear', '#e0dad0', 0.3)}
frost = material('Frost', hexc('#f1ece1'), 0.45, transmission=0.0)
fb = frost.node_tree.nodes['Principled BSDF']; fb.inputs['Emission Color'].default_value = (*hexc('#fff2da'), 1); fb.inputs['Emission Strength'].default_value = 0.02
slate = material('Slate', hexc('#0e0f11'), 0.85)
sn = slate.node_tree; no = sn.nodes; co = no.new('ShaderNodeTexCoord'); nz = no.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 7; nz.inputs['Detail'].default_value = 10; nz.noise_type = 'RIDGED_MULTIFRACTAL' if hasattr(nz, 'noise_type') else None
sn.links.new(co.outputs['Object'], nz.inputs['Vector']); bm = no.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.5; bm.inputs['Distance'].default_value = 0.02
sn.links.new(nz.outputs['Fac'], bm.inputs['Height']); sn.links.new(bm.outputs['Normal'], no['Principled BSDF'].inputs['Normal'])
cr = no.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (*hexc('#08090a'), 1); cr.color_ramp.elements[1].color = (*hexc('#2b2e33'), 1); sn.links.new(nz.outputs['Fac'], cr.inputs['Fac']); sn.links.new(cr.outputs['Color'], no['Principled BSDF'].inputs['Base Color'])

COLL = bpy.data.collections.new('Crystals'); bpy.context.scene.collection.children.link(COLL)
def crystal(length, rad, taper, mat, at, tilt, spin, seed):
    r = np.random.default_rng(seed)
    b = bmesh.new()
    ang = [2 * math.pi * i / 6 + r.normal(0, 0.05) for i in range(6)]
    rs = [rad * (1 + r.normal(0, 0.05)) for _ in range(6)]
    base = [b.verts.new((rs[i] * taper * math.cos(ang[i]), rs[i] * taper * math.sin(ang[i]), 0)) for i in range(6)]
    mid = [b.verts.new((rs[i] * math.cos(ang[i]), rs[i] * math.sin(ang[i]), length * 0.92)) for i in range(6)]
    sh = [b.verts.new((rs[i] * 0.97 * math.cos(ang[i]), rs[i] * 0.97 * math.sin(ang[i]), length)) for i in range(6)]
    th = rad * r.uniform(1.0, 1.35)
    ap = b.verts.new((r.normal(0, rad * 0.06), r.normal(0, rad * 0.06), length + th))
    for i in range(6):
        j = (i + 1) % 6
        b.faces.new((base[i], base[j], mid[j], mid[i])); b.faces.new((mid[i], mid[j], sh[j], sh[i]))
        # alternate tall and short termination facets, as quartz has
        b.faces.new((sh[i], sh[j], ap))
    b.faces.new(base[::-1])
    me = bpy.data.meshes.new('Q'); b.to_mesh(me); b.free()
    o = bpy.data.objects.new('Q', me); bpy.context.collection.objects.link(o); COLL.objects.link(o)
    me.materials.append(mat)
    for p in me.polygons: p.use_smooth = False
    bv = o.modifiers.new('Bv', 'BEVEL'); bv.width = rad * 0.025; bv.segments = 2; bv.limit_method = 'ANGLE'
    o.location = at; o.rotation_euler = Euler((tilt[0], tilt[1], spin), 'XYZ')
    return o, Matrix(o.matrix_world)
def flaws(o, length, rad, seed):
    r = np.random.default_rng(seed)
    for k in range(r.integers(2, 5)):  # frosted veils and cracks inside
        z = r.uniform(0.15, 0.8) * length
        f = bpy.data.meshes.new('F'); bm_ = bmesh.new(); bmesh.ops.create_circle(bm_, cap_ends=True, radius=rad * r.uniform(0.25, 0.6), segments=9)
        for v in bm_.verts: v.co += Vector((r.normal(0, rad * 0.06), r.normal(0, rad * 0.06), 0))
        bm_.to_mesh(f); bm_.free(); fo = bpy.data.objects.new('Flaw', f); bpy.context.collection.objects.link(fo); COLL.objects.link(fo); f.materials.append(frost)
        fo.parent = o; fo.location = (r.normal(0, rad * 0.12), r.normal(0, rad * 0.12), z); fo.rotation_euler = (r.normal(0, 0.25), r.normal(0, 0.25), r.uniform(0, 6))
        sd = fo.modifiers.new('S', 'SOLIDIFY'); sd.thickness = rad * 0.012
    for k in range(r.integers(4, 12)):  # bubble stream
        bpy.ops.mesh.primitive_uv_sphere_add(radius=rad * r.uniform(0.012, 0.04), segments=10, ring_count=6, location=(0, 0, 0)); bo = bpy.context.object
        COLL.objects.link(bo); bo.parent = o; bo.location = (r.normal(0, rad * 0.2), r.normal(0, rad * 0.2), r.uniform(0.2, 0.85) * length); bo.data.materials.append(frost)

# base matrix of slate with the crystals rooted in it
slab = bpy.data.meshes.new('Slab'); bmx = bmesh.new(); bmesh.ops.create_icosphere(bmx, subdivisions=4, radius=1.0)
for v in bmx.verts:
    v.co.z *= 0.35; v.co.x *= 2.4; v.co.y *= 1.8; v.co += Vector((rng.normal(0, 0.05), rng.normal(0, 0.05), rng.normal(0, 0.03)))
bmx.to_mesh(slab); bmx.free(); so = bpy.data.objects.new('Matrix', slab); bpy.context.collection.objects.link(so); slab.materials.append(slate)
for p in slab.polygons: p.use_smooth = True
so.location = (0, 0, -0.18)
sub = so.modifiers.new('Sub', 'SUBSURF'); sub.levels = 1
ds = so.modifiers.new('D', 'DISPLACE'); tx = bpy.data.textures.new('Rock', 'CLOUDS'); tx.noise_scale = 0.35; ds.texture = tx; ds.strength = 0.13
gnd = bpy.data.meshes.new('Floor'); bmg = bmesh.new(); bmesh.ops.create_grid(bmg, x_segments=2, y_segments=2, size=8); bmg.to_mesh(gnd); bmg.free()
go_ = bpy.data.objects.new('Floor', gnd); bpy.context.collection.objects.link(go_); gnd.materials.append(slate); go_.location = (0, 0, -0.36)

spec = []
kinds = ['smoky', 'citrine', 'smoky2', 'citrine2', 'citrine', 'smoky', 'clear']
for i in range(17):
    ang = rng.uniform(0, 2 * math.pi); dist = abs(rng.normal(0, 0.85)) * (0.35 + 0.65 * (i % 3) / 2)
    L = rng.uniform(0.7, 2.1) * (1.0 if i > 1 else 1.2); R = L * rng.uniform(0.11, 0.17)
    tiltmag = rng.uniform(0.12, 0.55) * (0.6 + 1.2 * dist)
    tilt = (tiltmag * math.sin(ang), -tiltmag * math.cos(ang))
    spec.append(((math.cos(ang) * dist, math.sin(ang) * dist, 0.02), L, R, kinds[i % len(kinds)], tilt))
# front-heavy tall hero crystals
for i, (at, L, R, kd, tilt) in enumerate(spec):
    o, _ = crystal(L, R, 0.75, mats[kd], at, tilt, rng.uniform(0, 6.28), 100 + i)
    flaws(o, L, R, 200 + i)
# two crystals lying on the slate
for i in range(2):
    L = rng.uniform(0.7, 1.1); R = L * 0.14
    o, _ = crystal(L, R, 0.9, mats['smoky' if i else 'citrine'], (rng.uniform(-1.3, -0.8) if i else rng.uniform(0.9, 1.4), rng.uniform(-1.1, -0.7), 0.02), (math.radians(80), 0), rng.uniform(0, 6.28), 300 + i)
    flaws(o, L, R, 400 + i)

# backlight: large softbox behind and above, thin strip for edge glow, faint warm key from the front left
bl_ = rect_area((0.6, 3.4, 2.4), (0, 0.0, 1.0), 3.6, 3.0, 16000, hexc('#fff0dc')); bl_.light_linking.receiver_collection = COLL
rl_ = rect_area((-2.4, 1.6, 2.2), (0, 0, 0.8), 0.5, 2.4, 1200, hexc('#ffd9a0')); rl_.light_linking.receiver_collection = COLL
rect_area((-2.8, -3.2, 1.6), (0, 0, 0.6), 3.0, 3.0, 150, hexc('#c9d3ff'))
camera((0.3, -8.6, 2.7), (0, 0, 1.05), lens=85, fstop=5.6, focus=8.5)
go('crystals', 7.0, 10.8, 'A cluster of six-sided smoky and citrine quartz crystals rising from black slate, lit from behind so their tips glow, with frosted inner flaws and bubbles caught inside.', 'Quartz Cluster', (0.5, 0.42), samples=120)
