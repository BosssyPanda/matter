// Poured terrazzo. Real chips are placed one by one so that none touch, painted stone by stone, then lit by a polished floor's one trick:
// a window shows in it, sharp in the marble, soft in the cement.
const TILE = 1024;                          // one repeat of the floor, in px at 100% chip size; it tiles without a seam

// Each stone: colour, share of the chips, how strongly its veins show.
const MIXES = {
  'Green and ochre': [['#1d4c39', 30, 0.55], ['#ece0c4', 30, 0.34], ['#15181a', 22, 0.7], ['#c98a2b', 18, 0.42]],
  'Slate and white': [['#eff0ec', 34, 0.3], ['#b7bcba', 22, 0.4], ['#3d4952', 26, 0.5], ['#181a1c', 18, 0.6]],
  'Oxblood and bone': [['#6b1f27', 28, 0.5], ['#e7dcc6', 32, 0.32], ['#b4552f', 20, 0.4], ['#1c1716', 20, 0.65]],
  'Lapis and white': [['#1e3f91', 28, 0.5], ['#f0f0e9', 34, 0.3], ['#8fb0d8', 18, 0.35], ['#13161b', 20, 0.65]],
  Sorbet: [['#f2b697', 28, 0.3], ['#9ed3b6', 26, 0.34], ['#f1dd8b', 24, 0.3], ['#b6a0d6', 22, 0.34]],
};
const METALS = { Brass: [0.76, 0.6, 0.31], Zinc: [0.68, 0.71, 0.72], Copper: [0.75, 0.43, 0.27] };

const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); const n = m ? parseInt(m[1], 16) : 0xd98c7e; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const luma = ([r, g, b]) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size, and nothing says when that is over. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// ---- Chips: convex shards placed on a torus, largest first, never closer than a hairline of cement ----
function shard(rand, R) {
  for (;;) {
    const n = 4 + Math.floor(rand() * 4);
    const asp = 1 + 1.9 * rand() ** 2.3;
    const steps = Array.from({ length: n }, () => 0.35 + rand());
    const sum = steps.reduce((x, y) => x + y, 0);
    let a = rand() * 6.283; const raw = [];
    for (let i = 0; i < n; i++) { a += (steps[i] / sum) * 6.283; const r = 0.4 + 0.6 * rand(); raw.push([Math.cos(a) * r * Math.sqrt(asp), (Math.sin(a) * r) / Math.sqrt(asp)]); }
    raw.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const cross = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
    const lo = []; for (const p of raw) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); }
    const up = []; for (let i = raw.length - 1; i >= 0; i--) { const p = raw[i]; while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], p) <= 0) up.pop(); up.push(p); }
    lo.pop(); up.pop(); const h = lo.concat(up);
    if (h.length < 4) continue;
    const t = rand() * 6.283, c = Math.cos(t), s = Math.sin(t);
    let far = 0; const pts = h.map(([x, y]) => { const px = x * c - y * s, py = x * s + y * c; far = Math.max(far, Math.hypot(px, py)); return [px, py]; });
    const k = R / far; const p = []; const nrm = [];
    for (const [x, y] of pts) p.push(x * k, y * k);
    for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length; const dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], l = Math.hypot(dx, dy) || 1; nrm.push(dy / l, -dx / l); }
    return { p, nrm, r: R };
  }
}
const apart = (A, B, dx, dy, g) => {   // true if a separating line leaves at least g between the two
  for (const S of [A.nrm, B.nrm]) for (let i = 0; i < S.length; i += 2) {
    const nx = S[i], ny = S[i + 1]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let j = 0; j < A.p.length; j += 2) { const d = A.p[j] * nx + A.p[j + 1] * ny; if (d < a0) a0 = d; if (d > a1) a1 = d; }
    for (let j = 0; j < B.p.length; j += 2) { const d = (B.p[j] + dx) * nx + (B.p[j + 1] + dy) * ny; if (d < b0) b0 = d; if (d > b1) b1 = d; }
    if (b0 - a1 >= g || a0 - b1 >= g) return true;
  }
  return false;
};

function pour(seed, size, amount) {
  const rand = seeded(seed);
  const dmax = 118 * size, dmin = Math.max(dmax / 28, 4);
  const gap = 1.5 + 0.75 * size;
  const aim = (0.27 + 0.0042 * amount) * TILE * TILE;       // area of stone to place
  const K = 17, ratio = (dmin / dmax) ** (1 / (K - 1));
  const cell = Math.max(6, dmax / 9), N = Math.floor(TILE / cell), cs = TILE / N;
  const grid = Array.from({ length: N * N }, () => []); const chips = []; const seen = new Int32Array(40000); let stamp = 0;
  const weights = Array.from({ length: K }, (_, c) => (dmax * ratio ** c) ** 1.05); const wsum = weights.reduce((x, y) => x + y, 0);
  let carry = 0;
  for (let c = 0; c < K; c++) {
    const d = dmax * ratio ** c; let want = (aim * weights[c]) / wsum + carry; let fails = 0; let held = null; let tries = 0; let R = 0;
    while (want > 0 && fails < (c < 6 ? 55 : 80) && chips.length < 9000) {
      if (!held || tries >= 3) { R = (d / 2) * (0.84 + 0.3 * rand()); held = shard(rand, R); tries = 0; } tries++; const sh = held;
      const x = rand() * TILE, y = rand() * TILE; const reach = R + gap;
      const i0 = Math.floor((x - reach) / cs), i1 = Math.floor((x + reach) / cs), j0 = Math.floor((y - reach) / cs), j1 = Math.floor((y + reach) / cs);
      stamp++; let ok = true;
      scan: for (let j = j0; j <= j1 && ok; j++) for (let i = i0; i <= i1; i++) {
        for (const id of grid[(((j % N) + N) % N) * N + (((i % N) + N) % N)]) {
          if (seen[id] === stamp) continue; seen[id] = stamp; const o = chips[id];
          let dx = o.x - x, dy = o.y - y; dx -= TILE * Math.round(dx / TILE); dy -= TILE * Math.round(dy / TILE);
          const lim = R + o.r + gap; if (dx * dx + dy * dy >= lim * lim) continue;
          if (!apart(sh, o, dx, dy, gap)) { ok = false; break scan; }
        }
      }
      if (!ok) { fails++; continue; }
      fails = 0; tries = 3;
      let area = 0; for (let k = 0; k < sh.p.length; k += 2) { const l = (k + 2) % sh.p.length; area += sh.p[k] * sh.p[l + 1] - sh.p[l] * sh.p[k + 1]; }
      want -= Math.abs(area) / 2;
      const id = chips.length; chips.push({ x, y, r: R, p: sh.p, nrm: sh.nrm, seed: Math.floor(rand() * 1e9), pick: rand() });
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) grid[(((j % N) + N) % N) * N + (((i % N) + N) % N)].push(id);
    }
    carry = Math.max(0, want);
  }
  return chips;
}

// ---- Painting one chip: its colour, a cloud or two, a few veins, a hair of shadow round the edge ----
function paintChip(ctx, chip, stone, k, ox, oy) {
  const rand = seeded(chip.seed); const R = chip.r;
  const f = 1 + (rand() - 0.5) * 0.15, tint = (rand() - 0.5) * 9;
  const base = [clamp(stone.c[0] * f + tint, 0, 255), clamp(stone.c[1] * f, 0, 255), clamp(stone.c[2] * f - tint * 0.6, 0, 255)];
  const path = new Path2D(); for (let i = 0; i < chip.p.length; i += 2) (i ? path.lineTo(chip.p[i], chip.p[i + 1]) : path.moveTo(chip.p[i], chip.p[i + 1])); path.closePath();
  ctx.setTransform(k, 0, 0, k, (chip.x + ox) * k, (chip.y + oy) * k);
  ctx.fillStyle = rgb(base); ctx.fill(path);
  if (R > 4.5) {
    ctx.save(); ctx.clip(path);
    const dark = luma(base) < 0.38;
    for (let n = 0; n < 3; n++) {
      const gx = (rand() - 0.5) * R * 1.2, gy = (rand() - 0.5) * R * 1.2, gr = R * (0.6 + 0.8 * rand());
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, gr); const tone = n === 1 ? mixc(base, [0, 0, 0], 0.5) : mixc(base, [255, 255, 255], dark ? 0.28 : 0.45);
      g.addColorStop(0, rgb(tone, n === 1 ? 0.34 : 0.26)); g.addColorStop(1, rgb(tone, 0)); ctx.fillStyle = g; ctx.fillRect(-R * 2, -R * 2, R * 4, R * 4);
    }
    if (R > 11) for (let n = 0; n < Math.min(46, R * 1.3); n++) {          // crystals: a few specks lighter or darker than the stone
      const a = rand() * 6.283, d = Math.sqrt(rand()) * R * 0.9; ctx.fillStyle = rgb(rand() < 0.5 ? mixc(base, [255, 255, 255], 0.5) : mixc(base, [0, 0, 0], 0.4), 0.12 + 0.18 * rand());
      ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 0.35 + rand() * 0.55, 0, 6.283); ctx.fill();
    }
    const veinC = dark ? mixc(base, [255, 255, 255], 0.8) : mixc(base, [48, 34, 22], 0.58);
    const count = R > 44 ? 4 : R > 17 ? 3 : R > 7 ? 2 : 0; const grain = rand() * Math.PI;
    for (let v = 0; v < count; v++) {
      if (rand() < 0.14) continue;
      const ang = grain + (rand() - 0.5) * 0.8, off = (rand() - 0.5) * R * 1.3, cx = -Math.sin(ang) * off, cy = Math.cos(ang) * off, len = R * 2.7, segs = 8; const pts = [];
      for (let i = 0; i <= segs; i++) { const t = (i / segs - 0.5) * len, w = (rand() - 0.5) * R * 0.34; pts.push([cx + Math.cos(ang) * t - Math.sin(ang) * w, cy + Math.sin(ang) * t + Math.cos(ang) * w]); }
      const trace = (list) => { ctx.beginPath(); ctx.moveTo(list[0][0], list[0][1]); for (let i = 1; i < list.length - 1; i++) ctx.quadraticCurveTo(list[i][0], list[i][1], (list[i][0] + list[i + 1][0]) / 2, (list[i][1] + list[i + 1][1]) / 2); ctx.lineTo(list[list.length - 1][0], list[list.length - 1][1]); ctx.lineCap = 'round'; };
      const line = (list, width, a) => { trace(list); ctx.lineWidth = width; ctx.strokeStyle = rgb(veinC, a); ctx.stroke(); };
      line(pts, Math.max(1.6, R * 0.09), 0.12 * stone.s); line(pts, Math.max(0.6, R * 0.02 * (0.6 + rand())), (0.32 + 0.38 * rand()) * stone.s * 1.4);
      if (R > 13) for (let b = 0; b < 2; b++) {                              // a branch or two leaves the vein
        const from = pts[2 + Math.floor(rand() * (segs - 3))], ba = ang + (rand() < 0.5 ? -1 : 1) * (0.5 + 0.6 * rand()); const twig = [from]; let tx = from[0], ty = from[1], ta = ba;
        for (let i = 0; i < 5; i++) { ta += (rand() - 0.5) * 0.7; tx += Math.cos(ta) * R * 0.2; ty += Math.sin(ta) * R * 0.2; twig.push([tx, ty]); }
        line(twig, Math.max(0.45, R * 0.011), 0.22 * stone.s * (0.6 + rand()));
      }
    }
    ctx.restore();
  }
  ctx.lineWidth = 0.7; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(12,8,6,0.2)'; ctx.stroke(path);
}
const near = (chip, ox, oy) => [[0, 0]].concat(chip.x - chip.r < 0 ? [[TILE, 0]] : [], chip.x + chip.r > TILE ? [[-TILE, 0]] : [], chip.y - chip.r < 0 ? [[0, TILE]] : [], chip.y + chip.r > TILE ? [[0, -TILE]] : [], chip.x - chip.r < 0 && chip.y - chip.r < 0 ? [[TILE, TILE]] : [], chip.x + chip.r > TILE && chip.y - chip.r < 0 ? [[-TILE, TILE]] : [], chip.x - chip.r < 0 && chip.y + chip.r > TILE ? [[TILE, -TILE]] : [], chip.x + chip.r > TILE && chip.y + chip.r > TILE ? [[-TILE, -TILE]] : []).map(([a, b]) => [a + ox, b + oy]);

function stonesOf(name) {
  const mix = MIXES[name] || MIXES['Green and ochre']; const total = mix.reduce((s, m) => s + m[1], 0); let acc = 0;
  return mix.map(([h, w, s]) => ({ c: hex(h), s, upto: (acc += w / total) }));
}

// ---- The shader: cement, chips, brass, and the window in the polish ----
const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const COMMON = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec3 lin(vec3 c) { return pow(max(c, 0.), vec3(2.2)); }
vec3 gam(vec3 c) { return pow(max(c, 0.), vec3(1. / 2.2)); }`;

// Pass one: everything that does not move while the window does. Colour and coverage go to one texture, the rest to another.
const BASE = `#version 300 es
precision highp float;
uniform sampler2D tA, tB, deco;
uniform vec2 res; uniform float scale, tile, front, vert, panel, sw, gap, onDeco, waving;
uniform vec3 cement, metal;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
${COMMON}
float pits(vec2 p) {
  vec2 g = p / 9., id = floor(g), f = fract(g) - .5; float h = hash(id);
  vec2 off = (vec2(hash(id + 3.1), hash(id + 7.7)) - .5) * .55; float r = (.055 + .07 * hash(id + 1.3));
  return step(.935, h) * (1. - smoothstep(r * .55, r, length(f - off)));
}
float grains(vec2 p, float cell, float fill, float rad) {
  vec2 g = p / cell, id = floor(g), f = fract(g) - .5; float h = hash(id + cell);
  vec2 off = (vec2(hash(id + 2.3), hash(id + 5.9)) - .5) * .6;
  return (1. - smoothstep(rad * .55, rad, length(f - off))) * (step(1. - fill, h) - step(h, fill));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y * scale - gl_FragCoord.y) / scale; float aa = 1. / scale;
  float s = vert > .5 ? p.x : p.y, a = vert > .5 ? p.y : p.x;
  float hasPanel = step(0., panel), c0 = panel + sw * .5, dS = s - c0;
  float strip = hasPanel * (1. - smoothstep(sw * .5 - aa * .5, sw * .5 + aa * .5, abs(dS)));
  float field = mix(1., smoothstep(sw * .5 + gap, sw * .5 + gap + aa, dS), hasPanel);

  // cement: troweled clouds, sand of three sizes, a few pinholes
  float m1 = fbm(p / 260.), m2 = fbm(p / 47. + 3.1), grain = hash(floor(p * scale)) - .5;
  vec3 cem = cement * (1. + .09 * (m1 - .5) + .045 * (m2 - .5) + .035 * grain);
  cem *= 1. + .085 * grains(p, 3.1, .1, .3) + .06 * grains(p + 40., 7.3, .06, .3) + .04 * grains(p + 9., 1.9, .12, .3);
  cem *= 1. - .55 * pits(p);

  // the stones
  vec2 uv = p / tile; vec4 ca = texture(tA, uv), cb = texture(tB, uv);
  float kk = waving > .5 ? smoothstep(-1.5, 1.5, front - p.x) : 1.;
  vec4 ch = (waving > .5 ? mix(ca, cb, kk) : cb) * field; float cov = ch.a;
  vec3 sc = cov > .004 ? ch.rgb / cov : cement;
  vec3 dv = (sc - cement) * vec3(.95, 1., .75); float dd = length(dv);
  if (dd < .2) sc += (dot(cement, vec3(.299, .587, .114)) > .5 ? -1. : 1.) * (.2 - dd) * 1.15;
  sc = clamp(sc, 0., 1.);
  sc *= 1. + .13 * (fbm(p / 21. + 5.) - .5) + .06 * (vn(p * 1.6) - .5) + .04 * grain;
  float lumS = dot(sc, vec3(.299, .587, .114)), stoneG = .62 + .38 * (1. - lumS);
  vec3 base = mix(cem, sc, cov);
  vec4 dc = texture(deco, p / res) * onDeco; base = base * (1. - dc.a) + dc.rgb;

  // the divider: brushed metal, a dark seam on both sides, a bright hair on the lamp side
  float br = vn(vec2(a * .33, s * 3.1)) * .55 + vn(vec2(a * .07, s * 1.1)) * .45;
  vec3 mcol = metal * (.8 + .34 * br) * (1. - .24 * smoothstep(.5, .78, fbm(vec2(a / 38., s * .3))));
  base = mix(base, mcol, strip);
  base += strip * .14 * exp(-pow((dS + sw * .5 - .6 * aa) / (.7 * aa), 2.)) * vec3(1., .96, .85);
  float e = abs(abs(dS) - sw * .5); base *= 1. - .4 * hasPanel * exp(-pow(e / (.75 * aa), 2.));

  // the pour: a trowel line sweeps over the old floor; behind it the new one is wet
  float behind = front - p.x;
  float wet = waving > .5 ? (1. - smoothstep(0., 260., behind)) * step(0., behind) : 0.;
  float trowel = waving > .5 ? exp(-pow(behind / 2.2, 2.)) : 0.;
  o0 = vec4(clamp(base, 0., 1.), cov); o1 = vec4(strip, stoneG, wet, trowel);
}`;

// Pass two: only the window in the polish. Cheap, so moving it costs almost nothing.
const SHINE = `#version 300 es
precision highp float;
uniform sampler2D tBase, tMask;
uniform vec2 res; uniform float scale, polish, skew; uniform vec3 metal; uniform vec4 win;
out vec4 outc;
${COMMON}
float band(float x, float lo, float hi, float w) { return smoothstep(lo - w, lo + w, x) - smoothstep(hi - w, hi + w, x); }
// The window as the floor shows it: three panes over two, bars between. Blur is how rough the surface is.
vec2 windowIn(vec2 p, float blur) {
  vec2 q = p - win.xy; q.x -= q.y * skew; vec2 u = q / win.zw; vec2 w = vec2(blur) / win.zw;
  float f = .035, m = .03, pw = (1. - 2. * f - 2. * m) / 3., ph = (1. - 2. * f - m) / 2.;
  float cols = 0.; for (int k = 0; k < 3; k++) { float lo = -.5 + f + float(k) * (pw + m); cols += band(u.x, lo, lo + pw, w.x); }
  float top = band(u.y, -.5 + f, -.5 + f + ph, w.y), bot = band(u.y, -.5 + f + ph + m, .5 - f, w.y);
  return cols * vec2(top, bot);        // x: the lower view (street, warm and dim), y: the sky (bright, cool)
}
void main() {
  ivec2 px = ivec2(gl_FragCoord.xy); vec4 b = texelFetch(tBase, px, 0), m = texelFetch(tMask, px, 0);
  vec2 p = vec2(gl_FragCoord.x, res.y * scale - gl_FragCoord.y) / scale;
  float cov = b.a, strip = m.r, stoneG = m.g, wet = m.b, trowel = m.a, pol = polish;
  vec2 ws = windowIn(p, mix(18., .8, pow(pol, .4))), wcs = windowIn(p, mix(70., 12., pow(pol, .8)));
  float rs = ws.x * .5 + ws.y, rc = wcs.x * .5 + wcs.y;
  float tone = mix(wcs.x / (wcs.x + wcs.y + 1e-3), ws.x / (ws.x + ws.y + 1e-3), cov);
  float iS = mix(.04, 1.12, pow(pol, 1.1)), iC = mix(.025, .5, pow(pol, 1.5));
  float refl = mix(rc * iC, rs * iS * stoneG, cov);
  refl = mix(refl, rs * mix(.08, 1.15, pow(pol, 1.1)), strip);
  vec2 dv2 = (p - win.xy) / (win.zw * 1.15); float spill = exp(-dot(dv2, dv2) * 1.7);
  refl += spill * .09 * pol * mix(.6, 1., cov);
  { float sw_ = vn(vec2(dot(p, vec2(.93, .37)) * .8, dot(p, vec2(-.37, .93)) * .035)), sh_ = vn(vec2(dot(p, vec2(-.6, .8)) * 1.1, dot(p, vec2(.8, .6)) * .03) + 7.); refl *= .88 + .17 * sw_ + .1 * sh_ * pol; }
  refl *= 1. - wet * .92;
  vec3 sky = mix(vec3(.98, 1., 1.06), vec3(1.08, .84, .62), tone); vec3 wc = mix(sky, sky * normalize(metal + .2) * 1.45, strip);
  // a dim room: the corners fall away, and the window lights the floor round it
  vec2 uv = p / res; float room = 1. - .34 * pow(length((uv - vec2(.5, .42)) * vec2(1.05, 1.15)), 1.7) + .16 * spill * pol;
  vec3 L = lin(b.rgb) * mix(.94, .55, strip) * room * (1. - .2 * wet);
  float rr = clamp(refl, 0., 1.) * .84;
  vec3 col = L * (1. - rr * .62) + lin(wc) * rr + trowel * vec3(.34, .3, .24);
  col = gam(col);
  col += (hash(gl_FragCoord.xy) - .5) / 255.;
  outc = vec4(clamp(col, 0., 1.), 1.);
}`;

export function mount(root, options = {}) {
  let o = { stones: 'Green and ochre', size: 100, amount: 85, polish: 70, pour: 7, divider: 'Brass', ...options };
  const canvas = root.querySelector('.mt-poured-terrazzo__floor');
  const plate = root.querySelector('.mt-poured-terrazzo__plate');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return { update() {}, destroy() {}, replay() {} };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const layer = !!root.closest('.matter-layer');
  if (layer) root.setAttribute('data-layer', '');

  const build = (fragment) => {
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) { const sh = gl.createShader(type); gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(program, sh); }
    gl.bindAttribLocation(program, 0, 'p'); gl.linkProgram(program);
    const at = {}; return { program, U: (n) => (at[n] ??= gl.getUniformLocation(program, n)) };
  };
  const first = build(BASE); const second = build(SHINE);
  const target = gl.createFramebuffer(); const layers = [gl.createTexture(), gl.createTexture()];
  for (const t of layers) { gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
  let dirty = true;
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const makeTex = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const floors = [makeTex(), makeTex()]; const decal = makeTex();
  gl.bindTexture(gl.TEXTURE_2D, decal); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const paper = document.createElement('canvas'); const pen = paper.getContext('2d');

  let w = 2; let h = 2; let scale = 1; let frame = 0; let last = 0; let seen = true; let cur = 0;
  let panel = -1; let vert = 1; let sw = 7; let rest = { x: 0, y: 0, w: 400, h: 300 };
  let ball = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 }; let wave = null; let hovering = false; let pointer = [0, 0];
  const cache = new Map(); let shown = null;
  const read = (name, fallback) => getComputedStyle(root).getPropertyValue(name).trim() || fallback;

  const geometry = () => { const key = `${o.pour}|${o.size}|${o.amount}`; if (!cache.has(key)) { cache.set(key, pour(Number(o.pour), Number(o.size) / 100, Number(o.amount))); if (cache.size > 3) cache.delete(cache.keys().next().value); } return cache.get(key); };
  function raster(target) {
    const chips = geometry(); const stones = stonesOf(o.stones); const k = scale; const S = Math.round(TILE * k);
    paper.width = S; paper.height = S; pen.clearRect(0, 0, S, S);
    for (const c of chips) { const st = stones.find((x) => c.pick <= x.upto) || stones[stones.length - 1]; for (const [ox, oy] of near(c, 0, 0)) paintChip(pen, c, st, k, ox, oy); }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, floors[target]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
  }
  // Marks that belong to the plain cement only: one hairline crack that starts at the divider, a few stray chips.
  function decals() {
    const cement = hex(read('--ground', '#d98c7e')); const k = scale;
    if (layer || panel < 0) { paper.width = 2; paper.height = 2; pen.clearRect(0, 0, 2, 2); gl.bindTexture(gl.TEXTURE_2D, decal); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper); return; }
    paper.width = Math.max(2, Math.round(w * k)); paper.height = Math.max(2, Math.round(h * k)); pen.clearRect(0, 0, paper.width, paper.height); pen.setTransform(k, 0, 0, k, 0, 0);
    const rand = seeded(Number(o.pour) * 31 + 5); const T = vert ? [panel, h] : [w, panel];   // the cement area is T[0] wide, T[1] tall
    const point = (u, v) => (vert ? [u, v] : [v, u]);
    const dark = mixc(cement, [0, 0, 0], 0.62), lip = mixc(cement, [255, 255, 255], 0.55);
    let u = vert ? panel : panel, v = (vert ? h : w) * (0.8 + 0.06 * rand()); let ang = Math.PI + (rand() - 0.5) * 0.3; const along = vert ? T[0] : T[1];
    const path = [point(u, v)]; const reach = along * (0.52 + 0.2 * rand());
    for (let run = 0; run < reach; ) { const step = 4 + 9 * rand(); ang += (rand() - 0.5) * 0.7; ang = Math.PI + clamp(ang - Math.PI, -0.75, 0.75); u += Math.cos(ang) * step; v += Math.sin(ang) * step * 0.9 - 0.12 * step; path.push(point(u, v)); run += step; }
    const draw = (pts, width, a, shift) => { for (let i = 1; i < pts.length; i++) { const f = 1 - i / pts.length; pen.beginPath(); pen.moveTo(pts[i - 1][0] + shift, pts[i - 1][1] + shift); pen.lineTo(pts[i][0] + shift, pts[i][1] + shift); pen.lineWidth = width * (0.45 + 0.7 * f); pen.lineCap = 'round'; pen.strokeStyle = rgb(shift ? lip : dark, a * (0.3 + 0.7 * f)); pen.stroke(); } };
    draw(path, 0.85, 0.8, 0); draw(path, 0.6, 0.28, 0.8);
    const b0 = Math.floor(path.length * 0.4); const twig = [path[b0]]; let bu = path[b0][vert ? 0 : 1], bv = path[b0][vert ? 1 : 0], ba = Math.PI + 0.7 * (rand() < 0.5 ? -1 : 1);
    for (let i = 0; i < 7; i++) { ba += (rand() - 0.5) * 0.6; bu += Math.cos(ba) * (3 + 5 * rand()); bv += Math.sin(ba) * (3 + 5 * rand()); twig.push(point(bu, bv)); }
    draw(twig, 0.6, 0.6, 0);
    const stones = stonesOf(o.stones);
    for (let i = 0; i < 6; i++) {
      const R = 1.4 + rand() * 2.6; const sh = shard(rand, R); const st = stones[Math.floor(rand() * stones.length)];
      const x = vert ? 14 + rand() * (panel - 28) : 14 + rand() * (w - 28), y = vert ? 14 + rand() * (h - 28) : 14 + rand() * (panel - 28);
      paintChip(pen, { x, y, r: R, p: sh.p, nrm: sh.nrm, seed: Math.floor(rand() * 1e9) }, st, k, 0, 0);
    }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, decal); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper);
  }

  function layout() {
    const r = root.getBoundingClientRect(); const box = boxOf(root); w = Math.max(2, box.width); h = Math.max(2, box.height); scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
    if (layer) { panel = -1; sw = 0; rest = { x: w * 0.56, y: h * 0.4, w: Math.max(260, w * 0.42), h: h * 0.62 }; }
    else {
      const p = plate.getBoundingClientRect(); vert = p.width < r.width * 0.9 ? 1 : 0; panel = vert ? (p.right - r.left) * (w / (r.width || w)) : (p.bottom - r.top) * (h / (r.height || h)); sw = clamp(Math.round((vert ? w : h) * 0.012), 6, 11);
      rest = { x: vert ? panel + w * 0.07 : w * 0.55, y: vert ? h * 0.45 : panel + h * 0.3, w: Math.max(230, w * 0.43), h: Math.max(150, h * (vert ? 0.58 : 0.46)) };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    layers.forEach((t, i) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); dirty = true;
    if (!hovering) { ball.tx = rest.x; ball.ty = rest.y; }
  }
  function paintBase() {
    const metal = METALS[o.divider] || METALS.Brass; const cement = hex(read('--ground', '#d98c7e')).map((v) => v / 255); const { U } = first;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(first.program);
    gl.uniform2f(U('res'), canvas.width / scale, canvas.height / scale); gl.uniform1f(U('scale'), scale); gl.uniform1f(U('tile'), TILE);
    gl.uniform1f(U('front'), wave === null ? 1e5 : wave); gl.uniform1f(U('waving'), wave === null ? 0 : 1);
    gl.uniform1f(U('vert'), vert); gl.uniform1f(U('panel'), panel); gl.uniform1f(U('sw'), sw); gl.uniform1f(U('gap'), 1.7 + 0.7 * (o.size / 100)); gl.uniform1f(U('onDeco'), layer ? 0 : 1);
    gl.uniform3fv(U('cement'), cement); gl.uniform3fv(U('metal'), metal);
    for (const [i, t] of [[0, floors[cur]], [1, floors[1 - cur]], [2, decal]]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }
    gl.uniform1i(U('tA'), 0); gl.uniform1i(U('tB'), wave === null ? 0 : 1); gl.uniform1i(U('deco'), 2);
    gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); dirty = false;
  }
  function draw() {
    if (dirty || wave !== null) paintBase();
    const metal = METALS[o.divider] || METALS.Brass; const { U } = second;
    gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(second.program);
    gl.uniform2f(U('res'), canvas.width / scale, canvas.height / scale); gl.uniform1f(U('scale'), scale); gl.uniform1f(U('polish'), o.polish / 100); gl.uniform1f(U('skew'), 0.2);
    gl.uniform3fv(U('metal'), metal); gl.uniform4f(U('win'), ball.x, ball.y, rest.w, rest.h);
    for (const [i, t] of [[0, layers[0]], [1, layers[1]]]) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }
    gl.uniform1i(U('tBase'), 0); gl.uniform1i(U('tMask'), 1);
    gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let waveStart = 0;
  function tick(t) {
    const dt = Math.min(0.033, Math.max(0.001, (t - last) / 1000)); last = t;
    const kx = 95, c = 2 * 0.74 * Math.sqrt(kx);                       // heavy: a window across a floor does not snap
    ball.vx += ((ball.tx - ball.x) * kx - ball.vx * c) * dt; ball.vy += ((ball.ty - ball.y) * kx - ball.vy * c) * dt; ball.x += ball.vx * dt; ball.y += ball.vy * dt;
    if (wave !== null) { const q = Math.min(1, (t - waveStart) / 760); wave = (1 - (1 - q) ** 3) * (w + 340) - 40; if (q >= 1) { wave = null; cur = 1 - cur; } }
    draw();
    const still = Math.abs(ball.vx) + Math.abs(ball.vy) < 0.4 && Math.abs(ball.tx - ball.x) + Math.abs(ball.ty - ball.y) < 0.3 && wave === null;
    if (still) { ball.x = ball.tx; ball.y = ball.ty; ball.vx = ball.vy = 0; draw(); }
    frame = !still && seen ? requestAnimationFrame(tick) : 0;
  }
  const run = () => { if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  const settle = () => { ball.x = ball.tx; ball.y = ball.ty; ball.vx = ball.vy = 0; draw(); };

  const aim = (e) => { const r = root.getBoundingClientRect(); pointer = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; ball.tx = rest.x + (pointer[0] - 0.5) * w * 1.15; ball.ty = rest.y + (pointer[1] - 0.5) * h * 0.7; if (calm.matches) settle(); else run(); };
  const home = () => { hovering = false; ball.tx = rest.x; ball.ty = rest.y; if (calm.matches) settle(); else run(); };
  const where = layer ? root.ownerDocument.defaultView : root;
  where.addEventListener('pointermove', (e) => { hovering = true; aim(e); }, { signal: off.signal });
  (layer ? root.ownerDocument.documentElement : root).addEventListener('pointerleave', home, { signal: off.signal });

  let rasterAt = 0;
  function fit() {
    layout(); if (rasterAt !== scale) { raster(cur); rasterAt = scale; } decals(); dirty = true; draw();
  }
  const size = new ResizeObserver(() => { fit(); });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { draw(); if (ball.x !== ball.tx || wave !== null) run(); } }); sight.observe(root);
  layout(); raster(cur); rasterAt = scale; decals();
  const intro = () => { if (calm.matches) { ball.x = ball.tx = rest.x; ball.y = ball.ty = rest.y; draw(); return; } ball.x = -rest.w * 0.55; ball.y = rest.y - h * 0.14; ball.vx = 0; ball.vy = 0; ball.tx = rest.x; ball.ty = rest.y; draw(); run(); };
  intro(); size.observe(root); if (!layer) size.observe(plate);
  shown = { pour: o.pour, size: o.size, amount: o.amount, stones: o.stones, ground: read('--ground', '') };
  return {
    update(more) {
      const before = o; o = { ...o, ...more }; const changed = before.divider !== o.divider || before.size !== o.size || before.stones !== o.stones || before.pour !== o.pour || before.amount !== o.amount;
      const ground = read('--ground', ''); const geo = shown.size !== o.size || shown.amount !== o.amount; const looks = shown.stones !== o.stones;
      if (shown.pour !== o.pour) {
        if (wave !== null) { wave = null; cur = 1 - cur; }
        raster(1 - cur); decals();
        if (calm.matches) { cur = 1 - cur; } else { wave = -40; waveStart = performance.now(); }
      } else if (geo || looks) { raster(cur); decals(); } else if (ground !== shown.ground) { decals(); dirty = true; }
      shown = { pour: o.pour, size: o.size, amount: o.amount, stones: o.stones, ground };
      if (changed) dirty = true; draw(); if (wave !== null) run();
    },
    replay() { intro(); },
    destroy() {
      off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); frame = 0; seen = false;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh);
      root.removeAttribute('data-layer'); paper.width = 1; paper.height = 1;
    },
  };
}
