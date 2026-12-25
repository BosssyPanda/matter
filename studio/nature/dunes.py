import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
rng = np.random.default_rng(21)
W, Hh = 2000, 1000
s = fresh(W, Hh, samples=64, bounces=5)

# ---- world: pale clean sky, camera sees it bright, lighting from it is dimmer and violet
t = s.world.node_tree; n = t.nodes; n.clear()
tc = n.new('ShaderNodeTexCoord'); sp = n.new('ShaderNodeSeparateXYZ'); mr = n.new('ShaderNodeMapRange'); cr = n.new('ShaderNodeValToRGB')
t.links.new(tc.outputs['Generated'], sp.inputs[0]); t.links.new(sp.outputs['Z'], mr.inputs['Value']); mr.inputs['From Min'].default_value = 0.0; mr.inputs['From Max'].default_value = 0.32; mr.clamp = True
t.links.new(mr.outputs['Result'], cr.inputs['Fac'])
cr.color_ramp.elements[0].color = (*hexc('#fbe9d6'), 1); cr.color_ramp.elements[1].color = (*hexc('#86aed8'), 1)
bgc = n.new('ShaderNodeBackground'); bgc.inputs[1].default_value = 1.4
bga = n.new('ShaderNodeBackground'); bga.inputs[0].default_value = (*hexc('#8c72ac'), 1); bga.inputs[1].default_value = 0.62
lp = n.new('ShaderNodeLightPath'); mx = n.new('ShaderNodeMixShader'); o = n.new('ShaderNodeOutputWorld')
t.links.new(cr.outputs['Color'], bgc.inputs[0]); t.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); t.links.new(bga.outputs[0], mx.inputs[1]); t.links.new(bgc.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0])

# ---- frustum-shaped grid: constant screen-space resolution
NX, NY = 1160, 700
cam_h = 1.9
j = np.arange(NY)
inv = np.linspace(1 / 2.6, 1 / 170, NY)
yy = 1 / inv                                       # distance along view axis
u = np.linspace(-0.78, 0.78, NX)
X = (u[None, :] * 2 * math.tan(math.radians(25)) * yy[:, None]); Y = np.broadcast_to(yy[:, None], X.shape).copy()
def smooth(x, y):  # cheap smooth noise from a few sines
    return (np.sin(x * 0.037 + y * 0.021 + 1.3) + 0.7 * np.sin(x * 0.083 - y * 0.051 + 2.1) + 0.5 * np.sin(x * 0.19 + y * 0.13 + 0.4)) / 2.2
A = math.radians(-38)
def phase(x, y, lam, warp):
    return (x * math.cos(A) + y * math.sin(A)) / lam + warp
def prof(tt):  # sawtooth with gentle windward slope and a steep sharp-crested slipface, LUT blurred slightly
    g = np.linspace(0, 1, 4096, endpoint=False); k = 0.8
    f = np.where(g < k, (g / k) ** 1.35, 1 - ((g - k) / (1 - k)) ** 1.0 * 1.0)
    f3 = np.concatenate([f, f, f]); sig = 0.006 * 4096; ker = np.exp(-0.5 * ((np.arange(-300, 301)) / sig) ** 2); ker /= ker.sum()
    fb = np.convolve(f3, ker, 'same')[4096:8192]
    return np.interp(tt % 1.0, np.append(g, 1.0), np.append(fb, fb[0]))
def height(x, y):
    h = 0
    w1 = 0.55 * smooth(x * 1.3, y * 1.3) + 0.25 * smooth(x * 2.9 + 40, y * 2.9)
    amp1 = 2.0 * (0.7 + 0.3 * smooth(x * 0.6 + 9, y * 0.6))
    d_ = np.hypot(x, y)
    wn_ = np.clip(1 - (d_ - 22) / 30, 0, 1); wm_ = np.clip(1 - (d_ - 40) / 70, 0, 1) * (1 - wn_)
    h += wn_ * amp1 * prof(phase(x, y, 15, w1)) + wm_ * 2.0 * (0.5 - 0.5 * np.cos(2 * math.pi * (lambda q: q + 0.16 * np.sin(2 * math.pi * q))(phase(x, y, 26, 0.5 * smooth(x * .8, y * .8))))) + (1 - wn_ - wm_) * 3.2 * (0.7 + 0.3 * smooth(x * 0.3, y * 0.3)) * (0.5 - 0.5 * np.cos(2 * math.pi * phase(x, y, 66, 0.4 * smooth(x * .5, y * .5))))
    w2 = 0.4 * smooth(x * 3.1 + 5, y * 2.2)
    h += np.clip(1 - (d_ - 14) / 40, 0, 1) * 0.5 * (0.6 + 0.4 * smooth(x + 3, y * 1.7)) * prof(phase(x, y, 5.6, w2 + 0.3))
    h += 5.5 * (0.5 - 0.5 * np.cos(2 * math.pi * (phase(x, y - 60, 150, 0.1 * smooth(x * .4, y * .4)) - 0.1)))
    # footprints along a path from the lower right to the mid distance
    py = np.linspace(4.5, 30, 40); px = 1.8 - 0.1 * (py - 4.5) + 0.3 * np.sin(py * 0.25)
    for k in range(len(py)):
        side = 0.13 if k % 2 else -0.13
        d = np.array([-0.07, 1.0]); d = d / np.linalg.norm(d)
        cx, cy = px[k] + side * 0.99, py[k]
        dx, dy = x - cx, y - cy
        a_ = dx * d[1] - dy * d[0]; b_ = dx * d[0] + dy * d[1]
        r2 = (a_ / 0.075) ** 2 + (b_ / 0.17) ** 2
        h += -0.045 * np.exp(-r2 ** 1.6) + 0.012 * np.exp(-((np.sqrt(r2) - 1.25) / 0.35) ** 2)
    return h
Z = height(X, Y)
z0 = float(height(np.array([0.0]), np.array([0.0]))[0]); print('MATTER z0', z0, 'near max', Z[:30].max(), 'near min', Z[:30].min())
Z = Z - z0 + 0.0
P = np.stack([X, Y, Z], -1).reshape(-1, 3)
ground = mesh_obj('Dunes', P, grid_faces_np(NY, NX, 1).tolist())
gm = bpy.data.materials.new('Sand'); gm.use_nodes = True; t2 = gm.node_tree; n2 = t2.nodes; bs = n2['Principled BSDF']
co = n2.new('ShaderNodeTexCoord')
mp = n2.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value = (0, 0, A); t2.links.new(co.outputs['Object'], mp.inputs['Vector'])
wv = n2.new('ShaderNodeTexWave'); wv.wave_type = 'BANDS'; wv.bands_direction = 'X'; wv.inputs['Scale'].default_value = 5.5; wv.inputs['Distortion'].default_value = 3.0; wv.inputs['Detail'].default_value = 3; wv.inputs['Detail Scale'].default_value = 1.4
t2.links.new(mp.outputs['Vector'], wv.inputs['Vector'])
gr = n2.new('ShaderNodeTexNoise'); gr.inputs['Scale'].default_value = 700; gr.inputs['Detail'].default_value = 2; t2.links.new(co.outputs['Object'], gr.inputs['Vector'])
b1 = n2.new('ShaderNodeBump'); b1.inputs['Strength'].default_value = 0.55; b1.inputs['Distance'].default_value = 0.03; t2.links.new(wv.outputs['Fac'], b1.inputs['Height'])
b2 = n2.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = 0.35; b2.inputs['Distance'].default_value = 0.002; t2.links.new(gr.outputs['Fac'], b2.inputs['Height']); t2.links.new(b1.outputs['Normal'], b2.inputs['Normal'])
t2.links.new(b2.outputs['Normal'], bs.inputs['Normal'])
cc = n2.new('ShaderNodeValToRGB'); cc.color_ramp.elements[0].color = (*hexc('#c98a5e'), 1); cc.color_ramp.elements[1].color = (*hexc('#e8bd92'), 1); t2.links.new(gr.outputs['Fac'], cc.inputs['Fac'])
cd = n2.new('ShaderNodeNewGeometry'); camd = n2.new('ShaderNodeCameraData'); hz = n2.new('ShaderNodeMapRange'); hz.inputs['From Min'].default_value = 40; hz.inputs['From Max'].default_value = 190; hz.inputs['To Max'].default_value = 0.7; hz.clamp = True
t2.links.new(camd.outputs['View Distance'], hz.inputs['Value'])
hm = n2.new('ShaderNodeMix'); hm.data_type = 'RGBA'; hm.inputs['B'].default_value = (*hexc('#d9bfb4'), 1)
t2.links.new(cc.outputs['Color'], hm.inputs['A']); t2.links.new(hz.outputs['Result'], hm.inputs['Factor']); t2.links.new(hm.outputs['Result'], bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value = 0.88; bs.inputs['Sheen Weight'].default_value = 0.35
ground.data.materials.append(gm)

sun(elevation=8, azimuth=198, strength=7.5, softness=0.9, color=hexc('#ffa264'))
tilt = math.radians(6.0)
camera((0, 0, cam_h), (4, 40, cam_h - 40 * math.tan(tilt)), lens=40)
bpy.context.scene.camera.data.sensor_width = 36
go('dunes', 5, 150, 'Sharp-crested sand dunes with fine wind ripples in low sun, the lit slopes glowing apricot and the lee sides in violet-brown shadow, with a thin line of footprints crossing the foreground under a pale sky.', 'Dune Light', (0.5, 0.62), samples=96)
