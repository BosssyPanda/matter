const SETS = {
 Workwear: { R: '#DD3A22', C: '#F2E8CB', G: '#3F9D54', Y: '#F3C12E', S: '#62AEE3', N: '#162244', K: '#0A1230' },
 Harbour: { R: '#E8553A', C: '#EEF0E4', G: '#2FA38F', Y: '#F6D35B', S: '#8CC4EB', N: '#10203F', K: '#07122A' },
 Sorbet: { R: '#F06C8A', C: '#FFF1DD', G: '#6CCB9D', Y: '#FFD866', S: '#A9A0F0', N: '#1C2147', K: '#0E1030' },
};
const DESIGN = ['CRRN', 'RCCY', 'YGNN', 'SCNN', 'GYCC', 'NRYC', 'CGGN', 'YRNN'];
/** Felt, border, name, job as thread-set letters; an ink that would vanish is swapped for cream or navy. */
function design(i, set) {
 const d = [...DESIGN[i % DESIGN.length]];
 for (const j of [2, 3]) { if (d[j] === 'N') d[j] = 'K'; if (ctr(set, d[0], d[j]) < (j === 2 ? 3.4 : 4.6)) d[j] = ctr(set, d[0], 'C') > ctr(set, d[0], 'K') ? 'C' : 'K'; }
 return d;
}
const lumOf = (set, ch) => lin(hex(set[ch])).reduce((s, v, j) => s + v * [0.2126, 0.7152, 0.0722][j], 0);
const ctr = (set, a, b) => (Math.max(lumOf(set, a), lumOf(set, b)) + 0.05) / (Math.min(lumOf(set, a), lumOf(set, b)) + 0.05);
/** The three thread colours of a sign; one that would vanish on the felt is swapped for cream or black-blue. */
const signInk = (kind, felt, set) => [...SIGNS[kind]].map((ch) => (ctr(set, felt, ch) < 1.9 ? (ctr(set, felt, 'C') > ctr(set, felt, 'K') ? 'C' : 'K') : ch));
const KINDS = { oval: 0, round: 0, shield: 1, bar: 2 };
const UNIT = { oval: [143, 94], round: [108, 108], shield: [103, 125], bar: [180, 58] };
const SIGNS = { citrus: 'YCR', gear: 'CYR', leaf: 'CYK', flame: 'RYC', drop: 'SCK', star: 'YCR' };
const MIXED = ['oval', 'shield', 'round', 'bar', 'oval', 'round', 'shield', 'bar'];
const TILT = [-2.2, 1.6, -1.1, 2.4, -1.7, 1.2, -2.0, 0.9];
const NAME_FACE = '"Tilt Warp", sans-serif';
const JOB_FACE = '"Familjen Grotesk", sans-serif';
const SAMPLE = 'Your name: Your job: citrus | Second name: Their job | Third name: Another job: gear | Fourth name: A short job | Fifth name: One more job: leaf | Sixth name: Last job';
const MAXP = 8;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); const n = m ? parseInt(m[1], 16) : 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lin = (c) => c.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
/** Layout size (getBoundingClientRect would give the animated size). */
const boxOf = (el) => { const c = getComputedStyle(el); return { w: parseFloat(c.width) || el.offsetWidth, h: parseFloat(c.height) || el.offsetHeight }; };
function parsePeople(text) {
 const out = [];
 for (const chunk of String(text ?? '').split(/\||\n/)) {
  const parts = chunk.split(':').map((s) => s.trim());
  if (!parts[0]) continue;
  const sign = Object.keys(SIGNS).find((q) => (parts[2] || '').toLowerCase().includes(q)) || '';
  out.push({ name: parts[0].slice(0, 60), job: (parts[1] || '').slice(0, 60), sign });
  if (out.length >= MAXP) break;
 }
 return out;
}
function plan(W, H, people, o, lock) {
 const size = clamp((o.size ?? 100) / 100, 0.7, 1.25);
 const wide = W >= 700 && W / H >= 1.25, tall = !wide && H >= 520 && H / W > 0.9;
 const room = { seams: [], pocket: null, x0: 0, x1: W, y0: 18, y1: H - 18 };
 if (wide) {
  const sp = clamp(Math.min(W * 0.2 / 190, H * 0.55 / 200), 0.62, 1.15); const pw = 190 * sp, ph = 200 * sp;
  room.pocket = [W - pw * 0.88, Math.max(26, H * 0.1), pw, ph, sp];
  room.seams = [Math.max(14, W * 0.045), room.pocket[0] - 30 * sp]; room.x0 = room.seams[0] + 34; room.x1 = room.seams[1] - 30;
 } else if (tall) {
  const sp = clamp(W * 0.5 / 190, 0.6, 1.05); const pw = 190 * sp, ph = 200 * sp;
  room.pocket = [W * 0.5 - pw / 2, H - ph * 0.86, pw, ph, sp];
  room.seams = [Math.max(10, W * 0.05), W - Math.max(10, W * 0.05)]; room.x0 = room.seams[0] + 22; room.x1 = room.seams[1] - 22; room.y1 = room.pocket[1] - 30;
 } else {
  if (W < 300 || H < 200) { room.x0 = 5; room.x1 = W - 5; room.y0 = 5; room.y1 = H - 5; } else { const m = W < 420 ? 8 : W * 0.04; room.seams = [m, W - m]; room.x0 = m + 20; room.x1 = W - m - 20; }
 }
 const aw = Math.max(20, room.x1 - room.x0), ah = Math.max(20, room.y1 - room.y0);
const cap = 1.14 * size, gx = 30, gy = 30, clipped = (p, strict) => { const c = contents(p); return c.nm.lines.some((l) => l.endsWith('…')) || !!c.jb?.lines.some((l) => l.endsWith('…')) || !!(strict && p.job && !c.jb); };
 const fresh = (set) => {
  const n = set.length, tries = [[]], cands = [];
  for (let c = 1; c < n; c++) tries.push([c]);
  for (let c = 1; c < n; c++) for (let d = c + 1; d < n; d++) tries.push([c, d]);
  for (const cuts of tries) {
   const rows = []; let a = 0; for (const c of [...cuts, n]) { rows.push(set.slice(a, c)); a = c; }
   if (rows.some((r) => !r.length)) continue;
   const rw = rows.map((r) => r.reduce((q, p) => q + p.hw * 2, 0) + gx * (r.length - 1)), rh = rows.map((r) => Math.max(...r.map((p) => p.hh * 2)));
   const th = rh.reduce((q, v) => q + v, 0) + gy * (rows.length - 1);
   cands.push({ s: Math.min(aw / Math.max(...rw), ah / th, cap), rows, rh, th });
  }
  return cands.sort((a, b) => b.s - a.s).slice(0, 10);
 };
 const lay = ({ s: sc, rows, rh, th }, strict) => {
  const out = []; let y = room.y0 + (ah - th * sc) / 2;
  rows.forEach((r, ri) => {
   const w = r.reduce((q, p) => q + p.hw * 2, 0) * sc + gx * sc * (r.length - 1); let x = room.x0 + (aw - w) / 2;
   for (const p of r) {
    const slack = (rh[ri] - p.hh * 2) * sc, dy = slack * (0.5 + 0.38 * Math.sin(p.i * 2.1 + 0.6)); let q = { ...p, hw: p.hw * sc, hh: p.hh * sc, cx: x + p.hw * sc, cy: y + dy + p.hh * sc, rot: TILT[p.i] * Math.PI / 180 };
    if (clipped(q, strict) && q.sign) { const d = { ...q, sign: '' }; if (!clipped(d, strict)) q = d; }
    out.push(q); x += p.hw * 2 * sc + gx * sc;
   }
   y += rh[ri] * sc + gy * sc;
  });
  return out;
 };
 const n = people.length;
 if (!lock) for (const only of n === 1 && !/^(Ovals|Rounds|Shields|Bars)$/.test(o.shape) ? ['oval', 'bar', 'round', 'shield'] : [0]) {
  const set = people.map((p, i) => { const kind = only || (o.shape === 'Ovals' ? 'oval' : o.shape === 'Rounds' ? 'round' : o.shape === 'Shields' ? 'shield' : o.shape === 'Bars' ? 'bar' : MIXED[i]); return { ...p, i, kind, hw: UNIT[kind][0], hh: UNIT[kind][1] }; });
  for (const cand of fresh(set)) {
   if (cand.s < 0.6) break;
   const strict = n > 1 && cand.s < cap - 1e-6, out = lay(cand, strict);
   if (!out.some((q) => clipped(q, strict))) return { patches: out, room, W, H, sc: cand.s };
  }
 }
 // Too narrow for the shapes: every person stays, as a small bar with the name alone, and the part grows taller to hold them all.
 room.pocket = null; let best = null;
 for (let cols = 1; cols <= Math.min(n, 4); cols++) {
  const hw = clamp((aw - 12 * (cols - 1)) / cols / 2, 20, 150), rows = []; if (cols > 1 && hw * 2 * cols + 12 * (cols - 1) > aw + 0.5) break;
  people.forEach((p, i) => { let hh = 16, q; for (;; hh += 2) { q = { ...p, i, kind: 'bar', hw, hh, compact: true, sign: '' }; if (!clipped(q) || hh > 80) break; } (rows[Math.floor(i / cols)] ??= []).push(q); });
  const tall = rows.reduce((t, r) => t + Math.max(...r.map((q) => q.hh)) * 2 + 12, -12);
  if (!best || (best.tall > ah && tall < best.tall)) best = { hw, rows, tall, cols };
  if (tall <= ah) break;
 }
 let y = room.y0; const out = [], { hw, rows } = best;
 for (const r of rows) { const rh = Math.max(...r.map((q) => q.hh)) * 2; let x = room.x0 + (aw - (r.length * hw * 2 + (r.length - 1) * 12)) / 2; for (const q of r) { out.push({ ...q, cx: x + hw, cy: y + rh / 2, rot: (TILT[q.i] * Math.PI) / 360 }); x += hw * 2 + 12; } y += rh + 12; }
 const need = y - 12 + (H - room.y1), dy = Math.max(0, (H - need) / 2); for (const q of out) q.cy += dy;
 return { patches: out, room, W, H, sc: 1, compact: true, need };
}
let ruler = null;
const rctx = () => (ruler ??= document.createElement('canvas').getContext('2d'));
function widthOf(txt, size, face, weight, ls) { const c = rctx(); c.font = `${weight} ${size}px ${face}`; let w = 0; for (const ch of txt) w += c.measureText(ch).width + ls * size; return Math.max(0, w - ls * size); }
function wrapText(txt, size, face, weight, ls, tw) {
 const words = txt.split(/\s+/).filter(Boolean), lines = []; let cur = '', broke = false;
 const put = (w) => { broke = true; for (const ch of w) { if (cur && widthOf(cur + ch, size, face, weight, ls) > tw) { lines.push(cur); cur = ''; } cur += ch; } };
 for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (widthOf(t, size, face, weight, ls) <= tw) cur = t; else if (!cur) put(w); else { lines.push(cur); cur = ''; if (widthOf(w, size, face, weight, ls) <= tw) cur = w; else put(w); } }
 if (cur) lines.push(cur); lines.broke = broke; return lines;
}
function fitText(txt, face, weight, ls, tw, th, nMax, nMin, lh = 1.04) {
 for (let s = Math.floor(nMax); s >= nMin; s--) {
  const lines = wrapText(txt, s, face, weight, ls, tw);
  if (!lines.broke && lines.length * s * lh <= th + 0.5 && lines.every((l) => widthOf(l, s, face, weight, ls) <= tw + 0.5)) return { size: s, lines };
 }
 const max = Math.max(1, Math.floor(th / (nMin * lh))); let lines = wrapText(txt, nMin, face, weight, ls, tw);
 if (lines.length > max) { lines = lines.slice(0, max); let l = lines[max - 1]; while (l.length > 1 && widthOf(`${l}…`, nMin, face, weight, ls) > tw) l = l.slice(0, -1); lines[max - 1] = `${l}…`; }
 return { size: nMin, lines };
}
/** Where a patch carries its sign, name and job (px from its centre). */
function contents(p) {
 const { hw, hh, kind } = p, sg = !!p.sign && !p.compact, z = {}, Rs = (a) => clamp(a, 34, 50);
 if (p.compact) { z.tx = 0; z.ty = 0; z.tw = 1.7 * hw; z.th = 1.5 * hh; }
 else if (kind === 'bar' || kind === 'oval') {
  const U = hw * (kind === 'bar' ? 0.9 : 0.8), R = Rs(hh * (kind === 'bar' ? 0.62 : 0.42)), l = sg ? -U + 2 * R + hw * 0.07 : -U * 0.84, r = sg ? U : U * 0.84;
  z.tx = (l + r) / 2; z.tw = r - l; z.ty = 0; z.th = hh * 1.2; if (sg) z.pic = [-U + R, 0, R];
 } else if (kind === 'round') { z.tx = 0; z.tw = 1.5 * hw; if (sg) { z.pic = [0, -hh * 0.5, Rs(hh * 0.34)]; z.ty = hh * 0.26; z.th = hh * 0.8; } else { z.ty = 0; z.th = hh * 1.05; } }
 else { z.tx = 0; z.tw = 1.46 * hw; if (sg) { z.pic = [0, -hh * 0.56, Rs(hh * 0.27)]; z.ty = hh * 0.12; z.th = hh * 0.66; } else { z.ty = -hh * 0.17; z.th = hh; } }
 const withJob = p.job && !p.compact && z.th >= 46; let nm, jb = null, reserve = 0;
 for (let it = 0; it < 2; it++) {
  nm = fitText(p.name, NAME_FACE, 400, 0, z.tw, Math.max(14, z.th - reserve), 56, 14);
  if (!withJob) break;
  const jf = clamp(Math.round(nm.size * 0.36), 15, 17); jb = fitText(p.job.toUpperCase(), JOB_FACE, 700, 0.08, z.tw, jf * 2.2, jf, 15, 1.12);
  const need = jb.lines.length * jb.size * 1.12 + jf * 0.5; if (need <= reserve + 0.5) break; reserve = need;
 }
 const nh = nm.lines.length * nm.size * 1.04, jh = jb ? jb.lines.length * jb.size * 1.12 : 0, gap = jb ? jb.size * 0.5 : 0, top = z.ty - (nh + gap + jh) / 2;
 return { ...z, nm, jb, nameTop: top, nh, jobTop: top + nh + gap, jh };
}
function edt(f, w, h) {
 const n = Math.max(w, h), d = new Float32Array(n), v = new Int32Array(n), z = new Float32Array(n + 1), g = new Float32Array(n);
 const run = (len, get, put) => {
  for (let i = 0; i < len; i++) g[i] = get(i);
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < len; q++) { let s; for (;;) { const p = v[k]; s = (g[q] + q * q - (g[p] + p * p)) / (2 * q - 2 * p); if (s <= z[k] && k > 0) { k--; continue; } break; } if (s <= z[k]) { v[k] = q; z[k] = -1e20; z[k + 1] = 1e20; continue; } k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; }
  k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; d[q] = (q - p) * (q - p) + g[p]; }
  for (let i = 0; i < len; i++) put(i, d[i]);
 };
 for (let x = 0; x < w; x++) run(h, (y) => f[y * w + x], (y, val) => { f[y * w + x] = val; });
 for (let y = 0; y < h; y++) run(w, (x) => f[y * w + x], (x, val) => { f[y * w + x] = val; });
}
function blurBox(a, w, h, r) {
 const t = new Float32Array(a.length), n = r * 2 + 1;
 for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[o + x] = s / n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } }
 for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / n; s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
}
const D8 = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], DI = [];
D8.forEach(([x, y], j) => { DI[(y + 1) * 3 + x + 1] = j; });
const frac = (v) => v - Math.floor(v);
const rnd = (a) => frac(Math.sin(a * 12.9898 + 78.233) * 43758.5453);
/** Satin stitch: walk every outline in steps of one thread, send a ray along the inner normal to the opposite edge: that is one thread. */
function satin(lab, w, h, which, P, out, k, sr) {
 const n = w * h, f = new Float32Array(n), ins = (x, y) => x >= 0 && y >= 0 && x < w && y < h && lab[y * w + x] === which; let any = false;
 for (let i = 0; i < n; i++) if (lab[i] === which) { f[i] = 1e7; any = true; }
 if (!any) return;
 edt(f, w, h); const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = lab[i] === which ? Math.sqrt(f[i]) : 0;
 blurBox(d, w, h, 1);
 const gX = new Float32Array(n), gY = new Float32Array(n), c2 = new Float32Array(n), s2 = new Float32Array(n);
 for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!d[i]) continue; const gx = d[i + 1] - d[i - 1], gy = d[i + w] - d[i - w], m = Math.hypot(gx, gy); gX[i] = gx; gY[i] = gy; if (m > 1e-3) { const q = Math.min(m, 1) / m; c2[i] = (gx * gx - gy * gy) * q / m; s2[i] = 2 * gx * gy * q / m; } }
 blurBox(c2, w, h, sr); blurBox(s2, w, h, sr);
 const seen = new Uint8Array(n), cm = new Uint8Array(n), R = Math.max(1, Math.round(P * 0.45));
 const emit = (x, y) => {
  const i = y * w + x, a = Math.atan2(s2[i], c2[i]) / 2; let nx = Math.cos(a), ny = Math.sin(a); if (!c2[i] && !s2[i]) return; if (nx * gX[i] + ny * gY[i] < 0) { nx = -nx; ny = -ny; }
  const ox = x + 0.5, oy = y + 0.5; let s = 0, best = 0, bs = 0;
  for (; s < 44 * k; s += 0.5) { const X = Math.floor(ox + nx * s), Y = Math.floor(oy + ny * s); if (!ins(X, Y)) break; const v = d[Y * w + X]; if (v > best) { best = v; bs = s; } }
  let e = s - 0.3; if (e > 4.4 * best + 1) e = bs + 0.8;
  const s0 = -0.5 * k + (rnd(x * 3 + y) - 0.5) * 0.7 * k, s1 = e + 0.5 * k + (rnd(y * 5 + x) - 0.5) * 0.7 * k;
  const x0 = ox + nx * s0, y0 = oy + ny * s0, x1 = ox + nx * s1, y1 = oy + ny * s1;
  const mx = Math.floor((x0 + x1) / 2), my = Math.floor((y0 + y1) / 2); if (mx < 0 || my < 0 || mx >= w || my >= h || cm[my * w + mx]) return;
  for (let yy = Math.max(0, my - R); yy <= Math.min(h - 1, my + R); yy++) for (let xx = Math.max(0, mx - R); xx <= Math.min(w - 1, mx + R); xx++) if ((xx - mx) ** 2 + (yy - my) ** 2 <= R * R) cm[yy * w + xx] = 1;
  out.push([x0, y0, x1, y1, which, P * 0.5]);
 };
 for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
  if (!ins(x, y) || seen[y * w + x] || (ins(x - 1, y) && ins(x + 1, y) && ins(x, y - 1) && ins(x, y + 1))) continue;
  let bi = 4; for (const q of [4, 6, 0, 2]) if (!ins(x + D8[q][0], y + D8[q][1])) { bi = q; break; }
  let cx = x, cy = y, acc = rnd(x + y * 7) * P, guard = 0; seen[y * w + x] = 1;
  for (;;) {
   if (acc >= P) { acc -= P; emit(cx, cy); }
   let moved = false;
   for (let j = 1; j <= 8; j++) {
    const q = (bi + j) & 7, X = cx + D8[q][0], Y = cy + D8[q][1];
    if (ins(X, Y)) { const b = (q + 7) & 7; acc += q & 1 ? 1.4142 : 1; bi = DI[(cy + D8[b][1] - Y + 1) * 3 + cx + D8[b][0] - X + 1]; cx = X; cy = Y; moved = true; break; }
   }
   if (!moved) break; seen[cy * w + cx] = 1;
   if ((cx === x && cy === y) || ++guard > 8 * (w + h)) break;
  }
 }
 return [c2, s2, d];
}
/** The same on the box around the word only, so the whole patch is not walked. */
function stitchWord(lab, w, h, which, P, out, k, sr, way) {
 let x0 = w, y0 = h, x1 = -1, y1 = -1;
 for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lab[y * w + x] === which) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
 if (x1 < 0) return;
 x0 = Math.max(0, x0 - 6); y0 = Math.max(0, y0 - 6); x1 = Math.min(w - 1, x1 + 6); y1 = Math.min(h - 1, y1 + 6);
 const bw = x1 - x0 + 1, bh = y1 - y0 + 1, sub = new Uint8Array(bw * bh), got = [];
 for (let y = 0; y < bh; y++) sub.set(lab.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + bw), y * bw);
 const f = satin(sub, bw, bh, which, P, got, k, sr);
 for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) if (f[0][y * bw + x] || f[1][y * bw + x]) { const i = ((y0 + y) * w + x0 + x) * 3; way[i] = f[0][y * bw + x]; way[i + 1] = f[1][y * bw + x]; way[i + 2] = f[2][y * bw + x]; }
 for (const t of got) out.push([t[0] + x0, t[1] + y0, t[2] + x0, t[3] + y0, t[4], t[5]]);
}
/** A sewn sign out of clean shapes: citrus slice, gear, leaf, flame, drop, star. Threads in px around (cx, cy) with radius R; label 3+n picks the n-th colour. */
function signThreads(kind, cx, cy, R, P) {
 const out = [], TAU = Math.PI * 2, step = P * 0.4;
 const polar = (r0, r1, a0, a1, lb, st) => { const n = Math.max(1, Math.round(((a1 - a0) * (r0 + r1) * R) / 2 / P)); for (let j = 0; j < n; j++) { const a = a0 + ((j + 0.5) * (a1 - a0)) / n, s = st && j & 1 ? (r1 - r0) * 0.2 : 0; out.push([cx + Math.cos(a) * (r0 + s) * R, cy + Math.sin(a) * (r0 + s) * R, cx + Math.cos(a) * r1 * R, cy + Math.sin(a) * r1 * R, lb]); } };
 const fill = (inside, ang, lb, rot = 0) => {
  const c = Math.cos(ang), s = Math.sin(ang), cr = Math.cos(rot), sr = Math.sin(rot), M = Math.ceil((R * 1.1) / P), maxL = R * 0.8;
  const put = (u, v0, v1) => { const len = v1 - v0, pieces = Math.max(1, Math.ceil(len / maxL)), seg = len / pieces; for (let q = 0; q < pieces; q++) { const a = v0 + q * seg, b = a + seg; out.push([cx + c * a - s * u, cy + s * a + c * u, cx + c * b - s * u, cy + s * b + c * u, lb]); } };
  for (let j = -M; j <= M; j++) {
   const u = j * P; let run = null;
   for (let v = -R * 1.12; v <= R * 1.12 + step; v += step) {
    const x = (c * v - s * u) / R, y = (s * v + c * u) / R, ok = v <= R * 1.12 && inside(cr * x + sr * y, -sr * x + cr * y);
    if (ok && run === null) run = v; if (!ok && run !== null) { if (v - run > P) put(u, run, v - step * 0.5); run = null; }
   }
  }
 };
 const leafW = (y) => 0.64 * Math.sin(Math.PI * Math.pow(clamp((y + 1) / 2, 0, 1), 0.85));
 const flameW = (y, sc) => { const s = clamp((y + 1) / 2, 0, 1); return sc * 0.64 * Math.sin(Math.PI * Math.pow(s, 1.6)); };
 const flameX = (y) => 0.16 * Math.sin(Math.PI * clamp((y + 1) / 2, 0, 1) * 2) * (1 - (y + 1) / 2);
 if (kind === 'citrus') { polar(0.86, 1, 0, TAU, 3); polar(0.72, 0.84, 0, TAU, 4); for (let q = 0; q < 8; q++) polar(0.1, 0.69, (q * TAU) / 8 + 0.06, ((q + 1) * TAU) / 8 - 0.06, 5, 1); }
 else if (kind === 'gear') { polar(0.5, 0.74, 0, TAU, 3); for (let q = 0; q < 10; q++) polar(0.72, 1, ((q + 0.5) * TAU) / 10 - 0.2, ((q + 0.5) * TAU) / 10 + 0.2, 3); polar(0.04, 0.22, 0, TAU, 4, 1); }
 else if (kind === 'leaf') { fill((x, y) => x < -0.07 && -x < leafW(y) && Math.abs(y) < 1, 2, 3, -0.5); fill((x, y) => x > 0.07 && x < leafW(y) && Math.abs(y) < 1, 0.14, 4, -0.5); fill((x, y) => Math.abs(x) < 0.07 && Math.abs(y) < 1.04, 1.07, 5, -0.5); }
 else if (kind === 'flame') { fill((x, y) => Math.abs(y) < 1 && Math.abs(x - flameX(y)) < flameW(y, 1), 1.5708, 3); fill((x, y) => y > -0.3 && y < 0.92 && Math.abs(x - flameX(y) * 0.6) < flameW((y + 0.3) * 1.6 - 1, 0.5) * 0.9, 1.5708, 4); }
 else if (kind === 'drop') { const dropIn = (x, y) => (x * x + (y - 0.3) * (y - 0.3) < 0.38 && y > -0.2) || (y <= 0.3 && y > -0.97 && Math.abs(x) < (0.62 * (y + 0.97)) / 1.27); fill(dropIn, 1.4, 3); fill((x, y) => (x + 0.22) ** 2 + (y - 0.3) ** 2 < 0.03, 1.4, 4); }
 else { const star = (x, y, q) => { const a = Math.atan2(y, x) + Math.PI / 2, t = Math.abs(2 * frac(a / (TAU / 5)) - 1); return Math.hypot(x, y) < q * (0.46 + 0.54 * t); }; fill((x, y) => star(x, y, 1), 1.5708, 3); fill((x, y) => star(x, y, 0.46), 1.5708, 4); }
 return out;
}
/** Threads to texels: label and thread number, along (0..1), across (-1..1), direction, and coverage with soft edges; later threads lie over earlier ones. */
function raster(th, w, h, r0, ink, way, deep) {
 const A1 = new Uint8Array(w * h * 4), A2 = new Uint8Array(w * h * 4), ends = new Float32Array(th.length * 2), best = new Float32Array(w * h).fill(1e6);
 th.forEach(([x0, y0, x1, y1, lb, r = r0], idx) => {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, hs = Math.floor(rnd(idx * 1.37) * 16) & 15;
  let an = Math.atan2(uy, ux) + (rnd(idx + 0.5) - 0.5) * 0.09; an -= Math.PI * Math.floor(an / Math.PI); ends[idx * 2] = x1; ends[idx * 2 + 1] = y1;
  if (lb < 3) {
   const R = r * 3.4, a2 = ux * ux - uy * uy, b2 = 2 * ux * uy;
   for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - R)); y <= Math.min(h - 1, Math.ceil(Math.max(y0, y1) + R)); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - R)); x <= Math.min(w - 1, Math.ceil(Math.max(x0, x1) + R)); x++) {
    const q = y * w + x, m = ink[q * 2 + lb - 1]; if (!m) continue;
    const px = x + 0.5 - x0, py = y + 0.5 - y0, s = px * ux + py * uy, dd = -px * uy + py * ux, end = clamp(Math.min(s, L - s) + 0.5, 0, 1); if (!end || Math.abs(dd) > R) continue;
    const g = Math.hypot(way[q * 3], way[q * 3 + 1]), off = g ? 1 - (way[q * 3] * a2 + way[q * 3 + 1] * b2) / g : 0, far = Math.abs(dd) + r * 2.2 * off + (1 - end) * r; if (far >= best[q]) continue;
    best[q] = far; const i = q * 4; A1[i] = lb * 16 + hs; A1[i + 1] = clamp(s / L, 0, 1) * 255; A1[i + 2] = clamp(dd / (r * 1.2) / 2 + 0.5, 0, 1) * 255; A1[i + 3] = (an / Math.PI) * 255; A2[i] = ((idx + 1) / th.length) * 255; A2[i + 1] = m * end; A2[i + 2] = clamp(way[q * 3 + 2] / deep[lb], 0, 1) * 255;
   }
   return;
  }
  const R = r * 1.8;
  for (let y = Math.max(0, Math.floor(Math.min(y0, y1) - R)); y <= Math.min(h - 1, Math.ceil(Math.max(y0, y1) + R)); y++) for (let x = Math.max(0, Math.floor(Math.min(x0, x1) - R)); x <= Math.min(w - 1, Math.ceil(Math.max(x0, x1) + R)); x++) {
   const px = x + 0.5 - x0, py = y + 0.5 - y0, s = px * ux + py * uy, dd = -px * uy + py * ux, cov = clamp(Math.min(s, L - s) + 0.5, 0, 1) * clamp(R - Math.abs(dd) + 0.5, 0, 1); if (!cov) continue;
   const q = y * w + x, i = q * 4, old = A1[i] >> 4, far = Math.abs(dd) + (1 - cov) * r; if (old === lb ? far >= best[q] : old && far > r * 1.15) continue;
   best[q] = far; A1[i] = lb * 16 + hs; A1[i + 1] = clamp(s / L, 0, 1) * 255; A1[i + 2] = clamp(dd / (r * 1.25) / 2 + 0.5, 0, 1) * 255; A1[i + 3] = (an / Math.PI) * 255; A2[i] = ((idx + 1) / th.length) * 255; A2[i + 1] = cov * 255;
  }
 });
 return { A1, A2, ends };
}
const COMMON = `#version 300 es
precision highp float; precision highp int;
const float HMAX = 16.0;
uint hu(uint x){ x^=x>>16; x*=0x7feb352du; x^=x>>15; x*=0x846ca68bu; x^=x>>16; return x; }
float h21(vec2 p){ ivec2 i=ivec2(floor(p)); return float(hu(uint(i.x+40000)*0x9e3779b1u ^ hu(uint(i.y+40000)+0x85ebca6bu))>>8)/16777215.0; }
float h11(float n){ return h21(vec2(n,3.7)); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float cyl(float f){ float x=2.*f-1.; return sqrt(max(0.,1.-x*x)); }
float fibre(vec2 p){ return vn(p*1.1)*.55+vn(p*2.7+11.)*.45-.5; }
`;
const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }`;
const BAKE = `${COMMON}
uniform vec2 u_wh, u_tex; uniform float u_k, u_pitch; uniform vec3 u_cloth; uniform int u_n;
uniform vec4 u_pa[8], u_pb[8], u_pc[8], u_pocket; uniform vec2 u_seam; uniform vec3 u_col[32], u_pic[56];
uniform sampler2D u_atlas, u_atlas2;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; layout(location=2) out vec4 o2;
const vec3 OCH=vec3(.60,.28,.022), BRASS=vec3(.56,.36,.12);
vec2 enc(float th){ return vec2(cos(2.*th),sin(2.*th))*.5+.5; }
void cloth(vec2 p, out float h, out vec3 alb){
const float P=2.2; vec2 c=p/P, ij=floor(c), f=fract(c);
float m=mod(ij.x+ij.y,4.); bool warp=m>.5; float yi=warp?ij.x:ij.y; float j=h11(yi*(warp?1.:-1.)+(warp?0.:500.));
float slub=vn(vec2(yi*3.1,(warp?p.y:p.x)*.05+yi*.7));
float rp=fract((c.x+c.y)/4.); float groove=exp(-pow((rp-.25)/.13,2.));
float pr=warp?cyl(f.x):cyl(f.y);
h=.5*(1.-groove)+(warp?.34:.12)*pr*(.9+.2*j)+.12*slub;
vec3 wp=u_cloth*(.84+.28*j)*(.9+.2*slub), wf=clamp(u_cloth*1.45+vec3(.002,.003,.007),0.,1.)*(.85+.3*h11(yi+9.));
alb=mix(wp,wf,groove*.62)*(.8+.2*pr)*(.97+.06*vn(vec2(p.x*1.7,p.y*.14)));
alb*=.94+.12*vn(p/70.)+.05*vn(p/9.);
}
float topst(float d,float v,out float m){
const float P=5.4, L=4.5; float f=fract(v/P)*P; float a=smoothstep(0.,1.,f)*(1.-smoothstep(L-1.,L,f));
float ac=cyl(clamp(d/2.7+.5,0.,1.)); m=smoothstep(.1,.5,ac*sqrt(a)); return 1.15*ac*sqrt(a);
}
void stitchRow(float d,float v,float th,inout float H,inout vec3 A,inout float cls,inout float S,inout vec2 TT){
float m; float h=topst(d,v,m); float k=h11(floor(v/5.4)+floor(d*.3));
H+=h-.4*exp(-d*d/5.)*(1.-m); vec3 oc=OCH*(.8+.4*k)*(.75+.25*sin(v*2.5+d*2.)); A=mix(A,oc,m); if(m>.5){cls=3.;S=.4;TT=enc(th);}
}
float sdEll(vec2 q,vec2 r){ float k0=length(q/r), k1=length(q/(r*r)); return k0*(k0-1.)/max(k1,1e-4); }
float sdShape(vec2 q,float kind,vec2 r){
if(kind<.5) return sdEll(q,r);
if(kind<1.5){ float wd=1.-.42*smoothstep(-.1*r.y,r.y,q.y); float d=sdEll(vec2(q.x/wd,q.y+.2*r.y),vec2(r.x,1.2*r.y))*wd; return max(d,-(q.y+r.y)); }
float cut=.62*r.y; vec2 d=abs(q)-r; float b=length(max(d,0.))+min(max(d.x,d.y),0.); return max(b,(abs(q.x)+abs(q.y)-(r.x+r.y-cut))*.7071);
}
float arc(vec2 q,float kind,vec2 r,float pc){
if(kind<1.5){ float ps=atan(q.y/r.y,q.x/r.x); float s=(r.x+r.y)*.5*ps-(r.x-r.y)*.25*sin(2.*ps); float P=(r.x+r.y)*3.14159; return s*floor(P/pc+.5)/P; }
float s; vec2 ar=abs(q)/r; if(ar.y>ar.x){ s=q.y<0.?q.x+r.x:2.*r.x+2.*r.y+(r.x-q.x); } else { s=q.x>0.?2.*r.x+q.y+r.y:4.*r.x+2.*r.y+(r.y-q.y); }
float P=4.*(r.x+r.y); return s*floor(P/pc+.5)/P;
}
float cordU(vec2 q,float kind,vec2 r,float pc){ return arc(q,kind,r,pc)+(-sdShape(q,kind,r))*.3; }
void main(){
vec2 p=vec2(gl_FragCoord.x,u_tex.y-gl_FragCoord.y)/u_k;
float H; vec3 A; cloth(p,H,A); float S=.05, cls=0., idx=0., ord=0.; vec2 TT=vec2(.5);
for(int s=0;s<2;s++){ float sx=s==0?u_seam.x:u_seam.y; if(sx<0.) continue;
float d=p.x-sx-(sin(p.y*.021+sx)*.7+sin(p.y*.067)*.25); if(abs(d)<17.){
float fell=smoothstep(-12.,-8.,d)*(1.-smoothstep(8.,12.,d)); H+=1.6*fell+.2*fell*sin(d*.6); A*=1.-.12*fell;
stitchRow(d+9.,p.y,1.5708,H,A,cls,S,TT); stitchRow(d-9.,p.y,1.5708,H,A,cls,S,TT); } }
if(u_pocket.z>1.){
vec2 c=u_pocket.xy+u_pocket.zw*.5, hs=u_pocket.zw*.5, q=p-c; vec2 dd=abs(q)-(hs-5.); float sdb=length(max(dd,0.))+min(max(dd.x,dd.y),0.)-5.;
if(sdb<0.){ float hh2; vec3 aa; cloth(p.yx+vec2(37.,11.),hh2,aa); H=hh2+1.5*smoothstep(0.,2.4,-sdb); A=aa; cls=0.; S=.05; TT=vec2(.5);
bool side=abs(q.x)/hs.x>abs(q.y)/hs.y; float v=side?p.y:p.x, th=side?1.5708:0.; stitchRow(sdb+4.6,v,th,H,A,cls,S,TT); stitchRow(sdb+9.4,v,th,H,A,cls,S,TT); }
float fw=hs.x+6., tipY=u_pocket.y+u_pocket.w*.5, vd=.15*u_pocket.w; float ye=tipY-vd*abs(q.x)/fw;
float sdf=-min(fw-abs(q.x),(ye-p.y)*.96);
if(sdf<0. && p.y>u_pocket.y-14.){ float hh2; vec3 aa; cloth(p.yx*vec2(1.,1.)+vec2(5.,53.),hh2,aa); H=hh2+3.5*smoothstep(0.,2.6,-sdf); A=aa*1.08; cls=0.; S=.05; TT=vec2(.5);
bool side=fw-abs(q.x)<(ye-p.y)*.96; float v=side?p.y:p.x, th=side?1.5708:0.; stitchRow(sdf+4.6,v,th,H,A,cls,S,TT); stitchRow(sdf+9.4,v,th,H,A,cls,S,TT); }
vec2 sn=vec2(c.x,tipY-vd*.0-19.); float r=length(p-sn), R=10.;
if(r<R){ float dome=sqrt(max(0.,1.-(r/R)*(r/R))); H=3.5+3.2*dome-.9*(1.-smoothstep(2.5,3.5,r)); A=BRASS*(.8+.35*cyl(clamp(r/R,0.,1.)*0.5+.25)); cls=5.; S=1.; TT=vec2(.5); }
else if(r<R+1.6){ H=max(H,3.5); A=mix(A,BRASS*.35,.6); }
}
float pitch=u_pitch;
for(int k=0;k<8;k++){ if(k>=u_n) break;
vec4 pa=u_pa[k], pb=u_pb[k], pc=u_pc[k]; vec2 r=p-pa.xy; float RR=length(pb.xy)+10.; if(dot(r,r)>RR*RR) continue;
float cs=cos(pa.z), sn2=sin(pa.z); vec2 q=vec2(cs*r.x+sn2*r.y,-sn2*r.x+cs*r.y);
float sd=sdShape(q,pa.w,pb.xy); float cov=clamp(.5-sd*u_k,0.,1.); if(cov<=0.) continue;
float bw=pc.w; float fb=fibre(q+float(k)*37.);
float ph=2.+.55*fb; vec3 pal=u_col[k*4]*(.9+.22*fibre(q*1.7+9.)+.05*vn(q*.15)); float ps=.03; vec2 pt=vec2(.5); float pcls=1., pord=0.;
vec2 a=pb.zw+q*u_k+pb.xy*u_k; ivec2 ai=ivec2(floor(a)); vec4 A0=texelFetch(u_atlas,ai,0), A2=texelFetch(u_atlas2,ai,0); int lab=int(floor((A0.r*255.+.5)/16.));
if(lab>0 && -sd>bw && A2.g>0.){
float cv=A2.g, hs=A0.r*255.+.5-float(lab)*16., tj=h11(hs*5.7+float(lab)*31.+float(k)*13.);
float t=A0.g, u=A0.b*2.-1., au=abs(u), an=A0.a*3.14159265;
float prof=sqrt(max(0.,1.-au*au*.9)), bul=.55+.45*(lab<3?sqrt(sin(1.5708*A2.b)):pow(sin(3.14159*t),.6));
float hh3=2.+(lab==1?2.5:lab==2?1.3:1.9)*bul+(lab==2?.3:.85)*(prof-.6);
float shade=lab==2?(1.-.2*smoothstep(.5,1.,au))*(.88+.12*bul)*(.94+.12*tj):(1.-.5*smoothstep(.4,1.,au))*(.72+.28*bul)*(.88+.24*tj);
vec3 base=lab==1?u_col[k*4+2]:lab==2?u_col[k*4+3]:u_pic[k*7+min(lab-3,6)];
ph=mix(ph,hh3,cv); pal=mix(pal,base*shade,cv); ps=mix(ps,.95,cv); pt=mix(pt,enc(an+pa.z),cv);
if(cv>.5){ pcls=lab==1?4.:lab==2?6.:7.; pord=A2.r; } }
float dep=-sd; if(dep<bw){ float t=clamp(dep/bw,0.,1.); float tube=.7+6.2*pow(cyl(t),.85); float pc2=pitch*1.42;
float u0=cordU(q,pa.w,pb.xy,pc2); float ux=cordU(q+vec2(.6,0.),pa.w,pb.xy,pc2)-u0, uy=cordU(q+vec2(0.,.6),pa.w,pb.xy,pc2)-u0; vec2 gu=vec2(ux,uy); float tcd=atan(gu.x,-gu.y);
float i=floor(u0), f=fract(u0), tj=h21(vec2(i,float(k)*5.+1.)); float rip=cyl(f*.9+.05);
float hc=tube+.5*(rip-.7)*cyl(t);
if(hc>ph-.1 || dep<bw*.98){ float w=smoothstep(0.,.5,hc-ph+.6); ph=mix(ph,max(hc,ph*.9),w); pal=mix(pal,u_col[k*4+1]*(.8+.4*tj)*(.55+.45*rip)*(.7+.3*cyl(t)),w); ps=mix(ps,.85,w); pt=mix(pt,enc(tcd+pa.z),w); if(w>.5){pcls=2.; pord=0.;} } }
H=mix(H,ph,cov); A=mix(A,pal,cov); S=mix(S,ps,cov); TT=mix(TT,pt,cov);
if(cov>.5){ cls=pcls; idx=float(k); ord=pord; }
}
float hq=clamp(H/HMAX,0.,1.)*65535.; float hi=floor(hq/256.), lo=floor(hq-hi*256.);
o0=vec4(hi/255.,lo/255.,(idx*8.+cls)/255.,ord); o1=vec4(A,S); o2=vec4(TT,0.,0.);
}`;
const NORMALS = `${COMMON}
uniform sampler2D u_h, u_t3; uniform float u_k;
float H(ivec2 c){ c=clamp(c,ivec2(0),textureSize(u_h,0)-1); vec4 t=texelFetch(u_h,c,0); return (t.r*255.*256.+t.g*255.)/65535.*HMAX*u_k; }
out vec4 o;
void main(){ ivec2 c=ivec2(gl_FragCoord.xy);
float gx=(H(c+ivec2(1,1))+2.*H(c+ivec2(1,0))+H(c+ivec2(1,-1))-H(c+ivec2(-1,1))-2.*H(c+ivec2(-1,0))-H(c+ivec2(-1,-1)))/8.;
float gy=(H(c+ivec2(1,1))+2.*H(c+ivec2(0,1))+H(c+ivec2(-1,1))-H(c+ivec2(1,-1))-2.*H(c+ivec2(0,-1))-H(c+ivec2(-1,-1)))/8.;
vec3 n=normalize(vec3(-gx,gy,1.)); o=vec4(n.xy*.5+.5,texelFetch(u_t3,c,0).rg); }`;
const SHOW = `${COMMON}
uniform sampler2D u_alb, u_nrm, u_h; uniform vec2 u_tex, u_cv, u_wh; uniform float u_k, u_dpr, u_prog[8], u_lift[8]; uniform int u_n;
uniform vec4 u_ld[8], u_pa[8]; uniform vec3 u_felt[8];
out vec4 o;
const vec3 L=normalize(vec3(-.58,-.68,.78));
ivec2 tc(vec2 p){ return ivec2(int(floor(p.x*u_k)),int(floor(u_tex.y-p.y*u_k))); }
float effH(ivec2 c){ c=clamp(c,ivec2(0),ivec2(u_tex)-1); vec4 t=texelFetch(u_h,c,0); float h=(t.r*255.*256.+t.g*255.)/65535.*HMAX; int bc=int(t.b*255.+.5); int cl=bc&7;
if(cl==4||cl==6||cl==7){ if(t.a>u_prog[bc>>3]+.002) h=2.; } return h*u_k; }
void main(){
vec2 p=vec2(gl_FragCoord.x,u_cv.y-gl_FragCoord.y)/u_dpr; vec2 ps=p; vec2 tilt=vec2(0.); float under=0.;
for(int i=0;i<8;i++){ if(i>=u_n) break; float lf=u_lift[i]; if(lf<.002) continue; vec2 d=u_ld[i].xy; vec2 r=p-u_pa[i].xy; float s=u_ld[i].z-dot(r,d), lat=dot(r,vec2(-d.y,d.x));
float zone=(1.-smoothstep(0.,60.,s))*(1.-smoothstep(14.,46.,abs(lat)))*lf; if(zone<=0.) continue;
vec2 pp=p+d*(8.*zone); int bc=int(texelFetch(u_h,tc(pp),0).b*255.+.5); int cl=bc&7;
if(cl==1||cl==2||cl==4||cl==6||cl==7){ if(bc>>3==i){ ps=pp; tilt+=d*(.75*zone); } } else if(s>-2. && s<46.) under=max(under,zone*smoothstep(-2.,10.,s)); }
ivec2 c=tc(ps); vec4 t0=texelFetch(u_h,c,0); int bc=int(t0.b*255.+.5); int cl=bc&7, id=bc>>3;
vec2 uv=vec2(ps.x*u_k,u_tex.y-ps.y*u_k)/u_tex; vec4 a1=texture(u_alb,uv), a2=texture(u_nrm,uv);
vec3 alb=a1.rgb; float spec=a1.a; vec2 nxy=a2.xy*2.-1.; vec2 T2=a2.zw*2.-1.; float glint=0.; bool design=cl==4||cl==6||cl==7;
if(design&&t0.a>u_prog[id]+.002){ alb=mix(u_felt[id]*(.9+.22*fibre(ps)),alb,.2); spec=0.; T2=vec2(0.); float f0=fibre(ps), fx=fibre(ps+vec2(1.,0.)/u_k*1.), fy=fibre(ps+vec2(0.,1.)/u_k);
nxy=vec2(-(fx-f0),(f0-fy))*.55*u_k*.5; cl=1; }
else if(design){ float dl=u_prog[id]-t0.a; if(dl>=0.&&u_prog[id]<.999) glint=exp(-dl*22.); }
nxy+=tilt*.45; float nz=sqrt(max(0.,1.-dot(nxy,nxy))); vec3 N=normalize(vec3(nxy,nz));
float hc=effH(c); vec2 ld=normalize(L.xy); float tanE=L.z/length(L.xy); float vis=1.;
for(int s=1;s<=9;s++){ float fs=float(s); float d=u_k*(1.5+fs*1.1+.1*fs*fs); ivec2 cc=c+ivec2(int(floor(ld.x*d+.5)),int(floor(-ld.y*d+.5))); float hs=effH(cc); float ray=hc+d*tanE; vis=min(vis,1.-smoothstep(0.,1.,(hs-ray)/(u_k+.1*d))); }
float occ=0.; for(int s=0;s<6;s++){ float an=float(s)*1.0472+.4; ivec2 cc=c+ivec2(int(floor(cos(an)*3.5*u_k*.7+.5)),int(floor(sin(an)*3.5*u_k*.7+.5))); occ+=max(0.,effH(cc)-hc); }
float ao=1.-clamp(occ/(6.*3.*u_k)*1.1,0.,.55);
float vg=1.-smoothstep(0.,1.7,length((p-u_wh*vec2(-.1,-.2))/(u_wh.x*.82+u_wh.y*.2)));
vec3 lamp=vec3(1.,.93,.82)*mix(.55,1.3,vg); vec3 sky=vec3(.78,.86,1.)*(.2+.1*N.z);
float dif=max(dot(N,L),0.); vis*=1.-.5*under;
vec3 col;
if(cl==5){ float e=dot(N.xy,vec2(-.6,-.7)); vec3 H2=normalize(L+vec3(0.,0.,1.)); float sp=pow(max(dot(N,H2),0.),70.);
col=alb*(.12+.95*smoothstep(-.5,.8,e)*(.5+.5*vis))+vec3(1.,.9,.7)*sp*2.2*vis+alb*sky*.4; col*=vec3(1.,.95,.88)*mix(.6,1.1,vg); }
else {
float coh=length(T2); vec3 H2=normalize(L+vec3(0.,0.,1.)); float th=.5*atan(T2.y,T2.x); vec3 Tg=vec3(cos(th),sin(th),0.);
float TH=dot(Tg,H2), TL=dot(Tg,L); float kk=sqrt(max(1.-TH*TH,0.)); float kd=sqrt(max(1.-TL*TL,0.));
float thr=spec*coh; col=alb*(sky*ao+lamp*dif*vis*(1.-.35*thr+.6*thr*kd));
float mxc=max(max(alb.r,alb.g),alb.b); vec3 sc=mix(alb/(mxc+.002),vec3(1.),.3)*vec3(1.,.97,.92)*clamp(mxc*6.,.07,1.);
float lit=smoothstep(-.1,.3,dot(N,L)); col+=thr*(sc*pow(kk,16.)*.5+alb*pow(kk,5.)*.28)*vis*lamp*lit;
col+=glint*sc*spec*.9*lamp; }
col*=1.-.55*under*(cl==0?1.:0.);
col=1.-exp(-col*1.5); col=pow(col,vec3(1./2.2)); col+=(h21(gl_FragCoord.xy)-.5)/255.; o=vec4(col,1.); }`;
export function mount(root, options = {}) {
 let o = { people: SAMPLE, threads: 'Workwear', shape: 'Mixed', thickness: 1.4, size: 100, ...options };
 let cloth = root.querySelector('.mt-name-patches__cloth'); const over = root.querySelector('.mt-name-patches__thread'), list = root.querySelector('.mt-name-patches__list');
 const kept = Array.from(list.children).map((n) => n.cloneNode(true)); const dead = { v: false };
 const calm = matchMedia('(prefers-reduced-motion: reduce)');
 const ctx2 = over.getContext('2d');
 let compactW = null, gl = null, built = null, token = 0, raf = 0, timer = 0, visible = false, arrived = false, fontsOk = false, slice = 0;
 const off = new AbortController();
 const state = { sew: [], lift: [], liftV: [], liftT: [], thr: [], thrV: [], corner: [], hover: -1, last: 0, now: 0 };
 const clothColour = () => {
  const cs = getComputedStyle(root); const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;background:var(--src)'; root.appendChild(probe);
  const bg = getComputedStyle(probe).backgroundColor; probe.remove(); const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#1B2747'; g.fillStyle = bg; g.fillRect(0, 0, 1, 1); let [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
  if (cs.getPropertyValue('--paged').trim() !== 'none' && cs.getPropertyValue('--paged').trim() !== '') {   // a stranger's page: take its colour, but make it a dark cloth
   const lum = lin([r, gg, b]).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0); const want = 0.028;
   if (lum > want) { const f = Math.sqrt(want / lum); r *= f; gg *= f; b *= f; }
  }
  return [r, gg, b];
 };
 function* build(my) {
  const set = SETS[o.threads] || SETS.Workwear;
  let { w: W, h: H } = boxOf(root); if (W < 20 || H < 20) return;
  const people = parsePeople(o.people).length ? parsePeople(o.people) : parsePeople(SAMPLE);
  try { yield document.fonts.load('400 40px "Tilt Warp"', 'Ab'); yield document.fonts.load('700 14px "Familjen Grotesk"', 'AB'); } catch {}
  fontsOk = document.fonts.check('40px "Tilt Warp"', 'Ab') && document.fonts.check('700 14px "Familjen Grotesk"', 'AB');
  const lay = plan(W, H, people, o, compactW !== null && Math.abs(W - compactW) < 2); compactW = lay.compact ? W : null; const n = lay.patches.length;
  root.style.minHeight = lay.compact ? `${Math.max(300, Math.ceil(lay.need))}px` : '';
  if (lay.compact) { yield 'frame'; ({ w: W, h: H } = boxOf(root)); }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const k = Math.max(1, Math.min(1.5 * dpr, Math.sqrt(5e6 / (W * H)), 4096 / Math.max(W, H)));
  const texW = Math.ceil(W * k), texH = Math.ceil(H * k);
  const cv = document.createElement('canvas'); const g = cv.getContext('2d', { willReadFrequently: true });
  const rects = []; let ax = 0, ay = 0, rowH = 0; const AW = 4096;
  for (const p of lay.patches) { const w = Math.ceil(p.hw * 2 * k), h = Math.ceil(p.hh * 2 * k); if (ax + w > AW) { ax = 0; ay += rowH + 2; rowH = 0; } rects.push([ax, ay, w, h]); ax += w + 2; rowH = Math.max(rowH, h); }
  const AH = Math.min(4096, ay + rowH + 2); const atlas = new Uint8Array(AW * AH * 4), atlas2 = new Uint8Array(AW * AH * 4);
  const info = [];
  for (let i = 0; i < n; i++) {
   const p = lay.patches[i], [rx, ry, w, h] = rects[i], c = contents(p); const lab = new Uint8Array(w * h), ink = new Uint8Array(w * h * 2), way = new Float32Array(w * h * 3);
   cv.width = w; cv.height = h; g.setTransform(k, 0, 0, k, w / 2, h / 2); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineJoin = 'round';
   const mark = (val, only0) => { const d = g.getImageData(0, 0, w, h).data; for (let j = 0; j < w * h; j++) { ink[j * 2 + val - 1] = d[j * 4 + 3]; if (d[j * 4 + 3] > 127 && (!only0 || !lab[j])) lab[j] = val; } g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h); g.setTransform(k, 0, 0, k, w / 2, h / 2); };
   c.nm.lines.forEach((l, li) => { g.font = `400 ${c.nm.size}px ${NAME_FACE}`; g.lineWidth = c.nm.size * 0.035; g.fillText(l, c.tx, c.nameTop + (li + 0.5) * c.nm.size * 1.04 + c.nm.size * 0.05); g.strokeText(l, c.tx, c.nameTop + (li + 0.5) * c.nm.size * 1.04 + c.nm.size * 0.05); });
   mark(1);
   if (c.jb) { c.jb.lines.forEach((l, li) => { g.font = `700 ${c.jb.size}px ${JOB_FACE}`; g.lineWidth = 1.2; const ls = c.jb.size * 0.08; let x = c.tx - widthOf(l, c.jb.size, JOB_FACE, 700, 0.08) / 2; const y = c.jobTop + (li + 0.5) * c.jb.size * 1.12; g.textAlign = 'left'; for (const ch of l) { g.fillText(ch, x, y); g.strokeText(ch, x, y); x += g.measureText(ch).width + ls; } g.textAlign = 'center'; }); mark(2, true); }
   const P = clamp(o.thickness, 1.1, 3.2) * k, th = [];
   stitchWord(lab, w, h, 1, P, th, k, Math.round(c.nm.size * 0.10 * k), way); stitchWord(lab, w, h, 2, Math.max(P * 0.8, 1.9), th, k, Math.round(c.jb ? c.jb.size * 0.10 * k : 1), way); yield;
   const Q = Math.max(P * 1.4, 2.6); // a sign needs a thread that no screen swallows
   if (p.sign && c.pic) th.push(...signThreads(p.sign, w / 2 + c.pic[0] * k, h / 2 + c.pic[1] * k, c.pic[2] * k, Q));
   const { A1, A2, ends } = raster(th, w, h, Q * 0.54, ink, way, [0, c.nm.size * 0.085 * k, 2 * k]);
   for (let y = 0; y < h; y++) { const at = ((ry + y) * AW + rx) * 4; atlas.set(A1.subarray(y * w * 4, (y + 1) * w * 4), at); atlas2.set(A2.subarray(y * w * 4, (y + 1) * w * 4), at); }
   info.push({ c, rect: rects[i], pr: p.sign ? signInk(p.sign, design(i, set)[0], set).map((ch) => hex(set[ch])) : [], ends: ends.map((v, j) => (v - (j & 1 ? h : w) / 2) / k) });
   if (my !== token) return; yield;
  }
  const cloths = lin(clothColour()); const pitch = clamp(o.thickness, 1.1, 3.2);
  const names = lay.patches.map((p, i) => ({ p, c: info[i].c }));
  const A = { pa: new Float32Array(32), pb: new Float32Array(32), pc: new Float32Array(32), col: new Float32Array(96), pic: new Float32Array(168), felt: new Float32Array(24) };
  names.forEach(({ p, c }, i) => {
   const dsg = design(i, set); const cs = dsg.map((ch) => lin(hex(set[ch])));
   A.pa.set([p.cx, p.cy, p.rot, KINDS[p.kind]], i * 4); const bw = clamp(0.075 * Math.min(p.hw, p.hh) * (pitch / 1.4), 3.5, 13);
   A.pb.set([p.hw, p.hh, info[i].rect[0], info[i].rect[1]], i * 4);
   A.pc.set([0, 0, 0, bw], i * 4);
   cs.forEach((v, j) => A.col.set(v, (i * 4 + j) * 3)); A.felt.set(cs[0], i * 3);
   (info[i].pr || []).forEach((v, j) => A.pic.set(lin(v), (i * 7 + j) * 3));
  });
  const mk = (internal, w, h, mip) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, internal, w, h); const f = mip ? gl.LINEAR_MIPMAP_LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mip ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const freeOld = () => { if (built) for (const t of [built.hT, built.aT, built.nT]) gl.deleteTexture(t); };
  const atlasT = mk(gl.RGBA8, AW, AH, false), atlasT2 = mk(gl.RGBA8, AW, AH, false);
  for (const [t, d] of [[atlasT, atlas], [atlasT2, atlas2]]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, AW, AH, gl.RGBA, gl.UNSIGNED_BYTE, d); } yield;
  const hT = mk(gl.RGBA8, texW, texH, false), aT = mk(gl.SRGB8_ALPHA8, texW, texH, true), tT = mk(gl.RGBA8, texW, texH, false), nT = mk(gl.RGBA8, texW, texH, true);
  const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); [hT, aT, tT].forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]); gl.viewport(0, 0, texW, texH);
  const P1 = progs.bake; gl.useProgram(P1.p); const u = P1.u;
  gl.uniform2f(u('u_wh'), W, H); gl.uniform2f(u('u_tex'), texW, texH); gl.uniform1f(u('u_k'), k); gl.uniform1f(u('u_pitch'), pitch); gl.uniform3f(u('u_cloth'), ...cloths); gl.uniform1i(u('u_n'), n);
  gl.uniform4fv(u('u_pa'), A.pa); gl.uniform4fv(u('u_pb'), A.pb); gl.uniform4fv(u('u_pc'), A.pc); gl.uniform3fv(u('u_col'), A.col); gl.uniform3fv(u('u_pic'), A.pic);
  gl.uniform4f(u('u_pocket'), ...(lay.room.pocket ? lay.room.pocket.slice(0, 4) : [0, 0, 0, 0])); gl.uniform2f(u('u_seam'), lay.room.seams[0] ?? -1, lay.room.seams[1] ?? -1);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasT); gl.uniform1i(u('u_atlas'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, atlasT2); gl.uniform1i(u('u_atlas2'), 1); gl.activeTexture(gl.TEXTURE0); gl.enable(gl.SCISSOR_TEST);
  let bands = Math.max(3, Math.ceil((texW * texH) / 9e5)), bh = Math.ceil(texH / bands);
  for (let b = 0; b < bands; b++) { gl.scissor(0, b * bh, texW, bh); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); yield 'frame'; if (my !== token) return; }
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, nT, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, null, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, null, 0); gl.drawBuffers([gl.COLOR_ATTACHMENT0]);
  const P2 = progs.nrm; gl.useProgram(P2.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hT); gl.uniform1i(P2.u('u_h'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tT); gl.uniform1i(P2.u('u_t3'), 1); gl.uniform1f(P2.u('u_k'), k);
  bands = 2; bh = Math.ceil(texH / bands);
  for (let b = 0; b < bands; b++) { gl.scissor(0, b * bh, texW, bh); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.flush(); yield 'frame'; if (my !== token) return; }
  gl.disable(gl.SCISSOR_TEST); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, aT); gl.generateMipmap(gl.TEXTURE_2D); gl.bindTexture(gl.TEXTURE_2D, nT); gl.generateMipmap(gl.TEXTURE_2D);
  gl.deleteTexture(atlasT); gl.deleteTexture(atlasT2); gl.deleteTexture(tT); gl.deleteFramebuffer(fbo); freeOld();
  built = { W, H, k, dpr, texW, texH, hT, aT, nT, lay, set, A, info, names };
  return true;
 }
 function place() {
  const b = built; list.textContent = '';
  if (!b) return;
  b.lay.patches.forEach((p, i) => {
   const c = b.info[i].c; const li = document.createElement('li'); li.className = 'mt-name-patches__who'; const bt = document.createElement('button'); bt.type = 'button';
   li.style.cssText = `left:${p.cx - p.hw}px;top:${p.cy - p.hh}px;width:${p.hw * 2}px;height:${p.hh * 2}px;transform:rotate(${p.rot}rad)`;
   const nm = document.createElement('span'); nm.className = 'mt-name-patches__nm'; nm.textContent = p.name;
   nm.style.cssText = `position:absolute;left:${p.hw + c.tx - c.tw / 2}px;top:${p.hh + c.nameTop}px;width:${c.tw}px;font-size:${c.nm.size}px;line-height:1.04;text-align:center`;
   bt.append(nm);
   if (p.job) { bt.append(' '); const jb = document.createElement('span'); jb.className = 'mt-name-patches__jb'; jb.textContent = p.job; jb.style.cssText = c.jb ? `position:absolute;left:${p.hw + c.tx - c.tw / 2}px;top:${p.hh + c.jobTop}px;width:${c.tw}px;font-size:${c.jb.size}px;text-align:center` : 'position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)'; bt.append(jb); }
   bt.setAttribute('aria-label', `${p.name}${p.job ? `, ${p.job}` : ''}. Sew the name again`);
   const on = (e) => { state.hover = i; if (e.type === 'pointerenter' || e.type === 'pointermove') pick(i, e); else pick(i, null); state.liftT[i] = 1; wake(); };
   bt.addEventListener('pointerenter', on, { signal: off.signal }); bt.addEventListener('pointerleave', () => { state.liftT[i] = 0; wake(); }, { signal: off.signal });
   bt.addEventListener('focus', (e) => { if (bt.matches(':focus-visible')) on(e); }, { signal: off.signal }); bt.addEventListener('blur', () => { state.liftT[i] = 0; wake(); }, { signal: off.signal });
   bt.addEventListener('click', () => sew(i, 1.2), { signal: off.signal });
   li.append(bt); list.append(li);
  });
 }
 /** The corner the pointer is nearest to. */
 function pick(i, e) {
  const p = built.lay.patches[i]; let dx = 1, dy = 1;
  if (e) { const r = root.getBoundingClientRect(), z = r.width / (root.offsetWidth || 1) || 1; dx = (e.clientX - r.left) / z - p.cx; dy = (e.clientY - r.top) / z - p.cy; }
  if (!e) { dx = state.corner[i] ? state.corner[i][0] : 1; dy = state.corner[i] ? state.corner[i][1] : 1; }
  const sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1; state.corner[i] = [sx, sy]; const d = [sx * Math.SQRT1_2, sy * Math.SQRT1_2];
  const lx = Math.cos(-p.rot) * d[0] - Math.sin(-p.rot) * d[1], ly = Math.sin(-p.rot) * d[0] + Math.cos(-p.rot) * d[1];
  let t = 1 / Math.hypot(lx / p.hw, ly / p.hh);
  if (p.kind === 'bar') t = Math.min(p.hw / Math.abs(lx), p.hh / Math.abs(ly), (p.hw + p.hh - 0.62 * p.hh) / (Math.abs(lx) + Math.abs(ly)));
  built.edge[i] = [d[0], d[1], t * 0.985];
 }
 function sew(i, dur) { if (calm.matches) { state.sew[i] = { t0: -9, dur: 0.001 }; wake(); return; } state.sew[i] = { t0: performance.now() / 1000, dur }; wake(); }
 const progOf = (i, now) => { const s = state.sew[i]; if (!s) return 1; return clamp((now - s.t0) / s.dur, 0, 1); };
 function draw(now) {
  if (!built || !gl) return false;
  const b = built, n = b.lay.patches.length; const dt = Math.min(0.05, Math.max(0.001, now - (state.last || now - 0.016))); state.last = now; let busy = false;
  const cw = Math.round(b.W * b.dpr), ch = Math.round(b.H * b.dpr);
  if (cloth.width !== cw || cloth.height !== ch) { cloth.width = cw; cloth.height = ch; over.width = cw; over.height = ch; }
  const prog = new Float32Array(8).fill(1), lift = new Float32Array(8), ld = new Float32Array(32);
  for (let i = 0; i < n; i++) {
   const pr = calm.matches ? 1 : progOf(i, now); prog[i] = pr; if (pr < 1) busy = true;
   const T = state.liftT[i] || 0; let L = state.lift[i] || 0, V = state.liftV[i] || 0;
   if (calm.matches) { L = T; V = 0; } else { V += (170 * (T - L) - 17 * V) * dt; L += V * dt; }
   if (Math.abs(L - T) > 0.002 || Math.abs(V) > 0.01) busy = true; else { L = T; V = 0; }
   state.lift[i] = L; state.liftV[i] = V; lift[i] = Math.max(0, L);
   let X = state.thr[i] || 0, XV = state.thrV[i] || 0; const tt = calm.matches ? 0 : T; if (!calm.matches) { XV += (60 * (tt - X) - 3.2 * XV) * dt; X += XV * dt; } else { X = 0; XV = 0; }
   if (Math.abs(X - tt) > 0.003 || Math.abs(XV) > 0.02) busy = true; else if (calm.matches) X = 0; else { X = tt; XV = 0; }
   state.thr[i] = X; state.thrV[i] = XV;
   const e = b.edge[i]; if (e) ld.set(e, i * 4);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cw, ch); const P = progs.show; gl.useProgram(P.p); const u = P.u;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, b.aT); gl.uniform1i(u('u_alb'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b.nT); gl.uniform1i(u('u_nrm'), 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, b.hT); gl.uniform1i(u('u_h'), 2);
  gl.uniform2f(u('u_tex'), b.texW, b.texH); gl.uniform2f(u('u_cv'), cw, ch); gl.uniform2f(u('u_wh'), b.W, b.H); gl.uniform1f(u('u_k'), b.k); gl.uniform1f(u('u_dpr'), b.dpr); gl.uniform1i(u('u_n'), n);
  gl.uniform1fv(u('u_prog'), prog); gl.uniform1fv(u('u_lift'), lift); gl.uniform4fv(u('u_ld'), ld); gl.uniform4fv(u('u_pa'), b.A.pa); gl.uniform3fv(u('u_felt'), b.A.felt);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const g = ctx2; g.setTransform(b.dpr, 0, 0, b.dpr, 0, 0); g.clearRect(0, 0, b.W, b.H);
  for (let i = 0; i < n; i++) { const p = b.lay.patches[i], c = b.info[i].c, col = SETS[o.threads] || SETS.Workwear; const dsg = design(i, col);
   if (state.thr[i] > 0.004 && b.edge[i]) thread(g, p, b.edge[i], state.thr[i], state.thrV[i], col[dsg[1]], now);
   if (prog[i] > 0 && prog[i] < 1) needle(g, p, c, prog[i], col[dsg[2]], now, i); }
  return busy;
 }
 function thread(g, p, e, x, v, colour, now) {
  const d = [e[0], e[1]], nrm = [-d[1], d[0]], rx = Math.cos(p.rot), ry = Math.sin(p.rot);
  const A = [p.cx + d[0] * e[2] * 0.97, p.cy + d[1] * e[2] * 0.97]; const len = 8 + 40 * Math.max(0, x), sway = Math.sin(now * 17) * v * 2.4 + v * 5;
  const B = [A[0] + d[0] * len * 0.55 + nrm[0] * (6 + sway), A[1] + d[1] * len * 0.55 + nrm[1] * (6 + sway)], C = [A[0] + d[0] * len + nrm[0] * (-8 + sway * 1.6), A[1] + d[1] * len + nrm[1] * (-8 + sway * 1.6) + 5 * x];
  void rx; void ry;
  const path = () => { g.beginPath(); g.moveTo(A[0], A[1]); g.quadraticCurveTo(B[0], B[1], C[0], C[1]); };
  g.lineCap = 'round'; path(); g.strokeStyle = 'rgba(8,10,24,.38)'; g.lineWidth = 2.4; g.save(); g.translate(1.6, 2.2); g.stroke(); g.restore();
  path(); g.strokeStyle = colour; g.lineWidth = 2; g.stroke(); path(); g.strokeStyle = 'rgba(255,250,235,.55)'; g.lineWidth = 0.8; g.save(); g.translate(-0.5, -0.6); g.stroke(); g.restore();
  path(); g.setLineDash([1.2, 2.6]); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 2; g.stroke(); g.setLineDash([]);
 }
function needle(g, p, c, pr, colour, now, i) {
  const e = built.info[i].ends; if (!e.length) return; const j = Math.min(e.length / 2 - 1, Math.floor(pr * (e.length / 2))), lx = e[j * 2], ly = e[j * 2 + 1];
  const cs = Math.cos(p.rot), sn = Math.sin(p.rot); const X = p.cx + lx * cs - ly * sn, Y = p.cy + lx * sn + ly * cs;
  g.save(); g.translate(X, Y); g.rotate(0.5); g.lineCap = 'round';
  g.strokeStyle = 'rgba(6,8,20,.35)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(2.5, 2.5); g.lineTo(2.5, -38); g.stroke();
  const gr = g.createLinearGradient(-1.5, 0, 1.5, 0); gr.addColorStop(0, '#f6f7f9'); gr.addColorStop(0.5, '#aeb4bd'); gr.addColorStop(1, '#5d636d'); g.strokeStyle = gr; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -38); g.stroke();
  g.strokeStyle = 'rgba(20,24,34,.8)'; g.lineWidth = 0.9; g.beginPath(); g.ellipse(0, -31, 0.5, 2.6, 0, 0, 6.3); g.stroke();
  g.strokeStyle = colour; g.lineWidth = 1.6; g.beginPath(); g.moveTo(0, -31); g.bezierCurveTo(-9, -22, -5, -4, -14, 10); g.stroke(); g.restore();
 }
 const loop = (ms) => { raf = 0; if (dead.v) return; const busy = draw(ms / 1000); if (busy) raf = requestAnimationFrame(loop); };
 const wake = () => { if (!raf && built && !dead.v) raf = requestAnimationFrame(loop); };
 const progs = {};
 function programs() {
  const mkp = (frag) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); gl.attachShader(p, sh); } gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); const at = {}; return { p, u: (nme) => (at[nme] ??= gl.getUniformLocation(p, nme)), ok: gl.getProgramParameter(p, gl.LINK_STATUS) }; };
  progs.bake = mkp(BAKE); progs.nrm = mkp(NORMALS); progs.show = mkp(SHOW);
  return progs.bake.ok && progs.nrm.ok && progs.show.ok;
 }
 function start() {
  const my = ++token; clearTimeout(timer); const gen = build(my);
  const pump = (val) => {
   if (dead.v || my !== token) return; const t0 = performance.now();
   for (;;) {
    let s; try { s = gen.next(val); } catch { fail(); return; } val = undefined;
    if (s.done) { if (s.value && my === token) finish(); return; }
    const v = s.value;
    if (v && typeof v.then === 'function') { v.then((r) => pump(r), () => pump()); return; }
    if (v === 'frame') { requestAnimationFrame(() => pump()); return; }
    if (performance.now() - t0 > 7) { timer = setTimeout(() => pump(), 0); return; }
   }
  };
  timer = setTimeout(() => pump(), 0);
 }
 function fail() { root.removeAttribute('data-gl'); built = null; plain(); }
 /** Without the graphics chip the patches stay plain felt, laid. */
 function plain() {
  const { w: W, h: H } = boxOf(root); const people = parsePeople(o.people).length ? parsePeople(o.people) : parsePeople(SAMPLE); const lay = plan(W, H, people, o);
  list.textContent = '';
  for (const p of lay.patches) {
   const li = document.createElement('li'); li.className = 'mt-name-patches__who'; li.style.cssText = `left:${p.cx - p.hw}px;top:${p.cy - p.hh}px;width:${p.hw * 2}px;height:${p.hh * 2}px;transform:rotate(${p.rot}rad)`;
   const bt = document.createElement('button'); bt.type = 'button'; bt.style.cssText = 'display:grid;place-content:center;gap:2px';
   const nm = document.createElement('span'); nm.className = 'mt-name-patches__nm'; nm.textContent = p.name; nm.style.fontSize = '20px'; bt.append(nm);
   if (p.job) { const jb = document.createElement('span'); jb.className = 'mt-name-patches__jb'; jb.textContent = p.job; bt.append(jb); }
   li.append(bt); list.append(li);
  }
 }
 function arrive() {
  if (arrived || !built || calm.matches) return; arrived = true; const t = performance.now() / 1000;
  built.lay.patches.forEach((_, i) => { state.sew[i] = { t0: t + i * 0.07, dur: 0.95 }; }); wake();
 }
 function finish() {
  built.edge = []; const n = built.lay.patches.length;
  for (let i = 0; i < n; i++) { state.lift[i] = 0; state.liftV[i] = 0; state.liftT[i] = 0; state.thr[i] = 0; state.thrV[i] = 0; state.sew[i] = undefined; pick(i, null); }
  place(); root.setAttribute('data-ready', ''); if (visible) arrive(); draw(performance.now() / 1000); wake();
 }
 let lastKey = '';
 const ask = () => cloth.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
 gl = ask();
 if (gl?.isContextLost()) { const fresh = cloth.cloneNode(false); cloth.replaceWith(fresh); cloth = fresh; gl = ask(); }
 if (gl && programs()) {
  root.setAttribute('data-gl', '1'); gl.bindVertexArray(gl.createVertexArray()); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const ro = new ResizeObserver(() => { const b = boxOf(root), k = `${Math.round(b.w)}x${Math.round(b.h)}`; if (k === lastKey) return; const first = !lastKey; lastKey = k; clearTimeout(slice); slice = setTimeout(start, first ? 0 : 140); });
  ro.observe(root); off.signal.addEventListener('abort', () => ro.disconnect());
  const io = new IntersectionObserver((es) => { for (const e of es) { visible = e.isIntersecting; if (visible) arrive(); } }, { threshold: 0.12 });
  io.observe(root); off.signal.addEventListener('abort', () => io.disconnect());
  document.fonts.addEventListener('loadingdone', () => { if (!fontsOk && document.fonts.check('40px "Tilt Warp"', 'Ab') && document.fonts.check('700 14px "Familjen Grotesk"', 'AB')) start(); }, { signal: off.signal });
  cloth.addEventListener('webglcontextlost', (e) => { e.preventDefault(); built = null; }, { signal: off.signal });
  cloth.addEventListener('webglcontextrestored', () => { if (programs()) start(); }, { signal: off.signal });
 } else { const ro = new ResizeObserver(plain); ro.observe(root); off.signal.addEventListener('abort', () => ro.disconnect()); }
 return {
  update(next) {
   o = { ...o, ...next }; if (!gl) { plain(); return; }
   arrived = true; compactW = null; clearTimeout(slice); slice = setTimeout(start, 60);
  },
  replay() { if (!built) return; const t = performance.now() / 1000; built.lay.patches.forEach((_, i) => { state.sew[i] = calm.matches ? undefined : { t0: t + i * 0.07, dur: 0.95 }; }); wake(); },
  destroy() { dead.v = true; token++; off.abort(); cancelAnimationFrame(raf); clearTimeout(timer); clearTimeout(slice); if (gl) { for (const t of built ? [built.hT, built.aT, built.nT] : []) gl.deleteTexture(t); gl.getExtension('WEBGL_lose_context')?.loseContext(); } list.replaceChildren(...kept.map((n) => n.cloneNode(true))); root.removeAttribute('data-ready'); root.removeAttribute('data-gl'); built = null; },
 };
}
