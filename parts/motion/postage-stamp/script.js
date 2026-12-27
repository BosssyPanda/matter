// A block of engraved postage stamps on a black album page. The lines of every picture are computed in the shader at the size they are seen (width follows the tone, lines bend with the shape, a finer second direction in the darks, split in two when the stamp has doubled), the teeth are a real perforation, and one stamp grows from its place until its teeth run along the box.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const sm = (t) => t * t * (3 - 2 * t), smoother = (t) => t * t * t * (t * (6 * t - 15) + 10), outCubic = (t) => 1 - (1 - t) ** 3;
const DUR_OPEN = 1.0, DUR_BACK = 0.66, INSET = 5, PLATE_W = 512, PLATE_H = 192;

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
// The outline of one stamp: a rectangle whose four sides are a line of holes. A side that is still joined to a neighbour reaches a hair over the line,
// a side that has been torn ends in torn tooth tips (complementary on the two stamps that were one: same seed, opposite sign).
const SIL = `
uniform vec4 u_view, u_geo, u_a, u_tear, u_amp, u_seed, u_sgn, u_tt;
float prof(int s, float t, float L, float pitch, float n, float rr, float joinE) {
  float tp = (t + L) / pitch, k = clamp(floor(tp), 0., n - 1.), f = (k + .5) / n;
  float w = clamp((u_tear[s] * (1. + 1. / n) - f) * n * .7, 0., 1.), seed = u_seed[s], u = clamp(tp - k, 0., 1.);
  float b = (h11(k * 7.31 + seed * 13.7) - .42) * 1.05 * rr;
  float dome = -.55 * rr * pow(abs(2. * u - 1.), 3.);
  float fib = (n1(t * .9 + seed * 5.) - .5) * .36 * rr + (n1(t * 2.7 + seed * 3.) - .5) * .12 * rr;
  return mix(joinE, (b + dome + fib) * u_amp[s] * u_sgn[s], joinE > 100. ? step(.0001, w) : w);
}
float sil(vec2 p, float joinE) {
  vec2 h = u_geo.zw; float nx = u_tt.x, ny = u_tt.y, rr = u_tt.z, px = 2. * h.x / nx, py = 2. * h.y / ny;
  float jy = joinE > 100. ? 2. * h.y : joinE, jx = joinE > 100. ? 2. * h.x : joinE;
  float d = max(max((-h.y - p.y) - prof(0, p.x, h.x, px, nx, rr, jy), (p.x - h.x) - prof(1, p.y, h.y, py, ny, rr, jx)),
                max((p.y - h.y) - prof(2, p.x, h.x, px, nx, rr, jy), (-h.x - p.x) - prof(3, p.y, h.y, py, ny, rr, jx)));
  float kx = clamp(floor((p.x + h.x) / px + .5), 0., nx), ky = clamp(floor((p.y + h.y) / py + .5), 0., ny);
  float cx = -h.x + kx * px, cy = -h.y + ky * py;
  float hole = min(min(length(vec2(p.x - cx, p.y + h.y)), length(vec2(p.x - cx, p.y - h.y))), min(length(vec2(p.x + h.x, p.y - cy)), length(vec2(p.x - h.x, p.y - cy)))) - rr;
  return max(d, -hole);
}`;

const SHADOW = `#version 300 es
precision highp float; precision highp int;
in vec2 v_p; in vec2 v_w; out vec4 o;
${NOISE}${SIL}
void main() {
  vec2 p = v_p; float lift = u_a.w, sc = pow(max(u_a.z, 1.), .65);
  vec2 w1 = vec2(.7, .95) * (1. + 3.4 * lift) * sc, w2 = vec2(3.4, 5.4) * (1. + 5. * lift) * sc;
  vec2 l1 = vec2(u_a.x * w1.x + u_a.y * w1.y, -u_a.y * w1.x + u_a.x * w1.y), l2 = vec2(u_a.x * w2.x + u_a.y * w2.y, -u_a.y * w2.x + u_a.x * w2.y);
  float d1 = sil(p - l1, 400.), d2 = sil(p - l2, 400.), d0 = sil(p, 400.);
  float s1 = (1.1 + 3.5 * lift) * sc, s2 = (6. + 22. * lift) * sc, s3 = 15. * sc;
  float v1 = .66 * (1. - smoothstep(-s1, 1.9 * s1, d1)), v2 = .36 * (1. - smoothstep(-s2, 2.3 * s2, d2)), v3 = .24 * (1. - smoothstep(-s3, 1.7 * s3, d0));
  o = vec4(1. - (1. - v1) * (1. - v2) * (1. - v3), 0., 0., 0.);
}`;

const ALBUM = `#version 300 es
precision highp float; precision highp int;
out vec4 o;
uniform vec4 u_view, u_lamp; uniform vec3 u_card; uniform sampler2D u_sh;
${NOISE}
void main() {
  vec2 fc = gl_FragCoord.xy, P = vec2(fc.x, u_view.y * u_view.z - fc.y) / u_view.z;
  vec2 dl = P - u_lamp.xy; float spot = exp(-dot(dl, dl) / (u_lamp.z * u_lamp.z));
  float sh = texelFetch(u_sh, ivec2(fc), 0).r;
  vec3 card = u_card * (.46 + .85 * spot) * (1. + (n2(P * .55) - .5) * .16 + (n2(P * 1.9) - .5) * .12 + (h21(floor(fc)) - .5) * .18);
  card += (u_card * .7 + .004) * .9 * pow(spot, 1.7);
  // light and shade die away to exactly the colour of the page in the last 60 px of every side
  float edge = smoothstep(0., 60., min(min(P.x, u_view.x - P.x), min(P.y, u_view.y - P.y)));
  card = mix(u_card, card, edge);
  card *= 1. - .78 * sh;
  o = vec4(toS(card) + (h21(fc + 7.) - .5) / 255. * edge, 1.);
}`;

const STAMP = `#version 300 es
precision highp float; precision highp int;
in vec2 v_p; in vec2 v_w; out vec4 o;
uniform vec4 u_pic, u_ln, u_pm, u_lamp, u_pl; uniform vec3 u_ink1, u_ink2, u_paper; uniform float u_id;
uniform sampler2D u_tone, u_plate, u_mark;
${NOISE}${SIL}
float glyph(float v) { float w = max(fwidth(v) * .8, .008); return smoothstep(.5 - w, .5 + w, v); }
// one family of engraved lines. ph: phase (one per line), pxp: pitch in css px, w: wanted width in css px. A line narrower than 2.2 device px is drawn that wide and fainter (it would shimmer).
float lineset(float ph, float pxp, float w, float z, float aa) {
  float u = (fract(ph + .5) - .5) * pxp, wmin = 2.2 / z, wd = max(w, wmin);
  return clamp((.5 * wd - abs(u)) / aa + .5, 0., 1.) * min(1., w / wmin);
}
// The engraving of one direction. dq: distance along the normal of the lines (content units), c: ink wanted here, cs: the same, blurred (it chooses the line distance, so that two distances
// are never switched over a sharp edge: the two nested sets of lines are cross-faded, the finer set carries half the width, so the ink stays the same).
float engr(float dq, float warp, float c, float cs, float Pb, float z) {
  float s = u_a.z, need = max(Pb, 2.2 / z / max(cs, .02)), x = clamp(log2(Pb * s / need), -3., 6.), j = floor(x), f = smoothstep(0., 1., fract(x)), Po = Pb / exp2(j), pa = Po * s, ph = (dq + warp) / Po, aa = max(fwidth(dq + warp) * s, .5 / z);
  return mix(lineset(ph, pa, c * pa, z, aa), lineset(ph * 2., pa * .5, c * pa * .5, z, aa), f);
}
// distance (plate pixels) from a point of one cell of the plate to its letters; beyond the cell the distance goes on growing
float plateDist(vec2 c, float x0, float xw, vec2 ppx) {
  vec2 cc = clamp(c, 0., 1.);
  return (.5 - texture(u_plate, vec2(x0 + cc.x * xw, cc.y)).r) * 64. + length((c - cc) * ppx);
}
void main() {
  vec2 p = v_p; float s = u_a.z, z = u_view.z, P = u_view.w;
  float d = sil(p, .9);
  float cov = clamp(.5 - d / max(fwidth(d), 1e-3), 0., 1.);
  vec2 h = u_geo.zw, q = p / s;
  float mar = u_tt.w, bz = u_pic.w;
  vec2 lo = vec2(-h.x + mar, -h.y + mar), hi = vec2(h.x - mar, h.y - mar - bz), ctr = .5 * (lo + hi), hs = max(.5 * (hi - lo), vec2(2.));
  vec2 dq = abs(p - ctr) - hs;
  float dpic = max(dq.x, dq.y), fp = max(fwidth(dpic), 1e-3), inPic = clamp(.5 - dpic / fp, 0., 1.);
  // which part of the photograph shows (cover, focus point kept inside)
  float asp = u_pic.x, sc = 2. * max(hs.x / asp, hs.y);
  vec2 hh = hs / sc, c0 = clamp(vec2(asp, 1.) * u_pic.yz, hh, vec2(asp, 1.) - hh);
  vec2 uv = clamp((c0 + (p - ctr) / sc) / vec2(asp, 1.), 0., 1.);
  vec2 T = texture(u_tone, uv).rg;
  float band = .24 * smoothstep(.2, 1., (p.y - ctr.y) / hs.y), tone = clamp(max(T.r, .07) + band, 0., 1.);
  // value and word, reversed out of the picture
  float ins = u_pl.z * pow(s, .9), F = u_pl.x * s, Wd = u_pl.y * s, Hd = Wd * .6;
  vec2 fu = (p - vec2(hi.x - ins - F, hi.y - ins - F)) / F, wu = (p - vec2(lo.x + ins, hi.y - ins - Hd)) / vec2(Wd, Hd);
  float fin = step(0., fu.x) * step(fu.x, 1.) * step(0., fu.y) * step(fu.y, 1.), win = step(0., wu.x) * step(wu.x, 1.) * step(0., wu.y) * step(wu.y, 1.);
  float letters = max(glyph(texture(u_plate, vec2(fu.x * .375, fu.y)).r) * fin, glyph(texture(u_plate, vec2(.375 + wu.x * .625, wu.y)).r) * win);
  // behind every word and value the engraving closes into solid ink, in a soft patch a little larger than the letters
  float pat = (1. - smoothstep(7., 30., min(plateDist(fu, 0., .375, vec2(192.)), plateDist(wu, .375, .625, vec2(320., 192.))))) * inPic;
  float tsel = clamp(max(u_ln.z + T.g * u_ln.w, .07) + band, 0., 1.), tone2 = smoothstep(.48, .95, mix(tone, 1., pat)) * .80, tsel2 = smoothstep(.48, .95, mix(tsel, 1., pat)) * .80;
  float ct = mix(clamp(pow(tone, .92) * 1.04, 0., 1.) * smoothstep(.02, .07, tone), 1., pat), cts = mix(clamp(pow(tsel, .92) * 1.04, 0., 1.), 1., pat);
  float a1 = u_ln.x, a2 = a1 + 1.02, warp = u_ln.y * P * (T.g - .5), d1 = dot(q, vec2(-sin(a1), cos(a1))), d2 = dot(q, vec2(-sin(a2), cos(a2)));
  float c1 = engr(d1, warp, ct, cts, P, z), c1s = engr(d1 + .7 * z * dot(vec2(-.7071), vec2(dFdx(d1), -dFdy(d1))), warp, ct, cts, P, z);
  float cov1 = mix(c1, 1., smoothstep(.80, .93, ct));
  float cov2 = engr(d2, warp * .6, tone2, tsel2, .72 * P, z) * step(.001, tone2);
  float vis = inPic * (1. - letters), k1 = cov1 * vis, k2 = cov2 * vis * (1. - k1 * .6);
  float gapK = .26 * mar, wk = max(pow(s, .55), 1.5 / z), kl = clamp((.5 * wk - abs(dpic - gapK)) / fp + .5, 0., 1.) * (1. - inPic);
  // paper
  float gp1 = n2(q * .42 + u_id), g2 = n2(q * 1.7 + 9.), fib = n2(vec2(q.x * .9 + q.y * .35, q.y * 2.2 - q.x * .3) + u_id * 3.), g3 = h21(floor(v_w * z));
  vec3 col = u_paper * (1. + (gp1 - .5) * .05 + (g2 - .5) * .035 + (fib - .5) * .035 + (g3 - .5) * .016);
  col = mix(col, u_ink1 * (.86 + .26 * g2), clamp(k1 * .97, 0., 1.));
  col = mix(col, u_ink2, clamp(k2 * .94, 0., 1.));
  col = mix(col, u_ink2, kl * .96);
  col *= 1. + .30 * (c1 - c1s) * vis;
  // the postmark, in the stamp's own frame (so it is cut in two when the stamps part)
  if (u_pm.w > .5) {
    vec2 rl = q - u_pm.xy; float r = u_pm.z, ca = cos(.2), sa = sin(.2);
    vec2 rr = vec2(ca * rl.x + sa * rl.y, -sa * rl.x + ca * rl.y);
    float len = length(rr), aa = max(fwidth(len), 1e-3);
    float ring = clamp((.85 - abs(len - r)) / aa + .5, 0., 1.), ring2 = clamp((.45 - abs(len - (r - 3.))) / aa + .5, 0., 1.), ring3 = clamp((.7 - abs(len - r * .56)) / aa + .5, 0., 1.);
    vec2 mu = rr / (2. * r * 1.04) + .5;
    float txt = glyph(texture(u_mark, mu).r) * step(abs(rr.x), r * 1.04) * step(abs(rr.y), r * 1.04);
    float waves = 0., ay = max(fwidth(rr.y), 1e-3);
    for (int i = 0; i < 4; i++) {
      float yc = (float(i) - 1.5) * 5.4 + 2.7 * sin(rr.x * .23 + float(i) * .9);
      waves = max(waves, clamp((.8 - abs(rr.y - yc)) / ay + .5, 0., 1.));
    }
    waves *= step(r * .97, rr.x) * (1. - smoothstep(r + 100., r + 118., rr.x));
    float rag = smoothstep(.12, .5, n2(q * 1.3 + 3.) * .7 + n2(q * 4.1) * .3);
    float pk = max(max(max(ring, ring2), max(ring3, txt)), waves) * mix(.5, 1., rag) * .93;
    col = mix(col, vec3(.014, .012, .011), pk);
  }
  // light: one lamp at the upper left, falling off across the page, flat when the stamp fills the box
  vec2 dl = v_w - u_lamp.xy; float spot = exp(-dot(dl, dl) / (u_lamp.z * u_lamp.z));
  float Lt = mix(.58 + .54 * spot, 1.02, u_lamp.w);
  vec2 gn = normalize(vec2(dFdx(d), -dFdy(d)) + 1e-5);
  Lt += (1. - smoothstep(0., 2.2, -d)) * .26 * dot(gn, vec2(-.7071));
  col *= Lt;
  col = mix(col, .8 + .2 * tanh(max(col - .8, 0.) * 5.), step(.8, col));
  col = toS(clamp(col, 0., 1.)) + (h21(gl_FragCoord.xy + 3.) - .5) / 255.;
  o = vec4(col * cov, cov);
}`;

// ---------------------------------------------------------------- small tools
const lin = (a) => { a /= 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4; };
const toSrgb = (v) => Math.round(255 * clamp(v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055, 0, 1));
const hex = (h) => [1, 3, 5].map((i) => lin(parseInt(h.slice(i, i + 2), 16)));
const INKS = [
  [hex('#1d4f86'), hex('#0c1d36')], [hex('#11603d'), hex('#0e2217')], [hex('#7a4a22'), hex('#2a190b')], [hex('#612f52'), hex('#26111f')], [hex('#c4501a'), hex('#4c1c0a')], [hex('#8b1a22'), hex('#2a1214')],
];
const ANGLES = [-0.2, 0.52, 0.1, -0.5, 0.36, 0.76, -0.08, 0.28, -0.36];

function parseList(text) {
  const rows = String(text || '').split(/;|\n/).map((r) => r.trim()).filter(Boolean).slice(0, 9);
  const clean = (v) => String(v || '').replace(/\{[\w-]+\}/g, '').trim();
  return rows.map((r, i) => { const f = r.split('|').map(clean); return { value: f[0] || String(5 * (i + 1)), title: f[1] || '', text: f[2] || '', action: f[3] || '' }; });
}

// squared distances (Felzenszwalb): the same method as tiny-sdf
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
// the photograph, reduced to what an engraver sees: tone (1 = darkest ink) and a blurred height that bends the lines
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
  const canvas0 = find('sheet'), shelf = find('shelf'), closeBtn = find('close'), words = find('words'), wTitle = find('title'), wText = find('text'), wLink = find('link'), wBack = find('back'), firstImg = find('first');
  let canvas = canvas0, gl = null, W = 0, H = 0, Z = 1, begun = false, dead = false, flat = false, raf = 0, last = 0, visible = true, nowS = 0;
  let S = [], rest = [], plan0 = null, P = {}, fbo = null, shTex = null, markTex = null, colors = { ground: [0.006, 0.006, 0.006], one: INKS[5][0], two: INKS[5][1] };
  let act = -1, dir = 0, T = 0, vel = 0, tearing = false, tearT = 0, joltAt = -9, joltAmp = 0, landedAt = -9, wordsOn = false, closedAt = -9, entStart = null, viaKey = false, tasks = [];
  const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'; root.append(probe);
  const dyer = document.createElement('canvas'); dyer.width = dyer.height = 1; const dx = dyer.getContext('2d', { willReadFrequently: true });

  function cssColor(name, plain) { probe.style.color = ''; dx.clearRect(0, 0, 1, 1); dx.fillStyle = plain; probe.style.color = `var(${name})`; dx.fillStyle = getComputedStyle(probe).color || plain; dx.fillRect(0, 0, 1, 1); return [...dx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(lin); }
  function readColors() {
    const lim = (c) => { const y = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2], k = y > 0.2 ? (0.2 / y) ** 0.7 : 1; return c.map((v) => v * k); };
    colors = { ground: cssColor('--ground', '#131313'), one: lim(cssColor('--one', '#94191f')), two: lim(cssColor('--two', '#2a1316')) };
  }
  const inkOf = (i) => (i === 0 ? colors.one : INKS[(i - 1) % INKS.length][0]);
  const ink2Of = (i) => (i === 0 ? colors.two : i % 2 === 0 ? INKS[(i - 1) % INKS.length][1] : inkOf(i).map((v) => v * 0.3));

  // ------------------------------------------------------------ stamps and their pictures
  function build() {
    const list = parseList(o.stamps), sets = [...root.querySelectorAll('.mt-postage-stamp__set img')];
    for (const s of S) { for (const k of ['tone', 'plate']) if (s[k]?.tex && gl) gl.deleteTexture(s[k].tex); s.el?.remove(); }
    S = list.map((l, i) => {
      const img = i === 0 ? firstImg : sets[(i - 1) % Math.max(1, sets.length)], [fx, fy] = (img?.dataset.focus || '0.5,0.5').split(',').map(Number);
      return { ...l, i, img, fx: fx || 0.5, fy: fy || 0.5, tone: { tex: null, asp: 1, hmin: 0.4, hr: 0.2 }, plate: { tex: null }, ang: ANGLES[i % ANGLES.length], tear: [1, 1, 1, 1], amp: [1, 1, 1, 1], seed: [0, 0, 0, 0].map((_, k) => i * 5.37 + k * 1.91 + 3), sg: [1, 1, 1, 1], join: [-1, -1, -1, -1], hover: 0, hoverT: 0, detached: false, el: null };
    });
    shelf.textContent = '';
    for (const s of S) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-postage-stamp__stamp'; b.dataset.i = s.i; b.setAttribute('aria-expanded', 'false');
      b.setAttribute('aria-label', `${s.title || `Stamp ${s.i + 1}`}, value ${s.value}`);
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
  const queuePlates = () => { if (!gl || dead) return; for (const s of S) tasks.push(() => uploadPlate(s)); tasks.push(() => { uploadMark(); draw(); }); kick(); };
  function tex(fmt, w, h, format, data, linear, type) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, format, type || gl.UNSIGNED_BYTE, data);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  }
  const FAM = '"Big Shoulders", sans-serif';
  function plateCanvas(text, word) {
    const c = document.createElement('canvas'); c.width = PLATE_W; c.height = PLATE_H; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#fff'; x.textBaseline = 'alphabetic';
    let fs = 150; x.font = `800 ${fs}px ${FAM}`; const wv = x.measureText(text.value).width; if (wv > 150) { fs = (fs * 150) / wv; x.font = `800 ${fs}px ${FAM}`; }
    x.textAlign = 'right'; x.fillText(text.value, 192 - 16, 192 - 24);
    const t = (word || '').toUpperCase(); let size = 40; const track = (sz) => sz * 0.17; const wide = (sz) => { x.font = `700 ${sz}px ${FAM}`; let w = 0; for (const ch of t) w += x.measureText(ch).width + track(sz); return w; };
    let txt = t; while (size > 20 && wide(size) > 296) size -= 1; while (txt.length > 2 && wide(size) > 296) txt = `${txt.slice(0, -2)}…`;
    x.font = `700 ${size}px ${FAM}`; x.textAlign = 'left'; let px = 192 + 12; for (const ch of txt) { x.fillText(ch, px, 192 - 24); px += x.measureText(ch).width + track(size); }
    return c;
  }
  function uploadPlate(s) {
    if (!gl) return; const c = plateCanvas(s, s.title), a = c.getContext('2d').getImageData(0, 0, PLATE_W, PLATE_H).data, al = new Uint8Array(PLATE_W * PLATE_H);
    for (let i = 0; i < al.length; i++) al[i] = a[i * 4 + 3];
    const cell = (x0, w) => { const a = new Uint8Array(w * PLATE_H); for (let y = 0; y < PLATE_H; y++) for (let x = 0; x < w; x++) a[y * w + x] = al[y * PLATE_W + x0 + x]; return sdfOf(a, w, PLATE_H, 32); }, f = cell(0, 192), t = cell(192, PLATE_W - 192), sd = new Uint8Array(PLATE_W * PLATE_H);
    for (let y = 0; y < PLATE_H; y++) { sd.set(f.subarray(y * 192, y * 192 + 192), y * PLATE_W); sd.set(t.subarray(y * (PLATE_W - 192), (y + 1) * (PLATE_W - 192)), y * PLATE_W + 192); }
    if (s.plate.tex) gl.deleteTexture(s.plate.tex); s.plate.tex = tex(gl.R8, PLATE_W, PLATE_H, gl.RED, sd, true);
  }
  function uploadMark() {
    if (!gl) return; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.textBaseline = 'alphabetic'; x.font = `700 21px ${FAM}`;
    const unit = `${(S[0]?.title || '').toUpperCase().replace(/\s+/g, ' ').trim().slice(0, 16)} · `, R = 97, w1 = [...unit].reduce((q, ch) => q + x.measureText(ch).width, 0), ring = [...unit.repeat(Math.max(1, Math.round((2 * Math.PI * R) / w1)))], ws = ring.map((ch) => x.measureText(ch).width), extra = (2 * Math.PI * R - ws.reduce((a, b) => a + b, 0)) / ring.length; let a = -Math.PI / 2;
    ring.forEach((ch, k) => { const adv = (ws[k] + extra) / R; x.save(); x.translate(n / 2, n / 2); x.rotate(a + adv / 2 + Math.PI / 2); x.fillText(ch, -ws[k] / 2, -R); x.restore(); a += adv; });
    x.textAlign = 'center'; x.font = `800 24px ${FAM}`; x.fillText('00 · 00 · 00', n / 2, n / 2 + 8);
    const d = x.getImageData(0, 0, n, n).data, al = new Uint8Array(n * n); for (let i = 0; i < al.length; i++) al[i] = d[i * 4 + 3];
    if (markTex) gl.deleteTexture(markTex); markTex = tex(gl.R8, n, n, gl.RED, sdfOf(al, n, n, 6), true);
  }

  // ------------------------------------------------------------ layout
  function plan() {
    const n = S.length, tiny = W < 200 || H < 150, ar = tiny ? 1.1 : clamp((W / H) * 0.8, 0.85, 1.25), wide = W >= H * 0.95, availW = W * 0.92, availH = H * 0.92;
    let best = null; const cap = 1.15 * Math.max(0.1667 * W, 0.28 * H);
    for (const [c, r] of tiny ? [[1, 1]] : [[3, 2], [4, 2], [3, 1], [4, 1], [2, 2], [3, 3], [2, 3], [2, 1], [1, 2], [1, 1]]) {
      if (!tiny && c * r > n - 1 && n > 1) continue;
      const w0 = tiny ? Math.min(W * 0.8, H * 0.8 * ar) : wide ? Math.min(availW / (c + 1.1), (availH * ar) / (r + 0.3), cap) : Math.min(availW / (c + 0.35), (availH * ar) / (r + 1.2), cap);
      const score = w0 * (0.7 + (0.3 * c * r) / 6); if (!best || score > best.score) best = { c, r, w0, score };
    }
    const { c, r, w0 } = best, h0 = w0 / ar, withTorn = !tiny && n > c * r, cnt = Math.min(n, c * r), bw = c * w0, bh = r * h0, th = 0.025, ct = Math.cos(th), st = Math.sin(th);
    let bx, by, tx = 0, ty = 0;
    if (wide) { const uw = bw + (withTorn ? 1.07 * w0 : 0); bx = (W - uw) / 2 + bw / 2; by = H / 2 - (withTorn ? 0.0375 * h0 : 0); tx = bx + bw / 2 + 0.45 * w0; ty = by + bh * 0.2; }
    else { const uh = bh + (withTorn ? 1.1 * h0 : 0); bx = W / 2 - (withTorn ? 0.08 * w0 : 0); by = (H - uh) / 2 + bh / 2; tx = bx + bw / 2 - 0.55 * w0; ty = by + bh / 2 + 0.62 * h0; }
    const pitch = 10.4 * Math.sqrt(clamp(w0 / 240, 0.55, 1)), nx = Math.max(5, Math.round(w0 / pitch)), ny = Math.max(4, Math.round(h0 / pitch)), m0 = 0.075 * w0, pw = w0 - 2 * m0, ph = h0 - 2 * m0;
    rest = []; const pmCol = c >= 3 ? 1 : 0;
    for (let k = 0; k < cnt; k++) {
      const i = k % c, j = Math.floor(k / c), gx = (i - (c - 1) / 2) * w0, gy = (j - (r - 1) / 2) * h0;
      rest[k] = { cx: bx + ct * gx - st * gy, cy: by + st * gx + ct * gy, hx: w0 / 2, hy: h0 / 2, rot: th, gx, gy, col: i, row: j };
    }
    if (withTorn) rest[cnt] = { cx: tx, cy: ty, hx: w0 / 2, hy: h0 / 2, rot: -0.34, gx: 0, gy: 0, col: -1, row: -1 };
    plan0 = { c, r, w0, h0, nx, ny, m0, withTorn, cnt, Fq: 0.4 * ph, Wq: 0.56 * pw, insq: 0.05 * ph, pmr: Math.min(0.27 * w0, 0.36 * h0), pmx: tiny ? 0.25 * w0 : c > 1 ? (pmCol - (c - 1) / 2) * w0 + w0 / 2 - 0.06 * w0 : 0.25 * w0, pmy: -(r - 1) / 2 * h0 - 0.1 * h0 };
    // neighbours, seeds and which sides are still joined
    for (let k = 0; k < rest.length; k++) {
      const s = S[k]; s.join = [-1, -1, -1, -1]; s.tear = [1, 1, 1, 1]; s.amp = k === cnt && withTorn ? [1.15, 1.15, 1.15, 1.15] : [0.5, 0.5, 0.5, 0.5]; s.sg = [1, 1, 1, 1]; s.seed = [0, 1, 2, 3].map((q) => k * 5.37 + q * 1.91 + 3); s.detached = withTorn && k === cnt;
      if (k >= cnt) continue; const { col, row } = rest[k];
      for (const [side, dc, dr] of [[0, 0, -1], [1, 1, 0], [2, 0, 1], [3, -1, 0]]) {
        const nc = col + dc, nr = row + dr, nk = nr * c + nc; if (nc < 0 || nc >= c || nr < 0 || nr >= r || nk >= cnt) continue;
        s.join[side] = nk; s.tear[side] = 0; s.amp[side] = 1; const id = Math.min(k, nk) * 17 + Math.max(k, nk) + 40; s.seed[side] = id; s.sg[side] = k < nk ? 1 : -1;
      }
    }
  }

  function placeButtons() {
    for (const s of S) { const r = rest[s.i]; if (!s.el) continue; if (!r) { s.el.hidden = true; continue; } s.el.hidden = false; Object.assign(s.el.style, { left: `${r.cx - r.hx}px`, top: `${r.cy - r.hy}px`, width: `${2 * r.hx}px`, height: `${2 * r.hy}px`, transform: `rotate(${r.rot}rad)` }); s.el.tabIndex = 0; }
  }
  function arrow(e, i) {
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; if (!d || act >= 0) return;
    let best = -1, bc = 1e9; const a = rest[i];
    for (let j = 0; j < rest.length; j++) { if (j === i || !rest[j]) continue; const vx = rest[j].cx - a.cx, vy = rest[j].cy - a.cy, along = vx * d[0] + vy * d[1], across = Math.abs(vx * d[1] - vy * d[0]); if (along <= 1) continue; const cost = along + 2 * across; if (cost < bc) { bc = cost; best = j; } }
    if (best >= 0) { e.preventDefault(); S[best].el.focus(); }
  }

  // ------------------------------------------------------------ geometry of the moment
  const ent = (i) => {
    if (calm() || !begun) return 0; if (entStart === null) return 1.15;
    const t = (nowS - entStart - (i === plan0.cnt && plan0.withTorn ? plan0.cnt * 0.075 + 0.14 : i * 0.075)) / 0.6; return t >= 1 ? 0 : t < 0 ? 1.15 : 1.15 * (1 - t * t);
  };
  function geoOf(i, A) {
    const r = rest[i], s = S[i], g = { cx: r.cx, cy: r.cy, hx: r.hx, hy: r.hy, rot: r.rot, s: 1, lift: s.hover * 0.24, bz: 0, fly: 0 };
    const e = ent(i); if (e > 0) { g.lift += e; g.hx *= 1 + 0.03 * e; g.hy *= 1 + 0.03 * e; g.rot += e * 0.03 * (i % 2 ? 1 : -1); g.cy -= e * 4; }
    g.cx -= s.hover * 1.4; g.cy -= s.hover * 2;
    if (i === act) {
      const t = smoother(clamp(T, 0, 1)), mv = outCubic(clamp(t * 1.3, 0, 1)), gr = sm(clamp((t - 0.05) / 0.95, 0, 1));
      g.cx = lerp(r.cx, W / 2, mv); g.cy = lerp(r.cy, H / 2, mv) - Math.sin(Math.PI * mv) * Math.min(H, 760) * 0.045;
      g.hx = lerp(r.hx, W / 2 - INSET, gr); g.hy = lerp(r.hy, H / 2 - INSET, gr);
      g.rot = lerp(r.rot, 0, mv) + Math.sin(Math.PI * t) * 0.045 * (i % 2 ? 1 : -1);
      g.lift = Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.06)), 0.85) * 1.05 + s.hover * 0.24;
      const tau = nowS - landedAt; if (landedAt > 0 && tau >= 0 && tau < 0.5 && T >= 1) { const k = Math.exp(-tau * 9) * Math.cos(tau * 26); g.hx *= 1 + 0.011 * k; g.hy *= 1 + 0.011 * k; g.lift += Math.max(0, -k) * 0.25; }
      g.bz = zoneOf() * sm(clamp((t - 0.5) / 0.5, 0, 1)); g.fly = t;
    } else if (A) {
      const a0 = rest[act], dxs = Math.abs(r.cx - a0.cx) < 0.35 * plan0.w0 ? 0 : Math.sign(r.cx - a0.cx), dys = Math.abs(r.cy - a0.cy) < 0.35 * plan0.h0 ? 0 : Math.sign(r.cy - a0.cy);
      let px = 0, py = 0, gap = 4 + (INSET + 8) * sm(clamp((smoother(clamp(T, 0, 1)) - 0.55) / 0.45, 0, 1));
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
  let lastAct = 0;
  const zoneOf = () => (H < 420 ? 0.32 * H : clamp(0.2 * H, 84, 190));
  const marOf = (s) => plan0.m0 * s ** 0.55;
  function bounds(g, pad) { const c = Math.abs(Math.cos(g.rot)), s = Math.abs(Math.sin(g.rot)), ex = g.hx * c + g.hy * s + pad, ey = g.hx * s + g.hy * c + pad; return [g.cx - ex, g.cy - ey, g.cx + ex, g.cy + ey]; }

  // ------------------------------------------------------------ gl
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
  function goFlat() { flat = true; root.classList.add('is-flat'); placeButtons(); }
  function sizeCanvas() {
    Z = clamp(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.4e6 / Math.max(1, W * H))), 0.7, 2);
    const cw = Math.max(1, Math.round(W * Z)), ch = Math.max(1, Math.round(H * Z)); canvas.width = cw; canvas.height = ch; Z = cw / W;
    if (!gl) return;
    if (shTex) gl.deleteTexture(shTex); shTex = tex(gl.R8, cw, ch, gl.RED, null, false);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shTex, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function putStamp(Pr, s, g, pad, withLook) {
    const u = Pr.u, r = rest[s.i], hole = 0.225 * Math.min((2 * g.hx) / plan0.nx, (2 * g.hy) / plan0.ny);
    gl.uniform4f(u('u_view'), W, H, Z, 3.2 * (100 / o.fine)); gl.uniform4f(u('u_geo'), g.cx, g.cy, g.hx, g.hy); gl.uniform4f(u('u_a'), Math.cos(g.rot), Math.sin(g.rot), g.s, g.lift); gl.uniform1f(u('u_pad'), pad);
    gl.uniform4fv(u('u_tear'), s.tear); gl.uniform4fv(u('u_amp'), s.amp); gl.uniform4fv(u('u_seed'), s.seed); gl.uniform4fv(u('u_sgn'), s.sg);
    gl.uniform4f(u('u_tt'), plan0.nx, plan0.ny, hole, marOf(g.s));
    if (!withLook) return;
    const ink1 = inkOf(s.i), ink2 = ink2Of(s.i), pk = o.postmark && s.i < plan0.cnt && plan0.cnt > 0 ? [plan0.pmx - r.gx, plan0.pmy - r.gy] : null, near = pk && Math.abs(pk[0]) < plan0.w0 / 2 + plan0.pmr + 112 && Math.abs(pk[1]) < plan0.h0 / 2 + plan0.pmr + 6;
    gl.uniform4f(u('u_pic'), s.tone.asp, s.fx, s.fy, g.bz); gl.uniform4f(u('u_ln'), s.ang, 5, s.tone.hmin, s.tone.hr); gl.uniform4f(u('u_pm'), near ? pk[0] : 0, near ? pk[1] : 0, plan0.pmr, near ? 1 : 0);
    gl.uniform4f(u('u_lamp'), W * 0.2, H * 0.1, Math.max(W, H) * 0.95, sm(clamp(g.fly * 1.1, 0, 1))); gl.uniform4f(u('u_pl'), plan0.Fq, plan0.Wq, plan0.insq, 0);
    gl.uniform3fv(u('u_ink1'), ink1); gl.uniform3fv(u('u_ink2'), ink2); gl.uniform3f(u('u_paper'), 0.86, 0.79, 0.62); gl.uniform1f(u('u_id'), s.i * 13.7 + 2);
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
    const u = P.album.u; gl.uniform4f(u('u_view'), W, H, Z, 0); gl.uniform4f(u('u_lamp'), W * 0.2, H * 0.1, Math.max(W, H) * 0.95, 0); gl.uniform3fv(u('u_card'), colors.ground);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, shTex); gl.uniform1i(u('u_sh'), 3); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(P.stamp.g);
    for (const i of order) { const g = G[i]; if (!on_(g, 4) || (i !== act && hidden(g))) continue; putStamp(P.stamp, S[i], g, 4, true); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.BLEND);
  }

  // ------------------------------------------------------------ the one big move
  function press(i) {
    if (act >= 0 || !rest[i] || dead) return;
    act = i; lastAct = i; dir = 1; vel = 0; wordsOn = false; landedAt = -9; closedAt = -9;
    const s = S[i];
    if (calm()) { for (const q of [s, ...s.join.filter((n) => n >= 0).map((n) => S[n])]) q.tear = q.tear.map(() => 1); s.detached = true; T = 1; landedAt = nowS || 1; arrive(); draw(); return; }
    if (!s.detached) { s.detached = true; tearing = true; tearT = 0; T = -0.11; } else T = 0;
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
    root.classList.add('is-open'); shelf.inert = true; closeBtn.hidden = false; fill(act); const g = geoOf(act); root.style.setProperty('--mar', `${marOf(g.s)}px`); root.style.setProperty('--zone', `${zoneOf()}px`); root.style.setProperty('--rim', `${INSET}px`);
    root.classList.add('is-words'); wordsOn = true; for (const b of S) b.el?.setAttribute('aria-expanded', b.i === act ? 'true' : 'false'); if (viaKey) wBack.focus({ preventScroll: true });
  }
  function finish() {
    const a = act; if (tearing) { tearing = false; for (let k = 0; k < 4; k++) { const nb = S[a].join[k]; S[a].tear[k] = 1; if (nb >= 0) S[nb].tear[(k + 2) % 4] = 1; } } act = -1; dir = 0; T = 0; vel = 0; closedAt = nowS; shelf.inert = false; closeBtn.hidden = true; root.classList.remove('is-open', 'is-words', 'is-out'); for (const b of S) b.el?.setAttribute('aria-expanded', 'false');
    if (viaKey && S[a]?.el) S[a].el.focus({ preventScroll: true }); viaKey = false;
  }
  function fill(i) {
    const s = S[i], c = inkOf(i).map((v) => toSrgb(v * 0.55)); wTitle.textContent = s.title || `Stamp ${i + 1}`; wText.textContent = s.text; wLink.textContent = s.action; wLink.hidden = !s.action;
    root.style.setProperty('--ink-w', `rgb(${c.join(' ')})`);
  }
  function step(dt) {
    let busy = tasks.length > 0;
    if (tearing) {
      tearT += dt / 0.11; busy = true; const s = S[act];
      for (let k = 0; k < 4; k++) { const f = clamp((tearT - 0.2 * k) / 0.55, 0, 1), nb = s.join[k]; if (nb >= 0) { s.tear[k] = f; S[nb].tear[(k + 2) % 4] = f; } }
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
    if (entStart !== null && !calm() && plan0 && nowS - entStart < 0.075 * (plan0.cnt + 1) + 0.9) busy = true;
    return busy;
  }
  function frame(ts) {
    raf = 0; if (dead) return; nowS = ts / 1000; const dt = Math.min(0.05, last ? nowS - last : 0.016); last = nowS;
    let busy = false;
    if (tasks.length) { const t0 = performance.now(); while (tasks.length && performance.now() - t0 < 6) tasks.shift()(); }
    busy = step(dt); draw();
    if ((busy || tasks.length) && visible) raf = requestAnimationFrame(frame); else last = 0;
  }
  function kick() { if (!raf && !dead && visible && begun) raf = requestAnimationFrame(frame); }

  // ------------------------------------------------------------ start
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
    if (fonts?.load) Promise.all([fonts.load('800 100px "Big Shoulders"'), fonts.load('700 40px "Big Shoulders"')]).then(queuePlates, queuePlates); else queuePlates();
    if (fonts) on(fonts, 'loadingdone', queuePlates);
    kick();
  }
  const size = new ResizeObserver(() => {
    if (!begun) { begin(); return; }
    if (!layout()) return; plan(); placeButtons(); if (gl) { sizeCanvas(); const g = act >= 0 ? geoOf(act) : null; if (g) { root.style.setProperty('--mar', `${marOf(g.s)}px`); root.style.setProperty('--zone', `${zoneOf()}px`); } draw(); }
  });
  const sight = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { if (begun && entStart === null) { entStart = performance.now() / 1000; nowS = entStart; } draw(); kick(); } });
  on(closeBtn, 'click', () => release()); on(wBack, 'click', () => release()); on(wLink, 'click', (e) => e.preventDefault());
  on(document, 'keydown', (e) => { if (e.key === 'Escape' && act >= 0) { viaKey = true; release(); } });
  size.observe(root); sight.observe(root);
  if (!o.stamps) o.stamps = '1 | Sample post | A sample stamp. | ';

  return {
    update(next) {
      const was = o; o = { ...o, ...next }; if (!begun || dead) return; readColors();
      if (next.stamps !== undefined && next.stamps !== was.stamps) { const a = act; if (a >= 0) { act = -1; dir = 0; T = 0; finish(); } build(); plan(); placeButtons(); queuePlates(); }
      draw(); kick();
    },
    replay() { if (!begun || dead) return; if (act >= 0) { T = 0; finish(); } for (const s of S) { s.hover = s.hoverT = 0; } entStart = performance.now() / 1000; nowS = entStart; draw(); kick(); },
    destroy() {
      dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf);
      if (gl) { for (const s of S) { if (s.tone.tex) gl.deleteTexture(s.tone.tex); if (s.plate.tex) gl.deleteTexture(s.plate.tex); } for (const t of [shTex, markTex, blank, blankR]) if (t) gl.deleteTexture(t); gl.deleteFramebuffer(fbo); for (const k in P) gl.deleteProgram(P[k].g); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      canvas.replaceWith(canvas.cloneNode(false)); shelf.textContent = ''; probe.remove(); closeBtn.hidden = true; shelf.inert = false;
      root.classList.remove('is-flat', 'is-open', 'is-words', 'is-out'); for (const k of ['--mar', '--zone', '--rim', '--ink-w']) root.style.removeProperty(k); delete root.dataset.fail; wTitle.textContent = ''; wText.textContent = ''; wLink.textContent = '';
    },
  };
}
