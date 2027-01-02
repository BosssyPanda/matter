const FRAG = "#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\nout vec4 oc;\nuniform vec2 R;\nuniform vec3 camO, camR, camU, camF;\nuniform float tanH;\nuniform vec2 jit;\nuniform int spp, tone, shN;\nuniform float expo;\nuniform int nCols, lone, trans;\nuniform float pitch, hl;\nuniform vec3 ballC, pivot;\nuniform mat3 ballM;\nuniform vec2 scw0, scw1;\nuniform vec4 texR;\nuniform vec2 eoff;\nuniform float texW;\nuniform sampler2D eng;\nuniform vec3 plateC, paintC;\nuniform float rough, arcA, blast, polish;\nuniform vec2 kL;\n\nconst float T = 2.2, SW = 1.3, RS = .44, RB = 1.7, CH = .17, YTOP = 5.2, EDEP = .11;\nvec3 dirOf(vec2 a) { return vec3(sin(a.x) * cos(a.y), sin(a.y), -cos(a.x) * cos(a.y)); }\n#define D0 dirOf(kL)\nconst vec3 D1 = vec3(.5759, .5592, -.5963);\nconst vec3 D2 = vec3(-.8864, .4067, .2210);\n\nfloat hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }\nvec2 hash22(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.xx + p3.yz) * p3.zy); }\nfloat vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash21(i), hash21(i + vec2(1., 0.)), f.x), mix(hash21(i + vec2(0., 1.)), hash21(i + vec2(1., 1.)), f.x), f.y); }\n\nfloat sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }\nfloat colU(int c) { return (float(c) - float(nCols - 1) * .5) * pitch; }\nfloat slot2(vec2 xz) {\n  vec2 q = trans == 1 ? xz.yx : xz;\n  float d = 1e5;\n  for (int c = 0; c < 3; c++) {\n    if (c >= nCols) break;\n    float u = colU(c), v1 = (c == nCols - 1 && lone == 1) ? 0. : hl;\n    d = min(d, sdSeg(q, vec2(u, -hl), vec2(u, v1)));\n  }\n  if (nCols > 1) { float u0 = colU(0); d = min(d, sdSeg(q, vec2(u0, 0.), vec2(-u0, 0.))); }\n  return d - SW * .5;\n}\nfloat sdPlate(vec3 p) {\n  float a = slot2(p.xz);\n  vec2 w = vec2(-a, abs(p.y + T * .5) - T * .5);\n  float d = min(max(w.x, w.y), 0.) + length(max(w, 0.));\n  return max(d, (p.y + CH - a) * .70710678);\n}\nfloat sdHex(vec2 p, float r) { const vec3 k = vec3(-.866025404, .5, .577350269); p = abs(p); p -= 2. * min(dot(k.xy, p), 0.) * k.xy; p -= vec2(clamp(p.x, -k.z * r, k.z * r), r); return length(p) * sign(p.y); }\nfloat sdScrew(vec3 p, vec2 c) {\n  vec3 q = p - vec3(c.x, 0., c.y);\n  float rr = length(q.xz);\n  if (rr > 2.2 || q.y > 1.2) return length(max(vec2(rr - 1.4, abs(q.y - .45) - .6), 0.));\n  vec2 w = vec2(rr - 1.25 + .12, abs(q.y - .45) - .45 + .12);\n  float d = min(max(w.x, w.y), 0.) + length(max(w, 0.)) - .12;\n  float sock = max(sdHex(q.xz, .6), .38 - q.y);\n  return max(d, -sock);\n}\nfloat sdShaft(vec3 p) { vec3 pa = p - pivot, ba = ballC - pivot; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h) - RS; }\nfloat sdBall(vec3 p) { return length(p - ballC) - RB; }\nfloat map(vec3 p) {\n  float d = min(sdPlate(p), p.y + T);\n  d = min(d, min(sdShaft(p), sdBall(p)));\n  return min(d, min(sdScrew(p, scw0), sdScrew(p, scw1)));\n}\nvec3 calcN(vec3 p, float e) {\n  const vec2 k = vec2(1., -1.);\n  return normalize(k.xyy * map(p + k.xyy * e) + k.yyx * map(p + k.yyx * e) + k.yxy * map(p + k.yxy * e) + k.xxx * map(p + k.xxx * e));\n}\nbool march(vec3 ro, vec3 rd, float pf, int steps, out float tt) {\n  float tE = rd.y < 0. ? max(0., (YTOP - ro.y) / rd.y) : 0.;\n  float tMax = rd.y < -.001 ? (-T - .4 - ro.y) / rd.y : 60.;\n  float t = tE;\n  for (int i = 0; i < 110; i++) {\n    if (i >= steps) break;\n    float d = map(ro + rd * t);\n    if (d < .0005 + pf * t * .3) { tt = t; return true; }\n    t += d * .9;\n    if (t > tMax) break;\n  }\n  tt = t;\n  return false;\n}\nint matId(vec3 p) {\n  float m = sdPlate(p); int id = 0;\n  if (p.y < -T + .03) { id = 1; m = 0.; }\n  float s = sdShaft(p); if (s < m) { m = s; id = 2; }\n  float b = sdBall(p); if (b < m) { m = b; id = 3; }\n  float c = min(sdScrew(p, scw0), sdScrew(p, scw1)); if (c < m) { id = 4; }\n  return id;\n}\nfloat mapO(vec3 p) { return min(min(sdShaft(p), sdBall(p)), min(sdScrew(p, scw0), sdScrew(p, scw1))); }\nfloat softShadowO(vec3 ro, vec3 rd, float k) {\n  float res = 1., t = .06;\n  for (int i = 0; i < 18; i++) {\n    if (i >= shN) break;\n    float h = mapO(ro + rd * t);\n    res = min(res, k * h / t);\n    t += clamp(h, .08, 2.);\n    if (res < .004 || t > 30.) break;\n  }\n  res = clamp(res, 0., 1.);\n  return res * res * (3. - 2. * res);\n}\nfloat softShadow(vec3 ro, vec3 rd, float k) {\n  float res = 1., t = .05;\n  for (int i = 0; i < 28; i++) {\n    if (i >= shN) break;\n    float h = map(ro + rd * t);\n    res = min(res, k * h / t);\n    t += clamp(h, .04, 1.2);\n    if (res < .004 || t > 40.) break;\n  }\n  res = clamp(res, 0., 1.);\n  return res * res * (3. - 2. * res);\n}\nfloat calcAO(vec3 p, vec3 n) {\n  float o = 0., s = 1.;\n  for (int i = 0; i < 4; i++) { float h = .06 + .3 * float(i); o += (h - map(p + n * h)) * s; s *= .72; }\n  return clamp(1. - 1.3 * o, 0., 1.);\n}\n\nfloat sbx(float x, float c, float a, float s) { return smoothstep(-s, s, a - abs(x - c)); }\nfloat bar(float x, float w, float s) { return 1. - smoothstep(w, w + s + .01, abs(x)); }\nvec3 lights(vec3 d, float s, vec3 vis) {\n  float ph = atan(d.x, -d.z), th = asin(clamp(d.y, -1., 1.));\n  s = max(s, .012);\n  vec3 c = vec3(0.);\n  float g0 = sbx(ph, kL.x, .62, s) * sbx(th, kL.y, .17, s);\n  c += vec3(1., .965, .91) * 5.2 * g0 * (.17 / (.17 + .55 * s)) * vis.x;\n  float g1 = sbx(ph, .7679, .7, s) * sbx(th, .5934, .075, s);\n  c += vec3(.92, .96, 1.) * 4.2 * g1 * (.075 / (.075 + .55 * s)) * vis.y;\n  float gw = sbx(ph, -1.8151, .30, s) * sbx(th, .4189, .34, s);\n  float mull = max(bar(ph + 1.8151, .022, s), bar(th - .4189, .022, s));\n  c += vec3(.96, .98, 1.) * 5.2 * gw * (1. - mull) * (.30 / (.30 + .55 * s)) * vis.z;\n  return c;\n}\nvec3 amb(vec3 d) { return vec3(.040, .042, .047) + vec3(.060, .062, .066) * smoothstep(-.25, .7, d.z) * smoothstep(-.4, .3, d.y) + vec3(.16, .165, .175) * smoothstep(.45, 1., d.y); }\nvec3 irr(vec3 n, vec3 vis) {\n  return vec3(1., .965, .91) * 2.3 * max(dot(n, D0), 0.) * vis.x + vec3(.92, .96, 1.) * 1.0 * max(dot(n, D1), 0.) * vis.y + vec3(.96, .98, 1.) * 1.5 * max(dot(n, D2), 0.) * vis.z;\n}\nfloat lum3(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }\nvec3 metalShade(vec3 F0, float r, vec3 n, vec3 v, vec3 vis, float ao) {\n  vec3 rf = reflect(-v, n);\n  float s = .016 + r * r * 1.15;\n  float nv = clamp(dot(n, v), .03, 1.);\n  vec3 F = F0 + (1. - F0) * pow(1. - nv, 5.);\n  vec3 spec = lights(rf, s, vis) + amb(rf) * ao;\n  vec3 dif = irr(n, vis) + amb(n) * ao * 2.;\n  return F * spec + F0 * F0 * .30 * dif * smoothstep(.04, .5, r);\n}\nvec3 enamelShade(vec3 alb, float r, vec3 n, vec3 v, vec3 vis, float ao) {\n  vec3 rf = reflect(-v, n);\n  float s = .02 + r * r * 1.1;\n  float nv = clamp(dot(n, v), .03, 1.);\n  float F = .04 + .96 * pow(1. - nv, 5.);\n  vec3 spec = (lights(rf, s, vis) + amb(rf) * ao) * F;\n  vec3 dif = alb * (irr(n, vis) + amb(n) * ao * 2.) * (1. - F);\n  return dif + spec;\n}\n\n// engine-turned arcs: discs laid over each other in a fixed order, fine rings in each, a cusp where one cuts the next\nvec2 arcsSlope(vec2 p, float lam, out float rim) {\n  const float S = 5.2;\n  p += .05 * vec2(sin(p.y * 1.9 + p.x * .7), sin(p.x * 1.5 - p.y * .9));\n  vec2 ip = floor(p / S);\n  float best = -1., bd = 0., brad = 1., bamp = 1., blam = 1.; vec2 bc = vec2(0.);\n  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {\n    vec2 cell = ip + vec2(float(i), float(j));\n    vec2 hh = hash22(cell);\n    vec2 c = (cell + .12 + .76 * hh) * S;\n    float rad = S * (.78 + .5 * hash21(cell + 11.));\n    float d = length(p - c);\n    float rank = hash21(cell + 3.7);\n    if (d < rad && rank > best) { best = rank; bc = c; bd = d; brad = rad; bamp = .72 + .56 * hash21(cell + 5.); blam = .9 + .22 * hash21(cell + 9.); }\n  }\n  rim = 1.;\n  if (best < 0.) return vec2(0.);\n  rim = smoothstep(0., .05, brad - bd);\n  vec2 dir = (p - bc) / max(bd, 1e-3);\n  float ph = bd / (lam * blam) * 6.2831853;\n  float s1 = cos(ph) + .35 * cos(2. * ph + 1.3);\n  return dir * s1 * bamp * smoothstep(.15, .5, bd);\n}\n\nvec3 plateTop(vec3 p, vec3 v, float fp, vec3 vis, float ao, bool full) {\n  float lam = max(.24, fp * 3.6);\n  float rim;\n  vec2 g = arcsSlope(p.xz, lam, rim) * arcA;\n  float cell = max(.05, fp * 1.3);\n  g += (hash22(floor(p.xz / cell)) - .5) * 2. * blast;\n  vec2 uv = (p.xz - texR.xy) / (texR.zw - texR.xy);\n  float lod = max(0., log2(sqrt(fp * fp / max(v.y, .2)) / texW) - .3);\n  vec2 eo = eoff * (1. + lod * .5);\n  float mb = 0., mp = 0.; vec2 ge = vec2(0.);\n  if (textureLod(eng, uv, lod + 3.5).r > .003) {\n    mb = textureLod(eng, uv, lod + 1.).r;\n    float dx = textureLod(eng, uv + vec2(eo.x, 0.), lod + 1.).r - textureLod(eng, uv - vec2(eo.x, 0.), lod + 1.).r;\n    float dz = textureLod(eng, uv + vec2(0., eo.y), lod + 1.).r - textureLod(eng, uv - vec2(0., eo.y), lod + 1.).r;\n    ge = -EDEP * vec2(dx, dz) / (4. * texW * (1. + lod * .5));\n    vec2 poff = vec2(.03, -.022) / (texR.zw - texR.xy);\n    float nz = vnoise(p.xz * 2.7);\n    mp = smoothstep(.43 + .07 * (nz - .5), .57 + .07 * (nz - .5), textureLod(eng, uv + poff, lod).r);\n    vec2 pc = p.xz * 8.5;\n    mp *= 1. - step(.9935, hash21(floor(pc))) * (1. - smoothstep(.16, .26, length(fract(pc) - .5)));\n  }\n  vec3 nm = normalize(vec3(-(g.x + ge.x), 1., -(g.y + ge.y)));\n  vec3 F0 = clamp(plateC * 1.45, 0., .97);\n  vec3 metal = metalShade(F0, rough, nm, v, vis, ao * mix(.8, 1., rim));\n  { vec3 rf = reflect(-v, nm); float nv = clamp(dot(nm, v), .03, 1.); metal += (.05 + .5 * pow(1. - nv, 5.)) * (lights(rf, .05 + rough * rough * 1.3, vis) + amb(rf) * ao) * (1. - clamp(lum3(F0) * 1.6, 0., 1.)) + plateC * (irr(nm, vis) + amb(nm) * ao * 2.) * .55 * (1. - clamp(lum3(F0) * 1.8, 0., 1.)); }\n  vec3 np = normalize(vec3(-ge.x * .5, 1., -ge.y * .5));\n  vec3 enam = enamelShade(paintC, .24, np, v, vis, ao * (1. - .35 * mb));\n  return mix(metal, enam, mp);\n}\n\nvec3 shade(vec3 p, vec3 n, vec3 rd, int id, float fp, bool full, out vec3 kR, out vec3 rdir, out float sR) {\n  kR = vec3(0.); rdir = reflect(rd, n); sR = .02;\n  vec3 v = -rd, vis = vec3(1.); float ao = .85;\n  bool top = id == 0 && n.y > .94 && p.y > -.02;\n  if (full) {\n    vec3 po = p + n * .03;\n    if (top || id >= 2) {\n      vis = vec3(softShadowO(po, D0, 7.), softShadowO(po, D1, 7.), softShadowO(po, D2, 5.));\n      ao = top ? (slot2(p.xz) > 2.2 ? 1. : calcAO(p, n)) : .85;\n    } else {\n      vis = vec3(softShadow(po, D0, 7.), softShadow(po, D1, 7.), softShadow(po, D2, 5.));\n      ao = calcAO(p, n);\n    }\n  }\n  if (id == 0) {\n    if (top) return plateTop(p, v, fp, vis, ao, full);\n    return metalShade(clamp(plateC * 1.45, 0., .97), rough * .8, n, v, vis, ao);\n  }\n  if (id == 1) return enamelShade(vec3(.011, .011, .012), .5, n, v, vis, ao);\n  if (id == 4) return metalShade(vec3(.10, .10, .11), .42, n, v, vis, ao);\n  vec3 F0 = vec3(.60, .61, .63);\n  float nv = clamp(dot(n, v), .03, 1.);\n  if (id == 3) {\n    vec3 pl = transpose(ballM) * (p - ballC) / RB;\n    float lat = asin(clamp(pl.y, -1., 1.)), psi = atan(pl.x, pl.z);\n    float band = 1. - smoothstep(.17, .2, abs(lat));\n    vec3 ep = normalize(vec3(pl.z, 0., -pl.x) + vec3(1e-4, 0., 0.));\n    vec3 el = cross(pl, ep);\n    float k = 11.;\n    float a = sin(k * psi + k * lat), b = sin(k * psi - k * lat);\n    float dpsi = -.5 * k * (a + b), dlat = -.5 * k * (a - b);\n    vec3 nl = normalize(pl - .030 * band * (dpsi * ep + dlat * el));\n    n = normalize(ballM * nl);\n    rdir = reflect(rd, n);\n    sR = mix(.02, .20, band);\n    F0 = mix(F0, F0 * .8, band);\n  } else { sR = .07; }\n  nv = clamp(dot(n, v), .03, 1.);\n  kR = F0 + (1. - F0) * pow(1. - nv, 5.);\n  return vec3(0.);\n}\n\nvec3 radiance(vec3 ro, vec3 rd) {\n  float pf = 2. * tanH / R.y, t;\n  vec3 col;\n  if (!march(ro, rd, pf, 90, t)) return lights(rd, .02, vec3(1.)) + amb(rd);\n  vec3 p = ro + rd * t;\n  vec3 n; int id;\n  if (abs(p.y) < .02 && slot2(p.xz) > CH + .06 && min(min(sdShaft(p), sdBall(p)), min(sdScrew(p, scw0), sdScrew(p, scw1))) > .1) { n = vec3(0., 1., 0.); id = 0; }\n  else { n = calcN(p, max(.003, pf * t * .5)); id = matId(p); }\n  vec3 kR, rdir; float sR;\n  col = shade(p, n, rd, id, pf * t, true, kR, rdir, sR);\n  if (max(kR.r, max(kR.g, kR.b)) > 0.) {\n    vec3 ro2 = p + rdir * .03; float t2;\n    vec3 rc;\n    if (march(ro2, rdir, .012, 50, t2)) {\n      vec3 p2 = ro2 + rdir * t2;\n      vec3 n2 = calcN(p2, .01);\n      int id2 = matId(p2);\n      vec3 k2, r2; float s2;\n      rc = shade(p2, n2, rdir, id2, .02 + t2 * .01, false, k2, r2, s2);\n      if (max(k2.r, max(k2.g, k2.b)) > 0.) rc += k2 * (lights(r2, s2, vec3(1.)) + amb(r2));\n    } else rc = lights(rdir, sR, vec3(1.)) + amb(rdir);\n    col += kR * rc;\n  }\n  return col;\n}\n\nvec3 toneMap(vec3 c) {\n  c *= expo;\n  c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.);\n  return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));\n}\nvoid main() {\n  vec3 acc = vec3(0.);\n  for (int s = 0; s < 8; s++) {\n    if (s >= spp) break;\n    vec2 j = spp == 1 ? jit : fract(jit + vec2(float(s) * .7548776662, float(s) * .5698402910));\n    vec2 uv = (floor(gl_FragCoord.xy) + j - .5 * R) / (.5 * R.y);\n    vec3 rd = normalize(camF + camR * (uv.x * tanH) + camU * (uv.y * tanH));\n    acc += radiance(camO, rd);\n  }\n  acc /= float(spp);\n  oc = tone == 1 ? vec4(toneMap(acc) + (hash21(gl_FragCoord.xy) - .5) / 255., 1.) : vec4(acc, 1.);\n}\n", RESOLVE = "#version 300 es\nprecision highp float;\nuniform sampler2D acc;\nuniform float invN, expo;\nout vec4 oc;\nfloat hash21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }\nvoid main() {\n  vec3 c = texelFetch(acc, ivec2(gl_FragCoord.xy), 0).rgb * invN * expo;\n  c = clamp((c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14), 0., 1.);\n  c = mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c));\n  oc = vec4(c + (hash21(gl_FragCoord.xy) - .5) / 255., 1.);\n}\n";
export function mount(root, options = {}) {
  let o = { title: 'Speed', words: 'Slow, Easy, Steady, Quick, Fast, Park', at: 3, finish: 'Milled', slant: 36, ...options };
  const TAN = .235, T = 1.7, SW = 1.3, RB = 1.7, HB = 2.9, DP = 38, K = (DP + HB) / DP, TAU = Math.PI * 2;
  const q = (k) => root.querySelector('.mt-open-gate__' + k), gate = q('gate'), knob = q('knob'), field = q('field'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const cv0 = root.querySelector('canvas'), cv = cv0.cloneNode(); cv0.replaceWith(cv);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), n1 = (v) => Math.round(v * 10) / 10;
  const mctx = document.createElement('canvas').getContext('2d'), pix = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), probe = document.createElement('i');
  let W = 0, H = 0, dpr = 1, gl = null, A = null, B = null, accTex = null, accFbo = null, hdr = false, engTex = null, cw = 0, ch = 0;
  let words = [], n = 0, nc = 1, lone = 0, trans = 0, P = 12, hl = 6, cols = [], nodes = [], blocks = [], cam = null, lab = null, region = null, eng = null, screws = [[0, 0], [0, 0]];
  let plate = [.5, .5, .5], paint = [.7, .1, .1], idx = 0, want = 2, pos = { u: 0, v: 0 }, spin = 0, route = null, drag = null, knock = null, bounce = null, flip = 0, lastDv = 0, lastDu = 0, stopped = true;
  let near = true, gone = false, ready = false, beat = 0, last = 0, dirty = true, restN = 0, restT0 = 0, restOn = false, mscale = .7, avg = 16, lastMode = '', spins = 0, wasDown = 0, nogl = false;
  const progs = new Map(), loc = (p, k) => { let m = progs.get(p); if (!m) progs.set(p, m = {}); return k in m ? m[k] : (m[k] = gl.getUniformLocation(p, k)); };

  /* ---------- colours ---------- */
  const lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
  const rgbOf = (css) => { pix.clearRect(0, 0, 1, 1); pix.fillStyle = '#000'; pix.fillStyle = css; pix.fillRect(0, 0, 1, 1); const d = pix.getImageData(0, 0, 1, 1).data; return [lin(d[0]), lin(d[1]), lin(d[2])]; };
  const lum = (c) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
  function colours() {
    probe.style.color = 'var(--plate)'; root.append(probe); const a = getComputedStyle(probe).color; probe.style.color = 'var(--paint)'; const b = getComputedStyle(probe).color; probe.remove();
    plate = rgbOf(a); paint = rgbOf(b);
    const r = (Math.max(lum(plate), lum(paint)) + .05) / (Math.min(lum(plate), lum(paint)) + .05);
    if (r < 2.4) paint = lum(plate) > .3 ? [.012, .012, .014] : [.85, .85, .83];
  }

  /* ---------- the camera ---------- */
  function setCam(target, dist, tiltDeg) {
    const t = tiltDeg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    cam = { tx: target[0], tz: target[1], dist, t, pos: [target[0], dist * c, target[1] + dist * s], fwd: [0, -c, -s], right: [1, 0, 0], up: [0, s, -c] };
  }
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function project(x, y, z, c = cam) {
    const d = [x - c.pos[0], y - c.pos[1], z - c.pos[2]], f = dot3(d, c.fwd);
    return [W / 2 + dot3(d, c.right) / f / TAN * (H / 2), H / 2 - dot3(d, c.up) / f / TAN * (H / 2)];
  }
  function unproject(sx, sy, yp, c = cam) {
    const ux = (sx - W / 2) / (H / 2), uy = (H / 2 - sy) / (H / 2);
    let d = [c.fwd[0] + c.right[0] * ux * TAN + c.up[0] * uy * TAN, c.fwd[1] + c.right[1] * ux * TAN + c.up[1] * uy * TAN, c.fwd[2] + c.right[2] * ux * TAN + c.up[2] * uy * TAN];
    const t = (yp - c.pos[1]) / d[1];
    return [c.pos[0] + d[0] * t, c.pos[2] + d[2] * t];
  }
  function fit(pts, rect, tilt) {
    let tx = 0, tz = 0; for (const p of pts) { tx += p[0]; tz += p[2]; } tx /= pts.length; tz /= pts.length;
    let dist = 70; setCam([tx, tz], dist, tilt);
    const dw = rect[2] - rect[0], dh = rect[3] - rect[1], dcx = (rect[0] + rect[2]) / 2, dcy = (rect[1] + rect[3]) / 2;
    for (let it = 0; it < 14; it++) {
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for (const p of pts) { const s = project(p[0], p[1], p[2]); x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); y0 = Math.min(y0, s[1]); y1 = Math.max(y1, s[1]); }
      const f = Math.max((x1 - x0) / dw, (y1 - y0) / dh); dist *= f;
      const k = dist * TAN / (H / 2), ddx = dcx - (x0 + x1) / 2, ddy = dcy - (y0 + y1) / 2;
      tx += -ddx * k; tz += -ddy * k / Math.cos(cam.t);
      setCam([tx, tz], dist, tilt);
    }
  }
  const scaleAt = (x, z) => { const a = project(x, 0, z), b = project(x + 1, 0, z), c = project(x, 0, z + 1); return { sx: Math.abs(b[0] - a[0]), sy: Math.abs(c[1] - a[1]) }; };

  /* ---------- the gate: words, slots, places ---------- */
  const toPlate = (u, v) => (trans ? [v, u] : [u, v]);
  function leverAt(u, v, sp) {
    const [x, z] = toPlate(u, v), c = [x * K, HB, z * K], pv = [0, -DP, 0];
    let w = [c[0] - pv[0], c[1] - pv[1], c[2] - pv[2]]; const l = Math.hypot(...w); w = w.map((e) => e / l);
    let a = [-w[1], w[0], 0]; const la = Math.hypot(...a); a = a.map((e) => e / la);
    const b = [w[1] * a[2] - w[2] * a[1], w[2] * a[0] - w[0] * a[2], w[0] * a[1] - w[1] * a[0]], cs = Math.cos(sp), sn = Math.sin(sp);
    const a2 = a.map((e, i) => e * cs + b[i] * sn), b2 = a.map((e, i) => -e * sn + b[i] * cs);
    return { ball: c, pivot: pv, m: [...a2, ...w, ...b2] };
  }
  function layout() {
    const list = String(o.words).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6); words = list.length ? list : ['Off', 'On'];
    n = words.length; idx = Math.min(want, n - 1); nc = Math.ceil(n / 2); lone = n % 2; trans = H > W * .92 ? 1 : 0;
    const caps = words.map((w) => w.toLocaleUpperCase().slice(0, 22)); mctx.font = '400 100px "Michroma", sans-serif';
    const mw = (s) => mctx.measureText(s).width / 100, capR = (mctx.measureText('H').actualBoundingBoxAscent || 70) / 100;
    const split2 = (w) => { let best = -1, bd = 1e9; for (let i = 0; i < w.length; i++) if (w[i] === ' ') { const d = Math.abs(i - w.length / 2); if (d < bd) { bd = d; best = i; } } return best < 0 ? [w] : [w.slice(0, best).trim(), w.slice(best + 1).trim()]; };
    const one = caps.map((w) => [w]), two = caps.map(split2), wid = (ls) => Math.max(...ls.flat().map(mw), .5);
    const emMax = trans ? 2.6 : 2.05; let lines = one, wEm = wid(one), em, budget;
    const tilt = o.slant;
    if (trans) { hl = 3; budget = 17; } else { hl = 6; P = clamp(wEm * emMax / .84, 11.5, 19); budget = P * .84; }
    em = Math.min(emMax, budget / wEm);
    if (em < emMax * .62 && two.some((l) => l.length > 1)) { const w2 = wid(two), e2 = Math.min(emMax, budget / w2); if (e2 > em * 1.15) { lines = two; em = e2; wEm = w2; } }
    em = Math.max(em, .4);
    const capH = capR * em, step = em * 1.32, wordW = wEm * em, gapBot = 1.9, gapSide = trans ? 2.6 : 3.1;
    const tr = tilt * Math.PI / 180, tl = Math.min(1.25, tr + .17), gapTop = HB * Math.tan(tl) + (K - 1) * hl + RB / Math.cos(tl) + .5;
    const blockH = capH + step;
    if (trans) {
      const boxW = 2 * (hl + gapSide + wordW), groundH = .66 * H * boxW / (.9 * W * Math.cos(tr));
      P = nc > 1 ? clamp((groundH - blockH) / (nc - 1), 6, 26) : 10;
    }
    cols = Array.from({ length: nc }, (_, c) => (c - (nc - 1) / 2) * P);
    nodes = words.map((_, i) => { const col = i >> 1, row = i & 1, u = cols[col], v = row ? hl : -hl, xz = toPlate(u, v); return { i, col, row, u, v, x: xz[0], z: xz[1] }; });
    blocks = nodes.map((nd) => {
      const ls = lines[nd.i], L = ls.length, bw = Math.max(...ls.map(mw)) * em, bh = capH + (L - 1) * step; let b;
      if (!trans) {
        const cx = nd.u; let first;
        if (nd.row === 0) first = -(hl + gapTop) - (L - 1) * step; else first = hl + gapBot + capH;
        b = { ax: cx, align: 'center', x0: cx - bw / 2, x1: cx + bw / 2, base: first, z0: first - capH, z1: first + (L - 1) * step };
      } else {
        const zc = nd.u, first = zc - bh / 2 + capH;
        if (nd.row === 0) b = { ax: -(hl + gapSide), align: 'right', x0: -(hl + gapSide) - bw, x1: -(hl + gapSide), base: first, z0: first - capH, z1: first + (L - 1) * step };
        else b = { ax: hl + gapSide, align: 'left', x0: hl + gapSide, x1: hl + gapSide + bw, base: first, z0: first - capH, z1: first + (L - 1) * step };
      }
      return { ...b, lines: ls, step, em, i: nd.i };
    });
    /* bounds of what has to be read: words, slot ends, the ball at every place */
    const pts = [];
    for (const b of blocks) for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) pts.push([x, 0, z]);
    for (const nd of nodes) { const lv = leverAt(nd.u, nd.v, 0), c = lv.ball; pts.push([nd.x, 0, nd.z]); for (const d of [[RB, 0, 0], [-RB, 0, 0], [0, 0, RB], [0, 0, -RB], [0, RB, 0]]) pts.push([c[0] + d[0], c[1] + d[1], c[2] + d[2]]); }
    const m = Math.max(10, Math.min(W, H) * .05), rect = trans ? [m, m, W - m, H * .7] : [m, m, W - m, H * .7];
    fit(pts, rect, tilt);
    /* the big name, as wide as the plate */
    const text = String(o.title).trim().slice(0, 16).toLocaleUpperCase(), tw = text ? mw(text) : 1;
    let yb = 0; for (const b of blocks) for (const z of [b.z0, b.z1]) for (const x of [b.x0, b.x1]) yb = Math.max(yb, project(x, 0, z)[1]);
    for (const nd of nodes) yb = Math.max(yb, leverPx(nd).y1);
    const gapPx = H * .035, long = true, vis = long || trans ? 1 : .96, room = H - (yb + gapPx);
    let top = yb + gapPx, e0 = 1, cap = 1;
    for (let it = 0; it < 6; it++) {
      const a = unproject(0, top, 0), bb = unproject(W, top, 0); e0 = (long ? .94 : 1.1) * (bb[0] - a[0]) / tw; cap = capR * e0;
      const xm = (a[0] + bb[0]) / 2; let capPx = project(xm, 0, a[1] + cap)[1] - project(xm, 0, a[1])[1];
      if (capPx * vis > room) { e0 *= room / (capPx * vis); cap = capR * e0; capPx = room / vis; }
      top = Math.max(yb + gapPx, H - vis * capPx - (long || trans ? H * .03 : 0));
    }
    const a2 = unproject(0, top, 0), b2 = unproject(W, top, 0);
    lab = text ? { text, em: e0, x: long ? (a2[0] + b2[0]) / 2 - tw * e0 / 2 : a2[0] - .03 * (b2[0] - a2[0]), base: a2[1] + cap, align: 'left', tw } : null;
    /* screws, half hidden by the frame */
    screws = [unproject(W * .004, H * (trans ? .2 : .3), 0), unproject(W * .996, H * (trans ? .47 : .56), 0)];
    const corners = [[0, 0], [W, 0], [0, H], [W, H]].map((c) => unproject(c[0], c[1], 0));
    region = { x0: Math.min(...corners.map((c) => c[0])) - 2, x1: Math.max(...corners.map((c) => c[0])) + 2, z0: Math.min(...corners.map((c) => c[1])) - 2, z1: Math.max(...corners.map((c) => c[1])) + 2 };
    region.w = region.x1 - region.x0; region.h = region.z1 - region.z0;
  }
  function leverPx(nd) { const lv = leverAt(nd.u, nd.v, 0), s = project(lv.ball[0], lv.ball[1], lv.ball[2]), e = scaleAt(nd.x, nd.z); return { x: s[0], y: s[1], y1: Math.max(s[1] + RB * e.sx * 1.05, project(nd.x, 0, nd.z)[1] + 8) }; }

  /* the engraving, drawn once into a picture in metres of the plate and pressed into the height by the shader */
  function engrave() {
    if (!gl) return;
    let sc = Math.min(72, Math.sqrt(6.2e6 / (region.w * region.h)), 4096 / region.w, 4096 / region.h);
    const tw = Math.ceil(region.w * sc), th = Math.ceil(region.h * sc), c = document.createElement('canvas'); c.width = tw; c.height = th;
    const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, tw, th); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    for (const b of blocks) { g.font = '400 ' + (b.em * sc) + 'px "Michroma", sans-serif'; g.textAlign = b.align; b.lines.forEach((ln, k) => g.fillText(ln, (b.ax - region.x0) * sc, (b.base + k * b.step - region.z0) * sc)); }
    if (lab) { g.font = '400 ' + (lab.em * sc) + 'px "Michroma", sans-serif'; g.textAlign = 'left'; g.fillText(lab.text, (lab.x - region.x0) * sc, (lab.base - region.z0) * sc); }
    eng = { c, tw, th, sc };
    gl.bindTexture(gl.TEXTURE_2D, engTex ??= gl.createTexture());
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    while (gl.getError()) { /* clear */ }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c);
    if (gl.getError()) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  /* ---------- the buttons over the words, the handle over the ball ---------- */
  function build() {
    while (gate.children.length > n) gate.lastChild.remove();
    while (gate.children.length < n) { const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); const i = gate.children.length; b.addEventListener('click', () => { if (performance.now() - wasDown < 250) return; choose(i, { user: true }); }); gate.append(b); }
    [...gate.children].forEach((b, i) => { let sp = b.firstChild; if (!sp || sp.nodeType !== 1) { b.textContent = ''; sp = document.createElement('span'); b.append(sp); } sp.textContent = words[i]; b.setAttribute('aria-checked', i === idx ? 'true' : 'false'); b.tabIndex = i === idx ? 0 : -1; });
    gate.setAttribute('aria-label', String(o.title)); field.name = String(o.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'choice'; field.value = words[idx] || '';
  }
  function place() {
    blocks.forEach((b, i) => {
      const nd = nodes[i], xs = [b.x0, b.x1, nd.x - SW * .8, nd.x + SW * .8], zs = [b.z0, b.z1, nd.z - SW * .8, nd.z + SW * .8];
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const x of xs) for (const z of zs) { const s = project(x, 0, z); x0 = Math.min(x0, s[0]); x1 = Math.max(x1, s[0]); y0 = Math.min(y0, s[1]); y1 = Math.max(y1, s[1]); }
      const px = 6, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Math.max(x1 - x0 + px * 2, 44), h = Math.max(y1 - y0 + px * 2, 44), sc = scaleAt((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2), el = gate.children[i], sp = el.firstChild;
      const a = project(b.x0, 0, b.z0), c = project(b.x1, 0, b.z1), bl = Math.min(a[0], c[0]), bt = Math.min(a[1], c[1]), bw = Math.abs(c[0] - a[0]), bh = Math.abs(c[1] - a[1]), bx = cx - w / 2, by = cy - h / 2;
      el.style.width = n1(w) + 'px'; el.style.height = n1(h) + 'px'; el.style.transform = 'translate(' + n1(bx) + 'px,' + n1(by) + 'px)'; el.style.fontSize = n1(Math.max(7, b.em * sc.sx)) + 'px';
      sp.style.left = n1(bl - bx) + 'px'; sp.style.top = n1(bt - by) + 'px'; sp.style.width = n1(Math.max(bw, 8)) + 'px'; sp.style.height = n1(Math.max(bh, 8)) + 'px';
    });
  }
  function carry() {
    const lv = leverAt(pos.u, pos.v, spin), s = project(lv.ball[0], lv.ball[1], lv.ball[2]), z = scaleAt(lv.ball[0], lv.ball[2]), d = Math.max(56, RB * 2.6 * z.sx);
    knob.style.width = knob.style.height = n1(d) + 'px'; knob.style.transform = 'translate(' + n1(s[0] - d / 2) + 'px,' + n1(s[1] - d / 2) + 'px)';
  }

  /* ---------- choosing, and the way the lever goes ---------- */
  function emit(i) {
    field.value = words[i]; field.dispatchEvent(new Event('input', { bubbles: true })); field.dispatchEvent(new Event('change', { bubbles: true }));
    root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail: { value: words[i], index: i, name: field.name } }));
    root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { at: i + 1 }, own: true } }));
  }
  function mark() { [...gate.children].forEach((b, i) => { b.setAttribute('aria-checked', i === idx ? 'true' : 'false'); b.tabIndex = i === idx ? 0 : -1; }); field.value = words[idx] || ''; }
  const mid = (p) => Math.abs(p.v) < .03;
  function mkRoute(p, t) {
    const pts = [{ u: p.u, v: p.v }], tu = cols[t.col];
    if (!mid(p)) { if (Math.abs(p.u - tu) < .03) pts.push({ u: tu, v: t.v }); else { pts.push({ u: p.u, v: 0 }, { u: tu, v: 0 }, { u: tu, v: t.v }); } }
    else { if (Math.abs(p.u - tu) > .03) pts.push({ u: tu, v: 0 }); pts.push({ u: tu, v: t.v }); }
    const segs = []; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], len = Math.hypot(b.u - a.u, b.v - a.v); if (len > .02) segs.push({ a, b, len, dur: .07 + .021 * len }); }
    return segs.length ? { segs, k: 0, t: 0 } : null;
  }
  function choose(i, how = {}) {
    i = clamp(i, 0, n - 1); const was = idx; idx = i; if (how.user || how.instant) want = i; mark();
    const nd = nodes[i];
    if (how.instant || still.matches) { route = null; pos = { u: nd.u, v: nd.v }; flip = 0; }
    else { route = mkRoute(pos, nd); }
    if (how.user && (i !== was || how.force)) emit(i);
    if (how.focus) gate.children[i].focus({ preventScroll: true });
    dirty = true; wake();
  }
  function arrive(speed, dx, dz) {
    if (still.matches) return;
    const s = clamp(speed / 36, .22, 1), l = Math.hypot(dx, dz) || 1;
    knock = { t: 0, a: .085 * s, dx: dx / l, dz: dz / l }; bounce = { t: 0, a: .2 * s, du: dx / l, dv: dz / l };
  }
  const ease = (t, last, only) => (only ? .5 * (t * t * (3 - 2 * t)) + .5 * Math.pow(t, 2.2) : last ? Math.pow(t, 2.3) : .5 - .5 * Math.cos(Math.PI * t));
  const easeD = (t, last, only) => (only ? .5 * (6 * t * (1 - t)) + .5 * 2.2 * Math.pow(t, 1.2) : last ? 2.3 * Math.pow(t, 1.3) : .5 * Math.PI * Math.sin(Math.PI * t));
  function advance(dt) {
    const r = route; if (!r) return;
    const s = r.segs[r.k], last = r.k === r.segs.length - 1, only = r.segs.length === 1;
    r.t += dt / s.dur; const t = Math.min(1, r.t), e = ease(t, last, only), a = s.a, b = s.b, pu = pos.u, pv = pos.v;
    pos = { u: a.u + (b.u - a.u) * e, v: a.v + (b.v - a.v) * e }; spin += ((pos.u - pu) - (pos.v - pv) * .7) * .32; flip = 0;
    if (r.t >= 1) {
      const sp = easeD(1, last, only) * s.len / s.dur, dx = b.u - a.u, dv = b.v - a.v;
      if (last) { route = null; pos = { u: b.u, v: b.v }; const x = toPlate(dx, dv); arrive(sp, x[0], x[1]); }
      else { r.k++; r.t = 0; }
    }
  }
  /* dragging: only along the slots */
  function constrain(p, qd, dt) {
    const f = 1 - Math.exp(-dt * 30), vmaxOf = (c) => (lone && c === nc - 1 ? 0 : hl);
    let u = p.u, v = p.v, c = 0; for (let k = 1; k < nc; k++) if (Math.abs(cols[k] - u) < Math.abs(cols[c] - u)) c = k;
    if (Math.abs(v) > .015) { u = cols[c]; v += (clamp(qd.v, -hl, vmaxOf(c)) - v) * f; if (Math.abs(v) <= .015 && Math.abs(qd.v) < .3) v = 0; }
    else {
      const atCol = Math.abs(u - cols[c]) < .06, dv = qd.v, du = qd.u - u;
      const wantV = atCol && Math.abs(dv) > .08 && (Math.abs(dv) > Math.abs(du) || nc === 1) && (dv < 0 || vmaxOf(c) > 0);
      if (wantV) { u = cols[c]; v += (clamp(dv, -hl, vmaxOf(c)) - v) * f; }
      else if (nc > 1) { const tu = clamp(qd.u, cols[0], cols[nc - 1]); let nu = u + (tu - u) * f; for (let k = 0; k < nc; k++) if ((u - cols[k]) * (nu - cols[k]) < 0) { nu = cols[k]; break; } u = nu; v = 0; }
      else v = 0;
    }
    return { u, v };
  }
  function follow(dt) {
    if (!drag || !drag.q) return;
    const a = pos, b = constrain(a, drag.q, dt); lastDu = b.u - a.u || lastDu * .9; if (Math.abs(b.v - a.v) > 1e-4) lastDv = b.v - a.v;
    spin += ((b.u - a.u) - (b.v - a.v) * .7) * .32; const sp = Math.hypot(b.u - a.u, b.v - a.v) / Math.max(dt, .001); pos = b;
    let nd = 1e9; for (const x of nodes) nd = Math.min(nd, Math.hypot(x.u - b.u, x.v - b.v));
    if (nd < .04) { if (!stopped && sp > 6) { const x = toPlate(lastDu, lastDv); arrive(sp * .8, x[0], x[1]); } stopped = true; } else if (nd > .4) stopped = false;
  }
  function nearest() {
    let c = 0; const bu = pos.u + lastDu * 3; for (let k = 1; k < nc; k++) if (Math.abs(cols[k] - bu) < Math.abs(cols[c] - bu)) c = k;
    let row = Math.abs(pos.v) > hl * .12 ? (pos.v > 0 ? 1 : 0) : (lastDv > 0 ? 1 : lastDv < 0 ? 0 : nodes[idx] ? nodes[idx].row : 0);
    let i = c * 2 + row; if (i >= n) i = c * 2; return Math.min(i, n - 1);
  }
  function planeAt(e, y) { const r = root.getBoundingClientRect(); return unproject((e.clientX - r.left) * (W / (r.width || W)), (e.clientY - r.top) * (H / (r.height || H)), y); }
  const lift = (e) => {
    const g = planeAt(e, HB), x = (g[0] + drag.ox) / K, z = (g[1] + drag.oz) / K; drag.q = trans ? { u: z, v: x } : { u: x, v: z }; wake();
  };
  knob.addEventListener('pointerdown', (e) => {
    if (e.button || !ready) return; e.preventDefault(); try { knob.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
    const lv = leverAt(pos.u, pos.v, spin), g = planeAt(e, HB); route = null; lastDu = 0; lastDv = 0;
    drag = { id: e.pointerId, ox: lv.ball[0] - g[0], oz: lv.ball[2] - g[1], q: { u: pos.u, v: pos.v } }; stopped = true; wasDown = performance.now(); wake();
  });
  knob.addEventListener('pointermove', (e) => { if (drag && e.pointerId === drag.id) { lift(e); wasDown = performance.now(); } });
  const drop = (e) => { if (!drag || e.pointerId !== drag.id) return; drag = null; wasDown = performance.now(); choose(nearest(), { user: true }); };
  knob.addEventListener('pointerup', drop); knob.addEventListener('pointercancel', drop); knob.addEventListener('lostpointercapture', drop);
  gate.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); choose(e.key === 'Home' ? 0 : n - 1, { user: true, focus: true }); return; }
    if (!d) return; e.preventDefault();
    const cu = nodes[idx]; let best = -1, bs = 1e9;
    for (const nd of nodes) { if (nd.i === idx) continue; const dx = nd.x - cu.x, dz = nd.z - cu.z, along = dx * d[0] + dz * d[1], side = Math.abs(dx * d[1]) + Math.abs(dz * d[0]); if (along > .5 && along + side * 3 < bs) { bs = along + side * 3; best = nd.i; } }
    if (best >= 0) choose(best, { user: true, focus: true });
  });

  /* ---------- drawing ---------- */
  function prog(vs, fs) {
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) { root.setAttribute('data-glerr', String(gl.getShaderInfoLog(h)).slice(0, 600)); return null; } return h; };
    const a = mk(gl.VERTEX_SHADER, vs), b = mk(gl.FRAGMENT_SHADER, fs); if (!a || !b) return null;
    const p = gl.createProgram(); gl.attachShader(p, a); gl.attachShader(p, b); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { root.setAttribute('data-glerr', String(gl.getProgramInfoLog(p)).slice(0, 300)); return null; } return p;
  }
  function initGL() {
    gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) { nogl = true; root.setAttribute('data-nogl', ''); return; }
    const VS = '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }';
    A = prog(VS, FRAG); B = prog(VS, RESOLVE);
    if (!A || !B) { nogl = true; root.setAttribute('data-nogl', ''); return; }
    hdr = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    gl.bindVertexArray(gl.createVertexArray()); engTex = null; accTex = null; accFbo = null; cw = ch = 0; progs.clear();
  }
  function size(scale) {
    const cap = Math.min(dpr, 2, Math.sqrt(2.3e6 / (W * H))), w = Math.max(2, Math.round(W * cap * scale)), h = Math.max(2, Math.round(H * cap * scale));
    if (cv.width !== w || cv.height !== h) {
      cv.width = w; cv.height = h; cw = w; ch = h;
      if (hdr && scale > .99) {
        if (accTex) gl.deleteTexture(accTex); if (accFbo) gl.deleteFramebuffer(accFbo);
        accTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, accTex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        accFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, accFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, accTex, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) hdr = false; gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      }
    }
  }
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  function uniforms(spp, tone, jit, shN) {
    const p = A;
    let ju = 0, jv = 0; if (bounce) { const e = bounce.a * Math.exp(-bounce.t * 19) * Math.abs(Math.sin(bounce.t * 42)); ju = -bounce.du * e; jv = -bounce.dv * e; }
    const lv2 = leverAt(pos.u + ju, pos.v + jv, spin);
    let jx = 0, jz = 0; if (knock) { const e = knock.a * Math.exp(-knock.t * 26) * Math.cos(knock.t * 88); jx = knock.dx * e; jz = knock.dz * e; }
    gl.useProgram(p);
    const f3 = (k, v) => gl.uniform3f(loc(p, k), v[0], v[1], v[2]), f1 = (k, v) => gl.uniform1f(loc(p, k), v), i1 = (k, v) => gl.uniform1i(loc(p, k), v);
    gl.uniform2f(loc(p, 'R'), cv.width, cv.height); f3('camO', [cam.pos[0] + jx, cam.pos[1], cam.pos[2] + jz]); f3('camR', cam.right); f3('camU', cam.up); f3('camF', cam.fwd); f1('tanH', TAN);
    gl.uniform2f(loc(p, 'jit'), jit[0], jit[1]); i1('spp', spp); i1('tone', tone); i1('shN', shN); f1('expo', .2);
    i1('nCols', nc); i1('lone', lone); i1('trans', trans); f1('pitch', P); f1('hl', hl);
    f3('ballC', lv2.ball); f3('pivot', lv2.pivot); gl.uniformMatrix3fv(loc(p, 'ballM'), false, lv2.m);
    gl.uniform2f(loc(p, 'scw0'), screws[0][0] + jx, screws[0][1] + jz); gl.uniform2f(loc(p, 'scw1'), screws[1][0] + jx, screws[1][1] + jz);
    gl.uniform4f(loc(p, 'texR'), region.x0, region.z0, region.x1, region.z1); gl.uniform2f(loc(p, 'eoff'), 2 / eng.tw, 2 / eng.th); f1('texW', 1 / eng.sc);
    f3('plateC', plate); f3('paintC', paint);
    const fin = o.finish === 'Bead-blasted' ? [.66, .02, .3, 0] : o.finish === 'Polished' ? [.22, .07, .01, 1] : [.40, .05, .035, 0];
    f1('rough', fin[0]); f1('arcA', fin[1]); f1('blast', fin[2]); f1('polish', fin[3]); gl.uniform2f(loc(p, 'kL'), -.6632, (90 - o.slant) * Math.PI / 180 + .06);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, engTex); i1('eng', 0);
  }
  function drawMove() {
    size(mscale); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.BLEND);
    uniforms(1, 1, [.5, .5], 9); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function pass() {
    const k = restN + 1; uniforms(1, 0, [halton(k, 2), halton(k, 3)], 22);
    gl.bindFramebuffer(gl.FRAMEBUFFER, accFbo); gl.viewport(0, 0, cv.width, cv.height);
    if (restN === 0) { gl.disable(gl.BLEND); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.BLEND); restN++;
  }
  function resolve() {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(B);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, accTex); gl.uniform1i(loc(B, 'acc'), 0); gl.uniform1f(loc(B, 'invN'), 1 / restN); gl.uniform1f(loc(B, 'expo'), .2); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const TARGET = 12, sync = new Float32Array(4);
  /** A clean picture at rest: passes with a shifted sample in each, as many as fit into a few milliseconds per frame, resolved after each frame. */
  function refine() {
    if (!restOn) { restOn = true; restN = 0; restT0 = performance.now(); size(1); }
    const t0 = performance.now();
    if (!hdr || !accFbo) { uniforms(8, 1, [.5, .5], 22); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.BLEND); gl.drawArrays(gl.TRIANGLES, 0, 3); restN = TARGET; return; }
    do { pass(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, sync); } while (restN < TARGET && performance.now() - t0 < 9 && performance.now() - restT0 < 160);
    resolve();
  }
  const restDone = () => restN >= TARGET || performance.now() - restT0 > 190;

  /* ---------- the loop: only while something moves ---------- */
  function physics(dt) {
    let live = false;
    if (drag) { follow(dt); live = true; } else if (route) { advance(dt); live = true; }
    if (knock) { knock.t += dt; if (knock.t > .22) knock = null; else live = true; }
    if (bounce) { bounce.t += dt; if (bounce.t > .2) bounce = null; else live = true; }
    return live;
  }
  function frame(ms) {
    beat = 0; if (gone || !near || !ready || !gl) return;
    const dt = Math.min(.05, Math.max(0, ms - last) / 1000 || .016); last = ms; avg += (dt * 1000 - avg) * .15;
    if (still.matches) { drag ? follow(dt) : 0; route = null; knock = bounce = null; if (!drag) pos = { u: nodes[idx].u, v: nodes[idx].v }; }
    const live = still.matches ? !!drag : physics(dt);
    carry();
    if (live) {
      if (avg > 22) mscale = Math.max(.34, mscale * .9); else if (avg < 14.5) mscale = Math.min(1, mscale * 1.05);
      restOn = false; drawMove(); lastMode = 'move'; beat = requestAnimationFrame(frame); return;
    }
    if (lastMode === 'move' || dirty || restOn) {
      if (dirty || lastMode === 'move') { restOn = false; dirty = false; } lastMode = 'rest'; refine();
      if (!restDone()) beat = requestAnimationFrame(frame); else { restOn = false; lastMode = 'done'; }
    }
  }
  function wake() { if (!beat && near && ready && !gone) { last = performance.now(); beat = requestAnimationFrame(frame); } }

  /* ---------- setting up ---------- */
  function relayout() {
    if (!W || !H) return; colours(); layout(); build(); if (gl) engrave(); place();
    if (!route && !drag) pos = { u: nodes[idx].u, v: nodes[idx].v }; carry(); dirty = true; lastMode = ''; restOn = false; wake();
  }
  const sizer = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; dpr = devicePixelRatio || 1; if (ready) relayout(); });
  const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { dirty = true; wake(); } else { cancelAnimationFrame(beat); beat = 0; } });
  const look = new MutationObserver(() => { if (ready && W) { colours(); dirty = true; restOn = false; lastMode = ''; wake(); } });
  const lose = (e) => { e.preventDefault(); cancelAnimationFrame(beat); beat = 0; ready = false; }, back = () => { initGL(); ready = !!gl; if (ready && W) relayout(); };
  cv.addEventListener('webglcontextlost', lose); cv.addEventListener('webglcontextrestored', back);
  const start = () => {
    if (gone) return; initGL(); want = clamp(Math.round(+o.at || 1) - 1, 0, 5); idx = want;
    const w0 = root.clientWidth, h0 = root.clientHeight; if (w0 && h0) { W = w0; H = h0; dpr = devicePixelRatio || 1; }
    ready = true; if (W) relayout();
    sizer.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
  };
  document.fonts.load('400 40px "Michroma"', 'SLOW FAST').then(start, start);
  return {
    update(v) {
      const was = { ...o }; o = { ...o, ...v };
      if (!ready) return;
      if (o.at !== was.at) want = clamp(Math.round(+o.at) - 1, 0, 5);
      if (o.words !== was.words || o.title !== was.title || o.slant !== was.slant) relayout();
      else if (o.at !== was.at) { route = null; choose(Math.min(want, n - 1), { instant: true }); }
      else { colours(); dirty = true; restOn = false; lastMode = ''; wake(); }
    },
    destroy() {
      gone = true; cancelAnimationFrame(beat); sizer.disconnect(); eye.disconnect(); look.disconnect(); cv.removeEventListener('webglcontextlost', lose); cv.removeEventListener('webglcontextrestored', back);
      gate.replaceChildren(); field.value = ''; root.removeAttribute('data-nogl'); root.removeAttribute('data-glerr');
      if (gl) { gl.getExtension('WEBGL_lose_context')?.loseContext(); gl = null; }
      cv.replaceWith(cv0);
    },
  };
}
