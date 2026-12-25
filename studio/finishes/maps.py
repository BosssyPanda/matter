# MATTER finish maps: seamless colour / height / roughness, 1024 px, periodic by construction (FFT noise, wrapped Voronoi).
# Run with Blender's bundled python (has numpy):  PY studio/finishes/maps.py [names...]
import numpy as np, zlib, struct, os, sys, json, subprocess
N = 1024
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PNG = os.path.join(ROOT, '.cache/studio/maps'); WEB = os.path.join(ROOT, 'public/assets/finishes')
os.makedirs(PNG, exist_ok=True); os.makedirs(WEB, exist_ok=True)
def rng(s): return np.random.default_rng(s)
def hx(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255
FY, FX = np.meshgrid(np.fft.fftfreq(N), np.fft.fftfreq(N), indexing='ij'); KR = np.sqrt(FX ** 2 + FY ** 2)
YS, XS = (np.mgrid[0:N, 0:N].astype(np.float32) + 0.5)
def sstep(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fnoise(seed, beta=2.0, lo=0.0, hi=0.5):
    """Periodic power-law noise, std 1, band limited (cycles per pixel)."""
    F = np.fft.fft2(rng(seed).standard_normal((N, N))); k = np.maximum(KR, 1 / N)
    f = k ** (-beta / 2) * sstep(KR, lo * 0.7, lo * 1.0 + 1e-9) * (1 - sstep(KR, hi, hi * 1.4 + 1e-9)) if lo > 0 else k ** (-beta / 2) * (1 - sstep(KR, hi, hi * 1.4))
    f[0, 0] = 0; o = np.fft.ifft2(F * f).real.astype(np.float32); return o / o.std()
def aniso(seed, sx, sy):
    """Streaky noise: long along x (cutoff sx cycles/px), fine along y (sy)."""
    F = np.fft.fft2(rng(seed).standard_normal((N, N))); f = np.exp(-(FX / sx) ** 2 - (FY / sy) ** 2); f[0, 0] = 0
    o = np.fft.ifft2(F * f).real.astype(np.float32); return o / o.std()
def cells(G, seed, jit=0.95):
    """Wrapped Voronoi on a G x G torus. Returns nearest-cell id, distance to centre, exact distance to the cell edge."""
    r = rng(seed); cs = N / G
    jx = 0.5 + (r.random((G, G), np.float32) - 0.5) * jit; jy = 0.5 + (r.random((G, G), np.float32) - 0.5) * jit
    gi = np.floor(YS / cs).astype(np.int32); gj = np.floor(XS / cs).astype(np.int32)
    best = np.full((N, N), 1e9, np.float32); bx = np.zeros((N, N), np.float32); by = np.zeros((N, N), np.float32); bid = np.zeros((N, N), np.int32)
    nb = []
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            ci, cj = gi + a, gj + b; px = (cj + jx[ci % G, cj % G]) * cs; py = (ci + jy[ci % G, cj % G]) * cs
            d = (px - XS) ** 2 + (py - YS) ** 2; nb.append((px, py, d)); m = d < best
            best = np.where(m, d, best); bx = np.where(m, px, bx); by = np.where(m, py, by); bid = np.where(m, (ci % G) * G + (cj % G), bid)
    edge = np.full((N, N), 1e9, np.float32)
    for px, py, d in nb:
        L = np.hypot(px - bx, py - by); e = np.where(L > 1e-3, (d - best) / (2 * np.maximum(L, 1e-3)), 1e9); edge = np.minimum(edge, e)
    return dict(id=bid, d1=np.sqrt(best), edge=edge, ux=XS - bx, uy=YS - by, cs=cs, G=G, seed=seed)
def crand(c, seed): return rng(seed).random(c['G'] * c['G'], dtype=np.float32)[c['id']]
def grad(h): return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2, (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
def normal(h, s=1.0):
    """OpenGL tangent normal map from a height in pixels. Returns uint8 and RMS slope."""
    gx, gy = grad(h * s); n = np.stack([-gx, gy, np.ones_like(h)], -1); rms = float(np.sqrt((gx ** 2 + gy ** 2).mean()))
    n /= np.linalg.norm(n, axis=-1, keepdims=True); return ((n * 0.5 + 0.5) * 255 + 0.5).astype(np.uint8), rms
def put(col, mask, c): return col * (1 - mask[..., None]) + np.asarray(c, np.float32) * mask[..., None]
def lumv(col, v): return col * (1 + v)[..., None]

def basalt():
    col = hx('#26282A') * (1 + .16 * fnoise(1, 2.2, hi=.03) + .20 * fnoise(2, 1.5, lo=.03, hi=.15) + .22 * fnoise(3, .8, lo=.1, hi=.5))[..., None]
    h = 1.2 * fnoise(4, 2.0, hi=.05) + .8 * fnoise(5, 1.2, lo=.05, hi=.4); rough = .62 + .08 * fnoise(6, 1.5, hi=.1)
    c = cells(210, 7); m = (crand(c, 8) < .16) * sstep(c['edge'] - .25 * crand(c, 9), 0, 1)  # pale crystals
    col = put(col, m * .85, hx('#80858A') * (.8 + .4 * crand(c, 10))[..., None]); rough -= .25 * m; h = h + .8 * m
    for G, p, rmin, rmax, sd in ((96, .10, 1.5, 4.2, 20), (40, .05, 3.5, 8, 30)):  # vesicle pores
        c = cells(G, sd); rad = rmin + (rmax - rmin) * crand(c, sd + 1); on = crand(c, sd + 2) < p
        d = c['d1']; pore = on * sstep(rad - d, -.5, .8); rim = on * sstep(d - rad, -.5, .8) * (1 - sstep(d - rad, 1.2, 2.6))
        col = put(col, pore * .85, hx('#0B0C0D')); col = lumv(col, .9 * rim); h = h - 5 * pore * (1 - d / (rad + 1)).clip(0, 1) ** .5 + 1.2 * rim; rough = rough * (1 - pore) + .95 * pore
    return col, h, rough, 1.0
def enamel(hexa, seed):
    col = hx(hexa) * (1 + .008 * fnoise(seed, 2, hi=.05)[..., None]); col = col * (1 + .006 * fnoise(seed + 1, 1.5, lo=.03, hi=.3))[..., None]
    peel = fnoise(seed + 2, 3.0, lo=.025, hi=.11) * .75 + fnoise(seed + 3, 2.0, lo=.06, hi=.2) * .25
    h = 1.8 * peel + .5 * fnoise(seed + 4, 2.5, hi=.02); rough = .16 + .035 * peel + .02 * fnoise(seed + 5, 2, hi=.03)
    c = cells(48, seed + 6, 1.0); on = (crand(c, seed + 7) < .012); rad = 1.2 + 1.8 * crand(c, seed + 8)  # rare pin-holes
    pin = on * sstep(rad - c['d1'], -.5, .8); rim = on * sstep(c['d1'] - rad, -.5, .5) * (1 - sstep(c['d1'] - rad, 1, 2.5))
    col = put(col, pin * .55, hx(hexa) * .35); col = lumv(col, .08 * rim); h = h - 6 * pin + 1.2 * rim; rough = rough * (1 - pin) + .45 * pin
    return col, h, rough, 1.0
def brushed():
    s1 = aniso(1, .004, .45); s2 = aniso(2, .012, .30); s3 = aniso(3, .002, .12); band = fnoise(4, 2.4, hi=.01)
    st = .55 * s1 + .35 * s2 + .25 * s3
    col = hx('#A4A9AD') * (1 + .075 * st + .035 * band)[..., None]
    sc = aniso(5, .0015, .5); scr = np.clip(sc - 2.3, 0, 3)  # a few longer scratches
    col = lumv(col, .10 * scr * np.sign(fnoise(6, 1, hi=.01)))
    h = .55 * s1 + .35 * s2 + .5 * scr * -1 + .3 * s3; rough = .30 + .05 * s1 + .03 * s2 + .05 * scr
    return col, h, rough, 1.0
def granite():
    base = hx('#B9BBB8'); lum = 1 + .025 * fnoise(1, 2.2, hi=.05) + .035 * fnoise(2, 1.3, lo=.05, hi=.5)
    col = base * lum[..., None]; h = .5 * fnoise(3, 1.5, lo=.05, hi=.5); rough = .42 + .04 * fnoise(4, 2, hi=.1)
    kinds = [('#232325', .32), ('#58595C', .08), ('#EEEDE8', .24), ('#D6CEC1', .12), ('#B79B8E', .08), ('#1D1E1F', .06), ('#8E9193', .12)]
    for G, p, gap, sd in ((128, .25, (.35, 1.5), 40), (170, .24, (.3, 1.0), 50), (256, .20, (.2, .7), 60)):
        c = cells(G, sd); on = crand(c, sd + 1) < p; k = crand(c, sd + 2); ins = gap[0] + (gap[1] - gap[0]) * crand(c, sd + 3)
        m = on * sstep(c['edge'] - ins, 0, 1.0); acc = 0; cum = np.cumsum([w for _, w in kinds]); cum = cum / cum[-1]; lo = 0
        for (hc, _), hi in zip(kinds, cum):
            sel = (k >= lo) & (k < hi); lo = hi; col = put(col, m * sel * .93, hx(hc) * (.92 + .16 * crand(c, sd + 4))[..., None] if False else hx(hc))
        h = h + .6 * m * (crand(c, sd + 5) - .5); rough = rough + .1 * m * (crand(c, sd + 6) - .5)
    return col, h, rough, 1.0
def terrazzo():
    cement = hx('#D8D5CD'); col = cement * (1 + .018 * fnoise(1, 2, hi=.05) + .03 * fnoise(2, 1.2, lo=.05, hi=.5))[..., None]
    h = .5 * fnoise(3, 1.4, lo=.05, hi=.5); rough = .50 + .04 * fnoise(4, 2, hi=.1)
    stones = ['#F1EFE9', '#2C2D2F', '#B4553B', '#4E6C57', '#D3A34B', '#6E8190', '#DBA8A2', '#8A8D90']
    # big first so smaller chips fill only the gaps between them
    taken = np.zeros((N, N), bool)
    for G, p, gap, sd in ((14, .25, (2, 6), 100), (26, .38, (1.5, 4.5), 110), (46, .5, (1, 3), 120), (80, .55, (.7, 2), 130), (128, .55, (.6, 1.5), 140)):
        c = cells(G, sd, 1.0); on = crand(c, sd + 1) < p; k = (crand(c, sd + 2) * len(stones)).astype(int).clip(0, len(stones) - 1)
        ins = gap[0] + (gap[1] - gap[0]) * crand(c, sd + 3); body = on & ((c['edge'] - ins) > 0)
        hit = np.bincount(c['id'][taken & body], minlength=G * G) if taken.any() else np.zeros(G * G, int)
        keep = (hit[c['id']] == 0); on = on & keep; m = on * sstep(c['edge'] - ins, 0, 1.0)
        tone = (.9 + .2 * crand(c, sd + 4)); ang = crand(c, sd + 5) * 6.28; vein = .05 * np.sin((c['ux'] * np.cos(ang) + c['uy'] * np.sin(ang)) * .12 + 7 * crand(c, sd + 6))
        for i, sc in enumerate(stones): col = put(col, m * (k == i), hx(sc))
        col = col * (1 + m * (tone - 1 + vein))[..., None]
        h = h + .8 * m; rough = rough - .22 * m; taken |= on & ((c['edge'] - ins) > -2.5)
        gapline = on * sstep(1.3 - np.abs(c['edge'] - ins + .6), 0, 1) * (1 - m); col = lumv(col, -.10 * gapline); h = h - 1.5 * gapline
    return col, h, rough, 1.0
def rubber(base, seed, flecks=True, mott=.04, pebble=1.0):
    col = hx(base) * (1 + mott * fnoise(seed, 2, hi=.03) + .06 * fnoise(seed + 1, 1.2, lo=.1, hi=.5))[..., None]
    h = pebble * (.9 * fnoise(seed + 2, .6, lo=.12, hi=.5) + .7 * fnoise(seed + 3, 1.6, lo=.04, hi=.2)); rough = .86 + .05 * fnoise(seed + 4, 1.5, lo=.05, hi=.4)
    if flecks:
        for sd, hc, p in ((seed + 10, '#1437C8', .10), (seed + 20, '#DE2A17', .075)):
            c = cells(300, sd, 1.0); on = crand(c, sd + 1) < p; rad = 1.1 + 1.0 * crand(c, sd + 2); m = on * sstep(rad - c['d1'], -.4, .7)
            col = put(col, m * .95, hx(hc) * (.8 + .3 * crand(c, sd + 3))[..., None]); rough = rough * (1 - m) + .6 * m
    if flecks:
        c = cells(260, seed + 30, 1.0); m = (crand(c, seed + 31) < .14) * sstep(1.0 + .8 * crand(c, seed + 32) - c['d1'], -.4, .7); col = put(col, m * .8, hx('#3A3D40'))  # dusty filler grains
    return col, h, rough, 1.0
def oxide():
    col, h, rough, s = rubber('#8E3324', 400, False, .05, 1.2)
    c = cells(220, 401, 1.0); on = crand(c, 402) < .05; m = on * sstep(.9 + .5 * crand(c, 403) - c['d1'], -.4, .7)  # tan filler specks
    col = put(col, m * .6, hx('#B8826A')); mold = np.abs(fnoise(404, 2.5, lo=.003, hi=.02)); col = lumv(col, -.05 * sstep(1 - mold, .85, 1))
    return col, h, rough, 1.0
def concrete():
    col = hx('#C9CCCA') * (1 + .008 * fnoise(1, 2.4, hi=.03) + .018 * fnoise(2, 1.8, lo=.02, hi=.12) + .035 * fnoise(3, .8, lo=.1, hi=.5))[..., None]
    h = 2.5 * fnoise(4, 2.6, hi=.03) + 1.2 * fnoise(5, 1.5, lo=.03, hi=.3) + .9 * fnoise(6, .8, lo=.12, hi=.5); rough = .86 + .05 * fnoise(7, 1.6, lo=.03, hi=.3)
    for G, p, rmin, rmax, sd in ((128, .09, .9, 2.8, 20), (48, .05, 2.2, 5.5, 30)):  # pores
        c = cells(G, sd); on = crand(c, sd + 1) < p; rad = rmin + (rmax - rmin) * crand(c, sd + 2); d = c['d1']
        pore = on * sstep(rad - d, -.5, .7); rim = on * sstep(d - rad, -.5, .6) * (1 - sstep(d - rad, 1, 2.4))
        col = put(col, pore * .8, hx('#5A605E')); col = lumv(col, .05 * rim); h = h - 4 * pore + .6 * rim; rough = rough - .08 * pore
    # long pour marks: wrapped, slightly wandering lines with a hairline step
    r = rng(50); wob = fnoise(51, 2.8, hi=.01); wob2 = fnoise(52, 2.8, hi=.012)
    for i, (y0, kx, ph, amp) in enumerate(((190, 1, .4, 24), (565, 2, 1.9, 14), (820, 1, 3.3, 30))):
        yl = y0 + amp * np.sin(2 * np.pi * kx * XS / N + ph) + 9 * wob; dist = YS - yl
        fade = .35 + .65 * sstep(fnoise(60 + i, 2.5, hi=.006), -.7, .8); line = np.exp(-(dist / 1.1) ** 2) * fade
        shade = np.exp(-(dist / 5.0) ** 2) * fade; col = lumv(col, -.07 * line - .02 * shade); h = h - 2.2 * line + 1.0 * np.tanh(dist / 2.5) * np.exp(-(dist / 9) ** 2) * fade; rough = rough + .05 * shade
    trow = aniso(70, .02, .003); h = h + .6 * trow; col = lumv(col, .012 * trow)
    return col, h, rough, 1.0

# ---- helpers for the five reworked finishes (sparse Voronoi, stamped blobs, colour ramps) ----
def cells2(G, seed, keep=1.0, R=1, jit=1.0, warp=None):
    """Wrapped Voronoi from a random subset of a G x G jittered grid (keep < 1 gives crystals of very different size). Search radius R cells."""
    r = rng(seed); cs = N / G
    jx = 0.5 + (r.random((G, G), np.float32) - 0.5) * jit; jy = 0.5 + (r.random((G, G), np.float32) - 0.5) * jit; alive = r.random((G, G)) < keep
    X = XS if warp is None else XS + warp[0]; Y = YS if warp is None else YS + warp[1]
    gi = np.floor(Y / cs).astype(np.int32); gj = np.floor(X / cs).astype(np.int32)
    best = np.full((N, N), 1e9, np.float32); bx = np.zeros((N, N), np.float32); by = np.zeros((N, N), np.float32); bid = np.zeros((N, N), np.int32)
    offs = [(a, b) for a in range(-R, R + 1) for b in range(-R, R + 1)]
    def nbr(a, b):
        ci, cj = gi + a, gj + b; wi, wj = ci % G, cj % G; px = (cj + jx[wi, wj]) * cs; py = (ci + jy[wi, wj]) * cs
        return px, py, np.where(alive[wi, wj], (px - X) ** 2 + (py - Y) ** 2, 1e12).astype(np.float32), wi * G + wj
    for a, b in offs:
        px, py, d, i = nbr(a, b); m = d < best; best = np.where(m, d, best); bx = np.where(m, px, bx); by = np.where(m, py, by); bid = np.where(m, i, bid)
    edge = np.full((N, N), 1e9, np.float32)
    for a, b in offs:
        px, py, d, i = nbr(a, b); L = np.hypot(px - bx, py - by); ok = (L > 1e-3) & (d < 1e11); edge = np.minimum(edge, np.where(ok, (d - best) / (2 * np.maximum(L, 1e-3)), 1e9))
    return dict(id=bid, d1=np.sqrt(best), edge=edge, ux=X - bx, uy=Y - by, bx=bx, by=by, cs=cs, G=G, seed=seed)
def cr2(c, seed): return rng(seed).random(c['G'] * c['G'], dtype=np.float32)[c['id']]
def ramp(t, stops):
    """Piecewise-linear colour ramp: stops = [(t, '#hex'), ...] -> (N, N, 3)."""
    ts = [s[0] for s in stops]; cs = np.array([hx(s[1]) for s in stops]); return np.stack([np.interp(t, ts, cs[:, k]).astype(np.float32) for k in range(3)], -1)
def smooth(a, px):
    """Periodic gaussian blur by FFT (sigma in pixels)."""
    return np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * px) ** 2 * KR ** 2)).real.astype(np.float32)
def stamp(seed, n, rmin, rmax, stretch=(1, 1), ang=(0, 6.283), fn=None):
    """Drops n elliptical blobs at random places on the torus. fn(q, dx, dy, k) gets the normalised radius q (1 at the rim), the offset from the centre and the blob's random number."""
    r = rng(seed)
    for k in range(n):
        cx, cy = r.random() * N, r.random() * N; a = rmin + (rmax - rmin) * r.random() ** 2; s = stretch[0] + (stretch[1] - stretch[0]) * r.random(); th = ang[0] + (ang[1] - ang[0]) * r.random()
        ex = int(a * max(s, 1) * 1.6) + 3; ys = np.arange(int(cy) - ex, int(cy) + ex + 1); xs = np.arange(int(cx) - ex, int(cx) + ex + 1)
        dx = (xs[None, :] + .5 - cx) * np.ones((len(ys), 1)); dy = (ys[:, None] + .5 - cy) * np.ones((1, len(xs))); u = dx * np.cos(th) + dy * np.sin(th); v = -dx * np.sin(th) + dy * np.cos(th)
        q = np.sqrt((u / (a * s)) ** 2 + (v / a) ** 2); fn(q.astype(np.float32), dx.astype(np.float32), dy.astype(np.float32), r.random(), (ys % N)[:, None], (xs % N)[None, :], u, v, a)
def lap(h): return (np.roll(h, 1, 0) + np.roll(h, -1, 0) + np.roll(h, 1, 1) + np.roll(h, -1, 1) - 4 * h)

def glass_green():
    """Thick cast bottle glass: slow waves that throw the sun in lines, a body that is deeper green where the glass is thick, light caught inside where the waves focus it, a few stretched bubbles."""
    w1 = fnoise(1, 3.2, lo=.0018, hi=.008); w2 = fnoise(2, 2.8, lo=.004, hi=.016); wave = w1 + .5 * w2
    thk = np.clip(.5 + .22 * (.7 * fnoise(3, 3.0, hi=.008) + .5 * w1), 0, 1)
    thin = hx('#2FA872'); col = np.stack([np.power(np.clip(thin[k], 1e-3, 1), 1 + 1.7 * thk) for k in range(3)], -1).astype(np.float32)
    L = lap(smooth(wave, 2.5)); L = L / L.std(); focus = sstep(L, 1.2, 3.0) * sstep(fnoise(4, 2.4, hi=.01), -.6, .8)  # lines of light where a wave is a lens
    col = col + (hx('#7DE6B0') * .10)[None, None, :] * focus[..., None]
    cord = np.exp(-(fnoise(5, 2.6, lo=.003, hi=.014) / .10) ** 2); col = col * (1 + .10 * cord)[..., None]  # faint drawn cords
    h = 7.0 * wave + .25 * fnoise(6, 1.8, lo=.02, hi=.07); rough = .05 + .01 * fnoise(7, 2, hi=.05)
    light = np.array([-.7, -.7], np.float32)
    def bub(q, dx, dy, k, yy, xx, u, v, a):
        m = sstep(1.0 - q, -.02, .10); ring = sstep(q, .62, .93) * (1 - sstep(q, .99, 1.10)); side = np.clip((dx * light[0] + dy * light[1]) / (a * 2 + 1e-3) * .5 + .5, 0, 1)
        c = col[yy, xx]; c = c * (1 + .30 * m[..., None]) + np.asarray(hx('#BFF5D8'), np.float32) * (.45 * ring * (.15 + .85 * side))[..., None]
        c = c * (1 - .35 * (m * sstep(.55 - q, 0, .5)))[..., None]; col[yy, xx] = np.where(((m > 0) | (ring > 0))[..., None], c, col[yy, xx]); h[yy, xx] -= 1.2 * m * (1 - q ** 2).clip(0, 1)
    stamp(11, 9, 3.5, 8.0, (1.0, 2.4), (.8, 1.2), bub); stamp(12, 3, 10.0, 17.0, (1.0, 2.4), (.8, 1.2), bub)
    return col, h, rough, 1.0
def smoked():
    """Black glass: deep, faintly green-blue, one long soft window reflected across it and bent by slow roller waves."""
    w = fnoise(1, 3.0, lo=.0015, hi=.008) + .4 * fnoise(2, 2.6, lo=.004, hi=.02)
    deep = np.clip(1 + .20 * fnoise(3, 2.6, hi=.01) + .08 * fnoise(4, 2.0, lo=.006, hi=.05), .4, 1.9)
    col = (hx('#0B0F12') * np.array([.8, 1.1, 1.0], np.float32))[None, None, :] * deep[..., None] * (1 + .30 * sstep(fnoise(5, 2.4, lo=.002, hi=.012), .6, 2.2))[..., None]
    u = (XS + YS) / N + .05 * w; u = u - np.floor(u); v = (XS - YS) / N
    pane = sstep(u - .24, 0, .08) * (1 - sstep(u - .60, 0, .10)); mull = 1 - .5 * np.exp(-((u - .42) / .007) ** 2); along = .8 + .2 * np.cos(2 * np.pi * (v + .1))
    glare = pane * mull * along; col = col + np.asarray(hx('#9DB2C4'), np.float32) * (.20 * glare)[..., None]
    sc = aniso(7, .003, .45); sc2 = np.roll(aniso(8, .45, .003), 17, 0); hair = np.clip(sc - 2.6, 0, 2) + np.clip(sc2 - 2.7, 0, 2); col = lumv(col, 3.0 * hair)
    h = 9 * w - 1.0 * hair; rough = .05 + .012 * fnoise(9, 2, hi=.05) + .10 * hair
    return col, h, rough, 1.0
def blackrubber():
    """Moulded rubber crumb: fine even granules, a dull sheen on their lit sides, a few tiny coloured flecks."""
    c = cells2(110, 201, 1.0, 1, .9); gr = cr2(c, 202); r1 = cr2(c, 203)
    rad = c['cs'] * (.46 + .08 * r1); dome = np.sqrt(np.clip(1 - (c['d1'] / rad) ** 2, 0, 1)); gap = sstep(c['edge'], .5, 2.0)
    col = hx('#161718') * ((.75 + .55 * gr) * (1 + .04 * fnoise(204, 2, hi=.03)))[..., None]; col = col * (.5 + .5 * gap)[..., None]
    for sd, hc, p in ((210, '#E8321C', .024), (220, '#2350E8', .020), (230, '#E2B040', .012), (240, '#30B29E', .010), (250, '#D5D7D2', .014)):
        on = cr2(c, sd) < p; m = on * sstep(.95 - c['d1'] / rad, 0, .25); col = put(col, m * .97, hx(hc) * (.85 + .3 * cr2(c, sd + 1))[..., None])
    h = 1.0 * dome * (.7 + .3 * cr2(c, 206)) * gap + .3 * fnoise(207, 1.4, lo=.05, hi=.3) + .4 * fnoise(208, 2.4, hi=.02); rough = .66 + .06 * cr2(c, 209) - .10 * dome + .04 * fnoise(210, 1.5, lo=.05, hi=.4)
    return col, h, rough, 1.0
def weathered():
    """Corten: dense fine warm rust, soft mottling, water runs, a few brighter scabs."""
    m1 = fnoise(1, 2.6, hi=.012); m2 = fnoise(2, 2.2, lo=.008, hi=.05); m3 = fnoise(3, 1.7, lo=.03, hi=.2); t = .32 * m1 + .34 * m2 + .30 * m3
    col = ramp(t, [(-1.6, '#3C2217'), (-.75, '#58321F'), (0, '#7A4326'), (.75, '#93502C'), (1.5, '#AA5C31'), (3, '#BF6F37')])
    fine = fnoise(4, .5, lo=.08, hi=.5); c = cells2(120, 5, 1.0, 1, .9); gr = cr2(c, 6)  # sandy grain, 2 px
    col = lumv(col, .12 * fine + .16 * (gr - .5) * 2)
    run = np.clip(aniso(7, .09, .0025) - .8, 0, 3) * sstep(fnoise(8, 2.4, hi=.012), -.6, 1.0); run2 = np.clip(aniso(9, .05, .0016) - 1.0, 0, 3) * sstep(fnoise(10, 2.4, hi=.01), -.2, 1.2)
    runs = np.clip(.7 * run + .8 * run2, 0, 1.5); col = lumv(col, -.28 * runs) * np.array([1, .98, .96], np.float32)
    h = 1.3 * fine + .9 * (gr - .5) + .5 * m3 + .4 * m2; rough = .80 + .05 * fine - .05 * runs
    wx = fnoise(11, 2.0, lo=.01, hi=.09); wy = fnoise(12, 2.0, lo=.01, hi=.09)
    def scab(q, dx, dy, k, yy, xx, u, v, a):
        q = q * (1 + .25 * wx[yy, xx]); m = sstep(1 - q, -.05, .12); rim = sstep(q, .9, 1.05) * (1 - sstep(q, 1.15, 1.6)); side = np.clip((dx * -.7 + dy * -.7) / (a * 2) * .5 + .5, 0, 1)
        c = col[yy, xx]; tone = hx('#D2823F') * (.82 + .35 * k) * (.8 + .3 * side)[..., None]; c = c * (1 - .72 * m[..., None]) + tone * (.72 * m[..., None]); c = c * (1 - .38 * rim)[..., None]
        col[yy, xx] = c; h[yy, xx] += 3.6 * m + .8 * m * side - 1.2 * rim
    stamp(13, 14, 8.0, 19.0, (1.0, 1.7), (0, 6.28), scab)
    return col, h, rough, 1.0
def galvanised():
    """Hot-dip zinc spangle: crystals of very different size, each a slightly different grey and tilt, feathery inside, no outlines."""
    big = cells2(15, 31, .8, 2, 1.0); mid = cells2(34, 32, .7, 2, 1.0)
    use_big = fnoise(33, 2.0, hi=.01) > .0
    def pick(k): return np.where(use_big, big[k], mid[k])
    ux, uy = pick('ux'), pick('uy'); d1 = pick('d1'); edge = pick('edge')
    rb = lambda sd: np.where(use_big, cr2(big, sd), cr2(mid, sd + 50))
    ang = rb(34) * 6.283; tone = .85 + .27 * rb(35) ** .9
    u = ux * np.cos(ang) + uy * np.sin(ang); w = -ux * np.sin(ang) + uy * np.cos(ang)
    dend = (np.sin(w * (.20 + .16 * rb(36)) + 2.5 * fnoise(37, 2, hi=.01)) * .5 + .5); feather = fnoise(38, 1.2, lo=.02, hi=.18)
    ray = np.abs(np.sin(np.arctan2(uy, ux) * 5 + rb(39) * 6.28)) ** 2
    col = np.ones((N, N, 3), np.float32) * hx('#9AA2A6') * (np.array([.97, 1.0, 1.04], np.float32) + .035 * (rb(46) - .5)[..., None] * np.array([-1, 0, 1], np.float32))
    col = col * (tone * (1 + .05 * (dend - .5) + .035 * feather + .04 * (ray - .4) * sstep(d1, 3, 40)))[..., None]
    col = lumv(col, .03 * fnoise(40, 1.0, lo=.1, hi=.5) + .015 * fnoise(41, 2, hi=.04))
    tx, ty = rb(42) - .5, rb(43) - .5; cs = np.where(use_big, big['cs'], mid['cs'])
    h = 14 * (tx * ux + ty * uy) / cs + .5 * (dend - .5) + .4 * feather + .15 * fnoise(44, 1.0, lo=.1, hi=.5)
    rough = .34 + .12 * rb(45) + .03 * feather
    return col, h, rough, 1.0
FIN = {'basalt': (basalt, '#26282A'), 'signal-red-enamel': (lambda: enamel('#DE2A17', 100), '#DE2A17'), 'brushed-steel': (brushed, '#A4A9AD'),
       'pale-granite': (granite, '#B9BBB8'), 'bottle-green-glass': (glass_green, '#0F5A41'), 'terrazzo': (terrazzo, '#D8D5CD'),
       'smoked-glass': (smoked, '#101316'), 'black-rubber': (blackrubber, '#141516'), 'cobalt-enamel': (lambda: enamel('#1437C8', 300), '#1437C8'),
       'oxide-rubber': (oxide, '#8E3324'), 'weathered-steel': (weathered, '#7A4326'), 'galvanised-steel': (galvanised, '#9BA3A6'), 'concrete': (concrete, '#C9CCCA')}
SLOPE = {'basalt': .5, 'signal-red-enamel': .085, 'cobalt-enamel': .085, 'brushed-steel': .12, 'pale-granite': .16, 'bottle-green-glass': .10, 'terrazzo': .10, 'smoked-glass': .12,
         'black-rubber': .55, 'oxide-rubber': .45, 'weathered-steel': .30, 'galvanised-steel': .13, 'concrete': .20}  # target RMS slope (tangent) of each normal map
def png(path, a):
    a = np.ascontiguousarray(a); h, w = a.shape[:2]; c = 1 if a.ndim == 2 else a.shape[2]
    raw = np.concatenate([np.zeros((h, 1), np.uint8), a.reshape(h, -1)], 1).tobytes(); ch = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    open(path, 'wb').write(b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, {1: 0, 3: 2}[c], 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw, 6)) + ch(b'IEND', b''))
def build(name):
    fn, target = FIN[name]; col, h, rough, _ = fn(); col = np.clip(col, 0, 1); t = hx(target)
    for _ in range(0 if name == 'terrazzo' else 4):  # mean colour of the map equals the finish colour (terrazzo: the cement is the colour)
        col = np.clip(col * (t / np.maximum(col.reshape(-1, 3).mean(0), 1e-4)), 0, 1)
    h = h - h.mean(); rms0 = normal(h, 1.0)[1]; nrm, rms = normal(h, SLOPE[name] / rms0); np.save(f'{PNG}/{name}-h.npy', h.astype(np.float16)); rough = np.clip(rough, .02, 1)
    c8 = (col * 255 + .5).astype(np.uint8); r8 = (rough * 255 + .5).astype(np.uint8)
    png(f'{PNG}/{name}-color.png', c8); png(f'{PNG}/{name}-normal.png', nrm); png(f'{PNG}/{name}-rough.png', r8)
    for k, q in (('color', 90), ('normal', 94), ('rough', 88)):
        subprocess.run(['cwebp', '-quiet', '-q', str(q), f'{PNG}/{name}-{k}.png', '-o', f'{WEB}/{name}-{k}.webp'], check=True)
    m = (c8.reshape(-1, 3).mean(0)).round(1)
    print(f'{name:20s} mean {m} target {(t * 255).round(0)} slopeRMS {rms:.3f} rough {rough.mean():.2f}', flush=True)
if __name__ == '__main__':
    for n in (sys.argv[1:] or FIN): build(n)
