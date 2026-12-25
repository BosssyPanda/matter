import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import bmesh
W, H = 1600, 1200
s = fresh(W, H, samples=128, bounces=10)
sky((0.05, 0.07, 0.06), 0.05)
area((-3.5, -3.0, 6.0), (0, 0, 0.3), 4.5, 900, (1.0, 0.88, 0.7))
area((4.5, 3.5, 2.6), (0, 0, 0.2), 2.0, 380, (1.0, 0.82, 0.62))
area((3.5, -4.5, 1.6), (0, 0, 0.2), 1.5, 120, (0.95, 0.95, 1.0))
def film(m, nm=420, ior=1.45):
    b = m.node_tree.nodes['Principled BSDF']
    for k, v in (('Thin Film Thickness', nm), ('Thin Film IOR', ior)):
        if k in b.inputs: b.inputs[k].default_value = v
# dark green steel plate with oil
plate = tex_mat('Plate', hexc('#0b2e24'), 0.36, 0.55, bump=0.16, bump_scale=380, rough_var=0.2, color_var=0.5, stretch=(1, 6, 1))
pb = plate.node_tree.nodes['Principled BSDF']; pb.inputs['Coat Weight'].default_value = 0.5; pb.inputs['Coat Roughness'].default_value = 0.05
box((14, 11, 0.4), (0, 0, -0.2), 0.04, plate, 'Plate')
brass = tex_mat('Brass', hexc('#c99a35'), 0.2, 1.0, bump=0.08, bump_scale=200, rough_var=0.08, stretch=(1, 80, 1)); 
tarn = tex_mat('Tarnish', hexc('#8a6a2a'), 0.5, 1.0, bump=0.3, bump_scale=60, rough_var=0.25, color_var=0.7)
tn = tarn.node_tree; ng = tn.nodes.new('ShaderNodeTexNoise'); ng.inputs['Scale'].default_value = 9; ng.inputs['Detail'].default_value = 8
tc = tn.nodes.new('ShaderNodeTexCoord'); tn.links.new(tc.outputs['Object'], ng.inputs['Vector'])
mx = tn.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; tn.links.new(ng.outputs['Fac'], mx.inputs['Factor']); mx.inputs['A'].default_value = (*hexc('#8e6c2c'), 1); mx.inputs['B'].default_value = (*hexc('#2e3a24'), 1)
for l in list(tn.links):
    if l.to_socket.name == 'Base Color': tn.links.remove(l)
tn.links.new(mx.outputs['Result'], tn.nodes['Principled BSDF'].inputs['Base Color'])
steel = tex_mat('Steel', hexc('#c0c5c8'), 0.22, 1.0, bump=0.05, bump_scale=100, rough_var=0.1, stretch=(1, 1, 90))

def gear(n, rp, width, mat, holes=0, name='Gear', bore=0.16, tip=0.11, root=0.13):
    pitch = 2 * math.pi / n; ra, rr = rp + tip * rp / 1.0 * 0.5, rp - root * rp * 0.5
    ra = rp * (1 + 0.10); rr = rp * (1 - 0.14)
    outer = []
    for i in range(n):
        a = i * pitch
        for (da, r) in ((-0.5, rr), (-0.27, rr), (-0.16, ra), (0.16, ra), (0.27, rr), (0.5, rr)):
            outer.append((a + da * pitch, r))
        outer.pop(0) if False else None
    # dedupe the doubled root points at tooth boundaries
    pts = []
    for i in range(n):
        a = i * pitch
        for (da, r) in ((-0.30, rr), (-0.17, ra), (0.17, ra), (0.30, rr)):
            pts.append((a + da * pitch, r))
        pts.append((a + 0.5 * pitch, rr)) if False else None
    m = len(pts)
    vs = []; fs = []
    for z in (0, width):
        for (a, r) in pts: vs.append((r * math.cos(a), r * math.sin(a), z))
    for z in (0, width):
        for (a, r) in pts: vs.append((bore * math.cos(a), bore * math.sin(a), z))
    for i in range(m):
        j = (i + 1) % m
        fs.append((i, j, m + j, m + i))                      # outer wall
        fs.append((2 * m + m + i, 2 * m + m + j, 2 * m + j, 2 * m + i)[::-1] if False else (2 * m + i, 3 * m + i, 3 * m + j, 2 * m + j))  # bore wall
        fs.append((m + i, m + j, 3 * m + j, 3 * m + i))      # top annulus
        fs.append((2 * m + i, 2 * m + j, j, i)[::-1] if False else (j, 2 * m + j, 2 * m + i, i))  # bottom annulus
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.update(); me.validate()
    bmm = bmesh.new(); bmm.from_mesh(me); bmesh.ops.recalc_face_normals(bmm, faces=bmm.faces); bmm.to_mesh(me); bmm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat)
    for p in me.polygons: p.use_smooth = False
    bv = o.modifiers.new('Bevel', 'BEVEL'); bv.width = 0.012 * rp; bv.segments = 2; bv.limit_method = 'ANGLE'; bv.angle_limit = math.radians(35)
    if holes:
        cb = bmesh.new()
        for k in range(holes):
            a = k * 2 * math.pi / holes
            bmesh.ops.create_cone(cb, cap_ends=True, segments=40, radius1=rp * 0.2, radius2=rp * 0.2, depth=width * 3, matrix=__import__('mathutils').Matrix.Translation((rp * 0.52 * math.cos(a), rp * 0.52 * math.sin(a), width / 2)))
        cm = bpy.data.meshes.new(name + 'Cut'); cb.to_mesh(cm); cb.free()
        co = bpy.data.objects.new(name + 'Cut', cm); bpy.context.collection.objects.link(co); co.hide_render = True; co.hide_viewport = True
        bo = o.modifiers.new('Holes', 'BOOLEAN'); bo.operation = 'DIFFERENCE'; bo.object = co; bo.solver = 'EXACT'
        co.parent = None; o.modifiers.move(len(o.modifiers) - 1, 0)
        o['cut'] = co.name
    return o
def place(o, xy, z, rot):
    o.location = (xy[0], xy[1], z); o.rotation_euler[2] = rot
    c = bpy.data.objects.get(o.get('cut', '')) if 'cut' in o.keys() else None
    if c: c.location = o.location; c.rotation_euler = o.rotation_euler

nA, nB, nC = 24, 15, 32
rA, rB, rC = 1.0, 1.0 * nB / nA, 1.0 * nC / nA     # same module
pA = 2 * math.pi / nA; pB = 2 * math.pi / nB; pC = 2 * math.pi / nC
phi1 = math.radians(18); phi2 = math.radians(-62)
A = (0.0, 0.0); B = (( rA + rB) * math.cos(phi1), (rA + rB) * math.sin(phi1)); C = (B[0] + (rB + rC) * math.cos(phi2), B[1] + (rB + rC) * math.sin(phi2))
ga = gear(nA, rA, 0.22, brass, 5, 'A'); place(ga, A, 0.10, phi1)
gb = gear(nB, rB, 0.22, brass, 0, 'B', bore=0.1); place(gb, B, 0.10, phi1 + math.pi - 0.5 * pB)
phi2b = phi2 + math.pi
gc = gear(nC, rC, 0.22, tarn, 6, 'C'); place(gc, C, 0.10, phi2 - 0.0 + 0.0 + (math.pi * 0 ) + (0.0)) if False else None
# C meshes B: B's tooth/gap at angle phi2; put a C gap at angle phi2+pi relative to C
gb_rot_tooth_at_phi2 = (phi2 - (phi1 + math.pi - 0.5 * pB)) / pB
frac = gb_rot_tooth_at_phi2 - math.floor(gb_rot_tooth_at_phi2)   # 0 = tooth centre, 0.5 = gap centre
# desired: if B has tooth at phi2, C has gap at phi2+pi; if B has gap, C has tooth
if abs(frac - 0.0) < 0.25 or abs(frac - 1.0) < 0.25: rotC = phi2 + math.pi - 0.5 * pC
else: rotC = phi2 + math.pi
place(gc, C, 0.10, rotC)
# shafts, washers, screws
def shaft(p, h=0.9, r=0.075):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=h, location=(p[0], p[1], h / 2)); o = bpy.context.object; o.data.materials.append(steel); bpy.ops.object.shade_smooth()
    bv = o.modifiers.new('B', 'BEVEL'); bv.width = 0.008; bv.segments = 2
    # collar and retaining ring
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r * 1.9, depth=0.05, location=(p[0], p[1], 0.35)); w = bpy.context.object; w.data.materials.append(brass); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r * 1.5, depth=0.03, location=(p[0], p[1], h - 0.18)); e = bpy.context.object; e.data.materials.append(steel); bpy.ops.object.shade_smooth()
for p, hh in ((A, 0.9), (B, 0.9), (C, 0.9)): shaft(p, hh, 0.1 if p != B else 0.07)
dark = material('Slot', (0.01, 0.01, 0.01), 0.7)
def screw(x, y, rot=0.4, r=0.16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=40, radius=r, depth=0.07, location=(x, y, 0.035)); o = bpy.context.object; o.data.materials.append(brass); bpy.ops.object.shade_smooth()
    bv = o.modifiers.new('B', 'BEVEL'); bv.width = 0.012; bv.segments = 2
    sl = box((r * 1.7, 0.026, 0.03), (x, y, 0.07), 0.003, dark, 'Slot', turn=math.degrees(rot))
for (x, y, r_) in [(-3.2, 2.4, 0.3), (-3.0, -2.6, 1.1), (3.6, 3.0, 0.9), (4.4, -1.5, 2.1), (-0.5, 3.6, 1.4), (1.2, -3.8, 0.2), (-1.7, 0.5, 2.6)]: screw(x, y, r_)
camera((-2.2, -3.4, 2.7), (1.2, -0.2, 0.2), lens=85, fstop=2.0, focus=((-2.2 - 1.2) ** 2 + (3.2) ** 2 + 2.5 ** 2) ** 0.5)
finish('brass-gears', W, H, 3.0, 12, 'Close view of meshing brass gears, steel shafts and slotted screws on a dark green oiled plate, one gear tarnished, with a shallow depth of field.', 'Brass gears', focus=(0.5, 0.5))
