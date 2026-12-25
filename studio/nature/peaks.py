import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
W, Hh = 2000, 1000
s = fresh(W, Hh, samples=48, bounces=3)
rng = np.random.default_rng(8)
LAT = {}
def vnoise(x, y, seed):
    if seed not in LAT: LAT[seed] = np.random.default_rng(seed).random((512, 512)).astype(np.float32)
    L = LAT[seed]
    xi = np.floor(x).astype(np.int64); yi = np.floor(y).astype(np.int64); fx = (x - xi).astype(np.float32); fy = (y - yi).astype(np.float32)
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy)
    a = L[yi & 511, xi & 511]; b = L[yi & 511, (xi + 1) & 511]; c = L[(yi + 1) & 511, xi & 511]; d = L[(yi + 1) & 511, (xi + 1) & 511]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
def rfbm(x, y, seed, octv=8, gain=0.5):
    tot, amp, f, norm, w = 0, 1.0, 1.0, 0, 1.0
    for o in range(octv):
        n = 1 - np.abs(2 * vnoise(x * f, y * f, seed + o) - 1)
        n = n * n * w; w = np.clip(n * 1.6, 0, 1)
        tot += n * amp; norm += amp; amp *= gain; f *= 2.03
    return tot / norm

layers = [  # distance km, base height, amplitude, half-depth, seed
    (5.8, 0.55, 1.55, 3.0, 101), (11.5, 0.95, 2.0, 4.0, 202), (19.0, 1.20, 3.0, 5.5, 303),
    (31.0, 1.10, 2.4, 8.0, 404), (49.0, 1.0, 2.2, 11.0, 505), (78.0, 0.95, 2.0, 16.0, 606)]
def terrain(x, y):
    z = np.zeros_like(x) - 0.3
    for k, (dist, h0, amp, hw, seed) in enumerate(layers):
        env = np.exp(-(((y - dist) / hw) ** 2) ** 0.9)
        r = rfbm(x * 0.30 + k * 7.7, y * 0.30, seed)
        zz = (h0 + amp * r) * env
        z = np.maximum(z, zz)
    return z

NX, NY = 1300, 520
cam_z = 1.75
inv = np.linspace(1 / 3.2, 1 / 190, NY); yy = 1 / inv
u = np.linspace(-0.65, 0.65, NX)
X = u[None, :] * 2 * math.tan(math.radians(20.5)) * yy[:, None]; Y = np.broadcast_to(yy[:, None], X.shape).copy()
Z = terrain(X, Y)
print('MATTER z range', Z.min(), Z.max())
V3 = np.stack([X, Y, Z], -1)
cuts = [0, int(np.searchsorted(yy, 10.5)), int(np.searchsorted(yy, 29)), NY]
parts = []
for a0, a1 in zip(cuts[:-1], cuts[1:]):
    a1 = min(a1 + 1, NY)
    parts.append(mesh_obj('Range', V3[a0:a1].reshape(-1, 3), grid_faces_np(a1 - a0, NX, 1).tolist()))
ter = parts[0]
m = bpy.data.materials.new('Rock'); m.use_nodes = True; t = m.node_tree; n = t.nodes; bs = n['Principled BSDF']; out = n['Material Output']
co = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); t.links.new(co.outputs['Object'], sp.inputs[0])
nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 8; t.links.new(co.outputs['Object'], nz.inputs['Vector'])
rc = n.new('ShaderNodeValToRGB'); rc.color_ramp.elements[0].color = (*hexc('#2c3446'), 1); rc.color_ramp.elements[1].color = (*hexc('#5d6577'), 1); t.links.new(nz.outputs['Fac'], rc.inputs['Fac'])
# snow / pale tops by height
hs = n.new('ShaderNodeMapRange'); hs.inputs['From Min'].default_value = 2.2; hs.inputs['From Max'].default_value = 3.4; hs.clamp = True; t.links.new(sp.outputs['Z'], hs.inputs['Value'])
sn = n.new('ShaderNodeMix'); sn.data_type = 'RGBA'; sn.inputs['B'].default_value = (*hexc('#c9d0de'), 1); t.links.new(rc.outputs['Color'], sn.inputs['A']); t.links.new(hs.outputs['Result'], sn.inputs['Factor'])
t.links.new(sn.outputs['Result'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = 0.9
bmp = n.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value = 0.2; bmp.inputs['Distance'].default_value = 0.02; nz2 = n.new('ShaderNodeTexNoise'); nz2.inputs['Scale'].default_value = 60; nz2.inputs['Detail'].default_value = 8
t.links.new(co.outputs['Object'], nz2.inputs['Vector']); t.links.new(nz2.outputs['Fac'], bmp.inputs['Height']); t.links.new(bmp.outputs['Normal'], bs.inputs['Normal'])
# mist: distance and valley pooling, haze colour warms toward the far horizon
camd = n.new('ShaderNodeCameraData'); dm = n.new('ShaderNodeMath'); dm.operation = 'DIVIDE'; dm.inputs[1].default_value = -24.0; t.links.new(camd.outputs['View Distance'], dm.inputs[0])
ex = n.new('ShaderNodeMath'); ex.operation = 'EXPONENT'; t.links.new(dm.outputs['Value'], ex.inputs[0])
fd = n.new('ShaderNodeMath'); fd.operation = 'SUBTRACT'; fd.inputs[0].default_value = 1.0; t.links.new(ex.outputs['Value'], fd.inputs[1])
hv = n.new('ShaderNodeMapRange'); hv.inputs['From Min'].default_value = 0.4; hv.inputs['From Max'].default_value = 2.6; hv.inputs['To Min'].default_value = 1.25; hv.inputs['To Max'].default_value = 0.45; hv.clamp = True; t.links.new(sp.outputs['Z'], hv.inputs['Value'])
fm = n.new('ShaderNodeMath'); fm.operation = 'MULTIPLY'; fm.use_clamp = True; t.links.new(fd.outputs['Value'], fm.inputs[0]); t.links.new(hv.outputs['Result'], fm.inputs[1])
hz = n.new('ShaderNodeMapRange'); hz.inputs['From Min'].default_value = 6; hz.inputs['From Max'].default_value = 90; hz.clamp = True; t.links.new(camd.outputs['View Distance'], hz.inputs['Value'])
hc = n.new('ShaderNodeValToRGB'); hc.color_ramp.elements[0].color = (*hexc('#6f86ad'), 1); hc.color_ramp.elements[1].color = (*hexc('#f1c3b4'), 1); t.links.new(hz.outputs['Result'], hc.inputs['Fac'])
em = n.new('ShaderNodeEmission'); em.inputs['Strength'].default_value = 0.9; t.links.new(hc.outputs['Color'], em.inputs['Color'])
mx = n.new('ShaderNodeMixShader'); t.links.new(fm.outputs['Value'], mx.inputs[0]); t.links.new(bs.outputs['BSDF'], mx.inputs[1]); t.links.new(em.outputs['Emission'], mx.inputs[2]); t.links.new(mx.outputs['Shader'], out.inputs['Surface'])
for p_ in parts: p_.data.materials.append(m)

# dawn sky: peach horizon rising to cold blue; the sun sits just out of frame, low, behind the range on the right
tw = s.world.node_tree; nw = tw.nodes; nw.clear()
tc = nw.new('ShaderNodeTexCoord'); spz = nw.new('ShaderNodeSeparateXYZ'); mrg = nw.new('ShaderNodeMapRange'); crs = nw.new('ShaderNodeValToRGB')
tw.links.new(tc.outputs['Generated'], spz.inputs[0]); tw.links.new(spz.outputs['Z'], mrg.inputs['Value']); mrg.inputs['From Min'].default_value = 0.0; mrg.inputs['From Max'].default_value = 0.55; mrg.clamp = True; tw.links.new(mrg.outputs['Result'], crs.inputs['Fac'])
crs.color_ramp.elements[0].color = (*hexc('#fbc6a8'), 1); crs.color_ramp.elements.new(0.3).color = (*hexc('#c3c5de'), 1); crs.color_ramp.elements[2].color = (*hexc('#4f6fa8'), 1)
bgc = nw.new('ShaderNodeBackground'); bgc.inputs[1].default_value = 1.0; bga = nw.new('ShaderNodeBackground'); bga.inputs[0].default_value = (*hexc('#5f7fb3'), 1); bga.inputs[1].default_value = 0.22
lp = nw.new('ShaderNodeLightPath'); mw = nw.new('ShaderNodeMixShader'); ow = nw.new('ShaderNodeOutputWorld')
tw.links.new(crs.outputs['Color'], bgc.inputs[0]); tw.links.new(lp.outputs['Is Camera Ray'], mw.inputs[0]); tw.links.new(bga.outputs[0], mw.inputs[1]); tw.links.new(bgc.outputs[0], mw.inputs[2]); tw.links.new(mw.outputs[0], ow.inputs[0])

sn_ = sun(elevation=4.0, azimuth=30, strength=70, softness=0.5, color=hexc('#ff8f5e'))
col_ = bpy.data.collections.new('LitRidge'); bpy.context.scene.collection.children.link(col_)
col_.objects.link(parts[1]); bpy.context.scene.collection.objects.unlink(parts[1]) if parts[1].name in bpy.context.scene.collection.objects else None
sn_.light_linking.receiver_collection = col_
camera((0, 0, cam_z), (0, 40, cam_z + 0.35), lens=50)
go('peaks', 3, 100, 'A mountain range at first light in six receding layers of pale mist, cold blue in shadow, with a single ridge catching pink-orange sun.', 'First Light', (0.62, 0.45), samples=64)
