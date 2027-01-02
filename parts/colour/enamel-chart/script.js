const NS = 'http://www.w3.org/2000/svg';

// ---- The table. Twenty chips in board order (rows of five), thirty-four hand-made mixes, three of them per chip. ----
const CHIPS = [
  ['Bone', '#e6dcc8'], ['Putty', '#c4b79f'], ['Ash', '#9fa6a4'], ['Slate', '#4b5762'], ['Soot', '#23262b'],
  ['Straw', '#ebd58a'], ['Marigold', '#f0a91c'], ['Terracotta', '#bc5530'], ['Vermilion', '#df3f27'], ['Oxblood', '#6c1d26'],
  ['Blush', '#ebbba8'], ['Fuchsia', '#c72a78'], ['Lilac', '#b7a6da'], ['Violet', '#5a3a92'], ['Navy', '#172a55'],
  ['Sky', '#93bdda'], ['Cobalt', '#1e48b3'], ['Teal', '#0e7279'], ['Pine', '#1f5a3f'], ['Sage', '#a5b496'],
];
const ROLES = ['Wall', 'Awning', 'Door', 'Trim'];
// wall, awning, door, trim, amounts (they add up to 100), why it works, what it feels like, what it suits
const MIXES = [
  ['Bone', 'Vermilion', 'Navy', 'Marigold', [68, 20, 9, 3], 'Warm white lets the red speak, and navy keeps the door from fighting it.', 'bright and a little loud', 'cafés and ice-cream counters'],
  ['Bone', 'Teal', 'Terracotta', 'Marigold', [66, 22, 9, 3], 'Blue-green and orange-brown sit opposite each other, so each makes the other richer.', 'calm, with a warm middle', 'bookshops and florists'],
  ['Soot', 'Fuchsia', 'Bone', 'Marigold', [64, 22, 10, 4], 'Hot pink glows on near-black, and the pale door is the one place to go.', 'late and bold', 'bars and night kitchens'],
  ['Putty', 'Cobalt', 'Oxblood', 'Soot', [66, 20, 10, 4], 'Warm grey is quiet enough for a strong blue, and the dark red warms the door.', 'solid and old-fashioned', 'hardware and tool shops'],
  ['Ash', 'Vermilion', 'Soot', 'Bone', [70, 18, 9, 3], 'Grey stays out of the way, so the red and the black do all the talking.', 'sharp and urban', 'record shops and barbers'],
  ['Ash', 'Violet', 'Bone', 'Marigold', [64, 22, 10, 4], 'Violet and yellow are opposites. The yellow is kept tiny, so the rest stays cool.', 'cool, with one spark', 'galleries and studios'],
  ['Ash', 'Cobalt', 'Soot', 'Straw', [68, 20, 9, 3], 'Grey and black make a quiet frame, cobalt is the one colour, and a pale yellow line warms it.', 'crisp and modern', 'launderettes and design shops'],
  ['Slate', 'Marigold', 'Oxblood', 'Bone', [62, 22, 12, 4], 'Blue-grey is the cool dark and yellow the warm light. The wine-red door adds weight.', 'confident, a little theatrical', 'tailors and shoe shops'],
  ['Putty', 'Teal', 'Oxblood', 'Slate', [68, 20, 9, 3], 'Teal and wine-red are far enough apart to share a wall, and warm grey sits between them.', 'steady, a little formal', 'opticians and workshops'],
  ['Slate', 'Blush', 'Soot', 'Straw', [66, 22, 9, 3], 'Soft pink on blue-grey is gentle and a little unexpected. The black door gives it a spine.', 'tender, with an edge', 'bakeries and salons'],
  ['Soot', 'Marigold', 'Bone', 'Vermilion', [64, 22, 10, 4], 'Black with yellow is the oldest warning sign, and nobody misses it.', 'loud and workmanlike', 'garages and tool hire'],
  ['Soot', 'Teal', 'Blush', 'Straw', [66, 20, 10, 4], 'Deep blue-green and soft pink both glow against black.', 'moody and rich', 'cocktail bars and perfumers'],
  ['Sage', 'Cobalt', 'Soot', 'Marigold', [66, 22, 9, 3], 'Pale green stops the cobalt going cold, and the black door anchors it.', 'fresh and a bit sporty', 'bike shops and juice bars'],
  ['Straw', 'Cobalt', 'Navy', 'Vermilion', [60, 24, 12, 4], 'Blue and yellow are opposites. Navy deepens the door and a touch of red finishes it.', 'sunny and honest', 'fishmongers and toy shops'],
  ['Straw', 'Oxblood', 'Pine', 'Terracotta', [68, 20, 9, 3], 'Dark red and pale yellow are close in warmth, so they sit easily together.', 'warm, like an old tea room', 'delis and tea rooms'],
  ['Sky', 'Terracotta', 'Straw', 'Navy', [66, 22, 9, 3], 'Blue and orange are opposites, and pale yellow gets between them.', 'summery, a little Mediterranean', 'small hotels and ice-cream shops'],
  ['Navy', 'Marigold', 'Sky', 'Bone', [58, 26, 12, 4], 'Yellow on deep blue is the strongest pair there is, so the rest stays pale.', 'bold and nautical', 'chandlers and pubs'],
  ['Bone', 'Marigold', 'Teal', 'Soot', [68, 20, 9, 3], 'Yellow wants a cool partner and teal is one. Bone stays out of the way.', 'cheerful and clean', 'kids\u2019 shops and cafés'],
  ['Ash', 'Marigold', 'Oxblood', 'Navy', [66, 22, 9, 3], 'Yellow and wine-red are the old kitchen pair, and a cool grey wall lets both glow.', 'rich and homely', 'spice shops and delis'],
  ['Bone', 'Terracotta', 'Pine', 'Oxblood', [70, 18, 9, 3], 'Clay and bottle green are what a garden is made of.', 'earthy and relaxed', 'garden centres and potters'],
  ['Navy', 'Terracotta', 'Sage', 'Straw', [62, 22, 12, 4], 'Burnt orange on deep blue, softened by a sage door.', 'evening, with the lamps lit', 'restaurants and wine shops'],
  ['Blush', 'Terracotta', 'Oxblood', 'Soot', [66, 20, 10, 4], 'One warm family from pink to dark red, so nothing argues. Black draws the lines.', 'soft and sunny', 'salons and ceramics studios'],
  ['Putty', 'Fuchsia', 'Pine', 'Soot', [70, 18, 9, 3], 'Pink and deep green are opposites, and warm grey keeps the peace.', 'playful but grown up', 'gift shops and florists'],
  ['Lilac', 'Marigold', 'Navy', 'Bone', [64, 22, 10, 4], 'Pale violet and yellow are opposites. The navy door gives it some weight.', 'light and playful', 'toy shops and nurseries'],
  ['Pine', 'Straw', 'Oxblood', 'Vermilion', [68, 20, 9, 3], 'A dark green wall asks for something pale, and straw gives it without shouting. Wine red warms the door.', 'quiet and well kept', 'wine merchants and bookbinders'],
  ['Oxblood', 'Blush', 'Pine', 'Straw', [66, 20, 10, 4], 'Pink is oxblood turned down to a whisper. Green is its opposite, so the door is where the eye lands.', 'warm and romantic, with a cool door', 'chocolate shops and florists'],
  ['Teal', 'Marigold', 'Bone', 'Vermilion', [60, 24, 12, 4], 'A teal wall makes yellow and red look hot.', 'bright, almost tropical', 'juice bars and surf shops'],
  ['Violet', 'Marigold', 'Lilac', 'Bone', [60, 24, 12, 4], 'Violet and yellow are opposites, and the lilac door softens the jump.', 'dramatic but friendly', 'theatres and record shops'],
  ['Cobalt', 'Straw', 'Vermilion', 'Bone', [66, 20, 10, 4], 'Blue, yellow and red with nothing between them only works because the blue is the big one.', 'bright and plain-spoken', 'toy shops and fish counters'],
  ['Lilac', 'Teal', 'Navy', 'Straw', [66, 22, 9, 3], 'Pale violet and teal are cool and watery, and a deep navy door holds them down.', 'fresh and watery', 'spas and laundries'],
  ['Sage', 'Terracotta', 'Oxblood', 'Soot', [68, 20, 9, 3], 'Soft green and burnt orange are old friends, and wine-red deepens the door.', 'earthy and kind', 'grocers and plant shops'],
  ['Bone', 'Fuchsia', 'Navy', 'Marigold', [66, 22, 9, 3], 'A white wall pulls pink and navy apart, so both read clearly.', 'neat and cheerful', 'gift shops and stationers'],
  ['Blush', 'Violet', 'Pine', 'Navy', [66, 22, 9, 3], 'Violet and green are the old garden pair, and the pink wall stops it going heavy.', 'rich and a little eccentric', 'antique shops'],
  ['Sky', 'Cobalt', 'Navy', 'Straw', [66, 20, 10, 4], 'Three blues from pale to deep, kept apart by one thin line of pale yellow.', 'cool and clean', 'chandlers and travel agents'],
];
// the three best mixes for each chip, by number in MIXES
const TABLE = {
  Bone: [0, 1, 19], Putty: [3, 8, 22], Ash: [4, 5, 6], Slate: [7, 8, 9], Soot: [2, 10, 11],
  Straw: [13, 14, 15], Marigold: [16, 17, 18], Terracotta: [15, 19, 20], Vermilion: [0, 10, 13], Oxblood: [14, 21, 25],
  Blush: [9, 21, 25], Fuchsia: [2, 22, 31], Lilac: [23, 27, 29], Violet: [5, 27, 32], Navy: [0, 16, 20],
  Sky: [33, 15, 16], Cobalt: [3, 12, 28], Teal: [1, 17, 26], Pine: [19, 22, 24], Sage: [12, 20, 30],
};

// ---- Colour tools: sRGB, linear light and OKLab ----
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mixv = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbHex = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
const toLin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const fromLin = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.max(v, 0) ** (1 / 2.4) - 0.055);
function toOk(c) {
  const r = toLin(c[0]); const g = toLin(c[1]); const b = toLin(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOk([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3; const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3; const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [fromLin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), fromLin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), fromLin(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)];
}
/** The same colour a little lighter or darker (dL in OKLab lightness), its chroma scaled by k. */
const tone = (c, dL, k = 1) => { const o = toOk(c); return fromOk([clamp(o[0] + dL, 0.02, 0.99), o[1] * k, o[2] * k]); };
const luminance = (c) => 0.2126 * toLin(c[0]) + 0.7152 * toLin(c[1]) + 0.0722 * toLin(c[2]);
const contrast = (a, b) => { const x = luminance(a); const y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const DARK = [24, 19, 16]; const LIGHT = [251, 245, 232];
/** Ink for a surface: the darker or the lighter of two warm inks, whichever reads better. */
const inkFor = (c) => (contrast(c, LIGHT) >= contrast(c, DARK) ? LIGHT : DARK);
/** Words on a chip: the lighter or darker ink, whichever reads better on the face as it is after shading (0.78 to 1.2 of the lamp, a glare when tilted) and sinking (dim). */
const wordsInk = (rgb, dim, lit) => {
  const base = [8, 10, 12]; const ks = lit ? [0.78, 1, 1.2, 1.32] : [0.78, 1, 1.2];
  const worst = (ink) => Math.min(...ks.map((k) => contrast(ink, rgb.map((v, n) => clamp(v * k, 0, 255) * (1 - dim) + base[n] * dim))));
  return worst(LIGHT) >= worst(DARK) ? LIGHT : DARK;
};
const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const LUT = new Uint8ClampedArray(4096); for (let i = 0; i < 4096; i++) LUT[i] = fromLin(i / 4095);
const out8 = (v) => LUT[(clamp(v) * 4095) | 0];

// One lamp, high on the upper left and towards the viewer. x right, y down, z out of the page.
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
const LAMP = unit([-0.52, -0.6, 0.62]);
const HALF = unit([LAMP[0], LAMP[1], LAMP[2] + 1]);

// ---- The board: dark brushed steel, shaded pixel by pixel under the one lamp ----
const TABLE_N = 8192;
let streaks = null;
function smoothTable(period, seed) {
  const t = new Float32Array(TABLE_N); const pts = Math.ceil(TABLE_N / period) + 2; const v = Array.from({ length: pts }, (_, i) => hash(i * 977 + seed));
  for (let i = 0; i < TABLE_N; i++) { const p = i / period; const k = p | 0; const f = p - k; const e = f * f * (3 - 2 * f); t[i] = v[k] * (1 - e) + v[k + 1] * e; }
  return t;
}
function paintSteel(canvas, cw, ch, scale, base) {
  streaks ||= [smoothTable(260, 3), smoothTable(61, 11), smoothTable(23, 29)];
  const w = Math.max(2, Math.round(cw * scale)); const h = Math.max(2, Math.round(ch * scale));
  canvas.width = w; canvas.height = h;
  const pen = canvas.getContext('2d'); const img = pen.createImageData(w, h); const d = img.data;
  const lum = (base[0] * 0.2126 + base[1] * 0.7152 + base[2] * 0.0722) / 255;
  const gain = 2.15 * (1 - lum) ** 2 + 0.34;
  const lx = -0.06 * cw; const ly = -0.2 * ch; const R = 1.0 * cw; const M = TABLE_N - 1;
  const [t1, t2, t3] = streaks;
  const edge = 3 * scale;
  for (let y = 0; y < h; y++) {
    const py = y / scale; const o1 = (hash(y * 13 + 1) * TABLE_N) | 0; const o2 = (hash(y * 7 + 5) * TABLE_N) | 0; const o3 = (hash(y * 3 + 9) * TABLE_N) | 0;
    const row = hash(y * 31 + 7) - 0.5; const dy = (py - ly) * 1.2;
    for (let x = 0; x < w; x++) {
      const px = x / scale; const dx = px - lx;
      const dist = Math.sqrt(dx * dx + dy * dy); const rr = dist / R; const pool = 1 / (1 + rr * rr * Math.sqrt(rr) * 1.1);
      const g = 0.46 * t1[(x + o1) & M] + 0.3 * t2[(x + o2) & M] + 0.14 * t3[(x * 2 + o3) & M] + 0.1 * hash(x * 71 + y * 131);
      let m = 1 + gain * (pool * (0.28 + 1.15 * g) - 0.34) + row * 0.09 * (0.6 + pool);
      if (x < edge) m *= 1 + 0.5 * (1 - x / edge) ** 2; else if (x > w - edge) m *= 1 - 0.45 * (1 - (w - x) / edge) ** 2;
      if (y < edge) m *= 1 + 0.55 * (1 - y / edge) ** 2; else if (y > h - edge) m *= 1 - 0.5 * (1 - (h - y) / edge) ** 2;
      const k = (y * w + x) * 4;
      d[k] = base[0] * m; d[k + 1] = base[1] * m * 1.01; d[k + 2] = base[2] * m * 1.04; d[k + 3] = 255;
    }
  }
  pen.putImageData(img, 0, 0);
  // a few long scratches where hands and tools have been
  pen.lineCap = 'round';
  for (let i = 0; i < 15; i++) {
    const s = i * 17 + 5; const x0 = hash(s) * cw; const y0 = hash(s + 1) * ch; const len = 40 + hash(s + 2) * 170; const ang = (hash(s + 3) - 0.5) * 0.2 + (hash(s + 4) < 0.18 ? 1.4 : 0);
    pen.strokeStyle = `rgba(${lum > 0.5 ? '40,44,48' : '220,228,236'},${0.035 + hash(s + 5) * 0.075})`; pen.lineWidth = 0.7 * scale;
    pen.beginPath(); pen.moveTo(x0 * scale, y0 * scale); pen.lineTo((x0 + Math.cos(ang) * len) * scale, (y0 + Math.sin(ang) * len) * scale); pen.stroke();
  }
}
/** How strongly the lamp reaches a point of the part, 1 beside the lamp, a third in the far corner. */
const pool = (x, y, cw, ch) => { const dx = x + 0.06 * cw; const dy = (y + 0.2 * ch) * 1.2; const rr = Math.hypot(dx, dy) / cw; return 1 / (1 + rr * rr * Math.sqrt(rr) * 1.1); };

// ---- A chip: a rounded tag of glass enamel on iron, with a dome, a dark rolled edge, an eyelet and one small chip out of it ----
const RAD = 9;            // corner radius of the tag, css px
const HOLE = 4.9;         // the hanging hole
const EYE = 8.2;          // outer edge of the steel eyelet around it
const HOLE_Y = 0.118;     // where the hole sits, as a share of the height
const DOME = 10;          // how high the dome stands over the rim, css px
const ROLL = 6;           // how far in the rolled edge reaches

/** Normals and distances of the chip's shape, shared by all twenty chips. The grid has extra rows above the tag for the sliding reflection. */
function buildShape(w, h, sc) {
  const pw = Math.round(w * sc); const ph = Math.round(h * sc); const pad = Math.round(h * 0.7 * sc); const rows = ph + pad; const N = pw * rows;
  const nx = new Float32Array(N); const ny = new Float32Array(N); const nz = new Float32Array(N); const dd = new Float32Array(N); const alpha = new Float32Array(N); const ring = new Float32Array(N).fill(-1);
  const cx = w / 2; const cy = h / 2; const hw = w / 2; const hh = h / 2; const hx = w / 2; const hy = h * HOLE_Y + 3;
  for (let j = 0; j < rows; j++) {
    const y = (j - pad + 0.5) / sc;
    for (let i = 0; i < pw; i++) {
      const x = (i + 0.5) / sc; const k = j * pw + i;
      const sx = x < cx ? -1 : 1; const sy = y < cy ? -1 : 1;
      const qx = Math.abs(x - cx) - (hw - RAD); const qy = Math.abs(y - cy) - (hh - RAD);
      let d; let gx; let gy;
      if (qx > 0 && qy > 0) { const len = Math.hypot(qx, qy); d = RAD - len; gx = (-sx * qx) / len; gy = (-sy * qy) / len; }
      else if (qx > qy) { d = RAD - qx; gx = -sx; gy = 0; } else { d = RAD - qy; gx = 0; gy = -sy; }
      const e = clamp(d / ROLL); const rim = d > 0 && d < ROLL ? (3.1 * 2 * (1 - e)) / ROLL : 0;
      const X = Math.abs((x - cx) / hw); const Y = Math.abs((y - cy) / hh); const u = Math.max(1e-4, (X ** 3 + Y ** 3) ** (1 / 3)); const um = Math.min(u, 1.5);
      const dm = -DOME * 2.2 * um ** 1.2;
      let sxs = rim * gx + (dm * X * X * sx) / (hw * u * u); let sys = rim * gy + (dm * Y * Y * sy) / (hh * u * u);
      const rx = x - hx; const ry = y - hy; const rr = Math.hypot(rx, ry); let a = clamp(d * sc + 0.5);
      if (rr < EYE + 0.7) {
        if (rr >= HOLE - 0.8) {
          const t = clamp((rr - HOLE) / (EYE - HOLE)); ring[k] = t;
          const g = (Math.cos(Math.PI * t) * 1.5 * Math.PI) / (EYE - HOLE); sxs = (rx / (rr || 1)) * g; sys = (ry / (rr || 1)) * g;
        }
        a *= smooth(HOLE - 0.55 / sc, HOLE + 0.55 / sc, rr);
      }
      const len = Math.hypot(sxs, sys, 1); nx[k] = -sxs / len; ny[k] = -sys / len; nz[k] = 1 / len; dd[k] = d; alpha[k] = a;
    }
  }
  return { w, h, sc, pw, ph, pad, rows, nx, ny, nz, dd, alpha, ring, hx, hy, slideK: (hh * hh) / (2.64 * DOME) };
}

const IRON = [0.1, 0.07, 0.054];
const STEEL = [0.42, 0.45, 0.47];
/** Paints one chip into its canvas. bite is the small place where the enamel has chipped off the iron. */
function paintChip(canvas, S, rgb, bite, seed, lamp) {
  const { pw, ph, pad, nx, ny, nz, dd, alpha, ring, sc } = S;
  canvas.width = pw; canvas.height = ph;
  const pen = canvas.getContext('2d'); const img = pen.createImageData(pw, ph); const out = img.data;
  const alb = rgb.map(toLin); const edgeCol = alb.map((c) => c * 0.1 + 0.006);
  const ph1 = seed * 1.7; const ph2 = seed * 2.9;
  for (let j = 0; j < ph; j++) {
    const y = (j + 0.5) / sc;
    for (let i = 0; i < pw; i++) {
      const k = (j + pad) * pw + i; const a = alpha[k];
      if (a <= 0.002) continue;
      const o = (j * pw + i) * 4; const x = (i + 0.5) / sc;
      let X = nx[k]; let Y = ny[k]; const Z = nz[k]; let dist = dd[k]; let col;
      const isRing = ring[k] >= 0;
      let bd = 1e9; let bu = 0; let bv = 0;
      if (!isRing && Math.abs(x - bite.x) < bite.reach && Math.abs(y - bite.y) < bite.reach) {
        for (const p of bite.parts) { const dx = x - p[0]; const dy = y - p[1]; const q = Math.hypot(dx, dy) - p[2]; if (q < bd) { bd = q; bu = dx; bv = dy; } }
      }
      const rn = hash(i * 7919 + j * 104729 + seed);
      if (bd < 0) {
        const bl = Math.hypot(bu, bv) || 1; const ax = clamp(0.5 - 0.3 * ((bu * LAMP[0] + bv * LAMP[1]) / bl));
        const iron = 0.8 + 0.45 * rn;
        col = IRON.map((c, n) => c * iron * (0.75 + 0.6 * ax) * lamp + (n === 0 ? 0.006 * rn * rn : 0));
      } else {
        if (bd < 4.5) { const bl = Math.hypot(bu, bv) || 1; const g = 0.95 * (1 - bd / 4.5) ** 2; X += (bu / bl) * g; Y += (bv / bl) * g; const nl = Math.hypot(X, Y, Z); X /= nl; Y /= nl; dist = Math.min(dist, bd); }
        const Zn = Z; let ndl = X * LAMP[0] + Y * LAMP[1] + Zn * LAMP[2]; if (ndl < 0) ndl = 0;
        const hdn = Math.max(0, X * HALF[0] + Y * HALF[1] + Zn * HALF[2]);
        const h2 = hdn * hdn; const h4 = h2 * h2; const h8 = h4 * h4; const h16 = h8 * h8;
        if (isRing) {
          const t = ring[k]; const f = 0.3 + 0.95 * ndl;
          const dark = t < 0.12 ? 0.35 + 0.65 * (t / 0.12) : t > 0.86 ? 0.5 + 0.5 * ((1 - t) / 0.14) : 1;
          const sh = (0.5 * h16 + 0.09 * h4) * dark;
          col = STEEL.map((c) => c * f * lamp * dark + sh);
        } else {
          const mott = 1 + 0.03 * Math.sin(x * 0.07 + ph1) * Math.sin(y * 0.052 + ph2) + 0.016 * (rn - 0.5);
          const ao = 0.64 + 0.36 * smooth(0, 4.5, dist);
          const dif = (0.3 + 0.98 * ndl) * lamp * ao * mott;
          const spec = 0.085 * h16 * h4 + 0.02 * h4;
          const sky = 0.04 + 0.075 * smooth(-0.5, 0.7, -2 * Zn * Y);       // a faint room mirrored in the glass
          const rim = 1 - smooth(0.15, 1.9, dist);                          // the dark edge where enamel thins over the iron
          col = alb.map((c, n) => mixv(c * dif + spec + sky, edgeCol[n] * lamp + 0.015, rim * 0.93));
          if (bd >= 0 && bd < 1.3) {                                        // the cut edge of the glaze, pale where the lamp reaches it
            const bl = Math.hypot(bu, bv) || 1; const lit = Math.max(0, -(bu * LAMP[0] + bv * LAMP[1]) / bl); const t = (1 - bd / 1.3) * (0.2 + 0.8 * lit);
            col = col.map((c, n) => mixv(c, 0.5 + 0.4 * alb[n], t * 0.85));
          }
        }
      }
      out[o] = out8(col[0]); out[o + 1] = out8(col[1]); out[o + 2] = out8(col[2]); out[o + 3] = a * 255;
    }
  }
  pen.putImageData(img, 0, 0);
  // small flaws a glaze has: pin bubbles, and a hairline running out of the chipped place
  for (let n = 0; n < 3; n++) {
    const bx = (0.2 + 0.6 * hash(seed + n * 3)) * S.w; const by = (0.36 + 0.5 * hash(seed + n * 3 + 1)) * S.h; const br = (0.45 + 0.5 * hash(seed + n * 3 + 2)) * sc;
    pen.lineWidth = 0.6 * sc; pen.strokeStyle = 'rgba(255,255,255,.26)'; pen.beginPath(); pen.arc(bx * sc, by * sc, br, 0, TAU); pen.stroke();
    pen.fillStyle = 'rgba(0,0,0,.15)'; pen.beginPath(); pen.arc(bx * sc + 0.3 * sc, by * sc + 0.35 * sc, br * 0.6, 0, TAU); pen.fill();
  }
  const run = 9 + 6 * hash(seed + 40); const ang = Math.atan2(S.h / 2 - bite.y, S.w / 2 - bite.x) + (hash(seed + 41) - 0.5) * 0.8;
  const x0 = bite.x * sc; const y0 = bite.y * sc; const dx = Math.cos(ang) * run * sc; const dy = Math.sin(ang) * run * sc;
  pen.lineCap = 'round'; pen.strokeStyle = 'rgba(12,7,5,.5)'; pen.lineWidth = 0.55 * sc; pen.beginPath(); pen.moveTo(x0, y0); pen.lineTo(x0 + dx, y0 + dy); pen.stroke();
  pen.strokeStyle = 'rgba(255,255,255,.2)'; pen.lineWidth = 0.4 * sc; pen.beginPath(); pen.moveTo(x0 + 0.5 * sc, y0 + 0.6 * sc); pen.lineTo(x0 + 0.5 * sc + dx * 0.9, y0 + 0.6 * sc + dy * 0.9); pen.stroke();
}

/** The one sharp window the chip mirrors: found where the dome turns the lamp's window back at the eye. */
function paintGloss(canvas, S) {
  const { pw, rows, nx, ny, nz } = S;
  canvas.width = pw; canvas.height = rows;
  const pen = canvas.getContext('2d'); const img = pen.createImageData(pw, rows); const d = img.data;
  const N = pw * rows; const rx = new Float32Array(N); const ry = new Float32Array(N);
  for (let k = 0; k < N; k++) { rx[k] = 2 * nz[k] * nx[k]; ry[k] = 2 * nz[k] * ny[k]; }
  const WX = -0.27; const WY = -0.36; const HX = 0.15; const HY = 0.11; const BAR = 0.02; const BAR2 = 0.018;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < pw; i++) {
      const k = j * pw + i; const x = rx[k]; const y = ry[k];
      const x1 = i + 1 < pw ? rx[k + 1] : x; const x2 = j + 1 < rows ? rx[k + pw] : x; const y1 = i + 1 < pw ? ry[k + 1] : y; const y2 = j + 1 < rows ? ry[k + pw] : y;
      const edge = Math.max(Math.abs(x1 - x) + Math.abs(x2 - x), Math.abs(y1 - y) + Math.abs(y2 - y), 0.004) * 0.7;
      const dx = Math.abs(x - WX); const dy = Math.abs(y - WY);
      const pane = clamp(0.5 - Math.max(dx - HX, dy - HY) / edge) * (1 - Math.max(clamp(0.5 + (BAR - dx) / edge), clamp(0.5 + (BAR2 - dy) / edge)));
      const glow = clamp(1 - Math.max(dx - HX, dy - HY) / 0.4);
      const a = clamp(0.95 * pane + 0.13 * glow * glow);
      const o = k * 4; d[o] = 255; d[o + 1] = 252; d[o + 2] = 246; d[o + 3] = a * 255;
    }
  }
  pen.putImageData(img, 0, 0);
}

// ---- The shopfront: flat paint, one lamp upper left, so every shadow falls down and to the right ----
const SHADOW = 'rgba(10,12,24,.24)';
const SIGN = { max: 250, cap: 60, minSize: 34 };
let clipCount = 0;

/** Paint of the shop for a mix: the four colours and the quiet tints derived from them. */
function palette(mix) {
  const [w, a, d, t] = mix.slice(0, 4).map((n) => hexRgb(CHIPS.find((c) => c[0] === n)[1]));
  const wallL = toOk(w)[0];
  return {
    wall: w, awn: a, door: d, trim: t,
    wallDk: tone(w, -0.1, 0.95), wallLt: tone(w, 0.055, 0.95), glass: tone(w, (wallL > 0.5 ? wallL * 0.64 : Math.min(0.72, wallL * 1.4 + 0.1)) - wallL, 0.9),
    awnLt: tone(a, 0.05), awnDk: tone(a, -0.075, 0.96), awnDeep: tone(a, -0.15),
    doorDk: tone(d, -0.085, 0.96), doorLt: tone(d, 0.07), trimLt: tone(t, 0.09), trimDk: tone(t, -0.12),
  };
}
const el = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.append(e); return e; };

/** One drawing of the shop. am are the four amounts; the shapes are sized so the painted areas follow them. */
function buildShop(mix, sign) {
  const P = palette(mix); const am = mix[4]; const g = el('g', {});
  const f = rgbHex; const A = 1200;
  const rect = (x, y, w, h, fill, more = {}) => el('rect', { x, y, width: w, height: h, fill: typeof fill === 'string' ? fill : f(fill), ...more }, g);
  const poly = (d, fill, more = {}) => el('path', { d, fill: typeof fill === 'string' ? fill : f(fill), ...more }, g);
  // sizes from the amounts
  const R = 12.5; const N = 12; const scallop = (N * Math.PI * R * R) / 2;
  const band = Math.max(46, (am[1] * A - scallop) / 300); const top = 64; const val = 15; const slope = band - val; const yv = top + band; const low = yv + R;
  const doorW = 94; const doorH = Math.min(172, (am[2] * A) / doorW); const ground = 390; const doorY = ground - doorH; const doorX = 178;
  const letters = sign.w * sign.size * 0.7 * 0.3; const fixed = 300 * 2.2 + 78 + letters + (doorW + 32) * 10;
  const rail = clamp((am[3] * A - fixed) / 300, 2, 10);
  // wall: painted boards, each with a shaded lower edge and a lit upper edge
  rect(0, 0, 300, 400, P.wall);
  for (let y = 15; y < 400; y += 15) { rect(0, y, 300, 1.4, P.wallDk, { opacity: 0.55 }); rect(0, y + 1.4, 300, 1, P.wallLt, { opacity: 0.7 }); }
  // lettering on the wall above the awning
  const ink = contrast(P.trim, P.wall) >= 4.5 ? P.trim : inkFor(P.wall);
  const baseY = 33 + sign.size * 0.35;
  const mk = (x, y, fill, extra = {}) => { const t = el('text', { x, y, 'text-anchor': 'middle', 'font-family': 'Saira, sans-serif', 'font-weight': 800, 'font-size': sign.size.toFixed(2), fill, ...extra }, g); t.style.fontStretch = `${sign.stretch}%`; t.textContent = sign.text; return t; };
  mk(151.8, baseY + 2.2, SHADOW); mk(150, baseY, f(ink));
  // window with the shop's own tins on the shelf
  const winX = 22; const winW = 128; const winT = low + 20; const winB = ground - 46; const winH = winB - winT;
  rect(winX - 7, winT - 7, winW + 14, winH + 14, P.wallLt); rect(winX, winT, winW, winH, P.glass);
  const shelf = winT + winH * 0.6; const shelf2 = winT + winH * 0.24;
  const tins = [[P.door, 17, 21], [P.awn, 17, 19], [P.trim, 15, 17], [P.wall, 17, 22], [P.awn, 16, 18]];
  let tx = winX + 12; tins.forEach(([c, tw, th]) => { rect(tx, winB - 14 - th + (winB - 14 > shelf + 40 ? 0 : 0), tw, th, c); tx += tw + 5; });
  rect(winX, shelf + 14 + (winH * 0.3 > 20 ? winH * 0.0 : 0), winW, 3, P.wallLt, { opacity: 0.85 });
  rect(winX, winB - 14, winW, 3, P.wallLt, { opacity: 0.85 });
  rect(winX, shelf2 + 20, winW, 3, P.wallLt, { opacity: 0.85 });
  [[P.awn, 14, 15], [P.trim, 14, 13], [P.door, 14, 16], [P.wall, 14, 14]].forEach(([c, tw, th], n) => rect(winX + 14 + n * 22, shelf2 + 20 - th, tw, th, c));
  [[P.wall, 15, 17], [P.door, 15, 18]].forEach(([c, tw, th], n) => rect(winX + 92 + n * 20, shelf + 14 - th, tw, th, c));
  poly(`M${winX + 18} ${winT}L${winX + 48} ${winT}L${winX + 4} ${winT + winH}L${winX} ${winT + winH}L${winX} ${winT + winH - 22}Z`, '#fff', { opacity: 0.08 });
  poly(`M${winX + 56} ${winT}L${winX + 66} ${winT}L${winX + 22} ${winT + winH}L${winX + 12} ${winT + winH}Z`, '#fff', { opacity: 0.05 });
  rect(winX, winT, winW, 8, SHADOW); rect(winX, winT, 5, winH, SHADOW);
  rect(winX + winW / 2 - 2, winT, 4, winH, P.wallLt); rect(winX - 7, winB + 7, winW + 14, 6, P.wallLt); rect(winX - 7, winB + 13, winW + 14, 4, SHADOW);
  // stall riser below the window
  rect(winX, winB + 24, winW, ground - winB - 34, P.wallDk, { opacity: 0.35 }); rect(winX, winB + 24, winW, 1.4, P.wallDk); rect(winX, ground - 10, winW, 1.4, P.wallLt);
  // door in its frame
  rect(doorX - 8, doorY - 8, doorW + 16, doorH + 8, P.wallLt); rect(doorX, doorY, doorW, doorH, P.door);
  const ph = (doorH - 36) * 0.44; const pl = doorH - 36 - ph;
  [[doorY + 10, ph], [doorY + 22 + ph, pl]].forEach(([py, pH]) => {
    rect(doorX + 12, py, doorW - 24, pH, P.doorDk, { opacity: 0.4 });
    rect(doorX + 12, py, doorW - 24, 1.6, P.doorDk); rect(doorX + 12, py, 1.6, pH, P.doorDk);
    rect(doorX + 12, py + pH - 1.6, doorW - 24, 1.6, P.doorLt); rect(doorX + doorW - 13.6, py, 1.6, pH, P.doorLt);
  });
  rect(doorX, doorY, 7, doorH, SHADOW); rect(doorX, doorY, doorW, 9, SHADOW);
  el('circle', { cx: doorX + doorW - 15.6, cy: doorY + doorH * 0.55 + 2, r: 5, fill: SHADOW }, g);
  el('circle', { cx: doorX + doorW - 17, cy: doorY + doorH * 0.55, r: 5, fill: f(P.trim) }, g);
  el('circle', { cx: doorX + doorW - 18.4, cy: doorY + doorH * 0.55 - 1.4, r: 2, fill: f(P.trimLt) }, g);
  rect(doorX - 16, ground, doorW + 32, 10, P.trim); rect(doorX - 16, ground, doorW + 32, 2, P.trimLt); rect(doorX + doorW + 16, ground, 300, 10, P.wallDk, { opacity: 0.5 }); rect(0, ground, doorX - 16, 10, P.wallDk, { opacity: 0.5 });
  // the awning throws its shadow first, then the awning itself
  const scal = (x0, y0, dir) => { let s = ''; for (let n = 0; n < N; n++) s += `a${R} ${R} 0 0 ${dir} ${dir ? -2 * R : 2 * R} 0`; return s; };
  poly(`M9 ${top + 12}H309V${yv + 12}${scal(0, 0, 1)}Z`, SHADOW, { transform: `translate(0 ${R * 0})` });
  rect(0, top - rail, 300, rail, P.trim); rect(0, top - rail, 300, 1.2, P.trimLt);
  const cid = `mt-ec-${++clipCount}`; const defs = el('defs', {}, g); const cp = el('clipPath', { id: cid }, defs); el('path', { d: `M0 ${top + slope}H300V${yv}${scal(0, 0, 1)}Z` }, cp);
  rect(0, top, 300, slope, P.awn);
  for (let n = 0; n < N; n++) { if (n % 2) rect(n * 25, top, 25, slope, P.awnLt); rect(n * 25, top + slope, 25, val + R, n % 2 ? P.awn : P.awnDk, { 'clip-path': `url(#${cid})` }); }
  rect(0, top, 300, 3, '#fff', { opacity: 0.12 });
  for (let n = 1; n < N; n++) rect(n * 25 - 0.4, top, 0.8, slope + val, P.awnDk, { opacity: 0.45 });
  rect(0, top + slope, 300, 2.2, P.trim);
  rect(0, top + slope + 2.2, 300, 3, P.awnDeep, { opacity: 0.35 });
  return g;
}

// ---- The part ----
const FORWARD = { pick: [34, 78], mix: [24, 54], kin: [10, 20] };
const ix = Object.fromEntries(CHIPS.map(([n], i) => [n, i]));
const ringDist = (a, b) => Math.hypot((a % 5) - (b % 5), ((a / 5) | 0) - ((b / 5) | 0));
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export function mount(root, options = {}) {
  let o = { chip: 'Teal', mix: 1, swing: 70, ...options };
  const q = (n) => root.querySelector(`.mt-enamel-chart__${n}`);
  const E = { steel: q('steel'), chips: q('chips'), board: q('board'), mixes: q('mixes'), strip: q('strip'), amounts: q('amounts'), why: q('why'), feel: q('feel'), status: q('status'), layers: q('layers'), shop: q('shop'), source: root.querySelector('[data-text="title"]') };
  const off = new AbortController();
  const on = (t, type, fn, more) => t.addEventListener(type, fn, { signal: off.signal, ...more });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); probe.canvas.width = 1; probe.canvas.height = 1;
  const rgbOf = (text, fallback) => { try { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = String(text).trim() || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return fallback; } };

  const table = () => TABLE[CHIPS[pick][0]];
  let pick = Math.max(0, ix[o.chip] ?? ix.Teal); let mixNo = clamp(Math.round(o.mix) - 1, 0, 2);
  let chips = []; let shape = null; let sc = 1; let steelKey = ''; let seen = true; let frame = 0; let last = 0; let layerList = [];
  let sign = { text: '', size: 40, stretch: 100, w: 200 }; let steelRgb = [20, 24, 28]; let queue = []; let paintFrame = 0; let rawText = '';
  let shown = [0, 0, 0, 0]; let aim = [0, 0, 0, 0]; let numEls = [];
  const uid = (root.querySelector('svg title')?.id || '').replace(/-shoplabel$/, '') || 'enamel-chart';

  // ---- chips ------------------------------------------------------------------------------------------------
  function makeChips() {
    const bite = (i) => {
      const side = (i * 7 + 3) % 4; const t = 0.2 + 0.6 * hash(i * 5 + 1); const w = 96; const h = 120; const inset = 2.6 + hash(i + 70) * 1.2; const r = 3.4 + hash(i + 80) * 2.2;
      const x = side === 0 ? t * w : side === 1 ? w - inset : side === 2 ? t * w : inset; const y = side === 0 ? inset : side === 1 ? 0.3 * h + t * 0.6 * h : side === 2 ? h - inset : 0.3 * h + t * 0.6 * h;
      return { fx: x / w, fy: y / h, r, rel: [[0, 0, 1], [(hash(i + 90) - 0.5) * 6, (hash(i + 91) - 0.5) * 6, 0.62], [(hash(i + 92) - 0.5) * 8, (hash(i + 93) - 0.5) * 8, 0.5]] };
    };
    chips = CHIPS.map(([name, hex], i) => {
      const rgb = hexRgb(hex); const ink = inkFor(rgb);
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'mt-enamel-chart__chip'; btn.setAttribute('role', 'radio'); btn.setAttribute('aria-checked', 'false'); btn.setAttribute('aria-label', name); btn.dataset.i = i; btn.dataset.name = name; btn.tabIndex = -1;
      btn.style.setProperty('--ink-chip', rgbHex(ink));
      const mk = (tag, cls, parent) => { const e = document.createElement(tag); e.className = `mt-enamel-chart__${cls}`; parent.append(e); return e; };
      const far = mk('i', 'shadow mt-enamel-chart__shadow--far', btn); const near = mk('i', 'shadow mt-enamel-chart__shadow--near', btn);
      const hang = mk('span', 'hang', btn); const face = mk('canvas', 'enamel', hang); face.setAttribute('aria-hidden', 'true');
      const gloss = mk('span', 'gloss', hang); const glossFace = mk('canvas', 'glossface', gloss); glossFace.setAttribute('aria-hidden', 'true');
      const lit = mk('i', 'lit', hang); const dim = mk('i', 'dim', hang);   // light and shade lie under the words, so a sunk chip keeps readable names
      const print = mk('span', 'print', hang); print.setAttribute('aria-hidden', 'true'); const amt = mk('b', 'amt', print); const role = mk('i', 'role', print); const label = mk('span', 'tag', print); label.textContent = name;
      mk('i', 'hole', hang);
      const c = { i, name, rgb, ink, btn, hang, print, face, gloss, glossFace, lit, dim, near, far, amt, role, bite: bite(i), seed: i * 131 + 17,
        p: 0, pv: 0, r: 0, rv: 0, z: 0, zv: 0, dimV: 0, T: { p: 0, z: 0, dim: 0 }, wait: 0, next: null, rest: (hash(i * 3 + 2) - 0.5) * 1.1, hover: 0, ready: false, shadowKey: '' };
      on(btn, 'click', () => choose(i, true));
      on(btn, 'pointerenter', () => { c.hover = 1; run(); }); on(btn, 'pointerleave', () => { c.hover = 0; run(); });
      return c;
    });
    E.chips.replaceChildren(...chips.map((c) => c.btn));
    chips[pick].btn.tabIndex = 0;
  }

  // ---- layout: sizes the canvases, paints the board and every chip ------------------------------------------------
  function colours() {
    root.style.removeProperty('--ink');
    const s = getComputedStyle(root);
    steelRgb = rgbOf(s.getPropertyValue('--ground'), steelRgb);
    const inkCss = rgbOf(s.getPropertyValue('--ink'), [232, 228, 218]);
    const safe = contrast(inkCss, steelRgb) >= 4.5 ? null : inkFor(steelRgb);
    if (safe) root.style.setProperty('--ink', rgbHex(safe));
  }
  function layout() {
    const cw = root.clientWidth; const chh = root.clientHeight; if (cw < 40 || chh < 40) return;
    sc = Math.min(devicePixelRatio || 1, 2);
    const key = `${cw}x${chh}@${sc}:${steelRgb.join()}`;
    if (key !== steelKey) { steelKey = key; paintSteel(E.steel, cw, chh, sc, steelRgb); }
    const b = chips[0].btn; const w = b.offsetWidth; const h = b.offsetHeight; if (w < 20 || h < 20) return;
    if (!shape || shape.w !== w || shape.h !== h || shape.sc !== sc) {
      shape = buildShape(w, h, sc);
      chips.forEach((c) => { c.ready = false; c.btn.dataset.ready = c.btn.dataset.ready === 'yes' ? 'yes' : 'no'; });
      queue = chips.slice(); schedulePaint();
    }
  }
  function schedulePaint() { if (!paintFrame && queue.length) paintFrame = requestAnimationFrame(paintSome); }
  function paintSome() {
    paintFrame = 0; if (!shape) return;
    if (!shape.glossDone) { const g = document.createElement('canvas'); paintGloss(g, shape); shape.glossMaster = g; shape.glossDone = true; }
    const t0 = performance.now(); const rootBox = root.getBoundingClientRect();
    while (queue.length && performance.now() - t0 < 14) {
      const c = queue.shift(); const bb = c.btn.getBoundingClientRect();
      const lamp = 0.78 + 0.42 * pool(bb.x - rootBox.x + bb.width / 2, bb.y - rootBox.y + bb.height / 2, rootBox.width, rootBox.height);
      const bx = c.bite.fx * shape.w; const by = c.bite.fy * shape.h;
      const parts = c.bite.rel.map(([dx, dy, k]) => [bx + dx, by + dy, c.bite.r * k]);
      paintChip(c.face, shape, c.rgb, { x: bx, y: by, reach: c.bite.r + 14, parts }, c.seed, lamp);
      c.glossFace.width = shape.pw; c.glossFace.height = shape.rows; c.glossFace.getContext('2d').drawImage(shape.glossMaster, 0, 0);
      const padCss = shape.pad / shape.sc; c.gloss.style.setProperty('--pad', `${padCss}px`);
      c.ready = true; c.btn.dataset.ready = 'yes';
    }
    schedulePaint();
  }

  // ---- movement: every chip hangs on its hook as a damped pendulum -----------------------------------------------
  const rolePose = (role) => {
    const sw = o.swing / 100;
    if (role === 'far') return { p: 0, z: -18, dim: 0.52 };
    const [p, z] = FORWARD[role]; return { p: p * sw, z: z * sw, dim: role === 'kin' ? 0.1 : 0 };
  };
  function setRoles(start = true) {
    const mix = MIXES[table()[mixNo]]; const names = mix.slice(0, 4); const members = new Set(names.map((n) => ix[n]));
    const all = new Set(table().flatMap((id) => MIXES[id].slice(0, 4).map((n) => ix[n])));
    chips.forEach((c) => {
      const role = c.i === pick ? 'pick' : members.has(c.i) ? 'mix' : all.has(c.i) ? 'kin' : 'far';
      const slot = names.indexOf(c.name);
      c.slot = slot; c.roleKey = role; c.btn.dataset.role = role;
      c.amt.textContent = slot >= 0 ? String(mix[4][slot]) : ''; c.role.textContent = slot >= 0 ? ROLES[slot] : '';
      c.btn.style.zIndex = role === 'pick' ? 4 : role === 'mix' ? 3 : role === 'kin' ? 2 : 1;
      const next = rolePose(role);
      if (!start) { c.next = null; Object.assign(c.T, next); return; }
      c.wait = calm.matches ? 0 : ringDist(pick, c.i) * 0.05; c.next = next;
      if (role === 'pick' || role === 'mix') c.kick = (hash(c.i * 11 + pick * 7) < 0.5 ? -1 : 1) * (28 + 20 * hash(c.i + pick));
    });
  }
  function step(c, dt) {
    if (c.next) { c.wait -= dt; if (c.wait <= 0) { const prev = c.T.p; Object.assign(c.T, c.next); c.next = null; if (c.kick && c.T.p > prev + 3) c.rv += c.kick; c.kick = 0; } }
    const tp = c.T.p + (c.hover ? 5 * (o.swing / 100 + 0.35) : 0);
    const w = 11.5 + 1.6 * hash(c.i + 4); const zt = 2 * 0.42 * w; const sub = 3; const h = dt / sub;
    for (let n = 0; n < sub; n++) {
      c.pv += (-(w * w) * (c.p - tp) - zt * c.pv) * h; c.p += c.pv * h;
      c.zv += (-(150) * (c.z - c.T.z) - 2 * 0.8 * 12 * c.zv) * h; c.z += c.zv * h;
      c.rv += (-(8.5 * 8.5) * c.r - 2 * 0.13 * 8.5 * c.rv) * h; c.r += c.rv * h;
    }
    c.dimV += (c.T.dim - c.dimV) * (1 - Math.exp(-dt * 9));
  }
  const settled = (c) => !c.next && Math.abs(c.p - (c.T.p + (c.hover ? 5 * (o.swing / 100 + 0.35) : 0))) < 0.03 && Math.abs(c.pv) < 0.05 && Math.abs(c.r) < 0.03 && Math.abs(c.rv) < 0.05 && Math.abs(c.z - c.T.z) < 0.05 && Math.abs(c.zv) < 0.1 && Math.abs(c.dimV - c.T.dim) < 0.002;
  function draw(c) {
    const p = c.p; const lift = clamp((c.z + p * 1.1) / 60, -0.4, 1.3); const sa = Math.sin(clamp(p, -5, 60) * (Math.PI / 180));
    c.hang.style.transform = `translateZ(${c.z.toFixed(2)}px) rotateX(${p.toFixed(3)}deg) rotateZ(${(c.r + c.rest).toFixed(3)}deg)`;
    const slide = shape ? clamp(sa * shape.slideK, 0, shape.pad / shape.sc) : 0;
    c.gloss.style.setProperty('--slide', `${(-slide).toFixed(2)}px`);   // the window's reflection leaves over the top edge as the tag swings, never down over its words
    c.lit.style.opacity = (clamp(sa / 0.45, 0, 1) * 0.55).toFixed(3);
    c.dim.style.opacity = c.dimV.toFixed(3);
    const dv = Math.round(c.dimV * 40) / 40; const carries = c.roleKey === 'pick' || c.roleKey === 'mix'; const ikey = `${dv}${carries ? 'l' : ''}`;
    if (ikey !== c.inkKey) { c.inkKey = ikey; c.print.style.setProperty('--ink-chip', rgbHex(wordsInk(c.rgb, dv, carries))); }
    const k = Math.max(lift, 0);
    c.near.style.transform = `translate(${(1.2 + k * 5).toFixed(2)}px, ${(2 + k * 8).toFixed(2)}px)`; c.near.style.opacity = clamp(0.85 - k * 0.5 + (lift < 0 ? -lift * 0.3 : 0), 0.2, 1).toFixed(3);
    c.far.style.transform = `translate(${(3 + k * 11).toFixed(2)}px, ${(5 + k * 20).toFixed(2)}px) scale(${(1 + k * 0.04).toFixed(3)})`; c.far.style.opacity = clamp(0.3 + k * 0.22 - (lift < 0 ? -lift * 0.5 : 0), 0.05, 0.55).toFixed(3);
  }

  // ---- the shop: a new coat is rolled on from the upper left ------------------------------------------------------
  function fitSign(text) {
    const m = E.measure; m.textContent = text || ' ';
    for (const st of [125, 112, 100, 90, 80, 70, 60, 50]) {
      m.style.fontStretch = `${st}%`; let w = 0; try { w = m.getComputedTextLength() || 0; } catch { w = 0; }
      if (!w) w = (text.length || 1) * 62;
      const size = Math.min(SIGN.cap, (SIGN.max / w) * 100);
      if (size >= SIGN.minSize || st === 50) { const s = Math.max(9, size); return { text, stretch: st, size: s, w: (w * s) / 100 / s * (s / 1) / 1 * 1 }; }
    }
    return { text, stretch: 50, size: 12, w: 100 };
  }
  const mixNow = () => MIXES[table()[mixNo]];
  function paintShop(immediate) {
    const g = buildShop(mixNow(), sign);
    const now = performance.now();
    if (immediate || calm.matches || !layerList.length || !seen) { layerList.forEach((l) => { l.g.remove(); l.clip?.remove(); l.edge?.remove(); }); layerList = [{ g, done: true }]; E.layers.append(g); return; }
    const id = `${uid}-wipe${++clipCount}`; const defs = E.shop.querySelector('defs'); const cp = el('clipPath', { id }, defs); const path = el('path', { d: '' }, cp);
    g.setAttribute('clip-path', `url(#${id})`); E.layers.append(g);
    const edge = el('path', { d: '', fill: 'none', stroke: '#fff', 'stroke-width': 2.2, 'stroke-linecap': 'round', opacity: 0 }, E.layers);
    layerList.push({ g, clip: cp, path, edge, t0: now + 130, dur: 760, done: false });
    run();
  }
  const sweepD = (c) => { const k = 0.3; return `M-20 -20H320V${(c - k * 320).toFixed(1)}L-20 ${(c + k * 20).toFixed(1)}Z`; };
  function stepShop(now) {
    let busy = false;
    for (let n = layerList.length - 1; n >= 0; n--) {
      const l = layerList[n]; if (l.done) continue; busy = true;
      const t = clamp((now - l.t0) / l.dur); const e = ease(t); const c = -30 + e * 560;
      l.path.setAttribute('d', sweepD(c)); const ex = sweepD(c).match(/V([\d.-]+)L-20 ([\d.-]+)/); l.edge.setAttribute('d', `M-5 ${(c + 1.5).toFixed(1)}L305 ${(c - 93).toFixed(1)}`);
      l.edge.setAttribute('opacity', (0.5 * Math.sin(Math.PI * t) ** 0.7).toFixed(3));
      if (t >= 1) { layerList.slice(0, n).forEach((x) => { x.g.remove(); x.clip?.remove(); x.edge?.remove(); }); layerList = layerList.slice(n); l.g.removeAttribute('clip-path'); l.clip.remove(); l.edge.remove(); l.done = true; }
    }
    return busy;
  }

  // ---- numbers, tabs and words --------------------------------------------------------------------------------
  const sizeOf = (a) => 10 + 46 * (a / 100) ** 0.6;
  function showReadout(first) {
    const mix = mixNow(); const am = mix[4]; const names = mix.slice(0, 4);
    E.why.textContent = mix[5]; E.feel.textContent = `Feels ${mix[6]}. Suits ${mix[7]}.`;
    E.strip.replaceChildren(...am.map((a, n) => { const s = document.createElement('i'); s.style.flexGrow = a; s.style.setProperty('--c', rgbHex(hexRgb(CHIPS[ix[names[n]]][1]))); s.dataset.picked = names[n] === CHIPS[pick][0] ? 'yes' : 'no'; return s; }));
    E.amounts.replaceChildren(...am.map((a, n) => {
      const li = document.createElement('li'); li.dataset.picked = names[n] === CHIPS[pick][0] ? 'yes' : 'no';
      const num = document.createElement('b'); num.textContent = String(first || calm.matches ? a : Math.round(shown[n])); num.style.fontSize = `${sizeOf(first ? a : shown[n]).toFixed(1)}px`;
      const role = document.createElement('span'); role.textContent = ROLES[n]; const chip = document.createElement('i'); chip.textContent = names[n]; chip.style.setProperty('--c', CHIPS[ix[names[n]]][1]);
      li.append(num, role, chip); return li;
    }));
    numEls = [...E.amounts.querySelectorAll('b')]; aim = am.slice(); if (first || calm.matches) shown = am.slice();
    [...E.mixes.children].forEach((b, n) => { b.setAttribute('aria-pressed', String(n === mixNo)); b.dataset.on = n === mixNo ? 'yes' : 'no'; });
    const checked = names.map((n, k) => `${ROLES[k].toLowerCase()} ${n} ${am[k]}`).join(', ');
    E.status.textContent = `${CHIPS[pick][0]}, mix ${mixNo + 1} of 3. ${checked}. ${mix[5]} Feels ${mix[6]}. Suits ${mix[7]}.`;
    root.setAttribute('aria-label', 'What goes with what');
  }
  function buildTabs() {
    E.mixes.replaceChildren(...[0, 1, 2].map((n) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-enamel-chart__mix'; b.setAttribute('aria-label', `Mix ${n + 1}`); b.setAttribute('aria-pressed', 'false');
      const num = document.createElement('b'); num.textContent = String(n + 1); const mini = document.createElement('span'); mini.className = 'mt-enamel-chart__mini';
      b.append(num, mini); on(b, 'click', () => { mixNo = n; apply(true); }); return b;
    }));
  }
  function tabsFor() {
    [...E.mixes.children].forEach((b, n) => {
      const mix = MIXES[table()[n]]; const mini = b.querySelector('.mt-enamel-chart__mini');
      mini.replaceChildren(...mix[4].map((a, k) => { const s = document.createElement('i'); s.style.flexGrow = a; s.style.setProperty('--c', CHIPS[ix[mix[k]]][1]); return s; }));
    });
  }

  // ---- state --------------------------------------------------------------------------------------------------
  function apply(user = false) {
    tabsFor(); setRoles(true); showReadout(false);
    chips.forEach((c) => { const on1 = c.i === pick; c.btn.setAttribute('aria-checked', String(on1)); c.btn.tabIndex = on1 ? 0 : -1; });
    paintShop(false); run();
  }
  function choose(i, user = false) { pick = clamp(i, 0, CHIPS.length - 1); apply(user); }
  function key(e) {
    const to = { ArrowRight: pick + 1, ArrowDown: pick + 5, ArrowLeft: pick - 1, ArrowUp: pick - 5, Home: 0, End: 19 }[e.key];
    if (to === undefined || to < 0 || to > 19) { if (to !== undefined) e.preventDefault(); return; }
    e.preventDefault(); choose(to, true); chips[pick].btn.focus();
  }
  function keyMix(e) {
    const to = { ArrowRight: mixNo + 1, ArrowDown: mixNo + 1, ArrowLeft: mixNo - 1, ArrowUp: mixNo - 1, Home: 0, End: 2 }[e.key];
    if (to === undefined) return; e.preventDefault(); mixNo = clamp(to, 0, 2); apply(true); E.mixes.children[mixNo].focus();
  }

  // ---- the loop: runs only while something moves ------------------------------------------------------------------
  function tick(now) {
    const dt = Math.min(0.034, Math.max(0, now - last) / 1000 || 0.016); last = now; let busy = false;
    for (const c of chips) { if (!c.ready && !c.next && settled(c)) continue; if (settled(c) && !c.next) { if (c.p !== c.T.p + (c.hover ? 5 * (o.swing / 100 + 0.35) : 0)) { c.p = c.T.p; c.pv = 0; c.r = 0; c.rv = 0; c.z = c.T.z; c.zv = 0; c.dimV = c.T.dim; draw(c); } continue; } step(c, dt); draw(c); busy = true; }
    if (stepShop(now)) busy = true;
    let moving = false; shown = shown.map((v, n) => { const nv = v + (aim[n] - v) * (1 - Math.exp(-dt * 12)); if (Math.abs(aim[n] - nv) > 0.4) moving = true; return Math.abs(aim[n] - nv) <= 0.4 ? aim[n] : nv; });
    numEls.forEach((b, n) => { b.textContent = String(Math.round(shown[n])); b.style.fontSize = `${sizeOf(shown[n]).toFixed(1)}px`; });
    frame = busy || moving ? requestAnimationFrame(tick) : 0;
  }
  function run() {
    if (calm.matches || !seen) { chips.forEach((c) => { if (c.next) { Object.assign(c.T, c.next); c.next = null; } c.p = c.T.p + (c.hover ? 5 * (o.swing / 100 + 0.35) : 0); c.pv = 0; c.r = 0; c.rv = 0; c.z = c.T.z; c.zv = 0; c.dimV = c.T.dim; draw(c); }); layerList.forEach((l) => { if (!l.done) { l.t0 = -1e9; } }); stepShop(performance.now()); shown = aim.slice(); numEls.forEach((b, n) => { b.textContent = String(aim[n]); b.style.fontSize = `${sizeOf(aim[n]).toFixed(1)}px`; }); return; }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }

  // ---- start ---------------------------------------------------------------------------------------------------
  E.measure = el('text', { 'font-family': 'Saira, sans-serif', 'font-weight': 800, 'font-size': 100, visibility: 'hidden', x: 0, y: -400 }, E.shop);
  makeChips(); buildTabs(); colours();
  on(E.chips, 'keydown', key); on(E.mixes, 'keydown', keyMix);
  const readSign = () => { const t = (E.source?.textContent || '').trim().slice(0, 60); if (t !== rawText || !sign.text) { rawText = t; sign = fitSign(t || ' '); return true; } return false; };
  readSign(); layout(); tabsFor(); setRoles(false); showReadout(true);
  chips.forEach((c) => { c.btn.setAttribute('aria-checked', String(c.i === pick)); c.btn.tabIndex = c.i === pick ? 0 : -1; draw(c); });
  paintShop(true);
  const size = new ResizeObserver(() => { layout(); }); size.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { layout(); run(); } }); sight.observe(root);
  if (document.fonts) { document.fonts.ready.then(() => { if (!off.signal.aborted && readSign()) { paintShop(true); } }); on(document.fonts, 'loadingdone', () => { if (readSign()) paintShop(true); }); }
  // the first coat: the board settles once it is on screen
  const opening = () => { setRoles(true); chips.forEach((c) => { c.wait += 0.25; }); run(); };
  requestAnimationFrame(() => { if (!off.signal.aborted) opening(); });

  return {
    update(next = {}) {
      const before = `${o.chip}|${o.mix}|${o.swing}`; o = { ...o, ...next };
      colours(); layout();
      const textChanged = readSign();
      if (`${o.chip}|${o.mix}|${o.swing}` !== before) { pick = Math.max(0, ix[o.chip] ?? pick); mixNo = clamp(Math.round(o.mix) - 1, 0, 2); apply(); }
      else if (textChanged) paintShop(true);
    },
    replay() { opening(); paintShop(false); },
    destroy() {
      off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(paintFrame);
      E.chips.replaceChildren(); E.mixes.replaceChildren(); E.strip.replaceChildren(); E.amounts.replaceChildren(); E.layers.replaceChildren();
      E.shop.querySelectorAll('clipPath, text[visibility]').forEach((n) => n.remove());
      E.why.textContent = ''; E.feel.textContent = ''; E.status.textContent = ''; E.steel.width = 0; E.steel.height = 0; root.style.removeProperty('--ink'); root.removeAttribute('aria-label');
      shape = null; chips = []; layerList = [];
    },
  };
}
