const FRAG = "#version 300 es\nprecision highp float;\nout vec4 oc;\nuniform vec2 uRes;\nuniform float uSw, uSh, uSeed, uAmount;\nuniform sampler2D uField, uInk;\nuniform vec3 uCotton, uWarm, uThread, uCrev, uInkC;\nuniform vec4 uCrease;\nuniform vec3 uSeam;\nuniform vec4 uPr[4];\nuniform vec2 uPF;\n\nfloat h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }\nvec2 h22(vec2 p) { float a = h21(p); return vec2(a, h21(p + a * 37.7 + 11.1)); }\nfloat vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }\n\nstruct Leg { float z, q, rr, lat, along, id; vec2 nn, mid; };\nconst vec3 LIGHT = vec3(-.5, -.62, .62);\n\nvoid put(Leg g, inout Leg a, inout Leg b) { if (g.z > a.z) { b = a; a = g; } else if (g.z > b.z) b = g; }\n\nvoid leg(vec2 F, vec2 c, float k, float dy, inout Leg a, inout Leg b) {\n  vec2 r = h22(c + uSeed);\n  float sd = k < .5 ? -1. : 1.;\n  vec2 o = vec2((c.x + .5 + (r.x - .5) * .2 + sin(c.y * .41 + c.x * 2.3 + uSeed) * .06) * uSw, (c.y + (r.y - .5) * .18) * uSh);\n  float lw = 1. + (h21(c + k * 3.7 + 5.5 + uSeed) - .5) * .22;\n  vec2 A = o + vec2(sd * .40 * uSw, -.16 * uSh), B = o + vec2(sd * .02 * uSw, 1.12 * uSh);\n  vec2 ba = B - A, pa = F - A;\n  float bl = length(ba), t = clamp(dot(pa, ba) / (bl * bl), 0., 1.);\n  vec2 dv = pa - ba * t;\n  float rr = .27 * uSw * lw * mix(1.08, .9, t);\n  float q = length(dv) / rr;\n  if (q > 1.) return;\n  Leg g;\n  g.q = q; g.rr = rr; g.nn = dv / rr; g.mid = (A + B) * .5; g.id = h21(c * 1.7 + k * 13.1 + uSeed);\n  g.lat = dot(dv, vec2(-ba.y, ba.x) / bl) / rr; g.along = t * bl;\n  g.z = sqrt(1. - q * q) + (g.id - .5) * .12 - (k < .5 ? 0. : .05) + (dy < -.5 ? .04 : 0.);\n  put(g, a, b);\n}\n\nfloat ridgeAt(vec2 P) {\n  float best = 0.;\n  for (int k = 0; k < 4; k++) {\n    vec4 pr = uPr[k];\n    if (pr.z <= 0.) continue;\n    vec2 d = (P - pr.xy) / vec2(uPF.x * .78, uPF.x);\n    float rho = length(d);\n    if (rho > 1.3) continue;\n    float n = vn(P / (uSw * .8) + pr.w) - .5;\n    float sx = d.x + .16 * d.y, sy = d.y + .05 * sin(d.x * 3.), c0 = clamp(sy, -.05, .42);\n    float dist = length(vec2(sx - .05 * c0, sy - c0));\n    float phase = dist * uPF.x / uPF.y * .93 + .35 * sin(d.x * 3.1 + .5) * dist + .18 * sin(d.y * 5. + d.x * 2.) + n * .16;\n    float rv = .5 + .5 * cos(phase * 6.2832);\n    float env = 1. - smoothstep(.72, 1., rho + n * .2);\n    float v = rv * env * 1.2 - (1. - pr.z) * .9;\n    best = max(best, smoothstep(.40, .52, v));\n  }\n  return best;\n}\n\nvec3 yarn(Leg g, vec2 P) {\n  vec2 w = (vec2(vn(g.mid / (uSw * 2.6) + uSeed), vn(g.mid / (uSw * 2.6) + 7.7 + uSeed)) - .5) * uSw * 2.0;\n  float a1 = textureLod(uField, (g.mid + w) / uRes, 0.).r, a2 = textureLod(uField, P / uRes, 0.).r;\n  float a = mix(a1, a2, .28) * uAmount;\n  float thr = .26 + .42 * h21(vec2(g.id * 91.7, 3.3)) + (vn(g.mid / (uSw * 9.) + 2.2 + uSeed) - .5) * .3;\n  float t = max(smoothstep(thr - .07, thr + .07, a), ridgeAt(P) * step(.001, uAmount) * min(1., uAmount * 2.));\n  return mix(uCotton, uWarm, t) * (1. + (h21(vec2(g.id * 53.1, 9.1)) - .5) * .10);\n}\n\nfloat lam(Leg g) {\n  float nz = sqrt(max(0., 1. - g.q * g.q));\n  return max(dot(normalize(vec3(g.nn, nz)), normalize(LIGHT)), 0.);\n}\n\nvec3 lit(Leg g, vec3 base) {\n  float nz = sqrt(max(0., 1. - g.q * g.q)), l = lam(g);\n  float ply = sin(g.along / (uSw * .5) * 6.2832 + g.lat * 1.7) * .5 + .5;\n  float s = (.36 + .86 * l) * (1. - .10 * ply * nz) * (.8 + .2 * smoothstep(1., .55, g.q));\n  return base * s + vec3(.10) * pow(l, 8.);\n}\n\nvoid main() {\n  vec2 P = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);\n  float sw = uSw, sh = uSh;\n  vec2 cT = vec2(cos(uCrease.z), sin(uCrease.z)), cN = vec2(-cT.y, cT.x);\n  float s = dot(P - uCrease.xy, cN), cw = uCrease.w, qs = s / cw;\n  vec2 F = P + cN * (.55 * s / (1. + qs * qs));\n  float yS = uSeam.x + uSeam.y * P.x + uSeam.z * sin(P.x / (uRes.x * .13) + 1.3);\n  float dS = F.y - yS;\n  F.y += .16 * sw * sin(F.x / (sw * 1.3) + 1.) * exp(-pow(dS / (sw * 1.2), 2.)) - .09 * max(dS, 0.);\n  F += vec2(sin(F.y / (sw * 6.3) + uSeed) * .06 * sw + (vn(F / (sw * 9.) + uSeed) - .5) * .2 * sw, (vn(F / (sw * 11.) + 3.1 + uSeed) - .5) * .16 * sh);\n  vec2 c0 = floor(F / vec2(sw, sh));\n  Leg a = Leg(-1., 1., 1., 0., 0., 0., vec2(0), vec2(0)), b = a;\n  for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {\n    vec2 c = c0 + vec2(float(dx), float(dy));\n    leg(F, c, 0., float(dy), a, b);\n    leg(F, c, 1., float(dy), a, b);\n  }\n  float grain = vn(F / (sw * .35) + uSeed) * .5 + vn(F / (sw * .11) + 4.) * .5;\n  vec3 crev = uCrev * (.78 + .5 * grain);\n  vec3 col = crev;\n  float lamA = 0., cov = 0.;\n  if (a.z >= 0.) {\n    vec3 ca = lit(a, yarn(a, P));\n    if (b.z >= 0.) ca = mix(lit(b, yarn(b, P)), ca, smoothstep(-.05, .05, a.z - b.z));\n    cov = 1. - smoothstep(1. - .8 / a.rr, 1., a.q);\n    col = mix(crev, ca, cov);\n    lamA = lam(a);\n    col *= .97 + .06 * (grain - .5) * 2.;\n    col = mix(col, vec3(1.), .09 * exp(-pow(s / (cw * .45), 2.)) * cov);\n  }\n  // the print: ink lies on the tops of the stitches, cracks across them and is worn through in places\n  float ia = textureLod(uInk, F / uRes, 0.).a;\n  if (ia > .02 && a.z >= 0.) {\n    float nz = sqrt(max(0., 1. - a.q * a.q));\n    float top = smoothstep(.10, .5, nz);\n    float nse = vn(F / (sw * .22) + uSeed);\n    float edge = smoothstep(.40, .60, ia + (nse - .5) * .30);\n    vec2 vp = F / (sw * 2.7), vi = floor(vp), vf = fract(vp);\n    float f1 = 9., f2 = 9., nid = 0.;\n    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {\n      vec2 g = vec2(float(i), float(j)), o = h22(vi + g + uSeed * .3), d = g + o - vf;\n      float dd = dot(d, d);\n      if (dd < f1) { f2 = f1; f1 = dd; nid = h21(vi + g + 9.3); } else if (dd < f2) f2 = dd;\n    }\n    float ed = sqrt(f2) - sqrt(f1);\n    float near = exp(-pow(s / (cw * 1.7), 2.));\n    float present = step(1. - (.07 + .30 * near), nid);\n    float crack = (1. - smoothstep(.008, .055, ed)) * present;\n    float wear = smoothstep(.76, .90, vn(F / (sw * .16) + uSeed));\n    float alpha = edge * top * (1. - crack * .92) * (1. - wear * .85);\n    vec3 under = yarn(a, P), ic = lit(a, uInkC * mix(vec3(1.), clamp(under / uCotton, .4, 1.6), .95)) * (.92 + .16 * grain);\n    col = mix(col, ic, alpha * .97);\n  }\n  // the hem: two rows of thread, the fabric drawn in a little between them\n  col *= 1. + .12 * exp(-pow((dS + sw * 1.5) / (sw * .9), 2.)) - .24 * exp(-pow((dS - sw * 1.3) / (sw * 1.2), 2.)) - .06 * smoothstep(0., sw * .8, dS);\n  for (int k = 0; k < 2; k++) {\n    float yk = yS + (float(k) - .5) * .95 * sw + sin(F.x / (sw * 7.) + float(k) * 2.1) * .05 * sw;\n    float per = 1.75 * sw, xx = F.x / per + float(k) * .46 + .2, id = floor(xx), ph = fract(xx);\n    float len = (.58 + .08 * h21(vec2(id, float(k) + 4.))) * per, cx = (ph - .5) * per, tr = .2 * sw, hl = len * .5 - tr;\n    vec2 dd = vec2(max(abs(cx) - hl, 0.), F.y - yk);\n    float d = length(dd) / tr;\n    col *= 1. - .34 * (1. - smoothstep(1., 2.6, d));\n    float tc = 1. - smoothstep(.75, 1.05, d);\n    if (tc > 0.) {\n      float ny = clamp(dd.y / tr, -1., 1.), nx = dd.x / tr * sign(cx);\n      vec3 N = normalize(vec3(nx * .8, ny, sqrt(max(0., 1. - min(1., nx * nx * .6 + ny * ny)))));\n      float l = max(dot(N, normalize(LIGHT)), 0.);\n      col = mix(col, uThread * (.45 + .9 * l) + vec3(.06) * pow(l, 6.), tc);\n    }\n  }\n  // the one crease: light on one side of the fold, shade on the other\n  col *= 1. + .42 * (s / (cw * .8)) * exp(-pow(s / (cw * .8), 2.)) * 2.;\n  oc = vec4(clamp(col, 0., 1.), 1.);\n}\n";

const VERT = '#version 300 es\nvoid main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }';
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lum = (c) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function mount(root, options = {}) {
  let o = { word: 'Volleyball', small: 'Tuesdays, hall 3', stay: 6, amount: 100, ...options };
  const q = (k) => root.querySelector('.mt-heat-touch__' + k), wordEl = q('word'), smallEl = q('small'), spot = q('spot'), say = q('say'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), on = (t, n, f, m) => t.addEventListener(n, f, { signal: stop.signal, ...m });
  const cv = document.createElement('canvas'), probe = document.createElement('i'), inkCv = document.createElement('canvas');
  cv.setAttribute('aria-hidden', 'true'); probe.hidden = true; root.insertBefore(cv, root.firstChild); root.append(probe);
  const had = { tab: root.getAttribute('tabindex'), role: root.getAttribute('role'), label: root.getAttribute('aria-label') };
  let gl = null, prog = null, U = {}, tField = null, tInk = null, lost = false;
  let W = 0, H = 0, R = 1, cw = 0, ch = 0, sw = 10, r0 = 40, csx = 4, csy = 4, gw = 0, gh = 0, GW = 0;
  let heat = null, tmp = null, dye = null, base = null, out = null;
  let beat = 0, last = 0, near = true, gone = false, ready = false, flat = false, calmTimer = 0, maxA = 0, maxH = 0, keyMode = false;
  let cols = { cotton: [255, 79, 160], warm: [255, 228, 92], thread: [29, 36, 96], ink: [29, 36, 96], crev: [14, 16, 40] };
  const ptr = { x: 0, y: 0, px: 0, py: 0, in: false, down: false, type: 'mouse', v: 0, dwell: 0, idle: 0 }, key = { x: 0, y: 0, px: 0, py: 0, on: false, v: 0, dwell: 0, held: new Set(), at: 0, enter: false };
  const D = 260, seed = 3.7;

  const rgb = (v) => { probe.style.color = ''; probe.style.color = v; const m = getComputedStyle(probe).color.match(/[\d.]+/g); return m ? m.slice(0, 3).map(Number) : [0, 0, 0]; };
  function colours() {
    const cs = getComputedStyle(root), get = (k, d) => rgb(cs.getPropertyValue(k).trim() || d);
    const cotton = get('--cotton', '#ff4fa0'), warm = get('--warm', '#ffe45c'), thread = get('--thread', '#1d2460');
    const ok = ratio(thread, cotton) >= 3.4;
    const dark = mixc(thread, [0, 0, 0], .72), pale = mixc(thread, [255, 255, 255], .93);
    const ink = ok ? thread : ratio(dark, cotton) >= ratio(pale, cotton) ? dark : pale;
    const crev = lum(thread) < lum(cotton) * .55 ? mixc(thread, [0, 0, 0], .45) : mixc(cotton, [0, 0, 0], .8);
    cols = { cotton, warm, thread, ink, crev };
    root.style.setProperty('--ink-c', 'rgb(' + ink.map(Math.round).join(',') + ')');
  }

  /* ---------- the print: words drawn once into their own picture, which the shader lays on the stitches ---------- */
  function splitWord(w) {
    const parts = w.split(/\s+/).filter(Boolean);
    if (parts.length > 1) { if (parts.length <= 3) return parts; const h = Math.ceil(parts.length / 2); return [parts.slice(0, h).join(' '), parts.slice(h).join(' ')]; }
    if (w.length < 7) return [w];
    const v = /[aeiouyAEIOUY]/; let s = Math.round(w.length * .58);
    for (let d = 0; d < 3; d++) for (const t of [s - d, s + d]) if (t > 2 && t < w.length - 2 && v.test(w[t - 1]) && !v.test(w[t])) return [w.slice(0, t), w.slice(t)];
    return [w.slice(0, s), w.slice(s)];
  }
  function drawInk() {
    inkCv.width = cw; inkCv.height = ch;
    const g = inkCv.getContext('2d'); g.clearRect(0, 0, cw, ch); g.setTransform(R, 0, 0, R, 0, 0); g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    const fam = ' "Hubot Sans", sans-serif', word = (o.word || '').trim(), small = (o.small || '').trim(), port = H > W * 1.05;
    const fontBig = (px) => '700 condensed ' + px + 'px' + fam;
    inkCv.bottom = 0;
    if (word) {
      const multi = port || word.length > 14, lines = multi ? splitWord(word) : [word]; let sy = port ? 1.18 : 1.2; const want = port ? .93 : multi ? .92 : .95;
      g.font = fontBig(100);
      const mt = lines.map((l) => { const m = g.measureText(l); return { w: m.width / 100, asc: Math.max(.6, m.actualBoundingBoxAscent / 100), desc: Math.max(0, m.actualBoundingBoxDescent / 100) }; });
      let fs = mt.map((m) => want * W / m.w);
      const room = H * (port ? .5 : .42);
      if (lines.length === 1) { sy = clamp(room / (mt[0].asc * fs[0]), .92, 1.5); fs[0] = Math.min(fs[0], room / (mt[0].asc * sy)); }
      else { const tot = () => fs.reduce((s, f, i) => s + (mt[i].asc + mt[i].desc * .5) * f * sy, 0); const k = Math.min(1, room / tot()); fs = fs.map((f) => f * k); }
      let y = lines.length === 1 ? H * .49 : H * .07 + mt[0].asc * fs[0] * sy;
      lines.forEach((l, i) => {
        const wd = mt[i].w * fs[i], x = (W - wd) / 2;
        g.save(); g.translate(x, y); g.scale(1, sy); g.font = fontBig(fs[i]); g.fillText(l, 0, 0); g.restore();
        if (i + 1 < lines.length) y += (mt[i].desc * .6) * fs[i] * sy + H * .022 + mt[i + 1].asc * fs[i + 1] * sy;
      });
      inkCv.bottom = y;
    }
    if (small) {
      g.font = '700 100px' + fam;
      const wantW = port ? .84 * W : .34 * W, cap = H * (port ? .05 : .085), block = H * (port ? .13 : .16), tot = g.measureText(small).width;
      const wrap = (n) => { const ws = small.split(/\s+/); if (n === 1 || ws.length < 2) return [small]; const o2 = []; let cur = ''; for (const w of ws) { const t = cur ? cur + ' ' + w : w; if (cur && g.measureText(t).width > tot / n * 1.1 && o2.length < n - 1) { o2.push(cur); cur = w; } else cur = t; } o2.push(cur); return o2; };
      let best = null;
      for (let n = 1; n <= 3; n++) { const ls = wrap(n), m = Math.max(...ls.map((l) => g.measureText(l).width)) / 100, fs = Math.min(wantW / m, cap, (W * .9) / m, block / (1.2 * ls.length)); if (!best || fs > best.fs * 1.04) best = { ls, fs }; }
      g.font = '700 ' + best.fs + 'px' + fam; if ('letterSpacing' in g) { g.letterSpacing = (best.fs * .012) + 'px'; g.wordSpacing = (best.fs * .1) + 'px'; }
      const y0 = port ? Math.min(H * .74, (inkCv.bottom || H * .5) + H * .075) : H * .6;
      best.ls.forEach((l, i) => g.fillText(l, W * (port ? .08 : .055), y0 + i * best.fs * 1.2));
    }
  }

  /* ---------- the old handprint, baked once: a hand with five fingers, a little smeared ---------- */
  function bakeHand() {
    base = new Float32Array(gw * gh);
    const c = document.createElement('canvas'); c.width = gw; c.height = gh; const g = c.getContext('2d');
    const port = H > W * 1.05, S = (port ? Math.min(W * .4, H * .19) : Math.min(W * .22, H * .32)) / csx, cx = (port ? .5 * W : .79 * W) / csx, cy = (port ? .875 * H : .70 * H) / csy;
    const hand = (dx, dy, rot, alpha) => {
      g.save(); g.translate(cx + dx * S, cy + dy * S); g.rotate(rot); g.scale(S, S); g.globalAlpha = alpha; g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round';
      g.beginPath(); g.roundRect(-.5, -.34, 1, .98, [.22, .22, .36, .36]); g.fill();
      for (const [x, len, wd, an] of [[-.395, .86, .165, -.16], [-.135, 1.04, .18, -.05], [.13, .98, .175, .05], [.385, .74, .15, .17]]) { g.lineWidth = wd; g.beginPath(); g.moveTo(x, -.24); g.lineTo(x + Math.sin(an) * len, -.24 - Math.cos(an) * len); g.stroke(); }
      g.lineWidth = .25; g.beginPath(); g.moveTo(-.4, .3); g.lineTo(-.86, -.22); g.stroke();
      g.restore();
    };
    hand(.012, .11, -.22, .3); hand(0, 0, -.22, 1);
    const a = g.getImageData(0, 0, gw, gh).data, f = new Float32Array(gw * gh);
    for (let i = 0; i < f.length; i++) f[i] = a[i * 4 + 3] / 255;
    for (let pass = 0; pass < 0; pass++) { const t = new Float32Array(f.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { let s = 0, n = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < gw && yy < gh) { s += f[yy * gw + xx]; n++; } } t[y * gw + x] = s / n; } f.set(t); }
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const n = .7 + .3 * Math.sin(x * .9 + Math.sin(y * .7) * 2) * Math.sin(y * .8 + x * .3); base[y * gw + x] = f[y * gw + x] * .76 * n; }
  }

  /* ---------- the warmth: a grid of heat, a lagging dye, and the ridges of a pressed finger ---------- */
  function grid() {
    const cell = Math.max(4, Math.sqrt(W * H / 90000)); gw = Math.max(8, Math.ceil(W / cell)); gh = Math.max(8, Math.ceil(H / cell)); csx = W / gw; csy = H / gh; GW = gw + 2;
    const n = GW * (gh + 2); heat = new Float32Array(n); tmp = new Float32Array(n); dye = new Float32Array(n); out = new Float32Array(gw * gh);
    bakeHand(); out.set(base);
  }
  const stamp = (x, y, r, e) => {
    const cx = x / csx + 1, cy = y / csy + 1, rx = r / csx, ry = r / csy, x0 = Math.max(1, Math.floor(cx - rx)), x1 = Math.min(gw, Math.ceil(cx + rx)), y0 = Math.max(1, Math.floor(cy - ry)), y1 = Math.min(gh, Math.ceil(cy + ry));
    for (let j = y0; j <= y1; j++) { const dy = (j - cy) / ry, dy2 = dy * dy; if (dy2 >= 1) continue; for (let i = x0; i <= x1; i++) { const dx = (i - cx) / rx, d2 = dx * dx + dy2; if (d2 >= 1) continue; const w = 1 - d2, k = j * GW + i, v = heat[k] + e * w * w; heat[k] = v > 1.6 ? 1.6 : v; } }
  };
  /** A finger pressed on the cloth: the ridges are worked out in the shader, so they stay sharp; here only where and when. */
  const prints = [];
  const printsNow = () => {
    const now = performance.now(), dur = Math.max(1.8, o.stay * .75) * 1000, a = new Float32Array(16);
    for (let i = prints.length - 1; i >= 0; i--) { const p = prints[i], age = (now - p.t) / dur, s = p.fixed ? 1 : age < .12 ? 1 : 1 - (age - .12) / .88; if (s <= 0) { prints.splice(i, 1); continue; } p.s = s; }
    prints.slice(-4).forEach((p, i) => { a[i * 4] = p.x * R; a[i * 4 + 1] = p.y * R; a[i * 4 + 2] = p.s; a[i * 4 + 3] = p.seed; });
    return a;
  };
  function print(x, y, fixed) {
    if (prints.length >= 4) prints.shift();
    prints.push({ x, y, t: performance.now(), s: 1, seed: Math.random() * 40, fixed: !!fixed });
    stamp(x, y, r0 * 1.1, .16);
  }
  function step(dt) {
    const tauH = Math.max(.25, o.stay * .3), sub = 2, h = dt / sub, kd = D * h / (csx * csy), decay = 1 - h / tauH;
    for (let s = 0; s < sub; s++) {
      for (let j = 1; j <= gh; j++) for (let i = 1, k = j * GW + 1; i <= gw; i++, k++) { const v = heat[k]; tmp[k] = (v + kd * (heat[k - 1] + heat[k + 1] + heat[k - GW] + heat[k + GW] - 4 * v)) * decay; }
      for (let j = 1; j <= gh; j++) { tmp[j * GW] = tmp[j * GW + 1]; tmp[j * GW + gw + 1] = tmp[j * GW + gw]; }
      for (let i = 0; i < GW; i++) { tmp[i] = tmp[GW + i]; tmp[(gh + 1) * GW + i] = tmp[gh * GW + i]; }
      const t = heat; heat = tmp; tmp = t;
    }
    const up = 1 - Math.exp(-dt / .32), down = dt / Math.max(.4, o.stay * .55);
    let mx = 0, mh = 0;
    for (let j = 1; j <= gh; j++) for (let i = 1, k = j * GW + 1, m = (j - 1) * gw; i <= gw; i++, k++, m++) {
      const u = heat[k]; let d = dye[k]; if (u > mh) mh = u;
      if (u > d) d += (u - d) * up; else { d -= down; if (d < u) d = u; }
      dye[k] = d; if (d > mx) mx = d; const b = base[m]; out[m] = d > b ? d : b;
    }
    maxA = mx; maxH = mh;
  }
  function clearAll() { heat.fill(0); tmp.fill(0); dye.fill(0); prints.length = 0; out.set(base); maxA = maxH = 0; }

  /* ---------- the hand at work ---------- */
  function touch(s, dt) {
    const dx = s.x - s.px, dy = s.y - s.py, L = Math.hypot(dx, dy), v = L / dt;
    s.v += (v - s.v) * Math.min(1, dt * 10);
    if (s.v < 140) s.dwell += dt; else s.dwell = Math.max(0, s.dwell - dt * 2.5);
    const dw = 1 - Math.exp(-s.dwell / 2.4), fast = smooth(200, 1500, s.v), tauH = Math.max(.25, o.stay * .3);
    const rad = r0 * (1 + 2.4 * dw) * (1 - .5 * fast), A = 1.25 / tauH * (.75 + .55 * dw) * (1 - .8 * fast), n = clamp(Math.ceil(L / (rad * .35)), 1, 40);
    const e = (A * dt + .95 * L / (rad * .35) * (.4 + .6 * fast)) / n;
    for (let m = 1; m <= n; m++) { const t = m / n; stamp(s.px + dx * t, s.py + dy * t, rad, e); }
    s.px = s.x; s.py = s.y;
    return rad;
  }
  function tick(ms) {
    beat = 0; const dt = Math.min(.033, Math.max(0, ms - last) / 1000 || .016); last = ms;
    const moved = [];
    if (key.held.size && key.on) { const sp = .32 * Math.min(W, H * 1.6) * dt, ax = (key.held.has('ArrowRight') ? 1 : 0) - (key.held.has('ArrowLeft') ? 1 : 0), ay = (key.held.has('ArrowDown') ? 1 : 0) - (key.held.has('ArrowUp') ? 1 : 0); key.x = clamp(key.x + ax * sp, 0, W); key.y = clamp(key.y + ay * sp, 0, H); }
    if (o.amount > 0) {
      if (ptr.in && (ptr.type !== 'touch' || ptr.down)) { ptr.idle += dt; if (ptr.idle < 16) touch(ptr, dt); } 
      if (key.on) { const r = touch(key, dt); moved.push(r); if (keyMode) place(r); }
    }
    step(dt); draw();
    const busy = (o.amount > 0 && ((ptr.in && (ptr.type !== 'touch' || ptr.down) && ptr.idle < 16) || key.on)) || maxA > .09 || maxH > .05 || prints.length > 0;
    if (busy && near && !gone) beat = requestAnimationFrame(tick); else if (!busy) { clearAll(); draw(); }
  }
  function wake() { if (!ready || still.matches || !o.amount) return; if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } }
  function calm() { if (calmTimer) clearTimeout(calmTimer); calmTimer = setTimeout(() => { calmTimer = 0; if (!gone) { clearAll(); draw(); } }, clamp(o.stay * 1000, 1500, 8000)); }
  function settle(x, y, px, py, printIt) {
    const L = Math.hypot(x - px, y - py), n = clamp(Math.ceil(L / (r0 * .4)), 1, 40);
    for (let m = 1; m <= n; m++) { const t = m / n; stamp(px + (x - px) * t, py + (y - py) * t, r0 * 1.1, 1.3); }
    for (let k = 0; k < dye.length; k++) if (heat[k] > dye[k]) dye[k] = heat[k]; heat.fill(0);
    if (printIt) print(x, y, true);
    for (let j = 1; j <= gh; j++) for (let i = 1; i <= gw; i++) { const k = j * GW + i, a = dye[k], b = base[(j - 1) * gw + i - 1]; out[(j - 1) * gw + i - 1] = a > b ? a : b; }
    draw(); calm();
  }
  function place(r) { spot.style.transform = 'translate(' + key.x.toFixed(1) + 'px,' + key.y.toFixed(1) + 'px)'; spot.style.setProperty('--r', ((r || r0) * .8).toFixed(1) + 'px'); }

  /* ---------- the picture ---------- */
  function build() {
    if (flat) return;
    cv.width = cw; cv.height = ch;
    if (!gl) {
      gl = cv.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: false });
      if (!gl) { flat = true; root.removeAttribute('data-ready'); return; }
      const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return gl.getShaderParameter(x, gl.COMPILE_STATUS) ? x : null; };
      const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
      prog = gl.createProgram(); if (vs && fs) { gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog); }
      if (!vs || !fs || !gl.getProgramParameter(prog, gl.LINK_STATUS)) { flat = true; gl = null; root.removeAttribute('data-ready'); return; }
      for (const k of ['uRes', 'uSw', 'uSh', 'uSeed', 'uAmount', 'uField', 'uInk', 'uCotton', 'uWarm', 'uThread', 'uCrev', 'uInkC', 'uCrease', 'uSeam', 'uPr', 'uPF']) U[k] = gl.getUniformLocation(prog, k);
      tField = gl.createTexture(); tInk = gl.createTexture();
      for (const t of [tField, tInk]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    }
    gl.bindTexture(gl.TEXTURE_2D, tField); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, gw, gh, 0, gl.RED, gl.FLOAT, out);
    drawInk(); gl.bindTexture(gl.TEXTURE_2D, tInk); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inkCv);
    root.setAttribute('data-ready', '');
    statics();
  }
  function statics() {
    if (!gl) return; const port = H > W * 1.05, f = (c) => c.map((v) => v / 255);
    gl.useProgram(prog); gl.uniform2f(U.uRes, cw, ch); gl.uniform1f(U.uSw, sw * R); gl.uniform1f(U.uSh, sw * R * .86); gl.uniform1f(U.uSeed, seed); gl.uniform1f(U.uAmount, o.amount / 100);
    gl.uniform1i(U.uField, 0); gl.uniform1i(U.uInk, 1); gl.uniform3fv(U.uCotton, f(cols.cotton)); gl.uniform3fv(U.uWarm, f(cols.warm)); gl.uniform3fv(U.uThread, f(cols.thread)); gl.uniform3fv(U.uCrev, f(cols.crev)); gl.uniform3fv(U.uInkC, f(cols.ink));
    gl.uniform4f(U.uCrease, (port ? .5 : .60) * cw, (port ? .52 : .47) * ch, port ? -.55 : -.30, sw * R * 3.2);
    gl.uniform2f(U.uPF, r0 * 2.4 * R, sw * R * 1.15);
    gl.uniform3f(U.uSeam, (port ? .885 : .845) * ch, -.005, .004 * ch);
  }
  function draw() {
    if (!gl || !ready || lost) return;
    gl.viewport(0, 0, cw, ch); gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tField); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gw, gh, gl.RED, gl.FLOAT, out);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tInk);
    gl.uniform4fv(U.uPr, printsNow());
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function words() { wordEl.textContent = o.word; smallEl.textContent = o.small; say.textContent = ''; }
  function relayout() {
    if (!W || !H) return;
    R = Math.min(2, devicePixelRatio || 1); const px = W * H * R * R; if (px > 3.4e6) R = Math.max(1, Math.sqrt(3.4e6 / (W * H)));
    cw = Math.round(W * R); ch = Math.round(H * R); sw = clamp(Math.min(W, H * 1.6) / 120, 6.6, 13.5); r0 = clamp(Math.min(W, H) * .065, 22, 60);
    key.x = key.px = W * .5; key.y = key.py = H * .5;
    colours(); grid(); ready = true; build(); draw(); if (keyMode) place(r0);
  }

  /* ---------- pointer and keys ---------- */
  const where = (e) => { const b = root.getBoundingClientRect(), k = root.offsetWidth / (b.width || 1); return [(e.clientX - b.left) * k, (e.clientY - b.top) * k]; };
  const announce = (x, y) => { say.textContent = ''; say.textContent = 'Fingerprint left on the cloth'; root.dispatchEvent(new CustomEvent('mt-print', { bubbles: true, detail: { x: +(x / W).toFixed(3), y: +(y / H).toFixed(3), word: o.word } })); };
  on(root, 'pointermove', (e) => { if (!ready || !o.amount) return; const [x, y] = where(e); if (!ptr.in) { ptr.px = x; ptr.py = y; ptr.v = 0; ptr.dwell = 0; } ptr.in = true; ptr.type = e.pointerType; ptr.x = x; ptr.y = y; ptr.idle = 0; if (keyMode) { keyMode = false; root.removeAttribute('data-keys'); } if (still.matches) { if (ptr.type !== 'touch' || ptr.down) { settle(x, y, ptr.px, ptr.py, false); ptr.px = x; ptr.py = y; } } else if (ptr.type !== 'touch' || ptr.down) wake(); });
  on(root, 'pointerdown', (e) => { if (!ready || !o.amount || e.button > 0) return; const [x, y] = where(e); ptr.in = true; ptr.down = true; ptr.type = e.pointerType; ptr.x = ptr.px = x; ptr.y = ptr.py = y; ptr.idle = 0; ptr.v = 0; ptr.dwell = 0; if (keyMode) { keyMode = false; root.removeAttribute('data-keys'); } announce(x, y); if (still.matches) settle(x, y, x, y, true); else { print(x, y); wake(); } });
  const lift = (e) => { ptr.down = false; if (e.type !== 'pointerup' || e.pointerType === 'touch') { ptr.in = false; } };
  on(root, 'pointerup', lift); on(root, 'pointercancel', lift); on(root, 'pointerleave', () => { ptr.in = false; ptr.down = false; });
  const dirs = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  on(root, 'keydown', (e) => {
    if (!ready || !o.amount || e.altKey || e.ctrlKey || e.metaKey) return;
    const go = dirs.includes(e.key), hit = e.key === 'Enter' || e.key === ' ';
    if (!go && !hit) return; e.preventDefault();
    if (!keyMode) { keyMode = true; root.setAttribute('data-keys', ''); key.px = key.x; key.py = key.y; key.v = 0; key.dwell = 0; place(r0); }
    if (e.repeat) return;
    if (go) key.held.add(e.key); if (hit) { key.enter = true; key.at = performance.now(); }
    key.on = key.enter || key.held.size > 0;
    if (still.matches) { settle(key.x, key.y, key.x, key.y, false); if (go) { key.x = clamp(key.x + (e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0) * W * .06, 0, W); key.y = clamp(key.y + (e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0) * H * .06, 0, H); place(r0); settle(key.x, key.y, key.x, key.y, false); } } else wake();
  });
  on(root, 'keyup', (e) => {
    if (dirs.includes(e.key)) key.held.delete(e.key);
    if (e.key === 'Enter' || e.key === ' ') { if (key.enter && performance.now() - key.at < 260) { announce(key.x, key.y); if (still.matches) settle(key.x, key.y, key.x, key.y, true); else { print(key.x, key.y); wake(); } } key.enter = false; }
    key.on = key.enter || key.held.size > 0;
  });
  on(root, 'blur', () => { key.held.clear(); key.enter = false; key.on = false; keyMode = false; root.removeAttribute('data-keys'); });

  /* ---------- start ---------- */
  root.setAttribute('tabindex', '0'); root.setAttribute('role', 'group'); root.setAttribute('aria-label', 'Touch trail. Hold Enter to warm the cloth, arrow keys move the spot, a quick press of Enter leaves a fingerprint.');
  words();
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; relayout(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { if (maxA > .09 || maxH > .05 || prints.length || ptr.in || key.on) wake(); } else { cancelAnimationFrame(beat); beat = 0; } });
  on(cv, 'webglcontextlost', (e) => { e.preventDefault(); lost = true; cancelAnimationFrame(beat); beat = 0; });
  on(cv, 'webglcontextrestored', () => { lost = false; gl = null; prog = null; build(); draw(); });
  document.fonts.load('900 100px "Hubot Sans"', 'Volleyball').then(() => document.fonts.load('700 100px "Hubot Sans"', 'Tuesdays')).then(() => { if (gone) return; size.observe(root); eye.observe(root); });
  return {
    update(v) {
      const was = o; o = { ...o, ...v };
      words(); if (!W) return; colours();
      if (o.word !== was.word || o.small !== was.small) { drawInk(); if (gl) { gl.bindTexture(gl.TEXTURE_2D, tInk); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, inkCv); } }
      statics(); if (!o.amount) clearAll(); draw();
    },
    destroy() {
      gone = true; cancelAnimationFrame(beat); clearTimeout(calmTimer); stop.abort(); size.disconnect(); eye.disconnect();
      if (gl) { const x = gl.getExtension('WEBGL_lose_context'); gl.deleteTexture(tField); gl.deleteTexture(tInk); gl.deleteProgram(prog); if (x) x.loseContext(); }
      cv.remove(); probe.remove(); root.removeAttribute('data-ready'); root.removeAttribute('data-keys'); root.style.removeProperty('--ink-c'); spot.style.transform = ''; spot.style.removeProperty('--r');
      for (const [k, v] of [['tabindex', had.tab], ['role', had.role], ['aria-label', had.label]]) { if (v === null) root.removeAttribute(k); else root.setAttribute(k, v); }
      wordEl.textContent = ''; smallEl.textContent = ''; say.textContent = '';
    },
  };
}
