// One bolt, drawn live and launched in four scenes. The same signed-distance model is lit by softboxes, throws its shadow on the
// floor, is flown past by a camera and flattened by a dolly zoom into its own measured drawing. Between two scenes the light goes out for a blink.
const RAD = Math.PI / 180;
/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size, and nothing says when that is over. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => mul(a, 1 / (Math.hypot(a[0], a[1], a[2]) || 1));

/* ---------- colour ---------- */
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const enc = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const rgb2hex = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`;
function toLch(rgb) {
  const [r, g, b] = rgb.map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s; const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s; const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}
function fromLch(L, C, h) {
  const A = C * Math.cos(h); const B = C * Math.sin(h);
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3; const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3; const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(enc);
}
const luminance = (rgb) => { const [r, g, b] = rgb.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = luminance(a) + 0.05; const y = luminance(b) + 0.05; return x > y ? x / y : y / x; };
/** Ink and accent that follow any floor a visitor picks. */
function palette(ground, page) {
  const [L, , h] = toLch(ground);
  const ink = page.ink || fromLch(clamp((0.62 - L) * 100, 0.14, 0.97), 0.02, h).map((v) => clamp(v, 0, 1));
  const pool = ['#e2401c', '#ffcf2d', '#2a4bd7', '#f1e6d0', '#14110d'].map(hex2rgb);
  const spot = (c) => { const [l, C, a] = toLch(c); return [l, C * Math.cos(a), C * Math.sin(a)]; }; const here = spot(ground);
  const accent = page.accent || pool.find((c) => Math.hypot(...sub(spot(c), here)) > 0.13) || ink;      // the last floor has to be another colour than the first
  const on = contrast([0.08, 0.06, 0.04], accent) >= contrast([0.97, 0.95, 0.9], accent) ? [0.08, 0.06, 0.04] : [0.97, 0.95, 0.9];
  return { ground, ink, accent, on };
}

/* ---------- the bolt, in millimetres. Local axis z: the head is at +z, the tip at z = -40. ---------- */
const HEAD = 5.3; const LENGTH = 40; const PITCH = 1.25; const CREST = 3.95;
// Seven scratches, each a line on the surface: two ends and a width. Nothing made of steel is without them.
const flatN = (deg) => [Math.cos(deg * RAD), Math.sin(deg * RAD)];
const onFlat = (deg, u0, u1, z0, z1) => { const n = flatN(deg); const t = [-n[1], n[0]]; return [[n[0] * 6.5 + t[0] * u0, n[1] * 6.5 + t[1] * u0, z0], [n[0] * 6.5 + t[0] * u1, n[1] * 6.5 + t[1] * u1, z1]]; };
const onCrest = (deg, z0, z1) => [[CREST * Math.cos(deg * RAD), CREST * Math.sin(deg * RAD), z0], [CREST * Math.cos(deg * RAD), CREST * Math.sin(deg * RAD), z1]];
const MARKS = [
  { seg: [[-3.3, -2.2, HEAD], [2.7, 1.6, HEAD]], w: 0.055 },
  { seg: [[-1.6, 3.5, HEAD], [1.3, 2.7, HEAD]], w: 0.04 },
  { seg: onFlat(90, -2.9, 2.3, 1.3, 2.1), w: 0.05 },
  { seg: onFlat(150, -1.9, 1.3, 3.5, 2.8), w: 0.045 },
  { seg: onCrest(78, -5.6, -15.2), w: 0.07 },
  { seg: onCrest(128, -17.1, -22.4), w: 0.06 },
  { seg: onCrest(52, -31.2, -35.4), w: 0.055 },
];

/* ---------- the shader ---------- */
const VERTEX = '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const FRAGMENT = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 uRes, uJit, uLens, uLamp;
uniform float uAperture, uFocus, uTan, uSheet, uAmb, uExpo, uPool;
uniform vec3 uCam, uFwd, uRgt, uUp, uT, uTint, uBounce, uHor, uZen;
uniform mat3 uR;
uniform vec4 uBA[4];
uniform vec4 uBB[4];
uniform vec3 uBC[4];
uniform vec3 uSA[7];
uniform vec3 uSB[7];
uniform float uSW[7];
const float PI = 3.14159265, HT = 5.3, APO = 6.5, PITCH = 1.25, RC = 3.95, DEPTH = .68, LEN = 40.;
vec3 gC;

float hash31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { return vnoise(p) * .55 + vnoise(p * 2.03 + 3.1) * .3 + vnoise(p * 4.1 + 7.7) * .15; }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
vec3 loc(vec3 p) { return (p - uT) * uR; }

float sdHex(vec2 p, float r) {
  const vec3 k = vec3(-.8660254, .5, .57735027);
  p = abs(p); p -= 2. * min(dot(k.xy, p), 0.) * k.xy;
  p -= vec2(clamp(p.x, -k.z * r, k.z * r), r);
  return length(p) * sign(p.y);
}
float prof(float t) {
  float x = clamp((t - .078) / .391, 0., 1.);
  x = mix(x, x * x * (3. - 2. * x), .45);
  return RC - DEPTH * x;
}
float sdShank(vec3 p) {
  float r = length(p.xy), dc = r - RC, d;
  if (dc > .3) d = dc;
  else {
    float u = fract((p.z - PITCH * atan(p.y, p.x) * .15915494) / PITCH);
    d = (r - prof(min(u, 1. - u) * PITCH)) * .62;
  }
  float tip = .70710678 * ((r - 3.1) - (p.z + LEN));
  return max(max(d, tip), max(-LEN - p.z, p.z - .8));
}
float sdHead(vec3 p) {
  float rho = length(p.xy), rr = .15;
  vec2 w = vec2(sdHex(p.xy, APO) + rr, abs(p.z - HT * .5) - HT * .5 + rr);
  float d = min(max(w.x, w.y), 0.) + length(max(w, 0.)) - rr;
  d = smax(d, .5 * (rho - 6.05) + .8660254 * (p.z - HT), .16);
  d = smax(d, .5 * (rho - 6.55) - .8660254 * p.z, .12);
  return smin(d, max(rho - 5.85, max(-.42 - p.z, p.z - .1)), .12);
}
float sdBolt(vec3 p) { return smin(sdHead(p), sdShank(p), .3); }
vec3 calcNormal(vec3 p, float e) {
  vec2 k = vec2(1, -1);
  return normalize(k.xyy * sdBolt(p + k.xyy * e) + k.yyx * sdBolt(p + k.yyx * e) + k.yxy * sdBolt(p + k.yxy * e) + k.xxx * sdBolt(p + k.xxx * e));
}
vec2 sph(vec3 ro, vec3 rd, vec3 c, float r) {
  vec3 oc = ro - c; float b = dot(oc, rd), h = b * b - (dot(oc, oc) - r * r);
  if (h < 0.) return vec2(1e9, -1e9);
  h = sqrt(h); return vec2(-b - h, -b + h);
}
float softShadow(vec3 ro, vec3 rd, float k, int steps, float pad) {
  vec2 s = sph(ro, rd, gC, 25.5 + pad);
  if (s.y < 0.) return 1.;
  float t = max(s.x, .03), res = 1.;
  for (int i = 0; i < 64; i++) {
    if (i >= steps) break;
    float h = sdBolt(loc(ro + rd * t));
    res = min(res, k * h / t);
    t += clamp(h, .035, .9);
    if (res < .004 || t > s.y) break;
  }
  res = clamp(res, 0., 1.); return res * res * (3. - 2. * res);
}
float aoLocal(vec3 pl, vec3 nl) {
  float s = 0., w = 0.;
  for (int i = 0; i < 4; i++) {
    float h = .06 + .34 * float(i) * float(i) * .5 + .15 * float(i), q = pow(.62, float(i));
    s += clamp(sdBolt(pl + nl * h) / h, 0., 1.) * q; w += q;
  }
  return s / w;
}
vec3 boxU(vec3 c, out vec3 w) { vec3 a = abs(c.y) > .95 ? vec3(1, 0, 0) : vec3(0, 1, 0); w = normalize(cross(a, c)); return cross(c, w); }
float softbox(vec3 d, int i, float blur) {
  vec3 c = uBA[i].xyz; float f = dot(d, c);
  if (f <= .02) return 0.;
  vec3 w; vec3 u = boxU(c, w);
  vec2 q = vec2(dot(d, w), dot(d, u)) / f, hs = vec2(uBA[i].w, uBB[i].x), e = abs(q) - hs;
  float k = uBB[i].y + blur, dist = length(max(e, 0.)) + min(max(e.x, e.y), 0.);
  float m = 1. - smoothstep(-k, k, dist);
  return m * (hs.x * hs.y) / ((hs.x + k * .7) * (hs.y + k * .7)) * smoothstep(.02, .3, f);
}
vec3 envMap(vec3 d, float blur, out vec3 key) {
  float b = .2 + blur * .6;
  vec3 up = mix(uHor, uZen, smoothstep(0., .8, d.y));
  vec3 low = uBounce * mix(1., .5, smoothstep(0., -.9, d.y));
  vec3 c = mix(low, up, smoothstep(-b, b, d.y));
  key = uBC[0] * softbox(d, 0, blur);
  c += key;
  for (int i = 1; i < 4; i++) c += uBC[i] * softbox(d, i, blur);
  return c;
}
float hairs(vec2 q) {
  float a = vnoise(vec3(q * vec2(1.4, 34.), 1.)), b = vnoise(vec3(q.yx * vec2(1., 52.) + 7., 2.));
  return smoothstep(.6, .9, a) * .6 + smoothstep(.66, .92, b) * .4;
}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec3 sRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }

vec3 shadeSteel(vec3 p, vec3 pl, vec3 nl0, vec3 v, float fp, vec3 ldir) {
  vec3 nl = nl0;
  float rho = length(pl.xy);
  bool head = pl.z > -.45;
  bool topF = head && nl0.z > .985 && pl.z > HT - .12;
  bool cham = head && !topF && nl0.z > .72 && pl.z > 3.6;
  bool bear = head && nl0.z < -.55;
  bool flatF = head && !topF && !cham && !bear;
  float rough = .27;
  vec3 alb = vec3(1.);
  if (topF) rough = .17; else if (cham) rough = .12; else if (flatF) rough = .3; else if (bear) rough = .34;
  // turned rings on every face a lathe would have cut
  float ringPitch = .125, fade = 1. - smoothstep(.3, .85, fp / ringPitch);
  if (topF || cham || bear) {
    float wob = vnoise(vec3(pl.xy * 1.3, 2.)) * .8 + vnoise(vec3(pl.xy * 5., 4.)) * .2;
    float s = sin(6.2831853 * (rho / ringPitch + atan(pl.y, pl.x) * .15915494 + wob * .22));
    nl = normalize(nl + vec3(pl.xy / max(rho, 1e-3), 0.) * s * (topF ? .09 : .06) * fade);
    rough *= 1. + .6 * (1. - fade);
  }
  if (topF) {
    vec2 q = mat2(.83, .56, -.56, .83) * pl.xy;
    float hr = hairs(q);
    rough += hr * .1; alb *= 1. + hr * .12;
  }
  if (flatF) {
    vec3 q = pl * 5.;
    nl = normalize(nl + (vec3(vnoise(q + 11.), vnoise(q + 23.), vnoise(q + 37.)) - .5) * .04 + (vec3(vnoise(q * 3.1 + 5.), vnoise(q * 3.1 + 17.), vnoise(q * 3.1 + 29.)) - .5) * .018);
    rough += .08 * fbm(pl * 2.);
  } else if (!head) {
    rough = .22;
    vec3 q = vec3(pl.xy * 7., pl.z * .6);
    nl = normalize(nl + (vec3(vnoise(q + 11.), vnoise(q + 23.), vnoise(q + 37.)) - .5) * .05);
  }
  // body colour: never one grey
  float tone = fbm(pl * .55 + 4.2);
  alb *= vec3(1.) + (tone - .5) * vec3(.07, .04, -.02);
  alb *= mix(vec3(1.), vec3(1.03, .98, .93), smoothstep(.55, .8, fbm(pl * 1.3 + 9.)));
  // the marks
  float hit = 0.;
  for (int i = 0; i < 7; i++) {
    vec3 a = uSA[i], b = uSB[i], ba = b - a, pa = pl - a;
    float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.), wd = uSW[i] * (.3 + .7 * sin(PI * h));
    vec3 r = pa - ba * h; float d = length(r);
    float m = 1. - smoothstep(wd * .6, wd * 1.5 + fp * .9, d);
    if (m > 0.) {
      vec3 lat = normalize(cross(ba, nl));
      nl = normalize(nl - lat * sign(dot(r, lat)) * m * .85 * smoothstep(0., wd * 1.2, d));
      hit = max(hit, m * wd / (wd + fp * .5));
    }
  }
  rough = mix(rough, .5, hit); alb *= 1. + .45 * hit;

  vec3 n = normalize(uR * nl);
  float nv = clamp(dot(n, v), .001, 1.);
  vec3 R = reflect(-v, n), key;
  float blur = rough * rough * 3.2;
  vec3 E = envMap(R, blur, key);
  float ao = aoLocal(pl, nl0);
  float vis = softShadow(p + n * .04, ldir, 7., 26, 0.);
  E -= key * (1. - vis);
  vec3 F0 = vec3(.56, .57, .58) * alb;
  vec3 F = F0 + (vec3(1.) - F0) * pow(1. - nv, 5.) * (1. - rough);
  float lowDim = mix(1., .42, exp(-max(p.y, 0.) * .3) * smoothstep(.1, -.5, R.y));
  vec3 spec = E * F * mix(1., ao, .7) * lowDim;
  vec3 k2; vec3 irr = envMap(n, 1., k2);
  vec3 dif = irr * alb * (.05 + .22 * rough * rough) * ao * mix(1., vis, .6);
  return spec + dif;
}

float groundLight(vec3 g, vec3 ldir) {
  float sh = softShadow(g + vec3(0, .02, 0), ldir, 9., 56, 6.);
  float s = 0., w = 0.;
  for (int i = 0; i < 4; i++) { float h = .5 + 1.9 * float(i), q = pow(.6, float(i)); s += clamp(sdBolt(loc(g + vec3(0, h, 0))) / h, 0., 1.) * q; w += q; }
  float ao = s / w; ao = ao * ao;
  return uAmb * mix(.14, 1., ao) + (1. - uAmb) * sh * mix(.4, 1., ao);
}
vec4 overlay(float L) {
  L = max(L, 0.);
  if (L < 1.) return vec4(uTint * (1. - L), 1. - L);
  float a = .5 * (1. - exp((1. - L) * 2.4)); return vec4(vec3(1., .96, .86) * a, a);
}

void main() {
  vec2 fc = gl_FragCoord.xy + uJit, ndc = (fc - .5 * uRes) / (.5 * uRes.y);
  vec3 dir = normalize(uFwd + uRgt * ndc.x * uTan + uUp * ndc.y * uTan);
  vec3 fp = uCam + dir * (uFocus / dot(dir, uFwd));
  vec3 ro = uCam + (uRgt * uLens.x + uUp * uLens.y) * uAperture, rd = normalize(fp - ro);
  float pxA = 2. * uTan / uRes.y;
  gC = uT + uR * vec3(0, 0, -17.4);
  vec3 kc = uBA[0].xyz, kw; vec3 ku = boxU(kc, kw);
  vec3 ldir = normalize(kc + kw * uLamp.x * uBA[0].w * .9 + ku * uLamp.y * uBB[0].x * .9);

  float tg = (rd.y < -1e-4 && uSheet < .999) ? -ro.y / rd.y : 1e9, tb = -1.;
  vec2 sp = sph(ro, rd, gC, 25.5);
  if (sp.y > 0.) {
    float t = max(sp.x, 0.), tEnd = min(sp.y, tg);
    for (int i = 0; i < 160; i++) {
      float d = sdBolt(loc(ro + rd * t));
      if (d < .0007 + t * pxA * .3) { tb = t; break; }
      t += d;
      if (t > tEnd) break;
    }
  }
  float vig = (1. - uSheet) * (.2 * smoothstep(.7, 1.75, length(ndc * vec2(.78, 1.))) - .05 * dot(ndc, vec2(-.7, .7)));
  if (tb > 0.) {
    vec3 p = ro + rd * tb, pl = loc(p);
    float foot = tb * pxA;
    vec3 nl = calcNormal(pl, max(.0012, foot * .5));
    vec3 col = shadeSteel(p, pl, nl, -rd, foot, ldir);
    fragColor = vec4(sRGB(aces(col * 1.05 * uExpo)), 1.);
    return;
  }
  if (tg < 1e8) {
    vec3 g = ro + rd * tg;
    float far = exp(-tg / 900.);
    float L = groundLight(g, ldir);
    L = mix(1., L, far);
    float gr = fbm(vec3(g.xz * .7, 0.)) * .5 + vnoise(vec3(g.xz * 9., 1.)) * .3 + vnoise(vec3(g.xz * 38., 2.)) * .2;
    L *= 1. + (gr - .5) * .045;
    L *= 1. - vig;
    // on a dark floor nobody sees a shadow: there the lamp draws a pool of light, and the bolt stands dark in it
    if (uPool > 0.) { vec2 q = (g.xz - gC.xz) / vec2(34., 26.); L = 1. + uPool * L * exp(-dot(q, q)); }
    fragColor = overlay(L * uExpo);
    return;
  }
  fragColor = overlay(uPool > 0. ? 1. : (1. - vig) * uExpo);
}`;

/* ---------- light rigs: softboxes in a studio ---------- */
// dir, half width, half height, edge softness, colour. The first box is the key: it casts the shadow and follows the pointer.
const RIGS = {
  'Top left': { key: [[-0.52, 0.62, 0.59], 0.5, 0.34, 0.08, [4.4, 4.1, 3.7]], rest: [[[0.86, 0.16, 0.48], 0.33, 0.62, 0.12, [1.5, 1.55, 1.7]], [[0.05, 0.98, 0.1], 0.9, 0.9, 0.3, [0.5, 0.5, 0.52]], [[0.1, 0.12, 0.99], 0.7, 0.15, 0.1, [0.38, 0.37, 0.34]]], hor: 0.12, zen: 0.26, amb: 0.52 },
  Raking: { key: [[-0.93, 0.2, 0.31], 0.12, 0.62, 0.05, [5.4, 4.8, 3.9]], rest: [[[0.9, 0.5, 0.3], 0.4, 0.3, 0.2, [0.55, 0.6, 0.7]], [[0, 0.98, 0.15], 0.8, 0.8, 0.3, [0.3, 0.3, 0.3]], [[0.1, 0.1, 0.99], 0.7, 0.15, 0.1, [0.3, 0.29, 0.27]]], hor: 0.08, zen: 0.16, amb: 0.45 },
  Overhead: { key: [[0, 1, 0.12], 0.62, 0.62, 0.1, [4, 3.8, 3.5]], rest: [[[-0.9, 0.3, 0.3], 0.1, 0.6, 0.05, [1.4, 1.35, 1.25]], [[0.9, 0.3, 0.3], 0.1, 0.6, 0.05, [1.1, 1.3, 1.6]], [[0.1, 0.12, 0.99], 0.7, 0.15, 0.1, [0.3, 0.29, 0.27]]], hor: 0.1, zen: 0.15, amb: 0.56 },
  Behind: { key: [[0.35, 0.45, -0.82], 0.7, 0.45, 0.1, [4, 3.8, 3.5]], rest: [[[0, 0.35, 0.94], 0.8, 0.5, 0.25, [0.75, 0.74, 0.72]], [[-0.8, 0.2, 0.5], 0.08, 0.6, 0.05, [1.1, 1.2, 1.4]], [[0.1, 0.9, 0.2], 0.9, 0.9, 0.3, [0.4, 0.4, 0.4]]], hor: 0.1, zen: 0.2, amb: 0.5 },
  Split: { key: [[-0.8, 0.35, 0.5], 0.15, 0.7, 0.07, [3.6, 3.1, 2.5]], rest: [[[0.8, 0.35, 0.5], 0.15, 0.7, 0.07, [1.5, 2.3, 3.6]], [[0.05, 0.98, 0.1], 0.9, 0.9, 0.3, [0.4, 0.4, 0.42]], [[0.1, 0.12, 0.99], 0.7, 0.18, 0.12, [0.42, 0.4, 0.38]]], hor: 0.1, zen: 0.22, amb: 0.5 },
};

/* ---------- the four scenes ---------- */
// Camera: target, yaw and pitch (degrees), distance and the height in mm it frames at the target (a dolly zoom moves the first and keeps the second).
// Bolt: position, the direction its head points (az), stand (0 lying, 1 upright on its head), rest (1 on the floor, 0 floating at by), sheet (0 floor, 1 drawing), ap (how far the lens is open).
// side and rise: where the target stands in the picture, as a share of its width and height from the middle (so it holds in wide and in tall blocks).
// "from" is where a scene begins after the cut; the camera then rolls into "to". "drop" is the height in mm the bolt falls from.
const SCENES = {
  arrival: { tone: 'ground', light: null, ms: 1500, drop: 34, name: 'the bolt',
    to: { tx: 7.7, ty: 3.9, tz: -1.6, yaw: -10, pitch: 15, dist: 60, frame: 41, side: 0.185, rise: -0.125, bx: 14.5, bz: 6, by: 0, az: 58, stand: 0, rest: 1, sheet: 0, ap: 0.5, spin: 0 },
    from: { yaw: 6, pitch: 8, dist: 76, frame: 50, spin: -60 } },
  detail: { tone: 'ink', light: 'Split', ms: 1700, drop: 0, name: 'the thread',
    to: { tx: 22, ty: 4, tz: 0, yaw: -38, pitch: 27, dist: 30, frame: 17.5, side: 0, rise: -0.13, bx: 0, bz: 0, by: 0, az: 180, stand: 0, rest: 1, sheet: 0, ap: 0.5, spin: 0 },
    from: { tx: 38, yaw: -22, pitch: 17, spin: 150 } },
  measure: { tone: 'ground', light: 'Top left', ms: 1150, drop: 0, name: 'the size',
    to: { tx: 17.6, ty: 22, tz: 0, yaw: 0, pitch: 0, dist: 1500, frame: 42, side: 0, rise: 0.11, bx: 0, bz: 0, by: 22, az: 180, stand: 0, rest: 0, sheet: 1, ap: 0, spin: 0 },
    from: { yaw: -52, pitch: 26, dist: 40, frame: 36 } },
  take: { tone: 'accent', light: 'Behind', ms: 1500, drop: 44, name: 'the order',
    to: { tx: 0, ty: 22.5, tz: 0, yaw: -16, pitch: 9, dist: 210, frame: 57, side: 0.27, rise: 0.045, bx: 0, bz: 0, by: 0, az: 90, stand: 1, rest: 1, sheet: 0, ap: 0.35, spin: 30 },
    from: { yaw: 6, pitch: 4, dist: 150, frame: 66, spin: -60 } },
};
const ORDER = Object.keys(SCENES);
const KEYS = Object.keys(SCENES.arrival.to);
const BLINK = 95;          // how long the light is out between two scenes, in ms
const GRAVITY = 1500;      // mm per second per second: a heavy thing on a small table

export function mount(root, options = {}) {
  let o = { ground: '#b9850a', light: 'Top left', ...options };
  const $ = (s) => root.querySelector(s); const $$ = (s) => [...root.querySelectorAll(s)];
  const canvas = $('.mt-grand-launch__view'); const sheet = $('.mt-grand-launch__sheet'); const say = $('.mt-grand-launch__say'); const dark = $('.mt-grand-launch__dark');
  const dims = $('.mt-grand-launch__dims'); const stage = $('.mt-grand-launch__stage'); const cta = $('.mt-grand-launch__cta');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const sig = { signal: off.signal };
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });

  let scene = 'arrival'; let played = false;
  let pal = palette(hex2rgb('#b9850a'), {});
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgbOf = (css) => { if (!css) return null; probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#010203'; probe.fillStyle = css; if (probe.fillStyle === '#010203') return null; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; };
  const paper = () => ({ ground: pal.ground, ink: pal.ink, accent: pal.accent }[SCENES[scene].tone]);

  /* ----- the scene, animated ----- */
  let S = { ...SCENES.arrival.to };
  let spinNow = S.spin; let spinSpeed = 0; let spinDrag = false; let spinGoal = null;
  let tween = null; let hop = null; let shake = 0; let expo = 1; let cutAt = -1e9;
  const lamp = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 };
  let program = null; let frame = 0; let last = 0; let seen = false; let ready = false; let dead = false;
  let passes = 0; let passTotal = 0; let quality = 0.8; let moving = false; let dirty = true;
  const U = {}; const uni = (n) => (U[n] ??= gl.getUniformLocation(program, n));

  function build() {
    const make = (type, code) => { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); return s; };
    const vs = make(gl.VERTEX_SHADER, VERTEX); const fs = make(gl.FRAGMENT_SHADER, FRAGMENT);
    program = gl.createProgram(); gl.attachShader(program, vs); gl.attachShader(program, fs); gl.bindAttribLocation(program, 0, 'p'); gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false;
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(program);
    return true;
  }

  /* The bolt rests on the ground by two supports, the head and the tip, so its tilt follows how the hexagon is turned. */
  const points = (spin) => {
    const head = []; const tip = [];
    for (let k = 0; k < 6; k++) { const a = k * 60 * RAD; for (const z of [0.52, 4.46]) head.push([7.5 * Math.cos(a), 7.5 * Math.sin(a), z]); }
    for (let k = 0; k < 12; k++) { const a = k * 30 * RAD; head.push([5.85 * Math.cos(a), 5.85 * Math.sin(a), -0.42], [6.05 * Math.cos(a), 6.05 * Math.sin(a), 5.3]); tip.push([CREST * Math.cos(a), CREST * Math.sin(a), -39.2], [CREST * Math.cos(a), CREST * Math.sin(a), -34]); }
    return { head, tip, spin };
  };
  const basis = (A, az, stand, spin) => {
    const hz = [Math.cos((az + 90) * RAD), 0, Math.sin((az + 90) * RAD)];
    const r = add(mul([0, 1, 0], 1 - stand), mul(hz, stand));
    const y0 = norm(sub(r, mul(A, dot(r, A)))); const x0 = norm(cross(y0, A));
    const c = Math.cos(spin * RAD); const s = Math.sin(spin * RAD);
    return { x: add(mul(x0, c), mul(y0, s)), y: add(mul(x0, -s), mul(y0, c)), z: A };
  };
  const toWorld = (B, p) => [B.x[0] * p[0] + B.y[0] * p[1] + B.z[0] * p[2], B.x[1] * p[0] + B.y[1] * p[1] + B.z[1] * p[2], B.x[2] * p[0] + B.y[2] * p[1] + B.z[2] * p[2]];
  const lowest = (B, list) => Math.min(...list.map((p) => toWorld(B, p)[1]));
  const lyingA = (az, th) => [Math.cos(az * RAD) * Math.cos(th), Math.sin(th), Math.sin(az * RAD) * Math.cos(th)];
  function pose(s, spin) {
    const pts = points(spin);
    let th = 0;
    if (s.rest > 0.001 && s.stand < 0.999) {
      let lo = 0; let hi = 0.16;
      for (let i = 0; i < 16; i++) { th = (lo + hi) / 2; const B = basis(lyingA(s.az, th), s.az, 0, spin); if (lowest(B, pts.head) > lowest(B, pts.tip)) hi = th; else lo = th; }
      th = ((lo + hi) / 2) * s.rest;
    }
    const A = norm(add(mul(lyingA(s.az, th), 1 - s.stand), mul([0, -1, 0], s.stand)));
    const B = basis(A, s.az, s.stand, spin);
    const rest = -lowest(B, [...pts.head, ...pts.tip]);
    const y = lerp(s.by, rest, s.rest) + (hop ? hop.now : 0);
    return { B, T: [s.bx, y, s.bz] };
  }
  const camera = (s) => {
    const yaw = s.yaw * RAD; const pit = s.pitch * RAD;
    const back = [Math.sin(yaw) * Math.cos(pit), Math.sin(pit), Math.cos(yaw) * Math.cos(pit)];
    const fwd = mul(back, -1); const rgt = norm(cross(fwd, [0, 1, 0])); const up = cross(rgt, fwd);
    const fr = s.frame * Math.max(1, (1.35 + s.sheet * 0.3) / aspect); const jolt = shake * fr * 0.012; const now = performance.now();
    const side = s.side * Math.min(1, aspect / 1.5) + s.sheet * 0.09 * clamp((aspect - 1.7) / 1.2, 0, 1); // in a wide block the drawing makes room for its sentence
    const target = add([s.tx, s.ty, s.tz], add(mul(rgt, -side * fr * aspect + jolt * Math.sin(now * 0.09)), mul(up, -s.rise * fr + jolt * Math.cos(now * 0.13))));
    const pos = add(target, mul(back, s.dist));
    return { pos, fwd, rgt, up, tan: fr / (2 * s.dist), dist: s.dist };
  };

  /* ----- drawing ----- */
  const rigOf = () => RIGS[SCENES[scene].light || o.light] || RIGS['Top left'];
  function keyDir(rig) {
    const k = norm(rig.key[0]); const az = lamp.x * 24 * RAD; const el = lamp.y * 12 * RAD;
    const ca = Math.cos(az); const sa = Math.sin(az);
    const d = [k[0] * ca + k[2] * sa, k[1], -k[0] * sa + k[2] * ca];
    const hl = Math.hypot(d[0], d[2]); const e = clamp(Math.atan2(d[1], hl) + el, 0.12, 1.45);
    return [(d[0] / hl) * Math.cos(e), Math.sin(e), (d[2] / hl) * Math.cos(e)];
  }
  function uniforms(P, cam, w, h, pass) {
    const u1 = (n, v) => gl.uniform1f(uni(n), v); const u2 = (n, a, b) => gl.uniform2f(uni(n), a, b); const u3 = (n, v) => gl.uniform3f(uni(n), v[0], v[1], v[2]);
    const rig = rigOf(); const g = paper();
    u2('uRes', w, h); u2('uJit', pass.jx, pass.jy); u2('uLens', pass.lx, pass.ly); u2('uLamp', pass.kx, pass.ky);
    u1('uAperture', pass.aperture); u1('uFocus', cam.dist); u1('uTan', cam.tan); u1('uSheet', S.sheet); u1('uAmb', rig.amb); u1('uExpo', expo); u1('uPool', luminance(g) < 0.09 ? 0.2 : 0);
    u3('uCam', cam.pos); u3('uFwd', cam.fwd); u3('uRgt', cam.rgt); u3('uUp', cam.up); u3('uT', P.T);
    gl.uniformMatrix3fv(uni('uR'), false, new Float32Array([...P.B.x, ...P.B.y, ...P.B.z]));
    u3('uTint', g.map((v) => v ** 1.7 * 0.3)); u3('uBounce', g.map((v) => lerp(lin(v) * 0.42, lin(v) * 0.3 + 0.07, S.sheet)));
    u3('uHor', [rig.hor, rig.hor, rig.hor * 1.04]); u3('uZen', [rig.zen * 0.96, rig.zen, rig.zen * 1.08]);
    const boxes = [[keyDir(rig), ...rig.key.slice(1)], ...rig.rest]; const A = []; const B = []; const C = [];
    for (const b of boxes) { A.push(...norm(b[0]), b[1]); B.push(b[2], b[3], 0, 0); C.push(...b[4]); }
    gl.uniform4fv(uni('uBA[0]'), A); gl.uniform4fv(uni('uBB[0]'), B); gl.uniform3fv(uni('uBC[0]'), C);
    gl.uniform3fv(uni('uSA[0]'), MARKS.flatMap((m) => m.seg[0])); gl.uniform3fv(uni('uSB[0]'), MARKS.flatMap((m) => m.seg[1])); gl.uniform1fv(uni('uSW[0]'), MARKS.map((m) => m.w));
  }

  const GOLD = 2.39996; const lensAt = (i, n) => { const r = Math.sqrt((i + 0.5) / n); return [r * Math.cos(i * GOLD), r * Math.sin(i * GOLD)]; };
  const halton = (i, b) => { let f = 1; let r = 0; for (let k = i + 1; k > 0; k = Math.floor(k / b)) { f /= b; r += f * (k % b); } return r; };
  let aspect = 1.66;
  function size() {
    const r = boxOf(root); aspect = r.width / Math.max(1, r.height); const dpr = Math.min(devicePixelRatio || 1, 2);
    const cap = Math.sqrt(Math.min(1, 4.4e6 / (r.width * r.height * dpr * dpr)));
    const s = moving ? quality : Math.max(0.5, dpr * cap);
    const w = Math.max(2, Math.round(r.width * s)); const h = Math.max(2, Math.round(r.height * s));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); return [w, h];
  }
  function draw(pass) {
    const [w, h] = size(); const P = pose(S, spinNow); const cam = camera(S);
    uniforms(P, cam, w, h, pass);
    if (pass.n === 0) gl.disable(gl.BLEND); else { gl.enable(gl.BLEND); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); gl.blendColor(0, 0, 0, 1 / (pass.n + 1)); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return { P, cam };
  }
  const passFor = (n, total, motion) => {
    if (motion) return { n: 0, jx: 0, jy: 0, lx: 0, ly: 0, kx: 0, ky: 0, aperture: 0 };
    const l = lensAt(n, total); const j = n === 0 ? [0, 0] : [halton(n, 2) - 0.5, halton(n, 3) - 0.5];
    const k = lensAt((n * 7) % total, total);
    return { n, jx: j[0], jy: j[1], lx: l[0], ly: l[1], kx: k[0], ky: k[1], aperture: S.ap * (n === 0 ? 0 : 1) };
  };

  /* ----- the measures: three lines and three large numbers, drawn from the bolt itself ----- */
  const NS = 'http://www.w3.org/2000/svg';
  const el = (name, cls, parent) => { const e = document.createElementNS(NS, name); if (cls) e.setAttribute('class', cls); parent.appendChild(e); return e; };
  const project = (P, cam, w, h, local) => {
    const v = sub(add(toWorld(P.B, local), P.T), cam.pos); const z = dot(v, cam.fwd);
    return [w / 2 + (dot(v, cam.rgt) / (z * cam.tan)) * (h / 2), h / 2 - (dot(v, cam.up) / (z * cam.tan)) * (h / 2)];
  };
  const DIMS = [
    { a: [0, -10.4, 0], b: [0, -10.4, -40], from: [[0, -6.5, 0], [0, -4, -40]], text: '40', big: 0.115 },
    { a: [0, -6.5, HEAD + 3], b: [0, 6.5, HEAD + 3], from: [[0, -6.5, HEAD], [0, 6.5, HEAD]], text: '13', big: 0.062 },
    { a: [0, -4, -43], b: [0, 4, -43], from: [[0, -4, -40], [0, 4, -40]], text: '8', big: 0.062 },
  ].map((d, n) => {
    const g = el('g', 'mt-grand-launch__dim', dims); g.style.setProperty('--n', n);
    const paths = Array.from({ length: 5 }, () => { const p = el('path', '', g); p.setAttribute('pathLength', '1'); return p; });
    const label = el('text', '', g); label.textContent = d.text;
    return { ...d, g, paths, label };
  });
  function measure(c) {
    const { width: w, height: h } = boxOf(root); const { P, cam } = c;
    // only when the bolt is square on and still: turn it, and the measures wait until it lies flat again
    const on = scene === 'measure' && !tween && !spinDrag && Math.abs(spinNow - Math.round(spinNow / 60) * 60) < 1.2;
    if (on) {
      const box = `0 0 ${w} ${h}`; if (dims.getAttribute('viewBox') !== box) dims.setAttribute('viewBox', box);
      const q = (p) => project(P, cam, w, h, p); const f = (v) => v.toFixed(1);
      for (const d of DIMS) {
        const A = q(d.a); const B = q(d.b); const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; const ux = (B[0] - A[0]) / len; const uy = (B[1] - A[1]) / len; const flat = Math.abs(ux) > Math.abs(uy);
        d.paths[0].setAttribute('d', `M${f(A[0])} ${f(A[1])}L${f(B[0])} ${f(B[1])}`);
        [A, B].forEach((t, i) => {
          const s = q(d.from[i]); const gx = t[0] - s[0]; const gy = t[1] - s[1]; const gl2 = Math.hypot(gx, gy) || 1;
          d.paths[1 + i].setAttribute('d', `M${f(s[0] + (gx / gl2) * 6)} ${f(s[1] + (gy / gl2) * 6)}L${f(t[0] + (gx / gl2) * 10)} ${f(t[1] + (gy / gl2) * 10)}`);
          d.paths[3 + i].setAttribute('d', `M${f(t[0] - (uy + ux) * 9)} ${f(t[1] + (ux - uy) * 9)}L${f(t[0] + (uy + ux) * 9)} ${f(t[1] - (ux - uy) * 9)}`);
        });
        const size = clamp(w * d.big, 26, h * d.big * 1.55); d.label.setAttribute('font-size', f(size));
        const left = !flat && A[0] < w / 2;
        d.label.setAttribute('x', f((A[0] + B[0]) / 2 + (flat ? 0 : left ? -size * 0.32 : size * 0.32))); d.label.setAttribute('y', f((A[1] + B[1]) / 2 + (flat ? size * 0.98 : size * 0.35)));
        d.label.setAttribute('text-anchor', flat ? 'middle' : left ? 'end' : 'start');
      }
    }
    if (dims.classList.contains('is-on') !== on) dims.classList.toggle('is-on', on);
  }

  /* ----- the loop: low resolution while anything moves, then the picture builds itself up and the loop stops ----- */
  const out = (p) => 1 - (1 - p) ** 4;
  function tick(t) {
    frame = 0; if (dead) return;
    const dt = Math.min(0.05, Math.max(0, t - last) / 1000 || 0.016); last = t;
    let busy = dirty; dirty = false;
    if (tween) {
      const p = clamp((t - tween.t0) / tween.ms, 0, 1); const e = tween.zoom ? (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2) : out(p); const { from, to } = tween;
      for (const k of KEYS) S[k] = k === 'dist' || k === 'frame' ? Math.exp(lerp(Math.log(from[k]), Math.log(to[k]), e)) : lerp(from[k], to[k], e);
      if (!spinDrag && spinGoal === null) spinNow = S.spin;
      if (p >= 1) { S = { ...to }; tween = null; }
      busy = true;
    }
    if (hop) {
      hop.v -= GRAVITY * dt; hop.now += hop.v * dt; busy = true;
      if (hop.now <= 0) { hop.now = 0; if (hop.v < -90) { shake = Math.max(shake, Math.min(1, -hop.v / 300)); hop.v *= -0.26; } else hop = null; }
    }
    if (shake > 0.01) { shake *= 0.86 ** (dt * 60); busy = true; } else shake = 0;
    const lit = t - cutAt - BLINK; expo = lit > 0 && lit < 700 ? 1 + 1.1 * Math.exp(-lit / 110) : 1; if (lit < 700) busy = true;
    // the bolt turns like a heavy ratchet: it is flung, slows, and settles on the nearest flat
    if (spinDrag) busy = true;
    else if (spinGoal !== null) {
      const k = 1100; const c = 2 * Math.sqrt(k) * 0.55; for (let left = dt; left > 0; left -= 0.004) { const s = Math.min(left, 0.004); spinSpeed += ((spinGoal - spinNow) * k - spinSpeed * c) * s; spinNow += spinSpeed * s; }
      if (Math.abs(spinGoal - spinNow) < 0.05 && Math.abs(spinSpeed) < 4) { spinNow = spinGoal; spinSpeed = 0; spinGoal = null; } else busy = true;
    }
    lamp.vx += ((lamp.tx - lamp.x) * 60 - lamp.vx * 9) * dt; lamp.vy += ((lamp.ty - lamp.y) * 60 - lamp.vy * 9) * dt; lamp.x += lamp.vx * dt; lamp.y += lamp.vy * dt;
    if (Math.abs(lamp.tx - lamp.x) > 0.002 || Math.abs(lamp.ty - lamp.y) > 0.002 || Math.abs(lamp.vx) > 0.01 || Math.abs(lamp.vy) > 0.01) busy = true;
    if (busy) {
      moving = true; passes = 0; passTotal = 0; measure(draw(passFor(0, 1, true)));
      const ms = dt * 1000; if (ms > 22 && quality > 0.34) quality *= 0.93; else if (ms < 15.5 && quality < 0.85) quality *= 1.015;
    } else {
      if (moving) { moving = false; passes = 0; passTotal = S.ap > 0.05 ? 14 : 6; }
      if (passes < passTotal) { measure(draw(passFor(passes, passTotal, false))); passes++; }
    }
    frame = seen && (busy || passes < passTotal) ? requestAnimationFrame(tick) : 0;
  }
  function run() { if (ready && !frame && seen && !dead) { last = performance.now(); frame = requestAnimationFrame(tick); } }
  const poke = () => { dirty = true; run(); };

  /* ----- from scene to scene: the light goes out, the next scene is set in the dark, the light comes on ----- */
  function paint() { const s = root.style; const hex = (c) => rgb2hex(c); s.setProperty('--ground', hex(pal.ground)); s.setProperty('--ink', hex(pal.ink)); s.setProperty('--accent', hex(pal.accent)); s.setProperty('--on-accent', hex(pal.on)); sheet.style.backgroundColor = hex(paper()); }
  function show(next, still) {
    const was = scene; scene = next; const c = SCENES[next];
    root.dataset.view = next; root.dataset.tone = c.tone; paint();
    for (const e of $$('[data-for]')) { const on = e.dataset.for === next; e.toggleAttribute('inert', !on); e.setAttribute('aria-hidden', String(!on)); }
    for (const k of $$('.mt-grand-launch__key')) if (k.dataset.go === next) k.setAttribute('aria-current', 'step'); else k.removeAttribute('aria-current');
    spinGoal = null; spinSpeed = 0; hop = null; tween = null; shake = 0;
    if (still || calm.matches) { S = { ...c.to }; spinNow = c.to.spin; expo = 1; cutAt = -1e9; } else {
      const now = performance.now(); cutAt = now;
      S = { ...c.to, ...c.from }; spinNow = S.spin; tween = { t0: now + BLINK, ms: c.ms, from: { ...S }, to: c.to, zoom: next === 'measure' };
      if (c.drop) hop = { now: c.drop, v: 0 };
      dark.animate([{ opacity: 1 }, { opacity: 1 }], { duration: BLINK });
      if (was === next) for (const e of $$(`[data-for="${next}"]`)) e.getAnimations().forEach((a) => { a.currentTime = 0; a.play(); });
    }
    fitAll(); poke();
  }
  function go(next) { show(next, false); say.textContent = `Scene ${ORDER.indexOf(next) + 1} of 4: ${SCENES[next].name}.`; }
  const onward = () => go(ORDER[(ORDER.indexOf(scene) + 1) % 4]);

  function look() {
    const cs = getComputedStyle(root); const tk = (n) => rgbOf(cs.getPropertyValue(n).trim());
    pal = palette(tk('--mt-surface') || rgbOf(o.ground) || hex2rgb('#b9850a'), { ink: tk('--mt-ink'), accent: tk('--mt-accent') });
    paint(); fitAll(); poke();
  }

  /* ----- words: as large as the box allows, whatever the length ----- */
  function fitAll() {
    const { width: w, height: h } = boxOf(root); if (w < 10) return;
    const pad = Math.max(18, w * 0.032); const wide = w - pad * 2; const small = w < 700;
    const room = { arrival: [wide, h * (small ? 0.36 : 0.6)], detail: [wide, h * (small ? 0.24 : 0.36)], take: [small ? wide : w * 0.62, h * (small ? 0.3 : 0.52)] };
    for (const e of $$('.mt-grand-launch__head')) {
      const [bw, bh] = room[e.dataset.for]; e.style.width = `${bw}px`; let lo = 10; let hi = Math.min(h * 1.2, 620);
      for (let i = 0; i < 11; i++) { const m = (lo + hi) / 2; e.style.fontSize = `${m}px`; if (e.scrollWidth <= bw + 1 && e.scrollHeight <= bh) lo = m; else hi = m; }
      e.style.fontSize = `${lo}px`;
    }
  }

  /* ----- pointer and keys: drag turns the bolt, a click goes on, the lamp follows the pointer ----- */
  let drag = null;
  stage.addEventListener('pointermove', (e) => {
    const r = root.getBoundingClientRect();
    if (drag) {
      const dt = Math.max(8, e.timeStamp - drag.t); const dx = e.clientX - drag.x; drag.x = e.clientX; drag.t = e.timeStamp;
      drag.v = lerp(drag.v, (dx * 0.42 * 1000) / dt, 0.35); if (spinDrag || Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 5) { if (!spinDrag) { spinDrag = true; spinGoal = null; spinSpeed = 0; stage.classList.add('is-turning'); } spinNow += dx * 0.42; }
    }
    if (!calm.matches) { lamp.tx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); lamp.ty = -clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1); }
    poke();
  }, sig);
  stage.addEventListener('pointerdown', (e) => { if (e.button) return; stage.setPointerCapture(e.pointerId); drag = { x: e.clientX, x0: e.clientX, y0: e.clientY, v: 0, t: e.timeStamp }; }, sig);
  const turnTo = (goal) => { spinGoal = goal; spinDrag = false; poke(); };
  const release = (e) => {
    if (!drag) return; const v = drag.v; drag = null; stage.classList.remove('is-turning');
    if (!spinDrag) { if (e.type === 'pointerup') onward(); return; }
    spinDrag = false; spinSpeed = clamp(v, -900, 900); turnTo(Math.round((spinNow + spinSpeed * 0.16 - S.spin) / 60) * 60 + S.spin);
  };
  stage.addEventListener('pointerup', release, sig); stage.addEventListener('pointercancel', release, sig);
  stage.addEventListener('pointerleave', () => { if (!drag) { lamp.tx = 0; lamp.ty = 0; poke(); } }, sig);
  const flat = (by) => turnTo((spinGoal ?? Math.round((spinNow - S.spin) / 60) * 60 + S.spin) + by);
  stage.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) onward(); return; }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault(); flat(e.key === 'ArrowRight' ? 60 : -60); say.textContent = 'Turned one flat.';
  }, sig);
  for (const b of $$('.mt-grand-launch__key')) b.addEventListener('click', () => go(b.dataset.go), sig);
  // the button strikes the bolt: it jumps, spins once and lands
  let asked = 0;
  cta.addEventListener('click', () => {
    cta.classList.add('is-down'); clearTimeout(asked); asked = setTimeout(() => cta.classList.remove('is-down'), 180); say.textContent = 'Sample button. Nothing is sent.';
    if (calm.matches) { flat(60); return; } hop = { now: 0.01, v: 210 }; flat(360);
  }, sig);

  /* ----- start ----- */
  const resize = new ResizeObserver(() => { fitAll(); poke(); });
  const sight = new IntersectionObserver(([e]) => {
    seen = e.isIntersecting; if (!seen) return;
    if (!played) { played = true; show(scene, false); } else poke();
  }, { threshold: 0.05 });
  document.fonts?.ready.then(() => { if (!dead) fitAll(); });
  document.fonts?.addEventListener?.('loadingdone', () => { if (!dead) fitAll(); }, sig);
  if (gl && build()) ready = true; else root.dataset.gl = 'off';
  show('arrival', true); look(); resize.observe(root); sight.observe(root);

  // Somebody who changes the words of a later scene wants to see that scene; putting the words back leads to the first one again.
  const PLACE = { title: 'arrival', text: 'arrival', detail: 'detail', last: 'take', action: 'take' };
  const read = () => Object.fromEntries(Object.keys(PLACE).map((k) => [k, $(`[data-text="${k}"]`)?.textContent ?? '']));
  const first = read(); let said = first;

  return {
    update(next) {
      o = { ...o, ...next }; look();
      const now = read(); const changed = Object.keys(PLACE).filter((k) => now[k] !== said[k]); said = now;
      if (changed.length === 1) show(now[changed[0]] === first[changed[0]] ? 'arrival' : PLACE[changed[0]], true);
    },
    replay() { show('arrival', false); },
    destroy() {
      dead = true; off.abort(); resize.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); clearTimeout(asked);
      for (const e of $$('[data-for]')) { e.removeAttribute('inert'); e.removeAttribute('aria-hidden'); }
      for (const k of $$('.mt-grand-launch__key')) if (k.dataset.go === 'arrival') k.setAttribute('aria-current', 'step'); else k.removeAttribute('aria-current');
      for (const e of $$('.mt-grand-launch__head')) { e.style.fontSize = ''; e.style.width = ''; }
      for (const n of ['--ground', '--ink', '--accent', '--on-accent']) root.style.removeProperty(n);
      dims.replaceChildren(); dims.classList.remove('is-on'); dims.removeAttribute('viewBox'); cta.classList.remove('is-down'); stage.classList.remove('is-turning');
      root.dataset.view = 'arrival'; root.dataset.tone = 'ground'; root.dataset.gl = 'on'; sheet.style.backgroundColor = ''; say.textContent = '';
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh);
    },
  };
}
