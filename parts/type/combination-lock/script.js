// Combination lock. Your words sit on a row of steel drums in a black housing. Every drum is a true cylinder drawn in one fragment shader:
// the letters come from a signed-distance atlas (one cell per slot of an six-slot ring), wrapped round the drum, and the light is a fixed studio
// (one long lamp at the top left, a dark flag under it, a warm bounce from the ground) that the drum reflects, so the engraving runs through
// the light while the light stays put. Only drawn while a drum turns.
const NS = 6;                              // slots on a drum
const SLOT = (Math.PI * 2) / NS;
const FW = 0.9, G = 0.035, RW = 0.15;     // face width, dark gap, knurled rim width (all in drum radii)
const PITCH = FW + RW + 2 * G, WIN = 0.8, ROWGAP = 0.34, SLOTPAD = 0.06;
const CAPR = 0.66;                         // letter height in drum radii, at the front
const CAPANG = 2 * Math.asin(CAPR / 2);
const CAPPX = 112, SPREAD = 16;            // atlas: cap height in texels, distance range in texels
const CELLW = Math.ceil((FW * CAPPX) / CAPR), CELLH = Math.round((CAPPX * SLOT) / CAPANG);
const MAXD = 40, MAXCH = 36, INF = 1e9;
const METALS = {
  Steel: { f0: [0.56, 0.575, 0.6], plate: 0.014, pale: 0 },
  Blackened: { f0: [0.15, 0.155, 0.17], plate: 0.02, pale: 1 },
  Brass: { f0: [0.78, 0.55, 0.22], plate: 0.014, pale: 0 },
};
const STRETCH = [[56, 'ultra-condensed'], [69, 'extra-condensed'], [81, 'condensed'], [94, 'semi-condensed'], [106, 'normal'], [119, 'semi-expanded'], [137, 'expanded'], [175, 'extra-expanded'], [999, 'ultra-expanded']];
const PERCENT = { 'ultra-condensed': 50, 'extra-condensed': 62.5, condensed: 75, 'semi-condensed': 87.5, normal: 100, 'semi-expanded': 112.5, expanded: 125, 'extra-expanded': 150, 'ultra-expanded': 200 };
/** Safari cannot set the width of letters on a canvas. There the typeface itself is held at that width while `work` measures or draws; nothing is painted in between, so the page never shows it. */
function atWidth(ctx, family, stretch, work) {
  if ('fontStretch' in CanvasRenderingContext2D.prototype || !document.fonts) return work();
  const bare = (s) => s.split(',')[0].replace(/["']/g, '').trim(), held = [...document.fonts].filter((f) => bare(f.family) === bare(family) && f.stretch.includes(' ')).map((f) => [f, f.stretch]);
  try {
    for (const [f, range] of held) { const [lo, hi] = range.split(' ').map(parseFloat); f.stretch = `${Math.min(hi, Math.max(lo, PERCENT[stretch] || 100))}%`; }
    return work();
  } finally { for (const [f, range] of held) f.stretch = range; }
}
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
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

// ---------------------------------------------------------------- distance transform (exact), one glyph cell at a time
function edt1d(grid, offset, stride, length, f, v, z) {
  v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = grid[offset];
  for (let q = 1, k = 0, s = 0; q < length; q++) {
    f[q] = grid[offset + q * stride]; const q2 = q * q;
    do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < length; q++) { while (z[k + 1] < q) k++; const r = v[k], qr = q - r; grid[offset + q * stride] = f[r] + qr * qr; }
}

// ---------------------------------------------------------------- shader
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 u_res; uniform float u_R; uniform vec2 u_c; uniform vec2 u_ph; uniform int u_rows;
uniform vec4 u_row[3];
uniform vec2 u_dr[${MAXD}];
uniform sampler2D u_atlas, u_ring;
uniform vec4 u_atl; uniform vec2 u_atlSize;
uniform vec3 u_ground, u_hair, u_f0; uniform float u_plateA, u_hairPx, u_expo, u_pale, u_nt;
out vec4 o;
const float FW = ${FW.toFixed(4)}, G = ${G.toFixed(4)}, RW = ${RW.toFixed(4)}, PITCH = ${PITCH.toFixed(4)}, WIN = ${WIN.toFixed(4)};
const float SLOT = ${SLOT.toFixed(7)}, TAU = 6.2831853;
const vec3 LAMP = vec3(-.5, .62, .6);
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float sdBox(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; return length(max(d, 0.)) + min(max(d.x, d.y), 0.) - r; }
vec2 nBox(vec2 p, vec2 b, float r) { vec2 d = abs(p) - b + r; vec2 s = sign(p); if (d.x > 0. && d.y > 0.) return normalize(d) * s; return d.x > d.y ? vec2(s.x, 0.) : vec2(0., s.y); }
float gA(float x, float c, float w) { float t = (x - c) / w; return exp(-t * t); }
vec3 tone(vec3 c) { return 1. - exp(-1.3 * c); }
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }

// The studio the drums reflect. d = angle of the reflected ray above the line of sight, in degrees; gx = -1 at the left end of the lamp.
vec3 studio(float d, float gx) {
  float ad = abs(d);
  float lampX = mix(1.2, .55, smoothstep(-1., 1.15, gx));
  float fill = (.075 + .21 * gA(d, 4., 52.)) * mix(.75, 1., smoothstep(-90., -30., d));
  float flag = 1. - .9 * smoothstep(9., 16., d) * (1. - smoothstep(31., 38., d));
  float key = (3.5 * gA(d, 53., 4.6) + .55 * gA(d, 53., 19.)) * lampX;
  float up = .11 * smoothstep(58., 74., d) * (1. - smoothstep(104., 122., d));
  vec3 gw = pow(u_ground / max(max(u_ground.r, u_ground.g), u_ground.b), vec3(1.5));
  vec3 c = vec3(fill * flag + up + key);
  c += gw * (.2 * gA(d, -94., 15.) + .05 * gA(d, -104., 10.)) * mix(1., .6, smoothstep(0., 1.2, gx));
  return c * mix(.05, 1., smoothstep(132., 84., ad));
}

// Atlas lookup of one letter on the front of a drum. Returns coverage; dpx = distance to the edge in atlas texels (inside positive), gdir = its direction.
float glyph(float phi, float xf, float cT, int drum, out float dpx, out vec2 gdir) {
  float s = phi / SLOT; float jc = floor(s + .5); float t = s - jc;
  float jm = mod(jc, ${NS}.);
  float idx = floor(texelFetch(u_ring, ivec2(int(jm), drum), 0).r * 255. + .5);
  vec2 org = vec2(mod(idx, u_atl.z) * u_atl.x, floor(idx / u_atl.z) * u_atl.y);
  vec2 loc = vec2(xf / FW * u_atl.x, (.5 - t) * u_atl.y);
  float sx = u_atl.x / (FW * u_R), sy = u_atl.y / (SLOT * u_R * cT);
  float lod = clamp(log2(max(sx, sy)) - .6, 0., 2.5);
  float e = max(1.2, exp2(lod));
  vec2 uv = (org + loc) / u_atlSize; vec2 du = vec2(e, 0.) / u_atlSize, dv = vec2(0., e) / u_atlSize;
  float c0 = textureLod(u_atlas, uv, lod).r;
  float gx = textureLod(u_atlas, uv + du, lod).r - textureLod(u_atlas, uv - du, lod).r;
  float gy = textureLod(u_atlas, uv + dv, lod).r - textureLod(u_atlas, uv - dv, lod).r;
  vec2 g = vec2(gx, gy); float gl = length(g); gdir = gl > 1e-5 ? g / gl : vec2(0., 1.);
  dpx = (c0 - .5) * 2. * u_atl.w;
  float w = max(.5, length(gdir * vec2(sx, sy)));
  return clamp(dpx / w + .5, 0., 1.);
}

vec3 faceShade(float th, float xl, float gx, int drum, float shl, float ao) {
  vec2 dr = u_dr[drum]; float alpha = dr.x, om = dr.y; float cT = cos(th);
  float dg = degrees(2. * th);
  float gain = 1. + (h11(float(drum) * 3.7) - .5) * .05;
  // turned steel: fine lines round the drum are vertical here, they never move; faded when they get near a pixel
  float x = gx * 7.;
  float p1 = .05 * u_R, p2 = .019 * u_R;
  float l1 = (h11(floor(x / .05 * 1. + float(drum) * 5.1) + 3.) - .5) * smoothstep(1.8, 4.2, p1);
  float l2 = (h11(floor(x / .019 + float(drum) * 9.3) + 7.) - .5) * smoothstep(1.8, 4.2, p2);
  float lines = 1. + .16 * l1 + .2 * l2;
  vec3 rad = studio(dg, gx);
  float ex = 1. + .7 * (1. - smoothstep(0., .03, xl)) - .55 * (1. - smoothstep(0., .03, FW - xl));
  rad *= gain * lines * ex * (1. - .6 * shl) * ao;
  vec3 steel = u_f0 * rad;
  float B = abs(om) * u_expo; float phi = th + alpha;
  int K = int(clamp(ceil(B / (SLOT * .09)), 1., 8.));
  float cov = 0.; float dpx = 0.; vec2 gd = vec2(0., 1.);
  float xf = xl;
  for (int k = 0; k < 8; k++) {
    if (k >= K) break;
    float off = K > 1 ? (float(k) / float(K - 1) - .5) * B : 0.;
    float d1; vec2 g1; cov += glyph(phi + off, xf, cT, drum, d1, g1);
    if (k == 0) { dpx = d1; gd = g1; }
  }
  cov /= float(K);
  if (K == 1) {
    // the cut: one thin wall catches the lamp on the lower right of each letter, the other side falls into shade
    float dOut = -dpx; float ww = 3.6;
    float sx = u_atl.x / (FW * u_R), sy = u_atl.y / (SLOT * u_R * cT); float aaw = max(.5, length(gd * vec2(sx, sy)));
    float band = smoothstep(-aaw, aaw, dOut) * (1. - smoothstep(ww - aaw, ww + aaw, dOut));
    vec2 outUp = vec2(-gd.x, gd.y);
    float lit = dot(outUp, vec2(.55, -.83));
    steel *= 1. - .6 * band * max(-lit, 0.);
    float lum = dot(steel, vec3(.3, .6, .1));
    steel += vec3(.55, .56, .58) * band * max(lit, 0.) * cT * cT * (.7 + .5 * (1. - shl)) * clamp(.12 + 2.2 * lum, 0., 1.);
  }
  vec3 ink = vec3(.005) + vec3(.022) * (3.5 * gA(dg, 53., 4.6) + .55 * gA(dg, 53., 19.)) * mix(1.2, .55, smoothstep(-1., 1.15, gx)) * (1. - shl);
  return tone(mix(steel, ink, cov));
}

vec3 rimShade(float th, float xr, float gx, int drum, float shl, float ao) {
  vec2 dr = u_dr[drum]; float alpha = dr.x, om = dr.y; float cT = max(cos(th), .05);
  float per = TAU / u_nt;
  float s = (th + alpha) / per;
  float ws = 1. / (u_R * cT * per);
  float B = abs(om) * u_expo / per;
  float wide = max(ws * 1.25, B * .9);
  float m = .5 + .5 * clamp(sin(TAU * s) / (TAU * wide), -1., 1.);
  float beta = .62;
  vec3 e1 = studio(degrees(2. * (th + beta)), gx), e2 = studio(degrees(2. * (th - beta)), gx);
  vec3 c = mix(e2, e1, m);
  float fade = 1. - smoothstep(.12, .45, wide);
  float f = fract(s);
  float valley = (1. - smoothstep(0., .08 + wide, abs(f - .5))) * fade;
  float crest = (1. - smoothstep(0., .05 + wide, min(f, 1. - f))) * fade;
  c *= 1. - .62 * valley;
  c += vec3(.5) * crest * .5 * gA(degrees(2. * th), 40., 70.);
  float ex = 1. + .5 * (1. - smoothstep(0., .025, xr)) - .5 * (1. - smoothstep(0., .025, RW - xr));
  c *= ex * (1. - .6 * shl) * ao * (1. + (h11(float(drum) * 5.3) - .5) * .06);
  return tone(u_f0 * c * vec3(1.03, 1.02, 1.));
}

float slotSD(vec2 q, out int row) {
  float best = 1e5; row = 0;
  for (int r = 0; r < 3; r++) { if (r >= u_rows) break; float s = sdBox(q - vec2(0., u_row[r].x), vec2(u_row[r].w, WIN), .12); if (s < best) { best = s; row = r; } }
  return best;
}

vec3 screw(vec2 q, vec2 c, float ang, float aw) {
  vec2 d = q - c; float rad = .085;
  vec2 nxy = d / rad * .8; float nz = sqrt(max(1. - dot(nxy, nxy), .05));
  vec3 n = normalize(vec3(nxy.x, -nxy.y, nz));
  vec3 H = normalize(normalize(LAMP) + vec3(0., 0., 1.));
  float sp = pow(max(dot(n, H), 0.), 18.);
  float dif = max(dot(n, normalize(LAMP)), 0.);
  vec3 steel = vec3(.55, .56, .6) * (.08 + .5 * dif * dif + .9 * sp);
  vec2 rr = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * d;
  float slot = (1. - smoothstep(.0105 - aw, .0105 + aw, abs(rr.y))) * (1. - smoothstep(rad * .88 - aw, rad * .88 + aw, abs(rr.x)));
  float lipLit = smoothstep(0., .02, rr.y) * (1. - smoothstep(.0105, .026, rr.y)) * (1. - slot);
  steel = mix(steel, vec3(.004), slot);
  steel += vec3(.35) * lipLit * .4;
  return steel;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  vec2 q = (p - u_c) / u_R;
  float aw = .75 / u_R;
  vec2 uv = p / u_res;

  // the ground: one calm painted surface, lamp falling off towards the lower right
  float lf = 1. + .05 * ((.5 - uv.x) * .8 + (.5 - uv.y) * .6) - .025 * dot(uv - .5, uv - .5) * 4.;
  float gr = (h21(floor(p)) - .5) * .012 + (vn(p / 3.1) - .5) * .008;
  vec3 col = u_ground * (lf + gr);
  // one soft shadow from the housing: wide and faint, a middle one, a tight contact
  float S = .2 * (.5 - .5 * tanh(1.6 * sdBox(q - vec2(.15, .27), u_ph, .34) / .44))
          + .24 * (.5 - .5 * tanh(1.6 * sdBox(q - vec2(.06, .105), u_ph, .34) / .13))
          + .22 * (.5 - .5 * tanh(1.6 * sdBox(q - vec2(.012, .02), u_ph, .34) / .035))
          + .1 * (.5 - .5 * tanh(1.6 * sdBox(q - vec2(0., .04), u_ph, .34) / .9));
  S = min(S, .88);
  col *= max(vec3(1. - S, 1. - S * 1.1, 1. - S * 1.28), .02);

  float sdP = sdBox(q, u_ph, .34);
  float pm = 1. - smoothstep(-aw, aw, sdP);
  if (pm > 0.) {
    int row; float sdS = slotSD(q, row);
    float dP = -sdP;
    vec3 L = normalize(LAMP); vec3 H = normalize(L + vec3(0., 0., 1.));
    // the housing: a thick edge, a chamfered slot
    vec3 n = vec3(0., 0., 1.);
    vec2 nO = nBox(q, u_ph, .34);
    float bw = .12;
    float tilt = mix(.5, 1.0, 1. - smoothstep(0., .02, dP));
    vec3 nb = normalize(vec3(nO.x * sin(tilt), -nO.y * sin(tilt), cos(tilt)));
    n = normalize(mix(n, nb, 1. - smoothstep(bw - aw * 1.5, bw + aw * 1.5, dP)));
    vec2 nS = nBox(q - vec2(0., u_row[row].x), vec2(u_row[row].w, WIN), .12);
    vec3 ns3 = normalize(vec3(-nS.x * .62, nS.y * .62, .78));
    n = normalize(mix(n, ns3, 1. - smoothstep(.045 - aw, .045 + aw, sdS)));
    float dif = max(dot(n, L), 0.); float hn = max(dot(n, H), 0.);
    float grain = (h21(floor(p * .75)) - .5) * .22 + (vn(p / 2.3) - .5) * .5;
    float spec = (.07 * pow(hn, 10.) + .55 * pow(hn, 70.)) * (1. + .22 * grain);
    float bigL = 1. + .3 * dot(q / u_ph, vec2(-.5, .5));
    vec3 base = vec3(u_plateA) * (.45 + .9 * dif) * (1. + .12 * grain) * bigL;
    vec3 pc = base + vec3(.62, .64, .7) * spec * (u_pale > .5 ? 1.8 : 1.);
    if (u_pale > .5) pc += vec3(.2, .205, .22) * (.35 + dif) * bigL * (1. + .25 * grain);
    // four screws that were not set quite straight
    vec2 sc = u_ph - vec2(.22);
    vec3 sa = vec3(0.); float sm0 = 0.; float srad = u_R * .085;
    float sfade = smoothstep(5., 11., srad);
    if (sfade > 0.) {
      vec2 qq = vec2(abs(q.x), abs(q.y)); vec2 sg = sign(q);
      float ang = h11(sg.x * 3. + sg.y * 7. + 2.) * 3.14 + .4;
      vec2 ql = qq - sc;
      float sh = (1. - smoothstep(.0, .06, length(ql - vec2(-.02 * sg.x, .03 * sg.y)) - .085)) * .5;
      pc *= 1. - sh * sfade;
      if (length(ql) < .17) {
        vec2 dd = (q - sg * sc);
        vec3 sc3 = screw(q, sg * sc, ang + sg.x * .6, aw);
        float b = 1. - smoothstep(.085 - aw, .085 + aw, length(dd));
        pc = mix(pc, sc3, b * sfade);
      }
    }
    pc = tone(pc);
    // the slot
    float sm = 1. - smoothstep(-aw, aw, sdS);
    vec3 hc = vec3(0.);
    if (sm > 0.) {
      vec4 rw = u_row[row]; float nn = rw.y; int d0 = int(rw.z + .5);
      float Wr = nn * PITCH - (RW + 2. * G); float xi = q.x + Wr * .5; float yUp = -(q.y - rw.x);
      float gx = q.x / u_ph.x;
      int r2; float shs = slotSD(q - vec2(.5, .8) * .22, r2);
      float shl = smoothstep(-.03, .1, shs);
      float ao = mix(.5, 1., smoothstep(0., .22, -sdS));
      vec3 c = vec3(.004);
      if (xi >= 0. && xi <= Wr) {
        int di = int(clamp(floor(xi / PITCH), 0., nn - 1.)); float xl = xi - float(di) * PITCH; int dg = d0 + di;
        float th = asin(clamp(yUp, -.9999, .9999));
        if (xl < FW) c = faceShade(th, xl, gx, dg, shl, ao);
        else if (xl >= FW + G && xl < FW + G + RW && di < int(nn) - 1) c = rimShade(th, xl - FW - G, gx, dg, shl, ao);
        float edgeDark = smoothstep(0., .012, min(xl, FW - xl));
        if (xl < FW) c *= mix(.7, 1., edgeDark);
      }
      // glass over the row, then the hairline lying on it
      c += vec3(.012, .013, .015) * (1. - smoothstep(-.4, .6, q.x / u_ph.x * .7 + yUp * -.35 + .2));
      float yc = u_c.y + rw.x * u_R; float nPx = max(1., floor(u_hairPx + .5));
      yc = mod(nPx, 2.) > .5 ? floor(yc) + .5 : floor(yc + .5);
      float hw = nPx * .5;
      float line = u_hairPx > .1 ? 1. - smoothstep(hw - .5, hw + .5, abs(p.y - yc)) : 0.;
      float shOff = max(1.5, u_R * .03);
      float lsh = u_hairPx > .1 ? (1. - smoothstep(hw - .5, hw + 1.2, abs(p.y - yc - shOff))) * .4 : 0.;
      c *= 1. - lsh * (1. - line);
      vec3 hairc = tone(u_hair * 1.15);
      c = mix(c, hairc, line);
      hc = c;
    }
    pc = mix(pc, hc, sm);
    col = mix(col, pc, pm);
  }
  vec3 outc = srgb(clamp(col, 0., 1.));
  float dn = (h21(gl_FragCoord.xy) + h21(gl_FragCoord.xy + 17.3) - 1.) / 255.;
  o = vec4(outc + dn, 1.);
}`;

/** Safari gives the whole step of a letter where its ink is asked for. There the empty margins of the first and the last letter are read once from a small drawing and taken off. */
const margins = new Map(); let eye = null;
function inkOf(pen, text) {
  const m = pen.measureText(text), L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight, s = [...text.trim()]; if (!s.length || !(m.width > 0) || Math.abs(L + R - m.width) > 0.01) return m;
  const size = parseFloat((/([\d.]+)px/.exec(pen.font) || [])[1]) || 100, at = Math.min(size, 200), k = size / at, pad = Math.ceil(at / 3);
  const side = (ch) => {
    const step = pen.measureText(ch).width / k, key = `${pen.font}|${ch}|${step.toFixed(1)}`; let r = margins.get(key); if (r) return r;
    const w = Math.ceil(step) + 2 * pad, h = Math.ceil(at * 1.9); eye ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    eye.canvas.width = w; eye.canvas.height = h; eye.font = pen.font.replace(/[\d.]+px/, `${at}px`); eye.fillText(ch, pad, at * 1.3);
    const d = eye.getImageData(0, 0, w, h).data, most = new Array(w).fill(0); for (let i = 3; i < d.length; i += 4) { const x = ((i - 3) / 4) % w; if (d[i] > most[x]) most[x] = d[i]; }
    const a = most.findIndex((v) => v > 12), b = most.findLastIndex((v) => v > 12); r = a < 0 ? [0, 0] : [(a + 1 - most[a] / 255 - pad) * k, (pad + step - b - most[b] / 255) * k];
    margins.set(key, r); return r;
  };
  return { width: m.width, actualBoundingBoxLeft: L - side(s[0])[0], actualBoundingBoxRight: R - side(s.at(-1))[1], actualBoundingBoxAscent: m.actualBoundingBoxAscent, actualBoundingBoxDescent: m.actualBoundingBoxDescent, fontBoundingBoxAscent: m.fontBoundingBoxAscent, fontBoundingBoxDescent: m.fontBoundingBoxDescent };
}

export function mount(root, options = {}) {
  let o = { metal: 'Steel', teeth: 44, hairw: 1.5, ...options };
  const cvs = document.createElement('canvas'); cvs.className = 'mt-combination-lock__canvas'; cvs.setAttribute('aria-hidden', 'true'); root.prepend(cvs);
  const titleEl = root.querySelector('[data-text="title"]'), keyBtn = root.querySelector('.mt-combination-lock__key'), ringEl = root.querySelector('.mt-combination-lock__ring'), liveEl = root.querySelector('.mt-combination-lock__live');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mkProbe = (v) => { const i = document.createElement('i'); i.setAttribute('aria-hidden', 'true'); i.style.cssText = `position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;background-color:var(${v})`; root.append(i); return i; };
  const probeG = mkProbe('--ground'), probeH = mkProbe('--hair');
  const pen = document.createElement('canvas').getContext('2d');
  const cell = document.createElement('canvas'); cell.width = CELLW; cell.height = CELLH; const cctx = cell.getContext('2d', { willReadFrequently: true });

  let dead = false, W = 0, H = 0, dpr = 1, k = 1, raf = 0, last = 0, visible = true, buildId = 0, ready = false, gl = null, progs = null, linked = false, par = null, ctxLost = false;
  let groundRGB = [229, 154, 16], hairRGB = [214, 38, 27], lastKey = '';
  let drums = [], rowsPlan = [], L = null, atlasTex = null, ringTex = null, charIdx = null, job = null, deadline = 0, pending = null;
  let t0 = 0, endAll = 0, needStart = false, dirty = true, rolling = false;
  let held = -1, holdTarget = 0, holdY = 0, holdLastY = 0, holdVel = 0, holdT = 0, kbSel = 0, kbSteps = 0, kbTimer = 0, lastMove = { x: 0, y: 0, t: 0 }, pointerIn = false;
  const dr32 = new Float32Array(MAXD * 2);

  // ---------------------------------------------------------------- style and type
  function readStyle() { groundRGB = parseColour(getComputedStyle(probeG).backgroundColor, '#e59a10'); hairRGB = parseColour(getComputedStyle(probeH).backgroundColor, '#d6261b'); }
  function typeOf() {
    const cs = getComputedStyle(titleEl);
    const sw = parseFloat(cs.fontStretch) || 75; const stretch = (STRETCH.find((s) => sw <= s[0]) || STRETCH[4])[1];
    return { family: cs.fontFamily || 'sans-serif', weight: cs.fontWeight || '800', upper: cs.textTransform, stretch };
  }
  const cased = (s, ty) => (ty.upper === 'lowercase' ? s.toLowerCase() : ty.upper === 'none' ? s : s.toUpperCase());
  const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  let lateFace = '';
  async function fontReady(ty) {
    if (!document.fonts || !document.fonts.load) return;
    const face = `${ty.weight} 100px ${ty.family}`, loads = document.fonts.load(face, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    let t = 0; const timeout = new Promise((res) => { t = setTimeout(() => res('late'), 1400); });
    try {
      // on a slow line the letters start in the stack's fallback face, and are made again once when their own face is there
      if (await Promise.race([loads, timeout]) === 'late' && lateFace !== face) { lateFace = face; loads.then((f) => { if (f.length && !dead) rebuild(false); }, () => {}); }
    } catch { /* the stack's fallback face is used */ }
    clearTimeout(t);
  }

  // ---------------------------------------------------------------- plan: which drums, in how many rows, how big
  function partition(words, kRows) {
    const n = words.length; const len = (a, b) => words.slice(a, b).join(' ').length;
    if (kRows === 1) return [words.join(' ')];
    if (n === 1) { const chars = [...words[0]]; const per = Math.ceil(chars.length / kRows); return Array.from({ length: kRows }, (_, i) => chars.slice(i * per, (i + 1) * per).join('')).filter(Boolean); }
    if (n < kRows) return null;
    let best = null, bestM = 1e9;
    if (kRows === 2) { for (let a = 1; a < n; a++) { const m = Math.max(len(0, a), len(a, n)); if (m < bestM) { bestM = m; best = [[0, a], [a, n]]; } } }
    else { for (let a = 1; a < n - 1; a++) for (let b = a + 1; b < n; b++) { const m = Math.max(len(0, a), len(a, b), len(b, n)); if (m < bestM) { bestM = m; best = [[0, a], [a, b], [b, n]]; } } }
    return best ? best.map(([a, b]) => words.slice(a, b).join(' ')) : null;
  }
  function fit(rows) {
    const f0 = 1; const evalAt = (f) => {
      const hw = rows.map((r) => (r.length * PITCH - (RW + 2 * G)) / 2 + SLOTPAD);
      const maxHw = Math.max(...hw); const Hb = rows.length * 2 * WIN + (rows.length - 1) * ROWGAP;
      const padX = 0.33 * f, padY = 0.31 * f, mL = 0.7 * f, mR = 0.8 * f, mT = 0.42 * f, mB = 0.62 * f;
      const phx = maxHw + padX, phy = Hb / 2 + padY; const totW = 2 * phx + mL + mR, totH = 2 * phy + mT + mB;
      const R = Math.min(W / totW, H / totH);
      return { hw, maxHw, Hb, phx, phy, totW, totH, R, mL, mT, f };
    };
    let a = evalAt(f0); const f = clamp(a.R / 30, 0.4, 1); if (f < 1) a = evalAt(f);
    return a;
  }
  function plan(title) {
    const words = title.split(' ').filter(Boolean); if (!words.length) words.push(' ');
    let best = null;
    for (let kr = 1; kr <= 3; kr++) {
      if (words.length === 1 && kr > 1) continue;
      const parts = partition(words, kr); if (!parts) continue;
      if (parts.length !== kr) continue;
      const rows = parts.map((s) => [...s]); if (rows.some((r) => !r.length)) continue;
      const g = fit(rows); const cand = { rows, g };
      const need = kr === 1 ? 0 : (words.length === 1 ? 1.5 : 1.12);
      if (!best || g.R > best.g.R * need) best = cand;
    }
    return best || { rows: [[...title]], g: fit([[...title]]) };
  }

  // ---------------------------------------------------------------- rings and atlas
  function makeRings(rows, ty) {
    const flat = rows.flat(); const drumsOut = [];
    const lowerStyle = ty.upper === 'lowercase';
    flat.forEach((ch, d) => {
      const rnd = seeded((ch.codePointAt(0) || 32) * 131 + d * 977 + 17);
      const isDigit = /[0-9]/.test(ch); const isLower = ch !== ch.toUpperCase() || (lowerStyle && /[a-z]/i.test(ch));
      const pool = isDigit ? '0123456789'.split('') : (isLower ? 'abcdefghijklmnopqrstuvwxyz' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ').split('');
      const jt = Math.floor(rnd() * NS); const ring = new Array(NS).fill(null); ring[jt] = ch;
      const avail = pool.filter((c) => c !== ch);
      for (let j = 0; j < NS; j++) { if (ring[j] !== null) continue; const i = Math.floor(rnd() * avail.length); ring[j] = avail.splice(i, 1)[0]; }
      drumsOut.push({ ch, ring, jt, at: jt * SLOT });
    });
    return drumsOut;
  }
  function* buildAtlas(ty, drumList) {
    const set = new Set(); for (const d of drumList) for (const c of d.ring) set.add(c);
    const chars = [...set]; const map = new Map(chars.map((c, i) => [c, i]));
    const cols = 8, rowsN = Math.ceil(chars.length / cols); const aw = cols * CELLW, ah = rowsN * CELLH;
    const data = new Uint8Array(aw * ah).fill(255);
    // cap height 'H' measured once
    const fontAt = (S) => `${ty.weight} ${S}px ${ty.family}`;
    const capR = atWidth(pen, ty.family, ty.stretch, () => { pen.font = fontAt(100); try { pen.fontStretch = ty.stretch; } catch { /* old browser */ } return Math.max(0.3, pen.measureText('H').actualBoundingBoxAscent / 100); }); const fs = CAPPX / capR;
    const nw = CELLW, nh = CELLH; const n = nw * nh; const outer = new Float32Array(n), inner = new Float32Array(n);
    const len = Math.max(nw, nh) + 1; const f = new Float64Array(len), v = new Uint32Array(len), z = new Float64Array(len + 1);
    for (let ci = 0; ci < chars.length; ci++) {
      const c = chars[ci];
      cctx.setTransform(1, 0, 0, 1, 0, 0); cctx.fillStyle = '#000'; cctx.fillRect(0, 0, nw, nh); cctx.fillStyle = '#fff'; cctx.textBaseline = 'alphabetic'; cctx.textAlign = 'left';
      atWidth(cctx, ty.family, ty.stretch, () => {
        cctx.font = fontAt(fs); try { cctx.fontStretch = ty.stretch; } catch { /* old browser */ }
        const m = inkOf(cctx, c); const L0 = m.actualBoundingBoxLeft || 0, R0 = m.actualBoundingBoxRight || m.width || 0;
        cctx.fillText(c, nw / 2 - (R0 - L0) / 2, nh / 2 + CAPPX / 2);
      });
      const img = cctx.getImageData(0, 0, nw, nh).data;
      for (let i = 0; i < n; i++) {
        const a = img[i * 4] / 255;
        if (a >= 0.999) { outer[i] = 0; inner[i] = INF; } else if (a <= 0.001) { outer[i] = INF; inner[i] = 0; } else { const d = 0.5 - a; outer[i] = d > 0 ? d * d : 0; inner[i] = d < 0 ? d * d : 0; }
      }
      for (const grid of [outer, inner]) { for (let x = 0; x < nw; x++) edt1d(grid, x, nw, nh, f, v, z); for (let y = 0; y < nh; y++) edt1d(grid, y * nw, 1, nw, f, v, z); }
      const ox = (ci % cols) * CELLW, oy = Math.floor(ci / cols) * CELLH;
      for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
        const i = y * nw + x; const s = Math.sqrt(inner[i]) - Math.sqrt(outer[i]);
        data[(oy + y) * aw + ox + x] = Math.round(clamp(0.5 + s / (2 * SPREAD), 0, 1) * 255);
      }
      if (performance.now() > deadline) yield;
    }
    return { data, aw, ah, map, cols };
  }
  function pump(budget) {
    if (!job) return;
    deadline = performance.now() + budget;
    while (job && performance.now() < deadline) {
      const r = job.gen.next();
      if (r.done) { const j = job; job = null; if (j.id === buildId && !dead) finishAtlas(r.value, j); break; }
    }
  }

  // ---------------------------------------------------------------- GL
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function initGL() {
    gl = cvs.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    par = gl.getExtension('KHR_parallel_shader_compile');
    const p = gl.createProgram(); const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
    gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p); gl.deleteShader(vs); gl.deleteShader(fs);
    progs = { p, u: null };
    return true;
  }
  const programDone = () => !par || gl.getProgramParameter(progs.p, par.COMPLETION_STATUS_KHR);
  function verify() {
    if (!gl.getProgramParameter(progs.p, gl.LINK_STATUS)) return false;
    progs.u = {}; const cnt = gl.getProgramParameter(progs.p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < cnt; i++) { const info = gl.getActiveUniform(progs.p, i); progs.u[info.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(progs.p, info.name); }
    return true;
  }
  function freeTex() { if (!gl) return; if (atlasTex) gl.deleteTexture(atlasTex); if (ringTex) gl.deleteTexture(ringTex); atlasTex = ringTex = null; }

  function finishAtlas(r, j) {
    if (!gl && !ctxLost && !initGL()) { root.setAttribute('data-flat', ''); return; }
    if (gl && !linked) { if (!programDone()) { pending = [r, j]; wake(); return; } if (!verify()) { gl = null; root.setAttribute('data-flat', ''); return; } linked = true; }
    if (!gl) return;
    freeTex(); charIdx = r.map;
    atlasTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, r.aw, r.ah, 0, gl.RED, gl.UNSIGNED_BYTE, r.data); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const nD = drums.length; const rd = new Uint8Array(NS * Math.max(1, nD));
    drums.forEach((d, i) => d.ring.forEach((c, jj) => { rd[i * NS + jj] = charIdx.get(c) || 0; }));
    ringTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, ringTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, NS, Math.max(1, nD), 0, gl.RED, gl.UNSIGNED_BYTE, rd);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    atlasInfo = { aw: r.aw, ah: r.ah, cols: r.cols };
    ready = true; root.removeAttribute('data-flat'); layoutGL();
    const key = `${titleKey}`; const changed = key !== lastKey; lastKey = key;
    if (changed || j.first) startSpin(); else dirty = true;
    wake();
  }
  let atlasInfo = null, titleKey = '';

  // ---------------------------------------------------------------- layout in pixels
  function layoutGL() {
    if (!W || !rowsPlan.length) return;
    const g = rowsPlan.g; const R = g.R;
    k = Math.min(dpr, 2, Math.sqrt(3.4e6 / Math.max(1, W * H))); k = Math.max(0.6, k);
    const cw = Math.max(2, Math.round(W * k)), ch = Math.max(2, Math.round(H * k)); if (cvs.width !== cw || cvs.height !== ch) { cvs.width = cw; cvs.height = ch; }
    let cx = (W - g.totW * R) / 2 + (g.mL + g.phx) * R, cy = (H - g.totH * R) / 2 + (g.mT + g.phy) * R;
    const row0 = -g.Hb / 2 + WIN; cy = (Math.round((cy + row0 * R) * k) - row0 * R * k) / k;
    cx = Math.round(cx * k) / k;
    const rows = rowsPlan.rows; let d0 = 0; const rowInfo = [];
    rows.forEach((r, i) => { rowInfo.push({ y: -g.Hb / 2 + WIN + i * (2 * WIN + ROWGAP), n: r.length, d0, hw: g.hw[i] }); d0 += r.length; });
    L = { R, cx, cy, ph: [g.phx, g.phy], rows: rowInfo, maxHw: g.maxHw, Hb: g.Hb };
    // the hit area, the focus ring
    keyBtn.style.left = `${cx - g.maxHw * R}px`; keyBtn.style.top = `${cy - g.Hb / 2 * R}px`; keyBtn.style.width = `${2 * g.maxHw * R}px`; keyBtn.style.height = `${g.Hb * R}px`;
    placeRing(); dirty = true;
  }
  function drumRect(d) {
    for (const r of L.rows) if (d >= r.d0 && d < r.d0 + r.n) {
      const Wr = r.n * PITCH - (RW + 2 * G); const i = d - r.d0; const R = L.R;
      return { x: L.cx + (-Wr / 2 + i * PITCH) * R, y: L.cy + (r.y - WIN) * R, w: FW * R, h: 2 * WIN * R };
    }
    return null;
  }
  function placeRing() {
    if (!L || !drums.length) return; kbSel = clamp(kbSel, 0, drums.length - 1); const rc = drumRect(kbSel); if (!rc) return;
    const pad = Math.max(2, L.R * 0.05);
    ringEl.style.left = `${rc.x - pad}px`; ringEl.style.top = `${rc.y - pad}px`; ringEl.style.width = `${rc.w + 2 * pad}px`; ringEl.style.height = `${rc.h + 2 * pad}px`;
  }
  function drumAt(x, y) {
    if (!L) return -1; const R = L.R;
    for (const r of L.rows) {
      const top = L.cy + (r.y - WIN) * R, bot = L.cy + (r.y + WIN) * R; if (y < top || y > bot) continue;
      const Wr = r.n * PITCH - (RW + 2 * G); const xi = (x - L.cx) / R + Wr / 2; if (xi < -0.1 || xi > Wr + 0.1) continue;
      return r.d0 + clamp(Math.floor(xi / PITCH), 0, r.n - 1);
    }
    return -1;
  }

  // ---------------------------------------------------------------- the drums: spin, stop, spring
  const OV = 0.115 * SLOT, D2 = 0.16;
  function startSpin() {
    const n = drums.length; t0 = performance.now(); needStart = false; endAll = 0;
    drums.forEach((d, i) => {
      const rnd = seeded(i * 7 + 3)();
      d.m = reduce.matches ? 0 : 0.5 + 0.85 * (n > 1 ? i / (n - 1) : 0.5);
      d.A = 2 * Math.PI * 2 * (0.85 + 0.3 * rnd);
      d.dl = 0; d.dw = 0; d.kk = 480; d.cc = 25; d.clicked = false;
      endAll = Math.max(endAll, d.m + D2);
    });
    dirty = true;
  }
  function baseAngle(d, t) {
    if (t >= d.m + D2) return d.at;
    if (t < d.m) { const u = t / d.m; return d.at + OV - (d.A + OV) * Math.pow(1 - u, 2.6); }
    const u = (t - d.m) / D2; const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    return d.at + OV * (1 - e) - 0.22 * OV * Math.sin(Math.PI * clamp((u - 0.55) / 0.45, 0, 1));
  }
  const warp = (phi) => phi - (0.3 * SLOT / (Math.PI * 2)) * Math.sin((Math.PI * 2 * phi) / SLOT);
  function step(dt, now) {
    const t = (now - t0) / 1000; let moving = t < endAll;
    for (let i = 0; i < drums.length; i++) {
      const d = drums[i];
      if (i === held) {
        const prev = d.dl; d.dl += (holdTarget - d.dl) * (1 - Math.exp(-dt / 0.05)); d.dw = (d.dl - prev) / Math.max(dt, 1e-3); moving = true;
      } else if (Math.abs(d.dl) > 1e-4 || Math.abs(d.dw) > 1e-3) {
        let a = dt; while (a > 1e-6) { const h = Math.min(0.004, a); d.dw += (-d.kk * d.dl - d.cc * d.dw) * h; d.dl += d.dw * h; a -= h; }
        if (Math.abs(d.dl) < 1e-4 && Math.abs(d.dw) < 1e-2) { d.dl = 0; d.dw = 0; } else moving = true;
      }
      const base = baseAngle(d, t), prevB = baseAngle(d, t - 1 / 120);
      const disp = i === held ? warp(d.at + d.dl) - d.at : d.dl;
      dr32[i * 2] = base + disp; dr32[i * 2 + 1] = (base - prevB) * 120 + d.dw;
    }
    return moving;
  }

  // ---------------------------------------------------------------- frame
  function draw() {
    if (!gl || !ready || ctxLost || !L || !atlasInfo) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cvs.width, cvs.height);
    const P = progs; gl.useProgram(P.p); const u = P.u; const m = METALS[o.metal] || METALS.Steel;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, ringTex);
    gl.uniform1i(u.u_atlas, 0); gl.uniform1i(u.u_ring, 1);
    gl.uniform2f(u.u_res, cvs.width, cvs.height); gl.uniform1f(u.u_R, L.R * k); gl.uniform2f(u.u_c, L.cx * k, L.cy * k); gl.uniform2f(u.u_ph, L.ph[0], L.ph[1]);
    gl.uniform1i(u.u_rows, L.rows.length);
    const rr = new Float32Array(12); L.rows.forEach((r, i) => { rr[i * 4] = r.y; rr[i * 4 + 1] = r.n; rr[i * 4 + 2] = r.d0; rr[i * 4 + 3] = r.hw; }); gl.uniform4fv(u.u_row, rr);
    gl.uniform2fv(u.u_dr, dr32);
    gl.uniform4f(u.u_atl, CELLW, CELLH, atlasInfo.cols, SPREAD); gl.uniform2f(u.u_atlSize, atlasInfo.aw, atlasInfo.ah);
    const gl3 = lin(groundRGB), hl = lin(hairRGB);
    gl.uniform3f(u.u_ground, gl3[0], gl3[1], gl3[2]); gl.uniform3f(u.u_hair, hl[0], hl[1], hl[2]); gl.uniform3f(u.u_f0, m.f0[0], m.f0[1], m.f0[2]);
    gl.uniform1f(u.u_plateA, m.plate); gl.uniform1f(u.u_pale, m.pale); gl.uniform1f(u.u_hairPx, o.hairw > 0 ? Math.min(+o.hairw, Math.max(1, L.R * 0.03)) * k : 0); gl.uniform1f(u.u_nt, Math.round(clamp(+o.teeth || 44, 16, 96))); gl.uniform1f(u.u_expo, 0.012);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function wake() { if (!raf && !dead && visible) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (dead) return;
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    if (job) pump(6);
    if (pending && (!gl || programDone() || !par)) { const q = pending; pending = null; finishAtlas(q[0], q[1]); }
    let moving = false;
    if (ready && L) {
      if (needStart) { needStart = false; step(0, now); draw(); gl.finish(); t0 = performance.now(); }
      moving = step(dt, now) || dirty;
      if (moving || dirty || rolling) { draw(); dirty = false; } // once more when the last drum stops: that picture is the exact one
      rolling = moving;
      if (!moving && held < 0) { /* at rest: the picture stays, no loop */ }
    }
    if (job || pending || moving || held >= 0) raf = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- build / sizes
  function rebuild(first = false) {
    const id = ++buildId; job = null; ready = false; if (!titleEl) return;
    const ty = typeOf(); const title = cased(squash(titleEl.textContent), ty).slice(0, 80);
    const text = [...title].slice(0, MAXCH).join('');
    readStyle(); if (!gl && !ctxLost) initGL();
    const p = plan(text); rowsPlan = p.rows; rowsPlan = Object.assign(p.rows, { g: p.g, rows: p.rows });
    const old = drums; drums = makeRings(p.rows, ty);
    drums.forEach((d, i) => { d.m = 0; d.A = 0; d.dl = 0; d.dw = 0; d.kk = 480; d.cc = 25; void old; void i; });
    titleKey = `${text}|${ty.family}|${ty.weight}|${ty.stretch}`;
    rowsPlan.rows = p.rows; layoutGL();
    fontReady(ty).then(() => { if (dead || id !== buildId) return; job = { id, first, gen: buildAtlas(ty, drums) }; wake(); });
  }
  let sizeT = 0;
  const ro = new ResizeObserver((entries) => {
    const b = boxOf(root); if (b.w < 8 || b.h < 8) return;
    const e = entries[entries.length - 1], bs = e && e.contentBoxSize && e.contentBoxSize[0];
    const nw = Math.round(bs ? bs.inlineSize : b.w), nh = Math.round(bs ? bs.blockSize : b.h);
    if (nw === W && nh === H) return;
    const first = !W; W = nw; H = nh; dpr = Math.min(2, window.devicePixelRatio || 1);
    clearTimeout(sizeT);
    if (first) rebuild(true);
    else sizeT = setTimeout(() => { if (dead) return; const ty = typeOf(); const text = [...cased(squash(titleEl.textContent), ty)].slice(0, MAXCH).join(''); const p = plan(text); rowsPlan = Object.assign(p.rows, { g: p.g, rows: p.rows }); layoutGL(); wake(); }, 40);
  });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) { dirty = true; wake(); } });

  // ---------------------------------------------------------------- hands
  function localPoint(e) { const r = root.getBoundingClientRect(); const sx = (root.offsetWidth || 1) / (r.width || 1), sy = (root.offsetHeight || 1) / (r.height || 1); return [(e.clientX - r.left) * sx, (e.clientY - r.top) * sy]; }
  const spinning = (d) => (performance.now() - t0) / 1000 < d.m + D2;
  function rattle(x, speed) {
    if (reduce.matches || !L) return; const R = L.R;
    drums.forEach((d, i) => {
      if (i === held || spinning(d)) return; const rc = drumRect(i); if (!rc) return;
      const dx = (x - (rc.x + rc.w / 2)) / (R * PITCH * 1.4); const w = Math.exp(-dx * dx); if (w < 0.08) return;
      const kick = (2.2 + 3.6 * Math.min(1, speed)) * w * (0.75 + 0.5 * Math.random()) * (Math.random() < 0.5 ? -1 : 1) * (i % 2 ? 1 : -1);
      d.dw = clamp(d.dw + kick, -9, 9); d.kk = 1100; d.cc = 9.5;
    });
    wake();
  }
  const onMove = (e) => {
    const [x, y] = localPoint(e); const now = performance.now();
    if (held >= 0) { holdVel = (y - holdLastY) / Math.max(1, now - holdT) * 1000; holdLastY = y; holdT = now; const R = L.R; holdTarget = holdBase + ((y - holdY) / R) * 0.95; wake(); return; }
    const dist = Math.hypot(x - lastMove.x, y - lastMove.y); const dtm = Math.max(8, now - lastMove.t); const speed = dist / dtm;
    const over = drumAt(x, y) >= 0;
    if (over && (dist > 3) && now - lastMove.t > 24) rattle(x, clamp(speed / 1.5, 0, 1));
    if (!pointerIn && over) { pointerIn = true; rattle(x, 0.7); }
    lastMove = { x, y, t: now };
  };
  let holdBase = 0;
  const onDown = (e) => {
    if (e.button > 0 || !L) return; const [x, y] = localPoint(e); const d = drumAt(x, y); if (d < 0 || spinning(drums[d])) return;
    held = d; kbSel = d; placeRing(); holdY = y; holdLastY = y; holdT = performance.now(); holdVel = 0; holdBase = drums[d].dl; holdTarget = holdBase; drums[d].dw = 0;
    try { keyBtn.setPointerCapture(e.pointerId); } catch { /* no capture */ }
    announce(d, true); wake();
  };
  function release() {
    if (held < 0) return; const d = drums[held]; const R = L.R;
    d.dl = d.dl - Math.round(d.dl / (Math.PI * 2)) * Math.PI * 2;
    if (!reduce.matches) { d.dw = clamp((holdVel / R) * 0.9, -14, 14); d.kk = 480; d.cc = 25; } else { d.dw = 0; d.kk = 2200; d.cc = 94; }
    const i = held; held = -1; announce(i, false); wake();
  }
  const onUp = (e) => { try { keyBtn.releasePointerCapture(e.pointerId); } catch { /* none */ } release(); };
  const onLeave = () => { pointerIn = false; };
  function announce(d, turning) { if (!liveEl || !drums[d]) return; const c = drums[d].ch === ' ' ? 'blank' : drums[d].ch; liveEl.textContent = turning ? `Drum ${d + 1} of ${drums.length} is turning` : `Drum ${d + 1} of ${drums.length} shows ${c}`; }
  const onKey = (e) => {
    const n = drums.length; if (!n) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); release(); kbSel = clamp(kbSel + (e.key === 'ArrowRight' ? 1 : -1), 0, n - 1); kbSteps = 0; placeRing(); announce(kbSel, false); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); const d = drums[kbSel]; if (spinning(d)) return;
      if (held !== kbSel) { held = kbSel; holdBase = d.dl; holdTarget = d.dl; kbSteps = 0; }
      kbSteps += e.key === 'ArrowDown' ? 1 : -1; holdTarget = holdBase + kbSteps * SLOT; clearTimeout(kbTimer); kbTimer = setTimeout(() => { release(); }, 700); announce(kbSel, true); wake(); return;
    }
    if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') { if (held >= 0) { e.preventDefault(); clearTimeout(kbTimer); release(); } }
  };
  const onBlur = () => { clearTimeout(kbTimer); release(); };
  const onLost = (e) => { e.preventDefault(); ctxLost = true; ready = false; };
  const onRestored = () => { ctxLost = false; gl = null; linked = false; pending = null; rebuild(false); };
  keyBtn.addEventListener('pointerdown', onDown); keyBtn.addEventListener('pointermove', onMove); keyBtn.addEventListener('pointerup', onUp); keyBtn.addEventListener('pointercancel', onUp); keyBtn.addEventListener('pointerleave', onLeave);
  keyBtn.addEventListener('keydown', onKey); keyBtn.addEventListener('blur', onBlur);
  cvs.addEventListener('webglcontextlost', onLost); cvs.addEventListener('webglcontextrestored', onRestored);
  ro.observe(root); io.observe(root);

  return {
    update(next) {
      o = { ...o, ...next };
      readStyle();
      if (!titleEl) return;
      const ty = typeOf(); const text = [...cased(squash(titleEl.textContent), ty)].slice(0, MAXCH).join('');
      const key = `${text}|${ty.family}|${ty.weight}|${ty.stretch}`;
      if (key !== titleKey && W) rebuild(false);
      else { dirty = true; wake(); }
    },
    replay() { if (!ready) return; startSpin(); wake(); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); raf = 0; clearTimeout(sizeT); clearTimeout(kbTimer); ro.disconnect(); io.disconnect(); job = null; buildId++;
      keyBtn.removeEventListener('pointerdown', onDown); keyBtn.removeEventListener('pointermove', onMove); keyBtn.removeEventListener('pointerup', onUp); keyBtn.removeEventListener('pointercancel', onUp); keyBtn.removeEventListener('pointerleave', onLeave);
      keyBtn.removeEventListener('keydown', onKey); keyBtn.removeEventListener('blur', onBlur);
      cvs.removeEventListener('webglcontextlost', onLost); cvs.removeEventListener('webglcontextrestored', onRestored);
      if (gl) { freeTex(); if (progs) gl.deleteProgram(progs.p); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      gl = null; pending = null; probeG.remove(); probeH.remove(); cvs.remove(); root.removeAttribute('data-flat');
      for (const el of [keyBtn, ringEl]) { el.removeAttribute('style'); }
      if (liveEl) liveEl.textContent = '';
    },
  };
}
