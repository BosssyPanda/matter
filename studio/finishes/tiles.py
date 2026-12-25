# Lit tiles: node scripts/blend.mjs studio/finishes/tiles.py <name...> [quick] [res=800 spp=32]
# Flat plane + the finish maps repeating 3 x 3 under the brief's sun and sky, straight-down orthographic, 1600 px, calibrated so the average equals the finish colour.
import sys, os, json, subprocess; sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import *
import numpy as np, math
PNG = os.path.join(ROOT, '.cache/studio/maps'); OUT = os.path.join(ROOT, '.cache/studio/tiles'); WEB = os.path.join(ROOT, 'public/assets/finishes'); STAT = os.path.join(ROOT, '.cache/studio/tilestats')
for d in (OUT, STAT): os.makedirs(d, exist_ok=True)
HEX = {'basalt': '#26282A', 'signal-red-enamel': '#DE2A17', 'brushed-steel': '#A4A9AD', 'pale-granite': '#B9BBB8', 'bottle-green-glass': '#0F5A41', 'terrazzo': '#D8D5CD', 'smoked-glass': '#101316',
       'black-rubber': '#141516', 'cobalt-enamel': '#1437C8', 'oxide-rubber': '#8E3324', 'weathered-steel': '#7A4326', 'galvanised-steel': '#9BA3A6', 'concrete': '#C9CCCA'}
P = {'basalt': dict(spec=.6), 'signal-red-enamel': dict(spec=.5, coat=1.0, coat_rough=.05), 'cobalt-enamel': dict(spec=.5, coat=1.0, coat_rough=.05), 'brushed-steel': dict(metal=.62, aniso=.6),
     'pale-granite': dict(spec=.5), 'bottle-green-glass': dict(spec=.5, coat=1.0, coat_rough=.03), 'terrazzo': dict(spec=.5, coat=.25, coat_rough=.1), 'smoked-glass': dict(spec=.5, coat=1.0, coat_rough=.03),
     'black-rubber': dict(spec=.5), 'oxide-rubber': dict(spec=.5), 'weathered-steel': dict(spec=.4), 'galvanised-steel': dict(metal=.62), 'concrete': dict(spec=.35)}
BOMB = {'weathered-steel': .45, 'galvanised-steel': .10, 'bottle-green-glass': .7, 'black-rubber': .2}  # width of the soft edge between the two copies, in noise units
GLARE = .045  # brightness of the window in linear light
MACRO = {'bottle-green-glass': .06, 'smoked-glass': .05, 'concrete': .07, 'brushed-steel': .05, 'weathered-steel': .12, 'galvanised-steel': .04, 'terrazzo': .03, 'pale-granite': .03}
def srgb(l): l = np.clip(l, 0, 1); return np.where(l <= .0031308, 12.92 * l, 1.055 * np.power(l, 1 / 2.4) - .055)
def lin(v): v = np.asarray(v, float); return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
def mean_of(path):
    im = bpy.data.images.load(path); im.colorspace_settings.name = 'Non-Color'; w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    return a.reshape(-1, 4)[:, :3].mean(0)  # encoded 0..1
def tex(t, name, kind, coord, nonc):
    n = t.nodes.new('ShaderNodeTexImage'); n.image = bpy.data.images.load(f'{PNG}/{name}-{kind}.png'); n.extension = 'REPEAT'; n.interpolation = 'Cubic'
    if nonc: n.image.colorspace_settings.name = 'Non-Color'
    t.links.new(coord.outputs['Vector'], n.inputs['Vector']); return n
def build(name, w, h):
    s = fresh(w, h, samples=96); sky(hexc('#BFD4E6'), .45); sun(34, 135, 4.5, .6, hexc('#FFF1DC'))
    s.view_settings.view_transform = 'Standard'; s.view_settings.look = 'None'; s.cycles.use_denoising = False; s.cycles.use_adaptive_sampling = False; s.cycles.sample_clamp_indirect = 0; s.cycles.sample_clamp_direct = 0
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; p = P[name]
    co = t.nodes.new('ShaderNodeTexCoord'); mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (1.5, 1.5, 0); t.links.new(co.outputs['Object'], mp.inputs['Vector'])
    c = tex(t, name, 'color', mp, False); nm = tex(t, name, 'normal', mp, True); r = tex(t, name, 'rough', mp, True)
    if name in BOMB:  # the 1024 px map repeats 3 x 3 here: a second copy, turned a quarter and shifted, takes over in irregular patches so the repeat does not show
        mpB = t.nodes.new('ShaderNodeMapping'); mpB.inputs['Rotation'].default_value = (0, 0, math.pi / 2); mpB.inputs['Location'].default_value = (1.5 + .37, 1.5 + .61, 0); t.links.new(co.outputs['Object'], mpB.inputs['Vector'])
        cB = tex(t, name, 'color', mpB, False); nB = tex(t, name, 'normal', mpB, True); rB = tex(t, name, 'rough', mpB, True)
        sw = t.nodes.new('ShaderNodeSeparateColor'); t.links.new(nB.outputs['Color'], sw.inputs['Color']); inv = t.nodes.new('ShaderNodeMath'); inv.operation = 'SUBTRACT'; inv.inputs[0].default_value = 1.0; t.links.new(sw.outputs['Red'], inv.inputs[1])
        cm = t.nodes.new('ShaderNodeCombineColor'); t.links.new(sw.outputs['Green'], cm.inputs['Red']); t.links.new(inv.outputs[0], cm.inputs['Green']); t.links.new(sw.outputs['Blue'], cm.inputs['Blue'])  # normal turned a quarter: (x, y) -> (y, -x)
        N3 = 512; fy, fx = np.meshgrid(np.fft.fftfreq(N3), np.fft.fftfreq(N3), indexing='ij'); kk = np.maximum(np.sqrt(fx ** 2 + fy ** 2), 1 / N3)
        Fm = np.fft.fft2(np.random.default_rng(7 + sum(map(ord, name))).standard_normal((N3, N3))) * kk ** -1.0 * (kk < .035); Fm[0, 0] = 0; zz = np.fft.ifft2(Fm).real; zz /= zz.std()
        wd = BOMB[name]; ms = np.clip((zz + wd) / (2 * wd), 0, 1); ms = ms * ms * (3 - 2 * ms)
        mk = bpy.data.images.new('mask', N3, N3, float_buffer=True); mk.colorspace_settings.name = 'Non-Color'; pm = np.ones((N3, N3, 4), np.float32); pm[..., :3] = ms[..., None]; mk.pixels.foreach_set(pm.ravel()); mk.pack()
        mpm = t.nodes.new('ShaderNodeMapping'); mpm.inputs['Scale'].default_value = (1 / 3, 1 / 3, 1); mpm.inputs['Location'].default_value = (.5, .5, 0); t.links.new(co.outputs['Object'], mpm.inputs['Vector'])
        mt0 = t.nodes.new('ShaderNodeTexImage'); mt0.image = mk; mt0.extension = 'REPEAT'; mt0.interpolation = 'Linear'; t.links.new(mpm.outputs['Vector'], mt0.inputs['Vector'])
        def mix(a, b):
            m = t.nodes.new('ShaderNodeMix'); m.data_type = 'RGBA'; t.links.new(mt0.outputs['Color'], m.inputs['Factor']); t.links.new(a, m.inputs['A']); t.links.new(b, m.inputs['B']); return m
        class O:  # same face as a texture node: .outputs['Color']
            def __init__(s, o): s.outputs = {'Color': o}
        mc = mix(c.outputs['Color'], cB.outputs['Color']); mn = mix(nm.outputs['Color'], cm.outputs['Color']); mr = mix(r.outputs['Color'], rB.outputs['Color'])
        c, nm, r = O(mc.outputs['Result']), O(mn.outputs['Result']), O(mr.outputs['Result'])
    gain = t.nodes.new('ShaderNodeVectorMath'); gain.operation = 'MULTIPLY'; gain.inputs[1].default_value = (1, 1, 1)
    flat = t.nodes.new('ShaderNodeRGB'); flat.outputs[0].default_value = (*hexc(HEX[name]), 1)
    t.links.new(c.outputs['Color'], gain.inputs[0]); 
    nn = t.nodes.new('ShaderNodeNormalMap'); t.links.new(nm.outputs['Color'], nn.inputs['Color']); t.links.new(nn.outputs['Normal'], b.inputs['Normal'])
    t.links.new(r.outputs['Color'], b.inputs['Roughness']); b.inputs['Metallic'].default_value = p.get('metal', 0)
    if 'aniso' in p:
        b.inputs['Anisotropic'].default_value = p['aniso']; tg = t.nodes.new('ShaderNodeTangent'); tg.direction_type = 'UV_MAP'; tg.uv_map = 'UVMap'; t.links.new(tg.outputs['Tangent'], b.inputs['Tangent'])
    # one low-frequency map spanning the whole 3 x 3 tile, so the repeats of the finish map do not read as a pattern
    N2 = 512; fy, fx = np.meshgrid(np.fft.fftfreq(N2), np.fft.fftfreq(N2), indexing='ij'); k = np.maximum(np.sqrt(fx ** 2 + fy ** 2), 1 / N2)
    F = np.fft.fft2(np.random.default_rng(sum(map(ord, name))).standard_normal((N2, N2))) * k ** -1.1 * (k < .06); F[0, 0] = 0; nz = np.fft.ifft2(F).real; nz /= nz.std()
    mi = bpy.data.images.new('macro', N2, N2, float_buffer=True); mi.colorspace_settings.name = 'Non-Color'
    px = np.ones((N2, N2, 4), np.float32); px[..., :3] = (1 + MACRO.get(name, .035) * nz)[..., None]; mi.pixels.foreach_set(px.ravel()); mi.pack()
    mp2 = t.nodes.new('ShaderNodeMapping'); mp2.inputs['Scale'].default_value = (1 / 3, 1 / 3, 1); mp2.inputs['Location'].default_value = (.5, .5, 0); t.links.new(co.outputs['Object'], mp2.inputs['Vector'])
    mt = t.nodes.new('ShaderNodeTexImage'); mt.image = mi; mt.extension = 'REPEAT'; mt.interpolation = 'Linear'; t.links.new(mp2.outputs['Vector'], mt.inputs['Vector'])
    mm = t.nodes.new('ShaderNodeVectorMath'); mm.operation = 'MULTIPLY'; t.links.new(gain.outputs[0], mm.inputs[0]); t.links.new(mt.outputs['Color'], mm.inputs[1])
    if name == 'smoked-glass':  # one long soft window reflected in the pane, once across the whole 3 x 3 tile (the map alone would repeat it three times)
        G3 = 512; yy, xx = (np.mgrid[0:G3, 0:G3].astype(np.float32) + .5) / G3; wob = np.fft.ifft2(np.fft.fft2(np.random.default_rng(5).standard_normal((G3, G3))) * np.where(k < .03, k ** -1.2, 0)).real; wob /= wob.std()
        u = (xx + yy + .018 * wob) % 1.0; vv = xx - yy; ss = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
        pane = ss(.20, .30, u) * (1 - ss(.56, .68, u)); mull = 1 - .8 * np.exp(-((u - .43) / .006) ** 2); along = .72 + .28 * np.cos(2 * np.pi * (vv + .1)); gl = pane * mull * along
        gimg = bpy.data.images.new('glare', G3, G3, float_buffer=True); gimg.colorspace_settings.name = 'Non-Color'; gp = np.ones((G3, G3, 4), np.float32); gp[..., :3] = (gl * GLARE)[..., None] * np.array(hexc('#C9D8E6'), np.float32); gimg.pixels.foreach_set(gp.ravel()); gimg.pack()
        gt = t.nodes.new('ShaderNodeTexImage'); gt.image = gimg; gt.extension = 'REPEAT'; gt.interpolation = 'Linear'; t.links.new(mp2.outputs['Vector'], gt.inputs['Vector'])
        ga = t.nodes.new('ShaderNodeVectorMath'); ga.operation = 'ADD'; t.links.new(mm.outputs[0], ga.inputs[0]); t.links.new(gt.outputs['Color'], ga.inputs[1]); mm = ga
    t.links.new(mm.outputs[0], b.inputs['Base Color'])
    bpy.ops.mesh.primitive_plane_add(size=5); o = bpy.context.object; o.data.materials.append(m)
    camera((0, 0, 10), (0, 0, 0), ortho=3.0)
    def setrefl(f):
        b.inputs['Specular IOR Level'].default_value = p.get('spec', .5) * f; b.inputs['Coat Weight'].default_value = p.get('coat', 0) * f
        b.inputs['Coat Roughness'].default_value = p.get('coat_rough', .1)
    setrefl(1.0)
    return s, t, gain, flat, c, b, setrefl
def run(name, quick_only):
    tgt = np.array([int(HEX[name][i:i + 2], 16) for i in (1, 3, 5)]) / 255.0; tl = lin(tgt)
    s, t, gain, flat, c, b, setrefl = build(name, RES, RES)
    s.render.resolution_percentage = 25; s.cycles.samples = 40; tmp = f'{OUT}/{name}-cal.png'
    if name == 'terrazzo': t.links.new(flat.outputs[0], gain.inputs[0])  # calibrate on the cement colour, not on the chips
    def measure(gv, rf):
        gain.inputs[1].default_value = tuple(gv); setrefl(rf); s.render.filepath = tmp; bpy.ops.render.render(write_still=True); return lin(mean_of(tmp))
    refl = 1.0; floor = measure(np.zeros(3), 1.0)
    if np.any(floor > .7 * tl):
        refl = float(np.clip(np.min(np.where(floor > .7 * tl, .7 * tl / np.maximum(floor, 1e-6), 1)), .03, 1)); floor = measure(np.zeros(3), refl)
    m1 = measure(np.ones(3), refl); g = np.clip((tl - floor) / np.maximum(m1 - floor, 1e-6), .0005, 12)
    for it in range(3):
        ml = measure(g, refl); err = np.abs(srgb(ml) - tgt).max() * 255
        print(f'MATTER cal {name} it{it} meas {np.round(srgb(ml) * 255, 1)} tgt {np.round(tgt * 255, 1)} gain {np.round(g, 3)} refl {refl:.2f} floor {np.round(srgb(floor) * 255, 1)}', flush=True)
        if err < 1.0: break
        g = np.clip(g * (tl - floor) / np.maximum(ml - floor, 1e-6), .0005, 12)
    if name == 'terrazzo': t.links.new(c.outputs['Color'], gain.inputs[0])
    gain.inputs[1].default_value = tuple(g); setrefl(refl)
    if quick_only: return
    s.render.resolution_percentage = 100; s.cycles.samples = SPP; final = f'{OUT}/{name}.png'; s.render.filepath = final; bpy.ops.render.render(write_still=True)
    meas = mean_of(final); web = f'{WEB}/{name}.webp'
    for q in (80, 76, 72, 68, 64, 60, 56):
        subprocess.run(['cwebp', '-quiet', '-q', str(q), '-m', '6', final, '-o', web], check=True)
        if os.path.getsize(web) <= 350 * 1024: break
    ref_mean = meas if name != 'terrazzo' else meas
    json.dump(dict(name=name, mean=[float(x) for x in meas], quality=q, bytes=os.path.getsize(web), gain=[float(x) for x in g], refl=refl), open(f'{STAT}/{name}.json', 'w'))
    print(f'MATTER tile {name} mean {np.round(meas * 255, 1)} target {np.round(tgt * 255, 1)} q{q} {os.path.getsize(web) // 1024} KB', flush=True)
RES = int(next((a[4:] for a in ARGS if a.startswith('res=')), 1600)); SPP = int(next((a[4:] for a in ARGS if a.startswith('spp=')), 96))  # res=800 spp=32 for a quick look
names = [a for a in ARGS if a in HEX] or list(HEX)
for n in names: run(n, 'quick' in ARGS)
