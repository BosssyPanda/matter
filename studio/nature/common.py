# Shared helpers for the nature and surface pictures. Not part of kit.py.
import sys, os, json, math
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import numpy as np
MODE = ARGS[0] if ARGS else 'quick'
SCALE = int(ARGS[1]) if len(ARGS) > 1 else 30
PIC = os.path.join(ROOT, 'public/assets/pictures')
CACHE = os.path.join(ROOT, '.cache/studio/nature')

def mesh_obj(name, verts, faces, mat=None, smooth=True):
    """verts (N,3) numpy, faces list of tuples or (M,4) numpy."""
    m = bpy.data.meshes.new(name)
    m.from_pydata(np.asarray(verts, dtype=np.float32).tolist(), [], faces.tolist() if hasattr(faces, 'tolist') else faces)
    m.update(); m.validate()
    for p in m.polygons: p.use_smooth = smooth
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o)
    if mat: m.materials.append(mat)
    return o

def grid_faces(nu, nv, count=1):
    """Quads for `count` stacked grids of nu x nv points (row-major u then v)."""
    f = []
    for k in range(count):
        o = k * nu * nv
        for i in range(nu - 1):
            for j in range(nv - 1):
                a = o + i * nv + j
                f.append((a, a + 1, a + nv + 1, a + nv))
    return f

def grid_faces_np(nu, nv, count):
    i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv - 1), indexing='ij')
    a = (i * nv + j).ravel()
    base = np.stack([a, a + 1, a + nv + 1, a + nv], 1)
    offs = (np.arange(count) * nu * nv)[:, None, None]
    return (base[None] + offs).reshape(-1, 4)

def rect_area(at, look, w, h, watts, color=(1, 1, 1)):
    l = bpy.data.lights.new('Rect', 'AREA'); l.shape = 'RECTANGLE'; l.size = w; l.size_y = h; l.energy = watts; l.color = color
    o = bpy.data.objects.new('Rect', l); bpy.context.collection.objects.link(o)
    o.location = at; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim(at, look)
    return o

def set_world(color, strength):
    sky(color, strength)

def vcol(mesh, name, arr):
    """Per-vertex colour attribute from (N,3) or (N,4) numpy array in linear light."""
    a = mesh.color_attributes.new(name, 'FLOAT_COLOR', 'POINT')
    n = len(arr)
    rgba = np.ones((n, 4), dtype=np.float32); rgba[:, :arr.shape[1]] = arr
    a.data.foreach_set('color', rgba.ravel())

def uvmap(mesh, name, uv):
    """Per-vertex uv (N,2) copied to loops."""
    layer = mesh.uv_layers.new(name=name)
    idx = np.empty(len(mesh.loops), dtype=np.int32); mesh.loops.foreach_get('vertex_index', idx)
    layer.data.foreach_set('uv', np.asarray(uv, dtype=np.float32)[idx].ravel())

def palette_of(png, k=5):
    img = bpy.data.images.load(png); w, h = img.size
    px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)[:, :, :3]
    px = np.clip(px, 0, 1)
    sub = px[::max(1, h // 200), ::max(1, w // 200)].reshape(-1, 3)
    q = (sub * 7.999).astype(int); key = q[:, 0] * 64 + q[:, 1] * 8 + q[:, 2]
    keys, counts = np.unique(key, return_counts=True)
    order = np.argsort(-counts); chosen = []
    for o in order:
        mean = sub[key == keys[o]].mean(0)
        if all(np.linalg.norm(mean - c) > 0.16 for c in chosen): chosen.append(mean)
        if len(chosen) == k: break
    while len(chosen) < k: chosen.append(chosen[-1])
    bpy.data.images.remove(img)
    return ['#%02x%02x%02x' % tuple(int(round(v * 255)) for v in c) for c in chosen]

def go(slug, near, far, alt, title, focus=(0.5, 0.4), samples=192):
    """quick: small test png. full: final png, depth png, json (webp made in the shell)."""
    s = bpy.context.scene
    os.makedirs(CACHE, exist_ok=True)
    if MODE == 'depth':
        depth(os.path.join(CACHE, slug + '-depth.png'), near, far); return
    if MODE == 'quick':
        quick(SCALE, 24); save(os.path.join(CACHE, slug + '-q.png'))
    else:
        s.cycles.samples = samples
        png = os.path.join(CACHE, slug + '.png'); save(png)
        depth(os.path.join(CACHE, slug + '-depth.png'), near, far)
        pal = palette_of(png)
        info = {"slug": slug, "file": f"/assets/pictures/{slug}.webp", "small": f"/assets/pictures/{slug}-800.webp", "depth": f"/assets/pictures/{slug}-depth.webp",
                "width": s.render.resolution_x, "height": s.render.resolution_y, "alt": alt, "title": title, "credit": "Rendered for MATTER in Blender", "palette": pal, "focus": {"x": focus[0], "y": focus[1]}}
        os.makedirs(PIC, exist_ok=True)
        json.dump(info, open(os.path.join(PIC, slug + '.json'), 'w'), indent=2)
        print('MATTER json', slug, pal)

def world_split(cam_hex, cam_strength, amb_hex, amb_strength):
    """Camera sees one colour, everything else is lit by another."""
    s = bpy.context.scene; t = s.world.node_tree; n = t.nodes; n.clear()
    lp = n.new('ShaderNodeLightPath'); a = n.new('ShaderNodeBackground'); b = n.new('ShaderNodeBackground'); mx = n.new('ShaderNodeMixShader'); o = n.new('ShaderNodeOutputWorld')
    a.inputs[0].default_value = (*hexc(cam_hex), 1); a.inputs[1].default_value = cam_strength
    b.inputs[0].default_value = (*hexc(amb_hex), 1); b.inputs[1].default_value = amb_strength
    t.links.new(lp.outputs['Is Camera Ray'], mx.inputs[0]); t.links.new(b.outputs[0], mx.inputs[1]); t.links.new(a.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0])
