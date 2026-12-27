# Focus pull: a row of six turned figures on black lacquer, one of them red, strings of small warm bulbs far behind. Everything sharp; the lens part makes the blur itself.
# node scripts/blend.mjs studio/parts/focus-pull.py <out folder> [quick]
# Units: cm. The camera stands level at the height of the heads, so that all heads lie on one line. x right, y away, z up.
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
from mathutils import Vector
OUT = ARGS[0]; QUICK = 'quick' in ARGS
W, H, LENS, EYE = 2600, 1000, 62.0, 10.2
WIDE = 36.0 / LENS                                     # width of the picture per distance
s = fresh(W, H, samples=(20 if QUICK else 120), bounces=6)
s.cycles.device = 'CPU'
s.view_settings.look = 'AgX - Medium High Contrast'
sky(hexc('#0b1f27'), 0.55)

def smooth(points, n=9):
    """A soft line through the points (Catmull-Rom)."""
    p = [points[0]] + list(points) + [points[-1]]; out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1], p[i], p[i + 1], p[i + 2]
        for k in range(n):
            t = k / n; out.append(tuple(0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3) for j in (0, 1)))
    out.append(tuple(points[-1])); return [(max(r, 0.0), z) for r, z in out]
def turned(*parts):
    line = []
    for q in parts: line += smooth(q) if len(q) > 2 else list(q)
    return line
FOOT = [[(0, 0), (2.30, 0)], [(2.30, 0), (2.42, .10), (2.42, .52), (2.32, .66)], [(2.12, .70), (2.27, .98), (2.10, 1.28)]]
COLLAR = [[(.80, 6.02), (1.30, 6.12), (1.36, 6.30), (1.02, 6.44)], [(.96, 6.48), (1.13, 6.60), (1.14, 6.74), (.86, 6.86)]]
STEM = [(1.94, 1.34), (1.42, 1.95), (1.00, 3.0), (.82, 4.6), (.78, 5.98)]
QUEEN = turned(*FOOT, STEM, *COLLAR, [(.80, 6.9), (.80, 7.4), (.98, 8.2), (1.42, 9.05), (1.50, 9.18)], [(1.44, 9.27), (1.16, 9.22), (.96, 9.34), (.60, 9.62), (.34, 9.72)], [(.29, 9.75), (.40, 9.93), (.42, 10.10), (.30, 10.32), (0, 10.42)])
KING = turned(*FOOT, STEM, *COLLAR, [(.82, 6.9), (.86, 7.5), (1.06, 8.4), (1.30, 9.2), (1.32, 9.34)], [(1.26, 9.42), (1.02, 9.62), (.62, 9.84), (.30, 9.92)], [(.24, 9.95), (.20, 10.3), (.34, 10.62), (.34, 10.76), (.18, 10.98), (0, 11.04)])
BISHOP = turned(*FOOT, STEM, *COLLAR, [(.66, 6.9), (.94, 7.35), (1.10, 7.95), (.98, 8.6), (.62, 9.2), (.30, 9.52)], [(.24, 9.55), (.31, 9.72), (.30, 9.86), (0, 10.04)])
ROOK = turned([(0, 0), (2.36, 0)], [(2.36, 0), (2.48, .10), (2.48, .56), (2.36, .70)], [(2.16, .74), (2.32, 1.04), (2.14, 1.36)], [(2.0, 1.42), (1.62, 2.2), (1.38, 3.6), (1.30, 5.6)], [(1.34, 5.66), (1.72, 5.78), (1.74, 5.98), (1.46, 6.10)], [(1.44, 6.14), (1.60, 6.5), (1.84, 6.8), (1.86, 6.92)], [(1.86, 6.95), (1.86, 8.42)], [(1.84, 8.46), (1.40, 8.46)], [(1.38, 8.42), (1.38, 7.55)], [(1.38, 7.55), (0, 7.50)])
PAWN = turned(*FOOT, [(1.94, 1.34), (1.30, 2.1), (.92, 3.4), (.80, 5.0)], [(.82, 5.04), (1.36, 5.14), (1.40, 5.32), (.92, 5.46)], [(.60, 5.5), (1.05, 5.9), (1.22, 6.5), (1.05, 7.12), (.62, 7.55), (0, 7.72)])

ivory = material('Ivory', hexc('#e9dcbf'), 0.30, coat=0.9, coat_rough=0.06, subsurface=0.0)
black = material('Black', (0.0045, 0.0045, 0.005), 0.16, coat=1.0, coat_rough=0.03)
red = material('Red', hexc('#c41208'), 0.22, coat=1.0, coat_rough=0.04)
table = material('Table', (0.004, 0.0042, 0.005), 0.13, coat=0.6, coat_rough=0.05)

def cut(o, boxes):
    for i, (size, at, turn, tilt) in enumerate(boxes):
        b = box(size, at, bevel=0, name='Cut'); b.rotation_euler = (0, math.radians(tilt), math.radians(turn)); b.hide_render = True
        m = o.modifiers.new(f'Cut{i}', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = b; m.solver = 'EXACT'
def put(shape, d, fx, mat, turn=0):
    at = (fx * WIDE * d, d, 0); o = lathe(shape, at, mat, steps=160); o.rotation_euler[2] = math.radians(turn)
    if shape is ROOK: cut(o, [((5, .62, 1.2), (at[0], at[1], 8.45), a + turn, 0) for a in (15, 75, 135)])
    if shape is BISHOP: cut(o, [((2.0, 4, .20), (at[0] + .95, at[1], 8.55), 0, -52)])
    return o
put(BISHOP, 44, -.400, black); put(ROOK, 58, -.222, ivory); put(QUEEN, 77, -.036, red); put(BISHOP, 102, .128, ivory); put(KING, 136, .262, black); put(PAWN, 180, .372, ivory)

bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 120, 0)); t = bpy.context.object; t.scale = (420, 230, 1); t.data.materials.append(table)
# the wall, far away, with one soft pool of petrol light
wall = material('Wall', hexc('#123743'), 0.9); bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 560, 60), rotation=(math.radians(90), 0, 0)); w = bpy.context.object; w.scale = (900, 420, 1); w.data.materials.append(wall)

# strings of bulbs, laid out in the picture (across, up; both from the middle, in widths), each at its own distance
random.seed(11)
def lamp(name, c, k):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); e = n.nodes.new('ShaderNodeEmission'); o = n.nodes.new('ShaderNodeOutputMaterial'); e.inputs[0].default_value = (*c, 1); e.inputs[1].default_value = k; n.links.new(e.outputs[0], o.inputs[0]); return m
warm = [lamp('Warm', (1.0, .44, .10), 5.0), lamp('Amber', (1.0, .30, .04), 4.4), lamp('Pale', (1.0, .58, .22), 6.0), lamp('Rose', (1.0, .12, .05), 5.0)]; wire = material('Wire', (0.01, 0.012, 0.012), 0.6)
UP = -.0575                                             # the picture's middle lies this far under the horizon
def world(fx, fy, d): return Vector((fx * WIDE * d, d, EYE + (fy + UP) * WIDE * d))
for (x0, y0, x1, y1, sag, d0, d1, n) in [(-.60, .160, .16, .190, .150, 270, 330, 17), (-.30, .215, .62, .150, .135, 360, 300, 19), (-.56, .100, .58, .120, .060, 420, 440, 21), (.03, .235, .64, .235, .225, 250, 270, 13)]:
    line = []
    for i in range(n * 4 + 1):
        k = i / (n * 4); line.append(world(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k - sag * 4 * k * (1 - k), d0 + (d1 - d0) * k))
    c = bpy.data.curves.new('Wire', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = .10; sp = c.splines.new('POLY'); sp.points.add(len(line) - 1)
    for p, q in zip(sp.points, line): p.co = (*q, 1)
    o = bpy.data.objects.new('Wire', c); bpy.context.collection.objects.link(o); c.materials.append(wire)
    for i in range(2, n * 4, 4):
        p = line[i] + Vector((0, 0, -.9)); bpy.ops.mesh.primitive_uv_sphere_add(radius=.52 * line[i].y / 300, location=p, segments=24, ring_count=12); b = bpy.context.object; b.scale = (1, 1, 1.25); b.data.materials.append(random.choice(warm[:3] if random.random() < .9 else warm[3:])); bpy.ops.object.shade_smooth()

area((-95, 20, 120), (0, 80, 5), 90, 128000, (1.0, .93, .84)); area((120, 190, 70), (0, 90, 5), 60, 46000, (.55, .80, 1.0)); area((-30, 420, 190), (0, 560, 40), 60, 420000, (.45, .85, 1.0))
c = camera((0, 0, EYE), (0, 100, EYE), lens=LENS); c.data.shift_y = UP; c.data.clip_end = 2000
if QUICK: quick(36, 20)
save(os.path.join(OUT, 'row.png'))

# how near: 1 at 40 cm, falling as 1/distance
m = bpy.data.materials.new('Near'); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); cd = n.nodes.new('ShaderNodeCameraData'); dv = n.nodes.new('ShaderNodeMath'); dv.operation = 'DIVIDE'; dv.inputs[0].default_value = 40; e = n.nodes.new('ShaderNodeEmission'); o = n.nodes.new('ShaderNodeOutputMaterial')
n.links.new(cd.outputs['View Z Depth'], dv.inputs[1]); n.links.new(dv.outputs[0], e.inputs[0]); n.links.new(e.outputs[0], o.inputs[0]); bpy.context.view_layer.material_override = m
s.world.node_tree.nodes['Background'].inputs[1].default_value = 0; s.cycles.samples = 8; s.cycles.use_denoising = False; s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'
save(os.path.join(OUT, 'near.png'))
