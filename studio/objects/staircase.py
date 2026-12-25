import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import bmesh
W, H = 1200, 1600
s = fresh(W, H, samples=96)
# deep blue sky from a Nishita sky, sun disc left to the real sun lamp
wn = s.world.node_tree; bg = wn.nodes['Background']
tcw = wn.nodes.new('ShaderNodeTexCoord'); sp = wn.nodes.new('ShaderNodeSeparateXYZ'); wn.links.new(tcw.outputs['Generated'], sp.inputs[0])
mr = wn.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.0; mr.inputs['From Max'].default_value = 0.85; wn.links.new(sp.outputs['Z'], mr.inputs['Value'])
cr = wn.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (*hexc('#4f93dc'), 1); cr.color_ramp.elements[1].color = (*hexc('#06309a'), 1); wn.links.new(mr.outputs['Result'], cr.inputs['Fac'])
wn.links.new(cr.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.9
sun(elevation=50, azimuth=-12, strength=8.0, softness=0.3, color=(1.0, 0.95, 0.88))

def plaster(name, tone=1.0):
    m = material(name, hexc('#c8643c'), 0.9)
    n = m.node_tree; b = n.nodes['Principled BSDF']; L = n.links
    tc = n.nodes.new('ShaderNodeTexCoord'); ns = n.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 5; ns.inputs['Detail'].default_value = 8
    ns2 = n.nodes.new('ShaderNodeTexNoise'); ns2.inputs['Scale'].default_value = 120; ns2.inputs['Detail'].default_value = 6
    L.new(tc.outputs['Object'], ns.inputs['Vector']); L.new(tc.outputs['Object'], ns2.inputs['Vector'])
    ci = n.nodes.new('ShaderNodeObjectInfo')
    cr = n.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (*hexc('#8f351a'), 1); cr.color_ramp.elements[1].color = (*hexc('#bf5a30'), 1)
    L.new(ns.outputs['Fac'], cr.inputs['Fac'])
    mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
    L.new(cr.outputs['Color'], mx.inputs['A'])
    rv = n.nodes.new('ShaderNodeMapRange'); rv.inputs['To Min'].default_value = 0.88; rv.inputs['To Max'].default_value = 1.1
    L.new(ci.outputs['Random'], rv.inputs['Value'])
    vm = n.nodes.new('ShaderNodeVectorMath'); vm.operation = 'SCALE'; L.new(cr.outputs['Color'], vm.inputs[0]); L.new(rv.outputs['Result'], vm.inputs['Scale'])
    L.new(vm.outputs['Vector'], b.inputs['Base Color'])
    bm = n.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.35; bm.inputs['Distance'].default_value = 0.02
    ad = n.nodes.new('ShaderNodeMath'); ad.operation = 'ADD'; L.new(ns2.outputs['Fac'], ad.inputs[0]); L.new(ns.outputs['Fac'], ad.inputs[1]); L.new(ad.outputs['Value'], bm.inputs['Height'])
    L.new(bm.outputs['Normal'], b.inputs['Normal'])
    return m
PL = plaster('Terracotta')
ground = material('Ground', hexc('#d8b48a'), 0.95)
g = tex_mat('Ground', hexc('#d4ab80'), 0.95, bump=0.4, bump_scale=60, color_var=0.4)
box((200, 200, 0.2), (0, 0, -0.1), 0, g)

FLIP = False
def prism(poly, origin, u, n, t0, t1, mat, name, bevel=0.035):
    """Polygon in (s, z) extruded across n from t0 to t1."""
    bm = bmesh.new(); o = Vector(origin); u = Vector(u).normalized(); n = Vector(n).normalized()
    a = [bm.verts.new(o + u * s_ + Vector((0, 0, z)) + n * t0) for s_, z in poly]
    b = [bm.verts.new(o + u * s_ + Vector((0, 0, z)) + n * t1) for s_, z in poly]
    bm.faces.new(a); bm.faces.new(b[::-1])
    for i in range(len(poly)): j = (i + 1) % len(poly); bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if FLIP: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob); me.materials.append(mat)
    if bevel:
        bv = ob.modifiers.new('Bevel', 'BEVEL'); bv.width = bevel; bv.segments = 3; bv.limit_method = 'ANGLE'
    for p in me.polygons: p.use_smooth = False
    return ob

T = 2.0; w = 1.35; d = T + w / 2; RISE = 0.3; NS = 10; RUN = (2 * d - w) / NS
corners = [(-d, -d), (d, -d), (d, d), (-d, d)]
dirs = [Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((-1, 0, 0)), Vector((0, -1, 0))]
outs = [Vector((0, -1, 0)), Vector((1, 0, 0)), Vector((0, 1, 0)), Vector((-1, 0, 0))]   # outward normal for each side
# tower
box((2 * T, 2 * T, 13.0), (0, 0, 6.5), 0.05, PL, 'Tower')
z = RISE
def slab_box(p, size, top, mat, name, turn=0):
    return box((size[0], size[1], top), (p[0], p[1], top / 2), 0.03, mat, name, turn)
for f in range(4):
    c0 = Vector((*corners[f], 0)); dv = dirs[f]; ov = outs[f]
    # landing at the starting corner
    if f == 0: slab_box(corners[f], (w, w), z, plaster('L%d' % f), 'Landing')
    z_start = z
    for i in range(NS):
        z_top = z_start + (i + 1) * RISE
        s_mid = w / 2 + RUN * (i + 0.5)
        p = c0 + dv * s_mid
        sz = (RUN, w) if f % 2 == 0 else (w, RUN)
        slab_box((p.x, p.y), sz, z_top, plaster('S%d_%d' % (f, i)), 'Step')
    z = z_start + NS * RISE
    nxt = corners[(f + 1) % 4]
    slab_box(nxt, (w, w), z, plaster('L%d' % (f + 1)), 'Landing')
    # stepped parapet on the outer edge
    ph = 0.6
    for i in range(NS):
        z_top = z_start + (i + 1) * RISE
        s_mid = w / 2 + RUN * (i + 0.5)
        p = c0 + dv * s_mid + ov * (w / 2 - 0.15 + 0.03)
        sz = (RUN + 0.002, 0.3) if f % 2 == 0 else (0.3, RUN + 0.002)
        box((sz[0], sz[1], z_top + ph), (p.x, p.y, (z_top + ph) / 2), 0.03, PL, 'Parapet')
    z += RISE   # next flight starts one rise above the landing
for k, (cx, cy) in enumerate(corners):
    zl = RISE + (10 * RISE + RISE) * k if k else RISE
    zl = RISE + k * (NS * RISE + RISE) - (0 if k == 0 else 0)
    if k > 0: zl = RISE + k * NS * RISE + (k - 1) * RISE
    sx, sy = (1 if cx > 0 else -1), (1 if cy > 0 else -1)
    box((w, 0.3, zl + 0.6), (cx, cy + sy * (w / 2 - 0.15), (zl + 0.6) / 2), 0.03, PL, 'LandingParapet')
    box((0.3, w, zl + 0.6), (cx + sx * (w / 2 - 0.15), cy, (zl + 0.6) / 2), 0.03, PL, 'LandingParapet')
# a small top terrace parapet and dark doorway/windows on the tower
top = z - RISE + 0.0
box((2 * T + 0.3, 2 * T + 0.3, 0.45), (0, 0, 13.2), 0.05, PL, 'Roof')
dark = material('Dark', (0.012, 0.01, 0.01), 0.9)
for (x, y, sx, sy, zz) in [(0.0, -T - 0.001, 0.9, 0.12, 8.2), (0.0, -T - 0.001, 0.9, 0.12, 4.6), (T + 0.001, 0.3, 0.12, 0.9, 10.6), (-T - 0.001, -0.6, 0.12, 0.9, 6.6)]:
    box((sx, sy, 1.5), (x, y, zz), 0.0, dark, 'Opening')
camera((10.5, -11.5, 4.6), (-0.4, 0.0, 5.8), lens=27)
finish('staircase', W, H, 6, 30, 'Terracotta plaster stairs folding up and around a square tower under a deep clear blue sky, with sharp noon shadows and strong diagonals.', 'Staircase', samples=110, focus=(0.5, 0.45))
