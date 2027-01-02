const FRAG = `#version 300 es
precision highp float;
#define NP 10
#define NW 3
#define NK 8
#define NS 64
#define PI 3.14159265
#define KB 2
uniform vec2 R;
uniform float P;
uniform vec4 uA[NP];
uniform vec4 uB[NP];
uniform vec4 uWin[NW];
uniform float uCl[NK];
uniform vec4 uGeo;
uniform vec4 uCap;
uniform vec4 uC0;
uniform vec4 uC1;
uniform vec4 uFl;
uniform vec4 uGa;
uniform vec2 uGb;
uniform vec4 uBk;
uniform vec4 uTr;
uniform vec4 uTs;
uniform vec4 uPl[3];
uniform vec4 uWinR;
uniform vec4 uLp;
uniform vec4 uShk;
uniform vec4 uMisc;
uniform vec4 uMis2;
uniform vec3 uWall;
uniform vec3 uFelt;
uniform vec3 uEnam;
uniform vec3 uInk;
uniform vec3 uPaper;
uniform sampler2D uT0;
uniform sampler2D uT1;
uniform sampler2D uT2;
uniform sampler2D uT3;
uniform sampler2D uT4;
uniform sampler2D uStill;
uniform int uStrip;
uniform ivec4 uN;
uniform ivec4 uM;
out vec4 oc;
float gG, gB, gSh, gOc;
bool gCap;
float gMode;
vec4 gC;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
float fbm(vec2 p) { float a = 0., w = .5; for (int i = 0; i < 4; i++) { a += w * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.7; w *= .5; } return a; }
void U(inout vec2 r, float d, float id) { if (d < r.x) r = vec2(d, id); }
float sdBox(vec3 p, vec3 b, float r) { vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float sdSeg(vec3 p, vec3 a, vec3 b) { vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }
float sdBox2(vec2 p, vec2 b) { vec2 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.); }
vec3 pathQ(vec2 p) {
float bd = 1e9, bs = 0., bsd = 0.;
for (int i = 0; i < NP; i++) {
if (i >= uN.x) break;
vec4 a = uA[i], b = uB[i];
if (b.x < -.5) continue;
float d, s, sd;
if (b.x < 2.5) {
vec2 A = a.xy, u = (a.zw - a.xy) / b.z, w = p - A;
float t = clamp(dot(w, u), b.x == 1. ? -1e4 : 0., b.x == 2. ? 1e4 : b.z);
vec2 e = w - u * t;
d = length(e); s = b.y + t; sd = dot(e, vec2(-u.y, u.x));
} else {
vec2 w = p - a.xy; float sg = sign(b.z);
float da = (atan(w.y, w.x) - a.w) * sg; da = mod(da + PI, 2. * PI) - PI;
float tt = clamp(da, 0., abs(b.z));
float an = a.w + sg * tt; vec2 dir = vec2(cos(an), sin(an));
vec2 e = w - dir * a.z; d = length(e); s = b.y + a.z * tt;
vec2 tg = sg * vec2(-dir.y, dir.x); sd = dot(e, vec2(-tg.y, tg.x));
}
if (d < bd) { bd = d; bs = s; bsd = sd; }
}
return vec3(bd, bs, bsd);
}
void flange(inout vec2 r, float e, float rad, float sd, float zr, float ro) {
vec2 qp = vec2(abs(e - .2 * ro) - .09 * ro, rad - 1.38 * ro + .03 * ro);
U(r, length(max(qp, 0.)) + min(max(qp.x, qp.y), 0.) - .03 * ro, 1.);
U(r, max(e - .1 * ro, rad - 1.2 * ro), 2.);
float sec = 6.2831853 / 8.;
float a = mod(atan(zr, sd) + sec * .5, sec) - sec * .5;
vec2 bp = vec2(rad * cos(a) - 1.15 * ro, rad * sin(a));
U(r, max(length(bp) - .1 * ro, abs(e - .34 * ro) - .095 * ro), 7.);
}
void trunk(inout vec2 r, float s, float lat, float zr, float rT, float sp, float off) {
float rad = length(vec2(lat, zr));
if (rT <= 0.) return;
if (rad > 1.9 * rT) { gB = min(gB, rad - 1.9 * rT); return; }
U(r, rad - rT, 1.);
float k = floor((s - off) / sp + .5);
float e = abs(s - off - k * sp);
if (e < .7 * rT) flange(r, e, rad, lat, zr, rT);
U(r, max(abs(e - 1.02 * rT) - .26 * rT, rad - 1.08 * rT), 2.);
}
vec2 map(vec3 p) {
float ro = uGeo.x, ri = uGeo.y, zc = uGeo.z, Le = uGeo.w;
vec2 r = vec2(p.z, 8.);
gG = 1e5; gB = 1e5;
vec2 xy = p.xy;
if (uMisc.x > 0.) xy -= uShk.xy * smoothstep(uMisc.x, uMisc.x * .2, length(xy - uShk.zw));
vec3 q = pathQ(xy);
float s = q.y, sd = q.z, zr = p.z - zc;
float rad = length(vec2(q.x, zr));
if (rad < 2.3 * ro) {
float cut = max(-s, s - Le);
float flare = ro * .42 * pow(max(1. - s / (ro * .95), 0.), 2.);
float tube = rad - ro - flare;
float win = 1e5;
for (int i = 0; i < NW; i++) { if (i >= uN.y) break; win = min(win, max(uWin[i].x - s, s - uWin[i].y)); }
U(r, max(max(tube, cut), -win), 1.);
gG = max(max(rad - ro, ri - rad), max(win, cut));
U(r, length(vec2(s - .03 * ro, rad - 1.4 * ro)) - .09 * ro, 1.);
for (int i = 0; i < NW; i++) {
if (i >= uN.y) break;
vec4 w = uWin[i];
if (w.y <= w.x) continue;
float e0 = abs(s - w.x), e1 = abs(s - w.y);
if (e0 < .62 * ro) flange(r, e0, rad, sd, zr, ro);
if (e1 < .62 * ro) flange(r, e1, rad, sd, zr, ro);
U(r, max(abs(s - (w.x - .66 * ro)) - .24 * ro, rad - 1.085 * ro), 2.);
U(r, max(abs(s - (w.y + .66 * ro)) - .24 * ro, rad - 1.085 * ro), 2.);
}
float eL = Le - s;
if (eL > -.05 * ro && eL < .62 * ro) flange(r, max(eL, 0.), rad, sd, zr, ro);
for (int i = 0; i < NK; i++) {
if (i >= uN.z) break;
float e = abs(s - uCl[i]);
if (e < .5 * ro) {
U(r, max(e - .17 * ro, rad - 1.075 * ro), 7.);
vec3 ep = vec3(e, abs(sd) - 1.34 * ro, zr + 1.16 * ro);
vec3 eq = abs(ep) - vec3(.3, .34, .07) * ro;
U(r, length(max(eq, 0.)) + min(max(eq.x, max(eq.y, eq.z)), 0.) - .03 * ro, 7.);
U(r, length(vec3(e, abs(sd) - 1.34 * ro, zr + 1.16 * ro + .07 * ro)) - .13 * ro, 7.);
}
}
float rc = uCap.x;
float ct0 = -(uCap.y + .62 * ro), ct1 = -.16 * ro;
float ends = max(ct0 - s, s - ct1);
float Rt = rc + .24 * ro, Ri = rc + .12 * ro;
float half_ = zr - .22 * rc;
U(r, max(max(max(rad - Rt, Ri - rad), half_), ends), 1.);
U(r, max(max(max(rad - Ri, Ri - .08 * ro - rad), half_), ends), 2.);
U(r, max(abs(s - ct0 + .09 * ro) - .09 * ro, max(rad - Rt - .14 * ro, half_)), 1.);
vec2 pv = uFl.yz;
float ca = cos(uFl.x), sa = sin(uFl.x);
vec2 wv = p.xy - pv;
float fa = dot(wv, vec2(ca, sa)), fb = dot(wv, vec2(-sa, ca));
float Rf = 1.3 * ro;
U(r, max(abs(fa) - .1 * ro, length(vec2(fb - Rf, zr)) - Rf), 10.);
U(r, max(length(wv) - .17 * ro, abs(zr) - .85 * ro), 7.);
} else gB = min(gB, rad - 2.3 * ro);
if (gCap && uCap.w > .5) {
float al, sc_;
if (gMode < .5) { al = s - gC.x; sc_ = sd; }
else { vec2 w = xy - gC.yz; float cs = cos(gC.w), sn = sin(gC.w); al = cs * w.x + sn * w.y; sc_ = -sn * w.x + cs * w.y; }
float L = uCap.y, rc = uCap.x;
float rr = length(vec2(sc_, zr)), aa = abs(al);
float rE = rc + (aa < .36 * L ? 1.2 : 0.) + (aa > .375 * L && aa < .44 * L ? 1.8 : 0.);
float cr = .3 * rc;
vec2 w2 = vec2(rr - (rE - cr), aa - (.5 * L - cr));
U(r, min(max(w2.x, w2.y), 0.) + length(max(w2, 0.)) - cr, 3.);
}
float gr = uGa.z;
if (gr > 0.) gB = min(gB, sdSeg(vec3(p.xy, p.z - zc), vec3(uGa.xy, 0.), vec3(uGb, 0.)) - 1.45 * gr);
if (gr > 0. && p.y > min(uGa.y - gr * 1.3, uGb.y - 20.) && p.y < max(uGa.y + gr * 1.3, uGb.y + 20.) && p.x > min(uGa.x - gr * 1.3, uGb.x - 20.) && p.x < max(uGa.x + gr * 1.3, uGb.x + 20.)) {
vec2 g = p.xy - uGa.xy;
float gd = length(g), hz = .44 * gr, zg = p.z - zc, zd = hz * .42;
vec2 qb = vec2(gd - gr + .07 * gr, abs(zg) - hz + .07 * gr);
float cv = max(gd - .88 * gr, zd - .8 - zg);
U(r, max(length(max(qb, 0.)) + min(max(qb.x, qb.y), 0.) - .07 * gr, -cv), 1.);
U(r, length(vec2(gd - .93 * gr, zg - hz)) - .075 * gr, 1.);
U(r, max(gd - .86 * gr, abs(zg - zd) - .7), 5.);
vec2 sdir = normalize(uGb - uGa.xy);
U(r, sdSeg(vec3(p.xy, zg), vec3(uGa.xy, 0.), vec3(uGb, 0.)) - .16 * gr, 1.);
vec2 n0 = uGa.xy + sdir * gr * .98, n1 = uGa.xy + sdir * gr * 1.1;
U(r, sdSeg(vec3(p.xy, zg), vec3(n0, 0.), vec3(n1, 0.)) - .27 * gr, 7.);
vec2 dir = vec2(cos(uGa.w), sin(uGa.w));
float along = dot(g, dir), across = dot(g, vec2(-dir.y, dir.x));
float wd = mix(.032 * gr, .007 * gr, clamp(along / (.78 * gr), 0., 1.));
float d2 = max(abs(across) - wd, max(along - .78 * gr, -.22 * gr - along));
float dz = abs(zg - zd - .05 * gr) - .018 * gr;
U(r, length(max(vec2(d2, dz), 0.)) + min(max(d2, dz), 0.), 9.);
U(r, length(vec3(g, zg - zd - .06 * gr)) - .09 * gr, 1.);
}
vec2 bk = p.xy - uBk.xy;
if (uBk.z > 0.) gB = min(gB, length(max(abs(vec3(bk, zr)) - vec3(uBk.z + 14., uBk.w + 14., uBk.z + 14.), 0.)));
if (uBk.z > 0. && abs(bk.x) < uBk.z + 14. && abs(bk.y) < uBk.w + 14.) {
float rb_ = length(vec2(bk.x, zr));
float sec = 6.2831853 / 26.;
float a = mod(atan(zr, bk.x) + sec * .5, sec) - sec * .5;
vec2 pw = vec2(rb_ * cos(a), rb_ * sin(a)) - vec2(uBk.z, 0.);
float d = max(length(pw) - 1.7, abs(bk.y) - uBk.w);
for (int k = 0; k < 4; k++) {
float yk = mix(-uBk.w, uBk.w, float(k) / 3.);
d = min(d, length(vec2(rb_ - uBk.z, bk.y - yk)) - (k == 0 ? 2.7 : 1.9));
}
d = max(d, -(zr + 1.5));
U(r, d, 6.);
U(r, max(max(abs(bk.y - uBk.w) - 1.6, rb_ - uBk.z), -(zr + 1.5)), 6.);
for (int k = 0; k < 2; k++) {
vec2 hk = bk - vec2(k == 0 ? -uBk.z : uBk.z, -uBk.w);
U(r, max(length(hk) - 3.4, max(p.z - zc, -p.z + 2.)), 7.);
U(r, max(length(hk) - 10., abs(p.z - 2.5) - 2.5), 7.);
}
}
trunk(r, p.x, p.y - uTr.x, p.z - uTr.z, uTr.y, uTr.w, uTr.w * .37);
trunk(r, p.y, p.x - uTs.x, p.z - uTs.z, uTs.y, uTs.w, uTs.w * .23);
if (p.z >= 40.) gB = min(gB, p.z - 12.);
else {
for (int i = 0; i < 3; i++) {
vec4 pl = uPl[i];
if (pl.z <= 0.) continue;
vec2 c = p.xy - pl.xy;
if (abs(c.x) > pl.z + 16. || abs(c.y) > pl.w + 16.) continue;
U(r, sdBox(vec3(c, p.z - 2.5), vec3(pl.zw, 2.5), 2.3), 5.);
if (i == 1) {
float fr = max(sdBox2(c, pl.zw + 7.), -sdBox2(c, pl.zw + .5));
U(r, max(fr - .5, abs(p.z - 3.5) - 3.5), 1.);
}
vec2 cn = abs(c) - (pl.zw - 15.);
U(r, length(vec3(cn, p.z - 5.)) - 5.6, 7.);
}
}
gB = gB > .05 ? max(gB, .06 * p.z + .5) : 1e5;
return r;
}
void nrm2(vec3 p, out vec3 nO, out vec3 nG) {
const vec2 k = vec2(1., -1.); const float e = .45;
vec2 m1 = map(p + k.xyy * e); float g1 = gG;
vec2 m2 = map(p + k.yyx * e); float g2 = gG;
vec2 m3 = map(p + k.yxy * e); float g3 = gG;
vec2 m4 = map(p + k.xxx * e); float g4 = gG;
nO = normalize(k.xyy * m1.x + k.yyx * m2.x + k.yxy * m3.x + k.xxx * m4.x);
nG = normalize(k.xyy * g1 + k.yyx * g2 + k.yxy * g3 + k.xxx * g4);
}
vec3 Ld(vec3 p) { return normalize(uLp.xyz - p); }
const vec3 KEY = vec3(3.3, 3.05, 2.75);
float shadowF(vec3 p, vec3 L) {
float res = 1., t = 2.5, tr = 1.;
for (int i = 0; i < 26; i++) {
if (i >= uM.w) break;
vec3 q = p + L * t;
vec2 m = map(q);
if (gG < 0.) tr *= .9;
if (m.x < .25) return 0.;
res = min(res, 9. * m.x / t);
t += clamp(m.x, 2., 70.);
if (t > 1100. || q.z > uMisc.z + 5.) break;
}
return clamp(res, 0., 1.) * tr;
}
float aoF(vec3 p, vec3 n) {
float o = 0., s = 1.;
for (int i = 0; i < 4; i++) { if (i >= uM.z) break; float h = uGeo.x * (.04 + .13 * float(i)); o += (h - map(p + n * h).x) * s; s *= .62; }
return clamp(1. - 1.5 * o / uGeo.x, .08, 1.);
}
vec3 wallAlb(vec2 xy) {
float bw = uLp.w, bi = floor(xy.x / bw), bx = xy.x / bw - bi;
float r1 = h21(vec2(bi, 3.7));
float g = min(bx, 1. - bx) * bw;
float streak = fbm(vec2(xy.x * .55 + bi * 13., xy.y * .012));
vec3 a = uWall * (.78 + .44 * r1) * (.82 + .36 * streak);
return a * mix(1., .05, smoothstep(2.6, .6, g));
}
vec3 wallN(vec2 xy) {
float bw = uLp.w, bi = floor(xy.x / bw), bx = xy.x / bw - bi;
float r1 = h21(vec2(bi, 3.7)), r2 = h21(vec2(bi, 9.1));
float g = min(bx, 1. - bx) * bw, sg = bx < .5 ? -1. : 1.;
float tx = (r1 - .5) * .045 + .02 * sin(xy.y * .0035 + r2 * 6.2) + sg * smoothstep(4., .5, g) * .9;
float ty = .02 * (fbm(xy * .01 + bi) - .5);
return normalize(vec3(-tx, -ty, 1.));
}
vec3 env(vec3 p, vec3 r, float soft) {
if (r.z < 0.) {
float t = p.z / max(-r.z, .02);
vec2 h = p.xy + r.xy * t;
return wallAlb(h) * .5 * (.5 + .5 * smoothstep(-1., .3, -r.y));
}
float t = (uMisc.w - p.z) / max(r.z, .02);
vec2 h = p.xy + r.xy * t;
vec2 lo = uWinR.xy, hi = uWinR.zw;
float e = max(soft * t, 1.5);
float inx = smoothstep(lo.x - e, lo.x + e, h.x) * smoothstep(hi.x + e, hi.x - e, h.x);
float iny = smoothstep(lo.y - e, lo.y + e, h.y) * smoothstep(hi.y + e, hi.y - e, h.y);
float cx = .5 * (lo.x + hi.x), bw = .014 * (hi.x - lo.x) + e * .6;
float vb = smoothstep(bw * .5, bw, abs(h.x - cx));
float sp = 7.5 * uGeo.x, ty = abs(fract((h.y - lo.y) / sp + .5) - .5) * sp;
float hb = smoothstep(bw * .4, bw * .9, ty);
float pane = vb * hb;
vec3 sky = vec3(5.2, 5.7, 6.4) * mix(.8, 1.05, smoothstep(lo.y, lo.y + (hi.y - lo.y) * .6, h.y));
vec3 amb = mix(vec3(.04, .034, .03), vec3(.2, .165, .13), smoothstep(.4, -.9, r.y));
return mix(amb, sky, inx * iny * pane);
}
vec3 shWall(vec3 p, vec3 rd) {
vec3 n = wallN(p.xy), alb = wallAlb(p.xy), L = Ld(p);
float ndl = max(dot(n, L), 0.);
float sh = gSh, oc = gOc;
vec3 dif = alb * (vec3(.2, .19, .2) * oc + KEY * ndl * sh * (.55 + .45 * oc));
vec3 rf = reflect(rd, n);
float nv = max(dot(n, -rd), 0.), F = .03 + .97 * pow(1. - nv, 5.);
return dif + env(p, rf, .03) * F * oc;
}
vec3 shBrass(vec3 p, vec3 n, vec3 rd, float k) {
float tn = clamp(uMis2.x * (.2 + 1.1 * fbm(p.xy * .013 + 7.)) + k, 0., 1.);
float f0 = fbm(p.xy * .09);
vec2 g = vec2(f0 - fbm(p.xy * .09 + vec2(.7, 0.)), f0 - fbm(p.xy * .09 + vec2(0., .7)));
n = normalize(n + vec3(g, 0.) * (.055 * (.3 + tn)));
vec3 r = reflect(rd, n);
vec3 F0 = mix(vec3(.93, .64, .24), vec3(.42, .26, .11), tn);
float nv = clamp(dot(n, -rd), 0., 1.);
vec3 F = F0 + (1. - F0) * pow(1. - nv, 5.);
float oc = gOc;
vec3 e = min(env(p, r, mix(.055, .17, tn)), vec3(3.4));
vec3 L = Ld(p);
float sh = gSh;
vec3 dif = F0 * .1 * (.2 + .8 * max(dot(n, L), 0.) * sh);
return e * F * oc + dif;
}
vec3 shFelt(vec3 p, vec3 n, vec3 rd) {
float fib = .75 + .5 * vn(p.xy * 1.9 + 3.) * vn(p.yx * 2.7);
vec3 alb = uFelt * fib, L = Ld(p);
float sh = gSh, oc = gOc, nv = max(dot(n, -rd), 0.);
vec3 c = alb * (vec3(.2, .19, .2) * oc + KEY * max(dot(n, L), 0.) * sh * .8);
return c + pow(1. - nv, 3.) * .22 * vec3(.4, .55, .3) * oc;
}
vec3 shIron(vec3 p, vec3 n, vec3 rd) {
vec3 L = Ld(p); float sh = gSh, oc = gOc;
vec3 r = reflect(rd, n); float nv = max(dot(n, -rd), 0.), F = .05 + .4 * pow(1. - nv, 4.);
return vec3(.05, .048, .05) * (vec3(.3) * oc + KEY * max(dot(n, L), 0.) * sh) + env(p, r, .05) * F * oc;
}
float txt(int i, vec2 uv) {
if (i == 0) return textureLod(uT0, uv, 0.).r;
if (i == 1) return textureLod(uT1, uv, 0.).r;
if (i == 2) return textureLod(uT2, uv, 0.).r;
return textureLod(uT3, uv, 0.).r;
}
float txtR(int i, vec2 uv) {
float c = txt(i, uv);
if (i == 2) c = mix(textureLod(uT2, uv, 0.).g, c, uMis2.y <= 0. ? 0. : smoothstep(uMis2.y * 1.06, uMis2.y * 1.06 - .05, uv.x));
return c;
}
vec3 shPlate(vec3 p, vec3 n, vec3 rd, float id) {
int pi = -1;
for (int i = 0; i < 3; i++) { vec4 pl = uPl[i]; if (pl.z > 0. && abs(p.x - pl.x) <= pl.z + 1. && abs(p.y - pl.y) <= pl.w + 1.) pi = i; }
float cov = 0., edge = 99.;
vec2 uv = vec2(.5), ts = vec2(.001);
bool dial = false;
vec2 g = p.xy - uGa.xy;
if (pi >= 0) {
vec4 pl = uPl[pi];
uv = (p.xy - pl.xy) / (2. * pl.zw) + .5;
edge = min(pl.z - abs(p.x - pl.x), pl.w - abs(p.y - pl.y));
} else if (uGa.z > 0. && length(g) < uGa.z * .9) {
dial = true; pi = 3; uv = g / (2. * uGa.z) + .5;
}
vec2 np = vec2(0.);
if (pi >= 0) {
ts = 1. / vec2(pi == 0 ? textureSize(uT0, 0) : pi == 1 ? textureSize(uT1, 0) : pi == 2 ? textureSize(uT2, 0) : textureSize(uT3, 0));
cov = txtR(pi, uv);
np = .45 * vec2(txtR(pi, uv + vec2(ts.x, 0.)) - txtR(pi, uv - vec2(ts.x, 0.)), txtR(pi, uv + vec2(0., ts.y)) - txtR(pi, uv - vec2(0., ts.y)));
}
n = normalize(n + vec3(-np, 0.) * .5 + vec3(.025 * (vec2(fbm(p.xy * .007), fbm(p.yx * .007 + 9.)) - .5), 0.) + vec3(.012 * (vec2(vn(p.xy * .6), vn(p.yx * .6 + 5.)) - .5), 0.));
vec3 alb = uEnam * (.93 + .1 * fbm(p.xy * .03));
if (dial) alb = uEnam * .95;
float chip = step(.6, vn(p.xy * .2)) * step(.5, vn(p.xy * .035 + 4.)) * smoothstep(8., 2., edge);
alb = mix(alb, vec3(.025, .02, .02), chip);
float pit = step(.93, vn(p.xy * .9 + 2.)) * .5;
alb *= 1. - pit * smoothstep(60., 4., edge) * .5;
alb = mix(alb, uInk, cov * (1. - chip));
if (dial) {
vec2 so = g - vec2(2.2, 3.2) * uGa.z / 50.;
vec2 dir = vec2(cos(uGa.w), sin(uGa.w));
float along = dot(so, dir), across = dot(so, vec2(-dir.y, dir.x));
float nd = max(abs(across) - .02 * uGa.z, max(along - .78 * uGa.z, -.22 * uGa.z - along));
alb *= 1. - .55 * smoothstep(1.2, -.2, nd);
}
vec3 L = Ld(p);
float sh = gSh, oc = gOc;
if (dial) { oc = mix(oc, 1., .6); }
vec3 dif = alb * (vec3(.2, .19, .2) * oc + KEY * max(dot(n, L), 0.) * sh * (.6 + .4 * oc));
vec3 rf = reflect(rd, n);
float nv = max(dot(n, -rd), 0.), F = (.018 + .98 * pow(1. - nv, 5.)) * (1. - .85 * cov);
return dif + env(p, rf, .05) * F * oc;
}
vec3 shCap(vec3 p, vec3 n, vec3 rd) {
vec2 xy = p.xy;
if (uMisc.x > 0.) xy -= uShk.xy * smoothstep(uMisc.x, uMisc.x * .2, length(xy - uShk.zw));
vec3 q = pathQ(xy);
float zr = p.z - uGeo.z, al, sc_;
if (gMode < .5) { al = q.y - gC.x; sc_ = q.z; }
else { vec2 w = xy - gC.yz; float cs = cos(gC.w), sn = sin(gC.w); al = cs * w.x + sn * w.y; sc_ = -sn * w.x + cs * w.y; }
float L = uCap.y, rc = uCap.x, aa = abs(al) / L;
vec3 L3 = Ld(p);
float sh = gSh, oc = gOc;
vec3 r = reflect(rd, n);
float nv = max(dot(n, -rd), 0.);
if (aa < .36) {
vec2 uv = vec2(al / (.72 * L) + .5, sc_ / (2. * rc) + .5);
float ink = zr > -.3 * rc ? textureLod(uT4, uv, 0.).r : 0.;
float fib = .92 + .12 * vn(p.xy * .8);
vec3 alb = mix(uPaper * fib, uInk, ink);
float edge = smoothstep(.01, .0, .36 - aa) * 0.;
vec3 c = alb * (vec3(.2, .19, .2) * oc + KEY * max(dot(n, L3), 0.) * sh * (.6 + .4 * oc));
return c + env(p, r, .06) * (.02 + .3 * pow(1. - nv, 5.)) * oc;
}
if (aa > .375 && aa < .44) return shFelt(p, n, rd);
if (aa >= .44) return shBrass(p, n, rd, .25);
float brush = fbm(vec2(al * .5, sc_ * 3.)) - .5;
n = normalize(n + vec3(0., 0., 0.) + vec3(.0, brush * .05, 0.));
r = reflect(rd, n);
vec3 F0 = vec3(.62, .64, .66), F = F0 + (1. - F0) * pow(1. - nv, 5.);
return env(p, r, .05) * F * oc + F0 * .08 * (.2 + max(dot(n, L3), 0.) * sh);
}
vec3 post(vec3 c, vec2 px) {
vec2 v = px / R - .5;
c *= (1. - .5 * dot(v, v)) * .95;
c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.);
return pow(c, vec3(1. / 2.2));
}
vec3 shade(vec3 p, vec3 n, vec3 rd, float id) {
vec3 c;
gSh = shadowF(p + n * 1.5, Ld(p)); gOc = aoF(p + n * .6, n);
if (id > 7.5 && id < 8.5) return shWall(p, rd);
if (id > 8.5 && id < 9.5) {
vec3 r = reflect(rd, n); float nv = max(dot(n, -rd), 0.);
c = vec3(.02) + env(p, r, .02) * (.05 + .3 * pow(1. - nv, 4.));
} else if (id < 1.5 || id > 9.5) c = shBrass(p, n, rd, 0.);
else if (id < 2.5) c = shFelt(p, n, rd);
else if (id < 3.5) c = shCap(p, n, rd);
else if (id < 5.5) c = shPlate(p, n, rd, id);
else if (id < 6.5) c = shIron(p, n, rd);
else c = shBrass(p, n, rd, .5);
vec2 g = p.xy - uGa.xy;
if (uGa.z > 0. && length(g) < uGa.z * .88 && p.z < uGeo.z + .5 * uGa.z && (id == 5. || id == 9. || id == 1.)) {
vec3 nn = normalize(vec3(g / uGa.z * .6, 1.));
vec3 r = reflect(rd, nn);
float F = .05 + .95 * pow(1. - nn.z, 5.);
c = c * .93 + env(vec3(p.xy, uGeo.z + .5 * uGa.z), r, .02) * (F + .03);
}
return c;
}
vec3 trace(vec2 px) {
vec3 ro = vec3(px, uMisc.z), rd = vec3(0., 0., -1.);
vec3 col = vec3(0.), thr = vec3(1.);
float t = 0., sgn = 1., tin = 0.;
for (int b = 0; b < 6; b++) {
if (b >= uN.w) break;
bool hit = false, hitO = false;
float id = 0.;
vec3 p = ro;
for (int i = 0; i < NS; i++) {
if (i >= uM.x) break;
p = ro + rd * t;
vec2 m = map(p);
float dg = gG * sgn, dd = min(min(m.x, dg), gB);
if (dd < .3) { hit = true; hitO = m.x <= dg; id = m.y; break; }
t += dd * .96;
if (p.z > uMisc.z + 40. && rd.z > 0.) break;
if (t > 2400.) break;
}
if (!hit) { col += thr * env(p, rd, .02) * .6; break; }
vec3 nO, n;
nrm2(p, nO, n);
if (hitO) { col += thr * shade(p, nO, rd, id); break; }
vec3 nf = n * sgn;
float cs = clamp(dot(-rd, nf), 0., 1.);
float F = .04 + .96 * pow(1. - cs, 5.);
col += thr * F * env(p, reflect(rd, nf), .012) * (sgn > 0. ? 1. : .5);
float eta = sgn > 0. ? 1. / 1.5 : 1.5;
vec3 rf = refract(rd, nf, eta);
if (dot(rf, rf) < .01) { rd = reflect(rd, nf); ro = p + rd * .8; t = 0.; continue; }
thr *= (1. - F);
if (sgn > 0.) { tin = t; } else { thr *= exp(-vec3(.55, .16, .3) * clamp((t) / uGeo.x, 0., 1.5) * .22); }
rd = normalize(rf);
ro = p + rd * .8; t = 0.;
sgn = -sgn;
}
return col;
}
bool nearCap(vec2 px) {
float L = uCap.y, rc = uCap.x;
float lim = (rc + 3.) * 1.5 + 16.;
for (int i = 0; i < 2; i++) {
vec2 pp = px - (i == 0 ? vec2(0.) : uMis2.zw);
if (gMode < .5) {
vec3 q = pathQ(pp);
if (abs(q.y - gC.x) < L * .5 + 19. && q.x < lim) return true;
} else {
vec2 w = pp - gC.yz; float cs = cos(gC.w), sn = sin(gC.w);
if (abs(cs * w.x + sn * w.y) < L * .5 + 19. && abs(-sn * w.x + cs * w.y) < lim) return true;
}
}
return false;
}
bool flapMask(vec2 px) {
float ro = uGeo.x;
vec2 dir = vec2(-sin(uFl.x), cos(uFl.x));
for (int i = 0; i < 2; i++) {
vec2 w = px - (i == 0 ? vec2(0.) : uMis2.zw) - uFl.yz;
float t = clamp(dot(w, dir), 0., 2.7 * ro);
if (length(w - dir * t) < .3 * ro + 12.) return true;
}
return false;
}
bool needleMask(vec2 px) {
float gr = uGa.z; vec2 dir = vec2(cos(uGa.w), sin(uGa.w));
for (int i = 0; i < 2; i++) {
vec2 g = px - uGa.xy - (i == 0 ? vec2(0.) : vec2(2.2, 3.2) * gr / 50.);
float t = clamp(dot(g, dir), -.25 * gr, .8 * gr);
if (length(g - dir * t) < .12 * gr + 5.) return true;
}
return false;
}
bool shakeMask(vec2 px) {
float ro = uGeo.x;
if (abs(pathQ(px).x - ro) < 22.) return true;
return abs(pathQ(px - uMis2.zw).x - ro) < 40.;
}
void main() {
vec2 base = vec2(gl_FragCoord.x, R.y * P - gl_FragCoord.y) / P;
gMode = uCap.z;
bool bl = uMisc.y > .5;
int nj = bl ? KB : 1;
if (uStrip == 1) {
bool any = false;
for (int t = 0; t < KB; t++) {
if (t >= nj) break;
gC = bl ? mix(uC0, uC1, (float(t) + .5) / float(KB)) : uC1;
if (nearCap(base)) any = true;
}
if (!any) discard;
}
if (uStrip == 3 && !flapMask(base)) discard;
if (uStrip == 4 && !needleMask(base)) discard;
if (uStrip == 5 && !shakeMask(base)) discard;
vec3 still = uStrip == 1 ? texelFetch(uStill, ivec2(gl_FragCoord.xy), 0).rgb : vec3(0.);
vec3 acc = vec3(0.);
for (int k = 0; k < 4; k++) {
if (k >= uM.y) break;
vec2 j = vec2(0.);
if (uM.y == 4) j = k == 0 ? vec2(.375, .125) : k == 1 ? vec2(-.125, .375) : k == 2 ? vec2(-.375, -.125) : vec2(.125, -.375);
else if (uM.y == 2) j = k == 0 ? vec2(.25, .125) : vec2(-.25, -.125);
vec2 px = base + j / P;
vec3 c = vec3(0.);
for (int t = 0; t < KB; t++) {
if (t >= nj) break;
bool go = true;
gCap = true;
if (bl) gC = mix(uC0, uC1, (float(t) + .5) / float(KB));
else { gCap = uCap.w > .5; gC = uC1; }
if (uStrip == 1) go = nearCap(px);
c += go ? post(trace(px), base) : still;
}
acc += c / float(nj);
}
oc = vec4(acc / float(uM.y), 1.);
}`;
const VERT = '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }';
const BLIT = '#version 300 es\nprecision highp float; uniform sampler2D uStill; out vec4 oc; void main() { oc = texelFetch(uStill, ivec2(gl_FragCoord.xy), 0); }';
const NP = 10, NW = 3;

export function mount(root, options = {}) {
  let o = { title: 'The letter', action: 'Send it off', line: 'It comes on the first of the month', state: 'Waiting', before: 'Once a month, four pages', tarnish: 30, ...options };
  const q = (k) => root.querySelector('.mt-tube-post__' + k);
  const canvas0 = root.querySelector('canvas'), form = q('form'), input = q('mail'), ask = q('ask'), go = q('go'), say = q('say'), head = q('title');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController();
  const on = (el, k, f) => el.addEventListener(k, f, { signal: stop.signal });
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  let W = 0, H = 0, P = 1, G = null, gl = null, cv = null, prog = null, blitP = null, fbo = null, stillTex = null, texs = [], ready = false, gone = false, near = true, beat = 0, last = 0;
  let stillBand = 99, stillToken = 0, stillOk = false, prevGen = [], prevCap = [], lastKey = '', revDone = 0, wait = 0, audio = null, fontsOk = false, sized = false;
  const UL = {}, BL = {};
  const S = { phase: 'rest', t: 0, sc: 0, v: 0, mode: 0, cx: 0, cy: 0, th: 0, w: 0, vx: 0, vy: 0, flap: 0, flapV: 0, nd: 0, ndV: 0, ndT: 0, rev: 0, revT: 0, shk: [], pend: 0, settle: 0, fell: false, lastSc: 0 };

  /* ---------------------------------------------------------------- colours */
  const rgb = (css, fb) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = css || fb; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const lin = (c) => c.map((v) => Math.pow(v / 255, 2.2));
  const lum = (c) => (.2126 * c[0] + .7152 * c[1] + .0722 * c[2]) / 255;
  const css = (n, d) => rgb(getComputedStyle(root).getPropertyValue(n).trim(), d);
  let C = {};
  const colours = () => {
    const wall = css('--wall', '#7a1d17'), felt = css('--felt', '#3f5b2c'), enam = css('--enamel', '#f1efe8');
    const dark = lum(enam) > .5, ink = dark ? [13, 12, 11] : [244, 240, 230];
    const paper = enam.map((v, i) => Math.round(v * .78 + [214, 192, 140][i] * .22));
    C = { wall, felt, enam, ink, paper, inkCss: 'rgb(' + ink.join(',') + ')', paperInk: lum(paper) > .5 ? 'rgb(13,12,11)' : 'rgb(244,240,230)', wallLight: lum(wall) > .5 };
    root.style.setProperty('--ink', C.paperInk);
    root.style.setProperty('--ring', C.wallLight ? '#17110d' : '#ffd479');
    root.style.setProperty('--ring2', C.wallLight ? '#ffd479' : '#17110d');
  };

  /* ---------------------------------------------------------------- the route of the pipe */
  function route(V, rb) {
    const out = []; let s = 0, cur = V[0];
    const dir = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [dx / l, dy / l]; };
    for (let i = 1; i < V.length; i++) {
      const last = i === V.length - 1, d1 = dir(V[i - 1], V[i]), d2 = last ? null : dir(V[i], V[i + 1]);
      const e = last ? V[i] : [V[i][0] - d1[0] * rb, V[i][1] - d1[1] * rb], len = Math.hypot(e[0] - cur[0], e[1] - cur[1]);
      if (len > .5 || i === 1 || last) { out.push({ t: i === 1 ? 1 : last ? 2 : 0, a: [cur[0], cur[1], e[0], e[1]], s0: s, len }); s += len; }
      if (!last) { const cr = d1[0] * d2[1] - d1[1] * d2[0], sw = Math.sign(cr) * Math.PI / 2, Sx = e[0], Sy = e[1], Cx = Sx + d2[0] * rb, Cy = Sy + d2[1] * rb; out.push({ t: 3, a: [Cx, Cy, rb, Math.atan2(Sy - Cy, Sx - Cx)], s0: s, len: rb * Math.PI / 2, sw, mid: [Cx + (Sx - Cx) * .7071 + (V[i][0] + d2[0] * rb - Cx) * .7071, Cy + (Sy - Cy) * .7071 + (V[i][1] + d2[1] * rb - Cy) * .7071], c: [Cx, Cy] }); s += rb * Math.PI / 2; cur = [V[i][0] + d2[0] * rb, V[i][1] + d2[1] * rb]; }
    }
    return { prims: out, Le: s };
  }
  /** Where the centre line is at the distance s along the pipe: x, y and the direction. */
  function at(s) {
    const pr = G.prims; let p = pr[0];
    if (s >= 0) for (const k of pr) if (s >= k.s0) p = k;
    if (p.t < 3) { const dx = p.a[2] - p.a[0], dy = p.a[3] - p.a[1], l = Math.hypot(dx, dy) || 1, t = s - p.s0; return { x: p.a[0] + dx / l * t, y: p.a[1] + dy / l * t, dx: dx / l, dy: dy / l }; }
    const sg = Math.sign(p.sw), an = p.a[3] + sg * (s - p.s0) / p.a[2], c = Math.cos(an), sn = Math.sin(an);
    return { x: p.a[0] + p.a[2] * c, y: p.a[1] + p.a[2] * sn, dx: -sg * sn, dy: sg * c };
  }

  /* ---------------------------------------------------------------- layout */
  function build() {
    const land = W / H >= 1.3, u = land ? Math.min(H, W * .5625) : Math.min(W, H * .55);
    const ro = (land ? .056 : .07) * u, ri = .78 * ro, zc = 1.35 * ro, rc = .7 * ro, rb = 2 * ro, L = (land ? 8 : 8.6) * ro;
    const g = { land, u, ro, ri, zc, rc, rb, L };
    let V, yEnd, gauge, plates, trunkA, trunkB;
    if (land) {
      const x0 = Math.max(.27 * W, .03 * W + L + .4 * ro + 6), yb = .70 * H, yt = .235 * H;
      const hwb = .62 * L, cbMax = W - hwb - .03 * W, x1 = x0 + rb + 7.2 * ro, xe = Math.max(x1 + rb + 6.4 * ro, cbMax - (.36 * L + 2 * ro));
      V = [[x0, yb], [x1, yb], [x1, yt], [xe, yt]]; yEnd = yt;
      plates = [[.215 * W, .215 * H, .205 * W, .115 * H], [.16 * W, .48 * H, .12 * W, Math.max(.055 * H, 22)], [.30 * W, .905 * H, .26 * W, .062 * H]];
      trunkA = [-.012 * H, .07 * u, zc, .41 * W]; trunkB = [-.02 * W, .07 * u, zc, .33 * H];
    } else {
      const x0 = Math.max(.3 * W, .03 * W + L + .4 * ro + 6), x1 = Math.max(W - 1.5 * ro - .01 * W, x0 + rb + 1.2 * ro), yb = .26 * H, yp = .55 * H, x3 = .13 * W, yq = yp + 2 * rb;
      const xe = Math.max(.5 * W, x3 + rb + 3.2 * ro);
      V = [[x0, yb], [x1, yb], [x1, yp], [x3, yp], [x3, yq], [xe, yq]]; yEnd = yq;
      plates = [[.5 * W, .095 * H, .47 * W, .07 * H], [.30 * W, .365 * H, .24 * W, Math.max(.034 * H, 22)], [.5 * W, .94 * H, .47 * W, .045 * H]];
      trunkA = [-.004 * H, .085 * u, zc, .6 * W]; trunkB = [0, 0, zc, 1];
    }
    const { prims, Le } = route(V, rb);
    g.V = V; g.prims = prims; g.Le = Le; G = g; g.yEnd = yEnd; g.xe = V[V.length - 1][0]; g.plates = plates; g.tA = trunkA; g.tB = trunkB;
    /* glass windows, clamps and the gauge are put where the straight pieces have room */
    const lines = prims.filter((p) => p.t < 3), wins = [], clamps = []; let gg = null;
    lines.forEach((pr, k) => {
      const first = k === 0, lastL = k === lines.length - 1, a = pr.s0 + (first ? 1.15 * ro : .4 * ro), b = pr.s0 + pr.len - (lastL ? .75 * ro : .4 * ro);
      const vert = Math.abs(pr.a[0] - pr.a[2]) < 1e-3, len = b - a;
      const ptAt = (s) => at(s);
      if (!gg && vert && len > 3 * ro) { const s = a + len * .5, p = ptAt(s), sd = land ? 1 : -1, gr = (land ? 1.05 : .95) * ro; gg = { cx: p.x + sd * (ro + gr + .8 * gr), cy: p.y, r: gr, ax: p.x, ay: p.y }; clamps.push(a + len * .12, b - len * .12); return; }
      let lo = a, hi = b;
      { const m = ptAt((a + b) / 2); if (m.x < .05 * W || m.x > .95 * W) { if (hi - lo > 2.2 * ro) clamps.push(lo + (hi - lo) * .5); return; } }
      const room = hi - lo - 1.6 * ro;
      if (room >= 2 * ro && wins.length < NW) { const wl = Math.min(room, 6 * ro), mid = (lo + hi) / 2; wins.push([mid - wl / 2, mid + wl / 2]); if (mid - wl / 2 - ro - lo > .8 * ro) clamps.push((lo + mid - wl / 2 - ro) / 2); if (hi - (mid + wl / 2 + ro) > .8 * ro) clamps.push((hi + mid + wl / 2 + ro) / 2); }
      else if (hi - lo > 2.2 * ro) { clamps.push(lo + (hi - lo) * .5); }
    });
    g.wins = wins; g.clamps = clamps.slice(0, 8); g.gauge = gg;
    /* the basket and the fall into it */
    const hw = (land ? .62 : .56) * L;
    let rimY = land ? Math.min(.70 * H, yEnd + ro + 2.6 * rb) : yEnd + ro + 10;
    const bx = Math.min(g.xe + .1 * L, W - hw - .03 * W);
    if (gg && bx - hw < gg.cx + gg.r + 16 && bx + hw > gg.cx - gg.r) rimY = Math.max(rimY, gg.cy + gg.r * 1.55);
    const floorY = land ? .91 * H : Math.min(.89 * H, rimY + Math.min(.13 * H, 8 * rc));
    g.bk = [bx, (rimY + floorY) / 2, hw, (floorY - rimY) / 2];
    g.floor = floorY - 2; g.wallL = bx - hw + 3; g.wallR = bx + hw - 3;
    g.bd = .09 * u;
    const lamp = [.18 * W, -.55 * u, 1.2 * u];
    g.lamp = lamp;
    g.win = land ? [.34 * W, -1.4 * u, .5 * W, 1.6 * u] : [.58 * W, -1.4 * u, .9 * W, 1.6 * u]; g.winZ = 1.25 * u;
    g.top = Math.max(zc + hw + 30, zc + 3 * ro + 20);
    const mouth = g.V[0];
    g.flapPiv = [mouth[0] - .06 * ro, mouth[1] - 1.3 * ro];
    g.sRest = -(L / 2 + .32 * ro);
    g.ndRest = .1; g.ndA = (v) => (135 + 270 * v) * Math.PI / 180;
    g.bends = prims.filter((p) => p.t === 3);
    return g;
  }

  /* ---------------------------------------------------------------- the words on the plates */
  const FAMILY = '"Bodoni Moda", serif';
  function fit(c, text, w, h, lines, weight) {
    const words = String(text).split(/\s+/).filter(Boolean);
    for (let size = Math.min(h, 400); size >= 9; size -= size > 60 ? 4 : size > 24 ? 2 : 1) {
      c.font = weight + ' ' + size + 'px ' + FAMILY;
      const out = []; let cur = '', ok = true;
      for (const wd of words) { const tst = cur ? cur + ' ' + wd : wd; if (c.measureText(tst).width <= w) cur = tst; else { if (!cur) { ok = false; break; } out.push(cur); cur = wd; } }
      if (!ok) continue; out.push(cur);
      if (out.length <= lines && out.every((l) => c.measureText(l).width <= w) && out.length * size * 1.02 <= h) return { size, out };
    }
    return { size: 9, out: [words.join(' ')] };
  }
  function plateText(i, text, weight, lines, align) {
    const pl = G.plates[i], c = texC[i], cx = c.canvas.getContext ? c : c;
    const cw = Math.max(2, Math.round(pl[2] * 2 * P)), ch = Math.max(2, Math.round(pl[3] * 2 * P));
    c.canvas.width = cw; c.canvas.height = ch; c.fillStyle = '#000'; c.fillRect(0, 0, cw, ch);
    if (i === 2) { put('#0f0', o.before); put('#f00', text); return; }
    return put('#fff', text);
    function put(tone, text) {
    if (!text) return;
    const x0 = pl[0] - pl[2], y0 = pl[1] - pl[3];
    const vx0 = Math.max(0, x0), vx1 = Math.min(W, x0 + 2 * pl[2]), vy0 = Math.max(0, y0), vy1 = Math.min(H, y0 + 2 * pl[3]);
    const pv = Math.min(vx1 - vx0, (vy1 - vy0) * 3) * .06, pad = Math.max(pv, 29), bw = vx1 - vx0 - 2 * pad, bh = vy1 - vy0 - 2 * pv;
    c.setTransform(P, 0, 0, P, 0, 0); c.fillStyle = tone; c.globalCompositeOperation = 'lighter'; c.textBaseline = 'alphabetic';
    const f = fit(c, text, bw, bh, lines, weight); c.font = weight + ' ' + f.size + 'px ' + FAMILY;
    const lh = f.size * 1.02, cap = c.measureText('H').actualBoundingBoxAscent || f.size * .7, total = cap + (f.out.length - 1) * lh;
    let y = vy0 + (vy1 - vy0 - total) / 2 - y0 + cap;
    for (const ln of f.out) { const w = c.measureText(ln).width, x = align === 'c' ? vx0 + (vx1 - vx0 - w) / 2 - x0 : vx0 + pad - x0; c.fillText(ln, x, y); y += lh; }
    return f; }
  }
  const texC = [0, 1, 2, 3, 4].map(() => { const k = document.createElement('canvas'); k.width = k.height = 2; return k.getContext('2d'); });
  const words = () => {
    plateText(0, o.title, 800, land2() ? 1 : 2, 'l');
    plateText(1, o.action, 700, 1, 'c');
    plateText(2, S.msg || '', 600, 3, 'l');
    dial();
    labelTex(false);
  };
  const land2 = () => G.land;
  /** The face of the gauge: ticks and numbers on white enamel. */
  function dial() {
    const c = texC[3], r = G.gauge ? G.gauge.r : 10, n = Math.max(4, Math.round(r * 2 * P));
    c.canvas.width = c.canvas.height = n; c.fillStyle = '#000'; c.fillRect(0, 0, n, n); if (!G.gauge) return;
    c.setTransform(n / (2 * r), 0, 0, n / (2 * r), 0, 0); c.translate(r, r); c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineCap = 'butt';
    for (let i = 0; i <= 50; i++) { const a = G.ndA(i / 50), big = i % 5 === 0, r1 = r * .8, r0 = r * (big ? .66 : .73); c.lineWidth = big ? r * .03 : r * .014; c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); c.stroke(); }
    c.font = '700 ' + (r * .17) + 'px ' + FAMILY; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 0; i <= 10; i += 2) { const a = G.ndA(i / 10); c.fillText(String(i), Math.cos(a) * r * .5, Math.sin(a) * r * .5); }
    c.lineWidth = r * .02; c.beginPath(); c.arc(0, 0, r * .84, G.ndA(.8), G.ndA(1)); c.stroke();
  }
  /** The paper label on the capsule, for the time it is on its way: the address in the same place the field had it. */
  function labelTex(flying, sample) {
    const c = texC[4], rc = G.rc, Lw = .72 * G.L, sc = 2;
    c.canvas.width = Math.round(Lw * sc); c.canvas.height = Math.round(2 * rc * sc); c.fillStyle = '#000'; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
    c.setTransform(sc, 0, 0, sc, 0, 0); c.fillStyle = '#fff';
    const ly = rc + (lay.mailH * .5);
    c.fillRect(lay.pad, rc + lay.mailH * .5 + 2, Lw - 2 * lay.pad, 1.2);
    if (flying) {
      c.font = '500 ' + lay.fs + 'px ' + FAMILY; c.textBaseline = 'middle'; c.fillText(input.value || sample || '', lay.pad + 1, ly - lay.mailH * .5 + lay.mailH / 2, Lw - 2 * lay.pad);
      if (lay.askShown) { c.font = 'italic 600 ' + lay.afs + 'px ' + FAMILY; c.fillText(ask.textContent, lay.pad + 1, lay.askY); }
    }
  }
  let lay = { pad: 10, mailH: 24, fs: 17, afs: 11, askY: 12, askShown: false };

  /* ---------------------------------------------------------------- the form sits on the paper label */
  function place() {
    const { rc, L, ro } = G, m = G.V[0], cx = m[0] + G.sRest, cy = m[1], Lw = .72 * L;
    const askShown = rc * 2 >= 54, fs = Math.max(16, Math.min(rc * .62, 26)), afs = Math.max(10, Math.min(rc * .3, 15));
    const pad = Math.max(8, Lw * .05), mailH = Math.round(fs * 1.5), top = cy - rc * .78;
    const mailY = askShown ? cy - rc * .78 + afs * 2.05 + 2 : cy - mailH / 2;
    lay = { pad, mailH, fs, afs, askShown, askY: (askShown ? (top - (cy - rc)) + afs * .95 : 0) + (rc - rc), cx, cy, Lw };
    lay.askY = top - (cy - rc) + afs * 1.05;
    lay.mailTop = mailY - (cy - rc);
    Object.assign(input.style, { left: cx - Lw / 2 + pad + 'px', top: mailY + 'px', width: Lw - 2 * pad + 'px', height: mailH + 'px', fontSize: fs + 'px', lineHeight: mailH + 'px' });
    Object.assign(ask.style, { left: cx - Lw / 2 + pad + 'px', top: top + 'px', fontSize: afs + 'px', lineHeight: afs * 1.3 + 'px', width: Lw - 2 * pad + 'px' });
    lay.mailH = mailH;
    /* the label image: the field's rule lies under its text */
    const pl = G.plates[1];
    Object.assign(go.style, { left: pl[0] - pl[2] + 'px', top: pl[1] - pl[3] + 'px', width: pl[2] * 2 + 'px', height: pl[3] * 2 + 'px' });
    root.style.setProperty('--fs', fs + 'px'); root.toggleAttribute('data-cap', askShown); input.placeholder = askShown ? '' : ask.textContent;
  }

  /* ---------------------------------------------------------------- GL */
  function compile() {
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return h; };
    const link = (fs) => { const p = gl.createProgram(), a = mk(gl.VERTEX_SHADER, VERT), b = mk(gl.FRAGMENT_SHADER, fs); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); p.shaders = [a, b]; return p; };
    prog = link(FRAG); blitP = link(BLIT);
  }
  function check() {
    for (const p of [prog, blitP]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { return false; }
    return true;
  }
  const loc = (p, cache, n) => (n in cache ? cache[n] : (cache[n] = gl.getUniformLocation(p, n)));
  const u1 = (n, v) => gl.uniform1f(loc(prog, UL, n), v), u2 = (n, a, b) => gl.uniform2f(loc(prog, UL, n), a, b), u3 = (n, a, b, c) => gl.uniform3f(loc(prog, UL, n), a, b, c), u4 = (n, a, b, c, d) => gl.uniform4f(loc(prog, UL, n), a, b, c, d), u4v = (n, v) => gl.uniform4fv(loc(prog, UL, n), v);
  function textures() {
    dummy = gl.createTexture(); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, dummy); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    texs = [0, 1, 2, 3, 4].map((i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; });
  }
  let dummy = null;
  const upload = (i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texs[i]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, texC[i].canvas); };
  function target() {
    const w = Math.round(W * P), h = Math.round(H * P);
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    if (stillTex) gl.deleteTexture(stillTex); if (fbo) gl.deleteFramebuffer(fbo);
    stillTex = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, stillTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, stillTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  /** Everything the picture depends on that does not move. */
  function statics() {
    gl.useProgram(prog);
    const A = new Float32Array(NP * 4), B = new Float32Array(NP * 4); B.fill(-1);
    G.prims.forEach((p, i) => { if (i >= NP) return; A.set(p.a, i * 4); B.set([p.t, p.s0, p.t === 3 ? p.sw : p.len, 0], i * 4); });
    u4v('uA', A); u4v('uB', B);
    const Wn = new Float32Array(12); for (let i = 0; i < 3; i++) if (G.wins[i]) Wn.set([G.wins[i][0], G.wins[i][1], 0, 0], i * 4); u4v('uWin', Wn);
    const K = new Float32Array(8).fill(-1e5); G.clamps.forEach((s, i) => { K[i] = s; }); gl.uniform1fv(loc(prog, UL, 'uCl'), K);
    u2('R', W, H); u1('P', P);
    gl.uniform4i(loc(prog, UL, 'uN'), Math.min(G.prims.length, NP), G.wins.length, G.clamps.length, 6); G.ss = P > 1.2 ? 2 : 4;
    u4('uGeo', G.ro, G.ri, G.zc, G.Le); u4('uCap', G.rc, G.L, 0, 0);
    const ga = G.gauge; u4('uGa', ga ? ga.cx : 0, ga ? ga.cy : 0, ga ? ga.r : 0, G.ndA(G.ndRest)); u2('uGb', ga ? ga.ax : 0, ga ? ga.ay : 0);
    u4('uBk', ...G.bk); u4('uTr', ...G.tA); u4('uTs', ...G.tB);
    const Pl = new Float32Array(12); G.plates.forEach((p, i) => Pl.set(p, i * 4)); u4v('uPl', Pl);
    u4('uWinR', ...G.win); u4('uLp', ...G.lamp, G.bd);
    const L3 = (c) => lin(c); u3('uWall', ...L3(C.wall)); u3('uFelt', ...L3(C.felt)); u3('uEnam', ...L3(C.enam)); u3('uInk', ...L3(C.ink)); u3('uPaper', ...L3(C.paper));
    for (let i = 0; i < 5; i++) gl.uniform1i(loc(prog, UL, 'uT' + i), i);
    const ls = G.lamp, mp = at(G.sRest), sh = (pz) => [mp.x + (mp.x - ls[0]) * pz / (ls[2] - pz) - mp.x, mp.y + (mp.y - ls[1]) * pz / (ls[2] - pz) - mp.y];
    G.shOff = sh(G.zc);
  }
  /** Things that change while it moves. */
  function dynamics(stillPass, capPass) {
    const sc = stillPass ? { ...S, mode: 2 } : S, m = G.V[0];
    const cap = !stillPass && S.mode !== 2 ? 1 : 0, blur = capPass && S.blur ? 1 : 0;
    u4('uCap', G.rc, G.L, S.mode === 1 ? 1 : 0, cap);
    const c1 = [S.sc, S.cx, S.cy, S.th], c0 = blur ? [S.sc0, S.cx0, S.cy0, S.th0] : c1;
    u4('uC1', ...c1); u4('uC0', ...c0);
    u4('uFl', stillPass ? 0 : S.flap, G.flapPiv[0], G.flapPiv[1], 0);
    const ga = G.gauge; if (ga) u4('uGa', ga.cx, ga.cy, ga.r, G.ndA(stillPass ? G.ndRest : S.nd));
    const sk = stillPass ? null : S.shk.find((k) => k.t < .4);
    if (sk) { const a = sk.a * Math.exp(-sk.t * 15) * Math.cos(sk.t * 2 * Math.PI * 26); u4('uShk', sk.dx * a, sk.dy * a, sk.c[0], sk.c[1]); u4('uMisc', sk.R, blur, G.top, G.winZ); }
    else { u4('uShk', 0, 0, 0, 0); u4('uMisc', 0, blur, G.top, G.winZ); }
    u4('uMis2', o.tarnish / 100, stillPass ? 0 : S.rev, G.shOff[0], G.shOff[1]);
    void sc; void m;
  }
  function bind() { for (let i = 0; i < 5; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texs[i]); } gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, stillTex); }
  const scissor = (r) => { gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.floor(r[0] * P), Math.floor((H - r[1] - r[3]) * P), Math.ceil(r[2] * P), Math.ceil(r[3] * P)); };
  const clip = (r) => { const x0 = Math.max(0, Math.floor(r[0])), y0 = Math.max(0, Math.floor(r[1])), x1 = Math.min(W, Math.ceil(r[0] + r[2])), y1 = Math.min(H, Math.ceil(r[1] + r[3])); return x1 > x0 && y1 > y0 ? [x0, y0, x1 - x0, y1 - y0] : null; };
  function blit(r) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(blitP); gl.uniform1i(loc(blitP, BL, 'uStill'), 5);
    if (r) scissor(r); else gl.disable(gl.SCISSOR_TEST); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.useProgram(prog);
  }
  /** kind: 0 the still picture, 1 a small piece of it that moves, 2 the capsule (only where it is, the rest is taken from the still) */
  function scene(r, kind, hq) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, kind === 0 ? fbo : null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(prog);
    const ss = kind === 0 ? G.ss : hq ? G.ss : kind === 2 && S.blur ? 1 : Math.min(2, G.ss);
    gl.uniform4i(loc(prog, UL, 'uM'), kind === 0 ? 64 : kind === 2 ? 32 : 48, ss, kind === 0 ? 4 : kind === 2 ? 2 : 3, kind === 0 ? 26 : kind === 2 ? 10 : 18);
    gl.uniform4i(loc(prog, UL, 'uN'), Math.min(G.prims.length, NP), G.wins.length, G.clamps.length, kind === 0 ? 6 : 5);
    gl.uniform1i(loc(prog, UL, 'uStill'), kind === 0 ? 6 : 5); gl.uniform1i(loc(prog, UL, 'uStrip'), kind === 2 ? 1 : kind >= 3 ? kind : 0);
    dynamics(kind === 0, kind === 2); scissor(r); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* the still picture is worked out once, in bands, a few at a time */
  function startStill() {
    if (!ready || !W) return;
    stillToken++; stillBand = 0; stillOk = false; wake();
  }
  function stillStep() {
    const bands = 6, h = Math.ceil(H / bands);
    const r = clip([0, stillBand * h, W, h]); if (r) scene(r, 0);
    stillBand++;
    if (stillBand >= bands) { stillBand = 99; stillOk = true; gl.bindFramebuffer(gl.FRAMEBUFFER, null); syncState(); redo(); }
  }

  /* ---------------------------------------------------------------- what has to be drawn again */
  /** The places the capsule can be seen, as distances along the pipe: the bell and cradle, the glass, and the way out. */
  function spans() {
    const { ro, L } = G, out = [[-L - 1.2 * ro, 1.5 * ro]];
    for (const w of G.wins) out.push([w[0] - .6 * ro, w[1] + .6 * ro]);
    out.push([G.Le - 1.5 * ro, G.Le + 2 * L]);
    return out;
  }
  function capBoxes() {
    if (S.mode === 2) return [];
    const { ro, L } = G, m = 1.15 * ro, res = [];
    const grow = (b, x, y) => { b[0] = Math.min(b[0], x - m); b[1] = Math.min(b[1], y - m); b[2] = Math.max(b[2], x + m); b[3] = Math.max(b[3], y + m); };
    const fin = (b) => { const sh = G.shOff; res.push([Math.min(b[0], b[0] + sh[0]), Math.min(b[1], b[1] + sh[1]), Math.max(b[2], b[2] + sh[0]) - Math.min(b[0], b[0] + sh[0]), Math.max(b[3], b[3] + sh[1]) - Math.min(b[1], b[1] + sh[1])]); };
    if (S.mode === 0) {
      for (const [a, b] of spans()) {
        const box = [1e9, 1e9, -1e9, -1e9]; let any = false;
        for (const sc of S.blur ? [S.sc, S.sc0] : [S.sc]) {
          const lo = Math.max(a, sc - L / 2), hi = Math.min(b, sc + L / 2); if (hi <= lo) continue; any = true;
          for (let i = 0; i <= 6; i++) { const q = at(lo + (hi - lo) * i / 6); grow(box, q.x, q.y); }
        }
        if (any) fin(box);
      }
    } else {
      const box = [1e9, 1e9, -1e9, -1e9];
      for (const [cx, cy, th] of S.blur ? [[S.cx, S.cy, S.th], [S.cx0, S.cy0, S.th0]] : [[S.cx, S.cy, S.th]]) for (let i = 0; i <= 6; i++) { const a = (i / 6 - .5) * L; grow(box, cx + Math.cos(th) * a, cy + Math.sin(th) * a); }
      fin(box);
    }
    return res;
  }
  function rects(force) {
    const gen = [], { ro } = G, sk = S.shk.find((k) => k.t < .4);
    const add = (r, kind) => { const c = clip(r); if (c) gen.push({ r: c, kind }); };
    if (G.gauge && (force || Math.abs(S.nd - S.ndT) > 1e-3 || Math.abs(S.ndV) > 1e-2 || S.ndDirty)) { const g = G.gauge; add([g.cx - g.r * 1.15, g.cy - g.r * 1.15, g.r * 2.3 + G.shOff[0], g.r * 2.3 + G.shOff[1]], force ? 1 : 4); }
    if (force || Math.abs(S.flap) > 1e-3 || Math.abs(S.flapV) > 1e-2) add([G.flapPiv[0] - 2.9 * ro, G.flapPiv[1] - 2.9 * ro, 3.5 * ro, 5.8 * ro], force ? 1 : 3);
    if (sk) add([sk.c[0] - sk.R, sk.c[1] - sk.R, sk.R * 2 + G.shOff[0], sk.R * 2 + G.shOff[1]], 5);
    return gen;
  }
  /** The engraved line comes out from the left, so only the strip that is new is worked out. */
  function reveal(force) {
    const p = G.plates[2], x0 = p[0] - p[2], w = p[2] * 2, y = p[1] - p[3] - 6, h = p[3] * 2 + 12;
    if (S.rev < revDone) { const r = clip([x0 - 4, y, w + 8, h]); if (r) blit(r); revDone = S.rev; }
    if (S.rev > revDone || (force && S.rev > 0)) {
      const a = force ? 0 : Math.max(0, revDone * 1.06 - .04), b = Math.min(1, S.rev * 1.06 + .04), r = clip([x0 + a * w - 2, y, (b - a) * w + 4, h]);
      if (r) scene(r, 1, true); revDone = S.rev;
    }
  }
  const capKey = () => [S.mode, S.sc.toFixed(1), S.cx.toFixed(1), S.cy.toFixed(1), S.th.toFixed(3), S.blur ? 1 : 0].join();
  const hit = (A, B) => A.some((a) => B.some((b) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]));
  function paint(force) {
    if (!stillOk) return;
    const gen = rects(force), capNow = capBoxes().map(clip).filter(Boolean), key = capKey(), genR = gen.map((g) => g.r);
    const redraw = force || key !== lastKey || hit(genR.concat(prevGen), capNow.concat(prevCap));
    if (redraw) for (const r of prevCap) blit(r);
    for (const r of prevGen) blit(r);
    for (const g of gen) scene(g.r, g.kind, force);
    if (redraw) { for (const r of capNow) scene(r, 2, force); prevCap = capNow; lastKey = key; }
    prevGen = genR; S.ndDirty = false;
    reveal(force);
  }

  /* ---------------------------------------------------------------- the movement */
  const cruise = () => 1.05 * G.u, at2 = (s) => at(s);
  function thump(k) {
    if (reduce.matches) return;
    const b = G.bends[k]; if (!b) return;
    const dx = b.mid[0] - b.c[0], dy = b.mid[1] - b.c[1], l = Math.hypot(dx, dy) || 1;
    S.shk.push({ t: 0, a: .075 * G.ro * Math.min(1, S.v / cruise()) + 1.2, dx: dx / l, dy: dy / l, c: b.mid, R: 1.7 * G.ro + G.rb * .4, k });
    bump(.9);
  }
  function bump(v) {
    try {
      if (!audio) audio = new (window.AudioContext || window.webkitAudioContext)();
      const a = audio, t = a.currentTime, os = a.createOscillator(), g = a.createGain();
      os.type = 'sine'; os.frequency.setValueAtTime(95, t); os.frequency.exponentialRampToValueAtTime(42, t + .12);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16 * v, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + .16);
      os.connect(g).connect(a.destination); os.start(t); os.stop(t + .18);
    } catch (e) { /* no sound is fine */ }
  }
  function restPose() {
    S.mode = 0; S.sc = G.sRest; S.v = 0; S.sc0 = S.sc; S.blur = false; S.flap = S.flapV = 0; S.nd = G.ndRest; S.ndV = 0; S.ndT = G.ndRest; S.shk = []; S.phase = 'rest';
  }
  function landed() { return { cx: Math.max(G.wallL + G.L / 2 * .98, Math.min(G.wallR - G.L / 2 * .98, G.bk[0] + G.L * .04)), th: .05 }; }
  function endPose() {
    labelTex(true, 'name@example.org'); upload(4);
    const l = landed(); S.mode = 1; S.cx = l.cx; S.cy = G.floor - G.rc - 1; S.th = l.th; S.blur = false; S.phase = 'done'; S.flap = S.flapV = 0; S.nd = G.ndRest; S.ndT = G.ndRest; S.shk = [];
  }
  /** The preview control: show the letter as already sent, or waiting again. */
  function toSent() {
    S.msg = o.line; say.textContent = o.line; say.setAttribute('role', 'status'); plateText(2, o.line, 600, 3, 'l'); upload(2);
    viaCtl = true; endPose(); S.rev = S.revT = 1; input.readOnly = true; input.style.opacity = '0'; ask.style.opacity = '0'; go.setAttribute('aria-disabled', 'true');
  }
  function toWaiting() {
    input.value = ''; input.setAttribute('aria-invalid', 'false'); S.msg = ''; say.textContent = ''; plateText(2, '', 600, 3, 'l'); upload(2);
    viaCtl = false; restPose(); S.rev = S.revT = 0; input.readOnly = false; input.style.opacity = ''; ask.style.opacity = ''; go.removeAttribute('aria-disabled'); labelTex(false); upload(4);
  }
  let viaCtl = false;
  function syncState() { if (o.state === 'Sent' && S.phase === 'rest') toSent(); else if (o.state !== 'Sent' && S.phase === 'done' && viaCtl) toWaiting(); }
  const redo = () => { blit(null); prevGen = []; prevCap = []; lastKey = ''; revDone = 0; paint(true); };
  function step(dt) {
    S.t += dt;
    /* spring things */
    const sp = (x, v, tg, k, c) => { v += (k * (tg - x) - c * v) * dt; return [x + v * dt, v]; };
    [S.nd, S.ndV] = sp(S.nd, S.ndV, S.ndT, 170, 11);
    if (S.phase === 'rest' && Math.abs(S.nd - G.ndRest) < 1e-3 && Math.abs(S.ndV) < 1e-2) { S.nd = G.ndRest; S.ndV = 0; }
    const want = S.flapWant ? 1.85 : 0; [S.flap, S.flapV] = sp(S.flap, S.flapV, want, 240, 13);
    if (S.flap < 0) { S.flap = 0; S.flapV = Math.abs(S.flapV) * .3; }
    if (!S.flapWant && Math.abs(S.flap) < .004 && Math.abs(S.flapV) < .05) { S.flap = 0; S.flapV = 0; }
    for (const k of S.shk) k.t += dt; S.shk = S.shk.filter((k) => k.t < .45);
    S.rev += Math.sign(S.revT - S.rev) * Math.min(Math.abs(S.revT - S.rev), dt * 1.9);
    S.sc0 = S.sc; S.cx0 = S.cx; S.cy0 = S.cy; S.th0 = S.th;
    const { L, ro, Le } = G;
    if (S.phase === 'in' || S.phase === 'run') {
      if (S.pend > 0) { S.pend -= dt; if (S.pend <= 0 && S.ndKick) S.ndT = S.ndKick; }
      else {
        const open = S.sc + L / 2;
        if (S.phase === 'in' && S.pend <= 0 && S.ndKick && S.ndT !== S.ndKick) S.ndT = S.ndKick;
        /* target speed: quick, slower in the bends, gentle at the end */
        let vt = cruise();
        for (const b of G.bends) { const d = Math.abs(S.sc - (b.s0 + b.len / 2)); if (d < b.len / 2 + .5 * ro) vt *= 1 - .22 * (1 - d / (b.len / 2 + .5 * ro)); }
        const zone = Math.max(3 * ro, .22 * Le), f = Math.max(0, Math.min(1, (Le - S.sc) / zone));
        if (S.mode === 0 && S.fail) vt = Math.min(vt, cruise() * .9); else vt = .26 * cruise() + (vt - .26 * cruise()) * Math.pow(f, .7);
        const acc = S.sc < G.sRest * 0 ? 9 * G.u : 6 * G.u;
        S.v += Math.max(-acc * 1.6 * dt, Math.min(acc * dt, vt - S.v));
        S.phase = S.sc > 0 ? 'run' : 'in';
        const prev = S.sc; S.sc += S.v * dt;
        G.bends.forEach((b, k) => { const m = b.s0 + b.len / 2; if (prev < m && S.sc >= m) thump(k); });
        S.flapWant = !(S.sc - L / 2 > .5 * ro);
        if (S.fail && S.sc >= L * .14) { S.phase = 'out'; S.v = -1.9 * G.u; S.fail = false; showMessage(S.failMsg); S.ndT = G.ndRest; }
        else if (S.sc >= Le) {
          const e = at(Le); S.mode = 1; S.cx = e.x + e.dx * (S.sc - Le); S.cy = e.y + e.dy * (S.sc - Le); S.th = Math.atan2(e.dy, e.dx); S.vx = e.dx * S.v; S.vy = e.dy * S.v; S.w = 1.1; S.phase = 'drop'; S.flapWant = false; S.settle = 0; S.ndT = G.ndRest + .1;
        }
      }
    } else if (S.phase === 'out') {
      S.flapWant = S.sc + L / 2 > -.15 * ro;
      const k = 300, c = 16, rest = G.sRest, stopS = -(L / 2 + .6 * ro);
      S.v += (k * (rest - S.sc) - c * S.v) * dt; S.sc += S.v * dt;
      if (S.sc < stopS) { S.sc = stopS; S.v = Math.abs(S.v) * .3; bump(.5); }
      if (Math.abs(S.sc - rest) < .4 && Math.abs(S.v) < 6) { S.sc = rest; S.v = 0; S.phase = 'rest'; S.flapWant = false; finishRest(); }
    } else if (S.phase === 'drop') {
      const g = 5 * G.u, fl = G.floor;
      S.vy += g * dt; S.cx += S.vx * dt; S.cy += S.vy * dt; S.th += S.w * dt;
      const low = () => S.cy + (G.L / 2) * Math.abs(Math.sin(S.th)) + G.rc * Math.abs(Math.cos(S.th));
      const lw = G.wallL + G.L / 2 * .97, hi = G.wallR - G.L / 2 * .97;
      if (S.cx > hi) { S.cx = hi; S.vx = -Math.abs(S.vx) * .25; }
      if (S.cx < lw) { S.cx = lw; S.vx = Math.abs(S.vx) * .25; }
      if (low() >= fl) {
        S.cy -= low() - fl; const hit = S.vy;
        if (hit > 120) bump(Math.min(1, hit / 1200));
        S.vy = -S.vy * .28; S.vx *= .7; S.w = -S.th * 14 + S.w * .2; S.settle += dt;
        if (Math.abs(S.vy) < 40) { S.vy = 0; S.settle += dt; }
      } else S.settle = 0;
      if (S.settle > 0) { S.w += (-S.th * 90 - S.w * 9) * dt; }
      if (S.settle > .28 && Math.abs(S.w) < .05) { const l = landed(); S.cx = Math.max(G.wallL + G.L / 2 * .97, Math.min(G.wallR - G.L / 2 * .97, S.cx)); S.phase = 'done'; S.v = 0; S.th = Math.abs(S.th) < .03 ? S.th : l.th * Math.sign(S.th || 1); S.revT = 1; S.blur = false; }
    } else if (S.phase === 'slide') {
      S.slideT += dt; const k = Math.min(1, S.slideT / .45), e = 1 - Math.pow(1 - k, 3);
      S.mode = 0; S.sc = G.sRest - (1 - e) * (G.V[0][0] + G.L); if (k >= 1) { S.sc = G.sRest; S.phase = 'rest'; finishRest(); }
    }
    const sp2 = Math.abs(S.mode === 0 ? S.sc - S.sc0 : Math.hypot(S.cx - S.cx0, S.cy - S.cy0)) / Math.max(dt, 1e-3);
    S.blur = sp2 > 260 && !reduce.matches;
    if (S.blur) { const k = .62; S.sc0 = S.sc - (S.sc - S.sc0) * k; S.cx0 = S.cx - (S.cx - S.cx0) * k; S.cy0 = S.cy - (S.cy - S.cy0) * k; S.th0 = S.th - (S.th - S.th0) * k; }
    else { S.sc0 = S.sc; S.cx0 = S.cx; S.cy0 = S.cy; S.th0 = S.th; }
  }
  const busy = () => S.phase !== 'rest' && S.phase !== 'done' || S.shk.length > 0 || Math.abs(S.flap) > 1e-3 || Math.abs(S.flapV) > 1e-2 || Math.abs(S.nd - S.ndT) > 1e-3 || Math.abs(S.ndV) > 1e-2 || S.rev !== S.revT;
  function finishRest() { input.readOnly = false; input.style.opacity = ''; labelTex(false); upload(4); go.removeAttribute('aria-disabled'); input.focus({ preventScroll: true }); S.mode = 0; S.sc = G.sRest; }
  function frame(ms) {
    beat = 0;
    const dt = Math.min(.033, Math.max(.001, (ms - last) / 1000 || .016)); last = ms;
    if (stillBand < 90) stillStep();
    if (stillOk) { if (S.active) step(dt); paint(false); if (S.active && !busy()) { S.active = false; paint(true); } }
    if ((stillBand < 90 || S.active) && near && !gone) beat = requestAnimationFrame(frame);
  }
  function wake() { if (!beat && near && !gone && ready) { last = performance.now(); beat = requestAnimationFrame(frame); } }

  /* ---------------------------------------------------------------- sending */
  const valid = (v) => /^[^\s@]+@[^\s@.][^\s@]*\.[^\s@.]{2,}$/.test(v);
  function showMessage(text, alert) {
    S.msg = text; say.textContent = text; say.setAttribute('role', alert === false ? 'status' : 'alert');
    plateText(2, text, 600, 3, 'l'); upload(2); S.revT = text ? 1 : 0; if (reduce.matches) S.rev = S.revT; wake(); S.active = true;
  }
  function submit(e) {
    e.preventDefault();
    if (S.phase !== 'rest' && S.phase !== 'done') return;
    if (S.phase === 'done') { rearm(); return; }
    const v = input.value.trim();
    let fault = '';
    if (!v) fault = 'Type your address on the label'; else if (!/@/.test(v)) fault = 'There is no @ in that address'; else if (!valid(v)) fault = 'That address is not finished';
    input.setAttribute('aria-invalid', fault ? 'true' : 'false');
    let okay = !fault;
    if (okay) { const ev = new CustomEvent('mt-letter', { bubbles: true, cancelable: true, detail: { email: v, reason: '' } }); if (!root.dispatchEvent(ev)) { okay = false; fault = String(ev.detail.reason || 'That address was not taken'); } }
    if (S.msg) { S.revT = 0; S.rev = 0; S.msg = ''; say.textContent = ''; plateText(2, '', 600, 3, 'l'); upload(2); }
    if (reduce.matches || !stillOk) { if (okay) { endPose(); showMessage(o.line, false); S.rev = 1; input.readOnly = true; input.style.opacity = '0'; } else { showMessage(fault, true); S.rev = 1; input.focus({ preventScroll: true }); } paint(true); return; }
    fly(okay, fault);
  }
  function fly(okay, fault) {
    labelTex(true); upload(4); input.readOnly = true; input.style.opacity = '0'; ask.style.opacity = '0'; go.setAttribute('aria-disabled', 'true');
    S.phase = 'in'; S.mode = 0; S.sc = G.sRest; S.v = 0; S.pend = .16; S.flapWant = true; S.fail = !okay; S.failMsg = fault; S.ndKick = okay ? .86 : .4; S.active = true; S.rev = 0; S.revT = 0;
    if (okay) { S.msg = o.line; say.textContent = o.line; say.setAttribute('role', 'status'); plateText(2, o.line, 600, 3, 'l'); upload(2); } else S.msg = '';
    wake();
  }
  function rearm() {
    input.value = ''; input.setAttribute('aria-invalid', 'false'); S.revT = 0; S.rev = 0; S.msg = ''; say.textContent = ''; plateText(2, '', 600, 3, 'l'); upload(2);
    S.phase = 'slide'; S.slideT = 0; S.mode = 0; S.sc = G.sRest - 2000; S.active = true; ask.style.opacity = ''; wake();
    if (reduce.matches) { restPose(); finishRest(); paint(true); }
  }

  /* ---------------------------------------------------------------- setting up */
  function fallback() { root.removeAttribute('data-gl'); head.textContent = o.title; go.textContent = o.action; go.removeAttribute('style'); }
  function resize() {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return;
    W = w; H = h; P = Math.min(devicePixelRatio || 1, 1.25);
    if (!gl) return;
    G = build(); place(); words(); for (let i = 0; i < 5; i++) upload(i);
    target(); statics(); bind(); startFresh();
  }
  function startFresh() {
    prevGen = []; prevCap = []; lastKey = ''; revDone = 0; stillOk = false;
    if (S.phase === 'rest') restPose(); else if (S.phase === 'done') endPose(); else restPose();
    labelTex(false); upload(4); startStill();
  }
  function setup() {
    cv = canvas0.cloneNode(); canvas0.replaceWith(cv);
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) { cv.replaceWith(canvas0); fallback(); return; }
    colours(); P = Math.min(devicePixelRatio || 1, 1.25); compile(); textures(); root.setAttribute('data-gl', ''); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
    head.textContent = o.title; go.textContent = ''; go.setAttribute('aria-label', o.action);
    const ext = gl.getExtension('KHR_parallel_shader_compile');
    const poll = () => { if (gone) return; if (ext && !gl.getProgramParameter(prog, ext.COMPLETION_STATUS_KHR)) { requestAnimationFrame(poll); return; } if (!check()) { root.removeAttribute('data-gl'); cv.replaceWith(canvas0); gl = null; fallback(); return; } ready = true; W = H = 0; resize(); };
    poll();
  }
  on(form, 'submit', submit);
  on(root, 'webglcontextlost', (e) => e.preventDefault());
  const size = new ResizeObserver(() => { if (gone) return; clearTimeout(size.t); size.t = setTimeout(() => { if (!gone) resize(); }, W ? 120 : 0); });
  const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { if (S.active || stillBand < 90) wake(); } else { cancelAnimationFrame(beat); beat = 0; } });
  const look = new MutationObserver(() => { if (gl && W) { const was = JSON.stringify([C.wall, C.felt, C.enam]); colours(); if (was !== JSON.stringify([C.wall, C.felt, C.enam])) rebuild(); } });
  function rebuild() { words(); for (let i = 0; i < 5; i++) upload(i); statics(); bind(); startFresh(); }
  head.textContent = o.title;
  document.fonts.load('800 60px "Bodoni Moda"', 'The').then(() => Promise.all([document.fonts.load('700 30px "Bodoni Moda"', 'a'), document.fonts.load('italic 600 30px "Bodoni Moda"', 'a'), document.fonts.load('500 30px "Bodoni Moda"', 'a')])).then(() => { if (gone) return; fontsOk = true; setup(); size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); });
  return {
    update(v) {
      const prev = o; o = { ...o, ...v };
      head.textContent = o.title;
      if (!gl || !W) return;
      go.setAttribute('aria-label', o.action);
      const tint = JSON.stringify([C.wall, C.felt, C.enam]); colours();
      const restyle = tint !== JSON.stringify([C.wall, C.felt, C.enam]) || ['title', 'action', 'before'].some((k) => k in v && v[k] !== prev[k]);
      if (S.phase === 'done' && S.msg) { S.msg = o.line; say.textContent = o.line; }
      if (restyle) { rebuild(); return; }
      if (!stillOk) return;
      if (S.msg && S.phase === 'done' && 'line' in v && v.line !== prev.line) { plateText(2, o.line, 600, 3, 'l'); upload(2); revDone = 0; redo(); }
      if ('state' in v && v.state !== prev.state && !S.active) { const before = S.phase; syncState(); if (S.phase !== before) redo(); }
    },
    replay() {
      if (!gl || !stillOk) return;
      if (S.phase === 'done') { rearm(); }
      if (!input.value) input.value = 'name@example.org';
      S.phase = 'rest'; S.active = false; restPose(); paint(true);
      setTimeout(() => { if (!gone && S.phase === 'rest') fly(true, ''); }, S.phase === 'rest' ? 350 : 900);
    },
    destroy() {
      gone = true; stop.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); look.disconnect(); clearTimeout(size.t);
      if (gl) { gl.getExtension('WEBGL_lose_context')?.loseContext(); cv.replaceWith(canvas0); }
      root.removeAttribute('data-gl'); root.removeAttribute('data-glerror'); delete root.dataset.glError;
      for (const n of ['--ink', '--ring', '--ring2', '--fs']) root.style.removeProperty(n);
      for (const el of [input, ask, go]) el.removeAttribute('style');
      input.readOnly = false; go.removeAttribute('aria-disabled'); go.removeAttribute('aria-label'); go.textContent = o.action; say.textContent = ''; head.textContent = o.title;
      try { audio?.close(); } catch (e) { /* ignore */ }
    },
  };
}
