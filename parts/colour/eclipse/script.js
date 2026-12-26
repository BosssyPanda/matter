// Eclipse. One fragment shader draws the sky, the sun, a corona with real structure and a moon with craters that is lit like a moon.
// The moon is the switch: its distance from the sun (in sun radii) is the one state; colours, sky and page all come from it.
const RM = 1.04;                 // moon radius in sun radii: a little larger, so that totality exists
const DEND = 0.1;               // where the moon stops: a hair off centre, so the last bead of the sun stays
const D0 = 3.0;                  // where the moon waits by day
const TILT = 0.25;               // the sun's equator, radians

const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
/** The size in the layout, also while the block around it flies in or turns. */
const boxOf = (el) => { const c = getComputedStyle(el); return { w: parseFloat(c.width) || el.offsetWidth, h: parseFloat(c.height) || el.offsetHeight }; };

// ---- colour: the same oklab mixes as the page tokens, so the sky and the page are one thing ----
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hexRgb = (s, fb) => { const m = /#?([0-9a-f]{6})\b/i.exec(String(s || '')); const n = parseInt(m ? m[1] : fb, 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(toLin); };
const toLab = ([r, g, b]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const fromLab = ([L, a, b]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => clamp(v, 0, 1.4));
};
const REF_DAY = hexRgb('F2B63D', 'F2B63D');
const norm = (c) => { const m = Math.max(...c, 1e-6); return c.map((v) => v / m); };
const mixLab = (A, B, t) => A.map((v, i) => lerp(v, B[i], t));

// ---- geometry: how much of the sun the moon covers ----
const lens = (d) => {
  if (d >= 1 + RM) return 0;
  if (d <= RM - 1) return 1;
  const a = Math.acos((d * d + 1 - RM * RM) / (2 * d)), b = Math.acos((d * d + RM * RM - 1) / (2 * d * RM));
  return (a + RM * RM * b - 0.5 * Math.sqrt((-d + 1 + RM) * (d + 1 - RM) * (d - 1 + RM) * (d + 1 + RM))) / Math.PI;
};
const CEND = lens(DEND);
const pOfD = (d) => clamp(lens(d) / CEND);
const dOfP = (p) => {
  if (p <= 0) return D0;
  if (p >= 1) return DEND;
  let lo = DEND, hi = 1 + RM;
  for (let i = 0; i < 32; i++) { const m = (lo + hi) / 2; if (lens(m) / CEND > p) lo = m; else hi = m; }
  return (lo + hi) / 2;
};
const slope = (d) => (38 * Math.PI / 180) * (1 - smooth(0.12, 0.9, d));   // the moon comes in from the left and drops a little at the end

// ---- the moon's face: craters splat into a height field, then normals ----
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
function* moonFace(size, done) {
  const rnd = seeded(23), h = new Float32Array(size * size), alb = new Float32Array(size * size);
  const lat = new Float32Array(17 * 17); for (let i = 0; i < lat.length; i++) lat[i] = rnd();
  const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy); const g = (i, j) => lat[((j & 15) * 17) + (i & 15)]; return lerp(lerp(g(xi, yi), g(xi + 1, yi), u), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), u), v); };
  const seas = [[0.33, 0.36, 0.2, 0.3], [0.64, 0.3, 0.13, 0.24], [0.56, 0.63, 0.17, 0.3], [0.3, 0.7, 0.11, 0.2]];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size; let a = 0.93 - 0.05 * vn(u * 5, v * 5);
      for (const [cx, cy, r, dp] of seas) { const q = Math.hypot(u - cx + 0.03 * (vn(u * 9, v * 9) - 0.5), v - cy) / r; a -= dp * Math.exp(-q * q * 1.7); }
      alb[y * size + x] = a;
    }
    if (y % 24 === 0) yield;
  }
  for (let k = 0; k < 46; k++) {
    const rad = size * (0.006 + 0.02 * rnd() ** 1.6), a = rnd() * 6.2832, rr = Math.sqrt(rnd()) * 0.5 * size * 0.98;
    const cx = size / 2 + Math.cos(a) * rr, cy = size / 2 + Math.sin(a) * rr, depth = rad * 0.5, reach = Math.ceil(rad * 1.9);
    for (let y = Math.max(1, Math.floor(cy - reach)); y < Math.min(size - 1, cy + reach); y++) {
      for (let x = Math.max(1, Math.floor(cx - reach)); x < Math.min(size - 1, cx + reach); x++) {
        const t = Math.hypot(x - cx, y - cy) / rad; let dh = 0;
        if (t < 0.9) dh = -depth * (1 - (t / 0.9) ** 2); else dh = depth * 0.55 * Math.exp(-(((t - 1.0) / 0.13) ** 2));
        h[y * size + x] += dh;
      }
    }
    if (k % 6 === 0) yield;
  }
  const px = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x, xl = x > 0 ? i - 1 : i, xr = x < size - 1 ? i + 1 : i, yu = y > 0 ? i - size : i, yd = y < size - 1 ? i + size : i;
      px[i * 4] = clamp((h[xr] - h[xl]) * 0.3, -1, 1) * 127.5 + 127.5; px[i * 4 + 1] = clamp((h[yd] - h[yu]) * 0.3, -1, 1) * 127.5 + 127.5;
      px[i * 4 + 2] = clamp(alb[i]) * 255; px[i * 4 + 3] = 255;
    }
    if (y % 24 === 0) yield;
  }
  done(px, size);
}

// ---- the shader ----
const VS = `#version 300 es
void main(){ vec2 v = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(v * 2. - 1., 0., 1.); }`;
const FS = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 uRes, uS, uM, uBdir;
uniform float uDpr, uR, uRm, uF, uK, uInt, uBead, uStar, uHy, uTilt, uDay, uOutline, uGhostA;
uniform vec3 uGhost, uHillFar, uHillNear, uZen, uHor, uSunC, uAmbC, uMoonLight, uL, uTintIn;
uniform sampler2D uMoonT;

float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float pnoise(vec2 p, float per){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  float a = hash(i), b = hash(i + vec2(1., 0.)), c = hash(i + vec2(0., 1.)), d = hash(i + vec2(1., 1.));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float ad(float a, float b){ return mod(a - b + 3.14159265, 6.2831853) - 3.14159265; }
float rays(float th, float rr, float per, float len){ return pnoise(vec2(cos(th), sin(th)) * (per / 6.2831853) + vec2(.6, .8) * (rr / len) + 17., 0.); }
// filaments that stay equally fine however far out they are: every doubling of the distance has twice as many
float silk(float th, float rr, float per, float len){ float l = log2(rr), i = floor(l); return mix(rays(th, rr, per * exp2(i), len), rays(th, rr, per * exp2(i + 1.), len), smoothstep(0., 1., l - i)); }
float st(float e, float c, float w0, float amp, float k, float rr, float bend){
  float d = ad(e, c + bend * (1. - 1. / rr));
  float w = w0 * (1.6 * exp(-(rr - 1.) * .55) + .12);     // a helmet: wide at its base, sides drawing in, running out to a point
  return amp * exp(-d * d / (w * w)) * 2.3 / pow(rr, k) * smoothstep(1., 1.1, rr);
}
// the crown, in sun radii: a thin white ring at the limb, half as bright within a quarter radius, then a long soft fall. Everything is made of fine filaments that bend.
vec3 corona(vec2 q){
  float rr = max(length(q), 1.), th = atan(q.y, q.x), e = ad(th, uTilt), ea = abs(sin(e)), x = rr - 1.;
  float bend = (1. - 1. / rr) * sin(2. * e);   // from the poles, filaments lean out towards the equator
  float ths = th + .62 * bend;
  float B = 12. * exp(-x * 20.) + 2.2 * exp(-x * 4.2) * mix(1., .7, pow(ea, 1.2)) + .5 * exp(-x * 1.1) * mix(1., .22, pow(ea, 1.1));
  float S = st(e, .04, .22, 1.3, 1.5, rr, .10) + st(e, 3.02, .26, 1.5, 1.45, rr, -.14) + st(e, .62, .12, .6, 1.9, rr, .35)
          + st(e, -.58, .11, .55, 2., rr, -.3) + st(e, 2.45, .11, .6, 1.9, rr, -.38) + st(e, -2.6, .12, .7, 1.8, rr, .3);
  float wide = rays(ths, rr, 46., 5.), f1 = silk(ths, rr, 150., 3.4), f2 = silk(ths, rr, 330., 2.4);
  float pol = pow(ea, 2.5) * exp(-x * 1.9) * 1.1 * (.45 + 1.5 * f1 * f1);
  // the crown is one smooth light; the silk in it is only a little brighter and darker, more so further out
  float c = mix(.10, .46, smoothstep(1.02, 2.6, rr));
  float m = max(.4, 1. + c * (.9 * (2. * wide - 1.) + .95 * (2. * f1 - 1.) + .6 * (2. * f2 - 1.)));
  float lobes = .72 + .6 * pnoise(vec2(cos(th), sin(th)) * 1.15 + 5., 0.);
  vec3 tint = mix(uTintIn, vec3(.84, .91, 1.), smoothstep(1.3, 4.5, rr));
  return tint * (B + S + pol) * m * lobes;
}
// the thin red rim and two small flames of the sun's own atmosphere, seen only for a moment at the edge
vec3 rim(vec2 q){
  float rr = length(q), th = atan(q.y, q.x), x = rr - 1.;
  float ring = exp(-max(x, 0.) * 85.) * step(0., x + .004);
  float a1 = ad(th, uTilt - 1.02), a2 = ad(th, uTilt - 1.62);
  float p1 = step(abs(a1), .13) * step(x, .13 * sqrt(max(1. - (a1 / .13) * (a1 / .13), 0.))) * (.6 + .4 * pnoise(vec2(cos(th), sin(th)) * 40. + rr * 30., 0.));
  float p2 = step(abs(a2), .07) * step(x, .08 * sqrt(max(1. - (a2 / .07) * (a2 / .07), 0.))) * step(0., x);
  return vec3(2.4, .32, .4) * (ring * .8 + p1 * 1.2 + p2 * 1.4);
}
vec3 moonFace(vec2 mq, float mr){
  float nz = sqrt(max(1. - mr * mr, .0004));
  vec4 t = texture(uMoonT, mq * .5 + .5);
  float lit0 = max(dot(normalize(vec3(mq, nz)), uL), 0.);
  float wt = 1. - smoothstep(.12, .42, lit0);          // craters show only along the border of light and shade
  vec3 n = normalize(vec3(mq + (t.rg * 2. - 1.) * .7 * wt, nz));
  float lit = max(dot(n, uL), 0.);
  float ls = clamp(lit / (lit + max(n.z, 0.) + .03) * 2.1, 0., 1.);
  float s = clamp((.9 - t.b) * 3.5, 0., 1.);
  vec3 alb = mix(vec3(.95, .9, .78), vec3(.62, .62, .64), s);
  vec3 c = mix(uAmbC, alb * uMoonLight, ls);
  return mix(c, vec3(0.), smoothstep(.955, .995, mr) * uOutline);
}
const float TX[6] = float[6](.44, .465, .62, .645, .9, .925);
float farY(float x){ return uHy - uRes.y * .05 + uRes.y * .028 * (sin(x / uRes.x * 2.6 + 4.) * .5 + sin(x / uRes.x * 6.1 + 1.) * .3) + pnoise(vec2(x * .012, 3.), 0.) * uRes.y * .03 + pnoise(vec2(x * .07, 9.), 0.) * 3.; }
float nearY(float x){ return uHy + uRes.y * .01 * (sin(x / uRes.x * 3.1 + .7) * .5 + sin(x / uRes.x * 7.3 + 2.1) * .3) + pnoise(vec2(x * .02, 1.), 0.) * uRes.y * .022 + pnoise(vec2(x * .12, 5.), 0.) * 2.5 + pnoise(vec2(x * .5, 7.), 0.) * .8; }
vec3 shoulder(vec3 x){ vec3 hi = .9 + .1 * (1. - exp(-(max(x, .9) - .9) / .1)); return mix(x, hi, step(.9, x)); }
vec3 encode(vec3 c){ c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }

void main(){
  vec2 px = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  vec2 q = (px - uS) / uR; float r = length(q);
  float tv = clamp(px.y / uHy, 0., 1.);
  vec3 col = mix(uZen, uHor, pow(tv, 2.6));
  col = mix(col, uHor, .45 * pow(tv, 12.));
  // sun's halo (day) and the crown
  float rs = max(r - 1., 0.);
  col += uSunC * uF * (.34 / (1. + rs * rs * 7.) + .12 / (1. + rs * rs * 1.2)) * .5;
  vec3 cor = corona(q);
  vec3 cd = pow(1. - exp(-cor), vec3(1.35)) * uK * uInt;
  vec3 rm = rim(q) * smoothstep(.55, 1., uK) * uInt;
  col += cd + rm * (1. - cd);
  // a few stars, only when the sky is dark and the crown has not washed them out
  vec2 sc = floor(px / 150.); float hs = hash(sc + 3.7);
  if (hs > .78) {
    vec2 sp = (sc + vec2(hash(sc + 1.1), hash(sc + 2.2))) * 150.; float dd = length(px - sp); float br = (hs - .78) * 4.5;
    col += vec3(.86, .92, 1.) * br * br * 1.6 * exp(-dd * dd / 1.4) * uStar * uInt * (1. - clamp(dot(cd, vec3(.33)) * 3., 0., 1.)) * (1. - pow(tv, 3.));
  }
  float gd = (length(px - uGhost.xy) - uGhost.z);
  col = col * (1. + .06 * uGhostA * (1. - smoothstep(-.7, .7, gd))) + .008 * uGhostA * (1. - smoothstep(-.7, .7, gd));
  // the sun's disc, minus the moon
  float sunA = 1. - smoothstep(-.5, .5, (r - 1.) * uR);
  vec3 sunCol = uSunC * (.5 + .5 * sqrt(max(1. - r * r, 0.))) * mix(vec3(1.), mix(vec3(1., .78, .5), vec3(1.), uK), smoothstep(.4, 1., r)) * mix(1.7, 5., uK);
  col = mix(col, sunCol, sunA);
  // the moon
  vec2 mq = (px - uM) / uRm; float mr = length(mq);
  float moonA = 1. - smoothstep(-.5, .5, (mr - 1.) * uRm);
  if (moonA > 0.) {
    vec3 mc = moonFace(mq, min(mr, .999)) + cd * .003 * (1. - uDay);
    col = mix(col, mc, moonA);
  }
  // the last bead: a hot point at the edge where the sun still shows, with a small bloom
  vec2 bp = uS + uBdir * uR * .965; float bd = length(px - bp) / uR;
  float bead = exp(-(bd / .026) * (bd / .026)) * 7. + .55 / pow(1. + (bd / .13) * (bd / .13), 1.3) + .008 / (1. + (bd / .9) * (bd / .9));
  vec2 bv = (px - bp) / uR; float ca = .52, cs = sin(ca), cc = cos(ca); vec2 bu = vec2(bv.x * cc + bv.y * cs, -bv.x * cs + bv.y * cc);
  float spike = exp(-abs(bu.x) / .22) * exp(-(bu.y / .007) * (bu.y / .007)) + exp(-abs(bu.y) / .22) * exp(-(bu.x / .007) * (bu.x / .007));
  col += vec3(1., .95, .86) * (bead + spike * .9 * (1. - moonA)) * uBead * uInt;
  // the land: far hills in haze, near hills, a few small trees and a pole for scale; light comes from the sun's side
  float yf = farY(px.x), yn = nearY(px.x), sg = clamp((uS.x - px.x) / (uRes.x * .35), -1., 1.), pxs = uRes.y * .05;
  float shF = clamp((farY(px.x + 14.) - farY(px.x - 14.)) * .22 * sg, -1., 1.) * exp(-(px.y - yf) / pxs);
  vec3 farC = mix(uHillFar * (1. + .32 * shF * uDay), uHor, .2 + .55 * smoothstep(yf, yf + uRes.y * .06, px.y));
  col = mix(col, farC, smoothstep(yf - .7, yf + .7, px.y));
  float tr = 0.;
  for (int i = 0; i < 6; i++) {
    float tx = TX[i] * uRes.x, hh = uRes.y * (.017 + .016 * hash(vec2(float(i), 3.))), u = nearY(tx) - px.y;
    if (u > 0. && u < hh) { float wd = hh * .2 * (1. - u / hh) * (.78 + .22 * sin(u / hh * 17.)) + .35; tr = max(tr, 1. - smoothstep(wd - .4, wd + .4, abs(px.x - tx))); }
  }
  float pxp = .78 * uRes.x, up = nearY(pxp) - px.y, ph = uRes.y * .07;
  if (up > 0. && up < ph) { tr = max(tr, (1. - smoothstep(.5, 1.1, abs(px.x - pxp))) + (1. - smoothstep(.5, 1., abs(up - ph * .86))) * (1. - smoothstep(ph * .08, ph * .1, abs(px.x - pxp)))); }
  float shN = clamp((nearY(px.x + 14.) - nearY(px.x - 14.)) * .22 * sg, -1., 1.) * exp(-(px.y - yn) / (pxs * .8));
  vec3 nearC = uHillNear * (1. + .3 * shN * uDay);
  col = mix(col, uHillNear * .7, clamp(tr, 0., 1.));
  col = mix(col, nearC, smoothstep(yn - .7, yn + .7, px.y));
  vec3 o = encode(shoulder(col));
  vec3 nA = vec3(hash(gl_FragCoord.xy), hash(gl_FragCoord.xy + 17.3), hash(gl_FragCoord.xy + 41.1));
  vec3 nB = vec3(hash(gl_FragCoord.xy * 1.37 + 5.1), hash(gl_FragCoord.xy * 1.91 + 9.7), hash(gl_FragCoord.xy * .83 + 23.9));
  fragColor = vec4(o + (nA + nB - 1.) / 255., 1.);
}`;

export function mount(root, options = {}) {
  let o = { eclipse: 100, ...options };
  const $ = (s) => root.querySelector(`.mt-eclipse__${s}`);
  const moonBtn = $('moon'), guides = $('guides'), arrows = $('arrows'), status = $('sr');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas'); canvas.className = 'mt-eclipse__sky'; canvas.setAttribute('aria-hidden', 'true');
  root.insertBefore(canvas, root.firstChild);
  let gl = null, prog = null, U = {}, tex = null, lose = null;
  let W = 0, H = 0, R = 60, Sx = 0, Sy = 0, hy = 0, dpr = 1;
  let d = dOfP(clamp(Number(o.eclipse) / 100)), dv = 0, dTarget = d, said = Math.round(pOfD(d) * 100);
  let drag = null, userDriven = false, raf = 0, last = 0, visible = true, intro = reduce.matches ? 1 : 0, dirty = true, lastSide = d < 1.54, announced = '';
  let colors = { day: [0.89, 0.46, 0.05], dusk: [0.33, 0.07, 0.013], night: [0.002, 0.003, 0.0045] };
  let pump = 0, hoverAmt = 0, hoverT = 0;

  const readColors = () => {
    const cs = getComputedStyle(root);
    colors = { day: hexRgb(cs.getPropertyValue('--day'), 'F2B63D'), dusk: hexRgb(cs.getPropertyValue('--dusk'), '9C4A1E'), night: hexRgb(cs.getPropertyValue('--night'), '06080E') };
  };
  const bgLab = (p) => { const D = toLab(colors.day), C = toLab(colors.dusk), N = toLab(colors.night); return p <= 0.5 ? mixLab(D, C, p * 2) : mixLab(C, N, (p - 0.5) * 2); };
  const geom = (dd) => { const al = slope(dd); return { mx: Sx - R * dd * Math.cos(al), my: Sy + R * dd * Math.sin(al), al }; };

  // ---- WebGL ----
  const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const setup = () => {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    lose = gl.getExtension('WEBGL_lose_context');
    const vs = compile(gl.VERTEX_SHADER, VS), fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return false;
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    for (const n of ['uRes', 'uS', 'uM', 'uBdir', 'uDpr', 'uR', 'uRm', 'uF', 'uK', 'uInt', 'uBead', 'uStar', 'uHy', 'uTilt', 'uDay', 'uOutline', 'uGhostA', 'uGhost', 'uHillFar', 'uHillNear', 'uZen', 'uHor', 'uSunC', 'uAmbC', 'uMoonLight', 'uL', 'uTintIn', 'uMoonT']) U[n] = gl.getUniformLocation(prog, n);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 190, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U.uMoonT, 0);
    return true;
  };
  const gen = moonFace(512, (px, size) => {
    if (!gl) return;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    dirty = true; kick();
  });
  const pumpFace = () => { pump = 0; const t0 = performance.now(); while (performance.now() - t0 < 4) { if (gen.next().done) return; } pump = requestAnimationFrame(pumpFace); };

  // ---- one picture of the present state ----
  const draw = () => {
    if (!gl || !W) return;
    const p = pOfD(d), f = 1 - lens(d), g0 = geom(d), al = g0.al;
    const side = pOfD(dTarget) > 0.5 ? -1 : 1, mx = g0.mx + 6 * hoverAmt * side, my = g0.my;
    const bg = bgLab(p), N = toLab(colors.night), Cc = toLab(colors.dusk);
    const zen = fromLab(mixLab(bg, N, 0.85 * smooth(0.05, 0.85, p)));
    const dl = toLab(colors.day), rl = toLab(REF_DAY);
    const glow = [Cc[0] + 0.1 + (dl[0] - rl[0]) * 0.3, Cc[1] * 1.1 + (dl[1] - rl[1]) * 0.3, Cc[2] * 1.1 + (dl[2] - rl[2]) * 0.3];
    const dn = norm(colors.day), rn = norm(REF_DAY), sun = [1, 0.96, 0.88].map((v, i) => clamp(v + (dn[i] - rn[i]) * 0.15, 0, 1.2)), tin = [1, 0.94, 0.86].map((v, i) => clamp(v + (dn[i] - rn[i]) * 0.45, 0, 1.2));
    const hor = fromLab(mixLab(bg, glow, smooth(0.12, 0.55, p))).map((v) => v * (1 - 0.4 * smooth(0.75, 1, p)));
    const bgl = fromLab(bg), wN = smooth(0.2, 0.9, p);
    const hillFar = bgl.map((v, i) => lerp(v * [0.8, 0.9, 0.5][i], hor[i] * 0.2, wN));
    const hillNear = bgl.map((v, i) => lerp(v * [0.34, 0.5, 0.25][i], v * 0.16, wN));
    const skyM = zen.map((v, i) => v + (hor[i] - v) * Math.pow(clamp(my / hy), 2.6));
    const dayK = 1 - smooth(0.1, 0.85, p), moonFade = 1 - smooth(0.1, 0.8, p);
    const amb = skyM.map((v) => v * 0.9 * (1 - smooth(0.1, 0.75, p)));
    const eps = clamp(d / 3) * 1.75, ux = Math.cos(al), uy = -Math.sin(al);
    const inb = intro < 1 ? 1 - (1 - intro) ** 3 : 1;
    const home = geom(D0), ghostA = p > 0.5 ? hoverAmt : 0;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uRes, W, H); gl.uniform2f(U.uS, Sx, Sy); gl.uniform2f(U.uM, mx, my); gl.uniform2f(U.uBdir, ux, uy);
    gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uR, R); gl.uniform1f(U.uRm, R * RM); gl.uniform1f(U.uF, f);
    gl.uniform1f(U.uK, smooth(0.6, 0.985, p) ** 1.3); gl.uniform1f(U.uInt, inb);
    gl.uniform1f(U.uBead, 1 - smooth(0.03, 0.12, f));
    gl.uniform1f(U.uStar, smooth(0.78, 1, p)); gl.uniform1f(U.uHy, hy); gl.uniform1f(U.uTilt, TILT);
    gl.uniform1f(U.uDay, dayK); gl.uniform1f(U.uOutline, 0.85 * smooth(0.04, 0.5, p)); gl.uniform1f(U.uGhostA, ghostA);
    gl.uniform3f(U.uGhost, home.mx, home.my, R * RM);
    gl.uniform3fv(U.uZen, zen); gl.uniform3fv(U.uHor, hor); gl.uniform3fv(U.uHillFar, hillFar); gl.uniform3fv(U.uHillNear, hillNear);
    gl.uniform3fv(U.uSunC, sun); gl.uniform3fv(U.uTintIn, tin);
    gl.uniform3fv(U.uAmbC, amb); gl.uniform3f(U.uMoonLight, 1 * moonFade, 0.97 * moonFade, 0.9 * moonFade);
    gl.uniform3f(U.uL, ux * Math.sin(eps), uy * Math.sin(eps), -Math.cos(eps));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (root.dataset.gl !== 'on') root.dataset.gl = 'on';
    moonBtn.style.transform = `translate(${(mx - R * RM).toFixed(2)}px, ${(my - R * RM).toFixed(2)}px)`;
    root.style.setProperty('--e', (p * 100).toFixed(2));
    const lum = 0.2126 * skyM[0] + 0.7152 * skyM[1] + 0.0722 * skyM[2];
    root.style.setProperty('--guide', lum > 0.18 ? 'rgb(24 16 6 / .7)' : 'rgb(255 244 224 / .75)');
    arrows.style.opacity = (hoverAmt * (p < 0.5 ? 1 : 0.8)).toFixed(3);
    const day = p < 0.5, x0 = day ? home.mx + R * RM * 1.28 : mx - R * RM * 0.38, x1 = day ? Sx - R * 1.28 : mx + R * RM * 0.38;
    Array.from(arrows.children).forEach((c, i) => { const x = lerp(x0, x1, (i + 0.5) / 3); c.setAttribute('transform', `translate(${x.toFixed(1)} ${Sy.toFixed(1)}) scale(${day ? 1 : -1} 1)`); });
    report();
  };
  const report = () => {
    const v = Math.round(pOfD(d) * 100);
    if (v !== said) { said = v; root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { eclipse: v }, own: userDriven } })); }
  };

  // ---- time: the moon is heavy ----
  const step = (dt) => {
    const w = drag ? 24 : reduce.matches ? 26 : 8.2, z = drag ? 1 : reduce.matches ? 1.2 : 0.74, goal = drag ? drag.d : dTarget;
    const n = 3, h = dt / n;
    for (let i = 0; i < n; i++) {
      dv += (-w * w * (d - goal) - 2 * z * w * dv) * h; d += dv * h;
      if (d < DEND) { d = DEND; if (dv < 0) dv = reduce.matches ? 0 : -dv * 0.24; }
      if (d > D0) { d = D0; if (dv > 0) dv = 0; }
    }
    if (!drag && Math.abs(dv) < 0.004 && Math.abs(d - dTarget) < 0.0015) { d = dTarget; dv = 0; }
  };
  const animating = () => Math.abs(hoverAmt - hoverT) > 0.002;
  const moving = () => !!drag || Math.abs(dv) > 0.0005 || Math.abs(d - dTarget) > 0.0005;
  const frame = (t) => {
    raf = 0;
    const dt = Math.min(0.033, (t - last) / 1000) || 0.016; last = t;
    if (intro < 1) { intro = Math.min(1, intro + dt / 1.5); dirty = true; }
    if (animating()) { hoverAmt = reduce.matches ? hoverT : hoverAmt + (hoverT - hoverAmt) * Math.min(1, dt * 12); if (!animating()) hoverAmt = hoverT; dirty = true; }
    if (moving()) { step(dt); dirty = true; }
    if (dirty) { dirty = false; draw(); }
    if (!moving() && userDriven) { userDriven = false; say(); }
    if (visible && (moving() || animating() || intro < 1)) raf = requestAnimationFrame(frame);
  };
  const kick = () => { if (!raf && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const say = () => {
    const night = pOfD(dTarget) > 0.5, text = night ? 'Night' : 'Day';
    moonBtn.setAttribute('aria-checked', String(night));
    if (announced !== text) { announced = text; status.textContent = text; }
  };

  // ---- hands ----
  const goTo = (target, mine = true) => { dTarget = target; userDriven = mine; say(); kick(); };
  const night = () => goTo(DEND), day = () => goTo(D0);
  const toggle = () => (dTarget < 1.54 ? day() : night());
  const point = (e) => { const r = root.getBoundingClientRect(), s = r.width / (W || 1) || 1; return { x: (e.clientX - r.left) / s, y: (e.clientY - r.top) / s }; };
  const dFromX = (x) => { let dd = D0; for (let i = 0; i < 4; i++) dd = (Sx - x) / (R * Math.cos(slope(dd))); return clamp(dd, 0, D0); };
  const onDown = (e) => {
    if (e.button > 0) return;
    const pt = point(e), { mx } = geom(d);
    drag = { id: e.pointerId, gx: pt.x - mx, x0: e.clientX, moved: false, d, vx: 0, lx: pt.x, lt: performance.now() };
    userDriven = true; root.dataset.drag = 'on'; hoverT = 0;
    try { moonBtn.setPointerCapture(e.pointerId); } catch { /* the pointer may be gone */ }
    kick();
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const pt = point(e), now = performance.now();
    if (Math.abs(e.clientX - drag.x0) > 4) drag.moved = true;
    drag.d = Math.max(DEND, dFromX(pt.x - drag.gx));
    const dtm = Math.max(1, now - drag.lt); drag.vx = lerp(drag.vx, (pt.x - drag.lx) / dtm, 0.4); drag.lx = pt.x; drag.lt = now;
    kick();
  };
  const onUp = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const moved = drag.moved, vel = -drag.vx * 1000 / R; drag = null; delete root.dataset.drag; hoverT = moonBtn.matches(':hover') ? 1 : 0;
    if (!moved) { toggle(); return; }
    dTarget = d + dv * 0.1 + vel * 0.1 < 1.54 ? DEND : D0; userDriven = true; say(); kick();
  };
  const onKey = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'ArrowUp' || k === 'End') { e.preventDefault(); night(); }
    else if (k === 'ArrowLeft' || k === 'ArrowDown' || k === 'Home') { e.preventDefault(); day(); }
  };
  const onClick = (e) => { if (e.detail === 0) toggle(); };   // Enter and Space; a pointer press is handled on pointerdown/up
  moonBtn.addEventListener('pointerdown', onDown); moonBtn.addEventListener('pointermove', onMove); moonBtn.addEventListener('pointerup', onUp); moonBtn.addEventListener('pointercancel', onUp);
  const onEnter = (e) => { if (e.pointerType !== 'touch' && !drag) { hoverT = 1; kick(); } };
  const onLeave = () => { hoverT = !drag && moonBtn.matches(':focus-visible') ? 1 : 0; kick(); };
  const onFocus = () => { if (moonBtn.matches(':focus-visible')) { hoverT = 1; kick(); } };
  const onBlur = () => { hoverT = 0; kick(); };
  moonBtn.addEventListener('pointerenter', onEnter); moonBtn.addEventListener('pointerleave', onLeave); moonBtn.addEventListener('focus', onFocus); moonBtn.addEventListener('blur', onBlur);
  moonBtn.addEventListener('keydown', onKey); moonBtn.addEventListener('click', onClick);

  // ---- size ----
  const layout = () => {
    const b = boxOf(root); if (b.w < 2 || b.h < 2) return;
    W = b.w; H = b.h; dpr = Math.min(window.devicePixelRatio || 1, 2);
    Sx = W * 0.6; R = Math.min(H * 0.2, W * 0.115); R = Math.min(R, (Sx - 14) / (D0 + RM)); Sy = H * 0.37; hy = H * 0.88;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    guides.setAttribute('viewBox', `0 0 ${W} ${H}`);
    moonBtn.style.width = moonBtn.style.height = `${(2 * R * RM).toFixed(1)}px`;
    dirty = true; kick();
  };
  const ro = new ResizeObserver(layout); ro.observe(root);
  const io = new IntersectionObserver((en) => { visible = en[en.length - 1].isIntersecting; if (visible) { dirty = true; kick(); } }); io.observe(root);

  readColors();
  const ok = setup();
  if (!ok) { root.dataset.gl = 'off'; } else { pump = requestAnimationFrame(pumpFace); }
  root.style.setProperty('--e', (pOfD(d) * 100).toFixed(2));
  say(); layout();

  return {
    update(next) {
      const prev = o; o = { ...o, ...next };
      readColors(); dirty = true;
      if (next.eclipse !== undefined && !userDriven && !drag) {
        const v = clamp(Number(o.eclipse) / 100), now = pOfD(d);
        if (Math.round(now * 100) !== Math.round(v * 100)) goTo(dOfP(v), false);
      }
      if (prev.eclipse !== o.eclipse && userDriven) o.eclipse = prev.eclipse;
      kick();
    },
    replay() { intro = reduce.matches ? 1 : 0; dirty = true; kick(); },
    destroy() {
      if (raf) cancelAnimationFrame(raf); if (pump) cancelAnimationFrame(pump);
      raf = 0; pump = 0; visible = false;
      ro.disconnect(); io.disconnect();
      moonBtn.removeEventListener('pointerdown', onDown); moonBtn.removeEventListener('pointermove', onMove); moonBtn.removeEventListener('pointerup', onUp); moonBtn.removeEventListener('pointercancel', onUp);
      moonBtn.removeEventListener('pointerenter', onEnter); moonBtn.removeEventListener('pointerleave', onLeave); moonBtn.removeEventListener('focus', onFocus); moonBtn.removeEventListener('blur', onBlur);
      moonBtn.removeEventListener('keydown', onKey); moonBtn.removeEventListener('click', onClick);
      if (gl) { if (tex) gl.deleteTexture(tex); if (prog) gl.deleteProgram(prog); if (lose) lose.loseContext(); }
      canvas.remove();
      moonBtn.style.transform = ''; moonBtn.style.width = ''; moonBtn.style.height = ''; moonBtn.setAttribute('aria-checked', 'true');
      root.style.removeProperty('--e'); root.style.removeProperty('--guide'); delete root.dataset.gl; delete root.dataset.drag;
      status.textContent = '';
      arrows.removeAttribute('style');
      Array.from(arrows.children).forEach((c) => c.removeAttribute('transform'));
      guides.removeAttribute('viewBox');
    },
  };
}
