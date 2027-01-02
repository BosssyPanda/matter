// Bungee: one heavy black rubber button hung in four braided elastic cords. Everything is drawn live in WebGL2 from height fields
// (plate, rubber, braid, steel) lit by one lamp at the upper left; the physics is one rigid body on four chains of springs that only pull.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Design sizes in px on a part of 880 x 560; everything scales with the smaller side.
const SHAPES = {
  Bumper: { hw: 150, hh: 60, r: 34, e: [126, 36], tw: 206, th: 60 },
  Block: { hw: 118, hh: 74, r: 11, e: [96, 52], tw: 166, th: 74 },
  Round: { hw: 84, hh: 84, r: 84, e: [48, 48], tw: 104, th: 58, circle: 1 },
};
const N = 10, EPS = 0.14, DT = 1 / 960, MN = 0.02, KC = 180, KS = KC * N, CSG = 4, KB = 60, DN = 0.13, KH = 2800, CH = 12;
const THICK = 13, LH0 = 24.7, SHX = 0.458, SHY = 0.568;
const SIGN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

// The S-hook, drawn once: a wire with a bend at each end, turned so that the two bends lie on the x axis.
const HOOK = (() => {
  const pts = []; const arc = (cx, cy, r, a0, a1, n) => { for (let i = 0; i <= n; i++) { const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180; pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]); } };
  arc(6.5, 6.5, 6.5, -360, -90, 16); arc(27.5, -6.5, 6.5, 90, -180, 16);
  const b = 0.5543, c = Math.cos(b), s = Math.sin(b);
  return pts.map(([x, y]) => { x -= 6.5; y -= 6.5; return [x * c - y * s, x * s + y * c]; });
})();

// ---------------------------------------------------------------- shaders
const HEAD = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uBuf; uniform float uDpr; uniform vec2 uRes; uniform float uSc;
const vec3 LD = vec3(-.5014, -.6217, .6017);
const vec3 VH = vec3(-.2802, -.3474, .8950);
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p), u = f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h21(i), h21(i+vec2(1.,0.)), u.x), mix(h21(i+vec2(0.,1.)), h21(i+vec2(1.)), u.x), u.y); }
vec2 PX(){ return vec2(gl_FragCoord.x, uBuf.y - gl_FragCoord.y) / uDpr; }
float pool(vec2 p){ vec2 q = p / uRes; return 1.3 - .95 * smoothstep(0., 1.3, dot(q, vec2(.55, .8))); }
vec3 prep(vec3 c){ return -log(1. - min(c, vec3(.93))) / 1.3; }
vec3 tone(vec3 c){ return pow(1. - exp(-1.3 * max(c, vec3(0.))), vec3(.4545)); }
vec3 dith(vec3 c){ vec2 f = gl_FragCoord.xy; return c + (h21(f) + h21(f + 19.7) - 1.) / 255.; }
vec3 steel(vec3 n, vec3 alb, float pl){
  vec3 r = reflect(vec3(0., 0., -1.), n); float dl = dot(r, LD);
  float lamp = smoothstep(.88, .915, dl) * 1.1 + exp(-(1. - dl) * 8.) * .55;
  float sky = .07 + .26 * smoothstep(-.5, .9, -r.y) * (.5 + .5 * r.z);
  return alb * (sky + lamp * pl) + .012;
}
float sdRR(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
`;
const VS1 = `#version 300 es
in vec2 aP; uniform vec2 uRes;
void main(){ vec2 c = aP / uRes * 2. - 1.; gl_Position = vec4(c.x, -c.y, 0., 1.); }`;
const VS2 = `#version 300 es
in vec2 aP; in vec4 aA; in vec4 aB; uniform vec2 uRes; out vec4 vA; out vec4 vB;
void main(){ vA = aA; vB = aB; vec2 c = aP / uRes * 2. - 1.; gl_Position = vec4(c.x, -c.y, 0., 1.); }`;

const FS_BG = `${HEAD}
uniform vec3 uPlate; uniform vec2 uEye[4]; uniform vec2 uBc, uOff, uRot, uBHalf; uniform float uBRad, uBShape, uBlur, uHs, uPass;
uniform sampler2D uSh; uniform vec4 uShB[12]; uniform vec3 uCut[4];
out vec4 o;
float peel(vec2 p){ p += 2.6 * vec2(vn(p / 9.), vn(p / 9. + 7.)); return .6 * vn(p / 5. + 3.) + .4 * vn(p / 11.); }
float tubeSd(vec2 p, vec2 E, float R, float wr){ return abs(length(p - E) - R) - wr; }
vec4 eyeS(vec2 p, vec2 E, vec2 dir, float R, float wr){
  vec2 d2 = p - E; float d = length(d2); vec2 rd = d2 / max(d, 1e-3);
  float ring = d - R; float hh = sqrt(max(wr*wr - ring*ring, 0.));
  vec2 wd = -dir; float sa = atan(rd.x * wd.y - rd.y * wd.x, dot(rd, wd));
  float wk = 1. - smoothstep(.45, .785, abs(sa));
  float ww = wr * 1.25 * wk; float dd = ring - wr; float bead = 0., edge = 0.;
  if (ring > 0. && dd < ww && ww > .01) {
    float t = max(dd, 0.) / ww; edge = t;
    float f = fract(sa / 1.57 * 10.5 + .5 * t * t + .4 * dd / wr);
    float m = .5 + .5 * pow(f, .8) * (1. - smoothstep(.88, 1., f)) + .12 * smoothstep(.88, 1., f);
    bead = wr * .95 * wk * sqrt(max(1. - t*t, 0.)) * m;
  }
  float sd = abs(ring) - wr; if (ring > 0. && wk > .02) sd = min(sd, dd - ww);
  return vec4(max(hh, bead), sd, edge * wk, wk);
}
float segA(vec2 p, vec4 a, vec4 b){
  vec2 ab = b.xy - a.xy; float t = clamp(dot(p - a.xy, ab) / max(dot(ab, ab), 1e-4), 0., 1.);
  float d = length(p - a.xy - ab * t); float hw = mix(a.z, b.z, t), bl = mix(a.w, b.w, t);
  return (.62 * (2. * hw) / (2. * hw + 1.4 * bl) + .1) * (1. - smoothstep(-bl, bl, d - hw));
}
// Shadows of the cords and hooks: one distance to the whole rope (every segment), width and softness growing with the height along it.
float ropeShadow(vec2 p){
  float sh = 0.;
  for (int c = 0; c < 4; c++) {
    vec4 bb = uShB[c]; if (p.x < bb.x || p.x > bb.z || p.y < bb.y || p.y > bb.w) continue;
    vec4 pv = texelFetch(uSh, ivec2(c * 21, 0), 0);
    for (int k = 1; k < 21; k++) { vec4 cu = texelFetch(uSh, ivec2(c * 21 + k, 0), 0); sh = max(sh, segA(p, pv, cu)); pv = cu; }
  }
  for (int h = 0; h < 8; h++) {
    vec4 bb = uShB[4 + h]; if (p.x < bb.x || p.x > bb.z || p.y < bb.y || p.y > bb.w) continue;
    vec4 pv = texelFetch(uSh, ivec2(84 + h * 18, 0), 0);
    for (int k = 1; k < 18; k++) { vec4 cu = texelFetch(uSh, ivec2(84 + h * 18 + k, 0), 0); sh = max(sh, .5 * segA(p, pv, cu)); pv = cu; }
  }
  return sh;
}
vec4 eyes(vec2 p, float pl, inout float shade){
  vec3 ec = vec3(0.); float cv = 0.; float e = .9 / uDpr; vec2 hs = uRes * .5;
  for (int i = 0; i < 4; i++) {
    vec2 E0 = uEye[i]; vec2 dir = normalize(hs - E0); float R = 12.5 * uHs, wr = max(2.9 * uHs, 1.1);
    vec2 off = vec2(.833, 1.033) * wr * 1.3;
    shade *= 1. - .5 * (1. - smoothstep(-.5, 3.2 * uHs + 1., tubeSd(p - off, E0, R, wr)));
    shade *= 1. - .35 * (1. - smoothstep(0., 2.2 * uHs + .6, tubeSd(p, E0, R, wr)));
    vec4 a = eyeS(p, E0, dir, R, wr);
    float c = clamp(.5 - a.y * uDpr, 0., 1.);
    if (c > 0.) {
      vec4 b = eyeS(p + vec2(e, 0.), E0, dir, R, wr), c2 = eyeS(p + vec2(0., e), E0, dir, R, wr);
      vec3 ne = normalize(vec3(-(b.x - a.x) / e, -(c2.x - a.x) / e, 1.));
      vec3 base = mix(vec3(.46, .48, .54), vec3(.36, .36, .40), a.w);
      base = mix(base, vec3(.42, .27, .17), smoothstep(.55, 1., a.z) * a.w);
      vec3 col = tone(steel(ne, base, pl) * (1. - .2 * a.w)) * (.7 + .3 * smoothstep(-.2, 1., a.x / wr));
      ec = ec * (1. - c) + col * c; cv = cv + c * (1. - cv);
    }
  }
  return vec4(ec, cv);
}
void main(){
  vec2 p = PX(); float pl = pool(p);
  if (uPass > .5) {
    float m = 99.; for (int i = 0; i < 4; i++) m = min(m, length(p - uCut[i].xy) - uCut[i].z);
    if (m > 0.) discard;
    float sh = 1.; vec4 r = eyes(p, pl, sh); if (r.a <= 0.) discard;
    o = vec4(r.rgb, r.a); return;
  }
  vec2 hs = uRes * .5; float sd = sdRR(p - hs, hs, 8.);
  float cov = clamp(.5 - sd * uDpr, 0., 1.); if (cov <= 0.) { o = vec4(0.); return; }
  float e = 1.1 / uDpr;
  float h0 = peel(p), hx = peel(p + vec2(e, 0.)), hy = peel(p + vec2(0., e));
  vec3 n = normalize(vec3(-(hx - h0) * 1.1, -(hy - h0) * 1.1, 1.));
  if (sd > -3.) {
    vec2 g = vec2(sdRR(p - hs + vec2(.5, 0.), hs, 8.) - sdRR(p - hs - vec2(.5, 0.), hs, 8.), sdRR(p - hs + vec2(0., .5), hs, 8.) - sdRR(p - hs - vec2(0., .5), hs, 8.));
    n = normalize(vec3(n.xy + normalize(g + 1e-5) * 1.3 * smoothstep(-3., 0., sd), 1.));
  }
  vec3 alb = prep(uPlate);
  float E = .42 + 1.0 * pl * max(dot(n, LD), 0.);
  vec3 col = alb * E + .05 * pl * pow(max(dot(n, VH), 0.), 36.);
  float shade = 1.;
  vec2 q = p - uBc - uOff; q = vec2(uRot.x * q.x + uRot.y * q.y, -uRot.y * q.x + uRot.x * q.y);
  float d1 = uBShape > .5 ? length(q) - uBHalf.x : sdRR(q, uBHalf, uBRad);
  vec2 q2 = p - uBc; q2 = vec2(uRot.x * q2.x + uRot.y * q2.y, -uRot.y * q2.x + uRot.x * q2.y);
  float d2 = uBShape > .5 ? length(q2) - uBHalf.x : sdRR(q2, uBHalf, uBRad);
  shade *= 1. - .62 * (1. - smoothstep(-uBlur, uBlur, d1));
  shade *= 1. - .3 * (1. - smoothstep(-uBlur * 2.2, uBlur * 2.8, d2));
  vec4 ey = eyes(p, pl, shade);
  shade *= 1. - ropeShadow(p);
  vec3 disp = tone(col * shade) * (1. - ey.a) + ey.rgb;
  o = vec4(dith(disp) * cov, cov);
}`;

const FS_BTN = `${HEAD}
uniform sampler2D uMask; uniform vec2 uHalf, uBc, uRot, uTilt, uEyl[4]; uniform vec3 uWord, uCut[4];
uniform float uRad, uBs, uShape, uSlot, uPress, uDark, uSS, uWs, uCutOn;
out vec4 o;
float RR(vec2 q){ return uShape > .5 ? length(q) - uHalf.x : sdRR(q, uHalf, uRad); }
float Hh(vec2 q){
  float d = -RR(q);
  float t = clamp(d / 18., 0., 1.);
  float h = 18. * sqrt(max(1. - (1. - t) * (1. - t), 0.));
  float w = texture(uMask, q / (2. * uHalf) + .5).r; h += 2.6 * smoothstep(.15, .85, w);
  float gf = smoothstep(.22, .6, uBs * uDpr);
  h += gf * .03 * (vn(q / .8) - .5);
  for (int i = 0; i < 4; i++) {
    float dd = length(q - uEyl[i]) / uWs; float m = (dd - 8.2) / 2.3;
    if (dd < 10.6 && dd > 5.8) h += 2.4 * uWs * pow(max(1. - m * m, 0.), .45);
    h -= 4. * uWs * (1. - smoothstep(5.2, 5.9, dd));
  }
  return h;
}
vec3 shadeAt(vec2 q, vec2 P, out float wmat){
  float e = .6 / (uDpr * uBs);
  float h0 = Hh(q), hx = Hh(q + vec2(e, 0.)), hy = Hh(q + vec2(0., e));
  vec2 g = vec2(hx - h0, hy - h0) / e;
  vec2 kk = q / uHalf; float crown = smoothstep(2., 16., -RR(q));
  vec3 n = normalize(vec3(-g + uTilt + kk * vec2(.25, .3) * crown, 1.));
  n.xy = vec2(uRot.x * n.x - uRot.y * n.y, uRot.y * n.x + uRot.x * n.y);
  float pl = pool(P);
  float dm = 99.; for (int i = 0; i < 4; i++) dm = min(dm, length(q - uEyl[i]) / uWs);
  wmat = 0.;
  if (dm < 10.9 && dm > 5.5) { wmat = 1.; return tone(steel(n, vec3(.56, .58, .63), pl)); }
  if (dm <= 5.5) { wmat = 2.; return vec3(.03); }
  float ndl = max(dot(n, LD), 0.), nh = max(dot(n, VH), 0.);
  float top = uSlot > .5 ? 0. : smoothstep(.72, .86, texture(uMask, q / (2. * uHalf) + .5).r);
  float sw = texture(uMask, (q + vec2(-1.4, -1.8)) / (2. * uHalf) + .5).r;
  float ao = 1. - .4 * (1. - smoothstep(10.9, 15., dm));
  float dk = (1. - .3 * uPress) * (1. - .35 * uDark);
  vec3 c = vec3(.0125, .0125, .0138) * (.2 + 1.1 * pl * ndl) * dk * ao;
  c += pl * (.2 * pow(nh, 22.) + .02 * pow(nh, 7.)) * dk * vec3(1., 1., 1.04) * ao;
  c *= 1. - .6 * smoothstep(.3, .8, sw) * (1. - top);
  vec3 iv = uWord * (.3 + 1.0 * pl * ndl) * dk * .8 + pl * .03 * pow(nh, 12.) * dk;
  return mix(tone(c), tone(iv), top);
}
void main(){
  vec2 P0 = PX();
  if (uCutOn > .5) { float m = 99.; for (int i = 0; i < 4; i++) m = min(m, length(P0 - uCut[i].xy) - uCut[i].z); if (m > 0.) discard; }
  vec3 acc = vec3(0.); float accA = 0.; int NS = uSS > 1.5 ? 4 : 1;
  for (int s = 0; s < 4; s++) {
    if (s >= NS) break;
    vec2 P = P0 + (NS == 1 ? vec2(0.) : (vec2(float(s & 1), float(s >> 1)) - .5) * .5 / uDpr);
    vec2 q = P - uBc; q = vec2(uRot.x * q.x + uRot.y * q.y, -uRot.y * q.x + uRot.x * q.y) / uBs;
    float wm; vec3 c = shadeAt(q, P, wm);
    float cov = (uSlot > .5 || uCutOn > .5) ? 0. : clamp(.5 - RR(q) * uBs * uDpr, 0., 1.);
    float dm = 99.; for (int i = 0; i < 4; i++) dm = min(dm, length(q - uEyl[i]) / uWs);
    float wc = clamp(.5 - (dm - 10.5) * uWs * uBs * uDpr, 0., 1.);
    cov = max(cov, wc);
    acc += c * cov; accA += cov;
  }
  float a = accA / float(NS);
  if (a <= 0.) { o = vec4(0.); return; }
  o = vec4(clamp(acc / float(NS) + (h21(gl_FragCoord.xy) + h21(gl_FragCoord.xy + 19.7) - 1.) / 255. * a, 0., 1.), a);
}`;

const FS_RIB = `${HEAD}
in vec4 vA; in vec4 vB;
uniform float uMode, uRm, uWh, uBoost; uniform vec3 uCa, uCb;
out vec4 o;
float ropeH(float u, float v, float lam, float hw, float e, float aa, out float selA, out float gap, out float fib, out float whip, out float ao){
  v = clamp(v, -.985, .985); float Rm = uRm;
  float arc = asin(v) * Rm; float ps = 6.2832 * Rm / 7.; float tn = .7;
  float cA = (arc - u * tn) / ps, cB = (arc + u * tn) / ps;
  float open = smoothstep(1.08, 1.75, lam); float wf = .95 - .38 * open;
  float fa = fract(cA), fb = fract(cB); float tA = abs(fa - .5) * 2., tB = abs(fb - .5) * 2.;
  float hA = sqrt(clamp(1. - pow(tA / wf, 2.), 0., 1.)) * (1. - smoothstep(wf - aa, wf + aa, tA));
  float hB = sqrt(clamp(1. - pow(tB / wf, 2.), 0., 1.)) * (1. - smoothstep(wf - aa, wf + aa, tB));
  float over = smoothstep(-.3, .3, sin(3.14159 * cA) * sin(3.14159 * cB));
  float a = hA * mix(.5, 1., over), b = hB * mix(1., .5, over);
  float t = max(a, b);
  selA = smoothstep(-.1, .1, a - b); gap = 1. - smoothstep(0., .3, t);
  ao = 1. - .55 * clamp(min(a, b) * 1.8, 0., 1.);
  float fc = mix(fb, fa, selA); float thr = 6.2832 * Rm / 7. * wf / 4.5 * uDpr;
  float ridge = cos((fc - .5) * 6.2832 * 4.5) * smoothstep(1.2, 2.6, thr);
  fib = .5 + .5 * ridge;
  float tw = uWh / 8.; float rg = fract(abs(e) / tw);
  whip = 1. - smoothstep(uWh - 1., uWh, abs(e));
  float body = sqrt(1. - v * v) * hw;
  float th = mix(.2 * t + .022 * ridge * t, .2 * sqrt(max(1. - pow(2. * rg - 1., 2.), 0.)), whip);
  return body + th * hw;
}
void main(){
  vec2 P = PX(); float v = vA.y, hw = vA.z, lam = vA.w; vec2 T = normalize(vB.xy); vec2 Pd = vec2(-T.y, T.x);
  float pl = pool(P);
  float ps0 = 6.2832 * uRm / 7.;
  float aa = (fwidth(vA.x) * .7 + fwidth(asin(clamp(v, -.985, .985))) * uRm) / ps0;
  float cov = clamp((1. - abs(v)) * hw * uDpr + .5, 0., 1.);
  if (cov <= 0.) discard;
  if (uMode > .5) {
    vec3 n = normalize(vec3(v * Pd * .98, sqrt(max(1. - v * v, .03))));
    vec3 c = steel(n, vec3(.5, .52, .57), pl) * mix(.55, 1., sqrt(max(1. - v * v, 0.)));
    o = vec4(dith(tone(c)) * cov, cov); return;
  }
  float sA, gap, fib, wp, ao; float H0 = ropeH(vA.x, v, lam, hw, vB.w, aa, sA, gap, fib, wp, ao);
  float du = .6 / uDpr / lam, dv = .6 / uDpr / hw; float s2, g2, f2, w2, a2;
  float se = sign(dot(vec2(dFdx(vB.w), dFdy(vB.w)), T));
  float Hu = ropeH(vA.x + du, v, lam, hw, vB.w + se * du, aa, s2, g2, f2, w2, a2);
  float Hv = ropeH(vA.x, v - sign(v + 1e-4) * dv, lam, hw, vB.w, aa, s2, g2, f2, w2, a2);
  vec2 g = vec2((Hu - H0) / (du * lam), -sign(v + 1e-4) * (Hv - H0) / dv / hw);
  vec3 n = normalize(vec3(-(g.x * T + g.y * Pd), 1.));
  float open = smoothstep(1.08, 1.75, lam);
  vec3 alb = mix(prep(uCb), prep(uCa), sA);
  alb *= .96 + .08 * fib;
  alb = mix(alb, vec3(1., .97, .9) * dot(alb, vec3(.3, .5, .2)) * 1.12 + .05, .3 * open);
  alb = mix(alb, vec3(.012, .011, .014) * (1. + 4. * open), gap * (.55 + .35 * open));
  alb = mix(alb, vec3(.03, .032, .04) * (.8 + .6 * fib), wp);
  float aoT = ao * (1. - .6 * gap * (1. - wp));
  float E = (.26 + 1.0 * pl * max(dot(n, LD), 0.)) * aoT;
  vec3 col = alb * E * uBoost + .05 * pl * pow(max(dot(n, VH), 0.), 30.) * (1. - gap);
  o = vec4(dith(tone(col)) * cov, cov);
}`;

// ---------------------------------------------------------------- part
export function mount(root, options = {}) {
  let o = { reach: 90, shape: 'Bumper', ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const sig = off.signal;
  const canvas = document.createElement('canvas'); canvas.className = 'mt-bungee__canvas'; canvas.setAttribute('aria-hidden', 'true');
  root.insertBefore(canvas, root.firstChild);
  const probes = {};
  for (const k of ['p', 'a', 'b', 'w', 'k']) { const i = document.createElement('i'); i.className = 'mt-bungee__probe'; i.dataset.k = k; i.setAttribute('aria-hidden', 'true'); root.append(i); probes[k] = i; }
  const px1 = document.createElement('canvas'); px1.width = px1.height = 1; const c1 = px1.getContext('2d', { willReadFrequently: true });
  const lin = (css, fb) => {
    c1.clearRect(0, 0, 1, 1); c1.fillStyle = '#010203'; c1.fillStyle = css; c1.fillRect(0, 0, 1, 1);
    let d = c1.getImageData(0, 0, 1, 1).data; if (d[0] === 1 && d[1] === 2 && d[2] === 3) { c1.fillStyle = fb; c1.fillRect(0, 0, 1, 1); d = c1.getImageData(0, 0, 1, 1).data; }
    return [d[0], d[1], d[2]].map((c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  };
  let colW = [0.83, 0.8, 0.72]; let colP = [0.07, 0.07, 0.11]; let colA = [0.47, 0.75, 0.01]; let colB = [1, 0.2, 0.01];
  function colours() {
    const cs = getComputedStyle(root); const worn = cs.getPropertyValue('--mt-accent').trim() !== '';
    colP = lin(getComputedStyle(probes.p).color, '#4b4a5c'); colA = lin(getComputedStyle(probes.a).color, '#b9e41a'); colB = lin(getComputedStyle(probes[worn ? 'w' : 'b']).color, '#ff7a1c'); colW = lin(getComputedStyle(probes.k).color, '#ece7dc'); { const iv = [0.84, 0.8, 0.72]; const L = 0.2126 * colW[0] + 0.7152 * colW[1] + 0.0722 * colW[2]; const k = clamp((0.3 - L) / 0.3, 0, 1); colW = colW.map((c, i) => c + (iv[i] - c) * k); }
  }

  // ---- state
  let item = null; let custom = false; let addedClass = false;
  let W = 0, H = 0, sc = 1, hs = 1, dpr = 1, cx0 = 0, cy0 = 0, shape = SHAPES.Bumper;
  let hw = 0, hh = 0, rad = 0; let ey = []; let LH = 20;
  const b = { x: 0, y: 0, th: 0, vx: 0, vy: 0, om: 0 }; const pr = { v: 0, w: 0, t: 0 }; const jm = { v: 0, w: 0 }; let dark = { v: 0, t: 0 };
  let ropes = []; let eng = 0, engaged = false; let tg = [0, 0]; const ptr = { x: 0, y: 0, in: false, type: 'mouse' }; let drag = null; const keys = { x: 0, y: 0 };
  let dropped = false, seen = true, running = false, raf = 0, last = 0, acc = 0, calmFrames = 0, dead = false, moving = false;
  let gl = null; let progs = null; let vaoQ, vaoR, qbo, vbo, maskTex, shTex; const vb = new Float32Array(48000); let nv = 0; let maskOK = false;

  // ---- item (the thing that hangs): our black button, or whatever was put in its place
  function sync() {
    const next = [...root.children].find((c) => c !== canvas && !c.classList.contains('mt-bungee__probe')) || null;
    if (next === item) return;
    if (item && addedClass) item.classList.remove('mt-bungee__item');
    if (item) { item.style.removeProperty('transform'); }
    item = next; custom = !!item && !item.classList.contains('mt-bungee__btn'); addedClass = false;
    if (item && !item.classList.contains('mt-bungee__item')) { item.classList.add('mt-bungee__item'); addedClass = true; }
    if (item) { sizes.observe(item); item.addEventListener('pointerdown', down, { signal: sig }); item.addEventListener('keydown', keydown, { signal: sig }); item.addEventListener('keyup', keyup, { signal: sig }); item.addEventListener('lostpointercapture', up, { signal: sig }); }
    if (W) layout();
  }

  // ---- layout
  function layout() {
    W = root.offsetWidth; H = root.offsetHeight; if (W < 40 || H < 40 || !item) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2); while (W * H * dpr * dpr > 3.4e6 && dpr > 1) dpr -= 0.25;
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    sc = clamp(Math.min(W / 600, H / 400), 0.12, 2.2); hs = Math.max(sc * 0.72, 0.3); cx0 = W / 2; cy0 = H / 2; LH = LH0 * hs;
    shape = SHAPES[o.shape] || SHAPES.Bumper;
    if (custom) {
      root.style.setProperty('--bw', `${Math.round(W * 0.44)}px`); root.style.setProperty('--bh', `${Math.round(H * 0.5)}px`);
      hw = Math.max(item.offsetWidth, 24) / 2; hh = Math.max(item.offsetHeight, 24) / 2;
      const r = parseFloat(getComputedStyle(item).borderTopLeftRadius); rad = Math.min(Number.isFinite(r) ? r : 0, hw, hh);
      const a = hw + 3 * hs, c = hh + 3 * hs; ey = [[-a, -c], [a, -c], [a, c], [-a, c]];
    } else {
      hw = shape.hw * sc; hh = shape.hh * sc; rad = shape.r * sc;
      root.style.setProperty('--bw', `${Math.round(hw * 2)}px`); root.style.setProperty('--bh', `${Math.round(hh * 2)}px`); item.style.setProperty('--br', shape.circle ? '50%' : `${rad}px`);
      const e = shape.e; ey = SIGN.map(([sx, sy]) => [sx * e[0] * sc, sy * e[1] * sc]);
    }
    buildRopes(); if (!custom) buildMask();
    kick(true);
  }
  function buildRopes() {
    ropes = [];
    const m = clamp(40 * hs + 16, 22, 90);
    for (let i = 0; i < 4; i++) {
      const [sx, sy] = SIGN[i]; const Ex = cx0 + sx * (cx0 - m), Ey = cy0 + sy * (cy0 - m);
      const Bx = cx0 + ey[i][0], By = cy0 + ey[i][1]; let dx = Bx - Ex, dy = By - Ey; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const pgx = Ex + dx * 12.5 * hs, pgy = Ey + dy * 12.5 * hs; const wsd = (custom ? hs : sc) * 7.5; const ob = [-dx * wsd, -dy * wsd];
      const gx = pgx + dx * LH, gy = pgy + dy * LH; const tx = Bx + ob[0] - dx * LH, ty = By + ob[1] - dy * LH;
      const chord = Math.max(Math.hypot(tx - gx, ty - gy), 12); const L0 = chord / (1 + EPS);
      const r = { E: [Ex, Ey], pgx, pgy, ob, L0, l0: L0 / N, p: new Float64Array(2 * (N + 1)), v: new Float64Array(2 * (N + 1)), f: new Float64Array(2 * (N + 1)), hg: { a: Math.atan2(dy, dx), w: 0 }, hb: { a: Math.atan2(-dy, -dx), w: 0 }, slack: 0, d: [dx, dy] };
      for (let j = 0; j <= N; j++) { r.p[2 * j] = gx + ((tx - gx) * j) / N; r.p[2 * j + 1] = gy + ((ty - gy) * j) / N; }
      ropes.push(r);
    }
    b.x = b.y = b.th = b.vx = b.vy = b.om = 0;
    if (!calm.matches && !dropped) { b.y = -30 * sc; dropped = true; }
    pr.v = pr.w = jm.v = jm.w = 0;
  }

  // ---- the word, as a height field (moulded into the rubber)
  function buildMask() {
    if (!gl || custom || !item) return;
    const K = 2.2; const mw = Math.round(shape.hw * 2 * K), mh = Math.round(shape.hh * 2 * K);
    const c = document.createElement('canvas'); c.width = mw; c.height = mh; const x = c.getContext('2d', { willReadFrequently: true });
    const cs = getComputedStyle(item); let txt = (item.textContent || '').replace(/\s+/g, ' ').trim();
    if (cs.textTransform === 'uppercase') txt = txt.toUpperCase(); else if (cs.textTransform === 'lowercase') txt = txt.toLowerCase();
    const fam = cs.fontFamily || 'sans-serif'; const wt = cs.fontWeight || '800';
    const maxW = shape.tw * K, maxH = shape.th * K; const f = (s) => `${wt} ${s}px ${fam}`;
    let lines = [txt]; let size = maxH / 0.72;
    const fit = (ls, sz) => { x.font = f(sz); const w = Math.max(...ls.map((l) => x.measureText(l).width), 1); return Math.min(sz, sz * (maxW / w)); };
    size = fit(lines, size);
    if (size < 0.45 * (maxH / 0.72) && txt.includes(' ')) {
      const words = txt.split(' '); let best = 1, bd = 1e9; for (let i = 1; i < words.length; i++) { const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length); if (d < bd) { bd = d; best = i; } }
      lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')]; size = fit(lines, maxH / (2 * 0.72 + 0.2));
    }
    size = Math.max(size, 7 * K); x.font = f(size); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
    const cap = (x.measureText('H').actualBoundingBoxAscent || size * 0.72); const lh = cap * 1.25; const y0 = mh / 2 + cap / 2 - ((lines.length - 1) * lh) / 2;
    lines.forEach((l, i) => x.fillText(l, mw / 2, y0 + i * lh));
    const img = x.getImageData(0, 0, mw, mh).data; let a = new Float32Array(mw * mh); for (let i = 0; i < a.length; i++) a[i] = img[i * 4 + 3] / 255;
    const bl = (src, w, h, hor) => { const out = new Float32Array(src.length); const r = 1; const len = hor ? w : h, cnt = hor ? h : w;
      for (let l = 0; l < cnt; l++) { let s = 0; const at = (i) => (hor ? l * w + clamp(i, 0, len - 1) : clamp(i, 0, len - 1) * w + l); for (let i = -r; i <= r; i++) s += src[at(i)]; for (let i = 0; i < len; i++) { out[hor ? l * w + i : i * w + l] = s / (2 * r + 1); s += src[at(i + r + 1)] - src[at(i - r)]; } }
      return out; };
    for (let k = 0; k < 2; k++) { a = bl(a, mw, mh, true); a = bl(a, mw, mh, false); }
    gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, mw, mh, 0, gl.RED, gl.FLOAT, a); maskOK = true;
    if (!document.fonts.check(f(24), txt)) document.fonts.load(f(24), txt).then(() => { if (!dead) { buildMask(); draw(); } }).catch(() => {});
  }

  // ---- GL
  function build() {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return false;
    const mk = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const prog = (vs, fs, attrs) => { const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); p.loc = {}; return p; };
    progs = { bg: prog(VS1, FS_BG, ['aP']), btn: prog(VS1, FS_BTN, ['aP']), rib: prog(VS2, FS_RIB, ['aP', 'aA', 'aB']) };
    qbo = gl.createBuffer(); vbo = gl.createBuffer(); vaoQ = gl.createVertexArray(); vaoR = gl.createVertexArray();
    gl.bindVertexArray(vaoQ); gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(vaoR); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); [[0, 2, 0], [1, 4, 8], [2, 4, 24]].forEach(([i, n, off]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, 40, off); });
    gl.bindVertexArray(null);
    shTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(1024)); gl.activeTexture(gl.TEXTURE0);
    maskTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, maskTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, 1, 1, 0, gl.RED, gl.FLOAT, new Float32Array([0]));
    gl.enable(gl.BLEND);
    return true;
  }
  const U = (p, k, v, n) => {
    let l = p.loc[k]; if (l === undefined) l = p.loc[k] = gl.getUniformLocation(p, k); if (l === null) return;
    if (typeof v === 'number') gl.uniform1f(l, v); else gl[`uniform${n || (v.length === 3 ? 3 : 2)}fv`](l, v);
  };
  const common = (p) => { gl.useProgram(p); U(p, 'uBuf', [canvas.width, canvas.height]); U(p, 'uDpr', canvas.width / W); U(p, 'uRes', [W, H]); U(p, 'uSc', hs); };

  // ---- geometry of the ribbons (cords, wire, shadows)
  function push(x, y, u, v, hwv, lam, tx, ty, h, e) { const k = nv * 10; vb[k] = x; vb[k + 1] = y; vb[k + 2] = u; vb[k + 3] = v; vb[k + 4] = hwv; vb[k + 5] = lam; vb[k + 6] = tx; vb[k + 7] = ty; vb[k + 8] = h; vb[k + 9] = e; nv++; }
  function strip(list, ranges) {
    const start = nv; const pad = 1.2 / dpr;
    for (const s of list) {
      const [x, y, tx0, ty0, u, hwv, lam, h, e] = s; const tl = Math.hypot(tx0, ty0) || 1; const tx = tx0 / tl, ty = ty0 / tl;
      const hg = hwv + pad; const nx = -ty, ny = tx, vv = hg / hwv;
      push(x + nx * hg, y + ny * hg, u, vv, hwv, lam, tx, ty, h, e); push(x - nx * hg, y - ny * hg, u, -vv, hwv, lam, tx, ty, h, e);
    }
    ranges.push([start, nv - start]);
  }
  function cordList(r, Hb, tk, whE) {
    const p = r.p; const lam = []; const seg = (j) => Math.hypot(p[2 * j + 2] - p[2 * j], p[2 * j + 3] - p[2 * j + 1]) / r.l0;
    for (let j = 0; j <= N; j++) lam.push(j === 0 ? seg(0) : j === N ? seg(N - 1) : 0.5 * (seg(j - 1) + seg(j)));
    const nodeA = (j) => { const u = j * r.l0; const e = Math.min(u, r.L0 - u); const l = clamp(lam[j], 0.6, 3); const ef = 0.58 + 0.42 * smooth(0, whE * 1.3, e); return [u, (tk / 2) * Math.pow(l, -0.5) * (1 + 0.3 * jm.v) * ef, l, Hb * (0.08 + 0.92 * (j / N)), e]; };
    const A = []; for (let j = 0; j <= N; j++) A.push(nodeA(j)); const K = 4; const out = [];
    const P = (j) => [p[2 * clamp(j, 0, N)], p[2 * clamp(j, 0, N) + 1]];
    for (let j = 0; j <= N; j++) {
      for (let k = 0; k < (j === N ? 1 : K); k++) {
        const t = k / K; const p0 = P(j - 1), p1 = P(j), p2 = P(j + 1), p3 = P(j + 2); const t2 = t * t, t3 = t2 * t; const pt = [0, 0], d = [0, 0];
        for (let c = 0; c < 2; c++) {
          pt[c] = 0.5 * (2 * p1[c] + (-p0[c] + p2[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t2 + (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t3);
          d[c] = 0.5 * (-p0[c] + p2[c] + 2 * (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t + 3 * (-p0[c] + 3 * p1[c] - 3 * p2[c] + p3[c]) * t2);
        }
        const a = A[j], c2 = A[Math.min(j + 1, N)]; const m = (q) => a[q] + (c2[q] - a[q]) * t;
        out.push([pt[0], pt[1], d[0], d[1], m(0), m(1), m(2), m(3), m(4)]);
      }
    }
    return out;
  }
  function hookList(pxv, pyv, ang, h) {
    const c = Math.cos(ang), s = Math.sin(ang); const out = []; const wr = Math.max(2.3 * hs, 0.9);
    for (let i = 0; i < HOOK.length; i++) {
      const a = HOOK[Math.max(i - 1, 0)], z = HOOK[Math.min(i + 1, HOOK.length - 1)];
      const w = (q) => [pxv + (c * q[0] - s * q[1]) * hs, pyv + (s * q[0] + c * q[1]) * hs]; const P0 = w(HOOK[i]), A0 = w(a), Z0 = w(z);
      out.push([P0[0], P0[1], Z0[0] - A0[0], Z0[1] - A0[1], i * 2, wr, 1, Math.min(h, 9 * hs), 99, h]);
    }
    return out;
  }

  // ---- drawing
  const shd = new Float32Array(1024);
  function capped(list) {
    const r = list[0][5];
    const mk = (s, sg) => { const tl = Math.hypot(s[2], s[3]) || 1; return [1, 2, 3, 4].map((i) => { const a = (i / 4) * Math.PI / 2; return [s[0] + sg * (s[2] / tl) * r * Math.sin(a), s[1] + sg * (s[3] / tl) * r * Math.sin(a), s[2], s[3], s[4], Math.max(r * Math.cos(a), 0.12), s[6], s[7], s[8], s[9]]; }); };
    return [...mk(list[0], -1).reverse(), ...list, ...mk(list[list.length - 1], 1)];
  }
  function draw() {
    if (!gl || !W || !item) return;
    const press = clamp(pr.v, -0.2, 1.3); const Hb = 26 * hs * (1 - 0.3 * press); const bs = custom ? 1 - 0.035 * press : sc * (1 - 0.035 * press);
    const cs = Math.cos(b.th), sn = Math.sin(b.th); const bcx = cx0 + b.x, bcy = cy0 + b.y;
    const hwp = custom ? hw * bs : shape.hw * bs, hhp = custom ? hh * bs : shape.hh * bs, radp = custom ? rad * bs : shape.r * bs;
    const tk = Math.max(THICK * sc, 2.8); const whE = 12 * hs;
    // ribbons and the shadow field
    nv = 0; const cd = [], hk = []; const hooks = []; const bb = []; const eyeW = [];
    const texel = (x, y, hw0, h, hb) => [x + h * SHX, y + h * SHY, hw0, 0.8 + 0.3 * hb];
    const box = (pts) => { let a = 1e9, c = 1e9, d = -1e9, e = -1e9, m = 0; for (const t of pts) { a = Math.min(a, t[0]); d = Math.max(d, t[0]); c = Math.min(c, t[1]); e = Math.max(e, t[1]); m = Math.max(m, t[2] + 2.2 * t[3]); } return [a - m, c - m, d + m, e + m]; };
    const cuts = []; const bcuts = []; const ws = custom ? hs : bs;
    for (let i = 0; i < 4; i++) {
      const r = ropes[i]; const lst = cordList(r, Hb, tk, whE); r.lst = lst;
      const pts = []; for (let k = 0; k <= 40; k += 2) { const s = lst[k]; pts.push(texel(s[0], s[1], s[5], s[7], s[7])); }
      pts.forEach((t, k) => shd.set(t, (i * 21 + k) * 4)); bb[i] = box(pts);
      const bxw = cx0 + b.x + cs * ey[i][0] - sn * ey[i][1], byw = cy0 + b.y + sn * ey[i][0] + cs * ey[i][1];
      const pbx = bxw + cs * r.ob[0] - sn * r.ob[1], pby = byw + sn * r.ob[0] + cs * r.ob[1];
      hooks.push(hookList(r.pgx, r.pgy, r.hg.a, 2.2 * hs), hookList(pbx, pby, r.hb.a, Hb * 0.95));
      eyeW.push(r.E[0], r.E[1]);
      const tx = -r.d[1], ty = r.d[0]; cuts.push(r.pgx + tx * 6.2 * hs - r.d[0] * hs, r.pgy + ty * 6.2 * hs - r.d[1] * hs, 4.2 * hs);
      const ol = Math.hypot(r.ob[0], r.ob[1]) || 1; const ox = (cs * r.ob[0] - sn * r.ob[1]) / ol, oy = (sn * r.ob[0] + cs * r.ob[1]) / ol;
      const R1 = 8.2 * ws, R2 = 6.5 * hs, xx = (R1 * R1 - R2 * R2 + ol * ol) / (2 * ol), yy = Math.sqrt(Math.max(R1 * R1 - xx * xx, 0)); bcuts.push(bxw + ox * xx - oy * yy, byw + oy * xx + ox * yy, 4.2 * hs);
    }
    hooks.forEach((h, j) => { const pts = []; for (let k = 0; k < h.length; k += 2) pts.push(h[k]); pts.push(h[h.length - 1]); const tx = pts.map((s) => texel(s[0], s[1], s[5], s[9], s[7])); tx.forEach((t, k) => shd.set(t, (84 + j * 18 + k) * 4)); bb[4 + j] = box(tx); });
    for (const r of ropes) strip(r.lst, cd);
    for (const h of hooks) strip(capped(h), hk);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    // plate, eyes, shadows
    let p = progs.bg; common(p);
    U(p, 'uPlate', colP); U(p, 'uEye', eyeW); U(p, 'uBc', [bcx, bcy]); U(p, 'uOff', [SHX * Hb, SHY * Hb]); U(p, 'uRot', [cs, sn]);
    U(p, 'uBHalf', [hwp, hhp]); U(p, 'uBRad', radp); U(p, 'uBShape', !custom && shape.circle ? 1 : 0); U(p, 'uBlur', 5 + 0.5 * Hb); U(p, 'uHs', hs); U(p, 'uPass', 0);
    U(p, 'uShB', bb.flat(), 4); U(p, 'uCut', cuts, 3);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 256, 1, gl.RGBA, gl.FLOAT, shd); gl.uniform1i(gl.getUniformLocation(p, 'uSh'), 1);
    gl.bindVertexArray(vaoQ); gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, W, 0, 0, H, W, H]), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // cords
    gl.bindVertexArray(vaoR); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, vb.subarray(0, nv * 10), gl.DYNAMIC_DRAW);
    p = progs.rib; common(p); U(p, 'uRm', tk / 2); U(p, 'uWh', whE); U(p, 'uCa', colA); U(p, 'uCb', colB); U(p, 'uBoost', 1 + 0.1 * jm.v); U(p, 'uMode', 0);
    for (const [s0, n] of cd) gl.drawArrays(gl.TRIANGLE_STRIP, s0, n);
    // button
    p = progs.btn; common(p);
    const half = custom ? [hw, hh] : [shape.hw, shape.hh]; const m = 18; const hx = hwp + m, hy = hhp + m;
    const corner = (sx, sy) => [bcx + cs * sx * hx - sn * sy * hy, bcy + sn * sx * hx + cs * sy * hy];
    gl.bindVertexArray(vaoQ); gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...corner(-1, -1), ...corner(1, -1), ...corner(-1, 1), ...corner(1, 1)]), gl.DYNAMIC_DRAW);
    U(p, 'uHalf', half); U(p, 'uBc', [bcx, bcy]); U(p, 'uRot', [cs, sn]); U(p, 'uRad', custom ? rad : shape.r); U(p, 'uBs', bs); U(p, 'uShape', !custom && shape.circle ? 1 : 0);
    U(p, 'uSlot', custom ? 1 : 0); U(p, 'uPress', press); U(p, 'uDark', dark.v); U(p, 'uSS', moving ? 1 : 4); U(p, 'uWs', custom ? hs : 1); U(p, 'uWord', colW); U(p, 'uCutOn', 0); U(p, 'uCut', bcuts, 3);
    const tl = Math.max(o.reach * sc, 1); U(p, 'uTilt', [clamp((b.x / tl) * 0.2, -0.25, 0.25), clamp((b.y / tl) * 0.2, -0.25, 0.25)]);
    U(p, 'uEyl', (custom ? ey : SIGN.map(([sx, sy]) => [sx * shape.e[0], sy * shape.e[1]])).flat());
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.uniform1i(gl.getUniformLocation(p, 'uMask'), 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    // hooks
    gl.bindVertexArray(vaoR); p = progs.rib; common(p); U(p, 'uMode', 1); U(p, 'uRm', tk / 2); U(p, 'uWh', whE); U(p, 'uCa', colA); U(p, 'uCb', colB); U(p, 'uBoost', 1);
    for (const [s0, n] of hk) gl.drawArrays(gl.TRIANGLE_STRIP, s0, n);
    // one side of every bow goes under its ring and its eyelet: draw those few pixels of ring and washer again on top of the hook
    gl.bindVertexArray(vaoQ); p = progs.bg; common(p); U(p, 'uPass', 1); U(p, 'uEye', eyeW); U(p, 'uHs', hs); U(p, 'uCut', cuts, 3);
    gl.bindBuffer(gl.ARRAY_BUFFER, qbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, W, 0, 0, H, W, H]), gl.DYNAMIC_DRAW);
    gl.activeTexture(gl.TEXTURE1); gl.uniform1i(gl.getUniformLocation(p, 'uSh'), 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    p = progs.btn; common(p); U(p, 'uCutOn', 1); U(p, 'uCut', bcuts, 3);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...corner(-1, -1), ...corner(1, -1), ...corner(-1, 1), ...corner(1, 1)]), gl.DYNAMIC_DRAW); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(gl.getUniformLocation(p, 'uMask'), 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null);
    item.style.transform = `translate(-50%, -50%) translate(${b.x.toFixed(2)}px, ${b.y.toFixed(2)}px) rotate(${b.th.toFixed(4)}rad) scale(${(1 - 0.035 * press).toFixed(4)})`;
  }

  // ---- physics (fixed step, so that it behaves the same at 60 and 120 pictures a second)
  const CB = 7.6;
  function sub() {
    const cs = Math.cos(b.th), sn = Math.sin(b.th), bcx = cx0 + b.x, bcy = cy0 + b.y; const IB = (hw * hw + hh * hh) / 3 + 1;
    let Fx = 0, Fy = 0, Tq = 0;
    pr.w += (-1600 * (pr.v - pr.t) - 48 * pr.w) * DT; pr.v += pr.w * DT; jm.w += (-1400 * jm.v - 14 * jm.w) * DT; jm.v += jm.w * DT;
    for (let i = 0; i < 4; i++) {
      const r = ropes[i], p = r.p, v = r.v, f = r.f; f.fill(0);
      const bx = bcx + cs * ey[i][0] - sn * ey[i][1], by = bcy + sn * ey[i][0] + cs * ey[i][1];
      const pbx = bx + cs * r.ob[0] - sn * r.ob[1], pby = by + sn * r.ob[0] + cs * r.ob[1];
      let g = r.hg; g.w += (-KH * wrap(g.a - Math.atan2(p[3] - r.pgy, p[2] - r.pgx)) - CH * g.w) * DT; g.a += g.w * DT;
      let nx = r.pgx + Math.cos(g.a) * LH, ny = r.pgy + Math.sin(g.a) * LH; v[0] = (nx - p[0]) / DT; v[1] = (ny - p[1]) / DT; p[0] = nx; p[1] = ny;
      const q = 2 * (N - 1), qn = 2 * N; g = r.hb; g.w += (-KH * wrap(g.a - Math.atan2(p[q + 1] - pby, p[q] - pbx)) - CH * g.w) * DT; g.a += g.w * DT;
      nx = pbx + Math.cos(g.a) * LH; ny = pby + Math.sin(g.a) * LH; v[qn] = (nx - p[qn]) / DT; v[qn + 1] = (ny - p[qn + 1]) / DT; p[qn] = nx; p[qn + 1] = ny;
      for (let j = 0; j < N; j++) {
        const k = 2 * j, dx = p[k + 2] - p[k], dy = p[k + 3] - p[k + 1], len = Math.hypot(dx, dy); if (len < 1e-6) continue;
        const ux = dx / len, uy = dy / len, ext = len - r.l0; if (ext <= 0) continue;
        const F = Math.max(KS * ext + CSG * ((v[k + 2] - v[k]) * ux + (v[k + 3] - v[k + 1]) * uy), 0);
        f[k] += F * ux; f[k + 1] += F * uy; f[k + 2] -= F * ux; f[k + 3] -= F * uy;
      }
      for (let j = 1; j < N; j++) {
        const k = 2 * j, lx = 0.5 * (p[k - 2] + p[k + 2]) - p[k], ly = 0.5 * (p[k - 1] + p[k + 3]) - p[k + 1];
        f[k] += KB * lx; f[k + 1] += KB * ly; f[k - 2] -= 0.5 * KB * lx; f[k - 1] -= 0.5 * KB * ly; f[k + 2] -= 0.5 * KB * lx; f[k + 3] -= 0.5 * KB * ly;
      }
      const ge = 2200 * sc * r.slack;
      for (let j = 1; j < N; j++) { const k = 2 * j; f[k + 1] += MN * ge; v[k] += ((f[k] - DN * v[k]) / MN) * DT; v[k + 1] += ((f[k + 1] - DN * v[k + 1]) / MN) * DT; p[k] += v[k] * DT; p[k + 1] += v[k + 1] * DT; }
      Fx += f[qn]; Fy += f[qn + 1]; Tq += (pbx - bcx) * f[qn + 1] - (pby - bcy) * f[qn];
    }
    if (drag) {
      const wx = bcx + cs * drag.gx - sn * drag.gy, wy = bcy + sn * drag.gx + cs * drag.gy;
      const ax = cx0 + drag.gx, ay = cy0 + drag.gy; let dx = ptr.x - ax, dy = ptr.y - ay; const m = Math.hypot(dx, dy); const mx = 175 * sc;
      if (m > 1e-3) { const k = (mx * Math.tanh(m / mx)) / m; dx *= k; dy *= k; }
      const vx = b.vx - b.om * (wy - bcy), vy = b.vy + b.om * (wx - bcx);
      const fx = 3500 * (ax + dx - wx) - 60 * vx, fy = 3500 * (ay + dy - wy) - 60 * vy; Fx += fx; Fy += fy; Tq += (wx - bcx) * fy - (wy - bcy) * fx;
    } else if (eng > 0) { Fx += 1300 * (cx0 + tg[0] * eng - bcx); Fy += 1300 * (cy0 + tg[1] * eng - bcy); }
    Fx -= CB * b.vx; Fy -= CB * b.vy; Tq -= 2 * 0.3 * 17 * IB * b.om;
    b.vx += Fx * DT; b.vy += Fy * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.om += (Tq / IB) * DT; b.th += b.om * DT; b.th = clamp(b.th, -0.5, 0.5);
  }
  function aim(dt) {
    let want = false; const reach = o.reach * sc;
    if (!drag && ptr.in && ptr.type !== 'touch') {
      const dx = ptr.x - cx0, dy = ptr.y - cy0, d = Math.hypot(dx, dy); const R = hw + reach * 1.8;
      if (d < R * (engaged ? 1 : 0.92)) { want = true; const m = reach * Math.tanh((d * 0.6) / Math.max(reach, 1)); const k = d > 1e-3 ? m / d : 0; tg = [dx * k, dy * k]; }
    }
    if (keys.x || keys.y) { want = true; tg = [keys.x * reach, keys.y * reach]; }
    if (want) { engaged = true; eng = Math.min(1, eng + dt * 6); } else { engaged = false; eng = 0; }
    for (const r of ropes) { const c = Math.hypot(r.p[2 * N] - r.p[0], r.p[2 * N + 1] - r.p[1]); r.slack = smooth(0, 1, (r.L0 - c) / (0.05 * r.L0)); }
  }
  function frame(t) {
    raf = 0; if (dead) return; if (!seen) { running = false; return; }
    const dt = Math.min(0.05, Math.max(0, t - last) / 1000 || 0.016); last = t;
    if (calm.matches) {
      pr.v += (pr.t - pr.v) * Math.min(1, dt / 0.06); dark.v += (dark.t - dark.v) * Math.min(1, dt / 0.06); moving = Math.abs(pr.t - pr.v) > 0.004 || Math.abs(dark.t - dark.v) > 0.004;
      if (!moving) { pr.v = pr.t; dark.v = dark.t; }
      draw(); if (moving) raf = requestAnimationFrame(frame); else running = false; return;
    }
    aim(dt); acc += dt; let n = 0; while (acc >= DT && n < 80) { sub(); acc -= DT; n++; } if (n >= 80) acc = 0;
    let ke = b.vx * b.vx + b.vy * b.vy + b.om * b.om * hw * hw; let nk = 0; for (const r of ropes) for (let j = 1; j < N; j++) nk += r.v[2 * j] ** 2 + r.v[2 * j + 1] ** 2;
    const still = ke < 0.04 * sc * sc && nk < 8 * sc * sc && Math.abs(pr.w) < 0.05 && Math.abs(jm.w) < 0.05 && Math.abs(pr.v - pr.t) < 0.004 && (eng === 0 || eng >= 1 || !engaged);
    calmFrames = still ? calmFrames + 1 : 0; moving = calmFrames < 14; draw();
    if (moving) raf = requestAnimationFrame(frame); else running = false;
  }
  function kick(fresh) { if (dead || !gl || !W) return; if (fresh) { calmFrames = 0; moving = true; } if (!running && seen) { running = true; last = performance.now(); acc = 0; calmFrames = 0; moving = true; raf = requestAnimationFrame(frame); } }

  // ---- pointer and keys
  const local = (e) => { const r = root.getBoundingClientRect(); const k = r.width / (root.offsetWidth || 1) || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  root.addEventListener('pointermove', (e) => { [ptr.x, ptr.y] = local(e); ptr.in = true; ptr.type = e.pointerType; if (calm.matches && !drag) { dark.t = Math.hypot(ptr.x - cx0, ptr.y - cy0) < hw ? 1 : 0; } kick(); }, { signal: sig });
  root.addEventListener('pointerleave', () => { if (!drag) { ptr.in = false; dark.t = 0; kick(); } }, { signal: sig });
  function pressDown(sgn) {
    pr.t = 1; if (calm.matches) { kick(); return; }
    jm.w += 9; ropes.forEach((r, i) => { const s = i % 2 ? 1 : -1; const nx = -r.d[1], ny = r.d[0]; for (let j = 1; j < N; j++) { const a = 220 * sc * Math.sin((Math.PI * j) / N) * s; r.v[2 * j] += nx * a; r.v[2 * j + 1] += ny * a; } r.hg.w += 14 * s * sgn; r.hb.w -= 14 * s * sgn; });
    kick();
  }
  function down(e) {
    if (e.button > 0) return; [ptr.x, ptr.y] = local(e); ptr.in = true; ptr.type = e.pointerType;
    try { item.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ }
    if (!calm.matches) { const dx = ptr.x - (cx0 + b.x), dy = ptr.y - (cy0 + b.y), c = Math.cos(b.th), s = Math.sin(b.th); drag = { id: e.pointerId, gx: c * dx + s * dy, gy: -s * dx + c * dy }; }
    pressDown(1);
  }
  function up() { if (drag || pr.t) { drag = null; pr.t = 0; if (!calm.matches) jm.w += 3; kick(); } }
  root.addEventListener('pointerup', up, { signal: sig }); root.addEventListener('pointercancel', up, { signal: sig });
  function keydown(e) {
    const a = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (a) { e.preventDefault(); keys.x = a[0]; keys.y = a[1]; kick(); } else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) pressDown(1);
  }
  function keyup(e) { if (e.key.startsWith('Arrow')) { keys.x = keys.y = 0; kick(); } else if (e.key === 'Enter' || e.key === ' ') up(); }
  const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) kick(); }); io.observe(root);
  const sizes = new ResizeObserver(() => { if (!dead) layout(); }); sizes.observe(root);
  const mo = new MutationObserver(() => sync()); mo.observe(root, { childList: true });
  document.fonts?.addEventListener('loadingdone', () => { if (!dead) { buildMask(); kick(true); } }, { signal: sig });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); gl = null; }, { signal: sig });
  canvas.addEventListener('webglcontextrestored', () => { try { if (build()) { buildMask(); kick(true); } } catch { root.classList.add('mt-bungee--flat'); } }, { signal: sig });

  let ok = false;
  try { ok = build(); } catch { ok = false; }
  if (!ok) root.classList.add('mt-bungee--flat');
  colours(); sync(); layout();

  return {
    update(next) {
      const was = o.shape; o = { ...o, ...next }; colours(); sync();
      if (W && was !== o.shape) layout(); else buildMask();
      kick(true);
    },
    destroy() {
      dead = true; cancelAnimationFrame(raf); off.abort(); io.disconnect(); sizes.disconnect(); mo.disconnect();
      if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove(); Object.values(probes).forEach((i) => i.remove());
      if (item) { item.style.removeProperty('transform'); item.style.removeProperty('--br'); if (!item.getAttribute('style')) item.removeAttribute('style'); if (addedClass) item.classList.remove('mt-bungee__item'); }
      root.style.removeProperty('--bw'); root.style.removeProperty('--bh'); root.classList.remove('mt-bungee--flat');
      if (!root.getAttribute('style')) root.removeAttribute('style');
    },
  };
}
