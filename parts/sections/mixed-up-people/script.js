const PEN = ['#e8262a', '#1d6fe0', '#18a558', '#ffc400', '#ff7ab8'], R0 = 0, B0 = 1, G0 = 2, Y0 = 3, K0 = 4;
const mod = (a, n) => ((a % n) + n) % n, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rng = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; };
const el = (cx, cy, rx, ry, rot = 0, n = 28) => { const o = [], co = Math.cos(rot), si = Math.sin(rot); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, x = Math.cos(a) * rx, y = Math.sin(a) * ry; o.push([cx + x * co - y * si, cy + x * si + y * co]); } return o; };
const rr = (x, y, w, h, r = 2) => { const o = [], cs = [[x + w - r, y + r, -1.5708], [x + w - r, y + h - r, 0], [x + r, y + h - r, 1.5708], [x + r, y + r, 3.1416]]; for (const [cx, cy, a0] of cs) for (let i = 0; i <= 4; i++) { const a = a0 + i / 4 * 1.5708; o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return o; };
const sp = (p, closed = true, n = 7) => { const out = [], L = p.length, g = (i) => closed ? p[mod(i, L)] : p[clamp(i, 0, L - 1)], end = closed ? L : L - 1; for (let i = 0; i < end; i++) { const a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((j) => .5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3))); } } if (!closed) out.push(p[L - 1]); return out; };
const fur = (cx, cy, rx, ry, n) => { const o = []; for (let i = 0; i < 64; i++) { const a = i / 64 * 6.2832, r = 1 + .13 * Math.abs(Math.sin(a * n / 2)); o.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]); } return o; };

/* The pen. Each stroke is its own broad quad: ends cut at a slant, a little over or short of the line, darker edge, darker where strokes overlap (multiply), sometimes a dry streak, sometimes a dot where the pen stopped. */
const spans = (poly, y) => { const xs = []; for (let i = 0, n = poly.length; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; if ((a[1] <= y) !== (b[1] <= y)) xs.push(a[0] + (y - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } xs.sort((p, q) => p - q); const out = []; for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]); return out; };
const cut = (A, B) => { let out = A; for (const [b0, b1] of B) { const n = []; for (const [a0, a1] of out) { if (b1 <= a0 || b0 >= a1) { n.push([a0, a1]); continue; } if (b0 > a0) n.push([a0, b0]); if (b1 < a1) n.push([b1, a1]); } out = n; } return out; };
const hatch = (c, poly, minus, col, ang, w, gap, r, al, mode) => {
  const co = Math.cos(ang), si = Math.sin(ang), ro = (p) => [p[0] * co + p[1] * si, -p[0] * si + p[1] * co], A = poly.map(ro), M = minus.map((m) => m.map(ro));
  let y0 = 1e9, y1 = -1e9; for (const p of A) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  c.save(); c.rotate(ang); c.fillStyle = c.strokeStyle = col; c.lineJoin = 'round'; c.lineCap = 'round';
  let k = 0;
  for (let y = y0 + w * (.18 + r() * .3); y < y1; y += gap * (.9 + r() * .22), k++) {
    let S = spans(A, y); if (!S.length) continue; for (const m of M) S = cut(S, spans(m, y));
    for (const [s0, s1] of S) {
      if (s1 - s0 < w * .3) continue;
      const a = s0 - w * (.3 - r() * .64), b = s1 + w * (.3 - r() * .64); if (b - a < w * .3) continue;
      const h = w * .5 * (.95 + r() * .1), bow = (r() - .5) * w * .2, e1 = (r() - .5) * w * .6, e2 = (r() - .5) * w * .6, mid = (a + b) / 2, flip = k % 2;
      c.globalAlpha = al * (.9 + r() * .16); c.beginPath(); c.moveTo(a + e1, y - h); c.quadraticCurveTo(mid, y - h + bow, b + e2, y - h); c.lineTo(b - e2, y + h); c.quadraticCurveTo(mid, y + h + bow, a - e1, y + h); c.closePath(); c.fill();
      c.globalAlpha = al * .3; c.lineWidth = w * .08; c.stroke();
      if (r() < .12 && b - a > w * 2.4) { c.globalAlpha = 1; c.globalCompositeOperation = 'destination-out'; c.lineWidth = w * (.05 + r() * .08); const ln = (b - a) * (.3 + r() * .45), yy = y + (r() - .5) * w * .56; c.beginPath(); c.moveTo(flip ? b - ln : a, yy); c.lineTo(flip ? b : a + ln, yy); c.stroke(); c.globalCompositeOperation = mode; }
      if (r() < .28) { c.globalAlpha = al * .5; c.beginPath(); c.arc(flip ? b - w * .18 : a + w * .18, y + (r() - .5) * w * .3, w * (.27 + r() * .1), 0, 7); c.fill(); }
    }
  }
  c.restore();
};
/* The fineliner: a hand-shaky line that starts anywhere on a shape and stops a little before it closes. */
const sample = (pts, step, closed) => { const out = [], n = pts.length, m = closed ? n : n - 1; for (let i = 0; i < m; i++) { const a = pts[i], b = pts[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(d / step)); for (let j = 0; j < k; j++) out.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k]); } if (!closed) out.push(pts[n - 1]); return out; };
const liner = (c, pts, col, lw, r, amp, frac) => {
  let p = sample(pts, Math.max(1.4, lw * .9), !!frac); if (p.length < 2) return;
  if (frac) { const s = Math.floor(r() * p.length), len = Math.floor(p.length * frac); p = p.slice(s).concat(p.slice(0, s)).slice(0, len + 1); }
  const p1 = r() * 6, p2 = r() * 6, f1 = .05 + r() * .04, f2 = .13 + r() * .06; c.beginPath();
  p.forEach((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, off = (Math.sin(i * f1 + p1) + .5 * Math.sin(i * f2 + p2)) * amp, x = q[0] - dy / d * off, y = q[1] + dx / d * off; if (i) c.lineTo(x, y); else c.moveTo(x, y); });
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = c.lineJoin = 'round'; c.stroke();
};
const dress = (c, u, ox, oy, up, seed, info) => {
  const sx = info.sx, sy = info.sy, r = rng(seed), t = ([x, y]) => [ox + (50 + (x - 50) * sx) * u, oy + (up ? -y : y) * sy * u], ANG = [58, -62, 74, 38, -50, 66], mode = info.mode;
  const nw = 8.5 / sx, P = {
    neck(len, pen, minus) { const nk = rr(50 - nw, -4, 2 * nw, len + 4, 1.5); P.fill(nk, pen, { minus }); P.ink([[50 - nw, 0], [50 - nw + .1, len - 2]], false, { lw: .62 }); P.ink([[50 + nw, 0], [50 + nw - .2, len - 2]], false, { lw: .62 }); },
    fill(pts, pen, a = {}) {
      const dx = (r() - .5) * u * 1.3, dy = (r() - .5) * u * 1.3, poly = pts.map(t).map(([x, y]) => [x + dx, y + dy]), minus = (a.minus || []).map((m) => m.map(t)), ang = (a.a ?? ANG[Math.floor(r() * ANG.length)]) * Math.PI / 180, w = u * info.pw * (a.w || 1);
      c.globalCompositeOperation = mode; hatch(c, poly, minus, info.pens[pen], ang, w, w * (a.sp || .8), r, a.al || .86, mode);
      if (a.x) hatch(c, poly, minus, info.pens[a.xp ?? pen], (a.a ?? 0) * Math.PI / 180 + 1.5708, w * .8, w * (a.xs || 2.2), r, .6, mode);
    },
    ink(pts, closed = false, a = {}) { c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; liner(c, pts.map(t), info.ink, u * (a.lw || .74) * (.9 + r() * .2), r, u * .3, closed ? .86 + r() * .1 : 0); },
    dot(x, y, rad) { const [px, py] = t([x, y]); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = info.ink; c.beginPath(); c.ellipse(px, py, rad * u * (1 + (r() - .5) * .2), rad * u * (1 + (r() - .5) * .2), r() * 3, 0, 7); c.fill(); },
    shade(pts, gap = 1.4, ang = 50) {
      const co = Math.cos(ang * .01745), si = Math.sin(ang * .01745), ro = ([x, y]) => [x * co + y * si, -x * si + y * co], A = pts.map(t).map(ro); let y0 = 1e9, y1 = -1e9; for (const p of A) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
      c.save(); c.rotate(ang * .01745); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.strokeStyle = info.ink; c.lineWidth = u * .5; c.lineCap = 'round';
      for (let y = y0 + u * .4; y < y1; y += gap * u * (.85 + r() * .3)) for (const [a, b] of spans(A, y)) { c.beginPath(); c.moveTo(a + (r() - .5) * u, y); c.lineTo(b + (r() - .5) * u, y + (r() - .5) * u * .5); c.stroke(); } c.restore();
    },
  };
  return P;
};
const R_ = R0, B_ = B0, G_ = G0, Y_ = Y0, K_ = K0;

/* The people. y grows up from the cut for hats and faces, down from the cut for coats and trousers. x is 0 to 100 across the column; the neck (17 wide) and the waist (about 50 wide) are where the strips meet. */
const HEAD = [
  (P, HW) => { const T = HW + 14, face = sp([[50, 5], [60, 8], [68, 22], [70, 40], [67, 55], [58, 61], [42, 61], [33, 55], [30, 40], [32, 22], [40, 8]]), nose = sp([[53, 47], [58, 36], [61, 27], [56, 21], [48, 22], [47, 31], [47, 43]]), eL = el(29.5, 38, 3.6, 7.5), eR = el(70.5, 37, 3.6, 7.5), cuff = rr(26, 57, 48, 14, 3), crown = [[28, 70], [27, T], [73, T], [72, 70]], bands = [];
    for (let y = 79; y < T; y += 17) bands.push(rr(26, y, 48, 7, 0));
    P.neck(20, Y_, [face]); P.fill(eL, Y_, { minus: [face] }); P.fill(eR, Y_, { minus: [face] }); P.fill(face, Y_, { minus: [nose, cuff] }); P.fill(nose, K_); P.fill(crown, B_, { minus: [cuff, ...bands] }); for (const b of bands) P.fill(b, R_, { w: .8 }); P.fill(cuff, R_);
    P.ink(face, true); P.ink(nose, true); P.ink(eL, true); P.ink(eR, true); P.ink(cuff, true); P.ink(crown, false); for (let x = 30; x < 72; x += 4.4) P.ink([[x, 59], [x + .4, 69]], false, { lw: .45 });
    P.ink(el(41, 41, 3.6, 3.2), true); P.ink(el(59, 40, 3.6, 3.2), true); P.dot(39.6, 41, 1.5); P.dot(57.6, 40, 1.5); P.ink([[34, 49], [41, 47], [47, 48.5]], false, { lw: .9 }); P.ink([[53, 48], [59, 46.5], [66, 49]], false, { lw: .9 }); P.ink([[45, 15], [50, 13.5], [55, 14.5], [58.5, 17]]); P.ink([[51, 9], [54, 8.5]], false, { lw: .4 }); P.ink([[54, 24], [56, 25.5]], false, { lw: .5 }); },
  (P, HW) => { const face = sp([[50, 6], [66, 8], [80, 17], [86, 30], [80, 44], [64, 50], [36, 50], [20, 44], [14, 30], [20, 17], [34, 8]]), brim = el(50, 52, 52, 9.5, -.05, 44), crown = sp([[31, 54], [30, 66], [38, 78], [62, 78], [70, 66], [69, 54]]), band = rr(30.5, 54, 39, 8, 1.5), mouth = sp([[30, 23], [40, 15], [50, 13], [60, 15.5], [71, 23], [60, 19.5], [50, 19.5], [40, 19.5]]);
    P.neck(14, K_, [face]); P.fill(face, K_, { minus: [brim, mouth] }); P.fill(mouth, R_, { w: .7 }); P.fill(crown, Y_, { minus: [band] }); P.fill(brim, Y_, { minus: [crown, band] }); P.fill(band, R_, { w: .8 });
    P.ink(face, true); P.ink(brim, true); P.ink(crown, false); P.ink(band, true); P.ink(mouth, true);
    for (let x = 0; x < 100; x += 5.2) P.ink([[x, 47.5 + Math.abs(x - 50) * .02], [x + 1.6, 55.5]], false, { lw: .45 }); for (let x = 33; x < 69; x += 5) P.ink([[x, 64], [x + 1, 77 - Math.abs(x - 50) * .26]], false, { lw: .45 });
    P.ink(el(33, 33, 3, 3.2), true); P.ink(el(67, 33, 3, 3.2), true); P.dot(33.6, 33, 1.3); P.dot(67.6, 33, 1.3); P.ink([[27, 40], [34, 38.5], [39, 39.5]], false, { lw: .8 }); P.ink([[61, 39.5], [66, 38], [73, 40]], false, { lw: .8 });
    P.ink([[48, 29], [50, 25], [52, 28]], false, { lw: .5 }); for (const [x, y] of [[26, 26], [29, 22], [72, 25], [75, 21], [68, 24]]) P.dot(x, y, .6); P.ink([[42, 16.5], [43, 19.5]], false, { lw: .4 }); P.ink([[50, 15], [50, 19.5]], false, { lw: .4 }); P.ink([[58, 16.5], [57, 19.5]], false, { lw: .4 }); },
  (P, HW) => { const head = sp([[50, 8], [64, 12], [72, 26], [72, 42], [62, 54], [48, 57], [34, 54], [26, 42], [27, 26], [36, 12]]), nose = sp([[53, 34], [66, 34], [81, 29], [92, 20], [88, 11], [75, 10], [62, 16], [55, 24]]), cap = sp([[22, 52], [24, 64], [40, 72], [62, 71], [78, 62], [80, 51], [50, 50]]), peak = sp([[56, 56], [78, 55], [98, 50], [95, 45], [70, 47], [56, 49]]), ear = el(26.5, 34, 3.6, 6.5), tache = sp([[34, 24], [44, 22], [52, 25], [45, 18], [37, 17]]);
    P.neck(20, Y_, [head]); P.fill(ear, Y_, { minus: [head] }); P.fill(head, Y_, { minus: [nose, cap, peak] }); P.fill(nose, K_, { x: 1, xp: R_, xs: 3 }); P.fill(cap, G_, { minus: [peak] }); P.fill(peak, G_, { w: .9 });
    P.ink(head, true); P.ink(nose, true); P.ink(cap, true); P.ink(peak, true); P.ink(ear, true); P.dot(62, 66, 1.6);
    P.ink(el(39, 41, 6.8, 6.8), true); P.ink(el(56, 41, 6.8, 6.8), true); P.ink([[45.8, 41.4], [49, 42.5]], false, { lw: .5 }); P.ink([[32, 41.5], [27.5, 42]], false, { lw: .5 }); P.dot(39.5, 40.5, 1.6); P.dot(56.5, 40.5, 1.6); P.shade(tache, 1.1, 70); P.dot(84, 14, 1.6); P.ink([[62, 16], [68, 20]], false, { lw: .4 });
    P.ink([[42, 12], [48, 11], [54, 13]]); P.ink([[27, 47], [24, 51]], false, { lw: .5 }); P.ink([[29, 50], [26, 55]], false, { lw: .5 }); P.ink([[73, 49], [76, 52]], false, { lw: .5 }); },
  (P, HW) => { const T = HW - 2, face = sp([[50, 5], [60, 7], [66, 16], [65, 28], [50, 33], [35, 28], [34, 16], [40, 7]]), hat = sp([[3, 37], [0, 54], [8, T - 8], [30, T], [70, T], [92, T - 8], [100, 54], [97, 37], [78, 28], [50, 25], [22, 28]]), nose = el(50, 21, 4.6, 5.4), tag = rr(83, 22, 10, 7, 1.2);
    P.neck(12, K_, [face]); P.fill(face, K_, { minus: [hat, nose] }); P.fill(nose, R_, { w: .7, al: .5 }); P.fill(hat, B_); P.fill(tag, K_, { w: .7 });
    P.ink(face, false); P.ink(hat, true); P.ink(nose, true); P.ink(tag, true); P.ink([[87, 37], [88, 29]], false, { lw: .4 });
    for (const k of [1, 2, 3]) P.ink(sp([[9 - k * .3, 47 + k * 7], [30, 40 + k * 3.4], [50, 36.5 + k * 3], [70, 40 + k * 3.4], [91 + k * .3, 47 + k * 7]], false), false, { lw: .42 });
    P.ink(sp([[12, T - 14], [35, T - 20], [65, T - 20], [88, T - 14]], false), false, { lw: .42 }); P.ink([[20, 30], [34, 27.6], [50, 26.4]], false, { lw: .4 }); P.ink([[80, 30], [66, 27.6], [50, 26.4]], false, { lw: .4 });
    P.dot(43, 22.6, 1.2); P.dot(57, 22.6, 1.2); P.ink([[42, 12], [50, 10], [58, 12]]); P.ink([[51, 17], [52, 20.5]], false, { lw: .4 }); },
];
const COAT = [
  (P, E) => { const body = sp([[27, 6], [21, .2 * E], [13, .55 * E], [6, E + 8], [94, E + 8], [87, .55 * E], [79, .2 * E], [73, 6], [62, 3], [50, 8], [38, 3]]), hood = sp([[30, 1], [20, 11], [32, 22], [50, 27], [68, 22], [80, 11], [70, 1], [50, 11]]), pL = rr(21, .6 * E, 21, .17 * E, 1.5), pR = rr(58, .62 * E, 21, .17 * E, 1.5);
    P.neck(13, Y_, [hood]); P.fill(body, Y_, { minus: [hood], w: 1.1 }); P.fill(hood, R_); for (const f of [.33, .5]) P.fill(el(56, f * E, 3.4, 3.4), B_, { w: .55, sp: .9 });
    P.ink(body, true); P.ink(hood, true); P.ink([[50, 25], [50.8, .4 * E], [49.6, E + 8]]); for (const f of [.33, .5, .67]) P.ink(el(56, f * E, 3.4, 3.4), true, { lw: .5 }); P.ink(pL, true); P.ink(pR, true); P.ink([[21, .66 * E], [42, .65 * E]], false, { lw: .4 }); P.ink([[58, .68 * E], [79, .67 * E]], false, { lw: .4 });
    P.ink([[27, .2 * E], [22, .6 * E], [18, E + 8]]); P.ink([[73, .2 * E], [78, .6 * E], [82, E + 8]]); P.ink([[42, 19], [41, .22 * E]], false, { lw: .4 }); P.ink([[58, 19], [59, .22 * E]], false, { lw: .4 }); P.dot(41, .22 * E + 1, 1.4); P.dot(59, .22 * E + 1, 1.4); },
  (P, E) => { const neckline = el(50, 9, 13, 6.4), armL = sp([[27, 14], [14, .34 * E], [9, .7 * E], [7, E + 8], [25, E + 8], [26, .7 * E], [29, .42 * E], [31, 26]]), armR = sp([[73, 14], [86, .34 * E], [91, .7 * E], [93, E + 8], [75, E + 8], [74, .7 * E], [71, .42 * E], [69, 26]]), body = sp([[32, 8], [29, 18], [28, .3 * E], [27, .7 * E], [29, E + 8], [71, E + 8], [73, .7 * E], [72, .3 * E], [71, 18], [68, 8], [58, 4], [50, 12], [42, 4]]),
      h1 = el(42, .36 * E, 4.4, 3.8, .3), h2 = el(60, .56 * E, 5.6, 4.6, -.2), h3 = el(39, .76 * E, 3.6, 3.2), h4 = el(16, .56 * E, 3.6, 3.4), s1 = rr(20, .12 * E, 60, .052 * E, 0), s2 = rr(20, .2 * E, 60, .052 * E, 0);
    P.neck(16, K_, [neckline]); for (const h of [h1, h2, h3, h4]) P.fill(h, K_, { w: .5, sp: .9 }); P.fill(body, R_, { minus: [armL, armR, neckline, h1, h2, h3, s1, s2] }); P.fill(armL, R_, { minus: [h4], a: 22 }); P.fill(armR, R_, { a: 22 }); P.fill(s1, B_, { w: .8 }); P.fill(s2, B_, { w: .8 });
    P.ink(body, true); P.ink(armL, true); P.ink(armR, true); P.ink(neckline, true); for (const h of [h1, h2, h3, h4]) P.ink(h, true, { lw: .5 }); for (let x = 30; x < 71; x += 4.2) P.ink([[x, .88 * E], [x + .3, E + 8]], false, { lw: .4 }); P.ink([[28, .86 * E], [72, .87 * E]], false, { lw: .5 });
    for (const x of [8.5, 24]) P.ink([[x, .88 * E], [x + .5, E + 8]], false, { lw: .4 }); for (const x of [76, 91.5]) P.ink([[x, .88 * E], [x - .3, E + 8]], false, { lw: .4 }); },
  (P, E) => { const body = sp([[21, 7], [10, 24], [4, .55 * E], [3, E + 8], [97, E + 8], [96, .55 * E], [90, 24], [79, 7], [64, 3], [50, 9], [36, 3]]), collar = fur(50, 9, 27, 9.5, 14);
    P.neck(12, K_, [collar]); P.fill(body, B_, { minus: [collar], w: 1.15 }); P.fill(collar, K_);
    const patch = rr(72, .3 * E, 13, 11, 1); P.fill(patch, R_, { w: .6 }); P.ink(patch, true, { lw: .5 }); P.ink([[73, .3 * E + 1], [84, .3 * E + 10]], false, { lw: .3 }); P.ink([[84, .3 * E + 1], [73, .3 * E + 10]], false, { lw: .3 });
    P.ink(body, true); P.ink(collar, true); for (const f of [.2, .38, .56, .74, .9]) P.ink(sp([[3, f * E + 1], [26, f * E + 4], [50, f * E + 5], [74, f * E + 4], [97, f * E + 1]], false), false, { lw: .5 });
    P.ink([[50, 15], [50.3, E + 8]]); for (let f = .08; f < 1; f += .08) P.ink([[48.6, f * E + 5], [51.6, f * E + 5]], false, { lw: .4 }); P.ink([[24, 22], [21, .6 * E], [19, E + 8]], false, { lw: .5 }); P.ink([[76, 22], [79, .6 * E], [81, E + 8]], false, { lw: .5 }); P.dot(50.3, 20, 1.3); P.ink([[50.3, 20], [51, 27]], false, { lw: .4 }); },
  (P, E) => { const body = sp([[30, 8], [26, 16], [25, E + 8], [75, E + 8], [74, 16], [70, 8], [58, 4], [50, 10], [42, 4]]), armL = sp([[27, 14], [15, 22], [11, .5 * E], [10, E + 8], [24, E + 8], [25, .5 * E], [28, 26]]), armR = sp([[73, 14], [85, 22], [89, .5 * E], [90, E + 8], [76, E + 8], [75, .5 * E], [72, 26]]), vee = [[43, 5], [50, .2 * E], [57, 5], [50, 13]], pk = rr(30, .62 * E, 12, .1 * E, 1);
    P.neck(12, K_, [vee]); P.fill(body, G_, { minus: [vee, armL, armR], w: .9 }); P.fill(armL, G_, { a: 84 }); P.fill(armR, G_, { a: 84 }); P.fill(vee, K_, { w: .7 });
    P.ink(body, true); P.ink(armL, true); P.ink(armR, true); P.ink(vee, true); P.ink(pk, true, { lw: .5 }); for (const f of [.3, .42, .54, .66, .78, .9]) { const rad = f === .66 ? 3.5 : 2.3; P.ink(el(52.5, f * E, rad, rad), true, { lw: .45 }); P.dot(52.5, f * E, .5); }
    for (let f = .06; f < 1; f += .06) P.ink([[11.5, f * E + 8], [23.5, f * E + 8]], false, { lw: .3 }); for (let f = .06; f < 1; f += .06) P.ink([[76.5, f * E + 8], [88.5, f * E + 8]], false, { lw: .3 }); },
];
const LEGS = [
  (P, E) => { const lt = sp([[27, 0], [49, 0], [50, .5 * E], [48, .74 * E], [9, .74 * E], [13, .5 * E], [20, .2 * E]]), rt = sp([[51, 0], [73, 0], [79, .2 * E], [88, .5 * E], [91, .74 * E], [52, .74 * E], [50, .5 * E]]), sl = sp([[3, .88 * E], [9, .77 * E], [34, .77 * E], [47, .84 * E], [46, .97 * E], [7, .97 * E]]), sr = sp([[53, .84 * E], [66, .77 * E], [91, .77 * E], [97, .88 * E], [93, .97 * E], [54, .97 * E]]);
    P.fill(lt, G_, { minus: [sl] }); P.fill(rt, G_, { minus: [sr] }); P.fill(sl, R_); P.fill(sr, R_, { w: .9 });
    P.ink(lt, true); P.ink(rt, true); P.ink(sl, true); P.ink(sr, true); P.ink([[11, .7 * E], [47, .7 * E]], false, { lw: .45 }); P.ink([[53, .7 * E], [90, .7 * E]], false, { lw: .45 }); P.ink([[27, .07 * E], [49, .07 * E]], false, { lw: .4 }); P.ink([[51, .07 * E], [73, .07 * E]], false, { lw: .4 });
    P.ink(sp([[34, .83 * E], [39, .9 * E], [31, .93 * E], [37, .99 * E]], false), false, { lw: .4 }); for (const [x, y] of [[24, .84 * E], [32, .83 * E], [72, .83 * E], [80, .84 * E]]) P.ink([[x - 1.6, y - 1.6], [x + 1.6, y + 1.6]], false, { lw: .4 }); P.ink([[5, .95 * E], [46, .95 * E]], false, { lw: .5 }); P.ink([[54, .95 * E], [95, .95 * E]], false, { lw: .5 }); },
  (P, E) => { const sh = [sp([[27, 0], [49, 0], [50, .3 * E], [24, .32 * E], [26, .15 * E]]), sp([[51, 0], [73, 0], [74, .15 * E], [76, .32 * E], [50, .3 * E]])], lg = [rr(33, .3 * E, 11, .5 * E, 2), rr(57, .3 * E, 11, .5 * E, 2)], bt = [sp([[24, .78 * E], [44, .76 * E], [47, .86 * E], [47, .98 * E], [20, .98 * E], [21, .86 * E]]), sp([[56, .76 * E], [76, .78 * E], [80, .86 * E], [81, .98 * E], [54, .98 * E], [53, .86 * E]])], socks = [rr(33, .6 * E, 11, .19 * E, 0), rr(57, .66 * E, 11, .13 * E, 0)];
    for (const s of sh) P.fill(s, Y_, { w: 1.05 }); for (const l of lg) P.fill(l, K_, { minus: [socks[0], socks[1], ...bt] }); for (const s of socks) P.fill(s, B_, { w: .7, x: 1, xp: B_, xs: 1.9 }); for (const b of bt) P.fill(b, R_);
    for (const s of sh) P.ink(s, true); for (const l of lg) P.ink(l, true, { lw: .55 }); for (const s of socks) P.ink(s, true, { lw: .5 }); for (const b of bt) P.ink(b, true); P.ink([[26, .42 * E], [49, .4 * E]], false, { lw: .4 }); P.ink([[51, .4 * E], [73, .41 * E]], false, { lw: .4 });
    P.ink([[24, .86 * E], [44, .85 * E]], false, { lw: .45 }); P.ink([[56, .85 * E], [77, .86 * E]], false, { lw: .45 }); P.ink([[33, .77 * E], [40, .82 * E]], false, { lw: .4 }); P.ink([[67, .77 * E], [60, .82 * E]], false, { lw: .4 }); },
  (P, E) => { const lt = sp([[27, 0], [49, 0], [48, .62 * E], [29, .62 * E], [27, .3 * E]]), rt = sp([[51, 0], [73, 0], [73, .3 * E], [71, .62 * E], [52, .62 * E]]), ks = [rr(31, .62 * E, 16, .16 * E, 0), rr(53, .62 * E, 16, .16 * E, 0)], sh = [sp([[24, .8 * E], [42, .77 * E], [47, .88 * E], [46, .98 * E], [19, .98 * E], [19, .88 * E]]), sp([[58, .77 * E], [76, .8 * E], [81, .88 * E], [81, .98 * E], [54, .98 * E], [53, .88 * E]])];
    P.fill(lt, B_, { x: 1, xp: B_, xs: 2.4, a: 0 }); P.fill(rt, B_, { x: 1, xp: B_, xs: 2.4, a: 0 }); for (const k of ks) P.fill(k, R_, { w: .8, x: 1, xp: Y_, xs: 1.7 }); for (const s of sh) P.fill(s, G_);
    P.ink(lt, true); P.ink(rt, true); for (const k of ks) P.ink(k, true, { lw: .5 }); for (const s of sh) P.ink(s, true); P.ink([[30, .8 * E], [42, .79 * E]], false, { lw: .4 }); P.ink([[58, .79 * E], [70, .8 * E]], false, { lw: .4 }); P.ink([[19.5, .94 * E], [46, .94 * E]], false, { lw: .5 }); P.ink([[54, .94 * E], [80.5, .94 * E]], false, { lw: .5 }); P.ink([[27, .06 * E], [49, .06 * E]], false, { lw: .4 }); },
  (P, E) => { const lt = sp([[27, 0], [49, 0], [50, .4 * E], [47, .62 * E], [26, .62 * E], [24, .3 * E]]), rt = sp([[51, 0], [73, 0], [76, .3 * E], [74, .62 * E], [53, .62 * E], [50, .4 * E]]), wl = sp([[24, .56 * E], [40, .55 * E], [41, .78 * E], [47, .88 * E], [48, .97 * E], [12, .97 * E], [11, .9 * E], [19, .84 * E], [23, .78 * E]]), wr = sp([[60, .55 * E], [76, .56 * E], [77, .78 * E], [81, .84 * E], [89, .9 * E], [88, .97 * E], [52, .97 * E], [53, .88 * E], [59, .78 * E]]), cl = rr(22, .5 * E, 19, .07 * E, 1), cr = rr(59, .5 * E, 19, .07 * E, 1);
    P.fill(lt, K_, { minus: [wl, cl] }); P.fill(rt, K_, { minus: [wr, cr] }); P.fill(cl, K_, { w: .6, x: 1, xp: R_ }); P.fill(cr, K_, { w: .6, x: 1, xp: R_ }); P.fill(wl, Y_); P.fill(wr, Y_, { w: .9 });
    P.ink(lt, true); P.ink(rt, true); P.ink(wl, true); P.ink(wr, true); P.ink(cl, true, { lw: .5 }); P.ink(cr, true, { lw: .5 }); P.ink([[12, .93 * E], [47.5, .93 * E]], false, { lw: .5 }); P.ink([[53, .93 * E], [88, .93 * E]], false, { lw: .5 }); P.ink([[27, .06 * E], [49, .06 * E]], false, { lw: .4 }); P.ink([[51, .06 * E], [73, .06 * E]], false, { lw: .4 });
    P.ink([[24, .2 * E], [30, .28 * E]], false, { lw: .4 }); P.ink([[76, .2 * E], [70, .29 * E]], false, { lw: .4 }); P.ink([[30, .4 * E], [36, .38 * E]], false, { lw: .4 }); P.ink([[27, .62 * E], [28, .72 * E]], false, { lw: .35 }); },
];
const WORDS = ['Hats and faces', 'Coats and jumpers', 'Trousers and shoes'], NAMES_PEN = [R0, B0, G0], PRICE_PEN = [K0, Y0, K0];

export function mount(root, options = {}) {
  let o = { hats: '', coats: '', legs: '', pen: 3.6, people: '4', ...options };
  const q = (k) => root.querySelector('.mt-mixed-up-people__' + k), qa = (k) => [...root.querySelectorAll('.mt-mixed-up-people__' + k)];
  const cv = root.querySelector('canvas'), c = cv.getContext('2d'), say = q('say'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), strips = qa('strip'), pulls = qa('pull'), whos = qa('who'), take = q('take'), words = qa('word');
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), mc = document.createElement('canvas').getContext('2d');
  let W = 0, H = 0, R = 1, N = 4, Lc = null, pens = PEN.slice(), paper = '#ffffff', ink = '#0b0b0b', dark = false, mode = 'multiply', items = [[], [], []];
  let tgt = [0, 1, 2], pos = [0, 1, 2], vel = [0, 0, 0], held = [false, false, false], sel = 0, bmp = [null, null, null], marks = null, job = null, jobId = 0, beat = 0, last = 0, near = true, gone = false, ready = false, drag = null, lk = '', draws = [], mouldCache = new Map(), wheelT = [0, 0, 0], resizeT = 0, introDone = false, fontsOk = false;
  const on = (e, k, f, opt) => e.addEventListener(k, f, { signal: stop.signal, ...opt });

  const parse = (str) => {
    const t = String(str || '').replace(/\s+/g, ' ').trim(); if (!t) return [];
    const semi = /[;\n]/.test(String(str)), parts = String(str).split(semi ? /[;\n]+/ : ','), out = [];
    for (let p of parts) { p = p.replace(/\s+/g, ' ').trim(); if (!p) continue; if (!semi && /^\d+(\.\d+)?$/.test(p) && out.length && out[out.length - 1].price == null) { out[out.length - 1].price = parseFloat(p); continue; } const m = p.match(/^(.*?)[,\s]+(\d+(?:\.\d+)?)$/); const name = (m ? m[1] : p).trim(); out.push({ name: name.length > 38 ? name.slice(0, 37) + '\u2026' : name, price: m ? parseFloat(m[2]) : null }); }
    return out;
  };
  const lists = () => { items = [parse(o.hats), parse(o.coats), parse(o.legs)]; };
  const item = (s, idx) => { const l = items[s]; return l.length ? l[idx % l.length] : { name: '', price: null }; };
  const price = (p) => (p == null ? '' : String(+p.toFixed(2)));
  const colours = () => {
    const e = document.createElement('i'); root.append(e); const get = (v) => { e.style.color = v; return getComputedStyle(e).color; }, rgb = (css) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#ffffff'; probe.fillStyle = css; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
    const pp = get('var(--paper)'), [r, g, b] = rgb(pp), lum = (.2126 * r + .7152 * g + .0722 * b) / 255, wasMode = mode, wasPaper = paper; e.remove();
    dark = lum < .5; mode = dark ? 'screen' : 'multiply'; paper = 'rgb(' + r + ',' + g + ',' + b + ')'; ink = dark ? '#f6f6f2' : '#0b0b0b';
    pens = PEN.map((h) => { if (!dark) return h; const n = parseInt(h.slice(1), 16), m = (v) => Math.round(v + (255 - v) * .22); return 'rgb(' + m(n >> 16) + ',' + m((n >> 8) & 255) + ',' + m(n & 255) + ')'; });
    return wasMode !== mode ? 2 : wasPaper !== paper ? 1 : 0;
  };

  function lay() {
    N = +o.people === 3 ? 3 : 4;
    const wide = W >= H * 1.15, g = Math.max(4, Math.round(H * .008)), pad = Math.round(clamp(W * .02, 12, 34)), FR = [.34, .36, .3], L = { wide, g, pad, strip: [], rows: [] };
    let cw;
    if (wide) {
      const lmin = clamp(W * .2, 200, 360), hh = H - 2 * g; cw = Math.max(50, Math.min((W - lmin) / N, hh / 2.4)); const x0 = W - N * cw; let y = 0;
      for (let s = 0; s < 3; s++) { const h = hh * FR[s]; L.strip.push({ x: x0, y, w: N * cw, h }); L.rows.push({ x: pad, y, w: Math.max(120, x0 - 2 * pad), h }); y += h + g; }
      L.Kv = N; L.take = { x: pad, y: L.rows[2].y + L.rows[2].h - clamp(L.rows[2].h * .25, 32, 72), w: L.rows[2].w, h: clamp(L.rows[2].h * .25, 32, 72) };
    } else {
      const lab = Math.round(clamp(H * .075, 46, 70)), hh = H - 4 * lab - 2 * g; cw = Math.max(W / N, Math.min(W / 1.5, hh / 2.4)); let y = 0;
      for (let s = 0; s < 3; s++) { y += lab; const h = hh * FR[s]; L.rows.push({ x: pad, y: y - lab, w: W - 2 * pad, h: lab }); L.strip.push({ x: 0, y, w: W, h }); y += h + g; }
      L.Kv = Math.min(N, Math.ceil(W / cw - .02)); L.take = { x: pad, y: H - lab, w: W - 2 * pad, h: lab }; L.lab = lab;
    }
    L.cw = cw; L.sh = L.strip.map((s) => s.h); Lc = L;
    strips.forEach((e, s) => { const b = L.strip[s]; Object.assign(e.style, { left: b.x + 'px', top: b.y + 'px', width: Math.min(b.w, W - b.x) + 'px', height: b.h + 'px' }); });
    const top = L.strip[0].y, bot = L.strip[2].y + L.strip[2].h;
    whos.forEach((e, k) => { const vis = k < L.Kv; e.style.display = vis ? '' : 'none'; e.tabIndex = vis && k === sel ? 0 : -1; Object.assign(e.style, { left: L.strip[0].x + k * cw + 'px', top: top + 'px', width: Math.min(cw, W - (L.strip[0].x + k * cw)) + 'px', height: bot - top + 'px' }); });
    const fs = clamp(Math.round(L.wide ? L.strip[1].h * .05 : L.lab * .26), 13, 19);
    for (let s = 0; s < 3; s++) {
      const rw = L.rows[s], ax = rw.x + rw.w - 88, ay = rw.y + (wide ? 0 : rw.h - 44 - 0);
      const wdt = rw.w - 96; mc.font = '100px "Tilt Warp", sans-serif'; const nat = mc.measureText(WORDS[s]).width / 100, size = Math.min(fs, wdt / nat);
      Object.assign(words[s].style, { left: rw.x + 'px', top: (wide ? rw.y + 22 - size / 2 : rw.y + 4) + 'px', fontSize: size + 'px' });
      Object.assign(pulls[2 * s].style, { left: ax + 'px', top: (wide ? rw.y : rw.y + rw.h - 44) + 'px' }); Object.assign(pulls[2 * s + 1].style, { left: ax + 44 + 'px', top: (wide ? rw.y : rw.y + rw.h - 44) + 'px' });
    }
    Object.assign(take.style, { left: L.take.x + 'px', top: L.take.y + 'px', width: L.take.w + 'px', height: L.take.h + 'px' });
  }

  /* Big words: a letter-shaped mould filled with felt-tip strokes, then the outline in fineliner, with a few gaps. */
  function mould(text, size, pen) {
    const key = text + '|' + size.toFixed(1) + '|' + pen + '|' + R + '|' + mode + '|' + ink; if (mouldCache.has(key)) return mouldCache.get(key);
    mc.font = size + 'px "Tilt Warp", sans-serif'; const tw = Math.ceil(mc.measureText(text).width), pad = Math.ceil(size * .12), w = tw + 2 * pad, h = Math.ceil(size * 1.4), cvs = document.createElement('canvas'); cvs.width = Math.ceil(w * R); cvs.height = Math.ceil(h * R);
    const x = cvs.getContext('2d'), r = rng(hash(text) + pen * 7), sw = clamp(size * .13, 3.4, 15); x.scale(R, R); x.globalCompositeOperation = mode;
    hatch(x, [[0, 0], [w, 0], [w, h], [0, h]], [], pens[pen], (56 + (pen * 13) % 30) * (pen % 2 ? -1 : 1) * Math.PI / 180, sw, sw * .8, r, .88, mode);
    x.globalCompositeOperation = 'destination-in'; x.fillStyle = '#000'; x.font = size + 'px "Tilt Warp", sans-serif'; x.textBaseline = 'alphabetic'; x.fillText(text, pad, size * 1.05);
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; x.strokeStyle = ink; x.lineWidth = Math.max(1.3, size * .03); x.lineJoin = 'round'; x.lineCap = 'round'; x.setLineDash([size * 3.4 + r() * size, size * .06, size * 1.8 + r() * size, size * .05, size * 4.6, size * .07]); x.lineDashOffset = r() * size * 4; x.strokeText(text, pad + size * .014, size * 1.05 + size * .01);
    const out = { cvs, w, h, size }; mouldCache.set(key, out); if (mouldCache.size > 140) mouldCache.delete(mouldCache.keys().next().value); return out;
  }
  const fitText = (text, bw, bh, base) => {
    const m = (t) => { mc.font = '100px "Tilt Warp", sans-serif'; return mc.measureText(t).width / 100; };
    if (!text) return { lines: [], size: base };
    const one = Math.min(base, bw / (m(text) + .24));
    if (one >= base * .6 || !/\s/.test(text)) return { lines: [text], size: Math.max(9, Math.min(one, bh)) };
    const w = text.split(' '); let best = null; for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), mx = Math.max(m(a), m(b)); if (!best || mx < best.mx) best = { a, b, mx }; }
    return { lines: [best.a, best.b], size: Math.max(9, Math.min(base * .9, bw / (best.mx + .24), bh / 2.1)) };
  };
  function relabel(force) {
    if (!Lc) return;
    const idx = [0, 1, 2].map((s) => mod(sel - Math.round(pos[s]), N)), key = [W, H, N, sel, idx.join(), o.hats, o.coats, o.legs, R, mode, ink, Lc.cw].join('|'); if (!force && key === lk) return; lk = key;
    const cur = idx.map((i, s) => item(s, i)), total = cur.reduce((a, b) => a + (b.price || 0), 0), L = Lc; draws = [];
    const put = (m, x, y) => draws.push({ m, x: x - m.size * .12, y: y - m.size * .33 });
    for (let s = 0; s < 3; s++) {
      const rw = L.rows[s], it = cur[s];
      if (L.wide) {
        const hdr = 46, tk = s === 2 ? L.take.h + 8 : 0, top = rw.y + hdr + 4, bh = rw.h - hdr - tk - 6, bw = rw.w, nm = fitText(it.name, bw, bh * .5, Math.min(bh * .3, 60)), ps = price(it.price), pz = ps ? Math.min(bh * .5, 104, bw / (ps.length * .66 + .3)) : 0, stack = nm.lines.length * nm.size * 1.08 + (ps ? pz * .95 + nm.size * .1 : 0);
        let y = top + Math.max(0, bh - stack) * .3;
        for (const ln of nm.lines) { put(mould(ln, nm.size, NAMES_PEN[s]), rw.x, y); y += nm.size * 1.08; }
        if (ps) put(mould(ps, pz, PRICE_PEN[s]), rw.x, y + nm.size * .1);
      } else {
        const ps = price(it.price), size0 = Math.min(rw.h * .5, 30); mc.font = '100px "Tilt Warp", sans-serif'; const aw = rw.w - 96;
        let nm = it.name, sz = size0, wn = (t) => mc.measureText(t).width / 100; const need = (t) => (wn(t) + (ps ? wn(ps) * 1.2 + .4 : 0) + .24);
        sz = Math.min(size0, aw / need(nm)); while (sz < 11 && nm.length > 3) { nm = nm.slice(0, -2).trim() + '\u2026'; sz = Math.min(size0, aw / need(nm)); }
        const by = rw.y + 25; if (nm) put(mould(nm, sz, NAMES_PEN[s]), rw.x, by); if (ps) put(mould(ps, sz * 1.2, PRICE_PEN[s]), rw.x + (nm ? wn(nm) * sz + sz * .4 : 0), by - sz * .1);
      }
    }
    const tt = total > 0 ? 'Take ' + price(total) : 'Take', tb = L.take, tz = fitText(tt, tb.w, tb.h * .9, L.wide ? tb.h * .78 : tb.h * .6); if (tz.lines.length) put(mould(tz.lines.join(' '), tz.size, R0), tb.x, tb.y + (tb.h - tz.size * .8) / 2);
    whos.forEach((e, k) => { const ids = [0, 1, 2].map((s) => item(s, mod(k - Math.round(pos[s]), N))); e.setAttribute('aria-label', 'Person ' + (k + 1) + ': ' + ids.map((x) => x.name || 'nothing').join(', ')); e.setAttribute('aria-checked', k === sel ? 'true' : 'false'); e.tabIndex = k === sel ? 0 : -1; });
    take.setAttribute('aria-label', 'Take this person: ' + cur.map((x) => x.name).join(', ') + (total > 0 ? ', ' + price(total) : ''));
    relabel.cur = cur; relabel.total = total;
  }

  /* Building the strips: one piece at a time, each in its own slice of time. */
  function* build(id) {
    const u = Lc.cw / 100, info = { pens, ink, mode, pw: +o.pen }, out = [0, 1, 2].map((s) => { const cvs = document.createElement('canvas'); cvs.width = Math.ceil(N * Lc.cw * R); cvs.height = Math.ceil(Lc.sh[s] * R); const x = cvs.getContext('2d'); x.scale(R, R); return { cvs, x, cw: Lc.cw, sh: Lc.sh[s] }; });
    for (let i = 0; i < N; i++) for (let s = 0; s < 3; s++) {
      const b = out[s], copies = [0]; if (i === 0) copies.push(N * Lc.cw); if (i === N - 1) copies.push(-N * Lc.cw);
      for (const off of copies) { const hs = clamp(b.sh / u / 82, .85, 1.2), sc = s === 0 ? hs : 1.12, sy = s === 0 ? hs : 1, P = dress(b.x, u, i * Lc.cw + off, s === 0 ? b.sh : 0, s === 0, (s * 10 + i) * 977 + 13, { ...info, sx: sc, sy }); b.x.save(); (s === 0 ? HEAD : s === 1 ? COAT : LEGS)[i](P, b.sh / u / sy); b.x.restore(); yield; }
    }
    const fh = Lc.strip[2].y + Lc.strip[2].h - Lc.strip[0].y, bw = Math.max(9, u * info.pw * 1.7), mk = [0, 1].map((k) => { const cvs = document.createElement('canvas'); cvs.width = Math.ceil(bw * R); cvs.height = Math.ceil(fh * R); const x = cvs.getContext('2d'), r = rng(500 + k * 31); x.scale(R, R); x.globalCompositeOperation = mode; hatch(x, [[0, 0], [bw, 0], [bw, fh], [0, fh]], [], pens[R0], 1.5708 + (k ? .01 : -.012), u * info.pw * .95, u * info.pw * .8, r, .9, mode); return { cvs, w: bw, h: fh }; });
    if (id === jobId) { bmp = out; marks = mk; }
  }
  const start = () => { jobId++; job = build(jobId); wake(); };
  const slice = () => { const t0 = performance.now(); while (job && performance.now() - t0 < 6) { if (job.next().done) { job = null; afterBuild(); } } };
  function afterBuild() {
    if (!introDone) { introDone = true; if (!still.matches) { pos = tgt.map((t, s) => t + [-1.45, 1.2, -.95][s]); vel = [0, 0, 0]; } }
    lk = ''; relabel(true);
  }

  function paint() {
    if (!W || !Lc) return;
    c.setTransform(R, 0, 0, R, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.fillStyle = paper; c.fillRect(0, 0, W, H);
    for (let s = 0; s < 3; s++) {
      const b = bmp[s], st = Lc.strip[s]; if (!b) continue; const dw = N * Lc.cw, off = mod(pos[s] * Lc.cw, dw);
      c.save(); c.beginPath(); c.rect(st.x, st.y, Math.min(st.w, W - st.x), st.h); c.clip(); c.globalCompositeOperation = mode;
      for (let x = st.x + off - dw; x < st.x + st.w; x += dw) c.drawImage(b.cvs, x, st.y, dw, st.h);
      c.restore();
    }
    if (marks) { c.save(); c.beginPath(); c.rect(Lc.strip[0].x, 0, Math.min(Lc.strip[0].w, W - Lc.strip[0].x), H); c.clip(); c.globalCompositeOperation = mode; const top = Lc.strip[0].y, x0 = Lc.strip[0].x + sel * Lc.cw; c.drawImage(marks[0].cvs, x0 - marks[0].w * .35, top, marks[0].w, marks[0].h); c.drawImage(marks[1].cvs, x0 + Lc.cw - marks[1].w * .65, top, marks[1].w, marks[1].h); c.restore(); }
    c.globalCompositeOperation = mode; for (const d of draws) c.drawImage(d.m.cvs, d.x, d.y, d.m.w, d.m.h); c.globalCompositeOperation = 'source-over';
  }
  const tick = (ms) => {
    beat = 0; const dt = Math.min(.03, Math.max(0, ms - last) / 1000 || .016); last = ms; let busy = false;
    if (job) { slice(); busy = true; }
    for (let s = 0; s < 3; s++) { if (held[s]) { busy = true; continue; } const d = tgt[s] - pos[s]; if (Math.abs(d) < .0006 && Math.abs(vel[s]) < .004) { pos[s] = tgt[s]; vel[s] = 0; continue; } vel[s] += (d * 230 - vel[s] * 19) * dt; pos[s] += vel[s] * dt; busy = true; }
    relabel(); paint(); if (busy && near && !gone) beat = requestAnimationFrame(tick);
  };
  const wake = () => { if (!W || gone) return; if (still.matches && !job) { for (let s = 0; s < 3; s++) if (!held[s]) { pos[s] = tgt[s]; vel[s] = 0; } relabel(); paint(); return; } if (!beat && near) { last = performance.now(); beat = requestAnimationFrame(tick); } };

  function choose(k) {
    sel = clamp(k, 0, Lc.Kv - 1); lk = ''; relabel(true); paint();
    const cur = relabel.cur, d = (x) => ({ name: x.name, price: x.price }), detail = { person: sel, hat: d(cur[0]), coat: d(cur[1]), legs: d(cur[2]), total: relabel.total };
    say.textContent = 'Person ' + (sel + 1) + ': ' + cur.map((x) => x.name + (x.price != null ? ' ' + price(x.price) : '')).join(', ') + (relabel.total > 0 ? '. Together ' + price(relabel.total) : '');
    root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail }));
  }
  const go = (s, d) => { tgt[s] = Math.round(pos[s]) + d; held[s] = false; if (still.matches) { pos[s] = tgt[s]; vel[s] = 0; } wake(); };
  const release = (s, v) => { held[s] = false; tgt[s] = Math.round(pos[s] + clamp((v || 0) * .15, -1.2, 1.2)); if (still.matches) { pos[s] = tgt[s]; vel[s] = 0; } wake(); };
  const scaleX = () => { const b = root.getBoundingClientRect(); return { k: b.width / W || 1, b }; };

  strips.forEach((e, s) => {
    on(e, 'pointerdown', (ev) => { if (ev.button) return; if (!Lc) return; e.setPointerCapture(ev.pointerId); const { k } = scaleX(); drag = { s, id: ev.pointerId, x: ev.clientX, p: pos[s], moved: 0, t: ev.timeStamp, lx: ev.clientX, lt: ev.timeStamp, v: 0, k }; held[s] = true; vel[s] = 0; });
    on(e, 'pointermove', (ev) => { if (!drag || drag.id !== ev.pointerId) return; const dx = ev.clientX - drag.x; drag.moved = Math.max(drag.moved, Math.abs(dx)); if (drag.moved < 4) return; pos[s] = drag.p + dx / (Lc.cw * drag.k); const dt = (ev.timeStamp - drag.lt) / 1000; if (dt > 0) { drag.v = .6 * drag.v + .4 * ((ev.clientX - drag.lx) / (Lc.cw * drag.k) / dt); drag.lx = ev.clientX; drag.lt = ev.timeStamp; } wake(); });
    const up = (ev, cancel) => { if (!drag || drag.id !== ev.pointerId) return; const d = drag; drag = null; if (!cancel && d.moved < 6 && ev.timeStamp - d.t < 700) { const { k, b } = scaleX(), lx = (ev.clientX - b.left) / k - Lc.strip[s].x, col = Math.floor(lx / Lc.cw); held[s] = false; if (col >= 0 && col < Lc.Kv) choose(col); wake(); return; } release(s, cancel ? 0 : d.v); };
    on(e, 'pointerup', (ev) => up(ev, false)); on(e, 'pointercancel', (ev) => up(ev, true));
    on(e, 'keydown', (ev) => { if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); go(s, ev.key === 'ArrowRight' ? 1 : -1); say.textContent = WORDS[s] + ': ' + (item(s, mod(sel - tgt[s], N)).name || 'nothing'); } });
  });
  on(root, 'wheel', (ev) => {
    const e = ev.target.closest && ev.target.closest('.mt-mixed-up-people__strip'); if (!e || !Lc) return; const s = strips.indexOf(e), horiz = Math.abs(ev.deltaX) > Math.abs(ev.deltaY), se = document.scrollingElement, scrolls = se && se.scrollHeight > se.clientHeight + 2; if (!horiz && scrolls) return;
    const d = (horiz ? ev.deltaX : ev.deltaY) * (ev.deltaMode === 1 ? 16 : 1), { k } = scaleX(); held[s] = true; pos[s] -= d / (Lc.cw * k); wake(); clearTimeout(wheelT[s]); wheelT[s] = setTimeout(() => release(s, 0), 130);
  }, { passive: true });
  pulls.forEach((e, i) => on(e, 'click', () => { const s = i >> 1; go(s, i % 2 ? 1 : -1); say.textContent = WORDS[s] + ': ' + (item(s, mod(sel - tgt[s], N)).name || 'nothing'); }));
  whos.forEach((e, k) => { on(e, 'click', () => choose(k)); on(e, 'keydown', (ev) => { if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') { ev.preventDefault(); sel = clamp(sel + (ev.key === 'ArrowRight' ? 1 : -1), 0, Lc.Kv - 1); lk = ''; relabel(true); paint(); whos[sel].focus(); } }); });
  on(take, 'click', () => choose(sel));

  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; const first = !W; W = w; H = h; R = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * R); cv.height = Math.round(H * R); colours(); lay(); sel = clamp(sel, 0, Lc.Kv - 1); lk = ''; relabel(true); paint(); clearTimeout(resizeT); if (first) start(); else resizeT = setTimeout(start, 140); });
  const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (!W) return; const ch = colours(); if (ch === 2) { lk = ''; mouldCache.clear(); start(); } else if (ch) { paint(); wake(); } });
  lists();
  Promise.all([document.fonts.load('40px "Tilt Warp"', 'Take 0123456789 Abc')]).then(() => { if (gone) return; fontsOk = true; size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); });

  return {
    update(v) {
      const was = { ...o }; o = { ...o, ...v }; lists(); if (!W) return; const changed = colours();
      if (o.people !== was.people) { N = +o.people === 3 ? 3 : 4; tgt = tgt.map((t) => mod(t, N)); pos = tgt.slice(); vel = [0, 0, 0]; }
      lay(); sel = clamp(sel, 0, Lc.Kv - 1); lk = ''; mouldCache.clear(); relabel(true);
      if (o.pen !== was.pen || o.people !== was.people || changed === 2) start(); else { paint(); wake(); }
    },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); clearTimeout(resizeT); wheelT.forEach(clearTimeout); size.disconnect(); eye.disconnect(); look.disconnect(); job = null; bmp = [null, null, null]; marks = null; mouldCache.clear(); cv.width = 0; for (const e of [...strips, ...pulls, ...whos, take, ...words]) e.removeAttribute('style'); for (const e of whos) e.removeAttribute('tabindex'); },
  };
}
