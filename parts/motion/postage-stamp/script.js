// A sheet of stamps on a flat page, each printed its own way; the pressed one tears off, flies to the middle and grows until its teeth run along the box. Lines, teeth and letters are computed in the shader at the size they are seen.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const sm = (t) => t * t * (3 - 2 * t), smoother = (t) => t * t * t * (t * (6 * t - 15) + 10), outCubic = (t) => 1 - (1 - t) ** 3;
const DUR_OPEN = 1.0, DUR_BACK = 0.66, INSET = 5, PLATE_W = 512, PLATE_H = 288;

const VERT = `#version 300 es
uniform vec4 u_view, u_geo, u_a; uniform float u_pad;
out vec2 v_p; out vec2 v_w;
void main() {
 vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.;
 vec2 p = c * (u_geo.zw + u_pad);
 v_p = p;
 v_w = u_geo.xy + vec2(u_a.x * p.x - u_a.y * p.y, u_a.y * p.x + u_a.x * p.y);
 gl_Position = vec4(v_w.x / u_view.x * 2. - 1., 1. - v_w.y / u_view.y * 2., 0., 1.);
}`;
const FULL = `#version 300 es
void main() { vec2 c = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2. - 1.; gl_Position = vec4(c, 0., 1.); }`;

const NOISE = `
vec3 toS(vec3 c) { c = max(c, 0.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float h11(float n) { return fract(sin(n * 127.1 + 11.7) * 43758.5453); }
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n1(float x) { float i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(h11(i), h11(i + 1.), f); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }
`;
// Outline of one stamp: four toothed sides. Stretches of a side can be joined to a neighbour (tear 0) or torn (1); two stamps that were one share seed and tooth numbers with opposite signs, so the torn tips fit. u_fold turns one corner over.
const SIL = `
uniform vec4 u_view, u_geo, u_a, u_amp, u_seed, u_sgn, u_tt, u_ko, u_fold, u_ra, u_rb, u_rt, u_sa, u_sb, u_st;
float wr(float tv, float f, float z0, float z1, float n) { float nr = max(n * (z1 - z0), 1.), fl = clamp((f - z0) / max(z1 - z0, 1e-3), 0., 1.); return clamp((tv * (1. + 1. / nr) - fl) * nr * .7, 0., 1.); }
float prof(int s, float t, float L, float pitch, float n, float rr, float joinE) {
 float tp = (t + L) / pitch, k = clamp(floor(tp), 0., n - 1.), f = (k + .5) / n;
 float w = 1.;
 w = mix(w, wr(u_rt[s], f, u_ra[s], u_rb[s], n), step(u_ra[s], f) * step(f, u_rb[s]));
 w = mix(w, wr(u_st[s], f, u_sa[s], u_sb[s], n), step(u_sa[s], f) * step(f, u_sb[s]));
 float seed = u_seed[s], u = clamp(tp - k, 0., 1.), tw = t + L + u_ko[s] * pitch;
 float b = (h11((k + u_ko[s]) * 7.31 + seed * 13.7) - .42) * 1.05 * rr;
 float dome = -.55 * rr * pow(abs(2. * u - 1.), 3.);
 float fib = (n1(tw * .9 + seed * 5.) - .5) * .36 * rr + (n1(tw * 2.7 + seed * 3.) - .5) * .12 * rr;
 return mix(joinE, (b + dome + fib) * u_amp[s] * u_sgn[s], w);
}
float sil(vec2 p, float joinE) {
 vec2 h = u_geo.zw; float nx = u_tt.x, ny = u_tt.y, rr = u_tt.z, px = 2. * h.x / nx, py = 2. * h.y / ny;
 float jy = joinE, jx = joinE;
 float d = max(max((-h.y - p.y) - prof(0, p.x, h.x, px, nx, rr, jy), (p.x - h.x) - prof(1, p.y, h.y, py, ny, rr, jx)),
        max((p.y - h.y) - prof(2, p.x, h.x, px, nx, rr, jy), (-h.x - p.x) - prof(3, p.y, h.y, py, ny, rr, jx)));
 float kx = clamp(floor((p.x + h.x) / px + .5), 0., nx), ky = clamp(floor((p.y + h.y) / py + .5), 0., ny);
 float cx = -h.x + kx * px, cy = -h.y + ky * py;
 float hole = min(min(length(vec2(p.x - cx, p.y + h.y)), length(vec2(p.x - cx, p.y - h.y))), min(length(vec2(p.x + h.x, p.y - cy)), length(vec2(p.x - h.x, p.y - cy)))) - rr;
 return max(d, -hole);
}
float flapD(vec2 p, float j) { float sd = dot(p, u_fold.xy) - u_fold.z; return max(sil(p - 2. * sd * u_fold.xy, j), sd); }
float silF(vec2 p, float j) {
 float d = sil(p, j);
 if (u_fold.w < .5) return d;
 float sd = dot(p, u_fold.xy) - u_fold.z;
 return min(max(d, sd), flapD(p, j));
}`;

const SHADOW = `#version 300 es
precision highp float; precision highp int;
in vec2 v_p; in vec2 v_w; out vec4 o;
${NOISE}${SIL}
void main() {
 vec2 p = v_p; float lift = u_a.w, sc = pow(max(u_a.z, 1.), .65);
 vec2 w1 = vec2(.7, .95) * (1. + 3.4 * lift) * sc, w2 = vec2(3.4, 5.4) * (1. + 5. * lift) * sc;
 vec2 l1 = vec2(u_a.x * w1.x + u_a.y * w1.y, -u_a.y * w1.x + u_a.x * w1.y), l2 = vec2(u_a.x * w2.x + u_a.y * w2.y, -u_a.y * w2.x + u_a.x * w2.y);
 float d1 = silF(p - l1, .9), d2 = silF(p - l2, .9), d0 = silF(p, .9);
 float s1 = (1.1 + 3.5 * lift) * sc, s2 = (6. + 22. * lift) * sc, s3 = 15. * sc;
 float v1 = .66 * (1. - smoothstep(-s1, 1.9 * s1, d1)), v2 = .36 * (1. - smoothstep(-s2, 2.3 * s2, d2)), v3 = .24 * (1. - smoothstep(-s3, 1.7 * s3, d0));
 o = vec4(1. - (1. - v1) * (1. - v2) * (1. - v3), 0., 0., 0.);
}`;

// The page the sheet lies on: one flat colour. Only the shadows of the stamps change it, darker and more saturated, as they do on coloured paper.
const ALBUM = `#version 300 es
precision highp float; precision highp int;
out vec4 o;
uniform vec3 u_card; uniform sampler2D u_sh;
${NOISE}
void main() {
 vec2 fc = gl_FragCoord.xy;
 float sh = texelFetch(u_sh, ivec2(fc), 0).r;
 vec3 card = mix(u_card, u_card * u_card * .78, clamp(sh * .92, 0., 1.));
 o = vec4(toS(card) + (h21(fc + 7.) - .5) / 255., 1.);
}`;

const STAMP = `#version 300 es
precision highp float; precision highp int;
in vec2 v_p; in vec2 v_w; out vec4 o;
uniform vec4 u_pic, u_ln, u_pm, u_lamp, u_pl, u_kd, u_lv, u_lw, u_ly, u_f1; uniform vec2 u_f2; uniform float u_id, u_tz;
uniform vec3 u_ink1, u_ink2, u_ink3, u_paper;
uniform sampler2D u_tone, u_plate, u_mark;
${NOISE}${SIL}
float glyph(float v) { float w = max(fwidth(v) * .8, .008); return smoothstep(.5 - w, .5 + w, v); }
float inb(vec2 v) { return step(0., v.x) * step(v.x, 1.) * step(0., v.y) * step(v.y, 1.); }
float lineset(float ph, float pxp, float w, float z, float aa) {
 float u = (fract(ph + .5) - .5) * pxp, wmin = 2.2 / z, wd = max(w, wmin);
 return clamp((.5 * wd - abs(u)) / aa + .5, 0., 1.) * min(1., w / wmin);
}
float engr(float dq, float warp, float c, float cs, float Pb, float z) {
 float s = u_a.z, need = max(Pb, 2.2 / z / max(cs, .02)), x = clamp(log2(Pb * s / need), -3., 6.), j = floor(x), f = smoothstep(0., 1., fract(x)), Po = Pb / exp2(j), pa = Po * s, ph = (dq + warp) / Po, aa = max(fwidth(dq + warp) * s, .5 / z);
 return mix(lineset(ph, pa, c * pa, z, aa), lineset(ph * 2., pa * .5, c * pa * .5, z, aa), f);
}
vec3 engraving(vec2 q, float tone, float tsel, float patv, float g, float P, float z, bool second, bool solid, float capw) {
 float a1 = u_ln.x, a2 = a1 + 1.02, warp = u_ln.y * P * (g - .5), d1 = dot(q, vec2(-sin(a1), cos(a1))), d2 = dot(q, vec2(-sin(a2), cos(a2)));
 float tone2 = smoothstep(.48, .95, mix(tone, 1., patv)) * .80, tsel2 = smoothstep(.48, .95, mix(tsel, 1., patv)) * .80;
 float ct = min(mix(clamp(pow(tone, .92) * 1.04, 0., 1.) * smoothstep(.02, .07, tone), 1., patv), capw), cts = min(mix(clamp(pow(tsel, .92) * 1.04, 0., 1.), 1., patv), capw);
 float c1 = engr(d1, warp, ct, cts, P, z), c1s = engr(d1 + .7 * z * dot(vec2(-.7071), vec2(dFdx(d1), -dFdy(d1))), warp, ct, cts, P, z);
 float cov1 = solid ? mix(c1, 1., smoothstep(.80, .93, ct)) : c1;
 float cov2 = second ? engr(d2, warp * .6, tone2, tsel2, .72 * P, z) * step(.001, tone2) : 0.;
 return vec3(cov1, cov2, c1 - c1s);
}
vec2 boxUV(vec2 p, vec4 L, vec2 bs, vec2 lo, vec2 hi, float ins) {
 bool rt = L.z > .5; vec2 sz = rt ? bs.yx : bs; float c = L.x; bool R = c > .5 && c < 2.5, B = c > 1.5;
 vec2 org = vec2(R ? hi.x - ins - sz.x : lo.x + ins, B ? hi.y - ins - sz.y : lo.y + ins), v = (p - org) / sz;
 return rt ? vec2(1. - v.y, v.x) : v;
}
float tdist(vec2 v, vec2 c0, vec2 cs, vec2 tg, vec2 ppx) {
 vec2 cc = clamp(v, 0., 1.);
 return (.5 - texture(u_plate, c0 + cc * tg * cs).r) * 64. + length((v - cc) * tg * ppx);
}
float pc(float dm) { return 1. - clamp((dm - 9.5) / max(fwidth(dm), .04) + .5, 0., 1.); }
void txt(vec2 pp, vec2 lo, vec2 hi, float ins, float s, out float letters, out float dmin) {
 vec2 bv = vec2(u_f1.x * 192., u_f1.y * 192.) * u_pl.x * s * u_lv.y, bw = vec2(u_f1.z * 320., u_f1.w * 192.) * u_pl.y * s * u_lw.y, by = vec2(u_f2.x * 192., u_f2.y * 96.) * u_pl.z * s * u_ly.y;
 vec2 a = boxUV(pp, u_lv, bv, lo, hi, ins), b = boxUV(pp, u_lw, bw, lo, hi, ins), c = boxUV(pp, u_ly, by, lo, hi, ins);
 float g1 = glyph(texture(u_plate, vec2(a.x * u_f1.x * .375, a.y * u_f1.y * .6667)).r) * inb(a);
 float nv = 1. - smoothstep(.25, .8, u_lamp.w);
 float g2 = glyph(texture(u_plate, vec2(.375 + b.x * u_f1.z * .625, b.y * u_f1.w * .6667)).r) * inb(b) * nv;
 float g3 = glyph(texture(u_plate, vec2(c.x * u_f2.x * .375, .6667 + c.y * u_f2.y * .3333)).r) * inb(c);
 letters = max(g1, max(g2, g3));
 dmin = min(tdist(a, vec2(0.), vec2(.375, .6667), u_f1.xy, vec2(192.)), min(tdist(b, vec2(.375, 0.), vec2(.625, .6667), u_f1.zw, vec2(320., 192.)) + (1. - nv) * 200., tdist(c, vec2(0., .6667), vec2(.375, .3333), u_f2, vec2(192., 96.))));
}
void main() {
 vec2 p = v_p; float s = u_a.z, z = u_view.z, P = u_view.w, kind = u_kd.x;
 float d = silF(p, .9);
 float cov = clamp(.5 - d / max(fwidth(d), 1e-3), 0., 1.);
 vec2 h = u_geo.zw, q = p / s;
 float mar = u_tt.w, bz = u_pic.w;
 vec2 lo = vec2(-h.x + mar, -h.y + mar + u_tz), hi = vec2(h.x - mar, h.y - mar - bz), ctr = .5 * (lo + hi), hs = max(.5 * (hi - lo), vec2(2.));
 vec2 dq = abs(p - ctr) - hs;
 float dpic = max(dq.x, dq.y), fp = max(fwidth(dpic), 1e-3), inPic = clamp(.5 - dpic / fp, 0., 1.);
 float asp = u_pic.x, sc = 2. * max(hs.x / asp, hs.y);
 vec2 hh = hs / sc, c0 = clamp(vec2(asp, 1.) * u_pic.yz, hh, vec2(asp, 1.) - hh);
 vec2 uv = clamp((c0 + (p - ctr) / sc) / vec2(asp, 1.), 0., 1.);
 vec2 T = texture(u_tone, uv).rg;
 float hb = u_ln.z + T.g * u_ln.w;
 float ins = u_pl.w * pow(s, .9), lett, dm;
 txt(p, lo, hi, ins, s, lett, dm);
 float band = ((kind < .5 || kind > 3.5) && u_lw.x > 1.5 && u_lw.z < .5) ? .24 * smoothstep(.2, 1., (p.y - ctr.y) / hs.y) : 0.;
 float gp1 = n2(q * .42 + u_id), g2 = n2(q * 1.7 + 9.), fib = n2(vec2(q.x * .9 + q.y * .35, q.y * 2.2 - q.x * .3) + u_id * 3.), g3 = h21(floor(v_w * z));
 vec3 col = u_paper * (1. + (gp1 - .5) * .05 + (g2 - .5) * .035 + (fib - .5) * .035 + (g3 - .5) * .016);
 float fox = smoothstep(.66, .92, n2(q * .028 + u_id * 1.9)) * .5 + smoothstep(.6, .9, n2(q * .13 + u_id * 2.3)) * .3;
 col *= 1. - u_kd.w * fox * vec3(.10, .17, .30);
 col *= 1. - u_kd.w * .10 * (1. - smoothstep(0., 14. * sqrt(s), -d)) * vec3(.3, .5, 1.);
 float relief = 0.;
 if (kind < .5 || kind > 3.5) {
  if (kind > 3.5) col = mix(col, u_ink3 * (.94 + .1 * g2), inPic * .95);
  float pat = pc(dm) * inPic, tone = clamp(max(T.r, .07) + band, 0., 1.), tsel = clamp(max(hb, .07) + band, 0., 1.);
  vec3 e = engraving(q, tone, tsel, pat, T.g, P, z, true, true, 1.);
  float vis = inPic * (1. - lett), k1 = e.x * vis, k2 = e.y * vis * (1. - k1 * .6);
  col = mix(col, u_ink1 * (.86 + .26 * g2), clamp(k1 * .97, 0., 1.));
  col = mix(col, u_ink2, clamp(k2 * .94, 0., 1.));
  relief = e.z * vis;
 } else if (kind < 1.5) {
  vec2 ro = vec2(1., .55) * u_kd.y * s; float lA, dA; txt(p - ro, lo, hi, ins, s, lA, dA);
  vec2 dqa = abs(p - ro - ctr) - hs; float dpa = max(dqa.x, dqa.y), inA = clamp(.5 - dpa / max(fwidth(dpa), 1e-3), 0., 1.);
  vec2 TA = texture(u_tone, clamp((c0 + (p - ro - ctr) / sc) / vec2(asp, 1.), 0., 1.)).rg;
  float tm = .55 * TA.r + .45 * (u_ln.z + TA.g * u_ln.w), aA = smoothstep(.30, .40, tm + (n2(q * .9 + 4.) - .5) * .05);
  float plateA = max(aA, pc(dA)) * inA * (1. - lA);
  col = mix(col, u_ink3 * (.92 + .12 * g2), plateA * .96);
  vec3 e = engraving(q, clamp(max(T.r, .07), 0., 1.), clamp(max(hb, .07), 0., 1.), 0., T.g, P, z, false, false, .88);
  float k1 = e.x * inPic * (1. - pc(dm));
  col = mix(col, u_ink2, clamp(k1 * .95, 0., 1.));
  relief = e.z * inPic * .5;
 } else if (kind < 2.5) {
  float vis = inPic * (1. - pc(dm + 1.5));
  vec3 e = engraving(q, clamp(max(T.r, .07) * .95, 0., 1.), clamp(max(hb, .07), 0., 1.), 0., T.g, P, z, false, false, .80);
  col = mix(col, u_ink1 * (.86 + .26 * g2), clamp(e.x * vis * .97, 0., 1.));
  col = mix(col, u_ink2, lett * inPic * .97);
  relief = e.z * vis;
 } else {
  float tm = .6 * T.r + .4 * hb, sh = smoothstep(.40, .47, tm + (n2(q * .8 + 7.) - .5) * .06 + (g3 - .5) * .02);
  float solid = max(sh * inPic, pc(dm) * inPic) * (1. - lett);
  float spk = smoothstep(.93, .975, n2(q * 1.6 + 1.)) * .30 + smoothstep(.8, .9, n2(q * .23 + 6.)) * .1;
  col = mix(col, u_ink1 * (.92 + .16 * g2), clamp(solid * (.96 - spk), 0., 1.));
 }
 float gapK = .26 * mar, wk = max(pow(s, .55), 1.5 / z), fr = u_kd.z;
 float r1 = clamp((.5 * wk - abs(dpic - gapK)) / fp + .5, 0., 1.), r2 = clamp((.3 * wk - abs(dpic - gapK * .42)) / fp + .5, 0., 1.), r3 = clamp((1.6 * wk - abs(dpic - gapK * .62)) / fp + .5, 0., 1.), r4 = clamp((.36 * wk - abs(dpic - gapK * 1.35)) / fp + .5, 0., 1.);
 float kl = fr < .5 ? r1 : fr < 1.5 ? 0. : fr < 2.5 ? max(r1, r2) : max(r3, r4);
 col = mix(col, u_ink2, kl * (1. - inPic) * .96);
 col *= 1. + .30 * relief;
 if (u_pm.w > .5) {
  vec2 rl = q - u_pm.xy; float r = u_pm.z, ca = cos(.2), sa = sin(.2);
  vec2 rr = vec2(ca * rl.x + sa * rl.y, -sa * rl.x + ca * rl.y);
  float len = length(rr), aa = max(fwidth(len), 1e-3);
  float ring = clamp((.85 - abs(len - r)) / aa + .5, 0., 1.), ring2 = clamp((.45 - abs(len - (r - 3.))) / aa + .5, 0., 1.), ring3 = clamp((.7 - abs(len - r * .56)) / aa + .5, 0., 1.);
  vec2 mu = rr / (2. * r * 1.04) + .5;
  float txm = glyph(texture(u_mark, mu).r) * step(abs(rr.x), r * 1.04) * step(abs(rr.y), r * 1.04);
  float waves = 0., ay = max(fwidth(rr.y), 1e-3);
  for (int i = 0; i < 4; i++) {
   float yc = (float(i) - 1.5) * 5.4 + 2.7 * sin(rr.x * .23 + float(i) * .9);
   waves = max(waves, clamp((.8 - abs(rr.y - yc)) / ay + .5, 0., 1.));
  }
  waves *= step(r * .97, rr.x) * (1. - smoothstep(r + 100., r + 118., rr.x));
  float rag = smoothstep(.12, .5, n2(q * 1.3 + 3.) * .7 + n2(q * 4.1) * .3);
  float pk = max(max(max(ring, ring2), max(ring3, txm)), waves) * mix(.5, 1., rag) * .93 * (1. - smoothstep(.15, .6, u_lamp.w));
  col = mix(col, vec3(.014, .012, .011), pk);
 }
 if (u_fold.w > .5) {
  float fd0 = flapD(p, .9), fm = clamp(.5 - fd0 / max(fwidth(fd0), 1e-3), 0., 1.), sd = dot(p, u_fold.xy) - u_fold.z;
  vec2 fd = vec2(-u_fold.y, u_fold.x);
  float along = dot(p, fd), across = dot(p, u_fold.xy);
  float br = n2(vec2(along * .035, across * .45) + 5.) * .6 + n2(vec2(along * .11, across * 1.7) + 2.) * .4;
  vec3 gum = vec3(.90, .79, .50) * (.92 + .16 * br);
  gum = mix(gum, vec3(.96, .91, .72), smoothstep(.55, .8, n2(q * .06 + 3.)) * .55);
  gum *= 1. - .30 * exp(sd / (7. * sqrt(s)));
  float fsh = 1. - smoothstep(-2., 7. * sqrt(s), flapD(p - vec2(3.4, 4.6) * pow(s, .6), .9));
  col *= 1. - .34 * fsh * (1. - fm);
  col = mix(col, gum, fm);
 }
 vec2 dl = v_w - u_lamp.xy; float spot = exp(-dot(dl, dl) / (u_lamp.z * u_lamp.z));
 float Lt = mix(.88 + .16 * spot, 1.02, u_lamp.w);
 vec2 gn = normalize(vec2(dFdx(d), -dFdy(d)) + 1e-5);
 Lt += (1. - smoothstep(0., 2.2, -d)) * .26 * dot(gn, vec2(-.7071));
 col *= Lt;
 col = mix(col, .8 + .2 * tanh(max(col - .8, 0.) * 5.), step(.8, col));
 col = toS(clamp(col, 0., 1.)) + (h21(gl_FragCoord.xy + 3.) - .5) / 255.;
 o = vec4(col * cov, cov);
}`;

const lin = (a) => { a /= 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4; };
const toSrgb = (v) => Math.round(255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055, 0, 1));
const hex = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16)));
const PRINTS = [
  { kind: 0, ang: -0.2, frame: 0, mk: 1, wear: 0.35, paper: [0.86, 0.79, 0.62], lay: [[2, 0, 1], [3, 0, 1], [0, 0, 1]] },
  { kind: 1, ang: 0.1, frame: 2, mk: 0.9, wear: 0.2, paper: [0.85, 0.78, 0.6], a: '#14233d', b: '#14233d', c: '#d59a2b', reg: 4, lay: [[3, 0, 1.15], [2, 0, 1], [1, 0, 1]] },
  { kind: 2, ang: 0.52, frame: 2, mk: 1.25, wear: 0.5, paper: [0.82, 0.8, 0.7], a: '#1d5a44', b: '#12382b', c: '#1d5a44', lay: [[0, 0, 1], [2, 1, 1], [3, 0, 1]] },
  { kind: 3, ang: 0, frame: 1, mk: 0.5, wear: 0.55, paper: [0.88, 0.82, 0.66], a: '#c6401b', b: '#5a1a0a', c: '#c6401b', lay: [[1, 0, 1.1], [3, 0, 0.95], [2, 0, 1]] },
  { kind: 4, ang: 0.36, frame: 0, mk: 1, wear: 0.4, paper: [0.87, 0.78, 0.56], a: '#6b3a1a', b: '#2a190b', c: '#ecd49c', lay: [[3, 0, 1], [0, 0, 1], [2, 0, 1]] },
  { kind: 0, ang: 0.76, frame: 0, mk: 1, wear: 0.3, paper: [0.85, 0.8, 0.66], a: '#1d4f86', b: '#0c1d36', c: '#1d4f86', fold: 1, lay: [[3, 0, 1], [2, 0, 1], [1, 0, 1]] },
  { kind: 0, ang: -0.5, frame: 3, mk: 1.1, wear: 0.45, paper: [0.84, 0.76, 0.6], a: '#612f52', b: '#26111f', c: '#612f52', lay: [[0, 0, 1], [2, 0, 1], [3, 0, 1]] },
  { kind: 3, ang: 0, frame: 2, mk: 0.8, wear: 0.3, paper: [0.89, 0.86, 0.74], a: '#1d3f7c', b: '#0a1a3a', c: '#1d3f7c', lay: [[2, 0, 1], [0, 0, 1], [1, 0, 1]] },
  { kind: 2, ang: -0.08, frame: 0, mk: 1, wear: 0.6, paper: [0.86, 0.8, 0.63], a: '#3a2418', b: '#1f120b', c: '#3a2418', lay: [[2, 0, 1], [3, 1, 1], [1, 0, 1]] },
].map((p) => ({ ...p, ha: p.a && hex(p.a), hb: p.b && hex(p.b), hc: p.c && hex(p.c) }));
const YEARS = ['1974', '1974', '1971', '1977', '1974', '1971', '1977', '1974', '1971'];
// 4 x 3 places: [column, row, across, down] per stamp, in order; one place stays empty.
const COLS = 4, ROWS = 3, SLOTS = [[1, 1, 1, 1], [1, 0, 2, 1], [0, 1, 1, 2], [3, 1, 1, 1], [0, 0, 1, 1], [1, 2, 1, 1], [2, 2, 1, 1], [3, 0, 1, 1], [3, 2, 1, 1]];
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'], DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

function parseList(text) {
  const rows = String(text || '').split(/;|\n/).map((r) => r.trim()).filter(Boolean).slice(0, 9);
  const clean = (v) => String(v || '').replace(/\{[\w-]+\}/g, '').trim();
  return rows.map((r, i) => { const f = r.split('|').map(clean); return { value: f[0] || String(5 * (i + 1)), title: f[1] || '', text: f[2] || '', action: f[3] || '', year: /^\d{4}$/.test(f[4] || '') ? f[4] : YEARS[i % YEARS.length] }; });
}

function edt1d(g, off, stride, n, f, v, z) {
  v[0] = 0; z[0] = -1e20; z[1] = 1e20; f[0] = g[off];
  for (let q = 1, k = 0, s = 0; q < n; q++) {
    f[q] = g[off + q * stride]; const q2 = q * q;
    do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  for (let q = 0, k = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k], d = q - r; g[off + q * stride] = f[r] + d * d; }
}
function sdfOf(alpha, w, h, spread) {
  const N = w * h, out = new Float64Array(N), inn = new Float64Array(N), m = Math.max(w, h), f = new Float64Array(m), v = new Uint16Array(m), z = new Float64Array(m + 1);
  for (let i = 0; i < N; i++) { const a = alpha[i] / 255; out[i] = a === 1 ? 0 : a === 0 ? 1e20 : Math.max(0, 0.5 - a) ** 2; inn[i] = a === 1 ? 1e20 : a === 0 ? 0 : Math.max(0, a - 0.5) ** 2; }
  for (const g of [out, inn]) { for (let x = 0; x < w; x++) edt1d(g, x, w, h, f, v, z); for (let y = 0; y < h; y++) edt1d(g, y * w, 1, w, f, v, z); }
  const r = new Uint8Array(N);
  for (let i = 0; i < N; i++) r[i] = Math.round(255 * clamp(0.5 - (Math.sqrt(out[i]) - Math.sqrt(inn[i])) / (2 * spread), 0, 1));
  return r;
}
function blurBox(a, w, h, r) {
  const t = new Float32Array(a.length), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[o + x] = s / n; s += a[o + clamp(x + r + 1, 0, w - 1)] - a[o + clamp(x - r, 0, w - 1)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / n; s += t[clamp(y + r + 1, 0, h - 1) * w + x] - t[clamp(y - r, 0, h - 1) * w + x]; } }
}
function toneOf(img) {
  const iw = img.naturalWidth, ih = img.naturalHeight, k = 640 / Math.max(iw, ih), w = Math.max(8, Math.round(iw * k)), h = Math.max(8, Math.round(ih * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, w, h);
  let d; try { d = x.getImageData(0, 0, w, h).data; } catch { return null; }
  const L = new Float32Array(w * h), hist = new Uint32Array(256);
  for (let i = 0; i < w * h; i++) { const l = 0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]; L[i] = l / 255; hist[Math.round(l)]++; }
  const N = w * h; let acc = 0, lo = 0, hi = 255; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc < N * 0.02) lo = i; if (acc < N * 0.985) hi = i; }
  lo /= 255; hi = Math.max(hi / 255, lo + 0.1);
  let mean = 0; for (let i = 0; i < N; i++) { const t = 1 - clamp((L[i] - lo) / (hi - lo), 0, 1); L[i] = t * t * (3 - 2 * t) * 0.4 + t * 0.6; mean += L[i]; }
  mean /= N; const gam = clamp(Math.log(0.44) / Math.log(clamp(mean, 0.05, 0.95)), 0.6, 1.8);
  for (let i = 0; i < N; i++) L[i] = L[i] ** gam;
  const H = Float32Array.from(L), r = Math.max(2, Math.round(w * 0.022)); blurBox(H, w, h, r); blurBox(H, w, h, r); blurBox(H, w, h, r);
  let hmin = 1, hmax = 0; for (let i = 0; i < N; i++) { hmin = Math.min(hmin, H[i]); hmax = Math.max(hmax, H[i]); }
  const out = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { out[i * 2] = clamp(L[i], 0, 1); out[i * 2 + 1] = (H[i] - hmin) / Math.max(0.05, hmax - hmin); }
  return { data: out, w, h, hmin, hr: Math.max(0.05, hmax - hmin) };
}

export function mount(root, options = {}) {
  let o = { stamps: '', fine: 100, postmark: true, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more });
  const find = (c) => root.querySelector(`.mt-postage-stamp__${c}`), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas0 = find('sheet'), shelf = find('shelf'), closeBtn = find('close'), wTitle = find('title'), wBody = find('body'), wLink = find('link'), wBack = find('back'), firstImg = find('first');
  const born = performance.now();
  let canvas = canvas0, gl = null, W = 0, H = 0, Z = 1, begun = false, dead = false, raf = 0, last = 0, visible = true, nowS = 0;
  let S = [], rest = [], plan0 = null, P = {}, fbo = null, shTex = null, markTex = null, colors = { ground: [0.5, 0.3, 0.3], one: hex('#94191f'), two: hex('#2a1316') };
  let act = -1, dir = 0, T = 0, vel = 0, tearing = false, tearT = 0, joltAt = -9, joltAmp = 0, landedAt = -9, wordsOn = false, closedAt = -9, entStart = null, viaKey = false, tasks = [], lastAct = 0, torn = new Set();
  const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'; root.append(probe);
  const dyer = document.createElement('canvas'); dyer.width = dyer.height = 1; const dx = dyer.getContext('2d', { willReadFrequently: true });
  const meter = document.createElement('canvas').getContext('2d');

  function cssColor(name, plain) { probe.style.color = ''; dx.clearRect(0, 0, 1, 1); dx.fillStyle = plain; probe.style.color = `var(${name})`; dx.fillStyle = getComputedStyle(probe).color || plain; dx.fillRect(0, 0, 1, 1); return [...dx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(lin); }
  function readColors() {
    const lim = (c) => { const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], k = y > 0.2 ? (0.2 / y) ** 0.7 : 1; return c.map((v) => v * k); };
    colors = { ground: cssColor('--ground', '#c98f8e'), one: lim(cssColor('--one', '#94191f')), two: lim(cssColor('--two', '#2a1316')) };
  }
  const inkOf = (i) => (i === 0 ? colors.one : PRINTS[i % PRINTS.length].ha), ink2Of = (i) => (i === 0 ? colors.two : PRINTS[i % PRINTS.length].hb), ink3Of = (i) => (i === 0 ? colors.one.map((v) => v * 0.6) : PRINTS[i % PRINTS.length].hc);
  const wordInk = (i) => (PRINTS[i % PRINTS.length].kind === 1 ? ink2Of(i) : inkOf(i));

  function build() {
    const list = parseList(o.stamps), sets = [...root.querySelectorAll('.mt-postage-stamp__set img')];
    for (const s of S) { for (const k of ['tone', 'plate']) if (s[k]?.tex && gl) gl.deleteTexture(s[k].tex); s.el?.remove(); }
    S = list.map((l, i) => {
      const img = i === 0 ? firstImg : sets[(i - 1) % Math.max(1, sets.length)], [fx, fy] = (img?.dataset.focus || '0.5,0.5').split(',').map(Number);
      return { ...l, i, img, pr: PRINTS[i % PRINTS.length], fx: fx || 0.5, fy: fy || 0.5, tone: { tex: null, asp: 1, hmin: 0.4, hr: 0.2 }, plate: { tex: null, f: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5] }, hover: 0, hoverT: 0, sides: [0, 1, 2, 3].map(() => ({ pairs: [], amp: 0.5, seed: 0, sg: 1, ko: 0 })), el: null, band: null };
    });
    shelf.textContent = '';
    for (const s of S) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-postage-stamp__stamp'; b.dataset.i = s.i; b.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-label', `${s.title || `Stamp ${s.i + 1}`}, value ${s.value}, ${s.year}`);
      const v = document.createElement('span'), t = document.createElement('span'); v.className = 'mt-postage-stamp__v'; t.className = 'mt-postage-stamp__t'; v.textContent = s.value; t.textContent = s.title; b.append(v, t);
      on(b, 'click', (e) => { viaKey = e.detail === 0; press(s.i); });
      on(b, 'pointerenter', () => { s.hoverT = 1; kick(); }); on(b, 'pointerleave', () => { s.hoverT = 0; kick(); });
      on(b, 'focus', () => { if (b.matches(':focus-visible')) { s.hoverT = 1; kick(); } }); on(b, 'blur', () => { s.hoverT = 0; kick(); });
      on(b, 'keydown', (e) => arrow(e, s.i));
      shelf.append(b); s.el = b;
    }
    if (gl) for (const s of S) watchPic(s);
  }
  function watchPic(s) {
    const img = s.img; if (!img) return;
    const go = () => { tasks.push(() => { const t = toneOf(img); if (!t || dead || !gl) return; if (s.tone.tex) gl.deleteTexture(s.tone.tex); s.tone = { tex: tex(gl.RG16F, t.w, t.h, gl.RG, t.data, true, gl.FLOAT), asp: t.w / t.h, hmin: t.hmin, hr: t.hr }; draw(); }); kick(); };
    if (img.complete && img.naturalWidth) go();
    on(img, 'load', go, s.i === 0 ? undefined : { once: true });
  }
  const queuePlates = () => { if (!gl || dead) return; for (const s of S) { s.band = null; tasks.push(() => uploadPlate(s)); } tasks.push(() => { uploadMark(); draw(); }); kick(); };
  function tex(fmt, w, h, format, data, linear, type) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, format, type || gl.UNSIGNED_BYTE, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  const FAM = '"Big Shoulders", sans-serif';
  function plateCanvas(s) {
    const c = document.createElement('canvas'); c.width = PLATE_W; c.height = PLATE_H; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.textAlign = 'left';
    const f = [], val = String(s.value); let fs = 150; x.font = `800 ${fs}px ${FAM}`; let m = x.measureText(val); if (m.width > 172) { fs = (fs * 172) / m.width; x.font = `800 ${fs}px ${FAM}`; m = x.measureText(val); }
    let asc = m.actualBoundingBoxAscent || fs * 0.72; const dsc = m.actualBoundingBoxDescent || 0; x.fillText(val, 8, 8 + asc); f.push((m.width + 16) / 192, (asc + dsc + 16) / 192);
    const t = (s.title || '').toUpperCase().trim().replace(/\s+/g, ' '), track = 0.11, low = 0.78;
    const width = (chars, sz) => { let w = 0; chars.forEach((ch, k) => { x.font = `700 ${k === 0 || chars[k - 1] === ' ' ? sz : sz * low}px ${FAM}`; w += x.measureText(ch).width + sz * track; }); return w; };
    let chars = [...t], size = 58; while (size > 18 && width(chars, size) > 296) size -= 1; while (chars.length > 3 && width(chars, size) > 296) chars = [...chars.slice(0, -2), '…'];
    x.font = `700 ${size}px ${FAM}`; asc = x.measureText('H').actualBoundingBoxAscent || size * 0.7; let px = 200; const base = 8 + asc;
    chars.forEach((ch, k) => { x.font = `700 ${k === 0 || chars[k - 1] === ' ' ? size : size * low}px ${FAM}`; x.fillText(ch, px, base); px += x.measureText(ch).width + size * track; });
    f.push((px - 200 + 16) / 320, (asc + size * 0.22 + 16) / 192);
    const yr = s.year; fs = 66; x.font = `700 ${fs}px ${FAM}`; m = x.measureText(yr); if (m.width > 172) { fs = (fs * 172) / m.width; x.font = `700 ${fs}px ${FAM}`; m = x.measureText(yr); }
    asc = m.actualBoundingBoxAscent || fs * 0.72; x.fillText(yr, 8, 192 + 8 + asc); f.push((m.width + 16) / 192, (asc + 16) / 96);
    s.plate.f = f.map((v) => clamp(v, 0.1, 1));
    return c;
  }
  function uploadPlate(s) {
    if (!gl) return; const c = plateCanvas(s), a = c.getContext('2d').getImageData(0, 0, PLATE_W, PLATE_H).data, sd = new Uint8Array(PLATE_W * PLATE_H);
    const cell = (x0, y0, w, h) => { const al = new Uint8Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) al[y * w + x] = a[((y0 + y) * PLATE_W + x0 + x) * 4 + 3]; const r = sdfOf(al, w, h, 32); for (let y = 0; y < h; y++) sd.set(r.subarray(y * w, y * w + w), (y0 + y) * PLATE_W + x0); };
    cell(0, 0, 192, 192); cell(192, 0, 320, 192); cell(0, 192, 192, 96);
    if (s.plate.tex) gl.deleteTexture(s.plate.tex); s.plate.tex = tex(gl.R8, PLATE_W, PLATE_H, gl.RED, sd, true);
  }
  function uploadMark() {
    if (!gl) return; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true });
    const now = new Date(), two = (v) => String(v).padStart(2, '0');
    x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.font = `700 22px ${FAM}`;
    const unit = `${DAYS[now.getDay()]} ${two(now.getHours())}.${two(now.getMinutes())} · `, R = 97, w1 = [...unit].reduce((q, ch) => q + x.measureText(ch).width, 0), ring = [...unit.repeat(Math.max(1, Math.round((2 * Math.PI * R) / w1)))], ws = ring.map((ch) => x.measureText(ch).width), extra = (2 * Math.PI * R - ws.reduce((a, b) => a + b, 0)) / ring.length; let a = -Math.PI / 2;
    ring.forEach((ch, k) => { const adv = (ws[k] + extra) / R; x.save(); x.translate(n / 2, n / 2); x.rotate(a + adv / 2 + Math.PI / 2); x.fillText(ch, -ws[k] / 2, -R); x.restore(); a += adv; });
    x.textAlign = 'center'; x.font = `800 34px ${FAM}`; x.fillText(`${two(now.getDate())} ${MONTHS[now.getMonth()]}`, n / 2, n / 2 - 2); x.font = `700 26px ${FAM}`; x.fillText(String(now.getFullYear()), n / 2, n / 2 + 30);
    const d = x.getImageData(0, 0, n, n).data, al = new Uint8Array(n * n); for (let i = 0; i < al.length; i++) al[i] = d[i * 4 + 3];
    if (markTex) gl.deleteTexture(markTex); markTex = tex(gl.R8, n, n, gl.RED, sdfOf(al, n, n, 6), true);
  }

  function plan() {
    const n = Math.min(S.length, SLOTS.length), tiny = W < 200 || H < 150, ar = tiny ? 1.1 : clamp((W / H) * 0.8, 0.85, 1.25), cv = clamp((W / H) * 1.7, 1.7, 2.7);
    const w0 = tiny ? Math.max(W, H * ar) * 0.9 : Math.min((ar * H) / 2.4, W / cv), h0 = w0 / ar, anchor = 1.5 + 0.6 * clamp((cv - 1.7) / 1, 0, 1);
    const left = tiny ? W / 2 - 1.5 * w0 : W / 2 - anchor * w0, top = tiny ? H / 2 - 1.5 * h0 : 0.07 * H;
    const th = 0.022, ct = Math.cos(th), st = Math.sin(th), put = (x, y) => [W / 2 + (x - W / 2) * ct - (y - H / 2) * st, H / 2 + (x - W / 2) * st + (y - H / 2) * ct];
    const pitch = clamp(w0 / 22, 7.5, 22), nplx = Math.max(5, Math.round(w0 / pitch)), nply = Math.max(4, Math.round(h0 / pitch)), m0 = 0.075 * w0;
    rest = []; const occ = new Map();
    for (let k = 0; k < n; k++) {
      const [c, r, cw, rh] = SLOTS[k], cx = left + (c + cw / 2) * w0, cy = top + (r + rh / 2) * h0, [fx, fy] = put(cx, cy);
      rest[k] = { cx: fx, cy: fy, hx: (cw * w0) / 2, hy: (rh * h0) / 2, rot: th, gx: cx, gy: cy, c, r, cw, rh, nx: cw * nplx, ny: rh * nply };
      for (let i = 0; i < cw; i++) for (let j = 0; j < rh; j++) occ.set(`${c + i},${r + j}`, k);
    }
    plan0 = { w0, h0, nplx, nply, m0, cnt: n, pmr: Math.min(0.27 * w0, 0.36 * h0), pmx: left + 3 * w0, pmy: top + h0 };
    const list = [];
    for (let k = 0; k < n; k++) {
      const a = rest[k]; S[k].sides.forEach((sd, side) => { sd.pairs = []; sd.amp = 0.5; sd.sg = 1; sd.ko = 0; sd.seed = k * 5.37 + side * 1.91 + 3; });
      for (let side = 0; side < 4; side++) {
        const horiz = side % 2 === 0, span = horiz ? a.cw : a.rh, cells = [];
        for (let j = 0; j < span; j++) cells.push(horiz ? [a.c + j, side === 0 ? a.r - 1 : a.r + a.rh] : [side === 1 ? a.c + a.cw : a.c - 1, a.r + j]);
        for (let j = 0, e; j < span; j = e) {
          const nb = occ.get(`${cells[j][0]},${cells[j][1]}`); e = j + 1; while (e < span && occ.get(`${cells[e][0]},${cells[e][1]}`) === nb) e++;
          if (nb === undefined || nb < k) continue;
          const b = rest[nb], o0 = (horiz ? a.c : a.r) + j, o1 = (horiz ? a.c : a.r) + e, bs = horiz ? b.c : b.r, bspan = horiz ? b.cw : b.rh;
          list.push({ id: `${k}:${side}:${nb}:${j}`, a: k, ka: side, za: [j / span, e / span], b: nb, kb: (side + 2) % 4, zb: [(o0 - bs) / bspan, (o1 - bs) / bspan], owner: span >= bspan ? k : nb });
        }
      }
    }
    for (const pr of list) {
      pr.torn = torn.has(pr.id); pr.prog = pr.torn ? 1 : 0;
      for (const [who, side] of [[pr.a, pr.ka], [pr.b, pr.kb]]) {
        const sd = S[who].sides[side], own = pr.owner, horiz = side % 2 === 0; sd.pairs.push(pr); sd.amp = 1; sd.seed = own * 17 + (own === pr.a ? pr.ka : pr.kb) * 3 + 40; sd.sg = who === own ? 1 : -1;
        sd.ko = who === own ? 0 : Math.max(0, (horiz ? rest[who].c - rest[own].c : rest[who].r - rest[own].r) * (horiz ? nplx : nply));
      }
    }
    for (let k = 0; k < n; k++) {
      const a = rest[k];
      for (let side = 0; side < 4; side++) {
        const sd = S[k].sides[side]; if (sd.pairs.length) continue;
        const cc = side === 1 ? a.c + a.cw : side === 3 ? a.c - 1 : a.c, rr = side === 2 ? a.r + a.rh : side === 0 ? a.r - 1 : a.r;
        if (cc >= 0 && cc < COLS && rr >= 0 && rr < ROWS) sd.amp = 1.15;
      }
    }
    for (const s of S) { const r = rest[s.i]; if (!r) continue; const u = Math.min((2 * r.hx - 2 * m0) / 1.25, 2 * r.hy - 2 * m0); s.Fq = 0.4 * u; s.Wq = 0.56 * u * 1.25; s.insq = 0.05 * u; }
  }

  function visibleAt(r) { const c = Math.abs(Math.cos(r.rot)), s = Math.abs(Math.sin(r.rot)), ex = r.hx * c + r.hy * s, ey = r.hx * s + r.hy * c; return r.cx + ex > 30 && r.cx - ex < W - 30 && r.cy + ey > 30 && r.cy - ey < H - 30; }
  function placeButtons() {
    for (const s of S) { const r = rest[s.i]; if (!s.el) continue; if (!r || !visibleAt(r)) { s.el.hidden = true; s.el.tabIndex = -1; continue; } s.el.hidden = false; Object.assign(s.el.style, { left: `${r.cx - r.hx}px`, top: `${r.cy - r.hy}px`, width: `${2 * r.hx}px`, height: `${2 * r.hy}px`, transform: `rotate(${r.rot}rad)` }); s.el.tabIndex = 0; }
  }
  function arrow(e, i) {
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; if (!d || act >= 0) return;
    let best = -1, bc = 1e9; const a = rest[i];
    for (let j = 0; j < rest.length; j++) { if (j === i || !rest[j] || S[j].el.hidden) continue; const vx = rest[j].cx - a.cx, vy = rest[j].cy - a.cy, along = vx * d[0] + vy * d[1], across = Math.abs(vx * d[1] - vy * d[0]); if (along <= 1) continue; const cost = along + 2 * across; if (cost < bc) { bc = cost; best = j; } }
    if (best >= 0) { e.preventDefault(); S[best].el.focus({ preventScroll: true }); }
  }

  // The name stands above the picture, the sentence and the way back under it. Both bands are measured for the words they hold.
  const marOf = (s, i) => plan0.m0 * s ** 0.55 * S[i].pr.mk;
  function bandsOf(i) {
    const s = S[i], r = rest[i], key = `${W}|${H}|${s.title}|${s.text}|${s.action}`; if (s.band?.key === key) return s.band;
    const hx = W / 2 - INSET, hy = H / 2 - INSET, mar = marOf(Math.sqrt((hx * hy) / (r.hx * r.hy)), i), avail = Math.max(60, W - 2 * (INSET + mar)), compact = H < 420;
    const title = (s.title || `Stamp ${i + 1}`).toUpperCase(); let fs, lines = 1, tz = 0, bz, xf;
    const maxfs = clamp(W * 0.058, 30, 84), minfs = clamp(W * 0.05, 26, 40);
    const wrapAt = (f) => {
      meter.font = `700 ${f}px "Big Shoulders", sans-serif`; const tr = f * 0.012, sp = meter.measureText(' ').width + tr; let n = 1, x = 0;
      for (const w of title.split(' ')) { const ww = meter.measureText(w).width + w.length * tr; if (ww > avail) { n += Math.ceil(ww / avail) - (x ? 0 : 1); x = ww % avail; } else if (x && x + sp + ww > avail) { n++; x = ww; } else x += (x ? sp : 0) + ww; }
      return n;
    };
    const pick = (cap, lo, hi) => { for (let f = hi; f >= lo; f--) if (wrapAt(f) <= cap) return f; return 0; };
    if (compact) { fs = clamp(H * 0.09, 17, 30); xf = 14; bz = clamp(H * 0.09 + fs * 1.3 + 30, 56, 120); } else {
      fs = pick(1, minfs, maxfs) || pick(2, 22, maxfs) || pick(3, 18, maxfs) || 18; lines = wrapAt(fs);
      tz = Math.max(36, Math.round(fs * 0.92 * lines + 10 - 0.12 * mar));
      xf = clamp(W * 0.0105 + 6.5, 14, 18); meter.font = `400 ${xf}px "Schibsted Grotesk", sans-serif`; const nl = Math.max(1, Math.ceil((meter.measureText(`${s.text} ${s.action}`).width * 1.06) / Math.min(avail, xf * 40)));
      bz = Math.round(clamp(nl * xf * 1.4 + 52 - 0.29 * mar, 56, 0.34 * H));
    }
    return (s.band = { key, fs, lines, tz, bz, xf, mar, compact });
  }

  const ent = (i) => {
    if (calm() || !begun) return 0; if (entStart === null) return 1.15;
    const t = (nowS - entStart - i * 0.075) / 0.6; return t >= 1 ? 0 : t < 0 ? 1.15 : 1.15 * (1 - t * t);
  };
  function geoOf(i, A) {
    const r = rest[i], s = S[i], g = { cx: r.cx, cy: r.cy, hx: r.hx, hy: r.hy, rot: r.rot, s: 1, lift: s.hover * 0.24, bz: 0, tz: 0, fly: 0 };
    const e = ent(i); if (e > 0) { g.lift += e; g.hx *= 1 + 0.03 * e; g.hy *= 1 + 0.03 * e; g.rot += e * 0.03 * (i % 2 ? 1 : -1); g.cy -= e * 4; }
    g.cx -= s.hover * 1.4; g.cy -= s.hover * 2;
    if (i === act) {
      const t = smoother(clamp(T, 0, 1)), mv = outCubic(clamp(t * 1.3, 0, 1)), gr = sm(clamp((t - 0.05) / 0.95, 0, 1)), b = bandsOf(i);
      g.cx = lerp(r.cx, W / 2, mv); g.cy = lerp(r.cy, H / 2, mv) - Math.sin(Math.PI * mv) * Math.min(H, 760) * 0.045;
      g.hx = lerp(r.hx, W / 2 - INSET, gr); g.hy = lerp(r.hy, H / 2 - INSET, gr);
      g.rot = lerp(r.rot, 0, mv) + Math.sin(Math.PI * t) * 0.045 * (i % 2 ? 1 : -1);
      g.lift = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.06)), 0.85) * 1.05 + s.hover * 0.24;
      const tau = nowS - landedAt; if (landedAt > 0 && tau >= 0 && tau < 0.5 && T >= 1) { const k = Math.exp(-tau * 9) * Math.cos(tau * 26); g.hx *= 1 + 0.011 * k; g.hy *= 1 + 0.011 * k; g.lift += Math.max(0, -k) * 0.25; }
      const gz = sm(clamp((t - 0.5) / 0.5, 0, 1)); g.bz = b.bz * gz; g.tz = b.tz * gz; g.fly = t;
    } else if (A) {
      const a0 = rest[act], ox = Math.min(r.cx + r.hx, a0.cx + a0.hx) - Math.max(r.cx - r.hx, a0.cx - a0.hx), oy = Math.min(r.cy + r.hy, a0.cy + a0.hy) - Math.max(r.cy - r.hy, a0.cy - a0.hy);
      const dxs = ox > 0.6 * Math.min(r.hx, a0.hx) ? 0 : Math.sign(r.cx - a0.cx), dys = oy > 0.6 * Math.min(r.hy, a0.hy) ? 0 : Math.sign(r.cy - a0.cy);
      let px = 0, py = 0; const gap = 4 + (INSET + 8) * sm(clamp((smoother(clamp(T, 0, 1)) - 0.55) / 0.45, 0, 1));
      if (dxs > 0) px = Math.max(0, A.cx + A.hx + gap - (r.cx - r.hx)); else if (dxs < 0) px = -Math.max(0, r.cx + r.hx - (A.cx - A.hx - gap));
      if (dys > 0) py = Math.max(0, A.cy + A.hy + gap - (r.cy - r.hy)); else if (dys < 0) py = -Math.max(0, r.cy + r.hy - (A.cy - A.hy - gap));
      const jt = nowS - joltAt, jb = jt >= 0 && jt < 0.5 ? joltAmp * Math.sin(jt * 48) * Math.exp(-jt * 20) : 0, ct = nowS - closedAt, cb = ct >= 0 && ct < 0.5 ? 1.6 * Math.sin(ct * 48) * Math.exp(-ct * 20) : 0, len = Math.hypot(r.cx - a0.cx, r.cy - a0.cy) || 1;
      g.cx += px + ((r.cx - a0.cx) / len) * (jb + cb); g.cy += py + ((r.cy - a0.cy) / len) * (jb + cb);
    } else if (act < 0 && closedAt > 0) {
      const ct = nowS - closedAt; if (ct >= 0 && ct < 0.5) { const a0 = rest[lastAct], len = Math.hypot(r.cx - a0.cx, r.cy - a0.cy) || 1, cb = 1.6 * Math.sin(ct * 48) * Math.exp(-ct * 20); g.cx += ((r.cx - a0.cx) / len) * cb; g.cy += ((r.cy - a0.cy) / len) * cb; }
    }
    g.s = Math.sqrt((g.hx * g.hy) / (r.hx * r.hy));
    return g;
  }
  function bounds(g, pad) { const c = Math.abs(Math.cos(g.rot)), s = Math.abs(Math.sin(g.rot)), ex = g.hx * c + g.hy * s + pad, ey = g.hx * s + g.hy * c + pad; return [g.cx - ex, g.cy - ey, g.cx + ex, g.cy + ey]; }

  function program(vs, fs) {
    const g = gl.createProgram();
    for (const [t, x] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const q = gl.createShader(t); gl.shaderSource(q, x); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q) || 'shader'); gl.attachShader(g, q); gl.deleteShader(q); }
    gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || 'link');
    const seen = {}; return { g, u: (n) => (n in seen ? seen[n] : (seen[n] = gl.getUniformLocation(g, n))) };
  }
  function setupGL() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) throw new Error('no webgl2');
    P.shadow = program(VERT, SHADOW); P.album = program(FULL, ALBUM); P.stamp = program(VERT, STAMP); fbo = gl.createFramebuffer();
    on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); gl = null; goFlat(); });
  }
  function goFlat() { root.classList.add('is-flat'); placeButtons(); }
  function sizeCanvas() {
    Z = clamp(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.4e6 / Math.max(1, W * H))), 0.7, 2);
    const cw = Math.max(1, Math.round(W * Z)), ch = Math.max(1, Math.round(H * Z)); canvas.width = cw; canvas.height = ch; Z = cw / W;
    if (!gl) return;
    if (shTex) gl.deleteTexture(shTex); shTex = tex(gl.R8, cw, ch, gl.RED, null, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function putStamp(Pr, s, g, pad, withLook) {
    const u = Pr.u, r = rest[s.i], pr = s.pr, hole = 0.225 * Math.min((2 * g.hx) / r.nx, (2 * g.hy) / r.ny);
    gl.uniform4f(u('u_view'), W, H, Z, 3.6 * (100 / o.fine) * clamp(Math.sqrt(plan0.w0 / 300), 0.9, 1.5)); gl.uniform4f(u('u_geo'), g.cx, g.cy, g.hx, g.hy); gl.uniform4f(u('u_a'), Math.cos(g.rot), Math.sin(g.rot), g.s, g.lift); gl.uniform1f(u('u_pad'), pad);
    const amp = [], seed = [], sg = [], ko = [], ra = [2, 2, 2, 2], rb = [-1, -1, -1, -1], rt = [1, 1, 1, 1], sa = [2, 2, 2, 2], sb = [-1, -1, -1, -1], st = [1, 1, 1, 1];
    s.sides.forEach((sd, k) => {
      amp[k] = sd.amp; seed[k] = sd.seed; sg[k] = sd.sg; ko[k] = sd.ko;
      sd.pairs.slice(0, 2).forEach((pair, j) => { const z = pair.a === s.i && pair.ka === k ? pair.za : pair.zb, [A, B, C] = j ? [sa, sb, st] : [ra, rb, rt]; A[k] = z[0]; B[k] = z[1]; C[k] = pair.prog; });
    });
    gl.uniform4fv(u('u_amp'), amp); gl.uniform4fv(u('u_seed'), seed); gl.uniform4fv(u('u_sgn'), sg); gl.uniform4fv(u('u_ko'), ko);
    for (const [n, v] of [['u_ra', ra], ['u_rb', rb], ['u_rt', rt], ['u_sa', sa], ['u_sb', sb], ['u_st', st]]) gl.uniform4fv(u(n), v);
    gl.uniform4f(u('u_tt'), r.nx, r.ny, hole, marOf(g.s, s.i));
    if (pr.fold) { const a = 0.84, nx = Math.cos(a), ny = -Math.sin(a), depth = 0.3 * Math.min(2 * g.hx, 2 * g.hy); gl.uniform4f(u('u_fold'), nx, ny, g.hx * nx - g.hy * ny - depth, 1); } else gl.uniform4f(u('u_fold'), 1, 0, 0, 0);
    if (!withLook) return;
    const ink1 = inkOf(s.i), ink2 = ink2Of(s.i), pk = o.postmark ? [plan0.pmx - r.gx, plan0.pmy - r.gy] : null, near = pk && Math.abs(pk[0]) < r.hx + plan0.pmr + 112 && Math.abs(pk[1]) < r.hy + plan0.pmr + 6;
    gl.uniform4f(u('u_pic'), s.tone.asp, s.fx, s.fy, g.bz); gl.uniform1f(u('u_tz'), g.tz); gl.uniform4f(u('u_ln'), pr.ang, 5, s.tone.hmin, s.tone.hr); gl.uniform4f(u('u_pm'), near ? pk[0] : 0, near ? pk[1] : 0, plan0.pmr, near ? 1 : 0);
    gl.uniform4f(u('u_lamp'), W * 0.2, H * 0.1, Math.max(W, H) * 0.95, sm(clamp(g.fly * 1.1, 0, 1))); gl.uniform4f(u('u_pl'), s.Fq / 192, s.Wq / 320, (s.Wq / 320) * 0.72, s.insq);
    gl.uniform4f(u('u_kd'), pr.kind, pr.reg || 0, pr.frame, pr.wear);
    for (const [n, k] of [['u_lv', 0], ['u_lw', 1], ['u_ly', 2]]) gl.uniform4f(u(n), pr.lay[k][0], pr.lay[k][2], pr.lay[k][1], 0);
    const pf = s.plate.f; gl.uniform4f(u('u_f1'), pf[0], pf[1], pf[2], pf[3]); gl.uniform2f(u('u_f2'), pf[4], pf[5]);
    gl.uniform3fv(u('u_ink1'), ink1); gl.uniform3fv(u('u_ink2'), ink2); gl.uniform3fv(u('u_ink3'), ink3Of(s.i)); gl.uniform3f(u('u_paper'), ...pr.paper); gl.uniform1f(u('u_id'), s.i * 13.7 + 2);
    for (const [name, k, t] of [['u_tone', 0, s.tone.tex || blank], ['u_plate', 1, s.plate.tex || blankR], ['u_mark', 2, markTex || blankR]]) { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u(name), k); }
  }
  let blank = null, blankR = null;
  function draw() {
    if (!gl || !begun || dead || !plan0) return;
    const G = []; if (act >= 0) G[act] = geoOf(act); for (let i = 0; i < rest.length; i++) if (i !== act) G[i] = geoOf(i, act >= 0 ? G[act] : null);
    const A = act >= 0 ? G[act] : null, hidden = (g) => A && (T >= 1 || (g.hx < A.hx && g.hy < A.hy && g.cx - g.hx > A.cx - A.hx + 14 && g.cx + g.hx < A.cx + A.hx - 14 && g.cy - g.hy > A.cy - A.hy + 14 && g.cy + g.hy < A.cy + A.hy - 14));
    const on_ = (g, pad) => { const b = bounds(g, pad); return b[2] > 0 && b[0] < W && b[3] > 0 && b[1] < H; };
    const order = [...rest.keys()].filter((i) => i !== act); if (act >= 0) order.push(act);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(P.shadow.g);
    for (const i of order) { const g = G[i], pad = (34 + 80 * g.lift) * Math.max(1, g.s) ** 0.65; if (!on_(g, pad) || (i !== act && hidden(g))) continue; putStamp(P.shadow, S[i], g, pad, false); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.useProgram(P.album.g);
    const u = P.album.u; gl.uniform3fv(u('u_card'), colors.ground);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.uniform1i(u('u_sh'), 3); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.stamp.g);
    for (const i of order) { const g = G[i]; if (!on_(g, 4) || (i !== act && hidden(g))) continue; putStamp(P.stamp, S[i], g, 4, true); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.BLEND);
  }

  function press(i) {
    if (act >= 0 || !rest[i] || dead) return;
    act = i; lastAct = i; dir = 1; vel = 0; wordsOn = false; landedAt = -9; closedAt = -9;
    const s = S[i], pend = [...new Set(s.sides.flatMap((sd) => sd.pairs))].filter((pr) => !pr.torn);
    for (const pr of pend) { pr.torn = true; torn.add(pr.id); pr.prog = calm() ? 1 : 0; }
    if (calm()) { T = 1; landedAt = nowS || 1; arrive(); draw(); return; }
    if (pend.length) { tearing = true; tearT = 0; T = -0.11; } else T = 0;
    root.classList.add('is-open'); root.classList.remove('is-out'); shelf.inert = true; closeBtn.hidden = false;
    for (const b of S) b.el?.setAttribute('aria-expanded', b.i === i ? 'true' : 'false');
    kick();
  }
  function release() {
    if (act < 0 || dir < 0) return; dir = -1; wordsOn = false; viaKey ||= root.contains(document.activeElement) && document.activeElement !== document.body && document.activeElement.matches(':focus-visible');
    root.classList.remove('is-words'); root.classList.add('is-out');
    if (calm()) { T = 0; finish(); draw(); return; }
    shelf.inert = false; kick();
  }
  function arrive() {
    root.classList.add('is-open'); shelf.inert = true; closeBtn.hidden = false; fill(act);
    root.classList.add('is-words'); wordsOn = true; for (const b of S) b.el?.setAttribute('aria-expanded', b.i === act ? 'true' : 'false'); if (viaKey) wBack.focus({ preventScroll: true });
  }
  function finish() {
    const a = act; if (tearing) { tearing = false; for (const sd of S[a].sides) for (const pr of sd.pairs) pr.prog = 1; }
    act = -1; dir = 0; T = 0; vel = 0; closedAt = nowS; shelf.inert = false; closeBtn.hidden = true; root.classList.remove('is-open', 'is-words', 'is-out'); for (const b of S) b.el?.setAttribute('aria-expanded', 'false');
    if (viaKey && S[a]?.el) S[a].el.focus({ preventScroll: true }); viaKey = false;
  }
  function fill(i) {
    const s = S[i], b = bandsOf(i), c = wordInk(i).map((v) => toSrgb(v * 0.55)), st = root.style;
    wTitle.textContent = s.title || `Stamp ${i + 1}`; wBody.textContent = s.text; wLink.textContent = s.action; wLink.hidden = !s.action;
    st.setProperty('--ink-w', `rgb(${c.join(' ')})`); st.setProperty('--mar', `${b.mar}px`); st.setProperty('--rim', `${INSET}px`); st.setProperty('--tfs', `${b.fs}px`); st.setProperty('--xfs', `${b.xf}px`);
    root.classList.toggle('is-compact', b.compact);
  }
  function step(dt) {
    let busy = tasks.length > 0;
    if (tearing) {
      tearT += dt / 0.11; busy = true; const s = S[act];
      for (let k = 0; k < 4; k++) { const f = clamp((tearT - 0.2 * k) / 0.55, 0, 1); for (const pr of s.sides[k].pairs) pr.prog = Math.max(pr.prog, f); }
      if (tearT >= 0.55 && joltAt < nowS - 1) { joltAt = nowS; joltAmp = 3.8; }
      if (tearT >= 1.2) tearing = false;
    }
    if (act >= 0) {
      const goal = dir > 0 ? 1 : 0, tv = dir / (dir > 0 ? DUR_OPEN : DUR_BACK);
      vel += (tv - vel) * (1 - Math.exp(-dt * 16)); T += vel * dt;
      if (dir > 0 && T >= 1) { T = 1; vel = 0; if (landedAt < 0) { landedAt = nowS; joltAt = nowS; joltAmp = 1.8; } if (!wordsOn && nowS - landedAt > 0.1) arrive(); }
      if (dir < 0 && T <= 0) { T = 0; finish(); }
      busy = busy || T !== goal || (dir > 0 && nowS - landedAt < 0.5) || !wordsOn && dir > 0;
    }
    if (nowS - joltAt < 0.5 || nowS - closedAt < 0.5) busy = true;
    for (const s of S) { const d = s.hoverT - s.hover; if (Math.abs(d) > 0.003) { s.hover += d * (1 - Math.exp(-dt * 14)); busy = true; } else s.hover = s.hoverT; }
    if (entStart !== null && !calm() && plan0 && nowS - entStart < 0.075 * (S.length + 1) + 0.9) busy = true;
    return busy;
  }
  function frame(ts) {
    raf = 0; if (dead) return; nowS = ts / 1000; const dt = Math.min(0.05, last ? nowS - last : 0.016); last = nowS;
    let busy = false;
    if (tasks.length) { const t0 = performance.now(); const budget = performance.now() - born < 3000 ? 45 : 6; while (tasks.length && performance.now() - t0 < budget) tasks.shift()(); }
    busy = step(dt); draw();
    if ((busy || tasks.length) && visible) raf = requestAnimationFrame(frame); else last = 0;
  }
  function kick() { if (!raf && !dead && visible && begun) raf = requestAnimationFrame(frame); }

  function layout() {
    const q = getComputedStyle(root), w = Math.round(parseFloat(q.width)), h = Math.round(parseFloat(q.height)); if (!(w > 1 && h > 1)) return false;
    const changed = w !== W || h !== H; W = w; H = h; return changed;
  }
  function begin() {
    if (begun || dead) return; if (!layout()) return;
    try { setupGL(); } catch (e) { gl = null; root.dataset.fail = String(e.message).slice(0, 300); }
    nowS = performance.now() / 1000; readColors(); build(); if (gl) { blank = tex(gl.RG8, 1, 1, gl.RG, new Uint8Array([90, 128]), false); blankR = tex(gl.R8, 1, 1, gl.RED, new Uint8Array([0]), false); }
    plan(); placeButtons(); if (!gl) { goFlat(); begun = true; return; }
    sizeCanvas(); begun = true; draw();
    const fonts = document.fonts;
    if (fonts?.load) Promise.all([fonts.load('800 100px "Big Shoulders"'), fonts.load('700 40px "Big Shoulders"'), fonts.load('400 16px "Schibsted Grotesk"')]).then(queuePlates, queuePlates); else queuePlates();
    if (fonts) on(fonts, 'loadingdone', queuePlates);
    kick();
  }
  const size = new ResizeObserver(() => {
    if (!begun) { begin(); return; }
    if (!layout()) return; for (const s of S) s.band = null; plan(); placeButtons(); if (gl) { sizeCanvas(); if (act >= 0 && wordsOn) fill(act); draw(); }
  });
  const sight = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { if (begun && entStart === null) { entStart = performance.now() / 1000; nowS = entStart; } draw(); kick(); } });
  on(closeBtn, 'click', () => release()); on(wBack, 'click', () => release()); on(wLink, 'click', (e) => e.preventDefault());
  on(document, 'keydown', (e) => { if (e.key === 'Escape' && act >= 0) { viaKey = true; release(); } });
  size.observe(root); sight.observe(root);
  if (!o.stamps) o.stamps = '1 | Stamp | A sample stamp. | | 1974';

  return {
    update(next) {
      const was = o; o = { ...o, ...next }; if (!begun || dead) return; readColors();
      if (next.stamps !== undefined && next.stamps !== was.stamps) { const a = act; if (a >= 0) { act = -1; dir = 0; T = 0; finish(); } torn = new Set(); build(); plan(); placeButtons(); queuePlates(); }
      draw(); kick();
    },
    replay() { if (!begun || dead) return; if (act >= 0) { T = 0; finish(); } for (const s of S) { s.hover = s.hoverT = 0; } entStart = performance.now() / 1000; nowS = entStart; draw(); kick(); },
    destroy() {
      dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf);
      if (gl) { for (const s of S) { if (s.tone.tex) gl.deleteTexture(s.tone.tex); if (s.plate.tex) gl.deleteTexture(s.plate.tex); } for (const t of [shTex, markTex, blank, blankR]) if (t) gl.deleteTexture(t); gl.deleteFramebuffer(fbo); for (const k in P) gl.deleteProgram(P[k].g); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      canvas.replaceWith(canvas.cloneNode(false)); shelf.textContent = ''; probe.remove(); closeBtn.hidden = true; shelf.inert = false;
      root.classList.remove('is-flat', 'is-open', 'is-words', 'is-out', 'is-compact'); for (const k of ['--mar', '--rim', '--ink-w', '--tfs', '--xfs']) root.style.removeProperty(k); delete root.dataset.fail; wTitle.textContent = ''; wBody.textContent = ''; wLink.textContent = '';
    },
  };
}
