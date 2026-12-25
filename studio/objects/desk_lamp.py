import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
W, H = 1600, 1200
s = fresh(W, H, samples=128, bounces=10)
sky((0.5, 0.5, 0.46), 0.05)
area((-2.2, -2.4, 2.4), (0, 0.1, 0.5), 2.5, 55, (0.85, 0.9, 0.9))
desk = tex_mat('Desk', hexc('#0A3326'), 0.5, bump=0.35, bump_scale=420, rough_var=0.12, color_var=0.35, sheen=0.3)
box((6, 4, 0.1), (0, 0.5, -0.05), 0, desk, 'Desk')
wall = tex_mat('Wall', hexc('#3a3833'), 0.9, bump=0.2, bump_scale=30, color_var=0.3)
box((8, 0.1, 4), (0, 1.55, 2), 0, wall, 'Wall')
steel = tex_mat('Steel', hexc('#c4c8cb'), 0.3, 1.0, bump=0.06, bump_scale=80, rough_var=0.1, stretch=(1, 1, 70))
orange = tex_mat('Orange', hexc('#F4530C'), 0.2, bump=0.04, bump_scale=14, rough_var=0.05, color_var=0.15, coat=0.8, coat_rough=0.06)
inner = material('Inner', hexc('#ffd9a6'), 0.55)
dark = material('Black', (0.012, 0.012, 0.012), 0.5)
brassm = tex_mat('Brass', hexc('#c9a24c'), 0.28, 1.0)

def rod(a, b, r, mat, seg=24):
    a, b = Vector(a), Vector(b); d = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=seg, radius=r, depth=d.length, location=(a + b) / 2)
    o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); o.data.materials.append(mat); bpy.ops.object.shade_smooth(); return o
def joint(p, r=0.02, w=0.05, mat=steel):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=w, location=p, rotation=(math.pi / 2, 0, 0)); o = bpy.context.object
    bv = o.modifiers.new('B', 'BEVEL'); bv.width = 0.003; bv.segments = 2; o.data.materials.append(mat); bpy.ops.object.shade_smooth()
    # slotted screw head
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r * 0.45, depth=0.006, location=(p[0], p[1] - w / 2 - 0.002, p[2]), rotation=(math.pi / 2, 0, 0)); h = bpy.context.object; h.data.materials.append(brassm)
    box((r * 0.7, 0.003, 0.004), (p[0], p[1] - w / 2 - 0.0055, p[2]), 0, dark, 'Slot', turn=0)
    return o
# base: weighted disc and column
base = lathe([(0, 0), (0.15, 0), (0.155, 0.006), (0.15, 0.03), (0.11, 0.045), (0.04, 0.05), (0.03, 0.2), (0.0, 0.2)], (-0.55, 0.1, 0), steel, 96, 'Base')
A = Vector((-0.55, 0.1, 0.17)); B = A + Vector((math.cos(math.radians(64)), 0, math.sin(math.radians(64)))) * 0.56
C = B + Vector((math.cos(math.radians(14)), 0, math.sin(math.radians(14)))) * 0.52
for dy in (-0.028, 0.028):
    rod(A + Vector((0, dy, 0)), B + Vector((0, dy, 0)), 0.0065, steel)
    rod(B + Vector((0, dy, 0)), C + Vector((0, dy, 0)), 0.0065, steel)
for p in (A, B, C): joint(tuple(p), 0.019, 0.075)
# spring along the lower arm
pts = []
for i in range(0, 241):
    u = i / 240; ang = u * 2 * math.pi * 26
    c = A + (B - A) * (0.25 + 0.5 * u); pts.append(c + Vector((0, 0.0, 0)) + Vector((0, math.cos(ang), math.sin(ang))) * 0.012 * 0 + Vector((0, math.cos(ang) * 0.012, math.sin(ang) * 0.012)))
sp = tube(pts, 0.0012, steel, 'Spring', res=1, bevel_res=3)
# shade, turned and tilted forward
tilt = math.radians(24)
head = bpy.data.objects.new('Head', None); bpy.context.collection.objects.link(head); head.location = tuple(C + Vector((0.015, 0, -0.02)))
head.rotation_euler[1] = -tilt
SH = 0.21
sh_o = lathe([(0.032, 0.012), (0.034, 0.0), (0.05, -0.01), (0.175, -SH), (0.178, -SH - 0.006), (0.17, -SH - 0.012), (0.045, -0.026), (0.026, -0.022)], (0, 0, 0), orange, 160, 'Shade')
sh_i = lathe([(0.026, -0.022), (0.045, -0.026), (0.17, -SH - 0.012), (0.168, -SH - 0.004)], (0, 0, 0), inner, 160, 'ShadeInner')
cap = lathe([(0.0, 0.03), (0.028, 0.03), (0.034, 0.022), (0.036, 0.0), (0.0, 0.0)], (0, 0, 0), dark, 48, 'Cap')
for o in (sh_o, sh_i, cap): o.parent = head
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=0.032, location=(0, 0, 0)); bulb = bpy.context.object; bulb.parent = head; bulb.location = (0, 0, -0.07)
bm = material('Bulb', (1, 0.8, 0.5), 0.2); bn = bm.node_tree; bn.nodes.clear(); em = bn.nodes.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (1, 0.72, 0.4, 1); em.inputs['Strength'].default_value = 22
ot = bn.nodes.new('ShaderNodeOutputMaterial'); bn.links.new(em.outputs[0], ot.inputs[0]); bulb.data.materials.append(bm); bulb.visible_shadow = False
pl = bpy.data.lights.new('Bulb', 'POINT'); pl.energy = 95; pl.shadow_soft_size = 0.025; pl.color = (1.0, 0.62, 0.30)
po = bpy.data.objects.new('Bulb', pl); bpy.context.collection.objects.link(po); po.parent = head; po.location = (0, 0, -0.07)
# a faint cool wash in the room, keeping shadows from going dead
# desk things: notebook, pencil, coin, cable
nb = rough_box((0.2, 0.145, 0.028), (0.25, -0.2, 0.014), 0.004, tex_mat('Notebook', hexc('#d9cfb4'), 0.7, bump=0.2, bump_scale=300), 'Notebook', 17)
box((0.205, 0.15, 0.003), (0.25, -0.2, 0.0285), 0.0, material('Band', hexc('#7a1f1b'), 0.6), 'Band', 17)
pen = rod((0.05, -0.07, 0.0075), (0.30, -0.02, 0.0075), 0.0075, material('Pencil', hexc('#e8e0c8'), 0.45), 6)
rod((0.30, -0.02, 0.0075), (0.325, -0.015, 0.0075), 0.0035, dark, 12)
bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=0.014, depth=0.003, location=(0.43, 0.02, 0.0016)); bpy.context.object.data.materials.append(brassm); bpy.ops.object.shade_smooth()
cab = tube([(-0.5, 0.2, 0.004), (-0.3, 0.3, 0.004), (0.0, 0.34, 0.004), (0.35, 0.5, 0.004), (0.8, 0.62, 0.004)], 0.0035, dark, 'Cable')
area((0.15, -0.35, 0.03), (0.2, 0.0, 0.8), 0.7, 28, (1.0, 0.6, 0.3))
camera((0.95, -2.5, 1.0), (-0.12, 0.05, 0.5), lens=50, fstop=3.2, focus=2.9)
finish('desk-lamp', W, H, 2.2, 4.0, 'A signal orange cone-shaded desk lamp on a jointed steel arm is switched on, throwing a warm pool of light over a deep green desk in an otherwise dim room.', 'Desk lamp', focus=(0.52, 0.42))
