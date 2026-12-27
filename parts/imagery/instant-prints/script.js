// Instant prints on a red linoleum table. WebGL2: the table is lit once into a texture; every print is the same
// subdivided sheet, bent and lifted in the vertex shader; shadows are worked out from the height of the sheet.
const TAU = Math.PI * 2, D = 2200, G = 7000, FR = 1500, AL = 4.5, LIMIT = 20, WIPE = 10, SRC = 640, LD = [0.38, 0.5];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), inv = (x) => -Math.log(1 - Math.min(x, 0.96)) / 1.3;
const seeded = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// Capitals as a hand writes them with a felt pen, on a field 10 wide and 14 high (stroke alphabet shared with the chisel-tip part).
const HAND = { A: [[1, 14, 4.6, .5, 5.4, .5, 9, 14], [2.6, 9.4, 7.6, 9.2]], B: [[1.6, .6, 1.6, 14], [1.6, .6, 5.8, .6, 7.8, 2.4, 7.2, 5.4, 4.4, 6.6, 1.8, 6.6], [4.4, 6.6, 7.8, 7.6, 8.6, 10.4, 7, 13.4, 1.6, 14]], C: [[8.4, 2.6, 6.4, .6, 3.4, 1.2, 1.2, 5, 1.4, 10, 3.6, 13.6, 6.6, 13.6, 8.8, 11.6]], D: [[1.6, .6, 1.6, 14], [1.4, .8, 5.4, 1, 8.6, 4.6, 8.4, 9.8, 5.4, 13.4, 1.4, 14]], E: [[8, .8, 1.8, .8], [1.8, .8, 1.6, 14], [1.6, 13.8, 8.2, 13.6], [1.8, 7, 6.8, 6.8]], F: [[8, .8, 1.8, .8], [1.8, .8, 1.6, 14.2], [1.8, 7.2, 6.6, 7]], G: [[8.6, 2.8, 6.4, .6, 3.2, 1.2, 1.2, 5, 1.4, 10.2, 3.8, 13.6, 7, 13.2, 8.6, 10.6, 8.6, 8, 5.4, 8]], H: [[1.6, .5, 1.6, 14], [8.4, .5, 8.4, 14], [1.6, 7.2, 8.4, 7]], I: [[3, .5, 3, 14]], J: [[6.6, .5, 6.6, 10.4, 5, 13.6, 2.4, 13.4, 1, 11]], K: [[1.6, .5, 1.6, 14], [8.2, .6, 2, 7.8], [3.6, 6.2, 8.6, 14]], L: [[1.6, .5, 1.6, 13.7], [1.6, 13.7, 7.8, 13.6]], M: [[1.2, 14, 1.8, .6], [1.8, .6, 5.6, 9.4, 9.4, .6], [9.4, .6, 10, 14]], N: [[1.4, 14, 1.6, .6], [1.6, .6, 8.2, 13.8], [8.4, 13.8, 8.4, .5]], O: [[5.4, .6, 2.4, 2, 1, 6.8, 2.2, 12, 5.2, 13.8, 8.2, 11.8, 9.2, 6.8, 8, 2.2, 4.8, .4]], P: [[1.6, .6, 1.6, 14.2], [1.4, .8, 6, .8, 8.2, 3.4, 7.4, 6.6, 4.6, 7.8, 1.8, 7.8]], Q: [[5.4, .6, 2.4, 2, 1, 6.8, 2.2, 12, 5.2, 13.8, 8.2, 11.8, 9.2, 6.8, 8, 2.2, 4.8, .4], [6, 10.4, 9.4, 14.8]], R: [[1.6, .6, 1.6, 14.2], [1.4, .8, 6, .8, 8.2, 3.2, 7.4, 6.2, 4.6, 7.4, 1.8, 7.6], [4.4, 7.6, 8.8, 14]], S: [[8, 2.2, 5.8, .6, 2.8, 1, 1.6, 3.4, 2.8, 6, 6.4, 7.8, 8.2, 10.4, 7, 13, 4, 13.9, 1.2, 12.2]], T: [[.6, .9, 9, .7], [4.8, .8, 4.8, 14.1]], U: [[1.4, .5, 1.4, 9.6, 3, 13.2, 6, 13.6, 8.4, 10.8, 8.6, .5]], V: [[.8, .5, 4.8, 13.9], [4.8, 13.9, 9, .5]], W: [[.6, .5, 3.2, 13.9], [3.2, 13.9, 6, 4, 8.8, 13.9], [8.8, 13.9, 11.4, .5]], X: [[1, .6, 8.8, 14], [8.6, .5, .8, 14]], Y: [[.8, .5, 4.8, 7.2], [9, .5, 4.6, 7.6, 4.4, 14.1]], Z: [[1, .9, 8.4, .8], [8.4, .8, 1, 13.7], [1, 13.7, 8.8, 13.6]], 0: [[5.4, .6, 2.6, 2, 1.4, 6.8, 2.4, 12, 5, 13.8, 7.8, 11.8, 8.6, 6.8, 7.6, 2.2, 4.8, .4]], 1: [[1.8, 3.2, 4.4, .6, 4.4, 14]], 2: [[1.4, 3, 4, .6, 7.4, 1.6, 7.8, 4.6, 1.2, 13.6], [1.2, 13.6, 8.8, 13.5]], 3: [[1.6, 1, 7.8, .9, 4.2, 5.8, 7.6, 7.6, 8.2, 10.8, 5.6, 13.8, 1.4, 12.4]], 4: [[6.6, 14, 6.6, .6, 1, 9.6], [1, 9.6, 9, 9.4]], 5: [[8, .8, 2.4, .8, 1.8, 6.4, 5.6, 5.8, 8.2, 8.6, 7.2, 12.6, 4, 13.8, 1.2, 12.4]], 6: [[7.4, 1, 3.4, 4, 1.4, 9, 3, 13.4, 6.8, 13.2, 8.2, 9.8, 6, 7.2, 2.2, 8.8]], 7: [[1, .9, 8.6, .8], [8.6, .8, 3.6, 14]], 8: [[7.4, 2.4, 4.6, .6, 2, 2.6, 3.6, 5.8, 7.4, 8.4, 7.8, 12, 4.8, 13.9, 1.8, 11.8, 2.8, 8.2, 7.4, 4.6, 7.4, 2.4]], 9: [[7.8, 5.2, 4.6, 7.4, 1.8, 5, 3, 1.4, 6.4, .8, 8, 4, 7.6, 10, 6.4, 14]], '-': [[1.6, 7.4, 7, 7.2]], '.': [[2, 13.2, 2.4, 13.6]], '!': [[2.6, .5, 2.4, 9.4], [2.3, 13.2, 2.6, 13.6]], '?': [[1.4, 3, 4, .6, 7.2, 2, 6.8, 5.2, 4.4, 7.4, 4.4, 9.8], [4.3, 13.2, 4.6, 13.6]], '&': [[8.6, 14, 3, 4.6, 3.4, 1.2, 6, 1, 6.2, 3.6, 1.6, 8.6, 1.8, 12.6, 5, 13.8, 8.4, 9]] }, WIDE = { I: 5.4, M: 11.4, W: 12.4, '1': 7, '.': 4.6, '!': 5, ' ': 5, '-': 8.4, L: 8.6, T: 9.4, E: 9.2, F: 8.8, J: 8.2 };
const FACE = '500 40px "Schibsted Grotesk", sans-serif';

// ---------------------------------------------------------------- shaders
const COMMON = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
vec3 toS(vec3 x){ return mix(x * 12.92, 1.055 * pow(x, vec3(1. / 2.4)) - .055, step(.0031308, x)); }
vec3 tone(vec3 c){ return toS(1. - exp(-1.3 * max(c, vec3(0.)))); }
vec3 invS(vec3 x){ return -log(1. - min(x, vec3(.96))) / 1.3; }
float lightfall(vec2 q, vec2 wh){ float t = dot(q / wh, vec2(.58, .66)); float f = 1. - smoothstep(.02, 1.2, t); return .46 + .54 * pow(f, 1.25); }
float windowEnv(vec2 r, float soft, float sc){
  vec2 d = (r - vec2(-.5, -.58)) * sc; d = mat2(.99, .14, -.14, .99) * d;
  vec2 e = abs(d) - vec2(.27, .37); float sd = max(e.x, e.y);
  float w = 1. - smoothstep(-soft * .4, soft, sd);
  float b = soft * .3 + .02;
  float bars = 1. - .82 * (exp(-pow(d.x / b, 2.)) + exp(-pow((d.y + .05) / b, 2.))) * clamp(1. - soft * 3.4, 0., 1.);
  float grade = mix(1., pow(clamp(1. - (d.x + .27) / .54, 0., 1.), 1.4) * .95 + .05, clamp(1. - soft * 6., 0., 1.));
  return w * clamp(bars, .12, 1.) * grade;
}`;
const DISP = `
uniform vec2 uHalf; uniform vec2 uAx; uniform vec4 uBd; uniform vec4 uLift; uniform vec4 uWav;
float disp(vec2 lp){
  vec2 n = clamp(lp / uHalf, -1.15, 1.15);
  float p = dot(n, uAx), q = n.y * uAx.x - n.x * uAx.y;
  float z = uBd.x * (uBd.y * p * p + uBd.z * q * q + 2. * uBd.w * p * q);
  float r = uHalf.x * .52;
  float a = 1. - smoothstep(0., 1., length(lp - uHalf * vec2(-1., -1.)) / r);
  float b = 1. - smoothstep(0., 1., length(lp - uHalf * vec2(1., -1.)) / r);
  float c = 1. - smoothstep(0., 1., length(lp - uHalf * vec2(-1., 1.)) / r);
  float d = 1. - smoothstep(0., 1., length(lp - uHalf * vec2(1., 1.)) / r);
  z += uWav.w * sin(dot(n, uWav.xy) + uWav.z) * (1. - .3 * dot(n, n));
  return z + uLift.x * a * a + uLift.y * b * b + uLift.z * c * c + uLift.w * d * d;
}`;
const FULL = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const TABLE = `#version 300 es
precision highp float; out vec4 o;
uniform vec4 uView; uniform vec3 uTable;
${COMMON}
void main(){
  vec2 p = gl_FragCoord.xy / uView.z; p.y = uView.y - p.y;
  float fall = lightfall(p, uView.xy);
  vec2 g = p / 5.2, id = floor(g); float fl = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 c = id + vec2(float(i), float(j));
    float r1 = h21(c + 3.1), r2 = h21(c + 17.7), r3 = h21(c + 41.3), r4 = h21(c + 7.9);
    if (r1 > .62){
      float rad = .075 + .1 * r4, d = length(g - (c + vec2(r2, r3)));
      float s = r2 > .45 ? -.2 : .16;
      fl += (1. - smoothstep(rad * .35, rad, d)) * s * (.6 + .4 * r4);
    }
  }
  float m = (vn(p / 150. + 3.) - .5) * .06 + (vn(p / 41. + 9.) - .5) * .035 + (vn(p / 9. + 1.) - .5) * .02;
  float gr = (ign(gl_FragCoord.xy) - .5) * .022;
  vec3 alb = uTable * (1. + fl + m + gr);
  fall = mix(1., fall, .42); vec3 c = alb * fall; // a calm table: no dark band beside the page
  vec2 r = (p - uView.xy * .5) / uView.w * 1.15;
  c += windowEnv(r, .5, 1.) * .05 * vec3(1., .96, .9) * (.5 + .5 * fall);
  float k = 1. - smoothstep(0., min(150., uView.y * .3), min(p.y, uView.y - p.y));
  k = k * k * (3. - 2. * k); c = mix(c, uTable, k);
  o = vec4(tone(c) + (ign(gl_FragCoord.xy + 31.) - .5) / 255. * (1. - k), 1.);
}`;
const BLIT = `#version 300 es
precision highp float; out vec4 o; uniform sampler2D uTex;
void main(){ o = texelFetch(uTex, ivec2(gl_FragCoord.xy), 0); }`;
const SHADOW_VS = `#version 300 es
precision highp float;
uniform vec4 uView; uniform vec3 uC; uniform vec2 uYaw; uniform vec2 uExt; uniform vec2 uOff;
out vec2 vQ;
void main(){
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.;
  vec2 lp = c * uExt;
  vec2 w = vec2(uYaw.x * lp.x - uYaw.y * lp.y, uYaw.y * lp.x + uYaw.x * lp.y) + uC.xy + uOff;
  gl_Position = vec4(w.x / uView.x * 2. - 1., 1. - w.y / uView.y * 2., 0., 1.); vQ = w;
}`;
const SHADOW_FS = `#version 300 es
precision highp float; in vec2 vQ; out vec4 o;
uniform vec4 uView; uniform vec3 uC; uniform vec2 uYaw; uniform vec2 uTilt;
${COMMON}
${DISP}
float erfa(float x){ float x2 = x * x; return sign(x) * sqrt(1. - exp(-x2 * (1.27324 + .147 * x2) / (1. + .147 * x2))); }
float seg(float l, float h, float s){ float k = .70710678 / s; return .5 * (erfa((h - l) * k) - erfa((-h - l) * k)); }
float box(vec2 l, vec2 h, float s){ return seg(l.x, h.x, s) * seg(l.y, h.y, s); }
vec2 unyaw(vec2 d){ return vec2(uYaw.x * d.x + uYaw.y * d.y, -uYaw.y * d.x + uYaw.x * d.y); }
float heightAt(vec2 l){ vec2 lc = clamp(l, -uHalf, uHalf); return max(0., uC.z + (cos(uTilt.y) * lc.y - sin(uTilt.y) * lc.x) * sin(uTilt.x) + disp(lc) * cos(uTilt.x)); }
void main(){
  vec2 l = unyaw(vQ - uC.xy);
  float h = uC.z + 2.4; vec2 ls = l;
  for (int i = 0; i < 3; i++){ ls = l - unyaw(vec2(${LD[0]}, ${LD[1]}) * h); h = heightAt(ls) + 2.4; }
  float sg = min(1.5 + .14 * h, 56.);
  float far = (.06 + .44 * exp(-h / 60.)) * box(ls, uHalf, sg);
  float tight = .34 * exp(-h / 3.4) * box(ls, uHalf, .9);
  float ao = .2 * exp(-h / 24.) * box(l, uHalf + 2., 8.);
  float a = 1. - (1. - far) * (1. - tight) * (1. - ao);
  a = a + (ign(gl_FragCoord.xy) - .5) * .006 * step(.002, a);
  o = vec4(0., 0., 0., clamp(a, 0., .9));
}`;
const PRINT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
uniform vec4 uView; uniform vec3 uC; uniform mat3 uRot;
${DISP}
out vec2 vL; out vec2 vW;
void main(){
  vec2 lp = aPos * (uHalf + 7.);
  vec3 P = uRot * vec3(lp, disp(lp)) + uC;
  float s = uView.w / (uView.w - P.z);
  vec2 sc = uView.xy * .5 + (P.xy - uView.xy * .5) * s;
  gl_Position = vec4(sc.x / uView.x * 2. - 1., 1. - sc.y / uView.y * 2., 0., 1.);
  vL = lp; vW = P.xy;
}`;
const PRINT_FS = `#version 300 es
precision highp float; precision highp sampler2DArray; in vec2 vL; in vec2 vW; out vec4 o;
uniform vec4 uView; uniform vec3 uC; uniform mat3 uRot; uniform sampler2DArray uPics; uniform sampler2D uLab;
uniform vec4 uSt; uniform vec3 uRim; uniform vec3 uInk; uniform vec2 uRb; uniform float uGl;
${COMMON}
${DISP}
vec3 develop(vec3 p, float d){
  float Y = dot(p, vec3(.2126, .7152, .0722));
  vec3 milk = vec3(.3, .345, .285) * (.96 + .08 * vn(vL * .05 + 4.));
  float shape = 1. - smoothstep(.03, .75, Y);
  vec3 s0 = mix(milk * (1. + .35 * (1. - shape)), vec3(.075, .105, .085), shape * smoothstep(.02, .36, d) * .94);
  vec3 col = vec3(mix(s0.r, p.r, smoothstep(.3, .66, d)), mix(s0.g, p.g, smoothstep(.42, .8, d)), mix(s0.b, p.b, smoothstep(.54, .93, d)));
  float veil = (1. - smoothstep(.58, 1., d)) * .5;
  return mix(col, milk * (.8 + .5 * Y), veil);
}
void main(){
  vec2 hf = uHalf; float w = hf.x * 2.;
  vec2 qd = abs(vL) - hf + 1.6;
  float sd = length(max(qd, 0.)) + min(max(qd.x, qd.y), 0.) - 1.6;
  float cov = clamp(.5 - sd / max(max(fwidth(sd), uSt.w), 1e-4), 0., 1.);
  if (cov < .004) discard;
  float e = 1.5;
  float dx = (disp(vL + vec2(e, 0.)) - disp(vL - vec2(e, 0.))) / (2. * e), dy = (disp(vL + vec2(0., e)) - disp(vL - vec2(0., e))) / (2. * e);
  vec2 tp = vL * 1.35;
  float t0 = vn(tp) * .6 + vn(tp * 2.7 + 11.) * .4;
  float tx = vn(tp + vec2(.6, 0.)) * .6 + vn((tp + vec2(.6, 0.)) * 2.7 + 11.) * .4 - t0, ty = vn(tp + vec2(0., .6)) * .6 + vn((tp + vec2(0., .6)) * 2.7 + 11.) * .4 - t0;
  vec2 pc = vec2(0., -.105 * w); float ps = .86 * w;
  vec2 pd = abs(vL - pc) - ps * .5; float sp = max(pd.x, pd.y);
  float inP = clamp(.5 - sp / max(fwidth(sp), 1e-4), 0., 1.);
  vec3 nl = normalize(vec3(-dx * 2.6 - tx * .5 * (1. - inP), -dy * 2.6 - ty * .5 * (1. - inP), 1.));
  vec3 n = normalize(uRot * nl);
  vec3 Ld = normalize(vec3(-.42, -.55, .72));
  float fall = lightfall(vW, uView.xy);
  float ndl = clamp(dot(n, Ld) / Ld.z, 0., 1.5);
  float E = fall * (.38 + .62 * ndl);
  // rim: matt paper with tooth, the words, a touch darker at the cut edge
  vec3 alb = uRim * (.97 + .06 * t0) * (.955 + .045 * smoothstep(0., 2.4, -sd));
  vec2 lc = vec2(-.01 * w, .475 * w), lsz = vec2(.8 * w, .16 * w);
  vec2 lu = (vL - lc) / lsz + .5;
  float lab = texture(uLab, clamp(lu, 0., 1.), -1.).a * step(abs(lu.x - .5), .5) * step(abs(lu.y - .5), .5) * uSt.z;
  alb = mix(alb, uInk, lab);
  vec2 gs = vec2(dFdx(sd), dFdy(sd)); float lightEdge = dot(gs, vec2(-.6, -.8)) / max(length(gs), 1e-4);
  alb *= 1. + (1. - smoothstep(0., 1.5, -sd)) * .09 * lightEdge;
  vec3 cr = alb * E;
  // picture: glossy, sunk by a hair, developing
  vec2 uv = clamp((vL - pc) / ps + .5, .002, .998);
  vec3 pk = texture(uPics, vec3(uv, uSt.x), uSt.w * .55).rgb;
  float d = uSt.y;
  vec3 pic = d >= 1. ? pk : develop(pk, d);
  vec3 cp = invS(clamp(pic * .975, 0., .96)) * mix(1., E, .72);
  float dl = vL.x - (pc.x - ps * .5), dt = vL.y - (pc.y - ps * .5), dr = (pc.x + ps * .5) - vL.x, db = (pc.y + ps * .5) - vL.y;
  float step1 = clamp(exp(-dl / 1.3) + exp(-dt / 1.3), 0., 1.), step2 = clamp(exp(-dr / .9) + exp(-db / .9), 0., 1.);
  cp *= 1. - .2 * step1; cp += .035 * step2;
  vec2 r = (vW - uView.xy * .5) / uView.w + uRb + 13. * n.xy;
  float env = windowEnv(r, .05, 1.);
  vec3 spec = vec3(1., .98, .94) * (env * .42 * uGl + .02) * (.55 + .45 * fall);
  cr *= 1. - .1 * (1. - smoothstep(0., 1.6, sp + 1.)) * (1. - inP);
  vec3 c = mix(cr, cp + spec, inP);
  vec3 rgb = tone(c) + (ign(gl_FragCoord.xy) - .5) / 255.;
  o = vec4(rgb * cov, cov);
}`;

// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  let o = { size: 100, gap: 240, develop: 6, bend: 100, words: 'Left on the table', ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, find = (c) => root.querySelector(`.mt-instant-prints__${c}`);
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
  let canvas = find('table'), gl = null, W = 0, H = 0, Z = 1, wB = 290, raf = 0, last = 0, dead = false, seen = true, begun = false, touched = false, labelOn = false, mip = false, spot = 0;
  const T = {}, P = {}, prints = [], pending = [], set = [], dyes = { table: [0.9, 0.03, 0.01], rim: [0.9, 0.85, 0.7], ink: [0.05, 0.04, 0.04] };
  let born = 0, used = false, seq = 0, nextPic = 6, drag = null, trailOn = false, lx = 0, ly = 0, lt = 0, pvx = 0, pvy = 0, acc = 0, lastDrop = 0, clock = 0;
  const live = find('live'), button = find('drop'), ctl = root.querySelector('img[data-image="image"]');
  const dev = () => Math.max(1, num(o.develop, 6)), bends = () => clamp(num(o.bend, 100), 0, 220) / 100;

  // ---- colours: read from the page, worked out once
  function dye() {
    const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe);
    const read = (css, plain) => { probe.style.color = ''; x.fillStyle = plain; x.fillStyle = css; probe.style.color = css; x.fillStyle = getComputedStyle(probe).color || plain; x.clearRect(0, 0, 1, 1); x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]].map((v) => lin(v / 255)); };
    dyes.table = read('var(--ground)', '#D8371F').map(inv); dyes.rim = read('#FAF5E8', '#FAF5E8').map((v) => inv(v)); dyes.ink = read('#10163C', '#10163C').map(inv); probe.remove();
  }
  // ---- GL setup
  function build(vs, fs) { const g = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); gl.attachShader(g, q); gl.deleteShader(q); } gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || 'link'); const seenU = {}; return { g, u: (n) => (seenU[n] ??= gl.getUniformLocation(g, n)) }; }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return false;
    try {
      P.table = build(FULL, TABLE); P.blit = build(FULL, BLIT); P.shadow = build(SHADOW_VS, SHADOW_FS); P.print = build(PRINT_VS, PRINT_FS);
    } catch (err) { gl = null; return false; }
    const C = 17, R = 21, v = new Float32Array((C + 1) * (R + 1) * 2), ix = new Uint16Array(C * R * 6); let k = 0;
    for (let j = 0; j <= R; j++) for (let i = 0; i <= C; i++) { v[k++] = (i / C) * 2 - 1; v[k++] = (j / R) * 2 - 1; }
    k = 0; for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const a = j * (C + 1) + i, b = a + 1, c = a + C + 1, d = c + 1; ix.set([a, b, c, b, d, c], k); k += 6; }
    T.vao = gl.createVertexArray(); gl.bindVertexArray(T.vao); T.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, T.vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    T.ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, T.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW); T.n = ix.length; gl.bindVertexArray(null);
    T.empty = gl.createVertexArray();
    T.pics = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D_ARRAY, T.pics); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 10, gl.SRGB8_ALPHA8, SRC, SRC, 10);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#8c9387'; x.fillRect(0, 0, 64, 64); for (let i = 0; i < 10; i++) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, 64, 64, 1, gl.RGBA, gl.UNSIGNED_BYTE, c);
    // the placeholder only fills the corner; clear the rest with the same colour so no layer is ever black
    const full = document.createElement('canvas'); full.width = full.height = SRC; full.getContext('2d').fillStyle = '#8c9387'; full.getContext('2d').fillRect(0, 0, SRC, SRC); for (let i = 0; i < 10; i++) gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, SRC, SRC, 1, gl.RGBA, gl.UNSIGNED_BYTE, full); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
    T.label = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.label); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    T.fbo = gl.createFramebuffer(); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    return true;
  }
  // ---- pictures: the visitor's first, then ours; every one cropped square into one texture array
  const crop = document.createElement('canvas'); crop.width = crop.height = SRC; const cx = crop.getContext('2d');
  function put(i, img, focus) {
    if (!gl || !img || !img.naturalWidth) return;
    try {
      const iw = img.naturalWidth, ih = img.naturalHeight, side = Math.min(iw, ih), sx = clamp(focus[0] * iw - side / 2, 0, iw - side), sy = clamp(focus[1] * ih - side / 2, 0, ih - side);
      cx.clearRect(0, 0, SRC, SRC); cx.imageSmoothingQuality = 'high'; cx.drawImage(img, sx, sy, side, side, 0, 0, SRC, SRC);
      gl.bindTexture(gl.TEXTURE_2D_ARRAY, T.pics); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, SRC, SRC, 1, gl.RGBA, gl.UNSIGNED_BYTE, crop); mip = true;
    } catch (err) { /* a picture from another address without permission stays as the grey it is */ }
  }
  function gather() {
    const same = (a, b) => a && b && new URL(a, location.href).pathname === new URL(b, location.href).pathname, own = ctl?.currentSrc || ctl?.src || '';
    set.length = 0; set.push({ img: ctl, focus: [0.5, 0.46] });
    for (const im of root.querySelectorAll('.mt-instant-prints__set img')) { if (set.length >= 9 || same(im.currentSrc || im.src, own)) continue; const f = (im.dataset.focus || '0.5,0.5').split(',').map(Number); set.push({ img: im, focus: [f[0], f[1]] }); }
    set.forEach((s, i) => {
      if (!s.img) return; const go = () => { put(i, s.img, s.focus); settle(); };
      if (s.img.complete && s.img.naturalWidth) go(); else s.img.addEventListener('load', go, { signal: off.signal, once: true });
    });
  }
  const settle = () => { if (mip && gl) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, T.pics); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); mip = false; } if (!raf) draw(); };
  // ---- the words on one rim
  // a Catmull-Rom line through the points of one stroke
  const curve = (pts) => { const out = [], n = pts.length; if (n < 3) return pts.slice(); for (let i = 0; i < n - 1; i++) { const q = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(n - 1, i + 2)]], k = Math.max(2, Math.ceil(Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]) / 5)); for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((c) => 0.5 * (2 * q[1][c] + (q[2][c] - q[0][c]) * t + (2 * q[0][c] - 5 * q[1][c] + 4 * q[2][c] - q[3][c]) * t2 + (3 * q[1][c] - q[0][c] - 3 * q[2][c] + q[3][c]) * t3))); } } out.push(pts[n - 1]); return out; };
  function label() {
    const txt = String(o.words ?? '').trim().slice(0, 30); labelOn = !!txt && !!gl; if (!gl) return;
    const c = document.createElement('canvas'); c.width = 1024; c.height = 205; const x = c.getContext('2d'); x.clearRect(0, 0, 1024, 205);
    if (txt) {
      const say = [...txt.toUpperCase()], rnd = seeded(31 + say.length), adv = say.map((ch) => WIDE[ch] || 10.4), u = Math.min(6.2, 930 / adv.reduce((a, v) => a + v, 0)), tip = 2.2 * u;
      x.lineCap = x.lineJoin = 'round'; x.strokeStyle = x.fillStyle = 'rgba(255,255,255,1)'; x.globalAlpha = 0.96;
      x.save(); x.translate(34, 102 + 7 * u); x.rotate(-0.02); let cx = 0;
      say.forEach((ch, ci) => {
        const lines = HAND[ch], tilt = (rnd() - 0.5) * 0.045, lift = (rnd() - 0.5) * 0.5 * u;
        if (ch === ' ') { cx += adv[ci] * u; return; }
        x.save(); x.translate(cx + (adv[ci] * u) / 2, lift); x.rotate(tilt);
        if (!lines) { x.globalAlpha = 1; x.font = FACE.replace('40px', `${Math.round(15 * u)}px`); x.textAlign = 'center'; x.fillText(ch, 0, 0); x.globalAlpha = 0.96; }
        else for (const ln of lines) {
          const pts = []; for (let q = 0; q < ln.length; q += 2) pts.push([(ln[q] - adv[ci] / 2 + (rnd() - 0.5) * 0.5) * u, (ln[q + 1] - 14 + (rnd() - 0.5) * 0.5) * u]);
          const way = curve(pts); x.lineWidth = tip * (0.9 + 0.2 * rnd()); x.beginPath(); way.forEach((pt, i) => (i ? x.lineTo(pt[0], pt[1]) : x.moveTo(pt[0], pt[1]))); x.stroke();
          x.globalAlpha = 0.26; x.beginPath(); x.arc(way[0][0], way[0][1], tip * 0.5, 0, TAU); x.fill(); x.globalAlpha = 0.96;
        }
        x.restore(); cx += adv[ci] * u;
      });
      x.restore();
    }
    gl.bindTexture(gl.TEXTURE_2D, T.label); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    if (!raf) draw();
  }
  const fontsOk = () => { try { return !document.fonts || document.fonts.check(FACE, String(o.words || 'a')); } catch (e) { return true; } };
  // ---- size, table
  function lay() {
    const q = getComputedStyle(root), w = Math.round(parseFloat(q.width) || 0), h = Math.round(parseFloat(q.height) || 0); if (w < 20 || h < 20 || !gl) return false;
    const ow = W, oh = H; W = w; H = h; Z = clamp(devicePixelRatio || 1, 1, 2);
    const s = Math.sqrt(W * H), f = (0.255 + 0.16 * clamp((460 - s) / 460, 0, 1)) * (1 + 0.45 * clamp(1 - W / H, 0, 1));
    wB = Math.min(Math.min(Math.max(0.2 * W, s * f), H * 0.535, W * 0.5) * clamp(num(o.size, 100), 40, 160) / 100, H * 0.62, W * 0.46);
    const a = Math.round(W * Z), b = Math.round(H * Z); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; }
    if (ow && oh) for (const p of prints) { p.x *= W / ow; p.y *= H / oh; p.sx *= W / ow; p.sy *= H / oh; p.ex *= W / ow; p.ey *= H / oh; }
    bake(); return true;
  }
  function bake() {
    gl.viewport(0, 0, canvas.width, canvas.height); if (T.table) gl.deleteTexture(T.table); T.table = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.table);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.table, 0); gl.disable(gl.BLEND);
    const { g, u } = P.table; gl.useProgram(g); gl.uniform4f(u('uView'), W, H, canvas.width / W, D); gl.uniform3f(u('uTable'), ...dyes.table); gl.bindVertexArray(T.empty); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  // ---- geometry of one print
  const hh = (w) => w * 0.61;
  function zmin(th, ph, hw, h2) { const s = Math.sin(th), c = Math.cos(ph), n = Math.sin(ph); return Math.min(c * -h2 - n * -hw, c * -h2 - n * hw, c * h2 - n * -hw, c * h2 - n * hw) * s; }
  function rot(psi, ph, th) {
    const ax = Math.cos(ph), ay = Math.sin(ph), c = Math.cos(th), s = Math.sin(th), t = 1 - c, cp = Math.cos(psi), sp = Math.sin(psi);
    const r = [[c + t * ax * ax, t * ax * ay, s * ay], [t * ax * ay, c + t * ay * ay, -s * ax], [-s * ay, s * ax, c]];
    const m = [[cp * r[0][0] - sp * r[1][0], cp * r[0][1] - sp * r[1][1], cp * r[0][2] - sp * r[1][2]], [sp * r[0][0] + cp * r[1][0], sp * r[0][1] + cp * r[1][1], sp * r[0][2] + cp * r[1][2]], r[2]];
    return new Float32Array([m[0][0], m[1][0], m[2][0], m[0][1], m[1][1], m[2][1], m[0][2], m[1][2], m[2][2]]);
  }
  function look(rng) {
    const s0 = 0.5 + 0.5 * rng(), s1 = 0.1 + 0.3 * rng(), c1 = Math.floor(rng() * 4), c2 = (c1 + (rng() < 0.5 ? 1 : 2) + (rng() < 0.2 ? 1 : 0)) % 4, l = [0, 0, 0, 0];
    l[c1] = 3 + 3 * rng(); l[c2] = c2 === c1 ? 0 : 3 + 3 * rng();
    return { gl: seq % 3 === 2 ? 0.95 : 0.46, wv: [(rng() * 2 - 1) * 3.4, (rng() * 2 - 1) * 3.4, rng() * TAU, 0.5 + 0.6 * rng()], rb: [(rng() - 0.5) * 0.5 - 0.02, (rng() - 0.5) * 0.5 - 0.03], ba: rng() * Math.PI, bA: 1.5 + 1.7 * rng(), s0, s1, s2: (rng() * 2 - 1) * 0.7 * Math.sqrt(s0 * s1), l };
  }
  // ---- making and dropping prints
  function make(spec, rng) {
    const p = { id: ++seq, order: seq, pic: spec.pic ?? (nextPic++ % set.length), k: spec.k, x: spec.fx, y: spec.fy, vx: 0, vy: 0, psi: spec.yaw || 0, om: 0, th: 0, phi: 0, zc: 0, soft: 0, phase: 'down', t: 0, tc: 9, dev: spec.done ? 999 : spec.wait ? 2.5 : 0, devOn: false, wait: !!spec.wait, label: !!spec.label, held: false, sw: null, ...look(rng) };
    prints.push(p); return p;
  }
  function launch(spec) {
    const rng = spec.rng || Math.random, p = make(spec, rng); p.scripted = !!spec.rng;
    if (calm()) { p.phase = 'down'; p.dev = 999; p.psi = spec.yaw; return p; }
    const dx = Math.cos(spec.dir), dy = Math.sin(spec.dir), v0 = spec.v0, dist = (v0 * v0) / (2 * FR), om0 = spec.om0 ?? (rng() < 0.5 ? -1 : 1) * (1 + rng());
    p.z0 = spec.z0 || 1230 + rng() * 90; p.T = Math.sqrt((2 * p.z0) / G); p.phase = 'fall'; p.t = 0; p.soft = 2.6; p.om0 = om0; p.v0 = v0; p.dx = dx; p.dy = dy;
    p.psiT = spec.yaw - (om0 * om0 * Math.sign(om0)) / (2 * AL); p.thT = spec.thT ?? 0.31 + 0.05 * rng(); p.phiT = Math.PI / 4 + Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.5;
    p.A1 = 0.1 + 0.1 * rng(); p.A2 = 0.5; p.fw = TAU * (1.3 + 0.7 * rng()); p.spin = (rng() < 0.5 ? -1 : 1) * (1.2 + 1.2 * rng());
    p.ex = spec.fx - dx * dist; p.ey = spec.fy - dy * dist;
    const s0 = D / (D - p.z0 - 30), c = [W / 2, H / 2], a = spec.hand || [p.ex - 60 - 40 * rng(), p.ey - 0.3 * H];
    p.sx = c[0] + (a[0] - c[0]) / s0; p.sy = c[1] + (a[1] - c[1]) / s0; p.x = p.sx; p.y = p.sy; p.zc = p.z0; p.psi = p.psiT - p.spin * p.T; p.th = p.thT; p.phi = p.phiT; announce();
    return p;
  }
  function land(p) {
    p.phase = 'down'; p.tc = 0; p.x = p.ex; p.y = p.ey; p.psi = p.psiT; p.th = p.thT; p.phi = p.phiT; p.vx = p.dx * p.v0; p.vy = p.dy * p.v0; p.om = p.om0; p.soft = 0; p.devOn = !p.wait && p.dev < 900; p.pushed = {}; p.scripted = !!p.scripted;
  }
  function sweep() {
    const live2 = prints.filter((p) => !p.sw); if (live2.length < LIMIT) return;
    const gone = live2.filter((p) => p.phase === 'down').sort((a, b) => a.order - b.order).slice(0, WIPE); if (!gone.length) return;
    const left = gone.reduce((s, p) => s + p.x, 0) / gone.length < W / 2, dirx = left ? -1 : 1;
    if (calm()) { for (const p of gone) prints.splice(prints.indexOf(p), 1); return; }
    const xs = gone.map((p) => p.x), lo = Math.min(...xs), hi = Math.max(...xs);
    for (const p of gone) { const w = p.k * wB; p.held = false; p.vx = p.vy = p.om = 0; p.sw = { t: 0, delay: ((dirx < 0 ? p.x - lo : hi - p.x) / Math.max(1, hi - lo)) * 0.16, x0: p.x, y0: p.y, dx: dirx * (left ? p.x + w * 1.1 : W - p.x + w * 1.1), dy: -20 + (p.y / H) * 14, dur: 0.46, spin: dirx * 0.45 }; p.order = ++seq; p.phase = 'down'; }
    if (drag && gone.includes(drag.p)) drag = null;
  }
  // a print comes from the hand at `at` and ends up lying at `to`
  function drop(at, to, vx, vy, how) {
    used = true; sweep();
    const sp = Math.hypot(vx, vy), dir = sp > 60 ? Math.atan2(vy, vx) : Math.random() * 1.4 + 0.2, rng = Math.random;
    launch({ fx: clamp(to[0], wB * 0.3, W - wB * 0.3), fy: clamp(to[1], wB * 0.4, H - wB * 0.4), k: 0.88 + 0.26 * rng(), yaw: (rng() - 0.5) * 1.3, dir, v0: clamp(330 + 0.22 * sp, 330, 640) * (0.88 + 0.24 * rng()), hand: at });
    announce(); wake(); if (how === 'press') lastDrop = performance.now();
  }
  const announce = () => { root.dataset.prints = String(prints.filter((p) => !p.sw).length); };
  const LAYOUT = {
    wide: [[0.185, 0.5, -7, 1.03, 0, 0], [0.545, 0.565, 10, 1.05, 1, 90], [0.78, 0.605, 21, 0.88, 2, 170], [0.7, 0.385, -14, 0.98, 3, 250, 'wait'], [0.585, 0.33, -4, 0.94, 4, 330], [0.655, 0.505, 3, 1.14, 5, 410, 'label']],
    tall: [[0.3, 0.22, -7, 0.96, 0, 0], [0.5, 0.62, 10, 1.05, 1, 90], [0.76, 0.7, 21, 0.88, 2, 170], [0.72, 0.46, -14, 0.98, 3, 250, 'wait'], [0.3, 0.52, -4, 0.94, 4, 330], [0.52, 0.5, 3, 1.1, 5, 410, 'label']],
  };
  const keep = () => (Math.sqrt(W * H) < 520 ? [0, 1, 3, 5] : [0, 1, 2, 3, 4, 5]);
  function stillSpec(i) {
    const s = LAYOUT[W / H >= 1.15 ? 'wide' : 'tall'][i], k = s[3], w = k * wB, a = (s[2] * Math.PI) / 180, rng = seeded(7001 + i * 97), r0 = rng;
    const bx = Math.abs(Math.sin(a)) * hh(w) + Math.cos(a) * (w / 2), by = Math.cos(a) * hh(w) + Math.abs(Math.sin(a)) * (w / 2), pad = 8, mid = (lo, hi, v) => (lo > hi ? (lo + hi) / 2 : clamp(v, lo, hi));
    return { fx: mid(bx + pad, W - bx - pad, s[0] * W), fy: mid(by + pad, H - by - pad, s[1] * H), k, yaw: a, pic: s[4], wait: s[6] === 'wait', label: s[6] === 'label', done: s[6] !== 'wait', rng, dir: 0.35 + 0.9 * r0(), v0: 360 + 120 * r0(), om0: (r0() < 0.5 ? -1 : 1) * (1.1 + 0.8 * r0()), thT: 0.31 + 0.05 * r0(), z0: 1250 + 60 * r0() };
  }
  function begin(now) {
    if (begun || !W || !gl) return; begun = true; born = performance.now(); draw();
    if (calm() || now) { for (const i of keep()) { const s = stillSpec(i), p = make(s, s.rng); p.dev = s.wait ? 3 : 999; if (s.wait && touched) { p.wait = false; p.devOn = !calm(); if (calm()) p.dev = 999; } } draw(); announce(); return; }
    clock = 0; for (const i of keep()) pending.push({ at: 0.1 + LAYOUT.wide[i][5] / 1000, i }); wake();
  }
  // ---- physics
  const bump = (a, w, hard) => {
    const sp = Math.hypot(a.vx, a.vy); if (sp < 45) return;
    for (const b of prints) {
      if (b === a || b.phase !== 'down' || b.sw || b.held || a.scripted || b.scripted || b.pushed?.[a.id] || a.pushed?.[b.id]) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, r = (w + b.k * wB) * 0.5, nx = dx / d, ny = dy / d;
      if (d < r * 0.99 && d > r * 0.62 && a.vx * nx + a.vy * ny > 0) { const j = hard ? sp * 0.5 : Math.min(sp * 0.5, Math.sqrt(2 * FR * (2 + 2 * Math.random()))); b.vx += nx * j; b.vy += ny * j; b.om += hard ? (nx * a.vy - ny * a.vx) * 0.004 + (Math.random() - 0.5) : (Math.random() - 0.5) * 0.4; a.vx *= 0.7; a.vy *= 0.7; b.pushed ??= {}; b.pushed[a.id] = a.pushed ? (a.pushed[b.id] = 1) : 1; b.tc = Math.max(b.tc, 9); }
    }
  };
  function step(dt) {
    clock += dt;
    while (pending.length && pending[0].at <= clock) launch(stillSpec(pending.shift().i));
    for (let i = prints.length - 1; i >= 0; i--) {
      const p = prints[i], w = p.k * wB, hw = w / 2, h2 = hh(w);
      if (p.sw) {
        const s = p.sw; s.t += dt; const u = clamp((s.t - s.delay) / s.dur, 0, 1), e = u ** 2.2, lift = clamp(s.t / 0.12, 0, 1);
        p.x = s.x0 + s.dx * e; p.y = s.y0 + s.dy * e; p.psi += s.spin * dt * (0.4 + 3 * u); p.zc = 7 * lift; if (u >= 1) { prints.splice(i, 1); announce(); } continue;
      }
      if (p.phase === 'fall') {
        p.t += dt;
        if (p.t >= p.T) land(p);
        else {
          const f = p.t / p.T, r = 1 - f; p.x = lerp(p.sx, p.ex, f); p.y = lerp(p.sy, p.ey, f); p.psi = p.psiT - p.spin * (p.T - p.t);
          p.th = p.thT + p.A1 * Math.sin(p.fw * (p.t - p.T)) * r; p.phi = p.phiT + p.A2 * Math.sin(p.fw * 0.8 * (p.t - p.T) + 1) * r;
          p.zc = p.z0 * (1 - f * f) - zmin(p.th, p.phi, hw, h2); p.soft = 2.6 * r * r;
        }
      }
      if (p.phase === 'down') {
        if (p.held) {
          const ox = p.x, oy = p.y, k = 1 - Math.exp(-dt * 24); p.x += (drag.tx - p.x) * k; p.y += (drag.ty - p.y) * k; const vx = (p.x - ox) / dt, vy = (p.y - oy) / dt; p.vx = lerp(p.vx, vx, 0.35); p.vy = lerp(p.vy, vy, 0.35);
          const om = clamp((drag.ox * vy - drag.oy * vx) / (drag.ox * drag.ox + drag.oy * drag.oy + (0.28 * w) ** 2) * 0.9, -4, 4); p.psi += om * dt; p.zc = lerp(p.zc, 2.2, 0.3); p.th = 0; bump(p, w, true); p.x = clamp(p.x, w * 0.3, W - w * 0.3); p.y = clamp(p.y, w * 0.4, H - w * 0.4);
        } else {
          if (p.tc < 0.16) {
            const was = p.tc; p.tc += dt; const th0 = p.thT ?? p.th, c = p.tc;
            // the far edge stands up for 40 ms, then the sheet claps flat, hops a hair and lies
            p.th = c < 0.04 ? th0 * (1 - 0.05 * (c / 0.04)) : c < 0.085 ? th0 * 0.95 * (1 - ((c - 0.04) / 0.045) ** 2) : c < 0.145 ? th0 * 0.07 * Math.sin(((c - 0.085) / 0.06) * Math.PI) : 0;
            if (was < 0.085 && c >= 0.085) { const sp0 = Math.hypot(p.vx, p.vy) || 1; p.vx += (p.vx / sp0) * 55; p.vy += (p.vy / sp0) * 55; }
            p.zc = -zmin(p.th, p.phi, hw, h2);
          } else { p.zc = lerp(p.zc, 0, 0.5); if (p.zc < 0.01) p.zc = 0; }
          const sp = Math.hypot(p.vx, p.vy);
          if (sp > 0) { const tt = Math.min(dt, sp / FR), d = sp * tt - 0.5 * FR * tt * tt, ns = Math.max(0, sp - FR * dt); p.x += (p.vx / sp) * d; p.y += (p.vy / sp) * d; p.vx = (p.vx / sp) * ns; p.vy = (p.vy / sp) * ns; if (ns < 3) p.vx = p.vy = 0; bump(p, w); }
          if (p.om) { const a = Math.abs(p.om), tt = Math.min(dt, a / AL), d = a * tt - 0.5 * AL * tt * tt, na = Math.max(0, a - AL * dt); p.psi += Math.sign(p.om) * d; p.om = Math.sign(p.om) * na; if (na < 0.02) p.om = 0; }
          const mx = w * 0.3, my = w * 0.4; if (p.x < mx || p.x > W - mx) { p.x = clamp(p.x, mx, W - mx); p.vx *= -0.3; } if (p.y < my || p.y > H - my) { p.y = clamp(p.y, my, H - my); p.vy *= -0.3; }
        }
        if (p.devOn && p.dev < dev()) { p.dev += dt; }
        if (p.scripted && p.tc >= 0.16 && !p.vx && !p.vy && !p.om) p.scripted = false;
      }
    }
  }
  const busy = (td = dev()) => pending.length > 0 || prints.some((p) => p.phase === 'fall' || p.sw || p.held || p.tc < 0.16 || p.vx || p.vy || p.om || p.zc > 0.01 || (p.devOn && p.dev < td));
  // ---- drawing
  function common(pr, p, w) {
    const { u } = pr, hw = w / 2, bs = bends(), sc = w / 290;
    gl.uniform4f(u('uView'), W, H, canvas.width / W, D); gl.uniform2f(u('uHalf'), hw, hh(w)); gl.uniform3f(u('uC'), p.x, p.y, p.zc); gl.uniform2f(u('uAx'), Math.cos(p.ba), Math.sin(p.ba));
    gl.uniform4f(u('uBd'), p.bA * sc * bs, p.s0, p.s1, p.s2); gl.uniform4f(u('uWav'), p.wv[0], p.wv[1], p.wv[2], p.wv[3] * sc * bs); gl.uniform4f(u('uLift'), p.l[0] * sc * bs, p.l[1] * sc * bs, p.l[2] * sc * bs, p.l[3] * sc * bs);
  }
  function draw() {
    if (!gl || !W) return; if (mip) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, T.pics); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); mip = false; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND);
    gl.useProgram(P.blit.g); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.table); gl.uniform1i(P.blit.u('uTex'), 0); gl.bindVertexArray(T.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); const td = dev();
    for (const p of prints.slice().sort((a, b) => a.order - b.order)) {
      const w = p.k * wB, hw = w / 2, h2 = hh(w), tilt = Math.abs(Math.sin(p.th)) * Math.hypot(hw, h2);
      // shadow
      { const sh = P.shadow, { u } = sh, hc = Math.max(0, p.zc - tilt * 0.3) + 2.4, sg = Math.min(1.5 + 0.14 * hc, 56), offx = LD[0] * hc, offy = LD[1] * hc;
        {
          gl.useProgram(sh.g); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); common(sh, p, w); gl.uniform2f(u('uYaw'), Math.cos(p.psi), Math.sin(p.psi)); gl.uniform2f(u('uTilt'), p.th, p.phi);;
          const ext = 2.7 * sg + tilt + 10; gl.uniform2f(u('uExt'), hw + ext, h2 + ext); gl.uniform2f(u('uOff'), offx, offy);
          gl.bindVertexArray(T.empty); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        } }
      // print
      { const pr = P.print, { u } = pr; gl.useProgram(pr.g); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); common(pr, p, w); gl.uniformMatrix3fv(u('uRot'), false, rot(p.psi, p.phi, p.th));
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D_ARRAY, T.pics); gl.uniform1i(u('uPics'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.label); gl.uniform1i(u('uLab'), 1);
        gl.uniform4f(u('uSt'), Math.min(p.pic, 9), clamp(p.dev / td, 0, 1), p.label && labelOn ? 1 : 0, p.soft); gl.uniform3f(u('uRim'), ...dyes.rim); gl.uniform3f(u('uInk'), ...dyes.ink); gl.uniform2f(u('uRb'), p.rb[0], p.rb[1]); gl.uniform1f(u('uGl'), p.gl);
        gl.bindVertexArray(T.vao); gl.drawElements(gl.TRIANGLES, T.n, gl.UNSIGNED_SHORT, 0); }
    }
    gl.bindVertexArray(null); gl.activeTexture(gl.TEXTURE0);
  }
  function frame(now) { raf = 0; if (dead || !gl || !W) return; const dt = clamp((now - last) / 1000, 0.001, 0.034); last = now; step(dt); draw(); if (busy() && seen) wake(); }
  const wake = () => { if (!raf && begun && !dead && gl && seen) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  // ---- the hand: pointer, press, drag, key
  const where = (e) => { const r = root.getBoundingClientRect(), k = r.width / (root.offsetWidth || 1) || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  function pick(x, y) {
    const list = prints.filter((p) => p.phase === 'down' && !p.sw).sort((a, b) => b.order - a.order);
    for (const p of list) { const w = p.k * wB, c = Math.cos(p.psi), s = Math.sin(p.psi), dx = x - p.x, dy = y - p.y, lx2 = c * dx + s * dy, ly2 = -s * dx + c * dy; if (Math.abs(lx2) < w / 2 && Math.abs(ly2) < hh(w)) return p; }
    return null;
  }
  function touch() {
    if (touched) return; touched = true;
    for (const p of prints) if (p.wait) { p.wait = false; if (calm()) p.dev = 999; else p.devOn = true; }
    if (calm()) draw(); wake();
  }
  on(root, 'pointermove', (e) => {
    const [x, y] = where(e), now = performance.now();
    if (drag && e.pointerId === drag.id) { drag.tx = x - drag.ox; drag.ty = y - drag.oy; if (Math.hypot(x - drag.x0, y - drag.y0) > 6) drag.moved = true; wake(); return; }
    root.toggleAttribute('data-over', !!pick(x, y));
    if (e.pointerType !== 'mouse' && !e.buttons) return;
    if (!trailOn) { trailOn = true; lx = x; ly = y; lt = now; acc = 0; touch(); return; }
    const dx = x - lx, dy = y - ly, d = Math.hypot(dx, dy), dtm = Math.max(1, now - lt); lx = x; ly = y; lt = now; pvx = lerp(pvx, (dx / dtm) * 1000, 0.35); pvy = lerp(pvy, (dy / dtm) * 1000, 0.35); touch();
    if (calm() || !begun) return; acc += d;
    if (acc >= clamp(num(o.gap, 240), 80, 700) && now - lastDrop > 110) { acc = 0; lastDrop = now; const sp = Math.hypot(pvx, pvy), ux = sp > 40 ? pvx / sp : 0, uy = sp > 40 ? pvy / sp : 0; drop([x, y], [x + ux * 30, y + uy * 30], pvx, pvy, 'hover'); }
  });
  on(root, 'pointerleave', () => { trailOn = false; root.removeAttribute('data-over'); });
  on(root, 'pointerdown', (e) => {
    if (e.button > 0 || !begun) return; const [x, y] = where(e); touch(); trailOn = false; const hit = pick(x, y);
    if (hit) { used = true; drag = { id: e.pointerId, p: hit, ox: x - hit.x, oy: y - hit.y, tx: hit.x, ty: hit.y, x0: x, y0: y, moved: false }; hit.held = true; hit.vx = hit.vy = 0; try { root.setPointerCapture(e.pointerId); } catch (err) { /* not capturable */ } root.setAttribute('data-grab', ''); wake(); }
    else drop([x, y], [x, y], 0, 0, 'press');
  });
  const release = (e, cancelled) => {
    if (!drag || e.pointerId !== drag.id) return; const d = drag, p = d.p; drag = null; p.held = false; root.removeAttribute('data-grab');
    if (!d.moved && !cancelled) { p.vx = p.vy = 0; const [x, y] = where(e); drop([x, y], [x, y], 0, 0, 'press'); return; }
    const sp = Math.hypot(p.vx, p.vy); if (calm()) p.vx = p.vy = 0; else if (sp > 1800) { p.vx *= 1800 / sp; p.vy *= 1800 / sp; } p.tc = 9; wake();
  };
  on(root, 'pointerup', (e) => release(e, false)); on(root, 'pointercancel', (e) => release(e, true));
  on(button, 'click', () => {
    touch(); spot += 1; const gx = (0.5 + 0.618034 * spot) % 1, gy = (0.5 + 0.381966 * spot * 1.7) % 1, x = W * (0.14 + 0.72 * gx), y = H * (0.2 + 0.6 * gy); drop([x, y], [x, y], 0, 0, 'press');
    if (live) live.textContent = `Print dropped. ${prints.filter((p) => !p.sw).length} on the table.`;
  });
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); gl = null; root.classList.add('is-flat'); });

  // ---- start
  const sizes = new ResizeObserver(() => {
    if (!gl) return; const had = W, ow = W, oh = H; if (!lay()) return;
    if (!had) { begun = false; gather(); label(); begin(); }
    else if (!used && (W !== ow || H !== oh)) { prints.length = 0; pending.length = 0; begun = false; begin(performance.now() - born > 4000); }
    else draw();
  });
  const sight = 'IntersectionObserver' in window ? new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && busy()) wake(); else if (!seen && raf) { cancelAnimationFrame(raf); raf = 0; } }) : null;
  dye();
  if (!setup()) root.classList.add('is-flat');
  else {
    sizes.observe(root); sight?.observe(root);
    if (ctl) on(ctl, 'load', () => { const s = set[0]; if (s) { s.focus = [0.5, 0.46]; put(0, ctl, s.focus); settle(); } });
    if (document.fonts) { on(document.fonts, 'loadingdone', () => { label(); }); if (!fontsOk()) document.fonts.load(FACE, String(o.words || 'a')).then(() => { if (!dead) label(); }).catch(() => {}); }
    lay(); if (W) { gather(); label(); begin(); }
  }
  return {
    update(next) {
      const was = { ...o }; o = { ...o, ...next }; if (!gl) return;
      dye(); if (W) { lay(); }
      if (o.words !== was.words) label();
      draw(); if (busy()) wake(); announce();
    },
    replay() { if (!gl || dead) return; prints.length = 0; pending.length = 0; begun = false; touched = false; used = false; nextPic = 6; begin(); },
    destroy() {
      dead = true; off.abort(); sizes.disconnect(); sight?.disconnect(); if (raf) cancelAnimationFrame(raf); raf = 0;
      try { const ext = gl && gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (err) { /* already gone */ }
      const fresh = canvas.cloneNode(false); canvas.replaceWith(fresh); gl = null; root.classList.remove('is-flat'); root.removeAttribute('data-over'); root.removeAttribute('data-grab'); root.removeAttribute('data-prints'); if (live) live.textContent = '';
    },
  };
}
