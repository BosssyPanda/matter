import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
W, H = 1600, 1200
s = fresh(W, H, samples=96)
sky(hexc('#aab8e0'), 0.12)
sun(elevation=18, azimuth=-34, strength=9.0, softness=0.8, color=(1.0, 0.82, 0.62))

# ---- cobalt linen with soft folds, weave and slubs
rng = np.random.default_rng(7)
folds = []
for _ in range(9):
    px, py = rng.uniform(-8, 8), rng.uniform(-6, 6); a = rng.uniform(0, math.pi)
    folds.append((px, py, math.cos(a), math.sin(a), rng.uniform(0.22, 0.5) * rng.choice([-1, 1]), rng.uniform(0.5, 1.4)))
POTS = [(-0.1, 0.5, 1.45), (-3.1, -0.8, 1.25), (2.7, -1.3, 1.1)]   # x, y, flat radius
def cloth_h(x, y):
    h = np.zeros_like(x)
    for px, py, dx, dy, amp, wd in folds:
        d = (x - px) * -dy + (y - py) * dx; along = (x - px) * dx + (y - py) * dy
        h += amp * np.exp(-(d / wd) ** 2) * (0.6 + 0.4 * np.sin(along * 0.5 + px))
    h += 0.05 * np.sin(x * 1.7 + y * 0.6) + 0.035 * np.sin(y * 2.3 - x * 0.9)
    flat = np.ones_like(x)
    for cx, cy, r in POTS:
        q = np.clip((np.sqrt((x - cx) ** 2 + (y - cy) ** 2) - r * 0.95) / (r * 1.6), 0, 1); flat *= q * q * (3 - 2 * q)
    return h * flat
nx, ny = 380, 420; xs = np.linspace(-18, 18, nx); ys = np.linspace(-14, 22, ny); X, Y = np.meshgrid(xs, ys)
Z = cloth_h(X, Y)
vs = np.stack([X.ravel(), Y.ravel(), Z.ravel()], 1).tolist()
fs = [(j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i) for j in range(ny - 1) for i in range(nx - 1)]
me = bpy.data.meshes.new('Linen'); me.from_pydata(vs, [], fs); me.update()
for p in me.polygons: p.use_smooth = True
lin = bpy.data.objects.new('Linen', me); bpy.context.collection.objects.link(lin)
cm = tex_mat('Linen', hexc('#0f36c9'), 0.92, bump=0.0, sheen=0.12)
n = cm.node_tree; b = n.nodes['Principled BSDF']; L = n.links
tc = n.nodes.new('ShaderNodeTexCoord'); ck = n.nodes.new('ShaderNodeTexChecker'); ck.inputs['Scale'].default_value = 70
ns = n.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 7; ns.inputs['Detail'].default_value = 3
nsl = n.nodes.new('ShaderNodeMapping'); nsl.inputs['Scale'].default_value = (1, 14, 1)   # slubs run along the weft
L.new(tc.outputs['Object'], ck.inputs['Vector']); L.new(tc.outputs['Object'], nsl.inputs['Vector']); L.new(nsl.outputs['Vector'], ns.inputs['Vector'])
mix = n.nodes.new('ShaderNodeMath'); mix.operation = 'ADD'; L.new(ck.outputs['Fac'], mix.inputs[0]); L.new(ns.outputs['Fac'], mix.inputs[1])
bm = n.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.9; bm.inputs['Distance'].default_value = 0.02
L.new(mix.outputs['Value'], bm.inputs['Height']); L.new(bm.outputs['Normal'], b.inputs['Normal'])
cc = n.nodes.new('ShaderNodeMix'); cc.data_type = 'RGBA'; cc.blend_type = 'MULTIPLY'; cc.inputs['Factor'].default_value = 0.5; cc.inputs['A'].default_value = (*hexc('#0f36c9'), 1)
cr = n.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (0.65, 0.68, 0.85, 1); cr.color_ramp.elements[1].color = (1.1, 1.1, 1.1, 1)
L.new(ns.outputs['Fac'], cr.inputs['Fac']); L.new(cr.outputs['Color'], cc.inputs['B']); L.new(cc.outputs['Result'], b.inputs['Base Color'])
me.materials.append(cm)

# ---- enamel
def enamel(name, hexcol):
    m = tex_mat(name, hexc(hexcol), 0.14, bump=0.05, bump_scale=9, rough_var=0.07, color_var=0.22, coat=0.9, coat_rough=0.05)
    n = m.node_tree; b = n.nodes['Principled BSDF']; L = n.links
    tc = n.nodes.new('ShaderNodeTexCoord'); vo = n.nodes.new('ShaderNodeTexVoronoi'); vo.inputs['Scale'].default_value = 16; vo.inputs['Randomness'].default_value = 1
    ns = n.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 1.4; ns.inputs['Detail'].default_value = 2
    L.new(tc.outputs['Object'], vo.inputs['Vector']); L.new(tc.outputs['Object'], ns.inputs['Vector'])
    a = n.nodes.new('ShaderNodeMapRange'); a.inputs['From Min'].default_value = 0.05; a.inputs['From Max'].default_value = 0.12; a.inputs['To Min'].default_value = 1; a.inputs['To Max'].default_value = 0
    L.new(vo.outputs['Distance'], a.inputs['Value'])
    g = n.nodes.new('ShaderNodeMapRange'); g.inputs['From Min'].default_value = 0.60; g.inputs['From Max'].default_value = 0.66
    L.new(ns.outputs['Fac'], g.inputs['Value'])
    pr = n.nodes.new('ShaderNodeMath'); pr.operation = 'MULTIPLY'; L.new(a.outputs['Result'], pr.inputs[0]); L.new(g.outputs['Result'], pr.inputs[1])
    # chips show dark iron
    base = None
    for l in list(L):
        if l.to_socket == b.inputs['Base Color']: base = l.from_socket; L.remove(l)
    mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(pr.outputs['Value'], mx.inputs['Factor'])
    if base: L.new(base, mx.inputs['A'])
    else: mx.inputs['A'].default_value = (*hexc(hexcol), 1)
    mx.inputs['B'].default_value = (0.035, 0.03, 0.03, 1); L.new(mx.outputs['Result'], b.inputs['Base Color'])
    cw = n.nodes.new('ShaderNodeMath'); cw.operation = 'MAXIMUM'; cw.inputs[1].default_value = 0.0
    # chips are matte
    rr = n.nodes.new('ShaderNodeMix'); rr.data_type = 'FLOAT'; L.new(pr.outputs['Value'], rr.inputs['Factor'])
    src = [l for l in L if l.to_socket == b.inputs['Roughness']]
    if src: L.new(src[0].from_socket, rr.inputs['A']); 
    else: rr.inputs['A'].default_value = 0.14
    rr.inputs['B'].default_value = 0.7; L.new(rr.outputs['Result'], b.inputs['Roughness'])
    cf = n.nodes.new('ShaderNodeMath'); cf.operation = 'SUBTRACT'; cf.inputs[0].default_value = 0.9; L.new(pr.outputs['Value'], cf.inputs[1]); L.new(cf.outputs['Value'], b.inputs['Coat Weight'])
    return m
black = material('BlackEnamel', (0.012, 0.012, 0.014), 0.2, coat=0.7, coat_rough=0.08)
lidknob = material('Bakelite', (0.01, 0.01, 0.012), 0.3)

def pot(at, r, h, hexcol, yaw=0, lid=False, name='Pot'):
    m = enamel(name, hexcol); t = 0.045
    outer = [(0.0, 0.0), (r * 0.88, 0.0), (r * 0.97, 0.03 * h), (r, 0.10 * h), (r * 1.005, h * 0.55), (r * 1.015, h - 0.035), (r * 1.0, h - 0.004)]
    inner = [(r - t, h - 0.004), (r - t * 1.1, h * 0.5), (r - t * 1.2, 0.12 * h + t), (r * 0.86, t), (0.0, t)]
    prof = outer + [(r * 1.0 - t * 0.5, h + 0.002)] + inner
    o = lathe(prof, at, m, 160, name)
    parts = [o]
    # black rim bead
    rim = [(r - t * 0.5 + 0.045 * math.cos(a), h + 0.0 + 0.045 * math.sin(a)) for a in np.linspace(math.pi * 1.5, math.pi * 1.5 + 2 * math.pi, 14)]
    parts.append(lathe(rim + [rim[0]], at, black, 160, name + 'Rim'))
    # loop handles
    for sgn in (1, -1):
        pts = [(sgn * (r * 1.0), 0, h * 0.86), (sgn * (r + 0.30 * h), 0, h * 0.93), (sgn * (r + 0.52 * h), 0, h * 0.76), (sgn * (r + 0.30 * h), 0, h * 0.58), (sgn * (r * 1.0), 0, h * 0.50)]
        hd = tube(pts, 0.04 + 0.02 * h, black, name + 'Handle'); hd.location = at; parts.append(hd)
    em = bpy.data.objects.new(name + 'Root', None); bpy.context.collection.objects.link(em); em.location = at; em.rotation_euler[2] = math.radians(yaw)
    for p in parts: p.parent = em; p.location = (0, 0, 0) if p.type == 'MESH' or True else p.location
    return em

def lid_for(r, hexcol, at, n, name):
    m = enamel(name + 'Lid', hexcol); R = r * 1.04
    prof = [(0, 0.17), (R * 0.2, 0.165), (R * 0.55, 0.13), (R * 0.9, 0.065), (R, 0.03), (R * 1.01, 0.0), (R * 0.97, 0.0), (R * 0.9, 0.03), (R * 0.5, 0.09), (0, 0.12)]
    o = lathe(prof, at, m, 160, name + 'Lid')
    rim = [(R * 1.0 + 0.04 * math.cos(a), 0.02 + 0.04 * math.sin(a)) for a in np.linspace(math.pi * 1.5, math.pi * 3.5, 14)]
    ro = lathe(rim + [rim[0]], at, black, 160, name + 'LidRim')
    kn = lathe([(0.0, 0.17), (0.12, 0.17), (0.16, 0.22), (0.14, 0.30), (0.07, 0.36), (0.0, 0.37)], at, lidknob, 48, name + 'Knob')
    em = bpy.data.objects.new(name + 'LidRoot', None); bpy.context.collection.objects.link(em); em.location = at
    em.rotation_mode = 'QUATERNION'; em.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(Vector(n))
    for p in (o, ro, kn): p.parent = em; p.location = (0, 0, 0)
    return em

pot((POTS[0][0], POTS[0][1], 0), 1.25, 1.7, '#D91F0E', 12, name='Tomato')
pot((POTS[1][0], POTS[1][1], 0), 1.05, 1.15, '#2F9A2E', -20, name='Leaf')
pot((POTS[2][0], POTS[2][1], 0), 0.92, 0.88, '#FFD000', 160, name='Butter')
# lid for the tomato pot leans on it from behind left
al = math.radians(48); u = Vector((0.48, 0.88, 0)).normalized()   # away from the pot, toward the back left
Rl = 1.25 * 1.04; top_d = 1.25 * 1.005 + 0.02
cen_h = top_d + Rl * math.cos(al); height = Rl * math.sin(al) + 0.03
c = Vector((POTS[0][0], POTS[0][1], 0)) + u * (top_d + Rl * math.cos(al) * 1.0)
c.z = Rl * math.sin(al) + 0.09
nrm = Vector((u.x * math.sin(al), u.y * math.sin(al), math.cos(al)))
lid_for(1.25, '#D91F0E', tuple(c), tuple(nrm), 'Tomato')
camera((3.6, -10.2, 9.4), (-0.2, 0.0, 0.5), lens=46)
finish('enamel-pots', W, H, 8, 20, 'Three enamel cooking pots in tomato red, leaf green and butter yellow with black rims and loop handles, one lid leaning, on rumpled cobalt linen in late afternoon sun.', 'Enamel pots', samples=130, focus=(0.45, 0.5))
