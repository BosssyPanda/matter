# Lever frame: the pictures for navigation/lever-frame. Blender 5.1, Cycles on the GPU.
# node scripts/blend.mjs studio/parts/lever-frame.py <what …> [quick] [scale=50] [only=0,6]
#   unit   quadrant with its polished rim, stops, foot; and its shadow
#   lever  painted bar (light pass and gloss pass, the page tints the light pass) and steel (grip, catch, rod): 7 angles, steel also seated at both ends
#   shade  the lever's shadow on floor, door and quadrant, 7 angles (alpha only)
#   slab   floor plate with ribs, worn edge, apron (repeats sideways)
#   beam   head beam with the running rail (repeats sideways)
#   door   the pressed steel door, light only: corners and edges for a nine part border
#   wheel  running wheel and strap the door hangs from
#   plate  brass name plate
# Camera: orthographic, from the front and 24 degrees above. One lamp: top left, low, from the viewer's side.
# Design units (du, about a millimetre). The foot of the lever is the origin; x right, y away from the viewer, z up.
# Screen height of a point: z * cos(E) + y * sin(E).
import sys, os, math, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
from mathutils import Vector

PAR = dict(a.split('=') for a in ARGS if '=' in a)
def par(k, d): return float(PAR.get(k, d))
WHAT = [a for a in ARGS if a != 'quick' and '=' not in a] or ['unit']
QUICK = 'quick' in ARGS
SCALE = par('scale', 50) / 100 if QUICK else 1.0
OUT = os.path.join(ROOT, 'public/assets/parts/lever-frame'); TMP = os.path.join(ROOT, '.cache/studio/lever-frame')
os.makedirs(OUT, exist_ok=True); os.makedirs(TMP, exist_ok=True)
T0 = time.time()
def tick(m): print('MATTER t', m, round(time.time() - T0, 1), flush=True)

E = math.radians(24); SE, CE = math.sin(E), math.cos(E)
ZP = 104.0                       # height of the pivot
ARC = 26.0                       # the lever rests at plus and minus this many degrees
NF = 7
ANGLES = [-ARC + 2 * ARC * i / (NF - 1) for i in range(NF)]
HALF_DEPTH = 120.0; APRON = 150.0; WALL_Y = 130.0
R_RIM = 216.0; X_CATCH = 37.0; A_CATCH = math.degrees(math.asin(X_CATCH / (R_RIM - 8)))
FR_LEVER = (-300, 20, 300, 590)  # x0, y0 (screen, up), x1, y1
FR_UNIT = (-260, -70, 380, 340)
FR_SHADE = (-300, -80, 700, 640)
SUN_E, SUN_A = 27, 218

# ---------------------------------------------------------------- helpers
def N(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def L(t, a, b): t.links.new(a, b)
def M(t, op, a=None, b=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    if isinstance(a, (int, float)): n.inputs[0].default_value = a
    elif a is not None: L(t, a, n.inputs[0])
    if isinstance(b, (int, float)): n.inputs[1].default_value = b
    elif b is not None: L(t, b, n.inputs[1])
    return n.outputs[0]
def ramp(t, val, a, b):
    n = N(t, 'ShaderNodeMapRange'); n.inputs['From Min'].default_value = a; n.inputs['From Max'].default_value = b; L(t, val, n.inputs['Value']); return n.outputs['Result']

GROUPS = {}
def reg(g, o):
    GROUPS.setdefault(g, []).append(o); return o

def finish(o, bevel=0, segs=3, sharp=34, ang=30):
    bpy.context.view_layer.objects.active = o; o.select_set(True)
    if bevel:
        m = o.modifiers.new('Bv', 'BEVEL'); m.width = bevel; m.segments = segs; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(ang)
    for m in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.ops.object.shade_smooth()
    try: o.data.set_sharp_from_angle(angle=math.radians(sharp))
    except Exception as e: print('sharp?', e)
    o.select_set(False); return o

def mesh(name, bm, mat):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    if mat: me.materials.append(mat)
    return o

def prism_xz(pts, y0, y1, name, mat, inset=0, sink=0):
    """Closed outline of (x, z) points, pushed along y from y0 (front) to y1. inset and sink press a field into the front face."""
    bm = bmesh.new(); vs = [bm.verts.new((x, y0, z)) for x, z in pts]
    f = bm.faces.new(vs); r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(0, y1 - y0, 0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if inset:
        front = min((q for q in bm.faces if len(q.verts) == len(pts)), key=lambda q: q.calc_center_median().y)
        bmesh.ops.inset_region(bm, faces=[front], thickness=inset, depth=0)
        bmesh.ops.inset_region(bm, faces=[front], thickness=sink * 0.7, depth=-sink)
    return mesh(name, bm, mat)

def ring_xz(rin, rout, a0, a1, y0, y1, name, mat, n=40, z=ZP, gaps=()):
    """Part of a ring around the pivot, angles in degrees from straight up. gaps: (a0, a1) pieces left out."""
    cuts = [a0]
    for g0, g1 in sorted(gaps): cuts += [g0, g1]
    cuts.append(a1); out = []
    P = lambda r, a: (r * math.sin(math.radians(a)), z + r * math.cos(math.radians(a)))
    for s in range(0, len(cuts), 2):
        b0, b1 = cuts[s], cuts[s + 1]; k = max(3, int(n * (b1 - b0) / (a1 - a0)))
        pts = [P(rout, b0 + (b1 - b0) * i / k) for i in range(k + 1)] + [P(rin, b1 - (b1 - b0) * i / k) for i in range(k + 1)]
        out.append(prism_xz(pts, y0, y1, name, mat))
    return out

def cyl_y(r, y0, y1, x, z, mat, name='Cy', verts=40, bevel=0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=abs(y1 - y0), location=(x, (y0 + y1) / 2, z)); o = bpy.context.object; o.name = name
    o.rotation_euler[0] = math.radians(90); bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
    o.data.materials.append(mat); return finish(o, bevel, 3) if bevel else finish(o)

def cyl_z(r, z0, z1, x, y, mat, name='Cz', verts=40, bevel=0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=abs(z1 - z0), location=(x, y, (z0 + z1) / 2)); o = bpy.context.object; o.name = name
    o.data.materials.append(mat); return finish(o, bevel, 3) if bevel else finish(o)

def pipe(pts, r, mat, name='Pipe', flat=1.0):
    """A round bar through the points, smoothly bent."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 6; cu.resolution_u = 16; cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(pts) - 1)
    for b, p in zip(sp.bezier_points, pts): b.co = p; b.handle_left_type = b.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(o); cu.materials.append(mat)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o = bpy.context.object; o.select_set(False)
    if flat != 1.0:
        for v in o.data.vertices: v.co.y = pts[0][1] + (v.co.y - pts[0][1]) * flat
    for p in o.data.polygons: p.use_smooth = True
    return o

def smooth_profile(pts, n=8):
    """Catmull-Rom through (radius, height) points."""
    out = []
    for i in range(len(pts) - 1):
        p0, p1, p2, p3 = pts[max(0, i - 1)], pts[i], pts[i + 1], pts[min(len(pts) - 1, i + 2)]
        for k in range(n):
            t = k / n
            out.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3) for j in (0, 1)))
    out.append(pts[-1]); return [(max(0, a), b) for a, b in out]

# ---------------------------------------------------------------- materials
def steel(name, bright='#c3c6c9', aged='#5d6166', rough=0.15, brush=(0.02, 1.6, 1.6), age=0.35, scratch=0.10, hand=None):
    """Turned and polished steel. brush: scale of the fine lines on each axis. hand = (centre, half length) along z: rubbed bright there."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); b = N(t, 'ShaderNodeBsdfPrincipled'); L(t, b.outputs['BSDF'], out.inputs['Surface'])
    b.inputs['Metallic'].default_value = 1.0
    tc = N(t, 'ShaderNodeTexCoord')
    big = N(t, 'ShaderNodeTexNoise', Scale=0.03, Detail=6, Roughness=0.62); L(t, tc.outputs['Object'], big.inputs['Vector'])
    mp = N(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = brush; L(t, tc.outputs['Object'], mp.inputs['Vector'])
    st = N(t, 'ShaderNodeTexNoise', Scale=1.0, Detail=6, Roughness=0.75); L(t, mp.outputs['Vector'], st.inputs['Vector'])
    ag = M(t, 'MULTIPLY', ramp(t, big.outputs['Fac'], 0.46, 0.72), age, clamp=True)
    if hand:
        sep = N(t, 'ShaderNodeSeparateXYZ'); L(t, tc.outputs['Object'], sep.inputs['Vector'])
        d = M(t, 'ABSOLUTE', M(t, 'SUBTRACT', sep.outputs['Z'], hand[0])); hw = ramp(t, M(t, 'SUBTRACT', 1.0, M(t, 'DIVIDE', d, hand[1])), 0.0, 0.6)
        ag = M(t, 'MULTIPLY', M(t, 'ADD', ag, 0.28), M(t, 'SUBTRACT', 1.0, hw), clamp=True)
    c = N(t, 'ShaderNodeMix', data_type='RGBA'); c.inputs['A'].default_value = (*hexc(bright), 1); c.inputs['B'].default_value = (*hexc(aged), 1); L(t, ag, c.inputs['Factor'])
    L(t, c.outputs['Result'], b.inputs['Base Color'])
    r = M(t, 'ADD', rough, M(t, 'ADD', M(t, 'MULTIPLY', M(t, 'SUBTRACT', st.outputs['Fac'], 0.5), 0.14), M(t, 'MULTIPLY', ag, 0.30)), clamp=True); L(t, r, b.inputs['Roughness'])
    bump = N(t, 'ShaderNodeBump', Strength=scratch, Distance=0.25); L(t, st.outputs['Fac'], bump.inputs['Height']); L(t, bump.outputs['Normal'], b.inputs['Normal'])
    return m

def iron(name, albedo=0.80, grain=0.5, rough=0.5, spec=0.4, crease=14, color=None, wear=0.0, blots=0.20):
    """Painted cast iron. Neutral light grey (the page multiplies its colour in) or, with color, its own colour. wear shows bare metal on the edges."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); b = N(t, 'ShaderNodeBsdfPrincipled'); L(t, b.outputs['BSDF'], out.inputs['Surface'])
    tc = N(t, 'ShaderNodeTexCoord')
    sand = N(t, 'ShaderNodeTexNoise', Scale=0.8, Detail=7, Roughness=0.7); L(t, tc.outputs['Object'], sand.inputs['Vector'])
    blot = N(t, 'ShaderNodeTexNoise', Scale=0.012, Detail=4, Roughness=0.55); L(t, tc.outputs['Object'], blot.inputs['Vector'])
    ao = N(t, 'ShaderNodeAmbientOcclusion', samples=8, inside=False, only_local=False); ao.inputs['Distance'].default_value = crease
    cr = ramp(t, ao.outputs['AO'], 0.1, 0.95)
    v = M(t, 'MULTIPLY', M(t, 'ADD', 1 - blots / 2, M(t, 'MULTIPLY', blot.outputs['Fac'], blots)), M(t, 'ADD', 0.72, M(t, 'MULTIPLY', cr, 0.28)))
    v = M(t, 'MULTIPLY', v, albedo)
    mix = N(t, 'ShaderNodeCombineColor')
    for i in range(3): L(t, v, mix.inputs[i])
    base = mix.outputs[0]
    if color:
        c = N(t, 'ShaderNodeMix', data_type='RGBA'); c.blend_type = 'MULTIPLY'; c.inputs['Factor'].default_value = 1; L(t, base, c.inputs['A']); c.inputs['B'].default_value = (*hexc(color), 1); base = c.outputs['Result']
    if wear:
        e = N(t, 'ShaderNodeAmbientOcclusion', samples=8, inside=True, only_local=True); e.inputs['Distance'].default_value = 2.2
        w = M(t, 'MULTIPLY', ramp(t, M(t, 'SUBTRACT', 1.0, e.outputs['AO']), 0.10, 0.55), M(t, 'MULTIPLY', ramp(t, blot.outputs['Fac'], 0.35, 0.65), wear), clamp=True)
        c = N(t, 'ShaderNodeMix', data_type='RGBA'); L(t, w, c.inputs['Factor']); L(t, base, c.inputs['A']); c.inputs['B'].default_value = (0.42, 0.42, 0.42, 1); base = c.outputs['Result']; L(t, w, b.inputs['Metallic'])
    L(t, base, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough; b.inputs['Specular IOR Level'].default_value = spec
    bump = N(t, 'ShaderNodeBump', Strength=grain, Distance=0.7); L(t, sand.outputs['Fac'], bump.inputs['Height']); L(t, bump.outputs['Normal'], b.inputs['Normal'])
    return m

def paint_light(v=0.86):
    m = bpy.data.materials.new('PaintLight'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); d = N(t, 'ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = (v, v, v, 1); L(t, d.outputs[0], out.inputs[0]); return m
def paint_gloss():
    m = bpy.data.materials.new('PaintGloss'); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (0, 0, 0, 1); b.inputs['Metallic'].default_value = 0; b.inputs['Roughness'].default_value = 0.22; b.inputs['Specular IOR Level'].default_value = 0.55
    tc = N(t, 'ShaderNodeTexCoord'); n = N(t, 'ShaderNodeTexNoise', Scale=0.05, Detail=3); L(t, tc.outputs['Object'], n.inputs['Vector'])
    bump = N(t, 'ShaderNodeBump', Strength=0.10, Distance=2.0); L(t, n.outputs['Fac'], bump.inputs['Height']); L(t, bump.outputs['Normal'], b.inputs['Normal']); return m
def receiver(v=0.5):
    m = bpy.data.materials.new('Receiver'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputMaterial'); d = N(t, 'ShaderNodeBsdfDiffuse'); d.inputs['Color'].default_value = (v, v, v, 1); L(t, d.outputs[0], out.inputs[0]); return m

# ---------------------------------------------------------------- the room: one lamp, and a dark studio with two tall windows that only shiny parts can see
def softbox(name, at, size, strength, color=(1, 1, 1), look=(0, 0, 300)):
    bpy.ops.mesh.primitive_plane_add(size=1); o = bpy.context.object; o.name = name; o.scale = (size[0], size[1], 1); o.location = at
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim(at, look)
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); e = N(t, 'ShaderNodeEmission', Strength=strength); e.inputs['Color'].default_value = (*color, 1); out = N(t, 'ShaderNodeOutputMaterial'); L(t, e.outputs[0], out.inputs[0])
    o.data.materials.append(m)
    o.visible_camera = False; o.visible_diffuse = False; o.visible_shadow = False; o.visible_transmission = False; o.visible_volume_scatter = False; o.visible_glossy = True
    return o

def lighting(sun_k=3.6, amb=0.30, rooms=True, dark=0.05):
    sun(elevation=SUN_E, azimuth=SUN_A, strength=sun_k, softness=1.6, color=(1.0, 0.93, 0.82))
    w = bpy.context.scene.world; w.use_nodes = True; t = w.node_tree; t.nodes.clear()
    out = N(t, 'ShaderNodeOutputWorld'); lp = N(t, 'ShaderNodeLightPath'); mx = N(t, 'ShaderNodeMixShader')
    a = N(t, 'ShaderNodeBackground', Strength=amb); a.inputs['Color'].default_value = (0.70, 0.77, 0.88, 1)
    g = N(t, 'ShaderNodeBackground', Strength=dark); g.inputs['Color'].default_value = (0.75, 0.80, 0.90, 1)
    L(t, lp.outputs['Is Glossy Ray'], mx.inputs['Fac']); L(t, a.outputs[0], mx.inputs[1]); L(t, g.outputs[0], mx.inputs[2]); L(t, mx.outputs[0], out.inputs[0])
    if rooms:
        softbox('Window', (-1300, -1000, 700), (640, 1500), 6.5, (1.0, 0.95, 0.86))
        softbox('Second', (1500, -500, 500), (170, 1500), 5.0, (0.84, 0.91, 1.0))
        softbox('Front', (250, -1900, 350), (1100, 1700), 0.85, (0.95, 0.97, 1.0))
        softbox('Top', (-100, -300, 1800), (1100, 500), 2.4, (1, 0.98, 0.95))

def setup(frame, ppu, samples=160, expo=0.0, transparent=True, **light):
    x0, y0, x1, y1 = frame
    s = fresh(int(round((x1 - x0) * ppu * SCALE)), int(round((y1 - y0) * ppu * SCALE)), samples=max(24, samples // 5) if QUICK else samples, transparent=transparent, bounces=8)
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.view_settings.exposure = expo
    s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    lighting(**light)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2; tgt = Vector((cx, 0, cy / CE)); at = tgt + Vector((0, -CE, SE)) * 3000
    cam = camera(tuple(at), tuple(tgt), ortho=max(x1 - x0, y1 - y0)); cam.data.clip_start = 100; cam.data.clip_end = 8000
    GROUPS.clear(); return s

def room():
    r = receiver(0.42)
    bpy.ops.mesh.primitive_plane_add(size=1); f = bpy.context.object; f.name = 'Floor'; f.scale = (3000, 2 * HALF_DEPTH + 20, 1); f.location = (0, 10, 0); f.data.materials.append(r); reg('room', f)
    bpy.ops.mesh.primitive_plane_add(size=1); w = bpy.context.object; w.name = 'Door'; w.scale = (3000, 1800, 1); w.rotation_euler[0] = math.radians(90); w.location = (0, WALL_Y, 900); w.data.materials.append(r); reg('room', w)

# ---------------------------------------------------------------- the quadrant: black iron, windows, a polished rim with two notches
def build_unit():
    black = iron('BlackIron', 0.9, 0.55, 0.42, 0.5, 16, '#3a3d40', wear=0.75)
    rim = steel('Rim', '#c9ccd0', '#62666b', 0.17, (1.1, 0.05, 1.1), 0.30, 0.05)
    pin = steel('Pin', '#d2d5d8', '#6a6e73', 0.14, (1, 1, 1), 0.2, 0.05)
    # foot: flange, wedge with a hollow, bolts
    fl = prism_xz([(-128, 0), (128, 0), (128, 7), (120, 13), (-120, 13), (-128, 7)], -54, 54, 'Flange', black); reg('unit', finish(fl, 2.4, 3, 40))
    ped = prism_xz([(-106, 12), (106, 12), (78, 40), (-78, 40)], -32, 36, 'Wedge', black, 7, 4); reg('unit', finish(ped, 3.6, 4, 40))
    up = prism_xz([(-70, 38), (70, 38), (47, ZP), (-47, ZP)], 17, 36, 'Bracket', black); reg('unit', finish(up, 3.2, 4, 40))   # behind the boss, which hangs free in front of it
    for sx in (-1, 1):
        for sy in (-1, 1): reg('unit', cyl_z(9.5, 12, 21, sx * 112, sy * 38, pin, 'FootBolt', 6, 1.8))
    # plate behind the lever: hub, spokes, ring; what lies between is open
    y0, y1 = 12, 27
    for o in ring_xz(160, 202, -47, 47, y0, y1, 'Ring', black, 48): reg('unit', finish(o, 2.6, 3, 40))
    for a, w in ((-43.5, 7.0), (0, 4.6), (43.5, 7.0)):
        c = math.radians(a); d = Vector((math.sin(c), 0, math.cos(c))); n = Vector((math.cos(c), 0, -math.sin(c)))
        q = [d * 34 + n * w * 1.9, d * 168 + n * w * 1.5, d * 168 - n * w * 1.5, d * 34 - n * w * 1.9]
        reg('unit', finish(prism_xz([(p.x, p.z + ZP) for p in q], y0 + 1, y1 - 1, 'Spoke', black), 2.4, 3, 40))
    reg('unit', cyl_y(48, 8, 32, 0, ZP, black, 'Hub', 72, 3.4))
    gaps = [(a + A_CATCH - 3.6, a + A_CATCH + 3.6) for a in (-ARC, ARC)]
    for o in ring_xz(200, R_RIM, -48, 48, 7, 32, 'Rim', rim, 64, gaps=gaps): reg('unit', finish(o, 1.7, 3, 40))
    for a in (-45.5, 45.5, -ARC + A_CATCH + 9, ARC + A_CATCH - 9, 0):          # screws that hold the rim
        c = math.radians(a); reg('unit', cyl_y(4.8, 8, 15, 181 * math.sin(c), ZP + 181 * math.cos(c), pin, 'RimScrew', 24, 1.2))
    for sx in (-1, 1):                                                        # stops: turned buffers the bar runs against
        a = math.radians(sx * 42.6); x, z = 140 * math.sin(a), ZP + 140 * math.cos(a)
        reg('unit', cyl_y(13, -12, 14, x, z, pin, 'Stop', 40, 2.4)); reg('unit', cyl_y(6, -16, -11, x, z, pin, 'StopNut', 6, 1.0))

# ---------------------------------------------------------------- the lever
class LV: pass
def hinge(n, at, parent=None):
    o = bpy.data.objects.new(n, None); bpy.context.collection.objects.link(o); o.location = at
    if parent:
        o.parent = parent; bpy.context.view_layer.update(); o.matrix_parent_inverse = parent.matrix_world.inverted()
    bpy.context.view_layer.update(); return o

def build_lever():
    paint = bpy.data.materials.new('Paint'); paint.use_nodes = True
    grip_m = steel('Grip', '#cdd0d3', '#54585d', 0.13, (0.05, 0.05, 2.2), 0.30, 0.05, hand=(556, 74))
    st = steel('Steel', '#c4c7ca', '#5c6065', 0.18, (1.4, 1.4, 0.03), 0.4, 0.06)
    ck = steel('Catch', '#d6d9dc', '#666a6f', 0.12, (1.4, 1.4, 0.05), 0.25, 0.04)
    pin = hinge('Pivot', (0, 0, ZP))
    def bind(o, parent, group):
        bpy.context.view_layer.update(); o.parent = parent; o.matrix_parent_inverse = parent.matrix_world.inverted(); return reg(group, o)
    # painted bar, forged: broad below, slim above, a channel pressed into the face; boss around the pivot
    bar = prism_xz([(-30, 74), (30, 74), (30, 150), (25, 300), (19.5, 452), (-19.5, 452), (-25, 300), (-30, 150)], -14, 13, 'Bar', paint, 7.5, 5.5); bind(finish(bar, 2.6, 4, 40), pin, 'paint')
    bind(cyl_y(47, -19, 15, 0, ZP, paint, 'Boss', 80, 4.5), pin, 'paint')
    # steel: collar, turned grip, cap, two straps that carry the rod
    prof = smooth_profile([(0, 446), (21, 446), (27, 449), (29, 455), (27, 461), (20.5, 465), (18, 474), (18.4, 500), (20.6, 535), (23.2, 570), (24.2, 592), (22.4, 610), (16.5, 621), (8, 626), (0, 627)], 7)
    bind(lathe(prof, (0, 0, 0), grip_m, 112, 'Grip'), pin, 'steel')
    bind(cyl_y(30, -28, -18, 0, ZP, st, 'Cap', 72, 2.6), pin, 'steel'); bind(cyl_y(17, -40, -27, 0, ZP, ck, 'Nut', 6, 2.0), pin, 'steel')
    for z in (262, 408):
        o = box((74, 6, 15), (12, -17, z), 0, st, 'Strap'); bind(finish(o, 1.7, 3, 40), pin, 'steel')
        for x in (-13, 13): bind(cyl_y(4.4, -23.5, -19, x, z, ck, 'StrapScrew', 20, 1.0), pin, 'steel')
        bind(cyl_z(10.5, z - 9, z + 9, X_CATCH, -14, st, 'Guide', 32, 1.4), pin, 'steel')
    # catch: handle that turns on its own pin, rod and block that lift along the lever
    lat = hinge('Lat', (0, 0, ZP), pin); hp = (X_CATCH, -14, 452); hnd = hinge('Hnd', hp, pin)
    h = pipe([(hp[0], hp[1], 446), (hp[0] + 7, hp[1], 486), (hp[0] + 13, hp[1], 530), (hp[0] + 13, hp[1], 576), (hp[0] + 9, hp[1], 604), (hp[0] + 15, hp[1], 622)], 6.6, ck, 'Handle', 0.8); bind(h, hnd, 'steel')
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=9.5, location=(hp[0] + 15.5, hp[1], 624)); k = bpy.context.object; k.data.materials.append(ck); bpy.ops.object.shade_smooth(); bind(k, hnd, 'steel')
    bind(cyl_y(9.5, hp[1] - 9, hp[1] + 9, hp[0], hp[2], ck, 'HandlePin', 28, 1.4), hnd, 'steel')
    bind(cyl_z(5.0, ZP + R_RIM + 6, 448, X_CATCH, -14, ck, 'Rod', 24, 0.6), lat, 'steel')
    b = prism_xz([(X_CATCH - 15, ZP + R_RIM + 26), (X_CATCH + 15, ZP + R_RIM + 26), (X_CATCH + 15, ZP + R_RIM + 3), (X_CATCH + 10.5, ZP + R_RIM - 17), (X_CATCH - 10.5, ZP + R_RIM - 17), (X_CATCH - 15, ZP + R_RIM + 3)], -20, 24, 'Block', ck)
    bind(finish(b, 2.0, 3, 40), lat, 'steel')
    LV.pin, LV.hnd, LV.lat = pin, hnd, lat

def pose(angle, squeezed=False):
    LV.pin.rotation_euler = (0, math.radians(angle), 0)
    LV.hnd.rotation_euler = (0, math.radians(-8.5 if squeezed else 0), 0)
    LV.lat.location = (0, 0, ZP + (24 if squeezed else 0))
    bpy.context.view_layer.update()

# ---------------------------------------------------------------- passes
def show(camera_sees, light_sees, hide=()):
    for g, objs in GROUPS.items():
        for o in objs:
            o.hide_render = g in hide; o.is_holdout = False; o.visible_camera = g in camera_sees
            v = g in light_sees or g in camera_sees
            for a in ('visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter'): setattr(o, a, v)

def montage(files, out): subprocess.run(['magick', *files, '-background', 'none', '+append', out], check=True)
def webp(png, name, q=82, aq=92):
    if QUICK: return
    subprocess.run(['cwebp', '-q', str(q), '-alpha_q', str(aq), '-m', '6', '-quiet', png, '-o', os.path.join(OUT, name + '.webp')], check=True)
    print('MATTER file', name, os.path.getsize(os.path.join(OUT, name + '.webp')), flush=True)
def wanted(): return [int(i) for i in PAR['only'].split(',')] if 'only' in PAR else list(range(NF))

def lever_pass():
    setup(FR_LEVER, 1.0, int(par('samples', 150)), expo=par('expo', 0.0)); room(); build_unit(); build_lever()
    PM = {'light': paint_light(), 'gloss': paint_gloss()}; files = {'light': [], 'gloss': [], 'steel': []}
    seen = ['paint', 'steel', 'room', 'unit']
    def dress(m):
        for o in GROUPS['paint']: o.data.materials.clear(); o.data.materials.append(m)
    for i in wanted():
        pose(ANGLES[i], True)
        for kind in ('light', 'gloss'):
            dress(PM[kind]); show(['paint'], seen); f = os.path.join(TMP, f'{kind}-{i}.png'); save(f); files[kind].append(f)
        dress(PM['light']); show(['steel'], seen); f = os.path.join(TMP, f'steel-{i}.png'); save(f); files['steel'].append(f); tick(f'lever {i}')
    for i in (0, NF - 1):
        if i not in wanted(): continue
        pose(ANGLES[i], False); show(['steel'], seen); f = os.path.join(TMP, f'steel-seated-{i}.png'); save(f); files['steel'].append(f)
    for k, name, q in (('light', 'paint-light', 80), ('gloss', 'paint-gloss', 76), ('steel', 'steel', 84)):
        a = os.path.join(TMP, f'atlas-{k}.png'); montage(files[k], a); webp(a, name, q)

def shadow_only(src, out):
    """A catcher's alpha is the darkening in linear light; the page lays black over screen colours, so convert it."""
    a = out + '.a.png'; subprocess.run(['magick', src, '-alpha', 'extract', '-fx', '1-pow(1-u,0.4545)', '-level', '4%,100%', a], check=True)
    subprocess.run(['magick', a, '(', '-clone', '0', '-fill', 'black', '-colorize', '100', ')', '+swap', '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', out], check=True)

def unit_pass():
    setup(FR_UNIT, 1.0, int(par('samples', 180)), expo=par('expo', 0.0)); room(); build_unit()
    show(['unit'], ['unit', 'room']); f = os.path.join(TMP, 'unit.png'); save(f); webp(f, 'unit', 84)
    for o in GROUPS['room']: o.is_shadow_catcher = True
    show(['room'], ['unit', 'room'])
    for o in GROUPS['unit']: o.visible_camera = False
    f2 = os.path.join(TMP, 'unit-shade-raw.png'); save(f2); f3 = os.path.join(TMP, 'unit-shade.png'); shadow_only(f2, f3); webp(f3, 'unit-shade', 60, 82)

def shade_pass():
    setup(FR_SHADE, 0.45, int(par('samples', 110))); room(); build_unit(); build_lever(); files = []
    for i in wanted():
        pose(ANGLES[i], i not in (0, NF - 1)); show(['room', 'unit'], ['room', 'unit', 'paint', 'steel'])
        for g in ('room', 'unit'):
            for o in GROUPS[g]: o.is_shadow_catcher = True
        for g in ('paint', 'steel'):
            for o in GROUPS[g]: o.visible_camera = False
        f = os.path.join(TMP, f'shade-raw-{i}.png'); save(f); a = os.path.join(TMP, f'shade-{i}.png'); shadow_only(f, a); files.append(a); tick(f'shade {i}')
    atlas = os.path.join(TMP, 'atlas-shade.png'); montage(files, atlas); webp(atlas, 'shade', 60, 82)

def neutral(src, out, field, plain=0):
    """Light for the page's hard-light blend: `field`, the grey of the lit flat paint, becomes the middle grey that leaves the page's colour as it is; darker is shade, brighter is shine.
    The slight fall of light across the picture is taken out first, so that repeated pieces meet without a step. plain: how far from the edge the field is made perfectly even."""
    import numpy as np
    im = bpy.data.images.load(src, check_existing=False); w, h = im.size; a = np.array(im.pixels[:], dtype=np.float64).reshape(h, w, im.channels)[:, :, :3]; g = a.mean(axis=2)
    x = np.linspace(-1, 1, w); y = np.linspace(-1, 1, h); e = int(plain * SCALE)
    if plain:
        X, Y = np.meshgrid(x, y); s = np.s_[e:h - e, e:w - e]; A = np.stack([np.ones(X[s].size), X[s].ravel(), Y[s].ravel()], axis=1)
        k = np.linalg.lstsq(A, g[s].ravel(), rcond=None)[0]; plane = k[0] + k[1] * X + k[2] * Y; a = a * (field / plane)[:, :, None]
    else:
        c = np.polyfit(x, g.mean(axis=0), 1); a = a * (c[1] / (c[0] * x + c[1]))[None, :, None]
    v = np.where(a < field, a * 0.5 / field, 0.5 + (a - field) * 0.42 / (1 - field))
    if plain:
        far = np.minimum.reduce([np.broadcast_to(np.arange(w)[None, :], (h, w)), np.broadcast_to(np.arange(w)[None, ::-1], (h, w)), np.broadcast_to(np.arange(h)[:, None], (h, w)), np.broadcast_to(np.arange(h)[::-1, None], (h, w))])
        m = np.clip((far - (e - 14 * SCALE)) / (14 * SCALE), 0, 1); v = 0.5 + (v - 0.5) * (1 - m)[:, :, None]; v[:] = v.mean(axis=2)[:, :, None]
    n = bpy.data.images.new('Neutral', w, h, alpha=False); px = np.ones((h, w, 4)); px[:, :, :3] = np.clip(v, 0, 1); n.pixels[:] = px.ravel().tolist(); n.filepath_raw = out; n.file_format = 'PNG'; n.save()
    print('MATTER neutral', os.path.basename(src), 'field', round(float(np.median(g)), 3), flush=True)

def along_x(name, pts, P, mat, bevel):
    """One outline of (y, z) points pushed along x, four periods long."""
    bm = bmesh.new(); vs = [bm.verts.new((-P * 2, a, b)) for a, b in pts]; f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f]); bmesh.ops.translate(bm, verts=[e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)], vec=(P * 4, 0, 0))
    return finish(mesh(name, bm, mat), bevel, 3, 40)

def slab_pass():
    P = 512.0; fr = (-P / 2, -(HALF_DEPTH * SE + APRON * CE), P / 2, (WALL_Y + 6) * SE)
    setup(fr, 1.0, int(par('samples', 150)), expo=par('expo', 0.0), transparent=False, rooms=False, dark=0.42)
    mat = iron('SlabIron', 0.80, 0.7, 0.46, 0.45, 12, blots=0); edge = steel('Edge', '#c8cbce', '#5a5e63', 0.20, (0.01, 1.4, 1.4), 0.5, 0.08)
    # one casting: ribbed tread, rounded nose, apron with a pressed field
    H = HALF_DEPTH
    pts = [(-H, -APRON - 40), (-H, -APRON + 12), (-H + 6, -APRON + 17), (-H + 6, -26), (-H, -20), (-H, -7), (-H + 7, 0)]; y = -H + 26; pts.append((y, 0))
    while y < WALL_Y + 40: pts += [(y + 1.6, -4.2), (y + 6.0, -4.2), (y + 7.6, 0), (y + 15, 0)]; y += 15
    pts += [(WALL_Y + 80, 0), (WALL_Y + 80, -APRON - 40)]; along_x('Slab', pts, P, mat, 1.2)
    bar = box((P * 4, 20, 12), (0, -H + 9, -4.4), 0, edge, 'Nose'); finish(bar, 4.6, 5, 40)
    for i in range(-8, 9):
        for z in (-APRON + 28, -37): cyl_y(6.4, -H + 1, -H + 9, i * 128.0 + 64, z, mat, 'Bolt', 24, 2.6)
    bpy.ops.mesh.primitive_plane_add(size=1); w = bpy.context.object; w.scale = (P * 4, 1800, 1); w.rotation_euler[0] = math.radians(90); w.location = (0, WALL_Y, 900); w.data.materials.append(receiver(0.4))
    f = os.path.join(TMP, 'slab.png'); save(f); g = os.path.join(TMP, 'slab-lit.png'); neutral(f, g, 0.80); webp(g, 'slab', 88)

def beam_pass():
    # front of the head beam: 0 at the running edge of the rail, 150 at the top
    P = 512.0; fr = (-P / 2, -14, P / 2, 136)
    setup(fr, 1.0, int(par('samples', 150)), expo=par('expo', 0.0), transparent=False, rooms=False, dark=0.42)
    mat = iron('BeamIron', 0.80, 0.7, 0.46, 0.45, 12, blots=0); rail = steel('RailSteel', '#cfd2d5', '#5a5e63', 0.15, (0.01, 1.6, 1.6), 0.35, 0.05)
    along_x('Beam', [(0, -30), (0, 6), (6, 12), (6, 34), (14, 40), (14, 140), (6, 147), (-8, 150), (-8, 200), (120, 200), (120, -30)], P, mat, 2.4)
    rb = box((P * 4, 26, 13), (0, -16, 6), 0, rail, 'Rail'); finish(rb, 3.4, 4, 40)
    for i in range(-8, 9): cyl_y(6.6, 0, 9, i * 128.0 + 64, 23, mat, 'Rivet', 28, 2.8)
    f = os.path.join(TMP, 'beam.png'); save(f); g = os.path.join(TMP, 'beam-lit.png'); neutral(f, g, 0.80); webp(g, 'beam', 88)

def straight(w, h, ppu, samples, transparent, rooms, **light):
    """Camera straight on, for things that lie flat against the door."""
    s = fresh(int(w * ppu * SCALE), int(h * ppu * SCALE), samples=int(par('samples', samples)) if not QUICK else 36, transparent=transparent, bounces=8)
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.view_settings.exposure = par('expo', 0.0); s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    lighting(rooms=rooms, **light); cam = camera((0, -3000, 0), (0, 0, 0), ortho=max(w, h)); cam.data.clip_start = 100; cam.data.clip_end = 8000

def door_pass():
    # pressed steel door, 512 x 512, rivets along the rim, one pressed step, a flat field. Light only: the page multiplies the door's paint in.
    straight(512, 512, 1, 180, False, False, sun_k=3.2, amb=0.36)
    mat = iron('DoorSteel', 0.80, 0.16, 0.45, 0.3, 10, blots=0); rim = 46.0; H = 256.0
    pl = prism_xz([(-H, -H), (H, -H), (H, H), (-H, H)], -8, 8, 'DoorPlate', mat); finish(pl, 4.2, 4, 40)
    fld = prism_xz([(-H + rim, -H + rim), (H - rim, -H + rim), (H - rim, H - rim), (-H + rim, H - rim)], -13, 0, 'Field', mat); finish(fld, 4.4, 4, 40)
    n = 8; step = (512 - rim) / n; seen = set()
    for i in range(n + 1):
        p = -H + rim / 2 + i * step
        for x, z in ((p, -H + rim / 2), (p, H - rim / 2), (-H + rim / 2, p), (H - rim / 2, p)):
            if (round(x), round(z)) in seen: continue
            seen.add((round(x), round(z))); cyl_y(6.8, -13, -7, x, z, mat, 'DoorRivet', 28, 3.0)
    f = os.path.join(TMP, 'door.png'); save(f); g = os.path.join(TMP, 'door-lit.png'); neutral(f, g, 0.80, 70); webp(g, 'door', 84)

def wheel_pass():
    straight(120, 120, 1.4, 180, True, True, sun_k=3.4, amb=0.3)
    blk = iron('WheelIron', 0.9, 0.4, 0.42, 0.5, 8, '#3a3d40', wear=0.6); st = steel('Tyre', '#cfd2d5', '#5a5e63', 0.16, (1, 0.05, 1), 0.25, 0.04)
    ty = lathe([(45, 12), (45, -11), (47, -13.5), (50, -14), (55.5, -10.5), (58, -6), (58, 12)], (0, 0, 0), st, 120, 'Tyre'); ty.rotation_euler[0] = math.radians(-90)      # a turned tyre, rounded towards the viewer
    for a in (-180, 0):
        for o in ring_xz(38, 47, a, a + 180, -8, 8, 'Felloe', blk, 48, z=0): finish(o, 0)
    cyl_y(17, -13, 13, 0, 0, blk, 'WheelHub', 48, 3); cyl_y(9, -19, -10, 0, 0, st, 'Axle', 6, 1.6)
    for k in range(5):
        a = math.radians(72 * k); d = Vector((math.sin(a), 0, math.cos(a))); q = Vector((math.cos(a), 0, -math.sin(a))); p = [d * 12 + q * 6, d * 42 + q * 4, d * 42 - q * 4, d * 12 - q * 6]
        finish(prism_xz([(v.x, v.z) for v in p], -6, 6, 'WheelSpoke', blk), 1.8, 3, 40)
    f = os.path.join(TMP, 'wheel.png'); save(f); webp(f, 'wheel', 86)
    straight(60, 150, 1.4, 180, True, True, sun_k=3.4, amb=0.3)
    blk = iron('StrapIron', 0.9, 0.45, 0.42, 0.5, 8, '#3a3d40', wear=0.8); st = steel('StrapSteel', '#cfd2d5', '#5a5e63', 0.16, (1, 1, 1), 0.25, 0.04)
    pts = [(-19, -70), (19, -70), (22, -66), (22, 0), (15, 26), (15, 52)] + [(15 * math.cos(math.radians(a)), 52 + 15 * math.sin(math.radians(a))) for a in range(15, 180, 15)] + [(-15, 52), (-15, 26), (-22, 0), (-22, -66)]
    finish(prism_xz(pts, -5, 5, 'Strap', blk), 2.4, 3, 40)
    for z in (-50, -16): cyl_y(8.6, -13, -4, 0, z, st, 'StrapBolt', 6, 1.8)
    cyl_y(10, -15, -4, 0, 52, st, 'StrapAxle', 6, 2.0)
    f = os.path.join(TMP, 'strap.png'); save(f); webp(f, 'strap', 86)

def plate_pass():
    W_, H_ = 600.0, 170.0; straight(W_, H_, 1.2, 200, True, False, sun_k=2.6, amb=0.24, dark=0.10)
    softbox('Sky', (-420, -1500, 900), (2200, 1100), 1.9, (1.0, 0.96, 0.88), (0, 0, 0)); softbox('Room', (300, -2200, 100), (2600, 2200), 0.62, (1.0, 0.95, 0.86), (0, 0, 0)); softbox('Edge', (900, -500, 500), (300, 900), 3.4, (1, 0.95, 0.86), (0, 0, 0)); softbox('Low', (0, -1200, -900), (1800, 300), 0.5, (1, 0.92, 0.8), (0, 0, 0))
    br = steel('Brass', '#e3b65a', '#a37b35', 0.30, (0.012, 1.8, 1.8), 0.30, 0.12); bd = steel('BrassPolished', '#ecc56b', '#8a662a', 0.16, (0.02, 1.6, 1.6), 0.25, 0.06)
    a, b = W_ / 2 - 5, H_ / 2 - 5
    pl = prism_xz([(-a, -b), (a, -b), (a, b), (-a, b)], -4, 4, 'Plate', bd, 17, 3.4); finish(pl, 2.6, 4, 40)
    fld = prism_xz([(-a + 21, -b + 21), (a - 21, -b + 21), (a - 21, b - 21), (-a + 21, b - 21)], -1.2, 2, 'Field', br); finish(fld, 0.6, 2, 40)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (a - 38), sz * (b - 38); cyl_y(9.6, -6.4, 0, x, z, bd, 'Screw', 36, 2.2)
            sl = box((15, 2.4, 2.8), (x, -6.3, z), 0, receiver(0.02), 'Slot'); sl.rotation_euler[1] = math.radians(28 + 47 * sx * sz)
    f = os.path.join(TMP, 'plate.png'); save(f); webp(f, 'plate', 86)

JOBS = {'unit': unit_pass, 'lever': lever_pass, 'shade': shade_pass, 'slab': slab_pass, 'beam': beam_pass, 'door': door_pass, 'wheel': wheel_pass, 'plate': plate_pass}
for w in WHAT: JOBS[w](); tick(w)
