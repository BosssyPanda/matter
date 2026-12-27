# Newsstand: the wall of a kiosk in the rain, the steel rail, the spring clip and two enamel plates.
# node scripts/blend.mjs studio/parts/newsstand.py <what...> [quick]
#   what: wall | rail | clip | plate
# Wall: render with `wall`, then run the node step kept at the bottom of this file (gradient, reflection, drops), then cwebp -q 76 -sharp_yuv.
# Wall: a LIGHT MAP, middle grey = paint untouched, laid on the wall colour with hard-light (so any wall colour works, the street light stays white).
# Camera: straight on. 1 unit = 1 design pixel. Lamp: top left. Never the GPU.
import sys, os, math, random, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import numpy as np
from mathutils import Vector

PAR = dict(a.split('=') for a in ARGS if '=' in a)
WHAT = [a for a in ARGS if a != 'quick' and '=' not in a] or ['wall']
QUICK = 'quick' in ARGS
TMP = os.path.join(ROOT, '.cache/studio/newsstand'); os.makedirs(TMP, exist_ok=True)
OUT = os.path.join(ROOT, 'public/assets/parts/newsstand') if not QUICK else os.path.join(TMP, 'quick'); os.makedirs(OUT, exist_ok=True)
PCT = 25 if QUICK else 100
T0 = time.time()
def tick(m): print('MATTER t', m, round(time.time() - T0, 1), flush=True)

# ---------------------------------------------------------------- helpers
def N(t, kind, **kw):
    n = t.nodes.new(kind)
    for k, v in kw.items():
        if k in n.inputs: n.inputs[k].default_value = v
        else: setattr(n, k, v)
    return n
def Lk(t, a, b): t.links.new(a, b)
def MA(t, op, a=None, b=None, clamp=False):
    n = t.nodes.new('ShaderNodeMath'); n.operation = op; n.use_clamp = clamp
    for i, v in enumerate((a, b)):
        if v is None: continue
        if isinstance(v, (int, float)): n.inputs[i].default_value = v
        else: Lk(t, v, n.inputs[i])
    return n.outputs[0]
def ramp(t, fac, stops):
    n = t.nodes.new('ShaderNodeValToRGB'); e = n.color_ramp.elements
    e[0].position = stops[0][0]; e[0].color = (*stops[0][1], 1); e[1].position = stops[-1][0]; e[1].color = (*stops[-1][1], 1)
    for p, c in stops[1:-1]: x = e.new(p); x.color = (*c, 1)
    Lk(t, fac, n.inputs['Fac']); return n.outputs['Color']
def setin(b, name, v):
    for k in ([name] if isinstance(name, str) else name):
        if k in b.inputs:
            b.inputs[k].default_value = v; return
def princ(name, base=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, spec=0.5, coat=0.0, coat_rough=0.05, trans=0.0, ior=1.45):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*base, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    setin(b, ['Specular IOR Level'], spec); setin(b, ['Coat Weight'], coat); setin(b, ['Coat Roughness'], coat_rough); setin(b, ['Transmission Weight'], trans); setin(b, ['IOR'], ior)
    return m
def assign(o, m):
    if o.data.materials: o.data.materials[0] = m
    else: o.data.materials.append(m)
def bevel(o, w=0.5, seg=3):
    b = o.modifiers.new('Bevel', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(30)
def link(o): bpy.context.collection.objects.link(o); return o
def mesh_obj(name, verts, faces, at=(0, 0, 0)):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.validate(); me.update()
    o = bpy.data.objects.new(name, me); link(o); o.location = at; return o
def block(name, size, at, mat, bev=0.4, seg=3, turn=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at); o = bpy.context.object; o.name = name
    o.scale = size; o.rotation_euler[2] = math.radians(turn); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    if bev: bevel(o, bev, seg)
    assign(o, mat); bpy.ops.object.shade_smooth(); return o
def dome(name, r, at, mat, squash=0.55, seg=32):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, segments=seg, ring_count=seg // 2, location=at); o = bpy.context.object; o.name = name
    o.scale = (1, 1, squash); assign(o, mat); bpy.ops.object.shade_smooth(); return o
def disc(name, r, h, at, mat, bev=0.12):
    bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=h, vertices=48, location=at); o = bpy.context.object; o.name = name
    if bev: bevel(o, bev, 2)
    assign(o, mat); bpy.ops.object.shade_smooth(); return o
def slot(at, r, mat, turn):
    return block('Slot', (r * 2.1, r * 0.34, r * 0.5), at, mat, bev=0.05, seg=1, turn=turn)

def scene(w, h, samples, transparent=False):
    s = fresh(w, h, samples, transparent)
    pr = bpy.context.preferences.addons['cycles'].preferences
    pr.compute_device_type = 'NONE'
    for d in pr.devices: d.use = False
    s.cycles.device = 'CPU'
    s.render.threads_mode = 'FIXED'; s.render.threads = int(PAR.get('threads', 5))
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'
    s.cycles.max_bounces = 6; s.cycles.sample_clamp_indirect = 2.5; s.cycles.use_adaptive_sampling = True
    s.render.image_settings.color_mode = 'RGBA' if transparent else 'RGB'
    return s

def env_gradient(strength=1.0, floor=0.06, top=1.35):
    """A studio sky for metal: bright high and to the left, dark low and to the right. One lamp, top left."""
    w = bpy.context.scene.world; t = w.node_tree
    for n in list(t.nodes):
        if n.type != 'OUTPUT_WORLD': t.nodes.remove(n)
    tc = N(t, 'ShaderNodeTexCoord'); sp = N(t, 'ShaderNodeSeparateXYZ'); Lk(t, tc.outputs['Object'], sp.inputs[0])
    f = MA(t, 'ADD', MA(t, 'MULTIPLY', sp.outputs[0], -0.5), MA(t, 'MULTIPLY', sp.outputs[1], 0.78))
    f = MA(t, 'ADD', f, MA(t, 'MULTIPLY', sp.outputs[2], 0.12)); f = MA(t, 'ADD', MA(t, 'MULTIPLY', f, 0.5), 0.5, clamp=True)
    col = ramp(t, f, [(0, (0.012, 0.013, 0.015)), (0.3, (0.07, 0.075, 0.08)), (0.52, (0.30, 0.31, 0.32)), (0.72, (0.72, 0.73, 0.73)), (0.9, (1.0, 0.99, 0.95)), (1, (1, 1, 1))])
    bg = N(t, 'ShaderNodeBackground'); bg.inputs['Strength'].default_value = strength * 1.35; Lk(t, col, bg.inputs['Color'])
    out = [n for n in t.nodes if n.type == 'OUTPUT_WORLD'][0]; Lk(t, bg.outputs[0], out.inputs[0])

def catcher(at, size=(2000, 2000)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=at); o = bpy.context.object; o.scale = (size[0], size[1], 1)
    o.is_shadow_catcher = True; return o

def brushed(mat, along='x', scale=(0.00002, 0.06, 1.0), strength=0.25, dist=0.08):
    t = mat.node_tree; b = t.nodes['Principled BSDF']
    tc = N(t, 'ShaderNodeTexCoord'); mp = N(t, 'ShaderNodeMapping'); mp.inputs['Scale'].default_value = scale; Lk(t, tc.outputs['Object'], mp.inputs[0])
    nz = N(t, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 40; nz.inputs['Detail'].default_value = 3; Lk(t, mp.outputs[0], nz.inputs['Vector'])
    bm = N(t, 'ShaderNodeBump'); bm.inputs['Strength'].default_value = strength; bm.inputs['Distance'].default_value = dist; Lk(t, nz.outputs['Fac'], bm.inputs['Height']); Lk(t, bm.outputs['Normal'], b.inputs['Normal'])
    return nz

def rusty(mat, centre, radius, base=None):
    """Rust bleeding out of a screw: mixes the metal with oxide inside a noisy ring around `centre` (object space)."""
    t = mat.node_tree; b = t.nodes['Principled BSDF']; out = [n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'][0]
    tc = N(t, 'ShaderNodeTexCoord'); vm = N(t, 'ShaderNodeVectorMath'); vm.operation = 'DISTANCE'; vm.inputs[1].default_value = centre; Lk(t, tc.outputs['Object'], vm.inputs[0])
    nz = N(t, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.55; nz.inputs['Detail'].default_value = 5; Lk(t, tc.outputs['Object'], nz.inputs['Vector'])
    d = MA(t, 'DIVIDE', vm.outputs['Value'], radius); d = MA(t, 'SUBTRACT', d, MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', nz.outputs['Fac'], 0.5), 0.9))
    mask = MA(t, 'SUBTRACT', 1.0, MA(t, 'MULTIPLY', d, 1.0), clamp=True)
    mask = MA(t, 'POWER', mask, 1.6)
    rust = N(t, 'ShaderNodeBsdfPrincipled'); rust.inputs['Base Color'].default_value = (0.34, 0.105, 0.035, 1); rust.inputs['Roughness'].default_value = 0.78; rust.inputs['Metallic'].default_value = 0.0
    rc = ramp(t, nz.outputs['Fac'], [(0.3, (0.22, 0.06, 0.02)), (0.6, (0.42, 0.14, 0.04)), (0.85, (0.55, 0.22, 0.07))]); Lk(t, rc, rust.inputs['Base Color'])
    mx = N(t, 'ShaderNodeMixShader'); Lk(t, mask, mx.inputs['Fac']); Lk(t, b.outputs[0], mx.inputs[1]); Lk(t, rust.outputs[0], mx.inputs[2]); Lk(t, mx.outputs[0], out.inputs['Surface'])

def cam(at, look, **kw):
    o = camera(at, look, **kw); o.data.clip_start = 1; o.data.clip_end = 100000; return o

def sun_here(strength=3.2, soft=3.5, elevation=42):
    return sun(elevation=elevation, azimuth=135, strength=strength, softness=soft)

def finish_png(name, w, h, transparent):
    save(os.path.join(OUT, name + '.png'))

# ---------------------------------------------------------------- the wall, as a light map
def wall():
    W, H = 1600, 1000; MS = 1.2
    rw, rh = int(W * MS * PCT / 100), int(H * MS * PCT / 100)
    s = scene(int(W * MS), int(H * MS), int(PAR.get('samples', 72)))
    s.render.resolution_percentage = PCT; s.cycles.sample_clamp_indirect = 8
    rng = random.Random(int(PAR.get('seed', 11)))
    # --- the wet mask: a few rivulets, each ending in a drop, beads along them, scattered drops
    mw, mh = int(W * MS), int(H * MS); m = np.zeros((mh, mw), np.float32)
    def stamp(cx, cy, r, val=1.0):
        r0 = int(r + 3); x0, x1, y0, y1 = max(0, int(cx) - r0), min(mw, int(cx) + r0 + 1), max(0, int(cy) - r0), min(mh, int(cy) + r0 + 1)
        if x1 <= x0 or y1 <= y0: return
        yy, xx = np.ogrid[y0:y1, x0:x1]; d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2); a = np.clip((r + 0.9 - d) / 1.8, 0, 1) * val
        np.maximum(m[y0:y1, x0:x1], a, out=m[y0:y1, x0:x1])
    drops = []
    for i in range(15):
        x0 = rng.uniform(-770, 770); ytop = rng.uniform(430, 620); L = rng.uniform(160, 820); ph = rng.uniform(0, 6.28); amp = rng.uniform(1.5, 7); fq = rng.uniform(0.006, 0.02); dr = rng.uniform(-0.04, 0.04)
        steps = int(L * MS * 1.2); wd = rng.uniform(1.5, 2.6)
        for k in range(steps):
            u = k / steps; y = ytop - u * L; x = x0 + amp * math.sin(u * L * fq + ph) + dr * u * L
            stamp((x + W / 2) * MS, (y + H / 2) * MS, wd * (0.6 + 0.5 * u) * MS * 0.8, 1.0)
        ex, ey = x, y; r = rng.uniform(4.2, 9.0); drops.append((ex, ey - r * 0.4, r)); stamp((ex + W / 2) * MS, (ey + H / 2) * MS, r * MS * 1.15, 1.0)
        for b in range(rng.randint(1, 4)):
            u = rng.uniform(0.15, 0.9); y = ytop - u * L; x = x0 + amp * math.sin(u * L * fq + ph) + dr * u * L
            if -H / 2 < y < H / 2: r = rng.uniform(1.8, 3.4); drops.append((x, y, r)); stamp((x + W / 2) * MS, (y + H / 2) * MS, r * MS * 1.1)
    for i in range(34):
        r = rng.uniform(1.8, 4.2); x = rng.uniform(-W / 2, W / 2); y = rng.uniform(-H / 2, H / 2); drops.append((x, y, r)); stamp((x + W / 2) * MS, (y + H / 2) * MS, r * MS * 1.05, 0.9)
    for i in range(110):
        r = rng.uniform(0.8, 1.7); x = rng.uniform(-W / 2, W / 2); y = rng.uniform(-H / 2, H / 2); drops.append((x, y, r))
    tick('mask')
    rgba = np.zeros((mh, mw, 4), np.float32); rgba[..., 0] = m; rgba[..., 1] = m; rgba[..., 2] = m; rgba[..., 3] = 1
    img = bpy.data.images.new('wet', mw, mh, alpha=False, float_buffer=True); img.pixels.foreach_set(rgba.ravel()); img.colorspace_settings.name = 'Non-Color'; img.pack()
    # --- light: even dim sky (so the paint reads middle grey) and one long street lamp, top left
    w = s.world; t = w.node_tree; bg = t.nodes['Background']; bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = float(PAR.get('sky', 0.8))
    # --- paint
    mat = bpy.data.materials.new('Enamel'); mat.use_nodes = True; t = mat.node_tree; b = t.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (float(PAR.get('alb', 0.2)),) * 3 + (1,); setin(b, ['Specular IOR Level'], 0.55); setin(b, ['Coat Weight'], 0.55); setin(b, ['Coat Roughness'], 0.16)
    tc = N(t, 'ShaderNodeTexCoord'); wd = N(t, 'ShaderNodeTexImage'); wd.image = img; wd.interpolation = 'Linear'; wd.extension = 'EXTEND'; Lk(t, tc.outputs['Window'], wd.inputs['Vector'])
    wet = wd.outputs['Color']; sep = N(t, 'ShaderNodeSeparateColor'); Lk(t, wet, sep.inputs[0]); wetv = sep.outputs[0]
    peel = N(t, 'ShaderNodeTexNoise'); peel.inputs['Scale'].default_value = 0.35; peel.inputs['Detail'].default_value = 4; Lk(t, tc.outputs['Object'], peel.inputs['Vector'])
    oil = N(t, 'ShaderNodeTexNoise'); oil.inputs['Scale'].default_value = 0.0032; oil.inputs['Detail'].default_value = 2; Lk(t, tc.outputs['Object'], oil.inputs['Vector'])
    grime = N(t, 'ShaderNodeTexNoise'); grime.inputs['Scale'].default_value = 0.012; grime.inputs['Detail'].default_value = 5; Lk(t, tc.outputs['Object'], grime.inputs['Vector'])
    st1 = N(t, 'ShaderNodeTexNoise'); st1.inputs['Scale'].default_value = 1.0; st1.inputs['Detail'].default_value = 3; mp1 = N(t, 'ShaderNodeMapping'); mp1.inputs['Scale'].default_value = (0.30, 0.0065, 1); Lk(t, tc.outputs['Object'], mp1.inputs[0]); Lk(t, mp1.outputs[0], st1.inputs['Vector'])
    st2 = N(t, 'ShaderNodeTexNoise'); st2.inputs['Scale'].default_value = 1.0; st2.inputs['Detail'].default_value = 2; mp2 = N(t, 'ShaderNodeMapping'); mp2.inputs['Scale'].default_value = (0.045, 0.0014, 1); Lk(t, tc.outputs['Object'], mp2.inputs[0]); Lk(t, mp2.outputs[0], st2.inputs['Vector'])
    streak = MA(t, 'ADD', MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', st1.outputs['Fac'], 0.5), 0.22), MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', st2.outputs['Fac'], 0.5), 0.45))
    alb = MA(t, 'MULTIPLY', MA(t, 'ADD', 1.0, streak), MA(t, 'SUBTRACT', 1.0, MA(t, 'MULTIPLY', wetv, 0.34)))
    albc = ramp(t, MA(t, 'MULTIPLY', alb, 0.5, clamp=True), [(0, (0.0, 0.0, 0.0)), (1, (float(PAR.get('alb', 0.2)) * 2.0,) * 3)]); Lk(t, albc, b.inputs['Base Color'])
    dry = MA(t, 'ADD', float(PAR.get('dry', 0.40)), MA(t, 'ADD', MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', grime.outputs['Fac'], 0.5), 0.35), MA(t, 'MULTIPLY', streak, -0.25)))
    rough = MA(t, 'ADD', MA(t, 'MULTIPLY', dry, MA(t, 'SUBTRACT', 1.0, wetv)), MA(t, 'MULTIPLY', 0.05, wetv), clamp=True); Lk(t, rough, b.inputs['Roughness'])
    b1 = N(t, 'ShaderNodeBump'); b1.inputs['Strength'].default_value = 0.12; b1.inputs['Distance'].default_value = 0.05; Lk(t, peel.outputs['Fac'], b1.inputs['Height'])
    b2 = N(t, 'ShaderNodeBump'); b2.inputs['Strength'].default_value = float(PAR.get('oil', 1.0)); b2.inputs['Distance'].default_value = 11.0; Lk(t, oil.outputs['Fac'], b2.inputs['Height']); Lk(t, b1.outputs['Normal'], b2.inputs['Normal'])
    b3 = N(t, 'ShaderNodeBump'); b3.inputs['Strength'].default_value = 2.2; b3.inputs['Distance'].default_value = 1.1; Lk(t, wetv, b3.inputs['Height']); Lk(t, b2.outputs['Normal'], b3.inputs['Normal']); Lk(t, b3.outputs['Normal'], b.inputs['Normal'])
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 0, 0)); wl = bpy.context.object; wl.scale = (W, H, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); assign(wl, mat)
    # panel seams: two flat battens with rivets (the street light bends where it crosses them)
    for bx in (-318, 246):
        o = block('Batten', (17, H + 40, 2.4), (bx, 0, 1.2), mat, bev=0.9, seg=4)
        for ry in range(-470, 480, 94):
            dome('Rivet', 3.0, (bx, ry + (bx % 7), 2.4), mat, 0.55, 20)
    # drops
    gm = princ('Drop', (1, 1, 1), rough=0.0, metal=0.0, spec=0.5, trans=1.0, ior=1.33)
    me = bpy.data.meshes.new('DropMesh'); import bmesh
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=14, radius=1.0); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    me.materials.append(gm)
    for (x, y, r) in drops:
        o = bpy.data.objects.new('d', me); link(o); o.location = (x, y, r * 0.18); o.scale = (r, r * rng.uniform(1.05, 1.3), r * 0.5); o.rotation_euler[2] = rng.uniform(-0.2, 0.2)
    # one light: a low sun from the upper left, so the enamel texture is lit from one side; the gradient and the reflection are laid on afterwards
    sl = bpy.data.lights.new('Lamp', 'SUN'); sl.energy = float(PAR.get('lamp', 2.2)); sl.angle = math.radians(9); sl.color = (1.0, 0.94, 0.82)
    lo = bpy.data.objects.new('Lamp', sl); link(lo); lo.location = (-1000, 800, 1500); lo.rotation_mode = 'QUATERNION'; lo.rotation_quaternion = aim((-1000, 800, 1500), (0, 0, 0))
    cam((0, 0, 3000), (0, 0, 0), lens=36 * 3000 / W)
    bpy.context.scene.camera.data.sensor_fit = 'HORIZONTAL'
    tick('built'); save(os.path.join(OUT, 'wall-raw.png')); tick('rendered')

# ---------------------------------------------------------------- the rail: a steel flat bar screwed to the wall. Tile 320 wide, seamless (grain runs along it).
STEEL = (0.60, 0.62, 0.63)
def steel(name='Steel', rough=0.34, tint=STEEL):
    m = princ(name, tint, rough=rough, metal=1.0); brushed(m, strength=0.35, dist=0.06); return m

def rail():
    TW, TH, PP = 320, 64, 3
    s = scene(TW * PP, TH * PP, int(PAR.get('samples', 90)), True); s.render.resolution_percentage = PCT
    env_gradient(1.0); sun_here(3.4, 4.0, 40)
    st = steel('RailSteel');
    for k in range(-2, 3):
        block('Bar', (TW, 26, 3.4), (k * TW, 0, 6.7), st, bev=1.3, seg=4)
    # the wall screw, every tile, rust under the head
    sm = steel('Screw', 0.28, (0.66, 0.67, 0.68)); rusty(sm, (0, 0, 0), 9.0)
    d = dome('ScrewHead', 4.2, (0, 0, 8.3), sm, 0.42, 32); slot((0, 0, 9.6), 4.2, princ('Dark', (0.02, 0.02, 0.02), 0.8), 24)
    # rust bleed on the bar around the screw: a thin brown wash laid on the bar face
    rb = princ('RustWash', (0.30, 0.10, 0.035), rough=0.8)
    stain = bpy.data.materials.new('Stain'); stain.use_nodes = True; tt = stain.node_tree; tt.nodes.clear()
    tcs = N(tt, 'ShaderNodeTexCoord'); vm = N(tt, 'ShaderNodeVectorMath'); vm.operation = 'DISTANCE'; Lk(tt, tcs.outputs['Object'], vm.inputs[0])
    nz = N(tt, 'ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.5; nz.inputs['Detail'].default_value = 6; Lk(tt, tcs.outputs['Object'], nz.inputs['Vector'])
    dd = MA(tt, 'SUBTRACT', MA(tt, 'DIVIDE', vm.outputs['Value'], 11.0), MA(tt, 'MULTIPLY', MA(tt, 'SUBTRACT', nz.outputs['Fac'], 0.5), 1.1))
    al = MA(tt, 'MULTIPLY', MA(tt, 'POWER', MA(tt, 'SUBTRACT', 1.0, dd, clamp=True), 1.5), 0.85, clamp=True)
    tr = N(tt, 'ShaderNodeBsdfTransparent'); rs = N(tt, 'ShaderNodeBsdfPrincipled'); rs.inputs['Base Color'].default_value = (0.30, 0.10, 0.035, 1); rs.inputs['Roughness'].default_value = 0.8
    mx = N(tt, 'ShaderNodeMixShader'); Lk(tt, al, mx.inputs['Fac']); Lk(tt, tr.outputs[0], mx.inputs[1]); Lk(tt, rs.outputs[0], mx.inputs[2]); ot = N(tt, 'ShaderNodeOutputMaterial'); Lk(tt, mx.outputs[0], ot.inputs['Surface'])
    bpy.ops.mesh.primitive_plane_add(size=1, location=(0, -3, 8.42)); sp = bpy.context.object; sp.scale = (26, 26, 1); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); assign(sp, stain)
    catcher((0, 0, 0))
    cam((0, 0, 400), (0, 0, 0), ortho=TW)
    save(os.path.join(OUT, 'rail.png'))

# ---------------------------------------------------------------- the clip: strap from a rusty screw, a bend, a sprung jaw with a coil at each end
def helix(name, x0, x1, r, turns, wire, mat, at):
    cu = bpy.data.curves.new(name, 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = wire; cu.bevel_resolution = 3; cu.resolution_u = 6
    sp = cu.splines.new('POLY'); n = int(turns * 16); sp.points.add(n)
    for i in range(n + 1):
        u = i / n; a = u * turns * 2 * math.pi
        sp.points[i].co = (x0 + (x1 - x0) * u, r * math.cos(a), r * math.sin(a), 1)
    o = bpy.data.objects.new(name, cu); link(o); o.location = at; o.data.materials.append(mat); return o

def plate_poly(name, pts, z0, thick, mat, bev=0.5):
    """A flat plate cut to a polygon (x, y), standing at height z0."""
    verts = [(x, y, z0) for x, y in pts]; o = mesh_obj(name, verts, [list(range(len(pts)))])
    sd = o.modifiers.new('S', 'SOLIDIFY'); sd.thickness = thick; sd.offset = 1; bevel(o, bev, 3); assign(o, mat)
    for p in o.data.polygons: p.use_smooth = True
    return o

def clip():
    CW, CH, PP = 70, 76, 4          # sprite area, centred on the pivot screw at (0, -26)
    s = scene(CW * PP, CH * PP, int(PAR.get('samples', 110)), True); s.render.resolution_percentage = PCT
    env_gradient(1.0); sun_here(3.4, 4.0, 40)
    zinc = princ('Zinc', (0.78, 0.80, 0.82), rough=0.26, metal=1.0); brushed(zinc, scale=(0.0004, 0.06, 1.0), strength=0.3, dist=0.05)
    zr = princ('ZincRusty', (0.74, 0.76, 0.78), rough=0.30, metal=1.0); brushed(zr, scale=(0.0004, 0.06, 1.0), strength=0.3, dist=0.05); rusty(zr, (0, 0, 0), 11.0)
    dark = princ('Dark', (0.02, 0.02, 0.02), 0.85)
    # strap against the rail (z ~ 9.6), a bend, then the jaw close to the paper (z ~ 1)
    strap = [(-9, 6), (-10.5, -10), (10.5, -10), (9, 6)]
    plate_poly('Strap', strap, 8.7, 1.5, zr, 0.4)
    bend = [(-10.5, -10), (10.5, -10), (13, -22), (-13, -22)]
    # the bend runs from the rail face down to the paper: build it as a tilted plate
    pb = plate_poly('Bend', [(-10.5, 0), (-13, -12.5), (13, -12.5), (10.5, 0)], 0, 1.5, zinc, 0.4)
    pb.location = (0, -10, 0); pb.rotation_euler[0] = math.radians(34); pb.location.z = 8.0
    jaw = [(-26.5, -22), (-26.5, -48), (26.5, -48), (26.5, -22)]
    plate_poly('Jaw', jaw, 0.55, 1.6, zinc, 0.7)
    block('Bead', (53, 1.8, 1.0), (0, -30, 2.7), zinc, 0.4, 2)
    block('Lip', (53, 2.2, 2.4), (0, -22.6, 2.5), zinc, 0.8, 3)
    # axle and the two coil springs
    ax = Vector((0, -25.2, 5.2)); cyl = disc('Axle', 2.1, 50, ax, zinc, 0.2); cyl.rotation_euler[1] = math.pi / 2
    helix('CoilL', -24.5, -11.5, 3.5, 5.5, 0.62, zinc, ax); helix('CoilR', 11.5, 24.5, 3.5, 5.5, 0.62, zinc, ax)
    disc('CapL', 2.9, 1.2, (-25.4, -25.2, 5.2), zinc, 0.2).rotation_euler[1] = math.pi / 2; disc('CapR', 2.9, 1.2, (25.4, -25.2, 5.2), zinc, 0.2).rotation_euler[1] = math.pi / 2
    # the pivot screw, a washer under it, rust
    sm = steel('PivotScrew', 0.3, (0.64, 0.65, 0.66)); rusty(sm, (0, 0, 0), 6.5)
    disc('Washer', 6.4, 0.7, (0, 0, 10.0), zr, 0.15)
    dome('Head', 4.6, (0, 0, 10.4), sm, 0.5, 32); slot((0, 0, 11.5), 4.6, dark, -17)
    # shadows fall on the rail face above the bend and on the paper / wall below it
    catcher((0, 0, 0)).scale = (2000, 2000, 1)
    cr = catcher((0, 30, 8.45)); cr.scale = (2000, 60, 1)
    cam((0, -26, 400), (0, -26, 0), ortho=max(CW, CH))
    bpy.context.scene.render.resolution_x = CW * PP; bpy.context.scene.render.resolution_y = CH * PP
    save(os.path.join(OUT, 'clip.png'))

# ---------------------------------------------------------------- enamel plate, a nine-slice: screws at both ends, a chip, a hard bright edge
def plate():
    PW, PH, PP = 76, 38, 4
    col = PAR.get('c', 'cream'); base = {'cream': (0.56, 0.52, 0.40), 'yellow': (0.66, 0.34, 0.0)}[col]
    s = scene(PW * PP, PH * PP, int(PAR.get('samples', 90)), True); s.render.resolution_percentage = PCT
    env_gradient(1.0); sun_here(3.4, 4.0, 40)
    en = princ('Enamel', base, rough=0.2, spec=0.5, coat=0.3, coat_rough=0.08)
    t = en.node_tree; b = t.nodes['Principled BSDF']
    tc = N(t, 'ShaderNodeTexCoord'); pe = N(t, 'ShaderNodeTexNoise'); pe.inputs['Scale'].default_value = 0.9; pe.inputs['Detail'].default_value = 4; Lk(t, tc.outputs['Object'], pe.inputs['Vector'])
    bm = N(t, 'ShaderNodeBump'); bm.inputs['Strength'].default_value = 0.15; bm.inputs['Distance'].default_value = 0.05; Lk(t, pe.outputs['Fac'], bm.inputs['Height']); Lk(t, bm.outputs['Normal'], b.inputs['Normal'])
    # chips: dark steel showing at two corners
    cn = N(t, 'ShaderNodeTexNoise'); cn.inputs['Scale'].default_value = 0.55; cn.inputs['Detail'].default_value = 6; Lk(t, tc.outputs['Object'], cn.inputs['Vector'])
    vm = N(t, 'ShaderNodeVectorMath'); vm.operation = 'DISTANCE'; vm.inputs[1].default_value = (PW / 2, -PH / 2, 0); Lk(t, tc.outputs['Object'], vm.inputs[0])
    vm2 = N(t, 'ShaderNodeVectorMath'); vm2.operation = 'DISTANCE'; vm2.inputs[1].default_value = (-PW / 2 + 1, PH / 2, 0); Lk(t, tc.outputs['Object'], vm2.inputs[0])
    d1 = MA(t, 'SUBTRACT', MA(t, 'DIVIDE', vm.outputs['Value'], 3.2), MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', cn.outputs['Fac'], 0.5), 1.3))
    d2 = MA(t, 'SUBTRACT', MA(t, 'DIVIDE', vm2.outputs['Value'], 2.0), MA(t, 'MULTIPLY', MA(t, 'SUBTRACT', cn.outputs['Fac'], 0.5), 1.3))
    chip = MA(t, 'GREATER_THAN', MA(t, 'SUBTRACT', 1.0, MA(t, 'MINIMUM', d1, d2)), 0.55)
    out = [n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'][0]; steelb = princ('ChipSteel', (0.05, 0.05, 0.05), 0.5)
    sb = N(t, 'ShaderNodeBsdfPrincipled'); sb.inputs['Base Color'].default_value = (0.04, 0.04, 0.045, 1); sb.inputs['Roughness'].default_value = 0.55
    mx = N(t, 'ShaderNodeMixShader'); Lk(t, chip, mx.inputs['Fac']); Lk(t, b.outputs[0], mx.inputs[1]); Lk(t, sb.outputs[0], mx.inputs[2]); Lk(t, mx.outputs[0], out.inputs['Surface'])
    # rounded rectangle plate
    r = 5.0; pts = []
    for cx, cy, a0 in ((PW / 2 - r, PH / 2 - r, 0), (-PW / 2 + r, PH / 2 - r, 90), (-PW / 2 + r, -PH / 2 + r, 180), (PW / 2 - r, -PH / 2 + r, 270)):
        for i in range(0, 13): a = math.radians(a0 + i * 90 / 12); pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    o = plate_poly('Plate', pts, 0, 1.7, en, 0.65)
    sm = steel('PScrew', 0.3, (0.66, 0.67, 0.68))
    for sx in (-29, 29):
        dome('S', 2.7, (sx, 0, 1.7), sm, 0.5, 24); slot((sx, 0, 2.55), 2.7, princ('Dark', (0.02, 0.02, 0.02), 0.8), 31 if sx < 0 else -12)
    cam((0, 0, 300), (0, 0, 0), ortho=PW)
    save(os.path.join(OUT, f'plate-{col}.png'))

for w in WHAT: {'wall': wall, 'rail': rail, 'clip': clip, 'plate': plate}[w](); tick(w)


# ---------------------------------------------------------------- the last step of the wall, as a node script (sharp): save as wall.mjs, run `node wall.mjs out.png`, cwebp it to public/assets/parts/newsstand/wall.webp
# // light map for the wall: Blender enamel texture + one-lamp gradient (upper left bright, lower right nearly black) + one diagonal reflection + real drops and runs
# import { createRequire } from 'node:module'; const sharp = createRequire('/Users/ps/Developer/matter/package.json')('sharp');
# const SRC = '/Users/ps/Developer/matter/public/assets/parts/newsstand/wall-raw.png', OUT = process.argv[2] || '/private/tmp/claude-503/s/406312276237/scratchpad/newsstand/wall-final.png';
# const { data, info } = await sharp(SRC).greyscale().raw().toBuffer({ resolveWithObject: true });
# const W = info.width, H = info.height; const f = new Float32Array(W * H);
# const hist = new Uint32Array(256); for (let i = 0; i < data.length; i++) hist[data[i]]++;
# let acc = 0, med = 128; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= data.length / 2) { med = i; break; } }
# const gain = 1.25, m = med / 255;
# let seed = 7; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
# for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
#   const i = y * W + x, tex = (data[i] / 255 - m) * gain;
#   const u = x / W, v = y / H, t = clamp((u * 0.62 + v * 0.38 - 0.0) / 1.0, 0, 1);           // 0 at the lamp (upper left), 1 far away (lower right)
#   const grad = 0.15 - 0.46 * Math.pow(t, 0.85);
#   // the reflection: a soft band running from the upper left towards the lower right, strongest near the lamp, broken by the paint
#   const d = ((x - 0.17 * W) * 1.0 - (y - 0) * 0.52) / Math.hypot(1.0, 0.52), along = clamp(1.05 - y / H * 1.0, 0.0, 1);
#   const band = Math.exp(-(d * d) / (2 * 70 * 70)) * 0.27 * along * (0.55 + 2.4 * Math.max(0, tex + 0.1));
#   f[i] = 0.5 + tex * (0.9 + 0.6 * (1 - t)) + grad + band;
# }
# function clamp(a, lo, hi) { return Math.min(hi, Math.max(lo, a)); }
# const flat = Buffer.alloc(W * H); for (let i = 0; i < W * H; i++) flat[i] = Math.round(clamp(f[i], 0, 1) * 255);
# // drops and runs, drawn as an SVG of greys (0.5 grey = nothing)
# const g = (v) => { const c = Math.round(clamp(v, 0, 1) * 255); return `rgb(${c},${c},${c})`; };
# let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
#  <radialGradient id="body" cx="50%" cy="58%" r="55%"><stop offset="0" stop-color="${g(0.66)}"/><stop offset=".7" stop-color="${g(0.44)}"/><stop offset="1" stop-color="${g(0.16)}"/></radialGradient>
#  <radialGradient id="spot" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="${g(0.95)}"/><stop offset="1" stop-color="${g(0.95)}" stop-opacity="0"/></radialGradient>
#  <radialGradient id="shadow" cx="50%" cy="50%" r="50%"><stop offset=".6" stop-color="${g(0.05)}" stop-opacity=".55"/><stop offset="1" stop-color="${g(0.05)}" stop-opacity="0"/></radialGradient>
#  <filter id="bl"><feGaussianBlur stdDeviation="1.1"/></filter></defs>`;
# const drop = (cx, cy, r, sq = 1.18) => {
#   const ry = r * sq;
#   svg += `<ellipse cx="${(cx + r * 0.32).toFixed(1)}" cy="${(cy + ry * 0.42).toFixed(1)}" rx="${(r * 1.35).toFixed(1)}" ry="${(ry * 1.35).toFixed(1)}" fill="url(#shadow)"/>`;
#   svg += `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${r.toFixed(1)}" ry="${ry.toFixed(1)}" fill="url(#body)" stroke="${g(0.1)}" stroke-width="${Math.max(1.4, r * 0.16).toFixed(1)}"/>`;
#   svg += `<ellipse cx="${(cx - r * 0.36).toFixed(1)}" cy="${(cy - ry * 0.4).toFixed(1)}" rx="${(r * 0.3).toFixed(1)}" ry="${(r * 0.24).toFixed(1)}" fill="url(#spot)"/>`;
#   svg += `<ellipse cx="${(cx + r * 0.38).toFixed(1)}" cy="${(cy + ry * 0.5).toFixed(1)}" rx="${(r * 0.14).toFixed(1)}" ry="${(r * 0.1).toFixed(1)}" fill="${g(0.88)}" opacity=".7"/>`;
# };
# // runs: a drop that slid down and left a wet trace
# for (let k = 0; k < 8; k++) {
#   const x0 = (0.05 + 0.9 * (k + rnd() * 0.7) / 8) * W, y0 = (0.04 + rnd() * 0.5) * H, len = 150 + rnd() * 330; let x = x0, y = y0; let p = `M${x.toFixed(1)} ${y.toFixed(1)}`;
#   const steps = 14, ph = rnd() * 6, am = 3 + rnd() * 5;
#   for (let s = 1; s <= steps; s++) { const yy = y0 + len * s / steps; const xx = x0 + am * Math.sin(ph + s * 0.7) + s * (rnd() - 0.5) * 0.9; p += ` L${xx.toFixed(1)} ${yy.toFixed(1)}`; x = xx; y = yy; }
#   const w = 3.4 + rnd() * 2.2;
#   svg += `<path d="${p}" fill="none" stroke="${g(0.14)}" stroke-width="${(w + 3.4).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity=".55" filter="url(#bl)"/>`;
#   svg += `<path d="${p}" fill="none" stroke="${g(0.6)}" stroke-width="${w.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round" opacity=".8"/>`;
#   svg += `<path d="${p}" fill="none" stroke="${g(0.92)}" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" opacity=".45" transform="translate(-${(w * 0.28).toFixed(1)} 0)"/>`;
#   drop(x, y + 9, 10 + rnd() * 5, 1.3);
# }
# // loose drops: more of them near the edges of the wall, where the covers do not hide them
# const spots = [];
# for (let k = 0; k < 64; k++) {
#   let x, y; if (rnd() < 0.55) { if (rnd() < 0.5) { x = (rnd() < 0.5 ? rnd() * 0.07 : 1 - rnd() * 0.07) * W; y = rnd() * H; } else { x = rnd() * W; y = (rnd() < 0.5 ? rnd() * 0.12 : 0.86 + rnd() * 0.14) * H; } } else { x = rnd() * W; y = rnd() * H; }
#   spots.push([x, y, 6 + Math.pow(rnd(), 1.6) * 11]);
# }
# for (const [x, y, r] of spots) drop(x, y, r, 1 + rnd() * 0.25);
# svg += '</svg>';
# const over = await sharp(Buffer.from(svg)).png().toBuffer();
# await sharp(flat, { raw: { width: W, height: H, channels: 1 } }).composite([{ input: over }]).greyscale().png().toFile(OUT);
# console.log('median', med, 'out', OUT);
# 
