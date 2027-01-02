const FONT = '"Sometype Mono", monospace', TAU = Math.PI * 2;
const DEF = 'Rooms: Lake, Garden, Attic; Food: Breakfast, Evening; Weddings: Barn, Terrace, Prices; Arrival: By train, By car, By boat; Contact: E-mail, Telephone';
const VS = '#version 300 es' + String.fromCharCode(10) + 'void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }';
const FS = [
'#version 300 es',
'precision highp float; precision highp sampler2D;',
'uniform vec2 R, ATS; uniform float P, por, nCh, nGr;',
'uniform vec4 LA, LB, GL, GM, FR, TP, TK, TK2, TW, CD, FZ, LW, DG;',
'uniform vec4 CH[7], GR[7], PG[42];',
'uniform vec3 cBz, cCel, cInk, cRed;',
'uniform sampler2D AT;',
'out vec4 o;',
'float gz = 1., bl = 0.;',
'const vec3 Ld = vec3(-.5506, -.6007, .5807);',
'float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
'float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }',
'float fbm(vec2 p) { float a = 0., w = .5; for (int i = 0; i < 4; i++) { a += w * n2(p); p = p * 2.03 + 7.1; w *= .5; } return a; }',
'vec2 sw(vec2 p) { return por > .5 ? p.yx : p.xy; }',
'float seg(float x, float w, float aa) { return clamp((w * .5 + aa - abs(x)) / (2. * aa), 0., 1.); }',
'float spn(float d, float len, float aa) { return clamp((len - d) / (2. * aa) + .5, 0., 1.) * clamp(d / (2. * aa) + .5, 0., 1.); }',
'float lodS() { return max(0., log2(CD.w / (P * gz))); }',
'float atl(vec4 e, vec2 c, float ch, float lod) { if (c.x < 0. || c.y < 0. || c.x > e.y || c.y > ch) return 0.; return textureLod(AT, (e.zw + c * CD.w) / ATS, lod).r; }',
// engraving: x = black paint, y = red paint. uv = (u along the rule on the screen, v across)
'vec2 eng(vec2 uv, float soft) {',
'  float u = uv.x - TP.x + TP.y, v = uv.y, aa = mix(.55, 1.5, soft) + bl * .9, lod = lodS() + soft * 1.3 + bl * 1.7; vec2 r = vec2(0.);',
'  if (v >= LA.y && v < LA.z) {',
'    float txt = 0., n = floor(u / TK.w + .5), an = n * TK.w, dg = 1e4;',
'    for (int i = 0; i < 7; i++) { if (i >= int(nCh)) break; vec4 e = CH[i]; float ext = por > .5 ? CD.x : e.y, du = u - e.x;',
'      dg = min(dg, abs(an - e.x) - ext * .5);',
'      if (abs(du) < ext * .5) { float dv = v - TW.y; vec2 c = por > .5 ? vec2(e.y * .5 + dv, CD.x * .5 + du) : vec2(e.y * .5 + du, CD.x * .5 + dv); txt = max(txt, atl(e, c, CD.x, lod)); } }',
'    float m = mod(n, 10.), f = m < .5 ? 1. : (abs(m - 5.) < .5 ? .72 : .48), len = mix(TK.y * mix(.6, 1., f), TK.z * f, smoothstep(TK.w * 2., TK.w * 2. + FR.w * .11, dg));',
'    r.x = max(txt, seg(u - an, TW.x, aa) * spn(TK.x - v, len, aa));',
'  } else if (v >= LA.w && v < LB.x) {',
'    float t = u - TP.z, red = 0., blk = 0., n = floor(t / TK2.w + .5), an = n * TK2.w, dg = 1e4; int gi = -1;',
'    for (int g = 0; g < 7; g++) { if (g >= int(nGr)) break; if (t > GR[g].x - 40. && t < GR[g].y + 40.) gi = g; }',
'    if (gi >= 0) { vec4 G = GR[gi]; int f0 = int(G.z + .5), cnt = int(G.w + .5);',
'      for (int j = 0; j < 6; j++) { if (j >= cnt) break; vec4 e = PG[f0 + j]; float ext = por > .5 ? CD.y : e.y, du = t - e.x;',
'        dg = min(dg, abs(an - e.x) - ext * .5);',
'        if (abs(du) < ext * .5) { float dv = v - TW.z; vec2 c = por > .5 ? vec2(e.y * .5 + dv, CD.y * .5 + du) : vec2(e.y * .5 + du, CD.y * .5 + dv); float a = atl(e, c, CD.y, lod);',
'          if (TW.w > -.5 && f0 + j == int(TW.w + .5)) blk = max(blk, max(a, seg(c.y - (CD.y * .5 + FZ.y * .66), FZ.y * .075, aa) * step(abs(c.x - e.y * .5), e.y * .5 - FZ.y * .3))); else red = max(red, a); } } }',
'    float m = mod(n, 10.), f = m < .5 ? 1. : (abs(m - 5.) < .5 ? .72 : .48), len = mix(TK2.y * mix(.6, 1., f), TK2.z * f, smoothstep(TK2.w * 2., TK2.w * 2. + FR.w * .11, dg));',
'    r = vec2(max(blk, seg(t - an, TW.x, aa) * spn(TK2.x - v, len, aa)), red);',
'  } else if (v >= LB.y && v < LB.z) {',
'    float Pd = LW.y, uu = u - Pd * floor(u / Pd + .02), y = pow(10., uu / Pd);',
'    float s = y < 2. ? .02 : (y < 4. ? .05 : .1), k = floor(y / s + .5), yk = k * s, xk = Pd * log(yk) / 2.302585;',
'    float major = abs(yk - floor(yk + .5)) < .001 ? 1. : 0., hf = abs(yk * 2. - floor(yk * 2. + .5)) < .001 ? 1. : 0.;',
'    float len = major > .5 ? LW.w : (hf > .5 ? LW.w * .72 : LW.w * .46), tick = seg(uu - xk, TW.x, aa) * spn(v - LW.x, len, aa);',
'    float dd = floor(y + .5), dig = 0.;',
'    if (dd >= 1. && dd < 9.5) { float adv = DG.z, dx = uu - Pd * log(dd) / 2.302585; vec2 c = vec2(dx + adv * .5, v - LW.z + CD.z * .5); dig = atl(vec4(0., adv, DG.x + (dd - 1.) * adv * CD.w, DG.y), c, CD.z, lod); }',
'    r.x = max(tick, dig);',
'  }',
'  return r;',
'}',
'vec3 baize(vec2 p) {',
'  vec2 g = p / 2.5, f = fract(g); float cell = mod(floor(g.x) + floor(g.y), 2.), th = cell < .5 ? sin(f.y * 3.1416) : sin(f.x * 3.1416);',
'  float fuzz = n2(p * .9) * .5 + n2(p * 2.3 + 4.) * .5, nap = fbm(p / 7.), wipe = fbm(vec2(p.x / 140., p.y / 22.) + 3.);',
'  vec3 c = cBz * max(.2, .72 + .20 * th + .30 * (fuzz - .5) + .30 * (nap - .5) + .5 * (wipe - .5));',
'  vec2 cq = vec2(mod(p.x + 1500., 3400.) - 1500., p.y); float ch = (1. - smoothstep(.2, 1., length(vec2((cq.x - 210.) / 64., (cq.y - 7.) / 11.)))) * (.45 + .8 * fbm(p / 3.5)); c = mix(c, vec3(.16, .32, .46), clamp(ch, 0., 1.) * .8);',
'  return c;',
'}',
'vec3 wood(float u, float v) { float g = fbm(vec2(u * .014, v * .55)), g2 = n2(vec2(u * .004, v * .12)); float gl = n2(vec2(u * .006, v * 2.4)); return mix(vec3(.075, .012, .006), vec3(.27, .062, .028), clamp(g * 1.2 + g2 * .5 - .25, 0., 1.)) * (.7 + .6 * gl); }',
'float spots(vec2 q) { vec2 c = floor(q / 6.), f = fract(q / 6.); float h = h21(c), r = .5 + 1.3 * h21(c + 11.); vec2 ctr = vec2(h21(c + 3.), h21(c + 7.)) * .6 + .2; return step(.92, h) * (1. - smoothstep(r * .5, r, length((f - ctr) * 6.))); }',
'float scratch(float a, float v, float seed) {',
'  float lane = floor(v / 3.9 + seed * 7.), hh = h21(vec2(lane, seed)); if (hh < .9) return 0.;',
'  float per = 260. + hh * 900., ph = fract(a / per + hh * 7.3); float inside = step(ph, .12 + hh * .2);',
'  float dy = abs(fract(v / 3.9 + seed * 7.) - .5 - (h21(vec2(lane, seed + 3.)) - .5) * .5) * 3.9;',
'  return inside * (1. - smoothstep(.2, .75, dy)) * (.35 + .65 * h21(vec2(lane, seed + 9.)));',
'}',
'vec3 scene(vec2 p) {',
'  vec2 uv = sw(p); float u = uv.x - TP.x + TP.y, v = uv.y, Eg = LA.y - LA.x, ruleB = LB.w + Eg; bl = smoothstep(.6, 1.08, p.y / R.y);',
'  if (v < LA.x || v >= ruleB) { float d = v < LA.x ? LA.x - v : v - ruleB; float sh = v < LA.x ? .45 * exp(-d / 2.4) + .12 * exp(-d / 9.) : .72 * exp(-d / 3.4) + .30 * exp(-d / 15.) + .1 * exp(-d / 42.); return baize(vec2(u, v)) * (1. - clamp(sh, 0., .88)); }',
'  bool top = v < LA.y, bot = v >= LB.w, s1 = v >= LA.z && v < LA.w, s2 = v >= LB.x && v < LB.y;',
'  if (top || bot || s1 || s2) {',
'    float nv = 0., k = 0.; vec3 wd = wood(u, v);',
'    if (top) { float t = (v - LA.x) / Eg; nv = -.92 * cos(t * 1.5708); k = 1.; } else if (bot) { float t = (v - LB.w) / Eg; nv = .92 * sin(t * 1.5708); k = .8; }',
'    else { float a = s1 ? LA.z : LB.x, b = s1 ? LA.w : LB.y, t = (v - a) / (b - a); k = .07 + .16 * smoothstep(0., 1., t) * (s1 ? 1. : .8); nv = (t - .5) * .5; }',
'    vec3 n3 = normalize(vec3(sw(vec2(0., nv)), 1.)); float lit = max(dot(n3, Ld), 0.) / Ld.z;',
'    vec3 c = wd * (.16 + .84 * lit) * k * (.9 + .2 * n2(vec2(u, v) * .6));',
'    if (top || bot) { float Pn = 690., idx = floor((u + 120.) / Pn), cx = idx * Pn - 120. + Pn * (.25 + .5 * h21(vec2(idx, 3.))); float cy = top ? (LA.x + LA.y) * .5 : (LB.w + ruleB) * .5, rp = Eg * .36;',
'      vec2 d = vec2(u - cx, v - cy); float r = length(d), on = step(.32, h21(vec2(idx, 8.)));',
'      if (on > .5 && r < rp + .8) { float rr = r / rp, nz = sqrt(max(1. - rr * rr, .05)); vec3 nb = normalize(vec3(sw(d / rp * .8), nz)); float l2 = max(dot(nb, Ld), 0.) / Ld.z; vec3 brass = vec3(.60, .36, .08) * (.2 + .8 * l2) + pow(max(dot(nb, normalize(Ld + vec3(0., 0., 1.))), 0.), 24.) * .5; brass *= 1. - .5 * smoothstep(.78, 1.05, rr); c = mix(c, brass, 1. - smoothstep(rp - .3, rp + .8, r)); } }',
'    return c;',
'  }',
'  vec2 e0 = eng(uv, 0.), s0 = eng(uv, 1.); float h0 = max(s0.x, s0.y);',
'  vec2 q1 = eng(sw(p + vec2(1., 0.)), 1.), q2 = eng(sw(p + vec2(0., 1.)), 1.); float gx = max(q1.x, q1.y) - h0, gy = max(q2.x, q2.y) - h0;',
'  bool tg = v >= LA.w && v < LB.x; float za = tg ? LA.w : (v < LA.z ? LA.y : LB.y), zb = tg ? LB.x : (v < LA.z ? LA.z : LB.z);',
'  float cw = max(1.7, FR.w * .0028), nvc = -.95 * clamp(1. - (v - za) / cw, 0., 1.) + .95 * clamp(1. - (zb - v) / cw, 0., 1.);',
'  vec3 nn = vec3(2.1 * gx, 2.1 * gy, 1.); nn.xy += sw(vec2(0., nvc)); nn.xy += (vec2(n2(p * .33), n2(p * .33 + 9.)) - .5) * .05; nn = normalize(nn);',
'  float lit = max(dot(nn, Ld), 0.) / Ld.z;',
'  float a = tg ? u - TP.z : u; vec3 cel = cCel * (tg ? vec3(1., .985, .93) : vec3(1.)); float age = fbm(vec2(a, v) / 120.); cel *= .93 + .12 * age; cel *= mix(vec3(1.), vec3(1., .91, .70), smoothstep(.42, .8, fbm(vec2(a, v) / 310. + 11.)) * .7); cel = mix(cel, cel * vec3(.74, .56, .36), spots(vec2(a, v)) * .75); cel *= mix(.9, 1., smoothstep(0., .05 * FR.w, min(v - za, zb - v)));',
'  float wf = fbm(vec2(a, v) / 34.) * .85 + n2(vec2(a, v) / 2.6) * .4, thr = 1.2 - .7 * TP.w, keep = 1. - smoothstep(thr, thr + .07, wf);',
'  vec2 eP = eng(sw(p + vec2(.34, -.22) * max(1., FR.w / 810.)), 0.); float cg = max(e0.x, e0.y);',
'  vec3 alb = mix(cel, cel * vec3(.60, .54, .42), cg * .55); alb = mix(alb, cInk * (.85 + .3 * n2(p * 1.9)), eP.x * keep); alb = mix(alb, cRed * (.85 + .3 * n2(p * 2.1 + 5.)), eP.y * keep);',
'  vec3 c = alb * (.2 + .8 * lit) * (1. - .12 * h0);',
'  float paint = clamp((eP.x + eP.y) * keep, 0., 1.); c += pow(max(dot(nn, normalize(Ld + vec3(0., 0., 1.))), 0.), 40.) * (.05 + .25 * paint);',
'  float sc = scratch(a, v, tg ? 1. : 2.) * (tg ? 1. : .5) + scratch(a * .7 + 300., v + 1.7, 5.) * .4; c += sc * .11 * (1. - paint * .8);',
'  c -= step(.9978, h21(floor(vec2(a, v) * 1.6))) * .2; float rt = p.x / R.x * .9 + p.y / R.y * .44; float sheen = smoothstep(.16, .26, rt) * (1. - smoothstep(.42, .56, rt)) * smoothstep(1.1, .1, p.y / R.y + .3); c += sheen * .075;',
'  return max(c, 0.);',
'}',
'float frameCov(vec2 uv) {',
'  float du = abs(uv.x - GL.x), v = uv.y, rc = FR.w * .012; vec2 qq = vec2(du - (GL.y + FR.x) + rc, abs(v - (FR.y + FR.z) * .5) - (FR.z - FR.y) * .5 + rc); float dO = length(max(qq, 0.)) + min(max(qq.x, qq.y), 0.) - rc, dI = max(du - GL.y, max(GL.z - v, v - GL.w));',
'  float dv = por > .5 ? abs(v - GM.w) - FR.x * .4 : 1e3; dI = max(dI, -dv);',
'  return clamp(.5 - dO, 0., 1.) * clamp(dI + .5, 0., 1.);',
'}',
'vec3 frameCol(vec2 uv) {',
'  float du = uv.x - GL.x, v = uv.y, sd = du < 0. ? -1. : 1., au = abs(du), wu = FR.x, wt = GL.z - FR.y, wb = FR.z - GL.w;',
'  float tu = (au - GL.y) / wu, tt = (GL.z - v) / wt, tb = (v - GL.w) / wb, dvv = por > .5 ? 1. - abs(v - GM.w) / (FR.x * .4) : -1.;',
'  float m = max(max(tu, tt), max(tb, dvv)); float x = clamp(m, 0., 1.) * 2. - 1., pr = sign(x) * pow(abs(x), 1.8) * 1.1; if (m == dvv) pr = (1. - abs(x)) * 0. + sign(v - GM.w) * 0.;',
'  vec2 nn = vec2(0.); float g;',
'  if (m == tu) { nn = vec2(sd * pr, 0.); g = n2(vec2(du * 2.7, v * .05)); } else if (m == tt) { nn = vec2(0., -pr); g = n2(vec2(uv.x * .05, v * 2.7)); } else if (m == tb) { nn = vec2(0., pr); g = n2(vec2(uv.x * .05, v * 2.7)); } else { float q = (v - GM.w) / (FR.x * .4); nn = vec2(0., sign(q) * pow(abs(q), 2.2) * .9); g = n2(vec2(uv.x * .05, v * 2.7)); }',
'  vec3 n3 = normalize(vec3(sw(nn) + (g - .5) * .06, 1.)); float lit = max(dot(n3, Ld), 0.) / Ld.z;',
'  vec3 rf = reflect(vec3(0., 0., -1.), n3); float along = m == tu ? v : uv.x, vr = fbm(vec2(along * .011, m * 2.));',
'  float env = (mix(.10, .95, smoothstep(-.35, .45, -rf.y)) + .7 * smoothstep(.35, .8, -rf.y - rf.x * .5)) * (.72 + .55 * vr);',
'  float ex = abs(x), edge = smoothstep(.55, 1., ex); vec3 nick = vec3(.60, .62, .62) * (.10 + .52 * env + .22 * lit) * (.92 + .16 * g) * (1. - .5 * edge * edge); nick += cBz * .09 * smoothstep(0., .6, rf.y); nick += pow(max(dot(n3, normalize(Ld + vec3(0., 0., 1.))), 0.), 36.) * .7;',
'  float rs = wt * .30;',
'  for (int k = 0; k < 4; k++) { float sx = mod(float(k), 2.) < .5 ? -1. : 1.; vec2 c = vec2(GL.x + sx * GL.y * .76, k < 2 ? (FR.y + GL.z) * .5 : (GL.w + FR.z) * .5); vec2 d = uv - c; float r = length(d);',
'    if (r < rs + .8) { float rr = r / rs, nz = sqrt(max(1. - rr * rr, .04)); vec3 ns = normalize(vec3(sw(d) / rs * .75, nz)); float l2 = max(dot(ns, Ld), 0.) / Ld.z; float ang = h21(c * .37) * 3.1416; float al = dot(d, vec2(cos(ang), sin(ang))), ac = dot(d, vec2(-sin(ang), cos(ang)));',
'      vec3 sc = vec3(.62, .64, .64) * (.14 + .6 * l2) + pow(max(dot(ns, normalize(Ld + vec3(0., 0., 1.))), 0.), 30.) * .6; sc *= 1. - .85 * (1. - smoothstep(rs * .08, rs * .16, abs(ac))) * step(abs(al), rs * .88); sc *= 1. - .55 * smoothstep(.8, 1.02, rr);',
'      nick = mix(nick, sc, 1. - smoothstep(rs - .2, rs + .8, r)); } }',
'  return nick;',
'}',
'void main() {',
'  vec2 p0 = vec2(gl_FragCoord.x, R.y * P - gl_FragCoord.y) / P, d0 = p0 - R * .5; float ct = cos(FZ.w), st = sin(FZ.w);',
'  vec2 p = R * .5 + vec2(d0.x * ct + d0.y * st, -d0.x * st + d0.y * ct), uv = sw(p); float du = uv.x - GL.x, v = uv.y;',
'  bool div = por > .5 && abs(v - GM.w) < FR.x * .4;',
'  bool win = abs(du) < GL.y && v > GL.z && v < GL.w && !div;',
'  vec2 pm = p;',
'  if (win) { float rn = du / GL.y, mg = GM.x, cv = (por > .5 && v > GM.w) ? GM.z : GM.y; vec2 c = vec2(GL.x, cv), r = uv - c; float br = 1. + .1 * rn * rn; pm = sw(c + vec2(r.x * br, r.y) / mg); gz = mg / br; }',
'  if (win) { vec2 sh = sw(vec2(FR.w * -.012 * (GM.x - 1.), FR.w * .008 * (GM.x - 1.))); pm += sh; }',
'  vec3 col = scene(pm);',
'  vec2 so = sw(vec2(.0078, .0105) * FR.w); float shw = frameCov(uv - sw(vec2(.0078, .0105) * FR.w)), self = frameCov(uv);',
'  col *= 1. - .62 * shw * (1. - self);',
'  if (self > .003) col = mix(col, frameCol(uv), self);',
'  if (win) {',
'    float lo = por > .5 && v > GM.w ? GM.w + FR.x * .4 : GL.z, hi = por > .5 && v <= GM.w ? GM.w - FR.x * .4 : GL.w;',
'    float dl = du + GL.y, dr = GL.y - du, dt = v - lo, db = hi - v, bw = .004 * FR.w + 1.5;',
'    float bright = smoothstep(bw, 0., min(dl, dt)), dark = smoothstep(bw, 0., min(dr, db)); col = col * (1. - .32 * dark) + .24 * bright;',
'    float line1 = 1. - smoothstep(0., 1.1, min(dl, dt)); col += .16 * line1;',
'    float rt = p.x / R.x * .8 + p.y / R.y * .5; col += .06 * smoothstep(.40, .44, rt) * (1. - smoothstep(.49, .55, rt)) + .03 * smoothstep(.60, .62, rt) * (1. - smoothstep(.64, .67, rt)); col *= 1. - .14 * smoothstep(.75, 1., abs(du) / GL.y);',
'    col *= vec3(.985, .992, .988); col += step(.9984, h21(floor(p * .8 + 3.))) * .12;',
'    float hl = seg(du, 1.25, .7); col = mix(col, vec3(.02, .015, .012), hl * .9); col += .12 * seg(du - 1.7, .8, .6);',
'  }',
'  float il = mix(.30, 1.18, smoothstep(1.0, .05, length((p0 - R * vec2(.24, .10)) / R.x))); col *= il;',
'  vec2 q = (p0 - R * .5) / length(R) * 2.; col *= 1. - .42 * pow(length(q), 2.4);',
'  col = pow(clamp(col, 0., 1.), vec3(1. / 2.2)); col += (h21(p0 * P * 1.3 + 7.) - .5) * .028;',
'  o = vec4(col, 1.);',
'}',
].join(String.fromCharCode(10));

const slug = (s) => s.toLowerCase().split('').map((ch) => ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') ? ch : '-')).join('').split('-').filter(Boolean).join('-');
const clip = (s, n) => { const a = Array.from(String(s).trim()); return a.length > n ? a.slice(0, n - 1).join('').trimEnd() + '\u2026' : a.join(''); };
const lum = (c) => { const f = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const lin = (c) => c.map((v) => Math.pow(v / 255, 2.2));
/* An address from the visitor: only a place on this page or an address, never a script or a data: address. */
const safe = (h) => { const t = String(h || '').trim(), l = t.toLowerCase(); if (!t || l.startsWith('javascript') || l.startsWith('data:') || l.startsWith('vbscript')) return ''; return t; };
function parse(text) {
  const t = String(text ?? ''), colon = t.indexOf(':') >= 0, out = [];
  for (const c of t.split(colon ? ';' : /[;,]/)) {
    const i = colon ? c.indexOf(':') : -1, name = clip(i >= 0 ? c.slice(0, i) : c, 26); if (!name) continue;
    const pages = i < 0 ? [] : c.slice(i + 1).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6).map((s) => { const k = s.indexOf('|'); return { name: clip(k >= 0 ? s.slice(0, k) : s, 24), href: safe(k >= 0 ? s.slice(k + 1) : '') }; }).filter((p) => p.name);
    out.push({ name, pages }); if (out.length >= 7) break;
  }
  for (const c of out) for (const p of c.pages) if (!p.href) p.href = '#' + slug(c.name) + '/' + slug(p.name);
  return out;
}

export function mount(root, options = {}) {
  let o = { chapters: DEF, wear: 45, magnify: 130, friction: 4, ...options };
  const q = (k) => root.querySelector('.mt-slide-rule__' + k), cv0 = root.querySelector('canvas'), cv = cv0.cloneNode(), menu = q('rows'), glassEl = q('glass'), closeEl = q('close'), say = q('say'), flat = q('flat');
  cv0.replaceWith(cv);
  const still = matchMedia('(prefers-reduced-motion: reduce)'), pen = document.createElement('canvas').getContext('2d'), probe = document.createElement('canvas'); probe.width = probe.height = 1; const pc = probe.getContext('2d', { willReadFrequently: true });
  let gl = null, prog = null, tex = null, W = 0, H = 0, dpr = 1, gone = false, near = true, beat = 0, last = 0, ready = false, S = null, atlasKey = '', started = false;
  let chap = [], chEls = [], pgEls = [], cur = 0, tgt = null, x = 0, vx = 0, cam = 0, tng = 0, tv = 0, ts = 0, j = 0, jv = 0, tj = 0, tjv = 0, chosen = [-1, -1], drag = null, swallow = false, wheelAcc = 0, wheelAt = 0, paletteKey = '', pal = null;
  const loc = {}, U = (n) => (loc[n] ??= gl.getUniformLocation(prog, n)), f4 = (n, a, b, c, d) => gl.uniform4f(U(n), a, b, c, d);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), px = (v) => v.toFixed(2) + 'px';
  const rgb = (css) => { pc.clearRect(0, 0, 1, 1); pc.fillStyle = '#000'; pc.fillStyle = css; pc.fillRect(0, 0, 1, 1); const d = pc.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const look = document.createElement('i'); look.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden';
  const colours = () => { root.append(look); const get = (c) => { look.style.color = c; return rgb(getComputedStyle(look).color); }; const ground = get('var(--ground)'), cel = get('var(--cel)'), red = get('var(--signal)'); look.remove(); const dark = lum(cel) > .2, ink = dark ? [23, 19, 15] : [240, 232, 208]; pal = { ground: lin(ground), cel: lin(cel), red: lin(red), ink: lin(ink) }; };
  const mag = () => { const m = clamp(+o.magnify || 130, 100, 200) / 100; return S && S.por ? 1 + (m - 1) * .6 : m; };

  /* ---------------------------------------------------------------- layout */
  const wem = (s, w) => { pen.font = w + ' 100px ' + FONT; return pen.measureText(s).width / 100; };
  function layout() {
    const por = H > W * 1.1, Uu = por ? W : H, L = por ? H : W, n = chap.length;
    const f = por ? { edgeA: .035, faceA: .055, stockB: .56, tongA: .568, tongB: .94, lowA: .948, lowB: .948, faceB: .948, barTop: .014, barBot: .985, winTop: .05, winBot: .95 } : { edgeA: .05, faceA: .07, stockB: .47, tongA: .479, tongB: .762, lowA: .771, lowB: .93, faceB: .93, barTop: .04, barBot: .96, winTop: .078, winBot: .922 };
    const v = {}; for (const k in f) v[k] = f[k] * Uu;
    const g = { por, U: Uu, L, v, fw: Math.max(7, .016 * Uu), X0: por ? .4 * L : .38 * L, tilt: por ? .0105 : .0122 };
    g.gHalf = por ? .235 * Uu : clamp(.29 * L, 70, .42 * L);
    const refMag = por ? 1.18 : 1.25;
    if (por) { g.split = (v.stockB + v.tongA) / 2; g.dw = .02 * Uu; g.cVa = (v.winTop + g.split - g.dw / 2) / 2; g.cVb = (g.split + g.dw / 2 + v.winBot) / 2; g.paneA = g.split - g.dw / 2 - v.winTop; g.paneB = v.winBot - g.split - g.dw / 2; } else { g.split = 1e5; g.dw = 0; g.cVa = .29 * Uu; g.cVb = .29 * Uu; g.paneA = g.paneB = v.winBot - v.winTop; }
    /* typeface sizes */
    const emL = Math.max(1, ...chap.map((c) => wem(c.name, 600))), pagesEm = chap.map((c) => c.pages.map((p) => wem(p.name, 600) + .5)), emP = Math.max(1, ...pagesEm.flat());
    let fsL, fsP; const q2 = (a) => Math.max(10, Math.floor(a / 2) * 2);
    if (!por) { const fit = Math.min(2 * g.gHalf / refMag - .03 * Uu, .8 * L); fsL = q2(Math.min(.178 * Uu, fit / (emL + .5)));
      const span = Math.max(1, ...pagesEm.map((a) => a.reduce((s, b) => s + b, 0) + Math.max(0, a.length - 1) * .9)); fsP = q2(Math.min(.088 * Uu, (2 * g.gHalf / refMag * .93) / span)); }
    else { fsL = q2(Math.min(.115 * Uu, (g.paneA / refMag - .05 * Uu) / (emL + .5))); fsP = q2(Math.min(.072 * Uu, (g.paneB / refMag - .04 * Uu) / (emP + .2))); }
    g.fsL = fsL; g.fsP = fsP; g.fsD = Math.max(9, Math.round(.05 * Uu)); g.emL = emL;
    g.hL = fsL * 1.5; g.hP = fsP * 1.5; g.hD = g.fsD * 1.5;
    g.labV = por ? (v.faceA + v.stockB - .03 * Uu) / 2 : .29 * Uu; g.pagV = por ? (v.tongA + v.tongB) / 2 - .006 * Uu : .605 * Uu;
    g.tick = Math.max(6.5, Uu * .017); g.tw = Math.max(1.2, Uu * .0021);
    g.tk1 = [v.stockB - .015 * Uu, por ? 0 : .04 * Uu, por ? .2 * Uu : .3 * Uu]; g.tk2 = [v.tongB - .015 * Uu, por ? 0 : .035 * Uu, por ? .12 * Uu : .19 * Uu];
    g.lw = [v.lowA + .012 * Uu, 1.8 * Uu, v.lowA + .012 * Uu + .05 * Uu + .048 * Uu, .05 * Uu];
    /* chapters along the rule */
    const gapL = por ? Math.max(.19 * Uu, .9 * g.hL) : Math.max(.2 * L, 1.6 * fsL); g.uc = []; g.ext = []; let pos = 0;
    chap.forEach((c, i) => { const w = wem(c.name, 600) * fsL + .5 * fsL; c.w = w; const e = por ? g.hL : w; g.ext.push(e); if (i) pos += g.ext[i - 1] / 2 + gapL + e / 2; g.uc.push(pos); }); g.gapL = gapL;
    /* pages on the tongue, group by group */
    const gapP = Math.max(.9 * fsP, .02 * L), pitchP = Math.max(46, g.hP + 14); g.groups = []; let maxSpan = 0;
    chap.forEach((c) => { let span = 0; const cells = c.pages.map((p) => { const w = wem(p.name, 600) * fsP + .5 * fsP; p.w = w; const e = por ? g.hP : w; return e; }); cells.forEach((e, k) => { span += (por ? pitchP : e) + (k ? (por ? 0 : gapP) : 0); }); c.span = span; c.cells = cells; maxSpan = Math.max(maxSpan, span); });
    const Gp = por ? maxSpan + Math.max(g.X0, L - g.X0) + .1 * L : maxSpan + Math.max(g.X0, L - g.X0) + .1 * L; g.Gp = Gp; g.us = [];
    chap.forEach((c, i) => { const mid = i * Gp, start = mid - c.span / 2; let t = start; c.tc = c.cells.map((e, k) => { const step = por ? pitchP : e; const cpos = t + step / 2; t += step + (por ? 0 : gapP); return cpos; }); g.groups.push({ a: start, b: start + c.span }); g.us.push(g.uc[i] - mid); });
    g.gapP = gapP; g.pitchP = pitchP; return g;
  }

  /* ---------------------------------------------------------------- atlas: the engraving, drawn flat */
  function atlas() {
    const g = S, items = [], key = [chap.map((c) => c.name + ':' + c.pages.map((p) => p.name).join(',')).join(';'), g.fsL, g.fsP, g.fsD].join('|');
    if (key + '|' + dpr === atlasKey && tex) return; atlasKey = key + '|' + dpr;
    chap.forEach((c, i) => items.push({ t: c.name, fs: g.fsL, w: c.w, h: g.hL, k: ['c', i] }));
    chap.forEach((c, i) => c.pages.forEach((p, k) => items.push({ t: p.name, fs: g.fsP, w: p.w, h: g.hP, k: ['p', i, k] })));
    const adv = g.fsD * .9; items.push({ t: '123456789', fs: g.fsD, w: adv * 9, h: g.hD, k: ['d', 1], dig: adv });
    const maxT = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE)), AW = Math.min(4096, maxT); let area = 0; for (const it of items) area += (it.w + 6) * (it.h + 6);
    let sc = clamp(Math.min(Math.max(dpr, 1.5) * 1.25, 3), 1, 3); sc = Math.min(sc, Math.sqrt(5e6 / (area * 1.3)));
    let AH = 0; for (let tries = 0; tries < 6; tries++) { let cx = 0, cy = 0, rowH = 0; for (const it of items) { const w = Math.ceil(it.w * sc) + 8, h = Math.ceil(it.h * sc) + 8; if (cx + w > AW) { cx = 0; cy += rowH; rowH = 0; } it.ax = cx + 4; it.ay = cy + 4; cx += w; rowH = Math.max(rowH, h); } AH = cy + rowH; if (AH <= maxT && items.every((it) => it.w * sc + 8 <= AW)) break; sc *= .8; }
    const ac = document.createElement('canvas'); ac.width = AW; ac.height = Math.max(8, AH); const c2 = ac.getContext('2d'); c2.fillStyle = '#000'; c2.fillRect(0, 0, ac.width, ac.height); c2.fillStyle = '#fff'; c2.textAlign = 'center'; c2.textBaseline = 'alphabetic';
    for (const it of items) { c2.font = '600 ' + it.fs * sc + 'px ' + FONT; if (it.dig) for (let d = 0; d < 9; d++) c2.fillText(it.t[d], it.ax + (d + .5) * it.dig * sc, it.ay + it.fs * 1.12 * sc); else c2.fillText(it.t, it.ax + it.w * sc / 2, it.ay + it.fs * 1.12 * sc); }
    if (!tex) tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ac); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    g.sc = sc; g.AW = AW; g.AH = ac.height; g.ch = new Float32Array(28); g.pg = new Float32Array(168); g.gr = new Float32Array(28); let gi = 0;
    for (const it of items) if (it.k[0] === 'c') g.ch.set([g.uc[it.k[1]], it.w, it.ax, it.ay], it.k[1] * 4);
    let first = 0; chap.forEach((c, i) => { c.first = first; g.gr.set([g.groups[i].a, g.groups[i].b, first, c.pages.length], i * 4); first += c.pages.length; });
    for (const it of items) { if (it.k[0] === 'p') { const c = chap[it.k[1]], kk = it.k[2]; g.pg.set([c.tc[kk], it.w, it.ax, it.ay], (c.first + kk) * 4); } else if (it.k[0] === 'd') g.dg = [it.ax, it.ay, it.dig]; }
  }

  /* ---------------------------------------------------------------- the page: buttons and links over the engraving */
  const say1 = (t) => { if (say.textContent !== t) say.textContent = t; };
  function build() {
    menu.replaceChildren(); chEls = []; pgEls = [];
    chap.forEach((c, i) => {
      const li = document.createElement('li'), b = document.createElement('button'), ul = document.createElement('ul'); b.type = 'button'; b.textContent = c.name; b.addEventListener('click', () => { if (swallow) return; go(i); }); b.addEventListener('focus', () => { if (!drag && i !== cur && tgt !== i) go(i); });
      b.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (d && chap[i + d]) { e.preventDefault(); go(i + d); chEls[i + d].focus(); } });
      ul.hidden = i !== cur; const list = [];
      c.pages.forEach((p, k) => { const l = document.createElement('li'), a = document.createElement('a'); a.textContent = p.name; a.setAttribute('href', p.href);
        a.addEventListener('click', (e) => { if (swallow) { e.preventDefault(); return; } chosen = [i, k]; for (const [m, z] of pgEls.entries()) for (const [n, el] of z.entries()) { if (m === i && n === k) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); } if (p.href.startsWith('#')) e.preventDefault(); root.dispatchEvent(new CustomEvent('mt-go', { bubbles: true, detail: { chapter: c.name, page: p.name, href: p.href, index: [i, k] } })); wake(); });
        l.append(a); ul.append(l); list.push(a); });
      li.append(b, ul); menu.append(li); chEls.push(b); pgEls.push(list);
    });
    glassEl.setAttribute('aria-valuemin', '1'); glassEl.setAttribute('aria-valuemax', String(Math.max(1, chap.length)));
  }
  function mark() {
    chap.forEach((c, i) => { const on = i === cur; chEls[i].toggleAttribute('aria-current', on); if (on) chEls[i].setAttribute('aria-current', 'true'); menu.children[i].lastChild.hidden = !on; });
    glassEl.setAttribute('aria-valuenow', String(cur + 1)); glassEl.setAttribute('aria-valuetext', chap[cur] ? chap[cur].name : ''); const c = chap[cur];
    say1(c ? c.name + (c.pages.length ? ', ' + c.pages.length + (c.pages.length === 1 ? ' page' : ' pages') : ', no pages') : '');
  }
  function place() {
    const g = S; if (!g) return; const gu = g.X0 + (x - cam) + j, por = g.por, v = g.v, L = g.L;
    const gw = 2 * (g.gHalf + g.fw), gl0 = gu - g.gHalf - g.fw, gh = v.barBot - v.barTop;
    if (por) glassEl.style.transform = 'translate(' + px(v.barTop) + ',' + px(gl0) + ')'; else glassEl.style.transform = 'translate(' + px(gl0) + ',' + px(v.barTop) + ')';
    chap.forEach((c, i) => { const su = g.X0 + g.uc[i] - cam, hit = g.ext[i] + g.gapL * .9, ok = su - g.ext[i] / 2 >= 0 && su + g.ext[i] / 2 <= L, el = chEls[i]; el.style.opacity = ok ? '1' : '0';
      if (por) el.style.transform = 'translate(' + px(v.faceA) + ',' + px(su - hit / 2) + ')'; else el.style.transform = 'translate(' + px(su - hit / 2) + ',' + px(v.faceA) + ')'; });
    const c = chap[cur]; if (c) c.pages.forEach((p, k) => { const su = g.X0 + c.tc[k] + tng + tjAdd() - cam, e = por ? g.pitchP : c.cells[k] + g.gapP, ok = su - c.cells[k] / 2 >= 0 && su + c.cells[k] / 2 <= L, el = pgEls[cur][k]; el.style.opacity = ok ? '1' : '0';
      if (por) el.style.transform = 'translate(' + px(v.tongA) + ',' + px(su - e / 2) + ')'; else el.style.transform = 'translate(' + px(su - e / 2) + ',' + px(v.tongA) + ')'; });
  }
  const tjAdd = () => tj;
  function sizeDom() {
    const g = S, v = g.v, gw = 2 * (g.gHalf + g.fw), gh = v.barBot - v.barTop; root.classList.toggle('is-por', g.por);
    glassEl.style.width = px(g.por ? gh : gw); glassEl.style.height = px(g.por ? gw : gh);
    root.style.setProperty('--tilt', g.tilt + 'rad'); root.style.setProperty('--v0', px(v.faceA)); root.style.setProperty('--v1', px(v.faceB));
    chap.forEach((c, i) => { const el = chEls[i], hit = g.ext[i] + g.gapL * .9; el.style.width = px(g.por ? v.stockB - v.faceA : hit); el.style.height = px(g.por ? hit : v.stockB - v.faceA); el.style.fontSize = px(g.fsL);
      c.pages.forEach((p, k) => { const a = pgEls[i][k], e = g.por ? g.pitchP : c.cells[k] + g.gapP; a.style.width = px(g.por ? v.tongB - v.tongA : e); a.style.height = px(g.por ? e : v.tongB - v.tongA); a.style.fontSize = px(g.fsP); }); });
  }

  /* ---------------------------------------------------------------- the picture */
  function compile() {
    const mk = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(h)); return h; };
    prog = gl.createProgram(); gl.attachShader(prog, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, mk(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog)); gl.useProgram(prog);
  }
  function draw() {
    if (!ready || !S || !W) return; if (!gl) { place(); return; } const g = S, v = g.v, m = mag(), gu = g.X0 + (x - cam) + j;
    gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U('R'), W, H); gl.uniform2f(U('ATS'), g.AW, g.AH); gl.uniform1f(U('P'), cv.width / W); gl.uniform1f(U('por'), g.por ? 1 : 0); gl.uniform1f(U('nCh'), chap.length); gl.uniform1f(U('nGr'), chap.length);
    f4('LA', v.edgeA, v.faceA, v.stockB, v.tongA); f4('LB', v.tongB, v.lowA, v.lowB, v.faceB); f4('GL', gu, g.gHalf, v.winTop, v.winBot); f4('GM', m, g.cVa, g.cVb, g.split); f4('FR', g.fw, v.barTop, v.barBot, g.U);
    f4('TP', g.X0, cam, tng + tj, clamp(+o.wear || 0, 0, 100) / 100); f4('TK', g.tk1[0], g.tk1[1], g.tk1[2], g.tick); f4('TK2', g.tk2[0], g.tk2[1], g.tk2[2], g.tick); f4('TW', g.tw, g.labV, g.pagV, chosen[0] >= 0 && chap[chosen[0]] ? chap[chosen[0]].first + chosen[1] : -1);
    f4('CD', g.hL, g.hP, g.hD, g.sc); f4('FZ', g.fsL, g.fsP, g.fsD, g.tilt); f4('LW', g.lw[0], g.lw[1], g.lw[2], g.lw[3]); f4('DG', g.dg[0], g.dg[1], g.dg[2], 0);
    gl.uniform4fv(U('CH'), g.ch); gl.uniform4fv(U('GR'), g.gr); gl.uniform4fv(U('PG'), g.pg);
    gl.uniform3fv(U('cBz'), pal.ground); gl.uniform3fv(U('cCel'), pal.cel); gl.uniform3fv(U('cInk'), pal.ink); gl.uniform3fv(U('cRed'), pal.red);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(U('AT'), 0); gl.drawArrays(gl.TRIANGLES, 0, 3); place();
  }

  /* ---------------------------------------------------------------- movement */
  const nearest = (u) => { let k = 0, d = 1e9; chap.forEach((c, i) => { const e = Math.abs(S.uc[i] - u); if (e < d) { d = e; k = i; } }); return k; };
  const zeta = () => .32 + .13 * clamp(+o.friction || 4, 1, 10);
  function arrive() { const T = S.uc[tgt], dir = Math.sign(T - (S.uc[cur] ?? T)) || 1; x = T; vx = 0; const was = cur; cur = tgt; tgt = null; ts = S.us[cur]; jv += dir * 170; mark(); if (was !== cur) tv += 0; }
  function step(dt) {
    const K = 55, C = 2 * Math.sqrt(K) * zeta();
    if (chap.length) { if (drag && drag.moved) { /* the hand moves the glass */ } else if (tgt !== null) { const T = S.uc[tgt]; vx += (K * (T - x) - C * vx) * dt; x += vx * dt; if (Math.abs(T - x) < .35 && Math.abs(vx) < 14) arrive(); } else if (Math.abs(vx) > .01) { x += vx * dt; vx *= Math.exp(-6 * dt); } }
    const lead = .26 * S.L; cam += (x - cam) * (1 - Math.exp(-dt * 9)); cam = clamp(cam, x - lead, x + lead);
    const Kt = 95, Ct = 2 * Math.sqrt(Kt) * clamp(.55 + .07 * clamp(+o.friction || 4, 1, 10), .6, 1.3); if (chap.length) { tv += (Kt * (ts - tng) - Ct * tv) * dt; tng += tv * dt; if (Math.abs(ts - tng) < .25 && Math.abs(tv) < 10 && tng !== ts) { tjv += 70 * (Math.sign(tv) || 1); tng = ts; tv = 0; } }
    const w2 = TAU * 14; jv += (-w2 * w2 * j - 2 * .25 * w2 * jv) * dt; j += jv * dt; tjv += (-w2 * w2 * tj - 2 * .3 * w2 * tjv) * dt; tj += tjv * dt;
  }
  const busy = () => (drag && drag.moved) || tgt !== null || Math.abs(vx) > .4 || Math.abs(x - cam) > .04 || Math.abs(ts - tng) > .05 || Math.abs(tv) > .5 || Math.abs(j) > .03 || Math.abs(jv) > .5 || Math.abs(tj) > .03 || Math.abs(tjv) > .5;
  function tick(ms) { beat = 0; const dt = Math.min(.034, Math.max(.001, (ms - last) / 1000)); last = ms; const n = Math.ceil(dt / .008); for (let i = 0; i < n; i++) step(dt / n); if (busy()) { draw(); if (near && !gone) beat = requestAnimationFrame(tick); } else rest(); }
  function rest() { if (tgt !== null) arrive(); x = cam = chap.length ? S.uc[cur] : 0; vx = 0; tng = ts; tv = 0; j = jv = tj = tjv = 0; draw(); }
  function wake() { if (!W || !ready) return; if (still.matches) { if (tgt !== null) arrive(); rest(); return; } if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } }
  function go(i) { if (!chap.length) return; i = clamp(i, 0, chap.length - 1); if (drag) return; if (i === cur && tgt === null && Math.abs(x - S.uc[cur]) < .5) return; tgt = i; wake(); }

  /* ---------------------------------------------------------------- hands and keys */
  const ends = () => [S.uc[0], S.uc[chap.length - 1]];
  const along = (e) => { const r = root.getBoundingClientRect(), k = r.width / (root.offsetWidth || 1) || 1; return S.por ? (e.clientY - r.top) / k : (e.clientX - r.left) / k; };
  function down(e) { if (!S || !chap.length || !ready || (e.pointerType === 'mouse' && e.button !== 0) || e.target.closest('.mt-slide-rule__close')) return; drag = { id: e.pointerId, p0: along(e), x0: x, moved: false, s: [[performance.now(), x]] }; }
  function move(e) { if (!drag || e.pointerId !== drag.id) return; const d = along(e) - drag.p0; if (!drag.moved) { if (Math.abs(d) < 7) return; drag.moved = true; tgt = null; vx = 0; root.setAttribute('data-drag', ''); try { root.setPointerCapture(e.pointerId); } catch (z) { /* pointer already gone */ } }
    const [lo, hi] = ends(), raw = drag.x0 + d, over = raw < lo ? raw - lo : raw > hi ? raw - hi : 0; x = raw - over * .65; drag.s.push([performance.now(), x]); if (drag.s.length > 8) drag.s.shift(); wake(); if (still.matches) draw(); }
  function up(e) { if (!drag || e.pointerId !== drag.id) return; const was = drag; drag = null; root.removeAttribute('data-drag'); if (!was.moved) return; swallow = true; setTimeout(() => { swallow = false; }, 60);
    const now = performance.now(), a = was.s.find((s) => now - s[0] < 110) || was.s[was.s.length - 1], b = was.s[was.s.length - 1]; vx = b[0] > a[0] ? (b[1] - a[1]) / ((b[0] - a[0]) / 1000) : 0; vx = clamp(vx, -4000, 4000); tgt = nearest(x + vx * .16); wake(); }
  function wheel(e) { if (!S || !chap.length) return; const el = document.scrollingElement; if (el && el.scrollHeight > el.clientHeight + 2) return; const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY, t = performance.now(); if (t - wheelAt > 260) wheelAcc = 0; wheelAt = t; wheelAcc += d; if (Math.abs(wheelAcc) > 40) { const s = Math.sign(wheelAcc); wheelAcc = 0; go((tgt ?? cur) + s); } }
  function key(e) { const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp' ? -1 : 0;
    if (d) { e.preventDefault(); go((tgt ?? cur) + d); } else if (e.key === 'Home') { e.preventDefault(); go(0); } else if (e.key === 'End') { e.preventDefault(); go(chap.length - 1); } else if (e.key === 'Enter' && chap[cur] && pgEls[cur][0]) { e.preventDefault(); pgEls[cur][0].focus(); } }
  const esc = (e) => { if (e.key === 'Escape') shut(); }, shut = () => root.dispatchEvent(new CustomEvent('mt-close', { bubbles: true, detail: {} })), swallowClick = (e) => { if (swallow) { e.stopPropagation(); e.preventDefault(); } };
  root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up); root.addEventListener('wheel', wheel, { passive: true }); root.addEventListener('click', swallowClick, true); root.addEventListener('keydown', esc); glassEl.addEventListener('keydown', key); closeEl.addEventListener('click', shut);

  /* ---------------------------------------------------------------- start, size, change */
  function setChapters() { const keep = chap[cur] ? chap[cur].name : ''; chap = parse(o.chapters); chosen = [-1, -1]; const at = chap.findIndex((c) => c.name === keep); cur = at >= 0 ? at : (chap.length > 2 ? 1 : 0); if (tgt !== null) tgt = null; build(); }
  function fresh() {
    if (!gl || !W || !H) return; dpr = Math.min(window.devicePixelRatio || 1, Math.sqrt(5.5e6 / (W * H)), 2); colours(); S = layout(); atlas(); sizeDom(); mark(); ready = true;
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr); if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    if (!started) { started = true; cur = chap.length > 2 ? 1 : 0; x = cam = S.uc[cur] ?? 0; ts = tng = S.us[cur] ?? 0; mark(); draw(); return; }
    x = clamp(x, ...(chap.length ? ends() : [0, 0])); ts = chap.length ? S.us[cur] : 0; if (tgt === null) { x = cam = chap.length ? S.uc[cur] : 0; tng = ts; } draw();
  }
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; if (gl) fresh(); else flatLayout(); });
  const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { if (busy()) wake(); } else { cancelAnimationFrame(beat); beat = 0; } });
  const watch = new MutationObserver(() => { if (ready) { colours(); draw(); } });
  function init() {
    let ok = true; try { gl = cv.getContext('webgl2', { antialias: false, alpha: false }); if (!gl) throw new Error('no webgl2'); compile(); gl.bindTexture(gl.TEXTURE_2D, null); } catch (z) { ok = false; gl = null; }
    setChapters(); if (!ok) { root.classList.add('is-flat'); cv.hidden = true; }
    size.observe(root); eye.observe(root); watch.observe(root, { attributes: true, attributeFilter: ['style', 'class'] });
    const w = root.clientWidth, h = root.clientHeight; if (w && h) { W = w; H = h; } if (ok) fresh(); else flatLayout();
  }
  function flatLayout() { if (!W || !H) return; colours(); S = layout(); ready = true; x = cam = chap.length ? S.uc[cur] : 0; ts = tng = chap.length ? S.us[cur] : 0; sizeDom(); mark(); place(); }
  Promise.race([document.fonts.load('600 40px "Sometype Mono"', 'Rooms 123'), new Promise((r) => setTimeout(r, 1500))]).catch(() => {}).then(() => { if (!gone) init(); });

  return {
    update(next) { const was = o; o = { ...o, ...next }; if (!ready) return; if (o.chapters !== was.chapters) { setChapters(); atlasKey = ''; fresh(); rest(); } else { colours(); draw(); } },
    destroy() { gone = true; cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); watch.disconnect(); root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up); root.removeEventListener('wheel', wheel); root.removeEventListener('click', swallowClick, true); root.removeEventListener('keydown', esc); glassEl.removeEventListener('keydown', key); closeEl.removeEventListener('click', shut); menu.replaceChildren(); root.removeAttribute('data-drag'); root.classList.remove('is-flat', 'is-por'); look.remove(); if (gl) { gl.getExtension('WEBGL_lose_context')?.loseContext(); } cv.replaceWith(cv0); },
  };
}
