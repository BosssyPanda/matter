# Hardware seen from straight above, transparent background, own shadow kept (shadow catcher).
# node scripts/blend.mjs studio/finishes/hardware.py <item...> [quick]    items: bolt bolt-hole slider-cap dial switch-off switch-on straightedge clamp
import sys, os, math, subprocess; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import numpy as np, bmesh
OUT = os.path.join(ROOT, '.cache/studio/hardware'); WEB = os.path.join(ROOT, 'public/assets/hardware'); os.makedirs(OUT, exist_ok=True); os.makedirs(WEB, exist_ok=True)
PX = 50.0  # pixels per unit
def scene(w=512, h=512, ortho=None, catcher=True, samples=96):
    s = fresh(w, h, samples=samples, transparent=True); sky(hexc('#BFD4E6'), .45); sun(34, 135, 4.5, .6, hexc('#FFF1DC'))
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.cycles.sample_clamp_indirect = 8
    camera((0, 0, 30), (0, 0, 0), ortho=ortho or w / PX)
    if catcher:
        bpy.ops.mesh.primitive_plane_add(size=200); p = bpy.context.object; p.is_shadow_catcher = True; p.name = 'Catcher'
    return s
def steel(name='Steel', rough=.34, tint='#C4C8CB', bump=.04):
    m = material(name, hexc(tint), rough, .78); t = m.node_tree; n = t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = 900; n.inputs['Detail'].default_value = 3
    bm = t.nodes.new('ShaderNodeBump'); bm.inputs['Strength'].default_value = bump; bm.inputs['Distance'].default_value = .01
    t.links.new(n.outputs['Fac'], bm.inputs['Height']); t.links.new(bm.outputs['Normal'], t.nodes['Principled BSDF'].inputs['Normal']); return m
def enamel(): return material('Red enamel', hexc('#DE2A17'), .2, coat=1.0, coat_rough=.04)
def rubber(): return material('Rubber', hexc('#141516'), .82)
def black(): return material('Dark', hexc('#060707'), .9)
def cut(o, cutter, name='Cut'):
    mod = o.modifiers.new(name, 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cutter; mod.solver = 'EXACT'; cutter.hide_render = True; cutter.display_type = 'WIRE'
    bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier=name); bpy.data.objects.remove(cutter, do_unlink=True)
def cyl(r, h, at, verts=64, rot=0, mat=None):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=verts, location=at, rotation=(0, 0, math.radians(rot))); o = bpy.context.object
    if mat: o.data.materials.append(mat)
    return o
def smooth(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.shade_smooth()
SHIFT = (-.35, .35)
def bolt():
    s = scene(); st = steel('Bolt', .3)
    h = lathe([(0, 0), (2.25, 0), (2.25, 1.1), (2.08, 1.4), (0, 1.4)], (SHIFT[0], SHIFT[1], 0), st, 96)
    bpy.context.view_layer.objects.active = h; bpy.ops.object.modifier_apply(modifier='Weld')
    k = cyl(1.05, 1.2, (SHIFT[0], SHIFT[1], 1.4), 6, 0); k.rotation_euler[2] = math.radians(0); cut(h, k)
    return s
def bolt_hole():
    s = scene(); st = steel('Boss', .36); prof = [(0, .06), (1.25, .06)]; z = .06; pitch = .3
    while z < 1.0: prof += [(1.72, z + pitch * .5), (1.3, z + pitch)]; z += pitch
    prof += [(1.3, 1.35), (1.62, 1.4), (2.95, 1.4), (3.15, 1.25), (3.15, 0)]
    o = lathe(prof, (SHIFT[0], SHIFT[1], 0), st, 128, smooth=False); o.data.materials.clear(); o.data.materials.append(st)
    th = steel('Thread', .42, '#8E9296'); o.data.materials.append(th); o.data.materials.append(black())
    for p in o.data.polygons:
        r = math.hypot(p.center.x, p.center.y)
        if r < 1.8 and p.center.z < 1.3: p.material_index = 2 if p.center.z < .1 and r < 1.3 else 1
    return s
def slider_cap():
    s = scene(); st = steel('Cap', .3, '#B8BDC1'); o = box((5.0, 2.8, 1.15), (SHIFT[0], SHIFT[1], .575), .14, st)
    g = box((.28, 3.2, .8), (SHIFT[0], SHIFT[1], 1.15), 0, None); cut(o, g)
    for dx in (-1.35, 1.35):
        t = box((.12, 3.2, .5), (SHIFT[0] + dx, SHIFT[1], 1.15), 0, None); cut(o, t)
    return s
def dial(shadow_only=False):
    s = scene(catcher=shadow_only); R = 3.6; H = 1.7; pts = []; n = 72 * 8
    for i in range(n):
        a = 2 * math.pi * i / n; tri = abs(((a * 72 / (2 * math.pi)) % 1) * 2 - 1); r = R * (1 - .035 * tri); pts.append((r * math.cos(a), r * math.sin(a)))
    vs = [(x, y, 0) for x, y in pts] + [(x, y, H) for x, y in pts]; fs = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    me = bpy.data.meshes.new('Dial'); me.from_pydata(vs, [], fs); me.update(); o = bpy.data.objects.new('Dial', me); bpy.context.collection.objects.link(o); o.location = (SHIFT[0], SHIFT[1], 0)
    st = steel('Dial', .28, '#B6BBBF', .03); me.materials.append(st); t = st.node_tree
    w = t.nodes.new('ShaderNodeTexWave'); w.wave_type = 'RINGS'; w.inputs['Scale'].default_value = 9; w.inputs['Distortion'].default_value = 0; w.rings_direction = 'Z'; co = t.nodes.new('ShaderNodeTexCoord'); t.links.new(co.outputs['Object'], w.inputs['Vector'])
    bm = t.nodes['Bump'] if 'Bump' in t.nodes else None
    t2 = t.nodes.new('ShaderNodeBump'); t2.inputs['Strength'].default_value = .9; t2.inputs['Distance'].default_value = .02; t.links.new(w.outputs['Fac'], t2.inputs['Height'])
    if bm: t.links.new(t2.outputs['Normal'], bm.inputs['Normal'])
    mod = o.modifiers.new('Bevel', 'BEVEL'); mod.width = .09; mod.segments = 3; mod.limit_method = 'ANGLE'; mod.angle_limit = math.radians(60)
    mk = box((.34, 1.5, .03), (SHIFT[0], SHIFT[1] + 2.45, H + .005), .008, enamel(), 'Index')
    if shadow_only: o.visible_camera = False; mk.visible_camera = False
    return s
def switch(on):
    s = scene(); rb = rubber(); en = enamel(); bez = box((4.2, 6.4, .9), (SHIFT[0], SHIFT[1], .45), .22, rb, 'Bezel')
    c = box((3.3, 5.5, 1.0), (SHIFT[0], SHIFT[1], .9), .0, None); cut(bez, c)
    pivot = bpy.data.objects.new('Pivot', None); bpy.context.collection.objects.link(pivot); pivot.location = (SHIFT[0], SHIFT[1], .5)
    pad = box((3.0, 5.2, 1.0), (0, 0, 0), .3, rb, 'Paddle'); pad.parent = pivot; strip = box((2.2, .75, .12), (0, 2.1, .5), .04, en, 'Strip'); strip.parent = pivot
    ridge = [box((2.2, .14, .1), (0, -.6 - i * .45, .5), .03, rb, 'Grip') for i in range(4)]
    for g in ridge: g.parent = pivot
    pivot.rotation_euler[0] = math.radians(15 if on else -15); return s
def clamp():
    s = scene(); st = steel('Clamp', .38, '#A9AEB2'); W, Hh, T = 5.6, 8.4, 1.5; ox, oy = SHIFT[0] - W / 2 + .6, SHIFT[1] - Hh / 2
    pts = [(0, 0), (W, 0), (W, T), (T, T), (T, Hh - T), (W, Hh - T), (W, Hh), (0, Hh)]
    me = bpy.data.meshes.new('C'); vs = [(x + ox, y + oy, 0) for x, y in pts] + [(x + ox, y + oy, 1.3) for x, y in pts]; n = len(pts)
    fs = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n))[::-1], tuple(range(n, 2 * n))]
    me.from_pydata(vs, [], fs); me.update(); o = bpy.data.objects.new('C', me); bpy.context.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT')
    o.data.materials.append(st); md = o.modifiers.new('Bevel', 'BEVEL'); md.width = .16; md.segments = 3; md.limit_method = 'ANGLE'
    sx = ox + W - 1.9
    boss = box((2.0, 2.6, 1.7), (sx, oy + T / 2, .85), .2, st, 'Boss')  # on the lower jaw, thicker
    rod = cyl(.38, 6.6, (sx, oy + 1.6 + 1.3, 1.0), 48, 0, steel('Screw', .3)); rod.rotation_euler[0] = math.radians(90)
    for i in range(14):  # thread rings along the rod
        r = cyl(.43, .07, (sx, oy + 2.0 + i * .26, 1.0), 40, 0, st); r.rotation_euler[0] = math.radians(90)
    foot = cyl(.85, .25, (sx, oy + T + 1.55, 1.0), 48, 0, st); foot.rotation_euler[0] = math.radians(90)
    handle = cyl(.2, 3.8, (sx, oy - .8, 1.0), 32, 0, steel('Handle', .3)); handle.rotation_euler[1] = math.radians(90)
    for e in (-1.9, 1.9): cyl(.32, .5, (sx + e, oy - .8, 1.0), 32, 0, st).rotation_euler.__setitem__(1, math.radians(90))
    return s
def straightedge():
    w, h = 2400, 180; s = scene(w, h, ortho=w / PX); bw, bh = 2352, 140; x0, y0 = 24, 8
    cx = (x0 + bw / 2 - w / 2) / PX; cy = -((y0 + bh / 2) - h / 2) / PX
    st = steel('Edge', .3, '#BBC0C4', .02); o = box((bw / PX, bh / PX, .3), (cx, cy, .15), .04, st, 'Edge')
    tex = np.ones((bh, bw), np.float32)  # row 0 = bottom of the bar; ticks hang from the top edge
    for i in range(0, bw // 10 + 1):
        x = 10 * i + 5; ln = 46 if i % 10 == 0 else 30 if i % 5 == 0 else 15
        if x < bw: tex[bh - 1 - ln:bh, x] = 0.0
    px = np.ones((bh, bw, 4), np.float32); px[..., :3] = tex[..., None]
    im = bpy.data.images.new('ticks', bw, bh, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.pixels.foreach_set(px.ravel()); im.pack()
    t = st.node_tree; b = t.nodes['Principled BSDF']; ti = t.nodes.new('ShaderNodeTexImage'); ti.image = im; ti.interpolation = 'Linear'; ti.extension = 'EXTEND'
    co = t.nodes.new('ShaderNodeTexCoord'); t.links.new(co.outputs['Generated'], ti.inputs['Vector'])
    mx = t.nodes.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = .75; mx.inputs[2].default_value = .25; t.links.new(ti.outputs['Color'], mx.inputs[0])
    mc = t.nodes.new('ShaderNodeVectorMath'); mc.operation = 'SCALE'; mc.inputs[0].default_value = tuple(hexc('#BBC0C4')); t.links.new(mx.outputs[0], mc.inputs['Scale']); t.links.new(mc.outputs[0], b.inputs['Base Color'])
    bm = t.nodes['Bump']; bm2 = t.nodes.new('ShaderNodeBump'); bm2.inputs['Strength'].default_value = 1.0; bm2.inputs['Distance'].default_value = .02; t.links.new(ti.outputs['Color'], bm2.inputs['Height']); t.links.new(bm.outputs['Normal'], bm2.inputs['Normal']); t.links.new(bm2.outputs['Normal'], b.inputs['Normal'])
    return s
ITEMS = {'bolt': bolt, 'bolt-hole': bolt_hole, 'slider-cap': slider_cap, 'dial': dial, 'switch-off': lambda: switch(False), 'switch-on': lambda: switch(True), 'straightedge': straightedge, 'clamp': clamp}
def finish(name, s, quick_only):
    p = f'{OUT}/{name}.png'
    if quick_only: quick(40, 24)
    s.render.film_transparent = True; save(p)
    if not quick_only:
        subprocess.run(['cwebp', '-quiet', '-q', '90', '-alpha_q', '100', '-m', '6', p, '-o', f'{WEB}/{name}.webp'], check=True); print('MATTER item', name, os.path.getsize(f'{WEB}/{name}.webp') // 1024, 'KB', flush=True)
todo = [a for a in ARGS if a in ITEMS or a == 'dial-shadow'] or list(ITEMS) + ['dial-shadow']
for n in todo:
    if n == 'dial-shadow': finish(n, dial(True), 'quick' in ARGS)
    else: finish(n, ITEMS[n](), 'quick' in ARGS)
