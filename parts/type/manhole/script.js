// Manhole cover: words cast in two rings round an iron cover in a wet street. WebGL2.
// The cover is a height picture: letters are drawn upright on a 2D canvas along the circle, blurred into a round profile on the GPU, and
// turned into depth + normals once. The lamp never moves; the cover is turned by looking the picture up through a rotation.

const FACE = '"Special Gothic Expanded One", sans-serif';
const FONT = (px) => `400 ${px}px ${FACE}`;
const PAD = 1.03;          // the cover picture reaches this far past the frame, in cover radii
const ZTOP = 0.032;        // the top of everything, in cover radii: depth is kept below it
const DMAX = 0.11;         // the deepest thing the picture can hold (the floor of the gap and of the holes)
const GAPC = 0.8785;       // centre of the fine gap between the frame and the cover
const BANDS = { outer: { r: 0.779, cap: 0.090 }, inner: { r: 0.5625, cap: 0.066 } };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const boxOf = (el) => ({ w: el.offsetWidth || parseFloat(getComputedStyle(el).width) || 0, h: el.offsetHeight || parseFloat(getComputedStyle(el).height) || 0 });
const lin = (c) => c.map((v) => Math.pow(v / 255, 2.2));
const parseColour = (() => {
  let cv = null, cx = null;
  return (css, fallback) => {
    cv = cv || document.createElement('canvas'); cv.width = cv.height = 1; cx = cx || cv.getContext('2d', { willReadFrequently: true });
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = fallback; try { cx.fillStyle = css; } catch { /* keep the fallback */ }
    cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  };
})();

// ---------------------------------------------------------------- shaders
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const COMMON = `
const float PI = 3.14159265;
uvec2 pcg2(uvec2 v) { v = v * 1664525u + 1013904223u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; v.x += v.y * 1664525u; v.y += v.x * 1664525u; v ^= v >> 16u; return v; }
vec2 hash2(vec2 p) { ivec2 i = ivec2(floor(p)); uvec2 u = uvec2(i + ivec2(100000)); return vec2(pcg2(u)) * (1. / 4294967296.); }
float hash1(vec2 p) { return hash2(p).x; }
vec3 vnd(vec2 p) {
  vec2 i = floor(p), f = fract(p); vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.); vec2 du = 30. * f * f * (f * (f - 2.) + 1.);
  float a = hash1(i), b = hash1(i + vec2(1., 0.)), c = hash1(i + vec2(0., 1.)), d = hash1(i + vec2(1., 1.));
  float k1 = b - a, k2 = c - a, k4 = a - b - c + d;
  return vec3(a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * vec2(k1 + k4 * u.y, k2 + k4 * u.x));
}
`;

// 1) a gaussian along one axis, a different width for each of the three channels
const BLUR = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D u_src; uniform vec2 u_dir; uniform vec3 u_sig; uniform float u_S;
out vec4 o;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy); ivec2 d = ivec2(u_dir); int lim = int(ceil(3. * max(u_sig.x, max(u_sig.y, u_sig.z))));
  vec3 acc = vec3(0.), ws = vec3(0.); vec3 k = -.5 / (u_sig * u_sig); int hi = int(u_S) - 1;
  for (int i = -50; i <= 50; i++) {
    if (i < -lim || i > lim) continue;
    ivec2 q = clamp(p + d * i, ivec2(0), ivec2(hi)); float fi = float(i);
    vec3 w = exp(k * fi * fi); acc += texelFetch(u_src, q, 0).rgb * w; ws += w;
  }
  o = vec4(acc / ws, 1.);
}`;

// 2) the cover: depth below the top, the normal and "how polished is the top here", from the blurred letters and the drawn pattern
const BAKE = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D u_blur; uniform float u_S, u_Rpx, u_inner; uniform vec3 u_sig, u_rho;
out vec4 o;
${COMMON}
const float PAD_ = ${PAD.toFixed(4)}; const float ZTOP_ = ${ZTOP.toFixed(4)}; const float DMAX_ = ${DMAX.toFixed(4)};
float shoulder(float e, float rho) { float t = clamp(e, 0., rho); float d = rho - t; return sqrt(max(rho * rho - d * d, 0.)); }
float erfinv(float y) { float a = .147; float l = log(max(1. - y * y, 1e-6)); float t = 2. / (PI * a) + .5 * l; return sign(y) * sqrt(sqrt(t * t - l / a) - t); }
float edist(float b, float sig) { b = clamp(b, .003, .997); return sig * 1.41421356 * erfinv(2. * b - 1.); }
float sdRB(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
float cutC(float z, float e, float rho, float floorZ) { if (e < 0.) return max(floorZ, z - rho - (-e) * 2.1); return min(z, z - rho + shoulder(e, rho)); }
float cutAt(float z, float e, float rho, float floorZ) { if (e < 0.) return min(z, floorZ); return min(z, z - rho + shoulder(e, rho)); }
float surf(vec2 q, out float top) {
  float r = length(q);
  vec3 b = texture(u_blur, .5 + q / (2. * PAD_)).rgb;
  float eR = edist(b.r, u_sig.x) / u_Rpx, eG = edist(b.g, u_sig.y) / u_Rpx, eB = edist(b.b, u_sig.z) / u_Rpx;
  float z = max(shoulder(eR, u_rho.x), max(shoulder(eG, u_rho.y), shoulder(eB, u_rho.z)));
  top = max(smoothstep(.55, 1., eR / u_rho.x), max(smoothstep(.55, 1., eG / u_rho.y), smoothstep(.55, 1., eB / u_rho.z)));
  if (r > ${GAPC.toFixed(4)}) {
    z = .0015; top = .9;
    float rib = .5 + .5 * cos(atan(q.y, q.x) * 90.);
    float zone = smoothstep(.915, .925, r) * (1. - smoothstep(.952, .962, r));
    z += .0022 * smoothstep(.45, .95, rib) * zone;
    z = cutAt(z, abs(r - .905) - .0028, .0018, z - .0032);
    float ec = 1. - r; z = z - .014 + shoulder(ec, .014); if (ec < 0.) z = -.05;
  } else {
    // the lozenges: a field of small cast diamonds in two rings and, when the inner words are off, a third
    vec2 uu = vec2(q.x + q.y, q.x - q.y) * .70711; vec2 pitch = vec2(.040, .060); vec2 cell = uu / pitch; vec2 id = floor(cell); vec2 f = fract(cell) - .5;
    vec2 e2 = (.37 - abs(f)) * pitch; float eL = min(e2.x, e2.y);
    float eZ = max(min(r - .626, .694 - r), min(r - .378, .499 - r)); eZ = max(eZ, u_inner * min(r - .511, .614 - r));
    float eLoz = min(eL, eZ);
    float zl = shoulder(eLoz, .0034) * (.85 + .3 * hash1(id));
    z = max(z, zl); top = max(top, .8 * smoothstep(.5, 1., eLoz / .0034));
    // the thin rules between the bands
    for (int i = 0; i < 5; i++) {
      float r0 = i == 0 ? .858 : i == 1 ? .700 : i == 2 ? .620 : i == 3 ? .505 : .372;
      float er = .006 - abs(r - r0); z = max(z, shoulder(er, .0036)); top = max(top, .7 * smoothstep(.5, 1., er / .0036));
    }
  }
  // the fine gap, two pick holes and two lifting slots
  z = cutAt(z, abs(r - ${GAPC.toFixed(4)}) - .0065, .0035, -.075);
  z = cutC(z, sdRB(q - vec2(0., -.66), vec2(.060, .018), .016), .003, -.075);
  z = cutC(z, sdRB(q - vec2(0., .66), vec2(.060, .018), .016), .003, -.075);
  z = cutC(z, sdRB(q - vec2(-.4385, 0.), vec2(.022, .060), .010), .003, -.075);
  z = cutC(z, sdRB(q - vec2(.4385, 0.), vec2(.022, .060), .010), .003, -.075);
  return z;
}
void main() {
  vec2 q = (gl_FragCoord.xy / u_S * 2. - 1.) * PAD_; float h = .9 / u_Rpx; float top, t1, t2, t3, t4;
  float z0 = surf(q, top);
  float zx1 = surf(q + vec2(h, 0.), t1), zx0 = surf(q - vec2(h, 0.), t2), zy1 = surf(q + vec2(0., h), t3), zy0 = surf(q - vec2(0., h), t4);
  vec2 g = vec2(zx1 - zx0, zy1 - zy0) / (2. * h); vec3 n = normalize(vec3(-g, 1.));
  o = vec4(clamp((ZTOP_ - z0) / DMAX_, 0., 1.), n.xy * .5 + .5, top);
}`;

// 3) the street: asphalt with real aggregate, the worn tar joint round the frame, the outline of one puddle. Static, made once.
const GROUND = `#version 300 es
precision highp float; precision highp int;
uniform vec2 u_res, u_c; uniform float u_R, u_wet, u_grow;
out vec4 o;
${COMMON}
float stone(vec2 p, float seed, out float lum) {
  p += (vec2(vnd(p * 1.9 + seed).x, vnd(p * 1.9 + seed + 5.).x) - .5) * .55 + (vec2(vnd(p * 4.3).x, vnd(p * 4.3 + 3.).x) - .5) * .22;
  vec2 ip = floor(p), fp = fract(p); float best = 0.; lum = .3;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cell = ip + vec2(float(i), float(j)); vec2 h = hash2(cell + seed * 7.31); vec2 h2 = hash2(cell * 1.7 + seed * 3.1 + 11.);
    vec2 c = vec2(float(i), float(j)) + .2 + .6 * h; float rad = .20 + .26 * h2.x * h2.x + .06 * h2.y; vec2 dv = (fp - c) * vec2(1. + .35 * (h.x - .5), 1. - .35 * (h.x - .5)); float d = length(dv) / rad;
    if (d < 1. && h2.y > .12) { float hg = pow(1. - d * d, .32) * (.45 + .55 * h2.y); if (hg > best) { best = hg; float l3 = hash1(cell + seed * 13.); lum = .40 + .32 * l3 + (l3 > .92 ? .28 : 0.); } }
  }
  return best;
}
float groundH(vec2 q, out float lum, out float tar) {
  float l1, l2; float px = 1. / u_R;
  float c2 = 1. / (36. * px);
  float s1 = stone(q * 16., 1., l1) * .010;
  float s2 = stone(q * 38. + 17., 2., l2) * .0055 * smoothstep(1.2, 3.5, c2);
  float fine = (vnd(q * 160.).x - .5) * .0016 * smoothstep(1., 3., 1. / (160. * px)) + (vnd(q * 60.).x - .5) * .0016;
  float H = max(s1, s2) + fine; lum = s1 >= s2 ? l1 : l2; lum = mix(.30 + (vnd(q * 25.).x - .5) * .1, lum, smoothstep(.0015, .004, max(s1, s2)));
  // the worn tar joint round the iron frame
  float r = length(q); float an = atan(q.y, q.x);
  float tw = .036 + .03 * vnd(vec2(an * 2.2, 3.)).x + .012 * vnd(vec2(an * 9., 7.)).x;
  float tm = (1. - smoothstep(tw - .012, tw, r - 1.)) * smoothstep(0., .006, r - 1.) * smoothstep(.34, .5, vnd(vec2(an * 5., 1.) + vnd(q * 14.).x * 2.).x + .25);
  tar = tm; H = mix(H, -.004 + fine * .4, tm); lum = mix(lum, .1, tm);
  return H;
}
float puddleF(vec2 q) {
  vec2 w = q + vec2(vnd(q * 2.1).x - .5, vnd(q * 2.1 + 9.).x - .5) * .07 + vec2(vnd(q * 7.).x - .5, vnd(q * 7. + 4.).x - .5) * .025;
  vec2 d = w - vec2(-1.02 - u_grow * .9, -.40); float ca = cos(.14), sa = sin(.14); d = vec2(ca * d.x + sa * d.y, -sa * d.x + ca * d.y);
  return 1. - length(d / vec2(.30 + u_grow, .72)) + (u_wet - .55) * 1.;
}
void main() {
  vec2 pix = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y); vec2 q = (pix - u_c) / u_R; float h = .6 / u_R;
  float lum, tar, a, b, c2, d2, e1, e2;
  float H0 = groundH(q, lum, tar);
  float hx1 = groundH(q + vec2(h, 0.), a, e1), hx0 = groundH(q - vec2(h, 0.), b, e2), hy1 = groundH(q + vec2(0., h), c2, e1), hy0 = groundH(q - vec2(0., h), d2, e2);
  vec2 g = vec2(hx1 - hx0, hy1 - hy0) / (2. * h); vec3 n = normalize(vec3(-g, 1.));
  float A = clamp(.5 + clamp(2.1 * puddleF(q), -.5, .7) - 40. * max(H0, 0.), 0., 1.);
  o = vec4(n.xy * .5 + .5, lum, A);
}`;

// 4) the picture
const MAIN = `#version 300 es
precision highp float; precision highp int;
uniform vec2 u_res, u_c; uniform float u_R, u_ang, u_reveal, u_wet, u_iron, u_slosh, u_shake, u_time;
uniform int u_n;
uniform sampler2D u_cover, u_ground;
uniform vec3 u_lamp, u_lampCol, u_cam;
uniform vec4 u_drip[3];
out vec4 o;
${COMMON}
const float PAD_ = ${PAD.toFixed(4)}; const float ZTOP_ = ${ZTOP.toFixed(4)}; const float DMAX_ = ${DMAX.toFixed(4)}; const float GAPC_ = ${GAPC.toFixed(4)};
const float LAMPI = 3.4;
const vec3 SKYA = vec3(.026, .038, .066);
const vec3 SKYD = vec3(.100, .170, .300);
const float LRAD = .035;

float Dg(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1.) + 1.; return a2 / (PI * d * d + 1e-7); }
float Vs(float nl, float nv, float a) { float a2 = a * a; return .5 / (nl * sqrt(nv * nv * (1. - a2) + a2) + nv * sqrt(nl * nl * (1. - a2) + a2) + 1e-5); }
vec3 spec(vec3 n, vec3 v, vec3 l, float a, vec3 f0, float rl) {
  vec3 h = normalize(l + v); float nh = max(dot(n, h), 0.), nl = max(dot(n, l), 0.), nv = max(dot(n, v), 1e-3), vh = max(dot(v, h), 0.);
  float ap = clamp(a + rl * .5, 0., 1.); float norm = (a * a) / (ap * ap);
  vec3 F = f0 + (1. - f0) * pow(1. - vh, 5.);
  return F * (Dg(nh, ap) * norm * Vs(nl, nv, max(a, .04))) * nl;
}
vec3 skyRad(vec3 d) { float t = clamp(1. - d.z, 0., 1.); return mix(vec3(.0035, .0055, .0105), vec3(.020, .030, .052), t * t); }
vec2 ripples(vec2 q) {
  vec2 s = vec2(0.);
  for (int i = 0; i < 3; i++) {
    vec4 d = u_drip[i]; if (d.z < 0.) continue;
    vec2 dv = q - d.xy; float rr = length(dv) + 1e-4; float x = rr - (d.z * .20 + .012);
    float env = exp(-x * x / (2. * .02 * .02)) * exp(-d.z * 1.25) * smoothstep(0., .1, d.z) * d.w * (.12 / (rr + .12));
    s += dv / rr * env * cos(x * 120.) * .75;
  }
  return s;
}
// what a film of water adds: the lamp as a broken streak, a soft sheen round it, a dim cold sky
vec3 waterSpec(vec3 P, vec3 n, vec3 V3, float sh, float wash) {
  vec3 c = vec3(0.); vec3 g1 = vnd(P.xy * 21.), g2 = vnd(P.xy * 52. + 3.); n = normalize(n + vec3((g1.yz * .006 + g2.yz * .0028) * (wash < .5 ? 4. : 1.), 0.)); vec2 dir = normalize(u_cam.xy - P.xy + vec2(1e-4, 0.));
  for (int i = 0; i < 6; i++) {
    float t = (float(i) - 1.5) * .05; vec3 Pi = vec3(P.xy + dir * t, P.z);
    vec3 Lv = u_lamp - Pi; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); vec3 Vi = normalize(vec3(u_cam.xy - Pi.xy, u_cam.z));
    vec3 E = u_lampCol * LAMPI / pow(d2 + .6, .6) * mix(.35, 1., sh);
    c += spec(n, Vi, L, .03, vec3(.022), LRAD / sqrt(d2)) * E * .50;
  }
  vec3 Lv = u_lamp - P; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); vec3 E = u_lampCol * LAMPI / pow(d2 + .6, .6) * mix(.35, 1., sh);
  c += spec(n, V3, L, .20, vec3(.02), 0.) * E * (wash > .5 ? .035 : .24);
  vec3 R = reflect(-V3, n); float vh = max(dot(n, V3), 0.); float F = .02 + .98 * pow(1. - vh, 5.);
  c += skyRad(R) * (F + .02) + wash * vec3(.00065, .00105, .0019) * (.5 + 2.5 * smoothstep(.8, 3.4, length(u_lamp.xy - P.xy)));
  if (wash > .5) { float rr = length(P.xy); float nearR = (1. - smoothstep(0., .5, rr - 1.)) * step(1., rr); float lit = smoothstep(-.1, .8, dot(P.xy / rr, normalize(u_lamp.xy))); c += u_lampCol * .040 * nearR * nearR * lit; }
  return c;
}
float undul(vec2 qc) { return (vnd(qc * 1.6 + 3.).x - .5) + (vnd(qc * 4.7).x - .5) * .5; }

vec3 shadeGround(vec2 q, vec4 gt, vec3 V3, float px, float r, vec2 fc) {
  vec2 gn = gt.rg * 2. - 1.; float wz = smoothstep(.03, .5, gt.a) * smoothstep(.03, .2, u_wet); gn *= mix(1., .5, wz); vec3 n = normalize(vec3(gn, sqrt(max(1. - dot(gn, gn), .02))));
  float lum = gt.b; float A = gt.a;
  vec3 asph = vec3(.0130, .0148, .0190); vec3 stoneC = vec3(.115, .105, .092);
  float st = smoothstep(.45, .6, lum);
  vec3 alb = mix(asph * (.55 + 1.6 * lum), stoneC * (.35 + 1.1 * (lum - .4)), st);
  float wetness = u_wet;
  alb *= mix(1., .75, wetness) * mix(1., .45, wz);
  float a = mix(.74, .48, wetness); a = mix(a, .36, wz); a *= a;
  float ao = (.7 + .3 * smoothstep(.2, .5, lum)) * mix(.5, 1., smoothstep(1., 1.045, r));
  float pc = smoothstep(.49, .51, A) * smoothstep(.03, .2, u_wet);
  float pd = clamp((A - .5) * 2.5, 0., 1.);
  vec3 P = vec3(q, 0.);
  vec3 Lv = u_lamp - P; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); vec3 E = u_lampCol * LAMPI / pow(d2 + .6, .6);
  float nl = max(dot(n, L), 0.);
  vec3 f0 = vec3(.04);
  vec3 col = (alb / PI * nl + spec(n, V3, L, a, f0, LRAD / sqrt(d2))) * E;
  vec3 Ls = normalize(vec3(.62, .50, .60));
  col += alb * SKYA * (.4 + .6 * n.z) * ao + (alb / PI * max(dot(n, Ls), 0.) + spec(n, V3, Ls, a, f0, 0.)) * SKYD * ao;
  col *= ao * .6 + .4;
  if (pc > .001) {
    vec2 rp = ripples(q);
    vec3 nW = normalize(vec3(gn * (.035 + .5 * (1. - pd) * (1. - pd)) + rp, 1.));
    vec3 base = col * mix(.5, .05, pd);
    col = mix(col, base + waterSpec(P, nW, V3, 1., 1.), pc);
  }
  {
    vec2 ga = vec2(texture(u_ground, (fc + vec2(1., 0.)) / u_res).a - texture(u_ground, (fc - vec2(1., 0.)) / u_res).a, -(texture(u_ground, (fc + vec2(0., 1.)) / u_res).a - texture(u_ground, (fc - vec2(0., 1.)) / u_res).a));
    vec2 outw = -ga / (length(ga) + 1e-5); float ls = smoothstep(.1, .7, dot(outw, normalize(u_lamp.xy - q)));
    float edge = exp(-pow((A - .5) / .02, 2.)) * ls * smoothstep(.03, .2, u_wet);
    col += u_lampCol * E * edge * .045;
  }
  return col;
}

vec3 shadeCover(vec2 q, float r, vec4 gt, vec3 V3, float px) {
  bool turns = r < GAPC_;
  float cs = cos(u_ang), sn = sin(u_ang); mat2 Rm = mat2(cs, sn, -sn, cs); mat2 Ri = transpose(Rm);
  vec2 qc = turns ? Ri * q : q;
  vec4 ct = texture(u_cover, .5 + qc / (2. * PAD_));
  float dep = ct.r * DMAX_; float zS = ZTOP_ - dep;
  vec2 nxy = (ct.gb * 2. - 1.) * u_reveal; float top = ct.a * u_reveal;
  // cast grain, a long slow unevenness, wear in the middle of the lane
  float LA = -.28; vec2 lane = vec2(cos(LA), sin(LA)); vec2 laneN = vec2(-lane.y, lane.x);
  float lw = 1. - smoothstep(.10, .42, abs(dot(qc, laneN)) + (vnd(qc * 3.).x - .5) * .2);
  float vis1 = smoothstep(2.0, 5., 1. / (260. * px)); float vis2 = smoothstep(2.0, 5., 1. / (95. * px));
  vec3 g1 = vnd(qc * 95.), g2 = vnd(qc * 260.), g3 = vnd(qc * 23.);
  vec2 gp = (g1.yz * .00055 * vis2 + g2.yz * .00026 * vis1 + g3.yz * .0016) * (1. - top * .8);
  float sc = vnd(vec2(dot(qc, laneN) * 120., dot(qc, lane) * 7.)).x;
  float ttw = smoothstep(.3, .85, top);
  gp += laneN * (sc - .5) * .09 * ttw * smoothstep(1.5, 3.5, 1. / (120. * px));
  { vec2 d2v = vec2(.4976, .8674), n2 = vec2(-.8674, .4976); float s2 = vnd(vec2(dot(qc, n2) * 95., dot(qc, d2v) * 6.)).x; gp += n2 * (s2 - .5) * .09 * ttw * smoothstep(1.5, 3.5, 1. / (95. * px));
    vec2 d3v = vec2(-.5121, .8589), n3 = vec2(-.8589, -.5121); float s3 = vnd(vec2(dot(qc, n3) * 140., dot(qc, d3v) * 8.)).x; gp += n3 * (s3 - .5) * .08 * ttw * smoothstep(1.5, 3.5, 1. / (140. * px)); }
  nxy += gp; float nz = sqrt(max(1. - dot(nxy, nxy), .0004));
  vec3 nC = normalize(vec3(nxy, nz)); vec3 n = vec3(turns ? Rm * nC.xy : nC.xy, nC.z);
  // occlusion and the cast shadow, both read from the depth
  float ao = 0.; 
  for (int i = 0; i < 8; i++) {
    float an = float(i) * .785398 + .3; float rad = (i % 2 == 0) ? .0085 : .021;
    float dk = texture(u_cover, .5 + (qc + vec2(cos(an), sin(an)) * rad) / (2. * PAD_)).r * DMAX_;
    ao += clamp((dep - dk) / .0075, 0., 1.);
  }
  ao = 1. - .85 * ao / 8. * u_reveal;
  vec2 dW = normalize(u_lamp.xy - q); vec2 dC = turns ? Ri * dW : dW; float tanEl = (u_lamp.z - zS) / length(u_lamp.xy - q);
  float sh = 1.;
  for (int i = 1; i <= 12; i++) {
    float s = .0016 * pow(float(i), 1.5); float zr = zS + s * tanEl;
    float zz = ZTOP_ - texture(u_cover, .5 + (qc + dC * s) / (2. * PAD_)).r * DMAX_;
    sh = min(sh, 1. - smoothstep(0., .0024, zz - zr));
  }
  sh = mix(1., sh, u_reveal);
  // iron
  float cav = 1. - ao;
  float rustN = vnd(qc * 9.).x * .7 + vnd(qc * 35.).x * .5;
  float rust = clamp(cav * 1.7 * (.4 + rustN) + (1. - top) * .10 * vnd(qc * 3.5).x, 0., 1.) * (1. - lw * .75) * (1. - top * .6);
  float chip = smoothstep(.93, .965, vnd(qc * 70.).x) * smoothstep(.3, .7, top);
  float tt = smoothstep(.3, .85, top);
  vec3 ironA = vec3(.034, .036, .040) * mix(.7, 2.6, u_iron); vec3 steelA = vec3(.085, .088, .094) * mix(.8, 1.6, u_iron);
  vec3 f0 = mix(vec3(.05 * mix(.8, 1.5, u_iron)), vec3(.60, .60, .62), tt); f0 = mix(f0, vec3(.7), chip);
  float rough = mix(.62, .40, lw * .5); rough = mix(rough, .36, tt); rough = mix(rough, .32, chip); rough = mix(rough, rough * .85, u_wet * .5);
  float a = rough * rough;
  float rustM = rust * (1. - tt) * .6;
  vec3 alb = mix(mix(ironA, steelA, tt), vec3(.080, .030, .010), rustM); f0 = mix(f0, vec3(.03, .02, .015), rustM * .85);
  vec3 P = vec3(q, zS);
  vec3 Lv = u_lamp - P; float d2 = dot(Lv, Lv); vec3 L = Lv * inversesqrt(d2); vec3 E = u_lampCol * LAMPI / pow(d2 + .6, .6) * sh;
  float nl = max(dot(n, L), 0.);
  vec3 col = (alb / PI * nl + spec(n, V3, L, a, f0, LRAD / sqrt(d2)) * (.3 + .7 * ao)) * E;
  col += tt * spec(n, V3, L, .12, vec3(.55), LRAD / sqrt(d2)) * E * 2.4;
  vec3 Ls = normalize(vec3(.62, .50, .60));
  col += alb * SKYA * (.4 + .6 * n.z) * ao + (alb / PI * max(dot(n, Ls), 0.) + spec(n, V3, Ls, a, f0, 0.) * (.3 + .7 * ao)) * SKYD * ao;
  { vec3 R = reflect(-V3, n); float warm = max(dot(R, L), 0.); float cold = max(dot(normalize(R + vec3(0., 0., .15)), normalize(vec3(.45, .38, .80))), 0.);
    vec3 env = u_lampCol * (.55 * pow(warm, 5.) + .16 * pow(warm, 2.)) * LAMPI / pow(d2 + .6, .6) * mix(.35, 1., sh) + vec3(.080, .118, .185) * (.22 + 1.25 * pow(cold, 6.));
    col += mix(vec3(.012), f0 * .62, tt) * env * (.25 + .75 * ao); }
  // the fine gap: wet grit that shakes while the cover moves
  float gw = 1. - smoothstep(.004, .0075, abs(r - GAPC_));
  if (gw > 0.) {
    float an = atan(q.y, q.x); vec2 cl = vec2(an * 166. * GAPC_, (r - GAPC_) * 166. + .5); vec2 cid = floor(cl); vec2 cf = fract(cl);
    vec2 h = hash2(cid + 71.); vec2 jit = (hash2(cid + 5. + floor(u_time * 24.)) - .5) * u_shake * .55;
    float d = length(cf - (.5 + (h - .5) * .5 + jit)); float spk = (1. - smoothstep(.12, .26, d)) * step(.5, h.x);
    col += (alb * .8 + vec3(.5, .42, .30) * u_lampCol * .06 * (.3 + u_shake)) * spk * gw * sh * 2.2 / (d2 * .6);
  }
  // water: it lies in the low places of the cover and, over the frame, in the puddle
  float wc = 0.; vec3 nW = vec3(0., 0., 1.); float zw = zS;
  if (turns || abs(r - GAPC_) < .008) {
    float zi = zS + (vnd(qc * 3.1 + 3.).x - .5) * .0017 + (vnd(qc * 8.2).x - .5) * .0011;
    zw = -.0011 + u_wet * .0026 + lw * .0006 + (vnd(qc * 7. + 5.).x - .5) * .0022 + u_slosh * .0034 * (vnd(qc * 9. + 1.).x - .2);
    wc = smoothstep(0., .00014, zw - zi) * smoothstep(.02, .22, u_wet) * u_reveal;
    nW = normalize(vec3(ripples(q) + n.xy * (.06 + .9 * (1. - smoothstep(0., .0007, zw - zi))), 1.));
  }
  float pc = (r > GAPC_ - .004) ? smoothstep(.49, .51, gt.a) * smoothstep(.03, .2, u_wet) : 0.;
  if (pc > wc) { wc = pc; nW = normalize(vec3(ripples(q) + (gt.rg * 2. - 1.) * .0, 1.)); zw = 0.; }
  if (wc > .001) {
    vec3 PW = vec3(q, max(zw, zS));
    vec3 base = col * mix(1., .62, wc);
    col = mix(col, base + waterSpec(PW, nW, V3, sh, pc > .01 ? 1. : .12), wc);
  }
  return col;
}

vec3 shade(vec2 fc) {
  vec2 pix = vec2(fc.x, u_res.y - fc.y); vec2 q = (pix - u_c) / u_R; float r = length(q); float px = 1. / u_R;
  vec4 gt = texture(u_ground, fc / u_res);
  vec3 V3 = normalize(vec3(u_cam.xy - q, u_cam.z));
  float cover = 1. - smoothstep(1. - .7 * px, 1. + .7 * px, r);
  vec3 cg = vec3(0.), cc = vec3(0.);
  if (cover < .999) cg = shadeGround(q, gt, V3, px, r, fc);
  if (cover > .001) cc = shadeCover(q, r, gt, V3, px);
  return mix(cg, cc, cover);
}
void main() {
  vec3 c = vec3(0.);
  if (u_n == 1) c = shade(gl_FragCoord.xy);
  else if (u_n == 2) c = (shade(gl_FragCoord.xy + vec2(-.25, -.25)) + shade(gl_FragCoord.xy + vec2(.25, .25))) * .5;
  else c = (shade(gl_FragCoord.xy + vec2(-.25, -.25)) + shade(gl_FragCoord.xy + vec2(.25, -.25)) + shade(gl_FragCoord.xy + vec2(-.25, .25)) + shade(gl_FragCoord.xy + vec2(.25, .25))) * .25;
  c = 1. - exp(-1.7 * c);
  c = pow(c, vec3(1. / 2.2)); c = mix(c, c * c * (3. - 2. * c), .55);
  float dn = hash1(gl_FragCoord.xy) + hash1(gl_FragCoord.xy + 17.) - 1.;
  o = vec4(c + dn / 255., 1.);
}`;

// ---------------------------------------------------------------- the words on a ring
function createText() {
  const pen = document.createElement('canvas').getContext('2d');
  const memo = new Map();
  const m = (s) => { const k = s; let v = memo.get(k); if (v === undefined) { pen.font = FONT(100); v = pen.measureText(s).width / 100; memo.set(k, v); } return v; };
  const capRatio = () => { pen.font = FONT(100); return Math.max(.4, pen.measureText('H').actualBoundingBoxAscent / 100); };
  const tokens = (text) => {
    const raw = String(text || '').toUpperCase().replace(/[\u00b7\u2022\u2217\u2726\u2605*|]+/g, '|').replace(/\s+/g, ' ').trim();
    const out = []; let prevSep = true, letters = 0;
    for (const ch of [...raw]) {
      if (ch === '|') { if (out.length && out[out.length - 1].t === 'sp') out.pop(); if (!prevSep) out.push({ t: 'sep' }); prevSep = true; continue; }
      if (ch === ' ') { if (!prevSep && out.length) out.push({ t: 'sp' }); continue; }
      if (letters >= 60) break;
      out.push({ t: 'c', ch }); letters++; prevSep = false;
    }
    while (out.length && out[out.length - 1].t !== 'c') out.pop();
    return out;
  };
  /** Where every letter goes so that the ring closes exactly: a size and one spacing, worked out from the length of the words. */
  function ring(text, rMid, capMax) {
    const toks = tokens(text); if (!toks.length) return null;
    const unit = toks.slice(); unit.push({ t: 'sep' });
    const cr = capRatio(), sMax = capMax / cr, SP = .30, SEP = .70, N = unit.length;
    const w = unit.map((u) => (u.t === 'c' ? m(u.ch) : u.t === 'sp' ? SP : SEP));
    const kern = unit.map((u, i) => (u.t === 'c' && unit[i + 1] && unit[i + 1].t === 'c' ? m(u.ch + unit[i + 1].ch) - m(u.ch) - m(unit[i + 1].ch) : 0));
    const A = w.reduce((a, b) => a + b, 0) + kern.reduce((a, b) => a + b, 0), C = 2 * Math.PI * rMid;
    const tMin = .11, tMax = .5; let best = null;
    for (let k = 1; k <= 48; k++) {
      const per = C / k, sFit = per / (A + N * tMin), s = Math.min(sMax, sFit), t = (per / s - A) / N;
      if (t > tMax && k < 48) continue;
      const full = s >= sMax * .995; const cand = { k, s, t, full };
      if (!best || (cand.s > best.s * 1.005) || (cand.full && best.full && Math.abs(cand.t - .18) < Math.abs(best.t - .18))) best = cand;
    }
    const { k, s, t } = best, per = C / k; const items = []; let cum = 0; const pos = [];
    for (let i = 0; i < N; i++) { pos.push(cum + w[i] / 2); cum += w[i] + kern[i] + t; }
    const shift = (cum - (w[N - 1] + t)) / 2;
    for (let j = 0; j < k; j++) for (let i = 0; i < N; i++) {
      const arc = (pos[i] - shift) * s + j * per; items.push({ t: unit[i].t, ch: unit[i].ch, th: arc / rMid });
    }
    return { items, s, cap: s * cr, rMid, kind: 'ring', repeats: k, track: t };
  }
  function sign(text) {
    const chars = [...String(text || '').toUpperCase().replace(/\s+/g, '').replace(/[\u00b7\u2022*|]/g, '')].slice(0, 4); if (!chars.length) return { chars, star: true, s: .52, cap: .52, wEm: 1 };   // no sign: a cast star
    const cr = capRatio(); const wEm = chars.reduce((a, c) => a + m(c), 0) + (chars.length - 1) * .04;
    const s = Math.min(.60 / wEm, .30 / cr); return { chars, s, cap: s * cr, wEm };
  }
  return { ring, sign, capRatio, reset: () => memo.clear() };
}

// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  let o = { wet: 55, iron: 30, ...options };
  const $ = (s) => root.querySelector(s);
  const wordsEl = $('[data-text="title"]'), innerEl = $('[data-text="inner"]'), signEl = $('[data-text="sign"]'), keyBtn = $('.mt-manhole__key');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const cv = document.createElement('canvas'); cv.className = 'mt-manhole__canvas'; cv.setAttribute('aria-hidden', 'true'); root.prepend(cv);
  const probe = document.createElement('i'); probe.setAttribute('aria-hidden', 'true'); probe.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;background-color:var(--lamp)'; root.append(probe);
  const text = createText(); const maskCv = document.createElement('canvas'); const mctx = maskCv.getContext('2d');

  let dead = false, W = 0, H = 0, dpr = 1, raf = 0, last = 0, visible = true, gl = null, progs = null, linked = false, par = null, ctxLost = false, buildId = 0;
  let keepCover = false, pendingKind = 'full', geo = null, tex = {}, fbo = {}, job = null, lampLin = [.87, .35, .06], texts = { outer: '', inner: '', sign: '' };
  let coverReady = false, groundReady = false, coverT0 = 0, mountT0 = performance.now(), introT0 = 0, introDone = false, needHQ = true, fontLate = false;
  // the turning iron
  let th = 0, w = 0, settleX = 0, settleV = 0, sl = 0, slV = 0, shake = 0, grab = null, pulses = [], drips = [{ t0: -1 }, { t0: -1 }, { t0: -1 }], nextDrip = 0, quarter = null, nSamples = 4, lastMove = 0;
  const CV = .55, MU = .20, DUR = .55, TRAVEL = (2 * Math.PI) / 3;

  // ---------------------------------------------------------------- physics
  function travelOf(A) {
    let a = 0, v = 0; const dt = 1 / 120;
    for (let i = 0; i < 1200; i++) { const t = i * dt; const T = t < DUR ? A * Math.pow(Math.sin(Math.PI * t / DUR), 2) : 0; v += (T - CV * v - MU * Math.tanh(v / .05)) * dt; if (v < 0) v = 0; a += v * dt; if (t > DUR && v <= 1e-4) break; }
    return a;
  }
  function amplitudeFor(target) { let lo = .05, hi = 40; for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (travelOf(mid) < target) lo = mid; else hi = mid; } return (lo + hi) / 2; }
  function push(dir, strength = 1) {
    if (!coverReady) return;
    const now = performance.now();
    if (reduce.matches) { quarter = { from: th, to: th + dir * Math.PI / 2, t0: now }; wake(); return; }
    pulses.push({ t0: now, dur: DUR, amp: amplitudeFor(TRAVEL * clamp(strength, .2, 1.1)) * dir }); settleX = settleV = 0; wake();
  }
  function step(h, now) {
    let T = 0; for (const p of pulses) { const tt = (now - p.t0) / 1000; if (tt >= 0 && tt < p.dur) T += p.amp * Math.pow(Math.sin(Math.PI * tt / p.dur), 2); }
    if (grab && grab.drag) T += 30 * (grab.target - th) - 9.5 * w;
    const wOld = w;
    w += (T - CV * w - MU * Math.tanh(w / .05)) * h; w = clamp(w, -6.5, 6.5);
    th += w * h;
    const alpha = (w - wOld) / h;
    // water in the low places: a slow oscillator driven by the angular acceleration
    const Om = 2 * Math.PI * 2.2; slV += (-Om * Om * sl - 2 * .22 * Om * slV - alpha * 1.6) * h; sl += slV * h;
    if (Math.abs(w) < .014 && T === 0 && !(grab && grab.drag)) {
      if (w !== 0) { settleX = -Math.sign(w) * .0052; settleV = 0; }
      w = 0;
    }
    const O2 = 2 * Math.PI * 6.5; settleV += (-O2 * O2 * settleX - 2 * .28 * O2 * settleV) * h; settleX += settleV * h;
  }
  const moving = (now) => Math.abs(w) > 1e-4 || pulses.length > 0 || (grab && grab.drag) || Math.abs(settleX) > 2e-5 || Math.abs(sl) > .004 || Math.abs(slV) > .02 || quarter || drips.some((d) => d.t0 > 0 && now - d.t0 < 2400);

  // ---------------------------------------------------------------- gl plumbing
  function compile(src, kind) { const s = gl.createShader(kind); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function program(frag) { const p = gl.createProgram(); gl.attachShader(p, compile(VERT, gl.VERTEX_SHADER)); gl.attachShader(p, compile(frag, gl.FRAGMENT_SHADER)); gl.linkProgram(p); return { p, u: null }; }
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
    gl = cv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    par = gl.getExtension('KHR_parallel_shader_compile');
    progs = { blur: program(BLUR), bake: program(BAKE), ground: program(GROUND), main: program(MAIN) };
    return true;
  }
  function makeTex(w2, h2, data, filter = gl.LINEAR) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w2, h2, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function target(t) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; }
  const drop = (...names) => { for (const n of names) { if (tex[n]) { gl.deleteTexture(tex[n]); tex[n] = null; } if (fbo[n]) { gl.deleteFramebuffer(fbo[n]); fbo[n] = null; } } };
  function pass(P, f, w2, h2, y0, y1, set, src) {
    if (src) bindTex(0, src);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, w2, h2); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y0, w2, y1 - y0);
    gl.useProgram(P.p); set(P.u); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  }
  const bindTex = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };

  // ---------------------------------------------------------------- the layout of the picture
  function readStyle() {
    lampLin = lin(parseColour(getComputedStyle(probe).backgroundColor, '#F0A044'));
    const clean = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    texts = { outer: clean(wordsEl), inner: clean(innerEl), sign: clean(signEl) };
  }
  function geometry() {
    const rCss = .46 * Math.min(W, H), cxCss = W * (.5 + .12 * clamp((W / H - 1) / 1.2, 0, 1)), cyCss = H / 2;
    const Rpx = rCss * dpr, S = clamp(Math.round(2 * PAD * 1.15 * Rpx / 64) * 64, 512, 2048);
    geo = { rCss, cxCss, cyCss, R: Rpx, cx: cxCss * dpr, cy: cyCss * dpr, S, Rtex: S / (2 * PAD), cw: Math.round(W * dpr), ch: Math.round(H * dpr) };
    root.style.setProperty('--cx', `${cxCss}px`); root.style.setProperty('--cy', `${cyCss}px`); root.style.setProperty('--cr', `${rCss}px`);
  }
  function drawMask(plan) {
    const S = geo.S, c = S / 2, Rt = geo.Rtex; maskCv.width = S; maskCv.height = S;
    mctx.globalCompositeOperation = 'source-over'; mctx.fillStyle = '#000'; mctx.fillRect(0, 0, S, S); mctx.globalCompositeOperation = 'lighter';
    const drawRing = (rg, colour, diamond) => {
      if (!rg) return; const capPx = rg.cap * Rt, base = (rg.rMid - rg.cap / 2) * Rt; mctx.fillStyle = colour; mctx.textAlign = 'center'; mctx.textBaseline = 'alphabetic'; mctx.font = FONT(rg.s * Rt);
      for (const it of rg.items) {
        if (it.t === 'sp') continue;
        mctx.save(); mctx.translate(c + base * Math.sin(it.th), c - base * Math.cos(it.th)); mctx.rotate(it.th);
        if (it.t === 'c') mctx.fillText(it.ch, 0, 0);
        else {
          mctx.beginPath(); const cy = -capPx * .5;
          if (diamond) { mctx.moveTo(0, cy - capPx * .5); mctx.lineTo(capPx * .27, cy); mctx.lineTo(0, cy + capPx * .5); mctx.lineTo(-capPx * .27, cy); }
          else for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, rr = (i % 2 ? .17 : .44) * capPx * 1.08; const x = Math.sin(a) * rr, y = cy - Math.cos(a) * rr; if (i) mctx.lineTo(x, y); else mctx.moveTo(x, y); }
          mctx.closePath(); mctx.fill();
        }
        mctx.restore();
      }
    };
    drawRing(plan.outer, 'rgb(255,0,0)', false); drawRing(plan.inner, 'rgb(0,255,0)', true);
    if (plan.sign) {
      const sg = plan.sign; mctx.fillStyle = 'rgb(0,0,255)'; mctx.textAlign = 'left'; mctx.textBaseline = 'alphabetic'; mctx.font = FONT(sg.s * Rt);
      if (sg.star) { mctx.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, rr = (i % 2 ? .115 : .27) * Rt; mctx[i ? 'lineTo' : 'moveTo'](c + Math.sin(a) * rr, c - Math.cos(a) * rr); } mctx.closePath(); mctx.fill(); }
      let x = c - sg.wEm * sg.s * Rt / 2; const y = c + sg.cap * Rt / 2;
      for (const ch of sg.chars) { mctx.fillText(ch, x, y); pen2.font = FONT(100); x += (pen2.measureText(ch).width / 100 + .04) * sg.s * Rt; }
    }
  }
  const pen2 = document.createElement('canvas').getContext('2d');
  function plan() {
    text.reset();
    return { outer: text.ring(texts.outer, BANDS.outer.r, BANDS.outer.cap), inner: text.ring(texts.inner, BANDS.inner.r, BANDS.inner.cap), sign: text.sign(texts.sign) };
  }

  // ---------------------------------------------------------------- the jobs: nothing here takes longer than a few milliseconds a frame
  function* groundJob(id) {
    const { cw, ch } = geo; drop('ground'); tex.ground = makeTex(cw, ch, null); fbo.ground = target(tex.ground);
    const K = 4; const P = progs.ground;
    for (let i = 0; i < K; i++) {
      pass(P, fbo.ground, cw, ch, Math.floor(i * ch / K), Math.floor((i + 1) * ch / K), (u) => { gl.uniform2f(u.u_res, cw, ch); gl.uniform2f(u.u_c, geo.cx, geo.cy); gl.uniform1f(u.u_R, geo.R); gl.uniform1f(u.u_wet, clamp(o.wet / 100, 0, 1)); gl.uniform1f(u.u_grow, clamp((W / H - 1.6) * .22, 0, .5)); });
      yield;
    }
    groundReady = true; needHQ = true;
  }
  function* coverJob(id) {
    const S = geo.S, pl = plan(); drawMask(pl); yield;
    const rhoOf = (rg, cap) => Math.max(.0035, (rg ? rg.cap : cap) / 14);
    const rho = [rhoOf(pl.outer, .06), rhoOf(pl.inner, .05), rhoOf(pl.sign, .2)];
    const sig = rho.map((r2) => clamp(.8 * r2 * geo.Rtex, 1.2, 16));
    drop('mask', 'tmp', 'blur', 'next');
    gl.bindTexture(gl.TEXTURE_2D, null);
    tex.mask = makeTex(S, S, null, gl.NEAREST); gl.bindTexture(gl.TEXTURE_2D, tex.mask); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, maskCv);
    tex.tmp = makeTex(S, S, null, gl.NEAREST); fbo.tmp = target(tex.tmp);
    tex.blur = makeTex(S, S, null); fbo.blur = target(tex.blur);
    tex.next = makeTex(S, S, null); fbo.next = target(tex.next);
    yield;
    const K = 4;
    for (const [src, dst, dir] of [[tex.mask, fbo.tmp, [1, 0]], [tex.tmp, fbo.blur, [0, 1]]]) {
      for (let i = 0; i < K; i++) { pass(progs.blur, dst, S, S, Math.floor(i * S / K), Math.floor((i + 1) * S / K), (u) => { gl.uniform1i(u.u_src, 0); gl.uniform2f(u.u_dir, dir[0], dir[1]); gl.uniform3f(u.u_sig, sig[0], sig[1], sig[2]); gl.uniform1f(u.u_S, S); }, src); yield; }
    }
    for (let i = 0; i < K; i++) {
      pass(progs.bake, fbo.next, S, S, Math.floor(i * S / K), Math.floor((i + 1) * S / K), (u) => { gl.uniform1i(u.u_blur, 0); gl.uniform1f(u.u_S, S); gl.uniform1f(u.u_Rpx, geo.Rtex); gl.uniform1f(u.u_inner, pl.inner ? 0 : 1); gl.uniform3f(u.u_sig, sig[0], sig[1], sig[2]); gl.uniform3f(u.u_rho, rho[0], rho[1], rho[2]); }, tex.blur);
      yield;
    }
    drop('mask', 'tmp', 'blur', 'cover'); tex.cover = tex.next; fbo.cover = fbo.next; tex.next = fbo.next = null; gl.finish();
    const had = coverReady || keepCover; keepCover = false; coverReady = true; coverT0 = had ? performance.now() - 600 : performance.now(); if (!introT0) introT0 = coverT0; needHQ = true;
  }
  function* fullJob(id) { yield* groundJob(id); yield* coverJob(id); }
  function startJob(kind) {
    if (!gl) return; if (!linked) { pendingKind = kind === 'full' || pendingKind === 'full' ? 'full' : kind; wake(); return; }
    const id = ++buildId;
    if (kind === 'full') { coverReady = false; groundReady = false; drop('cover'); }
    job = { id, gen: kind === 'full' ? fullJob(id) : kind === 'ground' ? groundJob(id) : coverJob(id) }; wake();
  }
  function build(kind) {
    if (!W || !H) return;
    if (!gl && !ctxLost) { if (!initGL()) { root.setAttribute('data-flat', ''); return; } }
    if (!gl) return;
    readStyle(); geometry();
    const go = () => { if (dead) return; startJob(kind); };
    const face = FONT(100), sample = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    if (!document.fonts || !document.fonts.load) { go(); return; }
    const loads = document.fonts.load(face, sample); let t = 0; const id = buildId;
    const timeout = new Promise((res) => { t = setTimeout(() => res('late'), 1500); });
    Promise.race([loads, timeout]).then((r) => { clearTimeout(t); if (dead) return; go(); if (r === 'late' && !fontLate) { fontLate = true; loads.then(() => { if (!dead) build('cover'); }, () => {}); } }, () => { clearTimeout(t); if (!dead) go(); });
  }

  // ---------------------------------------------------------------- drawing
  function uniformsMain(P, n, now) {
    const u = P.u; const ang = th + settleX + intro(now);
    gl.uniform2f(u.u_res, geo.cw, geo.ch); gl.uniform2f(u.u_c, geo.cx, geo.cy); gl.uniform1f(u.u_R, geo.R); gl.uniform1f(u.u_ang, ang);
    const rv = coverReady ? clamp((now - coverT0) / 520, 0, 1) : 0; gl.uniform1f(u.u_reveal, rv * rv * (3 - 2 * rv));
    gl.uniform1f(u.u_wet, clamp(o.wet / 100, 0, 1)); gl.uniform1f(u.u_iron, clamp(o.iron / 100, 0, 1));
    gl.uniform1f(u.u_slosh, clamp(sl, -1, 1)); gl.uniform1f(u.u_shake, shake); gl.uniform1f(u.u_time, now / 1000); gl.uniform1i(u.u_n, n);
    gl.uniform3f(u.u_lamp, -1.0, -.8, .95); gl.uniform3f(u.u_lampCol, lampLin[0], lampLin[1], lampLin[2]);
    gl.uniform3f(u.u_cam, (W / 2 - geo.cxCss) / geo.rCss, 0, 2.3);
    const d = new Float32Array(12); drips.forEach((dp, i) => { const age = dp.t0 > 0 ? (now - dp.t0) / 1000 : -1; d.set([-1.12, -.26, age > 2.6 ? -1 : age, 1], i * 4); });
    gl.uniform4fv(u.u_drip, d);
  }
  function intro(now) {
    if (!coverReady || reduce.matches) return 0;
    const dur = Math.max(520, 1700 - (introT0 - mountT0)), t = clamp((now - introT0) / dur, 0, 1); if (t >= 1) { introDone = true; return 0; }
    const e = 1 - Math.pow(1 - t, 3); return -.17 * (1 - e);
  }
  function draw(n, now) {
    if (!gl || !linked || !tex.ground) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, geo.cw, geo.ch); gl.disable(gl.SCISSOR_TEST);
    const P = progs.main; gl.useProgram(P.p);
    bindTex(0, tex.cover || blank()); bindTex(1, tex.ground); gl.uniform1i(P.u.u_cover, 0); gl.uniform1i(P.u.u_ground, 1);
    uniformsMain(P, n, now); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function blank() { if (!tex.blank) tex.blank = makeTex(1, 1, new Uint8Array([Math.round(ZTOP / DMAX * 255), 128, 128, 0])); return tex.blank; }

  // ---------------------------------------------------------------- frames
  const active = (now) => !!job || (coverReady && (!introDone && !reduce.matches)) || (coverReady && now - coverT0 < 560) || moving(now);
  function wake() { if (!raf && !dead && visible) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (dead) return;
    if (!linked && gl) { if (programsDone()) { if (!verify()) { gl = null; root.setAttribute('data-flat', ''); return; } linked = true; startJob(pendingKind); } else { raf = requestAnimationFrame(tick); return; } }
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    if (job) { const r = job.gen.next(); if (r.done) job = null; }
    if (quarter) {
      const t = clamp((now - quarter.t0) / 150, 0, 1); th = quarter.from + (quarter.to - quarter.from) * (1 - Math.pow(1 - t, 3)); if (t >= 1) { th = quarter.to; quarter = null; }
    } else if (coverReady) {
      let acc = dt; while (acc > 1e-6) { const h = Math.min(1 / 240, acc); step(h, now); acc -= h; }
      pulses = pulses.filter((p) => now - p.t0 < p.dur * 1000);
    }
    shake = clamp(Math.abs(w) / 1.1 + Math.abs(slV) * .05, 0, 1);
    // one slow drip now and then, only while the cover moves
    if (!reduce.matches && Math.abs(w) > .12 && now > nextDrip) { const old = drips.reduce((a, b, i) => (b.t0 < drips[a].t0 ? i : a), 0); drips[old] = { t0: now }; nextDrip = now + 750 + Math.random() * 500; }
    const busy = active(now);
    if (gl && linked && groundReady) { draw(busy ? (nSamples > 2 ? 2 : 1) : 4, now); if (!busy) needHQ = false; }
    if (busy) raf = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- pointer and keys
  function local(e) { const r = root.getBoundingClientRect(); const sx = (root.offsetWidth || 1) / (r.width || 1), sy = (root.offsetHeight || 1) / (r.height || 1); return [(e.clientX - r.left) * sx, (e.clientY - r.top) * sy]; }
  const onCover = (x, y) => Math.hypot(x - geo.cxCss, y - geo.cyCss) <= geo.rCss * 1.02;
  const angleAt = (x, y) => Math.atan2(y - geo.cyCss, x - geo.cxCss);
  const onDown = (e) => {
    if (e.button > 0 || !geo || !coverReady) return; const [x, y] = local(e); if (!onCover(x, y)) return;
    grab = { id: e.pointerId, x0: x, y0: y, t0: performance.now(), phi: angleAt(x, y), target: th, drag: false, y };
    try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ }
  };
  const onMove = (e) => {
    if (!geo) return; const [x, y] = local(e);
    if (!grab) { const over = onCover(x, y) && coverReady; if (over !== root.hasAttribute('data-over')) root.toggleAttribute('data-over', over); return; }
    if (e.pointerId !== grab.id) return;
    if (!grab.drag && Math.hypot(x - grab.x0, y - grab.y0) > 6 && !reduce.matches) { grab.drag = true; root.setAttribute('data-held', ''); grab.phi = angleAt(x, y); grab.target = th; pulses = []; wake(); }
    if (grab.drag) { let d = angleAt(x, y) - grab.phi; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; grab.target += d; grab.phi = angleAt(x, y); wake(); }
  };
  const onUp = (e) => {
    if (!grab || e.pointerId !== grab.id) return; const g = grab; grab = null; root.removeAttribute('data-held');
    try { root.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (g.drag) { wake(); return; }
    // a press pushes the iron sideways at that spot: above the middle it turns clockwise, below it the other way
    const dy = (g.y0 - geo.cyCss) / geo.rCss; const dir = dy > .08 ? -1 : 1; push(dir, clamp(Math.abs(dy) * 1.6, .55, 1));
  };
  const onCancel = (e) => { if (grab && e.pointerId === grab.id) { grab = null; root.removeAttribute('data-held'); wake(); } };
  const onLeave = () => { if (!grab) root.removeAttribute('data-over'); };
  const onKey = (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); push(d, 1);
  };
  const onClick = (e) => { if (e.detail === 0) push(1, 1); };
  const onPush = (e) => { push(e && e.detail && e.detail.dir < 0 ? -1 : 1, 1); };
  const onLost = (e) => { e.preventDefault(); ctxLost = true; coverReady = false; groundReady = false; };
  const onRestored = () => { ctxLost = false; gl = null; linked = false; tex = {}; fbo = {}; build('full'); };
  const onReduce = () => { wake(); };
  let sizeT = 0;
  const ro = new ResizeObserver((entries) => {
    const b = boxOf(root); if (b.w < 8 || b.h < 8) return;
    const e = entries[entries.length - 1], bs = e && e.contentBoxSize && e.contentBoxSize[0];
    const nw = Math.round(bs ? bs.inlineSize : b.w), nh = Math.round(bs ? bs.blockSize : b.h);
    if (nw === W && nh === H) return;
    const first = !W; W = nw; H = nh; dpr = Math.min(2, window.devicePixelRatio || 1); while (W * H * dpr * dpr > 4.6e6 && dpr > .75) dpr *= .92;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); geometry();
    clearTimeout(sizeT);
    if (first) { if (!initGL()) { root.setAttribute('data-flat', ''); return; } build('full'); }
    else { coverReady = groundReady = false; sizeT = setTimeout(() => { if (!dead) build('full'); }, 120); }
  });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) { needHQ = true; wake(); } });
  root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onCancel); root.addEventListener('pointerleave', onLeave);
  root.addEventListener('matter:push', onPush);
  keyBtn.addEventListener('keydown', onKey); keyBtn.addEventListener('click', onClick);
  cv.addEventListener('webglcontextlost', onLost); cv.addEventListener('webglcontextrestored', onRestored);
  reduce.addEventListener('change', onReduce);
  ro.observe(root); io.observe(root);

  return {
    update(next) {
      const prev = { ...o, ...{} }; o = { ...o, ...next };
      const before = JSON.stringify(texts); readStyle();
      if (!gl || !linked || !geo) { return; }
      if (JSON.stringify(texts) !== before) startJob('cover');
      else if (prev.wet !== o.wet) startJob('ground');
      needHQ = true; wake();
    },
    replay() { push(1, 1); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); raf = 0; clearTimeout(sizeT); ro.disconnect(); io.disconnect(); job = null; buildId++;
      root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onCancel); root.removeEventListener('pointerleave', onLeave);
      root.removeEventListener('matter:push', onPush);
      keyBtn.removeEventListener('keydown', onKey); keyBtn.removeEventListener('click', onClick);
      cv.removeEventListener('webglcontextlost', onLost); cv.removeEventListener('webglcontextrestored', onRestored); reduce.removeEventListener('change', onReduce);
      if (gl) { for (const k of Object.keys(tex)) if (tex[k]) gl.deleteTexture(tex[k]); for (const k of Object.keys(fbo)) if (fbo[k]) gl.deleteFramebuffer(fbo[k]); for (const p of Object.values(progs || {})) if (p) gl.deleteProgram(p.p); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      gl = null; tex = {}; fbo = {}; probe.remove(); cv.remove(); root.removeAttribute('data-flat'); root.removeAttribute('data-over'); root.removeAttribute('data-held');
      for (const v of ['--cx', '--cy', '--cr']) root.style.removeProperty(v);
    },
  };
}
