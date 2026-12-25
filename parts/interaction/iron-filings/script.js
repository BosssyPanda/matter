// Thousands of iron filings on a card. The word lies under the card as a magnet, and so does a bar magnet that follows the pointer.
// Every filing has a home on the word; the bar magnet wins it over when it comes near enough. Friction holds a filing back until the pull is strong enough, then it snaps.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const soft = (v) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
const boxOf = (el) => { const c = getComputedStyle(el); return [parseFloat(c.width) || el.offsetWidth, parseFloat(c.height) || el.offsetHeight]; };
const LANES = TAU / 52;            // the lines of force stand this far apart
const POLE = 74;                   // from the middle of the bar to each pole, in px
const REACH = 380;                 // further away nobody feels the bar

const CARD_VS = '#version 300 es\nin vec2 p; out vec2 v; void main() { v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }';
const CARD_FS = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform vec2 uSize; uniform vec3 uCard, uPole; uniform vec4 uBar; uniform vec2 uHalf; uniform float uPow, uDark;
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float tooth(vec2 p) { return n(p * .11) * 3. + n(p * .37 + 7.) * 1.3 + n(p * .9 + 3.) * .6; }
void main() {
  vec2 p = vec2(v.x, 1. - v.y) * uSize;
  // the tooth of the card under a low lamp at the top left
  float a = tooth(p); vec2 g = vec2(tooth(p + vec2(1., 0.)) - a, tooth(p + vec2(0., 1.)) - a);
  float lamp = (1. + dot(g, vec2(.62, .78)) * .075) * (1.06 - .3 * smoothstep(0., 1.2, length((p - vec2(uSize.x * .14, -uSize.y * .15)) / uSize.x)));
  vec3 c = pow(uCard, vec3(2.2));
  // the bar shines through the card: red end, white end, and the dark gap around it
  vec2 d = p - uBar.xy, q = vec2(dot(d, uBar.zw), dot(d, vec2(-uBar.w, uBar.z)));
  vec2 b = abs(q) - uHalf; float s = length(max(b, 0.)) + min(max(b.x, b.y), 0.);
  float m = (1. - smoothstep(-9., 9., s)) * uPow * (.86 + .14 * smoothstep(0., -22., s));
  vec3 end = mix(uDark > .5 ? vec3(.42) : vec3(.97), pow(uPole, vec3(2.2)), smoothstep(-4., 4., q.x));
  c *= 1. - .2 * uPow * exp(-abs(s) / 13.) * (1. - m);
  c = mix(c, end, m * mix(uDark > .5 ? .2 : .4, uDark > .5 ? .55 : .78, smoothstep(-4., 4., q.x)));
  o = vec4(pow(max(c * lamp, 0.), vec3(1. / 2.2)), 1.);
}`;
const IRON_VS = `#version 300 es
layout(location = 0) in vec2 q; layout(location = 1) in vec4 s; layout(location = 2) in vec4 f;
uniform vec2 uSize; uniform float uShade, uPx;
out vec2 v; out vec2 vN; out float vW, vT, vZ, vS;
void main() {
  float t = q.x * .5 + .5; vec2 d = vec2(cos(s.z), sin(s.z)), n = vec2(-d.y, d.x);
  float up = s.w * 1.38, h = sin(up) * f.x * t + .6;                          // how high this end stands over the card
  float blur = uShade > .5 ? .35 + h * .16 : 0.; float w = f.y + blur + uPx;
  vec2 P = s.xy + d * f.x * cos(up) * (t - mix(.5, .1, s.w));
  P += uShade > .5 ? vec2(.72, .92) * h * 1.1 : vec2(-.06, -.15) * h;         // the shadow falls away from the lamp, the splinter leans a little to the eye
  P += n * q.y * w + d * q.x * uPx;
  gl_Position = vec4(P.x / uSize.x * 2. - 1., 1. - P.y / uSize.y * 2., 0., 1.);
  v = vec2(t, q.y * w); vN = n; vW = f.y; vT = f.z; vZ = s.w; vS = blur;
}`;
const IRON_FS = `#version 300 es
precision highp float;
in vec2 v; in vec2 vN; in float vW, vT, vZ, vS; out vec4 o;
uniform vec3 uIron, uGlint; uniform float uShade, uPx, uDark;
void main() {
  float e = abs(v.x * 2. - 1.), w = vW * (1. - .74 * e * e * e), aa = max(uPx * .8, .3) + vS;
  float a = 1. - smoothstep(w - aa * .5, w + aa * .8, abs(v.y)); a *= 1. - smoothstep(.93, 1., e) * .6;
  if (uShade > .5) { o = vec4(vec3(0.), a * (uDark > .5 ? .62 : .4) * (1. - .45 * vZ * v.x)); return; }
  float side = v.y / max(w, .05), k = side * dot(vN, vec2(-.62, -.78));       // a round splinter: one flank to the lamp
  vec3 c = uIron * (.62 + .5 * vT) * (.72 + .75 * max(k, 0.));
  float tip = smoothstep(.3, .85, vZ) * smoothstep(.45, .95, v.x) * smoothstep(.4, .85, vT);
  c = mix(c, uGlint, clamp(pow(max(k, 0.), 2.2) * (.3 + .75 * vT * vT) + tip * .9, 0., 1.));
  o = vec4(c * a, a);
}`;

/** Three box blurs come close to a round one. */
function blur(src, w, h, r) {
  let a = src; let b = new Float32Array(w * h);
  for (let k = 0; k < 3; k++) {
    for (let y = 0; y < h; y++) { let s = 0; const at = y * w; for (let x = -r; x <= r; x++) s += a[at + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { b[at + x] = s / (2 * r + 1); s += a[at + Math.min(w - 1, x + r + 1)] - a[at + Math.max(0, x - r)]; } }
    const c = new Float32Array(w * h);
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { c[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } }
    a = c;
  }
  return a;
}

export function mount(root, options = {}) {
  let o = { amount: 15000, pull: 100, ...options };
  const canvas = root.querySelector('.mt-iron-filings__card'); const word = root.querySelector('.mt-iron-filings__word');
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); const off = new AbortController(); const on = (t, e, f, x) => t.addEventListener(e, f, { signal: off.signal, ...x });
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (css) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = css || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; };
  const lum = (c) => { const [r, g, b] = c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

  let W = 0; let H = 0; let dpr = 1; let u = 1; let N = 0; let seed = 7; let dead = false; let seen = false; let frame = 0; let last = 0; let clock = 0; let job = 0; let look = null; let shown = false;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  let home; let hold; let now; let spin; let awake; let wait; let grip; let fixed;      // one row for every filing
  const bar = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, a: -0.42, ta: -0.42, pow: 0, tpow: 1, half: [88, 27], rest: [0, 0] };
  const knock = { x: 0, y: 0, t: -9, on: false };

  /* ----- drawing ----- */
  let card = null; let iron = null; let vaoCard; let vaoIron; let liveBuf; let fixBuf; const at = new Map();
  const U = (p, n) => { const k = `${p === card}${n}`; if (!at.has(k)) at.set(k, gl.getUniformLocation(p, n)); return at.get(k); };
  function build() {
    const make = (vs, fs) => { const p = gl.createProgram(); for (const [t, c] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(t); gl.shaderSource(s, c); gl.compileShader(s); gl.attachShader(p, s); } gl.linkProgram(p); return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null; };
    card = make(CARD_VS, CARD_FS); iron = make(IRON_VS, IRON_FS); if (!card || !iron) return false;
    const quad = (loc) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0); };
    vaoCard = gl.createVertexArray(); gl.bindVertexArray(vaoCard); quad(gl.getAttribLocation(card, 'p'));
    vaoIron = gl.createVertexArray(); gl.bindVertexArray(vaoIron); quad(0);
    liveBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, liveBuf); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    fixBuf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, fixBuf); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(2, 1);
    return true;
  }
  function colours() {
    const cs = getComputedStyle(root); const v = (n) => rgb(cs.getPropertyValue(n).trim()); const c = v('--card'); let i = v('--iron'); const night = lum(c) < 0.2;
    // iron is dark on a light card and pale on a dark one, whatever ink the page has
    const need = (x) => (Math.max(lum(x), lum(c)) + 0.05) / (Math.min(lum(x), lum(c)) + 0.05); const to = night ? 1 : 0;
    for (let k = 0; k < 14 && need(i) < 7; k++) i = i.map((x) => x + (to - x) * 0.18);
    look = { card: c, iron: i, pole: v('--pole'), night, glint: night ? [1, 1, 1] : i.map((x, n) => x * 0.24 + [0.78, 0.86, 0.94][n] * 0.76) };
  }
  function draw() {
    if (!gl || !home || !look) return;
    const w = Math.round(W * dpr); const h = Math.round(H * dpr); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(card); gl.bindVertexArray(vaoCard);
    gl.uniform2f(U(card, 'uSize'), W, H); gl.uniform3fv(U(card, 'uCard'), look.card); gl.uniform3fv(U(card, 'uPole'), look.pole); gl.uniform4f(U(card, 'uBar'), bar.x, bar.y, Math.cos(bar.a), Math.sin(bar.a)); gl.uniform2f(U(card, 'uHalf'), bar.half[0] * u, bar.half[1] * u); gl.uniform1f(U(card, 'uPow'), clamp(bar.pow, 0, 1)); gl.uniform1f(U(card, 'uDark'), look.night ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.useProgram(iron); gl.bindVertexArray(vaoIron); gl.bindBuffer(gl.ARRAY_BUFFER, liveBuf); gl.bufferData(gl.ARRAY_BUFFER, now, gl.DYNAMIC_DRAW);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(U(iron, 'uSize'), W, H); gl.uniform3fv(U(iron, 'uIron'), look.iron); gl.uniform3fv(U(iron, 'uGlint'), look.glint); gl.uniform1f(U(iron, 'uPx'), 0.75 / dpr); gl.uniform1f(U(iron, 'uDark'), look.night ? 1 : 0);
    for (const s of [1, 0]) { gl.uniform1f(U(iron, 'uShade'), s); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, N); }
  }

  /* ----- where every filing lives: inside the letters, in tufts along their edges, and in chains on the open card ----- */
  const spot = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
  const drift = (x, y) => { const i = Math.floor(x); const j = Math.floor(y); const a = soft(x - i); const b = soft(y - j); return (spot(i, j) * (1 - a) + spot(i + 1, j) * a) * (1 - b) + (spot(i, j + 1) * (1 - a) + spot(i + 1, j + 1) * a) * b; };
  function* arrange() {
    seed = 7;   // the same word always lies the same way
    const cs = getComputedStyle(word); const face = (px) => `${cs.fontWeight} ${px}px ${cs.fontFamily}`; const upper = cs.textTransform === 'uppercase';
    const text = (word.textContent.trim() || ' ').slice(0, 60); const said = upper ? text.toUpperCase() : text; const list = said.split(/\s+/);
    const tall = W / H < 1.25; const box = tall ? [W * 0.9, H * 0.5] : [W * 0.74, H * 0.74]; const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const AIR = 0.05; const run = (l, px) => pen.measureText(l).width + AIR * px * Math.max(0, [...l].length - 1); let best = null; pen.font = face(100);
    for (let n = 1; n <= Math.min(4, list.length); n++) {
      const lines = Array.from({ length: n }, () => []); const each = said.length / n; let k = 0; let sum = 0;
      for (const w of list) { if (k < n - 1 && sum + w.length / 2 > each * (k + 1)) k++; lines[k].push(w); sum += w.length + 1; }
      const set = lines.map((l) => l.join(' ')).filter(Boolean); const wide = Math.max(...set.map((l) => run(l, 100))) || 1; const m = pen.measureText('H'); const cap = m.actualBoundingBoxAscent;
      const size = Math.min((box[0] / wide) * 100, box[1] / ((set.length - 1) * 0.86 + cap / 100)); if (!best || size > best.size) best = { size, set, cap: (cap / 100) * size };
    }
    const G = 0.5; const gw = Math.ceil(W * G); const gh = Math.ceil(H * G); pen.canvas.width = gw; pen.canvas.height = gh; pen.scale(G, G); pen.font = face(best.size); pen.fillStyle = '#000'; pen.textBaseline = 'alphabetic';
    const lead = best.size * 0.86; const high = best.cap + lead * (best.set.length - 1); const left = tall ? W * 0.05 : Math.max(26 * u, W * 0.045); const top = tall ? H * 0.07 : (H - high) / 2;
    best.set.forEach((l, i) => { let head = ''; for (const c of l) { pen.fillText(c, left + pen.measureText(head + c).width - pen.measureText(c).width + AIR * best.size * [...head].length, top + best.cap + lead * i); head += c; } });
    Object.assign(word.style, { fontSize: `${best.size}px`, left: `${left}px`, top: `${top - (best.size * 0.86 - best.cap) / 2}px` });
    bar.rest = tall ? [W * 0.6, H * 0.8] : [W * 0.835, H * 0.56]; const wide = Math.max(...best.set.map((l) => run(l, best.size))); if (!tall && left + wide < W * 0.55) bar.rest[0] = (left + wide + W) / 2;
    yield;
    const px = pen.getImageData(0, 0, gw, gh).data; const A = new Float32Array(gw * gh); for (let i = 0; i < A.length; i++) A[i] = px[i * 4 + 3] / 255; yield;
    const nearF = blur(A, gw, gh, 3); yield; const farF = blur(A, gw, gh, 24); yield;
    const inside = []; const edge = []; const cell = 7.5 * u * G; const taken = new Set();
    const slope = (f, x, y) => { const i = clamp(y | 0, 1, gh - 2) * gw + clamp(x | 0, 1, gw - 2); return [f[i + 1] - f[i - 1], f[i + gw] - f[i - gw]]; };
    for (let y = 1; y < gh - 1; y++) for (let x = 1; x < gw - 1; x++) { const i = y * gw + x; if (A[i] > 0.5) { inside.push(i); if (A[i - 1] <= 0.5 || A[i + 1] <= 0.5 || A[i - gw] <= 0.5 || A[i + gw] <= 0.5) edge.push(i); } }
    for (let i = edge.length - 1; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; [edge[i], edge[j]] = [edge[j], edge[i]]; }
    const tufts = []; for (const i of edge) { const x = i % gw; const y = (i / gw) | 0; const k = `${(x / cell) | 0}:${(y / cell) | 0}`; if (taken.has(k)) continue; taken.add(k); const [sx, sy] = slope(nearF, x, y); const l = Math.hypot(sx, sy) || 1; const ox = -sx / l; const oy = -sy / l;
      let gap = 4; while (gap < 60) { const cx = (x + ox * gap) | 0; const cy = (y + oy * gap) | 0; if (cx < 0 || cy < 0 || cx >= gw || cy >= gh) { gap = 60; break; } if (A[cy * gw + cx] > 0.5) break; gap += 1.5; }   // how far to the letter across
      tufts.push([x / G, y / G, ox, oy, Math.min((9 + 21 * rnd() ** 1.5) * u, (gap / G) * 0.24), (rnd() - 0.5) * 0.7]); }
    yield;
    const n = Math.round(clamp(+o.amount || 15000, 2000, 24000) * clamp((W * H) / (1408 * 560), 0.3, 1.5)); const nIn = inside.length ? Math.round(n * 0.52) : 0; const nTuft = tufts.length ? Math.round(n * 0.3) : 0;
    const h2 = new Float32Array(n * 4); const f2 = new Float32Array(n * 4); const hold2 = new Float32Array(n); const grip2 = new Float32Array(n);
    let i = 0; const put = (x, y, a, z, len, wid, keep) => { h2.set([x, y, a, z], i * 4); f2.set([len * u, wid * u, rnd(), rnd()], i * 4); hold2[i] = keep; grip2[i] = 0.05 + 0.24 * rnd(); i++; };
    while (i < nIn) { const c = inside[(rnd() * inside.length) | 0]; const x = c % gw; const y = (c / gw) | 0; const [sx, sy] = slope(nearF, x, y); put((x + rnd()) / G, (y + rnd()) / G, Math.atan2(sy, sx) + (rnd() - 0.5) * 2.4, 0.22 + 0.68 * rnd(), 8 + 7 * rnd(), 0.95 + 0.6 * rnd(), 1.05); if (i % 1500 === 0) yield; }
    while (i < nIn + nTuft) { const t = tufts[i % tufts.length]; const up = rnd() ** 1.35 * t[4]; const thin = 1 - (up / t[4]) * 0.86; const side = (rnd() - 0.5) * 8.5 * u * thin; const a = Math.atan2(t[3], t[2]) + t[5]; const c = Math.cos(a); const s = Math.sin(a); put(t[0] + c * up - s * side, t[1] + s * up + c * side, a + (rnd() - 0.5) * 0.7 * thin, 0.1 + 0.4 * rnd(), 7 + 7 * rnd(), 0.75 + 0.45 * rnd(), 0.85); if (i % 1500 === 0) yield; }
    while (i < n) {
      let x = rnd() * W; let y = rnd() * H; if (A[clamp((y * G) | 0, 0, gh - 1) * gw + clamp((x * G) | 0, 0, gw - 1)] > 0.5) continue; let a = rnd() * TAU; const felt = Math.hypot(...slope(farF, x * G, y * G)); const many = felt > 0.0006 ? 2 + ((rnd() * 5) | 0) : 1; if (many === 1 && rnd() > 0.06 + 1.1 * drift(x / (190 * u), y / (120 * u)) ** 2.2) continue;
      for (let k = 0; k < many && i < n; k++) { const [sx, sy] = slope(farF, x * G, y * G); const s = Math.hypot(sx, sy); if (s > 0.0002) a = Math.atan2(sy, sx); const len = many > 1 ? 7 + 7 * rnd() : 4 + 5 * rnd(); put(x, y, a + (rnd() - 0.5) * 0.3, 0.08 * rnd(), len, 0.6 + 0.4 * rnd(), 0.1); x += Math.cos(a) * len * u * 0.84; y += Math.sin(a) * len * u * 0.84; }
      if (i % 1500 < 6) yield;
    }
    const first = !home; const same = home && N === n; home = h2; fixed = f2; hold = hold2; grip = grip2;
    if (!same) { now = new Float32Array(n * 4); spin = new Float32Array(n); awake = new Uint8Array(n); wait = new Float32Array(n); for (let k = 0; k < n; k++) { now[k * 4] = h2[k * 4] + (rnd() - 0.5) * 90 * u; now[k * 4 + 1] = h2[k * 4 + 1] + (rnd() - 0.5) * 90 * u; now[k * 4 + 2] = rnd() * TAU; now[k * 4 + 3] = 0; } }
    N = n; if (gl) { gl.bindBuffer(gl.ARRAY_BUFFER, fixBuf); gl.bufferData(gl.ARRAY_BUFFER, fixed, gl.STATIC_DRAW); }
    if (first || !bar.held) { bar.tx = bar.rest[0]; bar.ty = bar.rest[1]; if (first) { bar.x = bar.tx; bar.y = bar.ty; } }
    awake.fill(1);
  }
  /** The work is cut into slices, so the page keeps moving. */
  function plan(at1) { cancelAnimationFrame(job); const g = arrange(); const work = () => { const t = performance.now(); let r; do r = g.next(); while (!r.done && (at1 || performance.now() - t < 6)); if (r.done) ready(); else job = requestAnimationFrame(work); }; work(); }
  function ready() {
    if (dead) return; colours();
    if (calm.matches || still()) { bar.pow = bar.tpow = 1; settle(); draw(); return; }
    if (!shown && seen) arrive(); draw(); wake();
  }
  const still = () => false;
  /** Strewn at random first; then the magnet is pushed under the card and a wave runs through the iron. */
  function arrive() { shown = true; bar.pow = 0; bar.tpow = 1; for (let k = 0; k < N; k++) { now[k * 4] = home[k * 4] + (rnd() - 0.5) * 110 * u; now[k * 4 + 1] = home[k * 4 + 1] + (rnd() - 0.5) * 110 * u; now[k * 4 + 2] = rnd() * TAU; now[k * 4 + 3] = 0; spin[k] = 0; awake[k] = 1; wait[k] = clock + 0.16 + home[k * 4] / (W * 2.1) + rnd() * 0.07; } }

  /* ----- the pull ----- */
  let ax; let ay; let bx; let by; const T = [0, 0, 0, 0, 0];
  function poles() { const c = Math.cos(bar.a) * POLE * u; const s = Math.sin(bar.a) * POLE * u; ax = bar.x + c; ay = bar.y + s; bx = bar.x - c; by = bar.y - s; }
  /** Where filing k wants to be: x, y, direction, rise, and how hard it is pulled. */
  function want(k) {
    const i = k * 4; const hx = home[i]; const hy = home[i + 1]; let x = hx; let y = hy; let a = home[i + 2]; let z = home[i + 3]; let pull = hold[k];
    const dx = hx - bar.x; const dy = hy - bar.y; const reach = REACH * u;
    if (bar.pow > 0.01 && dx * dx + dy * dy < reach * reach) {
      const e = 620 * u * u; const q = bar.pow * (o.pull / 100) * 9000 * u * u; const rx = hx - ax; const ry = hy - ay; const sx = hx - bx; const sy = hy - by; const r1 = rx * rx + ry * ry + e; const r2 = sx * sx + sy * sy + e;
      const k1 = q / (r1 * Math.sqrt(r1)) * 110 * u; const k2 = q / (r2 * Math.sqrt(r2)) * 110 * u; const Bx = (rx * k1 - sx * k2) / (110 * u); const By = (ry * k1 - sy * k2) / (110 * u); const B = Math.hypot(Bx, By);
      const fade = 1 - soft((Math.sqrt(dx * dx + dy * dy) / reach - 0.72) / 0.28); const m = soft((B / (hold[k] * 1.15 + 0.12) - 0.4) / 1.3) * fade;
      if (m > 0.001) {
        // onto the nearest line of force: that is what makes the chains
        const psi = Math.atan2(ry, rx) - Math.atan2(sy, sx); const gx = -ry / r1 + sy / r2; const gy = rx / r1 - sx / r2; const g = (Math.round(psi / LANES) * LANES - psi) / (gx * gx + gy * gy + 1e-7); const lim = 13 * u; const lx = clamp(gx * g, -lim, lim) * 0.82; const ly = clamp(gy * g, -lim, lim) * 0.82;
        const close = r1 < r2; const cx = close ? -rx : -sx; const cy = close ? -ry : -sy; const d = Math.sqrt(close ? r1 : r2); const go = Math.min(d * 0.5, 74 * u * (B / (B + 1.1)));
        x += (lx + (cx / d) * go) * m; y += (ly + (cy / d) * go) * m;
        const b2 = Math.atan2(By, Bx) * 2; const c2 = Math.cos(a * 2) * (1 - m) + Math.cos(b2) * m; const s2 = Math.sin(a * 2) * (1 - m) + Math.sin(b2) * m; a = Math.atan2(s2, c2) / 2;
        z = z * (1 - m) + soft((B - 1.1) / 3.2) * 0.95 * m; pull = Math.max(pull * (1 - m), Math.min(B, 3) * m);
      }
    }
    T[0] = x; T[1] = y; T[2] = a; T[3] = z; T[4] = pull;
  }
  function settle() { poles(); for (let k = 0; k < N; k++) { want(k); now[k * 4] = T[0]; now[k * 4 + 1] = T[1]; now[k * 4 + 2] = T[2]; now[k * 4 + 3] = T[3]; spin[k] = 0; awake[k] = 0; } }
  function step(dt) {
    let busy = 0; clock += dt; poles(); const reach = (REACH * u) ** 2; const wave = (clock - knock.t) * 1500 * u;
    for (let k = 0; k < N; k++) {
      const i = k * 4; const dx = home[i] - bar.x; const dy = home[i + 1] - bar.y; const near = dx * dx + dy * dy < reach;
      if (knock.on) { const d = Math.hypot(home[i] - knock.x, home[i + 1] - knock.y); if (d < wave && d > wave - 1500 * u * dt - 1) { awake[k] = 2; now[i + 3] = Math.min(1.25, now[i + 3] + 0.5 + 0.5 * rnd()); spin[k] += (rnd() - 0.5) * 44; now[i] += (rnd() - 0.5) * 16 * u; now[i + 1] += (rnd() - 0.5) * 16 * u; } }
      if (wait[k] > clock) { busy++; continue; }
      if (!awake[k] && !(near && bar.moving)) continue;
      want(k); let turn = T[2] - now[i + 2]; turn -= Math.PI * Math.round(turn / Math.PI); const ex = T[0] - now[i]; const ey = T[1] - now[i + 1]; const off2 = ex * ex + ey * ey;
      // friction: a small pull moves nothing, then everything gives way at once
      if (!awake[k]) { if (Math.abs(turn) < grip[k] && off2 < 9) continue; awake[k] = 1; }
      const p = T[4]; spin[k] += (turn * (420 + 620 * Math.min(p, 2.4)) - spin[k] * (17 + 9 * Math.min(p, 2.4))) * dt; now[i + 2] += spin[k] * dt;
      const quick = 1 - Math.exp(-dt * (off2 < 40 ? 24 : p > 1.1 || awake[k] === 2 ? 15 : 6.5)); now[i] += ex * quick; now[i + 1] += ey * quick; now[i + 3] += (T[3] - now[i + 3]) * (1 - Math.exp(-dt * 13));
      if (Math.abs(turn) < 0.012 && Math.abs(spin[k]) < 0.25 && off2 < 0.12 && Math.abs(T[3] - now[i + 3]) < 0.02) { awake[k] = 0; spin[k] = 0; } else busy++;
    }
    if (knock.on && wave > Math.hypot(W, H)) knock.on = false;
    return busy;
  }
  function tick(t) {
    frame = 0; if (dead || !home) return; const dt = clamp((t - last) / 1000, 0.001, 0.034); last = t;
    for (let left = dt; left > 0; left -= 0.004) { const s = Math.min(left, 0.004); bar.vx += ((bar.tx - bar.x) * 260 - bar.vx * 27) * s; bar.vy += ((bar.ty - bar.y) * 260 - bar.vy * 27) * s; bar.x += bar.vx * s; bar.y += bar.vy * s; }
    const da = bar.ta - bar.a; bar.a += da * (1 - Math.exp(-dt * 16)); const dp = bar.tpow - bar.pow; bar.pow += dp * (1 - Math.exp(-dt * (dp > 0 ? 9 : 12)));
    bar.moving = Math.abs(bar.vx) + Math.abs(bar.vy) > 2 || Math.abs(bar.tx - bar.x) + Math.abs(bar.ty - bar.y) > 0.4 || Math.abs(da) > 0.002 || Math.abs(dp) > 0.004;
    let busy = 0; const parts = Math.max(1, Math.round(dt / 0.0085)); for (let k = 0; k < parts; k++) busy = step(dt / parts);
    draw(); if (seen && (busy || bar.moving || knock.on)) frame = requestAnimationFrame(tick);
  }
  function wake() { if (dead || !home) return; if (calm.matches) { bar.x = bar.tx; bar.y = bar.ty; bar.a = bar.ta; bar.pow = bar.tpow; settle(); draw(); return; } if (!frame && seen) { last = performance.now(); bar.moving = true; frame = requestAnimationFrame(tick); } }

  /* ----- hands ----- */
  let hand = null; let lift = 0;
  const point = (e) => { const r = root.getBoundingClientRect(); return [((e.clientX - r.left) / r.width) * W, ((e.clientY - r.top) / r.height) * H]; };
  on(root, 'pointermove', (e) => {
    clearTimeout(lift); const [x, y] = point(e); bar.held = true;
    if (hand) { const dx = e.clientX - hand.x; hand.x = e.clientX; hand.far += Math.abs(dx) + Math.abs(e.clientY - hand.y); hand.y = e.clientY; if (hand.far > 6) { bar.ta += dx * 0.013; wake(); return; } }
    if (bar.tpow === 0 || bar.pow < 0.05) { bar.x = x; bar.y = y; bar.vx = bar.vy = 0; } bar.tpow = 1; bar.tx = x; bar.ty = y; wake();
  });
  on(root, 'pointerdown', (e) => { if (e.button) return; root.setPointerCapture(e.pointerId); hand = { x: e.clientX, y: e.clientY, far: 0 }; });
  const strike = (x, y) => { if (calm.matches) return; Object.assign(knock, { x, y, t: clock, on: true }); wake(); };
  on(root, 'pointerup', (e) => { const h = hand; hand = null; if (h && h.far <= 6) strike(...point(e)); }); on(root, 'pointercancel', () => { hand = null; });
  // the magnet is taken away, the word gathers its iron again, and the magnet lies back in its place
  const away = () => { if (hand) return; clearTimeout(lift); bar.tpow = 0; wake(); lift = setTimeout(() => { bar.held = false; bar.x = bar.tx = bar.rest[0]; bar.y = bar.ty = bar.rest[1]; bar.vx = bar.vy = 0; bar.a = bar.ta = -0.42; bar.tpow = 1; awake?.fill(1); wake(); }, calm.matches ? 0 : 520); };
  on(root, 'pointerleave', away);
  on(root, 'keydown', (e) => {
    const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (go) { e.preventDefault(); clearTimeout(lift); bar.held = true; if (e.shiftKey && go[0]) bar.ta += go[0] * 0.26; else { bar.tx = clamp(bar.tx + go[0] * 46 * u, 0, W); bar.ty = clamp(bar.ty + go[1] * 46 * u, 0, H); } wake(); }
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); strike(bar.x, bar.y); }
  });
  on(root, 'blur', () => { if (bar.held) away(); });

  /* ----- start ----- */
  function measure() { const [w, h] = boxOf(root); if (w < 20 || h < 20) return false; const same = Math.abs(w - W) < 0.5 && Math.abs(h - H) < 0.5; W = w; H = h; u = clamp(Math.min(W / 1100, H / 560), 0.55, 1.35); dpr = Math.min(devicePixelRatio || 1, 2); return !same; }
  let sized = 0; const ro = new ResizeObserver(() => { if (!measure()) return; clearTimeout(sized); if (home) { draw(); sized = setTimeout(() => plan(), 140); } else plan(); });
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (!seen || !home) return; if (!shown && !calm.matches) arrive(); wake(); }, { threshold: 0.05 });
  if (!gl || !build()) root.dataset.gl = 'off';
  const go = () => { if (dead || root.dataset.gl === 'off') { if (!dead && measure()) { const g = arrange(); g.next(); } return; } ro.observe(root); io.observe(root); if (measure()) plan(); };
  const f = getComputedStyle(word); (document.fonts ? document.fonts.load(`${f.fontWeight} 100px ${f.fontFamily}`, word.textContent || 'A').catch(() => []) : Promise.resolve()).then(go);
  let said = word.textContent;

  return {
    update(next = {}) { const before = `${o.amount}`; o = { ...o, ...next }; if (word.textContent !== said || `${o.amount}` !== before) { said = word.textContent; if (W) plan(); } else { colours(); awake?.fill(1); wake(); if (!frame) draw(); } },
    replay() { if (home && !calm.matches) { arrive(); wake(); } },
    destroy() {
      dead = true; off.abort(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(job); clearTimeout(lift); clearTimeout(sized);
      for (const p of ['font-size', 'left', 'top']) word.style.removeProperty(p); if (!word.getAttribute('style')) word.removeAttribute('style'); delete root.dataset.gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext(); const fresh = canvas.cloneNode(false); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh);
    },
  };
}
