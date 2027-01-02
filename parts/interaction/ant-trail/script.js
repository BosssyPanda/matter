/** Follows the pointer over `root` (a finger too). step(seconds, hand) runs for every picture while something moves and returns true when it has come to rest; hand = { x, y, in, down, over }. */
function follow(root, step, { press, lift, start } = {}) {
  const hand = { x: 0, y: 0, in: false, down: false, over: null, W: 0, H: 0 }, stop = new AbortController(), on = (t, f, o) => root.addEventListener(t, f, { signal: stop.signal, ...o }), still = matchMedia('(prefers-reduced-motion: reduce)'); let beat = 0, last = 0, near = true, gone = false, late = 0, rest = 0;
  const tick = (ms) => { beat = 0; const dt = Math.min(.05, Math.max(0, ms - last) / 1000 || .016); last = ms; if (!step(dt, hand) && near && !gone) beat = requestAnimationFrame(tick); }, settle = () => { for (let i = 0; i < 45 && !gone; i++) if (step(1 / 30, hand)) break; }, /* no movement wanted: wait until the pointer stands still, then show the end at once */ wake = () => { if (still.matches) { clearTimeout(rest); rest = setTimeout(settle, hand.in ? 90 : 0); return; } if (!beat && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  const away = () => { hand.in = false; hand.down = false; root.removeAttribute('data-hand'); wake(); };
  const put = (e) => { clearTimeout(late); const r = root.getBoundingClientRect(); hand.x = e.clientX - r.x; hand.y = e.clientY - r.y; hand.over = e.target; if (!hand.in) { hand.in = true; root.setAttribute('data-hand', ''); start?.(hand); } wake(); };
  on('pointermove', put); on('pointerdown', (e) => { put(e); hand.down = true; press?.(hand, e); }); for (const t of ['pointerup', 'pointercancel']) on(t, (e) => { hand.down = false; lift?.(hand); if (e.pointerType === 'touch') { clearTimeout(late); late = setTimeout(away, 2200); } wake(); }); on('pointerleave', (e) => { if (e.pointerType === 'touch') return; lift?.(hand); away(); });
  const size = new ResizeObserver(() => { hand.W = root.clientWidth; hand.H = root.clientHeight; wake(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); }); size.observe(root); eye.observe(root);
  return { hand, wake, still, destroy() { gone = true; clearTimeout(late); clearTimeout(rest); stop.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); root.removeAttribute('data-hand'); } };
}
/** A canvas as sharp as the screen, drawn in page pixels. */
const sheet = (cv, clear = true) => { const p = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, g = cv.getContext('2d'); if (cv.width !== Math.round(w * p) || cv.height !== Math.round(h * p)) { cv.width = Math.round(w * p); cv.height = Math.round(h * p); } g.setTransform(p, 0, 0, p, 0, 0); if (clear) g.clearRect(0, 0, w, h); return { g, w, h, p }; };
const rnd = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

/* ---------- small helpers ---------- */
const TAU = Math.PI * 2;
const sat = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const mixn = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const prng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
/** A smooth closed or open curve through the points (Catmull-Rom). A point with a third entry is a sharp corner. */
function spline(pts, closed, per = 5) {
  const q = []; for (const p of pts) { q.push(p); if (p[2]) q.push(p); }
  const n = q.length, at = (i) => (closed ? q[((i % n) + n) % n] : q[Math.max(0, Math.min(n - 1, i))]), out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2); if (b === c) continue;
    for (let k = 0; k < per; k++) { const t = k / per, t2 = t * t, t3 = t2 * t; out.push([.5 * (2 * b[0] + (c[0] - a[0]) * t + (2 * a[0] - 5 * b[0] + 4 * c[0] - d[0]) * t2 + (3 * b[0] - a[0] - 3 * c[0] + d[0]) * t3), .5 * (2 * b[1] + (c[1] - a[1]) * t + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * t2 + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * t3)]); }
  }
  if (!closed) out.push([q[n - 1][0], q[n - 1][1]]);
  return out;
}
/** A half outline from the front tip on the axis to the rear tip on the axis, mirrored into a whole one. */
const sym = (half) => half.concat(half.slice(1, -1).reverse().map((p) => [p[0], -p[1], p[2]]));
const inPoly = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const segD = (x, y, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? sat(((x - ax) * dx + (y - ay) * dy) / l) : 0; return Math.hypot(x - ax - dx * t, y - ay - dy * t); };
const polyD = (x, y, P, closed = true) => { let m = 1e9; for (let i = 0, n = P.length; i < (closed ? n : n - 1); i++) { const a = P[i], b = P[(i + 1) % n], d = segD(x, y, a[0], a[1], b[0], b[1]); if (d < m) m = d; } return m; };
/** Points spaced evenly along a path. */
function resample(P, step, closed) {
  const n = P.length, m = closed ? n : n - 1, seg = []; let len = 0;
  for (let i = 0; i < m; i++) { const a = P[i], b = P[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); seg.push(l); len += l; }
  if (!len) return [P[0].slice(0, 2)];
  const cnt = Math.max(closed ? 3 : 1, Math.round(len / step)), N = closed ? cnt : cnt + 1, out = []; let si = 0, acc = 0;
  for (let k = 0; k < N; k++) { const target = (k * len) / cnt; while (si < m - 1 && acc + seg[si] < target) { acc += seg[si]; si++; } const a = P[si], b = P[(si + 1) % n], t = seg[si] ? (target - acc) / seg[si] : 0; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  return out;
}
const ellipse = (cx, cy, rx, ry, n = 28) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * TAU) * rx, cy + Math.sin((i / n) * TAU) * ry]);
/** A limb lying along +x: a rounded strip from width w0 to w1, bowed a little. */
function limb(len, w0, w1, bow = 0) {
  const top = [], bot = [], n = 8, cy = (x) => bow * len * Math.sin((Math.PI * x) / len);
  for (let i = 0; i <= n; i++) { const x = (len * i) / n, w = mixn(w0, w1, i / n) / 2; top.push([x, cy(x) - w]); bot.push([x, cy(x) + w]); }
  const w1h = w1 / 2, w0h = w0 / 2;
  return [...top, [len + w1h * .7, -w1h * .5], [len + w1h, 0], [len + w1h * .7, w1h * .5], ...bot.reverse(), [-w0h * .7, w0h * .5], [-w0h, 0], [-w0h * .7, -w0h * .5]];
}
/** A blurred bit mask of a shape, to ask "is this point covered?" in one look. */
function maskOf(inside, box, grow) {
  const x0 = Math.floor(box[0] - grow - 2), y0 = Math.floor(box[1] - grow - 2), w = Math.ceil(box[2] - box[0] + grow * 2 + 5), h = Math.ceil(box[3] - box[1] + grow * 2 + 5), a = new Uint8Array(w * h), b = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) a[j * w + i] = inside(x0 + i + .5, y0 + j + .5) ? 1 : 0;
  const g = Math.round(grow);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let v = 0; for (let d = -g; d <= g && !v; d++) { const ii = i + d; if (ii >= 0 && ii < w && a[j * w + ii]) v = 1; } b[j * w + i] = v; }
  const c = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let v = 0; for (let d = -g; d <= g && !v; d++) { const jj = j + d; if (jj >= 0 && jj < h && b[jj * w + i]) v = 1; } c[j * w + i] = v; }
  return { x0, y0, w, h, d: c };
}
const hit = (m, x, y) => { const i = Math.floor(x - m.x0), j = Math.floor(y - m.y0); return i >= 0 && j >= 0 && i < m.w && j < m.h && m.d[j * m.w + i] === 1; };

/** The ink dot maker. Every dot has the same size (radius r). Close together where the tone is dark, far apart where it is light, and the contours are rows of closer dots. */
function* stipple(S, r, seed) {
  const rand = prng(seed), s0 = 1.78 * r, cs = 2.18 * r, [bx0, by0, bx1, by1] = S.box, cell = s0, gw = Math.ceil((bx1 - bx0) / cell) + 8, gh = Math.ceil((by1 - by0) / cell) + 8, cells = new Array(gw * gh), X = [], Y = [], RR = [], FX = [];
  const ci = (x) => Math.max(0, Math.min(gw - 1, Math.floor((x - bx0) / cell) + 4)), cj = (y) => Math.max(0, Math.min(gh - 1, Math.floor((y - by0) / cell) + 4));
  const near = (x, y, rad) => { const i0 = ci(x - rad), i1 = ci(x + rad), j0 = cj(y - rad), j1 = cj(y + rad); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = cells[j * gw + i]; if (!c) continue; for (let m = 0; m < c.length; m++) { const n = c[m], dx = X[n] - x, dy = Y[n] - y, t = .5 * (rad + RR[n]); if (dx * dx + dy * dy < t * t) return true; } } return false; };
  const put = (x, y, rad, fixed) => { const n = X.length; X.push(x); Y.push(y); RR.push(rad); FX.push(fixed); const k = cj(y) * gw + ci(x); (cells[k] ||= []).push(n); };
  for (const c of S.contours || []) {
    const kk = c.k || 1;
    if (c.cand) { for (let i = 0; i < c.cand.length; i++) { const [x, y] = c.cand[i]; if (!near(x, y, cs * .98)) put(x, y, cs, true); if (i % 800 === 799) yield; } continue; }
    for (const p of resample(c.pts, cs * kk, c.closed)) { const x = p[0] + (rand() - .5) * .16 * r, y = p[1] + (rand() - .5) * .16 * r; if (!near(x, y, cs * .8 * kk)) put(x, y, cs, true); }
  }
  const h = .6 * s0, nx = Math.ceil((bx1 - bx0) / h), ny = Math.ceil((by1 - by0) / h);
  for (let pass = 0; pass < 3; pass++) {
    const list = []; for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) list.push(bx0 + (i + rand()) * h, by0 + (j + rand()) * h);
    const n = list.length / 2; for (let i = n - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0, ax = list[2 * i], ay = list[2 * i + 1]; list[2 * i] = list[2 * j]; list[2 * i + 1] = list[2 * j + 1]; list[2 * j] = ax; list[2 * j + 1] = ay; }
    for (let i = 0; i < n; i++) {
      const x = list[2 * i], y = list[2 * i + 1]; if (near(x, y, s0) || !S.inside(x, y)) continue;
      const ed = S.edge(x, y), d = S.tone(x, y, ed); if (d < .06) continue;
      const rad = s0 / Math.sqrt(d > 1 ? 1 : d); if (!near(x, y, rad)) put(x, y, rad, false);
      if (i % 600 === 599) yield;
    }
  }
  // two gentle relaxations, so that the dots sit evenly and do not clump
  for (let it = 0; it < 2; it++) {
    const N = X.length, dx = new Float32Array(N), dy = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      if (FX[i]) continue; const i0 = ci(X[i] - 2 * RR[i]), i1 = ci(X[i] + 2 * RR[i]), j0 = cj(Y[i] - 2 * RR[i]), j1 = cj(Y[i] + 2 * RR[i]);
      for (let j = j0; j <= j1; j++) for (let ii = i0; ii <= i1; ii++) { const c = cells[j * gw + ii]; if (!c) continue; for (let m = 0; m < c.length; m++) { const n = c[m]; if (n === i) continue; const ex = X[i] - X[n], ey = Y[i] - Y[n], d = Math.hypot(ex, ey) || 1e-3, want = .5 * (RR[i] + RR[n]) * 1.06; if (d < want) { const f = (want - d) * .3 / d; dx[i] += ex * f; dy[i] += ey * f; } } }
    }
    for (let i = 0; i < N; i++) { if (FX[i]) continue; const mx = Math.max(-.45 * r, Math.min(.45 * r, dx[i])), my = Math.max(-.45 * r, Math.min(.45 * r, dy[i])); if ((mx || my) && S.inside(X[i] + mx, Y[i] + my) && (!S.cut || !S.cut(X[i] + mx, Y[i] + my))) { X[i] += mx; Y[i] += my; } }
    for (let i = 0; i < cells.length; i++) cells[i] = undefined; for (let i = 0; i < X.length; i++) (cells[cj(Y[i]) * gw + ci(X[i])] ||= []).push(i);
    yield;
  }
  const c = [], f = [];
  for (let i = 0; i < X.length; i++) { if (S.cut && S.cut(X[i], Y[i])) continue; (FX[i] ? c : f).push(X[i], Y[i]); }
  return { c: Float32Array.from(c), f: Float32Array.from(f) };
}
const joinA = (...a) => { const n = a.reduce((s, x) => s + x.length, 0), o = new Float32Array(n); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const shiftA = (a, dx, dy) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 2) { o[i] = a[i] - dx; o[i + 1] = a[i + 1] - dy; } return o; };
const flipA = (a) => { const o = new Float32Array(a.length); for (let i = 0; i < a.length; i += 2) { o[i] = a[i]; o[i + 1] = -a[i + 1]; } return o; };
/** A shape from closed polygons. */
function shape(polys, tone, more = {}) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const P of polys) for (const p of P) { if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  return { box: [x0 - 2, y0 - 2, x1 + 2, y1 + 2], inside: (x, y) => { for (const P of polys) if (inPoly(x, y, P)) return true; return false; }, edge: (x, y) => { let m = 1e9; for (const P of polys) m = Math.min(m, polyD(x, y, P)); return m; }, contours: polys.map((P) => ({ pts: P, closed: true })), tone, ...more };
}
/* ---------- the ant, drawn once in units (the ant is about 213 units long, jaws to tail) and stippled at each size ---------- */
const LIGHT = [-.22, -.32, .92];
const dome = (qx, qy, amb = .12) => { const r2 = qx * qx + qy * qy; if (r2 >= 1) return 1 - amb; const nz = Math.sqrt(1 - r2), lam = Math.max(0, qx * LIGHT[0] + qy * LIGHT[1] + nz * LIGHT[2]); return 1 - Math.min(1, amb + (1 - amb) * lam); };
/** A dark shell with one small light on it. */
const shell = (qx, qy) => { const d = dome(qx, qy, .05), g = Math.exp(-((qx + .24) ** 2 * 7 + (qy + .36) ** 2 * 13)); return Math.max(.04, .66 + .6 * d ** .8 - 1.05 * g); };
const GW = [[-43, 0], [-45, 5], [-49, 12], [-57, 20], [-68, 26.5], [-80, 27], [-90, 22], [-97, 14.5], [-101.5, 6.5], [-105, 0]];
const gasterHalf = (u) => { for (let i = 1; i < GW.length; i++) if (u >= GW[i][0]) { const a = GW[i - 1], b = GW[i], t = (u - a[0]) / (b[0] - a[0]); return mixn(a[1], b[1], t); } return 0; };
const RING_X = [-54.5, -67, -79.5, -91.5];
const ringAt = (x0, y) => { const w = gasterHalf(x0) - 1.4; return x0 - 5.6 * (1 - Math.min(1, (y / w) ** 2)); };
/** segment of a polyline */
const vein = (x, y, L, w) => { let m = 1e9; for (let i = 0; i < L.length - 1; i++) { const d = segD(x, y, L[i][0], L[i][1], L[i + 1][0], L[i + 1][1]); if (d < m) m = d; } return m < w; };

const MAND = [[77, 20], [88, 19], [98, 13], [105, 6], [108, 1.6], [104.6, 1.3], [102.4, 3.9], [100.6, 2.3], [97.4, 5.6], [95.8, 3.9], [92.4, 7.4], [90.8, 5.8], [86, 9], [79, 9.4]];
const HEAD_HALF = [[80, 0], [79.5, 8], [75, 15.5], [67, 22.5], [56, 27], [45, 28.2], [36, 25.5], [31.5, 20], [30, 14], [31.5, 8], [35, 3.5], [36.5, 0]];
const MESO_HALF = [[25.5, 0], [24.6, 6.5], [21.2, 12.6], [16.5, 17], [13.2, 18.6], [17, 25, 1], [7.6, 19.4, 1], [1.5, 16.8], [-3, 12], [-6.5, 9.4], [-12, 8.5], [-17, 9.6], [-21, 12], [-24.5, 13], [-36, 23, 1], [-30.5, 9.5, 1], [-30, 0]];
const GASTER_HALF = [[-43, 0], [-44.5, 5], [-49, 12], [-57, 20], [-68, 26.5], [-80, 27], [-90, 22], [-97, 14.5], [-101.5, 6.5], [-105, 0, 1]];
const PIV_H = 30, PIV_G = -43;
/** leg data in units: hip, rest foot, femur, tibia, tarsus pieces, stride, which way the knee points */
const LEGS = [
  { hip: [12, 17.4], foot: [60, 84], f: 40, t: 38, tars: [9, 7, 6], S: 24, knee: 1, w: [11, 7.6, 7.6, 4.6] },
  { hip: [-8, 9.4], foot: [-2, 96], f: 44, t: 44, tars: [10, 8, 7], S: 20, knee: -1, w: [11.4, 7.8, 7.8, 4.6] },
  { hip: [-20.5, 12.6], foot: [-74, 100], f: 50, t: 52, tars: [12, 9, 8], S: 26, knee: -1, w: [12, 8, 8, 4.8] },
];
const SCAPE = 42, FUNI = 44;

/** Draws the parts of one ant at one size. Generator: yields while it works. Returns the dot arrays. */
function* buildAnt(Lc, r, seed) {
  const k = Lc / 213, px = (pts) => pts.map((p) => [p[0] * k, p[1] * k, p[2]]), T = (f) => (x, y, ed) => f(x / k, y / k, ed / k), out = { k, L: Lc }, sd = (n) => seed * 131 + n;
  // head with jaws
  const head = spline(px(sym(HEAD_HALF)), true, 6), mandR = px(MAND), mandL = mandR.map((p) => [p[0], -p[1]]);
  const headShape = shape([head], T((u, v, ed) => {
    const ey = Math.abs(v), eu = u - 58.5, ev = ey - 23.4; if ((eu * eu) / 21 + (ev * ev) / 10.5 < 1) return 1;
    let d = shell((u - 56) / 27, v / 31) + (u < 42 ? .1 : 0);
    if (ey < 1.5 && u > 40 && u < 74) d *= .1; if (Math.abs(ey - 12.8) < 1.2 && u > 47 && u < 72) d *= .3;
    return d;
  }), { cut: (x, y) => inPoly(x, y, mandR) || inPoly(x, y, mandL), contours: [{ pts: head, closed: true }, ...[1, -1].map((s) => ({ pts: ellipse(75 * k, s * 9.8 * k, 3.5 * k, 3.5 * k, 14), closed: true, k: 1.15 })), ...[1, -1].map((s) => ({ pts: [[76 * k, s * 14 * k], [62 * k, s * 16.5 * k], [48 * k, s * 13.5 * k]], closed: false, k: 1.25 }))] });
  const jawTone = T((u, v, ed) => .8 + .3 * sstep(0, 5, ed) - .16 * sstep(95, 107, u));
  const h1 = yield* stipple(headShape, r, sd(1)), j1 = yield* stipple(shape([mandR], jawTone), r, sd(2));
  const jawR = joinA(j1.c, j1.f);
  out.head = shiftA(joinA(h1.c, h1.f), PIV_H * k, 0); out.jawsR = shiftA(jawR, PIV_H * k, 0); out.jawsL = flipA(out.jawsR);
  // mesosoma with the sutures
  const meso = spline(px(sym(MESO_HALF)), true, 6), suture = (x0, w) => { const a = []; for (let i = -6; i <= 6; i++) a.push([(x0 + 2.2 * (1 - (i / 6) ** 2)) * k, ((w * i) / 6) * k]); return a; };
  const mesoShape = shape([meso], T((u, v, ed) => {
    const a = (u - 11) ** 2 / 17 ** 2 + v ** 2 / 20 ** 2, b = (u + 19) ** 2 / 14 ** 2 + v ** 2 / 15 ** 2, c = (u + 5) ** 2 / 10 ** 2 + v ** 2 / 12 ** 2; let q, cx, cy, rx, ry;
    if (a <= b && a <= c) { cx = 11; cy = 0; rx = 17; ry = 20; } else if (b <= c) { cx = -19; cy = 0; rx = 14; ry = 15; } else { cx = -5; cy = 0; rx = 10; ry = 12; }
    return shell((u - cx) / rx, (v - cy) / ry);
  }), { contours: [{ pts: meso, closed: true }, { pts: suture(-1, 8.5), closed: false, k: 1.2 }, { pts: suture(-14, 8.2), closed: false, k: 1.2 }] });
  const m1 = yield* stipple(mesoShape, r, sd(3)); out.meso = joinA(m1.c, m1.f);
  // the waist: two small knots
  const n1 = ellipse(-34.6 * k, 0, 4.6 * k, 5.4 * k, 18), n2 = ellipse(-40.4 * k, 0, 4.8 * k, 6.8 * k, 18);
  const nodeShape = shape([n1, n2], T((u, v) => { const c = u > -37.5 ? -34.6 : -40.4; return .7 + .4 * dome((u - c) / 5, v / 6.3); }));
  const w1 = yield* stipple(nodeShape, r, sd(4)); out.nodes = joinA(w1.c, w1.f);
  // gaster with its rings
  const gaster = spline(px(sym(GASTER_HALF)), true, 6);
  const rings = RING_X.map((x0) => { const a = []; const w = gasterHalf(x0) - 1.4; for (let i = -9; i <= 9; i++) { const y = (w * i) / 9; a.push([ringAt(x0, y) * k, y * k]); } return { pts: a, closed: false, k: 1.12 }; });
  const gasterShape = shape([gaster], T((u, v, ed) => {
    let d = shell((u + 72) / 34, v / 29);
    for (const x0 of RING_X) { const xr = ringAt(x0, v), dx = xr - u; if (dx > 0 && dx < 7) d += .34 * (1 - dx / 7); else if (dx <= 0 && dx > -3) d -= .12; }
    return d;
  }), { contours: [{ pts: gaster, closed: true }, ...rings] });
  const g1 = yield* stipple(gasterShape, r, sd(5)); out.gaster = shiftA(joinA(g1.c, g1.f), PIV_G * k, 0);
  // the outline of the whole body, to ask "is there ant here?"
  const inBody = (x, y) => inPoly(x, y, head) || inPoly(x, y, meso) || inPoly(x, y, gaster) || inPoly(x, y, n1) || inPoly(x, y, n2);
  out.bodyMask = maskOf(inBody, [-106 * k, -30 * k, 108 * k, 30 * k], 2);
  // body shadow on the ground: a few far apart dots
  const shadowShape = { box: [-108 * k, -30 * k, 110 * k, 30 * k], inside: inBody, edge: () => 9, tone: () => .2, contours: [] };
  const s1 = yield* stipple(shadowShape, r, sd(6)); out.shadow = s1.f;
  // feelers
  const scapeP = limb(SCAPE * k, Math.max(.5 * r, 5 * k - 2 * r), Math.max(.5 * r, 3.8 * k - 2 * r));
  const sc1 = yield* stipple(shape([scapeP], () => 1), r, sd(7)); out.scape = joinA(sc1.c, sc1.f); out.scapeL = flipA(out.scape);
  // legs
  const kn = yield* stipple(shape([ellipse(0, 0, 2.1 * k, 2.1 * k, 12)], () => .9), r, sd(8)); out.knob = joinA(kn.c, kn.f);
  out.legs = [];
  for (let li = 0; li < LEGS.length; li++) {
    const g = LEGS[li], fem = limb(g.f * k, Math.max(.3 * r, g.w[0] * k - 2 * r), Math.max(.3 * r, g.w[1] * k - 2 * r), -.05 * g.knee), tib = limb(g.t * k, Math.max(.3 * r, g.w[2] * k - 2 * r), Math.max(.3 * r, g.w[3] * k - 2 * r), .045 * g.knee);
    const f1 = yield* stipple(shape([fem], () => 1), r, sd(10 + li)), t1 = yield* stipple(shape([tib], () => 1), r, sd(20 + li));
    const fa = joinA(f1.c, f1.f), ta = joinA(t1.c, t1.f);
    out.legs.push({ ...g, fem: fa, femL: flipA(fa), tib: ta, tibL: flipA(ta) });
  }
  return out;
}

/** A piece of leaf, lying along +x from the point where the jaws hold it. */
function* buildLeaf(kind, Lc, r, seed, big = 1) {
  const k = (Lc / 213) * big * .9, rand = prng(seed * 7 + kind);
  let poly;
  if (kind === 0) poly = spline(sym([[0, 0], [3, 6], [10, 14], [24, 21.5], [44, 27], [64, 27.5], [80, 21], [91, 11], [101, 0, 1]].map((p) => [p[0] * k, p[1] * k, p[2]])), true, 6);
  else if (kind === 1) { const cx = 45 * k, R = 38 * k, pts = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; pts.push([cx + Math.cos(a) * R * 1.02, Math.sin(a) * R * (1 + .07 * Math.cos(a * 2 + 1))]); } poly = spline(pts.map((p) => [p[0], p[1]]), true, 2); }
  else poly = spline(sym([[0, 0], [4, 5], [18, 11], [40, 15.5], [64, 15], [86, 10], [102, 3.5], [110, 0, 1]].map((p) => [p[0] * k, p[1] * k, p[2]])), true, 6);
  // an uneven margin, cut by jaws and torn by weather
  let P = resample(poly, 2.4 * k, true); const nn = P.length, ph = rand() * 6, ph2 = rand() * 6;
  P = P.map((p, i) => { const t = i / nn, wob = (kind === 2 ? 1.5 : .8) * k * Math.sin(t * TAU * (kind === 2 ? 22 : 7) + ph) + .7 * k * Math.sin(t * TAU * 13 + ph2); const a = P[(i + 1) % nn], b = P[(i + nn - 1) % nn], dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; return [p[0] - (dy / l) * wob, p[1] + (dx / l) * wob]; });
  // a round bite on the second kind
  const bite = kind === 1 ? { x: 44 * k, y: 33 * k, r: 13 * k } : kind === 0 ? { x: 58 * k, y: -24 * k, r: 10 * k } : null;
  const ribs = [], mid = []; const len = kind === 1 ? 83 * k : kind === 2 ? 108 * k : 98 * k, x00 = kind === 1 ? 7 * k : 2 * k;
  for (let i = 0; i <= 10; i++) mid.push([x00 + ((len - 6 * k - x00) * i) / 10, 1.8 * k * Math.sin(i * .5 + kind)]);
  const half = (x) => { let m = 0; for (const p of P) if (Math.abs(p[0] - x) < 3 * k) m = Math.max(m, Math.abs(p[1])); return m; };
  for (const t of [.16, .3, .44, .58, .72]) { const x = x00 + (len - x00) * t, h = half(x) * .8; for (const s of [1, -1]) ribs.push([[x, mid[Math.round(t * 10)][1]], [x + h * .5, s * h * .45], [x + h * .95, s * h]]); }
  const px1 = 1 / r, inLeaf = (x, y) => inPoly(x, y, P) && !(bite && Math.hypot(x - bite.x, y - bite.y) < bite.r);
  const biteArc = []; if (bite) for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU, x = bite.x + Math.cos(a) * bite.r, y = bite.y + Math.sin(a) * bite.r; if (inPoly(x, y, P)) biteArc.push([x, y]); }
  const tone = (x, y, ed) => {
    if (vein(x, y, mid, 1.9 * r)) return 0;
    for (const v of ribs) if (vein(x, y, v, 1.25 * r)) return 0;
    let d = y > 0 ? 1 : .55; d += .2 * Math.exp(-ed / (3.2 * r)); d -= .12 * sstep(.6 * len, len, x); return d;
  };
  const shp = { box: [Math.min(...P.map((p) => p[0])) - 2, Math.min(...P.map((p) => p[1])) - 2, Math.max(...P.map((p) => p[0])) + 2, Math.max(...P.map((p) => p[1])) + 2], inside: inLeaf, edge: (x, y) => { let m = polyD(x, y, P); if (bite) m = Math.min(m, Math.abs(Math.hypot(x - bite.x, y - bite.y) - bite.r)); return m; }, tone: (x, y, ed) => .28 + tone(x, y, ed) * 1.1, contours: [{ pts: P, closed: true }], cut: bite ? (x, y) => Math.hypot(x - bite.x, y - bite.y) < bite.r - .5 * r : null };
  if (biteArc.length > 2) shp.contours.push({ pts: biteArc, closed: false });
  const L1 = yield* stipple(shp, r, seed * 3 + kind);
  // nothing where the jaws close on it
  const keep = (a) => { const o = []; for (let i = 0; i < a.length; i += 2) if (Math.hypot(a[i], a[i + 1]) > 3.2 * r) o.push(a[i], a[i + 1]); return Float32Array.from(o); };
  const sh = yield* stipple({ box: shp.box, inside: inLeaf, edge: () => 9, tone: () => .2, contours: [] }, r, seed * 5 + kind);
  return { edge: keep(L1.c), fill: keep(L1.f), shadow: sh.f, mask: maskOf(inLeaf, shp.box, 2), len };
}
/* ---------- putting the dots on the sheet ---------- */
const mat = (x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, -s, c, x, y]; };
const mulM = (A, B) => [A[0] * B[0] + A[2] * B[1], A[1] * B[0] + A[3] * B[1], A[0] * B[2] + A[2] * B[3], A[1] * B[2] + A[3] * B[3], A[0] * B[4] + A[2] * B[5] + A[4], A[1] * B[4] + A[3] * B[5] + A[5]];
const movM = (M, x, y, a) => mulM(M, mat(x, y, a));
const pen = { g: null, r: 1, p: 1 };
function dots(a, M, cov) {
  const { g, r, p } = pen;
  for (let i = 0; i < a.length; i += 2) { const x = M[0] * a[i] + M[2] * a[i + 1] + M[4], y = M[1] * a[i] + M[3] * a[i + 1] + M[5]; if (cov && cov(x, y)) continue; const X = Math.round(x * p) / p, Y = Math.round(y * p) / p; g.moveTo(X + r, Y); g.arc(X, Y, r, 0, TAU); }
}
function dot1(x, y, cov) { const { g, r, p } = pen; if (cov && cov(x, y)) return; const X = Math.round(x * p) / p, Y = Math.round(y * p) / p; g.moveTo(X + r, Y); g.arc(X, Y, r, 0, TAU); }
/** a row of dots along a bent line, given in the frame of M */
function row(pts, M, step, cov) { let carry = 0; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let t = carry; while (t <= l) { const u = l ? t / l : 0, x = a[0] + (b[0] - a[0]) * u, y = a[1] + (b[1] - a[1]) * u; dot1(M[0] * x + M[2] * y + M[4], M[1] * x + M[3] * y + M[5], cov); t += step; } carry = t - l; } }
const LEAF_TURN = Math.PI + 1.42;
/** Where the joints of a leg are, in the frame of the ant, for the right side, in px. ph = how far through the step (0 to 1). */
function legJoints(G, k, ph, amp) {
  const sw = .4; let fx, fy = 0;
  if (ph < sw) { const u = ph / sw, e = u * u * (3 - 2 * u); fx = mixn(-.5, .5, e); fy = -Math.sin(u * Math.PI) * 9; } else { const u = (ph - sw) / (1 - sw); fx = mixn(.5, -.5, u); }
  const H = [G.hip[0] * k, G.hip[1] * k], F = [(G.foot[0] + fx * G.S * amp) * k, (G.foot[1] + fy * amp) * k];
  const tars = G.tars.reduce((s, x) => s + x, 0) * k, f = G.f * k, t = G.t * k + tars;
  let dx = F[0] - H[0], dy = F[1] - H[1], d = Math.hypot(dx, dy); d = Math.max(Math.abs(f - t) + 1, Math.min(f + t - 1, d));
  const base = Math.atan2(dy, dx), al = Math.acos(Math.max(-1, Math.min(1, (f * f + d * d - t * t) / (2 * f * d)))), a1 = base + G.knee * al;
  const K = [H[0] + f * Math.cos(a1), H[1] + f * Math.sin(a1)], Fc = [H[0] + d * Math.cos(base), H[1] + d * Math.sin(base)], a2 = Math.atan2(Fc[1] - K[1], Fc[0] - K[0]);
  return { H, a1, K, a2 };
}
/** One ant, one sheet. Shadows are done first by paintShadow. */
function paintAnt(A, S, LF, col) {
  const g = pen.g, k = S.k, r = pen.r, MA = mat(A.x, A.y, A.a), MH = movM(MA, PIV_H * k, 0, A.head), MG = movM(MA, PIV_G * k, 0, A.gas), ML = movM(MH, 74 * k, 0, LEAF_TURN + A.leaf);
  const ex = ML[4], ey = ML[5], cov = (x, y) => hit(LF.mask, ML[0] * (x - ex) + ML[1] * (y - ey), ML[2] * (x - ex) + ML[3] * (y - ey));
  g.beginPath();
  // legs, under the body
  for (let li = 0; li < 3; li++) for (const sd of [1, -1]) {
    const G = S.legs[li], ph = (A.walk + (((li === 1) ? 1 : 0) + (sd < 0 ? 1 : 0)) * .5) % 1, J = legJoints(G, k, ph, A.amp), a1 = sd * J.a1, a2 = sd * J.a2;
    dots(sd > 0 ? G.fem : G.femL, movM(MA, J.H[0], sd * J.H[1], a1), cov); dots(S.knob, movM(MA, J.H[0], sd * J.H[1], 0), cov); dots(S.knob, movM(MA, J.K[0], sd * J.K[1], 0), cov);
    const Mt = movM(MA, J.K[0], sd * J.K[1], a2); dots(sd > 0 ? G.tib : G.tibL, Mt, cov);
    // the foot: three small pieces that bend a little more each time, and a claw
    const pts = [[G.t * k, 0]]; let dir = 0, x = G.t * k, y = 0; const bends = [.05, .16, .3];
    for (let i = 0; i < 3; i++) { dir += bends[i]; x += Math.cos(dir) * G.tars[i] * k; y += Math.sin(dir) * G.tars[i] * k; pts.push([x, y]); }
    const fp = pts.map((p) => [p[0], sd > 0 ? p[1] : -p[1]]); row(fp, Mt, 2.35 * r, cov);
    const cl = Math.atan2(fp[3][1] - fp[2][1], fp[3][0] - fp[2][0]); for (const q of [-.55, .55]) { const px = fp[3][0] + Math.cos(cl + q) * 2.4 * r, py = fp[3][1] + Math.sin(cl + q) * 2.4 * r; dot1(Mt[0] * px + Mt[2] * py + Mt[4], Mt[1] * px + Mt[3] * py + Mt[5], cov); }
  }
  // feelers
  for (const sd of [1, -1]) {
    const as = .82 + A.fl[sd > 0 ? 0 : 1] * .5, Ms = movM(MH, 45 * k, sd * 9.8 * k, sd * as); dots(sd > 0 ? S.scape : S.scapeL, Ms, cov);
    const step = Math.max(2.35 * r, FUNI * k / 10), pts = [[SCAPE * k, 0]]; let dir = -.85 - A.fl[sd > 0 ? 0 : 1] * .45, x = SCAPE * k, y = 0;
    for (let i = 0; i < 3; i++) { x += Math.cos(dir) * FUNI * k / 3; y += Math.sin(dir) * FUNI * k / 3; pts.push([x, y]); dir += .22; }
    row(pts.map((p) => [p[0], sd > 0 ? p[1] : -p[1]]), Ms, step, cov);
  }
  dots(S.gaster, MG, cov); dots(S.nodes, MA, cov); dots(S.meso, MA, cov); dots(S.head, MH, cov);
  g.fillStyle = col.ink; g.fill();
  g.beginPath(); dots(LF.fill, ML, null); g.fillStyle = col.leaf; g.fill();
  g.beginPath(); dots(LF.edge, ML, null); dots(S.jawsR, MH, null); dots(S.jawsL, MH, null); g.fillStyle = col.ink; g.fill();
}
function paintShadow(A, S, LF, col, off) {
  const { g } = pen, MA = mat(A.x, A.y, A.a), ML = movM(movM(MA, PIV_H * S.k, 0, A.head), 74 * S.k, 0, LEAF_TURN + A.leaf), c = Math.cos(A.a), s = Math.sin(A.a), lx = c * off[0] + s * off[1], ly = -s * off[0] + c * off[1];
  const under = (x, y) => hit(S.bodyMask, x, y);
  g.beginPath();
  const MS = [MA[0], MA[1], MA[2], MA[3], MA[4] + off[0], MA[5] + off[1]];
  dots(S.shadow, MS, (x, y) => { const X = x - off[0] - MA[4], Y = y - off[1] - MA[5]; return under(c * X + s * Y + lx, -s * X + c * Y + ly); });
  const ML2 = [ML[0], ML[1], ML[2], ML[3], ML[4] + off[0] * 1.7, ML[5] + off[1] * 1.7];
  dots(LF.shadow, ML2, (x, y) => { const X = x - MA[4], Y = y - MA[5]; return under(c * X + s * Y, -s * X + c * Y); });
  g.fillStyle = col.ink; g.fill();
}
/* ---------- the page ---------- */
const CLS = [1, .86, .74], ORDER = [0, 1, 2, 1, 2], LEAVES = [0, 1, 2, 1, 0];
export function mount(root, options = {}) {
  let o = { ants: 3, size: 100, dots: 100, gap: 100, speed: 100, ...options }; o.ants = Math.max(3, Math.min(5, Math.round(+o.ants) || 3));
  const q = (n) => root.querySelector('.mt-ant-trail__' + n), plate = q('plate'), cv = q('over'), probe = q('probe'), big = q('big'), btns = [...root.querySelectorAll('.mt-ant-trail__list button')];
  const still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), on = (t, f, opt) => root.addEventListener(t, f, { signal: stop.signal, ...opt });
  let W = 0, H = 0, L = 150, r = 1.1, P = 1, sc = 1, col = { ink: '#000', leaf: '#2f8f4e', ground: '#f79ac0' }, A = null, job = null, ver = 0, pend = 0, ants = [], obs = [], lines = [], grid = null, F = null, slots = null, gatherKey = '', tgt = { x: 0, y: 0, set: false }, chosen = -1, calm = 0, idle = 0, ready = false, focusEl = null, kbd = false, fontOk = true, wasIn = false, dwell = 0, lastX = 0, lastY = 0, press = 0, dropT = 0, spent = 0;
  const vmax = () => 1.5 * L * (o.speed / 100), gapPx = () => 1.05 * L * (o.gap / 100), readCol = () => { const s = getComputedStyle(probe); col = { ink: s.color, leaf: s.backgroundColor, ground: getComputedStyle(root).getPropertyValue('--ground').trim() || '#f79ac0' }; };

  /* ---- measuring the words on the page ---- */
  function measure() {
    const R = root.getBoundingClientRect(); sc = R.width / (root.offsetWidth || 1) || 1; const list = [], ln = [];
    const lineRects = (el) => { const out = [], walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); for (let n = walk.nextNode(); n; n = walk.nextNode()) { const t = n.data; const rg = document.createRange(); let cur = null; for (let i = 0; i < t.length; i++) { rg.setStart(n, i); rg.setEnd(n, i + 1); const b = rg.getBoundingClientRect(); if (!b.width && t[i] === ' ') continue; if (cur && Math.abs(b.top - cur.top) < b.height * .5) { cur.right = Math.max(cur.right, b.right); cur.left = Math.min(cur.left, b.left); cur.s += t[i]; } else { cur = { left: b.left, right: b.right, top: b.top, bottom: b.bottom, s: t[i] }; out.push(cur); } } } return out; };
    for (const el of root.querySelectorAll('.mt-ant-trail__big, .mt-ant-trail__text, .mt-ant-trail__list button')) {
      const isBig = el === big, btn = el.tagName === 'BUTTON';
      for (const b of lineRects(el)) { const h = b.bottom - b.top, rc = { x0: (b.left - R.left) / sc, x1: (b.right - R.left) / sc, y0: (b.top - R.top) / sc + (isBig ? h * .2 : h * .12), y1: (b.bottom - R.top) / sc - (isBig ? h * .06 : h * .1), el, btn, s: b.s }; list.push(rc); }
    }
    obs = list; lines = ln;
  }
  /* ---- the flow field round the words ---- */
  let cs = 14, cols = 0, rows = 0, blocked = null;
  function buildGrid() {
    cs = Math.max(10, Math.round(L / 11)); cols = Math.ceil(W / cs); rows = Math.ceil(H / cs); blocked = new Uint8Array(cols * rows); const pad = .4 * L, m = .5 * L;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const x = (i + .5) * cs, y = (j + .5) * cs; let b = x < m || x > W - m || y < m || y > H - m ? 1 : 0; if (!b) for (const w of obs) { const dx = Math.max(w.x0 - x, 0, x - w.x1), dy = Math.max(w.y0 - y, 0, y - w.y1); if (dx * dx + dy * dy < pad * pad) { b = 1; break; } } blocked[j * cols + i] = b; }
    F = null; slots = null; gatherKey = '';
  }
  const cellOf = (x, y) => Math.max(0, Math.min(rows - 1, Math.floor(y / cs))) * cols + Math.max(0, Math.min(cols - 1, Math.floor(x / cs)));
  const cx = (c) => ((c % cols) + .5) * cs, cy = (c) => (Math.floor(c / cols) + .5) * cs;
  function freeCell(c) { if (!blocked[c]) return c; const i0 = c % cols, j0 = Math.floor(c / cols); for (let d = 1; d < Math.max(cols, rows); d++) { let best = -1, bd = 1e9; for (let j = Math.max(0, j0 - d); j <= Math.min(rows - 1, j0 + d); j++) for (let i = Math.max(0, i0 - d); i <= Math.min(cols - 1, i0 + d); i++) { if (Math.max(Math.abs(i - i0), Math.abs(j - j0)) !== d || blocked[j * cols + i]) continue; const dd = (i - i0) ** 2 + (j - j0) ** 2; if (dd < bd) { bd = dd; best = j * cols + i; } } if (best >= 0) return best; } return c; }
  function field(x, y) {
    const src = freeCell(cellOf(x, y)), N = cols * rows, dist = new Float64Array(N).fill(Infinity), par = new Int32Array(N).fill(-1), heap = [], push = (d, c) => { heap.push([d, c]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (;;) { let a = i * 2 + 1, b = a + 1, m = i; if (a < heap.length && heap[a][0] < heap[m][0]) m = a; if (b < heap.length && heap[b][0] < heap[m][0]) m = b; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return t; };
    dist[src] = 0; push(0, src);
    while (heap.length) { const [d, c] = pop(); if (d > dist[c]) continue; const i = c % cols, j = (c / cols) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= cols || nj >= rows) continue; const n = nj * cols + ni; if (blocked[n]) continue; if (di && dj && (blocked[j * cols + ni] || blocked[nj * cols + i])) continue; const nd = d + (di && dj ? 1.4142 : 1) * cs; if (nd < dist[n]) { dist[n] = nd; par[n] = c; push(nd, n); } } }
    return { dist, par, src, x: cx(src), y: cy(src), tx: x, ty: y };
  }
  function clear(x0, y0, x1, y1) { const l = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(l / (cs * .5)); for (let i = 1; i < n; i++) { const t = i / n; if (blocked[cellOf(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)]) return false; } return true; }
  /** where to walk to, from x,y, to reach the source of field f; also how far it is */
  function aim(f, x, y) {
    let c = cellOf(x, y); if (blocked[c]) c = freeCell(c); let D = f.dist[c]; if (!isFinite(D)) return null;
    if (clear(x, y, f.tx, f.ty)) return { x: f.tx, y: f.ty, D: Math.hypot(f.tx - x, f.ty - y) };
    let cur = c, best = c; for (let i = 0; i < 70; i++) { const n = f.par[cur]; if (n < 0) break; cur = n; if (clear(x, y, cx(cur), cy(cur))) best = cur; else if (i > 3 && best !== c) break; }
    return { x: cx(best), y: cy(best), D: D + Math.hypot(x - cx(c), y - cy(c)) * .0 };
  }

  /* ---- the ants ---- */
  const newAnt = (i, x, y, a) => ({ i, cls: ORDER[i % 5], leafK: LEAVES[i % 5], x, y, a, sp: 0, walk: (i * .37) % 1, amp: 0, head: 0, gas: 0, leaf: 0, fl: [0, 0], fv: [0, 0], ft: 1 + i * .6, run: 0, rdx: 0, rdy: 0, trail: [{ x, y, s: 0 }], s: 0, turn: 0, t: i * 1.7, hurry: 0 });
  function trailBack(a, d) { const T = a.trail; let want = a.s - d; if (want <= 0 || T.length < 2) return T[T.length - 1]; for (let i = 0; i < T.length; i++) if (T[i].s <= want) { const p = T[i], n = T[Math.max(0, i - 1)]; if (n === p || n.s === p.s) return p; const u = (want - p.s) / (n.s - p.s); return { x: p.x + (n.x - p.x) * u, y: p.y + (n.y - p.y) * u }; } return T[T.length - 1]; }
  const bounds = (a) => { const m = .5 * L, v = .42 * L; a.x = Math.max(m, Math.min(W - m, a.x)); a.y = Math.max(v, Math.min(H - v, a.y)); };
  function place(n) {
    while (ants.length > n) ants.pop();
    while (ants.length < n) { const i = ants.length, last = ants[i - 1]; if (last) { const d = gapPx(); ants.push(newAnt(i, last.x - Math.cos(last.a) * d, last.y - Math.sin(last.a) * d, last.a)); bounds(ants[i]); } else ants.push(newAnt(i, W * .12, H * .5, 0)); }
  }
  function home() { return { x: W * (W < 700 ? .62 : .5), y: H * (W < 700 ? .3 : .34) }; }

  /* ---- what the ants walk to ---- */
  function setTarget(h) {
    let x = tgt.x, y = tgt.y; if (h.in) { x = h.x / sc; y = h.y / sc; tgt.set = true; } else if (!tgt.set) { const p = home(); x = p.x; y = p.y; }
    const moved = Math.hypot(x - lastX, y - lastY); lastX = x; lastY = y; tgt.x = x; tgt.y = y; return moved;
  }
  const over = (x, y, pad = 8) => obs.find((w) => x > w.x0 - pad && x < w.x1 + pad && y > w.y0 - pad && y < w.y1 + pad);
  /** points on a rounded frame round a rectangle, by distance along it */
  function frame(w, pad) {
    const x0 = w.x0 - pad, y0 = w.y0 - pad, x1 = w.x1 + pad, y1 = w.y1 + pad, rr = pad, wd = x1 - x0 - 2 * rr, ht = y1 - y0 - 2 * rr, arc = Math.PI / 2 * rr, per = 2 * wd + 2 * ht + 4 * arc;
    return { per, at(t) { t = ((t % per) + per) % per; let u = t;
      if (u < wd) return { x: x0 + rr + u, y: y0, nx: 0, ny: -1 }; u -= wd; if (u < arc) { const a = -Math.PI / 2 + u / rr; return { x: x1 - rr + Math.cos(a) * rr, y: y0 + rr + Math.sin(a) * rr, nx: Math.cos(a), ny: Math.sin(a) }; } u -= arc;
      if (u < ht) return { x: x1, y: y0 + rr + u, nx: 1, ny: 0 }; u -= ht; if (u < arc) { const a = u / rr; return { x: x1 - rr + Math.cos(a) * rr, y: y1 - rr + Math.sin(a) * rr, nx: Math.cos(a), ny: Math.sin(a) }; } u -= arc;
      if (u < wd) return { x: x1 - rr - u, y: y1, nx: 0, ny: 1 }; u -= wd; if (u < arc) { const a = Math.PI / 2 + u / rr; return { x: x0 + rr + Math.cos(a) * rr, y: y1 - rr + Math.sin(a) * rr, nx: Math.cos(a), ny: Math.sin(a) }; } u -= arc;
      if (u < ht) return { x: x0, y: y1 - rr - u, nx: -1, ny: 0 }; u -= ht; const a = Math.PI + u / rr; return { x: x0 + rr + Math.cos(a) * rr, y: y0 + rr + Math.sin(a) * rr, nx: Math.cos(a), ny: Math.sin(a) }; }, near(x, y) { let best = 0, bd = 1e9; for (let i = 0; i < 240; i++) { const p = this.at((per * i) / 240), d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = (per * i) / 240; } } return best; } };
  }
  function gather(w, px, py) {
    const fr = frame(w, .72 * L), n = ants.length, pts = [], N = 72;
    for (let k = 0; k < N; k++) { const t = (fr.per * k) / N, p = fr.at(t); if (p.x < .5 * L || p.x > W - .5 * L || p.y < .42 * L || p.y > H - .42 * L) continue; if (obs.some((o2) => o2 !== w && p.x > o2.x0 - .4 * L && p.x < o2.x1 + .4 * L && p.y > o2.y0 - .4 * L && p.y < o2.y1 + .4 * L)) continue; pts.push({ x: p.x, y: p.y, a: Math.atan2(-p.ny, -p.nx) }); }
    if (!pts.length) pts.push({ x: w.x0 - .62 * L, y: (w.y0 + w.y1) / 2, a: 0 });
    const pick = []; let sep = 1 * L;
    const near = pts.slice().sort((a, b) => Math.hypot(a.x - px, a.y - py) - Math.hypot(b.x - px, b.y - py));
    while (pick.length < n && sep > .86 * L) { pick.length = 0; for (const c of near) { if (pick.every((q) => Math.hypot(q.x - c.x, q.y - c.y) >= sep)) pick.push(c); if (pick.length === n) break; } sep *= .85; }
    if (!pick.length) pick.push(near[0]); for (let j = 0, m = pick.length; pick.length < n; j++) { const q = pick[j % m], d = 1.12 * L * (1 + Math.floor(j / m)), e = q.a + (j % 2 ? .35 : -.2); pick.push({ x: Math.max(.5 * L, Math.min(W - .5 * L, q.x - Math.cos(e) * d)), y: Math.max(.42 * L, Math.min(H - .42 * L, q.y - Math.sin(e) * d)), a: q.a }); } // no room round the word: the others wait behind
    const used = new Set(), out = [], order = ants.map((a, i) => i).sort((a, b) => Math.hypot(ants[a].x - px, ants[a].y - py) - Math.hypot(ants[b].x - px, ants[b].y - py));
    for (const i of order) { let bj = -1, bd = 1e9; pick.forEach((s, j) => { if (used.has(j)) return; const d = Math.hypot(s.x - ants[i].x, s.y - ants[i].y); if (d < bd) { bd = d; bj = j; } }); used.add(bj); out[i] = { ...pick[bj], f: field(pick[bj].x, pick[bj].y) }; }
    return out;
  }
  const byD = () => ants.map((a, i) => i).sort((a, b) => ants[a].d - ants[b].d);

  /* ---- one step of the walk ---- */
  function walkStep(dt, h) {
    const V = vmax(), G = gapPx(); let moving = false, any = false;
    // where are we going
    let mode = 'line', gw = null;
    if (focusEl && kbd) gw = obs.find((w) => w.el === focusEl); else if (h.in && dwell > .32) { gw = over(tgt.x, tgt.y, 10); }
    if (gw && !(gw.el === big && !h.in)) mode = 'gather';
    if (mode === 'line') { const key = `${Math.round(tgt.x / cs)},${Math.round(tgt.y / cs)}`; if (!F || F.key !== key) { F = field(tgt.x, tgt.y); F.key = key; } slots = null; gatherKey = ''; }
    else { const key = `${obs.indexOf(gw)}:${ants.length}`; if (key !== gatherKey) { gatherKey = key; slots = gather(gw, tgt.x || (gw.x0 + gw.x1) / 2, tgt.y || (gw.y0 + gw.y1) / 2); } }
    // order along the way to the target
    if (mode === 'line') { for (const a of ants) { const m = aim(F, a.x, a.y); a.d = m ? m.D : 1e6; a.aimp = m; } const order = byD(); if (!walkStep.order || walkStep.order.length !== ants.length) walkStep.order = order; else { const o0 = walkStep.order; for (let k = 0; k < o0.length - 1; k++) if (ants[o0[k + 1]].d + .55 * G < ants[o0[k]].d) { const t = o0[k]; o0[k] = o0[k + 1]; o0[k + 1] = t; } } }
    const chain = mode === 'line' ? walkStep.order : ants.map((a, i) => i);
    for (let ci = 0; ci < chain.length; ci++) {
      const a = ants[chain[ci]]; let want = 0, ax = a.x, ay = a.y, face = null, slow = 1;
      if (a.run > 0) { a.run -= dt; const sp = V * 2.3; ax = a.x + a.rdx; ay = a.y + a.rdy; want = sp; slow = 1; }
      else if (mode === 'gather') { const s = slots[chain[ci]], m = aim(s.f, a.x, a.y); if (m) { const d = Math.hypot(s.x - a.x, s.y - a.y); ax = m.x; ay = m.y; want = V * sat((d - .05 * L) / (.8 * L)) * (d < .12 * L ? 0 : 1); if (d < .5 * L) face = s.a; } }
      else if (ci === 0) { const m = a.aimp; if (m) { ax = m.x; ay = m.y; const stand = .56 * L; want = V * sat((m.D - stand) / (.9 * L)); if (m.D < stand + 2) want = 0; } }
      else {
        const pr = ants[chain[ci - 1]], d = Math.hypot(pr.x - a.x, pr.y - a.y), carrot = trailBack(pr, .5 * G); let T = carrot; const hu = a.hurry > 0 ? .78 : 1;
        if (!clear(a.x, a.y, T.x, T.y) || d > 2.6 * G) { const m = a.aimp; if (m) T = { x: m.x, y: m.y }; }
        ax = T.x; ay = T.y; want = V * 1.18 * sat((d - G * hu) / (.5 * G)); if (a.hurry > 0) want *= 1.5; a.hurry -= dt;
      }
      // turn, then go
      const dx = ax - a.x, dy = ay - a.y, dl = Math.hypot(dx, dy); let dirA = a.a;
      if (a.run > 0) dirA = Math.atan2(a.rdy, a.rdx); else if (dl > 3 && want > 1) dirA = Math.atan2(dy, dx); else if (face !== null) dirA = face; else if (dl > 6) dirA = Math.atan2(dy, dx);
      const turn = wrapA(dirA - a.a), tr = (a.run > 0 ? 12 : 6.2) * dt, step = Math.max(-tr, Math.min(tr, turn)); a.a += step; a.turn += (step / dt - a.turn) * Math.min(1, dt * 10);
      const ahead = Math.max(0, Math.cos(wrapA(dirA - a.a))) ** 2; want *= ahead;
      a.sp += (want - a.sp) * Math.min(1, dt * (want > a.sp ? 7 : 11)); if (a.sp < 1 && want === 0) a.sp = 0;
      const mv = a.sp * dt; a.x += Math.cos(a.a) * mv; a.y += Math.sin(a.a) * mv;
      // not into the words
      for (const w of obs) { const nx = Math.max(w.x0, Math.min(a.x, w.x1)), ny = Math.max(w.y0, Math.min(a.y, w.y1)), ddx = a.x - nx, ddy = a.y - ny, dd = Math.hypot(ddx, ddy), lim = .36 * L; if (dd < lim) { if (dd > .01) { a.x = nx + (ddx / dd) * lim; a.y = ny + (ddy / dd) * lim; } else { a.y = w.y0 - lim; } } }
      bounds(a);
      const moved = Math.hypot(a.x - a.trail[0].x, a.y - a.trail[0].y); if (moved > 2.5) { a.s += moved; a.trail.unshift({ x: a.x, y: a.y, s: a.s }); if (a.trail.length > 260) a.trail.length = 260; } else { a.trail[0].x = a.x; a.trail[0].y = a.y; }
      const k = CLS[a.cls] * L / 213, spun = Math.abs(step) / (dt || 1) * 30 * k / (k || 1);
      const ground = mv / (CLS[a.cls] * L / 213 || 1), per = 26 / .6, rate = (ground + Math.abs(step) * 36) / per; // cycles for a stride of about 26 units
      a.walk = (a.walk + rate * (a.sp > 2 || Math.abs(step) > 1e-3 ? 1 : 0)) % 1; a.amp += ((a.sp > 4 || Math.abs(step) > .004 ? 1 : 0) - a.amp) * Math.min(1, dt * 9);
      a.t += dt; a.head += (Math.max(-.32, Math.min(.32, turn * .5)) - a.head) * Math.min(1, dt * 7); a.gas += (Math.sin(a.walk * TAU) * .055 * a.amp - a.turn * .02 - a.gas) * Math.min(1, dt * 12); a.leaf += (Math.sin(a.walk * TAU * 2 + 1) * .05 * a.amp + a.turn * .015 - a.leaf) * Math.min(1, dt * 8);
      if (a.sp > 1 || Math.abs(step) > 1e-3) moving = true;
      // feelers: always a little moving when walking, a flick now and then when standing
      for (let s = 0; s < 2; s++) { a.fv[s] += (-a.fl[s] * 90 - a.fv[s] * 11) * dt; a.fl[s] += a.fv[s] * dt; if (a.sp > 6) a.fl[s] = .16 * Math.sin(a.t * 11 + s * 2 + a.i) * Math.min(1, a.sp / 100) + a.fl[s] * .5; }
      a.ft -= dt; if (a.ft < 0 && !a.sp && !still.matches) { const s = Math.floor(rnd(a.i, Math.floor(idle * 3)) * 2); a.fv[s] += (rnd(a.i, Math.floor(idle * 5) + 3) > .5 ? 1 : -1) * 16; a.ft = .5 + rnd(a.i, Math.floor(idle * 7) + 9) * 1.3; }
    }
    // not on top of each other
    for (let i = 0; i < ants.length; i++) for (let j = i + 1; j < ants.length; j++) { const a = ants[i], b = ants[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), lim = .8 * L; if (d < lim && d > .01) { const p = (lim - d) * .5; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p; } }
    return moving;
  }
  /** pointer in the gap of the line: the two ants close up */
  function squeeze(h) { if (!h.in || !walkStep.order) return; const o0 = walkStep.order; for (let k = 1; k < o0.length; k++) { const a = ants[o0[k - 1]], b = ants[o0[k]], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2; if (Math.hypot(tgt.x - mx, tgt.y - my) < .42 * L && Math.hypot(a.x - b.x, a.y - b.y) > .7 * L) b.hurry = .7; } }
  function scatter() {
    const ns = ants.map((a) => Math.hypot(a.x - tgt.x, a.y - tgt.y)), lim = 2.3 * L, order = ants.map((a, i) => i).sort((a, b) => ns[a] - ns[b]);
    order.forEach((i, k) => { if (ns[i] < lim || k === 0) { const a = ants[i], ang = Math.atan2(a.y - tgt.y, a.x - tgt.x) + (rnd(i, 7) - .5) * .8; a.run = .5 + .2 * rnd(i, 3); a.rdx = Math.cos(ang) * 40; a.rdy = Math.sin(ang) * 40; } });
  }

  /* ---- drawing ---- */
  function drawPlate() {
    if (!A || !A.plate) return; const { g } = sheet(plate), pp = Math.min(2, devicePixelRatio || 1); pen.g = g; pen.r = r; pen.p = pp; g.beginPath(); dots(A.plate, [1, 0, 0, 1, A.plateX, A.plateY], null); g.fillStyle = col.ink; g.fill();
    if (chosen >= 0 && obs.length) { const w = obs.find((x) => x.el === btns[chosen]); if (w) { g.beginPath(); const y = w.y1 + .32 * r * 8; for (let row = 0; row < 2; row++) for (let x = w.x0 + (row ? 1.2 * r : 0); x <= w.x1; x += 2.4 * r) dot1(x, y + row * 2.05 * r, null); g.fillStyle = col.ink; g.fill(); } }
  }
  function draw(h) {
    const { g } = sheet(cv); if (!A || !ants.length) return; pen.g = g; pen.r = r; pen.p = Math.min(2, devicePixelRatio || 1); const offs = [.026 * L, .036 * L];
    if (tgt.set || true) { const crs = A.cursor, s = press ? .86 : 1, ang = -2.35, c = Math.cos(ang), sn = Math.sin(ang), x = tgt.x, y = tgt.y, e = crs.len * s, M = [c * s, sn * s, -sn * s, c * s, x - c * e, y - sn * e]; g.beginPath(); dots(crs.shadow, [M[0], M[1], M[2], M[3], M[4] + offs[0], M[5] + offs[1]], null); g.fillStyle = col.ink; g.fill(); g.beginPath(); dots(crs.fill, M, null); g.fillStyle = col.leaf; g.fill(); g.beginPath(); dots(crs.edge, M, null); g.fillStyle = col.ink; g.fill(); }
    for (const a of ants) paintShadow(a, A.cls[a.cls], A.leaf[a.cls][a.leafK], col, offs);
    const order = ants.map((a, i) => i).sort((i, j) => ants[i].y - ants[j].y); for (const i of order) { const a = ants[i]; paintAnt(a, A.cls[a.cls], A.leaf[a.cls][a.leafK], col); }
  }

  /* ---- making the sheet (in slices, beside the page) ---- */
  function* buildAll(L, r) {
    const out = { cls: [], leaf: [], plate: null, cursor: null };
    const p = yield* buildPlate(); out.plate = p.dots; out.plateX = p.x; out.plateY = p.y;
    for (let c = 0; c < 3; c++) { out.cls.push(yield* buildAnt(CLS[c] * L, r, 11 + c)); const lf = []; for (let kd = 0; kd < 3; kd++) lf.push(yield* buildLeaf(kd, CLS[c] * L, r, 31 + c * 3, 1)); out.leaf.push(lf); }
    out.cursor = yield* buildLeaf(0, L * .6, r, 77, 1); out.cursor.len = 98 * (L * .6 / 213) * .9;
    return out;
  }
  function* buildPlate() {
    const s = getComputedStyle(big), fs = parseFloat(s.fontSize), ln = []; const R = root.getBoundingClientRect();
    const walk = document.createTreeWalker(big, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { const t = n.data, rg = document.createRange(); let cur = null; for (let i = 0; i < t.length; i++) { rg.setStart(n, i); rg.setEnd(n, i + 1); const b = rg.getBoundingClientRect(); if (cur && Math.abs(b.top - cur.top) < b.height * .5) cur.s += t[i]; else { cur = { s: t[i], x: (b.left - R.left) / sc, top: (b.top - R.top) / sc }; ln.push(cur); } } }
    if (!ln.length || !W) return { dots: new Float32Array(0), x: 0, y: 0 };
    const cvx = document.createElement('canvas'), pad = 8; cvx.width = Math.ceil(W); cvx.height = Math.ceil(H); const cx2 = cvx.getContext('2d', { willReadFrequently: true });
    let y0 = 1e9, y1 = -1e9, x0 = 1e9, x1 = -1e9; cx2.font = `${s.fontWeight} ${fs}px ${s.fontFamily}`; cx2.letterSpacing = s.letterSpacing === 'normal' ? '0px' : s.letterSpacing; cx2.textBaseline = 'alphabetic'; cx2.fillStyle = '#000';
    for (const l of ln) { const m = cx2.measureText(l.s), base = l.top + m.fontBoundingBoxAscent; cx2.fillText(l.s, l.x, base); y0 = Math.min(y0, base - m.actualBoundingBoxAscent); y1 = Math.max(y1, base + m.actualBoundingBoxDescent); x0 = Math.min(x0, l.x - m.actualBoundingBoxLeft); x1 = Math.max(x1, l.x + m.actualBoundingBoxRight); }
    x0 = Math.max(0, Math.floor(x0 - pad)); y0 = Math.max(0, Math.floor(y0 - pad)); x1 = Math.min(cvx.width, Math.ceil(x1 + pad)); y1 = Math.min(cvx.height, Math.ceil(y1 + pad)); const w = x1 - x0, hh = y1 - y0; if (w < 4 || hh < 4) return { dots: new Float32Array(0), x: 0, y: 0 };
    const im = cx2.getImageData(x0, y0, w, hh).data, m = new Uint8Array(w * hh); for (let i = 0; i < m.length; i++) m[i] = im[i * 4 + 3] > 127 ? 1 : 0; yield;
    // distance to the outside
    const D = new Float32Array(w * hh); for (let i = 0; i < D.length; i++) D[i] = m[i] ? 1e4 : 0;
    for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) { const k = j * w + i; if (!D[k]) continue; let d = D[k]; if (i > 0) d = Math.min(d, D[k - 1] + 1); if (j > 0) { d = Math.min(d, D[k - w] + 1); if (i > 0) d = Math.min(d, D[k - w - 1] + 1.41); if (i < w - 1) d = Math.min(d, D[k - w + 1] + 1.41); } D[k] = d; }
    for (let j = hh - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const k = j * w + i; if (!D[k]) continue; let d = D[k]; if (i < w - 1) d = Math.min(d, D[k + 1] + 1); if (j < hh - 1) { d = Math.min(d, D[k + w] + 1); if (i < w - 1) d = Math.min(d, D[k + w + 1] + 1.41); if (i > 0) d = Math.min(d, D[k + w - 1] + 1.41); } D[k] = d; } yield;
    const at = (x, y) => { const i = Math.floor(x), j = Math.floor(y); return i >= 0 && j >= 0 && i < w && j < hh && m[j * w + i] === 1; };
    const rand = prng(5), cand = [];
    // the contour: the edge pixels in any order, the maker keeps one row of them
    for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) if (m[j * w + i] && D[j * w + i] < 1.5) cand.push([i + .5, j + .5]);
    for (let i = cand.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; [cand[i], cand[j]] = [cand[j], cand[i]]; } yield;
    // dark at the foot, lighter to the top, and a light edge at the upper left
    const fill = yield* stipple({ box: [0, 0, w, hh], inside: at, edge: (x, y) => D[Math.floor(y) * w + Math.floor(x)], tone: (x, y, ed) => mixn(.30, 1.08, sat((y - pad) / (hh - pad * 2)) ** 1.15) * (ed < 6 && !at(x - 4, y - 4) ? .7 : 1), contours: [{ cand }] }, r, 5);
    return { dots: joinA(fill.c, fill.f), x: x0, y: y0 };
  }
  function start() {
    ver++; const mine = ver, it = buildAll(L, r); job = { it, v: mine, L, r, W, H }; fontOk = document.fonts?.check('40px "Gloock"') ?? true;
  }
  function pump(ms) {
    if (!job) return true; const t = performance.now(); let s; do { s = job.it.next(); } while (!s.done && performance.now() - t < ms); if (!s.done) return false;
    const done = job; job = null; if (done.v !== ver) return true; A = s.value; const ratio = W / (done.W || W); afterBuild(); return true;
  }
  function afterBuild() { idle = 99; measure(); buildGrid(); if (!ants.length) { place(Math.max(3, Math.min(5, Math.round(+o.ants) || 3))); const p = home(); tgt.x = p.x; tgt.y = p.y; lastX = p.x; lastY = p.y; settle(); } drawPlate(); draw({}); ready = true; }
  function settle() { let n = 0, quiet = 0; F = null; walkStep.order = null; while (n < 900 && quiet < 12) { quiet = walkStep(1 / 30, hand.hand) || ants.some((a) => a.run > 0 || Math.abs(a.turn) > .05) ? 0 : quiet + 1; n++; } for (const a of ants) { a.sp = 0; a.amp = 0; a.turn = 0; } }
  function layout() {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return false; P = Math.min(2, devicePixelRatio || 1); const newL = Math.max(118, Math.min(280, .165 * Math.min(w, h * 1.75))) * o.size / 100, newR = (w < 760 ? .74 : .98) * o.dots / 100 * (P < 1.5 ? 1 : .9);
    const fresh = w !== W || h !== H || Math.abs(newL - L) > .5 || Math.abs(newR - r) > .01; if (!fresh) return false;
    if (ants.length && W && (w !== W || h !== H)) { for (const a of ants) { a.x *= w / W; a.y *= h / H; a.trail = [{ x: a.x, y: a.y, s: a.s }]; } tgt.x *= w / W; tgt.y *= h / H; }
    W = w; H = h; L = newL; r = newR; return true;
  }

  /* ---- the walk ---- */
  const hand = follow(root, (dt, h) => {
    if (layout()) { pend = performance.now(); }
    if (!W) return true;
    if (pend && performance.now() - pend > (ready && !still.matches ? 160 : 0)) { pend = 0; readCol(); measure(); start(); }
    if (job) { pump(still.matches ? 40 : 7); return false; }
    if (pend) return false;
    if (!ready) return true;
    if (still.matches) {
      setTarget(h); dwell = h.in && over(tgt.x, tgt.y, 10) ? 1 : 0; settle(); draw(h); return true;
    }
    const moved = setTarget(h); if (h.in) { if (moved < .9) dwell += dt; else dwell = 0; } else if (!focusEl) dwell = 0; press = h.down ? 1 : 0;
    squeeze(h); const moving = walkStep(dt, h); draw(h);
    if (moving || h.in && !hand?.still?.matches && (moved > .4)) { idle = 0; return false; }
    idle += dt; const flicking = ants.some((a) => Math.abs(a.fl[0]) > .01 || Math.abs(a.fl[1]) > .01 || Math.abs(a.fv[0]) > .05 || Math.abs(a.fv[1]) > .05);
    return idle > 2.6 && !flicking && !h.down;
  }, {
    press(h, e) { if (e.pointerType === 'touch') { dwell = 0; } else if (ready && ants.length) { setTarget(h); scatter(); } idle = 0; },
    lift() { idle = 0; },
    start() { dwell = 0; idle = 0; },
  });
  /* ---- the page as a control ---- */
  on('pointermove', (e) => { if (kbd && e.pointerType !== 'touch') { kbd = false; dwell = 0; } }); on('pointerdown', () => { kbd = false; });
  const choose = (i) => { chosen = i; btns.forEach((b, j) => b.setAttribute('aria-pressed', String(j === i))); drawPlate(); root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail: { value: btns[i].dataset.value, label: btns[i].textContent } })); };
  btns.forEach((b, i) => { on('click', (e) => { if (e.target.closest('button') === b) choose(i); }); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) { focusEl = b; kbd = true; idle = 0; hand.wake(); } }, { signal: stop.signal }); b.addEventListener('blur', () => { if (focusEl === b) { focusEl = null; dwell = 0; idle = 0; hand.wake(); } }, { signal: stop.signal }); });
  const fonts = () => { if (!fontOk && document.fonts.check('40px "Gloock"')) { pend = performance.now() - 200; hand.wake(); } }; document.fonts?.addEventListener?.('loadingdone', fonts); document.fonts?.ready.then(fonts);
  readCol(); hand.wake();
  root.__dbg = () => ({ ants: ants.map((a) => ({ x: a.x | 0, y: a.y | 0, a: +a.a.toFixed(2), sp: +a.sp.toFixed(1), d: a.d, run: a.run })), obs: obs.map((w) => [w.x0 | 0, w.y0 | 0, w.x1 | 0, w.y1 | 0, w.s]), tgt, W, H, L, cs, cols, rows, ready, idle, order: walkStep.order, nb: blocked && blocked.reduce((s, v) => s + v, 0), fin: F && F.dist.reduce((s, v) => s + (isFinite(v) ? 1 : 0), 0), src: F && [F.x, F.y, F.key], map: blocked && Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => blocked[j * cols + i] ? '#' : (F && isFinite(F.dist[j * cols + i]) ? '.' : 'x')).join('')) });
  return {
    update(next) {
      const was = { ants: o.ants, size: o.size, dots: o.dots, gap: o.gap }; o = { ...o, ...next };
      if (next.paper) root.style.setProperty('--paper', next.paper); if (next.leaf) root.style.setProperty('--leaf', next.leaf); readCol();
      const nAnts = Math.max(3, Math.min(5, Math.round(+o.ants) || 3)), rebuilt = +o.size !== +was.size || +o.dots !== +was.dots;
      if (rebuilt) { if (still.matches) ants.length = 0; layout(); pend = performance.now() - 200; }
      else if (ants.length && (nAnts !== ants.length || +o.gap !== +was.gap)) { if (still.matches) { ants.length = 0; place(nAnts); const p = home(); tgt.x = p.x; tgt.y = p.y; tgt.set = false; settle(); } else { place(nAnts); F = null; } }
      if (ready && !rebuilt) { drawPlate(); draw({}); } idle = 0; hand.wake();
    },
    destroy() { hand.destroy(); stop.abort(); job = null; ver++; document.fonts?.removeEventListener?.('loadingdone', fonts); for (const c of [plate, cv]) { c.removeAttribute('width'); c.removeAttribute('height'); } btns.forEach((b) => b.setAttribute('aria-pressed', 'false')); },
  };
}
