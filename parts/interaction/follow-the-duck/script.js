export function mount(root, options = {}) {
  let o = { word: 'Follow', done: 'Following', followers: 50, ducklings: 5, ...options }, W = 0, H = 0, R = 1, G = null, K = null, beat = 0, last = 0, T = 0, near = true, gone = false, following = false, look = null, hold = 0, later = 0, reprint = 0, sig = '', wordCv = [], numCv = null, ducks = [], rings = [], specks = [], hist = [], watch = null, ready = false;
  const q = (k) => root.querySelector('.mt-follow-the-duck__' + k), btn = q('btn'), label = q('label'), say = q('say'), cv = root.querySelector('canvas'), c = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController();
  const bgc = document.createElement('canvas'), dyc = document.createElement('canvas'), grc = document.createElement('canvas'), b = bgc.getContext('2d'), d = dyc.getContext('2d'), probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  const clamp = (v, a, z) => Math.max(a, Math.min(z, v)), lerp = (a, z, t) => a + (z - a) * t, smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 1831565813) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const rgb = (v) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = v; probe.fillRect(0, 0, 1, 1); const a = probe.getImageData(0, 0, 1, 1).data; return [a[0], a[1], a[2]]; };
  const css = (a, al) => (al === undefined || al >= 1 ? 'rgb(' + a[0] + ',' + a[1] + ',' + a[2] + ')' : 'rgba(' + a[0] + ',' + a[1] + ',' + a[2] + ',' + clamp(al, 0, 1).toFixed(3) + ')');
  const lum = (a) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(a[0]) + 0.7152 * f(a[1]) + 0.0722 * f(a[2]); };
  const ratio = (a, z) => { const x = lum(a), y = lum(z); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mixc = (a, z, t) => a.map((v, i) => Math.round(v + (z[i] - v) * t));
  const fmt = (v) => Math.round(v).toLocaleString('en-GB');

  /* ---------- the knife: smooth lines, cut strokes that swell, taper and break ---------- */
  const spline = (p, closed, per) => { const n = p.length, out = [], g = (i) => p[closed ? ((i % n) + n) % n : clamp(i, 0, n - 1)], segs = closed ? n : n - 1; for (let i = 0; i < segs; i++) { const a = g(i - 1), s = g(i), e = g(i + 1), z = g(i + 2); for (let k = 0; k < per; k++) { const t = k / per, t2 = t * t, t3 = t2 * t; out.push([0.5 * (2 * s[0] + (e[0] - a[0]) * t + (2 * a[0] - 5 * s[0] + 4 * e[0] - z[0]) * t2 + (3 * s[0] - a[0] - 3 * e[0] + z[0]) * t3), 0.5 * (2 * s[1] + (e[1] - a[1]) * t + (2 * a[1] - 5 * s[1] + 4 * e[1] - z[1]) * t2 + (3 * s[1] - a[1] - 3 * e[1] + z[1]) * t3)]); } } if (!closed) out.push(p[n - 1]); return out; };
  const ribbon = (pts, wf) => { const n = pts.length, A = [], B = []; for (let i = 0; i < n; i++) { const p = pts[Math.max(0, i - 1)], e = pts[Math.min(n - 1, i + 1)], dx = e[0] - p[0], dy = e[1] - p[1], m = Math.hypot(dx, dy) || 1, w = wf(i / (n - 1), i) / 2; A.push([pts[i][0] - dy / m * w, pts[i][1] + dx / m * w]); B.push([pts[i][0] + dy / m * w, pts[i][1] - dx / m * w]); } return A.concat(B.reverse()); };
  const poly = (g, pts) => { g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };
  const inside = (pts, x, y) => { let v = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const a = pts[i], z = pts[j]; if ((a[1] > y) !== (z[1] > y) && x < (z[0] - a[0]) * (y - a[1]) / (z[1] - a[1]) + a[0]) v = !v; } return v; };
  const line = (a, z, n) => { const out = []; for (let i = 0; i <= n; i++) out.push([lerp(a[0], z[0], i / n), lerp(a[1], z[1], i / n)]); return out; };
  /** A cut line: the knife goes in thin, swells and leaves thin; breaks leave gaps in it. */
  const cut = (pts, w, r, breaks, path, low) => { const n = pts.length; if (n < 3) return; const marks = [0]; for (let i = 0; i < breaks; i++) marks.push(Math.floor((i + 1 + (r() - 0.5) * 0.6) * n / (breaks + 1))); marks.push(n - 1); for (let s = 0; s < marks.length - 1; s++) { const a = marks[s] + (s ? 1 : 0), z = marks[s + 1] - (s < marks.length - 2 ? 1 + Math.floor(r() * 2) : 0); if (z - a < 2) continue; const seg = pts.slice(a, z + 1), sw = w * (0.7 + r() * 0.55), ph = r() * 6.28; poly(path, ribbon(seg, (t) => sw * (low + (1 - low) * Math.pow(Math.sin(Math.PI * clamp(t, 0.03, 0.97)), 0.55)) * (0.88 + 0.12 * Math.sin(t * 21 + ph)))); } };
  const nick = (x, y, ang, len, w, path) => { const e = [x + Math.cos(ang) * len, y + Math.sin(ang) * len], m = [(x + e[0]) / 2 - Math.sin(ang) * len * 0.12, (y + e[1]) / 2 + Math.cos(ang) * len * 0.12]; poly(path, ribbon([[x, y], m, e], (t) => w * Math.sin(Math.PI * clamp(t, 0.05, 0.95)))); };

  /* ---------- colours: four blocks and the paper; the ink follows the paper ---------- */
  const palette = () => { const cs = getComputedStyle(root), g = (n, f) => cs.getPropertyValue(n).trim() || f, paper = rgb(g('--paper', '#f6f6f1')), water = rgb(g('--water', '#2f7f86')), sky = rgb(g('--sky', '#cfe3dc')), dark = [42, 29, 20], light = mixc(paper, [250, 244, 230], 0.92), ink = ratio(paper, dark) >= ratio(paper, light) ? dark : light, night = ink === light; K = { paper, water, sky, ink, night, orange: [238, 122, 34], blend: night ? 'source-over' : 'multiply', letter: ratio(paper, water) >= ratio(ink, water) ? paper : ink }; K.edge = K.letter === paper ? ink : paper; return [paper, water, sky].join(); };

  /* ---------- the ducklings and the mother, cut once, in their own units ---------- */
  const buildDuckling = (seed) => {
    const r = rng(seed), j = (v, a) => v + (r() - 0.5) * (a || 3), S = [[-68, -30], [-52, -41], [-28, -43], [-4, -41], [14, -44], [27, -56], [30, -72], [42, -85], [60, -80], [67, -68], [64, -57], [59, -47], [67, -31], [63, -11], [47, 2], [12, 6], [-28, 5], [-56, -6], [-70, -19]].map((p) => [j(p[0]), j(p[1])]), pts = spline(S, true, 7);
    const D = { sil: new Path2D(), out: new Path2D(), ink: new Path2D(), tint: new Path2D(), beak: new Path2D(), cheek: new Path2D(), ex: j(50, 2), ey: j(-71, 2) };
    poly(D.sil, pts); const o0 = Math.floor(r() * pts.length); cut(pts.slice(o0).concat(pts.slice(0, o0), [pts[o0]]), 5.4, r, 4 + Math.floor(r() * 2), D.out, 0.08);
    cut(spline([[j(-42, 3), -30], [-20, j(-19, 3)], [6, j(-14, 3)], [28, -21], [j(44, 3), -32]], false, 8), 3.4, r, 0, D.ink, 0.08); cut(spline([[-34, -21], [-14, -11], [10, j(-8, 2)]], false, 8), 2.6, r, 0, D.ink, 0.08);
    for (let i = 0; i < 6; i++) { const x = -46 + i * 8.5 + (r() - 0.5) * 3, y = -39 + r() * 3; nick(x, y, 1.75 + (r() - 0.5) * 0.5, 7 + r() * 5, 2.5, D.ink); }
    cut(line([-64, -24], [-73, -30], 4), 2.4, r, 0, D.ink, 0.1); nick(j(44, 2), j(-79, 2), -0.35, 9, 2.3, D.ink);
    poly(D.tint, [[-90, -22], [-44, -15], [-2, -19], [30, -35], [46, -52], [90, -52], [90, -130], [-90, -130]]);
    poly(D.beak, spline([[63, -69], [74, -68.5], [85, -64], [83, -58.5], [71, -57], [63, -58]], true, 5)); cut(spline([[64, -69.5], [76, -69], [87, -64.5], [84, -57.5]], false, 5), 2.5, r, 0, D.ink, 0.15);
    poly(D.cheek, spline([[54, -62], [60, -64], [63, -60], [58, -56], [53, -58]], true, 4));
    return D;
  };
  const buildMother = () => {
    const r = rng(1207), A = [[-312, -166], [-276, -151], [-240, -136], [-200, -130], [-140, -130], [-70, -138], [0, -144], [70, -142], [125, -132], [165, -114], [205, -88], [228, -56], [224, -22], [196, 2], [130, 10], [40, 12], [-50, 11], [-125, 7], [-180, -2], [-225, -24], [-258, -56], [-272, -90], [-268, -116], [-286, -138]], pts = spline(A, true, 8);
    const M = { sil: new Path2D(), cuts: new Path2D(), head: new Path2D(), hcuts: new Path2D(), beak: new Path2D(), bcut: new Path2D(), neckCuts: [], pts };
    poly(M.sil, pts);
    const up = spline([[118, -118], [60, -124], [-20, -124], [-100, -123], [-170, -123], [-226, -124], [-256, -124]], false, 9), lo = spline([[124, -106], [114, -78], [72, -56], [0, -46], [-80, -48], [-160, -64], [-224, -96], [-256, -122]], false, 9), wingPoly = up.concat(lo.slice().reverse());
    cut(up, 3.6, r, 2, M.cuts, 0.1); cut(lo, 6.4, r, 2, M.cuts, 0.12);
    for (let i = 0; i < 8; i++) { const t = 0.5 + i * 0.06, p = lo[Math.floor(t * (lo.length - 1))]; nick(p[0] - 2, p[1] - 3, Math.PI + 0.12 - t * 0.3, 26 + r() * 22, 3.6, M.cuts); }
    for (let i = 0; i < 5; i++) { const f = 0.2 + i * 0.16, pts = []; for (let m = 0; m <= 8; m++) { const t = 0.06 + m * 0.105, a0 = up[Math.floor(t * (up.length - 1))], b0 = lo[Math.floor(t * (lo.length - 1))]; pts.push([lerp(a0[0], b0[0], f * 0.25 + t * 0.2), lerp(a0[1], b0[1], f)]); } cut(spline(pts, false, 5), 2.6, r, 1, M.cuts, 0.1); }
    for (let row = 0; row < 11; row++) { const y = -127 + row * 10.6, dens = Math.pow(0.2 + 0.8 * (row / 10), 1.3); for (let x = -226 + (row % 2) * 11 + r() * 8; x < 200; x += 19 + r() * 9) { if (r() > dens) continue; const px = x + (r() - 0.5) * 8, py = y + (r() - 0.5) * 6, sc = 0.7 + r() * 0.65 + (row > 6 ? 0.2 : 0), an = clamp((-110 - px) / 170, 0, 1) * 0.55; if (!inside(pts, px, py - 16) || !inside(pts, px, py + 6) || !inside(pts, px - 12, py) || !inside(pts, px + 12, py) || inside(wingPoly, px, py)) continue; const rot = (u, v) => [px + (u * Math.cos(-an) - v * Math.sin(-an)) * sc, py + (u * Math.sin(-an) + v * Math.cos(-an)) * sc]; cut(spline([rot(-10, -3.5), rot(-4, 2), rot(4, 2.5), rot(11, -3)], false, 5), 2.1 + row * 0.27, r, 0, M.cuts, 0.1); } }
    for (let i = 0; i < 12; i++) { const x = -196 + i * 34 + r() * 18, y = -8 - r() * 8; cut(spline([[x, y], [x + 16, y - 2.2 + r() * 2], [x + 34 + r() * 24, y + (r() - 0.5) * 2]], false, 6), 3.6, r, 0, M.cuts, 0.1); }
    cut(spline([[-100, -6], [-165, -13], [-212, -38], [-242, -76], [-259, -108]], false, 9), 3.6, r, 2, M.cuts, 0.12);
    for (let i = 0; i < 4; i++) cut(spline([[-205 - i * 6, -128 + i * 2.5], [-250, -140 + i * 3], [-302 + i * 6, -158 + i * 4]], false, 7), 3, r, 0, M.cuts, 0.15);
    const H = spline([[-8, -38], [28, -37], [48, -24], [50, -6], [46, 12], [30, 32], [-2, 40], [-30, 24], [-42, -4], [-34, -28]], true, 7); poly(M.head, H);
    poly(M.beak, spline([[44, -19], [70, -17], [98, -10], [100, 4], [76, 10], [46, 11]], true, 6)); cut(spline([[46, -18], [72, -17], [99, -9], [101, 3]], false, 6), 3.6, r, 0, M.bcut, 0.2);
    cut(spline([[-30, 10], [-6, -2], [22, -2], [46, -10]], false, 6), 2.8, r, 0, M.hcuts, 0.12); cut(spline([[-28, -16], [0, -24], [26, -18], [42, -12]], false, 6), 3, r, 0, M.hcuts, 0.12); cut(spline([[42, 8], [22, 14], [-2, 12], [-26, 4]], false, 6), 2.6, r, 0, M.hcuts, 0.1); cut(spline([[36, 20], [16, 27], [-8, 26], [-24, 18]], false, 6), 2.2, r, 0, M.hcuts, 0.1);
    for (let i = 0; i < 9; i++) M.neckCuts.push([0.08 + i * 0.1 + (r() - 0.5) * 0.04, i % 2 ? 1 : -1, 0.2 + r() * 0.35]);
    return M;
  };
  let M = null, D = [];
  const ensureShapes = () => { if (!M) M = buildMother(); if (!D.length) for (let i = 0; i < 14; i++) D.push(buildDuckling(900 + i * 37)); };

  /* ---------- the layout ---------- */
  const geo = () => {
    const tall = H > W * 1.05, hor = H * (tall ? 0.3 : 0.335), sM = tall ? Math.min(W * 0.0013, H * 0.0009) : Math.min(W * 0.00115, H * 0.002), mcx = W * (tall ? 0.96 : 0.9), mwl = H * (tall ? 0.56 : 0.605), bx = W * (tall ? 0.19 : 0.165), bTop = H * (tall ? 0.4 : 0.375), wlRow = H * (tall ? 0.54 : 0.59);
    const te = [[-W * 0.06, bTop], [bx * 0.3, bTop + H * 0.004], [bx * 0.56, bTop + (wlRow - bTop) * 0.2], [bx * 0.8, bTop + (wlRow - bTop) * 0.62], [bx, wlRow + H * 0.004]];
    const lm = mcx - 262 * sM, xs0 = lm - W * 0.05, xEnd = bx + W * (tall ? 0.07 : 0.07), sd0 = tall ? W * 0.0011 : Math.min(W * 0.00076, H * 0.0013);
    return { tall, hor, sM, mcx, mwl, bx, bTop, wlRow, te, lm, xs0, xEnd, sd0, sunX: W * (tall ? 0.36 : 0.47), sunR: Math.min(W * 0.1, H * (tall ? 0.07 : 0.115)) };
  };
  const bankY = (x) => { const te = G.te; if (x <= te[0][0]) return te[0][1]; for (let i = 1; i < te.length; i++) if (x <= te[i][0]) return lerp(te[i - 1][1], te[i][1], (x - te[i - 1][0]) / (te[i][0] - te[i - 1][0])); return te[te.length - 1][1]; };
  const nTot = () => o.ducklings + (following ? 1 : 0);
  const home = (i) => { const n = Math.max(1, nTot()), sp = clamp((G.xs0 - G.xEnd) / Math.max(1, n - 1), W * 0.018, W * (G.tall ? 0.1 : 0.082)), rise = (G.tall ? 0.07 : 0.046) * H * Math.min(1, (n - 1) / 5); return { x: G.xs0 - i * sp, y: G.wlRow + H * 0.008 - (n > 1 ? rise * i / (n - 1) : 0), k: Math.min(G.sd0, sp * (G.tall ? 2.5 : 1.9) / 135) * (1 - 0.3 * (n > 1 ? i / (n - 1) : 0)) }; };

  /* ---------- the boards: wood grain with knots, and the block that is wiped paler ---------- */
  const makeGrain = () => {
    grc.width = Math.round(W * R); grc.height = Math.round(H * R); const g = grc.getContext('2d'), r = rng(77), w = grc.width, h = grc.height; g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.strokeStyle = '#000';
    const knots = []; for (let i = 0; i < 6; i++) knots.push({ x: r() * w, y: r() * h, sx: (70 + r() * 150) * R, sy: (9 + r() * 22) * R, a: (5 + r() * 9) * R });
    const warp = (x, y, p) => { let v = Math.sin(x * 0.0021 / R + p) * 2.4 * R + Math.sin(x * 0.0067 / R + p * 2.3) * 0.9 * R; for (const k of knots) { const dx = x - k.x, dy = y - k.y; v += (dy >= 0 ? 1 : -1) * k.a * Math.exp(-(dx * dx) / (2 * k.sx * k.sx) - (dy * dy) / (2 * k.sy * k.sy * 4)); } return v; };
    const gap = 2.5 * R; for (let y0 = -4 * R; y0 < h + 4 * R; y0 += gap * (0.55 + r() * 0.9)) { const p = r() * 6.28; let x = -r() * 300 * R; while (x < w) { const run = (70 + r() * 620) * R, a = 0.05 + Math.pow(r(), 2.2) * 0.42; g.globalAlpha = a; g.lineWidth = (0.35 + r() * (r() < 0.12 ? 1.9 : 0.9)) * R; g.beginPath(); for (let px = x; px <= x + run; px += 16 * R) { const yy = y0 + warp(px, y0, p); if (px === x) g.moveTo(px, yy); else g.lineTo(px, yy); } g.stroke(); x += run + (8 + r() * 150) * R; } }
    for (const k of knots) { for (let i = 0; i < 3; i++) { g.globalAlpha = 0.22 - i * 0.04; g.lineWidth = (0.8 + i * 0.3) * R; g.beginPath(); g.ellipse(k.x, k.y, (5 + i * 5) * R * (0.8 + r() * 0.5), (2 + i * 2.2) * R, 0, 0, 7); g.stroke(); } g.globalAlpha = 0.3; g.fillStyle = '#000'; g.beginPath(); g.ellipse(k.x, k.y, 3 * R, 1.3 * R, 0, 0, 7); g.fill(); }
    for (let i = 0; i < w * h / 2600; i++) { g.globalAlpha = 0.25 + r() * 0.5; g.beginPath(); g.ellipse(r() * w, r() * h, (0.4 + r() * r() * 1.6) * R * (r() < 0.5 ? 2.6 : 1), (0.3 + r() * 0.8) * R, 0, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  };
  const wood = (g, gx, gy, gain) => { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = gain; const w = grc.width, h = grc.height; /* each block is another board: the same one turned round, never joined side by side */ if (gx % 2) g.setTransform(-1, 0, 0, 1, w, 0); for (const oy of [0, -h]) g.drawImage(grc, 0, gy % h + oy); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; };
  /** Pigment wiped on the block in strips along the grain: the only gradient a print has, and it stays streaky. */
  const wipe = (g, x0, y0, x1, y1, col, cov, r) => { g.setTransform(1, 0, 0, 1, 0, 0); for (let y = y0; y < y1;) { const hh = Math.max(2, Math.round((1.4 + r() * 2.8) * R)), base = cov((y + hh / 2 - y0) / (y1 - y0)); const sj = (r() - 0.5) * 0.08; let x = x0; while (x < x1) { const len = Math.round((50 + r() * 420) * R); g.fillStyle = css(col, base + sj + (r() - 0.5) * 0.025); g.fillRect(x, y, Math.min(len, x1 - x), Math.min(hh, y1 - y)); x += len; } y += hh; } g.setTransform(R, 0, 0, R, 0, 0); };
  const reed = (path, x, y, h, lean, w, r) => { const top = [x + lean, y - h], mid = [x + lean * 0.35 + (r() - 0.5) * 4, y - h * 0.55], pts = spline([[x, y], mid, top], false, 9); poly(path, ribbon(pts, (t) => w * (1 - t * 0.75))); return top; };
  const blade = (path, x, y, h, bend, w) => { const pts = spline([[x, y], [x + bend * 0.2, y - h * 0.55], [x + bend, y - h]], false, 7); poly(path, ribbon(pts, (t) => w * Math.pow(1 - t, 0.8) + 0.2)); };

  const buildBG = () => {
    const r = rng(5), { hor, te, bx, wlRow } = G; bgc.width = Math.round(W * R); bgc.height = Math.round(H * R); const sc = document.createElement('canvas'); sc.width = bgc.width; sc.height = bgc.height; const s = sc.getContext('2d');
    b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.fillStyle = css(K.paper); b.fillRect(0, 0, bgc.width, bgc.height);
    const layer = (fn, dx, dy, gain, gx, gy) => { s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.clearRect(0, 0, sc.width, sc.height); s.setTransform(R, 0, 0, R, 0, 0); fn(s); wood(s, gx, gy, gain); b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = K.blend; b.drawImage(sc, Math.round(dx * R), Math.round(dy * R)); b.globalCompositeOperation = 'source-over'; };
    const reg = Math.max(1, W * 0.0011);
    /* the sky block: full at the top, wiped paler towards the horizon, with a few long wiped clouds */
    layer((g) => { wipe(g, 0, 0, sc.width, Math.round((hor + 3) * R), K.sky, (t) => 1 - 0.93 * Math.pow(t, 1.25), r); g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.5)'; for (const [cx, cy, rx, ry] of [[0.3, 0.16, 0.2, 0.012], [0.74, 0.07, 0.15, 0.009], [0.52, 0.23, 0.26, 0.011]]) { g.beginPath(); const pts = []; for (let i = 0; i <= 40; i++) { const a = i / 40 * 6.283; pts.push([W * cx + Math.cos(a) * W * rx * (1 + 0.08 * Math.sin(a * 5 + cx * 9)), H * cy + Math.sin(a) * H * ry * (1 + 0.3 * Math.sin(a * 3))]); } poly(g, pts); g.fill(); } }, 0, 0, 0.7, 0, 0);
    /* the orange block: the low sun, and its broken stripe on the water */
    const refl = new Path2D(), rr = rng(31); for (let i = 0; i < 9; i++) { const t = i / 8, y = hor + 5 + t * H * 0.2 + rr() * 4, len = G.sunR * (0.9 + t * 1.7) * (0.6 + rr() * 0.7), x = G.sunX + (rr() - 0.5) * G.sunR * 0.8; cut(spline([[x - len / 2, y], [x, y + (rr() - 0.5) * 2], [x + len / 2, y + (rr() - 0.5) * 2]], false, 6), 2.4 + t * 5, rr, 1, refl, 0.1); }
    layer((g) => { g.save(); g.beginPath(); g.rect(0, 0, W, hor + 1); g.clip(); const rs = rng(17), sunPts = []; for (let i = 0; i < 110; i++) { const a = i / 110 * 6.2832, rr2 = G.sunR * (1 + (rs() - 0.5) * 0.007 + Math.sin(a * 3 + 1) * 0.008); sunPts.push([G.sunX + Math.cos(a) * rr2, hor - G.sunR * 0.18 + Math.sin(a) * rr2]); } g.beginPath(); poly(g, sunPts); g.clip(); wipe(g, Math.round((G.sunX - G.sunR) * R), Math.round((hor - G.sunR * 1.2) * R), Math.round((G.sunX + G.sunR) * R), Math.round((hor + 2) * R), K.orange, (t) => 0.96 - 0.5 * Math.pow(t, 1.1), rng(8)); g.restore(); g.fillStyle = css(K.orange, 0.92); g.fill(refl); }, reg * 1.5, -reg, 0.55, 401, 233);
    /* the water block: wiped paler along the far edge; long loops and rings are cut out of it */
    const cuts = new Path2D(), rw = rng(11); cuts.addPath(refl);
    for (let k = 0; k < 40; k++) { const t = k / 39, y = hor + (H - hor) * (0.025 + Math.pow(t, 1.55) * 0.96), dens = y > H * 0.7 ? 0.45 : 1; for (let m = 0; m < 3; m++) { if (rw() > dens) continue; const len = W * (0.04 + rw() * 0.2) * (0.5 + t * 0.9), x = rw() * W * 1.05 - len * 0.2, amp = 1 + t * 4, yy = y + (rw() - 0.5) * 14 * t; cut(spline([[x, yy], [x + len * 0.3, yy - amp * rw()], [x + len * 0.65, yy + amp * rw()], [x + len, yy + (rw() - 0.5) * 2]], false, 9), 1.6 + t * 4.4, rw, rw() < 0.3 ? 1 : 0, cuts, 0.06); } }
    for (let k = 0; k < 7; k++) { const t = 0.12 + rw() * 0.8, cy = hor + (H - hor) * t * 0.85, rx = W * (0.05 + rw() * 0.13) * (0.5 + t), ry = rx * (0.1 + t * 0.08), cx = rw() * W, a0 = rw() * 6.28; const arcs = 2 + Math.floor(rw() * 2); for (let a = 0; a < arcs; a++) { const st = a0 + a * 6.28 / arcs + rw() * 0.4, ln = 6.28 / arcs * (0.5 + rw() * 0.35), pts = []; for (let i = 0; i <= 18; i++) { const an = st + ln * i / 18; pts.push([cx + Math.cos(an) * rx, cy + Math.sin(an) * ry]); } cut(pts, 1.6 + t * 3.6, rw, 0, cuts, 0.1); } }
    layer((g) => { wipe(g, 0, Math.round(hor * R), sc.width, sc.height, K.water, (t) => 0.1 + 0.9 * smooth(t / 0.55), r); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(cuts); }, reg * 1.2, reg * 0.9, 1, 913, 517);
    /* the key block: far reeds, the bank with its reeds, cut grass */
    layer((g) => {
      g.fillStyle = css(K.ink); const rk = rng(3), P = new Path2D();
      for (const [cx, sp, n] of [[0.24, 0.05, 9], [0.47, 0.045, 7], [0.7, 0.06, 8], [0.9, 0.05, 9]]) for (let i = 0; i < n; i++) { const x = W * (cx + (rk() - 0.5) * sp * 2), hh = 6 + rk() * 16 * (H / 800); blade(P, x, hor + 1, hh, (rk() - 0.5) * 12, 1.5 + rk()); }
      for (let x = W * 0.15; x < W;) { const len = 8 + rk() * rk() * 150; cut(line([x, hor + 1.5], [x + len, hor + 1.5 + (rk() - 0.5)], 6), 1.6 + rk() * 2.2, rk, 0, P, 0.2); x += len + 5 + rk() * 90; }
      g.fill(P);
      const bank = spline(te.concat([[bx * 0.78, wlRow + H * 0.025], [bx * 0.35, wlRow + H * 0.042], [-W * 0.06, wlRow + H * 0.04]]), true, 9); g.beginPath(); poly(g, bank); g.fill();
      const gr = new Path2D(); for (let i = 0; i < 110; i++) { const u = rk(), x = u * bx * 0.95, y = bankY(x) + 3 + rk() * (wlRow - bankY(x)) * 0.7 * (0.2 + u), a = -1.75 + (rk() - 0.5) * 0.8; nick(x, y, a, 12 + rk() * 22, 3.2, gr); } for (let i = 0; i < 7; i++) { const u0 = 0.05 + rk() * 0.3, x0 = bx * u0, yy = bankY(x0) + 10 + i * H * 0.012, pts = []; for (let m = 0; m <= 10; m++) { const x = x0 + m * bx * 0.07; pts.push([x, yy + m * (bankY(x0 + 10 * bx * 0.07) - bankY(x0)) / 10 * 0.5 + Math.sin(m * 1.3 + i) * 2]); } cut(pts, 2.6, rk, 1, gr, 0.1); }
      for (let i = 0; i < 16; i++) { const y = wlRow + H * (0.005 + rk() * 0.032), x = rk() * bx * 0.85; cut(spline([[x, y], [x + 20 + rk() * 30, y - 2 * rk()], [x + 50 + rk() * 50, y + (rk() - 0.5) * 2]], false, 6), 3, rk, 0, gr, 0.1); }
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(gr); g.globalCompositeOperation = 'source-over';
      const rd = new Path2D(), cat = new Path2D(), hh = H * (G.tall ? 0.36 : 0.4);
      for (let i = 0; i < 9; i++) { const x = bx * (0.02 + i * 0.105) + (rk() - 0.5) * 10, by = bankY(x) + 4, h1 = hh * (0.45 + rk() * 0.55) * (i % 3 === 1 ? 0.7 : 1), top = reed(rd, x, by, h1, (rk() - 0.5) * 34 + (i > 5 ? 14 : -8), 3.4 + rk() * 1.4, rk); if (i % 3 === 0) { const a = Math.atan2(top[1] - by, top[0] - x); poly(cat, ribbon(line([top[0] - Math.cos(a) * 34, top[1] - Math.sin(a) * 34], [top[0] - Math.cos(a) * 3, top[1] - Math.sin(a) * 3], 6), (t) => 6.5 * (0.4 + 0.6 * Math.sin(Math.PI * clamp(t * 0.9 + 0.08, 0, 1))))); } else blade(rd, top[0], top[1], 20 + rk() * 16, (rk() < 0.5 ? -1 : 1) * (18 + rk() * 22), 2.3); }
      for (let i = 0; i < 11; i++) { const x = rk() * bx * 1.02, by = bankY(x) + 3; blade(rd, x, by, (G.tall ? 0.05 : 0.07) * H * (0.4 + rk() * 0.9), (rk() - 0.5) * 36, 2 + rk() * 1.2); }
      g.fill(rd); g.fill(cat);
    }, -reg * 0.8, reg * 0.6, 0.42, 157, 811);
    sc.width = sc.height = 0;
  };

  /* ---------- printed words: a cut edge that wobbles, and a key line that sits a hair beside the letters ---------- */
  const wobble = (cnv, amp, seed) => { const r = rng(seed), w = cnv.width, h = cnv.height, t = document.createElement('canvas'); t.width = w; t.height = h; const tg = t.getContext('2d'), g = cnv.getContext('2d'), p1 = r() * 6.28, p2 = r() * 6.28, p3 = r() * 6.28; g.setTransform(1, 0, 0, 1, 0, 0); tg.drawImage(cnv, 0, 0); g.clearRect(0, 0, w, h); for (let y = 0; y < h; y += 2) g.drawImage(t, 0, y, w, 2, Math.round((amp * (Math.sin(y * 0.029 + p1) * 0.55 + Math.sin(y * 0.097 + p2) * 0.3 + (r() - 0.5) * 0.4)) * 2) / 2, y, w, 2); tg.clearRect(0, 0, w, h); tg.drawImage(cnv, 0, 0); g.clearRect(0, 0, w, h); for (let x = 0; x < w; x += 2) g.drawImage(t, x, 0, 2, h, x, Math.round((amp * (Math.sin(x * 0.023 + p3) * 0.5 + Math.sin(x * 0.081 + p1) * 0.3 + (r() - 0.5) * 0.4)) * 2) / 2, 2, h); t.width = t.height = 0; };
  const printText = (str, bx0, by0, bw, bh, stretch, fill, edge, seed, min) => {
    const m0 = document.createElement('canvas').getContext('2d'); m0.font = '200px "Young Serif", serif'; const m = m0.measureText(str), tw = Math.max(1, m.width), asc = m.actualBoundingBoxAscent || 140, dsc = Math.max(0, m.actualBoundingBoxDescent || 0), th = asc + dsc;
    let sx = Math.min(bw / tw, bh / th), sy = Math.min(bh / th, sx * stretch); if (min && sx * 200 < min) { sx = min / 200; sy = Math.min(sy, sx * stretch); if (sy < sx) sy = sx; }
    const pad = Math.ceil(8 * R), cw = Math.ceil(tw * sx * R + pad * 2), ch = Math.ceil(th * sy * R + pad * 2), cnv = document.createElement('canvas'); cnv.width = cw; cnv.height = ch; const g = cnv.getContext('2d'); g.setTransform(sx * R, 0, 0, sy * R, pad, pad + asc * sy * R); g.font = '200px "Young Serif", serif'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
    if (edge) { g.fillStyle = css(edge); g.strokeStyle = css(edge); g.lineWidth = 4.2; g.strokeText(str, 2.1, 1.7); g.fillText(str, 2.1, 1.7); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fillText(str, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = css(fill); g.fillText(str, 0, 0); } else { g.fillStyle = css(fill); g.fillText(str, 0, 0); }
    wobble(cnv, Math.max(0.7, 0.012 * th * sy * R * 0.5), seed);
    return { cv: cnv, x: bx0 - pad / R, y: by0 + (bh - th * sy) / 2 - pad / R, w: cw / R, h: ch / R };
  };
  const countText = () => o.followers + (following ? 1 : 0);
  const layText = () => {
    if (!W || !K) return; const tall = G.tall, wx = W * 0.035, ww = W * 0.93, wy = H * (tall ? 0.63 : 0.625), wh = H * (tall ? 0.37 : 0.375);
    wordCv = [o.word, o.done].map((t, i) => printText(t || ' ', wx, wy, ww, wh, tall ? 2.1 : 1.15, K.letter, K.edge, 40 + i * 7, 0));
    const nx = W * (tall ? 0.3 : 0.2), ny = H * (tall ? 0.065 : 0.08), nh = H * (tall ? 0.13 : 0.17);
    const n = printText(fmt(countText()), nx, ny, W * (tall ? 0.5 : 0.3), nh, 1.05, K.ink, null, 90, 0), sz = Math.max(13, Math.min(H * 0.036, W * 0.035)), cap = printText(countText() === 1 ? 'follower' : 'followers', nx, n.y + n.h - 6, W * 0.4, sz, 1, K.ink, null, 91, 13);
    cap.y = n.y + n.h - 2; numCv = [n, cap];
  };

  /* ---------- the water: rings, wakes, splashes ---------- */
  const ring = (x, y, r0, w, life, speed) => { const r = rng((x * 7 + y * 13 + T * 1000) | 0), arcs = []; const n = 3 + Math.floor(r() * 2), a0 = r() * 6.28; for (let i = 0; i < n; i++) arcs.push([a0 + i * 6.28 / n + (r() - 0.5) * 0.5, 6.28 / n * (0.55 + r() * 0.35)]); rings.push({ x, y, r: r0, w, age: 0, life, speed, arcs }); };
  const fx = (v) => v.toFixed(1);

  /* ---------- the animals ---------- */
  const mo = { ox: 0, oy: 0, vx: 0, vy: 0, ph: -3.3, pv: 0, ring: 0 }, REST = -3.3;
  const mkDuck = (slot, state) => { const r = rng(slot * 53 + 7 + Math.floor(T * 100)); return { slot, state, shape: D[slot % D.length], x: 0, y: 0, vx: 0, vy: 0, k: 1, rot: 0, bob: 0, t: 0, ph: r() * 6.28, lag: 0.13 + slot * 0.075 + r() * 0.05, w: 9 - Math.min(slot, 8) * 0.25 + r() * 1.2, lr: 0, u: 0, leave: false }; };
  const offAt = (t) => { let i = hist.length - 1; while (i > 0 && hist[i][0] > t) i--; const a = hist[i] || [0, 0, 0], z = hist[Math.min(hist.length - 1, i + 1)] || a, f = z[0] > a[0] ? clamp((t - a[0]) / (z[0] - a[0]), 0, 1) : 0; return [lerp(a[1], z[1], f), lerp(a[2], z[2], f)]; };
  const layDucks = () => { ducks = []; const n = nTot(); for (let i = 0; i < n; i++) { const dk = mkDuck(i, 'row'), h = home(i); dk.x = h.x; dk.y = h.y; dk.k = h.k; ducks.push(dk); } hist = [[T, 0, 0]]; Object.assign(mo, { ox: 0, oy: 0, vx: 0, vy: 0, ph: REST, pv: 0 }); rings = []; specks = []; };
  const sp = (s, k, v, t, w, dt) => { s[v] += (w * w * (t - s[k]) - 2 * w * s[v]) * dt; s[k] += s[v] * dt; };
  const headAt = () => { const b = clamp((-0.1 - mo.ph) / 3.15, 0, 1), s = G.sM, hx = lerp(235, 8, b), hy = lerp(-236, -194, b) - Math.sin(b * Math.PI) * 34; return { lx: hx, ly: hy, x: G.mcx + mo.ox + hx * s, y: G.mwl + mo.oy + hy * s, b }; };
  const step = (dt) => {
    let busy = false; const fast = !calm.matches;
    let tx = 0, ty = 0; if (look && fast) { tx = clamp((look.x - G.mcx) * 0.2, -W * 0.075, W * 0.03); ty = clamp((look.y - G.mwl) * 0.22, -H * 0.06, H * 0.06); }
    const ox0 = mo.ox, oy0 = mo.oy; sp(mo, 'ox', 'vx', tx, 4, dt); sp(mo, 'oy', 'vy', ty, 4, dt);
    const hp = headAt(); let tgt = watch || (look && fast ? look : null), ph = REST; if (tgt) { const dx = tgt.x - hp.x, dy = tgt.y - hp.y; if (dx < 0) { const a = Math.atan2(dy, dx); ph = clamp(a > 0 ? a - 6.2832 : a, -3.84, -2.3); } else ph = -3.3 - clamp(dy / 250, -1, 1) * 0.5; if (tgt === watch) ph = clamp(ph, -3.84, -2.6); } if (!fast) { mo.ph = ph = REST; mo.pv = 0; }
    sp(mo, 'ph', 'pv', ph, 7, dt);
    if (Math.abs(mo.vx) + Math.abs(mo.vy) > 6 || Math.abs(mo.ox - tx) > 0.7 || Math.abs(mo.oy - ty) > 0.7 || Math.abs(mo.ph - ph) > 0.004 || Math.abs(mo.pv) > 0.02) busy = true; else { mo.ox = tx; mo.oy = ty; mo.vx = mo.vy = 0; mo.ph = ph; mo.pv = 0; }
    const sM = G.sM, ms = Math.hypot(mo.ox - ox0, mo.oy - oy0) / dt; mo.bob = Math.sin(T * 5.2) * Math.min(1, ms / 70) * sM * 2.2; mo.ring -= dt; if (ms > 20 && mo.ring <= 0) { mo.ring = 0.28; ring(G.mcx + mo.ox - 150 * sM, G.mwl + mo.oy + 6 * sM, 20 * sM, 2.8 * sM, 1.3, 60 * sM); ring(G.mcx + mo.ox - 20 * sM, G.mwl + mo.oy + 6 * sM, 26 * sM, 2.6 * sM, 1.2, 70 * sM); }
    hist.push([T, mo.ox, mo.oy]); while (hist.length > 90 && hist[1][0] < T - 2.5) hist.shift();
    for (let i = ducks.length - 1; i >= 0; i--) {
      const dk = ducks[i], h = home(dk.slot), sx0 = dk.x, sy0 = dk.y; dk.lr -= dt;
      if (dk.state === 'row' || dk.state === 'paddle') {
        const off = offAt(T - dk.lag), tgx = h.x + off[0] * (1 - dk.slot * 0.015), tgy = h.y + off[1] * (1 - dk.slot * 0.015);
        if (dk.state === 'row') { sp2(dk, tgx, tgy, dk.w, dt); dk.k = lerp(dk.k, h.k, Math.min(1, dt * 6)); const v = Math.hypot(dk.vx, dk.vy); if (v > 3 || Math.abs(dk.x - tgx) > 0.6 || Math.abs(dk.y - tgy) > 0.6) busy = true; else { dk.x = tgx; dk.y = tgy; dk.vx = dk.vy = 0; dk.k = h.k; } dk.rot = clamp(dk.vy * 0.0016, -0.12, 0.12); dk.bob = Math.sin(T * 9 + dk.ph) * Math.min(1, v / 60) * 1.4 * dk.k; dk.kick = 0; }
        else { const dx = tgx - dk.x, dy = tgy - dk.y, dist = Math.hypot(dx, dy) || 1, spd = Math.min(W * 0.62, 90 + dist * 4.4); dk.x += dx / dist * Math.min(dist, spd * dt); dk.y += dy / dist * Math.min(dist, spd * dt); dk.k = lerp(dk.k, h.k, Math.min(1, dt * 6)); dk.rot = -0.2 * Math.min(1, dist / 120); dk.bob = Math.sin(T * 27 + dk.ph) * 1.5 * dk.k; dk.kick = 1; busy = true; if (dist < 2.5) { dk.state = 'row'; dk.vx = dk.vy = 0; } if (dk.leave) { dk.state = 'out'; dk.leave = false; } }
        if (dk.state === 'row' && dk.leave) { dk.state = 'out'; dk.leave = false; }
      } else if (dk.state === 'jump') {
        dk.t += dt; busy = true; const u = Math.min(1, dk.t / 0.64), x0 = G.bx * 0.3, y0 = bankY(x0), x1 = G.bx + W * 0.04, y1 = G.wlRow + H * 0.012; dk.x = lerp(x0, x1, u); dk.y = lerp(y0, y1, u * u * 0.5 + u * 0.5) - Math.sin(u * Math.PI) * H * 0.13; dk.k = home(dk.slot).k; dk.rot = lerp(-0.42, 0.42, smooth(u)); dk.bob = 0; dk.kick = 0;
        if (u >= 1) { dk.y = y1; ring(x1, y1, 8 * dk.k, 3.6 * dk.k, 1.2, 150 * dk.k); ring(x1, y1, 3 * dk.k, 3 * dk.k, 0.9, 110 * dk.k); ring(x1 - 5 * dk.k, y1, 2 * dk.k, 2.4 * dk.k, 0.7, 80 * dk.k); for (let s = 0; s < 9; s++) { const a = -1.57 + (s - 4) * 0.3 + (Math.sin(s * 9.3) * 0.1); specks.push({ x: x1 + (s - 4) * 3 * dk.k, y: y1 - 6 * dk.k, vx: Math.cos(a) * (90 + s % 3 * 40) * dk.k, vy: Math.sin(a) * (220 + s % 4 * 50) * dk.k, age: 0, life: 0.42, k: dk.k }); } dk.state = dk.leave ? 'out' : 'paddle'; dk.leave = false; dk.t = 0; }
      } else if (dk.state === 'out') {
        busy = true; const gx = G.bx + W * 0.006, gy = G.wlRow + H * 0.008, dx = gx - dk.x, dist = Math.hypot(dx, gy - dk.y) || 1, spd = W * 0.34; dk.x += dx / dist * Math.min(dist, spd * dt); dk.y += (gy - dk.y) / dist * Math.min(dist, spd * dt); dk.rot = 0.05; dk.bob = Math.sin(T * 20 + dk.ph) * dk.k; dk.kick = 1; dk.k = lerp(dk.k, G.sd0 * 0.9, Math.min(1, dt * 3)); if (dist < 3) { dk.state = 'walk'; dk.u = 0; }
      } else if (dk.state === 'walk') {
        busy = true; dk.u += dt / 1.7; const x1 = G.bx + W * 0.006, x = lerp(x1, -W * 0.09, smooth(clamp(dk.u, 0, 1)) * 0.6 + dk.u * 0.4); dk.x = x; dk.y = bankY(Math.max(x, 0)) + 2 - Math.abs(Math.sin(dk.u * 19)) * 3.5 * dk.k; dk.rot = -0.7 + Math.sin(dk.u * 19) * 0.12; dk.bob = 0; dk.kick = 2; if (dk.u >= 1) ducks.splice(i, 1);
      }
      const sv = Math.hypot(dk.x - sx0, dk.y - sy0) / dt; if ((dk.state === 'row' || dk.state === 'paddle' || dk.state === 'out') && sv > 22 && dk.lr <= 0) { dk.lr = dk.state === 'row' ? 0.36 : 0.1; ring(dk.x - 40 * dk.k, dk.y + 4 * dk.k, 7 * dk.k, 2.3 * dk.k, dk.state === 'row' ? 1 : 0.8, 55 * dk.k * (dk.state === 'row' ? 1 : 1.8)); }
    }
    watch = null; for (const dk of ducks) if (dk.state === 'jump' || dk.state === 'paddle') watch = { x: dk.x, y: dk.y };
    for (let i = rings.length - 1; i >= 0; i--) { const rg = rings[i]; rg.age += dt; rg.r += rg.speed * dt * (1 - rg.age / rg.life * 0.6); if (rg.age >= rg.life) rings.splice(i, 1); else busy = true; }
    for (let i = specks.length - 1; i >= 0; i--) { const sk = specks[i]; sk.age += dt; sk.vy += 900 * sk.k * dt; sk.x += sk.vx * dt; sk.y += sk.vy * dt; if (sk.age >= sk.life) specks.splice(i, 1); else busy = true; }
    if (reprint > 0) { reprint = Math.max(0, reprint - dt * 3.2); busy = true; }
    return busy;
  };
  function sp2(dk, tx, ty, w, dt) { dk.vx += (w * w * (tx - dk.x) - 2 * w * dk.vx) * dt; dk.vy += (w * w * (ty - dk.y) - 2 * w * dk.vy) * dt; dk.x += dk.vx * dt; dk.y += dk.vy * dt; }

  /* ---------- drawing a frame ---------- */
  const frame = () => {
    if (!W || !K || !ready) return; const g = c, P = css(K.paper), ink = css(K.ink), orange = css(K.orange), sM = G.sM;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.drawImage(bgc, 0, 0); g.setTransform(R, 0, 0, R, 0, 0);
    const wc = wordCv[following ? 1 : 0]; if (wc) { const k = reprint * reprint; g.drawImage(wc.cv, wc.x + k * 9, wc.y - k * 6, wc.w, wc.h); }
    if (numCv) { g.globalCompositeOperation = K.blend; for (const n of numCv) g.drawImage(n.cv, n.x - 0.8, n.y + 0.6, n.w, n.h); g.globalCompositeOperation = 'source-over'; }
    /* rings */
    const rp = new Path2D(); for (const rg of rings) { const t = rg.age / rg.life, w = rg.w * Math.pow(1 - t, 0.85); if (w < 0.3) continue; const ry = rg.r * 0.2, k = 1 - 0.55 * t; for (const a of rg.arcs) { const pts = [], len = a[1] * k; for (let i = 0; i <= 14; i++) { const an = a[0] + len * i / 14; pts.push([rg.x + Math.cos(an) * rg.r, rg.y + Math.sin(an) * ry]); } poly(rp, ribbon(pts, (u) => w * Math.pow(Math.sin(Math.PI * clamp(u, 0.03, 0.97)), 0.6))); } }
    g.fillStyle = P; g.fill(rp);
    /* the animals, far to near: a paper reserve under each on the page, the key and orange blocks on the second sheet */
    d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = 'source-over'; d.clearRect(0, 0, dyc.width, dyc.height); d.setTransform(R, 0, 0, R, 0, 0);
    const order = ducks.slice().sort((a, z) => z.slot - a.slot || (a.state === 'walk' ? -1 : 1));
    for (const dk of order) {
      const S = dk.shape, xf = (gg) => { gg.translate(dk.x, dk.y + dk.bob); gg.rotate(dk.rot); gg.scale(dk.k, dk.k); };
      if (dk.state !== 'walk' && dk.state !== 'jump') { g.save(); g.fillStyle = P; const lp = new Path2D(), lk = dk.k, v = Math.hypot(dk.vx, dk.vy); g.translate(dk.x, dk.y); for (const sd of [-1, 1]) { const x0 = sd * 66 * lk, len = (26 + (dk.state === 'row' ? 0 : 34)) * lk; cut(spline([[x0, 3 * lk], [x0 + sd * len * 0.5, 2.2 * lk], [x0 + sd * len, 3.6 * lk]], false, 6), 3 * lk, rng(dk.slot * 5 + (sd > 0 ? 1 : 2)), 0, lp, 0.08); } if (dk.kick) { const sw = Math.sin(T * 30 + dk.ph); cut(line([-50 * lk, 8 * lk], [(-95 - sw * 12) * lk, (12 + sw * 3) * lk], 5), 2.6 * lk, rng(3), 0, lp, 0.1); } g.fill(lp); g.restore(); }
      g.save(); xf(g); g.translate(0.9, 0.7); g.fillStyle = P; g.fill(S.sil); g.fill(S.beak); g.restore();
      d.save(); xf(d); d.globalCompositeOperation = 'destination-out'; d.fillStyle = '#000'; d.fill(S.sil); d.globalCompositeOperation = 'source-over';
      d.save(); d.clip(S.sil); d.translate(1.8, -1.2); d.fillStyle = css(K.orange, 0.5); d.fill(S.tint); d.restore();
      d.save(); d.translate(1.5, -1); d.fillStyle = orange; d.fill(S.beak); d.fillStyle = css(K.orange, 0.85); d.fill(S.cheek); if (dk.kick === 1 || dk.kick === 2) { const sw = dk.kick === 2 ? Math.sin(dk.u * 19) : Math.sin(T * 30 + dk.ph); d.fillStyle = orange; d.beginPath(); d.ellipse(12 + sw * 8, 12 + (dk.kick === 2 ? 2 : 0), 10, 3.2, 0, 0, 7); d.ellipse(-16 - sw * 8, 12 + (dk.kick === 2 ? 2 : 0), 10, 3.2, 0, 0, 7); d.fill(); } d.restore();
      d.fillStyle = ink; d.fill(S.out); d.fill(S.ink); d.beginPath(); d.arc(S.ex, S.ey, 3.6, 0, 7); d.fill(); d.globalCompositeOperation = 'destination-out'; d.beginPath(); d.arc(S.ex + 1.2, S.ey - 1.3, 1.1, 0, 7); d.fill(); d.restore();
    }
    /* splashes */
    if (specks.length) { const sp3 = new Path2D(); for (const sk of specks) { const t = sk.age / sk.life, l = Math.hypot(sk.vx, sk.vy) * 0.035, a = Math.atan2(sk.vy, sk.vx); nick(sk.x - Math.cos(a) * l, sk.y - Math.sin(a) * l, a, l, 3 * sk.k * (1 - t), sp3); } d.fillStyle = ink; d.fill(sp3); }
    drawMother(g);
    d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = 'destination-out'; d.globalAlpha = 0.85; for (const ox of [0, -grc.width]) for (const oy of [0, -grc.height]) d.drawImage(grc, 333 * R + ox, 101 * R + oy); d.globalAlpha = 1; d.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = K.blend; g.drawImage(dyc, -Math.round(W * 0.0006 * R + 0.5 * R), Math.round(0.6 * R)); g.globalCompositeOperation = 'source-over';
  };
  const drawMother = (g) => {
    const s = G.sM, x = G.mcx + mo.ox, y = G.mwl + mo.oy + mo.bob, ink = css(K.ink), P = css(K.paper), hd = headAt(), f = mo.ph, flip = clamp(Math.cos(f) / 0.32, -1, 1), fl = Math.abs(flip) < 0.14 ? (flip < 0 ? -0.14 : 0.14) : flip;
    const bx = 150, by = -96, hx = hd.lx, hy = hd.ly, dirx = Math.cos(f), diry = Math.sin(f), p2 = [hx + lerp(-80, 62, hd.b), hy - lerp(0, 72, hd.b)], p1 = [bx + lerp(70, 20, hd.b), by - lerp(150, 160, hd.b)], neck = []; for (let i = 0; i <= 16; i++) { const t = i / 16, u = 1 - t; neck.push([(u * u * u * bx + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * hx) * s + x, (u * u * u * by + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * hy) * s + y]); }
    const np = new Path2D(); poly(np, ribbon(neck, (t) => (74 - 34 * t) * s));
    const lapP = new Path2D(), rl = rng(8); for (let i = 0; i < 11; i++) { const lx = -250 + i * 52 + rl() * 20; cut(spline([[lx, 13 + rl() * 3], [lx + 30, 10 + rl() * 3], [lx + 60 + rl() * 20, 12 + rl() * 3]], false, 6), 3.8, rl, 0, lapP, 0.1); }
    g.save(); g.fillStyle = P; g.translate(x, y); g.scale(s, s); g.translate(0.9, 0.7); g.fill(M.sil); g.restore(); g.save(); g.fillStyle = P; g.translate(0.9, 0.7); g.fill(np); g.translate(hd.x - 0.9, hd.y - 0.7); g.rotate(f); g.scale(s, s * fl); g.fill(M.head); g.fill(M.beak); g.restore();
    g.save(); g.fillStyle = P; g.translate(x, y); g.scale(s, s); g.fill(lapP); g.restore();
    d.save(); d.globalCompositeOperation = 'destination-out'; d.fillStyle = '#000'; d.save(); d.translate(x, y); d.scale(s, s); d.fill(M.sil); d.restore(); d.fill(np); d.save(); d.translate(hd.x, hd.y); d.rotate(f); d.scale(s, s * fl); d.fill(M.head); d.restore(); d.globalCompositeOperation = 'source-over';
    d.fillStyle = ink; d.save(); d.translate(x, y); d.scale(s, s); d.fill(M.sil); d.restore(); d.fill(np);
    const nk = new Path2D(), r = rng(19); for (const c0 of M.neckCuts) { const i = Math.floor(c0[0] * 16), a = neck[i], z = neck[Math.min(16, i + 1)], an = Math.atan2(z[1] - a[1], z[0] - a[0]) + 1.57 * c0[1] * 0.6, wd = (74 - 34 * c0[0]) * s; nick(a[0] - Math.cos(an) * wd * 0.05, a[1] - Math.sin(an) * wd * 0.05, an + (c0[1] > 0 ? 0 : 3.14), wd * (0.2 + c0[2] * 0.3), 3.2 * s, nk); }
    d.save(); d.translate(hd.x, hd.y); d.rotate(f); d.scale(s, s * fl); d.fill(M.head); d.restore();
    d.globalCompositeOperation = 'destination-out'; d.fillStyle = '#000'; d.fill(nk); d.save(); d.translate(x, y); d.scale(s, s); d.fill(M.cuts); d.restore(); d.save(); d.translate(hd.x, hd.y); d.rotate(f); d.scale(s, s * fl); d.fill(M.hcuts); d.beginPath(); d.arc(22, -6, 8.2, 0, 7); d.fill(); d.restore();
    d.globalCompositeOperation = 'source-over'; d.save(); d.translate(hd.x, hd.y); d.rotate(f); d.scale(s, s * fl); d.fillStyle = ink; d.beginPath(); d.arc(24.5, -5.5, 4.4, 0, 7); d.fill(); d.translate(1.8 * 1, -1.2); d.fillStyle = css(K.orange); d.fill(M.beak); d.translate(-1.8, 1.2); d.fillStyle = ink; d.fill(M.bcut); d.restore();
  };

  /* ---------- the loop and the parts that talk to the page ---------- */
  const tick = (ms) => { beat = 0; const dt = Math.min(0.033, Math.max(0, ms - last) / 1000 || 0.016); last = ms; T += dt; const live = step(dt); frame(); if (live && near && !gone) beat = requestAnimationFrame(tick); };
  const wake = () => { if (!W || !ready) return; if (calm.matches) { settle(); return; } if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  const settle = () => { cancelAnimationFrame(beat); beat = 0; rings = []; specks = []; for (const dk of ducks.slice()) { if (dk.state === 'out' || dk.state === 'walk') ducks.splice(ducks.indexOf(dk), 1); else if (dk.state !== 'row') dk.state = 'row'; } for (const dk of ducks) { const h = home(dk.slot); dk.x = h.x; dk.y = h.y; dk.k = h.k; dk.vx = dk.vy = 0; dk.rot = dk.bob = dk.kick = 0; } Object.assign(mo, { ox: 0, oy: 0, vx: 0, vy: 0, ph: REST, pv: 0, bob: 0 }); hist = [[T, 0, 0]]; reprint = 0; frame(); };
  const press = () => {
    if (!ready) return; following = !following; btn.setAttribute('aria-pressed', following ? 'true' : 'false'); const n = countText(); say.textContent = (following ? o.done : o.word) + '. ' + fmt(n) + (n === 1 ? ' follower' : ' followers');
    if (following) { const dk = mkDuck(o.ducklings, calm.matches ? 'row' : 'jump'), h = home(o.ducklings); dk.x = h.x; dk.y = h.y; dk.k = h.k; ducks.push(dk); } else { const dk = ducks.find((e) => e.slot === o.ducklings && (e.state === 'row' || e.state === 'paddle' || e.state === 'jump')); if (dk) { if (calm.matches) ducks.splice(ducks.indexOf(dk), 1); else if (dk.state === 'jump') dk.leave = true; else { dk.state = 'out'; dk.lr = 0; } } }
    reprint = calm.matches ? 0 : 1; layText(); if (calm.matches) settle(); else wake(); root.dispatchEvent(new CustomEvent('mt-follow', { bubbles: true, detail: { following, followers: n, ducklings: nTot() } }));
  };
  const at = (e) => { const r = root.getBoundingClientRect(), k = r.width / (W || 1) || 1; return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k }; };
  const on = (el, k, f) => el.addEventListener(k, f, { signal: stop.signal });
  on(btn, 'pointermove', (e) => { look = at(e); clearTimeout(hold); wake(); }); on(btn, 'pointerdown', (e) => { look = at(e); clearTimeout(hold); wake(); });
  on(btn, 'pointerleave', () => { look = null; wake(); }); for (const k of ['pointerup', 'pointercancel']) on(btn, k, (e) => { if (e.pointerType === 'touch') { clearTimeout(hold); hold = setTimeout(() => { look = null; wake(); }, 700); } });
  on(btn, 'click', press);
  const build = () => { if (!W || !H) return; G = geo(); R = Math.min(2, devicePixelRatio || 1, Math.sqrt(5.6e6 / (W * H))); ensureShapes(); sig = palette(); cv.width = dyc.width = Math.round(W * R); cv.height = dyc.height = Math.round(H * R); makeGrain(); buildBG(); layText(); layDucks(); ready = true; frame(); };
  const rebuildSoon = () => { cancelAnimationFrame(later); later = requestAnimationFrame(() => { later = 0; if (!gone) { const wasFollowing = following; build(); if (wasFollowing !== following) following = wasFollowing; } }); };
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || (w === W && h === H)) return; W = w; H = h; build(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } }), watchStyle = new MutationObserver(() => { if (W && ready) { const s = palette(); if (s !== sig) build(); } });
  label.textContent = o.word || 'Follow';
  document.fonts.load('400 100px "Young Serif"', 'Follow Following 0123456789').then(() => { if (!gone) { size.observe(root); eye.observe(root); watchStyle.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); } });
  return {
    update(v) { const was = { ...o }; o = { ...o, ...v }; label.textContent = o.word || 'Follow'; if (o.ducklings !== was.ducklings || o.followers !== was.followers) { if (W && ready) { layDucks(); layText(); frame(); } } else if (o.word !== was.word || o.done !== was.done) { if (W && ready) { layText(); frame(); } } if (W && ready) { const s = palette(); if (s !== sig) rebuildSoon(); } },
    destroy() { gone = true; stop.abort(); clearTimeout(hold); cancelAnimationFrame(beat); cancelAnimationFrame(later); size.disconnect(); eye.disconnect(); watchStyle.disconnect(); btn.setAttribute('aria-pressed', 'false'); say.textContent = ''; cv.width = bgc.width = dyc.width = grc.width = 0; },
  };
}
