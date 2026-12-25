import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
W, H = 1200, 1600
s = fresh(W, H, samples=96)
sky(hexc('#e8c78a'), 0.10)
sun(elevation=9.5, azimuth=192, strength=7.5, softness=0.45, color=(1.0, 0.88, 0.72))
# backdrop
paper = tex_mat('Mustard', hexc('#E0A526'), 0.92, bump=0.15, bump_scale=300, rough_var=0.05, color_var=0.25)
cove(60, 7, 4, 30, -40, paper)
# materials
basalt = tex_mat('Basalt', hexc('#1b1b1d'), 0.78, bump=0.9, bump_scale=60, rough_var=0.18, color_var=0.5)
red = tex_mat('RedEnamel', hexc('#DE2A17'), 0.2, bump=0.05, bump_scale=18, rough_var=0.08, color_var=0.2, coat=1.0, coat_rough=0.05)
steel = tex_mat('Steel', hexc('#d2d6d9'), 0.34, 1.0, bump=0.12, bump_scale=60, rough_var=0.1, stretch=(1, 90, 1))
granite = tex_mat('Granite', hexc('#e2dccd'), 0.55, bump=0.35, bump_scale=140, rough_var=0.15, color_var=0.35)
tn = granite.node_tree; vt = tn.nodes.new('ShaderNodeTexVoronoi'); vt.inputs['Scale'].default_value = 55; vt.feature = 'F1'
tc = tn.nodes.new('ShaderNodeTexCoord'); tn.links.new(tc.outputs['Object'], vt.inputs['Vector'])
cr = tn.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].position = 0.1; cr.color_ramp.elements[1].position = 0.2
cr.color_ramp.elements[0].color = (0.06, 0.05, 0.05, 1); cr.color_ramp.elements[1].color = (0.86, 0.82, 0.74, 1)
tn.links.new(vt.outputs['Distance'], cr.inputs['Fac'])
for l in list(tn.links):
    if l.to_socket.name == 'Base Color': tn.links.remove(l)
tn.links.new(cr.outputs['Color'], tn.nodes['Principled BSDF'].inputs['Base Color'])
cobalt = tex_mat('Cobalt', hexc('#1437C8'), 0.22, bump=0.05, bump_scale=14, rough_var=0.08, color_var=0.15, coat=1.0, coat_rough=0.06)
# the stack, bottom up
z = 0
def put(size, at_xy, yaw, mat, name, disp=0.0, tilt=(0, 0)):
    global z
    o = rough_box(size, (at_xy[0], at_xy[1], z + size[2] / 2), 0.05, mat, name, yaw, tilt, disp, 3.0)
    z += size[2] - 0.004
    return o
put((2.7, 1.9, 0.95), (0.0, 0.0), 7, basalt, 'Basalt', disp=0.07)
put((1.55, 1.55, 1.15), (0.55, -0.08), -13, red, 'Red')
put((2.5, 1.05, 0.52), (-0.25, 0.05), 24, steel, 'Steel')
put((1.35, 1.35, 0.95), (0.8, -0.05), -6, granite, 'Granite')
put((0.95, 0.95, 0.85), (1.35, 0.0), 31, cobalt, 'Cobalt')
area((-7, -9, 3.5), (0.3, 0, 2.5), 5, 260, (1, 0.9, 0.78))
camera((2.6, -15, 2.45), (0.45, 0, 2.45), lens=85)
finish('raw-stack', W, H, 12.5, 24, 'Five heavy blocks of basalt, red enamel, steel, granite and cobalt enamel stacked off axis on a mustard backdrop, with a long shadow thrown to the right.', 'Raw stack', focus=(0.5, 0.45))
