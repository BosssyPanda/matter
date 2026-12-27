// A picture is redrawn as a steel-plate engraving: one ink, lines only. The depth of the picture bends the lines round the form, the tone sets how thick they are,
// and the darkest parts get a second and a third set crossing the first. The frame is a guilloche computed from sine and rose curves.
// The brass glass does not enlarge a bitmap: it draws the same sheet again, closer, so every line stays a line.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const A1 = -0.2, A2 = A1 + 1.13, A3 = A1 - 0.92; // the three directions of lines, sixty degrees apart
const dirs = [A1, A2, A3].map((a) => `vec2(${(-Math.sin(a)).toFixed(5)}, ${Math.cos(a).toFixed(5)}), vec2(${Math.cos(a).toFixed(5)}, ${Math.sin(a).toFixed(5)})`);

const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D photo, depthT;
uniform vec2 box, uvA, uvB, texN, dim;
uniform float hasDepth, pitch, relief, fw, rev, amt, inv, seed, dpr;
uniform vec3 paper, ink, sig, lv;
out vec4 fragColor;
const vec3 LD = vec3(-.5, -.55, .67);
const vec2 N1 = ${dirs[0].split('), ')[0]}), T1 = ${dirs[0].split('), ')[1]};
const vec2 N2 = ${dirs[1].split('), ')[0]}), T2 = ${dirs[1].split('), ')[1]};
const vec2 N3 = ${dirs[2].split('), ')[0]}), T3 = ${dirs[2].split('), ')[1]};
const float FRONT = .24;

float h11(float n) { return fract(sin(n * 12.9898 + seed) * 43758.5453); }
float hash2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
float lum(vec3 c) { return dot(c, vec3(.299, .587, .114)); }

// ---- the paper: mottled formation, fibres in two directions, and a fine tooth that only shows when the glass is over it ----
vec3 paperAt(vec2 q, float dq) {
  float m = vnoise(q * .035 + 3.) * .5 + vnoise(q * .11 + 9.) * .3 + vnoise(q * .37 + 1.) * .2;
  float fa = vnoise(vec2(q.x * .5, q.y * .045) + 17.), fb = vnoise(vec2(q.y * .45, q.x * .04) + 31.);
  float tooth = vnoise(q * 1.35 + 5.) * smoothstep(.62, .2, dq * 1.35) + vnoise(q * 3.1) * smoothstep(.5, .12, dq * 3.1) * .6;
  float k = 1. + .07 * (m - .5) + .05 * (fa - .5) + .04 * (fb - .5) + .06 * (tooth - .35);
  return paper * k;
}

// ---- the picture as tone and height ----
struct Tn { float L; float H; vec2 g; };
Tn toneAt(vec2 q, float dq) {
  vec2 uv = q * uvA + uvB;
  float tpc = texN.x * uvA.x;
  float lodP = max(log2(max(1., pitch * .7 * tpc)), log2(max(1., dq * tpc)));
  float L = lum(textureLod(photo, uv, lodP).rgb);
  float Lb = lum(textureLod(photo, uv, lodP + 2.8).rgb);
  float e = pitch;
  vec2 du = vec2(e * uvA.x, 0.), dv = vec2(0., e * uvA.y);
  float H, Hb; vec2 g;
  if (hasDepth > .5) {
    float ld = lodP + 1.1;
    H = textureLod(depthT, uv, ld).r;
    g = vec2(textureLod(depthT, uv + du, ld).r - textureLod(depthT, uv - du, ld).r, textureLod(depthT, uv + dv, ld).r - textureLod(depthT, uv - dv, ld).r) / (2. * e);
    Hb = textureLod(depthT, uv, ld + 2.6).r;
  } else {
    float ld = lodP + 1.5;
    H = lum(textureLod(photo, uv, ld).rgb);
    g = vec2(lum(textureLod(photo, uv + du, ld).rgb) - lum(textureLod(photo, uv - du, ld).rgb), lum(textureLod(photo, uv + dv, ld).rgb) - lum(textureLod(photo, uv - dv, ld).rgb)) / (2. * e);
    Hb = lum(textureLod(photo, uv, ld + 2.6).rgb);
  }
  float rl = relief * .01;
  float la = rl * (hasDepth > .5 ? .42 : .2);
  vec3 N = normalize(vec3(-g * 75., 1.));
  float shade = (dot(N, normalize(LD)) - normalize(LD).z) * 1.6;     // the key light from the top left, low
  float cav = max(Hb - H, 0.) * 2.4;                                  // crevices go dark
  float Lt = L + (L - Lb) * .55 + la * (max(shade, 0.) * .5 + min(shade, 0.) - cav);
  return Tn(pow(clamp((Lt - lv.x) * lv.y, 0., 1.), lv.z), H, g);
}
vec3 photoRGB(vec2 q, float dq) {
  vec2 uv = q * uvA + uvB;
  float lod = log2(max(1., dq * texN.x * uvA.x));
  vec3 c = textureLod(photo, uv, lod).rgb;
  vec2 m = step(vec2(0.), uv) * step(uv, vec2(1.));
  return mix(paper, c, m.x * m.y);
}

// ---- one set of lines. phi counts lines across, psi runs along them. Thick where dark, short dashes and dots where light. ----
vec2 lineSet(float phi, float psi, float aa, float dphi, float dpsi, float w, float L, float sd, float fr) {
  float i = floor(phi + .5);
  float hh = h11(i * 1.37 + sd);
  float gr = smoothstep(0., 1., clamp((rev - fr - hh * .07) / FRONT, 0., 1.));
  w *= gr;
  float wv = max(w, aa * smoothstep(.003, .05, w));
  float Pd = 2.7;
  float hl = mix(max(.5 * L * Pd - .5 * wv, 0.), 1000., smoothstep(.85, 1., L));
  vec2 r = vec2(0.);
  for (int k = 0; k < 2; k++) {
    float ph = phi + (k == 1 ? dphi : 0.), ps = psi + (k == 1 ? dpsi : 0.);
    float u = ph - floor(ph + .5);
    float s = (fract((ps + hh * Pd * 7.) / Pd) - .5) * Pd;
    float d = length(vec2(u, max(abs(s) - hl, 0.)));
    float cv = clamp((.5 * wv - d) / aa + .5, 0., 1.) * smoothstep(.0015, .03, w);
    cv = mix(cv, min(w, 1.), smoothstep(.32, .62, aa));
    if (k == 0) r.x = cv; else r.y = cv;
  }
  return r;
}

void engrave(vec2 q, float dq, float fr, out float c0, out float c1) {
  Tn t = toneAt(q, dq);
  float x = inv > .5 ? t.L : 1. - t.L;
  float D = clamp((x - .01) / .93, 0., 1.);
  D = mix(D, D * D * (3. - 2. * D), .35) * .97;
  float R = relief * .01 * 11.;
  vec2 DL = -vec2(.7, .7) * dq * .85;
  float w1 = .04 + .76 * D, L1 = smoothstep(-.01, .085, D); w1 *= smoothstep(-.01, .03, D);
  float p1 = dot(q, N1) / pitch + R * t.H;
  vec2 gp1 = N1 / pitch + R * t.g;
  vec2 a = lineSet(p1, dot(q, T1) / pitch, max(length(gp1) * dq, 1e-3), dot(gp1, DL), dot(T1, DL) / pitch, w1, L1, 1., fr);
  float dd = clamp((D - .74) / .26, 0., 1.);
  float p2 = dot(q, N2) / pitch + R * .8 * t.H;
  vec2 gp2 = N2 / pitch + R * .8 * t.g;
  vec2 b = lineSet(p2, dot(q, T2) / pitch, max(length(gp2) * dq, 1e-3), dot(gp2, DL), dot(T2, DL) / pitch, .32 * pow(dd, .85), 1., 7., fr);
  float d3 = clamp((D - .9) / .1, 0., 1.);
  float p3 = dot(q, N3) / pitch + R * .6 * t.H;
  vec2 gp3 = N3 / pitch + R * .6 * t.g;
  vec2 c = lineSet(p3, dot(q, T3) / pitch, max(length(gp3) * dq, 1e-3), dot(gp3, DL), dot(T3, DL) / pitch, .22 * d3, 1., 13., fr);
  c0 = 1. - (1. - a.x) * (1. - b.x) * (1. - c.x);
  c1 = 1. - (1. - a.y) * (1. - b.y) * (1. - c.y);
}

// ---- the frame: a guilloche. Two braided families of sine curves run along each side and close at rosettes in the corners; the rosettes are rose curves. ----
float cov(float d, float hw, float dq) { return clamp((hw - d) / dq + .5, 0., 1.); }
float cornerSdf(vec2 v) { return (v.x >= 0. && v.y >= 0.) ? min(v.x, v.y) : length(min(v, 0.)); }
vec3 guilloche(vec2 q, float dq) {
  float W = box.x, H = box.y, f = fw;
  vec2 p = vec2(min(q.x, W - q.x), min(q.y, H - q.y));
  bool horiz = p.y < f && p.x >= f, vert = p.x < f && p.y >= f, corner = p.x < f && p.y < f;
  if (!(horiz || vert || corner)) return vec3(0.);
  float hw = max(.3, f * .0058);
  float eo = max(1.7, f * .055);
  float rules = min(min(cornerSdf(p - eo), cornerSdf(p - (f - eo))), corner || horiz || vert ? 1e3 : 1e3);
  vec2 v = p - f;
  float sq = (v.x <= 0. && v.y <= 0.) ? min(-v.x, -v.y) : length(max(v, 0.));
  rules = min(rules, sq);
  float cr = cov(rules, hw * 1.35, dq);
  float c1 = 0., c2 = 0.;
  if (corner) {
    vec2 c = p - f * .5;
    float rho = max(length(c), 1e-3), th = atan(c.y, c.x);
    float R0 = f * .295, Ar = f * .165, d1 = 1e3, d2 = 1e3;
    for (int i = 0; i < 18; i++) {
      float ph = ${TAU.toFixed(5)} * float(i) / 18.;
      float fr = R0 + Ar * sin(7. * th + ph), fp = Ar * 7. * cos(7. * th + ph);
      d1 = min(d1, abs(rho - fr) / sqrt(1. + fp * fp / (rho * rho)));
    }
    for (int i = 0; i < 12; i++) {
      float ph = ${TAU.toFixed(5)} * float(i) / 12.;
      float R2 = f * .15, A2 = f * .085;
      float fr = R2 + A2 * sin(-11. * th + ph), fp = -A2 * 11. * cos(-11. * th + ph);
      d2 = min(d2, abs(rho - fr) / sqrt(1. + fp * fp / (rho * rho)));
    }
    float ring = min(abs(rho - f * .47), abs(rho - f * .435));
    float dc = length(abs(c) - f * .5);
    float arcs = min(min(abs(dc - f * .07), abs(dc - f * .13)), abs(dc - f * .19));
    c1 = max(cov(d1, hw, dq) * smoothstep(f * .47, f * .44, rho), cov(arcs, hw, dq) * step(dc, f * .21));
    c1 = max(c1, cov(ring, hw * 1.1, dq));
    c2 = cov(d2, hw, dq) * smoothstep(f * .26, f * .22, rho);
  } else {
    float n = (vert ? p.x : p.y) - f * .5;
    float a = vert ? q.y - f : q.x - f;
    float Lb = (vert ? H : W) - 2. * f;
    float K1 = max(2., floor(Lb / (f * 1.75) + .5)), K2 = max(2., floor(Lb / (f * 2.7) + .5));
    float w1 = ${TAU.toFixed(5)} * K1 / Lb, w2 = ${TAU.toFixed(5)} * K2 / Lb;
    float d1 = 1e3, d2 = 1e3;
    for (int i = 0; i < 14; i++) {
      float ph = ${TAU.toFixed(5)} * float(i) / 14.;
      float A = f * .36, y = A * sin(w1 * a + ph), dy = A * w1 * cos(w1 * a + ph);
      d1 = min(d1, abs(n - y) / sqrt(1. + dy * dy));
    }
    for (int i = 0; i < 10; i++) {
      float ph = ${TAU.toFixed(5)} * float(i) / 10.;
      float A = f * .3, y = A * sin(-w2 * a + ph), dy = -A * w2 * cos(-w2 * a + ph);
      d2 = min(d2, abs(n - y) / sqrt(1. + dy * dy));
    }
    c1 = cov(d1, hw, dq);
    c2 = cov(d2, hw * .9, dq);
  }
  return vec3(c1, c2, cr);
}

// ---- the sheet: paper, engraved picture, frame. rgb is the printed colour, a how much of the plate has been pulled at this point. ----
vec4 sheet(vec2 q, float dq) {
  float W = box.x, H = box.y, f = fw;
  float fr = (q.x / W) * .9 + (q.y / H) * .1;
  float g0 = clamp((rev - fr) / FRONT, 0., 1.);
  float pa = smoothstep(.1, .9, g0);
  vec3 col = paperAt(q, dq);
  float mi = 1.;
  if (f > .5) {
    vec2 lo = smoothstep(vec2(f) - dq, vec2(f) + dq, q), hi = 1. - smoothstep(box - f - dq, box - f + dq, q);
    mi = lo.x * lo.y * hi.x * hi.y;
    col = mix(col, mix(col, sig * 1.05, .07), 1. - mi);
  }
  if (g0 <= 0.) return vec4(col, 0.);
  if (mi > .001) {
    float c0, c1;
    engrave(q, dq, fr, c0, c1);
    c0 *= mi; c1 *= mi;
    float hi = clamp(c0 - c1, 0., 1.), sh = clamp(c1 - c0, 0., 1.);
    col *= 1. - .2 * sh * (1. - c0);
    vec3 inkc = ink + (vec3(1.) - ink) * hi * .22;
    col = mix(col, inkc, c0 * .97);
  }
  if (mi < .999) {
    vec3 gcv = guilloche(q, dq);
    float gf = smoothstep(0., .6, g0);
    col = mix(col, mix(ink, sig, .6), gcv.y * .92 * gf);
    col = mix(col, ink, max(gcv.x, gcv.z) * .97 * gf);
  }
  return vec4(col, pa);
}
`;

const SHEET = `${COMMON}
void main() { vec2 P = vec2(gl_FragCoord.x, dim.y - gl_FragCoord.y) / dpr; fragColor = sheet(P, 1. / dpr); }`;

const COMP = `${COMMON}
uniform sampler2D sheetT;
uniform vec3 lens;      // x, y, radius in css px
uniform vec4 lensS;     // zoom, lift, press, how much of it is there
uniform vec2 hdir;
const vec3 LDl = vec3(-.5, -.55, .67);

vec3 sceneAt(vec2 q, float dq) { vec4 s = sheet(q, dq); return mix(photoRGB(q, dq), s.rgb, s.a * amt); }

float objSdf(vec2 P, vec2 C, float Ro, float Lh, float wA, float wB) {
  float dr = length(P - C) - Ro;
  vec2 A = C + hdir * Ro, ap = P - A;
  float s = clamp(dot(ap, hdir) / Lh, 0., 1.);
  float dh = length(ap - hdir * (s * Lh)) - mix(wA, wB, s);
  return min(dr, dh);
}
vec3 brass(vec3 N, float streak) {
  vec3 alb = vec3(.74, .45, .12);
  vec3 L = normalize(LDl), Hh = normalize(L + vec3(0., 0., 1.));
  float nl = max(dot(N, L), 0.), nh = max(dot(N, Hh), 0.);
  vec3 Rv = reflect(vec3(0., 0., -1.), N);
  float up = clamp(-Rv.y * .5 + .5, 0., 1.);
  vec3 env = mix(vec3(.018, .012, .008), vec3(.78, .72, .6), smoothstep(.25, .95, up)) + vec3(1.5, 1.3, 1.) * smoothstep(.9, .985, dot(Rv, normalize(vec3(-.55, -.6, .58))));
  float fres = .45 + .55 * pow(1. - N.z, 3.);
  return (alb * (.1 + .5 * nl) + alb * env * fres * .85 + alb * (pow(nh, 40.) * 1.1 + pow(nh, 7.) * .12)) * streak;
}
vec3 ebony(vec3 N, float grain) {
  vec3 L = normalize(LDl), Hh = normalize(L + vec3(0., 0., 1.));
  float nl = max(dot(N, L), 0.), nh = max(dot(N, Hh), 0.);
  return vec3(.035, .024, .018) * (.35 + .9 * nl) * grain + vec3(.9, .85, .75) * (pow(nh, 36.) * .5 + pow(nh, 8.) * .035);
}
vec3 toDisplay(vec3 c) { return pow(clamp(c, 0., 1.5), vec3(1. / 2.2)); }

vec3 lensPass(vec2 P, float dq, vec3 base) {
  float vis = lensS.w, lift = lensS.y, press = lensS.z;
  float R = lens.z * (1. + .05 * lift - .035 * press) * mix(.55, 1., vis);
  vec2 C = lens.xy;
  float rw = max(4.5, R * .09), Ro = R + rw, Lh = R * 1.3, wA = R * .17, wB = R * .115;
  vec2 d = P - C; float r = length(d); vec2 rd = d / max(r, 1e-4);
  float ang = atan(d.y, d.x);
  // the shadow on the sheet: away from the lamp, tight at the rim, softer further out
  vec2 so = vec2(5., 7.5) * (1. + 1.7 * lift - .55 * press);
  float s1 = 1. - smoothstep(-2., 2.5 + 7. * (lift + .2), objSdf(P - so, C, Ro, Lh, wA, wB));
  float s2 = 1. - smoothstep(-1., 2., objSdf(P - so * .3, C, Ro, Lh, wA, wB));
  base = mix(base, base * vec3(.2, .26, .24), clamp(.5 * s1 + .4 * s2, 0., .8) * vis);
  // the handle
  vec2 A = C + hdir * Ro, ap = P - A; vec2 hp = vec2(-hdir.y, hdir.x);
  float sH = clamp(dot(ap, hdir) / Lh, 0., 1.), wH = mix(wA, wB, sH);
  float hd = length(ap - hdir * (sH * Lh)) - wH;
  if (hd < dq * 2. && dot(ap, hdir) > -rw) {
    float l = clamp(dot(ap, hp) / wH, -1., 1.);
    vec3 N = normalize(vec3(hp * l * .95, sqrt(max(1. - l * l, .03))));
    float grain = .85 + .3 * vnoise(vec2(dot(ap, hdir) * .5, l * 2.4));
    vec3 hc;
    if (sH < .3) {
      float ring = smoothstep(.23, .26, sH) * (1. - smoothstep(.28, .31, sH));
      N.xy += hdir * (sH - .15) * 0.0;
      hc = brass(N, (.9 + .2 * vnoise(vec2(dot(ap, hdir) * 1.4, l * 30.))) * (1. - .45 * ring));
    } else hc = ebony(N, grain);
    base = mix(base, toDisplay(hc), (1. - smoothstep(-dq, dq, hd)) * vis);
  }
  // the glass: the sheet drawn again, closer, with a little pincushion towards the edge
  if (r < R + 1.) {
    float zoom = lensS.x;
    vec2 u = d / R;
    vec2 qL = C + (u * R) / zoom * (1. + .085 * dot(u, u));
    vec3 g = sceneAt(qL, dq / zoom);
    float edge = smoothstep(.7, 1., r / R);
    g *= 1. - .2 * edge;
    float fall = max(dot(rd, normalize(vec2(.62, .78))), 0.);          // the rim above the glass shades its far side from the lamp
    g *= 1. - .28 * fall * smoothstep(R - 7., R, r);
    float hl = smoothstep(.12, .75, dot(rd, normalize(vec2(-.62, -.78)))) * smoothstep(.6, .9, r / R) * (1. - smoothstep(.93, 1., r / R));
    g += vec3(.9, .95, .92) * hl * .16;
    float streak = (1. - smoothstep(.0, .05, abs((u.x + u.y) * .7071 + .46))) * smoothstep(1., .55, length(u)) * .06;
    g += vec3(streak);
    base = mix(base, g, (1. - smoothstep(R - dq, R + dq, r)) * vis);
  }
  // the rim: a turned brass ring with a knurled edge
  if (r > R - 1. && r < Ro + 1.) {
    float t = clamp((r - R) / rw, 0., 1.);
    float nr = (t * 2. - 1.) * .9;
    float knur = smoothstep(.7, .8, t) * .3 * sin(ang * floor(R * .55));
    nr = clamp(nr + knur, -.98, .98);
    vec3 N = normalize(vec3(rd * nr, sqrt(1. - nr * nr)));
    float brush = .86 + .28 * vnoise(vec2(r * 1.9, ang * R * .13));
    float edgeLine = smoothstep(.07, .0, t) + smoothstep(.93, 1., t);
    vec3 c = brass(N, brush) + vec3(.6, .45, .2) * edgeLine * .35;
    float a = (1. - smoothstep(Ro - dq, Ro + dq, r)) * smoothstep(R - dq, R + dq, r) * vis;
    base = mix(base, toDisplay(c), a);
  }
  return base;
}

void main() {
  vec2 P = vec2(gl_FragCoord.x, dim.y - gl_FragCoord.y) / dpr;
  float dq = 1. / dpr;
  vec4 s = texture(sheetT, gl_FragCoord.xy / dim);
  vec3 base = mix(photoRGB(P, dq), s.rgb, s.a * amt);
  if (lensS.w > .001) base = lensPass(P, dq, base);
  fragColor = vec4(base, 1.);
}`;

const DEPTH = /\/assets\/pictures\/([a-z0-9-]+?)(?:-800|-depth)?\.webp(?:[?#].*)?$/;
const swatch = (() => { let g = null; return () => (g ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })); })();
function rgbOf(text, fallback) {
  const g = swatch(); g.clearRect(0, 0, 1, 1); g.fillStyle = fallback; g.fillStyle = text || fallback; g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255];
}
const lumOf = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

export function mount(root, options = {}) {
  let o = { amount: 100, pitch: 5, relief: 70, frame: 100, zoom: 3, ...options };
  const off = new AbortController();
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-banknote-engraving__sheet' });
  canvas.setAttribute('aria-hidden', 'true');
  const bench = Object.assign(document.createElement('div'), { className: 'mt-banknote-engraving__bench', tabIndex: 0 });
  bench.setAttribute('role', 'application');
  bench.setAttribute('aria-label', 'Magnifying glass on the engraving. Arrow keys move it, Enter pulls the plate again.');
  root.append(bench);

  let media = null, gl = null, pSheet = null, pComp = null, uS = null, uC = null, fbo = null, texSheet = null, texPhoto = null, texDepth = null;
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, fw = 0, pitchEff = 6, fit = { uvA: [1, 1], uvB: [0, 0], n: [1, 1] };
  let hasDepth = 0, ready = false, broken = false, dead = false, seen = false, started = false, live = false, boots = 0;
  let colors = null, colorKey = '', dirtySheet = true, raf = 0, last = 0, acc = 0, depthSrc = '';
  // the plate: rev runs from 0 (nothing pulled) to 1 + front + stagger (all pulled)
  const END = 1.36;
  let rev = 0, pull = null;
  // the glass: a spring on a heavy brass ring
  const lens = { x: 0, y: 0, vx: 0, vy: 0, gx: 0, gy: 0, lift: 1, vl: 0, press: 0, vp: 0, vis: 0, on: false, near: false };
  let rest = [0.6, 0.5];

  const bootGen = [];
  const later = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };

  function pickMedia() {
    let best = null, area = 0;
    for (const m of root.querySelectorAll('img, video, canvas')) {
      if (m === canvas) continue;
      const a = m.offsetWidth * m.offsetHeight; if (a > area) { best = m; area = a; }
    }
    return area >= 48 * 48 ? best : null;
  }

  function readColors() {
    const cs = getComputedStyle(root);
    const g = cs.getPropertyValue('--ground').trim(), i = cs.getPropertyValue('--ink').trim(), s = cs.getPropertyValue('--signal').trim();
    const key = `${g}|${i}|${s}`; if (key === colorKey && colors) return false;
    colorKey = key;
    const paper = rgbOf(g, '#e6e8d0'); let ink = rgbOf(i, '#0a3f2e'); const sig = rgbOf(s, '#a8321c');
    const lp = lumOf(paper), li = lumOf(ink);
    if (Math.abs(lp - li) < 0.34) { const t = lp > 0.5 ? 0 : 1; ink = ink.map((v) => mix(v, t, 0.78)); }
    colors = { paper, ink, sig, inv: lumOf(ink) > lumOf(paper) ? 1 : 0 };
    return true;
  }

  function fitOf() {
    const m = media; let nw = 0, nh = 0;
    if (m.localName === 'img') { nw = m.naturalWidth; nh = m.naturalHeight; } else if (m.localName === 'video') { nw = m.videoWidth; nh = m.videoHeight; } else { nw = m.width; nh = m.height; }
    nw ||= W; nh ||= H;
    const cs = getComputedStyle(m); const f = m.localName === 'canvas' && (!cs.objectFit || cs.objectFit === 'fill') ? 'fill' : cs.objectFit || 'fill';
    let sx = W / nw, sy = H / nh;
    if (f === 'cover') sx = sy = Math.max(sx, sy); else if (f === 'contain') sx = sy = Math.min(sx, sy); else if (f === 'none') sx = sy = 1; else if (f === 'scale-down') sx = sy = Math.min(1, Math.min(sx, sy));
    const pos = (cs.objectPosition || '50% 50%').split(/\s+/);
    const at = (t, free) => { if (t === undefined || t === 'center') return 0.5 * free; if (t === 'left' || t === 'top') return 0; if (t === 'right' || t === 'bottom') return free; return t.endsWith('%') ? parseFloat(t) / 100 * free : parseFloat(t) || 0.5 * free; };
    const ox = at(pos[0], W - nw * sx), oy = at(pos[1] ?? pos[0], H - nh * sy);
    fit = { uvA: [1 / (nw * sx), 1 / (nh * sy)], uvB: [-ox / (nw * sx), -oy / (nh * sy)], n: [nw, nh] };
  }

  function layout() {
    if (!media) return false;
    const nw = media.offsetWidth, nh = media.offsetHeight; if (nw < 8 || nh < 8) return false;
    W = nw; H = nh;
    canvas.style.left = `${media.offsetLeft}px`; canvas.style.top = `${media.offsetTop}px`; canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const k = Math.min(W, H);
    fw = o.frame > 4 ? clamp(k * 0.1 * (o.frame / 100), 0, 78) : 0; if (fw < 7) fw = 0;
    pitchEff = clamp(o.pitch * (0.5 + 0.5 * Math.min(1, k / 560)), 2.6, 18);
    rest = [0.6, 0.5];
    fitOf();
    const nw2 = Math.round(W * dpr), nh2 = Math.round(H * dpr);
    if (gl && (nw2 !== cw || nh2 !== ch)) { cw = nw2; ch = nh2; canvas.width = cw; canvas.height = ch; allocSheet(); }
    if (!gl) { cw = nw2; ch = nh2; }
    dirtySheet = true;
    return true;
  }

  // ---- WebGL ----
  function compile(src, type) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function program(frag) { const p = gl.createProgram(); const v = compile(VERT, gl.VERTEX_SHADER), f = compile(frag, gl.FRAGMENT_SHADER); gl.attachShader(p, v); gl.attachShader(p, f); gl.linkProgram(p); p.parts = [v, f]; return p; }
  function locations(p) { const out = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; out[name] = gl.getUniformLocation(p, name); } return out; }
  function tex(unit, linearMip = true) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linearMip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function allocSheet() {
    if (!gl) return;
    if (texSheet) gl.deleteTexture(texSheet);
    texSheet = tex(2, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texSheet, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function setup() {
    gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (gl) canvas.style.visibility = 'hidden'; // an opaque canvas is black until its first drawing
    if (!gl) return false;
    pSheet = program(SHEET); pComp = program(COMP);
    fbo = gl.createFramebuffer();
    texPhoto = tex(0); texDepth = tex(1);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texDepth); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 128, 255])); gl.generateMipmap(gl.TEXTURE_2D);
    cw = Math.round(W * dpr); ch = Math.round(H * dpr); canvas.width = cw; canvas.height = ch; allocSheet();
    return true;
  }
  const par = () => gl.getExtension('KHR_parallel_shader_compile');
  function linked() {
    const e = par(); if (e && !gl.getProgramParameter(pSheet, e.COMPLETION_STATUS_KHR)) return false; if (e && !gl.getProgramParameter(pComp, e.COMPLETION_STATUS_KHR)) return false;
    return true;
  }
  function upload(unit, t, src) {
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); } catch { return false; }
    gl.generateMipmap(gl.TEXTURE_2D); return true;
  }
  // An engraver sets the whole range of a picture, however dark it was: black, white and the middle tone are measured on a small copy.
  let levels = [0, 1, 1];
  function measure() {
    levels = [0, 1, 1];
    try {
      const n = 72, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d', { willReadFrequently: true });
      const u = [fit.uvB[0], fit.uvB[1], fit.uvB[0] + W * fit.uvA[0], fit.uvB[1] + H * fit.uvA[1]].map((v) => clamp(v, 0, 1)); const [nw, nh] = fit.n;
      c.drawImage(media, u[0] * nw, u[1] * nh, Math.max(1, (u[2] - u[0]) * nw), Math.max(1, (u[3] - u[1]) * nh), 0, 0, n, n);
      const d = c.getImageData(0, 0, n, n).data, l = []; for (let i = 0; i < d.length; i += 4) l.push((d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114) / 255);
      l.sort((a, b) => a - b); const at = (p) => l[Math.round((l.length - 1) * p)]; const lo = at(.03), hi = Math.max(Math.min(1, at(.99) * 1.06), lo + .15); const seen = l.filter((v) => v > lo + .02 && v < hi - .02);
      const mid = clamp((seen.length ? seen[seen.length >> 1] : (lo + hi) / 2) - lo, .02, hi - lo) / (hi - lo); levels = [lo * .9, 1 / (hi - lo * .9), clamp(Math.log(.5) / Math.log(clamp(mid, .05, .95)), .42, 1.5)];
    } catch { /* a picture from another website cannot be measured: it is engraved as it is */ }
  }
  const sourceReady = () => !!media && (media.localName === 'img' ? media.complete && media.naturalWidth > 0 : media.localName === 'video' ? media.readyState >= 2 : media.width > 0 && media.height > 0);
  function depthUrl() { if (media.localName !== 'img') return ''; const s = media.currentSrc || media.src || ''; const k = DEPTH.exec(s); return k ? new URL(`/assets/pictures/${k[1]}-depth.webp`, s).href : ''; }

  // One step a frame: wait for the picture, link the programs, hand over the textures, then the first picture.
  function* boot(id) {
    const mine = () => !dead && id === boots;
    while (mine() && !sourceReady()) yield;
    if (!mine()) return;
    if (media.localName === 'img' && media.decode) { let d = false; media.decode().then(() => { d = true; }, () => { d = true; }); while (mine() && !d) yield; }
    if (!mine()) return;
    if (!layout()) { while (mine() && !layout()) yield; }
    if (!mine()) return;
    if (!gl) { if (!setup()) { broken = true; root.dataset.nogl = ''; return; } yield; }
    while (mine() && !linked()) yield;
    if (!mine()) return;
    if (!gl.getProgramParameter(pSheet, gl.LINK_STATUS) || !gl.getProgramParameter(pComp, gl.LINK_STATUS)) { broken = true; root.dataset.nogl = ''; return; }
    uS = locations(pSheet); uC = locations(pComp);
    yield;
    if (!upload(0, texPhoto, media)) { broken = true; root.dataset.nogl = ''; return; }
    yield;
    hasDepth = 0; depthSrc = depthUrl();
    if (depthSrc) {
      const im = new Image(); im.crossOrigin = 'anonymous'; let d = false; im.onload = () => { d = true; }; im.onerror = () => { d = true; im.failed = true; }; im.src = depthSrc;
      while (mine() && !d) yield;
      if (mine() && !im.failed && upload(1, texDepth, im)) hasDepth = 1;
      yield;
    }
    if (!mine()) return;
    ready = true; root.dataset.lens = ''; fitOf(); measure(); readColors();
    lens.x = lens.gx = W * rest[0]; lens.y = lens.gy = H * rest[1]; lens.on = false;
    arrive();
  }
  function start() { const id = ++boots; ready = false; const g = boot(id); const step = () => { if (dead || id !== boots) return; const r = g.next(); if (!r.done) requestAnimationFrame(step); }; step(); }

  // ---- the plate ----
  const ease = (t) => mix(t * t * (3 - 2 * t), 1 - Math.pow(1 - t, 3), 0.6);
  function arrive() {
    if (!ready || started) return; if (!seen) return; started = true;
    if (calm()) { rev = END; lens.vis = 1; lens.lift = 0; lens.on = true; dirtySheet = true; later(); return; }
    rev = 0; lens.vis = 0; lens.on = false;
    pull = { t0: performance.now() + 420, from: 0, ms: 900, back: false };
    dirtySheet = true; later();
  }
  function again() {
    if (!ready || o.amount <= 0) return;
    if (calm()) { rev = END; dirtySheet = true; later(); return; }
    const now = performance.now();
    pull = { t0: now, from: rev, ms: 240, back: true, then: { ms: 860 } };
    lens.press = 1; later();
  }
  function stepPlate(now) {
    if (!pull) return false;
    const t = (now - pull.t0) / pull.ms;
    if (t < 0) { return false; }
    if (pull.back) {
      const k = clamp(t, 0, 1); rev = pull.from * (1 - k * k);
      if (t >= 1) { rev = 0; pull = { t0: now, from: 0, ms: pull.then.ms, back: false }; }
    } else {
      const k = clamp(t, 0, 1); rev = ease(k) * END;
      if (t >= 1) { rev = END; pull = null; if (!lens.on) { lens.on = true; lens.vis = 1; lens.lift = 1; lens.vl = 0; } }
    }
    dirtySheet = true; return true;
  }

  // ---- the frame loop ----
  function bindCommon(p, u, which) {
    const f1 = (n, ...v) => { if (u[n] != null) gl[`uniform${v.length}f`](u[n], ...v); };
    gl.useProgram(p);
    const i1 = (n, v) => { if (u[n] != null) gl.uniform1i(u[n], v); };
    i1('photo', 0); i1('depthT', 1); i1('sheetT', 2);
    f1('box', W, H); f1('dim', cw, ch); f1('uvA', ...fit.uvA); f1('uvB', ...fit.uvB); f1('texN', ...fit.n);
    gl.uniform3f(u.lv ?? null, levels[0], levels[1], levels[2]); f1('hasDepth', hasDepth); f1('pitch', pitchEff); f1('relief', o.relief); f1('fw', fw); f1('rev', rev); f1('amt', clamp(o.amount / 100, 0, 1));
    f1('inv', colors.inv); f1('seed', 0.0); f1('dpr', cw / W);
    f1('paper', ...colors.paper); f1('ink', ...colors.ink); f1('sig', ...colors.sig);
  }
  function drawSheet() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, cw, ch);
    bindCommon(pSheet, uS); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); dirtySheet = false;
  }
  function drawComp() {
    gl.viewport(0, 0, cw, ch);
    bindCommon(pComp, uC);
    const R = clamp(Math.min(W, H) * 0.19, 38, 130);
    const ang = 0.78 - clamp(lens.vx * 0.00018, -0.3, 0.3) + clamp(lens.vy * 0.00006, -0.1, 0.1);
    gl.uniform3f(uC.lens, lens.x, lens.y, R); gl.uniform4f(uC.lensS, o.zoom, lens.lift, lens.press, lens.on ? lens.vis : 0); gl.uniform2f(uC.hdir, Math.cos(ang), Math.sin(ang));
    gl.drawArrays(gl.TRIANGLES, 0, 3); if (canvas.style.visibility) canvas.style.visibility = '';
  }
  function physics(dt) {
    let moving = false;
    const k = 230, c = 21;
    for (let t = 0; t < dt; t += 4) {
      const h = 0.004;
      lens.vx += (k * (lens.gx - lens.x) - c * lens.vx) * h; lens.x += lens.vx * h;
      lens.vy += (k * (lens.gy - lens.y) - c * lens.vy) * h; lens.y += lens.vy * h;
      lens.vl += (-300 * lens.lift - 24 * lens.vl) * h; lens.lift += lens.vl * h;
      lens.vp += (420 * (lens.press > 0.5 && !lens.held ? 0 : 0) + (-520 * (lens.press - (lens.held ? 1 : 0)) - 34 * lens.vp)) * h; lens.press += lens.vp * h;
    }
    if (Math.abs(lens.gx - lens.x) > 0.05 || Math.abs(lens.gy - lens.y) > 0.05 || Math.abs(lens.vx) > 0.4 || Math.abs(lens.vy) > 0.4) moving = true;
    if (Math.abs(lens.lift) > 0.004 || Math.abs(lens.vl) > 0.05 || Math.abs(lens.press - (lens.held ? 1 : 0)) > 0.004 || Math.abs(lens.vp) > 0.05) moving = true;
    return moving;
  }
  function frame(now) {
    raf = 0; if (dead || !ready || broken) return;
    const dt = clamp(now - (last || now), 0, 64); last = now;
    let again_ = false;
    if (stepPlate(now) || (pull && pull.t0 > now)) again_ = true;
    if (lens.on || pull) { if (calm()) { lens.x = lens.gx; lens.y = lens.gy; lens.vx = lens.vy = 0; lens.lift = 0; lens.vl = 0; lens.press = lens.held ? 1 : 0; lens.vp = 0; } else if (physics(dt)) again_ = true; }
    if (live && seen) { if (media.localName === 'video' ? media.readyState >= 2 : true) { upload(0, texPhoto, media); dirtySheet = true; } again_ = true; }
    if (o.amount > 0) { if (dirtySheet) drawSheet(); drawComp(); }
    if (again_ || lens.vis < 1 && lens.on) { if (!raf) raf = requestAnimationFrame(frame); } else last = 0;
  }
  function redraw() { if (!ready) return; dirtySheet = true; canvas.style.display = o.amount > 0 ? '' : 'none'; later(); }

  // ---- pointer, keys ----
  const rectOf = () => canvas.getBoundingClientRect();
  function place(e) {
    const r = rectOf(); const sx = W / (r.width || W), sy = H / (r.height || H);
    let x = (e.clientX - r.left) * sx, y = (e.clientY - r.top) * sy;
    if (e.pointerType === 'touch') { const R = clamp(Math.min(W, H) * 0.19, 38, 130); x -= R * 0.5; y -= R * 1.1; }
    lens.gx = clamp(x, 0, W); lens.gy = clamp(y, 0, H);
  }
  const interactive = (t) => !!t.closest?.('a, button, input, select, textarea, summary, [role="button"], [contenteditable]') && t.closest('a, button, input, select, textarea, summary, [role="button"], [contenteditable]') !== root;
  root.addEventListener('pointermove', (e) => { if (!ready || !lens.on) return; lens.near = true; place(e); later(); }, { signal: off.signal });
  root.addEventListener('pointerenter', (e) => { if (!ready || !lens.on) return; lens.near = true; place(e); later(); }, { signal: off.signal });
  root.addEventListener('pointerleave', () => { if (!ready) return; lens.near = false; lens.held = false; lens.gx = W * rest[0]; lens.gy = H * rest[1]; later(); }, { signal: off.signal });
  root.addEventListener('pointerdown', (e) => { if (!ready || e.button > 0 || interactive(e.target)) return; place(e); lens.held = true; again(); later(); }, { signal: off.signal });
  const release = () => { if (lens.held) { lens.held = false; later(); } };
  root.addEventListener('pointerup', release, { signal: off.signal }); root.addEventListener('pointercancel', release, { signal: off.signal });
  bench.addEventListener('keydown', (e) => {
    if (!ready) return;
    const s = (e.shiftKey ? 0.2 : 0.06); let hit = true;
    if (e.key === 'ArrowLeft') lens.gx = clamp(lens.gx - W * s, 0, W); else if (e.key === 'ArrowRight') lens.gx = clamp(lens.gx + W * s, 0, W);
    else if (e.key === 'ArrowUp') lens.gy = clamp(lens.gy - H * s, 0, H); else if (e.key === 'ArrowDown') lens.gy = clamp(lens.gy + H * s, 0, H);
    else if (e.key === 'Enter' || e.key === ' ') { again(); } else hit = false;
    if (hit) { e.preventDefault(); lens.on = true; later(); }
  }, { signal: off.signal });

  // ---- keeping up with the page ----
  const size = new ResizeObserver(() => { if (!media) return; const before = `${W}x${H}`; if (!layout()) return; if (ready && `${W}x${H}` !== before) { lens.gx = clamp(lens.gx, 0, W); lens.gy = clamp(lens.gy, 0, H); } if (ready) redraw(); });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { arrive(); if (live || ready) later(); } }, { threshold: 0.2 });
  function adopt() {
    const m = pickMedia(); if (m === media) return;
    if (media) size.unobserve(media);
    if (canvas.isConnected) canvas.remove();
    media = m; if (!m) return;
    m.after(canvas); size.observe(m);
    live = m.localName === 'video' ? !m.paused : m.localName === 'canvas';
    const ev = ['play', 'pause', 'ended', 'seeked'], on = () => { live = media.localName === 'video' ? !media.paused : live; later(); };
    if (m.localName === 'video') for (const n of ev) m.addEventListener(n, on, { signal: off.signal });
    m.addEventListener('load', () => { started = started; if (ready) { upload(0, texPhoto, media); layout(); redraw(); } }, { signal: off.signal });
    started = false; start();
  }
  let pend = 0;
  const watch = new MutationObserver((rs) => { if (rs.every((r) => r.target === canvas || r.target === bench || [...r.addedNodes, ...r.removedNodes].every((n) => n === canvas || n === bench))) return; cancelAnimationFrame(pend); pend = requestAnimationFrame(() => { adopt(); if (media && ready) { layout(); redraw(); } }); });
  const styled = new MutationObserver(() => { if (ready && readColors()) redraw(); });
  const probeColors = () => { if (ready && readColors()) redraw(); };

  size.observe(root); sight.observe(root);
  watch.observe(root, { subtree: true, childList: true });
  styled.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'class'] });
  styled.observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
  adopt();

  return {
    update(next) {
      const was = { ...o }; o = { ...o, ...next };
      if (!media) { adopt(); return; }
      if (!ready) return;
      readColors();
      if (o.pitch !== was.pitch || o.frame !== was.frame) { layout(); }
      if (o.zoom !== was.zoom || o.relief !== was.relief || o.amount !== was.amount || o.pitch !== was.pitch || o.frame !== was.frame || true) redraw();
      probeColors();
    },
    replay() { if (!ready) return; started = true; again(); },
    destroy() {
      dead = true; boots++; off.abort(); size.disconnect(); sight.disconnect(); watch.disconnect(); styled.disconnect();
      cancelAnimationFrame(raf); cancelAnimationFrame(pend);
      if (gl) {
        for (const t of [texPhoto, texDepth, texSheet]) if (t) gl.deleteTexture(t);
        if (fbo) gl.deleteFramebuffer(fbo);
        for (const p of [pSheet, pComp]) if (p) { for (const s of p.parts || []) gl.deleteShader(s); gl.deleteProgram(p); }
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      canvas.remove(); bench.remove();
      delete root.dataset.nogl; delete root.dataset.lens;
    },
  };
}
