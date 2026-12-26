// Chiselled inscription. The words are rasterised, turned into an exact signed distance field, and every letter becomes a V-cut:
// the depth at any point is its distance from the edge, so the two walls meet in a razor line down the middle of each stroke.
// A fragment shader lights that heightfield with a low raking sun that sits where the pointer is, marches shadows inside the cut,
// and lays it over a procedurally baked stone (nodules, calcite veins, ammonites, pits, grain at two scales).
const KINDS = { 'Rosso Verona': { id: 0, tint: '#a63a2b' }, 'Honey travertine': { id: 1, tint: '#d3a566' } };
const PAINTS = { Bare: 0, 'Red lead': 1, 'Gold leaf': 2 };
const MIN_CAP = 14;            // no letter is ever smaller than this many px tall
const INF = 1e9;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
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

/** The size in the layout, also while the block around it flies in or turns. */
const boxOf = (el) => ({ w: el.offsetWidth || parseFloat(getComputedStyle(el).width) || 0, h: el.offsetHeight || parseFloat(getComputedStyle(el).height) || 0 });

// ---------------------------------------------------------------- shaders
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const NOISE = `
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec3 worley(vec2 p) { vec2 i = floor(p), f = fract(p); float d1 = 8., d2 = 8., id = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 r = g + h22(i + g) - f; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; id = h21(i + g + 41.); } else if (d < d2) d2 = d; }
  return vec3(sqrt(d1), sqrt(d2), id); }`;

// Pass one, once per size and colour: the stone itself. RGB = albedo (gamma coded), A = relief (0.5 flat, 5 px full range).
const BAKE = `#version 300 es
precision highp float;
uniform vec2 u_res; uniform float u_k; uniform vec3 u_T; uniform int u_kind;
uniform vec4 u_fos[6]; uniform int u_nf; uniform float u_guides[8]; uniform int u_ng;
out vec4 o;
${NOISE}
// One ammonite lying in the bedding plane: a ribbed whorl that opens up, pale calcite on the matrix.
void ammonite(vec2 p, vec4 f, inout float pale, inout float rel, inout float dark) {
  vec2 q = (p - f.xy) / f.z; float rot = f.w * 6.2831; q = mat2(cos(rot), -sin(rot), sin(rot), cos(rot)) * q;
  float r = length(q); if (r > 1.08 || r < .03) return;
  float th = atan(q.y, q.x) + 3.14159265; const float G = 1.85;
  float w = log(r) / log(G) - th / 6.2831853 + 1.; float aw = fwidth(w) * 1.2;
  float body = smoothstep(aw, -aw, w) * step(.035, r);
  float a = -w; float u = fract(a); float wall = 1. - smoothstep(0., .09 + aw, min(u, 1. - u));
  float rib = .5 + .5 * cos(th * 20. + r * 5. + f.w * 9.);
  float tube = sin(3.14159 * u);
  float v = body * (1. - wall);
  pale = max(pale, body * (.55 + .4 * rib) * (1. - .8 * wall));
  dark = max(dark, body * wall * .9);
  rel += body * (tube * (.5 + .5 * rib) * 1.3 - wall * 1.2) * mix(1., .35, step(.08, aw));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_k;
  float t = .5, vein = 0., pit = 0., rel = 0., pale = 0., dark = 0.;
  float grain1 = h21(floor(p * 1.7)) - .5, grain2 = vn(p * .55) - .5, grain3 = vn(p * .09 + 3.) - .5;
  if (u_kind == 0) {                                   // Rosso Verona: red nodular limestone, clay seams, white calcite
    vec2 w = p + 110. * vec2(fbm(p * .006), fbm(p * .006 + 9.2)) - 55.;
    vec3 wl = worley(w / 190.); float edge = wl.y - wl.x;
    float nod = smoothstep(.0, .42, edge), seam = (1. - smoothstep(0., .035, edge)) * smoothstep(.42, .62, vn(p * .011 + 5.));
    float cloud = fbm(p * .005 + 3.), mott = fbm(p * .028 + 11.);
    t = .40 + (cloud - .5) * .42 + (mott - .5) * .12 + (wl.z - .5) * .07 + nod * .03 - seam * .07;
    float run = p.y + p.x * .42 + 190. * (fbm(p * .0036 + 3.) - .5) + 26. * (fbm(p * .021 + 7.) - .5); float vd = abs(mod(run + 60., 560.) - 280.);
    float vw = mix(.5, 4.6, pow(vn(p * .013 + 2.), 2.)); vein = (1. - smoothstep(vw * .45, vw + .9, vd)) * smoothstep(.22, .5, vn(p * .0058 + 8.)) * .92;
    float br = abs(mod(p.x - p.y * .55 + 150. * (fbm(p * .0052 + 21.) - .5), 760.) - 380.); vein = max(vein, (1. - smoothstep(.3, 1.5, br)) * smoothstep(.56, .7, vn(p * .0075 + 31.)) * .7);
    rel += nod * .12 + (mott - .5) * .55 - seam * .22;
    vec3 pw = worley(p / 8.5); pit = step(.93, pw.z) * (1. - smoothstep(.06, .18, pw.x));
    vec3 pb = worley(p / 27. + 5.); pit = max(pit, step(.965, pb.z) * (1. - smoothstep(.06, .17, pb.x)));
  } else {                                             // Honey travertine: strata, long open pits
    float y = p.y + 34. * fbm(p * vec2(.0032, .016) + 4.) + 9. * fbm(p * vec2(.02, .05));
    float band = fbm(vec2(p.x * .0016, y * .017) + 2.); float fine = fbm(vec2(p.x * .006, y * .11));
    t = .5 + (band - .5) * 1.05 + (fine - .5) * .30 + (fbm(p * .03 + 11.) - .5) * .14;
    float seamL = smoothstep(.62, .70, fbm(vec2(p.x * .004, y * .045) + 6.)); vein = seamL * .55;
    t -= seamL * .12;
    vec3 pw = worley(vec2(p.x / 34., y / 8.) + 3.); pit = step(.52, pw.z) * (1. - smoothstep(.10, .30, pw.x));
    vec3 pb = worley(vec2(p.x / 15., y / 5.) + 9.); pit = max(pit, step(.70, pb.z) * (1. - smoothstep(.08, .22, pb.x)) * .85);
    rel += (band - .5) * 1.6 + (fine - .5) * .8;
  }
  t += grain1 * .08 + grain2 * .10 + grain3 * .10;
  rel += grain1 * .22 + grain2 * .5;
  // crinoid discs and shell sections: a second scale of fossils, scattered in cells
  { vec2 cp = p / 52.; vec2 ci = floor(cp);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = ci + vec2(float(x), float(y)); vec2 r = h22(g + 71.);
      if (r.x < .055) { vec2 c = (g + h22(g + 5.)) * 52.; float rad = 2. + 3.4 * r.y; float d = length(p - c);
        float ring = smoothstep(rad, rad - .9, d) - smoothstep(rad * .34, rad * .22, d);
        pale = max(pale, ring * .75); dark = max(dark, smoothstep(rad * .34, rad * .2, d) * .7); rel += ring * .5; } } }
  { vec2 cp = p / 150.; vec2 ci = floor(cp);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = ci + vec2(float(x), float(y)); vec2 r = h22(g + 13.);
      if (r.x < .13) { vec2 c = (g + h22(g + 9.)) * 150.; float an = r.y * 6.28; vec2 d = p - c; d = mat2(cos(an), -sin(an), sin(an), cos(an)) * d;
        float L = 8. + 18. * h21(g + 3.); vec2 e = d / vec2(L, L * .38); float rr = length(e); float arc = abs(rr - 1. + .06 * sin(d.x * .5));
        float shell = (1. - smoothstep(0., .075, arc)) * step(0., e.x + .15) * smoothstep(1.1, .9, rr + .2 * e.y);
        float fill = smoothstep(1., .85, rr) * .10; pale = max(pale, max(shell, fill)); rel += shell * .8 - fill * .15 ; } } }
  for (int i = 0; i < 6; i++) { if (i >= u_nf) break; ammonite(p, u_fos[i], pale, rel, dark); }
  float scr = 0.;
  for (int i = 0; i < 8; i++) { if (i >= u_ng) break; float d = abs(p.y - u_guides[i]); scr = max(scr, exp(-d * d / .45)); }
  rel -= scr * .0;
  vec3 Tl = u_T;
  float dk = 1. - smoothstep(.02, .15, dot(Tl, vec3(.2126, .7152, .0722))); // a dark stone keeps its pale marks quiet, or they would eat the letters
  vec3 cDark = pow(Tl, vec3(1.45)) * .62, cMid = Tl, cLight = mix(Tl, vec3(.97, .80, .66), mix(.30, .022, dk));
  float tt = clamp(t, 0., 1.);
  vec3 col = tt < .5 ? mix(cDark, cMid, tt * 2.) : mix(cMid, cLight, (tt - .5) * 2.);
  vec3 calcite = mix(vec3(.90, .84, .76), Tl, .16);
  col = mix(col, calcite, clamp(vein, 0., 1.) * mix(.88, .2, dk));
  col = mix(col, mix(mix(calcite, Tl, .10), cLight, .55), clamp(pale, 0., 1.) * mix(.62, .3, dk));
  col = mix(col, pow(Tl, vec3(1.7)) * .22, clamp(dark, 0., 1.) * .8);
  col *= mix(1., .52, pit); rel -= pit * 1.3;
  
  o = vec4(pow(max(col, 0.), vec3(1. / 2.2)), clamp(.5 + rel / 5., 0., 1.));
}`;

const GAIN = `#version 300 es
precision highp float;
uniform vec2 u_c; uniform float u_r; uniform float u_amt;
out vec4 o;
void main() { vec2 d = gl_FragCoord.xy - u_c; o = vec4(u_amt * exp(-dot(d, d) / (2. * u_r * u_r)), 0., 0., 1.); }`;

const MAIN = `#version 300 es
precision highp float;
uniform sampler2D u_sd, u_stone, u_gain;
uniform vec2 u_res, u_size, u_light; uniform float u_k, u_el, u_slope, u_carve, u_diag, u_hr, u_expo;
uniform vec4 u_hit; uniform vec3 u_T; uniform int u_paint; uniform float u_small, u_soot, u_fine;
out vec4 o;
${NOISE}
float gmAt(vec2 pc, float g) {
  float tr = 0.;
  if (u_hit.w > 0.) { vec2 d = pc - u_hit.xy; float a = u_hit.z; tr = u_hit.w * exp(-a * 8.) * min(a * 45., 1.) * exp(-dot(d, d) / (2. * u_hr * u_hr)); }
  return 1. + .55 * g + .7 * tr;
}
float carveAt(vec2 pc) { float c = clamp(u_carve * 1.6 - (pc.x / u_size.x) * .6, 0., 1.); return c * c * (3. - 2. * c); }
float hAt(vec2 pc) {
  float sd = texture(u_sd, pc * u_k / u_res).r / u_k;
  float g = texture(u_gain, vec2(pc.x * u_k, u_res.y - pc.y * u_k) / u_res).r;
  return -u_slope * gmAt(pc, g) * carveAt(pc) * max(sd, 0.);
}
vec3 shade(vec2 fc, out float flag) {
  vec2 uvS = vec2(fc.x, u_res.y - fc.y) / u_res, uvT = fc / u_res, pc = vec2(fc.x, u_res.y - fc.y) / u_k, e = 1. / u_res;
  float c = texture(u_sd, uvS).r;
  float l = texture(u_sd, uvS - vec2(e.x, 0)).r, r = texture(u_sd, uvS + vec2(e.x, 0)).r, d = texture(u_sd, uvS - vec2(0, e.y)).r, u = texture(u_sd, uvS + vec2(0, e.y)).r;
  float gxb = c - l, gxf = r - c, gyb = c - d, gyf = u - c;
  bool rx = gxb * gxf < 0., ry = gyb * gyf < 0.;
  vec2 g = vec2(rx ? (abs(gxb) > abs(gxf) ? gxb : gxf) : .5 * (gxb + gxf), ry ? (abs(gyb) > abs(gyf) ? gyb : gyf) : .5 * (gyb + gyf));
  float sd = c / u_k;
  flag = ((rx || ry) && c > 1.5) || abs(c) < 1.6 ? 1. : 0.;
  float wob = ((vn(pc * .11) - .5) * 1.5 + (vn(pc * .43 + 4.) - .5) * .6) * u_fine; // damage is as big as the letters allow: a thin stroke must not break
  float chipM = smoothstep(.76, .94, vn(pc * .05 + 7.3)) * (.55 + .9 * vn(pc * .21));
  float gain = texture(u_gain, uvT).r;
  float gm = gmAt(pc, gain) * carveAt(pc);
  float dMain = u_slope * gm * max(sd + wob, 0.);
  float dChip = .42 * u_slope * gm * max(sd + chipM * 4.4 * u_fine, 0.);
  bool chip = dChip > dMain;
  float depth = max(dMain, dChip);
  float sl = (chip ? .42 : 1.) * u_slope * gm;
  vec4 st = texture(u_stone, uvT);
  vec2 gr = vec2(texture(u_stone, uvT + vec2(e.x, 0)).a - texture(u_stone, uvT - vec2(e.x, 0)).a, -(texture(u_stone, uvT + vec2(0, e.y)).a - texture(u_stone, uvT - vec2(0, e.y)).a)) * 2.5 * u_k;
  vec3 n = normalize(vec3((depth > 0. ? sl * g : vec2(0.)) - gr * .75, 1.));
  // the sun: low, raking, and where the pointer is
  vec2 dl = u_light - pc; float dist = length(dl); vec2 ld = dl / max(dist, 1e-3);
  float near = 1. - smoothstep(26., 160., dist);
  float el = u_el * mix(1.28, .74, smoothstep(120., 1100., dist)); el = mix(el, 1.25, near * .85);
  vec3 L = normalize(vec3(ld * cos(el), sin(el)));
  float tanEl = L.z / max(length(L.xy), 1e-3);
  float shadow = 1.;
  float h0 = hAt(pc);
  if (h0 < -.3) {
    float smax = min(-h0 / tanEl, 150.); float jit = fract(52.98 * fract(dot(fc, vec2(.0671, .00584)))) - .5;
    float occ = 0.;
    for (int i = 0; i < 30; i++) { float s = smax * (float(i) + .5 + jit * .7) / 30.; float hz = hAt(pc + ld * s); float rz = h0 + s * tanEl; float w = .22 + .028 * s; occ = max(occ, smoothstep(-w, w, hz - rz)); }
    shadow = 1. - occ;
  }
  float I = 2.3 * (1.32 - .66 * clamp(dist / (1.5 * u_diag + 300.), 0., 1.) + .35 * exp(-pow(dist / (.18 * u_diag + 90.), 2.)));
  if (u_hit.w > 0.) { vec2 dh = pc - u_hit.xy; I *= 1. + .85 * u_hit.w * exp(-u_hit.z * 10.) * exp(-dot(dh, dh) / (50. * u_hr * u_hr)); }
  vec3 sunC = vec3(1., .90, .75);
  float ndl = max(dot(n, L), 0.);
  float cutAmt = smoothstep(.15, 2.2, depth);
  vec3 alb = pow(st.rgb, vec3(2.2));
  vec3 fresh = mix(alb, vec3(.97, .84, .72), .52);
  float age = u_hit.z; float tr = u_hit.w > 0. ? u_hit.w * exp(-age * 2.2) * exp(-dot(pc - u_hit.xy, pc - u_hit.xy) / (2. * u_hr * u_hr * 2.2)) : 0.;
  float litF = smoothstep(.12, .55, ndl * shadow);
  vec3 satA = pow(alb, vec3(1.22)) * 1.05;
  alb = mix(mix(alb, satA, cutAmt), fresh, cutAmt * litF * .70 + clamp(gain, 0., 1.) * cutAmt * .18);
  alb = mix(alb, vec3(.98, .88, .76), clamp(tr, 0., 1.) * .42 * cutAmt);
  float paintM = 0.; vec3 pcol = vec3(0.);
  if (u_paint > 0) {
    paintM = smoothstep(.3, 1.1, depth) * (.80 + .20 * vn(pc * .9)) * (1. - .55 * smoothstep(.62, .82, vn(pc * .06 + 3.)) * (1. - smoothstep(1., 7., depth)));
    pcol = u_paint == 1 ? vec3(.58, .105, .05) : pow(vec3(.96, .72, .30), vec3(2.2));
  }
  vec3 alb2 = mix(alb, pcol, clamp(paintM, 0., 1.));
  // the small line is always filled, or nobody could read it: with black on a light stone, with bone white on a dark one. Small letters, and all letters in a pale stone, get soot in their shaded wall; small letters in a dark stone get lime wash instead, so both walls show.
  bool pale = dot(u_T, vec3(.2126, .7152, .0722)) < .085; float inCut = smoothstep(.2, 1.1, depth);
  alb2 = mix(alb2, pale ? vec3(.95, .88, .76) : vec3(.018, .010, .008), inCut * (pc.y > u_small ? .92 : pale ? max(.5 * litF, .85 * u_soot) : max(u_soot, .9 * smoothstep(.16, .42, dot(u_T, vec3(.2126, .7152, .0722)))) * (1. - litF)));
  vec3 amb = vec3(.36, .27, .27) * (.30 + .10 * n.z);
  float ao = 1. - .62 * smoothstep(0., 17., depth);
  float bounceK = smoothstep(2., 13., depth) * (1. - ndl);
  vec3 lit = sunC * I * ndl * shadow + amb * ao + sunC * I * .22 * bounceK * ao;
  vec3 col = alb2 * lit;
  if (u_paint == 2) { vec3 Hh = normalize(L + vec3(0., 0., 1.)); float sp = pow(max(dot(n, Hh), 0.), 22.) * shadow; col = mix(col, pcol * (lit * .45 + sunC * I * (.35 * sp + .9 * pow(sp, 3.))), clamp(paintM, 0., 1.)); }
  col *= u_expo; return mix(col, vec3(dot(col, vec3(.3, .55, .15))), .14);
}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main() {
  float flag; vec3 c = shade(gl_FragCoord.xy, flag);
  if (flag > .5) { float f2; c = (shade(gl_FragCoord.xy + vec2(-.25, -.125), f2) + shade(gl_FragCoord.xy + vec2(.125, -.25), f2) + shade(gl_FragCoord.xy + vec2(.25, .125), f2) + shade(gl_FragCoord.xy + vec2(-.125, .25), f2)) * .25; }
  vec3 outc = pow(aces(c), vec3(1. / 2.2)) + (h21(gl_FragCoord.xy) - .5) / 255.;
  o = vec4(outc, 1.);
}`;

// ---------------------------------------------------------------- distance transform (exact, Felzenszwalb), sliced by the caller
function edt1d(grid, offset, stride, length, f, v, z) {
  v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = grid[offset];
  for (let q = 1, k = 0, s = 0; q < length; q++) {
    f[q] = grid[offset + q * stride]; const q2 = q * q;
    do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < length; q++) { while (z[k + 1] < q) k++; const r = v[k], qr = q - r; grid[offset + q * stride] = f[r] + qr * qr; }
}

const parseTint = (() => {
  let cv = null, cx = null;
  return (css) => {
    cv = cv || document.createElement('canvas'); cv.width = cv.height = 1; cx = cx || cv.getContext('2d', { willReadFrequently: true });
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#a63a2b'; try { cx.fillStyle = css; } catch { /* keep the default */ }
    cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  };
})();
const lin = (c) => c.map((v) => Math.pow(v / 255, 2.2));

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
  let o = { kind: 'Rosso Verona', depth: 100, light: 22, paint: 'Bare', ...options };
  const stoneCv = document.createElement('canvas'); stoneCv.className = 'mt-chiselled__stone'; stoneCv.setAttribute('aria-hidden', 'true'); root.prepend(stoneCv);
  const dustCv = root.querySelector('.mt-chiselled__dust');
  const titleEl = root.querySelector('[data-text="title"]'), capEl = root.querySelector('[data-text="caption"]'), keyBtn = root.querySelector('.mt-chiselled__key');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const probe = document.createElement('i'); probe.setAttribute('aria-hidden', 'true'); probe.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none;background-color:var(--ground)'; root.append(probe);
  const mask = document.createElement('canvas'), mctx = mask.getContext('2d', { willReadFrequently: true });
  const pen = document.createElement('canvas').getContext('2d');
  const dctx = dustCv.getContext('2d');

  let dead = false, W = 0, H = 0, dpr = 1, k = 1, tw = 0, th = 0, raf = 0, last = 0, visible = true, buildId = 0, job = null, deadline = 0, ready = false;
  let tint = [166, 58, 43], tintLin = lin(tint), titleText = '', capText = '', lastKey = '', lastKind = o.kind;
  let sd = null, sdMax = 0, samples = [], kbIdx = 0, slope = .85, layout = null;
  let carve = 1, carveT0 = 0, carveDur = 1, intro = false, introT0 = 0;
  let lx = 0, ly = 0, vx = 0, vy = 0, tx = 0, ty = 0, pointerIn = false, kbx = 0, kby = 0, kbUsed = false, lightDirty = true;
  let hit = { x: 0, y: 0, t0: -1, amp: 0, r: 30 }; const parts = [];
  let par = null, pending = null, linked = false, needStart = false, gl = null, progs = null, tex = null, fbo = null, ctxLost = false;

  // ---------------------------------------------------------------- colours and type
  function readStyle() {
    tint = parseTint(getComputedStyle(probe).backgroundColor); tintLin = lin(tint);
  }
  function typeOf() {
    const cs = getComputedStyle(titleEl), fs = parseFloat(cs.fontSize) || 100, ls = cs.letterSpacing === 'normal' ? 0 : parseFloat(cs.letterSpacing) / fs;
    const sw = parseFloat(cs.fontStretch) || 100; const stretch = (STRETCH.find((s) => sw <= s[0]) || STRETCH[4])[1];
    return { family: cs.fontFamily || 'serif', weight: cs.fontWeight || '400', track: Number.isFinite(ls) ? ls : .05, upper: cs.textTransform, stretch };
  }
  const cased = (s, ty) => (ty.upper === 'lowercase' ? s.toLowerCase() : ty.upper === 'none' ? s : s.toUpperCase());
  const squash = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  let lateFace = '';
  async function fontReady(ty) {
    if (!document.fonts || !document.fonts.load) return;
    const face = `${ty.weight} 100px ${ty.family}`, loads = document.fonts.load(face, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ');
    let t = 0; const timeout = new Promise((res) => { t = setTimeout(() => res('late'), 1600); });
    try {
      // on a slow line the letters start in the stack's fallback face, and are made again once when their own face is there
      if (await Promise.race([loads, timeout]) === 'late' && lateFace !== face) { lateFace = face; loads.then((f) => { if (f.length && !dead) rebuild(false); }, () => {}); }
    } catch { /* the stack's fallback face is used */ }
    clearTimeout(t);
  }

  // ---------------------------------------------------------------- layout: the biggest letters the block allows
  function layoutText(title, caption, ty) {
    const fontAt = (S) => `${ty.weight} ${S}px ${ty.family}`;
    const apply = (S) => { pen.font = fontAt(S); pen.letterSpacing = '0px'; try { pen.fontStretch = ty.stretch; } catch { /* old browser */ } };
    const meas = (str) => { apply(100); const m = inkOf(pen, str); return { ink: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, L: m.actualBoundingBoxLeft, asc: m.actualBoundingBoxAscent, desc: Math.max(0, m.actualBoundingBoxDescent) }; };
    const capR = Math.max(.3, meas('H').asc / 100);
    const mg = clamp(Math.min(W, H) * .085, 14, 64), aw = W - mg * 2, ah = H - mg * 2;
    // a small line under the words, only when its letters can stay 14 px tall and the words keep at least 72% of the height
    let capL = null, rowH = 0;
    if (caption && H >= 330 && W >= 380) {
      const capPx = clamp(H * .05, MIN_CAP + 1, 28), tr = .22; const m = meas(caption); const n = [...caption].length;
      let S = capPx / capR; const wAt = (s) => (m.ink * s) / 100 + (n - 1) * tr * s;
      if (wAt(S) > aw) S *= aw / wAt(S);
      if (S * capR >= MIN_CAP && (ah - (S * capR + capPx * 1.7)) / H >= .72 - mg * 2 / H) { capL = { str: caption, S, tr, m, w: wAt(S) }; rowH = S * capR + capPx * 1.7; }
    }
    const zoneH = ah - rowH; const words = title.split(' ').filter(Boolean);
    const cands = [];
    const splits = (n, from) => (n === 1 ? [[words.slice(from).join(' ')]] : words.slice(from).length < n ? [] : Array.from({ length: words.length - from - n + 1 }, (_, i) => i + 1).flatMap((c) => splits(n - 1, from + c).map((rest) => [words.slice(from, from + c).join(' '), ...rest])));
    for (let n = 1; n <= Math.min(3, words.length); n++) cands.push(...splits(n, 0));
    const tr0 = .05;
    const score = (lines) => {
      const ms = lines.map(meas); const nCh = lines.map((l) => [...l].length);
      const w100 = Math.max(...ms.map((m, i) => m.ink + (nCh[i] - 1) * tr0 * 100));
      const hAsc = (i) => Math.max(capR * 100, ms[i].asc);
      let h100 = hAsc(0) + ms[lines.length - 1].desc; for (let i = 1; i < lines.length; i++) h100 += ms[i - 1].desc + 20 + hAsc(i);
      return { lines, ms, nCh, S: Math.min((aw / w100) * 100, (zoneH / h100) * 100), hAsc };
    };
    let best = null;
    for (const c of cands) { const s = score(c); if (!best || s.S > best.S * 1.03 || (s.S > best.S * .97 && c.length < best.lines.length)) best = s; }
    if (!best) best = score(['']);
    if (best.S * capR < MIN_CAP && title.length > 1) {   // a very long word: break it, with hyphens, over as many lines as it needs
      const chars = [...title.replace(/ /g, '')]; let alt = null;
      for (let n = 2; n <= 6; n++) {
        const per = Math.ceil(chars.length / n); const lines = Array.from({ length: n }, (_, i) => chars.slice(i * per, (i + 1) * per).join('')).filter(Boolean).map((s, i, a) => (i < a.length - 1 && /[A-Za-z\u00c0-\u024f]$/.test(s) ? `${s}-` : s));
        const s = score(lines); if (!alt || s.S > alt.S) alt = s;
      }
      if (alt && alt.S > best.S) best = alt;
    }
    const S = best.S; let tr = tr0; const cnt = best.lines.length;
    // one short word must not look lost: spread the capitals until the line fills about 70% of the width
    const widest = Math.max(...best.ms.map((m, i) => (m.ink * S) / 100 + (best.nCh[i] - 1) * tr * S));
    if (widest < aw * .66) { const extra = (aw * .70 - widest) / Math.max(1, Math.max(...best.nCh) - 1) / S; tr = clamp(tr0 + extra, tr0, .38); }
    const out = []; const asc = (i) => (best.hAsc(i) * S) / 100;
    let bh = asc(0) + (best.ms[cnt - 1].desc * S) / 100; for (let i = 1; i < cnt; i++) bh += (best.ms[i - 1].desc * S) / 100 + S * .2 + asc(i);
    let y = mg + (zoneH - bh) / 2; const guides = []; let small = 1e6;
    for (let i = 0; i < cnt; i++) {
      y += asc(i); const m = best.ms[i]; const w = (m.ink * S) / 100 + (best.nCh[i] - 1) * tr * S; const x0 = (W - w) / 2 + (m.L * S) / 100;
      out.push({ str: best.lines[i], S, ts: tr * S, x: x0, y }); guides.push(y, y - capR * S);
      y += (m.desc * S) / 100 + S * .2;
    }
    if (capL) {
      const S2 = capL.S, ts = capL.tr * S2, y2 = mg + zoneH + (rowH - S2 * capR) / 2 + S2 * capR + (rowH - S2 * capR) * .1; const x0 = (W - capL.w) / 2 + (capL.m.L * S2) / 100;
      out.push({ str: capL.str, S: S2, ts, x: x0, y: y2, bold: true }); guides.push(y2, y2 - capR * S2); small = y2 - capR * S2 * 1.35;
    }
    return { lines: out, guides: guides.slice(0, 8), cap: capR * S, small, font: fontAt };
  }

  // ---------------------------------------------------------------- the job: raster, distance field (in slices so the page never waits)
  function* build(id, ty, title, caption) {
    layout = atWidth(pen, ty.family, ty.stretch, () => layoutText(title, caption, ty));
    k = Math.min(dpr, 2, Math.sqrt(3.2e6 / Math.max(1, W * H))); k = Math.max(.6, k);
    const nw = Math.max(2, Math.round(W * k)), nh = Math.max(2, Math.round(H * k));
    mask.width = nw; mask.height = nh;
    mctx.fillStyle = '#000'; mctx.fillRect(0, 0, nw, nh); mctx.fillStyle = '#fff'; mctx.textBaseline = 'alphabetic'; mctx.textAlign = 'left';
    const hasLS = 'letterSpacing' in mctx;
    atWidth(mctx, ty.family, ty.stretch, () => layout.lines.forEach((ln) => {
      mctx.setTransform(k, 0, 0, k, 0, 0); mctx.font = layout.font(ln.S); try { mctx.fontStretch = ty.stretch; } catch { /* old browser */ }
      if (hasLS) { mctx.letterSpacing = `${ln.ts}px`; mctx.fillText(ln.str, ln.x, ln.y); if (ln.bold) { mctx.lineWidth = ln.S * .06; mctx.lineJoin = 'round'; mctx.strokeStyle = '#fff'; mctx.strokeText(ln.str, ln.x, ln.y); } mctx.letterSpacing = '0px'; }
      else { let x = ln.x; for (const ch of ln.str) { mctx.fillText(ch, x, ln.y); x += mctx.measureText(ch).width + ln.ts; } }
    }));
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    yield;
    const img = mctx.getImageData(0, 0, nw, nh).data; const n = nw * nh;
    const outer = new Float32Array(n), inner = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const a = img[i * 4] / 255;
      if (a >= .999) { outer[i] = 0; inner[i] = INF; } else if (a <= .001) { outer[i] = INF; inner[i] = 0; } else { const d = .5 - a; outer[i] = d > 0 ? d * d : 0; inner[i] = d < 0 ? d * d : 0; }
      if ((i & 0x3ffff) === 0 && performance.now() > deadline) yield;
    }
    const len = Math.max(nw, nh) + 1; const f = new Float64Array(len), v = new Uint32Array(len), z = new Float64Array(len + 1);
    for (const grid of [outer, inner]) {
      for (let x = 0; x < nw; x++) { edt1d(grid, x, nw, nh, f, v, z); if ((x & 7) === 0 && performance.now() > deadline) yield; }
      for (let y = 0; y < nh; y++) { edt1d(grid, y * nw, 1, nw, f, v, z); if ((y & 7) === 0 && performance.now() > deadline) yield; }
    }
    const res = new Float32Array(n); let mx = 0;
    for (let i = 0; i < n; i++) {
      const s = Math.sqrt(inner[i]) - Math.sqrt(outer[i]); const c = s < -300 ? -300 : s; res[i] = c; if (c > mx) mx = c;
      if ((i & 0x3ffff) === 0 && performance.now() > deadline) yield;
    }
    // a light 1-2-1 blur takes the pixel-lattice ribbing out of the walls of curved strokes
    const tmp = new Float32Array(n);
    for (let y = 0; y < nh; y++) { const o2 = y * nw; for (let x = 0; x < nw; x++) { const a = res[o2 + (x ? x - 1 : x)], b = res[o2 + x], c = res[o2 + (x < nw - 1 ? x + 1 : x)]; tmp[o2 + x] = (a + 2 * b + c) * .25; } if ((y & 15) === 0 && performance.now() > deadline) yield; }
    mx = 0;
    for (let y = 0; y < nh; y++) { const y0 = (y ? y - 1 : y) * nw, y1 = y * nw, y2 = (y < nh - 1 ? y + 1 : y) * nw; for (let x = 0; x < nw; x++) { const c = (tmp[y0 + x] + 2 * tmp[y1 + x] + tmp[y2 + x]) * .25; res[y1 + x] = c; if (c > mx) mx = c; } if ((y & 15) === 0 && performance.now() > deadline) yield; }
    return { id, res, nw, nh, mx };
  }

  function pump(budget) {
    if (!job) return;
    deadline = performance.now() + budget;
    while (job && performance.now() < deadline) {
      const r = job.gen.next();
      if (r.done) { const j = job; job = null; if (j.id === buildId && !dead) finish(r.value, j); break; }
    }
  }

  // ---------------------------------------------------------------- GL
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function program(frag) {
    const p = gl.createProgram(); const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, frag);
    gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p); gl.deleteShader(vs); gl.deleteShader(fs);
    return { p, u: null };
  }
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
    gl = stoneCv.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    if (!gl) return false;
    par = gl.getExtension('KHR_parallel_shader_compile');
    progs = { bake: program(BAKE), gain: program(GAIN), main: program(MAIN) };
    tex = {}; fbo = {};
    return true;
  }
  function makeTex(internal, format, type, w, h, data, filter = gl.LINEAR) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function target(t) { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return f; }
  function freeTex() { for (const t of Object.values(tex || {})) gl.deleteTexture(t); for (const f of Object.values(fbo || {})) gl.deleteFramebuffer(f); tex = {}; fbo = {}; }

  function pickFossils() {
    const rnd = seeded(KINDS[o.kind] ? KINDS[o.kind].id * 977 + 31 : 31); const list = []; const m = Math.min(W, H);
    const plan = [[.21, 30], [.085, 24], [.05, 16]];
    for (const [rr, tries] of plan) {
      const r = rr * m; if (r < 11) continue; let bestP = null, bestS = 1e9;
      for (let t = 0; t < tries; t++) {
        const x = r * .5 + rnd() * (W - r), y = r * .5 + rnd() * (H - r); let s = 0;
        for (let a = 0; a < 9; a++) { const ang = (a / 9) * 6.283, rad = a ? r * .7 : 0; const px = clamp(Math.round((x + Math.cos(ang) * rad) * k), 0, tw - 1), py = clamp(Math.round((y + Math.sin(ang) * rad) * k), 0, th - 1); if (sd[py * tw + px] > -r * .25 * k) s++; }
        for (const f of list) if (Math.hypot(f[0] - x, f[1] - y) < (f[2] + r) * 1.1) s += 4;
        if (s < bestS) { bestS = s; bestP = [x, y, r, rnd()]; }
      }
      if (bestP) list.push(bestP);
    }
    return list.slice(0, 6);
  }
  function bakeStone() {
    if (!gl || !tex.stone) return;
    const fos = pickFossils(); const arr = new Float32Array(24); fos.forEach((f, i) => arr.set(f, i * 4));
    const gd = new Float32Array(8); (layout?.guides || []).forEach((g, i) => { gd[i] = g; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.stone); gl.viewport(0, 0, tw, th); gl.disable(gl.BLEND);
    const P = progs.bake; gl.useProgram(P.p);
    gl.uniform2f(P.u.u_res, tw, th); gl.uniform1f(P.u.u_k, k); gl.uniform3f(P.u.u_T, tintLin[0], tintLin[1], tintLin[2]); gl.uniform1i(P.u.u_kind, (KINDS[o.kind] || KINDS['Rosso Verona']).id);
    gl.uniform4fv(P.u.u_fos, arr); gl.uniform1i(P.u.u_nf, fos.length); gl.uniform1fv(P.u.u_guides, gd); gl.uniform1i(P.u.u_ng, (layout?.guides || []).length);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function clearGain() { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.gain); gl.viewport(0, 0, tw, th); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }

  function finish(r, j) {
    if (!gl && !ctxLost && !initGL()) { root.setAttribute('data-flat', ''); ready = false; return; }
    if (gl && !linked) { if (!programsDone()) { pending = [r, j]; wake(); return; } if (!verify()) { gl = null; root.setAttribute('data-flat', ''); ready = false; return; } linked = true; }
    sd = r.res; tw = r.nw; th = r.nh; sdMax = r.mx;
    stoneCv.width = tw; stoneCv.height = th; dustCv.width = Math.round(W * dpr); dustCv.height = Math.round(H * dpr);
    if (!gl) return;
    freeTex();
    tex.sd = makeTex(gl.R16F, gl.RED, gl.FLOAT, tw, th, sd);
    tex.stone = makeTex(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, tw, th, null); fbo.stone = target(tex.stone);
    tex.gain = makeTex(gl.R8, gl.RED, gl.UNSIGNED_BYTE, tw, th, null); fbo.gain = target(tex.gain);
    slope = Math.min(.64, 16 / Math.max(sdMax / k, 1)); clearGain(); readStyle(); bakeStone();
    samples = []; const step = Math.max(3, Math.round(5 * k));
    for (let y = step; y < th - step; y += step) for (let x = step; x < tw - step; x += step) { const i = y * tw + x, c = sd[i]; if (c > sdMax * .5 && c >= sd[i - 1] && c >= sd[i + 1] && c >= sd[i - tw] && c >= sd[i + tw]) samples.push(x / k, y / k); }
    ready = true; root.removeAttribute('data-flat');
    const key = `${titleText}|${capText}`; const textChanged = key !== lastKey; lastKey = key;
    const first = j.first;
    if (reduce.matches) { carve = 1; intro = false; placeKey(); }
    else if (first) { intro = true; needStart = true; introT0 = performance.now(); carve = 0; carveT0 = introT0; carveDur = 1500; }
    else if (textChanged) { carve = 0; carveT0 = performance.now(); carveDur = 520; }
    if (!intro && !pointerIn) placeKey();
    lightDirty = true; wake();
  }

  // ---------------------------------------------------------------- the light
  const diag = () => Math.hypot(W, H);
  function keyPos() { const d = diag(); return [W / 2 - d * .60, H / 2 - d * .50]; }
  function placeKey() { const [a, b] = keyPos(); lx = tx = a; ly = ty = b; vx = vy = 0; }
  function introLight(t) {
    const e = 1 - Math.pow(1 - clamp(t, 0, 1), 3); const phi = (20 + (-142 - 20) * e) * Math.PI / 180; const R = diag() * .78;
    lx = W / 2 + Math.cos(phi) * R; ly = H / 2 + Math.sin(phi) * R; tx = lx; ty = ly;
  }
  function localPoint(e) { const r = root.getBoundingClientRect(); const sx = (root.offsetWidth || 1) / (r.width || 1), sy = (root.offsetHeight || 1) / (r.height || 1); return [(e.clientX - r.left) * sx, (e.clientY - r.top) * sy]; }

  // ---------------------------------------------------------------- the blow
  function valleyAt(x, y) {
    if (!sd || sdMax <= 1) return null;
    let px = clamp(x * k, 1, tw - 2), py = clamp(y * k, 1, th - 2);
    const at = (a, b) => sd[Math.round(clamp(b, 1, th - 2)) * tw + Math.round(clamp(a, 1, tw - 2))];
    const grad = (a, b) => { const gx = at(a + 1, b) - at(a - 1, b), gy = at(a, b + 1) - at(a, b - 1), l = Math.hypot(gx, gy) || 1; return [gx / l, gy / l, l]; };
    for (let i = 0; i < 80 && at(px, py) <= .5; i++) { const g = grad(px, py); const s = Math.max(1, -at(px, py) * .9); px = clamp(px + g[0] * s, 1, tw - 2); py = clamp(py + g[1] * s, 1, th - 2); }
    let prev = at(px, py);
    for (let i = 0; i < 70; i++) { const g = grad(px, py); if (g[2] < .35) break; px = clamp(px + g[0] * 1.2, 1, tw - 2); py = clamp(py + g[1] * 1.2, 1, th - 2); const c = at(px, py); if (c < prev - .01) break; prev = c; }
    return { x: px / k, y: py / k, half: prev / k };
  }
  function strike(x, y) {
    if (!ready || !gl) return; const pt = valleyAt(x, y); if (!pt) return;
    const now = performance.now(); const r = clamp(pt.half * 1.8 + 12, 16, 56);
    hit = { x: pt.x, y: pt.y, t0: reduce.matches ? -1 : now, amp: 1.5, r }; // with reduced motion only the deeper cut is left, no flash
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.gain); gl.viewport(0, 0, tw, th); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const G = progs.gain; gl.useProgram(G.p); gl.uniform2f(G.u.u_c, pt.x * k, th - pt.y * k); gl.uniform1f(G.u.u_r, r * k * .6); gl.uniform1f(G.u.u_amt, .85); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND);
    if (!reduce.matches) { spawn(pt, r); const a = Math.atan2(pt.y - y || .5, pt.x - x || .3), kx = Math.cos(a) * 4, ky = Math.abs(Math.sin(a)) * 3 + 2; for (const c of [stoneCv, dustCv]) c.animate?.([{ transform: 'none' }, { transform: `translate(${kx}px,${ky}px)`, offset: .18 }, { transform: `translate(${-kx * .4}px,${-ky * .4}px)`, offset: .5 }, { transform: 'none' }], { duration: 170, easing: 'ease-out' }); }
    lightDirty = true; wake();
  }
  function spawn(pt, r) {
    const rnd = Math.random; const base = Math.atan2(ly - pt.y, lx - pt.x); const lit = (a) => .5 + .5 * Math.cos(a - base);
    const sc = clamp(Math.sqrt(sdMax / k) * .9, 3, 9);
    for (let i = 0; i < 34; i++) {
      const a = rnd() * 6.283, big = i < 7, sp = (big ? 90 + rnd() * 210 : 130 + rnd() * 430) * (.7 + sc * .06);
      parts.push({ k: 'chip', x: pt.x + Math.cos(a) * rnd() * 4, y: pt.y + Math.sin(a) * rnd() * 4, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 150 - rnd() * 120, rot: rnd() * 6.28, vr: (rnd() - .5) * 24, s: big ? sc * (1 + rnd() * 1.3) : 2 + rnd() * sc * .8, n: 3 + ((rnd() * 3) | 0), life: .6 + rnd() * .55, age: 0, tone: rnd() * rnd() * 1.6 });
    }
    for (let i = 0; i < 26; i++) { const a = rnd() * 6.283; parts.push({ k: 'dust', x: pt.x + Math.cos(a) * rnd() * r * .5, y: pt.y + Math.sin(a) * rnd() * r * .5, vx: Math.cos(a) * (14 + rnd() * 50) - Math.cos(base) * 10, vy: Math.sin(a) * (14 + rnd() * 40) - 26, s: 9 + rnd() * r * .95, life: .7 + rnd() * .7, age: -rnd() * .06, tone: rnd() }); }
    for (let i = 0; i < 18; i++) { const a = rnd() * 6.283, sp = 40 + rnd() * 120; parts.push({ k: 'dust', x: pt.x, y: pt.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40, s: 1.2 + rnd() * 2, life: .4 + rnd() * .4, age: 0, tone: 1 }); }
  }
  function drawParts(dt) {
    dctx.setTransform(dpr, 0, 0, dpr, 0, 0); dctx.clearRect(0, 0, W, H);
    if (!parts.length) return;
    const base = Math.atan2(ly - hit.y, lx - hit.x); const pal = tint; const light = pal.map((v) => v + (255 - v) * .72), shade = pal.map((v) => v * .42), dustC = pal.map((v) => v + (255 - v) * .66);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.age += dt; if (p.age >= p.life) { parts.splice(i, 1); continue; } if (p.age < 0) continue;
      const u = p.age / p.life;
      if (p.k === 'chip') {
        p.vy += 1500 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt; p.vx *= 1 - 1.2 * dt;
        const f = .5 + .5 * Math.cos(p.rot - base), c = p.tone < .8 ? light : shade, m = f; const col = c.map((v, j) => v * (.55 + .45 * m) + (p.tone < .5 ? 0 : 0) * j);
        dctx.globalAlpha = u > .7 ? 1 - (u - .7) / .3 : 1; dctx.fillStyle = `rgb(${col[0] | 0},${col[1] | 0},${col[2] | 0})`;
        if (p.s > 5) { dctx.save(); dctx.globalAlpha *= .4; dctx.fillStyle = `rgb(${shade[0] * .35 | 0},${shade[1] * .35 | 0},${shade[2] * .35 | 0})`; const lift = 5 + 26 * Math.sin(Math.min(1, u * 1.2) * 3.14); dctx.beginPath(); for (let j = 0; j < p.n; j++) { const a = p.rot + (j / p.n) * 6.283, rr = p.s * (j % 2 ? .55 : 1); dctx.lineTo(p.x - Math.cos(base) * lift + Math.cos(a) * rr, p.y - Math.sin(base) * lift + Math.sin(a) * rr * .8); } dctx.closePath(); dctx.fill(); dctx.restore(); }
        dctx.beginPath(); for (let j = 0; j < p.n; j++) { const a = p.rot + (j / p.n) * 6.283, rr = p.s * (j % 2 ? .55 : 1); const px = p.x + Math.cos(a) * rr, py = p.y + Math.sin(a) * rr * .8; if (j) dctx.lineTo(px, py); else dctx.moveTo(px, py); } dctx.closePath(); dctx.fill();
      } else {
        p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - 2.2 * dt; p.vy *= 1 - 2.2 * dt; p.vy -= 10 * dt;
        const rr = p.s * (1 + u * 1.7), a = (1 - u) * (1 - u) * (p.tone === 1 ? .85 : .6);
        const g = dctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rr); g.addColorStop(0, `rgba(${dustC[0] | 0},${dustC[1] | 0},${dustC[2] | 0},${a})`); g.addColorStop(1, `rgba(${dustC[0] | 0},${dustC[1] | 0},${dustC[2] | 0},0)`);
        dctx.globalAlpha = 1; dctx.fillStyle = g; dctx.fillRect(p.x - rr, p.y - rr, rr * 2, rr * 2);
      }
    }
    dctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- frame
  function draw(now) {
    if (!gl || !ready || ctxLost) return;
    const age = hit.t0 > 0 ? (now - hit.t0) / 1000 : 9;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, tw, th); gl.disable(gl.BLEND);
    const P = progs.main; gl.useProgram(P.p); const u = P.u;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.sd); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.stone); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex.gain);
    gl.uniform1i(u.u_sd, 0); gl.uniform1i(u.u_stone, 1); gl.uniform1i(u.u_gain, 2);
    gl.uniform2f(u.u_res, tw, th); gl.uniform2f(u.u_size, W, H); gl.uniform2f(u.u_light, lx, ly); gl.uniform1f(u.u_k, k);
    gl.uniform1f(u.u_el, (clamp(+o.light, 10, 45) * Math.PI) / 180); gl.uniform1f(u.u_slope, slope * clamp(+o.depth / 100, .3, 2.2));
    gl.uniform1f(u.u_carve, carve); gl.uniform1f(u.u_diag, diag()); gl.uniform1f(u.u_hr, hit.r || 30); gl.uniform1f(u.u_expo, clamp(.86 * Math.pow(.14 / Math.max(.3 * tintLin[0] + .55 * tintLin[1] + .15 * tintLin[2], .004), .35), .6, 2.3));
    gl.uniform4f(u.u_hit, hit.x, hit.y, age, age < 1.6 ? hit.amp : 0); gl.uniform3f(u.u_T, tintLin[0], tintLin[1], tintLin[2]); gl.uniform1i(u.u_paint, PAINTS[o.paint] || 0); gl.uniform1f(u.u_small, layout?.small ?? 1e6); gl.uniform1f(u.u_fine, clamp((layout?.cap ?? 170) / 170, .16, 1) ** 1.4); gl.uniform1f(u.u_soot, clamp((130 - (layout?.cap || 100)) / 90, .15, .8));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const active = () => !!job || !!pending || intro || carve < 1 || parts.length > 0 || (hit.t0 > 0 && performance.now() - hit.t0 < 1650) || Math.hypot(lx - tx, ly - ty) > .15 || Math.hypot(vx, vy) > 1;
  function wake() { if (!raf && !dead && visible) { last = performance.now(); raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (dead) return;
    const dt = Math.min(.05, Math.max(0, (now - last) / 1000)); last = now;
    if (job) { pump(6); }
    if (pending && (!gl || programsDone() || !par)) { const q = pending; pending = null; finish(q[0], q[1]); }
    if (ready) {
      if (needStart) { needStart = false; draw(now); gl.finish(); introT0 = carveT0 = performance.now(); }
      if (carve < 1) { carve = clamp((now - carveT0) / carveDur, 0, 1); lightDirty = true; }
      if (intro) { const t = (now - introT0) / 1900; introLight(t); lightDirty = true; if (t >= 1) { intro = false; placeKey(); if (pointerIn) { /* the spring takes over */ } } }
      else {
        let acc = dt; const w = 15, z = .82;
        if (reduce.matches) { lx = tx; ly = ty; vx = vy = 0; }
        else while (acc > 1e-6) { const h = Math.min(.004, acc); vx += (-2 * z * w * vx - w * w * (lx - tx)) * h; vy += (-2 * z * w * vy - w * w * (ly - ty)) * h; lx += vx * h; ly += vy * h; acc -= h; }
        if (Math.hypot(lx - tx, ly - ty) > .15 || Math.hypot(vx, vy) > 1) lightDirty = true; else if (lx !== tx || ly !== ty) { lx = tx; ly = ty; vx = vy = 0; lightDirty = true; }
      }
      if (hit.t0 > 0 && now - hit.t0 < 1700) lightDirty = true;
      if (lightDirty) { draw(now); lightDirty = false; }
      if (parts.length || dctx) drawParts(dt);
    }
    if (active()) raf = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- sizes, text, events
  function rebuild(first = false) {
    const id = ++buildId; job = null; if (!titleEl) return;
    const ty = typeOf(); const title = cased(squash(titleEl.textContent), ty), caption = capEl ? cased(squash(capEl.textContent), ty) : '';
    titleText = title; capText = caption; readStyle(); if (!gl && !ctxLost) initGL();
    fontReady(ty).then(() => { if (dead || id !== buildId) return; job = { id, first, gen: build(id, ty, title, caption) }; wake(); });
  }
  let sizeT = 0;
  const ro = new ResizeObserver((entries) => {
    const b = boxOf(root); if (b.w < 8 || b.h < 8) return;
    const e = entries[entries.length - 1], bs = e && e.contentBoxSize && e.contentBoxSize[0];
    const nw = Math.round(bs ? bs.inlineSize : b.w), nh = Math.round(bs ? bs.blockSize : b.h);
    if (nw === W && nh === H) return;
    const first = !W; W = nw; H = nh; dpr = Math.min(2, window.devicePixelRatio || 1);
    clearTimeout(sizeT);
    if (first) rebuild(true); else sizeT = setTimeout(() => { rebuild(false); }, 110);
  });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) { lightDirty = true; wake(); } });
  const onMove = (e) => { pointerIn = true; const [x, y] = localPoint(e); tx = x; ty = y; kbUsed = false; if (!intro) wake(); };
  const onLeave = () => { pointerIn = false; if (!kbUsed) { const [a, b] = keyPos(); tx = a; ty = b; } wake(); };
  const onDown = (e) => { if (e.button > 0) return; const [x, y] = localPoint(e); pointerIn = true; tx = x; ty = y; if (reduce.matches) { lx = x; ly = y; } strike(x, y); };
  const onKey = (e) => {
    const step = Math.max(40, Math.min(W, H) * .12);
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) { e.preventDefault(); if (!kbUsed) { kbx = clamp(lx, 0, W); kby = clamp(ly, 0, H); } kbUsed = true; kbx = clamp(kbx + d[0] * step, -W * .3, W * 1.3); kby = clamp(kby + d[1] * step, -H * .3, H * 1.3); tx = kbx; ty = kby; if (reduce.matches) { lx = tx; ly = ty; } intro = false; wake(); }
  };
  const onKeyStrike = () => { if (!samples.length) return; const i = ((kbIdx++ * 7919) % (samples.length / 2)) | 0; strike(samples[i * 2], samples[i * 2 + 1]); };
  const onClick = (e) => { if (e.detail === 0) onKeyStrike(); };
  const onLost = (e) => { e.preventDefault(); ctxLost = true; ready = false; };
  const onRestored = () => { ctxLost = false; gl = null; linked = false; pending = null; rebuild(false); };
  const onReduce = () => { lightDirty = true; wake(); };
  root.addEventListener('pointermove', onMove); root.addEventListener('pointerdown', onDown); root.addEventListener('pointerleave', onLeave);
  keyBtn.addEventListener('keydown', onKey); keyBtn.addEventListener('click', onClick);
  stoneCv.addEventListener('webglcontextlost', onLost); stoneCv.addEventListener('webglcontextrestored', onRestored);
  reduce.addEventListener('change', onReduce);
  ro.observe(root); io.observe(root);

  return {
    update(next) {
      const prevKind = lastKind; o = { ...o, ...next };
      if (next && next.kind && next.kind !== prevKind) {
        lastKind = next.kind; const cur = (getComputedStyle(root).getPropertyValue('--tint') || '').trim().toLowerCase();
        if (KINDS[prevKind] && (cur === KINDS[prevKind].tint || cur === '')) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { tint: KINDS[next.kind].tint }, own: true } }));
      }
      if (!ready || !titleEl) { lightDirty = true; return; }
      const ty = typeOf(); const title = cased(squash(titleEl.textContent), ty), caption = capEl ? cased(squash(capEl.textContent), ty) : '';
      const oldTint = tint.join(); readStyle();
      if (title !== titleText || caption !== capText) rebuild(false);
      else { if (tint.join() !== oldTint || next.kind) { bakeStone(); } lightDirty = true; wake(); }
    },
    replay() { if (!ready) return; parts.length = 0; hit.t0 = -1; clearGain(); if (reduce.matches) { carve = 1; return; } intro = true; introT0 = performance.now(); carve = 0; carveT0 = introT0; carveDur = 1500; lightDirty = true; wake(); },
    destroy() {
      dead = true; cancelAnimationFrame(raf); raf = 0; clearTimeout(sizeT); ro.disconnect(); io.disconnect(); job = null; buildId++;
      root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointerleave', onLeave);
      keyBtn.removeEventListener('keydown', onKey); keyBtn.removeEventListener('click', onClick);
      stoneCv.removeEventListener('webglcontextlost', onLost); stoneCv.removeEventListener('webglcontextrestored', onRestored); reduce.removeEventListener('change', onReduce);
      if (gl) { freeTex(); for (const p of Object.values(progs || {})) if (p) gl.deleteProgram(p.p); const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      gl = null; pending = null; probe.remove(); stoneCv.remove(); root.removeAttribute('data-flat');
      dustCv.removeAttribute('width'); dustCv.removeAttribute('height');
    },
  };
}
