# Reads the shipped tiles, writes index.json, the contact sheet and the seam-check sheet. Run with Blender's python:  $PY studio/finishes/report.py
import numpy as np, subprocess, json, os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from maps import png, ROOT, FIN
WEB = f'{ROOT}/public/assets/finishes'; C = f'{ROOT}/.cache/studio'
LIB = {'basalt': 'typography', 'signal-red-enamel': 'colour', 'brushed-steel': 'layout', 'pale-granite': 'materials', 'bottle-green-glass': 'imagery', 'terrazzo': 'backgrounds', 'smoked-glass': 'effects',
       'black-rubber': 'ui-components', 'cobalt-enamel': 'motion', 'oxide-rubber': 'interaction', 'weathered-steel': 'art-direction', 'galvanised-steel': 'usability', 'concrete': 'floor'}
LAB = {'basalt': 'Basalt', 'signal-red-enamel': 'Signal red enamel', 'brushed-steel': 'Brushed steel', 'pale-granite': 'Pale granite', 'bottle-green-glass': 'Bottle-green glass', 'terrazzo': 'Terrazzo', 'smoked-glass': 'Smoked glass',
       'black-rubber': 'Black rubber', 'cobalt-enamel': 'Cobalt enamel', 'oxide-rubber': 'Oxide rubber', 'weathered-steel': 'Weathered steel', 'galvanised-steel': 'Galvanised steel', 'concrete': 'Concrete'}
def ppm(path):
    subprocess.run(['dwebp', '-quiet', '-ppm', path, '-o', '/tmp/_f.ppm'], check=True); d = open('/tmp/_f.ppm', 'rb').read(); parts = d.split(b'\n', 3); w, h = map(int, parts[1].split()); return np.frombuffer(parts[3], np.uint8).reshape(h, w, 3)
def lin(v): v = np.asarray(v, float) / 255; return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)
def Y(rgb): l = lin(rgb); return .2126 * l[0] + .7152 * l[1] + .0722 * l[2]
def cr(a, b): a, b = Y(a), Y(b); hi, lo = max(a, b), min(a, b); return (hi + .05) / (lo + .05)
W_, B_ = (0xf4, 0xf5, 0xf2), (0x10, 0x11, 0x12); idx = []; thumbs = {}; seams = {}
for n in FIN:
    a = ppm(f'{WEB}/{n}.webp'); m = a.reshape(-1, 3).astype(np.float64).mean(0); mi = tuple(int(round(x)) for x in m)
    cw, cb = cr(W_, mi), cr(B_, mi); ink, c = ('#f4f5f2', cw) if cw >= cb else ('#101112', cb)
    idx.append(dict(name=n, label=LAB[n], color='#%02x%02x%02x' % mi, ink=ink, contrast=round(float(c), 2), library=LIB[n], tile=f'/assets/finishes/{n}.webp',
                    map=dict(color=f'/assets/finishes/{n}-color.webp', normal=f'/assets/finishes/{n}-normal.webp', rough=f'/assets/finishes/{n}-rough.webp')))
    thumbs[n] = a.reshape(400, 4, 400, 4, 3).mean((1, 3)).astype(np.uint8); seams[n] = np.roll(thumbs[n], (200, 200), (0, 1))
    # seam error: difference across the wrap edge vs. difference between neighbouring columns inside
    f = a.astype(np.float32); edge = np.abs(f[:, 0] - f[:, -1]).mean(); inner = np.abs(f[:, 800] - f[:, 801]).mean(); edgev = np.abs(f[0] - f[-1]).mean(); innerv = np.abs(f[800] - f[801]).mean()
    print(f'{n:20s} avg {idx[-1]["color"]} ink {ink} contrast {c:.2f}  seam jump x {edge:.2f} (inner {inner:.2f})  y {edgev:.2f} (inner {innerv:.2f})')
json.dump(idx, open(f'{WEB}/index.json', 'w'), indent=1)
def sheet(d, path, cols=5):
    g = 8; rows = -(-len(d) // cols); S = np.full((rows * (400 + g) + g, cols * (400 + g) + g, 3), 24, np.uint8)
    for i, n in enumerate(FIN): r, c = divmod(i, cols); S[g + r * (400 + g):g + r * (400 + g) + 400, g + c * (400 + g):g + c * (400 + g) + 400] = d[n]
    png('/tmp/_s.png', S); subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '88', '/tmp/_s.png', '--out', path], capture_output=True)
sheet(thumbs, f'{C}/finishes-sheet.jpg'); sheet(seams, f'{C}/finishes-seams.jpg'); print('order', list(FIN))
