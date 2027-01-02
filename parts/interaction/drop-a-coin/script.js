export function mount(root, options = {}) {
  let o = { amounts: '5, 10, 20', currency: 'EUR', give: 'Donate', wear: 55, depth: 60, ...options };
  const VERT = "#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }", FRAG = "#version 300 es\nprecision highp float;\nprecision highp sampler2DArray;\nuniform vec2 uSz, uBoxP, uBoxS;\nuniform float uP, uK, uDepth, uWear, uHold, uPop, uNT;\nuniform int uNS;\nuniform sampler2D uGround, uTxt;\nuniform sampler2DArray uMap;\nuniform vec4 uSlot;\nuniform vec4 uC[8];\nuniform vec4 uI[8];\nuniform vec3 uM0[8], uM1[8], uM2[8];\nuniform vec3 uMetal[3];\nuniform vec3 uInk, uHoldCol;\nout vec4 o;\nconst vec3 LD = normalize(vec3(-.55, -.45, .7)), LF = normalize(vec3(-.42, .78, .46));\nconst float Z0 = 1500.;\nfloat sdCap(vec2 p) { p -= uSlot.xy; vec2 q = vec2(max(abs(p.x) - uSlot.z, 0.), p.y); return length(q) - uSlot.w; }\nfloat hitCoin(vec3 o, vec3 d, float R, float h, out vec3 q, out int face) {\n  float best = 1e9; face = 0; q = vec3(0.);\n  if (abs(d.z) > 1e-6) {\n    for (int s = 0; s < 2; s++) {\n      float zc = s == 0 ? h : -h;\n      float t = (zc - o.z) / d.z;\n      vec3 p = o + t * d;\n      if (t > 0. && dot(p.xy, p.xy) <= R * R && t < best) { best = t; q = p; face = s + 1; }\n    }\n  }\n  float a = dot(d.xy, d.xy);\n  if (a > 1e-8) {\n    float b = dot(o.xy, d.xy), c = dot(o.xy, o.xy) - R * R, disc = b * b - a * c;\n    if (disc > 0.) {\n      float sq = sqrt(disc);\n      for (int s = 0; s < 2; s++) {\n        float t = (-b + (s == 0 ? -sq : sq)) / a;\n        vec3 p = o + t * d;\n        if (t > 0. && abs(p.z) <= h && t < best) { best = t; q = p; face = 3; }\n      }\n    }\n  }\n  return face == 0 ? -1. : best;\n}\nfloat shadowAt(vec3 P, int skip) {\n  for (int j = 0; j < 8; j++) {\n    if (j == skip || uC[j].w <= 0.) continue;\n    vec3 oc = P - uC[j].xyz;\n    vec3 ol = vec3(dot(oc, uM0[j]), dot(oc, uM1[j]), dot(oc, uM2[j]));\n    vec3 dl = vec3(dot(LD, uM0[j]), dot(LD, uM1[j]), dot(LD, uM2[j]));\n    vec3 q; int f;\n    hitCoin(ol, dl, uC[j].w, uI[j].x * .5, q, f);\n    if (f > 0) return 1.;\n  }\n  return 0.;\n}\nvec3 shadeCoin(int i, vec3 q, int f, vec3 P) {\n  float R = uC[i].w, h = uI[i].x * .5;\n  int k = int(uI[i].y + .5);\n  vec3 m0 = uM0[i], m1 = uM1[i], m2 = uM2[i];\n  vec3 nl, base = uMetal[k];\n  float hgt = .5, cav = 0., scr = 0., nz = .5, edge = 0.;\n  vec3 V = normalize(vec3(0., uK, 1.));\n  if (f == 3) {\n    float th = atan(q.y, q.x);\n    float reed = sin(th * 170.);\n    vec3 rad = vec3(cos(th), sin(th), 0.), tg = vec3(-sin(th), cos(th), 0.);\n    nl = normalize(rad + tg * reed * .5 + vec3(0., 0., 1.) * (q.z / h) * .22);\n    edge = 1.;\n    nz = .5 + .5 * reed;\n  } else {\n    vec2 uv = q.xy / (2. * R) + .5;\n    float sx = 1.;\n    if (f == 2) { uv.x = 1. - uv.x; sx = -1.; }\n    float layer = float(k), e = 1. / uNT;\n    vec4 c0 = texture(uMap, vec3(uv, layer));\n    hgt = c0.r; cav = c0.g; scr = c0.b; nz = c0.a;\n    float hx = texture(uMap, vec3(uv + vec2(e, 0.), layer)).r - texture(uMap, vec3(uv - vec2(e, 0.), layer)).r;\n    float hy = texture(uMap, vec3(uv + vec2(0., e), layer)).r - texture(uMap, vec3(uv - vec2(0., e), layer)).r;\n    float relief = uDepth * R * .085, sc = relief / (4. * e * R);\n    nl = normalize(vec3(-sx * hx * sc, -hy * sc, f == 1 ? 1. : -1.));\n  }\n  vec3 n = nl.x * m0 + nl.y * m1 + nl.z * m2;\n  float sh = shadowAt(P + n * .9, i);\n  float ndl = max(dot(n, LD), 0.), lit = ndl * (1. - sh), litF = max(dot(n, LF), 0.);\n  float w = uWear;\n  float worn = w * smoothstep(.36, .8, hgt) * (.4 + .9 * nz);\n  float pat = clamp(cav * 1.7 * w, 0., 1.);\n  vec3 tint = k == 0 ? vec3(.13, .20, .16) : (k == 1 ? vec3(.20, .21, .23) : vec3(.33, .22, .09));\n  base = mix(base, tint, pat * .8);\n  base = mix(base * (.9 - .12 * w), base * 1.14 + .05, worn);\n  vec3 col = base * (.18 + .78 * lit + .62 * litF) * (1. - .4 * cav * w);\n  float pw = mix(20., 120., clamp(worn + edge * .7, 0., 1.));\n  float sp = pow(max(dot(n, normalize(LD + V)), 0.), pw) * (1. - sh) + .45 * pow(max(dot(n, normalize(LF + V)), 0.), pw);\n  col += sp * mix(base, vec3(1.), .5) * (.22 + 1.1 * worn + .5 * edge);\n  vec3 Rr = reflect(-V, n);\n  float env = smoothstep(.2, .95, dot(Rr, normalize(vec3(-.35, -.55, .75))));\n  col += base * env * (.16 + .16 * edge) * (1. - sh * .7);\n  col = mix(col, col * 1.4 + .045, clamp(scr * (.35 + .5 * w), 0., 1.));\n  float zh = P.z;\n  if (zh < 0.) col *= exp(zh * .05);\n  return col;\n}\nvec3 plate(vec2 p) {\n  vec3 g = texture(uGround, vec2(p.x * uP, uSz.y - p.y * uP) / uSz).rgb;\n  vec2 tu = (p - uBoxP - vec2(0., uPop)) / uBoxS;\n  if (tu.x >= 0. && tu.x <= 1. && tu.y >= 0. && tu.y <= 1.) {\n    float a = texture(uTxt, tu).a;\n    vec3 ic = p.x < uBoxP.x + uHold * uBoxS.x ? uHoldCol : uInk;\n    g = mix(g, ic, a);\n  }\n  return g;\n}\nvec3 scene(vec2 p) {\n  vec3 Oo = vec3(p.x, p.y + uK * Z0, Z0), Dd = vec3(0., -uK, -1.);\n  bool hole = sdCap(p) < 0.;\n  float best = 1e9; int bi = -1, bf = 0; vec3 bq = vec3(0.);\n  for (int i = 0; i < 8; i++) {\n    if (uC[i].w <= 0.) continue;\n    vec3 oc = Oo - uC[i].xyz;\n    vec3 ol = vec3(dot(oc, uM0[i]), dot(oc, uM1[i]), dot(oc, uM2[i]));\n    vec3 dl = vec3(dot(Dd, uM0[i]), dot(Dd, uM1[i]), dot(Dd, uM2[i]));\n    vec3 q; int f;\n    float t = hitCoin(ol, dl, uC[i].w, uI[i].x * .5, q, f);\n    if (f == 0) continue;\n    float zh = Z0 - t;\n    if (zh < 0.) {\n      if (!hole) continue;\n      if (p.y - (uSlot.y - uSlot.w) < uK * (-zh)) continue;\n    }\n    if (t < best) { best = t; bi = i; bf = f; bq = q; }\n  }\n  if (bi >= 0) return shadeCoin(bi, bq, bf, Oo + Dd * best);\n  vec3 col = plate(p);\n  if (!hole) {\n    float sh = shadowAt(vec3(p, 0.), -1);\n    col = mix(col, col * vec3(.4, .48, .48), sh);\n  }\n  return col;\n}\nvoid main() {\n  vec2 offs[4] = vec2[4](vec2(.125, .375), vec2(-.375, .125), vec2(-.125, -.375), vec2(.375, -.125));\n  vec3 acc = vec3(0.);\n  for (int s = 0; s < 4; s++) {\n    if (s >= uNS) break;\n    vec2 of = uNS == 1 ? vec2(0.) : (uNS == 2 ? (s == 0 ? vec2(.25, .25) : vec2(-.25, -.25)) : offs[s]);\n    vec2 fc = gl_FragCoord.xy + of;\n    acc += scene(vec2(fc.x, uSz.y - fc.y) / uP);\n  }\n  o = vec4(acc / float(uNS), 1.);\n}", GFRAG = "#version 300 es\nprecision highp float;\nuniform vec2 uSz, uDim;\nuniform float uP, uRim;\nuniform vec3 uGround, uLine, uBrass;\nuniform vec4 uSlot, uRos, uPlate, uScr[3];\nout vec4 o;\nconst vec3 LD = normalize(vec3(-.55, -.45, .7));\nconst float PI = 3.14159265;\nfloat h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nfloat vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + 1.), f.x), f.y); }\nfloat sdCap(vec2 p) { p -= uSlot.xy; vec2 q = vec2(max(abs(p.x) - uSlot.z, 0.), p.y); return length(q) - uSlot.w; }\nfloat sdBox(vec2 p, vec4 b, float r) { vec2 c = (b.xy + b.zw) * .5, h = (b.zw - b.xy) * .5, q = abs(p - c) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }\nfloat cov(float f, float lw) {\n  float pf = fwidth(f) + 1e-5;\n  float d = abs(fract(f + .5) - .5);\n  float hw = .5 * lw * pf;\n  float c = 1. - smoothstep(hw - .5 * pf, hw + .5 * pf, d);\n  return c * (1. - smoothstep(.34, .64, pf));\n}\nvec2 grad(vec2 p, int w) {\n  float e = .8;\n  if (w == 0) return vec2(sdCap(p + vec2(e, 0.)) - sdCap(p - vec2(e, 0.)), sdCap(p + vec2(0., e)) - sdCap(p - vec2(0., e)));\n  return vec2(sdBox(p + vec2(e, 0.), uPlate, 7.) - sdBox(p - vec2(e, 0.), uPlate, 7.), sdBox(p + vec2(0., e), uPlate, 7.) - sdBox(p - vec2(0., e), uPlate, 7.));\n}\nvec3 brassLit(vec3 n, vec3 base, float tone) {\n  vec3 V = normalize(vec3(0., .62, 1.));\n  float dif = max(dot(n, LD), 0.), spc = pow(max(dot(n, normalize(LD + V)), 0.), 30.);\n  return base * tone * (.3 + .82 * dif) + spc * .5 * mix(base, vec3(1.), .6);\n}\nvoid main() {\n  vec2 p = vec2(gl_FragCoord.x, uSz.y - gl_FragCoord.y) / uP;\n  float lw = 1.0 + .3 * uP, sp = 5.6, aa = 1. / uP;\n  // waves: two sine families in opposite phase; at each crossing one goes over the other\n  float amp = 3.7 + 1.1 * sin(p.x / 290. + 1.1 + p.y / 700.);\n  float ph = p.x / 20. + p.y / 400.;\n  float fA = (p.y + amp * sin(ph)) / sp, fB = (p.y + amp * sin(ph + PI)) / sp;\n  float cA = cov(fA, lw), cB = cov(fB, lw);\n  float kk = floor(ph / PI + .5), aOver = 1. - mod(kk, 2.);\n  cB *= 1. - cov(fA, lw * 3.6) * aOver * .95;\n  cA *= 1. - cov(fB, lw * 3.6) * (1. - aOver) * .95;\n  // one rosette, cut by the frame\n  vec2 q = p - uRos.xy;\n  float rr = length(q), th = atan(q.y, q.x);\n  float A2 = 2.6 + rr * .011;\n  float gA = (rr + A2 * sin(38. * th)) / sp, gB = (rr + A2 * sin(38. * th + PI)) / sp;\n  float k2 = floor(38. * th / PI + .5), bOver = 1. - mod(k2, 2.);\n  float rA = cov(gA, lw), rB = cov(gB, lw);\n  rB *= 1. - cov(gA, lw * 3.6) * bOver * .95;\n  rA *= 1. - cov(gB, lw * 3.6) * (1. - bOver) * .95;\n  float wR = 0.;\n  float fD = (dot(p, vec2(.6, .8)) + 7. * sin(p.y / 83.)) / (sp * 2.1);\n  float cD = cov(fD, lw * .85) * .4;\n  vec3 dim = mix(uLine, uGround, .42);\n  vec3 col = uGround;\n  col = mix(col, dim, cD);\n  col = mix(col, dim, max(cB * (1. - wR), rB * wR));\n  col = mix(col, uLine, max(cA * (1. - wR), rA * wR));\n  float engr = max(max(cA, cB), max(rA, rB) * wR);\n  // the brass plate: shadow on the ground, then the face with a bevel, the engraving, screws\n  float dpl = sdBox(p, uPlate, 7.), shp = sdBox(p - vec2(.79, .64) * 6., uPlate, 7.);\n  col = mix(col, col * .42, (1. - smoothstep(-aa, aa, shp)) * smoothstep(-aa, aa, dpl));\n  vec2 g2 = grad(p, 1); g2 /= length(g2) + 1e-5;\n  float xb = clamp(-dpl / 9., 0., 1.), e2 = .05;\n  float dh2 = (smoothstep(0., 1., xb + e2) - smoothstep(0., 1., xb - e2)) / (2. * e2 * 9.);\n  vec3 n = normalize(vec3(dh2 * 3.2 * g2, 1.));\n  float tone = .94 + .1 * vn(vec2(p.x * .014, p.y * 1.25)) + .08 * vn(p * .011) - .05;\n  vec3 pc = brassLit(n, uBrass, tone);\n  pc *= 1. - .05 * engr;\n  // the slot: a chamfer into the dark\n  float d = sdCap(p), rw = uRim;\n  vec2 gd = grad(p, 0); gd /= length(gd) + 1e-5;\n  float x = clamp(d / rw, 0., 1.), e3 = .03, dh = (smoothstep(0., .8, x + e3) - smoothstep(0., .8, x - e3)) / (2. * e3 * rw);\n  vec3 ns = normalize(vec3(-dh * 3.4 * gd, 1.));\n  vec3 sc = brassLit(d < rw ? ns : n, uBrass, tone) * (1. - .05 * engr * step(rw, d));\n  pc = d < rw ? sc : pc;\n  // screws\n  for (int i = 0; i < 3; i++) {\n    vec2 c = p - uScr[i].xy; float r = uScr[i].z, a = uScr[i].w;\n    float sh = length(c - vec2(.79, .64) * r * .22) / r;\n    pc = mix(pc, pc * .45, (1. - smoothstep(.96, 1.04, sh)) * smoothstep(.96, 1.04, length(c) / r) * 0.9);\n    float u = length(c) / r;\n    if (u < 1.) {\n      vec3 ns2 = normalize(vec3(c / r * .8, .9));\n      vec3 sb = mix(uBrass, vec3(.5, .47, .4), .45);\n      vec3 sc2 = brassLit(ns2, sb, 1.);\n      float gl = abs(dot(c, vec2(-sin(a), cos(a)))), al = abs(dot(c, vec2(cos(a), sin(a))));\n      float slit = (1. - smoothstep(r * .1, r * .14, gl)) * (1. - smoothstep(r * .8, r * .88, al));\n      sc2 *= 1. - .78 * slit;\n      pc = mix(pc, sc2, 1. - smoothstep(.96, 1., u));\n    }\n  }\n  col = mix(col, pc, 1. - smoothstep(-aa, aa, dpl));\n  vec3 hole = vec3(.02, .045, .04) * (1. + .5 * smoothstep(-uSlot.w, uSlot.w, -(p.y - uSlot.y)));\n  col = mix(col, hole, 1. - smoothstep(-aa, aa, d));\n  o = vec4(col, 1.);\n}";
  const $ = (k) => root.querySelector('.mt-drop-a-coin__' + k), form = $('form'), cvOld = $('gl'), sumB = $('sum'), plateB = $('plate'), say = $('say'), coinB = [...root.querySelectorAll('.mt-drop-a-coin__coin')], calm = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController();
  const KT = .62, NT = 640, Z0 = 1500, DEF = [5, 10, 20], FAM = '"Bodoni Moda", serif', PI = Math.PI;
  const clamp = (v, a, z) => Math.max(a, Math.min(z, v)), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, easeIO = (a) => .5 - .5 * Math.cos(PI * clamp(a, 0, 1)), easeRoll = (a) => { a = clamp(a, 0, 1); return a * a * (3 - 2 * a) * .6 + a * .4; };
  const METAL = [[.690, .384, .227], [.725, .741, .722], [.812, .635, .290]];
  let W = 0, H = 0, P = 1, g = null, gl = null, cv = null, gone = false, near = true, beat = 0, last = 0, pump = 0, jobs = [], coin = [null, null, null], ready = [false, false, false], built = ['', '', ''], stack = [], fly = [], hold = 0, holding = null, pop = 0, dirtyT = true, drag = null, giveTimer = 0, vals = [5, 10, 20], act = 3, labels = ['5', '10', '20'], col = null, T = null, plain = false, fontsOk = false, lastSum = '';
  const tc = document.createElement('canvas'), mc = document.createElement('canvas').getContext('2d');
  let progs = {}, tex = {}, fbo = null, gSize = [0, 0], ns = 4;
  const loc = (pr, n) => (pr.at[n] === undefined ? (pr.at[n] = gl.getUniformLocation(pr.p, n)) : pr.at[n]);
  const U1 = (pr, n, v) => { const l = loc(pr, n); if (l) gl.uniform1f(l, v); }, U2 = (pr, n, a, b) => { const l = loc(pr, n); if (l) gl.uniform2f(l, a, b); }, U3 = (pr, n, a) => { const l = loc(pr, n); if (l) gl.uniform3f(l, a[0], a[1], a[2]); }, U4 = (pr, n, a) => { const l = loc(pr, n); if (l) gl.uniform4f(l, a[0], a[1], a[2], a[3]); }, UV = (pr, n, k, arr) => { const l = loc(pr, n); if (l) gl['uniform' + k + 'fv'](l, arr); };
  const on = (el, k, f, opt) => el.addEventListener(k, f, { signal: stop.signal, ...opt });
  const fmt = (v) => v.toLocaleString('en-GB', { maximumFractionDigits: 2 }), total = () => stack.reduce((a, k) => a + vals[k], 0), cur = () => String(o.currency).trim().slice(0, 8);
  const tell = (s) => { say.textContent = ''; say.textContent = s; };
  function parse() {
    const parts = String(o.amounts).split(',');
    const good = parts.map((x) => parseFloat(x.trim())).filter((v) => v > 0 && isFinite(v)).slice(0, 3).map((v) => Math.min(v, 99999));
    act = good.length || 3; vals = [0, 1, 2].map((i) => (good.length ? good[i] ?? 0 : DEF[i]));
    labels = vals.map((v) => String(Math.round(v * 100) / 100));
    stack = stack.filter((k) => k < act); fly = fly.filter((f) => f.k < act);
  }

  /* ---------- colours ---------- */
  function colours() {
    const e = document.createElement('i'); e.style.cssText = 'position:absolute;visibility:hidden'; root.append(e);
    const cx = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); cx.canvas.width = cx.canvas.height = 1;
    const rgb = (css) => { e.style.color = css; cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = getComputedStyle(e).color; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; };
    col = { ground: rgb('var(--g)'), line: rgb('var(--l)'), brass: rgb('var(--b)'), ink: rgb('var(--ink)') };
    e.remove();
    const lum = .2126 * col.ground[0] + .7152 * col.ground[1] + .0722 * col.ground[2];
    col.hold = lum < .35 ? [.94, .78, .36] : [.62, .36, .08];
  }

  /* ---------- where everything is ---------- */
  function build(f) {
    const tall = W < H * .9, s = tall ? W : H, sc = (tall ? 1 : Math.min(1, W / (H * 1.7))) * f;
    const fr = tall ? [.195, .26, .335] : [.17, .225, .285], R = fr.map((v) => v * s * sc), t = R.map((r) => r * .105 + 2);
    const hw = t[2] * .8 + 2, rw = Math.max(11, hw * .6), L = 2 * R[2] * 1.08, collar = hw + rw;
    let Ys, slot, plate, home, scr, ok;
    if (tall) {
      Ys = Math.max(H * .32, R[2] * KT * 2 + 20); const x0 = (W - L) / 2; slot = { x0, x1: x0 + L, cx: x0 + L / 2, halfW: hw, halfL: L / 2 - hw, rim: rw };
      const y20 = H - R[2] * .8, y10 = y20 - R[2] - R[1] * .55, y5 = y10 - R[1] * .2 - R[0] * .5; home = [{ x: W * .8, y: y5 }, { x: W * .27, y: y10 }, { x: W * .66, y: y20 }];
      const top = Math.min(...home.map((h, i) => h.y - R[i])); plate = { x0: -60, y0: Ys - collar - .06 * H, x1: W + 60, y1: Math.min(Ys + collar + .04 * H, top - 16) };
      scr = [[34, plate.y0 + 30, 12, .5], [34, plate.y1 - 28, 12.5, 2.05], [W - 36, plate.y1 - 26, 11.5, 1.2]]; ok = top >= Ys + collar + H * .02;
    } else {
      Ys = H * .385; const x0 = Math.max(W * .36, Math.min(W * .5, W - L - 100)); slot = { x0, x1: x0 + L, cx: x0 + L / 2, halfW: hw, halfL: L / 2 - hw, rim: rw };
      plate = { x0: x0 - rw - 40, y0: Ys - collar - .09 * H, x1: W + 60, y1: Ys + collar + .07 * H };
      home = [{ x: W * .08, y: H * .86 }, { x: W * .44, y: H * .74 }, { x: W * .865, y: H * .79 }];
      const sx = plate.x0 + 32; scr = [[sx, plate.y0 + 30, 12, .5], [sx, plate.y1 - 28, 12.5, 2.05], [W - 70, plate.y0 + 31, 11.5, 1.2]];
      ok = Math.min(...home.map((h, k) => h.y - R[k])) >= plate.y1 - H * .03;
    }
    return { tall, R, t, hw, rw, L, Ys, slot, home, plate, scr, ok };
  }
  /** The words stay in the button for screen readers and for the plain fallback; with the picture on they are not drawn twice. */
  function words(el, t) { const v = (el._v ||= el.appendChild(document.createElement('span'))); v.className = 'mt-drop-a-coin__vh'; v.textContent = t; }
  function geo() { let f = 1, r = build(f); for (let i = 0; i < 40 && !r.ok; i++) { f *= .96; r = build(f); } return r; }
  /** The sum: big figures beside (or above) the slot, currency small beside them. */
  function layoutText() {
    const s = fmt(total()), c = cur(), label = String(o.give), tall = g.tall;
    mc.font = '900 100px ' + FAM; const mN = mc.measureText(s).width; mc.font = '700 100px ' + FAM; const mC = c ? mc.measureText(c).width : 0; mc.font = '600 100px ' + FAM; const mL = mc.measureText(label).width;
    const cf = .22, lf = .1, gk = .08, side = Math.max(mC / 100 * cf, mL / 100 * lf), sum = mN / 100 + gk + side;
    const bx = tall ? W * .05 : W * .03, avail = (tall ? W * .9 : g.plate.x0 - 26 - bx), base = tall ? g.plate.y0 - H * .022 : g.Ys + g.hw + g.rw * .4, top = H * .04;
    const fN = Math.max(12, Math.min(avail / sum, (base - top) / .74));
    const padT = fN * .06, capH = fN * .72, h = padT + capH + fN * .12;
    T = { s, c, label, fN, fC: fN * cf, fL: fN * lf, gap: fN * gk, x: bx, y: base - padT - capH, w: sum * fN + 8, h, base: padT + capH, side: side * fN };
    sumB.style.cssText = 'left:' + bx.toFixed(1) + 'px;top:' + (T.y - fN * .02).toFixed(1) + 'px;width:' + T.w.toFixed(1) + 'px;height:' + (T.h).toFixed(1) + 'px;font-size:' + fN.toFixed(1) + 'px';
    words(sumB, s + ' ' + c); sumB.value = String(total());
    sumB.setAttribute('aria-label', o.give + ' ' + s + ' ' + c + (total() > 0 ? '' : '. Choose a coin first.')); plateB.disabled = !stack.length; plateB.style.cssText = 'left:' + Math.max(0, g.plate.x0) + 'px;top:' + g.plate.y0 + 'px;width:' + (Math.min(W, g.plate.x1) - Math.max(0, g.plate.x0)) + 'px;height:' + (g.plate.y1 - g.plate.y0) + 'px';
    if (plain) { sumB.style.fontSize = Math.min(fN, H * .2) + 'px'; }
  }
  function layout() {
    g = geo();
    coinB.forEach((b, k) => { const h = g.home[k], R = g.R[k]; b.style.cssText = (k < act ? '' : 'display:none;') + 'left:' + (h.x - R).toFixed(1) + 'px;top:' + (h.y - R).toFixed(1) + 'px;width:' + (2 * R).toFixed(1) + 'px;height:' + (2 * R).toFixed(1) + 'px;font-size:' + (R * .8).toFixed(1) + 'px'; words(b, labels[k]); b.setAttribute('aria-label', 'Drop ' + labels[k] + ' ' + cur()); });
    layoutText();
  }

  /* ---------- the coin maps, made in slices ---------- */
  function* buildCoin(k, label, seed) {
    const st = { out: null, h: null, hb: null, ox: 0, oy: 0, label: '' };
    const N = NT, S = N / 2; let t0 = performance.now(); const cut = () => performance.now() - t0 > 5;
    let sd = seed; const rnd = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const cvs = document.createElement('canvas'); cvs.width = cvs.height = N; const c = cvs.getContext('2d', { willReadFrequently: true });
    c.fillStyle = '#000'; c.fillRect(0, 0, N, N);
    const ox = (rnd() - .5) * .04, oy = (rnd() - .5) * .035; st.ox = ox; st.oy = oy;
    c.setTransform(S, 0, 0, S, S + ox * S, S + oy * S); drawArt(c, k);
    yield;
    const px = c.getImageData(0, 0, N, N).data, d = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) d[i] = px[i * 4] > 127 ? 1e6 : 0;
    for (let y = 0; y < N; y++) { if ((y & 31) === 0 && cut()) { yield; t0 = performance.now(); } for (let x = 0; x < N; x++) { const i = y * N + x; let v = d[i]; if (v === 0) continue; if (x > 0) v = Math.min(v, d[i - 1] + 3); if (y > 0) { v = Math.min(v, d[i - N] + 3); if (x > 0) v = Math.min(v, d[i - N - 1] + 4); if (x < N - 1) v = Math.min(v, d[i - N + 1] + 4); } d[i] = v; } }
    for (let y = N - 1; y >= 0; y--) { if ((y & 31) === 0 && cut()) { yield; t0 = performance.now(); } for (let x = N - 1; x >= 0; x--) { const i = y * N + x; let v = d[i]; if (v === 0) continue; if (x < N - 1) v = Math.min(v, d[i + 1] + 3); if (y < N - 1) { v = Math.min(v, d[i + N] + 3); if (x < N - 1) v = Math.min(v, d[i + N + 1] + 4); if (x > 0) v = Math.min(v, d[i + N - 1] + 4); } d[i] = v; } }
    const h = new Float32Array(N * N), nb = 46, bw = .05 * S;
    for (let y = 0; y < N; y++) {
      if ((y & 15) === 0 && cut()) { yield; t0 = performance.now(); }
      for (let x = 0; x < N; x++) {
        const X = (x + .5 - S) / S, Y = (y + .5 - S) / S, r = Math.hypot(X, Y), i = y * N + x;
        if (r > 1.003) continue;
        let v = .03 * r * r + (r < .9 ? .007 * Math.sin(r * 310) : 0);
        if (r > .78) {
          const th = Math.atan2(Y, X);
          if (r > .895) { const a = sm(.895, .925, r) * (1 - .5 * sm(.975, 1, r)), tooth = .5 + .5 * Math.cos(th * 160); v = Math.max(v, .72 * a * (.92 + .08 * tooth)); }
          else if (r < .89) { const idx = th / (PI * 2) * nb, fr = idx - Math.round(idx), dv = fr * PI * 2 * .84 / nb, du = r - .84, dist = Math.hypot(du, dv), br = .031; if (dist < br) v = Math.max(v, .46 * Math.sqrt(1 - (dist / br) * (dist / br))); }
        }
        const dd = d[i] / 3;
        if (dd > 0) { const q = Math.min(1, dd / bw); v = Math.max(v, .62 * Math.sqrt(1 - (1 - q) * (1 - q))); }
        h[i] = v;
      }
    }
    // blur for the hollows: where the surface lies lower than what is around it the dirt collects
    const b1 = new Float32Array(N * N), b2 = new Float32Array(N * N), rad = 14;
    for (let y = 0; y < N; y++) { if ((y & 31) === 0 && cut()) { yield; t0 = performance.now(); } let s = 0; for (let x = -rad; x <= rad; x++) s += h[y * N + clamp(x, 0, N - 1)]; for (let x = 0; x < N; x++) { b1[y * N + x] = s / (2 * rad + 1); s += h[y * N + clamp(x + rad + 1, 0, N - 1)] - h[y * N + clamp(x - rad, 0, N - 1)]; } }
    for (let x = 0; x < N; x++) { if ((x & 31) === 0 && cut()) { yield; t0 = performance.now(); } let s = 0; for (let y = -rad; y <= rad; y++) s += b1[clamp(y, 0, N - 1) * N + x]; for (let y = 0; y < N; y++) { b2[y * N + x] = s / (2 * rad + 1); s += b1[clamp(y + rad + 1, 0, N - 1) * N + x] - b1[clamp(y - rad, 0, N - 1) * N + x]; } }
    // scratches
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, N, N); c.lineCap = 'round';
    for (let i = 0; i < 46; i++) { const a = rnd() * PI * 2, rr = Math.sqrt(rnd()) * .86 * S, cx = S + Math.cos(a) * rr, cy = S + Math.sin(a) * rr, an = rnd() < .5 ? .9 + rnd() * .5 : rnd() * PI, len = (.05 + rnd() * rnd() * .55) * S; c.strokeStyle = 'rgba(255,255,255,' + (.25 + rnd() * .7).toFixed(2) + ')'; c.lineWidth = .6 + rnd() * 1.1; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(an) * len, cy + Math.sin(an) * len); c.stroke(); }
    yield;
    const sc = c.getImageData(0, 0, N, N).data, out = new Float32Array(N * N * 4), G = 24, gv = new Float32Array((G + 1) * (G + 1)); for (let i = 0; i < gv.length; i++) gv[i] = rnd();
    for (let y = 0; y < N; y++) {
      if ((y & 31) === 0 && cut()) { yield; t0 = performance.now(); }
      for (let x = 0; x < N; x++) {
        const i = y * N + x, fx = x / N * G, fy = y / N * G, ix = fx | 0, iy = fy | 0, ux = sm(0, 1, fx - ix), uy = sm(0, 1, fy - iy), a = gv[iy * (G + 1) + ix], b = gv[iy * (G + 1) + ix + 1], cc = gv[(iy + 1) * (G + 1) + ix], dd2 = gv[(iy + 1) * (G + 1) + ix + 1];
        out[i * 4] = h[i]; out[i * 4 + 1] = clamp((b2[i] - h[i]) * 5.5, 0, 1); out[i * 4 + 2] = sc[i * 4 + 3] / 255; out[i * 4 + 3] = mix(mix(a, b, ux), mix(cc, dd2, ux), uy);
      }
    }
    st.out = out; st.h = h; st.hb = Float32Array.from(h); stamp(st, label);
    return st;
  }
  /** The pictures and the number, as white shapes on black, in units where the coin has radius 1. */
  function drawArt(c, k) {
    const Wt = '#fff', Bk = '#000';
    c.fillStyle = Wt; c.strokeStyle = Wt; c.lineCap = 'round'; c.lineJoin = 'round';
    const groove = (w) => { c.strokeStyle = Bk; c.lineWidth = w; c.stroke(); };
    c.save(); c.translate(0, -.2);
    if (k === 0) { // a wren on a twig, facing left, tail cocked
      c.save(); c.scale(1.02, 1.02);
      c.lineWidth = .036; c.beginPath(); c.moveTo(-.6, .33); c.quadraticCurveTo(-.05, .27, .56, .29); c.stroke();
      c.lineWidth = .02; c.beginPath(); c.moveTo(.3, .285); c.quadraticCurveTo(.4, .2, .5, .14); c.stroke();
      c.beginPath(); c.ellipse(.52, .1, .07, .03, -.9, 0, 7); c.fill();
      c.beginPath(); c.moveTo(.08, -.04); c.bezierCurveTo(.2, -.16, .3, -.32, .33, -.52); c.bezierCurveTo(.41, -.44, .44, -.28, .42, -.12); c.bezierCurveTo(.4, .02, .32, .12, .2, .16); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(-.33, -.02); c.bezierCurveTo(-.3, -.22, -.06, -.24, .1, -.12); c.bezierCurveTo(.28, .02, .26, .2, .08, .26); c.bezierCurveTo(-.1, .32, -.3, .24, -.34, .1); c.bezierCurveTo(-.36, .04, -.35, .0, -.33, -.02); c.fill();
      c.beginPath(); c.arc(-.3, -.13, .118, 0, 7); c.fill();
      c.beginPath(); c.moveTo(-.4, -.17); c.lineTo(-.6, -.1); c.lineTo(-.4, -.075); c.closePath(); c.fill();
      c.lineWidth = .02; c.beginPath(); c.moveTo(-.1, .24); c.lineTo(-.12, .3); c.moveTo(.0, .25); c.lineTo(-.01, .3); c.stroke();
      c.lineWidth = .012; c.beginPath(); c.moveTo(-.13, .3); c.lineTo(-.2, .31); c.moveTo(-.02, .3); c.lineTo(-.09, .31); c.stroke();
      c.beginPath(); c.arc(-.335, -.165, .017, 0, 7); c.fillStyle = Bk; c.fill(); c.fillStyle = Wt;
      c.beginPath(); c.moveTo(-.2, -.02); c.quadraticCurveTo(-.02, -.06, .13, .06); groove(.011);
      c.beginPath(); c.moveTo(-.19, .05); c.quadraticCurveTo(-.02, .03, .12, .14); groove(.011);
      c.beginPath(); c.moveTo(-.16, .13); c.quadraticCurveTo(-.03, .12, .06, .2); groove(.011);
      c.beginPath(); c.moveTo(.16, -.1); c.quadraticCurveTo(.26, -.2, .31, -.38); groove(.009);
      c.beginPath(); c.moveTo(.24, -.04); c.quadraticCurveTo(.34, -.16, .38, -.34); groove(.009);
      c.restore();
    } else if (k === 1) { // an ear of wheat, leaning, with awns and a leaf
      c.save(); c.translate(.02, .06); c.rotate(.2);
      c.lineWidth = .026; c.beginPath(); c.moveTo(-.02, .44); c.quadraticCurveTo(.03, .26, 0, -.02); c.stroke();
      c.lineWidth = .045; c.beginPath(); c.moveTo(-.015, .34); c.bezierCurveTo(-.16, .24, -.3, .2, -.46, .22); c.bezierCurveTo(-.34, .08, -.16, .14, -.012, .27); c.fill();
      for (let i = 0; i < 7; i++) {
        const y = -.02 - i * .052, z = 1 - i * .035;
        for (const s of [-1, 1]) {
          c.save(); c.translate(s * .042 * z, y + s * .014); c.rotate(s * .3); c.beginPath(); c.ellipse(0, 0, .036 * z, .07 * z, 0, 0, 7); c.fillStyle = Wt; c.fill(); c.strokeStyle = Bk; c.lineWidth = .007; c.stroke(); c.restore();
          c.strokeStyle = Wt; c.lineWidth = .011; c.beginPath(); const ax = s * (.066 + i * .004) * z, ay = y - .06 * z; c.moveTo(ax, ay); c.lineTo(ax + s * (.06 + i * .008), ay - .16 - i * .01); c.stroke();
        }
      }
      c.beginPath(); c.ellipse(0, -.4, .032, .07, 0, 0, 7); c.fillStyle = Wt; c.fill(); c.strokeStyle = Bk; c.lineWidth = .007; c.stroke();
      c.strokeStyle = Wt; c.lineWidth = .011; c.beginPath(); c.moveTo(0, -.46); c.lineTo(.005, -.66); c.stroke();
      c.restore();
    } else { // a snail, shell with a spiral cut into it, eyes on stalks
      c.save(); c.translate(.0, -.02);
      c.beginPath(); c.moveTo(-.6, .26); c.bezierCurveTo(-.42, .1, -.2, .06, 0, .06); c.lineTo(.28, .04); c.bezierCurveTo(.36, -.06, .4, -.16, .42, -.24); c.bezierCurveTo(.44, -.3, .52, -.3, .54, -.22); c.bezierCurveTo(.56, -.14, .56, 0, .58, .1); c.bezierCurveTo(.6, .2, .5, .27, .36, .27); c.bezierCurveTo(.1, .28, -.3, .28, -.6, .26); c.closePath(); c.fill();
      c.lineWidth = .02; c.beginPath(); c.moveTo(.45, -.26); c.quadraticCurveTo(.43, -.4, .38, -.54); c.moveTo(.52, -.26); c.quadraticCurveTo(.56, -.38, .6, -.5); c.stroke();
      c.beginPath(); c.arc(.38, -.55, .03, 0, 7); c.arc(.6, -.51, .03, 0, 7); c.fill();
      c.beginPath(); c.arc(-.08, -.12, .37, 0, 7); c.fill();
      c.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * 3.1 * PI * 2, r = .02 + a * .0175; c.lineTo(-.08 + Math.cos(a + .6) * r, -.12 + Math.sin(a + .6) * r); } groove(.02);
      c.beginPath(); c.moveTo(-.5, .2); c.quadraticCurveTo(-.05, .22, .42, .2); groove(.009);
      c.beginPath(); c.moveTo(.5, .02); c.quadraticCurveTo(.52, .06, .56, .07); groove(.009);
      c.restore();
    }
    c.restore();
  }
  /** The number, large, under the picture: white on black in the strip of the coin that holds it. */
  function drawNum(c, label) {
    c.save(); c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'alphabetic'; c.font = '900 100px ' + FAM;
    const w100 = c.measureText(label).width / 100; let fs = .5; if (w100 * fs > .98) fs = .98 / w100;
    c.translate(0, .63); c.scale(fs / 100, fs / 100); c.font = '900 100px ' + FAM; c.lineWidth = 1.7 / fs; c.strokeText(label, 0, 0); c.fillText(label, 0, 0);
    c.restore();
  }
  /** Puts a number into a finished coin map. Only the strip under the picture changes, so this takes a few milliseconds and can run when a setting changes. */
  function stamp(st, label) {
    const N = NT, S = N / 2, y0 = Math.floor(S * 1.0), y1 = Math.ceil(S * 1.8), HH = y1 - y0, rad = 14, h = st.h, hb = st.hb, out = st.out;
    const cs = (stamp.cv ||= document.createElement('canvas')); cs.width = N; cs.height = HH; const c = (stamp.c ||= cs.getContext('2d', { willReadFrequently: true }));
    c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#000'; c.fillRect(0, 0, N, HH); c.setTransform(S, 0, 0, S, S + st.ox * S, S + st.oy * S - y0); drawNum(c, label);
    const px = c.getImageData(0, 0, N, HH).data, d = new Float32Array(N * HH);
    for (let i = 0; i < N * HH; i++) d[i] = px[i * 4] > 127 ? 1e6 : 0;
    for (let y = 0; y < HH; y++) for (let x = 0; x < N; x++) { const i = y * N + x; let v = d[i]; if (v === 0) continue; if (x > 0) v = Math.min(v, d[i - 1] + 3); if (y > 0) { v = Math.min(v, d[i - N] + 3); if (x > 0) v = Math.min(v, d[i - N - 1] + 4); if (x < N - 1) v = Math.min(v, d[i - N + 1] + 4); } d[i] = v; }
    for (let y = HH - 1; y >= 0; y--) for (let x = N - 1; x >= 0; x--) { const i = y * N + x; let v = d[i]; if (v === 0) continue; if (x < N - 1) v = Math.min(v, d[i + 1] + 3); if (y < HH - 1) { v = Math.min(v, d[i + N] + 3); if (x < N - 1) v = Math.min(v, d[i + N + 1] + 4); if (x > 0) v = Math.min(v, d[i + N - 1] + 4); } d[i] = v; }
    const bw = .05 * S;
    for (let y = y0; y < y1; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, X = (x + .5 - S) / S, Y = (y + .5 - S) / S; let v = hb[i];
      if (Math.hypot(X, Y) <= 1.003) { const dd = d[(y - y0) * N + x] / 3; if (dd > 0) { const q = Math.min(1, dd / bw); v = Math.max(v, .62 * Math.sqrt(1 - (1 - q) * (1 - q))); } }
      h[i] = v;
    }
    const ya = Math.max(0, y0 - rad), yb = Math.min(N, y1 + rad), b1 = new Float32Array((yb - ya) * N);
    for (let y = ya; y < yb; y++) { let a = 0; for (let x = -rad; x <= rad; x++) a += h[y * N + clamp(x, 0, N - 1)]; for (let x = 0; x < N; x++) { b1[(y - ya) * N + x] = a / (2 * rad + 1); a += h[y * N + clamp(x + rad + 1, 0, N - 1)] - h[y * N + clamp(x - rad, 0, N - 1)]; } }
    for (let x = 0; x < N; x++) { let a = 0; for (let y = -rad; y <= rad; y++) a += b1[(clamp(y0 + y, 0, N - 1) - ya) * N + x]; for (let y = y0; y < y1; y++) { const i = y * N + x; out[i * 4] = h[i]; out[i * 4 + 1] = clamp((a / (2 * rad + 1) - h[i]) * 5.5, 0, 1); a += b1[(clamp(y + rad + 1, 0, N - 1) - ya) * N + x] - b1[(clamp(y - rad, 0, N - 1) - ya) * N + x]; } }
    st.label = label;
  }
  function upload(k, st) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex.map); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, k, NT, NT, 1, gl.RGBA, gl.FLOAT, st.out); }
  function queue(k) {
    if (coin[k] && ready[k] && !jobs.some((j) => j.k === k)) { stamp(coin[k], labels[k]); built[k] = labels[k]; upload(k, coin[k]); draw(); return; }
    if (jobs.some((j) => j.k === k)) { built[k] = labels[k]; return; } // being made: the number is put in when it is done
    built[k] = labels[k]; ready[k] = false; jobs.push({ k, gen: buildCoin(k, labels[k], 17 + k * 101) }); if (!pump && near) pump = requestAnimationFrame(step); }
  function step() {
    pump = 0; if (gone || !gl) return; const j = jobs[0]; if (!j) return;
    const r = j.gen.next();
    if (r.done) { jobs.shift(); coin[j.k] = r.value; if (r.value.label !== labels[j.k]) stamp(r.value, labels[j.k]); built[j.k] = labels[j.k]; upload(j.k, r.value); ready[j.k] = true; draw(); }
    if (jobs.length) pump = requestAnimationFrame(step);
  }

  /* ---------- poses ---------- */
  const lying = (k, x, y, lift) => ({ k, R: g.R[k], t: g.t[k], c: [x, y, g.t[k] / 2 + lift], m: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
  function matrix(phi, al, psi) {
    const cp = Math.cos(psi), sp = Math.sin(psi), ca = Math.cos(al), sa = Math.sin(al), cf = Math.cos(phi), sf = Math.sin(phi), m = [];
    for (const v of [[cp, sp, 0], [-sp, cp, 0], [0, 0, 1]]) { const y = v[1] * ca - v[2] * sa, z = v[1] * sa + v[2] * ca; m.push(v[0] * cf - y * sf, v[0] * sf + y * cf, z); }
    return m;
  }
  /** The way of one coin: stand up on its edge, roll along a curve into the lane, roll to the lip of the slot, tip over it, fall in. */
  function routeFor(k, S) {
    const R = g.R[k], dir = S.x <= g.slot.cx ? 1 : -1, lip = dir > 0 ? g.slot.x0 : g.slot.x1, lane = Math.max(26, R * .2), P1 = { x: lip - dir * lane, y: g.Ys };
    const dx = P1.x - S.x, dy = P1.y - S.y, len = Math.hypot(dx, dy) || 1; let hx = dx / len + dir * .9, hy = dy / len; const hl = Math.hypot(hx, hy); hx /= hl; hy /= hl;
    const phi0 = Math.atan2(hy, hx), P0 = { x: S.x + dir * R * -Math.sin(phi0), y: S.y + dir * R * Math.cos(phi0) }, D = Math.hypot(P1.x - P0.x, P1.y - P0.y) || 1;
    const B = [P0, { x: P0.x + hx * D * .4, y: P0.y + hy * D * .4 }, { x: P1.x - dir * D * .42, y: P1.y }, P1], tab = [{ s: 0, t: 0 }];
    const bz = (t) => { const u = 1 - t; return { x: u * u * u * B[0].x + 3 * u * u * t * B[1].x + 3 * u * t * t * B[2].x + t * t * t * B[3].x, y: u * u * u * B[0].y + 3 * u * u * t * B[1].y + 3 * u * t * t * B[2].y + t * t * t * B[3].y }; };
    let pp = bz(0), acc = 0; for (let i = 1; i <= 60; i++) { const q = bz(i / 60); acc += Math.hypot(q.x - pp.x, q.y - pp.y); tab.push({ s: acc, t: i / 60 }); pp = q; }
    const Lb = acc, Lr = Lb + lane;
    const at = (s) => { if (s >= Lb) return { x: P1.x + dir * (s - Lb), y: P1.y, tx: dir, ty: 0 }; let i = 1; while (i < tab.length - 1 && tab[i].s < s) i++; const a = tab[i - 1], b = tab[i], t = a.t + (b.t - a.t) * ((s - a.s) / ((b.s - a.s) || 1)), q = bz(t), q2 = bz(Math.min(1, t + .004)), q1 = bz(Math.max(0, t - .004)), tl = Math.hypot(q2.x - q1.x, q2.y - q1.y) || 1; return { x: q.x, y: q.y, tx: (q2.x - q1.x) / tl, ty: (q2.y - q1.y) / tl }; };
    const T1 = .42, T2 = clamp(Lr / 780, .5, 1.5), T3 = .3, T4 = .28;
    return { dir, lip, P0, phi0, at, Lr, T1, T2, T3, T4, T: T1 + T2 + T3 + T4, land: T1 + T2 + T3 + T4 * .5 };
  }
  function routePose(r, tm, k) {
    const R = g.R[k], h = g.t[k] / 2, sg = r.dir; let phi, al, psi, cx, cy, cz;
    if (tm < r.T1) { const a = easeIO(tm / r.T1), th = a * PI / 2, yl = [-Math.sin(r.phi0), Math.cos(r.phi0)]; phi = r.phi0; psi = -r.phi0; al = -sg * th; cx = r.P0.x - sg * R * Math.cos(th) * yl[0]; cy = r.P0.y - sg * R * Math.cos(th) * yl[1]; cz = R * Math.sin(th) + h * Math.cos(th) + 2 * h * (1 - sm(0, .5, a)); }
    else if (tm < r.T1 + r.T2) { const a = (tm - r.T1) / r.T2, s = r.Lr * easeRoll(a), p = r.at(s); phi = Math.atan2(p.ty, p.tx); al = -sg * PI / 2; psi = -r.phi0 + sg * s / R; cx = p.x; cy = p.y; cz = R; }
    else { const u = tm - r.T1 - r.T2; phi = sg > 0 ? 0 : PI; al = -sg * PI / 2; cy = g.Ys; if (u < r.T3) { const b = Math.pow(u / r.T3, 1.7) * PI / 2; cx = r.lip + sg * R * Math.sin(b); cz = R * Math.cos(b); psi = -r.phi0 + sg * (r.Lr / R + b); } else { const v = clamp((u - r.T3) / r.T4, 0, 1); cx = r.lip + sg * R; cz = -(R + h + 8) * v * v; psi = -r.phi0 + sg * (r.Lr / R + PI / 2 + v * .5); } }
    return { k, R, t: g.t[k], c: [cx, cy, cz], m: matrix(phi, al, psi) };
  }
  const poseOf = (f) => (f.mode === 'drag' || f.mode === 'slide' ? lying(f.k, f.x, f.y, 2 * g.t[f.k] / 2 + (f.lift || 0)) : routePose(f.route, clamp(f.tm, 0, f.route.T), f.k));

  /* ---------- the graphics card ---------- */
  function mk(vs, fs) {
    const sh = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return gl.getShaderParameter(h, gl.COMPILE_STATUS) ? h : null; }, p = gl.createProgram(), a = sh(gl.VERTEX_SHADER, vs), b = sh(gl.FRAGMENT_SHADER, fs);
    if (!a || !b) return null; gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); return gl.getProgramParameter(p, gl.LINK_STATUS) ? { p, at: {} } : null;
  }
  function initGL() {
    cv = cvOld.cloneNode(); cvOld.replaceWith(cv);
    gl = cv.getContext('webgl2', { antialias: false, alpha: false });
    if (!gl) return false;
    progs.g = mk(VERT, GFRAG); progs.m = mk(VERT, FRAG); if (!progs.g || !progs.m) return false;
    const mkTex = (target) => { const t = gl.createTexture(); gl.bindTexture(target, t); gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    tex.map = mkTex(gl.TEXTURE_2D_ARRAY); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA16F, NT, NT, 3);
    tex.ground = mkTex(gl.TEXTURE_2D); tex.txt = mkTex(gl.TEXTURE_2D); fbo = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, tex.txt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    return true;
  }
  function bake() {
    if (!gl || !g) return; const cw = cv.width, ch = cv.height;
    gl.bindTexture(gl.TEXTURE_2D, tex.ground); if (gSize[0] !== cw || gSize[1] !== ch) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gSize = [cw, ch]; }
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex.ground, 0); gl.viewport(0, 0, cw, ch);
    const pr = progs.g; gl.useProgram(pr.p); U2(pr, 'uSz', cw, ch); U2(pr, 'uDim', W, H); U1(pr, 'uP', P); U1(pr, 'uRim', g.rw); U3(pr, 'uGround', col.ground); U3(pr, 'uLine', col.line); U3(pr, 'uBrass', col.brass); U4(pr, 'uSlot', [g.slot.cx, g.Ys, g.slot.halfL, g.slot.halfW]); U4(pr, 'uRos', g.tall ? [W * .55, H * .02, Math.min(W * .75, H * .3), 0] : [W * .8, H * .0, H * .5, 0]); U4(pr, 'uPlate', [g.plate.x0, g.plate.y0, g.plate.x1, g.plate.y1]); UV(pr, 'uScr', 4, new Float32Array(g.scr.flat()));
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function paintText() {
    dirtyT = false; if (!gl || !g || !fontsOk) return; const tw = Math.max(1, Math.ceil(T.w * P)), th = Math.max(1, Math.ceil(T.h * P));
    tc.width = tw; tc.height = th; const c = tc.getContext('2d'); c.scale(P, P); c.fillStyle = '#fff'; c.textBaseline = 'alphabetic';
    c.font = '900 ' + T.fN + 'px ' + FAM; c.fillText(T.s, 0, T.base); const wN = c.measureText(T.s).width;
    c.font = '700 ' + T.fC + 'px ' + FAM; if (T.c) c.fillText(T.c, wN + T.gap, T.base);
    c.font = '600 ' + T.fL + 'px ' + FAM; c.fillText(T.label, wN + T.gap, T.base - T.fC * 1.12);
    gl.bindTexture(gl.TEXTURE_2D, tex.txt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, tc);
  }
  const A = { c: new Float32Array(32), i: new Float32Array(32), m0: new Float32Array(24), m1: new Float32Array(24), m2: new Float32Array(24) };
  function draw() {
    if (!gl || !g || !col || W < 2 || gone) return; if (dirtyT) paintText();
    const list = []; for (let k = 0; k < act; k++) if (ready[k]) list.push(lying(k, g.home[k].x, g.home[k].y, 0)); for (const f of fly) if (ready[f.k]) list.push(poseOf(f));
    A.c.fill(0); A.i.fill(0);
    list.slice(0, 8).forEach((q, i) => { A.c.set([q.c[0], q.c[1], q.c[2], q.R], i * 4); A.i.set([q.t, q.k, 0, 0], i * 4); for (let j = 0; j < 3; j++) { A.m0[i * 3 + j] = q.m[j]; A.m1[i * 3 + j] = q.m[3 + j]; A.m2[i * 3 + j] = q.m[6 + j]; } });
    const cw = cv.width, ch = cv.height, pr = progs.m; gl.useProgram(pr.p); gl.viewport(0, 0, cw, ch);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.ground); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.txt); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex.map);
    const li = (n, v) => { const l = loc(pr, n); if (l) gl.uniform1i(l, v); }; li('uGround', 0); li('uTxt', 1); li('uMap', 2); li('uNS', ns);
    U2(pr, 'uSz', cw, ch); U1(pr, 'uP', P); U1(pr, 'uK', KT); U1(pr, 'uDepth', clamp(o.depth, 0, 100) / 100); U1(pr, 'uWear', clamp(o.wear, 0, 100) / 100); U1(pr, 'uHold', hold); U1(pr, 'uPop', 9 * pop * pop); U1(pr, 'uNT', NT);
    U2(pr, 'uBoxP', T.x, T.y); U2(pr, 'uBoxS', T.w, T.h); U4(pr, 'uSlot', [g.slot.cx, g.Ys, g.slot.halfL, g.slot.halfW]);
    UV(pr, 'uC', 4, A.c); UV(pr, 'uI', 4, A.i); UV(pr, 'uM0', 3, A.m0); UV(pr, 'uM1', 3, A.m1); UV(pr, 'uM2', 3, A.m2); UV(pr, 'uMetal', 3, new Float32Array(METAL.flat())); U3(pr, 'uInk', col.ink); U3(pr, 'uHoldCol', col.hold);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /* ---------- what happens ---------- */
  const event = (name, detail) => root.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));
  const sumNow = () => { layoutText(); dirtyT = true; };
  function landed(k, f) { stack.push(k); pop = 1; sumNow(); event('mt-coin', { value: vals[k], total: total(), currency: cur(), action: 'in' }); tell(vals[k] + ' ' + cur() + ' in. ' + fmt(total()) + ' ' + cur() + ' in the slot.'); }
  function launch(k, from) {
    if (!g || fly.length >= 4 || giveTimer) return; const h = g.home[k], S = from || { x: h.x, y: h.y };
    if (calm.matches || plain) { stack.push(k); sumNow(); event('mt-coin', { value: vals[k], total: total(), currency: cur(), action: 'in' }); tell(vals[k] + ' ' + cur() + ' in. ' + fmt(total()) + ' ' + cur() + ' in the slot.'); draw(); return; }
    fly.push({ k, mode: 'go', tm: 0, route: routeFor(k, S), done: false }); wake();
  }
  function takeBack() {
    if (giveTimer) return; if (!stack.length) return; const k = stack.pop(); sumNow(); event('mt-coin', { value: vals[k], total: total(), currency: cur(), action: 'out' }); tell(vals[k] + ' ' + cur() + ' out. ' + fmt(total()) + ' ' + cur() + ' in the slot.');
    if (calm.matches || plain || !g || fly.length >= 4) { draw(); return; }
    const r = routeFor(k, g.home[k]); fly.push({ k, mode: 'back', tm: r.T, route: r, done: true }); wake();
  }
  function donate() {
    if (!total() || giveTimer) return; const amount = total(), coins = stack.map((k) => vals[k]);
    event('mt-donate', { amount, currency: cur(), coins }); tell('Donated ' + fmt(amount) + ' ' + cur() + '.'); if (calm.matches || plain) hold = 1; else holding = { t0: performance.now(), done: false };
    giveTimer = setTimeout(() => { giveTimer = 0; stack = []; hold = 0; sumNow(); if (!gone) { draw(); wake(); } }, calm.matches ? 150 : 1500); wake();
  }
  const busy = () => fly.length > 0 || pop > .002 || (holding && !holding.done);
  function tick(ms) {
    beat = 0; const dt = Math.min(.033, (ms - last) / 1000 || .016); last = ms;
    for (const f of fly) {
      if (f.mode === 'go') { f.tm += dt; if (!f.done && f.tm >= f.route.land) { f.done = true; landed(f.k, f); } if (f.tm >= f.route.T) f.dead = true; }
      else if (f.mode === 'back') { f.tm -= dt * 1.15; if (f.tm <= 0) f.dead = true; }
      else if (f.mode === 'drag') { f.x += (f.tx - f.x) * Math.min(1, dt * 22); f.y += (f.ty - f.y) * Math.min(1, dt * 22); f.lift = mix(f.lift || 0, 16, Math.min(1, dt * 14)); }
      else if (f.mode === 'slide') { const a = Math.min(1, dt * 11); f.x += (g.home[f.k].x - f.x) * a; f.y += (g.home[f.k].y - f.y) * a; f.lift = (f.lift || 0) * (1 - a); if (Math.hypot(f.x - g.home[f.k].x, f.y - g.home[f.k].y) < 1.2) f.dead = true; }
    }
    fly = fly.filter((f) => !f.dead); if (pop > 0) pop = Math.max(0, pop - dt * 5);
    if (holding && !holding.done) { hold = clamp((performance.now() - holding.t0) / 420, 0, 1); if (hold >= 1) holding = null; }
    draw(); if ((busy() || drag) && near && !gone) beat = requestAnimationFrame(tick);
  }
  function wake() { if (!gl || gone) return; if (!beat && near) { last = performance.now(); beat = requestAnimationFrame(tick); } }
  const at = (e) => { const b = root.getBoundingClientRect(), k = b.width / (root.offsetWidth || 1) || 1; return [(e.clientX - b.left) / k, (e.clientY - b.top) / k]; };

  coinB.forEach((b, k) => {
    on(b, 'pointerdown', (e) => { if (e.button || !g) return; const a = at(e); drag = { k, id: e.pointerId, x0: a[0], y0: a[1], moved: false, inst: null }; b.setPointerCapture(e.pointerId); });
    on(b, 'pointermove', (e) => {
      if (!drag || drag.k !== k || e.pointerId !== drag.id) return; const a = at(e), h = g.home[k];
      if (!drag.moved) { if (Math.hypot(a[0] - drag.x0, a[1] - drag.y0) < 9 || fly.length >= 4) return; drag.moved = true; drag.inst = { k, mode: 'drag', x: h.x, y: h.y, tx: h.x, ty: h.y, lift: 0 }; fly.push(drag.inst); wake(); }
      let dx = clamp(h.x + a[0] - drag.x0, 0, W); const ex = Math.max(26, g.R[k] * .2) + g.R[k] * .3; if (dx > g.slot.x0 - ex && dx < g.slot.x1 + ex) dx = dx <= g.slot.cx ? g.slot.x0 - ex : g.slot.x1 + ex; // the plate stops a coin at the ends of the slot
      drag.inst.tx = dx; drag.inst.ty = clamp(h.y + a[1] - drag.y0, 0, H);
    });
    const up = (e, cancel) => {
      if (!drag || drag.k !== k || e.pointerId !== drag.id) return; const d = drag; drag = null;
      if (!d.moved) { if (!cancel) launch(k); return; }
      const f = d.inst, h = g.home[k], ln = Math.max(26, g.R[k] * .2), gate = (q) => Math.min(Math.hypot(q.x - (g.slot.x0 - ln), q.y - g.Ys), Math.hypot(q.x - (g.slot.x1 + ln), q.y - g.Ys)), near1 = gate(f), far0 = gate(h);
      if (!cancel && near1 < far0 * .62) { fly = fly.filter((q) => q !== f); launch(k, { x: f.x, y: f.y }); } else { f.mode = 'slide'; wake(); }
    };
    on(b, 'pointerup', (e) => up(e, false)); on(b, 'pointercancel', (e) => up(e, true));
    on(b, 'click', (e) => { if (e.detail === 0) launch(k); });
    on(b, 'keydown', (e) => { const mv = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!mv) return; e.preventDefault(); const n = clamp(k + mv, 0, act - 1); coinB.forEach((x, i) => { x.tabIndex = i === n ? 0 : -1; }); coinB[n].focus(); });
    on(b, 'focus', () => coinB.forEach((x, i) => { x.tabIndex = i === k ? 0 : -1; }));
  });
  on(plateB, 'click', () => { takeBack(); draw(); });
  on(sumB, 'keydown', (e) => { if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); takeBack(); draw(); } });
  on(form, 'submit', (e) => { e.preventDefault(); donate(); });
  coinB.forEach((x, i) => { x.tabIndex = i === Math.min(1, act - 1) ? 0 : -1; });

  /* ---------- size, fonts, life ---------- */
  function resize() {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h;
    for (const f of fly) if (f.mode === 'go' && !f.done) stack.push(f.k); fly = []; drag = null;
    P = Math.min(2, devicePixelRatio || 1); const px = W * H * P * P; if (px > 4.2e6) P = Math.max(1, Math.sqrt(4.2e6 / (W * H))); ns = P >= 1.75 || px > 2.6e6 ? 2 : 4;
    layout();
    if (gl) { cv.width = Math.round(W * P); cv.height = Math.round(H * P); bake(); dirtyT = true; draw(); }
  }
  function refresh(full) {
    colours(); parse(); if (!gl) { if (g) layout(); return; }
    layout(); for (let k = 0; k < act; k++) if (built[k] !== labels[k] && fontsOk) queue(k);
    if (W) { bake(); dirtyT = true; draw(); }
  }
  const size = new ResizeObserver(resize), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { if (jobs.length && !pump) pump = requestAnimationFrame(step); draw(); if (busy()) wake(); } else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (W && col) { colours(); bake(); draw(); } });
  parse(); colours();
  if (!initGL()) { plain = true; root.setAttribute('data-plain', ''); if (cv && cv.parentNode) { cv.replaceWith(cvOld); cv = null; } gl = null; }
  const loads = Promise.all([document.fonts.load('900 60px "Bodoni Moda"', '0123456789'), document.fonts.load('700 60px "Bodoni Moda"', 'EUR'), document.fonts.load('600 60px "Bodoni Moda"', 'Donate')]).catch(() => {});
  loads.then(() => { if (gone) return; fontsOk = true; size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); if (gl) { for (let k = 0; k < act; k++) queue(k); } if (W) { layout(); dirtyT = true; draw(); } });
  return {
    update(v) {
      const was = [o.amounts, o.currency]; o = { ...o, ...v };
      if (plain) { parse(); if (g) layout(); return; }
      refresh(was[0] !== o.amounts || was[1] !== o.currency);
    },
    replay() { if (!g) return; stack = []; fly = []; sumNow(); draw(); launch(1); },
    destroy() {
      gone = true; stop.abort(); cancelAnimationFrame(beat); cancelAnimationFrame(pump); clearTimeout(giveTimer); size.disconnect(); eye.disconnect(); look.disconnect(); jobs = [];
      if (gl) { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
      if (cv && cv.parentNode) cv.replaceWith(cvOld); root.removeAttribute('data-plain');
      for (const b of coinB) { b.removeAttribute('style'); b.removeAttribute('tabindex'); b.removeAttribute('aria-label'); b.textContent = ''; } sumB.removeAttribute('style'); sumB.removeAttribute('aria-label'); sumB.textContent = ''; sumB.value = '0';
    },
  };
}
