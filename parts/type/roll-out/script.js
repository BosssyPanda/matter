// Roll out. Every line of the headline is a runner of thick wool felt. A runner is one strip with its own length, wound round a roll:
// the roll is an exact Archimedean spiral (the length still wound and the radius of the roll belong together, so the roll thins as it
// runs), the strip leaves it lying flat, and the last turn is a hinged arc that drops and bounces once. Raw WebGL2: the strip is built
// in the vertex shader from its arc length, seen from above and a little from the front. One lamp at the upper left. A height field of
// the whole scene is drawn first; the floor and the felt march it for the sun (sharp at the foot, softer with distance).
const KZ = .56;            // how far a point one unit above the floor moves up the picture (the view is a little from the front)
const CAPK = .74;          // the letters are this share of the height of their runner
const STAG = 180;          // ms between the starts of two runners
const SETS = {
  'Tomato, butter, sky': ['#df3e1c', '#f1c232', '#a6cfe3'],
  'Pink, lilac, cream': ['#ee7aa6', '#9b86d6', '#f3e9d2'],
  'Cobalt, ochre, blush': ['#2f55c4', '#d9a21b', '#f2b9a9'],
  'Bone, ash, coal': ['#ece4d0', '#a9a49a', '#3b3834'],
};
const DARK = '#14110d', PAPER = '#f4eedf';
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const boxOf = (el) => ({ w: el.offsetWidth || parseFloat(getComputedStyle(el).width) || 0, h: el.offsetHeight || parseFloat(getComputedStyle(el).height) || 0 });

// ---------------------------------------------------------------- colour
const lin1 = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
const enc1 = (v) => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.max(v, 0) ** (1 / 2.4) - .055);
const lum = (c) => .2126 * lin1(c[0]) + .7152 * lin1(c[1]) + .0722 * lin1(c[2]);
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
function toOk(c) {
  const r = lin1(c[0]), g = lin1(c[1]), b = lin1(c[2]);
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
}
function fromOk([L, a, b]) {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map((v) => clamp(enc1(clamp(v, 0, 1)), 0, 255));
}
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const colourOf = (() => {
  let cx = null;
  return (css) => {
    if (!cx) { const cv = document.createElement('canvas'); cv.width = cv.height = 1; cx = cv.getContext('2d', { willReadFrequently: true }); }
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#ff00ff'; try { cx.fillStyle = css; } catch { /* keep the marker */ }
    cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3]];
  };
})();
/** A runner may never sink into the floor: its lightness keeps at least this far from the floor's. */
function apart(c, floor) {
  const f = toOk(floor), k = toOk(c);
  if (Math.abs(k[0] - f[0]) >= .2) return c;
  const L = f[0] < .55 ? Math.min(.95, f[0] + .22) : Math.max(.12, f[0] - .26);
  return fromOk([L, k[1], k[2]]);
}
function owned(hex) {
  const [L, a, b] = toOk(hexRgb(hex)), C = Math.hypot(a, b), h = Math.atan2(b, a), at = (l, c, dh) => fromOk([clamp(l, .2, .93), Math.cos(h + dh) * c, Math.sin(h + dh) * c]);
  return [hexRgb(hex), at(L + .14, C * .85, .7), at(L + .26, C * .5, -.8)];
}
/** Safari gives the whole step of a letter where its ink is asked for. There the empty margins of the first and the last letter are read once from a small drawing and taken off. */
const margins = new Map(); let eye = null;
function inkOf(pen, text) {
  const m = pen.measureText(text), L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight, s = [...text.trim()]; if (!s.length || !(m.width > 0) || Math.abs(L + R - m.width) > 0.01) return m;
  const size = parseFloat((/([\d.]+)px/.exec(pen.font) || [])[1]) || 100, at = Math.min(size, 200), k = size / at, pad = Math.ceil(at / 3);
  const side = (ch) => {
    const step = pen.measureText(ch).width / k, key = `${pen.font}|${ch}|${step.toFixed(1)}`; let r = margins.get(key); if (r) return r;
    const w = Math.ceil(step) + 2 * pad, h = Math.ceil(at * 1.9); eye ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    eye.canvas.width = w; eye.canvas.height = h; eye.font = pen.font.replace(/[\d.]+px/, `${at}px`); eye.fillText(ch, pad, at * 1.3);
    const d = eye.getImageData(0, 0, w, h).data, most = new Array(w).fill(0); for (let i = 3; i < d.length; i += 4) { const x = ((i - 3) / 4) % w; if (d[i] > most[x]) most[x] = d[i]; }
    const a = most.findIndex((v) => v > 12), b = most.findLastIndex((v) => v > 12); r = a < 0 ? [0, 0] : [(a + 1 - most[a] / 255 - pad) * k, (pad + step - b - most[b] / 255) * k];
    margins.set(key, r); return r;
  };
  return { width: m.width, actualBoundingBoxLeft: L - side(s[0])[0], actualBoundingBoxRight: R - side(s.at(-1))[1], actualBoundingBoxAscent: m.actualBoundingBoxAscent, actualBoundingBoxDescent: m.actualBoundingBoxDescent, fontBoundingBoxAscent: m.fontBoundingBoxAscent, fontBoundingBoxDescent: m.fontBoundingBoxDescent };
}

// ---------------------------------------------------------------- shaders
const VER = (enc8) => `#version 300 es\nprecision highp float; precision highp int; precision highp sampler2D;\n${enc8 ? '#define ENC8\n' : ''}`;
const KZS = KZ.toFixed(3);
// the strip: its centre line from the arc length s. flat part, then the spiral of the roll, then the last turn (an arc that opens)
const GEO = `
uniform vec2 u_size; uniform float u_flip; uniform int u_face;
uniform vec4 u_a, u_b, u_tl, u_c, u_wv;   // a: Cx Cz rho0 b | b: rt Ls flat T | tl: P0x P0z psi0 kappa | c: ell W X0 y0 | wv: amp lambda phase H
in float a_t; in float a_w;
float gReg = 0.;
float Fn(float u, float b) { return u * sqrt(u * u + b * b) + b * b * log(u / b + sqrt(u * u / (b * b) + 1.)); }
float wz(float s) {
  float lam = u_wv.y, d = max(u_b.z - s, 0.), d0 = .9 * lam;
  float env = (d / d0) * exp(1. - d / d0) * exp(-d / (3. * lam)) * u_wv.x;
  return .5 * u_b.w + env * (.5 + .5 * sin(6.2831853 * s / lam + u_wv.z)) + .16 * u_b.w * (.5 + .5 * sin(s / 190. + u_wv.z * 1.7)) * (.6 + .4 * sin(s / 71. + u_wv.z));
}
void centre(float s, out vec2 P, out float psi) {
  float sf = u_b.z, Ls = u_b.y;
  if (s <= sf) {
    float z = wz(s), dz = (wz(s + .6) - wz(s - .6)) / 1.2;
    P = vec2(u_c.z + s, z); psi = atan(dz);
  } else if (s <= sf + Ls) {
    float L = s - sf, rho0 = u_a.z, b = u_a.w, rt = u_b.x;
    float target = Fn(rho0, b) - 2. * b * L;
    float r = sqrt(max(rho0 * rho0 - 2. * b * L, rt * rt));
    for (int i = 0; i < 3; i++) r -= (Fn(r, b) - target) / (2. * sqrt(r * r + b * b));
    r = clamp(r, rt, rho0);
    float th = (rho0 - r) / b, al = th - 1.5707963;
    P = u_a.xy + r * vec2(cos(al), sin(al)); psi = th;
  } else {
    float a = min(s - sf - Ls, u_c.x), k = u_tl.w, be = k * a;
    float sc = abs(be) < 1e-3 ? 1. - be * be / 6. : sin(be) / be;
    float cs = abs(be) < 1e-3 ? .5 * be : (1. - cos(be)) / be;
    vec2 loc = a * vec2(sc, cs); float c0 = cos(u_tl.z), s0 = sin(u_tl.z);
    P = u_tl.xy + vec2(c0 * loc.x - s0 * loc.y, s0 * loc.x + c0 * loc.y); psi = u_tl.z + be;
  }
}
void build(out vec3 pos, out vec3 nrm, out vec3 tg, out float s, out float v, out float w) {
  s = a_t * u_c.y; float T = u_b.w; vec2 P; float psi; centre(s, P, psi); gReg = (s > u_b.z && s <= u_b.z + u_b.y) ? 1. : 0.;
  vec2 nin = vec2(-sin(psi), cos(psi)); float off, y;
  if (u_face == 2) { off = (a_w * 2. - 1.) * .5 * T; y = u_c.w + u_wv.w; v = 1.; w = a_w; }
  else { off = (u_face == 0 ? .5 : -.5) * T; y = u_c.w + a_w * u_wv.w; v = a_w; w = .5; }
  vec2 q = P + nin * off; float x = u_flip < 0. ? u_size.x - q.x : q.x;
  pos = vec3(x, y, q.y);
  nrm = u_face == 2 ? vec3(0., 1., 0.) : (u_face == 0 ? 1. : -1.) * vec3(nin.x * u_flip, 0., nin.y);
  tg = vec3(cos(psi) * u_flip, 0., sin(psi));
}`;
const FELT_VS = (e) => `${VER(e)}${GEO}
out vec3 vPos, vN, vTg; out float vS, vV, vW, vReg;
void main() {
  build(vPos, vN, vTg, vS, vV, vW); vReg = gReg;
  float d = ${KZS} * vPos.y + vPos.z;
  gl_Position = vec4(vPos.x / u_size.x * 2. - 1., 1. - 2. * (vPos.y - ${KZS} * vPos.z) / u_size.y, 1. - 2. * (d + 700.) / (${KZS} * u_size.y + 1800.), 1.);
}`;
const HEIGHT_VS = (e) => `${VER(e)}${GEO}
out float vZ;
void main() {
  vec3 p, n, t; float s, v, w; build(p, n, t, s, v, w); vZ = p.z;
  gl_Position = vec4(p.x / u_size.x * 2. - 1., 1. - 2. * p.y / u_size.y, 1. - 2. * clamp(p.z, 0., 600.) / 600., 1.);
}`;
const HEIGHT_FS = (e) => `${VER(e)}
in float vZ; out vec4 o;
void main() {
#ifdef ENC8
  float q = clamp(vZ / 512., 0., .9999) * 65535.; float hi = floor(q / 256.); o = vec4(hi / 255., floor(q - hi * 256.) / 255., 0., 1.);
#else
  o = vec4(vZ, 0., 0., 1.);
#endif
}`;
const FLOOR_VS = (e) => `${VER(e)}
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
// light: one sun, up and to the left. lit flat felt = 1.0, in shade about .5
const LIGHT = `
uniform sampler2D u_h; uniform vec2 u_size; uniform float u_maxH, u_dpr;
const vec3 SUN = vec3(-.602, -.502, .622);
const float AMB = .4, SUNI = .97;
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float H(vec2 p) {
  vec2 uv = vec2(p.x / u_size.x, 1. - p.y / u_size.y);
#ifdef ENC8
  vec4 t = texture(u_h, uv); return (floor(t.r * 255. + .5) * 256. + floor(t.g * 255. + .5)) / 65535. * 512.;
#else
  return texture(u_h, uv).r;
#endif
}
float shadowAt(vec2 p, float z0, float jit) {
  vec2 d = normalize(SUN.xy); float tanE = SUN.z / length(SUN.xy), occ = 0., t = 1.4;
  for (int i = 0; i < 36; i++) {
    float tt = t * (1. + .3 * (jit - .5)), rayh = z0 + tt * tanE;
    if (rayh > u_maxH + 6.) break;
    occ = max(occ, clamp((H(p + d * tt) - rayh) / (.7 + .15 * tt) + .5, 0., 1.));
    t *= 1.14;
  }
  return 1. - occ;
}
float aoAt(vec2 p, float z0) {
  float a = 0.;
  for (int i = 0; i < 8; i++) { float an = float(i) * .7853982 + .3; vec2 dv = vec2(cos(an), sin(an));
    a += clamp((H(p + dv * 3.5) - z0) / 6., 0., 1.) * .6 + clamp((H(p + dv * 11.) - z0) / 16., 0., 1.) * .4; }
  return 1. - .5 * a / 8.;
}
vec3 toScreen(vec3 c, vec2 fc) {
  c = mix(c, vec3(.85) + .15 * (1. - exp(-(c - .85) / .15)), step(.85, c));
  c = mix(12.92 * c, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  return c + (ign(fc) + ign(fc * 1.37 + 5.) - 1.) / 255.;
}`;
const FLOOR_FS = (e) => `${VER(e)}${LIGHT}
uniform vec3 u_floor; uniform vec2 u_pix;
out vec4 o;
void main() {
  vec2 p = vec2(gl_FragCoord.x, u_pix.y - gl_FragCoord.y) / u_dpr;
  float sh = shadowAt(p, 0., ign(gl_FragCoord.xy)), ao = aoAt(p, 0.);
  float paint = 1. + (vn(p / 140.) - .5) * .05 + (vn(p / 2.2 + 4.) - .5) * .012;
  float lamp = 1.0 - .05 * clamp(length((p - u_size * vec2(.1, .02)) / u_size.x) * 1.1, 0., 1.);
  vec3 c = u_floor * paint * lamp * (AMB * mix(.55, 1., ao) + SUNI * SUN.z * sh);
  o = vec4(toScreen(c, gl_FragCoord.xy), 1.);
}`;
const FELT_FS = (e) => `${VER(e)}${LIGHT}
uniform sampler2D u_mask; uniform int u_face; uniform vec3 u_felt, u_ink; uniform float u_H, u_W, u_T, u_flip;
in vec3 vPos, vN, vTg; in float vS, vV, vW, vReg; out vec4 o;
float wool(vec2 q) { return vn(q * .9) * .55 + vn(q * 2.3 + 7.) * .3 + vn(vec2(q.x * .35, q.y * 1.4) + 3.) * .15; }
void main() {
  vec3 V = normalize(vec3(0., ${KZS}, 1.)), N = normalize(vN);
  if (u_face == 1 && dot(N, V) < 0.) discard;
  vec2 q = u_face == 2 ? vec2(vS, vW * u_T * 1.3 + 50.) : vec2(vS, vV * u_H);
  float n0 = wool(q), gx = wool(q + vec2(1., 0.)) - n0, gy = wool(q + vec2(0., 1.)) - n0;
  float edge = u_face == 2 ? 9. : min(vV, 1. - vV) * u_H, endd = min(vS, u_W - vS);
  float ed = min(edge, endd) + (n0 - .5) * 1.7;
  float alpha = u_face == 2 ? 1. : smoothstep(.1, 1.8, ed);
  if (alpha < .01) discard;
  vec3 col; vec3 tg = normalize(vTg), bt = vec3(0., 1., 0.);
  if (u_face == 2) {
    float layer = smoothstep(.0, .22, vW) * smoothstep(1., .78, vW);
    float shade = .66 + .2 * (n0 - .5);
    col = u_felt * 1.04 * shade * mix(mix(.52, 1.06, smoothstep(0., .9, vW)), mix(.42, 1., layer), vReg);
  } else {
    float ink = 0.;
    if (u_face == 0) {
      float ux = u_flip > 0. ? vS / u_W : 1. - vS / u_W;
      float m = texture(u_mask, vec2(ux, vV)).r;
      ink = smoothstep(.5 - .13, .5 + .13, m + (wool(q * 1.6 + 11.) - .5) * .34);
    }
    float amp = .62 * (1. - .55 * ink);
    vec3 Nb = N;
    if (u_face == 0) { float de = min(vV, 1. - vV) * u_H, bev = 1. - smoothstep(0., .55 * u_T, de); bev *= bev; Nb = normalize(N + vec3(0., (vV > .5 ? 1. : -1.) * bev * .7, 0.)); }
    Nb = normalize(Nb - amp * (gx * tg + gy * bt));
    float nl = dot(Nb, SUN), d = clamp((nl + .12) / 1.12, 0., 1.);
    float sh = shadowAt(vPos.xy, vPos.z + .6, ign(gl_FragCoord.xy)), ao = aoAt(vPos.xy, vPos.z);
    float fres = pow(1. - max(dot(Nb, V), 0.), 3.);
    vec3 base = mix(u_felt, u_ink, ink);
    float lit = AMB * mix(.6, 1., ao) + SUNI * d * sh;
    col = base * lit + (ink > .5 ? .0 : .1) * fres * u_felt * (.4 + .6 * sh);
    col *= 1. + .05 * (1. - smoothstep(0., 2.4, ed)) * (1. - ink);
  }
  o = vec4(toScreen(col, gl_FragCoord.xy), alpha);
}`;

// ---------------------------------------------------------------- the strip geometry in numbers
const Fn = (u, b) => u * Math.sqrt(u * u + b * b) + b * b * Math.log(u / b + Math.sqrt(u * u / (b * b) + 1));
/** The outer radius of the spiral for a length still wound: Archimedean, exact (not the area shortcut). */
function solveRho(Ls, rt, b) {
  const target = Fn(rt, b) + 2 * b * Ls; let r = Math.sqrt(rt * rt + 2 * b * Ls);
  for (let i = 0; i < 5; i++) r -= (Fn(r, b) - target) / (2 * Math.sqrt(r * r + b * b));
  return r;
}
const g1 = (t) => { const a = Math.pow(t, 1.9); return a / (a + Math.pow(1 - t, 1.35)); };   // slow to start, quick in the middle, slow at the end

export function mount(root, options = {}) {
  let o = { set: 'Tomato, butter, sky', own: '#df3e1c', thick: 100, direction: 'From the left', speed: 100, ...options };
  const titleEl = root.querySelector('[data-text="title"]'), keyBtn = root.querySelector('.mt-roll-out__key');
  const cv = document.createElement('canvas'); cv.className = 'mt-roll-out__gl'; cv.setAttribute('aria-hidden', 'true'); root.prepend(cv);
  const flat = document.createElement('div'); flat.className = 'mt-roll-out__flat'; flat.setAttribute('aria-hidden', 'true'); root.append(flat);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const probes = ['--ground', '--p1', '--p2', '--p3'].map((v) => { const i = document.createElement('i'); i.setAttribute('aria-hidden', 'true'); i.style.cssText = `position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;background-color:var(${v})`; root.append(i); return i; });
  const pen = document.createElement('canvas').getContext('2d');
  const ink = document.createElement('canvas'), ictx = ink.getContext('2d', { willReadFrequently: true });

  let backTo = '', dead = false, W = 0, H = 0, dpr = 1, built = false, buildId = 0, sizeT = 0, visible = false, played = false;
  let raf = 0, t0 = 0, total = 0, D = 1500, plan = null, floor = [16, 48, 31], felts = [], inks = [], titleText = '', lateFace = '';
  let gl = null, progs = null, vbo = null, vao = null, hTex = null, hFbo = null, hDepth = null, masks = [], enc8 = false, ctxLost = false, glOk = true, hw = 0, hh = 0;

  // ---------------------------------------------------------------- colours and type
  function readColours() {
    const [g, a, b, c] = probes.map((p) => colourOf(getComputedStyle(p).backgroundColor));
    floor = g.slice(0, 3);
    let list;
    if (a[3] === 255 && b[3] === 255 && c[3] === 255) list = [a, b, c].map((x) => x.slice(0, 3));        // a stranger's page: its own colours
    else if (o.set === 'Your own') list = owned(/^#[0-9a-f]{6}$/i.test(o.own) ? o.own : '#df3e1c');
    else list = (SETS[o.set] || SETS['Tomato, butter, sky']).map(hexRgb);
    felts = list.map((x) => apart(x, floor));
    inks = felts.map((x) => (contrast(x, hexRgb(DARK)) >= contrast(x, hexRgb(PAPER)) ? hexRgb(DARK) : hexRgb(PAPER)));
  }
  function typeOf() {
    const cs = getComputedStyle(titleEl);
    return { family: cs.fontFamily || 'sans-serif', weight: cs.fontWeight || '400', upper: cs.textTransform };
  }
  const cased = (s, ty) => (ty.upper === 'lowercase' ? s.toLowerCase() : ty.upper === 'none' ? s : s.toUpperCase());
  const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  async function fontReady(ty, text) {
    if (!document.fonts || !document.fonts.load) return;
    const face = `${ty.weight} 100px ${ty.family}`; let t = 0;
    try {
      if (document.fonts.check(face, text || 'A')) return;
      const loads = document.fonts.load(face, text || 'A'), timeout = new Promise((res) => { t = setTimeout(() => res('late'), 1600); });
      if (await Promise.race([loads, timeout]) === 'late' && lateFace !== face) { lateFace = face; loads.then((f) => { if (f.length && !dead) rebuild(); }, () => {}); }
    } catch { /* the stack's fallback face is used */ }
    clearTimeout(t);
  }

  // ---------------------------------------------------------------- layout: runners that fill the width, letters at 74% of their height
  function layoutRunners(lines, ty) {
    const font = (px) => `${ty.weight} ${px}px ${ty.family}`;
    pen.font = font(100); pen.letterSpacing = '0px';
    const meas = (s) => { pen.font = font(100); const m = inkOf(pen, s); return { ink: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, L: m.actualBoundingBoxLeft, asc: m.actualBoundingBoxAscent }; };
    const capR = Math.max(.3, meas('H').asc / 100), tr0 = .012;
    const mg = clamp(W * .034, 10, 52), X0 = mg, Wr = W - 2 * mg, n = lines.length, thick = clamp(+o.thick / 100, .6, 1.8);
    const ms = lines.map((l) => (l.trim() ? meas(l) : { ink: capR * 100 * 1.6, L: 0, asc: capR * 100 }));
    const rho = ms.map((m, i) => (m.ink / 100 + ([...lines[i]].length - 1) * tr0) / capR);
    const fill = rho.map((r) => Wr / (r + .351));   // the cap height at which the line fills its runner: the margin round the letters is as wide as above and below them
    const lo = Math.min(...fill), caps0 = fill.map((c) => Math.min(c, lo * 2.3));
    const rtOf = (T) => 1.6 * T, r0Of = (T) => Math.sqrt(rtOf(T) ** 2 + T * Wr / Math.PI) + T / 2;
    const mBot = clamp(H * .045 + 12, 12, 38);
    let k = 1, mTop = 12, caps = caps0, hs = [], gap = 0;
    for (let pass = 0; pass < 4; pass++) {
      caps = caps0.map((c) => c * k); hs = caps.map((c) => c / CAPK);
      const hMean = hs.reduce((a, b) => a + b, 0) / n, Tf = caps[0] / 10.5 * thick;
      mTop = clamp(KZ * 2 * r0Of(Tf) * 1.02 + 4, 12, H * .32); gap = n > 1 ? Math.max(.2 * hMean, 2 * Tf + 6) : 0;
      const need = hs.reduce((a, b) => a + b, 0) + gap * (n - 1) + KZ * Tf, avail = H - mTop - mBot;
      if (need <= avail + .5) break;
      k *= avail / need;
    }
    const span = hs.reduce((a, b) => a + b, 0) + gap * (n - 1), avail = H - mTop - mBot;
    let y = Math.max(mTop, (H - span - KZ * caps[0] / 10.5 * thick) / 2);
    let worst = 1e9; const runners = [];
    for (let i = 0; i < n; i++) {
      const cap = caps[i], Hh = hs[i], fs = cap / capR, nat0 = (ms[i].ink / 100) * fs, space = Wr - (Hh - cap), chars = [...lines[i]].length;
      const tr = chars > 1 ? clamp((space - nat0) / (chars - 1), tr0 * cap, .45 * cap) : 0, width = nat0 + (chars - 1) * tr, T = cap / 10.5 * thick;
      const pad = (Wr - width) / 2, y0 = y, m = ms[i];
      runners.push({ str: lines[i], cap, H: Hh, T, fs, tr, x0: pad + (m.L * fs) / 100, y0, blank: !lines[i].trim() });
      worst = Math.min(worst, cap * (tr > .3 * cap ? .8 : 1)); y += Hh + gap;
    }
    return { runners, X0, Wr, worst, font, capR };
  }
  function compose(title, ty) {
    const cleaned = squash(title);
    if (cleaned.includes('/')) {
      let lines = cleaned.split('/').map((s) => cased(squash(s), ty)).filter(Boolean); if (!lines.length) lines = [''];
      if (lines.length > 4) lines = [...lines.slice(0, 3), lines.slice(3).join(' ')];
      // the runners are the ones asked for, unless the box is too low or narrow for them: then neighbours share a runner
      const groups = (from) => (from === lines.length ? [[]] : Array.from({ length: lines.length - from }, (_, i) => i + 1).flatMap((c) => groups(from + c).map((rest) => [lines.slice(from, from + c).join(' '), ...rest])));
      let pick = null;
      for (const g of groups(0)) { const l = layoutRunners(g, ty), v = l.worst * (1 + .08 * g.length); if (!pick || v > pick.v) pick = { l, v }; }
      return pick.l;
    }
    const words = cased(cleaned, ty).split(' ').filter(Boolean); if (!words.length) return layoutRunners([''], ty);
    const splits = (cnt, from) => (cnt === 1 ? [[words.slice(from).join(' ')]] : Array.from({ length: words.length - from - cnt + 1 }, (_, i) => i + 1).flatMap((c) => splits(cnt - 1, from + c).map((rest) => [words.slice(from, from + c).join(' '), ...rest])));
    let best = null;
    for (let cnt = 1; cnt <= Math.min(4, words.length); cnt++) for (const lines of splits(cnt, 0)) { const l = layoutRunners(lines, ty); if (!best || l.worst > best.worst * 1.04) best = l; }
    if (best.worst < 20 && words.length > 1) best = layoutRunners([words[0]], ty);
    return best;
  }

  // ---------------------------------------------------------------- the printed lines, one texture per runner
  function paintLine(r, sc) {
    ink.width = Math.max(2, Math.round(plan.Wr * sc)); ink.height = Math.max(2, Math.round(r.H * sc));
    ictx.setTransform(1, 0, 0, 1, 0, 0); ictx.fillStyle = '#000'; ictx.fillRect(0, 0, ink.width, ink.height);
    if (r.blank) return;
    ictx.setTransform(sc, 0, 0, sc, 0, 0); ictx.fillStyle = '#fff'; ictx.textBaseline = 'alphabetic'; ictx.textAlign = 'left'; ictx.font = plan.font(r.fs);
    const base = r.H / 2 + r.cap / 2;
    if ('letterSpacing' in ictx) { ictx.letterSpacing = `${r.tr}px`; ictx.fillText(r.str, r.x0, base); ictx.letterSpacing = '0px'; }
    else { let x = r.x0; for (const ch of r.str) { ictx.fillText(ch, x, base); x += ictx.measureText(ch).width + r.tr; } }
  }

  // ---------------------------------------------------------------- GL
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function program(vs, fs) {
    const p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(p, a); gl.attachShader(p, b); gl.bindAttribLocation(p, 0, 'a_t'); gl.bindAttribLocation(p, 1, 'a_w'); gl.linkProgram(p);
    const ok = gl.getProgramParameter(p, gl.LINK_STATUS); gl.deleteShader(a); gl.deleteShader(b);
    const u = {}; if (ok) { const cnt = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < cnt; i++) { const info = gl.getActiveUniform(p, i); u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, info.name); } }
    return { p, u, ok };
  }
  function initGL() {
    gl = cv.getContext('webgl2', { antialias: true, alpha: false, depth: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (gl) cv.style.visibility = 'hidden'; // an opaque canvas is black until its first drawing
    if (!gl) return false;
    enc8 = !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    progs = { floor: program(FLOOR_VS(enc8), FLOOR_FS(enc8)), felt: program(FELT_VS(enc8), FELT_FS(enc8)), height: program(HEIGHT_VS(enc8), HEIGHT_FS(enc8)) };
    if (!Object.values(progs).every((p) => p.ok)) return false;
    vao = gl.createVertexArray(); gl.bindVertexArray(vao); vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 8, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 8, 4);
    return true;
  }
  let segs = 0;
  function strip(n) {
    segs = n; const a = new Float32Array((n + 1) * 4);
    for (let i = 0; i <= n; i++) { a[i * 4] = i / n; a[i * 4 + 1] = 0; a[i * 4 + 2] = i / n; a[i * 4 + 3] = 1; }
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, a, gl.STATIC_DRAW);
  }
  function tex(filter) { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; }
  function freeTargets() {
    for (const t of masks) gl.deleteTexture(t); masks = [];
    if (hTex) gl.deleteTexture(hTex); if (hFbo) gl.deleteFramebuffer(hFbo); if (hDepth) gl.deleteRenderbuffer(hDepth); hTex = hFbo = hDepth = null;
  }
  function targets() {
    freeTargets(); hw = Math.max(2, Math.round(W)); hh = Math.max(2, Math.round(H));
    hTex = tex(enc8 ? gl.NEAREST : gl.LINEAR);
    if (enc8) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, hw, hh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, hw, hh, 0, gl.RED, gl.HALF_FLOAT, null);
    hDepth = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, hDepth); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, hw, hh);
    hFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, hFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, hTex, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, hDepth);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { if (!enc8) { enc8 = true; return targets(); } return false; }
    const sc = Math.min(dpr, 2, 4096 / Math.max(1, plan.Wr));
    for (const r of plan.runners) {
      paintLine(r, sc); const t = tex(gl.LINEAR_MIPMAP_LINEAR); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink); gl.generateMipmap(gl.TEXTURE_2D); masks.push(t);
    }
    return true;
  }

  // ---------------------------------------------------------------- one runner at one moment
  const phases = () => { const n = plan.runners.length; D = Math.min(1500, 1800 - (n - 1) * STAG); total = (n - 1) * STAG + D; };
  function state(i, tm) {
    const r = plan.runners[i], T = r.T, b = T / (2 * Math.PI), rt = 1.6 * T, ell = 2 * Math.PI * rt, Wr = plan.Wr, d1 = .76 * D, last = i === plan.runners.length - 1;
    const pf = last ? .65 : 0, rnd = seeded(i * 7 + 3); let xoff, Ls, rho0, th, kappa, aw = 0;
    if (tm < d1) { const x0s = clamp(Math.sqrt(rt * rt + T * Wr / Math.PI) + T / 2 + 4 - plan.X0, 0, Wr * .2); xoff = x0s + (Wr - ell - x0s) * g1(clamp(tm / d1, 0, 1)); Ls = Math.max(0, Wr - xoff - ell); rho0 = solveRho(Ls, rt, b); th = (rho0 - rt) / b; kappa = 1 / rt; }
    else {
      const u = clamp((tm - d1) / (D - d1), 0, 1); xoff = Wr - ell; Ls = 0; rho0 = rt; th = 0; let extra;
      if (u < .5) extra = (2 * Math.PI - pf) * (1 - Math.pow(u / .5, 1.7)); else if (u < .78) extra = .34 * Math.sin(Math.PI * (u - .5) / .28); else extra = .1 * Math.sin(Math.PI * (u - .78) / .22);
      kappa = (pf + extra) / ell;
      if (u >= 1) aw = 1; else if (u > .5) { const x = u - .5; aw = (1 - Math.exp(-x * 10)) * (1 + .25 * Math.sin(x * 30) * Math.exp(-x * 6)); }
    }
    const Cx = plan.X0 + xoff, Cz = rho0 + T / 2, al = th - Math.PI / 2;
    return { r, a: [Cx, Cz, rho0, b], b: [rt, Ls, xoff, T], tl: [Cx + rt * Math.cos(al), Cz + rt * Math.sin(al), th, kappa], c: [ell, Wr, plan.X0, r.y0], wv: [1.0 * T * aw * (.9 + .2 * rnd()), 8.5 * T * (.9 + .3 * rnd()), rnd() * 6.28, r.H], top: 2 * (rho0 + T / 2) + 6 };
  }

  // ---------------------------------------------------------------- frame
  function draw(clock) {
    if (!gl || !hFbo || ctxLost || !plan) return; if (cv.style.visibility) cv.style.visibility = '';
    const sts = plan.runners.map((_, i) => state(i, clock - i * STAG)), flip = o.direction === 'From the right' ? -1 : 1;
    const maxH = Math.max(40, ...sts.map((s) => s.top)), lf = floor.map((v) => lin1(v));
    const setGeo = (P, s) => { gl.uniform2f(P.u.u_size, W, H); gl.uniform1f(P.u.u_flip, flip); gl.uniform4fv(P.u.u_a, s.a); gl.uniform4fv(P.u.u_b, s.b); gl.uniform4fv(P.u.u_tl, s.tl); gl.uniform4fv(P.u.u_c, s.c); gl.uniform4fv(P.u.u_wv, s.wv); };
    const faces = (P, list) => { for (const f of list) { gl.uniform1i(P.u.u_face, f); gl.drawArrays(gl.TRIANGLE_STRIP, 0, (segs + 1) * 2); } };
    gl.bindVertexArray(vao);
    // 1. the height field of everything that stands on the floor
    gl.bindFramebuffer(gl.FRAMEBUFFER, hFbo); gl.viewport(0, 0, hw, hh); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    let P = progs.height; gl.useProgram(P.p); for (const s of sts) { setGeo(P, s); faces(P, [0, 1]); }
    // 2. the floor, then the felt
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, hTex);
    const common = (Q) => { gl.uniform1i(Q.u.u_h, 0); gl.uniform2f(Q.u.u_size, W, H); gl.uniform1f(Q.u.u_maxH, maxH); gl.uniform1f(Q.u.u_dpr, cv.width / W); };
    P = progs.floor; gl.useProgram(P.p); common(P); gl.uniform3f(P.u.u_floor, lf[0], lf[1], lf[2]); gl.uniform2f(P.u.u_pix, cv.width, cv.height); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(vao); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    P = progs.felt; gl.useProgram(P.p); common(P); gl.uniform1i(P.u.u_mask, 1);
    sts.forEach((s, i) => {
      const fc = felts[i % felts.length].map(lin1), ic = inks[i % inks.length].map(lin1);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, masks[i]); gl.activeTexture(gl.TEXTURE0);
      setGeo(P, s); gl.uniform3f(P.u.u_felt, fc[0], fc[1], fc[2]); gl.uniform3f(P.u.u_ink, ic[0], ic[1], ic[2]); gl.uniform1f(P.u.u_H, s.r.H); gl.uniform1f(P.u.u_W, plan.Wr); gl.uniform1f(P.u.u_T, s.r.T);
      faces(P, [0, 1, 2]);
    });
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }
  function tick(now) {
    raf = 0; if (dead) return;
    const clock = (now - t0) * (clamp(+o.speed, 40, 200) / 100);
    if (clock >= total) { draw(1e9); return; }
    draw(Math.max(0, clock)); raf = requestAnimationFrame(tick);
  }
  function rest() { cancelAnimationFrame(raf); raf = 0; if (built && glOk) draw(1e9); }
  function play() {
    if (!built) return; played = true; cancelAnimationFrame(raf); raf = 0;
    if (reduce.matches || !glOk) { rest(); return; }
    t0 = performance.now(); raf = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- flat version (no WebGL)
  function flatten() {
    flat.textContent = ''; root.setAttribute('data-flat', '');
    plan.runners.forEach((r, i) => { const b = document.createElement('span'); b.className = 'mt-roll-out__bar'; b.textContent = r.str; b.style.background = `rgb(${felts[i % felts.length].map(Math.round)})`; b.style.color = `rgb(${inks[i % inks.length]})`; b.style.setProperty('--bar', `${Math.max(10, r.cap * 1.25)}px`); flat.append(b); });
  }

  // ---------------------------------------------------------------- build, sizes, events
  function rebuild(replay = false) {
    const id = ++buildId; if (!titleEl || W < 8 || H < 8) return;
    const ty = typeOf(), title = squash(titleEl.textContent); titleText = title; readColours();
    fontReady(ty, cased(title.replace('/', ' '), ty)).then(() => {
      if (dead || id !== buildId) return;
      plan = compose(title, ty); phases(); dpr = Math.min(2, window.devicePixelRatio || 1, Math.sqrt(4.4e6 / Math.max(1, W * H)));
      cv.width = Math.max(2, Math.round(W * dpr)); cv.height = Math.max(2, Math.round(H * dpr));
      if (glOk && !gl && !ctxLost) glOk = initGL();
      if (glOk && gl) { glOk = targets(); if (glOk) strip(clamp(Math.round(plan.Wr), 300, 2600)); }
      if (!glOk) { flatten(); built = true; return; }
      root.removeAttribute('data-flat'); built = true;
      if (replay) play(); else if (played || reduce.matches) rest(); else if (visible) play();
    });
  }
  const ro = new ResizeObserver((entries) => {
    const b = boxOf(root); if (b.w < 8 || b.h < 8) return;
    const e = entries[entries.length - 1], bs = e && e.contentBoxSize && e.contentBoxSize[0];
    const nw = Math.round(bs ? bs.inlineSize : b.w), nh = Math.round(bs ? bs.blockSize : b.h);
    if (nw === W && nh === H) return;
    const first = !W; W = nw; H = nh; clearTimeout(sizeT);
    if (first) rebuild(); else sizeT = setTimeout(() => rebuild(), 110);
  });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible && built && !played) play(); }, { threshold: .25 });
  const again = () => { if (!built) return; if (raf && performance.now() - t0 < total * .55) return; play(); };
  const onDown = (e) => { if (e.button > 0) return; again(); };
  const onClick = (e) => { if (e.detail === 0) again(); };
  const onLost = (e) => { e.preventDefault(); ctxLost = true; };
  const onRestored = () => { ctxLost = false; gl = null; rebuild(); };
  root.addEventListener('pointerdown', onDown); keyBtn.addEventListener('click', onClick);
  cv.addEventListener('webglcontextlost', onLost); cv.addEventListener('webglcontextrestored', onRestored);
  ro.observe(root); io.observe(root);

  return {
    update(next) {
      const before = `${o.direction}`, ownBefore = o.own; o = { ...o, ...next };
      // picking a colour of your own puts it on; picking the starting colour again gives the ready set back
      const say = (v) => root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { set: v }, own: true } }));
      if (next && next.own && next.own !== ownBefore) {
        if (next.own.toLowerCase() !== '#df3e1c' && o.set !== 'Your own') { backTo = o.set; o.set = 'Your own'; say(o.set); }
        else if (next.own.toLowerCase() === '#df3e1c' && o.set === 'Your own' && backTo) { o.set = backTo; backTo = ''; say(o.set); }
      }
      if (!built || !titleEl) return;
      const title = squash(titleEl.textContent);
      if (title !== titleText || o.direction !== before) rebuild(true); else { readColours(); rebuild(false); }
    },
    replay() { if (built) play(); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); raf = 0; clearTimeout(sizeT); ro.disconnect(); io.disconnect(); buildId++;
      root.removeEventListener('pointerdown', onDown); keyBtn.removeEventListener('click', onClick);
      cv.removeEventListener('webglcontextlost', onLost); cv.removeEventListener('webglcontextrestored', onRestored);
      if (gl) { freeTargets(); if (vbo) gl.deleteBuffer(vbo); if (vao) gl.deleteVertexArray(vao); for (const p of Object.values(progs || {})) if (p) gl.deleteProgram(p.p); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      gl = null; cv.remove(); flat.remove(); probes.forEach((p) => p.remove()); root.removeAttribute('data-flat');
    },
  };
}
