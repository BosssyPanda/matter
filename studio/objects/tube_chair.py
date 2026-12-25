import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import bmesh
W, H = 1200, 1600
s = fresh(W, H, samples=96)
sky(hexc('#e9a58f'), 0.16)
SUN_EL, SUN_AZ = 38, 232
sun(elevation=SUN_EL, azimuth=SUN_AZ, strength=9, softness=0.35, color=(1.0, 0.92, 0.8))

# plaster walls: floor and wall, trowelled
plaster = tex_mat('Plaster', hexc('#E5B09C'), 0.86, bump=0.5, bump_scale=3.5, rough_var=0.08, color_var=0.3)
tn = plaster.node_tree
t2 = tn.nodes.new('ShaderNodeTexNoise'); t2.inputs['Scale'].default_value = 180; t2.inputs['Detail'].default_value = 4
tcn = tn.nodes.new('ShaderNodeTexCoord'); tn.links.new(tcn.outputs['Object'], t2.inputs['Vector'])
bp2 = tn.nodes.new('ShaderNodeBump'); bp2.inputs['Strength'].default_value = 0.12; bp2.inputs['Distance'].default_value = 0.005
tn.links.new(t2.outputs['Fac'], bp2.inputs['Height'])
for l in list(tn.links):
    if l.to_socket.name == 'Normal': tn.links.remove(l)
tn.links.new(bp2.outputs['Normal'], tn.nodes['Principled BSDF'].inputs['Normal'])
cove(40, 0.9, 0.05, 20, -30, plaster, 'Room')

# --- chair, built with its front toward -y ---
chrome = material('Chrome', (0.9, 0.9, 0.92), 0.045, 1.0)
cn = chrome.node_tree; ns = cn.nodes.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 25; ns.inputs['Detail'].default_value = 3
tc = cn.nodes.new('ShaderNodeTexCoord'); cn.links.new(tc.outputs['Object'], ns.inputs['Vector'])
rm = cn.nodes.new('ShaderNodeMapRange'); rm.inputs['To Min'].default_value = 0.03; rm.inputs['To Max'].default_value = 0.11
cn.links.new(ns.outputs['Fac'], rm.inputs['Value']); cn.links.new(rm.outputs['Result'], cn.nodes['Principled BSDF'].inputs['Roughness'])
ox = tex_mat('Oxblood', hexc('#46090f'), 0.52, bump=0.6, bump_scale=900, rough_var=0.1, color_var=0.35, coat=0.0)
thread = material('Thread', hexc('#d8c7a0'), 0.7)

XH = 0.215
def fillet(pts, r):
    """Round the corners of a polyline with arcs of radius r (approx, quadratic)."""
    out = [Vector(pts[0])]
    for i in range(1, len(pts) - 1):
        p0, p1, p2 = Vector(pts[i - 1]), Vector(pts[i]), Vector(pts[i + 1])
        a, b = (p0 - p1), (p2 - p1)
        rr = min(r, a.length * 0.45, b.length * 0.45)
        s0, s2 = p1 + a.normalized() * rr, p1 + b.normalized() * rr
        for k in range(0, 13):
            u = k / 12; out.append((1 - u) ** 2 * s0 + 2 * u * (1 - u) * p1 + u * u * s2)
    out.append(Vector(pts[-1])); return out
def side(x, rev=False):
    p = [(x, 0.43, 0.88), (x, 0.36, 0.47), (x, -0.28, 0.45), (x, -0.30, 0.0), (x, 0.36, 0.0)]
    return p
# one tube: left top of the back, down, along seat, down to floor, back along floor, across, forward, up, seat, up the back
L = [(-XH, 0.46, 0.90), (-XH, 0.30, 0.455), (-XH, -0.27, 0.45), (-XH, -0.30, 0.0), (-XH, 0.34, 0.0)]
R = [(XH, 0.34, 0.0), (XH, -0.30, 0.0), (XH, -0.27, 0.45), (XH, 0.30, 0.455), (XH, 0.46, 0.90)]
path = L + R
# the cross piece sits at the rear of the floor: left floor run ends at back, so reorder: floor runs go from back (y=0.34) forward... 
path = [(-XH, 0.46, 0.90), (-XH, 0.30, 0.455), (-XH, -0.26, 0.45), (-XH, -0.30, 0.0), (-XH, 0.34, 0.0),
        (XH, 0.34, 0.0), (XH, -0.30, 0.0), (XH, -0.26, 0.45), (XH, 0.30, 0.455), (XH, 0.46, 0.90)]
pts = fillet(path, 0.075)
cu = bpy.data.curves.new('Tube', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = 0.0125; cu.bevel_resolution = 10; cu.use_fill_caps = True
sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
for p, c in zip(sp.points, pts): p.co = (*c, 1)
tubeo = bpy.data.objects.new('Tube', cu); bpy.context.collection.objects.link(tubeo); cu.materials.append(chrome)
# smooth the tube a touch
cu.resolution_u = 2

def sling(p00, p10, p01, p11, nu, nv, sag, name, bulge=(0, 0, -1), thick=0.0045):
    """Leather sheet between four corners, sagging between the two long edges."""
    me = bpy.data.meshes.new(name); vs = []; fs = []
    A, B, C, D = [Vector(p) for p in (p00, p10, p01, p11)]
    for j in range(nv + 1):
        v = j / nv
        for i in range(nu + 1):
            u = i / nu
            P = (A * (1 - u) + B * u) * (1 - v) + (C * (1 - u) + D * u) * v
            w = 4 * u * (1 - u)
            vs.append(P + Vector(bulge) * sag * (w * 0.8 + 0.2 * w * w) * (0.55 + 0.45 * math.sin(math.pi * v)))
    for j in range(nv):
        for i in range(nu): fs.append((j * (nu + 1) + i, j * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i + 1, (j + 1) * (nu + 1) + i))
    me.from_pydata(vs, [], fs); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    for pl in me.polygons: pl.use_smooth = True
    sd = o.modifiers.new('Solid', 'SOLIDIFY'); sd.thickness = thick; sd.offset = 0
    o.data.materials.append(ox)
    return o, vs
nu, nv = 24, 16
ex = XH + 0.004
seat, sv = sling((-ex, -0.26, 0.452), (ex, -0.26, 0.452), (-ex, 0.30, 0.457), (ex, 0.30, 0.457), nu, nv, 0.032, 'Seat')
back, bv = sling((-ex, 0.31, 0.50), (ex, 0.31, 0.50), (-ex, 0.455, 0.885), (ex, 0.455, 0.885), nu, nv, 0.026, 'Back', bulge=(0.5, 0.86, 0)) if False else (None, None)
# back sheet bulges rearward (+y) a little
back, bv = sling((-ex, 0.322, 0.50), (ex, 0.322, 0.50), (-ex, 0.455, 0.885), (ex, 0.455, 0.885), nu, nv, 0.03, 'Back', bulge=(0, 1, 0.2))
# rolled leather over the tube on the sheet edges (the sling wraps its tube)
def roll(p0, p1, r=0.0215):
    p0, p1 = Vector(p0), Vector(p1); d = p1 - p0
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=r, depth=d.length, location=(p0 + p1) / 2)
    o = bpy.context.object; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    sbd = o.modifiers.new('Sub', 'SUBSURF'); sbd.levels = 1; bpy.ops.object.shade_smooth(); o.data.materials.append(ox)
    return o
for sx in (-1, 1):
    roll((sx * XH, -0.255, 0.452), (sx * XH, 0.295, 0.457), 0.02)
    roll((sx * XH, 0.322, 0.505), (sx * XH, 0.452, 0.882), 0.019)
# stitching along both sheets, 0.02 in from the edges
st = bmesh.new()
def dash(c, d, n):
    m = Vector(c)
    bmesh.ops.create_uvsphere(st, u_segments=6, v_segments=4, radius=1, matrix=__import__('mathutils').Matrix.Translation(m) @ d.to_track_quat('X', 'Z').to_matrix().to_4x4() @ __import__('mathutils').Matrix.Diagonal((0.0075, 0.0014, 0.0011, 1)))
def stitch_line(a, b, off, lift, n, nrm):
    a, b = Vector(a), Vector(b)
    for i in range(n):
        u = (i + 0.5) / n; c = a * (1 - u) + b * u + Vector(off) + Vector(nrm) * lift
        dash(c, (b - a).normalized(), n)
for sx in (-1, 1):
    ix = sx * (XH - 0.032)
    stitch_line((ix, -0.24, 0.439), (ix, 0.30, 0.443), (0, 0, 0), 0.0038, 36, (0, 0, 1))
    stitch_line((ix, 0.335, 0.52), (ix, 0.448, 0.855), (0, 0, 0), 0.0, 24, (0, 1, 0))
stm = bpy.data.meshes.new('Stitch'); st.to_mesh(stm); st.free()
sto = bpy.data.objects.new('Stitch', stm); bpy.context.collection.objects.link(sto); stm.materials.append(thread)
for pl in stm.polygons: pl.use_smooth = True
# a front stitch row across the seat edge
# pose
for o in bpy.data.objects:
    if o.name not in ('Room', 'Sun'): pass
rot = bpy.data.objects.new('ChairRoot', None); bpy.context.collection.objects.link(rot); rot.rotation_euler[2] = math.radians(-48); rot.location = (0.05, 0, 0)
for o in list(bpy.data.objects):
    if o.name.split('.')[0] in ('Tube', 'Seat', 'Back', 'Stitch', 'Cylinder'): o.parent = rot

# window: a grid of bars in front of a blocker, between the sun and the chair, built in the sun's own frame
sunobj = bpy.data.objects['Sun']
fr = bpy.data.objects.new('WindowFrame', None); bpy.context.collection.objects.link(fr)
fr.rotation_mode = 'QUATERNION'; fr.rotation_quaternion = sunobj.rotation_quaternion
blk = material('Blk', (0, 0, 0), 1.0)
def slab(cx, cy, w, h, z=6.0):
    o = box((w, h, 0.05), (cx, cy, z), 0, blk, 'Slab'); o.parent = fr; return o
OW, OH = 3.1, 3.6; cx0, cy0 = 0.35, 0.6
for (cx, cy, w, h) in [(cx0 - OW / 2 - 6, cy0, 12, 40), (cx0 + OW / 2 + 6, cy0, 12, 40), (cx0, cy0 + OH / 2 + 8, OW, 16), (cx0, cy0 - OH / 2 - 8, OW, 16)]: slab(cx, cy, w, h)
for k in (-1, 0, 1): slab(cx0 + k * OW / 3 * 1.0 if k else cx0, cy0, 0.09, OH)
for j in (-1, 0.0, 1): slab(cx0, cy0 + j * OH / 3.2, OW, 0.09) if j != 0.0 else None
slab(cx0, cy0 + 0.35, OW, 0.09)
camera((-1.2, -3.0, 0.82), (-0.12, 0.1, 0.6), lens=70)
finish('tube-chair', W, H, 3.0, 6.0, 'A chrome tubular cantilever chair with an oxblood leather sling seat and back, standing against a dusty pink plaster wall under a slanted grid of window light.', 'Tube chair', samples=120, focus=(0.5, 0.58))
