// Open the lid: one WebGL2 pass. A laptop (or phone, or browser window) as real geometry in perspective,
// lit by the picture it shows. Units are centimetres, the table is y = 0, z points at the viewer.
const DT = 1.35;
const ROWS = [
  [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2],
  [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
  [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
  [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.75],
  [1, 1, 1, 1.25, 5.5, 1.25, 1, 1, 1, 1],
];
const KW = ROWS.flatMap((r) => [...r, ...new Array(16 - r.length).fill(0)]).map((n) => (Number.isInteger(n) ? `${n}.0` : String(n))).join(',');

const FORMS = {
  Laptop: { id: 0, el: 28, yaw: 0, lid: [15.5, 20.35, 0.55, 1.1, 0.2], gl: [15.22, 9.86, 10.21, 0.9], pc: [14.72, 9.2, 10.15, 0.12], lens: 0.075, span: 21, final: (a) => a },
  Phone: { id: 1, el: 9, yaw: 6, lid: [3.7, 15.8, 0.78, 1.05, 0.3], gl: [3.58, 7.78, 7.9, 0.92], pc: [3.38, 7.28, 7.75, 0.72], lens: 0.11, span: 12, final: (a) => 90 + (a - 108) * 0.35 },
  'Browser window': { id: 2, el: 14, yaw: 0, lid: [14.4, 18.2, 0.7, 0.9, 0.22], gl: [14.08, 7.905, 8.225, 0.4], pc: [13.98, 7.805, 8.225, 0.25], lens: 0, span: 14, final: (a) => 90 + (a - 90) * 0.5 },
};

const VS = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FS = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform vec2 uRes;
uniform vec4 uEx;
uniform vec3 uCP, uCF, uCR, uCU;
uniform float uTan;
uniform int uForm;
uniform vec3 uPiv, uX, uD, uN, uMetal, uGround, uBmin, uBmax;
uniform vec4 uLid, uGl, uPc, uMs, uSt, uCv;
uniform sampler2D uPic, uGlow;
out vec4 oc;
const float BY0 = 0.1, BT = 1.25, DT = ${DT}, KU = 1.85, KZ0 = -8.95, KG = 0.24, HC = 0.30;
const float KW[96] = float[96](${KW});
float gpa;
vec3 gLit, gEmi; float gEdge;

float hash(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec3 dec(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); }
vec3 enc(vec3 c) { c = max(c, 0.0); return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
vec3 tone(vec3 c) { c = max(c, 0.0); vec3 k = vec3(.30); return mix(c, k + (1. - k) * (1. - exp(-(c - k) / (1. - k))), step(k, c)); }
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }

float sdRB2(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
float sdExt(vec2 p2, vec2 hs, float rc, float wv, float hh, float re) {
  float d2 = sdRB2(p2, hs - re, max(rc - re, 0.02));
  vec2 w = vec2(d2, abs(wv) - (hh - re));
  return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - re;
}
vec3 lq(vec3 p) { vec3 r = p - uPiv; return vec3(dot(r, uX), dot(r, uD), dot(r, uN)); }
float sdLid(vec3 q) { return sdExt(vec2(q.x, q.y - uLid.y * .5), vec2(uLid.x, uLid.y * .5), uLid.w, q.z + uLid.z * .5, uLid.z * .5, uMs.x); }
float sdBase(vec3 p) { return sdExt(p.xz, vec2(15.5, 11.), 1.4, p.y - (BY0 + BT * .5), BT * .5, .2); }
float sdHinge(vec3 p) { vec3 a = p - (uPiv - uN * .17 - uD * .12); a.x -= clamp(a.x, -12.5, 12.5); return length(a) - .40; }
vec2 scene(vec3 p) {
  float dl = sdLid(lq(p)); vec2 r = vec2(dl, 2.);
  if (uForm == 0) { float db = sdBase(p); if (db < r.x) r = vec2(db, 1.); float dh = sdHinge(p); if (dh < r.x) r = vec2(dh, 3.); }
  return r;
}
vec3 nrm(vec3 p) { vec2 e = vec2(1., -1.) * .0016; return normalize(e.xyy * scene(p + e.xyy).x + e.yyx * scene(p + e.yyx).x + e.yxy * scene(p + e.yxy).x + e.xxx * scene(p + e.xxx).x); }
vec2 boxHit(vec3 ro, vec3 rd, vec3 lo, vec3 hi) {
  vec3 inv = 1. / rd; vec3 a = (lo - ro) * inv, b = (hi - ro) * inv; vec3 mn = min(a, b), mx = max(a, b);
  return vec2(max(max(mn.x, mn.y), mn.z), min(min(mx.x, mx.y), mx.z));
}

// ---- the hall: one big soft lamp front left, one long tube overhead, a dim cool fill, the slate below
vec3 env(vec3 R, float rg) {
  vec3 c = mix(vec3(.010, .011, .014), vec3(.040, .045, .056), smoothstep(-.15, .85, R.y));
  if (R.y < 0.) c = uGround * (.9 + R.y * .5) + vec3(.004);
  vec3 Ld = normalize(vec3(-.62, .40, .68)); vec3 Lx = normalize(vec3(Ld.z, 0., -Ld.x)); vec3 Ly = cross(Ld, Lx);
  float cl = dot(R, Ld);
  if (cl > .05) {
    vec2 ab = vec2(dot(R, Lx), dot(R, Ly)) / cl; float w = .05 + rg * 1.3;
    float m = (1. - smoothstep(.95 - w, .95 + w, abs(ab.x))) * (1. - smoothstep(.6 - w, .6 + w, abs(ab.y)));
    float g = pow(smoothstep(1.05, -.95, ab.x), 1.5);
    c += vec3(1., .97, .93) * 6.5 * m * (.12 + .88 * g);
  }
  float ph = atan(R.y, R.z); float w2 = .05 + rg * .9;
  float tm = exp(-pow((ph - 1.2) / w2, 2.)) * (1. - smoothstep(.9, 1.7, abs(R.x) / max(length(R.yz), .05)));
  c += vec3(.92, .96, 1.) * 16. * tm;
  float sl = exp(-pow((ph + .42) / (.22 + rg * .8), 2.)) * (1. - smoothstep(.8, 1.6, abs(R.x) / max(length(R.yz), .05)));
  c += vec3(.85, .9, 1.) * 1.1 * sl * smoothstep(-.9, .2, R.x);
  return c;
}
vec3 amb(vec3 N) { return mix(vec3(.018, .020, .026), vec3(.060, .066, .080), N.y * .5 + .5); }

// ---- the picture as a lamp
vec3 gcol(vec2 uv, float lod) { return dec(textureLod(uGlow, clamp(uv, .003, .997), lod).rgb); }
float lidLit(vec3 P) {
  float zn = (P.z - uPiv.z + .5) / uEx.w;
  float row = clamp((uSt.y * 1.35 - zn) / .28, 0., 1.);
  float slit = uSt.x * smoothstep(.62, .95, zn) * (1. - .65 * smoothstep(1.02, 1.2, zn));
  return max(row * smoothstep(0., .12, uSt.y), slit);
}
vec3 sDiff(vec3 P, vec3 N) {
  vec3 q = lq(P); float h = q.z; if (h < .02) return vec3(0.);
  vec2 hs = uPc.xy; float xc = clamp(q.x, -hs.x, hs.x); float ox = abs(q.x - xc);
  vec3 s = vec3(0.);
  for (int k = 0; k < 3; k++) {
    float fk = k == 0 ? .10 : (k == 1 ? .42 : .82);
    float vk = (fk * 2. - 1.) * hs.y;
    vec3 Q = uPiv + uX * xc + uD * (vk + uPc.z);
    vec3 dq = Q - P; float r2 = dot(dq, dq) + 4.; float r = sqrt(r2);
    float cs = h / r; float cp = max(dot(N, dq) / r, 0.);
    float area = 4. * hs.x * hs.y * (k == 1 ? .38 : .31);
    float lod = clamp(log2(r * .34 + ox * .4), 0., 5.);
    s += gcol(vec2(xc / (2. * hs.x) + .5, fk), lod) * (area * cs * cp / (3.14159 * r2));
  }
  return s;
}
vec4 sSpec(vec3 P, vec3 R, float rg) {
  vec3 q = lq(P); vec3 r = vec3(dot(R, uX), dot(R, uD), dot(R, uN));
  if (r.z > -.02 || q.z <= 0.) return vec4(0.);
  float t = q.z / (-r.z); vec2 f = vec2(q.x + r.x * t, q.y - uPc.z + r.y * t);
  float w = .25 + t * rg * 1.1; vec2 a = abs(f) - uPc.xy; float d = max(a.x, a.y);
  float cov = 1. - smoothstep(-w, w, d);
  float lod = clamp(log2(1. + t * rg * 3.), 0., 5.);
  return vec4(gcol(f / (2. * uPc.xy) + .5, lod) * cov / (1. + t * .02), cov);
}
vec3 metalShade(vec3 P, vec3 N, vec3 V, float rg, vec3 base, float ao) {
  float nv = clamp(dot(N, V), 0., 1.); vec3 R = reflect(-V, N);
  vec3 F = base + (1. - base) * pow(1. - nv, 5.) * .6;
  float lit = lidLit(P) * uSt.w;
  vec4 sp = sSpec(P, R, rg);
  vec3 spec = (env(R, rg) * (1. - sp.a) + sp.rgb * lit * .7) * F;
  vec3 alb = base * .8 + .004;
  vec3 dif = alb * (amb(N) + sDiff(P, N) * lit);
  return (spec + dif) * ao;
}

// ---- keys
vec4 keyAt(vec2 xz) {
  float zr = (xz.y - KZ0) / KU;
  if (zr < 0. || zr > 5.62) return vec4(0., 0., -1., 0.);
  int r = zr < .62 ? 0 : min(1 + int(floor(zr - .62)), 5);
  float z0 = r == 0 ? 0. : (.62 + float(r - 1)); float zh = r == 0 ? .62 : 1.;
  float xs = xz.x / KU + 7.5; if (xs < 0. || xs > 15.) return vec4(0., 0., -1., 0.);
  float acc = 0., w = 0.; int jj = 0; bool fd = false;
  for (int j = 0; j < 16; j++) { w = KW[r * 16 + j]; if (w <= 0.) break; if (xs < acc + w) { jj = j; fd = true; break; } acc += w; }
  if (!fd) return vec4(0., 0., -1., 0.);
  float cx = (acc + w * .5 - 7.5) * KU, hx = w * .5 * KU;
  float cz = KZ0 + (z0 + zh * .5) * KU, hz = zh * .5 * KU;
  if (r == 5 && jj >= 7) {
    float zl = zr - z0;
    if (jj == 8) { cz = KZ0 + (z0 + (zl < .5 ? .25 : .75)) * KU; }
    else { if (zl < .5) return vec4(0., 0., -1., 0.); cz = KZ0 + (z0 + .75) * KU; }
    hz = .25 * KU;
  }
  return vec4(xz.x - cx, xz.y - cz, hx - KG * .5, hz - KG * .5);
}
float capD(vec4 k, float f) { return sdRB2(k.xy, k.zw, min(.32, min(k.z, k.w) * .9)) + .055 * f; }
bool capIn(vec3 p) { vec4 k = keyAt(p.xz); return k.z > 0. && capD(k, (p.y - DT) / HC) < 0.; }
vec2 capGrad(vec4 k) { vec2 q = abs(k.xy) - k.zw + .3; vec2 s = sign(k.xy + 1e-5); return q.x > 0. || q.y > 0. ? s * normalize(max(q, 0.) + 1e-4) : (q.x > q.y ? vec2(s.x, 0.) : vec2(0., s.y)); }

void keyShade(vec3 ro, vec3 rd, vec3 V, float t0) {
  float tt = (DT + HC - ro.y) / rd.y, tf = (DT - ro.y) / rd.y;
  float tp = tt; bool inside = false; float tc = tt;
  for (int i = 0; i <= 9; i++) {
    tc = mix(tt, tf, float(i) / 9.);
    if (capIn(ro + rd * tc)) { inside = true; break; }
    tp = tc;
  }
  vec3 P; vec3 N = vec3(0., 1., 0.); float ao = 1.; vec3 kc = vec3(.075, .078, .086); float fr = 0.; float edge = 0.;
  float fp = t0 * gpa * 1.5;
  if (inside) {
    float lo = tp, hi = tc;
    if (tc <= tt + 1e-4) { hi = tt; lo = tt; }
    else { for (int j = 0; j < 5; j++) { float mid = (lo + hi) * .5; if (capIn(ro + rd * mid)) hi = mid; else lo = mid; } }
    P = ro + rd * hi; vec4 k = keyAt(P.xz); float f = clamp((P.y - DT) / HC, 0., 1.);
    float dd = -capD(k, f); vec2 g = capGrad(k);
    kc *= .92 + .16 * hash(floor(vec2(P.x / KU * 1.3, P.z / KU * 1.3)) + vec2(3., 7.));
    if (f > .975) {
      float s = clamp(1. - dd / .10, 0., 1.); s *= s;
      N = normalize(vec3(g.x * s * 1.5, 1., g.y * s * 1.5) - vec3(k.x / k.z, 0., k.y / k.w) * vec3(.05, 0., .05));
      ao = 1.; edge = step(dd, fp * 1.5);
    } else { N = normalize(vec3(g.x, .22, g.y)); ao = .45 + .55 * f; edge = 1.; }
    fr = f;
  } else {
    P = ro + rd * tf; vec4 k = keyAt(P.xz);
    float d = k.z > 0. ? capD(k, 0.) : 1.; ao = .10 + .90 * smoothstep(0., .45, d); edge = step(d, fp * 3.);
    kc = vec3(.020, .021, .024);
  }
  gEdge = max(gEdge, edge);
  float lit = lidLit(P) * uSt.w; vec3 R = reflect(-V, N);
  float nv = clamp(dot(N, V), 0., 1.); float F = .05 + .9 * pow(1. - nv, 5.);
  vec4 sp = sSpec(P, R, .42);
  vec3 spec = (env(R, .42) * (1. - sp.a) * (fr > .975 ? 1. : .28) + sp.rgb * lit * 1.5) * F;
  vec3 dif = kc * (amb(N) * .8 + sDiff(P, N) * lit * 1.4);
  gLit = (spec + dif) * ao;
}

// ---- lid
void lidFace(vec3 P, vec3 N, vec3 V, vec3 rd, vec3 rdx, vec3 rdy, float t) {
  vec3 q = lq(P);
  float fp = max(t * gpa * 1.1 / max(dot(N, V), .25), .002);
  float dG = sdRB2(vec2(q.x, q.y - uGl.z), uGl.xy, uGl.w); float cG = 1. - smoothstep(-fp, fp, dG);
  float dP = sdRB2(vec2(q.x, q.y - uPc.z), uPc.xy, uPc.w); float cP = 1. - smoothstep(-fp, fp, dP);
  vec3 N2 = N; float dim = 1.;
  if (uForm == 2) {
    for (int b = 0; b < 3; b++) {
      vec2 d = vec2(q.x + uLid.x - 1.0 - float(b) * .8, q.y - (uGl.z + uGl.y + .87));
      float rr = length(d);
      if (rr < .28) { float m = smoothstep(.28, .2, rr); N2 = normalize(N - (uX * d.x + uD * d.y) * 2.4 * m); dim = mix(1., .5, m * smoothstep(.0, .2, rr)); }
    }
  }
  vec3 met = metalShade(P, N2, V, .34, uMetal * dim, 1.);
  vec3 R = reflect(rd, N);
  vec3 glass = env(R, .1) * .03 + vec3(.0025, .0028, .0034);
  vec3 col = mix(met, glass, cG);
  if (uMs.y > 0.) {
    float lv = (uPc.z + uPc.y + uGl.z + uGl.y) * .5; float lr = length(vec2(q.x, q.y - lv));
    col = mix(col, vec3(.0015, .002, .004) + vec3(.05, .06, .08) * smoothstep(.004, 0., abs(lr - uMs.y * 1.35)) * .5, 1. - smoothstep(uMs.y * 1.4 - fp, uMs.y * 1.4 + fp, lr));
    col = mix(col, vec3(.0008, .001, .002), 1. - smoothstep(uMs.y - fp, uMs.y + fp, lr));
  }
  gLit = col;
  if (cP > 0.) {
    float tt = 1. / dot(rd, uN); float tq = dot(uPiv - uCP, uN);
    vec2 suv = (vec2(q.x, q.y - uPc.z)) / (2. * uPc.xy) + .5;
    vec3 qx = lq(uCP + rdx * (tq / dot(rdx, uN))), qy = lq(uCP + rdy * (tq / dot(rdy, uN)));
    vec2 sx = vec2(qx.x, qx.y - uPc.z) / (2. * uPc.xy) + .5, sy = vec2(qy.x, qy.y - uPc.z) / (2. * uPc.xy) + .5;
    vec2 iuv = .5 + (suv - .5) * uCv.xy + uCv.zw;
    vec2 dx = (sx - suv) * uCv.xy, dy = (sy - suv) * uCv.xy;
    vec3 pc = dec(textureGrad(uPic, clamp(iuv, 0., 1.), dx, dy).rgb);
    vec3 wash = gcol(suv, .0) * .55 * smoothstep(0., .7, uSt.y);
    gEmi = mix(wash, pc, smoothstep(0., 1., uSt.z)) * cP;
    gLit = mix(gLit, glass * .6, cP);
  }
}

// ---- reflection of the machine in the table: cone traced, soft
vec3 reflCol(vec3 p, vec3 R) {
  vec3 N = nrm(p); vec3 V = -R; vec2 s = scene(p);
  if (s.y == 2. && dot(N, uN) > .85) {
    vec3 q = lq(p); vec2 a = abs(vec2(q.x, q.y - uPc.z)) - uPc.xy;
    if (max(a.x, a.y) < 0.) { vec2 suv = vec2(q.x, q.y - uPc.z) / (2. * uPc.xy) + .5; return gcol(suv, 1.) * mix(.5 * smoothstep(0., .7, uSt.y), 1., uSt.z); }
    return vec3(.003);
  }
  return metalShade(p, N, V, .4, uMetal, 1.);
}
vec3 tableCol(vec3 P, vec3 rd, float msk) {
  vec3 g = uGround; float span = uEx.w;
  float dM = scene(P + vec3(0., .03, 0.)).x;
  float sh = .55 * exp(-dM / .5) + .26 * exp(-dM / 3.) + .12 * exp(-dM / 9.);
  float pool = exp(-pow(length((P.xz - vec2(0., uPiv.z - 4. * span * .1)) * vec2(.8, 1.)) / (span * 1.45), 2.));
  vec3 c = g * (1. + .6 * pool) * (1. - sh);
  float dark = 1. - smoothstep(.15, .5, lum(enc(g)));
  float zf = max(P.z - (uForm == 0 ? 11. : uPiv.z), 0.);
  float vis = uForm == 0 ? smoothstep(10.9, 13.5, P.z) : 1.;
  float shp = exp(-pow(P.x / (uPc.x * .64 + 1.5), 2.)) * exp(-pow(zf / (span * .20), 1.6));
  c += (g * 4. + .05) * sDiff(P, vec3(0., 1., 0.)) * (uForm == 0 ? 60. : 9.) * shp * lidLit(P) * uSt.w * vis * dark * (1. - sh * .6);
  if (dM < span * 1.2 && rd.y < 0.) {
    vec3 R = vec3(rd.x, -rd.y, rd.z); vec3 ro = P + vec3(0., .01, 0.);
    vec2 tb = boxHit(ro, R, uBmin, uBmax);
    if (tb.x < tb.y && tb.y > 0.) {
      float t = max(tb.x, 0.), best = 1e9, bt = t;
      for (int i = 0; i < 34; i++) {
        float d = scene(ro + R * t).x; float ratio = d / (t * .26 + .5);
        if (ratio < best) { best = ratio; bt = t; }
        if (d < .004) break;
        t += max(d, .03) * .9; if (t > tb.y) break;
      }
      float cov = 1. - smoothstep(0., 1.7, best);
      if (cov > .003) {
        float fres = .03 + .30 * pow(1. - clamp(-rd.y, 0., 1.), 4.);
        c += reflCol(ro + R * bt, R) * cov * fres * 1.5 * exp(-bt * .09);
      }
    }
  }
  return g + (c - g) * msk;
}

void shade(vec2 fc, float msk) {
  vec3 ro = uCP;
  vec2 n0 = (fc - .5 * uRes) / (.5 * uRes.y), nx = (fc + vec2(1., 0.) - .5 * uRes) / (.5 * uRes.y), ny = (fc + vec2(0., 1.) - .5 * uRes) / (.5 * uRes.y);
  vec3 rd = normalize(uCF + (uCR * n0.x + uCU * n0.y) * uTan);
  vec3 rdx = normalize(uCF + (uCR * nx.x + uCU * nx.y) * uTan), rdy = normalize(uCF + (uCR * ny.x + uCU * ny.y) * uTan);
  gLit = vec3(0.); gEmi = vec3(0.); gEdge = 0.;
  float tg = rd.y < -1e-4 ? -ro.y / rd.y : 1e9;
  vec2 tb = boxHit(ro, rd, uBmin, uBmax);
  float t = max(tb.x, 0.), tmax = min(tb.y, tg); bool hit = false; float minr = 1e9; vec2 h = vec2(1., 0.);
  if (tb.x < tb.y && tb.y > 0.) {
    for (int i = 0; i < 72; i++) {
      h = scene(ro + rd * t); float eps = .0011 + t * gpa * .3;
      if (h.x < eps) { hit = true; break; }
      minr = min(minr, h.x / (t * gpa)); t += h.x * .92; if (t > tmax) break;
    }
  }
  if (hit && t < tg) {
    vec3 P = ro + rd * t; vec3 N = nrm(P); vec3 V = -rd;
    if (abs(dot(N, rd)) < .33) gEdge = 1.;
    if (h.y == 2.) {
      vec3 q = lq(P);
      if (q.z > -.05 && dot(N, uN) > .85) lidFace(P, N, V, rd, rdx, rdy, t);
      else gLit = metalShade(P, N, V, .34, uMetal, 1.);
    } else if (h.y == 3.) {
      gLit = metalShade(P, N, V, .5, uMetal * .75, 1.);
    } else {
      bool kb = N.y > .8 && P.y > DT - .03 && abs(P.x) < 14.2 && P.z > KZ0 - .5 && P.z < KZ0 + 5.62 * KU + .5;
      bool top = N.y > .8 && P.y > DT - .03;
      float ao = 1.;
      if (kb && rd.y < 0.) keyShade(ro, rd, V, t);
      else if (top) {
        vec2 tp = vec2(P.x, P.z - 6.35); float dT = sdRB2(tp, vec2(7., 3.7), .5);
        float line = 1. - smoothstep(0., t * gpa * 1.6 + .03, abs(dT));
        float inT = 1. - smoothstep(-.02, .02, dT);
        gLit = metalShade(P, N, V, mix(.34, .16, inT), uMetal, 1. - .8 * line) + vec3(.03, .033, .038) * smoothstep(0., .03, dT) * (1. - smoothstep(.03, .09, dT)) * .6;
      } else gLit = metalShade(P, N, V, .36, uMetal, 1.);
    }
  } else {
    if (minr < 2.) gEdge = 1.;
    vec3 P = ro + rd * min(tg, 1e4);
    if (tg < 1e8) gLit = tableCol(P, rd, msk); else gLit = uGround;
  }
}

void main() {
  gpa = 2. * uTan / uRes.y;
  vec2 fc = gl_FragCoord.xy; float dpr = uEx.x;
  vec2 dm = min(fc, uRes - fc) / dpr; float msk = smoothstep(1.5, uEx.z, min(dm.x, dm.y));
  vec2 o[4] = vec2[4](vec2(.125, .375), vec2(-.375, .125), vec2(-.125, -.375), vec2(.375, -.125));
  vec3 L = vec3(0.), E = vec3(0.); bool aa = false;
  for (int i = 0; i < 5; i++) {
    if (i > 0 && !aa) break;
    shade(fc + (i == 0 ? vec2(0.) : o[i - 1]), msk);
    if (i == 0) { L = gLit; E = gEmi; aa = gEdge > .5; if (aa) { L = vec3(0.); E = vec3(0.); } }
    else { L += gLit * .25; E += gEmi * .25; }
  }
  vec3 col = enc(tone(L) + E);
  if (msk <= 0.) col = enc(uGround);
  else if (E.x + E.y + E.z <= 0.) col += (hash(fc) - .5) / 255. * msk;
  oc = vec4(col, 1.);
}`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ease = (u) => u * u * (3 - 2 * u);
const smooth5 = (x) => x * x * x * (x * (x * 6 - 15) + 10);
const rad = Math.PI / 180;
const FOV = 8;
const UN = ['uRes', 'uEx', 'uCP', 'uCF', 'uCR', 'uCU', 'uTan', 'uForm', 'uPiv', 'uX', 'uD', 'uN', 'uMetal', 'uGround', 'uBmin', 'uBmax', 'uLid', 'uGl', 'uPc', 'uMs', 'uSt', 'uCv', 'uPic', 'uGlow'];

function srgb2lin(c) { return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }

export function mount(root, options = {}) {
  let o = { form: 'Laptop', angle: 108, light: 70, ...options };
  const sig = new AbortController(); const on = { signal: sig.signal };
  let canvas = root.querySelector('.mt-open-lid__canvas');
  const img = root.querySelector('[data-image="image"]');
  const btn = root.querySelector('.mt-open-lid__lid');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const S = { alive: true, gl: null, prog: null, U: {}, T: {}, vis: true, raf: 0, w: 0, h: 0, dpr: 1, lost: false, flat: false, started: false, picOK: false, lum: .3, anis: null,
    a: 0, from: 0, to: 0, t0: 0, dur: 0, os: 0, moving: false, row: 0, pic: 0, slit: 0, drag: null, last: 0, cam: null, gnd: [.1, .12, .14], met: [.05, .06, .07], hasSrc: false, ctx: null };
  const ccv = document.createElement('canvas'); ccv.width = ccv.height = 1;
  const cx2 = ccv.getContext('2d', { willReadFrequently: true });

  const F = () => FORMS[o.form] || FORMS.Laptop;
  const finalAngle = () => clamp(F().final(+o.angle || 108), 20, 125);

  function parseColor(s, fb) {
    s = String(s || '').trim(); if (!s) return fb;
    let m = /^#([0-9a-f]{6})$/i.exec(s); let v;
    if (m) v = [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)];
    else if ((m = /^#([0-9a-f]{3})$/i.exec(s))) v = [...m[1]].map((c) => parseInt(c + c, 16));
    else { try { cx2.clearRect(0, 0, 1, 1); cx2.fillStyle = '#010203'; cx2.fillStyle = s; cx2.fillRect(0, 0, 1, 1); const d = cx2.getImageData(0, 0, 1, 1).data; v = [d[0], d[1], d[2]]; } catch (e) { return fb; } }
    return v.map((c) => srgb2lin(c / 255));
  }
  function colours() {
    const cs = getComputedStyle(root);
    S.gnd = parseColor(cs.getPropertyValue('--ground'), S.gnd);
    S.met = parseColor(cs.getPropertyValue('--metal'), S.met);
  }

  // ------------------------------------------------------------ geometry for one angle
  function geom(a, f = F()) {
    const yaw = f.yaw * rad, ar = a * rad;
    const rot = (v) => [v[0] * Math.cos(yaw) + v[2] * Math.sin(yaw), v[1], -v[0] * Math.sin(yaw) + v[2] * Math.cos(yaw)];
    const X = rot([1, 0, 0]), D = rot([0, Math.sin(ar), Math.cos(ar)]), N = rot([0, -Math.cos(ar), Math.sin(ar)]);
    const [hw, L, T] = f.lid;
    let piv;
    if (f.id === 0) piv = [0, DT + 0.38, -10];
    else {
      const ys = [0, -T].map((w) => w * N[1]);
      piv = [0, -Math.min(...ys) - 0.03, 0];
    }
    const at = (x, v, w) => [piv[0] + X[0] * x + D[0] * v + N[0] * w, piv[1] + X[1] * x + D[1] * v + N[1] * w, piv[2] + X[2] * x + D[2] * v + N[2] * w];
    return { X, D, N, piv, at };
  }
  function points(a, f = F()) {
    const g = geom(a, f); const [hw, L, T] = f.lid; const p = [];
    for (const x of [-hw, hw]) for (const v of [0, L]) for (const w of [-T, 0]) p.push(g.at(x, v, w));
    if (f.id === 0) for (const x of [-15.5, 15.5]) for (const y of [0.1, DT]) for (const z of [-11, 11]) p.push([x, y, z]);
    return p;
  }
  function camera(f = F()) {
    const W = S.w, H = S.h; if (!W || !H) return null;
    const el = f.el * rad, tanH = Math.tan(FOV * rad), asp = W / H;
    const pts = points(finalAngle(), f);
    const Fv = [0, -Math.sin(el), -Math.cos(el)], R = [1, 0, 0], U = [0, Math.cos(el), -Math.sin(el)];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    let tgt = [0, 12, 0], dist = 120;
    for (let it = 0; it < 6; it++) {
      const cp = [tgt[0] - Fv[0] * dist, tgt[1] - Fv[1] * dist, tgt[2] - Fv[2] * dist];
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of pts) { const r = [p[0] - cp[0], p[1] - cp[1], p[2] - cp[2]]; const d = dot(r, Fv); const x = dot(r, R) / (d * tanH), y = dot(r, U) / (d * tanH); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const fit = Math.max((y1 - y0) / (2 * 0.86), (x1 - x0) / (2 * asp * 0.9));
      const sx = (x0 + x1) / 2 * tanH * dist, sy = ((y0 + y1) / 2 - 0.05) * tanH * dist;
      tgt = [tgt[0] + R[0] * sx + U[0] * sy, tgt[1] + U[1] * sy, tgt[2] + U[2] * sy]; dist *= fit;
    }
    const cp = [tgt[0] - Fv[0] * dist, tgt[1] - Fv[1] * dist, tgt[2] - Fv[2] * dist];
    return { cp, F: Fv, R, U, tanH, dist, tgt };
  }
  function project(p) {
    const c = S.cam; if (!c) return [0, 0];
    const r = [p[0] - c.cp[0], p[1] - c.cp[1], p[2] - c.cp[2]];
    const d = r[0] * c.F[0] + r[1] * c.F[1] + r[2] * c.F[2];
    const x = (r[0] * c.R[0] + r[1] * c.R[1] + r[2] * c.R[2]) / (d * c.tanH), y = (r[0] * c.U[0] + r[1] * c.U[1] + r[2] * c.U[2]) / (d * c.tanH);
    return [S.w / 2 + x * S.h / 2, S.h / 2 - y * S.h / 2];
  }

  // ------------------------------------------------------------ GL
  function sh(type, src) { const s = S.gl.createShader(type); S.gl.shaderSource(s, src); S.gl.compileShader(s); return s; }
  function tex(unit) {
    const gl = S.gl; const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([8, 8, 10, 255])); gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  }
  function initGL() {
    try {
      const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
      if (!gl) return false; S.gl = gl;
      const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { S.gl = null; return false; }
      S.prog = p; gl.useProgram(p);
      for (const n of UN) S.U[n] = gl.getUniformLocation(p, n);
      S.T.pic = tex(0); S.T.glow = tex(1);
      S.anis = gl.getExtension('EXT_texture_filter_anisotropic');
      gl.uniform1i(S.U.uPic, 0); gl.uniform1i(S.U.uGlow, 1);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      return true;
    } catch (e) { S.gl = null; return false; }
  }

  // ------------------------------------------------------------ the picture
  let cover = [1, 1, 0, 0];
  function setFlat(v) { S.flat = v; root.classList.toggle('is-flat', v); }
  function uploadPicture() {
    if (!S.gl || S.lost) return;
    if (!img.complete || !img.naturalWidth) { S.picOK = false; return; }
    const gl = S.gl; const iw = img.naturalWidth, ih = img.naturalHeight;
    try {
      let src = img; const mx = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 4096);
      if (Math.max(iw, ih) > mx) { const k = mx / Math.max(iw, ih); const c = document.createElement('canvas'); c.width = Math.round(iw * k); c.height = Math.round(ih * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); src = c; }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, S.T.pic); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.generateMipmap(gl.TEXTURE_2D);
      if (S.anis) gl.texParameterf(gl.TEXTURE_2D, S.anis.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(S.anis.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      S.picOK = true; setFlat(false);
    } catch (e) { S.picOK = false; setFlat(true); return; }
    glowMap();
  }
  function glowMap() {
    if (!S.gl || !S.picOK) return;
    const gl = S.gl; const iw = img.naturalWidth, ih = img.naturalHeight; const pc = F().pc; const asp = pc[0] / pc[1];
    let sw = iw, sh2 = ih; const ia = iw / ih;
    if (ia > asp) sw = ih * asp; else sh2 = iw / asp;
    const sx = (iw - sw) / 2, sy = (ih - sh2) / 2;
    cover = ia > asp ? [asp / ia, 1, 0, 0] : [1, ia / asp, 0, 0];
    const gw = asp >= 1 ? 96 : Math.max(24, Math.round(96 * asp)), gh = asp >= 1 ? Math.max(24, Math.round(96 / asp)) : 96;
    let data;
    try {
      let c = document.createElement('canvas'); c.width = gw * 4; c.height = gh * 4; let x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(img, sx, sy, sw, sh2, 0, 0, c.width, c.height);
      for (const k of [2, 1]) { const c2 = document.createElement('canvas'); c2.width = gw * k; c2.height = gh * k; const x2 = c2.getContext('2d'); x2.imageSmoothingQuality = 'high'; x2.drawImage(c, 0, 0, c2.width, c2.height); c = c2; }
      data = c.getContext('2d').getImageData(0, 0, gw, gh).data;
    } catch (e) { data = new Uint8ClampedArray(gw * gh * 4).fill(60); }
    const px = new Float32Array(gw * gh * 3); let lsum = 0;
    for (let i = 0; i < gw * gh; i++) { for (let k = 0; k < 3; k++) px[i * 3 + k] = data[i * 4 + k]; lsum += srgb2lin(data[i * 4 + 1] / 255) * .7 + srgb2lin(data[i * 4] / 255) * .2 + srgb2lin(data[i * 4 + 2] / 255) * .1; }
    S.lum = lsum / (gw * gh);
    const tmp = new Float32Array(px.length);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) for (let k = 0; k < 3; k++) { let s = 0; for (let d = -1; d <= 1; d++) s += px[(y * gw + clamp(x + d, 0, gw - 1)) * 3 + k]; tmp[(y * gw + x) * 3 + k] = s / 3; }
      for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) for (let k = 0; k < 3; k++) { let s = 0; for (let d = -1; d <= 1; d++) s += tmp[(clamp(y + d, 0, gh - 1) * gw + x) * 3 + k]; px[(y * gw + x) * 3 + k] = s / 3; }
    }
    const out = new Uint8Array(gw * gh * 4);
    for (let i = 0; i < gw * gh; i++) { for (let k = 0; k < 3; k++) out[i * 4 + k] = Math.round(px[i * 3 + k]); out[i * 4 + 3] = 255; }
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, S.T.glow); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gw, gh, 0, gl.RGBA, gl.UNSIGNED_BYTE, out); gl.generateMipmap(gl.TEXTURE_2D);
  }

  // ------------------------------------------------------------ drawing
  function size() {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return false;
    let dpr = Math.min(window.devicePixelRatio || 1, 2); if (w * h * dpr * dpr > 3.4e6) dpr = Math.sqrt(3.4e6 / (w * h));
    if (w === S.w && h === S.h && dpr === S.dpr && S.cam) return true;
    S.w = w; S.h = h; S.dpr = dpr; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    S.cam = camera(); return true;
  }
  function draw() {
    const gl = S.gl; if (!gl || S.lost || !S.cam) return;
    const f = F(); const g = geom(S.a, f); const c = S.cam; const [hw, L, T, Rc, re] = f.lid;
    gl.viewport(0, 0, canvas.width, canvas.height);
    const u = S.U;
    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    gl.uniform4f(u.uEx, S.dpr, 1, 60, f.span);
    gl.uniform3fv(u.uCP, c.cp); gl.uniform3fv(u.uCF, c.F); gl.uniform3fv(u.uCR, c.R); gl.uniform3fv(u.uCU, c.U); gl.uniform1f(u.uTan, c.tanH);
    gl.uniform1i(u.uForm, f.id);
    gl.uniform3fv(u.uPiv, g.piv); gl.uniform3fv(u.uX, g.X); gl.uniform3fv(u.uD, g.D); gl.uniform3fv(u.uN, g.N);
    gl.uniform3fv(u.uMetal, S.met); gl.uniform3fv(u.uGround, S.gnd);
    if (!S.bb || S.bb.f !== f) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let a = 0; a <= 126; a += 14) for (const p of points(a, f)) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p[i]); hi[i] = Math.max(hi[i], p[i]); } S.bb = { f, lo, hi }; }
    const lo = S.bb.lo, hi = S.bb.hi;
    gl.uniform3f(u.uBmin, lo[0] - 1, -0.3, lo[2] - 1); gl.uniform3f(u.uBmax, hi[0] + 1, hi[1] + 1, hi[2] + 1);
    gl.uniform4f(u.uLid, hw, L, T, Rc); gl.uniform4fv(u.uGl, f.gl); gl.uniform4fv(u.uPc, f.pc); gl.uniform4f(u.uMs, re, f.lens, 0, 0);
    const expo = clamp(0.62 / (0.2 + S.lum) ** 0.7, 0.4, 2.1);
    gl.uniform4f(u.uSt, S.slit, S.row, S.pic, (o.light / 100) * 3.4 * expo);
    gl.uniform4fv(u.uCv, cover);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ------------------------------------------------------------ motion
  const now = () => performance.now();
  function go(to, dur, os) { S.from = S.a; S.to = to; S.dur = Math.max(1, dur); S.os = os || 0; S.t0 = now(); S.moving = true; need(); }
  function profile(u) {
    const d = S.to - S.from;
    if (S.os > 0) {
      const u1 = 0.86;
      if (u < u1) return S.from + (d + S.os) * smooth5(u / u1);
      return S.to + S.os * (1 - ease((u - u1) / (1 - u1)));
    }
    return S.from + d * (d < 0 ? (u < 0.5 ? 4 * u * u * u : 1 - ((-2 * u + 2) ** 3) / 2) : ease(u));
  }
  function stateStep(dt) {
    const lit = S.a > 10;
    const rt = lit ? 1.5 : 0, pt = lit && S.row > 0.9 ? 1 : 0;
    S.row = clamp(S.row + Math.sign(rt - S.row) * Math.min(Math.abs(rt - S.row), dt * (lit ? 1.5 / 0.8 : 1.5 / 0.25)), 0, 1.5);
    S.pic = clamp(S.pic + Math.sign(pt - S.pic) * Math.min(Math.abs(pt - S.pic), dt * (pt ? 1 / 0.5 : 1 / 0.2)), 0, 1);
    S.slit = ease(clamp((S.a - 0.4) / 2.2, 0, 1)) * (1 - ease(clamp((S.a - 9) / 12, 0, 1)));
    return Math.abs(rt - S.row) > 1e-3 || Math.abs(pt - S.pic) > 1e-3;
  }
  function frame() {
    S.raf = 0; if (!S.alive) return;
    const t = now(); const dt = Math.min(0.05, Math.max(0.001, (t - (S.last || t - 16)) / 1000)); S.last = t;
    let busy = false;
    if (S.moving) { const u = clamp((t - S.t0) / S.dur, 0, 1); S.a = profile(u); if (u >= 1) { S.a = S.to; S.moving = false; } else busy = true; }
    if (S.drag && S.drag.on) { S.a += (S.drag.target - S.a) * 0.55; busy = busy || Math.abs(S.drag.target - S.a) > 0.02; busy = true; }
    if (stateStep(dt)) busy = true;
    if (size()) draw();
    syncAria();
    if (busy && S.vis) S.raf = requestAnimationFrame(frame); else S.last = 0;
  }
  function need() { if (!S.raf && S.alive) S.raf = requestAnimationFrame(frame); }
  function syncAria() {
    const open = (S.drag && S.drag.on ? S.drag.target : S.to) > 5; btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  const openTo = (dur = 1500, os = 0.7) => { if (reduced.matches) { S.a = S.to = finalAngle(); S.moving = false; S.row = 1.5; S.pic = 1; S.slit = 0; need(); return; } go(finalAngle(), dur, os); };
  function closeLid() { if (reduced.matches) { S.a = S.to = 0; S.moving = false; S.row = 0; S.pic = 0; S.slit = 0; need(); return; } S.to = 0; go(0, 1050, 0); }
  function toggle() { if (S.to > 5) closeLid(); else openTo(); }

  // ------------------------------------------------------------ pointer and keys
  function topEdge(a) { const f = F(); const g = geom(a, f); const [hw, L] = f.lid; return [g.at(-hw, L, -f.lid[2] / 2), g.at(hw, L, -f.lid[2] / 2)].map(project); }
  function nearTop(px, py) {
    const [l, r] = topEdge(S.a); const x0 = Math.min(l[0], r[0]) - 26, x1 = Math.max(l[0], r[0]) + 26; if (px < x0 || px > x1) return false;
    const k = (px - l[0]) / ((r[0] - l[0]) || 1); const y = l[1] + (r[1] - l[1]) * clamp(k, 0, 1);
    return Math.abs(py - y) < 40;
  }
  function angleForY(y, off) {
    const want = y + off; let best = 0, bd = 1e9;
    for (let a = 0; a <= 114; a += 0.5) { const e = topEdge(a); const yy = (e[0][1] + e[1][1]) / 2; const d = Math.abs(yy - want); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  const local = (e) => { const b = root.getBoundingClientRect(); const sx = b.width / (root.offsetWidth || 1); return [(e.clientX - b.left) / sx, (e.clientY - b.top) / sx]; };
  btn.addEventListener('pointermove', (e) => {
    if (S.drag) {
      const d = S.drag; const [px, py] = local(e);
      if (!d.on && Math.abs(py - d.py) > 4 && d.grab) { d.on = true; S.moving = false; btn.dataset.grab = '2'; }
      if (d.on) { d.target = clamp(angleForY(py, d.off), 0, 114); need(); }
      return;
    }
    const [px, py] = local(e); const g = nearTop(px, py) ? '1' : ''; if (btn.dataset.grab !== g) { if (g) btn.dataset.grab = g; else btn.removeAttribute('data-grab'); }
  }, on);
  btn.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return; const [px, py] = local(e);
    const grab = nearTop(px, py); const [l, r] = topEdge(S.a);
    S.drag = { on: false, grab, py, off: (l[1] + r[1]) / 2 - py, target: S.a, id: e.pointerId };
    try { btn.setPointerCapture(e.pointerId); } catch (er) { /* not capturable */ }
  }, on);
  function release() {
    const d = S.drag; S.drag = null; btn.removeAttribute('data-grab');
    if (!d || !d.on) return;
    S.suppress = true; setTimeout(() => { S.suppress = false; }, 0);
    S.to = S.a;
    if (S.a < 12) { S.to = 0; go(0, 380, 0); } else if (S.a > 95) { go(finalAngle(), 520, 0.5); }
  }
  btn.addEventListener('pointerup', release, on);
  btn.addEventListener('pointercancel', release, on);
  btn.addEventListener('lostpointercapture', () => { if (S.drag && S.drag.on) release(); else S.drag = null; }, on);
  btn.addEventListener('click', (e) => { if (S.suppress) { e.preventDefault(); return; } toggle(); }, on);
  btn.addEventListener('keydown', (e) => {
    const k = e.key; const cur = S.drag ? S.a : S.to; let to = null;
    if (k === 'ArrowUp' || k === 'ArrowRight') to = Math.min(114, cur + 9); else if (k === 'ArrowDown' || k === 'ArrowLeft') to = Math.max(0, cur - 9);
    else if (k === 'Home') to = 0; else if (k === 'End') to = finalAngle();
    if (to === null) return; e.preventDefault();
    if (reduced.matches) { S.a = S.to = to; S.moving = false; need(); return; }
    S.to = to; go(to, 320, 0);
  }, on);

  // ------------------------------------------------------------ settings, size, visibility
  function labels() {
    const n = o.form === 'Phone' ? ['Phone with your picture on the screen', 'Phone. Press to lay it down or stand it up, arrow keys tilt it.'] : o.form === 'Browser window' ? ['Browser window with your picture in it', 'Browser window. Press to lay it down or stand it up, arrow keys tilt it.'] : ['Laptop with your picture on the screen', 'Laptop lid. Press to close or open it, arrow keys move it.'];
    root.setAttribute('aria-label', n[0]); btn.setAttribute('aria-label', n[1]);
  }
  const ro = new ResizeObserver(() => { if (size()) need(); }); ro.observe(root);
  const io = new IntersectionObserver((es) => { S.vis = es[es.length - 1].isIntersecting; if (S.vis) need(); }, { rootMargin: '80px' }); io.observe(root);
  const mo = new MutationObserver(() => { if (img.complete && img.naturalWidth) uploadPicture(); need(); });
  mo.observe(img, { attributes: true, attributeFilter: ['src', 'srcset'] });
  img.addEventListener('load', () => { uploadPicture(); if (!S.started) begin(); need(); }, on);
  img.addEventListener('error', () => { if (!S.started) begin(); }, on);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); S.lost = true; }, on);
  canvas.addEventListener('webglcontextrestored', () => { S.lost = false; if (initGL()) { uploadPicture(); need(); } }, on);
  reduced.addEventListener('change', () => { if (reduced.matches) { S.moving = false; S.a = S.to; S.row = S.to > 10 ? 1.5 : 0; S.pic = S.to > 10 ? 1 : 0; need(); } }, on);

  function begin() {
    if (S.started) return; S.started = true;
    if (reduced.matches) { openTo(); return; }
    setTimeout(() => { if (S.alive && S.to === 0 && !S.drag) openTo(); }, 90);
  }

  colours(); labels();
  if (!initGL()) setFlat(true);
  size();
  if (S.gl && img.complete && img.naturalWidth) uploadPicture();
  if (!S.gl) S.started = true;
  if (S.gl && (img.complete && img.naturalWidth)) begin();
  need();

  return {
    update(next) {
      const prev = o; o = { ...o, ...next };
      colours();
      if (next.form !== undefined && next.form !== prev.form) {
        labels(); S.cam = null; if (S.picOK) glowMap(); size();
        if (S.to > 5) { S.to = finalAngle(); go(S.to, 700, 0.3); }
      } else if (next.angle !== undefined && next.angle !== prev.angle) {
        S.cam = null; size();
        if (S.to > 5) { S.to = finalAngle(); go(S.to, 600, 0.3); }
      }
      if (next.image !== undefined && img.complete && img.naturalWidth) uploadPicture();
      need();
    },
    replay() { if (!S.gl) return; S.moving = false; S.a = 0; S.to = 0; S.row = 0; S.pic = 0; S.slit = 0; need(); setTimeout(() => { if (S.alive && S.to === 0) openTo(); }, 160); },
    destroy() {
      S.alive = false; cancelAnimationFrame(S.raf); S.raf = 0; sig.abort(); ro.disconnect(); io.disconnect(); mo.disconnect();
      const gl = S.gl;
      if (gl) { try { gl.deleteTexture(S.T.pic); gl.deleteTexture(S.T.glow); gl.deleteProgram(S.prog); const ex = gl.getExtension('WEBGL_lose_context'); if (ex) ex.loseContext(); } catch (e) { /* gone already */ } }
      const fresh = canvas.cloneNode(false); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh); canvas = fresh;
      root.classList.remove('is-flat'); btn.removeAttribute('data-grab'); btn.setAttribute('aria-expanded', 'true');
      root.setAttribute('aria-label', 'Laptop with your picture on the screen'); btn.setAttribute('aria-label', 'Laptop lid. Press to close or open it, arrow keys move it.');
    },
  };
}
