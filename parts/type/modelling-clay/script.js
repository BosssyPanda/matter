// Modelling clay. A word is drawn with Bagel Fat One only as a skeleton: every letter is nudged by hand (offset, turn, size), turned into an exact
// distance field, evened out to the same amount of clay as the other words, and given a round sausage profile. A fragment shader blends the
// fields of two words and of one lump with a smooth minimum, lights the height with one lamp, and presses fingerprints into the normal.
// Squashing is drawn on twos: twelve poses a second, each held, every pose with its own hand wobble and its own prints.
const MAX_WORDS = 8, MAX_USER = 12, MAXP = 96, INF = 1e9;
const STEP = 1000 / 12;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hashOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const STRETCH = [[56, 'ultra-condensed'], [69, 'extra-condensed'], [81, 'condensed'], [94, 'semi-condensed'], [106, 'normal'], [119, 'semi-expanded'], [137, 'expanded'], [175, 'extra-expanded'], [999, 'ultra-expanded']];
const PERCENT = { 'ultra-condensed': 50, 'extra-condensed': 62.5, condensed: 75, 'semi-condensed': 87.5, normal: 100, 'semi-expanded': 112.5, expanded: 125, 'extra-expanded': 150, 'ultra-expanded': 200 };
/** Safari cannot set the width of letters on a canvas. There the typeface itself is held at that width while `work` measures or draws; nothing is painted in between. */
function atWidth(ctx, family, stretch, work) {
  if ('fontStretch' in CanvasRenderingContext2D.prototype || !document.fonts) return work();
  const bare = (s) => s.split(',')[0].replace(/["']/g, '').trim(), held = [...document.fonts].filter((f) => bare(f.family) === bare(family) && f.stretch.includes(' ')).map((f) => [f, f.stretch]);
  try {
    for (const [f, range] of held) { const [lo, hi] = range.split(' ').map(parseFloat); f.stretch = `${Math.min(hi, Math.max(lo, PERCENT[stretch] || 100))}%`; }
    return work();
  } finally { for (const [f, range] of held) f.stretch = range; }
}
const boxOf = (el) => ({ w: el.offsetWidth || parseFloat(getComputedStyle(el).width) || 0, h: el.offsetHeight || parseFloat(getComputedStyle(el).height) || 0 });

// ---------------------------------------------------------------- the stop-motion timeline: 18 poses of 1/12 s
const FR = 18;
const T_CA = [0, .03, .08, .2, .36, .52, .68, .84, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1];            // the old word: squeezed, fattened into one slab, rounded into the lump
const T_THUMB = [.3, .78, 1, 1, .85, .6, .3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];               // the invisible thumb
const T_CB = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, .84, .66, .46, .26, .08, -.1, 0];             // the new word, the same way backwards (below zero = swollen)
const T_ROT = [0, 0, 0, 0, 0, 0, 0, 0, .5, 1.3, 2, 2, 2, 2, 2, 2, 2, 2];                       // the lump is turned while it is kneaded
const T_ST = [1, 1, 1, 1, 1, 1, 1, 1, 1.2, .86, 1.14, 1, 1, 1, 1, 1, 1, 1];
const T_WOB = [1, 1.4, 1.6, 1.7, 1.7, 1.7, 1.7, 1.7, 1.8, 1.8, 1.7, 1.7, 1.6, 1.5, 1.4, 1.3, 1.2, 1.1];
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const roundOf = (c) => (c >= .999 ? 1 : sstep(.36, .94, c));                                   // the slab rounds off into the lump
const FAT = .17;                                                                                 // how much every stroke grows, in letter heights
const scaleOf = (c, to) => (c > 0 ? [mix(1, to[0], sstep(.04, .78, c)), mix(1, to[1], sstep(.04, .78, c))] : [1 - c * .07, 1 - c * .04]);
// what a word is pushed into: the proportions of the lump made of the same clay
const pushTo = (w, area) => { const rad = Math.sqrt(area / Math.PI) * .97, fat = w.cap * FAT; return [clamp((rad - fat * .75) / w.half[0], .16, 1.25), clamp((rad - fat * 1.1) / w.half[1], .3, 1.7)]; };
const stepMs = () => STEP * (window.__mcSlow || 1);

// ---------------------------------------------------------------- shaders
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 u_res; uniform float u_dpr; uniform int u_ss;
uniform sampler2D u_A, u_B, u_P;
uniform int u_np;
uniform vec3 u_clay, u_mat;
uniform vec2 u_ctr, u_R, u_fat; uniform vec4 u_to;
uniform float u_cap, u_ridge, u_Rs, u_cA, u_cB, u_seed, u_wob, u_reach, u_cm, u_fibA, u_lampK;
uniform vec4 u_lump, u_lumpS, u_crease;
uniform vec4 u_cuts[16]; uniform int u_ncuts;
uniform vec4 u_fib[12]; uniform int u_nfib;
uniform vec4 u_seamA[6]; uniform vec4 u_seamB[6]; uniform int u_nsA, u_nsB;
uniform vec4 u_crumb, u_smear;
out vec4 o;

const vec3 L = vec3(-.56, -.64, .5);
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float sminp(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smaxp(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return max(a, b) + h * h * k * .25; }
float smaxh(float a, float b, float k) { float m = max(a, b), n = min(a, b), h = max(k - (m - n), 0.) / k; return m + h * h * k * .25 * smoothstep(0., k * .5, n); }
float prof(float u, float R) { float x = clamp(u / R, 0., 1.), y = 1. - x; return R * sqrt(max(1. - y * y, 0.)); }

// ---- the hand: a low wobble of the outline that changes at every step of the film
vec2 wob(vec2 p) {
  float c = u_cap;
  vec2 q = p / c * 1.1 + vec2(u_seed * 1.37, u_seed * .73);
  vec2 w = vec2(vn(q) - .5, vn(q + vec2(7.3, 2.1)) - .5) * .07 * c;
  vec2 q2 = p / c * 2.7 + vec2(u_seed * .61, u_seed * 1.9);
  w += vec2(vn(q2) - .5, vn(q2 + vec2(3.7, 9.1)) - .5) * .022 * c;
  vec2 q3 = p / c * 6.3 + vec2(u_seed * 2.3, u_seed * .37);
  w += vec2(vn(q3) - .5, vn(q3 + vec2(1.9, 5.3)) - .5) * .008 * c;
  return w * u_wob;
}

vec2 scOf(float c, vec2 to) { return c > 0. ? mix(vec2(1.), to, smoothstep(.04, .78, c)) : mix(vec2(1.), vec2(1.07, 1.04), -c); }
// ---- pressed seams where strokes meet: a short groove running inwards from every concave corner
float seamsOf(vec2 q, vec4 S[6], int n, float c, float R, vec2 to) {
  if (c > .7 || n < 1) return 0.;
  vec2 qq = u_ctr + (q - u_ctr) / scOf(c, to);
  float tot = 0.;
  for (int i = 0; i < 6; i++) {
    if (i >= n) break;
    vec4 s = S[i]; vec2 dv = vec2(cos(s.z), sin(s.z)); vec2 r = qq - s.xy;
    float t = dot(r, dv), nn = dot(r, vec2(-dv.y, dv.x)), len = s.w;
    float along = smoothstep(-.06 * len, .14 * len, t) * (1. - smoothstep(.5 * len, len, t));
    float bend = .09 * len * sin(t / len * 3.1 + s.x * .07);
    float w = max(.05 * R, .5); float a = (nn - bend) / w, b = (nn - bend) / (w * 2.8);
    tot += R * .17 * along * (exp(-a * a) - .32 * exp(-b * b));
  }
  return tot * (1. - smoothstep(.3, .7, c));
}

// ---- one word: its distance, its round height, and the groove left where neighbours were pressed together. c goes from 0 (word) to 1 (lump); below zero it is swollen
vec3 wordSurf(sampler2D T, vec2 q, float c, float R, float fat, float tv, vec2 to) {
  float fuse = smoothstep(0., .5, c);
  vec2 sc = scOf(c, to), qq = u_ctr + (q - u_ctr) / sc, uv = qq / u_res;
  float outside = length(max(abs(uv - .5) - .5, 0.) * u_res);
  vec2 t = texture(T, clamp(uv, 0., 1.)).rg;
  float orig = t.r + outside;
  float d = orig * sqrt(sc.x * sc.y) + (c > 0. ? -fat * fuse : .8 * R * c) + tv * .14 * R;
  float h0 = min(t.g * (c > 0. ? 1. : 1. - c * .5) * step(outside, .5), prof(-d, R));
  float h = mix(h0, prof(-d, R * (1. + .7 * fuse)), smoothstep(0., .15, c)), seam = 0.;
  if (fuse > .15 && orig > .5) {
    float dl = 5.;
    vec2 e1 = vec2(dl, 0.), e2 = vec2(0., dl);
    float lp = (texture(T, clamp((qq + e1) / u_res, 0., 1.)).r + texture(T, clamp((qq - e1) / u_res, 0., 1.)).r + texture(T, clamp((qq + e2) / u_res, 0., 1.)).r + texture(T, clamp((qq - e2) / u_res, 0., 1.)).r - 4. * t.r) / (dl * dl);
    seam = .2 * R * smoothstep(.06, .4, -lp) * smoothstep(.2, .8, fuse);
    h = max(h - seam, 0.);
  }
  // flattened by thumbs: the top may not rise above a cap that changes slowly
  float cap = R * (.8 + .17 * (vn(q / (3.1 * R) + u_seed * .3) - .5) * 2.) * (1. + 4. * fuse);
  return vec3(d, sminp(h, cap, .5 * R), seam);
}

float folds(vec2 r, float rad) {
  float g = 0.;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float an = 1.3 * fi + u_crease.x + .5 * sin(fi * 2.3);
    vec2 dv = vec2(cos(an), sin(an));
    float off = .34 * (fract(sin(fi * 12.9 + u_crease.y) * 437.5) - .5) * 2. * rad;
    float t = dot(r, dv), nn = dot(r, vec2(-dv.y, dv.x)) - off;
    float tt = t / rad, bow = .16 * rad * (1. - tt * tt);
    float a = (nn - bow) / (.09 * rad);
    g += exp(-a * a) * (1. - smoothstep(.4, .92, abs(tt)));
  }
  return g;
}

// ---- the lump: its distance, its dome, its folds
vec3 lumpSurf(vec2 q) {
  vec2 r = q - u_ctr; float cr = cos(u_lump.y), sr = sin(u_lump.y);
  r = vec2(cr * r.x + sr * r.y, -sr * r.x + cr * r.y);
  vec2 st = vec2(u_lump.z, 1. / u_lump.z); r /= st;
  float a = atan(r.y, r.x), len = length(r);
  float wl = smoothstep(0., u_lump.x * .5, len);
  float rad = u_lump.x * (1. + wl * (.12 * sin(2. * a + u_lumpS.x) + .08 * sin(3. * a + u_lumpS.y) + .05 * sin(5. * a + u_lumpS.z)));
  float Rp = u_lumpS.w, ql = clamp(len / rad, 0., 1.);
  return vec3((len - rad) * min(st.x, st.y), .55 * Rp * (1. - ql * ql), .22 * Rp * folds(r, u_lump.x));
}

// ---- the whole clay: distance (negative inside) and height above the mat. Word and lump are one skin: one outline, and what lies on it goes from pressed letters to folds
vec2 field(vec2 p) {
  vec2 q = p + wob(p);
  float tv = (vn(p / (2.6 * u_Rs) + u_seed * .5) - .5) * 2., m = u_lump.w, d = 1e4, h = 0.;
  bool first = u_cA < .999;
  vec3 w = vec3(0.), l = vec3(0.);
  if (m < .999) { if (first) w = wordSurf(u_A, q, u_cA, u_R.x, u_fat.x, tv, u_to.xy); else w = wordSurf(u_B, q, u_cB, u_R.y, u_fat.y, tv, u_to.zw); d = w.x; h = w.y; }
  if (m > .001) {
    l = lumpSurf(q); d = m < .999 ? mix(w.x, l.x, m) : l.x;
    float Rm = mix((first ? u_R.x : u_R.y) * 1.7, u_lumpS.w, m), base = prof(-d, Rm);
    h = max(base + (m * (l.y - l.z) - (1. - m) * w.z) * smoothstep(0., .5 * Rm, base), 0.);
  }
  h += .17 * u_Rs * (smoothstep(.38, .62, vn(p / (2.6 * u_Rs) + u_seed + 11.)) - .5) * smoothstep(0., .45 * u_Rs, h);
  if (u_crumb.z > 0.) {
    vec2 r = p - u_crumb.xy; float an = atan(r.y, r.x);
    float wc = smoothstep(0., u_crumb.z * .6, length(r));
    float rad = u_crumb.z * (1. + wc * (.14 * sin(2. * an + u_crumb.w) + .06 * sin(3. * an + u_crumb.w * 2.3)));
    float dc = max(length(r) - rad, dot(r, vec2(cos(u_crumb.w * 3.), sin(u_crumb.w * 3.))) - .62 * rad);
    float qc = clamp(length(r) / rad, 0., 1.);
    float hc = prof(-dc, rad * .6) + .08 * rad * (1. - qc * qc);
    d = min(d, dc); h = max(h, hc);
  }
  return vec2(d, h);
}

// ---- fingerprints: arches, loops and whorls of fine ridges
float ridgeOf(vec2 q, float kind, float seed, float freq) {
  float g;
  if (kind < .5) g = q.y * .95 + .62 * exp(-2.4 * q.x * q.x) - .14 * q.x;
  else if (kind < 1.5) { vec2 a = vec2(0., -1.), ba = vec2(0., 1.25), pa = q - a; float t = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); g = length(pa - ba * t) + .13 * q.x; }
  else g = length(vec2(q.x * .8, q.y * 1.5) + vec2(.3 * q.y, 0.)) + .14 * q.x * q.y;
  g += .12 * (vn(q * 2.3 + seed * 7.1) - .5) * 2.;
  return .5 + .5 * cos(6.2832 * g * freq);
}
void patchAt(vec2 dq, vec4 a, vec4 b, out float dent, out float ridge, out float mask) {
  float ca = cos(a.z), sa = sin(a.z);
  vec2 q = vec2(ca * dq.x + sa * dq.y, -sa * dq.x + ca * dq.y) / vec2(a.w, a.w * .8);
  float r = length(q), an = atan(q.y, q.x);
  float ri = r * (1. + .13 * sin(3. * an + b.y * 6.) + .07 * sin(5. * an + b.y * 11.));
  dent = 0.; ridge = 0.; mask = 0.;
  if (b.x < 2.5) {
    float bowl = max(1. - ri * ri, 0.); dent = b.z * bowl * bowl;
    mask = 1. - smoothstep(.3, 1., ri);
    ridge = ridgeOf(q, b.x, b.y, a.w / u_ridge);
    mask *= .1 + .9 * smoothstep(.3, .52, vn(q * 5.5 + b.y * 13.));
  } else if (b.x < 3.5) {
    float t = clamp((an + 1.) / 2., 0., 1.), w = .05 + .1 * sin(3.14159 * t), gd = abs(r - 1.);
    dent = b.z * step(abs(an), 1.) * exp(-(gd / w) * (gd / w));
  } else {
    float bowl = max(1. - ri * ri, 0.); dent = b.z * bowl * sqrt(bowl);
    mask = (1. - smoothstep(.3, .72, ri)) * (.25 + .75 * smoothstep(.3, .52, vn(q * 4. + b.y * 13.)));
    ridge = ridgeOf(q, 1., b.y, a.w / u_ridge);
  }
}
void prints(vec2 p, out vec2 grad, out float dent, out float rcav) {
  vec2 gR = vec2(0.), gD = vec2(0.); dent = 0.; rcav = 0.;
  float fade = smoothstep(1.6, 3.6, u_ridge * u_dpr), e = .45;
  for (int i = 0; i < ${MAXP}; i++) {
    if (i >= u_np) break;
    vec4 a = texelFetch(u_P, ivec2(i, 0), 0);
    vec2 dq = p - a.xy;
    if (dot(dq, dq) > a.w * a.w * 1.5) continue;
    vec4 b = texelFetch(u_P, ivec2(i, 1), 0);
    float d0, r0, m0, dx, rx, mx, dy, ry, my;
    patchAt(dq, a, b, d0, r0, m0); patchAt(dq + vec2(e, 0.), a, b, dx, rx, mx); patchAt(dq + vec2(0., e), a, b, dy, ry, my);
    float amp = .063 * u_ridge * b.w * fade, h0 = r0 * m0 * amp;
    float w = smoothstep(.02, .5, m0);
    gR = mix(gR, vec2(rx * mx * amp - h0, ry * my * amp - h0) / e, w);
    rcav = mix(rcav, (1. - r0) * m0 * min(b.w, 1.4) * fade, w);
    gD += vec2(dx - d0, dy - d0) / e;
    dent += d0;
  }
  grad = gR - gD;
}

// ---- the mat: knife cuts
void cutsAt(vec2 p, out float g, out vec2 grad) {
  g = 0.; grad = vec2(0.);
  for (int i = 0; i < 16; i += 2) {
    if (i >= u_ncuts * 2) break;
    vec4 a = u_cuts[i], b = u_cuts[i + 1];
    vec2 pa = p - a.xy, ba = a.zw - a.xy; float t = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.);
    vec2 v = pa - ba * t; float d = length(v), w = b.x;
    if (d > w * 4.) continue;
    float broken = .45 + .55 * smoothstep(.15, .5, vn(vec2(t * length(ba) * .025 + b.z, b.z * 3.)));
    float e = exp(-(d / w) * (d / w)) * broken * b.y;
    g += e; grad += (-2. * d / (w * w)) * e * (v / max(d, 1e-3));
  }
}

float lampAt(vec2 p) { return u_lampK * mix(1.3, .6, smoothstep(.05, 1.3, length((p - u_res * vec2(-.1, -.15)) / max(u_res.x, u_res.y)))); }

float shadowAt(vec2 p, float h0) {
  vec2 ld = normalize(L.xy); float slope = L.z / length(L.xy), res = 1.;
  for (int i = 0; i < 10; i++) {
    float t = u_reach * pow((float(i) + .6) / 10., 1.5) + .8;
    float hh = field(p + ld * t).y, ray = h0 + t * slope;
    res = min(res, clamp(.5 + 5. * (ray - hh) / t, 0., 1.));
  }
  return res * res * (3. - 2. * res);
}

float segD(vec2 p, vec2 a, vec2 b);
float fibD(vec2 p, vec2 a, vec2 b, vec2 c) {
  float d = 1e4; vec2 prev = a;
  for (int j = 1; j <= 6; j++) { float t = float(j) / 6.; vec2 pt = (1. - t) * (1. - t) * a + 2. * (1. - t) * t * b + t * t * c; d = min(d, segD(p, prev, pt)); prev = pt; }
  return d;
}
float segD(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }

vec3 lint(vec2 p, vec3 col, float fl) {
  if (u_fibA < .01) return col;
  for (int i = 0; i < 12; i += 2) {
    if (i >= u_nfib * 2) break;
    vec4 a = u_fib[i], b = u_fib[i + 1];
    float w = b.z, d = fibD(p, a.xy, a.zw, b.xy);
    float ds = fibD(p - vec2(.6, .75) * w, a.xy, a.zw, b.xy);
    col *= 1. - .3 * u_fibA * (1. - smoothstep(w * .4, w * 1.6, ds));
    float cv = (1. - smoothstep(w * .45, w * 1.1, d)) * u_fibA;
    vec3 fc = vec3(.62, .62, .6);
    col = mix(col, fc * fl, cv * .8);
  }
  return col;
}

vec3 shadeMat(vec2 p, float F) {
  vec3 alb = u_mat * (1. + .05 * (vn(p / 420. + 4.) - .5) * 2. + .028 * (vn(p / 110. + 9.) - .5) * 2.);
  float cm = u_cm;
  vec2 gq = (p - cm * vec2(.37, .62)) / cm, ig = floor(gq + .5);
  vec2 fr = abs(gq - ig) * cm;
  vec2 major = 1. - min(abs(mod(ig, 5.)), 1.);
  float lw = max(.5, .8 / u_dpr), aa = .8 / u_dpr;
  float lx = 1. - smoothstep(lw * .5, lw * .5 + aa, fr.x), ly = 1. - smoothstep(lw * .5, lw * .5 + aa, fr.y);
  float lines = max(lx, ly), mj = max(lx * major.x, ly * major.y);
  alb *= 1. + lines * .1 + mj * .06;
  // a faint red smear where something was rolled
  vec2 sp = p - u_smear.xy; float cs = cos(u_smear.z), sn = sin(u_smear.z);
  vec2 sq = vec2(cs * sp.x + sn * sp.y, -sn * sp.x + cs * sp.y);
  float sx1 = sq.x / u_smear.w, sy1 = sq.y / (u_smear.w * .24);
  float sm = exp(-sx1 * sx1 - sy1 * sy1) * (.35 + .65 * vn(vec2(sq.x * .015, sq.y * .45)));
  alb = mix(alb, u_clay * (dot(alb, vec3(.2126, .7152, .0722)) / max(dot(u_clay, vec3(.2126, .7152, .0722)), 1e-3)), sm * .09);
  // knife cuts
  float cg; vec2 cgr; cutsAt(p, cg, cgr);
  alb += cg * .06; alb *= 1. - .1 * smoothstep(.0, .6, cg) * step(.5, cg);
  vec3 n = normalize(vec3(-(vn(p * 1.3) - .5) * .07 - (vn(p * 3.1 + 7.) - .5) * .05 - cgr.x * 1.1, -(vn(p * 1.3 + 5.) - .5) * .07 - (vn(p * 3.1 + 2.) - .5) * .05 - cgr.y * 1.1, 1.));
  float Fe = max(F, 0.), sh = 1.;
  if (F < u_reach + 4.) sh = shadowAt(p, 0.);
  float contact = 1. - .74 * exp(-Fe / (.07 * u_Rs + .6)), soft = 1. - .34 * exp(-Fe / (.85 * u_Rs + 2.));
  float ndl = max(dot(n, L), 0.);
  vec3 amb = vec3(.19, .215, .25);
  vec3 lit = amb * soft * contact + vec3(1., .93, .82) * lampAt(p) * ndl * sh * mix(1., contact, .55);
  lit += u_clay * .16 * exp(-Fe / (.55 * u_Rs + 2.)) * (.3 + .7 * sh) * contact;
  vec3 col = alb * lit;
  vec3 Hh = normalize(L + vec3(0., 0., 1.));
  col += vec3(1., .96, .9) * pow(max(dot(n, Hh), 0.), 38.) * .05 * sh;
  return lint(p, col, ndl * .62 + .12);
}

vec3 shadeClay(vec2 p, vec2 s) {
  float R = u_Rs, e = clamp(.3 * R, .5, 1.5);
  float hC = s.y;
  float hR = field(p + vec2(e, 0.)).y, hL = field(p - vec2(e, 0.)).y, hD = field(p + vec2(0., e)).y, hU = field(p - vec2(0., e)).y;
  vec2 gB = vec2(hR - hL, hD - hU) / (2. * e);
  float lap = (hR + hL + hD + hU - 4. * hC) / (e * e);
  vec2 gP; float dent, rcav; prints(p, gP, dent, rcav);
  vec2 q = p + wob(p);
  float sA = seamsOf(q, u_seamA, u_nsA, u_cA, u_R.x, u_to.xy), sB = seamsOf(q, u_seamB, u_nsB, u_cB, u_R.y, u_to.zw);
  float seam = sA + sB;
  vec2 gS = vec2(0.);
  if (seam > 1e-3 || u_nsA + u_nsB > 0) {
    float sx = seamsOf(q + vec2(e, 0.), u_seamA, u_nsA, u_cA, u_R.x, u_to.xy) + seamsOf(q + vec2(e, 0.), u_seamB, u_nsB, u_cB, u_R.y, u_to.zw);
    float sy = seamsOf(q + vec2(0., e), u_seamA, u_nsA, u_cA, u_R.x, u_to.xy) + seamsOf(q + vec2(0., e), u_seamB, u_nsB, u_cB, u_R.y, u_to.zw);
    gS = -vec2(sx - seam, sy - seam) / e;
  }
  float hF = max(hC - dent - seam, .02);
  vec3 n = normalize(vec3(-(gB + gP + gS), 1.));
  float cav = clamp(lap * R * .5, 0., 1.);
  float grooves = clamp(cav * .8 + rcav * .55 + seam / (R * .15 + .01) * .6 + dent / (R * .2 + .01) * .25, 0., 1.);
  vec3 alb = u_clay * (1. + .07 * (vn(p / 230. + 3.) - .5) * 2. + .035 * (vn(p / 40. + 9.) - .5) * 2.);
  alb = mix(alb, alb * vec3(.55, .66, .98), grooves * .75);
  float sh = shadowAt(p, hC);
  float ndl = dot(n, L), wrap = max((ndl + .06) / 1.06, 0.);
  vec3 amb = vec3(.16, .185, .225) * (.5 + .5 * n.z) * (1. - .6 * grooves);
  vec3 bounce = u_mat * .13 * (1. - n.z);
  vec3 lamp = vec3(1., .93, .82) * lampAt(p);
  vec3 col = alb * (amb + bounce + lamp * wrap * sh * (1. - .45 * grooves));
  // light coming through a thin edge: warmer, a little brighter on the lamp side
  float thin = exp(-hF / (.55 * R)), side = .12 + .88 * smoothstep(-.1, .9, dot(normalize(n.xy + 1e-4), normalize(L.xy)));
  col += alb * vec3(.95, .45, .2) * thin * side * lampAt(p) * .2 * (.4 + .6 * sh);
  // greasy sheen: wide and dull
  float grease = .55 + .45 * vn(p / 55. + u_seed);
  vec3 Hh = normalize(L + vec3(0., 0., 1.));
  float sp = pow(max(dot(n, Hh), 0.), 11.) * .04 + pow(max(dot(n, Hh), 0.), 42.) * .035;
  col += vec3(1., .94, .86) * sp * grease * sh * (1. - .6 * smoothstep(.2, .9, rcav));
  return lint(p, col, .5 + .5 * wrap);
}

vec3 shadeAt(vec2 p) {
  vec2 s = field(p);
  float cov = clamp(.5 - s.x * u_dpr, 0., 1.);
  vec3 m = vec3(0.), c = vec3(0.);
  if (cov < 1.) m = shadeMat(p, s.x);
  if (cov > 0.) c = shadeClay(p, s);
  return mix(m, c, cov);
}

const vec2 OFS[4] = vec2[4](vec2(-.125, -.375), vec2(.375, -.125), vec2(.125, .375), vec2(-.375, .125));
void main() {
  vec3 acc = vec3(0.);
  for (int i = 0; i < 4; i++) {
    if (i >= u_ss) break;
    vec2 fc = gl_FragCoord.xy + (u_ss > 1 ? OFS[i] : vec2(0.));
    acc += shadeAt(vec2(fc.x / u_dpr, u_res.y - fc.y / u_dpr));
  }
  acc /= float(u_ss);
  vec3 c = pow(1. - exp(-1.3 * acc), vec3(1. / 2.2)) + (h21(gl_FragCoord.xy) - .5) / 255.;
  o = vec4(c, 1.);
}`;

// ---------------------------------------------------------------- distance transform (exact, Felzenszwalb)
function edt1d(grid, offset, stride, length, f, v, z) {
  v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = grid[offset];
  for (let q = 1, k = 0, s = 0; q < length; q++) {
    f[q] = grid[offset + q * stride]; const q2 = q * q;
    do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < length; q++) { while (z[k + 1] < q) k++; const r = v[k], qr = q - r; grid[offset + q * stride] = f[r] + qr * qr; }
}
function boxBlur(a, w, h, r, tmp) {
  if (r < 1) return;
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w; let s = 0;
    for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) { tmp[o + x] = s / n; s += a[o + Math.min(x + r + 1, w - 1)] - a[o + Math.max(x - r, 0)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0; for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { a[y * w + x] = s / n; s += tmp[Math.min(y + r + 1, h - 1) * w + x] - tmp[Math.max(y - r, 0) * w + x]; }
  }
}

const parseColour = (() => {
  let cv = null, cx = null;
  return (css, fallback) => {
    cv = cv || document.createElement('canvas'); cv.width = cv.height = 1; cx = cx || cv.getContext('2d', { willReadFrequently: true });
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = fallback; try { cx.fillStyle = css; } catch { /* keep the fallback */ }
    cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  };
})();
const lin = (c) => c.map((v) => Math.pow(v / 255, 2.2));
const invTone = (c) => c.map((v) => -Math.log(1 - Math.min(v, .97)) / 1.3);
const luma = (c) => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;

export function mount(root, options = {}) {
  let o = { words: 'Squash, Knead, Roll', prints: 24, ...options };
  const titleEl = root.querySelector('[data-text="title"]'), nowEl = root.querySelector('.mt-modelling-clay__now'), btn = root.querySelector('.mt-modelling-clay__press');
  const view = document.createElement('canvas'); view.className = 'mt-modelling-clay__view'; view.setAttribute('aria-hidden', 'true'); root.prepend(view);
  const mkProbe = (v) => { const i = document.createElement('i'); i.setAttribute('aria-hidden', 'true'); i.style.cssText = `position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;background-color:var(${v})`; root.append(i); return i; };
  const probeMat = mkProbe('--ground'), probeClay = mkProbe('--hit');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mask = document.createElement('canvas'), mctx = mask.getContext('2d', { willReadFrequently: true });
  const meas = document.createElement('canvas'), xctx = meas.getContext('2d', { willReadFrequently: true });

  let dead = false, W = 0, H = 0, dpr = 1, k = 1, tw = 0, th = 0, raf = 0, visible = true, buildId = 0, job = null, deadline = 0, ready = false;
  let list = [], idx = 0, words = [], clayArea = 1, cx0 = 0, cy0 = 0;
  let matC = [159, 176, 186], clayC = [207, 58, 32];
  let gl = null, progs = null, linked = false, par = null, ctxLost = false, texP = null, lastKey = '', lateFace = '';
  let anim = null, ui = [], needRefine = false, refineStrip = 0, dirty = false, pending = 0, lastDrawn = -1, extras = null, uloc = {};
  let crumbPlan = null, down = null, lastDent = null, introWanted = true, wantSquash = false;

  // ---------------------------------------------------------------- colours and type
  function readStyle() {
    matC = parseColour(getComputedStyle(probeMat).backgroundColor, '#9fb0ba'); clayC = parseColour(getComputedStyle(probeClay).backgroundColor, '#cf3a20');
    // the clay must stay apart from the mat whatever the visitor picks
    const lm = Math.pow(luma(lin(matC)), 1 / 2.2), lc = Math.pow(luma(lin(clayC)), 1 / 2.2);
    if (Math.abs(lm - lc) < .1) { const f = lm > .45 ? .66 : 1.7; clayC = clayC.map((v) => clamp(v * f, 0, 255)); }
  }
  function typeOf() {
    const cs = getComputedStyle(titleEl), sw = parseFloat(cs.fontStretch) || 100;
    return { family: cs.fontFamily || 'sans-serif', weight: cs.fontWeight || '400', stretch: (STRETCH.find((s) => sw <= s[0]) || STRETCH[4])[1], tr: cs.textTransform };
  }
  const cased = (s, ty) => (ty.tr === 'uppercase' ? s.toUpperCase() : ty.tr === 'lowercase' ? s.toLowerCase() : s);
  const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const parseList = (ty) => {
    const first = squash(titleEl && titleEl.textContent);
    const rest = String(o.words || '').split(',').map(squash).filter(Boolean).slice(0, MAX_WORDS - 1);
    const all = [first, ...rest].filter(Boolean).slice(0, MAX_WORDS).map((s) => cased(s, ty).slice(0, 80));
    return all.length ? all : ['Clay'];
  };
  async function fontReady(ty, text) {
    if (!document.fonts || !document.fonts.load) return;
    const face = `${ty.weight} 100px ${ty.family}`, loads = document.fonts.load(face, text || 'Clay');
    let t = 0; const timeout = new Promise((res) => { t = setTimeout(() => res('late'), 1600); });
    try {
      if (await Promise.race([loads, timeout]) === 'late' && lateFace !== face) { lateFace = face; loads.then((f) => { if (f.length && !dead) rebuild(false); }, () => {}); }
    } catch { /* the stack's fallback face is used */ }
    clearTimeout(t);
  }

  // ---------------------------------------------------------------- one word as a mask: the biggest letters the block allows, each one pushed about by hand
  function glyphs(ctx, ty, lines, S, seed, ox, oy, jitter) {
    const rnd = seeded(seed), lh = S * .86; let li = 0;
    ctx.font = `${ty.weight} ${S}px ${ty.family}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff';
    try { ctx.fontStretch = ty.stretch; } catch { /* old browser */ }
    const items = [], track = -.04 * S;
    for (const line of lines) {
      const chars = [...line]; let x = 0; const row = [];
      for (const ch of chars) { const w = ctx.measureText(ch).width; row.push({ ch, x, w }); x += w + track; }
      const total = Math.max(0, x - track);
      items.push({ row, total, y: li * lh }); li++;
    }
    const widest = Math.max(...items.map((i) => i.total));
    for (const it of items) {
      const x0 = ox + (widest - it.total) / 2;
      for (const g of it.row) {
        if (g.ch === ' ') continue;
        const jx = jitter ? (rnd() - .5) * .03 * S : 0, jy = jitter ? (rnd() - .5) * .05 * S : 0, jr = jitter ? (rnd() - .5) * .06 : 0, js = jitter ? 1 + (rnd() - .5) * .06 : 1;
        ctx.save(); ctx.translate(x0 + g.x + g.w / 2 + jx, oy + it.y + jy - S * .3); ctx.rotate(jr); ctx.scale(js, js);
        ctx.fillText(g.ch, -g.w / 2, S * .3); ctx.restore();
      }
    }
    return widest;
  }
  function inkBox(ctx, w, h) {
    const d = ctx.getImageData(0, 0, w, h).data; let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    return x1 < 0 ? null : { x0, x1: x1 + 1, y0, y1: y1 + 1 };
  }
  function maskOf(text, ty, seed) {
    const REF = 160, words = text.split(' ').filter(Boolean);
    const cands = [[text]];
    if (words.length > 1) { let best = null; for (let c = 1; c < words.length; c++) { const a = words.slice(0, c).join(' '), b = words.slice(c).join(' '), sc = Math.abs(a.length - b.length); if (!best || sc < best.sc) best = { sc, l: [a, b] }; } cands.push(best.l); }
    const aw = W * .88, ah = H * .84;
    let pick = null;
    for (const lines of cands) {
      const wmax = Math.max(...lines.map((l) => { xctx.font = `${ty.weight} ${REF}px ${ty.family}`; return atWidth(xctx, ty.family, ty.stretch, () => xctx.measureText(l).width + l.length * 4); }));
      meas.width = Math.ceil(wmax + REF); meas.height = Math.ceil(REF * (1.6 + (lines.length - 1) * .86));
      atWidth(xctx, ty.family, ty.stretch, () => { xctx.clearRect(0, 0, meas.width, meas.height); glyphs(xctx, ty, lines, REF, 0, REF * .5, REF * 1.0, false); });
      const b = inkBox(xctx, meas.width, meas.height); if (!b) continue;
      const iw = b.x1 - b.x0, ih = b.y1 - b.y0, S = Math.min(aw / iw, ah / ih) * REF;
      if (!pick || S > pick.S * 1.04) pick = { lines, S, b, iw, ih, sc: S / REF };
    }
    if (!pick) pick = { lines: [' '], S: 40, b: { x0: 0, x1: 40, y0: 0, y1: 40 }, iw: 40, ih: 40, sc: .25 };
    const S = pick.S, sc = pick.sc;
    // the ink box of the scaled drawing is centred on the middle of the block
    const ox = W / 2 - ((pick.b.x0 + pick.b.x1) / 2 - REF * .5) * sc - REF * .5 * sc, oy = H * .5 - ((pick.b.y0 + pick.b.y1) / 2 - REF * 1.0) * sc - REF * 1.0 * sc;
    mask.width = tw; mask.height = th; mctx.setTransform(k, 0, 0, k, 0, 0); mctx.clearRect(0, 0, W, H);
    atWidth(mctx, ty.family, ty.stretch, () => glyphs(mctx, ty, pick.lines, S, seed, ox + REF * .5 * sc, oy + REF * 1.0 * sc, true));
    const d = mctx.getImageData(0, 0, tw, th).data, a = new Uint8Array(tw * th); let sum = 0;
    for (let i = 0; i < a.length; i++) { a[i] = d[i * 4 + 3]; sum += a[i]; }
    xctx.font = `${ty.weight} 100px ${ty.family}`;
    const cap = Math.max(S * .6, (xctx.measureText('H').actualBoundingBoxAscent || 70) / 100 * S);
    return { alpha: a, area: sum / 255 / (k * k), S, cap: Math.min(cap, pick.ih * sc * (pick.lines.length > 1 ? .55 : 1.02)), lines: pick.lines };
  }

  // ---------------------------------------------------------------- one word as a field: distance, round height, seams, places for prints
  function* sdfWord(m, At, seed, deadlineFn) {
    const n = tw * th, w = tw, h = th, big = INF;
    const outG = new Float32Array(n), inG = new Float32Array(n), a = m.alpha;
    for (let i = 0; i < n; i++) { const ins = a[i] >= 128; outG[i] = ins ? 0 : big; inG[i] = ins ? big : 0; }
    const len = Math.max(w, h), f = new Float32Array(len), v = new Int32Array(len), z = new Float32Array(len + 1);
    for (const g of [outG, inG]) {
      for (let x = 0; x < w; x++) { edt1d(g, x, w, h, f, v, z); if ((x & 63) === 0 && deadlineFn()) yield; }
      for (let y = 0; y < h; y++) { edt1d(g, y * w, 1, w, f, v, z); if ((y & 63) === 0 && deadlineFn()) yield; }
    }
    const d = outG; // reuse
    for (let i = 0; i < n; i++) {
      const ins = a[i] >= 128; let t = ins ? -(Math.sqrt(inG[i]) - .5) : Math.sqrt(outG[i]) - .5;
      if (a[i] > 0 && a[i] < 255) t = .5 - a[i] / 255;
      d[i] = t / k;
    }
    yield;
    const tmp = new Float32Array(n);
    const rb = clamp(Math.round(m.cap * k * .008), 1, 3);
    boxBlur(d, w, h, rb, tmp); boxBlur(d, w, h, rb, tmp);
    yield;
    // stroke half width = area / perimeter
    let nIn = 0, nBand = 0; const band = .5 / k;
    for (let i = 0; i < n; i++) { const t = d[i]; if (t < 0) nIn++; if (t > -band && t < band) nBand++; }
    let A0 = nIn / (k * k), P0 = Math.max(nBand / k, 1), R0 = A0 / P0;
    // the same amount of clay in every word: move the outline so that the area is the common one (within limits)
    const lo = -.4 * R0, hi = .03 * R0, vals = [];
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const t = d[y * w + x]; if (t < hi) vals.push(t); }
    vals.sort((p, q) => p - q);
    const target = At * k * k / 4, cnt = vals.length;
    let delta = 0;
    if (cnt) { const idxA = clamp(Math.round(target), 0, cnt - 1); delta = clamp(vals[idxA], lo, hi); }
    for (let i = 0; i < n; i++) d[i] = clamp(d[i] - delta, -400, 400);
    yield;
    nIn = 0; nBand = 0; for (let i = 0; i < n; i++) { const t = d[i]; if (t < 0) nIn++; if (t > -band && t < band) nBand++; }
    const area = nIn / (k * k), R = Math.max(area / Math.max(nBand / k, 1), 3);
    // round height, then a soft blur so that thin parts do not crease
    const hb = new Float32Array(n);
    for (let i = 0; i < n; i++) { const u = Math.max(-d[i], 0), x = Math.min(u / R, 1), y = 1 - x; hb[i] = R * Math.sqrt(Math.max(1 - y * y, 0)); }
    const rh = Math.max(1, Math.round(.2 * R * k)); boxBlur(hb, w, h, rh, tmp); boxBlur(hb, w, h, rh, tmp);
    for (let i = 0; i < n; i++) if (d[i] > 0) hb[i] *= Math.max(0, 1 - d[i] / (.35 * R)); // no height leaks outside
    yield;
    // seams: concave corners of the outline
    const cands = [], step = 2, thr = 1 / (.5 * R * k);
    for (let y = 3; y < h - 3; y += 1) for (let x = 3; x < w - 3; x += 1) {
      const i = y * w + x, t = d[i]; if (t > .6 / k || t < -.6 / k) continue;
      const lap = (d[i + step] + d[i - step] + d[i + step * w] + d[i - step * w] - 4 * t) * k / (step * step);
      if (lap > thr * -1) continue;
      cands.push([x, y, -lap]);
    }
    cands.sort((p, q) => q[2] - p[2]);
    const seams = [];
    for (const c of cands) {
      if (seams.length >= 4) break;
      const px = c[0] / k, py = c[1] / k; let ok = true;
      for (const s of seams) if (Math.hypot(s[0] - px, s[1] - py) < 1.7 * R) { ok = false; break; }
      if (!ok) continue;
      const i = c[1] * w + c[0], gx = d[i + 1] - d[i - 1], gy = d[i + w] - d[i - w], gl = Math.hypot(gx, gy) || 1;
      seams.push([px, py, Math.atan2(-gy / gl, -gx / gl), R * (1.0 + .5 * ((px * 7 + py * 3) % 1))]);
    }
    yield;
    // places for prints, nails and lint: inside the clay, spread out
    const rnd = seeded(seed + 77), bank = [], inside = [];
    let minD = R * 1.3, fails = 0;
    for (let tries = 0; bank.length < 66 && tries < 6000; tries++) {
      const x = rnd() * W, y = rnd() * H, xi = Math.round(x * k), yi = Math.round(y * k);
      if (xi < 1 || yi < 1 || xi >= w - 1 || yi >= h - 1) continue;
      const t = d[yi * w + xi]; if (t > -.3 * R) continue;
      let far = true; for (const b of bank) if (Math.hypot(b.x - x, b.y - y) < minD) { far = false; break; }
      if (!far) { if (++fails % 140 === 0) minD *= .92; continue; }
      bank.push({ x, y, ang: rnd() * 6.283, s: m.cap / 10 * (.85 + .35 * rnd()), kind: (() => { const q = rnd(); return q < .4 ? 0 : q < .84 ? 1 : 2; })(), seed: rnd(), dent: R * (.07 + .07 * rnd()), amp: .8 + .45 * rnd(), jit: rnd() });
    }
    for (const b of bank) inside.push(b);
    const fibres = [];
    const fr = seeded(seed + 311);
    for (let i = 0; i < 2; i++) {
      let px = 0, py = 0, ok = false;
      for (let tries = 0; tries < 400 && !ok; tries++) {
        px = fr() * W; py = fr() * H; const xi = Math.round(px * k), yi = Math.round(py * k); if (xi < 1 || yi < 1 || xi >= w - 1 || yi >= h - 1) continue;
        const t = d[yi * w + xi]; ok = i < 1 ? t < -.5 * R : t > .25 * R && t < 2.6 * R;
      }
      const L = R * (.45 + .4 * fr()), an = fr() * 6.283, bend = (fr() - .5) * 1.2;
      const p0 = [px, py], p1 = [px + Math.cos(an) * L * .5 + Math.sin(an) * bend * L * .3, py + Math.sin(an) * L * .5 - Math.cos(an) * bend * L * .3], p2 = [px + Math.cos(an + bend * .6) * L, py + Math.sin(an + bend * .6) * L];
      fibres.push([p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], Math.max(.42, R * .0065), 0]);
    }
    let hx = 1, hy = 1; for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[y * w + x] < 0) { hx = Math.max(hx, Math.abs(x / k - W / 2)); hy = Math.max(hy, Math.abs(y / k - H / 2)); }
    const half = [hx, hy];
    const dd = new Float32Array(n * 2); for (let i = 0; i < n; i++) { dd[i * 2] = d[i]; dd[i * 2 + 1] = hb[i]; }
    return { d, dd, area, R, half, seams, bank, fibres, cap: m.cap, S: m.S, seed: (seed % 997) / 61, lines: m.lines, tex: null };
  }

  // ---------------------------------------------------------------- build: masks of every word, then the fields, nearest word first
  function* build(id, ty, texts) {
    const slice = () => performance.now() > deadline;
    const masks = [];
    for (let i = 0; i < texts.length; i++) { masks.push(maskOf(texts[i], ty, hashOf(texts[i]) + i * 7)); if (slice()) yield; }
    const logs = masks.map((m) => Math.log(Math.max(m.area, 1)));
    const At = Math.exp(logs.reduce((s, v) => s + v, 0) / logs.length);
    clayArea = At;
    crumbPlan = planCrumb(masks);
    const order = []; for (let j = 0; j < texts.length; j++) order.push((idx + j) % texts.length);
    const built = new Array(texts.length).fill(null);
    for (const i of order) {
      const w = yield* sdfWord(masks[i], At, hashOf(texts[i]) + i * 7, slice);
      w.text = texts[i]; masks[i].alpha = null; built[i] = w;
      if (id !== buildId) return;
      if (i === order[0]) { for (const old of words) if (old && old.tex) gl && gl.deleteTexture(old.tex); words = built; finishFirst(); }
      if (!w.tex) upload(w);
      if (wantSquash && built[(idx + 1) % texts.length] && built[(idx + 1) % texts.length].tex) { wantSquash = false; squashNow(); }
      if (slice()) yield;
    }
  }
  function upload(w) {
    if (!gl || ctxLost) return;
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, tw, th, 0, gl.RG, gl.FLOAT, w.dd);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    w.tex = t; w.dd = null;
  }
  function finishFirst() {
    view.width = Math.round(W * dpr); view.height = Math.round(H * dpr);
    cx0 = W / 2; cy0 = H * .5;
    planExtras();
    ready = true; ui = []; lastKey = '';
    if (nowEl) nowEl.textContent = words[idx] ? words[idx].text : '';
    updateLabel();
    const w = words[idx];
    if (w && !w.tex) upload(w);
    if (introWanted && !reduce.matches) { introWanted = false; startAnim({ from: 10, to: FR, intro: true, next: idx }); } else { introWanted = false; drawPose(restPose(), 1); needRefine = true; refineStrip = 0; wake(); }
  }

  // a crumb lies beside the words where there is room; it never costs the words any size
  function planCrumb(masks) {
    const cap = masks[Math.min(idx, masks.length - 1)].cap, r = Math.max(2, cap / 28), rnd = seeded(hashOf(`${Math.round(W / 40)}x${Math.round(H / 40)}`) + 9);
    const solid = (x, y) => { const xi = Math.round(x * k), yi = Math.round(y * k); if (xi < 0 || yi < 0 || xi >= tw || yi >= th) return false; for (const m of masks) if (m.alpha[yi * tw + xi] > 20) return true; return false; };
    const clear = (x, y) => { const rr2 = r * 1.6 + cap * .09; if (x < rr2 || y < rr2 || x > W - rr2 || y > H - rr2) return false; if (solid(x, y)) return false; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; for (const f of [.5, 1]) if (solid(x + Math.cos(a) * rr2 * f, y + Math.sin(a) * rr2 * f)) return false; } return true; };
    let best = null; const step = Math.max(6, cap / 8);
    for (let y = step; y < H; y += step) for (let x = step; x < W; x += step) {
      if (!clear(x, y)) continue;
      const sc = Math.hypot(x - W / 2, (y - H * .5) * 1.4) - (y > H * .5 ? cap * .2 : 0) + (x > W / 2 ? -cap * .05 : 0);
      if (!best || sc < best.sc) best = { x, y, sc };
    }
    return best ? [best.x, best.y, r, rnd() * 6.28] : [0, 0, 0, 0];
  }

  // ---------------------------------------------------------------- what stands on the mat besides the word
  function planExtras() {
    const rnd = seeded(hashOf(`${Math.round(W / 40)}x${Math.round(H / 40)}`) + 5);
    const cm = clamp(Math.min(W, H) / 10.5, 12, 64);
    const cuts = [], N = 5;
    for (let i = 0; i < N; i++) {
      const x = rnd() * W, y = rnd() * H, an = (i % 3 === 0 ? -.1 : i % 3 === 1 ? .55 : 1.45) + (rnd() - .5) * .22, len = (.12 + .34 * rnd()) * W * (i === 0 ? 1.3 : 1);
      cuts.push([x, y, x + Math.cos(an) * len, y + Math.sin(an) * len, Math.max(.55, .9 / dpr) * (.8 + .5 * rnd()), .35 + .4 * rnd(), rnd() * 40, 0]);
    }
    const crumb = crumbPlan || [0, 0, 0, 0];
    const smear = [W * .27, H * .885, -.1, W * .15];
    extras = { cm, cuts, crumb, smear };
  }

  // ---------------------------------------------------------------- poses
  function restPose() { return { rest: true, fr: -1, cA: 0, cB: 1, thumb: 0, lrot: 0, lst: 1, wob: 1, crease: 0, A: words[idx], B: words[idx], seedBoost: 0 }; }
  function poseAt(f, a, b, press) {
    const A = words[a], B = words[b];
    const c = f <= 7 ? T_CA[f] : T_CB[f];
    const la = f <= 7 ? A.area : f >= 10 ? B.area : mix(A.area, B.area, (f - 7) / 3);
    return { rest: false, fr: f, cA: T_CA[f], cB: T_CB[f], thumb: T_THUMB[f], lrot: T_ROT[f], lst: T_ST[f], wob: T_WOB[f], A, B, round: roundOf(T_CA[f] < .999 ? T_CA[f] : T_CB[f]), lumpArea: la, toA: pushTo(A, la), toB: pushTo(B, la), press, seedBoost: 3.1 * (f + 1) };
  }

  // prints for one pose
  function patchesFor(P) {
    const out = [], A = P.A, B = P.B;
    const N = Math.round(o.prints);
    const rr = P.rest ? null : seeded(hashOf(String(P.fr)) + (P.A.seed * 1000 | 0));
    const jit = (v, amt) => (P.rest ? 0 : (rr() - .5) * amt * v);
    const place = (w, c, to) => {
      if (c >= .999) return;
      const [sx, sy] = scaleOf(c, to), n = c > 0 ? Math.round(N * (1 - sstep(.4, .8, c))) : N;
      for (let i = 0; i < n && i < w.bank.length; i++) {
        const b = w.bank[i];
        out.push([cx0 + (b.x - cx0) * sx + jit(w.R, .5), cy0 + (b.y - cy0) * sy + jit(w.R, .5), b.ang + jit(1, .6), b.s * (1 + jit(.2, 1)), b.kind, b.seed, b.dent, b.amp]);
      }
    };
    place(A, P.cA, P.toA); if (B !== A || P.cB < .999) place(B, P.cB, P.toB);
    if (!P.rest && P.round > .3) {
      // prints and two big thumb dents live in the lump's own frame, so they turn with it
      const rad = Math.sqrt(P.lumpArea / Math.PI), lr = seeded(hashOf(A.text + B.text) + 5), cap = Math.max(A.cap, B.cap);
      const sz = cap / 10, n = Math.min(26, Math.round(.3 * rad * rad / (sz * sz) * clamp(N / 24, .3, 1.8))), put = [];
      const cs = Math.cos(P.lrot), sn = Math.sin(P.lrot), st = [P.lst, 1 / P.lst];
      const at = (ux, uy) => { const lx = ux * rad * st[0], ly = uy * rad * st[1]; return [cx0 + cs * lx - sn * ly + jit(A.R, .3), cy0 + sn * lx + cs * ly + jit(A.R, .3)]; };
      for (const [ux, uy] of [[.36, -.24], [-.3, .3]]) { const [x, y] = at(ux, uy); out.push([x, y, lr() * 6.28, rad * .34, 4, lr(), Math.max(A.R, B.R) * .85 * P.round, 1]); put.push([ux, uy, .36]); }
      for (let i = 0; i < n; i++) {
        const s0 = sz * (.85 + .35 * lr());
        for (let t = 0; t < 12; t++) {
          const an = lr() * 6.283, rd = Math.sqrt(lr()) * .84, ux = Math.cos(an) * rd, uy = Math.sin(an) * rd;
          if (put.some((q) => Math.hypot(q[0] - ux, q[1] - uy) < q[2] + s0 / rad * .9)) continue;
          put.push([ux, uy, s0 / rad]); const [x, y] = at(ux, uy);
          out.push([x, y, lr() * 6.283 + jit(1, .5), s0, (() => { const q = lr(); return q < .4 ? 0 : q < .85 ? 1 : 2; })(), lr(), Math.max(A.R, B.R) * (.07 + .06 * lr()), .9 + .3 * lr()]); break;
        }
      }
    }
    // nails: only on a word that is at rest
    const atRest = P.rest || (P.cA <= 0 && P.cB <= 0 && P.fr >= FR - 1);
    const rw = P.rest ? A : B;
    if (atRest && N > 0) for (let i = 0; i < 3; i++) { const b = rw.bank[rw.bank.length - 1 - i * 3]; if (b) out.push([b.x, b.y, b.ang, rw.R * .5, 3, b.seed, rw.R * .06, 1]); }
    // dents pressed by a finger
    const fade = P.rest ? 1 : clamp(1 - P.fr / 3, 0, 1);
    if (fade > 0) for (const u of ui) { const t = userDepth(u); if (t > .01) out.push([u.x, u.y, u.ang, u.s, u.kind, u.seed, u.dent * t * fade, 1.15]); }
    if (!P.rest && P.thumb > .01) { const pr = P.press || [cx0, cy0], R = A.R; out.push([pr[0], pr[1], .6, R * 2.0, 4, .37, R * .8 * P.thumb, 1.0 * P.thumb]); }
    return out.slice(0, MAXP);
  }
  const userDepth = (u) => { const now = performance.now(); let t = clamp((now - u.t0) / (STEP * 3), 0, 1); if (u.dying) t = Math.min(t, clamp(1 - (now - u.dying) / (STEP * 4), 0, 1)); return Math.round(t * 4) / 4; };

  // ---------------------------------------------------------------- GL
  const compile = (src, type) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  function initGL() {
    gl = view.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    par = gl.getExtension('KHR_parallel_shader_compile');
    const p = gl.createProgram(); gl.attachShader(p, compile(VERT, gl.VERTEX_SHADER)); gl.attachShader(p, compile(FRAG, gl.FRAGMENT_SHADER)); gl.linkProgram(p);
    progs = p; linked = false; return true;
  }
  const programDone = () => !par || gl.getProgramParameter(progs, par.COMPLETION_STATUS_KHR);
  function verify() {
    if (!gl.getProgramParameter(progs, gl.LINK_STATUS)) return false;
    uloc = {}; const cnt = gl.getProgramParameter(progs, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < cnt; i++) { const info = gl.getActiveUniform(progs, i); uloc[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(progs, info.name); }
    texP = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, texP);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return true;
  }
  const u1 = (n, v) => { if (uloc[n] != null) gl.uniform1f(uloc[n], v); };
  const u2 = (n, a, b) => { if (uloc[n] != null) gl.uniform2f(uloc[n], a, b); };
  const u3 = (n, v) => { if (uloc[n] != null) gl.uniform3f(uloc[n], v[0], v[1], v[2]); };
  const u4 = (n, v) => { if (uloc[n] != null) gl.uniform4f(uloc[n], v[0], v[1], v[2], v[3]); };
  const ui1 = (n, v) => { if (uloc[n] != null) gl.uniform1i(uloc[n], v); };
  const arr4 = (n, rows, count) => { if (uloc[n] == null) return; const f = new Float32Array(count * 4); rows.forEach((r, i) => { if (i < count) f.set(r.slice(0, 4), i * 4); }); gl.uniform4fv(uloc[n], f); };

  function drawPose(P, ss, strip) {
    if (!gl || ctxLost || !linked || !P.A || !P.A.tex || !extras) return;
    const A = P.A, B = P.B && P.B.tex ? P.B : P.A, restSeed = P.rest ? A.seed : A.seed + P.seedBoost;
    gl.useProgram(progs);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.tex); ui1('u_A', 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B.tex); ui1('u_B', 1);
    const pat = patchesFor(P), data = new Float32Array(MAXP * 8);
    pat.forEach((p, i) => { data.set([p[0], p[1], p[2], p[3]], i * 4); data.set([p[4], p[5], p[6], p[7]], MAXP * 4 + i * 4); });
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texP); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, MAXP, 2, 0, gl.RGBA, gl.FLOAT, data); ui1('u_P', 2); ui1('u_np', pat.length);
    const m = P.rest ? 0 : P.round, rad = Math.sqrt((P.lumpArea || clayArea) / Math.PI);
    const Rw = P.rest || P.cA < .5 ? A.R : B.R, Rmax = Math.max(A.R, B.R), Rp = Math.min(.5 * rad, 2.2 * Rmax);
    const cap = P.rest || P.cA < .5 ? A.cap : B.cap, ridgeWord = P.rest || P.cA < .5 ? A : B;
    u2('u_res', W, H); u1('u_dpr', view.width / W); ui1('u_ss', ss);
    u3('u_clay', invTone(lin(clayC)).map((v, i) => v * .9 * [1, .86, .76][i])); u3('u_mat', invTone(lin(matC)));
    u2('u_ctr', cx0, cy0); u2('u_R', A.R, B.R); u4('u_to', [...(P.toA || [1, 1]), ...(P.toB || [1, 1])]); u2('u_fat', A.cap * FAT, B.cap * FAT);
    u1('u_cap', cap); u1('u_ridge', ridgeWord.cap / 48); u1('u_Rs', Math.max(Rw, Rp * .55 * m));
    u1('u_cA', P.cA); u1('u_cB', P.cB); u1('u_seed', restSeed); u1('u_wob', P.wob);
    u1('u_reach', Math.max(Rw * 2.9, Rp * 3.3 * m)); u1('u_cm', extras.cm); u1('u_lampK', 1.4);
    u4('u_lump', [rad, P.lrot, P.lst, m]);
    const ls = seeded(hashOf(String(P.fr)) + 3); u4('u_lumpS', [ls() * 6.28, ls() * 6.28, ls() * 6.28, Rp]);
    u4('u_crease', [A.seed * 1.7 + B.seed, A.seed * 2.3 + 1, 0, 0]);
    arr4('u_cuts', extras.cuts.flatMap((c) => [[c[0], c[1], c[2], c[3]], [c[4], c[5], c[6], 0]]), 16); ui1('u_ncuts', extras.cuts.length);
    const fibs = P.rest ? A.fibres : [];
    arr4('u_fib', fibs.flatMap((f) => [[f[0], f[1], f[2], f[3]], [f[4], f[5], f[6], f[7]]]), 12); ui1('u_nfib', fibs.length); u1('u_fibA', P.rest ? 1 : 0);
    arr4('u_seamA', A.seams, 6); ui1('u_nsA', A.seams.length); arr4('u_seamB', B.seams, 6); ui1('u_nsB', B.seams.length);
    u4('u_crumb', extras.crumb); u4('u_smear', extras.smear);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, view.width, view.height);
    if (strip) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, strip[0], view.width, strip[1]); } else gl.disable(gl.SCISSOR_TEST);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  }

  // ---------------------------------------------------------------- the film: 18 poses on twos
  function startAnim(a) {
    anim = { ...a, t0: performance.now(), last: -1, press: a.press }; needRefine = false; wake();
  }
  function squashNow(x, y) {
    if (!ready || !words.length) return;
    if (anim) { pending = 1; return; }
    const next = (idx + 1) % list.length;
    if (!words[next]) return;
    for (const u of ui) if (!u.dying) u.dying = performance.now();
    if (reduce.matches) { idx = next; ui = []; changed(); drawPose(restPose(), 1); needRefine = true; refineStrip = 0; wake(); return; }
    let press = [cx0, cy0];
    if (x != null) { const w = words[idx], xi = Math.round(x * k), yi = Math.round(y * k); const t = xi >= 0 && yi >= 0 && xi < tw && yi < th ? w.d[yi * tw + xi] : 1e4; if (t < 1.4 * w.R) press = [x, y]; }
    startAnim({ from: 0, to: FR, next, press });
  }
  function changed() { if (nowEl) nowEl.textContent = words[idx] ? words[idx].text : ''; updateLabel(); }
  function updateLabel() { if (btn && list.length) btn.setAttribute('aria-label', `Squash \u201c${list[idx]}\u201d into \u201c${list[(idx + 1) % list.length]}\u201d`); }
  function tick() {
    raf = 0; if (dead) return;
    const now = performance.now();
    if (job || (!linked && gl && !ctxLost)) pump();
    if (anim && ready) {
      const f = anim.from + Math.floor((now - anim.t0) / stepMs());
      if (f >= anim.to) {
        idx = anim.next; const wasIntro = anim.intro; anim = null; ui = ui.filter((u) => false); changed();
        drawPose(restPose(), 1); needRefine = true; refineStrip = 0; lastDrawn = -1;
        if (pending && !wasIntro) { pending = 0; squashNow(); }
      } else if (f !== anim.last && visible) {
        anim.last = f; drawPose(poseAt(Math.max(0, f), idx, anim.next, anim.press), 1); lastDrawn = f;
      } else if (f !== anim.last) anim.last = f;
    } else if (ready && !anim) {
      const live = ui.some((u) => { const t = userDepth(u); return t !== (u.shown ?? -1); });
      if (live && visible) { for (const u of ui) u.shown = userDepth(u); ui = ui.filter((u) => !u.dying || performance.now() - u.dying < STEP * 5); drawPose(restPose(), 1); needRefine = true; refineStrip = -4; }
      else if (needRefine && visible) {
        if (refineStrip < 0) { refineStrip++; } else {
          const sh = Math.ceil(view.height / 4), y0 = refineStrip * sh; drawPose(restPose(), 4, [y0, Math.min(sh, view.height - y0)]); refineStrip++;
          if (refineStrip >= 4) needRefine = false;
        }
      }
    }
    if (anim || job || needRefine || (!linked && gl && !ctxLost) || ui.some((u) => (u.shown ?? -1) !== userDepth(u))) wake();
  }
  function wake() { if (!raf && !dead) raf = requestAnimationFrame(tick); }
  function pump() {
    if (gl && !linked && !ctxLost) { if (!programDone()) return; if (!verify()) { gl = null; root.setAttribute('data-flat', ''); ready = false; job = null; return; } linked = true; }
    if (!job) return;
    deadline = performance.now() + 6;
    while (performance.now() < deadline) { const r = job.gen.next(); if (r.done) { job = null; break; } }
  }

  // ---------------------------------------------------------------- build entry
  function rebuild(first) {
    const id = ++buildId; job = null; if (!titleEl || !W) return;
    const ty = typeOf(); readStyle();
    const nl = parseList(ty); list = nl; if (idx >= list.length) idx = 0; lastKey = `${ty.family}|${ty.weight}|${nl.join('\u0001')}`;
    if (!gl && !ctxLost) { if (!initGL()) { root.setAttribute('data-flat', ''); return; } }
    root.removeAttribute('data-flat');
    k = clamp(1100 / Math.max(W, H), .5, 2); tw = Math.round(W * k); th = Math.round(H * k);
    fontReady(ty, list.join(' ')).then(() => {
      if (dead || id !== buildId) return;
      ready = false; anim = null; for (const w of words) if (w && w.tex && gl) gl.deleteTexture(w.tex); words = [];
      job = { id, gen: build(id, ty, list) }; wake();
    });
  }

  // ---------------------------------------------------------------- pointer: a tap squashes, a drag presses dents
  const localPoint = (e) => { const r = root.getBoundingClientRect(), sx = r.width / (root.offsetWidth || r.width) || 1; return [(e.clientX - r.left) / sx, (e.clientY - r.top) / sx]; };
  function dentAt(x, y) {
    const w = words[idx]; if (!w || !ready || anim) return;
    const xi = Math.round(x * k), yi = Math.round(y * k); if (xi < 0 || yi < 0 || xi >= tw || yi >= th) return;
    if (w.d[yi * tw + xi] > .1 * w.R) return;
    const live = ui.filter((u) => !u.dying); if (live.length >= MAX_USER) live[0].dying = performance.now();
    const r = seeded((Math.random() * 1e9) | 0);
    ui.push({ x, y, ang: r() * 6.283, s: w.R * (1.05 + .35 * r()), kind: Math.floor(r() * 2.999), seed: r(), dent: w.R * .34, t0: performance.now() });
    lastDent = [x, y]; wake();
  }
  const onDown = (e) => { if (e.button > 0 || !ready) return; const [x, y] = localPoint(e); down = { x, y, moved: false, id: e.pointerId }; };
  const onMove = (e) => {
    if (!down || e.pointerId !== down.id) return; const [x, y] = localPoint(e);
    const w = words[idx]; const gap = Math.max(10, (w ? w.R : 20) * 1.25);
    if (!down.moved && Math.hypot(x - down.x, y - down.y) > 7) { down.moved = true; dentAt(down.x, down.y); }
    if (down.moved && (!lastDent || Math.hypot(x - lastDent[0], y - lastDent[1]) > gap)) dentAt(x, y);
  };
  const onUp = (e) => { if (!down) return; const d = down; down = null; if (!d.moved) { const [x, y] = localPoint(e); squashNow(x, y); } };
  const onCancel = () => { down = null; };
  const onKeyClick = (e) => { if (e.detail === 0) squashNow(); };
  const onLost = (e) => { e.preventDefault(); ctxLost = true; ready = false; };
  const onRestored = () => { ctxLost = false; gl = null; linked = false; rebuild(false); };
  const onReduce = () => { dirty = true; };
  root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onCancel);
  btn.addEventListener('click', onKeyClick);
  view.addEventListener('webglcontextlost', onLost); view.addEventListener('webglcontextrestored', onRestored);
  reduce.addEventListener('change', onReduce);

  let sizeT = 0;
  const ro = new ResizeObserver((entries) => {
    const b = boxOf(root); if (b.w < 8 || b.h < 8) return;
    const e = entries[entries.length - 1], bs = e && e.contentBoxSize && e.contentBoxSize[0];
    const nw = Math.round(bs ? bs.inlineSize : b.w), nh = Math.round(bs ? bs.blockSize : b.h);
    if (nw === W && nh === H) return;
    const first = !W; W = nw; H = nh; dpr = Math.min(2, window.devicePixelRatio || 1);
    clearTimeout(sizeT);
    if (first) rebuild(true); else sizeT = setTimeout(() => { anim = null; rebuild(false); }, 120);
  });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible && ready && !anim) { needRefine = true; refineStrip = 0; drawPose(restPose(), 1); } wake(); });
  ro.observe(root); io.observe(root);

  return {
    update(next) {
      const prev = list; o = { ...o, ...next };
      if (!W || !titleEl) return;
      const ty = typeOf(), nl = parseList(ty), key = `${ty.family}|${ty.weight}|${nl.join('\u0001')}`;
      if (key !== lastKey) {
        lastKey = key;
        const same = nl.length === prev.length && nl.every((s2, i) => s2 === prev[i]);
        if (!ready || !same || true) {
          if (ready && nl[0] === prev[0] && nl.length > 1 && !same) { idx = 0; wantSquash = true; } else idx = 0;
          rebuild(false);
        }
      }
      readStyle();
      if (ready && !anim) { needRefine = true; refineStrip = 0; drawPose(restPose(), 1); wake(); }
    },
    replay() { squashNow(); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); raf = 0; clearTimeout(sizeT); ro.disconnect(); io.disconnect(); job = null; buildId++;
      root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onCancel);
      btn.removeEventListener('click', onKeyClick); view.removeEventListener('webglcontextlost', onLost); view.removeEventListener('webglcontextrestored', onRestored); reduce.removeEventListener('change', onReduce);
      if (gl) { for (const w of words) if (w && w.tex) gl.deleteTexture(w.tex); if (texP) gl.deleteTexture(texP); if (progs) gl.deleteProgram(progs); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      gl = null; words = []; probeMat.remove(); probeClay.remove(); view.remove(); root.removeAttribute('data-flat'); if (nowEl) nowEl.textContent = ''; btn.setAttribute('aria-label', 'Squash the word into the next one');
    },
  };
}
