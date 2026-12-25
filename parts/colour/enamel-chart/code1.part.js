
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
