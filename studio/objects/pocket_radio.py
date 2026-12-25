import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import bmesh
W, H = 1600, 1200
s = fresh(W, H, samples=96)
sky(hexc('#cfe0e0'), 0.10)
sun(elevation=33, azimuth=140, strength=9.0, softness=0.35, color=(1.0, 0.95, 0.86))
# table: petrol teal laminate, faint grain
tab = tex_mat('Table', hexc('#0E5A63'), 0.62, bump=0.12, bump_scale=240, rough_var=0.12, color_var=0.35, stretch=(1, 14, 1))
box((60, 60, 0.2), (0, 0, -0.1), 0, tab, 'Table')
ivory = tex_mat('Ivory', hexc('#e7ddc3'), 0.34, bump=0.06, bump_scale=70, rough_var=0.1, color_var=0.3, coat=0.25, coat_rough=0.2)
red = tex_mat('RedDial', hexc('#c4161b'), 0.22, bump=0.02, bump_scale=20, coat=0.6, coat_rough=0.1)
brass = tex_mat('Brass', hexc('#c9a24c'), 0.26, 1.0, bump=0.04, bump_scale=120, rough_var=0.1)
cloth = material('Cloth', (0.012, 0.012, 0.012), 0.95)
glass = material('Scale', hexc('#d9c58f'), 0.4, coat=0.8)
ink = material('Ink', (0.02, 0.018, 0.016), 0.6)
root = bpy.data.objects.new('Radio', None); bpy.context.collection.objects.link(root)
root.location = (-0.45, -0.2, 0); root.rotation_euler[2] = math.radians(17)
def kid(o): o.parent = root; return o
BW, BD, BH = 1.46, 0.9, 0.42
kid(rough_box((BW, BD, BH), (0, 0, BH / 2), 0.09, ivory, 'Body'))
kid(box((BW + 0.02, BD + 0.02, 0.012), (0, 0, 0.012), 0.004, ink, 'Seam'))
# grille panel on the left half: a plate with holes, black cloth beneath
gx, gw, gd = -0.36, 0.66, 0.70
cl = kid(box((gw, gd, 0.004), (gx, 0, BH + 0.002), 0.0, cloth, 'Cloth'))
plate = kid(rough_box((gw + 0.04, gd + 0.04, 0.03), (gx, 0, BH + 0.019), 0.012, ivory, 'Grille'))
cyl = []
bm = bmesh.new()
rows = 15; cols = 11
for j in range(rows):
    for i in range(cols):
        x = gx - gw / 2 + 0.055 + i * ((gw - 0.11) / (cols - 1)); y = -gd / 2 + 0.05 + j * ((gd - 0.10) / (rows - 1))
        bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=0.0155, radius2=0.0155, depth=0.2, matrix=__import__('mathutils').Matrix.Translation((x, y, BH + 0.019)))
cm = bpy.data.meshes.new('Holes'); bm.to_mesh(cm); bm.free()
ho = bpy.data.objects.new('Holes', cm); bpy.context.collection.objects.link(ho)
bo = plate.modifiers.new('Holes', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.object = ho; bo.solver = 'EXACT'
kid(ho); ho.hide_render = True; ho.hide_viewport = True
# tuning scale window on the right, ticks and a red needle
sx, sy = 0.40, 0.19
kid(box((0.62, 0.22, 0.012), (sx - 0.05, sy, BH + 0.004), 0.004, glass, 'Window'))
for k in range(31):
    x = sx - 0.05 - 0.29 + k * 0.0187; hh = 0.07 if k % 5 == 0 else 0.04
    kid(box((0.0032, hh, 0.003), (x, sy - 0.055 + hh / 2, BH + 0.0105), 0, ink, 'Tick'))
kid(box((0.006, 0.2, 0.004), (sx - 0.05 + 0.08, sy, BH + 0.012), 0, red, 'Needle'))
# red tuning dial, knurled
dial = bmesh.new(); N = 96; r0 = 0.2
ring = [dial.verts.new(((r0 if k % 2 else r0 * 0.965) * math.cos(2 * math.pi * k / N), (r0 if k % 2 else r0 * 0.965) * math.sin(2 * math.pi * k / N), 0)) for k in range(N)]
f = dial.faces.new(ring); res = bmesh.ops.extrude_face_region(dial, geom=[f]); 
for v in [e for e in res['geom'] if isinstance(e, bmesh.types.BMVert)]: v.co.z += 0.085
dm = bpy.data.meshes.new('Dial'); dial.to_mesh(dm); dial.free()
do = bpy.data.objects.new('Dial', dm); bpy.context.collection.objects.link(do); dm.materials.append(red); do.location = (0.42, -0.2, BH - 0.01)
bv = do.modifiers.new('Bevel', 'BEVEL'); bv.width = 0.012; bv.segments = 3
for p in dm.polygons: p.use_smooth = True
kid(do)
kid(lathe([(0, 0.0), (0.08, 0.0), (0.085, 0.01), (0.07, 0.014), (0.0, 0.014)], (0.42, -0.2, BH + 0.075), brass, 48, 'DialCap'))
# small brass plaque and two screws
kid(box((0.2, 0.05, 0.006), (0.37, -0.36, BH + 0.003), 0.002, brass, 'Plaque'))
# brass aerial, telescoping, laid out from the top left corner
hinge = Vector((-BW / 2 + 0.08, BD / 2 - 0.04, BH - 0.02))
ang = math.radians(34)
dirv = Vector((math.cos(ang), math.sin(ang), 0.0))
segs = [(0.0, 0.42, 0.015), (0.42, 0.74, 0.0115), (0.74, 1.02, 0.008), (1.02, 1.24, 0.0055)]
z0, z1 = BH - 0.02, 0.012
tot = 1.24
def zat(l): return z0 + (z1 - z0) * (l / tot)
for a, b_, r in segs:
    p0 = Vector((hinge.x, hinge.y, 0)) + dirv * a; p1 = Vector((hinge.x, hinge.y, 0)) + dirv * b_
    p0.z = zat(a); p1.z = zat(b_)
    d = p1 - p0
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r, depth=d.length, location=(p0 + p1) / 2)
    o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); o.data.materials.append(brass)
    bpy.ops.object.shade_smooth(); kid(o)
bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.0105, location=(hinge.x + dirv.x * tot, hinge.y + dirv.y * tot, zat(tot)))
bpy.ops.object.shade_smooth(); bpy.context.object.data.materials.append(brass); kid(bpy.context.object)
# the hinge: a short brass block on the body corner linking to the aerial
kid(rough_box((0.07, 0.07, 0.09), (hinge.x, hinge.y, BH - 0.02), 0.01, brass, 'Hinge'))
# dust and tiny things: a few specks of grit on the table
rng = np.random.default_rng(3)
gr = material('Grit', (0.55, 0.52, 0.47), 0.9)
for _ in range(60):
    x, y = rng.uniform(-2.2, 2.2), rng.uniform(-1.5, 1.5)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=rng.uniform(0.004, 0.011), location=(x, y, 0.003)); bpy.context.object.data.materials.append(gr)
camera((0.15, -0.1, 7.0), (0.15, -0.1, 0), lens=85)
finish('pocket-radio', W, H, 6.4, 7.2, 'An ivory bakelite pocket radio with a perforated speaker grille, a red tuning dial and a brass aerial lies on a petrol teal table, photographed straight down in hard sun.', 'Pocket radio', focus=(0.55, 0.52))
