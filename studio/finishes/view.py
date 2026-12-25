# Composite hardware pictures over the floor colour into one sheet. $PY studio/finishes/view.py out.jpg a.png b.png ...
import numpy as np, zlib, struct, subprocess, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from maps import png
def read(p):
    d = open(p, 'rb').read(); i = 8; idat = b''; 
    while i < len(d):
        n, t = struct.unpack('>I4s', d[i:i + 8]); c = d[i + 8:i + 8 + n]; i += 12 + n
        if t == b'IHDR': w, h, bd, ct = struct.unpack('>IIBB', c[:10])
        if t == b'IDAT': idat += c
    ch = {6: 4, 2: 3, 0: 1}[ct]; bpp = ch * (bd // 8); raw = np.frombuffer(zlib.decompress(idat), np.uint8); st = w * bpp; out = np.zeros((h, st), np.uint8); prev = np.zeros(st, np.int32)
    for y in range(h):
        row = raw[y * (st + 1):(y + 1) * (st + 1)]; f = row[0]; r = row[1:].astype(np.int32)
        if f == 0: cur = r
        elif f == 1:
            cur = r.copy()
            for x in range(bpp, st): cur[x] = (cur[x] + cur[x - bpp]) & 255
        elif f == 2: cur = (r + prev) & 255
        elif f == 3:
            cur = r.copy()
            for x in range(st): cur[x] = (cur[x] + (((cur[x - bpp] if x >= bpp else 0) + prev[x]) >> 1)) & 255
        else:
            cur = r.copy()
            for x in range(st):
                a = cur[x - bpp] if x >= bpp else 0; b = prev[x]; c = prev[x - bpp] if x >= bpp else 0; pp = a + b - c; pa, pb, pc = abs(pp - a), abs(pp - b), abs(pp - c)
                cur[x] = (cur[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        out[y] = cur; prev = cur
    return out.reshape(h, w, ch)
out = sys.argv[1]; ims = []
for p in sys.argv[2:]:
    a = read(p).astype(np.float32); bg = np.array([201, 204, 202], np.float32)
    if a.shape[2] == 4: al = a[..., 3:4] / 255; a = a[..., :3] * al + bg * (1 - al)
    ims.append(a)
H = max(i.shape[0] for i in ims); W = sum(i.shape[1] for i in ims) + 8 * len(ims); S = np.full((H, W, 3), 201, np.float32); x = 0
for i in ims: S[:i.shape[0], x:x + i.shape[1]] = i[..., :3]; x += i.shape[1] + 8
png('/tmp/_v.png', S.clip(0, 255).astype(np.uint8)); subprocess.run(['sips', '-s', 'format', 'jpeg', '/tmp/_v.png', '--out', out], capture_output=True); print(S.shape)
