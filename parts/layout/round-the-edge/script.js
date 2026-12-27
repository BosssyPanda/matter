// One sentence, printed on an endless band, and a frame that the band runs through. Every point of the frame knows how far round it lies and how far from the middle of the band:
// that is all the letters need to bend with it round the corners.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ROW = 4000, SPARE = 24; // the band is cut into rows of this length, so that it fits into one picture

const VERT = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; uniform vec4 size, band, sheet; uniform float dpr; uniform vec3 ink, enamel; uniform sampler2D text; out vec4 o;
vec2 way(vec2 q, vec2 h, float r, float arc) { // x: how far round, from the start of the upper edge, clockwise. y: how far out from the middle of the band
  vec2 k = h - r, a = abs(q) - k; float A = 2. * k.x, B = 2. * k.y;
  if (a.x > 0. && a.y > 0.) { float t = length(a) - r, g; if (q.x > 0. && q.y > 0.) g = A + atan(a.x, a.y) * r; else if (q.x > 0.) g = A + arc + B + atan(a.y, a.x) * r; else if (q.y < 0.) g = 2. * A + 2. * arc + B + atan(a.x, a.y) * r; else g = 2. * A + 3. * arc + 2. * B + atan(a.y, a.x) * r; return vec2(g, t); }
  if (a.y - a.x > 0.) return q.y > 0. ? vec2(q.x + k.x, q.y - h.y) : vec2(A + 2. * arc + B + k.x - q.x, -q.y - h.y);
  return q.x > 0. ? vec2(A + arc + k.y - q.y, q.x - h.x) : vec2(2. * A + 3. * arc + B + k.y + q.y, -q.x - h.x);
}
float ink_(vec2 w) { // the print at this place of the band
  float s = mod(w.x - band.z, sheet.x), n = floor(s / sheet.y), v = .5 - w.y / band.x; if (v < 0. || v > 1.) return 0.;
  return texture(text, vec2((s - n * sheet.y + ${SPARE}.) / (sheet.y + ${SPARE * 2}.), (n + v) / sheet.z)).a;
}
vec3 edge(vec2 q, vec2 h, float r) { vec2 a = abs(q) - h + r, g = max(a, 0.); float l = length(g), d = l + min(max(a.x, a.y), 0.) - r; return vec3(d, sign(q) * (l > 0. ? g / l : (a.x > a.y ? vec2(1., 0.) : vec2(0., 1.)))); }
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
float bar(float v, float a, float b, float s) { return smoothstep(a - s, a + s, v) * (1. - smoothstep(b - s, b + s, v)); }
void main() {
  vec2 q = vec2(gl_FragCoord.x / dpr - size.x * .5, gl_FragCoord.y / dpr - size.y * .5); float w = band.x, m = w * .24; vec2 H = size.xy * .5;
  vec3 out_ = edge(q, H, w * .42), in_ = edge(q, H - w, w * .30);
  if (in_.x < -1.) { // the picture inside: the frame stands above it and throws a soft shadow on it, from the upper left
    float a = edge(q - vec2(w * .10, -w * .13), H - w, w * .30).x; o = vec4(0., 0., 0., .46 * pow(smoothstep(-w * .40, w * .10, a), 1.4)); return;
  }
  vec2 b = way(q, H - w * .5, size.z, size.w), z = abs(q) - H + w * .5 + size.z; float print = ink_(b);
  if (z.x > 0. && z.y > 0.) { print = 0.; for (int i = 0; i < 4; i++) print += .25 * ink_(way(q + (vec2(i & 1, i >> 1) - .5) * .55, H - w * .5, size.z, size.w)); } // in the bends every point looks four times
  // the face: flat in the middle, falling away in a round shoulder on both sides, and never quite even, as fired glass is
  float so = pow(clamp(1. + out_.x / m, 0., 1.), 1.6), si = pow(clamp(1. - in_.x / (m * .8), 0., 1.), 1.6); vec2 wave = vec2(lump(q / 46.) - lump(q / 46. + 7.3), lump(q / 52. + 3.1) - lump(q / 52. + 11.7)) * .020;
  vec2 n = out_.yz * so * .74 - in_.yz * si * .74 + wave; vec3 N = normalize(vec3(n, 1.)); vec2 R = 2. * N.z * N.xy + q / 5200.;
  vec2 e = vec2(1.1, -1.4) / w * 1.0; float up = ink_(way(q - vec2(1.0, -1.2), H - w * .5, size.z, size.w)), down = ink_(way(q + vec2(1.0, -1.2), H - w * .5, size.z, size.w));
  vec3 c = mix(enamel, ink, print); c *= mix(.95, 1., print) + .55 * dot(N.xy, vec2(-.55, .83)); c *= 1. - .34 * up * (1. - print); c = mix(c, vec3(1.), .22 * (1. - down) * print * (1. - print) * 4. * .5);
  // what the glaze mirrors: a tall window at the upper left, a long lamp along the ceiling and one down the left wall, and a pale stripe of sky across the flat
  float pane = bar(R.x, -.86, -.50, .012) * bar(R.y, .40, .92, .012) * (1. - .8 * bar(R.x, -.695, -.665, .008)) * (1. - .8 * bar(R.y, .63, .66, .008));
  float lamp = bar(R.y, .50, .60, .030) * (1. - smoothstep(.10, .34, abs(R.x))) + bar(-R.x, .50, .60, .030) * (1. - smoothstep(.10, .34, abs(R.y))) * .8;
  float sky = bar(q.x * .82 + q.y * .57 + size.x * .16, -w * 1.1, w * 1.5, w * .05) * .085 + bar(q.x * .82 + q.y * .57 + size.x * .16, w * 1.9, w * 2.4, w * .05) * .06;
  c += (1. - c) * clamp(pane * .92 + lamp * .85 + sky * (1. - so) * (1. - si), 0., 1.);
  c *= 1. - .5 * smoothstep(-2.2, 0., out_.x) * clamp(dot(out_.yz, vec2(.6, -.8)) * 1.8, 0., 1.); c += (1. - c) * .5 * (1. - smoothstep(.2, 1.8, in_.x)) * clamp(dot(in_.yz, vec2(.6, -.8)) * 1.8, 0., 1.);   // the thin steel lip where the glaze ends
  float a = smoothstep(-1., 0., in_.x); o = vec4(clamp(c, 0., 1.), 1.) * a + vec4(0., 0., 0., .4) * (1. - a);
}`;
const rgb = (c) => { const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v / 255); };

export function mount(root, options = {}) {
  let o = { width: 13, start: 'Upper left', ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const say = root.querySelector('.mt-round-the-edge__say'), run = root.querySelector('.mt-round-the-edge__run'), canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); root.querySelector('.mt-round-the-edge__inside').after(canvas);
  let gl = null, prog = null, tex = null, U = {}, W = 0, H = 0, w = 100, r = 60, arc = 90, P = 1000, rows = 1, starts = [0], at = 0, move = null, held = null, raf = 0, last = 0, dead = false, begun = false, rest = 0, fromTop = scrollY, tints = null;
  const later = () => { if (!raf && !dead && gl && begun) raf = requestAnimationFrame(frame); };

  // ---- the band: the sentence, fitted so that its end meets its beginning at a star
  function measure() {
    W = parseFloat(getComputedStyle(root).width) || 0; H = parseFloat(getComputedStyle(root).height) || 0; if (W < 40 || H < 40) return false; const small = Math.min(W, H);
    w = 2 * Math.round(clamp((small * clamp(o.width, 6, 22)) / 100, 22, small * 0.3) / 2); root.style.setProperty('--w', `${w}px`);
    arc = Math.max(8, Math.round(w * 1.02 * (Math.PI / 2))); r = arc / (Math.PI / 2); P = Math.round(2 * (W - w - 2 * r) + 2 * (H - w - 2 * r) + 4 * arc); return true;
  }
  function print() {
    if (!gl || !W) return; const dpr = clamp(devicePixelRatio || 1, 1, 2), said = (say.textContent.trim() || ' ').toUpperCase(), words = said.split(/\s+/), c = document.createElement('canvas'), x = c.getContext('2d'), face = (s) => { x.font = `400 ${s}px "Krona One", sans-serif`; };
    face(100); const wide = words.map((t) => x.measureText(t).width), cap = x.measureText('H').actualBoundingBoxAscent || 72, best = ((w * 0.56) / cap) * 100, space = 42, star = arc + w * 0.16, natural = wide.reduce((a, b) => a + b, 0) + space * (words.length - 1);
    // a short sentence is said several times, a long one gets smaller letters
    const times = Math.max(1, Math.round(P / ((natural * best) / 100 + star))), room = P / times - star, f = clamp((room / natural) * 100, 6, best * 1.06), left = room - (natural * f) / 100, letters = Math.max(1, said.replace(/\s+/g, '').length - words.length), gaps = Math.max(1, words.length - 1);
    const wider = words.length > 1 ? clamp(left / gaps, -0.12 * f, 0.55 * f) : 0, spaced = (left - wider * (words.length > 1 ? gaps : 0)) / letters;
    rows = Math.ceil(P / ROW); const tall = w, X = Math.round((ROW + SPARE * 2) * dpr); c.width = X; c.height = Math.round(rows * tall * dpr); face(f); x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; starts = [];
    const glyphs = []; for (let n = 0; n < times; n++) { let s = (n * P) / times + w * 0.08; words.forEach((t, i) => { starts.push(s - w * 0.08); [...t].reduce((a, ch, j) => { glyphs.push([ch, s + x.measureText(a).width + j * spaced]); return a + ch; }, ''); s += (wide[i] * f) / 100 + ([...t].length - 1) * spaced + (space * f) / 100 + wider; }); }
    const y = tall / 2 + (cap * f) / 200, R = w * 0.27; const mark = (s, row) => { x.beginPath(); for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8 - Math.PI / 2, d = i % 2 ? R * 0.42 : R; x.lineTo(s + Math.cos(a) * d, row * tall + tall / 2 + Math.sin(a) * d); } x.closePath(); x.fill(); };
    for (let row = 0; row < rows; row++) { x.save(); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.beginPath(); x.rect(0, row * tall, ROW + SPARE * 2, tall); x.clip(); x.translate(SPARE - row * ROW, 0); for (const lap of [-P, 0, P]) { for (const [ch, s] of glyphs) { const a = s + lap; if (a > row * ROW - f * 1.6 - SPARE && a < (row + 1) * ROW + SPARE) x.fillText(ch, a, row * tall + y); } for (let n = 0; n < times; n++) { const a = (n * P) / times - arc / 2 + lap; if (a > row * ROW - w - SPARE && a < (row + 1) * ROW + w + SPARE) mark(a, row); } } x.restore(); }
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    const paint = (n) => { const p = document.createElement('i'); p.style.cssText = `position:absolute;visibility:hidden;color:var(${n})`; root.append(p); const v = getComputedStyle(p).color; p.remove(); return rgb(v); }; root.style.removeProperty('--letters'); tints = [paint('--letters'), paint('--frame')];
    const light = (v) => { const [a, b, c] = v.map((k) => (k <= 0.04045 ? k / 12.92 : ((k + 0.055) / 1.055) ** 2.4)); return 0.2126 * a + 0.7152 * b + 0.0722 * c + 0.05; }, k = light(tints[0]) / light(tints[1]);
    if (k < 4.5 && k > 1 / 4.5) { const white = 1.05 / light(tints[1]) > light(tints[1]) / 0.05; tints[0] = white ? [1, 1, 1] : [0.05, 0.05, 0.06]; root.style.setProperty('--letters', white ? '#ffffff' : '#0d0d0f'); } // letters that cannot be read turn black or white
  }

  // ---- drawing
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: false, preserveDrawingBuffer: true }); if (!gl) return false; prog = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(prog, h); gl.deleteShader(h); } gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    for (const n of ['size', 'band', 'sheet', 'dpr', 'ink', 'enamel', 'text']) U[n] = gl.getUniformLocation(prog, n); tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); return true;
  }
  const home = () => { const A = W - w - 2 * r, B = H - w - 2 * r; return { 'Upper right': A + arc, 'Lower right': A + B + 2 * arc, 'Lower left': 2 * A + B + 3 * arc }[o.start] || 0; };
  function draw() {
    const dpr = clamp(devicePixelRatio || 1, 1, 2), a = Math.round(W * dpr), b = Math.round(H * dpr); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; } gl.viewport(0, 0, a, b); gl.useProgram(prog); const s = at + home(), still = !move && !held ? Math.round(s * dpr) / dpr : s;
    gl.uniform4f(U.size, W, H, r, arc); gl.uniform4f(U.band, w, 0, still, 0); gl.uniform4f(U.sheet, P, ROW, rows, 0); gl.uniform1f(U.dpr, dpr); gl.uniform3f(U.ink, ...tints[0]); gl.uniform3f(U.enamel, ...tints[1]); gl.uniform1i(U.text, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- moving: it starts heavy, runs, and always comes to rest at the start of a word
  const wordNear = (goal) => { let best = 0, d = 1e9; for (const s of starts) { const k = Math.round((goal + s) / P) * P - s; if (Math.abs(k - goal) < d) { d = Math.abs(k - goal); best = k; } } return best; };
  function glide(to, ms, soft) { if (calm()) { at = to; move = null; begun && gl && draw(); return; } move = { from: at, to, t0: performance.now(), ms, soft }; last = move.t0; later(); }
  function let_go(v) { const to = wordNear(at + v * 420); glide(to, clamp(Math.abs(to - at) / Math.max(0.25, Math.abs(v)) * 2.6, 260, 1700), true); }
  function lap() { if (move) { const v = move.v || 0; let_go(v * 0.5); return; } if (calm()) { const s = [...starts].sort((a, b) => a - b), now = ((-at % P) + P) % P, next = s.find((k) => k > now + 1) ?? s[0] + P; at += now - next; at %= P; draw(); return; } glide(wordNear(at - P), 2600, false); }
  function frame(now) {
    raf = 0; if (dead) return; const dt = Math.max(1, now - last); last = now;
    if (move) { const k = clamp((now - move.t0) / move.ms, 0, 1), e = move.soft ? 1 - (1 - k) ** 3 : k * k * k * (k * (6 * k - 15) + 10), was = at; at = move.from + (move.to - move.from) * e; move.v = (at - was) / dt; if (k >= 1) { at = move.to % P; move = null; } }
    draw(); if (move) later();
  }
  // where on the way round a point of the frame lies
  function along(e) {
    const b = root.getBoundingClientRect(), x = ((e.clientX - b.left) / (b.width || 1)) * W - W / 2, y = H / 2 - ((e.clientY - b.top) / (b.height || 1)) * H, kx = W / 2 - w / 2 - r, ky = H / 2 - w / 2 - r, ax = Math.abs(x) - kx, ay = Math.abs(y) - ky, A = 2 * kx, B = 2 * ky;
    if (ax > 0 && ay > 0) return x > 0 && y > 0 ? A + Math.atan2(ax, ay) * r : x > 0 ? A + arc + B + Math.atan2(ay, ax) * r : y < 0 ? 2 * A + 2 * arc + B + Math.atan2(ax, ay) * r : 2 * A + 3 * arc + 2 * B + Math.atan2(ay, ax) * r;
    if (ay - ax > 0) return y > 0 ? x + kx : A + 2 * arc + B + kx - x; return x > 0 ? A + arc + ky - y : 2 * A + 3 * arc + B + ky + y;
  }
  on(run, 'pointerdown', (e) => { if (e.button) return; held = { s: along(e), x: e.clientX, y: e.clientY, t: e.timeStamp, v: 0, moved: false, was: move }; run.setPointerCapture?.(e.pointerId); });
  on(run, 'pointermove', (e) => { if (!held) return; if (!held.moved) { if (Math.hypot(e.clientX - held.x, e.clientY - held.y) < 4) return; held.moved = true; move = null; run.classList.add('is-held'); } const s = along(e), d = ((s - held.s + P * 1.5) % P) - P / 2, dt = Math.max(1, e.timeStamp - held.t); held.s = s; held.t = e.timeStamp; held.v = held.v * 0.7 + (d / dt) * 0.3; at += d; if (!raf) raf = requestAnimationFrame(frame); });
  const drop = (e) => { if (!held) return; const h = held; held = null; run.classList.remove('is-held'); if (h.moved) { run.dataset.pulled = '1'; let_go(e.timeStamp - h.t > 90 ? 0 : h.v); } }; on(run, 'pointerup', drop); on(run, 'pointercancel', drop);
  on(run, 'click', () => { if (run.dataset.pulled) { delete run.dataset.pulled; return; } lap(); });
  on(run, 'keydown', (e) => { const way = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!way) return; e.preventDefault(); const s = [...starts].sort((a, b) => a - b), goal = move ? move.to : at, now = ((-goal % P) + P) % P, i = s.reduce((b, k, j) => (Math.abs(k - now) < Math.abs(s[b] - now) ? j : b), 0), next = s[(i + way + s.length) % s.length]; let d = next - now; if (way > 0 && d <= 0) d += P; if (way < 0 && d >= 0) d -= P; glide(goal - d, 420, true); });
  on(window, 'scroll', () => { const d = scrollY - fromTop; fromTop = scrollY; if (!begun || !gl || held || calm() || Math.abs(d) > 1200) return; move = null; at -= d * 0.55; later(); clearTimeout(rest); rest = setTimeout(() => { if (!dead && !held) let_go(0); }, 170); }, { passive: true });

  const start = () => { begun = true; if (!calm()) { at = P * 0.16; glide(0, 1500, true); } draw(); later(); };
  const again = () => { if (dead || !gl || !measure()) return; const k = P; print(); move = null; at = Math.abs(k - P) > 0.5 && !begun ? 0 : wordNear(clamp(at, -P, P)); if (begun) draw(); };
  const size = new ResizeObserver(() => { const a = parseFloat(getComputedStyle(root).width), b = parseFloat(getComputedStyle(root).height); if (Math.abs(a - W) < 0.5 && Math.abs(b - H) < 0.5) return; again(); }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun && gl && W) { print(); start(); } });
  on(document.fonts, 'loadingdone', () => { if (gl && W) { print(); if (begun) later(); } });
  if (setup()) { on(canvas, 'webglcontextlost', () => { gl = null; canvas.remove(); root.classList.add('is-flat'); }); measure(); print(); size.observe(root); sight.observe(root); } else { gl = null; canvas.remove(); measure(); root.classList.add('is-flat'); }

  return {
    update(next) { o = { ...o, ...next }; if (!gl) { measure(); return; } if (measure()) { print(); if (begun) { if (!move) at = wordNear(clamp(at, -P, P)); draw(); later(); } } },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); clearTimeout(rest); if (gl) { gl.deleteTexture(tex); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.remove(); root.classList.remove('is-flat'); root.style.removeProperty('--w'); root.style.removeProperty('--letters'); run.classList.remove('is-held'); },
  };
}
