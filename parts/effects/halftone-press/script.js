// A picture is separated into four inks. Each ink is screened at its own angle, laid on paper one plate at a time and overprinted.
// The loupe does not enlarge a bitmap: it draws the same sheet again, closer, so dots, rosettes and paper fibre stay sharp.
const STD = [15, 75, 0, 45];                                  // cyan, magenta, yellow, black screen angles in degrees
const LAND = [0.52, 0.26, 0, 0.8];                            // when each plate lands, in seconds: yellow, magenta, cyan, black
const SHOVE = [[7, -4], [-6, 6], [4, 6], [-3, -5]];           // how far off register each plate lands
const THUMP = [1.5, 1.15, 0.8, 3.4];                          // how hard each plate hits the sheet, in px
const OFFSET = [[0.9, 0.4], [-0.5, 0.85], [0.35, -0.9], [0, 0]]; // where each plate drifts at full misregister
const BARS = 26;

/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size, and nothing says when that is over. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
`;
// Printing inks as the light they let through, in linear light. Overprints come out right: cyan and magenta make a deep blue, magenta and yellow a red.
const INKS = `
const vec3 TC = vec3(.035, .42, .84);
const vec3 TM = vec3(.86, .06, .32);
const vec3 TY = vec3(.98, .88, .08);
const vec3 TK = vec3(.030, .028, .026);
`;

// Picture to four ink amounts. Black takes the neutral part, then cyan, magenta and yellow are solved so that the printed mix gives back the picture.
const SEPARATE = `${HEAD}${INKS}
const float GCR = .7;
uniform sampler2D photo; uniform vec2 dim; uniform vec3 tint; out vec4 o;
void main() {
  vec3 R = pow(texture(photo, gl_FragCoord.xy / dim).rgb, vec3(2.2)) / tint;
  R = clamp(R, .012, 1.);
  vec3 main_ = vec3(TC.r, TM.g, TY.b);
  vec3 x = clamp((1. - R) / (1. - main_), 0., 1.);
  float k = 0.;
  for (int pass = 0; pass < 2; pass++) {
    for (int n = 0; n < 7; n++) {
      vec3 P = (1. - x.x * (1. - TC)) * (1. - x.y * (1. - TM)) * (1. - x.z * (1. - TY)) * (1. - k * (1. - TK));
      vec3 e = log(R) - log(P);
      vec3 d = (1. - main_) / (1. - x * (1. - main_));
      x = clamp(x - .8 * e / d, 0., 1.);
    }
    if (pass == 0) k = GCR * pow(min(x.x, min(x.y, x.z)), 1.25);
  }
  o = vec4(x, k);
}`;

// Everything both the flat sheet and the loupe need.
const COMMON = `${HEAD}${INKS}
uniform vec2 size; uniform float k; uniform vec2 box;
uniform sampler2D photo, sep, lut;
uniform vec2 uvScale; uniform float pitch, lod;
uniform vec4 ang, lay, gainx;
uniform vec2 off[4];
uniform vec4 win;
uniform float amt, mfade, ds;
uniform vec3 paper, stock, furn;
out vec4 o;

uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
vec4 hash4(vec2 id, float seed) {
  uvec2 q = uvec2(ivec2(floor(id)) + 65536);
  uint h0 = pcg(q.x + pcg(q.y + uint(seed) * 2654435769u));
  uint h1 = pcg(h0 ^ 1759714724u);
  return vec4(float(h0 & 65535u), float(h0 >> 16), float(h1 & 65535u), float(h1 >> 16)) / 65535.;
}
float vnoise(vec2 p, float s) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash4(i, s).x, hash4(i + vec2(1, 0), s).x, f.x), mix(hash4(i + vec2(0, 1), s).x, hash4(i + vec2(1, 1), s).x, f.x), f.y);
}

// ---- paper: fibres at two sizes, cloudy formation, the odd dark speck, all lit from the top left ----
float fibres(vec2 p, float cell, float len, float wid, float seed, float aa) {
  vec2 g = floor(p / cell); float acc = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = g + vec2(i, j);
    {
      vec4 r = hash4(id, seed);
      vec2 c = (id + r.xy) * cell;
      float a = r.z * 3.14159265;
      vec2 dir = vec2(cos(a), sin(a));
      float L = len * (.45 + .55 * fract(r.w * 37.7));
      vec2 w = p - c;
      float ax = dot(w, dir);
      float bend = (fract(r.w * 53.1) - .5) * .5 * L * (1. - 4. * ax * ax / (L * L));
      float lat = dot(w, vec2(-dir.y, dir.x)) - max(bend, -L) * step(abs(ax), .5 * L);
      float along = max(abs(ax) - .5 * L, 0.);
      float d = sqrt(lat * lat + along * along);
      float wd = max(wid * (.7 + .6 * fract(r.w * 91.3)), aa * .9);
      float amp = fract(r.w * 7.7) * 1.7 - .55;
      acc += amp * (1. - smoothstep(0., wd, d)) * (1. - smoothstep(.2 * L, .5 * L, abs(ax)));
    }
  }
  return acc;
}
vec3 heightAt(vec2 p, float aa) {
  float f1 = fibres(p, 14., 26., .8, 1., aa);
  float f2 = fibres(p + 31.7, 4.5, 8., .5, 5., aa);
  float low = vnoise(p / 9., 3.) - .5;
  float grain = (vnoise(p * 1.15, 9.) - .5) * (1. - smoothstep(.3, 1.1, aa));
  return vec3(.6 * f1 + .55 * f2 + .35 * low + .3 * grain, f1, f2);
}
float speck(vec2 p, float aa) {
  vec2 g = floor(p / 36.); float s = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 id = g + vec2(i, j); vec4 r = hash4(id, 21.);
    if (r.x < .12) {
      vec2 d = p - (id + r.yz) * 36.; d.x *= .62;
      float rad = .45 + 1.05 * r.w;
      s = max(s, (1. - smoothstep(rad - aa, rad + aa, length(d))) * (.32 + .34 * fract(r.w * 17.)));
    }
  }
  return s;
}
vec4 paperProc(vec2 p, float aa) {
  float e = max(aa * .9, .02);
  vec3 h0 = heightAt(p, aa);
  float hx = heightAt(p + vec2(e, 0.), aa).x, hy = heightAt(p + vec2(0., e), aa).x;
  vec2 g = vec2(hx - h0.x, hy - h0.x) / e;
  float shade = clamp(1. + .11 * dot(g, vec2(.98, 1.1)), .72, 1.28);
  float M = vnoise(p / 62., 11.) * .5 + vnoise(p / 24., 12.) * .3 + vnoise(p / 9.5, 13.) * .2;
  float alb = 1. + .17 * (M - .5) + .05 * (vnoise(p / 230., 14.) - .5) + .045 * (h0.y + h0.z);
  alb *= 1. - speck(p, aa);
  return vec4(clamp(alb, .76, 1.24), shade, clamp(.5 + .5 * h0.x, 0., 1.), 0.);
}

// ---- screens: one threshold field per ink, rotated to the ink's angle ----
float screenT(float c) {
  float f = clamp(c, 0., 1.) * 511.; int i = int(floor(f));
  return mix(texelFetch(lut, ivec2(i, 0), 0).r, texelFetch(lut, ivec2(min(i + 1, 511), 0), 0).r, f - float(i));
}
vec2 toUV(vec2 q) { return (q / box - .5) * uvScale + .5; }
float winMask(vec2 q, float aa) {
  vec2 a = smoothstep(win.xy - aa, win.xy + aa, q), b = 1. - smoothstep(win.zw - aa, win.zw + aa, q);
  return a.x * a.y * b.x * b.y;
}

// ---- the marks a press proof carries in its margin ----
float seg(vec2 p, vec2 a, vec2 b, float hw, float aa) {
  vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
  return 1. - smoothstep(hw - aa, hw + aa, length(pa - ba * h));
}
float targetMark(vec2 q, vec2 t, float R, float aa) {
  vec2 d = q - t; float r = length(d);
  float ring = 1. - smoothstep(.4 - aa, .4 + aa, abs(r - R * .6));
  float cross_ = max(seg(d, vec2(-R * 1.35, 0.), vec2(R * 1.35, 0.), .4, aa), seg(d, vec2(0., -R * 1.35), vec2(0., R * 1.35), .4, aa));
  return max(max(ring, cross_), 1. - smoothstep(R * .13 - aa, R * .13 + aa, r));
}
float marks(vec2 q, float aa) {
  vec2 c = .5 * (win.xy + win.zw), hh = .5 * (win.zw - win.xy), a = abs(q - c);
  float edge = min(min(win.x, win.y), box.x - win.z);
  float g = 5., L = clamp(edge * .34, 5., 15.);
  float m = max(seg(a, vec2(hh.x + g, hh.y), vec2(hh.x + g + L, hh.y), .42, aa), seg(a, vec2(hh.x, hh.y + g), vec2(hh.x, hh.y + g + L), .42, aa));
  float R = clamp(edge * .27, 3.5, 10.);
  m = max(m, targetMark(q, vec2(c.x, win.y * .5), R, aa));
  m = max(m, targetMark(q, vec2(win.x * .5, c.y), R, aa));
  m = max(m, targetMark(q, vec2(win.z + (box.x - win.z) * .5, c.y), R, aa));
  return m;
}
const vec4 PATCH[26] = vec4[26](
  vec4(0,0,1,0), vec4(0,1,0,0), vec4(1,0,0,0), vec4(0,0,0,1), vec4(0,1,1,0), vec4(1,0,1,0), vec4(1,1,0,0), vec4(1,1,1,0),
  vec4(.25,0,0,0), vec4(.5,0,0,0), vec4(.75,0,0,0), vec4(0,.25,0,0), vec4(0,.5,0,0), vec4(0,.75,0,0), vec4(0,0,.25,0), vec4(0,0,.5,0), vec4(0,0,.75,0),
  vec4(0,0,0,.1), vec4(0,0,0,.2), vec4(0,0,0,.3), vec4(0,0,0,.4), vec4(0,0,0,.5), vec4(0,0,0,.6), vec4(0,0,0,.7), vec4(0,0,0,.8), vec4(0,0,0,.9));
float barMask(vec2 q, float aa) {
  float bh = clamp((box.y - win.w) * .17, 6., 11.), y0 = win.w + clamp((box.y - win.w) * .13, 5., 9.);
  float u = (q.x - win.x) / max(win.z - win.x, 1.) * float(${BARS}), f = fract(u);
  float gap = .8 / max((win.z - win.x) / float(${BARS}), 1.);
  vec2 r = smoothstep(vec2(win.x, y0) - aa, vec2(win.x, y0) + aa, q) * (1. - smoothstep(vec2(win.z, y0 + bh) - aa, vec2(win.z, y0 + bh) + aa, q));
  return r.x * r.y * smoothstep(0., gap, f) * smoothstep(0., gap, 1. - f);
}
vec4 barCov(vec2 q) { return PATCH[clamp(int(floor((q.x - win.x) / max(win.z - win.x, 1.) * float(${BARS}))), 0, ${BARS - 1})]; }

// ---- one plate: where is this ink at this point? ----
vec2 wobble(vec2 p) {
  return (vec2(vnoise(p * 2.7, 31.), vnoise(p * 2.7 + 19.7, 32.)) - .5) * .2 + (vec2(vnoise(p * .9, 33.), vnoise(p * .9 + 5.3, 34.)) - .5) * .1;
}
float plateOcc(int i, vec2 p, float aa) {
  vec2 q = p - off[i] + wobble(p);
  float cov = 0., mask = 0.;
  float wm = winMask(q, aa);
  bool inside = wm > .999;
  if (wm > 0.) { vec4 c4 = textureLod(sep, toUV(q), lod); cov = c4[i]; mask = wm; }
  if (!inside) { float bm = barMask(q, aa); if (bm > 0.) { vec4 b4 = barCov(q); cov = b4[i]; mask = bm; } }
  float G = .08 + gainx[i];
  cov = clamp(cov + G * 2. * cov * (1. - cov), 0., 1.);
  float an = ang[i], ca = cos(an), sa = sin(an);
  vec2 uq = q / pitch;
  vec2 u = vec2(ca * uq.x + sa * uq.y, -sa * uq.x + ca * uq.y) * 6.2831853;
  float h = .5 * (cos(u.x) + cos(u.y));
  cov *= 1. + .1 * (hash4(floor(u / 6.2831853 + .5), 40. + float(i)).x - .5) * (1. - step(.999, cov));
  float gr = .5 * length(vec2(sin(u.x), sin(u.y))) * 6.2831853 / pitch;
  float w = max(aa * gr * .85, .004);
  float occ = smoothstep(-w, w, h - screenT(cov)) * mask;
  return inside ? occ : max(occ, marks(q, aa) * (1. - ds) * mfade);
}
vec3 inkStack(vec2 p, float aa) {
  vec3 T = vec3(1.);
  for (int i = 0; i < 4; i++) {
    float oc = plateOcc(i, p, aa) * lay[i];
    vec3 Ti = i == 0 ? TC : i == 1 ? TM : i == 2 ? TY : TK;
    T *= mix(vec3(1.), Ti, oc);
  }
  return T;
}

float creaseY(vec2 p) { return box.y * .52 + (p.x - box.x * .5) * .004; }
vec3 compose(vec2 p, vec4 P, vec3 T, float aa) {
  float wmask = winMask(p, aa);
  float under = wmask > .999 ? 1. : max(wmask, barMask(p, aa));
  vec3 u = mix(paper, stock, under);
  // old newsprint turns yellow and darkens towards its edges
  vec2 ed = min(p, box - p); float near = 1. - smoothstep(0., 52., min(ed.x, ed.y));
  u *= mix(vec3(1.), vec3(.95, .90, .80), near * .75);
  // ink does not catch in the hollows of the paper
  float inkA = clamp((1. - dot(T, vec3(.3333))) * 1.2, 0., 1.);
  T = mix(T, vec3(1.), (1. - smoothstep(.2, .3, P.z)) * .6 * inkA);
  // the fold: a thin line where the ink has cracked, lit on one side and dark on the other
  float dy = p.y - creaseY(p);
  float cr = exp(-dy * dy / .35);
  T = mix(T, vec3(1.), cr * .3);
  float fold = -.025 * cr + .03 * exp(-(dy + 1.8) * (dy + 1.8) / 2.4) - .03 * exp(-(dy - 1.8) * (dy - 1.8) / 3.2) - .015 * tanh(dy / 90.);
  float ink = clamp((1. - dot(T, vec3(.3333))) * 1.2, 0., 1.);
  float shade = mix(P.y, 1. + (P.y - 1.) * .5, ink) * (1. + fold);
  vec3 col = u * P.x * T * shade;
  if (ds > 0. && wmask < .999) col = mix(col, furn * P.x * P.y, marks(p, aa) * ds * mfade);
  col *= 1.05 - .1 * (p.x / box.x * .55 + p.y / box.y * .7);
  return col;
}
vec3 finish(vec3 lin, vec2 p) {
  vec3 srgb = pow(clamp(lin, 0., 1.), vec3(1. / 2.2));
  vec3 ph = textureLod(photo, toUV(p), 0.).rgb;
  return mix(ph, srgb, amt);
}
`;

const BAKE = `${COMMON}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / k;
  vec4 P = paperProc(p, 1. / k);
  o = vec4((P.x - .75) / .5, (P.y - .7) / .6, P.z, 1.);
}`;

const SHEET = `${COMMON}
uniform sampler2D paperTex;
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / k;
  float aa = 1. / k;
  vec4 t = texture(paperTex, gl_FragCoord.xy / size);
  vec4 P = vec4(t.x * .5 + .75, t.y * .6 + .7, t.z, 0.);
  vec3 T = inkStack(p, aa);
  vec3 c = finish(compose(p, P, T, aa), p);
  float d = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  o = vec4(c + d / 255., 1.);
}`;

const SHOW = `${HEAD}
uniform sampler2D base; uniform vec2 size; out vec4 o;
void main() { o = vec4(texture(base, gl_FragCoord.xy / size).rgb, 1.); }`;

// The loupe: a glass disc in a dark metal ring with a brass lip. It re-draws the sheet at its own scale and bends it a little at the rim.
const LENS = `${COMMON}
uniform vec2 lc; uniform float lr, lz, lift, bez;
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / k;
  vec2 d = p - lc; float r = length(d) + 1e-4;
  float R = lr, Rg = lr - bez;
  float h = 2. + 20. * lift;
  float sd = length(p - lc - vec2(.62, .78) * h * .62) - R;
  float blur = 2.2 + h * .85;
  float sa = (1. - smoothstep(-blur, blur, sd)) * (.30 - .05 * lift);
  float cd = length(p - lc - vec2(.9, 1.3)) - R;
  float ca = (1. - smoothstep(-1.2, 2.6, cd)) * .46;
  float shadowA = clamp(sa + ca, 0., .72);
  vec3 shadowC = vec3(.055, .04, .028);
  float cover = 1. - smoothstep(R - .8, R + .5, r);
  vec3 col = vec3(0.);
  if (r < R + 1.) {
    vec2 dir = d / r;
    if (r < Rg + 1.) {
      float s = r / Rg;
      float Z = lz * (1. + .11 * s * s);
      float ab = .012 * smoothstep(.72, 1., s);
      vec2 qg = lc + d / Z, qr = lc + d / (Z * (1. - ab)), qb = lc + d / (Z * (1. + ab));
      float aa = 1. / (k * Z);
      vec4 P = paperProc(qg, aa);
      vec3 lr = compose(qr, P, inkStack(qr, aa), aa);
      vec3 lb = compose(qb, P, inkStack(qb, aa), aa);
      vec3 lin = vec3(lr.r, .5 * (lr.g + lb.g), lb.b);
      col = finish(lin, qg);
      col *= 1. - .2 * smoothstep(.84, 1., s) * (.4 + .6 * max(dot(dir, vec2(-.62, -.78)), 0.));
      col += vec3(1., .98, .94) * .075 * smoothstep(.5, .97, s) * smoothstep(.4, .95, dot(dir, vec2(-.57, -.82)));
      col += vec3(1., .99, .96) * .10 * (1. - smoothstep(.0, .09, length(d / Rg - vec2(-.5, -.56))));
    }
    if (r > Rg - 1.) {
      float u = clamp((r - Rg) / bez, 0., 1.);
      float tilt = mix(-.5, -1., smoothstep(.10, .13, u));
      tilt = mix(tilt, (u - .53) * .5, smoothstep(.25, .28, u));
      tilt = mix(tilt, 1.15, smoothstep(.79, .83, u));
      vec3 n = normalize(vec3(dir * tilt, 1.));
      vec3 L = normalize(vec3(-.56, -.62, .55));
      float df = max(dot(n, L), 0.);
      float sp = pow(max(dot(n, normalize(L + vec3(0., 0., 1.))), 0.), 34.);
      float lathe = 1. + .07 * sin(r * 3.3 + vnoise(vec2(r * .5, 3.), 7.) * 6.);
      float brass = 1. - smoothstep(.09, .12, u);
      vec3 metal = mix(vec3(.052, .056, .06), vec3(.62, .43, .16), brass);
      vec3 ring = metal * (.3 + 1.1 * df) * lathe + vec3(1., .96, .9) * sp * mix(.30, .85, brass) + vec3(.012);
      float inRing = smoothstep(Rg - 1., Rg + .5, r);
      col = mix(col, ring, inRing);
    }
  }
  vec3 rgb = col * cover + shadowC * shadowA * (1. - cover);
  float a = cover + shadowA * (1. - cover);
  o = vec4(rgb, a);
}`;

// The threshold that leaves a given share of the cell inked. Dots stay round while small, meet at half, and leave round white holes in the darks.
function screenTable() {
  const N = 256; const v = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) v[y * N + x] = 0.5 * (Math.cos(((x + 0.5) / N) * 6.2831853) + Math.cos(((y + 0.5) / N) * 6.2831853));
  v.sort();
  const out = new Float32Array(512);
  for (let j = 0; j < 512; j++) out[j] = v[Math.min(N * N - 1, Math.floor((1 - j / 511) * (N * N - 1)))];
  out[0] = 1.5;
  return out;
}

const toLinear = (c) => c.map((v) => v ** 2.2);

export function mount(root, options = {}) {
  let o = { amount: 100, dots: 8, angles: 100, misregister: 24, paper: '#ddd1ab', loupe: 6, ...options };
  const stack = root.querySelector('.mt-halftone-press__stack');
  const canvas = root.querySelector('.mt-halftone-press__sheet');
  const bench = root.querySelector('.mt-halftone-press__bench');
  const run = root.querySelector('.mt-halftone-press__run');
  const source = root.querySelector('.mt-halftone-press__source');
  const countEl = root.querySelector('[data-count]');
  const plateEls = [...root.querySelectorAll('[data-plate]')];
  const was = { sheet: root.style.getPropertyValue('--sheet'), counts: countEl.textContent, plates: plateEls.map((n) => n.textContent) };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) { root.classList.add('mt-halftone-press--still'); return { update() {}, destroy() { root.classList.remove('mt-halftone-press--still'); }, replay() {} }; }

  let W = 2; let H = 2; let scale = 1; let cssW = 1; let cssH = 1;
  let frame = 0; let seen = false; let ready = false; let broken = false; let lost = false; let first = true;
  let dirty = true; let proofs = 1;
  let pressAt = -1; let last = 0; let moved = 0;
  let paperRGB = [0.87, 0.82, 0.67]; let inkRGB = [0.1, 0.09, 0.07];
  const lens = { x: 0, y: 0, tx: 0, ty: 0, lift: 0, liftTo: 0, vis: smooth(0, 0.12, o.amount / 100), set: false };
  let res = null; let lay = [0, 0, 0, 0]; let gainx = [0, 0, 0, 0]; let shove = [[0, 0], [0, 0], [0, 0], [0, 0]];
  let imgW = 1; let imgH = 1; let sepW = 1; let sepH = 1; let layout = { mx: 50, mt: 44, mb: 64 };
  let zoomNow = Number(o.loupe);

  const swatch = document.createElement('canvas'); swatch.width = 1; swatch.height = 1;
  const sctx = swatch.getContext('2d', { willReadFrequently: true });
  const parse = (css, fallback) => { try { sctx.clearRect(0, 0, 1, 1); sctx.fillStyle = '#000'; sctx.fillStyle = css; sctx.fillRect(0, 0, 1, 1); const d = sctx.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; } catch { return fallback; } };

  const darkness = (pl) => smooth(0.26, 0.12, 0.2126 * pl[0] + 0.7152 * pl[1] + 0.0722 * pl[2]);
  const stockLinear = () => { const pl = toLinear(paperRGB); const ds = darkness(pl); return pl.map((v, i) => mix(v, [0.78, 0.75, 0.62][i], ds)); };
  function colours() {
    root.style.setProperty('--sheet', o.paper);
    const cs = getComputedStyle(root);
    const before = paperRGB.join();
    paperRGB = parse(cs.backgroundColor, paperRGB); inkRGB = parse(cs.color, inkRGB);
    if (res && res.sepFbo && before !== paperRGB.join()) separate();
    dirty = true;
  }

  // ---- GL setup ----
  const build = (fragment) => {
    const program = gl.createProgram(); const shaders = [];
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); shaders.push(s);
    }
    gl.bindAttribLocation(program, 0, 'a'); gl.linkProgram(program);
    const at = {}; return { program, shaders, at: (n) => (at[n] ??= gl.getUniformLocation(program, n)) };
  };
  // Compiling is the slow part. Where the browser can do it on the side, the page keeps going meanwhile.
  const checked = () => {
    for (const p of [res.separate, res.bake, res.sheet, res.show, res.lens]) {
      if (gl.getProgramParameter(p.program, gl.LINK_STATUS)) continue;
      broken = true;
    }
  };
  const texture = (filter, wrap = gl.CLAMP_TO_EDGE) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR === filter || filter === gl.LINEAR_MIPMAP_LINEAR ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  };
  const target = (tex, w, h) => {
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return f;
  };

  function init() {
    broken = false;
    res = {
      separate: build(SEPARATE), bake: build(BAKE), sheet: build(SHEET), show: build(SHOW), lens: build(LENS),
      tri: gl.createVertexArray(), buf: gl.createBuffer(),
      photo: texture(gl.LINEAR_MIPMAP_LINEAR), sep: texture(gl.LINEAR_MIPMAP_LINEAR), lut: texture(gl.NEAREST), paper: texture(gl.LINEAR), base: texture(gl.LINEAR),
      sepFbo: null, paperFbo: null, baseFbo: null,
    };
    gl.bindVertexArray(res.tri); gl.bindBuffer(gl.ARRAY_BUFFER, res.buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindTexture(gl.TEXTURE_2D, res.lut); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, 512, 1, 0, gl.RED, gl.FLOAT, screenTable());
    ready = false;
  }

  function upload() {
    if (!res || !source.naturalWidth) return;
    let src = source; imgW = source.naturalWidth; imgH = source.naturalHeight;
    const max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 2048);
    if (Math.max(imgW, imgH) > max) { const f = max / Math.max(imgW, imgH); const c = document.createElement('canvas'); c.width = Math.round(imgW * f); c.height = Math.round(imgH * f); c.getContext('2d').drawImage(source, 0, 0, c.width, c.height); src = c; imgW = c.width; imgH = c.height; }
    gl.bindTexture(gl.TEXTURE_2D, res.photo);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch { broken = true; return; }
    gl.generateMipmap(gl.TEXTURE_2D);
    sepW = imgW; sepH = imgH;
    gl.bindTexture(gl.TEXTURE_2D, res.sep); res.sepFbo && gl.deleteFramebuffer(res.sepFbo);
    res.sepFbo = target(res.sep, sepW, sepH);
    separate();
    ready = !broken; dirty = true;
  }
  // Ink amounts for the picture. They depend on the paper: a yellow sheet already holds back blue, so the picture asks for less yellow ink.
  function separate() {
    if (!res || !res.sepFbo) return;
    const pl = stockLinear(); const top = Math.max(...pl);
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.sepFbo);
    gl.viewport(0, 0, sepW, sepH); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
    gl.useProgram(res.separate.program); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, res.photo);
    gl.uniform1i(res.separate.at('photo'), 0); gl.uniform2f(res.separate.at('dim'), sepW, sepH);
    gl.uniform3f(res.separate.at('tint'), ...pl.map((v) => (v / top) ** 0.7));
    gl.bindVertexArray(res.tri); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, res.sep); gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); dirty = true;
  }

  function fit() {
    const r = boxOf(root);
    const nw = Math.max(2, r.width); const nh = Math.max(2, r.height); const ns = Math.min(devicePixelRatio || 1, 2);
    if (res && res.paperFbo && nw === cssW && nh === cssH && ns === scale) return;
    cssW = nw; cssH = nh; scale = ns;
    W = Math.max(2, Math.round(cssW * scale)); H = Math.max(2, Math.round(cssH * scale));
    canvas.width = W; canvas.height = H;
    const mx = clamp(cssW * 0.055, 14, 58); const mb = clamp(cssH * 0.095, 56, 68);
    layout = { mx, mt: clamp(cssW * 0.05, 14, 50), mb };
    if (!res) return;
    res.paperFbo && gl.deleteFramebuffer(res.paperFbo); res.baseFbo && gl.deleteFramebuffer(res.baseFbo);
    res.paperFbo = target(res.paper, W, H); res.baseFbo = target(res.base, W, H);
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.paperFbo); gl.viewport(0, 0, W, H); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
    common(res.bake); gl.bindVertexArray(res.tri); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!lens.set) { lens.x = lens.tx = cssW * 0.2; lens.y = lens.ty = cssH * 0.4; lens.set = true; }
    keepLens(); dirty = true;
  }

  const windowRect = () => {
    const A = clamp((o.amount / 100 - 0.2) / 0.7, 0, 1);
    return { A, x0: layout.mx * A, y0: layout.mt * A, x1: cssW - layout.mx * A, y1: cssH - layout.mb * A };
  };
  function keepLens() {
    const w = windowRect();
    lens.tx = clamp(lens.tx, w.x0, Math.max(w.x0, w.x1)); lens.ty = clamp(lens.ty, w.y0, Math.max(w.y0, w.y1));
    lens.x = clamp(lens.x, w.x0, Math.max(w.x0, w.x1)); lens.y = clamp(lens.y, w.y0, Math.max(w.y0, w.y1));
  }
  const lensRadius = () => clamp(cssW * 0.125, 62, 150);

  // ---- uniforms ----
  function common(p) {
    const u = p.at;
    gl.useProgram(p.program);
    gl.uniform2f(u('size'), W, H); gl.uniform1f(u('k'), scale); gl.uniform2f(u('box'), cssW, cssH);
    if (p === res.bake) return;
    const w = windowRect();
    const ar = imgW / imgH; const br = cssW / cssH;
    gl.uniform2f(u('uvScale'), ar > br ? br / ar : 1, ar > br ? 1 : ar / br);
    const texel = (cssW * (ar > br ? br / ar : 1)) / sepW;
    gl.uniform1f(u('pitch'), Number(o.dots)); gl.uniform1f(u('lod'), Math.max(0, Math.log2((Number(o.dots) * 0.7) / texel)));
    const spread = o.angles / 100;
    gl.uniform4f(u('ang'), ...STD.map((a) => ((45 + (a - 45) * spread) * Math.PI) / 180));
    gl.uniform4f(u('lay'), ...lay); gl.uniform4f(u('gainx'), ...gainx);
    const m = (o.misregister / 100) * 6.5; const flat = [];
    for (let i = 0; i < 4; i++) flat.push(OFFSET[i][0] * m + shove[i][0], OFFSET[i][1] * m + shove[i][1]);
    gl.uniform2fv(u('off[0]'), new Float32Array(flat));
    gl.uniform4f(u('win'), w.x0, w.y0, w.x1, w.y1);
    const amt = clamp(o.amount / 100, 0, 1);
    gl.uniform1f(u('amt'), amt); gl.uniform1f(u('mfade'), smooth(0.1, 0.9, w.A));
    const pl = toLinear(paperRGB);
    gl.uniform1f(u('ds'), darkness(pl));
    gl.uniform3f(u('paper'), ...pl);
    gl.uniform3f(u('stock'), ...stockLinear());
    gl.uniform3f(u('furn'), ...toLinear(inkRGB));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, res.photo); gl.uniform1i(u('photo'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, res.sep); gl.uniform1i(u('sep'), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, res.lut); gl.uniform1i(u('lut'), 2);
    if (p === res.sheet) { gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, res.paper); gl.uniform1i(u('paperTex'), 3); }
  }

  function draw() {
    if (!res || !ready || lost || broken) return;
    gl.bindVertexArray(res.tri); gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND);
    if (dirty) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, res.baseFbo); gl.viewport(0, 0, W, H);
      common(res.sheet); gl.drawArrays(gl.TRIANGLES, 0, 3); dirty = false;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    gl.useProgram(res.show.program); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, res.base);
    gl.uniform1i(res.show.at('base'), 0); gl.uniform2f(res.show.at('size'), W, H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const R = lensRadius() * lens.vis;
    if (R > 1) {
      const reach = R + 56;
      const x = Math.floor(clamp((lens.x - reach) * scale, 0, W)); const y = Math.floor(clamp((cssH - lens.y - reach) * scale, 0, H));
      const x2 = Math.ceil(clamp((lens.x + reach) * scale, 0, W)); const y2 = Math.ceil(clamp((cssH - lens.y + reach) * scale, 0, H));
      gl.enable(gl.SCISSOR_TEST); gl.scissor(x, y, Math.max(1, x2 - x), Math.max(1, y2 - y));
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      common(res.lens); const u = res.lens.at;
      gl.uniform2f(u('lc'), lens.x, lens.y); gl.uniform1f(u('lr'), R); gl.uniform1f(u('lz'), zoomNow);
      gl.uniform1f(u('lift'), lens.lift); gl.uniform1f(u('bez'), R * 0.095);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
    }
    if (first) { first = false; root.classList.add('mt-halftone-press--live'); }
    type();
  }

  // The words and the button sit on the sheet; they follow its margins and step aside for the loupe.
  function type() {
    const w = windowRect();
    root.style.setProperty('--mx', `${layout.mx * Math.max(w.A, 0.0001)}px`); root.style.setProperty('--mtop', `${layout.mt * w.A}px`); root.style.setProperty('--mbot', `${layout.mb * w.A}px`);
    root.style.setProperty('--type-o', String(smooth(0.35, 0.95, w.A)));
    root.style.setProperty('--lx', `${lens.x}px`); root.style.setProperty('--ly', `${lens.y}px`); root.style.setProperty('--lr', `${lensRadius() * lens.vis + 1}px`);
  }

  // ---- the press ----
  function pressFrame(t) {
    const zeta = 0.42; const w0 = 27; const wd = w0 * Math.sqrt(1 - zeta * zeta);
    const spring = (s) => (s < 0 ? 0 : Math.exp(-zeta * w0 * s) * (Math.cos(wd * s) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * s)));
    let kick = 0;
    for (let i = 0; i < 4; i++) {
      const s = t - LAND[i];
      lay[i] = s < 0 ? 0 : smooth(0, 0.05, s);
      const sp = spring(s);
      shove[i] = [SHOVE[i][0] * sp, SHOVE[i][1] * sp];
      gainx[i] = s < 0 ? 0 : 0.5 * Math.exp(-s * 9);
      kick += THUMP[i] * sp;
    }
    return kick;
  }
  const resting = () => { lay = [1, 1, 1, 1]; gainx = [0, 0, 0, 0]; shove = [[0, 0], [0, 0], [0, 0], [0, 0]]; stack.style.transform = ''; };
  const PRESS_END = 1.65;

  function pull(count = true) {
    if (count) { proofs += 1; countEl.textContent = `No. ${String(proofs).padStart(2, '0')}`; }
    pressAt = performance.now(); lay = [0, 0, 0, 0]; dirty = true; go();
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(0.05, Math.max(0, now - last) / 1000); last = now;
    // loupe: follows with a little weight, lifts while it travels, sets down when still
    const k = calm.matches ? 1 : 1 - Math.exp(-dt * 17);
    lens.x += (lens.tx - lens.x) * k; lens.y += (lens.ty - lens.y) * k;
    if (Math.hypot(lens.tx - lens.x, lens.ty - lens.y) < 0.15) { lens.x = lens.tx; lens.y = lens.ty; }
    lens.liftTo = now - moved < 170 && !calm.matches ? 1 : 0;
    lens.lift += (lens.liftTo - lens.lift) * (1 - Math.exp(-dt * (lens.liftTo ? 16 : 9)));
    if (Math.abs(lens.liftTo - lens.lift) < 0.004) lens.lift = lens.liftTo;
    const want = smooth(0, 0.12, o.amount / 100);
    lens.vis += (want - lens.vis) * (calm.matches ? 1 : 1 - Math.exp(-dt * 14));
    if (Math.abs(want - lens.vis) < 0.004) lens.vis = want;
    if (pressAt >= 0) {
      const t = (now - pressAt) / 1000;
      if (calm.matches) { const f = smooth(0, 0.15, t); lay = [f, f, f, f]; gainx = [0, 0, 0, 0]; shove = [[0, 0], [0, 0], [0, 0], [0, 0]]; if (t > 0.16) { pressAt = -1; resting(); } }
      else if (t > PRESS_END) { pressAt = -1; resting(); }
      else { const kick = pressFrame(t); stack.style.transform = `translate3d(0, ${kick.toFixed(2)}px, 0) scale(${(1 + kick * 0.0011).toFixed(5)})`; }
      dirty = true;
    }
    draw();
    if (needsFrame()) go();
  }
  const needsFrame = () => seen && !lost && (pressAt >= 0 || Math.hypot(lens.tx - lens.x, lens.ty - lens.y) > 0 || lens.lift !== lens.liftTo || lens.vis !== smooth(0, 0.12, o.amount / 100));
  function go() { if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(tick); } else if (!seen) { draw(); } }

  // ---- pointer and keys ----
  const aim = (e) => {
    if (!booted) return;
    const r = root.getBoundingClientRect();
    lens.tx = e.clientX - r.left; lens.ty = e.clientY - r.top - (e.pointerType === 'touch' ? lensRadius() * 1.2 : 0);
    keepLens(); moved = performance.now();
    if (calm.matches) { lens.x = lens.tx; lens.y = lens.ty; }
    go(); if (!seen) draw();
  };
  let down = null;
  bench.addEventListener('pointermove', (e) => { aim(e); }, { signal: off.signal });
  bench.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, t: performance.now() }; if (e.pointerType === 'touch') bench.setPointerCapture(e.pointerId); aim(e); }, { signal: off.signal });
  bench.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6 && performance.now() - down.t < 450) pull(); down = null; }, { signal: off.signal });
  bench.addEventListener('pointercancel', () => { down = null; }, { signal: off.signal });
  bench.addEventListener('keydown', (e) => {
    if (!booted) return;
    const step = e.shiftKey ? 96 : 28; let used = true;
    if (e.key === 'ArrowLeft') lens.tx -= step; else if (e.key === 'ArrowRight') lens.tx += step;
    else if (e.key === 'ArrowUp') lens.ty -= step; else if (e.key === 'ArrowDown') lens.ty += step;
    else if (e.key === '+' || e.key === '=') zoomNow = clamp(zoomNow + 1, 2, 10);
    else if (e.key === '-' || e.key === '_') zoomNow = clamp(zoomNow - 1, 2, 10);
    else if (e.key === 'Enter' || e.key === ' ') { pull(); }
    else used = false;
    if (!used) return;
    e.preventDefault(); keepLens(); moved = performance.now();
    if (calm.matches) { lens.x = lens.tx; lens.y = lens.ty; }
    go(); if (!seen) draw();
  }, { signal: off.signal });
  run.addEventListener('click', () => pull(), { signal: off.signal });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; root.classList.remove('mt-halftone-press--live'); }, { signal: off.signal });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; first = true; booted = false; booting = false; boot(); }, { signal: off.signal });
  source.addEventListener('load', () => { if (!booted) return; upload(); begin(); if (!seen) draw(); }, { signal: off.signal });
  calm.addEventListener('change', () => { dirty = true; go(); }, { signal: off.signal });

  const words = () => { const a = STD.map((v) => Math.round(45 + (v - 45) * (o.angles / 100))); plateEls.forEach((n, i) => { n.textContent = `${'CMYK'[i]} ${a[i]}°`; }); };
  const size = new ResizeObserver(() => { if (!booted) return; fit(); go(); if (!seen) draw(); }); size.observe(root);
  let started = false; let booted = false; let booting = false; let bootFrame = 0;
  // The first time the part is on screen: build the shaders, load the picture, then the press runs once.
  const begin = () => { if (ready && seen && !started) { started = true; pull(false); } else go(); };
  function boot() {
    if (booted || booting) return;
    booting = true; init();
    const ext = gl.getExtension('KHR_parallel_shader_compile');
    const wait = () => {
      bootFrame = 0;
      if (ext && ![res.separate, res.bake, res.sheet, res.show, res.lens].every((p) => gl.getProgramParameter(p.program, ext.COMPLETION_STATUS_KHR))) { bootFrame = requestAnimationFrame(wait); return; }
      booting = false; checked();
      if (broken) { root.classList.add('mt-halftone-press--still'); return; }
      booted = true; colours(); fit();
      if (source.complete && source.naturalWidth) upload();
      begin();
    };
    wait();
  }
  const sight = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting;
    if (!seen) return;
    if (!booted) boot(); else begin();
  }, { threshold: 0.15 });
  colours(); words();
  sight.observe(root);

  return {
    update(next) {
      const before = { loupe: o.loupe };
      o = { ...o, ...next };
      if (o.loupe !== before.loupe) zoomNow = Number(o.loupe);
      colours(); words(); if (booted) { keepLens(); dirty = true; go(); if (!seen) draw(); }
    },
    replay() { pull(); },
    destroy() {
      off.abort(); cancelAnimationFrame(frame); cancelAnimationFrame(bootFrame); frame = 0; size.disconnect(); sight.disconnect();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh);
      root.classList.remove('mt-halftone-press--live', 'mt-halftone-press--still');
      for (const v of ['--mx', '--mtop', '--mbot', '--type-o', '--lx', '--ly', '--lr']) root.style.removeProperty(v);
      if (was.sheet) root.style.setProperty('--sheet', was.sheet); else root.style.removeProperty('--sheet');
      stack.style.transform = ''; countEl.textContent = was.counts; plateEls.forEach((n, i) => { n.textContent = was.plates[i]; });
    },
  };
}
