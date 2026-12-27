// Salon hang: a museum wall at night. Pictures of any proportion are hung close by one rule (columns, equal gaps, one eye line, no two neighbours of one size),
// in frames drawn live with mitred profiles (ebonised with a gold slip, clean carved gilt, raw oak) and bevelled mounts, all lit by one
// lamp from above. One picture lamp is on: its light falls in a cone over the picture, spills onto the wall and its neighbours' frames, and the shadows of every frame
// lean away from it. Choosing another picture lights its lamp (a flicker), lets the old one die down, and swings the shadows. Only transforms and opacity move.
const P = 'mt-salon-hang';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hexRgb = (s) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(s || '')); const n = m ? parseInt(m[1], 16) : 0x2f6b4f; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const css = (c, a = 1) => `rgba(${Math.round(clamp(c[0], 0, 255))},${Math.round(clamp(c[1], 0, 255))},${Math.round(clamp(c[2], 0, 255))},${a})`;
const rng = (seed) => { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };

const SHADE = [0.66, 0.69, 0.7];          // the wall in shade is the wall in light times this (2F6B4F becomes 1F4A37)
const KINDS = [{ f: 0.042 }, { f: 0.064 }, { f: 0.036 }];   // frame width, as a share of the short side of the picture: ebonised, gilt, oak
const MQ = 0.06;                           // mount width, same measure
const CYCLE = [1, 0, 2, 0, 1, 2, 1, 0, 2, 0, 2, 1];
const FRAMES = ['All three', 'Black', 'Gold', 'Oak'];
const LIGHT = norm3([-0.42, -0.62, 0.66]); // the one light: above, to the left, a little in front
const HALF = norm3([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);
const SIDE_IN = [[0, 1], [-1, 0], [0, -1], [1, 0]];   // top, right, bottom, left: the way into the frame
const DETAIL_A = [1.5, 0.72, 1, 1.85, 0.6, 1.25, 0.85, 1.6, 0.68, 1.12];
const DETAIL_Z = [1.9, 2.5, 3.1, 2.2, 2.8, 1.7, 3.4, 2.0, 2.6, 3.0];
const WOBBLE = [0, 0.6, 0.3, 0.9, 0.15, 0.75, 0.45, 0.95, 0.25, 0.65, 0.5, 0.85];
const EASE = 'cubic-bezier(.22,.8,.2,1)';

// Cross-sections: [from, to, height at from, height at to, bump, material] along the frame, from the outer edge to the picture. Materials: 0 ebony, 1 gold, 2 oak.
const PROF = [
  [[0, 0.1, 0, 0.45, 0, 0], [0.1, 0.62, 0.45, 0.5, 0.2, 0], [0.62, 0.7, 0.5, 0.22, 0, 0], [0.7, 0.74, 0.22, 0.22, 0, 0], [0.74, 1, 0.22, 0.34, 0.12, 1]],
  [[0, 0.07, 0, 0.5, 0, 1], [0.07, 0.22, 0.5, 0.5, 0.05, 1], [0.22, 0.36, 0.5, 0.12, -0.14, 1], [0.36, 0.7, 0.12, 0.12, 0, 1], [0.7, 0.78, 0.12, 0.6, 0, 1], [0.78, 0.88, 0.6, 0.6, 0.08, 1], [0.88, 1, 0.6, 0.2, 0, 1]],
  [[0, 0.12, 0, 0.35, 0, 2], [0.12, 0.78, 0.35, 0.42, 0.12, 2], [0.78, 1, 0.42, 0.1, 0, 2]],
];
const MAT = [
  { a: [0.075, 0.065, 0.06], s: 0.9, sh: 34 },    // ebony, glossy
  { a: [0.8, 0.6, 0.24], s: 0.55, sh: 20 },       // gold leaf
  { a: [0.5, 0.34, 0.17], s: 0.07, sh: 8 },       // raw oak, no finish
];

const outerAspect = (a, f) => { const q = f + MQ; const m = Math.min(a, 1); return (a + 2 * q * m) / (1 + 2 * q * m); };
const shoulder = (x) => (1 - Math.exp(-1.15 * x)) / (1 - Math.exp(-1.15));

/** What a surface of one cross-section looks like under the one light. t in 0..1 across the moulding. Returns colour 0..255. */
function lit(profile, side, t, albedo, spec, shin, relief = 0.55, over = null) {
  let s = profile[profile.length - 1]; for (const q of profile) if (t < q[1]) { s = q; break; }
  const u = clamp((t - s[0]) / (s[1] - s[0]), 0, 1);
  const slope = ((s[3] - s[2]) + s[4] * Math.PI * Math.cos(Math.PI * u)) / (s[1] - s[0]);
  const k = relief * slope; const dir = SIDE_IN[side];
  const n = norm3([-k * dir[0], -k * dir[1], 1]);
  const diff = Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);
  const sp = spec * Math.pow(Math.max(0, n[0] * HALF[0] + n[1] * HALF[1] + n[2] * HALF[2]), shin);
  const a = over || albedo ;
  return a.map((v) => 255 * shoulder(v * (0.28 + 0.95 * diff) + sp * (spec > 0.3 && albedo[0] > 0.3 ? v : 0.55)));
}
const matAt = (kind, t) => { const S = PROF[kind]; for (const q of S) if (t < q[1]) return q[5]; return S[S.length - 1][5]; };

// ---------- the hang ----------
/** Hangs pictures (outer aspects A, in order) in columns. Equal gaps g, one eye line, the cluster covers the box W x H a little over, between the two rails.
 *  Returns one box [x, y, w, h] per picture, and the number of columns. */
function plan(A, C, g, maxStack) {
  const n = A.length; const odd = C & 1; const hero = odd && C >= 3 ? (C - 1) / 2 : -1;
  let sz;
  if (C === 1) sz = [n]; else if (C === 2) sz = [Math.ceil(n / 2), Math.floor(n / 2)];
  else {
    const o = hero >= 0 ? C - 1 : C; const R = hero >= 0 ? n - 1 : n; const b = Math.floor(R / o); let e = R - b * o;
    sz = Array(C).fill(b); if (hero >= 0) sz[hero] = 1;
    const order = [...Array(C).keys()].filter((p) => p !== hero).sort((p, q) => Math.abs(q - (C - 1) / 2) - Math.abs(p - (C - 1) / 2) || p - q);
    for (const p of order) if (e > 0) { sz[p]++; e--; }
  }
  if (sz.some((s) => s < 1 || s > maxStack)) return null;
  const mid = (C - 1) / 2; const cols = [...Array(C).keys()].sort((p, q) => Math.abs(p - mid) - Math.abs(q - mid) || q - p);
  const rem = A.map((_, i) => i); const col = Array.from({ length: C }, () => []); const cls = (i) => Math.round(Math.log(A[i]) * 7);
  for (let s = 0; s < maxStack; s++) for (const p of cols) if (s < sz[p]) {
    const prev = col[p][col[p].length - 1]; let at = 0;
    if (prev !== undefined) {
      const ok = [...rem.keys()].filter((k) => Math.abs(Math.log(A[rem[k]] / A[prev])) > 0.14); const count = (k) => rem.filter((r) => cls(r) === cls(rem[k])).length;
      if (ok.length) at = ok.reduce((b, k) => (count(k) > count(b) ? k : b), ok[0]);
    }
    col[p].push(rem.splice(at, 1)[0]);
  }
  const viol = () => col.reduce((t, ids) => t + ids.reduce((c, id, j) => c + (j && Math.abs(Math.log(A[id] / A[ids[j - 1]])) <= 0.14 ? 1 : 0), 0), 0);
  for (let pass = 0; pass < 4 && viol(); pass++) for (let p = 0; p < C; p++) for (let q = p + 1; q < C; q++) for (let i = 0; i < col[p].length; i++) for (let j = 0; j < col[q].length; j++) {
    if (p === cols[0] || q === cols[0]) continue; const before = viol(); [col[p][i], col[q][j]] = [col[q][j], col[p][i]]; if (viol() >= before) [col[p][i], col[q][j]] = [col[q][j], col[p][i]];
  }
  const geom = (p, m) => { const ids = col[p]; const inv = ids.reduce((t, i) => t + 1 / A[i], 0); const T = 1000 * m; const w = (T - (ids.length - 1) * g) / inv; let y = -T / 2; return { w, T, hs: ids.map((i) => w / A[i]), spans: ids.map((i) => { const r = [y, y + w / A[i]]; y += w / A[i] + g; return r; }) }; };
  const S = Array(C); const m = Array(C).fill(0);
  cols.forEach((p, k) => {
    if (k === 0) { m[p] = 1; S[p] = geom(p, 1); return; }
    const want = 0.78 + 0.17 * WOBBLE[p % 12]; let best = -1e9, bm = want;
    for (const c of [0.6, 0.68, 0.76, 0.84, 0.92]) {
      const G = geom(p, c); if (G.w < 20) continue; let worst = 9;
      for (const q of [p - 1, p + 1]) if (S[q]) for (let i = 0; i < G.spans.length; i++) for (let j = 0; j < S[q].spans.length; j++) {
        if (Math.min(G.spans[i][1], S[q].spans[j][1]) - Math.max(G.spans[i][0], S[q].spans[j][0]) < 1) continue;
        const a = G.w * G.hs[i], b = S[q].w * S[q].hs[j]; worst = Math.min(worst, Math.max(a, b) / Math.min(a, b));
      }
      const sc = Math.min(worst, 1.7) - 0.4 * Math.abs(c - want); if (sc > best) { best = sc; bm = c; }
    }
    m[p] = bm; S[p] = geom(p, bm);
  });
  if (S.some((s) => s.w < 20)) return null;
  const W = S.reduce((t, s) => t + s.w, 0) + (C - 1) * g; const T = Math.max(...S.map((s) => s.T));
  const boxes = []; let x = -W / 2;
  col.forEach((ids, p) => { let y = -S[p].T / 2; ids.forEach((id, j) => { boxes[id] = [x, y, S[p].w, S[p].hs[j]]; y += S[p].hs[j] + g; }); x += S[p].w + g; });
  return { boxes, W, T, C };
}
function solve(A, W, H, gpx, rails) {
  const n = A.length; const bandH = rails.bot - rails.top; const eye = (rails.top + rails.bot) / 2; const maxStack = H > W * 1.15 ? 4 : 3;
  let k = bandH / 1150; let best = null;
  for (let pass = 0; pass < 3; pass++) {
    best = null; const g = gpx / k;
    for (let C = Math.max(1, Math.ceil(n / maxStack)); C <= n; C++) {
      const pl = plan(A, C, g, maxStack); if (!pl) continue;
      const kh = bandH / pl.T, kw = (1.12 * W) / pl.W; const cost = Math.abs(Math.log(kw / kh)) + (pl.C === 1 ? 0.35 : 0);
      if (!best || cost < best.cost) best = { cost, pl, kh, kw };
    }
    if (!best) return null;
    k = clamp(best.kw, 0.78 * best.kh, best.kh);
  }
  const { pl } = best;
  return { C: pl.C, k, rects: pl.boxes.map((b) => { const x0 = Math.round(W / 2 + b[0] * k), y0 = Math.round(eye + b[1] * k); return [x0, y0, Math.round(W / 2 + (b[0] + b[2]) * k) - x0, Math.round(eye + (b[1] + b[3]) * k) - y0]; }) };
}
const railsOf = (H) => { const rh = clamp(H * 0.026, 4, 22); const y0 = clamp(H * 0.035, 4, 34); const m = clamp(H * 0.04, 6, 34); const c0 = H - clamp(H * 0.07, 8, 64) - rh; return { y0, rh, c0, top: y0 + rh + m, bot: c0 - m }; };

// ---------- drawing ----------
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
const poly = (g, pts) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); };

function beadSprite(r, d) {
  const s = (r * 2 + 4); const c = canvas(s * d, s * d); const g = c.getContext('2d'); g.scale(d, d); const m = s / 2;
  const ao = g.createRadialGradient(m, m, r * 0.85, m, m, r * 1.4); ao.addColorStop(0, 'rgba(44,20,4,.5)'); ao.addColorStop(1, 'rgba(44,20,4,0)'); g.fillStyle = ao; g.beginPath(); g.arc(m, m, r * 1.4, 0, 7); g.fill();
  const b = g.createRadialGradient(m - r * 0.3, m - r * 0.4, r * 0.04, m, m, r); [[0, '#fff2c0'], [0.24, '#f1cd72'], [0.6, '#b98a2a'], [1, '#48300c']].forEach(([t, col]) => b.addColorStop(t, col));
  g.fillStyle = b; g.beginPath(); g.arc(m, m, r, 0, 7); g.fill(); g.fillStyle = 'rgba(255,250,224,.85)'; g.beginPath(); g.arc(m - r * 0.32, m - r * 0.38, r * 0.17, 0, 7); g.fill(); return { c, s };
}

/** One picture with its frame, mount and bevel, drawn at device resolution. it: { w, h, kind, fw, mw, aw, ah, crop, id } */
function paintFrame(cv, it, img, d, gl) {
  const { w, h, kind, fw, mw } = it; cv.width = Math.round(w * d); cv.height = Math.round(h * d);
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.imageSmoothingQuality = 'high';
  const prof = PROF[kind]; const N = Math.max(3, Math.round(fw * d)); const R = rng(it.id * 7919 + kind + 3);
  const col = (side, t) => { const mt = MAT[matAt(kind, t)]; return css(lit(prof, side, t, mt.a, mt.s, mt.sh)); };
  g.fillStyle = col(0, 0.5); g.fillRect(0, 0, w, h);
  for (let i = 0; i < N; i++) {
    const x0 = (i / N) * fw; const t = (i + 0.5) / N;
    const sides = [[[x0, x0], [w - x0, x0], [w - fw, fw], [fw, fw]], [[w - x0, x0], [w - x0, h - x0], [w - fw, h - fw], [w - fw, fw]], [[w - x0, h - x0], [x0, h - x0], [fw, h - fw], [w - fw, h - fw]], [[x0, h - x0], [x0, x0], [fw, fw], [fw, h - fw]]];
    for (let s = 0; s < 4; s++) { g.fillStyle = col(s, t); poly(g, sides[s]); g.fill(); }
  }
  const pts = [];
  if (kind === 1) {                                   // carved gilt, clean: a row of beads that turns the corner, a warm reflection running along the cove and the ridge
    const r = fw * 0.15; const bs = beadSprite(r, d); const uc = fw * 0.53; const put = (x, y) => { g.drawImage(bs.c, x - bs.s / 2, y - bs.s / 2, bs.s, bs.s); pts.push([x - r * 0.3, y - r * 0.36]); };
    for (const [len, a] of [[w - 2 * uc, 0], [h - 2 * uc, 1]]) {
      const nb = Math.max(2, Math.round(len / (r * 2.14)));
      for (let i = 0; i <= nb; i++) { const p = (i / nb) * len + uc; if (a === 0) { put(p, uc); put(p, h - uc); } else { put(uc, p); put(w - uc, p); } }
    }
    for (let s = 0; s < 4; s++) for (const [at, al, lw] of [[0.29, 0.5, 0.08], [0.13, 0.34, 0.05]]) {
      const v = fw * at; const [x1, y1, x2, y2] = s === 0 ? [fw, v, w - fw, v] : s === 1 ? [w - v, fw, w - v, h - fw] : s === 2 ? [fw, h - v, w - fw, h - v] : [v, fw, v, h - fw]; const a = al * [1, 0.34, 0.24, 0.8][s];
      const gr = g.createLinearGradient(x1, y1, x2, y2); [[0, 0.25], [0.3, 1], [0.62, 0.35], [1, 0.8]].forEach(([t, m]) => gr.addColorStop(t, `rgba(255,232,150,${a * m})`));
      g.strokeStyle = gr; g.lineWidth = Math.max(0.8, fw * lw); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
  }
  if (gl) {                                           // the beads that catch the lamp: one warm point on each, shown only on the lit frame
    gl.width = pts.length ? cv.width : 1; gl.height = pts.length ? cv.height : 1;
    if (pts.length) { const q = gl.getContext('2d'); q.setTransform(d, 0, 0, d, 0, 0); const rr = fw * 0.2; for (const [x, y] of pts) { const rg = q.createRadialGradient(x, y, 0, x, y, rr); rg.addColorStop(0, 'rgba(255,248,214,.95)'); rg.addColorStop(0.4, 'rgba(255,214,128,.35)'); rg.addColorStop(1, 'rgba(255,190,90,0)'); q.fillStyle = rg; q.fillRect(x - rr, y - rr, rr * 2, rr * 2); } }
  }
  if (kind === 2) {                                   // raw oak: the grain runs along every side, so the mitre shows
    const sides = [[[0, 0], [w, 0], [w - fw, fw], [fw, fw]], [[w, 0], [w, h], [w - fw, h - fw], [w - fw, fw]], [[w, h], [0, h], [fw, h - fw], [w - fw, h - fw]], [[0, h], [0, 0], [fw, fw], [fw, h - fw]]];
    for (let s = 0; s < 4; s++) {
      g.save(); poly(g, sides[s]); g.clip(); const len = s % 2 ? h : w; const lines = Math.round(fw * 1.1);
      for (let l = 0; l < lines; l++) {
        const u = R() * fw; const dark = R() < 0.62; g.strokeStyle = dark ? `rgba(88,56,26,${0.1 + R() * 0.16})` : `rgba(236,208,160,${0.08 + R() * 0.1})`; g.lineWidth = 0.5 + R() * 0.5; g.beginPath();
        const ph = R() * 6, am = 0.25 + R() * 0.5;
        for (let q = 0; q <= 12; q++) { const a = (q / 12) * len; const o = u + Math.sin(a / (len / 3) + ph) * am; const x = s === 0 ? a : s === 2 ? w - a : s === 1 ? w - o : o; const y = s === 1 ? a : s === 3 ? h - a : s === 0 ? o : h - o; q ? g.lineTo(x, y) : g.moveTo(x, y); }
        g.stroke();
      }
      g.restore();
    }
  }
  const gilt = kind === 1; const ea = gilt ? 1 : 0.5;     // the upper and left edges catch the light, the lower and right ones fall away
  g.lineWidth = 1; g.strokeStyle = `rgba(255,244,204,${0.6 * ea})`; g.beginPath(); g.moveTo(0, 0.5); g.lineTo(w, 0.5); g.moveTo(0.5, 0); g.lineTo(0.5, h); g.stroke();
  g.strokeStyle = `rgba(52,28,4,${0.5 * ea})`; g.beginPath(); g.moveTo(0, h - 0.5); g.lineTo(w, h - 0.5); g.moveTo(w - 0.5, 0); g.lineTo(w - 0.5, h); g.stroke();
  for (const [a, b, c, e] of [[0, 0, fw, fw], [w, 0, w - fw, fw], [w, h, w - fw, h - fw], [0, h, fw, h - fw]]) {   // the mitre: a dark seam, and on the gilt a light line beside it
    const l = Math.hypot(c - a, e - b); let px = -(e - b) / l, py = (c - a) / l; if (px + py > 0) { px = -px; py = -py; }
    g.strokeStyle = gilt ? 'rgba(40,20,0,.85)' : 'rgba(20,10,0,.28)'; g.lineWidth = gilt ? 1 : 0.6; g.beginPath(); g.moveTo(a, b); g.lineTo(c, e); g.stroke();
    if (gilt) { g.strokeStyle = 'rgba(255,238,170,.55)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(a + px * 0.9, b + py * 0.9); g.lineTo(c + px * 0.9, e + py * 0.9); g.stroke(); }
  }
  // mount: cream card with a real bevel, the frame's lip throws a soft shadow on it
  const ix = fw, iy = fw, iw = w - 2 * fw, ih = h - 2 * fw; g.fillStyle = '#ece3cd'; g.fillRect(ix, iy, iw, ih);
  const sh = Math.max(2, fw * 0.55); let gr = g.createLinearGradient(0, iy, 0, iy + sh); gr.addColorStop(0, 'rgba(26,16,6,.42)'); gr.addColorStop(1, 'rgba(26,16,6,0)'); g.fillStyle = gr; g.fillRect(ix, iy, iw, sh);
  gr = g.createLinearGradient(ix, 0, ix + sh, 0); gr.addColorStop(0, 'rgba(26,16,6,.34)'); gr.addColorStop(1, 'rgba(26,16,6,0)'); g.fillStyle = gr; g.fillRect(ix, iy, sh, ih);
  const bw = clamp(mw * 0.2, 1.4, 6); const ax = fw + mw, ay = fw + mw, aw = w - 2 * ax, ah = h - 2 * ay;
  const bev = [['#cdc2a6', [[ax - bw, ay - bw], [ax + aw + bw, ay - bw], [ax + aw, ay], [ax, ay]]], ['#f6f0df', [[ax + aw + bw, ay - bw], [ax + aw + bw, ay + ah + bw], [ax + aw, ay + ah], [ax + aw, ay]]],
    ['#fffdf4', [[ax + aw + bw, ay + ah + bw], [ax - bw, ay + ah + bw], [ax, ay + ah], [ax + aw, ay + ah]]], ['#d9cfb4', [[ax - bw, ay + ah + bw], [ax - bw, ay - bw], [ax, ay], [ax, ay + ah]]]];
  for (const [c, p] of bev) { g.fillStyle = c; poly(g, p); g.fill(); }
  // the picture
  g.save(); g.beginPath(); g.rect(ax, ay, aw, ah); g.clip();
  if (img) {
    const k = img.naturalWidth / it.size[0]; const c = it.crop; let sx = c[0] * k, sy = c[1] * k, sw = c[2] * k, sh2 = c[3] * k; const want = aw / ah;
    if (sw / sh2 > want) { const nw = sh2 * want; sx += (sw - nw) / 2; sw = nw; } else { const nh = sw / want; sy += (sh2 - nh) / 2; sh2 = nh; }
    g.drawImage(img, sx, sy, sw, sh2, ax, ay, aw, ah);
  } else { g.fillStyle = '#4a4036'; g.fillRect(ax, ay, aw, ah); }
  const e = Math.max(2, bw * 1.8); gr = g.createLinearGradient(0, ay, 0, ay + e); gr.addColorStop(0, 'rgba(8,4,0,.5)'); gr.addColorStop(1, 'rgba(8,4,0,0)'); g.fillStyle = gr; g.fillRect(ax, ay, aw, e);
  gr = g.createLinearGradient(ax, 0, ax + e, 0); gr.addColorStop(0, 'rgba(8,4,0,.36)'); gr.addColorStop(1, 'rgba(8,4,0,0)'); g.fillStyle = gr; g.fillRect(ax, ay, e, ah);
  g.restore();
}

function paintLamp(cv, lw, lh, st, d, bright) {
  const w = lw + 2, h = lh + st + 1; cv.width = Math.round(w * d); cv.height = Math.round(h * d); const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); const k = bright ? 1 : 0.8;
  const stops = (gr, list) => { list.forEach(([t, a, b, c]) => gr.addColorStop(t, `rgb(${Math.round(a * k)},${Math.round(b * k)},${Math.round(c * k)})`)); return gr; };
  const aw = Math.max(2.4, lh * 0.45), ax = w / 2 - aw / 2;                // the arm: a short round brass stem, lit on the left, with a foot on the frame
  g.fillStyle = stops(g.createLinearGradient(ax, 0, ax + aw, 0), [[0, 250, 226, 150], [0.3, 226, 178, 84], [0.7, 150, 104, 36], [1, 84, 54, 14]]); g.fillRect(ax, lh - 1, aw, st + 1);
  g.fillStyle = `rgb(${Math.round(176 * k)},${Math.round(128 * k)},${Math.round(46 * k)})`; g.fillRect(w / 2 - aw * 1.4, h - 1.6, aw * 2.8, 1.6); g.fillStyle = `rgb(${Math.round(244 * k)},${Math.round(218 * k)},${Math.round(150 * k)})`; g.fillRect(w / 2 - aw * 1.4, h - 1.6, aw * 2.8, 0.6);
  const x = 1, r = lh / 2;                                                 // the body: a polished rod, dark at the top edge, one bright line, a rim of reflected light under it
  g.fillStyle = stops(g.createLinearGradient(0, 0, 0, lh), [[0, 100, 66, 18], [0.14, 214, 168, 76], [0.3, 236, 196, 108], [0.5, 200, 150, 62], [0.74, 130, 90, 28], [0.9, 96, 62, 16], [1, 176, 130, 52]]);
  g.beginPath(); g.moveTo(x + r, 0); g.lineTo(x + lw - r, 0); g.arc(x + lw - r, r, r, -Math.PI / 2, Math.PI / 2); g.lineTo(x + r, lh); g.arc(x + r, r, r, Math.PI / 2, Math.PI * 1.5); g.fill();
  g.fillStyle = bright ? 'rgba(255,250,228,.9)' : 'rgba(255,244,206,.8)'; g.fillRect(x + r, lh * 0.2, lw - 2 * r, Math.max(0.7, lh * 0.13));
  g.fillStyle = 'rgba(40,22,4,.4)'; g.fillRect(x + lw * 0.045, 0, 0.8, lh); g.fillRect(x + lw * 0.955, 0, 0.8, lh);
}

function paintPlate(cv, w, h, d) {
  cv.width = Math.round(w * d); cv.height = Math.round(h * d); const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); const R = rng(w * 31 + 7);
  const gr = g.createLinearGradient(0, 0, 0, h); [[0, '#e9cd86'], [0.45, '#cba453'], [1, '#a47d34']].forEach(([t, c]) => gr.addColorStop(t, c)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  for (let i = 0; i < h * 1.6; i++) { g.fillStyle = R() < 0.5 ? `rgba(255,240,190,${0.03 + R() * 0.07})` : `rgba(80,52,12,${0.03 + R() * 0.06})`; g.fillRect(0, R() * h, w, 0.6); }
  g.fillStyle = 'rgba(255,246,208,.8)'; g.fillRect(0, 0, w, 1); g.fillRect(0, 0, 1, h); g.fillStyle = 'rgba(52,32,6,.7)'; g.fillRect(0, h - 1.2, w, 1.2); g.fillRect(w - 1, 0, 1, h);
  for (const x of [5, w - 5]) { g.fillStyle = '#6e5220'; g.beginPath(); g.arc(x, h / 2, 1.9, 0, 7); g.fill(); g.fillStyle = '#e8cf90'; g.beginPath(); g.arc(x - 0.4, h / 2 - 0.4, 1.3, 0, 7); g.fill(); g.strokeStyle = '#4a3410'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x - 1, h / 2 + 0.6); g.lineTo(x + 1, h / 2 - 0.6); g.stroke(); }
}

const noiseTile = (ex) => { const t = canvas(256, 256); const g = t.getContext('2d'); const im = g.createImageData(256, 256); const R = rng(ex); const v = new Float32Array(65536); for (let i = 0; i < 65536; i++) v[i] = R() - 0.5;
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const i = y * 256 + x; const s = (v[i] * 2 + v[(y * 256 + ((x + 1) & 255))] + v[(y * 256 + ((x + 255) & 255))] + v[(((y + 1) & 255) * 256 + x)] + v[(((y + 255) & 255) * 256 + x)]) / 6; const c = 128 + s * 70; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = c; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0); return t; };

function paintWall(W, H, d, shade, rails, done) {
  const cv = canvas(W * d, H * d); const g = cv.getContext('2d'); const jobs = [];
  jobs.push(() => {
    g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = css(shade); g.fillRect(0, 0, W, H); const R = rng(77);
    for (let i = 0; i < 8; i++) { const x = R() * W, y = R() * H, rad = (0.25 + R() * 0.4) * Math.max(W, H); const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, R() < 0.5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.035)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
    for (let x = -30; x < W + 30; x += 24 + R() * 40) { const wd = 40 + R() * 40; const gr = g.createLinearGradient(x, 0, x + wd, 0); const c = R() < 0.5 ? '0,0,0' : '255,255,255'; const a = 0.012 + R() * 0.016; gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(0.5, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x, 0, wd, H); }
  });
  jobs.push(() => {
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'overlay';
    for (const [seed, al] of [[11, 0.6], [23, 0.4]]) { const t = noiseTile(seed); const p = g.createPattern(t, 'repeat'); g.save(); g.globalAlpha = al; g.translate(seed * 13 % 97, seed * 7 % 83); g.fillStyle = p; g.fillRect(-100, -100, cv.width + 200, cv.height + 200); g.restore(); }
    g.globalCompositeOperation = 'source-over';
  });
  jobs.push(() => {
    g.setTransform(d, 0, 0, d, 0, 0); const { y0, rh, c0 } = rails;
    let gr = g.createRadialGradient(W / 2, H * 0.52, Math.min(W, H) * 0.12, W / 2, H * 0.52, Math.hypot(W, H) * 0.6); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.62)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
    gr = g.createLinearGradient(0, 0, 0, y0 + rh); gr.addColorStop(0, 'rgba(0,0,0,.7)'); gr.addColorStop(1, 'rgba(0,0,0,.28)'); g.fillStyle = gr; g.fillRect(0, 0, W, y0 + rh);
    g.fillStyle = 'rgba(2,8,5,.42)'; g.fillRect(0, c0 + rh, W, H - c0 - rh);
    const rail = (y, kind) => {
      const N = Math.max(4, Math.round(rh * d)); const P2 = kind ? [[0, 0.14, 0.7, 1, 0, 0], [0.14, 0.62, 1, 1, 0.05, 0], [0.62, 1, 1, 0.35, 0, 0]] : [[0, 0.26, 0, 0.8, 0, 0], [0.26, 0.7, 0.8, 1, 0.06, 0], [0.7, 1, 1, 0.3, 0, 0]];
      for (let i = 0; i < N; i++) { const t = (i + 0.5) / N; const c = lit(P2, 0, t, [0.14, 0.095, 0.065], 0.5, 26, 0.9); g.fillStyle = css(c); g.fillRect(0, y + (i / N) * rh, W, rh / N + 0.3); }
      g.fillStyle = 'rgba(255,230,180,.28)'; g.fillRect(0, y, W, 0.8);
      const sg = g.createLinearGradient(0, y + rh, 0, y + rh + rh * 2); sg.addColorStop(0, 'rgba(0,0,0,.55)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(0, y + rh, W, rh * 2);
    };
    rail(y0, 0); rail(c0, 1); done(cv);
  });
  return jobs;
}

const erf = (x) => { const v = Math.abs(x); const t = 1 / (1 + 0.3275911 * v); return Math.sign(x) * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-v * v)); };
/** One soft shadow of a w x h box, drawn once: the blur of a box is a product of two erf curves, so no canvas filter is needed. The canvas grows by pad all round. Returns pad. */
function paintShadow(cv, w, h, sig, amp, q, skip, seed) {
  const pad = Math.ceil(sig * 3.2); const cw = Math.max(1, Math.round((w + 2 * pad) * q)), ch = Math.max(1, Math.round((h + 2 * pad) * q)); cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d'); const im = g.createImageData(cw, ch); const D = im.data; const R = rng(seed); const k = 1 / (sig * Math.SQRT2); const ex = new Float32Array(cw), ey = new Float32Array(ch);
  for (let x = 0; x < cw; x++) { const u = (x + 0.5) / q - pad; ex[x] = 0.5 * (erf(u * k) - erf((u - w) * k)); }
  for (let y = 0; y < ch; y++) { const u = (y + 0.5) / q - pad; ey[y] = 0.5 * (erf(u * k) - erf((u - h) * k)); }
  const x0 = Math.round((pad + skip) * q), x1 = Math.round((pad + w - skip) * q), y0 = Math.round((pad + skip) * q), y1 = Math.round((pad + h - skip) * q);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    if (x > x0 && x < x1 && y > y0 && y < y1) { x = x1 - 1; continue; }       // under the frame, nobody sees it
    const a = amp * ex[x] * ey[y]; if (a < 0.003) continue; const i = (y * cw + x) * 4; D[i] = 0; D[i + 1] = 5; D[i + 2] = 3; D[i + 3] = clamp(a * 255 + R() - 0.5, 0, 255);
  }
  g.putImageData(im, 0, 0); return pad;
}
/** The wall beside the lit frame: a warm halo that fades out over m (about half a frame), a little weaker the further it falls from the lamp. */
function paintPool(cv, w, h, m, top, col, seed) {
  const q = 0.4; const cw = Math.max(1, Math.round((w + 2 * m) * q)), ch = Math.max(1, Math.round((h + m + top) * q)); cv.width = cw; cv.height = ch;
  const g = cv.getContext('2d'); const im = g.createImageData(cw, ch); const D = im.data; const R = rng(seed); const c = col.map((v) => Math.round(clamp(v, 0, 1) * 255));
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const u = (x + 0.5) / q - m, v = (y + 0.5) / q - top; const dx = Math.max(0, -u, u - w), dy = Math.max(0, -v, v - h); const t = Math.hypot(dx, dy) / m;
    const f = clamp((1 - t) / 0.45, 0, 1); const a = 0.82 * Math.exp(-3.4 * t * t) * f * f * (3 - 2 * f) * (1 - 0.5 * clamp(v / (h + m), 0, 1)); const i = (y * cw + x) * 4; D[i] = c[0]; D[i + 1] = c[1]; D[i + 2] = c[2]; D[i + 3] = clamp(a * 255 + R() * 1.4 - 0.7, 0, 255);
  }
  g.putImageData(im, 0, 0);
}
// ---------- the part ----------
// Seven settings: image, title, wall, count, frames, bright, lit. The eighth, gap (px between the frames, 6 to 48, 22 by default), is an option: it is the house rule of the hang,
// so it moves to the options object (a page can still pass it) and no longer takes a slot in the panel.
export function mount(root, options = {}) {
  const first = root.querySelector(`.${P}__first`); const titleEl = root.querySelector('[data-text="title"]'); const tpl = root.querySelector(`.${P}__set`); const live = root.querySelector(`.${P}__live`);
  const set = [...tpl.querySelectorAll('img')].map((im) => ({ src: im.getAttribute('src'), alt: im.alt, title: '', focus: im.dataset.focus.split(',').map(Number), size: im.dataset.size.split('x').map(Number) }));
  let o = { wall: '#2f6b4f', count: 10, gap: 22, frames: FRAMES[0], bright: 50, lit: 1, ...options };
  const room = document.createElement('div'); room.className = `${P}__room`; root.append(room);
  const mk = (tag, cls, parent) => { const e = document.createElement(tag); e.className = `${P}__${cls}`; if (parent) parent.append(e); return e; };
  const wallCv = mk('canvas', 'wall', room); const gdn = mk('i', 'gdn', room); const gup = mk('i', 'gup', room); const pools = mk('div', 'pools', room); const shadows = mk('div', 'shadows', room);
  const list = mk('ul', 'pics', room); list.setAttribute('role', 'list'); list.setAttribute('aria-label', 'Pictures on the wall'); const glows = mk('div', 'glows', room); const plates = mk('div', 'plates', room);
  const plateEls = [0, 1].map(() => { const p = mk('div', 'plate', plates); const c = mk('canvas', 'plate-bg', p); const t = mk('span', 'plate-text', p); return { p, c, t, key: '' }; }); let plateAt = 0;

  let lastTitle = titleEl ? titleEl.textContent.trim() : '', W = 0, H = 0, d = 1, items = [], rects = [], cur = 0, ro = null, raf = 0, entered = false, destroyed = false, rails = null, shade = [0, 0, 0], litRgb = [0, 0, 0], poolRgb = [0, 0, 0], wallKey = '';
  const jobs = new Map(); const els = []; const imgs = new Map(); const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches; const timers = [];
  const dur = (ms) => (reduce() ? Math.min(ms, 150) : ms);

  // -- jobs: anything that takes long is cut into slices of a few milliseconds
  const pump = () => { raf = 0; if (!vis) return; const t0 = performance.now(); for (const [k, fn] of jobs) { jobs.delete(k); fn(); if (performance.now() - t0 > 7) break; } if (jobs.size) raf = requestAnimationFrame(pump); else if (!entered) maybeEnter(); };
  const job = (key, fn) => { jobs.delete(key); jobs.set(key, fn); if (!raf && !destroyed && vis) raf = requestAnimationFrame(pump); };
  let vis = true; const io = new IntersectionObserver((es) => { vis = es[es.length - 1].isIntersecting; if (vis && jobs.size && !raf && !destroyed) raf = requestAnimationFrame(pump); }); io.observe(root);

  // -- pictures
  const url = (src, need) => (need <= 720 && set.some((x) => x.src === src) ? src.replace(/\.webp$/, '-800.webp') : src);
  const getImg = (src) => { let r = imgs.get(src); if (!r) { const im = new Image(); im.crossOrigin = 'anonymous'; r = { im, ok: false }; im.onload = () => { r.ok = true; if (destroyed) return; items.forEach((it) => { if (it.url === src) queueDraw(it.id); }); }; im.src = src; imgs.set(src, r); } return r; };
  const detail = (base, j) => {
    const [iw, ih] = base.size; const a = DETAIL_A[j % 10]; const z = DETAIL_Z[j % 10]; const an = j * 2.399; const rad = 0.06 + (j % 5) * 0.05; const fx = base.focus[0] + Math.cos(an) * rad * 1.6, fy = base.focus[1] + Math.sin(an) * rad * 1.3;
    let cw = Math.sqrt((iw * ih / z) * a), ch = cw / a; if (ch > ih) { ch = ih; cw = ch * a; } if (cw > iw) { cw = iw; ch = cw / a; }
    return { ...base, crop: [clamp(fx * iw - cw / 2, 0, iw - cw), clamp(fy * ih - ch / 2, 0, ih - ch), cw, ch], title: '', alt: `${base.alt} A detail of the picture.` };
  };
  const sources = (n) => {
    const src = first.getAttribute('src') || ''; const known = set.find((s) => src.endsWith(s.src.slice(s.src.lastIndexOf('/'))) || src.replace(/-800\.webp$/, '.webp') === s.src);
    const words = (t) => String(t || '').split(/\s+/).filter(Boolean); const said = words(titleEl ? titleEl.textContent : ''); const alt = words(first.alt); const stranger = !known;
    const title = said.length ? said.slice(0, 3).join(' ') : alt.length && alt.length <= 3 ? alt.join(' ') : '';   // plates carry the page's own words, never ours
    const nw = first.naturalWidth, nh = first.naturalHeight; const size = nw > 0 ? [nw, nh] : known ? known.size : [1600, 1200];
    const head = { src, alt: first.alt || 'A picture', title, focus: known ? known.focus : [0.5, 0.5], size };
    const base = stranger ? [head] : [head, ...set.filter((s) => s !== known)];
    return Array.from({ length: n }, (_, k) => { const b = base[k % base.length]; const full = { ...b, crop: [0, 0, b.size[0], b.size[1]] }; return k < base.length ? full : detail(b, k - base.length + 1); });
  };
  const capFor = () => clamp(Math.round((W * H) / 20000), 3, 24);

  // -- layout
  const kindFor = (i) => { const f = FRAMES.indexOf(o.frames); return f <= 0 ? CYCLE[i % CYCLE.length] : [0, 1, 2][f - 1]; };
  const make = (id) => {
    const li = mk('li', 'pic', list); const art = mk('canvas', 'art', li); const dim = mk('i', 'dim', li); const fall = mk('i', 'fall', li); const shine = mk('i', 'shine', li);
    const ed = ['l', 'r', 't', 'b'].map((k) => mk('i', `ed-${k}`, li)); const gleam = mk('canvas', 'gleam', li);
    const lamp = mk('canvas', 'lamp', li); const lampb = mk('canvas', 'lamp', li); const fil = mk('i', 'fil', li); const btn = mk('button', 'hit', li); btn.type = 'button';
    const pool = mk('canvas', 'pool', pools); const sh = mk('i', 'sh', shadows); const c1 = mk('canvas', 'sh-a', sh); const c2 = mk('canvas', 'sh-b', sh); const glow = mk('i', 'glow', glows);
    btn.addEventListener('click', () => pick(id, true)); btn.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && id !== cur) fade(fil, 0.3, 220); }); btn.addEventListener('pointerleave', () => { if (id !== cur) fade(fil, 0, 400); });
    li.style.opacity = 0; const e = { li, art, dim, fall, shine, ed, gleam, lamp, lampb, fil, btn, pool, sh, c1, c2, glow, on: false }; els[id] = e; return e;
  };
  const boxOf = (el) => { const b = el._b; if (!b) return null; const m = new DOMMatrix(getComputedStyle(el).transform); return { x: b.x + m.e, y: b.y + m.f, w: b.w * m.a, h: b.h * m.d }; };
  const place = (el, b, move, ms, delay) => {
    const from = move ? boxOf(el) : null; if (el._a) { el._a.cancel(); el._a = null; }
    Object.assign(el.style, { left: `${b.x}px`, top: `${b.y}px`, width: `${b.w}px`, height: `${b.h}px` }); el._b = b;
    if (from && (Math.abs(from.x - b.x) > 0.5 || Math.abs(from.y - b.y) > 0.5 || Math.abs(from.w - b.w) > 0.5 || Math.abs(from.h - b.h) > 0.5)) {
      el._a = el.animate([{ transform: `translate(${from.x - b.x}px,${from.y - b.y}px) scale(${from.w / b.w},${from.h / b.h})` }, { transform: 'none' }], { duration: ms, delay, easing: EASE, fill: 'backwards' });
    }
  };
  const fade = (el, to, ms, delay = 0, flick = false) => {
    const from = +getComputedStyle(el).opacity; if (el._f) { el._f.cancel(); el._f = null; }
    el.style.opacity = to; if (from === to && !flick) return;
    const rm = reduce(); const fl = flick && !rm;
    const keys = fl ? [{ opacity: 0, offset: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 0.7, offset: 0.64 }, { opacity: 1, offset: 0.8 }, { opacity: to, offset: 1 }] : [{ opacity: from }, { opacity: to }];
    el._f = el.animate(keys, { duration: fl ? 360 : dur(ms), delay: rm ? 0 : delay, easing: fl ? 'linear' : 'cubic-bezier(.3,0,.4,1)', fill: 'backwards' });
  };

  function layout(animate) {
    if (!W || !H) return;
    const n = Math.min(clamp(Math.round(+o.count || 10), 3, 24), capFor()); const src = sources(n);
    rails = railsOf(H); const area = Math.sqrt((W * H) / (1440 * 900)); const gpx = clamp(+o.gap || 22, 4, 60) * clamp(area, 0.3, 1.5);
    const A = src.map((s, i) => { const kind = kindFor(i); s.kind = kind; s.artA = s.crop[2] / s.crop[3]; return outerAspect(s.artA, KINDS[kind].f); });
    const sol = solve(A, W, H, gpx, rails); if (!sol) return;
    const old = items; items = src.map((s, i) => {
      const r = sol.rects[i]; const q = KINDS[s.kind].f + MQ; const m = Math.min(r[2], r[3]) / (1 + 2 * q);
      return { ...s, id: i, x: r[0], y: r[1], w: r[2], h: r[3], fw: KINDS[s.kind].f * m, mw: MQ * m };
    });
    rects = sol.rects; cur = clamp(Math.round(+o.lit || 1) - 1, 0, n - 1); const step = Math.min(46, 480 / n);
    items.forEach((it, i) => {
      const e = els[i] || make(i); const was = e.on; e.on = true; e.li.hidden = false; e.sh.hidden = false; e.pool.hidden = false; e.glow.hidden = false; e.li.style.display = '';
      const mv = animate && was && !reduce(); const ms = 620, delay = i * (step / 2);
      const lamp = lampGeo(it); it.lamp = lamp;
      place(e.li, { x: it.x, y: it.y, w: it.w, h: it.h }, mv, ms, delay); place(e.sh, { x: it.x, y: it.y, w: it.w, h: it.h }, mv, ms, delay);
      const pm = Math.round(clamp(it.w * 0.5, 48, 240)), pt = Math.round(lamp.lh + lamp.st + pm * 0.7); it.pm = pm; it.pt = pt; place(e.pool, { x: it.x - pm, y: it.y - pt, w: it.w + 2 * pm, h: it.h + pm + pt }, mv, ms, delay);
      const gw = lamp.lw * 2.1, gh = lamp.lw * 0.9; place(e.glow, { x: it.x + it.w / 2 - gw / 2, y: it.y - lamp.st - lamp.lh * 0.3 - gh / 2, w: gw, h: gh }, mv, ms, delay);
      const eg = Math.max(3, it.fw * 1.05); e.ed.forEach((x, k) => { x.style.cssText = k < 2 ? `${k ? 'right' : 'left'}:0;top:0;bottom:0;width:${eg}px` : `${k === 3 ? 'bottom' : 'top'}:0;left:0;right:0;height:${eg}px`; });
      e.lamp.style.cssText = e.lampb.style.cssText = `left:${it.w / 2 - lamp.lw / 2 - 1}px;top:${-(lamp.lh + lamp.st)}px;width:${lamp.lw + 2}px;height:${lamp.lh + lamp.st + 1}px`;
      e.fil.style.cssText = `left:${it.w / 2 - lamp.lw * 0.4}px;top:${-lamp.st - lamp.lh * 0.42}px;width:${lamp.lw * 0.8}px;height:${Math.max(1.6, lamp.lh * 0.3)}px`; e.fil.style.opacity = e.fil._o ?? 0;
      e.btn.tabIndex = i === cur ? 0 : -1; if (i === cur) e.btn.setAttribute('aria-current', 'true'); else e.btn.removeAttribute('aria-current');
      e.btn.setAttribute('aria-label', `${it.title ? `${it.title}. ` : ''}${it.alt} Picture ${i + 1} of ${n}.`);
      const old2 = old[i]; const key = `${it.w}x${it.h}|${it.kind}|${it.crop.join(',')}|${d}|${it.src}`; if (!old2 || old2._k !== key) { it._k = key; queueDraw(i); } else it._k = key;
      it.url = url(it.src, (it.w - 2 * (it.fw + it.mw)) * d);
      if (!was) { e.li.style.opacity = 1; if (entered && !reduce()) e.li.animate([{ opacity: 0, transform: 'translateY(10px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 520, delay: delay + 240, easing: EASE, fill: 'backwards' }); else if (entered) e.li.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150 }); }
    });
    for (let i = n; i < els.length; i++) { const e = els[i]; if (!e || !e.on) continue; e.on = false; const gone = () => { if (!e.on) { e.li.style.display = 'none'; e.sh.hidden = e.pool.hidden = e.glow.hidden = true; } }; e.li.style.opacity = 0; fade(e.fil, 0, 120); e.li.animate([{ opacity: 1 }, { opacity: 0 }], { duration: dur(220) }).onfinish = gone; e.sh.hidden = true; e.pool.hidden = true; e.glow.hidden = true; fade(e.pool, 0, 0); fade(e.glow, 0, 0); }
    litAll(false); platePlace();
  }
  function lampGeo(it) { const lw = clamp(it.w * 0.4, 18, 150), lh = clamp(it.w * 0.026, 4, 11), st = clamp(lh * 1.15, 4, 10); return { lw, lh, st }; }
  function queueDraw(i) {
    job(`f${i}`, () => {
      const it = items[i], e = els[i]; if (!it || !e || !e.on) return; const r = getImg(it.url);
      paintFrame(e.art, { ...it, id: i }, r.ok ? r.im : null, d, e.gleam); paintLamp(e.lamp, it.lamp.lw, it.lamp.lh, it.lamp.st, d, false); paintLamp(e.lampb, it.lamp.lw, it.lamp.lh, it.lamp.st, d, true);
    });
    job(`s${i}`, () => {                                    // two soft shadows, tight and wide; the light swings them by transform
      const it = items[i], e = els[i]; if (!it || !e || !e.on) return; const s = Math.min(it.w, it.h); const skip = s * 0.12 * 1.2 + 2;
      [[e.c1, clamp(s * 0.006 + 0.8, 0.8, 3.2), 0.8, 1], [e.c2, s * 0.035 + 5, 0.78, 0.5]].forEach(([c, sig, amp, q], k) => { const pad = paintShadow(c, it.w, it.h, sig, amp, q, skip, i * 13 + k); Object.assign(c.style, { left: `${-pad}px`, top: `${-pad}px`, width: `${it.w + 2 * pad}px`, height: `${it.h + 2 * pad}px` }); });
    });
    queuePool(i);
  }
  function queuePool(i) { job(`p${i}`, () => { const it = items[i], e = els[i]; if (!it || !e || !e.on) return; paintPool(e.pool, it.w, it.h, it.pm, it.pt, poolRgb, i + 5); }); }

  // -- light
  const dimBase = () => 0.88 - 0.64 * (clamp(+o.bright, 0, 100) / 100);
  const spill = (i) => { if (i === cur) return 1; const a = rects[cur], b = rects[i]; if (!a || !b) return 0; const dx = a[0] + a[2] / 2 - b[0] - b[2] / 2, dy = a[1] + a[3] / 2 - b[1] - b[3] / 2; const dd = Math.hypot(dx, dy) / Math.hypot(a[2], a[3]); return 0.62 * Math.exp(-Math.pow(dd / 1.15, 2)); };
  function litAll(switching, entry) {
    const base = dimBase(); const b = clamp(+o.bright, 0, 100) / 100;
    fade(gdn, b < 0.5 ? ((0.5 - b) / 0.5) * 0.72 : 0, 300); fade(gup, b > 0.5 ? (b - 0.5) / 0.5 : 0, 300);
    const L = rects[cur]; const lampX = L ? L[0] + L[2] / 2 : 0, lampY = L ? L[1] - 6 : 0, z = L ? Math.min(L[2], L[3]) * 0.5 : 1;
    items.forEach((it, i) => {
      const e = els[i]; const s = spill(i); const on = i === cur; const was = e._lit === true; e._lit = on; const ign = on && !was;
      const slow = !on && was ? 900 : 600; const delay = entry && on ? 1000 : 0;
      fade(e.dim, on ? 0 : base * (1 - s), on ? 260 : slow, delay); fade(e.fall, on ? 1 : 0, on ? 200 : slow, delay, ign); fade(e.shine, on ? 1 : s * 0.3, on ? 200 : slow, delay, ign);
      fade(e.lampb, on ? 1 : s * 0.45, on ? 180 : slow, delay, ign); fade(e.fil, on ? 1 : 0, on ? 180 : slow, delay, ign); fade(e.glow, on ? 1 : 0, on ? 180 : slow, delay, ign); fade(e.pool, on ? 1 : 0, on ? 420 : slow, delay);
      fade(e.gleam, on ? 1 : s * 0.3, on ? 200 : slow, delay, ign);
      const vx = lampX - it.x - it.w / 2, vy = lampY - it.y - it.h / 2, vl = Math.hypot(vx, vy) || 1; const ek = Math.min(1, s * 1.5);      // the edges that face the lamp catch it
      [Math.max(0, -vx / vl), Math.max(0, vx / vl), Math.max(0, -vy / vl), Math.max(0, vy / vl)].forEach((wt, k) => fade(e.ed[k], on ? (k === 2 ? 0.45 : 0) : ek * wt, on ? 200 : slow, delay));
      const s0 = Math.min(it.w, it.h); const dx = it.x + it.w / 2 - lampX, dy = it.y + it.h / 2 - lampY; const lim = s0 * 0.12; const f = s0 * 0.02 / z;
      const ox = clamp(dx * f, -lim, lim), oy = clamp(dy * f + s0 * 0.008, s0 * 0.006, lim * 1.2);
      glide(e.c1, ox * 0.5, oy * 0.5, switching ? 700 : 0); glide(e.c2, ox, oy, switching ? 700 : 0);
    });
  }
  const glide = (el, x, y, ms) => {
    const from = el._g ? new DOMMatrix(getComputedStyle(el).transform) : null; if (el._ga) { el._ga.cancel(); el._ga = null; } el._g = 1; el.style.transform = `translate(${x}px,${y}px)`;
    if (from && ms && !reduce() && (Math.abs(from.e - x) > 0.3 || Math.abs(from.f - y) > 0.3)) el._ga = el.animate([{ transform: `translate(${from.e}px,${from.f}px)` }, { transform: `translate(${x}px,${y}px)` }], { duration: ms, easing: 'cubic-bezier(.3,.7,.2,1)' });
  };

  // -- plates: a small brass label screwed to the foot of the lit frame
  function platePlace() {
    const it = items[cur]; const pe = plateEls[plateAt]; const other = plateEls[1 - plateAt]; if (!it) return;
    const text = it.title; const size = clamp(W * 0.0165, 15, 24); const ph = Math.round(size + 10); const key = `${cur}|${text}|${it.x}|${it.y}|${it.w}|${it.h}|${size}`;
    if (!text || it.w < 100) { fade(pe.p, 0, 160); fade(other.p, 0, 160); return; }
    if (pe.key === key && +pe.p.style.opacity === 1) return;
    const swap = pe.key && pe.key !== key; const use = swap ? other : pe; if (swap) { plateAt = 1 - plateAt; fade(pe.p, 0, 160); }
    const tx = use.t; tx.textContent = text; tx.style.fontSize = `${size}px`; const g = document.createElement('canvas').getContext('2d'); g.font = `600 ${size}px Newsreader, serif`; const tw = g.measureText(text).width + text.length * size * 0.06;
    const pw = Math.round(clamp(tw + 30, 60, it.w - 8)); use.p.style.cssText = `width:${pw}px;height:${ph}px;left:${Math.round(clamp(it.x + it.w / 2 - pw / 2, Math.max(it.x + 4, 6), Math.max(6, Math.min(it.x + it.w - pw - 4, W - pw - 6))))}px;top:${Math.round(Math.min(it.y + it.h - ph + 8, H - ph - 2))}px;font-size:${size}px`; use.p.style.opacity = use.p.style.opacity || 0;
    paintPlate(use.c, pw, ph, d); use.key = key; if (entered) fade(use.p, 1, 220, swap ? 140 : 0); else use.p.style.opacity = 0;
    if (document.fonts && !document.fonts.check(`600 ${size}px Newsreader`, text)) document.fonts.load(`600 ${size}px Newsreader`, text).then(() => { if (!destroyed) { plateEls.forEach((p) => { p.key = ''; }); platePlace(); } });
  }

  // -- choosing
  function pick(i, own) {
    const n = items.length; i = clamp(i, 0, n - 1); if (i === cur) return; cur = i; o.lit = i + 1;
    list.querySelectorAll('button').forEach((b, k) => { b.tabIndex = k === i ? 0 : -1; if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    litAll(true); platePlace(); live.textContent = `${items[i].title || `Picture ${i + 1}`}. Picture ${i + 1} of ${n}, lit.`;
    if (own) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { lit: i + 1 }, own: true } }));
  }
  const arrow = (key) => {
    const c = rects[cur]; if (!c) return cur; const cx = c[0] + c[2] / 2, cy = c[1] + c[3] / 2; let best = -1, bs = 1e9;
    rects.forEach((r, i) => { if (i === cur || i >= items.length) return; const dx = r[0] + r[2] / 2 - cx, dy = r[1] + r[3] / 2 - cy; const ok = key === 'ArrowRight' ? dx > 3 : key === 'ArrowLeft' ? dx < -3 : key === 'ArrowDown' ? dy > 3 : dy < -3; if (!ok) return; const along = key === 'ArrowRight' || key === 'ArrowLeft' ? Math.abs(dx) + 2.4 * Math.abs(dy) : Math.abs(dy) + 2.4 * Math.abs(dx); if (along < bs) { bs = along; best = i; } });
    return best >= 0 ? best : (cur + (key === 'ArrowLeft' || key === 'ArrowUp' ? items.length - 1 : 1)) % items.length;
  };
  const onKey = (e) => { if (/^Arrow/.test(e.key)) { e.preventDefault(); pick(arrow(e.key), true); } else if (e.key === 'Home') { e.preventDefault(); pick(0, true); } else if (e.key === 'End') { e.preventDefault(); pick(items.length - 1, true); } else return; const b = list.querySelectorAll('button')[cur]; if (b) b.focus({ preventScroll: true }); };
  list.addEventListener('keydown', onKey);

  // -- wall, colours, size
  function colours() {
    litRgb = hexRgb(o.wall); shade = litRgb.map((v, i) => v * SHADE[i]); const k = `${o.wall}|${W}|${H}|${d}`; if (k === wallKey) return; wallKey = k;
    const cc = litRgb.map((v, i) => { const s = shade[i] / 255, l = v / 255; return (l - s) / (1 - s); });
    poolRgb = cc.map((v, i) => v * 0.5 + [0.62, 0.42, 0.18][i] * 0.5); items.forEach((it) => queuePool(it.id)); gup.style.background = css(cc.map((v) => v * 255)); room.style.background = css(shade.map((v) => v * 0.5));
    if (!W || !H) return; rails = railsOf(H);
    paintWall(W, H, d, shade, rails, (cv) => { if (destroyed) return; wallCv.width = cv.width; wallCv.height = cv.height; wallCv.getContext('2d').drawImage(cv, 0, 0); }).forEach((fn, i) => job(`w${i}`, fn));
  }
  const relayoutSoon = () => { job('layout', () => layout(true)); };
  function measure() {
    const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return; const dpr = Math.min(2, window.devicePixelRatio || 1); let dd = dpr; if (w * h * dd * dd > 6.5e6) dd = Math.max(1, Math.sqrt(6.5e6 / (w * h)));
    if (w === W && h === H && dd === d) return; const resized = !!W; W = w; H = h; d = dd; room.style.width = `${w}px`; room.style.height = `${h}px`; wallCv.style.width = `${w}px`; wallCv.style.height = `${h}px`;
    colours(); if (resized) layout(false); else job('layout', () => layout(false));
  }

  // -- coming in: the room is dark, the wall appears, the pictures hang in one after another, then the lamp comes on
  function maybeEnter() {
    if (entered || !items.length) return; const ready = items.every((it) => getImg(it.url).ok); if (!ready && performance.now() - t0 < 1400) { timers.push(setTimeout(() => { if (!destroyed) maybeEnter(); }, 120)); return; }
    entered = true; room.style.visibility = 'visible'; platePlace(); run();
  }
  function run() {
    const step = Math.min(50, 520 / Math.max(1, items.length)); const rm = reduce();
    wallCv.animate([{ opacity: 0 }, { opacity: 1 }], { duration: rm ? 150 : 700, easing: 'ease-out' });
    [gdn, gup].forEach((e) => e.animate([{ opacity: 0 }, { opacity: +e.style.opacity || 0 }], { duration: rm ? 150 : 700 }));
    const order = items.map((_, i) => i).sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur));
    order.forEach((i, r) => { const e = els[i]; const dl = rm ? 0 : 220 + r * step; for (const el of [e.li, e.sh]) el.animate(rm ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: rm ? 150 : 560, delay: dl, easing: EASE, fill: 'backwards' }); });
    litEntry(); fade(plateEls[plateAt].p, 1, 300, 1300);
  }
  function litEntry() { items.forEach(({ id: i }) => { const e = els[i]; e._lit = false; if (i === cur) [e.fall, e.shine, e.gleam, e.lampb, e.fil, e.glow, e.pool, ...e.ed].forEach((x) => { if (x._f) x._f.cancel(); x.style.opacity = 0; }); }); litAll(false, true); items.forEach(({ id: i }) => { const e = els[i]; if (i === cur) e.dim.animate([{ opacity: dimBase() }, { opacity: 0 }], { duration: reduce() ? 150 : 260, delay: reduce() ? 0 : 1000, fill: 'backwards' }); }); }
  const t0 = performance.now();
  room.style.visibility = 'hidden';

  let rafM = 0; ro = new ResizeObserver(() => { cancelAnimationFrame(rafM); rafM = requestAnimationFrame(measure); }); ro.observe(root);
  const onFirst = () => { if (!destroyed) relayoutSoon(); }; first.addEventListener('load', onFirst);
  const onFonts = () => { if (!destroyed) plateEls.forEach((p) => { p.key = ''; }), platePlace(); }; if (document.fonts) document.fonts.addEventListener('loadingdone', onFonts);
  measure();

  return {
    update(next) {
      const prev = o; o = { ...o, ...next }; const t = titleEl ? titleEl.textContent.trim() : ''; const titled = t !== lastTitle; lastTitle = t;
      if (o.wall !== prev.wall) colours();
      if (+o.bright !== +prev.bright) litAll(false);
      const hang = +o.count !== +prev.count || +o.gap !== +prev.gap || o.frames !== prev.frames || titled;
      if (hang) job('layout', () => layout(entered)); else if (+o.lit !== +prev.lit) pick(clamp(Math.round(+o.lit) - 1, 0, items.length - 1), false); else job('layout', () => layout(false));
    },
    replay() { if (!entered) return; room.querySelectorAll('*').forEach((e) => e.getAnimations && e.getAnimations().forEach((a) => a.cancel())); run(); },
    destroy() {
      destroyed = true; cancelAnimationFrame(raf); cancelAnimationFrame(rafM); timers.forEach(clearTimeout); ro.disconnect(); io.disconnect(); first.removeEventListener('load', onFirst); if (document.fonts) document.fonts.removeEventListener('loadingdone', onFonts);
      imgs.forEach((r) => { r.im.onload = null; }); imgs.clear(); jobs.clear(); room.remove();
    },
  };
}
