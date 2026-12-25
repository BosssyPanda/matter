import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
s = fresh(1600, 1200, samples=64, bounces=4)
world_split('#06161a', 0.0, '#5f8f9a', 0.22)
rng = np.random.default_rng(3)
NXg, NYg = 900, 700; SX, SY = 15.0, 11.8
gx, gy = np.meshgrid(np.linspace(-SX / 2, SX / 2, NXg), np.linspace(-SY / 2, SY / 2, NYg))
WIND = math.radians(28)
waves = []
def add(n, lmin, lmax, amp_k, spread, q):
    for _ in range(n):
        lam = math.exp(rng.uniform(math.log(lmin), math.log(lmax))); th = WIND + rng.normal(0, spread)
        waves.append((lam, th, amp_k * lam / (2 * math.pi * math.sqrt(n)), rng.uniform(0, 6.28), q))
add(9, 4.8, 7.5, 0.17, 0.12, 0.9)    # swell
add(46, 1.1, 3.6, 0.34, 0.26, 0.95)    # wind sea
add(80, 0.2, 0.8, 0.28, 0.7, 0.8)    # chop
dx = np.zeros_like(gx); dy = np.zeros_like(gx); dz = np.zeros_like(gx); jac_x = np.zeros_like(gx); jac_y = np.zeros_like(gx); jxy = np.zeros_like(gx)
for lam, th, a_, ph, q in waves:
    k = 2 * math.pi / lam; ux, uy = math.cos(th), math.sin(th)
    arg = k * (gx * ux + gy * uy) + ph
    sn, cs = np.sin(arg), np.cos(arg)
    dx -= q * a_ * ux * sn; dy -= q * a_ * uy * sn; dz += a_ * cs
    jac_x += q * a_ * k * ux * ux * cs; jac_y += q * a_ * k * uy * uy * cs; jxy += q * a_ * k * ux * uy * cs
J = (1 - jac_x) * (1 - jac_y) - jxy ** 2
print('MATTER wave height', float(dz.min()), float(dz.max()), 'J', float(J.min()), float(J.max()))
foam = np.clip((0.50 - J) / 0.25, 0, 1)
P = np.stack([gx + dx, gy + dy, dz], -1).reshape(-1, 3)
sea = mesh_obj('Sea', P, grid_faces_np(NYg, NXg, 1).tolist())
vcol(sea.data, 'foam', np.stack([foam.reshape(-1)] * 3, 1))

m = bpy.data.materials.new('Water'); m.use_nodes = True; tt = m.node_tree; nn = tt.nodes; bs = nn['Principled BSDF']; out = nn['Material Output']
co = nn.new('ShaderNodeTexCoord'); sepw = nn.new('ShaderNodeSeparateXYZ'); tt.links.new(co.outputs['Object'], sepw.inputs[0])
# deep teal to bottle green, a broad drift across the sea
nz = nn.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.18; nz.inputs['Detail'].default_value = 3
mp = nn.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (4, 1, 0); tt.links.new(co.outputs['Object'], mp.inputs['Vector']); tt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
gx = nn.new('ShaderNodeMapRange'); gx.inputs['From Min'].default_value = -9; gx.inputs['From Max'].default_value = 10; tt.links.new(sepw.outputs['X'], gx.inputs['Value'])
mixc = nn.new('ShaderNodeMath'); mixc.operation = 'ADD'; tt.links.new(gx.outputs['Result'], mixc.inputs[0]); tt.links.new(nz.outputs['Fac'], mixc.inputs[1])
drift = nn.new('ShaderNodeValToRGB'); drift.color_ramp.elements[0].position = 0.55; drift.color_ramp.elements[1].position = 1.1
drift.color_ramp.elements[0].color = (*hexc('#03242a'), 1); drift.color_ramp.elements[1].color = (*hexc('#062a1c'), 1)
mix2 = nn.new('ShaderNodeMath'); mix2.operation = 'MULTIPLY'; mix2.inputs[1].default_value = 1.0; tt.links.new(mixc.outputs['Value'], mix2.inputs[0]); tt.links.new(mix2.outputs['Value'], drift.inputs['Fac'])
# height: troughs darker and deeper, crests lighter (thin water)
hr = nn.new('ShaderNodeMapRange'); hr.inputs['From Min'].default_value = -0.45; hr.inputs['From Max'].default_value = 0.5; hr.inputs['To Min'].default_value = 0.2; hr.inputs['To Max'].default_value = 2.8; hr.clamp = True
tt.links.new(sepw.outputs['Z'], hr.inputs['Value'])
sc = nn.new('ShaderNodeMix'); sc.data_type = 'RGBA'; sc.blend_type = 'MULTIPLY'; sc.inputs['Factor'].default_value = 1.0
tt.links.new(drift.outputs['Color'], sc.inputs['A'])
hv = nn.new('ShaderNodeCombineColor'); 
for k in ('Red', 'Green', 'Blue'): tt.links.new(hr.outputs['Result'], hv.inputs[k])
tt.links.new(hv.outputs['Color'], sc.inputs['B'])
fm = nn.new('ShaderNodeVertexColor'); fm.layer_name = 'foam'
fs = nn.new('ShaderNodeSeparateColor'); tt.links.new(fm.outputs['Color'], fs.inputs['Color'])
fn = nn.new('ShaderNodeTexNoise'); fn.inputs['Scale'].default_value = 6; fn.inputs['Detail'].default_value = 8; tt.links.new(co.outputs['Object'], fn.inputs['Vector'])
fmul = nn.new('ShaderNodeMath'); fmul.operation = 'MULTIPLY'; tt.links.new(fs.outputs['Red'], fmul.inputs[0]); tt.links.new(fn.outputs['Fac'], fmul.inputs[1])
fr = nn.new('ShaderNodeMapRange'); fr.inputs['From Min'].default_value = 0.10; fr.inputs['From Max'].default_value = 0.40; fr.clamp = True; tt.links.new(fmul.outputs['Value'], fr.inputs['Value'])
tt.links.new(sc.outputs['Result'], bs.inputs['Base Color'])
# water: glossy with capillary ripple; foam: matte white
cap = nn.new('ShaderNodeTexNoise'); cap.inputs['Scale'].default_value = 120; cap.inputs['Detail'].default_value = 4; tt.links.new(co.outputs['Object'], cap.inputs['Vector'])
bmp = nn.new('ShaderNodeBump'); bmp.inputs['Strength'].default_value = 0.25; bmp.inputs['Distance'].default_value = 0.02; tt.links.new(cap.outputs['Fac'], bmp.inputs['Height']); tt.links.new(bmp.outputs['Normal'], bs.inputs['Normal'])
bs.inputs['Roughness'].default_value = 0.05; bs.inputs['IOR'].default_value = 1.33
bs.inputs['Subsurface Weight'].default_value = 0.0
foam = nn.new('ShaderNodeBsdfDiffuse'); foam.inputs['Color'].default_value = (*hexc('#e6f1ec'), 1)
mx = nn.new('ShaderNodeMixShader'); tt.links.new(fr.outputs['Result'], mx.inputs[0]); tt.links.new(bs.outputs['BSDF'], mx.inputs[1]); tt.links.new(foam.outputs['BSDF'], mx.inputs[2]); tt.links.new(mx.outputs['Shader'], out.inputs['Surface'])
sea.data.materials.append(m)

# sun glitter belongs in the upper right corner
sun(elevation=62, azimuth=36, strength=9, softness=0.12, color=hexc('#fff1dc'))
camera((0, 0, 14), (0.0, 0.0, 0), lens=50)
go('sea-from-above', 12.5, 15.5, 'Open sea seen from directly above, deep teal shading to bottle green with white foam lines breaking across the swell and bright sun glitter in the upper right corner.', 'Sea From Above', (0.72, 0.28), samples=96)
