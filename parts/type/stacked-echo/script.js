// Printed echo. The distance of every point of the sheet to the nearest letter is worked out once. A shader then prints each coat as its own pass of a screen: an
// inked ring between two distances, cut in that screen's own position (a little turned, a little to one side), so the coats are exactly parallel to the letters and
// still never agree with each other. Inks are thin films that multiply where they overlap. The very fat coat was pulled out of its place to the edge of the sheet.
const SLOTS = [0.42, 1.7, 0.5, 3.2, 0.9, 2.1, 0.6]; // widths of the first seven coats in bands: thin, fat, thin, very fat ... (the shader goes on from here)
const WIDE = 3; // the coat that carries the small line
const NOTE_E = SLOTS.slice(0, WIDE).reduce((a, b) => a + b, 0) + SLOTS[WIDE] / 2; // middle of that coat, in bands from the key line
const INKS = 5;
const SETS = { // stock, then five inks that take turns from the letters outward (the last one only once), then the key ink that prints the line round the letters and the small line
  'Pink stock': { stock: '#f2c9cf', inks: ['#b3121f', '#e8632a', '#6a1030', '#f0b02c', '#1f3f9e'], key: '#170f16' },
  'Yellow stock': { stock: '#f2e9a8', inks: ['#e0417a', '#c4202e', '#f08a3c', '#7b2a6e', '#1f5fb8'], key: '#1a1320' },
  'Green stock': { stock: '#cfe3c9', inks: ['#0d5b47', '#1d8a64', '#0a3a2c', '#f2c230', '#d6283d'], key: '#0f1d17' },
  'Blue stock': { stock: '#c8dbec', inks: ['#e5502b', '#f2b41f', '#9b1c3d', '#e9765b', '#15357d'], key: '#101722' },
};
// Where each screen sat on the press: turn in degrees, and shift in pixels. Coats 0 to 5, then the key, then the letters. Nothing here is symmetrical on purpose.
const REG = [[0.8, -3.2, 1.6], [-1.2, 2.6, 3.4], [0.4, -1.2, -3.6], [-0.6, 4.1, -1.1], [1.1, -2.4, 2.2], [0, 0, 0], [-0.5, 2.6, 1.8]];
const SHIFT = [-0.06, 0.035]; // the words stand a little left of and below the middle of the sheet
const PULL_AT = (6 * Math.PI) / 180; // the direction it was dragged: right, a little down
const REST_AT = (70 * Math.PI) / 180;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()), n = m ? parseInt(m[1], 16) : 0xf6e7c6; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const light = (c) => { const [r, g, b] = c.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D far, ink; uniform vec2 size, pad; uniform float fine, cell, band, born, line, age, wait, pullOn, pullAt, noteE; uniform vec4 tip, pull; uniform int base, kinds; uniform vec3 paint[${INKS}], key, letters, stock, reg[7];
out vec4 o;
const int NC = 8;
float reach(vec2 q) { return texture(far, (q + pad) / (size + 2. * pad)).r * cell; }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }
float cov(float x) { return clamp(.5 + x * fine, 0., 1.); }
vec2 at(vec2 q, vec3 r) { vec2 p = q - size * .5; float c = cos(r.z), s = sin(r.z); return size * .5 + vec2(c * p.x - s * p.y, s * p.x + c * p.y) - r.xy; } // where this screen sees the sheet
float slot(int k) { float w[7] = float[7](${SLOTS.join(',')}); return k < 7 ? w[k] : w[k - 7] * (.72 + .56 * h21(vec2(float(k), 3.1))); }
vec2 lagOf(float e) { return mix(tip.xy, tip.zw, min(1., e / 14.)) * e; }
float growOf(int j) { float t = clamp((age - float(j) * wait) / .62, 0., 1.); return t >= 1. ? 1. : 1. - pow(1. - t, 3.) * cos(t * 5.2); } // comes out from behind the letters and overshoots once
void main() {
  vec2 q = vec2(gl_FragCoord.x, size.y * fine - gl_FragCoord.y) / fine;
  vec3 c = stock * (1. + (vn(q * vec2(.8, .11) + 3.) * .6 + vn(q * .35) * .4 - .5) * .06); // the stock: long fibres and a fine tooth
  float pre = 0., rPrev = line; vec2 lPrev = vec2(0.);
  for (int j = 0; j <= NC; j++) {
    float w = slot(j), g = growOf(j), eOut = pre + born * w; pre += w;
    float rIn = rPrev, rOut = line + eOut * band * g; vec2 lIn = lPrev, lOut = lagOf(eOut) * g; rPrev = rOut; lPrev = lOut;
    if (rOut - rIn < .05) continue;
    int ci = (j - base + kinds) % kinds; vec2 qm = at(q, reg[ci]), u = pull.zw, nr = vec2(-u.y, u.x); float s = 0.;
    float dOut = reach(qm - lOut), dIn = reach(qm - lIn), P = pullOn * (1. - smoothstep(0., 1., abs(float(j - 1) + born - pullAt))); // the very fat coat, whatever ink is in it, was dragged
    if (P > 0.) { s = max(dot(qm - pull.xy, u) - (1. - P) * (1. - P) * size.x * 1.3, 0.); vec2 qp = qm - u * s - nr * ((vn(vec2(s * .011, 7.3)) - .5) * 5. * smoothstep(0., 90., s)); dOut = reach(qp - lOut); dIn = reach(qp - lIn); } // past the pivot it only slides: the cut at the pivot runs on to the edge, and the pivot travels in from the right as the coat comes to this place
    if (dOut > rOut + 4. || dIn < rIn - 4.) continue;
    float wob = (vn(q * .045 + float(ci) * 17.3) - .5) * 2.4 + (vn(q * .21 + float(j) * 5.1) - .5) * .9;
    float eo = rOut - (dOut + wob), ei = (dIn + wob) - rIn, e = min(eo, ei), a = cov(eo) * cov(ei), nearE = exp(-max(e, 0.) / 2.6);
    if (j == NC) a *= 1. - born;
    a *= step(.00015 + .06 * nearE * nearE, h21(floor(q) + vec2(float(ci) * 7.1, 1.7))); // pin holes, most of all along the edge
    float dens = .88 + .22 * vn(q * vec2(.012, .16) + float(ci) * 9.); // mottle, stretched the way the squeegee went
    if (s > 0.) dens *= mix(1., .62 + .95 * vn(vec2(s * .005, dot(q, nr) * .3 + 3.)), smoothstep(0., 70., s) * P);
    dens *= 1. + .55 * exp(-max(e, 0.) / 1.7); // ink stands a little thicker at the edges
    vec3 rel = min(paint[ci] / stock, vec3(1.));
    c = mix(c * mix(vec3(1.), pow(rel, vec3(dens)), a), paint[ci], .08 * a);
  }
  vec2 qk = at(q, reg[5]); float dK = reach(qk) + (vn(q * .06 + 40.) - .5) * 1.4, ek = line - dK, nearK = exp(-max(ek, 0.) / 2.6);
  float ring = cov(ek) * (1. - texture(ink, qk / size).r) * step(.0003 + .05 * nearK * nearK, h21(floor(q) + 91.3));
  c *= mix(vec3(1.), pow(min(key / stock, vec3(1.)), vec3(1.05 + .45 * exp(-max(ek, 0.) / 1.7))), ring);
  float n = texture(ink, (qk - lagOf(noteE)) / size).g * clamp((age - .5) / .5, 0., 1.); // the small line, printed with the key, riding in its coat
  float lum = smoothstep(.1, .24, dot(pow(c, vec3(2.2)), vec3(.2126, .7152, .0722)));
  c = mix(mix(c, stock * .97, n), c * pow(min(key / stock, vec3(1.)), vec3(1.2)), lum * n);
  float aL = texture(ink, at(q, reg[6]) / size).r, rim = 4. * aL * (1. - aL);
  c = mix(c, letters * (.96 + .04 * vn(q * vec2(.05, .07))) * (1. - .16 * rim), aL); // the letters, opaque, last
  c *= 1. + (h21(q * fine + 4.2) - .5) * .05;
  o = vec4(c, 1.);
}`;

/** How far every cell is from the nearest letter. First the nearest inked cell (Felzenszwalb and Huttenlocher, rows and then columns), then the true edge inside that
    cell and its neighbours, read from how much of each is covered. Whole cells alone would give curves made of corners. In slices, so that the page keeps its frames. */
function* distances(ink, w, h, grid) {
  const n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1), nearX = new Int32Array(w * h), nearY = new Int32Array(w * h), ex = new Float32Array(w * h), ey = new Float32Array(w * h);
  const line = (from, step, len, near) => {
    for (let i = 0; i < len; i++) f[i] = grid[from + i * step];
    let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
    for (let i = 1; i < len; i++) { let s; do { const r = v[k]; s = (f[i] - f[r] + i * i - r * r) / (i - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = i; z[k] = s; z[k + 1] = 1e20; }
    k = 0; for (let i = 0; i < len; i++) { while (z[k + 1] < i) k++; const r = v[k]; grid[from + i * step] = f[r] + (i - r) * (i - r); near[from + i * step] = r; }
  };
  for (let y = 0; y < h; y++) { // where the edge runs through each inked cell
    for (let x = 0; x < w; x++) {
      const i = y * w + x, a = ink[i]; grid[i] = a > 0 ? 0 : 1e10; ex[i] = x; ey[i] = y; if (!a || !x || !y || x === w - 1 || y === h - 1) continue;
      const gx = ink[i - w - 1] + 2 * ink[i - 1] + ink[i + w - 1] - ink[i - w + 1] - 2 * ink[i + 1] - ink[i + w + 1], gy = ink[i - w - 1] + 2 * ink[i - w] + ink[i - w + 1] - ink[i + w - 1] - 2 * ink[i + w] - ink[i + w + 1], l = Math.hypot(gx, gy);
      if (l > 0.02) { ex[i] += (gx / l) * (a - 0.5); ey[i] += (gy / l) * (a - 0.5); }
    }
    line(y * w, 1, w, nearX); if (y % 24 === 23) yield;
  }
  for (let x = 0; x < w; x++) { line(x, w, h, nearY); if (x % 24 === 23) yield; }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x; if (ink[i] > 0.5) { grid[i] = 0; continue; }
      const sy = nearY[i], sx = nearX[sy * w + x]; let best = 1e20;
      for (let b = Math.max(0, sy - 1); b <= Math.min(h - 1, sy + 1); b++) for (let a = Math.max(0, sx - 1); a <= Math.min(w - 1, sx + 1); a++) { const c = b * w + a; if (ink[c] > 0) { const dx = ex[c] - x, dy = ey[c] - y, d = dx * dx + dy * dy; if (d < best) best = d; } }
      grid[i] = Math.sqrt(best);
    }
    if (y % 12 === 11) yield;
  }
}

export function mount(root, options = {}) {
  let o = { set: 'Pink stock', letters: '#f6ecd4', band: 26, lean: 30, off: 60, pull: 55, ...options };
  const words = root.querySelector('.mt-stacked-echo__words'), note = root.querySelector('.mt-stacked-echo__note'), wall = root.querySelector('.mt-stacked-echo__wall'), still = matchMedia('(prefers-reduced-motion: reduce)');
  // A fresh canvas at every mount: a context that was given back cannot be used again.
  const old = root.querySelector('.mt-stacked-echo__paint'), canvas = old.cloneNode(false); old.replaceWith(canvas);
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  const sheet = () => SETS[o.set] || SETS['Pink stock'];
  const colours = () => { const s = sheet(); root.style.setProperty('--letters', o.letters); root.style.setProperty('--wall', s.stock); root.style.setProperty('--key', s.key); };
  const unstyle = () => { for (const k of ['--letters', '--wall', '--key']) root.style.removeProperty(k); if (!root.getAttribute('style')) root.removeAttribute('style'); };
  if (!gl) { colours(); return { update(n) { o = { ...o, ...n }; colours(); }, destroy: unstyle }; }

  const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const prog = gl.createProgram(); gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
  const at = (n) => gl.getUniformLocation(prog, n), U = Object.fromEntries(['far', 'ink', 'size', 'pad', 'fine', 'cell', 'band', 'born', 'line', 'age', 'wait', 'tip', 'pull', 'pullOn', 'pullAt', 'noteE', 'base', 'kinds', 'paint', 'key', 'letters', 'stock', 'reg'].map((n) => [n, at(n)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(gl.getAttribLocation(prog, 'p')); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const exact = !!gl.getExtension('OES_texture_float_linear'); // without it the distances are kept in half the digits, which is still smooth
  const texture = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  texture(0); texture(1); gl.uniform1i(U.far, 0); gl.uniform1i(U.ink, 1);

  let W = 0, H = 0, fine = 1, pad = 0, job = null, ready = false, frame = 0, last = 0, seen = false, dead = false, wait = 0.07, shown = '', made = '';
  let age = 0, sent = 0, goal = 0, push = 0, near = [0, 0], far = [0, 0], aim = [0, 0], held = 0, holding = false, timer = 0;
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), big = document.createElement('canvas').getContext('2d');
  const unit = () => clamp(W / 1100, 0.45, 1.6), bandPx = () => Math.max(5, o.band * unit());

  function splits(list, n) { if (n === 1) return [[list.join(' ')]]; const out = []; for (let i = 1; i <= list.length - n + 1; i++) for (const rest of splits(list.slice(i), n - 1)) out.push([list.slice(0, i).join(' '), ...rest]); return out; }
  /** Breaks the words into the lines that let them stand largest in the middle of the sheet. */
  function setting() {
    const s = getComputedStyle(words); let t = words.textContent.trim().replace(/\s+/g, ' ').slice(0, 90); if (s.textTransform === 'uppercase') t = t.toUpperCase(); if (s.textTransform === 'lowercase') t = t.toLowerCase();
    const face = (px) => `${s.fontWeight} ${px}px ${s.fontFamily}`, space = (parseFloat(s.letterSpacing) || 0) / (parseFloat(s.fontSize) || 100); pen.font = face(100); if (s.fontStretch !== '100%') try { pen.fontStretch = s.fontStretch; } catch { /* Safari: none */ }
    const wide = (x) => pen.measureText(x).width / 100 + space * Math.max(0, x.length - 1), ink = pen.measureText(t || 'H'), up = Math.max(0.5, ink.actualBoundingBoxAscent / 100), down = Math.max(0, ink.actualBoundingBoxDescent / 100), step = Math.max(0.82, up + down * 0.55 + 0.1);
    const list = t.split(' '); let best = { size: 0, lines: [t] };
    for (let n = 1; n <= Math.min(4, list.length); n++) for (const lines of splits(list, n)) { const size = Math.min((W * 0.7) / Math.max(0.3, ...lines.map(wide)), (H * 0.6) / (up + down + step * (n - 1))); if (size > best.size) best = { size, lines }; }
    return { ...best, widths: best.lines.map(wide), face: face(best.size), stretch: s.fontStretch, space, up, down, step };
  }
  function write(ctx, type, dx, dy, scale, colour) {
    dx += SHIFT[0] * W; dy += SHIFT[1] * H;
    const { size, lines, widths, up, down, step, space } = type; ctx.setTransform(scale, 0, 0, scale, dx * scale, dy * scale); ctx.font = type.face; if (type.stretch !== '100%') try { ctx.fontStretch = type.stretch; } catch { /* Safari: none */ } ctx.fillStyle = colour;
    const tall = (up + down + step * (lines.length - 1)) * size; let y = (H - tall) / 2 + up * size;
    for (const [n, t] of lines.entries()) { const x = (W - widths[n] * size) / 2; let before = ''; [...t].forEach((c, i) => { before += c; ctx.fillText(c, x + ctx.measureText(before).width - ctx.measureText(c).width + i * space * size, y); }); y += step * size; }
  }
  /** The line of the coat, at the given distance from the letters, round the lower half of the sheet: found by walking in from the outside along rays from the middle. */
  function ribbon(R, f, side) {
    const cx = W / 2 + SHIFT[0] * W, cy = H / 2 + SHIFT[1] * H, reach = (x, y) => { const u = (x + pad) / f.cell - 0.5, v = (y + pad) / f.cell - 0.5; if (u < 0 || v < 0 || u >= f.gw - 1 || v >= f.gh - 1) return 1e4; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * f.gw + i, g = f.grid; return ((g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + f.gw] * (1 - a) + g[k + f.gw + 1] * a) * b) * f.cell; };
    const N = 160, far = Math.hypot(W, H) / 2 + pad * 0.8, rho = [];
    for (let k = 0; k <= N; k++) {
      const t = Math.PI * (1 - side * (k / N)), dx = Math.cos(t), dy = Math.sin(t); let r = far, found = -1;
      for (; r > 0; r -= 2) if (reach(cx + dx * r, cy + dy * r) <= R) { let lo = r, hi = r + 2; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; if (reach(cx + dx * m, cy + dy * m) <= R) lo = m; else hi = m; } found = (lo + hi) / 2; break; }
      rho.push(found);
    }
    const sm = rho.map((r, k) => { let s = 0, n = 0; for (let i = Math.max(0, k - 3); i <= Math.min(N, k + 3); i++) if (rho[i] > 0) { s += rho[i]; n++; } return rho[k] > 0 && n ? s / n : -1; });
    return sm.map((r, k) => { const t = Math.PI * (1 - side * (k / N)); return r > 0 ? [cx + Math.cos(t) * r, cy + Math.sin(t) * r] : null; });
  }
  /** Sets the small line along that coat, in the green channel of the same sheet the letters are in (red). It takes the lower side of the sheet, or the upper one where that has more room. */
  function inscribe(f) {
    const text = (note.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 120); if (!text) return;
    const s = getComputedStyle(note), b = bandPx(), R = b * 0.7 + NOTE_E * b, size0 = Math.min(SLOTS[WIDE] * b * 0.36, 24); if (size0 < 10) return;
    const ctx = big, m = size0, stop = o.pull > 0 ? pivotAt() * W - m : W - m, inside = (p) => p && p[0] > m && p[0] < stop && p[1] > m && p[1] < H - m;
    const set = (px) => { ctx.font = `${s.fontWeight} ${px}px ${s.fontFamily}`; };
    const advances = (px) => { set(px); const out = []; let before = ''; for (const c of [...text]) { out.push(ctx.measureText(before + c).width - ctx.measureText(before).width); before += c; } return out; };
    const runs = []; // every stretch of the lower and the upper half that is on the sheet and before the pivot of the pulled coat
    for (const side of [1, -1]) {
      const pts = ribbon(R, f, side); let from = -1;
      for (let k = 0; k <= pts.length; k++) {
        if (k < pts.length && inside(pts[k])) { if (from < 0) from = k; continue; }
        if (from >= 0) { const path = pts.slice(from, k), arc = [0]; for (let i = 1; i < path.length; i++) arc.push(arc[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1])); runs.push({ path, arc, len: arc[arc.length - 1] }); from = -1; }
      }
    }
    runs.sort((p, q) => q.len - p.len); if (!runs.length) return;
    const { path, arc, len } = runs[0], room = len * 0.94; let size = size0, adv = advances(size), total = adv.reduce((p, q) => p + q, 0);
    if (total > room) { size *= room / total; if (size < 10) return; adv = advances(size); total = adv.reduce((p, q) => p + q, 0); }
    const sMid = len / 2;
    const at = (d) => { let i = 1; while (i < arc.length - 1 && arc[i] < d) i++; const t = (d - arc[i - 1]) / Math.max(1e-6, arc[i] - arc[i - 1]); return [path[i - 1][0] + (path[i][0] - path[i - 1][0]) * t, path[i - 1][1] + (path[i][1] - path[i - 1][1]) * t]; };
    let d = sMid - total / 2; ctx.fillStyle = '#0f0'; set(size);
    [...text].forEach((c, i) => {
      const centre = d + adv[i] / 2, p = at(centre), p0 = at(Math.max(0, centre - size * 0.6)), p1 = at(Math.min(arc[arc.length - 1], centre + size * 0.6));
      ctx.setTransform(fine, 0, 0, fine, 0, 0); ctx.translate(p[0], p[1]); ctx.rotate(Math.atan2(p1[1] - p0[1], p1[0] - p0[0])); ctx.fillText(c, -adv[i] / 2, size * 0.32); d += adv[i];
    });
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  /** Letters once in full sharpness (red), and once small for the distances. */
  function lay() {
    const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h || dead) return;
    W = w; H = h; fine = Math.min(2, devicePixelRatio || 1); colours(); made = key();
    const type = setting(), cw = Math.round(W * fine), ch = Math.round(H * fine); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    big.canvas.width = cw; big.canvas.height = ch; write(big, type, 0, 0, fine, '#f00');
    pad = Math.max(W, H) * 0.3; const cell = Math.max(1.5, (W + 2 * pad) / 1100), gw = Math.ceil((W + 2 * pad) / cell), gh = Math.ceil((H + 2 * pad) / cell);
    pen.canvas.width = gw; pen.canvas.height = gh; write(pen, type, pad, pad, 1 / cell, '#000');
    const px = pen.getImageData(0, 0, gw, gh).data, grid = new Float32Array(gw * gh), ink = new Float32Array(gw * gh); let any = false;
    for (let i = 0; i < ink.length; i++) { ink[i] = px[i * 4 + 3] / 255; if (ink[i]) any = true; }
    if (!any) ink[Math.floor(gh / 2) * gw + Math.floor(gw / 2)] = 1; // no words: rings round the middle
    job = { steps: distances(ink, gw, gh, grid), grid, gw, gh, cell }; run();
  }
  function finish() {
    inscribe(job);
    gl.activeTexture(gl.TEXTURE1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, big.canvas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, exact ? gl.R32F : gl.R16F, job.gw, job.gh, 0, gl.RED, gl.FLOAT, job.grid);
    gl.uniform1f(U.cell, job.cell); job = null; if (!ready) { ready = true; root.dataset.gl = 'on'; if (still.matches) age = 99; }
  }
  function draw() {
    const set = sheet(), b = bandPx(), base = Math.floor(sent), top = hex(o.letters); let line = hex(set.key);
    const lt = light(top), kt = light(line); if ((Math.max(lt, kt) + 0.05) / (Math.min(lt, kt) + 0.05) < 3) line = lt > 0.3 ? [0.03, 0.02, 0.02] : [1, 0.98, 0.93]; // the line round the letters keeps them readable whatever colour they get
    const f = clamp(o.off / 60, 0, 1.7), u = unit(), reg = REG.flatMap(([deg, x, y]) => [x * f * u, y * f * u, (deg * f * Math.PI) / 180]), pivot = pivotAt();
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(U.size, W, H); gl.uniform2f(U.pad, pad, pad); gl.uniform1f(U.fine, fine); gl.uniform1f(U.band, b); gl.uniform1f(U.line, b * 0.7); gl.uniform1f(U.born, sent - base); gl.uniform1i(U.base, ((base % INKS) + INKS) % INKS);
    gl.uniform1i(U.kinds, INKS); gl.uniform3fv(U.paint, set.inks.flatMap(hex)); gl.uniform3fv(U.key, line); gl.uniform3fv(U.letters, top); gl.uniform3fv(U.stock, hex(set.stock)); gl.uniform3fv(U.reg, reg);
    gl.uniform1f(U.pullOn, o.pull > 0 ? 1 : 0); gl.uniform1f(U.pullAt, WIDE); gl.uniform4f(U.pull, pivot * W, H * 0.5, Math.cos(PULL_AT), Math.sin(PULL_AT)); gl.uniform1f(U.noteE, NOTE_E);
    wait = 0.07; gl.uniform1f(U.age, age); gl.uniform1f(U.wait, wait); gl.uniform4f(U.tip, near[0] * b, near[1] * b, far[0] * b, far[1] * b);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const pivotAt = () => 0.93 - 0.55 * (o.pull / 100); // where the pulled coat stops following the letters, as a share of the width
  /** Where the stack tips when nobody touches it. At most 0.55 of a coat for each band, so that no coat ever disappears. */
  const rest = () => { const l = (o.lean / 100) * 0.55; return [Math.cos(REST_AT) * l, Math.sin(REST_AT) * l]; };
  function tick(now) {
    frame = 0; const dt = Math.min(0.034, Math.max(0, now - last) / 1000 || 0.016); last = now;
    if (job) { const end = performance.now() + 6; let s; do s = job.steps.next(); while (!s.done && performance.now() < end); if (!s.done) return run(); finish(); }
    if (!ready) return; const calm = still.matches;
    if (age < 9) age += dt;
    if (holding) { goal += dt * 5; } // held: the colours keep running
    if (calm) { sent = goal; push = 0; near = [...aim]; far = [...aim]; }
    else {
      for (let i = 0; i < 3; i++) { const h = dt / 3; push += ((goal - sent) * 90 - push * 13) * h; sent += push * h; }
      if (sent < 0) { sent = 0; push = 0; } const f = 1 - Math.exp(-dt * 9), g = 1 - Math.exp(-dt * 4.2); near = near.map((v, i) => v + (aim[i] - v) * f); far = far.map((v, i) => v + (near[i] - v) * g);
    }
    const busy = holding || (!calm && (age < 2.4 || Math.abs(goal - sent) > 0.0015 || Math.abs(push) > 0.01 || Math.hypot(far[0] - aim[0], far[1] - aim[1]) > 0.0006));
    if (!busy) { sent = goal; push = 0; near = [...aim]; far = [...aim]; } draw(); if (busy) run();
  }
  const run = () => { if (!frame && seen && !dead) { if (performance.now() - last > 60) last = performance.now(); frame = requestAnimationFrame(tick); } };

  let hover = null; // where the pointer stands over the sheet, from -1 to 1 each way
  const tilt = () => { if (!hover) return rest(); const l = 0.1 + (o.lean / 100) * 0.55; return o.lean ? [hover[0] * l, hover[1] * l] : [0, 0]; };
  const over = (e) => { if (e.pointerType === 'touch' || (e.movementX === 0 && e.movementY === 0)) return; const r = root.getBoundingClientRect(); hover = [clamp((e.clientX - r.left) / r.width, 0, 1) * 2 - 1, clamp((e.clientY - r.top) / r.height, 0, 1) * 2 - 1]; aim = tilt(); run(); };
  const out = () => { hover = null; aim = rest(); stop(); run(); };
  const down = (e) => { if (e.button) return; held = performance.now(); clearTimeout(timer); timer = setTimeout(() => { holding = true; run(); }, 260); };
  function stop() { clearTimeout(timer); if (!holding) return; holding = false; goal = Math.ceil(goal); run(); }
  const click = () => { if (held && performance.now() - held > 260) { held = 0; return; } held = 0; goal = Math.round(goal) + 1; run(); };
  const gone = (e) => { e.preventDefault(); ready = false; };

  wall.addEventListener('pointermove', over); wall.addEventListener('pointerleave', out); wall.addEventListener('pointerdown', down); wall.addEventListener('pointerup', stop); wall.addEventListener('pointercancel', stop); wall.addEventListener('click', click); canvas.addEventListener('webglcontextlost', gone);
  aim = rest(); near = [...aim]; far = [...aim];
  const size = new ResizeObserver(lay); size.observe(root);
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); eye.observe(root);
  const key = () => [words.textContent, note.textContent, o.band, getComputedStyle(words).fontFamily, getComputedStyle(note).fontFamily, getComputedStyle(words).textTransform].join('|');
  const faces = () => [words, note].map((el) => { const s = getComputedStyle(el); return `${s.fontWeight} 60px ${s.fontFamily}`; });
  const load = () => { const f = faces().join('|'); if (f === shown) return; shown = f; faces().forEach((face, i) => { const text = [words, note][i].textContent || 'A'; if (!document.fonts.check(face, text)) document.fonts.load(face, text).then(() => { if (!dead) lay(); }, () => {}); }); };
  load();

  return {
    update(next) { o = { ...o, ...next }; aim = tilt(); near = [...aim]; far = [...aim]; load(); colours(); if (made !== key()) lay(); else run(); },
    destroy() {
      dead = true; cancelAnimationFrame(frame); clearTimeout(timer); size.disconnect(); eye.disconnect();
      wall.removeEventListener('pointermove', over); wall.removeEventListener('pointerleave', out); wall.removeEventListener('pointerdown', down); wall.removeEventListener('pointerup', stop); wall.removeEventListener('pointercancel', stop); wall.removeEventListener('click', click); canvas.removeEventListener('webglcontextlost', gone);
      gl.getExtension('WEBGL_lose_context')?.loseContext(); delete root.dataset.gl; unstyle(); canvas.removeAttribute('width'); canvas.removeAttribute('height');
    },
  };
}
