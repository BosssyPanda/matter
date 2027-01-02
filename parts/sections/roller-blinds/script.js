const DEF = 'Bottles: /assets/pictures/bottles-800.webp; Dunes: /assets/pictures/dunes-800.webp; Staircase: /assets/pictures/staircase-800.webp; Leaf shadow: /assets/pictures/leaf-shadow-800.webp; Pebbles: /assets/pictures/pebbles-800.webp';
const FOCUS = { peaks: [.5, .5], bottles: [.76, .5], dunes: [.6, .5], staircase: [.5, .5], 'leaf-shadow': [.42, .5], pebbles: [.5, .5] };
const WIDTHS = [[.7], [.56, .42], [.6, .36, .74], [.62, .36, .56, .76], [.5, .3, .4, .26, .58]], GAPS = [.12, .18, .1, .14], DROPS = [.58, .14, .86, .36, .7], SNAP = .22, N = 16;
const FRAG = `#version 300 es
precision highp float; precision highp int;
out vec4 fo;
uniform vec2 R; uniform float dpr, S, yT, nW, uSun, uPitch, uPrint;
uniform vec3 cWall, cFrame, cCanvas;
uniform vec4 WA[5], WB[5], WC[5], WD[5], WE[5];
uniform vec4 wv[24];
uniform vec4 OA, OB, OC;
uniform sampler2D T0, T1, T2, T3, T4, TL;
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float h1(float x) { return float(pcg(uint(int(floor(x)) + 100000))) * (1. / 4294967295.); }
float h2(vec2 p) { ivec2 i = ivec2(floor(p)); return float(pcg(uint(i.x + 100000) + pcg(uint(i.y + 100000) * 2654435761u))) * (1. / 4294967295.); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1., 0.)), f.x), mix(h2(i + vec2(0., 1.)), h2(i + vec2(1., 1.)), f.x), f.y); }
float cvr(float d, float hw, float pen) { pen = max(pen, .35); return 1. - smoothstep(hw - pen, hw + pen, d); }
float sdrb(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec2 SO() { return S * mix(vec2(.050, .012), vec2(.010, .044), uSun); }
float nodeV(int b, int k) { vec4 v = wv[b * 4 + k / 4]; return v[k & 3]; }
float wave(int b, float eta) { float f = clamp(eta, 0., 1.) * 15.; int k = int(min(floor(f), 14.)); return mix(nodeV(b, k), nodeV(b, k + 1), f - float(k)); }
int winAt(float x, float pad) { for (int i = 0; i < 5; i++) { if (float(i) >= nW) break; if (x >= WA[i].x - pad && x < WA[i].y + pad) return i; } return -1; }
float struc(vec2 q, int i, float pen) {
  float xl = WA[i].x, xr = WA[i].y; vec2 o0 = vec2(xl + .05 * S, yT + .06 * S), o1 = vec2(xr - .05 * S, yT + .905 * S);
  float ww = o1.x - o0.x, ym = yT + (.475 - .05 * WB[i].z) * S, c = 0.;
  c = max(c, cvr(q.x - o0.x, .026 * S, pen)); c = max(c, cvr(o1.x - q.x, .026 * S, pen));
  c = max(c, cvr(q.y - o0.y, .03 * S, pen)); c = max(c, cvr(o1.y - q.y, .05 * S, pen));
  c = max(c, cvr(abs(q.y - ym), .02 * S, pen));
  float nv = max(1., floor(ww / (.22 * S) + .5) - 1.), pp = ww / (nv + 1.), k = clamp(floor((q.x - o0.x) / pp + .5), 1., nv);
  c = max(c, cvr(abs(q.x - (o0.x + k * pp)), .0085 * S, pen));
  float a = q.y < ym ? o0.y + .03 * S : ym + .02 * S, b = q.y < ym ? ym - .02 * S : o1.y - .05 * S, rh = (b - a) / 3., kk = clamp(floor((q.y - a) / rh + .5), 1., 2.);
  c = max(c, cvr(abs(q.y - (a + kk * rh)), .0085 * S, pen));
  return c;
}
float sunLight(vec2 q, float pen, float pier) {
  int i = winAt(q.x, 0.); if (i < 0) return pier;
  vec2 o0 = vec2(WA[i].x + .05 * S, yT + .06 * S), o1 = vec2(WA[i].y - .05 * S, yT + .905 * S), d = min(q - o0, o1 - q);
  float ins = smoothstep(-pen, pen, min(d.x, d.y));
  return mix(pier, mix(1., .36, struc(q, i, pen)), ins);
}
vec4 weave(vec2 mp, float seed, float fade) {
  float pt = uPitch; vec2 uv = mp / pt;
  uv += (vec2(vn(uv * .31 + seed), vn(uv.yx * .31 + seed + 9.)) - .5) * .3;
  vec2 id = floor(uv), f = fract(uv);
  float hu = h1(id.x + seed * 13.), hv = h1(id.y + seed * 7. + 5000.);
  float tu = mix(.76, 1.08, hu), tv = mix(.76, 1.08, hv);
  tu *= 1. + step(.72, h1(id.x * 1.7 + seed)) * (vn(vec2(id.x * 1.3, mp.y / (pt * 6.))) - .5) * .6;
  tv *= 1. + step(.76, h1(id.y * 1.9 + seed + 9.)) * (vn(vec2(id.y * 1.1, mp.x / (pt * 6.) + 3.)) - .5) * .6;
  float pu = pow(max(sin(3.14159 * f.x), 0.), .42) * tu, pv = pow(max(sin(3.14159 * f.y), 0.), .42) * tv;
  bool wt = ((int(id.x) + int(id.y)) & 1) == 0;
  float thick = pu + pv, T = exp(-1.05 * thick), top = wt ? pu / tu : pv / tv, ao = .78 + .22 * top;
  float fib = wt ? vn(vec2(uv.x * 7., uv.y * .7)) : vn(vec2(uv.x * .7, uv.y * 7.));
  float tone = (.90 + .20 * h1(wt ? id.x + seed : id.y + seed + 77.)) * (.80 + .40 * fib) * ao;
  float gap = 1. - smoothstep(.03, .26, thick), fleck = step(.9972, h2(id + seed)) * smoothstep(.2, .5, pu * pv);
  float m = mix(1., 3.0 * T * tone, fade); m *= 1. - .6 * fleck * fade;
  return vec4(m, gap * fade, tone, fleck);
}
vec3 printCol(int k, vec2 uv, vec2 ju, float lod) {
  vec2 mis = vec2(.0014, -.0008), a = uv + ju + mis, b = uv + ju, c = uv + ju - mis; vec3 r;
  if (k == 0) r = vec3(textureLod(T0, a, lod).r, textureLod(T0, b, lod).g, textureLod(T0, c, lod).b);
  else if (k == 1) r = vec3(textureLod(T1, a, lod).r, textureLod(T1, b, lod).g, textureLod(T1, c, lod).b);
  else if (k == 2) r = vec3(textureLod(T2, a, lod).r, textureLod(T2, b, lod).g, textureLod(T2, c, lod).b);
  else if (k == 3) r = vec3(textureLod(T3, a, lod).r, textureLod(T3, b, lod).g, textureLod(T3, c, lod).b);
  else r = vec3(textureLod(T4, a, lod).r, textureLod(T4, b, lod).g, textureLod(T4, c, lod).b);
  return pow(r, vec3(2.2));
}
vec3 cloth(vec2 P, float xc, float cw, float mb, float Lt, float sc, float w, float dw, float dsc, float pen, float pier, float edgeD, float seed, int k, float pAsp, vec2 foc, float texW, float lAsp, float lU, float row, float xs0, float avail, float mar) {
  float px = 1. / dpr, fade = smoothstep(1.3, 3.3, uPitch * dpr);
  vec2 mp = vec2(xc, mb + w * S * 1.2); vec4 wk = weave(mp, seed, fade);
  vec2 q = P - SO() * (1. + 30. * abs(w)) * dsc;
  float bl = sunLight(q, pen, pier);
  vec3 warm = mix(vec3(1., .70, .40), vec3(1., .92, .78), uSun);
  vec3 light = vec3(.74, .82, .92) * .66 + warm * 1.6 * bl;
  light *= clamp(1. + 1.8 * dw, .55, 1.5);
  float hemB = .104 * sc, head = .04 * sc; vec2 idu = floor(mp / uPitch);
  float jit = (h2(idu + seed) - .5) * 1.4;
  float pm = smoothstep(-.6, .9, min(min(xc - mar, cw - mar - xc), min(mb - hemB, Lt - head - mb)) + jit);
  vec3 ink = vec3(1.), base = cCanvas;
  if (pAsp > .01) {
    vec2 ar = vec2(cw - 2. * mar, Lt - head - hemB); float aasp = ar.x / ar.y, sx = aasp > pAsp ? 1. : aasp / pAsp, sy = aasp > pAsp ? pAsp / aasp : 1.;
    vec2 xn = vec2((xc - mar) / ar.x, (mb - hemB) / ar.y);
    vec2 uvp = vec2(mix(sx * .5, 1. - sx * .5, foc.x) + (xn.x - .5) * sx, 1. - (mix(sy * .5, 1. - sy * .5, foc.y) + (xn.y - .5) * sy));
    uvp = clamp(uvp, .001, .999);
    float lod = max(0., log2(texW * sx / max(ar.x, 1.))) + .7;
    vec2 ju = (vec2(h1(idu.x * 1.31 + seed), h1(idu.y * 1.73 + seed + 5.)) - .5) * .0018;
    vec3 pr = printCol(k, uvp, ju, lod); pr = max(mix(vec3(dot(pr, vec3(.3, .59, .11))), pr, 1.16), 0.); pr = .035 + .965 * pow(pr, vec3(.90)); base = mix(cCanvas, vec3(.84, .81, .74), .8 * uPrint * pm);
    ink = mix(vec3(1.), pr, uPrint * pm);
    ink = mix(ink, vec3(1.), wk.y * .65);
  }
  vec3 c = base * wk.x * ink * light;
  c *= mix(.70, 1., smoothstep(0., .014 * sc, edgeD));
  c += cCanvas * light * .30 * (1. - smoothstep(0., 1.4, edgeD)) * step(0., edgeD);
  float stitch = (1. - smoothstep(.5, 1.2, abs(mb - .041 * sc))) * step(fract(xc / (.02 * sc)), .62);
  c *= 1. - .5 * stitch;
  c *= mix(1., .62, 1. - smoothstep(.040 * sc - .6, .040 * sc + .6, mb));
  float sdb = sdrb(vec2(xc, mb) - vec2(cw * .5, .0175 * sc), vec2(cw * .5 - .013 * sc, .0125 * sc), .006 * sc);
  c = mix(c, c * vec3(.20, .10, .06), (1. - smoothstep(-.004 * sc, .004 * sc, sdb)) * .93);
  float hl = .060 * sc, kk = min(1., avail / (hl * lAsp)), hh = hl * kk;
  if (lAsp > 0. && hh > 3.) {
    float u = (xc - xs0) / (hh * lAsp), yy = (mb - .073 * sc) / hh + .5;
    if (u > 0. && u < 1. && yy > 0. && yy < 1.) {
      float la = textureLod(TL, vec2(u * lU, (row + 1. - yy) / 5.), max(0., log2(64. / hh))).a;
      float lum = dot(cCanvas, vec3(.3, .59, .11)); vec3 lk = lum > .12 ? vec3(.07, .035, .03) : vec3(1., .95, .85) * .9;
      c = mix(c, lk * light * wk.x * .9, la * .93);
    }
  }
  return c;
}
vec3 paintAt(vec2 p, float lum, bool vert) {
  float st = vert ? vn(vec2(p.x * .9, p.y * .02)) : vn(vec2(p.x * .02, p.y * .9)), n = vn(p * .35);
  vec3 c = cFrame * lum * (.94 + .08 * st + .04 * n) * mix(vec3(1.), vec3(1., .95, .82), n * .35);
  float chip = step(.9965, h2(floor(p * .6))) * .5; return mix(c, vec3(.22, .19, .17) * lum, chip);
}
vec3 wallCol(vec2 p) { float n = vn(p * .55) * .5 + vn(p * 1.7) * .3, st = vn(vec2(p.x * .05, p.y * .003)); float gl = (vn(p * .55 + vec2(.8, 1.1)) - vn(p * .55)) * .13 + (vn(p * .12 + vec2(.5, .7)) - vn(p * .12)) * .2; return cWall * (.955 + .05 * n + .045 * st + gl) * mix(.66, 1.16, smoothstep(0., 1., p.y / R.y)); }
vec3 outside(vec2 p) {
  vec2 q = p / S; float y = q.y - yT / S, top = .50 + .16 * vn(vec2(q.x * 2.3, 2.)) + .05 * vn(vec2(q.x * 8., 5.)), leaf = vn(q * 31.), big = vn(q * 11. + 4.);
  vec3 sky = mix(vec3(.50, .74, 1.10), vec3(1.34, 1.24, 1.02), smoothstep(.02, .60, y)) * (.97 + .08 * vn(q * vec2(3., 9.)));
  vec3 tree = mix(vec3(.13, .20, .07), vec3(.62, .66, .22), leaf * leaf * .8 + big * .35) * (1.1 - .5 * smoothstep(top, top + .3, y));
  vec3 c = mix(sky, tree, smoothstep(-.03, .035, y - top + (vn(q * 24.) - .5) * .07)); c = mix(c, vec3(.60, .66, .24) * (.85 + .3 * vn(q * vec2(6., 40.))), smoothstep(.765, .785, y + .012 * vn(vec2(q.x * 4., 1.)))); return c;
}
vec3 glass(vec2 p, int i) {
  float c = struc(p, i, .7), rim = clamp(c - struc(p + vec2(1.5, 1.5), i, .7), 0., 1.);
  vec3 bar = paintAt(p, .52 + .5 * rim, false), sky = outside(p);
  return mix(sky, bar, c);
}
vec3 opening(vec2 p, int i, vec2 o0, vec2 o1) {
  float seed = WB[i].w, r = WB[i].x, drop = WA[i].z, spin = WA[i].w, rMax = .05 * S;
  float yA = o0.y + .03 * S + rMax, yH0 = yA + rMax + .09 * S, Lr = o1.y - .004 * S - yH0, hemY = yH0 + drop * Lr, cx = (o0.x + o1.x) * .5;
  float hemYx = hemY + WB[i].y * clamp((p.x - cx) / ((o1.x - o0.x) * .5), -1., 1.);
  vec3 col = glass(p, i);
  float cl = o0.x + .0022 * S + S * .0030 * vn(vec2(p.y * .014, seed)), cr = o1.x - .0040 * S - S * .0040 * vn(vec2(p.y * .011, seed + 4.));
  bool inY = p.y < hemYx && p.y > yA - r;
  if (inY && p.x < cl) col = wallCol(p) * .32;
  if (inY && p.x >= cr) col = wallCol(p) * vec3(3.3, 2.3, 1.9) + vec3(.16, .08, .02);
  if (inY && p.x >= cl && p.x < cr) {
    float mb = hemYx - p.y, Lt = (yH0 - yA) + Lr, eta = (p.y - yA) / max(hemY - yA, 1.), w = wave(i, eta), dw = (wave(i, eta + .07) - wave(i, eta - .07)) * 4.;
    float xc = p.x - cl, cw = cr - cl, xs0 = max(.022 * S, -cl + .022 * S), avail = min(cw, R.x - cl) - xs0 - .02 * S;
    col = cloth(p, xc, cw, mb, Lt, S, w, dw, 1., .008 * S, 0., min(xc, cw - xc), seed, i, WC[i].z, vec2(WC[i].w, WD[i].y), WE[i].z, WD[i].x, WD[i].z, float(i), xs0, avail, .012 * S);
    col *= mix(.62, 1., smoothstep(0., .045 * S, p.y - (yA + r)));
  }
  if (abs(p.y - yA) < r && p.x >= cl - .004 * S && p.x <= cr + .004 * S) {
    float t = (p.y - yA) / r, a = asin(clamp(t, -1., 1.)), phi = a + spin;
    vec4 wk = weave(vec2(p.x - cl, r * phi + 400.), seed + 3., smoothstep(1.3, 3.3, uPitch * dpr));
    float lim = pow(abs(t), 2.4), seam = 1. - smoothstep(.0, .012, abs(fract(phi / 6.2832 + .5) - .5));
    vec3 warm = mix(vec3(1., .70, .40), vec3(1., .92, .78), uSun);
    col = cCanvas * wk.x * (.16 + 1.25 * lim * warm) * (1. - .35 * seam) + warm * .5 * smoothstep(.85, 1., -t);
  }
  float bx = min(abs(p.x - (cl - .01 * S)), abs(p.x - (cr + .01 * S)));
  if (abs(p.y - yA) < .03 * S && bx < .009 * S && (p.x < cl - .001 * S || p.x > cr + .001 * S)) col = cFrame * .2 * (.7 + .5 * smoothstep(.009 * S, .0, bx));
  return col;
}
vec3 frameArea(vec2 p, int i, vec2 o0, vec2 o1) {
  float dIn = max(max(o0.x - p.x, p.x - o1.x), max(o0.y - p.y, p.y - o1.y)), u = dIn / S, dOut = min(min(p.x - WA[i].x, WA[i].y - p.x), p.y - yT), lum = .78;
  if (u < .012) lum = .45 + .55 * sin(u / .012 * 3.1416); else if (u < .016) lum = .40;
  lum *= dOut < 1.2 ? .5 : (dOut < 2.6 ? 1.1 : 1.);
  return paintAt(p, lum, abs(p.x - (o0.x + o1.x) * .5) > abs(p.y - (o0.y + o1.y) * .5) * .3);
}
vec3 sillArea(vec2 p, int i, float ys, vec3 wall) {
  float xl = WA[i].x, xr = WA[i].y, t = (p.y - ys) / S; bool inX = p.x >= xl + .02 * S && p.x < xr - .02 * S;
  vec3 c;
  if (t < .028) c = paintAt(p, mix(.95, .5, t / .028) * 1.0, false);
  else if (t < .050) c = paintAt(p, .60 + (t < .031 ? .3 : 0.), false);
  else if (inX) c = paintAt(p, (t < .053 ? .3 : .62), false);
  else return wall;
  float e = min(p.x - (xl - .02 * S), (xr + .02 * S) - p.x); if (e < 1.2) c *= .5;
  return c;
}
vec3 scene(vec2 p) {
  vec3 wall = wallCol(p);
  int i = winAt(p.x, .022 * S); if (i < 0) return wall;
  float xl = WA[i].x, xr = WA[i].y, ys = yT + .905 * S;
  if (p.y >= yT + .985 * S) return wall * mix(.80, 1., smoothstep(0., .05 * S, p.y - (yT + .985 * S)));
  if (p.y >= ys) return sillArea(p, i, ys, wall);
  if (p.x < xl || p.x >= xr || p.y < yT) return wall;
  vec2 o0 = vec2(xl + .05 * S, yT + .06 * S), o1 = vec2(xr - .05 * S, ys);
  if (p.x >= o0.x && p.x < o1.x && p.y >= o0.y && p.y < o1.y) return opening(p, i, o0, o1);
  return frameArea(p, i, o0, o1);
}
vec3 ringLayer(vec3 col, vec2 p, int i) {
  vec2 rc = WC[i].xy, an = WE[i].xy; float Ro = .026 * S, tube = .0072 * S, Rm = Ro - tube;
  vec2 dv = normalize(an - rc), tp = rc + dv * (Ro + tube * .2), ab = tp - an, pa = p - an; float hh = clamp(dot(pa, ab) / max(dot(ab, ab), 1e-3), 0., 1.), dc = length(pa - ab * hh);
  col = mix(col, vec3(.30, .22, .15), (1. - smoothstep(.0014 * S, .0022 * S, dc)) * .95);
  vec2 d = p - rc; float L = length(d), e = (L - Rm) / tube, cov = 1. - smoothstep(1. - .9 / tube, 1. + .9 / tube, abs(e));
  if (cov > 0.) {
    vec3 n = vec3(normalize(d) * e, sqrt(max(0., 1. - e * e)));
    float rim = pow(1. - n.z, 2.2), spec = pow(max(dot(n, normalize(vec3(-.55, -.65, .52))), 0.), 22.);
    vec3 br = vec3(.78, .52, .16) * (.30 + .95 * rim) + vec3(1., .82, .5) * spec * 1.3;
    col = mix(col, br, cov);
  }
  return col;
}
vec3 shoulder(vec3 x) { const float t = .8; vec3 hi = max(x - t, 0.) / (1. - t); return mix(x, t + (1. - t) * (1. - exp(-hi)), step(t, x)); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, R.y * dpr - gl_FragCoord.y) / dpr;
  vec3 col = scene(p);
  for (int i = 0; i < 5; i++) { if (float(i) >= nW) break; if (WD[i].w > .5) col = ringLayer(col, p, i); }
  if (OA.y > 0. && p.y < OA.x) {
    float sc = OA.w, mb = OA.x - p.y, eta = clamp(1. - mb / max(OA.x, 1.), 0., 1.), w = wave(5, eta), dw = (wave(5, eta + .07) - wave(5, eta - .07)) * 4.;
    col = cloth(p, p.x, R.x, mb, OA.y, sc, w, dw, 2.4, .02 * S, .62, 1e3, OA.z, int(OC.w + .5), OB.x, OB.yz, OB.w, OC.x, OC.y, OC.z, .03 * sc, R.x - .06 * sc, 0.);
  }
  fo = vec4(pow(shoulder(max(col, 0.)), vec3(1. / 2.2)), 1.);
}
`;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const parse = (s) => String(s || '').split(';').map((x) => x.trim()).filter(Boolean).slice(0, 5).map((x) => {
  const k = x.indexOf(':'), name = (k < 0 ? x : x.slice(0, k)).trim().slice(0, 40) || 'Picture', addr = k < 0 ? '' : x.slice(k + 1).trim().split(' ')[0];
  const ok = (addr.charAt(0) === '/' && addr.charAt(1) !== '/') || addr.slice(0, 8) === 'https://' || addr.slice(0, 7) === 'http://';
  return { name, src: ok ? addr : '' };
});
export function mount(root, options = {}) {
  let o = { pictures: DEF, sun: 35, weave: 100, print: 88, ...options };
  const first = root.querySelector('canvas'), cv = first.cloneNode(false), hands = root.querySelector('.mt-roller-blinds__hands'), close = root.querySelector('.mt-roller-blinds__close');
  first.replaceWith(cv);
  const still = matchMedia('(prefers-reduced-motion: reduce)'), off = new AbortController(), on = (t, n, f, p) => t.addEventListener(n, f, { signal: off.signal, ...p });
  let W = 0, H = 0, R = 1, gl = null, pr = null, U = {}, tex = [], texL = null, lab = document.createElement('canvas'), gone = false, near = true, beat = 0, last = 0, B = [], L = null, cam = 0, camT = 0, ink = null, want = false, worn = '';
  const ov = { d: 0, v: 0, tgt: 0, pic: 0, u: new Float32Array(N), uv: new Float32Array(N), vp: 0, from: null }, timers = new Set();
  lab.width = 1024; lab.height = 320;
  const rgb = (v) => { const e = document.createElement('i'); e.style.color = v; root.append(e); const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); c.fillStyle = getComputedStyle(e).color; e.remove(); c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map((x) => Math.pow(x / 255, 2.2)); };
  const colours = () => { ink = { wall: rgb('var(--ground)'), frame: rgb('var(--frame)'), canvas: rgb('var(--canvas)') }; };
  /* ---- pictures and names ---- */
  function names() {
    const c = lab.getContext('2d'); c.clearRect(0, 0, 1024, 320); c.fillStyle = '#000'; c.textBaseline = 'alphabetic';
    B.forEach((b, i) => {
      let t = b.name; c.font = '700 40px "Hubot Sans", sans-serif'; try { c.fontStretch = 'semi-condensed'; } catch (e) { /* older browsers keep the normal width */ }
      let w = c.measureText(t).width, sx = 1; if (w > 1000) sx = Math.max(.55, 1000 / w);
      while (w * sx > 1000 && t.length > 2) { t = t.slice(0, -2) + '\u2026'; w = c.measureText(t).width; }
      c.save(); c.translate(8, i * 64 + 44); c.scale(sx, 1); c.fillText(t, 0, 0); c.restore();
      b.lAsp = (w * sx + 16) / 64; b.lU = (w * sx + 16) / 1024;
    });
    if (gl) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, texL); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, lab); gl.generateMipmap(gl.TEXTURE_2D); }
    want = true; paint();
  }
  function upload(i) {
    const b = B[i]; if (!gl || !b || !b.img || !b.img.complete || !b.img.naturalWidth) return;
    try {
      const s = Math.min(1, 1024 / Math.max(b.img.naturalWidth, b.img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(b.img.naturalWidth * s); c.height = Math.round(b.img.naturalHeight * s);
      c.getContext('2d').drawImage(b.img, 0, 0, c.width, c.height); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); b.asp = c.width / c.height; b.texW = c.width;
    } catch (e) { b.asp = 0; }
    paint();
  }
  /* ---- the blinds ---- */
  function build() {
    const list = parse(o.pictures), pics = list.length ? list : parse(DEF), old = B;
    for (const b of old) { b.tmr && timers.delete(b.tmr); clearTimeout(b.tmr); if (b.img) { b.img.onload = b.img.onerror = null; } }
    hands.replaceChildren(); B = [];
    pics.forEach((p, i) => {
      const prev = old[i], b = { name: p.name, src: p.src, d: prev ? prev.d : DROPS[i % 5], v: 0, tgt: 0, snap: false, held: null, spin: 0, spinV: 0, bounce: 0, u: new Float32Array(N), uv: new Float32Array(N), swing: 0, swingV: 0, swingT: 0, vp: 0, asp: 0, texW: 800, lAsp: 0, lU: 0, foc: [.5, .5], tmr: 0, tilt: [0, .007, -.004, .01, -.006][i % 5] };
      b.tgt = b.d; const key = p.src.split('/').pop().replace('-800.webp', ''); if (FOCUS[key]) b.foc = FOCUS[key];
      if (p.src) { b.img = new Image(); b.img.crossOrigin = 'anonymous'; b.img.onload = () => upload(i); b.img.src = p.src; }
      const open = document.createElement('button'); open.type = 'button'; open.className = 'mt-roller-blinds__open'; open.setAttribute('aria-label', 'Open ' + p.name); open.dataset.name = p.name;
      const ring = document.createElement('div'); ring.className = 'mt-roller-blinds__ring'; ring.tabIndex = 0; ring.setAttribute('role', 'slider'); ring.setAttribute('aria-label', p.name + ' blind'); ring.setAttribute('aria-orientation', 'vertical'); ring.setAttribute('aria-valuemin', '0'); ring.setAttribute('aria-valuemax', '100');
      b.open = open; b.ring = ring; hands.append(open, ring); wire(b, i); B.push(b);
    });
    names(); if (W) { lay(); place(); } paint();
  }
  function geo(i) {
    const b = B[i], S = L.S, xl = L.xs[i] + cam, xr = xl + L.ws[i], o0x = xl + .05 * S, o1x = xr - .05 * S, yA = L.yT + .14 * S, yH0 = L.yT + .28 * S, Lr = .621 * S, hemY = yH0 + b.d * Lr;
    const r0 = .022 * S, rM = .05 * S, r = Math.sqrt(r0 * r0 + (rM * rM - r0 * r0) * (1 - b.d)), cx = (o0x + o1x) / 2, hw = (o1x - o0x) / 2;
    const lo = Math.max(o0x + .06 * S, 34), hi = Math.min(o1x - .06 * S, W - 34); let rx = lo > hi ? (lo + hi) / 2 : clamp(cx, lo, hi); rx = clamp(rx, o0x + .03 * S, o1x - .03 * S);
    const ay = hemY + b.tilt * S * clamp((rx - cx) / hw, -1, 1) + .004 * S, cord = .04 * S;
    return { xl, xr, o0x, o1x, yA, yH0, Lr, hemY, r, cx, hw, ax: rx, ay, rx: rx + Math.sin(b.swing) * cord, ry: ay + Math.cos(b.swing) * cord };
  }
  function lay() {
    const n = B.length, wu = WIDTHS[Math.min(n, 5) - 1] || [.7], gaps = GAPS.slice(0, Math.max(0, n - 1)), Wt = wu.reduce((a, v) => a + v, 0) + gaps.reduce((a, v) => a + v, 0), ratio = W / H;
    const kc = 1.3 + clamp((1.3 - ratio) / .85, 0, 1) * 3.6, S = Math.min(.95 * H, W * kc / Wt), yT = (H - S) * (ratio < 1 ? .45 : .3), world = Wt * S, x0 = (W - world) / 2;
    let x = x0; const xs = [], ws = []; wu.forEach((w, i) => { xs.push(x); ws.push(w * S); x += (w + (gaps[i] || 0)) * S; });
    L = { S, yT, xs, ws, world, x0, lim: Math.max(0, (world + .1 * S - W) / 2) }; camT = clamp(camT, -L.lim, L.lim); cam = clamp(cam, -L.lim, L.lim);
  }
  /* ---- physics ---- */
  function kick(b, a) { for (let i = 1; i < N; i++) b.uv[i] += a * (i / 15) * (i % 2 ? 1 : -.7); }
  function cloth(b, dt, Lr, acc) {
    const c2 = 3600, cap = .03; let F = clamp(acc, -80, 80) * Lr * .06;
    for (let i = 1; i < N; i++) { const a = b.u[i - 1], c = i === N - 1 ? b.u[i - 1] : b.u[i + 1]; b.uv[i] += (c2 * (a - 2 * b.u[i] + c) - 2.6 * b.uv[i] - F * (i / 15)) * dt; }
    for (let i = 1; i < N; i++) { b.u[i] = clamp(b.u[i] + b.uv[i] * dt, -cap * L.S, cap * L.S); }
  }
  const calm = (b) => { let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(b.u[i]), Math.abs(b.uv[i]) * .02); return m < .25; };
  function stepBlind(b, i, dt) {
    const g = geo(i), Lr = g.Lr; let acc;
    if (b.held) acc = 170 * (b.tgt - b.d) - 13 * b.v; else if (b.snap) acc = -(12 + 30 * b.d) - .4 * b.v; else acc = 90 * (b.tgt - b.d) - 14 * b.v;
    const d0 = b.d; b.v += acc * dt; b.d += b.v * dt;
    if (b.d < 0) { const hit = -b.v; b.d = 0; if (hit > .02) { b.v = hit * .34; if (b.snap) { b.bounce++; b.spinV = -Math.min(26, 10 + hit * 6); b.swingV += (i % 2 ? 1 : -1) * Math.min(5, hit * 2); kick(b, -hit * 5 * L.S * .01); } if (b.bounce >= 3 || hit < .25) { b.snap = false; b.tgt = 0; b.v = 0; } } else { b.v = 0; b.snap = false; } }
    if (b.d > 1) { const hit = b.v; b.d = 1; b.v = -hit * .12; if (hit > .3) kick(b, hit * L.S * .004); }
    b.spin += (b.d - d0) * Lr / g.r + b.spinV * dt; b.spinV *= Math.exp(-1.5 * dt); if (Math.abs(b.spinV) < .05) b.spinV = 0;
    cloth(b, dt, Lr, (b.v - b.vp) / dt); b.vp = b.v;
    const sw = b.held ? 60 * (b.swingT - b.swing) - 8 * b.swingV : -26 * b.swing - 2.2 * b.swingV; b.swingV += sw * dt; b.swing = clamp(b.swing + b.swingV * dt, -.6, .6);
  }
  function stepOver(dt) {
    const K = ov.tgt ? 55 : 80, acc = K * (ov.tgt - ov.d) - 2 * Math.sqrt(K) * .8 * ov.v; ov.v += acc * dt; ov.d += ov.v * dt;
    if (ov.d < 0) { ov.d = 0; ov.v = 0; } if (ov.d > 1) { ov.d = 1; ov.v = -ov.v * .08; }
    const b = ov; const Lr = H * .96; const F = clamp((ov.v - ov.vp) / dt, -60, 60) * Lr * .06; ov.vp = ov.v;
    for (let i = 1; i < N; i++) { const a = b.u[i - 1], c = i === N - 1 ? b.u[i - 1] : b.u[i + 1]; b.uv[i] += (3600 * (a - 2 * b.u[i] + c) - 2.6 * b.uv[i] - F * (i / 15)) * dt; }
    for (let i = 1; i < N; i++) b.u[i] = clamp(b.u[i] + b.uv[i] * dt, -.03 * H, .03 * H);
  }
  const moving = () => { for (const b of B) { if (b.held || b.snap || Math.abs(b.v) > .004 || Math.abs(b.tgt - b.d) > .0006 || b.spinV || !calm(b) || Math.abs(b.swing) > .003 || Math.abs(b.swingV) > .02) return true; } return Math.abs(ov.tgt - ov.d) > .0006 || Math.abs(ov.v) > .004 || !calm(ov) || Math.abs(camT - cam) > .3; };
  function settle() { for (const b of B) { if (b.snap) { b.d = 0; b.tgt = 0; b.snap = false; } else if (!b.held) b.d = b.tgt; b.v = 0; b.vp = 0; b.spinV = 0; b.u.fill(0); b.uv.fill(0); b.swing = b.swingV = 0; } ov.d = ov.tgt; ov.v = 0; ov.u.fill(0); ov.uv.fill(0); cam = camT; }
  function frame(t) {
    beat = 0; if (gone) return; const dt = Math.min(.033, Math.max(0, t - last) / 1000 || .016); last = t; let n = Math.max(1, Math.round(dt * 120)); const h = dt / n;
    while (n--) { B.forEach((b, i) => stepBlind(b, i, h)); stepOver(h); }
    cam += (camT - cam) * Math.min(1, dt * 9); if (Math.abs(camT - cam) < .3) cam = camT;
    paint(); place(); if (moving() && near) wake();
  }
  const wake = () => { if (gone || beat || !W) return; if (still.matches) { settle(); want = true; paint(); place(); return; } if (!near) return; last = performance.now(); beat = requestAnimationFrame(frame); };
  const go = () => { if (still.matches) { settle(); want = true; paint(); place(); } else wake(); };
  /* ---- the screen ---- */
  function open_() {
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
    if (!gl) { root.setAttribute('data-still', ''); return; }
    const sh = (t, s) => { const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q)); return q; };
    try { pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }')); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr); } catch (e) { gl = null; root.setAttribute('data-still', ''); return; }
    root.removeAttribute('data-still'); U = {};
    const mk = (unit, rgba) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(rgba)); for (const [m, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, m, v); gl.uniform1i(gl.getUniformLocation(pr, unit < 5 ? 'T' + unit : 'TL'), unit); return t; };
    tex = [0, 1, 2, 3, 4].map((i) => mk(i, [170, 150, 120, 255])); texL = mk(5, [0, 0, 0, 0]);
    B.forEach((b, i) => upload(i)); names();
  }
  const set = (n, v) => { const l = (U[n] ??= gl.getUniformLocation(pr, n)); if (l === null) return; if (typeof v === 'number') gl.uniform1f(l, v); else if (v.length === 2) gl.uniform2fv(l, v); else if (v.length === 3) gl.uniform3fv(l, v); else if (v.length === 4) gl.uniform4fv(l, v); else gl.uniform4fv(l, v); };
  function paint() {
    if (!gl || !W || !L || !ink) return; const S = L.S, n = B.length, WA = new Float32Array(20), WB = new Float32Array(20), WC = new Float32Array(20), WD = new Float32Array(20), WE = new Float32Array(20), wv = new Float32Array(96);
    B.forEach((b, i) => { const g = geo(i); WA.set([g.xl, g.xr, b.d, b.spin], i * 4); WB.set([g.r, b.tilt * S, 0, i * 1.7 + 1], i * 4); WC.set([g.rx, g.ry, b.asp, b.foc[0]], i * 4); WD.set([b.lAsp, b.foc[1], b.lU, 1], i * 4); WE.set([g.ax, g.ay, b.texW, .04 * S], i * 4); for (let k = 0; k < N; k++) wv[i * 16 + k] = b.u[k] / S; });
    for (let k = 0; k < N; k++) wv[80 + k] = ov.u[k] / H;
    gl.viewport(0, 0, cv.width, cv.height); set('R', [W, H]); set('dpr', R); set('S', S); set('yT', L.yT); set('nW', n); set('uSun', o.sun / 100); set('uPitch', S / 310 * o.weave / 100); set('uPrint', o.print / 100);
    set('cWall', ink.wall); set('cFrame', ink.frame); set('cCanvas', ink.canvas); set('WA[0]', WA); set('WB[0]', WB); set('WC[0]', WC); set('WD[0]', WD); set('WE[0]', WE); set('wv[0]', wv);
    const p = B[ov.pic] || B[0], sc = H * .9, Lt = H * .965, hemB = .104 * sc, hemY = -hemB * 1.3 + ov.d * (Lt + hemB * 1.3);
    set('OA', ov.d > .0005 && p ? [hemY, Lt, 91.3, sc] : [0, 0, 0, sc]); set('OB', p ? [p.asp, p.foc[0], p.foc[1], p.texW] : [0, .5, .5, 800]); set('OC', p ? [p.lAsp, p.lU, B.indexOf(p), B.indexOf(p)] : [0, 0, 0, 0]);
    gl.drawArrays(gl.TRIANGLES, 0, 3); want = false;
  }
  /* ---- the hands: real elements over the picture ---- */
  function place() {
    if (!L) return; const S = L.S;
    B.forEach((b, i) => {
      const g = geo(i), t = Math.max(g.hemY, g.yA + 48) - (g.yA - g.r), cw = g.o1x - g.o0x - .012 * S;
      b.open.style.transform = 'translate(' + (g.o0x + .004 * S).toFixed(1) + 'px,' + (g.yA - g.r).toFixed(1) + 'px)'; b.open.style.width = cw.toFixed(1) + 'px'; b.open.style.height = t.toFixed(1) + 'px';
      b.ring.style.transform = 'translate(' + (g.rx - 28).toFixed(1) + 'px,' + (g.ry - 28).toFixed(1) + 'px)';
      const v = Math.round((1 - b.d) * 100); if (b.ring.getAttribute('aria-valuenow') !== String(v)) { b.ring.setAttribute('aria-valuenow', String(v)); b.ring.setAttribute('aria-valuetext', b.name + ', ' + Math.round(b.d * 100) + ' per cent down'); }
    });
  }
  function reveal(i) { if (!L) return; const g = geo(i), vis = g.o1x > 20 && g.o0x < W - 20 && g.rx > 30 && g.rx < W - 30; if (!vis) { camT = clamp(W / 2 - (g.xl - cam + (g.xr - g.xl) / 2), -L.lim, L.lim); go(); } }
  function openPic(i) {
    if (ov.tgt || !B[i]) return; ov.pic = i; ov.from = B[i].open; ov.tgt = 1; hands.inert = true; close.hidden = false; close.setAttribute('aria-label', 'Close ' + B[i].name); close.focus({ focusVisible: false }); go();
    root.dispatchEvent(new CustomEvent('mt-open', { bubbles: true, detail: { index: i, name: B[i].name, src: B[i].src } }));
  }
  function shut() { if (!ov.tgt) return; ov.tgt = 0; hands.inert = false; close.hidden = true; (ov.from || hands.querySelector('button'))?.focus({ focusVisible: true }); go(); }
  function wire(b, i) {
    const el = b.ring, ratio = () => root.getBoundingClientRect().width / (root.offsetWidth || 1);
    on(el, 'pointerdown', (e) => { if (e.button) return; el.setPointerCapture(e.pointerId); b.snap = false; b.held = { y: e.clientY, x: e.clientX, d: b.d }; b.tgt = b.d; go(); });
    on(el, 'pointermove', (e) => { if (!b.held) return; const k = ratio(), g = geo(i); b.tgt = clamp(b.held.d + (e.clientY - b.held.y) / k / g.Lr); b.swingT = clamp((e.clientX - b.held.x) / k / (L.S * .3), -.5, .5); go(); });
    const drop = () => { if (!b.held) return; b.held = null; b.swingT = 0; if (b.d < SNAP) { b.snap = true; b.bounce = 0; } else b.tgt = clamp(b.d + b.v * .05); go(); };
    on(el, 'pointerup', drop); on(el, 'pointercancel', drop);
    on(el, 'keydown', (e) => {
      const s = { ArrowUp: -.05, ArrowRight: -.05, ArrowDown: .05, ArrowLeft: .05, PageUp: -.2, PageDown: .2 }[e.key]; let hit = false;
      if (s !== undefined) { b.tgt = clamp(b.tgt + s); hit = true; } else if (e.key === 'Home') { b.tgt = 1; hit = true; } else if (e.key === 'End') { b.tgt = 0; b.snap = true; b.bounce = 0; hit = true; } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPic(i); return; }
      if (!hit) return; e.preventDefault(); b.snap = b.snap && e.key === 'End'; clearTimeout(b.tmr); timers.delete(b.tmr);
      if (b.tgt < SNAP && e.key !== 'End') { b.tmr = setTimeout(() => { timers.delete(b.tmr); if (!b.held && b.tgt < SNAP) { b.snap = true; b.bounce = 0; go(); } }, 450); timers.add(b.tmr); }
      go();
    });
    on(el, 'focus', () => reveal(i)); on(b.open, 'focus', () => reveal(i));
    on(b.open, 'click', () => { if (pan.moved) { pan.moved = false; return; } openPic(i); });
  }
  const pan = { x: 0, id: -1, moved: false, c0: 0, y: 0 };
  on(root, 'pointerdown', (e) => { if (e.target.closest && e.target.closest('.mt-roller-blinds__ring')) return; pan.x = e.clientX; pan.y = e.clientY; pan.id = e.pointerId; pan.moved = false; pan.c0 = camT; });
  on(root, 'pointermove', (e) => { if (pan.id !== e.pointerId || !L || !L.lim) return; const dx = e.clientX - pan.x; if (!pan.moved && Math.abs(dx) > 9 && Math.abs(dx) > Math.abs(e.clientY - pan.y)) { pan.moved = true; } if (pan.moved) { try { root.setPointerCapture(e.pointerId); } catch (x) { /* already captured */ } camT = clamp(pan.c0 + dx / ((root.getBoundingClientRect().width / (root.offsetWidth || 1)) || 1), -L.lim * 1.0, L.lim); cam = camT; paint(); place(); } });
  for (const k of ['pointerup', 'pointercancel']) on(root, k, (e) => { if (pan.id === e.pointerId) { pan.id = -1; if (pan.moved) setTimeout(() => { pan.moved = false; }, 0); } });
  on(close, 'click', shut); on(root, 'keydown', (e) => { if (e.key === 'Escape' && ov.tgt) { e.preventDefault(); shut(); } });
  const see = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { want = true; paint(); if (moving()) wake(); } else { cancelAnimationFrame(beat); beat = 0; } }); see.observe(root);
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; R = Math.min(2, devicePixelRatio || 1); while (W * H * R * R > 4.4e6 && R > 1) R = Math.max(1, R - .25); cv.width = Math.round(W * R); cv.height = Math.round(H * R); if (!gl && !pr && !root.hasAttribute('data-still')) open_(); lay(); place(); want = true; paint(); });
  const look = new MutationObserver(() => { const n = ['--wall', '--frame', '--canvas', '--mt-surface'].map((v) => root.style.getPropertyValue(v)).join(); if (n === worn) return; worn = n; colours(); paint(); });
  look.observe(root, { attributes: true, attributeFilter: ['style'] });
  on(cv, 'webglcontextlost', (e) => { e.preventDefault(); gl = null; pr = null; });
  on(cv, 'webglcontextrestored', () => { open_(); paint(); });
  colours(); build(); document.fonts.load('700 40px "Hubot Sans"', 'Bottles').then(() => { if (!gone) names(); }); size.observe(root);
  return {
    update(v) { const was = o.pictures; o = { ...o, ...v }; colours(); if (o.pictures !== was) { if (ov.tgt) { ov.tgt = 0; ov.d = 0; hands.inert = false; close.hidden = true; } build(); } else { want = true; paint(); } },
    destroy() { gone = true; cancelAnimationFrame(beat); for (const t of timers) clearTimeout(t); for (const b of B) { clearTimeout(b.tmr); if (b.img) b.img.onload = null; } off.abort(); size.disconnect(); see.disconnect(); look.disconnect(); hands.replaceChildren(); hands.inert = false; close.hidden = true; gl?.getExtension('WEBGL_lose_context')?.loseContext(); cv.replaceWith(first); },
  };
}
