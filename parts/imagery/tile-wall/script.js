// A wall of glazed tiles without end. One pass on the graphics chip draws all of it: every tile is a cushion with a rolled edge that mirrors one big window
// from the upper left at its own small angle, so the reflection breaks into a different piece on every tile and runs over the glaze while the wall moves.
// The layout is a plan, not a picture: columns of pictures (3 x 3, 4 x 3 or 3 x 4 tiles) between plain tiles, worked out from a hash, so it never repeats.
// Pictures are packed into one sheet; the wall glides from picture to picture, and a press turns every tile over, from the pressed one outwards.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ez = (x) => { x = clamp(x, 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); };
const mod = (a, n) => ((a % n) + n) % n;
const hash = (n, s = 0) => { let h = Math.imul((n | 0) + 7919 + s * 104729, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const TYPES = [[3, 3], [4, 3], [3, 4]];                  // picture blocks: A square, B wide, C tall (tiles)
const SETS = { 'Cobalt, ochre, white': ['#1E3FA8', '#C98A1E', '#E4EADF'], 'Rust, sage, bone': ['#A8452B', '#7F9170', '#E8E1D0'], Cobalt: ['#1E3FA8'], Ochre: ['#C98A1E'], White: ['#E4EADF'] };
const FLIP = 420, GAP = 35;                                // ms for one tile to turn, ms between two rings

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D sheet, big;
uniform vec4 geo, fp, lg, fl, oRect, oCrop, foc;   // geo: view, tile, dpr; fp: fraction, sheet size; lg: gloss, zoom, scale, camera; fl: flip clocks
uniform vec2 res, wsz;
uniform ivec4 bs, og;
uniform ivec2 oks;
uniform ivec4 lat[3], col[64], poolIdx[24];
uniform vec4 pc[32], pi[32];
uniform vec3 tint[3], wc, e1, e2, L0;
uniform float oGrow, focOn, bigOn;
out vec4 o;
const float PI = 3.14159265;
const vec3 AMB = vec3(.36, .385, .44), LC = vec3(1., .93, .82);
uint ih(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
uint h2(ivec2 p, uint s) { return ih(uint(p.x & 0xFFFFFF) * 0x9E3779B1u + ih(uint(p.y & 0xFFFFFF) * 0x85EBCA6Bu + s)); }
float u01(uint h) { return float(h >> 8) * (1. / 16777216.); }
int fd(int a, int n) { return int(floor((float(a) + .5) / float(n))); }
float ez(float x) { x = clamp(x, 0., 1.); return x * x * x * (x * (x * 6. - 15.) + 10.); }
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec3 knee(vec3 c) { const float k = .74; vec3 v = max(c - k, 0.); return min(c, k) + (1. - k) * (1. - exp(-v / (1. - k))); }

// ---- one tile: a cushion with a rolled edge, edges a little off the straight
struct Tile { float hs, rc, rr, Hr, Hd, rough, tone; vec4 c, a, p; vec2 tilt; vec3 pin; };
Tile mkTile(ivec2 ij, uint salt, float S) {
  uint h = h2(ij, salt); Tile t; t.hs = S * .5;
  vec4 r1 = vec4(u01(ih(h + 1u)), u01(ih(h + 2u)), u01(ih(h + 3u)), u01(ih(h + 4u)));
  vec4 r2 = vec4(u01(ih(h + 5u)), u01(ih(h + 6u)), u01(ih(h + 7u)), u01(ih(h + 8u)));
  vec4 r3 = vec4(u01(ih(h + 9u)), u01(ih(h + 10u)), u01(ih(h + 11u)), u01(ih(h + 12u)));
  vec4 r4 = vec4(u01(ih(h + 13u)), u01(ih(h + 14u)), u01(ih(h + 15u)), u01(ih(h + 16u)));
  t.c = (r1 - .5) * (.0115 * S); t.a = r2 * (.0078 * S); t.p = r3 * 6.2831;
  t.rc = S * (.045 + .03 * r4.x); t.rr = S * .075; t.Hr = t.rr * .5; t.Hd = t.hs * (.15 + .1 * u01(ih(h + 23u)));
  t.tilt = vec2(r4.y + r4.z - 1., r4.w + u01(ih(h + 17u)) - 1.) * .3;
  t.rough = .8 + .6 * u01(ih(h + 18u)); t.tone = (u01(ih(h + 19u)) - .5) * 2.;
  float pn = u01(ih(h + 20u)) < .1 ? 1. : 0.;
  t.pin = vec3((vec2(u01(ih(h + 21u)), u01(ih(h + 22u))) - .5) * S * .7, pn);
  return t;
}
float sdTile(vec2 q, Tile t, out vec2 g) {
  float ty = q.y / t.hs, tx = q.x / t.hs;
  float hx = t.hs + (q.x > 0. ? t.c.y + t.a.y * sin(ty * 2.1 + t.p.y) : t.c.x + t.a.x * sin(ty * 2.1 + t.p.x));
  float hy = t.hs + (q.y > 0. ? t.c.w + t.a.w * sin(tx * 2.1 + t.p.w) : t.c.z + t.a.z * sin(tx * 2.1 + t.p.z));
  vec2 b = vec2(hx, hy) - t.rc, d2 = abs(q) - b, s = sign(q);
  float d = length(max(d2, 0.)) + min(max(d2.x, d2.y), 0.) - t.rc;
  g = (d2.x > 0. || d2.y > 0.) ? normalize(max(d2, 1e-4)) * s : (d2.x > d2.y ? vec2(s.x, 0.) : vec2(0., s.y));
  return d;
}
vec3 normalAt(vec2 q, Tile t) {
  vec2 g; float d = sdTile(q, t, g);
  float x = clamp(max(-d, 0.) / t.rr, 0., 1.);
  float dr = 2. * t.Hr * (1. - x) / t.rr;
  vec2 X = clamp(q / t.hs, -1., 1.);
  vec2 dome = -2. * t.Hd / t.hs * vec2(X.x * (1. - X.y * X.y), X.y * (1. - X.x * X.x));
  return normalize(vec3(-(-dr * g + dome + t.tilt), 1.));
}

// ---- the window: panes, a cross of bars, a dark frame, and a dim room around it
vec3 winEnv(vec3 R, vec3 P, float w) {
  float dn = dot(R, L0);
  vec3 rm = vec3(1., .96, .9) * (.03 + .10 * smoothstep(-.2, .9, dn));
  if (dn < .05) return rm;
  float t = dot(wc - P, L0) / dn;
  vec3 H = P + R * t - wc;
  vec2 uv = vec2(dot(H, e1) / wsz.x, dot(H, e2) / wsz.y), a = abs(uv);
  float m = max(a.x, a.y), outer = smoothstep(w, -w, m - .5), pane = smoothstep(w, -w, m - .44);
  pane *= 1. - max(smoothstep(w, -w, a.x - .028), smoothstep(w, -w, abs(uv.y + .1) - .028));
  vec3 sky = mix(vec3(.88, .94, 1.12) * 14., vec3(1., .95, .85) * 8.5, smoothstep(-.4, .5, uv.y));
  return mix(mix(rm, vec3(.05, .045, .04), outer), sky, pane * outer);
}
vec3 lampLight(vec3 n, vec3 P) {
  vec3 d = wc - P; float l = length(d);
  float att = 1. / (1. + .4 * pow(l / (lg.z * 1.2), 2.));
  return LC * (clamp((dot(n, d / l) + .15) / 1.15, 0., 1.) * att * .95);
}

// ---- where a tile belongs: block, picture, crop
struct Blk { bool isPic; int pic, type, k, s, bx, by, bw, bh, cidx; vec4 crop; };
vec4 cropFor(int pic, int type, int k, int s) {
  vec4 inf = pi[pic]; float asp = inf.z, ab = type == 1 ? 1.33333 : (type == 0 ? 1. : .75);
  vec2 cs = asp > ab ? vec2(ab / asp, 1.) : vec2(1., asp / ab);
  uint hz = h2(ivec2(k, s), 11u);
  cs /= 1. + lg.y * u01(hz);
  vec2 cen = mix(vec2(.5), inf.xy, .8) + (vec2(u01(ih(hz + 1u)), u01(ih(hz + 2u))) - .5) * (1. - cs) * .7;
  return vec4(clamp(cen - cs * .5, vec2(0.), 1. - cs), cs);
}
Blk blkOf(ivec4 cd, ivec2 ij) {
  Blk b; int type = cd.z & 3; b.type = type; b.cidx = cd.z >> 2; b.k = cd.x;
  b.bw = type == 1 ? 4 : 3; b.bh = type == 2 ? 4 : 3;
  int H = b.bh + 1, jj = ij.y - cd.w; b.s = fd(jj, H); int r = jj - b.s * H;
  b.isPic = cd.y >= 1 && r < b.bh; b.bx = cd.y - 1; b.by = r; b.pic = -1; b.crop = vec4(0., 0., 1., 1.);
  if (b.isPic) {
    int n = lat[type].w;
    if (n > 0) { int v = lat[type].x * b.k + lat[type].y * b.s, slot = v - n * fd(v, n); b.pic = poolIdx[type * 8 + (slot >> 2)][slot & 3]; }
    if (b.pic >= 0) b.crop = cropFor(b.pic, type, b.k, b.s);
  }
  return b;
}
vec3 pict(int pic, vec4 crop, vec2 b01, vec2 sz) {
  vec4 r = pc[pic]; vec2 f = clamp(crop.xy + b01 * crop.zw, 0., 1.), hp = 1.5 / fp.zw;
  vec2 uv = clamp(r.xy + f * r.zw, r.xy + hp, r.xy + r.zw - hp);
  return textureGrad(sheet, uv, vec2(crop.z * r.z / (sz.x * geo.w), 0.), vec2(0., crop.w * r.w / (sz.y * geo.w))).rgb;
}
vec4 gCrop;
vec3 frontAlb(Blk b, Tile t, vec2 q) {
  vec3 pl = tint[b.cidx] * (1. + vec3(.035, -.02, .02) * t.tone);
  if (!b.isPic || b.pic < 0 || pi[b.pic].w <= 0.) return pl;
  vec2 b01 = (vec2(float(b.bx), float(b.by)) + q / geo.z + .5) / vec2(float(b.bw), float(b.bh));
  return mix(pl, pict(b.pic, b.crop, b01, vec2(float(b.bw), float(b.bh)) * geo.z) * .975 + .01, pi[b.pic].w);
}
// the back of a tile: the opened picture grows from the block that was pressed to the whole wall
vec3 backAlb(vec2 center, vec2 pt) {
  vec3 pl = tint[2];
  if (og.z < 0 || fl.w < .5) return pl;
  vec4 R = mix(oRect, vec4(0., 0., geo.xy), oGrow), cs = mix(gCrop, oCrop, oGrow);
  if (any(lessThan(center, R.xy - geo.z * .5)) || any(greaterThan(center, R.xy + R.zw + geo.z * .5))) return pl;
  vec2 b01 = (pt - R.xy) / R.zw;
  vec3 c = (bigOn > .5 ? textureGrad(big, clamp(cs.xy + b01 * cs.zw, 0., 1.), vec2(cs.z / (R.z * geo.w), 0.), vec2(0., cs.w / (R.w * geo.w))).rgb : pict(og.z, cs, b01, R.zw)) * .975 + .01;
  return mix(pl, c, pi[og.z].w);
}

// ---- light on a glazed face: dull fill, one warm lamp, and the window mirrored four times a pixel
vec3 shadeFace(vec2 q, Tile t, vec3 alb, vec3 P, mat3 M, float side) {
  vec2 gg; float d = sdTile(q, t, gg), tin = max(-d, 0.), dpr = geo.w;
  float pool = 1. - smoothstep(0., t.rr * 2.8, tin);
  alb = pow(alb, vec3(1. + .55 * pool)) * (1. - .09 * pool);
  float rp = .55 + .0035 * t.hs, pr = length(q - t.pin.xy);
  float pin = t.pin.z * clamp((rp - pr) * dpr + .5, 0., 1.), ring = t.pin.z * clamp((rp + .8 - pr) * dpr, 0., 1.) * (1. - pin);
  alb *= 1. - .75 * pin;
  vec3 V = normalize(vec3(0., 0., lg.w) - P);
  vec3 nl = normalAt(q, t); if (side < 0.) nl = vec3(-nl.x, nl.y, -nl.z);
  vec3 n = M * nl;
  vec3 c = alb * (AMB + lampLight(n, P)) + vec3(.06, .055, .05) * ring;
  float sw = mix(.16, .014, lg.x) * t.rough, sum = 0.; vec3 sp = vec3(0.);
  const vec2 OFF[4] = vec2[4](vec2(.125, .375), vec2(-.375, .125), vec2(-.125, -.375), vec2(.375, -.125));
  for (int i = 0; i < 4; i++) {
    vec3 ns = normalAt(q + OFF[i] / dpr, t); if (side < 0.) ns = vec3(-ns.x, ns.y, -ns.z); ns = M * ns;
    float cs = clamp(dot(ns, V), 0., 1.);
    sp += (.045 + .955 * pow(1. - cs, 5.)) * winEnv(reflect(-V, ns), P, sw);
  }
  float c0 = clamp(dot(n, V), 0., 1.);
  vec3 so = (.04 + .96 * pow(1. - c0, 5.)) * winEnv(reflect(-V, n), P, .34);
  return c + sp * .25 * (.3 + .7 * lg.x) * (1. - .9 * pin) + so * (.03 + .14 * lg.x);
}

// ---- the grout: dark, a little sandy, a little deeper beside the tile edge
vec3 grout(vec2 loc, ivec2 ij, float G, float d, vec3 P) {
  vec2 g1 = floor(loc * 1.4), g2 = floor(loc / 2.7);
  float n1 = u01(h2(ij * 64 + ivec2(g1), 5u)), n2 = u01(h2(ij * 37 + ivec2(g2), 6u));
  vec3 alb = vec3(.0080, .0069, .0044) * (.55 + .9 * (.6 * n1 + .4 * n2)) + vec3(.04, .030, .018) * step(.982, n1);
  return alb * (AMB + lampLight(vec3(0., 0., 1.), P)) * (.5 + .5 * (1. - exp(-max(d, 0.) / (G * .4))));
}
vec3 staticTile(Blk b, ivec2 ij, vec2 loc, vec2 p, vec2 cC, float G, float S, bool back) {
  vec3 P = vec3(p - geo.xy * .5, 0.); vec2 gq;
  Tile t = mkTile(ij, back ? 2u : 1u, S); float d = sdTile(loc, t, gq);
  vec3 gr = grout(loc, ij, G, d, P);
  float m = clamp(.5 - d * geo.w, 0., 1.);
  if (m <= 0.) return gr;
  vec3 alb = back ? backAlb(cC, p) : frontAlb(b, t, loc);
  return mix(gr, shadeFace(loc, t, alb, P, mat3(1.), 1.), m);
}
// a tile in the air: a thin slab turning about its vertical middle, seen from the camera in front of the wall
vec3 flipTile(Blk b, ivec2 ij, vec2 cC, vec2 p, vec3 bed, float phi, float S) {
  float T = geo.z, th = T * .075, cf = cos(phi), sf = sin(phi);
  vec3 cam = vec3(geo.xy * .5 - cC, lg.w);
  vec3 Dd = vec3(p - cC, 0.) - cam, O = cam + vec3(0., 0., th * .5);
  vec3 Ol = vec3(O.x * cf - O.z * sf, O.y, O.x * sf + O.z * cf), Dl = vec3(Dd.x * cf - Dd.z * sf, Dd.y, Dd.x * sf + Dd.z * cf) + vec3(1e-5);
  vec3 hb = vec3(S * .5 + .6, S * .5 + .6, th * .5), iv = 1. / Dl;
  vec3 t0 = (-hb - Ol) * iv, t1 = (hb - Ol) * iv, tmin = min(t0, t1), tmax = max(t0, t1);
  float tn = max(max(tmin.x, tmin.y), tmin.z), tf = min(min(tmax.x, tmax.y), tmax.z);
  vec2 al = abs(p - cC);
  bed = mix(vec3(.15, .12, .085) * (AMB * .9 + lampLight(vec3(0., 0., 1.), vec3(p - geo.xy * .5, 0.)) * .5) * (.55 + .4 * (1. - max(al.x, al.y) / (T * .5))), bed, smoothstep(S * .5 - 1., S * .5 + 1., max(al.x, al.y)));
  if (tn > tf || tf < 0.) return bed;
  vec3 hp = Ol + Dl * tn; mat3 M = mat3(cf, 0., -sf, 0., 1., 0., sf, 0., cf);
  vec3 Pw = vec3(hp.x * cf + hp.z * sf, hp.y, -hp.x * sf + hp.z * cf - th * .5);
  vec3 P3 = vec3(cC + Pw.xy - geo.xy * .5, Pw.z);
  if (tmin.z >= tmin.x && tmin.z >= tmin.y) {
    bool fr = hp.z > 0.; vec2 q = fr ? hp.xy : vec2(-hp.x, hp.y), gq;
    Tile t = mkTile(ij, fr ? 1u : 2u, S); float d = sdTile(q, t, gq);
    float m = clamp(.5 - d / ((1. + 1.6 * abs(sf)) / geo.w), 0., 1.);
    if (m <= 0.) return bed;
    vec3 alb = fr ? frontAlb(b, t, q) : backAlb(cC, cC + q);
    return mix(bed, shadeFace(q, t, alb, P3, M, fr ? 1. : -1.), m);
  }
  vec3 nl = tmin.x > tmin.y ? vec3(-sign(Dl.x), 0., 0.) : vec3(0., -sign(Dl.y), 0.);
  float lip = smoothstep(.62, .9, abs(hp.z) / (th * .5));
  vec3 alb = mix(vec3(.62, .48, .31), hp.z > 0. ? tint[b.cidx] : tint[2], lip * .9) * (.6 + .4 * smoothstep(-th * .5, th * .5, hp.z));
  return alb * (AMB * .8 + lampLight(M * nl, P3));
}
float phiOf(ivec2 t) {
  if (fl.w > 1.5) return PI;
  float d = floor(length(vec2(t - og.xy)) + .5) * ${GAP}.;
  float a = PI * ez((fl.x - d) / ${FLIP}.);
  if (fl.y >= 0.) a = PI * ez((fl.z - d) / ${FLIP}.) * (1. - ez((fl.y - d) / ${FLIP}.));
  return a;
}
float rectSd(vec2 pb, vec2 hf) { vec2 dq = abs(pb) - hf; return length(max(dq, 0.)) + min(max(dq.x, dq.y), 0.); }

void main() {
  float T = geo.z, dpr = geo.w;
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / dpr;
  vec2 rel = fp.xy + (p - geo.xy * .5) / T;
  ivec2 cell = ivec2(floor(rel));
  vec2 loc = (rel - vec2(cell) - .5) * T, cC = p - loc;
  ivec4 cd = col[clamp(cell.x - bs.z, 0, 63)];
  ivec2 ij = bs.xy + cell;
  float G = clamp(T * .0463, 1.1, 8.), S = T - G;
  Blk b = blkOf(cd, ij);
  float phi = 0.;
  if (fl.w > .5) { gCrop = og.z >= 0 ? cropFor(og.z, og.w, oks.x, oks.y) : vec4(0., 0., 1., 1.); phi = phiOf(ij); }
  vec3 c;
  if (phi > .004 && phi < PI - .004) {
    c = flipTile(b, ij, cC, p, grout(loc, ij, G, 0., vec3(p - geo.xy * .5, 0.)), phi, S);
  } else c = staticTile(b, ij, loc, p, cC, G, S, phi >= PI - .004);
  // the keyboard frame: a raised bar of glaze round the picture, with its shadow falling to the lower right
  if (focOn > .001) {
    vec2 pb = (rel - (foc.xy + foc.zw * .5)) * T, hf = foc.zw * T * .5;
    float bw = max(2.3, G * .7), dd = rectSd(pb, hf), dd2 = rectSd(pb - vec2(2.4, 3.), hf);
    c *= 1. - exp(-max(abs(dd2) - bw, 0.) / (bw * 1.7)) * .42 * focOn;
    float cov = clamp((bw - abs(dd)) * dpr + .5, 0., 1.) * focOn;
    if (cov > 0.) {
      vec2 dq = abs(pb) - hf, s = sign(pb), gd = (dq.x > 0. || dq.y > 0.) ? normalize(max(dq, 1e-4)) * s : (dq.x > dq.y ? vec2(s.x, 0.) : vec2(0., s.y));
      float u = clamp(dd / bw, -1., 1.);
      vec3 nb = normalize(vec3(gd * u * .9, sqrt(max(1. - u * u, .08)))), P = vec3(p - geo.xy * .5, 0.), V = normalize(vec3(0., 0., lg.w) - P);
      vec3 bc = vec3(.80, .74, .60) * (AMB + lampLight(nb, P)) + (.05 + .5 * pow(1. - clamp(dot(nb, V), 0., 1.), 5.)) * winEnv(reflect(-V, nb), P, .05);
      c = mix(c, bc, cov);
    }
  }
  c = knee(c * .86);
  float dn = u01(ih(uint(gl_FragCoord.x) + uint(gl_FragCoord.y) * 4099u)) - .5;
  o = vec4(srgb(c) + dn / 255., 1.);
}`;

export function mount(root, options = {}) {
  let o = { tiles: 'Cobalt, ochre, white', size: 108, gloss: 72, ...options };
  const off = new AbortController(), on = (t, n, f, x) => t.addEventListener(n, f, { signal: off.signal, ...x });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-tile-wall__view' });
  canvas.setAttribute('aria-hidden', 'true');
  const hands = Object.assign(document.createElement('div'), { className: 'mt-tile-wall__hands' });
  root.append(canvas, hands);
  const live = root.querySelector('.mt-tile-wall__live');
  const libEls = [...root.querySelectorAll('.mt-tile-wall__lib img')];
  const slugOf = (s) => (/\/assets\/pictures\/([a-z0-9-]+?)(?:-800)?\.webp/.exec(s || '') || [])[1];
  const libBy = {}; for (const e of libEls) { const [w, h] = e.dataset.size.split('x').map(Number), [fx, fy] = e.dataset.focus.split(',').map(Number); libBy[slugOf(e.src)] = { alt: e.alt, w, h, fx, fy, src: e.src }; }

  // ---- state
  let gl = null, prog = null, U = {}, buf = null, tex = null, W = 0, H = 0, dpr = 1, cw = 0, ch = 0, T = 100;
  let dead = false, seen = false, ready = false, broken = false, raf = 0, started = false, gen = 0, kbd = false, hasFocus = false, mips = false;
  let pics = [], pools = [[], [], []], lat = [{ a: 0, b: 0, n: 0 }, { a: 0, b: 0, n: 0 }, { a: 0, b: 0, n: 0 }], solo = false, sig = '', atlas = null, upq = [];
  let big = { pic: -1, img: null, ready: false, up: false, tex: null }, pos = { x: 2.5, y: 1.5 }, glide = null, drag = null, op = null, tints = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], focusKey = null, cur = null, last = 0;
  const pcData = new Float32Array(128), piData = new Float32Array(128), colData = new Int32Array(256), poolData = new Int32Array(96);
  const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: false }), pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  pen.canvas.width = pen.canvas.height = 1;

  // ---- colours of the plain tiles
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const rgbOf = (css) => { if (!css) return null; pen.clearRect(0, 0, 1, 1); pen.fillStyle = '#000'; pen.fillStyle = css; pen.fillRect(0, 0, 1, 1); const d = pen.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]].map((v) => lin(v / 255)); };
  function readTints() {
    const def = SETS['Cobalt, ochre, white'].map(rgbOf);
    let set = null;
    if (o.tiles === 'From the page') {
      const cs = getComputedStyle(root), tok = ['--mt-accent', '--mt-surface', '--mt-bg'].map((k) => rgbOf(cs.getPropertyValue(k).trim()));
      set = tok.some(Boolean) ? tok.map((c, i) => c || def[i]) : def;
    } else set = (SETS[o.tiles] || SETS['Cobalt, ochre, white']).map(rgbOf);
    tints = [0, 1, 2].map((i) => { const c = set[i % set.length].slice(), l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return l < 0.04 ? c.map((v) => mix(v, 0.1, 0.5)) : c; });
  }

  // ---- the plan: columns of blocks, as a function of two whole numbers
  let G = new Map(), wts = [1, 1, 1];
  const FORCED = { 0: 0, 1: 1, '-1': 2, 2: 2, 3: 1, '-2': 1 }, OFFS = { 0: 0, 1: 1, '-1': 0 };
  function grp(k) {
    let g = G.get(k); if (g) return g;
    let t = FORCED[k]; if (t === undefined) { let r = hash(k, 1) * (wts[0] + wts[1] + wts[2]); t = r < wts[0] ? 0 : r < wts[0] + wts[1] ? 1 : 2; }
    const [w, h] = TYPES[t], Hh = h + 1; let start = 0, colr = 0;
    if (k > 0) { const p = grp(k - 1); start = p.start + p.w + 1; colr = (p.colr + 1 + (hash(k, 3) < 0.4 ? 1 : 0)) % 3; }
    else if (k < 0) { const n = grp(k + 1); start = n.start - (w + 1); colr = (n.colr + 1 + (hash(k, 3) < 0.4 ? 1 : 0)) % 3; }
    g = { k, t, w, h, H: Hh, start, off: OFFS[k] !== undefined ? OFFS[k] : Math.abs(k) <= 3 ? (hash(k, 2) < 0.5 ? 0 : 1) : Math.floor(hash(k, 2) * Hh), colr }; G.set(k, g); return g;
  }
  function kAt(i) { let k = Math.floor(i / 4.5); while (grp(k).start > i) k--; while (grp(k + 1).start <= i) k++; return k; }
  const picOf = (t, k, s) => { const L = pools[t], l = lat[t]; return L.length ? L[mod(l.a * k + l.b * s, L.length)] : -1; };
  function blk(k, s) { const g = grp(k); return { k, s, t: g.t, x: g.start + 1, y: g.off + s * g.H, w: g.w, h: g.h, pic: picOf(g.t, k, s), key: `${k},${s}`, get cx() { return this.x + this.w / 2; }, get cy() { return this.y + this.h / 2; } }; }
  function blockAt(i, j) {
    const k = kAt(i), g = grp(k); if (i - g.start < 1) return null;
    const jj = j - g.off, s = Math.floor(jj / g.H); return jj - s * g.H >= g.h ? null : blk(k, s);
  }
  function near(x, y, ok) {
    let best = null, bd = 1e9; const k0 = kAt(Math.floor(x));
    for (let k = k0 - 3; k <= k0 + 3; k++) { const g = grp(k), s0 = Math.floor((y - g.off) / g.H); for (let s = s0 - 1; s <= s0 + 1; s++) { const b = blk(k, s), d = (b.cx - x) ** 2 + (b.cy - y) ** 2; if (d < bd && (!ok || ok(b))) { bd = d; best = b; } } }
    return best;
  }
  function visible(x0, y0, x1, y1) {
    const out = [], ka = kAt(Math.floor(x0)) - 1, kb = kAt(Math.floor(x1)) + 1;
    for (let k = ka; k <= kb; k++) { const g = grp(k); if (g.start + g.w + 1 < x0 || g.start > x1) continue; for (let s = Math.floor((y0 - g.off) / g.H) - 1; s <= Math.floor((y1 - g.off) / g.H); s++) { const b = blk(k, s); if (b.x + b.w >= x0 && b.x <= x1 && b.y + b.h >= y0 && b.y <= y1) out.push(b); } }
    return out;
  }
  function bestLattice(n) {
    if (n < 2) return { a: 0, b: 0, n };
    let best = { a: 1, b: 1, n }, bs = 1e9;
    for (let a = 1; a < n; a++) for (let b = 1; b < n; b++) { let bad = 0; for (let dk = -4; dk <= 4; dk++) for (let ds = -2; ds <= 2; ds++) if ((dk || ds) && mod(a * dk + b * ds, n) === 0) bad += 1 / (1 + Math.abs(dk) + Math.abs(ds)); if (bad < bs - 1e-9) { bs = bad; best = { a, b, n }; } }
    return best;
  }

  // ---- pictures: the four given ones first, then the library's own, in one sheet
  const loadedImg = (el) => (el.complete && el.naturalWidth ? Promise.resolve() : new Promise((r) => { const f = () => r(); el.addEventListener('load', f, { once: true }); el.addEventListener('error', f, { once: true }); }));
  const givenEls = () => ['image', 'image2', 'image3', 'image4'].map((k) => root.querySelector(`[data-image="${k}"]`)).filter(Boolean);
  const signature = () => givenEls().map((e) => e.currentSrc || e.src).join('|');
  async function plan() {
    const my = ++gen, els = givenEls(); sig = signature();
    await Promise.all(els.map(loadedImg)); if (dead || my !== gen) return;
    const list = [], at = new Map();
    const add = (src, alt, w, h, fx, fy, el) => { if (at.has(src) || list.length >= 30 || !w || !h) return; at.set(src, list.length); list.push({ src, alt, w, h, fx, fy, el, img: null, up: false, t0: 0, fade: 0, rect: null }); };
    for (const el of els) { const src = el.currentSrc || el.src, lb = libBy[slugOf(src)]; add(src, lb?.alt || el.alt || 'Picture', el.naturalWidth, el.naturalHeight, lb?.fx ?? 0.5, lb?.fy ?? 0.45, el); }
    const given = list.length; solo = given <= 1;
    if (!solo) for (const [s, l] of Object.entries(libBy)) add(l.src, l.alt, l.w, l.h, l.fx, l.fy, null);
    if (!list.length) return;
    pics = list;
    // the pools: a block takes a picture that fits its shape
    pools = [[], [], []]; pics.forEach((p, i) => { const a = p.w / p.h; pools[a >= 1.25 ? 1 : a <= 0.8 ? 2 : 0].push(i); });
    const all = pics.map((_, i) => i); for (let t = 0; t < 3; t++) if (!pools[t].length) pools[t] = all.slice();
    wts = pools.map((p) => p.length); G = new Map(); lat = pools.map((p) => bestLattice(p.length));
    // put the given pictures on the first screen
    const cells = [[0, 0], [1, 0], [-1, 0], [1, -1], [2, 0], [-1, -1], [-2, 0], [0, 1], [0, -1], [3, 0], [2, -1], [-1, 1], [1, 1]], taken = [new Set(), new Set(), new Set()];
    for (let u = 0; u < given; u++) for (const [k, s] of cells) {
      const t = grp(k).t, L = pools[t], slot = mod(lat[t].a * k + lat[t].b * s, L.length); if (taken[t].has(slot)) continue;
      const here = L.indexOf(u); if (here < 0 && !(k === 0 && s === 0)) continue;
      if (here >= 0) { L[here] = L[slot]; } L[slot] = u; taken[t].add(slot); break;
    }
    // sheet
    const maxTex = gl ? Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE)) : 2048, n = pics.length, cols = Math.ceil(Math.sqrt(n)), rows = Math.ceil(n / cols), c = Math.floor(Math.min(1536, maxTex / cols) / 8) * 8;
    atlas = { c, cols, rows, AW: cols * c, AH: rows * c };
    upq = []; pics.forEach((p, i) => { const lib = !p.el && c <= 816 ? p.src.replace(/\.webp$/, '-800.webp') : p.src; p.cell = [(i % cols) * c, Math.floor(i / cols) * c]; if (p.el) { p.img = p.el; upq.push(i); } else { const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async'; im.src = lib; im.decode().then(() => { if (my === gen && !dead) { p.img = im; upq.push(i); later(); } }, () => {}); } });
    cv.width = cv.height = c; tex = null; texNew = true;
    pcData.fill(0); piData.fill(0); pics.forEach((p, i) => { piData.set([p.fx, p.fy, p.w / p.h, 0], i * 4); });
    for (let t = 0; t < 3; t++) for (let i = 0; i < 32; i++) poolData[t * 32 + i] = i < pools[t].length ? pools[t][i] : -1;
    if (!started) { const b = blk(0, 0); pos = { x: b.cx, y: b.cy }; } else { const b = near(pos.x, pos.y); pos = { x: b.cx, y: b.cy }; glide = null; op = null; }
    if (gl) { if (!ready) ready = true; setup2(); }
    later(); syncHands(true);
  }
  let texNew = false;
  function setup2() { if (!texNew || !gl) return; texNew = false; if (tex) gl.deleteTexture(tex); tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); const lv = Math.min(6, Math.floor(Math.log2(Math.max(atlas.AW, atlas.AH))) + 1); gl.texStorage2D(gl.TEXTURE_2D, lv, gl.SRGB8_ALPHA8, atlas.AW, atlas.AH); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  function upload(i) {
    const p = pics[i], im = p.img; if (!im || !gl || !tex || p.up) return;
    const iw = im.naturalWidth, ih = im.naturalHeight, c = atlas.c, PAD = 6, sc = (c - 2 * PAD) / Math.max(iw, ih), rw = Math.max(2, Math.round(iw * sc)), rh = Math.max(2, Math.round(ih * sc)), ox = Math.round((c - rw) / 2), oy = Math.round((c - rh) / 2);
    cx.clearRect(0, 0, c, c); cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high'; cx.drawImage(im, ox, oy, rw, rh);
    cx.drawImage(cv, ox, oy, 1, rh, ox - PAD, oy, PAD, rh); cx.drawImage(cv, ox + rw - 1, oy, 1, rh, ox + rw, oy, PAD, rh);
    cx.drawImage(cv, ox - PAD, oy, rw + 2 * PAD, 1, ox - PAD, oy - PAD, rw + 2 * PAD, PAD); cx.drawImage(cv, ox - PAD, oy + rh - 1, rw + 2 * PAD, 1, ox - PAD, oy + rh, rw + 2 * PAD, PAD);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    try { gl.texSubImage2D(gl.TEXTURE_2D, 0, p.cell[0], p.cell[1], c, c, gl.RGBA, gl.UNSIGNED_BYTE, cv); } catch { return; }
    pcData.set([(p.cell[0] + ox) / atlas.AW, (p.cell[1] + oy) / atlas.AH, rw / atlas.AW, rh / atlas.AH], i * 4);
    p.up = true; p.t0 = performance.now(); mips = true;
  }

  // ---- WebGL
  function setupGL() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); if (!gl) return false;
    prog = gl.createProgram(); prog.parts = [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]].map(([ty, src]) => { const s = gl.createShader(ty); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); return s; });
    gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(prog, i).name.replace(/\[0\]$/, ''); U[q] = gl.getUniformLocation(prog, `${q}${/^(col|lat|poolIdx|pc|pi|tint)$/.test(q) ? '[0]' : ''}`); }
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(prog); gl.uniform1i(U.sheet, 0); gl.uniform1i(U.big, 1); return true;
  }
  const tileSize = () => { const m = Math.min(W, H); let t = o.size * clamp(W / 1440, 0.6, 1.25); const cap = m / clamp(mix(3.15, 4.4, (m - 90) / 210), 3.15, 4.4); return Math.max(10, W / 58, Math.min(t, cap)); };
  function measure() {
    const w = root.offsetWidth, h = root.offsetHeight; if (w < 8 || h < 8) return false;
    W = w; H = h; dpr = clamp(devicePixelRatio || 1, 1, 2); if (W * H * dpr * dpr > 5.5e6) dpr = Math.max(1, Math.sqrt(5.5e6 / (W * H)));
    cw = Math.round(W * dpr); ch = Math.round(H * dpr); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    canvas.style.width = `${W}px`; canvas.style.height = `${H}px`; T = tileSize(); return true;
  }
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  function draw() {
    if (!gl || !ready || !tex || !W) return;
    if (mips) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.generateMipmap(gl.TEXTURE_2D); mips = false; }
    const now = performance.now(), ib = Math.floor(pos.x), jb = Math.floor(pos.y), fx = pos.x - ib, fy = pos.y - jb, rmin = Math.floor(fx - W / 2 / T), count = Math.min(64, Math.ceil(W / T) + 3);
    let k = kAt(ib + rmin), g = grp(k);
    for (let n = 0; n < count; n++) { const i = ib + rmin + n; while (i >= grp(k + 1).start) k++; g = grp(k); colData.set([k, i - g.start, g.t | (g.colr << 2), g.off], n * 4); }
    const s = clamp(Math.min(W, H * 1.6), 240, 1500), wc = [-0.4 * s, -0.4 * s, 0.62 * s], L0 = norm(wc), e2 = norm([-L0[0] * L0[1], 1 - L0[1] * L0[1], -L0[2] * L0[1]]), e1 = norm(cross(e2, L0));
    gl.viewport(0, 0, cw, ch);
    gl.uniform2f(U.res, cw, ch); gl.uniform4f(U.geo, W, H, T, cw / W); gl.uniform4f(U.fp, fx, fy, atlas.AW, atlas.AH); gl.uniform4i(U.bs, ib, jb, rmin, count);
    gl.uniform4f(U.lg, clamp(o.gloss / 100, 0, 1), solo ? 0.9 : 0.16, s, clamp(0.95 * Math.max(W, H), 600, 1800));
    gl.uniform3fv(U.wc, wc); gl.uniform3fv(U.L0, L0); gl.uniform3fv(U.e1, e1); gl.uniform3fv(U.e2, e2); gl.uniform2f(U.wsz, 0.3 * s, 0.42 * s);
    gl.uniform4iv(U.col, colData); gl.uniform4iv(U.lat, [0, 1, 2].flatMap((t) => [lat[t].a, lat[t].b, 0, pools[t].length])); gl.uniform4iv(U.poolIdx, poolData);
    for (let i = 0; i < pics.length; i++) piData[i * 4 + 3] = pics[i].fade;
    gl.uniform4fv(U.pc, pcData); gl.uniform4fv(U.pi, piData); gl.uniform3fv(U.tint, tints.flat());
    // the turn
    let mode = 0, tO = 0, tC = -1, tA = 0, grow = 1;
    if (op) { tO = now - op.t0; mode = op.state === 'open' ? 2 : 1; if (op.state === 'closing') { tC = now - op.c0; tA = op.at; } grow = ez(tO / 380); if (op.state === 'closing') grow = 1; }
    if (op && big.pic === op.blk.pic) putBig();
    gl.uniform1f(U.bigOn, op && big.pic === op.blk.pic && big.ready && big.up ? 1 : 0);
    gl.uniform4f(U.fl, tO, tC, tA, mode); gl.uniform1f(U.oGrow, grow);
    if (op) {
      const b = op.blk, p = pics[b.pic] || pics[0], ar = W / H, pa = p.w / p.h;
      const cs = pa > ar ? [ar / pa, 1] : [1, pa / ar], z = solo ? 1 : 1, cen = [mix(0.5, p.fx, 0.8), mix(0.5, p.fy, 0.8)], co = [clamp(cen[0] - cs[0] / 2, 0, 1 - cs[0]), clamp(cen[1] - cs[1] / 2, 0, 1 - cs[1])];
      gl.uniform4i(U.og, op.org[0], op.org[1], b.pic, b.t); gl.uniform2i(U.oks, b.k, b.s); gl.uniform4f(U.oRect, W / 2 + (b.x - pos.x) * T, H / 2 + (b.y - pos.y) * T, b.w * T, b.h * T); gl.uniform4f(U.oCrop, co[0], co[1], cs[0] * z, cs[1] * z);
    } else { gl.uniform4i(U.og, 0, 0, -1, 0); gl.uniform2i(U.oks, 0, 0); gl.uniform4f(U.oRect, 0, 0, 1, 1); gl.uniform4f(U.oCrop, 0, 0, 1, 1); }
    const fb = focusKey && hasFocus && !op ? parseKey(focusKey) : null;
    if (fb) { const b = blk(fb[0], fb[1]); gl.uniform4f(U.foc, b.x - ib, b.y - jb, b.w, b.h); gl.uniform1f(U.focOn, 1); } else gl.uniform1f(U.focOn, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // the picture that is about to open is loaded at full size
  function warm(i) {
    if (i < 0 || !pics[i] || big.pic === i) return; big.pic = i; big.ready = big.up = false; big.img = null; const p = pics[i];
    if (p.el) { big.img = p.el; big.ready = true; return; }
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async'; im.src = p.src; im.decode().then(() => { if (!dead && big.pic === i) { big.img = im; big.ready = true; later(); } }, () => {});
  }
  function putBig() {
    if (!big.ready || big.up || !gl) return; big.up = true; if (big.tex) gl.deleteTexture(big.tex); big.tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, big.tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, big.img); gl.generateMipmap(gl.TEXTURE_2D); } catch { big.ready = false; }
    gl.activeTexture(gl.TEXTURE0);
  }
  const parseKey = (k) => k.split(',').map(Number);

  // ---- moving: following the hand, gliding, turning
  const later = () => { if (!raf && !dead && ready) raf = requestAnimationFrame(frame); };
  function glideTo(b, vx, vy, instant) {
    if (instant || calm() && !drag) { pos = { x: b.cx, y: b.cy }; glide = null; return; }
    const dx = b.cx - pos.x, dy = b.cy - pos.y, D = Math.hypot(dx, dy); if (D < 1e-3) { glide = null; return; }
    const vp = Math.max(0, (vx * dx + vy * dy) / D), dur = clamp((2 * D) / Math.max(vp, 2.2), 0.42, 1.35);
    let mx = vx * dur, my = vy * dur; const m = Math.hypot(mx, my), cap = 2.4 * D; if (m > cap) { mx *= cap / m; my *= cap / m; }
    glide = { t0: performance.now(), dur: dur * 1000, x0: pos.x, y0: pos.y, x1: b.cx, y1: b.cy, mx, my, to: b.key };
  }
  function frame() {
    raf = 0; if (dead || !ready || !seen) return;
    const now = performance.now(); let moving = false;
    const t0 = now; let n = 0; while (upq.length && n < 2 && performance.now() - t0 < 7) { upload(upq.shift()); n++; moving = true; }
    for (const p of pics) if (p.up && p.fade < 1) { p.fade = ez((now - p.t0) / 420); moving = true; }
    if (glide) {
      const s = clamp((now - glide.t0) / glide.dur, 0, 1), s2 = s * s, s3 = s2 * s, a = 2 * s3 - 3 * s2 + 1, b = s3 - 2 * s2 + s, c = -2 * s3 + 3 * s2;
      pos = { x: a * glide.x0 + b * glide.mx + c * glide.x1, y: a * glide.y0 + b * glide.my + c * glide.y1 }; if (s >= 1) { pos = { x: glide.x1, y: glide.y1 }; glide = null; } else moving = true;
    }
    if (op) {
      const rmax = op.rmax, total = rmax * GAP + FLIP, tO = now - op.t0;
      if (op.state === 'opening') { if (tO >= total + 20) op.state = 'open'; else moving = true; }
      else if (op.state === 'closing') { if (now - op.c0 >= total + 20) { op = null; hands.querySelectorAll('[aria-pressed]').forEach((e) => e.removeAttribute('aria-pressed')); } else moving = true; }
    }
    if (drag) moving = true;
    draw(); syncHands(!moving);
    if (moving) { last = now; later(); } else { last = 0; if (!op) { const m = near(pos.x, pos.y); if (m) warm(m.pic); } }
  }

  // ---- buttons over the pictures, for keys and screen readers
  const els = new Map();
  function syncHands(rest) {
    if (!W || !pics.length) return;
    const x0 = pos.x - W / 2 / T - 0.5, x1 = pos.x + W / 2 / T + 0.5, y0 = pos.y - H / 2 / T - 0.5, y1 = pos.y + H / 2 / T + 0.5, vis = visible(x0, y0, x1, y1), keep = new Set();
    const mid = op ? null : near(pos.x, pos.y), curKey = focusKey && els.has(focusKey) ? focusKey : mid?.key; cur = curKey;
    for (const b of vis) {
      if (b.pic < 0 || !pics[b.pic]) continue; keep.add(b.key);
      let e = els.get(b.key);
      if (!e) { e = document.createElement('button'); e.type = 'button'; e.className = 'mt-tile-wall__hand'; e.dataset.key = b.key; e.setAttribute('aria-label', pics[b.pic].alt); hands.append(e); els.set(b.key, e); }
      const px = W / 2 + (b.x - pos.x) * T, py = H / 2 + (b.y - pos.y) * T, w = b.w * T, h = b.h * T;
      e.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`; if (e.dataset.w !== String(Math.round(w)) || e.dataset.h !== String(Math.round(h))) { e.style.width = `${w}px`; e.style.height = `${h}px`; e.dataset.w = String(Math.round(w)); e.dataset.h = String(Math.round(h)); }
      e.tabIndex = b.key === curKey ? 0 : -1; e.disabled = false;
      if (op && !(op.state === 'closing')) e.tabIndex = op.blk.key === b.key ? 0 : -1;
    }
    for (const [key, e] of els) if (!keep.has(key) && key !== focusKey) { e.remove(); els.delete(key); }
  }

  // ---- opening and closing
  function activate(b, org, byKey) {
    if (op || !b || b.pic < 0) return;
    glide = null; warm(b.pic); const rmaxCalc = () => { let m = 0; for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) { const tx = Math.floor(pos.x + (x - W / 2) / T), ty = Math.floor(pos.y + (y - H / 2) / T); m = Math.max(m, Math.round(Math.hypot(tx - org[0], ty - org[1]))); } return m + 1; };
    op = { blk: b, org, rmax: rmaxCalc(), t0: performance.now(), state: 'opening', c0: 0, at: 0 };
    if (calm()) { op.t0 -= 1e5; op.state = 'open'; }
    const e = els.get(b.key); if (e) e.setAttribute('aria-pressed', 'true');
    live.textContent = pics[b.pic].alt; later();
  }
  function close() {
    if (!op || op.state === 'closing') return; const now = performance.now();
    if (calm()) { op = null; hands.querySelectorAll('[aria-pressed]').forEach((e) => e.removeAttribute('aria-pressed')); later(); return; }
    op.at = now - op.t0; op.c0 = now; op.state = 'closing'; later();
  }

  // ---- hand
  let samples = [], moved = false, down = null;
  const ptr = (e) => { const r = root.getBoundingClientRect(); return { x: ((e.clientX - r.left) / (r.width || 1)) * W, y: ((e.clientY - r.top) / (r.height || 1)) * H }; };
  on(root, 'pointerdown', (e) => {
    if (e.button > 0 || !ready) return; kbd = false; const p = ptr(e); down = { x: p.x, y: p.y }; moved = false;
    if (!op) { const wb = blockAt(Math.floor(pos.x + (p.x - W / 2) / T), Math.floor(pos.y + (p.y - H / 2) / T)); if (wb) warm(wb.pic); }
    if (op) return; glide = null; drag = { x: p.x, y: p.y, px: pos.x, py: pos.y }; samples = [{ t: performance.now(), x: p.x, y: p.y }];
    try { root.setPointerCapture(e.pointerId); } catch { /* no capture */ } later();
  });
  on(root, 'pointermove', (e) => {
    if (!drag) return; const p = ptr(e);
    if (!moved && Math.hypot(p.x - down.x, p.y - down.y) > 6) { moved = true; root.dataset.held = ''; }
    if (!moved) return; pos = { x: drag.px - (p.x - drag.x) / T, y: drag.py - (p.y - drag.y) / T };
    const t = performance.now(); samples.push({ t, x: p.x, y: p.y }); while (samples.length > 2 && t - samples[0].t > 90) samples.shift(); later();
  });
  const release = (e, cancel) => {
    if (!down) return; delete root.dataset.held; const p = ptr(e), was = drag; drag = null; const d = down; down = null;
    if (op) { if (!cancel && !moved) close(); return; }
    if (!was) return;
    if (!moved) { if (!cancel) { const wx = pos.x + (p.x - W / 2) / T, wy = pos.y + (p.y - H / 2) / T, i = Math.floor(wx), j = Math.floor(wy), b = blockAt(i, j); if (b) { focusKey = b.key; activate(b, [i, j]); } } later(); return; }
    let vx = 0, vy = 0; const t = performance.now(), a = samples[0], z = samples[samples.length - 1];
    if (a && z && z !== a && t - z.t < 70) { const dt = (z.t - a.t) / 1000; if (dt > 0.01) { vx = -(z.x - a.x) / dt / T; vy = -(z.y - a.y) / dt / T; } }
    const sp = Math.hypot(vx, vy), cap = 38; if (sp > cap) { vx *= cap / sp; vy *= cap / sp; }
    const b = near(pos.x + vx * 0.34, pos.y + vy * 0.34); glideTo(b, vx, vy); focusKey = null; later();
  };
  on(root, 'pointerup', (e) => release(e, false)); on(root, 'pointercancel', (e) => release(e, true));
  on(root, 'dragstart', (e) => e.preventDefault());
  on(root, 'focusin', (e) => { const k = e.target?.dataset?.key; if (k) { focusKey = k; hasFocus = !!e.target.matches?.(':focus-visible'); later(); } });
  on(root, 'focusout', () => { hasFocus = false; later(); });
  on(hands, 'click', (e) => { const el = e.target.closest?.('.mt-tile-wall__hand'); if (!el || e.detail !== 0) return; const [k, s] = parseKey(el.dataset.key), b = blk(k, s); activate(b, [Math.floor(b.cx), Math.floor(b.cy)], true); });
  on(root, 'keydown', (e) => {
    kbd = true;
    if (e.key === 'Escape') { if (op) { e.preventDefault(); close(); } return; }
    const dirs = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }, d = dirs[e.key]; if (!d || op) return;
    e.preventDefault(); const k0 = focusKey && els.has(focusKey) ? focusKey : cur; if (!k0) return; const [k, s] = parseKey(k0), c = blk(k, s); let best = null, bsc = 1e9;
    for (let kk = k - 4; kk <= k + 4; kk++) { const g = grp(kk); for (let ss = Math.floor((c.cy - g.off) / g.H) - 4; ss <= Math.floor((c.cy - g.off) / g.H) + 4; ss++) { const b = blk(kk, ss); if (b.key === c.key) continue; const vx = b.cx - c.cx, vy = b.cy - c.cy, al = vx * d[0] + vy * d[1], ac = Math.abs(vx * d[1] - vy * d[0]); if (al < 0.8) continue; const sc = al + 1.3 * ac; if (sc < bsc) { bsc = sc; best = b; } } }
    if (!best) return; focusKey = best.key; glideTo(best, 0, 0); syncHands(); const el = els.get(best.key); if (el) el.focus({ preventScroll: true }); live.textContent = pics[best.pic]?.alt || ''; later();
  });

  // ---- keeping up with the page
  const fail = () => { if (broken) return; broken = true; ready = false; canvas.remove(); root.dataset.nogl = ''; const st = document.createElement('div'); st.className = 'mt-tile-wall__still'; const f = givenEls()[0]; if (f) st.style.setProperty('--first', `url("${f.currentSrc || f.src}")`); root.prepend(st); };
  const size = new ResizeObserver(() => { if (!measure()) return; if (!started) { start(); return; } if (ready) { if (!op && !glide && !drag) { const b = near(pos.x, pos.y); pos = { x: b.cx, y: b.cy }; } later(); } });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) later(); }, { threshold: 0.01 });
  function start() {
    if (started || dead || broken) return; if (!measure()) return;
    if (!setupGL()) { fail(); return; }
    started = true; readTints(); ready = true; setup2(); plan().then(() => {
      if (dead || !pics.length) return; const b = near(pos.x, pos.y);
      if (!calm()) { const g = { x: b.cx, y: b.cy }; pos = { x: g.x - 1.15, y: g.y + 0.45 }; setTimeout(() => { if (!dead && !drag && !op) glideTo(b, 0, 0); later(); }, 120); }
      later();
    });
  }
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); ready = false; });
  on(canvas, 'webglcontextrestored', () => { U = {}; if (setupGL()) { ready = true; texNew = true; tex = null; for (const p of pics) p.up = false; upq = pics.map((_, i) => i).filter((i) => pics[i].img); setup2(); later(); } else fail(); });
  on(root, 'load', (e) => { if (givenEls().includes(e.target) && signature() !== sig) plan(); }, { capture: true });
  size.observe(root); sight.observe(root);
  start();

  return {
    update(next) {
      const old = o; o = { ...o, ...next };
      if (o.tiles !== old.tiles || next === undefined || o.tiles === 'From the page') readTints();
      if (o.size !== old.size && measure()) { const b = near(pos.x, pos.y); if (!op) pos = { x: b.cx, y: b.cy }; }
      if (signature() !== sig) plan();
      if (!started) start(); later();
    },
    destroy() {
      dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf);
      if (gl) { if (tex) gl.deleteTexture(tex); gl.deleteBuffer(buf); for (const s of prog.parts) gl.deleteShader(s); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      canvas.remove(); hands.remove(); root.querySelector('.mt-tile-wall__still')?.remove(); delete root.dataset.nogl; delete root.dataset.held; if (live) live.textContent = '';
    },
  };
}
