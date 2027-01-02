// Poured paint. The headline is a set of raised letters on a board, a colour card is printed on the same board, and enamel is poured over the top edge of all of it.
// The paint really flows: a height field in half floats, a thin film that only moves where it is thick enough and steep enough, held up by the letters, running off the bottom edge.
// Normals, one lamp close to the board, one window.
const SPS = 2400;                 // simulation steps per second of the pour
const MAXSTEP = 110;              // steps in one frame at most
const FLUSH = 0.85;               // seconds the old coat takes to slide off before a new pour
const END = 3100;                 // steps of one pour until it has come to rest for the picture (1.3 s)
const G0 = 0.44;                  // gravity on the board, in film thickness per cell
const TAU = 0.42;                  // yield stress of the enamel
const HS = 2.3;                   // px of paint per unit of film
const NCUR = 12;                  // most curtains of paint in one pour
const PERCENT = { 'extra-expanded': 150, 'semi-condensed': 87.5, normal: 100 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lin = (c) => c.map((v) => Math.pow(v / 255, 2.2));
const relLum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const x = relLum(a), y = relLum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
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
/** The same letters of luck every time for the same words: small numbers that never change between draws. */
function prng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hashOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Safari draws no canvas text at another width: the width of the face itself is set for the moment of drawing. */
function atWidth(family, stretch, work) {
  if ('fontStretch' in CanvasRenderingContext2D.prototype || !document.fonts) return work();
  const bare = (s) => s.split(',')[0].replace(/["']/g, '').trim();
  const held = [...document.fonts].filter((f) => bare(f.family) === bare(family) && f.stretch.includes(' ')).map((f) => [f, f.stretch]);
  try {
    for (const [f, range] of held) { const [lo, hi] = range.split(' ').map(parseFloat); f.stretch = `${Math.min(hi, Math.max(lo, PERCENT[stretch] || 100))}%`; }
    return work();
  } finally { for (const [f, range] of held) f.stretch = range; }
}
function setFont(ctx, weight, px, stretch, spacing) {
  ctx.font = `${weight} ${px}px Anybody, sans-serif`;
  if ('fontStretch' in ctx) ctx.fontStretch = stretch;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${(spacing * px).toFixed(2)}px`;
  if ('fontKerning' in ctx) ctx.fontKerning = 'normal';
}

// ---------------------------------------------------------------- shaders
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y); }`;

// One step of the film. Every move of paint from one cell to another is the same number added to one and taken from the other, in whole
// steps of 1/512, so nothing is made or lost by the half floats. Type in .g: 0 paint may be here, 1 letter or wall, 2 drain (the bottom edge: paint runs off).
// The paint comes in along the top edge: a thin coat over the whole width and up to twelve curtains, each with its own place, width, amount and time.
const SIM = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uS; uniform ivec2 uN; uniform vec2 uG; uniform float uTau, uK, uKp, uSeed; uniform vec4 uPour; uniform vec2 uBand;
uniform vec4 uCur[${NCUR}]; uniform vec4 uCurB[${NCUR}];
out vec4 o;
${NOISE}
const float Q = 512.;
vec4 cellAt(ivec2 p) { if (p.x < 0 || p.y < 0 || p.x >= uN.x || p.y >= uN.y) return vec4(0., 1., 0., 0.); return texelFetch(uS, p, 0); }
bool solid(vec4 s) { return s.g > .5 && s.g < 1.5; }
// the coat along the top edge holds firmer, so it stays as a band and only the curtains leave it
float bandMul(vec2 m) {
  if (m.y > uBand.y * 1.6) return 1.;
  float bh = uBand.y * (.65 + .7 * vn(vec2(m.x * .011, uSeed * 2.))) + uBand.y * .25 * vn(vec2(m.x * .03, 4. + uSeed));
  float open = 0.;
  for (int i = 0; i < ${NCUR}; i++) {
    vec4 cu = uCur[i]; if (cu.z <= 0.) continue;
    float act = step(cu.w - .02, uPour.x) * (1. - clamp((uPour.x - uCurB[i].x) / .5, 0., 1.));
    open = max(open, act * (1. - smoothstep(cu.y * .8, cu.y * 1.2, abs(m.x - cu.x))));
  }
  return 1. + uBand.x * (1. - smoothstep(bh * .1, bh * 1.25, m.y)) * (1. - .92 * open);
}
float flux(float ha, float hb, vec2 d, vec2 pa, vec2 pb) {
  float len = length(d);
  float s = ((ha - hb) * uKp + dot(uG, d)) / len;
  float hd = s > 0. ? ha : hb;
  vec2 m = (pa + pb) * .5;
  float tau = uTau * (.7 + .6 * vn(m * .05 + uSeed)) * bandMul(m);
  float e = max(0., hd * abs(s) - tau);
  float diag = len > 1.1 ? 1. : 0.;
  float f = min(uK * e * hd * (1. - .5 * diag), (.22 - .11 * diag) * hd);
  f = floor(f * Q) / Q;
  return s > 0. ? f : -f;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 c = cellAt(p);
  if (c.g > 1.5) { o = vec4(0., c.g, 0., 0.); return; }
  if (c.g > .5) {
    float s = 0., n = 0.;
    ivec2 D4[4] = ivec2[4](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1));
    for (int i = 0; i < 4; i++) { vec4 q = cellAt(p + D4[i]); if (q.g < .5 || q.g > 1.5) { s += q.r; n += 1.; } }
    o = vec4(n > 0. ? s / n : 0., c.g, 0., 0.); return;
  }
  float h = c.r, acc = 0.;
  ivec2 D[8] = ivec2[8](ivec2(1, 0), ivec2(-1, 0), ivec2(0, 1), ivec2(0, -1), ivec2(1, 1), ivec2(-1, 1), ivec2(1, -1), ivec2(-1, -1));
  for (int i = 0; i < 8; i++) {
    ivec2 d = D[i]; vec4 q = cellAt(p + d);
    if (solid(q)) continue;
    if (i >= 4 && (solid(cellAt(p + ivec2(d.x, 0))) || solid(cellAt(p + ivec2(0, d.y))))) continue;
    acc -= flux(h, q.r, vec2(d), vec2(p), vec2(p + d));
  }
  h += acc;
  if (p.y < 3) {
    float x = float(p.x) + .5, t = uPour.x;
    float r = uPour.y * (.6 + .8 * vn(vec2(x * .007, uSeed * 3.)));
    for (int i = 0; i < ${NCUR}; i++) {
      vec4 cu = uCur[i]; if (cu.z <= 0.) continue;
      vec4 cb = uCurB[i];
      float env = clamp((t - cu.w) / .09, 0., 1.) * (1. - clamp((t - cb.x) / .22, 0., 1.));
      if (env <= 0.) continue;
      float hw = cu.y * (1. + .3 * (vn(vec2(x * .035 + cb.y, 3.)) - .5) * 2.);
      float shape = 1. - smoothstep(hw * .6, hw, abs(x - cu.x));
      r += cu.z * uPour.z * env * shape * (.75 + .5 * vn(vec2(x * .08 + cb.y, 1.)));
    }
    h += floor(r * Q) / Q;
  }
  o = vec4(clamp(h, 0., 3.984375), c.g, 0., 0.);
}`;

// The film, smoothed over a few cells, with its slope: what the picture is lit from.
const SMOOTH = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uS; uniform ivec2 uN;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  const float SIG = 1.3;
  float w0 = 0., sum = 0., gx = 0., gy = 0.;
  for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) {
    float h = texelFetch(uS, clamp(p + ivec2(i, j), ivec2(0), uN - 1), 0).r;
    float g = exp(-float(i * i + j * j) / (2. * SIG * SIG));
    w0 += g; sum += g * h; gx += g * h * float(i); gy += g * h * float(j);
  }
  float k = 1. / (w0 * SIG * SIG);
  o = vec4(sum / w0, gx * k, gy * k, 0.);
}`;

const DRAW = `#version 300 es
precision highp float;
uniform sampler2D uSm; uniform sampler2D uSdf; uniform sampler2D uPrint;
uniform vec2 uRes, uCss, uNc, uTs, uTilt, uLamp, uEye;
uniform float uDpr, uCell, uHL, uHs, uSeed, uEyeZ, uMen, uLampZ;
uniform vec3 uBoard, uPaint, uLetter, uInk;
out vec4 o;
${NOISE}
const vec3 W3 = vec3(.2126, .7152, .0722);

float sdfAt(vec2 q) { vec2 uv = q / uCss; if (uv.x < 0. || uv.y < 0. || uv.x > 1. || uv.y > 1.) return 64.; return texture(uSdf, uv).r; }
vec2 gradAt(vec2 q) { const float e = .7; return vec2(sdfAt(q + vec2(e, 0.)) - sdfAt(q - vec2(e, 0.)), sdfAt(q + vec2(0., e)) - sdfAt(q - vec2(0., e))) / (2. * e); }

// One long window, mirrored in the open paint: hard and bright on its left edge, running out into the dark to its right.
float windowEnv(vec2 r) {
  vec2 lo = vec2(.11, -.135), hi = vec2(.52, 9.);
  float mx = smoothstep(lo.x - .02, lo.x + .02, r.x);
  float my = smoothstep(lo.y - .012, lo.y + .012, r.y);
  float u = clamp((r.x - lo.x) / (hi.x - lo.x), 0., 1.);
  float grad = pow(1. - u, 2.4);
  return .6 * mx * my * grad;
}

// the lamp is close to the board, so its light arrives from a different way at every place
float castShadow(vec2 p, float recvH, vec2 ld, float tanE) {
  float hgt = max(uHL - recvH, 0.), occ = 0.;
  float reach = clamp(hgt / max(tanE, .12), 8., 110.);
  for (int i = 0; i < 16; i++) {
    float t = 1. + reach * pow(float(i) / 15., 1.5);
    float d = sdfAt(p + ld * t);
    float pen = .7 + t * .16;
    occ = max(occ, (1. - smoothstep(-pen, pen, d)) * clamp((hgt - t * tanE) / 5., 0., 1.));
  }
  return 1. - occ * .93;
}

vec3 tone(vec3 c) {
  float l = max(dot(c, W3), 1e-4), t = 1. - exp(-1.3 * l);
  vec3 r = c * (t / l);
  float m = max(r.r, max(r.g, r.b));
  r /= max(m, 1.);
  return mix(r, vec3(dot(r, W3)), smoothstep(.9, 1.6, m));
}

// how far the top of a letter is shifted against its foot: it follows the eye, so it is not the same at every place, and the board has its own slow unevenness
vec2 shiftAt(vec2 q) {
  float nz = vn(q * .0032 + uSeed * .7);
  return uHL * (vec2(-.22, -.30) * (.7 + .6 * nz) + (q - uEye) / uEyeZ * .38) + uTs;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  vec3 L = normalize(vec3(uLamp - p, uLampZ));
  vec2 LD = normalize(uLamp - p);
  float TANE = L.z / max(length(L.xy), 1e-3);
  vec2 lq = (p - uLamp) / (uCss * vec2(1.2, 1.6));
  float pool = .3 + .9 / (1. + 1.4 * dot(lq, lq));
  vec3 sky = vec3(.78, .72, 1.) * .14;
  vec3 lampC = vec3(1., .9, .74) * 2.1 * pool;

  float d0 = sdfAt(p);
  vec3 V = normalize(vec3(uEye - p, uEyeZ));
  float grain = vn(p * .8) * .5 + vn(p * 2.3) * .35 + vn(p * .035) * .6;
  vec3 boardA = uBoard * (.92 + .1 * grain);
  // the printed colour card: one ink a little beside its line, the other on it
  vec4 pr = texture(uPrint, p / uCss);
  vec3 boardP = mix(boardA, uPaint * .78, pr.g);
  boardP = mix(boardP, uInk * .94 * (.95 + .05 * vn(p * 1.7)), pr.r);
  vec3 col;

  // ---- the board
  float sh = 1., ao = 1.;
  if (d0 < 120.) sh = castShadow(p, 0., LD, TANE);
  ao = 1. - .6 * exp(-max(d0, 0.) / 9.);
  col = boardP * (sky * ao + lampC * L.z * sh);

  // ---- the paint
  vec2 suv = p / (uCell * uNc);
  vec4 sm = texture(uSm, suv);
  vec2 gs = d0 < 12. ? gradAt(p) : vec2(0.);
  if (d0 >= 0. && d0 < 7.) sm = mix(sm, texture(uSm, (p + normalize(gs + 1e-5) * 4.) / (uCell * uNc)), smoothstep(7., 1.5, d0));
  float hs = sm.r;
  float gmag = length(sm.gb) / uCell;
  float cov = clamp(.5 + (hs - .2) / max(gmag * 1.3 / uDpr, .004), 0., 1.);
  if (cov > .002) {
    float wet = smoothstep(.1, .5, hs);
    float lam = 4., men = uMen * exp(-max(d0, 0.) / lam) * wet;
    vec2 gP = uHs * sm.gb / uCell - (d0 > 0. ? men / lam * gs : vec2(0.));
    float P = uHs * hs + men;
    vec2 wob = (vec2(vn(p * .011 + uSeed), vn(p * .011 + 7.3 + uSeed)) - .5) * .006;
    vec3 pn = normalize(vec3(-gP + wob, 1.));
    float psh = d0 < 120. ? castShadow(p, P, LD, TANE) : 1.;
    float pao = 1. - .6 * exp(-max(d0, 0.) / 9.);
    vec3 alb = uPaint * mix(vec3(1.), vec3(.96, .84, .62), smoothstep(.9, 2.8, hs));
    alb = mix(boardP * 1.4, alb, 1. - exp(-hs * 10.));
    vec3 dif = alb * (sky * pao + lampC * .8 * max(dot(pn, L), 0.) * psh);
    // the mirror sees a calmer surface than the light does: the big shape of the paint, not every ripple of it
    vec3 nr = normalize(vec3(-gP * .13 + wob * .4, 1.) + vec3(-uTilt * .16, 0.));
    vec3 R = reflect(-V, nr);
    vec2 ruv = R.xy / max(R.z, .05);
    float F = .06 + .5 * pow(1. - max(dot(nr, V), 0.), 5.);
    vec3 room = (uBoard * 1.8 + uPaint * .35) * (.35 + .65 * smoothstep(-.3, 1.3, ruv.y));
    vec3 spec = (vec3(1., .9, .68) * windowEnv(ruv) + room) * F * pao;
    vec3 Hh = normalize(L + V);
    spec += vec3(1., .93, .78) * pow(max(dot(pn, Hh), 0.), 260.) * 1.4 * pool * psh;
    col = mix(col, dif + spec, cov);
  }

  // ---- the letters: a wall on the far side, then the top, shifted against the foot
  vec2 T = shiftAt(p);
  vec2 pt = p - T;
  float dT = sdfAt(pt);
  float topC = clamp(.5 - dT * uDpr, 0., 1.);
  float reach = length(T) + 2.;
  if (d0 < reach && dT > -.5) {
    float sp = dT, sHit = -1., minD = dT, sMin = 1.;
    for (int k = 1; k <= 12; k++) {
      float s = 1. - float(k) / 12.;
      float d = sdfAt(p - T * s);
      if (d < minD) { minD = d; sMin = s; }
      if (sHit < 0. && d < 0.) { float fr = sp / max(sp - d, 1e-4); sHit = clamp(s + (1. - fr) / 12., 0., 1.); }
      sp = d;
    }
    if (minD < .6) {
      float sw = sHit >= 0. ? sHit : sMin;
      vec2 qe = p - T * sw;
      vec2 nw = normalize(gradAt(qe) + 1e-5);
      float nl = max(dot(vec3(nw, 0.), L), 0.);
      float lowFade = mix(.3, 1., smoothstep(0., .85, sw));
      vec3 wall = uLetter * (sky * .55 * lowFade + lampC * nl * lowFade * .9) * .62 * vec3(1., .84, .88);
      // paint standing round the foot wets the wall up to its own height
      vec4 sb = texture(uSm, (qe + nw * 4.) / (uCell * uNc));
      float Pb = uHs * sb.r + uMen * smoothstep(.1, .5, sb.r);
      float wl = Pb / uHL;
      float wetA = smoothstep(.12, .6, sb.r) * (1. - smoothstep(.25 * wl, 1.1 * wl + .02, sw));
      vec3 pw = uPaint * (sky * .7 + lampC * (.12 + .25 * nl)) * mix(.5, 1., sw / max(wl, .05));
      wall = mix(wall, pw, wetA);
      col = mix(col, wall, clamp(.5 - minD * uDpr, 0., 1.));
    }
  }
  if (topC > 0.) {
    vec2 gT = normalize(gradAt(pt) + 1e-5);
    float tb = clamp(1. - max(-dT, 0.) / 3.4, 0., 1.);
    vec3 nT = normalize(vec3(gT * tb * tb * 1.6, 1.));
    float nlT = max(dot(nT, L), 0.);
    vec3 alb = uLetter * (.965 + .05 * vn(p * 1.1) + .03 * vn(p * .2)) * (.93 + .13 * vn(p * .0045 + 3. + uSeed));
    vec3 top = alb * (sky * 1.2 + lampC * nlT * 1.5);
    col = mix(col, top, topC);
  }

  col = tone(col);
  col = pow(col, vec3(1. / 2.2));
  float dn = hash(gl_FragCoord.xy + uSeed) + hash(gl_FragCoord.xy * 1.7 + 3.1) - 1.;
  o = vec4(col + dn / 255., 1.);
}`;

// ---------------------------------------------------------------- distance to the letters: the exact distance to the edge of the anti-aliased shape, in px
function* distanceField(img, w, h) {
  const n = w * h, A = new Uint8Array(n);
  for (let i = 0; i < n; i++) A[i] = img[i * 4 + 3];
  const vx = new Float32Array(n), vy = new Float32Array(n), d2 = new Float32Array(n).fill(1e9);
  let t0 = performance.now();
  const tick = () => performance.now() - t0 > 5;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x, c = A[i];
      const l = x > 0 ? A[i - 1] : 0, r = x < w - 1 ? A[i + 1] : 0, u = y > 0 ? A[i - w] : 0, d = y < h - 1 ? A[i + w] : 0;
      let seed = c > 0 && c < 255;
      if (!seed) seed = c === 255 ? (l === 0 || r === 0 || u === 0 || d === 0) : (l === 255 || r === 255 || u === 255 || d === 255);
      if (!seed) continue;
      const gx = (r - l) / 255, gy = (d - u) / 255, gl = Math.hypot(gx, gy);
      const sd = (0.5 - c / 255) * (gl > 0 ? Math.max(Math.abs(gx), Math.abs(gy)) / gl : 1);
      if (gl > 0) { vx[i] = (gx / gl) * sd; vy[i] = (gy / gl) * sd; }
      d2[i] = sd * sd;
    }
    if ((y & 15) === 0 && tick()) { yield; t0 = performance.now(); }
  }
  const relax = (i, j, ox, oy) => {
    if (d2[j] > 1e8) return;
    const ax = ox + vx[j], ay = oy + vy[j], dd = ax * ax + ay * ay;
    if (dd < d2[i]) { d2[i] = dd; vx[i] = ax; vy[i] = ay; }
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (x > 0) relax(i, i - 1, -1, 0);
      if (y > 0) { relax(i, i - w, 0, -1); if (x > 0) relax(i, i - w - 1, -1, -1); if (x < w - 1) relax(i, i - w + 1, 1, -1); }
    }
    for (let x = w - 2; x >= 0; x--) relax(y * w + x, y * w + x + 1, 1, 0);
    if ((y & 7) === 0 && tick()) { yield; t0 = performance.now(); }
  }
  for (let y = h - 1; y >= 0; y--) {
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (x < w - 1) relax(i, i + 1, 1, 0);
      if (y < h - 1) { relax(i, i + w, 0, 1); if (x < w - 1) relax(i, i + w + 1, 1, 1); if (x > 0) relax(i, i + w - 1, -1, 1); }
    }
    for (let x = 1; x < w; x++) relax(y * w + x, y * w + x - 1, -1, 0);
    if ((y & 7) === 0 && tick()) { yield; t0 = performance.now(); }
  }
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const s = Math.sqrt(d2[i]); out[i] = clamp(A[i] >= 128 ? -s : s, -64, 64); }
  return out;
}

// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  let o = { coat: 55, ...options };
  const $ = (s) => root.querySelector(`.mt-poured-paint__${s}`);
  const el = { title: $('title'), name: $('name'), use: $('use'), again: $('again'), pBoard: $('probe--board'), pPaint: $('probe--paint'), pLetters: $('probe--letters') };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const cs = () => getComputedStyle(root);
  let alive = true, gl = null, raf = 0, job = 0, visible = true, last = 0;
  let mask = null, mctx = null, canvas = null, pcv = null;
  let W = 0, H = 0, dpr = 1, cell = 2, N = 0, M = 0;
  let col = { board: [42, 15, 36], paint: [232, 166, 0], letters: [241, 230, 207], ink: [241, 230, 207] };
  let layout = null, geo = null, prt = null, curA = new Float32Array(NCUR * 4), curB = new Float32Array(NCUR * 4);
  let ready = false, started = false, seed = 0.37;
  let P = {}, tex = {}, fbo = {}, cur = 0, uni = new Map();
  const tilt = { x: 0, y: 0 }, tgt = { x: 0, y: 0 };
  let pour = null, simUntil = 0, acc = 0, stepNo = 0, drawNeeded = false, down = false, key = { x: 0, y: 0 };
  let ff = 0, ffOn = false, fade = 0, wordsCache = null, pours = 0;
  const touchOnly = matchMedia('(hover: none)');

  // ---- colours of the part, the page wins
  function readColours() {
    col = { ...col, board: rgbOf(getComputedStyle(el.pBoard).color, col.board), paint: rgbOf(getComputedStyle(el.pPaint).color, col.paint), letters: rgbOf(getComputedStyle(el.pLetters).color, col.letters) };
    const ink = contrast(col.letters, col.board) >= 4.5 ? col.letters : (relLum(col.board) > 0.18 ? [0, 0, 0] : [255, 255, 255]);
    col.ink = ink;
    root.style.setProperty('--pp-ink', `rgb(${ink.join(' ')})`);
  }

  // ---- the headline as letters: as big as the room allows, left aligned, the second line set in a little, equal line height
  function fitTitle(ctx, text, zone) {
    const words = text.toUpperCase().split(/\s+/).filter(Boolean);
    if (!words.length) return null;
    return atWidth('Anybody', 'extra-expanded', () => {
      const sf = (px) => setFont(ctx, 900, px, 'extra-expanded', 0.035);
      sf(100);
      const wd = (s) => ctx.measureText(s).width;
      const cap = ctx.measureText('H').actualBoundingBoxAscent / 100 || 0.7, GAP = 0.24, IND = 26;
      let best = null;
      const n = words.length;
      for (let mask = 0; mask < 1 << (n - 1); mask++) {
        const lines = []; let cur = words[0];
        for (let i = 1; i < n; i++) { if (mask & (1 << (i - 1))) { lines.push(cur); cur = words[i]; } else cur += ' ' + words[i]; }
        lines.push(cur);
        if (lines.length > 4) continue;
        const widths = lines.map(wd), k = lines.length;
        const reachs = widths.map((w, i) => w + (i % 2) * IND), maxW = Math.max(...reachs);
        const fs = Math.min((zone.w / maxW) * 100, (0.74 * zone.h) / (k * cap + (k - 1) * GAP));
        const rag = (Math.max(...widths) - Math.min(...widths)) / Math.max(...widths);
        const score = fs * (1 - 0.06 * rag);
        if (!best || score > best.score) best = { lines, widths, reachs, fs, score };
      }
      const fs = Math.max(14, best.fs), k = best.lines.length, bh = (k * cap + (k - 1) * GAP) * fs;
      const top = zone.y + Math.max(0, zone.h - bh) * 0.42;
      const out = best.lines.map((s, i) => ({ s, x: zone.x + (i % 2) * IND * fs / 100, y: top + cap * fs + i * (cap + GAP) * fs }));
      return { lines: out, fs, cap, top, bh, width: Math.max(...best.reachs) * fs / 100, sf };
    });
  }

  // ---- the colour card: name, use and the key, printed on the board
  function layoutPrint(ctx, name, use, hx, top, pad) {
    const ft = clamp(W * 0.0105, 12.5, 16.5), fa = clamp(W * 0.0095, 12.5, 15), maxW = Math.min(W - hx - pad, clamp(W * 0.27, 250, 430));
    let fc = clamp(W * 0.026, 20, 40), capW = 0;
    if (name) atWidth('Anybody', 'semi-condensed', () => {
      setFont(ctx, 800, fc, 'semi-condensed', 0.006); capW = ctx.measureText(name).width;
      if (capW > maxW) { fc = Math.max(14, fc * maxW / capW); setFont(ctx, 800, fc, 'semi-condensed', 0.006); capW = ctx.measureText(name).width; }
    });
    const lines = [];
    if (use) atWidth('Anybody', 'normal', () => {
      setFont(ctx, 500, ft, 'normal', 0);
      let line = '';
      for (const w of use.split(/\s+/).filter(Boolean)) { const t = line ? `${line} ${w}` : w; if (line && ctx.measureText(t).width > maxW) { lines.push(line); line = w; } else line = t; }
      if (line) lines.push(line);
    });
    const capBase = top + fc * 0.74, lh = ft * 1.42;
    const useBase = name ? capBase + fc * 0.34 + ft * 1.05 : top + ft * 1.05;
    const bottom = (lines.length ? useBase + (lines.length - 1) * lh : name ? capBase : top) + ft * 0.4;
    const label = touchOnly.matches ? 'Pour again' : 'Pour again (P)';
    let aw = 0;
    atWidth('Anybody', 'normal', () => { setFont(ctx, 700, fa, 'normal', 0.01); aw = ctx.measureText(label).width; });
    const ah = W < 520 || H < 340 ? 40 : 44, atop = Math.round(H - Math.max(14, pad * 0.7) - ah);
    return { name, use: lines, fc, ft, fa, capW, capX: hx, capBase, useBase, lh, bottom, again: { label, x: hx, w: Math.ceil(aw), top: atop, h: ah, base: atop + ah / 2 + fa * 0.36 } };
  }
  // ink: flat colour for the quick picture shown before the shader is ready, or the two printing plates (.r the main ink, .g the ink printed a little beside it)
  function paintPrint(ctx, flat) {
    const p = prt; if (!p) return;
    ctx.save(); ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    const run = (fill, dx, dy, only) => {
      ctx.fillStyle = fill;
      if (p.name) atWidth('Anybody', 'semi-condensed', () => { setFont(ctx, 800, p.fc, 'semi-condensed', 0.006); ctx.fillText(p.name, p.capX + dx, p.capBase + dy); });
      if (only) return;
      atWidth('Anybody', 'normal', () => {
        setFont(ctx, 500, p.ft, 'normal', 0);
        p.use.forEach((s, i) => ctx.fillText(s, p.capX, p.useBase + i * p.lh));
        setFont(ctx, 700, p.fa, 'normal', 0.01);
        ctx.fillText(p.again.label, p.again.x, p.again.base);
        const w = ctx.measureText(p.again.label).width;
        ctx.fillRect(p.again.x, p.again.base + p.fa * 0.24, w, Math.max(1.4, p.fa * 0.1));
      });
    };
    if (flat) run(`rgb(${col.ink.join(',')})`, 0, 0, false);
    else { ctx.globalCompositeOperation = 'lighter'; run('rgb(0,255,0)', p.fc * 0.055, p.fc * 0.04, true); run('rgb(255,0,0)', 0, 0, false); }
    ctx.restore();
  }

  function measureBox() {
    const w = root.offsetWidth || parseFloat(cs().width) || 0, h = root.offsetHeight || parseFloat(cs().height) || 0;
    return { w: Math.round(w), h: Math.round(h) };
  }

  // ---- WebGL
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader ' + gl.getShaderInfoLog(s)); return s; }
  function program(fs) {
    const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link');
    return p;
  }
  const U = (p, n) => { const k = p; let m = uni.get(k); if (!m) { m = new Map(); uni.set(k, m); } if (!m.has(n)) m.set(n, gl.getUniformLocation(p, n)); return m.get(n); };
  function makeTex(w, h, internal, format, type, data, filter) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  const makeFbo = (t) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; };

  function initGL() {
    canvas = document.createElement('canvas'); canvas.className = 'mt-poured-paint__gl'; canvas.setAttribute('aria-hidden', 'true');
    root.insertBefore(canvas, root.firstChild);
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    if (!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return false;
    try { P.sim = program(SIM); P.smooth = program(SMOOTH); P.draw = program(DRAW); } catch (e) { root.dataset.glError = String(e.message || e).slice(0, 400); return false; }
    return true;
  }

  function freeGL() {
    if (!gl) return;
    for (const t of Object.values(tex)) gl.deleteTexture(t);
    for (const f of Object.values(fbo)) gl.deleteFramebuffer(f);
    tex = {}; fbo = {};
  }

  // the cells: free, solid (letters and the two sides) or drain (three rows below the bottom edge, so paint runs off it)
  function buildState(sdf) {
    N = Math.ceil(W / cell); M = Math.ceil(H / cell) + 3;
    const data = new Float32Array(N * M * 4);
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const cx = (i + 0.5) * cell, cy = (j + 0.5) * cell;
      let type = 0;
      if (j >= M - 3) type = 2;
      else if (i === 0 || i === N - 1) type = 1;
      else if (sdf) { const sx = Math.min(W - 1, Math.floor(cx)), sy = Math.min(H - 1, Math.floor(cy)); if (sdf[sy * W + sx] < cell * 0.38) type = 1; }
      data[(j * N + i) * 4 + 1] = type;
    }
    freeGL();
    tex.a = makeTex(N, M, gl.RGBA16F, gl.RGBA, gl.FLOAT, data, gl.NEAREST);
    tex.b = makeTex(N, M, gl.RGBA16F, gl.RGBA, gl.FLOAT, data, gl.NEAREST);
    tex.s = makeTex(N, M, gl.RGBA16F, gl.RGBA, gl.FLOAT, null, gl.LINEAR);
    const sd = sdf || new Float32Array(W * H).fill(64);
    tex.sdf = makeTex(W, H, gl.R16F, gl.RED, gl.FLOAT, sd, gl.LINEAR);
    // the printed card: drawn on a flat canvas, read by the shader as two plates
    if (!pcv) pcv = document.createElement('canvas');
    pcv.width = canvas.width; pcv.height = canvas.height;
    const pc = pcv.getContext('2d');
    pc.setTransform(1, 0, 0, 1, 0, 0); pc.globalCompositeOperation = 'source-over'; pc.fillStyle = '#000'; pc.fillRect(0, 0, pcv.width, pcv.height);
    pc.setTransform(pcv.width / W, 0, 0, pcv.height / H, 0, 0); paintPrint(pc, false);
    tex.print = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex.print);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, pcv);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    fbo.a = makeFbo(tex.a); fbo.b = makeFbo(tex.b); fbo.s = makeFbo(tex.s);
    for (const f of [fbo.a, fbo.b, fbo.s]) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return false; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    cur = 0;
    return true;
  }

  // ---- the curtains: where the paint comes over the top edge this time. The first pour is the drawn one; the next ones move it about.
  function designCurtains() {
    const rnd = prng(pours * 7919 + 101), a = pours === 0 ? 0 : 1, j = (v) => (rnd() * 2 - 1) * v * a;
    const nf = clamp(0.5 + 0.5 * (W - 320) / 500, 0.5, 1), k = coatK(), rs = (0.45 + 1.25 * k) * nf, ls = 0.7 + 0.6 * k;
    const x0 = geo.x0, x1 = geo.x1, HW = Math.max(40, x1 - x0), right = Math.max(0, W - x1), wide = right > W * 0.16;
    const pr = geo.print, keep = pr ? [pr.x0 - W * 0.012, pr.x1 + W * 0.02] : null;
    const list = [];
    const add = (x, hw, s, t0, dur, free) => {
      hw = Math.max(5, hw);
      // the printed card stays dry, so it can always be read
      if (keep && !free && x + hw > keep[0] && x - hw < keep[1]) x = x < (keep[0] + keep[1]) / 2 ? keep[0] - hw : keep[1] + hw;
      list.push({ x: clamp(x, 8, W - 8), hw: hw * (0.75 + 0.5 * k) * nf, s: s * rs, t0: Math.max(0, t0), t1: Math.max(0, t0) + dur * ls });
    };
    // two or three that go all the way down and over the bottom edge: along the left wall, and in the free strip at the right
    add(W * 0.026 + j(W * 0.006), W * 0.008 + j(W * 0.002), 0.11 + j(0.01), 0.02, 0.95, true);
    add(wide ? x1 + right * (0.4 + j(0.08)) : W * 0.83, W * (0.02 + j(0.005)), 0.12 + j(0.01), 0.07, 0.9);
    add(W * (0.962 + j(0.01)), W * (0.0065 + j(0.0012)), 0.13 + j(0.01), 0.0, 1.2);
    // the one that catches on a letter and hangs there
    if (geo.hang) add(geo.hang.x + geo.hang.w * (0.24 + j(0.08)), Math.max(6, geo.hang.w * 0.17), 0.145 + j(0.013), 0.16, 0.55, true);
    // over the headline: one wide sheet that stops short, one narrow that reaches the letters, a stub
    add(x0 + HW * (0.5 + j(0.05)), W * (0.04 + j(0.006)), 0.15, 0.08, 0.2);
    add(x0 + HW * (0.76 + j(0.04)), W * (0.0022 + j(0.0006)), 0.08, 0.19, 0.3);
    add(x0 + HW * (0.93 + j(0.03)), W * (0.005 + j(0.0015)), 0.093, 0.12, 0.07);
    add(wide ? x1 + right * (0.08 + j(0.03)) : W * 0.7, W * (0.0038 + j(0.0012)), 0.093, 0.05, 0.55);
    add(wide ? x1 + right * (0.74 + j(0.04)) : W * 0.9, W * (0.011 + j(0.0025)), 0.111, 0.15, 0.2);
    for (let i = list.length; i < NCUR; i++) add(W * (0.08 + 0.86 * rnd()), 3 + rnd() * 3, 0.1 + rnd() * 0.05, rnd() * 0.3, 0.05 + rnd() * 0.06);
    curA.fill(0); curB.fill(0);
    list.slice(0, NCUR).forEach((c, i) => {
      curA.set([c.x / cell, c.hw / cell, c.s, c.t0 + 0.12 * (c.x / W)], i * 4);
      curB.set([c.t1 + 0.12 * (c.x / W), rnd() * 40, 0, 0], i * 4);
    });
  }

  // ---- the pour
  const coatK = () => clamp(o.coat, 0, 100) / 100;
  function pourParams(si) {
    let t = si / SPS, flushing = false;
    if (pour.flush) { if (t < FLUSH) flushing = true; t -= FLUSH; }
    const k = coatK();
    const env = t < 0 ? 0 : clamp(t / 0.1, 0, 1) * (1 - clamp((t - 0.35) / 0.2, 0, 1));
    return { t, tau: TAU * (1.3 - 0.4 * k) * (flushing ? 0.2 : 1), kg: flushing ? 3.4 : 1, base: 0.014 * (0.4 + 1.2 * k) * env, band: flushing ? 0 : 1.9 };
  }
  function gravity(kg) {
    const gx = tilt.x * 0.035, gy = G0 * kg * (1 + 0.5 * Math.min(0, tilt.y));
    return [gx * (kg > 1 ? 0.3 : 1), gy];
  }

  function simSteps(n) {
    gl.useProgram(P.sim); gl.viewport(0, 0, N, M); gl.activeTexture(gl.TEXTURE0);
    gl.uniform2i(U(P.sim, 'uN'), N, M); gl.uniform1i(U(P.sim, 'uS'), 0); gl.uniform1f(U(P.sim, 'uSeed'), seed * 9);
    gl.uniform4fv(U(P.sim, 'uCur'), curA); gl.uniform4fv(U(P.sim, 'uCurB'), curB);
    for (let i = 0; i < n; i++) {
      const pp = pour ? pourParams(stepNo - pour.at) : { t: -1, tau: TAU, kg: 1, base: 0, band: 1.3 };
      const g = gravity(pp.kg);
      gl.bindFramebuffer(gl.FRAMEBUFFER, cur ? fbo.a : fbo.b); gl.bindTexture(gl.TEXTURE_2D, cur ? tex.b : tex.a);
      gl.uniform2f(U(P.sim, 'uG'), g[0], g[1]); gl.uniform1f(U(P.sim, 'uTau'), pp.tau); gl.uniform1f(U(P.sim, 'uK'), 0.5); gl.uniform1f(U(P.sim, 'uKp'), 0.07);
      gl.uniform4f(U(P.sim, 'uPour'), pp.t, pp.base, 1, 0); gl.uniform2f(U(P.sim, 'uBand'), pp.band, (H * 0.06) / cell);
      gl.drawArrays(gl.TRIANGLES, 0, 3); cur = 1 - cur; stepNo++;
    }
  }

  function drawFrame() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.s); gl.viewport(0, 0, N, M);
    gl.useProgram(P.smooth); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, cur ? tex.b : tex.a);
    gl.uniform1i(U(P.smooth, 'uS'), 0); gl.uniform2i(U(P.smooth, 'uN'), N, M); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    const d = P.draw; gl.useProgram(d);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.s); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.sdf); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex.print);
    gl.uniform1i(U(d, 'uSm'), 0); gl.uniform1i(U(d, 'uSdf'), 1); gl.uniform1i(U(d, 'uPrint'), 2);
    gl.uniform2f(U(d, 'uRes'), canvas.width, canvas.height); gl.uniform2f(U(d, 'uCss'), W, H); gl.uniform2f(U(d, 'uNc'), N, M);
    gl.uniform1f(U(d, 'uDpr'), canvas.width / W); gl.uniform1f(U(d, 'uCell'), cell);
    const HL = layout ? clamp(layout.fs * 0.15, 10, 34) : 16;
    gl.uniform1f(U(d, 'uHL'), HL); gl.uniform1f(U(d, 'uHs'), HS); gl.uniform1f(U(d, 'uSeed'), seed * 5); gl.uniform1f(U(d, 'uMen'), 1.7);
    gl.uniform2f(U(d, 'uTs'), tilt.x * 0.55 * HL, tilt.y * 0.55 * HL);
    gl.uniform2f(U(d, 'uTilt'), tilt.x, tilt.y);
    gl.uniform2f(U(d, 'uLamp'), -0.13 * W, -1.0 * H); gl.uniform1f(U(d, 'uLampZ'), 0.597 * Math.hypot(0.63 * W, 1.5 * H));
    gl.uniform2f(U(d, 'uEye'), 0.55 * W, 0.33 * H); gl.uniform1f(U(d, 'uEyeZ'), Math.max(1.05 * W, 1.2 * H));
    gl.uniform3fv(U(d, 'uBoard'), lin(col.board)); gl.uniform3fv(U(d, 'uPaint'), lin(col.paint)); gl.uniform3fv(U(d, 'uLetter'), lin(col.letters)); gl.uniform3fv(U(d, 'uInk'), lin(col.ink));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawNeeded = false;
    if (!root.hasAttribute('data-ready') && fade <= 0) { fade = 1; root.setAttribute('data-ready', ''); }
  }

  // ---- building: the words as letters, the card, their distance field (in slices), then the board
  const wordsNow = () => [el.title.textContent, el.name.textContent, el.use.textContent].map((s) => (s || '').replace(/\s+/g, ' ').trim());
  async function rebuild(mode) {
    const mine = ++job;
    const b = measureBox();
    if (b.w < 40 || b.h < 40) return;
    const [text, name, use] = wordsNow();
    wordsCache = [text, name, use].join('\u0001');
    try { await Promise.all([document.fonts.load('900 100px Anybody', text || 'A'), document.fonts.load('800 40px Anybody', name || 'A'), document.fonts.load('500 16px Anybody', use || 'A')]); } catch { /* the fallback face is used */ }
    if (!alive || mine !== job) return;
    W = b.w; H = b.h;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cap = 3.4e6, k = Math.min(1, Math.sqrt(cap / (W * H * dpr * dpr)));
    const scale = dpr * k;
    cell = Math.max(2, W / 640, H / 400);
    readColours();
    if (!mask) { mask = document.createElement('canvas'); mask.className = 'mt-poured-paint__mask'; mask.setAttribute('aria-hidden', 'true'); root.insertBefore(mask, root.firstChild); mctx = mask.getContext('2d', { willReadFrequently: true }); }
    mask.width = W; mask.height = H;
    mctx.clearRect(0, 0, W, H);
    const pad = Math.max(16, Math.min(56, W * 0.034)), aspect = W / H;
    const hx = Math.max(pad, Math.round(W * (aspect > 1.2 ? 0.07 : 0.09)));
    prt = layoutPrint(mctx, name, use, hx, Math.round(H * 0.13), pad);
    const zy = Math.max(H * 0.3, prt.bottom + H * 0.05), zb = Math.min(H * 0.86, prt.again.top - 10);
    const zw = Math.min(W - hx - pad, W * (aspect > 1.3 ? 0.64 : aspect > 0.95 ? 0.76 : 0.92));
    const zone = { x: hx, y: zy, w: zw, h: Math.max(40, zb - zy) };
    layout = fitTitle(mctx, text, zone);
    const glyphs = [];
    if (layout) {
      // the letters are set by hand: each a hair out of line with the next
      const rnd = prng(hashOf(text));
      atWidth('Anybody', 'extra-expanded', () => {
        layout.sf(layout.fs); mctx.fillStyle = `rgb(${col.letters.join(',')})`; mctx.textBaseline = 'alphabetic'; mctx.textAlign = 'left';
        const ls = 0.035 * layout.fs;
        layout.lines.forEach((l, li) => {
          for (let i = 0; i < l.s.length; i++) {
            const ch = l.s[i]; if (ch === ' ') continue;
            const pre = mctx.measureText(l.s.slice(0, i)).width, gw = Math.max(2, mctx.measureText(ch).width - ls);
            const rot = (rnd() - 0.5) * 2 * 0.014, dy = (rnd() - 0.5) * 2 * layout.fs * 0.012, sc = 1 + (rnd() - 0.5) * 0.036, cx = l.x + pre + gw / 2;
            mctx.save(); mctx.translate(cx, l.y + dy); mctx.rotate(rot); mctx.scale(sc, sc); mctx.fillText(ch, -gw / 2, 0); mctx.restore();
            glyphs.push({ li, ch, x: cx, w: gw });
          }
        });
      });
    }
    // where a run can catch: the last letter of a lower line that reaches out beyond the line above it stands bare under the top edge
    let hang = null;
    if (layout && glyphs.length) {
      const nl = layout.lines.length, reachOf = (li) => layout.lines[li].x + (layout.lines[li].w || 0);
      const lastOf = (li) => { const g = glyphs.filter((q) => q.li === li); return g[g.length - 1]; };
      const bottomG = lastOf(nl - 1), rightOf = (li) => { const g = lastOf(li); return g ? g.x + g.w / 2 : 0; };
      if (bottomG && (nl === 1 || rightOf(nl - 1) > rightOf(nl - 2) + bottomG.w * 0.6)) hang = bottomG;
      else { const g0 = glyphs.filter((g) => g.li === 0); hang = g0[Math.min(g0.length - 1, Math.floor(g0.length * 0.55))]; }
    }
    const lineW = Math.max(prt.capW, maxLine(prt));
    geo = { x0: zone.x, x1: zone.x + (layout ? layout.width : zw), hang, print: lineW ? { x0: prt.capX, x1: prt.capX + lineW, crossX: prt.capX + (prt.capW || lineW) * 1.02 } : null };
    if (!gl) return;
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    let sdf = null;
    if (layout) {
      const bx0 = Math.max(0, Math.floor(zone.x - 70)), by0 = Math.max(0, Math.floor(layout.top - 70)), bx1 = Math.min(W, Math.ceil(zone.x + layout.width + 70)), by1 = Math.min(H, Math.ceil(layout.top + layout.bh + 70));
      const bw = bx1 - bx0, bh = by1 - by0;
      const img = mctx.getImageData(bx0, by0, bw, bh).data;
      const gen = distanceField(img, bw, bh);
      let step;
      for (;;) {
        step = gen.next();
        if (step.done) break;
        await new Promise((r) => setTimeout(r, 0));
        if (!alive || mine !== job) return;
      }
      sdf = new Float32Array(W * H).fill(64);
      for (let y = 0; y < bh; y++) sdf.set(step.value.subarray(y * bw, (y + 1) * bw), (y + by0) * W + bx0);
    }
    if (!alive || mine !== job) return;
    paintPrint(mctx, true);
    // the button lies over the printed key, nowhere else
    const a = prt.again; el.again.style.setProperty('--pp-ax', `${a.x - 3}px`); el.again.style.setProperty('--pp-ay', `${a.top}px`); el.again.style.setProperty('--pp-ab', 'auto'); el.again.style.setProperty('--pp-aw', `${a.w + 6}px`); el.again.style.setProperty('--pp-ah', `${a.h}px`);
    if (!buildState(sdf)) { fail(); return; }
    ready = true; acc = 0;
    startPour(false, false);
    if (mode === 'still' || reduce.matches) settleNow();
    wake();
  }
  const maxLine = (pr) => { if (!pr.use.length) return 0; let w = 0; const c = document.createElement('canvas').getContext('2d'); setFont(c, 500, pr.ft, 'normal', 0); for (const s of pr.use) w = Math.max(w, c.measureText(s).width); return w; };

  function startPour(flush, fresh) {
    if (fresh) pours++;
    seed = (0.37 + 0.211 * pours) % 1; pour = { at: stepNo, flush, total: SPS * (flush ? FLUSH : 0) + END }; started = true;
    designCurtains();
    wake();
  }
  // the whole pour at once, off screen, in slices (the picture of a part that is not to move, or after a resize)
  function settleNow() {
    clearTimeout(ff); ffOn = true;
    const run = () => {
      if (!alive || !ready || !pour) return;
      const left = pour.total - (stepNo - pour.at);
      if (left > 0) { simSteps(Math.min(left, 300)); ff = setTimeout(run, 0); return; }
      ffOn = false; drawNeeded = true; wake();
    };
    run();
  }

  function fail() {
    root.setAttribute('data-gl', 'no'); ready = false; cancelAnimationFrame(raf); raf = 0;
    if (canvas) canvas.style.display = 'none'; if (mask) mask.style.display = 'none';
    for (const p of ['--pp-ax', '--pp-ay', '--pp-ab', '--pp-aw', '--pp-ah']) el.again.style.removeProperty(p);
  }

  // ---- the frame
  let most = MAXSTEP;
  function frame(now) {
    raf = 0;
    if (!alive || !gl || !ready || !visible || ffOn) return;
    const took = Math.max(0, now - last) / 1000, dt = Math.min(0.05, took || 0.016); last = now;
    // a slower graphics chip gets fewer steps in a frame: the paint runs a little slower there, and still smoothly
    most = took > 0.026 ? Math.max(18, most * 0.82) : Math.min(MAXSTEP, most * 1.03);
    const ttx = key.x || tgt.x, tty = key.y || tgt.y;
    const e = 1 - Math.exp(-dt * 5);
    tilt.x += (ttx - tilt.x) * e; tilt.y += (tty - tilt.y) * e;
    const moving = Math.abs(ttx - tilt.x) + Math.abs(tty - tilt.y) > 0.003;
    if (moving) simUntil = now + 1400;
    if (fade > 0) fade = Math.max(0, fade - dt * 6);
    const pouring = pour && stepNo - pour.at < pour.total;
    let again = moving;
    if (pouring || now < simUntil) {
      acc += dt * SPS;
      let n = Math.min(Math.floor(acc), Math.round(most)); acc -= Math.floor(acc);
      if (pouring) n = Math.min(n, pour.total - (stepNo - pour.at));
      if (n > 0) simSteps(n);
      again = true; drawNeeded = true;
    }
    if (drawNeeded || again) drawFrame();
    if (again || drawNeeded) raf = requestAnimationFrame(frame);
  }
  function wake() { if (alive && ready && visible && !raf) { last = performance.now(); drawNeeded = true; raf = requestAnimationFrame(frame); } }

  // ---- input: hover or drag tilts the board; arrows do the same; P pours again
  const place = (e) => {
    if (reduce.matches) return;
    const r = root.getBoundingClientRect(); if (!r.width || !r.height) return;
    const f = (v) => Math.sign(v) * Math.pow(Math.abs(v), 1.35);
    tgt.x = clamp(f(((e.clientX - r.left) / r.width - 0.5) * 2.1), -1, 1); tgt.y = clamp(f(((e.clientY - r.top) / r.height - 0.5) * 2.1), -1, 1); wake();
  };
  const onMove = (e) => { if (e.pointerType === 'touch' && !down) return; place(e); };
  const onDown = (e) => { down = true; place(e); };
  const onUp = (e) => { down = false; if (e.pointerType !== 'mouse') { tgt.x = 0; tgt.y = 0; wake(); } };
  const onLeave = () => { if (!down) { tgt.x = 0; tgt.y = 0; wake(); } };
  const inField = (t) => t && (t.closest?.('input, textarea, select, [contenteditable="true"]'));
  let over = false;
  const enter = () => { over = true; }, leave = () => { over = false; };
  const onKey = (e) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || inField(e.target)) return;
    const inside = root.contains(document.activeElement) || over;
    if ((e.key === 'p' || e.key === 'P') && inside) { e.preventDefault(); pourAgain(); return; }
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (arrows && document.activeElement === root) { e.preventDefault(); if (arrows[0]) key.x = arrows[0] * 0.9; if (arrows[1]) key.y = arrows[1] * 0.9; wake(); }
  };
  const onKeyUp = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') key.x = 0;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') key.y = 0;
    if (/^Arrow/.test(e.key)) wake();
  };
  const onBlur = () => { key.x = key.y = 0; };
  function pourAgain() { if (!ready) return; startPour(!!started, true); if (reduce.matches) settleNow(); wake(); }
  const onAgain = (e) => { e.stopPropagation(); pourAgain(); };

  // ---- start
  const ok = initGL();
  if (!ok) { root.setAttribute('data-gl', 'no'); if (canvas) canvas.remove(); canvas = null; gl = null; } else root.setAttribute('data-gl', 'yes');
  readColours();
  const ro = new ResizeObserver(() => {
    const b = measureBox();
    if (b.w < 40 || b.h < 40 || (b.w === W && b.h === H)) return;
    clearTimeout(ro.t); ro.t = setTimeout(() => { if (alive && gl) rebuild(started ? 'still' : 'play'); }, W ? 220 : 0);
  });
  ro.observe(root);
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) wake(); }, { rootMargin: '0px' });
  io.observe(root);
  root.addEventListener('pointermove', onMove); root.addEventListener('pointerdown', onDown); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp);
  root.addEventListener('pointerleave', onLeave); root.addEventListener('pointerenter', enter); root.addEventListener('pointerleave', leave);
  root.addEventListener('keyup', onKeyUp); root.addEventListener('blur', onBlur, true); document.addEventListener('keydown', onKey);
  el.again.addEventListener('click', onAgain);

  return {
    update(next) {
      const was = o.coat;
      o = { ...o, ...next };
      if (!gl) return;
      if (next.coat !== undefined && next.coat !== was && ready) pourAgain();
      readColours();
      if (wordsNow().join('\u0001') !== wordsCache) { rebuild('still'); return; }
      drawNeeded = true; wake();
    },
    replay() { pourAgain(); },
    destroy() {
      alive = false; cancelAnimationFrame(raf); raf = 0; clearTimeout(ro.t); clearTimeout(ff); ro.disconnect(); io.disconnect();
      root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onUp);
      root.removeEventListener('pointerleave', onLeave); root.removeEventListener('pointerenter', enter); root.removeEventListener('pointerleave', leave);
      root.removeEventListener('keyup', onKeyUp); root.removeEventListener('blur', onBlur, true); document.removeEventListener('keydown', onKey);
      el.again.removeEventListener('click', onAgain);
      if (gl) { freeGL(); const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
      canvas?.remove(); mask?.remove(); root.removeAttribute('data-ready'); root.removeAttribute('data-gl');
      root.style.removeProperty('--pp-ink');
      for (const p of ['--pp-ax', '--pp-ay', '--pp-ab', '--pp-aw', '--pp-ah']) el.again.style.removeProperty(p);
    },
  };
}
