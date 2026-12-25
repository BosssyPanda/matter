# The steel of the Prism billboard: frame, lamps, catwalk and posts, seen from the road. 1 Blender unit is 100 design pixels of the part's 1200 by 960 stage.
# Depth: y is away from the road; things toward the viewer have negative y. The board's face is the plane y = 0 and the slats are drawn live in CSS behind this picture.
# node scripts/blend.mjs studio/parts/prism-billboard.py [quick]
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import bmesh
from mathutils import Vector

QUICK = 'quick' in ARGS
s = fresh(1800, 1440, samples=72, transparent=True, bounces=6)
s.view_settings.look = 'AgX - Medium High Contrast'

# ---------------------------------------------------------------- light: cool moon fill from the top left, five warm lamps from above
w = s.world.node_tree.nodes['Background']; w.inputs[0].default_value = (0.012, 0.026, 0.07, 1); w.inputs[1].default_value = 1.0
moon = bpy.data.lights.new('Moon', 'SUN'); moon.energy = 1.7; moon.angle = math.radians(2); moon.color = (0.55, 0.7, 1.0)
mo = bpy.data.objects.new('Moon', moon); bpy.context.collection.objects.link(mo)
mo.rotation_mode = 'QUATERNION'; mo.rotation_quaternion = Vector((-0.55, -0.5, 0.67)).normalized().to_track_quat('Z', 'Y')
LAMPS = [-3.5, -1.75, 0.0, 1.75, 3.5]
for lx in LAMPS:
    area((lx, -1.16, 2.62), (lx, 0.0, -0.2), size=0.5, watts=300, color=(1.0, 0.72, 0.4))

# ---------------------------------------------------------------- one steel: blue-grey paint, bare metal where edges are worn, a little rust running down
def steel(name, paint='#33495c', rust='#5d3d2a', bare='#9aa1a8', streak=0.32, wear=1.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N = t.nodes; L = t.links
    b = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (9, 9, 0.9)
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.2; nz.inputs['Detail'].default_value = 7
    cr = N.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.52; cr.color_ramp.elements[1].position = 0.78
    L.new(tc.outputs['Object'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], nz.inputs['Vector']); L.new(nz.outputs['Fac'], cr.inputs['Fac'])
    fine = N.new('ShaderNodeTexNoise'); fine.inputs['Scale'].default_value = 140; fine.inputs['Detail'].default_value = 5; L.new(tc.outputs['Object'], fine.inputs['Vector'])
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.07; bump.inputs['Distance'].default_value = 0.01; L.new(fine.outputs['Fac'], bump.inputs['Height'])
    bv = N.new('ShaderNodeBevel'); bv.inputs['Radius'].default_value = 0.022; bv.samples = 8
    ng = N.new('ShaderNodeNewGeometry')
    dt = N.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; L.new(bv.outputs['Normal'], dt.inputs[0]); L.new(ng.outputs['Normal'], dt.inputs[1])
    mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.93; mr.inputs['From Max'].default_value = 0.995; mr.inputs['To Min'].default_value = 1.0 * wear; mr.inputs['To Max'].default_value = 0.0; mr.clamp = True
    L.new(dt.outputs['Value'], mr.inputs['Value'])
    # paint to rust where the streaks are, then to bare steel on the edges
    m1 = N.new('ShaderNodeMix'); m1.data_type = 'RGBA'; m1.inputs[6].default_value = (*hexc(paint), 1); m1.inputs[7].default_value = (*hexc(rust), 1)
    mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = streak; L.new(cr.outputs['Color'], mul.inputs[0]); L.new(mul.outputs['Value'], m1.inputs[0])
    m2 = N.new('ShaderNodeMix'); m2.data_type = 'RGBA'; m2.inputs[7].default_value = (*hexc(bare), 1); L.new(m1.outputs[2], m2.inputs[6]); L.new(mr.outputs['Result'], m2.inputs[0])
    L.new(m2.outputs[2], b.inputs['Base Color'])
    rr = N.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.58; rr.inputs['To Max'].default_value = 0.34; L.new(mr.outputs['Result'], rr.inputs['Value'])
    L.new(rr.outputs['Result'], b.inputs['Roughness'])
    mm = N.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = 0.9; L.new(mr.outputs['Result'], mm.inputs[0]); L.new(mm.outputs['Value'], b.inputs['Metallic'])
    L.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m

PAINT = steel('Paint'); DARK = steel('DarkPaint', paint='#2a323a', streak=0.2); GALV = steel('Galvanised', paint='#7c858c', rust='#6a5646', bare='#c3c8cc', streak=0.18, wear=0.5)

def B(size, at, mat=PAINT, bevel=0.012, name='Bar'):
    # at is (x, depth toward the road, z); size is (width, depth, height)
    return box((size[0], size[1], size[2]), (at[0], -at[1], at[2]), bevel, mat, name)

def cyl(a, b, r, mat=PAINT, verts=40, name='Pipe'):
    """A round bar between two points given as (x, depth, z)."""
    p, q = Vector((a[0], -a[1], a[2])), Vector((b[0], -b[1], b[2])); d = q - p
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=d.length, location=(p + q) / 2); o = bpy.context.object; o.name = name
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y'); bpy.ops.object.shade_smooth(); o.data.materials.append(mat)
    return o

def ball(at, r, mat, sq=1.0, name='Ball'):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=32, ring_count=16, location=(at[0], -at[1], at[2])); o = bpy.context.object; o.name = name; o.scale = (1, sq, 1)
    bpy.ops.object.shade_smooth(); o.data.materials.append(mat); return o

def hexbolt(at, r=0.05, turn=0, mat=GALV):
    bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=r, depth=0.045, location=(at[0], -at[1] - 0.02, at[2])); o = bpy.context.object; o.name = 'Bolt'
    o.rotation_euler = (math.radians(90), math.radians(turn), 0); b = o.modifiers.new('Bevel', 'BEVEL'); b.width = 0.008; b.segments = 2; o.data.materials.append(mat); return o

def plate(points, depth, at_depth, mat=PAINT, name='Gusset'):
    """A flat plate cut to a polygon in the board's plane (x, z), standing between at_depth and at_depth + depth toward the road."""
    me = bpy.data.meshes.new(name); bm = bmesh.new()
    lo = [bm.verts.new((x, -at_depth, z)) for x, z in points]; hi = [bm.verts.new((x, -at_depth - depth, z)) for x, z in points]
    bm.faces.new(lo[::-1]); bm.faces.new(hi)
    for i in range(len(points)): j = (i + 1) % len(points); bm.faces.new((lo[i], lo[j], hi[j], hi[i]))
    bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    bv = o.modifiers.new('Bevel', 'BEVEL'); bv.width = 0.014; bv.segments = 3; me.materials.append(mat); return o

# ---------------------------------------------------------------- the frame: angle iron with a stepped inner lip, rivets down the middle
OX, OZ = 4.6, 2.09            # the opening, half width and half height
BAR = 0.28; EX, EZ = OX + BAR, OZ + BAR
DEEP_BACK, DEEP_FRONT = 0.55, 0.12   # how far the bar reaches behind the face and toward the road
def bar(x0, x1, z0, z1, name):
    B((x1 - x0, DEEP_BACK + DEEP_FRONT, z1 - z0), ((x0 + x1) / 2, (DEEP_FRONT - DEEP_BACK) / 2, (z0 + z1) / 2), PAINT, 0.014, name)
bar(-EX, EX, OZ, EZ, 'Top'); bar(-EX, EX, -EZ, -OZ, 'Bottom'); bar(-EX, -OX, -OZ, OZ, 'Left'); bar(OX, EX, -OZ, OZ, 'Right')
# the inner lip, a step closer to the road, which is what shades the top of the slats
LIP = 0.07
B((2 * OX + 2 * LIP, 0.05, LIP), (0, DEEP_FRONT + 0.02, OZ - LIP / 2 + 0.0), PAINT, 0.01, 'LipTop'); B((2 * OX + 2 * LIP, 0.05, LIP), (0, DEEP_FRONT + 0.02, -OZ + LIP / 2), PAINT, 0.01, 'LipBottom')
B((LIP, 0.05, 2 * OZ), (-OX + LIP / 2, DEEP_FRONT + 0.02, 0), PAINT, 0.01, 'LipLeft'); B((LIP, 0.05, 2 * OZ), (OX - LIP / 2, DEEP_FRONT + 0.02, 0), PAINT, 0.01, 'LipRight')
# rivets
x = -EX + 0.45
while x < EX - 0.3:
    for z in (OZ + BAR / 2, -OZ - BAR / 2): ball((x, DEEP_FRONT + 0.005, z), 0.034, GALV, 0.55, 'Rivet')
    x += 0.52
z = -OZ + 0.38
while z < OZ - 0.3:
    for xx in (-OX - BAR / 2, OX + BAR / 2): ball((xx, DEEP_FRONT + 0.005, z), 0.034, GALV, 0.55, 'Rivet')
    z += 0.52
# corner gussets with hex bolts, one of them not quite straight
for sx in (-1, 1):
    for sz in (-1, 1):
        cx, cz = sx * EX, sz * EZ
        pts = [(cx, cz), (cx - sx * 0.75, cz), (cx, cz - sz * 0.75)]
        plate(pts, 0.05, DEEP_FRONT, PAINT, 'Gusset')
        for k, (fx, fz) in enumerate(((0.16, 0.16), (0.52, 0.16), (0.16, 0.52))):
            hexbolt((cx - sx * fx, DEEP_FRONT + 0.06, cz - sz * fz), 0.05, 17 if (sx, sz, k) == (1, 1, 2) else (k * 11 + sx * 7))

# ---------------------------------------------------------------- five goose-neck lamps with dished shades
SH = bpy.data.materials.new('Shade'); SH.use_nodes = True
for lx in LAMPS:
    top = EZ
    cyl((lx, 0.3, top - 0.02), (lx, 0.3, top + 0.42), 0.045, DARK, name='ArmUp')
    ball((lx, 0.3, top + 0.42), 0.05, DARK, 1, 'Elbow')
    cyl((lx, 0.3, top + 0.42), (lx, 1.22, top + 0.42), 0.04, DARK, name='ArmOut')
    ball((lx, 1.22, top + 0.42), 0.05, DARK, 1, 'Elbow2')
    B((0.34, 0.1, 0.1), (lx, 0.1, top - 0.02), DARK, 0.012, 'Clamp')
    # shade: a shallow dish hanging from the arm, mouth turned down and back toward the board
    dish = [(0.03, 0.0), (0.09, 0.0), (0.2, -0.1), (0.33, -0.26), (0.35, -0.3), (0.325, -0.3), (0.19, -0.13), (0.06, -0.05), (0.03, -0.05)]
    sh = lathe(dish, at=(lx, -1.22, top + 0.4), mat=DARK, steps=64, name='Shade'); sh.rotation_euler = (math.radians(22), 0, 0)
    rim = lathe([(0.325, -0.3), (0.35, -0.3), (0.35, -0.312), (0.325, -0.312)], at=(lx, -1.22, top + 0.4), mat=bpy.data.materials.new('Rim'), steps=64, name='Rim')
    rim.rotation_euler = (math.radians(22), 0, 0); rm = rim.data.materials[0]; rm.use_nodes = True; e = rm.node_tree.nodes['Principled BSDF']
    e.inputs['Emission Color'].default_value = (1, 0.62, 0.25, 1); e.inputs['Emission Strength'].default_value = 12.0; e.inputs['Base Color'].default_value = (1, 0.7, 0.35, 1)

    bulb = bpy.data.materials.new('Bulb'); bulb.use_nodes = True; bb = bulb.node_tree.nodes['Principled BSDF']; bb.inputs['Base Color'].default_value = (1, 0.8, 0.5, 1); bb.inputs['Emission Color'].default_value = (1, 0.66, 0.28, 1); bb.inputs['Emission Strength'].default_value = 40.0
    ball((lx, 1.16, top + 0.27), 0.085, bulb, 1, 'Bulb')

# the aircraft light on a short mast at the right end of the top bar
cyl((4.78, 0.2, EZ), (4.78, 0.2, EZ + 0.55), 0.035, DARK, name='Mast'); red = bpy.data.materials.new('Beacon'); red.use_nodes = True; rb = red.node_tree.nodes['Principled BSDF']
rb.inputs['Base Color'].default_value = (0.9, 0.04, 0.02, 1); rb.inputs['Emission Color'].default_value = (1.0, 0.06, 0.02, 1); rb.inputs['Emission Strength'].default_value = 9.0
ball((4.78, 0.2, EZ + 0.6), 0.075, red, 1, 'Beacon'); cyl((4.78, 0.2, EZ + 0.53), (4.78, 0.2, EZ + 0.545), 0.1, DARK, name='Cap')

# ---------------------------------------------------------------- catwalk, with grating you can see the dark through
PZ = -2.78      # platform top
for sx in (-1, 1):
    pass
B((11.4, 0.1, 0.1), (0, 0.06, PZ - 0.05), DARK, 0.012, 'RailBack'); B((11.4, 0.1, 0.1), (0, 1.2, PZ - 0.05), DARK, 0.012, 'RailFront')
x = -5.6
while x <= 5.61:
    B((0.03, 1.14, 0.045), (x, 0.63, PZ - 0.03), GALV, 0.004, 'Grating'); x += 0.13
for dd in (0.28, 0.5, 0.72, 0.94): B((11.3, 0.03, 0.04), (0, dd, PZ - 0.06), GALV, 0.004, 'GratingLong')
B((11.4, 0.025, 0.16), (0, 1.27, PZ + 0.03), PAINT, 0.01, 'ToePlate')
for bx in (-4.8, -2.7, 0, 2.7, 4.8):
    B((0.1, 1.1, 0.42), (bx, 0.62, (-EZ + PZ) / 2 - 0.04), DARK, 0.01, 'Bracket')
    cyl((bx, 0.0, -EZ - 0.2), (bx, 1.1, PZ - 0.1), 0.028, DARK, name='Strut')
for rx in (-5.5, -3.7, -1.85, 0, 1.85, 3.7, 5.5):
    B((0.07, 0.07, 0.66), (rx, 1.22, PZ + 0.33), DARK, 0.01, 'RailPost')
cyl((-5.6, 1.22, PZ + 0.64), (5.6, 1.22, PZ + 0.64), 0.03, DARK, name='TopRail'); cyl((-5.6, 1.22, PZ + 0.34), (5.6, 1.22, PZ + 0.34), 0.022, DARK, name='MidRail')

# the grating is a screen of thin bars: it lets the lamps through and does not stripe the posts below it
for ob in bpy.data.objects:
    if ob.name.startswith('Grating'): ob.visible_shadow = False

# ---------------------------------------------------------------- two posts with flanges, and X bracing between them
for px in (-2.7, 2.7):
    cyl((px, -0.35, PZ - 0.12), (px, -0.35, -6.2), 0.27, GALV, 64, 'Post')
    for fz in (-4.3,):
        cyl((px, -0.35, fz), (px, -0.35, fz - 0.06), 0.36, GALV, 64, 'Flange')
cyl((-2.7, -0.18, -3.2), (2.7, -0.18, -5.2), 0.03, DARK, name='Brace'); cyl((2.7, -0.18, -3.2), (-2.7, -0.18, -5.2), 0.03, DARK, name='Brace')
B((5.6, 0.12, 0.12), (0, -0.2, -3.15), DARK, 0.01, 'Tie'); B((5.6, 0.12, 0.12), (0, -0.2, -5.25), DARK, 0.01, 'Tie')

# ---------------------------------------------------------------- the camera: 24 units from the face, 12 units across at the face, framed so the board sits 120 px above the picture's middle
cam = camera((0, -24, 0), (0, 0, 0), lens=72)
cam.data.sensor_width = 36; cam.data.shift_y = -0.1
if QUICK: quick(60, 32)
save('.cache/studio/prism-billboard.png' if QUICK else '.cache/studio/prism-billboard-full.png')
