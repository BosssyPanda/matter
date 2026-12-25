// A sheet of copper drawn live. Pass one bakes the hammering (slope, cavity, where patina can grow) once per size.
// Pass two lights it every frame, so the lamp can sweep across and every facet flashes on its own.
const COMMON = `#version 300 es
precision highp float; precision highp int;
uvec3 pcg3d(uvec3 v) {
  v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v;
}
vec3 hash3(ivec3 c) { return vec3(pcg3d(uvec3(c + 32768))) * (1. / 4294967295.); }
float h2(vec2 i) { return float(pcg3d(uvec3(ivec3(ivec2(i), 5) + 32768)).x) * (1. / 4294967295.); }
// Value noise with its slope: (value, d/dx, d/dy).
vec3 vn(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.), du = 30. * f * f * (f * (f - 2.) + 1.);
  float a = h2(i), b = h2(i + vec2(1, 0)), c = h2(i + vec2(0, 1)), d = h2(i + vec2(1, 1));
  float k1 = b - a, k2 = c - a, k4 = a - b - c + d;
  return vec3(a + k1 * u.x + k2 * u.y + k4 * u.x * u.y, du * vec2(k1 + k4 * u.y, k2 + k4 * u.x));
}
vec3 fbm(vec2 p) {
  vec3 r = vec3(0.); float a = .5, f = 1.;
  for (int i = 0; i < 4; i++) { vec3 n = vn(p * f + float(i) * 17.3); r += a * vec3(n.x, n.yz * f); a *= .5; f *= 2.03; }
  return r;
}
`;

const BAKE = `${COMMON}
uniform vec2 res, box; uniform float dpr, S, depth, seam, unit;
uniform vec4 rects[10]; uniform int nrect;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
float gFacet;

// One hammer pass: round marks of random size, squash, dish and tilt. The one struck last at a point wins,
// so marks overlap, and each keeps a crisp rim where it stops.
vec4 dents(vec2 q, float cell, float L, float presence, float tmax, float dishLo, float dishHi, float crease) {
  vec2 g = q / cell, ic = floor(g);
  float best = -1., bR = 1., br = 1.; vec2 bc = vec2(0.), bd = vec2(0.);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = ic + vec2(i, j);
    vec3 r1 = hash3(ivec3(c, int(L))), r2 = hash3(ivec3(c, int(L) + 37));
    if (r1.z > presence) continue;
    vec2 ctr = c + .5 + (r1.xy - .5) * .8, d = g - ctr;
    float R = mix(.6, 1.02, r2.x), a = r2.y * 6.2832;
    vec2 e = vec2(cos(a), sin(a)), dr = vec2(dot(d, e), dot(d, vec2(-e.y, e.x)));
    dr.y *= mix(1., 1.2, r2.z);
    float r = length(dr) / R, th = atan(dr.y, dr.x);
    r *= 1. + .05 * sin(3. * th + r1.x * 6.28) + .035 * sin(5. * th + r1.y * 6.28) + .025 * sin(8. * th + r2.x * 6.28);
    float pr = fract(r1.x * 17.31 + r2.y * 5.73 + r1.y * 3.1);
    if (r < 1. && pr > best) { best = pr; bc = c; bd = d; bR = R; br = r; }
  }
  if (best < 0.) { gFacet = .5; return vec4(0.); }
  vec3 r3 = hash3(ivec3(bc, int(L) + 91));
  float flat_ = step(.74, fract(r3.x * 7.77 + r3.y * 3.13 + r3.z * 1.7));        // a few marks are flat faces, the rest are shallow dishes
  float ta = r3.x * 6.2832, tm = tmax * mix(.15, 1., pow(r3.y, 1.3)) * mix(1., 2., flat_);
  vec2 tilt = vec2(cos(ta), sin(ta)) * tm;
  vec2 dish = (bd / bR) * mix(dishLo, dishHi, r3.z) * mix(1., .25, flat_);
  float bdist = (1. - br) * bR * cell;
  float edge = 1. - smoothstep(0., 2.6, bdist);
  vec2 cr = normalize(bd + 1e-5) * crease * edge;
  gFacet = r3.y;
  return vec4(tilt + dish + cr, (1. - br * br) * mix(.12, 1., r3.x * r3.x), edge);
}
float calmAt(vec2 p) {
  float c = 0.;
  for (int i = 0; i < 10; i++) {
    if (i >= nrect) break;
    vec4 r = rects[i]; vec2 hs = r.zw * .5, q = abs(p - r.xy - hs) - hs + 12.;
    float sd = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 12.;
    c = max(c, 1. - smoothstep(-2., 5., sd));
  }
  return c;
}
float seamX(float y) { return box.x * .845 + 6. * unit * sin(y * .019 + 1.3) + 3. * unit * sin(y * .0067 + .4); }

void main() {
  vec2 fc = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y), p = fc / dpr;
  float x0 = seamX(p.y);
  float right = seam > .5 ? step(x0, p.x) : 0.;
  vec2 q = p + right * vec2(1237., 513.);

  vec4 d0 = dents(q, S, 0., 1.0, .24, .14, .34, .26); float f0 = gFacet;
  vec4 d1 = dents(q, S * .5, 1., .42, .06, .08, .18, .16);
  vec4 d2 = dents(q, S * .22, 2., .4, .025, .05, .11, .06);
  vec4 d3 = dents(q, S * .1, 3., .4, .012, .04, .1, .03);
  vec2 big = d0.xy + d1.xy; vec2 mid = d2.xy;
  vec3 ub = fbm(q / 420.);
  big += ub.yz * (1. / 420.) * 26.;
  vec2 fine = d3.xy * .8;
  vec3 m1 = vn(q / 1.9), m2 = vn(q / 5.3);
  fine += m1.yz * (.07 / 1.9) + m2.yz * (.07 / 5.3) + (vec2(h2(fc * 1.01), h2(fc * 1.01 + 91.)) - .5) * .05;
  vec2 ps = vec2(dot(q, vec2(.8, .6)), dot(q, vec2(-.6, .8)));
  vec3 sc = vn(vec2(ps.x / 70., ps.y / 1.25));
  fine += vec2(-.6, .8) * sc.z * (.03 / 1.25);

  float cav = d0.z + d1.z * .55 + d2.z * .3 + d3.z * .12;
  float crease = max(d0.w, max(d1.w * .6, d2.w * .3));

  // The planished patches under words: hammered flat, with a small step where the hammering stops.
  float calm = calmAt(p);
  vec2 gc = vec2(calmAt(p + vec2(1., 0.)) - calm, calmAt(p + vec2(0., 1.)) - calm);
  vec2 s = big * (1. - .93 * calm) * depth + mid * (1. - .1 * calm) * depth * (1. + .75 * calm) + fine * (1. - .2 * calm) * min(depth + .35, 1.2) - gc * 3.4;

  // The rolled lip round the sheet and the groove behind it.
  vec2 dd = vec2(min(p.x, box.x - p.x), min(p.y, box.y - p.y));
  float dl = min(dd.x, dd.y);
  vec2 inw = dd.x < dd.y ? vec2(p.x < box.x * .5 ? 1. : -1., 0.) : vec2(0., p.y < box.y * .5 ? 1. : -1.);
  float bc = 5.5 * unit, bw = 3. * unit, gcn = 15.5 * unit, gw = 4.6 * unit;
  float bead = exp(-pow((dl - bc) / bw, 2.)), groove = exp(-pow((dl - gcn) / gw, 2.));
  float dh = 1.7 * bead * (-2. * (dl - bc) / (bw * bw)) - .9 * groove * (-2. * (dl - gcn) / (gw * gw));
  s += inw * dh;
  float P = .02 + .85 * exp(-pow((dl - gcn) / (gw * .55), 2.)) * (1. - calm) * clamp((fbm(p / 10.).x - .54) * 5., 0., 1.3) + .6 * exp(-pow((dd.x + dd.y) / (34. * unit), 2.)) * (.3 + 1.2 * fbm(p / 14.).x);
  cav += .5 * groove;

  // The lap seam: the left sheet lies over the right one. A bead on its edge, a drop, a dark crevice below.
  if (seam > .5) {
    float dx = p.x - x0, w = 1.5 * unit, H = 4.4 * unit;
    s.x += -H * exp(-dx * dx / (w * w)) / (w * 1.7725);
    float xb = x0 - 2.7 * unit, wb = 1.9 * unit, hb = 1.5 * unit * exp(-pow((p.x - xb) / wb, 2.));
    s.x += hb * (-2. * (p.x - xb) / (wb * wb));
    cav += .9 * exp(-pow(max(dx, 0.) / (6.5 * unit), 1.4)) * step(0., dx);
    P += .9 * exp(-pow((dx - 2.5 * unit) / (3.2 * unit), 2.)) * step(-1.5 * unit, dx) * clamp((fbm(vec2(p.x / 4., p.y / 26.)).x - .42) * 4., 0., 1.4) + .1 * exp(-pow(dx / (22. * unit), 2.));
    // Rivets, set by hand: never quite level, never quite equal.
    float pitch = 63. * unit, k = floor(p.y / pitch + .5);
    vec3 rr = hash3(ivec3(int(k), 3, 9));
    float ry = k * pitch + (rr.x - .5) * 4. * unit;
    if (ry > 40. * unit && ry < box.y - 40. * unit) {
      vec2 rc = vec2(seamX(ry) - 22. * unit + (rr.y - .5) * 3. * unit, ry), rd = p - rc;
      float R = 8.4 * unit * (.93 + .14 * rr.z), rn = length(rd) / R;
      vec2 rad = rd / (length(rd) + 1e-4);
      if (rn < 1.) {
        s += -rad * 1.35 * pow(rn, 1.5) * smoothstep(.2, .66, rn);
        vec2 pm = rd - vec2(-.3, -.22) * R * (1. + rr.x * .3); float pr = length(pm) / (R * .27);
        if (pr < 1.) s += pm / (R * .27) * .6;
        cav += .15;
      }
      float ring = exp(-pow((rn - 1.13) / .17, 2.)) * step(1., rn);
      cav += .9 * ring; P += .55 * ring * (.15 + 1.3 * vn(p / 2.5).x) * clamp(rad.y * .8 + .45, 0., 1.);
      float dy = p.y - rc.y;
      P += smoothstep(R * .8, R * 1.5, dy) * exp(-pow((p.x - rc.x - (rr.z - .5) * 3.) / (R * .3), 2.)) * exp(-max(dy - R, 0.) / (R * 1.9)) * (.35 + 1.3 * vn(vec2(p.x / 2., p.y / 14.)).x) * .95;
      float sh = 1. - smoothstep(1., 1.7, length(rd - vec2(.5, .62) * R) / R);
      cav += .5 * sh * step(1., rn);
    }
  }

  float low = fbm(q / 90.).x, rag = fbm(q / 7.5).x;
  P += .8 * cav * (1. - .75 * calm) + .1 * crease * (1. - calm) + (low - .45) * .42 + (rag - .45) * .5;
  P *= 1. - .9 * calm;
  cav = clamp(cav, 0., 1.4);

  vec3 c1 = fbm(p / 4.6), c2 = vn(p / 1.6), c3 = fbm(p / 15.);
  float crust = clamp(c1.x * .62 + c2.x * .26 + c3.x * .34 - .08, 0., 1.);
  vec3 tn = fbm(q / 170.);
  float tint = clamp(.5 + (tn.x - .45) * 1.5 + (f0 - .5) * .55, 0., 1.);

#ifdef BYTE
  o0 = vec4(clamp(s / 4. + .5, 0., 1.), clamp(cav, 0., 1.), clamp(P / 2., 0., 1.));
#else
  o0 = vec4(s, cav, P);
#endif
  o1 = vec4(tint, calm, crust, 1.);
}`;

const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

const LIGHT = `${COMMON}
uniform sampler2D t0, t1;
uniform vec2 res; uniform float dpr, shine, lamp_i, tau, unit, heat;
uniform vec3 lamp, copper, verd; uniform float ink_dark;
uniform vec4 blows[16], bseed[16];
out vec4 o;
const float PI = 3.14159265;
float ggx(float nh, float a) { float a2 = a * a, d = nh * nh * (a2 - 1.) + 1.; return a2 / (PI * d * d); }
float luma(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
void main() {
  ivec2 ic = ivec2(gl_FragCoord.xy);
  vec4 A = texelFetch(t0, ic, 0), B = texelFetch(t1, ic, 0);
#ifdef BYTE
  vec2 s = (A.xy - .5) * 4.; float cav = A.z, P = A.w * 2.;
#else
  vec2 s = A.xy; float cav = A.z, P = A.w;
#endif
  float tint = B.x, calm = B.y, crust = B.z;
  vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) / dpr;

  // Fresh blows: each one is a new dent, struck last, so it wins over what was there. It rings, flashes and strips the patina.
  float struck = 0., spark = 0.;
  for (int i = 0; i < 16; i++) {
    vec4 b = blows[i]; if (b.w < 0. || b.z <= 0.) continue;
    vec2 d = p - b.xy; float R = b.z, dl = length(d), age = b.w;
    float th = atan(d.y, d.x), ph = bseed[i].x * 3.7;
    float r = dl / R * (1. + .07 * sin(3. * th + ph) + .05 * sin(5. * th + ph * 1.7) + .03 * sin(7. * th - ph));
    if (r > 6.) continue;
    float ring = sin(dl / (R * .5) - age * 34.) * exp(-age * 5.5) * exp(-dl / (R * 2.8)) * smoothstep(.9, 1.3, r) * smoothstep(0., .03, age) * .075;
    if (dl > 0.) s += d / dl * ring;
    if (r < 1.12) {
      vec4 sd = bseed[i];
      float t = age, e = t < .05 ? smoothstep(0., .05, t) * 1.5 : 1. + .5 * exp(-(t - .05) * 15.) * cos((t - .05) * 40.);
      vec2 ang = vec2(cos(sd.x), sin(sd.x));
      vec2 dent = ang * sd.y + (d / R) * sd.z * 1.7;
      float edge = 1. - smoothstep(0., 1.6, (1. - r) * R * dpr);
      float cover = 1. - smoothstep(.97, 1.01, r);
      vec2 cr = d / (dl + 1e-4) * 1.0 * edge * step(r, 1.);
      s = mix(s, (dent + cr) * e, cover);
      cav = mix(cav, (1. - r * r) * .7, cover);
      struck = max(struck, cover * smoothstep(0., .04, age));
      spark = max(spark, exp(-age * 9.) * (1. - smoothstep(.15, 1., r)) * step(0., age));
    }
  }
  P *= 1. - struck;

  vec3 n = normalize(vec3(-s, 1.));
  vec3 Lv = vec3(lamp.xy - p, lamp.z); float dist = length(Lv); vec3 L = Lv / dist;
  vec3 H = normalize(L + vec3(0., 0., 1.));
  float nh = max(dot(n, H), 0.), nl = max(dot(n, L), 0.), vh = H.z;
  float far = length(lamp.xy - p) / (lamp.z * 1.0);
  float atten = 1. / (1. + far * far * 1.1);

  // Copper: reflects the lamp in two lobes, one sharp for each facet, one wide for the sheen, tinted by the metal.
  float tar = smoothstep(.35, 1., 1. - tint) * .42 + smoothstep(.55, 1., tint) * .12;
  vec3 F0 = pow(copper, vec3(.92)) * mix(vec3(1.), vec3(.74, .58, .52), tar);
  F0 *= mix(vec3(1.), vec3(1.0, .86, .9), smoothstep(.7, 1., tint) * .8);                 // a rose cast where the metal was warmed
  F0 = mix(F0, F0 * vec3(1.3, 1.12, 1.0), struck);
  vec3 F = F0 + (1. - F0) * pow(1. - vh, 5.);
  float rough = mix(.52, .14, clamp(shine + .25 * struck, 0., 1.));
  float aS = rough * rough;
  float sharp = ggx(nh, aS) * aS * aS * PI * 4.4;
  vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.);
  float E = .075 + 1.0 * pow(max(dot(r, L), 0.), 8. + 4. * shine);
  vec3 lampCol = vec3(1., .88, .74) * lamp_i;
  float pool = exp(-pow(length(lamp.xy - p) / (lamp.z * .8), 2.));
  vec3 metal = F0 * E * lamp_i * mix(.2, 1., atten) * (1. + .55 * pool) + F * lampCol * sharp * nl * atten * (1. + 1.3 * pool);
  metal *= mix(1., .55, smoothstep(.2, 1., cav) * .8);

  // Verdigris: a powder, so it only takes the light, and it takes it into its crust.
  float m = smoothstep(tau, tau + .13, P + (crust - .5) * .3);
  float halo = smoothstep(tau - .3, tau - .01, P) * (1. - m);
  metal *= mix(vec3(1.), vec3(.5, .36, .3), halo * .85);
  float cx = texelFetch(t1, ic + ivec2(1, 0), 0).z - crust, cy = texelFetch(t1, ic + ivec2(0, 1), 0).z - crust;
  vec2 crustS = vec2(cx, cy) * 2.4;
  vec3 nP = normalize(vec3(-(s * .75 + crustS), 1.));
  float dif = max(dot(nP, L), 0.);
  vec3 vd = pow(verd, vec3(2.2)) * .8, vdark = vd * vec3(.14, .27, .32), vpale = mix(vd, vec3(.5, .62, .54), .55);
  vec3 alb = mix(vdark, vd * .85, smoothstep(.2, .55, crust));
  alb = mix(alb, alb * vec3(.62, .93, 1.2), smoothstep(.45, .8, tint) * .6);
  alb = mix(alb, vpale, smoothstep(.55, .88, crust) * .75);
  alb *= .78 + .22 * (1. - cav);
  vec3 patina = alb * (.08 + .85 * dif * dif * atten * lamp_i + .06 * nP.z) * (.75 + .4 * smoothstep(.25, .9, P));
  vec3 col = mix(metal, patina, m);

  // The patch where words go: kept between two tones so that dark or light type always reads.
  float Y = luma(col);
  float lo = ink_dark > .5 ? luma(copper) * 1.12 : 0., hi = ink_dark > .5 ? 3. : luma(copper) * .5;
  float Yc = clamp(Y, lo, hi);
  col *= mix(1., Yc / max(Y, 1e-4), calm);

  col += vec3(1., .62, .34) * spark * 1.3 * (1. - .4 * (1. - struck));
  float mx = max(col.r, max(col.g, col.b));
  col *= (1. - exp(-mx * 1.35)) / max(mx, 1e-4) * 1.02;
  float lum = luma(col);
  col *= mix(vec3(1.2, .8, .68), vec3(1.), smoothstep(.0, .12, lum));      // the shadows of copper go red, not grey
  float gold = smoothstep(.45, 1., max(col.r, max(col.g, col.b))) * (1. - m);
  col += vec3(.1, .11, .08) * gold * gold;                                          // and its brightest facets go golden, never white
  col = mix(col, vec3(luma(col)), .1 * (1. - m));
  col = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  col = pow(col, vec3(1., 1.09, 1.22));
  col = mix(col, col * col * (3. - 2. * col), .3);
  col += (h2(gl_FragCoord.xy) - .5) / 255.;
  o = vec4(col, 1.);
}`;

/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size, and nothing says when that is over. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

export function mount(root, options = {}) {
  let o = { patina: 60, size: 116, depth: 60, polish: 60, seam: true, ...options };
  const canvas = root.querySelector('.mt-hammered-copper__sheet');
  const slot = root.querySelector('.mt-hammered-copper__slot');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return { update() {}, destroy() {}, replay() {} };         // the stylesheet's flat copper stays

  const fine = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const head = fine ? '' : '#define BYTE\n';
  const withDefs = (src) => src.replace('#version 300 es\n', `#version 300 es\n${head}`);
  const build = (vertex, fragment) => {
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, withDefs(vertex)], [gl.FRAGMENT_SHADER, withDefs(fragment)]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); }
    gl.bindAttribLocation(program, 0, 'p'); gl.linkProgram(program);
    const at = {}; return { program, at: (n) => (at[n] ??= gl.getUniformLocation(program, n)) };
  };
  const bake = build(VERTEX, BAKE); const light = build(VERTEX, LIGHT);
  const plane = gl.createVertexArray(); gl.bindVertexArray(plane);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const tex = [gl.createTexture(), gl.createTexture()]; const target = gl.createFramebuffer();
  const scratch = document.createElement('canvas'); scratch.width = scratch.height = 1; const sctx = scratch.getContext('2d', { willReadFrequently: true });

  let W = 2, H = 2, scale = 1, unit = 1, rects = [];
  let frame = 0, last = 0, seen = true, dirty = true, baked = false, sweepAt = -1;
  const lamp = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, z: 400, held: false };
  const blows = Array.from({ length: 16 }, () => ({ x: 0, y: 0, r: 0, born: -1e9, seed: [0, 0, 0] }));
  let next = 0, struckAt = [0, 0, 0]; let pointerIn = false;
  let colour = { copper: [0.456, 0.122, 0.042], verd: [0.079, 0.352, 0.258], dark: 1 };

  // CSS colour of any kind to linear light, by painting one pixel.
  const parse = (text, fallback) => {
    try { sctx.clearRect(0, 0, 1, 1); sctx.fillStyle = '#000'; sctx.fillStyle = String(text).trim() || fallback; sctx.fillRect(0, 0, 1, 1); const d = sctx.getImageData(0, 0, 1, 1).data; return [lin(d[0] / 255), lin(d[1] / 255), lin(d[2] / 255)]; } catch { return [0.456, 0.122, 0.042]; }
  };
  const readColours = () => {
    const cs = getComputedStyle(root);
    const cu = parse(cs.getPropertyValue('--copper'), '#b4623a'); const ve = parse(cs.getPropertyValue('--verdigris'), '#4fa08b');
    // The type on the sheet decides which way the smoothed patches lean: dark type wants bright metal, light type wants dark.
    const ink = parse(cs.color, '#1a0b05');
    colour = { copper: cu, verd: ve, dark: 0.2126 * ink[0] + 0.7152 * ink[1] + 0.0722 * ink[2] < 0.3 ? 1 : 0 };
  };

  // Where words sit: the lines of text in the slot, merged into a few patches.
  function collect() {
    const base = canvas.getBoundingClientRect(); const box = boxOf(canvas); const kx = base.width / box.width || 1, ky = base.height / box.height || 1; const out = [];
    const walk = document.createTreeWalker(slot, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.data.trim() || n.parentElement.closest('[hidden], script, style')) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const r of rg.getClientRects()) if (r.width > 4 && r.height > 6) out.push([(r.left - base.left) / kx, (r.top - base.top) / ky, (r.right - base.left) / kx, (r.bottom - base.top) / ky]);
    }
    const pad = 15 * unit; let list = out.map((r) => [r[0] - pad, r[1] - pad * .8, r[2] + pad, r[3] + pad * .8]);
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < list.length && !again; i++) for (let j = i + 1; j < list.length && !again; j++) {
        const a = list[i], b = list[j];
        if (a[0] < b[2] + 10 && b[0] < a[2] + 10 && a[1] < b[3] + 10 && b[1] < a[3] + 10) { list[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; list.splice(j, 1); again = true; }
      }
    }
    while (list.length > 10) { list.sort((a, b) => a[1] - b[1]); const a = list.shift(), b = list.shift(); list.unshift([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]); }
    const key = (arr) => arr.map((r) => r.map((v) => Math.round(v / 2)).join(',')).join(';');
    const fresh = list.map((r) => [r[0], r[1], r[2] - r[0], r[3] - r[1]]);
    if (key(fresh) !== key(rects)) { rects = fresh; dirty = true; }
  }

  function rebake() {
    const box = boxOf(canvas);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, W, H); gl.useProgram(bake.program); gl.bindVertexArray(plane);
    gl.uniform2f(bake.at('res'), W, H); gl.uniform2f(bake.at('box'), box.width, box.height); gl.uniform1f(bake.at('dpr'), scale); gl.uniform1f(bake.at('unit'), unit);
    gl.uniform1f(bake.at('S'), clamp(Number(o.size), 50, 300) * unit); gl.uniform1f(bake.at('depth'), clamp(Number(o.depth) / 100 * 1.7, 0, 1.8)); gl.uniform1f(bake.at('seam'), o.seam === false || o.seam === 'false' ? 0 : 1);
    const flat = new Float32Array(40); rects.slice(0, 10).forEach((r, i) => flat.set(r, i * 4)); gl.uniform4fv(bake.at('rects[0]'), flat); gl.uniform1i(bake.at('nrect'), Math.min(rects.length, 10));
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    baked = true; dirty = false;
  }

  function draw(now) {
    if (!baked || dirty) rebake();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(light.program); gl.bindVertexArray(plane);
    for (let i = 0; i < 2; i++) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex[i]); gl.uniform1i(light.at(`t${i}`), i); }
    gl.uniform2f(light.at('res'), W, H); gl.uniform1f(light.at('dpr'), scale); gl.uniform1f(light.at('unit'), unit);
    gl.uniform1f(light.at('shine'), clamp(o.polish / 100, 0, 1)); gl.uniform1f(light.at('lamp_i'), 1);
    gl.uniform1f(light.at('tau'), 1.8 - 1.65 * (clamp(o.patina, 0, 100) / 100) ** .75);
    gl.uniform3f(light.at('lamp'), lamp.x, lamp.y, lamp.z);
    gl.uniform3fv(light.at('copper'), colour.copper); gl.uniform3fv(light.at('verd'), colour.verd.map((c) => c ** (1 / 2.2))); gl.uniform1f(light.at('ink_dark'), colour.dark);
    const bl = new Float32Array(64), sd = new Float32Array(64);
    blows.forEach((b, i) => { const age = (now - b.born) / 1000; bl.set([b.x, b.y, b.r, b.born < -1e8 ? -1 : (calm.matches ? 9 : age)], i * 4); sd.set([b.seed[0], b.seed[1], b.seed[2], 0], i * 4); });
    gl.uniform4fv(light.at('blows[0]'), bl); gl.uniform4fv(light.at('bseed[0]'), sd);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const rest = () => ({ x: root.clientWidth * .27, y: root.clientHeight * .17 });
  const path = (t) => { const e = 1 - (1 - t) ** 3, a = rest(); return { x: root.clientWidth * 1.06 + (a.x - root.clientWidth * 1.06) * e, y: root.clientHeight * .96 + (a.y - root.clientHeight * .96) * e + Math.sin(e * Math.PI) * root.clientHeight * -.1 }; };
  const busy = (now) => !calm.matches && (sweepAt >= 0 || Math.hypot(lamp.tx - lamp.x, lamp.ty - lamp.y) > .3 || Math.hypot(lamp.vx, lamp.vy) > 2 || blows.some((b) => now - b.born < 1400));

  function tick(t) {
    const dt = Math.min(0.04, Math.max(0.001, (t - last) / 1000)); last = t;
    if (sweepAt >= 0) { const k = (t - sweepAt) / 1050; if (k >= 1 || lamp.held) { sweepAt = -1; if (!lamp.held) { const a = rest(); lamp.tx = a.x; lamp.ty = a.y; } } else { const a = path(k); lamp.tx = a.x; lamp.ty = a.y; } }
    // The lamp hangs on a chain: it follows a little late and swings past once.
    const w = 2 * Math.PI * 5.6, z = .7;
    for (const ax of ['x', 'y']) { const f = -w * w * (lamp[ax] - lamp[`t${ax}`]) - 2 * z * w * lamp[`v${ax}`]; lamp[`v${ax}`] += f * dt; lamp[ax] += lamp[`v${ax}`] * dt; }
    draw(t);
    frame = seen && busy(t) ? requestAnimationFrame(tick) : 0;
    if (!frame) { lamp.vx = lamp.vy = 0; }
  }
  const run = () => { if (!seen) return; if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  const still = () => { draw(performance.now()); };
  const settle = () => { lamp.x = lamp.tx; lamp.y = lamp.ty; lamp.vx = lamp.vy = 0; still(); };

  function fit() {
    const r = boxOf(root); if (r.width < 2 || r.height < 2) return;
    scale = Math.min(devicePixelRatio || 1, 1.75); const px = r.width * r.height * scale * scale; if (px > 2.4e6) scale *= Math.sqrt(2.4e6 / px);
    W = Math.max(2, Math.round(r.width * scale)); H = Math.max(2, Math.round(r.height * scale));
    canvas.width = W; canvas.height = H; unit = clamp(r.width / 815, .62, 1.5); lamp.z = Math.max(r.width, r.height) * .85;
    const kind = fine ? gl.RGBA16F : gl.RGBA8, type = fine ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    tex.forEach((t, i) => {
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, kind, W, H, 0, gl.RGBA, type, null);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    });
    collect(); dirty = true;
    if (!pointerIn && sweepAt < 0) { const a = rest(); lamp.tx = a.x; lamp.ty = a.y; lamp.x = a.x; lamp.y = a.y; }
    still();
  }

  const at = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  function strike(x, y) {
    const R = clamp(Number(o.size), 50, 300) * unit * (.3 + Math.random() * .16);
    const b = blows[next]; next = (next + 1) % blows.length;
    Object.assign(b, { x, y, r: R, born: performance.now(), seed: [Math.random() * 6.283, .06 + Math.random() * .16, .12 + Math.random() * .1] }); struckAt = [x, y, performance.now()];
    if (calm.matches) still(); else run();      // with reduced motion the dent is drawn once, finished, and the sheet rests
  }
  const interactive = (el) => !!el.closest('button, a, input, select, textarea, label, summary, [role="button"], [tabindex]');
  root.addEventListener('pointerenter', () => { pointerIn = true; }, { signal: off.signal });
  root.addEventListener('pointermove', (e) => {
    pointerIn = true; const [x, y] = at(e); lamp.held = true; lamp.tx = x; lamp.ty = y;
    if (e.buttons & 1 && !interactive(e.target) && Math.hypot(x - struckAt[0], y - struckAt[1]) > 46 * unit && performance.now() - struckAt[2] > 80) strike(x, y);
    if (calm.matches) settle(); else run();
  }, { signal: off.signal });
  root.addEventListener('pointerdown', (e) => { if (e.button !== 0 || interactive(e.target)) return; const [x, y] = at(e); lamp.held = true; lamp.tx = x; lamp.ty = y; strike(x, y); }, { signal: off.signal });
  const leave = () => { pointerIn = false; lamp.held = false; const a = rest(); lamp.tx = a.x; lamp.ty = a.y; if (calm.matches) settle(); else run(); };
  root.addEventListener('pointerleave', leave, { signal: off.signal });
  root.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leave(); }, { signal: off.signal });
  root.addEventListener('pointercancel', leave, { signal: off.signal });
  calm.addEventListener('change', () => { if (calm.matches) { sweepAt = -1; const a = lamp.held ? { x: lamp.tx, y: lamp.ty } : rest(); lamp.tx = a.x; lamp.ty = a.y; settle(); } else run(); }, { signal: off.signal });
  gl.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), { signal: off.signal });

  const size = new ResizeObserver(fit); size.observe(root);
  const words = new MutationObserver(() => { collect(); if (dirty) still(); }); words.observe(slot, { childList: true, subtree: true, characterData: true });
  const inner = new ResizeObserver(() => { collect(); if (dirty) still(); }); inner.observe(slot);
  document.fonts?.addEventListener?.('loadingdone', () => { collect(); if (dirty) still(); }, { signal: off.signal });
  document.fonts?.ready.then(() => { if (!off.signal.aborted) { collect(); if (dirty) still(); } });
  const sight = new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was) { if (sweepAt < 0 && !began) opening(); run(); } else if (seen) run(); }); sight.observe(root);

  let began = false;
  function opening() {
    began = true;
    if (calm.matches) { const a = rest(); lamp.tx = lamp.x = a.x; lamp.ty = lamp.y = a.y; still(); return; }
    lamp.held = false; sweepAt = performance.now() + 60; const a = path(0); lamp.x = lamp.tx = a.x; lamp.y = lamp.ty = a.y; lamp.vx = lamp.vy = 0; run();
  }
  readColours(); fit();
  if (seen) opening();
  return {
    update(more) {
      const before = `${o.size}|${o.depth}|${o.seam}`; o = { ...o, ...more }; readColours(); collect();
      if (before !== `${o.size}|${o.depth}|${o.seam}`) dirty = true;
      still();
    },
    replay() { began = false; opening(); },
    destroy() {
      off.abort(); size.disconnect(); inner.disconnect(); words.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); seen = false;
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh);
    },
  };
}
