import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
W, H = 2000, 1000
s = fresh(W, H, samples=96)
wn = s.world.node_tree; bg = wn.nodes['Background']
tcw = wn.nodes.new('ShaderNodeTexCoord'); sp = wn.nodes.new('ShaderNodeSeparateXYZ'); wn.links.new(tcw.outputs['Generated'], sp.inputs[0])
mr = wn.nodes.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.0; mr.inputs['From Max'].default_value = 0.7; wn.links.new(sp.outputs['Z'], mr.inputs['Value'])
cr = wn.nodes.new('ShaderNodeValToRGB'); cr.color_ramp.elements[0].color = (*hexc('#f7d9ae'), 1); cr.color_ramp.elements[1].color = (*hexc('#79b0c0'), 1); wn.links.new(mr.outputs['Result'], cr.inputs['Fac'])
wn.links.new(cr.outputs['Color'], bg.inputs['Color']); bg.inputs['Strength'].default_value = 0.8
sun(elevation=7.5, azimuth=64, strength=9.0, softness=0.5, color=(1.0, 0.8, 0.55))
# ochre terrace with big flagstones
fl = tex_mat('Ochre', hexc('#C48A2B'), 0.88, bump=0.25, bump_scale=40, rough_var=0.1, color_var=0.35)
n = fl.node_tree; b = n.nodes['Principled BSDF']; L = n.links
tc = n.nodes.new('ShaderNodeTexCoord'); br = n.nodes.new('ShaderNodeTexBrick'); br.inputs['Scale'].default_value = 0.75; br.inputs['Mortar Size'].default_value = 0.012; br.inputs['Bias'].default_value = 0
br.inputs['Brick Width'].default_value = 1.6; br.inputs['Row Height'].default_value = 0.8
L.new(tc.outputs['Object'], br.inputs['Vector'])
bm = n.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.6; bm.inputs['Distance'].default_value = 0.03
L.new(br.outputs['Fac'], bm.inputs['Height'])
# brick fac: 1 on brick, 0 mortar; multiply colour by it softly
mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 0.45
L.new(br.outputs['Color'], mx.inputs['B']); mx.inputs['A'].default_value = (*hexc('#C48A2B'), 1)
L.new(mx.outputs['Result'], b.inputs['Base Color']); L.new(bm.outputs['Normal'], b.inputs['Normal'])
# terrace slab with an edge at y = 16, sea beyond
box((300, 60, 2), (0, -14, -1), 0.0, fl, 'Terrace')
sea = material('Sea', hexc('#1d6575'), 0.08, coat=0.0); sea.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.0
box((4000, 4000, 1), (0, 1500, -5.5), 0, sea, 'Sea')
# arcade wall
white = tex_mat('Lime', hexc('#f1ece0'), 0.9, bump=0.5, bump_scale=18, rough_var=0.06, color_var=0.25)
n2 = white.node_tree; t2 = n2.nodes.new('ShaderNodeTexNoise'); t2.inputs['Scale'].default_value = 140; t2.inputs['Detail'].default_value = 5
tcn = n2.nodes.new('ShaderNodeTexCoord'); n2.links.new(tcn.outputs['Object'], t2.inputs['Vector'])
bay, nb, pier, H0, Rr = 4.2, 15, 1.0, 4.6, 1.6
LEN = bay * nb; D = 1.7
wall = box((LEN, D, 8.2), (0, 0, 4.1), 0.0, white, 'ArcWall')
cut = bpy.data.objects.new('Cut', bpy.data.meshes.new('Cut')); bpy.context.collection.objects.link(cut)
import bmesh
bm_ = bmesh.new()
for k in range(nb):
    cx = -LEN / 2 + bay * (k + 0.5)
    sw = bay - pier
    # rectangular part
    bmesh.ops.create_cube(bm_, size=1.0, matrix=__import__('mathutils').Matrix.Translation((cx, 0, H0 / 2 - 0.5)) @ __import__('mathutils').Matrix.Diagonal((sw, D * 3, H0 + 1.0, 1)))
    bmesh.ops.create_cone(bm_, cap_ends=True, segments=48, radius1=sw / 2, radius2=sw / 2, depth=D * 3, matrix=__import__('mathutils').Matrix.Translation((cx, 0, H0)) @ __import__('mathutils').Matrix.Rotation(math.pi / 2, 4, 'X'))
bm_.to_mesh(cut.data); bm_.free()
mod = wall.modifiers.new('Arches', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cut; mod.solver = 'EXACT'; mod.use_self = True; cut.hide_render = True; cut.hide_viewport = True
# cornice, plinth, roof parapet
box((LEN + 0.6, D + 0.6, 0.35), (0, 0, 6.6), 0.03, white, 'Cornice')
box((LEN + 0.3, D + 0.3, 0.5), (0, 0, 7.9), 0.04, white, 'Parapet')
box((LEN + 0.4, D + 0.4, 0.25), (0, 0, 0.12), 0.03, white, 'Plinth')
# inner back piers: a second row of shorter columns for depth through the arches
for k in range(nb + 1):
    cx = -LEN / 2 + bay * k
    box((0.5, 0.5, 4.4), (cx, 3.2, 2.2), 0.04, white, 'Col')
box((LEN, 0.6, 0.35), (0, 3.2, 4.55), 0.03, white, 'Beam')
camera((20, -20, 1.75), (-6, 2, 2.9), lens=32)
finish('arcade', W, H, 14, 70, 'A long white arcade of round arches stands on an ochre terrace above the sea, with very long evening shadows of the columns striping the ground.', 'Arcade', focus=(0.55, 0.45))
