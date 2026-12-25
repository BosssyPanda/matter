// A picture whose notes are pulled out of its own pixels. The picture is read once: the places whose colour stands out
// from everything around them (and from the table they lie on) are the details, and at each one the colour that is
// really there is measured in linear light, named in plain words and written down as a code. A ring marks the spot, a
// line in that very colour runs out of the picture, and the note at its end is a solid chip of it. Choosing a note flies
// the picture to its detail on a heavy spring while the small ring grows into the lens you look through.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - (1 - t) ** 3;
const easeBack = (t) => { const c = 1.9; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
const N = 4;
const MAX_ZOOM_PX = 2.6;   // the picture is never shown at more than this many screen pixels per picture pixel
const STEP = 1 / 250;      // springs run in steps of 4 ms
const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ---- colour: sRGB <-> linear <-> OKLab, and names -------------------------------------------------------------
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const v = i / 255; LIN[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
const enc = (v) => { v = clamp(v, 0, 1); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; };
function lab(r, g, b) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const hexOfLin = (c) => `#${c.map((v) => Math.round(enc(v) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

const NAMES = [
  ['Near black', '#131212'], ['Soot', '#231f1d'], ['Charcoal', '#35322f'], ['Graphite', '#4c4a48'], ['Slate grey', '#6b6d72'], ['Pewter', '#8a8d90'], ['Stone grey', '#918a80'],
  ['Silver', '#bfc2c4'], ['Ash', '#b5aea4'], ['Putty', '#cdc3b1'], ['Bone', '#dcd3bf'], ['Ivory', '#ebe3cf'], ['Chalk white', '#f2efe8'], ['Warm white', '#f6f0e2'],
  ['Espresso', '#2a170f'], ['Dark chocolate', '#3e2217'], ['Umber', '#5e3b27'], ['Walnut', '#70482f'], ['Chestnut', '#7e3f28'], ['Cocoa', '#8a5a44'], ['Caramel', '#a9703b'],
  ['Tan', '#b58b5e'], ['Warm sand', '#c98a5e'], ['Pale sand', '#e0c7a3'], ['Wheat', '#d9b76f'],
  ['Oxblood', '#4d1a1c'], ['Burgundy', '#6a1f30'], ['Brick red', '#9a3a2d'], ['Rust', '#a24b25'], ['Terracotta', '#c45e3c'], ['Clay', '#b5705a'], ['Tomato red', '#dd4b32'],
  ['Signal red', '#d72d14'], ['Crimson', '#a5122b'], ['Coral', '#ee7a66'], ['Salmon', '#f09c86'], ['Dusty pink', '#d6a29b'], ['Blush', '#edcfc7'], ['Hot pink', '#e2457e'],
  ['Rose', '#c25a78'], ['Raspberry', '#a8225f'], ['Magenta', '#b0207a'], ['Plum', '#5a2447'], ['Aubergine', '#2c1227'], ['Mauve', '#8c6a8e'], ['Lilac', '#b9a5d4'],
  ['Lavender', '#a99bd9'], ['Violet', '#6f4cb3'], ['Indigo', '#35297a'],
  ['Burnt orange', '#c75a1b'], ['Orange', '#f07c1e'], ['Apricot', '#f2a56b'], ['Amber', '#e39a1c'], ['Mustard', '#c89a19'], ['Ochre', '#b98a2f'], ['Gold', '#d2a62e'],
  ['Brass', '#b08b3e'], ['Bronze', '#7c5c2c'], ['Copper', '#b3633a'], ['Butter yellow', '#f1d470'], ['Lemon yellow', '#f2e04c'], ['Cream', '#f1e5bc'], ['Straw', '#e3ce8b'],
  ['Olive', '#6b6a24'], ['Moss green', '#5e7a2f'], ['Leaf green', '#4c9a3b'], ['Grass green', '#6bb04a'], ['Lime', '#a9cb3c'], ['Sage', '#a3ae8d'], ['Fern', '#3e6b3c'],
  ['Forest green', '#1f4d33'], ['Bottle green', '#14392a'], ['Mint', '#a9d9be'], ['Jade', '#2e8b6f'], ['Pine', '#20463e'],
  ['Petrol teal', '#236c70'], ['Teal', '#1e8686'], ['Deep teal', '#0f4548'], ['Turquoise', '#35b3b0'], ['Aqua', '#75c6cb'], ['Sky blue', '#7db5e3'], ['Powder blue', '#bdd3e5'],
  ['Cornflower', '#6f90d8'], ['Cobalt blue', '#2a4ca6'], ['Royal blue', '#2346c8'], ['Ultramarine', '#2b2ea0'], ['Navy', '#152350'], ['Midnight blue', '#0c1328'],
  ['Pear green', '#95a336'], ['Khaki', '#a08c63'], ['Burnt sienna', '#983d14'], ['Dusty coral', '#d4836e'], ['Old rose', '#9b5653'], ['Old brass', '#6c5a22'], ['Vermilion', '#e2401f'], ['Peach', '#f6b79a'],
  ['Steel blue', '#5c7b9a'], ['Slate blue', '#4c5c7c'], ['Denim', '#3e5f8c'],
].map(([name, hex]) => ({ name, lab: lab(LIN[parseInt(hex.slice(1, 3), 16)], LIN[parseInt(hex.slice(3, 5), 16)], LIN[parseInt(hex.slice(5, 7), 16)]) }));
function nameOf(l3, used) {
  let best = NAMES[0]; let bd = Infinity;
  for (const n of NAMES) { if (used && used.has(n.name)) continue; const d = (n.lab[0] - l3[0]) ** 2 * 1.1 + (n.lab[1] - l3[1]) ** 2 + (n.lab[2] - l3[2]) ** 2; if (d < bd) { bd = d; best = n; } }
  return { name: best.name, d: Math.sqrt(bd) };
}
const luminance = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// ---- reading the picture: a 480 px copy to measure colour on and a small map of where the details are -----------
/** The photograph unpacked once: drawing from the compressed file again and again, at another size each time, costs a fifth of a second a frame. */
function unpack(img) { const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; const x = c.getContext('2d', { alpha: false }); if (!x) return null; x.drawImage(img, 0, 0); return c; }

function readPicture(img) {
  const nw = img.naturalWidth; const nh = img.naturalHeight;
  if (!nw || !nh) return null;
  const k = Math.min(1, 480 / Math.max(nw, nh));
  const w = Math.max(8, Math.round(nw * k)); const h = Math.max(8, Math.round(nh * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0, w, h);
  let d;
  try { d = cx.getImageData(0, 0, w, h).data; } catch { return null; }
  const rgb = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) { rgb[i * 3] = LIN[d[i * 4]]; rgb[i * 3 + 1] = LIN[d[i * 4 + 1]]; rgb[i * 3 + 2] = LIN[d[i * 4 + 2]]; }
  return { w, h, rgb, nw, nh };
}

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h); const out = new Float32Array(w * h); const span = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0; const row = y * w;
    for (let x = -r; x <= r; x++) s += src[row + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) { tmp[row + x] = s / span; s += src[row + clamp(x + r + 1, 0, w - 1)] - src[row + clamp(x - r, 0, w - 1)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / span; s += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x]; }
  }
  return out;
}

// The table the thing lies on: the colour most of the picture's border agrees with.
function groundOf(L, A, B, mw, mh) {
  const e = Math.max(1, Math.round(Math.min(mw, mh) * 0.07)); const list = [];
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if ((x < e || y < e || x >= mw - e || y >= mh - e) && (x + y) % 3 === 0) { const i = y * mw + x; list.push([L[i], A[i], B[i]]); }
  let best = list[0]; let most = -1;
  for (const a of list) { let c = 0; for (const b of list) if (dist3(a, b) < 0.07) c++; if (c > most) { most = c; best = a; } }
  return best;
}

// Candidates: flat ground inside a shape, in a colour that differs from its surroundings and from the table.
function findDetails(pic) {
  const f = Math.max(1, Math.ceil(Math.max(pic.w, pic.h) / 120));
  const mw = Math.max(4, Math.floor(pic.w / f)); const mh = Math.max(4, Math.floor(pic.h / f));
  const L = new Float32Array(mw * mh); const A = new Float32Array(mw * mh); const B = new Float32Array(mw * mh);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    let r = 0; let g = 0; let b = 0; let c = 0;
    for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const p = ((y * f + j) * pic.w + (x * f + i)) * 3; r += pic.rgb[p]; g += pic.rgb[p + 1]; b += pic.rgb[p + 2]; c++; }
    const o = lab(r / c, g / c, b / c); L[y * mw + x] = o[0]; A[y * mw + x] = o[1]; B[y * mw + x] = o[2];
  }
  const ground = groundOf(L, A, B, mw, mh); pic.map = { L, A, B, mw, mh, ground };
  const r2 = Math.max(8, Math.round(mw * 0.15));
  const L1 = boxBlur(L, mw, mh, 1); const A1 = boxBlur(A, mw, mh, 1); const B1 = boxBlur(B, mw, mh, 1);
  const L2 = boxBlur(L, mw, mh, r2); const A2 = boxBlur(A, mw, mh, r2); const B2 = boxBlur(B, mw, mh, r2);
  let score = new Float32Array(mw * mh);
  for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) {
    const i = y * mw + x;
    const de = Math.hypot(L1[i] - L2[i], (A1[i] - A2[i]) * 1.5, (B1[i] - B2[i]) * 1.5);
    const xa = y * mw + Math.min(mw - 1, x + 2); const xb = y * mw + Math.max(0, x - 2); const ya = Math.min(mh - 1, y + 2) * mw + x; const yb = Math.max(0, y - 2) * mw + x;
    const g = Math.hypot(L1[xa] - L1[xb], L1[ya] - L1[yb], (A1[xa] - A1[xb]) * 1.5, (A1[ya] - A1[yb]) * 1.5, (B1[xa] - B1[xb]) * 1.5, (B1[ya] - B1[yb]) * 1.5);
    const chroma = Math.hypot(A1[i], B1[i]); const away = smooth(0.05, 0.17, dist3([L1[i], A1[i], B1[i]], ground));
    const nx = (x + 0.5) / mw - 0.5; const ny = (y + 0.5) / mh - 0.5; const centre = 0.5 + 0.5 * Math.exp(-(nx * nx + ny * ny) / (2 * 0.34 * 0.34));
    const edge = smooth(0.02, 0.1, Math.min((x + 0.5) / mw, 1 - (x + 0.5) / mw, (y + 0.5) / mh, 1 - (y + 0.5) / mh));
    score[i] = (de / (1 + (g / 0.16) ** 2)) * (1 + 10 * chroma) * (0.05 + 0.95 * smooth(0.26, 0.5, L1[i] + chroma * 1.6)) * (0.1 + 0.9 * away) * centre * edge;
  }
  score = boxBlur(score, mw, mh, 1);
  const out = []; const big = Math.max(mw, mh); let top = 0;
  for (let n = 0; n < 26; n++) {
    let bi = -1; let bv = 0;
    for (let i = 0; i < score.length; i++) if (score[i] > bv) { bv = score[i]; bi = i; }
    if (bi < 0 || bv <= top * 0.05) break;
    if (!top) top = bv;
    const bx = bi % mw; const by = (bi / mw) | 0; const here = [L1[bi], A1[bi], B1[bi]];
    out.push({ x: (bx + 0.5) / mw, y: (by + 0.5) / mh, score: bv / top, lab: here });
    // close by, only another colour may still be a detail of its own: the brass cap in the middle of a red dial
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const i = y * mw + x; const d = Math.hypot(x - bx, y - by); if (d < 0.03 * big || (d < 0.17 * big && dist3([L1[i], A1[i], B1[i]], here) < 0.11)) score[i] = 0; }
  }
  // each point settles on the calmest spot close by that shows the colour of its surroundings, not a seam or a glint
  const L3 = boxBlur(L, mw, mh, 2); const A3 = boxBlur(A, mw, mh, 2); const B3 = boxBlur(B, mw, mh, 2);
  for (const c of out) {
    const q = Math.floor(c.y * mh) * mw + Math.floor(c.x * mw); const wide = [L3[q], A3[q], B3[q]]; let best = Infinity; const from = { ...c };
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const x = clamp(from.x + i * 0.008, 0.01, 0.99); const y = clamp(from.y + j * 0.008 * mw / mh, 0.01, 0.99); const m = measure(pic, x, y); const l3 = lab(...m.lin); const v = m.spread * 1.6 + dist3(l3, wide) + dist3(l3, from.lab) * 0.6 + Math.hypot(i, j) * 0.002; if (v < best) { best = v; c.x = x; c.y = y; c.lab = l3; } }
  }
  // a point where several colours meet reads nothing: favour the ones sitting on one colour
  for (const c of out) c.score *= 1 / (1 + (measure(pic, c.x, c.y).spread / 0.05) ** 2);
  out.sort((a, b) => b.score - a.score);
  const best = out[0] ? out[0].score : 1; for (const c of out) c.score /= best || 1;
  return out;
}

// The colour that is really there: the mean in linear light of the pixels around the point that agree with it.
function measure(pic, fx, fy) {
  const cx = fx * pic.w; const cy = fy * pic.h; const rad = Math.max(2.5, 0.014 * Math.max(pic.w, pic.h));
  const at = [];
  for (let y = Math.max(0, Math.floor(cy - rad)); y <= Math.min(pic.h - 1, Math.ceil(cy + rad)); y++) {
    for (let x = Math.max(0, Math.floor(cx - rad)); x <= Math.min(pic.w - 1, Math.ceil(cx + rad)); x++) {
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= rad) { const p = (y * pic.w + x) * 3; at.push(pic.rgb[p], pic.rgb[p + 1], pic.rgb[p + 2]); }
    }
  }
  const n = at.length / 3;
  if (!n) return { lin: [0.5, 0.5, 0.5], spread: 0 };
  let m = [0, 0, 0];
  for (let i = 0; i < n; i++) { m[0] += at[i * 3]; m[1] += at[i * 3 + 1]; m[2] += at[i * 3 + 2]; }
  m = m.map((v) => v / n);
  const lm = lab(...m); let s = [0, 0, 0]; let c = 0; let sq = 0;
  for (let i = 0; i < n; i++) {
    const l = lab(at[i * 3], at[i * 3 + 1], at[i * 3 + 2]);
    const dd = Math.hypot(l[0] - lm[0], l[1] - lm[1], l[2] - lm[2]); sq += dd * dd;
    if (dd < 0.07) { s[0] += at[i * 3]; s[1] += at[i * 3 + 1]; s[2] += at[i * 3 + 2]; c++; }
  }
  return { lin: c ? s.map((v) => v / c) : m, spread: Math.sqrt(sq / n) };
}

const svgEl = (tag, cls) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); if (cls) e.setAttribute('class', `mt-annotated-object__${cls}`); return e; };
let grain = null;
function grainTile() {
  if (grain) return grain;
  const n = 192; const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'); const d = x.createImageData(n, n); let s = 41; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() + r() + r() - 1.5) * 118; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0); return (grain = c);
}

export function mount(root, options = {}) {
  let o = { note1: '', note2: '', note3: '', note4: '', points: '', closeup: 270, size: 100, ...options };
  const P = 'mt-annotated-object';
  const img = root.querySelector(`.${P}__source`);
  const canvas = root.querySelector(`.${P}__view`);
  const ctx = canvas.getContext('2d');
  const svg = root.querySelector(`.${P}__strings`);
  const caption = root.querySelector(`.${P}__caption`);
  const buttons = [...root.querySelectorAll(`.${P}__note`)].slice(0, N);
  const saved = buttons.map((b) => ({ kids: [...b.childNodes].map((c) => c.cloneNode(true)), style: b.getAttribute('style'), label: b.getAttribute('aria-label') }));
  const probe = document.createElement('canvas').getContext('2d');
  const veil = document.createElement('canvas'); const vx = veil.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  let W = 0; let H = 0; let dpr = 1; let pic = null; let flat = null; let grain = null; let cands = []; let iw = 0; let ih = 0; let plan = null; let notes = []; let active = -1;
  let alive = true; let visible = true; let raf = 0; let last = 0; let acc = 0; let clock = 0; let goAt = 0; let arrived = true; let flash = 0; let introAt = -1e9; let ready = false; let seed = 7;
  const view = { x: 0, y: 0, s: 0 }; const vel = { x: 0, y: 0, s: 0 }; const goal = { x: 0, y: 0, s: 0 }; const prev = { x: 0, y: 0, s: 0 }; let rest = { x: 0, y: 0, s: 0 };
  const lis = []; const on = (t, e, f, opt) => { t.addEventListener(e, f, opt); lis.push(() => t.removeEventListener(e, f, opt)); };

  // ---- rings and lines: built by the script and removed again in destroy ----
  const lines = [];
  for (let k = 0; k < N; k++) {
    const g = svgEl('g', 'line'); const parts = {};
    for (const kind of ['shade', 'case', 'cord']) { parts[kind] = svgEl('path', kind); parts[`r${kind}`] = svgEl('circle', kind); }
    const hit = svgEl('circle', 'hit');
    g.append(parts.shade, parts.rshade, parts.case, parts.rcase, parts.cord, parts.rcord, hit); svg.append(g);
    on(hit, 'click', () => choose(k)); on(hit, 'pointerenter', () => warm(k)); on(hit, 'pointerleave', () => warm(-1));
    lines.push({ g, hit, ...parts });
  }
  const warm = (k) => { lines.forEach((s, i) => s.g.classList.toggle('is-hot', i === k)); };

  // ---- where the notes stand: on the side of the block that shows the table, not the thing ----
  function cover(x, y, s) { const sc = Math.exp(s); const hw = W / (2 * sc); const hh = H / (2 * sc); return { x: hw * 2 >= iw ? iw / 2 : clamp(x, hw, iw - hw), y: hh * 2 >= ih ? ih / 2 : clamp(y, hh, ih - hh), s }; }
  const at = (px, py, v = view) => { const sc = Math.exp(v.s); return [(px - v.x) * sc + W / 2, (py - v.y) * sc + H / 2]; };
  function busyShare(v, x0, x1) {
    const { L, A, B, mw, mh, ground } = pic.map; const sc = Math.exp(v.s); let c = 0; let n = 0;
    for (let j = 0; j < 14; j++) for (let i = 0; i < 8; i++) { const px = ((x0 + (x1 - x0) * (i + 0.5) / 8) - W / 2) / sc + v.x; const py = (H * (j + 0.5) / 14 - H / 2) / sc + v.y; const q = clamp(Math.floor(py / ih * mh), 0, mh - 1) * mw + clamp(Math.floor(px / iw * mw), 0, mw - 1); n++; if (dist3([L[q], A[q], B[q]], ground) > 0.12) c++; }
    return c / n;
  }
  function makePlan() {
    const pad = clamp(Math.round(W * 0.018), 10, 30); const mode = W < 420 ? 'chip' : H < 300 ? (W >= 520 ? 'strip' : 'chip') : W >= 900 ? 'wide' : 'rail';
    const u = (mode === 'wide' ? clamp(W / 1200, 0.86, 1.42) : 1) * clamp(o.size, 70, 150) / 100; const pw = Math.round({ chip: 46, strip: 246, rail: 188, wide: 244 }[mode] * (mode === 'chip' ? 1 : u));
    const gap = Math.round(clamp(W * 0.03, 16, 44)); const foot = mode === 'chip' ? 62 : 0; const tall = H >= 4 * 80 * u + 2 * pad; let best = null; let most = -Infinity;
    for (const sides of mode === 'wide' ? (tall ? ['R', 'L', 'two'] : ['two']) : ['R', 'L']) {
      const x0 = sides === 'R' ? pad : pad + pw + gap; const x1 = sides === 'L' ? W - pad : W - pad - pw - gap; const p = { mode, pad, gap, pw, u, sides, x0, x1: Math.max(x0 + 60, x1), y0: pad, y1: Math.max(pad + 60, H - pad - foot), foot };
      const { list, v } = pickPoints(p); const cover0 = sides === 'R' ? 0 : busyShare(v, 0, pad + pw); const cover1 = sides === 'L' ? 0 : busyShare(v, W - pad - pw, W);
      const value = list.reduce((q, c) => q + Math.min(1, c.score * 1.6), 0) - (cover0 + cover1) * 1.5; if (value > most) { most = value; best = { ...p, list, rest: v }; }
    }
    return best;
  }

  function given() {
    const list = String(o.points || '').split('|').map((t) => t.trim().split(/[\s,]+/).map(Number)).filter((p) => p.length >= 2 && p.every(Number.isFinite)).slice(0, N);
    return list.length ? list.map(([x, y]) => ({ x: clamp(x / 100, 0, 1), y: clamp(y / 100, 0, 1), score: 1 })) : null;
  }
  function pickPoints(st) {
    const s0 = Math.log(Math.max(W / iw, H / ih)); const own = given(); const top = own || cands.slice(0, 9); const mx = (st.x1 - st.x0) * 0.05; const my = (st.y1 - st.y0) * 0.09;
    const inside = (v, c) => { const p = at(c.x * iw, c.y * ih, v); return p[0] > st.x0 + mx && p[0] < st.x1 - mx && p[1] > st.y0 + my && p[1] < st.y1 - my; };
    // the resting crop: the one that shows the most of the strong details in the open part of the block
    let bestV = null; let bestScore = -1e9;
    for (let gy = 0; gy <= 6; gy++) for (let gx = 0; gx <= 6; gx++) {
      const v = cover((gx / 12 + 0.25) * iw, (gy / 12 + 0.25) * ih, s0); let sc = 0;
      top.forEach((c, i) => { if (inside(v, c)) sc += c.score + (i === 0 ? 1.2 : i === 1 ? 0.6 : 0); }); sc -= 0.3 * Math.hypot(v.x / iw - 0.5, v.y / ih - 0.5);
      if (sc > bestScore) { bestScore = sc; bestV = v; }
    }
    const rest = bestV; if (own) return { list: own, v: rest };
    const list = []; const span = Math.min(st.x1 - st.x0, st.y1 - st.y0); const pool = cands.filter((c) => inside(rest, c));
    const far = (c, lim) => { const p = at(c.x * iw, c.y * ih, rest); return list.every((d) => { const q = at(d.x * iw, d.y * ih, rest); return Math.hypot(p[0] - q[0], p[1] - q[1]) >= Math.max(34, span * lim); }); };
    const other = (c, lim) => list.every((d) => dist3(c.lab, d.lab) >= lim);
    for (const [lim, cl, floor] of [[0.13, 0.13, 0.2], [0.05, 0.13, 0.12], [0.13, 0.06, 0.12], [0.16, 0.025, 0.12], [0.05, 0.05, 0.03], [0.05, 0, 0]]) for (const c of pool) if (list.length < N && !list.includes(c) && c.score >= floor && far(c, lim) && other(c, cl)) list.push(c);
    for (const [x, y] of [[0.42, 0.42], [0.6, 0.52], [0.5, 0.68], [0.34, 0.6]]) if (list.length < N) { const p = [(st.x0 + (st.x1 - st.x0) * x - W / 2) / Math.exp(rest.s) + rest.x, (H * y - H / 2) / Math.exp(rest.s) + rest.y]; list.push({ x: p[0] / iw, y: p[1] / ih, score: 0.1 }); }
    return { list: list.sort((a, b) => a.x - b.x || a.y - b.y), v: rest };   // read from left to right
  }

  function makeNotes() {
    plan = makePlan(); rest = plan.rest; root.setAttribute('data-layout', plan.mode); root.style.setProperty('--pw', `${plan.pw}px`); root.style.setProperty('--u', plan.u.toFixed(3));
    const old = notes;
    notes = plan.list.map((c, k) => { const lin = measure(pic, c.x, c.y).lin; const was = old[k]; return { k, src: k, px: c.x * iw, py: c.y * ih, lin, lab: lab(...lin), hex: hexOfLin(lin), el: buttons[k], side: 'R', w: plan.pw, h: 60, sc: was ? was.sc : 1, sv: 0, ap: was ? was.ap : 0, av: 0, out: was ? was.out : 1 }; });
    // every name once: the note that fits its name best keeps it
    const used = new Set(); for (const n of [...notes].sort((a, b) => nameOf(a.lab).d - nameOf(b.lab).d)) { n.name = nameOf(n.lab, used).name; used.add(n.name); }
    if (plan.sides === 'two') { const order = [...notes].sort((a, b) => a.px - b.px); order.forEach((n, i) => { n.side = i < order.length / 2 ? 'L' : 'R'; }); } else notes.forEach((n) => { n.side = plan.sides; });
    // numbered and tabbed in the order they stand in, top to bottom; notes you wrote stay with the points you gave
    notes.forEach((n) => { n.h = 60 * plan.u; }); order(); notes.sort((a, b) => (a.side === b.side ? a.rank - b.rank : a.side === 'L' ? -1 : 1)); notes.forEach((n, i) => { n.k = i; n.el = buttons[i]; if (!given()) n.src = i; });
    if (active >= notes.length) active = -1;
    paintNotes(); order();
  }
  function paintNotes() {
    buttons.forEach((b, k) => { (b.closest('li') || b).hidden = !notes[k]; lines[k].g.style.display = notes[k] ? '' : 'none'; });
    notes.forEach((n) => {
      const mine = String(o[`note${n.src + 1}`] ?? '').trim(); const b = n.el; const l = luminance(n.lin); const dark = (l + 0.05) / 0.05; const light = 1.05 / (l + 0.05); n.on = dark >= light ? (dark > 6 ? '#100c09' : '#000') : '#fff'; n.label = mine || n.name;
      b.style.setProperty('--chip', n.hex); b.style.setProperty('--on', n.on); lines[n.k].g.style.setProperty('--chip', n.hex); lines[n.k].g.style.setProperty('--on', n.on);
      b.querySelector(`.${P}__num`).textContent = String(n.k + 1); const name = b.querySelector(`.${P}__name`); name.textContent = n.label; b.querySelector(`.${P}__hex`).textContent = mine && plan.mode !== 'strip' ? `${n.name} ${n.hex}` : n.hex;
      b.setAttribute('aria-label', `${n.label}, ${mine ? `${n.name}, ` : ''}${n.hex}. ${active === n.k ? 'Back to the whole picture' : 'Fly to this detail'}`); b.setAttribute('aria-pressed', String(active === n.k));
      if (plan.mode === 'wide' || plan.mode === 'rail') { const base = (plan.mode === 'wide' ? 25 : 20) * plan.u; const cs = getComputedStyle(name); probe.font = `700 100px ${cs.fontFamily}`; const widest = Math.max(...n.label.split(/\s+/).map((w) => probe.measureText(w).width)) / 100; name.style.fontSize = `${clamp(Math.min(base, (plan.pw - 28 * plan.u - 24) / (widest || 1)), 14, base).toFixed(1)}px`; } else name.style.fontSize = '';
    });
    notes.forEach((n) => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; });
    if (active >= 0) { const n = notes[active]; caption.replaceChildren(document.createTextNode(n.label)); const b = document.createElement('b'); b.textContent = n.hex; caption.append(b); caption.style.setProperty('--chip', n.hex); caption.style.setProperty('--on', n.on); root.setAttribute('data-active', String(active)); } else { caption.textContent = ''; root.removeAttribute('data-active'); }
  }

  // ---- the order on a rail is the order of the details, so no line ever crosses another ----
  const edgeX = (n, sc = n.sc) => (n.side === 'L' ? plan.pad + n.w * sc : W - plan.pad - n.w * sc);
  function rail(side, live) {
    const grp = notes.filter((n) => n.side === side).sort((a, b) => a.rank - b.rank); if (!grp.length) return; const gap = plan.mode === 'strip' ? 6 : 10; const top = plan.y0; const bot = plan.y1;
    for (const n of grp) { n.hh = n.h * n.sc; const mid = live ? mix(n.ry, n.D[1], clamp(n.ap, 0, 1)) : n.ry; n.want = clamp(mid, top + n.hh / 2, bot - n.hh / 2); }
    let y = top; for (const n of grp) { n.y = Math.max(n.want, y + n.hh / 2); y = n.y + n.hh / 2 + gap; }
    let lim = bot; for (let i = grp.length - 1; i >= 0; i--) { const n = grp[i]; n.y = Math.min(n.y, lim - n.hh / 2); lim = n.y - n.hh / 2 - gap; }
    let min = top; for (const n of grp) { n.y = Math.max(n.y, min + n.hh / 2); min = n.y + n.hh / 2 + gap; }
  }
  const knee = () => clamp(W * 0.014, 10, 22);
  function bend(n) { const dir = n.side === 'L' ? 1 : -1; const x = edgeX(n); return [[x, n.y], [x + dir * knee(), n.y]]; }
  const hits = (p, q, r, s) => { const ax = q[0] - p[0]; const ay = q[1] - p[1]; const bx = s[0] - r[0]; const by = s[1] - r[1]; const den = ax * by - ay * bx; if (Math.abs(den) < 1e-9) return false; const t = ((r[0] - p[0]) * by - (r[1] - p[1]) * bx) / den; const u = ((r[0] - p[0]) * ay - (r[1] - p[1]) * ax) / den; return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999; };
  function order() {
    notes.forEach((n) => { n.D = at(n.px, n.py, rest); n.ry = n.D[1]; n.sc0 = n.sc; n.sc = 1; });
    for (const side of ['L', 'R']) notes.filter((n) => n.side === side).sort((a, b) => a.ry - b.ry || a.k - b.k).forEach((n, i) => { n.rank = i; });
    for (let tries = 0; tries < 10; tries++) {
      rail('L'); rail('R'); let bad = null;
      for (let i = 0; i < notes.length && !bad; i++) for (let j = i + 1; j < notes.length && !bad; j++) { const a = notes[i]; const b = notes[j]; if (a.side !== b.side) continue; const pa = bend(a)[1]; const pb = bend(b)[1]; if (hits(pa, a.D, pb, b.D)) bad = [a, b]; }
      if (!bad) break; const r = bad[0].rank; bad[0].rank = bad[1].rank; bad[1].rank = r;
    }
    notes.forEach((n) => { n.sc = n.sc0; });
  }

  // ---- the picture's journey ----
  const lens = () => Math.min(plan.x1 - plan.x0, plan.y1 - plan.y0) * 0.45;
  function setGoal(snap) {
    if (!notes.length) return; let g = { ...rest };
    if (active >= 0) { const n = notes[active]; const s = clamp(rest.s + Math.log(clamp(o.closeup, 150, 600) / 100), rest.s, Math.max(rest.s, Math.log(MAX_ZOOM_PX))); const sc = Math.exp(s); g = cover(n.px - ((plan.x0 + plan.x1) / 2 - W / 2) / sc, n.py - ((plan.y0 + plan.y1) / 2 - H / 2) / sc, s); }
    Object.assign(goal, g);
    if (snap) { Object.assign(view, g); Object.assign(prev, g); vel.x = vel.y = vel.s = 0; arrived = true; notes.forEach((n) => { const t = targets(n); n.ap = t.ap; n.sc = t.sc; n.out = t.out; n.av = n.sv = 0; }); }
  }
  function targets(n) { const me = active === n.k; const D = at(n.px, n.py); const seen = D[0] > 4 && D[0] < W - 4 && D[1] > 4 && D[1] < H - 4; return { ap: me ? 1 : 0, sc: active < 0 || plan.mode === 'chip' || plan.mode === 'strip' ? 1 : me ? 1.2 : 0.86, out: me || (active < 0 && seen) ? 1 : 0 }; }
  function choose(k) { if (!ready || !notes[k]) return; active = active === k ? -1 : k; paintNotes(); setGoal(calm.matches); goAt = clock; if (!calm.matches) arrived = active < 0; schedule(); }

  // ---- drawing ----
  function blit(v) { const sc = Math.exp(v.s); const sw = W / sc; const sh = H / sc; ctx.drawImage(flat || img, clamp(v.x - sw / 2, 0, Math.max(0, iw - sw)), clamp(v.y - sh / 2, 0, Math.max(0, ih - sh)), Math.min(sw, iw), Math.min(sh, ih), 0, 0, W, H); }
  function draw(still) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = true; const sc = Math.exp(view.s);
    const moved = Math.hypot((view.x - prev.x) * sc, (view.y - prev.y) * sc) + Math.abs(view.s - prev.s) * Math.max(W, H) * 0.5; const reach = Math.min(moved, 40); const n = moved > 3 ? clamp(Math.ceil(reach / 6), 2, 7) : 1; const shut = moved > 0 ? reach / moved : 1;
    ctx.imageSmoothingQuality = !still && moved > 0.02 ? 'low' : 'high'; // the finest scaling is for the picture at rest: in flight it cannot be seen and costs whole frames
    for (let i = 0; i < n; i++) { const t = n === 1 ? 1 : mix(1 - shut, 1, i / (n - 1)); ctx.globalAlpha = 1 / (i + 1); blit({ x: mix(prev.x, view.x, t), y: mix(prev.y, view.y, t), s: mix(prev.s, view.s, t) }); }
    ctx.globalAlpha = 1;
    const grit = smooth(1.2, 3.4, sc * dpr) * 0.34;   // close up a photograph shows its grain, not its pixels
    if (grit > 0.01) { ctx.save(); ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = grit; ctx.setTransform(1, 0, 0, 1, 0, 0); if (moved > 0.5) seed = (seed * 16807) % 2147483647; const jx = seed % 192; const jy = (seed >> 8) % 192; ctx.translate(-jx, -jy); grain ??= ctx.createPattern(grainTile(), 'repeat'); ctx.fillStyle = grain; ctx.fillRect(0, 0, canvas.width + 192, canvas.height + 192); ctx.restore(); }
    let deep = 0; for (const q of notes) deep = Math.max(deep, q.ap);
    if (deep > 0.002) {
      const w = veil.width; const h = veil.height; const k = w / W; vx.globalCompositeOperation = 'source-over'; vx.clearRect(0, 0, w, h); vx.fillStyle = `rgba(6,4,3,${(0.66 * clamp(deep, 0, 1)).toFixed(3)})`; vx.fillRect(0, 0, w, h); vx.globalCompositeOperation = 'destination-out'; vx.fillStyle = '#000';
      for (const q of notes) if (q.ap > 0.002) { vx.beginPath(); vx.arc(q.D[0] * k, q.D[1] * k, Math.max(0, q.r) * k, 0, TAU); vx.fill(); }
      ctx.drawImage(veil, 0, 0, W, H);
      if (flash > 0.01 && active >= 0) { const q = notes[active]; const g = ctx.createRadialGradient(q.D[0], q.D[1], 0, q.D[0], q.D[1], q.r); g.addColorStop(0, `rgba(255,240,218,${(0.3 * flash).toFixed(3)})`); g.addColorStop(1, 'rgba(255,240,218,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(q.D[0], q.D[1], q.r, 0, TAU); ctx.fill(); }
    }
    Object.assign(prev, view);
  }

  function geometry() { const small = clamp(W / 74, 11, 20); const big = lens(); for (const n of notes) { n.D = at(n.px, n.py); n.r = mix(small, big, n.ap); } rail('L', true); rail('R', true); return small; }
  function render(small) {
    const lift = clamp(W / 1200, 0.7, 1.3); const quiet = calm.matches; const thick = clamp(W / 260, 2.6, 5.5);
    for (const n of notes) {
      const s = lines[n.k]; const t = quiet ? 1e9 : clock - introAt - n.k * 110;
      const pop = t < 0 ? 0 : easeBack(clamp(t / 300, 0, 1)); const run = easeOut(clamp((t - 170) / 420, 0, 1)); const open = t < 470 ? 0 : easeBack(clamp((t - 470) / 300, 0, 1));
      const [S, B] = bend(n); const dx = B[0] - n.D[0]; const dy = B[1] - n.D[1]; const dl = Math.hypot(dx, dy) || 1; const R = Math.min(n.r * clamp(pop, 0, 1.2) * mix(0.2, 1, n.out), dl - 1); const E = [n.D[0] + dx / dl * R, n.D[1] + dy / dl * R];
      // the piece of the line that is out: it starts at the ring when it is pulled out, and ends at the chip when it is wound back in
      const pts = [E, B, S]; const seg = [Math.hypot(B[0] - E[0], B[1] - E[1]), Math.hypot(S[0] - B[0], S[1] - B[1])]; const full = seg[0] + seg[1]; const from = full * (1 - clamp(n.out, 0, 1)); const to = full * run;
      const spot = (d) => { const i = d <= seg[0] ? 0 : 1; const q = seg[i] ? clamp((d - (i ? seg[0] : 0)) / seg[i], 0, 1) : 0; return [mix(pts[i][0], pts[i + 1][0], q), mix(pts[i][1], pts[i + 1][1], q)]; };
      let d = ''; if (to > from + 0.5) { const a = spot(from); const b = spot(to); d = `M${a[0].toFixed(1)} ${a[1].toFixed(1)}`; if (from < seg[0] && to > seg[0]) d += `L${B[0].toFixed(1)} ${B[1].toFixed(1)}`; d += `L${b[0].toFixed(1)} ${b[1].toFixed(1)}`; }
      s.g.style.setProperty('--lw', thick.toFixed(2)); for (const p of [s.shade, s.case, s.cord]) p.setAttribute('d', d); s.shade.setAttribute('transform', `translate(${(3 * lift).toFixed(1)} ${(5 * lift).toFixed(1)})`); s.rshade.setAttribute('transform', `translate(${(3 * lift).toFixed(1)} ${(5 * lift).toFixed(1)})`);
      const rr = Math.max(0, n.r * pop) * (n.out < 1 ? smooth(0.1, 1, n.out) : 1);
      for (const c of [s.rshade, s.rcase, s.rcord]) { c.setAttribute('cx', n.D[0].toFixed(1)); c.setAttribute('cy', n.D[1].toFixed(1)); c.setAttribute('r', rr.toFixed(2)); c.style.display = rr > 1 ? '' : 'none'; }
      s.hit.setAttribute('cx', n.D[0].toFixed(1)); s.hit.setAttribute('cy', n.D[1].toFixed(1)); s.hit.setAttribute('r', String(Math.max(22, small + 6))); s.hit.style.display = active < 0 && n.out > 0.5 ? '' : 'none';
      const x = n.side === 'L' ? plan.pad : W - plan.pad - n.w * n.sc; const y = n.y - n.h * n.sc / 2; const ox = n.side === 'L' ? n.w : 0; const px = Math.round((x + ox * n.sc * (1 - open)) * dpr) / dpr; const py = Math.round(y * dpr) / dpr;
      n.el.style.transform = `translate3d(${px}px,${py}px,0) scale(${(n.sc * open).toFixed(4)},${n.sc.toFixed(4)})`; n.el.style.opacity = open > 0 ? '1' : '0';
    }
  }

  // ---- loop ----
  function schedule() { if (alive && !raf && visible) raf = requestAnimationFrame(tick); }
  function thump() {
    arrived = true; if (calm.matches) return; flash = 1;
    notes.forEach((n) => { const mine = n.k === active; const amp = mine ? 6 : 2.4; n.el.animate?.([{ translate: '0 0' }, { translate: `0 ${amp}px`, offset: 0.28 }, { translate: `0 ${-amp * 0.35}px`, offset: 0.62 }, { translate: '0 0' }], { duration: mine ? 380 : 300, easing: 'cubic-bezier(.2,.7,.3,1)' }); });
  }
  function tick(now) {
    raf = 0; if (!alive) return; const dt = last ? clamp((now - last) / 1000, 0, 0.05) : 1 / 60; last = now; clock += dt * 1000; if (!ready || !W || !H) { last = 0; return; }
    let busy = false;
    if (calm.matches) setGoal(true);
    else {
      acc += dt;
      while (acc >= STEP) {
        acc -= STEP; const dr = smooth(0, 110, clock - goAt);
        for (const key of ['x', 'y', 's']) { const k = key === 's' ? 330 : 500; const z = key === 's' ? 0.76 : 0.64; vel[key] += (k * (goal[key] - view[key]) * dr - 2 * z * Math.sqrt(k) * vel[key]) * STEP; view[key] += vel[key] * STEP; }
        for (const n of notes) { const t = targets(n); n.av += (300 * (t.ap - n.ap) - 2 * 0.66 * Math.sqrt(300) * n.av) * STEP; n.ap += n.av * STEP; n.sv += (420 * (t.sc - n.sc) - 2 * 0.62 * Math.sqrt(420) * n.sv) * STEP; n.sc += n.sv * STEP; n.out += (t.out - n.out) * (1 - Math.exp(-STEP * (t.out ? 13 : 24))); }
      }
      const sc = Math.exp(view.s); const off = Math.hypot((goal.x - view.x) * sc, (goal.y - view.y) * sc) + Math.abs(goal.s - view.s) * 300; const sp = Math.hypot(vel.x * sc, vel.y * sc) + Math.abs(vel.s) * 300;
      if (off < 0.15 && sp < 3) { Object.assign(view, goal); vel.x = vel.y = vel.s = 0; } else busy = true;
      for (const n of notes) { const t = targets(n); if (Math.abs(t.ap - n.ap) < 0.0015 && Math.abs(n.av) < 0.02) { n.ap = t.ap; n.av = 0; } else busy = true; if (Math.abs(t.sc - n.sc) < 0.001 && Math.abs(n.sv) < 0.02) { n.sc = t.sc; n.sv = 0; } else busy = true; if (Math.abs(t.out - n.out) < 0.002) n.out = t.out; else busy = true; }
      if (active >= 0 && !arrived) { const g = Math.exp(goal.s); if (Math.hypot((goal.x - view.x) * g, (goal.y - view.y) * g) < 14 || clock - goAt > 520) thump(); busy = true; }
      flash = flash > 0.01 ? flash * Math.exp(-dt / 0.11) : 0; if (flash) busy = true; if (clock - introAt < 1300 + N * 110) busy = true;
    }
    const small = geometry(); draw(!busy); render(small);
    if (busy) schedule(); else last = 0;
  }

  // ---- loading, size ----
  function size() { dpr = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.max(2, Math.round(W * dpr)); canvas.height = Math.max(2, Math.round(H * dpr)); veil.width = Math.max(2, Math.round(W / 2)); veil.height = Math.max(2, Math.round(H / 2)); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); }
  function relayout() { if (!pic || !W || !H) return; size(); makeNotes(); setGoal(true); ready = true; root.setAttribute('data-live', ''); schedule(); }
  function adopt() {
    if (!alive || !img.naturalWidth) return; iw = img.naturalWidth; ih = img.naturalHeight; flat = unpack(img); pic = readPicture(img); if (!pic) { root.removeAttribute('data-live'); return; } cands = findDetails(pic);
    active = -1; notes = []; flash = 0; W = root.offsetWidth; H = root.offsetHeight; if (!W || !H) return; introAt = clock + 40; relayout();
  }
  on(img, 'load', adopt); on(img, 'error', () => { ready = false; root.removeAttribute('data-live'); });
  const ro = new ResizeObserver(() => { const w = root.offsetWidth; const h = root.offsetHeight; if (!w || !h || (w === W && h === H && ready)) return; W = w; H = h; if (pic) relayout(); else if (img.naturalWidth) adopt(); }); ro.observe(root);
  const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) schedule(); }); io.observe(root);
  document.fonts?.ready?.then(() => { if (alive && pic) relayout(); });

  buttons.forEach((b, k) => {
    on(b, 'click', () => choose(k)); on(b, 'pointerenter', () => warm(k)); on(b, 'pointerleave', () => warm(-1)); on(b, 'focus', () => { if (b.matches(':focus-visible')) warm(k); }); on(b, 'blur', () => warm(-1));
    on(b, 'keydown', (e) => { const n = notes.length || 1; const to = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (to) { e.preventDefault(); buttons[(k + to + n) % n].focus(); } else if (e.key === 'Home') { e.preventDefault(); buttons[0].focus(); } else if (e.key === 'End') { e.preventDefault(); buttons[n - 1].focus(); } });
  });
  on(root, 'keydown', (e) => { if (e.key === 'Escape' && active >= 0) choose(active); });
  on(canvas, 'click', () => { if (active >= 0) choose(active); });
  if (img.complete && img.naturalWidth) adopt();

  return {
    update(next) { const before = o; o = { ...o, ...next }; if (!pic) return; if (before.points !== o.points || before.size !== o.size) { relayout(); return; } paintNotes(); order(); if (before.closeup !== o.closeup) { setGoal(false); goAt = clock; } schedule(); },
    replay() { introAt = clock + 20; if (active >= 0) choose(active); schedule(); },
    destroy() {
      alive = false; cancelAnimationFrame(raf); raf = 0; ro.disconnect(); io.disconnect(); lis.forEach((f) => f()); lis.length = 0; lines.forEach((s) => s.g.remove());
      buttons.forEach((b, k) => { b.replaceChildren(...saved[k].kids.map((c) => c.cloneNode(true))); if (saved[k].style == null) b.removeAttribute('style'); else b.setAttribute('style', saved[k].style); b.setAttribute('aria-label', saved[k].label || ''); b.setAttribute('aria-pressed', 'false'); (b.closest('li') || b).hidden = false; });
      root.removeAttribute('data-live'); root.removeAttribute('data-layout'); root.removeAttribute('data-active'); root.style.removeProperty('--pw'); root.style.removeProperty('--u'); caption.textContent = ''; caption.removeAttribute('style'); canvas.width = 1; canvas.height = 1; svg.removeAttribute('viewBox');
    },
  };
}
