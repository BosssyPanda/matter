// The picture is cut into thin strands along the direction in which it runs. In every strand the stretches between two brightness limits are really
// sorted from light to dark, so nothing is invented or stretched: every colour in a run was there before. The outline of dark things stops a run.
// One pass on the graphics chip draws the strands as wet paint over the sharp picture.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** The same number for the same strand, always: the same settings give the same picture. */
const hash = (n) => { let h = Math.imul(n + 7919, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return ((h >>> 0) % 65536) / 65536; };
const wave = (x, seed) => { const i = Math.floor(x), f = smooth(x - i); return mix(hash(i + seed * 977), hash(i + 1 + seed * 977), f); };

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D runs, photo;
uniform vec2 dim, uvA, uvB, along, across, base, count, step_;
uniform float dpr, shine, amt;
out vec4 o;
vec3 lin(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
void main() {
  vec2 p = vec2(gl_FragCoord.x, dim.y - gl_FragCoord.y) / dpr;
  vec3 col = texture(photo, p * uvA + uvB).rgb;
  float u = (dot(p, across) + base.x) / step_.x, v = (dot(p, along) + base.y) / step_.y - .5;
  int c = int(floor(u)), y = int(floor(v)); float t = v - float(y);
  ivec2 top = ivec2(count) - 1;
  vec4 a = texelFetch(runs, clamp(ivec2(c, y), ivec2(0), top), 0), b = texelFetch(runs, clamp(ivec2(c, y + 1), ivec2(0), top), 0);
  float ina = step(.002, a.a), inb = step(.002, b.a), cover = mix(ina, inb, t);
  if (cover > .001 && amt > 0.) {
    vec3 paint = lin((a.rgb * ina * (1. - t) + b.rgb * inb * t) / cover);
    // a strand is round: its left side takes the light, its right side falls away; at the end of a run the paint gathers in a bead
    float n = fract(u) * 2. - 1., left = mix(a.a, b.a, t) * 255. - 1.;
    float bead = 1. - smoothstep(0., 7. / step_.y, left), wide = smoothstep(2.2, 4., step_.x * dpr); // too fine for the screen: flat, or the strands beat against its pixels
    float light = (-n * .13 - .05 * n * n) * wide;
    float glint = exp(-pow((n + .38) * 2.6, 2.)) * wide;
    vec3 wet = paint * (1. + shine * (light * 1.5 + bead * (.20 - .62 * smoothstep(-.2, 1., n))));
    wet += shine * glint * (.030 + .22 * dot(paint, vec3(.3, .5, .2)) * (.35 + bead));
    col = mix(col, wet, cover * min(1., amt * 1.6));
  }
  col = clamp(col, 0., 1.);
  o = vec4(mix(col * 12.92, 1.055 * pow(col, vec3(1. / 2.4)) - .055, step(.0031308, col)), 1.);
}`;

export function mount(root, options = {}) {
  let o = { angle: 90, length: 520, start: 34, low: 26, strand: 2, shine: 60, amount: 100, ...options };
  const off = new AbortController(), on = (t, n, f, x) => t.addEventListener(n, f, { signal: off.signal, ...x });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-pixel-sort__paint' });
  canvas.setAttribute('aria-hidden', 'true');
  const hand = Object.assign(document.createElement('div'), { className: 'mt-pixel-sort__hand', tabIndex: 0 });
  hand.setAttribute('role', 'application');
  hand.setAttribute('aria-label', 'Running paint on the picture. Arrow keys set the direction, Enter lets it run again.');
  root.append(hand);

  let media = null, gl = null, prog = null, U = {}, texRuns = null, texPhoto = null, buf = null;
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, fit = null, grid = null, angle = o.angle, turned = false;
  let src = null, key = null, out = null, front = null, reach = null, pull = null, goal = null, rise = null, delay = null;
  let ready = false, broken = false, dead = false, seen = false, started = false, live = false, stale = true, raf = 0, last = 0, tick = 0;
  let clock = null;                               // { t0, back }: runs grow from t0 on; back: they are drawn up first
  let grown = 0, drag = null;
  const later = () => { if (!raf && !dead && ready) raf = requestAnimationFrame(frame); };

  function pick() {
    let best = null, area = 0;
    for (const m of root.querySelectorAll('img, video, canvas')) { if (m === canvas) continue; const a = m.offsetWidth * m.offsetHeight; if (a > area) { best = m; area = a; } }
    return area >= 48 * 48 ? best : null;
  }
  const loaded = () => !!media && (media.localName === 'img' ? media.complete && media.naturalWidth > 0 : media.localName === 'video' ? media.readyState >= 2 : media.width > 0);

  // ---- where the picture lies
  function place() {
    const nw = media.offsetWidth, nh = media.offsetHeight; if (nw < 8 || nh < 8) return false;
    W = nw; H = nh; dpr = clamp(devicePixelRatio || 1, 1, 2);
    Object.assign(canvas.style, { left: `${media.offsetLeft}px`, top: `${media.offsetTop}px`, width: `${W}px`, height: `${H}px` });
    cw = Math.round(W * dpr); ch = Math.round(H * dpr); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const m = media, iw = m.naturalWidth || m.videoWidth || m.width || W, ih = m.naturalHeight || m.videoHeight || m.height || H, cs = getComputedStyle(m);
    const f = m.localName === 'canvas' && (!cs.objectFit || cs.objectFit === 'fill') ? 'fill' : cs.objectFit || 'fill';
    let sx = W / iw, sy = H / ih;
    if (f === 'cover') sx = sy = Math.max(sx, sy); else if (f === 'contain') sx = sy = Math.min(sx, sy); else if (f === 'none') sx = sy = 1; else if (f === 'scale-down') sx = sy = Math.min(1, sx, sy);
    const pos = (cs.objectPosition || '50% 50%').split(/\s+/), at = (t, free) => (t === undefined || t === 'center' ? 0.5 * free : t === 'left' || t === 'top' ? 0 : t === 'right' || t === 'bottom' ? free : t.endsWith('%') ? (parseFloat(t) / 100) * free : parseFloat(t) || 0);
    const ox = at(pos[0], W - iw * sx), oy = at(pos[1] ?? pos[0], H - ih * sy);
    fit = { uvA: [1 / (iw * sx), 1 / (ih * sy)], uvB: [-ox / (iw * sx), -oy / (ih * sy)], box: [ox, oy, iw * sx, ih * sy] };
    return true;
  }

  // ---- the strands: a copy of the picture, turned so that every column runs in the chosen direction
  const counts = new Uint32Array(256), small = document.createElement('canvas'), pen = small.getContext('2d', { willReadFrequently: true });
  function strands() {
    const a = (angle * Math.PI) / 180, along = [Math.cos(a), Math.sin(a)], across = [along[1], -along[0]];
    const su = clamp(o.strand, 1, 14) * clamp(Math.min(W, H) / 500, 0.6, 1), sv = 1, U_ = Math.abs(W * across[0]) + Math.abs(H * across[1]), V_ = Math.abs(W * along[0]) + Math.abs(H * along[1]);
    const cols = Math.ceil(U_ / su) + 1, rows = Math.ceil(V_ / sv) + 1, bu = (cols * su) / 2 - (across[0] * W + across[1] * H) / 2, bv = (rows * sv) / 2 - (along[0] * W + along[1] * H) / 2;
    const n = cols * rows, same = grid && grid.cols === cols && grid.rows === rows && grid.angle === angle; grid = { along, across, su, sv, cols, rows, bu, bv, angle };
    if (small.width !== cols || small.height !== rows) { small.width = cols; small.height = rows; } else { pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, cols, rows); }
    pen.imageSmoothingQuality = 'high'; pen.save(); pen.setTransform(across[0] / su, along[0] / sv, across[1] / su, along[1] / sv, bu / su, bv / sv);
    pen.beginPath(); pen.rect(0, 0, W, H); pen.clip(); pen.drawImage(media, ...fit.box); pen.restore();
    try { src = pen.getImageData(0, 0, cols, rows).data; } catch { return false; }
    if (!key || key.length !== n) { key = new Uint8Array(n); out = new Uint8Array(n * 4); }
    counts.fill(0);
    for (let i = 0, q = 0; i < n; i++, q += 4) if ((key[i] = src[q + 3] < 200 ? 0 : Math.max(1, Math.round(0.3 * src[q] + 0.56 * src[q + 1] + 0.14 * src[q + 2])))) counts[key[i]]++;
    if (!same) {
      front = new Float32Array(cols); reach = new Float32Array(cols); pull = new Float32Array(cols); goal = new Float32Array(cols); rise = new Float32Array(cols); delay = new Float32Array(cols);
      for (let c = 0; c < cols; c++) { const x = (c * su) / 46; front[c] = (wave(x, 1) - 0.5) * 0.24 + (wave(x * 5, 2) - 0.5) * 0.07 + (hash(c) - 0.5) * 0.03; reach[c] = 0.5 + 0.75 * wave(x * 1.7, 3) + 0.35 * hash(c + 4001); delay[c] = 0.55 * wave(x * 0.9, 4) + 0.2 * hash(c + 9001); }
    }
    return true;
  }

  // ---- sorting: counted, not compared, so a strand costs what it is long
  /** The limit under which nothing runs. In a dark picture it is lower: the brighter half runs in any picture. */
  function darkest(low) {
    const most = low * 2.55; let n = 0, k = 0; for (const c of counts) n += c;
    for (let sum = 0; k < most; k++) { sum += counts[k]; if (sum > n * low * 0.017) break; }
    return Math.round(k);
  }
  const bins = new Uint16Array(257), order = new Uint16Array(8192);
  function sort() {
    const { cols, rows, sv } = grid, bridge = 13 * clamp(Math.min(W, H) / 640, 0.5, 1.6), lo = darkest(clamp(o.low, 0, 95)), hi = 252, full = (clamp(o.length, 0, 2000) * clamp(H / 640, 0.45, 1.3)) / sv, from = (clamp(o.start, -10, 100) / 100) * rows;
    out.fill(0);
    for (let c = 0; c < cols; c++) {
      const g = smooth((grown - delay[c]) / (1 - 0.72 * delay[c])), most = Math.min(8191, full * reach[c] * g + pull[c]); if (most < 2) continue;
      let y = Math.max(0, Math.round(pull[c] > 1 ? Math.min(from + front[c] * rows, mix(from + front[c] * rows, rise[c], smooth(pull[c] / 60))) : from + front[c] * rows));
      while (y < rows) {
        let k = key[y * cols + c]; if (k < lo || k > hi || k === 0) { y++; continue; }
        const y0 = y; let gapped = 0, end = y;                  // a thin dark line is taken along and sinks to the end of the run; a real shadow stops it
        const cap = Math.round(most * (0.72 + 0.56 * hash(c * 31 + (y0 >> 3))));
        while (y < rows && y - y0 < cap) { k = key[y * cols + c]; if (k === 0) break; if (k < lo || k > hi) { if (++gapped > bridge) break; } else { gapped = 0; end = y + 1; } y++; }
        const n = end - y0; y = Math.max(end, y0 + 1); if (n < 5) continue;
        bins.fill(0); for (let i = 0; i < n; i++) bins[256 - key[(y0 + i) * cols + c]]++;
        for (let i = 1; i < 257; i++) bins[i] += bins[i - 1];
        for (let i = n - 1; i >= 0; i--) order[--bins[256 - key[(y0 + i) * cols + c]]] = y0 + i;
        // colours of the same brightness lie side by side in any order: a short running mean turns them into one smooth ramp
        const r = Math.min(9, 1 + (n >> 4)); let R = 0, G = 0, B = 0, w = 0;
        for (let i = 0; i < Math.min(n, r); i++) { const q = (order[i] * cols + c) * 4; R += src[q]; G += src[q + 1]; B += src[q + 2]; w++; }
        for (let i = 0; i < n; i++) {
          const a = i + r, b = i - r - 1; if (a < n) { const q = (order[a] * cols + c) * 4; R += src[q]; G += src[q + 1]; B += src[q + 2]; w++; } if (b >= 0) { const q = (order[b] * cols + c) * 4; R -= src[q]; G -= src[q + 1]; B -= src[q + 2]; w--; }
          const d = ((y0 + i) * cols + c) * 4; out[d] = R / w; out[d + 1] = G / w; out[d + 2] = B / w; out[d + 3] = Math.min(254, n - i) + 1;
        }
      }
    }
  }

  // ---- WebGL
  function tex(unit, near) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) return false;
    const mk = (type, s_) => { const s = gl.createShader(type); gl.shaderSource(s, s_); gl.compileShader(s); gl.attachShader(prog, s); return s; };
    prog = gl.createProgram(); prog.parts = [mk(gl.VERTEX_SHADER, VERT), mk(gl.FRAGMENT_SHADER, FRAG)]; gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(prog, i).name; U[q] = gl.getUniformLocation(prog, q); }
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    texRuns = tex(0, true); texPhoto = tex(1, false); gl.useProgram(prog); gl.uniform1i(U.runs, 0); gl.uniform1i(U.photo, 1);
    return true;
  }
  function photo() {
    if (!stale) return true;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texPhoto); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, media); gl.generateMipmap(gl.TEXTURE_2D); stale = false; return true; } catch { return false; }
  }
  function draw() {
    photo(); sort();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texRuns); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, grid.cols, grid.rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, out);
    gl.viewport(0, 0, cw, ch);
    gl.uniform2f(U.dim, cw, ch); gl.uniform2f(U.uvA, ...fit.uvA); gl.uniform2f(U.uvB, ...fit.uvB); gl.uniform2f(U.along, ...grid.along); gl.uniform2f(U.across, ...grid.across); gl.uniform2f(U.base, grid.bu, grid.bv);
    gl.uniform2f(U.count, grid.cols, grid.rows); gl.uniform2f(U.step_, grid.su, grid.sv); gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.shine, clamp(o.shine / 100, 0, 1)); gl.uniform1f(U.amt, clamp(o.amount / 100, 0, 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- time
  const DOWN = 1250, UP = 300;
  function frame(now) {
    raf = 0; if (dead || broken) return;
    const dt = clamp(now - (last || now - 16), 1, 50); last = now; let move = false;
    if (live && seen && loaded() && now - tick > 40) { tick = now; stale = true; strands(); }
    if (turned) { turned = false; const p = pull; strands(); if (pull !== p) for (let c = 0; c < grid.cols; c++) pull[c] = goal[c] = 0; }
    if (clock) {
      if (clock.back) { const t = (now - clock.t0) / UP; grown = clock.from * (1 - t * t); for (let c = 0; c < pull.length; c++) pull[c] = clock.kept[c] * Math.max(0, 1 - t * t); if (t >= 1) { grown = 0; pull.fill(0); goal.fill(0); clock = { t0: now + 90 }; } }
      else { const t = clamp((now - clock.t0) / DOWN, 0, 1); grown = 1 - (1 - t) ** 2.2; if (t >= 1) { grown = 1; clock = null; } }
      move = true;
    } else if (grown < 1) { grown += (1 - grown) * (1 - Math.exp(-dt / 150)); if (grown > 0.996) grown = 1; move = true; }
    if (!clock?.back) for (let c = 0; c < pull.length; c++) { const d = goal[c] - pull[c]; if (d > 0.4) { pull[c] += d * (1 - Math.exp(-dt / 105)); move = true; } }
    draw();
    if (move || (live && seen)) later(); else last = 0;
  }
  function run() { if (!ready) return; if (calm()) { grown = 1; clock = null; pull.fill(0); goal.fill(0); } else clock = { t0: performance.now() + 40 }; if (!calm()) grown = 0; later(); }
  /** Everything is drawn up again, then it runs once more. */
  function again() { if (!ready) return; if (calm()) { run(); return; } clock = { t0: performance.now(), back: true, from: grown, kept: Float32Array.from(pull) }; later(); }
  function arrive() { if (!ready || started || !seen) return; started = true; run(); }

  // ---- start and changes
  const fail = () => { broken = true; canvas.remove(); };
  function build() {
    if (dead || broken || !loaded() || !place()) return;
    if (!gl && !setup()) { fail(); return; }
    stale = true; if (!strands() || !photo()) { fail(); return; }
    ready = true; if (started) { grown = 1; later(); } else { grown = 0; draw(); arrive(); }
  }
  function adopt() {
    const m = pick(); if (m === media) return;
    if (media) size.unobserve(media);
    canvas.remove(); media = m; ready = false; started = false; if (!m) return;
    m.after(canvas); size.observe(m); live = m.localName === 'video' ? !m.paused : m.localName === 'canvas';
    if (m.localName === 'video') for (const n of ['play', 'pause', 'ended', 'seeked', 'loadeddata']) on(m, n, () => { live = !media.paused; if (!ready) build(); else { stale = true; strands(); later(); } });
    on(m, 'load', build);
    if (m.localName === 'img' && m.decode) m.decode().then(build, build); else build();
  }

  // ---- hand and keys
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return [clamp(((e.clientX - r.left) / (r.width || 1)) * W, 0, W), clamp(((e.clientY - r.top) / (r.height || 1)) * H, 0, H)]; };
  const busy = (t) => { const a = t.closest?.('a, button, input, select, textarea, summary, [role="button"], [contenteditable]'); return !!a && a !== root; };
  /** Wet paint under the pointer: the strands near it start there and run up to 400 px further. They stay. */
  function touch(x, y) {
    const u = (x * grid.across[0] + y * grid.across[1] + grid.bu) / grid.su, v = (x * grid.along[0] + y * grid.along[1] + grid.bv) / grid.sv, wide = 58 / grid.su;
    for (let c = Math.max(0, Math.floor(u - 2.6 * wide)); c < Math.min(grid.cols, u + 2.6 * wide); c++) {
      const k = Math.exp(-(((c - u) / wide) ** 2)) * (0.72 + 0.56 * hash(c + 77)); if (k < 0.06) continue;
      const top = v - 16 * k + 26 * (hash(c + 311) - 0.5); if (goal[c] < 1 || top < rise[c]) rise[c] = goal[c] < 1 ? top : Math.min(rise[c], top);
      goal[c] = Math.max(goal[c], Math.min(400, 400 * k));
    }
  }
  function turn(to) {
    to = ((Math.round(to) % 360) + 360) % 360; if (to === angle) return;
    const by = Math.abs(((to - angle + 540) % 360) - 180); angle = to; turned = true;
    if (!calm() && !clock) grown = Math.max(0.12, Math.min(grown, 1 - by / 70)); // the paint draws back, then runs out the new way
  }
  on(root, 'pointermove', (e) => {
    if (!ready || o.amount <= 0) return; const [x, y] = spot(e);
    if (drag) { const dx = x - drag.x, dy = y - drag.y; if (Math.hypot(dx, dy) > 26) { if (!drag.far) { drag.far = true; root.dataset.held = ''; } turn((Math.atan2(dy, dx) * 180) / Math.PI); later(); } return; }
    if (e.pointerType !== 'touch' && !clock?.back) { touch(x, y); if (calm()) pull.set(goal); later(); }
  });
  on(root, 'pointerdown', (e) => { if (!ready || e.button > 0 || busy(e.target)) return; const [x, y] = spot(e); drag = { x, y, far: false, id: e.pointerId }; try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ } });
  const drop = (e) => { if (!drag) return; const d = drag; drag = null; delete root.dataset.held; try { root.releasePointerCapture(d.id); } catch { /* already free */ } if (e.type === 'pointerup' && !d.far) again(); else later(); };
  for (const n of ['pointerup', 'pointercancel']) on(root, n, drop);
  on(root, 'dragstart', (e) => { if (e.target === media) e.preventDefault(); });
  on(hand, 'keydown', (e) => {
    const to = { ArrowRight: 0, ArrowDown: 90, ArrowLeft: 180, ArrowUp: 270 }[e.key];
    if (to !== undefined) { turn(to); if (turned) { turned = false; strands(); pull.fill(0); goal.fill(0); run(); } } else if (e.key === 'Enter' || e.key === ' ') again(); else return;
    e.preventDefault();
  });

  // ---- keeping up with the page
  const size = new ResizeObserver(() => { if (!media) return; if (!ready) { build(); return; } if (media.offsetWidth === W && media.offsetHeight === H && dpr === clamp(devicePixelRatio || 1, 1, 2)) return; if (place() && strands()) later(); });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { arrive(); if (live) later(); } }, { threshold: 0.2 });
  let wait = 0;
  const ours = (n) => n === canvas || n === hand;
  const watch = new MutationObserver((l) => { if (l.every((r) => ours(r.target) || [...r.addedNodes, ...r.removedNodes].every(ours))) return; cancelAnimationFrame(wait); wait = requestAnimationFrame(adopt); });
  size.observe(root); sight.observe(root); watch.observe(root, { subtree: true, childList: true });
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); fail(); });
  adopt();

  return {
    update(next) {
      const was = o; o = { ...o, ...next }; if (!ready) { adopt(); return; }
      if (o.angle !== was.angle) angle = o.angle;
      if (o.angle !== was.angle || o.strand !== was.strand) { strands(); pull.fill(0); goal.fill(0); }
      if (!clock) grown = 1;
      canvas.style.display = o.amount > 0 ? '' : 'none'; later();
    },
    replay() { if (!ready) return; pull.fill(0); goal.fill(0); run(); },
    destroy() {
      dead = true; off.abort(); size.disconnect(); sight.disconnect(); watch.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(wait);
      if (gl) { for (const t of [texRuns, texPhoto]) gl.deleteTexture(t); gl.deleteBuffer(buf); for (const s of prog.parts) gl.deleteShader(s); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      canvas.remove(); hand.remove(); delete root.dataset.held;
    },
  };
}
