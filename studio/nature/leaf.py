import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
rng = np.random.default_rng(55)
s = fresh(1200, 1600, samples=72, bounces=6)
world_split('#e9a98f', 1.0, '#d9a0a8', 0.7)
WALL_Y = 1.0

LW, LL = 0.80, 1.0   # leaf width and length in metres
RES = 1280
yy, xx = np.mgrid[0:RES, 0:RES] / (RES - 1)
A = (xx - 0.5) * LW; B = yy * LL   # across, along

def seg_dist(ax, ay, bx, by):
    px, py = A - ax, B - ay; dx, dy = bx - ax, by - ay
    t = np.clip((px * dx + py * dy) / (dx * dx + dy * dy), 0, 1)
    return np.hypot(px - t * dx, py - t * dy), t
def hw_of(b): 
    q = np.clip((b - 0.02) / 0.98, 0, 1)
    return 0.40 * np.sin(np.pi * q ** 0.62) ** 0.72
def leaf_maps(seed, torn=False):
    r = np.random.default_rng(seed)
    hw = hw_of(B) * (1 + 0.02 * np.sin(B * 17 + seed))
    mask = np.abs(A) < hw
    mask &= B > 0.045
    # heart notch at the base
    mask &= ~((B < 0.13) & (np.abs(A) < (0.13 - B) * 0.45))
    veins = np.zeros_like(A)
    mid = np.exp(-(A / (0.011 * (1.2 - 0.8 * B))) ** 2) * (B > 0.04)
    veins = np.maximum(veins, mid)
    for sgn in (-1, 1):
        for k in range(7):
            uk = 0.19 + 0.105 * k + r.normal(0, 0.012); sw = 0.12 + r.normal(0, 0.015)
            x0, y0 = sgn * 0.035, uk; x1 = sgn * (0.43), uk + sw + 0.05 + 0.02 * k
            d, t = seg_dist(x0, y0, x1, y1 := y0 + 0.13 + 0.05 * (k < 5)) if False else seg_dist(x0, y0, sgn * 0.44, uk + 0.17)
            wd = 0.005 + 0.019 * t ** 1.6
            # slits cut from the edge to near the midrib; not every slit reaches the edge fully
            if k >= 1: mask &= ~((d < wd) & (t > 0.22))
            # the vein sits just behind the slit
            d2, t2 = seg_dist(sgn * 0.02, uk - 0.065, sgn * 0.42, uk + 0.1)
            veins = np.maximum(veins, np.exp(-(d2 / 0.0045) ** 2) * (0.9 - 0.3 * t2))
        # between the slits fine veins
        for k in range(18):
            c = 0.06 + 0.052 * k
            d3, t3 = seg_dist(sgn * 0.015, c, sgn * 0.40 * (0.6 + 0.4 * (c < 0.9)), c + 0.1)
            veins = np.maximum(veins, np.exp(-(d3 / 0.0022) ** 2) * 0.55)
    for k in range(4):
        hx, hy = r.choice([-1, 1]) * r.uniform(0.08, 0.16), r.uniform(0.22, 0.7)
        mask &= ~(((A - hx) / 0.018) ** 2 + ((B - hy) / 0.04) ** 2 < 1)
    if torn:
        n1 = np.sin(B * 90 + 1) * 0.012 + np.sin(B * 213) * 0.006 + np.sin(A * 170) * 0.004
        cut = (A > 0.12) & (np.abs(B - 0.55) < 0.02 + (A - 0.12) * 0.55 + n1 * 2.5)
        mask &= ~cut
    veins = np.clip(veins, 0, 1) * mask
    fine = r.random((RES // 8, RES // 8)).astype(np.float32); fine = np.kron(fine, np.ones((8, 8), dtype=np.float32))
    rgba = np.stack([veins, mask.astype(np.float32), fine * 0.5 + 0.25, np.ones_like(A)], -1).astype(np.float32)
    im = bpy.data.images.new('Leaf%d' % seed, RES, RES, float_buffer=True, is_data=True)
    im.pixels.foreach_set(rgba.ravel()); im.update()
    return im
def leaf_material(im, shade):
    m = bpy.data.materials.new('Leaf'); m.use_nodes = True; t = m.node_tree; n = t.nodes; bs = n['Principled BSDF']; out = n['Material Output']
    uv = n.new('ShaderNodeUVMap'); it = n.new('ShaderNodeTexImage'); it.image = im; it.interpolation = 'Linear'; it.extension = 'EXTEND'
    t.links.new(uv.outputs['UV'], it.inputs['Vector'])
    sp = n.new('ShaderNodeSeparateColor'); t.links.new(it.outputs['Color'], sp.inputs['Color'])
    cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.0; cr.color_ramp.elements[1].position = 0.7
    cr.color_ramp.elements[0].color = (*hexc(shade[0]), 1); cr.color_ramp.elements[1].color = (*hexc(shade[1]), 1)
    nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 5; nz.inputs['Detail'].default_value = 5; t.links.new(uv.outputs['UV'], nz.inputs['Vector'])
    mx = n.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = 0.35; t.links.new(nz.outputs['Fac'], mx.inputs[0]); t.links.new(sp.outputs['Blue'], mx.inputs[2])
    t.links.new(mx.outputs['Value'], cr.inputs['Fac'])
    vm = n.new('ShaderNodeMix'); vm.data_type = 'RGBA'; vm.inputs['B'].default_value = (*hexc('#9cc454'), 1); t.links.new(cr.outputs['Color'], vm.inputs['A'])
    vv = n.new('ShaderNodeMath'); vv.operation = 'MULTIPLY'; vv.inputs[1].default_value = 0.8; t.links.new(sp.outputs['Red'], vv.inputs[0]); t.links.new(vv.outputs['Value'], vm.inputs['Factor'])
    t.links.new(vm.outputs['Result'], bs.inputs['Base Color'])
    bm = n.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.6; bm.inputs['Distance'].default_value = 0.004; t.links.new(sp.outputs['Red'], bm.inputs['Height']); t.links.new(bm.outputs['Normal'], bs.inputs['Normal'])
    bs.inputs['Roughness'].default_value = 0.32; bs.inputs['Coat Weight'].default_value = 0.7; bs.inputs['Coat Roughness'].default_value = 0.07
    bs.inputs['Subsurface Weight'].default_value = 0.25; bs.inputs['Subsurface Radius'].default_value = (0.4, 0.9, 0.2); bs.inputs['Subsurface Scale'].default_value = 0.02
    th = n.new('ShaderNodeMath'); th.operation = 'GREATER_THAN'; th.inputs[1].default_value = 0.5; t.links.new(sp.outputs['Green'], th.inputs[0])
    tr = n.new('ShaderNodeBsdfTransparent'); mix = n.new('ShaderNodeMixShader'); t.links.new(th.outputs['Value'], mix.inputs[0]); t.links.new(tr.outputs['BSDF'], mix.inputs[1])
    # back side lighter, a little translucent
    tl = n.new('ShaderNodeBsdfTranslucent'); tl.inputs['Color'].default_value = (*hexc('#5d9a2c'), 1)
    mtl = n.new('ShaderNodeMixShader'); mtl.inputs[0].default_value = 0.28; t.links.new(bs.outputs['BSDF'], mtl.inputs[1]); t.links.new(tl.outputs['BSDF'], mtl.inputs[2])
    t.links.new(mtl.outputs['Shader'], mix.inputs[2]); t.links.new(mix.outputs['Shader'], out.inputs['Surface'])
    return m
def leaf_obj(seed, loc, yaw, tilt, roll, scale, torn, shade):
    NXl, NYl = 70, 130
    gx, gy = np.meshgrid(np.linspace(0, 1, NXl), np.linspace(0, 1, NYl))
    a = (gx - 0.5) * LW; b = gy * LL
    z = 0.42 * np.abs(a) ** 1.25 - 0.55 * np.clip(b - 0.12, 0, None) ** 2 + 0.012 * np.sin(b * 38 + a * 20) * np.clip(np.abs(a) * 4, 0, 1) + 0.06 * b * (b - 1) * 0
    P = np.stack([a, b, z], -1).reshape(-1, 3)
    o = mesh_obj('Leaf', P, grid_faces_np(NYl, NXl, 1).tolist())
    uvmap(o.data, 'UVMap', np.stack([gx.reshape(-1), gy.reshape(-1)], 1))
    o.data.materials.append(leaf_material(leaf_maps(seed, torn), shade))
    o.scale = (scale, scale, scale); o.location = loc
    o.rotation_euler = (math.radians(90 + tilt), math.radians(roll), math.radians(yaw)); o.rotation_mode = 'XYZ'
    return o
# three leaves, the last one smaller, all facing the camera and the sun
leaf_obj(1, (-0.35, 0.15, -1.05), 0, -8, -10, 1.25, True, ('#12522a', '#2b8038'))
leaf_obj(2, (0.5, 0.3, -0.45), 0, -14, 28, 1.05, False, ('#17592c', '#3a8c3c'))
leaf_obj(3, (-0.2, 0.45, 0.3), 0, -6, -34, 0.9, False, ('#0f4a27', '#25773a'))

wm = material('Plaster', hexc('#F0A982'), 0.82, sheen=0.1); wt = wm.node_tree; wn = wt.nodes; wc = wn.new('ShaderNodeTexCoord')
nz = wn.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.2; nz.inputs['Detail'].default_value = 8; mp = wn.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 5, 1)
wt.links.new(wc.outputs['Object'], mp.inputs['Vector']); wt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
n2 = wn.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 260; n2.inputs['Detail'].default_value = 3; wt.links.new(wc.outputs['Object'], n2.inputs['Vector'])
bm1 = wn.new('ShaderNodeBump'); bm1.inputs['Strength'].default_value = 0.35; bm1.inputs['Distance'].default_value = 0.02; wt.links.new(nz.outputs['Fac'], bm1.inputs['Height'])
bm2 = wn.new('ShaderNodeBump'); bm2.inputs['Strength'].default_value = 0.5; bm2.inputs['Distance'].default_value = 0.002; wt.links.new(n2.outputs['Fac'], bm2.inputs['Height']); wt.links.new(bm1.outputs['Normal'], bm2.inputs['Normal'])
wt.links.new(bm2.outputs['Normal'], wn['Principled BSDF'].inputs['Normal'])
cc = wn.new('ShaderNodeValToRGB'); cc.color_ramp.elements[0].color = (*hexc('#f2965f'), 1); cc.color_ramp.elements[1].color = (*hexc('#ffb582'), 1); wt.links.new(nz.outputs['Fac'], cc.inputs['Fac']); wt.links.new(cc.outputs['Color'], wn['Principled BSDF'].inputs['Base Color'])
box((12, 0.2, 12), (0, WALL_Y + 0.1, 0), 0, wm)
sun(elevation=30, azimuth=-118, strength=5.0, softness=0.3, color=hexc('#fff0da'))
camera((0.05, -2.7, -0.15), (0.0, 0.5, -0.15), lens=50)
go('leaf-shadow', 2.8, 4.0, 'Three large split tropical leaves in hard sun against a peach plaster wall, their crisp shadows falling across it, one leaf with a torn edge.', 'Leaf Shadow', (0.42, 0.5), samples=72)
