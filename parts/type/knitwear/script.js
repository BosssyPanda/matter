// Knitwear. The word is turned into a chart of stitches (one cell, one stitch, cells wider than high), and one full-screen shader
// draws the jumper: for every pixel it finds the stitch it lies in and its neighbours, builds each leg of the V as a twisted tube
// (height, direction, plies, fuzz), and lights it with a lamp at the upper left, soft shadows and occlusion from the neighbouring yarn.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const RH = 0.8;
const PATTERNS = ['Zigzag', 'Diamonds', 'Squares'];
const TIERS = [{ rh: 6, ph: 7, mv: 3, mx: 3 }, { rh: 5, ph: 5, mv: 2, mx: 3 }, { rh: 4, ph: 3, mv: 2, mx: 2 }];
const HR = 8;
const UNIFORMS = ['u_res', 'u_cw', 'u_grid', 'u_rh', 'u_map', 'u_rnd', 'u_cloth', 'u_lett', 'u_band', 'u_ptr', 'u_ring', 'u_front', 'u_fuzz'];
const MAXCHARS = 48;

const parseColour = (() => {
  let cv = null, cx = null;
  return (css, fallback) => {
    cv = cv || document.createElement('canvas'); cv.width = cv.height = 1; cx = cx || cv.getContext('2d', { willReadFrequently: true });
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = fallback; try { cx.fillStyle = css; } catch { /* keep the fallback */ }
    cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  };
})();
const lin = (c) => c.map((v) => Math.pow(v / 255, 2.2));
const luma = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
/** A colour that sits too close to its ground is pushed towards white or black until the two can be told apart. */
function apart(c, ref, ratio) {
  const a = luma(c), b = luma(ref), r = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  if (r >= ratio) return c;
  const to = b < 0.2 ? 1 : 0, t = clamp((ratio - r) / ratio + 0.3, 0.3, 0.75);
  return c.map((v) => v + (to - v) * t);
}
/** The size in the layout, also while the block around it flies in or turns. */
const boxOf = (el) => ({ w: el.offsetWidth || parseFloat(getComputedStyle(el).width) || 0, h: el.offsetHeight || parseFloat(getComputedStyle(el).height) || 0 });

const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform vec2 u_res; uniform float u_cw; uniform vec2 u_grid; uniform float u_rh;
uniform sampler2D u_map; uniform sampler2D u_rnd;
uniform vec3 u_cloth; uniform vec3 u_lett; uniform vec3 u_band;
uniform vec4 u_ptr; uniform vec2 u_ring; uniform float u_front; uniform float u_fuzz;
out vec4 o;
const float RH = .8, NEG = -9., HP = 1.25, TAU = 6.2831853;
const vec3 LD = vec3(-.4964, .5460, .6750);
const vec2 L2 = vec2(-.6726, .7400);

float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
// four random numbers that belong to one stitch (a small texture, so no hashing per tube)
vec4 rnd(float i, float J) { return texelFetch(u_rnd, ivec2(int(mod(i, u_grid.x)), int(mod(J, u_grid.y))), 0); }

// a few wide soft folds: height and its slope
vec3 foldZ(vec2 p) {
  const float F = .06;
  vec2 k1 = vec2(5.1, 2.3), k2 = vec2(-2.6, 6.2), k3 = vec2(8.3, -4.4);
  float a1 = dot(k1, p) + .7, a2 = dot(k2, p) + 2.1, a3 = dot(k3, p) + 4.;
  return vec3(F * (.5 * sin(a1) + .35 * sin(a2) + .18 * sin(a3)), F * (.5 * cos(a1) * k1 + .35 * cos(a2) * k2 + .18 * cos(a3) * k3));
}

bool gD; float gZ, gZ2, gNear, gOpen, gWE;
vec2 gB, gT; float gR, gSide, gId; vec4 gH;
float gFS, gFZ, gFR, gFId; vec2 gFB, gFT; vec4 gFH;

// one strand of yarn: a tube from B (bottom) to T (top) with heights z0..z1 along it
void consider(vec2 q, vec2 B, vec2 T, float r, float z0, float z1, float side, vec4 h, float id) {
  vec2 ax = T - B; float l2 = dot(ax, ax);
  float t = clamp(dot(q - B, ax) / l2, 0., 1.);
  float d = length(q - B - ax * t);
  if (!gD) { if (d >= r) return; float zz = mix(z0, z1, t) + sqrt(r * r - d * d); if (zz > gZ) gZ = zz; return; }
  float al = t * sqrt(l2);
  float rr = r * (1. + .08 * u_fuzz * sin(al * 17. + h.x * 40.) * sin(al * 7.3 + h.y * 20.));
  float e = d - rr;
  gNear = min(gNear, e * u_cw);
  if (e > -.03 && e < .3) {
    float ze = mix(z0, z1, t) + .5 * rr, fs = ze - 4. * abs(e);
    if (fs > gFS) { gFS = fs; gFZ = ze; gFB = B; gFT = T; gFR = rr; gFH = h; gFId = id; }
  }
  if (e >= 0.) return;
  float zz = mix(z0, z1, t) + sqrt(rr * rr - d * d);
  if (zz > gZ) { gZ2 = gZ; gZ = zz; gB = B; gT = T; gR = rr; gSide = side; gH = h; gId = id; gWE = e * u_cw; } else if (zz > gZ2) gZ2 = zz;
}

vec3 rowState(float J) {
  if (u_front > 1e3) return vec3(1., 0., 0.);
  float age = u_front - J;
  if (age <= 0.) return vec3(0.);
  return vec3(smoothstep(0., .7, age), 1. - smoothstep(.1, 2.6, age), .07 * exp(-1.3 * age) * cos(age * 1.5));
}

void stitch(vec2 q, float i, float J, vec3 rs) {
  vec4 h = rnd(i, J);
  float op = clamp(rs.y + gOpen, 0., 1.);
  float sw = 1. + .16 * (h.x - .5);
  vec2 C = vec2(i + .5 + .08 * (h.y - .5), J * RH + .4 + .05 * (h.z - .5) + rs.z * RH);
  float r = .205 * (1. + .14 * (h.w - .5)) * (1. - .32 * op) * rs.x;
  float sp = .36 * sw * (1. + 1.15 * op);
  float zj = .03 * (h.z - .5);
  float id = 0.;
  if (gD) id = floor(texelFetch(u_map, ivec2(int(clamp(i, 0., u_grid.x - 1.)), int(clamp(J, 0., u_grid.y - 1.))), 0).r * 255. / 80. + .5);
  consider(q, C + vec2(-.05 * sw, -.38), C + vec2(-sp, .46), r, .16 + zj, -.02 + zj, -1., h, id);
  consider(q, C + vec2(.05 * sw, -.38), C + vec2(sp, .46), r, .148 + zj, -.032 + zj, 1., h, id);
}

void stitchRow(vec2 q, float J) {
  vec3 rs = rowState(J); if (rs.x < .001) return;
  float i0 = floor(q.x), m = .25 + .3 * gOpen;
  for (int a = -1; a <= 1; a++) { float i = i0 + float(a); if (q.x < i - m || q.x > i + 1. + m) continue; stitch(q, i, J, rs); }
}

void ribRow(vec2 q, float J) {
  vec3 rs = rowState(J); if (rs.x < .001) return;
  float k0 = floor(q.x / HP);
  for (int a = -1; a <= 1; a++) {
    float k = k0 + float(a), cx = k * HP + .5;
    float dx = q.x - cx;
    if (abs(dx) > 1.) continue;
    vec4 h = rnd(k, J);
    float yc = J * RH + .4 + .04 * (h.z - .5) + rs.z * RH, r = .225 * (1. + .12 * (h.w - .5)) * rs.x;
    float zj = .03 * (h.z - .5);
    float sw = 1. + .12 * (h.x - .5);
    consider(q, vec2(cx - .04 * sw, yc - .38), vec2(cx - .2 * sw, yc + .46), r, .17 + zj, -.01 + zj, -1., h, 0.);
    consider(q, vec2(cx + .04 * sw, yc - .38), vec2(cx + .2 * sw, yc + .46), r, .158 + zj, -.022 + zj, 1., h, 0.);
    float vx = k * HP + 1.125;
    if (abs(q.x - vx) < .5) {
      vec4 g = rnd(k + 5., J + 3.);
      consider(q, vec2(vx - .3, yc - .17 + .03 * (g.x - .5)), vec2(vx + .3, yc - .15 - .03 * (g.x - .5)), .15 * rs.x, -.05, -.06, 1., g, 3.);
      consider(q, vec2(vx - .3, yc + .23 + .03 * (g.y - .5)), vec2(vx + .3, yc + .25 - .03 * (g.y - .5)), .15 * rs.x, -.05, -.06, 1., g.yxwz, 3.);
    }
  }
}

void rowTubes(vec2 q, float J) {
  if (J < 0.) return;
  if (J < u_rh) ribRow(q, J); else stitchRow(q, J);
}

float field(vec2 q) {
  float J = floor(q.y / RH), f = q.y - J * RH;
  gZ = NEG; gZ2 = NEG;
  for (int d = 0; d < 3; d++) {
    if ((d == 1 && f <= .34) || (d == 2 && f >= .58)) continue;
    rowTubes(q, d == 0 ? J : (d == 1 ? J + 1. : J - 1.));
  }
  return gZ;
}

vec3 colOf(float id) { return id < .5 ? u_cloth : (id < 1.5 ? u_lett : (id < 2.5 ? u_band : u_cloth * .8)); }

// asIn.x < 0: work out occlusion and shadow here; otherwise take them from the centre sample (supersampling)
vec3 shade(vec2 pd, vec2 asIn, bool hairOn, out vec4 hairOut, out vec2 asOut, out float flag) {
  vec2 v = pd - u_ptr.xy; float r = length(v) + 1e-3, R = u_ptr.z, x = r / R;
  float g = exp(-x * x), amp = u_ptr.w;
  vec2 pm = pd - v * (.5 * amp * g);
  float rwv = 0.;
  if (u_ring.y > 0.) { float rx = (r - u_ring.x) / (.55 * R); rwv = -rx * exp(-rx * rx) * 1.6 * u_ring.y; pm -= v / r * rwv * R * .12; }
  gOpen = clamp(amp * exp(-.7 * x * x) + max(0., rwv) * .35, 0., 1.);
  vec2 pp = vec2(pm.x, u_res.y - pm.y);
  vec3 fz = foldZ(pp / max(u_res.x, u_res.y));
  vec2 q = pp / u_cw + fz.yz * 2.2;
  vec2 tiltP = vec2(v.x, -v.y) / r * (amp * .60 * x * g + rwv * .12);
  hairOut = vec4(0.);
  float foldF = dot(normalize(vec3(-fz.yz * 1.6, 1.)), LD) / LD.z;
  if (u_front < 1e3 && q.y / RH > u_front + 1.2) { asOut = vec2(-1.); flag = 0.; return (u_cloth * .36 + vec3(.004)) * foldF; }
  gD = true; gNear = 1e3; gFS = -99.; gZ2 = NEG;
  field(q);
  float z0 = gZ, z2 = gZ2, nearE = gNear;
  vec3 warm = vec3(1., .60, .24);
  vec3 col;
  asOut = vec2(-1.);
  if (z0 <= NEG + .5) {
    col = u_cloth * .36 + vec3(.004) + warm * pow(gOpen, 1.3) * .8 * smoothstep(0., .6, u_front - floor(q.y / RH));
  } else {
    vec2 bB = gB, bT = gT; float bR = gR, bId = gId; vec4 bH = gH;
    vec2 ax = bT - bB; float Lx = length(ax); vec2 tn = ax / Lx, mn = vec2(-tn.y, tn.x);
    vec2 rel = q - bB; float s = dot(rel, tn), ds = dot(rel, mn);
    float a = clamp(ds / bR, -.995, .995), ca = sqrt(1. - a * a), th = asin(a);
    float P = .30 * (.92 + .16 * bH.x);
    float fade = smoothstep(1.2, 2.4, P * u_cw);
    float ph = TAU * s / P + 3. * th + bH.y * TAU;
    float bp = -.5 * sin(ph), b = .5 + .5 * cos(ph);
    float A = .15 * fade;
    vec3 t3 = vec3(tn, 0.), eth = vec3(ca * mn, -a), nn = vec3(a * mn, ca);
    nn = normalize(nn - A * bR * bp * TAU / P * t3 - A * bp * 3. * eth);
    float plyAO = mix(1., .6 + .52 * b, fade);
    float fib = .9 + .2 * vn(vec2(ds / bR * 5. + bH.z * 9., s * 5.)) + .1 * fade * (vn(vec2(ds * 70., s * 11.)) - .5);
    float ao, key;
    if (asIn.x >= 0.) { ao = asIn.x; key = asIn.y; }
    else {
      gD = false;
      ao = 0.; float s1 = 0.;
      for (int k = 0; k < 4; k++) {
        float ang = float(k) * 2.0944 + .7;
        float fv = field(k < 3 ? q + vec2(cos(ang), sin(ang)) * .17 : q + L2 * .18);
        if (k < 3) ao += smoothstep(0., .16, fv - z0 - .02); else s1 = fv;
      }
      ao = 1. - .6 * ao / 3.;
      key = 1. - .72 * smoothstep(0., .14, s1 - (z0 + .18 * .92));
      gD = true;
    }
    asOut = vec2(ao, key);
    vec3 nf = normalize(nn + vec3(-fz.yz * 2.4 + tiltP, 0.));
    float ndl = dot(nf, LD);
    float diff = pow(clamp((ndl + .45) / 1.45, 0., 1.), 1.1);
    vec3 alb = colOf(bId) * (1. + .12 * (bH.w - .5)) * fib;
    vec3 c = alb * (vec3(1., .96, .90) * 1.15 * diff * key + vec3(.62, .72, .96) * (.42 + .16 * nf.y) * ao * ao);
    c += alb * warm * .10 * max(0., dot(nf, normalize(vec3(.6, -.5, .4)))) * ao;
    float rim = pow(1. - nf.z, 2.4);
    c += mix(alb, vec3(1.), .10) * rim * .24 * (.3 + diff) * (.5 + .5 * ao);
    c *= plyAO * (1. + 4. * fz.x);
    c += warm * gOpen * (.16 * (1. - nf.z) + .03) * (.4 + .6 * ao);
    col = c;
  }
  // fuzz: single hairs standing off the nearest yarn, only where that yarn is at the top
  if (hairOn && gFS > -50. && u_fuzz > .01 && gFId < 2.5 && gFZ > max(z0, NEG) - .1) {
    vec2 ax = gFT - gFB; float Lx = length(ax); vec2 tn = ax / Lx, mn = vec2(-tn.y, tn.x);
    vec2 rel = q - gFB; float s = dot(rel, tn), d = dot(rel, mn), sg = d < 0. ? -1. : 1., ad = abs(d);
    const float HS = .12, WD = .034;
    float kc0 = floor(s / HS), cov = 0., lit = .5;
    for (int k = -2; k <= 1; k++) {
      float kc = kc0 + float(k); vec4 hh = rnd(kc + sg * 37., gFH.x * 61.);
      if (hh.x < .12 + .3 * u_fuzz) {
        float s0 = (kc + hh.y) * HS, phi = (hh.z - .5) * 1.7, lam = (.08 + .20 * hh.w) * (.5 + u_fuzz);
        vec2 dir = vec2(sin(phi), cos(phi)), w = vec2(s - s0, ad - gFR * .9);
        float t = clamp(dot(w, dir), 0., lam);
        float cc = smoothstep(WD, WD * .25, length(w - dir * t)) * (1. - .55 * t / lam);
        if (cc > cov) { cov = cc; vec2 hd = tn * dir.x + mn * sg * dir.y; lit = .5 + .5 * dot(normalize(hd), L2); }
      }
    }
    cov *= smoothstep(.3, .9, WD * u_cw);
    vec3 base = colOf(gFId);
    vec3 hc = base * (.55 + 1.2 * lit) + vec3(.9, .95, 1.) * .012 * lit;
    hairOut = vec4(hc * foldF, cov * .7 * (u_front > 1e3 ? 1. : clamp(u_front - floor(q.y / RH) - .4, 0., 1.)));
  }
  col *= foldF;
  flag = (z0 > NEG + .5 ? (-gWE < 1.6 || z0 - z2 < .04) : nearE < 1.6) ? 1. : 0.;
  return col;
}

void main() {
  vec2 pd = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  float fl = 0.; vec2 as = vec2(-1.), use = vec2(-1.); vec4 hair = vec4(0.), hk; vec3 c = vec3(0.), acc = vec3(0.);
  for (int k = 0; k < 3; k++) {
    vec2 off = k == 0 ? vec2(0.) : (k == 1 ? vec2(-.25, .25) : vec2(.25, -.25));
    vec2 ask; float flk;
    vec3 ck = shade(pd + off, k == 0 ? vec2(-1.) : use, k == 0, hk, ask, flk);
    if (k == 0) { c = ck; hair = hk; fl = flk; use = ask.x < 0. ? vec2(.8, .7) : ask; acc = ck; if (fl < .5) break; }
    else acc += ck;
  }
  if (fl > .5) c = acc / 3.;
  c = mix(c, hair.rgb, hair.a);
  c = c / (1. + c * .16);
  c = pow(c, vec3(.4545));
  c += (h21(gl_FragCoord.xy) - .5) / 255.;
  o = vec4(c, 1.);
}`;

// ---------------------------------------------------------------- letters on the chart
// An alphabet drawn stitch by stitch, nine rows high with stems of two stitches, as knitters draw it. Letters that are not in it are taken from the page's typeface.
const CHART = {
  A: "..###..|.#####.|##...##|##...##|#######|#######|##...##|##...##|##...##",
  B: "######.|#######|##...##|######.|######.|##...##|##...##|#######|######.",
  C: ".#####.|#######|##...##|##.....|##.....|##.....|##...##|#######|.#####.",
  D: "#####..|######.|##..###|##...##|##...##|##...##|##..###|######.|#####..",
  E: "######|######|##....|#####.|#####.|##....|##....|######|######",
  F: "######|######|##....|#####.|#####.|##....|##....|##....|##....",
  G: ".#####.|#######|##.....|##.....|##.####|##.####|##...##|#######|.#####.",
  H: "##...##|##...##|##...##|#######|#######|##...##|##...##|##...##|##...##",
  I: "##|##|##|##|##|##|##|##|##",
  J: "....##|....##|....##|....##|....##|....##|##..##|######|.####.",
  K: "##...##|##..###|##.###.|#####..|####...|#####..|##.###.|##..###|##...##",
  L: "##....|##....|##....|##....|##....|##....|##....|######|######",
  M: "##......##|###....###|####..####|##########|##.####.##|##..##..##|##......##|##......##|##......##",
  N: "##....##|###...##|####..##|#####.##|########|##.#####|##..####|##...###|##....##",
  O: ".#####.|#######|##...##|##...##|##...##|##...##|##...##|#######|.#####.",
  P: "######.|#######|##...##|##...##|#######|######.|##.....|##.....|##.....",
  Q: ".#####.|#######|##...##|##...##|##...##|##.#.##|##.####|######.|.###.##",
  R: "######.|#######|##...##|##...##|######.|#####..|##.##..|##..##.|##...##",
  S: ".#####.|#######|##.....|######.|.######|.....##|##...##|#######|.#####.",
  T: "########|########|...##...|...##...|...##...|...##...|...##...|...##...|...##...",
  U: "##...##|##...##|##...##|##...##|##...##|##...##|##...##|#######|.#####.",
  V: "##....##|##....##|##....##|##....##|.##..##.|.##..##.|..####..|..####..|...##...",
  W: "##......##|##......##|##......##|##..##..##|##.####.##|##########|####..####|###....###|##......##",
  X: "##....##|##....##|.##..##.|..####..|...##...|..####..|.##..##.|##....##|##....##",
  Y: "##....##|##....##|.##..##.|.##..##.|..####..|...##...|...##...|...##...|...##...",
  Z: "#######|#######|....###|...###.|..###..|.###...|###....|#######|#######",
  "0": ".####.|######|##..##|##..##|##..##|##..##|##..##|######|.####.",
  "1": "..##|.###|####|..##|..##|..##|..##|..##|..##",
  "2": ".#####.|#######|##...##|....###|...###.|..###..|.###...|#######|#######",
  "3": ".#####.|#######|.....##|..####.|..####.|.....##|##...##|#######|.#####.",
  "4": "....###.|...####.|..##.##.|.##..##.|##...##.|########|########|.....##.|.....##.",
  "5": "#######|#######|##.....|######.|#######|.....##|##...##|#######|.#####.",
  "6": ".#####.|#######|##.....|######.|#######|##...##|##...##|#######|.#####.",
  "7": "#######|#######|.....##|....##.|....##.|...##..|...##..|..##...|..##...",
  "8": ".#####.|#######|##...##|.#####.|.#####.|##...##|##...##|#######|.#####.",
  "9": ".#####.|#######|##...##|##...##|#######|.######|.....##|#######|.#####.",
  ".": "..|..|..|..|..|..|..|##|##",
  ",": "...|...|...|...|...|...|...|.##|.##|##.",
  "!": "##|##|##|##|##|##|..|##|##",
  "?": ".#####.|#######|##...##|....###|...###.|...##..|.......|...##..|...##..",
  "-": "....|....|....|####|####|....|....|....|....",
  "'": "##|##|##|..|..|..|..|..|..",
  ":": "..|..|##|##|..|..|##|##|..",
  "&": ".####...|######..|##..##..|.####...|####..##|##.####.|##..###.|########|.####.##",
  "+": "......|......|..##..|..##..|######|######|..##..|..##..|......",
  "/": ".....##|.....##|....##.|....##.|...##..|..##...|..##...|.##....|.##....",
};
const glyphCache = new Map();
let pen = null;
/** One letter as stitches: its ink measured, snapped to whole columns, rows from one above the capitals to two below the line. */
function rasterGlyph(font, ch, Hl) {
  const key = `${font.weight}|${font.family}|${Hl}|${ch}`; let g = glyphCache.get(key); if (g) return g;
  if (Hl === 9 && CHART[ch]) { // row 0 of the result is the one above the capitals
    const lines = CHART[ch].split('|'), w = lines[0].length, nr = Hl + 4, rows = new Uint8Array(nr * w); lines.forEach((l, y) => [...l].forEach((q, x) => { if (q === '#') rows[(y + 1) * w + x] = 1; }));
    g = { w, rows, nr }; glyphCache.set(key, g); return g;
  }
  const W = Math.ceil(Hl * HR * 2.4) + 48, H = (Hl + 7) * HR + 16;
  if (!pen) pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  pen.canvas.width = W; pen.canvas.height = H;
  pen.font = `${font.weight} 100px ${font.family}`; const cap = pen.measureText('H').actualBoundingBoxAscent || 72;
  pen.font = `${font.weight} ${(Hl * HR / cap) * 100}px ${font.family}`;
  const baseY = HR * 2 + Hl * HR;
  pen.clearRect(0, 0, W, H); pen.fillStyle = '#000'; pen.strokeStyle = '#000'; pen.lineWidth = HR * 0.42; pen.lineJoin = 'round'; pen.textBaseline = 'alphabetic';
  pen.fillText(ch, 24, baseY); pen.strokeText(ch, 24, baseY);
  const d = pen.getImageData(0, 0, W, H).data; let x0 = 1e9, x1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 60) { if (x < x0) x0 = x; if (x > x1) x1 = x; }
  if (x1 < 0) { g = { w: 0, rows: null }; glyphCache.set(key, g); return g; }
  const wc = Math.max(1, Math.round((x1 - x0 + 1) / (1.25 * HR))), sw = (x1 - x0 + 1) / wc, nr = Hl + 4, rows = new Uint8Array(nr * wc);
  for (let r = 0; r < nr; r++) {
    const ya = baseY - Hl * HR + (r - 1) * HR;
    for (let c = 0; c < wc; c++) {
      let sum = 0, n = 0; const xa = x0 + c * sw;
      for (let y = 0; y < HR; y++) { const py = ya + y; for (let x = 0; x < sw; x++) { const px = Math.floor(xa + x); n++; if (py >= 0 && py < H) sum += d[(py * W + px) * 4 + 3]; } }
      rows[r * wc + c] = sum / n / 255 > 0.5 ? 1 : 0;
    }
  }
  g = { w: wc, rows, nr }; glyphCache.set(key, g); return g;
}

const bandAt = (pat, x, y, ph) => {
  if (pat === 'Diamonds') { const T = ph + 1, c = (ph - 1) / 2, dx = Math.abs((((x % T) + T) % T) - c), dy = Math.abs(y - c); return dx + dy === c || dx + dy === 0; }
  if (pat === 'Squares') return ((x >> 1) + (y >> 1)) % 2 === 0;
  const per = 2 * (ph - 2), m = ((x % per) + per) % per, z = m <= ph - 2 ? m : per - m; return y === z || y === z + 1;
};

// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  let o = { gauge: 100, fuzz: 55, pattern: 'Zigzag', ...options };
  const titleEl = root.querySelector('[data-text="title"]'), keyBtn = root.querySelector('.mt-knitwear__key');
  const cv = document.createElement('canvas'); cv.className = 'mt-knitwear__cloth'; cv.setAttribute('aria-hidden', 'true'); root.prepend(cv);
  const probes = ['--c-cloth', '--c-letters', '--c-band'].map((v) => { const p = document.createElement('i'); p.setAttribute('aria-hidden', 'true'); p.style.cssText = `position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;background-color:var(${v})`; root.append(p); return p; });
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');

  let dead = false, W = 0, H = 0, dpr = 1, raf = 0, last = 0, visible = true, buildId = 0, ready = false, ctxLost = false, started = false;
  let gl = null, prog = null, uni = null, texMap = null, texRnd = null, par = null, shaders = [];
  let colours = [[0.01, 0.02, 0.05], [0.75, 0.36, 0.01], [0.57, 0.03, 0.01]];
  let linked = false, lastText = '', cw = 20, Nc = 40, Nr = 40, Rv = 30, rh = 6, lateFace = '';
  let kT0 = -1, kDur = 1400, front = 1e4, kCut = 0, finishing = false, tiles = [], dirtyAll = false;
  let a = 0, av = 0, target = 0, px = -1e4, py = -1e4, tx = -1e4, ty = -1e4, ringT0 = -1, ringAmp = 0, inside = false, box = null;
  const RING_END = 1.6;

  const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  function readStyle() {
    const [c, l, b] = probes.map((p, i) => lin(parseColour(getComputedStyle(p).backgroundColor, ['#1F3463', '#E0A21B', '#C8321F'][i])));
    colours = [c, apart(l, c, 2.2), apart(b, c, 1.8)];
  }
  function fontOf() {
    const cs = getComputedStyle(titleEl); return { family: cs.fontFamily || 'sans-serif', weight: cs.fontWeight || '400' };
  }
  async function fontReady(font) {
    if (!document.fonts || !document.fonts.load) return;
    const face = `${font.weight} 100px ${font.family}`, loads = document.fonts.load(face, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    let t = 0; const timeout = new Promise((res) => { t = setTimeout(() => res('late'), 1600); });
    try {
      if (await Promise.race([loads, timeout]) === 'late' && lateFace !== face) { lateFace = face; loads.then((f) => { if (f.length && !dead) rebuild(false); }, () => {}); }
    } catch { /* the stack's fallback face is used */ }
    clearTimeout(t);
  }

  // ---------------------------------------------------------------- the chart
  function plan(text, font) {
    const str = text.toUpperCase().slice(0, MAXCHARS).trim();
    const words = str.split(' ').filter(Boolean); if (!words.length) words.push(' ');
    const sets = [];
    for (const Hl of [9, 11, 13, 17]) {
      if (Hl > 9 && ([...str].length > (Hl > 13 ? 4 : 9) || [...str].every((c) => c === ' ' || CHART[c]))) break;
      const ws = words.map((w) => [...w].map((ch) => rasterGlyph(font, ch, Hl)).filter((g) => g.w > 0));
      const wid = ws.map((gs) => gs.reduce((q, g) => q + g.w, 0) + Math.max(0, gs.length - 1));
      const n = words.length, pre = [0]; for (let i = 0; i < n; i++) pre.push(pre[i] + wid[i]);
      const span = (i, j) => pre[j] - pre[i] + 3 * (j - i - 1);
      for (let L = 1; L <= Math.min(3, n); L++) {
        let best = null;
        const walk = (from, left, cuts) => {
          if (left === 1) { const c = [...cuts, n], w = Math.max(...c.map((e, k) => span(k ? c[k - 1] : 0, e))); if (!best || w < best.w) best = { w, cuts: c }; return; }
          for (let e = from + 1; e <= n - left + 1; e++) walk(e, left - 1, [...cuts, e]);
        };
        walk(0, L, []);
        sets.push({ Hl, L, w: best.w, cuts: best.cuts, ws });
      }
    }
    const H0 = H, W0 = W, gg = clamp(o.gauge / 100, 0.6, 1);
    for (const st of sets) {
      st.tiers = TIERS.map((t) => {
        const rb = t.ph + 4, blk = st.L * st.Hl + (st.L - 1) * 2, rows = t.rh + rb + blk + 2 * t.mv;
        return { ...t, rb, blk, c: Math.min(W0 / (st.w + 2 * t.mx), H0 / (RH * rows)) };
      });
    }
    // the biggest letters win; taller letter rows only when that gains at least an eighth
    let pick = null;
    for (const st of sets) for (const t of st.tiers) { const sc = t.c * st.Hl; if (!pick || sc > pick.sc * (st.Hl > pick.s.Hl ? 1.12 : 1.0001)) pick = { s: st, t, sc }; }
    const st = pick.s, cmax = Math.max(...st.tiers.map((t) => t.c));
    const t = st.tiers.find((x) => x.c >= cmax * 0.82) || pick.t;
    Nc = Math.max(st.w + 2, Math.round(W0 / (t.c * gg))); cw = W0 / Nc; Rv = H0 / (RH * cw); Nr = Math.ceil(Rv) + 3; rh = t.rh;
    const data = new Uint8Array(Nc * Nr * 2);
    const put = (c, r, id) => { if (c >= 0 && c < Nc && r >= 0 && r < Nr) data[(r * Nc + c) * 2] = id * 80; };
    const y0 = t.rh + t.rb, top = y0 + (Rv - y0) * 0.5 + t.blk / 2, nline = st.cuts.length;
    // the band: a red line, a plain row, the pattern, a plain row, a red line
    for (let r = 0; r < t.rb; r++) for (let c = 0; c < Nc; c++) {
      const inner = r - 2;
      const red = r === 0 || r === t.rb - 1 || (inner >= 0 && inner < t.ph && bandAt(o.pattern, c - (Nc >> 1) + (o.pattern === 'Diamonds' ? (t.ph - 1) / 2 : 0), inner, t.ph));
      if (red) put(c, t.rh + r, 2);
    }
    // the words, line by line from the top
    const bottom0 = Math.round(clamp(top - t.blk, y0 + 1, Math.max(y0 + 1, Rv - t.blk)));
    let from = 0;
    st.cuts.forEach((cut, li) => {
      let lw = 0; for (let i = from; i < cut; i++) lw += st.ws[i].reduce((q, g2) => q + g2.w, 0) + Math.max(0, st.ws[i].length - 1) + (i > from ? 3 : 0);
      let col = Math.floor((Nc - lw) / 2); const lb = bottom0 + (nline - 1 - li) * (st.Hl + 2);
      for (let i = from; i < cut; i++) {
        if (i > from) col += 3;
        for (const g2 of st.ws[i]) {
          for (let r = 0; r < g2.nr; r++) for (let c = 0; c < g2.w; c++) if (g2.rows[r * g2.w + c]) put(col + c, lb + (st.Hl - 1) - (r - 1), 1);
          col += g2.w + 1;
        }
        col -= 1;
      }
      from = cut;
    });
    return data;
  }
  /** Four small random numbers per stitch, the same stitch always gets the same ones. */
  function randoms() {
    const d = new Uint8Array(Nc * Nr * 4);
    for (let r = 0; r < Nr; r++) for (let c = 0; c < Nc; c++) for (let k = 0; k < 4; k++) {
      let x = (Math.imul(c + 1, 73856093) ^ Math.imul(r + 1, 19349663) ^ Math.imul(k + 1, 83492791)) >>> 0;
      x = Math.imul(x ^ (x >>> 15), 2246822519) >>> 0; x = Math.imul(x ^ (x >>> 13), 3266489917) >>> 0; x ^= x >>> 16;
      d[(r * Nc + c) * 4 + k] = (x >>> 0) & 255;
    }
    return d;
  }

  // ---------------------------------------------------------------- GL
  function initGL() {
    gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    prog = gl.createProgram(); const vs = mk(gl.VERTEX_SHADER, VERT), fs = mk(gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    par = gl.getExtension('KHR_parallel_shader_compile'); shaders = [vs, fs];
    texMap = gl.createTexture(); texRnd = gl.createTexture();
    return true;
  }
  function upload(map) {
    const put = (tex, unit, fmt, ifmt, data) => {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, ifmt, Nc, Nr, 0, fmt, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };
    put(texMap, 0, gl.RG, gl.RG8, map); put(texRnd, 1, gl.RGBA, gl.RGBA8, randoms());
  }
  function sizeCanvas() {
    dpr = Math.min(2, window.devicePixelRatio || 1); dpr = Math.min(dpr, Math.sqrt(3.0e6 / Math.max(1, W * H)));
    const w = Math.max(1, Math.round(W * dpr)), h = Math.max(1, Math.round(H * dpr)); if (cv.width !== w) cv.width = w; if (cv.height !== h) cv.height = h;
  }
  function uniforms(now) {
    const cwp = cw * dpr, R = 3.4 * cwp;
    gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texMap); gl.uniform1i(uni.u_map, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texRnd); gl.uniform1i(uni.u_rnd, 1);
    gl.uniform2f(uni.u_res, cv.width, cv.height); gl.uniform1f(uni.u_cw, cwp); gl.uniform2f(uni.u_grid, Nc, Nr); gl.uniform1f(uni.u_rh, rh);
    gl.uniform3fv(uni.u_cloth, colours[0]); gl.uniform3fv(uni.u_lett, colours[1]); gl.uniform3fv(uni.u_band, colours[2]);
    gl.uniform4f(uni.u_ptr, px * dpr, py * dpr, R, a);
    const tau = ringT0 < 0 ? 9 : (now - ringT0) / 1000, live = tau < RING_END;
    gl.uniform2f(uni.u_ring, R * (0.45 + 1.15 * tau), live ? ringAmp * Math.exp(-1.8 * tau) * Math.min(1, tau * 6) * (1 - clamp((tau - 1.3) / 0.3, 0, 1)) : 0);
    gl.uniform1f(uni.u_front, front); gl.uniform1f(uni.u_fuzz, clamp(o.fuzz / 100, 0, 1));
    return R;
  }
  const paint = (x0, y0, x1, y1) => {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(cv.width, Math.ceil(x1)); y1 = Math.min(cv.height, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) return;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, x1 - x0, y1 - y0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  /** One frame: only what changes is drawn again. The knitted rows stay on the canvas; the rows being made and the place under the pointer are redrawn. */
  function render(now, knitting) {
    if (!gl || !ready || ctxLost) return;
    const R = uniforms(now), Wd = cv.width, Hd = cv.height, cwp = cw * dpr;
    if (knitting) {
      paint(0, kCut, Wd, Hd);
      if (!finishing) kCut = Math.max(kCut, Math.floor((front - 3.0) * RH * cwp));
    } else if (tiles.length) {
      const i = tiles.shift(), n = Math.max(1, Math.ceil((Wd * Hd) / 0.45e6)); paint(0, (Hd * i) / n, Wd, (Hd * (i + 1)) / n);
    }
    const ringOn = ringT0 > 0 && now - ringT0 < RING_END * 1000, pushing = Math.abs(a) > 1e-4 || ringOn, rr = R * (ringOn ? 3.6 : 2.6);
    const cur = pushing ? [px * dpr - rr, (H - py) * dpr - rr, px * dpr + rr, (H - py) * dpr + rr] : null;
    if (cur || box) {
      const u = cur && box ? [Math.min(cur[0], box[0]), Math.min(cur[1], box[1]), Math.max(cur[2], box[2]), Math.max(cur[3], box[3])] : cur || box;
      paint(u[0], u[1], u[2], u[3]);
    }
    box = cur; gl.disable(gl.SCISSOR_TEST); finishing = false;
  }

  // ---------------------------------------------------------------- time
  const ringLive = () => ringT0 > 0 && performance.now() - ringT0 < RING_END * 1000 + 80;
  const active = () => kT0 > 0 || tiles.length > 0 || Math.abs(a - target) > 0.002 || Math.abs(av) > 0.01 || Math.hypot(px - tx, py - ty) > 0.3 || ringLive() || !!box || finishing;
  function wake() { if (!raf && !dead && visible && ready) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (dead) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    let knitting = false;
    if (reduce.matches) { a = av = 0; front = 1e4; if (kT0 > 0) { kT0 = -1; queueFull(); } }
    else {
      if (kT0 > 0) {
        const kp = clamp((now - kT0) / kDur, 0, 1); knitting = true;
        if (kp >= 1) { front = 1e4; kT0 = -1; finishing = true; if (dirtyAll) queueFull(); } else front = kp * (Rv + 3.3);
      }
      let acc = dt; const w = 10.5, z = 0.45;
      px += (tx - px) * (1 - Math.exp(-dt * 20)); py += (ty - py) * (1 - Math.exp(-dt * 20));
      while (acc > 1e-6) { const h = Math.min(0.004, acc); av += (-2 * z * w * av - w * w * (a - target)) * h; a += av * h; acc -= h; }
      if (Math.abs(a - target) < 0.002 && Math.abs(av) < 0.01) { a = target; av = 0; }
      if (Math.hypot(px - tx, py - ty) <= 0.3) { px = tx; py = ty; }
    }
    render(now, knitting || finishing);
    if (active()) raf = requestAnimationFrame(tick);
  }
  /** The whole picture again, a band of it per frame, so that the page is never held up. */
  function queueFull() {
    if (kT0 > 0) { dirtyAll = true; return; }
    dirtyAll = false; const n = Math.max(1, Math.ceil((cv.width * cv.height) / 0.45e6)); tiles = Array.from({ length: n }, (_, i) => i); wake();
  }
  function knit(now) {
    if (reduce.matches) { front = 1e4; queueFull(); return; }
    kT0 = now; front = 0; kCut = 0; finishing = false; tiles = []; dirtyAll = false; wake();
  }

  // ---------------------------------------------------------------- sizes, text, events
  function rebuild() {
    const id = ++buildId; if (!titleEl || !W) return;
    const font = fontOf(), text = squash(titleEl.textContent);
    if (!gl && !ctxLost) { if (!initGL()) { root.setAttribute('data-flat', ''); return; } }
    if (!gl) return;
    fontReady(font).then(async () => {
      for (let i = 0; i < 400 && par && !gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR) && !dead; i++) await new Promise((res) => requestAnimationFrame(res));
      if (dead || id !== buildId) return;
      if (!linked) { if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { root.dataset.glError = String(gl.getShaderInfoLog(shaders[0]) + gl.getShaderInfoLog(shaders[1]) + gl.getProgramInfoLog(prog)).slice(0, 500); root.setAttribute('data-flat', ''); return; } for (const sh of shaders) gl.deleteShader(sh); linked = true; uni = {}; for (const n of UNIFORMS) uni[n] = gl.getUniformLocation(prog, n); }
      lastText = text; readStyle(); sizeCanvas(); upload(plan(text, font)); ready = true; box = null;
      if (!started) { started = true; knit(performance.now()); } else queueFull();
    });
  }
  let sizeT = 0;
  const ro = new ResizeObserver((entries) => {
    const b = boxOf(root); if (b.w < 8 || b.h < 8) return;
    const e = entries[entries.length - 1], bs = e && e.contentBoxSize && e.contentBoxSize[0];
    const nw = Math.round(bs ? bs.inlineSize : b.w), nh = Math.round(bs ? bs.blockSize : b.h);
    if (nw === W && nh === H) return;
    const first = !W; W = nw; H = nh; clearTimeout(sizeT);
    if (first) rebuild(); else sizeT = setTimeout(() => { rebuild(); }, 110);
  });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) wake(); });
  const localPoint = (e) => { const r = root.getBoundingClientRect(); return [(e.clientX - r.left) * ((root.offsetWidth || 1) / (r.width || 1)), (e.clientY - r.top) * ((root.offsetHeight || 1) / (r.height || 1))]; };
  const onMove = (e) => {
    if (reduce.matches) return;
    const [x, y] = localPoint(e); if (!inside) { px = x; py = y; } tx = x; ty = y; inside = true; target = 1; wake();
  };
  const onLeave = () => { if (!inside) return; inside = false; target = 0; ringT0 = performance.now(); ringAmp = clamp(a, 0, 1); wake(); };
  const onDown = (e) => { if (e.button > 0) return; if (ready) knit(performance.now()); };
  const onClick = (e) => { if (e.detail === 0 && ready) knit(performance.now()); };
  const onLost = (e) => { e.preventDefault(); ctxLost = true; ready = false; };
  const onRestored = () => { ctxLost = false; gl = null; linked = false; rebuild(); };
  const onReduce = () => { if (ready) { front = 1e4; queueFull(); } };
  const onFonts = () => { if (!dead && ready) rebuild(); };
  root.addEventListener('pointermove', onMove); root.addEventListener('pointerdown', onDown); root.addEventListener('pointerleave', onLeave);
  keyBtn.addEventListener('click', onClick);
  cv.addEventListener('webglcontextlost', onLost); cv.addEventListener('webglcontextrestored', onRestored);
  reduce.addEventListener('change', onReduce);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', onFonts);
  ro.observe(root); io.observe(root);

  return {
    update(next) {
      o = { ...o, ...next };
      if (!ready || !titleEl) return;
      const font = fontOf(), text = squash(titleEl.textContent);
      readStyle(); lastText = text; upload(plan(text, font)); queueFull();
    },
    replay() { if (ready) knit(performance.now()); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); raf = 0; clearTimeout(sizeT); ro.disconnect(); io.disconnect(); buildId++;
      root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointerleave', onLeave);
      keyBtn.removeEventListener('click', onClick);
      cv.removeEventListener('webglcontextlost', onLost); cv.removeEventListener('webglcontextrestored', onRestored); reduce.removeEventListener('change', onReduce);
      if (document.fonts && document.fonts.removeEventListener) document.fonts.removeEventListener('loadingdone', onFonts);
      if (gl) { if (texMap) gl.deleteTexture(texMap); if (texRnd) gl.deleteTexture(texRnd); if (prog) gl.deleteProgram(prog); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      gl = null; for (const p of probes) p.remove(); cv.remove(); root.removeAttribute('data-flat'); delete root.dataset.glError;
    },
  };
}
