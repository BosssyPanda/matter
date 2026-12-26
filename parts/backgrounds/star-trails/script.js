// Star trails: one long exposure drawn live. Three passes into one half-float picture in linear light:
// the sky, the arcs (added, because a shutter adds light), then the ridge and the tent over it, a gentle shoulder and a dither at the end.
const FULLSCREEN = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const SKY = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uS; uniform vec3 uZen, uMid, uGlow; uniform float uGlowX; uniform vec4 uMeteor;
out vec4 o;
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  float g = clamp(p.y / (uRes.y * 0.86), 0.0, 1.0);
  float x = p.x / uRes.x;
  float bias = 0.78 + 0.22 * cos((x - uGlowX) * 2.6);
  float w1 = pow(g, 1.55);
  float w2 = clamp(pow(g, 3.6) * bias * 1.04, 0.0, 1.0);
  vec3 c = mix(mix(uZen, uMid, w1), uGlow, w2);
  // one faint meteor: a straight line among the arcs, brighter at its head
  vec2 a = uMeteor.xy, b = uMeteor.zw, ab = b - a;
  float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  float d = length(p - (a + ab * t));
  float sg = 0.8 * uS;
  c += vec3(0.62, 0.95, 0.85) * 0.10 * pow(t, 2.4) * exp(-d * d / (2.0 * sg * sg)) * smoothstep(0.0, 0.08, t);
  o = vec4(c, 1.0);
}`;

const ARC_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec4 aA;
layout(location = 1) in vec4 aB;
layout(location = 2) in vec4 aC;
uniform vec2 uRes; uniform float uS; uniform vec2 uPole; uniform float uSpan; uniform float uSide; uniform float uQuiet;
out vec2 vUV; out vec4 vP; out vec3 vCol;
const int SEG = 72;
void main() {
  int id = gl_VertexID; int k = id >> 1; float side = ((id & 1) == 0) ? -1.0 : 1.0;
  float t = float(k) / float(SEG);
  vec2 p0 = aA.z < 0.5 ? aA.xy * uRes : uPole + aA.x * uRes.y * vec2(cos(aA.y), sin(aA.y));
  vec2 d = p0 - uPole;
  float sig = aB.y * uS;
  float hw = 3.4 * sig + uS;
  float r = max(length(d), hw + uS);
  float th0 = atan(d.y, d.x);
  float pad = min(hw / r, 3.0);
  float s = mix(-pad, uSpan + pad, t);
  float ang = th0 + s - 0.5 * uSpan;
  vec2 dir = vec2(cos(ang), sin(ang));
  vec2 pos = uPole + dir * (r + side * hw);
  float yN = p0.y / uRes.y;
  float q = uSide < 0.5 ? smoothstep(0.50, 0.74, yN) : 1.0 - smoothstep(0.10, 0.40, yN);
  float hide = step(aA.w, uQuiet * 0.66 * q * (1.0 - clamp(aB.x * 2.0, 0.0, 0.85)));
  float L = r * uSpan;
  vUV = vec2(r * s, side * hw);
  vP = vec4(L, aB.x * pow(1.0 + L * 0.004 / uS, -0.4), sig, 0.0);
  vCol = aC.rgb;
  gl_Position = hide > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(pos / uRes * vec2(2.0, -2.0) + vec2(-1.0, 1.0), 0.0, 1.0);
}`;

const ARC_FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec4 vP; in vec3 vCol;
uniform vec2 uRes; uniform float uSide; uniform float uQuiet;
out vec4 o;
void main() {
  float L = vP.x, sig = vP.z, u = vUV.x, v = vUV.y;
  float dx = u - clamp(u, 0.0, L);
  float d2 = dx * dx + v * v;
  float g = exp(-d2 / (2.0 * sig * sig));
  float tt = clamp(u / max(L, 1e-3), 0.0, 1.0);
  float env = pow(max(sin(3.14159265 * tt), 0.0), 0.7);
  float f = smoothstep(2.0 * sig, 12.0 * sig, L);
  float e = mix(1.0, env, f);
  float halo = exp(-d2 / (18.0 * sig * sig)) * 0.05 * (1.0 - f);
  float yN = 1.0 - gl_FragCoord.y / uRes.y;
  float fade = 1.0 - 0.75 * smoothstep(0.55, 0.86, yN);
  float q = uSide < 0.5 ? smoothstep(0.50, 0.74, yN) : 1.0 - smoothstep(0.10, 0.40, yN);
  fade *= 1.0 - uQuiet * 0.58 * q;
  o = vec4(vCol * (vP.y * (g * e + halo) * fade), 1.0);
}`;

const COMPOSE = `#version 300 es
precision highp float;
uniform sampler2D uScene; uniform vec2 uRes; uniform float uS; uniform vec3 uGlow, uZen, uLamp; uniform vec3 uTent; uniform float uSeed;
out vec4 o;
float h1(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float vn(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
// ridges: straight slopes between jittered crests and valleys; a few valleys sit right under a crest and make steep faces
vec2 vtx(float k, float cw, float seed, float cliffP) {
  float j = h1(k * 3.17 + seed), j2 = h1(k * 7.31 + seed + 5.0);
  bool peak = mod(k, 2.0) < 0.5;
  float px = (k + 0.5 + (j - 0.5) * 0.7) * cw;
  if (!peak && j2 > 1.0 - cliffP) px = (k + 0.16) * cw;
  float y = peak ? 0.45 + 0.55 * h1(k * 5.7 + seed + 9.0) : 0.62 * h1(k * 2.9 + seed + 13.0);
  return vec2(px, y);
}
float poly(float x, float cw, float seed, float cliffP) {
  float k = floor(x / cw);
  vec2 v0 = vtx(k, cw, seed, cliffP), a, b;
  if (x < v0.x) { a = vtx(k - 1.0, cw, seed, cliffP); b = v0; } else { a = v0; b = vtx(k + 1.0, cw, seed, cliffP); }
  return mix(a.y, b.y, clamp((x - a.x) / (b.x - a.x), 0.0, 1.0));
}
// small sharp breaks in a slope, faded out where they would be smaller than a few pixels
float jag(float u, float seed) {
  float f1 = 38.0, f2 = 9.0;
  float w1 = smoothstep(1.6 * uS, 4.5 * uS, uRes.y / f1);
  float n1 = 1.0 - abs(2.0 * vn(u * f1 + seed) - 1.0), n2 = 1.0 - abs(2.0 * vn(u * f2 + seed + 3.0) - 1.0);
  return mix(0.5, n1, w1) * 0.45 + n2 * 0.55;
}
float nearRaw(float x) { float u = x / uRes.y; return uRes.y * (0.94 - 0.17 * poly(u, 0.27, uSeed, 0.5) - 0.014 * jag(u, uSeed + 2.0) - 0.04 * (1.0 - x / uRes.x)); }
float nearY(float x) {
  float y = nearRaw(x);
  float w = 1.0 - smoothstep(1.9 * uTent.y, 3.8 * uTent.y, abs(x - uTent.x));
  float ys = nearRaw(uTent.x) + 0.2 * uTent.y;
  return mix(y, ys + 0.1 * uTent.y * (vn(x / (uTent.y * 0.35)) - 0.5), w);
}
float midY(float x) { float u = x / uRes.y; return uRes.y * (0.875 - 0.145 * poly(u + 3.1, 0.37, uSeed + 20.0, 0.45) - 0.010 * jag(u, uSeed + 7.0) - 0.02 * (x / uRes.x)); }
float farY(float x) { float u = x / uRes.y; return uRes.y * (0.805 - 0.115 * poly(u + 7.7, 0.5, uSeed + 40.0, 0.35) - 0.008 * jag(u, uSeed + 11.0) - 0.02 * (1.0 - x / uRes.x)); }
float cover(float y, float yl, float yr, float dx) { float m = (yr - yl) / dx; return clamp(y / sqrt(1.0 + m * m) + 0.5, 0.0, 1.0); }
float sdTri(vec2 p, vec2 a, vec2 b, vec2 c) {
  vec2 e0 = b - a, e1 = c - b, e2 = a - c, v0 = p - a, v1 = p - b, v2 = p - c;
  vec2 pq0 = v0 - e0 * clamp(dot(v0, e0) / dot(e0, e0), 0.0, 1.0);
  vec2 pq1 = v1 - e1 * clamp(dot(v1, e1) / dot(e1, e1), 0.0, 1.0);
  vec2 pq2 = v2 - e2 * clamp(dot(v2, e2) / dot(e2, e2), 0.0, 1.0);
  float s = sign(e0.x * e2.y - e0.y * e2.x);
  vec2 d = min(min(vec2(dot(pq0, pq0), s * (v0.x * e0.y - v0.y * e0.x)), vec2(dot(pq1, pq1), s * (v1.x * e1.y - v1.y * e1.x))), vec2(dot(pq2, pq2), s * (v2.x * e2.y - v2.y * e2.x)));
  return -sqrt(d.x) * sign(d.y);
}
float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
float box(float a, float lo, float hi, float aa) { return smoothstep(lo - aa, lo + aa, a) * (1.0 - smoothstep(hi - aa, hi + aa, a)); }
// the ground in the tent's light, in tent widths, y down from the foot of the tent. It is seen from low down, so depth is pressed together.
// The lamp stands low behind the stones: they are dark towards us with one lit rim, and their shadows run out from the tent like spokes.
const float PRESS = 0.40, LAMP = 0.40;
float h2(vec2 p) { vec3 a = fract(vec3(p.xyx) * 0.1031); a += dot(a, a.yzx + 33.33); return fract((a.x + a.y) * a.z); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y); }
float swell(vec2 g) { return 0.10 * n2(g * 1.15 + uSeed) + 0.022 * n2(g * 4.3 + 7.0); }
const int STONES = 17;
vec3 stone(float j) { // where it stands (x, depth) and how big it is; the nearest come last, so they are drawn over the others
  float z = 0.30 + 2.7 * (j + 0.8 * h1(j * 2.3 + uSeed)) / float(STONES);
  float x = (h1(j * 4.1 + 5.0 + uSeed) - 0.5) * (2.2 + 1.1 * z);
  x += sign(x) * 0.55 * (1.0 - smoothstep(0.7, 1.3, z)); // nothing lies on the doorstep
  return vec3(x, z, 0.030 + 0.150 * pow(h1(j * 6.7 + 8.0 + uSeed), 2.4));
}
float ground(vec2 q, float aa) {
  vec2 g = vec2(q.x, q.y / PRESS + 0.10);
  float a0 = swell(g), sx = (swell(g + vec2(0.05, 0.0)) - a0) / 0.05, sz = (swell(g + vec2(0.0, 0.05)) - a0) / 0.05;
  float lit = max(dot(normalize(vec3(-sx, 1.0, -sz)), vec3(-g.x, LAMP, -g.y) / sqrt(dot(g, g) + LAMP * LAMP)), 0.0) * 1.7;
  lit *= 0.90 + 0.20 * n2(g * vec2(46.0, 26.0));
  for (int i = 0; i < STONES; i++) {
    vec3 s = stone(float(i)); float D = length(s.xy); vec2 dir = s.xy / D, r = g - s.xy;
    float al = dot(r, dir), ac = abs(dot(r, vec2(-dir.y, dir.x))), hs = s.z * 1.1;
    float len = D * hs / max(LAMP - hs, 0.07), w = s.z * (1.0 + max(al, 0.0) / D), soft = 0.02 + 0.10 * max(al, 0.0);
    lit *= 1.0 - 0.94 * smoothstep(-s.z * 0.5, 0.0, al) * (1.0 - smoothstep(len * 0.55, len * 1.15, al)) * (1.0 - smoothstep(w - soft, w + soft, ac));
  }
  for (int i = 0; i < STONES; i++) {
    float j = float(i); vec3 s = stone(j); vec2 foot = vec2(s.x, (s.y - 0.10) * PRESS), d = q - foot + vec2(0.0, s.z * 0.40);
    float an = atan(d.y, d.x), rough = 1.0 + 0.09 * sin(an * 3.0 + j * 2.1) + 0.05 * sin(an * 5.0 + j * 4.7);
    vec2 u = d / (vec2(1.12, 0.74 + 0.22 * h1(j * 3.3)) * s.z * rough); float m = dot(u, u);
    float ins = (1.0 - smoothstep(1.0 - 2.0 * aa / s.z, 1.0 + 2.0 * aa / s.z, m)) * (1.0 - smoothstep(-aa, aa, q.y - foot.y - 0.12 * s.z));
    if (ins < 0.004) continue;
    vec3 n = vec3(u.x, -u.y, sqrt(max(1.0 - m, 0.0))), L = normalize(vec3(-s.x, LAMP + 0.10, -s.y));
    lit = mix(lit, 0.012 + 2.3 * max(dot(n, L), 0.0) * (0.88 + 0.24 * n2(u * 7.0 + j)), ins);
  }
  return lit;
}
float sdCap(vec2 p, vec2 a, vec2 b, float r) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - r; }
void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 p = vec2(fc.x, uRes.y - fc.y);
  vec3 col = texelFetch(uScene, ivec2(fc), 0).rgb;
  vec3 gb = uGlow * vec3(0.5, 0.75, 1.25);
  // three planes, each a little lighter and bluer the further away it is
  float yF = farY(p.x);
  float cF = cover(p.y - yF, yF, farY(p.x + 1.0), 1.0);
  col = mix(col, gb * 0.36 * mix(1.0, 0.55, clamp((p.y - yF) / (0.15 * uRes.y), 0.0, 1.0)) + uZen * 0.5, cF);
  float yM = midY(p.x);
  float cM = cover(p.y - yM, yM, midY(p.x + 1.0), 1.0);
  col = mix(col, gb * 0.13 * mix(1.0, 0.45, clamp((p.y - yM) / (0.15 * uRes.y), 0.0, 1.0)) + uZen * 0.4, cM);
  float yn = nearY(p.x);
  float cn = cover(p.y - yn, nearY(p.x - 0.5), nearY(p.x + 0.5), 1.0);
  float tw = uTent.y, th = tw * 0.68;
  float yS = nearY(uTent.x);
  vec3 nearC = uZen * 0.16 + uGlow * 0.006;
  // the tent's light on the ground round it, gone within about three tent widths
  vec2 q = (p - vec2(uTent.x, yS)) / tw;
  float dl = length(vec2(q.x * 0.85, (q.y + 0.25) * 1.2));
  float fall = pow(1.0 / (1.0 + dl * dl / 0.8), 1.5) * (1.0 - smoothstep(2.1, 3.1, dl));
  if (fall > 0.003 && cn > 0.0 && q.y > 0.0) nearC += uLamp * vec3(1.0, 0.8, 0.55) * 1.05 * ground(q, 0.7 / tw) * fall;
  col = mix(col, nearC, cn);
  // the tent: a small ridge tent seen from the front, lamp inside
  vec2 q0 = p - vec2(uTent.x, yS + 0.5 * uS);
  vec2 A = vec2(0.0, -th), B1 = vec2(-tw * 0.5, 0.0), B2 = vec2(tw * 0.5, 0.0);
  float sd = sdTri(q0, A, B1, B2);
  float ct = clamp(0.5 - sd, 0.0, 1.0);
  if (ct > 0.0) {
    float low = smoothstep(-th, 0.0, q0.y);
    vec2 lc = (q0 - vec2(0.0, -th * 0.18)) / vec2(tw * 0.46, th * 0.62);
    float gl = exp(-dot(lc, lc) * 0.9);
    float ang = atan(q0.x, q0.y + th);
    float fold = 1.0 + 0.16 * sin(ang * 12.0 + 1.3 * sin(ang * 5.0)) * (0.35 + 0.65 * low);
    vec3 fab = uLamp * (0.05 + 1.0 * gl * pow(low, 1.2)) * fold * mix(0.5, 1.0, smoothstep(0.0, 4.5 * uS, -sd));
    // two panels: seams from the ridge down to the pegs
    float sm = min(sdSeg(q0, vec2(-tw * 0.03, -th * 0.96), vec2(-tw * 0.36, 0.0)), sdSeg(q0, vec2(tw * 0.03, -th * 0.96), vec2(tw * 0.36, 0.0)));
    fab *= 1.0 - 0.45 * clamp(1.0 - sm / (0.9 * uS), 0.0, 1.0);
    // the open door: the flap pulled aside on the left, the lit inside
    float dsd = sdTri(q0, vec2(0.0, -th * 0.74), vec2(-tw * 0.17, 0.0), vec2(tw * 0.17, 0.0));
    float door = clamp(0.5 - dsd, 0.0, 1.0);
    vec3 inside = uLamp * vec3(1.0, 0.9, 0.68) * (1.15 + 0.5 * low);
    float flapSd = sdTri(q0, vec2(-tw * 0.01, -th * 0.74), vec2(-tw * 0.17, 0.0), vec2(-tw * 0.31, 0.0));
    float flap = clamp(0.5 - flapSd, 0.0, 1.0);
    fab = mix(fab, uLamp * (0.10 + 0.35 * low) * (1.0 + 0.2 * sin(q0.x / tw * 40.0)), flap);
    fab = mix(fab, inside, door * (1.0 - flap * 0.0));
    col = mix(col, fab, ct);
  }
  // dark ground sheet in front of the door and taut lines to the pegs
  vec2 gs = q0 - vec2(0.0, tw * 0.03);
  float sheet = box(gs.x, -tw * (0.62 - 0.1 * gs.y / tw), tw * (0.62 - 0.1 * gs.y / tw), 0.7 * uS) * box(gs.y, -tw * 0.04, tw * 0.05, 0.7 * uS);
  col = mix(col, vec3(0.002, 0.0012, 0.0006), sheet);
  float gA = sdSeg(q0, vec2(-tw * 0.04, -th * 0.97), vec2(-tw * 1.18, tw * 0.02)), gB = sdSeg(q0, vec2(tw * 0.04, -th * 0.97), vec2(tw * 1.18, tw * 0.02));
  float gl2 = clamp(0.55 - min(gA, gB) / (0.8 * uS), 0.0, 1.0) * (1.0 - ct) * (1.0 - sheet);
  col += uLamp * 0.30 * gl2;
  // one small person in black, standing, head tilted back to the sky
  float h = th * 1.2, xp = uTent.x - 1.5 * tw, yP = nearY(uTent.x);
  vec2 pp = vec2(p.x - xp, yP + 0.6 * uS - p.y);
  float f = uTent.z > xp ? 1.0 : -1.0;
  float sp = sdCap(pp, vec2(-0.045 * h, 0.0), vec2(-0.03 * h, 0.47 * h), 0.026 * h);
  sp = min(sp, sdCap(pp, vec2(0.045 * h, 0.0), vec2(0.03 * h, 0.47 * h), 0.026 * h));
  sp = min(sp, sdCap(pp, vec2(0.0, 0.46 * h), vec2(0.0, 0.74 * h), 0.07 * h));
  sp = min(sp, sdCap(pp, vec2(-0.08 * h, 0.73 * h), vec2(-0.105 * h, 0.47 * h), 0.024 * h));
  sp = min(sp, sdCap(pp, vec2(0.08 * h, 0.73 * h), vec2(0.105 * h, 0.5 * h), 0.024 * h));
  sp = min(sp, sdCap(pp, vec2(0.0, 0.76 * h), vec2(-f * 0.012 * h, 0.83 * h), 0.026 * h));
  sp = min(sp, length(pp - vec2(-f * 0.03 * h, 0.875 * h)) - 0.058 * h);
  sp = min(sp, length(pp - vec2(f * 0.05 * h, 0.905 * h)) - 0.026 * h);
  float cp = clamp(0.5 - sp, 0.0, 1.0);
  if (cp > 0.0) {
    float rim = exp(min(sp, 0.0) / (1.4 * uS)) * smoothstep(-0.02 * h, 0.05 * h, pp.x);
    col = mix(col, vec3(0.0004) + uLamp * vec3(1.0, 0.8, 0.55) * 0.16 * rim, cp);
  }
  // vignette, shoulder, sRGB, dither
  vec2 vq = p / uRes - 0.5;
  col *= 1.0 - 0.30 * dot(vq, vq) * 1.6;
  vec3 c = 1.0 - exp(-col);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
  float n = (ign(fc) + ign(fc + vec2(47.0, 89.0)) - 1.0) / 255.0;
  o = vec4(c + n, 1.0);
}`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const srgbToLin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
const toOk = ([r, g, b]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
};
const fromOk = ([L, a, b]) => {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * b, 3);
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s].map((v) => clamp(v, 0, 1));
};

// Star colours as they are photographed: blue-white, white, pale gold, amber, a few red. Nothing violet.
const SPECTRA = [['#9db9ff', 0.17], ['#c8d8ff', 0.2], ['#f4f4ff', 0.17], ['#fff2e2', 0.14], ['#ffe2b0', 0.12], ['#ffc27a', 0.1], ['#ff9c62', 0.05], ['#ff6a4a', 0.05]]
  .map(([h, w]) => [[1, 3, 5].map((i) => srgbToLin(parseInt(h.slice(i, i + 2), 16) / 255)), w]);
const pickSpectrum = (u) => { let a = 0; for (const [c, w] of SPECTRA) { a += w; if (u < a) return c; } return SPECTRA[0][0]; };

const COUNT = 1900;
function makeStars() {
  const rnd = mulberry(26122026);
  const X0 = -0.15, X1 = 1.15, Y0 = -0.2, Y1 = 0.95;
  const ms = [];
  for (let i = 0; i < COUNT; i++) ms.push(Math.log10(1 + rnd() * (Math.pow(10, 0.44 * 5.9) - 1)) / 0.44);
  ms.sort((a, b) => a - b);
  ms[0] = 0.55;
  const placed = [];
  const data = new Float32Array(COUNT * 12);
  for (let i = 0; i < COUNT; i++) {
    let x, y, mode = 0;
    if (i === 0) { mode = 1; x = 0.05; y = 2.1; }
    else if (rnd() < 0.12) { mode = 1; x = Math.exp(Math.log(0.025) + rnd() * (Math.log(0.4) - Math.log(0.025))); y = rnd() * Math.PI * 2; }
    else if (i < 260) {
      let best = null, bestD = -1;
      for (let c = 0; c < 9; c++) {
        const cx = X0 + rnd() * (X1 - X0), cy = Y0 + rnd() * (Y1 - Y0);
        let d = 1e9; for (const [px, py] of placed) d = Math.min(d, (cx - px) * (cx - px) * 2.2 + (cy - py) * (cy - py));
        if (d > bestD) { bestD = d; best = [cx, cy]; }
      }
      [x, y] = best; placed.push(best);
    } else { x = X0 + rnd() * (X1 - X0); y = Y0 + rnd() * (Y1 - Y0); }
    const top = i < COUNT / 8;
    const pk = 2.6 * Math.pow(10, -0.46 * ms[i]) * (top ? 1.6 : 1);
    const sigma = Math.max(0.44 + 0.42 * Math.sqrt(Math.min(pk, 1.2) / 1.2), top ? 0.68 : 0);
    const col = pickSpectrum(rnd());
    const o = i * 12;
    data.set([x, y, mode, rnd(), pk, sigma, 0, 0, col[0] * 1.0, col[1] * 1.0, col[2] * 1.0, 0], o);
  }
  return data;
}

export function mount(root, options = {}) {
  let o = { sky: '#050914', glow: '#14343a', lamp: '#e8a33c', exposure: 34, side: 'Bottom', stars: 100, pole: 64, tent: 82, ...options };
  const canvas = root.querySelector('.mt-star-trails__sky');
  const off = new AbortController();
  const nothing = { update() {}, destroy() { off.abort(); } };
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  const half = gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  if (!gl || !half) return nothing;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); swatch.canvas.width = swatch.canvas.height = 1;
  const rgb = (css, fallback) => { swatch.clearRect(0, 0, 1, 1); swatch.fillStyle = fallback; swatch.fillStyle = String(css || '').trim() || fallback; swatch.fillRect(0, 0, 1, 1); const d = swatch.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]].map((v) => srgbToLin(v / 255)); };

  const prog = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(type); gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(p, sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) root.dataset.fault = gl.getShaderInfoLog(sh).slice(0, 300); }
    gl.linkProgram(p); const at = {};
    return { p, u: (n) => (at[n] ??= gl.getUniformLocation(p, n)) };
  };
  const skyP = prog(FULLSCREEN, SKY), arcP = prog(ARC_VS, ARC_FS), comP = prog(FULLSCREEN, COMPOSE);
  const emptyVao = gl.createVertexArray();
  const arcVao = gl.createVertexArray(); gl.bindVertexArray(arcVao);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, makeStars(), gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, i * 16); gl.vertexAttribDivisor(i, 1); }
  gl.bindVertexArray(null);
  let tex = null, fbo = null;

  let W = 0, H = 0, S = 1, cssW = 0, cssH = 0;
  let zen = [0, 0, 0], mid = [0, 0, 0], glow = [0, 0, 0], lamp = [1, 1, 1];
  const readColours = () => {
    const cs = getComputedStyle(root);
    const pageBg = cs.getPropertyValue('--page-bg').trim(), pageLamp = cs.getPropertyValue('--page-lamp').trim();
    const sk = toOk(rgb(pageBg || o.sky, '#050914')); sk[0] = Math.min(sk[0], 0.2);
    zen = fromOk(sk);
    glow = rgb(o.glow, '#14343a');
    const lm = toOk(rgb(pageLamp || o.lamp, '#e8a33c')); lm[0] = clamp(lm[0], 0.68, 0.86);
    lamp = fromOk(lm);
    mid = [zen[0] * 0.7 + glow[0] * 0.14, zen[1] * 0.7 + glow[1] * 0.2, zen[2] * 0.7 * 1.25 + glow[2] * 0.2 + 0.004];
  };

  // ---- the shutter -------------------------------------------------------------------------------------------------------
  const MAX_SPAN = 96 * Math.PI / 180;
  let rise = 0, boost = 0, shown = 0, hold = 0, energy = 0, frame = 0, last = 0, seen = true;
  const rest = () => clamp(Number(o.exposure) / 100, 0, 1);
  const target = () => rest() + (1 - rest()) * boost;
  const ease = (t) => 1 - Math.pow(1 - t, 3);

  function render() {
    if (!W || !H) return;
    const span = MAX_SPAN * clamp(shown, 0, 1);
    const top = o.side === 'Top';
    const pole = [clamp(Number(o.pole) / 100, 0.1, 0.9) * W, (top ? 0.56 : 0.30) * H];
    const area = cssW * cssH;
    const n = Math.floor(COUNT * clamp(Number(o.stars) / 100, 0.1, 1) * clamp(area / 1500, 0.14, 1));
    const xt = clamp(Number(o.tent) / 100, 0.1, 0.95) * W, tw = clamp(0.071 * cssW * S, 7 * S, 112 * S);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, W, H); gl.disable(gl.BLEND);
    gl.useProgram(skyP.p); gl.bindVertexArray(emptyVao);
    gl.uniform2f(skyP.u('uRes'), W, H); gl.uniform1f(skyP.u('uS'), S);
    gl.uniform3fv(skyP.u('uZen'), zen); gl.uniform3fv(skyP.u('uMid'), mid); gl.uniform3fv(skyP.u('uGlow'), glow);
    gl.uniform1f(skyP.u('uGlowX'), 0.33);
    gl.uniform4f(skyP.u('uMeteor'), 0.205 * W, 0.255 * H, 0.15 * W, 0.325 * H);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(arcP.p); gl.bindVertexArray(arcVao);
    gl.uniform2f(arcP.u('uRes'), W, H); gl.uniform1f(arcP.u('uS'), S); gl.uniform2f(arcP.u('uPole'), pole[0], pole[1]);
    gl.uniform1f(arcP.u('uSpan'), span); gl.uniform1f(arcP.u('uSide'), top ? 1 : 0); gl.uniform1f(arcP.u('uQuiet'), 1);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 146, n);
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    gl.useProgram(comP.p); gl.bindVertexArray(emptyVao);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(comP.u('uScene'), 0);
    gl.uniform2f(comP.u('uRes'), W, H); gl.uniform1f(comP.u('uS'), S);
    gl.uniform3fv(comP.u('uGlow'), glow); gl.uniform3fv(comP.u('uZen'), zen); gl.uniform3fv(comP.u('uLamp'), lamp);
    gl.uniform3f(comP.u('uTent'), xt, tw, pole[0]); gl.uniform1f(comP.u('uSeed'), 3.7);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function tick(now) {
    frame = 0;
    const dt = Math.min(0.05, Math.max(0.001, (now - (last || now - 16)) / 1000)); last = now;
    let more = false;
    if (rise < 1) { rise = Math.min(1, rise + dt / 1.55); more = true; }
    if (energy > 0) { boost = Math.min(1, boost + energy / 520); energy = 0; hold = 0.22; }
    else if (hold > 0) { hold -= dt; }
    if (hold <= 0 && boost > 0) boost = 0;
    const goal = target() * ease(rise);
    const tau = goal > shown ? 0.16 : 1.7;
    shown += (goal - shown) * (1 - Math.exp(-dt / tau));
    if (Math.abs(goal - shown) < 0.0015) shown = goal; else more = true;
    if (hold > 0 || boost > 0) more = true;
    render();
    if (more) wake(); else last = 0;
  }
  function wake() { if (seen && !frame) frame = requestAnimationFrame(tick); }

  const fit = () => {
    const w = root.offsetWidth, h = root.offsetHeight;
    if (w < 2 || h < 2) return;
    cssW = w; cssH = h;
    S = Math.min(devicePixelRatio || 1, 2); const area = w * h * S * S; if (area > 4.2e6) S *= Math.sqrt(4.2e6 / area);
    W = Math.max(2, Math.round(w * S)); H = Math.max(2, Math.round(h * S));
    canvas.width = W; canvas.height = H;
    if (tex) gl.deleteTexture(tex); if (fbo) gl.deleteFramebuffer(fbo);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, W, H);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    readColours(); render();
  };

  // ---- people open the shutter by scrolling or dragging --------------------------------------------------------------
  const pointer = { x: -1, y: -1, down: false };
  const inside = () => { const r = root.getBoundingClientRect(); return pointer.x >= r.left && pointer.x <= r.right && pointer.y >= r.top && pointer.y <= r.bottom; };
  const push = (amount) => { if (calm.matches || !seen) return; energy += amount; wake(); };
  addEventListener('pointermove', (e) => {
    const was = { x: pointer.x, y: pointer.y };
    pointer.x = e.clientX; pointer.y = e.clientY;
    if (e.buttons & 1 && was.x >= 0 && inside()) push(Math.hypot(e.clientX - was.x, e.clientY - was.y) * 1.3);
  }, { signal: off.signal, passive: true });
  addEventListener('wheel', (e) => {
    pointer.x = e.clientX; pointer.y = e.clientY;
    const se = document.scrollingElement;
    if (se && se.scrollHeight > se.clientHeight + 2) return;
    if (inside()) push(Math.abs(e.deltaY) + Math.abs(e.deltaX));
  }, { signal: off.signal, passive: true });
  const tops = new WeakMap();
  document.addEventListener('scroll', (e) => {
    const t = e.target === document ? document.scrollingElement : e.target;
    if (!t || t.scrollTop === undefined) return;
    const prev = tops.get(t); tops.set(t, t.scrollTop);
    if (prev !== undefined) push(Math.abs(t.scrollTop - prev));
  }, { signal: off.signal, passive: true, capture: true });

  const watcher = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) wake(); }, { threshold: 0 });
  watcher.observe(root);
  let sizeTimer = 0;
  const resized = new ResizeObserver(() => { if (!tex) { fit(); wake(); return; } clearTimeout(sizeTimer); sizeTimer = setTimeout(() => { fit(); }, 90); });
  resized.observe(root);
  calm.addEventListener('change', () => { rise = 1; shown = target(); render(); }, { signal: off.signal });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal: off.signal });
  if (calm.matches) { rise = 1; shown = rest(); } else { shown = 0; }
  fit();
  if (!calm.matches) wake();

  return {
    update(next = {}) {
      o = { ...o, ...next };
      readColours();
      if (calm.matches) shown = target();
      render(); wake();
    },
    destroy() {
      off.abort(); resized.disconnect(); watcher.disconnect(); cancelAnimationFrame(frame); frame = 0; clearTimeout(sizeTimer);
      if (tex) gl.deleteTexture(tex); if (fbo) gl.deleteFramebuffer(fbo); gl.deleteBuffer(buf);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh);
      delete root.dataset.fault;
    },
  };
}
