import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
s = fresh(1600, 1000, samples=96); sky(); sun()
g = material('Floor', hexc('#c9ccca'), 0.9); n = g.node_tree; t = n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = 6; t.inputs['Detail'].default_value = 12
r = n.nodes.new('ShaderNodeBump'); r.inputs['Strength'].default_value = 0.12; n.links.new(t.outputs['Fac'], r.inputs['Height']); n.links.new(r.outputs['Normal'], n.nodes['Principled BSDF'].inputs['Normal'])
box((30, 30, .1), (0, 0, -.05), 0, g)
box((1.6, 3.4, 1.0), (-1.8, 0, .5), .04, material('Enamel', hexc('#de2a17'), .18, coat=1.0, coat_rough=.04))
box((1.6, 3.4, 1.0), (0, 0, .5), .03, material('Steel', hexc('#a4a9ad'), .32, 1.0))
box((1.6, 3.4, 1.0), (1.8, 0, .5), .06, material('Rubber', hexc('#141516'), .75))
camera((0, 0, 15), (0, 0, 0), lens=70)
quick(40)
save('.cache/studio/test-block.png')
depth('.cache/studio/test-depth.png', 13.8, 15.1)
