// The upper half of a front page on a dark table. The sheet is real text on a paper drawn once (fibres, specks, ink with uneven density, a halftone
// picture in two inks). The lower half lies folded behind it. One pull lifts the paper, the lower half swings out from behind round the fold with
// its free edge sliding on the table, the camera steps back, and the whole page lies there. The hand drags it; let go and it falls like paper.
const N = 'mt-above-the-fold';
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mulberry = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hash2 = (i, j) => { const s = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return s - Math.floor(s); };

const LH = 0.96;                     // headline line height, in em
const CAST = [0.34, 0.44];            // where a shadow falls, per unit of height above the table
const INK = [27, 30, 32];            // black ink on newsprint: a grey black, never #000
const SOFT = [18, 19, 20];
const LIGHT = (() => { const v = [-0.42, -0.52, 0.74]; const l = Math.hypot(...v); return v.map((x) => x / l); })();
const FOCUS = { arcade: [0.6, 0.47, 1.12], dunes: [0.5, 0.62, 1], peaks: [0.62, 0.45, 1] };
const G = 4.6, BOUNCE = 0.24, HAND = 9, AIR = 2.3;   // weight, how much of the fall comes back, the pull of the hand, the air under the sheet

// ---------- noise, colour -----------------------------------------------------------------------------------------------------------------
const grid = (rand, w, h) => { const a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = rand(); return { a, w, h }; };
const gs = (g, x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const x0 = ((xi % g.w) + g.w) % g.w, x1 = (x0 + 1) % g.w, y0 = ((yi % g.h) + g.h) % g.h, y1 = (y0 + 1) % g.h;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = g.a[y0 * g.w + x0], b = g.a[y0 * g.w + x1], c = g.a[y1 * g.w + x0], d = g.a[y1 * g.w + x1];
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
};
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const oklabL = ([r, g, b]) => {
  const R = lin(r), G2 = lin(g), B = lin(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G2 + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G2 + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G2 + 0.6299787005 * B);
  return 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
};
const rgba = (c, a) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const px1 = document.createElement('canvas'); px1.width = px1.height = 1;
const c1 = px1.getContext('2d', { willReadFrequently: true });
function rgbOf(str, fallback) {
  try {
    c1.clearRect(0, 0, 1, 1); c1.fillStyle = '#ff00ff'; c1.fillStyle = str; c1.fillRect(0, 0, 1, 1);
    const d = c1.getImageData(0, 0, 1, 1).data;
    if (d[0] === 255 && d[1] === 0 && d[2] === 255 && !/^#?f0?f/i.test(str)) return fallback;
    return [d[0], d[1], d[2]];
  } catch { return fallback; }
}

// ---------- the table: calm black linoleum, one lamp at the top left -----------------------------------------------------------------------
function* tableGen(w, h, rgb) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(w, h); const d = img.data;
  const rand = mulberry(11);
  const g1 = grid(rand, 9, 7), g2 = grid(rand, 40, 26), g3 = grid(rand, 170, 110);
  const lum = (rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11) / 255;
  const fleck = lum < 0.5 ? 1.5 : 0.66;
  for (let y = 0; y < h; y++) {
    const fy = y / h;
    for (let x = 0; x < w; x++) {
      const fx = x / w;
      let v = 1 + 0.085 * (gs(g1, fx * 8, fy * 6) - 0.5) + 0.05 * (gs(g2, fx * 39, fy * 25) - 0.5) + 0.034 * (gs(g3, fx * 169, fy * 109) - 0.5) + 0.03 * (rand() - 0.5);
      const lx = fx - 0.17, ly = fy - 0.07;
      v *= 0.7 + 0.72 * Math.exp(-(lx * lx * 2.3 + ly * ly * 3.2)) - 0.16 * fx * fy;
      if (rand() < 0.0011) v *= fleck;
      const i = (y * w + x) * 4;
      d[i] = clamp(rgb[0] * v, 0, 255); d[i + 1] = clamp(rgb[1] * v, 0, 255); d[i + 2] = clamp(rgb[2] * v, 0, 255); d[i + 3] = 255;
    }
    if (y % 36 === 35) yield;
  }
  ctx.putImageData(img, 0, 0);
  return cv;
}

// ---------- newsprint: cloudy density, fibres, specks ---------------------------------------------------------------------------------------
function* paperGen(W, Ht, ps, rgb, seed) {
  const pw = Math.ceil(W * ps), ph = Math.ceil(Ht * ps);
  const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(pw, ph); const d = img.data;
  const rand = mulberry(seed);
  const g1 = grid(rand, 7, 6), g2 = grid(rand, 29, 23), g3 = grid(rand, 97, 79);
  const k1 = 6 / pw, k2 = 28 / pw, k3 = 96 / pw, kk = 28 / pw;
  for (let y = 0; y < ph; y++) {
    for (let x = 0; x < pw; x++) {
      const f = 1 + 0.032 * (gs(g1, x * k1, y * k1) - 0.5) * 2 + 0.024 * (gs(g2, x * k2, y * kk) - 0.5) * 2 + 0.016 * (gs(g3, x * k3, y * k3) - 0.5) * 2 + 0.02 * (rand() - 0.5) * 2;
      const i = (y * pw + x) * 4;
      d[i] = clamp(rgb[0] * f, 0, 255); d[i + 1] = clamp(rgb[1] * f, 0, 255); d[i + 2] = clamp(rgb[2] * f, 0, 255); d[i + 3] = 255;
    }
    if (y % 30 === 29) yield;
  }
  ctx.putImageData(img, 0, 0);
  // fibres: short curved strokes, light and dark, in a few alpha classes drawn as one path each
  const dark = rgb.map((c) => c * 0.55), light = [255, 255, 255];
  const classes = [];
  for (let k = 0; k < 4; k++) classes.push({ col: rgba(dark, 0.05 + k * 0.024), path: new Path2D() }, { col: rgba(light, 0.05 + k * 0.022), path: new Path2D() });
  const count = Math.round((pw * ph) / 190);
  for (let k = 0; k < count; k++) {
    const x = rand() * pw, y = rand() * ph, len = (1.6 + rand() * rand() * 8) * ps, ang = rand() * Math.PI, bend = (rand() - 0.5) * 3 * ps;
    const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len;
    const p = classes[(rand() * classes.length) | 0].path;
    p.moveTo(x, y); p.quadraticCurveTo(x + dx / 2 - dy * bend / len, y + dy / 2 + dx * bend / len, x + dx, y + dy);
    if (k % 2500 === 2499) yield;
  }
  ctx.lineWidth = 0.62 * ps; ctx.lineCap = 'round';
  for (const c of classes) { ctx.strokeStyle = c.col; ctx.stroke(c.path); }
  // specks: tiny dark grains and a few shives
  const specks = [new Path2D(), new Path2D(), new Path2D()];
  const sc = Math.round((pw * ph) / 4200);
  for (let k = 0; k < sc; k++) { const r = (0.25 + rand() * rand() * 1.4) * ps; const p = specks[(rand() * 3) | 0]; const x = rand() * pw, y = rand() * ph; p.moveTo(x + r, y); p.arc(x, y, r, 0, TAU); }
  ctx.fillStyle = rgba([34, 38, 40], 0.22); ctx.fill(specks[0]); ctx.fillStyle = rgba([34, 38, 40], 0.34); ctx.fill(specks[1]); ctx.fillStyle = rgba([58, 52, 44], 0.4); ctx.fill(specks[2]);
  ctx.strokeStyle = rgba([40, 40, 38], 0.42); ctx.lineWidth = 0.9 * ps; ctx.beginPath();
  for (let k = 0; k < Math.round(pw * ph / 90000); k++) { const x = rand() * pw, y = rand() * ph, a = rand() * TAU, l = (3 + rand() * 6) * ps; ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); }
  ctx.stroke();
  return cv;
}

// print of the other side, seen through the paper: columns of real words, turned over and a little out of focus
function ghost(ctx, w, h, rand, alpha, ink, words, face) {
  const k = 0.62, cv = document.createElement('canvas'); cv.width = Math.ceil(w * k); cv.height = Math.ceil(h * k);
  const c = cv.getContext('2d'); c.setTransform(-k, 0, 0, k, w * k, 0); c.fillStyle = rgba(ink, 1); c.textBaseline = 'alphabetic';
  const cols = Math.max(2, Math.round(w / 215)), gut = 17, side = 26, cw = (w - 2 * side - gut * (cols - 1)) / cols, fs = 11.4, lh = 14.2;
  const say = words.length > 3 ? words : 'the paper keeps what was printed on the other side and shows it when the light is right'.split(' ');
  let n = (rand() * say.length) | 0; const next = () => say[n++ % say.length];
  const line = (size, weight, x, y, max) => { c.font = `${weight} ${size}px ${face}`; let t = ''; for (let q = 0; q < 24; q++) { const wd = next(); if (c.measureText(`${t} ${wd}`).width > max) break; t += (t ? ' ' : '') + wd; } c.fillText(t, x, y); };
  for (let i = 0; i < cols; i++) {
    const x = side + i * (cw + gut); let y = 30 + rand() * 26;
    while (y < h - 14) {
      line(22, 560, x, y + 10, cw); y += 24; line(22, 560, x, y + 10, cw * 0.8); y += 26;
      const rows = 9 + ((rand() * 16) | 0);
      for (let r = 0; r < rows && y < h - 14; r++) { line(fs, 440, x, y, r === rows - 1 ? cw * 0.55 : cw); y += lh; }
      y += 20;
    }
  }
  ctx.save(); ctx.globalAlpha = alpha; ctx.imageSmoothingQuality = 'low'; ctx.drawImage(cv, 0, 0, w, h); ctx.globalAlpha = alpha * 0.5; ctx.drawImage(cv, 0.7, 0.6, w, h); ctx.restore();
}

// what light does to a sheet that was folded: a lamp at the top left, soft waves, and the faint second fold down the middle
function relief(ctx, w, h, top, whole, dark) {
  let g = ctx.createLinearGradient(0, -top, w * 0.9, whole - top);
  g.addColorStop(0, `rgba(255,255,255,${dark ? 0.05 : 0.2})`); g.addColorStop(0.42, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(12,20,26,0)'); g.addColorStop(1, 'rgba(12,20,26,.2)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  g = ctx.createLinearGradient(0, 0, w, 0);
  for (const [at, v] of [[0, -0.02], [0.1, 0.05], [0.24, -0.03], [0.38, 0.03], [0.485, 0.07], [0.4995, 0.12], [0.5005, -0.16], [0.52, -0.07], [0.64, 0.02], [0.8, -0.03], [0.93, 0.03], [1, -0.06]]) g.addColorStop(at, v > 0 ? `rgba(255,255,255,${(v * (dark ? 0.4 : 1.1)).toFixed(3)})` : `rgba(12,20,26,${(-v).toFixed(3)})`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

// a cut edge: a few hundredths of a pixel of wobble, lit on the top and left, dark on the bottom and right
function rough(ctx, w, h, rand, sides) {
  const j = () => (rand() - 0.5) * 1.1;
  ctx.save(); ctx.globalCompositeOperation = 'destination-in'; ctx.beginPath();
  const step = 5, o = (on, v) => (on ? v + 0.35 : 0);
  ctx.moveTo(0, 0);
  for (let x = 0; x <= w; x += step) ctx.lineTo(Math.min(x, w), o(sides.t, j()));
  for (let y = 0; y <= h; y += step) ctx.lineTo(w - o(sides.r, j()), Math.min(y, h));
  for (let x = w; x >= 0; x -= step) ctx.lineTo(Math.max(x, 0), h - o(sides.b, j()));
  for (let y = h; y >= 0; y -= step) ctx.lineTo(o(sides.l, j()), Math.max(y, 0));
  ctx.closePath(); ctx.fillStyle = '#000'; ctx.fill(); ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'source-atop';
  const line = (x, y, ww, hh, c) => { ctx.fillStyle = c; ctx.fillRect(x, y, ww, hh); };
  if (sides.t) line(0, 0, w, 1, 'rgba(255,255,255,.55)');
  if (sides.l) line(0, 0, 1, h, 'rgba(255,255,255,.4)');
  if (sides.r) line(w - 1, 0, 1, h, 'rgba(8,14,18,.2)');
  if (sides.b) line(0, h - 1, w, 1, 'rgba(8,14,18,.26)');
  ctx.restore();
}

// ---------- the halftone: black at 45 degrees, one spot colour at 15, from the picture's brightness -----------------------------------------
function dots(ctx, pic, g, yOff, ch, inks, dark) {
  const { PX, PY, PW, PH, p } = g, { lum, sw, sh } = pic;
  const R = Math.hypot(PW, PH) / p / 2 + 2;
  ctx.save(); ctx.beginPath(); ctx.rect(PX, PY - yOff, PW, PH); ctx.clip();
  ctx.globalCompositeOperation = dark ? 'source-over' : 'multiply';
  const plates = [
    { ang: (15 * Math.PI) / 180, col: inks.spot, dx: 0.9, dy: -0.6, a: 0.92, cov: (d) => 0.92 * smooth(0.2, 0.8, d) ** 0.9 },
    { ang: (45 * Math.PI) / 180, col: inks.black, dx: 0, dy: 0, a: 0.95, cov: (d) => 0.052 + 0.948 * smooth(0.1, 0.96, d) },
  ];
  for (const pl of plates) {
    const cs = Math.cos(pl.ang), sn = Math.sin(pl.ang);
    ctx.fillStyle = rgba(pl.col, pl.a); ctx.beginPath(); let n = 0;
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const x = PW / 2 + (i * cs - j * sn) * p, y = PH / 2 + (i * sn + j * cs) * p;
      if (x < -p || x > PW + p || y < -p || y > PH + p) continue;
      const cy = PY + y - yOff; if (cy < -p || cy > ch + p) continue;
      const sx = clamp(Math.round((x / PW) * (sw - 1)), 0, sw - 1), sy = clamp(Math.round((y / PH) * (sh - 1)), 0, sh - 1);
      const c = pl.cov(1 - lum[sy * sw + sx]); if (c < 0.025) continue;
      const r = p * 0.73 * Math.sqrt(c) * (1 + (hash2(i, j) - 0.5) * 0.08);
      const cx = PX + x + pl.dx, cyy = cy + pl.dy;
      ctx.moveTo(cx + r, cyy); ctx.arc(cx, cyy, r, 0, TAU);
      if (++n % 600 === 0) { ctx.fill(); ctx.beginPath(); }
    }
    ctx.fill();
  }
  ctx.restore();
}

// ---------- headline: where to break it, how big ----------------------------------------------------------------------------------------------
function breakTitle(words, widths, space, avail, hmax, cap) {
  const n = words.length; if (!n) return null;
  let best = null;
  const lineW = (i, j) => { let s = 0; for (let k = i; k < j; k++) s += widths[k]; return s + (j - i - 1) * space; };
  const tryCuts = (cuts) => {
    const L = cuts.length - 1, w = []; for (let i = 0; i < L; i++) w.push(lineW(cuts[i], cuts[i + 1]));
    const mx = Math.max(...w), mn = Math.min(...w);
    const wide = Math.min((avail / mx) * 100, cap), size = Math.min(wide, hmax / (L * LH));
    const even = w.reduce((a, b) => a + b, 0) / (L * mx);
    const widow = L > 1 && cuts[L] - cuts[L - 1] === 1 && w[L - 1] < 0.5 * mx;
    const score = size * (0.42 + 0.58 * (size / wide) ** 1.5) * even ** 1.7 * (mn / mx < 0.45 ? 0.7 : 1) * (widow ? 0.66 : 1) * (1 + 0.04 * (mn / mx)) * (1 - 0.012 * (L - 1));
    if (!best || score > best.score) best = { score, cuts: cuts.slice(), size };
  };
  const rec = (acc, left) => {
    if (left === 1) { tryCuts([...acc, n]); return; }
    for (let e = acc[acc.length - 1] + 1; e <= n - left + 1; e++) rec([...acc, e], left - 1);
  };
  for (let L = 1; L <= Math.min(4, n); L++) rec([0], L);
  const lines = []; for (let i = 0; i < best.cuts.length - 1; i++) lines.push(words.slice(best.cuts[i], best.cuts[i + 1]).join(' '));
  return { lines, size: Math.max(8, Math.floor(best.size * 10) / 10) };
}

export function mount(root, options = {}) {
  let o = { open: false, ...options };
  const $ = (s) => root.querySelector(`.${N}__${s}`);
  const el = {
    table: $('table'), view: $('view'), rig: $('rig'), shadow: $('shadow'), edges: $('edges'), sheet: $('sheet'), paper: $('paper'), mast: $('mast'), topic: $('topic'), by: $('by'),
    ink: $('ink'), title: $('title'), text: $('text'), src: $('source'), far: $('far'), castS: $('cast--soft'), castT: $('cast--tight'), flap: $('flap'), leaves: $('leaves'), face: $('face'),
    crease: $('crease'), fold: $('fold'), pull: $('pull'), probeT: $('probe--table'), probeP: $('probe--paper'), probeS: $('probe--spot'),
  };
  el.faceC = el.face.querySelector('canvas'); el.faceShade = el.face.querySelector(`.${N}__shade`); el.faceAo = el.face.querySelector(`.${N}__ao`);
  const label = el.pull.querySelector('[data-label]');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const keepStyle = [root, el.sheet, el.rig, el.flap, el.title, el.text, el.pull, el.crease, el.fold, el.far, el.castS, el.castT, el.shadow, el.edges, el.leaves, el.faceShade, el.faceAo, el.view]
    .map((e) => [e, e.getAttribute('style')]);
  const keepDims = [el.table, el.paper, el.ink, el.shadow, el.far, el.edges, el.castS, el.castT, el.leaves, el.faceC];
  const srcKept = el.src.getAttribute('alt');

  let dead = false, built = 0, gen = 0, rafId = 0, buildRaf = 0;
  let t = o.open ? 1 : 0, v = 0, mode = 'rest', push = null, last = 0, emitOwn = false;
  let geo = null, lay = null, cols = null, sig = {}, tableCv = null, paperCv = null, pic = null, ps = 1, dprC = 1, picLoaded = null;
  let inView = true, scrollOpened = false, wheelAcc = 0, wheelAt = 0, scrollRaf = 0;

  const dpr = () => Math.min(2, window.devicePixelRatio || 1);
  const alive = (my) => () => !dead && my === gen;
  const nextFrame = () => new Promise((r) => { buildRaf = requestAnimationFrame(() => r()); });
  async function drive(g, ok) {
    let t0 = performance.now();
    for (;;) {
      const r = g.next();
      if (r.done) return r.value;
      if (!ok()) return undefined;
      if (performance.now() - t0 > 6) { await nextFrame(); if (!ok()) return undefined; t0 = performance.now(); }
    }
  }
  const side = () => (t > 0.5 ? 1 : 0);

  // ----- colours ----------------------------------------------------------------------------------------------------------------------------
  function readColours() {
    const paper = rgbOf(getComputedStyle(el.probeP).color, [191, 202, 205]);
    let spot = rgbOf(getComputedStyle(el.probeS).color, [215, 38, 30]);
    const table = rgbOf(getComputedStyle(el.probeT).color, [27, 29, 28]);
    for (let i = 0; i < 12 && oklabL(spot) > 0.6; i++) spot = spot.map((c) => c * 0.88);
    const darkPaper = oklabL(paper) < 0.5;
    const black = darkPaper ? [232, 237, 238] : INK;
    const ink = darkPaper ? [236, 240, 241] : SOFT;
    if (darkPaper && oklabL(spot) < 0.6) spot = spot.map((c) => Math.min(255, c * 1.5 + 30));
    cols = { paper, spot, table, black, ink, darkPaper };
    root.style.setProperty('--ink-use', rgba(ink, 1));
    root.style.setProperty('--hint', oklabL(table) < 0.55 ? 'rgba(191,202,205,.68)' : 'rgba(19,20,21,.7)');
  }

  // ----- geometry and the typeset sheet -----------------------------------------------------------------------------------------------------
  function geometry() {
    const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return false;
    const m0 = clamp(Math.round(Math.min(w, h * 1.75) * 0.04), 8, 60), hint = h > 300 ? 34 : 0;
    let H = h - 2 * m0 - hint; const W = Math.round(Math.min(w - 2 * m0, H * 2.2));
    H = Math.max(60, Math.round(Math.min(H, W * 1.16)));
    // open, the whole page has to fit: the camera steps back by S
    const mo = clamp(Math.round(h * 0.03), 6, 26), S = Math.min(1, (h - 2 * mo) / (2 * H), (w - 2 * mo) / W), m = clamp(Math.round(W * 0.034), 10, 48);
    const yC = Math.round((h - H - hint) / 2), yO = Math.round((h - 2 * H * S) / 2), xC = Math.round((w - W) / 2), PY = Math.round(H * 0.64);
    geo = { w, h, W, H, F: H, S, m, yC, yO, xC, xO: Math.round((w - W * S) / 2), PX: m, PW: W - 2 * m, PY, PH: 2 * H - m - PY, p: clamp(W / 168, 3.4, 8) };
    root.style.setProperty('--sw', `${W}px`); root.style.setProperty('--sh', `${H}px`); root.style.setProperty('--fh', `${H}px`);
    root.style.setProperty('--hint-x', `${xC}px`); root.style.setProperty('--hint-b', `${Math.max(2, Math.round((h - yC - H - 44) / 2))}px`);
    root.toggleAttribute('data-narrow', geo.xO < xC + 96); el.view.style.perspective = `${Math.round(8 * H + 600)}px`;
    return true;
  }

  function measure(words) {
    const box = document.createElement('div');
    box.style.cssText = `position:absolute;left:0;top:0;visibility:hidden;white-space:nowrap;font:400 300px ${getComputedStyle(el.title).fontFamily};letter-spacing:0`;
    const spans = words.map((wd) => { const s = document.createElement('span'); s.textContent = wd; box.append(s); box.append(' '); return s; });
    const sp = document.createElement('span'); sp.textContent = 'a a'; const sp2 = document.createElement('span'); sp2.textContent = 'aa';
    box.append(sp, document.createElement('br'), sp2); el.sheet.append(box);
    const widths = spans.map((s) => s.offsetWidth / 3), space = (sp.offsetWidth - sp2.offsetWidth) / 3;
    box.remove(); return { widths, space: space > 0 ? space : 22 };
  }

  function layoutSheet() {
    const { W, H, m } = geo, availW = W - 2 * m, S = el.sheet.style;
    const mastFs = clamp(W * 0.0125, 9.5, 16), mastTop = Math.round(m * 0.74);
    const hasMast = !!(el.topic.textContent.trim() || el.by.textContent.trim());
    const mastBottom = hasMast ? mastTop + Math.ceil(mastFs * 1.4) + 8 : Math.round(m * 0.6);
    const contentTop = mastBottom + Math.round(m * 0.44), A = Math.max(24, Math.round(H * 0.74) - contentTop);
    const gap = Math.round(clamp(m * 0.44, 6, 20)), ruleH = clamp(Math.round(W * 0.0032), 2, 5);
    S.setProperty('--m', `${m}px`); S.setProperty('--mast-top', `${mastTop}px`); S.setProperty('--mast-fs', `${mastFs.toFixed(2)}px`);
    // the first sentence in columns
    const raw = el.text.textContent.replace(/\s+/g, ' ').trim(); let Th = 0, show = false;
    const setText = (fs, c, tw) => { S.setProperty('--x-fs', `${fs.toFixed(2)}px`); S.setProperty('--x-cols', String(c)); S.setProperty('--x-w', `${tw}px`); return el.text.offsetHeight; };
    let small = 0;
    if (raw) {
      let fs = clamp(W * 0.0178, 13.5, 24);
      for (let k = 0; k < 7; k++) {
        const gapC = 1.7 * fs, colMax = 27 * fs;
        let c = clamp(Math.round(raw.length / 105), 1, 4);
        while (c > 1 && (availW - (c - 1) * gapC) / c < 13 * fs) c--;
        const colW = Math.min(colMax, (availW - (c - 1) * gapC) / c), tw = Math.floor(c * colW + (c - 1) * gapC);
        Th = setText(fs, c, tw); small = fs;
        if (Th <= A * 0.36 || fs <= 11.5) break;
        fs = Math.max(11.5, fs * 0.9);
      }
      show = Th <= A * 0.52 && A >= 90;
    }
    root.dataset.notext = show ? '0' : '1';
    if (!show) Th = 0;
    // the headline
    const words = el.title.textContent.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    const room = (th) => Math.max(24, A - ((show ? th + gap : 0) + ruleH + gap));
    let fit = null;
    if (words.length) {
      const meas = measure(words), cap = Math.min(availW * 0.3, 300), free = breakTitle(words, meas.widths, meas.space, availW, 1e6, cap);
      fit = breakTitle(words, meas.widths, meas.space, availW, room(Th), cap);
      if (show && fit.size < free.size * 0.7) {
        // a long headline wants height: set the sentence smaller and keep it so if the headline gains
        const keep = [S.getPropertyValue('--x-fs'), S.getPropertyValue('--x-cols'), S.getPropertyValue('--x-w')], fs2 = Math.max(11.5, small * 0.82), c2 = clamp(Math.floor((availW + 1.7 * fs2) / (15 * fs2 + 1.7 * fs2)), 1, 4);
        const th2 = setText(fs2, c2, Math.floor(availW)), fit2 = breakTitle(words, meas.widths, meas.space, availW, room(th2), cap);
        if (fit2.size > fit.size * 1.08) { fit = fit2; Th = th2; }
        else { S.setProperty('--x-fs', keep[0]); S.setProperty('--x-cols', keep[1]); S.setProperty('--x-w', keep[2]); }
      }
    }
    const lines = fit ? fit.lines : [], size = fit ? fit.size : 40, tH = lines.length * LH * size;
    el.title.textContent = '';
    lines.forEach((ln, i) => { const s = document.createElement('span'); s.className = `${N}__line`; s.textContent = ln + (i < lines.length - 1 ? ' ' : ''); el.title.append(s); });
    S.setProperty('--t-top', `${contentTop}px`); S.setProperty('--t-fs', `${size}px`);
    const ruleY = Math.round(contentTop + tH + (tH ? gap * 0.9 : 0)), textTop = ruleY + ruleH + gap, bottom = show ? textTop + Th : ruleY + ruleH;
    S.setProperty('--x-top', `${textTop}px`);
    geo.PY = Math.round(clamp(bottom + gap * 1.15, H * 0.34, H * 0.78)); geo.PH = 2 * H - m - geo.PY;
    lay = { mastFs, mastTop, mastBottom, hasMast, contentTop, tH, size, lines, ruleY, ruleH, availW, show };
  }

  // ----- the pose ---------------------------------------------------------------------------------------------------------------------------
  const lit = (ny, nz) => 0.36 + (0.64 * Math.max(0, ny * LIGHT[1] + nz * LIGHT[2])) / LIGHT[2];
  function pose() {
    if (!geo) return;
    const th = Math.PI * (1 - t), s = Math.sin(th), c = Math.cos(th), { F, S, yC, yO, xC, xO } = geo, [ox, oy] = CAST;
    // the paper is held up by exactly as much as the lower half needs, so its free edge always slides on the table
    const q = smooth(0.04, 0.98, t), k = lerp(1, S, q), lift = F * s, x = lerp(xC, xO, q), y = lerp(yC, yO, q), still = t === 0 || t === 1;
    el.rig.style.transform = still ? `translate3d(${x}px,${y}px,0) scale(${k.toFixed(5)})` : `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,${(lift * k).toFixed(2)}px) scale3d(${k.toFixed(5)},${k.toFixed(5)},${k.toFixed(5)})`;
    el.flap.style.visibility = t < 0.5 ? 'hidden' : 'visible';
    el.flap.style.transform = `rotateX(${((-th * 180) / Math.PI).toFixed(3)}deg)`;
    el.faceShade.style.opacity = clamp((1 - lit(s, c)) * 0.94, 0, 1).toFixed(3); el.faceAo.style.opacity = Math.min(1, s * 1.5).toFixed(3);
    // shadows lie on the table, below the lifted paper: sharp where it touches, soft where it hangs
    const near = 1 - smooth(0.02, 0.34, s), at = `translate3d(${(ox * lift).toFixed(2)}px,${(oy * lift).toFixed(2)}px,${(-lift - 2).toFixed(2)}px)`;
    el.shadow.style.transform = at; el.far.style.transform = at; el.shadow.style.opacity = near.toFixed(3); el.far.style.opacity = ((1 - near) * lerp(1, 0.72, s)).toFixed(3);
    const m3 = `translate3d(0,0,${(-lift - 1.6).toFixed(2)}px) matrix(1,0,${(-ox * s).toFixed(4)},${(c - oy * s).toFixed(4)},${(ox * lift).toFixed(2)},${(oy * lift).toFixed(2)})`, on = smooth(0.4, 0.56, t);
    el.castT.style.transform = m3; el.castS.style.transform = m3; el.castT.style.opacity = (near * on).toFixed(3); el.castS.style.opacity = ((1 - near) * on).toFixed(3);
    el.crease.style.opacity = smooth(0.62, 0.96, t).toFixed(3); el.fold.style.opacity = (1 - smooth(0.0, 0.5, t)).toFixed(3);
    const st = t > 0.98 ? 'open' : t < 0.02 ? 'folded' : 'moving';
    if (root.dataset.state !== st) root.dataset.state = st;
  }
  const travel = () => Math.max(150, geo.h * 0.52), edgeY = (tt) => tt * travel(), solveT = (y) => clamp(y / travel(), 0, 1);

  // ----- the drawing, once per size / colour / picture ------------------------------------------------------------------------------------
  function sizeCanvas(cv, w, h, scale) { const W = Math.ceil(w * scale), H = Math.ceil(h * scale); if (cv.width !== W) cv.width = W; if (cv.height !== H) cv.height = H; cv.style.width = `${w}px`; cv.style.height = `${h}px`; return cv.getContext('2d'); }
  function setup(cv, w, h) { const ctx = sizeCanvas(cv, w, h, dprC); ctx.setTransform(dprC, 0, 0, dprC, 0, 0); ctx.clearRect(0, 0, w, h); return ctx; }
  const inks = () => ({ black: cols.black, spot: cols.spot });
  const paperCrop = (ctx, y0, h) => ctx.drawImage(paperCv, 0, y0 * ps, geo.W * ps, h * ps, 0, 0, geo.W, h);
  const said = () => `${el.text.textContent} ${el.title.textContent}`.replace(/\s+/g, ' ').trim().split(' ');
  const spec = (ctx, x, y, w, h, rand, n) => { ctx.fillStyle = rgba(cols.paper.map((c) => Math.min(255, c * 1.05 + 8)), 0.55); for (let i = 0; i < n; i++) ctx.fillRect(x + rand() * w, y + rand() * h, 0.6 + rand() * 1.2, 0.6 + rand() * 1.1); };

  function composeU() {
    if (!paperCv || !geo || !lay) return;
    const { W, H, m } = geo, rand = mulberry(5), ctx = setup(el.paper, W, H);
    paperCrop(ctx, 0, H);
    ghost(ctx, W, H, mulberry(21), cols.darkPaper ? 0.028 : 0.042, cols.ink, said(), getComputedStyle(el.text).fontFamily);
    ctx.globalCompositeOperation = cols.darkPaper ? 'source-over' : 'multiply';
    if (lay.hasMast) { ctx.fillStyle = rgba(cols.ink, 0.62); ctx.fillRect(m, lay.mastBottom - 4, lay.availW, 1); }
    ctx.fillStyle = rgba(cols.spot, 0.94); ctx.fillRect(m, lay.ruleY, lay.availW, lay.ruleH);
    ctx.globalCompositeOperation = 'source-over'; spec(ctx, m, lay.ruleY, lay.availW, lay.ruleH, rand, Math.round(lay.availW / 7));
    if (pic) dots(ctx, pic, geo, 0, H, inks(), cols.darkPaper);
    relief(ctx, W, H, 0, 2 * H, cols.darkPaper);
    rough(ctx, W, H, rand, { t: true, r: true, l: true, b: false });
  }
  function composeL() {
    if (!paperCv || !geo) return;
    const { W, H, F } = geo, rand = mulberry(8), ctx = setup(el.faceC, W, F);
    paperCrop(ctx, H, F);
    ghost(ctx, W, F, mulberry(34), cols.darkPaper ? 0.028 : 0.042, cols.ink, said(), getComputedStyle(el.text).fontFamily);
    if (pic) dots(ctx, pic, geo, H, F, inks(), cols.darkPaper);
    relief(ctx, W, F, H, 2 * H, cols.darkPaper);
    rough(ctx, W, F, rand, { t: false, r: true, l: true, b: true });
  }
  function composeEdges() {
    const { W, H, F } = geo, M = 90, BIG = 5000;
    const box = (cv, y, layers, mx = M, my = M) => {
      const c = sizeCanvas(cv, W + 2 * mx, H + 2 * my, 1); c.clearRect(0, 0, W + 2 * mx, H + 2 * my); cv.style.left = `${-mx}px`; cv.style.top = `${y - my}px`; c.fillStyle = '#000';
      for (const L of layers) { c.shadowColor = `rgba(0,0,0,${L.a})`; c.shadowBlur = L.b; c.shadowOffsetX = BIG + (L.x || 0); c.shadowOffsetY = L.y || 0; c.fillRect(mx - BIG, my, W, H); }
      return c;
    };
    // the folded stack on the table, and the same sheet held up in the air
    box(el.shadow, 0, [{ b: 3, x: 1.5, y: 2, a: 0.62 }, { b: 12, x: 5, y: 8, a: 0.46 }, { b: 44, x: 17, y: 26, a: 0.46 }]);
    box(el.far, 0, [{ b: 84, a: 0.62 }]);
    // the lower half: sharp where its edge touches, soft towards the fold that hangs in the air
    box(el.castT, H, [{ b: 3, x: 1.5, y: 2, a: 0.62 }, { b: 12, x: 5, y: 8, a: 0.46 }, { b: 44, x: 17, y: 26, a: 0.4 }]); el.castT.style.transformOrigin = `${M}px ${M}px`;
    const soft = sizeCanvas(el.castS, W + 2 * M, F + 2 * M, 1), tmp = document.createElement('canvas'); soft.clearRect(0, 0, W + 2 * M, F + 2 * M); tmp.width = W + 2 * M; tmp.height = F + 2 * M;
    const tc = tmp.getContext('2d'), N5 = 5, top = M, span = F / (N5 - 1);
    for (let i = 0; i < N5; i++) {
      const f = i / (N5 - 1), y = top + F * f; tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, tmp.width, tmp.height); tc.fillStyle = '#000';
      tc.shadowColor = `rgba(0,0,0,${lerp(0.5, 0.74, f)})`; tc.shadowBlur = lerp(80, 5, f ** 0.7); tc.shadowOffsetX = BIG; tc.shadowOffsetY = 0; tc.fillRect(M - BIG, M, W, F); tc.shadowColor = 'transparent';
      const g = tc.createLinearGradient(0, y - span, 0, y + span); g.addColorStop(0, `rgba(0,0,0,${i ? 0 : 1})`); g.addColorStop(0.5, '#000'); g.addColorStop(1, `rgba(0,0,0,${i < N5 - 1 ? 0 : 1})`);
      tc.globalCompositeOperation = 'destination-in'; tc.fillStyle = g; tc.fillRect(0, 0, tmp.width, tmp.height);
      soft.globalCompositeOperation = 'lighter'; soft.drawImage(tmp, 0, 0);
    }
    el.castS.style.left = `${-M}px`; el.castS.style.top = `${H - M}px`; el.castS.style.transformOrigin = `${M}px ${M}px`;
    // the pages under the top sheet: a little further out at the cut edges, held together by the fold
    const E = 14, stack = (cv, seed, low) => {
      const rand = mulberry(seed), ctx = sizeCanvas(cv, W + E, H + E, dprC); ctx.setTransform(dprC, 0, 0, dprC, 0, 0); ctx.clearRect(0, 0, W + E, H + E);
      for (let k = 5; k >= 1; k--) {
        const ex = W + k * 1.5 + (rand() - 0.5) * 0.9, ey = low ? H + k * 1.3 + (rand() - 0.5) * 0.7 : H - 1.5, x0 = 6 + rand() * 8, y0 = low ? 0 : 5 + rand() * 9;
        ctx.fillStyle = rgba(cols.paper.map((c) => c * (0.93 - k * 0.022 + (rand() - 0.5) * 0.03)), 1); ctx.fillRect(x0, y0, ex - x0, ey - y0);
        ctx.fillStyle = 'rgba(8,14,18,.36)'; ctx.fillRect(ex - 0.8, y0 + 2, 0.8, ey - y0 - 3); if (low) ctx.fillRect(x0 + 4, ey - 0.8, ex - x0 - 6, 0.8);
        ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(ex - 1.7, y0 + 3, 0.7, ey - y0 - 6);
      }
    };
    stack(el.edges, 9, false); stack(el.leaves, 19, true);
  }

  function* inkGen() {
    if (!lay || !lay.lines.length) { sizeCanvas(el.ink, 1, 1, 1); return null; }
    const { size, lines, availW, tH } = lay, d = dprC, pad = Math.ceil(size * 0.14 + 6);
    const w = Math.ceil(availW + 2 * pad), h = Math.ceil(tH + 2 * pad), mw = Math.ceil(w * d), mh = Math.ceil(h * d);
    const mask = document.createElement('canvas'); mask.width = mw; mask.height = mh;
    const mc = mask.getContext('2d', { willReadFrequently: true }); mc.setTransform(d, 0, 0, d, 0, 0);
    const fam = getComputedStyle(el.title).fontFamily;
    mc.font = `400 ${size}px ${fam}`; mc.textBaseline = 'alphabetic'; mc.fillStyle = '#000'; mc.strokeStyle = '#000'; mc.lineJoin = 'round'; mc.lineWidth = Math.max(0.35, size * 0.0036);
    const tm = mc.measureText('Hg'); const asc = tm.fontBoundingBoxAscent ?? size * 0.9, des = tm.fontBoundingBoxDescent ?? size * 0.22;
    const lineH = LH * size, off = (lineH - (asc + des)) / 2 + asc;
    lines.forEach((ln, i) => { const x = pad, y = pad + i * lineH + off; mc.fillText(ln, x, y); mc.strokeText(ln, x, y); });
    const src = mc.getImageData(0, 0, mw, mh).data, n = mw * mh;
    // distance from the edge, inside the letters (chamfer 3-4)
    const dist = new Float32Array(n), INF = 1e5;
    for (let i = 0; i < n; i++) dist[i] = src[i * 4 + 3] > 127 ? INF : 0;
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        const i = y * mw + x; if (!dist[i]) continue; let v = dist[i];
        if (x > 0) v = Math.min(v, dist[i - 1] + 1); if (y > 0) { v = Math.min(v, dist[i - mw] + 1); if (x > 0) v = Math.min(v, dist[i - mw - 1] + 1.4); if (x < mw - 1) v = Math.min(v, dist[i - mw + 1] + 1.4); }
        dist[i] = v;
      }
      if (y % 40 === 39) yield;
    }
    for (let y = mh - 1; y >= 0; y--) {
      for (let x = mw - 1; x >= 0; x--) {
        const i = y * mw + x; if (!dist[i]) continue; let v = dist[i];
        if (x < mw - 1) v = Math.min(v, dist[i + 1] + 1); if (y < mh - 1) { v = Math.min(v, dist[i + mw] + 1); if (x < mw - 1) v = Math.min(v, dist[i + mw + 1] + 1.4); if (x > 0) v = Math.min(v, dist[i + mw - 1] + 1.4); }
        dist[i] = v;
      }
      if (y % 40 === 39) yield;
    }
    const out = sizeCanvas(el.ink, w, h, d), oc = out; const img = oc.createImageData(Math.ceil(w * d), Math.ceil(h * d)), od = img.data;
    const rand = mulberry(77), g1 = grid(rand, 11, 5), g2 = grid(rand, 64, 20);
    const rim = Math.max(1.1, size * 0.026 * d), ink = cols.ink;
    for (let y = 0; y < mh; y++) {
      for (let x = 0; x < mw; x++) {
        const i = y * mw + x, a = src[i * 4 + 3] / 255; if (a < 0.02) continue;
        // ragged edge: the press squeezes the ink a little unevenly
        const edge = 1 - Math.abs(2 * a - 1), cov = clamp(a + (rand() - 0.5) * 0.42 * edge, 0, 1);
        const inner = smooth(0, rim * 5.5, dist[i]);
        let dens = lerp(0.985, 0.9, inner) + (gs(g1, (x / mw) * 10, (y / mh) * 4) - 0.5) * 0.1 + (gs(g2, (x / mw) * 63, (y / mh) * 19) - 0.5) * 0.06;
        if (inner > 0.6 && rand() < 0.0011) dens -= 0.45;
        const j = i * 4; od[j] = ink[0] + (rand() - 0.5) * 3; od[j + 1] = ink[1]; od[j + 2] = ink[2] + (rand() - 0.5) * 3; od[j + 3] = clamp(cov * dens, 0, 1) * 255;
      }
      if (y % 40 === 39) yield;
    }
    oc.putImageData(img, 0, 0);
    el.ink.style.left = `${geo.m - pad}px`; el.ink.style.top = `${parseFloat(el.sheet.style.getPropertyValue('--t-top')) - pad}px`;
    return true;
  }

  // ----- the picture ------------------------------------------------------------------------------------------------------------------------
  function loadPicture(src) {
    if (picLoaded && picLoaded.src === src) return picLoaded.p;
    const p = new Promise((res) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    picLoaded = { src, p }; return p;
  }
  function makePic(im) {
    if (!im || !im.naturalWidth) return null;
    const { PW, PH, p } = geo, sw = clamp(Math.ceil(PW / (p * 0.5)), 8, 900), sh = clamp(Math.ceil(PH / (p * 0.5)), 8, 600);
    const cv = document.createElement('canvas'); cv.width = sw; cv.height = sh; const cx = cv.getContext('2d', { willReadFrequently: true });
    const key = (el.src.currentSrc || el.src.src).split('/').pop().replace(/\..*$/, '').replace(/-\d+$/, '');
    const [fx, fy, zoom] = FOCUS[key] || [0.5, 0.5, 1], ar = sw / sh, ir = im.naturalWidth / im.naturalHeight;
    let cw = im.naturalWidth, ch = im.naturalHeight; if (ir > ar) cw = ch * ar; else ch = cw / ar; cw /= zoom; ch /= zoom;
    const sx = clamp(fx * im.naturalWidth - cw / 2, 0, im.naturalWidth - cw), sy = clamp(fy * im.naturalHeight - ch / 2, 0, im.naturalHeight - ch);
    cx.imageSmoothingQuality = 'high'; cx.drawImage(im, sx, sy, cw, ch, 0, 0, sw, sh);
    let data; try { data = cx.getImageData(0, 0, sw, sh).data; } catch { return null; }
    const lum = new Float32Array(sw * sh), hist = new Uint32Array(256);
    for (let i = 0; i < lum.length; i++) { const y = (0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]) / 255; lum[i] = y; hist[Math.round(y * 255)]++; }
    let acc = 0, lo = 0, hi = 255; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= lum.length * 0.02) { lo = i; break; } } acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= lum.length * 0.03) { hi = i; break; } }
    const span = Math.max(40, hi - lo), gray = document.createElement('canvas'); gray.width = sw; gray.height = sh; const gc = gray.getContext('2d'); const gi = gc.createImageData(sw, sh);
    // dots are coarse: what stands out from its surroundings is made to stand out more, the way a print shop retouched a photograph
    let mean = 0; for (let i = 0; i < lum.length; i++) { lum[i] = clamp((lum[i] * 255 - lo) / span, 0, 1); mean += lum[i] / lum.length; }
    const expo = clamp(Math.log(0.56) / Math.log(clamp(mean, 0.05, 0.95)), 0.6, 1.2); for (let i = 0; i < lum.length; i++) lum[i] **= expo;
    const bw = Math.max(3, Math.round(sw / 26)), bh = Math.max(3, Math.round(sh / 26)), sum = new Float32Array(bw * bh), num = new Float32Array(bw * bh);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { const b = Math.floor((y / sh) * bh) * bw + Math.floor((x / sw) * bw); sum[b] += lum[y * sw + x]; num[b]++; }
    for (let b = 0; b < sum.length; b++) sum[b] /= num[b] || 1;
    const around = (x, y) => { const u = clamp((x / sw) * bw - 0.5, 0, bw - 1.001), q = clamp((y / sh) * bh - 0.5, 0, bh - 1.001), i = Math.floor(u), j = Math.floor(q), f = u - i, e = q - j, k = j * bw + i; return lerp(lerp(sum[k], sum[k + 1], f), lerp(sum[k + bw], sum[k + bw + 1], f), e); };
    for (let i = 0; i < lum.length; i++) { const v = lum[i], y = clamp(v + 1.5 * (v - around(i % sw, Math.floor(i / sw))) + 0.03, 0, 1) ** 0.92; lum[i] = y; const g = 255 * (0.5 + 0.5 * y); gi.data[i * 4] = g; gi.data[i * 4 + 1] = g; gi.data[i * 4 + 2] = g; gi.data[i * 4 + 3] = 255; }
    gc.putImageData(gi, 0, 0);
    return { lum, sw, sh, gray };
  }

  // ----- build -------------------------------------------------------------------------------------------------------------------------------
  const fontsOk = () => { try { return document.fonts.check('400 40px "Special Gothic Expanded One"', 'Hg') && document.fonts.check('400 16px "Newsreader"', 'Hg'); } catch { return true; } };
  function signature() {
    const a = root.offsetWidth + 'x' + root.offsetHeight + '@' + dpr();
    return {
      size: a, colour: `${cols.paper}|${cols.spot}|${cols.table}`, picture: el.src.currentSrc || el.src.src, fonts: fontsOk() ? 1 : 0,
      layout: [el.title.textContent, el.text.textContent, el.topic.textContent, el.by.textContent, getComputedStyle(el.text).fontFamily].join('\u0001'),
    };
  }
  let building = false, again = false;
  async function build() {
    if (dead) return;
    if (building) { again = true; gen++; return; }
    building = true;
    try {
      do {
        again = false; const my = ++gen, ok = alive(my);
        readColours(); dprC = dpr();
        if (!geometry()) break;
        const next = signature(), prev = sig, sizeNew = next.size !== prev.size, colourNew = next.colour !== prev.colour, picNew = sizeNew || next.picture !== prev.picture;
        layoutSheet(); pose();
        const layoutNew = sizeNew || next.layout !== prev.layout || next.fonts !== prev.fonts;
        // table
        if (sizeNew || colourNew || !tableCv) {
          const tc = await drive(tableGen(Math.ceil(geo.w), Math.ceil(geo.h), cols.table), ok); if (!ok()) continue;
          tableCv = tc; const cx = sizeCanvas(el.table, geo.w, geo.h, 1); cx.drawImage(tableCv, 0, 0);
        }
        if (sizeNew || colourNew || !paperCv) {
          ps = Math.min(dprC, 1.5, Math.sqrt(2400000 / (geo.W * (geo.H + geo.F)))); ps = Math.max(0.75, ps);
          const pc = await drive(paperGen(geo.W, geo.H + geo.F, ps, cols.paper, 3), ok); if (!ok()) continue; paperCv = pc;
        }
        if (picNew || layoutNew || !pic) {
          const im = await loadPicture(el.src.currentSrc || el.src.src); if (!ok()) continue; pic = makePic(im);
          if (!pic && im) pic = null;
        }
        if (sizeNew || colourNew || sig.edges !== 1) composeEdges();
        composeU(); composeL(); pose();
        if (layoutNew || sizeNew || colourNew) {
          if (!fontsOk()) { root.dataset.ink = '0'; }
          else { const ig = inkGen(); const r = await drive(ig, ok); if (!ok()) continue; if (r) root.dataset.ink = '1'; else root.dataset.ink = '0'; }
        }
        sig = { ...next, edges: 1 };
        if (!root.dataset.ready) { requestAnimationFrame(() => { root.dataset.ready = '1'; }); }
        built++;
      } while (again && !dead);
    } finally { building = false; }
  }
  let buildAt = 0;
  function schedule() { if (dead) return; cancelAnimationFrame(buildAt); buildAt = requestAnimationFrame(() => { build(); }); }

  // ----- motion: a sheet of paper has weight -------------------------------------------------------------------------------------------------
  function loop(now) {
    rafId = 0; if (dead) return;
    let dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    if (mode === 'drag') { pose(); return; }
    const steps = Math.ceil(dt / (1 / 240)), h = dt / steps; let rest = false;
    for (let i = 0; i < steps; i++) {
      let acc = G * clamp((t - 0.5) / 0.06, -1, 1);
      if (push) { const ramp = smooth(0, 0.13, (now - push.t0) / 1000); if (push.dir > 0 ? t < 0.5 : t > 0.5) acc += push.dir * HAND * ramp; }
      acc -= AIR * v * Math.abs(v) * (v > 0 ? smooth(0.48, 0.66, t) : smooth(0.52, 0.34, t));
      v += acc * h; v -= v * 0.6 * h; t += v * h;
      if (t >= 1 || t <= 0) {
        const edge = t >= 1 ? 1 : 0; t = edge;
        if ((edge === 1 && v > 0) || (edge === 0 && v < 0)) {
          if (Math.abs(v) < 0.07 && !push) { v = 0; rest = true; break; }
          v = -v * BOUNCE;
        }
      }
    }
    if (push && ((push.dir > 0 && t >= 0.5) || (push.dir < 0 && t <= 0.5))) push = null;
    pose();
    if (rest) { t = Math.round(t); v = 0; mode = 'rest'; push = null; pose(); settled(); return; }
    rafId = requestAnimationFrame(loop);
  }
  function run() { if (!rafId && !dead) { last = performance.now(); rafId = requestAnimationFrame(loop); } }
  function settled() {
    label.textContent = side() ? 'Fold back' : 'Pull'; el.pull.setAttribute('aria-expanded', side() ? 'true' : 'false');
    if (emitOwn) { emitOwn = false; root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { open: side() === 1 }, own: true } })); }
  }
  function pull(dir, own = false) {
    if (!geo || dead) return;
    if ((dir > 0 && t >= 1) || (dir < 0 && t <= 0)) return;
    if (own) emitOwn = true;
    if (reduce.matches) { t = dir > 0 ? 1 : 0; v = 0; mode = 'rest'; push = null; pose(); settled(); return; }
    mode = 'fall'; push = { dir, t0: performance.now() }; run();
  }
  const toggle = (own) => pull(side() || (mode !== 'rest' && push && push.dir < 0) ? -1 : 1, own);

  // ----- pointer, keys, wheel, scroll ------------------------------------------------------------------------------------------------------
  let down = null;
  function scaleOf() { const r = root.getBoundingClientRect(); return { r, k: r.width / (root.offsetWidth || 1) || 1 }; }
  function onDown(e) {
    if (e.button !== 0 || e.target.closest(`.${N}__pull`) || !geo) return;
    const { r, k } = scaleOf();
    down = { id: e.pointerId, x: e.clientX, y: e.clientY, t0: t, edge: edgeY(t), r, k, drag: false, samples: [{ t, at: performance.now() }] };
  }
  function onMove(e) {
    if (!down || e.pointerId !== down.id) return;
    if (!down.drag) {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) return;
      down.drag = true; mode = 'drag'; push = null; v = 0; root.dataset.drag = '1'; try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ }
      getSelection()?.removeAllRanges(); if (!rafId) { last = performance.now(); }
    }
    const { r, k } = down; const want = down.edge + (e.clientY - down.y) / k; void r;
    t = solveT(want); down.samples.push({ t, at: performance.now() }); if (down.samples.length > 8) down.samples.shift();
    pose();
  }
  function onUp(e) {
    if (!down || e.pointerId !== down.id) return;
    const d = down; down = null; delete root.dataset.drag;
    try { root.releasePointerCapture(e.pointerId); } catch { /* not captured */ }
    if (!d.drag) { scrollOpened = false; toggle(true); return; }
    const now = performance.now(), s = d.samples.filter((q) => now - q.at < 110);
    let vel = 0; if (s.length > 1) { const a = s[0], b = s[s.length - 1]; vel = (b.t - a.t) / Math.max(0.016, (b.at - a.at) / 1000); }
    v = clamp(vel, -4, 4); emitOwn = true; scrollOpened = false;
    if (reduce.matches) { t = t > 0.5 ? 1 : 0; v = 0; mode = 'rest'; pose(); settled(); return; }
    mode = 'fall'; push = null; if (Math.abs(v) < 0.05 && Math.abs(t - 0.5) < 0.02) v = 0.2; run();
  }
  const selectGuard = (e) => { if (down && down.drag) e.preventDefault(); };
  function onKey(e) {
    if (e.key === 'ArrowDown' || e.key === 'PageDown') { e.preventDefault(); scrollOpened = false; pull(1, true); }
    else if (e.key === 'ArrowUp' || e.key === 'PageUp' || e.key === 'Escape') { if (side() === 1 || e.key !== 'Escape') { e.preventDefault(); scrollOpened = false; pull(-1, true); } }
  }
  const onPullClick = () => { scrollOpened = false; toggle(true); };
  function onWheel(e) {
    const se = document.scrollingElement; if (se && se.scrollHeight > se.clientHeight + 2) return;
    const now = performance.now(); if (now - wheelAt < 750) return;
    wheelAcc += e.deltaY; if (Math.abs(wheelAcc) > 50) { pull(wheelAcc > 0 ? 1 : -1, true); wheelAcc = 0; wheelAt = now; }
  }
  function onScroll() {
    if (scrollRaf || !inView || down) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0; if (dead) return;
      const r = root.getBoundingClientRect(), vh = window.innerHeight || 1, hh = Math.max(1, r.height);
      const s = -r.top / hh, vis = (Math.min(r.bottom, vh) - Math.max(r.top, 0)) / hh;
      if (!scrollOpened && s > 0.06 && vis > 0.35 && side() === 0 && mode === 'rest') { scrollOpened = true; pull(1); }
      else if (scrollOpened && s < 0.012 && side() === 1 && mode === 'rest') { scrollOpened = false; pull(-1); }
    });
  }

  // ----- go -------------------------------------------------------------------------------------------------------------------------------------
  root.dataset.state = t ? 'open' : 'folded'; label.textContent = t ? 'Fold back' : 'Pull'; el.pull.setAttribute('aria-expanded', t ? 'true' : 'false');
  root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp);
  root.addEventListener('selectstart', selectGuard); root.addEventListener('keydown', onKey); root.addEventListener('wheel', onWheel, { passive: true });
  el.pull.addEventListener('click', onPullClick); window.addEventListener('scroll', onScroll, { passive: true });
  const onLoad = () => schedule(); el.src.addEventListener('load', onLoad);
  const ro = new ResizeObserver(() => { if (!geo || root.offsetWidth !== geo.w || root.offsetHeight !== geo.h) schedule(); }); ro.observe(root);
  const io = new IntersectionObserver((es) => { inView = es.some((e) => e.isIntersecting); if (inView) onScroll(); }); io.observe(root);
  const onFonts = () => schedule(); try { document.fonts.addEventListener('loadingdone', onFonts); } catch { /* no font events */ }
  try { document.fonts.load('400 40px "Special Gothic Expanded One"', 'Hg'); document.fonts.load('400 16px "Newsreader"', 'Hg'); } catch { /* no font loading */ }
  readColours(); if (geometry()) { layoutSheet(); pose(); }
  schedule();

  return {
    update(next) {
      const prevOpen = o.open; o = { ...o, ...next };
      if ('open' in next && Boolean(next.open) !== Boolean(prevOpen) && Boolean(next.open) !== (side() === 1)) pull(next.open ? 1 : -1);
      schedule();
    },
    destroy() {
      dead = true; gen++; cancelAnimationFrame(rafId); cancelAnimationFrame(buildRaf); cancelAnimationFrame(buildAt); cancelAnimationFrame(scrollRaf);
      root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onUp);
      root.removeEventListener('selectstart', selectGuard); root.removeEventListener('keydown', onKey); root.removeEventListener('wheel', onWheel);
      el.pull.removeEventListener('click', onPullClick); window.removeEventListener('scroll', onScroll); el.src.removeEventListener('load', onLoad);
      ro.disconnect(); io.disconnect(); try { document.fonts.removeEventListener('loadingdone', onFonts); } catch { /* no font events */ }
      el.title.textContent = el.title.textContent.replace(/\s+/g, ' ').trim();
      for (const [e, s] of keepStyle) { if (s === null) e.removeAttribute('style'); else e.setAttribute('style', s); }
      for (const c of keepDims) { c.removeAttribute('width'); c.removeAttribute('height'); c.removeAttribute('style'); }
      for (const k of ['state', 'ready', 'ink', 'drag', 'notext']) delete root.dataset[k]; root.dataset.state = 'folded';
      if (srcKept !== null) el.src.setAttribute('alt', srcKept);
      label.textContent = 'Pull'; el.pull.setAttribute('aria-expanded', 'false');
    },
  };
}
