const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (c, a = 1) => (a === 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`);
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lumOf = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const contrast = (a, b) => { const x = lumOf(a); const y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const cvs = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

// The camera: a little above the page. Everything on the page is drawn as the camera would see it, then stretched so that an upright piece keeps its
// own size: a piece lying flat is KY times as tall on screen as it is when it stands.
const CAM = 30 * RAD; const KY = Math.tan(CAM); const COSC = Math.cos(CAM); const SINC = Math.sin(CAM);
const SIDE = 0.42; const BACK = 0.24;    // the lamp is at the front left: per unit of height a shadow reaches this far to the right and this far back (letters throw longer ones)
const EDGE = 2.5;                       // thickness of the card, in px
const UP = 13.5;                        // swing up: spring stiffness (rad/s)
const DOWN = 24;                        // fold down
const LIGHT = [240, 236, 224]; const DARK = [27, 24, 20];
const FACE = '"Big Shoulders", sans-serif';

let fibre = null;
/** Paper fibre, made once: fine grain and short hairs, laid to repeat without a seam. Drawn at real pixels. */
function fibreTile() {
  if (fibre) return fibre;
  const n = 512; const c = cvs(n, n); const g = c.getContext('2d'); const r = seeded(5);
  const img = g.createImageData(n, n);
  for (let i = 0; i < n * n; i++) { const d = r() - 0.5; const v = d < 0 ? 0 : 255; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = Math.abs(d) * 18; }
  g.putImageData(img, 0, 0); g.lineCap = 'round';
  for (let k = 0; k < 2400; k++) {
    const x = r() * n; const y = r() * n; const a = r() * TAU; const len = 4 + r() * 9; const bend = (r() - 0.5) * 4; const light = r() < 0.5;
    g.strokeStyle = light ? `rgba(255,255,255,${0.03 + r() * 0.05})` : `rgba(0,0,0,${0.025 + r() * 0.045})`; g.lineWidth = 0.5 + r() * 0.5;
    const edge = x < 24 || y < 24 || x > n - 24 || y > n - 24;
    for (const ox of edge ? [-n, 0, n] : [0]) for (const oy of edge ? [-n, 0, n] : [0]) {
      g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a) * len * 0.5 - Math.sin(a) * bend, y + oy + Math.sin(a) * len * 0.5 + Math.cos(a) * bend, x + ox + Math.cos(a) * len, y + oy + Math.sin(a) * len); g.stroke();
    }
  }
  fibre = c; return c;
}

function roundPath(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

// ------------------------------------------------------------------ the cut picture: a lighthouse in five sheets
// Designed 440 wide in "world" units that run down from the top of the sky sheet; sheet i stands on the line FOOT(i), the next one GAP nearer.
// A draw function paints the shape of its sheet (black = card) and may carve holes with destination-out; mk(name) is a second drawing for a region that gets its own colour.
const DW = 440; const GAP = 15; const LAMP = [244, 184, 32];
const FOOT = (i) => 300 + GAP * i;
const WORLD = FOOT(4);
const arch = (g, x0, x1, top, bottom, r) => { g.beginPath(); g.moveTo(x0, bottom); g.lineTo(x0, top + r); g.arcTo(x0, top, x0 + r, top, r); g.lineTo(x1 - r, top); g.arcTo(x1, top, x1, top + r, r); g.lineTo(x1, bottom); g.closePath(); };
const poly = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
const star = (g, x, y, r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2; const q = i % 2 ? r * 0.3 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); };

// four rows of waves, the far ones small: [crest line, height, length, phase]
const SEAS = { far: [205, 5, 32, 0], back: [244, 7, 44, 0.9], mid: [283, 10, 60, 0.3], near: [326, 14, 80, 1.7] };
const crest = (x, [c, a, l, ph]) => c - a * (1 - Math.pow(Math.abs(Math.sin(Math.PI * x / l + ph)), 0.65));
function seaBand(g, row, bottom) { g.beginPath(); g.moveTo(0, bottom); for (let x = 0; x <= DW; x += 1.5) g.lineTo(x, crest(x, row)); g.lineTo(DW, crest(DW, row)); g.lineTo(DW, bottom); g.closePath(); }
/** Fine cuts that follow the crest of a row, in short pieces with bridges of at least 3.4 units between them. */
function seaCuts(g, row, offsets, skip = [0, 0], lw = 2.4) {
  const l = row[2]; const seg = l * 0.56; g.save(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#000';
  offsets.forEach((off, j) => {
    for (let x0 = 14 + (j % 2) * l * 0.5; x0 + seg < DW - 14; x0 += l) { if (x0 + seg > skip[0] && x0 < skip[1]) continue; g.beginPath(); for (let x = x0; x <= x0 + seg; x += 1.5) g.lineTo(x, crest(x, row) + off); g.stroke(); }
  });
  g.restore();
}
function gull(g, x, y, w) { // wings up, a small body, hung from above
  g.beginPath(); g.moveTo(x - w / 2, y + 0.07 * w); g.quadraticCurveTo(x - 0.3 * w, y - 0.34 * w, x, y - 0.02 * w); g.quadraticCurveTo(x + 0.3 * w, y - 0.34 * w, x + w / 2, y + 0.07 * w);
  g.quadraticCurveTo(x + 0.27 * w, y - 0.12 * w, x, y + 0.15 * w); g.quadraticCurveTo(x - 0.27 * w, y - 0.12 * w, x - w / 2, y + 0.07 * w); g.closePath(); g.fill();
  g.beginPath(); g.ellipse(x, y + 0.03 * w, 0.075 * w, 0.06 * w, 0, 0, TAU); g.fill();
}

function cutSky(g) { // night sky: the beam of the lamp, a moon and a few stars are cut right through
  g.fillStyle = '#000'; arch(g, 0, DW, 0, 300, 56); g.fill(); g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.moveTo(150, 71); g.lineTo(398, 30); g.quadraticCurveTo(409, 74, 398, 118); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(150, 71); g.lineTo(38, 54); g.quadraticCurveTo(32, 76, 38, 98); g.closePath(); g.fill();
  g.save(); g.beginPath(); g.arc(96, 42, 19, 0, TAU); g.clip(); g.beginPath(); g.rect(0, 0, DW, 300); g.moveTo(120, 36); g.arc(104, 36, 16, 0, TAU); g.fill('evenodd'); g.restore();
  for (const [x, y, r] of [[186, 34, 9], [60, 150, 7], [112, 172, 6], [268, 160, 7], [338, 186, 6]]) { star(g, x, y, r); g.fill(); }
}
function cutFrame(g) { // an arch of card with three gulls hung from it by thin strips
  g.fillStyle = '#000'; arch(g, 0, DW, 0, 315, 56); g.fill(); g.globalCompositeOperation = 'destination-out'; arch(g, 13, DW - 13, 13, 340, 43); g.fill();
  const path = []; for (let y = 290; y > 56; y -= 14) path.push([6.5, y]); // a row of small round holes along the middle of the rim
  for (let a = Math.PI; a < Math.PI * 1.5; a += 14 / 49.5) path.push([56 + Math.cos(a) * 49.5, 56 + Math.sin(a) * 49.5]);
  for (let x = 56; x < DW - 56; x += 14) path.push([x, 6.5]);
  for (let a = Math.PI * 1.5; a < Math.PI * 2; a += 14 / 49.5) path.push([DW - 56 + Math.cos(a) * 49.5, 56 + Math.sin(a) * 49.5]);
  for (let y = 56; y < 290; y += 14) path.push([DW - 6.5, y]);
  for (const [x, y] of path) { g.beginPath(); g.arc(x, y, 2.3, 0, TAU); g.fill(); }
  g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000';
  for (const [x, y, w] of [[236, 74, 50], [318, 50, 40], [372, 88, 34]]) { g.fillRect(x - 1.6, 9, 3.2, y - 9); gull(g, x, y, w); }
}
function cutTower(g, mk) { // the lighthouse on its rock, standing in the farthest row of waves
  const body = mk('light'); const lamp = mk('lamp');
  g.fillStyle = '#000'; seaBand(g, SEAS.far, 330); g.fill();
  poly(g, [[34, 216], [58, 205], [84, 199], [104, 189], [126, 179], [174, 179], [194, 191], [214, 199], [240, 207], [264, 216], [264, 332], [34, 332]]); g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = '#000'; g.fill(); g.stroke();
  const tower = [[128, 183], [172, 183], [162, 98], [138, 98]]; poly(g, tower); g.fill(); poly(body, tower); body.fillStyle = '#000'; body.fill();
  g.fillRect(130, 90, 40, 8); g.fillRect(130, 80, 40, 3.5); g.fillRect(131, 80, 38, 10); // gallery floor and rail
  g.beginPath(); g.moveTo(137, 62); g.lineTo(150, 46); g.lineTo(163, 62); g.closePath(); g.fill(); g.fillRect(136, 60, 28, 3); g.beginPath(); g.arc(150, 43.4, 2.6, 0, TAU); g.fill(); g.fillRect(148.8, 41, 2.4, 3);
  g.fillRect(141, 62, 18, 18); lamp.fillStyle = '#000'; lamp.fillRect(141, 62, 18, 18);
  for (const [c, x, y, w, h] of [[g, 134, 83.5, 3.4, 4], [g, 140.4, 83.5, 3.4, 4], [g, 146.8, 83.5, 3.4, 4], [g, 153.2, 83.5, 3.4, 4], [g, 159.6, 83.5, 3.4, 4], [lamp, 146, 62, 2.4, 18], [lamp, 151.6, 62, 2.4, 18]]) { c.save(); c.globalCompositeOperation = 'destination-out'; c.fillRect(x, y, w, h); c.restore(); }
  for (const [y0, y1] of [[160, 148], [134, 122]]) { body.save(); body.globalCompositeOperation = 'destination-out'; poly(body, [[110, y0 + 6], [190, y0 - 6], [190, y1 - 6], [110, y1 + 6]]); body.fill(); body.restore(); } // dark stripes
  body.save(); body.globalCompositeOperation = 'destination-out'; body.beginPath(); body.moveTo(144, 183); body.lineTo(144, 174); body.arc(150, 174, 6, Math.PI, 0); body.lineTo(156, 183); body.fill(); // door
  windowPath(body, 148.2, 104, 3.6, 8); body.fill(); body.restore(); // a window
  seaCuts(g, SEAS.far, [8], [20, 276]);
}
function windowPath(g, x, y, w, h) { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.closePath(); }
function cutShip(g, mk) { // a small ship in the second row of waves
  const hull = mk('dark'); g.fillStyle = '#000'; seaBand(g, SEAS.back, 345); g.fill();
  g.fillRect(298.4, 176, 3.2, 54); poly(g, [[299, 176], [313, 180], [299, 185]]); g.fill();
  g.beginPath(); g.moveTo(304, 181); g.quadraticCurveTo(326, 198, 338, 229); g.lineTo(304, 229); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(296, 187); g.quadraticCurveTo(279, 203, 268, 229); g.lineTo(296, 229); g.closePath(); g.fill();
  poly(g, [[260, 227], [342, 227], [329, 249], [274, 249]]); g.fill(); poly(hull, [[260, 227], [342, 227], [329, 249], [274, 249]]); hull.fillStyle = '#000'; hull.fill();
  hull.save(); hull.globalCompositeOperation = 'destination-out'; seaBand(hull, SEAS.back, 345); hull.fill(); hull.restore();
  g.save(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 2.2; g.lineCap = 'round'; g.beginPath(); g.moveTo(307, 197); g.quadraticCurveTo(319, 208, 324, 220); g.moveTo(291, 203); g.quadraticCurveTo(283, 211, 279, 221); g.stroke(); g.restore();
  seaCuts(g, SEAS.back, [9, 18], [252, 352]);
}
function cutSea(g, mk) { // the two nearest rows: blue, then black in front
  const front = mk('dark'); g.fillStyle = '#000'; seaBand(g, SEAS.mid, 360); g.fill(); front.fillStyle = '#000'; seaBand(front, SEAS.near, 360); front.fill();
  seaCuts(g, SEAS.mid, [9, 18]); seaCuts(g, SEAS.near, [10, 21]);
}
const SHEETS = [ // back to front
  { name: 'sky', h: 300, draw: cutSky, face: 'sky' }, { name: 'frame', h: 315, draw: cutFrame, face: 'light' }, { name: 'tower', h: 292, draw: cutTower, face: 'dark' },
  { name: 'ship', h: 175, draw: cutShip, face: 'light' }, { name: 'sea', h: 95, draw: cutSea, face: 'sky' },
];

// ------------------------------------------------------------------ paper
/** Turns a flat shape (any colour, only its edge counts) into a piece of card: a lighter cut edge on top, fibre, a fold line at the foot.
 *  tints: [[mask, colour]] regions of other colours. bevel: px of cut edge, light at the upper left and dark at the lower right. depth 0..1: how far back the sheet stands (darker at its foot). */
function paper(sil, face, d, { tints = [], bevel = 0, depth = 0 } = {}) {
  const T = Math.max(1, Math.round(EDGE * d)); const w = sil.width; const h = sil.height;
  const out = cvs(w, h + T); const g = out.getContext('2d');
  const lite = (c) => mix(c, [255, 255, 255], lumOf(c) > 0.5 ? 0.92 : lumOf(c) > 0.1 ? 0.55 : 0.34);
  const cut = (mask, col) => { const t = cvs(w, h); const tg = t.getContext('2d'); tg.drawImage(mask, 0, 0); if (mask !== sil) { tg.globalCompositeOperation = 'destination-in'; tg.drawImage(sil, 0, 0); } tg.globalCompositeOperation = 'source-in'; tg.fillStyle = css(col); tg.fillRect(0, 0, w, h); return t; };
  const regions = [[sil, face], ...tints];
  for (let k = T; k >= 1; k--) for (const [m, c] of regions) g.drawImage(cut(m, mix(c, lite(c), 0.5 + 0.5 * (k / T))), 0, T - k);
  for (const [m, c] of regions) g.drawImage(cut(m, c), 0, T);
  g.globalCompositeOperation = 'source-atop';
  if (bevel) { // the thickness of the card seen from the front: the lit edge at the upper left, the shaded edge at the lower right
    const e = Math.max(1, Math.round(bevel * d));
    const edge = (dx, dy, col) => { const t = cvs(w, h); const tg = t.getContext('2d'); tg.drawImage(sil, 0, 0); tg.globalCompositeOperation = 'destination-out'; tg.drawImage(sil, dx, dy); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = css(col); tg.fillRect(0, 0, w, h); g.drawImage(t, 0, T); };
    edge(e, e, mix(face, [255, 255, 255], lumOf(face) > 0.5 ? 0.7 : 0.4)); edge(-e, -e, mix(face, [0, 0, 0], 0.3));
  }
  let gr = g.createLinearGradient(0, T, w * 0.7, h + T); gr.addColorStop(0, 'rgba(255,248,236,.11)'); gr.addColorStop(1, `rgba(0,0,0,${0.08 + depth * 0.08})`); g.fillStyle = gr; g.fillRect(0, 0, w, h + T);
  gr = g.createLinearGradient(0, h + T, 0, h + T - Math.min(h * (0.22 + depth * 0.3), (26 + depth * 80) * d)); gr.addColorStop(0, `rgba(0,0,0,${0.2 + depth * 0.2})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h + T);
  g.save(); g.translate(-((w * 7) % 512), -((h * 13) % 512)); g.fillStyle = g.createPattern(fibreTile(), 'repeat'); g.fillRect(0, 0, w + 512, h + T + 512); g.restore();
  g.fillStyle = 'rgba(0,0,0,.26)'; g.fillRect(0, h + T - Math.max(1, d * 1.2), w, Math.max(1, d * 1.2)); // the fold at the foot: a dark crease and a light line above it
  g.fillStyle = 'rgba(255,255,255,.2)'; g.fillRect(0, h + T - Math.max(2, d * 2.6), w, Math.max(1, d));
  return out;
}

/** The soft shadow one sheet throws on the sheet behind it, made once: its shape pushed to the lower right and blurred, only where the sheet behind has card. */
function castOf(under, over, dy, d, { ox, oy, blur, alpha, col }) {
  const w = under.width; const h = under.height; const c = cvs(w, h); const g = c.getContext('2d');
  g.shadowColor = css(col, alpha); g.shadowBlur = blur * d; g.shadowOffsetX = ox * d; g.shadowOffsetY = oy * d; g.drawImage(over, 0, Math.round(dy * d));
  g.shadowColor = 'transparent'; g.globalCompositeOperation = 'destination-out'; g.drawImage(over, 0, Math.round(dy * d)); // what stands in front hides it anyway
  g.globalCompositeOperation = 'destination-in'; g.drawImage(under, 0, 0);
  return c;
}

/** Where the bottom row of a shape is solid: the stretches that stand on a tab. */
function feetOf(sil, d) {
  const g = sil.getContext('2d', { willReadFrequently: true }); const w = sil.width; const row = g.getImageData(0, sil.height - 2, w, 1).data; const out = [];
  let a = -1;
  for (let x = 0; x <= w; x++) { const on = x < w && row[x * 4 + 3] > 100; if (on && a < 0) a = x; if (!on && a >= 0) { if (out.length && a - out[out.length - 1][1] < 6 * d) out[out.length - 1][1] = x; else out.push([a, x]); a = -1; } }
  return out.map(([x0, x1]) => [x0 / d, x1 / d]);
}

/** A soft shadow made once, in the piece's own picture (x across, v up from the foot): tight and dark at the foot, wider and paler the higher it goes. */
function shadowOf(sil, d, shade, crisp) {
  const ks = crisp ? 0.8 : 0.6; const cw = sil.width / d; const chh = sil.height / d; const MX = 30; const MT = 30; const MB = 9;
  const w = Math.ceil((cw + 2 * MX) * ks); const h = Math.ceil((chh + MT + MB) * ks);
  const c = cvs(w, h); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(sil, MX * ks, MT * ks, cw * ks, chh * ks);
  const px = g.getImageData(0, 0, w, h).data; let a = new Float32Array(w * h); for (let i = 0; i < w * h; i++) a[i] = px[i * 4 + 3] / 255;
  const vOf = (y) => (MT + chh) - y / ks;                    // css px above the foot
  const radius = (y) => Math.max(0, Math.round((crisp ? 0.4 + 0.052 * Math.max(0, vOf(y)) : 0.7 + 0.075 * Math.max(0, vOf(y))) * ks));
  const pass = (src, horizontal) => {
    const out = new Float32Array(w * h); const n = horizontal ? w : h; const m = horizontal ? h : w; const P = new Float32Array(n + 1);
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < n; i++) P[i + 1] = P[i] + src[horizontal ? j * w + i : i * w + j];
      for (let i = 0; i < n; i++) {
        const r = horizontal ? radius(j) : radius(i); const lo = Math.max(0, i - r); const hi = Math.min(n, i + r + 1);
        out[horizontal ? j * w + i : i * w + j] = (P[hi] - P[lo]) / (2 * r + 1);
      }
    }
    return out;
  };
  a = pass(pass(a, true), true); a = pass(pass(a, false), false);
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) { const v = Math.max(0, vOf(y)); const rho = crisp ? 0.05 + 0.68 * Math.exp(-v / (0.46 * chh + 10)) : 0.22 + 0.68 * Math.exp(-v / (0.42 * chh + 14)); for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; img.data[i] = shade[0]; img.data[i + 1] = shade[1]; img.data[i + 2] = shade[2]; img.data[i + 3] = clamp(a[y * w + x] * rho * 255, 0, 255); } }
  g.putImageData(img, 0, 0);
  return { canvas: c, mx: MX, mt: MT, mb: MB, w: cw + 2 * MX, h: chh + MT + MB, foot: MT + chh };
}

export function mount(root, options = {}) {
  let o = { follow: 70, slip: 8, shadow: 100, ...options };
  const q = (s) => root.querySelector(s);
  const pageCv = q('.mt-pop-up-book__page'); const world = q('.mt-pop-up-book__world');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const on = (e, f, t = root, more = {}) => t.addEventListener(e, f, { signal: off.signal, ...more });
  const timers = new Set(); const later = (f, ms) => { const id = setTimeout(() => { timers.delete(id); f(); }, ms); timers.add(id); return id; };
  const probe = cvs(1, 1).getContext('2d', { willReadFrequently: true });

  let W = 0; let H = 0; let d = 1; let shape = 'wide'; let pal = null;
  let holder = null; let mine = false; let set = null; let wordEl = null; let textEl = null; let cardEl = null;
  let pieces = []; let added = []; let lastSig = ''; let frame = 0; let last = 0; let raised = false; let redo = 0;
  let want = false; let seenOnce = false; let ro = null; let io = null; let gone = false; let fontAsk = '';
  const touched = new Set();

  // ---------------------------------------------------------------- colours
  function colour(name, fallback) {
    const raw = getComputedStyle(root).getPropertyValue(name).trim(); probe.fillStyle = fallback; if (raw) probe.fillStyle = raw; probe.clearRect(0, 0, 1, 1); probe.fillRect(0, 0, 1, 1);
    const p = probe.getImageData(0, 0, 1, 1).data; return [p[0], p[1], p[2]];
  }
  function readColours() {
    const page = colour('--page', '#D93A1E'); const sky = colour('--sky', '#8CC9E8');
    const okLight = contrast(LIGHT, page) >= 2.2; const okDark = contrast(DARK, page) >= 2.2;
    pal = { page, sky, light: okLight ? LIGHT : DARK, dark: okDark ? DARK : LIGHT, shade: mix(page, [10, 2, 2], 0.78) };
  }

  // ---------------------------------------------------------------- what stands in the slot
  function collect() {
    for (const el of added) el.remove(); added = []; pieces = [];
    set = world.querySelector(':scope > .mt-pop-up-book__set'); mine = !!set && world.children.length === 1;
    holder = mine ? set : world;
    if (mine) {
      wordEl = set.querySelector('.mt-pop-up-book__word'); cardEl = set.querySelector('.mt-pop-up-book__card'); textEl = cardEl?.querySelector('.mt-pop-up-book__text');
    } else { wordEl = null; cardEl = null; textEl = null; }
  }

  // ---------------------------------------------------------------- layout and painting
  const wordOf = () => [...(wordEl?.textContent || '').toUpperCase().replace(/\s+/g, ' ').trim()];
  const ready = () => !!(W && H);

  function pieceBox(el, kind, extra = {}) { return { el, kind, x: 0, y: 0, w: 0, h: 0, phi: 0, v: 0, on: false, at: 0, state: 'idle', feet: null, sil: null, sh: null, shEl: null, z: 0, casts: [], side: kind === 'letter' ? 0.55 : kind === 'layer' ? 0.24 : SIDE, back: kind === 'letter' ? 0.42 : kind === 'layer' ? 0.14 : BACK, ...extra }; }

  function composeMine() {
    const sc = clamp(Math.min(W / 1000, H / 650), 0.45, 2);
    const wide = shape === 'wide';
    const m = Math.round(clamp(Math.min(W * 0.035, H * 0.05), 10, 36));
    const bh = Math.round(clamp(H * 0.018, 6, 11));
    const bottom = H - bh - Math.round(m * 0.5); const top = m;
    const tabD = Math.round(clamp(7 * sc, 5, 10)); const gap = Math.round(clamp(Math.min(W, H) * 0.025, 8, 26));
    const lowerW = W - 2 * m; const lowerH = bottom - (H / 2 + gap);
    const beside = !wide && lowerW / lowerH >= 1.35;                 // a low wide page below: the picture and the card stand side by side on it
    const ref = wide
      ? { l: { x: m, y: top, w: W / 2 - gap - m, h: bottom - top }, r: { x: W / 2 + gap, y: top, w: W - m - (W / 2 + gap), h: bottom - top } }
      : { l: { x: m, y: top, w: W - 2 * m, h: H / 2 - gap - top }, r: { x: m, y: H / 2 + gap, w: lowerW, h: lowerH } };
    // the card of words
    let cardTop = bottom; let cardRect = null; let picR = { ...ref.r };
    if (cardEl && textEl && textEl.textContent.trim()) {
      const maxW = wide ? ref.l.w : beside ? lowerW * 0.5 : ref.r.w; const maxH = wide ? H * 0.4 : beside ? lowerH * 0.82 : H * 0.24;
      let cw = Math.round(Math.min(maxW, Math.max(W * 0.34, wide ? clamp(340 * sc, 220, 480) : beside ? lowerW * 0.38 : 440)));
      let fs = clamp(Math.round(W * 0.024), 14, 28); const floor = W >= 700 ? 18 : 14; cardEl.style.display = ''; cardEl.style.maxHeight = '';
      const fit = () => { cardEl.style.width = `${cw}px`; cardEl.style.fontSize = `${fs}px`; return cardEl.offsetHeight <= maxH; };
      while (!fit() && fs > floor) fs -= 1;
      while (!fit() && cw < maxW) cw = Math.min(maxW, Math.round(cw * 1.1));
      while (!fit() && fs > 14) fs -= 1;
      cardEl.style.maxHeight = `${Math.round(maxH)}px`;
      const ch = cardEl.offsetHeight; const x = wide ? Math.round(ref.l.x + (ref.l.w - cw) / 2) : beside ? Math.round(W - m - cw) : Math.round((W - cw) / 2); const y = Math.round(bottom - tabD - ch);
      cardRect = { x, y, w: cw, h: ch }; cardTop = y;
      if (beside) picR = { x: m, y: ref.r.y, w: x - gap - m, h: ref.r.h };
    } else if (cardEl) cardEl.style.display = 'none';
    // the letters
    const chars = wordOf(); const wrap = [];
    const footL = wide ? cardTop - tabD - Math.max(18, H * 0.04) : ref.l.y + ref.l.h - tabD;
    if (chars.length) {
      const fm = cvs(2, 2).getContext('2d'); fm.font = `900 100px ${FACE}`; const cap = (fm.measureText('H').actualBoundingBoxAscent || 70);
      const adv = (c) => fm.measureText(c).width;
      let rows = [chars.filter((c) => c !== ' ')];
      if (chars.length > 8 && chars.includes(' ')) { // break at spaces into up to three rows, as even as they go
        const words = chars.join('').split(' '); rows = []; let cur = ''; const target = Math.ceil(chars.filter((c) => c !== ' ').length / Math.min(3, words.length));
        for (const wd of words) { if (cur && (cur + wd).length > target) { rows.push([...cur]); cur = wd; } else cur += wd; } if (cur) rows.push([...cur]);
      }
      const gapRef = 5; const plRef = Math.max(4, cap * 0.032);
      const kRow = (r) => (ref.l.w - 4 * r.length) / (r.reduce((a, c) => a + adv(c), 0) + (r.length - 1) * gapRef);
      const room = footL - ref.l.y - EDGE - 2; const rowH = cap + plRef + 3;
      let fs = Math.min(100 * Math.min(...rows.map(kRow)), 100 * (room - (rows.length - 1) * (tabD + 8)) / (rows.length * rowH), wide ? 600 : 420);
      fs = Math.max(fs, 8); const k = fs / 100; const capPx = cap * k; const plPx = Math.max(4, Math.round(capPx * 0.032));
      const rowStep = capPx + plPx + 3 + EDGE + tabD + 8;
      rows.forEach((r, ri) => {
        const y1 = footL - (rows.length - 1 - ri) * rowStep; const rw = r.reduce((a, c) => a + Math.ceil(adv(c) * k + 4), 0) + (r.length - 1) * gapRef * k; let x = ref.l.x + (ref.l.w - rw) / 2;
        r.forEach((c) => {
          const wpx = Math.ceil(adv(c) * k + 4); const hpx = Math.ceil(EDGE + 2 + capPx + plPx);
          wrap.push({ c, x: Math.round(x), y: Math.round(y1 - hpx), w: wpx, h: hpx, fs, capPx, plPx }); x += wpx + gapRef * k;
        });
      });
    }
    // the picture: five sheets, back to front
    const lay = [...set.querySelectorAll('.mt-pop-up-book__layer')];
    if (!chars.length && wide) picR = { x: m, y: top, w: W - 2 * m, h: bottom - top };
    const picTop = picR.y; const picBottom = wide || beside ? picR.y + picR.h : (cardRect ? cardRect.y - tabD - 10 : picR.y + picR.h);
    const sMax = beside || wide ? 1.7 : 1.3;
    const s = Math.max(0.15, Math.min(picR.w / DW, sMax, (picBottom - picTop - tabD) / (WORLD + 4)));
    const groupH = WORLD * s + tabD; const footF = Math.round(wide ? (picTop + picBottom) / 2 + groupH / 2 - tabD * 0.4 : picBottom - tabD);
    const picX = Math.round(picR.x + (picR.w - DW * s) / 2);
    const layers = lay.slice(0, SHEETS.length).map((el, i) => { const hpx = Math.ceil(SHEETS[i].h * s + EDGE); return { el, i, s, x: picX, w: Math.ceil(DW * s), h: hpx, y: Math.round(footF - (WORLD - FOOT(i)) * s - hpx) }; });
    if (wide) { // each page is filled from the middle: the empty room is shared between the top and the bottom
      const centre = (items) => { const lo = Math.min(...items.map((L) => L.y)); const hi = Math.max(...items.map((L) => L.y + L.h)) + tabD; const dy = Math.round(clamp(((top + bottom) - (lo + hi)) / 2, -H * 0.3, H * 0.1)); for (const L of items) L.y += dy; };
      centre(cardRect ? [...wrap, cardRect] : wrap); centre(layers);
    }
    return { wrap, layers, cardRect, tabD, bh, m };
  }

  function letterSil(L, d) {
    const w = L.w; const sil = cvs(L.w * d, Math.round(L.h * d) - Math.round(EDGE * d)); const g = sil.getContext('2d'); g.scale(d, d);
    g.fillStyle = '#000'; g.font = `900 ${L.fs}px ${FACE}`; g.textBaseline = 'alphabetic'; g.fillText(L.c, 2, 2 + L.capPx);
    g.fillRect(0, 2 + L.capPx - 1, w, L.plPx + 1);
    return sil;
  }

  function paintMine(plan) {
    const kinds = [];
    for (const L of plan.wrap) {
      const cv = cvs(L.w * d, L.h * d); cv.className = 'mt-pop-up-book__letter'; cv.setAttribute('aria-hidden', 'true'); cv.style.width = `${L.w}px`; cv.style.height = `${L.h}px`;
      const sil = letterSil(L, d); cv.getContext('2d').drawImage(paper(sil, pal.light, d, { bevel: 2 }), 0, 0);
      holder.append(cv); added.push(cv); kinds.push({ el: cv, kind: 'letter', rect: L, sil, col: pal.light });
    }
    const sheets = plan.layers.map((L) => { // every sheet is cut first: each one throws its shadow on the ones behind
      const S = SHEETS[L.i]; const sil = cvs(L.w * d, Math.round(L.h * d) - Math.round(EDGE * d)); const sx = L.s * d;
      const view = (c) => { const x = c.getContext('2d'); x.scale(sx, sx); x.translate(0, sil.height / sx - FOOT(L.i)); return x; };
      const masks = {}; S.draw(view(sil), (name) => (masks[name] ||= view(cvs(sil.width, sil.height))));
      const ink = { light: pal.light, dark: pal.dark, lamp: LAMP }; const col = pal[S.face];
      const cv = cvs(L.w * d, L.h * d); cv.setAttribute('aria-hidden', 'true'); cv.style.width = `${L.w}px`; cv.style.height = `${L.h}px`;
      cv.getContext('2d').drawImage(paper(sil, col, d, { tints: Object.entries(masks).map(([n, x]) => [x.canvas, ink[n]]), depth: (SHEETS.length - 1 - L.i) / (SHEETS.length - 1) }), 0, 0);
      L.el.append(cv); added.push(cv);
      return { L, sil, col, cv, casts: [] };
    });
    sheets.forEach((r) => { // a sheet's shadow on the one behind it (near, strong) and on the one behind that (far, weak)
      for (const [back, strength] of [[1, 1], [2, 0.75]]) {
        const c = sheets[r.L.i + back]; if (!c) continue;
        const gp = GAP * r.L.s; const ox = clamp((0.6 * gp + 3) * (back === 1 ? 1 : 1.5), 6, 14); const alpha = clamp(0.7 - gp * 0.012, 0.38, 0.58) * strength;
        const el = cvs(r.cv.width, r.cv.height); el.className = 'mt-pop-up-book__cast'; el.setAttribute('aria-hidden', 'true'); el.style.width = r.cv.style.width; el.style.height = r.cv.style.height;
        el.getContext('2d').drawImage(castOf(r.cv, c.sil, c.L.y - r.L.y + EDGE, d, { ox, oy: ox * 0.6, blur: ox * 0.85, alpha, col: mix(r.col, [8, 4, 4], 0.82) }), 0, 0);
        r.L.el.append(el); added.push(el); c.casts.push(el);
      }
    });
    sheets.forEach(({ L, sil, col, casts }) => kinds.push({ el: L.el, kind: 'layer', rect: L, sil, col, casts }));
    if (plan.cardRect) {
      const R = plan.cardRect; let bg = cardEl.querySelector('.mt-pop-up-book__bg'); if (!bg) { bg = document.createElement('canvas'); bg.className = 'mt-pop-up-book__bg'; bg.setAttribute('aria-hidden', 'true'); cardEl.prepend(bg); added.push(bg); }
      const sil = cvs(R.w * d, R.h * d); const g = sil.getContext('2d'); g.fillStyle = '#000'; roundPath(g, 0, 0, sil.width, sil.height, 3 * d); g.fill();
      // the card's own canvas holds the paper; the element is EDGE px taller than the cut shape, the edge rises above it
      bg.width = sil.width; bg.height = sil.height + Math.round(EDGE * d); bg.style.width = `${R.w}px`; bg.style.height = `${R.h + EDGE}px`; bg.style.top = `${-EDGE}px`;
      const paperCv = paper(sil, pal.sky, d); bg.getContext('2d').clearRect(0, 0, bg.width, bg.height); bg.getContext('2d').drawImage(paperCv, 0, 0);
      kinds.push({ el: cardEl, kind: 'card', rect: R, sil, col: pal.sky });
    }
    return kinds;
  }

  function composeFree() {
    const kids = [...world.children].filter((el) => !el.classList.contains('mt-pop-up-book__shade') && el !== pageCv);
    const out = [];
    for (const el of kids) {
      const cs = getComputedStyle(el); if (cs.position === 'static') el.style.position = 'relative';
      const hasFace = /img|svg|canvas|video|picture/i.test(el.tagName) || (cs.backgroundImage && cs.backgroundImage !== 'none') || (probeAlpha(cs.backgroundColor) > 0.2);
      let backing = null;
      if (!hasFace && el.textContent.trim()) {
        const tc = colour2(cs.color); const lightText = lumOf(tc) > 0.4; el.style.isolation = 'isolate'; touched.add(el);
        backing = document.createElement('canvas'); backing.className = 'mt-pop-up-book__backing'; backing.setAttribute('aria-hidden', 'true'); backing.dataset.dark = lightText ? '1' : ''; el.prepend(backing); added.push(backing);
      }
      out.push({ el, backing });
    }
    return out;
  }
  function colour2(value) { probe.fillStyle = '#000'; probe.fillStyle = value; probe.clearRect(0, 0, 1, 1); probe.fillRect(0, 0, 1, 1); const p = probe.getImageData(0, 0, 1, 1).data; return [p[0], p[1], p[2]]; }
  function probeAlpha(value) { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = value; probe.fillRect(0, 0, 1, 1); return probe.getImageData(0, 0, 1, 1).data[3] / 255; }

  function layout() {
    if (gone) return;
    const w = root.offsetWidth; const h = root.offsetHeight; if (!w || !h) return;
    W = w; H = h; d = Math.min(2, window.devicePixelRatio || 1); while (W * H * d * d > 6e6 && d > 1) d = Math.max(1, d - 0.25);
    shape = W / H >= 1.45 ? 'wide' : 'tall'; root.dataset.shape = shape;
    readColours(); stop(); collect();
    let plan = null; let free = null; let made = [];
    if (mine) {
      plan = composeMine(); made = paintMine(plan);
    } else free = composeFree();
    pieces = [];
    if (mine) {
      for (const k of made) {
        const r = k.rect; const p = pieceBox(k.el, k.kind, { x: r.x, y: r.y, w: r.w, h: r.h, sil: k.sil, col: k.col, casts: k.casts || [] });
        if (k.kind === 'letter' || k.kind === 'layer') { k.el.style.left = `${r.x}px`; k.el.style.top = `${r.y}px`; k.el.style.width = `${r.w}px`; k.el.style.height = `${r.h}px`; p.h = r.h; }
        else { k.el.style.left = `${r.x}px`; k.el.style.top = `${r.y}px`; }
        p.feet = k.kind === 'card' ? [[-10, r.w + 10]] : feetOf(k.sil, d);
        p.tabD = plan.tabD * (k.kind === 'card' ? 1.5 : 1); p.order = k.kind === 'letter' ? 0 : k.kind === 'layer' ? 1 : 2;
        pieces.push(p);
      }
    } else {
      for (const f of free) {
        const el = f.el; const p = pieceBox(el, 'free', { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
        if (f.backing) { // paper behind loose words: a little larger than the element
          const padX = 14; const padY = 10; const bw = p.w + 2 * padX; const bh = p.h + 2 * padY; const cv = f.backing; cv.width = bw * d; cv.height = (bh + EDGE) * d; cv.style.width = `${bw}px`; cv.style.height = `${bh + EDGE}px`; cv.style.left = `${-padX}px`; cv.style.top = `${-padY - EDGE}px`;
          const sil = cvs(bw * d, bh * d); const g = sil.getContext('2d'); g.fillStyle = '#000'; roundPath(g, 0, 0, bw * d, bh * d, 4 * d); g.fill();
          cv.getContext('2d').drawImage(paper(sil, cv.dataset.dark ? DARK : LIGHT, d), 0, 0); p.sil = sil; p.x -= padX; p.w = bw; p.y -= padY; p.h = bh; p.col = cv.dataset.dark ? DARK : LIGHT; p.feet = [[0, bw]]; p.tabD = 10;
        } else { const sil = cvs(p.w * d, p.h * d); const g = sil.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, sil.width, sil.height); p.sil = sil; p.feet = [[0, p.w]]; p.col = pal.light; p.tabD = 10; }
        pieces.push(p);
      }
    }
    if (!pieces.length) { drawPage(plan); return; }
    // back to front: whatever stands further back is drawn first, and its shadow lies under the next
    pieces.forEach((p) => { p.foot = p.y + p.h; });
    const order = [...pieces].sort((a, b) => a.foot - b.foot || a.x - b.x);
    order.forEach((p, i) => { p.z = 2 * i + 2; p.el.style.zIndex = String(p.z); });
    drawPage(plan);
    for (const p of pieces) {
      p.sh = shadowOf(p.sil, d, pal.shade, p.kind === 'letter'); const c = p.sh.canvas; c.className = 'mt-pop-up-book__shade'; c.setAttribute('aria-hidden', 'true');
      c.style.width = `${p.sh.w}px`; c.style.height = `${p.sh.h}px`; c.style.left = `${p.x - p.sh.mx}px`; c.style.top = `${p.foot - p.sh.foot}px`; c.style.transformOrigin = `0 ${p.sh.foot}px`; c.style.zIndex = String(p.z - 1);
      p.shEl = c; holder.append(c); added.push(c);
      p.el.style.transformOrigin = '50% 100%';
    }
    // reading order for the arrival: the word, then the picture from the back, then the card, then anything else in the order it was written
    const seq = [...pieces].sort((a, b) => (a.order ?? 3) - (b.order ?? 3) || (a.order === 1 ? a.foot - b.foot : (a.foot - b.foot) || a.x - b.x));
    seq.forEach((p, i) => { p.i = i; });
    for (const p of pieces) { p.phi = raised || calm.matches ? 90 : 0; p.v = 0; p.on = raised; p.state = 'idle'; show(p); if (calm.matches) fade(p, raised); }
  }

  function drawPage(plan) {
    const w = Math.round(W * d); const h = Math.round(H * d); pageCv.width = w; pageCv.height = h; pageCv.style.width = `${W}px`; pageCv.style.height = `${H}px`;
    const g = pageCv.getContext('2d'); const page = pal.page; const wide = shape === 'wide';
    g.save(); roundPath(g, 0, 0, w, h, 14 * d); g.clip();
    g.fillStyle = css(page); g.fillRect(0, 0, w, h);
    // the lamp: bright at the top left, a calm fall-off to the lower right
    let gr = g.createRadialGradient(w * 0.16, h * 0.08, 0, w * 0.16, h * 0.08, Math.hypot(w, h) * 0.9); gr.addColorStop(0, 'rgba(255,238,216,.2)'); gr.addColorStop(0.5, 'rgba(255,238,216,.02)'); gr.addColorStop(1, 'rgba(24,0,0,.24)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = seeded(11); // slow variation of the card, a few per cent
    for (let i = 0; i < 7; i++) { const x = r() * w; const y = r() * h; const rad = (0.2 + r() * 0.3) * Math.max(w, h); gr = g.createRadialGradient(x, y, 0, x, y, rad); const l = r() < 0.5; gr.addColorStop(0, l ? 'rgba(255,230,210,.05)' : 'rgba(40,0,0,.06)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    g.fillStyle = g.createPattern(fibreTile(), 'repeat'); g.fillRect(0, 0, w, h);
    // the fold down the middle: the left leaf falls into it (away from the lamp), the right leaf rises out of it a little
    const gw = (wide ? w : h) * 0.075; const c = (wide ? w : h) / 2;
    const lin1 = (a, b) => (wide ? g.createLinearGradient(a, 0, b, 0) : g.createLinearGradient(0, a, 0, b));
    const strip = (a, b) => { if (wide) g.fillRect(a, 0, b - a, h); else g.fillRect(0, a, w, b - a); };
    gr = lin1(c - gw, c); [[0, 0], [0.5, 0.05], [0.82, 0.17], [1, 0.36]].forEach(([t, a]) => gr.addColorStop(t, `rgba(34,0,0,${a})`)); g.fillStyle = gr; strip(c - gw, c);
    gr = lin1(c, c + gw * 0.7); [[0, 0.2], [0.3, 0.08], [1, 0]].forEach(([t, a]) => gr.addColorStop(t, `rgba(34,0,0,${a})`)); g.fillStyle = gr; strip(c, c + gw * 0.7);
    g.fillStyle = 'rgba(30,0,0,.5)'; strip(c - 0.9 * d, c + 0.5 * d); g.fillStyle = 'rgba(255,236,214,.2)'; strip(c + 0.5 * d, c + 1.7 * d);
    // the edge of the book: the stack of leaves at the front
    const bh = Math.round((plan?.bh ?? clamp(H * 0.018, 6, 11)) * d);
    g.fillStyle = 'rgba(28,0,0,.34)'; g.fillRect(0, h - bh, w, bh); g.fillStyle = 'rgba(28,0,0,.5)'; g.fillRect(0, h - bh, w, Math.max(1, d));
    for (let i = 1; i < 4; i++) { g.fillStyle = 'rgba(255,226,200,.2)'; g.fillRect(0, h - bh + Math.round(i * bh / 4), w, Math.max(1, d * 0.8)); }
    // the tabs the pieces are glued by
    for (const p of pieces) {
      const col = mix(p.col, [255, 255, 255], 0.05); const T = Math.round(EDGE * d); const D = Math.round(p.tabD * d);
      for (const [x0, x1] of p.feet || []) {
        const X0 = Math.round((p.x + x0) * d); const X1 = Math.round((p.x + x1) * d); const Y0 = Math.round(p.foot * d);
        g.save(); g.shadowColor = 'rgba(30,0,0,.42)'; g.shadowBlur = 5 * d; g.shadowOffsetX = 1 * d; g.shadowOffsetY = 2.4 * d; g.fillStyle = css(col); roundPath(g, X0, Y0 - 2 * d, X1 - X0, D + 2 * d, 2 * d); g.fill(); g.restore();
        g.fillStyle = css(mix(col, [255, 255, 255], lumOf(col) > 0.5 ? 0.6 : 0.4)); g.fillRect(X0 + d, Y0 + D, X1 - X0 - 2 * d, Math.max(1, Math.round(T * 0.7)));
        g.globalAlpha = 0.9; g.fillStyle = g.createPattern(fibreTile(), 'repeat'); g.fillRect(X0, Y0, X1 - X0, D); g.globalAlpha = 1;
        const gl = g.createLinearGradient(0, Y0, 0, Y0 + D); gl.addColorStop(0, 'rgba(0,0,0,.16)'); gl.addColorStop(0.3, 'rgba(0,0,0,0)'); g.fillStyle = gl; g.fillRect(X0, Y0, X1 - X0, D);
      }
    }
    g.restore();
  }

  // ---------------------------------------------------------------- the swing
  const zeta = () => { const r = clamp(o.slip / 90, 0, 0.5); if (r < 0.004) return 1; const l = Math.log(r); return -l / Math.sqrt(Math.PI * Math.PI + l * l); };
  const reach = () => clamp(o.shadow, 0, 200) / 100;
  function show(p) {
    const phi = p.phi; const psi = (phi * RAD) + CAM; const e = Math.sin(psi) / COSC; const P = Math.max(900, W * 1.6); const hh = -(Math.cos(psi) + SINC) / (P * COSC);
    p.el.style.transform = phi === 90 && !p.moving ? '' : `matrix3d(1,0,0,0,0,${e.toFixed(5)},0,${hh.toFixed(7)},0,0,1,0,0,0,0,1)`;
    const sn = Math.sin(phi * RAD); const cs = Math.cos(phi * RAD);
    for (const c of p.casts) c.style.opacity = Math.pow(Math.abs(sn), 1.3).toFixed(3);
    if (p.shEl) {
      const s = reach();
      p.shEl.style.transform = `matrix(1,0,${(-p.side * s * sn).toFixed(4)},${(KY * (cs + p.back * s * sn)).toFixed(4)},0,0)`;
      p.shEl.style.opacity = String(s === 0 ? 0 : Math.pow(Math.abs(sn), 0.8).toFixed(3));
    }
  }
  function fade(p, visible) { p.el.style.opacity = visible ? '1' : '0'; if (p.shEl) p.shEl.style.opacity = visible ? String(reach() === 0 ? 0 : 1) : '0'; }
  function stop() { cancelAnimationFrame(frame); frame = 0; for (const p of pieces) { p.el.style.willChange = ''; if (p.shEl) p.shEl.style.willChange = ''; p.moving = false; } }
  function tick(ts) {
    frame = 0; const dt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000)); last = ts; let more = false; const z = zeta();
    for (const p of pieces) {
      if (p.state === 'idle') continue;
      if (ts < p.at) { more = true; continue; }
      if (!p.moving) { p.moving = true; p.el.style.willChange = 'transform'; if (p.shEl) p.shEl.style.willChange = 'transform, opacity'; }
      const T = p.on ? 90 : 0; const w = p.on ? UP : DOWN; const zz = p.on ? z : 1; let left = dt;
      while (left > 0) { const h = Math.min(left, 1 / 240); p.v += (w * w * (T - p.phi) * RAD - 2 * zz * w * p.v) * h; p.phi += p.v * h / RAD; left -= h; if (!p.on && p.phi < 0) { p.phi = 0; p.v = 0; } }
      if (Math.abs(T - p.phi) < 0.05 && Math.abs(p.v) < 0.02) { p.phi = T; p.v = 0; p.state = 'idle'; p.moving = false; p.el.style.willChange = ''; if (p.shEl) p.shEl.style.willChange = ''; } else more = true;
      show(p);
    }
    if (more) frame = requestAnimationFrame(tick);
  }
  function go() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }
  const spread = () => Math.min(o.follow, 760 / Math.max(1, pieces.length - 1));
  function raise(delay = 90) {
    raised = true; if (!pieces.length) return;
    if (calm.matches) { for (const p of pieces) { p.phi = 90; p.on = true; p.state = 'idle'; show(p); p.el.style.transition = 'opacity .12s linear'; if (p.shEl) p.shEl.style.transition = 'opacity .12s linear'; fade(p, true); } return; }
    const t0 = performance.now() + delay; const st = spread();
    for (const p of pieces) { p.on = true; p.at = t0 + p.i * st; p.state = 'move'; }
    go();
  }
  function fold(quick = true) {
    raised = false; if (!pieces.length) return;
    if (calm.matches) { for (const p of pieces) { p.phi = 90; p.on = false; p.state = 'idle'; show(p); fade(p, false); } return; }
    const t0 = performance.now(); for (const p of pieces) { p.on = false; p.at = t0 + (quick ? p.i * 12 : 0); p.state = 'move'; }
    go();
  }
  function replay() { if (!ready()) return; for (const t of timers) clearTimeout(t); timers.clear(); fold(true); later(() => raise(0), calm.matches ? 160 : 380); }

  // ---------------------------------------------------------------- the page
  const signature = () => [getComputedStyle(root).getPropertyValue('--page'), getComputedStyle(root).getPropertyValue('--sky'), wordEl?.textContent, textEl?.textContent].join('|');
  function relayout() { cancelAnimationFrame(redo); redo = requestAnimationFrame(() => { layout(); lastSig = signature(); fontsThen(); if (want && !raised && ready()) raise(60); }); }
  function fontsThen() {
    const ask = `${wordOf().join('')}`; if (!mine || !ask || fontAsk === ask || !document.fonts) return; fontAsk = ask;
    if (document.fonts.check(`900 40px ${FACE}`, ask)) return;
    document.fonts.load(`900 40px ${FACE}`, ask).then(() => { if (!gone) { fontAsk = ''; layout(); } }).catch(() => {});
  }
  ro = new ResizeObserver(() => { if (root.offsetWidth !== W || root.offsetHeight !== H) relayout(); }); ro.observe(root);
  if ('IntersectionObserver' in window) {
    io = new IntersectionObserver((entries) => {
      const e = entries[entries.length - 1]; const vh = e.rootBounds?.height || window.innerHeight;
      const enough = e.isIntersecting && (e.intersectionRatio >= 0.45 || e.intersectionRect.height >= 0.55 * vh); const gone2 = !e.isIntersecting || e.intersectionRatio < 0.2 && e.intersectionRect.height < 0.25 * vh;
      if (enough && !raised) { want = true; if (ready()) raise(seenOnce ? 40 : 120); seenOnce = true; } else if (gone2 && raised) { want = false; fold(true); }
    }, { threshold: [0, 0.05, 0.12, 0.2, 0.3, 0.45, 0.6, 0.8] });
    io.observe(root);
  } else later(() => { want = true; raise(60); }, 0);

  on('pointerdown', (e) => { if (e.button > 0 || e.target.closest('a, button, input, select, textarea, summary, [tabindex]:not(.mt-pop-up-book)')) return; replay(); });
  on('keydown', (e) => { if (e.target === root && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); replay(); } });
  calm.addEventListener('change', () => relayout(), { signal: off.signal });
  document.fonts?.addEventListener('loadingdone', () => relayout(), { signal: off.signal }); // the card is as tall as its words: measure again when their typeface has arrived

  layout(); lastSig = signature(); fontsThen();

  return {
    update(next) {
      const before = o; o = { ...o, ...next };
      const sig = signature();
      if (sig !== lastSig) { lastSig = sig; relayout(); } else if (before.shadow !== o.shadow) { for (const p of pieces) show(p); }
      if ((before.slip !== o.slip || before.follow !== o.follow) && ready() && raised) { for (const t of timers) clearTimeout(t); timers.clear(); later(() => replay(), 120); }
    },
    replay() { replay(); },
    destroy() {
      gone = true; off.abort(); ro?.disconnect(); io?.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(redo); for (const t of timers) clearTimeout(t); timers.clear();
      for (const p of pieces) { for (const k of ['transform', 'willChange', 'transformOrigin', 'zIndex', 'opacity', 'transition', 'left', 'top', 'width', 'height']) p.el.style[k] = ''; }
      for (const el of touched) { el.style.position = ''; el.style.isolation = ''; }
      for (const el of added) el.remove();
      if (cardEl) { cardEl.style.cssText = ''; }
      pageCv.width = 0; pageCv.height = 0; root.removeAttribute('data-shape'); pieces = []; added = [];
    },
  };
}
