export function mount(root, options = {}) {
  let o = { title: 'Delete account', warning: 'All files go. There is no way back', wear: 45, sun: 50, wait: 8, ...options };
  const $ = (k) => root.querySelector('.mt-break-the-glass__' + k), cvOld = $('gl'), cvGL = cvOld.cloneNode(), cvGlass = $('glass'), hit = $('hit'), lever = $('lever'), say = $('say'), ctx = cvGlass.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)');
  cvOld.replaceWith(cvGL);
  const FRAG = "#version 300 es\nprecision highp float;\nprecision highp int;\nuniform vec2 uSize, uCanvas, uLev, uScr[4];\nuniform float uU, uX1, uTall, uSS, uPress, uLevA, uLevK, uLevPhi, uWear;\nuniform int uSteps;\nuniform vec4 uWin, uScrA;\nuniform vec3 uBtn, uBox, uWall, uInk, uWhite, uL;\nuniform vec2 uEnv[4];\nuniform sampler2D uTxt, uChip;\nout vec4 o;\nconst float HP = 24., HW = 7.;\nfloat h21(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }\nfloat vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }\nfloat sdBox(vec2 p, vec2 b, float r) { vec2 a = abs(p) - b + r; return length(max(a, 0.)) + min(max(a.x, a.y), 0.) - r; }\nfloat sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0., 1.); return length(pa - ba * h); }\nvec2 rot(vec2 p, float a) { float c = cos(a), s = sin(a); return vec2(c * p.x - s * p.y, s * p.x + c * p.y); }\nfloat brick(vec2 q, out float id, out float mort) {\n  const float CH = 46., BW = 142.;\n  float row = floor(q.y / CH), x = q.x + mod(row, 2.) * BW * .5, col = floor(x / BW);\n  vec2 f = vec2(x - col * BW, q.y - row * CH);\n  float d = min(min(f.x, BW - f.x), min(f.y, CH - f.y));\n  id = h21(vec2(col, row) * 1.37 + 3.1);\n  float k = smoothstep(0., 7., d);\n  mort = 1. - k;\n  float tilt = ((f.x / BW - .5) * (h21(vec2(row, col) + 9.) - .5) + (f.y / CH - .5) * (id - .5)) * 3.;\n  return -6. * (1. - k) + (id - .5) * 1.6 + tilt;\n}\nvoid lever(vec2 q, inout float h, inout float mat, inout float aux) {\n  vec2 lp = rot(q - uLev, -uLevPhi) / uLevK;\n  if (length(lp) > 190.) return;\n  float sp = sdBox(lp, vec2(36., 104.), 9.);\n  float pl = 11. - 4. * pow(1. - clamp(-sp / 5., 0., 1.), 2.);\n  if (sp < 0.) { h = pl + 1.1 * textureLod(uTxt, q * uU / uSize, 0.).b; mat = 6.; }\n  vec2 tip = vec2(sin(uLevA), -cos(uLevA)) * 76.;\n  float db = length(lp), da = sdSeg(lp, vec2(0.), tip), dk = length(lp - tip);\n  for (int i = 0; i < 2; i++) { float s = i == 0 ? -88. : 88.; float ds = length(lp - vec2(0., s)); if (ds < 8.5) { float t = ds / 8.5; h = 11. + 3.2 * (1. - t * t); mat = 5.; aux = 0.; } }\n  if (db < 16.) { float t = db / 16.; h = 11. + 9. * sqrt(max(0., 1. - t * t)); mat = 3.; }\n  if (da < 7.5) { float t = da / 7.5, a = 15. + 6. * sqrt(max(0., 1. - t * t)); if (a > h) { h = a; mat = 3.; } }\n  if (dk < 14.) { float t = dk / 14., a = 15. + 9. * sqrt(max(0., 1. - t * t)); if (a > h) { h = a; mat = 8.; } }\n}\nfloat S(vec2 q, out float mat, out float aux) {\n  mat = 0.; aux = 0.;\n  float d = uTall > .5 ? q.y - uX1 : q.x - uX1, h;\n  if (d >= 0.) { float id, mort; h = brick(q, id, mort); aux = id; lever(q, h, mat, aux); return h; }\n  float e = 13., t = clamp(-d / e, 0., 1.);\n  h = HP - e * (1. - sqrt(max(0., 1. - (1. - t) * (1. - t))));\n  mat = 1.;\n  vec2 uv = q * uU / uSize;\n  vec4 tx = textureLod(uTxt, uv, 0.), cp = textureLod(uChip, uv, 0.);\n  vec2 w = q - uWin.xy;\n  float dIn = -sdBox(w, vec2(uWin.z), 10.);\n  if (dIn > 0.) {\n    float b = uWin.w, tt = clamp(dIn / b, 0., 1.);\n    h = mix(HP, HW, tt * tt * (3. - 2. * tt)); aux = tt;\n    if (dIn >= b) {\n      h = HW; mat = 2.;\n      float r = length(w), rc = uBtn.x, bz = uBtn.y;\n      if (r < rc - 1.6) { float k = r / rc; h = HW + 4. + 15. * (1. - k * k) - 13.5 * uPress - 4. * smoothstep(.90, .99, k) + 1.3 * tx.g; mat = 4.; aux = k; }\n      else if (r < rc) { h = HW - 1.; }\n      else if (r < rc + bz) { float tb = (r - rc) / bz; h = HW + 9. * sqrt(max(0., 1. - (2. * tb - 1.) * (2. * tb - 1.))); mat = 3.; aux = tb; }\n    }\n  } else if (d < -e) { h += 1.5 * tx.r; }\n  if ((mat == 1. || mat == 4.)) h -= 1.7 * cp.g + .7 * cp.r * (1. - cp.g);\n  for (int i = 0; i < 4; i++) {\n    vec2 c = q - uScr[i]; float r = length(c);\n    if (r < 15.) { float k = r / 15., dome = HP + 3.6 * smoothstep(15., 11.5, r) + .9 * (1. - k * k), an = uScrA[i]; aux = 0.; if (abs(dot(c, vec2(-sin(an), cos(an)))) < 2. && r < 12.8) { dome -= 2.6; aux = 1.; } h = dome; mat = 5.; }\n  }\n  return h;\n}\nfloat waveLow(vec2 q) { return 2.2 * (vn(q / 120. + 3.) - .5) + .9 * (vn(q / 37.) - .5); }\nfloat detail(vec2 q, float mat) {\n  if (mat < .5) return .35 * (vn(q / 7.) - .5) + .25 * (vn(q / 2.3) - .5);\n  if (mat == 1. || mat == 4. || mat == 8.) return waveLow(q) + .12 * (vn(q / 4.7) - .5);\n  if (mat == 2.) return .2 * (vn(q / 5.) - .5);\n  return .1 * (vn(q / 3.) - .5);\n}\nfloat quad(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d) {\n  float m = 1e4; vec2 P[5] = vec2[5](a, b, c, d, a);\n  for (int i = 0; i < 4; i++) { vec2 s = P[i], t = P[i + 1]; m = min(m, ((t.x - s.x) * (p.y - s.y) - (t.y - s.y) * (p.x - s.x)) / length(t - s)); }\n  return m;\n}\nfloat shadow(vec2 q, float h0) {\n  vec2 ld = uL.xy / uL.z;\n  float span = max(38. - h0, 0.), m, a;\n  for (int i = 1; i <= 64; i++) {\n    if (i > uSteps) break;\n    float s = span * float(i) / float(uSteps);\n    if (S(q + ld * s, m, a) > h0 + s + .4) return 1.;\n  }\n  return 0.;\n}\nvec3 shade(vec2 q) {\n  float mat, aux, m1, a1, m2, a2;\n  float h = S(q, mat, aux);\n  float e = uSize.x / (uU * uCanvas.x);\n  float hx = S(q + vec2(e, 0.), m1, a1), hy = S(q + vec2(0., e), m2, a2);\n  float d0 = detail(q, mat);\n  vec2 gs = vec2(hx - h, hy - h) / e, g = gs + vec2(detail(q + vec2(e, 0.), mat) - d0, detail(q + vec2(0., e), mat) - d0) / e;\n  vec3 N = normalize(vec3(-g, 1.));\n  float ndl = max(dot(N, uL), 0.) / uL.z, sh = shadow(q, h), amb = .30;\n  vec2 uv = q * uU / uSize;\n  vec4 tx = textureLod(uTxt, uv, 0.), cp = textureLod(uChip, uv, 0.);\n  vec3 alb = vec3(.5), sky = vec3(1., .965, .91);\n  float gloss = 0., metal = 0., envk = 0., cupk = 0.;\n  if (mat < .5) {\n    float id, mort; brick(q, id, mort);\n    alb = uWall * (.80 + .34 * id) * (1. - .5 * mort) * (.92 + .16 * vn(q / 9.)) * (1. - .22 * step(.86, vn(q / 2.3)));\n  } else if (mat < 1.5 || mat > 7.5) {\n    alb = uBox * (.95 + .10 * vn(q / 140. + 1.));\n    if (mat < 1.5) alb = mix(alb, uInk, smoothstep(.3, .7, tx.r));\n    gloss = 1.; envk = .30; cupk = mat > 7.5 ? 1. : 0.;\n  } else if (mat < 2.5) {\n    alb = vec3(.085, .075, .06) * (.9 + .2 * vn(q / 6.)); envk = .12;\n  } else if (mat < 3.5) {\n    vec2 c = q - uWin.xy;\n    float an = atan(c.y, c.x), r = length(c);\n    alb = vec3(.663, .69, .702) * (.86 + .16 * vn(vec2(r * 1.6, an * 2.5)) + .10 * vn(vec2(r * 9., an * 1.5)));\n    metal = 1.;\n  } else if (mat < 4.5) {\n    alb = mix(uBox * (.95 + .10 * vn(q / 140. + 1.)), uInk, smoothstep(.3, .7, tx.g));\n    gloss = 1.; envk = .0; cupk = 1.;\n  } else if (mat < 5.5) {\n    alb = vec3(.663, .69, .702) * (.86 + .2 * vn(q / 2.)) * (aux > .5 ? .35 : 1.);\n    metal = 1.;\n  } else {\n    alb = mix(vec3(.663, .69, .702) * (.84 + .28 * vn(vec2(q.x * .015, q.y * 1.3))), vec3(.08, .07, .06), smoothstep(.3, .7, tx.b));\n    metal = 1.;\n  }\n  if (mat == 1. || mat == 4.) {\n    float iron = smoothstep(.45, .55, cp.g + (vn(q / 3.) - .5) * .25), rust = smoothstep(.4, .5, cp.r + (vn(q / 2.2) - .5) * .3);\n    vec3 rc = mix(vec3(.30, .145, .065), vec3(.52, .25, .09), vn(q / 1.7)), ic = vec3(.075, .07, .065) * (.7 + .6 * vn(q / 1.3));\n    alb = mix(alb, rc * .85, cp.b * .5 * (1. - rust)); alb = mix(alb, rc, rust); alb = mix(alb, ic, iron);\n    gloss *= (1. - rust); envk *= (1. - rust); cupk *= (1. - rust); metal = 0.;\n  }\n  float dif = amb + (1. - amb) * ndl * (1. - sh);\n  vec3 c = alb * dif;\n  float nh = dot(N, normalize(uL + vec3(0., 0., 1.)));\n  float sp = 0.;\n  if (gloss > 0.) sp = gloss * smoothstep(.9965, .9972, nh) * (1. - sh);\n  if (metal > 0.) sp = metal * (.45 * pow(max(nh, 0.), 26.) + .45 * smoothstep(.986, .989, nh)) * (1. - sh);\n  c = mix(c, vec3(1., .97, .92), clamp(sp, 0., 1.));\n  float flat_ = 1. - smoothstep(.05, .22, length(gs));\n  if (envk > 0. || cupk > 0.) {\n    float e4 = e * 4.;\n    vec2 gw = vec2(waveLow(q + vec2(e4, 0.)) - waveLow(q), waveLow(q + vec2(0., e4)) - waveLow(q)) / e4;\n    float sd = quad(q + gw * 300., uEnv[0], uEnv[1], uEnv[2], uEnv[3]);\n    c = mix(c, sky, smoothstep(-130., 170., sd) * .42 * envk * flat_);\n    if (cupk > 0.) {\n      vec2 k = (q - uWin.xy) / uBtn.x + gw * .5; k *= 1. + .10 * dot(k, k);\n      float sc = quad(k, vec2(-.78, -.66), vec2(-.30, -.72), vec2(-.25, -.30), vec2(-.73, -.24)); sc = min(sc, max(abs(k.y + .57 + (k.x + .5) * .12) - .012, 0.));\n      c = mix(c, sky, clamp(.5 + sc / (e * 1.5 / uBtn.x), 0., 1.) * .5 * (1. - smoothstep(.3, .7, tx.g)));\n    }\n  }\n  return clamp(c, 0., 1.);\n}\nvoid main() {\n  vec3 acc = vec3(0.);\n  float n = uSS;\n  for (int j = 0; j < 3; j++) {\n    if (float(j) >= n) break;\n    for (int i = 0; i < 3; i++) {\n      if (float(i) >= n) break;\n      vec2 fc = floor(gl_FragCoord.xy) + (vec2(float(i), float(j)) + .5) / n;\n      acc += shade(vec2(fc.x, uCanvas.y - fc.y) * uSize / uCanvas / uU);\n    }\n  }\n  o = vec4(acc / (n * n), 1.);\n}", VERT = '#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }';
  const FACE = '"Special Gothic Expanded One", sans-serif', PI = Math.PI, clamp = (v, a, z) => Math.max(a, Math.min(z, v)), lerp = (a, z, t) => a + (z - a) * t, out3 = (t) => 1 - Math.pow(1 - t, 3);
  let W = 0, H = 0, R = 1, G = null, gl = null, prog = null, locs = {}, tTxt = null, tChip = null, gone = false, near = true, beat = 0, ready = false, later = 0, timer = 0, rebuild = 0;
  let st = 0, crack = null, shards = [], teeth = [], fall0 = 0, crack0 = 0, slide0 = 0, older = null, pressV = 0, press = null, lev = null, levV = 0, levFired = false, lastPt = null, box = [.78, .16, .12], wall = [.15, .26, .23], ink = [.95, .945, .92], onBox = '#f3f1ea';
  const txtCv = document.createElement('canvas'), chipCv = document.createElement('canvas'), probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  const rgb = (v) => { const e = document.createElement('i'); e.style.color = v; root.append(e); probe.fillStyle = '#000'; probe.fillStyle = getComputedStyle(e).color; e.remove(); probe.clearRect(0, 0, 1, 1); probe.fillRect(0, 0, 1, 1); return [...probe.getImageData(0, 0, 1, 1).data].slice(0, 3).map((n) => n / 255); };
  const lum = (c) => { const f = (v) => (v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4)); return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const WHITE = [.953, .945, .918], BLACK = [.082, .075, .059];
  const seeded = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const colours = () => { box = rgb('var(--box-c)'); wall = rgb('var(--wall-c)'); const c = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05); ink = c(WHITE, box) >= c(BLACK, box) ? WHITE : BLACK; onBox = ink === WHITE ? '#f3f1ea' : '#15130f'; root.style.setProperty('--focus-c', onBox); };

  /* the place of everything, in css pixels; u is one design unit, 600 of them are the window */
  function geometry() {
    const tall = H > W * 1.1; let s, wx, wy, X1 = 0, Y1 = 0, strip;
    if (!tall) { strip = Math.max(W * .105, 56); s = Math.min(H * .74, W * .40); X1 = W - strip; wx = X1 - s - Math.max(W * .05, 22); wy = (H - s) / 2 + H * .01; }
    else { strip = Math.max(H * .13, 72); s = Math.min(W * .80, H * .48); Y1 = H - strip; wx = (W - s) / 2; wy = Y1 - s * 1.16; }
    const u = s / 600, b = 22 * u, cx = wx + s / 2, cy = wy + s / 2, k = clamp((strip / u - 40) / 72, .3, 1), so = 346 * u;
    const lcx = tall ? cx : X1 + strip / 2, lcy = tall ? Y1 + strip / 2 : cy;
    return { tall, s, u, wx, wy, cx, cy, b, gx: wx + b, gy: wy + b, g: s - 2 * b, rc: 178 * u, bz: 28 * u, X1, Y1, strip, lcx, lcy, k, phi: tall ? -PI / 2 : 0, screws: [[cx - so, cy - so], [cx + so, cy - so], [cx - so, cy + so], [cx + so, cy + so]], text: tall ? { x0: Math.max(W * .06, 16), x1: W - Math.max(W * .06, 16), y0: Math.max(H * .04, 16), y1: wy - 86 * u } : { x0: Math.max(W * .04, 18), x1: wx - 86 * u, y0: Math.max(H * .07, 18), y1: H - Math.max(H * .07, 18) } };
  }
  const wrap = (c, words, maxW) => { const lines = []; let cur = ''; for (const w of words) { const t = cur ? cur + ' ' + w : w; if (cur && c.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); return lines; };
  function fit(c, text, bw, bh, lh, top) {
    const words = String(text).split(' ').filter(Boolean); if (!words.length) return { lines: [], fs: 10, squeeze: bw };
    c.font = '400 100px ' + FACE; const w100 = words.map((w) => c.measureText(w).width / 100), sp = c.measureText(' ').width / 100, n = words.length;
    const lay = (fs) => { const lim = bw / fs, cost = Array(n + 1).fill(1e12), from = Array(n + 1).fill(0); cost[0] = 0; for (let j = 1; j <= n; j++) { let wd = -sp; for (let i = j - 1; i >= 0; i--) { wd += w100[i] + sp; if (wd > lim && i < j - 1) break; if (wd > lim) break; const slack = (lim - wd) / lim, c2 = cost[i] + (j === n ? 0 : slack * slack); if (c2 < cost[j]) { cost[j] = c2; from[j] = i; } } } if (cost[n] >= 1e12) return null; const lines = []; let j = n; while (j > 0) { const i = from[j]; lines.unshift(words.slice(i, j).join(' ')); j = i; } return lines; };
    const width = (l, fs) => l.split(' ').reduce((s, w) => s + w100[words.indexOf(w)] * fs, 0) + (l.split(' ').length - 1) * sp * fs;
    let best = null, bs = 0; for (let fs = top; fs >= 8; fs *= .97) { const L = lay(fs); if (!L || L.length * fs * lh > bh) continue; const fill = L.reduce((s, l) => s + width(l, fs), 0) / (L.length * bw), thin = L.some((l, i) => width(l, fs) / bw < (i === L.length - 1 ? .22 : .42)), sc = fs * Math.pow(fill, 1.3) * (thin ? .7 : 1); if (sc > bs) { bs = sc; best = { lines: L, fs }; } }
    if (!best) { c.font = '400 8px ' + FACE; return { lines: wrap(c, words, bw), fs: 8, squeeze: bw }; }
    c.font = '400 ' + best.fs + 'px ' + FACE; return { lines: best.lines, fs: best.fs, squeeze: bw };
  }
  const blob = (c, x, y, rx, ry, rot, rnd, jag) => { const n = 13; c.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * PI * 2, j = 1 + (rnd() - .5) * jag, px = Math.cos(a) * rx * j, py = Math.sin(a) * ry * j; const X = x + px * Math.cos(rot) - py * Math.sin(rot), Y = y + px * Math.sin(rot) + py * Math.cos(rot); if (i) c.lineTo(X, Y); else c.moveTo(X, Y); } c.closePath(); c.fill(); };

  /* two pictures: what is written (red = the box, green = the button, blue = the lever) and what is chipped (red = rust, green = bare iron) */
  function paint() {
    const cw = Math.round(W * R), ch = Math.round(H * R); txtCv.width = chipCv.width = cw; txtCv.height = chipCv.height = ch;
    const t = txtCv.getContext('2d'), c = chipCv.getContext('2d'), g = G, u = g.u, rnd = seeded(7);
    t.fillStyle = '#000'; t.fillRect(0, 0, cw, ch); t.scale(R, R); t.globalCompositeOperation = 'lighter'; t.filter = 'blur(' + (.7 * R) + 'px)'; t.textBaseline = 'alphabetic';
    const tx = g.text, bw = Math.max(40, tx.x1 - tx.x0), bh = Math.max(30, tx.y1 - tx.y0), wz = fit(t, o.warning, bw, bh, .93, 420); t.fillStyle = '#f00'; t.textAlign = 'left';
    const used = wz.lines.length * wz.fs * .93, y0 = used < bh * .62 ? tx.y0 + (bh - used) / 2 : tx.y0; wz.lines.forEach((l, i) => t.fillText(l, tx.x0, y0 + wz.fs * .79 + i * wz.fs * .93, wz.squeeze));
    const bt = fit(t, o.title, g.rc * 1.42, g.rc * 1.1, .98, g.rc * 1.0); t.fillStyle = '#0f0'; t.textAlign = 'center'; const hh = bt.lines.length * bt.fs * .98; bt.lines.forEach((l, i) => t.fillText(l, g.cx, g.cy - hh / 2 + bt.fs * .79 + i * bt.fs * .98, g.rc * 1.5));
    if (g.k * u * 17 >= 9) { t.save(); t.translate(g.lcx, g.lcy); t.rotate(g.phi); t.scale(g.k * u, g.k * u); t.font = '400 17px ' + FACE; t.fillStyle = '#00f'; t.textAlign = 'center'; t.fillText('Reset', 0, 62); t.restore(); }
    t.filter = 'none'; t.globalCompositeOperation = 'source-over'; t.fillStyle = '#000'; const sr = seeded(11), specks = Math.round(o.wear * 1.1); for (let i = 0; i < specks; i++) { const X = tx.x0 + sr() * bw, Y = tx.y0 + sr() * bh, r = (.5 + sr() * 1.7) * Math.max(.7, u * 1.4); t.beginPath(); t.arc(X, Y, r, 0, 7); t.fill(); }
    c.fillStyle = '#000'; c.fillRect(0, 0, cw, ch); c.scale(R, R); c.globalCompositeOperation = 'lighter'; const wear = o.wear / 100, scale = .55 + 1.1 * wear, chips = [];
    const add = (x, y, rx, ry, rot, rank) => chips.push({ x, y, rx, ry, rot, rank });
    g.screws.forEach(([x, y]) => { const n = 3 + Math.floor(rnd() * 3), a0 = rnd() * 6.3; for (let i = 0; i < n; i++) { const a = a0 + i * 2.1 + rnd() * .8, r = (19 + rnd() * 8) * u; add(x + Math.cos(a) * r, y + Math.sin(a) * r, (5 + rnd() * 7) * u, (4 + rnd() * 6) * u, a, rnd()); } });
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const r = (300 + 3) * u; add(g.cx + sx * r, g.cy + sy * r, (7 + rnd() * 10) * u, (5 + rnd() * 8) * u, rnd() * 3, rnd()); }
    for (let i = 0; i < 9; i++) { const f = .04 + i * .11 + rnd() * .06; if (g.tall) add(W * f, g.Y1 - 5 * u, (10 + rnd() * 30) * u, (5 + rnd() * 6) * u, 0, rnd()); else add(g.X1 - 5 * u, H * f, (5 + rnd() * 6) * u, (10 + rnd() * 30) * u, 0, rnd()); }
    for (let i = 0; i < 34; i++) { const X = rnd() * (g.tall ? W : g.X1), Y = rnd() * (g.tall ? g.Y1 : H), rx = (1.5 + rnd() * 4.5) * u, ry = (1.5 + rnd() * 4) * u, a = rnd() * 3, b = rnd(); if ((X > tx.x0 - 12 * u && X < tx.x0 + bw + 12 * u && Y > tx.y0 - 12 * u && Y < tx.y0 + bh + 12 * u) || Math.hypot(X - g.cx, Y - g.cy) < 330 * u) continue; add(X, Y, rx, ry, a, b); } // never on the words or the button
    const kept = chips.filter((k) => k.rank < wear * 1.15);
    const rr = seeded(5); for (const k of kept) { c.fillStyle = '#f00'; blob(c, k.x, k.y, k.rx * scale * 1.7 + 1.5, k.ry * scale * 1.7 + 1.5, k.rot, rr, .6); } for (const k of kept) { c.fillStyle = '#0f0'; blob(c, k.x, k.y, k.rx * scale, k.ry * scale, k.rot, rr, .5); }
    const sk = seeded(23); for (const k of kept) { if (k.rank > .55 || k.rx < 4 * u) continue; const w = (2 + sk() * 3.5) * u, len = (45 + sk() * 120) * u * (.5 + wear), x = k.x + (sk() - .5) * k.rx, y = k.y + k.ry * .4, gr = c.createLinearGradient(0, y, 0, y + len); gr.addColorStop(0, 'rgba(0,0,255,.85)'); gr.addColorStop(1, 'rgba(0,0,255,0)'); c.fillStyle = gr; c.beginPath(); c.moveTo(x - w, y); c.lineTo(x + w, y); c.lineTo(x + w * .3 + (sk() - .5) * w, y + len); c.lineTo(x - w * .3, y + len); c.closePath(); c.fill(); }
  }

  /* the graphics card */
  const names = 'uSize uCanvas uLev uScr uU uX1 uTall uSS uPress uLevA uLevK uLevPhi uWear uSteps uWin uScrA uBtn uBox uWall uInk uWhite uL uEnv uTxt uChip'.split(' ');
  function open() {
    gl = cvGL.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true }); if (!gl) return false;
    const sh = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return gl.getShaderParameter(h, gl.COMPILE_STATUS) ? h : null; }, v = sh(gl.VERTEX_SHADER, VERT), f = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!v || !f) { gl = null; return false; }
    prog = gl.createProgram(); gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog); for (const n of names) locs[n] = gl.getUniformLocation(prog, n);
    tTxt = gl.createTexture(); tChip = gl.createTexture(); return true;
  }
  const upload = (tex, cv, unit) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  const light = () => { const el = (24 + .42 * o.sun) * PI / 180, dx = -.72, dy = -.69, n = Math.hypot(dx, dy); return [dx / n * Math.cos(el), dy / n * Math.cos(el), Math.sin(el)]; };
  function draw(rect, quick) {
    if (!gl || !G) return; const g = G, u = g.u, cw = cvGL.width, ch = cvGL.height, U = (n, ...a) => { const l = locs[n]; if (l === null || l === undefined) return; if (a.length === 1) gl.uniform1f(l, a[0]); else if (a.length === 2) gl.uniform2f(l, ...a); else if (a.length === 3) gl.uniform3f(l, ...a); else gl.uniform4f(l, ...a); };
    gl.viewport(0, 0, cw, ch); if (rect) { gl.enable(gl.SCISSOR_TEST); gl.scissor(rect[0], rect[1], rect[2], rect[3]); } else gl.disable(gl.SCISSOR_TEST);
    U('uSize', W, H); U('uCanvas', cw, ch); U('uU', u); U('uX1', (g.tall ? g.Y1 : g.X1) / u); U('uTall', g.tall ? 1 : 0); U('uSS', R >= 1.5 ? 1 : 2); U('uPress', pressV); U('uLevA', (-50 + 100 * levV) * PI / 180); U('uLevK', g.k); U('uLevPhi', g.phi); U('uWear', o.wear / 100);
    gl.uniform1i(locs.uSteps, 26); U('uWin', g.cx / u, g.cy / u, 300, 22); U('uBtn', g.rc / u, g.bz / u, 0); U('uLev', g.lcx / u, g.lcy / u);
    gl.uniform2fv(locs.uScr, g.screws.flatMap(([x, y]) => [x / u, y / u])); const an = seeded(3); U('uScrA', an() * 3, an() * 3, an() * 3, an() * 3);
    U('uBox', ...box); U('uWall', ...wall); U('uInk', ...ink); U('uWhite', ...WHITE); U('uL', ...light());
    const P = [[.33, -.10], [.57, -.10], [.38, .80], [.14, .80]]; gl.uniform2fv(locs.uEnv, P.flatMap(([x, y]) => [x * W / u, y * H / u]));
    gl.uniform1i(locs.uTxt, 0); gl.uniform1i(locs.uChip, 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const region = (cx, cy, half) => { const cw = cvGL.width, ch = cvGL.height, x0 = clamp(Math.floor((cx - half) * R), 0, cw), x1 = clamp(Math.ceil((cx + half) * R), 0, cw), y0 = clamp(Math.floor((H - cy - half) * R), 0, ch), y1 = clamp(Math.ceil((H - cy + half) * R), 0, ch); return [x0, y0, x1 - x0, y1 - y0]; };
  const drawCap = () => draw(region(G.cx, G.cy, G.rc + G.bz + 8 * G.u), true), drawLever = () => draw(region(G.lcx, G.lcy, 145 * G.k * G.u), true);

  /* the glass, drawn on top, in css pixels */
  const chamfer = (c, x, y, w, h, k) => { c.beginPath(); c.moveTo(x + k, y); c.lineTo(x + w - k, y); c.lineTo(x + w, y + k); c.lineTo(x + w, y + h - k); c.lineTo(x + w - k, y + h); c.lineTo(x + k, y + h); c.lineTo(x, y + h - k); c.lineTo(x, y + k); c.closePath(); };
  const panePoly = (dy) => { const { gx, gy, g, u } = G, k = 7 * u; return [[gx + k, gy + dy], [gx + g - k, gy + dy], [gx + g, gy + k + dy], [gx + g, gy + g - k + dy], [gx + g - k, gy + g + dy], [gx + k, gy + g + dy], [gx, gy + g - k + dy], [gx, gy + k + dy]]; };
  const poly = (c, p) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
  function bands(c) {
    const { gx, gy, g } = G, top = gy - 6, bot = gy + g + 6, dx = .36 * (bot - top), band = (xt, w, a) => { c.fillStyle = 'rgba(255,252,244,' + a + ')'; c.beginPath(); c.moveTo(xt, top); c.lineTo(xt + w, top); c.lineTo(xt + w - dx, bot); c.lineTo(xt - dx, bot); c.closePath(); c.fill(); };
    band(gx + g * .66, g * .105, .44); band(gx + g * .66 + g * .105 + g * .032, g * .03, .32);
  }
  function edges(c, p, dy) {
    const u = G.u; c.save(); c.translate(0, dy || 0); c.lineJoin = 'miter'; poly(c, p); c.fillStyle = 'rgba(190,228,218,.07)'; c.fill();
    c.lineWidth = 3.2 * u + .8; c.strokeStyle = 'rgba(150,215,196,.30)'; c.save(); poly(c, p); c.clip(); c.stroke(); c.restore();
    c.lineWidth = Math.max(1, 1.6 * u); c.strokeStyle = 'rgba(255,255,255,.85)'; c.beginPath(); c.moveTo(p[7][0], p[7][1]); c.lineTo(p[0][0], p[0][1]); c.lineTo(p[1][0], p[1][1]); c.stroke();
    c.strokeStyle = 'rgba(10,14,12,.55)'; c.beginPath(); c.moveTo(p[3][0], p[3][1]); c.lineTo(p[4][0], p[4][1]); c.lineTo(p[5][0], p[5][1]); c.stroke(); c.restore();
  }
  function makeCrack(ix, iy) {
    const g = G.g, u = G.u, rnd = Math.random, n = 9 + Math.floor(rnd() * 6), base = rnd() * 6.283, ring = [.018, .045, .09, .15, .24, .37, .56, .84, 1.3].map((r) => r * g * (1 + (rnd() - .5) * .2)), ang = [];
    for (let i = 0; i < n; i++) ang.push(base + (i + (rnd() - .5) * .55) * 6.283 / n);
    const V = ang.map((a) => ring.map((r, j) => { const aa = a + (j ? (rnd() - .5) * .10 : 0), rr = r * (1 + (rnd() - .5) * .08); return [ix + Math.cos(aa) * rr, iy + Math.sin(aa) * rr]; }));
    const reach = ang.map(() => { const r = rnd(); return r < .45 ? 8 : r < .7 ? 6 : r < .88 ? 4 : 3; });
    const zig = (A, B, s) => { const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, o2 = (rnd() - .5) * s * l; return [(A[0] + B[0]) / 2 - dy / l * o2, (A[1] + B[1]) / 2 + dx / l * o2]; };
    const rays = V.map((v, i) => { const pts = [{ p: v[0], j: 0 }]; for (let j = 1; j <= reach[i]; j++) { pts.push({ p: zig(v[j - 1], v[j], .16), j: j - .5 }); pts.push({ p: v[j], j }); } return pts; });
    const rings = []; const P = [.6, .5, .42, .32, .22, .14, .1, .06]; for (let j = 1; j <= 8; j++) for (let i = 0; i < n; i++) { const i2 = (i + 1) % n; if (reach[i] >= j && reach[i2] >= j && rnd() < P[j - 1]) rings.push({ j, a: V[i][j], m: zig(V[i][j], V[i2][j], .22), b: V[i2][j] }); }
    const stars = []; for (let i = 0; i < 7; i++) { const a = rnd() * 6.283, l = (5 + rnd() * 9) * u; stars.push([ix + Math.cos(a) * 2 * u, iy + Math.sin(a) * 2 * u, ix + Math.cos(a) * l, iy + Math.sin(a) * l]); }
    return { ix, iy, V, n, ring, rays, rings, stars };
  }
  function drawCrack(c, k, p, dy) {
    const u = G.u; c.save(); c.translate(0, dy); c.lineCap = 'round'; c.lineJoin = 'round';
    const seg = (A, B, w, a) => { c.lineWidth = w + 1.3; c.strokeStyle = 'rgba(8,10,9,' + a * .55 + ')'; c.beginPath(); c.moveTo(A[0] + 1, A[1] + 1.2); c.lineTo(B[0] + 1, B[1] + 1.2); c.stroke(); c.lineWidth = w; c.strokeStyle = 'rgba(255,255,255,' + a + ')'; c.beginPath(); c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); c.stroke(); };
    const rev = p * 9.4;
    for (const r of k.rays) for (let i = 1; i < r.length; i++) { if (r[i - 1].j >= rev) break; const f = clamp((rev - r[i - 1].j) / (r[i].j - r[i - 1].j), 0, 1), B = f < 1 ? [lerp(r[i - 1].p[0], r[i].p[0], f), lerp(r[i - 1].p[1], r[i].p[1], f)] : r[i].p; seg(r[i - 1].p, B, Math.max(.7, (1.9 - r[i].j * .17) * Math.max(.8, u * 1.2)), .93); }
    for (const q of k.rings) { if (rev < q.j + .4) continue; const w = Math.max(.7, (1.5 - q.j * .13) * Math.max(.8, u * 1.2)); seg(q.a, q.m, w, .8); seg(q.m, q.b, w, .8); }
    if (p > 0) { c.fillStyle = 'rgba(255,255,255,.95)'; c.beginPath(); c.arc(k.ix, k.iy, 2.6 * u + .8, 0, 7); c.fill(); for (const s of k.stars) seg([s[0], s[1]], [s[2], s[3]], Math.max(.8, 1.6 * u), .9); }
    c.restore();
  }
  const clipPoly = (sub, clip) => { let out = sub; for (let i = 0; i < clip.length && out.length; i++) { const A = clip[i], B = clip[(i + 1) % clip.length], inside = (P) => (B[0] - A[0]) * (P[1] - A[1]) - (B[1] - A[1]) * (P[0] - A[0]) >= 0, inter = (P, Q) => { const a1 = B[1] - A[1], b1 = A[0] - B[0], c1 = a1 * A[0] + b1 * A[1], a2 = Q[1] - P[1], b2 = P[0] - Q[0], c2 = a2 * P[0] + b2 * P[1], d = a1 * b2 - a2 * b1; return [(b2 * c1 - b1 * c2) / d, (a1 * c2 - a2 * c1) / d]; }, inp = out; out = []; for (let j = 0; j < inp.length; j++) { const P = inp[j], Q = inp[(j + 1) % inp.length], pi = inside(P), qi = inside(Q); if (pi && qi) out.push(Q); else if (pi && !qi) out.push(inter(P, Q)); else if (!pi && qi) { out.push(inter(P, Q)); out.push(Q); } } } return out; };
  const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
  function breakUp(k) {
    const pane = panePoly(0), cells = [], V = k.V, n = k.n; const fan = V.map((v) => v[0]); cells.push(fan);
    for (let i = 0; i < n; i++) { const i2 = (i + 1) % n; for (let j = 0; j < 8; j++) cells.push([V[i][j], V[i][j + 1], V[i2][j + 1], V[i2][j]]); }
    const u = G.u; shards = []; for (const cell of cells) { if (area(cell) < 0) cell.reverse(); const p = clipPoly(cell, pane); if (p.length < 3 || Math.abs(area(p)) < 6) continue; const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cy = p.reduce((s, q) => s + q[1], 0) / p.length, d = Math.hypot(cx - k.ix, cy - k.iy) / G.g; shards.push({ p, cx, cy, t0: .02 + d * .16 + Math.random() * .08, vx: (Math.random() - .5) * 140 * u, vy: Math.random() * 50 * u, w: (Math.random() - .5) * 9, w2: (Math.random() - .5) * 8, f: Math.random() }); }
    teeth = []; const { gx, gy, g } = G, rnd = Math.random, side = (ax, ay, dx, dy, nx, ny) => { let s = (.02 + rnd() * .08) * g; while (s < g - .06 * g) { const w = (.025 + rnd() * .085) * g, dpt = (.012 + rnd() * rnd() * .11) * g, ap = s + w * (.2 + rnd() * .6); if (rnd() < .78) teeth.push([[ax + dx * s, ay + dy * s], [ax + dx * (s + w), ay + dy * (s + w)], [ax + dx * ap + nx * dpt, ay + dy * ap + ny * dpt]]); s += w + (.01 + rnd() * .12) * g; } };
    side(gx, gy, 1, 0, 0, 1); side(gx, gy + g, 1, 0, 0, -1); side(gx, gy, 0, 1, 1, 0); side(gx + g, gy, 0, 1, -1, 0);
    teeth = teeth.map((t) => clipPoly(t, pane)).filter((t) => t.length >= 3);
  }
  function shardFill(c, p) { c.fillStyle = 'rgba(200,236,224,.13)'; c.fill(); c.lineJoin = 'miter'; c.lineWidth = 2.6; c.strokeStyle = 'rgba(8,10,9,.42)'; c.stroke(); c.lineWidth = 1.3; c.strokeStyle = 'rgba(255,255,255,.88)'; c.stroke(); }
  function drawTeeth(c, ts, dy) {
    c.save(); c.translate(0, dy); for (const t of ts) { c.save(); poly(c, t); c.fillStyle = 'rgba(200,236,224,.12)'; c.fill(); c.clip(); c.setTransform(R, 0, 0, R, 0, 0); bands(c); c.restore(); poly(c, t); c.lineJoin = 'miter'; c.lineWidth = 2.8; c.strokeStyle = 'rgba(8,10,9,.45)'; c.stroke(); c.lineWidth = 1.4; c.strokeStyle = 'rgba(255,255,255,.88)'; c.stroke(); }
    c.restore();
  }
  function drawShards(c, t) {
    for (const s of shards) {
      c.save(); const dt = Math.max(0, t - s.t0); let x = 0, y = 0, a = 0, fl = 1; if (dt > 0) { x = s.vx * dt; y = s.vy * dt + .5 * G.s * 4.2 * dt * dt; a = s.w * dt; fl = Math.cos(s.w2 * dt); }
      c.translate(s.cx + x, s.cy + y); c.rotate(a); c.scale(1, fl); c.translate(-s.cx, -s.cy); poly(c, s.p); shardFill(c, s.p); c.save(); c.clip(); c.setTransform(R, 0, 0, R, 0, 0); bands(c); c.restore(); c.restore();
    }
  }
  function drawPane(c, dy) { const p = panePoly(dy); c.save(); poly(c, panePoly(0)); c.clip(); poly(c, p); c.save(); c.clip(); bands(c); c.restore(); edges(c, panePoly(0), dy); c.restore(); }
  function glass(now) {
    if (!G) return; const c = ctx; c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H); const g = G;
    const sp = slide0 ? clamp((now - slide0) / 560, 0, 1) : 1, dyN = slide0 ? (out3(sp) - 1) * g.g : 0, dyO = slide0 ? out3(sp) * g.g : 0;
    c.save(); poly(c, panePoly(0)); c.clip();
    if (slide0 && older) { if (older.crack) { drawPane(c, dyO); drawCrack(c, older.crack, 1, dyO); } else { drawTeeth(c, older.teeth, dyO); } }
    if (st === 0 || slide0) { drawPane(c, dyN); if (crack && st === 1 && !slide0) drawCrack(c, crack, calm.matches ? 1 : clamp((now - crack0) / 240, 0, 1), 0); }
    else if (st === 1) { drawPane(c, 0); drawCrack(c, crack, calm.matches ? 1 : clamp((now - crack0) / 240, 0, 1), 0); }
    else drawTeeth(c, teeth, 0);
    c.restore();
    if (st >= 2 && shards.length) drawShards(c, (now - fall0) / 1000);
  }

  /* what happens */
  const words = () => String(o.title || 'Delete');
  const tell = (s) => { say.textContent = s; };
  const label = () => { hit.setAttribute('aria-label', st === 0 ? words() + ', behind glass. Press Enter to crack the glass' : st === 1 ? words() + ', glass cracked. Press Enter to break the glass' : st === 2 ? words() + '. The glass is broken. Press Enter to press the button' : words() + ', done'); hit.setAttribute('aria-disabled', st === 3 ? 'true' : 'false'); root.dataset.state = String(st); };
  const stopTimer = () => { clearTimeout(timer); timer = 0; };
  function crackIt(pt) {
    const g = G, m = 14 * g.u, x = clamp(pt ? pt[0] : g.gx + g.g * (.32 + Math.random() * .36), g.gx + m, g.gx + g.g - m), y = clamp(pt ? pt[1] : g.gy + g.g * (.3 + Math.random() * .4), g.gy + m, g.gy + g.g - m);
    crack = makeCrack(x, y); st = 1; crack0 = performance.now(); label(); tell('Glass cracked. Press Enter again to break it. A new pane comes in ' + o.wait + ' seconds.'); wake();
    stopTimer(); timer = setTimeout(() => { timer = 0; if (st === 1) swap(false); }, o.wait * 1000);
  }
  function breakIt() { stopTimer(); breakUpNow(); st = 2; fall0 = performance.now(); label(); tell('Glass broken. Press Enter to press the button: ' + words() + '. Escape puts the glass back.'); if (calm.matches) shards = []; wake(); }
  const breakUpNow = () => breakUp(crack);
  function pressIt() {
    st = 3; label(); press = { t0: performance.now(), a: pressV }; tell(words() + ': sent. Escape puts the glass back.');
    root.dispatchEvent(new CustomEvent('mt-delete', { bubbles: true, detail: { label: words() } })); if (calm.matches) { pressV = 1; draw(); } else wake();
  }
  function swap(fromLever) {
    stopTimer(); if (st === 0 && !fromLever) return; older = st === 1 ? { crack } : st >= 2 ? { teeth } : null; const was = st; st = 0; crack = null; shards = []; press = pressV > 0 ? { t0: performance.now(), a: pressV, up: true } : null; label();
    tell('New pane in. Press Enter to crack the glass.'); if (calm.matches || !was) { older = null; pressV = 0; press = null; slide0 = 0; draw(); glass(performance.now()); return; } slide0 = performance.now(); wake();
  }
  function pull() {
    if (lev) return; lev = { t0: performance.now(), fired: false }; if (calm.matches) { swap(true); lev = null; return; } wake();
  }
  const act = (e) => {
    if (slide0 && performance.now() - slide0 < 560) return; const pt = e && e.detail > 0 && lastPt ? lastPt : null;
    if (st === 0) crackIt(pt); else if (st === 1) breakIt(); else if (st === 2) { if (pt && Math.hypot(pt[0] - G.cx, pt[1] - G.cy) > G.rc + G.bz) return; pressIt(); }
  };

  /* frames, only while something moves */
  function tick(now) {
    beat = 0; let busy = false;
    if (crack0 && st === 1 && now - crack0 < 260) busy = true;
    if (st >= 2 && shards.length) { const t = (now - fall0) / 1000; shards = shards.filter((s) => s.cy + .5 * G.s * 4.2 * Math.max(0, t - s.t0) ** 2 + s.vy * Math.max(0, t - s.t0) < H + G.g); if (shards.length) busy = true; }
    if (slide0) { if (now - slide0 >= 560) { slide0 = 0; older = null; } else busy = true; }
    if (press) { const d = press.up ? 260 : 110, p = clamp((now - press.t0) / d, 0, 1), to = press.up ? 0 : 1; pressV = lerp(press.a, to, press.up ? out3(p) : p * (2 - p)); drawCap(); if (p >= 1) press = null; else busy = true; }
    if (lev) { const t = now - lev.t0; if (t < 170) levV = out3(t / 170); else if (t < 260) { levV = 1; if (!lev.fired) { lev.fired = true; swap(true); } } else { const r = (t - 260) / 1000; levV = clamp(Math.exp(-6.5 * r) * Math.cos(10 * r), -.18, 1); if (r > .62) { levV = 0; } } drawLever(); if (t >= 260 + 620) { levV = 0; lev = null; drawLever(); } else busy = true; }
    glass(now); if (busy && near && !gone) beat = requestAnimationFrame(tick);
  }
  function wake() { if (ready && !beat && near && !gone) beat = requestAnimationFrame(tick); }

  /* layout */
  function place() {
    const g = G; Object.assign(hit.style, { left: g.wx + 'px', top: g.wy + 'px', width: g.s + 'px', height: g.s + 'px' });
    const lw = 2 * 62 * g.k * g.u, lh = 2 * 106 * g.k * g.u, w = g.tall ? lh : lw, h = g.tall ? lw : lh; Object.assign(lever.style, { left: g.lcx - w / 2 + 'px', top: g.lcy - h / 2 + 'px', width: w + 'px', height: h + 'px' });
  }
  function build() {
    if (!W || !H || !ready) return; R = Math.min(2, devicePixelRatio || 1); const cw = Math.round(W * R), ch = Math.round(H * R);
    cvGL.width = cvGlass.width = cw; cvGL.height = cvGlass.height = ch; colours(); G = geometry(); place(); label();
    if (gl) { paint(); upload(tTxt, txtCv, 0); upload(tChip, chipCv, 1); draw(); }
    else { const c = cvGL.getContext('2d'); if (c) { c.setTransform(R, 0, 0, R, 0, 0); c.fillStyle = 'rgb(' + wall.map((v) => Math.round(v * 255)).join() + ')'; c.fillRect(0, 0, W, H); c.fillStyle = 'rgb(' + box.map((v) => Math.round(v * 255)).join() + ')'; if (G.tall) c.fillRect(0, 0, W, G.Y1); else c.fillRect(0, 0, G.X1, H); c.fillStyle = '#15130f'; c.fillRect(G.wx, G.wy, G.s, G.s); c.fillStyle = '#f3f1ea'; c.beginPath(); c.arc(G.cx, G.cy, G.rc, 0, 7); c.fill(); } }
    glass(performance.now());
  }
  const again = () => { if (rebuild) return; rebuild = requestAnimationFrame(() => { rebuild = 0; build(); }); };
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; if (ready) again(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { if (slide0 || press || lev || (st >= 2 && shards.length)) wake(); } else { cancelAnimationFrame(beat); beat = 0; } });
  const on = (el, t, f) => el.addEventListener(t, f), down = (e) => { const r = hit.getBoundingClientRect(), s = r.width / (hit.offsetWidth || 1); lastPt = [G.wx + (e.clientX - r.left) / s, G.wy + (e.clientY - r.top) / s]; };
  on(hit, 'pointerdown', down); on(hit, 'click', act); on(lever, 'click', pull); on(root, 'keydown', (e) => { if (e.key === 'Escape' && st !== 0) { e.preventDefault(); swap(true); } });
  on(hit, 'pointermove', (e) => { if (st < 2 || !G) return; const r = hit.getBoundingClientRect(), s = r.width / (hit.offsetWidth || 1); hit.style.cursor = st === 2 && Math.hypot(G.wx + (e.clientX - r.left) / s - G.cx, G.wy + (e.clientY - r.top) / s - G.cy) <= G.rc + G.bz ? 'pointer' : 'default'; });
  label();
  if (!open()) gl = null;
  document.fonts.load('400 60px "Special Gothic Expanded One"', 'All files go').then(() => { if (gone) return; ready = true; W = root.clientWidth; H = root.clientHeight; size.observe(root); eye.observe(root); build(); });
  return {
    update(v) { const was = { ...o }; o = { ...o, ...v }; if (o.wait !== was.wait && st === 1) { stopTimer(); timer = setTimeout(() => { timer = 0; if (st === 1) swap(false); }, o.wait * 1000); } if (ready) { build(); } },
    replay() { if (ready) swap(true); },
    destroy() { gone = true; stopTimer(); cancelAnimationFrame(beat); cancelAnimationFrame(rebuild); size.disconnect(); eye.disconnect(); if (gl) { gl.deleteTexture(tTxt); gl.deleteTexture(tChip); gl.getExtension('WEBGL_lose_context')?.loseContext(); } cvGL.width = cvGlass.width = 0; cvGL.replaceWith(cvOld); root.style.removeProperty('--focus-c'); delete root.dataset.state; say.textContent = ''; },
  };
}
