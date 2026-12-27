# Turntable: an old diving helmet in copper and brass (36 views of 10 degrees, light fixed) and the plate of the steel table it stands on.
# node scripts/blend.mjs studio/parts/turntable.py <test|four|views|first|plate> [angle=30] [px=1100] [samples=96] [quick]
#   test  one picture at angle=..., small, into the scratch folder      four  0, 90, 180, 270 as a sheet
#   views all 36, one after another in one process, skips what is there    first  the 800 px first view (from view 3)    plate  the empty table
# Camera: orthographic, 7 degrees above the table, straight on, 1100 px = 78 cm. Light: one big window front left, one thin cold strip behind right, dark grey cards.
# The helmet turns, the light never does. Frame i has the helmet turned by -10 i degrees about the upright axis (clockwise seen from above).
import sys, os, json, math, subprocess, time, random
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
from mathutils import Vector, Matrix, Quaternion

PAR = dict(a.split('=') for a in ARGS if '=' in a)
WHAT = [a for a in ARGS if '=' not in a and a != 'quick'] or ['test']
SCR = '/private/tmp/claude-503/s/406312276237/scratchpad/turntable'; os.makedirs(SCR, exist_ok=True)
OUT = os.path.join(ROOT, 'public/assets/parts/turntable')
T0 = time.time()
def tick(m): print('MATTER t', m, round(time.time() - T0, 1), flush=True)

EL = math.radians(7.0); SE, CE = math.sin(EL), math.cos(EL)
FR = 1100; FU = 78.0; PPU = FR / FU; LZ = 24.6          # frame px, frame size in cm, height of the look-at point
FOOT_ROW = (FU / 2 + LZ * CE) / FU * FR                  # row of the middle of the table top
FRONT_Y = -22.4
FRONT_ROW = (FU / 2 - (FRONT_Y * SE - LZ * CE)) / FU * FR   # row where the front edge of the corselet touches the table
PX = int(PAR.get('px', 1100)); SAMPLES = int(PAR.get('samples', 56)); QUICK = 'quick' in ARGS
random.seed(7)

# ---------------------------------------------------------------- node helpers
def NN(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def Lk(t, a, b): t.links.new(a, b)
def put(t, sock, v):
    if isinstance(v, (int, float)): sock.default_value = v
    elif isinstance(v, tuple): sock.default_value = (*v, 1) if len(v) == 3 else v
    else: Lk(t, v, sock)
def MA(t, op, a=None, b=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is not None: put(t, n.inputs[i], v)
    return n.outputs[0]
def MR(t, v, a0, a1, b0, b1, smooth=False):
    n = t.nodes.new('ShaderNodeMapRange'); n.clamp = True; n.interpolation_type = 'SMOOTHSTEP' if smooth else 'LINEAR'
    put(t, n.inputs['Value'], v); n.inputs['From Min'].default_value = a0; n.inputs['From Max'].default_value = a1; n.inputs['To Min'].default_value = b0; n.inputs['To Max'].default_value = b1
    return n.outputs[0]
def MXc(t, fac, a, b):
    n = t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.clamp_factor = True
    put(t, n.inputs[0], fac); put(t, n.inputs[6], a); put(t, n.inputs[7], b); return n.outputs[2]
def newmat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); return m, t

def metal(name, ca, cb, rough, edge_col, patina_col, patina=0.0, dents=0.0, noise=0.06, aniso=0.0, rough_var=0.07, edge_amt=0.9, bevel=0.22, edge_rough=0.1):
    """Metal with a slow colour drift, rubbed-bright edges (bevel node), darker patina in the crevices (ambient occlusion), a few shallow hammer dents."""
    m, t = newmat(name); out = NN(t, 'ShaderNodeOutputMaterial'); b = NN(t, 'ShaderNodeBsdfPrincipled'); Lk(t, b.outputs[0], out.inputs['Surface'])
    tc = NN(t, 'ShaderNodeTexCoord'); geo = NN(t, 'ShaderNodeNewGeometry')
    nz = NN(t, 'ShaderNodeTexNoise', noise_dimensions='3D'); nz.inputs['Scale'].default_value = noise; nz.inputs['Detail'].default_value = 3; Lk(t, tc.outputs['Object'], nz.inputs['Vector'])
    fz = NN(t, 'ShaderNodeTexNoise', noise_dimensions='3D'); fz.inputs['Scale'].default_value = 0.9; fz.inputs['Detail'].default_value = 5; Lk(t, tc.outputs['Object'], fz.inputs['Vector'])
    bv = NN(t, 'ShaderNodeBevel', Radius=bevel); bv.samples = 4
    dt = NN(t, 'ShaderNodeVectorMath', operation='DOT_PRODUCT'); Lk(t, bv.outputs['Normal'], dt.inputs[0]); Lk(t, geo.outputs['Normal'], dt.inputs[1])
    edge = MA(t, 'MULTIPLY', MR(t, dt.outputs['Value'], 0.998, 0.93, 0.0, 1.0), edge_amt)
    base = MXc(t, MR(t, nz.outputs['Fac'], 0.35, 0.65, 0.0, 1.0), ca, cb)
    base = MXc(t, edge, base, edge_col)
    rough_v = MA(t, 'ADD', rough, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', fz.outputs['Fac'], 0.5), rough_var))
    rough_v = MA(t, 'ADD', MA(t, 'MULTIPLY', rough_v, MA(t, 'SUBTRACT', 1.0, edge)), MA(t, 'MULTIPLY', edge_rough, edge))
    if patina:
        ao = NN(t, 'ShaderNodeAmbientOcclusion'); ao.samples = 4; ao.inputs['Distance'].default_value = 2.2; Lk(t, bv.outputs['Normal'], ao.inputs['Normal'])
        pat = MA(t, 'MULTIPLY', MR(t, ao.outputs['AO'], 0.35, 0.92, 1.0, 0.0, True), patina)
        base = MXc(t, pat, base, patina_col); rough_v = MA(t, 'ADD', rough_v, MA(t, 'MULTIPLY', pat, 0.3))
    nrm = bv.outputs['Normal']
    if dents:
        vor = NN(t, 'ShaderNodeTexVoronoi', voronoi_dimensions='3D', feature='F1'); vor.inputs['Scale'].default_value = 0.075; vor.inputs['Randomness'].default_value = 1.0; Lk(t, tc.outputs['Object'], vor.inputs['Vector'])
        sp = NN(t, 'ShaderNodeSeparateColor'); Lk(t, vor.outputs['Color'], sp.inputs['Color'])
        hit = MA(t, 'GREATER_THAN', sp.outputs[0], 0.8)
        shape = MR(t, vor.outputs['Distance'], 0.0, 0.5, 1.0, 0.0, True)
        h = MA(t, 'SUBTRACT', 1.0, MA(t, 'MULTIPLY', hit, shape))
        bp = NN(t, 'ShaderNodeBump', Strength=1.0, Distance=dents); Lk(t, h, bp.inputs['Height']); Lk(t, bv.outputs['Normal'], bp.inputs['Normal']); nrm = bp.outputs['Normal']
    b.inputs['Metallic'].default_value = 1.0
    put(t, b.inputs['Base Color'], base); put(t, b.inputs['Roughness'], rough_v); Lk(t, nrm, b.inputs['Normal'])
    if aniso:
        b.inputs['Anisotropic'].default_value = aniso; tg = NN(t, 'ShaderNodeTangent', direction_type='RADIAL', axis='Z'); Lk(t, tg.outputs['Tangent'], b.inputs['Tangent'])
    return m

def plain(name, col, rough=0.5, metal_=0.0, spec=0.5):
    m, t = newmat(name); out = NN(t, 'ShaderNodeOutputMaterial'); b = NN(t, 'ShaderNodeBsdfPrincipled'); Lk(t, b.outputs[0], out.inputs['Surface'])
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal_; b.inputs['Specular IOR Level'].default_value = spec
    return m

def glass_mat():
    m, t = newmat('glass'); out = NN(t, 'ShaderNodeOutputMaterial'); b = NN(t, 'ShaderNodeBsdfPrincipled'); Lk(t, b.outputs[0], out.inputs['Surface'])
    b.inputs['Base Color'].default_value = (0.10, 0.50, 0.30, 1); b.inputs['Roughness'].default_value = 0.03; b.inputs['IOR'].default_value = 1.52; b.inputs['Transmission Weight'].default_value = 0.6
    ab = NN(t, 'ShaderNodeVolumeAbsorption'); ab.inputs['Color'].default_value = (0.25, 0.75, 0.45, 1); ab.inputs['Density'].default_value = 0.8; Lk(t, ab.outputs[0], out.inputs['Volume'])
    return m

# ---------------------------------------------------------------- materials (made once)
MAT = {}
def materials():
    MAT['cu'] = metal('copper', (0.94, 0.52, 0.38), (0.88, 0.45, 0.33), 0.11, (1.0, 0.74, 0.60), (0.33, 0.13, 0.08), patina=0.85, dents=0.06, noise=0.05)
    MAT['cuseam'] = metal('copper-seam', (0.52, 0.24, 0.15), (0.45, 0.20, 0.13), 0.42, (0.95, 0.62, 0.48), (0.2, 0.08, 0.05), patina=0.6, noise=0.2)
    MAT['br'] = metal('brass', (0.84, 0.62, 0.26), (0.78, 0.55, 0.22), 0.24, (1.0, 0.84, 0.50), (0.42, 0.27, 0.09), patina=0.7, noise=0.08, bevel=0.14)
    MAT['dark'] = plain('inside', (0.012, 0.014, 0.012), 0.35, 0.0, 0.5)
    MAT['glass'] = glass_mat()
    MAT['steel'] = metal('steel-band', (0.78, 0.78, 0.80), (0.70, 0.70, 0.73), 0.30, (0.95, 0.95, 0.97), (0.3, 0.3, 0.32), noise=0.03, aniso=0.9, rough_var=0.05, bevel=0.1)
    MAT['top'] = metal('steel-top', (0.15, 0.145, 0.155), (0.12, 0.115, 0.13), 0.5, (0.85, 0.85, 0.9), (0.2, 0.2, 0.2), noise=0.02, aniso=0.8, rough_var=0.04, bevel=0.1)
    MAT['base'] = metal('table-base', (0.07, 0.07, 0.08), (0.06, 0.06, 0.07), 0.42, (0.5, 0.5, 0.55), (0.04, 0.04, 0.04), noise=0.02, bevel=0.1)
    MAT['catch'] = metal('catcher-steel', (0.33, 0.33, 0.35), (0.3, 0.3, 0.32), 0.38, (0.5, 0.5, 0.5), (0.2, 0.2, 0.2), noise=0.02)

# ---------------------------------------------------------------- geometry helpers
def link(o): bpy.context.collection.objects.link(o); return o
def from_bm(bm, name, mat=None, smooth=True, sharp=35, flip_if=None):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); link(o)
    if mat: me.materials.append(mat)
    for p in me.polygons: p.use_smooth = smooth
    if smooth and sharp:
        try: me.set_sharp_from_angle(angle=math.radians(sharp))
        except Exception as e: print('sharp?', e)
    return o
def outward(bm, centre=(0, 0, 30)):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    c = Vector(centre); f = bm.faces[0]; fc = f.calc_center_median()
    if f.normal.dot(fc - Vector((c.x, c.y, fc.z if False else c.z))) < 0 and fc.length > 0: pass
def revolve(profile, name, mat, steps=96, closed=True, sharp=38, start_deg=0, end_deg=360):
    """Turns (radius, height) points about the upright axis. closed=True joins the last point to the first (a solid ring)."""
    bm = bmesh.new(); n = len(profile); full = (end_deg - start_deg) >= 359.9; cols = steps if full else steps + 1
    vs = []
    for i in range(cols):
        a = math.radians(start_deg + (end_deg - start_deg) * i / steps)
        vs.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in profile])
    for i in range(steps):
        j = (i + 1) % steps if full else i + 1
        for k in range(n if closed else n - 1):
            k2 = (k + 1) % n
            try: bm.faces.new((vs[i][k], vs[j][k], vs[j][k2], vs[i][k2]))
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return from_bm(bm, name, mat, True, sharp)
def flip_out(o, centre):
    """Makes the normals of an open shell point away from `centre`."""
    bm = bmesh.new(); bm.from_mesh(o.data); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    s = sum(1 if f.normal.dot(f.calc_center_median() - Vector(centre)) > 0 else -1 for f in bm.faces)
    if s < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
def tube(pts, radius, name, mat, res=8, closed=False):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = res; cu.use_fill_caps = True
    sp = cu.splines.new('POLY'); sp.points.add(len(pts) - 1)
    for p, v in zip(sp.points, pts): p.co = (v[0], v[1], v[2], 1)
    sp.use_cyclic_u = closed
    o = bpy.data.objects.new(name, cu); link(o); cu.materials.append(mat); return o
def bez(pts, radius, name, mat, res=10):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = res; cu.use_fill_caps = True; cu.resolution_u = 24
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for p, v in zip(sp.bezier_points, pts): p.co = v; p.handle_left_type = p.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, cu); link(o); cu.materials.append(mat); return o
def cyl(r, h, at, mat, name='Cyl', seg=24, rot=None, sharp=35, bevel=0.0):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=h)
    o = from_bm(bm, name, mat, True, sharp); o.location = at
    if rot: o.rotation_euler = rot
    if bevel:
        md = o.modifiers.new('Bv', 'BEVEL'); md.width = bevel; md.segments = 2; md.limit_method = 'ANGLE'
    return o
def frame_at(P, n, up=(0, 0, 1)):
    """Matrix with local z along n, positioned at P."""
    z = Vector(n).normalized(); x = Vector(up).cross(z)
    if x.length < 1e-4: x = Vector((1, 0, 0))
    x.normalize(); y = z.cross(x)
    m = Matrix([[x.x, y.x, z.x, P[0]], [x.y, y.y, z.y, P[1]], [x.z, y.z, z.z, P[2]], [0, 0, 0, 1]]); return m

def wing_nut(mat):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=0.9, radius2=0.72, depth=1.5, matrix=Matrix.Translation((0, 0, 0.75)))
    for s in (1, -1):
        pts = [(s * 0.5, 0.2), (s * 2.0, 0.35), (s * 2.6, 1.55), (s * 1.9, 1.85), (s * 0.7, 1.15)]
        vs = [bm.verts.new((x, -0.22, z)) for x, z in pts]; f = bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)], vec=(0, 0.44, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = from_bm(bm, 'WingNut', mat, True, 28)
    md = o.modifiers.new('Bv', 'BEVEL'); md.width = 0.07; md.segments = 2; md.limit_method = 'ANGLE'
    return o
def dome(r, flat, mat, name='Dome'):
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=8, radius=r)
    for v in bm.verts: v.co.z *= flat
    o = from_bm(bm, name, mat, True, 0); return o
def hex_nut(r, h, mat):
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=6, radius1=r, radius2=r, depth=h); o = from_bm(bm, 'Hex', mat, True, 30)
    md = o.modifiers.new('Bv', 'BEVEL'); md.width = 0.1; md.segments = 2; md.limit_method = 'ANGLE'; return o
def inst(src, M, parent):
    o = src.copy(); link(o); o.matrix_world = M; o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted(); return o

# ---------------------------------------------------------------- the helmet
AX, AY = 30.0, 22.0                      # corselet half width / half depth
BA, BC, BZ = 17.6, 20.0, 38.5            # bonnet: half width, half height, centre height
def edge_z(th): return 9.2 + 3.6 * math.cos(2 * th)
def low_z(th): return 3.0 * max(0.0, math.cos(2 * th)) ** 0.8
DZ = 3.4
def corselet_pt(u, th):
    cx, cy = 13.0 * math.cos(th), 13.0 * math.sin(th); ex, ey = AX * math.cos(th), AY * math.sin(th)
    z = edge_z(th) + (15.6 - edge_z(th)) * (1 - u ** 2.0)
    return (cx * (1 - u) + ex * u, cy * (1 - u) + ey * u, z)
def bonnet_r(z): return BA * math.sqrt(max(0.0, 1 - ((z - BZ) / BC) ** 2))
def bonnet_normal(P): return Vector((P[0] / BA ** 2, P[1] / BA ** 2, (P[2] - BZ) / BC ** 2)).normalized()

def build_helmet(rig):
    M = MAT; kids = []
    def keep(o): o.parent = rig; kids.append(o); return o
    # --- corselet: a domed plate that slopes off to the shoulders, a skirt that stands on the table, a brass rim, four straps
    bm = bmesh.new(); NU, NT = 26, 144; rows = []
    for k in range(NU + 1):
        u = k / NU; rows.append([bm.verts.new(corselet_pt(u, 2 * math.pi * i / NT)) for i in range(NT)])
    for k in range(4):                    # skirt
        f = (k + 1) / 4; ring = []
        for i in range(NT):
            th = 2 * math.pi * i / NT; x, y, z = corselet_pt(1.0, th); s = 1 + 0.012 * f; ring.append(bm.verts.new((x * s, y * s, z * (1 - f) + low_z(th) * f)))
        rows.append(ring)
    for k in range(len(rows) - 1):
        for i in range(NT): bm.faces.new((rows[k][i], rows[k][(i + 1) % NT], rows[k + 1][(i + 1) % NT], rows[k + 1][i]))
    o = from_bm(bm, 'Corselet', M['cu'], True, 40); flip_out(o, (0, 0, 20))
    md = o.modifiers.new('Sol', 'SOLIDIFY'); md.thickness = 0.55; md.offset = 1.0
    keep(o)
    rim = tube([(AX * math.cos(2 * math.pi * i / 160) * 1.006, AY * math.sin(2 * math.pi * i / 160) * 1.006, edge_z(2 * math.pi * i / 160) + 0.12) for i in range(160)], 1.05, 'Rim', M['br'], 8, True); keep(rim)
    rv0 = dome(0.5, 0.6, M['br'], 'Rivet0'); NR = 84
    for i in range(NR):
        th = 2 * math.pi * (i + 0.5) / NR; p = Vector(corselet_pt(0.9, th)); d = inst(rv0, Matrix.Translation(p + Vector((0, 0, 0.35))), rig); kids.append(d)
    keep(tube([Vector(corselet_pt(0.6, 2 * math.pi * i / 120)) + Vector((0, 0, 0.35)) for i in range(120)], 0.42, 'Bead', M['br'], 6, True))
    bpy.context.collection.objects.unlink(rv0)
    # four straps: flat brass bands from the rim inwards, with a lug and two rivets
    for az in (-90 - 40, -90 + 40, 90 - 40, 90 + 40):
        th = math.radians(az); sb = bmesh.new(); L = []
        for k in range(14):
            u = 0.97 - 0.5 * k / 13; row = []
            for sd in (-1, 1):
                p = Vector(corselet_pt(u, th + sd * 0.07 * (1.1 - 0.45 * k / 13)))
                q = Vector(corselet_pt(u + 0.01, th)); r_ = Vector(corselet_pt(u - 0.01, th)); tg = (q - r_).normalized(); nrm = tg.cross(Vector((-math.sin(th), math.cos(th), 0))).normalized()
                if nrm.z < 0: nrm = -nrm
                row.append(sb.verts.new(p + nrm * 0.33))
            L.append(row)
        for k in range(13): sb.faces.new((L[k][0], L[k][1], L[k + 1][1], L[k + 1][0]))
        so = from_bm(sb, 'Strap', M['br'], True, 45); flip_out(so, (0, 0, 0))
        md = so.modifiers.new('Sol', 'SOLIDIFY'); md.thickness = 0.35; md.offset = 1.0; keep(so)
        for u in (0.52, 0.80):
            p = Vector(corselet_pt(u, th)); d = dome(0.75, 0.55, M['br'], 'Rivet'); d.location = p + Vector((0, 0, 0.78)); keep(d)
        p = Vector(corselet_pt(0.46, th)); lug = tube([(p + Vector((math.cos(th + t) * 1.7 - math.cos(th) * 1.7, math.sin(th + t) * 1.7 - math.sin(th) * 1.7, 0.9)) ) for t in [x * 0.05 for x in range(-20, 21)]], 0.32, 'Lug', M['br'], 6) if False else None
    n_low = len(kids)
    # --- neck ring: a brass ring with a wide flange, 12 studs with wing nuts, rivet heads round its neck
    keep(revolve([(13.6, 12.1), (18.4, 12.1), (18.7, 12.5), (18.7, 13.7), (18.2, 14.1), (15.2, 14.1), (14.5, 14.7), (14.3, 18.5), (14.9, 18.9), (14.9, 19.7), (13.6, 19.7)], 'NeckRing', M['br'], 120))
    wn = wing_nut(M['br'])
    for i in range(12):
        a = math.radians(i * 30 + 15); r_ = 16.6
        st = cyl(0.42, 3.2, (r_ * math.cos(a), r_ * math.sin(a), 14.1 + 1.0), M['br'], 'Stud', 10); keep(st)
        j = inst(wn, Matrix.Translation((r_ * math.cos(a), r_ * math.sin(a), 14.1 + 0.15)) @ Matrix.Rotation(a + math.radians(random.uniform(-6, 6)) + math.pi / 2, 4, 'Z') @ Matrix.Scale(1.05, 4), rig); kids.append(j)
    rv = dome(0.62, 0.6, M['br'], 'NeckRivet')
    for i in range(24):
        a = math.radians(i * 15 + 7.5); d = inst(rv, Matrix.Translation((14.32 * math.cos(a), 14.32 * math.sin(a), 16.4)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.radians(90), 4, 'Y'), rig); kids.append(d)
    # --- bonnet: a little higher than wide, lap seam with rivets, a vertical seam at the back
    prof = [(14.9, 19.6), (15.3, 21.0), (15.65, 23.2), (15.8, 25.4), (15.75, 27.4)]
    for k in range(0, 49):
        t = math.radians(-24 + 114 * k / 48); prof.append((BA * math.cos(t), BZ + BC * math.sin(t)))
    prof[-1] = (0.0, BZ + BC)
    bo = revolve(prof, 'Bonnet', M['cu'], 144, closed=False, sharp=0); flip_out(bo, (0, 0, BZ)); md = bo.modifiers.new('Sol', 'SOLIDIFY'); md.thickness = 0.5; md.offset = -1.0; keep(bo)
    keep(revolve([(15.1, 19.6), (15.6, 19.6), (15.9, 20.1), (15.6, 20.6), (15.1, 20.6)], 'BonnetLip', M['cuseam'], 120))
    tz = 27.0; keep(tube([(bonnet_r(tz) * 1.0 * math.cos(2 * math.pi * i / 140) * 1.0, bonnet_r(tz) * math.sin(2 * math.pi * i / 140), tz) for i in range(140)], 0.62, 'LapSeam', M['cuseam'], 6, True) if False else tube([(15.85 * math.cos(2 * math.pi * i / 140), 15.85 * math.sin(2 * math.pi * i / 140), tz) for i in range(140)], 0.7, 'LapSeam', M['cuseam'], 6, True))
    rv2 = dome(0.5, 0.6, M['cu'], 'Rivet2')
    for i in range(48):
        a = 2 * math.pi * (i + 0.5) / 48; d = inst(rv2, Matrix.Translation((16.0 * math.cos(a), 16.0 * math.sin(a), tz - 1.6)) @ Matrix.Rotation(a, 4, 'Z') @ Matrix.Rotation(math.radians(90), 4, 'Y'), rig); kids.append(d)
    pts = []; zs = [29 + (BZ + BC - 29 - 1.3) * k / 30 for k in range(31)]
    for z in zs: r_ = bonnet_r(z) + 0.2; pts.append((0.0, r_, z))
    keep(tube(pts, 0.6, 'BackSeam', M['cuseam'], 6))
    for k in range(1, 30):
        z = zs[k]; r_ = bonnet_r(z) + 0.55; n = bonnet_normal((0, r_, z)); d = inst(rv2, Matrix.Translation((2.0, r_ * 0.995, z)) @ Matrix.Rotation(0, 4, 'Z'), rig); kids.append(d)
        d2 = inst(rv2, Matrix.Translation((-2.0, r_ * 0.995, z)), rig); kids.append(d2)
    # --- three windows
    gl = M['glass']
    def window(az_deg, z, r_out, r_glass, nb, bars):
        a = math.radians(az_deg); r_ = bonnet_r(z); P = (r_ * math.cos(a), r_ * math.sin(a), z); n = bonnet_normal(P)
        W = frame_at(P, n)
        ring = revolve([(r_glass - 0.35, -2.6), (r_glass - 0.35, 0.3), (r_glass + 0.35, 1.6), (r_out - 1.2, 2.25), (r_out - 0.35, 1.7), (r_out, 0.4), (r_out, -2.6)], 'WinRing', M['br'], 72); ring.matrix_world = W; keep(ring)
        bead = revolve([(r_out - 0.45, 1.5), (r_out - 0.15, 2.0), (r_out - 0.75, 2.45), (r_out - 1.3, 2.1)], 'WinBead', M['br'], 72); bead.matrix_world = W; keep(bead)
        lens = revolve([(0.0, -0.9), (r_glass, -0.9), (r_glass, 0.1), (r_glass - 0.7, 0.75), (r_glass - 2.0, 1.15), (0.0, 1.45)], 'Glass', gl, 72); lens.matrix_world = W; keep(lens)
        well = revolve([(0.0, -0.45), (r_glass + 0.05, -0.45)], 'Well', M['dark'], 48, False); well.matrix_world = W
        # a dark disc behind the glass
        bm = bmesh.new(); bmesh.ops.create_circle(bm, cap_ends=True, segments=48, radius=r_glass + 0.2); dsc = from_bm(bm, 'Well', M['dark'], False, 0); dsc.matrix_world = W @ Matrix.Translation((0, 0, -0.45)); keep(dsc)
        bpy.data.objects.remove(well, do_unlink=True)
        for i in range(nb):
            b = 2 * math.pi * i / nb + (math.pi / nb); rr = r_out - 1.15
            st = cyl(0.34, 2.3, (0, 0, 0), M['br'], 'WStud', 10); st.matrix_world = W @ Matrix.Translation((rr * math.cos(b), rr * math.sin(b), 1.9)); keep(st)
            j = inst(wn, W @ Matrix.Translation((rr * math.cos(b), rr * math.sin(b), 2.2)) @ Matrix.Rotation(b + math.pi / 2 + random.uniform(-.1, .1), 4, 'Z') @ Matrix.Scale(0.72, 4), rig); kids.append(j)
        # bars: round rods in front of the glass, ends in the ring
        for (ang, off) in bars:
            hl = (r_out - 1.0) ; c, s = math.cos(math.radians(ang)), math.sin(math.radians(ang)); ox, oy = -s * off, c * off
            half = math.sqrt(max(0.1, (r_out - 1.3) ** 2 - off ** 2))
            p0 = (ox - c * half, oy - s * half, 2.0); p1 = (ox + c * half, oy + s * half, 2.0)
            br = tube([p0, p1], 0.3, 'Bar', M['br'], 6); br.matrix_world = W; keep(br)
        return W
    window(-90, 36.5, 7.7, 4.7, 8, [(0, 1.75), (0, -1.75), (90, 1.75), (90, -1.75)])
    window(-90 - 72, 37.5, 6.6, 3.9, 6, [(0, 0.0), (90, 0.0)])
    window(-90 + 72, 37.5, 6.6, 3.9, 6, [(0, 0.0), (90, 0.0)])
    # --- air elbow (back right) and cable elbow (back left)
    def elbow(az_deg, z, run, drop, rad, nut_r, name, up=False):
        a = math.radians(az_deg); r_ = bonnet_r(z); P = Vector((r_ * math.cos(a), r_ * math.sin(a), z)); n = bonnet_normal(P); W = frame_at(P, n, up=(0, 0, 1))
        loc = lambda x, y, zz: W @ Vector((x, y, zz))
        base = revolve([(0, -1.4), (nut_r + 1.1, -1.4), (nut_r + 1.1, 0.5), (nut_r + 0.4, 1.0), (0, 1.0)], name + 'Base', M['br'], 48); base.matrix_world = W; keep(base)
        pts = [loc(0, 0, 0.5), loc(0, 0, run * 0.55), loc(0, -drop * 0.15 if False else 0, run), loc(0, 0, run)]
        # path in world: outward along n, then bend toward down (or up)
        dirn = Vector((0, 0, 1 if up else -1))
        p0 = P + n * 0.4; p1 = P + n * run; p2 = p1 + dirn * (drop * 0.5) + n * rad * 0.9; p3 = p1 + dirn * drop + n * rad * 0.0 + n * (rad * 1.0)
        e = bez([p0, P + n * (run * 0.78), p1 + n * 0.0 + dirn * rad * 1.2, p1 + dirn * drop], rad, name, M['br'], 12); keep(e)
        for t_, (pp, dd) in enumerate([(P + n * (run * 0.45), n), (p1 + dirn * drop * 0.72, dirn)]):
            nut = hex_nut(nut_r, 1.5, M['br']); nut.matrix_world = frame_at(pp, dd); keep(nut)
        end = revolve([(0, 0), (rad + 0.9, 0), (rad + 0.9, 1.2), (rad + 0.2, 1.5), (0, 1.5)], name + 'End', M['br'], 40); end.matrix_world = frame_at(p1 + dirn * drop, dirn); keep(end)
    elbow(35, 33.0, 5.5, 8.5, 1.9, 3.1, 'AirElbow')
    elbow(146, 40.0, 4.0, 6.5, 1.35, 2.3, 'CableElbow', up=True)
    # the little spit cock low on the right
    a = math.radians(-90 + 52); z = 27.5; r_ = bonnet_r(z) if z > 29 else 15.75; P = Vector((r_ * math.cos(a), r_ * math.sin(a), z)); n = Vector((math.cos(a), math.sin(a), 0.1)).normalized()
    sc = cyl(0.9, 2.6, tuple(P + n * 1.0), M['br'], 'SpitCock', 20); sc.matrix_world = frame_at(P + n * 1.0, n); keep(sc)
    kn = dome(1.4, 0.8, M['br'], 'SpitKnob'); kn.matrix_world = frame_at(P + n * 2.6, n); keep(kn)
    T = Matrix.Translation((0, 0, DZ))
    for o in kids[n_low:]: o.matrix_world = T @ o.matrix_world
    for o in (wn, rv, rv2): bpy.context.collection.objects.unlink(o)
    return kids

# ---------------------------------------------------------------- the table (plate): R_REF cm radius
R_REF = 80.0; PH = 0.085 * R_REF; BH = 0.03 * R_REF; BR_ = 0.93 * R_REF; GAP = 0.5
def build_table():
    M = MAT
    revolve([(0, 0), (R_REF - 0.9, 0), (R_REF - 0.2, -0.45), (R_REF, -1.15), (R_REF, -PH + 0.45), (R_REF - 0.3, -PH), (0, -PH)], 'Platter', M['steel'], 192, True, 30)
    top = revolve([(0, 0.02), (R_REF - 0.9, 0.02), (R_REF - 0.2, -0.43)], 'PlatterTop', M['top'], 192, False, 0)
    # the table is shown by a low strip and a front card of its own (same side as the window), so the long reflection runs along its band
    card((-170, -150, -2.0), (0, 0, -2.6), 330, 16, 1.6, 'Strip')
    rg = revolve([(250, -22), (250, 16)], 'Ring', None, 96, False, 0); m, t = newmat('ring'); out = NN(t, 'ShaderNodeOutputMaterial'); em = NN(t, 'ShaderNodeEmission'); em.inputs['Color'].default_value = (1, 0.97, 0.93, 1); em.inputs['Strength'].default_value = 0.62; Lk(t, em.outputs[0], out.inputs['Surface'])
    rg.data.materials.append(m); rg.visible_camera = False; rg.visible_shadow = False
    bpy.data.objects['CardFront'].hide_render = True
    revolve([(0, -PH - GAP), (BR_ - 0.4, -PH - GAP), (BR_, -PH - GAP - 0.4), (BR_, -PH - GAP - BH + 0.4), (BR_ - 0.4, -PH - GAP - BH), (0, -PH - GAP - BH)], 'Base', M['base'], 192, True, 30)

# ---------------------------------------------------------------- scene, light, camera
def card(at, look, w, h, grey, name='Card'):
    bpy.ops.mesh.primitive_plane_add(size=1, location=at); o = bpy.context.object; o.name = name; o.scale = (w, h, 1)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim(at, look)
    m, t = newmat(name); out = NN(t, 'ShaderNodeOutputMaterial'); em = NN(t, 'ShaderNodeEmission'); em.inputs['Color'].default_value = (grey, grey, grey * 1.02, 1); em.inputs['Strength'].default_value = 1.0; Lk(t, em.outputs[0], out.inputs['Surface'])
    o.data.materials.append(m); o.visible_camera = False; o.visible_shadow = False; return o
def window_light(strength):
    at = Vector((-104, -98, 88)); look = Vector((0, 0, 32))
    bpy.ops.mesh.primitive_plane_add(size=1, location=at); o = bpy.context.object; o.name = 'Window'; o.scale = (250, 185, 1)
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim(tuple(at), tuple(look))
    m, t = newmat('window'); out = NN(t, 'ShaderNodeOutputMaterial'); em = NN(t, 'ShaderNodeEmission'); tc = NN(t, 'ShaderNodeTexCoord'); sp = NN(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['UV'], sp.inputs[0])
    X, Y = sp.outputs[0], sp.outputs[1]
    def bar(v, n, wd, soft):
        f = MA(t, 'FRACT', MA(t, 'MULTIPLY', v, n)); d = MA(t, 'MINIMUM', f, MA(t, 'SUBTRACT', 1.0, f)); return MR(t, d, wd, wd + soft, 1.0, 0.0, True)
    panes = MA(t, 'MULTIPLY', bar(X, 3, 0.012, 0.045), bar(Y, 2, 0.018, 0.05))
    edge = MA(t, 'MULTIPLY', MR(t, MA(t, 'MINIMUM', X, MA(t, 'SUBTRACT', 1.0, X)), 0.0, 0.05, 0.0, 1.0, True), MR(t, MA(t, 'MINIMUM', Y, MA(t, 'SUBTRACT', 1.0, Y)), 0.0, 0.07, 0.0, 1.0, True))
    grad = MA(t, 'ADD', 0.62, MA(t, 'ADD', MA(t, 'MULTIPLY', Y, 0.62), MA(t, 'MULTIPLY', X, -0.34)))     # brighter at the top, falling off to the right
    k = MA(t, 'MULTIPLY', MA(t, 'MULTIPLY', panes, edge), MA(t, 'MULTIPLY', grad, strength))
    col = NN(t, 'ShaderNodeRGB'); col.outputs[0].default_value = (1.0, 0.93, 0.82, 1); Lk(t, col.outputs[0], em.inputs['Color']); put(t, em.inputs['Strength'], k); Lk(t, em.outputs[0], out.inputs['Surface'])
    o.data.materials.append(m); o.visible_camera = False
    return o
def setup(w, h, samples, transparent=True):
    s = fresh(w, h, samples, transparent=transparent, bounces=7)
    s.cycles.device = 'CPU'; s.render.threads_mode = 'FIXED'; s.render.threads = 6
    s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '8'
    s.cycles.sample_clamp_indirect = 4; s.cycles.sample_clamp_direct = 40; s.cycles.adaptive_threshold = 0.03; s.cycles.adaptive_min_samples = 12
    s.cycles.transmission_bounces = 5; s.cycles.glossy_bounces = 4; s.cycles.caustics_reflective = False; s.cycles.caustics_refractive = False
    s.cycles.use_auto_tile = True; s.cycles.tile_size = 256
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = float(PAR.get('exp', 0.0))
    bg = s.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.05, 0.045, 0.042, 1); bg.inputs[1].default_value = 0.35
    window_light(float(PAR.get('win', 260.0)))
    r = area((96, 112, 52), (0, 0, 34), 1, float(PAR.get('rim', 60000.0)), (0.74, 0.86, 1.0)); r.data.shape = 'RECTANGLE'; r.data.size = 9; r.data.size_y = 130; r.visible_camera = False       # thin cold line, behind right
    card((150, -90, 40), (0, 0, 30), 130, 100, 0.30, 'CardRight')        # dark grey for the right side to mirror
    card((0, 190, 70), (0, 0, 35), 300, 170, 0.20, 'CardBack')
    card((0, -30, 210), (0, 0, 30), 200, 160, 0.40, 'CardTop')
    card((-20, -190, 24), (0, 0, 30), 220, 70, 0.14, 'CardFront')
    cam = camera((0, -500 * CE, LZ + 500 * SE), (0, 0, LZ), lens=50, ortho=FU); cam.data.clip_start = 1; cam.data.clip_end = 3000
    s.render.resolution_x = s.render.resolution_y = PX
    return s
def catcher():
    bpy.ops.mesh.primitive_plane_add(size=600, location=(0, 0, -0.03)); pl = bpy.context.object; pl.name = 'Catcher'; pl.is_shadow_catcher = True; pl.data.materials.append(MAT['catch']); return pl

def render(path):
    save(path)

def post(raw, dst, q=78, aq=70):
    """Adds the dull reflection under the helmet (the picture flipped about the front edge of the corselet, blurred, faded) and writes WebP."""
    F = int(round(FRONT_ROW)); H = min(FR - F, 235); Wd = FR * PX // FR
    sc = PX / FR; F = int(round(FRONT_ROW * sc)); H = int(235 * sc); Wd = PX
    a = os.path.join(SCR, 'r-a.png'); b = os.path.join(SCR, 'r-b.png'); c = os.path.join(SCR, 'r-c.png')
    subprocess.run(['magick', raw, '-crop', f'{Wd}x{F}+0+0', '+repage', '-flip', '-crop', f'{Wd}x{H}+0+0', '+repage', '-channel', 'A', '-level', '93%,99.6%', '+channel', '-blur', f'0x{max(2.0, 5 * sc)}', '-modulate', '78,92', a], check=True)
    subprocess.run(['magick', a, '-channel', 'A', '-fx', f'u.a*0.30*pow(1-j/h,1.9)', '+channel', b], check=True)
    subprocess.run(['magick', '-size', f'{PX}x{PX}', 'xc:none', b, '-geometry', f'+0+{F}', '-composite', raw, '-composite', c], check=True)
    subprocess.run(['cwebp', '-q', str(q), '-alpha_q', str(aq), '-m', '6', '-quiet', c, '-o', dst], check=True)
    for f in (a, b, c): os.remove(f)

def make_scene(with_helmet=True):
    s = setup(PX, PX, SAMPLES if not QUICK else 24); materials(); catcher()
    rig = bpy.data.objects.new('Rig', None); link(rig)
    if with_helmet: build_helmet(rig)
    return s, rig

def view_png(i, name=None):
    s, rig = make_scene(); rig.rotation_euler[2] = math.radians(-10 * i); bpy.context.view_layer.update()
    p = os.path.join(SCR, name or f'raw-{i:02d}.png'); render(p); return p

def sheet(paths, out, bg='#1e1712'):
    subprocess.run(['magick', '-background', bg, '-alpha', 'remove', *paths, '+append', out], check=False)

if 'test' in WHAT:
    a = int(PAR.get('angle', 30)) // 10 % 36
    p = view_png(a, 'test.png'); post(p, os.path.join(SCR, 'test.webp'))
    subprocess.run(['magick', '-size', f'{PX}x{PX}', 'gradient:#2a1e17-#14110F', os.path.join(SCR, 'test.webp'), '-composite', os.path.join(SCR, 'test.jpg')], check=True); tick('test')
if 'four' in WHAT:
    outs = []
    for a in (0, 9, 18, 27):
        p = view_png(a, f'four-{a}.png'); post(p, os.path.join(SCR, f'four-{a}.webp'))
        subprocess.run(['magick', '-size', f'{PX}x{PX}', 'gradient:#2a1e17-#14110F', os.path.join(SCR, f'four-{a}.webp'), '-composite', os.path.join(SCR, f'four-{a}.jpg')], check=True); outs.append(os.path.join(SCR, f'four-{a}.jpg')); tick(f'four {a}')
    subprocess.run(['magick', *outs, '+append', os.path.join(SCR, 'four.jpg')], check=True)
if 'views' in WHAT:
    os.makedirs(OUT, exist_ok=True)
    for i in [0, 9, 18, 27] + [k for k in range(36) if k % 9]:
        dst = os.path.join(OUT, f'v{i:02d}.webp')
        if os.path.exists(dst) and os.path.getsize(dst) > 5000: continue
        p = view_png(i, f'raw-{i:02d}.png'); post(p, dst); os.remove(p); tick(f'view {i} {os.path.getsize(dst) // 1024} KB')
    json.dump(dict(n=36, step=10, size=FR, foot=[FR / 2, round(FOOT_ROW, 1)], front=round(FRONT_ROW, 1), ppu=round(PPU, 4), el=7.0, order='clockwise-seen-from-above', hz=FU), open(os.path.join(OUT, 'index.json'), 'w'))
if 'first' in WHAT:
    src = os.path.join(OUT, f'v{int(PAR.get("angle", 30)) // 10:02d}.webp'); tmp = os.path.join(SCR, 'first.png')
    subprocess.run(['magick', src, '-resize', '800x800', tmp], check=True); subprocess.run(['cwebp', '-q', '80', '-alpha_q', '75', '-m', '6', '-quiet', tmp, '-o', os.path.join(OUT, 'first.webp')], check=True); os.remove(tmp)
if 'plate' in WHAT:
    TW = int(2 * R_REF * 1.02 * PPU); TH = 430
    s = setup(TW, TH, SAMPLES if not QUICK else 24); materials(); build_table()
    vfar = R_REF * SE; vbot = -R_REF * SE + (-PH - GAP - BH)
    lz = -4.27; s.camera.data.ortho_scale = TW / PPU
    cam = s.camera; cam.location = (0, -500 * CE, lz + 500 * SE); cam.rotation_quaternion = aim(tuple(cam.location), (0, 0, lz))
    s.render.resolution_x, s.render.resolution_y = TW, TH
    cy = (TH / 2 + (lz * CE) * PPU)       # row of the middle of the top surface
    p = os.path.join(SCR, 'plate.png'); render(p)
    R = R_REF * PPU; rim = cy + R * SE; band = PH * CE * PPU; gap = GAP * CE * PPU; base = BH * CE * PPU; br = BR_ * PPU
    base_top = cy + br * SE + (PH + GAP) * CE * PPU
    info = dict(w=TW, h=TH, cx=TW / 2, cy=round(cy, 1), R=round(R, 1), el=7.0, rim=round(rim, 1), bandBottom=round(rim + band, 1), baseTop=round(base_top, 1), baseBottom=round(base_top + base, 1), baseR=round(br, 1), ppu=round(PPU, 4))
    json.dump(info, open(os.path.join(SCR, 'plate.json'), 'w'))
    os.makedirs(OUT, exist_ok=True)
    subprocess.run(['cwebp', '-q', str(PAR.get('q', 80)), '-alpha_q', '80', '-m', '6', '-quiet', p, '-o', os.path.join(OUT, 'table.webp')], check=True)
    tick('plate ' + json.dumps(info))
