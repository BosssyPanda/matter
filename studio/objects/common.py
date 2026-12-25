# Shared helpers for the ten MATTER pictures. Own file; kit.py stays untouched.
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from kit import *
import bpy, math, json, subprocess, random
import numpy as np
from mathutils import Vector

PIC = os.path.join(ROOT, 'public/assets/pictures')
CACHE = os.path.join(ROOT, '.cache/studio')

def mode():
    return ARGS[0] if ARGS else 'q'   # q = quick test, f = full render

def tex_mat(name, color, rough=0.5, metal=0.0, bump=0.0, bump_scale=40, rough_var=0.0, color_var=0.0, stretch=(1,1,1), scale_obj=True, **more):
    """Principled material with noise driven roughness, colour drift and bump so nothing is perfectly even."""
    m = material(name, color, rough, metal, **more); n = m.node_tree; L = n.links; b = n.nodes['Principled BSDF']
    tc = n.nodes.new('ShaderNodeTexCoord'); mp = n.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
    L.new(tc.outputs['Object'], mp.inputs['Vector'])
    t = n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = bump_scale; t.inputs['Detail'].default_value = 10; t.inputs['Roughness'].default_value = 0.6
    L.new(mp.outputs['Vector'], t.inputs['Vector'])
    big = n.nodes.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 2.2; big.inputs['Detail'].default_value = 6
    L.new(tc.outputs['Object'], big.inputs['Vector'])
    if bump:
        bp = n.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = 0.02
        L.new(t.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs['Normal'], b.inputs['Normal'])
    if rough_var:
        r = n.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = 0.25; r.inputs['From Max'].default_value = 0.75
        r.inputs['To Min'].default_value = max(0, rough - rough_var); r.inputs['To Max'].default_value = min(1, rough + rough_var)
        L.new(big.outputs['Fac'], r.inputs['Value']); L.new(r.outputs['Result'], b.inputs['Roughness'])
    if color_var:
        mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = color_var
        L.new(big.outputs['Color'], mx.inputs['B']); mx.inputs['A'].default_value = (*color, 1)
        L.new(mx.outputs['Result'], b.inputs['Base Color'])
    return m

def rough_box(size, at, bevel=0.04, mat=None, name='Block', turn=0, tilt=(0, 0), disp=0.0, disp_scale=3.0, level=3):
    """Bevelled box; with disp it is subdivided and displaced so edges and faces wander a little."""
    o = box(size, at, 0, mat, name, turn)
    o.rotation_euler[0] = math.radians(tilt[0]); o.rotation_euler[1] = math.radians(tilt[1])
    for p in o.data.polygons: p.use_smooth = True
    b = o.modifiers.new('Bevel', 'BEVEL'); b.width = bevel; b.segments = 2; b.limit_method = 'ANGLE'
    if disp:
        s = o.modifiers.new('Sub', 'SUBSURF'); s.subdivision_type = 'SIMPLE'; s.levels = level; s.render_levels = level
        tx = bpy.data.textures.new(name + 'T', 'CLOUDS'); tx.noise_scale = 1 / disp_scale * 1.0; tx.noise_depth = 4
        d = o.modifiers.new('Disp', 'DISPLACE'); d.texture = tx; d.strength = disp; d.mid_level = 0.5
    return o

def cove(width=60, back=6, radius=3, height=30, front=-40, mat=None, name='Seamless'):
    """Seamless backdrop: floor from front to back, curving up into a wall. Extruded along x."""
    prof = [(front, 0), (back, 0)]
    for i in range(1, 25):
        a = math.pi / 2 * i / 24
        prof.append((back + radius * math.sin(a), radius - radius * math.cos(a)))
    prof.append((back + radius, height))
    vs, fs = [], []
    for i, (y, z) in enumerate(prof):
        vs += [(-width / 2, y, z), (width / 2, y, z)]
    for i in range(len(prof) - 1): fs.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
    m = bpy.data.meshes.new(name); m.from_pydata(vs, [], fs); m.update()
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
    for p in m.polygons: p.use_smooth = True
    if mat: m.materials.append(mat)
    return o

def tube(points, radius=0.05, mat=None, name='Tube', res=16, bevel_res=8):
    """Smooth tube through points using a Bezier curve with auto handles."""
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = radius; cu.bevel_resolution = bevel_res; cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER'); sp.bezier_points.add(len(points) - 1)
    for p, c in zip(sp.bezier_points, points):
        p.co = c; p.handle_left_type = p.handle_right_type = 'AUTO'
    o = bpy.data.objects.new(name, cu); bpy.context.collection.objects.link(o)
    if mat: cu.materials.append(mat)
    return o

def palette5(path):
    img = bpy.data.images.load(path); img.colorspace_settings.name = 'Non-Color'; w, h = img.size
    a = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[::8, ::8, :3].reshape(-1, 3)
    a = np.clip(a, 0, 1)
    rng = np.random.default_rng(1); c = a[rng.choice(len(a), 5, replace=False)]
    for _ in range(14):
        d = ((a[:, None, :] - c[None]) ** 2).sum(2); k = d.argmin(1)
        for j in range(5):
            if (k == j).any(): c[j] = a[k == j].mean(0)
    cnt = np.bincount(k, minlength=5); order = np.argsort(-cnt); c = c[order]
    # display values: images load linear-ish sRGB-encoded already for PNG, treat as sRGB
    out = ['#%02x%02x%02x' % tuple(int(round(v * 255)) for v in x) for x in c]
    bpy.data.images.remove(img)
    return out

def sh(cmd): subprocess.run(cmd, check=True)

def finish(slug, w, h, near, far, alt, title, focus=(0.5, 0.4), samples=160, quality=84):
    """Quick: one small PNG. Full: render, depth, webp x2, depth webp, json. Call after the scene is built."""
    os.makedirs(CACHE, exist_ok=True); os.makedirs(PIC, exist_ok=True)
    if mode() == 'q':
        quick(int(ARGS[1]) if len(ARGS) > 1 else 30); save(f'.cache/studio/{slug}-q.png'); return
    s = bpy.context.scene
    if mode() == 'b':
        s0 = s.cycles.samples; quick(30); save(f'.cache/studio/{slug}-q.png'); s.cycles.samples = s0
    s.cycles.samples = samples; s.render.resolution_percentage = 100
    png = f'{CACHE}/{slug}.png'; save(png)
    dp = f'{CACHE}/{slug}-depth.png'; depth(dp, near, far)
    sh(['cwebp', '-quiet', '-q', str(quality), png, '-o', f'{PIC}/{slug}.webp'])
    long = max(w, h); sw, sh_ = (800, round(800 * h / w)) if w >= h else (round(800 * w / h), 800)
    sh(['cwebp', '-quiet', '-q', '80', '-resize', str(sw), str(sh_), png, '-o', f'{PIC}/{slug}-800.webp'])
    sh(['cwebp', '-quiet', '-q', '80', dp, '-o', f'{PIC}/{slug}-depth.webp'])
    pal = palette5(png)
    json.dump({'slug': slug, 'file': f'/assets/pictures/{slug}.webp', 'small': f'/assets/pictures/{slug}-800.webp', 'depth': f'/assets/pictures/{slug}-depth.webp',
               'width': w, 'height': h, 'alt': alt, 'title': title, 'credit': 'Rendered for MATTER in Blender', 'palette': pal, 'focus': {'x': focus[0], 'y': focus[1]}},
              open(f'{PIC}/{slug}.json', 'w'), indent=2)
    print('MATTER done', slug, os.path.getsize(f'{PIC}/{slug}.webp') // 1024, 'KB')
