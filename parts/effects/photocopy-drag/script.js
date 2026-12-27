// A copier reads one line at a time. If the original moves while the light passes, every line remembers where the original was at that moment.
// So the whole effect is one short list: for every line of the copy, how far the original had been moved when that line was read.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const hash = (n) => { let h = Math.imul(n + 7919, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return ((h >>> 0) % 65536) / 65536; };
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** Any CSS colour, read back from one pixel, 0 to 1. */
const dot1 = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
function rgbOf(colour, other) { dot1.canvas.width = dot1.canvas.height = 1; dot1.fillStyle = other; dot1.fillStyle = colour; dot1.fillRect(0, 0, 1, 1); return [...dot1.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); }
const light = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D photo, lines;
uniform vec2 dim, uvA, uvB, now;
uniform vec4 page;                    // where the original lies on the glass: left, top, right, bottom
uniform vec3 paper, black, second;
uniform float dpr, bar, on, toner, dirt, cover, band, amt, rows, seed;
out vec4 o;
uint h_(uint x) { x ^= x >> 16; x *= 0x7feb352du; x ^= x >> 15; x *= 0x846ca68bu; x ^= x >> 16; return x; }
float rnd(vec2 p) { ivec2 i = ivec2(floor(p)); return float(h_(uint(i.x + 40000) * 0x9e3779b1u ^ h_(uint(i.y + 40000) + 0x85ebca6bu + uint(seed) * 977u)) >> 8) / 16777215.; }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + vec2(1, 1)), f.x), f.y); }
vec3 lit(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
vec3 srgb(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
vec2 moved(float y) { float v = clamp(y / (dim.y / dpr), 0., 1.) * rows - .5; int i = int(floor(v)), n = int(rows) - 1; return mix(texelFetch(lines, ivec2(clamp(i, 0, n), 0), 0).xy, texelFetch(lines, ivec2(clamp(i + 1, 0, n), 0), 0).xy, fract(v)); }
float inside(vec2 q) { vec2 a = min(q - page.xy, page.zw - q); return min(a.x, a.y); }
vec3 look(vec2 q, float lod) { return srgb(textureLod(photo, clamp(q, page.xy + 1., page.zw - 1.) * uvA + uvB, lod).rgb); }
float grey(vec3 c) { return dot(c, vec3(.30, .56, .14)); }
/** How much of the second colour a place gets: where the picture has a colour like it, or, in a picture without one, in its middle greys. */
float share(vec2 q, float lod) {
  if (inside(q) < 0.) return 0.;
  vec3 c = look(q, lod); float g = grey(c); vec3 d = c - g, e = second - grey(second);
  float like = dot(d, e) / max(.05, length(e)) ;
  return mix(smoothstep(.055, .17, like), smoothstep(.30, .46, g) * (1. - smoothstep(.70, .86, g)), band);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, dim.y - gl_FragCoord.y) / dpr, size = dim / dpr;
  float base = log2(max(1., length(vec2(textureSize(photo, 0)) * uvA) * .7071 / dpr));
  // ---- the copy: every line where the original was when it was read
  vec2 m = moved(p.y), q = p - m; float edge = inside(q);
  float fine = rnd(floor(p * 1.55) + 7.), soft_ = noise(p * .62), blot = noise(p * .035 + 9.) * .6 + noise(p * .09) * .4, n = mix(soft_, fine, .58);
  vec3 c = look(q, base), wide = look(q, base + 4.6); float g = grey(c), far = grey(wide);
  float d = 1. - g + (far - g) * .85;                                            // a copier is hard, and it loves edges
  d = smoothstep(.36, .80, d + (toner - .5) * .55);
  float solid = smoothstep(.62, .92, 1. - far) * d;                              // large black areas run out of toner
  d -= solid * (.10 + .60 * smoothstep(.42, .80, blot)) * (.35 + .65 * dirt);
  if (edge < 0.) d = 0.;
  d = max(d, (1. - smoothstep(0., 2.6 + 3. * noise(vec2(p.y * .05, 3.)), abs(edge + .8))) * (.42 + .3 * noise(p * .11 + 40.)));   // the edge of the original throws a shadow
  // the lid was open: along two edges of the sheet the glass saw the dark room
  vec2 r = size - p; float burn = min(r.x + 5. * noise(vec2(p.y * .018, 5.)) * 6. - 9., r.y + 26. * noise(vec2(p.x * .011, 8.)) - 7.);
  d = max(d, (1. - smoothstep(-6., 15., burn + 16. * (soft_ - .5))) * dirt * 1.15);
  // streaks run the way the paper runs; dust on the glass is where it is on every copy
  float col = floor(p.x / 1.6), st = rnd(vec2(col, 11.)), run = noise(vec2(col * 3.1, p.y * .012));
  d += dirt * (step(.982, st) * .34 * smoothstep(.35, .75, run) - step(st, .020) * .55 * smoothstep(.3, .7, run) - .16 * smoothstep(.55, .95, noise(vec2(p.x * .021, 21.))) * d);
  float dust = 0.; for (int k = 0; k < 14; k++) { vec2 at = vec2(rnd(vec2(float(k), 31.)), rnd(vec2(float(k), 37.))) * size; float s = .7 + 1.9 * pow(rnd(vec2(float(k), 41.)), 3.); dust = max(dust, 1. - smoothstep(s - .6, s + .6, length((p - at) * vec2(1., .72 + .6 * rnd(vec2(float(k), 43.)))))); }
  float ink = smoothstep(n * .92 - .10, n * .92 + .16, d - .06) * step(.001, d); ink = max(ink, dust * dirt);
  ink = max(ink, dirt * step(.9968, rnd(floor(p * .9) + 91.)) * .7);               // loose toner on the white
  // the second colour is a second pass through the machine: a little beside the first
  vec2 m2 = moved(p.y - 5.), q2 = p - m2 + vec2(-3.4, 2.6);
  float n2 = mix(noise(p * .7 + 50.), rnd(floor(p * 1.4) + 53.), .55), sp = share(q2, base + 1.6) * cover; sp -= dirt * .34 * smoothstep(.52, .84, blot);
  sp = smoothstep(n2 * .86 - .08, n2 * .86 + .10, sp - .03) * step(.02, sp) * .97;
  vec3 sheet = lit(paper) * (.985 + .03 * (noise(p * .5) - .5));
  vec3 copy = sheet * mix(vec3(1.), lit(second), sp); copy = mix(copy, lit(black) * (.9 + .5 * fine), ink);
  // ---- the original on the glass, while the light passes
  if (on > 0.) {
    float t = p.y - bar; vec2 g0 = p - now; float e0 = inside(g0);
    vec3 raw = e0 > 0. ? texture(photo, g0 * uvA + uvB).rgb : vec3(.012);
    float near = exp(-t * t / 520.), wash = exp(-abs(t) / 105.); vec3 lamp = vec3(.78, 1., .85);
    vec3 glass = raw * (vec3(.085, .10, .115) + lamp * (near * 2.6 + wash * .62)) + lamp * (near * .035 + wash * .012);
    copy *= mix(vec3(1.), vec3(.93, 1.03, .95), exp(-abs(t) / 60.));
    vec3 both = mix(copy, glass, smoothstep(-.6, .6, t)); both = mix(both, vec3(.90, 1., .93), (1. - smoothstep(1.5, 5., abs(t))) );
    copy = both;
  }
  vec3 plain = texture(photo, p * vec2(uvA) + uvB).rgb;
  o = vec4(srgb(mix(plain, copy, amt)), 1.);
}`;

export function mount(root, options = {}) {
  let o = { pull: 100, toner: 50, dirt: 55, second: '#ff5a1f', cover: 90, amount: 100, ...options };
  const off = new AbortController(), on = (t, n, f, x) => t.addEventListener(n, f, { signal: off.signal, ...x });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-photocopy-drag__copy' });
  canvas.setAttribute('aria-hidden', 'true');
  const hand = Object.assign(document.createElement('div'), { className: 'mt-photocopy-drag__hand', tabIndex: 0 });
  hand.setAttribute('role', 'application');
  hand.setAttribute('aria-label', 'A photocopy. Enter copies again, arrow keys move the original while the light passes.');
  root.append(hand);

  const ROWS = 1024;
  let media = null, gl = null, prog = null, U = {}, tex = null, buf = null, inks = null, band = 0;
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, fit = null, lines = null, sent = false, copyNo = 1;
  let ready = false, broken = false, dead = false, seen = false, started = false, live = false, stale = true, raf = 0, last = 0, jolt = null;
  let scan = null;                                 // { t0, ms, hand, row }: the light is on its way
  let at = null, x0 = 0, y0 = 0, gx = 0, gy = 0, mx = 0, my = 0; // the pointer; where it was when the light started; where the original should go; where it is
  const later = () => { if (!raf && !dead && ready) raf = requestAnimationFrame(frame); };

  function pick() {
    let best = null, area = 0;
    for (const m of root.querySelectorAll('img, video, canvas')) { if (m === canvas) continue; const a = m.offsetWidth * m.offsetHeight; if (a > area) { best = m; area = a; } }
    return area >= 48 * 48 ? best : null;
  }
  const loaded = () => !!media && (media.localName === 'img' ? media.complete && media.naturalWidth > 0 : media.localName === 'video' ? media.readyState >= 2 : media.width > 0);

  // ---- where the original lies: a little smaller than the sheet, so that its edges can be seen
  function place() {
    const nw = media.offsetWidth, nh = media.offsetHeight; if (nw < 8 || nh < 8) return false;
    W = nw; H = nh; dpr = clamp(devicePixelRatio || 1, 1, 2);
    Object.assign(canvas.style, { left: `${media.offsetLeft}px`, top: `${media.offsetTop}px`, width: `${W}px`, height: `${H}px` });
    cw = Math.round(W * dpr); ch = Math.round(H * dpr); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const m = media, iw = m.naturalWidth || m.videoWidth || m.width || W, ih = m.naturalHeight || m.videoHeight || m.height || H, gap = Math.min(W, H) * 0.075, w = W - 2 * gap, h = H - 2 * gap, s = Math.max(w / iw, h / ih);
    const ox = gap + (w - iw * s) / 2, oy = gap + (h - ih * s) / 2;
    fit = { uvA: [1 / (iw * s), 1 / (ih * s)], uvB: [-ox / (iw * s), -oy / (ih * s)], page: [gap, gap, W - gap, H - gap] };
    return true;
  }

  // ---- what the hand did while the light passed: a slow pull, a slip, a wave, and one moment in which it went along with the light
  function gesture(v, no) {
    const r = (k) => hash(no * 131 + k), a = 0.8 + 0.4 * r(1), f = r(2) * 6.28, side = no % 2 ? 1 : -1;
    const go = smooth((v - 0.10) / 0.16), slip = 0.42 + 0.06 * r(3), stay = 0.60 + 0.05 * r(4), hold = 0.15 + 0.04 * r(5);
    const x = side * a * (0.13 * Math.sin(v * 9.5 + f * 0.08 - 0.6) * go + 0.17 * smooth((v - slip) / 0.045) - 0.24 * smooth((v - stay - hold * 0.4) / 0.20) + 0.030 * Math.sin(v * 41) * smooth((v - 0.80) / 0.05));
    const y = clamp((v - stay) / hold, 0, 1) * hold * 0.86 - 0.86 * hold * smooth((v - stay - hold - 0.02) / 0.30);
    return [x * W, y * H];
  }
  function recorded(no) { lines = lines || new Float32Array(ROWS * 2); const k = clamp(o.pull, 0, 200) / 100; for (let i = 0; i < ROWS; i++) { const [x, y] = gesture((i + 0.5) / ROWS, no); lines[i * 2] = x * k; lines[i * 2 + 1] = y * k; } sent = false; }

  // ---- WebGL
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) return false;
    const mk = (type, s_) => { const s = gl.createShader(type); gl.shaderSource(s, s_); gl.compileShader(s); gl.attachShader(prog, s); return s; };
    prog = gl.createProgram(); prog.parts = [mk(gl.VERTEX_SHADER, VERT), mk(gl.FRAGMENT_SHADER, FRAG)]; gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(prog, i).name; U[q] = gl.getUniformLocation(prog, q); }
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    tex = [0, 1].map((unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, unit ? gl.NEAREST : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, unit ? gl.NEAREST : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; });
    gl.useProgram(prog); gl.uniform1i(U.photo, 0); gl.uniform1i(U.lines, 1); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    return true;
  }
  function photo() {
    if (!stale) return true;
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex[0]);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, media); gl.generateMipmap(gl.TEXTURE_2D); stale = false; return true; } catch { return false; }
  }
  /** Paper, toner and the second colour. A page with its own colours gives its lightest one as paper and its accent as the second colour. */
  function colours() {
    const cs = getComputedStyle(root), token = (n) => cs.getPropertyValue(n).trim(), a = token('--mt-surface'), b = token('--mt-ink');
    let paper = [0.953, 0.949, 0.933], black = [0.075, 0.075, 0.085], second = rgbOf(o.second, '#ff5a1f');
    if (a && b) { const l = [rgbOf(a, '#fff'), rgbOf(b, '#000')].sort((x, y) => light(y) - light(x)); if (light(l[0]) > 0.62) paper = l[0]; if (light(l[1]) < 0.03) black = l[1]; if (token('--mt-accent')) second = rgbOf(token('--mt-accent'), o.second); }
    inks = { paper, black, second };
    // is there a colour like the second one in the picture at all? If not, it goes into the middle greys
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = c.height = 40; band = 0;
    try {
      x.drawImage(media, 0, 0, 40, 40); const d = x.getImageData(0, 0, 40, 40).data, g2 = 0.3 * second[0] + 0.56 * second[1] + 0.14 * second[2], e = second.map((v) => v - g2), n = Math.max(0.05, Math.hypot(...e)); let hit = 0;
      for (let i = 0; i < d.length; i += 4) { const p = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255], g = 0.3 * p[0] + 0.56 * p[1] + 0.14 * p[2]; if (((p[0] - g) * e[0] + (p[1] - g) * e[1] + (p[2] - g) * e[2]) / n > 0.11) hit++; }
      if (hit < 40 * 40 * 0.05) band = 1;
    } catch { /* a picture from elsewhere: it is not copied at all */ }
  }
  function draw() {
    photo(); if (!inks) colours();
    if (!sent) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex[1]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, ROWS, 1, 0, gl.RG, gl.FLOAT, lines); sent = true; }
    gl.viewport(0, 0, cw, ch); for (const n of ['paper', 'black', 'second']) gl.uniform3f(U[n], ...inks[n]);
    gl.uniform2f(U.dim, cw, ch); gl.uniform2f(U.uvA, ...fit.uvA); gl.uniform2f(U.uvB, ...fit.uvB); gl.uniform4f(U.page, ...fit.page); gl.uniform2f(U.now, mx, my);
    gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.rows, ROWS); gl.uniform1f(U.seed, copyNo % 97); gl.uniform1f(U.band, band); gl.uniform1f(U.on, scan ? 1 : 0); gl.uniform1f(U.bar, scan ? scan.y : -999);
    gl.uniform1f(U.toner, clamp(o.toner, 0, 100) / 100); gl.uniform1f(U.dirt, clamp(o.dirt, 0, 100) / 100); gl.uniform1f(U.cover, clamp(o.cover, 0, 100) / 100); gl.uniform1f(U.amt, clamp(o.amount / 100, 0, 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- time
  function frame(now) {
    raf = 0; if (dead || broken) return;
    const dt = clamp(now - (last || now - 16), 1, 50); last = now; let move = false;
    if (live && seen && loaded()) { stale = true; move = true; }
    if (scan) {
      const t = clamp((now - scan.t0) / scan.ms, 0, 1), from = scan.row, to = Math.min(ROWS, Math.round((t * 1.02) * ROWS)), sx = mx, sy = my, k = 1 - Math.exp(-dt / 55);
      if (scan.hand) { mx += (gx - mx) * k; my += (gy - my) * k; }
      for (let i = from; i < to; i++) { const f = (i - from + 1) / (to - from); if (scan.hand) { lines[i * 2] = sx + (mx - sx) * f; lines[i * 2 + 1] = sy + (my - sy) * f; } }
      if (!scan.hand) { const g = gesture(clamp(to / ROWS, 0, 1), copyNo), p = clamp(o.pull, 0, 200) / 100; mx = g[0] * p; my = g[1] * p; }
      if (to > from) { scan.row = to; sent = false; } scan.y = (to / ROWS) * H; move = true;
      if (t >= 1) { scan = null; delete root.dataset.scan; jolt = now; }
    }
    if (jolt !== null) { const t = (now - jolt) / 460; if (t >= 1) { jolt = null; canvas.style.transform = ''; } else { canvas.style.transform = `translate3d(0, ${(Math.exp(-t * 5) * Math.sin(t * 13) * Math.min(12, H * 0.018)).toFixed(2)}px, 0)`; move = true; } }
    draw(); if (move) later(); else last = 0;
  }
  /** The first copy: the hand of somebody else. */
  function run() { if (!ready) return; copyNo = 1; recorded(copyNo); if (calm()) { scan = null; later(); return; } scan = { t0: performance.now() + 60, ms: 1050, hand: false, row: 0, y: 0 }; mx = my = 0; root.dataset.scan = ''; later(); }
  /** A new copy: from now on the original goes with the hand. */
  function again(x, y) {
    if (!ready || o.amount <= 0) return; copyNo++;
    if (calm()) { recorded(copyNo); later(); return; }
    x0 = x; y0 = y; gx = gy = mx = my = 0; scan = { t0: performance.now(), ms: 2400, hand: true, row: 0, y: 0 }; root.dataset.scan = ''; later();
  }
  function arrive() { if (!ready || started || !seen) return; started = true; run(); }

  // ---- start and changes
  const fail = () => { broken = true; canvas.remove(); };
  function build() {
    if (dead || broken || !loaded() || !place()) return;
    if (!gl && !setup()) { fail(); return; }
    stale = true; inks = null; if (!photo()) { fail(); return; }
    recorded(copyNo); canvas.style.display = o.amount > 0 ? '' : 'none'; ready = true; if (started) later(); else { draw(); arrive(); }
  }
  function adopt() {
    const m = pick(); if (m === media) return;
    if (media) size.unobserve(media);
    canvas.remove(); media = m; ready = false; started = false; if (!m) return;
    m.after(canvas); size.observe(m); live = m.localName === 'video' ? !m.paused : m.localName === 'canvas';
    if (m.localName === 'video') for (const n of ['play', 'pause', 'ended', 'seeked', 'loadeddata']) on(m, n, () => { live = !media.paused; if (!ready) build(); else { stale = true; later(); } });
    on(m, 'load', build);
    if (m.localName === 'img' && m.decode) m.decode().then(build, build); else build();
  }

  // ---- hand and keys
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return [((e.clientX - r.left) / (r.width || 1)) * W, ((e.clientY - r.top) / (r.height || 1)) * H]; };
  const busy = (t) => { const a = t.closest?.('a, button, input, select, textarea, summary, [role="button"], [contenteditable]'); return !!a && a !== root; };
  on(root, 'pointermove', (e) => { if (!ready) return; at = spot(e); if (scan?.hand) { gx = clamp(at[0] - x0, -W, W); gy = clamp(at[1] - y0, -H, H); } });
  on(root, 'pointerdown', (e) => { if (!ready || e.button > 0 || busy(e.target)) return; at = spot(e); again(...at); try { root.setPointerCapture(e.pointerId); } catch { /* the pointer is gone */ } });
  on(root, 'dragstart', (e) => { if (e.target === media) e.preventDefault(); });
  on(hand, 'keydown', (e) => {
    const by = { ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowUp: [0, -1] }[e.key];
    if (by) { if (!scan?.hand) again(0, 0); gx = clamp(gx + by[0] * W * 0.07, -W, W); gy = clamp(gy + by[1] * H * 0.07, -H, H); } else if (e.key === 'Enter' || e.key === ' ') { if (!e.repeat) again(0, 0); } else return;
    e.preventDefault();
  });

  // ---- keeping up with the page
  const size = new ResizeObserver(() => { if (!media) return; if (!ready) { build(); return; } if (media.offsetWidth === W && media.offsetHeight === H && dpr === clamp(devicePixelRatio || 1, 1, 2)) return; const w = W, h = H; if (place()) { for (let i = 0; i < ROWS; i++) { lines[i * 2] *= W / w; lines[i * 2 + 1] *= H / h; } sent = false; later(); } });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { arrive(); if (live) later(); } }, { threshold: 0.2 });
  let wait = 0;
  const ours = (n) => n === canvas || n === hand;
  const watch = new MutationObserver((l) => { if (l.every((r) => ours(r.target) || [...r.addedNodes, ...r.removedNodes].every(ours))) return; cancelAnimationFrame(wait); wait = requestAnimationFrame(adopt); });
  size.observe(root); sight.observe(root); watch.observe(root, { subtree: true, childList: true });
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); fail(); });
  adopt();

  return {
    update(next) {
      const was = o; o = { ...o, ...next }; inks = null; if (!ready) { adopt(); return; }
      if (o.pull !== was.pull) { scan = null; delete root.dataset.scan; recorded(copyNo); }
      canvas.style.display = o.amount > 0 ? '' : 'none'; later();
    },
    replay: run,
    destroy() {
      dead = true; off.abort(); size.disconnect(); sight.disconnect(); watch.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(wait);
      if (gl) { for (const t of tex) gl.deleteTexture(t); gl.deleteBuffer(buf); for (const s of prog.parts) gl.deleteShader(s); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      canvas.remove(); hand.remove(); delete root.dataset.scan;
    },
  };
}
