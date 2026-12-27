// Chalk dust. Fat chalk words on a slate board, drawn live in WebGL2.
// The words are a "chalk amount" field (a canvas, drawn once and again when the typeface arrives) laid over a baked tooth height field of the slate:
// chalk only sits where its pressure beats the height of the tooth, so light pressure is grainy, the hand's weight is solid and the edges crumble.
// A felt wiper stamps an "erased" field; what it takes off the board is handed to 12 000 grains that fall with drag, drift and pile up as a heap on the beech ledge.
const BOARDS = { 'Green slate': '#1C3630', 'Black slate': '#17191A', 'Blue slate': '#1E2C40' };
const FAM = '"Tilt Warp", sans-serif';
const HAS_LS = 'letterSpacing' in CanvasRenderingContext2D.prototype;
const FACE = '400 100px "Tilt Warp"';
const GRAINS = 15000, GRAIN_TOTAL = 12500, CELL = 4, MAXG = 96;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mixf = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lin = (c) => c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const lumOf = (c) => { const l = lin(c); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
const hashi = (n) => { n = Math.imul(n ^ (n >>> 15), 2246822519); n = Math.imul(n ^ (n >>> 13), 3266489917); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const sdBox = (px, py, hx, hy, r) => { const qx = Math.abs(px) - hx + r, qy = Math.abs(py) - hy + r; return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r; };
const boxOf = (el) => ({ w: el.offsetWidth || parseFloat(getComputedStyle(el).width) || 0, h: el.offsetHeight || parseFloat(getComputedStyle(el).height) || 0 });

// ---------------------------------------------------------------- shaders
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const NOISE = `
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }`;

// Once per size: the slate. R tooth height, G slow unevenness, B pale wipe marks and the old ghost word, A a second fine grain.
const BAKE = `#version 300 es
precision highp float;
uniform vec2 u_res, u_size; uniform sampler2D u_ghost;
uniform vec4 u_arcA, u_arcB; uniform vec3 u_secA, u_secB;
out vec4 o;
${NOISE}
float arcMark(vec2 p, vec4 c, vec3 s) {
  vec2 d = p - c.xy; float r = length(d), ang = atan(d.y, d.x), dist = abs(r - c.z);
  float sect = smoothstep(s.x, s.x + .22, ang) * (1. - smoothstep(s.y - .22, s.y, ang));
  float band = exp(-dist * dist / (c.w * c.w));
  float streak = .40 + .60 * vn(vec2(ang * c.z / 60., dist / 2.8 + s.z * 9.));
  float ragged = .55 + .45 * vn(vec2(ang * c.z / 22., 3. + s.z));
  return band * sect * streak * ragged;
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_res; vec2 p = vec2(uv.x * u_size.x, (1. - uv.y) * u_size.y);
  float t = .5 + (vn(p / .85) - .5) * .8 + (vn(p / 1.9 + 7.) - .5) * .5 + (vn(p / .5 + 3.) - .5) * .45;
  t = smoothstep(.1, .9, clamp(t, 0., 1.));
  t = max(t, step(.982, h21(floor(p * 1.3) + 91.)) * .96);
  float big = clamp(.5 + (fbm(p / 200.) - .5) * .95 + (fbm(p / 43. + 5.) - .5) * .32, 0., 1.);
  float t2 = clamp(.55 * vn(p / 1.3 + 11.) + .45 * vn(p / .6 + 5.), 0., 1.);
  float gh = 0.; vec2 px = 1. / u_res;
  for (int i = 0; i < 9; i++) { vec2 q = vec2(float(i % 3) - 1., float(i / 3) - 1.) * 2.2; gh += texture(u_ghost, uv + q * px).r; }
  gh /= 9.;
  float sm = max(arcMark(p, u_arcA, u_secA) * .85, arcMark(p, u_arcB, u_secB) * .7);
  sm = max(sm, gh * .38);
  o = vec4(t, big, sm, t2);
}`;

// Once per words: pressure of the hand, share of the second chalk, haze source, and the time each pixel is written (letter by letter).
const FIELD = `#version 300 es
precision highp float;
uniform sampler2D u_mask; uniform vec2 u_res, u_size; uniform float u_S, u_seed; uniform vec4 u_gl[${MAXG}]; uniform int u_ng;
out vec4 o;
${NOISE}
vec2 blurM(vec2 uv, float R, int N) {
  float tot = 0., g = 0.;
  for (int i = 0; i < 40; i++) { if (i >= N) break;
    float fi = float(i) + .5, r = R * sqrt(fi / float(N)), a = fi * 2.39996323;
    vec4 s = texture(u_mask, uv + vec2(cos(a), sin(a)) * r / u_size);
    tot += s.r + s.g; g += s.g; }
  return vec2(tot, g) / float(N);
}
void main() {
  vec2 uv = gl_FragCoord.xy / u_res; vec2 p = vec2(uv.x * u_size.x, (1. - uv.y) * u_size.y);
  vec2 bs = blurM(uv, 2.1, 16), bl = blurM(uv, u_S * .075, 24), bh = blurM(uv, clamp(u_S * .05, 6., 22.), 24);
  float edge = smoothstep(.16, .92, bs.x);
  float Y = bs.y / max(bs.x, .02);
  float T = 1., best = 1e9, gi = 0.;
  for (int i = 0; i < ${MAXG}; i++) { if (i >= u_ng) break; vec4 g = u_gl[i];
    float dx = max(max(g.x - p.x, p.x - g.y), 0.), dy = max(max(g.z - p.y, p.y - g.w), 0.);
    float d = dx * dx + dy * dy * .25;
    if (d < best) { best = d; gi = float(i);
      vec2 u = clamp(vec2((p.x - g.x) / (g.y - g.x), (p.y - g.z) / (g.w - g.z)), 0., 1.);
      float local = clamp(.55 * u.x + .45 * u.y + (h21(vec2(float(i), u_seed)) - .5) * .14, 0., 1.);
      T = (float(i) + local * 1.15) / (float(u_ng) + .2); } }
  vec2 q = p / u_S;
  float hand = vn(q * 2.1 + u_seed) * .6 + vn(q * 5.3 + u_seed + 3.) * .4;
  float ang = .55 + (h21(vec2(gi, 7.3)) - .5) * 1.1 + (vn(q * 1.6 + 2.) - .5) * .5;
  vec2 dir = vec2(cos(ang), -sin(ang)), nrm = vec2(sin(ang), cos(ang));
  float along = dot(p, dir), across = dot(p, nrm);
  float warp = (vn(p / (u_S * .35) + 9.) - .5) * u_S * .06;
  float hatch = vn(vec2((along + warp) / (u_S * .45), (across + warp * 1.5) / (u_S * .017) + u_seed * 3.)) * .6 + vn(vec2(along / (u_S * .2), across / (u_S * .008))) * .4;
  float ends = smoothstep(.62, .30, bl.x) * smoothstep(.45, .8, bs.x);
  float P = edge * (.94 + .62 * (hand - .5) + (.5 + .85 * hand) * (hatch - .5) + .34 * ends);
  float B = clamp(max(smoothstep(.02, .6, bs.x) * .85, bh.x * .85), 0., 1.);
  o = vec4(clamp(P / 1.6, 0., 1.), Y, B, T);
}`;

const STAMP = `#version 300 es
precision highp float;
uniform vec2 u_res, u_size; uniform vec4 u_rect;
out vec4 o;
float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main() {
  vec2 uv = gl_FragCoord.xy / u_res; vec2 p = vec2(uv.x * u_size.x, (1. - uv.y) * u_size.y);
  float s = 1. - smoothstep(-9., 9., sdBox(p - u_rect.xy, u_rect.zw, 14.));
  o = vec4(s, s, 0., 1.);
}`;

const POOL = `float pool(vec2 p) { vec2 q = (p - vec2(.10, -.20) * u_size) / (.95 * max(u_size.x, u_size.y) * vec2(1., 1.1)); return .26 + 1.05 * exp(-dot(q, q) * 1.45); }`;

const MAIN = `#version 300 es
precision highp float;
uniform sampler2D u_field, u_slate, u_wipe, u_heap;
uniform vec2 u_res, u_size;
uniform vec3 u_board, u_chalk, u_chalk2;
uniform float u_fresh, u_w, u_wdl, u_fade, u_ledge;
uniform vec4 u_L, u_wp, u_wq, u_stA, u_stB, u_hp, u_stR;
out vec4 o;
${NOISE}
${POOL}
float sdBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, -s * p.x + c * p.y); }
float hgt(vec2 u) { vec4 s = texture(u_slate, u); return s.r * .55 + s.a * .30; }
vec2 heapAt(float x) {
  float fx = x / u_hp.y - .5, i0 = floor(fx), f = fx - i0; int n = int(u_hp.x);
  vec4 a = texelFetch(u_heap, ivec2(clamp(int(i0), 0, n - 1), 0), 0), b = texelFetch(u_heap, ivec2(clamp(int(i0) + 1, 0, n - 1), 0), 0);
  float ha = (a.r * 255. * 256. + a.g * 255.) / 65535. * u_hp.z, hb = (b.r * 255. * 256. + b.g * 255.) / 65535. * u_hp.z;
  return vec2(mix(ha, hb, f), mix(a.b, b.b, f));
}
vec3 beech(vec2 p, float yy, vec3 base) {
  float g = vn(vec2(p.x / 80., yy / 1.2)) * .5 + vn(vec2(p.x / 300. + 5., yy / 7.)) * .5;
  vec2 cell = floor(vec2(p.x / 8., yy / 1.9));
  float fl = step(.988, h21(cell + 3.)) * (.35 + .35 * h21(cell + 8.));
  return base * (.90 + .20 * g) * (1. - .22 * fl);
}
vec4 stubAt(vec2 p, vec4 s, float ang, vec3 base, float brk, float pl2, out float shadow) {
  vec2 q = rot(p - s.xy, ang); float hl = s.z * .5, r = s.w * .5;
  float d = sdBox(q, vec2(hl, r), r * .25);
  if (brk > .5) { float cut = -hl + 1.5 + q.y * .55 + (vn(vec2(q.y * .8, 3.)) - .5) * 2.6; d = max(d, cut - q.x); }
  vec2 q2 = rot(p - s.xy - vec2(2., 3. + r * .5), ang);
  shadow = (1. - smoothstep(-r * .3, r * 1.1 + 2., sdBox(q2, vec2(hl, r * .8), r * .4))) * .40;
  d += (h21(floor(p * 1.2)) - .5) * .5;
  float yy = clamp(q.y / r, -1., 1.), nz = sqrt(max(1. - yy * yy, 0.));
  float dl = -.6 * yy + .58 * nz, lit = .30 + .85 * smoothstep(-.55, .85, dl);
  float grain = .90 + .16 * h21(floor(p * 1.5)) + .06 * (vn(vec2(q.x / 18., q.y * .7)) - .5);
  float endD = smoothstep(hl - 2.5, hl, abs(q.x));
  vec3 c = base * lit * grain * (1. - .25 * endD) * (.5 + .6 * pl2) * 1.15;
  return vec4(c, 1. - smoothstep(-.6, .6, d));
}
vec4 wiperAt(vec2 p, vec4 w, vec4 q, float pl2, out float shadow) {
  vec2 c = w.xy - vec2(0., q.w * 2.5);
  vec2 l = rot(p - c, q.z); vec2 hb = w.zw * .5; float rr = clamp(w.w * .18, 3., 12.);
  float d = sdBox(l, hb, rr);
  vec2 so = vec2(q.y * 9. + 2., q.y * 15. + 3.);
  shadow = (1. - smoothstep(-1., 5. + q.y * 14., sdBox(l - so, hb, rr))) * (.50 - .16 * q.y);
  if (d > 1.5) return vec4(0.);
  float t = q.x, la = clamp(w.w * .13, 4., 12.);
  float fib = vn(l * 1.3) * .5 + vn(l * 3.7) * .5;
  vec3 felt = vec3(.050, .054, .058) * (.7 + .7 * fib);
  float dust = smoothstep(.55, .95, fbm(l / 4. + 4.)) * .35;
  felt = mix(felt, vec3(.30, .31, .30), dust * (.45 + .4 * (1. - t)));
  float ix = la * t, it = la * t, ib = mix(w.w * .30, la, t);
  vec2 wh = vec2(hb.x - ix, (w.w - it - ib) * .5), wc = vec2(0., (it - ib) * .5);
  float dw = sdBox(l - wc, wh, rr * .8);
  vec2 gr = normalize(vec2(dFdx(dw), -dFdy(dw)) + 1e-5);
  float e = clamp(-dw / 3.5, 0., 1.);
  float bev = 1. + .38 * (1. - e) * dot(gr, vec2(-.7, -.7));
  float g = .90 + .22 * vn(vec2(l.x / 60., l.y / 1.4)) + .08 * vn(vec2(l.x / 9., l.y / .8));
  vec3 wood = vec3(.72, .47, .24) * bev * g;
  float gy = (l.y - wc.y) / max(w.w * .07, 2.), groove = smoothstep(1.2, .3, abs(gy)) * smoothstep(.45, .9, t) * smoothstep(wh.x * .86, wh.x * .70, abs(l.x));
  wood *= 1. - .30 * groove * (gy < 0. ? 1. : .35);
  vec3 col = mix(felt * (.55 + .5 * pl2), wood * (.55 + .6 * pl2), 1. - smoothstep(-.7, .7, dw));
  return vec4(col, 1. - smoothstep(-1., 1.2 + fib * 1.4, d));
}
vec3 toneMap(vec3 c) { return 1. - exp(-1.5 * c); }
void main() {
  vec2 uv = gl_FragCoord.xy / u_res; vec2 p = vec2(uv.x * u_size.x, (1. - uv.y) * u_size.y);
  vec2 dd = 1. / u_res;
  float pl = pool(p), pl2 = mix(.62, pl, .55);
  vec3 Lt = normalize(vec3(-.55, -.62, .56));
  vec4 sl = texture(u_slate, uv);
  float gx = (hgt(uv + vec2(dd.x, 0.)) - hgt(uv - vec2(dd.x, 0.))) * .5, gy = (hgt(uv + vec2(0., dd.y)) - hgt(uv - vec2(0., dd.y))) * .5;
  vec3 n = normalize(vec3(-gx * 1.5, gy * 1.5, 1.));
  float diff = max(dot(n, Lt), 0.) / Lt.z;
  vec3 col = u_board * (.72 + .26 * sl.a + .26 * (sl.g - .5)) * (pl * (.50 + .55 * diff) + .04) * .92;
  col = mix(col, vec3(.30, .34, .32) * (.45 + .55 * pl), sl.b * .10 * (.35 + sl.r * 1.3));
  if (u_ledge > .5) { float dy = u_L.x - p.y; if (dy > 0.) col *= 1. - .5 * exp(-dy / (u_L.z * .20 + 3.)); }

  // chalk on the tooth of the slate
  vec4 f = texture(u_field, uv); float P = f.r * 1.6, Y = f.g, B = f.b, T = f.a;
  vec4 wp = texture(u_wipe, uv);
  float thr = .10 + .82 * h21(floor(p) + 17.);
  float evis = max(smoothstep(thr - .07, thr + .07, wp.r), u_fade);
  float pw = .5 * (smoothstep(T, T + .016, u_w) + smoothstep(T + u_wdl, T + u_wdl + .02, u_w));
  float vis = max(1. - evis, pw);
  float fr = .62 + .75 * u_fresh;
  float pr = P * fr * vis;
  float cov = smoothstep(sl.r - .10, sl.r + .10, pr) * smoothstep(.03, .12, pr);
  vec3 cc = mix(u_chalk, u_chalk2, Y) * 1.35 * (.84 + .12 * sl.a + .10 * (sl.r - .5) + .16 * (f.r * 1.6 - .8));
  vec3 chalkLit = cc * (.55 + .5 * pl) * (.88 + .12 * diff);
  float op = cov * clamp(.64 + .42 * min(pr, 1.1), 0., 1.);
  col = mix(col, vec3(.30, .33, .31) * (.45 + .55 * pl), wp.g * B * .14 * (.4 + sl.r * 1.1) * (.7 + .6 * vn(p / 5.)) * (1. - pw));
  col = mix(col, cc * (.4 + .5 * pl) * .8, B * .075 * vis * (.35 + sl.r));
  vec2 so = vec2(1.1 / u_size.x, -1.5 / u_size.y);
  vec4 f2 = texture(u_field, uv - so), w2 = texture(u_wipe, uv - so);
  float e2 = max(smoothstep(thr - .07, thr + .07, w2.r), u_fade);
  float p2 = .5 * (smoothstep(f2.a, f2.a + .016, u_w) + smoothstep(f2.a + u_wdl, f2.a + u_wdl + .02, u_w));
  col *= 1. - smoothstep(.35, 1., f2.r * 1.6 * fr * max(1. - e2, p2)) * .26 * (1. - op);
  col = mix(col, chalkLit, op);

  if (u_ledge > .5) {
    float yy = p.y - u_L.x, Ld = u_L.y, Lf = u_L.z;
    if (yy >= 0.) {
      if (yy < Ld + Lf) {
        bool top = yy < Ld;
        vec3 w = beech(p, yy, top ? vec3(.86, .66, .42) : vec3(.74, .55, .34));
        w += exp(-pow((yy - Ld) / 1.3, 2.)) * .20;
        vec3 lc = w * pl2 * (top ? 1.15 : .92) * 1.1;
        lc *= 1. - .35 * smoothstep(Ld + Lf - 4., Ld + Lf, yy);
        if (top) lc *= 1. - .30 * exp(-yy / 2.5); else lc *= 1. - .18 * exp(-(yy - Ld) / 4.);
        col = lc;
      } else {
        float y2 = yy - Ld - Lf;
        col = u_board * .30 * (.5 + .5 * pl) * (.35 + .65 * smoothstep(0., u_L.w * 1.2 + 1., y2));
      }
    }
    float yb = u_hp.w;
    vec2 hv = heapAt(p.x); float hg = hv.x;
    if (hg > .15 && p.y < yb + 4.) {
      float top = yb - hg + (vn(p / 1.7) - .5) * 3.2 * smoothstep(0., 12., hg) + (h21(floor(p)) - .5) * .8;
      float cover = smoothstep(top - .7, top + .7, p.y) * (1. - smoothstep(yb + 1., yb + 3.5, p.y)) * smoothstep(.5, 2.2, hg);
      float sl2 = (heapAt(p.x + 7.).x - heapAt(p.x - 7.).x) / 14.;
      float b = clamp((.55 * sl2 + .84) / sqrt(1. + sl2 * sl2), 0., 1.2);
      float v = clamp((p.y - top) / max(hg, 1.), 0., 1.);
      vec3 hc = mix(vec3(.88, .87, .82), vec3(.95, .62, .07), hv.y * .85) * 1.1 * (.92 + .16 * vn(p / 3.));
      hc *= (.40 + .70 * b) * (1. - .30 * v) * (.55 + .5 * pl2) * (.90 + .20 * h21(floor(p * 1.6) + 5.));
      col = mix(col, hc, cover);
    }
    if (p.y > yb && p.y < yb + 6.) col *= 1. - .22 * smoothstep(yb + 6., yb, p.y) * smoothstep(0., 6., hg);
    float sh;
    vec4 sA = stubAt(p, u_stA, u_stR.x, vec3(.92, .91, .84), 0., pl2, sh); col *= 1. - sh * (1. - sA.a);
    vec4 sB = stubAt(p, u_stB, u_stR.y, vec3(.95, .66, .10), 1., pl2, sh); col *= 1. - sh * (1. - sB.a);
    col = mix(col, sA.rgb, sA.a); col = mix(col, sB.rgb, sB.a);
  }
  float shw;
  vec4 wr = wiperAt(p, u_wp, u_wq, pl2, shw);
  col *= 1. - shw * (1. - wr.a);
  col = mix(col, wr.rgb, wr.a);
  col = toneMap(max(col, 0.));
  o = vec4(pow(col, vec3(1. / 2.2)) + (h21(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

const GVERT = `#version 300 es
layout(location = 0) in vec2 a_pos; layout(location = 1) in vec4 a_s;
uniform vec2 u_size; uniform float u_k;
out float v_a; out float v_y; out float v_l;
${POOL}
void main() {
  gl_Position = vec4(a_pos.x / u_size.x * 2. - 1., 1. - a_pos.y / u_size.y * 2., 0., 1.);
  float sz = a_s.x * u_k; gl_PointSize = max(sz, 1.);
  v_a = a_s.y * min(sz, 1.); v_y = a_s.z; v_l = .55 + .5 * pool(a_pos);
}`;
const GFRAG = `#version 300 es
precision highp float;
uniform vec3 u_chalk, u_chalk2;
in float v_a; in float v_y; in float v_l;
out vec4 o;
void main() {
  float d = length(gl_PointCoord - .5) * 2.; float a = v_a * (1. - smoothstep(.55, 1., d));
  if (a < .004) discard;
  vec3 c = mix(u_chalk, u_chalk2, v_y) * 1.3 * v_l; c = 1. - exp(-1.5 * c);
  o = vec4(pow(c, vec3(1. / 2.2)), a);
}`;

// ---------------------------------------------------------------- mount
export function mount(root, options = {}) {
  let o = { fresh: 70, wiper: 100, leaves: 'Wiped', board: 'Green slate', ...options };
  const titleEl = root.querySelector('[data-text="title"]'), keyBtn = root.querySelector('.mt-chalk-dust__key');
  const cv = document.createElement('canvas'); cv.className = 'mt-chalk-dust__board'; cv.setAttribute('aria-hidden', 'true'); root.prepend(cv);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mk = (css) => { const e = document.createElement('i'); e.setAttribute('aria-hidden', 'true'); e.style.cssText = `position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;background-color:${css}`; root.append(e); return e; };
  const probeOwn = mk('var(--slate, #1c3630)'), probePage = mk('var(--mt-surface, transparent)'), probeChalk = mk('var(--chalk2, #f2c230)'), probeAccent = mk('var(--mt-accent, transparent)');
  const px1 = document.createElement('canvas'); px1.width = px1.height = 1; const pctx = px1.getContext('2d', { willReadFrequently: true });
  const pen = document.createElement('canvas').getContext('2d');
  const mask = document.createElement('canvas'), mctx = mask.getContext('2d');
  const small = document.createElement('canvas'), sctx = small.getContext('2d', { willReadFrequently: true });
  const ghostCv = document.createElement('canvas'), gctx = ghostCv.getContext('2d');

  let dead = false, W = 0, H = 0, dpr = 1, k = 1, tw = 0, th = 0, ww = 0, wh = 0, raf = 0, last = 0, visible = true, buildId = 0, ready = false, sizeT = 0, flat = null;
  let gl = null, progs = null, tex = {}, fbo = {}, vbo = null, vao = null, ctxLost = false, bakedFor = '', par = null, started = false;
  let boardC = [28, 54, 48], chalk2C = [242, 194, 48], whiteC = [244, 241, 230];
  let rawText = '', words = [], layout = null, G = null, foot = { w: 150, h: 70 };
  // simulation
  let gw = 0, gh = 0, amt0 = null, amt = null, yel0 = null, totalAmt = 1, perUnit = 1;
  const gp = new Float32Array(GRAINS * 6), gv = new Float32Array(GRAINS * 2), gage = new Float32Array(GRAINS); let gHead = 0, nAlive = 0;
  let NC = 0, colW = 2, hh = null, hy = null, heapDirty = true, heapBuf = null, hCap = 80, vGrain = .3;
  let mode = 'idle', T = 0, writeP = 0, writeDur = 1400, writeAt = 0, writeFirst = false, fadeV = 0, fadeTo = 0, needWrite = false, wiped = false, cleaned = false;
  const wp = { x: 0, y: 0, vx: 0, vy: 0, held: 0, hover: 0, tilt: 0 }; const goal = { x: 0, y: 0, held: 0, w: 10 }; const rest = { x: 0, y: 0, w: 100, h: 30 };
  let path = null, sweepT = 0, sweepD = 1, stamp = null, stampOn = false, off = { x: 0, y: 0 }, ptr = null, tipT = 0;
  let stubs = null, dirty = true, lastBoard = o.board;

  // ---------------------------------------------------------------- colours
  function readColor(el) { try { pctx.clearRect(0, 0, 1, 1); pctx.fillStyle = '#000'; pctx.fillStyle = getComputedStyle(el).backgroundColor; pctx.fillRect(0, 0, 1, 1); const d = pctx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3]]; } catch { return [0, 0, 0, 0]; } }
  function readStyle() {
    const own = readColor(probeOwn), pg = readColor(probePage), ch = readColor(probeChalk), ac = readColor(probeAccent);
    // the board choice leads while the colour control still holds one of the three slates; an own colour wins over it
    const preset = Object.values(BOARDS).some((h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return c[0] === own[0] && c[1] === own[1] && c[2] === own[2]; });
    const ownC = preset && BOARDS[o.board] ? [1, 3, 5].map((i) => parseInt(BOARDS[o.board].slice(i, i + 2), 16)) : own.slice(0, 3);
    boardC = pg[3] > 200 && lumOf(pg) < 0.09 ? pg.slice(0, 3) : ownC;
    chalk2C = ch.slice(0, 3);
    if (ac[3] > 200) { let c = ac.slice(0, 3); for (let i = 0; i < 8 && lumOf(c) < 0.32; i++) c = c.map((v) => v + (255 - v) * 0.16); chalk2C = c; }
    // a pale board gets dark chalk, so the words stay readable on any colour a visitor picks
    if (lumOf(boardC) > 0.26) { whiteC = [32, 34, 33]; for (let i = 0; i < 8 && lumOf(chalk2C) > 0.10; i++) chalk2C = chalk2C.map((v) => v * 0.78); } else whiteC = [244, 241, 230];
  }
  const mixBoard = () => lin(boardC);

  // ---------------------------------------------------------------- geometry
  function geom() {
    const hasL = H >= 150 && W >= 200, Lh = hasL ? clamp(H * 0.15, 26, 90) : 0, wall = hasL ? clamp(H * 0.028, 5, 22) : 0;
    const Hb = H - Lh - wall, Ld = Lh * 0.44;
    return { hasL, Lh, wall, Hb, Ld, Lf: Lh - Ld, yb: Hb + Ld * 0.8 };
  }
  function placeObjects() {
    const g = geom(), sc = clamp((+o.wiper || 100) / 100, 0.5, 1.8);
    const inkH = layout ? layout.ink.y1 - layout.ink.y0 : g.Hb * 0.4;
    foot = { w: clamp(W * 0.19, 80, 300) * sc, h: clamp(inkH * 0.40, 40, 230) * sc };
    const mg = clamp(Math.min(W, g.Hb) * 0.07, 8, 56);
    rest.w = foot.w * 0.95; rest.h = g.hasL ? Math.min(clamp(foot.h * 0.55, 20, g.Lh * 0.95), g.Lh * 1.0) : foot.h * 0.5;
    rest.x = mg + rest.w / 2 + W * 0.02; rest.y = g.hasL ? g.yb - rest.h / 2 + 2 : H + rest.h;
    const dia = clamp(g.Lh * 0.2, 6, 20), lenB = clamp(g.Lh * 0.6, 22, 70), lenA = clamp(g.Lh * 1.25, 30, 140);
    const bx = W - mg * 0.8 - lenB / 2, ax = bx - lenB / 2 - 14 - lenA / 2;
    stubs = { A: [ax, g.yb - dia * 0.5 + g.Ld * 0.10, lenA, dia], B: [bx, g.yb - dia * 0.5 + g.Ld * 0.16, lenB, dia * 0.96] };
    return g;
  }

  // ---------------------------------------------------------------- text
  function parseWords(str) {
    const parts = String(str || '').split('*'), out = [];
    parts.forEach((seg, i) => { const y = i % 2 === 1 && i < parts.length - 1; seg.split(/\s+/).filter(Boolean).forEach((s) => out.push({ s, y })); });
    let n = 0; return out.slice(0, 14).filter((w) => { n += w.s.length; return n <= 90; });
  }
  function doLayout(g) {
    const mg = clamp(Math.min(W, g.Hb) * 0.085, 10, 70), zone = { x: mg, y: mg, w: W - mg * 2, h: Math.max(30, g.Hb - mg * 1.5 - (g.hasL ? g.Lh * 0.45 : 0) - mg * 0.5) };
    pen.font = FACE; if (HAS_LS) pen.letterSpacing = '0px';
    const tr = 0.012, pitch = 0.90, adv = (s) => pen.measureText(s).width / 100, sp = adv(' ') || 0.25;
    const ww0 = words.map((w) => adv(w.s) + tr * (w.s.length - 1));
    const n = words.length; let best = null;
    for (let m = 0; m < 1 << Math.max(0, n - 1); m++) {
      const lines = [[]]; for (let i = 0; i < n; i++) { lines[lines.length - 1].push(i); if (i < n - 1 && (m >> i) & 1) lines.push([]); }
      const lw = lines.map((l) => l.reduce((a, i) => a + ww0[i], 0) + (l.length - 1) * sp);
      const S = Math.min(zone.w / Math.max(...lw), zone.h / (pitch * (lines.length - 1) + 0.95)), score = S * (1 - 0.012 * lines.length);
      if (!best || score > best.score) best = { lines, lw, S, score };
    }
    if (!best) return null;
    let S = best.S * 0.98, res = null;
    for (let it = 0; it < 3; it++) {
      const L = best.lines.map((l, li) => {
        const lw = l.reduce((a, i) => a + ww0[i] * S, 0) + (l.length - 1) * sp * S; let x = zone.x + (zone.w - lw) / 2; const ws = [];
        for (const i of l) { ws.push({ s: words[i].s, y: words[i].y, x }); x += ww0[i] * S + sp * S; }
        return { y: zone.y + S * 0.75 + li * pitch * S, words: ws };
      });
      res = { S, tr, lines: L, dx: 0, dy: 0 };
      const ink = scanInk(res); if (!ink) break;
      res.dx = zone.x + zone.w / 2 - (ink.x0 + ink.x1) / 2; res.dy = zone.y + zone.h / 2 - (ink.y0 + ink.y1) / 2;
      const s2 = Math.min(zone.w / (ink.x1 - ink.x0), zone.h / (ink.y1 - ink.y0));
      if (s2 < 0.985 || s2 > 1.03) S *= s2 * 0.995; else break;
    }
    // glyph boxes for the order in which the hand writes
    const gl2 = []; pen.font = `400 ${res.S}px ${FAM}`;
    for (const ln of res.lines) for (const wd of ln.words) { let i = 0; for (const ch of wd.s) { const pre = pen.measureText(wd.s.slice(0, i)).width + i * res.tr * res.S, x0 = wd.x + res.dx + pre, w1 = pen.measureText(ch).width; if (gl2.length < MAXG) gl2.push([x0, x0 + w1, ln.y + res.dy - res.S * 0.72, ln.y + res.dy + res.S * 0.22]); i += ch.length; } }
    res.glyphs = gl2; const ink = scanInk(res); res.ink = ink || { x0: zone.x, y0: zone.y, x1: zone.x + zone.w, y1: zone.y + zone.h };
    return res;
  }
  function paint(ctx, lay, sc) {
    ctx.setTransform(sc, 0, 0, sc, 0, 0); ctx.globalCompositeOperation = 'lighter'; ctx.font = `400 ${lay.S}px ${FAM}`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    const hasLS = HAS_LS; if (hasLS) ctx.letterSpacing = `${lay.tr * lay.S}px`;
    for (const ln of lay.lines) for (const wd of ln.words) {
      ctx.fillStyle = wd.y ? '#00ff00' : '#ff0000';
      if (hasLS) ctx.fillText(wd.s, wd.x + lay.dx, ln.y + lay.dy);
      else { let x = wd.x + lay.dx; for (const ch of wd.s) { ctx.fillText(ch, x, ln.y + lay.dy); x += ctx.measureText(ch).width + lay.tr * lay.S; } }
    }
    if (hasLS) ctx.letterSpacing = '0px'; ctx.globalCompositeOperation = 'source-over'; ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  function scanInk(lay) {
    gw = Math.ceil(W / CELL); gh = Math.ceil(H / CELL); small.width = gw; small.height = gh;
    sctx.fillStyle = '#000'; sctx.fillRect(0, 0, gw, gh); paint(sctx, lay, 1 / CELL);
    const d = sctx.getImageData(0, 0, gw, gh).data; let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1;
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = (y * gw + x) * 4; if (d[i] + d[i + 1] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    return x1 < 0 ? null : { x0: x0 * CELL, y0: y0 * CELL, x1: (x1 + 1) * CELL, y1: (y1 + 1) * CELL };
  }

  // ---------------------------------------------------------------- GL
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function program(vs, fs) { const p = gl.createProgram(), a = compile(gl.VERTEX_SHADER, vs), b = compile(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); gl.deleteShader(a); gl.deleteShader(b); return { p, u: null }; }
  const programsDone = () => !par || Object.values(progs).every((x) => gl.getProgramParameter(x.p, par.COMPLETION_STATUS_KHR));
  function verify() {
    for (const x of Object.values(progs)) {
      if (!gl.getProgramParameter(x.p, gl.LINK_STATUS)) return false;
      x.u = {}; const cnt = gl.getProgramParameter(x.p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < cnt; i++) { const info = gl.getActiveUniform(x.p, i); x.u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(x.p, info.name); }
    }
    return true;
  }
  function initGL() {
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    par = gl.getExtension('KHR_parallel_shader_compile');
    progs = { bake: program(VERT, BAKE), field: program(VERT, FIELD), stamp: program(VERT, STAMP), main: program(VERT, MAIN), grain: program(GVERT, GFRAG) };
    vao = gl.createVertexArray(); vbo = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, gp.byteLength, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);
    gl.bindVertexArray(null);
    return true;
  }
  function makeTex(w, h, filter = gl.LINEAR, data = null) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function target(t) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; }
  function freeTex() { for (const t of Object.values(tex)) gl.deleteTexture(t); for (const f of Object.values(fbo)) gl.deleteFramebuffer(f); tex = {}; fbo = {}; bakedFor = ''; }
  function bindTex(unit, t, loc) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(loc, unit); }
  function sizeTextures() {
    freeTex(); ww = Math.max(2, Math.ceil(tw / 2)); wh = Math.max(2, Math.ceil(th / 2));
    tex.mask = makeTex(tw, th); tex.ghost = makeTex(tw, th); tex.slate = makeTex(tw, th); fbo.slate = target(tex.slate);
    tex.field = makeTex(tw, th); fbo.field = target(tex.field); tex.wipe = makeTex(ww, wh); fbo.wipe = target(tex.wipe);
    tex.heap = makeTex(NC, 1, gl.NEAREST);
  }
  function upload(t, src) { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); }
  function bake() {
    if (bakedFor === `${tw}x${th}`) return;
    ghostCv.width = tw; ghostCv.height = th; gctx.fillStyle = '#000'; gctx.fillRect(0, 0, tw, th);
    const g = geom(); gctx.save(); gctx.setTransform(k, 0, 0, k, 0, 0); const gs = clamp(g.Hb * 0.085, 16, 90); gctx.font = `400 ${gs}px ${FAM}`; const gwd = gctx.measureText('Monday').width; gctx.translate(Math.max(W * 0.17, gwd / 2 + 16), g.Hb * 0.15); gctx.rotate(-0.05); gctx.fillStyle = '#fff'; gctx.textAlign = 'center'; gctx.fillText('Monday', 0, 0); gctx.restore();
    upload(tex.ghost, ghostCv);
    const A = (cx, cy, r, ax, ay) => ({ c: [cx * W, cy * H, r * W, ax], a: [ay[0], ay[1]] });
    const pt = (cx, cy, x, y) => Math.atan2(y - cy, x - cx);
    const aC = [-0.30 * W, 1.30 * H], aR = Math.hypot(0.52 * W - aC[0], 0.40 * H - aC[1]), bC = [1.25 * W, -0.45 * H], bR = Math.hypot(0.50 * W - bC[0], 0.62 * H - bC[1]);
    const P = progs.bake; gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.slate); gl.viewport(0, 0, tw, th); gl.disable(gl.BLEND);
    gl.uniform2f(P.u.u_res, tw, th); gl.uniform2f(P.u.u_size, W, H); bindTex(0, tex.ghost, P.u.u_ghost);
    gl.uniform4f(P.u.u_arcA, aC[0], aC[1], aR, H * 0.075); gl.uniform3f(P.u.u_secA, pt(aC[0], aC[1], 0.04 * W, 0.18 * H), pt(aC[0], aC[1], 0.96 * W, 0.80 * H), 1);
    gl.uniform4f(P.u.u_arcB, bC[0], bC[1], bR, H * 0.055); gl.uniform3f(P.u.u_secB, pt(bC[0], bC[1], 0.98 * W, 0.20 * H), pt(bC[0], bC[1], 0.22 * W, 0.95 * H), 2);
    gl.drawArrays(gl.TRIANGLES, 0, 3); bakedFor = `${tw}x${th}`; void A;
  }
  function runField() {
    const gd = new Float32Array(MAXG * 4); (layout.glyphs || []).forEach((q, i) => gd.set(q, i * 4));
    upload(tex.mask, mask);
    const P = progs.field; gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.field); gl.viewport(0, 0, tw, th); gl.disable(gl.BLEND);
    gl.uniform2f(P.u.u_res, tw, th); gl.uniform2f(P.u.u_size, W, H); gl.uniform1f(P.u.u_S, layout.S); gl.uniform1f(P.u.u_seed, 3.7);
    gl.uniform4fv(P.u.u_gl, gd); gl.uniform1i(P.u.u_ng, (layout.glyphs || []).length); bindTex(0, tex.mask, P.u.u_mask);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function clearWipe(r) { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.wipe); gl.viewport(0, 0, ww, wh); gl.disable(gl.BLEND); gl.clearColor(r, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  function gstamp(cx, cy, hw, hh2) {
    const bx0 = clamp(Math.floor(((cx - hw - 14) / W) * ww), 0, ww), bx1 = clamp(Math.ceil(((cx + hw + 14) / W) * ww), 0, ww), by0 = clamp(Math.floor((1 - (cy + hh2 + 14) / H) * wh), 0, wh), by1 = clamp(Math.ceil((1 - (cy - hh2 - 14) / H) * wh), 0, wh);
    if (bx1 <= bx0 || by1 <= by0) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.wipe); gl.viewport(0, 0, ww, wh); gl.enable(gl.SCISSOR_TEST); gl.scissor(bx0, by0, bx1 - bx0, by1 - by0);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
    const P = progs.stamp; gl.useProgram(P.p); gl.uniform2f(P.u.u_res, ww, wh); gl.uniform2f(P.u.u_size, W, H); gl.uniform4f(P.u.u_rect, cx, cy, hw, hh2); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST); gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
  }

  // ---------------------------------------------------------------- the heap
  function resetHeap() {
    const g = geom(); NC = clamp(Math.round(W / 2), 16, 1024); colW = W / NC; hh = new Float32Array(NC); hy = new Float32Array(NC); heapBuf = new Uint8Array(NC * 4);
    hCap = Math.max(20, g.Lh * 0.95) * 1.3; vGrain = 0.22 * clamp(H / 500, 0.4, 2) ** 2;
    if (g.hasL) for (let i = 0; i < NC; i++) { const x = (i + 0.5) * colW, s = W * 0.055; hh[i] = g.Lh * 0.34 * (Math.exp(-(((x - W * 0.5) / s) ** 2)) + 0.28 * Math.exp(-(((x - W * 0.5 + s * 1.4) / (s * 0.6)) ** 2))); }
    heapDirty = true;
  }
  function relaxHeap() {
    const lim = colW * 0.82; let moved = false; const dl = relaxHeap.d || (relaxHeap.d = new Float32Array(NC + 1)), dy = relaxHeap.y || (relaxHeap.y = new Float32Array(NC + 1));
    if (dl.length !== NC + 1) { relaxHeap.d = new Float32Array(NC + 1); relaxHeap.y = new Float32Array(NC + 1); return relaxHeap(); }
    for (let it = 0; it < 6; it++) {
      dl.fill(0);
      for (let i = 0; i < NC - 1; i++) {
        const d = hh[i] - hh[i + 1], ad = Math.abs(d); if (ad <= lim) continue;
        const m = (ad - lim) * 0.25, a = d > 0 ? i : i + 1, b = d > 0 ? i + 1 : i; dl[a] -= m; dl[b] += m; moved = true;
        hy[b] = hy[b] * (1 - 0.25) + hy[a] * 0.25;
      }
      for (let i = 0; i < NC; i++) hh[i] = Math.max(0, hh[i] + dl[i]);
    }
    void dy; hh[0] = hh[NC - 1] = 0;
    let V = 0; for (let i = 0; i < NC; i++) V += hh[i]; V *= colW; const g = geom(), Vmax = g.Lh * 0.95 * W * 0.16;
    if (V > Vmax) { const s2 = Vmax / V; for (let i = 0; i < NC; i++) hh[i] *= s2; moved = true; }
    if (moved) heapDirty = true; return moved;
  }
  function uploadHeap() {
    // the grains land one by one, so the sim is a little ragged; what is drawn is the same heap with the ragged part rubbed out
    let a = hh, b = new Float32Array(NC), ya = hy, yb2 = new Float32Array(NC);
    for (let it = 0; it < 4; it++) {
      for (let i = 0; i < NC; i++) { const l = Math.max(0, i - 1), r = Math.min(NC - 1, i + 1); b[i] = (a[l] + 2 * a[i] + a[r]) * 0.25; yb2[i] = (ya[l] + 2 * ya[i] + ya[r]) * 0.25; }
      let t = a; a = b; b = t === hh ? new Float32Array(NC) : t; t = ya; ya = yb2; yb2 = t === hy ? new Float32Array(NC) : t;
    }
    for (let i = 0; i < NC; i++) { const v = Math.round(clamp(a[i] / hCap, 0, 1) * 65535); heapBuf[i * 4] = v >> 8; heapBuf[i * 4 + 1] = v & 255; heapBuf[i * 4 + 2] = Math.round(clamp(ya[i], 0, 1) * 255); heapBuf[i * 4 + 3] = 255; }
    gl.bindTexture(gl.TEXTURE_2D, tex.heap); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, NC, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, heapBuf); heapDirty = false;
  }
  const heapAtX = (x) => { const f = clamp(x / colW - 0.5, 0, NC - 1.001), i = Math.floor(f), t = f - i; return hh[i] * (1 - t) + hh[i + 1] * t; };

  // ---------------------------------------------------------------- grains
  function spawn(x, y, vx, vy, size, alpha, yel) {
    const i = gHead; gHead = (gHead + 1) % GRAINS; if (gp[i * 6 + 3] <= 0) nAlive++;
    gp[i * 6] = x; gp[i * 6 + 1] = y; gp[i * 6 + 2] = size; gp[i * 6 + 3] = alpha; gp[i * 6 + 4] = yel; gp[i * 6 + 5] = Math.random(); gv[i * 2] = vx; gv[i * 2 + 1] = vy; gage[i] = 0;
  }
  function eraseCells(cx, cy, hw, hh2, wvx, wvy) {
    const c0 = Math.max(0, Math.floor((cx - hw - 12) / CELL)), c1 = Math.min(gw - 1, Math.floor((cx + hw + 12) / CELL)), r0 = Math.max(0, Math.floor((cy - hh2 - 12) / CELL)), r1 = Math.min(gh - 1, Math.floor((cy + hh2 + 12) / CELL));
    const mode2 = o.leaves, sc = clamp(H / 600, 0.5, 1.6);
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const id = r * gw + c, a = amt[id]; if (a <= 0.01) continue;
      const x = (c + 0.5) * CELL, y = (r + 0.5) * CELL, s = 1 - sstep(-9, 9, sdBox(x - cx, y - cy, hw, hh2, 14));
      if (s < 0.10 + 0.82 * hashi(id * 3 + 17)) continue;
      amt[id] = 0; wiped = true; let n = a * perUnit; n = Math.floor(n) + (Math.random() < n - Math.floor(n) ? 1 : 0);
      for (let j = 0; j < n; j++) {
        const px = c * CELL + Math.random() * CELL, py = r * CELL + Math.random() * CELL, size = 1.0 + Math.random() ** 2 * 2.2, al = 0.55 + Math.random() * 0.4;
        let vx, vy;
        if (mode2 === 'Blown away') { vx = 150 + Math.random() * 330; vy = -Math.random() * 110 + 25; }
        else if (mode2 === 'Falling') { vx = (Math.random() - 0.5) * 24; vy = Math.random() * 24; }
        else { const a2 = Math.random() * 6.283, sp = 20 + Math.random() * 90; vx = wvx * 0.12 + Math.cos(a2) * sp; vy = wvy * 0.10 + Math.sin(a2) * sp * 0.7 - Math.random() * 30; }
        spawn(px, py, vx * sc, vy * sc, size, al, yel0[id]);
      }
    }
  }
  function stepGrains(dt, now) {
    if (!nAlive) return; const g = geom(), sc = clamp(H / 600, 0.5, 1.6), blown = o.leaves === 'Blown away';
    const gr = 820 * sc, t = now / 1000; let alive = 0;
    for (let i = 0; i < GRAINS; i++) {
      const b = i * 6; if (gp[b + 3] <= 0) continue;
      const size = gp[b + 2], c = 1.8 + 2.0 / size; let vx = gv[i * 2], vy = gv[i * 2 + 1];
      const x = gp[b], y = gp[b + 1], ph = gp[b + 5] * 6.28;
      const wind = 14 * Math.sin(t * 0.9 + y * 0.012 + ph * 0.3) + 9 * Math.sin(t * 1.7 + x * 0.02 + 1.3) + (blown ? 230 : 0) + (g.hasL ? (W * 0.5 - x) * 0.12 : 0);
      vx += (wind * sc - c * vx) * dt; vy += (gr - c * vy * 1.0 - (blown ? 140 : 0) * (0.3 + gp[b + 5])) * dt;
      gp[b] = x + vx * dt; gp[b + 1] = y + vy * dt; gv[i * 2] = vx; gv[i * 2 + 1] = vy; gage[i] += dt;
      const nx = gp[b], ny = gp[b + 1];
      if (gage[i] > 9 || nx < -30 || nx > W + 30 || ny > H + 20) { gp[b + 3] = 0; nAlive--; continue; }
      if (g.hasL && ny >= g.yb - heapAtX(nx) - 0.5 && vy > 0) {
        const lx = W * 0.5 + (nx - W * 0.5) * 0.5, f = clamp(lx / colW - 0.5, 0, NC - 2.001), j = Math.floor(f), a = vGrain * size / colW;
        hh[j] += a * 0.5; hh[j + 1] += a * 0.5; const yy = gp[b + 4]; hy[j] = mixf(hy[j], yy, clamp(a / (hh[j] + 0.3), 0, 1)); hy[j + 1] = mixf(hy[j + 1], yy, clamp(a / (hh[j + 1] + 0.3), 0, 1));
        gp[b + 3] = 0; nAlive--; heapDirty = true; continue;
      }
      if (gage[i] > 6) gp[b + 3] *= 0.97;
      alive++;
    }
    nAlive = alive;
  }

  // ---------------------------------------------------------------- the wiper and the hand
  function stampAt(x, y) { const hw = foot.w * 0.5, hh2 = foot.h * 0.5; if (gl && ready) gstamp(x, y, hw, hh2); eraseCells(x, y, hw, hh2, wp.vx, wp.vy); }
  function stampTo(x, y) {
    if (!stamp) { stamp = { x, y }; stampAt(x, y); return; }
    const d = Math.hypot(x - stamp.x, y - stamp.y), n = Math.min(14, Math.ceil(d / (foot.h * 0.28)));
    for (let j = 1; j <= n; j++) stampAt(mixf(stamp.x, x, j / n), mixf(stamp.y, y, j / n));
    stamp = { x, y };
  }
  function buildPath() {
    const ink = layout.ink, fw = foot.w, fh = foot.h, rows = clamp(Math.ceil((ink.y1 - ink.y0) / (fh * 0.95)), 2, 8);
    const y0 = ink.y0 + fh * 0.42, y1 = Math.max(y0, ink.y1 - fh * 0.42), xL = ink.x0 - fw * 0.10, xR = ink.x1 + fw * 0.10, pts = [];
    for (let i = 0; i < rows; i++) {
      const y = mixf(y0, y1, rows === 1 ? 0 : i / (rows - 1)), a = i % 2 === 0 ? xL : xR, b = i % 2 === 0 ? xR : xL;
      for (let s = 0; s <= 1.0001; s += 0.04) pts.push([mixf(a, b, s), y]);
      if (i < rows - 1) { const yn = mixf(y0, y1, (i + 1) / (rows - 1)), r = (yn - y) / 2, dir = i % 2 === 0 ? 1 : -1; for (let s = 0.08; s <= 1.0001; s += 0.08) pts.push([b + dir * r * Math.sin(s * Math.PI), y + r - r * Math.cos(s * Math.PI)]); }
    }
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    path = { pts, cum, len: cum[cum.length - 1] }; sweepD = path.len / (2100 * clamp(H / 600, 0.6, 1.6)) + 0.3;
  }
  function pathAt(s) {
    const { pts, cum } = path; let i = 1; while (i < cum.length - 1 && cum[i] < s) i++;
    const t = clamp((s - cum[i - 1]) / Math.max(1e-6, cum[i] - cum[i - 1]), 0, 1); return [mixf(pts[i - 1][0], pts[i][0], t), mixf(pts[i - 1][1], pts[i][1], t)];
  }
  function wipeNow() {
    if (!ready || !layout) return;
    if (mode === 'write') return;
    if (reduce.matches) { fadeTo = 1; mode = 'fade'; writeAt = performance.now() + 1200; wake(); return; }
    if (cleaned && o.leaves === 'Wiped for good') { startWrite(false); return; }
    buildPath(); mode = 'approach'; goal.x = path.pts[0][0]; goal.y = path.pts[0][1]; goal.held = 1; goal.w = 9; stamp = null; stampOn = false; writeAt = 0; wake();
  }
  function release(now) {
    stampOn = false; stamp = null; goal.x = rest.x; goal.y = rest.y; goal.held = 0; goal.w = 8; mode = 'return'; ptr = null; root.removeAttribute('data-grab');
    writeAt = o.leaves === 'Wiped for good' ? 0 : now + 1200; cleaned = !!wiped;
  }
  function startWrite(first) {
    if (!ready) return; mode = 'write'; writeP = 0; writeDur = first ? 1400 : 1400; writeFirst = first; stampOn = false; tipT = 0; writeAt = 0;
    if (!first) { goal.x = rest.x; goal.y = rest.y; goal.held = 0; }
    wake();
  }
  function endWrite() {
    mode = 'idle'; writeP = 0; if (gl) clearWipe(0); if (amt && amt0) amt.set(amt0); wiped = false; cleaned = false; dirty = true;
  }
  function tipPos() {
    const gl2 = layout.glyphs; if (!gl2 || !gl2.length) return null; const n = gl2.length, tf = Math.min(1, writeP) * (n + 0.2), i = clamp(Math.floor(tf), 0, n - 1), loc = clamp((tf - i) / 1.15, 0, 1), g2 = gl2[i];
    let x = mixf(g2[0], g2[1], 0.12 + 0.76 * loc), y = mixf(g2[2], g2[3], 0.12 + 0.76 * loc);
    const cx = Math.round(x / CELL), cy = Math.round(y / CELL); let bd = 1e9, bx = x, by = y;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const c = cx + dx, r = cy + dy; if (c < 0 || r < 0 || c >= gw || r >= gh || amt0[r * gw + c] < 0.5) continue; const d = dx * dx + dy * dy; if (d < bd) { bd = d; bx = (c + 0.5) * CELL; by = (r + 0.5) * CELL; } }
    return [bx, by];
  }
  function stepMode(dt, now) {
    if (mode === 'approach') { if (Math.hypot(goal.x - wp.x, goal.y - wp.y) < 6 && wp.held > 0.93) { mode = 'sweep'; sweepT = 0; stampOn = true; } }
    else if (mode === 'sweep') {
      sweepT += dt; const tau = clamp(sweepT / sweepD, 0, 1), e = 0.55 * tau + 0.45 * tau * tau * (3 - 2 * tau), q = pathAt(path.len * e);
      goal.x = q[0]; goal.y = q[1]; goal.w = 80; goal.held = 1; if (tau >= 1) release(now);
    } else if (mode === 'return' || mode === 'idle' || mode === 'fade') {
      if (mode === 'fade') {
        const dir = fadeTo > fadeV ? 1 : -1; fadeV = clamp(fadeV + dir * dt / 0.15, 0, 1); dirty = true;
        if (fadeTo === 1 && fadeV >= 1 && now >= writeAt && o.leaves !== 'Wiped for good') fadeTo = 0; else if (fadeTo === 1 && fadeV >= 1 && o.leaves === 'Wiped for good') { mode = 'idle'; cleaned = true; }
        if (fadeTo === 0 && fadeV <= 0) { mode = 'idle'; cleaned = false; }
      }
      if (mode === 'return' && writeAt && now >= writeAt) startWrite(false);
    }
    if (mode === 'write') {
      writeP += dt * 1000 / writeDur; const tip = tipPos();
      if (tip && !reduce.matches) for (let j = 0; j < 3; j++) spawn(tip[0] + (Math.random() - 0.5) * 3, tip[1] + (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 26, Math.random() * 35, 0.9 + Math.random() * 1.1, 0.7 + Math.random() * 0.3, 0);
      if (writeP >= 1 + G.dl + 0.03) endWrite();
      dirty = true;
    }
  }
  function stepWiper(dt) {
    const px = wp.x, py = wp.y, a = 1 - Math.exp(-dt * goal.w);
    if (mode === 'sweep') { wp.x = goal.x; wp.y = goal.y; } else { wp.x += (goal.x - wp.x) * a; wp.y += (goal.y - wp.y) * a; }
    wp.held += (goal.held - wp.held) * (1 - Math.exp(-dt * 8)); wp.vx = (wp.x - px) / dt; wp.vy = (wp.y - py) / dt;
    wp.tilt += (clamp(wp.vx * 0.00005, -0.07, 0.07) * wp.held - wp.tilt) * (1 - Math.exp(-dt * 12));
    wp.hover += ((hoverOn && wp.held < 0.05 ? 1 : 0) - wp.hover) * (1 - Math.exp(-dt * 14));
    if (stampOn && wp.held > 0.8) stampTo(wp.x, wp.y);
  }
  let hoverOn = false;
  const wiperBusy = () => mode === 'approach' || mode === 'sweep' || wp.held > 0.01 || Math.hypot(goal.x - wp.x, goal.y - wp.y) > 0.4 || Math.abs(wp.hover - (hoverOn ? 1 : 0)) > 0.01 || Math.abs(wp.tilt) > 0.001;
  const activeNow = () => !!(mode !== 'idle' || nAlive > 0 || wiperBusy() || heapDirty || dirty || ptr);

  // ---------------------------------------------------------------- frame
  function draw() {
    if (!gl || !ready || ctxLost) return; const g = geom(), B = lin(boardC), C1 = lin(whiteC), C2 = lin(chalk2C);
    if (heapDirty) uploadHeap();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, tw, th); gl.disable(gl.BLEND);
    const P = progs.main, u = P.u; gl.useProgram(P.p);
    bindTex(0, tex.field, u.u_field); bindTex(1, tex.slate, u.u_slate); bindTex(2, tex.wipe, u.u_wipe); bindTex(3, tex.heap, u.u_heap);
    gl.uniform2f(u.u_res, tw, th); gl.uniform2f(u.u_size, W, H); gl.uniform3f(u.u_board, B[0], B[1], B[2]); gl.uniform3f(u.u_chalk, C1[0], C1[1], C1[2]); gl.uniform3f(u.u_chalk2, C2[0], C2[1], C2[2]);
    gl.uniform1f(u.u_fresh, clamp((+o.fresh) / 100, 0, 1)); gl.uniform1f(u.u_w, mode === 'write' ? writeP * (1 + G.dl + 0.03) : 0); gl.uniform1f(u.u_wdl, G.dl); gl.uniform1f(u.u_fade, fadeV); gl.uniform1f(u.u_ledge, g.hasL ? 1 : 0);
    gl.uniform4f(u.u_L, g.Hb, g.Ld, g.Lf, g.wall);
    const t = clamp(wp.held, 0, 1), m = t * t * (3 - 2 * t), ww2 = mixf(rest.w, foot.w, m), hh2 = mixf(rest.h, foot.h, m);
    gl.uniform4f(u.u_wp, wp.x, wp.y, ww2, hh2); gl.uniform4f(u.u_wq, m, clamp(wp.held * 1.4, 0, 1), wp.tilt, wp.hover);
    gl.uniform4f(u.u_stA, stubs.A[0], stubs.A[1], stubs.A[2], stubs.A[3]); gl.uniform4f(u.u_stB, stubs.B[0], stubs.B[1], stubs.B[2], stubs.B[3]); gl.uniform4f(u.u_stR, -0.03, 0.06, 0, 0);
    gl.uniform4f(u.u_hp, NC, colW, hCap, g.yb);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (nAlive > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, gp);
      gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      const Q = progs.grain; gl.useProgram(Q.p); gl.uniform2f(Q.u.u_size, W, H); gl.uniform1f(Q.u.u_k, k); gl.uniform3f(Q.u.u_chalk, C1[0], C1[1], C1[2]); gl.uniform3f(Q.u.u_chalk2, C2[0], C2[1], C2[2]);
      gl.bindVertexArray(vao); gl.drawArrays(gl.POINTS, 0, GRAINS); gl.bindVertexArray(null); gl.disable(gl.BLEND);
    }
    dirty = false;
  }
  function wake() { if (!raf && !dead && visible) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (dead) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    if (ready) { stepMode(dt, now); stepWiper(dt); stepGrains(dt, now); if (nAlive || heapDirty) { if (relaxHeap()) heapDirty = true; } draw(); }
    if (activeNow() || nAlive) raf = requestAnimationFrame(tick);
    else if (ready) { dirty = true; draw(); }
  }

  // ---------------------------------------------------------------- building
  async function fontReady(text) {
    if (!document.fonts || !document.fonts.load || document.fonts.check(FACE, text || 'A')) return;
    let t = 0; const timeout = new Promise((res) => { t = setTimeout(() => res('late'), 1600); }), loads = document.fonts.load(FACE, text || 'A');
    try { if (await Promise.race([loads, timeout]) === 'late') loads.then(() => { if (!dead) rebuild(false); }, () => {}); } catch { /* fallback face */ }
    clearTimeout(t);
  }
  function makeFlat() {
    if (flat) flat.remove(); flat = document.createElement('div'); flat.className = 'mt-chalk-dust__flat'; flat.setAttribute('aria-hidden', 'true');
    const p = document.createElement('div'); words.forEach((w, i) => { if (i) p.append(' '); const e = document.createElement(w.y ? 'b' : 'span'); e.textContent = w.s; p.append(e); }); flat.append(p); root.append(flat);
  }
  async function build(id, first) {
    if (!W || !H || !titleEl) return;
    rawText = titleEl.textContent || ''; words = parseWords(rawText); titleEl.setAttribute('aria-label', words.map((w) => w.s).join(' ')); readStyle();
    if (!words.length) words = [{ s: '·', y: false }];
    await fontReady(words.map((w) => w.s).join(''));
    if (dead || id !== buildId) return;
    if (!gl && !ctxLost && !initGL()) { root.setAttribute('data-flat', ''); makeFlat(); return; }
    if (!gl) return;
    if (!programsDone()) { await new Promise((res) => { const w = () => { if (dead || programsDone()) res(); else setTimeout(w, 12); }; w(); }); if (dead || id !== buildId) return; }
    if (!progs.main.u && !verify()) { root.setAttribute('data-flat', ''); makeFlat(); return; }
    dpr = Math.min(2, window.devicePixelRatio || 1); k = Math.max(0.6, Math.min(dpr, Math.sqrt(3.4e6 / Math.max(1, W * H))));
    const ntw = Math.max(2, Math.round(W * k)), nth = Math.max(2, Math.round(H * k)); const resized = ntw !== tw || nth !== th || !tex.mask;
    tw = ntw; th = nth; cv.width = tw; cv.height = th;
    const g = placeObjects(); layout = doLayout(g); if (!layout) return;
    G = { dl: 1.1 / ((layout.glyphs.length || 1) + 0.2) }; placeObjects();
    if (resized) { resetHeap(); sizeTextures(); }
    mask.width = tw; mask.height = th; mctx.fillStyle = '#000'; mctx.fillRect(0, 0, tw, th); paint(mctx, layout, k);
    // the ink grid: what is left on the board, cell by cell, so wiping can hand it to grains
    scanInk(layout); const d = sctx.getImageData(0, 0, gw, gh).data; amt0 = new Float32Array(gw * gh); amt = new Float32Array(gw * gh); yel0 = new Float32Array(gw * gh); totalAmt = 0;
    for (let i = 0; i < gw * gh; i++) { const r = d[i * 4] / 255, gg = d[i * 4 + 1] / 255, a = clamp(r + gg, 0, 1); amt0[i] = a; amt[i] = a; yel0[i] = a > 0.02 ? gg / (r + gg) : 0; totalAmt += a; }
    perUnit = GRAIN_TOTAL / Math.max(1, totalAmt);
    bake(); runField();
    ready = true; flat && flat.remove(); flat = null; root.removeAttribute('data-flat');
    wp.x = rest.x; wp.y = rest.y; goal.x = rest.x; goal.y = rest.y; wp.held = goal.held = 0; nAlive = 0; gp.fill(0); heapDirty = true; stamp = null; mode = 'idle'; fadeV = 0; fadeTo = 0; wiped = false; cleaned = false;
    const animate = (first || !started) && !reduce.matches; started = true;
    if (animate) { clearWipe(1); mode = 'idle'; needWrite = true; } else { clearWipe(0); needWrite = false; }
    dirty = true; if (needWrite && visible) { needWrite = false; startWrite(true); } wake(); draw();
  }
  function rebuild(first = false) { const id = ++buildId; build(id, first); }
  const ro = new ResizeObserver((entries) => {
    const b = boxOf(root); if (b.w < 8 || b.h < 8) return;
    const e = entries[entries.length - 1], bs = e && e.contentBoxSize && e.contentBoxSize[0];
    const nw = Math.round(bs ? bs.inlineSize : b.w), nh = Math.round(bs ? bs.blockSize : b.h); if (nw === W && nh === H) return;
    const firstTime = !W; W = nw; H = nh; clearTimeout(sizeT);
    if (firstTime) rebuild(true); else sizeT = setTimeout(() => rebuild(false), 110);
  });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) { if (needWrite && ready) { needWrite = false; startWrite(true); } dirty = true; wake(); } });

  // ---------------------------------------------------------------- pointer and keys
  function local(e) { const r = root.getBoundingClientRect(), sx = r.width ? root.offsetWidth / r.width : 1, sy = r.height ? root.offsetHeight / r.height : 1; return [(e.clientX - r.left) * sx, (e.clientY - r.top) * sy]; }
  const overWiper = (x, y) => wp.held < 0.2 && Math.abs(x - wp.x) < rest.w / 2 + 6 && Math.abs(y - wp.y) < rest.h / 2 + 8;
  function onDown(e) {
    if (e.button > 0 || !ready || mode === 'write' || mode === 'approach' || mode === 'sweep') return; const [x, y] = local(e);
    ptr = { id: e.pointerId, x0: x, y0: y, x, y, manual: false, grabbed: overWiper(x, y), t0: performance.now() }; writeAt = 0;
    if (reduce.matches) return;
    if (ptr.grabbed) { beginManual(x, y, true); }
    try { root.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    wake();
  }
  function beginManual(x, y, grabbed) {
    ptr.manual = true; mode = 'manual'; stampOn = true; stamp = null; off = grabbed ? { x: wp.x - x, y: wp.y - y } : { x: 0, y: 0 }; root.setAttribute('data-grab', ''); goal.held = 1; goal.w = 24; writeAt = 0;
  }
  function onMove(e) {
    const [x, y] = local(e);
    if (ptr && e.pointerId === ptr.id) {
      ptr.x = x; ptr.y = y;
      if (!ptr.manual && Math.hypot(x - ptr.x0, y - ptr.y0) > 9 && !reduce.matches) beginManual(x, y, false);
      if (ptr.manual) { off.x *= 0.92; off.y *= 0.92; goal.x = x + off.x; goal.y = y + off.y; wake(); }
    } else if (!e.buttons) {
      const over = ready && overWiper(x, y); if (over !== hoverOn) { hoverOn = over; if (over) root.setAttribute('data-over', 'wiper'); else root.removeAttribute('data-over'); wake(); }
    }
  }
  function onUp(e) {
    if (!ptr || e.pointerId !== ptr.id) return; const p2 = ptr; ptr = null;
    try { root.releasePointerCapture(e.pointerId); } catch { /* none */ }
    if (p2.manual) { release(performance.now()); wake(); }
    else if (!p2.grabbed || reduce.matches) wipeNow();
    else { mode = 'idle'; }
  }
  const onCancel = (e) => { if (ptr && e.pointerId === ptr.id) { const m = ptr.manual; ptr = null; root.removeAttribute('data-grab'); if (m) release(performance.now()); wake(); } };
  const onLeave = () => { if (hoverOn) { hoverOn = false; root.removeAttribute('data-over'); wake(); } };
  const onClick = (e) => { if (e.detail === 0) wipeNow(); };
  const onLost = (e) => { e.preventDefault(); ctxLost = true; ready = false; };
  const onRestored = () => { ctxLost = false; gl = null; tex = {}; fbo = {}; progs = null; bakedFor = ''; tw = th = 0; rebuild(false); };
  const onReduce = () => { dirty = true; wake(); };
  root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onCancel); root.addEventListener('pointerleave', onLeave);
  keyBtn.addEventListener('click', onClick); cv.addEventListener('webglcontextlost', onLost); cv.addEventListener('webglcontextrestored', onRestored); reduce.addEventListener('change', onReduce);
  ro.observe(root); io.observe(root);

  return {
    update(next) {
      o = { ...o, ...next }; if (!titleEl) return;
      const before = chalk2C.join() + boardC.join(); readStyle();
      if (W) { placeObjects(); if (mode === 'idle' && wp.held < 0.02) { wp.x = goal.x = rest.x; wp.y = goal.y = rest.y; } }
      if (next && next.board && next.board !== lastBoard) { lastBoard = next.board; if (BOARDS[next.board]) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { slate: BOARDS[next.board] }, own: true } })); }
      if ((titleEl.textContent || '') !== rawText) { rebuild(true); return; }
      if (ready) { dirty = true; if (before !== chalk2C.join() + boardC.join() || next) wake(); }
    },
    replay() { if (!ready) { needWrite = true; return; } if (mode === 'write') return; clearWipe(1); amt && amt0 && amt.set(amt0); nAlive = 0; gp.fill(0); if (reduce.matches) { clearWipe(0); dirty = true; wake(); return; } startWrite(true); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); raf = 0; clearTimeout(sizeT); ro.disconnect(); io.disconnect(); buildId++;
      root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onCancel); root.removeEventListener('pointerleave', onLeave);
      keyBtn.removeEventListener('click', onClick); cv.removeEventListener('webglcontextlost', onLost); cv.removeEventListener('webglcontextrestored', onRestored); reduce.removeEventListener('change', onReduce);
      if (gl) { freeTex(); for (const p of Object.values(progs || {})) if (p) gl.deleteProgram(p.p); if (vbo) gl.deleteBuffer(vbo); if (vao) gl.deleteVertexArray(vao); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      gl = null; for (const p of [probeOwn, probePage, probeChalk, probeAccent]) p.remove(); cv.remove(); if (flat) flat.remove();
      root.removeAttribute('data-flat'); root.removeAttribute('data-over'); root.removeAttribute('data-grab'); titleEl && titleEl.removeAttribute('aria-label');
    },
  };
}
