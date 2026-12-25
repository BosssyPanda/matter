import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
rng = np.random.default_rng(77)
s = fresh(1600, 1200, samples=96, bounces=6)
world_split('#2a1410', 1.0, '#a8786a', 0.16)

# ---- folds: sharp creases, round ridges (inverted Gerstner), three crossing sets plus slow drape
NX, NY = 800, 620; SX, SY = 4.6, 3.6
gx, gy = np.meshgrid(np.linspace(-SX / 2, SX / 2, NX), np.linspace(-SY / 2, SY / 2, NY))
u0, v0 = gx.copy(), gy.copy()          # rest coordinates for the weave
X, Y, Z = gx.copy(), gy.copy(), np.zeros_like(gx)
sets = [(math.radians(66), 0.8, 0.19, 0.7), (math.radians(18), 1.05, 0.12, 0.65), (math.radians(-38), 0.52, 0.055, 0.55), (math.radians(100), 1.6, 0.09, 0.5)]
for th, lam, a_, q in sets:
    k = 2 * math.pi / lam; ux, uy = math.cos(th), math.sin(th)
    warp = 0.55 * np.sin(gx * 1.3 + gy * 0.7 + th * 3) + 0.3 * np.sin(gx * 2.9 - gy * 2.1 + 1.0)
    arg = k * (gx * ux + gy * uy) + warp * 1.4 + rng.uniform(0, 6)
    X += q * a_ * ux * np.sin(arg) * 1.0; Y += q * a_ * uy * np.sin(arg) * 1.0; Z += -a_ * np.cos(arg)
Z += 0.06 * np.sin(gx * 0.9 + 1) * np.cos(gy * 1.2) + 0.03 * np.sin(gx * 3.3 + gy * 2.7)
P = np.stack([X, Y, Z], -1).reshape(-1, 3)
cl = mesh_obj('Wool', P, grid_faces_np(NY, NX, 1).tolist())
uvmap(cl.data, 'UVMap', np.stack([(u0.reshape(-1) + SX / 2) / SX, (v0.reshape(-1) + SY / 2) / SY], 1))

# ---- twill weave height image, tiled
TILE = 6; PX = 72
img = np.zeros((TILE * PX, TILE * PX), dtype=np.float32)
r2 = np.random.default_rng(3)
jit = r2.normal(0, 0.08, (TILE, TILE))
for i in range(TILE):
    for j in range(TILE):
        warp_top = ((i + j) % 3) != 0
        yy, xx = np.mgrid[0:PX, 0:PX] / PX
        if warp_top: prof = np.sqrt(np.clip(1 - (2 * xx - 1) ** 2, 0, 1)) * (0.8 + 0.2 * np.cos(math.pi * (2 * yy - 1)) ** 2)
        else: prof = np.sqrt(np.clip(1 - (2 * yy - 1) ** 2, 0, 1)) * (0.8 + 0.2 * np.cos(math.pi * (2 * xx - 1)) ** 2) * 0.82
        img[j * PX:(j + 1) * PX, i * PX:(i + 1) * PX] = prof * (1 + jit[i, j]) + (0.35 if warp_top else 0.0)
img += r2.normal(0, 0.03, img.shape)
img = (img - img.min()) / (img.max() - img.min())
bi = bpy.data.images.new('Weave', TILE * PX, TILE * PX, float_buffer=True, is_data=True)
rgba = np.stack([img, img, img, np.ones_like(img)], -1).astype(np.float32)
bi.pixels.foreach_set(rgba.ravel()); bi.update(); bi.pack() if False else None

m = bpy.data.materials.new('Vermilion'); m.use_nodes = True; t = m.node_tree; n = t.nodes; bs = n['Principled BSDF']
uvn = n.new('ShaderNodeUVMap'); uvn.uv_map = 'UVMap'
mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (SX / 0.09, SY / 0.09, 1); t.links.new(uvn.outputs['UV'], mp.inputs['Vector'])  # tile = 6 threads = 9 cm so 1.5 cm per thread
it = n.new('ShaderNodeTexImage'); it.image = bi; it.interpolation = 'Linear'; it.extension = 'REPEAT'; t.links.new(mp.outputs['Vector'], it.inputs['Vector'])
bm = n.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.85; bm.inputs['Distance'].default_value = 0.004; t.links.new(it.outputs['Color'], bm.inputs['Height'])
fz = n.new('ShaderNodeTexNoise'); fz.inputs['Scale'].default_value = 900; fz.inputs['Detail'].default_value = 4; t.links.new(uvn.outputs['UV'], fz.inputs['Vector'])
b2 = n.new('ShaderNodeBump'); b2.inputs['Strength'].default_value = 0.25; b2.inputs['Distance'].default_value = 0.0015; t.links.new(fz.outputs['Fac'], b2.inputs['Height']); t.links.new(bm.outputs['Normal'], b2.inputs['Normal'])
t.links.new(b2.outputs['Normal'], bs.inputs['Normal'])
# colour: vermilion with yarn-level value variation (thread tops lighter)
cr = n.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (*hexc('#8c1308'), 1); cr.color_ramp.elements[1].color = (*hexc('#dc3a1c'), 1); cr.color_ramp.elements[0].position = 0.25; cr.color_ramp.elements[1].position = 0.85
mix = n.new('ShaderNodeMath'); mix.operation = 'ADD'; t.links.new(it.outputs['Color'], mix.inputs[0]); t.links.new(fz.outputs['Fac'], mix.inputs[1]); mix.inputs[1].default_value = 0
mm = n.new('ShaderNodeMath'); mm.operation = 'MULTIPLY_ADD'; t.links.new(it.outputs['Color'], mm.inputs[0]); mm.inputs[1].default_value = 0.6; t.links.new(fz.outputs['Fac'], mm.inputs[2])
t.links.new(mm.outputs['Value'], cr.inputs['Fac']); t.links.new(cr.outputs['Color'], bs.inputs['Base Color'])
bs.inputs['Roughness'].default_value = 0.92; bs.inputs['Sheen Weight'].default_value = 1.0; bs.inputs['Sheen Roughness'].default_value = 0.5; bs.inputs['Sheen Tint'].default_value = (*hexc('#ff6a48'), 1)
cl.data.materials.append(m)

# side light low from the left, small warm bounce from the right
rect_area((-4.4, -0.3, 1.0), (0, 0, 0), 1.6, 3.2, 700, hexc('#ffe9d0'))
rect_area((3.5, -2.5, 2.2), (0, 0, 0), 3.0, 3.0, 40, hexc('#ff9a7a'))
tgt = np.array([0.0, 0.0, 0.0]); el = math.radians(42); d = 3.4
camera((0.0, -d * math.cos(el), d * math.sin(el)), (0, 0, 0), lens=60)
go('folded-cloth', 2.6, 4.6, 'Heavy vermilion wool folded into deep rolling creases with a visible twill weave, lit from the side so each fold casts a soft shadow into the next.', 'Vermilion Wool', (0.45, 0.5), samples=96)
