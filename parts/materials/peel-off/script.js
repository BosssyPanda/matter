// Peel and stick: a mint enamel locker door lit once into a texture, and five vinyl stickers drawn live. Each sticker is one quad: its outline is a distance field (the white cut edge is that field grown by a few px), its print is a texture, and the roll-up map bends it in the fragment shader: flat behind the peeling line, sampled by arc length on the roll, and past the top of the roll the white back lies over it. The curl, the shadow under it and the way it hangs from the pointer all come out of that one map.
const PI = Math.PI, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, sm = (t) => t * t * (3 - 2 * t), outc = (t) => 1 - (1 - t) ** 3;
const FACE = '"Tilt Warp"', INK = '#16130f', CW = '#FBF9F3', CUT = '#F7F4EC', BLUE = '#2B59D6', RTH = 2.8, RANGE = 22, PAD = 18;

const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const SHARED = `
const vec3 L = vec3(-.5195, -.6195, .5895);
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 srgb(vec3 c) { c = max(c, 0.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 shoulder(vec3 c) { return mix(c, .8 + .2 * (1. - exp(-(c - .8) / .2)), step(.8, c)); }
// the room: a dim ceiling, a dark floor and one window, hard-edged on its upper left and running out into the dark on its other side
vec3 env(vec3 d, vec2 pos) {
  vec2 w = d.xy + pos * .9, u = (w - vec2(-.02, -.56)) / vec2(.64, 1.0);
  float win = smoothstep(0., .012, u.x) * smoothstep(0., .012, u.y) * (1. - smoothstep(.93, 1., u.x)) * (1. - smoothstep(.93, 1., u.y)) * (1. - .86 * smoothstep(0., 1., u.x)) * (1. - .8 * smoothstep(0., 1., u.y));
  win *= clamp(1. - .85 * (smoothstep(.02, 0., abs(u.x - .5)) + smoothstep(.03, 0., abs(u.y - .5))), 0., 1.);
  vec3 sky = mix(vec3(.30, .36, .38) * mix(1., .35, smoothstep(-.5, .8, d.y)), vec3(.50, .72, .62), smoothstep(.1, -.6, d.z));
  return sky + vec3(1., .97, .92) * win * 2.3;
}`;
// ---- the door, lit once
const DOOR = `#version 300 es
precision highp float;
uniform vec4 uSize, uVent, uLock; uniform vec3 uDoor; out vec4 o;
${SHARED}
float halfW;
float sdBox(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
float rollH(float xl) { float t = (xl - 8.) / 30.; if (t <= 0.) return -30.; if (t >= 1.) return 0.; float c = 1. - t; return -30. * (1. - sqrt(1. - c * c)); }
vec2 ventHalf() { return vec2(uVent.w * 40. * .5 + 10., uVent.z * 24. * .5 + 9.); }
float hgt(vec2 q) {
  float h = rollH(q.x + halfW);
  h += (vnoise(q * .008) - .5) * 1.6 + (vnoise(q * .02 + 7.) - .5) * .35;
  h -= 2.4 * smoothstep(3., -2., sdBox(q - uVent.xy, ventHalf(), 8.));
  h += 3. * smoothstep(15., 12., length(q - uLock.xy));
  return h;
}
float scratch(vec2 q) {
  float m = 0.;
  for (int i = 0; i < 9; i++) { float f = float(i); vec2 a = (vec2(hash(vec2(f, 1.)), hash(vec2(f, 2.))) - .5) * vec2(uSize.x, uSize.y) / uSize.w, d = vec2(cos(hash(vec2(f, 3.)) * 6.28), sin(hash(vec2(f, 3.)) * 6.28)) * (50. + 90. * hash(vec2(f, 4.)));
    vec2 pa = q - a; float t = clamp(dot(pa, d) / dot(d, d), 0., 1.); m = max(m, smoothstep(.65, .0, length(pa - d * t)) * (.45 + .4 * hash(vec2(f, 5.)))); }
  return m;
}
vec3 shade(vec2 P) {
  float s = uSize.w; vec2 q = (P - uSize.xy * .5) / s; halfW = uSize.x * .5 / s; float xl = q.x + halfW;
  if (xl < 8.) return mix(uDoor, uDoor * .045, smoothstep(0., 60., P.y) * smoothstep(0., 60., uSize.y - P.y));
  float e = .7; vec2 g = vec2(hgt(q + vec2(e, 0.)) - hgt(q - vec2(e, 0.)), hgt(q + vec2(0., e)) - hgt(q - vec2(0., e))) / (2. * e);
  vec3 n = normalize(vec3(-g, 1.));
  float sc = scratch(q); vec3 alb = mix(uDoor, vec3(.62, .70, .66), sc * .55) * (1. + .016 * (vnoise(q * .21) - .5));
  float E = (.38 + 1.05 * max(dot(n, L), 0.)) * mix(.5, 1., smoothstep(0., 12., xl - 8.));
  vec3 Hh = normalize(L + vec3(0., 0., 1.)); float shine = uLock.z;
  vec3 R = vec3(2. * n.z * n.xy * 1.6, 2. * n.z * n.z - 1.); vec3 d = normalize(R);
  vec2 pos = (P - uSize.xy * .5) / (.5 * max(uSize.x, uSize.y));
  float F = .03 + .11 * shine + .96 * pow(1. - n.z, 5.);
  vec3 c = alb * E + env(d, pos) * F + vec3(pow(max(dot(n, Hh), 0.), 40.) * .3 * shine) + vec3(pow(max(dot(n, normalize(vec3(-.8, -.1, .6))), 0.), 50.) + pow(max(dot(n, normalize(vec3(-.1, -.8, .6))), 0.), 50.)) * (.25 + .5 * shine);
  float aa = .7 / s;
  vec2 vq = q - uVent.xy, cells = uVent.wz, pitch = vec2(40., 24.);
  if (abs(vq.x) < cells.x * pitch.x * .5 + 2. && abs(vq.y) < cells.y * pitch.y * .5 + 2.) {
    vec2 cell = (vq + cells * pitch * .5) / pitch, id = floor(cell);
    if (id.x >= 0. && id.y >= 0. && id.x < cells.x && id.y < cells.y) {
      vec2 ql = (fract(cell) - .5) * pitch; float sd = sdBox(ql, vec2(14., 8.), 4.), ty = (ql.y + 8.) / 16., inside = smoothstep(aa, -aa, sd);
      vec3 nh = normalize(vec3(0., .55, .83)); float Eh = .38 + 1.05 * max(dot(nh, L), 0.);
      vec3 hood = alb * Eh * (1. - .25 * smoothstep(.3, .5, ty)); hood = mix(hood, alb * 1.3 + .14, smoothstep(.16, 0., ty) * .85);
      vec3 hole = alb * mix(.012, .05, ty) + alb * E * .9 * smoothstep(.84, .96, ty) * smoothstep(-13., -10., ql.x) * smoothstep(13., 10., ql.x);
      vec3 sl = mix(hood, hole, smoothstep(.5, .55, ty));
      float cst = smoothstep(3.5, 0., sdBox(ql - vec2(1.8, 2.8), vec2(14., 8.), 4.)) * (1. - inside);
      c = mix(c * (1. - .5 * cst), sl, inside);
    }
  }
  vec2 lq = q - uLock.xy; float rl = length(lq);
  if (rl < 18.) {
    float body = smoothstep(13. + aa, 13. - aa, rl), sh = smoothstep(16., 11., length(lq - vec2(1.8, 2.8)));
    c *= 1. - .42 * sh * (1. - body);
    vec3 nl = normalize(vec3(lq / max(rl, .001) * smoothstep(8., 13., rl) * .95, 1.));
    vec3 steel = vec3(.66, .68, .66) * (.38 + 1.05 * max(dot(nl, L), 0.)) + env(normalize(vec3(2. * nl.z * nl.xy * 2., 2. * nl.z * nl.z - 1.)), pos) * (.35 + .4 * shine) + vec3(pow(max(dot(nl, Hh), 0.), 40.) * .5);
    float kh = min(sdBox(lq - vec2(0., 2.), vec2(1.6, 5.), .8), length(lq - vec2(0., -3.)) - 3.2);
    steel = mix(steel, vec3(.01), smoothstep(aa, -aa, kh)); steel *= 1. - .35 * smoothstep(11.5, 13., rl);
    c = mix(c, steel, body);
  }
  float fade = smoothstep(0., 60., P.y) * smoothstep(0., 60., uSize.y - P.y);
  return mix(uDoor, c, fade);
}
void main() {
  vec2 P = vec2(gl_FragCoord.x, uSize.y * uSize.z - gl_FragCoord.y) / uSize.z, px = vec2(.25 / uSize.z); vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) { vec2 j = vec2(float(i % 2) - .5, float(i / 2) - .5) * 2. * px; c += shade(P + j); }
  c = shoulder(c * .25); float fade = smoothstep(0., 60., P.y) * smoothstep(0., 60., uSize.y - P.y);
  o = vec4(srgb(c) + (hash(gl_FragCoord.xy) - .5) / 255. * smoothstep(.9, 1., fade), 1.);
}`;
const BLIT = `#version 300 es
precision highp float; uniform sampler2D uTex; out vec4 o; void main() { o = texelFetch(uTex, ivec2(gl_FragCoord.xy), 0); }`;
// ---- one sticker: the roll-up map
const STICK = `#version 300 es
precision highp float; precision highp sampler2D;
uniform vec4 uSize, uPose, uMap, uMap2, uTex, uWave, uShad; uniform sampler2D uCol, uSdf;
out vec4 o;
${SHARED}
#define AX uMap.xy
#define BX vec2(-uMap.y, uMap.x)
#define Q0 uMap.z
#define RR uMap.w
#define TH uMap2.x
#define EDGE uMap2.w
const float PI = 3.14159265;
vec2 sheetOf(vec2 P) { vec2 d = (P - uPose.xy) / uMap2.y; return vec2(d.x * uPose.z + d.y * uPose.w, -d.x * uPose.w + d.y * uPose.z); }
vec2 uvOf(vec2 S) { return (S + uTex.xy) / (2. * uTex.xy); }
float sdAt(vec2 S) { vec2 uv = uvOf(S); if (uv.x <= 0. || uv.y <= 0. || uv.x >= 1. || uv.y >= 1.) return 99.; return (textureLod(uSdf, uv, 0.).r - .5) * 2. * uTex.z; }
// the four places a sheet can be seen at x (along the axis, from the peeling line): the flap, the top of the roll, the near side of the roll, the flat part
bool cand(int i, float x, out float q, out float th, out float z) {
  float sT = sin(TH), cT = cos(TH);
  if (i == 0) { if (abs(cT) < .02) return false; float d = (x - RR * sT) / cT; if (d < 0.) return false; q = RR * TH + d; th = TH; z = RR * (1. - cT) + sT * d; return true; }
  if (i == 1) { if (TH <= PI * .5 || x <= 0. || x > RR) return false; th = PI - asin(x / RR); if (th > TH) return false; q = RR * th; z = RR * (1. - cos(th)); return true; }
  if (i == 2) { if (x <= 0. || x > RR) return false; th = asin(x / RR); if (th > TH) return false; q = RR * th; z = RR * (1. - cos(th)); return true; }
  if (x > 0.) return false; q = x; th = 0.; z = 0.; return true;
}
float heightAt(vec2 Sp, int skip, float bw) {
  float x = dot(Sp, AX) - Q0, y = dot(Sp, BX), best = 0., any = 0.;
  for (int i = 0; i < 4; i++) { float q, th, z; if (i == skip || !cand(i, x, q, th, z)) continue; float c = smoothstep(bw, -bw, sdAt((Q0 + q) * AX + y * BX) - EDGE); any = max(any, c); best = max(best, c * z); }
  return any * (uWave.w + uMap2.z) + best;
}
float march(vec2 Sp, int skip, int n, float jit) {
  vec2 dl = vec2(-.6435 * uPose.z + -.7655 * uPose.w, .6435 * uPose.w + -.7655 * uPose.z) / uMap2.y; float occ = 0., tm = uShad.y;
  for (int j = 0; j < 40; j++) { if (j >= n) break; float f = (float(j) + .35 + .3 * jit) / float(n), t = tm * f * f, h = heightAt(Sp + dl * t, skip, .8 + .62 * t), s = 1.2 + .32 * t;
    occ = max(occ, smoothstep(-s, s, h - t * 1.1) * smoothstep(.1, 1.2, h) / (1. + t * .022)); }
  return occ;
}
#ifdef SHADOW
void main() {
  vec2 P = vec2(gl_FragCoord.x, uSize.y * uSize.z - gl_FragCoord.y) / uSize.z, Sp = sheetOf(P);
  float a = march(Sp, -1, 36, hash(gl_FragCoord.xy)) * uShad.x; o = vec4(a * vec3(.40, .52, .50), a);
}
#else
vec4 tap(vec2 P, float dpx) {
  vec2 Sp = sheetOf(P), pos = (P - uSize.xy * .5) / (.5 * max(uSize.x, uSize.y)); float x = dot(Sp, AX) - Q0, y = dot(Sp, BX); vec4 acc = vec4(0.);
  vec3 V = vec3(0., 0., 1.), Hh = normalize(L + V);
  for (int i = 0; i < 4; i++) {
    float q, th, z; if (!cand(i, x, q, th, z)) continue;
    vec2 S = (Q0 + q) * AX + y * BX; float sd = sdAt(S), cut = sd - EDGE, aa = dpx / max(abs(i == 0 ? cos(TH) : cos(th)), .25);
    if (i == 3) aa = dpx;
    float cov = smoothstep(aa, -aa, cut); if (cov < .002) continue;
    bool back = th > PI * .5;
    vec3 n = back ? vec3(sin(th), 0., -cos(th)) : vec3(-sin(th), 0., cos(th));
    float e = .9; vec2 g = vec2(sdAt(S + vec2(e, 0.)) - sdAt(S - vec2(e, 0.)), sdAt(S + vec2(0., e)) - sdAt(S - vec2(0., e))); g = normalize(g + 1e-5);
    float rim = smoothstep(-uWave.w * 1.1, -.05, cut) * .95;
    n = normalize(n + rim * (dot(g, AX) * vec3(cos(th), 0., sin(th)) + dot(g, BX) * vec3(0., 1., 0.)));
    vec2 nxy = vec2(uPose.z * (n.x * AX.x + n.y * BX.x) - uPose.w * (n.x * AX.y + n.y * BX.y), uPose.w * (n.x * AX.x + n.y * BX.x) + uPose.z * (n.x * AX.y + n.y * BX.y));
    vec3 N = vec3(nxy, n.z);
    if (uWave.x >= 0.) { float r = length(S) / uWave.z, w = r - uWave.x * 1.25, ring = exp(-w * w * 40.) * sin(w * 20.) * uWave.y * (1. - uWave.x); N.xy += normalize(S + 1e-4) * ring * .22; N = normalize(N); }
    float E = .38 + 1.05 * max(dot(N, L), 0.), ndh = max(dot(N, Hh), 0.), F = .035 + .96 * pow(1. - max(N.z, 0.), 5.), shine = uTex.w; vec3 col;
    vec3 r = vec3(2. * N.z * N.xy, 2. * N.z * N.z - 1.);
    if (!back) {
      vec3 alb = lin(textureLod(uCol, uvOf(S), 0.).rgb);
      col = alb * E + env(normalize(r), pos) * F * (.4 + 1.6 * shine) + vec3(pow(ndh, 110.) * .8 * shine);
    } else {
      float fib = (vnoise(vec2(dot(S, AX) * .9, dot(S, BX) * .035)) - .5) * .035 + (vnoise(vec2(dot(S, AX) * .06, dot(S, BX) * 1.7)) - .5) * .03 + (hash(floor(S * 1.5)) - .5) * .012;
      vec3 alb = vec3(.935, .93, .915) * (1. + fib);
      float sheen = (pow(ndh, 7.) * .15 + pow(ndh, 60.) * .3 * shine) * (.7 + .6 * vnoise(vec2(dot(S, AX) * .02, dot(S, BX) * .8)));
      col = alb * E + vec3(sheen) + env(normalize(r), pos) * F * (.2 + .8 * shine) + vec3(.9, 1., .96) * pow(1. - max(N.z, 0.), 2.) * .5 * (.3 + shine);
    }
    if (i == 3 && uShad.z > .5) col *= 1. - .6 * march(Sp, 3, 8, hash(gl_FragCoord.xy + 3.));
    col = srgb(shoulder(col));
    acc.rgb += (1. - acc.a) * cov * col; acc.a += (1. - acc.a) * cov; if (acc.a > .995) break;
  }
  return acc;
}
void main() {
  vec2 P = vec2(gl_FragCoord.x, uSize.y * uSize.z - gl_FragCoord.y) / uSize.z; float dpx = .72 / uSize.z; vec4 c;
  if (uShad.z > .5) { c = vec4(0.); for (int i = 0; i < 4; i++) { vec2 j = (vec2(float(i % 2), float(i / 2)) * 2. - 1.) * .27 / uSize.z; c += tap(P + j + vec2(.0625, .03) * float(i - 2) / uSize.z, dpx); } c *= .25; }
  else c = tap(P, dpx);
  o = c;
}
#endif`;

// ---- drawing the stickers (design px, centred on the middle of each box)
const circ = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
const rrect = (x, y, w, h, r) => `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
function eyeArt() {
  const B = (t) => { const u = 1 - t, X = [-112, -60, 60, 112], Y = [0, -64, -64, 0]; return [u * u * u * X[0] + 3 * u * u * t * X[1] + 3 * u * t * t * X[2] + t * t * t * X[3], u * u * u * Y[0] + 3 * u * u * t * Y[1] + 3 * u * t * t * Y[2] + t * t * t * Y[3]]; };
  const ops = [];
  [[.13, 21], [.3, 27], [.5, 31], [.7, 27], [.87, 21]].forEach(([t, len]) => { const [x, y] = B(t), [x2, y2] = B(t + .01), tx = x2 - x, ty = y2 - y, l = Math.hypot(tx, ty), ux = tx / l, uy = ty / l, nx = uy, ny = -ux, lean = (t - .5) * 34; ops.push({ d: `M${x - ux * 8} ${y - uy * 8}L${x + nx * len + lean} ${y + ny * len}L${x + ux * 8} ${y + uy * 8}Z`, fill: 'K', stroke: 'K', lw: 6 }); });
  const almond = 'M-112 0C-60 -64 60 -64 112 0C60 64 -60 64 -112 0Z';
  ops.push({ d: almond, fill: 'W', stroke: 'K', lw: 10 }, { d: 'M-112 0C-60 -64 60 -64 112 0', stroke: 'K', lw: 17 }, { d: circ(6, -1, 41), fill: 'B', stroke: 'K', lw: 7, clip: almond }, { d: circ(6, -1, 17), fill: 'K', clip: almond, inner: 1 }, { d: circ(-8, -16, 9), fill: 'W', clip: almond, inner: 1 }, { d: circ(17, 9, 4.5), fill: 'W', clip: almond, inner: 1 });
  return { ops, box: [-122, -84, 122, 56] };
}
function boltArt() {
  const P = 'M14 -135L70 -135L36 -38L68 -38L-40 135L-10 10L-56 10Z';
  return { ops: [{ d: P, fill: 'R', stroke: 'K', lw: 14, xf: [[19, 21, 0]] }, { d: P, fill: 'Y', stroke: 'K', lw: 14 }, { d: 'M25 -112L-24 -6', stroke: 'W', lw: 6, inner: 1 }], box: [-65, -143, 98, 165] };
}
function handArt() {
  const g = [[0, 0, -0.2, 1.16]], O = { stroke: 'K', lw: 5.5 };
  return { ops: [{ d: circ(0, 0, 85), fill: 'B', stroke: 'K', lw: 10 },
    { d: rrect(-8, -30, 98, 21, 10.5), fill: 'W', ...O, xf: g }, { d: rrect(-78, -30, 26, 66, 5), fill: 'R', ...O, xf: g }, { d: rrect(-56, -32, 80, 72, 18), fill: 'W', ...O, xf: g },
    { d: rrect(6, 26, 46, 16, 8), fill: 'W', ...O, xf: g }, { d: rrect(6, 11, 49, 16, 8), fill: 'W', ...O, xf: g }, { d: rrect(6, -4, 51, 16, 8), fill: 'W', ...O, xf: g },
    { d: 'M-24 0a22 9.5 0 1 0 44 0a22 9.5 0 1 0 -44 0Z', fill: 'W', ...O, xf: [[0, 0, -0.2, 1.16], [10, 10, 0.55, 1]] },
    { d: 'M-78 -8H-52M-78 14H-52', stroke: 'W', lw: 3.5, xf: g, inner: 1 }], box: [-92, -92, 92, 92] };
}
function cherryArt() {
  return { ops: [{ d: 'M-30 4C-34 -30 -10 -52 8 -62M28 18C24 -20 22 -46 8 -62', stroke: 'K', lw: 8 }, { d: 'M8 -62C26 -92 62 -88 74 -70C56 -50 28 -50 8 -62Z', fill: 'Y', stroke: 'K', lw: 8 }, { d: 'M14 -63C36 -70 54 -72 68 -70', stroke: 'K', lw: 4, inner: 1 },
    { d: circ(-34, 38, 36), fill: 'R', stroke: 'K', lw: 9 }, { d: circ(30, 52, 36), fill: 'R', stroke: 'K', lw: 9 }, { d: 'M-52 26Q-47 12 -33 10M12 40Q17 26 31 24', stroke: 'W', lw: 7, inner: 1 }], box: [-78, -100, 82, 96] };
}
const ART = { eye: eyeArt, bolt: boltArt, hand: handArt, cherry: cherryArt };

export function mount(root, options = {}) {
  let o = { shine: 60, edge: 7, peel: 46, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const title = root.querySelector('.mt-peel-off__title'), say = root.querySelector('.mt-peel-off__say'), keys = [...root.querySelectorAll('.mt-peel-off__stk')];
  let canvas = root.querySelector('.mt-peel-off__glass'), gl = null, W = 0, H = 0, dpr = 1, S = 1, tall = false, dead = false, begun = false, raf = 0, last = 0, lastDt = 0.016, T0 = 0, hold = null, ptr = null, doorT = null, fbo = null, progs = {};
  const col = { door: [143, 196, 174], red: [226, 59, 32], yellow: [246, 222, 58] }, pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), mctx = document.createElement('canvas').getContext('2d');
  const lerpV = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], rot = (v, c, s) => [c * v[0] - s * v[1], s * v[0] + c * v[1]], norm = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
  const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);

  // ---- colours the page decides
  function dye() {
    const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'; root.appendChild(probe);
    for (const [k, v, plain] of [['door', '--ground', '#8FC4AE'], ['red', '--tomato', '#E23B20'], ['yellow', '--lemon', '#F6DE3A']]) { probe.style.color = '#000'; probe.style.color = `var(${v})`; x.fillStyle = plain; x.fillStyle = getComputedStyle(probe).color; x.clearRect(0, 0, 1, 1); x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data; col[k] = [d[0], d[1], d[2]]; }
    probe.remove();
  }
  const css = (c) => `rgb(${c[0]} ${c[1]} ${c[2]})`, lin1 = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };

  // ---- the stickers
  const defs = { bolt: { s0: 0, A: [0.7, -0.7], rot: -0.157 }, eye: { s0: 0, A: [0.7, -0.7], rot: 0.02 }, hand: { s0: 0, A: [-0.7, -0.7], rot: 0 }, cherry: { s0: 0, A: [0.7, 0.7], rot: 0.1 }, word: { s0: 1, A: norm([0.78, -0.62]), rot: -0.04 } };
  const LAY = { wide: { bolt: [-245, -5], eye: [92, -92], hand: [290, -70], cherry: [285, 125], word: [-60, 75], vent: [-95, -158], lock: [172, 66] }, tall: { bolt: [-180, -10], eye: [-70, -225], hand: [150, -190], cherry: [190, 232], word: [-10, 100], vent: [-150, 238], lock: [228, 48] } };
  const SC = { eye: 0.9, hand: 0.88, cherry: 0.9 };
  const order = ['bolt', 'eye', 'hand', 'cherry', 'word'].map((k) => ({ k, ph: 'rest', dx: 0, dy: 0, rot: defs[k].rot, A0: defs[k].A, s0: 0, peelOn: k === 'word', moved: false, tex: null, delay: ['bolt', 'eye', 'hand', 'cherry', 'word'].indexOf(k) * 150, wv: null, scale: SC[k] || 1 }));
  const byK = (k) => order.find((s) => s.k === k);

  function wordArt() {
    const raw = ((title?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 24)) || 'Peel me', t = raw.toUpperCase(); mctx.font = `400 100px ${FACE}, sans-serif`; const ws = t.split(' '); let lines = [t];
    if (t.length > 9 && ws.length > 1) { let best = 1e9, bi = 1; for (let i = 1; i < ws.length; i++) { const m = Math.max(mctx.measureText(ws.slice(0, i).join(' ')).width, mctx.measureText(ws.slice(i).join(' ')).width); if (m < best) { best = m; bi = i; } } lines = [ws.slice(0, bi).join(' '), ws.slice(bi).join(' ')]; }
    const mw = Math.max(...lines.map((l) => mctx.measureText(l).width)) / 100 || 1, fs = Math.min(lines.length > 1 ? 74 : 100, 292 / mw), w = Math.max(mw * fs + 74, 180), h = lines.length * fs * 0.92 + 52, ops = [{ d: rrect(-w / 2, -h / 2, w, h, Math.min(36, h / 2.3)), fill: 'R', stroke: 'K', lw: 10 }, { d: rrect(-w / 2 + 12, -h / 2 + 12, w - 24, h - 24, Math.min(26, h / 3)), stroke: 'W', lw: 3, inner: 1 }];
    lines.forEach((l, i) => ops.push({ t: l, fs, x: 0, y: (i - (lines.length - 1) / 2) * fs * 0.92 + fs * 0.35 }));
    return { ops, box: [-w / 2 - 7, -h / 2 - 7, w / 2 + 7, h / 2 + 7] };
  }
  function drawOps(ctx, ops, mode) {
    const C = { K: INK, W: CW, R: css(col.red), Y: css(col.yellow), B: BLUE };
    for (const op of ops) {
      if (mode === 'sil' && (op.inner || op.t)) continue;
      ctx.save(); for (const [tx, ty, r, k] of op.xf || []) { ctx.translate(tx, ty); ctx.rotate(r); if (k) ctx.scale(k, k); }
      if (op.clip && mode === 'print') ctx.clip(new Path2D(op.clip));
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      if (op.t) { ctx.font = `400 ${op.fs}px ${FACE}, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineWidth = op.fs * 0.15; ctx.strokeStyle = INK; ctx.strokeText(op.t, op.x + op.fs * 0.045, op.y + op.fs * 0.06); ctx.fillStyle = INK; ctx.fillText(op.t, op.x + op.fs * 0.045, op.y + op.fs * 0.06); ctx.fillStyle = CW; ctx.fillText(op.t, op.x, op.y); }
      else { const p = new Path2D(op.d); if (op.fill) { ctx.fillStyle = mode === 'sil' ? '#fff' : C[op.fill]; ctx.fill(p); } if (op.stroke) { ctx.lineWidth = op.lw; ctx.strokeStyle = mode === 'sil' ? '#fff' : C[op.stroke]; ctx.stroke(p); } }
      ctx.restore();
    }
  }
  function* edt(f, w, h) { // squared distances, in place; yields now and then so that no slice is long
    const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), d = new Float64Array(n); let t0 = performance.now();
    const line = (at, by, m) => { for (let i = 0; i < m; i++) d[i] = f[at + i * by]; let k = 0; v[0] = 0; z[0] = -1e30; z[1] = 1e30; for (let q = 1; q < m; q++) { let s = ((d[q] + q * q) - (d[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); while (s <= z[k]) { k--; s = ((d[q] + q * q) - (d[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); } k++; v[k] = q; z[k] = s; z[k + 1] = 1e30; } k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; f[at + q * by] = (q - v[k]) ** 2 + d[v[k]]; } };
    for (let x = 0; x < w; x++) { line(x, w, h); if (performance.now() - t0 > 5) { yield; t0 = performance.now(); } }
    for (let y = 0; y < h; y++) { line(y * w, 1, w); if (performance.now() - t0 > 5) { yield; t0 = performance.now(); } }
  }
  function* buildSdf(st) { // the outline as a signed distance (px of design), from the antialiased silhouette
    const { w, h } = st.tex, a = st.sil.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, outer = new Float32Array(w * h), inner = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) { const c = a[i * 4 + 3] / 255; if (c >= 0.999) { outer[i] = 0; inner[i] = 1e20; } else if (c <= 0.001) { outer[i] = 1e20; inner[i] = 0; } else { const d = 0.5 - c; outer[i] = d > 0 ? d * d : 0; inner[i] = d < 0 ? d * d : 0; } }
    yield* edt(outer, w, h); yield* edt(inner, w, h); const k = st.tex.k, out = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) out[i] = Math.round(clamp(0.5 + (Math.sqrt(outer[i]) - Math.sqrt(inner[i])) / k / (2 * RANGE), 0, 1) * 255);
    st.sdf = out; st.sil = null;
  }
  function makeCanvases(st) { // size, silhouette and print, at the resolution the screen needs
    const art = st.k === 'word' ? wordArt() : ART[st.k](), [x0, y0, x1, y1] = art.box, sc = st.scale, hw = ((x1 - x0) / 2) * sc, hh = ((y1 - y0) / 2) * sc, cx = ((x0 + x1) / 2) * sc, cy = ((y0 + y1) / 2) * sc, k = clamp(S * dpr, 0.3, 2);
    st.art = art; st.hw = hw; st.hh = hh; const w = Math.ceil((hw + PAD) * 2 * k), h = Math.ceil((hh + PAD) * 2 * k); st.tex = { w, h, k, built: S };
    const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.setTransform(k * sc, 0, 0, k * sc, w / 2 - cx * k, h / 2 - cy * k); return [c, x]; };
    const [sil, sx] = mk(); drawOps(sx, art.ops, 'sil'); st.sil = sil; st.print = mk(); st.print[1].setTransform(1, 0, 0, 1, 0, 0); st.print[1].fillStyle = CUT; st.print[1].fillRect(0, 0, w, h); st.print[1].setTransform(k * sc, 0, 0, k * sc, w / 2 - cx * k, h / 2 - cy * k); drawOps(st.print[1], art.ops, 'print');
    st.qm = (hw * Math.abs(st.A0[0]) + hh * Math.abs(st.A0[1])); st.s0 = st.peelOn ? (num(o.peel, 46) / 100) * 2 * st.qm : 0;
  }
  function upload(st, which) {
    if (!gl) return; const g = gl;
    if (which !== 'sdf') { st.tCol = st.tCol || g.createTexture(); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, st.tCol); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, false); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, st.print[0]); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); }
    if (which !== 'print' && st.sdf) { st.tSdf = st.tSdf || g.createTexture(); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, st.tSdf); g.pixelStorei(g.UNPACK_ALIGNMENT, 1); g.texImage2D(g.TEXTURE_2D, 0, g.R8, st.tex.w, st.tex.h, 0, g.RED, g.UNSIGNED_BYTE, st.sdf); for (const [p, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, p, v); g.pixelStorei(g.UNPACK_ALIGNMENT, 4); }
  }
  // slices of at most a few ms, painted beside the page
  const run = (gen) => new Promise((res) => { const step = () => { if (dead) return res(); const t = performance.now(); let r; do { r = gen.next(); } while (!r.done && performance.now() - t < 5); if (r.done) res(); else requestAnimationFrame(step); }; step(); });
  async function buildAll(only) {
    for (const st of order) { if (only && st !== only) continue; const id = (st.gen = (st.gen || 0) + 1); if (dead) return; makeCanvases(st); await run(buildSdf(st)); if (dead || id !== st.gen) continue; upload(st); st.ready = true; if (!T0) T0 = performance.now(); if (begun) { draw(performance.now()); wake(); } }
  }
  function reprint() { for (const st of order) if (st.ready) { const { w, h, k } = st.tex, sc = st.scale, [x0, y0, x1, y1] = st.art.box, cx = ((x0 + x1) / 2) * sc, cy = ((y0 + y1) / 2) * sc, x = st.print[1]; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = CUT; x.fillRect(0, 0, w, h); x.setTransform(k * sc, 0, 0, k * sc, w / 2 - cx * k, h / 2 - cy * k); drawOps(x, st.art.ops, 'print'); upload(st, 'print'); } }

  // ---- WebGL
  function compile(name, vs, fs) {
    const p = gl.createProgram(); for (const [t, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(name + ': ' + gl.getShaderInfoLog(s)); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(name + ': ' + gl.getProgramInfoLog(p) + [...p.__s || []].join('')); const cache = {}; progs[name] = { p, u: (n) => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(p, n))) };
  }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: false }); if (!gl) return false;
    compile('door', FULL, DOOR); compile('blit', FULL, BLIT); compile('shadow', FULL, STICK.replace('#version 300 es', '#version 300 es\n#define SHADOW')); compile('body', FULL, STICK); gl.bindVertexArray(gl.createVertexArray()); return true;
  }
  function lay() {
    const q = getComputedStyle(root); W = Math.round(parseFloat(q.width) || 0); H = Math.round(parseFloat(q.height) || 0); if (W < 20 || H < 20 || !gl) return false; dpr = Math.min(2, window.devicePixelRatio || 1);
    const sw = Math.min(W / 800, H / 445), st = Math.min(W / 560, H / 640); tall = st > sw * 1.001; const nS = Math.max(0.1, tall ? st : sw), L = LAY[tall ? 'tall' : 'wide'];
    for (const s of order) if (!s.moved) { s.dx = L[s.k][0]; s.dy = L[s.k][1]; }
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const resized = Math.abs(nS - S) > 1e-3 || !doorT; S = nS; if (resized || !doorT) door(); return true;
  }
  function door() {
    const L = LAY[tall ? 'tall' : 'wide'], g = gl, cw = canvas.width, ch = canvas.height;
    if (!doorT || doorT.w !== cw || doorT.h !== ch) { if (doorT) g.deleteTexture(doorT.t); if (fbo) g.deleteFramebuffer(fbo); const t = g.createTexture(); g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, t); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, cw, ch, 0, g.RGBA, g.UNSIGNED_BYTE, null); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.NEAREST); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MAG_FILTER, g.NEAREST); fbo = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fbo); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0); doorT = { t, w: cw, h: ch }; }
    g.bindFramebuffer(g.FRAMEBUFFER, fbo); g.viewport(0, 0, cw, ch); g.disable(g.BLEND); g.disable(g.SCISSOR_TEST); const { p, u } = progs.door; g.useProgram(p);
    g.uniform4f(u('uSize'), W, H, dpr, S); g.uniform3f(u('uDoor'), lin1(col.door[0]), lin1(col.door[1]), lin1(col.door[2])); g.uniform4f(u('uVent'), L.vent[0], L.vent[1], 3, 4); g.uniform4f(u('uLock'), L.lock[0], L.lock[1], clamp(num(o.shine, 60) / 100, 0, 1), 0); g.drawArrays(g.TRIANGLES, 0, 3); g.bindFramebuffer(g.FRAMEBUFFER, null);
  }

  // ---- how a sticker lies: the peel line, the roll, the lift
  const Rof = (s) => S * 34 + 0.09 * s, xe = (s) => { const R = Rof(s); return s <= R * RTH ? R * Math.sin(s / R) : R * Math.sin(RTH) + Math.cos(RTH) * (s - R * RTH); };
  const solveS = (M, hi) => { let a = 0, b = hi; for (let i = 0; i < 28; i++) { const m = (a + b) / 2; if (m - xe(m) < M) a = m; else b = m; } return (a + b) / 2; };
  const qm = (st, A) => (st.hw * Math.abs(A[0]) + st.hh * Math.abs(A[1])) * S;
  const centre = () => [W / 2, H / 2], home = (st) => { const c = centre(); return [c[0] + S * st.dx, c[1] + S * st.dy]; };
  function peelView(st, A, gs, s, base) {
    const R = Rof(s), th = Math.min(RTH, s / R); return { ...(base || {}), T: home(st), al: st.rot, A, q0: gs[0] * A[0] + gs[1] * A[1] - s, R, th, grow: 1, lift: 0, peeled: s > 0.5 };
  }
  function restView(st) {
    const v = { T: home(st), al: st.rot, A: st.A0, q0: 1e5, R: S * 30, th: 0, grow: 1, lift: 0, peeled: false };
    if (st.s0 > 0.5) { const s = st.s0 * S, A = st.A0; return peelView(st, A, [A[0] * qm(st, A), A[1] * qm(st, A)], s); } return v;
  }
  const curlX = (v, q) => (q <= v.R * v.th ? v.R * Math.sin(q / v.R) : v.R * Math.sin(v.th) + Math.cos(v.th) * (q - v.R * v.th));
  function pin(v, gs, tgt) { // the grabbed point lies on the pointer
    const B = [-v.A[1], v.A[0]], qg = Math.max(0, gs[0] * v.A[0] + gs[1] * v.A[1] - v.q0), yg = gs[0] * B[0] + gs[1] * B[1], sx = (v.q0 + curlX(v, qg)) * v.A[0] + yg * B[0], sy = (v.q0 + curlX(v, qg)) * v.A[1] + yg * B[1], r = rot([sx, sy], Math.cos(v.al), Math.sin(v.al)); return [tgt[0] - r[0], tgt[1] - r[1]];
  }
  function heldTarget(st) {
    const H_ = hold, A = rot([Math.cos(H_.aA), Math.sin(H_.aA)], Math.cos(-H_.al), Math.sin(-H_.al)), q = qm(st, A), th = 0.14 + 0.62 * H_.droop, v = { al: H_.al, A, q0: -q, R: (0.8 * 2 * q) / th, th, grow: 1 + 0.012 * H_.droop, lift: S * (24 + 10 * H_.droop), peeled: true };
    v.T = pin(v, H_.gs, H_.tgt); return v;
  }
  const mixV = (a, b, t) => { const an = Math.atan2(a.A[1], a.A[0]), bn = Math.atan2(b.A[1], b.A[0]); let d = bn - an; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI; const A = [Math.cos(an + d * t), Math.sin(an + d * t)]; return { ...b, A, q0: lerp(a.q0, b.q0, t), R: lerp(a.R, b.R, t), th: lerp(a.th, b.th, t), lift: lerp(a.lift, b.lift, t), grow: lerp(a.grow, b.grow, t), al: lerp(a.al, b.al, t), peeled: true }; };
  function pullView(st) { const H_ = hold, A = rot(H_.aS, Math.cos(-st.rot), Math.sin(-st.rot)); return peelView(st, A, H_.gs, H_.s); }
  function viewOf(st, now) {
    let v;
    switch (st.ph) {
      case 'pull': v = pullView(st); break;
      case 'sd': { const e = clamp((now - st.sd.t0) / st.sd.dur, 0, 1), r = st.sd.fn(e); v = peelView(st, r.A, st.sd.gs, r.s); if (e >= 1) { st.ph = 'rest'; st.sd = null; if (st.sd_wave) { st.wv = { t0: now, dur: 350 }; st.sd_wave = false; } v = restView(st); } break; }
      case 'snap': { const e = clamp((now - st.sn.t0) / st.sn.dur, 0, 1), h = heldTarget(st); v = mixV(st.sn.from, h, sm(e)); v.T = pin(v, hold.gs, hold.tgt); if (e >= 1) st.ph = 'held'; break; }
      case 'held': v = heldTarget(st); break;
      case 'land': { const e = clamp((now - st.ln.t0) / st.ln.dur, 0, 1), f = st.ln.from; v = { ...f, th: f.th * (1 - sm(clamp(e * 1.5, 0, 1))), lift: f.lift * (1 - outc(e)), grow: 1 + (f.grow - 1) * (1 - e), al: lerp(f.al, st.ln.al, sm(e)), T: lerpV(f.T, st.ln.T, sm(e)) }; if (e >= 1) { st.dx = (st.ln.T[0] - W / 2) / S; st.dy = (st.ln.T[1] - H / 2) / S; st.rot = st.ln.al; st.s0 = 0; st.peelOn = false; st.moved = true; st.ph = 'rest'; st.ln = null; st.wv = { t0: now, dur: 350 }; if (hold?.st === st) { hold = null; root.classList.remove('is-held'); } v = restView(st); syncKeys(); } break; }
      default: v = restView(st);
    }
    const te = (now - T0 - st.delay) / 340; if (te < 1) { const k = (1 - clamp(te, 0, 1)) ** 2; v.grow = (v.grow || 1) * (1 + 0.07 * k); v.lift = (v.lift || 0) + S * 26 * k; v.hide = te < 0; }
    return v;
  }
  const busy = (st, now) => st.ph !== 'rest' || (T0 && now - T0 - st.delay < 340) || (st.wv && now - st.wv.t0 < st.wv.dur);

  // ---- drawing
  function draw(now) {
    if (!gl || !doorT) return; const g = gl, cw = canvas.width, ch = canvas.height; g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, cw, ch); g.disable(g.SCISSOR_TEST); g.disable(g.BLEND);
    g.activeTexture(g.TEXTURE2); g.bindTexture(g.TEXTURE_2D, doorT.t); g.useProgram(progs.blit.p); g.uniform1i(progs.blit.u('uTex'), 2); g.drawArrays(g.TRIANGLES, 0, 3); g.enable(g.SCISSOR_TEST); g.enable(g.BLEND);
    const edge = clamp(num(o.edge, 7), 0, 14) * S, shine = clamp(num(o.shine, 60), 0, 100) / 100;
    for (const st of order) {
      if (!st.ready) continue; const v = viewOf(st, now); if (v.hide) continue; const hd = Math.hypot(st.hw, st.hh) * S * v.grow, reach = hd + 3 * v.R * (v.peeled ? 1 : 0) + 130 + v.lift * 2, wvOn = st.wv && now - st.wv.t0 < st.wv.dur;
      if (!wvOn) st.wv = null; const wt = wvOn ? (now - st.wv.t0) / st.wv.dur : -1;
      const sx = Math.floor(clamp(v.T[0] - reach, 0, W) * dpr), sy = Math.floor(clamp(H - (v.T[1] + reach), 0, H) * dpr), sw = Math.ceil((clamp(v.T[0] + reach, 0, W) - clamp(v.T[0] - reach, 0, W)) * dpr), sh = Math.ceil((clamp(v.T[1] + reach, 0, H) - clamp(v.T[1] - reach, 0, H)) * dpr); if (sw <= 0 || sh <= 0) continue; g.scissor(sx, sy, sw, sh);
      const hmax = S * 1.6 + v.lift + (v.peeled && v.th > 0 ? v.R * (1 - Math.cos(Math.min(v.th, PI))) + Math.max(0, 2 * qm(st, v.A) - v.R * v.th) * Math.max(0, Math.sin(v.th)) : 0), tmax = Math.min(hmax / 1.1 + 6, 150);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, st.tCol); g.activeTexture(g.TEXTURE1); g.bindTexture(g.TEXTURE_2D, st.tSdf);
      for (const pass of ['shadow', 'body']) {
        const { p, u } = progs[pass]; g.useProgram(p); g.uniform1i(u('uCol'), 0); g.uniform1i(u('uSdf'), 1); g.uniform4f(u('uSize'), W, H, dpr, S); g.uniform4f(u('uPose'), v.T[0], v.T[1], Math.cos(v.al), Math.sin(v.al));
        g.uniform4f(u('uMap'), v.A[0], v.A[1], v.q0, v.R); g.uniform4f(u('uMap2'), v.th, v.grow, v.lift, edge); g.uniform4f(u('uTex'), (st.hw + PAD) * S, (st.hh + PAD) * S, RANGE * S, shine); g.uniform4f(u('uWave'), wt, 0.9, hd, S * 1.6);
        g.uniform4f(u('uShad'), 0.55 * (pass === 'shadow' ? 1 : 0) + 0.55 * (pass === 'body' ? 1 : 0), tmax, v.peeled ? 1 : 0, 0);
        if (pass === 'shadow') g.blendFunc(g.DST_COLOR, g.ONE_MINUS_SRC_ALPHA); else g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
        g.drawArrays(g.TRIANGLES, 0, 3);
      }
    }
    g.disable(g.SCISSOR_TEST);
  }
  function syncKeys() {
    for (const b of keys) { const st = byK(b.dataset.k); if (!st?.ready || st.ph === 'pull' || st.ph === 'held') continue; const T = home(st), c = Math.cos(st.rot), s = Math.sin(st.rot), w = st.hw * 2 * S, h = st.hh * 2 * S, x = T[0] - (c * w / 2 - s * h / 2), y = T[1] - (s * w / 2 + c * h / 2); b.style.width = `${w}px`; b.style.height = `${h}px`; b.style.transform = `translate(${x}px, ${y}px) rotate(${st.rot}rad)`; }
  }
  function frame(now) {
    raf = 0; if (dead || !begun) return; const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now; lastDt = dt; let go = false;
    if (hold) { const H_ = hold; H_.v[0] *= Math.exp(-dt * 7); H_.v[1] *= Math.exp(-dt * 7); const sp = Math.hypot(H_.v[0], H_.v[1]) / S;
      if (!calm()) { H_.droop += (clamp(sp / 1800, 0, 1) - H_.droop) * (1 - Math.exp(-dt * 10)); const want = sp > 120 ? Math.atan2(-H_.v[1], -H_.v[0]) : Math.PI / 2, k = sp > 120 ? Math.min(1, (sp - 120) / 400) : 0, wx = Math.cos(want) * k + Math.cos(Math.PI / 2) * (1 - k), wy = Math.sin(want) * k + Math.sin(Math.PI / 2) * (1 - k); let d = Math.atan2(wy, wx) - H_.aA; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI; H_.aA += d * (1 - Math.exp(-dt * 8));
        const ax = (H_.v[0] - H_.pv[0]) / dt, ay = (H_.v[1] - H_.pv[1]) / dt, r = norm([H_.cen[0] - H_.tgt[0], H_.cen[1] - H_.tgt[1]]); H_.pv = [H_.v[0], H_.v[1]]; const F = 0.0028 * (r[0] * -ay - r[1] * -ax); H_.om += (-190 * (H_.al - H_.al0) - 9 * H_.om + clamp(F, -160, 160)) * dt; H_.al = clamp(H_.al + H_.om * dt, H_.al0 - 0.7, H_.al0 + 0.7); }
      else { H_.droop = 0; H_.aA = PI / 2; H_.al = H_.al0; H_.om = 0; }
      const c = home(H_.st); H_.cen = c; go = true; }
    for (const st of order) if (busy(st, now)) go = true;
    draw(now); if (go) wake(); else syncKeys();
  }
  let seen = true; const watch = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) wake(); else if (raf) { cancelAnimationFrame(raf); raf = 0; } }); watch.observe(root);
  const wake = () => { if (!raf && begun && !dead && seen) { if (performance.now() - last > 60) last = performance.now() - 16; raf = requestAnimationFrame(frame); } };

  // ---- hands
  const local = (e) => { const r = root.getBoundingClientRect(); return [((e.clientX - r.left) / (r.width || 1)) * W, ((e.clientY - r.top) / (r.height || 1)) * H]; };
  const sdD = (st, x, y) => { const { w, h, k } = st.tex, u = (x + st.hw + PAD) * k, v = (y + st.hh + PAD) * k; if (u < 0 || v < 0 || u >= w - 1 || v >= h - 1) return 99; const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, d = st.sdf, a = lerp(d[j * w + i], d[j * w + i + 1], fu), b = lerp(d[(j + 1) * w + i], d[(j + 1) * w + i + 1], fu); return (lerp(a, b, fv) / 255 - 0.5) * 2 * RANGE; };
  function pick(p) { const ed = clamp(num(o.edge, 7), 0, 14); for (let i = order.length - 1; i >= 0; i--) { const st = order[i]; if (!st.ready || st.ph !== 'rest') continue; const T = home(st), d = rot([p[0] - T[0], p[1] - T[1]], Math.cos(-st.rot), Math.sin(-st.rot)); if (sdD(st, d[0] / S, d[1] / S) < ed + 2) return st; } return null; }
  function edgePoint(st, x, y) { const ed = clamp(num(o.edge, 7), 0, 14); let nx = 0, ny = 1; for (let i = 0; i < 6; i++) { const d = sdD(st, x, y) - ed, gx = sdD(st, x + 1, y) - sdD(st, x - 1, y), gy = sdD(st, x, y + 1) - sdD(st, x, y - 1), l = Math.hypot(gx, gy) || 1; nx = gx / l; ny = gy / l; x -= d * nx; y -= d * ny; } return [x, y, nx, ny]; }
  function raise(st) { order.splice(order.indexOf(st), 1); order.push(st); }
  function newHold(st, gs, tgt, extra) { return { st, gs, tgt, v: [0, 0], pv: [0, 0], droop: 0, aA: PI / 2, al: st.rot, al0: st.rot, om: 0, cen: home(st), ...extra }; }
  function startPull(p, now) {
    const st = ptr.st, T = home(st), c = Math.cos(st.rot), s = Math.sin(st.rot); let gs, off = [0, 0], no = [0, 0], pe = false;
    if (st.s0 > 0.5) { const A = st.A0, q = qm(st, A); gs = [A[0] * q, A[1] * q]; const v = restView(st), r = rot([v.q0 * A[0] + curlX(v, q - v.q0) * A[0], v.q0 * A[1] + curlX(v, q - v.q0) * A[1]], c, s); off = [T[0] + r[0] - ptr.p0[0], T[1] + r[1] - ptr.p0[1]]; pe = true; }
    else { const d = rot([ptr.p0[0] - T[0], ptr.p0[1] - T[1]], c, -s), e = edgePoint(st, d[0] / S, d[1] / S); gs = [e[0] * S, e[1] * S]; const g0 = rot(gs, c, s); off = [T[0] + g0[0] - ptr.p0[0], T[1] + g0[1] - ptr.p0[1]]; no = rot([e[2], e[3]], c, s); }
    const g0 = rot(gs, c, s); hold = newHold(st, gs, [0, 0], { g0: [T[0] + g0[0], T[1] + g0[1]], off, no, rest: pe, s: 0, aS: [Math.cos(st.rot + PI / 2), Math.sin(st.rot + PI / 2)] }); st.ph = 'pull'; root.classList.add('is-held');
  }
  function pullTo(p, now) {
    const H_ = hold, st = H_.st; H_.tgt = [p[0] + H_.off[0], p[1] + H_.off[1]]; let mx = H_.tgt[0] - H_.g0[0], my = H_.tgt[1] - H_.g0[1];
    if (!H_.rest) { const d = mx * H_.no[0] + my * H_.no[1]; if (d > 0) { mx -= d * H_.no[0]; my -= d * H_.no[1]; } }
    const M = Math.hypot(mx, my), full = 2 * qm(st, st.A0) * 1.1; if (M > 1.2) H_.aS = [-mx / M, -my / M]; H_.s = M < 1.2 ? 0 : solveS(M, full * 1.6);
    const A = rot(H_.aS, Math.cos(-st.rot), Math.sin(-st.rot)), sFull = H_.gs[0] * A[0] + H_.gs[1] * A[1] + qm(st, A), speed = Math.hypot(H_.v[0], H_.v[1]);
    if (!calm() && ((speed > 950 * Math.max(S, 0.5) && H_.s > 14 * S) || H_.s >= sFull - 1)) detach(now);
  }
  function detach(now) {
    const st = hold.st; const from = pullView(st); st.ph = 'snap'; st.sn = { t0: now, dur: calm() ? 1 : 130, from }; hold.aA = Math.atan2(hold.aS[1], hold.aS[0]); raise(st); announce(`${label(st)} off the door.`);
  }
  function release(now) {
    if (!hold) return; const st = hold.st;
    if (st.ph === 'pull') { const H_ = hold, A = rot(H_.aS, Math.cos(-st.rot), Math.sin(-st.rot)), A0 = st.A0, to = st.s0 * S, s0 = H_.s, gs = H_.gs; st.ph = 'sd'; st.sd_wave = true; st.sd = { t0: now, dur: calm() ? 1 : 240, gs, fn: (e) => { const k = outc(e), an = Math.atan2(A[1], A[0]); let d = Math.atan2(A0[1], A0[0]) - an; while (d > PI) d -= 2 * PI; while (d < -PI) d += 2 * PI; const a = an + d * k; return { A: [Math.cos(a), Math.sin(a)], s: lerp(s0, to, k) }; } }; hold = null; root.classList.remove('is-held'); return; }
    if (st.ph === 'snap' || st.ph === 'held') { const from = st.ph === 'snap' ? viewOf(st, now) : heldTarget(st), c = Math.cos(from.al), T1 = [clamp(from.T[0], W * 0.08, W * 0.92), clamp(from.T[1], H * 0.1, H * 0.9)], al = hold.al0 + (calm() ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.012 + Math.random() * 0.03)); void c; st.ph = 'land'; st.ln = { t0: now, dur: calm() ? 1 : 260, from, T: T1, al }; announce('Stuck down.'); }
  }
  function click(p, now) { // a press without a pull: one corner lifts and falls back
    const st = ptr.st, T = home(st), c = Math.cos(st.rot), s = Math.sin(st.rot); if (calm()) return; const d = rot([p[0] - T[0], p[1] - T[1]], c, -s), e = edgePoint(st, d[0] / S, d[1] / S), gs = [e[0] * S, e[1] * S], A = rot(norm([e[0], e[1]]), 1, 0), s0 = st.s0 * S, peak = 80 * S;
    const Af = st.s0 > 0.5 ? st.A0 : A, g2 = st.s0 > 0.5 ? [st.A0[0] * qm(st, st.A0), st.A0[1] * qm(st, st.A0)] : gs; st.ph = 'sd'; st.sd_wave = true; st.sd = { t0: now, dur: 520, gs: g2, fn: (t) => { const f = t < 0.3 ? sm(t / 0.3) : Math.max(0, 1 - sm((t - 0.3) / 0.7)) + Math.sin((t - 0.3) * 18) * 0.035 * (1 - t); return { A: Af, s: s0 + peak * Math.max(0, f) }; } }; wake();
  }
  const label = (st) => st.k === 'word' ? 'Word sticker' : st.k === 'hand' ? 'Pointing hand sticker' : st.k === 'cherry' ? 'Cherries sticker' : st.k === 'bolt' ? 'Lightning sticker' : 'Eye sticker';
  const announce = (t) => { if (say) say.textContent = t; };

  on(root, 'pointerdown', (e) => {
    if (!begun || !gl || (e.button && e.button !== 0) || e.target.closest?.('a,input,select,textarea')) return; if (hold?.kb) release(performance.now());
    const p = local(e), st = pick(p); if (!st) return; ptr = { id: e.pointerId, st, p0: p, t0: performance.now(), moved: false, last: p, lt: performance.now() }; try { root.setPointerCapture(e.pointerId); } catch {} wake();
  });
  on(root, 'pointermove', (e) => {
    if (!ptr || e.pointerId !== ptr.id) return; const p = local(e), now = performance.now(), st = ptr.st;
    if (!ptr.moved) { if (Math.hypot(p[0] - ptr.p0[0], p[1] - ptr.p0[1]) < 6) return; ptr.moved = true; raise(st); startPull(p, now); }
    const dt = Math.max(0.004, (now - ptr.lt) / 1000); hold.v = [lerp(hold.v[0], (p[0] - ptr.last[0]) / dt, 0.45), lerp(hold.v[1], (p[1] - ptr.last[1]) / dt, 0.45)]; ptr.last = p; ptr.lt = now;
    if (st.ph === 'pull') pullTo(p, now); else { hold.tgt = [p[0] + hold.off[0], p[1] + hold.off[1]]; }
    wake();
  });
  const up = (e) => { if (!ptr || e.pointerId !== ptr.id) return; const now = performance.now(), p = ptr; ptr = null; try { root.releasePointerCapture(e.pointerId); } catch {} if (!p.moved) { if (now - p.t0 < 700) click(local(e), now); } else release(now); wake(); };
  on(root, 'pointerup', up); on(root, 'pointercancel', up);

  // keys: Enter lifts the focused sticker, arrows move it, Enter sticks it down
  for (const b of keys) on(b, 'keydown', (e) => {
    const st = byK(b.dataset.k); if (!st?.ready) return; const now = performance.now();
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (hold?.kb && hold.st === st) { release(now); wake(); return; } if (hold || st.ph !== 'rest') return; raise(st); const from = restView(st); hold = newHold(st, [0, 0], home(st), { kb: true, off: [0, 0] }); hold.al0 = hold.al = st.rot; hold.aA = PI / 2; st.ph = 'snap'; st.sn = { t0: now, dur: calm() ? 1 : 180, from }; root.classList.add('is-held'); announce(`${label(st)} lifted. Arrow keys move it, Enter sticks it down.`); wake(); }
    else if (hold?.kb && hold.st === st && e.key.startsWith('Arrow')) { e.preventDefault(); const k = e.shiftKey ? 48 : 14, d = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, -k], ArrowDown: [0, k] }[e.key]; hold.tgt = [clamp(hold.tgt[0] + d[0], W * 0.06, W * 0.94), clamp(hold.tgt[1] + d[1], H * 0.08, H * 0.92)]; hold.v = [d[0] * 18, d[1] * 18]; wake(); }
  });
  for (const b of keys) on(b, 'blur', () => { if (hold?.kb && hold.st === byK(b.dataset.k)) { release(performance.now()); wake(); } });

  // ---- life
  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H)) { if (lay()) { if (Math.abs(S - st0) / st0 > 0.18) { st0 = S; buildAll(); } else { for (const s of order) if (s.ready) { s.qm = qm(s, s.A0) / S; } } draw(performance.now()); syncKeys(); } } });
  let st0 = 1;
  dye(); try { if (!setup()) root.classList.add('is-flat'); } catch (err) { gl = null; root.dataset.err = String(err.message).slice(0, 700); root.classList.add('is-flat'); }
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); gl = null; root.classList.add('is-flat'); });
  function begin() { if (!gl) return; if (!lay()) return; begun = true; st0 = S; draw(performance.now()); if (calm()) T0 = 1; buildAll().then(() => { if (calm()) T0 = 1; syncKeys(); draw(performance.now()); }); }
  size.observe(root); const sight = new ResizeObserver(() => { if (!begun && !dead) begin(); }); sight.observe(root); begin();
  const again = () => { if (begun && !dead && gl) { buildAll(byK('word')); } }, heard = title ? new MutationObserver(again) : null; heard?.observe(title, { childList: true, characterData: true, subtree: true });
  if (document.fonts) { document.fonts.load(`400 100px ${FACE}`, 'PEEL ME').then(again, () => {}); on(document.fonts, 'loadingdone', again); }

  return {
    update(next) {
      const was = o; o = { ...o, ...next }; dye(); if (!begun || !gl) return;
      if (was.peel !== o.peel) { const w = byK('word'); w.peelOn = true; w.s0 = (num(o.peel, 46) / 100) * 2 * (w.qm || 1); }
      door(); reprint(); for (const s of order) if (s.ph === 'rest') s.sd = null; draw(performance.now()); syncKeys();
    },
    replay() { if (!begun) return; T0 = performance.now(); wake(); },
    destroy() {
      dead = true; off.abort(); size.disconnect(); sight.disconnect(); watch.disconnect(); heard?.disconnect(); cancelAnimationFrame(raf);
      if (gl) { for (const st of order) { gl.deleteTexture(st.tCol); gl.deleteTexture(st.tSdf); } gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      const fresh = canvas.cloneNode(false); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh); root.classList.remove('is-flat', 'is-held'); gl = null;
    },
  };
}
