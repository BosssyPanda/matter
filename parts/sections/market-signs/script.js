const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

/* The alphabet of one brush. Centre lines of the strokes, cap height 1, y down. Each sign is two to four strokes, in the order and direction the hand pulls them. */
const arc = (cx, cy, rx, ry, a0, a1) => { const n = Math.max(3, Math.ceil(Math.abs(a1 - a0) / 9)), r = []; for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180; r.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return r; };
const G = {
  A: [.66, [[[.33, 0], [0, 1]], [[.33, 0], [.66, 1]], [[.12, .66], [.54, .66]]]],
  B: [.6, [[[0, 0], [0, 1]], [[0, 0], [.3, 0], ...arc(.3, .25, .24, .25, -90, 90), [0, .5]], [[0, .5], [.34, .5], ...arc(.34, .75, .26, .25, -90, 90), [0, 1]]]],
  C: [.6, [arc(.3, .5, .3, .5, -42, -180), arc(.3, .5, .3, .5, 180, 42)]],
  D: [.62, [[[0, 0], [0, 1]], [[0, 0], [.2, 0], ...arc(.2, .5, .42, .5, -90, 90), [0, 1]]]],
  E: [.5, [[[0, 0], [0, 1]], [[0, 0], [.5, 0]], [[0, .5], [.42, .5]], [[0, 1], [.5, 1]]]],
  F: [.48, [[[0, 0], [0, 1]], [[0, 0], [.48, 0]], [[0, .5], [.4, .5]]]],
  G: [.62, [arc(.31, .5, .31, .5, -42, -180), arc(.31, .5, .31, .5, 180, 0), [[.63, .52], [.34, .52]]]],
  H: [.6, [[[0, 0], [0, 1]], [[.6, 0], [.6, 1]], [[0, .5], [.6, .5]]]],
  I: [.34, [[[.17, 0], [.17, 1]], [[0, 0], [.34, 0]], [[0, 1], [.34, 1]]]],
  J: [.46, [[[.08, 0], [.46, 0]], [[.38, 0], [.38, .72], ...arc(.2, .72, .18, .28, 0, 155)]]],
  K: [.58, [[[0, 0], [0, 1]], [[.56, 0], [.02, .6]], [[.16, .42], [.6, 1]]]],
  L: [.46, [[[0, 0], [0, 1]], [[0, 1], [.46, 1]]]],
  M: [.84, [[[0, 1], [0, 0]], [[0, 0], [.42, .72]], [[.84, 0], [.42, .72]], [[.84, 0], [.84, 1]]]],
  N: [.6, [[[0, 0], [0, 1]], [[0, 0], [.6, 1]], [[.6, 0], [.6, 1]]]],
  O: [.66, [arc(.33, .5, .33, .5, -90, -270), arc(.33, .5, .33, .5, -90, 90)]],
  P: [.56, [[[0, 0], [0, 1]], [[0, 0], [.3, 0], ...arc(.3, .28, .26, .28, -90, 90), [0, .56]]]],
  Q: [.66, [arc(.33, .5, .33, .5, -90, -270), arc(.33, .5, .33, .5, -90, 90), [[.4, .72], [.68, 1.08]]]],
  R: [.58, [[[0, 0], [0, 1]], [[0, 0], [.3, 0], ...arc(.3, .27, .26, .27, -90, 90), [0, .54]], [[.28, .56], [.6, 1]]]],
  S: [.54, [arc(.27, .25, .27, .25, -40, -270), arc(.27, .75, .27, .25, -90, 140)]],
  T: [.62, [[[0, 0], [.62, 0]], [[.31, 0], [.31, 1]]]],
  U: [.6, [[[0, 0], [0, .7], ...arc(.3, .7, .3, .3, 180, 90)], [[.6, 0], [.6, .7], ...arc(.3, .7, .3, .3, 0, 90)]]],
  V: [.7, [[[0, 0], [.35, 1]], [[.7, 0], [.35, 1]]]],
  W: [1, [[[0, 0], [.25, 1]], [[.5, .12], [.25, 1]], [[.5, .12], [.75, 1]], [[1, 0], [.75, 1]]]],
  X: [.64, [[[0, 0], [.64, 1]], [[.64, 0], [0, 1]]]],
  Y: [.64, [[[0, 0], [.32, .5]], [[.64, 0], [.32, .5]], [[.32, .5], [.32, 1]]]],
  Z: [.58, [[[0, 0], [.58, 0]], [[.54, 0], [.04, 1]], [[0, 1], [.58, 1]]]],
  0: [.5, [arc(.25, .5, .25, .5, -90, -270), arc(.25, .5, .25, .5, -90, 90)]],
  1: [.3, [[[0, .26], [.3, 0]], [[.3, 0], [.3, 1]]]],
  2: [.54, [[...arc(.27, .27, .27, .27, -170, 30), [0, 1]], [[0, 1], [.56, 1]]]],
  3: [.52, [arc(.26, .25, .24, .25, -160, 90), [[.12, .5], [.26, .5], ...arc(.26, .75, .27, .25, -90, 155)]]],
  4: [.6, [[[.42, 0], [0, .7]], [[0, .7], [.6, .7]], [[.42, 0], [.42, 1]]]],
  5: [.54, [[[.52, 0], [.04, 0], [0, .46]], [[.02, .5], ...arc(.27, .72, .28, .28, -145, 150)]]],
  6: [.56, [[[.5, .03], [.3, .08], [.08, .36], [0, .68]], arc(.28, .72, .28, .28, 180, -180)]],
  7: [.56, [[[0, 0], [.56, 0]], [[.56, 0], [.16, 1]]]],
  8: [.56, [arc(.28, .25, .24, .25, 90, 450), arc(.28, .75, .28, .25, -90, 270)]],
  '.': [0, [[[0, .95], [0, 1]], [[.03, .93], [.03, 1]]]],
  ',': [.04, [[[0, .93], [0, 1]], [[0, 1], [-.08, 1.24]]]],
  '/': [.5, [[[.5, -.02], [.25, .5]], [[.28, .46], [0, 1.02]]]],
  '+': [.5, [[[0, .5], [.5, .5]], [[.25, .22], [.25, .78]]]],
  '-': [.38, [[[0, .55], [.2, .55]], [[.16, .55], [.38, .55]]]],
  ':': [0, [[[0, .3], [0, .34]], [[0, .95], [0, 1]]]],
  '!': [0, [[[0, 0], [0, .68]], [[0, .96], [0, 1]]]],
  '?': [.5, [[...arc(.25, .27, .25, .27, -170, 40), [.25, .68]], [[.25, .96], [.25, 1]]]],
  '%': [.82, [arc(.14, .16, .12, .16, -90, 270), arc(.68, .84, .12, .16, -90, 270), [[.78, 0], [.04, 1]]]],
  "'": [0, [[[0, 0], [0, .22]], [[.03, .02], [.03, .2]]]],
  $: [.5, [arc(.25, .27, .25, .22, -35, -270), arc(.25, .72, .25, .22, -90, 145), [[.25, -.12], [.25, 1.12]]]],
  '\u20ac': [.6, [arc(.3, .5, .3, .5, -42, -180), arc(.3, .5, .3, .5, 180, 42), [[-.08, .38], [.46, .38]], [[-.08, .62], [.44, .62]]]],
  '\u00a3': [.54, [[...arc(.3, .28, .24, .28, -28, -180), [.06, .62], [.06, .95]], [[-.04, 1], [.56, 1]], [[-.06, .55], [.32, .55]]]],
};
G[9] = [G[6][0], G[6][1].map((s) => s.map(([x, y]) => [G[6][0] - x, 1 - y]))];
const ALT = { '\u2019': "'", '\u2018': "'", '&': '+', '*': '+', '(': '-', ')': '-', '=': '-', '\u2013': '-', '\u2014': '-', '\u00df': 'S', '@': 'O', '#': 'H', ';': ',' };
const sym = (ch) => { const b = (ch.normalize('NFD')[0] || '?').toUpperCase(); return b === ' ' ? ' ' : G[b] ? b : ALT[b] || (G[ch] ? ch : '?'); };
/** Width of a text in units of the cap height, without the jitter. */
const measure = (str, sw, tr) => { let x = 0; for (const ch of Array.from(str)) { const k = sym(ch); x += k === ' ' ? .32 + tr : G[k][0] + sw + tr; } return Math.max(0, x - tr); };

/** One letter, drawn afresh: no two of the same kind are quite alike. */
function glyph(k, r, wob) {
  const [w, ss] = G[k], sx = 1 + (r() - .5) * .08, rot = (r() - .5) * .06, A = wob * (.5 + r()), B = wob * (.5 + r()), p1 = r() * 6.3, p2 = r() * 6.3, w1 = 2 + r() * 2, w2 = 2 + r() * 2, cx = w * sx / 2, co = Math.cos(rot), si = Math.sin(rot);
  return { w: w * sx, strokes: ss.map((s) => { const ox = (r() - .5) * wob * 1.2, oy = (r() - .5) * wob * 1.2; return s.map(([x, y]) => { const dx = x * sx - cx, dy = y - .5; let X = cx + dx * co - dy * si, Y = .5 + dx * si + dy * co; X += A * Math.sin(w1 * Y + p1) + ox; Y += B * Math.sin(w2 * X + p2) + oy; return [X, Y]; }); }) };
}

/** A stroke of a round brush: sampled centre line, and bristles that carry the paint for different lengths. Fat and wet at the start, dry and streaky at the end. */
function mk(pts, W, r, o = {}) {
  const cap = o.cap || W * 5, p = [pts[0]];
  for (let i = 1; i < pts.length; i++) { const a = p[p.length - 1], b = pts[i]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > .2) p.push(b); }
  if (p.length < 2) p.push([p[0][0] + .05, p[0][1] + .05]);
  const ext = (a, b, e) => { const dx = a[0] - b[0], dy = a[1] - b[1], l = Math.hypot(dx, dy) || 1; return [a[0] + dx / l * e * cap, a[1] + dy / l * e * cap]; };
  const e0 = o.e0 ?? r() * .05 - .008, e1 = o.e1 ?? r() * .06 - .005;
  p[0] = ext(p[0], p[1], e0); p[p.length - 1] = ext(p[p.length - 1], p[p.length - 2], e1);
  let len = 0; const cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const ds = Math.max(1.2, W * .2), N = Math.max(3, Math.ceil(len / ds) + 1); let X = new Float32Array(N), Y = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++) { const t = len * i / (N - 1); while (j < p.length - 2 && cum[j + 1] < t) j++; const f = (t - cum[j]) / ((cum[j + 1] - cum[j]) || 1); X[i] = mix(p[j][0], p[j + 1][0], f); Y[i] = mix(p[j][1], p[j + 1][1], f); }
  if (N > 5 && !o.keep) for (let pass = 0; pass < 2; pass++) { const X2 = X.slice(), Y2 = Y.slice(); for (let i = 1; i < N - 1; i++) { X2[i] = (X[i - 1] + 2 * X[i] + X[i + 1]) / 4; Y2[i] = (Y[i - 1] + 2 * Y[i] + Y[i + 1]) / 4; } X = X2; Y = Y2; }
  const NX = new Float32Array(N), NY = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), tx = X[b] - X[a], ty = Y[b] - Y[a], l = Math.hypot(tx, ty) || 1; NX[i] = -ty / l; NY[i] = tx / l; }
  const K = W < 4.5 ? 1 : W < 8 ? 2 : clamp(Math.round(W / 2.6), 3, 18), fw = K === 1 ? W : Math.max(1.2, W / K * 1.5), span = W - fw, dry = W < 5 ? Math.min(o.dry ?? .3, .1) : (o.dry ?? .3) * (.75 + r() * .5), fib = [], L1 = Math.max(len, 1);
  for (let f = 0; f < K; f++) {
    const off = K === 1 ? 0 : (f / (K - 1) - .5) * span, e = K === 1 ? 0 : Math.abs(off) / (span / 2);
    const te = clamp(1 - dry * (.08 + .92 * Math.pow(e, 1.3) * (.55 + .45 * r())), .5, 1), iv = [];
    if (W < 5 || K === 1) iv.push([0, te]);
    else { const zl = (.14 + .3 * r()) * (.3 + .7 * e), tz = Math.max(.42, te - zl); iv.push([0, tz]); let cur = tz; while (cur < te - .01) { const gap = W * (.1 + r() * .3) * (1 + 2.2 * (cur - tz) / Math.max(.05, te - tz)) / L1, seg = W * (1.1 + r() * 3.2) / L1; cur += gap; if (cur >= te) break; iv.push([cur, Math.min(te, cur + seg)]); cur += seg; } }
    fib.push({ o: off, iv });
  }
  return { X, Y, NX, NY, N, len, W, fw, fib, blobR: W * .5 * (1 + .07 * r()), t0: 0, wt: len + W * 2 };
}
const pack = (st) => { let t = 0; for (const s of st) { s.t0 = t; t += s.wt; } return { st, tot: t }; };
const move = (w, dx, dy) => { for (const s of w.st) { for (let i = 0; i < s.N; i++) { s.X[i] += dx; s.Y[i] += dy; } } };

/** Lays out a text in the alphabet above. Returns strokes with the time each one takes. */
function write(str, cap, key, o = {}) {
  const sw = o.sw ?? .18, tr = o.track ?? .06, wob = (o.wob ?? .014) * (cap < 20 ? .6 : 1), dry = o.dry ?? .3, out = []; let x = 0, i = 0;
  for (const ch of Array.from(str)) {
    const k = sym(ch); i++;
    if (k === ' ') { x += (.32 + tr) * cap; continue; }
    const r = rng(hash(key + '|' + i + '|' + k)), g = glyph(k, r, wob), jy = (r() - .5) * .035, Wd = sw * cap * (.9 + .2 * r());
    for (const s of g.strokes) out.push(mk(s.map(([gx, gy]) => [x + (gx + sw / 2) * cap, (gy + sw / 2 + jy) * cap]), Wd * (.94 + .12 * r()), r, { dry, cap }));
    x += (g.w + sw + tr) * cap;
  }
  return { ...pack(out), w: Math.max(0, x - tr * cap), h: (1 + sw) * cap, cap };
}

/** Puts the paint on. u is how far the brush has come, 0 to 1. */
function paint(c, s, u, col) {
  if (u <= 0) return; const { X, Y, NX, NY, N } = s, M = N - 1; c.strokeStyle = c.fillStyle = col; c.lineWidth = s.fw; c.lineCap = c.lineJoin = 'round'; c.beginPath();
  for (const f of s.fib) for (const [a, b0] of f.iv) {
    if (a >= u) break; const b = Math.min(b0, u), fa = a * M, fb = b * M; let first = true;
    const put = (fp) => { const i = Math.min(M - 1, fp | 0), g = fp - i, sc = f.o * (1 + .09 * Math.exp(-fp / M * 7)), x = X[i] + (X[i + 1] - X[i]) * g + (NX[i] + (NX[i + 1] - NX[i]) * g) * sc, y = Y[i] + (Y[i + 1] - Y[i]) * g + (NY[i] + (NY[i + 1] - NY[i]) * g) * sc; if (first) { c.moveTo(x, y); first = false; } else c.lineTo(x, y); };
    put(fa); for (let i = Math.ceil(fa + 1e-6); i < fb; i++) put(i); put(fb);
  }
  c.stroke(); c.beginPath(); c.arc(X[0], Y[0], s.blobR, 0, TAU); c.fill();
}
const paintW = (c, w, g, col) => { const T = g * w.tot; for (const s of w.st) { const u = (T - s.t0) / s.wt; if (u <= 0) break; paint(c, s, Math.min(1, u), col); } };

const DAY = ['#ff3d7f', '#ff7a1a', '#d7f205', '#f3f0e6'], BLACK = '#16130f', BLUE = '#1746d1', LIME = '#d7f205', GREEN = [14, 59, 42], TOMATO = [217, 48, 31], ORANGE = [255, 122, 26];
const DEF = { names: 'One seat, Five seats, Everybody', prices: '9, 29, 79', lines: 'All tools, 20 GB, email help | All tools, 100 GB, chat and email help | All tools, 2 TB, help by phone' };
const RO = .5, SIG = .34;
const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const ratio = (a, b) => { const x = lum(a) + .05, y = lum(b) + .05; return Math.max(x, y) / Math.min(x, y); };
const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const hex = (a) => '#' + a.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
const sep = (c, g, min) => { let r = c.slice(); const to = lum(g) < .3 ? [255, 255, 255] : [0, 0, 0]; for (let i = 0; i < 6 && ratio(r, g) < min; i++) r = mixc(r, to, .18); return r; };
const money = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : v.toFixed(2));
const split = (s, ch) => String(s ?? '').split(ch).map((v) => v.trim());
const WORD = { $: 'dollars', '\u20ac': 'euros', '\u00a3': 'pounds' };
const inQuad = (q, x, y) => { let s = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], v = (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]); if (v !== 0) { if (s && Math.sign(v) !== s) return false; s = Math.sign(v); } } return true; };
/** Lines from a word list that fit a width given in cap heights. */
function wrap(str, max) { const words = str.replace(/([0-9]) ([A-Za-z%]{1,3})(?=[ ,.]|$)/g, '$1~$2').split(' ').filter(Boolean), go = (m) => { const out = []; let cur = ''; for (const w of words) { const t = cur ? cur + ' ' + w : w; if (cur && measure(t.replace(/~/g, ' '), .2, .06) > m) { out.push(cur.replace(/~/g, ' ')); cur = w; } else cur = t; } if (cur) out.push(cur.replace(/~/g, ' ')); return out; }, first = go(max); if (first.length < 2) return first; let m = max; for (let i = 0; i < 12; i++) { const t = go(m * .93); if (t.length !== first.length) break; m *= .93; } return go(m); }
/** A hand-pulled line: a few points that wander a little. */
const hand = (x0, y0, x1, y1, r, wob = 2, n = 5) => { const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, p = []; for (let i = 0; i <= n; i++) { const t = i / n, w = i === 0 || i === n ? 0 : (r() - .5) * 2 * wob; p.push([x0 + dx * t + nx * w, y0 + dy * t + ny * w]); } return p; };

export function mount(root, options = {}) {
  let o = { ...DEF, billing: 'a month', cut: 20, money: '$', ...options };
  const q = (k) => root.querySelector('.mt-market-signs__' + k), cv = root.querySelector('canvas'), c = cv.getContext('2d'), cardsEl = q('cards'), swEl = q('sw'), bM = q('m'), bY = q('y'), printEl = q('print'), say = q('say'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), scratch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  let W = 0, H = 0, R = 1, S = 1, cur = null, sel = -1, mouseIdx = -1, focusIdx = -1, hot = -1, Tg = o.billing === 'a year' ? 1 : 0, Tt = Tg, swR = o.billing === 'a year' ? [0, 1] : [1, 0], job = null, touchT = 0, pumpBeat = 0, beat = 0, last = 0, near = true, gone = false, gen = 0;
  const on = (el, k, f, opt) => el.addEventListener(k, f, { signal: stop.signal, ...opt });
  const layer = () => { const e = document.createElement('canvas'); e.width = Math.round(W * R); e.height = Math.round(H * R); const x = e.getContext('2d'); x.setTransform(R, 0, 0, R, 0, 0); return { cv: e, x }; };
  const rgbOf = (css) => { scratch.clearRect(0, 0, 1, 1); scratch.fillStyle = '#000'; scratch.fillStyle = css; scratch.fillRect(0, 0, 1, 1); const d = scratch.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const palette = () => {
    const e = document.createElement('i'); root.append(e); const get = (v) => { e.style.color = v; return rgbOf(getComputedStyle(e).color); }; const g = get('var(--ground)'), ink = get('var(--ink)'), dark = lum(g) < .3; e.remove();
    const crate = sep(GREEN, g, 1.3), tom = sep(TOMATO, g, 1.3), orange = sep(mixc(TOMATO, ORANGE, .28), g, 1.3);
    return { g, ground: hex(g), ink: hex(ink), shade: hex(mixc(g, [0, 0, 0], .34)), wash: hex(mixc(g, dark ? [255, 255, 255] : [0, 0, 0], .06)), signal: dark ? LIME : BLUE, crate: hex(crate), post: hex(mixc(crate, [0, 0, 0], .38)), tomato: hex(tom), orange: hex(orange), orange2: hex(mixc(orange, [0, 0, 0], .14)), leaf: hex(sep([47, 138, 85], g, 1.3)), leaf2: hex(sep([29, 107, 66], g, 1.3)), pale: '#e9efd2', rind: hex(sep([23, 102, 62], g, 1.3)), flesh: '#dcec7a', pit: '#c3d257' };
  };
  const list = () => {
    const nm = split(o.names, ',').filter(Boolean).map((v) => Array.from(v).slice(0, 22).join('')), n = clamp(nm.length, 3, 4), pr = split(o.prices, ','), ln = split(o.lines, '|'), dn = split(DEF.names, ','), dp = [9, 29, 79, 149], dl = split(DEF.lines, '|'), out = [];
    for (let i = 0; i < n; i++) { let p = parseFloat(pr[i]), word = ''; if (!isFinite(p)) { if (pr[i]) word = Array.from(pr[i]).slice(0, 10).join('').toUpperCase(); p = dp[i] ?? 99; } p = clamp(Math.round(p * 100) / 100, 0, 99999.99); let l = ln[i] ?? dl[i] ?? ''; if (Array.from(l).length > 70) l = Array.from(l).slice(0, 67).join('') + '...'; out.push({ name: nm[i] || dn[i] || 'Offer', price: p, word, line: l }); }
    return out;
  };
  const cutOf = () => clamp(parseFloat(o.cut) || 0, 0, 90), yearly = (p) => Math.round(p * (1 - cutOf() / 100) * 100) / 100;

  /* ---------- where everything stands ---------- */
  function geometry(n) {
    const tall = W / H < 1.3, ku = tall ? Math.min(W / 390, H / 844) : Math.min(W / 1440, H / 810), fs = tall ? ku * .62 : ku, yc = H - (tall ? 124 : 168) * ku, Lg = { tall, ku, fs, yc, cards: [] };
    Lg.crates = (tall ? [[-.05, .37], [.34, .68], [.62, 1.05]] : [[-.05, .335], [.31, .675], [.65, 1.05]]).map(([a, b]) => [a * W, b * W]);
    Lg.tops = [yc + 10 * fs, yc - 6 * fs, yc + 16 * fs];
    const mk1 = (i, cx, w, h, bottom, roll, yaw) => { const top = bottom - h, sg = .07; return { i, cx, w, h, gap: yc - bottom, roll0: roll, yaw0: yaw, bx: cx - (yc - bottom + h / 2) * Math.sin(roll * Math.PI / 180), by: yc + 40 * fs, pad: w * .06, d: w * 2.6, sg, lift: clamp(top - sg * h - 6, 0, .14 * h) }; };
    if (!tall) {
      const sp = n === 4 ? [[.105, .15, 1.14, 190, -4, 24, .2], [.285, .12, 1.22, 205, 5, -28, .2], [.55, .27, 1.02, 165, -2, 13, .08], [.86, .19, 1.1, 170, 3, -22, .16]] : [[.165, .205, 1.08, 190, -5, 27, .2], [.4, .15, 1.24, 215, 6, -30, .2], [.745, .33, 1, 168, -2, 14, .06]];
      const qq = clamp((H / 810) / (W / 1440), 1, 1.25);
      sp.forEach(([f, wf, a, g, roll, yaw, mt], i) => { let w = wf * W * qq, h = w * a; const bottom = yc - g * ku; if (bottom - h < mt * H) { h = bottom - mt * H; w = h / a; } Lg.cards.push(mk1(i, f * W, w, h, bottom, roll, yaw)); });
      Lg.sw = { x: 40 * ku, y: 34 * ku, cap: 44 * ku }; Lg.print = { x: 40 * ku, w: Math.min(W * .32, 460 * ku + 40) };
    } else {
      const sp = n === 4 ? [[.26, .49, 1, 0, 0, -3, 22], [.75, .43, 1.08, 0, .09, 3.5, -26], [.3, .5, 1, 1, 0, -2, 14], [.76, .42, .98, 1, .04, 2.5, -18]] : [[.26, .49, 1, 0, 0, -3, 22], [.75, .43, 1.08, 0, .09, 3.5, -26], [.5, .88, .92, 1, 0, -1.2, 10]], T1 = 112 * ku, bl = yc - 80 * ku, Hs = bl - T1;
      sp.forEach(([f, wf, a, row, dy, roll, yaw], i) => { let w = wf * W, h = w * a; const cap = row ? (n === 4 ? .36 : .46) : (n === 4 ? .33 : .4); if (h > cap * Hs) { h = cap * Hs; w = h / a; } const bottom = row ? bl : T1 + dy * Hs + h; Lg.cards.push(mk1(i, f * W, w, h, bottom, roll, yaw)); });
      Lg.sw = { x: 22 * ku, y: 24 * ku, cap: 28 * ku }; Lg.print = { x: 22 * ku, w: W - 44 * ku };
    }
    return Lg;
  }

  /* ---------- the painted stall: wall, words of the switch, crates and fruit ---------- */
  function makeBack(nb) {
    const b = layer(), x = b.x, Lg = nb.L, r = rng(hash('wall' + W + '|' + H)); x.fillStyle = nb.pal.ground; x.fillRect(0, 0, W, H);
    const bands = 9; for (let i = 0; i < bands; i++) { const y = (i + .5) * H / bands + (r() - .5) * H * .05, bw = H / bands * 1.25; paint(x, mk(hand(-W * .16 - r() * W * .08, y, W * 1.08, y + (r() - .5) * H * .04, r, H * .01), bw, r, { dry: .5 }), 1, nb.pal.wash); }
    const s = Lg.sw; nb.words = []; let px = s.x;
    ['A MONTH', 'A YEAR'].forEach((t, j) => { const wd = write(t, s.cap, 'switch' + j, { sw: .19, dry: .35, track: .07 }), w = wd.w, h = wd.h; x.save(); x.translate(px, s.y); paintW(x, wd, 1, nb.pal.ink); x.restore(); const rr = rng(hash('sring' + j)), ex = s.cap * .42, ey = s.cap * .3, cx = px + w / 2, cy = s.y + h / 2, rx = w / 2 + ex, ry = h / 2 + ey, pts = [], t0 = -125 + rr() * 20; for (let a = 0; a <= 392; a += 7) { const th = (t0 + a) * Math.PI / 180, k = 1 + .05 * a / 392 + .012 * Math.sin(th * 3 + j); pts.push([cx + Math.cos(th) * rx * k, cy + Math.sin(th) * ry * k]); } nb.words.push({ x: px, y: s.y, w, h, ring: mk(pts, s.cap * .13, rr, { dry: .5, e0: 0, e1: 0 }) }); px += w + s.cap * 1.1; });
    return b;
  }
  function makeFront(nb) {
    const f = layer(), x = f.x, Lg = nb.L, P = nb.pal, r = rng(hash('stall' + W + '|' + H)), fs = Lg.fs, br = (pts, w, col, o2) => paint(x, mk(pts, w, r, o2), 1, col);
    const orange = (cx, cy, rr, col, hi) => { const a0 = r() * TAU, pts = [], n = 36; for (let i = 0; i < n + 1; i++) { const t = i / n, a = a0 + t * 1.4 * TAU, rad = rr * mix(.72, .3, t); pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * .97]); } br(pts, rr * .5, col, { dry: .06, e0: 0, e1: 0 }); br([[cx, cy], [cx + .5, cy + .5]], rr * .62, col, { dry: 0 }); br(arc(cx, cy, rr * .66, rr * .62, 198, 262), rr * .13, hi, { dry: .35, e0: 0, e1: 0 }); br([[cx - rr * .09, cy - rr * .66], [cx + rr * .1, cy - rr * .61]], rr * .13, P.crate, { dry: 0, e0: 0, e1: 0 }); };
    const crates = Lg.crates, tops = Lg.tops, lighter = (h2) => hex(mixc(rgbOf(h2), [255, 255, 255], .32));
    /* oranges, in the left crate: big, and cut by the edge of the frame */
    { const [x0, x1] = crates[0], t = tops[0]; for (const [dx, dy, rr, col] of [[40, -48, 58, P.orange2], [160, -52, 58, P.orange], [280, -46, 56, P.orange2], [0, -26, 68, P.orange], [122, -30, 70, P.tomato], [246, -26, 68, P.orange], [364, -30, 70, P.orange2]]) { const cx = x0 + (dx + 40) * fs; if (cx < x1 - 50 * fs) orange(cx, t + dy * fs, rr * fs, col, lighter(col)); } }
    /* leeks, lying in the middle crate */
    { const [x0] = crates[1], t = tops[1]; [[2, 20, 370, -1.2], [30, -4, 395, 1.8], [56, 30, 350, -2.4]].forEach(([dy, dx, len, ang]) => { const xa = x0 + (34 + dx) * fs, ya = t - dy * fs, a = ang * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux, L0 = len * fs, sx = xa + ux * L0 * .54, sy = ya + uy * L0 * .54;
        for (let k = -1; k <= 1; k++) br([[xa, ya + k * 4 * fs], [xa - 24 * fs * ux + k * 6 * fs * nx, ya - 24 * fs * uy + k * 9 * fs * ny]], 3.2 * fs, P.pale, { dry: 0 });
        br([[xa, ya], [sx, sy]], 34 * fs, P.pale, { dry: .2 });
        [[-.07, 24, P.leaf2, 1], [.05, 21, P.leaf, .94], [0, 19, P.leaf, 1]].forEach(([da, wv, col, sc]) => { const aa = a + da, tx = sx - ux * 10 * fs + Math.cos(aa) * L0 * .5 * sc, ty = sy - uy * 10 * fs + Math.sin(aa) * L0 * .5 * sc; br(hand(sx - ux * 10 * fs, sy - uy * 10 * fs, tx, ty, r, 3 * fs), wv * fs, col, { dry: .55 }); }); }); }
    /* half a melon, cut, sunk into the right crate */
    { const [x0, x1] = crates[2], t = tops[2], cx = x0 + (x1 - x0) * .62, cy = t + 6 * fs, rr = 122 * fs; br(arc(cx, cy, rr - 13 * fs, rr - 13 * fs, -180, 0), 27 * fs, P.rind, { dry: .3, keep: 1 }); br(arc(cx, cy, rr - 50 * fs, rr - 50 * fs, -180, 0), 48 * fs, P.flesh, { dry: .2, keep: 1 }); br(arc(cx, cy, rr - 96 * fs, rr - 96 * fs, -179, 0), 36 * fs, P.pit, { dry: .2, keep: 1 }); br([[cx - rr * .1, cy - 3 * fs], [cx + rr * .1, cy - 2 * fs]], 30 * fs, P.pit, { dry: .2 }); for (const [a0, a1] of [[-170, -140], [-125, -88], [-72, -40], [-28, -6]]) br(arc(cx, cy, rr - 13 * fs, rr - 13 * fs, a0 + r() * 6, a1), 8 * fs, lighter(P.rind), { dry: .5, keep: 1 });
      for (let i = 0; i < 12; i++) { const a = (-172 + i * 14 + (r() - .5) * 6) * Math.PI / 180, rd = rr * (.1 + r() * .3), px = cx + Math.cos(a) * rd, py = cy + Math.sin(a) * rd * .9, ta = a + Math.PI / 2 + (r() - .5) * .8; br([[px, py], [px + Math.cos(ta) * 10 * fs, py + Math.sin(ta) * 10 * fs]], 6.5 * fs, P.crate, { dry: 0, e0: 0, e1: 0 }); } }
    /* the crates: one stroke of dark green for every board */
    crates.forEach(([x0, x1], j) => { const t = tops[j], pitch = 56 * fs, n = Math.ceil((H - t) / pitch) + 1, lr = j === 0 ? 1 : j === 2 ? -1 : (r() < .5 ? 1 : -1), xa = Math.max(x0, -40 * fs), xb = Math.min(x1, W + 40 * fs);
      for (let i = 0; i < n; i++) { const y = t + 27 * fs + i * pitch, a = xa + (r() - .5) * 8 * fs, b = xb + (r() - .5) * 8 * fs, d = (j === 1 ? (i % 2 ? -1 : 1) : lr); br(hand(d > 0 ? a : b, y + (r() - .5) * 3 * fs, d > 0 ? b : a, y + (r() - .5) * 3 * fs, r, 1.6 * fs), 52 * fs, P.crate, { dry: .42 }); }
      for (const [px, vis] of [[x0 + 17 * fs, x0 > -20 * fs], [x1 - 17 * fs, x1 < W + 20 * fs]]) if (vis) br([[px, t + 20 * fs], [px + (r() - .5) * 2 * fs, H + 30 * fs]], 32 * fs, P.post, { dry: .3 }); });
    { const [x0, x1] = crates[1], t = tops[1]; const wd = write('10 KG', 38 * fs, 'stencil', { sw: .2, dry: .45, track: .09 }); x.save(); x.translate(x0 + (x1 - x0) * .5 - wd.w / 2, t + 16 * fs); x.rotate(-.012); paintW(x, wd, 1, P.pale); x.restore(); }
    return f;
  }

  /* ---------- one sign on its stick ---------- */
  function figure(intStr, cents, key) {
    const d = write(intStr, 100, key + 'd', { sw: .2, wob: .012, dry: .42, track: .05 }), cc = write(cents, 25, key + 'c', { sw: .22, wob: .02, dry: .2, track: .05 }), gx = d.w + 9; move(cc, gx, 0);
    const r = rng(hash(key + 'u')), y1 = cc.h + 7, y2 = y1 + 9.5, ux = gx - 1, uw = cc.w + 3;
    const u1 = mk([[ux, y1], [ux + uw, y1 + r() * 1.6 - .8]], 5, r, { cap: 25, dry: .3 }), u2 = mk([[ux + uw * .06, y2 + r()], [ux + uw * .94, y2 + r() * 1.6 - .8]], 5, r, { cap: 25, dry: .3 });
    return { ...pack([...d.st, ...cc.st, u1, u2]), w: gx + cc.w + 3, h: d.h };
  }
  const priceParts = (v) => { const s = v.toFixed(2), i = s.indexOf('.'); return [s.slice(0, i), s.slice(i + 1)]; };
  function makeCard(nb, sp, k) {
    const cw = k.w, ch = k.h, P = k.pad, Pal = nb.pal, key = 'card' + k.i, r = rng(hash(key + '|' + sp.name)), j = (a) => (r() - .5) * 2 * a;
    k.name = sp.name; k.price = sp.price; k.word = sp.word; k.line = sp.line; k.day = DAY[k.i % 4];
    k.FW = Math.ceil((cw + 2 * P) * S); k.FH = Math.ceil((ch + 2 * P) * S);
    for (const nm of ['cf', 'cg']) { k[nm] = document.createElement('canvas'); k[nm].width = k.FW; k[nm].height = k.FH; }
    const fx = k.cf.getContext('2d'); fx.setTransform(S, 0, 0, S, P * S, P * S);
    let poly = [[j(.008 * cw) + .004 * cw, j(.006 * ch)], [cw - .004 * cw + j(.008 * cw), j(.006 * ch)], [cw + j(.008 * cw), ch + j(.006 * ch)], [j(.008 * cw), ch + j(.006 * ch)]];
    if (k.i === 1) poly = [poly[0], poly[1], poly[2], [.09 * cw, ch + j(.004 * ch)], [j(.006 * cw), ch - .09 * cw]]; else if (k.i === 2) { poly[0][1] += .012 * ch; poly[1][1] -= .008 * ch; } else if (k.i === 3) poly[1] = [cw - .08 * cw, poly[1][1]], poly.splice(2, 0, [cw + j(.004 * cw), .08 * cw]);
    const trace = (dx) => { fx.beginPath(); poly.forEach(([px, py], n) => (n ? fx.lineTo(px + dx, py + dx) : fx.moveTo(px + dx, py + dx))); fx.closePath(); };
    fx.fillStyle = Pal.shade; trace(.022 * cw); fx.fill(); fx.fillStyle = '#b9ad94'; trace(0); fx.fill();
    fx.save(); trace(0); fx.clip(); { const w0 = ch * .26, rows = Math.ceil(ch / (w0 * .72)) + 1, rp = rng(hash(key + 'board')); for (let i = 0; i < rows; i++) { const y = -w0 * .35 + i * w0 * .72, dir = (i + k.i) % 2 ? -1 : 1; paint(fx, mk(hand(dir > 0 ? -cw * .3 : cw * 1.3, y, dir > 0 ? cw * 1.3 : -cw * .3, y + (rp() - .5) * ch * .02, rp, ch * .008), w0, rp, { dry: .16, e0: 0, e1: 0 }), 1, k.day); } } fx.restore();
    const m = .075 * cw, zw = cw - 2 * m, swN = .2, swL = .2;
    let capN = clamp(ch * .09, 14, 48); capN = Math.min(capN, zw / (measure(sp.name, swN, .06) * 1.04 + .001));
    const nameW = write(sp.name, capN, key + 'n', { sw: swN, dry: .28 }), nameTop = .06 * ch; fx.save(); fx.translate(m + j(.004 * cw), nameTop); fx.rotate(j(.012)); paintW(fx, nameW, 1, BLACK); fx.restore();
    let capL = clamp(ch * .052, 11.5, 26), lines = wrap(sp.line.toUpperCase(), zw / capL); const one = zw / (measure(sp.line.toUpperCase(), swL, .06) * 1.04 + .001); if (one >= capL * .74) { capL = Math.min(capL, one); lines = [sp.line.toUpperCase()]; }
    while (lines.length > 3 && capL > 9.5) { capL -= .5; lines = wrap(sp.line.toUpperCase(), zw / capL); } if (lines.length > 3) { lines = lines.slice(0, 3); lines[2] = lines[2] + '...'; }
    const caps = lines.map((t) => Math.min(capL, zw / (measure(t, swL, .06) * 1.04 + .001))), pitch = (n2) => caps[n2] * (1 + swL) * 1.32, blockH = caps.reduce((a, cp, n2) => a + caps[n2] * (1 + swL) + (n2 ? caps[n2] * .32 * (1 + swL) : 0), 0);
    let ly = ch - .065 * ch - blockH; const lineTop = ly;
    lines.forEach((t, n2) => { const wl = write(t, caps[n2], key + 'l' + n2, { sw: swL, dry: .22, track: .05, wob: .012 }); fx.save(); fx.translate(m + j(.003 * cw), ly + j(.6)); fx.rotate(j(.008)); paintW(fx, wl, 1, BLACK); fx.restore(); ly += caps[n2] * (1 + swL) * 1.32; });
    const zy = nameTop + (1 + swN) * capN + .045 * ch, zh = Math.max(.2 * ch, lineTop - .035 * ch - zy); k.zone = { x: m, y: zy, w: zw, h: zh };
    if (k.word) { const d = write(k.word, 100, key + 'o', { sw: .2, wob: .012, dry: .42, track: .05 }); k.old = { ...pack(d.st), w: d.w, h: d.h }; k.nw = k.old; k.sign = write('', 100, key + 's'); const smaxH = zh * .94 / 120; k.s1 = k.s2 = Math.min(smaxH, zw * .88 / k.old.w); }
    else {
    const [ia, ca] = priceParts(sp.price), [ib, cb] = priceParts(yearly(sp.price)); k.old = figure(ia, ca, key + 'o'); k.nw = figure(ib, cb, key + 'w'); k.sign = write(o.money, 100, key + 's', { sw: .2, dry: .3 });
    const smaxH = zh * .94 / 120, ws = k.sign.w * SIG, gp = 14, zf = zw * .88; k.s1 = Math.min(smaxH, zf / (ws + gp + k.old.w)); k.s2 = Math.min(k.s1, smaxH, zf / (ws + gp + RO * k.old.w + gp + k.nw.w)); }
    const rs = rng(hash(key + 'strike')), wo = k.old.w; k.strike = mk([[-14, 88 + rs() * 6], [wo * .5, 66], [wo + 16, 38 + rs() * 6]], 17, rs, { cap: 100, dry: .32, e0: 0, e1: 0, keep: 1 });
    const rr2 = rng(hash(key + 'ring')), cx = m + zw / 2, cy = zy + zh / 2, rx = zw / 2, ry = Math.min(zh / 2, ch * .3), pts = [], t0 = -118 + rr2() * 30; for (let a = 0; a <= 395; a += 6) { const th = (t0 + a) * Math.PI / 180, kk = 1 + .05 * a / 395 + .012 * Math.sin(th * 3 + k.i); pts.push([cx + Math.cos(th) * rx * kk, cy + Math.sin(th) * ry * kk]); }
    k.ring = mk(pts, clamp(cw * .05, 6, 26), rr2, { dry: .5, e0: 0, e1: 0 });
    Object.assign(k, { pull: 0, face: 0, lean: 0, vpull: 0, vface: 0, vlean: 0, pr: sel === k.i ? 1 : 0, st: null, drawn: '', quad: null });
    const old = cur?.cards[k.i]; if (old) Object.assign(k, { pull: old.pull, face: old.face, lean: old.lean, vpull: old.vpull, vface: old.vface, vlean: old.vlean, pr: old.pr });
    return k;
  }
  /** The moving paint of a sign: the struck price, the new price, the ring. */
  function figDraw(nb, k, st) {
    const x = k.cg.getContext('2d'), z = k.zone, { pS, b, pN, pR } = st; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, k.FW, k.FH); x.setTransform(S, 0, 0, S, k.pad * S, k.pad * S);
    if (k.word) { const s0 = k.s1, wq = k.old.w * s0; x.save(); x.translate(z.x + (z.w - wq) / 2, z.y + z.h / 2 - 60 * s0); x.scale(s0, s0); paintW(x, k.old, 1, BLACK); x.restore(); x.setTransform(S, 0, 0, S, k.pad * S, k.pad * S); paint(x, k.ring, pR, BLUE); return; }
    const sT = mix(k.s1, k.s2, b), sO = mix(k.s1, k.s2 * RO, b), gp = 14 * sT, sgs = SIG * sT, wSign = k.sign.w * sgs, wOld = k.old.w * sO, wNew = k.nw.w * k.s2, rowW = wSign + gp + wOld + b * (gp + wNew), x0 = z.x + (z.w - rowW) / 2, yB = z.y + z.h / 2 + 60 * sT;
    x.save(); x.translate(x0, yB - 120 * sT); x.scale(sgs, sgs); paintW(x, k.sign, 1, BLACK); x.restore();
    x.save(); x.translate(x0 + wSign + gp, yB - 120 * sO); x.scale(sO, sO); paintW(x, k.old, 1, BLACK); paint(x, k.strike, pS, BLUE); x.restore();
    if (pN > 0) { x.save(); x.translate(x0 + wSign + gp + wOld + gp, yB - 120 * k.s2); x.scale(k.s2, k.s2); paintW(x, k.nw, pN, BLACK); x.restore(); }
    x.setTransform(S, 0, 0, S, k.pad * S, k.pad * S); paint(x, k.ring, pR, BLUE);
  }
  const stOf = (k, n) => { const d = .1, T = clamp((Tg - d * k.i) / (1 - d * (n - 1)), 0, 1), e = clamp((T - .2) / .25, 0, 1); return { pS: clamp(T / .22, 0, 1), b: e * e * (3 - 2 * e), pN: clamp((T - .38) / .62, 0, 1), pR: k.pr }; };
  const stKey = (s) => [s.pS, s.b, s.pN, s.pR].map((v) => v.toFixed(3)).join(',');
  const refig = (nb, k, force) => { const s = stOf(k, cur.cards.length), sk = stKey(s); if (force || sk !== k.drawn) { figDraw(nb, k, s); k.drawn = sk; k.st = s; return true; } return false; };

  /* ---------- building, a slice at a time ---------- */
  function* build(token) {
    const items = list(), n = items.length, nb = { pal: palette(), L: geometry(n), cards: [] }; yield;
    nb.back = makeBack(nb); yield; nb.front = makeFront(nb); yield;
    for (let i = 0; i < n; i++) { const k = Object.assign({}, nb.L.cards[i]); makeCard(nb, items[i], k); nb.cards.push(k); yield; }
    for (const k of nb.cards) { const st0 = stOf(k, n); figDraw(nb, k, st0); k.drawn = stKey(st0); k.st = st0; } yield;
    if (token !== gen) return; cur = nb; commit(nb);
  }
  function commit(nb) {
    const Lg = nb.L, s = Lg.sw; hot = -1; cardsEl.replaceChildren(); nb.cards.forEach((k) => {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.i = String(k.i); b.style.width = k.w + 'px'; b.style.height = k.h + 'px'; k.btn = b; cardsEl.append(b);
      on(b, 'focus', () => { focusIdx = b.matches(':focus-visible') ? k.i : -1; pick(); }); on(b, 'blur', () => { focusIdx = -1; pick(); });
    });
    const wm = nb.words[0], wy = nb.words[1]; for (const [b, wd] of [[bM, wm], [bY, wy]]) Object.assign(b.style, { left: wd.x - s.cap * .3 + 'px', top: wd.y - s.cap * .2 + 'px', width: wd.w + s.cap * .6 + 'px', height: wd.h + s.cap * .4 + 'px' });
    const fpx = clamp(15.5 * Lg.ku, 13, 21); Object.assign(printEl.style, { left: Lg.print.x + 'px', top: s.y + s.cap * 1.2 + 16 * Lg.ku + 'px', width: Lg.print.w + 'px', fontSize: fpx + 'px' });
    label(); nb.cards.forEach((k) => k.btn.setAttribute('aria-pressed', k.i === sel ? 'true' : 'false'));
    if (sel >= nb.cards.length) sel = -1;
    wake();
  }
  const pump = () => { pumpBeat = 0; if (!job || gone) return; const t0 = performance.now(); while (performance.now() - t0 < 6) { const r = job.next(); if (r.done) { job = null; break; } } if (job) pumpBeat = requestAnimationFrame(pump); else { draw(); wake(); } };
  const rebuild = () => { gen++; job = null; cancelAnimationFrame(pumpBeat); if (!W || !H || gone) return; job = build(gen); pumpBeat = requestAnimationFrame(pump); };
  const payText = (k, yr) => k.word ? k.word : money(yr ? yearly(k.price) : k.price) + ' ' + (WORD[o.money] || o.money) + ' a month' + (yr ? ', paid a year ahead' : '');
  function label() {
    if (!cur) return; const yr = o.billing === 'a year';
    cur.cards.forEach((k) => { k.btn.setAttribute('aria-label', k.name + ', ' + payText(k, yr) + ', ' + k.line); });
    printEl.textContent = 'All prices in ' + o.money + ' for one month.' + (cutOf() > 0 ? ' Pay a year ahead and take ' + cutOf() + ' % off.' : '');
    bM.setAttribute('aria-pressed', yr ? 'false' : 'true'); bY.setAttribute('aria-pressed', yr ? 'true' : 'false');
  }

  /* ---------- pose, drawing ---------- */
  const pose = (k) => { const f = k.face, l = k.lean; return { roll: (k.roll0 * (1 - .85 * f) + l * 4.2) * Math.PI / 180, yaw: (k.yaw0 * (1 - f) - l * 8) * Math.PI / 180, s: 1 + k.sg * k.pull, lift: k.lift * k.pull }; };
  const toScreen = (k, p, xl, yl) => { const z = xl * Math.sin(p.yaw), pp = k.d / (k.d + z), X = xl * Math.cos(p.yaw) * pp * p.s, Y = -k.gap - p.lift - p.s * k.h / 2 + yl * pp * p.s, cr = Math.cos(p.roll), sr = Math.sin(p.roll); return [k.bx + X * cr - Y * sr, k.by + X * sr + Y * cr]; };
  const quadOf = (k, p) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => toScreen(k, p, a * k.w / 2, b * k.h / 2));
  function strips(src, k, yaw) {
    const cw = k.w, ch = k.h, P = k.pad, FW = src.width, FH = src.height, tw = cw + 2 * P, th = ch + 2 * P;
    if (Math.abs(yaw) < .006) { c.drawImage(src, -tw / 2, -th / 2, tw, th); return; }
    const N = 14, d = k.d, cs = Math.cos(yaw), sn = Math.sin(yaw), px = (xl) => { const z = xl * sn, p = d / (d + z); return [xl * cs * p, p]; }, sw = FW / N, e = 1;
    const tri = (A, B, C2) => { const mx = (A[0] + B[0] + C2[0]) / 3, my = (A[1] + B[1] + C2[1]) / 3; c.beginPath(); for (const [i, Q] of [A, B, C2].entries()) { const dx = Q[0] - mx, dy = Q[1] - my, l = Math.hypot(dx, dy) || 1, x = Q[0] + dx / l * e, y = Q[1] + dy / l * e; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.closePath(); c.clip(); };
    for (let j = 0; j < N; j++) {
      const [X0, p0] = px(-tw / 2 + tw * j / N), [X1, p1] = px(-tw / 2 + tw * (j + 1) / N), h0 = th * p0, h1 = th * p1, TL = [X0, -h0 / 2], TR = [X1, -h1 / 2], BR = [X1, h1 / 2], BL = [X0, h0 / 2], u0 = j * sw, us = Math.max(0, u0 - 1.5), ue = Math.min(FW, u0 + sw + 1.5);
      c.save(); tri(TL, TR, BL); c.transform((X1 - X0) / sw, (TR[1] - TL[1]) / sw, 0, h0 / FH, X0 - (X1 - X0) / sw * u0, TL[1] - (TR[1] - TL[1]) / sw * u0); c.drawImage(src, us, 0, ue - us, FH, us, 0, ue - us, FH); c.restore();
      c.save(); tri(TR, BR, BL); c.transform((BR[0] - BL[0]) / sw, (BR[1] - BL[1]) / sw, 0, h1 / FH, BR[0] - (BR[0] - BL[0]) / sw * (u0 + sw), BR[1] - (BR[1] - BL[1]) / sw * (u0 + sw) - h1); c.drawImage(src, us, 0, ue - us, FH, us, 0, ue - us, FH); c.restore();
    }
  }
  function drawCard(k, nb) {
    if (!k.cf) return; const p = pose(k), sw = Math.max(5, k.w * .032), fs = nb.L.fs;
    c.save(); c.translate(k.bx, k.by); c.rotate(p.roll); c.fillStyle = nb.pal.ink; const top = -(k.gap + p.lift + p.s * k.h * .58); c.beginPath(); c.moveTo(-sw / 2, top + sw * .5); c.lineTo(-sw * .1, top - sw * .25); c.lineTo(sw / 2, top + sw * .35); c.lineTo(sw / 2, 6 * fs - p.lift); c.lineTo(-sw / 2, 6 * fs - p.lift); c.closePath(); c.fill();
    c.translate(0, -k.gap - p.lift); c.scale(p.s, p.s); c.translate(0, -k.h / 2); strips(k.cf, k, p.yaw); strips(k.cg, k, p.yaw); c.restore(); k.quad = quadOf(k, p);
  }
  const order = () => { if (!cur) return []; return cur.cards.map((k) => k.i).sort((a, b) => ((a === hot ? 2 : a === sel ? 1 : 0) - (b === hot ? 2 : b === sel ? 1 : 0)) || a - b); };
  function draw() {
    c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H); if (!cur) return; c.drawImage(cur.back.cv, 0, 0, W, H);
    cur.words.forEach((wd, j) => { if (swR[j] > 0) paint(c, wd.ring, swR[j], cur.pal.signal); });
    for (const i of order()) drawCard(cur.cards[i], cur); c.drawImage(cur.front.cv, 0, 0, W, H);
    for (const k of cur.cards) { const [a, b, cc, d] = k.quad || [[0, 0], [0, 0], [0, 0], [0, 0]], cx = (a[0] + cc[0] + b[0] + d[0]) / 4 - k.w / 2, cy = (a[1] + cc[1] + b[1] + d[1]) / 4 - k.h / 2, t = 'translate(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px)'; if (k.btn && k.tf !== t) { k.btn.style.transform = t; k.tf = t; } }
  }

  /* ---------- movement ---------- */
  const spr = (k, key, target, dt, st, dm) => { const v = 'v' + key; let moved = false; for (let n = 0, m = Math.max(1, Math.ceil(dt / .012)); n < m; n++) { const a = (target - k[key]) * st - k[v] * dm; k[v] += a * dt / m; k[key] += k[v] * dt / m; } if (Math.abs(target - k[key]) > .002 || Math.abs(k[v]) > .01) moved = true; else { k[key] = target; k[v] = 0; } return moved; };
  function targets(k) { const h = hot, isHot = k.i === h, isSel = k.i === sel; return { pull: isHot ? 1 : isSel ? (h >= 0 ? .3 : .42) : 0, face: isHot ? 1 : isSel ? (h >= 0 ? .2 : .5) : 0, lean: h >= 0 && !isHot ? Math.sign(k.i - h) * (Math.abs(k.i - h) === 1 ? 1 : .55) : 0 }; }
  function step(dt) {
    if (!cur) return false; let busy = false; const dT = dt / 1.15;
    if (Tg !== Tt) { Tg = Tg < Tt ? Math.min(Tt, Tg + dT) : Math.max(Tt, Tg - dT); busy = true; }
    for (const k of cur.cards) { const t = targets(k); busy = spr(k, 'pull', t.pull, dt, 190, 17) || busy; busy = spr(k, 'face', t.face, dt, 150, 16) || busy; busy = spr(k, 'lean', t.lean, dt, 120, 16) || busy; const goal = k.i === sel ? 1 : 0; if (k.pr !== goal) { k.pr = goal > k.pr ? Math.min(1, k.pr + dt / .55) : Math.max(0, k.pr - dt / .22); busy = true; } refig(cur, k, false); }
    cur.words.forEach((wd, j) => { const goal = (o.billing === 'a year') === (j === 1) ? 1 : 0; if (swR[j] !== goal) { swR[j] = goal > swR[j] ? Math.min(1, swR[j] + dt / .5) : Math.max(0, swR[j] - dt / .2); busy = true; } });
    return busy;
  }
  const snap = () => { if (!cur) return; Tg = Tt; for (const k of cur.cards) { const t = targets(k); Object.assign(k, t, { vpull: 0, vface: 0, vlean: 0, pr: k.i === sel ? 1 : 0 }); refig(cur, k, false); } swR = o.billing === 'a year' ? [0, 1] : [1, 0]; };
  const tick = (ms) => { beat = 0; const dt = Math.min(.04, Math.max(0, ms - last) / 1000 || .016); last = ms; const busy = step(dt); draw(); if (busy && near && !gone) beat = requestAnimationFrame(tick); };
  const wake = () => { if (!cur || gone) return; if (still.matches) { snap(); draw(); return; } if (!beat && near) { last = performance.now(); beat = requestAnimationFrame(tick); } };

  /* ---------- pointer, keys, choosing ---------- */
  const at = (e) => { const b = root.getBoundingClientRect(); return [(e.clientX - b.left) * W / (b.width || 1), (e.clientY - b.top) * H / (b.height || 1)]; };
  const hit = (x, y) => { if (!cur) return -1; const ord = order().reverse(); for (const i of ord) { const k = cur.cards[i]; if (k.quad && inQuad(k.quad, x, y)) return i; } if (hot >= 0) { const k = cur.cards[hot]; if (k && inQuad(quadOf(k, { roll: k.roll0 * Math.PI / 180, yaw: k.yaw0 * Math.PI / 180, s: 1, lift: 0 }), x, y)) return hot; } return -1; };
  const pick = () => { const h = mouseIdx >= 0 ? mouseIdx : focusIdx; if (h === hot) return; hot = h; wake(); };
  function choose(i) {
    if (!cur || i < 0 || i === sel) return; sel = i; const k = cur.cards[i], yr = o.billing === 'a year', v = k.word || (yr ? yearly(k.price) : k.price); cur.cards.forEach((kk) => kk.btn.setAttribute('aria-pressed', kk.i === i ? 'true' : 'false'));
    say.textContent = k.name + ', ' + payText(k, yr); wake();
    root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail: { index: i, name: k.name, price: k.price, pay: v, period: o.billing, money: o.money, line: k.line } }));
  }
  function setBilling(v, own) {
    if (o.billing === v) return; o.billing = v; Tt = v === 'a year' ? 1 : 0; label(); if (sel >= 0 && cur) say.textContent = cur.cards[sel].btn.getAttribute('aria-label'); wake();
    if (own) { root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { billing: v }, own: true } })); root.dispatchEvent(new CustomEvent('mt-period', { bubbles: true, detail: { period: v } })); }
  }
  on(root, 'pointermove', (e) => { if (e.pointerType === 'touch') return; const [x, y] = at(e), i = hit(x, y); if (i !== mouseIdx) { mouseIdx = i; cv.style.cursor = i >= 0 ? 'pointer' : ''; pick(); } });
  on(root, 'pointerleave', () => { if (mouseIdx >= 0) { mouseIdx = -1; cv.style.cursor = ''; pick(); } });
  on(root, 'pointerdown', (e) => { if (e.pointerType !== 'touch') return; const [x, y] = at(e), i = hit(x, y); if (i >= 0) { mouseIdx = i; pick(); } });
  for (const t of ['pointerup', 'pointercancel']) on(root, t, (e) => { if (e.pointerType === 'touch' && mouseIdx >= 0) { mouseIdx = -1; clearTimeout(touchT); touchT = setTimeout(pick, 260); } });
  on(root, 'click', (e) => { const b = e.target.closest ? e.target.closest('button') : null; if (b && b.dataset.i !== undefined) { choose(+b.dataset.i); return; } if (b) return; const [x, y] = at(e); choose(hit(x, y)); });
  on(bM, 'click', () => setBilling('a month', true)); on(bY, 'click', () => setBilling('a year', true));
  on(cardsEl, 'keydown', (e) => { const bs = [...cardsEl.children], i = bs.indexOf(e.target); if (i < 0) return; const go = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? bs.length - 1 : -1; if (go < 0) return; e.preventDefault(); bs[clamp(go, 0, bs.length - 1)].focus(); });

  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; R = Math.min(2, devicePixelRatio || 1); S = R * 1.2; cv.width = Math.round(W * R); cv.height = Math.round(H * R); cur = null; rebuild(); });
  const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } });
  size.observe(root); eye.observe(root);
  return {
    update(v) { const was = o; o = { ...o, ...v }; const redo = ['names', 'prices', 'lines', 'money', 'cut'].some((key) => String(o[key]) !== String(was[key])); if (o.billing !== was.billing) Tt = o.billing === 'a year' ? 1 : 0; if (!W) return; const p = palette(); if (redo || !cur || p.ground !== cur.pal.ground || p.ink !== cur.pal.ink) rebuild(); else { label(); wake(); } },
    destroy() { gone = true; clearTimeout(touchT); stop.abort(); cancelAnimationFrame(beat); cancelAnimationFrame(pumpBeat); size.disconnect(); eye.disconnect(); cardsEl.replaceChildren(); printEl.textContent = ''; say.textContent = ''; printEl.removeAttribute('style'); for (const b of [bM, bY]) b.removeAttribute('style'); cv.style.cursor = ''; cv.width = 0; cur = null; },
  };
}
