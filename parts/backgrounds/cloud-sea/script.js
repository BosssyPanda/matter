// Above the clouds: a real volume of cloud in one low light, seen from a plane.
// 1 BAKE (once): cell noise and a slow warp into 3D textures. 2 MAP (per sky): the height of the sea and its towers, seen from above, and how high the shadow of the low sun stands at every place.
// 3 MARCH: every frame a sixteenth of the pixels, one ray each, at full sharpness; after sixteen frames a whole picture (a plate) is done. 4 COMPOSE: the last two plates, each moved by its own
// depth to where the clouds are now, the older one fading into the newer; then sky, sun or moon, stars, flakes, tone, dither. So the picture is sharp and the work per frame small.
const FULL = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

// ---- 1. noise, drawn once into 3D textures ---------------------------------------------------------------------------------------------------
const BAKE = `#version 300 es
precision highp float;
uniform float uLayer, uSize; uniform int uMode;
out vec4 o;
vec3 h3(vec3 p) { p = vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6))); return fract(sin(p) * 43758.5453123); }
float h1(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123); }
float worley(vec3 p, float f) {
  vec3 x = p * f, ip = floor(x), fp = fract(x); float d = 1e9;
  for (int k = -1; k <= 1; k++) for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec3 g = vec3(float(i), float(j), float(k)); vec3 c = mod(ip + g, f);
    vec3 r = g + h3(c + f * 3.7) - fp; d = min(d, dot(r, r));
  }
  return sqrt(d);
}
float vnoise(vec3 p, float per, float seed) {
  vec3 x = p * per, ip = floor(x), fp = fract(x); fp = fp * fp * (3. - 2. * fp); float r[8];
  for (int i = 0; i < 8; i++) { vec3 c = vec3(float(i & 1), float((i >> 1) & 1), float((i >> 2) & 1)); r[i] = h1(mod(ip + c, per) + seed); }
  return mix(mix(mix(r[0], r[1], fp.x), mix(r[2], r[3], fp.x), fp.y), mix(mix(r[4], r[5], fp.x), mix(r[6], r[7], fp.x), fp.y), fp.z);
}
float fbm(vec3 p, float seed) { return vnoise(p, 2., seed) * .5 + vnoise(p, 4., seed + 7.) * .3 + vnoise(p, 8., seed + 13.) * .2; }
void main() {
  vec3 p = vec3(gl_FragCoord.xy, uLayer + .5) / uSize;
  if (uMode == 0) o = vec4(worley(p, 4.), worley(p, 8.), worley(p, 16.), worley(p, 32.));
  else o = vec4(fbm(p, 1.), fbm(p, 31.), fbm(p, 57.), fbm(p, 83.));
}`;

const CATROM = `
vec4 catrom(sampler2D tx, vec2 uv, vec2 size) {            // Catmull-Rom in five taps: a soft upscale that keeps lit edges sharp
  vec2 p = uv * size, c = floor(p - .5) + .5, f = p - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f);
  vec2 s = w1 + w2, off = w2 / s;
  vec2 t0 = (c - 1.) / size, t3 = (c + 2.) / size, tm = (c + off) / size;
  vec4 r = texture(tx, vec2(tm.x, t0.y)) * s.x * w0.y + texture(tx, vec2(t0.x, tm.y)) * w0.x * s.y + texture(tx, tm) * s.x * s.y
         + texture(tx, vec2(t3.x, tm.y)) * w3.x * s.y + texture(tx, vec2(tm.x, t3.y)) * s.x * w3.y;
  float ws = s.x * w0.y + w0.x * s.y + s.x * s.y + w3.x * s.y + s.x * w3.y;
  return max(r / ws, 0.);
}`;
// ---- 2. the sea from above -------------------------------------------------------------------------------------------------------------------
const TILE = 32;                                                   // the sea repeats after this many units
const MAP = `#version 300 es
precision highp float;
uniform int uMode; uniform float uSize, uLevel, uSwell; uniform vec4 uTow[10], uGap; uniform vec3 uSun; uniform sampler2D uMap;
out vec4 o;
const float TILE = 32.;
vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
float cells(vec2 p, float n, float s) { vec2 x = p / TILE * n, ip = floor(x), fp = x - ip; float d = 9.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), r = g + h2(mod(ip + g, n) + s) - fp; d = min(d, dot(r, r)); } return d; }
float val(vec2 p, float n, float s) { vec2 x = p / TILE * n, ip = floor(x), f = x - ip; f = f * f * (3. - 2. * f); vec4 h = vec4(h2(mod(ip, n) + s).x, h2(mod(ip + vec2(1., 0.), n) + s).x, h2(mod(ip + vec2(0., 1.), n) + s).x, h2(mod(ip + 1., n) + s).x); return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); }
float smax(float a, float b, float k) { float h = clamp(.5 + .5 * (a - b) / k, 0., 1.); return mix(b, a, h) + k * h * (1. - h); }
vec2 near(vec2 d) { return d - TILE * floor(d / TILE + .5); }
float height(vec2 p) {
  vec2 w = vec2(val(p, 14., 3.), val(p, 14., 9.)) - .5;
  float roll = val(p, 5., 1.) * .6 + val(p, 11., 2.) * .4 - .5;
  float m1 = 1. - 1.1 * cells(p + w * 1.1, 17., 3.), m2 = 1. - 1.1 * cells(p + w * .8, 39., 5.);          // mounds on mounds with creases between them
  float top = uLevel + uSwell * (roll * .36 + .20 * (m1 - .6) + .085 * (m2 - .6) * (.3 + m1));
  for (int i = 0; i < 10; i++) { vec4 t = uTow[i]; if (t.w <= 0.) continue;
    for (int k = 0; k < 9; k++) { vec2 r = h2(vec2(float(i) * 7.3 + 1.7, float(k) * 3.1 + 2.3)); float a = float(k) * 2.39996 + r.x * 1.3, one = k == 0 ? 1. : 0.;
      float rr = t.z * mix(.26 + .32 * r.y, .56, one), hh = t.w * mix(.40 + .52 * r.x, 1., one); vec2 d = near(p + w * .22 - t.xy - (1. - one) * t.z * (.42 + .44 * r.y) * vec2(cos(a), sin(a)));
      float q = 1. - dot(d, d) / (rr * rr); if (q > 0.) top = smax(top, hh - rr * .9 * (1. - sqrt(q)) - max(hh - uLevel, 0.) * .55 * (1. - q) * (1. - q), .05); } }
  top = smax(top, .10, .14);                                        // the sea is closed
  if (uGap.w > 0.) top -= uGap.w * 1.6 * (1. - smoothstep(uGap.z * .5, uGap.z, length(near(p - uGap.xy)) + w.x * uGap.z * .5));
  return top;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uSize, p = uv * TILE;
  if (uMode == 0) { o = vec4(height(p), 0., 0., 1.); return; }
  if (uMode == 1) { float e = 1.5 / uSize, h = texture(uMap, uv).r; vec2 g = vec2(texture(uMap, uv + vec2(e, 0.)).r - texture(uMap, uv - vec2(e, 0.)).r, texture(uMap, uv + vec2(0., e)).r - texture(uMap, uv - vec2(0., e)).r) / (2. * e * TILE); o = vec4(h, 1. / sqrt(1. + min(dot(g, g), 12.)), 0., 1.); return; }
  float sh = -2., d = .12, tl = uSun.y / max(length(uSun.xz), .01); vec2 dir = normalize(uSun.xz); for (int i = 0; i < 64; i++) { sh = max(sh, texture(uMap, (p + dir * d) / TILE).r - d * tl); d *= 1.075; }
  float mx = texture(uMap, uv).r; for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996; mx = max(mx, texture(uMap, uv + vec2(cos(a), sin(a)) * .32 * sqrt((float(i) + 1.) / 16.) / TILE).r); }
  o = vec4(sh, mx, 0., 1.);
}`;

// ---- shared: the view, the sky ---------------------------------------------------------------------------------------------------------------
const VIEW = `
uniform vec4 uView;                      // tan half-width, tan half-height, horizon from below, tan of the top row
uniform vec3 uSun, uGlow, uDiscCol; uniform vec4 uDisc; uniform sampler2D uSky;       // uDisc: radius, softness, halo, stars
vec3 rayDir(vec2 uv) { return normalize(vec3((uv.x * 2. - 1.) * uView.x, (uv.y - uView.z) * 2. * uView.y, 1.)); }
vec3 skyAt(vec3 d) {
  float u = clamp(max(d.y, 0.) / max(d.z, .1) / uView.w, 0., 1.);
  vec3 c = texture(uSky, vec2(u * (511. / 512.) + .5 / 512., .5)).rgb; float cs = max(dot(normalize(vec3(d.x, max(d.y, 0.), d.z)), uSun), 0.);
  return c + uGlow * (pow(cs, 5.) * .30 + pow(cs, 40.) * .9) * exp(-u * u * 14. - u * 2.5);
}`;

// ---- 3. march --------------------------------------------------------------------------------------------------------------------------------
const MARCH = `#version 300 es
precision highp float; precision highp sampler3D;
uniform sampler3D uNoise, uWarp; uniform sampler2D uBlue, uMap, uAid;
uniform vec2 uFull, uOff; uniform vec3 uAir, uCam, uSunCol, uAmbTop, uAmbLow, uFlashCol, uTownCol; uniform vec4 uCore, uGap;
uniform float uShift, uBoil, uSeed, uSigma, uTopY, uBotY, uHaze, uPix, uRough, uG, uFlash, uTown;
${VIEW}
layout(location = 0) out vec4 oCol; layout(location = 1) out float oDepth;
const float TILE = 32.;
float dens(vec3 p, float lod, bool fine, out float hull, out float s) {      // hull: how deep below the calm shape; s: how deep below the real, knobbly surface
  vec2 m = texture(uMap, vec2(p.x + uShift, p.z) / TILE).rg; hull = (m.r - p.y) * m.g;
  s = (hull + .10 * uRough) * 1.4; if (hull < -.17 * uRough) return 0.;
  vec3 q = vec3(p.x + uShift, p.y - uBoil, p.z); q += (texture(uWarp, q * .42).rgb - .5) * vec3(.36, .2, .36);
  vec4 a = textureLod(uNoise, q / 1.6, lod), d = 1. - 1.15 * a * a;                                    // domes: round knobs with creases between them, five sizes and more, each on the one before
  float e = .165 * (d.x - .66) + .080 * (d.y - .66) * (.3 + d.x) + .040 * (d.z - .66) * (.3 + d.y) + .021 * (d.w - .66) * (.3 + d.z);
  if (fine) { vec4 b = textureLod(uNoise, q.yzx * 3.45 + .37, lod + 2.47), f = 1. - 1.15 * b * b; e += (.0170 * (f.y - .66) + .0105 * (f.z - .66) + .0056 * (f.w - .66)) * (.4 + d.w); }
  s = hull + e * uRough; return smoothstep(0., .034, s);
}
float hg(float c, float g) { float k = 1. + g * g - 2. * g * c; return (1. - g * g) / (k * sqrt(k)); }
void main() {
  vec2 px = floor(gl_FragCoord.xy) * 4. + uOff; vec4 bn = texture(uBlue, (px + .5) / 32.); float jit = fract(bn.r + uSeed * .61803399), jt2 = fract(texture(uBlue, (px.yx + 11.5) / 32.).r + uSeed * .7548777);
  vec3 rd = rayDir((px + .25 + .5 * vec2(jit, jt2)) / uFull), ro = uCam, col = vec3(0.); float T = 1., dA = 0., wA = 0.;
  float tT = (uTopY - ro.y) / rd.y, tB = (uBotY - ro.y) / rd.y, t = ro.y < uTopY ? .3 : tT, t1 = min(rd.y > 0. ? tT : tB, 70.); bool ground = rd.y < 0. && tB < 70.;
  if (ro.y >= uTopY && rd.y > -1e-4) t1 = -1.;
  vec3 air = skyAt(normalize(vec3(rd.x, .004, rd.z))); float cs = dot(rd, uSun), ph0 = mix(hg(cs, uG), hg(cs, -.2), .35), ph1 = mix(hg(cs, uG * .5), 1., .35);
  t += jit * .02 * t;
  int i = 0; for (; i < 260; i++) {
    if (t > t1 || T < .02) break;
    vec3 p = ro + rd * t; float foot = uPix * t, lod = max(log2(foot / .0125) + .35, 0.), hull, s;
    vec2 aid = texture(uAid, vec2(p.x + uShift, p.z) / TILE).rg;
    float far = max(.28, t * .03); if (p.y + min(rd.y, 0.) * far > aid.g + .2 * uRough) { t += far; continue; }                               // nothing within reach
    float d = dens(p, lod, true, hull, s);
    if (d < .004) { t += clamp(-s * .38, max(foot * .9, .0045), .3); continue; }
    float dt = T > .55 ? max(foot * .9, .0048) : max(foot * 1.3, .0095);
    // towards the light: six steps through the knobs near by, then the long shadow of the mounds and towers from the map
    float tau = 0., dd = .002, ds = .009; for (int k = 0; k < 8; k++) { float h2, s2; tau += dens(p + uSun * (dd + ds * .5), lod + .4 + float(k) * .3, k < 4, h2, s2) * ds; dd += ds; ds *= 1.6; }
    float lit = smoothstep(-.12, .05, p.y - aid.r), od = tau * uSigma + (1. - lit) * 5.;
    float sun = exp(-od) * ph0 + .42 * exp(-od * .30) * ph1 + .10 * exp(-od * .08);
    float cave = exp(-max(hull - .01, 0.) * 7.5), high = clamp((p.y - uBotY) / .9, 0., 1.);             // creases lie deeper inside the calm shape: they see less sky
    vec3 S = uSunCol * sun + mix(uAmbLow, uAmbTop, clamp(.35 + .5 * high, 0., 1.) * cave) * (.22 + .78 * cave);
    vec3 q = p - uCore.xyz; S += uFlashCol * uFlash * exp(-dot(q, q) / (uCore.w * uCore.w)) * 1.7;
    if (uTown > 0.) { vec2 hq = p.xz - uGap.xy; float near = exp(-dot(hq, hq) / (uGap.z * uGap.z * 1.3)) * smoothstep(.34, -.13, p.y); if (near > .01) {        // the town shines up at the walls of the gap
      vec3 to = normalize(vec3(uGap.x - p.x, -1.1, uGap.y - p.z)); float w = 0., h2, s2; w += dens(p + to * .02, lod + .5, true, h2, s2) * .03; w += dens(p + to * .06, lod + .8, false, h2, s2) * .05; w += dens(p + to * .15, lod + 1.2, false, h2, s2) * .11; S += uTownCol * uTown * near * exp(-w * uSigma * .75) * .62; } }
    float ex = exp(-d * uSigma * dt), hz = exp(-t * uHaze), a = T * (1. - ex);
    col += a * mix(mix(uAir, air, smoothstep(5., 40., t)), S, hz); dA += a * t; wA += a; T *= ex; t += dt;
  }
  if (i == 260 && T > .02) { vec3 S = uSunCol * .34 + uAmbTop * .5; col += T * mix(mix(uAir, air, smoothstep(5., 40., t)), S, exp(-t * uHaze)); dA += T * t; wA += T; T = 0.; }      // skimmed the sea to the end: the mean of the sea
  if (ground && T > .02) {
    if (uTown > 0.) {                                                                                  // a town far below: lamps along its streets, round points whatever the distance
      float tg = (ro.y + 2.4) / -rd.y, foot = uPix * tg; vec2 g = (ro + rd * tg).xz + vec2(uShift, 0.), tc = (ro + rd * tg).xz - uGap.xy * ((ro.y + 2.4) / max(ro.y, .2)), cell = vec2(foot * 5.5, foot * 5.5 / -rd.y); float mid = exp(-dot(tc, tc) / 22.); vec3 town = uTownCol * mid * .006;
      cell = exp2(floor(log2(cell) + .5)); vec2 id0 = floor(g / cell); for (int j = -1; j <= 1; j++) for (int k = -1; k <= 1; k++) { vec2 id = id0 + vec2(float(k), float(j)), r = fract(sin(vec2(dot(id, vec2(127.1, 311.7)), dot(id, vec2(269.5, 183.3)))) * 43758.5453), at = (id + .15 + .7 * r) * cell, e = (g - at) / vec2(foot, foot / -rd.y);
        float street = min(abs(fract(at.x * .31 + .16 * sin(at.y * .9)) - .5), abs(fract(at.y * .16 + .12 * sin(at.x * 1.1)) - .5)), on = step(1. - mid * mix(.97, .34, smoothstep(.03, .10, street)), fract(r.x * 7.7 + r.y * 3.3)), h = fract(r.x * 13.1 + r.y * 5.9);
        town += mix(uTownCol, vec3(1.3, 1.25, 1.1), step(.84, h)) * on * (.5 + 2.6 * h * h * h) * exp(-dot(e, e) / 1.1); }
      col += T * town * uTown;
    }
    else col += T * air; dA += T * 40.; wA += T; T = 0.;
  }
  oCol = vec4(col, 1. - T); oDepth = wA > .002 ? dA / wA : 0.;
}`;
const SPREAD = `#version 300 es
precision highp float; uniform sampler2D uCur, uCurD; uniform vec2 uOff; layout(location = 0) out vec4 c; layout(location = 1) out float d;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); if ((p & 3) != ivec2(uOff)) discard; c = texelFetch(uCur, p >> 2, 0); d = texelFetch(uCurD, p >> 2, 0).r; }`;

// ---- 4. compose ------------------------------------------------------------------------------------------------------------------------------
const COMPOSE = `#version 300 es
precision highp float;
uniform sampler2D uA, uAD, uB, uBD; uniform vec4 uMoveA, uMoveB; uniform vec2 uFull, uSize; uniform float uS, uTime, uExpo, uFlakes, uStill, uMix;
${CATROM}${VIEW}
out vec4 o;
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec4 plate(sampler2D tx, sampler2D dp, vec2 uv, vec4 mv) {        // where was this place in the plate? its depth says it
  vec3 rd = rayDir(uv); vec2 q = uv;
  for (int i = 0; i < 3; i++) { float t = textureLod(dp, q, 0.).r * mv.w; if (t < .01) t = 90.; vec3 w = rd * t + mv.xyz; q = vec2(w.x / w.z / uView.x * .5 + .5, w.y / w.z / (2. * uView.y) + uView.z); }
  return catrom(tx, q, uSize) * mv.w;
}
float flakeLayer(vec2 px, float cell, float rad, float speed, float seed) {
  vec2 g = px + vec2(-18. * uTime * speed * .6 + seed * 91., -speed * 60. * uTime), id = floor(g / cell), f = g / cell - id; float a = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 n = vec2(float(i), float(j)), q = id + n; float h = h21(q + seed); if (h < .5) continue;
    vec2 c = n + vec2(h21(q + 3.1 + seed), h21(q + 7.7 + seed)) - f; c.x += .12 * sin(uTime * (.6 + h) + h * 40.); a += (1. - smoothstep(rad * .55, rad, length(c) * cell)) * (.5 + .5 * h21(q + 1.7)); }
  return a;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uFull, px = gl_FragCoord.xy / uS; vec3 rd = rayDir(uv);
  vec4 cl = mix(plate(uA, uAD, uv, uMoveA), plate(uB, uBD, uv, uMoveB), uMix); vec3 sky = skyAt(rd);
  vec2 dm = rd.xy / rd.z - uSun.xy / uSun.z; float ang = length(dm), r = uDisc.x;
  if (uDisc.w > 0.) { for (int i = 0; i < 2; i++) { vec2 g = px / (i == 0 ? 17. : 61.) + float(i) * 37., id = floor(g), c = (g - id - .5 - (vec2(h21(id + 1.3), h21(id + 4.1)) - .5) * .9) * (i == 0 ? 17. : 61.); float m = h21(id + 9.7), b = i == 0 ? .5 * pow(m, 9.) : 1.1 * smoothstep(.45, 1., m); sky += uDisc.w * mix(vec3(1., .86, .7), vec3(.72, .84, 1.), h21(id + 6.1)) * b * exp(-dot(c, c) / (.28 + .5 * b)) * smoothstep(.01, .28, rd.y) * smoothstep(3.5 * r, 14. * r, ang); } }
  float face = 1.; if (uDisc.w > 0. && ang < r * 1.1) { vec2 q = dm / r; face = .84 + .16 * sqrt(max(0., 1. - dot(q, q))); for (int i = 0; i < 7; i++) { float k = float(i); vec2 c = .62 * vec2(sin(k * 2.4 + 1.), cos(k * 1.7 + 2.2)); face -= .16 * smoothstep(.16 + .10 * fract(k * .37), .02, length(q - c) * .55); } }
  sky += uDiscCol * (face * (1. - smoothstep(r * (1. - uDisc.y), r * (1. + uDisc.y * .3), ang)) + uDisc.z * (.5 * exp(-ang * ang / (r * r * 12.)) + .5 * exp(-ang / (r * 5.))));
  vec3 col = cl.rgb + sky * clamp(1. - cl.a, 0., 1.);
  if (uFlakes > 0.) { float a = flakeLayer(px, 190., 11., .9, 1.) * .22 + flakeLayer(px, 85., 3.4, .55, 2.) * .55 + flakeLayer(px, 36., 1.5, .3, 3.) * .7; col += vec3(.95, .97, 1.) * min(a * 1.5, 1.) * uFlakes; }
  col = 1. - exp(-uExpo * 1.3 * max(col, 0.)); col = mix(col, col * col * (3. - 2. * col), .22);
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1. / 2.4)) - .055, step(.0031308, col));
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uStill * 5.588238, vec2(.06711056, .00583715)))), n2 = fract(52.9829189 * fract(dot(gl_FragCoord.xy + 17. + uStill * 3.1, vec2(.06711056, .00583715))));
  o = vec4(col + (n + n2 - 1.) / 255., 1.);
}`;

// ---- colours, scenes ---------------------------------------------------------------------------------------------------------------------------
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lin = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)), L = (h, k = 1) => lin([1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)).map((v) => v * k);
const lerp = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], k)) : a + (b - a) * k);
const lab = ([r, g, b]) => { const l = Math.cbrt(.4122 * r + .5363 * g + .0514 * b), m = Math.cbrt(.2119 * r + .6807 * g + .1074 * b), s = Math.cbrt(.0883 * r + .2817 * g + .63 * b); return [.2105 * l + .7936 * m - .0041 * s, 1.978 * l - 2.4286 * m + .4506 * s, .0259 * l + .7828 * m - .8087 * s]; };
const unlab = ([L0, a, b]) => { const l = (L0 + .3963 * a + .2158 * b) ** 3, m = (L0 - .1056 * a - .0639 * b) ** 3, s = (L0 - .0895 * a - 1.2915 * b) ** 3; return [4.0767 * l - 3.3077 * m + .231 * s, -1.2684 * l + 2.6097 * m - .3413 * s, -.0042 * l - .7034 * m + 1.7076 * s].map((v) => clamp(v, 0, 1)); };
// sky: colours from the horizon (0) to the top of the picture (1). tow: x, z, radius, height
const TOW = [[2.6, 7.4, 1.5, 1.42], [-3.4, 8.8, 1.25, 1.12], [-1.5, 4.9, .62, .66], [5.2, 5.6, .85, .84], [.9, 12.5, 1.9, 1.3], [-7.6, 12, 1.8, 1.25], [8.2, 12.6, 2.1, 1.5], [-4.9, 4.5, .55, .6], [3.1, 3.7, .36, .5], [-10.5, 9, 1.2, 1]];
const SCENES = {
  Morning: { sky: [[0, '#ffe0ae'], [.05, '#fbc692'], [.12, '#e2bfa3'], [.22, '#a9b6bd'], [.36, '#6593b6'], [.56, '#32659c'], [.8, '#17437f'], [1, '#0f2f63']], glow: L('#ffb066', .9), sun: L('#ffbd80', 3.0), el: 6.5, az: 50, elK: 1, ambTop: L('#6a9be6', .60), ambLow: L('#4f6fae', .34), air: L('#8ba4c8', .7), disc: [0, 0, 0], discA: [.02, .2, 0, 0],
    sigma: 46, g: .6, haze: .026, level: .24, swell: 1, rough: 1, cy: 1.06, expo: 1, flakes: 0, town: 0, flash: 0, tow: TOW },
  Storm: { sky: [[0, '#b9b4a6'], [.06, '#8f9294'], [.16, '#626b76'], [.34, '#434d5a'], [.62, '#2c3643'], [1, '#1a2230']], glow: L('#c9a98a', .2), sun: L('#ffe9cc', 1.0), el: 7, az: 62, elK: .5, ambTop: L('#6d83a6', .30), ambLow: L('#39414e', .16), air: L('#5a6674', .5), disc: [0, 0, 0], discA: [.02, .2, 0, 0],
    sigma: 60, g: .55, haze: .034, level: .3, swell: 1.25, rough: 1.15, cy: 1.15, expo: 1, flakes: 0, town: 0, flash: 1, tow: [[1.7, 7.6, 1.9, 2.0], [-3.2, 6.4, 1.0, 1.2], [-6.5, 12, 1.7, 1.6], [5.6, 5.4, .8, .9], [-.4, 4.6, .5, .6], [-1, 14, 2, 1.7], [8.6, 12, 1.8, 1.5], [-4.9, 4.2, .5, .6]] },
  Snow: { sky: [[0, '#f7f3ec'], [.08, '#ebeae8'], [.25, '#d0dae2'], [.55, '#acbfce'], [1, '#8ea4b8']], glow: L('#fff3e0', .35), sun: L('#fff0da', 1.7), el: 9, az: 34, elK: .5, ambTop: L('#7fabe0', .56), ambLow: L('#6f8ab0', .36), air: L('#c3cfdb', .9), disc: L('#fff4e0', 1.8), discA: [.032, .9, .05, 0],
    sigma: 34, g: .5, haze: .036, level: .26, swell: 1, rough: .9, cy: 1.0, expo: .8, flakes: 1, town: 0, flash: 0, tow: [[-2.8, 6.2, 1, .85], [1.8, 8, 1.2, .95], [4.6, 5.2, .7, .66], [-6.4, 10, 1.5, 1], [.4, 4.2, .4, .5], [7.6, 11, 1.6, 1], [-1.4, 14, 1.8, 1.05], [-4.6, 4, .5, .5]] },
  Night: { sky: [[0, '#5b74ab'], [.06, '#465f97'], [.18, '#2c437a'], [.4, '#1a2d5e'], [.7, '#101d46'], [1, '#0a1330']], glow: L('#4f74d8', .22), sun: L('#bcd0ff', .42), el: 9, az: 22, elK: .5, ambTop: L('#3a56a0', .16), ambLow: L('#2a3560', .08), air: L('#26396e', .3), disc: L('#eef2fb', .95), discA: [.026, .05, .045, 1],
    sigma: 46, g: .6, haze: .026, level: .24, swell: 1, rough: 1, cy: 1.06, expo: 1.5, flakes: 0, town: 1, flash: 0, tow: TOW },
};
const PRESET = { Morning: ['#0f2f63', '#f0b98a'], Storm: ['#1a2230', '#c9d3dc'], Snow: ['#8ea4b8', '#f2efea'], Night: ['#0a1330', '#c8d4ea'] };
const FLOW = .1, ORDER = [0, 10, 2, 8, 5, 15, 7, 13, 1, 11, 3, 9, 4, 14, 6, 12];           // world units a second at 100 %; the order in which the sixteen pixels of a square come
const sunCurve = (s) => .8 + 23.2 * clamp(s / 100, 0, 1) ** 1.8;

// the blue-noise-like pattern: white noise, high-passed and ranked a few times
function bluePattern(n) {
  const N = n * n; let v = new Float32Array(N); let seed = 7;
  for (let i = 0; i < N; i++) { seed = (seed * 16807) % 2147483647; v[i] = seed / 2147483647; }
  const rank = (a) => { const idx = [...a.keys()].sort((x, y) => a[x] - a[y]); const r = new Float32Array(N); idx.forEach((k, i) => { r[k] = i / (N - 1); }); return r; };
  const kern = []; for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) kern.push([i, j, Math.exp(-(i * i + j * j) / (2 * 1.5 * 1.5))]);
  for (let pass = 0; pass < 6; pass++) {
    const hp = new Float32Array(N);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, w = 0; for (const [i, j, k] of kern) { s += v[((y + j + n) % n) * n + ((x + i + n) % n)] * k; w += k; } hp[y * n + x] = v[y * n + x] - s / w; }
    v = rank(hp);
  }
  return Uint8Array.from(v, (x) => Math.round(x * 255));
}

export function mount(root, options = {}) {
  let o = { weather: 'Morning', sun: 32, cover: 60, drift: 100, sky: '#0f2f63', light: '#f0b98a', ...options };
  const canvas = root.querySelector('.mt-cloud-sea__sky'), off = new AbortController();
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return { update() {}, destroy() { off.abort(); } };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); swatch.canvas.width = swatch.canvas.height = 1;
  const rgb = (css, fallback) => { swatch.clearRect(0, 0, 1, 1); swatch.fillStyle = fallback; swatch.fillStyle = String(css || '').trim() || fallback; swatch.fillRect(0, 0, 1, 1); return lin([...swatch.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255)); };

  // ---- programs, textures ------------------------------------------------------------------------------------------------------------------
  const prog = (fs) => {
    const p = gl.createProgram(), at = {};
    for (const [type, code] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(type); gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(p, sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) root.dataset.fault = gl.getShaderInfoLog(sh); }
    gl.linkProgram(p); return { p, u: (n) => (at[n] ??= gl.getUniformLocation(p, n)) };
  };
  const bakeP = prog(BAKE), mapP = prog(MAP), marchP = prog(MARCH), spreadP = prog(SPREAD), composeP = prog(COMPOSE), vao = gl.createVertexArray();
  const put = (P, v) => { for (const k in v) { const x = v[k], at = P.u(k); if (typeof x === 'number') gl.uniform1f(at, x); else gl[`uniform${Math.min(x.length, 4)}fv`](at, x); } };
  const bind = (P, list) => list.forEach(([name, tex, kind = gl.TEXTURE_2D], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(kind, tex); gl.uniform1i(P.u(name), i); });
  const shape = (kind, small, wrap) => { gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, small); gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, small === gl.NEAREST ? gl.NEAREST : gl.LINEAR); for (const w of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) if (kind === gl.TEXTURE_3D || w !== gl.TEXTURE_WRAP_R) gl.texParameteri(kind, w, wrap); };
  const make3 = (size, levels) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, levels, gl.RGBA8, size, size, size); shape(gl.TEXTURE_3D, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR, gl.REPEAT); return t; };
  const make2 = (fmt, w, h, wrap = gl.CLAMP_TO_EDGE, small = gl.LINEAR) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h); shape(gl.TEXTURE_2D, small, wrap); return t; };
  const make = (...tx) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); tx.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); gl.drawBuffers(tx.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); return f; };
  const NZ = 128, WZ = 32, MZ = 1024, AZ = 512, noiseTex = make3(NZ, 6), warpTex = make3(WZ, 1), rawTex = make2(gl.R16F, MZ, MZ, gl.REPEAT), mapTex = make2(gl.RG16F, MZ, MZ, gl.REPEAT), aidTex = make2(gl.RG16F, AZ, AZ, gl.REPEAT), skyTex = make2(gl.RGBA16F, 512, 1);
  const rawFbo = make(rawTex), mapFbo = make(mapTex), aidFbo = make(aidTex), bakeFbo = gl.createFramebuffer();
  const blueTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, blueTex); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 32, 32, 0, gl.RED, gl.UNSIGNED_BYTE, bluePattern(32)); shape(gl.TEXTURE_2D, gl.NEAREST, gl.REPEAT);
  const paint = (fbo, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  let bakeStep = 0;                                                // 0..NZ for the big noise, then WZ for the small one
  const baked = () => bakeStep >= NZ + WZ;
  const bakeSome = (n) => {
    gl.bindVertexArray(vao); gl.disable(gl.BLEND); gl.useProgram(bakeP.p); gl.bindFramebuffer(gl.FRAMEBUFFER, bakeFbo);
    while (n-- > 0 && !baked()) {
      const big = bakeStep < NZ, layer = big ? bakeStep : bakeStep - NZ, size = big ? NZ : WZ;
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, big ? noiseTex : warpTex, 0, layer); put(bakeP, { uLayer: layer, uSize: size }); gl.uniform1i(bakeP.u('uMode'), big ? 0 : 1); paint(bakeFbo, size, size); bakeStep++;
      if (bakeStep === NZ) { gl.bindTexture(gl.TEXTURE_3D, noiseTex); gl.generateMipmap(gl.TEXTURE_3D); }
    }
  };

  // ---- the scene: what the controls and the page ask for -----------------------------------------------------------------------------------
  const tone = (c, e) => { const v = 1 - Math.exp(-e * 1.3 * c); return v + (v * v * (3 - 2 * v) - v) * .22; };
  const undo = (c, e) => c.map((v) => { let a = 0, b = 5 / e; const goal = Math.min(v, .985); for (let i = 0; i < 26; i++) { const m = (a + b) / 2; if (tone(m, e) < goal) a = m; else b = m; } return (a + b) / 2; });   // the light that shows as this colour after the tone curve
  const readPage = () => getComputedStyle(root).getPropertyValue('--page-bg').trim();
  let sc = null, mapKey = '', aidKey = '', skyKey = '';
  const plan = () => {
    const name = SCENES[o.weather] ? o.weather : 'Morning', s = SCENES[name], pre = PRESET[name], is = (a, i) => Object.values(PRESET).some((p) => String(a).toLowerCase() === p[i]), page = readPage();
    const ownSky = page || (is(o.sky, 0) ? '' : o.sky), ownLight = is(o.light, 1) ? '' : o.light, cov = clamp(Number(o.cover) / 100, 0, 1), el = clamp(s.el + (sunCurve(Number(o.sun)) - 3.8) * s.elK, .8, 30), white = smooth(5, 24, el);
    let stops = s.sky.map(([u, c]) => [u, L(c)]), sun = s.sun;
    if (ownSky) { const c = lab(rgb(ownSky, pre[0])); stops = stops.map(([u, v]) => [u, unlab(lerp(lab(v), c, smooth(.1, .75, u)))]); }
    if (ownLight) { const c = rgb(ownLight, pre[1]), top = Math.max(...c, .02), was = Math.max(...s.sun); sun = c.map((v) => (v / top) * was); stops = stops.map(([u, v]) => [u, unlab(lerp(lab(v), lab(c), (1 - smooth(0, .3, u)) * .8))]); }
    sun = lerp(sun, sun.map((v) => (v + Math.max(...sun)) / 2), white * .7);
    const grow = .62 + .64 * cov, a = (s.az * Math.PI) / 180, e = (el * Math.PI) / 180;
    sc = { ...s, el, sunCol: sun, stops, glow: s.glow.map((v) => v * (1 - white * .7)), level: s.level + (cov - .6) * .3, swell: s.swell * (.75 + .42 * cov), towers: s.tow.map(([x, z, r, h]) => [x, z, r * (.8 + .34 * cov), h * grow]), dir: [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], gap: s.town ? [-1.35, 4.5, 1.5, 1] : [0, 0, 1, 0] };
  };
  const survey = () => {                                           // the maps this scene needs, only what changed
    gl.bindVertexArray(vao); gl.disable(gl.BLEND);
    const tow = new Float32Array(40); sc.towers.forEach((t, i) => tow.set(t, i * 4)); const mk = JSON.stringify([sc.towers, sc.level, sc.swell, sc.gap]), ak = mk + sc.dir, sk = JSON.stringify([sc.stops, sc.expo]);
    if (mk !== mapKey || ak !== aidKey) {
      gl.useProgram(mapP.p); put(mapP, { uLevel: sc.level, uSwell: sc.swell, uGap: sc.gap, uSun: sc.dir }); gl.uniform4fv(mapP.u('uTow[0]'), tow);
      if (mk !== mapKey) { gl.uniform1i(mapP.u('uMode'), 0); put(mapP, { uSize: MZ }); bind(mapP, [['uMap', aidTex]]); paint(rawFbo, MZ, MZ); gl.uniform1i(mapP.u('uMode'), 1); bind(mapP, [['uMap', rawTex]]); paint(mapFbo, MZ, MZ); }
      gl.uniform1i(mapP.u('uMode'), 2); put(mapP, { uSize: AZ }); bind(mapP, [['uMap', mapTex]]); paint(aidFbo, AZ, AZ); mapKey = mk; aidKey = ak;
    }
    if (sk !== skyKey) {
      const at = sc.stops.map(([u, c]) => [u, lab(c)]), row = new Float32Array(512 * 4);
      for (let i = 0; i < 512; i++) { const u = i / 511; let k = 0; while (k < at.length - 2 && u > at[k + 1][0]) k++; const [u0, a] = at[k], [u1, b] = at[k + 1], p = at[k - 1] || at[k], n = at[k + 2] || at[k + 1], t = (u - u0) / (u1 - u0), w = u1 - u0;      // a smooth curve through all colours, no bands
        const c = a.map((v, j) => { const m0 = ((b[j] - p[1][j]) / Math.max(u1 - p[0], 1e-6)) * w, m1 = ((n[1][j] - v) / Math.max(n[0] - u0, 1e-6)) * w, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * v + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b[j] + (t3 - t2) * m1; }); row.set([...undo(unlab(c), sc.expo), 1], i * 4); }
      gl.bindTexture(gl.TEXTURE_2D, skyTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 1, gl.RGBA, gl.FLOAT, row); skyKey = sk;
    }
  };

  // ---- plates ------------------------------------------------------------------------------------------------------------------------------
  let W = 0, H = 0, S = 1, cssW = 0, cssH = 0, pw = 0, ph = 0, lw = 0, lh = 0, lowT = [], lowFbo = null, plates = [], build = 0, front = -1, back = -1, step = 0, made = 0, fresh = 0;
  const free = () => { for (const t of [...lowT, ...plates.flatMap((p) => [p.c, p.d])]) gl.deleteTexture(t); for (const f of [lowFbo, ...plates.map((p) => p.f)]) if (f) gl.deleteFramebuffer(f); lowT = []; plates = []; lowFbo = null; };
  let drift = 0, clock = 0, camX = 0, camY = 0, frame = 0, last = 0, seen = true, revealed = false, avg = 16.7, slow = 0, skip = 0, tock = 0;
  const px = { x: 0, y: 0 }, pxGoal = { x: 0, y: 0 };
  const view = () => {
    const a = cssW / cssH; let hz = .46; if (a > 1.9) hz -= Math.min(.14, (a - 1.9) * .1); if (a < 1) hz -= Math.min(.12, (1 - a) * .3);
    let tx = a * .4245, ty = .4245; if (tx > .78) { tx = .78; ty = tx / a; } if (tx < .35) { tx = .35; ty = tx / a; }
    return [tx, ty, hz, (1 - hz) * 2 * ty];
  };
  const flashAt = (t) => {                                          // a slow glow inside one tower, at most three times a minute
    const k = Math.floor(t / 23), l = t - k * 23 - 1.5 - (k % 3) * 1.7; if (l < 0) return [0, k % 3];
    return [clamp(smooth(0, .55, l) * Math.exp(-Math.max(l - .55, 0) / 1.2) + .55 * smooth(.9, 1.3, l) * Math.exp(-Math.max(l - 1.3, 0) / .9), 0, 1), k % 3];
  };
  const light = (P, v) => put(P, { uView: v, uSun: sc.dir, uGlow: sc.glow, uDiscCol: sc.disc, uDisc: sc.discA });
  const speed = () => (calm.matches ? 0 : FLOW * (Number(o.drift) / 100));

  function march(rounds) {                                          // one sixteenth of the plate that is being made
    const P = plates[build], v = view();
    if (step === 0) { plan(); survey(); P.shift = drift + speed() * 32 * (avg / 1000) * (skip ? 2 : 1); P.cam = [camX, sc.cy + camY, 0]; P.boil = clock * .0035; P.clock = clock; P.rounds = rounds; P.v = v; P.gap = [sc.gap[0] - P.shift, ...sc.gap.slice(1)]; P.gap[0] = ((P.gap[0] + TILE / 2) % TILE + TILE) % TILE - TILE / 2; }
    let fl = 0, core = [0, 0, 0, 1]; if (sc.flash) { const [f, i] = calm.matches ? [.5, 0] : flashAt(P.clock), t = sc.towers[[0, 1, 3][i]]; let x = (((t[0] - P.shift + TILE / 2) % TILE) + TILE) % TILE - TILE / 2; fl = f * sc.flash; core = [x, t[3] * .5, t[1], .55 * Math.max(t[2], .6)]; }
    const k = ORDER[step % 16], offs = [k % 4, k >> 2], top = Math.max(...sc.towers.map((t) => t[3])) + .16;
    gl.bindVertexArray(vao); gl.disable(gl.BLEND); gl.useProgram(marchP.p); bind(marchP, [['uNoise', noiseTex, gl.TEXTURE_3D], ['uWarp', warpTex, gl.TEXTURE_3D], ['uBlue', blueTex], ['uMap', mapTex], ['uAid', aidTex], ['uSky', skyTex]]); light(marchP, P.v);
    put(marchP, { uFull: [pw, ph], uOff: offs, uCam: P.cam, uAir: sc.air, uSunCol: sc.sunCol, uAmbTop: sc.ambTop, uAmbLow: sc.ambLow, uFlashCol: [.75, .82, 1], uTownCol: [1.9, .95, .32], uCore: core, uGap: P.gap, uShift: P.shift, uBoil: P.boil, uSeed: made * 3 + (step >> 4), uSigma: sc.sigma, uTopY: top, uBotY: -.13, uHaze: sc.haze, uPix: (2 * P.v[1]) / ph, uRough: sc.rough, uG: sc.g, uFlash: fl, uTown: sc.town });
    paint(lowFbo, lw, lh);
    gl.useProgram(spreadP.p); bind(spreadP, [['uCur', lowT[0]], ['uCurD', lowT[1]]]); put(spreadP, { uOff: offs }); if (step >= 16) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); } paint(P.f, pw, ph); gl.disable(gl.BLEND);
    if (++step >= rounds * 16) { step = 0; made++; back = front < 0 ? build : front; front = build; build = [0, 1, 2].find((i) => i !== front && i !== back); fresh = Math.max(0, fresh - 1); }
  }
  function show() {
    const v = view(), cam = [camX, sc.cy + camY, 0], move = (P) => [cam[0] - P.cam[0] + drift - P.shift, cam[1] - P.cam[1], 0, 1 / P.rounds], A = plates[back], B = plates[front];
    gl.bindVertexArray(vao); gl.disable(gl.BLEND); gl.useProgram(composeP.p); bind(composeP, [['uA', A.c], ['uAD', A.d], ['uB', B.c], ['uBD', B.d], ['uSky', skyTex]]); light(composeP, v);
    put(composeP, { uMoveA: move(A), uMoveB: move(B), uFull: [W, H], uSize: [pw, ph], uS: S, uTime: calm.matches ? 0 : clock, uExpo: sc.expo, uFlakes: sc.flakes, uStill: tock % 8, uMix: calm.matches || back === front ? 1 : clamp((step + 1) / 16, 0, 1) });
    paint(null, W, H);
  }

  function tick(now) {
    frame = 0; const dt = Math.min(.05, Math.max(.001, (now - (last || now - 16.7)) / 1000)); last = now; tock++;
    if (!baked()) { bakeSome(24); if (!baked()) { wake(); return; } }
    if (!pw) return;                                                // no size yet: the ResizeObserver wakes us
    const moving = !calm.matches;
    if (moving) { clock += dt; drift += dt * speed(); px.x += (pxGoal.x - px.x) * (1 - Math.exp(-dt / .3)); px.y += (pxGoal.y - px.y) * (1 - Math.exp(-dt / .3)); camX = px.x * .03; camY = px.y * .006; } else camX = camY = 0;
    let n = !revealed || fresh ? 4 : moving ? (skip && tock % 2 ? 0 : 1) : 2; const rounds = moving || made === 0 ? 1 : 8, still = () => !moving && made >= 2;
    while (n-- > 0 && !still()) march(step === 0 ? rounds : plates[build].rounds);
    if (front >= 0) { show(); if (!revealed) { revealed = true; root.dataset.ready = ''; } }
    if (moving && revealed) { avg += (dt * 1000 - avg) * .05; slow = avg > 21 ? slow + 1 : Math.max(0, slow - 1); if (slow > 90 && !skip) { skip = 1; slow = 0; } }      // a slow computer makes a plate in twice the time; the picture stays as sharp
    if (moving || !still()) wake();
  }
  function wake() { if (seen && !frame) frame = requestAnimationFrame(tick); }
  const restart = () => { step = 0; made = 0; fresh = 2; wake(); };

  const fit = () => {
    const w = root.offsetWidth, h = root.offsetHeight; if (w < 2 || h < 2) return;
    cssW = w; cssH = h; S = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (w * h))); W = Math.max(2, Math.round(w * S)); H = Math.max(2, Math.round(h * S)); if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    const q = Math.min(S, Math.sqrt(1.5e6 / (w * h))); pw = Math.max(16, Math.round(w * q)); ph = Math.max(16, Math.round(h * q)); lw = Math.ceil(pw / 4); lh = Math.ceil(ph / 4);
    free(); lowT = [make2(gl.RGBA16F, lw, lh, gl.CLAMP_TO_EDGE, gl.NEAREST), make2(gl.R16F, lw, lh, gl.CLAMP_TO_EDGE, gl.NEAREST)]; lowFbo = make(...lowT);
    plates = [0, 1, 2].map(() => { const c = make2(gl.RGBA16F, pw, ph), d = make2(gl.R16F, pw, ph); return { c, d, f: make(c, d) }; }); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    front = back = -1; build = 0; restart();
    if (revealed) { while (front < 0) march(1); show(); }                                                                          // a new size never shows an empty sky
  };

  // ---- the pointer shifts the view by a few pixels at most ---------------------------------------------------------------------------------
  addEventListener('pointermove', (e) => {
    if (calm.matches) return; const r = root.getBoundingClientRect(); if (!r.width || !r.height) return;
    pxGoal.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); pxGoal.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1); wake();
  }, { signal: off.signal, passive: true });
  const watcher = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) { last = 0; wake(); } }, { threshold: 0 }); watcher.observe(root);
  let sizeTimer = 0; const resized = new ResizeObserver(() => { if (!pw) { fit(); return; } clearTimeout(sizeTimer); sizeTimer = setTimeout(() => { if (root.offsetWidth !== cssW || root.offsetHeight !== cssH) fit(); }, 90); }); resized.observe(root);
  calm.addEventListener('change', restart, { signal: off.signal });
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal: off.signal });
  plan(); fit(); wake();

  return {
    update(next = {}) { o = { ...o, ...next }; restart(); },
    destroy() {
      off.abort(); resized.disconnect(); watcher.disconnect(); cancelAnimationFrame(frame); frame = 0; seen = false; clearTimeout(sizeTimer); free();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const clean = canvas.cloneNode(); clean.removeAttribute('width'); clean.removeAttribute('height'); canvas.replaceWith(clean); delete root.dataset.fault; delete root.dataset.ready;
    },
  };
}
