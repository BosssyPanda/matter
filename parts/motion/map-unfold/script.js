// A printed plan on an oak table that folds like a road map: the four columns zigzag, then the two rows close over them.
// Every panel is a plane in CSS 3D with the printed front and the printed back, lit by one lamp at the upper left; its shadow on the table follows its outline.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, sm = (t) => t * t * (3 - 2 * t), ss = (a, b, v) => sm(clamp((v - a) / (b - a), 0, 1));
const PAPER = '#F4F1E6', SAMPLE = 'Harbour Park', G = 0.9, DUR = 1.1, LIFT = 18, LAMP = (() => { const v = [-0.42, -0.5, 0.76], l = Math.hypot(...v); return v.map((c) => c / l); })();
let SEQ = 0;
const mulberry = (a) => () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// ---- 4 x 4 matrices, column-major like CSS
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const tr = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const rx = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; };
const ry = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; };
const rz = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
const ap = (m, x, y) => [m[0] * x + m[4] * y + m[12], m[1] * x + m[5] * y + m[13], m[2] * x + m[6] * y + m[14]];
const r4 = (v) => (Math.abs(v) < 1e-6 ? 0 : +v.toFixed(4));
// A strip of n panels folded by f (0 flat, 1 stacked): where each hinge is (u along the strip, z up) and where each panel points. Valley and ridge take turns.
function chain(n, len, f, step, lean = 0) {
  const p = []; let u = 0, z = 0, a = lean, lo = 0, hi = 0, top = -1e9, bot = 1e9;
  for (let i = 0; i < n; i++) {
    p.push({ u, z, a }); const eu = u + len * Math.cos(a), ez = z + len * Math.sin(a);
    lo = Math.min(lo, u, eu); hi = Math.max(hi, u, eu); top = Math.max(top, z, ez); bot = Math.min(bot, z, ez);
    u = eu; z = ez + step(i) * f; a += (i % 2 ? -1 : 1) * Math.PI * f;
  }
  if (lean) { for (const q of p) q.z -= bot; top -= bot; } else top = Math.max(0, top);
  return { p, lo, hi, top };
}

// ================================================================== the drawn plan
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
function plan(T) {
  const rnd = mulberry(20261226), LW = 1600, LH = 1000, M = 40, W = T ? LH : LW, H = T ? LW : LH, id = `mu${++SEQ}p`;
  const P = (x, y) => (T ? [y, x] : [x, y]), f1 = (v) => Math.round(v * 10) / 10, pt = (a) => `${f1(a[0])} ${f1(a[1])}`, mp = (pts) => pts.map(([x, y]) => P(x, y));
  const dense = (pts, closed, seg = 8) => {
    const n = pts.length, g = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]), out = [];
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2), c1 = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6], c2 = [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6];
      for (let s = 0; s < seg; s++) { const t = s / seg, u = 1 - t; out.push([u * u * u * b[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * c[0], u * u * u * b[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * c[1]]); }
    }
    if (!closed) out.push(pts[n - 1]); return out;
  };
  const bz = (pts, closed) => {
    const p = mp(pts), n = p.length, g = (i) => (closed ? p[(i + n) % n] : p[clamp(i, 0, n - 1)]); let d = `M${pt(p[0])}`;
    for (let i = 0; i < (closed ? n : n - 1); i++) { const a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2); d += `C${pt([b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6])} ${pt([c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6])} ${pt(c)}`; }
    return d + (closed ? 'Z' : '');
  };
  const pl = (pts, closed) => `M${mp(pts).map(pt).join('L')}${closed ? 'Z' : ''}`;
  const path = (c, d, x = '') => `<path class="${c}" d="${d}"${x ? ` ${x}` : ''}/>`;
  const txt = (c, x, y, s, size, x2 = '') => `<text class="${c}" x="${f1(P(x, y)[0])}" y="${f1(P(x, y)[1])}" font-size="${size}"${x2 ? ` ${x2}` : ''}>${s}</text>`;
  const circ = (cx, cy, r) => { const [a, b] = P(cx, cy); return `M${f1(a - r)} ${f1(b)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`; };
  const rect = (cx, cy, w, h, ang) => { const c = Math.cos(ang), s = Math.sin(ang); return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]); };
  const defs = [], A = [], K = [], B = [], MM = [];
  const tpath = (pts, size, cls, s, off = '50%') => { const k = `${id}${defs.length}`; defs.push(`<path id="${k}" d="${bz(pts)}"/>`); return `<text class="${cls}" font-size="${size}"><textPath href="#${k}" startOffset="${off}" text-anchor="${off === '50%' ? 'middle' : 'start'}">${s}</textPath></text>`; };

  // --- the coast and the sea
  const COAST = [[1245, 20], [1190, 130], [1132, 240], [1104, 350], [1088, 450], [1050, 540], [1008, 620], [996, 700], [1030, 780], [1110, 850], [1220, 905], [1330, 950], [1400, 990]];
  const cd = dense(COAST, false, 10), cl = cd.length - 1;
  const coastX = (y) => { for (let i = 0; i < cl; i++) { const a = cd[i], b = cd[i + 1]; if (y >= a[1] && y <= b[1]) return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1] || 1)); } return 1100; };
  const off = (d) => cd.map((p, i) => { let nx = 0, ny = 0; for (let k = -5; k <= 5; k++) { const a = cd[clamp(i + k - 1, 0, cl)], b = cd[clamp(i + k + 1, 0, cl)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; nx += dy / l; ny -= dx / l; } const l = Math.hypot(nx, ny) || 1; return [p[0] + nx / l * d, p[1] + ny / l * d]; });
  const cut = (pts, bad) => { const runs = []; let cur = []; for (const p of pts) { if (bad(p)) { if (cur.length) runs.push(cur); cur = []; } else cur.push(p); } if (cur.length) runs.push(cur); return runs; };
  A.push(path('f1', pl([...cd, [1700, 1100], [1700, -100]], true), 'fill-opacity=".17"'));
  for (const [d, w, dash] of [[14, 3, ''], [34, 3, ''], [58, 1.5, ''], [90, 1.5, 'stroke-dasharray="150 20"'], [132, 1.5, 'stroke-dasharray="70 18 22 18"']]) {
    for (const run of cut(off(d), (p) => Math.hypot(p[0] - 1420, p[1] - 800) < 126)) if (run.length > 4) A.push(path('s1', bz(run.filter((_, i) => i % 3 === 0 || i === run.length - 1)), `stroke-width="${w}" ${dash}`));
  }
  A.push(path('s1', bz(cd.filter((_, i) => i % 3 === 0 || i === cl)), 'stroke-width="6"'));
  // sand along the bay
  { let s = ''; for (const p of off(-1).filter((q) => q[1] > 500 && q[1] < 780)) for (let k = 0; k < 2; k++) { const a = rnd() * 26 + 4, [x, y] = [p[0] - a * 0.9 + (rnd() - 0.5) * 4, p[1] + (rnd() - 0.5) * 10], [u, v] = P(x, y); s += `M${f1(u - 1.5)} ${f1(v)}a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0`; } MM.push(path('f2', s, 'fill-opacity=".85"')); }

  // --- the hill with its contour lines (nested and never crossing)
  const HC = [480, 300], rot = -0.5;
  const hillR = (x, y) => { const dx = x - HC[0], dy = y - HC[1], c = Math.cos(-rot), s = Math.sin(-rot), u = dx * c - dy * s, v = dx * s + dy * c, th = Math.atan2(v / 170, u / 265), k = 1 + 0.07 * Math.sin(2 * th + 0.8) + 0.045 * Math.sin(3 * th + 2) + 0.02 * Math.sin(5 * th + 1); return Math.hypot(u / 265, v / 170) / k; };
  for (let k = 0; k < 10; k++) {
    const pts = []; for (let i = 0; i < 40; i++) { const th = i / 40 * Math.PI * 2, rr = (1 + 0.07 * Math.sin(2 * th + 0.8 + 0.07 * k) + 0.045 * Math.sin(3 * th + 2) + 0.02 * Math.sin(5 * th + 1)) * (1 - 0.095 * k), u = 265 * rr * Math.cos(th), v = 170 * rr * Math.sin(th); pts.push([HC[0] + u * Math.cos(rot) - v * Math.sin(rot), HC[1] + u * Math.sin(rot) + v * Math.cos(rot)]); }
    A.push(path('s1', bz(pts, true), `stroke-width="${k % 3 === 0 ? 3 : 1.5}"`));
  }
  // --- the pond
  const PC = [630, 700];
  A.push(`<circle class="f1" cx="${f1(P(...PC)[0])}" cy="${f1(P(...PC)[1])}" r="105" fill-opacity=".17"/>`, path('s1', circ(PC[0], PC[1], 105), 'stroke-width="3"'), path('s1', circ(PC[0], PC[1], 90), 'stroke-width="1.5"'), path('s1', circ(PC[0], PC[1], 72), 'stroke-width="1.5" stroke-dasharray="60 14"'));

  // --- the paths: wide and middle ones are cased, the narrow ones are dashed lines
  const prom = off(-128).filter((p, i) => p[1] > 30 && p[1] < 975 && i % 4 === 0);
  const LIME = [[760, 20], [756, 200], [768, 380], [766, 500], [764, 592], [766, 700], [748, 790], [712, 870], [670, 940], [655, 985]];
  const cb = coastX(594), CROSS = [[cb - 6, 594], [cb - 56, 597], [cb - 128, 596], [830, 596], [764, 592], [700, 568], [640, 544], [560, 544], [470, 556], [380, 576], [280, 602], [160, 626], [60, 640], [20, 642]];
  const ring = Array.from({ length: 16 }, (_, i) => [PC[0] + 134 * Math.cos(i / 16 * Math.PI * 2), PC[1] + 134 * Math.sin(i / 16 * Math.PI * 2)]);
  const WIDE = [[prom, 16]], MID = [[LIME, 10], [CROSS, 10]];
  const NARROW = [[[[296, 606], [292, 540], [330, 478], [392, 452], [432, 408], [420, 356], [462, 322], [496, 296]], false], [ring, true], [[[764, 312], [840, 322], [902, 330]], false], [[[958, 332], [990, 338]], false], [[[270, 606], [262, 672], [214, 730], [130, 752], [30, 758]], false]];
  const walk = []; for (const [pts, w] of [...WIDE, ...MID]) for (const p of dense(pts, false, 6)) walk.push([p[0], p[1], w / 2 + 4]); for (const [pts, c] of NARROW) for (const p of dense(pts, c, 6)) walk.push([p[0], p[1], 6]);
  for (const [pts, c] of NARROW) A.push(path('s1', bz(pts, c), 'stroke-width="3" stroke-dasharray="9 7" stroke-linecap="butt"'));
  for (const [pts, w] of [...WIDE, ...MID]) K.push(path('s1', bz(pts), `stroke-width="${w + 6}"`));
  for (const [pts, w] of [...WIDE, ...MID]) K.push(path('sp', bz(pts), `stroke-width="${w}"`));
  for (const [pts, w] of [...WIDE, ...MID]) MM.push(path('s2', bz(pts), `stroke-width="${w}" stroke-opacity=".2"`));

  // --- buildings, pier, garden
  const bx = rect(982, 546, 52, 32, -0.18);
  B.push(path('s1', pl(bx, true), 'stroke-width="3"'), path('s1', pl([[bx[0][0] / 2 + bx[3][0] / 2, bx[0][1] / 2 + bx[3][1] / 2], [bx[1][0] / 2 + bx[2][0] / 2, bx[1][1] / 2 + bx[2][1] / 2]]), 'stroke-width="1.5"'));
  MM.push(path('f2', pl(bx, true)));
  const kio = rect(cb - 70, 640, 16, 16, 0.2); B.push(path('s1', pl(kio, true), 'stroke-width="3"')); MM.push(path('f2', pl(kio, true)));
  const oct = Array.from({ length: 8 }, (_, i) => [930 + 25 * Math.cos(i / 8 * Math.PI * 2 + Math.PI / 8), 330 + 25 * Math.sin(i / 8 * Math.PI * 2 + Math.PI / 8)]);
  B.push(path('s1', pl(oct, true), 'stroke-width="3"'), path('s1', circ(930, 330, 12), 'stroke-width="1.5"')); MM.push(path('f2', pl(oct, true)));
  { // the pier, with its T-head and planks
    const a = [coastX(592) - 8, 592], b = [1392, 574], dl = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / dl, (b[1] - a[1]) / dl], n = [-u[1], u[0]], q = (o, s, t) => [o[0] + u[0] * s + n[0] * t, o[1] + u[1] * s + n[1] * t];
    const body = [q(a, 0, -8), q(a, dl, -8), q(a, dl, 8), q(a, 0, 8)], head = [q(a, dl - 8, -30), q(a, dl + 18, -30), q(a, dl + 18, 30), q(a, dl - 8, 30)];
    B.push(path('s1', pl(body, true), 'stroke-width="3"'), path('s1', pl(head, true), 'stroke-width="3"')); MM.push(path('f2', pl(body, true)), path('f2', pl(head, true)));
    let pk = ''; for (let s = 14; s < dl - 10; s += 13) pk += `M${pt(P(...q(a, s, -8)))}L${pt(P(...q(a, s, 8)))}`; B.push(path('s1', pk, 'stroke-width="1.5" stroke-opacity=".8"'));
    let st = ''; for (let s = 0; s < 4; s++) st += `M${pt(P(1090 + s * 3, 236 + s * 8))}L${pt(P(1124 + s * 3, 236 + s * 8))}`; B.push(path('s1', st, 'stroke-width="1.5"'));
  }
  { // the rose garden: beds in rings, roses in two inks
    const gx = 790, gy = 726, gw = 168, gh = 108; B.push(path('fp', pl(rect(gx + gw / 2, gy + gh / 2, gw, gh, 0), true)), path('s1', pl(rect(gx + gw / 2, gy + gh / 2, gw, gh, 0), true), 'stroke-width="3"'), path('s1', pl(rect(gx + gw / 2, gy + gh / 2, gw - 14, gh - 14, 0), true), 'stroke-width="1.5"'));
    let h = ''; for (let c = -gh; c < gw; c += 12) { const x0 = Math.max(0, c), y0 = x0 - c, x1 = Math.min(gw, c + gh), y1 = x1 - c; if (x1 > x0) h += `M${pt(P(gx + x0 + 7, gy + y0 + 7))}L${pt(P(gx + x1 - 7 > gx + x0 + 7 ? gx + x1 - 7 : gx + x0 + 7, gy + y1 - 7 > gy + y0 + 7 ? gy + y1 - 7 : gy + y0 + 7))}`; }
    B.push(path('s1', h, 'stroke-width="1.5" stroke-opacity=".38"'));
    let dots = ''; for (let x = 0; x < 3; x++) for (let y = 0; y < 2; y++) { const [u, v] = P(gx + 32 + x * 52, gy + 28 + y * 52); dots += `M${f1(u - 3.6)} ${f1(v)}a3.6 3.6 0 1 0 7.2 0a3.6 3.6 0 1 0-7.2 0`; } MM.push(path('f2', dots));
  }
  // north gate and the summit mark
  for (const gxx of [744, 776]) { const r = rect(gxx, 36, 12, 12, 0); B.push(path('fp', pl(r, true)), path('s1', pl(r, true), 'stroke-width="3"')); MM.push(path('f2', pl(r, true))); }
  { const s = [[496, 280], [508, 302], [484, 302]]; B.push(path('s1', pl(s, true), 'stroke-width="3"')); MM.push(path('f2', pl(s, true))); }

  // --- trees: three kinds of small prints
  const gx0 = 790, nogo = [[790, 56, 968, 104], [920, 470, 1050, 520], [780, 430, 930, 500], [800, 296, 990, 394], [780, 718, 975, 846], [50, 776, 420, 950], [300, 340, 640, 420], [790, 120, 860, 380], [880, 610, 960, 660]];
  const free = (x, y, m) => {
    if (x < M + 20 || x > LW - M - 20 || y < M + 18 || y > LH - M - 18 || x > coastX(y) - 36 || Math.hypot(x - PC[0], y - PC[1]) < 152 || hillR(x, y) < 1.04) return false;
    for (const q of nogo) if (x > q[0] - m && x < q[2] + m && y > q[1] - m && y < q[3] + m) return false;
    for (const w of walk) if ((x - w[0]) ** 2 + (y - w[1]) ** 2 < (w[2] + m) ** 2) return false; return true;
  };
  const spots = [];
  const scatter = (bx0, by0, bx1, by1, n, mind, mix) => { let tries = 0, got = 0; while (got < n && tries++ < n * 40) { const x = lerp(bx0, bx1, rnd()), y = lerp(by0, by1, rnd()); if (!free(x, y, 11) || spots.some((s) => (s[0] - x) ** 2 + (s[1] - y) ** 2 < mind * mind)) continue; const r = rnd(); spots.push([x, y, r < mix[0] ? 0 : r < mix[0] + mix[1] ? 1 : 2]); got++; } };
  scatter(830, 60, 1000, 290, 46, 22, [0.25, 0.55, 0.2]); scatter(60, 80, 270, 540, 42, 24, [0.3, 0.5, 0.2]); scatter(60, 690, 560, 940, 42, 26, [0.55, 0.15, 0.3]);
  scatter(380, 590, 520, 820, 9, 28, [0.5, 0.2, 0.3]); scatter(790, 610, 960, 720, 6, 28, [0.6, 0.1, 0.3]); scatter(560, 50, 740, 200, 11, 27, [0.4, 0.4, 0.2]); scatter(300, 640, 520, 780, 9, 30, [0.5, 0.2, 0.3]);
  { const L = dense(LIME, false, 6); let acc = 0; for (let i = 1; i < L.length; i++) { acc += Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]); if (acc > 36 && L[i][1] > 70 && L[i][1] < 540 && !(L[i][1] > 120 && L[i][1] < 380)) { acc = 0; spots.push([L[i][0] - 28, L[i][1], 0]); if (L[i][1] < 415 || L[i][1] > 512) spots.push([L[i][0] + 28, L[i][1], 0]); } } }
  { let under = '', ring0 = '', dot = '', pine = '', cl3 = '';
    for (const [x, y, k] of spots) { const [u, v] = P(x, y);
      if (k === 0) { under += circ(x, y, 9); ring0 += circ(x, y, 7.5); dot += circ(x, y, 1.6); }
      else if (k === 1) pine += `M${f1(u)} ${f1(v - 10)}L${f1(u + 7)} ${f1(v + 7)}L${f1(u - 7)} ${f1(v + 7)}Z`;
      else { under += circ(x, y, 10); for (const [dx, dy] of [[-4.5, 3], [4.5, 3], [0, -4.5]]) cl3 += `M${f1(u + dx - 5)} ${f1(v + dy)}a5 5 0 1 0 10 0a5 5 0 1 0-10 0`; } }
    B.push(path('fp', under), path('s1', ring0, 'stroke-width="1.5"'), path('f1', dot), path('f1', pine), path('s1', cl3, 'stroke-width="1.5"')); }

  // --- the grid, the names, the compass, the scale bar, the corner title
  { let g = ''; for (let k = 1; k < 8; k++) { const x = M + k * 190; g += `M${pt(P(x, M))}L${pt(P(x, LH - M))}`; } for (let k = 1; k < 4; k++) { const y = M + k * 230; g += `M${pt(P(M, y))}L${pt(P(LW - M, y))}`; } B.push(path('s1', g, 'stroke-width="1.5" stroke-opacity=".34"')); }
  const lab = (c, x, y, s, size, a = 'start') => txt(`${c} hl`, x, y, s, size, `text-anchor="${a}"`);
  B.push(tpath([[1215, 430], [1300, 372], [1400, 360], [1500, 392]], 60, 'tw hl', 'Harbour'), lab('tw', 1128, 226, 'Ferry steps', 31));
  B.push(tpath([[1030, 564], [1200, 556], [1390, 546]], 25, 'tp hl', 'LONG PIER', '50%').replace('<text class="tp hl"', '<text class="tp hl" letter-spacing="5"'));
  B.push(lab('tp', 986, 504, 'Boathouse', 30, 'middle'), lab('tp', 806, 92, 'North gate', 30), tpath([[820, 130], [824, 250], [832, 372]], 28, 'tp hl', 'Lime walk', '0'), lab('tw', 630, 710, 'Mill pond', 38, 'middle'), tpath([[300, 410], [460, 392], [620, 408]], 30, 'tp hl', 'BEACON HILL').replace('<text class="tp hl"', '<text class="tp hl" letter-spacing="6"'), lab('tp', 930, 380, 'Bandstand', 29, 'middle'), lab('tp', gx0 + 84, 786, 'Rose garden', 25, 'middle'));
  { const c = [1420, 800], R = 92, k = (x, y) => [c[0] + x, c[1] + y], rr = (x, y, q) => (q === 0 ? [x, y] : q === 1 ? [-y, x] : q === 2 ? [-x, -y] : [y, -x]);
    let ticks = ''; for (let i = 0; i < 48; i++) { const a = i / 48 * Math.PI * 2, r0 = R * (i % 4 ? 0.74 : 0.7), r1 = R * 0.78; ticks += `M${pt(P(c[0] + r0 * Math.cos(a), c[1] + r0 * Math.sin(a)))}L${pt(P(c[0] + r1 * Math.cos(a), c[1] + r1 * Math.sin(a)))}`; }
    B.push(path('fp', circ(c[0], c[1], R * 0.78)), path('s1', circ(c[0], c[1], R * 0.74), 'stroke-width="1.5"'), path('s1', ticks, 'stroke-width="1.5"'), path('s1', circ(c[0], c[1], R * 0.5), 'stroke-width="1.5"'));
    let big = '', outl = '', dia = ''; const w = R * 0.17;
    for (let q = 0; q < 4; q++) { const tip = k(...rr(0, -R, q)), m1 = k(...rr(-w, -w, q)), m2 = k(...rr(w, -w, q)), ce = k(0, 0); big += `M${pt(P(...tip))}L${pt(P(...m1))}L${pt(P(...ce))}Z`; outl += `M${pt(P(...tip))}L${pt(P(...m2))}L${pt(P(...ce))}Z`; const dt = k(...rr(R * 0.46, -R * 0.46, q)); dia += `M${pt(P(...dt))}L${pt(P(...k(...rr(w * 1.1, -w * 0.2, q))))}L${pt(P(...ce))}L${pt(P(...k(...rr(w * 0.2, -w * 1.1, q))))}Z`; }
    B.push(path('fp', outl), path('s1', outl, 'stroke-width="1.5"'), path('f1', big), path('s1', dia, 'stroke-width="1.5"'));
    MM.push(path('f2', `M${pt(P(...k(0, -R)))}L${pt(P(...k(-w, -w)))}L${pt(P(...k(0, 0)))}ZM${pt(P(...k(0, -R)))}L${pt(P(...k(w, -w)))}L${pt(P(...k(0, 0)))}Z`));
    B.push(txt('th', c[0], c[1] - R - 14, 'N', 34, 'text-anchor="middle"'));
  }
  { const x0 = 64, y0 = 906;
    for (let i = 0; i < 4; i++) { const r = pl(rect(x0 + i * 50 + 25, y0 + 5, 50, 10, 0), true); B.push(path(i % 2 ? 'fp' : 'f1', r)); }
    B.push(path('s1', pl(rect(x0 + 100, y0 + 5, 200, 10, 0), true), 'stroke-width="1.5"'), lab('tp', x0, 944, '0', 24, 'middle'), lab('tp', x0 + 100, 944, '100', 24, 'middle'), lab('tp', x0 + 200, 944, '200 m', 24, 'middle'));
    B.push(path('s1', pl([[64, 800], [364, 800]]), 'stroke-width="6" stroke-linecap="butt"'), path('s1', pl([[64, 886], [364, 886]]), 'stroke-width="1.5" stroke-linecap="butt"'));
    const [tu, tv] = P(64, 868); B.push(`<text class="th ct" x="${f1(tu)}" y="${f1(tv)}" font-size="58"></text>`); }
  { const [u, v] = P(766, 470); MM.push(`<circle class="f2" cx="${f1(u)}" cy="${f1(v)}" r="10"/>`, `<circle class="s2" cx="${f1(u)}" cy="${f1(v)}" r="22" stroke-width="3"/>`, `<circle class="s2" cx="${f1(u)}" cy="${f1(v)}" r="16" stroke-width="1.5"/>`);
    B.push(`<circle class="sp" cx="${f1(u)}" cy="${f1(v)}" r="24" stroke-width="5"/>`, `<circle class="fp" cx="${f1(u)}" cy="${f1(v)}" r="14"/>`);
    MM.push(`<text class="t2 hl" x="${f1(P(796, 456)[0])}" y="${f1(P(796, 456)[1])}" font-size="32">You are</text><text class="t2 hl" x="${f1(P(796, 490)[0])}" y="${f1(P(796, 490)[1])}" font-size="32">here</text>`); }
  // --- the frame: paper over everything outside, then letters in the margin
  const F = [`<path class="fp" fill-rule="evenodd" d="M-30-30H${W + 30}V${H + 30}H-30ZM${M} ${M}V${H - M}H${W - M}V${M}Z"/>`];
  { const [fw, fh] = [W - 2 * M, H - 2 * M]; F.push(`<rect class="s1" x="${M}" y="${M}" width="${fw}" height="${fh}" stroke-width="6" stroke-linejoin="miter"/>`, `<rect class="s1" x="14" y="14" width="${W - 28}" height="${H - 28}" stroke-width="1.5" stroke-linejoin="miter"/>`);
    let tk = '', lt = ''; for (let k = 0; k <= 8; k++) { const x = M + k * 190, a = P(x, 14), b = P(x, M); tk += `M${pt(a)}L${pt(b)}`; const c = P(x, LH - 14), d = P(x, LH - M); tk += `M${pt(c)}L${pt(d)}`; }
    for (let k = 0; k <= 4; k++) { const y = M + k * 230, a = P(14, y), b = P(M, y), c = P(LW - 14, y), d = P(LW - M, y); tk += `M${pt(a)}L${pt(b)}M${pt(c)}L${pt(d)}`; }
    F.push(path('s1', tk, 'stroke-width="1.5"'));
    for (let k = 0; k < 8; k++) { const x = M + k * 190 + 95, ch = 'ABCDEFGH'[k]; for (const y of [27, LH - 27]) { const [u, v] = P(x, y); lt += `<text class="th" x="${f1(u)}" y="${f1(v + 8.5)}" font-size="26" text-anchor="middle">${ch}</text>`; } }
    for (let k = 0; k < 4; k++) { const y = M + k * 230 + 115; for (const x of [27, LW - 27]) { const [u, v] = P(x, y); lt += `<text class="th" x="${f1(u)}" y="${f1(v + 8.5)}" font-size="26" text-anchor="middle">${k + 1}</text>`; } }
    F.push(lt); }
  return { w: W, h: H, svg: `<defs>${defs.join('')}</defs><rect class="fp" x="-30" y="-30" width="${W + 60}" height="${H + 60}"/>${A.join('')}${K.join('')}${B.join('')}<g class="mu">${MM.join('')}</g>${F.join('')}` };
}

// ================================================================== paper grain, shadows, oak
function grain() {
  const c = document.createElement('canvas'); c.width = c.height = 192; const x = c.getContext('2d'), d = x.createImageData(192, 192), r = mulberry(5);
  for (let i = 0; i < 192 * 192; i++) { const v = r(), o = i * 4; if (v < 0.045) { d.data[o] = 60; d.data[o + 1] = 48; d.data[o + 2] = 34; d.data[o + 3] = 12 + r() * 22; } else if (v > 0.93) { d.data[o] = 255; d.data[o + 1] = 253; d.data[o + 2] = 246; d.data[o + 3] = 50 + r() * 70; } }
  x.putImageData(d, 0, 0); x.lineWidth = 0.8;
  for (let i = 0; i < 90; i++) { const px = r() * 192, py = r() * 192, a = r() * 6.28, l = 6 + r() * 14, lit = r() > 0.5; x.strokeStyle = lit ? 'rgba(255,252,240,.1)' : 'rgba(80,66,46,.08)'; for (const [ox, oy] of [[0, 0], [192, 0], [-192, 0], [0, 192], [0, -192]]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + Math.cos(a) * l, py + oy + Math.sin(a) * l); x.stroke(); } }
  return c.toDataURL();
}
function blurred(w, h, blur, mg, draw) {
  const s = Math.min(window.devicePixelRatio || 1, 2), c = document.createElement('canvas'); c.width = Math.ceil((w + 2 * mg) * s); c.height = Math.ceil((h + 2 * mg) * s); const x = c.getContext('2d');
  x.shadowColor = 'rgb(8,4,2)'; x.shadowBlur = blur * s * 2; x.shadowOffsetX = 6000; x.fillStyle = '#000'; x.translate(mg * s - 6000, mg * s); x.scale(s, s); draw(x); return `url(${c.toDataURL()})`;
}
const RT = (() => { const r = mulberry(99), a = new Float32Array(4096); for (let i = 0; i < 4096; i++) a[i] = r(); return a; })();
const n1 = (i, x) => { const a = Math.floor(x), u = x - a, s = u * u * (3 - 2 * u); return RT[(i + a) & 4095] * (1 - s) + RT[(i + a + 1) & 4095] * s; };
// Oak: boards run left to right; the growth rings bend slowly, the fibres are fine and long, the seams are dark with a bright lip, and an oiled sheen lies over it.
function oak(W, H, sc, dark) {
  const cw = Math.max(8, Math.round(W * sc)), ch = Math.max(8, Math.round(H * sc)), r = mulberry(dark ? 31 : 32), boards = []; let y = -r() * 90;
  while (y < H + 20) { const h = 96 + r() * 80; boards.push({ y0: y, y1: y + h, seed: Math.floor(r() * 3000), tint: (r() - 0.5) * 0.16, ring: 7 + r() * 9, off: r() * 90, warp: null }); y += h; }
  const c0 = dark ? [34, 21, 13] : [138, 96, 58], c1 = dark ? [96, 63, 38] : [216, 172, 118], out = new Uint8ClampedArray(cw * ch * 4); let row = 0;
  const step = (budget) => {
    const t0 = performance.now();
    while (row < ch && performance.now() - t0 < budget) {
      const yy = row / sc, b = boards.find((q) => yy >= q.y0 && yy < q.y1) || boards[boards.length - 1];
      if (!b.warp) { b.warp = new Float32Array(cw); for (let x = 0; x < cw; x++) b.warp[x] = (n1(b.seed, x / sc / 420) - 0.5) * 46 + (n1(b.seed + 7, x / sc / 95) - 0.5) * 8; }
      const h1 = (Math.floor(yy / 1.7) * 2654435761 + b.seed) >>> 12, h2 = (Math.floor(yy / 0.85) * 40503 + b.seed * 7) >>> 3, h3 = (Math.floor(yy / 1.2) * 69069 + b.seed * 3) >>> 5, dy = Math.min(yy - b.y0, b.y1 - yy), top = yy - b.y0 < 2.6;
      const lampY = (yy / H - 0.2) ** 2, o0 = row * cw * 4;
      for (let x = 0; x < cw; x++) {
        const xx = x / sc, ringp = (yy - b.y0 + b.warp[x] + b.off) / b.ring, fr = ringp - Math.floor(ringp), band = ss(0.5, 0.9, fr) * (1 - ss(0.9, 1, fr));
        let g = 0.52 + (n1(h1, xx / 110) - 0.5) * 0.46 + (n1(h2, xx / 19) - 0.5) * 0.3 + (n1(h3, xx / 5) - 0.5) * 0.12 - band * 0.36 + b.tint;
        if (n1(h3 + 31, xx / 2.4) > 0.9 && band < 0.4) g -= 0.2;
        const lamp = 1.2 - 0.9 * ((xx / W - 0.3) ** 2 + lampY) - 0.06 * ((xx / W - 0.5) ** 2), k = clamp(g, 0, 1); let seam = 1;
        if (dy < 1.5) seam = 0.3 + dy * 0.3; else if (top && dy < 2.6) seam = 1.12;
        const o = o0 + x * 4, l = lamp * seam, n = (RT[(x * 7 + row * 13) & 4095] - 0.5) * 7;
        out[o] = lerp(c0[0], c1[0], k) * l + n; out[o + 1] = lerp(c0[1], c1[1], k) * l + n; out[o + 2] = lerp(c0[2], c1[2], k) * l + n; out[o + 3] = 255;
      }
      row++;
    }
    return { from: row, done: row >= ch };
  };
  return { cw, ch, out, step, get row() { return row; } };
}

// ================================================================== the part
export function mount(root, options = {}) {
  let o = { table: 'Oak dark', start: 'Open', ...options };
  const q = (c) => root.querySelector(`.mt-map-unfold__${c}`), table = q('table'), stage = q('stage'), live = q('live'), go = q('go'), titleEl = q('title'), goText = go.querySelector('span');
  const off = new AbortController(), on = (el, t, fn, opt) => el.addEventListener(t, fn, { signal: off.signal, ...opt });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const mk = (tag, name, cls) => { const e = document.createElement(tag); e.className = `mt-map-unfold__${name}`; if (cls) e.dataset.k = cls; return e; };
  const set = (el, k, v) => el.style.setProperty(k, v), setProps = ['--sw', '--sh', '--pw', '--ph', '--cx', '--cy', '--sht', '--shs', '--shf', '--grain', '--notch'];
  let own = live.querySelector(':scope > .mt-map-unfold__own'), ownHome = own ? { html: own.innerHTML, vb: own.getAttribute('viewBox') } : null;
  const goHome = { aria: go.getAttribute('aria-pressed'), text: goText.textContent };
  let L = null, rig = [], fl = null, flc = null, flsh = null, state = 'open', p = 0, v = 0, tw = null, air = 0, airV = 0, airOn = false, raf = 0, seen = true, last = 0, fonts = 0, woodGen = 0, pre = null, job = null, opening = 0, bbox = [0, 0, 0, 0], copies = false, fsEl = null, redo = 0;
  const title = () => (titleEl.textContent || '').trim();
  const folds = () => clamp((parseFloat(getComputedStyle(root).getPropertyValue('--folds')) || 0) / 100, 0, 1);

  // ---------------------------------------------------------------- copies of the live nodes, only while the paper moves
  const SVGNS = 'http://www.w3.org/2000/svg';
  function copyOf(node, tag) {
    const c = node.cloneNode(true); if (c.nodeType !== 1) return c;
    for (const e of [c, ...c.querySelectorAll('*')]) {
      const svg = e.namespaceURI === SVGNS;
      for (const a of [...e.attributes]) {
        if (a.name === 'id') { if (svg) e.setAttribute('id', a.value + tag); else e.removeAttribute('id'); }
        else if (svg && (a.name === 'href' || a.name === 'xlink:href') && a.value[0] === '#') e.setAttribute(a.name, a.value + tag);
        else if (a.value.includes('url(#')) e.setAttribute(a.name, a.value.replace(/url\(#([^)]+)\)/g, (_, i) => `url(#${i}${tag})`));
        else if (a.name === 'for' || a.name.startsWith('aria-')) e.removeAttribute(a.name);
        else if (a.name === 'tabindex') e.removeAttribute('tabindex');
      }
    }
    const src = node.querySelectorAll ? [node, ...node.querySelectorAll('canvas')].filter((e) => e.tagName === 'CANVAS') : [], dst = [c, ...c.querySelectorAll('canvas')].filter((e) => e.tagName === 'CANVAS');
    src.forEach((s, i) => { try { dst[i]?.getContext('2d').drawImage(s, 0, 0); } catch { /* a tainted or lost canvas stays blank in the copy */ } });
    return c;
  }
  function fill(host, tag) { host.textContent = ''; for (const n of live.childNodes) host.append(copyOf(n, tag)); host.setAttribute('aria-hidden', 'true'); host.inert = true; }
  function flapCopy() { if (flc) fill(flc, '-cf'); }
  function makeCopies() { if (copies || !L) return; copies = true; rig.forEach((r, k) => fill(r.cp, `-c${k}`)); flapCopy(); }
  function dropCopies() { copies = false; for (const r of rig) r.cp.textContent = ''; if (flc) flc.textContent = ''; }

  // ---------------------------------------------------------------- layout and the panels
  function layout() {
    const W = root.offsetWidth, H = root.offsetHeight; if (!W || !H) return false;
    const portrait = W / H < 0.9, nc = portrait ? 2 : 4, nr = portrait ? 4 : 2, asp = portrait ? 0.8 : 1.25;
    const padT = clamp(H * 0.04, 6, 26), fit = (padB) => Math.max(14, Math.floor(Math.min(W * 0.9 / nc, (H - padT - padB) / (nr * asp))));
    let padB = clamp(H * 0.04, 6, 26), pw = fit(padB); if (pw * nc > W - 340 && H >= 260) { padB = H >= 380 ? 60 : 44; pw = fit(padB); }
    const availH = H - padT - padB, ph = Math.round(pw * asp), SW = nc * pw, SH = nr * ph;
    const cx = Math.round(W / 2), cy = Math.round(padT + availH / 2), changed = !L || L.nc !== nc || L.nr !== nr || L.pw !== pw || L.ph !== ph || L.W !== W || L.H !== H;
    const re = !L || L.nc !== nc || L.nr !== nr || L.pw !== pw || L.ph !== ph;
    L = { W, H, nc, nr, pw, ph, SW, SH, portrait, cx, cy };
    set(root, '--sw', `${SW}px`); set(root, '--sh', `${SH}px`); set(root, '--pw', `${pw}px`); set(root, '--ph', `${ph}px`); set(root, '--cx', `${cx}px`); set(root, '--cy', `${cy}px`);
    if (changed && re) buildRig(); else if (changed) { window.clearTimeout(redo); redo = window.setTimeout(wood, 140); }
    return true;
  }
  function backSVG(i, j, cover) {
    const { pw, ph } = L; let s = `<svg viewBox="0 0 ${pw} ${ph}" aria-hidden="true"><rect class="f1" width="${pw}" height="${ph}"/>`;
    if (cover) s += `<g class="mu"><rect class="f2" y="${Math.round(ph * 0.84)}" width="${pw}" height="${Math.round(ph * 0.09)}"/></g><g class="cvt"></g>`;
    else s += `<text class="tn" x="${Math.round(pw * 0.08)}" y="${Math.round(pw * 0.16)}" font-size="${Math.round(pw * 0.1)}">${j * L.nc + i + 1}</text>`;
    return `${s}</svg>`;
  }
  function clearRig() { for (const r of rig) { r.pn.remove(); r.sht.remove(); r.shs.remove(); } rig = []; fl?.remove(); flsh?.remove(); fl = flc = flsh = null; }
  function buildRig() {
    clearRig(); const { nc, nr, pw, ph, SW, SH } = L, MG = 46, lf = Math.round(pw * 0.34);
    set(root, '--sht', blurred(pw, ph, 1.6, MG, (x) => x.fillRect(0, 0, pw, ph))); set(root, '--shs', blurred(pw, ph, 13, MG, (x) => x.fillRect(0, 0, pw, ph)));
    set(root, '--shf', blurred(lf, lf, 7, MG, (x) => { x.beginPath(); x.moveTo(lf, 0); x.lineTo(lf, lf); x.lineTo(0, lf); x.closePath(); x.fill(); }));
    L.lf = lf; L.mg = MG; const cover = [0, nr - 1];
    const shadows = document.createDocumentFragment(), panels = document.createDocumentFragment();
    for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) {
      const pn = mk('div', 'pn'), ff = mk('div', 'ff'), cp = mk('div', 'cp'), gr = mk('i', 'gr'), cx = mk('i', 'cx'), wr = mk('i', 'wr'), dk = mk('i', 'dk'), lt = mk('i', 'lt'), bf = mk('div', 'bf'), bcx = mk('i', 'cx'), bdk = mk('i', 'dk'), blt = mk('i', 'lt'), bgr = mk('i', 'gr');
      set(ff, '--i', i); set(ff, '--j', j);
      const ty = (k) => (k % 2 === 0 ? 'v' : 'r'), flip = (t) => (t === 'v' ? 'r' : 'v');
      const e = { l: i > 0 ? ty(i - 1) : '', r: i < nc - 1 ? ty(i) : '', t: j > 0 ? ty(j - 1) : '', b: j < nr - 1 ? ty(j) : '' };
      for (const k of 'lrtb') if (e[k]) cx.dataset[k] = e[k];
      if (e.r) bcx.dataset.l = flip(e.r); if (e.l) bcx.dataset.r = flip(e.l); if (e.t) bcx.dataset.t = flip(e.t); if (e.b) bcx.dataset.b = flip(e.b);
      if (i > 0 && j > 0) wr.dataset.tl = ''; if (i < nc - 1 && j > 0) wr.dataset.tr = ''; if (i > 0 && j < nr - 1) wr.dataset.bl = ''; if (i < nc - 1 && j < nr - 1) wr.dataset.br = '';
      ff.append(cp, gr, cx, wr, dk, lt);
      const isCover = i === cover[0] && j === cover[1]; if (j % 2 && i % 2 === 0) bf.dataset.flip = '';
      bf.innerHTML = backSVG(i, j, isCover); bf.append(bgr, bcx, bdk, blt); pn.append(ff, bf);
      const sht = mk('i', 'sh', 't'), shs = mk('i', 'sh', 's'); sht.setAttribute('aria-hidden', 'true'); shs.setAttribute('aria-hidden', 'true');
      sht.style.width = shs.style.width = `${pw + 2 * MG}px`; sht.style.height = shs.style.height = `${ph + 2 * MG}px`;
      shadows.append(shs, sht); panels.append(pn); rig.push({ i, j, pn, ff, cp, dk, lt, bdk, blt, sht, shs, cover: isCover, cvt: isCover ? bf.querySelector('.cvt') : null });
    }
    stage.append(shadows); stage.append(panels);
    // the lifted corner: the last panel's corner, on its own hinge along the diagonal
    const last = rig[rig.length - 1]; fl = mk('div', 'fl'); flc = mk('div', 'flc'); const fs = mk('i', 'fs');
    fl.style.width = fl.style.height = `${lf}px`; fl.style.left = `${pw - lf}px`; fl.style.top = `${ph - lf}px`; flc.style.left = `${-(SW - lf)}px`; flc.style.top = `${-(SH - lf)}px`; flc.style.width = `${SW}px`; flc.style.height = `${SH}px`;
    fsEl = fs; fl.append(flc, fs); last.pn.append(fl); fl.setAttribute('aria-hidden', 'true');
    flsh = mk('i', 'sh', 'f'); flsh.style.width = flsh.style.height = `${lf + 2 * MG}px`; stage.insertBefore(flsh, stage.firstChild);
    set(live, '--notch', `polygon(0 0, 100% 0, 100% calc(100% - ${lf}px), calc(100% - ${lf}px) 100%, 0 100%)`);
    last.notch = `polygon(0 0, 100% 0, 100% ${ph - lf}px, ${pw - lf}px 100%, 0 100%)`;
    if (own) { const pl = plan(L.portrait); own.setAttribute('viewBox', `0 0 ${pl.w} ${pl.h}`); own.innerHTML = pl.svg; }
    copies = false; if (state !== 'moving' && state !== 'folded') flapCopy(); else if (state !== 'open') { makeCopies(); }
    fitTitles(); render(); wood();
  }

  // ---------------------------------------------------------------- the words: one title, cut to fit where the type is
  function fitOne(el, text, size, max, min) {
    el.textContent = text; el.setAttribute('font-size', size); let len = el.getComputedTextLength?.() || 0; if (!len || len <= max) return len;
    const s = Math.max(min, size * max / len); el.setAttribute('font-size', +s.toFixed(2)); len = el.getComputedTextLength(); let t = text;
    while (len > max && t.length > 1) { t = t.slice(0, -1); el.textContent = `${t.trimEnd()}…`; len = el.getComputedTextLength(); } return len;
  }
  function fitTitles() {
    if (!L) return; const t = title().toUpperCase(), ct = own?.querySelector('.ct'); if (ct) fitOne(ct, t, 58, 300, 22);
    for (const r of rig) if (r.cvt) {
      r.cvt.textContent = ''; const words = t.split(/\s+/).filter(Boolean); if (!words.length) continue;
      const per = Math.ceil(words.length / 3), lines = words.length <= 3 ? words : [0, 1, 2].map((k) => words.slice(k * per, (k + 1) * per).join(' ')).filter(Boolean), pad = L.pw * 0.09, avail = L.pw - 2 * pad, els = [];
      for (const s of lines) { const e = document.createElementNS(SVGNS, 'text'); e.setAttribute('class', 'tc'); e.textContent = s; e.setAttribute('font-size', 100); r.cvt.append(e); const len = e.getComputedTextLength() || 1; els.push([e, Math.min(100 * avail / len, L.ph * 0.4)]); }
      const tot = els.reduce((a, [, s]) => a + s * 0.86, 0); const k = Math.min(1, (L.ph * 0.66) / tot); let y = pad * 0.9;
      for (const [e, s] of els) { const sz = s * k; e.setAttribute('font-size', +sz.toFixed(2)); y += sz * 0.74; e.setAttribute('x', pad); e.setAttribute('y', +y.toFixed(1)); y += sz * 0.12; }
    }
  }

  // ---------------------------------------------------------------- the pose of every panel for a progress p, and the lamp on each
  const e1 = (t) => 0.62 * sm(t) + 0.38 * t;
  function render() {
    if (!L) return; const { nc, nr, pw, ph, SW, SH } = L, f1 = e1(clamp(p / 0.56, 0, 1)), f2 = e1(clamp((p - 0.44) / 0.56, 0, 1)), T = nc * G, fo = folds();
    const C = chain(nc, pw, f1, () => G, -Math.PI * f1 / 2 * (1 - ss(0.55, 0.98, f1))), R = chain(nr, ph, f2, (j) => (j % 2 ? 2 * T : 0)), zc = C.top, sx = SW / 2 - (C.lo + C.hi) / 2, sy = SH / 2 - (R.lo + R.hi) / 2, crook = sm(clamp((f2 - 0.6) / 0.4, 0, 1));
    stage.style.transform = `rotateX(${(12 * (Math.sin(Math.PI * f1) * 0.9 + Math.sin(Math.PI * f2) * 0.7)).toFixed(2)}deg)`;
    const boxes = [];
    for (const r of rig) {
      const c = C.p[r.i], rw = R.p[r.j], yj = -SH / 2 + r.j * ph; let m = mul(tr(-SW / 2 + c.u, 0, c.z), mul(ry(-c.a), tr(0, yj, 0)));
      m = mul(mul(tr(0, -SH / 2 + rw.u, zc + rw.z + (r.j ? air * sm(f2) : 0)), mul(rx(rw.a), tr(0, -yj, -zc))), m); m = mul(tr(sx, sy, 0.6 + (r.i % 2) * 0.6 * Math.cos(rw.a)), m);
      const jr = r.cover ? [-1.8, 3, -2] : [((r.i * 5 + r.j * 3) % 7 - 3) * 0.14, ((r.i * 3 + r.j) % 3 - 1) * 0.8, ((r.i + r.j * 2) % 3 - 1) * 0.6];
      m = mul(mul(tr(jr[1] * crook, jr[2] * crook, 0), rz(jr[0] * crook * Math.PI / 180)), m); r.m = m;
      r.pn.style.transform = `matrix3d(${m.map(r4).join(',')})`;
      const n = [-Math.sin(c.a), -Math.cos(c.a) * Math.sin(rw.a), Math.cos(c.a) * Math.cos(rw.a)], dn = n[0] * LAMP[0] + n[1] * LAMP[1] + n[2] * LAMP[2], alt = ((r.i + r.j) % 2 ? -1 : 1) * 0.03 * fo * (1 - sm(clamp(Math.max(f1, f2) * 2.2, 0, 1)));
      const sf = dn / LAMP[2] - 1 + alt * 6, sb = -dn / LAMP[2] - 1;
      r.dk.style.opacity = clamp(-sf * 0.5, 0, 0.62).toFixed(3); r.lt.style.opacity = clamp(sf * 0.9, 0, 0.3).toFixed(3); r.bdk.style.opacity = clamp(-sb * 0.5, 0, 0.62).toFixed(3); r.blt.style.opacity = clamp(sb * 0.9, 0, 0.3).toFixed(3);
      const P0 = ap(m, 0, 0), P1 = ap(m, pw, 0), P2 = ap(m, 0, ph), P3 = ap(m, pw, ph), zb = (P0[2] + P1[2] + P2[2] + P3[2]) / 4, xs = [P0[0], P1[0], P2[0], P3[0]], ys = [P0[1], P1[1], P2[1], P3[1]];
      r.geo = { P0, P1, P2, zb }; boxes.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys), zb]);
    }
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    rig.forEach((r, k) => {
      const [a0, b0, a1, b1] = boxes[k], area = (a1 - a0) * (b1 - b0); bx0 = Math.min(bx0, a0); by0 = Math.min(by0, b0); bx1 = Math.max(bx1, a1); by1 = Math.max(by1, b1); let cov = 0;
      if (area > 30) for (let h = 0; h < boxes.length; h++) if (h !== k && boxes[h][4] < boxes[k][4] - 0.3) cov += Math.max(0, Math.min(a1, boxes[h][2]) - Math.max(a0, boxes[h][0])) * Math.max(0, Math.min(b1, boxes[h][3]) - Math.max(b0, boxes[h][1])) / area;
      const w = clamp(1 - cov, 0, 1), { P0, P1, P2, zb } = r.geo, down = clamp(zb, -2, 400);
      for (const [el, hh, op] of [[r.sht, 1.5, 0.55 * Math.exp(-down / 45)], [r.shs, 8, 0.46 * (0.35 + 0.65 * Math.exp(-down / 230))]]) {
        const s0 = [P0[0] + (P0[2] + hh) * 0.5, P0[1] + (P0[2] + hh) * 0.62], s1 = [P1[0] + (P1[2] + hh) * 0.5, P1[1] + (P1[2] + hh) * 0.62], s2 = [P2[0] + (P2[2] + hh) * 0.5, P2[1] + (P2[2] + hh) * 0.62];
        const ax = (s1[0] - s0[0]) / pw, ay = (s1[1] - s0[1]) / pw, bx = (s2[0] - s0[0]) / ph, by = (s2[1] - s0[1]) / ph, mg = L.mg;
        el.style.transform = `matrix3d(${r4(ax)},${r4(ay)},0,0,${r4(bx)},${r4(by)},0,0,0,0,1,0,${r4(s0[0] - mg * ax - mg * bx)},${r4(s0[1] - mg * ay - mg * by)},-.5,1)`; el.style.opacity = (op * w * (state === 'open' ? 1 : 1)).toFixed(3);
      }
    });
    bbox = [bx0, by0, bx1, by1];
    // the lifted corner flattens as the fold begins
    const th = LIFT * (1 - sm(clamp(p / 0.1, 0, 1))), lf = L.lf, last = rig[rig.length - 1];
    fl.style.transform = `rotate3d(1,-1,0,${th.toFixed(2)}deg)`; last.ff.style.clipPath = th > 0.05 ? last.notch : ''; last.sht.style.clipPath = last.shs.style.clipPath = th > 0.05 ? `polygon(${L.mg}px ${L.mg}px, ${L.mg + L.pw}px ${L.mg}px, ${L.mg + L.pw}px ${L.mg + L.ph - lf}px, ${L.mg + L.pw - lf}px ${L.mg + L.ph}px, ${L.mg}px ${L.mg + L.ph}px)` : '';
    const lm = ap(last.m, L.pw - lf, L.ph - lf); const sg = th / LIFT; flsh.style.transform = `translate3d(${(lm[0] + 6 * sg - L.mg).toFixed(2)}px,${(lm[1] + 7 * sg - L.mg).toFixed(2)}px,-.4px)`; flsh.style.opacity = (0.72 * sg * clamp(1 - Math.abs(f1) * 3, 0, 1)).toFixed(3); fsEl.style.opacity = (0.55 * sg).toFixed(3);
    // the notch in the live paper is there as long as the corner stands up
  }

  // ---------------------------------------------------------------- the move
  function enter(s) { if (state === s) return; state = s; root.dataset.state = s; }
  function begin() { if (state === 'moving') return; makeCopies(); enter('moving'); }
  function rest() {
    if (p <= 0) { dropCopies(); enter('open'); flapCopy(); } else if (p >= 1) { dropCopies(); enter('folded'); }
    goText.textContent = p >= 1 ? 'Unfold' : 'Fold up'; go.setAttribute('aria-pressed', p >= 1 ? 'true' : 'false'); render();
  }
  function frame(ts) {
    raf = 0; const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016); last = ts; let busy = false;
    if (tw) {
      const s = (ts - tw.t0) / 1000 / tw.D; busy = true;
      if (s >= 1) { p = tw.p1; v = 0; tw = null; if (p >= 1) { air = 3; airV = 0; airOn = true; } }
      else { const s2 = s * s, s3 = s2 * s; p = clamp((2 * s3 - 3 * s2 + 1) * tw.p0 + (s3 - 2 * s2 + s) * tw.D * tw.v0 + (-2 * s3 + 3 * s2) * tw.p1, 0, 1); v = ((6 * s2 - 6 * s) * tw.p0 + (3 * s2 - 4 * s + 1) * tw.D * tw.v0 + (-6 * s2 + 6 * s) * tw.p1) / tw.D; }
    }
    if (airOn) { if (p < 0.98) { air = Math.max(0, air - 90 * dt); if (!air) airOn = false; } else { airV -= 9000 * dt; air += airV * dt; if (air <= 0) { air = 0; airV = Math.abs(airV) * 0.16; if (airV < 14) { airV = 0; airOn = false; } } } busy = busy || airOn; }
    render(); if (busy) { raf = requestAnimationFrame(frame); return; }
    last = 0; rest();
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }
  function aim(to, quick) {
    if (!L) return; if (to === p && !tw) return;
    if (calm.matches || quick || !seen) { tw = null; p = to; v = 0; air = 0; airOn = false; if (state !== 'moving') begin(); render(); rest(); return; }
    begin(); tw = { t0: performance.now(), D: DUR * clamp(Math.abs(to - p), 0.3, 1), p0: p, v0: v, p1: to }; wake();
  }
  const goal = () => (tw ? tw.p1 : p >= 1 ? 1 : 0);
  const toggle = () => aim(goal() >= 1 ? 0 : 1);

  // ---------------------------------------------------------------- the table
  function wood() {
    if (!L) return; const dark = o.table !== 'Oak light', none = o.table === 'None'; table.hidden = none; pre?.remove(); pre = null; woodGen++; job = null;
    if (none) return;
    const W = L.W, H = L.H, gen = woodGen, quick = oak(W, H, 0.2, dark); quick.step(50);
    pre = document.createElement('canvas'); pre.className = 'mt-map-unfold__table'; pre.setAttribute('aria-hidden', 'true'); pre.width = quick.cw; pre.height = quick.ch; pre.getContext('2d').putImageData(new ImageData(quick.out, quick.cw, quick.ch), 0, 0); pre.style.imageRendering = 'auto'; root.insertBefore(pre, table);
    const sc = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2.4e6 / (W * H))), full = oak(W, H, sc, dark); table.width = full.cw; table.height = full.ch; const ctx = table.getContext('2d'); let shown = 0;
    const slice = () => { if (gen !== woodGen) return; const st = full.step(5); if (st.from > shown) { ctx.putImageData(new ImageData(full.out.subarray(shown * full.cw * 4, st.from * full.cw * 4), full.cw, st.from - shown), 0, shown); shown = st.from; } if (st.done) { pre?.remove(); pre = null; job = 0; } else job = requestAnimationFrame(slice); };
    job = requestAnimationFrame(slice);
  }

  // ---------------------------------------------------------------- events
  on(root, 'pointerdown', () => { if (state !== 'moving' && L && !calm.matches) makeCopies(); });
  on(root, 'click', (e) => {
    if (go.contains(e.target)) { toggle(); return; } if (!L) return;
    const t = e.target; if (live.contains(t) && state === 'open' && t.closest?.('a[href], button, input, select, textarea, summary, label, [tabindex], [contenteditable]')) return;
    if (getSelection()?.toString()) return; const r = root.getBoundingClientRect(), k = r.width / root.offsetWidth || 1, x = (e.clientX - r.left) / k - L.cx, y = (e.clientY - r.top) / k - L.cy;
    if (x > bbox[0] - 10 && x < bbox[2] + 10 && y > bbox[1] - 10 && y < bbox[3] + 10) toggle();
  });
  const ro = new ResizeObserver(() => { if (layout()) { fitTitles(); render(); } }); ro.observe(root);
  const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen && (tw || airOn)) wake(); }); io.observe(root);
  const mo = new MutationObserver(() => { const w = live.querySelector(':scope > .mt-map-unfold__own'); if (w !== own) { own = w; } if (state === 'open') flapCopy(); });
  mo.observe(live, { childList: true });
  const onFonts = () => { fitTitles(); }; document.fonts?.addEventListener('loadingdone', onFonts);
  document.fonts?.load('800 60px Saira'); document.fonts?.load('italic 500 40px Piazzolla'); document.fonts?.load('600 30px Saira');
  set(root, '--grain', `url(${grain()})`);

  // ---------------------------------------------------------------- start: the plan arrives folded and opens once
  layout();
  if (o.start === 'Folded') { p = 1; render(); rest(); } else { p = 1; air = 0; begin(); render(); opening = window.setTimeout(() => { opening = 0; if (goal() >= 1 && p >= 1) aim(0); }, 260); }
  goText.textContent = p >= 1 ? 'Unfold' : 'Fold up'; go.setAttribute('aria-pressed', p >= 1 ? 'true' : 'false');

  return {
    update(next) {
      const prev = o; o = { ...o, ...next };
      if (o.table !== prev.table) wood();
      if (o.start !== prev.start) aim(o.start === 'Folded' ? 1 : 0);
      fitTitles(); render();
    },
    replay() { if (!L) return; window.clearTimeout(opening); tw = null; p = 1; v = 0; air = 0; airOn = false; begin(); render(); opening = window.setTimeout(() => { opening = 0; aim(0); }, 200); },
    destroy() {
      off.abort(); ro.disconnect(); io.disconnect(); mo.disconnect(); document.fonts?.removeEventListener('loadingdone', onFonts); cancelAnimationFrame(raf); cancelAnimationFrame(job); window.clearTimeout(opening); window.clearTimeout(redo); woodGen++;
      pre?.remove(); clearRig();
      if (own && ownHome) { own.innerHTML = ownHome.html; if (ownHome.vb) own.setAttribute('viewBox', ownHome.vb); }
      for (const k of setProps) root.style.removeProperty(k); live.style.removeProperty('--notch'); live.removeAttribute('style'); stage.removeAttribute('style'); if (!root.getAttribute('style')) root.removeAttribute('style');
      root.removeAttribute('data-state'); table.removeAttribute('width'); table.removeAttribute('height'); table.hidden = false;
      goText.textContent = goHome.text; if (goHome.aria === null) go.removeAttribute('aria-pressed'); else go.setAttribute('aria-pressed', goHome.aria);
    },
  };
}
