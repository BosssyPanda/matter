// Clear sheets. Five printed clear films lie on a light table and sit on two steel pins. Every film is one ink: the ground, the walls, the pipes, the wires, the furniture.
// Where they lie on each other the inks multiply. One number (which film is the last one laid) follows the scroll of the page, the keys, the wheel and the tabs; every film
// has its own spring, so it comes in from the side, bends in the air, lands on the pins and settles. A film can be pulled back at its lower corner: the fold mirrors the print.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t), sst = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
const hh = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const PI = Math.PI, TAU = PI * 2;

// ---- colour: inks are kept readable against whatever the light table is ----
const lin = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), gam = (v) => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
function toLch(c) { const [r, g, b] = c.map((v) => lin(v / 255)), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b), A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s; return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)]; }
function lchRgb(L, C, h) { const a = C * Math.cos(h), b = C * Math.sin(h), l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map((v) => Math.round(clamp(gam(clamp(v, 0, 1)), 0, 1) * 255)); }
const lum = (c) => { const [r, g, b] = c.map((v) => lin(v / 255)); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const css = (c, a = 1) => (a < 1 ? 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')' : 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')');
let penCtx = null;
const rgbOf = (s) => { if (!penCtx) { const cv = document.createElement('canvas'); cv.width = cv.height = 1; penCtx = cv.getContext('2d', { willReadFrequently: true }); } penCtx.clearRect(0, 0, 1, 1); penCtx.fillStyle = '#808080'; penCtx.fillStyle = String(s).trim() || '#808080'; penCtx.fillRect(0, 0, 1, 1); const d = penCtx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
/** The same ink, as dark (on a light table) or as light (on a dark one) as the words need to be readable. */
function readable(ink, ground, dark, want) { const [L, C, h] = toLch(ink); let l = L, out = ink; for (let n = 0; n < 60 && ratio(out, ground) < want; n++) { l = clamp(l + (dark ? .015 : -.015), .03, .98); out = lchRgb(l, C, h); } return out; }

// ---- the house, in metres. x to the east (right), y to the south (down). Outer faces 9.00 by 7.20 ----
const HW = 9, HD = 7.2;
const PLOT = [-1.4, -.72, 10.5, 9.6];
const OPEN = { // openings by wall: from, to, kind (w window, d door, s sliding door)
  N: [[1.0, 2.6, 'w'], [4.35, 5.25, 'w'], [6.75, 7.95, 'w']], S: [[1.0, 1.9, 'd'], [3.35, 4.65, 'w'], [6.3, 7.5, 'w']], W: [[5.85, 6.65, 'w']], E: [[4.75, 6.05, 's']],
  H: [[1.75, 2.65, 'd'], [3.95, 4.75, 'd'], [6.4, 7.3, 'd']], P3: [[4.2, 5.1, 'd']],
};
const WALLS = [ // ax: the direction the wall runs in, at: where its near face is, th: thickness, cls: o outer (brick), i inner (load bearing), p partition
  { id: 'N', ax: 'x', at: 0, th: .36, from: 0, to: 9, cls: 'o' }, { id: 'S', ax: 'x', at: 6.84, th: .36, from: 0, to: 9, cls: 'o' },
  { id: 'W', ax: 'y', at: 0, th: .36, from: .36, to: 6.84, cls: 'o' }, { id: 'E', ax: 'y', at: 8.64, th: .36, from: .36, to: 6.84, cls: 'o' },
  { id: 'H', ax: 'x', at: 3.38, th: .24, from: .36, to: 8.64, cls: 'i' },
  { id: 'P1', ax: 'y', at: 3.4925, th: .115, from: .36, to: 3.38, cls: 'p' }, { id: 'P2', ax: 'y', at: 5.8925, th: .115, from: .36, to: 3.38, cls: 'p' }, { id: 'P3', ax: 'y', at: 2.8425, th: .115, from: 3.62, to: 6.84, cls: 'p' },
];
const DOORS = [ // hinge, the angle of the closed leaf, the angle of the open leaf, width
  { h: [1.9, 6.84], a0: PI, a1: -PI / 2, w: .9, ccw: false }, { h: [2.65, 3.38], a0: PI, a1: -PI / 2, w: .9, ccw: false }, { h: [3.95, 3.38], a0: 0, a1: -PI / 2, w: .8, ccw: true },
  { h: [7.3, 3.38], a0: PI, a1: -PI / 2, w: .9, ccw: false }, { h: [2.9575, 4.2], a0: PI / 2, a1: 0, w: .9, ccw: true },
];
const ROOMS = [ // name, inner rectangle, where the name stands
  { n: 'BEDROOM', r: [.36, .36, 3.1325, 3.02], at: [1.95, 2.0] }, { n: 'BATH', r: [3.6075, .36, 2.285, 3.02], at: [4.3, 3.02] }, { n: 'STUDY', r: [6.0075, .36, 2.6325, 3.02], at: [7.3, 2.0] },
  { n: 'HALL', r: [.36, 3.62, 2.4825, 3.22], at: [2.0, 4.35] }, { n: 'LIVING AND KITCHEN', r: [2.9575, 3.62, 5.6825, 3.22], at: [5.75, 3.95] },
];
/** The pieces of a wall between its openings, as rectangles x, y, w, h. */
function wallRects(w) {
  const os = (OPEN[w.id] || []).map((o) => [o[0], o[1]]).sort((a, b) => a[0] - b[0]), out = []; let p = w.from;
  for (const [a, b] of os) { if (a > p) out.push([p, a]); p = Math.max(p, b); } if (p < w.to) out.push([p, w.to]);
  return out.map(([a, b]) => (w.ax === 'x' ? [a, w.at, b - a, w.th] : [w.at, a, w.th, b - a]));
}
const wallOf = (id) => WALLS.find((w) => w.id === id);

// ---- little drawing helpers. Film art is drawn in metres: the transform is set by world(g) ----
const world = (g) => g.c.setTransform(g.R * g.S, 0, 0, g.R * g.S, g.R * g.ox, g.R * g.oy);
const flat = (g) => g.c.setTransform(g.R, 0, 0, g.R, 0, 0);
const table = (g) => g.c.setTransform(g.R, 0, 0, g.R, -g.R * g.f.x, -g.R * g.f.y); // table pixels, whatever film this is
const lwOf = (g, p) => Math.max(.8, p * g.k) / g.S;
const pathOf = (c, pts, close) => { c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); if (close) c.closePath(); };
const line = (c, pts, close) => { c.beginPath(); pathOf(c, pts, close); c.stroke(); };
const circ = (c, x, y, r) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); };
const rrect = (c, x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arcTo(x + w, y, x + w, y + r, r); c.lineTo(x + w, y + h - r); c.arcTo(x + w, y + h, x + w - r, y + h, r); c.lineTo(x + r, y + h); c.arcTo(x, y + h, x, y + h - r, r); c.lineTo(x, y + r); c.arcTo(x, y, x + r, y, r); c.closePath(); };
/** Parallel lines across a box, at an angle, clipped by whatever clip is set: a coarse line screen. */
function hatch(c, v, ang, sp, w) {
  const ca = Math.cos(ang), sa = Math.sin(ang), cx = (v.x0 + v.x1) / 2, cy = (v.y0 + v.y1) / 2, r = Math.hypot(v.x1 - v.x0, v.y1 - v.y0) / 2 + sp;
  c.lineWidth = w; c.lineCap = 'butt'; c.beginPath(); for (let t = -r; t <= r; t += sp) { const px = cx - sa * t, py = cy + ca * t; c.moveTo(px - ca * r, py - sa * r); c.lineTo(px + ca * r, py + sa * r); } c.stroke();
}
/** Polyline offset sideways, with mitred corners. */
function offs(pts, d) {
  const n = pts.length, out = [], nr = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l * d, dx / l * d, dx / l, dy / l]; };
  for (let i = 0; i < n; i++) {
    if (i === 0) { const a = nr(pts[0], pts[1]); out.push([pts[0][0] + a[0], pts[0][1] + a[1]]); continue; }
    if (i === n - 1) { const a = nr(pts[n - 2], pts[n - 1]); out.push([pts[i][0] + a[0], pts[i][1] + a[1]]); continue; }
    const a = nr(pts[i - 1], pts[i]), b = nr(pts[i], pts[i + 1]), cr = a[2] * b[3] - a[3] * b[2], px = pts[i][0] + a[0], py = pts[i][1] + a[1];
    if (Math.abs(cr) < 1e-6) { out.push([px, py]); continue; }
    const qx = pts[i][0] + b[0], qy = pts[i][1] + b[1], s = ((qx - px) * b[3] - (qy - py) * b[2]) / cr; out.push([px + a[2] * s, py + a[3] * s]);
  }
  return out;
}
/** Text in table pixels at a world position. */
function txt(g, s, x, y, size, o = {}) {
  const c = g.c; c.save(); c.setTransform(g.R, 0, 0, g.R, g.R * g.ox, g.R * g.oy); c.font = (o.w || 500) + ' ' + Math.max(7.5, size * g.k) + 'px "Martian Mono", monospace'; c.fontStretch = o.st || 'normal'; c.textAlign = o.al || 'center'; c.textBaseline = o.bl || 'middle'; c.fillStyle = o.col || g.ink;
  const X = x * g.S, Y = y * g.S; if (o.rot) { c.translate(X, Y); c.rotate(o.rot); c.fillText(s, 0, 0); } else c.fillText(s, X, Y); c.restore();
}
/** The outline of the union of some rectangles, a little outside them: drawn as a ring, so no line is left inside where walls meet. */
function ring(g, list, w, col) {
  const s = g.scr, x = s.getContext('2d'); s.width = g.c.canvas.width; s.height = g.c.canvas.height; x.setTransform(g.R * g.S, 0, 0, g.R * g.S, g.R * g.ox, g.R * g.oy); x.fillStyle = x.strokeStyle = col; x.lineWidth = w * 2; x.lineJoin = 'miter'; x.miterLimit = 8;
  x.beginPath(); for (const [a, b, cw, ch] of list) x.rect(a, b, cw, ch); x.stroke(); x.fill(); x.globalCompositeOperation = 'destination-out'; x.fill();
  g.c.save(); g.c.setTransform(1, 0, 0, 1, 0, 0); g.c.drawImage(s, 0, 0); g.c.restore();
}
/** An arrow head at the end of a polyline. */
function head(c, a, b, len, wid) { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l; c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(b[0] - ux * len - uy * wid, b[1] - uy * len + ux * wid); c.lineTo(b[0] - ux * len + uy * wid, b[1] - uy * len - ux * wid); c.closePath(); c.fill(); }
/** A dimension chain along x (horizontal at y) or y (vertical at x), with oblique ticks and the lengths in millimetres. */
function dims(g, axis, at, stops, wall) {
  const { c } = g, lw = lwOf(g, 1), tk = .09, ext = .16; c.save(); c.strokeStyle = c.fillStyle = g.ink; c.lineWidth = lw; c.lineCap = 'butt';
  const P = (t) => (axis === 'x' ? [t, at] : [at, t]), first = stops[0], last = stops[stops.length - 1]; line(c, [P(first - .12), P(last + .12)]);
  stops.forEach((t, i) => { const [x, y] = P(t); const d = wall > at ? 1 : -1; c.lineWidth = lw * .7; line(c, axis === 'x' ? [[x, at - d * ext * .2], [x, wall + d * -.08]] : [[at - d * ext * .2, y], [wall + d * -.08, y]]); c.lineWidth = lw * 1.5; line(c, [[x - tk, y + tk], [x + tk, y - tk]]); });
  stops.slice(0, -1).forEach((t, i) => { const u = stops[i + 1], len = u - t; if (len * g.S < 30 * g.k) return; const m = (t + u) / 2, [x, y] = P(m); txt(g, String(Math.round(len * 1000)), axis === 'x' ? x : x - .14, axis === 'x' ? y - .14 : y, 8.6, { w: 500, rot: axis === 'x' ? 0 : -PI / 2 }); });
  c.restore();
}

// ---- film 1: the ground and the trees (green) ----
const TREES = [{ x: -.3, y: -.2, r: 1.75, n: 11, s: 1 }, { x: 10.0, y: 1.2, r: 2.1, n: 13, s: 2 }, { x: 10.05, y: 7.9, r: 1.25, n: 9, s: 3 }, { x: .9, y: 8.6, r: 2.35, n: 14, s: 4 }, { x: 5.4, y: 9.05, r: 1.0, n: 8, s: 5 }, { x: -.85, y: 4.3, r: .85, n: 8, s: 6 }];
const LEVEL = (x, y) => .2 * (y - 3.6) - .12 * (x - 4.5) + .62 * Math.sin(x * .45 + 1.3) * Math.cos(y * .32 + .4) + .4 * Math.sin(y * .85 - x * .2) - .05;
const crown = (c, t, e = 1) => { const n = t.n, r = t.r * e; c.beginPath(); for (let j = 0; j < n; j++) { const a0 = j / n * TAU + hh(t.s, 40) * 3, a1 = (j + 1) / n * TAU + hh(t.s, 40) * 3, r0 = r * (.9 + .1 * hh(t.s, j)), r1 = r * (.9 + .1 * hh(t.s, (j + 1) % n)), am = (a0 + a1) / 2, rc = r * (1.16 + .08 * hh(t.s, j + 20)); if (!j) c.moveTo(t.x + Math.cos(a0) * r0, t.y + Math.sin(a0) * r0); c.quadraticCurveTo(t.x + Math.cos(am) * rc, t.y + Math.sin(am) * rc, t.x + Math.cos(a1) * r1, t.y + Math.sin(a1) * r1); } c.closePath(); };
function contours(c, f, v, levels, st, skip, each) {
  const nx = Math.ceil((v.x1 - v.x0) / st) + 1, ny = Math.ceil((v.y1 - v.y0) / st) + 1, W1 = nx + 1, F = new Float32Array(W1 * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) F[j * W1 + i] = f(v.x0 + i * st, v.y0 + j * st);
  for (const L of levels) {
    c.beginPath();
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = F[j * W1 + i], b = F[j * W1 + i + 1], d = F[(j + 1) * W1 + i], e = F[(j + 1) * W1 + i + 1], idx = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (e > L ? 2 : 0) | (d > L ? 1 : 0); if (idx === 0 || idx === 15) continue;
      const X = v.x0 + i * st, Y = v.y0 + j * st, E = { t: [X + st * (L - a) / (b - a), Y], r: [X + st, Y + st * (L - b) / (e - b)], b: [X + st * (L - d) / (e - d), Y + st], l: [X, Y + st * (L - a) / (d - a)] };
      const P = { 1: ['l', 'b'], 2: ['b', 'r'], 3: ['l', 'r'], 4: ['t', 'r'], 6: ['t', 'b'], 7: ['t', 'l'], 8: ['t', 'l'], 9: ['t', 'b'], 11: ['t', 'r'], 12: ['l', 'r'], 13: ['b', 'r'], 14: ['l', 'b'] }, Q = idx === 5 ? [['t', 'l'], ['b', 'r']] : idx === 10 ? [['t', 'r'], ['l', 'b']] : [P[idx]];
      for (const [p, q] of Q) { const A = E[p], B = E[q]; if (skip((A[0] + B[0]) / 2, (A[1] + B[1]) / 2)) continue; c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); if (each) each(L, A, B); }
    }
    c.stroke();
  }
}
function* art1(g) {
  const { c, S } = g, lw = (p) => lwOf(g, p), ink = g.ink, v = g.vis, inHouse = (x, y) => x > -.55 && x < 9.55 && y > -.5 && y < 7.75;
  world(g); c.strokeStyle = c.fillStyle = ink; c.lineCap = 'round'; c.lineJoin = 'round';
  const way = []; for (let y = 7.25; y <= 10.3; y += .25) way.push([1.45 + .55 * Math.sin((y - 7.2) * .6), y]);
  // the lawn: a coarse line screen over the plot; house, path, terrace, hedge and crowns are cut out of it
  c.save(); c.beginPath(); c.rect(PLOT[0], PLOT[1], PLOT[2] - PLOT[0], PLOT[3] - PLOT[1]); c.clip(); hatch(c, v, 0, 10 * g.k / S, lw(.75));
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = '#000'; c.beginPath(); c.rect(-.5, -.5, 10.05, 8.25); c.rect(8.95, 4.35, 1.4, 2.3);
  c.moveTo(way[0][0] - .62, way[0][1]); for (const p of way) c.lineTo(p[0] - .62, p[1]); for (let i = way.length - 1; i >= 0; i--) c.lineTo(way[i][0] + .62, way[i][1]); c.closePath(); c.fill();
  for (let x = 1.8; x < 7.8; x += .46) { c.beginPath(); circ(c, x, -.72, .36); c.fill(); } for (const t of TREES) { crown(c, t, 1.1); c.fill(); } c.restore(); yield;
  // the ground falls a little to the south east; every 25 cm a line, every second one with its height
  const lev = []; for (let l = -3; l <= 3; l += .25) lev.push(+l.toFixed(2)); const labels = new Map();
  c.lineWidth = lw(1.25); c.save(); c.beginPath(); c.rect(PLOT[0] - .2, PLOT[1] - .2, PLOT[2] - PLOT[0] + .4, PLOT[3] - PLOT[1] + .4); c.clip();
  contours(c, LEVEL, v, lev, .18, () => false, (L, A, B) => { if (Math.round(L * 4) % 4) return; const mx = (A[0] + B[0]) / 2, my = (A[1] + B[1]) / 2; if (mx < v.x0 + .5 || mx > v.x1 - .8 || my < v.y0 + .4 || my > v.y1 - .4) return; const want = v.x0 + (v.x1 - v.x0) * (.16 + .68 * ((Math.round(L * 4) / 4 * .41 + 9) % 1)), d = Math.abs(mx - want); if (!labels.has(L) || d < labels.get(L).d) labels.set(L, { d, x: mx, y: my, L }); });
  c.restore(); yield;
  // crowns: cleared, then drawn as a scalloped line with the trunk marked by a cross
  c.save(); c.globalCompositeOperation = 'destination-out'; for (const t of TREES) { crown(c, t, 1.02); c.fill(); } c.restore();
  c.strokeStyle = c.fillStyle = ink; for (const t of TREES) {
    c.lineWidth = lw(1.8); crown(c, t, 1); c.stroke(); c.lineWidth = lw(1); crown(c, { ...t, s: t.s + 7 }, .7); c.stroke();
    c.beginPath(); for (let j = 0; j < t.n; j++) { const a = j / t.n * TAU + hh(t.s, 40) * 3 + PI / t.n, r0 = t.r * (.2 + .06 * hh(t.s, j)), r1 = t.r * (.5 + .05 * hh(j, t.s)); c.moveTo(t.x + Math.cos(a) * r0, t.y + Math.sin(a) * r0); c.lineTo(t.x + Math.cos(a) * r1, t.y + Math.sin(a) * r1); } c.lineWidth = lw(.9); c.stroke();
    c.lineWidth = lw(1.3); c.beginPath(); c.moveTo(t.x - .16, t.y); c.lineTo(t.x + .16, t.y); c.moveTo(t.x, t.y - .16); c.lineTo(t.x, t.y + .16); c.stroke(); c.beginPath(); circ(c, t.x, t.y, .07); c.fill();
  } yield;
  // hedge along the north boundary, path with its slabs, terrace with its paving
  c.lineWidth = lw(1.3); for (let x = 1.8; x < 7.8; x += .46) { c.beginPath(); circ(c, x, -.72, .36); c.stroke(); c.lineWidth = lw(.8); c.beginPath(); circ(c, x + .04, -.72, .18); c.stroke(); c.lineWidth = lw(1.3); }
  c.lineWidth = lw(1.5); line(c, way.map((p) => [p[0] - .62, p[1]])); line(c, way.map((p) => [p[0] + .62, p[1]])); c.lineWidth = lw(.9); for (let i = 1; i < way.length; i++) { const p = way[i]; line(c, [[p[0] - .62, p[1]], [p[0] + .62, p[1]]]); if (i % 2) line(c, [[p[0] - .02, p[1]], [p[0] - .02, way[i - 1][1]]]); else line(c, [[p[0] + .28, p[1]], [p[0] + .28, way[i - 1][1]]]); }
  c.lineWidth = lw(1.7); c.strokeRect(8.95, 4.35, 1.4, 2.3); c.lineWidth = lw(.85); for (let x = 9.45; x < 10.3; x += .5) line(c, [[x, 4.35], [x, 6.65]]); for (let y = 4.85; y < 6.6; y += .5) line(c, [[8.95, y], [10.35, y]]);
  // the building line, dashed, and the plot line in dash and dot with a stone at every corner
  c.lineWidth = lw(1.2); c.setLineDash([.32, .16]); c.strokeRect(-.5, -.45, 10, 8.1); c.setLineDash([.6 * 1.2, .14, .08, .14]); c.lineWidth = lw(1.6); c.strokeRect(PLOT[0], PLOT[1], PLOT[2] - PLOT[0], PLOT[3] - PLOT[1]); c.setLineDash([]);
  for (const [x, y] of [[PLOT[0], PLOT[1]], [PLOT[2], PLOT[1]]]) c.fillRect(x - .09, y - .09, .18, .18); yield;
  // heights: labels on the lines, and spot heights with a cross
  for (const l of labels.values()) { flat(g); const X = g.ox + l.x * S, Y = g.oy + l.y * S, s = (l.L > 0 ? '+' : l.L < 0 ? '-' : '') + Math.abs(l.L).toFixed(2); c.font = '500 ' + Math.max(7.5, 9 * g.k) + 'px "Martian Mono", monospace'; const w = c.measureText(s).width + 6; c.save(); c.globalCompositeOperation = 'destination-out'; c.fillRect(X - w / 2, Y - 7 * g.k, w, 14 * g.k); c.restore(); c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, X, Y + .5); world(g); }
  for (const [x, y] of [[-.95, 6.55], [10.1, 3.35], [3.7, -.62], [9.3, 8.6], [3.4, 7.95]]) { c.lineWidth = lw(1.2); line(c, [[x - .1, y], [x + .1, y]]); line(c, [[x, y - .1], [x, y + .1]]); const L = LEVEL(x, y); txt(g, (L >= 0 ? '+' : '-') + Math.abs(L).toFixed(2), x + .18, y - .02, 8.6, { al: 'left', w: 600 }); }
  // the house is not drawn yet: its corners are marked, and the door's place on the path
  c.lineWidth = lw(1.2); for (const [x, y] of [[0, 0], [9, 0], [9, 7.2], [0, 7.2]]) { line(c, [[x - .22, y], [x + .22, y]]); line(c, [[x, y - .22], [x, y + .22]]); }
}

// ---- film 2: the walls (black) ----
function* art2(g) {
  const { c, S } = g, lw = (p) => lwOf(g, p), v = g.vis; world(g); c.fillStyle = c.strokeStyle = g.ink; c.lineJoin = 'miter'; c.lineCap = 'butt';
  const groups = { o: [], i: [], p: [] }; for (const w of WALLS) for (const r of wallRects(w)) groups[w.cls].push(r);
  const path = (list) => { c.beginPath(); for (const [x, y, w, h] of list) c.rect(x, y, w, h); };
  c.save(); path(groups.o); c.clip(); hatch(c, v, PI / 4, 4.8 * g.k / S, lw(1.2)); c.restore(); c.save(); path(groups.i); c.clip(); hatch(c, v, -PI / 4, 3.5 * g.k / S, lw(1.15)); c.restore(); path(groups.p); c.fill();
  ring(g, [...groups.o, ...groups.i], lw(1.8), g.ink); world(g); yield;
  // windows: the reveals, three lines of glass, the sill standing out on the outside
  for (const id of ['N', 'S', 'W', 'E']) { const w = wallOf(id); for (const [a, b, k] of OPEN[id] || []) { if (k !== 'w') continue; c.lineWidth = lw(1); for (const f of [.2, .5, .8]) c.beginPath(), line(c, w.ax === 'x' ? [[a, w.at + w.th * f], [b, w.at + w.th * f]] : [[w.at + w.th * f, a], [w.at + w.th * f, b]]); c.lineWidth = lw(1.4); const so = id === 'N' || id === 'W' ? -.06 : w.th + .06, sv = id === 'N' || id === 'W' ? 0 : w.th; line(c, w.ax === 'x' ? [[a - .04, w.at + so], [b + .04, w.at + so], [b + .04, w.at + sv]] : [[w.at + so, a - .04], [w.at + so, b + .04], [w.at + sv, b + .04]]); line(c, w.ax === 'x' ? [[a - .04, w.at + sv], [a - .04, w.at + so]] : [[w.at + sv, a - .04], [w.at + so, a - .04]]); } }
  // doors: the leaf, its swing, the jambs; the sliding door on the terrace as two leaves that pass
  for (const d of DOORS) { const [hx, hy] = d.h, ex = hx + Math.cos(d.a1) * d.w, ey = hy + Math.sin(d.a1) * d.w; c.lineWidth = lw(1.7); c.lineCap = 'butt'; line(c, [[hx, hy], [ex, ey]]); c.beginPath(); c.arc(hx, hy, d.w, d.a0, d.a1, d.ccw); c.lineWidth = lw(.85); c.stroke(); c.beginPath(); c.arc(hx, hy, .04, 0, TAU); c.fill(); }
  { const w = wallOf('E'), [a, b] = OPEN.E[0], m = (a + b) / 2; c.lineWidth = lw(1.5); line(c, [[w.at + .05, a], [w.at + .05, m + .12]]); line(c, [[w.at + .2, m - .12], [w.at + .2, b]]); c.lineWidth = lw(.9); line(c, [[w.at + w.th + .1, a + .05], [w.at + w.th + .1, m - .2]]); c.fillStyle = g.ink; head(c, [w.at + w.th + .1, m - .2], [w.at + w.th + .1, a + .05], .1, .05); }
  yield;
  // the stair along the west wall of the hall: nine risers, the cut line, the arrow up
  { const x0 = .36, x1 = 1.26, y0 = 3.7, tr = .26; c.lineWidth = lw(1.4); line(c, [[x0, y0], [x1, y0], [x1, y0 + tr * 9], [x0, y0 + tr * 9]]); c.lineWidth = lw(1); for (let i = 1; i < 9; i++) { const y = y0 + i * tr; if (i === 5) continue; line(c, [[x0, y], [x1, y]]); } c.lineWidth = lw(1.4); const yb = y0 + tr * 5; line(c, [[x0, yb + .05], [x0 + .32, yb - .05], [x0 + .5, yb + .12], [x1, yb - .02]]); line(c, [[x0, yb - .02], [x0 + .32, yb - .12], [x0 + .5, yb + .05], [x1, yb - .09]]);
    c.lineWidth = lw(1); line(c, [[.81, y0 + tr * 8.6], [.81, y0 + .1]]); c.fillStyle = g.ink; head(c, [.81, y0 + .6], [.81, y0 + .06], .13, .06); c.beginPath(); circ(c, .81, y0 + tr * 8.6, .045); c.fill(); txt(g, 'UP', 1.05, y0 + tr * 7.3, 8.4, { w: 700, rot: -PI / 2 }); }
  // the kitchen run along the south wall belongs to the walls film as a built thing: a shallow base line only
  yield;
  // room names and their areas, taken from the rectangles above
  for (const r of ROOMS) { const a = r.r[2] * r.r[3]; c.save(); flat(g); c.font = '700 ' + Math.max(7.5, 9.4 * g.k) + 'px "Martian Mono", monospace'; c.fontStretch = 'semi-condensed'; const half = c.measureText(r.n).width / 2 / S + .12; c.restore(); const X = clamp(r.at[0], g.dv.x0 + half, g.dv.x1 - half); if (r.at[1] < g.dv.y0 + .3 || r.at[1] > g.dv.y1 - .3) continue; txt(g, r.n, X, r.at[1] - .08, 9.4, { w: 700, st: 'semi-condensed' }); txt(g, a.toFixed(1) + ' m2', X, r.at[1] + .13, 8.6, { w: 400 }); }
  // dimension chains: east side and south side, in millimetres
  dims(g, 'y', 9.6, [0, 4.75, 6.05, 7.2], 9.0); dims(g, 'y', 10.05, [0, 7.2], 9.0); dims(g, 'x', 7.6, [0, 1, 1.9, 3.35, 4.65, 6.3, 7.5, 9], 7.2);
}

// ---- film 3: water and heating (cyan) ----
const COLD = [[[4.85, 7.35], [4.85, 6.6], [8.2, 6.6]], [[4.85, 6.6], [4.85, 2.45], [5.36, 2.45], [5.36, 1.98]], [[4.85, 2.2], [3.72, 2.2], [3.72, 1.88]], [[4.85, 2.45], [4.85, 1.0], [4.62, 1.0], [4.62, .5]], [[6.74, 6.6], [6.74, 6.74]]];
const HOT = [[[8.3, 6.5], [6.94, 6.5], [6.94, 6.74]], [[8.5, 6.3], [8.5, 3.85], [4.98, 3.85], [4.98, 2.62], [5.68, 2.62], [5.68, 1.98]], [[4.98, 2.62], [4.98, .92], [4.78, .92], [4.78, .5]]];
const WASTE = [[[5.5, 1.8], [5.5, 8.5]], [[4.1, 1.85], [4.1, 2.85], [5.5, 2.85]], [[4.72, .62], [4.72, 2.85]], [[6.84, 6.55], [6.84, 7.6], [5.5, 7.6]]];
const HEAT = [[[8.16, 6.5], [8.16, 6.05], [.66, 6.05], [.66, 6.3]], [[4.0, 6.05], [4.0, 6.6]], [[1.5, 6.05], [1.5, .66]], [[8.16, 6.05], [8.16, 3.95], [8.35, 3.95], [8.35, .72], [7.6, .72], [7.6, .56]], [[3.68, 6.05], [3.68, 3.2]]];
const RADS = [[.42, 5.92, .14, .68], [3.55, 6.6, .9, .14], [1.05, .4, 1.3, .14], [6.95, .4, .9, .14]];
function* art3(g) {
  const { c, S } = g, lw = (p) => lwOf(g, p), v = g.vis; world(g); c.strokeStyle = c.fillStyle = g.ink; c.lineCap = 'round'; c.lineJoin = 'round';
  // the floor loop in the bath: a coarse screen of pipe that goes round the fittings
  c.save(); c.beginPath(); c.rect(3.6075, .36, 2.285, 3.02); c.rect(5.1425, .36, .75, 1.7); c.rect(3.6075, 1.4, .95, .5); c.rect(4.4, .36, .62, .5); c.rect(3.6, 3.0, .5, .4); c.clip('evenodd'); c.lineWidth = lw(1.15); c.beginPath(); let k = 0; for (let y = .5; y < 3.3; y += .2, k++) { c.moveTo(3.72, y); c.lineTo(5.78, y); if (k % 2 === 0) { c.moveTo(5.78, y); c.lineTo(5.78, y + .2); } else { c.moveTo(3.72, y); c.lineTo(3.72, y + .2); } } c.stroke(); c.restore();
  // fittings: bath, basin, toilet, kitchen sink, boiler
  c.lineWidth = lw(1.7); c.beginPath(); rrect(c, 5.1425, .36, .75, 1.7, .1); c.stroke(); c.lineWidth = lw(1); c.beginPath(); rrect(c, 5.2325, .45, .57, 1.5, .15); c.stroke(); c.beginPath(); circ(c, 5.52, 1.8, .035); c.stroke(); for (const x of [5.36, 5.68]) { c.beginPath(); circ(c, x, 1.98, .04); c.fill(); }
  c.lineWidth = lw(1.7); c.beginPath(); rrect(c, 4.4, .36, .62, .5, .08); c.stroke(); c.lineWidth = lw(1); c.beginPath(); c.ellipse(4.71, .62, .2, .14, 0, 0, TAU); c.stroke(); c.beginPath(); circ(c, 4.71, .62, .02); c.stroke();
  c.lineWidth = lw(1.7); c.strokeRect(3.6075, 1.45, .2, .4); c.beginPath(); c.moveTo(3.81, 1.5); c.bezierCurveTo(4.25, 1.38, 4.52, 1.52, 4.52, 1.65); c.bezierCurveTo(4.52, 1.8, 4.25, 1.92, 3.81, 1.8); c.closePath(); c.stroke(); c.lineWidth = lw(1); c.beginPath(); c.ellipse(4.15, 1.65, .24, .1, 0, 0, TAU); c.stroke();
  c.lineWidth = lw(1.7); c.strokeRect(6.24, 6.3, 1.2, .54); c.lineWidth = lw(1); c.beginPath(); rrect(c, 6.3, 6.36, .42, .38, .05); rrect(c, 6.76, 6.36, .42, .38, .05); c.stroke(); line(c, [[7.24, 6.33], [7.24, 6.81]]); for (let i = 0; i < 5; i++) line(c, [[7.28, 6.37 + i * .1], [7.4, 6.37 + i * .1]]);
  c.lineWidth = lw(1.7); c.beginPath(); rrect(c, 8.04, 6.24, .6, .6, .03); c.stroke(); c.lineWidth = lw(1.2); c.beginPath(); circ(c, 8.34, 6.52, .2); c.stroke(); txt(g, 'B', 8.34, 6.53, 9.5, { w: 700 });
  yield;
  // supply: cold as a full line, hot dashed, waste as dash and dot, heating as a pair
  c.lineWidth = lw(1.8); c.setLineDash([]); for (const p of COLD) line(c, p); c.setLineDash([.22, .11]); for (const p of HOT) line(c, p); c.setLineDash([.34, .08, .04, .08]); c.lineWidth = lw(3); for (const p of WASTE) line(c, p); c.setLineDash([]);
  c.lineWidth = lw(1.3); for (const p of HEAT) { line(c, offs(p, .04)); line(c, offs(p, -.04)); } yield;
  // radiators with their fins, the manifold of the floor loop, the stop cock and the meter, the inspection chamber
  c.lineWidth = lw(1.4); for (const [x, y, w, h] of RADS) { c.strokeRect(x, y, w, h); c.lineWidth = lw(.9); if (w > h) for (let t = x + .07; t < x + w - .03; t += .07) line(c, [[t, y], [t, y + h]]); else for (let t = y + .07; t < y + h - .03; t += .07) line(c, [[x, t], [x + w, t]]); c.lineWidth = lw(1.4); }
  c.lineWidth = lw(1.4); c.strokeRect(3.5, 3.05, .36, .2); for (let i = 0; i < 4; i++) line(c, [[3.55 + i * .08, 3.05], [3.55 + i * .08, 3.25]]);
  c.beginPath(); c.moveTo(4.85 - .12, 6.4 - .08); c.lineTo(4.85 + .12, 6.4 + .08); c.lineTo(4.85 + .12, 6.4 - .08); c.lineTo(4.85 - .12, 6.4 + .08); c.closePath(); c.fill(); c.lineWidth = lw(1.3); c.beginPath(); circ(c, 4.85, 6.98, .13); c.stroke(); txt(g, 'M', 4.85, 6.99, 8.2, { w: 700 });
  c.lineWidth = lw(1.5); c.beginPath(); circ(c, 5.5, 7.95, .3); c.stroke(); c.lineWidth = lw(1); c.strokeRect(5.5 - .19, 7.95 - .19, .38, .38); line(c, [[5.31, 7.76], [5.69, 8.14]]); line(c, [[5.31, 8.14], [5.69, 7.76]]);
  // taps and stubs go into the fittings: small circles on the connections
  for (const [x, y] of [[4.62, .5], [4.78, .5], [3.72, 1.88], [6.74, 6.74], [6.94, 6.74]]) { c.beginPath(); circ(c, x, y, .04); c.fill(); }
  // a legend of the four kinds of line at the lower left of the drawing area
  if (!g.L.tall) { table(g); const L = g.L, x0 = L.tall ? L.fx + 16 * g.k : L.mx + 22 * g.k, y0 = L.tall ? L.my - 72 * g.k : L.drawB - 84 * g.k, rows = [['cold', [], 1.8], ['hot', [6, 3], 1.8], ['waste', [10, 3, 2, 3], 3], ['heating', 0, 1.3]]; c.font = '500 ' + Math.max(7.5, 9.2 * g.k) + 'px "Martian Mono", monospace'; c.textBaseline = 'middle'; c.textAlign = 'left';
    c.save(); c.globalCompositeOperation = 'destination-out'; c.fillRect(x0 - 8 * g.k, y0 - 12 * g.k, 118 * g.k, 70 * g.k); c.restore(); c.strokeStyle = c.fillStyle = g.ink; c.lineCap = 'butt';
    rows.forEach(([n, d, w], i) => { const y = y0 + i * 15 * g.k; c.setLineDash(d || []); c.lineWidth = Math.max(.9, w * g.k); if (d === 0) { c.lineWidth = Math.max(.9, 1.3 * g.k); c.beginPath(); c.moveTo(x0, y - 2 * g.k); c.lineTo(x0 + 34 * g.k, y - 2 * g.k); c.moveTo(x0, y + 2 * g.k); c.lineTo(x0 + 34 * g.k, y + 2 * g.k); c.stroke(); } else { c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + 34 * g.k, y); c.stroke(); } c.setLineDash([]); c.fillText(n, x0 + 42 * g.k, y + .5); }); world(g); }
}

// ---- film 4: electric lines (magenta) ----
const LIGHTS = [[1.9, 1.25], [4.95, 1.2], [7.3, 1.3], [2.05, 5.2], [4.1, 5.05], [6.95, 4.85], [6.6, 5.75]];
const SWITCH = [[1.55, 3.3, [0]], [4.95, 3.3, [1]], [6.25, 3.3, [2]], [2.05, 6.72, [3]], [3.1, 3.8, [4]], [3.1, 5.3, [5, 6]]];
const SOCKETS = [[.42, 1.0], [.42, 2.7], [3.42, 2.3], [3.68, 2.85], [5.84, 2.6], [6.08, 2.0], [8.58, 1.3], [8.58, 2.9], [3.05, 5.6], [3.05, 4.0], [4.3, 6.76], [5.3, 3.7], [7.6, 3.7], [8.58, 4.3], [5.7, 6.76], [6.85, 6.76], [7.5, 6.76], [8.58, 6.3], [1.6, 3.7], [.42, 4.6], [2.7, 6.74]];
function* art4(g) {
  const { c, S } = g, lw = (p) => lwOf(g, p); world(g); c.strokeStyle = c.fillStyle = g.ink; c.lineCap = 'round'; c.lineJoin = 'round';
  // the service cable from the street, the consumer unit by the front door, the lines to each room
  c.lineWidth = lw(2.6); line(c, [[2.35, 9.7], [2.35, 6.84]]); c.beginPath(); c.rect(2.1, 6.56, .5, .26); c.lineWidth = lw(1.4); c.stroke(); for (let i = 0; i < 5; i++) line(c, [[2.17 + i * .09, 6.6], [2.17 + i * .09, 6.78]]); txt(g, 'CU', 2.35, 6.44, 8.6, { w: 700 });
  c.lineWidth = lw(1.2); const runs = [[[2.35, 6.56], [2.35, 5.5], [3.05, 5.5], [3.05, 3.9]], [[3.05, 5.6], [5.3, 5.6], [5.3, 3.7], [7.6, 3.7]], [[3.05, 6.2], [5.7, 6.2], [5.7, 6.76]], [[5.7, 6.76], [8.58, 6.76], [8.58, 4.3]], [[2.35, 5.5], [1.6, 5.5], [1.6, 3.7]], [[1.6, 3.7], [1.6, 3.1], [.42, 3.1], [.42, 1.0]], [[1.6, 3.1], [3.42, 3.1], [3.42, 2.3]], [[3.68, 2.85], [3.68, 3.2], [4.4, 3.2], [4.4, 2.85], [5.84, 2.85], [5.84, 2.6]], [[5.84, 2.6], [6.08, 2.6], [6.08, 2.0]], [[7.6, 3.7], [8.58, 3.7], [8.58, 1.3]], [[.42, 4.6], [.42, 3.1]]];
  for (const r of runs) line(c, r); c.lineWidth = lw(2); line(c, [[7.74, 6.76], [7.74, 6.3], [8.04, 6.3]]); yield;
  // lights are joined to their switches by dashed arcs: these are the only curved lines on the film
  c.setLineDash([.12, .07]); c.lineWidth = lw(1); for (const [sx, sy, ls] of SWITCH) for (const i of ls) { const [lx, ly] = LIGHTS[i], mx = (sx + lx) / 2, my = (sy + ly) / 2, dx = lx - sx, dy = ly - sy, l = Math.hypot(dx, dy) || 1, b = .18 * (i % 2 ? 1 : -1); c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(mx - dy / l * b * l * .5, my + dx / l * b * l * .5, lx, ly); c.stroke(); } c.setLineDash([]);
  for (const [x, y] of LIGHTS) { c.lineWidth = lw(1.3); c.beginPath(); circ(c, x, y, .14); c.stroke(); line(c, [[x - .1, y - .1], [x + .1, y + .1]]); line(c, [[x - .1, y + .1], [x + .1, y - .1]]); }
  for (const [x, y] of SWITCH) { c.lineWidth = lw(1.3); c.beginPath(); circ(c, x, y, .05); c.fill(); line(c, [[x, y], [x + .17, y - .13]]); line(c, [[x + .13, y - .16], [x + .2, y - .1]]); }
  for (const [x, y] of SOCKETS) { c.lineWidth = lw(1.2); c.beginPath(); c.arc(x, y, .075, PI * .1, PI * 1.9); c.stroke(); line(c, [[x - .14, y - .075], [x + .14, y - .075]]); line(c, [[x - .14, y + .075], [x + .14, y + .075]]); line(c, [[x, y + .075], [x, y - .075]]); }
  // smoke alarms, extractor in the bath, the boiler spur, the cooker outlet, the lamp over the front door
  for (const [x, y] of [[2.4, 4.4], [2.75, 2.85], [5.2, 4.6]]) { c.lineWidth = lw(1.3); c.beginPath(); circ(c, x, y, .11); c.stroke(); c.beginPath(); circ(c, x, y, .04); c.fill(); }
  { const x = 4.05, y = 3.05; c.lineWidth = lw(1.3); c.beginPath(); circ(c, x, y, .15); c.stroke(); for (let i = 0; i < 4; i++) { const a = i * PI / 2 + .4; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * .12, y + Math.sin(a) * .12 - .03, x + Math.cos(a + .7) * .12, y + Math.sin(a + .7) * .12); c.stroke(); } }
  c.lineWidth = lw(1.4); c.strokeRect(8.04, 6.22, .3, .22); line(c, [[8.04, 6.22], [8.34, 6.44]]); c.strokeRect(7.58, 6.16, .32, .32); c.beginPath(); circ(c, 7.74, 6.32, .06); c.fill();
  c.beginPath(); c.arc(1.45, 7.38, .2, 0, PI); c.stroke(); line(c, [[1.25, 7.38], [1.65, 7.38]]); line(c, [[1.45, 7.6], [1.45, 7.72]]); line(c, [[1.32, 7.56], [1.24, 7.66]]); line(c, [[1.58, 7.56], [1.66, 7.66]]); line(c, [[1.45, 7.2], [1.45, 7.38]]);
  yield;
  // a key to the symbols at the lower left, as on a real sheet
  if (!g.L.tall) { table(g); const L = g.L, x0 = L.tall ? L.fx + 16 * g.k : L.mx + 22 * g.k, y0 = L.tall ? L.my - 72 * g.k : L.drawB - 84 * g.k, k = g.k, rows = ['light', 'switch', 'socket', 'alarm']; c.font = '500 ' + Math.max(7.5, 9.2 * k) + 'px "Martian Mono", monospace'; c.textBaseline = 'middle'; c.textAlign = 'left'; c.save(); c.globalCompositeOperation = 'destination-out'; c.fillRect(x0 + 104 * k, y0 - 12 * k, 86 * k, 70 * k); c.restore(); c.strokeStyle = c.fillStyle = g.ink;
    const X = x0 + 116 * k; c.lineWidth = Math.max(.9, 1.2 * k); rows.forEach((n, i) => { const y = y0 + i * 15 * k; c.fillText(n, X + 22 * k, y + .5); c.beginPath(); if (i === 0) { c.arc(X + 7 * k, y, 5 * k, 0, TAU); c.moveTo(X + 3.5 * k, y - 3.5 * k); c.lineTo(X + 10.5 * k, y + 3.5 * k); c.moveTo(X + 3.5 * k, y + 3.5 * k); c.lineTo(X + 10.5 * k, y - 3.5 * k); c.stroke(); } else if (i === 1) { c.arc(X + 5 * k, y + 2 * k, 2 * k, 0, TAU); c.fill(); c.beginPath(); c.moveTo(X + 5 * k, y + 2 * k); c.lineTo(X + 12 * k, y - 3 * k); c.stroke(); } else if (i === 2) { c.arc(X + 7 * k, y, 3.2 * k, PI * .1, PI * 1.9); c.moveTo(X, y - 3.2 * k); c.lineTo(X + 14 * k, y - 3.2 * k); c.moveTo(X, y + 3.2 * k); c.lineTo(X + 14 * k, y + 3.2 * k); c.stroke(); } else { c.arc(X + 7 * k, y, 4.6 * k, 0, TAU); c.stroke(); c.beginPath(); c.arc(X + 7 * k, y, 1.6 * k, 0, TAU); c.fill(); } }); world(g); }
}

// ---- film 5: furniture and the ways people walk (yellow) ----
const WAYS = [ // [points], with a turn that is rounded
  [[1.45, 7.55], [1.45, 6.2], [2.2, 5.0], [2.9, 4.65], [3.7, 4.7], [5.4, 5.35], [6.5, 5.45], [7.7, 5.85]],
  [[2.2, 5.0], [2.2, 3.95], [2.2, 2.9], [1.8, 2.7]], [[3.7, 4.7], [4.35, 4.3], [4.35, 3.0], [4.3, 2.35]], [[5.4, 5.35], [6.35, 4.4], [6.85, 3.3], [6.9, 2.3]],
];
function* art5(g) {
  const { c, S } = g, lw = (p) => lwOf(g, p), v = g.vis; world(g); c.strokeStyle = c.fillStyle = g.ink; c.lineCap = 'round'; c.lineJoin = 'round';
  const box = (x, y, w, h, r = .03, f) => { c.beginPath(); rrect(c, x, y, w, h, r); if (f) c.fill(); c.stroke(); };
  // rugs in a coarse screen, under everything
  c.save(); c.beginPath(); c.rect(3.45, 4.45, 2.3, 1.55); c.clip(); hatch(c, v, PI / 4, 8 * g.k / S, lw(1.4)); c.restore(); c.lineWidth = lw(2); c.strokeRect(3.45, 4.45, 2.3, 1.55); c.save(); c.beginPath(); c.rect(.95, 1.1, 1.15, 1.55); c.clip(); hatch(c, v, -PI / 4, 8 * g.k / S, lw(1.4)); c.restore(); c.strokeRect(.95, 1.1, 1.15, 1.55);
  // bedroom: the bed with its pillows and a blanket fold, a bedside table, a wardrobe with its doors
  c.lineWidth = lw(2.2); box(.36, .92, 2.0, 1.62); c.lineWidth = lw(1.6); box(.44, 1.0, .42, .66, .08); box(.44, 1.8, .42, .66, .08); line(c, [[1.35, .96], [1.35, 2.5]]); line(c, [[1.5, .96], [1.5, 2.5]]); c.lineWidth = lw(2); box(.36, .5, .38, .38); box(.36, 2.62, .38, .38); c.beginPath(); circ(c, .55, .69, .08); circ(c, .55, 2.81, .08); c.stroke(); box(2.89, .62, .6, 1.9); line(c, [[2.89, 1.57], [3.49, 1.57]]); line(c, [[3.19, .62], [3.19, 1.57]]); line(c, [[3.19, 1.57], [3.19, 2.52]]);
  // bath: a stool and the mat; study: desk, chair, bookshelf with its books, an armchair
  c.lineWidth = lw(1.8); box(3.62, 2.35, .5, .5, .04); c.save(); c.beginPath(); c.rect(4.5, 2.9, .6, .4); c.clip(); hatch(c, v, 0, 4.6 * g.k / S, lw(1.3)); c.restore(); c.strokeRect(4.5, 2.9, .6, .4);
  c.lineWidth = lw(2.2); box(6.4, .36, 1.5, .72); c.lineWidth = lw(1.6); box(6.62, .5, .5, .3, .02); c.beginPath(); c.ellipse(7.2, 1.45, .25, .26, 0, 0, TAU); c.stroke(); c.lineWidth = lw(2.2); box(8.34, 1.0, .3, 2.0); for (let y = 1.05; y < 2.95; y += .17) line(c, [[8.37, y], [8.61, y]]); box(6.2, 2.1, .7, .7, .12); c.lineWidth = lw(1.6); box(6.28, 2.18, .54, .2, .08);
  // hall: a shoe cupboard and a coat board on the partition
  c.lineWidth = lw(2); box(2.55, 3.7, .28, 1.0); box(1.85, 6.54, .7, .3); for (let x = 1.95; x < 2.5; x += .16) { c.beginPath(); circ(c, x, 6.5, .03); c.fill(); }
  yield;
  // living room: a sofa with cushions, a low table, an armchair, the television on its board, a dining table with six chairs, a plant
  c.lineWidth = lw(2.2); box(3.5, 5.0, 1.95, .86); box(3.5, 4.5, .62, .5, .05); c.lineWidth = lw(1.6); for (let x = 3.6; x < 5.3; x += .56) box(x, 5.1, .5, .58, .08); c.lineWidth = lw(2); box(4.1, 6.05, .8, .42, .03); c.beginPath(); circ(c, 5.2, 4.65, .32); c.stroke(); c.beginPath(); circ(c, 5.2, 4.65, .17); c.stroke(); box(3.0, 4.4, .3, .8, .02);
  c.lineWidth = lw(2.2); box(6.2, 4.3, 1.8, .9); c.lineWidth = lw(1.7); for (const x of [6.45, 7.1, 7.75]) { box(x - .22, 3.95, .44, .32, .08); box(x - .22, 5.23, .44, .32, .08); } box(5.85, 4.5, .3, .5, .08); box(8.05, 4.5, .3, .5, .08); c.beginPath(); circ(c, 6.9, 4.75, .12); c.stroke();
  c.lineWidth = lw(1.6); c.beginPath(); circ(c, 8.3, 3.85, .22); c.stroke(); for (let a = 0; a < 7; a++) line(c, [[8.3, 3.85], [8.3 + Math.cos(a * .9) * .22, 3.85 + Math.sin(a * .9) * .22]]);
  // kitchen run: fridge, cupboards with their doors, the sink unit, the hob with its four rings, the boiler cupboard
  c.lineWidth = lw(2.2); box(5.04, 6.24, .6, .6); line(c, [[5.04, 6.6], [5.64, 6.6]]); box(5.64, 6.24, .6, .6); line(c, [[5.94, 6.24], [5.94, 6.84]]); box(6.24, 6.24, 1.2, .6); box(7.44, 6.24, .6, .6); box(8.04, 6.24, .6, .6);
  c.lineWidth = lw(1.5); for (const [x, y] of [[7.62, 6.42], [7.86, 6.42], [7.62, 6.66], [7.86, 6.66]]) { c.beginPath(); circ(c, x, y, .085); c.stroke(); }
  yield;
  // the ways people walk: broad dashed lines with a head, a slow curve at every turn
  c.lineWidth = lw(6); c.setLineDash([.3, .2]); c.lineCap = 'butt';
  for (const w of WAYS) { c.beginPath(); c.moveTo(w[0][0], w[0][1]); for (let i = 1; i < w.length - 1; i++) { const m = [(w[i][0] + w[i + 1][0]) / 2, (w[i][1] + w[i + 1][1]) / 2]; c.quadraticCurveTo(w[i][0], w[i][1], i === w.length - 2 ? w[i + 1][0] : m[0], i === w.length - 2 ? w[i + 1][1] : m[1]); } c.stroke(); }
  c.setLineDash([]); c.lineCap = 'round'; for (const w of WAYS) { const a = w[w.length - 2], b = w[w.length - 1]; head(c, a, b, .34, .2); } c.beginPath(); circ(c, WAYS[0][0][0], WAYS[0][0][1], .13); c.fill();
}
const ART = [art1, art2, art3, art4, art5];


/** On the first film only: the north arrow and a scale bar that is true to the plan. */
function sheetMarks(g) {
  const { c, L, k, S } = g, x0 = L.tall ? L.wx0 : L.wx0, y0 = L.tall ? L.my + 24 * k : L.ft + 40 * k, n = S * 3 < (L.tall ? g.f.w * .5 : L.wx1 - L.wx0 - 56 * k) ? 3 : 2, bx = x0 + 52 * k; c.save();
  c.strokeStyle = c.fillStyle = g.ink; c.lineWidth = Math.max(1, 1.4 * k);
  c.beginPath(); c.arc(x0 + 14 * k, y0, 15 * k, 0, TAU); c.stroke(); c.beginPath(); c.moveTo(x0 + 14 * k, y0 - 22 * k); c.lineTo(x0 + 14 * k + 7 * k, y0 + 11 * k); c.lineTo(x0 + 14 * k, y0 + 5 * k); c.lineTo(x0 + 14 * k - 7 * k, y0 + 11 * k); c.closePath(); c.fill(); c.font = '700 ' + Math.max(8, 11 * k) + 'px "Martian Mono", monospace'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', x0 + 14 * k, y0 - 31 * k);
  const h = 7 * k; for (let i = 0; i < n; i++) { c.beginPath(); c.rect(bx + i * S, y0 - h / 2, S, h); c.stroke(); if (i % 2 === 0) c.fill(); } c.textBaseline = 'alphabetic'; c.font = '500 ' + Math.max(7.5, 9.5 * k) + 'px "Martian Mono", monospace'; for (let i = 0; i <= n; i++) c.fillText(String(i) + (i === n ? ' m' : ''), bx + i * S + (i === n ? 6 * k : 0), y0 + 19 * k);
  c.restore();
}

// ---- the part ----
export function mount(root, options = {}) {
  let o = { heads: 'Ground and trees; Walls; Water and heating; Electric lines; Furniture and paths', lines: 'Levels every 25 cm, plot line, six trees; Brick 36 cm outside, 24 cm inside, partitions 11.5 cm; Cold, hot, waste and heating, floor loop in the bath; Consumer unit, sockets, lights and switches; Where things stand and the ways people walk', laid: 5, plan: 100, slip: 45, lamp: 50, ...options };
  const q = (k) => root.querySelector('.mt-clear-sheets__' + k), cv = root.querySelector('canvas'), c = cv.getContext('2d'), bar = q('bar'), tabs = [...root.querySelectorAll('.mt-clear-sheets__tab')], grabs = [...root.querySelectorAll('.mt-clear-sheets__grab')], say = q('say'), wordEls = [...root.querySelectorAll('.mt-clear-sheets__words li')], still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), N = 72;
  const kept = { heads: wordEls.map((li) => li.firstChild.textContent), lines: wordEls.map((li) => li.lastChild.textContent) };
  let W = 0, H = 0, R = 1, k = 1, L = null, mode = 'multiply', P = null, films = [], A = [0, 0, 0, 0, 0], V = [0, 0, 0, 0, 0], on = [true, true, true, true, true], x = 0, goal = clamp((+o.laid || 5) - 1, 0, 4), entered = false, near = true, gone = false, beat = 0, last = 0, fold = null, turn = 0, turned = 0, queue = [], job = null, announced = -1, fonts = false, driven = 'step', stamp = 0;
  const work = document.createElement('canvas'), scratch = document.createElement('canvas');
  for (let i = 0; i < 5; i++) films.push({ ink: document.createElement('canvas'), ready: false, reg: { dx: 0, dy: 0, rot: 0 }, x: 0, y: 0, w: 0, h: 0, pw: 0, ph: 0, out: [], words: null, pose: { cum: new Float32Array(N + 1), sc: new Float32Array(N), yu: new Float32Array(N), sx: 0, cx: 0, th: 0, flat: true } });
  const list = (s, n, fb) => { const a = String(s || '').split(';').map((t) => t.trim()); return Array.from({ length: n }, (_, i) => a[i] || fb[i] || ''); };
  const heads = () => list(o.heads, 5, kept.heads), lines = () => list(o.lines, 5, kept.lines);

  // ---- colours and the room ----
  function palette() {
    const cs = getComputedStyle(root), g = rgbOf(cs.getPropertyValue('--ground')), dark = lum(g) < .25, raw = [1, 2, 3, 4, 5].map((n) => rgbOf(cs.getPropertyValue('--i' + n)));
    const art = raw.map((r) => { if (!dark) return r; const [l, ch, h] = toLch(r); return lchRgb(l < .4 ? .93 : Math.max(l, .72), l < .4 ? 0 : ch, h); });
    P = { ground: g, dark, steel: rgbOf(cs.getPropertyValue('--steel')), art, text: art.map((r) => readable(r, g, dark, 4.6)) }; mode = dark ? 'screen' : 'multiply';
    P.tint = dark ? 'rgb(8,10,9)' : 'rgb(253,254,253)'; P.gcss = css(g);
    for (let i = 0; i < 5; i++) root.style.setProperty('--t' + (i + 1), css(art[i]));
  }
  function layout() {
    const tall = W / H < 1.15, ik = clamp(W / 1440, .5, 1.25); k = tall ? clamp(W / 760, .5, 1.1) : clamp(W / 1440, .62, 1.4);
    const fx = Math.round(clamp(W * .012, 6, 22)), ft = Math.round(clamp(H * .05, 26, 46)), fb = Math.round(clamp(H * .075, 50, 60)), gap = clamp(W * .055, 30, 95), pinY = Math.round(ft * .62);
    const Lin = [4, 19, 26, 43, 49], Rin = [6, 15, 37, 44, 66], Bin = [3, 21, 27, 47, 52], Tin = [0, -2, 1, 0, -1], bandH = tall ? Math.round(clamp(H * .36, 150, 300)) : 0;
    const mw = tall ? 0 : Math.round(clamp(W * .275, 150, 540)), mx = fx + mw, my = tall ? H - fb - bandH : 0, drawB = H - fb;
    L = { tall, ik, fx, ft, fb, pinY, pins: [W / 2 - gap, W / 2 + gap], mx, my, mw, bandH, drawB, slip: o.slip / 100 };
    for (let i = 0; i < 5; i++) {
      const f = films[i], r = rng(900 + i); f.x = fx + Lin[i] * ik; f.y = Math.round(ft * .2) + Tin[i]; f.w = Math.max(50, W - fx - Rin[i] * ik - f.x); f.h = Math.max(50, H - fb - Bin[i] * ik - f.y); f.pw = Math.round(f.w * R); f.ph = Math.round(f.h * R);
      f.rnd = [r(), r(), r(), r(), r(), r(), r(), r()]; outline(f, i);
    }
    regs(); const Dw = tall ? W - 2 * fx - 20 * ik : W - fx - 20 * ik - mx, Dh = (tall ? my : drawB - 30 * ik) - ft, cx = tall ? W / 2 : mx + Dw / 2, cy = ft + Dh / 2 + (tall ? 4 : 0);
    const S = (tall ? Math.min(Dh / 8.4, (W - 2 * fx) / 6.2) : Math.min(Dw / 12.3, Dh / 8.75)) * (o.plan / 100); L.S = S; L.cx = cx; L.cy = cy; L.cam = tall ? [3.3, 3.7] : [4.55, 3.7]; L.Dw = Dw; L.Dh = Dh;
    root.style.setProperty('--ft', ft + 'px'); root.style.setProperty('--fb', fb + 'px'); root.style.setProperty('--tabx', (fx + 8 * ik + 6) + 'px');
    const top0 = tall ? my + 6 + 38 * k : ft + 78 * k, bot0 = drawB - 52 * ik - 14, sl = Math.round((bot0 - top0) / 5); L.slot = sl; L.slotTop = top0; L.wx0 = fx + 64 * ik + 2; L.wx1 = (tall ? W - fx - 70 * ik - 8 : mx - 20 * ik); if (tall) L.wx0 = fx + 52 * ik + 8;
  }
  const regs = () => { const amp = L.slip * 5.5 * L.ik + (L.slip > 0 ? .5 : 0), rot = L.slip * .0035; for (let i = 0; i < 5; i++) { const f = films[i], e = f.rnd; f.reg = { dx: (e[0] - .5) * 2 * amp, dy: (e[1] - .5) * 2 * amp * .8, rot: (e[2] - .5) * 2 * rot }; } };
  /** A film is cut by hand: corners cut off at one place, edges not quite straight. */
  function outline(f, i) {
    const w = f.w, h = f.h, r = rng(300 + i), C = [[0, 0], [w, 0], [w, h], [0, h]], cut = [1, 3, 0, 2, 1][i], ch = [15, 11, 18, 13, 16][i] * L.ik + 3, V = [];
    C.forEach((p, j) => { if (j !== cut) { V.push(p); return; } const pv = C[(j + 3) % 4], nx = C[(j + 1) % 4], u = (a) => { const d = Math.hypot(a[0] - p[0], a[1] - p[1]); return [(a[0] - p[0]) / d * ch, (a[1] - p[1]) / d * ch]; }, a = u(pv), b = u(nx); V.push([p[0] + a[0], p[1] + a[1]], [p[0] + b[0], p[1] + b[1]]); });
    const pts = []; for (let j = 0; j < V.length; j++) { const a = V[j], b = V[(j + 1) % V.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy), nx = dy / l, ny = -dx / l, n = Math.max(2, Math.round(l / 44)); for (let t = 0; t < n; t++) { const s = t / n, e = (r() - .5) * .9; pts.push({ x: a[0] + dx * s + nx * e, y: a[1] + dy * s + ny * e, nx, ny }); } }
    f.out = pts; const rr = rng(400 + i), ik = L.ik;
    f.holes = L.pins.map((px, j) => [px - f.x + (rr() - .5) * 1.2, L.pinY - f.y + (rr() - .5) * 1.2]);
    // the small faults of this film: finger marks, tape, specks, a scratch
    f.mk = { prints: [], tape: null, specks: [], scratch: null, cut };
    if ([0, 2, 4].includes(i)) f.mk.prints.push({ x: w * (i === 2 ? .12 : .8 - i * .02) + rr() * 30, y: h * (i === 4 ? .18 : .74) + rr() * 20, r: rr() * 1.2 - .6, s: .8 + rr() * .5 });
    if (i === 2) f.mk.prints.push({ x: w * .88, y: h * .93, r: 2.5, s: .9 });
    if (i === 1) f.mk.tape = { x: w * .93, y: 8 * ik, w: 74 * ik, h: 22 * ik, r: .35 }; if (i === 3) f.mk.tape = { x: 20 * ik, y: h * .93, w: 66 * ik, h: 20 * ik, r: -.22 };
    for (let s = 0; s < 7; s++) f.mk.specks.push({ x: rr() * w, y: rr() * h, r: .5 + rr() * 1.1 }); f.mk.scratch = i % 2 === 0 ? { x: w * (.25 + rr() * .5), y: h * (.2 + rr() * .5), a: -.5 + rr(), l: 40 + rr() * 60 } : null;
    f.gl = { off: (rr() - .5) * 2 * 26 * ik, amp: 4 + rr() * 6, ph: rr() * 6, fr: .004 + rr() * .004 };
  }

  // ---- drawing a film's print (slices: a few milliseconds a frame) ----
  const fitText = (cx, s, wBox, hBox, o2) => {
    const words = String(s).split(' '), sts = o2.sts || ['normal'];
    for (let size = o2.size; size >= o2.min - .01; size -= Math.max(.5, size * .04)) for (const st of sts) {
      cx.font = o2.w + ' ' + size + 'px "Martian Mono", monospace'; cx.fontStretch = st; const out = []; let cur = '';
      for (let wd of words) { while (cx.measureText(wd).width > wBox && wd.length > 1) { let n = wd.length - 1; while (n > 1 && cx.measureText(wd.slice(0, n)).width > wBox) n--; if (cur) { out.push(cur); cur = ''; } out.push(wd.slice(0, n)); wd = wd.slice(n); } const t = cur ? cur + ' ' + wd : wd; if (cx.measureText(t).width <= wBox) cur = t; else { out.push(cur); cur = wd; } } if (cur) out.push(cur);
      const lh = size * o2.lh; if (out.length <= o2.max && out.length * lh <= hBox) return { lines: out, size, lh, st };
    }
    const size = o2.min, lh = size * o2.lh; cx.font = o2.w + ' ' + size + 'px "Martian Mono", monospace'; cx.fontStretch = sts[sts.length - 1]; const n = Math.max(1, Math.min(o2.max, Math.floor(hBox / lh))), out = []; let cur = '';
    for (const wd of words) { const t = cur ? cur + ' ' + wd : wd; if (cx.measureText(t).width <= wBox) cur = t; else { out.push(cur); cur = wd; } } if (cur) out.push(cur);
    const cut = out.slice(0, n); let lastl = cut[cut.length - 1] || ''; if (out.length > n || cx.measureText(lastl).width > wBox) { while (lastl.length > 1 && cx.measureText(lastl + '...').width > wBox) lastl = lastl.slice(0, -1); cut[cut.length - 1] = lastl + '...'; }
    return { lines: cut, size, lh, st: sts[sts.length - 1] };
  };
  function* renderFilm(i) {
    const f = films[i], w = work, ww = f.pw, hg = f.ph; w.width = ww; w.height = hg; const cx = w.getContext('2d'); cx.setTransform(R, 0, 0, R, 0, 0);
    // the film: its cut outline, a faint tint of the acetate
    cx.beginPath(); f.out.forEach((p, j) => (j ? cx.lineTo(p.x, p.y) : cx.moveTo(p.x, p.y))); cx.closePath(); cx.fillStyle = P.tint; cx.fill(); cx.save(); cx.clip();
    const ink = css(P.art[i]), S = L.S, cam = L.cam;
    const g = { c: cx, R, k, S, ox: L.cx - cam[0] * S - f.x, oy: L.cy - cam[1] * S - f.y, f, L, ink, scr: scratch, vis: null };
    g.vis = { x0: (0 - g.ox) / S, y0: (0 - g.oy) / S, x1: (f.w - g.ox) / S, y1: (f.h - g.oy) / S };
    g.dv = { x0: ((L.tall ? L.fx : L.mx) - f.x - g.ox) / S, x1: (f.w - g.ox) / S, y0: (L.ft - f.y - g.oy) / S, y1: ((L.tall ? L.my : L.drawB) - f.y - g.oy) / S };
    // the plan is clipped at the drawing boundary of the sheet (the margin with the words is outside it)
    cx.save(); cx.beginPath(); if (L.tall) cx.rect(0, L.ft - f.y, f.w, L.my - L.ft); else cx.rect(L.mx - f.x, L.ft - f.y, f.w, f.h); cx.clip(); yield* ART[i](g); cx.restore(); cx.setTransform(R, 0, 0, R, 0, 0); cx.globalCompositeOperation = 'source-over'; yield;
    // the margin: a rule between drawing and words, a rule over each film's words, the words themselves, and the register crosses
    table(g); cx.strokeStyle = cx.fillStyle = ink; cx.lineCap = 'butt'; cx.lineWidth = Math.max(1.4, 2.2 * k);
    if (L.tall) { cx.beginPath(); cx.moveTo(f.x, L.my); cx.lineTo(f.x + f.w, L.my); cx.stroke(); } else { cx.beginPath(); cx.moveTo(L.mx, f.y); cx.lineTo(L.mx, f.y + f.h); cx.stroke(); }
    if (i === 0) sheetMarks(g);
    const hd = heads()[i], ln = lines()[i], tc = css(P.text[i]); cx.fillStyle = tc; cx.strokeStyle = tc;
    const sx0 = L.wx0, sx1 = L.wx1, sw = Math.max(40, sx1 - sx0), sy0 = L.slotTop + i * L.slot, sh = L.slot - 10 * k; cx.lineWidth = Math.max(1, 1.4 * k); cx.beginPath(); cx.moveTo(sx0, sy0); cx.lineTo(sx1, sy0); cx.moveTo(sx0, sy0 - 4 * k); cx.lineTo(sx0, sy0 + 4 * k); cx.moveTo(sx1, sy0 - 4 * k); cx.lineTo(sx1, sy0 + 4 * k); cx.stroke();
    cx.textBaseline = 'alphabetic'; cx.textAlign = 'left'; cx.font = '600 ' + Math.max(7.5, 10.5 * k) + 'px "Martian Mono", monospace'; cx.fontStretch = 'normal'; const cap = (i + 1) + ' / 5'; cx.fillText(cap, sx0, sy0 + 15 * k + 2);
    if (!L.tall) {
      const top = sy0 + 22 * k + 3, hb = fitText(cx, hd, sw, Math.max(20, sh * .5), { size: Math.min(40 * k + 4, sh * .32), min: 11, w: 700, lh: 1.02, max: 2, sts: ['normal', 'semi-condensed', 'condensed'] });
      cx.font = '700 ' + hb.size + 'px "Martian Mono", monospace'; cx.fontStretch = hb.st; hb.lines.forEach((t, j) => cx.fillText(t, sx0, top + hb.size * .84 + j * hb.lh)); const top2 = top + hb.lines.length * hb.lh + 6 * k;
      const lb = fitText(cx, ln, sw, Math.max(14, sy0 + sh - top2), { size: Math.min(14 * k + 1, sh * .11), min: 7.5, w: 400, lh: 1.32, max: 4, sts: ['normal', 'semi-condensed'] }); cx.font = '400 ' + lb.size + 'px "Martian Mono", monospace'; cx.fontStretch = lb.st; lb.lines.forEach((t, j) => cx.fillText(t, sx0, top2 + lb.size * .86 + j * lb.lh));
    } else {
      const cw = Math.round(sw * .4), hb = fitText(cx, hd, cw, sh - 20 * k - 3, { size: Math.min(17 * k + 3, sh * .34), min: 8, w: 700, lh: 1.04, max: 3, sts: ['normal', 'semi-condensed', 'condensed'] }), top = sy0 + 24 * k + 5;
      cx.font = '700 ' + hb.size + 'px "Martian Mono", monospace'; cx.fontStretch = hb.st; hb.lines.forEach((t, j) => cx.fillText(t, sx0, top + hb.size * .84 + j * hb.lh));
      const lb = fitText(cx, ln, sw - cw - 10 * k, sh - 14 * k, { size: Math.min(11 * k + 1, sh * .2), min: 7, w: 400, lh: 1.28, max: 5, sts: ['normal', 'semi-condensed', 'condensed'] }); cx.font = '400 ' + lb.size + 'px "Martian Mono", monospace'; cx.fontStretch = lb.st; lb.lines.forEach((t, j) => cx.fillText(t, sx0 + cw + 10 * k, top + lb.size * .86 + j * lb.lh));
    }
    // register crosses, printed a little beside where they should be
    cx.strokeStyle = ink; cx.fillStyle = ink; const rc = L.tall ? [[f.x + 24 * L.ik + 14, L.ft + 30 * k], [W - L.fx - 90 * L.ik, L.ft + 30 * k], [W - L.fx - 90 * L.ik, L.my - 24 * k]] : [[L.mx + 28 * k, L.ft + 34 * k], [W - L.fx - 92 * L.ik, L.ft + 34 * k], [L.mx + 28 * k, L.drawB - 70 * L.ik], [W - L.fx - 92 * L.ik, L.drawB - 70 * L.ik]];
    cx.lineWidth = Math.max(.9, 1.1 * k); rc.forEach(([px, py], j) => { const e = f.rnd[j % 6] - .5, ex = e * 3 * k, ey = (f.rnd[(j + 2) % 6] - .5) * 3 * k, r0 = 9 * k; cx.beginPath(); cx.arc(px + ex, py + ey, r0, 0, TAU); cx.moveTo(px + ex - r0 * 1.8, py + ey); cx.lineTo(px + ex + r0 * 1.8, py + ey); cx.moveTo(px + ex, py + ey - r0 * 1.8); cx.lineTo(px + ex, py + ey + r0 * 1.8); cx.stroke(); });
    cx.restore();
    // two holes, punched
    cx.setTransform(R, 0, 0, R, 0, 0); cx.globalCompositeOperation = 'destination-out'; cx.fillStyle = '#000'; cx.beginPath(); for (const [hx, hy] of f.holes) { cx.moveTo(hx + 6.6 * L.ik + 1, hy); cx.arc(hx, hy, 6.6 * L.ik + 1, 0, TAU); } cx.fill(); cx.globalCompositeOperation = 'source-over';
    // commit
    const t = f.ink; if (t.width !== ww || t.height !== hg) { t.width = ww; t.height = hg; } const tc2 = t.getContext('2d'); tc2.clearRect(0, 0, ww, hg); tc2.drawImage(w, 0, 0); f.ready = true; f.was = true; yield;
  }
  function pump() { const t0 = performance.now(); while (performance.now() - t0 < 6) { if (!job) { if (!queue.length) return false; const i = queue.shift(); job = { i, it: renderFilm(i), gen: stamp }; } const r = job.it.next(); if (r.done) { job = null; if (!queue.length) return false; } } return true; }
  function redraw() { if (!W || !fonts) return; stamp++; queue = [0, 1, 2, 3, 4]; job = null; wake(); }

  // ---- posing a film: where it is, how it bends ----
  function pose(i) {
    const f = films[i], a = A[i], dir = i % 2 ? -1 : 1, Q = f.pose, p = clamp(a / .8, 0, 1), rem = Math.pow(1 - p, 3), sx = dir * (W * 1.08 + f.w * .05) * rem;
    if (dir > 0 ? f.x + sx >= W : f.x + f.w + sx <= 0) return null;
    const z = a >= 1 ? 0 : Math.pow(1 - sst(.45, 1, a), 1.5), wb = (1 - a) * .3 * sst(.78, .97, a) * dir, bow = z * (1 - z) * 1.2; Q.sx = sx; Q.th = f.reg.rot + wb; Q.flat = z < .0005; Q.z = z;
    if (Q.flat) { for (let j = 0; j <= N; j++) Q.cum[j] = j * f.w / N; Q.sc.fill(1); Q.yu.fill(0); Q.cx = 0; return Q; }
    let cum = 0; for (let j = 0; j < N; j++) { const u = (j + .5) / N, t = dir > 0 ? u : 1 - u, zu = z * (.22 + .78 * Math.pow(t, 1.25)) + bow * Math.sin(PI * u) * .45; Q.cum[j] = cum; Q.sc[j] = 1 + .08 * zu; Q.yu[j] = -H * .028 * zu + dir * z * .035 * (u - .5) * f.w; cum += f.w / N * (1 + .05 * zu); } Q.cum[N] = cum; Q.cx = -(cum - f.w) / 2; return Q;
  }
  const mapper = (i) => { const f = films[i], Q = f.pose, ox = f.x + f.reg.dx + Q.sx + Q.cx, oy = f.y + f.reg.dy, cs = Math.cos(Q.th), sn = Math.sin(Q.th), px = W / 2, py = L.pinY; return (xx, yy) => { const u = clamp(xx / f.w, 0, .99999) * N, j = u | 0, t = u - j, X = ox + mix(Q.cum[j], Q.cum[j + 1], t), Y = py + (oy + yy - py) * Q.sc[j] + Q.yu[j], dx = X - px, dy = Y - py; return [px + dx * cs - dy * sn, py + dx * sn + dy * cs]; }; };
  function drawFilm(i) {
    const f = films[i]; if (!f.ready || A[i] < .003) return; const Q = pose(i); if (!Q) return; const px = W / 2, py = L.pinY, ox = f.x + f.reg.dx, oy = f.y + f.reg.dy, F = fold && fold.i === i && Q.flat && fold.f > .004 ? fold : null;
    c.save(); c.globalCompositeOperation = mode; c.translate(px, py); c.rotate(Q.th); c.translate(-px, -py);
    if (Q.flat) {
      c.translate(ox, oy); if (!F) c.drawImage(f.ink, 0, 0, f.pw, f.ph, 0, 0, f.w, f.h);
      else {
        const C = F.c, tx = C[0] + (F.tx - C[0]) * F.f, ty = C[1] + (F.ty - C[1]) * F.f, d = Math.hypot(tx - C[0], ty - C[1]) || 1, nx = (tx - C[0]) / d, ny = (ty - C[1]) / d, mx = (C[0] + tx) / 2, my = (C[1] + ty) / 2, tgx = -ny, tgy = nx, big = f.w + f.h, side = (s) => { c.beginPath(); c.moveTo(mx + tgx * big, my + tgy * big); c.lineTo(mx - tgx * big, my - tgy * big); c.lineTo(mx - tgx * big + nx * big * s, my - tgy * big + ny * big * s); c.lineTo(mx + tgx * big + nx * big * s, my + tgy * big + ny * big * s); c.closePath(); };
        c.save(); side(-1); c.clip(); c.drawImage(f.ink, 0, 0, f.pw, f.ph, 0, 0, f.w, f.h); c.restore();
        c.save(); side(1); c.clip(); const mn = mx * nx + my * ny; c.transform(1 - 2 * nx * nx, -2 * nx * ny, -2 * nx * ny, 1 - 2 * ny * ny, 2 * mn * nx, 2 * mn * ny); c.drawImage(f.ink, 0, 0, f.pw, f.ph, 0, 0, f.w, f.h); c.restore();
      }
    } else {
      for (let j = 0; j < N; j++) { const sx = Math.round(j * f.pw / N), sw = Math.round((j + 1) * f.pw / N) - sx, dx0 = Math.round((ox + Q.sx + Q.cx + Q.cum[j]) * R) / R, dx1 = Math.round((ox + Q.sx + Q.cx + Q.cum[j + 1]) * R) / R, sc = Q.sc[j], dy = py + (oy - py) * sc + Q.yu[j]; if (sw > 0 && dx1 > dx0) c.drawImage(f.ink, sx, 0, sw, f.ph, dx0, dy, dx1 - dx0, f.h * sc); }
    }
    c.restore(); c.globalCompositeOperation = 'source-over'; overlay(i, Q, F);
  }
  /** What lies on the film and is not printed: the cut edge, the holes, the lamp in long bands, finger marks, tape, specks, a scratch. */
  function overlay(i, Q, F) {
    const f = films[i], m = mapper(i), dark = P.dark, a = A[i], zlift = Q.z;
    const outline = () => { c.beginPath(); f.out.forEach((p, j) => { const [X, Y] = m(p.x, p.y); j ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); };
    // the cut edge: a dark line and a bright one just outside it
    outline(); c.lineWidth = 1.1; c.strokeStyle = dark ? 'rgba(235,245,240,.55)' : 'rgba(20,30,35,.32)'; c.stroke(); c.beginPath(); f.out.forEach((p, j) => { const [X, Y] = m(p.x + p.nx * 1.6, p.y + p.ny * 1.6); j ? c.lineTo(X, Y) : c.moveTo(X, Y); }); c.closePath(); c.lineWidth = 1.5; c.strokeStyle = dark ? 'rgba(20,30,35,.45)' : 'rgba(255,255,255,.95)'; c.stroke();
    // holes: a ring and a bright edge
    f.holes.forEach(([hx, hy]) => { const [X, Y] = m(hx, hy), r = 6.6 * L.ik; c.beginPath(); c.arc(X, Y, r + 1, 0, TAU); c.lineWidth = 1.1; c.strokeStyle = dark ? 'rgba(235,245,240,.55)' : 'rgba(15,22,26,.5)'; c.stroke(); c.beginPath(); c.arc(X, Y, r + 2.3, 0, TAU); c.lineWidth = 1.2; c.strokeStyle = dark ? 'rgba(20,30,35,.5)' : 'rgba(255,255,255,.9)'; c.stroke(); });
    c.save(); outline(); c.clip();
    // the lamp: long thin bands, a little different on every film because no film is flat
    const lamp = o.lamp / 100, gl = f.gl, slope = -.13, white = dark ? 'rgba(255,255,255,.1)' : 'rgba(255,255,255,.24)';
    const band = (y0, th, alpha, sl) => { c.beginPath(); const pts = [], n = 18; for (let j = 0; j <= n; j++) { const X = f.x + f.reg.dx + j / n * f.w, yc = y0 + (X - W / 2) * sl + Math.sin(X * gl.fr + gl.ph) * gl.amp + zlift * 60 * Math.sin(j / n * PI); pts.push([X, yc]); } c.moveTo(pts[0][0], pts[0][1] - th / 2); for (const p of pts) c.lineTo(p[0], p[1] - th / 2); for (let j = pts.length - 1; j >= 0; j--) c.lineTo(pts[j][0], pts[j][1] + th / 2); c.closePath(); c.fillStyle = alpha; c.fill(); };
    const base = L.ft + (H - L.ft - L.fb) * (.14 + .72 * lamp) + gl.off; band(base, 9 * L.ik + 2, white, slope); band(base + 40 * L.ik, 3 * L.ik + .8, white, slope); if (i % 2 === 0) band(base - 90 * L.ik, 2.4 * L.ik + .8, dark ? 'rgba(255,255,255,.08)' : 'rgba(255,255,255,.18)', slope * .8);
    // finger marks: broken rings of a greasy print
    for (const p of f.mk.prints) { const [X, Y] = m(p.x, p.y); c.save(); c.translate(X, Y); c.rotate(p.r); c.lineWidth = 1; c.strokeStyle = dark ? 'rgba(235,245,240,.28)' : 'rgba(25,35,40,.2)'; for (let j = 0; j < 7; j++) { const rx = (3 + j * 2.7) * p.s * L.ik, ry = (4.5 + j * 3.7) * p.s * L.ik, a0 = hh(i + j, p.r) * 6, len = 3.2 + hh(j, i + 3) * 2.2; c.beginPath(); c.ellipse(0, 0, rx, ry, 0, a0, a0 + len); c.stroke(); } c.restore(); }
    if (f.mk.scratch) { const s = f.mk.scratch, [X, Y] = m(s.x, s.y); c.beginPath(); c.moveTo(X, Y); c.lineTo(X + Math.cos(s.a) * s.l, Y + Math.sin(s.a) * s.l); c.lineWidth = .8; c.strokeStyle = dark ? 'rgba(20,30,35,.5)' : 'rgba(255,255,255,.9)'; c.stroke(); }
    for (const s of f.mk.specks) { const [X, Y] = m(s.x, s.y); c.beginPath(); c.arc(X, Y, s.r, 0, TAU); c.fillStyle = dark ? 'rgba(235,245,240,.55)' : 'rgba(25,30,30,.45)'; c.fill(); }
    // the crease of a lifted corner: a bright band along the fold
    if (F) { const C = F.c, tx = C[0] + (F.tx - C[0]) * F.f, ty = C[1] + (F.ty - C[1]) * F.f, d = Math.hypot(tx - C[0], ty - C[1]) || 1, nx = (tx - C[0]) / d, ny = (ty - C[1]) / d, mx = (C[0] + tx) / 2, my = (C[1] + ty) / 2, big = f.w + f.h, A0 = m(mx - ny * big, my + nx * big), B0 = m(mx + ny * big, my - nx * big); c.lineCap = 'butt'; c.beginPath(); c.moveTo(A0[0], A0[1]); c.lineTo(B0[0], B0[1]); c.lineWidth = 7; c.strokeStyle = dark ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.85)'; c.stroke(); c.lineWidth = 1; const sh = 5, ox = nx * sh, oy = ny * sh; c.beginPath(); c.moveTo(A0[0] - ox, A0[1] - oy); c.lineTo(B0[0] - ox, B0[1] - oy); c.strokeStyle = dark ? 'rgba(235,245,240,.4)' : 'rgba(20,30,35,.3)'; c.stroke(); }
    c.restore();
    if (f.mk.tape) { const t = f.mk.tape, [X, Y] = m(t.x, t.y); c.save(); c.translate(X, Y); c.rotate(t.r + Q.th); const w = t.w, h = t.h, z = 2.2; c.beginPath(); c.moveTo(-w / 2, -h / 2); for (let j = 0; j < 6; j++) c.lineTo(-w / 2 + (j % 2 ? z : -z * .4), -h / 2 + (j + .5) * h / 6); c.lineTo(-w / 2, h / 2); c.lineTo(w / 2, h / 2); for (let j = 5; j >= 0; j--) c.lineTo(w / 2 + (j % 2 ? -z * .5 : z), -h / 2 + (j + .5) * h / 6); c.lineTo(w / 2, -h / 2); c.closePath(); c.fillStyle = dark ? 'rgba(200,190,120,.38)' : 'rgba(226,214,128,.7)'; c.fill(); c.lineWidth = 1; c.strokeStyle = dark ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.9)'; c.beginPath(); c.moveTo(-w / 2 + 3, -h / 2 + 1); c.lineTo(w / 2 - 3, -h / 2 + 1); c.stroke(); c.strokeStyle = 'rgba(90,80,20,.3)'; c.beginPath(); c.moveTo(-w / 2 + 3, h / 2 - .5); c.lineTo(w / 2 - 3, h / 2 - .5); c.stroke(); c.restore(); }
  }
  function frame() {
    if (!W || !P) return; c.setTransform(R, 0, 0, R, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; const { fx, ft, fb, pinY } = L, steel = css(P.steel), tb = H - fb;
    c.fillStyle = steel; c.fillRect(0, 0, W, H); c.fillStyle = P.gcss; c.fillRect(fx, ft, W - 2 * fx, tb - ft);
    // the table: a few specks and one hair on the glass
    for (let j = 0; j < 9; j++) { c.beginPath(); c.arc(fx + hh(j, 1) * (W - 2 * fx), ft + hh(j, 2) * (tb - ft), .5 + hh(j, 3) * .9, 0, TAU); c.fillStyle = P.dark ? 'rgba(235,245,240,.4)' : 'rgba(30,35,35,.3)'; c.fill(); } c.beginPath(); c.moveTo(W * .61, tb - 2); c.bezierCurveTo(W * .63, tb - 30, W * .66, tb - 12, W * .7, tb - 40); c.lineWidth = .8; c.strokeStyle = P.dark ? 'rgba(235,245,240,.3)' : 'rgba(30,35,35,.3)'; c.stroke();
    // the registration bar and the screws lie under the films
    c.fillStyle = '#2f373d'; c.fillRect(L.pins[0] - 40 * L.ik - 14, pinY - 13 * L.ik, L.pins[1] - L.pins[0] + 80 * L.ik + 28, 26 * L.ik); c.fillStyle = '#4a555d'; c.fillRect(L.pins[0] - 40 * L.ik - 14, pinY - 13 * L.ik, L.pins[1] - L.pins[0] + 80 * L.ik + 28, 1.2);
    for (const [sx, sy] of [[L.pins[0] - 40 * L.ik, pinY], [L.pins[1] + 40 * L.ik, pinY], [fx + 12, ft * .5], [W - fx - 12, ft * .5], [fx + 14, H - fb * .5], [W - fx - 14, H - fb * .5]]) { c.beginPath(); c.arc(sx, sy, 4.4, 0, TAU); c.fillStyle = '#3a444b'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = '#141719'; c.beginPath(); const a = hh(sx, sy) * 3; c.moveTo(sx - Math.cos(a) * 3.4, sy - Math.sin(a) * 3.4); c.lineTo(sx + Math.cos(a) * 3.4, sy + Math.sin(a) * 3.4); c.stroke(); c.beginPath(); c.arc(sx, sy, 4.4, PI * 1.05, PI * 1.55); c.strokeStyle = '#6a767f'; c.stroke(); }
    for (let i = 0; i < 5; i++) drawFilm(i);
    for (const px of L.pins) { const r = 4.7 * L.ik + .8; c.beginPath(); c.arc(px + 1.8, pinY + 2, r, 0, TAU); c.fillStyle = 'rgba(8,10,11,.7)'; c.fill(); c.beginPath(); c.arc(px, pinY, r, 0, TAU); c.fillStyle = '#b6c0c6'; c.fill(); c.beginPath(); c.arc(px, pinY, r, PI * .9, PI * 1.6); c.lineWidth = 1.4; c.strokeStyle = '#ffffff'; c.stroke(); c.beginPath(); c.arc(px, pinY, r, PI * 1.9, PI * .5); c.lineWidth = 1.6; c.strokeStyle = '#59646c'; c.stroke(); c.beginPath(); c.arc(px, pinY, r * .45, 0, TAU); c.fillStyle = '#8a959c'; c.fill(); }
        // inner edge of the frame
    c.lineWidth = 1; c.strokeStyle = '#0d0f11'; c.strokeRect(fx - .5, ft - .5, W - 2 * fx + 1, tb - ft + 1); c.beginPath(); c.moveTo(0, .5); c.lineTo(W, .5); c.strokeStyle = '#3f4950'; c.stroke();
  }
  function handles() {
    const ik = L.ik; for (let i = 0; i < 5; i++) for (let s = 0; s < 2; s++) {
      const g = grabs[i * 2 + s], f = films[i], live = f.ready && A[i] > .98 && on[i] && T(i) > .98; g.toggleAttribute('data-on', live); if (!live) continue;
      const bx = (s ? f.x : f.x + f.w) + f.reg.dx, by = f.y + f.h + f.reg.dy, sz = Math.round(44 * Math.max(1, ik)); g.style.width = g.style.height = sz + 'px'; g.style.transform = 'translate(' + Math.round(s ? bx : bx - sz) + 'px,' + Math.round(by - sz) + 'px)';
    }
  }

  // ---- the story: one number, how many films are laid ----
  const T = (i) => (!films[i].was || !on[i] ? 0 : i === 0 ? (entered ? 1 : 0) : clamp(x - (i - 1), 0, 1) * (entered ? 1 : 0));
  const step = () => { let n = 0; for (let i = 0; i < 5; i++) if (on[i] && T(i) > .5) n = i + 1; return n; };
  function announce() { const n = step(); if (n === announced) return; announced = n; const hs = heads(); bar.setAttribute('aria-valuenow', String(Math.max(1, n))); bar.setAttribute('aria-valuetext', (n ? n + ' of 5, ' + hs[n - 1] : 'none laid')); say.textContent = n ? 'Film ' + n + ' of 5: ' + hs[n - 1] : 'No film laid'; }
  function flags() { tabs.forEach((t, i) => { const hs = heads(); t.setAttribute('aria-pressed', String(on[i])); t.setAttribute('aria-label', 'Film ' + (i + 1) + ', ' + hs[i] + (on[i] ? ', on' : ', off')); }); }
  function tell(why) { root.dispatchEvent(new CustomEvent('mt-clear-sheets', { bubbles: true, detail: { why, step: step(), heading: heads()[Math.max(0, step() - 1)], films: on.slice() } })); }
  function go(n, own = true) { driven = 'step'; const was = Math.round(goal); goal = clamp(Math.round(n), 0, 4); o.laid = goal + 1; if (own && goal !== was) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { laid: goal + 1 }, own: true } })); tell('step'); wake(); }
  function flip(i) { driven = driven; on[i] = !on[i]; flags(); if (fold && fold.i === i) fold = null; tell('film'); wake(); }
  const pages = () => { const p = document.scrollingElement; return !!p && p.scrollHeight > p.clientHeight + 2; };
  const rest = (v) => { const i = Math.floor(v), f = v - i; return i + ease(clamp((f - .2) / .6, 0, 1)); }; // the page's scroll rests a while at every film
  const scrolled = () => { if (!W || !pages() || fold) return; const p = document.scrollingElement, r = root.getBoundingClientRect(), y = p.scrollTop, left = p.scrollHeight - p.clientHeight - y, from = Math.min(innerHeight - r.height * .7, r.top + y), to = Math.min(from - 240, Math.max(-r.height * .45, r.top - left)); driven = 'scroll'; x = rest(clamp((from - r.top) / (from - to), 0, 1) * 4); goal = Math.round(x); o.laid = goal + 1; wake(); };
  function tick(ms) {
    beat = 0; const dt = Math.min(.033, Math.max(0, ms - last) / 1000 || .016); last = ms; let busy = false;
    if (queue.length || job) busy = pump() || busy;
    if (still.matches) snap(); else {
      if (driven === 'step') { const d = goal - x; if (Math.abs(d) > .001) { x += clamp(d, -dt * 3.2, dt * 3.2) * (Math.abs(d) < .6 ? Math.max(.25, Math.abs(d) / .6) : 1); busy = true; } else x = goal; }
      for (let i = 0; i < 5; i++) { const tg = T(i), kk = 115, cz = 2 * .8 * Math.sqrt(kk); V[i] += (kk * (tg - A[i]) - cz * V[i]) * dt; A[i] += V[i] * dt; if (Math.abs(tg - A[i]) < .0007 && Math.abs(V[i]) < .004) { A[i] = tg; V[i] = 0; } else busy = true; }
    }
    if (fold) { if (fold.held) { } else { fold.v += (-fold.f * 150 - fold.v * 15) * dt; fold.f += fold.v * dt; if (fold.f <= 0) { fold.f = 0; fold.v *= -.25; if (Math.abs(fold.v) < .05) fold = null; } busy = true; } }
    frame(); announce(); handles(); if (busy && near && !gone) beat = requestAnimationFrame(tick);
  }
  function snap() { if (driven === 'step') x = goal; for (let i = 0; i < 5; i++) { A[i] = T(i); V[i] = 0; } if (fold && !fold.held) fold = null; }
  function wake() { if (!W) return; if (still.matches && !queue.length && !job) { snap(); frame(); announce(); handles(); return; } if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } }

  // ---- the hand: pull a film back at its lower corner ----
  const on2 = (el, kd, f) => el.addEventListener(kd, f, { signal: stop.signal });
  const where = (e) => { const b = root.getBoundingClientRect(), s = b.width / W || 1; return [(e.clientX - b.left) / s, (e.clientY - b.top) / s]; };
  grabs.forEach((gEl, gi) => {
    const i = gi >> 1, side = gi & 1;
    on2(gEl, 'pointerdown', (e) => { if (e.button || !gEl.hasAttribute('data-on')) return; gEl.setPointerCapture(e.pointerId); gEl.toggleAttribute('data-held', true); const f = films[i], p = where(e); fold = { i, side, c: [side ? 0 : f.w, f.h], tx: side ? 0 : f.w, ty: f.h, f: 0, v: 0, held: true, from: p }; wake(); });
    on2(gEl, 'pointermove', (e) => { if (!fold || fold.i !== i || !fold.held) return; const f = films[i], p = where(e), dx = p[0] - fold.from[0], dy = p[1] - fold.from[1], C = fold.c, lim = Math.min(f.w, f.h) * .62; let tx = C[0] + dx, ty = C[1] + dy; const d = Math.hypot(tx - C[0], ty - C[1]); if (d > lim) { tx = C[0] + (tx - C[0]) / d * lim; ty = C[1] + (ty - C[1]) / d * lim; } fold.tx = tx; fold.ty = ty; fold.f = d < 3 ? 0 : 1; wake(); frame(); });
    for (const kd of ['pointerup', 'pointercancel']) on2(gEl, kd, () => { gEl.toggleAttribute('data-held', false); if (!fold || fold.i !== i) return; fold.held = false; fold.v = 0; if (still.matches) { fold = null; frame(); } else wake(); });
  });
  tabs.forEach((t, i) => on2(t, 'click', () => flip(i)));
  on2(root, 'keydown', (e) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (/^[1-5]$/.test(e.key)) { flip(+e.key - 1); e.preventDefault(); } });
  on2(bar, 'keydown', (e) => { const n = Math.round(goal), d = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1 }[e.key]; if (d) go(n + d); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(4); else return; e.preventDefault(); });
  on2(root, 'wheel', (e) => { if (pages() || e.ctrlKey) return; const t = performance.now(); if (t - turned > 220) turn = 0; turned = t; turn += e.deltaY; if (Math.abs(turn) > 60 && Math.abs(goal - x) < .5) { go(Math.round(goal) + Math.sign(turn)); turn = 0; } }, { passive: true });
  addEventListener('scroll', scrolled, { passive: true, signal: stop.signal });

  // ---- size, visibility, changes of palette ----
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; R = Math.min(2, devicePixelRatio || 1, Math.sqrt(2.6e6 / (w * h))); cv.width = Math.round(W * R); cv.height = Math.round(H * R); palette(); layout(); flags(); if (!fonts) return; for (const f of films) f.ready = false; redraw(); frame(); }),
    eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { if (e.intersectionRatio > .12 && !entered) { entered = true; } wake(); } else { cancelAnimationFrame(beat); beat = 0; } }, { threshold: [0, .12] }),
    look = new MutationObserver(() => { if (W) { palette(); redraw(); frame(); } });
  Promise.all([document.fonts.load('700 20px "Martian Mono"'), document.fonts.load('400 20px "Martian Mono"'), document.fonts.load('600 20px "Martian Mono"')]).then(() => { if (gone) return; fonts = true; size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); if (W) { layout(); redraw(); } if (pages()) scrolled(); });
  flags(); announce(); if (still.matches) entered = true;
  return {
    update(v) { const was = { laid: o.laid, heads: o.heads, lines: o.lines, plan: o.plan, slip: o.slip }; o = { ...o, ...v }; if (!W) return; palette(); layout(); flags(); if (o.laid !== was.laid) goal = clamp(Math.round(+o.laid - 1), 0, 4); if (fonts) redraw(); announce(); wake(); frame(); },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); look.disconnect(); cv.width = 0; work.width = 0; scratch.width = 0; for (const f of films) f.ink.width = 0; tabs.forEach((t) => t.setAttribute('aria-pressed', 'true')); for (const p of ['--ft', '--fb', '--tabx', '--t1', '--t2', '--t3', '--t4', '--t5']) root.style.removeProperty(p); grabs.forEach((g) => { g.removeAttribute('data-on'); g.removeAttribute('style'); }); say.textContent = ''; if (!root.getAttribute('style')) root.removeAttribute('style'); },
    replay() { entered = true; driven = 'step'; for (let i = 0; i < 5; i++) { A[i] = 0; V[i] = 0; } x = 0; fold = null; wake(); },
  };
}
