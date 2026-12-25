import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
W, H = 1600, 1200
s = fresh(W, H, samples=160, bounces=14)
s.cycles.sample_clamp_indirect = 10; s.cycles.glossy_bounces = 8; s.cycles.transmission_bounces = 12; s.cycles.transparent_max_bounces = 16
sky((1, 1, 1), 0.12)
area((0.9, 5.2, 4.2), (0, 0.3, 0.6), 6.0, 1900, (1.0, 0.97, 0.92))
paper = tex_mat('Paper', (0.9, 0.9, 0.88), 0.9, bump=0.06, bump_scale=500, color_var=0.08)
cove(80, 9, 4, 40, -40, paper)
def glass(name, col, absorb, dens=6.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); L = n.links
    g = n.nodes.new('ShaderNodeBsdfGlass'); g.inputs['Color'].default_value = (1, 1, 1, 1); g.inputs['Roughness'].default_value = 0.0; g.inputs['IOR'].default_value = 1.5
    t = n.nodes.new('ShaderNodeBsdfTransparent'); t.inputs['Color'].default_value = (*col, 1)
    lp = n.nodes.new('ShaderNodeLightPath'); mx = n.nodes.new('ShaderNodeMixShader'); L.new(lp.outputs['Is Shadow Ray'], mx.inputs['Fac']); L.new(g.outputs[0], mx.inputs[1]); L.new(t.outputs[0], mx.inputs[2])
    out = n.nodes.new('ShaderNodeOutputMaterial'); L.new(mx.outputs[0], out.inputs['Surface'])
    v = n.nodes.new('ShaderNodeVolumeAbsorption'); v.inputs['Color'].default_value = (*absorb, 1); v.inputs['Density'].default_value = dens; L.new(v.outputs[0], out.inputs['Volume'])
    return m
amber = glass('Amber', hexc('#E27A06'), hexc('#c2650a'), 34)
green = glass('Green', hexc('#14803a'), hexc('#1f7a3a'), 40)
cobalt = glass('Cobalt', hexc('#1B45D8'), hexc('#2552e0'), 30)
def bottle(prof_out, thick, at, mat, name, lean=0.0, seed=0, steps=160):
    """Outer profile (r, z) bottom to top; glass is a solid shell by offsetting the inner profile."""
    out = prof_out
    inner = []
    for (r, z) in out[::-1]:
        inner.append((max(r - thick, 0.0), z - thick * 0.9 if z > thick else z))
    # punt: lift the inside of the base
    prof = out + inner[1:]
    o = lathe(prof, at, mat, steps, name)
    rng = np.random.default_rng(seed)
    tx = bpy.data.textures.new(name + 'T', 'CLOUDS'); tx.noise_scale = 0.9; tx.noise_depth = 3
    d = o.modifiers.new('Uneven', 'DISPLACE'); d.texture = tx; d.strength = 0.018; d.mid_level = 0.5; d.direction = 'NORMAL'
    b = o.modifiers.new('Bend', 'SIMPLE_DEFORM'); b.deform_method = 'BEND'; b.angle = math.radians(lean); b.deform_axis = 'Y'
    sd = o.modifiers.new('Smooth', 'SUBSURF'); sd.levels = 0; sd.render_levels = 1
    return o
# amber: squat dark bottle with long neck and lip
am = [(0.0, 0.03), (0.30, 0.0), (0.46, 0.04), (0.5, 0.18), (0.5, 0.9), (0.46, 1.1), (0.34, 1.32), (0.2, 1.52), (0.15, 1.7), (0.14, 2.0), (0.15, 2.04), (0.175, 2.06), (0.18, 2.12), (0.15, 2.15)]
gr = [(0.0, 0.04), (0.25, 0.0), (0.36, 0.04), (0.38, 0.2), (0.34, 0.9), (0.31, 1.25), (0.24, 1.55), (0.15, 1.85), (0.125, 2.1), (0.12, 2.5), (0.125, 2.58), (0.16, 2.62), (0.165, 2.7), (0.13, 2.74)]
cb = [(0.0, 0.05), (0.33, 0.0), (0.58, 0.07), (0.66, 0.35), (0.62, 0.7), (0.5, 0.98), (0.3, 1.16), (0.2, 1.3), (0.17, 1.5), (0.17, 1.7), (0.2, 1.74), (0.2, 1.8), (0.17, 1.82)]
bottle(am, 0.05, (-1.0, 0.1, 0), amber, 'Amber', 1.2, 1)
bottle(gr, 0.04, (0.15, 0.55, 0), green, 'Green', -0.8, 2)
bottle(cb, 0.06, (1.35, -0.15, 0), cobalt, 'Cobalt', 0.9, 3)
camera((0.2, -10.2, 1.9), (0.1, 0.2, 1.3), lens=75)
finish('bottles', W, H, 8.5, 15, 'Three hand blown bottles in amber, bottle green and cobalt glass stand on white paper, lit from behind so they throw coloured shadows towards the camera.', 'Bottles', samples=140, focus=(0.5, 0.45))
