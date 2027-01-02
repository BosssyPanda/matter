// Seven sheets of paper, drawn again only while something moves. Every sheet is cut or torn once, in a box of 1600 by 900, and lies over the one behind it.
const TAU = Math.PI * 2, GREY = [185, 180, 168], TAPE = [222, 206, 158], Z = [0, .1, .24, .45, .58, .72, 1], LOOK = .3;
/** Which paper each sheet is cut from at each time of day. A, B, C, D are the four cards of the settings, E is the one grey card. */
const DAY = {
  Evening: { sun: 'B', crane: 'D', hull: 'C', deck: 'D', band: 'D', stripe: 'B', flag: 'C', back: 'E', tug: 'D', cabin: 'B', funnel: 'B', front: 'B', lit: '' },
  Morning: { sun: 'C', crane: 'D', hull: 'B', deck: 'D', band: 'D', stripe: 'C', flag: 'D', back: 'C', tug: 'D', cabin: 'E', funnel: 'C', front: 'D', lit: '' },
  Noon: { sun: 'B', crane: 'E', hull: 'D', deck: 'C', band: 'B', stripe: 'C', flag: 'B', back: 'C', tug: 'B', cabin: 'C', funnel: 'D', front: 'D', lit: '' },
  Night: { sun: 'C', crane: 'B', hull: 'D', deck: 'D', band: 'C', stripe: 'B', flag: 'B', back: 'E', tug: 'D', cabin: 'B', funnel: 'C', front: 'B', lit: 'C' },
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = (a) => 'rgb(' + a.map((v) => Math.round(clamp(v, 0, 255))).join(',') + ')', lum = (a) => (.2126 * a[0] + .7152 * a[1] + .0722 * a[2]) / 255, ease = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rng = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** Scissors: every corner a little off. A corner flagged 'o' is one where the blade ran on past the turn and left a slit. */
function cut(pts, seed, j = 2.2) {
  const r = rng(seed), P = pts.map((p) => [p[0] + (r() - .5) * 2 * j, p[1] + (r() - .5) * 2 * j, p[2]]), out = [];
  P.forEach((p, i) => {
    out.push([p[0], p[1]]);
    const nx = P[(i + 1) % P.length], ex = nx[0] - p[0], ey = nx[1] - p[1], el = Math.hypot(ex, ey);
    if (el > 150 && el < 3000) for (let q = 1, m = Math.floor(el / 170); q <= m; q++) { const t = q / (m + 1) + (r() - .5) * .08, w = (r() - .5) * 2.6; out.push([p[0] + ex * t - ey / el * w, p[1] + ey * t + ex / el * w]); }
    if (p[2] !== 'o') return;
    const a = P[(i + P.length - 1) % P.length], n = P[(i + 1) % P.length]; let dx = p[0] - a[0], dy = p[1] - a[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; let sx = -dy, sy = dx; if (sx * (n[0] - p[0]) + sy * (n[1] - p[1]) < 0) { sx = -sx; sy = -sy; }
    const run = 15 + r() * 6, w = 2.4; out.push([p[0] + dx * run, p[1] + dy * run], [p[0] + dx * run + sx * w, p[1] + dy * run + sy * w], [p[0] + sx * w, p[1] + sy * w]);
  });
  return out;
}
/** A circle cut with scissors: a few long straight cuts, not quite the same length, not quite the same distance from the middle. */
function disc(cx, cy, r, n, seed) {
  const q = rng(seed), w = Array.from({ length: n }, () => .72 + q() * .56), sum = w.reduce((a, b) => a + b, 0); let a = q() * TAU; const pts = [];
  for (let i = 0; i < n; i++) { const rr = r * (1 + (q() - .5) * .045); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); a += w[i] / sum * TAU; }
  return pts;
}
const arc = (cx, cy, r, a0, a1, n, seed) => { const q = rng(seed); return Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n + (i && i < n ? (q() - .5) * .05 : 0), rr = r * (1 + (q() - .5) * .03); return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; }); };
const mk = (rings) => { const p = new Path2D(); for (const r of rings) { r.forEach((q, i) => (i ? p.lineTo(q[0], q[1]) : p.moveTo(q[0], q[1]))); p.closePath(); } return p; };
const bounds = (rings) => { let a = 1e9, b = 1e9, c2 = -1e9, d = -1e9; for (const r of rings) for (const q of r) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c2 = Math.max(c2, q[0]); d = Math.max(d, q[1]); } return [a, b, c2, d]; };
const piece = (role, rings, more) => ({ role, path: mk(rings), box: bounds(rings), ...more });
const holeTri = (a, b, c2, f, r) => { const cx = (a[0] + b[0] + c2[0]) / 3, cy = (a[1] + b[1] + c2[1]) / 3, j = () => (r() - .5) * 2.4; return [a, b, c2].map((p) => [cx + (p[0] - cx) * f + j(), cy + (p[1] - cy) * f + j()]); };
/** Paper torn by hand along a line that was ruled in pencil: the tear wanders, the inner paper shows as a pale fibrous edge. */
function strip(role, base, slope, amp, seed) {
  const r = rng(seed), ph = [r() * 6, r() * 6, r() * 6], top = [], inner = [], hairs = new Path2D(); let x = -3600, w = 5, walk = 0;
  const T = (v) => base + slope * v + amp * (Math.sin(v / 230 + ph[0]) * .6 + Math.sin(v / 67 + ph[1]) * .3 + Math.sin(v / 23 + ph[2]) * .1);
  while (x < 3800) { walk = walk * .9 + (r() - .5) * 3; const y = T(x) + walk + (r() < .06 ? (r() - .5) * 9 : 0); w = clamp(w + (r() - .5) * 3.2, 2.5, 9); top.push([x, y]); inner.push([x, y + w]); if (r() < .3) { const a = (r() - .5) * 2.6, l = 1.5 + r() * 4.5; hairs.moveTo(x, y + 1); hairs.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); } x += 7 + r() * 17; }
  const ends = (pts) => [[-6000, pts[0][1]], ...pts, [8000, pts[pts.length - 1][1]], [8000, 2200], [-6000, 2200]], o1 = ends(top), o2 = ends(inner);
  return { role, torn: true, path: mk([o1]), body: mk([o2]), hairs, box: [-6000, base - amp - 30, 8000, 2200] };
}

/** All the sheets of one time of day, from the back to the front. Built once, then only moved. */
function scene(time) {
  const D = DAY[time], sh = [], P = (name, list, more) => sh.push({ name, pieces: list, ...more });
  // 1 the sky: a sheet larger than any frame
  P('sky', [piece('A', [[[-6000, -4000], [8000, -4000], [8000, 3000], [-6000, 3000]]])]);
  // 2 the sun: one big round sheet, or at night a moon with a bite taken out of it; one strip of masking tape holds it
  let sun, rim, rr;
  if (time === 'Night') {
    const a = [1010, 215, 150], b = [1084, 172, 128], d = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.atan2(b[1] - a[1], b[0] - a[0]), al = Math.acos((d * d + a[2] * a[2] - b[2] * b[2]) / (2 * d * a[2])), P1 = [a[0] + a[2] * Math.cos(f + al), a[1] + a[2] * Math.sin(f + al)], Q1 = [a[0] + a[2] * Math.cos(f - al), a[1] + a[2] * Math.sin(f - al)];
    const outer = arc(a[0], a[1], a[2], f + al, f - al + TAU, 11, 31), ta = Math.atan2(Q1[1] - b[1], Q1[0] - b[0]); let tb = Math.atan2(P1[1] - b[1], P1[0] - b[0]); while (tb < ta) tb += TAU; let sw = tb - ta; if (sw > Math.PI) sw -= TAU;
    const inner = arc(b[0], b[1], b[2], ta, ta + sw, 7, 32); sun = [cut([...outer, ...inner.slice(1, -1)], 33, 1.2)]; rim = [a[0], a[1], a[2]]; rr = a[2];
  } else { const S = { Evening: [1005, 350, 300], Morning: [950, 310, 205], Noon: [1070, 150, 125] }[time]; sun = [cut(disc(S[0], S[1], S[2], 16, 41 + time.length), 42, 1.4)]; rim = S; rr = S[2]; }
  const ang = 4.6, tl = Math.min(170, rr * .8), tw = tl * .26, tc = [rim[0] + Math.cos(ang) * rr * .97, rim[1] + Math.sin(ang) * rr * .97], ta2 = -.62, cs = Math.cos(ta2), sn = Math.sin(ta2), tr = rng(5);
  const e1 = [[-tl / 2, -tw / 2], [-tl / 2 + 5, -tw / 4], [-tl / 2, 0], [-tl / 2 + 6, tw / 4], [-tl / 2, tw / 2], [tl / 2, tw / 2 + 2], [tl / 2 - 6, tw / 4], [tl / 2 + 1, 0], [tl / 2 - 5, -tw / 4], [tl / 2, -tw / 2 - 1]].map((p) => [tc[0] + p[0] * cs - p[1] * sn, tc[1] + p[0] * sn + p[1] * cs]);
  P('sun', [piece(D.sun, sun), { role: 'tape', path: mk([e1]), box: bounds([e1]), tape: true, ang: ta2, len: tl, wid: tw, at: tc }]);
  // 3 the crane: a lattice mast that runs out of the frame, a jib, a counter-jib and two thin pendants; the hook is cut and moved separately
  const r1 = rng(11), mh = []; for (let i = 0, y = -1000; y < 800; y += 88, i++) { const a = [1205, y], b = [1259, y], c2 = [1205, y + 88], d = [1259, y + 88]; for (const t of (i % 2 ? [[a, b, d], [a, c2, d]] : [[a, b, c2], [b, c2, d]])) mh.push(holeTri(t[0], t[1], t[2], .76, r1)); }
  const yT = (x) => 86 + (1284 - x) * .0536, yB = (x) => 174 - (1284 - x) * .0357, jh = []; for (let i = 0; i < 6; i++) { const x0 = 1184 - i * 92, x1 = x0 - 92, t0 = [x0, yT(x0)], t1 = [x1, yT(x1)], b0 = [x0, yB(x0)], b1 = [x1, yB(x1)]; jh.push(holeTri(t0, t1, b0, .74, r1), holeTri(t1, b1, b0, .74, r1)); }
  const ch = []; for (let i = 0; i < 4; i++) { const x0 = 1290 + i * 62, x1 = x0 + 62, y0 = (x) => 93 + (x - 1190) * .043, y1 = (x) => 160 - (x - 1190) * .004; ch.push(holeTri([x0, y0(x0)], [x1, y0(x1)], [x0, y1(x0)], .7, r1), holeTri([x1, y0(x1)], [x1, y1(x1)], [x0, y1(x0)], .7, r1)); }
  P('crane', [
    piece(D.crane, [cut([[1192, -1500], [1272, -1500], [1274, 1050], [1190, 1050]], 51, 1.6), ...mh]),
    piece(D.crane, [cut([[1284, 86], [612, 122], [606, 150], [1284, 174]], 52, 1.4), ...jh]),
    piece(D.crane, [cut([[1190, 92], [1566, 108], [1562, 158], [1190, 160]], 53, 1.4), ...ch]),
    piece(D.crane, [cut([[1498, 150], [1590, 148], [1592, 236], [1500, 238]], 54, 2)]),
    piece(D.crane, [cut([[1132, 170], [1206, 170], [1206, 246], [1132, 248]], 55, 1.6), cut([[1144, 184], [1170, 184], [1170, 214], [1144, 214]], 56, 1)]),
    piece(D.crane, [cut([[1226, -300], [1240, -300], [624, 138], [612, 132]], 57, .8)]),
    piece(D.crane, [cut([[1226, -300], [1240, -300], [1572, 116], [1560, 110]], 58, .8)]),
    piece(D.crane, [cut([[666, 146], [716, 146], [716, 172], [666, 172]], 59, 1.2)]),
  ], { role: D.crane });
  // 4 the bow of the ship, glued on with a black band, a red stripe, a flag, a deckhouse with cut windows and the pencil line that was never cut off
  const ph = [], lit = [], pr = rng(71); for (let i = 0; i < 7; i++) { if (i === 3) continue; const cx = 1080 + 104 * i, cy = 468 + i * 2.6, rad = 21 + pr() * 5; ph.push(cut(disc(cx, cy, rad, 9, 80 + i), 90 + i, .5)); lit.push(disc(cx, cy, rad + 8, 8, 100 + i)); }
  ph.push(cut(disc(930, 500, 26, 10, 120), 121, .5)); lit.push(disc(930, 500, 34, 8, 122));
  const win = [[[1438, 214], [1492, 213], [1493, 238], [1439, 240]], [[1512, 214], [1560, 212], [1561, 237], [1513, 238]], [[1582, 213], [1640, 212], [1641, 238], [1583, 239]], [[1352, 290], [1376, 289], [1377, 340], [1353, 341]]];
  const pencil = new Path2D(); const pl = (pts) => pts.forEach((q, i) => (i ? pencil.lineTo(q[0], q[1]) : pencil.moveTo(q[0], q[1])));
  pl([[1040, 337], [812, 333], [811, 353], [835, 408], [867, 488], [897, 566], [924, 642], [946, 720], [966, 786]]); pl([[852, 452], [882, 530], [906, 600]].map((q) => [q[0] + 3, q[1]]));
  const cr = rng(8); const ring = []; for (let i = 0; i <= 26; i++) { const a = -.3 + i / 26 * (TAU + .6); ring.push([1392 + Math.cos(a) * (23 + (cr() - .5) * 2.5) , 470 + Math.sin(a) * (24 + (cr() - .5) * 2.5)]); } pl(ring); pl([[1383, 461], [1401, 479]]); pl([[1401, 461], [1383, 479]]);
  const crease = new Path2D(); crease.moveTo(1541, 374); crease.lineTo(1528, 470); crease.lineTo(1503, 600); crease.lineTo(1497, 700);
  const sp = [];
  if (D.lit) { sp.push(...lit.map((l) => piece(D.lit, [l]))); for (const w of win) { const b = bounds([w]); sp.push(piece(D.lit, [[[b[0] - 5, b[1] - 5], [b[2] + 5, b[1] - 5], [b[2] + 5, b[3] + 5], [b[0] - 5, b[3] + 5]]])); } }
  const hull = piece(D.hull, [cut([[790, 316], [1020, 322], [1026, 362, 'o'], [1340, 372], [2300, 400], [2300, 1150], [962, 1150], [958, 790], [941, 720], [918, 640], [890, 560], [858, 480], [824, 400], [800, 350]], 61, 2.6), ...ph]);
  P('ship', [
    ...sp,
    hull,
    piece(D.band, [cut([[912, 606], [925, 650], [938, 700], [952, 790], [952, 1150], [2300, 1150], [2300, 618]], 62, 1.2)]),
    piece(D.stripe, [cut([[908, 574], [2300, 582], [2300, 620], [912, 608]], 63, 1)]),
    piece(D.deck, [cut([[1334, 404], [1332, 264], [1424, 258], [1422, 196], [2300, 194], [2300, 410]], 64, 1.4), ...win]),
    piece('D', [cut([[792, 318], [800, 318], [803, 176], [795, 174]], 65, .6)]),
    piece(D.flag, [cut([[800, 178], [803, 226], [884, 206]], 66, 1.2)]),
    { role: D.hull, pencil, clip: hull.path, crease },
  ]);
  // 5 the grey water behind the tug: two strips torn off one sheet
  P('back', [strip(D.back, 668, -.002, 13, 201), strip(D.back, 716, .001, 11, 202)]);
  // 6 the tug, cut in its own place and moved along the water as a whole
  const tl2 = D.lit ? [piece(D.lit, [[[432, 584], [498, 584], [498, 610], [432, 610]], [[502, 584], [564, 584], [564, 610], [502, 610]]])] : [];
  P('tug', [
    ...tl2,
    piece(D.tug, [cut([[296, 650], [318, 628], [644, 634], [652, 656], [658, 800], [334, 800]], 71, 1.6)]),
    piece(D.cabin, [cut([[420, 634], [420, 572], [436, 552], [566, 552], [580, 572], [580, 634]], 72, 1.4), cut([[440, 575], [486, 575], [487, 600], [441, 601]], 73, .8), cut([[510, 575], [556, 574], [557, 599], [511, 600]], 74, .8)]),
    piece(D.tug, [cut([[428, 552], [428, 538], [574, 538], [574, 552]], 75, 1)]),
    piece(D.funnel, [cut([[600, 634], [604, 500], [648, 498], [650, 634]], 76, 1.2)]),
    piece(D.tug, [cut([[601, 512], [604, 490], [649, 488], [648, 510]], 77, 1)]),
    piece(D.tug, [cut([[496, 540], [502, 540], [503, 436], [497, 436]], 78, .6)]),
  ]);
  // 7 the red water in front: two strips, and a ruled pencil line that the tear did not follow
  const pen = new Path2D(); pen.moveTo(-3200, 813); pen.lineTo(3600, 788); pen.moveTo(-3200, 815); pen.lineTo(3600, 790);
  P('front', [{ ...strip(D.front, 792, -.004, 18, 211), pencil: pen }, strip(D.front, 846, .002, 9, 212)]);
  return sh;
}

export function mount(root, options = {}) {
  let o = { time: 'Evening', side: 'Left', depth: 60, ...options }, W = 0, H = 0, R = 1, k = 1, ox = 0, oy = 0, flip = false, tall = false, beat = 0, last = 0, gone = false, near = true, pal = null, cols = {}, tile = null, sc = 0, sheets = [], built = {}, tone = [];
  const cv = root.querySelector(':scope > canvas'), c = cv.getContext('2d'), hookBtn = root.querySelector('.mt-paper-diorama__hook'), tugBtn = root.querySelector('.mt-paper-diorama__tug'), words = root.querySelector('.mt-paper-diorama__words'), still = matchMedia('(prefers-reduced-motion: reduce)'), off = new AbortController(), on = (t, n, f, x) => t.addEventListener(n, f, { signal: off.signal, ...x });
  const mouse = { x: 0, y: 0 }, tgt = { x: 0, y: 0 }, cur = { x: 0, y: 0 }, hk = { to: 0, p: 0, t: 9 }, STEP = 345, tg = { idx: 1, dir: -1, face: -1, prev: -1, x: STEP, a: STEP, b: STEP, u: 1, turn: 1, t: 0 }, anim = { t: 9 };
  for (let i = 0; i < 7; i++) tone.push(1 + (rng(i * 13 + 5)() - .5) * .07);
  const probe = document.createElement('i');
  const rgb = (v, d) => { if (!v) return d; probe.style.color = v; root.append(probe); const s = getComputedStyle(probe).color; probe.remove(); const m = s.match(/[0-9.]+/g); if (!m || m.length < 3) return d; const n = m.slice(0, 3).map(Number); return s.startsWith('color(') ? n.map((q) => q * 255) : n; };
  function colours() { const st = getComputedStyle(root), g = (n, d) => rgb(st.getPropertyValue(n).trim(), d); pal = { A: g('--sky', [36, 80, 216]), B: g('--sun', [236, 67, 39]), C: g('--ship', [246, 185, 196]), D: g('--crane', [22, 21, 26]), E: GREY }; cols = {}; }
  const shade = (slot, s) => { const key = slot + s; if (cols[key]) return cols[key]; const b = pal[slot].map((v) => v * tone[s]), l = lum(pal[slot]); return (cols[key] = { fill: css(b), core: css(mixc(b, [255, 255, 255], l > .55 ? .72 : .38)), pale: css(mixc(b, [255, 250, 240], .8)), pen: l > .33 ? 'rgba(60,56,66,.85)' : 'rgba(232,226,222,.7)', grit: slot === 'E' }); };
  /** The paper: long fibres, a few flecks, and broad faint blotches where the pulp lay thicker. Drawn once, in device pixels. */
  function tiles() {
    const S = Math.round(256 * R), mkc = () => { const t = document.createElement('canvas'); t.width = t.height = S; return t; }, r = rng(7), wrap = (g, f) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) f(dx, dy); };
    const fib = mkc(), g = fib.getContext('2d'); g.lineCap = 'round';
    for (let i = 0; i < 460; i++) { const x = r() * S, y = r() * S, a = r() * TAU, l = (4 + r() * 20) * R, light = r() < .62; g.strokeStyle = light ? 'rgba(255,255,255,' + (.035 + r() * .1).toFixed(3) + ')' : 'rgba(0,0,0,' + (.025 + r() * .06).toFixed(3) + ')'; g.lineWidth = (.45 + r() * .7) * R; wrap(g, (dx, dy) => { const X = x + dx, Y = y + dy; if (X < -40 * R || X > S + 40 * R || Y < -40 * R || Y > S + 40 * R) return; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a + .4) * l * .5, Y + Math.sin(a + .4) * l * .5, X + Math.cos(a) * l, Y + Math.sin(a) * l); g.stroke(); }); }
    for (let i = 0; i < 60; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,255,.22)' : 'rgba(0,0,0,.18)'; const s = (.6 + r() * 1.3) * R; g.fillRect(r() * S, r() * S, s, s); }
    const mot = mkc(), m = mot.getContext('2d'); for (let i = 0; i < 90; i++) { const x = r() * S, y = r() * S, rx = (30 + r() * 90) * R, ry = rx * (.4 + r() * .5), a = r() * 3; m.fillStyle = r() < .5 ? 'rgba(255,255,255,' + (.003 + r() * .004).toFixed(3) + ')' : 'rgba(0,0,0,' + (.002 + r() * .004).toFixed(3) + ')'; wrap(m, (dx, dy) => { m.beginPath(); m.ellipse(x + dx, y + dy, rx, ry, a, 0, TAU); m.fill(); }); }
    const grit = mkc(), q = grit.getContext('2d'); for (let i = 0; i < 300; i++) { q.fillStyle = r() < .8 ? 'rgba(60,48,34,' + (.2 + r() * .3).toFixed(2) + ')' : 'rgba(255,255,255,.35)'; const s = (.7 + r() * 1.6) * R; q.fillRect(r() * S, r() * S, s, s * (.6 + r())); }
    tile = { fib: c.createPattern(fib, 'repeat'), mot: c.createPattern(mot, 'repeat'), grit: c.createPattern(grit, 'repeat') };
  }
  /** Where things are: the box is 1600 by 900 and sits on the bottom right; on a tall screen it is smaller and the sky above it is the calm part. */
  function layout() {
    tall = W / H < 1.25; flip = o.side === 'Right'; k = tall ? Math.min(W / 1000, H * .56 / 900) : H / 900; ox = W - 1600 * k; oy = H - 900 * k;
    const X = (x) => (flip ? W - (ox + k * x) : ox + k * x), Y = (y) => oy + k * y, put = (b, x0, y0, x1, y1) => { const a = clamp(Math.min(X(x0), X(x1)), 0, W), b2 = clamp(Math.max(X(x0), X(x1)), 0, W), t = clamp(Y(y0), 0, H), d = clamp(Y(y1), 0, H); b.style.left = a.toFixed(1) + 'px'; b.style.top = t.toFixed(1) + 'px'; b.style.width = Math.max(0, b2 - a).toFixed(1) + 'px'; b.style.height = Math.max(0, d - t).toFixed(1) + 'px'; };
    put(hookBtn, 560, -600, 1700, 648); put(tugBtn, 280, 650, 1700, 1300);
    const x1 = tall ? 1150 : 640, a = flip ? X(x1) : 0, b = flip ? W : X(x1), y0 = tall ? 0 : Math.max(0, Y(190)), y1 = tall ? Math.max(120, Y(90)) : Math.max(y0 + 120, Y(650));
    words.style.setProperty('--wl', a.toFixed(1) + 'px'); words.style.setProperty('--ww', Math.max(0, b - a).toFixed(1) + 'px'); words.style.setProperty('--wt', y0.toFixed(1) + 'px'); words.style.setProperty('--wh', Math.max(0, y1 - y0).toFixed(1) + 'px');
  }
  const get = (t) => (built[t] ||= scene(DAY[t] ? t : 'Evening'));
  /** One piece of paper: its colour, the grain of its fibres, and the thin hard line where it was cut. */
  function paint(p, s, rot) {
    const slot = p.role.length === 1 ? p.role : 'A', col = shade(slot, s), m = c.getTransform();
    if (p.tape) return tapePiece(p, m);
    if (p.pencil && !p.path) return pencilLine(p, s);
    if (p.torn) { c.fillStyle = col.pale; c.fill(p.path); c.fillStyle = col.fill; c.fill(p.body); } else { c.fillStyle = col.fill; c.fill(p.path, 'evenodd'); }
    c.save(); c.clip(p.path, 'evenodd');
    const x0 = p.box[0], y0 = p.box[1], x1 = p.box[2], y1 = p.box[3]; let a = 1e9, b = 1e9, d = -1e9, e = -1e9;
    for (const q of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) { const z = m.transformPoint(new DOMPoint(q[0], q[1])); a = Math.min(a, z.x); b = Math.min(b, z.y); d = Math.max(d, z.x); e = Math.max(e, z.y); }
    a = Math.max(0, a); b = Math.max(0, b); d = Math.min(cv.width, d); e = Math.min(cv.height, e);
    if (d > a && e > b) { c.setTransform(1, 0, 0, 1, 0, 0); const tm = new DOMMatrix().translate(m.e, m.f).rotate(rot); for (const pat of [tile.mot, tile.fib, col.grit ? tile.grit : null]) { if (!pat) continue; pat.setTransform(tm); c.fillStyle = pat; c.fillRect(a, b, d - a, e - b); } c.setTransform(m); }
    if (!p.torn) { c.strokeStyle = col.core; c.lineWidth = 2.8 / k; c.lineJoin = 'round'; c.stroke(p.path); }
    c.restore();
    if (p.torn) { c.strokeStyle = col.pale; c.lineWidth = .9 / k; c.stroke(p.hairs); if (p.pencil) { c.save(); c.clip(p.path); pencilLine(p, s); c.restore(); } }
  }
  function pencilLine(p, s) { c.save(); if (p.clip) c.clip(p.clip, 'evenodd'); if (p.crease) { c.lineWidth = 1.3 / k; c.strokeStyle = 'rgba(255,255,255,.5)'; c.stroke(p.crease); c.translate(1.5 / k, 0); c.strokeStyle = 'rgba(0,0,0,.16)'; c.stroke(p.crease); c.translate(-1.5 / k, 0); } const col = shade(p.role.length === 1 ? p.role : 'A', s); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = col.pen; c.lineWidth = 1.6 / k; c.stroke(p.pencil); c.lineWidth = .7 / k; c.translate(.6 / k, .5 / k); c.stroke(p.pencil); c.restore(); }
  /** The masking tape: a little see-through, creped across its width, ends torn in a saw. */
  function tapePiece(p, m) {
    c.save(); c.globalAlpha = .9; c.fillStyle = css(TAPE); c.fill(p.path); c.globalAlpha = 1; c.clip(p.path); c.translate(p.at[0], p.at[1]); c.rotate(p.ang); c.strokeStyle = 'rgba(90,70,30,.2)'; c.lineWidth = .8 / k; c.beginPath(); const q = rng(3); for (let x = -p.len / 2 + 2; x < p.len / 2; x += 3 + q() * 3) { c.moveTo(x, -p.wid / 2); c.lineTo(x + (q() - .5) * 2, p.wid / 2); } c.stroke(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.2 / k; c.strokeRect(-p.len / 2, -p.wid / 2 + 1, p.len, p.wid - 2); c.restore();
  }
  /** The hook: a cable, a block with a wheel cut out, and a J of card. It swings a little when it stops. */
  function hook(rot) {
    const T = DAY[o.time] ? o.time : 'Evening', role = DAY[T].crane, y = 340 + 310 * ease(hk.p), sw = hk.t < 3.4 ? .07 * Math.exp(-hk.t * 1.5) * Math.sin(hk.t * 4.6) * (hk.to ? 1 : -1) : 0;
    const J = [[-9, 0], [9, 0], [9, 32], [30, 50], [34, 80], [12, 100], [-20, 96], [-34, 70], [-14, 62], [-12, 74], [-2, 80], [10, 74], [12, 64], [-9, 44]].map((q) => [690 + q[0], y + q[1]]);
    c.save(); c.translate(690, 172); c.rotate(sw); c.translate(-690, -172);
    paint({ role, path: mk([[[686, 172], [694, 172], [694, y - 48], [686, y - 48]]]), box: [680, 172, 700, y - 48] }, 2, rot);
    paint({ role, path: mk([[[664, y - 48], [716, y - 48], [718, y], [662, y]], disc(690, y - 26, 8, 7, 5)]), box: [660, y - 48, 720, y] }, 2, rot);
    paint({ role, path: mk([J]), box: [650, y, 730, y + 102] }, 2, rot);
    c.restore();
  }
  function sheet(i, s, e) {
    const z = Z[i], ex = -(z - LOOK) * cur.x * o.depth * 1.5 * k, ey = -(z - LOOK) * cur.y * o.depth * .6 * k + (i ? (1 - e) * 150 * k : 0), rot = i * 37 + 11;
    c.setTransform(R, 0, 0, R, 0, 0); c.translate(ex, ey); if (flip) { c.translate(W, 0); c.scale(-1, 1); } c.translate(ox, oy); c.scale(k, k);
    if (s.name === 'tug') { const sx = tg.turn < 1 ? -tg.prev * Math.cos(Math.PI * tg.turn) : -tg.face, sail = tg.u > 0 && tg.u < 1 ? Math.sin(Math.PI * tg.u) : 0; if (Math.abs(sx) < .03) return; c.translate(tg.x, Math.sin(tg.t * 11) * 2.6 * sail); c.translate(476, 0); c.scale(sx, 1); c.translate(-476, 0); }
    for (const p of s.pieces) paint(p, i, rot);
    if (s.name === 'crane') hook(rot);
  }
  function draw() {
    if (!W || !tile) return; c.setTransform(R, 0, 0, R, 0, 0);
    sheets.forEach((s, i) => sheet(i, s, ease(clamp((anim.t - i * .1) / .7, 0, 1))));
  }
  function settle() { cur.x = tgt.x; cur.y = tgt.y; hk.p = hk.to; hk.t = 9; tg.x = tg.b; tg.u = 1; tg.turn = 1; anim.t = 9; }
  function tick(now) {
    beat = 0; if (gone || !W) return; const dt = Math.min(.05, Math.max(0, now - last) / 1000 || .016); last = now; let busy = false;
    cur.x += (tgt.x - cur.x) * (1 - Math.exp(-dt * 8)); cur.y += (tgt.y - cur.y) * (1 - Math.exp(-dt * 8)); if (Math.abs(tgt.x - cur.x) + Math.abs(tgt.y - cur.y) > .0012) busy = true; else { cur.x = tgt.x; cur.y = tgt.y; }
    if (hk.p !== hk.to) { hk.p = hk.to ? Math.min(1, hk.p + dt / 1.7) : Math.max(0, hk.p - dt / 1.7); if (hk.p === hk.to) hk.t = 0; busy = true; } else if (hk.t < 3.4) { hk.t += dt; busy = true; }
    tg.t += dt; if (tg.turn < 1) { tg.turn = Math.min(1, tg.turn + dt / .34); busy = true; if (tg.turn === 1) tg.u = 0; } else if (tg.u < 1) { tg.u = Math.min(1, tg.u + dt / 1.5); tg.x = tg.a + (tg.b - tg.a) * ease(tg.u); busy = true; if (tg.u === 1) tg.x = tg.b; }
    if (anim.t < 1.4) { anim.t += dt; busy = true; }
    draw(); if (busy && near) { beat = requestAnimationFrame(tick); }
  }
  const wake = () => { if (!W || gone) return; if (still.matches) { settle(); draw(); return; } if (!beat && near) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  const aim = () => { tgt.x = mouse.x; tgt.y = clamp(mouse.y * .8 + sc, -1, 1); wake(); };
  on(window, 'pointermove', (e) => { const r = root.getBoundingClientRect(); if (!r.width || !r.height) return; const u = (e.clientX - r.left) / r.width * 2 - 1, v = (e.clientY - r.top) / r.height * 2 - 1, far = Math.max(Math.abs(u), Math.abs(v)) > 1.5; mouse.x = far ? 0 : clamp(u, -1, 1); mouse.y = far ? 0 : clamp(v, -1, 1); aim(); }, { passive: true });
  on(window, 'mouseout', (e) => { if (!e.relatedTarget) { mouse.x = mouse.y = 0; aim(); } });
  on(window, 'pointerup', (e) => { if (e.pointerType === 'touch') { mouse.x = mouse.y = 0; aim(); } });
  on(window, 'scroll', () => { const se = document.scrollingElement; sc = se && se.scrollHeight > se.clientHeight + 2 ? clamp(se.scrollTop / (innerHeight * .8), -1, 1) : 0; aim(); }, { passive: true });
  const say = () => { hookBtn.setAttribute('aria-label', hk.to ? 'Raise the hook' : 'Lower the hook'); };
  on(hookBtn, 'click', () => { hk.to = hk.to ? 0 : 1; say(); wake(); root.dispatchEvent(new CustomEvent('mt-hook', { bubbles: true, detail: { state: hk.to ? 'down' : 'up' } })); });
  on(tugBtn, 'click', () => {
    if (tg.u < 1 || tg.turn < 1) return; let idx = tg.idx + tg.dir; if (idx < 0 || idx > 2) { tg.dir = -tg.dir; idx = tg.idx + tg.dir; } const face = tg.dir, turns = face !== tg.face; tg.idx = idx; tg.a = tg.x; tg.b = idx * STEP; tg.prev = tg.face; tg.face = face;
    if (still.matches) { settle(); draw(); } else { tg.turn = turns ? 0 : 1; tg.u = turns ? 1 : 0; tg.t = 0; wake(); }
    root.dispatchEvent(new CustomEvent('mt-tug', { bubbles: true, detail: { place: idx, direction: face < 0 ? 'left' : 'right' } }));
  });
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; const r = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * r); cv.height = Math.round(H * r); if (r !== R || !tile) { R = r; tiles(); } layout(); draw(); if (anim.t < 1.4) wake(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { draw(); if (!beat && anim.t < 1.4) wake(); } else { cancelAnimationFrame(beat); beat = 0; } });
  const begin = () => { R = Math.min(2, devicePixelRatio || 1); colours(); sheets = get(o.time); anim.t = still.matches ? 9 : 0; size.observe(root); eye.observe(root); say(); };
  begin();
  return {
    update(v) { const was = o.time; o = { ...o, ...v }; colours(); sheets = get(o.time); if (o.time !== was && !still.matches) { anim.t = 0; } if (W) { layout(); draw(); wake(); } },
    replay() { if (!still.matches) { anim.t = 0; wake(); } },
    destroy() { gone = true; off.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); cv.width = 0; for (const b of [hookBtn, tugBtn]) { b.removeAttribute('style'); } words.removeAttribute('style'); },
  };
}
