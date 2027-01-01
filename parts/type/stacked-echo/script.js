// Seven coats. The distance of every point of the wall to the nearest letter is worked out once; a shader then asks for each coat from front to back whether it
// reaches that far. So every stripe is exactly parallel to the letters, and tipping the stack or sending the colours outward costs nothing.
const SETS = { // from the letters outward, over and over; the last one is also the dark line round the letters
  Kitchen: ['#e8622a', '#b5321f', '#e5a823', '#5b1d16', '#6c7530', '#f0dcb0', '#24100b'],
  'Petrol station': ['#d9261c', '#f4efe2', '#0f6f68', '#f2b632', '#123f47', '#e9805b', '#0b1d22'],
  Cinema: ['#a3122a', '#e9b44c', '#5a0f2b', '#e86a3c', '#f3d9b0', '#7d1b1b', '#1c0610'],
  'Ice cream van': ['#f48fa4', '#fff1dc', '#3fa58a', '#f7c948', '#d8432f', '#8fd0bd', '#3a1420'],
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()), n = m ? parseInt(m[1], 16) : 0xf6e7c6; return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const light = (c) => { const [r, g, b] = c.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const COATS = 72;
const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D far, ink; uniform vec2 size, pad; uniform float fine, cell, band, born, line, age, wait; uniform vec4 tip; uniform int base, kinds; uniform vec3 paint[8], letters, dark;
out vec4 o;
float reach(vec2 q) { return texture(far, (q + pad) / (size + 2. * pad)).r * cell; }
void main() {
  vec2 q = vec2(gl_FragCoord.x, size.y * fine - gl_FragCoord.y) / fine; float free = 1.; vec3 c = vec3(0.);
  float a = texture(ink, q / size).a; c += letters * a; free -= a;
  float d = reach(q), k = clamp(.5 + (line - d) * fine, 0., 1.) * free; c += dark * k; free -= k;
  for (int j = 0; j < ${COATS}; j++) {
    if (free < .004) break;
    float n = float(j) + born, t = clamp((age - n * wait) / .62, 0., 1.), grow = t >= 1. ? 1. : 1. - pow(1. - t, 3.) * cos(t * 5.2); // comes out from behind the letters and overshoots once
    vec2 lag = mix(tip.xy, tip.zw, min(1., n / 14.)); float r = line + n * band * grow; d = reach(q - lag * n * grow);
    k = clamp(.5 + (r - d) * fine, 0., 1.) * free; if (n * grow < .002) k = 0.;
    int i = (j - base) % kinds; if (i < 0) i += kinds; c += paint[i] * k; free -= k;
  }
  o = vec4(c + dark * free, 1.);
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
  let o = { set: 'Kitchen', letters: '#f6e7c6', band: 24, lean: 42, toward: 70, ...options };
  const words = root.querySelector('.mt-stacked-echo__words'), wall = root.querySelector('.mt-stacked-echo__wall'), still = matchMedia('(prefers-reduced-motion: reduce)');
  // A fresh canvas at every mount: a context that was given back cannot be used again.
  const old = root.querySelector('.mt-stacked-echo__paint'), canvas = old.cloneNode(false); old.replaceWith(canvas);
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' });
  const colours = () => { const s = SETS[o.set] || SETS.Kitchen; root.style.setProperty('--letters', o.letters); root.style.setProperty('--wall', s[s.length - 1]); };
  if (!gl) { colours(); return { update(n) { o = { ...o, ...n }; colours(); }, destroy() { root.style.removeProperty('--letters'); root.style.removeProperty('--wall'); if (!root.getAttribute('style')) root.removeAttribute('style'); } }; }

  const make = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const prog = gl.createProgram(); gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
  const at = (n) => gl.getUniformLocation(prog, n), U = Object.fromEntries(['far', 'ink', 'size', 'pad', 'fine', 'cell', 'band', 'born', 'line', 'age', 'wait', 'tip', 'base', 'kinds', 'paint', 'letters', 'dark'].map((n) => [n, at(n)]));
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(gl.getAttribLocation(prog, 'p')); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const exact = !!gl.getExtension('OES_texture_float_linear'); // without it the distances are kept in half the digits, which is still smooth
  const sheet = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  sheet(0); sheet(1); gl.uniform1i(U.far, 0); gl.uniform1i(U.ink, 1);

  let W = 0, H = 0, fine = 1, pad = 0, job = null, ready = false, frame = 0, last = 0, seen = false, dead = false, wait = 0.03, shown = '';
  let age = 0, sent = 0, goal = 0, push = 0, near = [0, 0], far = [0, 0], aim = [0, 0], held = 0, holding = false, timer = 0;
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), big = document.createElement('canvas').getContext('2d');

  function splits(list, n) { if (n === 1) return [[list.join(' ')]]; const out = []; for (let i = 1; i <= list.length - n + 1; i++) for (const rest of splits(list.slice(i), n - 1)) out.push([list.slice(0, i).join(' '), ...rest]); return out; }
  /** Breaks the words into the lines that let them stand largest in the middle of the wall. */
  function setting() {
    const s = getComputedStyle(words); let t = words.textContent.trim().replace(/\s+/g, ' ').slice(0, 90); if (s.textTransform === 'uppercase') t = t.toUpperCase(); if (s.textTransform === 'lowercase') t = t.toLowerCase();
    const face = (px) => `${s.fontWeight} ${px}px ${s.fontFamily}`, space = (parseFloat(s.letterSpacing) || 0) / 100; pen.font = face(100); try { pen.fontStretch = s.fontStretch; } catch { /* Safari: none */ }
    const wide = (x) => pen.measureText(x).width / 100 + space * Math.max(0, x.length - 1), ink = pen.measureText(t || 'H'), up = Math.max(0.5, ink.actualBoundingBoxAscent / 100), down = Math.max(0, ink.actualBoundingBoxDescent / 100), step = Math.max(0.82, up + down * 0.55 + 0.1);
    const list = t.split(' '); let best = { size: 0, lines: [t] };
    for (let n = 1; n <= Math.min(4, list.length); n++) for (const lines of splits(list, n)) { const size = Math.min((W * 0.74) / Math.max(0.3, ...lines.map(wide)), (H * 0.64) / (up + down + step * (n - 1))); if (size > best.size) best = { size, lines }; }
    return { ...best, widths: best.lines.map(wide), face: face(best.size), stretch: s.fontStretch, space, up, down, step };
  }
  function write(ctx, type, dx, dy, scale) {
    const { size, lines, widths, up, down, step, space } = type; ctx.setTransform(scale, 0, 0, scale, dx * scale, dy * scale); ctx.font = type.face; try { ctx.fontStretch = type.stretch; } catch { /* Safari: none */ } ctx.fillStyle = '#000';
    const tall = (up + down + step * (lines.length - 1)) * size; let y = (H - tall) / 2 + up * size;
    for (const [n, t] of lines.entries()) { const x = (W - widths[n] * size) / 2; let before = ''; [...t].forEach((c, i) => { before += c; ctx.fillText(c, x + ctx.measureText(before).width - ctx.measureText(c).width + i * space * size, y); }); y += step * size; }
  }
  /** Letters once in full sharpness, and once small for the distances. */
  function lay() {
    const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h || dead) return;
    W = w; H = h; fine = Math.min(2, devicePixelRatio || 1); colours();
    const type = setting(), cw = Math.round(W * fine), ch = Math.round(H * fine); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    big.canvas.width = cw; big.canvas.height = ch; write(big, type, 0, 0, fine);
    pad = Math.max(W, H) * 0.3; const cell = Math.max(1.5, (W + 2 * pad) / 1100), gw = Math.ceil((W + 2 * pad) / cell), gh = Math.ceil((H + 2 * pad) / cell);
    pen.canvas.width = gw; pen.canvas.height = gh; write(pen, type, pad, pad, 1 / cell);
    const px = pen.getImageData(0, 0, gw, gh).data, grid = new Float32Array(gw * gh), ink = new Float32Array(gw * gh); let any = false;
    for (let i = 0; i < ink.length; i++) { ink[i] = px[i * 4 + 3] / 255; if (ink[i]) any = true; }
    if (!any) ink[Math.floor(gh / 2) * gw + Math.floor(gw / 2)] = 1; // no words: rings round the middle
    job = { steps: distances(ink, gw, gh, grid), grid, gw, gh, cell }; run();
  }
  function finish() {
    gl.activeTexture(gl.TEXTURE1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, big.canvas); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.activeTexture(gl.TEXTURE0); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.texImage2D(gl.TEXTURE_2D, 0, exact ? gl.R32F : gl.R16F, job.gw, job.gh, 0, gl.RED, gl.FLOAT, job.grid);
    gl.uniform1f(U.cell, job.cell); job = null; if (!ready) { ready = true; root.dataset.gl = 'on'; if (still.matches) age = 99; }
  }
  function draw() {
    const set = SETS[o.set] || SETS.Kitchen, band = Math.max(5, o.band * clamp(W / 1100, 0.45, 1.6)), base = Math.floor(sent); let dark = hex(set[set.length - 1]); const top = hex(o.letters);
    const a = light(top), b = light(dark); if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 3) dark = a > 0.3 ? [0.03, 0.02, 0.02] : [1, 0.98, 0.93]; // the line round the letters keeps them readable whatever colour they get
    gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(U.size, W, H); gl.uniform2f(U.pad, pad, pad); gl.uniform1f(U.fine, fine); gl.uniform1f(U.band, band); gl.uniform1f(U.line, band * 0.62); gl.uniform1f(U.born, sent - base); gl.uniform1i(U.base, ((base % set.length) + set.length) % set.length);
    gl.uniform1i(U.kinds, set.length); gl.uniform3fv(U.paint, [...set.flatMap(hex), ...new Array((8 - set.length) * 3).fill(0)]); gl.uniform3fv(U.letters, top); gl.uniform3fv(U.dark, dark);
    wait = 0.9 / Math.max(6, Math.hypot(W, H) / 2 / band); gl.uniform1f(U.age, age); gl.uniform1f(U.wait, wait); gl.uniform4f(U.tip, near[0] * band, near[1] * band, far[0] * band, far[1] * band);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  /** Where the stack tips when nobody touches it. At most 0.55 of a stripe for each coat, so that no stripe ever disappears. */
  const rest = () => { const a = (o.toward * Math.PI) / 180, l = (o.lean / 100) * 0.55; return [Math.cos(a) * l, Math.sin(a) * l]; };
  function tick(now) {
    frame = 0; const dt = Math.min(0.034, (now - last) / 1000 || 0.016); last = now;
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

  const over = (e) => { if (e.pointerType === 'touch') return; const r = root.getBoundingClientRect(), x = clamp((e.clientX - r.left) / r.width, 0, 1) * 2 - 1, y = clamp((e.clientY - r.top) / r.height, 0, 1) * 2 - 1, l = 0.1 + (o.lean / 100) * 0.55; aim = o.lean ? [x * l, y * l] : [0, 0]; run(); };
  const out = () => { aim = rest(); stop(); run(); };
  const down = (e) => { if (e.button) return; held = performance.now(); clearTimeout(timer); timer = setTimeout(() => { holding = true; run(); }, 260); };
  function stop() { clearTimeout(timer); if (!holding) return; holding = false; goal = Math.ceil(goal); run(); }
  const click = () => { if (held && performance.now() - held > 260) { held = 0; return; } held = 0; goal = Math.round(goal) + 1; run(); };
  const gone = (e) => { e.preventDefault(); ready = false; };

  wall.addEventListener('pointermove', over); wall.addEventListener('pointerleave', out); wall.addEventListener('pointerdown', down); wall.addEventListener('pointerup', stop); wall.addEventListener('pointercancel', stop); wall.addEventListener('click', click); canvas.addEventListener('webglcontextlost', gone);
  aim = rest(); near = [...aim]; far = [...aim];
  const size = new ResizeObserver(lay); size.observe(root);
  const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); eye.observe(root);
  const face = () => `${getComputedStyle(words).fontWeight} 60px ${getComputedStyle(words).fontFamily}`;
  const load = () => { const f = face(); if (f === shown) return; shown = f; if (!document.fonts.check(f, words.textContent || 'A')) document.fonts.load(f, words.textContent || 'A').then(() => { if (!dead) lay(); }, () => {}); };
  load();

  return {
    update(next) { o = { ...o, ...next }; aim = rest(); near = [...aim]; far = [...aim]; load(); lay(); },
    destroy() {
      dead = true; cancelAnimationFrame(frame); clearTimeout(timer); size.disconnect(); eye.disconnect();
      wall.removeEventListener('pointermove', over); wall.removeEventListener('pointerleave', out); wall.removeEventListener('pointerdown', down); wall.removeEventListener('pointerup', stop); wall.removeEventListener('pointercancel', stop); wall.removeEventListener('click', click); canvas.removeEventListener('webglcontextlost', gone);
      gl.getExtension('WEBGL_lose_context')?.loseContext(); delete root.dataset.gl; root.style.removeProperty('--letters'); root.style.removeProperty('--wall'); if (!root.getAttribute('style')) root.removeAttribute('style'); canvas.removeAttribute('width'); canvas.removeAttribute('height');
    },
  };
}
