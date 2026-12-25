import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
rng = np.random.default_rng(5)
s = fresh(1600, 1200, samples=128, bounces=8)
world_split('#26282b', 0.9, '#8896a6', 0.55)

# ---- ammonite: true logarithmic spiral, constant angular rib spacing so ribs tighten toward the centre
b = 0.17; a = 0.0105; TURNS = 4.35; T0 = 2 * math.pi * 0.35
NT, NP = 2600, 120
th = np.linspace(T0, 2 * math.pi * TURNS, NT)[:, None]
ph = np.linspace(0, 2 * math.pi, NP, endpoint=False)[None, :]
r_out = a * np.exp(b * th)
r_prev = a * np.exp(b * (th - 2 * math.pi))
H = 0.96 * (r_out - r_prev); r_in = r_out - H; rm = (r_out + r_in) / 2
Tz = 0.44
nrib = 33.0   # ribs per radian... per turn = 2pi*nrib/ (2pi)
def ribfun(t, p):
    # forward sweep of the ribs at the ventral shoulder, split into two near the rim
    tt = t + 0.28 * (1 + np.cos(p)) + 0.05 * np.sin(t * 2.7) + 0.035 * np.sin(t * 7.1 + 1) + 0.03 * np.sin(t * 13.3 + 2) * (0.5 + 0.5 * np.cos(p))
    A = 0.5 + 0.5 * np.cos(tt * nrib)
    B = 0.5 + 0.5 * np.cos(tt * nrib * 2 + 1.1)
    mixr = np.clip((p * 0 + (t - T0) / (2 * math.pi * 1.5)), 0, 1) * 0.0  # kept simple
    return (A ** 1.8 * 0.8 + 0.2 * B ** 2.5 * (0.5 + 0.5 * np.cos(p))) * (0.82 + 0.18 * np.sin(t * 3.3 + 0.7) * np.sin(t * 1.1))
rib = ribfun(th, ph)                       # 0 groove, 1 crest
vent = np.clip(0.5 + 0.5 * np.cos(ph), 0, 1)  # 1 at outer edge, 0 at inner (umbilical) edge
wgt = (0.25 + 0.75 * np.sqrt(vent)) * (1 - 0.25 * np.clip(-np.sin(ph) * np.sin(ph) * 0, 0, 1))
disp = 0.075 * H * rib * wgt - 0.02 * H
keel = 0.03 * H * np.exp(-(ph / 0.18) ** 2) + 0.03 * H * np.exp(-((ph - 2 * math.pi) / 0.18) ** 2)
sh = np.sign(np.cos(ph)) * np.abs(np.cos(ph)) ** 0.9
rho = rm + 0.5 * H * sh * 1.0 + (disp + keel) * (0.3 + np.abs(np.cos(ph)))
zz = Tz * H * np.sin(ph) * (1 + 0.15 * np.cos(ph) - 0.0) + 0 * th + disp * np.sin(ph) * 0.6
X = rho * np.cos(th); Y = rho * np.sin(th); Z = zz + 0 * rho
P = np.stack([X, Y, Z], -1).reshape(-1, 3)
Ptot = NT * NP
faces = []
ii, jj = np.meshgrid(np.arange(NT - 1), np.arange(NP), indexing='ij')
a0 = (ii * NP + jj).ravel(); a1 = (ii * NP + (jj + 1) % NP).ravel()
faces = np.stack([a0, a1, a1 + NP, a0 + NP], 1)
# end caps (broken aperture + tiny start)
capA = [list(range(NP))]; capB = [list(range((NT - 1) * NP, NT * NP))[::-1]]
shell = mesh_obj('Ammonite', P, faces.tolist() + capA + capB)
# colour bands: rib value + growth banding + noise
bands = 0.5 + 0.5 * np.sin(th * 0.9 * np.ones_like(ph) + ph * 0) 
col = np.stack([rib.reshape(-1), np.broadcast_to(bands, rib.shape).reshape(-1), rng.random(Ptot)], 1)
vcol(shell.data, 'rb', col)
# material: fossil shell
fm = bpy.data.materials.new('Fossil'); fm.use_nodes = True; t = fm.node_tree; n = t.nodes
bs = n['Principled BSDF']; out = n['Material Output']
vc = n.new('ShaderNodeVertexColor'); vc.layer_name = 'rb'
sep = n.new('ShaderNodeSeparateColor'); t.links.new(vc.outputs['Color'], sep.inputs['Color'])
tc = n.new('ShaderNodeTexCoord'); nz = n.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 9; nz.inputs['Detail'].default_value = 8
t.links.new(tc.outputs['Object'], nz.inputs['Vector'])
ramp = n.new('ShaderNodeMapRange')  # crest weight
t.links.new(sep.outputs['Red'], ramp.inputs['Value']); ramp.inputs['From Min'].default_value = 0.1; ramp.inputs['From Max'].default_value = 0.85
add = n.new('ShaderNodeMath'); add.operation = 'ADD'; t.links.new(ramp.outputs['Result'], add.inputs[0]); t.links.new(nz.outputs['Fac'], add.inputs[1])
sub = n.new('ShaderNodeMath'); sub.operation = 'SUBTRACT'; sub.inputs[1].default_value = 0.2; t.links.new(add.outputs['Value'], sub.inputs[0])
cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.0; cr.color_ramp.elements[1].position = 0.9
cr.color_ramp.elements[0].color = (*hexc('#6b3d20'), 1); cr.color_ramp.elements.new(0.5).color = (*hexc('#b98a5f'), 1); cr.color_ramp.elements[2].color = (*hexc('#efdfc0'), 1)
t.links.new(sub.outputs['Value'], cr.inputs['Fac']); t.links.new(cr.outputs['Color'], bs.inputs['Base Color'])
rr = n.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.75; rr.inputs['To Max'].default_value = 0.22
t.links.new(sub.outputs['Value'], rr.inputs['Value']); rr.inputs['From Min'].default_value = 0.0; rr.inputs['From Max'].default_value = 1.0
t.links.new(rr.outputs['Result'], bs.inputs['Roughness'])
bs.inputs['Coat Weight'].default_value = 0.25; bs.inputs['Coat Roughness'].default_value = 0.2
bm = n.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.25; bm.inputs['Distance'].default_value = 0.002
n2 = n.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 220; n2.inputs['Detail'].default_value = 5
t.links.new(tc.outputs['Object'], n2.inputs['Vector']); t.links.new(n2.outputs['Fac'], bm.inputs['Height']); t.links.new(bm.outputs['Normal'], bs.inputs['Normal'])
shell.data.materials.append(fm)
# matrix (sediment) cap
mm = material('Matrix', hexc('#5c5347'), 0.9)
cap_n = len(shell.data.polygons)
shell.data.materials.append(mm)
for pidx in (cap_n - 1, cap_n - 2): shell.data.polygons[pidx].material_index = 1
sub = shell.modifiers.new('S', 'SUBSURF'); sub.levels = 0; sub.render_levels = 1
shell.rotation_euler = (0, 0, math.radians(-62)); shell.location = (0.0, 0.0, 0.075)

# ---- graphite sand
G = 520; ext = 3.6
gx, gy = np.meshgrid(np.linspace(-ext, ext, G), np.linspace(-ext * 0.75, ext * 0.75, G))
dd = np.hypot(gx, gy)
gz = 0.04 * np.exp(-((dd - 1.12) / 0.20) ** 2) * (0.6 + 0.4 * np.sin(np.arctan2(gy, gx) * 3 + 1)) - 0.035 * np.exp(-(dd / 0.9) ** 2)
for k in range(6):  # soft wind ripples
    ang = rng.uniform(-0.4, 0.4); fr = rng.uniform(5, 13); gz += 0.004 * np.sin((gx * math.cos(ang) + gy * math.sin(ang)) * fr + rng.uniform(0, 6)) * rng.uniform(0.4, 1)
gz += rng.normal(0, 0.0007, gz.shape)
for k in range(90):
    cx, cy = rng.uniform(-3.4, 3.4), rng.uniform(-2.5, 2.5)
    if math.hypot(cx, cy) < 1.0: continue
    rr = rng.uniform(0.015, 0.06)
    gz += rr * 0.32 * np.exp(-(((gx - cx) ** 2 + (gy - cy) ** 2) / (rr * 1.6) ** 2) ** 1.2)
Pg = np.stack([gx, gy, gz], -1).reshape(-1, 3)
sand = mesh_obj('Sand', Pg, grid_faces_np(G, G, 1).tolist())
sm = bpy.data.materials.new('Sand'); sm.use_nodes = True; t2 = sm.node_tree; n3 = t2.nodes; b3 = n3['Principled BSDF']
t3 = n3.new('ShaderNodeTexNoise'); t3.inputs['Scale'].default_value = 1500; t3.inputs['Detail'].default_value = 3
cg = n3.new('ShaderNodeValToRGB'); cg.color_ramp.elements[0].color = (*hexc('#2a2c31'), 1); cg.color_ramp.elements[1].color = (*hexc('#62666e'), 1)
cg.color_ramp.elements[0].position = 0.35; cg.color_ramp.elements[1].position = 0.7
tco = n3.new('ShaderNodeTexCoord'); t2.links.new(tco.outputs['Object'], t3.inputs['Vector']); t2.links.new(t3.outputs['Fac'], cg.inputs['Fac']); t2.links.new(cg.outputs['Color'], b3.inputs['Base Color'])
b3.inputs['Roughness'].default_value = 0.8
bm3 = n3.new('ShaderNodeBump'); bm3.inputs['Strength'].default_value = 1.0; bm3.inputs['Distance'].default_value = 0.004; t2.links.new(t3.outputs['Fac'], bm3.inputs['Height']); t2.links.new(bm3.outputs['Normal'], b3.inputs['Normal'])
sand.data.materials.append(sm)

# ---- light & camera: low raking sun from the left, cool fill
sun(elevation=11, azimuth=172, strength=6.5, softness=1.2, color=hexc('#ffe7cc'))
tgt = np.array([-0.55, 0.15, 0.1]); el = math.radians(60); d = 8.2
cam = tgt + d * np.array([0.0, -math.cos(el), math.sin(el)])
camera(tuple(cam), tuple(tgt), lens=85, fstop=9, focus=d)
go('ammonite', 7.3, 9.2, 'A cream and umber fossil ammonite with tightly ribbed whorls lies half-sunk in dark graphite sand, lit by low raking sunlight from the left.', 'Ammonite', (0.58, 0.46))
