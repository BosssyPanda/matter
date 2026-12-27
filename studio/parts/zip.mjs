// Studio for parts/navigation/zip: the hardware of the zip, rendered once from scratch.
//   node studio/parts/zip.mjs        writes public/assets/parts/zip/{brass,steel,black,pull}.webp and puts the sprite table into parts/navigation/zip/script.js
// A finely sampled distance-field render (3 x 3 samples a pixel): every piece is a height field with an outline, lit by ONE lamp at the top left,
// mirrored in a sky with a window, with real occlusion from the shape (hollows, crimps, the tunnel under the bridge). u = 1 is the height of the strip,
// drawn here at 400 px. Units: 1 mm is about .03 u.
import sharp from 'sharp';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'public', 'assets', 'parts', 'zip');
const U = 400, SS = 3, DEG = Math.PI / 180;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (a, b, s = 0) => { let h = Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(s | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const l2s = (v) => { v = clamp(v, 0, 1); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
const SH0 = 1 - Math.exp(-1.3), shoulder = (c) => (1 - Math.exp(-1.3 * c)) / SH0;
const LN = Math.hypot(0.5, 0.56, 0.66), LX = -0.5 / LN, LY = -0.56 / LN, LZ = 0.66 / LN, HN = Math.hypot(LX, LY, LZ + 1);
const KEY = 0.8, AMB = 0.2;

const METALS = {
  brass: { F: [1.02, 0.55, 0.08], white: 0.0 },
  steel: { F: [0.66, 0.68, 0.72], white: 0.0 },
  black: { F: [0.05, 0.05, 0.056], white: 0.5 },
};
const OUT3 = [0, 0, 0];
/** Metal mirrors a sky: bright above and in front, a softbox window at the top left, a hard lamp edge, a dark floor below. */
function metal(nx, ny, nz, M, ao, polish) {
  const rx = 2 * nz * nx, ry = 2 * nz * ny, rz = 2 * nz * nz - 1;
  let env = 0.05 + 0.85 * sstep(-0.42, 0.72, 0.55 * -ry + 0.4 * rz - 0.1);
  if (polish > 1) env *= 0.5;
  if (ry > 0.4) env *= 1 - 0.7 * sstep(0.4, 0.9, ry);                       // the floor: dark cloth
  const dl = Math.max(0, rx * LX + ry * LY + rz * LZ);
  let lobe = dl ** 40 * 2.4 + dl ** 7 * 0.25;
  const wx = (rx + 0.3) / 0.2, wy = (ry + 0.52) / 0.12;                     // one window, sharp edges
  const win = Math.min(polish, 1) * (polish > 1 ? 1.9 : 1) * (1 - sstep(0.92, 1.0, Math.max(Math.abs(wx), Math.abs(wy)))) * (rz > 0 ? 1 : 0);
  for (let k = 0; k < 3; k++) { const F = M.F[k]; OUT3[k] = (env * F + lobe * (F * (1 - M.white) + M.white) + win * (0.55 * F + 0.45) * 1.15) * ao; }
  return OUT3;
}
function diffuse(nx, ny, nz, alb, ao, sheen) {
  const ndl = Math.max(0, nx * LX + ny * LY + nz * LZ), ndh = Math.max(0, (nx * LX + ny * LY + nz * (LZ + 1)) / HN);
  const d = AMB * ao + KEY * ndl / LZ * (0.55 + 0.45 * ao), sp = sheen ? ndh ** 18 * sheen + ndh ** 70 * sheen * 0.8 : 0;
  for (let k = 0; k < 3; k++) OUT3[k] = alb[k] * d + sp;
  return OUT3;
}

// ---------------------------------------------------------------- shapes (x right, y down, units of u)
const S = { d: 0, h: 0, ao: 1, k: 1, p: 1 };
const sdBox = (x, y, hx, hy, r) => { const qx = Math.abs(x) - (hx - r), qy = Math.abs(y) - (hy - r); return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const round = (t, w) => Math.sqrt(Math.max(0, 1 - (1 - clamp(t / w, 0, 1)) ** 2));

/** A stamped tooth: a straight-sided body clamped round the cord of the tape (a crimp across it), and a head that is a little wedge, with a small nib on one side and a hollow on the other. s = 0 is the cord. */
function tooth(x, s) {
  const hw = lerp(0.0275, 0.0215, clamp(s / 0.048, 0, 1));
  const d = sdBox(x / (hw / 0.0275), s + 0.006, 0.0275, 0.054, 0.011) * 1, t = -d;
  let h = 0.014 * round(t, 0.011) + 0.008 * clamp(1 - (x / hw) ** 2, 0, 1) * sstep(-0.058, -0.03, s) + 0.005 * clamp(1 - (x / hw) ** 2, 0, 1) * sstep(-0.006, 0.01, s);
  let ao = 1;
  const crimp = Math.exp(-(((s + 0.004) / 0.0035) ** 2)); h -= 0.005 * crimp; ao -= 0.5 * crimp;                 // where the clamp meets the head
  const claw = Math.exp(-(((Math.abs(x) - 0.019) / 0.0045) ** 2)) * sstep(-0.058, -0.045, s) * (1 - sstep(-0.02, -0.01, s)); h += 0.004 * claw;
  const cord = Math.exp(-(((s + 0.03) / 0.006) ** 2)); h -= 0.0025 * cord; ao -= 0.18 * cord;
  const nib = Math.hypot(x - 0.0135, s - 0.028); if (nib < 0.0065) h += 0.007 * Math.sqrt(1 - (nib / 0.0065) ** 2);
  const hol = Math.hypot(x + 0.0125, s - 0.026); if (hol < 0.0085) { const q = 1 - (hol / 0.0085) ** 2; h -= 0.007 * q; ao -= 0.45 * q; }
  S.d = d * 1; S.h = t > 0 ? h : 0; S.ao = clamp(ao, 0.2, 1); S.k = 1; S.p = 1;
}
const toothUp = (x, y) => tooth(x, y), toothLo = (x, y) => tooth(-x, -y);

/** The slider, seen straight from above, a shield: the open side wide with two round shoulders, a waist, the closed side narrow and round. Two plates; the teeth go into a dark mouth at both ends. */
const outline = (x, y) => smin(sdBox(x - 0.085, y, 0.155, 0.165, 0.105), sdBox(x + 0.115, y, 0.125, 0.1, 0.1), 0.07);
const LINES = Array.from({ length: 12 }, (_, i) => ({ x: (hash(i, 1, 90) - 0.5) * 0.42, y: (hash(i, 2, 90) - 0.5) * 0.26, a: hash(i, 3, 90) * Math.PI, l: 0.02 + hash(i, 4, 90) * 0.09 }));
function slider(x, y) {
  const dLow = outline(x, y), ends = sstep(0.14, 0.215, Math.abs(x));
  const dTop = outline(x + 0.004, y + 0.006) + 0.01 + 0.014 * ends;
  const tt = -dTop, tl = -dLow;
  let h, ao = 1, p = 1, k = 1;
  if (tt > 0) {
    p = 1.7;
    h = 0.03 + 0.022 * round(tt, 0.022) + 0.044 * round(tt, 0.13);                                   // polished, edges worn to 0.8 mm, domed in the middle
    for (const L of LINES) {
      const c = Math.cos(L.a), s = Math.sin(L.a), px = x - L.x, py = y - L.y, along = px * c + py * s, across = -px * s + py * c;
      if (Math.abs(along) < L.l) { const w = 1 - sstep(0, 0.0016, Math.abs(across)); if (w > 0) { h -= 0.0003 * w; ao -= 0.05 * w; } }
    }
  } else if (tl > 0) {                                                                                // the lower plate: a thin second edge, and the dark mouth at both ends
    h = 0.012 * round(tl, 0.01); ao = 0.7;
    const mouth = sstep(0.12, 0.2, Math.abs(x)); if (mouth > 0) ao *= 1 - 0.9 * mouth;
    p = 0.2;
  } else h = 0;
  S.d = dLow; S.h = h; S.ao = clamp(ao, 0.04, 1); S.k = 1; S.p = p;
}
/** The bridge: a small arch standing up lengthwise with a hole under it. */
function arch(x, y) {
  const d = Math.hypot(Math.max(Math.abs(x) - 0.052, 0), y) - 0.03, t = -d;
  const along = clamp((x + 0.082) / 0.164, 0, 1), crest = Math.sin(Math.PI * along) ** 0.6;
  let h = (0.05 * round(t, 0.03)) * (0.45 + 0.55 * crest), ao = 1;
  const tunnel = sstep(0.045, 0.078, Math.abs(x)) * (1 - sstep(0.016, 0.03, Math.abs(y))); ao -= 0.9 * tunnel;
  S.d = d; S.h = t > 0 ? h : 0; S.ao = clamp(ao, 0.05, 1); S.k = 1; S.p = 1;
}
/** The ring that goes through the bridge: a loop of round wire. It holds the pull. */
function ring(x, y) {
  const cy = 0.066, ax = 0.034, ay = 0.066, e = Math.hypot(x / ax, (y - cy) / ay), dd = Math.abs(e - 1) * Math.min(ax, ay) * 0.98, d = dd - 0.0085, t = -d;
  const over = y < 0.0 ? 0.55 : 1;                                                                  // the top of the wire goes under the bridge
  S.d = d; S.h = t > 0 ? 0.015 * Math.sqrt(Math.max(0, 1 - (dd / 0.0085) ** 2)) + 0.01 : 0; S.ao = over; S.k = 1; S.p = 1;
}
function stop(x, y) {
  const d = sdBox(x, y, 0.03, 0.09, 0.02), t = -d; let h = 0.03 * round(t, 0.022), ao = 1;
  const pin = Math.hypot(x, y); if (pin < 0.011) { h -= 0.012 * (1 - (pin / 0.011) ** 2); ao -= 0.5; }
  if (Math.abs(y) < 0.003) { h -= 0.004; ao -= 0.4; }
  S.d = d; S.h = t > 0 ? h : 0; S.ao = clamp(ao, 0.2, 1); S.k = 1; S.p = 1;
}
function rivet(x, y) {
  const r = Math.hypot(x, y); let h = 0, ao = 1; const d = r - 0.034;
  if (r < 0.022) h = 0.03 + 0.016 * Math.sqrt(1 - (r / 0.022) ** 2); else if (r < 0.034) { h = 0.024; ao = 0.6; }
  S.d = d; S.h = h; S.ao = ao; S.k = 1; S.p = 1;
}
/** The pull: leather 2.5 mm thick, a little curved, a darker polished cut edge, stitched. Drawn in neutral grey so the page can colour it. */
const BEND = (y) => 0.02 * ((y - 0.05) / 0.4) ** 2;
function pullShape(thread) {
  const W = 0.052, top = 0.03, bot = 0.45, cb = bot - W;
  return (x0, y) => {
    const x = x0 - BEND(y);
    const d = Math.max(sdBox(x, y - (top + bot) / 2, W, (bot - top) / 2, 0.03), y > cb ? Math.hypot(x, y - cb) - W : -1), t = -d;
    let h = 0.016 * round(t, 0.012) + 0.005 * clamp(t / 0.04, 0, 1), ao = 1, k = 2;
    const cs = 0.0095, gx = x / cs, gy = y / cs, ci = Math.floor(gx), cj = Math.floor(gy);
    let f1 = 9, f2 = 9;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const px = ci + a + hash(ci + a, cj + b, 31), py = cj + b + hash(ci + a, cj + b, 32), dd = Math.hypot(gx - px, gy - py); if (dd < f1) { f2 = f1; f1 = dd; } else if (dd < f2) f2 = dd; }
    const crack = sstep(0, 0.3, f2 - f1); h += 0.0014 * crack; ao *= 0.8 + 0.2 * crack;
    if (t < 0.012) { k = 5; h = 0.016 * round(t, 0.012); ao = 1; }                                  // the cut edge: darker, polished
    const SR = W - 0.022, S0 = top + 0.02, DASH = 0.021;
    let dc, u2;
    if (y < cb) { dc = Math.abs(Math.abs(x) - SR); u2 = x >= 0 ? y - S0 : 2 * (cb - S0) + Math.PI * SR - (y - S0); } else { dc = Math.abs(Math.hypot(x, y - cb) - SR); u2 = (cb - S0) + SR * Math.atan2(y - cb, x); }
    let sd = 9;
    if (t > 0.012 && y > S0) { const along = (((u2 + dc * 0.45) / DASH) % 1 + 1) % 1 - 0.5; sd = Math.hypot(dc, Math.max(Math.abs(along) * DASH - 0.0058, 0)) - 0.0031; h -= 0.0035 * (1 - sstep(0, 0.008, sd)); ao *= 1 - 0.3 * (1 - sstep(0, 0.008, sd)); if (sd < 0) { h += 0.0036 * Math.sqrt(Math.max(0, 1 - (sd / -0.0031) ** 2)); k = 3; ao = 0.85; } }
    if (thread) { S.d = sd < 0 ? sd : 0.01; S.h = sd < 0 ? h : 0; S.ao = ao; S.k = 3; S.p = 1; return; }
    S.d = d; S.h = t > 0 ? h : 0; S.ao = clamp(ao, 0.2, 1); S.k = k === 3 ? 2 : k; S.p = 1;
  };
}

// ---------------------------------------------------------------- the render
function render(ev, shade, box, ang = 0) {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const pts = [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]].map(([x, y]) => [(x * ca - y * sa) * U, (x * sa + y * ca) * U]);
  const mnx = Math.min(...pts.map((p) => p[0])), mxx = Math.max(...pts.map((p) => p[0])), mny = Math.min(...pts.map((p) => p[1])), mxy = Math.max(...pts.map((p) => p[1]));
  const P = 3, ox = Math.ceil(-mnx) + P, oy = Math.ceil(-mny) + P, w = ox + Math.ceil(mxx) + P, h = oy + Math.ceil(mxy) + P;
  const data = Buffer.alloc(w * h * 4);
  const at = (X, Y) => ev((X * ca + Y * sa) / U, (-X * sa + Y * ca) / U);
  for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let q = 0; q < SS * SS; q++) {
      const X = px + ((q % SS) + 0.5) / SS - ox, Y = py + (Math.floor(q / SS) + 0.5) / SS - oy;
      at(X, Y); const cov = clamp(0.5 - S.d * U, 0, 1); if (cov <= 0) continue;
      const h0 = S.h, ao = S.ao, k = S.k, p = S.p;
      at(X + 0.5, Y); const hr = S.h; at(X - 0.5, Y); const hl = S.h; at(X, Y + 0.5); const hd = S.h; at(X, Y - 0.5); const hu = S.h;
      const gx = clamp((hr - hl) * U, -4, 4), gy = clamp((hd - hu) * U, -4, 4), nl = 1 / Math.sqrt(1 + gx * gx + gy * gy);
      const o = shade(k, -gx * nl, -gy * nl, nl, ao, h0, p);
      r += cov * shoulder(o[0]); g += cov * shoulder(o[1]); b += cov * shoulder(o[2]); a += cov;
    }
    const i = (py * w + px) * 4;
    if (a > 0) { data[i] = l2s(r / a); data[i + 1] = l2s(g / a); data[i + 2] = l2s(b / a); data[i + 3] = Math.round(255 * a / (SS * SS)); }
  }
  return { w, h, ox, oy, data };
}
const metalShade = (M) => (k, nx, ny, nz, ao, h, p) => metal(nx, ny, nz, M, ao, p);
const pullShade = (k, nx, ny, nz, ao) => {
  if (k === 3) return diffuse(nx, ny, nz, [0.9, 0.82, 0.62], ao, 0.22);
  if (k === 5) { const o = diffuse(nx, ny, nz, [0.42, 0.42, 0.42], ao, 0.32); return o; }
  return diffuse(nx, ny, nz, [1, 1, 1], ao, 0.1);
};

// ---------------------------------------------------------------- sheets
function pack(items) {
  const W = 1024; let x = 0, y = 0, rowH = 0; const at = [];
  for (const it of items) { if (x + it.w > W) { x = 0; y += rowH + 1; rowH = 0; } at.push({ x, y }); x += it.w + 1; rowH = Math.max(rowH, it.h); }
  return { W, H: y + rowH + 1, at };
}
async function sheet(name, items) {
  const { W, H, at } = pack(items), buf = Buffer.alloc(W * H * 4);
  items.forEach((it, n) => { for (let j = 0; j < it.h; j++) it.data.copy(buf, ((at[n].y + j) * W + at[n].x) * 4, j * it.w * 4, (j + 1) * it.w * 4); });
  const file = join(OUT, `${name}.webp`);
  await sharp(buf, { raw: { width: W, height: H, channels: 4 } }).webp({ quality: 80, alphaQuality: 85, effort: 5 }).toFile(file);
  return { file, rects: items.map((it, n) => ({ n: it.n, x: at[n].x, y: at[n].y, w: it.w, h: it.h, ox: it.ox, oy: it.oy })), W, H };
}
mkdirSync(OUT, { recursive: true });
const ANG = [-12, 0, 12], table = {};
const plan = { brass: ['tooth', 'stop', 'rivet'], steel: ['tooth', 'stop', 'rivet', 'slider', 'arch', 'ring'], black: ['tooth', 'stop', 'rivet', 'slider', 'arch', 'ring'] };
for (const [name, parts] of Object.entries(plan)) {
  const M = METALS[name], sh = metalShade(M), items = [];
  const add = (n, ev, box, ang = 0) => { const r = render(ev, sh, box, ang); items.push({ n, ...r }); };
  if (parts.includes('tooth')) for (const a of ANG) { add(`up${a}`, toothUp, [-0.036, -0.066, 0.036, 0.054], a * DEG); add(`lo${a}`, toothLo, [-0.036, -0.054, 0.036, 0.066], a * DEG); }
  add('stop', stop, [-0.032, -0.092, 0.032, 0.092]); add('rivet', rivet, [-0.036, -0.036, 0.036, 0.036]);
  if (parts.includes('slider')) { add('slider', slider, [-0.25, -0.18, 0.25, 0.18]); add('arch', arch, [-0.09, -0.035, 0.09, 0.035]); add('ring', ring, [-0.045, -0.012, 0.045, 0.14]); }
  table[name] = await sheet(name, items);
}
{
  const items = [], ev = pullShape(false), tv = pullShape(true);
  items.push({ n: 'body', ...render(ev, pullShade, [-0.075, 0.02, 0.075, 0.47]) }); items.push({ n: 'thread', ...render(tv, pullShade, [-0.075, 0.02, 0.075, 0.47]) });
  table.pull = await sheet('pull', items);
}
let total = 0; const { statSync } = await import('node:fs');
for (const [n, t] of Object.entries(table)) { const kb = statSync(t.file).size / 1024; total += kb; process.stdout.write(`${n}.webp ${t.W}x${t.H} ${kb.toFixed(1)} KB\n`); }
process.stdout.write(`total ${total.toFixed(1)} KB\n`);
const atlas = Object.fromEntries(Object.entries(table).map(([n, t]) => [n, { w: t.W, h: t.H, r: Object.fromEntries(t.rects.map((r) => [r.n, [r.x, r.y, r.w, r.h, r.ox, r.oy]])) }]));
const file = join(ROOT, 'parts', 'navigation', 'zip', 'script.js');
let js = readFileSync(file, 'utf8');
const a = js.indexOf('// ATLAS-BEGIN'), b = js.indexOf('// ATLAS-END');
if (a < 0 || b < 0) throw new Error('script.js has no ATLAS markers');
js = js.slice(0, a) + `// ATLAS-BEGIN (written by studio/parts/zip.mjs)\nconst ATLAS = ${JSON.stringify(atlas)};\nconst U_REF = ${U};\n` + js.slice(b);
writeFileSync(file, js);
