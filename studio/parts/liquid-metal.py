# The room that liquid metal reflects: a dark warehouse studio as a 360 degree panorama (equirectangular, 2048 x 1024), three lighting rigs of the same room.
# Direction in the picture: the middle is straight ahead (+Y = the top of the screen), right is +X, the top is straight up. Longitude is measured from +Y towards +X.
# One job: node scripts/blend.mjs studio/parts/liquid-metal.py [quick]     ->  .cache/liquid-metal/<rig>.png   (the web files are cut from these by .cache/liquid-metal/atlas.mjs)
import sys, os; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
from mathutils import Vector, Quaternion

QUICK = 'quick' in ARGS
W, H = (512, 256) if QUICK else (2048, 1024)
OUT = os.path.join(ROOT, '.cache', 'liquid-metal'); os.makedirs(OUT, exist_ok=True)
FLOOR = -1.5

s = fresh(W, H, samples=20 if QUICK else 96, bounces=5)
s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.view_settings.exposure = 0.0
s.cycles.sample_clamp_indirect = 8
bg = s.world.node_tree.nodes['Background']; bg.inputs[0].default_value = (0.004, 0.0045, 0.006, 1); bg.inputs[1].default_value = 1.0

# ------------------------------------------------------------------ camera: the whole sphere, from the middle of the room
cd = bpy.data.cameras.new('Pano'); cam = bpy.data.objects.new('Pano', cd); bpy.context.collection.objects.link(cam)
cd.type = 'PANO'; cd.panorama_type = 'EQUIRECTANGULAR'
cam.location = (0, 0, 0); cam.rotation_euler = (math.pi / 2, 0, 0); s.camera = cam

def sph(lon, el, d):
    lo, e = math.radians(lon), math.radians(el)
    return Vector((d * math.cos(e) * math.sin(lo), d * math.cos(e) * math.cos(lo), d * math.sin(e)))

def link(o): bpy.context.collection.objects.link(o); return o

# ------------------------------------------------------------------ materials
def lamp_mat(name, color, strength, edge=0.2, vertical=None, ease='SMOOTHSTEP'):
    """A light panel: hot in the middle, falling off towards the edge. vertical=(low, high) makes it a window instead (brighter at the top)."""
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N = t.nodes; L = t.links; N.clear()
    uv = N.new('ShaderNodeTexCoord'); sub = N.new('ShaderNodeVectorMath'); sub.operation = 'SUBTRACT'; sub.inputs[1].default_value = (.5, .5, 0)
    sc = N.new('ShaderNodeVectorMath'); sc.operation = 'SCALE'; sc.inputs['Scale'].default_value = 2.0
    ln = N.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'
    mr = N.new('ShaderNodeMapRange'); mr.interpolation_type = ease; mr.clamp = True
    mr.inputs['From Min'].default_value = 0.0; mr.inputs['From Max'].default_value = 1.0; mr.inputs['To Min'].default_value = 1.0; mr.inputs['To Max'].default_value = edge
    L.new(uv.outputs['UV'], sub.inputs[0]); L.new(sub.outputs['Vector'], sc.inputs[0]); L.new(sc.outputs['Vector'], ln.inputs[0]); L.new(ln.outputs['Value'], mr.inputs['Value'])
    mul = N.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'; mul.inputs[1].default_value = strength
    em = N.new('ShaderNodeEmission'); em.inputs['Color'].default_value = (*color, 1)
    out = N.new('ShaderNodeOutputMaterial')
    if vertical:
        sp = N.new('ShaderNodeSeparateXYZ'); vr = N.new('ShaderNodeMapRange'); vr.inputs['To Min'].default_value = vertical[0]; vr.inputs['To Max'].default_value = vertical[1]
        L.new(uv.outputs['UV'], sp.inputs[0]); L.new(sp.outputs['Y'], vr.inputs['Value'])
        m2 = N.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; L.new(mr.outputs['Result'], m2.inputs[0]); L.new(vr.outputs['Result'], m2.inputs[1]); L.new(m2.outputs['Value'], mul.inputs[0])
    else: L.new(mr.outputs['Result'], mul.inputs[0])
    L.new(mul.outputs['Value'], em.inputs['Strength']); L.new(em.outputs['Emission'], out.inputs['Surface'])
    return m

def matte(name, color, rough=0.9, **more): return material(name, color, rough, 0.0, **more)

def cloth(name, color):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; N = t.nodes; L = t.links; b = N['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = 0.92
    try: b.inputs['Sheen Weight'].default_value = 0.6; b.inputs['Sheen Roughness'].default_value = 0.4
    except Exception: pass
    tc = N.new('ShaderNodeTexCoord'); w1 = N.new('ShaderNodeTexWave'); w1.wave_type = 'BANDS'; w1.bands_direction = 'X'; w1.wave_profile = 'SIN'
    w1.inputs['Scale'].default_value = 0.5; w1.inputs['Distortion'].default_value = 1.6; w1.inputs['Detail'].default_value = 1.0; w1.inputs['Detail Scale'].default_value = 1.4
    w2 = N.new('ShaderNodeTexWave'); w2.wave_type = 'BANDS'; w2.bands_direction = 'X'; w2.inputs['Scale'].default_value = 5.0; w2.inputs['Distortion'].default_value = 4.0; w2.inputs['Detail'].default_value = 2.0
    ad = N.new('ShaderNodeMath'); ad.operation = 'ADD'
    bump = N.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.55; bump.inputs['Distance'].default_value = 0.25
    L.new(tc.outputs['Object'], w1.inputs['Vector']); L.new(tc.outputs['Object'], w2.inputs['Vector'])
    mu = N.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = 0.08; L.new(w2.outputs['Fac'], mu.inputs[0])
    L.new(w1.outputs['Fac'], ad.inputs[0]); L.new(mu.outputs['Value'], ad.inputs[1]); L.new(ad.outputs['Value'], bump.inputs['Height']); L.new(bump.outputs['Normal'], b.inputs['Normal'])
    return m

def floor_mat():
    m = bpy.data.materials.new('Floor'); m.use_nodes = True; t = m.node_tree; N = t.nodes; L = t.links; b = N['Principled BSDF']
    g = N.new('ShaderNodeNewGeometry'); ln = N.new('ShaderNodeVectorMath'); ln.operation = 'LENGTH'; L.new(g.outputs['Position'], ln.inputs[0])
    dv = N.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; dv.inputs[1].default_value = 15.0; L.new(ln.outputs['Value'], dv.inputs[0])
    cr = N.new('ShaderNodeValToRGB'); e = cr.color_ramp.elements; e[0].position = 0.08; e[0].color = (0.66, 0.675, 0.7, 1); e[1].position = 0.55; e[1].color = (0.01, 0.011, 0.013, 1)
    L.new(dv.outputs['Value'], cr.inputs['Fac']); L.new(cr.outputs['Color'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.5
    try: b.inputs['Coat Weight'].default_value = 0.25; b.inputs['Coat Roughness'].default_value = 0.2
    except Exception: pass
    return m

# ------------------------------------------------------------------ geometry
def face(o, pos, spin=0.0):
    o.rotation_mode = 'QUATERNION'; q = aim((0, 0, 0), pos); o.rotation_quaternion = q @ Quaternion((0, 0, 1), math.radians(spin)); return o

def panel(name, w, h, lon, el, d, mat, spin=0.0, dx=0.0, dy=0.0, lift=0.0):
    pos = sph(lon, el, d)
    bpy.ops.mesh.primitive_plane_add(size=1, location=pos); o = bpy.context.object; o.name = name; o.scale = (w, h, 1)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    face(o, pos, spin)
    o.location = pos + o.rotation_quaternion @ Vector((dx, dy, lift))
    o.data.materials.append(mat); return o

def ring(name, r0, r1, lon, el, d, mat, n=160):
    pos = sph(lon, el, d); vs = []; fs = []
    for i in range(n):
        a = 2 * math.pi * i / n; vs += [(r0 * math.cos(a), r0 * math.sin(a), 0), (r1 * math.cos(a), r1 * math.sin(a), 0)]
    for i in range(n):
        j = (i + 1) % n; fs.append((2 * i, 2 * i + 1, 2 * j + 1, 2 * j))
    me = bpy.data.meshes.new(name); me.from_pydata(vs, [], fs); me.validate(); me.update()
    o = link(bpy.data.objects.new(name, me)); o.location = pos; face(o, pos); o.data.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    return o

def rod(a, b, r, mat):
    a, b = Vector(a), Vector(b); bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=(b - a).length, location=(a + b) / 2, vertices=12); o = bpy.context.object
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = (b - a).to_track_quat('Z', 'Y'); o.data.materials.append(mat); return o

BLACK = matte('Black', (0.006, 0.006, 0.007), 0.85); STEEL = matte('Stand', (0.02, 0.02, 0.022), 0.5)
room = box((34, 34, 10.5), (0, 0, FLOOR + 5.25), bevel=0, mat=matte('Wall', (0.05, 0.053, 0.062), 0.92), name='Room')
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, FLOOR + 0.004)); fl = bpy.context.object; fl.scale = (34, 34, 1); fl.data.materials.append(floor_mat()); fl.name = 'Floor'

# the lamps -- each belongs to one rig (0 softboxes, 1 strips, 2 ring)
rigs = {0: [], 1: [], 2: []}
def add(rig, o): rigs[rig] += [o] if not isinstance(o, list) else o; return o
CORE = (1.0, 0.985, 0.955)                                                       # warm white lamps
# rig 0: two big softboxes and one long strip, the key at the top left
add(0, panel('BoxKey', 6.0, 4.0, -40, 54, 5.2, lamp_mat('Key', CORE, 1.9, 0.13), spin=-18))
add(0, panel('FlagKey', 0.8, 3.0, -21, 57, 4.6, BLACK, spin=-14))
add(0, panel('BoxFill', 4.4, 4.4, 66, 58, 5.0, lamp_mat('Fill', CORE, 1.5, 0.16), spin=24))
add(0, panel('FlagFill', 0.5, 2.6, 52, 64, 4.5, BLACK, spin=30))
add(0, panel('StripLong', 0.5, 5.6, 14, 60, 4.6, lamp_mat('StripA', (1, 1, 1), 2.6, 0.1), spin=-32))
# rig 1: five strips side by side, each one a bright line down the middle
for i, (lo, sp) in enumerate([(-62, -12), (-26, -8), (10, -4), (46, 0), (84, 4)]):
    add(1, panel(f'Strip{i}', 0.6, 5.4, lo, 48 + (i % 2) * 7, 4.7, lamp_mat(f'S{i}', CORE if i != 3 else (1, .92, .8), 2.3, 0.1), spin=sp))
# rig 2: a ring light hanging above, hot on the near side, and one small softbox
add(2, ring('Ring', 1.15, 1.75, -25, 50, 4.6, lamp_mat('RingM', CORE, 2.4, 0.5, ease='LINEAR')))
add(2, panel('BoxSmall', 1.8, 1.8, 98, 46, 5.4, lamp_mat('Small', CORE, 1.5, 0.2), spin=10))

# in every rig: a window wall to the back left, one orange cloth wall to the right, black flags, small light stands
panel('Scrim', 20, 7.5, -32, 14, 11.0, lamp_mat('Scrim', (0.95, 0.97, 1.0), 0.8, 0.0))   # a soft pale wall on the key side: what the rim of a block catches at the top left
WIN = (0.86, 0.93, 1.0)
panel('WindowWall', 14, 7.0, -92, 20, 11.5, matte('WindowWall', (0.02, 0.021, 0.025), 0.9))
for i, dx in enumerate((-4.2, -1.4, 1.4, 4.2)):
    panel(f'Pane{i}', 2.5, 4.4, -92, 20, 11.5, lamp_mat(f'Win{i}', WIN, 1.55, 0.55, vertical=(0.45, 1.0)), dx=dx, dy=0.2, lift=0.03)
cw = panel('ClothWall', 12, 10.5, 92, 14, 8.6, cloth('OrangeCloth', hexc('#ff6a13')), spin=0); cw.visible_diffuse = False; cw.visible_glossy = False   # seen by the camera, but it throws no orange on the walls and the floor
panel('FlagA', 1.5, 3.6, 4, 34, 4.2, BLACK, spin=6); panel('FlagB', 1.1, 3.2, -118, 28, 5.0, BLACK, spin=-8); panel('FlagC', 2.0, 3.4, 162, 20, 6.0, BLACK)
for lon, d in ((-8, 6.2), (126, 5.6), (-146, 6.6), (60, 7.2)):
    p = sph(lon, 0, d); p.z = FLOOR
    for k in range(3):
        a = k * 2.094 + lon; rod((p.x + .5 * math.cos(a), p.y + .5 * math.sin(a), FLOOR), (p.x, p.y, FLOOR + 1.1), 0.018, STEEL)
    rod((p.x, p.y, FLOOR), (p.x, p.y, FLOOR + 2.7), 0.026, STEEL)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(p.x, p.y, FLOOR + 2.8)); hd = bpy.context.object; hd.scale = (0.36, 0.2, 0.26); hd.data.materials.append(BLACK)

# lamps that only light the room and are never seen: they wash the orange cloth and lift the walls and the floor
def hidden(at, look, size, watts, color=(1, 1, 1), spread=180):
    o = area(at, look, size, watts, color); o.visible_camera = False; o.data.spread = math.radians(spread); return o
hidden(sph(58, 42, 4.4), sph(92, 22, 8.6), 4.5, 290, (1, .95, .9), 100)
hidden((1.5, -3.0, 5.0), (0, 0, FLOOR), 10.0, 160, (.9, .95, 1))

def show(rig):
    for k, lst in rigs.items():
        for o in lst: o.hide_render = k != rig; o.hide_viewport = k != rig

NAMES = {0: 'softboxes', 1: 'strips', 2: 'ring'}
for rig in ((0, 1, 2)):
    show(rig); save(os.path.join(OUT, f'{NAMES[rig]}.png'))
