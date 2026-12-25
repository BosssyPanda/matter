# Shared Blender helpers for MATTER pictures and finishes. Blender 5.1, Cycles on the Mac's GPU.
import bpy, sys, math, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []

def _turn(limit=240):
    """One 3D render at a time on this Mac: a second one pushes the memory onto the disk and slows both. Waits at most four minutes, then goes ahead anyway; it never fails."""
    import time, atexit, shutil
    place = os.path.join(ROOT, '.cache', 'slots', 'render-0'); note = os.path.join(place, 'pid')
    def alive():
        try: os.kill(int(open(note).read()), 0); return True
        except Exception: return False
    start = time.time(); told = 0
    while time.time() - start < limit:
        try:
            os.makedirs(os.path.dirname(place), exist_ok=True); os.mkdir(place)
            with open(note, 'w') as f: f.write(str(os.getpid()))
            atexit.register(lambda: shutil.rmtree(place, ignore_errors=True))
            return
        except FileExistsError:
            if not alive():
                time.sleep(0.4)
                if not alive(): shutil.rmtree(place, ignore_errors=True)
                continue
        if time.time() - start - told > 20: told = time.time() - start; print(f'Waiting: another render is running, waited {told:.0f} s. It will start by itself.', flush=True)
        time.sleep(0.4)
_turn()

def aim(at, look):
    """Rotation that points a camera or lamp from `at` to `look`. Straight down keeps north at the top."""
    from mathutils import Vector, Quaternion
    d = Vector(at) - Vector(look)
    if abs(d.x) + abs(d.y) < 1e-5: return Quaternion()
    return d.to_track_quat('Z', 'Y')

def fresh(width=1600, height=1200, samples=64, transparent=False, bounces=8):
    """Empty scene, GPU rendering, denoised, natural light response."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'METAL'
    prefs.get_devices()
    for d in prefs.devices: d.use = d.type == 'METAL'
    s.cycles.device = 'GPU'
    s.cycles.samples = samples
    s.cycles.use_adaptive_sampling = True
    s.cycles.adaptive_threshold = 0.02
    s.cycles.use_denoising = True
    s.cycles.denoiser = 'OPENIMAGEDENOISE'
    s.cycles.max_bounces = bounces
    s.cycles.sample_clamp_indirect = 6
    s.render.resolution_x, s.render.resolution_y = width, height
    s.render.film_transparent = transparent
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_depth = '8'
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('World'); s.world = w; w.use_nodes = True
    return s

def sky(color=(0.75, 0.83, 0.9), strength=0.45):
    bg = bpy.context.scene.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*color, 1); bg.inputs[1].default_value = strength

def sun(elevation=34, azimuth=135, strength=4.5, softness=0.6, color=(1.0, 0.945, 0.86)):
    """Azimuth 135 puts the light at the top left of a picture seen from above, shadows fall to the bottom right."""
    l = bpy.data.lights.new('Sun', 'SUN'); l.energy = strength; l.angle = math.radians(softness); l.color = color
    o = bpy.data.objects.new('Sun', l); bpy.context.collection.objects.link(o)
    e, a = math.radians(elevation), math.radians(azimuth)
    from mathutils import Vector
    d = Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))
    o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = d.to_track_quat('Z', 'Y')
    return o

def area(at, look, size=2.0, watts=300, color=(1, 1, 1)):
    l = bpy.data.lights.new('Area', 'AREA'); l.energy = watts; l.size = size; l.color = color
    o = bpy.data.objects.new('Area', l); bpy.context.collection.objects.link(o)
    o.location = at; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim(at, look)
    return o

def camera(at, look=(0, 0, 0), lens=70, fstop=None, focus=None, ortho=None):
    from mathutils import Vector
    c = bpy.data.cameras.new('Camera'); o = bpy.data.objects.new('Camera', c); bpy.context.collection.objects.link(o)
    o.location = at; o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = aim(at, look)
    c.lens = lens
    if ortho: c.type = 'ORTHO'; c.ortho_scale = ortho
    if fstop: c.dof.use_dof = True; c.dof.aperture_fstop = fstop; c.dof.focus_distance = focus or (Vector(at) - Vector(look)).length
    bpy.context.scene.camera = o
    return o

def material(name, color=(0.5, 0.5, 0.5), rough=0.5, metal=0.0, **more):
    """Principled material. more: coat, coat_rough, transmission, ior, subsurface, sheen, emission, alpha."""
    m = bpy.data.materials.new(name); m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    names = {'coat': 'Coat Weight', 'coat_rough': 'Coat Roughness', 'transmission': 'Transmission Weight', 'ior': 'IOR', 'subsurface': 'Subsurface Weight', 'sheen': 'Sheen Weight', 'alpha': 'Alpha'}
    for k, v in more.items():
        if k in names: b.inputs[names[k]].default_value = v
    return m

def hexc(h):
    """'#de2a17' to linear light."""
    h = h.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)

def box(size=(1, 1, 1), at=(0, 0, 0), bevel=0.03, mat=None, name='Box', turn=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at); o = bpy.context.object; o.name = name; o.scale = size; o.rotation_euler[2] = math.radians(turn)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel: b = o.modifiers.new('Bevel', 'BEVEL'); b.width = bevel; b.segments = 4; b.limit_method = 'ANGLE'; bpy.ops.object.shade_smooth()
    if mat: o.data.materials.append(mat)
    return o

def lathe(profile, at=(0, 0, 0), mat=None, steps=128, name='Lathe', smooth=True, close=False):
    """Turns a list of (radius, height) points around the upright axis."""
    vs, fs, n = [], [], len(profile)
    for i in range(steps):
        a = 2 * math.pi * i / steps
        vs += [(r * math.cos(a), r * math.sin(a), z) for r, z in profile]
    for i in range(steps):
        j = (i + 1) % steps
        for k in range(n - 1): fs.append((i * n + k, j * n + k, j * n + k + 1, i * n + k + 1))
    m = bpy.data.meshes.new(name); m.from_pydata(vs, [], fs); m.validate(); m.update()
    o = bpy.data.objects.new(name, m); bpy.context.collection.objects.link(o); o.location = at
    w = o.modifiers.new('Weld', 'WELD'); w.merge_threshold = 0.0001
    for p in m.polygons: p.use_smooth = smooth
    if mat: m.materials.append(mat)
    return o

def quick(scale=30, samples=24):
    """Small, fast test version of whatever is set up. Call right before save()."""
    r = bpy.context.scene.render; r.resolution_percentage = scale; bpy.context.scene.cycles.samples = samples

def depth(path, near, far):
    """Second render: distance from the camera as grey, white near and black far. Call after save()."""
    s = bpy.context.scene
    m = bpy.data.materials.new('Depth'); m.use_nodes = True; t = m.node_tree; t.nodes.clear()
    c = t.nodes.new('ShaderNodeCameraData'); r = t.nodes.new('ShaderNodeMapRange'); e = t.nodes.new('ShaderNodeEmission'); o = t.nodes.new('ShaderNodeOutputMaterial')
    r.inputs['From Min'].default_value = near; r.inputs['From Max'].default_value = far; r.inputs['To Min'].default_value = 1; r.inputs['To Max'].default_value = 0
    t.links.new(c.outputs['View Z Depth'], r.inputs['Value']); t.links.new(r.outputs['Result'], e.inputs['Color']); t.links.new(e.outputs['Emission'], o.inputs['Surface'])
    v = bpy.context.view_layer; v.material_override = m
    keep = (s.cycles.samples, s.view_settings.view_transform, s.view_settings.look, s.render.resolution_percentage, s.cycles.use_denoising)
    bg = s.world.node_tree.nodes['Background']; w = tuple(bg.inputs[0].default_value); st = bg.inputs[1].default_value
    bg.inputs[0].default_value = (0, 0, 0, 1); s.cycles.samples = 8; s.view_settings.view_transform = 'Raw'; s.view_settings.look = 'None'; s.cycles.use_denoising = False
    s.render.resolution_percentage = min(50, s.render.resolution_percentage)
    dof = s.camera.data.dof.use_dof; s.camera.data.dof.use_dof = False
    save(path)
    v.material_override = None; bg.inputs[0].default_value = w; bg.inputs[1].default_value = st; s.camera.data.dof.use_dof = dof
    s.cycles.samples, s.view_settings.view_transform, s.view_settings.look, s.render.resolution_percentage, s.cycles.use_denoising = keep

def save(path):
    """Renders to an absolute or project path. Prints MATTER saved."""
    p = path if os.path.isabs(path) else os.path.join(ROOT, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    bpy.context.scene.render.filepath = p
    bpy.ops.render.render(write_still=True)
    print('MATTER saved', p)
