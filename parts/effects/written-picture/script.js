// A picture becomes a page of running text. Your words run line by line through the whole picture; where the picture is light the letters are fat and wide,
// where it is dark they are thin and narrow, down to a hairline and at last nothing but the ground. Every pixel decides for itself: the picture's brightness
// at that pixel moves the cut through the distance field of the letter standing there, so a weight can change inside a word and even inside one letter
// where the edge of a shape crosses it. The cut is calibrated by measurement: the real letters are drawn at twenty weights, the ink each one gives is read back,
// and the table that turns brightness (in linear light) into weight is made from that. The pointer is a reading glass: the text itself bulges, no copy on top.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const lumOf = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));

const FACE = 'Science Gothic';
const EM = 56, SPREAD = 0.34, ACOLS = 16, ASC = 0.8, DESC = 0.27;
const FONT = `500 ${EM}px "${FACE}", sans-serif`;
const PADX = Math.ceil(SPREAD * EM) + 2;
const STEPS = 20, LUTN = 1024;
const WORDS = 'Look closely at a picture and it stops being one thing. A face turns into small patches of light, a sky into a slow change from warm to cool, and every edge into a decision somebody made. Step back and the patches join again. This is how every picture is read: first as a whole, in one glance, and then slowly, one part at a time, with the eye going back to the places that were not quite finished. The trick is to trust both views. Come close for the grain, the brush, the crease in the paper. Move away for the weight, the balance, the quiet corner where nothing happens. A picture is a long sentence read at two distances, and it only makes sense when you have stood at both.';

// ---------------------------------------------------------------- shaders
const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D photo, atlas, cols, lutT, rest;
uniform vec2 dim, box, uvA, uvB, texN, atlasN, tile, calCell, lv, colsN;
uniform float air, dpr, S, pitch, baseY, tileBase, thr0, rev, fade, amt, cmax, fatThr;
uniform vec3 groundL, inkL;
uniform vec4 lens, lensR;
uniform int mode, nspp;
out vec4 outC;
const float EMPX = ${EM}., SPREADEM = ${SPREAD.toFixed(3)};
const int ACOLS = ${ACOLS};
const vec2 OFF[4] = vec2[4](vec2(-.125, -.375), vec2(.375, -.125), vec2(.125, .375), vec2(-.375, .125));
const vec3 PAPER = vec3(1.), PRINT = vec3(.006, .006, .009);

vec3 enc(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }

// weight index s (0 nothing, 1 solid) -> how far the cut has moved (0 hairline, 1 fattest), width of the letter, strength of a hairline
void style(float s, out float u, out float xs, out float al) {
  const float sa = .12;
  al = smoothstep(0., sa, s);
  u = clamp((s - sa) / (1. - sa), 0., 1.);
  xs = mix(.7, 1.12, s * s * (3. - 2. * s));
}

// how far inside the cut one letter stands at this point (em): the cut of a hairline is a share of that letter's own stroke, so every letter thins out and vanishes together
float glyphM(vec4 g, float tx, float ly, float xs, float u, float rd) {
  int id = int(g.x + .5);
  if (id == 0) return -1.;
  float lx = tx - (g.y + g.z * .5);
  vec2 a = vec2(tile.x * .5 + lx / (S * xs) * EMPX, tileBase + ly / S * EMPX);
  if (a.x < 1. || a.y < 1. || a.x > tile.x - 1. || a.y > tile.y - 1.) return -1.;
  vec2 o = vec2(float(id % ACOLS), float(id / ACOLS)) * tile;
  float d = (textureLod(atlas, (o + a) / atlasN, 0.).r - .5) * 2. * SPREADEM;
  return d - mix(mix(thr0 * g.w, fatThr, u), .006, rd);
}

// ink at one point of the text (in text pixels): three letters are looked at, the one that stands there and its neighbours, because a fat letter reaches over its cell
float inkAt(vec2 T, float u, float xs, float al, float rd, float aaT) {
  float ln = floor(T.y / pitch);
  if (ln < 0. || ln >= colsN.y) return 0.;
  float ly = T.y - ln * pitch - baseY;
  int row = int(ln);
  vec4 g0 = texelFetch(cols, ivec2(clamp(int(floor(T.x)), 0, int(colsN.x) - 1), row), 0);
  float d = glyphM(g0, T.x, ly, xs, u, rd);
  float px = g0.y - .5;
  if (px >= 0.) d = max(d, glyphM(texelFetch(cols, ivec2(int(px), row), 0), T.x, ly, xs, u, rd));
  float nx = g0.y + g0.z + .5;
  if (nx < colsN.x) d = max(d, glyphM(texelFetch(cols, ivec2(int(nx), row), 0), T.x, ly, xs, u, rd));
  float dpx = d * S * mix(1., xs, .5);
  return al * clamp(dpx / aaT + .5, 0., 1.);
}

vec3 shade(vec2 P, float lod, bool useLens) {
  vec2 T = P; float qp = 1., g = 0.;
  if (useLens) {
    vec2 d = P - lens.xy; float r = length(d);
    float op = max(lens.z, 0.), Rc = lensR.x, Ro = lensR.y, M = lensR.z;
    float t = clamp((r - Rc) / (Ro - Rc), 0., 1.);
    float w = 1. - t * t * (3. - 2. * t);
    float k = 1. - (1. - 1. / M) * op * w;
    float kp = (1. - 1. / M) * op * 6. * t * (1. - t) / (Ro - Rc);
    T = lens.xy + d * k;
    qp = k + r * kp;
    g = op * (1. - smoothstep(Rc * .78, Rc * 1.45, r));
  }
  vec2 uv = P * uvA + uvB;
  vec3 pic = textureLod(photo, clamp(uv, 0., 1.), lod).rgb;
  float ext = max(max(-uv.x, uv.x - 1.), max(-uv.y, uv.y - 1.));
  // letters are coarser than a photograph: what stands out from its surroundings is made to stand out more, and the shadows are lifted a little, as an engraver would
  float y0 = pow(clamp((lum(pic) - lv.x) * lv.y, 0., 1.), .4545), yb = pow(clamp((lum(textureLod(photo, clamp(uv, 0., 1.), lod + 4.6).rgb) - lv.x) * lv.y, 0., 1.), .4545);
  float yn = pow(clamp((y0 + 1.35 * (y0 - yb)) * 1.07 - .055, 0., 1.), 1.75) * (1. - mix(smoothstep(0., .03, ext), smoothstep(-.035, 0., ext), air));
  float yg = lum(groundL), yi = lum(inkL);
  float yt = min(yg, yi) + yn * abs(yi - yg);
  float c = clamp((yt - yg) / (yi - yg), 0., 1.) * cmax;
  float order = (P.y / pitch + P.x / box.x) / colsN.y;
  float vis = clamp((rev * 1.03 - order) / .03, 0., 1.) * fade;
  float s = textureLod(lutT, vec2((c * ${LUTN - 1}. + .5) / ${LUTN}., .5), 0.).r;
  float u, xs, al; style(s, u, xs, al);
  xs = mix(xs, 1., g); al = mix(al, 1., g);
  float cov = inkAt(T, u, xs, al, g, (1. / dpr) * qp);
  vec3 txt = mix(mix(groundL, PAPER, g), mix(inkL, PRINT, g), cov);
  return mix(pic, txt, mix(amt * vis, 1., g));
}

void main() {
  vec2 fc = gl_FragCoord.xy;
  if (mode == 2) {
    vec2 cell = floor(fc / calCell), loc = fc - cell * calCell;
    float s = pow(float(int(cell.y) * 5 + int(cell.x)) / ${STEPS - 1}., 1.8);
    float u, xs, al; style(s, u, xs, al);
    float acc = 0.;
    for (int i = 0; i < nspp; i++) acc += inkAt((loc + OFF[i]) / dpr, u, xs, al, 0., 1. / dpr);
    outC = vec4(acc / float(nspp), 0., 0., 1.);
    return;
  }
  bool lensOn = mode == 1 && lens.z > .0005;
  vec2 Pc = vec2(fc.x, dim.y - fc.y) / dpr;
  if (lensOn && length(Pc - lens.xy) >= lensR.y) { outC = texelFetch(rest, ivec2(fc), 0); return; }
  if (mode == 1 && !lensOn) { outC = texelFetch(rest, ivec2(fc), 0); return; }
  float lod = max(0., log2(max(uvA.x * texN.x, uvA.y * texN.y) / dpr) - .6);
  vec3 acc = vec3(0.);
  for (int i = 0; i < nspp; i++) {
    vec2 o = nspp == 1 ? vec2(0.) : OFF[nspp == 2 ? i * 2 : i];
    acc += shade(vec2(fc.x + o.x, dim.y - fc.y + o.y) / dpr, lod, lensOn);
  }
  outC = vec4(enc(acc / float(nspp)), 1.);
}`;

// ---------------------------------------------------------------- the letters
function edt1d(grid, off, stride, len, f, v, z) {
  const INF = 1e20;
  v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = grid[off];
  for (let q = 1, k = 0, s = 0; q < len; q++) {
    f[q] = grid[off + q * stride]; const q2 = q * q;
    do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < len; q++) { while (z[k + 1] < q) k++; const r = v[k], d = q - r; grid[off + q * stride] = f[r] + d * d; }
}
const atlases = new Map();
/** One distance field per letter, exact to a fraction of a pixel (the coverage of the edge pixels is used), packed in one sheet. Slices of a few letters per frame. */
function* buildAtlas(chars, fontOk) {
  const key = `${chars.join('')}|${fontOk ? 1 : 0}`;
  if (atlases.has(key)) return atlases.get(key);
  const cv = document.createElement('canvas'), c = cv.getContext('2d', { willReadFrequently: true });
  c.font = FONT;
  const adv = [c.measureText(' ').width / EM]; let maxAdv = 0;
  for (const ch of chars) { const a = c.measureText(ch).width; adv.push(a / EM); maxAdv = Math.max(maxAdv, a); }
  const CW = Math.ceil(maxAdv) + 2 * PADX, BASE = PADX + Math.ceil(ASC * EM), CH = BASE + Math.ceil(DESC * EM) + PADX;
  const n = chars.length + 1, rows = Math.ceil(n / ACOLS), AW = CW * ACOLS, AH = CH * rows;
  const data = new Uint8Array(AW * AH);
  cv.width = CW; cv.height = CH; c.font = FONT; c.textBaseline = 'alphabetic'; c.fillStyle = '#fff';
  const outer = new Float64Array(CW * CH), inner = new Float64Array(CW * CH), m = Math.max(CW, CH), f = new Float64Array(m), v = new Uint16Array(m), z = new Float64Array(m + 1);
  const maxima = []; let t0 = performance.now();
  for (let i = 0; i < chars.length; i++) {
    c.clearRect(0, 0, CW, CH); c.fillText(chars[i], (CW - adv[i + 1] * EM) / 2, BASE);
    const px = c.getImageData(0, 0, CW, CH).data;
    for (let k = 0; k < CW * CH; k++) {
      const a = px[k * 4 + 3] / 255;
      if (a >= 1) { outer[k] = 0; inner[k] = 1e20; } else if (a <= 0) { outer[k] = 1e20; inner[k] = 0; } else { const d = 0.5 - a; outer[k] = d > 0 ? d * d : 0; inner[k] = d < 0 ? d * d : 0; }
    }
    for (let x = 0; x < CW; x++) { edt1d(outer, x, CW, CH, f, v, z); edt1d(inner, x, CW, CH, f, v, z); }
    for (let y = 0; y < CH; y++) { edt1d(outer, y * CW, 1, CW, f, v, z); edt1d(inner, y * CW, 1, CW, f, v, z); }
    const id = i + 1, ox = (id % ACOLS) * CW, oy = Math.floor(id / ACOLS) * CH; let mx = 0;
    for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
      const k = y * CW + x, d = Math.sqrt(inner[k]) - Math.sqrt(outer[k]); if (d > mx) mx = d;
      data[(oy + y) * AW + ox + x] = Math.round(clamp(0.5 + d / (2 * SPREAD * EM), 0, 1) * 255);
    }
    maxima.push(mx / EM);
    if (performance.now() - t0 > 9) { yield; t0 = performance.now(); }
  }
  const per = maxima.slice(); maxima.sort((a, b) => a - b);
  const out = { data, AW, AH, CW, CH, BASE, adv, chars, maxima: per, id: new Map(chars.map((ch, i) => [ch, i + 1])), stem: maxima.length ? maxima[maxima.length >> 1] : 0.045 };
  if (atlases.size > 4) atlases.delete(atlases.keys().next().value);
  atlases.set(key, out);
  return out;
}

const swatch = (() => { let g = null; return () => (g ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })); })();
function rgbOf(text, fallback) {
  const g = swatch(); g.clearRect(0, 0, 1, 1); g.fillStyle = fallback; g.fillStyle = text || fallback; g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255];
}

export function mount(root, options = {}) {
  let o = { amount: 100, size: 8.5, swap: false, text: '', ...options };
  const off = new AbortController();
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-written-picture__sheet' });
  canvas.setAttribute('aria-hidden', 'true');
  const bench = Object.assign(document.createElement('div'), { className: 'mt-written-picture__bench', tabIndex: 0 });
  bench.setAttribute('role', 'application');
  bench.setAttribute('aria-label', 'Reading glass on the picture. Arrow keys move it, Enter writes the picture again.');
  root.append(bench);

  let media = null, gl = null, prog = null, U = null, fbo = null, calFbo = null, texPhoto = null, texAtlas = null, texCols = null, texLut = null, texRest = null, texCal = null, texNone = null;
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, Se = 10, pitch = 10.2, fit = { uvA: [1, 1], uvB: [0, 0], n: [1, 1] };
  let atlas = null, atlasFont = false, words = '', laid = { Wc: 0, rows: 0 }, cmax = 0.88, levels = [0, 1], air = false;
  let ready = false, broken = false, dead = false, seen = false, started = false, live = false, boots = 0;
  let colors = null, colorKey = '', dirty = true, restQ = 0, finalQ = 0, raf = 0, last = 0, lastBox = null;
  let rev = 0, fade = 1, write = null;
  const lens = { x: 0, y: 0, vx: 0, vy: 0, gx: 0, gy: 0, open: 0, vo: 0, near: false, keys: false };

  const later = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); };

  function pickMedia() {
    let best = null, area = 0;
    for (const m of root.querySelectorAll('img, video, canvas')) {
      if (m === canvas) continue;
      const a = m.offsetWidth * m.offsetHeight; if (a > area) { best = m; area = a; }
    }
    return area >= 48 * 48 ? best : null;
  }

  // ---- colours: the page wins, any pair stays rich
  function readColors() {
    const cs = getComputedStyle(root);
    const g = cs.getPropertyValue('--ground').trim(), i = cs.getPropertyValue('--ink').trim();
    const key = `${g}|${i}|${o.swap ? 1 : 0}`; if (key === colorKey && colors) return false;
    colorKey = key;
    let ground = rgbOf(g, '#0e1f4d'), ink = rgbOf(i, '#f4e58a');
    if (o.swap) [ground, ink] = [ink, ground];
    const lg = lumOf(ground.map(toLin)), li = lumOf(ink.map(toLin));
    if (Math.abs(lg - li) < 0.2) { const t = lg > 0.18 ? 0 : 1; ink = ink.map((v) => mix(v, t, 0.85)); }
    colors = { ground: ground.map(toLin), ink: ink.map(toLin) };
    return true;
  }

  // ---- the picture
  function fitOf() {
    const m = media; let nw = 0, nh = 0;
    if (m.localName === 'img') { nw = m.naturalWidth; nh = m.naturalHeight; } else if (m.localName === 'video') { nw = m.videoWidth; nh = m.videoHeight; } else { nw = m.width; nh = m.height; }
    nw ||= W; nh ||= H;
    const cs = getComputedStyle(m); const f = m.localName === 'canvas' && (!cs.objectFit || cs.objectFit === 'fill') ? 'fill' : cs.objectFit || 'fill';
    let sx = W / nw, sy = H / nh;
    if (f === 'cover') { const whole = Math.min(sx, sy); sx = sy = Math.max(sx, sy); if (air) sx = sy = Math.max(whole, sx * 0.87); } else if (f === 'contain') sx = sy = Math.min(sx, sy); else if (f === 'none') sx = sy = 1; else if (f === 'scale-down') sx = sy = Math.min(1, Math.min(sx, sy));
    const pos = (cs.objectPosition || '50% 50%').split(/\s+/);
    const at = (t, free) => { if (t === undefined || t === 'center') return 0.5 * free; if (t === 'left' || t === 'top') return 0; if (t === 'right' || t === 'bottom') return free; return t.endsWith('%') ? parseFloat(t) / 100 * free : parseFloat(t) || 0.5 * free; };
    const ox = at(pos[0], W - nw * sx), oy = at(pos[1] ?? pos[0], H - nh * sy);
    fit = { uvA: [1 / (nw * sx), 1 / (nh * sy)], uvB: [-ox / (nw * sx), -oy / (nh * sy)], n: [nw, nh] };
  }
  // black and white of the picture, in linear light, from a small copy: the weights use the whole range however dark or pale the picture was
  function measure() {
    levels = [0, 1]; air = false;
    try {
      const n = 80, cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d', { willReadFrequently: true });
      c.drawImage(media, 0, 0, n, n);
      const d = c.getImageData(0, 0, n, n).data, l = [];
      for (let i = 0; i < d.length; i += 4) l.push(lumOf([toLin(d[i] / 255), toLin(d[i + 1] / 255), toLin(d[i + 2] / 255)]));
      l.sort((a, b) => a - b);
      const lo = l[Math.floor(l.length * 0.15)], hi = Math.max(l[Math.floor(l.length * 0.985)], lo + 0.04);
      levels = [lo, 1 / (hi - lo)];
      let rim = 0, dark = 0; for (let i = 0; i < n; i++) for (const k of [i, (n - 1) * n + i, i * n, i * n + n - 1]) { rim++; const v = lumOf([toLin(d[k * 4] / 255), toLin(d[k * 4 + 1] / 255), toLin(d[k * 4 + 2] / 255)]); if ((v - lo) / (hi - lo) < 0.05) dark++; }
      air = dark / rim > 0.86;                                       // a thing on a plain dark ground: nobody sees where the picture ends, so it may keep some distance from the edge
    } catch { /* a picture from another website cannot be measured: it is used as it is */ }
    if (W) fitOf();
  }
  const sourceReady = () => !!media && (media.localName === 'img' ? media.complete && media.naturalWidth > 0 : media.localName === 'video' ? media.readyState >= 2 : media.width > 0 && media.height > 0);

  // ---- the page of text
  function clean() {
    const raw = String(o.text || '').replace(/\s+/g, ' ').trim() || WORDS;
    return [...raw].slice(0, 4000);
  }
  function layout() {
    if (!atlas || !(W > 0)) return;
    const k = Math.min(W, H);
    Se = clamp(o.size * (0.55 + 0.45 * Math.min(1, k / 700)), 3.6, 30); pitch = Se * 1.02;
    const rows = Math.ceil(H / pitch) + 1, Wc = Math.ceil(W) + 1;
    const track = 0.016 * Se, space = (atlas.adv[0] * 0.74) * Se + track;
    const idOf = (ch) => atlas.id.get(ch) || 0;
    const ws = words.split(' ').filter(Boolean).map((w) => [...w].map((ch) => ({ id: idOf(ch), a: atlas.adv[idOf(ch)] * Se + track, sp: 0 })));
    const wide = (w) => w.reduce((s, x) => s + x.a, 0);
    const f32 = new Float32Array(Wc * rows * 4);
    let wi = 0, pend = null;
    for (let row = 0; row < rows; row++) {
      const line = []; let used = 0;
      for (;;) {
        const w = pend ?? ws[wi % ws.length], ww = wide(w), gap = line.length ? space : 0;
        if (used + gap + ww <= W + 0.01) { if (gap) line.push({ id: 0, a: space, sp: 1 }); line.push(...w); used += gap + ww; pend = null; wi++; }
        else if (!line.length) {
          let n = 0, acc = 0; while (n < w.length && acc + w[n].a <= W) acc += w[n++].a; n = Math.max(1, n);
          line.push(...w.slice(0, n)); used = acc; pend = n < w.length ? w.slice(n) : null; if (!pend) wi++; break;
        } else break;
      }
      const weight = line.reduce((s, x) => s + (x.sp ? 1.5 : 1), 0), slack = W - used, extra = Math.min(slack / weight, 0.3 * Se);
      let x = 0;
      for (const it of line) {
        const a = it.a + extra * (it.sp ? 1.5 : 1), c0 = Math.max(0, Math.ceil(x - 0.5)), c1 = Math.min(Wc, Math.ceil(x + a - 0.5));
        for (let cx = c0; cx < c1; cx++) { const p = (row * Wc + cx) * 4; f32[p] = it.id; f32[p + 1] = x; f32[p + 2] = a; f32[p + 3] = it.id ? atlas.maxima[it.id - 1] : 0; }
        x += a;
      }
      if (x < Wc) for (let cx = Math.max(0, Math.ceil(x - 0.5)); cx < Wc; cx++) { const p = (row * Wc + cx) * 4; f32[p + 1] = x; f32[p + 2] = Wc - x; }
    }
    laid = { Wc, rows, f32 };
    if (gl) {
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, texCols);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, Wc, rows, 0, gl.RGBA, gl.FLOAT, f32);
    }
  }
  function geometry() {
    if (!media) return false;
    const nw = media.offsetWidth, nh = media.offsetHeight; if (nw < 8 || nh < 8) return false;
    W = nw; H = nh;
    canvas.style.left = `${media.offsetLeft}px`; canvas.style.top = `${media.offsetTop}px`; canvas.style.width = `${W}px`; canvas.style.height = `${H}px`;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    fitOf();
    const nw2 = Math.round(W * dpr), nh2 = Math.round(H * dpr);
    if (gl && (nw2 !== cw || nh2 !== ch)) { cw = nw2; ch = nh2; canvas.width = cw; canvas.height = ch; allocRest(); }
    if (!gl) { cw = nw2; ch = nh2; }
    dirty = true; restQ = 0; finalQ = 0;
    return true;
  }

  // ---- WebGL
  function tex(unit, filter, mip) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : filter); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function allocRest() {
    if (!gl) return;
    if (texRest) gl.deleteTexture(texRest);
    texRest = tex(4, gl.NEAREST, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cw, ch, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texRest, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function setup() {
    gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (gl) canvas.style.visibility = 'hidden'; // an opaque canvas is black until its first drawing
    if (!gl) return false;
    const mk = (src, type) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    prog = gl.createProgram(); const v = mk(VERT, gl.VERTEX_SHADER), f = mk(FRAG, gl.FRAGMENT_SHADER);
    gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog); prog.parts = [v, f];
    fbo = gl.createFramebuffer(); calFbo = gl.createFramebuffer();
    texPhoto = tex(0, gl.LINEAR, true); texAtlas = tex(1, gl.LINEAR, false); texCols = tex(2, gl.NEAREST, false); texLut = tex(3, gl.LINEAR, false);
    texNone = tex(5, gl.NEAREST, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    cw = Math.round(W * dpr); ch = Math.round(H * dpr); canvas.width = cw; canvas.height = ch; allocRest();
    return true;
  }
  const linked = () => { const e = gl.getExtension('KHR_parallel_shader_compile'); return !e || gl.getProgramParameter(prog, e.COMPLETION_STATUS_KHR); };
  function uploadPhoto() {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texPhoto); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, media); } catch { return false; }
    gl.generateMipmap(gl.TEXTURE_2D); return true;
  }
  function uploadAtlas() {
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texAtlas); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, atlas.AW, atlas.AH, 0, gl.RED, gl.UNSIGNED_BYTE, atlas.data); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  const u1 = (n, ...v) => { if (U[n] != null) gl[`uniform${v.length}f`](U[n], ...v); };
  function bind(mode, nspp) {
    gl.useProgram(prog);
    for (const [n, i] of [['photo', 0], ['atlas', 1], ['cols', 2], ['lutT', 3], ['rest', 4]]) if (U[n] != null) gl.uniform1i(U[n], i);
    if (U.mode != null) gl.uniform1i(U.mode, mode); if (U.nspp != null) gl.uniform1i(U.nspp, nspp);
    u1('dim', cw, ch); u1('box', W, H); u1('uvA', ...fit.uvA); u1('uvB', ...fit.uvB); u1('texN', ...fit.n); u1('atlasN', atlas.AW, atlas.AH); u1('tile', atlas.CW, atlas.CH);
    u1('lv', ...levels); u1('colsN', laid.Wc, laid.rows);
    u1('dpr', cw / W); u1('S', Se); u1('pitch', pitch); u1('baseY', 0.77 * Se); u1('tileBase', atlas.BASE); u1('thr0', 0.62); u1('fatThr', -0.085);
    u1('rev', rev); u1('fade', fade); u1('amt', clamp(o.amount / 100, 0, 1)); u1('cmax', cmax); u1('air', air ? 1 : 0);
    u1('groundL', ...colors.ground); u1('inkL', ...colors.ink);
    const R = glass(); u1('lens', lens.x, lens.y, lens.open, 0); u1('lensR', R.core, R.out, R.mag, 0);
  }
  /** Size of the glass: the core is where letters are 34 px tall and plain black on white, the ring is where the text bulges back to its own size. */
  function glass() { const core = clamp(Math.min(W, H) * 0.17, 64, 190); return { core, out: core * 2.4, mag: Math.max(2.4, 34 / Se) }; }

  // Twenty weights of the real letters are drawn, the ink of each is read back, and the table brightness -> weight is made from that.
  function calibrate() {
    const calW = Math.min(W, Math.ceil(26 * Se)), calH = Math.min(H, Math.ceil(9 * pitch)), cellW = Math.max(1, Math.ceil(calW * dpr)), cellH = Math.max(1, Math.ceil(calH * dpr));
    const FW = cellW * 5, FH = cellH * 4;
    if (texCal) gl.deleteTexture(texCal);
    texCal = tex(6, gl.NEAREST, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, FW, FH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, calFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texCal, 0);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, texNone);
    gl.viewport(0, 0, FW, FH); gl.disable(gl.SCISSOR_TEST); bind(2, 4); u1('calCell', cellW, cellH); u1('dpr', dpr);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const px = new Uint8Array(FW * FH * 4); gl.readPixels(0, 0, FW, FH, gl.RGBA, gl.UNSIGNED_BYTE, px);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, texRest);
    const C = [];
    for (let i = 0; i < STEPS; i++) {
      const cx = i % 5, cy = Math.floor(i / 5); let sum = 0;
      for (let y = 0; y < cellH; y++) { const row = ((cy * cellH + y) * FW + cx * cellW) * 4; for (let x = 0; x < cellW; x++) sum += px[row + x * 4]; }
      C.push(sum / (cellW * cellH * 255));
    }
    for (let i = 1; i < STEPS; i++) C[i] = Math.max(C[i], C[i - 1]);
    cmax = Math.min(0.9, C[STEPS - 1] * 0.985);
    const S = C.map((_, i) => Math.pow(i / (STEPS - 1), 1.8)), lut = new Uint8Array(LUTN);
    for (let j = 0; j < LUTN; j++) {
      const c = j / (LUTN - 1); let i = 0; while (i < STEPS - 1 && C[i + 1] < c) i++;
      const a = C[i], b = C[Math.min(i + 1, STEPS - 1)], t = b > a ? clamp((c - a) / (b - a), 0, 1) : 0;
      lut[j] = Math.round((c <= C[0] ? 0 : c >= C[STEPS - 1] ? 1 : mix(S[i], S[Math.min(i + 1, STEPS - 1)], t)) * 255);
    }
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, texLut); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, LUTN, 1, 0, gl.RED, gl.UNSIGNED_BYTE, lut); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }

  // One step a frame: the picture, the typeface, the letters, the programs, the weights, then the first picture.
  function* boot(id) {
    const mine = () => !dead && id === boots;
    while (mine() && !sourceReady()) yield;
    if (!mine()) return;
    if (media.localName === 'img' && media.decode) { let d = false; media.decode().then(() => { d = true; }, () => { d = true; }); while (mine() && !d) yield; }
    if (!mine()) return;
    while (mine() && !geometry()) yield;
    if (!mine()) return;
    if (!gl && !setup()) { broken = true; root.dataset.nogl = ''; return; }
    words = clean().join('');
    if (document.fonts && !document.fonts.check(FONT, 'Ag')) { let d = false; const t0 = performance.now(); document.fonts.load(FONT, words.slice(0, 80)).then(() => { d = true; }, () => { d = true; }); while (mine() && !d && performance.now() - t0 < 1400) yield; }
    if (!mine()) return;
    yield* load(mine);
    if (!mine()) return;
    while (mine() && !linked()) yield;
    if (!mine()) return;
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { broken = true; root.dataset.nogl = ''; return; }
    U = {}; for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) { const nm = gl.getActiveUniform(prog, i).name.replace(/\[0\]$/, ''); U[nm] = gl.getUniformLocation(prog, nm); }
    yield;
    if (!uploadPhoto()) { broken = true; root.dataset.nogl = ''; return; }
    measure(); readColors(); layout();
    yield;
    calibrate();
    ready = true; root.dataset.lens = '';
    lens.x = lens.gx = W * 0.5; lens.y = lens.gy = H * 0.5;
    arrive();
  }
  /** The letters of the words (a sheet of distance fields, rebuilt only when the words bring new letters or the typeface arrives). */
  function* load(mine) {
    const text = clean(); words = text.join('');
    const chars = [...new Set(text.filter((ch) => ch !== ' '))].sort().slice(0, 95);
    const ok = !document.fonts || document.fonts.check(FONT, 'Ag');
    const a = yield* buildAtlas(chars, ok);
    if (!mine()) return;
    atlas = a; atlasFont = ok;
    uploadAtlas();
  }
  function start() { const id = ++boots; ready = false; const g = boot(id); const step = () => { if (dead || id !== boots) return; const r = g.next(); if (!r.done) requestAnimationFrame(step); }; step(); }

  // ---- being written
  const ease = (t) => mix(t, t * t * (3 - 2 * t), 0.4);
  function arrive() {
    if (!ready || started || !seen) return; started = true;
    if (calm()) { rev = 1; fade = 1; dirty = true; later(); return; }
    rev = 0; fade = 1; write = { t0: performance.now(), phase: 1, ms: 1000 }; dirty = true; later();
  }
  function again() {
    if (!ready || o.amount <= 0) return;
    if (calm()) { rev = 1; fade = 1; dirty = true; later(); return; }
    write = { t0: performance.now(), phase: 0, from: fade }; later();
  }
  function stepWrite(now) {
    if (!write) return false;
    if (write.phase === 0) {
      const t = clamp((now - write.t0) / 170, 0, 1); fade = write.from * (1 - t * t); rev = rev;
      if (t >= 1) { rev = 0; fade = 1; write = { t0: now, phase: 1, ms: 1600 }; }
    } else {
      const t = clamp((now - write.t0) / write.ms, 0, 1); rev = ease(t);
      if (t >= 1) { rev = 1; write = null; }
    }
    dirty = true; return true;
  }

  // ---- drawing
  function boxOf() {
    const R = glass().out + 3, d = cw / W;
    return [Math.floor((lens.x - R) * d), Math.floor((H - lens.y - R) * d), Math.ceil(2 * R * d), Math.ceil(2 * R * d)];
  }
  function paintRest(q) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, cw, ch); gl.disable(gl.SCISSOR_TEST);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, texNone);
    bind(0, q); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, texRest);
  }
  function paintFinal(q, rect) {
    gl.viewport(0, 0, cw, ch);
    if (rect) { gl.enable(gl.SCISSOR_TEST); gl.scissor(rect[0], rect[1], rect[2], rect[3]); } else gl.disable(gl.SCISSOR_TEST);
    bind(1, q); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); if (canvas.style.visibility) canvas.style.visibility = '';
  }
  function physics(dt) {
    let moving = false; const target = lens.near || lens.keys ? 1 : 0;
    for (let t = 0; t < dt; t += 4) {
      const h = 0.004;
      lens.vx += (240 * (lens.gx - lens.x) - 22 * lens.vx) * h; lens.x += lens.vx * h;
      lens.vy += (240 * (lens.gy - lens.y) - 22 * lens.vy) * h; lens.y += lens.vy * h;
      lens.vo += (150 * (target - lens.open) - 15 * lens.vo) * h; lens.open += lens.vo * h;
    }
    if (Math.abs(lens.gx - lens.x) > 0.04 || Math.abs(lens.gy - lens.y) > 0.04 || Math.abs(lens.vx) > 0.3 || Math.abs(lens.vy) > 0.3) moving = true;
    if (Math.abs(target - lens.open) > 0.003 || Math.abs(lens.vo) > 0.03) moving = true; else if (!moving) { lens.open = target; lens.vo = 0; }
    return moving;
  }
  function frame(now) {
    raf = 0; if (dead || !ready || broken || !atlas) return;
    const dt = clamp(now - (last || now), 0, 64); last = now;
    let moving = stepWrite(now);
    const target = lens.near || lens.keys ? 1 : 0;
    if (calm()) { lens.x = lens.gx; lens.y = lens.gy; lens.vx = lens.vy = 0; lens.open = target; lens.vo = 0; } else if (physics(dt)) moving = true;
    if (live && seen) { if (media.localName !== 'video' || media.readyState >= 2) { uploadPhoto(); dirty = true; } moving = true; }
    const q = moving ? 2 : 4, visible = o.amount > 0, lensOn = lens.open > 0.002;
    if (visible) {
      if (dirty || restQ < q) { paintRest(q); restQ = q; paintFinal(q, null); finalQ = q; dirty = false; lastBox = lensOn ? boxOf() : null; }
      else if (lensOn || lastBox) {
        const b = boxOf(), a = lastBox || b, x0 = Math.max(0, Math.min(a[0], b[0])), y0 = Math.max(0, Math.min(a[1], b[1])), x1 = Math.min(cw, Math.max(a[0] + a[2], b[0] + b[2])), y1 = Math.min(ch, Math.max(a[1] + a[3], b[1] + b[3]));
        paintFinal(q, [x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0)]); finalQ = q; lastBox = lensOn ? b : null;
      }
    }
    if (moving) { raf = requestAnimationFrame(frame); } else { last = 0; if (visible && (restQ < 4 || (finalQ < 4 && (lensOn || lastBox)))) later(); }
  }
  function redraw() { if (!ready) return; dirty = true; restQ = 0; canvas.style.display = o.amount > 0 ? '' : 'none'; later(); }

  // ---- the glass: pointer, finger, keys
  function place(e) {
    const r = canvas.getBoundingClientRect(); const sx = W / (r.width || W), sy = H / (r.height || H);
    let x = (e.clientX - r.left) * sx, y = (e.clientY - r.top) * sy;
    if (e.pointerType === 'touch') y -= glass().core * 0.9;
    lens.gx = clamp(x, 0, W); lens.gy = clamp(y, 0, H);
  }
  const interactive = (t) => { const a = t.closest?.('a, button, input, select, textarea, summary, [role="button"], [contenteditable]'); return !!a && a !== root; };
  const hover = (e) => { if (!ready) return; if (!lens.near && lens.open < 0.01) { place(e); lens.x = lens.gx; lens.y = lens.gy; lens.vx = lens.vy = 0; } lens.near = true; place(e); later(); };
  root.addEventListener('pointermove', hover, { signal: off.signal });
  root.addEventListener('pointerenter', hover, { signal: off.signal });
  root.addEventListener('pointerleave', () => { if (!ready) return; lens.near = false; later(); }, { signal: off.signal });
  root.addEventListener('pointerdown', (e) => { if (!ready || e.button > 0 || interactive(e.target)) return; hover(e); again(); }, { signal: off.signal });
  root.addEventListener('pointerup', (e) => { if (e.pointerType === 'touch') { lens.near = false; later(); } }, { signal: off.signal });
  root.addEventListener('pointercancel', () => { lens.near = false; later(); }, { signal: off.signal });
  bench.addEventListener('focus', () => { if (!ready) return; if (!bench.matches(':focus-visible')) return; lens.keys = true; lens.gx = lens.x = W * 0.5; lens.gy = lens.y = H * 0.5; later(); }, { signal: off.signal });
  bench.addEventListener('blur', () => { lens.keys = false; later(); }, { signal: off.signal });
  bench.addEventListener('keydown', (e) => {
    if (!ready) return;
    const s = e.shiftKey ? 0.2 : 0.06; let hit = true;
    if (e.key === 'ArrowLeft') lens.gx = clamp(lens.gx - W * s, 0, W); else if (e.key === 'ArrowRight') lens.gx = clamp(lens.gx + W * s, 0, W);
    else if (e.key === 'ArrowUp') lens.gy = clamp(lens.gy - H * s, 0, H); else if (e.key === 'ArrowDown') lens.gy = clamp(lens.gy + H * s, 0, H);
    else if (e.key === 'Enter' || e.key === ' ') again(); else if (e.key === 'Escape') { lens.keys = false; } else hit = false;
    if (hit) { e.preventDefault(); if (e.key !== 'Escape') lens.keys = true; later(); }
  }, { signal: off.signal });

  // ---- keeping up with the page
  const size = new ResizeObserver(() => {
    if (!media) return; const before = `${W}x${H}x${dpr}`; if (!geometry()) return;
    if (ready && `${W}x${H}x${dpr}` !== before) { lens.gx = clamp(lens.gx, 0, W); lens.gy = clamp(lens.gy, 0, H); layout(); calibrate(); redraw(); }
  });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { arrive(); if (live || ready) later(); } }, { threshold: 0.2 });
  function adopt() {
    const m = pickMedia(); if (m === media) return;
    if (media) size.unobserve(media);
    if (canvas.isConnected) canvas.remove();
    media = m; if (!m) return;
    m.after(canvas); size.observe(m);
    live = m.localName === 'video' ? !m.paused : m.localName === 'canvas';
    if (m.localName === 'video') for (const n of ['play', 'pause', 'ended', 'seeked']) m.addEventListener(n, () => { live = !media.paused; later(); }, { signal: off.signal });
    m.addEventListener('load', () => { if (ready) { uploadPhoto(); measure(); geometry(); redraw(); } }, { signal: off.signal });
    started = false; start();
  }
  let pend = 0;
  const watch = new MutationObserver((rs) => {
    if (rs.every((r) => r.target === canvas || r.target === bench || [...r.addedNodes, ...r.removedNodes].every((n) => n === canvas || n === bench))) return;
    cancelAnimationFrame(pend); pend = requestAnimationFrame(() => { adopt(); if (media && ready) { geometry(); redraw(); } });
  });
  const styled = new MutationObserver(() => { if (ready && readColors()) redraw(); });
  // a typeface that arrives late: the letters are made once more
  const fontLate = () => { if (!ready || atlasFont || !document.fonts.check(FONT, 'Ag')) return; const g = load(() => !dead); const step = () => { if (dead) return; const r = g.next(); if (!r.done) requestAnimationFrame(step); else { layout(); calibrate(); redraw(); } }; step(); };
  document.fonts?.addEventListener?.('loadingdone', fontLate, { signal: off.signal });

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
      const textNow = (root.querySelector('[data-text="text"]')?.textContent ?? '').trim();
      o.text = textNow;
      const newWords = clean().join('');
      readColors();
      const changed = newWords !== words;
      if (changed) { const g = load(() => !dead); let r = g.next(); while (!r.done) r = g.next(); }
      if (changed || o.size !== was.size) { layout(); calibrate(); }
      redraw();
    },
    replay() { if (!ready) return; started = true; again(); },
    destroy() {
      dead = true; boots++; off.abort(); size.disconnect(); sight.disconnect(); watch.disconnect(); styled.disconnect();
      cancelAnimationFrame(raf); cancelAnimationFrame(pend);
      if (gl) {
        for (const t of [texPhoto, texAtlas, texCols, texLut, texRest, texCal, texNone]) if (t) gl.deleteTexture(t);
        for (const f of [fbo, calFbo]) if (f) gl.deleteFramebuffer(f);
        if (prog) { for (const s of prog.parts || []) gl.deleteShader(s); gl.deleteProgram(prog); }
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
      canvas.remove(); bench.remove();
      delete root.dataset.nogl; delete root.dataset.lens;
    },
  };
}
