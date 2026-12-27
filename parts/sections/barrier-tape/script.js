// A strip of printed plastic, drawn as a thin band of points. Everything it does is one of three things: a wave runs along it, it stretches, it tears and curls away.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const NODES = 260, WAVE = 72, OUT = 34; // points of the band, points of the wave, how far the tape goes on beyond the page

const VERT = `#version 300 es
in vec2 p; in vec4 t; in vec4 n; uniform vec2 box; uniform vec4 low; out vec4 q; out vec4 m;
void main() { q = t; m = n; vec2 s = (p + low.xy) / box * 2. - 1.; gl_Position = vec4(s.x, -s.y, low.z + t.z, 1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec4 q; in vec4 m; uniform sampler2D print; uniform vec4 low, size, area; uniform vec2 cut; uniform vec3 film, ink, fold[8]; out vec4 o;
float tri(float x) { return abs(fract(x) - .5) * 4. - 1.; }
void main() {
  float u = q.x / m.w, v = q.y / m.w, h = size.y, e = fwidth(v), a = 1. - smoothstep(1. - e * 1.3, 1., abs(v));
  float jag = h * (.13 * tri(v * 1.35 + .2) + .06 * tri(v * 3.9 + .55)), end = (cut.x + jag - u) * cut.y;            // the torn edge: both halves have the same teeth
  if (cut.y != 0.) a *= smoothstep(-.8, .8, end);
  if (low.w > 0.) { o = vec4(0., 0., 0., low.w * (1. - smoothstep(.25, 1., abs(v))) * (cut.y != 0. ? smoothstep(-2., 8., end) : 1.)); return; }
  // the print: whole slanted stripes at both ends, the words between them
  float near = min(u, size.x - u), k = near + v * h * .5 * .85, P = size.w, n = floor(k / P), f = fract(k / P), w = fwidth(k) / P * .75;
  float line = n * P + P <= size.z + 1. ? smoothstep(.5 - w, .5 + w, f) * (1. - smoothstep(1. - w, 1., f)) : 0.;
  vec2 at = vec2((u - area.x) / area.y, v * .5 + .5); float word = texture(print, at).a * step(0., at.x) * step(at.x, 1.);
  bool front = m.z > 0.; float dark = max(line, word) * (front ? .95 : .17);
  vec3 c = mix(front ? film : mix(film, vec3(1.), .42), ink, dark);
  c = mix(c, vec3(1., .985, .93), clamp(q.w, 0., 1.) * mix(.62, .34, dark));                                      // stretched plastic turns pale
  // the surface: bowed across, with a few real folds
  float nx = m.x, ny = m.y + v * .27; for (int i = 0; i < 8; i++) { float d = (u - fold[i].x - v * h * .5 * fold[i].y) / (h * .13), g = fold[i].z * d * exp(-d * d) * (1. - q.w); nx += g; ny += g * .7; }
  float lamp = exp(-pow((ny + .178 + nx * .42) / .030, 2.)) * .88 + exp(-pow((ny - .16 + nx * .2) / .12, 2.)) * .10 + exp(-pow((nx + .46) / .09, 2.)) * .55 * step(.02, abs(m.x));
  float shade = clamp(1. - ny * .30 - nx * .26, .42, 1.16); c *= shade; c += (1. - c) * clamp(lamp, 0., 1.) * (front ? 1. : .8);
  c += (1. - smoothstep(0., e * 2.2, 1. - abs(v))) * .16 * (v < 0. ? 1. : -1.);                                    // the edge of the film catches light above, none below
  o = vec4(clamp(c, 0., 1.) * a, a);
}`;
const FOLDS = [[-1.3, 0.9, 0.34], [1.25, -0.8, 0.42], [0.36, 1.1, 0.12], [0.64, -0.8, 0.10], [-2.7, -0.9, 0.30], [-1.9, 0.5, 0.2], [-0.55, 1.1, 0.24], [2.25, 0.6, 0.3]]; // where (whole numbers: tape heights from an end), slant, depth
const rgb = (c) => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = '#ffd21a'; x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };

export function mount(root, options = {}) {
  let o = { film: '#ffd21a', stripes: 12, sag: 40, remember: false, ...options };
  const off = new AbortController(), on = (t, n, f) => t.addEventListener(n, f, { signal: off.signal });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const say = root.querySelector('.mt-barrier-tape__say'), text = say.querySelector('span'), link = say.querySelector('a'), x = root.querySelector('.mt-barrier-tape__close');
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-barrier-tape__tape' }); canvas.setAttribute('aria-hidden', 'true'); root.prepend(canvas);
  const paper = document.createElement('canvas'), pen = paper.getContext('2d');
  let gl = null, prog = null, U = {}, vbo = null, tex = null, W = 0, H = 0, h = 40, dpr = 1, S = 0, area = [0, 1], raf = 0, last = 0, seen = false, begun = false, dead = false, act = null, shut = false, cutAt = 0, tint = null;
  const Y = new Float32Array(WAVE + 1), V = new Float32Array(WAVE + 1), T = new Float32Array(WAVE + 1), R = new Float32Array(WAVE + 1), verts = new Float32Array(NODES * 2 * 10);
  const later = () => { if (!raf && !dead && gl) raf = requestAnimationFrame(frame); };
  const key = () => `mt-barrier-tape:${text.textContent.trim()}`;
  const kept = (v) => { try { if (v === undefined) return localStorage.getItem(key()); if (v) localStorage.setItem(key(), v); else localStorage.removeItem(key()); } catch { /* no storage here */ } return null; };

  // ---- the print
  function measure() {
    W = root.clientWidth; if (!shut && !act?.closing) H = root.clientHeight; if (W < 8 || H < 8) return false;
    dpr = clamp(devicePixelRatio || 1, 1, 2); h = clamp(Math.min(H * 0.7, W * 0.08 + 12), 18, 104);
    const P = h * 0.95; S = Math.max(1, Math.round((W * clamp(o.stripes, 0, 30)) / 100 / P)) * P; if (o.stripes <= 0) S = 0; if (W < 620) S = o.stripes > 0 ? P * 0.5 : 0;
    const a = text.textContent.trim().toUpperCase(), b = link.textContent.trim().toUpperCase(), shutW = Math.max(34, h * 0.8), turn = W < 620 || S <= 0 ? 0 : h * 1.05, room = W - 2 * S - turn - h * 0.7 - shutW - 10;
    const face = (s) => { pen.font = `800 ${s}px "Big Shoulders", sans-serif`; }; face(100);
    const wa = pen.measureText(a).width; let gap = b ? 38 : 0, wb = b ? pen.measureText(b).width : 0, all = wa + gap + wb; const tight = !!b && (room / all) * 100 < Math.max(13, h * 0.36); // no room for both: the message itself is the link
    if (tight) { gap = wb = 0; all = wa; } root.toggleAttribute('data-tight', tight); const f = Math.min(h * 0.62, (room / Math.max(1, all)) * 100), x0 = S + turn + h * 0.35 + (room - (all * f) / 100) / 2;
    const w = Math.ceil(W - 2 * S); area = [S, Math.max(1, w)]; paper.width = Math.max(1, Math.round(w * dpr)); paper.height = Math.round(h * dpr); pen.setTransform(dpr, 0, 0, dpr, 0, 0); face(f);
    const up = pen.measureText('H').actualBoundingBoxAscent || f * 0.7, y = h / 2 + up / 2; pen.fillStyle = '#000'; pen.textAlign = 'left'; pen.textBaseline = 'alphabetic';
    pen.fillText(a, x0 - S, y); const lx = x0 - S + ((wa + gap) * f) / 100;
    if (tight) pen.fillRect(x0 - S, y + f * 0.095, (wa * f) / 100, Math.max(1.5, f * 0.075)); else if (b) { pen.fillText(b, lx, y); pen.fillRect(lx, y + f * 0.095, (wb * f) / 100, Math.max(1.5, f * 0.075)); }
    const cx = w - shutW * 0.5 - 2, r = h * 0.155; pen.lineWidth = h * 0.085; pen.beginPath(); pen.moveTo(cx - r, h / 2 - r); pen.lineTo(cx + r, h / 2 + r); pen.moveTo(cx + r, h / 2 - r); pen.lineTo(cx - r, h / 2 + r); pen.stroke();
    const st = root.style; st.setProperty('--size', `${f.toFixed(2)}px`); st.setProperty('--at', `${x0.toFixed(1)}px`); st.setProperty('--room', `${((all * f) / 100).toFixed(1)}px`); st.setProperty('--end', `${(W - S - cx - 22).toFixed(1)}px`); st.setProperty('--mid', `${base(W / 2).toFixed(1)}px`);
    const down = H + clamp(h * 3.4, 90, 260); canvas.width = Math.round(W * dpr); canvas.height = Math.round(down * dpr); canvas.style.width = `${W}px`; canvas.style.height = `${down}px`;
    if (gl) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paper); gl.generateMipmap(gl.TEXTURE_2D); }
    tint = [rgb(getComputedStyle(root).getPropertyValue('--mt-accent').trim() || o.film), rgb(getComputedStyle(root).color)]; return true;
  }

  // ---- the shape. A node: place, slant in the picture, angle about the upright axis (a curl), angle about the long axis (a twist)
  const base = (u) => { const s = h * 0.36 * (clamp(o.sag, 0, 100) / 100), t = (u - W / 2) / (W / 2 + OUT); return H * 0.47 + s * (0.55 - t * t); };
  const wave = (A, u) => { const f = clamp(u / W, 0, 1) * WAVE, i = Math.min(WAVE - 1, Math.floor(f)); return A[i] + (A[i + 1] - A[i]) * (f - i); };
  const twist = (u) => (W < 620 || S <= 0 ? 0 : 2 * Math.PI * smooth((u - S + h * 0.75) / (h * 2)));
  let count = 0;
  function node(u, px, py, slant, curl, pale, thin, near) {
    const tw = twist(u) + wave(T, u), hh = (h / 2) * Math.cos(tw) * thin, i = count++ * 20, k = Math.max(0.04, Math.abs(hh) / h), sx = -Math.sin(slant) * hh, sy = Math.cos(slant) * hh, nx = -Math.sin(curl) - (wave(Y, u + 8) - wave(Y, u - 8)) / 34, ny = Math.sin(tw) * 0.9, face = Math.cos(tw) * Math.cos(curl);
    for (const [j, v] of [[0, -1], [10, 1]]) verts.set([px + sx * v, py + sy * v, u * k, v * k, near, pale, nx, ny, face, k], i + j);
  }
  /** The whole tape, pulled apart by st (0 to 1) around the place where it will tear. */
  function whole(st) {
    count = 0; const n = 200, A = W * 0.028 * st, wide = Math.max(60, W * 0.075);
    for (let i = 0; i <= n; i++) { const u = -OUT + (i / n) * (W + 2 * OUT), d = (u - cutAt) / wide, g = Math.exp(-d * d); node(u, u + A * Math.tanh(d) * 1.4, base(u) * (1 - st) + (H * 0.47 + (base(u) - H * 0.47) * 0.3) * st + wave(Y, u), 0, 0, st * g * 1.1, 1 - 0.26 * st * g, 0); }
  }
  /** One torn half, away from its fixed end by t (0 to 1): it runs out of the picture, its free end rolls up and drops. */
  function half(side, t, pale) {
    count = 0; const L = side < 0 ? cutAt + OUT + h * 0.2 : W + OUT - cutAt + h * 0.2, n = NODES - 2, turn = 2 * Math.PI * 1.75 * smooth(t * 2.1), roll = h * (0.7 + 1.5 * smooth(t * 1.6)), gone = (L + h * 4) * t ** 1.75;
    let px = -OUT - gone, py = 0, z = 0, s = 0;
    for (let i = 0; i <= n; i++) {
      const to = L * (1 - (1 - i / n) ** 2.1), ds = to - s, left = L - (s + to) / 2, a = turn * Math.exp(-left / roll), b = 0.62 * smooth(t * 2.4) * Math.exp(-left / (roll * 1.7)) + 0.34 * Math.sin(Math.PI * clamp(t * 1.5, 0, 1)) * Math.sin(left / (h * 2.4) + t * 17) * Math.exp(-left / (h * 9));
      px += Math.cos(a) * Math.cos(b) * ds; py += Math.sin(b) * ds; z += Math.sin(a) * ds; s = to;
      const u = side < 0 ? -OUT + s : W + OUT - s, p = pale * Math.exp(-(((u - cutAt) / Math.max(60, W * 0.075)) ** 2)) * 0.8;
      node(u, side < 0 ? px : W - px, base(u) * (1 - t) + H * 0.47 * t + py + wave(Y, u), side < 0 ? b : -b, side < 0 ? a : -a, p, 1 - 0.2 * p, -z / (h * 30));
    }
  }

  // ---- drawing
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true }); if (!gl) return false;
    prog = gl.createProgram(); for (const [t, s_] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const s = gl.createShader(t); gl.shaderSource(s, s_); gl.compileShader(s); gl.attachShader(prog, s); gl.deleteShader(s); } gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    for (const n of ['box', 'low', 'print', 'size', 'area', 'cut', 'film', 'ink', 'fold']) U[n] = gl.getUniformLocation(prog, n);
    vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, verts.byteLength, gl.DYNAMIC_DRAW); let at = 0;
    for (const [n, c] of [['p', 2], ['t', 4], ['n', 4]]) { const l = gl.getAttribLocation(prog, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 40, at * 4); at += c; }
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL); gl.clearColor(0, 0, 0, 0); return true;
  }
  function band(cut, side) {
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, verts.subarray(0, count * 20)); gl.uniform2f(U.cut, cut, side);
    gl.disable(gl.DEPTH_TEST); gl.uniform4f(U.low, h * 0.03, h * 0.17, 0, 0.40); gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);
    gl.enable(gl.DEPTH_TEST); gl.uniform4f(U.low, 0, 0, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);
  }
  function draw() {
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); if (shut) return; gl.useProgram(prog);
    gl.uniform2f(U.box, canvas.width / dpr, canvas.height / dpr); gl.uniform4f(U.size, W, h, S, h * 0.95); gl.uniform4f(U.area, ...area, 0, 0); gl.uniform3f(U.film, ...tint[0]); gl.uniform3f(U.ink, ...tint[1]);
    gl.uniform3fv(U.fold, FOLDS.flatMap(([w, s, d]) => [w > 1 ? S + (w - 2) * h * 1.4 : w < 0 ? W + w * h : w * W, s, d]));
    if (!act) { whole(0); band(0, 0); } else if (act.in !== undefined) { cutAt = W + OUT; half(-1, act.in, 0); band(cutAt, 1); } else if (act.tear === undefined) { whole(act.pull); band(0, 0); } else { half(-1, act.tear, 1); band(cutAt, 1); half(1, act.tear, 1); band(cutAt, -1); }
  }

  // ---- time
  function air() { // the wave runs along the tape and dies down
    let most = 0; for (let k = 0; k < 2; k++) { for (const [A, B] of [[Y, V], [T, R]]) { for (let i = 1; i < WAVE; i++) B[i] = (B[i] + 0.30 * (A[i - 1] - 2 * A[i] + A[i + 1]) - 0.006 * A[i]) * 0.984; for (let i = 1; i < WAVE; i++) A[i] += B[i]; } }
    for (let i = 0; i <= WAVE; i++) most = Math.max(most, Math.abs(Y[i]) / h, Math.abs(V[i]) / h, Math.abs(T[i]), Math.abs(R[i]));
    if (most < 0.0016) { for (const A of [Y, V, T, R]) A.fill(0); return false; } return true;
  }
  function frame(now) {
    raf = 0; if (dead) return; if (now - last < 6) { later(); return; } last = now; let move = air();
    if (act) {
      const t = now - act.t0; move = true;
      if (!act.closing) { act.in = 1 - clamp(t / 640, 0, 1) ** 1.25; if (t >= 640) { act = null; for (let i = 30; i < WAVE; i++) V[i] += h * 0.09 * Math.exp(-((WAVE - 6 - i) ** 2) / 40); } } else {
        act.pull = clamp(t / 230, 0, 1) ** 2; if (t > 230) act.tear = clamp((t - 230) / 640, 0, 1);
        if (t > 430) root.style.height = `${(H * (1 - smooth((t - 430) / 330))).toFixed(1)}px`, root.style.minHeight = '0';
        if (t > 900) { act = null; gone(); }
      }
    }
    draw(); if (move) later();
  }
  function gone() { shut = true; root.dataset.closed = ''; root.style.height = '0'; root.style.minHeight = '0'; canvas.style.visibility = 'hidden'; root.dispatchEvent(new CustomEvent('closed', { bubbles: true })); }
  function close() {
    if (shut || act?.closing) return; if (o.remember) kept('closed'); cutAt = clamp(W * 0.56, S + h, W - S - h);
    if (calm() || !gl) { gone(); return; }
    for (let i = 1; i < WAVE; i++) V[i] += (i % 2 ? 1 : -1) * h * 0.006; act = { t0: performance.now(), closing: true, pull: 0 }; later();
  }
  function open(first) {
    shut = false; act = null; delete root.dataset.closed; root.style.height = ''; root.style.minHeight = ''; canvas.style.visibility = ''; for (const A of [Y, V, T, R]) A.fill(0);
    if (!measure() || !gl) return; if (first !== 'still' && !calm()) act = { t0: performance.now() + 40, in: 1 }; draw(); later();
  }

  on(x, 'click', close);
  let px = null; on(root, 'pointermove', (e) => {
    if (calm() || act || shut) return; const r = root.getBoundingClientRect(), at = ((e.clientX - r.left) / (r.width || 1)) * WAVE, dx = px ? e.clientX - px[0] : 0, dy = px ? e.clientY - px[1] : 0; px = [e.clientX, e.clientY];
    for (let i = 1; i < WAVE; i++) { const g = Math.exp(-((i - at) ** 2) / 10); V[i] += g * clamp(dy * 0.05 + Math.abs(dx) * 0.012, -h * 0.03, h * 0.03); R[i] += g * clamp(dx * 0.0012, -0.03, 0.03); } later();
  });
  on(root, 'pointerleave', () => { px = null; });
  const size = new ResizeObserver(() => { if (shut || act?.closing || (root.clientWidth === W && root.clientHeight === H)) return; if (measure() && gl && begun) { draw(); later(); } });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !begun && gl) { begun = true; open(); } });
  const words = new MutationObserver(() => { if (measure() && gl) later(); });
  on(document.fonts, 'loadingdone', () => { if (measure() && gl) later(); });
  if (!setup()) { gl = null; canvas.remove(); root.classList.add('is-flat'); measure(); } else on(canvas, 'webglcontextlost', () => { gl = null; canvas.remove(); root.classList.add('is-flat'); });
  if (o.remember && kept()) gone(); else { measure(); size.observe(root); sight.observe(root); words.observe(say, { subtree: true, childList: true, characterData: true }); }

  return {
    update(next) { const was = o; o = { ...o, ...next }; if (was.remember && !o.remember) kept(''); if (!shut && measure() && gl) later(); },
    replay() { kept(''); open(); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); words.disconnect(); cancelAnimationFrame(raf); if (gl) { gl.deleteBuffer(vbo); gl.deleteTexture(tex); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.remove(); root.classList.remove('is-flat'); root.removeAttribute('data-tight'); delete root.dataset.closed; root.style.height = ''; root.style.minHeight = ''; },
  };
}
