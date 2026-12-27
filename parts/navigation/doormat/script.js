// A coir doormat on stone tiles, seen from above, in WebGL2. About 65,000 single fibres are drawn as thin curved ribbons (instanced, positions worked out on the chip from the instance number),
// the greeting is a mask in canvas 2D that decides which fibres are dyed, the floor is one full-screen pass (tiles, grout, honed shine, the shadow of the mat).
// Another language: the mat is thrown up, turned over once in true perspective (black waffle rubber on the back), lands with a slap, dust, one pixel of tremble.
// At rest no frame is drawn.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const easeOut = (t) => 1 - (1 - clamp(t, 0, 1)) ** 3;
const hash = (n, s = 0) => { let h = Math.imul((n | 0) + 7919 + s * 104729, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };

const LANGS = 'English | en | Hello ; Français | fr | Bonjour ; Deutsch | de | Hallo ; Español | es | Hola ; Italiano | it | Ciao';
const FACE = '"Boldonse", "Arial Black", sans-serif';
const FLIP_MS = 620, DROP_MS = 340, REST_MS = 600, BRUSH_MS = 900;
const SLATE = ['#2F363D', '#1E242A'];

// ---------------------------------------------------------------------------------------------------- shaders
const COMMON = `
precision highp float; precision highp int; precision highp sampler2D;
const float PI = 3.14159265;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(uint v) { return float(pcg(v)) * (1.0 / 4294967295.0); }
float h2(vec2 i) { return rnd(uint(int(i.x) + 32768) * 1597334677u ^ uint(int(i.y) + 32768) * 3812015801u); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
vec3 finish(vec3 c, vec2 fc) { c = 1.0 - exp(-1.25 * max(c, 0.0)); c = pow(c, vec3(1.0 / 2.2)); return c + (h2(fc) - 0.5) * (1.0 / 255.0); }
uniform vec4 uCam; uniform vec2 uCamC;
vec4 project(vec3 p) {
  float w = (uCam.z - p.z) / uCam.z;
  vec2 d = (p.xy - uCamC) * vec2(2.0 / uCam.x, -2.0 / uCam.y);
  vec2 cn = vec2(2.0 * uCamC.x / uCam.x - 1.0, 1.0 - 2.0 * uCamC.y / uCam.y);
  return vec4(d + cn * w, w - 0.8, w);
}`;
const MATUNI = `
uniform vec3 uC; uniform mat3 uR; uniform vec4 uCurl; uniform float uSq;
vec2 curlGrad(vec2 p) { vec2 d = p - uCurl.xy; float r = length(d), k = max(0.0, 1.0 - r / uCurl.w); return r > 1e-3 ? d / r * (-2.0 * uCurl.z * k / uCurl.w) : vec2(0.0); }
vec3 deform(vec3 p) { float f = max(0.0, 1.0 - length(p.xy - uCurl.xy) / uCurl.w); p.z += uCurl.z * f * f; return p; }
float sdRR(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }`;

const BLADE_VS = `#version 300 es${COMMON}${MATUNI}
uniform vec4 uGA, uGB, uFib; uniform float uFuzz, uFuzz2;
uniform vec3 uL, uCoirA, uCoirB, uDye;
uniform vec4 uBr[32]; uniform float uBk[32]; uniform int uNB;
uniform sampler2D uMask;
out float vS, vZ, vTip, vLit, vAO, vBend;
out vec3 vT, vWax, vAlb;
void main() {
  int vid = gl_VertexID, id = gl_InstanceID, nx = int(uGB.x);
  uint b = uint(id) * 11u + uint(uFib.x);
  vec2 jit = vec2(rnd(b + 1u), rnd(b + 2u)) - 0.5;
  vec2 root = (vec2(float(id % nx), float(id / nx)) + 0.5 + jit * 0.9) * uGA.z - uGA.xy;
  float sd = sdRR(root, uGA.xy, uGA.w);
  if (sd > -0.4) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float rl = rnd(b + 3u), ra = rnd(b + 4u), rm = rnd(b + 5u), rc = rnd(b + 6u), rd = rnd(b + 7u), rt = rnd(b + 8u);
  float Hp = uGB.z;
  float Lh = Hp * uFib.y * (0.82 + 0.18 * rl + 0.06 * (vn(root / 90.0 + 5.3) - 0.5));
  if (rnd(b + 9u) < 0.08) Lh *= 0.60 + 0.22 * rl;
  float ang = ra * 6.2831853;
  float amt = mix(0.10, 0.80, pow(rm, 1.7));
  vec2 comb = (vec2(vn(vec2(root.x / 260.0, root.y / 52.0) + 3.1), vn(vec2(root.x / 340.0, root.y / 70.0) + 9.7)) - 0.5) * 0.55;
  vec2 lean = vec2(cos(ang), sin(ang)) * amt + comb;
  float bend = 0.0;
  for (int i = 0; i < 32; i++) {
    if (i >= uNB) break;
    vec2 d = root - uBr[i].xy; float w = exp(-dot(d, d) / 1800.0) * uBk[i];
    lean += uBr[i].zw * w * 1.3; bend += length(uBr[i].zw) * w;
  }
  lean -= curlGrad(root) * 1.4;
  float ll = min(length(lean), 0.95); if (length(lean) > 0.95) lean *= 0.95 / length(lean);
  int row = vid / 2; if (vid == 14) row = 6;
  float t = float(row) / 6.0;
  vec3 Tl = normalize(vec3(lean * Lh * 1.9 * pow(max(t, 1e-3), 0.9), Lh * (1.0 - 0.20 * ll * t)));
  vec2 ld = normalize(mix(vec2(cos(ang), sin(ang)), lean / max(ll, 1e-4), smoothstep(0.03, 0.10, ll)));
  vec3 Wl = vec3(-ld.y, ld.x, 0.0);
  float halfW = 0.5 * uGB.w * (1.0 - 0.55 * t);
  float side = ((vid & 1) == 0) ? -1.0 : 1.0;
  vec3 C0 = vec3(root + lean * Lh * pow(t, 1.9), Lh * (t - 0.10 * ll * t * t));
  vec3 P = C0 + Wl * side * halfW;
  if (vid == 14) { P = C0 + Tl * halfW * 0.9; side = 0.0; }
  P.z *= uSq;
  gl_Position = project(uR * deform(P) + uC);
  // which fibres are dyed: the mask at the root, softened over a few fibres; every fibre has its own threshold
  vec2 uv = root / (2.0 * uGA.xy) + 0.5; vec2 px = vec2(uFib.w) / (2.0 * uGA.xy);
  float m = 0.4 * textureLod(uMask, uv, 0.0).r + 0.15 * (textureLod(uMask, uv + vec2(px.x, 0.0), 0.0).r + textureLod(uMask, uv - vec2(px.x, 0.0), 0.0).r + textureLod(uMask, uv + vec2(0.0, px.y), 0.0).r + textureLod(uMask, uv - vec2(0.0, px.y), 0.0).r);
  float r01 = 0.5 + (rd - 0.5) * uFuzz;
  float dye = smoothstep(r01 - 0.12, r01 + 0.12, m);
  vec3 coir = mix(uCoirB, uCoirA, 0.10 + 0.90 * rc) * (0.92 + 0.16 * rt);
  vAlb = mix(coir, uDye * (0.9 + 0.2 * rt), dye);
  // the bound edge shades the pile beside it; on the lamp's side it throws a short shadow
  vec2 e = vec2(0.6, 0.0);
  vec2 g = normalize(vec2(sdRR(root + e.xy, uGA.xy, uGA.w) - sdRR(root - e.xy, uGA.xy, uGA.w), sdRR(root + e.yx, uGA.xy, uGA.w) - sdRR(root - e.yx, uGA.xy, uGA.w)) + 1e-5);
  float dist = -sd, lh = max(length(uL.xy), 1e-3); vec2 Ld = uL.xy / lh;
  float dsh = uFib.z * lh / max(uL.z, 0.05);
  vLit = 1.0 - 0.85 * max(0.0, dot(g, Ld)) * (1.0 - smoothstep(0.0, dsh, dist));
  vAO = mix(0.5, 1.0, smoothstep(0.0, uFuzz2, dist));
  vS = side; vZ = C0.z / Hp; vTip = t; vBend = bend;
  vT = uR * Tl; vWax = uR * Wl;
}`;
const BLADE_FS = `#version 300 es${COMMON}
in float vS, vZ, vTip, vLit, vAO, vBend; in vec3 vT, vWax, vAlb;
uniform vec3 uL, uLcol; uniform vec2 uLI;
out vec4 o;
void main() {
  vec3 T = normalize(vT), Wx = normalize(vWax);
  vec3 Nf = cross(T, Wx); if (Nf.z < 0.0) Nf = -Nf; Nf = normalize(Nf);
  float phi = vS * 1.2;
  vec3 N = normalize(cos(phi) * Nf + sin(phi) * Wx);
  float z = clamp(vZ, 0.0, 1.3);
  float wrap = clamp((dot(N, uL) + 0.30) / 1.30, 0.0, 1.0);
  float reach = smoothstep(0.0, 0.85, z + (uL.z - 0.30) * 0.9) * vLit;
  float aoz = mix(0.04, 1.0, smoothstep(0.0, 0.92, z));
  vec3 sky = vec3(0.92, 0.96, 1.0) * uLI.y * (0.55 + 0.45 * N.z);
  vec3 alb = vAlb * mix(1.0, 1.28, smoothstep(0.55, 1.0, vTip) * smoothstep(0.35, 0.9, z));
  vec3 H = normalize(uL + vec3(0.0, 0.0, 1.0));
  float th = dot(T, H), sth = sqrt(max(0.0, 1.0 - th * th));
  float spec = pow(sth, 4.0) * 0.50 * (0.025 + 1.1 * dot(vAlb, vec3(0.3, 0.5, 0.2))) * (1.0 + 2.4 * vBend);
  vec3 c = alb * (sky * aoz * vAO + uLcol * uLI.x * wrap * reach * (0.55 + 0.45 * vAO)) + uLcol * uLI.x * spec * reach * aoz;
  o = vec4(finish(c, gl_FragCoord.xy), 1.0);
}`;

const BODY_VS = `#version 300 es${COMMON}${MATUNI}
in vec3 aPos, aNor; in float aKind; in vec2 aUV;
out vec3 vLoc, vN; out float vK; out vec2 vUV;
void main() {
  vec3 p = aPos; p.z *= uSq;
  vLoc = aPos; vec3 nn = aNor; nn.xy -= curlGrad(aPos.xy) * 1.4 * nn.z; vN = uR * normalize(nn); vK = aKind; vUV = aUV;
  gl_Position = project(uR * deform(p) + uC);
}`;
const BODY_FS = `#version 300 es${COMMON}
in vec3 vLoc, vN; in float vK; in vec2 vUV;
uniform mat3 uR; uniform vec3 uL, uLcol, uCoirA; uniform vec2 uLI; uniform float uSc;
out vec4 o;
float rib(float x) { return smoothstep(0.60, 0.92, abs(fract(x) - 0.5) * 2.0); }
float waffle(vec2 g) { return max(rib(g.x), rib(g.y)); }
void main() {
  int k = int(vK + 0.5);
  vec3 N = normalize(vN); vec3 alb; float gl = 12.0, sp = 0.12, amb = 1.0;
  if (k == 0) {
    vec2 g = vLoc.xy / (5.0 * uSc); float e = 0.07;
    float hx = waffle(g + vec2(e, 0.0)) - waffle(g - vec2(e, 0.0)), hy = waffle(g + vec2(0.0, e)) - waffle(g - vec2(0.0, e));
    N = normalize(uR * normalize(vec3(-hx * 0.7, -hy * 0.7, -1.0)));
    alb = vec3(0.0085, 0.0085, 0.009) * (0.8 + 0.4 * waffle(g)); gl = 20.0; sp = 0.16;
  } else if (k == 1) { alb = vec3(0.021, 0.0105, 0.0046); }
  else if (k == 2) {
    float wv = sin((vLoc.x + vLoc.y) * 1.7 / uSc) * sin((vLoc.x - vLoc.y) * 1.7 / uSc);
    alb = vec3(0.024, 0.0120, 0.0052) * (0.88 + 0.16 * wv);
    float st = smoothstep(0.045, 0.02, abs(vUV.y - 0.52)) * step(fract(vUV.x / (11.0 * uSc)), 0.62);
    alb = mix(alb, uCoirA * 0.75, st); sp = 0.015 + 0.2 * st;
  } else if (k == 3) { alb = vec3(0.022, 0.014, 0.008); amb = 0.55; }
  else { alb = vec3(0.012, 0.0075, 0.0035); amb = 0.35; }
  vec3 H = normalize(uL + vec3(0.0, 0.0, 1.0));
  float nl = max(dot(N, uL), 0.0), nh = max(dot(N, H), 0.0);
  vec3 c = alb * (vec3(0.92, 0.96, 1.0) * uLI.y * amb * (0.6 + 0.4 * N.z) + uLcol * uLI.x * nl * (k >= 3 ? 0.7 : 1.0)) + uLcol * uLI.x * pow(nh, gl) * sp * (k >= 3 ? 0.0 : 1.0);
  o = vec4(finish(c, gl_FragCoord.xy), 1.0);
}`;

const FLOOR_VS = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const FLOOR_FS = `#version 300 es${COMMON}
uniform vec4 uV, uG, uSlab, uSp, uPool, uRg, uLm;
uniform vec3 uA, uB, uGr, uSl, uLamp, uLcol;
uniform vec2 uSq[12];
out vec4 o;
float sdPoly(vec2 p, int s) { float d = -1e5; for (int i = 0; i < 4; i++) { vec2 a = uSq[s + i], b = uSq[s + ((i + 1) & 3)]; vec2 e = b - a; d = max(d, dot(normalize(vec2(e.y, -e.x)), p - a)); } return d; }
float cov(float sd, float s) { return 1.0 - smoothstep(-s, s, sd); }
bool inSlab(vec2 c) { return c.x >= uSlab.x && c.x < uSlab.z && c.y >= uSlab.y && c.y < uSlab.w; }
float vein(vec2 lp, vec2 sd, float on) {
  float a = sd.x * 3.1416 * 0.5 + 0.35; vec2 dir = vec2(cos(a), sin(a)), pe = vec2(-dir.y, dir.x);
  float t = dot(lp, dir), s = dot(lp, pe);
  float wob = (vn(vec2(t * 3.2, sd.y * 9.0)) - 0.5) * 0.16 + (vn(vec2(t * 10.0, sd.x * 7.0)) - 0.5) * 0.03;
  float d = abs(s - (sd.y - 0.5) * 0.8 + wob), w = 0.004 + 0.011 * vn(vec2(t * 5.0, sd.y * 11.0));
  return ((1.0 - smoothstep(0.0, w, d)) + (1.0 - smoothstep(0.0, 0.055, d)) * 0.22) * on;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uV.y * uV.z - gl_FragCoord.y) / uV.z;
  float T = uG.z;
  vec2 q = p - uG.xy; q.y += uV.w;
  vec2 cf = q / T, ci = floor(cf), f = (cf - ci) * T;
  float dl = f.x, dr = T - f.x, dt = f.y, db = T - f.y, dm = min(min(dl, dr), min(dt, db));
  vec2 nb = dm == dl ? vec2(-1, 0) : dm == dr ? vec2(1, 0) : dm == dt ? vec2(0, -1) : vec2(0, 1);
  bool sl = inSlab(ci), inner = sl && inSlab(ci + nb);
  float gw = 0.42 + 0.0065 * T, bv = 2.4 + 0.012 * T, de = inner ? 1e3 : dm;
  float tg = 1.0 - smoothstep(gw - 0.5, gw + 0.5, de), tb = 1.0 - smoothstep(gw, gw + bv, de);
  float r1 = h2(ci + vec2(3.1, 7.7)), r2 = h2(ci + vec2(11.3, 2.9)), r3 = h2(ci + vec2(5.5, 13.1));
  vec2 tilt = (vec2(r1, r2) - 0.5) * uRg.x, bump = vec2(0.0);
  vec3 alb; float gloss = 22.0, sAmt = 0.55, par = mod(ci.x + ci.y, 2.0);
  vec2 lp = f / T - 0.5;
  if (uG.w < 0.5) {
    alb = par < 0.5 ? uA : uB; float vv = vein(lp, vec2(r1, r2), step(0.38, r3));
    alb = par < 0.5 ? alb + vec3(0.016) * vv : alb * (1.0 - 0.20 * vv);
    alb *= 0.93 + 0.14 * r3;
  } else if (uG.w < 1.5) {
    alb = mix(uA, uB, r1) * (0.88 + 0.22 * r2) * (0.95 + 0.10 * vn(q * 0.045)); gloss = 7.0; sAmt = 0.25;
  } else if (uG.w < 2.5) {
    alb = mix(uA, uB, 0.5 * r1 + 0.16 * vn(q * vec2(0.012, 0.050) + r1 * 9.0)) * (0.92 + 0.16 * r2); gloss = 9.0; sAmt = 0.35;
    bump = vec2(vn(q * 0.035 + vec2(0.7, 0.0)) - vn(q * 0.035 - vec2(0.7, 0.0)), vn(q * 0.035 + vec2(0.0, 0.7)) - vn(q * 0.035 - vec2(0.0, 0.7))) * 0.05;
  } else { alb = mix(uA, uB, par) * (0.96 + 0.08 * r3); }
  if (sl) { alb = uSl; gloss = 30.0; sAmt = 0.8; }
  vec3 N = normalize(vec3(tilt + nb * tb * 0.9 + bump, 1.0));
  vec3 Lv = uLamp - vec3(p, 0.0); float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2);
  float I = uLm.x * uLm.y / d2;
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float ndl = max(dot(N, L), 0.0), spec = pow(max(dot(N, H), 0.0), gloss) * sAmt;
  float cs = max(cov(sdPoly(p, 4), uSp.y), cov(sdPoly(p, 8), uSp.y)) * uSp.z, cf0 = cov(sdPoly(p, 0), uSp.x) * uSp.w;
  float sh = 1.0 - cs;
  float amb = 0.17 * (1.0 - 0.6 * cf0) * (1.0 - 0.5 * tg);
  float pool = mix(0.55, 1.0, smoothstep(1.3, 0.2, length((p - uPool.xy) / uPool.zw)));
  vec3 lamp = uLcol * I * pool;
  vec3 col = alb * (vec3(amb) * vec3(0.92, 0.96, 1.0) + lamp * ndl * sh * (1.0 - 0.7 * cf0)) + lamp * spec * sh;
  col = mix(col, uGr * amb, tg);
  o = vec4(finish(col, gl_FragCoord.xy), 1.0);
}`;

const STRAY_VS = `#version 300 es${COMMON}
in vec3 aP, aC; in vec3 aS;
uniform float uPass; uniform vec2 uShift;
out float vS; out vec3 vC; out vec2 vTan;
void main() {
  vec3 p = aP; vS = aS.x; vC = aC; vTan = aS.yz;
  vec2 pe = vec2(-aS.z, aS.y);
  float w = uPass < 0.5 ? 2.8 : 1.45;
  if (uPass < 0.5) { p.xy += uShift * p.z; p.z = 0.2; }
  p.xy += pe * aS.x * w;
  gl_Position = project(p);
}`;
const STRAY_FS = `#version 300 es${COMMON}
in float vS; in vec3 vC; in vec2 vTan;
uniform float uPass; uniform vec3 uL, uLcol; uniform vec2 uLI;
out vec4 o;
void main() {
  if (uPass < 0.5) { float a = 0.36 * (1.0 - vS * vS); o = vec4(0.0, 0.0, 0.0, a * 1.2); return; }
  vec2 pe = vec2(-vTan.y, vTan.x); float phi = vS * 1.1;
  vec3 N = normalize(vec3(pe * sin(phi), cos(phi)));
  float nl = max(dot(N, uL), 0.0);
  vec3 c = vC * (0.17 + uLcol * uLI.x * nl * 0.9 + 0.0) ;
  c = finish(c, gl_FragCoord.xy); o = vec4(c, 1.0);
}`;

const SAND_VS = `#version 300 es${COMMON}
in vec2 aP; in float aSz; in vec3 aC;
uniform float uPass; uniform vec2 uShift; uniform float uDpr;
out vec3 vC;
void main() { vC = aC; gl_PointSize = aSz * uDpr * (uPass < 0.5 ? 1.5 : 1.0); gl_Position = project(vec3(aP + (uPass < 0.5 ? uShift : vec2(0.0)), 0.3)); }`;
const SAND_FS = `#version 300 es${COMMON}
in vec3 vC; uniform float uPass; uniform vec2 uLI; uniform vec3 uLcol;
out vec4 o;
void main() {
  vec2 pc = gl_PointCoord - 0.5; float d = length(pc) * 2.0;
  if (d > 1.0) discard;
  if (uPass < 0.5) { float a = 0.30 * (1.0 - d); o = vec4(0.0, 0.0, 0.0, a); return; }
  float lit = clamp(0.62 - pc.x * 1.5 + 0.2 * (-pc.y), 0.15, 1.3);
  vec3 c = finish(vC * (0.22 + uLcol * uLI.x * 0.5 * lit), gl_FragCoord.xy);
  float a = 1.0 - smoothstep(0.72, 1.0, d); o = vec4(c * a, a);
}`;

const PUFF_VS = `#version 300 es${COMMON}
in vec4 aP;
out vec2 vUV; out float vA;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vUV = c; vA = aP.w;
  gl_Position = project(vec3(aP.xy + c * aP.z, 3.0));
}`;
const PUFF_FS = `#version 300 es${COMMON}
in vec2 vUV; in float vA; uniform vec3 uLcol; uniform vec2 uLI;
out vec4 o;
void main() {
  float d = length(vUV) + (vn(vUV * 3.0 + vA * 40.0) - 0.5) * 0.28;
  float a = vA * pow(clamp(1.0 - d * d, 0.0, 1.0), 1.7);
  if (a < 0.002) discard;
  vec3 c = finish(vec3(0.80, 0.72, 0.60) * (0.40 + 0.35 * uLI.x), gl_FragCoord.xy);
  o = vec4(c * a, a);
}`;

// ---------------------------------------------------------------------------------------------------- helpers
function parseLanguages(text) {
  const out = [];
  for (const part of String(text || '').split(';')) {
    const [n, c, g] = part.split('|').map((s) => s.trim());
    if (!n) continue;
    const code = (c || n.slice(0, 2)).toLowerCase().replace(/[^a-z0-9-]/g, '') || 'x';
    out.push({ name: n.slice(0, 24), code, greeting: (g || n).slice(0, 24) });
    if (out.length === 8) break;
  }
  return out.length ? out : parseLanguages(LANGS);
}
const lin1 = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lumOf = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
function outline(a, b, r, k = 6, mx = 1, my = 1) {
  const pts = [], edge = [[0, 1, mx], [-1, 0, my], [0, -1, mx], [1, 0, my]];
  [[a - r, b - r, 0], [-(a - r), b - r, Math.PI / 2], [-(a - r), -(b - r), Math.PI], [a - r, -(b - r), Math.PI * 1.5]].forEach(([cx, cy, a0], c) => {
    for (let i = 0; i <= k; i++) { const t = a0 + (i / k) * Math.PI / 2; pts.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r, Math.cos(t), Math.sin(t)]); }
    const last = pts[pts.length - 1], nxt = [[-(a - r), b], [-a, b - r], [a - r, -b], [a, -(b - r)]][c], [ex, ey, m] = edge[c];
    for (let j = 1; j <= m; j++) pts.push([last[0] + (nxt[0] - last[0]) * j / (m + 1), last[1] + (nxt[1] - last[1]) * j / (m + 1), ex, ey]);
  });
  return pts;
}

export function mount(root, options = {}) {
  let o = { languages: LANGS, mat: '#B07A3C', ink: '#0F0B08', fibre: 18, floor: 'Black and white tiles', light: 38, ...options };
  const off = new AbortController(), on = (t, n, f, x) => t.addEventListener(n, f, { signal: off.signal, ...x });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const list = root.querySelector('.mt-doormat__list'), say = root.querySelector('.mt-doormat__say'), still = root.querySelector('.mt-doormat__still');
  const keepItems = [...list.childNodes], keepStyle = { root: root.getAttribute('style'), list: list.getAttribute('style') };
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-doormat__canvas' });
  canvas.setAttribute('aria-hidden', 'true');
  root.prepend(canvas);
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  pen.canvas.width = pen.canvas.height = 1;
  const rgbOf = (css) => { if (!css) return null; pen.clearRect(0, 0, 1, 1); pen.fillStyle = '#000'; pen.fillStyle = css; pen.fillRect(0, 0, 1, 1); const d = pen.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]].map((v) => lin1(v / 255)); };

  // ---- state
  let langs = parseLanguages(o.languages), cur = 0, shown = 0, queue = -1;
  let gl = null, P = {}, dead = false, seen = false, opened = false, raf = 0, broken = false, W = 0, H = 0, dpr = 1;
  let L = null, pal = null, anim = null, land = -1e9, swapped = false;
  let stamps = [], last = null, strays = [], sand = null, puffs = [], puffAt = -1e9;
  let maskTex = null, bodyVAO = null, bodyN = 0, bodyKey = '', bladeN = 0;
  const mc = document.createElement('canvas');

  // ---- palette
  function readPage() {
    const cs = getComputedStyle(root), tok = (k) => rgbOf(cs.getPropertyValue(k).trim());
    return { bg: tok('--mt-bg') || tok('--mt-surface'), accent: tok('--mt-accent'), ink: tok('--mt-ink') };
  }
  function palette() {
    const hex = (h) => rgbOf(h), coirA = rgbOf(o.mat) || rgbOf('#B07A3C');
    const coirB = (() => { const s = coirA.map((v) => 1.055 * v ** (1 / 2.4) - 0.055); return [s[0] * 0.78, s[1] * 0.73, s[2] * 0.65].map(lin1); })();
    let dye = rgbOf(o.ink) || rgbOf('#0F0B08'), kind = 0, A, B, Gr, Sl, rg = 0.02;
    if (o.floor === 'Terracotta') { kind = 1; A = hex('#B25A34'); B = hex('#964A2B'); Gr = hex('#2A1E17'); Sl = hex('#17110F'); rg = 0.03; }
    else if (o.floor === 'Slate') { kind = 2; A = hex(SLATE[0]); B = hex(SLATE[1]); Gr = hex('#08090A'); Sl = hex('#0D0E10'); rg = 0.05; }
    else if (o.floor === 'From the page') {
      const pg = readPage(); kind = 3; const g = pg.bg || hex('#1d1d1f'); A = g; B = lumOf(g) > 0.22 ? g.map((v) => v * 0.6) : g.map((v) => v * 1.7 + 0.012);
      Gr = g.map((v) => v * 0.12); Sl = g.map((v) => v * (lumOf(g) > 0.22 ? 0.05 : 0.28)); rg = 0.02;
      const best = [pg.accent, pg.ink].filter((c) => c && lumOf(c) < 0.05).sort((a, b) => lumOf(a) - lumOf(b))[0]; if (best) dye = best;
    } else { A = hex('#17171B'); B = hex('#D6D2C7'); Gr = hex('#050506'); Sl = hex('#0C0C0E'); }
    return { coirA, coirB, dye, kind, A, B, Gr, Sl, rg };
  }

  // ---- layout: where the mat, the tiles and the list stand (all in css px of the root)
  function layout() {
    const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return false;
    W = w; H = h;
    const n = langs.length, links = [...list.querySelectorAll('.mt-doormat__link')];
    const fs = clamp(W * 0.0135, 17, 20), mode = W / H >= 3.2 ? 'row' : W / H >= 1.25 && W >= 560 ? 'side' : 'stack';
    root.style.setProperty('--dm-fs', `${fs.toFixed(1)}px`);
    list.dataset.mode = mode; root.dataset.mode = mode;
    const widths = links.map((a) => a.scrollWidth + 6), maxW = Math.max(60, ...widths), item = Math.round(fs * 2.15);
    let T, mw, mx, my, sx, sy, cols, rows, perCol = 1;
    if (mode === 'row') {
      const rws = Math.max(1, Math.ceil(H / 130)); T = H / rws;
      const mh = Math.min(H * 0.8, 200); mw = Math.min(mh * 5 / 3, W * 0.34);
      const padL = Math.max(18, W * 0.02); mx = padL + mw / 2 + 4; my = H / 2;
      const need = widths.reduce((s, v) => s + v + 22, 0) + 36; sx = mx + mw / 2 + Math.max(28, T * 0.45);
      cols = Math.max(1, Math.ceil(need / T)); rows = 1; if (sx + cols * T > W - 6) { cols = Math.max(1, Math.floor((W - 6 - sx) / T)); }
      sy = H / 2 - T / 2; list.dataset.fit = need > cols * T ? 'tight' : 'ok';
    } else if (mode === 'side') {
      T = clamp(Math.round(W / 12.5), 90, 130);
      let it = item; rows = Math.ceil((n * it + 40) / T); if (rows * T > H - 8) { it = Math.round(fs * 1.8); rows = Math.ceil((n * it + 30) / T); }
      if (rows * T > H - 8) { perCol = 2; rows = Math.ceil((Math.ceil(n / 2) * it + 30) / T); }
      cols = Math.ceil((maxW * perCol + 26 * perCol + 44) / T);
      const gap = clamp(T * 0.55, 36, 80), slabW = cols * T;
      mw = Math.min(W * 0.58, (H * 0.90) * 5 / 3, W - 32 - gap - slabW);
      const total = mw + gap + slabW, x0 = (W - total) / 2; mx = x0 + mw / 2; my = H / 2; sx = x0 + mw + gap; sy = H / 2 - rows * T / 2;
      list.style.setProperty('--dm-item', `${it}px`);
    } else {
      T = clamp(Math.round(W / 3.4), 80, 118);
      cols = Math.max(2, Math.min(4, Math.floor((W - 24) / T))); perCol = 1; rows = Math.ceil((n * item + 30) / T);
      let mh = Math.min(H * 0.5, (W - 24) * 3 / 5); if (mh + rows * T + 40 > H) { perCol = 2; rows = Math.ceil((Math.ceil(n / 2) * item + 30) / T); mh = Math.max(60, Math.min(mh, H - rows * T - 40)); }
      mw = mh * 5 / 3; mx = W / 2; my = 20 + mh / 2 + 6; sx = (W - cols * T) / 2; sy = Math.max(my + mh / 2 + 22, H - rows * T - 8);
    }
    mw = Math.max(70, mw);
    const gox = ((sx % T) + T) % T, goy = ((sy % T) + T) % T;
    const k0 = Math.round((sx - gox) / T), r0 = Math.round((sy - goy) / T);
    const matH = mw * 3 / 5, ks = mw / 830;
    L = { mode, T, mx, my, mw, mh: matH, Ao: mw / 2, Bo: matH / 2, bw: clamp(mw * 0.019, 4, 17), ks, gox, goy, slab: [k0, r0, k0 + cols, r0 + rows], sx: k0 * T + gox, sy: r0 * T + goy, cols, rows, perCol, fs };
    L.A = L.Ao - L.bw; L.B = L.Bo - L.bw; L.rOut = clamp(mw * 0.024, 6, 22); L.rIn = Math.max(2, L.rOut - L.bw * 0.8);
    L.s = clamp(mw / 300, 1.8, 2.9); L.wf = Math.max(2.2, L.s * 1.18);
    const hp = mw * 0.0245 * (o.fibre / 18); L.Hp = hp; L.Zb = Math.min(hp * 0.42, 9 + ks * 2);
    L.curl = [L.Ao - 6, -L.Bo + 6, clamp(mw * 0.021, 5, 19), clamp(mw * 0.13, 26, 120)];
    L.nx = Math.ceil(2 * L.A / L.s) + 1; L.ny = Math.ceil(2 * L.B / L.s) + 1;
    // the list
    Object.assign(list.style, { left: `${L.sx}px`, top: `${L.sy}px`, width: `${cols * T}px`, height: `${rows * T}px` });
    list.style.setProperty('--dm-cols', String(perCol));
    if (still) Object.assign(still.style, { left: `${mx - mw / 2}px`, top: `${my - matH / 2}px`, width: `${mw}px`, height: `${matH}px`, fontSize: `${mw * 0.14}px` });
    placeStrays();
    return true;
  }

  // ---- the greeting as a mask
  function paintMask() {
    const w = 1024, h = Math.round(1024 * L.B / L.A); if (mc.width !== w || mc.height !== h) { mc.width = w; mc.height = h; }
    const c = mc.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    const text = langs[shown].greeting, words = text.split(/\s+/), two = text.length > 9 && words.length > 1;
    let lines = [text]; if (two) { let best = 1e9; for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), d = Math.abs(a.length - b.length); if (d < best) { best = d; lines = [a, b]; } } }
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = `100px ${FACE}`;
    const cap = c.measureText('H').actualBoundingBoxAscent || 100, ws = lines.map((s) => c.measureText(s).width);
    const maxW = w * 0.80, maxH = h * (lines.length === 1 ? 0.54 : 0.70), gap = cap * 0.26;
    const size = Math.min(100 * maxW / Math.max(...ws), 100 * maxH / (cap * lines.length + gap * (lines.length - 1)));
    c.font = `${size}px ${FACE}`; const k = size / 100, tot = cap * k * lines.length + gap * k * (lines.length - 1);
    lines.forEach((s, i) => c.fillText(s, w / 2, h / 2 - tot / 2 + cap * k * (i + 1) + gap * k * i));
    c.strokeStyle = '#fff'; c.lineWidth = h * 0.017; const f = h * 0.048, r = h * 0.05; c.beginPath(); c.roundRect ? c.roundRect(f, f, w - 2 * f, h - 2 * f, r) : c.rect(f, f, w - 2 * f, h - 2 * f); c.stroke();
    if (gl && maskTex) { gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mc); }
  }
  const fontOk = () => document.fonts.check(`100px "Boldonse"`, langs[shown].greeting);
  function remask() { if (!L) return; paintMask(); kick(); }

  // ---- gl
  function compile(vs, fs) {
    const mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; };
    const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const loc = {}; return { p, u: (n) => (n in loc ? loc[n] : (loc[n] = gl.getUniformLocation(p, n))) };
  }
  function initGL() {
    gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    try {
      P.floor = compile(FLOOR_VS, FLOOR_FS); P.blade = compile(BLADE_VS, BLADE_FS); P.body = compile(BODY_VS, BODY_FS);
      P.stray = compile(STRAY_VS, STRAY_FS); P.sand = compile(SAND_VS, SAND_FS); P.puff = compile(PUFF_VS, PUFF_FS);
    } catch (e) { gl = null; return false; }
    maskTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, maskTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    P.strayBuf = gl.createBuffer(); P.strayVAO = gl.createVertexArray(); P.sandBuf = gl.createBuffer(); P.sandVAO = gl.createVertexArray(); P.puffBuf = gl.createBuffer(); P.puffVAO = gl.createVertexArray();
    P.bodyBuf = gl.createBuffer(); bodyVAO = gl.createVertexArray();
    on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); broken = true; root.dataset.nogl = ''; });
    return true;
  }
  function buildBody() {
    const key = [L.Ao, L.Bo, L.bw, L.rOut, L.rIn, L.Zb].map((v) => v.toFixed(2)).join(',');
    if (key === bodyKey) return; bodyKey = key;
    const V = [], vert = (x, y, z, nx, ny, nz, k, u, v) => V.push(x, y, z, nx, ny, nz, k, u, v);
    const mx = Math.ceil(2 * (L.Ao - L.rOut) / 14), my = Math.ceil(2 * (L.Bo - L.rOut) / 14), ol = (a, b, r) => outline(a, b, r, 6, mx, my);
    const outer = ol(L.Ao, L.Bo, L.rOut), sh = 2.6 * Math.max(1, L.ks * 1.3), shoulder = ol(L.Ao - sh, L.Bo - sh, Math.max(1.5, L.rOut - sh)), inner = ol(L.A, L.B, L.rIn);
    const n = outer.length, us = [0]; for (let i = 1; i <= n; i++) us.push(us[i - 1] + Math.hypot(outer[i % n][0] - outer[i - 1][0], outer[i % n][1] - outer[i - 1][1]));
    const zb = L.Zb, z0 = 0.7;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, a = outer[i], b = outer[j], sa = shoulder[i], sb = shoulder[j], ia = inner[i], ib = inner[j];
      const zs = zb - 2.2;   // side wall
      for (const [p, q, r] of [[a, 0, 0], [b, 0, 1], [a, zs, 0], [a, zs, 0], [b, 0, 1], [b, zs, 1]]) vert(p[0], p[1], q, p[2], p[3], 0, 1, us[i + r], 0);
      // shoulder
      for (const [p, z, r, nn] of [[a, zs, 0, 0], [b, zs, 1, 0], [sa, zb, 0, 1], [sa, zb, 0, 1], [b, zs, 1, 0], [sb, zb, 1, 1]]) vert(p[0], p[1], z, nn ? 0 : p[2] * 0.7, nn ? 0 : p[3] * 0.7, nn ? 1 : 0.7, 2, us[i + r], 0.0);
      // flat ring
      for (const [p, v, r] of [[sa, 0, 0], [sb, 0, 1], [ia, 1, 0], [ia, 1, 0], [sb, 0, 1], [ib, 1, 1]]) vert(p[0], p[1], zb, 0, 0, 1, 2, us[i + r], v);
      // inner wall
      for (const [p, z, r] of [[ia, zb, 0], [ib, zb, 1], [ia, z0, 0], [ia, z0, 0], [ib, zb, 1], [ib, z0, 1]]) vert(p[0], p[1], z, -p[2], -p[3], 0, 3, us[i + r], 0);
    }
    // the back and the floor of the pile: rings of triangles, fine enough to follow a lifted corner
    const plate = (a0, b0, r0, z, nz, kind) => {
      const K = 14, rings = []; for (let q = 0; q <= K; q++) { const d = (b0 - 0.15) * (q / K); rings.push(ol(a0 - d, b0 - d, Math.max(0.02, r0 - d))); }
      for (let q = 0; q < K; q++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, p0 = rings[q][i], p1 = rings[q][j], p2 = rings[q + 1][i], p3 = rings[q + 1][j]; for (const p of [p0, p1, p2, p2, p1, p3]) vert(p[0], p[1], z, 0, 0, nz, kind, 0, 0); }
    };
    plate(L.Ao, L.Bo, L.rOut, 0, -1, 0); plate(L.A, L.B, L.rIn, z0, 1, 4);
    bodyN = V.length / 9; gl.bindVertexArray(bodyVAO); gl.bindBuffer(gl.ARRAY_BUFFER, P.bodyBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW);
    const pr = P.body.p; for (const [name, size, off2] of [['aPos', 3, 0], ['aNor', 3, 3], ['aKind', 1, 6], ['aUV', 2, 7]]) { const l = gl.getAttribLocation(pr, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 36, off2 * 4); }
    gl.bindVertexArray(null);
  }

  // ---- loose fibres, sand, dust
  function placeStrays() {
    if (!strays.length) {
      const base = [[-0.62, 0.40, 0.2, 0.7, 1], [-0.58, 0.47, -0.5, 0.5, 0], [-0.17, 0.60, 0.1, 0.6, 1], [-0.50, -0.45, 0.35, 0.8, 1], [0.15, -0.58, -0.25, 0.55, 0], [0.57, 0.62, 0.4, 0.45, 1], [-0.70, 0.12, 0.8, 0.5, 0]];
      strays = base.map(([rx, ry, a, len, ci], i) => ({ rx, ry, a, len, ci, curve: (hash(i, 5) < 0.5 ? -1 : 1) * (0.7 + hash(i, 5) * 0.8), tone: 0.8 + hash(i, 6) * 0.4, fl: null }));
    }
    const rnd = (i) => hash(i, 11); const cnt = Math.round(clamp(L.ks * 90, 14, 80));
    const d = new Float32Array(cnt * 6);
    const cx = L.mx - L.Ao - 58 * Math.max(0.5, L.ks), cy = L.my + L.Bo * 0.5;
    for (let i = 0; i < cnt; i++) {
      const g = (rnd(i * 3) + rnd(i * 3 + 1) + rnd(i * 3 + 2) - 1.5) * 2, g2 = (rnd(i * 5 + 1) + rnd(i * 5 + 2) - 1) * 2;
      const x = clamp(cx + g * 30 * Math.max(0.5, L.ks) * 1.5, 8, W - 8), y = clamp(cy + g2 * 14 * Math.max(0.5, L.ks), 8, H - 8), sz = 1.5 + rnd(i * 7) * 1.9 * (0.6 + L.ks * 0.5), t = 0.75 + 0.5 * rnd(i * 9);
      d.set([x, y, sz, 0.55 * t, 0.43 * t, 0.27 * t], i * 6);
    }
    sand = { d, n: cnt };
  }
  function strayPose(s, now) {
    let rx = s.rx, ry = s.ry, a = s.a, z = 0;
    if (s.fl) { const t = (now - s.fl.t0) / s.fl.dur; if (t >= 1) { s.rx = s.fl.tx; s.ry = s.fl.ty; s.a = s.fl.ta; s.fl = null; rx = s.rx; ry = s.ry; a = s.a; } else if (t > 0) { const e = easeOut(t); rx = mix(s.fl.fx, s.fl.tx, e); ry = mix(s.fl.fy, s.fl.ty, e); a = mix(s.fl.fa, s.fl.ta, e); z = s.fl.zp * 4 * t * (1 - t); } else { rx = s.fl.fx; ry = s.fl.fy; a = s.fl.fa; } }
    const mg = L.ks < 0.5 ? 10 : 24; return { x: clamp(L.mx + rx * L.mw, mg, W - mg), y: clamp(L.my + ry * L.mw * 0.6, mg, H - mg), a, z };
  }
  function buildStrays(now) {
    const V = [], ranges = []; const k = clamp(L.ks, 0.3, 1.2);
    for (const s of L.ks < 0.2 ? [] : strays) {
      const p = strayPose(s, now), len = (38 + 34 * s.len) * k * 1.25, n = 10, cs = Math.cos(p.a), sn = Math.sin(p.a), start = V.length / 9;
      const col = pal.coirA.map((v, i) => v * s.tone * (i === 2 ? 0.9 : 1)), pts = [];
      for (let i = 0; i < n; i++) { const u = i / (n - 1) - 0.5, lx = u * len, ly = s.curve * (u * u * 4 - 1) * len * 0.12 + Math.sin(u * 9 + s.rx * 7) * len * 0.012; pts.push([p.x + lx * cs - ly * sn, p.y + lx * sn + ly * cs]); }
      for (let i = 0; i < n; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l; const tp = 0.4 + 0.6 * Math.sin(Math.PI * i / (n - 1)) ** 0.6; for (const sd of [-1, 1]) V.push(pts[i][0], pts[i][1], 1.3 + p.z, sd * tp, tx, ty, col[0], col[1], col[2]); }
      ranges.push([start, 2 * n]);
    }
    return { V: new Float32Array(V), ranges };
  }
  function puffsAt(now) {
    puffAt = now; puffs = []; const pts = outline(L.Ao, L.Bo, L.rOut, 5), nn = Math.round(clamp(L.ks * 40, 14, 40));
    for (let i = 0; i < nn; i++) {
      const f = (i + hash(i, 21) * 0.8) / nn * pts.length, a = pts[Math.floor(f) % pts.length], b = pts[(Math.floor(f) + 1) % pts.length], t = f - Math.floor(f);
      const x = mix(a[0], b[0], t), y = mix(a[1], b[1], t); let nx = mix(a[2], b[2], t), ny = mix(a[3], b[3], t); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
      const big = 0.7 + hash(i, 22) * 0.8; puffs.push({ x, y, nx, ny, r0: (5 + 4 * hash(i, 23)) * Math.max(0.55, L.ks), r1: (24 + 22 * hash(i, 24)) * Math.max(0.55, L.ks) * big, dist: (16 + 26 * hash(i, 25)) * Math.max(0.55, L.ks), delay: hash(i, 26) * 60, a0: 0.50 + 0.25 * hash(i, 27) });
    }
  }
  function launchStrays(now) {
    const sorted = strays.map((s, i) => [Math.hypot(Math.max(0, Math.abs(s.rx) - 0.5), Math.max(0, Math.abs(s.ry) * 1.67 - 0.5)), i]).sort((a, b) => a[0] - b[0]).slice(0, 3);
    for (const [, i] of sorted) {
      const s = strays[i], r = hash(i + (now | 0), 31), dir = Math.atan2(s.ry * 0.6, s.rx), mag = (0.012 + 0.03 * r) * (0.7 + hash(i, 32)), tx = clamp(s.rx + Math.cos(dir + (r - 0.5)) * mag, -0.82, 0.8), ty = clamp(s.ry + Math.sin(dir + (r - 0.5)) * mag * 1.4, -0.7, 0.7);
      s.fl = { t0: now + 10, dur: 380, fx: s.rx, fy: s.ry, fa: s.a, tx, ty, ta: s.a + (r - 0.5) * 1.1, zp: (16 + 18 * hash(i, 33)) * Math.max(0.5, L.ks) };
    }
  }

  // ---- pose of the mat at a moment
  function pose(now) {
    const p = { th: 0, lift: 0, dy: 0, sq: 1, shake: 0, curl: 1 };
    if (anim) {
      const t = (now - anim.t0) / anim.dur;
      if (anim.type === 'drop') { const k = clamp(t, 0, 1); p.lift = 210 * (1 - k * k); p.th = 0.17 * (1 - k) * (1 - k); if (t < 0) p.lift = 210; }
      else if (t > 0) {
        const k = clamp(t, 0, 1), e = k ** 1.45; p.th = Math.PI * 2 * e;
        const edge = L.Bo * Math.abs(Math.sin(p.th)) * 1.03 + L.Hp * Math.max(0, -Math.cos(p.th)) + 1.5 * Math.sin(Math.PI * k), arc = 120 * Math.sin(Math.PI * k) ** 0.8 * L.ks;
        p.lift = Math.max(edge, arc); p.dy = -26 * L.ks * Math.sin(Math.PI * k);
        if (k >= 1) p.th = Math.PI * 2;
      }
    }
    const d = now - land;
    if (d >= 0 && d < REST_MS) { p.sq = 1 - 0.3 * Math.exp(-d / 70) * Math.cos(d / 30) * (d < 150 ? 1 : 0); p.shake = Math.exp(-d / 55) * Math.cos(d / 17) * (L.ks > 0.3 ? 1 : 0.6); p.curl = 1 + 1.1 * Math.exp(-d / 120) * Math.cos(d / 55); }
    return p;
  }
  const curlZ = (x, y, c, mul) => { const f = Math.max(0, 1 - Math.hypot(x - c[0], y - c[1]) / c[3]); return c[2] * mul * f * f; };
  const rotX = (th) => { const c = Math.cos(th), s = Math.sin(th); return new Float32Array([1, 0, 0, 0, c, s, 0, -s, c]); };

  // ---- drawing
  const S = (pr, n, ...v) => { const l = pr.u(n); if (l === null) return; ({ 1: gl.uniform1f, 2: gl.uniform2f, 3: gl.uniform3f, 4: gl.uniform4f })[v.length].call(gl, l, ...v); };
  function draw(now) {
    const ps = pose(now), cw = canvas.width, ch = canvas.height;
    const e = clamp(o.light, 0, 100) / 100 * (66 - 14) + 14, er = e * Math.PI / 180, Ld = [-Math.cos(er) * 0.985, -Math.cos(er) * 0.17, Math.sin(er)];
    const Lc = [1.0, 0.95, 0.86], LI = [1.9, 0.34];
    const R = rotX(ps.th), C = [L.mx, L.my + ps.dy, ps.lift];
    gl.viewport(0, 0, cw, ch); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const cam = (pr) => { S(pr, 'uCam', W, H, 1700, 0); S(pr, 'uCamC', L.mx, L.my); };
    // shadow quads
    const corners = [[-L.Ao, -L.Bo], [L.Ao, -L.Bo], [L.Ao, L.Bo], [-L.Ao, L.Bo]], sh = [-Ld[0] / Ld[2], -Ld[1] / Ld[2]];
    const wc = (x, y, z) => { const zz = z + curlZ(x, y, L.curl, ps.curl); const yy = R[4] * y + R[7] * zz, zz2 = R[5] * y + R[8] * zz; return [C[0] + x, C[1] + yy, C[2] + zz2]; };
    const fp = [], s1 = [], s2 = []; let avgZ = 0;
    for (const [x, y] of corners) { const b = wc(x, y, 0), t = wc(x, y, L.Hp * 0.95 * ps.sq); fp.push([b[0], b[1]]); s1.push([b[0] + sh[0] * Math.max(0, b[2]), b[1] + sh[1] * Math.max(0, b[2])]); s2.push([t[0] + sh[0] * Math.max(0, t[2]), t[1] + sh[1] * Math.max(0, t[2])]); avgZ += b[2] / 4; }
    const orient = (q) => { let a = 0; for (let i = 0; i < 4; i++) { const p = q[i], r = q[(i + 1) % 4]; a += p[0] * r[1] - r[0] * p[1]; } return a < 0 ? q.slice().reverse() : q; };
    const sq = new Float32Array(24); [fp, s1, s2].forEach((q, i) => orient(q).forEach((p, j) => { sq[i * 8 + j * 2] = p[0]; sq[i * 8 + j * 2 + 1] = p[1]; }));
    const shLen = Math.hypot(sh[0], sh[1]) * L.Hp;
    // floor
    let pr = P.floor; gl.useProgram(pr.p); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    S(pr, 'uV', W, H, dpr, ps.shake); S(pr, 'uG', L.gox, L.goy, L.T, pal.kind); S(pr, 'uSlab', ...L.slab);
    S(pr, 'uSp', 2.2 + avgZ * 0.05, 5 + avgZ * 0.16 + shLen * 0.07, 0.82 * Math.exp(-avgZ / 330), 0.62 * Math.exp(-avgZ / 70));
    S(pr, 'uPool', L.mx - W * 0.15, L.my, W * 0.75, H * 1.1); S(pr, 'uRg', pal.rg, 0, 0, 0); S(pr, 'uLm', 1700 * 1700, 1.95, 0, 0);
    S(pr, 'uA', ...pal.A); S(pr, 'uB', ...pal.B); S(pr, 'uGr', ...pal.Gr); S(pr, 'uSl', ...pal.Sl); S(pr, 'uLcol', ...Lc);
    S(pr, 'uLamp', L.mx + Ld[0] * 1700, L.my + Ld[1] * 1700, Ld[2] * 1700); gl.uniform2fv(pr.u('uSq'), sq);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // loose fibres: shadows on the stone
    const st = buildStrays(now);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    pr = P.stray; gl.useProgram(pr.p); cam(pr); S(pr, 'uShift', sh[0], sh[1]); S(pr, 'uLcol', ...Lc); S(pr, 'uLI', LI[0], LI[1]); S(pr, 'uL', ...Ld);
    gl.bindVertexArray(P.strayVAO); gl.bindBuffer(gl.ARRAY_BUFFER, P.strayBuf); gl.bufferData(gl.ARRAY_BUFFER, st.V, gl.DYNAMIC_DRAW);
    for (const [name, size, off2] of [['aP', 3, 0], ['aS', 3, 3], ['aC', 3, 6]]) { const l = gl.getAttribLocation(pr.p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 36, off2 * 4); }
    S(pr, 'uPass', 0); for (const [a, n] of st.ranges) gl.drawArrays(gl.TRIANGLE_STRIP, a, n);
    // sand shadows
    gl.bindVertexArray(P.sandVAO); gl.bindBuffer(gl.ARRAY_BUFFER, P.sandBuf); gl.bufferData(gl.ARRAY_BUFFER, sand.d, gl.STATIC_DRAW);
    const sp = P.sand; gl.useProgram(sp.p); cam(sp); S(sp, 'uShift', 1.3, 0.6); S(sp, 'uDpr', dpr); S(sp, 'uLI', LI[0], LI[1]); S(sp, 'uLcol', ...Lc);
    for (const [name, size, off2] of [['aP', 2, 0], ['aSz', 1, 2], ['aC', 3, 3]]) { const l = gl.getAttribLocation(sp.p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, size, gl.FLOAT, false, 24, off2 * 4); }
    S(sp, 'uPass', 0); gl.drawArrays(gl.POINTS, 0, sand.n);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.disable(gl.BLEND);
    // the mat: body, then fibres
    const matU = (q) => { cam(q); gl.uniform3f(q.u('uC'), C[0], C[1], C[2]); gl.uniformMatrix3fv(q.u('uR'), false, R); S(q, 'uCurl', L.curl[0], L.curl[1], L.curl[2] * ps.curl, L.curl[3]); S(q, 'uSq', ps.sq); };
    pr = P.body; gl.useProgram(pr.p); matU(pr); S(pr, 'uL', ...Ld); S(pr, 'uLcol', ...Lc); S(pr, 'uLI', LI[0], LI[1]); S(pr, 'uSc', Math.max(0.5, L.ks)); S(pr, 'uCoirA', ...pal.coirA);
    gl.bindVertexArray(bodyVAO); gl.drawArrays(gl.TRIANGLES, 0, bodyN);
    pr = P.blade; gl.useProgram(pr.p); matU(pr);
    S(pr, 'uGA', L.A, L.B, L.s, L.rIn); S(pr, 'uGB', L.nx, L.ny, L.Hp, L.wf); S(pr, 'uFib', 3, 1, L.Zb, 1.5); S(pr, 'uFuzz', clamp(L.mw / 900 * 0.5 + 0.36, 0.38, 0.76)); S(pr, 'uFuzz2', 14 * clamp(L.ks, 0.3, 1));
    S(pr, 'uL', ...Ld); S(pr, 'uLcol', ...Lc); S(pr, 'uLI', LI[0], LI[1]); S(pr, 'uCoirA', ...pal.coirA); S(pr, 'uCoirB', ...pal.coirB); S(pr, 'uDye', ...pal.dye);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, maskTex); gl.uniform1i(pr.u('uMask'), 0);
    const br = new Float32Array(128), bk = new Float32Array(32); let nb = 0;
    for (const s of stamps) { const k = (1 - (now - s.t) / BRUSH_MS); if (k <= 0 || nb >= 32) continue; br.set([s.x, s.y, s.dx, s.dy], nb * 4); bk[nb++] = k * k * (1.4 - 0.4 * k); }
    gl.uniform4fv(pr.u('uBr'), br); gl.uniform1fv(pr.u('uBk'), bk); gl.uniform1i(pr.u('uNB'), nb);
    gl.bindVertexArray(null); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 15, L.nx * L.ny);
    // loose fibres, sand, dust over the stone and under nothing
    pr = P.stray; gl.useProgram(pr.p); gl.bindVertexArray(P.strayVAO); S(pr, 'uPass', 1); for (const [a, n] of st.ranges) gl.drawArrays(gl.TRIANGLE_STRIP, a, n);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    gl.useProgram(sp.p); gl.bindVertexArray(P.sandVAO); S(sp, 'uPass', 1); gl.drawArrays(gl.POINTS, 0, sand.n);
    const pd = []; const dt = now - puffAt;
    if (dt >= 0 && dt < REST_MS) for (const q of puffs) { const t = clamp((dt - q.delay) / 420, 0, 1); if (t <= 0 || t >= 1) continue; const e2 = easeOut(t), c = [L.mx + q.x, L.my + q.y]; pd.push(c[0] + q.nx * (q.dist * e2 + 3), c[1] + q.ny * (q.dist * e2 + 3), mix(q.r0, q.r1, e2), q.a0 * (1 - t) ** 1.6 * sstep(0, 0.08, t)); }
    if (pd.length) {
      pr = P.puff; gl.useProgram(pr.p); cam(pr); S(pr, 'uLcol', ...Lc); S(pr, 'uLI', LI[0], LI[1]); gl.bindVertexArray(P.puffVAO); gl.bindBuffer(gl.ARRAY_BUFFER, P.puffBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pd), gl.DYNAMIC_DRAW);
      const l = gl.getAttribLocation(pr.p, 'aP'); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 16, 0); gl.vertexAttribDivisor(l, 1);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, pd.length / 4); gl.vertexAttribDivisor(l, 0);
    }
    gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
  }

  // ---- the loop: frames only while something moves
  function active(now) {
    if (anim) return true;
    if (now - land < REST_MS + 40 || now - puffAt < REST_MS) return true;
    if (strays.some((s) => s.fl)) return true;
    return stamps.some((s) => now - s.t < BRUSH_MS);
  }
  function frame(now) {
    raf = 0; if (dead || !gl || !L || broken) return;
    if (anim) {
      const t = (now - anim.t0) / anim.dur;
      if (anim.type === 'flip' && t >= 0.62 && !swapped) { swapped = true; shown = anim.to; paintMask(); }
      if (t >= 1) {
        const was = anim; anim = null; land = now; launchStrays(now); puffsAt(now);
        if (was.type === 'flip' && shown !== was.to) { shown = was.to; paintMask(); }
        if (queue >= 0 && queue !== was.to) { const q = queue; queue = -1; startFlip(q, now + 150); } else queue = -1;
      }
    }
    stamps = stamps.filter((s) => now - s.t < BRUSH_MS);
    draw(now);
    if (active(now)) raf = requestAnimationFrame(frame);
    else { if (now - land > REST_MS) land = -1e9; draw(now + 0); }
  }
  function kick() { if (!raf && !dead && gl && L && seen) raf = requestAnimationFrame(frame); }
  function drawNow() { if (gl && L && !dead && !raf && opened) draw(performance.now()); }

  // ---- choosing a language
  function mark() {
    list.querySelectorAll('.mt-doormat__link').forEach((a, i) => { if (i === cur) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    if (say) say.textContent = langs[cur].greeting;
    if (still) still.textContent = langs[cur].greeting;
  }
  function startFlip(to, at) {
    swapped = false; anim = { type: 'flip', to, t0: at ?? performance.now(), dur: FLIP_MS }; kick();
  }
  function choose(i, user) {
    if (i === cur && user !== 'force') return;
    cur = i; mark();
    root.dispatchEvent(new CustomEvent('matter:language', { bubbles: true, detail: { code: langs[i].code, name: langs[i].name, greeting: langs[i].greeting, index: i } }));
    if (!gl || !L || broken || calm() || !seen) { shown = i; if (L && gl) paintMask(); drawNow(); return; }
    if (anim) { queue = i; return; }
    const now = performance.now(); startFlip(i, Math.max(now, land + 180));
  }
  function buildList(keep) {
    list.replaceChildren();
    langs.forEach((l, i) => {
      const li = document.createElement('li'), a = document.createElement('a'), sv = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), nm = document.createElement('span');
      a.className = 'mt-doormat__link'; a.href = `#${l.code}`; a.lang = l.code; a.setAttribute('hreflang', l.code); a.tabIndex = i === 0 ? 0 : -1;
      sv.setAttribute('class', 'mt-doormat__tuft'); sv.setAttribute('viewBox', '0 0 16 14'); sv.setAttribute('aria-hidden', 'true');
      for (let k = 0; k < 7; k++) { const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'), x = 3 + k * 1.7, lean = (k - 3) * 0.9; p.setAttribute('d', `M${x} 13 Q${x + lean * 0.4} 7 ${x + lean} ${3 + Math.abs(k - 3) * 1.1}`); sv.append(p); }
      nm.className = 'mt-doormat__name'; nm.textContent = l.name; a.append(sv, nm); li.append(a); list.append(li);
    });
    if (keep !== undefined) { cur = keep; }
    mark(); rove(cur);
  }
  const links = () => [...list.querySelectorAll('.mt-doormat__link')];
  function rove(i) { links().forEach((a, k) => { a.tabIndex = k === i ? 0 : -1; }); }
  on(list, 'click', (e) => {
    const a = e.target.closest('.mt-doormat__link'); if (!a) return; const i = links().indexOf(a);
    if (a.getAttribute('href').startsWith('#')) e.preventDefault();
    rove(i); choose(i, 'user');
  });
  on(list, 'keydown', (e) => {
    const all = links(), at = all.indexOf(document.activeElement); if (at < 0) return; let to = -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') to = (at + 1) % all.length; else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') to = (at - 1 + all.length) % all.length; else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = all.length - 1;
    else if (e.key === ' ') { e.preventDefault(); all[at].click(); return; }
    if (to >= 0) { e.preventDefault(); rove(to); all[to].focus(); }
  });

  // ---- the pointer brushes the pile
  on(root, 'pointermove', (e) => {
    if (!gl || !L || broken || calm() || anim || performance.now() - land < 200) return;
    const r = root.getBoundingClientRect(), k = root.offsetWidth / (r.width || 1), x = (e.clientX - r.left) * k - L.mx, y = (e.clientY - r.top) * k - L.my;
    if (Math.abs(x) > L.Ao + 30 || Math.abs(y) > L.Bo + 30) { last = null; return; }
    const now = performance.now();
    if (last) {
      const dx = x - last.x, dy = y - last.y, d = Math.hypot(dx, dy), sp = d / Math.max(4, now - last.t);
      if (d >= 7) {
        const str = clamp(sp * 0.55, 0.22, 1), n = Math.min(6, Math.floor(d / 12) + 1);
        for (let i = 1; i <= n; i++) stamps.push({ x: last.x + dx * i / n, y: last.y + dy * i / n, dx: dx / d * str * 0.55, dy: dy / d * str * 0.55, t: now });
        if (stamps.length > 32) stamps.splice(0, stamps.length - 32);
        last = { x, y, t: now }; kick();
      }
    } else last = { x, y, t: now };
  }, { passive: true });
  on(root, 'pointerleave', () => { last = null; });

  // ---- size
  function resize() {
    if (!layout()) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2); dpr = Math.min(dpr, Math.sqrt(6.4e6 / (W * H)));
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    pal = palette();
    root.style.setProperty('--tuft', o.mat);
    if (!gl && !broken) { if (!initGL()) { broken = true; root.dataset.nogl = ''; } }
    if (gl && !broken) { buildBody(); paintMask(); }
    if (gl && !broken && opened) { if (!raf) draw(performance.now()); else kick(); }
  }
  const ro = new ResizeObserver(() => resize()); ro.observe(root);
  const io = new IntersectionObserver((es) => {
    const v = es.some((e) => e.isIntersecting); seen = v;
    if (v && !opened && gl && L && !broken) { opened = true; open(); } else if (v) { drawNow(); }
  }, { rootMargin: '100px' }); io.observe(root);
  function open() {
    const go = () => {
      if (dead || !gl || !L) return;
      paintMask();
      if (calm()) { drawNow(); return; }
      anim = { type: 'drop', t0: performance.now(), dur: DROP_MS }; swapped = true; kick();
    };
    if (fontOk()) go(); else { let done = false; const f = () => { if (done) return; done = true; go(); }; document.fonts.load('100px "Boldonse"', langs[shown].greeting).then(f, f); setTimeout(f, 600); }
  }
  on(document.fonts, 'loadingdone', () => { if (!dead && L) { layout(); remask(); drawNow(); } });

  buildList(0);
  resize();
  if (!broken && gl) { if (seen && !opened) { opened = true; open(); } }

  return {
    update(next) {
      const was = { l: o.languages };
      o = { ...o, ...next };
      if (o.languages !== was.l) { const code = langs[cur]?.code; langs = parseLanguages(o.languages); const k = langs.findIndex((l) => l.code === code); buildList(k >= 0 ? k : 0); shown = cur; }
      if (!L) return;
      layout(); pal = palette(); root.style.setProperty('--tuft', o.mat);
      if (gl && !broken) { buildBody(); paintMask(); drawNow(); }
    },
    replay() { if (!gl || !L || broken || calm()) return; anim = { type: 'drop', t0: performance.now(), dur: DROP_MS }; swapped = true; kick(); },
    destroy() {
      dead = true; off.abort(); ro.disconnect(); io.disconnect(); if (raf) cancelAnimationFrame(raf);
      if (gl) { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      canvas.remove(); list.replaceChildren(...keepItems);
      for (const [el, v] of [[root, keepStyle.root], [list, keepStyle.list]]) { if (v === null) el.removeAttribute('style'); else el.setAttribute('style', v); }
      delete root.dataset.nogl; delete root.dataset.mode; delete list.dataset.mode; delete list.dataset.fit;
      if (say) say.textContent = ''; if (still) { still.textContent = ''; still.removeAttribute('style'); }
    },
  };
}
