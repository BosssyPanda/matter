// Wax seals. One WebGL2 canvas draws everything that lies on an opened parcel: the folded paper with its creases, the ink printed on it
// (the heading, the names, the line of sailing days), the string, and the wax. Each seal is a height field (rim, tongues, droplet, the flat
// floor the stamp left, the raised sign from a small distance field), lit by one lamp at the top left, and each is poured differently.
// The seals are real buttons over the wax; the words are real text for a screen reader and are printed into the picture.
const CELL = 256, BIG = 512, SPREAD = 28;
const FACE = '"Bodoni Moda", "Gloock", serif';                              // the letters inside the signs
const PRINT = '"Big Shoulders", sans-serif';       // everything printed on the paper
const DEFAULT_NAMES = ['Antwerp', 'Bergen', 'Cadiz', 'Dover', 'Esbjerg', 'Faro'];
const SPARE = ['Gdansk', 'Hull', 'Izmir', 'Jeddah'];

const WAX = { Vermilion: '#C92A17', Ochre: '#C98A12', 'Bottle green': '#12502F', Ultramarine: '#1B2F8F', Black: '#1A181C', Bone: '#E4DAC2' };
const MIXED = ['Vermilion', 'Ochre', 'Black', 'Bottle green', 'Ultramarine', 'Vermilion', 'Ochre', 'Black'];
const TWINE = '#a08552';

// The parcel. The string and one long fold cross under the largest seal; the others get smaller the further they lie from it, along
// either line. A seal is [place on its line, distance from the line, radius, line ('s' string, 'f' fold), how it was poured].
// Wide: a box 1.6 wide and 1 high, a line's place is x on the string and y on the fold. Tall: a box 1 wide and 1.72 high.
const SMEAR = [-0.82, -0.57];
const WIDE = {
  box: [1.6, 1], string: [[-0.08, 0.93], [0.70, 0.80], [1.68, 0.60]], fold: [[1.23, 1.0], [1.42, 0.0]],
  creases: [[1.20, 1.05, 1.45, -0.05, 0.05, 420, 0.8, 0.12], [-0.1, 0.58, 1.7, 0.49, -0.045, 380, 0.7, 0.10], [0.98, -0.06, 1.68, 0.36, 0.04, 260, 0.7, 0.32], [-0.04, 0.55, 0.34, 1.04, -0.035, 220, 0.7, 0.35], [0.47, -0.1, 0.60, 0.62, 0.035, 300, 0.7, 0.25]],
  seals: {
    4: [[1.36, 0.05, 0.33, 's', 'smear'], [0.74, -0.03, 0.15, 's', 'crack'], [0.32, -0.04, 0.09, 's', 'thread'], [0.17, 0, 0.04, 'f']],
    5: [[1.36, 0.05, 0.33, 's', 'smear'], [0.76, -0.03, 0.14, 's', 'crack'], [0.46, 0.0, 0.095, 's'], [0.24, -0.05, 0.07, 's', 'thread'], [0.12, 0, 0.04, 'f']],
    6: [[1.36, 0.05, 0.33, 's', 'smear'], [0.76, -0.03, 0.135, 's', 'crack'], [0.46, 0.0, 0.095, 's'], [0.24, -0.05, 0.07, 's', 'thread'], [0.27, 0, 0.06, 'f'], [0.07, 0, 0.035, 'f']],
    7: [[1.36, 0.05, 0.33, 's', 'smear'], [0.76, -0.03, 0.135, 's', 'crack'], [0.46, 0.0, 0.095, 's'], [0.24, -0.05, 0.07, 's', 'thread'], [0.27, 0, 0.06, 'f'], [0.07, 0, 0.035, 'f'], [0.07, 0.02, 0.04, 's']],
    8: [[1.36, 0.05, 0.33, 's', 'smear'], [0.76, -0.03, 0.135, 's', 'crack'], [0.46, 0.0, 0.095, 's'], [0.24, -0.05, 0.07, 's', 'thread'], [0.30, 0, 0.06, 'f'], [0.05, 0, 0.033, 'f'], [0.07, 0.02, 0.04, 's'], [0.17, 0, 0.045, 'f']],
  },
};
const TALL = {
  box: [1, 1.72], string: [[-0.06, 1.74], [0.5, 1.28], [1.06, 0.88]], fold: [[0.0, 1.52], [1.1, 1.66]],
  creases: [[-0.1, 1.5, 1.2, 1.68, 0.05, 420, 0.8, 0.12], [-0.1, 0.84, 1.1, 0.76, -0.045, 380, 0.7, 0.10], [1.1, 1.0, 0.5, 1.5, 0.04, 260, 0.7, 0.3]],
  seals: {
    4: [[0.22, 0, 0.30, 's', 'smear'], [0.60, -0.03, 0.115, 's', 'crack'], [0.88, -0.04, 0.075, 's', 'thread'], [0.80, 0, 0.05, 'h']],
    5: [[0.22, 0, 0.30, 's', 'smear'], [0.60, -0.03, 0.115, 's', 'crack'], [0.80, -0.02, 0.08, 's'], [0.95, -0.05, 0.06, 's', 'thread'], [0.80, 0, 0.05, 'h']],
    6: [[0.22, 0, 0.30, 's', 'smear'], [0.60, -0.03, 0.115, 's', 'crack'], [0.80, -0.02, 0.08, 's'], [0.95, -0.05, 0.06, 's', 'thread'], [0.66, 0, 0.055, 'h'], [0.90, 0, 0.04, 'h']],
    7: [[0.22, 0, 0.30, 's', 'smear'], [0.60, -0.03, 0.115, 's', 'crack'], [0.80, -0.02, 0.08, 's'], [0.95, -0.05, 0.06, 's', 'thread'], [0.66, 0, 0.055, 'h'], [0.90, 0, 0.04, 'h'], [0.99, 0, 0.032, 'h']],
    8: [[0.22, 0, 0.30, 's', 'smear'], [0.60, -0.03, 0.115, 's', 'crack'], [0.80, -0.02, 0.08, 's'], [0.95, -0.05, 0.06, 's', 'thread'], [0.62, 0, 0.055, 'h'], [0.90, 0, 0.04, 'h'], [0.99, 0, 0.032, 'h'], [0.76, 0, 0.045, 'h']],
  },
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const hexRgb = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); const n = m ? parseInt(m[1], 16) : 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lin = (c) => c.map((v) => (v / 255) ** 2.2);
const inv = (x) => -Math.log(1 - Math.min(x, 0.965)) / 1.3;       // the shoulder of the picture, undone: a colour put in comes out as itself

// ---- the signs: eight designed marks, each built round the first letter, drawn white on black in a 256 unit square (at 2x) ----
// The ink of a letter is found by looking at its pixels, not by asking the browser for its metrics: the two disagree between browsers.
function inkOf(ch) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 360;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.font = `700 200px ${FACE}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.fillText(ch, 60, 230);
  const d = g.getImageData(0, 0, 360, 360).data; let l = 360, t = 360, r = -1, b = -1;
  for (let y = 0; y < 360; y++) for (let x = 0; x < 360; x++) if (d[(y * 360 + x) * 4 + 3] > 40) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  return r < 0 ? { l: -40, r: 40, t: -80, b: 0 } : { l: l - 60, r: r + 1 - 60, t: t - 230, b: b + 1 - 230 };
}
function letter(c, ch, w, h, cx, cy, flip, color) {
  const ink = inkOf(ch); const k = Math.min(w / (ink.r - ink.l), h / (ink.b - ink.t));
  c.save(); c.translate(cx, cy); if (flip) c.scale(-1, 1);
  c.font = `700 ${200 * k}px ${FACE}`; c.fillStyle = color || '#fff'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
  c.fillText(ch, -k * (ink.l + ink.r) / 2, -k * (ink.t + ink.b) / 2); c.restore();
}
const ring = (c, r, w) => { c.lineWidth = w; c.strokeStyle = '#fff'; c.beginPath(); c.arc(128, 128, r, 0, 6.2832); c.stroke(); };
const dot = (c, x, y, r) => { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r, 0, 6.2832); c.fill(); };
const star = (c, x, y, r) => { c.fillStyle = '#fff'; c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.2832 - 1.5708, q = k % 2 ? r * 0.42 : r; const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q; if (k) c.lineTo(px, py); else c.moveTo(px, py); } c.closePath(); c.fill(); };
function ear(c, s) {                                                                 // one ear of wheat: a stem and pairs of grains
  c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineWidth = 7; c.lineCap = 'round';
  const P = (u) => [128 + s * (101 - 30 * u * u), 222 - 178 * u];
  c.beginPath(); for (let k = 0; k <= 20; k++) { const [x, y] = P(k / 20); if (k) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke();
  for (let k = 0; k < 5; k++) {
    const u = 0.36 + k * 0.12; const [x, y] = P(u); const [x2, y2] = P(u + 0.02); const ang = Math.atan2(y2 - y, x2 - x);
    for (const side of [-1, 1]) { c.save(); c.translate(x, y); c.rotate(ang + side * 0.72); c.beginPath(); c.ellipse(13, 0, 14, 6.5, 0, 0, 6.2832); c.fill(); c.restore(); }
  }
  const [tx, ty] = P(1); const [ux, uy] = P(0.98); c.save(); c.translate(tx, ty); c.rotate(Math.atan2(ty - uy, tx - ux)); c.beginPath(); c.ellipse(11, 0, 15, 7, 0, 0, 6.2832); c.fill(); c.restore();
}
// The widest empty place inside the disc on the right of the letter: where a star can sit (the opening of a C, the counter of a D).
function emptySpot(g, drawLetter) {
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, BIG, BIG); g.setTransform(2, 0, 0, 2, 0, 0); drawLetter(g);
  const d = g.getImageData(0, 0, BIG, BIG).data; const on = [];
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) if (d[((y * 8 + 4) * BIG + x * 8 + 4) * 4] > 127) on.push([x * 4 + 2, y * 4 + 2]);
  let best = null;
  for (let y = 40; y <= 216; y += 4) for (let x = 120; x <= 210; x += 4) {
    if (Math.hypot(x - 128, y - 128) > 92) continue;
    let m = 1e9; for (const [px, py] of on) { const q = Math.hypot(px - x, py - y); if (q < m) m = q; }
    m = Math.min(m, 112 - Math.hypot(x - 128, y - 128)); if (!best || m > best.m) best = { x, y, m };
  }
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, BIG, BIG); g.setTransform(2, 0, 0, 2, 0, 0);
  return best;
}
const STYLES = [
  (c, ch) => {                                                                       // a letter in a ring of beads
    for (let k = 0; k < 30; k++) { const a = (k / 30) * 6.2832; dot(c, 128 + Math.cos(a) * 117, 128 + Math.sin(a) * 117, 7.5); }
    ring(c, 98, 7); letter(c, ch, 104, 132, 128, 128);
  },
  (c, ch) => {                                                                       // a letter cut by a wave
    ring(c, 119, 8); ring(c, 103, 4);
    letter(c, ch, 124, 146, 128, 128);
    c.save(); c.strokeStyle = '#000'; c.lineWidth = 12; c.lineCap = 'butt'; c.beginPath();
    for (let x = 16; x <= 240; x += 3) { const y = 134 + 14 * Math.sin(((x - 16) / 224) * 6.2832 * 1.5); if (x === 16) c.moveTo(x, y); else c.lineTo(x, y); }
    c.stroke(); c.restore(); ring(c, 119, 8);
  },
  (c, ch, pool) => {                                                                 // one large letter with a star in its opening
    const draw = (g) => letter(g, ch, 128, 148, 112, 128);
    const spot = emptySpot(pool[1], draw); draw(c);
    if (spot && spot.m > 13) star(c, spot.x, spot.y, Math.min(26, spot.m * 0.92)); else star(c, 128, 38, 14);
    ring(c, 119, 7);
  },
  (c, ch) => {                                                                       // a letter as the negative form in a leaf
    c.save(); c.translate(128, 128); c.rotate(-0.62); c.fillStyle = '#fff';
    c.beginPath(); c.moveTo(-122, 0); c.quadraticCurveTo(0, -172, 122, 0); c.quadraticCurveTo(0, 172, -122, 0); c.fill();
    c.strokeStyle = '#000'; c.lineWidth = 5; c.beginPath(); c.moveTo(-108, 0); c.lineTo(-68, 0); c.moveTo(68, 0); c.lineTo(108, 0); c.stroke();
    c.rotate(0.62); letter(c, ch, 92, 118, 0, 0, false, '#000'); c.restore();
  },
  (c, ch) => {                                                                       // a strong letter between two ears of wheat
    ear(c, -1); ear(c, 1); letter(c, ch, 96, 150, 128, 124);
  },
  (c, ch) => {                                                                       // a letter in a sun of twelve rays
    c.fillStyle = '#fff';
    for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.2832 - 1.5708; c.beginPath(); c.moveTo(128 + Math.cos(a - 0.14) * 103, 128 + Math.sin(a - 0.14) * 103); c.lineTo(128 + Math.cos(a) * 127, 128 + Math.sin(a) * 127); c.lineTo(128 + Math.cos(a + 0.14) * 103, 128 + Math.sin(a + 0.14) * 103); c.fill(); }
    ring(c, 94, 7); letter(c, ch, 100, 134, 128, 128);
  },
  (c, ch) => {                                                                       // a letter in a doorway
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(30, 228); c.lineTo(30, 126); c.arc(128, 126, 98, Math.PI, 0); c.lineTo(226, 228); c.closePath(); c.fill();
    c.strokeStyle = '#000'; c.lineWidth = 4; c.beginPath(); c.moveTo(44, 228); c.lineTo(44, 126); c.arc(128, 126, 84, Math.PI, 0); c.lineTo(212, 228); c.stroke();
    letter(c, ch, 100, 134, 128, 152, false, '#000'); dot(c, 128, 46, 6);
  },
  (c, ch) => {                                                                       // two mirrored letters
    ring(c, 119, 8); dot(c, 128, 32, 7); dot(c, 128, 224, 7);
    letter(c, ch, 70, 128, 128 - 39, 128, false); letter(c, ch, 70, 128, 128 + 39, 128, true);
  },
];

// ---- distance transform (Felzenszwalb), cut in slices so a page never waits for it ----
function edt1(f, d, n, v, z) {
  let k = 0; v[0] = 0; z[0] = -1e30; z[1] = 1e30;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e30;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const dq = q - v[k]; d[q] = dq * dq + f[v[k]]; }
}
function* edt2(src) {
  const N = BIG, g = new Float64Array(N * N), col = new Float64Array(N), d = new Float64Array(N), v = new Int32Array(N), z = new Float64Array(N + 1);
  for (let x = 0; x < N; x++) { for (let y = 0; y < N; y++) col[y] = src[y * N + x]; edt1(col, d, N, v, z); for (let y = 0; y < N; y++) g[y * N + x] = d[y]; }
  yield;
  for (let y = 0; y < N; y++) { const row = g.subarray(y * N, (y + 1) * N); col.set(row); edt1(col, d, N, v, z); row.set(d); }
  yield;
  return g;
}
function* signField(mask) {                                                         // mask: BIG*BIG, 1 where the sign stands; result: CELL*CELL bytes, 128 at the edge
  const a = new Float64Array(BIG * BIG), b = new Float64Array(BIG * BIG);
  for (let i = 0; i < mask.length; i++) { a[i] = mask[i] ? 0 : 1e12; b[i] = mask[i] ? 1e12 : 0; }
  const dOut = yield* edt2(a); const dIn = yield* edt2(b);
  const out = new Uint8Array(CELL * CELL);
  for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
    let s = 0; for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = (2 * y + oy) * BIG + 2 * x + ox; s += Math.sqrt(dIn[i]) - Math.sqrt(dOut[i]); }
    out[y * CELL + x] = clamp(Math.round(128 + ((s / 4 / 2) / (2 * SPREAD)) * 255), 0, 255);
  }
  return out;
}

// ---- the picture: paper, wax and brass ----
const VERT = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }`;
const FRAG = `#version 300 es
precision highp float;
out vec4 oC;
uniform vec2 uRes; uniform float uScale; uniform int uN; uniform int uAA;
uniform vec3 uPaper; uniform float uPLum; uniform float uGloss;
uniform sampler2D uSign;
uniform vec4 uPos[8]; uniform vec4 uHa[8]; uniform vec4 uHp[8];
uniform vec4 uT0[8]; uniform vec4 uT1[8]; uniform vec4 uT2[8];
uniform vec4 uDr[8]; uniform vec4 uFl[8];
uniform vec3 uCa[8]; uniform vec3 uCb[8];
uniform sampler2D uInk; uniform vec3 uInkC; uniform vec3 uTw; uniform vec3 uUnder; uniform vec2 uOff;
uniform vec4 uFa[5]; uniform vec4 uFb[5]; uniform int uNF;
uniform vec4 uStr; uniform vec4 uMk[8]; uniform vec4 uMd[8];
uniform vec4 uS1[8]; uniform vec4 uS2[8]; uniform vec4 uS3[8];
const vec3 LD = vec3(-0.5621, -0.6337, 0.5315);        // towards the lamp: top left, 32 degrees above the paper
const vec3 LP = vec3(-0.5360, -0.6560, 0.5300);        // the small sharp one
const vec2 SD = vec2(0.6620, 0.7495);                  // where shadows fall: lower right

float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1,0)), u.x), mix(hash21(i + vec2(0,1)), hash21(i + vec2(1,1)), u.x), u.y); }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float cone(vec2 p, vec2 a, vec2 b, float ra, float rb){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h) - mix(ra, rb, h); }
float edgeProf(float x, float w){ float t = clamp(x / w, 0.0, 1.0); return sqrt(max(1.0 - (1.0 - t) * (1.0 - t), 0.0)); }

float bodyR(vec2 q, int i){
  float r = length(q); float th = atan(q.y, q.x + 1e-5);
  vec4 ha = uHa[i]; vec4 hp = uHp[i];
  float rb = 1.0 + ha.x * cos(2.0 * th + hp.x) + ha.y * cos(3.0 * th + hp.y) + ha.z * cos(4.0 * th + hp.z) + ha.w * cos(5.0 * th + hp.w) + 0.011 * sin(7.0 * th + hp.x * 2.7);
  return r - rb;
}
float bodyD(vec2 q, int i){
  float d = bodyR(q, i);
  vec4 t = uT0[i]; if (t.w > 0.0) d = smin(d, cone(q, t.xy * 0.55, t.xy * (1.0 + t.z), t.w * 1.2, t.w * 1.2), 0.3);
  t = uT1[i];      if (t.w > 0.0) d = smin(d, cone(q, t.xy * 0.55, t.xy * (1.0 + t.z), t.w * 1.2, t.w * 1.2), 0.3);
  t = uT2[i];      if (t.w > 0.0) d = smin(d, cone(q, t.xy * 0.55, t.xy * (1.0 + t.z), t.w * 1.2, t.w * 1.2), 0.3);
  return d;
}
float dropD(vec2 q, int i){
  vec4 s = uDr[i]; vec2 u = s.xy; vec2 p = q - u * s.z;
  return length(vec2(dot(p, u) / 1.4, dot(p, vec2(-u.y, u.x)))) - s.w;
}
float signD(vec2 sq, int i){
  if (abs(sq.x) >= 1.0 || abs(sq.y) >= 1.0) return -1.0;
  vec2 cell = vec2(float(i & 3), float(i >> 2));
  vec2 uv = (cell + sq * 0.5 + 0.5) / vec2(4.0, 2.0);
  return (texture(uSign, uv).r - 0.5) * 2.0 * (${SPREAD}.0 / 128.0);
}
float strDist(vec2 P){ float f = uStr.x + uStr.y * P.x + uStr.z * P.x * P.x; float fp = uStr.y + 2.0 * uStr.z * P.x; return (P.y - f) / sqrt(1.0 + fp * fp); }
float sealR(int i){ return uPos[i].z * uS3[i].y; }
float crackM(vec2 q, int i, float aa){
  vec4 mk = uMk[i]; if (mk.x <= 0.0) return 0.0;
  vec4 md = uMd[i]; vec4 f = uFl[i];
  vec2 qc = q - f.xy; float rc = length(qc); float ac = atan(qc.y, qc.x + 1e-5);
  float w = max(0.0085, aa * 1.4); float cm = 0.0;
  for (int k = 0; k < 5; k++) {
    float fk = float(k);
    float a0 = md.y + fk * 1.2566 + (hash21(vec2(fk, md.x)) - 0.5);
    float jit = 0.14 * (vn(vec2(rc * 5.0, fk * 3.1 + md.x)) - 0.5) + 0.05 * (vn(vec2(rc * 17.0, fk * 1.7 + md.x)) - 0.5);
    float da = ac - a0 - jit; da = atan(sin(da), cos(da));
    float dp = abs(da) * rc;
    float r0 = f.z * 0.97; float r1 = 0.88 + 0.30 * hash21(vec2(fk + 7.0, md.x));
    cm = max(cm, exp(-(dp / w) * (dp / w)) * smoothstep(r0, r0 + 0.05, rc) * (1.0 - smoothstep(r1 - 0.14, r1, rc)));
  }
  return cm;
}
float waxH(vec2 q, int i, float aa, out float fl){
  vec4 s1 = uS1[i]; vec4 s2 = uS2[i]; float T = s1.x; float P = s1.y;
  vec4 mk = uMk[i]; vec2 sdir = uMd[i].zw;
  float d = bodyD(q, i) - s2.w; float x = -d;
  float ew = 0.13 * (1.0 + 0.4 * T);
  float Hm = 0.20 * (1.0 + 0.5 * P);
  float x0 = -(bodyR(q, i) - s2.w);
  float top = Hm * edgeProf(x, ew) + 0.05 * (1.0 + P) * exp(-((x0 - 0.16) / 0.10) * ((x0 - 0.16) / 0.10));
  vec4 f = uFl[i]; vec2 qf = q - f.xy;
  if (mk.z > 0.0) qf -= sdir * dot(qf, sdir) * 0.13 * mk.z;                  // the stamp was pulled away too early: the floor is dragged long
  float rr = length(qf); float th = atan(qf.y, qf.x + 1e-5);
  float rf = f.z * (1.0 + 0.012 * sin(5.0 * th + f.w) + 0.007 * sin(9.0 * th + f.w * 2.3));
  float ww = max(0.010, aa * 1.3) * (1.0 + 14.0 * T);
  fl = 1.0 - smoothstep(rf - ww, rf + ww, rr);
  float k = clamp(rr / rf, 0.0, 1.0);
  float hf = 0.085 + 0.011 * (sin(q.x * 4.1 + f.w) + sin(q.y * 3.3 + f.w * 1.7) + sin((q.x + q.y) * 2.7 + f.w * 0.6)) + s2.z * 0.14 * pow(max(1.0 - k * k, 0.0), 1.5);
  float h = mix(top, hf, fl);
  float c = cos(uPos[i].w), s = sin(uPos[i].w);
  vec2 sq = vec2(c * qf.x + s * qf.y, -s * qf.x + c * qf.y) / (rf * 0.92);
  float sd;
  if (mk.z > 0.0) {                                                          // the sign is dragged along the pull
    vec2 dd = vec2(c * sdir.x + s * sdir.y, -s * sdir.x + c * sdir.y) * mk.z * 0.20;
    sd = 0.0; for (int j = 0; j < 6; j++) sd += signD(sq + dd * (float(j) / 5.0), i);
    sd = sd / 6.0 * (rf * 0.92);
  } else sd = signD(sq, i) * (rf * 0.92);
  float rw = max(0.007, aa * 1.2) + 0.045 * s2.y + 0.035 * mk.z;
  float tt = clamp((sd + rw) / (rw + 0.05), 0.0, 1.0);                       // a rounded ridge: it climbs over a twentieth of the seal
  h += 0.072 * s2.x * (1.0 - 0.3 * mk.z) * sin(tt * 1.5708) * fl;
  float dd2 = dropD(q, i); float sz = uDr[i].w;
  if (dd2 < 0.0) h = max(h, sz * 0.9 * edgeProf(-dd2, sz));
  if (mk.z > 0.0) {
    vec2 qd = q - (f.xy + sdir * f.z * 1.10); float dpk = length(vec2(dot(qd, sdir) / 1.9, dot(qd, vec2(-sdir.y, sdir.x))));
    h += 0.11 * mk.z * exp(-(dpk / 0.17) * (dpk / 0.17)) * smoothstep(0.0, 0.03, top);   // wax lifted with the stamp
    float along = dot(q - f.xy, sdir); float across = dot(q - f.xy, vec2(-sdir.y, sdir.x));
    h += 0.004 * mk.z * sin(across * 38.0 + f.w * 3.0) * smoothstep(-0.3, 0.5, along) * fl;     // streaks where it slid
  }
  if (mk.x > 0.0) h -= 0.075 * crackM(q, i, aa) * smoothstep(0.0, 0.05, h);
  if (mk.y > 0.5) {                                                          // a thread pressed into the wax
    float R = sealR(i); float rt = uStr.w / R; float dt = abs(strDist(uPos[i].xy + q * R)) / R;
    float gv = 1.0 - smoothstep(rt, rt * 2.8, dt); float cord = sqrt(max(1.0 - (dt / rt) * (dt / rt), 0.0));
    h += -0.9 * rt * gv + rt * 0.95 * cord;
  }
  return h;
}
float stampSh(vec2 q, int i){
  float z = uS1[i].z; float al = uS3[i].x; if (al < 0.003) return 0.0;
  vec4 f = uFl[i]; float rs = f.z * 1.12; vec2 cs = f.xy + SD * (z * 0.60 + 0.02);
  float soft = 0.02 + 0.32 * z; float d = length(q - cs) - rs;
  return al * 0.8 / (1.0 + 1.2 * z) * (1.0 - smoothstep(-soft, soft, d));
}
vec3 shadeWax(vec2 q, int i, float aa){
  float fl, f1, f2, f3;
  float h0 = waxH(q, i, aa, fl);
  float e = aa * 0.5;
  float hx = waxH(q + vec2(e, 0.0), i, aa, f1);
  float hy = waxH(q + vec2(0.0, e), i, aa, f2);
  vec3 n = normalize(vec3(-(hx - h0) / e, -(hy - h0) / e, 1.0));
  float gr = length(vec2(hx - h0, hy - h0)) / e;
  vec2 ld = normalize(LD.xy); float tanE = LD.z / length(LD.xy); float sh = 0.0;
  float sk = 0.03;
  for (int k = 0; k < 4; k++) {
    float hk = waxH(q + ld * sk, i, aa, f3);
    sh = max(sh, smoothstep(0.0, 0.025, hk - h0 - sk * tanE));
    sk = sk * 1.7;
  }
  float ss = stampSh(q, i);
  float lampOn = (1.0 - sh) * (1.0 - 0.85 * ss);
  float t = clamp(h0 / 0.22, 0.0, 1.0);
  vec4 f = uFl[i];
  t = mix(t, 0.95, fl);
  vec3 deep = uCa[i]; vec3 thin = uCb[i];
  float hot = max(uS1[i].x, 0.28 * uS3[i].z);
  vec3 alb = mix(thin, deep, 0.35 + 0.65 * smoothstep(0.02, 0.7, t));
  alb = mix(alb, alb * 1.22 + thin * 0.24, hot * 0.85);
  vec4 mk = uMk[i]; float cm = crackM(q, i, aa); alb *= 1.0 - 0.55 * cm;
  float cordM = 0.0;
  if (mk.y > 0.5) {
    float R = sealR(i); float rt = uStr.w / R; float dtq = strDist(uPos[i].xy + q * R) / R;
    cordM = 1.0 - smoothstep(rt * 0.85, rt * 1.05, abs(dtq));
    float tw = 0.5 + 0.5 * sin(((uPos[i].x + q.x * R) * 0.95 + dtq * R * 1.6) * 6.2832 / (uStr.w * 3.0));
    alb = mix(alb, uTw * (0.55 + 0.45 * tw), cordM);
  }
  float ndl = dot(n, LD);
  float wrap = clamp((ndl + 0.2) / 1.2, 0.0, 1.0);
  float ao = 1.0 - 0.6 * fl * (1.0 - smoothstep(0.0, 0.2, f.z - length(q - f.xy)));
  vec3 amb = uPaper * 0.34 * (0.5 + 0.5 * n.z) * ao;
  vec3 c = alb * (amb + vec3(1.0, 0.88, 0.72) * 1.9 * wrap * lampOn);
  c += thin * 0.2 * (1.0 - smoothstep(0.0, 0.45, t)) * (0.35 + 0.65 * lampOn);
  vec3 r = vec3(2.0 * n.x * n.z, 2.0 * n.y * n.z, 2.0 * n.z * n.z - 1.0);
  float a = dot(r, LD);
  float F = 0.05 + 0.95 * pow(1.0 - n.z, 5.0);
  float gl = uGloss * mk.w * (1.0 - 0.85 * cordM) * (1.0 - 0.5 * cm) * (1.0 + 0.9 * hot) * (1.0 - smoothstep(mix(1.2, 0.8, fl), mix(2.4, 1.5, fl), gr));
  float broad = smoothstep(0.88, 0.985, a) * 14.0 + pow(max(a, 0.0), 22.0) * 3.0;
  float sharp = smoothstep(0.9988, 0.99985, dot(r, LP)) * 60.0;
  broad *= mix(1.0, 0.6, fl); sharp *= mix(1.0, 0.45, fl) * smoothstep(0.55, 0.8, n.z); broad *= smoothstep(0.3, 0.6, n.z);
  c += vec3(1.0, 0.94, 0.84) * (broad + sharp) * F * gl * lampOn;
  c += uPaper * 0.16 * F * (0.4 + 0.6 * ao);
  vec2 fq = (q - f.xy) / f.z; float side = dot(fq, ld);
  c *= 1.0 + fl * 0.14 * side;
  float band = exp(-((side - 0.3) / 0.35) * ((side - 0.3) / 0.35));
  c += vec3(1.0, 0.93, 0.84) * fl * 0.07 * band * lampOn;
  float dk = 1.0 - smoothstep(0.02, 0.22, dot(deep, vec3(0.3, 0.5, 0.2)));
  c += vec3(0.42, 0.44, 0.52) * dk * fl * 0.5 * pow(clamp(ndl - LD.z + 0.05, 0.0, 1.0), 1.3) * lampOn;   // black wax shows its relief by what it mirrors, not by its colour
  vec2 nd = normalize(n.xy + vec2(1e-4)); float ndl2 = dot(nd, ld);
  float edgeW = smoothstep(0.25, 0.7, 1.0 - n.z) * (1.0 - fl) * (1.0 - smoothstep(1.4, 2.6, gr));
  c += vec3(0.20, 0.26, 0.40) * dk * (0.55 * pow(max(ndl2, 0.0), 2.0) + 0.18 * pow(max(-ndl2, 0.0), 2.0)) * edgeW;
  return c;
}
vec4 stampShade(vec2 q, int i, float aa){
  float z = uS1[i].z; float al = uS3[i].x; if (al < 0.003) return vec4(0.0);
  vec4 f = uFl[i]; float k = 1.0 + 0.55 * z; float rst = f.z * 1.12 * k;
  vec2 sp = (q - f.xy) / rst; float rho = length(sp);
  float ppu = rst / aa;
  float blur = 0.004 + 0.05 * z + 1.0 / ppu;
  float cov = 1.0 - smoothstep(1.0 - blur, 1.0 + blur, rho);
  if (cov < 0.002) return vec4(0.0);
  vec2 rad = sp / max(rho, 1e-4); vec2 tg = vec2(-rad.y, rad.x);
  float ph = atan(sp.y, sp.x + 1e-5);
  vec3 nn = vec3(0.0, 0.0, 1.0); float face = 0.0; float groove = 1.0;
  if (rho > 0.93) {
    float per = 6.2832 * rho * ppu / 72.0; float amp = clamp((per - 1.4) / 2.6, 0.0, 1.0);
    nn.xy += -tg * sin(ph * 72.0) * 1.0 * amp;
    nn.xy += rad * 1.3 * smoothstep(0.985, 1.0, rho);
  } else if (rho > 0.895) {
    nn.xy = rad * 0.9;
  } else if (rho > 0.315) {
    face = 1.0;
    float per = 2.2; float amp = clamp((per * 1.5 - 1.0) / 2.0, 0.0, 1.0);
    float g = sin(rho * ppu * (6.2832 / 2.2) + hash21(vec2(floor(rho * ppu / 2.2), 3.0)) * 6.0);
    nn.xy += rad * 0.07 * g * amp; groove = 0.8 + 0.4 * hash21(vec2(floor(rho * ppu / 2.2), 7.0));
  } else if (rho > 0.27) {
    nn.xy = rad * 1.1;
  } else {
    vec2 u = sp / 0.27; nn = normalize(vec3(u * 0.9, sqrt(max(1.0 - dot(u, u) * 0.81, 0.05))));
  }
  nn = normalize(nn);
  vec3 r = vec3(2.0 * nn.x * nn.z, 2.0 * nn.y * nn.z, 2.0 * nn.z * nn.z - 1.0);
  float a = dot(r, LD);
  float env = 0.20 + 0.07 * (r.z * 0.5 + 0.5) + smoothstep(0.86, 0.985, a) * 1.5 + pow(max(a, 0.0), 8.0) * 0.14 + smoothstep(0.9985, 0.9999, dot(r, LP)) * 9.0;
  vec3 brass = vec3(0.82, 0.45, 0.095);
  vec2 l2 = normalize(LD.xy);
  float wedge = pow(abs(dot(rad, l2)), 5.0) * smoothstep(0.35, 0.92, rho) * (0.4 + 0.6 * max(dot(rad, l2), 0.0)) * face;
  vec3 c = brass * (env * 1.0 + wedge * 3.4 * groove);
  float ndl = max(dot(nn, LD), 0.0);
  c += brass * 0.10 * ndl;
  float film = uS1[i].w * smoothstep(0.84, 0.92, rho) * (0.45 + 0.55 * vn(vec2(ph * 5.0, 2.0 + float(i))));
  vec3 wc = uCb[i] * (0.35 + 1.5 * max(dot(nn, LD), 0.0)) + vec3(0.2) * pow(max(a, 0.0), 6.0);
  c = mix(c, wc, clamp(film, 0.0, 0.92));
  return vec4(c, cov * al);
}
float noiseH(vec2 P){ return 0.55 * (0.50 * vn(P * 0.85) + 0.30 * vn(P * 1.9 + 3.0) + 0.22 * vn(vec2(P.x * 0.22, P.y * 1.5) + 9.0) + 0.16 * vn(P * 0.33 + 5.0)); }
float creaseAt(float s, vec4 b){
  float r = sqrt(s * s + b.z * b.z) / b.y;
  return 1.9 * b.x * b.y * r * inversesqrt(1.0 + r * r) + 0.85 * max(1.0 - abs(s) / 2.0, 0.0);
}
vec3 paper(vec2 P, out float lit){
  float h0 = noiseH(P); float hx = noiseH(P + vec2(0.7, 0.0)); float hy = noiseH(P + vec2(0.0, 0.7));
  float fibre = 0.0;
  for (int k = 0; k < 5; k++) {
    if (k >= uNF) break;
    vec4 a = uFa[k]; vec4 b = uFb[k];
    vec2 d = a.zw - a.xy; float L = length(d); d /= L; vec2 n = vec2(-d.y, d.x);
    vec2 pp = P - a.xy; float s0 = dot(pp, n);
    if (abs(s0) > b.y * 2.6) continue;
    float t = dot(pp, d); float fk = float(k);
    float s = s0 + 1.6 * sin(t * 0.011 + fk * 5.0) + 0.9 * sin(t * 0.047 + fk * 2.0);
    float e = smoothstep(0.0, L * b.w, t) * (1.0 - smoothstep(L * (1.0 - b.w), L, t));
    h0 += e * creaseAt(s, b); hx += e * creaseAt(s + 0.7 * n.x, b); hy += e * creaseAt(s + 0.7 * n.y, b);
    fibre = max(fibre, e * exp(-(s / 1.5) * (s / 1.5)));
  }
  vec3 n = normalize(vec3(-(hx - h0) * 0.75, -(hy - h0) * 0.75, 1.0));
  lit = dot(n, LD) / LD.z;
  float mottle = 0.985 + 0.03 * vn(P / 300.0 + 11.0);
  return uPaper * lit * mottle * (1.0 + 0.16 * fibre);
}
vec3 cordCol(vec2 P, float ds, float rs){
  float t = clamp(ds / rs, -1.0, 1.0);
  float fp = uStr.y + 2.0 * uStr.z * P.x; vec2 m = vec2(-fp, 1.0) / sqrt(1.0 + fp * fp);
  vec3 n = normalize(vec3(m * t, sqrt(max(1.0 - t * t, 0.02))));
  float lt = clamp(dot(n, LD) / LD.z, 0.0, 1.6);
  float u = P.x * sqrt(1.0 + uStr.y * uStr.y);
  float tw = 0.5 + 0.5 * sin((u + t * rs * 1.6) * 6.2832 / (rs * 3.0));
  float fib = 0.85 + 0.3 * vn(vec2(u * 0.7, t * 3.0));
  return uTw * (0.50 + 0.50 * tw) * fib * (0.30 + 0.85 * lt);
}
void main(){
  vec2 P = vec2(gl_FragCoord.x, uRes.y * uScale - gl_FragCoord.y) / uScale;
  float lit;
  vec3 col = paper(P, lit);
  vec4 ik = texture(uInk, P / uRes);
  vec4 ik2 = texture(uInk, (P - uOff) / uRes);
  float under = smoothstep(0.40, 0.60, ik2.a + 0.2 * (vn(P * 0.8 + 1.0) - 0.5)) * step(0.5, ik2.g) * (0.86 + 0.14 * vn(P * 0.03 + 2.0));
  col = mix(col, uUnder * lit, clamp(under, 0.0, 1.0) * 0.92);
  float ia = smoothstep(0.40, 0.60, ik.a + 0.22 * (vn(P * 0.9 + 6.0) - 0.5));
  col = mix(col, uInkC * lit * (0.93 + 0.07 * vn(P * 0.02 + 8.0)), clamp(ia, 0.0, 1.0));
  float rs = uStr.w;
  if (rs > 0.0) {
    float sh = strDist(P - SD * rs * 1.2);
    col *= 1.0 - 0.34 * (1.0 - smoothstep(rs * 0.4, rs * 2.4 + 1.0, abs(sh)));
    float ds = strDist(P);
    float cv = 1.0 - smoothstep(rs - 0.6, rs + 0.6, abs(ds));
    if (cv > 0.0) col = mix(col, cordCol(P, ds, rs), cv);
  }
  vec3 mul = vec3(1.0);
  for (int i = 0; i < 8; i++) {
    if (i >= uN) break;
    if (uS3[i].w < 0.01) continue;
    float R = uPos[i].z * uS3[i].y; vec2 q = (P - uPos[i].xy) / R;
    if (dot(q, q) > 7.0) continue;
    float ex = uS3[i].w;
    float dB = bodyD(q, i) - uS2[i].w; float dD = dropD(q, i);
    float d0 = min(dB, dD);
    float px = 1.0 / R;
    float C = 1.0 - smoothstep(0.0, 3.5 * px, d0);
    float T1 = 1.0 - smoothstep(-0.02, 0.06, min(bodyD(q - SD * 0.05, i) - uS2[i].w, dropD(q - SD * 0.03, i)));
    float T2 = 1.0 - smoothstep(-0.06, 0.14, bodyD(q - SD * 0.12, i) - uS2[i].w);
    float T3 = 1.0 - smoothstep(-0.14, 0.26, bodyD(q - SD * 0.24, i) - uS2[i].w);
    float S = 1.0 - (1.0 - 0.6 * C) * (1.0 - 0.55 * T1) * (1.0 - 0.4 * T2) * (1.0 - 0.22 * T3);
    mul *= mix(vec3(1.0), vec3(0.22, 0.26, 0.35), clamp(S * ex, 0.0, 1.0) * 0.86);
    mul *= 1.0 - 0.75 * stampSh(q, i);
  }
  col *= mul;
  for (int i = 0; i < 8; i++) {
    if (i >= uN) break;
    if (uS3[i].w < 0.01) continue;
    float R = uPos[i].z * uS3[i].y; vec2 q = (P - uPos[i].xy) / R;
    if (dot(q, q) > 3.4) continue;
    float aa = 1.0 / R;
    float dAll = min(bodyD(q, i) - uS2[i].w, dropD(q, i));
    float cov = 1.0 - smoothstep(-aa, aa, dAll);
    if (cov > 0.002) {
      vec3 w;
      if (uAA > 1) {                                       // at rest every pixel is looked at four times, or a highlight on a thin edge falls apart into dots
        vec3 sum = vec3(0.0); float k = 1.0 / (R * uScale);
        sum += 1.0 - exp(-1.3 * shadeWax(q + vec2(-0.375, -0.125) * k, i, aa)); sum += 1.0 - exp(-1.3 * shadeWax(q + vec2(0.125, -0.375) * k, i, aa));
        sum += 1.0 - exp(-1.3 * shadeWax(q + vec2(0.375, 0.125) * k, i, aa)); sum += 1.0 - exp(-1.3 * shadeWax(q + vec2(-0.125, 0.375) * k, i, aa));
        w = -log(max(1.0 - sum * 0.25, vec3(0.004))) / 1.3;
      } else w = shadeWax(q, i, aa);
      col = mix(col, w, cov * clamp(uS3[i].w, 0.0, 1.0));
    }
  }
  for (int i = 0; i < 8; i++) {
    if (i >= uN) break;
    if (uS3[i].w < 0.01) continue;
    float R = uPos[i].z * uS3[i].y; vec2 q = (P - uPos[i].xy) / R;
    if (dot(q, q) > 3.4) continue;
    vec4 s = stampShade(q, i, 1.0 / R);
    col = mix(col, s.rgb, s.a);
  }
  vec3 o = 1.0 - exp(-1.3 * col);
  o = pow(o, vec3(1.0 / 2.2));
  o += (hash21(gl_FragCoord.xy) - 0.5) / 255.0;
  oC = vec4(o, 1.0);
}`;

// ---- the part ----
export function mount(root, options = {}) {
  let o = { names: DEFAULT_NAMES.join(', '), wax: 'Mixed', ...options };
  const firstCanvas = root.querySelector('.mt-wax-seals__paper');
  const canvas = firstCanvas.cloneNode(false);        // a context cannot be had twice from one canvas: every mount draws on a fresh one
  firstCanvas.replaceWith(canvas);
  const list = root.querySelector('.mt-wax-seals__list');
  const head = root.querySelector('.mt-wax-seals__head');
  const picture = root.querySelector('.mt-wax-seals__own');
  const live = root.querySelector('.mt-wax-seals__live');
  const titleEl = root.querySelector('.mt-wax-seals__title'); const textEl = root.querySelector('.mt-wax-seals__text');
  const inkCanvas = document.createElement('canvas'); const inkG = inkCanvas.getContext('2d'); let inkTex = null;
  let inkRgb = [16, 24, 32];
  const sampleSrc = picture ? picture.src : '';        // the sample key: only another picture takes the first seal
  const original = Array.from(list.children).map((n) => n.cloneNode(true));
  const off = new AbortController();
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) root.setAttribute('data-flat', '');

  let seals = []; let W = 0; let H = 0; let scale = 1; let ground = [37, 16, 40]; let ready = false; let seen = false; let started = false;
  let frameId = 0; let last = 0; let dirty = true; let destroyed = false; let signJob = null; let signGen = 0;
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });

  // names -> list of strings, four to eight
  const namesOf = () => {
    const raw = String(o.names ?? '').split(/[,\n]/).map((s) => s.trim()).filter(Boolean).slice(0, 8);
    for (let i = 0; raw.length < 4; i++) raw.push(SPARE[i]);
    return raw;
  };
  const waxOf = (i) => (o.wax && o.wax !== 'Mixed' && WAX[o.wax] ? o.wax : MIXED[i % MIXED.length]);

  function colours(s) {
    const name = waxOf(s.i); const hex = WAX[name]; const c = lin(hexRgb(hex)).map((v) => v);
    if (name === 'Black') { s.deep = [0.012, 0.011, 0.014].map(inv); s.thin = [0.09, 0.035, 0.03].map(inv); }
    else if (name === 'Bone') { s.deep = c.map((v, k) => inv(v * [0.74, 0.70, 0.62][k])); s.thin = c.map((v, k) => inv(v * 1.1 + [0.07, 0.04, 0.0][k])); }
    else { s.deep = c.map((v) => inv(v * 0.8)); s.thin = c.map((v, k) => inv(Math.min(0.98, v * 1.75 + [0.07, 0.035, 0.0][k]))); }
    s.hex = hex;
  }
  function shape(s) {
    const r = seeded(s.i * 7919 + 131);
    const big = 0.4 + 0.6 * r();
    s.ha = [0.03 + 0.03 * r(), 0.035 + 0.035 * big, 0.02 + 0.016 * r(), 0.012 + 0.014 * r()];
    s.hp = [r() * 6.28, r() * 6.28, r() * 6.28, r() * 6.28];
    const count = 2 + (r() < 0.5 ? 1 : 0); const t = [];
    const lo = 0.25 + r() * 0.5;                                  // wax runs down the paper: the tongues lie in the lower half
    for (let k = 0; k < 3; k++) {
      if (k >= count) { t.push([1, 0, 0, 0.0, 0]); continue; }
      const a = lo + ((k + 0.25 + 0.5 * r()) / count) * 2.3;
      t.push([Math.cos(a), Math.sin(a), 0.06 + 0.11 * r(), 0.125 + 0.045 * r(), a]);
    }
    s.tg = t;
    let a = 0.8 + (r() - 0.5) * 1.6; for (let g = 0; g < 12; g++) { if (t.every((q, k) => k >= count || Math.abs(Math.atan2(Math.sin(a - q[4]), Math.cos(a - q[4]))) > 0.55)) break; a += 0.6; }
    s.drop = [Math.cos(a), Math.sin(a), 1.3 + 0.2 * r(), 0.06 + 0.035 * r()];
    s.floor = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.06, 0.64 + 0.06 * r(), r() * 6.28];
    s.rot = (r() - 0.5) * 0.4;
  }

  // ---- the signs ----
  const pool = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = c.height = BIG; const g = c.getContext('2d', { willReadFrequently: true }); g.setTransform(2, 0, 0, 2, 0, 0); return g; });
  const maskOfMain = () => { const d = pool[0].getImageData(0, 0, BIG, BIG).data; const m = new Uint8Array(BIG * BIG); for (let i = 0; i < m.length; i++) m[i] = d[i * 4] > 127 ? 1 : 0; return m; };
  function drawMask(s) {
    const g = pool[0]; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, BIG, BIG); g.setTransform(2, 0, 0, 2, 0, 0);
    const mine = s.i === 0 && picture && picture.src !== sampleSrc && picture.complete && picture.naturalWidth > 0;
    if (mine) {
      const w = picture.naturalWidth, h = picture.naturalHeight, k = Math.min(190 / w, 190 / h);
      const t = pool[1]; t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, BIG, BIG); t.setTransform(2, 0, 0, 2, 0, 0);
      try {
        t.drawImage(picture, 128 - (w * k) / 2, 128 - (h * k) / 2, w * k, h * k);
        const d = t.getImageData(0, 0, BIG, BIG).data; const m = new Uint8Array(BIG * BIG);
        for (let i = 0; i < m.length; i++) m[i] = (d[i * 4 + 3] / 255) * (1 - (0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]) / 255) > 0.5 ? 1 : 0;
        return m;
      } catch { /* a picture from another address that does not allow it: the letter stays */ }
    }
    STYLES[s.i % STYLES.length](g, s.ch, pool);
    return maskOfMain();
  }
  function* signsJob(gen) {
    for (const s of seals.slice()) {
      if (gen !== signGen || destroyed) return;
      const field = yield* signField(drawMask(s));
      if (gen !== signGen || destroyed) return;
      s.field = field; s.hasSign = true; upload(s);
      yield;
    }
    dirty = true; kick();
  }
  function upload(s) {
    if (!gl || !atlas || !s.field) return;
    gl.bindTexture(gl.TEXTURE_2D, atlas); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, (s.i & 3) * CELL, (s.i >> 2) * CELL, CELL, CELL, gl.RED, gl.UNSIGNED_BYTE, s.field); dirty = true;
  }
  function startSigns() {
    signGen++; if (!program) return; const gen = signGen; signJob = signsJob(gen);
    const step = () => { if (gen !== signGen || destroyed || !signJob) return; const t0 = performance.now(); let r; do { r = signJob.next(); } while (!r.done && performance.now() - t0 < 6); if (!r.done) requestAnimationFrame(step); else { signJob = null; dirty = true; kick(); } };
    requestAnimationFrame(step);
  }
  const needFace = () => { const text = seals.map((s) => s.ch).join('') + 'ABC'; const face = `700 100px ${FACE}`; if (document.fonts && !document.fonts.check(face, text)) document.fonts.load(face, text).then(() => { if (!destroyed) startSigns(); }); };

  // ---- the shader ----
  let program = null; let atlas = null; let vao = null; let U = {}; let buf = null;
  if (gl) {
    const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return x; };
    program = gl.createProgram(); const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(program, vs); gl.attachShader(program, fs); gl.bindAttribLocation(program, 0, 'p'); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { root.setAttribute('data-flat', ''); program = null; }
    else {
      for (const n of ['uRes', 'uScale', 'uN', 'uAA', 'uPaper', 'uPLum', 'uGloss', 'uSign', 'uPos', 'uHa', 'uHp', 'uT0', 'uT1', 'uT2', 'uDr', 'uFl', 'uCa', 'uCb', 'uS1', 'uS2', 'uS3', 'uInk', 'uInkC', 'uTw', 'uFa', 'uFb', 'uNF', 'uStr', 'uMk', 'uMd', 'uUnder', 'uOff']) U[n] = gl.getUniformLocation(program, n);
      vao = gl.createVertexArray(); gl.bindVertexArray(vao); buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      atlas = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, atlas);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, CELL * 4, CELL * 2, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array(CELL * 4 * CELL * 2));
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      inkTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, inkTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.activeTexture(gl.TEXTURE0);
    }
  }

  // ---- the movement of one seal, seconds from the press ----
  function pose(s) {
    const t = s.t;
    if (t === null) return { T: 0, P: 0, z: 1, cling: 0, sign: 1, soft: 0.1, pull: 0, grow: 0, stampA: 0, scale: 1, ex: 1 };
    if (t < 0) return { T: 0, P: 0, z: 1, cling: 0, sign: 0, soft: 0, pull: 0, grow: 0, stampA: 0, scale: 0.55, ex: 0 };
    if (s.calm) {
      const x = clamp(t / 0.15, 0, 1); return { T: Math.sin(x * Math.PI) * 0.55, P: 0, z: 1, cling: 0, sign: 1, soft: 0.1 + Math.sin(x * Math.PI) * 0.6, pull: 0, grow: 0, stampA: 0, scale: 1, ex: 1 };
    }
    const melt = sm(0, 0.28, t);
    const T = t < 1.12 ? s.T0 + (1 - s.T0) * melt : 1 - Math.pow(sm(1.12, 1.6, t), 0.85);
    let z; if (t < 0.16) z = 1; else if (t < 0.72) z = 1 - Math.pow((t - 0.16) / 0.56, 2.5); else if (t < 0.86) z = 0; else if (t < 1.12) z = 0.085 * Math.pow(sm(0.86, 1.12, t), 1.4); else { const x = Math.min(1, (t - 1.12) / 0.2); z = 0.085 + 0.915 * (1 - Math.pow(1 - x, 3)); }
    const stampA = sm(0.16, 0.34, t) * (1 - sm(1.18, 1.34, t));
    const press = sm(0.72, 0.8, t);
    const P = press * (t < 1.12 ? 1 - 0.5 * sm(0.86, 1.12, t) : 0.5 * (1 - sm(1.12, 1.5, t)));
    const pull = t < 0.88 ? 0 : t < 1.12 ? sm(0.88, 1.12, t) : Math.exp(-(t - 1.12) * 13) * Math.cos((t - 1.12) * 34);
    const cling = t < 0.84 ? 0 : t < 1.12 ? sm(0.84, 1.0, t) : 1 - sm(1.12, 1.24, t);
    const old = s.sign0 * (1 - sm(0.02, 0.3, t));
    const fresh = sm(1.12, 1.26, t) * (1 + 0.3 * (1 - sm(1.12, 1.6, t)));
    const sign = t < 1.12 ? (s.intro ? 0 : old) : fresh;
    const soft = t < 1.12 ? melt : 0.1 * sm(1.3, 1.6, t);
    const intro = s.intro ? 0.55 + 0.45 * sm(0, 0.28, t) : 1;
    return { T, P, z, cling, sign, soft, pull, grow: 0.05 * P, stampA, scale: intro, ex: s.intro ? sm(0, 0.1, t) : 1 };
  }

  // ---- arranging: the seals lie along the string and the fold, and the words are printed round them ----
  const quadFit = (p) => {
    const [[x0, y0], [x1, y1], [x2, y2]] = p; const d0 = (x0 - x1) * (x0 - x2), d1 = (x1 - x0) * (x1 - x2), d2 = (x2 - x0) * (x2 - x1);
    const a0 = y0 / d0, a1 = y1 / d1, a2 = y2 / d2;
    return [a0 * x1 * x2 + a1 * x0 * x2 + a2 * x0 * x1, -(a0 * (x1 + x2) + a1 * (x0 + x2) + a2 * (x0 + x1)), a0 + a1 + a2];
  };
  let geo = { string: [0, 0, 0, 2], creases: new Float32Array(40) };
  function arrange() {
    const n = seals.length; const narrow = W < 560; const L = narrow ? TALL : WIDE; const set = L.seals[n];
    const X = (x) => (x / L.box[0]) * W, Y = (y) => (y / L.box[1]) * H;
    const unit = narrow ? W : Math.min(H, W / 1.6) * (1 + 0.17 * sm(1.7, 2.2, W / H));
    const qd = quadFit(L.string); const foldAt = (y) => { const [[x0, y0], [x1, y1]] = L.fold; return x0 + ((y - y0) / (y1 - y0)) * (x1 - x0); };
    const items = set.map((e) => {
      const line = e[3]; let dx; let dy;
      if (line === 's') { dx = e[0]; dy = qd[0] + qd[1] * dx + qd[2] * dx * dx + e[1]; } else if (line === 'h') { const [[x0, y0], [x1, y1]] = L.fold; dx = e[0]; dy = y0 + ((dx - x0) / (x1 - x0)) * (y1 - y0) + e[1]; } else { dy = e[0]; dx = foldAt(dy) + e[1]; }
      return { x: X(dx), y: Y(dy), r: Math.max(20, e[2] * unit), make: e[4] || null };
    });
    for (let pass = 0; pass < 40; pass++) {                                  // whatever a long list or a small box squeezes together is pushed apart
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const A = items[a], B = items[b]; const dx = B.x - A.x, dy = B.y - A.y; const d = Math.hypot(dx, dy) || 1; const need = (A.r + B.r) * 1.06 + 5;
        if (d < need) { const k = need - d; if (a === 0) { B.x += (dx / d) * k; B.y += (dy / d) * k; } else { A.x -= (dx / d) * k / 2; A.y -= (dy / d) * k / 2; B.x += (dx / d) * k / 2; B.y += (dy / d) * k / 2; } }
      }
      for (let k = 1; k < n; k++) { const it = items[k]; const m = it.r * 1.1 + 4; it.x = clamp(it.x, m, Math.max(m, W - m)); it.y = clamp(it.y, m, Math.max(m, H - m)); }
    }
    for (let i = 0; i < n; i++) {
      const it = items[i], s = seals[i]; s.cx = it.x; s.cy = it.y; s.R = it.r; s.make = it.make;
      s.mk = [it.make === 'crack' ? 1 : 0, it.make === 'thread' ? 1 : 0, it.make === 'smear' ? 0.7 : 0, it.make === 'crack' ? 0.55 : it.make === 'smear' ? 0.85 : 1];
      const r = seeded(s.i * 104729 + 17);
      s.md = [r() * 50, r() * 6.28, SMEAR[0], SMEAR[1]];
      s.item.style.setProperty('--x', `${it.x.toFixed(1)}px`); s.item.style.setProperty('--y', `${it.y.toFixed(1)}px`);
      s.item.style.setProperty('--r', `${it.r.toFixed(1)}px`);
    }
    // string and creases in pixels
    const px = (p) => [X(p[0]), Y(p[1])]; const hs = H / 900;
    const sp = quadFit(L.string.map(px)); geo.string = [sp[0], sp[1], sp[2], clamp(H * 0.0027, 1.5, 3.2)];
    geo.creases = new Float32Array(40); geo.nf = L.creases.length;
    L.creases.forEach((c, k) => { const a = px([c[0], c[1]]), b = px([c[2], c[3]]); geo.creases.set([a[0], a[1], b[0], b[1], c[4], c[5] * hs, c[6], c[7]], k * 8); });
    drawPrint();
    dirty = true;
  }

  // ---- the ink: heading, names and the line, printed on the paper; drawn once into a picture of the box's size ----
  let hideRect = null;
  function drawPrint() {
    if (!gl || !program || !inkCanvas || W < 2) return;
    const dpr = canvas.width / W; inkCanvas.width = canvas.width; inkCanvas.height = canvas.height;
    const g = inkG; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, inkCanvas.width, inkCanvas.height); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#0f0'; g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const narrow = W < 560; const sz = (px) => `800 ${px}px ${PRINT}`;
    const words = String(titleEl ? titleEl.textContent : '').trim().toUpperCase().split(/\s+/).filter(Boolean);
    // the heading: the largest size in which it fits its place, two or three lines, left
    g.font = sz(100); const sp100 = g.measureText(' ').width; const cap100 = g.measureText('H').actualBoundingBoxAscent || 70;
    const ww = words.map((w) => g.measureText(w).width);
    const maxW = narrow ? W * 0.9 : W * 0.585; const maxH = narrow ? H * 0.36 : H * 0.47; const mx = narrow ? W * 0.05 : W * 0.046; const my = narrow ? H * 0.04 : H * 0.062;
    const wrap = (fs) => { const lines = []; let cur = null; words.forEach((w, k) => { const wd = ww[k] * fs / 100; if (cur && cur.w + sp100 * fs / 100 + wd <= maxW) { cur.t += ` ${w}`; cur.w += sp100 * fs / 100 + wd; } else { cur = { t: w, w: wd }; lines.push(cur); } }); return lines; };
    let fs = narrow ? W * 0.27 : H * 0.235; let lines = wrap(fs);
    for (let k = 0; k < 60; k++) { const pitch = cap100 * fs / 100 * 1.13; if (lines.length * pitch - (pitch - cap100 * fs / 100) <= maxH && lines.every((l) => l.w <= maxW + 0.5)) break; fs *= 0.95; lines = wrap(fs); }
    for (const f2 of [0.95, 0.9, 0.85, 0.8, 0.75]) { const l2 = wrap(fs * f2); if (l2.length < lines.length && l2.every((l) => l.w <= maxW + 0.5)) { fs *= f2; lines = l2; break; } }   // two lines at a slightly smaller size beat a lone word on a third
    const cap = cap100 * fs / 100; const pitch = cap * 1.13; g.font = sz(fs);
    lines.forEach((l, k) => g.fillText(l.t, mx - fs * 0.02, my + cap + k * pitch));
    const head = { x: mx - 4, y: my - 4, w: Math.max(0, ...lines.map((l) => l.w)) + 8, h: lines.length ? (lines.length - 1) * pitch + cap + 8 : 0 };
    const busy = [head];
    g.fillStyle = '#f00';
    // the line of sailing days: small, on its side at the right edge; in a narrow box under the heading
    const fl = clamp(H * 0.021, 14, 19); g.font = `800 ${fl}px ${PRINT}`; const lt = String(textEl ? textEl.textContent : '').trim();
    if (lt) {
      const lsp = fl * 0.02; const wOf = (s) => Array.from(s).reduce((a, ch) => a + g.measureText(ch).width + lsp, 0) - lsp;
      const room = narrow ? W - 2 * mx : H * 0.46; const rows = []; let cur = '';
      for (const w of lt.split(/\s+/)) { const t = cur ? `${cur} ${w}` : w; if (cur && wOf(t) > room) { rows.push(cur); cur = w; } else cur = t; }
      if (cur) rows.push(cur);
      const put = (s, x, y) => { let px0 = x; for (const ch of Array.from(s)) { g.fillText(ch, px0, y); px0 += g.measureText(ch).width + lsp; } };
      if (narrow) {
        rows.forEach((s, k) => put(s, mx, head.y + head.h + fl * 1.9 + k * fl * 1.35));
        busy.push({ x: mx - 4, y: head.y + head.h + fl * 0.6, w: W - 2 * mx, h: rows.length * fl * 1.4 + fl });
      } else {
        g.save(); const x0 = W - W * 0.03 - fl * 0.3; g.translate(x0, my + cap * 0.1); g.rotate(Math.PI / 2);
        rows.forEach((s, k) => put(s, 0, -k * fl * 1.35)); g.restore();
        busy.push({ x: x0 - rows.length * fl * 1.4 - 4, y: my - 4, w: rows.length * fl * 1.4 + 20, h: Math.max(...rows.map(wOf)) + 20 });
      }
    }
    // the names: each is set round the edge of its seal, on the side where there is room
    const fn = narrow ? clamp(W * 0.04, 12, 17) : clamp(H * 0.0285, 15, 28); g.font = sz(fn); const capN = g.measureText('H').actualBoundingBoxAscent || fn * 0.7; const lsn = fn * 0.08;
    const placed = []; const C = (d) => (d * Math.PI) / 180;
    const cands = [-135, -90, -45, -165, -15, -115, -65, -155, -30, 180];
    seals.forEach((s) => {
      const name = s.name.toUpperCase(); const chars = Array.from(name); const cw = chars.map((ch) => g.measureText(ch).width);
      const total = cw.reduce((a, b) => a + b, 0) + lsn * (chars.length - 1); const rb = s.R * 1.12 + capN * 0.3 + 4; const span = total / rb; const hr = capN * 0.62 + 3;
      const tg = s.tg; const dropC = [s.cx + s.drop[0] * s.drop[2] * s.R, s.cy + s.drop[1] * s.drop[2] * s.R]; const dropR = s.drop[3] * 1.4 * s.R;
      const test = (cd) => {
        let bad = 0; const steps = Math.max(6, Math.ceil(total / (fn * 0.5))); const pts = [];
        for (let k = 0; k <= steps; k++) {
          const a = C(cd) - span / 2 + (span * k) / steps; const rc = rb + capN * 0.5; const x = s.cx + Math.cos(a) * rc, y = s.cy + Math.sin(a) * rc; pts.push([x, y]);
          if (x < hr + 2 || x > W - hr - 2 || y < hr + 2 || y > H - hr - 2) bad++;
          for (const o2 of seals) if (o2 !== s && Math.hypot(x - o2.cx, y - o2.cy) < o2.R * 1.2 + hr + 3) bad++;
          if (Math.hypot(x - dropC[0], y - dropC[1]) < dropR + hr + 4) bad++;
          for (const t of tg) if (t[3] > 0) for (const m of [1.0, 1.0 + t[2] * 0.5, 1.0 + t[2]]) { if (Math.hypot(x - (s.cx + t[0] * m * s.R), y - (s.cy + t[1] * m * s.R)) < (t[3] * 1.4 + 0.05) * s.R + hr) bad++; }
          for (const b of busy) if (x > b.x - hr && x < b.x + b.w + hr && y > b.y - hr && y < b.y + b.h + hr) bad++;
          for (const p of placed) if (Math.hypot(x - p[0], y - p[1]) < fn * 0.9) bad++;
        }
        return { bad, pts };
      };
      let best = null; for (const cd of cands) { const r = test(cd); if (!best || r.bad < best.bad) best = { ...r, cd }; if (r.bad === 0) break; }
      placed.push(...best.pts);
      let cum = 0; chars.forEach((ch, k) => {
        const a = C(best.cd) - span / 2 + (cum + cw[k] / 2) / rb; cum += cw[k] + lsn;
        g.save(); g.translate(s.cx + Math.cos(a) * rb, s.cy + Math.sin(a) * rb); g.rotate(a + Math.PI / 2); g.fillText(ch, -cw[k] / 2, 0); g.restore();
      });
    });
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, inkTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inkCanvas); gl.activeTexture(gl.TEXTURE0);
    dirty = true;
  }
  const needPrint = () => { const text = `${titleEl ? titleEl.textContent : ''} ${textEl ? textEl.textContent : ''} ${seals.map((s) => s.name).join(' ')}`; const face = `900 40px ${PRINT}`; if (document.fonts && !document.fonts.check(face, text)) document.fonts.load(face, text).then(() => { if (!destroyed && ready) { arrange(); kick(); } }); };

  // ---- building the list ----
  function build() {
    const names = namesOf(); const ul = [];
    seals = names.map((name, i) => {
      const item = document.createElement('li'); item.className = 'mt-wax-seals__item';
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'mt-wax-seals__seal'; btn.setAttribute('aria-label', `Press the seal of ${name}`);
      const flat = document.createElement('span'); flat.className = 'mt-wax-seals__flat'; flat.setAttribute('aria-hidden', 'true'); const ch = (Array.from(name.trim())[0] || '*').toUpperCase(); flat.textContent = ch; btn.append(flat);
      const label = document.createElement('span'); label.className = 'mt-wax-seals__name'; label.textContent = name;
      item.append(btn, label); ul.push(item);
      const s = { i, name, ch, item, btn, t: null, T0: 0, sign0: 1, intro: false, calm: false, hov: 0, hovT: 0, hasSign: false, field: null, cx: 0, cy: 0, R: 60 };
      shape(s); colours(s); item.style.setProperty('--wax', s.hex);
      btn.addEventListener('click', () => press(s), { signal: off.signal });
      btn.addEventListener('pointerenter', () => { s.hovT = 1; kick(); }, { signal: off.signal });
      btn.addEventListener('pointerleave', () => { s.hovT = 0; kick(); }, { signal: off.signal });
      btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) { s.hovT = 1; kick(); } }, { signal: off.signal });
      btn.addEventListener('blur', () => { s.hovT = 0; kick(); }, { signal: off.signal });
      return s;
    });
    list.replaceChildren(...ul);
  }
  function rebuild() {
    const prev = seals.map((q) => q.field);
    build(); seals.forEach((q, k) => { if (prev[k]) { q.field = prev[k]; q.hasSign = true; upload(q); } }); startSigns(); needFace(); if (W > 2) { arrange(); }
    if (seen && ready && !started) startIntro(); else if (started) for (const s of seals) { s.t = null; s.item.setAttribute('data-in', ''); }
    dirty = true; kick();
  }

  // ---- reading the page ----
  function paperColour() {
    const v = getComputedStyle(root).getPropertyValue('--ground').trim() || '#251028';
    probe.canvas.width = probe.canvas.height = 1; probe.fillStyle = '#251028'; probe.fillStyle = v; probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data; ground = [d[0], d[1], d[2]];
    probe.fillStyle = '#101820'; probe.fillStyle = getComputedStyle(root).color || '#101820'; probe.fillRect(0, 0, 1, 1);
    const e = probe.getImageData(0, 0, 1, 1).data; inkRgb = [e[0], e[1], e[2]];
  }

  // ---- press ----
  function press(s) {
    if (!ready) return;
    if (s.t !== null && s.t >= 0 && s.t < 1.12 && !s.calm) return;
    const p = s.t === null ? { T: 0, sign: 1 } : pose(s);
    s.calm = calm.matches; s.intro = false; s.T0 = clamp(p.T, 0, 1); s.sign0 = clamp(p.sign, 0, 1); s.t = 0;
    live.textContent = `Stamped: ${s.name}`; kick();
  }
  function startIntro() {
    started = true; const n = seals.length;
    if (calm.matches || !gl) { for (const s of seals) { s.t = null; s.item.setAttribute('data-in', ''); } root.removeAttribute('data-arrive'); dirty = true; kick(); return; }
    root.setAttribute('data-arrive', '');
    seals.forEach((s, i) => { s.intro = true; s.calm = false; s.T0 = 1; s.sign0 = 0; s.t = -(n > 1 ? (i / (n - 1)) * 0.2 : 0); });
    kick();
  }

  // ---- drawing ----
  function size() {
    const b = boxOf(root); const w = Math.round(b.width), h = Math.round(b.height); if (w < 2 || h < 2) return false;
    W = w; H = h; let dpr = Math.min(window.devicePixelRatio || 1, 2); if (W * H * dpr * dpr > 3.4e6) dpr = Math.max(1, Math.sqrt(3.4e6 / (W * H)));
    scale = dpr; if (gl) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); } return true;
  }
  let rough = false;                                    // the last picture was drawn during a movement, with one look per pixel
  function render(moving = false) {
    if (!gl || !program) return;
    gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(program); gl.bindVertexArray(vao);
    const lum = (0.2126 * (ground[0] / 255) ** 2.2 + 0.7152 * (ground[1] / 255) ** 2.2 + 0.0722 * (ground[2] / 255) ** 2.2);
    gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uScale, canvas.width / W); gl.uniform1i(U.uN, seals.length); gl.uniform1i(U.uAA, moving ? 1 : 4); rough = moving;
    gl.uniform3f(U.uPaper, ...lin(ground).map(inv)); gl.uniform1f(U.uPLum, lum); gl.uniform1f(U.uGloss, 1);
    const ps = seals.map((s) => ({ s, p: pose(s) }));
    const arr = (fn) => { const a = new Float32Array(32); ps.forEach(({ s, p }, i) => { const v = fn(s, p); for (let k = 0; k < v.length; k++) a[i * 4 + k] = v[k]; }); return a; };
    gl.uniform4fv(U.uPos, arr((s) => [s.cx, s.cy, s.R, s.rot]));
    gl.uniform4fv(U.uHa, arr((s) => s.ha)); gl.uniform4fv(U.uHp, arr((s) => s.hp));
    gl.uniform4fv(U.uT0, arr((s) => s.tg[0])); gl.uniform4fv(U.uT1, arr((s) => s.tg[1])); gl.uniform4fv(U.uT2, arr((s) => s.tg[2]));
    gl.uniform4fv(U.uDr, arr((s) => s.drop)); gl.uniform4fv(U.uFl, arr((s) => s.floor));
    gl.uniform3fv(U.uCa, arr((s) => s.deep).filter((_, j) => j % 4 !== 3)); gl.uniform3fv(U.uCb, arr((s) => s.thin).filter((_, j) => j % 4 !== 3));
    gl.uniform4fv(U.uS1, arr((s, p) => [p.T, p.P, p.z, p.cling]));
    gl.uniform4fv(U.uS2, arr((s, p) => [s.hasSign ? p.sign : 0, p.soft, p.pull, p.grow]));
    gl.uniform4fv(U.uS3, arr((s, p) => [p.stampA, p.scale, s.hov, p.ex]));
    gl.uniform4fv(U.uMk, arr((s) => s.mk || [0, 0, 0, 1])); gl.uniform4fv(U.uMd, arr((s) => s.md || [0, 0, 0, 0]));
    const fa = new Float32Array(20), fb = new Float32Array(20); for (let k = 0; k < 5; k++) { for (let m = 0; m < 4; m++) { fa[k * 4 + m] = geo.creases[k * 8 + m]; fb[k * 4 + m] = geo.creases[k * 8 + 4 + m]; } }
    gl.uniform4fv(U.uFa, fa); gl.uniform4fv(U.uFb, fb); gl.uniform1i(U.uNF, geo.nf || 0); gl.uniform4f(U.uStr, ...geo.string);
    gl.uniform3f(U.uInkC, ...lin(inkRgb).map(inv)); gl.uniform3f(U.uTw, ...lin(hexRgb(TWINE)).map(inv)); gl.uniform3f(U.uUnder, ...lin(hexRgb(WAX.Vermilion)).map(inv)); gl.uniform2f(U.uOff, H * 0.0045, H * 0.0036);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, inkTex); gl.uniform1i(U.uInk, 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlas); gl.uniform1i(U.uSign, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); dirty = false;
  }
  function tick(now) {
    frameId = 0; if (destroyed) return;
    const dt = last ? Math.min(0.05, Math.max(0, now - last) / 1000) : 0.016; last = now; let moving = false;
    for (const s of seals) {
      if (s.t !== null) {
        s.t += dt; const end = s.calm ? 0.15 : s.intro ? 1.6 : 1.6;
        if (s.t >= end) { s.t = null; s.intro = false; s.item.setAttribute('data-in', ''); } else { moving = true; if (s.t > 0.95) s.item.setAttribute('data-in', ''); }
      }
      const d = s.hovT - s.hov; if (Math.abs(d) > 0.004) { s.hov += d * Math.min(1, dt * 9); moving = true; } else s.hov = s.hovT;
    }
    if (moving || dirty || rough) render(moving);
    if (moving && seen) frameId = requestAnimationFrame(tick); else last = 0;
  }
  function kick() { if (!frameId && seen && W > 2 && !destroyed) { dirty = true; frameId = requestAnimationFrame(tick); } else if (!seen) dirty = true; }

  // ---- watching ----
  const resize = new ResizeObserver(() => {
    if (!size()) return; ready = true; arrange(); dirty = true;
    if (seen && !started) startIntro(); kick();
  });
  const watch = new IntersectionObserver((entries) => {
    for (const e of entries) { seen = e.isIntersecting; if (seen) { if (ready && !started) startIntro(); kick(); } else if (frameId) { cancelAnimationFrame(frameId); frameId = 0; last = 0; } }
  }, { rootMargin: '200px' });
  if (picture) picture.addEventListener('load', () => startSigns(), { signal: off.signal });
  calm.addEventListener('change', () => { dirty = true; }, { signal: off.signal });
  if (document.fonts) document.fonts.ready.then(() => { if (!destroyed && ready) { arrange(); startSigns(); dirty = true; kick(); } });
  paperColour(); build(); needFace(); startSigns();
  if (size()) { ready = true; arrange(); }
  needPrint();
  resize.observe(root); watch.observe(root);

  return {
    update(next) {
      const before = `${o.names}|${o.wax}`; o = { ...o, ...next };
      paperColour();
      if (`${o.names}|${o.wax}` !== before) rebuild();
      if (size()) { arrange(); }
      dirty = true; kick(); render();
    },
    destroy() {
      destroyed = true; off.abort(); resize.disconnect(); watch.disconnect(); if (frameId) cancelAnimationFrame(frameId); signGen++;
      canvas.replaceWith(firstCanvas);
      list.replaceChildren(...original.map((n) => n.cloneNode(true)));
      root.removeAttribute('data-arrive'); root.removeAttribute('data-flat');
      if (gl) { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
    },
    replay() { if (!seals.length) return; started = true; startIntro(); },
  };
}
