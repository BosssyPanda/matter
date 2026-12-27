// Contour lines. One height field is the whole map: the lines, the hill shading, the numbers, the river and the hills you press all come from it.
// The land is made once per land number (a grid of heights), read with a smooth cubic spline (by hand, so Safari without float filtering works),
// and each pixel measures its distance to the next contour level divided by the true slope: lines are exactly as thick on a cliff as on a meadow.
const W = 1600, H = 1000, CELL = 4, CW = 16, LAKE = 147;           // the sheet in map units; one grid cell is 4 of them; the lake stands at 147 m
const GW = Math.ceil(W / CELL) + 3, GH = Math.ceil(H / CELL) + 3;
const CGW = Math.ceil(W / CW) + 3, CGH = Math.ceil(H / CW) + 3;    // a softer copy of the grid for small boxes
const NP = 96, NL = 128, HILL = 1150, RISE = 900;
const FACE = '"Sometype Mono", monospace';
const LOOKS = {
  Moss: { low: '#2C3A22', high: '#51603A', line: '#E8E1C8', lake: '#2F6F73' },
  Sand: { low: '#CDBB90', high: '#E3D6B0', line: '#4A3A28', lake: '#86AFA6' },
  Night: { low: '#0F1B28', high: '#22384C', line: '#A9BFCB', lake: '#1F5560' },
  Paper: { low: '#E8E4D6', high: '#F5F2E8', line: '#2D3B2E', lake: '#B9D3D0' },
};

const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); const n = m ? parseInt(m[1], 16) : 0x2c3a22; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const luma = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };

function palette(paper) {
  const hit = Object.values(LOOKS).find((p) => p.low.toLowerCase() === String(paper).trim().toLowerCase());
  if (hit) return { low: hex(hit.low), high: hex(hit.high), line: hex(hit.line), lake: hex(hit.lake), dark: luma(hex(hit.low)) < 0.45 };
  const low = hex(paper), dark = luma(low) < 0.45;
  return dark
    ? { low, high: low.map((v) => clamp(v * 1.7 + 6, 0, 255)), line: mixc(hex('#E8E1C8'), low, 0.08), lake: mixc(hex('#2F6F73'), low, 0.15), dark }
    : { low, high: mixc(low, [255, 255, 255], 0.45), line: mixc(low, [20, 18, 14], 0.86), lake: mixc(hex('#8DB9B2'), low, 0.25), dark };
}

// ---- Noise (gradient noise with a seeded table) ----
function noiseMaker(seed) {
  const rnd = seeded(seed), P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) P[i] = p[i & 255];
  for (let i = 0; i < 256; i++) { const a = rnd() * 6.2832; GX[i] = Math.cos(a); GY[i] = Math.sin(a); }
  return (x0, y0) => {
    const x = x0 * 0.8253 - y0 * 0.5646 + 17.3, y = x0 * 0.5646 + y0 * 0.8253 + 5.1;
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const a = P[P[X] + Y], b = P[P[X + 1] + Y], c = P[P[X] + Y + 1], d = P[P[X + 1] + Y + 1];
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const n0 = GX[a] * xf + GY[a] * yf, n1 = GX[b] * (xf - 1) + GY[b] * yf, n2 = GX[c] * xf + GY[c] * (yf - 1), n3 = GX[d] * (xf - 1) + GY[d] * (yf - 1);
    const lo = n0 + u * (n1 - n0);
    return 1.41 * (lo + v * (n2 + u * (n3 - n2) - lo));
  };
}
function catmull(c, per) {
  const p = [c[0], ...c, c[c.length - 1]], out = [];
  for (let i = 1; i < p.length - 2; i++) for (let k = 0; k < per; k++) {
    const t = k / per, t2 = t * t, t3 = t2 * t;
    out.push([0, 1].map((a) => 0.5 * (2 * p[i][a] + (-p[i - 1][a] + p[i + 1][a]) * t + (2 * p[i - 1][a] - 5 * p[i][a] + 4 * p[i + 1][a] - p[i + 2][a]) * t2 + (-p[i - 1][a] + 3 * p[i][a] - 3 * p[i + 1][a] + p[i + 2][a]) * t3)));
  }
  out.push(c[c.length - 1]);
  return out;
}

// ---- The land: a steep cone, a long ridge, a wide flat valley with a lake, a quiet rolling plain in the upper left. Made in slices. ----
function* build(seed) {
  const rnd = seeded(seed * 977 + 31), N = noiseMaker(seed * 53 + 5), R = (a, b) => a + (b - a) * rnd();
  const lake = { x: R(660, 760), y: R(740, 800) }, cone = { x: R(1210, 1330), y: R(300, 400) };
  const ridge = catmull([[R(760, 840), R(-40, 40)], [R(920, 980), R(220, 290)], [R(1040, 1110), R(500, 560)], [R(1200, 1270), R(740, 790)], [R(1420, 1480), R(880, 930)], [1720, R(950, 1020)]], 12);
  const RN = ridge.length, rx = ridge.map((p) => p[0]), ry = ridge.map((p) => p[1]);
  const blobs = [[R(120, 260), R(480, 600), 170, 160], [R(1280, 1400), R(780, 860), 230, 190], [R(620, 760), R(880, 960), 170, 90]];
  const ridged = (x, y) => { let s = 0, a = 0.5, f = 1, w = 1; for (let o = 0; o < 3; o++) { let n = 1 - Math.abs(N(x * f * 0.0075, y * f * 0.0075 + o * 7.7) * 1.6); n *= n; s += n * a * w; w = Math.min(1, n * 1.6); f *= 2.05; a *= 0.5; } return s; };
  const cs = Math.cos(0.28), sn = Math.sin(0.28);
  const hf = new Float32Array(GW * GH);
  for (let j = 0; j < GH; j++) {
    const y = (j - 1) * CELL;
    for (let i = 0; i < GW; i++) {
      const x = (i - 1) * CELL;
      const wx = x + 34 * N(x * 0.004 + 11, y * 0.004), wy = y + 34 * N(x * 0.004, y * 0.004 + 5.7);
      const q = Math.hypot((x - lake.x) / 580, (y - lake.y) / 330);
      const pm = Math.exp(-(((x - 250) / 430) ** 2) - ((y - 170) / 270) ** 2);
      let h = 168 + 42 * sstep(0, 0.95, q) + 300 * sstep(0.4, 1.8, q) * (1 - 0.52 * pm);
      // the ridge: distance to the crest line, crest height and width that vary along it
      let best = 1e12, bt = 0;
      for (let k = 0; k < RN - 1; k += 6) { const dx = x - rx[k], dy = y - ry[k], d = dx * dx + dy * dy; if (d < best) best = d; }
      if (best < 520 * 520) {
        best = 1e12;
        for (let k = 0; k < RN - 1; k++) {
          const ax = rx[k], ay = ry[k], bx = rx[k + 1] - ax, by = ry[k + 1] - ay, px = x - ax, py = y - ay, u = clamp((px * bx + py * by) / (bx * bx + by * by), 0, 1), dx = px - bx * u, dy = py - by * u, d = dx * dx + dy * dy;
          if (d < best) { best = d; bt = (k + u) / (RN - 1); }
        }
        const crest = 470 + 150 * N(bt * 2.6, 3.3) + 70 * N(bt * 7.1, 1.2), wd = 110 + 35 * N(bt * 3.4, 8.8);
        h += crest * Math.exp(-Math.pow(Math.sqrt(best) / wd, 1.7));
      }
      let cr = Math.hypot(x - cone.x, y - cone.y); cr *= 1 + 0.1 * N(x * 0.0065 + 3, y * 0.0065) + 0.045 * N(x * 0.017, y * 0.017 + 8);
      h += 700 * Math.pow(Math.max(0, 1 - Math.sqrt(cr * cr + 30) / 270), 1.35);
      for (const [bx, by, br, ba] of blobs) h += ba * Math.exp(-(((x - bx) / br) ** 2) - ((y - by) / br) ** 2);
      h += 64 * sstep(230, 560, h) * (0.3 + 0.7 * sstep(-0.25, 0.45, N(x * 0.0032 + 9, y * 0.0032))) * (ridged(wx, wy) - 0.33) + 9 * N(x * 0.006, y * 0.006);
      const lx = x - lake.x, ly = y - lake.y, u = (lx * cs + ly * sn) / 200, v = (-lx * sn + ly * cs) / 108;
      h -= 75 * Math.exp(-(u * u + v * v + 0.28 * N(x * 0.013 + 2, y * 0.013)));
      hf[j * GW + i] = h;
    }
    yield;
  }
  const mid = ridge[Math.round(RN * 0.18)], nx = ridge[Math.round(RN * 0.18) + 1][1] - mid[1], ny = -(ridge[Math.round(RN * 0.18) + 1][0] - mid[0]), nl = Math.hypot(nx, ny) || 1;
  const side = ((nx / nl) * (lake.x - mid[0]) + (ny / nl) * (lake.y - mid[1])) > 0 ? 1 : -1;
  return { hf, start: { x: mid[0] + (side * nx / nl) * 50, y: mid[1] + (side * ny / nl) * 50 }, seeds: [cone, ridge[Math.round(RN * 0.3)], ridge[Math.round(RN * 0.5)], ridge[Math.round(RN * 0.7)]].map((p) => ({ x: p.x ?? p[0], y: p.y ?? p[1] })), phase: rnd() * 6 };
}
function softer(hf) {
  const c = new Float32Array(CGW * CGH), k = CW / CELL;
  for (let J = 0; J < CGH; J++) for (let I = 0; I < CGW; I++) {
    let s = 0;
    for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) s += hf[clamp((J - 1) * k + 1 + dj, 0, GH - 1) * GW + clamp((I - 1) * k + 1 + di, 0, GW - 1)];
    c[J * CGW + I] = s / 25;
  }
  return c;
}

// ---- The shader ----
const VERT = '#version 300 es\nvoid main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }';
const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D uH, uC, uD;
uniform vec2 uGrid, uView, uOrg;
uniform float uCell, uR, uS, uK, uL, uI, uW1, uW5, uShade, uQs, uCoarse;
uniform int uNB, uNR, uNL;
uniform vec4 uB[4], uQ, uRB;
uniform vec3 uLow, uHigh, uLine, uLake;
out vec4 o;
float hf(ivec2 p) { ivec2 q = clamp(p, ivec2(0), ivec2(uGrid) - 1); return uCoarse > .5 ? texelFetch(uC, q, 0).r : texelFetch(uH, q, 0).r; }
vec4 bw(float t) { float u = 1. - t; return vec4(u * u * u, 3. * t * t * t - 6. * t * t + 4., -3. * t * t * t + 3. * t * t + 3. * t + 1., t * t * t) / 6.; }
vec4 bd(float t) { float u = 1. - t; return vec4(-u * u * .5, 1.5 * t * t - 2. * t, -1.5 * t * t + t + .5, t * t * .5); }
vec3 field(vec2 w) {
  vec2 g = w / uCell + 1.; vec2 f = floor(g); vec2 t = g - f; ivec2 i0 = ivec2(f) - 1;
  vec4 wx = bw(t.x), dx = bd(t.x), wy = bw(t.y), dy = bd(t.y);
  float h = 0., gx = 0., gy = 0.;
  for (int j = 0; j < 4; j++) {
    float a = 0., b = 0.;
    for (int i = 0; i < 4; i++) { float v = hf(i0 + ivec2(i, j)); a += wx[i] * v; b += dx[i] * v; }
    h += wy[j] * a; gx += wy[j] * b; gy += dy[j] * a;
  }
  h = uL + (h - uL) * uK; gx *= uK / uCell; gy *= uK / uCell;
  for (int k = 0; k < 4; k++) {
    if (k >= uNB) break;
    vec2 d = w - uB[k].xy; float r2 = uB[k].z * uB[k].z; float q = dot(d, d) / r2;
    if (q < 1.) { float e = 1. - q; h += uB[k].w * e * e * e; float m = -6. * uB[k].w * e * e / r2; gx += m * d.x; gy += m * d.y; }
  }
  return vec3(h, gx, gy);
}
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 pc = vec2(gl_FragCoord.x, uView.y * uR - gl_FragCoord.y) / uR;
  vec3 f = field(uOrg + pc / uS);
  float h = f.x; vec2 gc = f.yz / uS;
  float gm = max(length(gc) / uR, 1e-4);
  float lakeA = 1. - clamp((h - uL) / gm + .5, 0., 1.);
  vec2 qd = (pc - uQ.xy) / uQ.zw;
  float qm = (1. - smoothstep(.5, 1., length(qd))) * uQs;
  // the paper: a fine grain and a slow mottling, both fixed to the sheet
  float grain = 1. + .05 * (hash(floor(pc * 1.4)) - .5) + .05 * (vn(pc / 6.) - .5) + .035 * (vn(pc * vec2(.22, 1.3)) - .5);
  // ground, tinted by height and lit from the upper left
  vec3 n = normalize(vec3(-gc * .24, 1.));
  vec3 L = normalize(vec3(-.62, -.62, .5));
  float sh = dot(n, L) - L.z;
  vec3 col = mix(uLow, uHigh, smoothstep(150., 1050., h));
  col *= clamp(1. + uShade * 1.5 * (1. - .78 * qm) * (sh < 0. ? sh * .5 : sh), .6, 1.7);
  col *= grain;
  col = mix(col, uLake * (.5 + .5 * grain), lakeA);
  // the river, over the ground and under the lines
  float rc = 0.;
  if (uNR > 1 && pc.x > uRB.x && pc.y > uRB.y && pc.x < uRB.z && pc.y < uRB.w) {
    float best = 1e9; vec3 a = texelFetch(uD, ivec2(0, 0), 0).xyz;
    for (int i = 1; i < ${NP}; i++) {
      if (i >= uNR) break;
      vec3 b = texelFetch(uD, ivec2(i, 0), 0).xyz; vec2 ab = b.xy - a.xy;
      float t = clamp(dot(pc - a.xy, ab) / max(dot(ab, ab), 1e-4), 0., 1.);
      best = min(best, length(pc - a.xy - ab * t) - .5 * mix(a.z, b.z, t)); a = b;
    }
    rc = clamp(.5 - best * uR, 0., 1.);
  }
  col = mix(col, uLake * (.5 + .5 * grain), rc);
  // contour lines: distance to the next level divided by the true slope, so every line is the same width
  float d1 = abs(fract(h / uI + .5) - .5) * uI / gm;
  float d5 = abs(fract(h / (5. * uI) + .5) - .5) * 5. * uI / gm;
  float cov = max(clamp(.5 * uW1 * uR + .5 - d1, 0., 1.), clamp(.5 * uW5 * uR + .5 - d5, 0., 1.));
  cov *= smoothstep(.002, .012, gm) * (1. - lakeA) * (1. - rc);
  float shore = clamp(.5 * 1.7 * uR + .5 - abs(h - uL) / gm, 0., 1.);
  float dep = 0.;
  dep = max(dep, clamp(.5 * uR + .5 - abs(h - (uL - 9.)) / gm, 0., 1.));
  dep = max(dep, clamp(.5 * uR + .5 - abs(h - (uL - 22.)) / gm, 0., 1.));
  dep = max(dep, clamp(.5 * uR + .5 - abs(h - (uL - 40.)) / gm, 0., 1.));
  float ink = max(cov * (1. - .88 * qm), max(shore * (1. - .6 * qm), dep * .4 * (1. - .6 * qm)) * (1. - rc));
  if (ink > .003) {
    float gap = 0.;
    for (int i = 0; i < ${NL}; i++) {
      if (i >= uNL) break;
      vec4 c = texelFetch(uD, ivec2(i, 1), 0); vec2 d = pc - c.xy;
      if (abs(d.x) > 70. || abs(d.y) > 70.) continue;
      float hwA = texelFetch(uD, ivec2(i, 2), 0).x, hw = floor(hwA), a = fract(hwA) / .99;
      float lx = d.x * c.z + d.y * c.w, ly = d.x * c.w - d.y * c.z;
      gap = max(gap, a * (1. - smoothstep(hw, hw + 2., abs(lx))) * (1. - smoothstep(8., 10., abs(ly))));
    }
    ink *= 1. - gap;
  }
  col = mix(col, uLine, ink * (.92 + .08 * hash(floor(pc * 1.7) + 7.)));
  o = vec4(col + (hash(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

export function mount(root, options = {}) {
  let o = { land: 12, interval: 40, look: 'Moss', paper: '#2C3A22', shading: 70, numbers: true, quiet: 65, ...options };
  const tidy = () => { o.land = Number(o.land) || 12; o.interval = Number(o.interval) || 40; o.shading = Number(o.shading) || 0; o.quiet = Number(o.quiet) || 0; o.numbers = o.numbers !== false && o.numbers !== 'false'; if (LOOKS[o.look] && o.look !== 'Moss' && String(o.paper).toLowerCase() === LOOKS.Moss.low.toLowerCase()) o.paper = LOOKS[o.look].low; };
  tidy();
  let mapCv = root.querySelector('.mt-contour-lines__map');
  const inkCv = root.querySelector('.mt-contour-lines__ink'), ink = inkCv.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const layer = !!root.closest('.matter-layer');
  if (layer) root.setAttribute('data-layer', '');
  else root.tabIndex = 0;

  // ---- state ----
  const S = { hf: null, soft: null, k: 1, start: null, seeds: [], phase: 0, riseAt: -1, ieff: 40 };
  const view = { w: 0, h: 0, s: 1, ox: 0, oy: 0, R: 2, ir: 1 };
  let riverDirty = true, retryOnce = false, tries = 0, pal = palette(o.paper), ready = false, seen = false, frame = 0, building = 0, last = 0, glDirty = true, inkDirty = true, charW = 7.8;
  let G = null, use2d = false, ctx2 = null, hills = [], river = new Float32Array(NP * 2), nr = 0, labels = [], peaks = [], shown = [], ptr = { x: 0, y: 0, t: -1e9, on: false };
  const T = { h: 0, gx: 0, gy: 0 }, ax = new Float64Array(4), adx = new Float64Array(4), ay = new Float64Array(4), ady = new Float64Array(4);
  const D = new Float32Array(NL * 4 * 3);

  // ---- the height field in JS: the same cubic spline as the shader, so numbers and rivers agree with the lines ----
  const wts = (t, w, d) => { const u = 1 - t, t2 = t * t, t3 = t2 * t; w[0] = (u * u * u) / 6; w[1] = (3 * t3 - 6 * t2 + 4) / 6; w[2] = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6; w[3] = t3 / 6; d[0] = (-u * u) / 2; d[1] = 1.5 * t2 - 2 * t; d[2] = -1.5 * t2 + t + 0.5; d[3] = t2 / 2; };
  function bs(x, y, out) {
    const gx = x / CELL + 1, gy = y / CELL + 1, ix = Math.floor(gx), iy = Math.floor(gy);
    wts(gx - ix, ax, adx); wts(gy - iy, ay, ady);
    let h = 0, dx = 0, dy = 0;
    for (let j = 0; j < 4; j++) {
      const row = clamp(iy - 1 + j, 0, GH - 1) * GW; let a = 0, b = 0;
      for (let i = 0; i < 4; i++) { const v = S.hf[row + clamp(ix - 1 + i, 0, GW - 1)]; a += ax[i] * v; b += adx[i] * v; }
      h += ay[j] * a; dx += ay[j] * b; dy += ady[j] * a;
    }
    out.h = h; out.gx = dx / CELL; out.gy = dy / CELL;
  }
  function ev(x, y, out) {
    bs(x, y, out); const k = S.k; out.h = LAKE + (out.h - LAKE) * k; out.gx *= k; out.gy *= k;
    for (const b of hills) {
      const dx = x - b.x, dy = y - b.y, r2 = b.R * b.R, q = (dx * dx + dy * dy) / r2;
      if (q < 1) { const e = 1 - q, m = (-6 * b.cur * e * e) / r2; out.h += b.cur * e * e * e; out.gx += m * dx; out.gy += m * dy; }
    }
  }
  function bake(b) {
    const i0 = Math.max(0, Math.floor((b.x - b.R) / CELL)), i1 = Math.min(GW - 1, Math.ceil((b.x + b.R) / CELL) + 2), j0 = Math.max(0, Math.floor((b.y - b.R) / CELL)), j1 = Math.min(GH - 1, Math.ceil((b.y + b.R) / CELL) + 2);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = (i - 1) * CELL - b.x, dy = (j - 1) * CELL - b.y, q = (dx * dx + dy * dy) / (b.R * b.R);
      if (q < 1) S.hf[j * GW + i] += b.A * (1 - q) ** 3;
    }
  }
  const upload = () => {
    S.soft = softer(S.hf);
    if (!G) return;
    const { gl } = G;
    gl.bindTexture(gl.TEXTURE_2D, G.tH); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, GW, GH, 0, gl.RED, gl.FLOAT, S.hf);
    gl.bindTexture(gl.TEXTURE_2D, G.tC); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, CGW, CGH, 0, gl.RED, gl.FLOAT, S.soft);
  };

  // ---- the river: always downhill, in the flat valley it wanders; it is traced again while a hill grows ----
  function trace() {
    const path = [[S.start.x, S.start.y]]; let x = S.start.x, y = S.start.y, dx = 0, dy = 0, s = 0;
    for (let i = 0; i < 700; i++) {
      ev(x, y, T); if (T.h < LAKE - 1) break;
      const g = Math.hypot(T.gx, T.gy) + 1e-6, flat = 1 - sstep(0.15, 1.1, g);
      let ux = -T.gx / g, uy = -T.gy / g; const turn = (Math.sin(s / 58 + S.phase) * 0.85 + Math.sin(s / 21 + S.phase * 2) * 0.18) * flat, c = Math.cos(turn), sn = Math.sin(turn);
      [ux, uy] = [ux * c - uy * sn, ux * sn + uy * c];
      dx = dx * 0.5 + ux * 0.5; dy = dy * 0.5 + uy * 0.5; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      x += dx * 5; y += dy * 5; s += 5; path.push([x, y]);
      if (x < -30 || y < -30 || x > W + 30 || y > H + 30) break;
    }
    if (path.length < 8) { nr = 0; return; }
    for (let pass = 0; pass < 4; pass++) for (let i = 2; i < path.length - 2; i++) { path[i] = [(path[i - 2][0] + path[i - 1][0] + path[i][0] + path[i + 1][0] + path[i + 2][0]) / 5, (path[i - 2][1] + path[i - 1][1] + path[i][1] + path[i + 1][1] + path[i + 2][1]) / 5]; }
    const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
    let j = 0; nr = NP;
    for (let i = 0; i < NP; i++) {
      const d = (cum[cum.length - 1] * i) / (NP - 1); while (j < cum.length - 2 && cum[j + 1] < d) j++;
      const u = (d - cum[j]) / (cum[j + 1] - cum[j] || 1); river[i * 2] = path[j][0] + (path[j + 1][0] - path[j][0]) * u; river[i * 2 + 1] = path[j][1] + (path[j + 1][1] - path[j][1]) * u;
    }
  }

  // ---- numbers and summits ----
  const css = (x, y) => [(x - view.ox) * view.s, (y - view.oy) * view.s];
  const quietAt = (cx, cy) => { const d = Math.hypot((cx - 0.28 * view.w) / (0.44 * view.w), (cy - 0.42 * view.h) / (0.48 * view.h)); return (1 - sstep(0.5, 1, d)) * (o.quiet / 100); };
  const showable = (x, y, pad = 14) => { const [cx, cy] = css(x, y); return cx > pad && cy > pad && cx < view.w - pad && cy < view.h - pad && quietAt(cx, cy) < 0.12; };
  function seat(l, lvl, maxD) {
    const target = lvl * 5 * S.ieff; let x = l.x, y = l.y;
    for (let it = 0; it < 6; it++) {
      ev(x, y, T); const e = T.h - target, g2 = T.gx * T.gx + T.gy * T.gy; if (g2 < 0.02) return false;
      const sx = -(e * T.gx) / g2, sy = -(e * T.gy) / g2, sl = Math.hypot(sx, sy), f = sl > 30 ? 30 / sl : 1; x += sx * f; y += sy * f;
      if (x < 0 || y < 0 || x > W || y > H) return false;
    }
    ev(x, y, T);
    if (Math.abs(T.h - target) > 1.5 || Math.hypot(x - l.sx, y - l.sy) > maxD || T.h < LAKE + 14 || Math.hypot(T.gx, T.gy) < 0.14 || T.gy / Math.hypot(T.gx, T.gy) > 0.3) return false;
    l.x = x; l.y = y; l.c = -T.gy / Math.hypot(T.gx, T.gy); l.s = T.gx / Math.hypot(T.gx, T.gy); return true;     // the text's up points uphill
  }
  function plant() {
    const rnd = seeded(o.land * 31 + 5); labels = [];
    for (let gy = 0; gy < H; gy += 190) for (let gx = 0; gx < W; gx += 190) labels.push({ sx: gx + 40 + rnd() * 110, sy: gy + 40 + rnd() * 110, x: 0, y: 0, c: 1, s: 0, lvl: null, a: 0, text: '' });
  }
  function claim(l) {
    l.x = l.sx; l.y = l.sy; ev(l.sx, l.sy, T);
    const n0 = Math.round(T.h / (5 * S.ieff));
    for (const lvl of [n0, n0 + (T.h > n0 * 5 * S.ieff ? 1 : -1)]) { l.x = l.sx; l.y = l.sy; if (lvl > 0 && seat(l, lvl, 80)) { l.lvl = lvl; l.text = String(Math.round(lvl * 5 * S.ieff)); return; } }
    l.lvl = null;
  }
  function track(dt, retry) {
    const want = o.numbers && S.k > 0.97; let busy = false;
    for (const l of labels) {
      if (want && l.lvl !== null && !seat(l, l.lvl, 110)) { l.lvl = null; l.a = 0; }
      if (want && l.lvl === null && retry && S.k >= 0.99) claim(l);
      const goal = want && l.lvl !== null && showable(l.x, l.y) ? 1 : 0, step = calm.matches ? 1 : dt * 5;
      if (l.a !== goal) { l.a = goal > l.a ? Math.min(goal, l.a + step) : Math.max(goal, l.a - step * 1.6); busy = true; }
    }
    // dedupe: two labels on the same level closer than 150 units: the later one waits
    for (let i = 0; i < labels.length; i++) { const a = labels[i]; if (a.lvl === null || a.a <= 0) continue; for (let j = 0; j < i; j++) { const b = labels[j]; if (b.lvl === a.lvl && b.a > 0 && Math.hypot(a.x - b.x, a.y - b.y) < 150) { a.a = Math.min(a.a, 0); a.lvl = null; break; } } }
    // summits: climb from the last place (a search with shrinking steps), keep the three highest that stand apart
    const all = S.seeds.map((p) => {
      ev(p.x, p.y, T); let best = T.h;
      for (let st = 24; st >= 1.5; st /= 2) for (let n = 0; n < 6; n++) { let moved = false; for (let a = 0; a < 8; a++) { const x = clamp(p.x + Math.cos(a * 0.7854) * st, 0, W), y = clamp(p.y + Math.sin(a * 0.7854) * st, 0, H); ev(x, y, T); if (T.h > best) { best = T.h; p.x = x; p.y = y; moved = true; } } if (!moved) break; }
      return { x: p.x, y: p.y, h: best };
    }).filter((p) => p.h > LAKE + 170).sort((a, b) => b.h - a.h);
    peaks = []; for (const p of all) if (peaks.length < 3 && peaks.every((q) => Math.hypot(p.x - q.x, p.y - q.y) > 150)) peaks.push(p);
    return busy;
  }

  // ---- drawing ----
  function layout() {
    const b = boxOf(root); view.w = Math.max(2, b.width); view.h = Math.max(2, b.height);
    view.s = Math.max(view.w / W, view.h / H); view.ox = (W - view.w / view.s) * 0.3; view.oy = (H - view.h / view.s) * 0.35;
    view.R = clamp(Math.sqrt(7.4e6 / (view.w * view.h)), 1, 2); view.ir = Math.min(devicePixelRatio || 1, 2);
    mapCv.width = Math.round(view.w * view.R); mapCv.height = Math.round(view.h * view.R);
    inkCv.width = Math.round(view.w * view.ir); inkCv.height = Math.round(view.h * view.ir);
    const m = view.s >= 0.45 ? 1 : Math.max(1, Math.round(Math.sqrt(0.45 / view.s)));
    const ieff = o.interval * m; if (ieff !== S.ieff) { S.ieff = ieff; if (ready) plant(); }
    glDirty = inkDirty = true;
  }
  function makeGL(cv) {
    const gl = cv.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return null;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG); if (!vs || !fs) return null;
    const pr = gl.createProgram(); gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return null;
    const U = new Proxy({}, { get: (t, n) => (n in t ? t[n] : (t[n] = gl.getUniformLocation(pr, n))) });
    const tex = (w, h, fmt, type, data) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, type === gl.FLOAT && fmt === gl.R32F ? gl.RED : gl.RGBA, gl.FLOAT, data); return t; };
    return { gl, pr, U, vao: gl.createVertexArray(), tH: tex(GW, GH, gl.R32F, gl.FLOAT, null), tC: tex(CGW, CGH, gl.R32F, gl.FLOAT, null), tD: tex(NL, 3, gl.RGBA32F, gl.FLOAT, null) };
  }
  function drawGL() {
    if (!G || !S.hf) return;
    const { gl, U } = G, v = view, small = v.s < 0.3;
    gl.viewport(0, 0, mapCv.width, mapCv.height); gl.useProgram(G.pr);
    // data texture: river points, then the boxes where lines are cut for numbers
    D.fill(0); const m = o.numbers && v.w >= 260 && v.h >= 200 ? shown : [];
    for (let i = 0; i < nr; i++) { const [cx, cy] = css(river[i * 2], river[i * 2 + 1]); D[i * 4] = cx; D[i * 4 + 1] = cy; D[i * 4 + 2] = (2 + 3.4 * Math.pow(i / (NP - 1), 1.2)) * Math.min(1, v.s / 0.5 + 0.35); }
    let bx0 = 1e9, by0 = 1e9, bx1 = -1e9, by1 = -1e9;
    for (let i = 0; i < nr; i++) { bx0 = Math.min(bx0, D[i * 4]); bx1 = Math.max(bx1, D[i * 4]); by0 = Math.min(by0, D[i * 4 + 1]); by1 = Math.max(by1, D[i * 4 + 1]); }
    m.forEach((b, i) => { const e = (NL + i) * 4; D[e] = b.x; D[e + 1] = b.y; D[e + 2] = b.c; D[e + 3] = b.s; D[NL * 8 + i * 4] = Math.floor(b.hw) + Math.min(0.99, b.a * 0.99); });
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, G.tD); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, NL, 3, gl.RGBA, gl.FLOAT, D);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, G.tH); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, G.tC);
    gl.uniform1i(U.uH, 0); gl.uniform1i(U.uC, 1); gl.uniform1i(U.uD, 2);
    gl.uniform2f(U.uGrid, small ? CGW : GW, small ? CGH : GH); gl.uniform1f(U.uCell, small ? CW : CELL); gl.uniform1f(U.uCoarse, small ? 1 : 0);
    gl.uniform2f(U.uView, v.w, v.h); gl.uniform2f(U.uOrg, v.ox, v.oy); gl.uniform1f(U.uR, v.R); gl.uniform1f(U.uS, v.s);
    gl.uniform1f(U.uK, S.k); gl.uniform1f(U.uL, LAKE); gl.uniform1f(U.uI, S.ieff); gl.uniform1f(U.uW1, 1.2); gl.uniform1f(U.uW5, 2.6);
    gl.uniform1f(U.uShade, o.shading / 100); gl.uniform1f(U.uQs, o.quiet / 100); gl.uniform4f(U.uQ, 0.28 * v.w, 0.42 * v.h, 0.44 * v.w, 0.48 * v.h);
    gl.uniform4f(U.uRB, bx0 - 8, by0 - 8, bx1 + 8, by1 + 8);
    const B = new Float32Array(16); hills.forEach((b, i) => B.set([b.x, b.y, b.R, b.cur], i * 4)); gl.uniform4fv(U['uB[0]'], B); gl.uniform1i(U.uNB, hills.length);
    gl.uniform1i(U.uNR, nr); gl.uniform1i(U.uNL, m.length);
    gl.uniform3f(U.uLow, ...pal.low.map((c) => c / 255)); gl.uniform3f(U.uHigh, ...pal.high.map((c) => c / 255)); gl.uniform3f(U.uLine, ...pal.line.map((c) => c / 255)); gl.uniform3f(U.uLake, ...pal.lake.map((c) => c / 255));
    gl.bindVertexArray(G.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); glDirty = false;
  }
  function boxes() {
    shown = [];
    if (!o.numbers || view.w < 260 || view.h < 200) return;
    for (const l of labels) if (l.a > 0.02 && shown.length < NL - 4) { const [x, y] = css(l.x, l.y); shown.push({ x, y, c: l.c, s: l.s, hw: Math.ceil((l.text.length * charW) / 2) + 4, a: l.a, text: l.text }); }
    for (const p of peaks) if (showable(p.x, p.y, 24) && shown.length < NL) { const [x, y] = css(p.x, p.y), t = String(Math.round(p.h)), tw = t.length * charW; shown.push({ x: x + (3 + tw) / 2, y, c: 1, s: 0, hw: Math.ceil((19 + tw) / 2) + 2, a: 1, text: t, peak: [x, y] }); }
  }
  function drawInk(now) {
    const c = ink, v = view; c.setTransform(v.ir, 0, 0, v.ir, 0, 0); c.clearRect(0, 0, v.w, v.h);
    if (v.w < 260 || v.h < 200) return;
    c.font = `500 13px ${FACE}`; c.fillStyle = rgba(pal.line, 0.94); c.strokeStyle = rgba(pal.line, 1);
    // the grid of the sheet, one square every 200 units, with letters and numbers at the edge
    const sq = 200 * v.s; if (sq > 40) {
      c.lineWidth = 1; c.strokeStyle = rgba(pal.line, 0.11); c.beginPath();
      for (let gx = Math.ceil(v.ox / 200) * 200; gx <= v.ox + v.w / v.s; gx += 200) { const x = Math.round((gx - v.ox) * v.s) + 0.5; c.moveTo(x, 0); c.lineTo(x, v.h); }
      for (let gy = Math.ceil(v.oy / 200) * 200; gy <= v.oy + v.h / v.s; gy += 200) { const y = Math.round((gy - v.oy) * v.s) + 0.5; c.moveTo(0, y); c.lineTo(v.w, y); }
      c.stroke(); c.fillStyle = rgba(pal.line, 0.5); c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      for (let gx = Math.floor(v.ox / 200) * 200; gx < v.ox + v.w / v.s; gx += 200) { const x = (gx + 100 - v.ox) * v.s; if (x > 10 && x < v.w - 28) c.fillText(String.fromCharCode(65 + (gx / 200) % 26), x, v.h - 10); }
      c.textAlign = 'right';
      for (let gy = Math.floor(v.oy / 200) * 200; gy < v.oy + v.h / v.s; gy += 200) { const y = (gy + 100 - v.oy) * v.s; if (y > 10 && y < v.h - 24) c.fillText(String(gy / 200 + 1).padStart(2, '0'), v.w - 10, y + 4.5); }
    }
    if (!o.numbers) return;
    c.textAlign = 'center'; c.fillStyle = rgba(pal.line, 0.94);
    for (const b of shown) {
      if (b.peak) {
        const [x, y] = b.peak; c.globalAlpha = 1; c.lineWidth = 1.4; c.strokeStyle = rgba(pal.line, 1); c.beginPath(); c.moveTo(x, y - 6.4); c.lineTo(x + 5.6, y + 3.6); c.lineTo(x - 5.6, y + 3.6); c.closePath(); c.stroke();
        c.beginPath(); c.arc(x, y + 0.6, 1.1, 0, 6.2832); c.fill(); c.textAlign = 'left'; c.fillText(b.text, x + 11, y + 4.5); c.textAlign = 'center';
      } else { c.save(); c.globalAlpha = b.a; c.translate(b.x, b.y); c.rotate(Math.atan2(b.s, b.c)); c.fillText(b.text, 0, 4.5); c.restore(); }
    }
    c.globalAlpha = 1;
    // a quiet reading beside the pointer
    const age = (now - ptr.t) / 1000, fade = ptr.on ? clamp(1.5 - age * 0.9, 0, 1) : 0;
    if (fade > 0.01 && S.hf) {
      const wx = v.ox + ptr.x / v.s, wy = v.oy + ptr.y / v.s; if (wx > 0 && wx < W && wy > 0 && wy < H) {
        ev(wx, wy, T); const t = `${Math.round(T.h)} m`, w = t.length * charW + 12, x = Math.min(ptr.x + 14, v.w - w - 6), y = Math.max(ptr.y - 26, 6);
        c.globalAlpha = fade * 0.9; c.fillStyle = rgba(pal.low, 0.86); c.fillRect(x, y, w, 20); c.fillStyle = rgba(pal.line, 1); c.textAlign = 'left'; c.fillText(t, x + 6, y + 14.5); c.globalAlpha = 1;
      }
    }
    inkDirty = false;
  }

  // ---- the fallback without WebGL2: the same land, printed once ----
  function paint2d() {
    const v = view, r = Math.min(devicePixelRatio || 1, 2), c = ctx2; mapCv.width = Math.round(v.w * r); mapCv.height = Math.round(v.h * r);
    const sc = 0.5, iw = Math.ceil(v.w * sc), ih = Math.ceil(v.h * sc), tmp = document.createElement('canvas'); tmp.width = iw; tmp.height = ih;
    const img = tmp.getContext('2d').createImageData(iw, ih), d = img.data, Lg = [-0.62, -0.62, 0.5], ln = Math.hypot(...Lg);
    for (let py = 0; py < ih; py++) for (let px = 0; px < iw; px++) {
      ev(v.ox + px / sc / v.s, v.oy + py / sc / v.s, T); const g = [(T.gx / v.s) * 0.24, (T.gy / v.s) * 0.24], nn = Math.hypot(g[0], g[1], 1), sh = (-g[0] * Lg[0] - g[1] * Lg[1] + Lg[2]) / (nn * ln) - Lg[2] / ln;
      let col = mixc(pal.low, pal.high, sstep(150, 1050, T.h)).map((x) => x * (1 + (o.shading / 100) * 1.5 * sh)); if (T.h < LAKE) col = pal.lake;
      const i = (py * iw + px) * 4; d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 255;
    }
    tmp.getContext('2d').putImageData(img, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(tmp, 0, 0, mapCv.width, mapCv.height); c.setTransform(r, 0, 0, r, 0, 0);
    c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = rgba(pal.line, 1);
    const pt = (x, y) => [(x - v.ox) * v.s, (y - v.oy) * v.s];
    for (const [step, width] of [[S.ieff, 1.2], [S.ieff * 5, 2.6]]) {
      c.lineWidth = width; c.beginPath();
      for (let j = 0; j < GH - 1; j++) for (let i = 0; i < GW - 1; i++) {
        const a = S.hf[j * GW + i], b = S.hf[j * GW + i + 1], cc = S.hf[(j + 1) * GW + i + 1], dd = S.hf[(j + 1) * GW + i];
        const lo = Math.min(a, b, cc, dd), hi = Math.max(a, b, cc, dd); if (hi < LAKE + 8) continue;
        for (let L = Math.ceil(lo / step) * step; L <= hi; L += step) {
          if (L < LAKE + 8 || (width < 2 && Math.round(L / step) % 5 === 0)) continue;
          const e = [], x0 = (i - 1) * CELL, y0 = (j - 1) * CELL;
          if ((a < L) !== (b < L)) e.push([x0 + ((L - a) / (b - a)) * CELL, y0]);
          if ((b < L) !== (cc < L)) e.push([x0 + CELL, y0 + ((L - b) / (cc - b)) * CELL]);
          if ((dd < L) !== (cc < L)) e.push([x0 + ((L - dd) / (cc - dd)) * CELL, y0 + CELL]);
          if ((a < L) !== (dd < L)) e.push([x0, y0 + ((L - a) / (dd - a)) * CELL]);
          for (let k = 0; k + 1 < e.length; k += 2) { c.moveTo(...pt(...e[k])); c.lineTo(...pt(...e[k + 1])); }
        }
      }
      c.stroke();
    }
    c.strokeStyle = rgba(pal.lake, 1); c.lineWidth = 2.6; c.beginPath(); for (let i = 0; i < nr; i++) c[i ? 'lineTo' : 'moveTo'](...pt(river[i * 2], river[i * 2 + 1])); c.stroke();
  }

  // ---- the loop ----
  const spring = (p) => { if (p >= 1) return 1; const z = 0.78, w = 8.5, wd = w * Math.sqrt(1 - z * z), t = p * (HILL / 1000); return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t)); };
  function refresh(now, dt) {
    let busy = false, moving = false;
    if (S.riseAt >= 0 && S.k < 1) { const p = clamp((now - S.riseAt - 120) / RISE, 0, 1); S.k = 0.1 + 0.9 * (1 - (1 - p) ** 3); if (p >= 1) { S.k = 1; retryOnce = true; } busy = true; moving = true; }
    for (let i = hills.length - 1; i >= 0; i--) {
      const b = hills[i], p = calm.matches ? 1 : (now - b.t0) / HILL; b.cur = b.A * spring(p); moving = true; busy = true;
      if (p >= 1) { b.cur = b.A; bake(b); hills.splice(i, 1); upload(); retryOnce = true; }
    }
    if (moving || riverDirty) { trace(); riverDirty = false; }
    if (track(dt, retryOnce || (moving && ++tries % 4 === 0))) busy = true;
    retryOnce = false; boxes(); glDirty = true; inkDirty = true;
    return busy;
  }
  function tick(now) {
    frame = 0; const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
    let busy = false;
    if (ready && ((S.k < 1 && S.riseAt >= 0) || hills.length || retryOnce || labels.some((l) => l.a > 0 && l.a < 1))) busy = refresh(now, dt);
    if (glDirty && ready) { if (use2d) { paint2d(); glDirty = false; } else drawGL(); }
    if (inkDirty && ready) drawInk(now);
    const reading = ptr.on && now - ptr.t < 2600;
    if (reading) inkDirty = true;
    if (seen && (busy || reading)) frame = requestAnimationFrame(tick);
  }
  const wake = () => { if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(tick); } };

  // ---- the land arrives in slices, then rises out of the lake ----
  function begin() {
    cancelAnimationFrame(building); const it = build(o.land);
    const step = () => {
      const t0 = performance.now(); let r;
      do { r = it.next(); } while (!r.done && performance.now() - t0 < 7);
      if (!r.done) { building = requestAnimationFrame(step); return; }
      building = 0; S.hf = r.value.hf; S.start = r.value.start; S.seeds = r.value.seeds; S.phase = r.value.phase; hills = []; upload(); plant();
      const first = !ready; ready = true;
      if (first && !calm.matches) { S.k = 0.1; S.riseAt = seen ? performance.now() : -1; } else { S.k = 1; S.riseAt = -1; }
      retryOnce = true; riverDirty = true; layout(); refresh(performance.now(), 0.016); wake();
    };
    step();
  }
  const fontsReady = () => {
    const f = `500 13px ${FACE}`;
    if (document.fonts && !document.fonts.check(f, '0123456789')) document.fonts.load(f, '0123456789 ABCDEFGH m').then(() => { measure(); boxes(); glDirty = inkDirty = true; wake(); }).catch(() => {});
    measure();
  };
  const measure = () => { ink.font = `500 13px ${FACE}`; charW = ink.measureText('0000000000').width / 10 || 7.8; };

  // ---- the hand ----
  const where = (e) => { const r = root.getBoundingClientRect(); return [(e.clientX - r.left) * (view.w / (r.width || view.w)), (e.clientY - r.top) * (view.h / (r.height || view.h))]; };
  function press(cx, cy, sink) {
    if (!ready || !S.hf) return;
    const wx = view.ox + cx / view.s, wy = view.oy + cy / view.s; if (wx < 0 || wy < 0 || wx > W || wy > H) return;
    ev(wx, wy, T); const A = sink ? -clamp(T.h - (LAKE - 55), 140, 520) : 460;
    if (hills.length >= 4) { const b = hills.shift(); b.cur = b.A; bake(b); upload(); }
    hills.push({ x: wx, y: wy, R: 210, A, cur: 0, t0: performance.now() }); ptr.on = false;
    if (!sink) S.seeds.push({ x: wx, y: wy });
    if (S.seeds.length > 12) S.seeds.splice(4, 1);
    if (calm.matches) { const b = hills.pop(); b.cur = b.A; bake(b); upload(); riverDirty = true; refresh(performance.now(), 0.016); }
    glDirty = inkDirty = true; wake(); if (use2d) { paint2d(); }
  }
  const inert = (t) => t && t.closest && t.closest('a, button, input, select, textarea, summary, label, [role="button"], [contenteditable]');
  const host = layer ? root.ownerDocument.defaultView : root;
  host.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || (layer && (inert(e.target) || e.pointerType === 'touch'))) return; const [x, y] = where(e);
    if (x < 0 || y < 0 || x > view.w || y > view.h) return; press(x, y, e.shiftKey);
  }, { signal: off.signal });
  host.addEventListener('pointermove', (e) => {
    const [x, y] = where(e); if (x < 0 || y < 0 || x > view.w || y > view.h) { ptr.on = false; return; }
    ptr = { x, y, t: performance.now(), on: o.numbers && e.pointerType !== 'touch' }; if (ptr.on) { inkDirty = true; wake(); }
  }, { passive: true, signal: off.signal });
  root.addEventListener('pointerleave', () => { ptr.on = false; inkDirty = true; wake(); }, { signal: off.signal });
  root.addEventListener('keydown', (e) => {
    if (layer || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault();
    press(ptr.t > 0 ? ptr.x : view.w * 0.55, ptr.t > 0 ? ptr.y : view.h * 0.5, e.shiftKey);
  }, { signal: off.signal });

  // ---- start ----
  G = makeGL(mapCv);
  if (!G) { mapCv.replaceWith(mapCv.cloneNode()); mapCv = root.querySelector('.mt-contour-lines__map'); ctx2 = mapCv.getContext('2d'); use2d = !!ctx2; }
  const size = new ResizeObserver(() => { layout(); if (ready) { riverDirty = true; refresh(performance.now(), 0.016); wake(); } });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { if (ready && S.riseAt === -1 && S.k < 1 && !calm.matches) S.riseAt = performance.now(); glDirty = inkDirty = true; wake(); } });
  root.style.setProperty('--paper', o.paper); layout(); fontsReady(); sight.observe(root); size.observe(root); begin();

  return {
    update(next) {
      const before = o; o = { ...o, ...next };
      if (next.look && next.look !== before.look && LOOKS[next.look] && (next.paper === undefined || next.paper === LOOKS[before.look]?.low)) o.paper = LOOKS[next.look].low;
      tidy(); pal = palette(o.paper); root.style.setProperty('--paper', o.paper);
      if (o.land !== before.land) { begin(); return; }
      if (o.interval !== before.interval) { layout(); if (ready) { plant(); } }
      if (ready) { riverDirty = true; refresh(performance.now(), 0.016); }
      glDirty = inkDirty = true; wake(); if (use2d && ready) paint2d();
    },
    replay() { if (!ready || calm.matches) return; S.k = 0.1; S.riseAt = performance.now(); labels.forEach((l) => { l.a = 0; l.lvl = null; }); wake(); },
    destroy() {
      off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(building); frame = 0; seen = false;
      if (G) G.gl.getExtension('WEBGL_lose_context')?.loseContext();
      const fresh = mapCv.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); mapCv.replaceWith(fresh);
      ink.setTransform(1, 0, 0, 1, 0, 0); ink.clearRect(0, 0, inkCv.width, inkCv.height);
      root.removeAttribute('data-layer'); root.removeAttribute('tabindex'); root.style.removeProperty('--paper');
    },
  };
}
