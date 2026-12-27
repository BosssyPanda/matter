// Thick paper pushed up from behind, no ink: only light shows it. The fingerprint grows the way real ones do: a pattern of ridges that follows a field of directions, so endings and forks fall where they must and no two are alike.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const dice = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const GW = 336, GH = 440, ROUNDS = 34;

const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float;
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
`;
// One round of growing: every place becomes what its neighbours along and across the ridge direction ask for.
const GROW = `${HEAD}
out vec4 o; uniform sampler2D was; uniform vec4 knots, tips; uniform vec2 seed; uniform float first; // knots: the two centres of the whorl, tips: the two places where three streams meet
float way(vec2 p) { vec2 a = p - knots.xy, b = p - knots.zw, c = p - tips.xy, d = p - tips.zw; return .5 * (atan(a.y, a.x) + atan(b.y, b.x) - atan(c.y, c.x) - atan(d.y, d.x)) + (lump(p * 2.2 + seed) - .5) * .34; }
void main() {
  vec2 grid = vec2(${GW}., ${GH}.), px = gl_FragCoord.xy, p = px / grid.y; p.y = 1. - p.y; if (first > 1.5) { float sum = 0., all = 0.; for (int j = -4; j <= 4; j++) for (int i = -4; i <= 4; i++) { float g = exp(-float(i * i + j * j) / 6.5); sum += g * textureLod(was, (px + vec2(float(i), float(j))) / grid, 0.).r; all += g; } o = vec4(sum / all, 0., 0., 1.); return; } if (first > .5) { o = vec4(rnd(px + seed * 97.) * 2. - 1., 0., 0., 1.); return; }
  float t = way(p), c = cos(t), s = sin(t), w = 6.28319 / mix(9.6, 11.4, lump(p * 3. + seed.yx)), sum = 0., all = 0.;
  for (int j = -7; j <= 7; j++) for (int i = -7; i <= 7; i++) { vec2 d = vec2(float(i), float(j)); float a = d.x * c - d.y * s, b = d.x * s + d.y * c, g = exp(-(a * a) / 17. - (b * b) / 22.), k = g * cos(b * w); sum += k * textureLod(was, (px + d) / grid, 0.).r; all += abs(k); }
  o = vec4(clamp(sum / all * 3.4, -1., 1.), 0., 0., 1.);
}`;
// The land: how high the paper stands. r: height in px, g: how much it was pressed smooth, b: a wide average of the height.
const LAND = `${HEAD}
out vec4 o; uniform sampler2D word, print; uniform vec4 size, spot_; uniform vec2 push; uniform vec4 plate; // spot_: centre, half width, half height of the print; push: how far word and print stand out; plate: the pressed field
float grown(vec2 t) { vec2 g = vec2(textureSize(print, 0)), q = t * g - .5, i = floor(q), f = fract(q); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(texture(print, t).r, texture(print, (i + .5 + f) / g).r, .35); }
float field(vec2 p) {
  float u = size.w, h = texture(word, p / size.xy).r * push.x; vec2 q = (p - spot_.xy) / spot_.zw; float ring = length(q * vec2(1., q.y > 0. ? .97 : 1.)) + (lump(p * .021 / u) - .5) * .16; vec2 t = q * vec2(.5, .5) * .94 + .5; float r = grown(vec2(t.x, 1. - t.y)) * 1.25; float edge = smoothstep(.99, .70, ring), need = mix(.85, -.62, smoothstep(1.02, .72, ring) + (lump(p * .09 / u) - .5) * .18); r = smoothstep(need, need + 1.55, r + .30); h += r * edge * push.y;
  vec2 b = abs(p - plate.xy) - plate.zw + 10. * u; float d = length(max(b, 0.)) + min(max(b.x, b.y), 0.) - 10. * u; h -= 1.9 * u * smoothstep(3.2 * u, -3.2 * u, d); h += 1.1 * u * exp(-pow((d - 5. * u) / (4.5 * u), 2.)); return h;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y) / size.z; float u = size.w, h = field(p); vec2 k_ = abs(p - plate.xy) - plate.zw; float in_ = smoothstep(5. * u, -5. * u, max(k_.x, k_.y)), smooth_ = mix(1., .52, in_) * mix(1., .55, clamp(h / (4. * u) + .3, 0., 1.));
  float f = 0.; for (float i = 0.; i < 5.; i++) { float a = i * 1.256 + .4, c = cos(a), s = sin(a); vec2 b = p + (vec2(lump(p * .02 + i * 5.), lump(p * .02 + i * 5. + 40.)) - .5) * 26., q = vec2(b.x * c - b.y * s, b.x * s + b.y * c); f += smoothstep(.74, .99, lump(vec2(q.x * .075, q.y * .95) + i * 31.)) * smoothstep(.35, .75, lump(q * vec2(.022, .11) + i * 7.)); }
  float cloud = (lump(p * .035) - .5) * .9 + (lump(p * .11 + 7.) - .5) * .5, tooth = (lump(p * .9) - .5) * .30 + (lump(p * 1.9 + 3.) - .5) * .17; o = vec4(h + (f * .16 + cloud * .30 + tooth * .85) * smooth_ * min(u, 1.2), 1. - smooth_, f, 1.);
}`;
const SHOW = `${HEAD}
out vec4 o; uniform sampler2D land; uniform vec4 size, lamp; uniform vec3 paper, ink; uniform float inked; uniform sampler2D word; // lamp: where it hangs, in px over the sheet, and how strong it is
float high(vec2 p) { return textureLod(land, vec2(p.x, size.y - p.y) / size.xy, 0.).r; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y) / size.z; float u = size.w, e = max(.6, 1. / size.z); vec4 m = texture(land, gl_FragCoord.xy / (size.xy * size.z)); float h = m.r;
  vec3 n = normalize(vec3(high(p - vec2(e, 0.)) - high(p + vec2(e, 0.)), high(p - vec2(0., e)) - high(p + vec2(0., e)), 2. * e)); vec3 to = vec3(lamp.xy - p, lamp.z - h); float far = length(to); vec3 L = to / far; float fall = lamp.w * pow(lamp.z * 2.3 / (far + lamp.z * 1.1), 1.15);
  // Its own shadow: look along the paper towards the lamp, the light has some width
  vec2 way = normalize(L.xy + 1e-5); float slope = L.z / max(length(L.xy), .04), lit = 1.; float j = rnd(gl_FragCoord.xy); for (float i = 0.; i < 16.; i++) { float s = (i + .35 + j * .6); s = s * (.62 + s * .16) * min(u, 1.3); float over = high(p + way * s) - (h + s * slope); lit = min(lit, 1. - clamp(over / (.17 * s + .55) + .30, 0., 1.)); }
  lit = mix(.42, 1., lit); float day = max(dot(n, L), 0.) * lit, hollow = 0.; for (float i = 0.; i < 6.; i++) { float a = i * 1.0472; hollow += high(p + vec2(cos(a), sin(a)) * 7. * u); } float ao = clamp(1. - max(hollow / 6. - h, 0.) * .13 / u, .55, 1.);
  float w = texture(word, vec2(p.x, p.y) / size.xy).r; vec3 c = paper * (1. + (m.b - .12) * .22 + (lump(p * .5) - .5) * .07); c = mix(c, ink, inked * smoothstep(.45, .75, w) * .92);
  vec3 r = reflect(-L, n); float sheen = pow(max(r.z, 0.), 9.) * (.05 + .30 * m.g) * day; vec3 light = vec3(1., .90, .77) * fall * day * 1.45 + vec3(.55, .66, .84) * .30 * ao * (.78 - .22 * n.y); vec3 e_ = c * light + vec3(1., .9, .78) * sheen * fall * .10 + vec3(1., .94, .86) * fall * day * .022;
  e_ = 1. - exp(-e_ * 1.55); o = vec4(mix(e_ * 12.92, 1.055 * pow(max(e_, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, e_)) + (rnd(gl_FragCoord.xy + 3.) - .5) / 200., 1.);
}`;

/** The way to the edge of each letter, in px, inside only. */
function field(a, w, h) { const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n), f = new Float64Array(w * h), line = (at, by, m) => { for (let i = 0; i < m; i++) g[i] = f[at + i * by]; let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < m; q++) { let s; do { const r = v[k]; s = (g[q] - g[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; } for (let q = 0, j = 0; q < m; q++) { while (z[j + 1] < q) j++; const r = v[j]; f[at + q * by] = (q - r) ** 2 + g[r]; } }; for (let i = 0; i < w * h; i++) { const c = a[i * 4] / 255; f[i] = c >= 0.999 ? 1e9 : c <= 0.001 ? 0 : Math.max(0, c - 0.5) ** 2; } for (let x = 0; x < w; x++) line(x, w, h); for (let y = 0; y < h; y++) line(y * w, 1, w); return f; }
/** The most even way to set these words on n lines: the widest line as short as it can be. */
function even(words, n, wide) { if (n < 2) return [words.join(' ')]; let best = null, least = Infinity; for (let i = 1; i <= words.length - n + 1; i++) { const rows = [words.slice(0, i).join(' '), ...even(words.slice(i), n - 1, wide)], most = Math.max(...rows.map(wide)); if (most < least) { least = most; best = rows; } } return best; }
const blur = (f, w, h, r) => { const g = new Float32Array(f.length), line = (from, to, at, by, m) => { let s = 0; const n = r * 2 + 1; for (let i = -r; i <= r; i++) s += from[at + clamp(i, 0, m - 1) * by]; for (let i = 0; i < m; i++) { to[at + i * by] = s / n; s += from[at + Math.min(m - 1, i + r + 1) * by] - from[at + Math.max(0, i - r) * by]; } }; for (let k = 0; k < 2; k++) { for (let y = 0; y < h; y++) line(f, g, y * w, 1, w); for (let x = 0; x < w; x++) line(g, f, x, w, h); } return f; };

export function mount(root, options = {}) {
  let o = { deep: 60, lamp: 35, print: 1, inked: false, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, num = (v, d) => (Number.isFinite(Number(v)) ? clamp(Number(v), 0, 100) : d) / 100;
  let canvas = root.querySelector('.mt-blind-emboss__sheet'), gl = null, W = 0, H = 0, u = 1, raf = 0, last = 0, dead = false, begun = false, no = 1, growing = -1, clock = -1, push = 1, held = 1, S = {}; const title = root.querySelector('.mt-blind-emboss__title'), P = {}, T = {}, ink = {}, sun = { x: 0, y: 0, tx: 0, ty: 0, on: 0 };

  function dye() { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe); for (const [k, v, plain] of [['paper', '--ground', '#14565c'], ['ink', '--marked', '#d9d4c8']]) { probe.style.color = `var(${v})`; x.fillStyle = plain; x.fillStyle = getComputedStyle(probe).color; x.fillRect(0, 0, 1, 1); ink[k] = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((a) => { a /= 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4; }); } probe.remove(); }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false }); if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) { gl = null; return false; }
    for (const [k, s] of [['grow', GROW], ['land', LAND], ['show', SHOW]]) { const g = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, s]]) { const q = gl.createShader(t); gl.shaderSource(q, x); gl.compileShader(q); gl.attachShader(g, q); gl.deleteShader(q); } gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || 'link'); const seen = {}; P[k] = { g, u: (n) => seen[n] ??= gl.getUniformLocation(g, n) }; } T.box = gl.createFramebuffer(); for (const k of ['a', 'b', 'print']) target(k, GW, GH); return true;
  }
  function target(k, w, h) { if (T[k]) gl.deleteTexture(T[k]); T[k] = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T[k]); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); for (const s of [gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER]) gl.texParameteri(gl.TEXTURE_2D, s, gl.LINEAR); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); T[`${k}Size`] = [w, h]; }
  const into = (k) => { if (!k) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); } else { gl.bindFramebuffer(gl.FRAMEBUFFER, T.box); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T[k], 0); gl.viewport(0, 0, ...T[`${k}Size`]); } }, tie = (at, t) => { gl.activeTexture(gl.TEXTURE0 + at); gl.bindTexture(gl.TEXTURE_2D, t); };

  // ---- the print: grown in a few rounds per picture while the paper is held flat
  function grow(rounds) {
    const { g, u: at } = P.grow, r = dice(no * 7919 + 17), side = r() < 0.5 ? -1 : 1, x = GW / GH / 2 + side * lerp(0.0, 0.03, r()), y = lerp(0.40, 0.46, r()), gap = lerp(0.03, 0.13, r()), lean = side * lerp(-0.02, 0.05, r()), a = [x - lean / 2, y - gap / 2, x + lean / 2, y + gap / 2], b = [x - lerp(0.25, 0.31, r()), lerp(0.74, 0.82, r()), x + lerp(0.25, 0.31, r()), lerp(0.74, 0.82, r())]; gl.useProgram(g); gl.uniform4f(at('knots'), ...a); gl.uniform4f(at('tips'), ...b); gl.uniform2f(at('seed'), (no * 3.7) % 50, (no * 1.9) % 31); gl.uniform1i(at('was'), 0);
    for (let i = 0; i < rounds && growing >= 0; i++) { gl.uniform1f(at('first'), growing === 0 ? 1 : growing === ROUNDS ? 2 : 0); tie(0, T.a); into('b'); gl.drawArrays(gl.TRIANGLES, 0, 3); [T.a, T.b] = [T.b, T.a]; growing = growing >= ROUNDS ? -1 : growing + 1; } if (growing < 0) { [T.a, T.print] = [T.print, T.a]; } into(null);
  }
  function word() {
    const k = Math.min(1.5, 1500 / W), w = Math.round(W * k), h = Math.round(H * k), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), text = (title?.textContent || '').trim().slice(0, 48); c.width = w; c.height = h; x.fillStyle = '#000'; x.fillRect(0, 0, w, h); const out = new Float32Array(w * h), side = W > H * 1.25, m = Math.min(W, H) * 0.075, room = side ? W * 0.555 - m * 1.4 : W - 2.6 * m;
    if (text) { x.font = '400 100px "BBH Bartle", sans-serif'; const words = text.split(/\s+/), wide = (l) => x.measureText(l).width / 100; let best = null; for (let n = 1; n <= Math.min(words.length, side ? 4 : 2); n++) { const rows = even(words, n, wide); const size = Math.min(room / Math.max(...rows.map(wide)), (side ? H * 0.72 : H * 0.24) / (n * 0.98), H * 0.40); if (!best || size > best.size * 1.04) best = { rows, size }; }
      const { rows, size } = best, midY = side ? H * 0.5 : H * 0.84, x0 = side ? m * 1.75 : W / 2; x.setTransform(k, 0, 0, k, 0, 0); x.font = `400 ${size}px "BBH Bartle", sans-serif`; x.textAlign = side ? 'left' : 'center'; x.fillStyle = '#fff'; rows.forEach((l, i) => x.fillText(l, x0, midY + size * 0.36 + (i - (rows.length - 1) / 2) * size * 0.98)); const d = field(x.getImageData(0, 0, w, h).data, w, h), soft = Math.max(2, clamp(size * 0.075, 4, 15) * k); for (let i = 0; i < out.length; i++) { const t = clamp(Math.sqrt(d[i]) / soft, 0, 1); out[i] = Math.sin((t * Math.PI) / 2) ** 0.8; } blur(out, w, h, Math.max(1, Math.round(clamp(size * 0.019, 1, 4) * k))); }
    const tall = side ? Math.min(H * 0.88, W * 0.49) : Math.min(H * 0.60, W * 1.05); S = { side, at: [side ? W * 0.775 : W / 2, side ? H * 0.505 : H * 0.375, (tall / 2) * (GW / GH), tall / 2], plate: [W / 2, H / 2, W / 2 - m * 0.62, H / 2 - m * 0.62] }; if (T.word) gl.deleteTexture(T.word); T.word = gl.createTexture(); tie(0, T.word); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, out); for (const s of [gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER]) gl.texParameteri(gl.TEXTURE_2D, s, gl.LINEAR); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE);
  }
  function lay() { const q = getComputedStyle(root); W = Math.round(parseFloat(q.width) || 0); H = Math.round(parseFloat(q.height) || 0); if (W < 20 || H < 20 || !gl) return false; u = clamp(Math.min(W / 1200, H / 560), 0.4, 1.5); const z = clamp(devicePixelRatio || 1, 1, 2), w = Math.round(W * z), h = Math.round(H * z); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } target('land', w, h); word(); return true; }
  const size4 = (at) => gl.uniform4f(at('size'), W, H, canvas.width / W, u);
  function rise() { const { g, u: at } = P.land, d = lerp(0.8, 6.4, num(o.deep, 0.6)) * u; gl.useProgram(g); tie(0, T.word); tie(1, T.print); gl.uniform1i(at('word'), 0); gl.uniform1i(at('print'), 1); size4(at); gl.uniform4f(at('spot_'), ...S.at); gl.uniform4f(at('plate'), ...S.plate); gl.uniform2f(at('push'), d * lerp(0.7, 1, held) * 1.25, d * push * 0.74); into('land'); gl.drawArrays(gl.TRIANGLES, 0, 3); into(null); }
  function draw() { if (!gl || !W) return; const { g, u: at } = P.show, low = lerp(0.13, 0.62, num(o.lamp, 0.35)) * Math.min(H, W * 0.6) * lerp(1, 0.66, sun.on), hx = lerp(S.side ? W * 0.40 : -W * 0.12, W * (0.5 + sun.x * 0.56), sun.on), hy = lerp(S.side ? -H * 0.24 : H * 0.22, H * (0.5 + sun.y * 0.60), sun.on); gl.useProgram(g); tie(0, T.land); tie(1, T.word); gl.uniform1i(at('land'), 0); gl.uniform1i(at('word'), 1); size4(at); gl.uniform4f(at('lamp'), hx, hy, low + 20, lerp(5.2, 2.4, num(o.lamp, 0.35)) * lerp(1, 0.72, sun.on)); gl.uniform3f(at('paper'), ...ink.paper); gl.uniform3f(at('ink'), ...ink.ink); gl.uniform1f(at('inked'), o.inked === true || o.inked === 'true' ? 1 : 0); into(null); gl.drawArrays(gl.TRIANGLES, 0, 3); }

  // ---- a press: the sheet is held flat, the plate changes, the paper stands up again
  const DOWN = 0.13, HOLD = 0.12, UP = 0.52;
  function press() { if (!begun || !gl) return; no = no >= 9000 ? 1 : no + 1; growing = 0; if (calm()) { grow(99); push = held = 1; rise(); draw(); return; } clock = 0; wake(); }
  function frame(now) {
    raf = 0; if (dead || !begun) return; const dt = clamp((now - last) / 1000, 0.001, 0.034); last = now; let busy = false, moved = false;
    if (clock >= 0) { const was = clock; clock += dt; if (clock < DOWN) push = 1 - (clock / DOWN) ** 2; else { push = 0; if (growing >= 0) grow(8); if (growing >= 0) clock = Math.min(clock, DOWN + HOLD * 0.9); else if (clock > DOWN + HOLD) { const t = clamp((clock - DOWN - HOLD) / UP, 0, 1); push = 1 - Math.exp(-6.2 * t) * Math.cos(5.4 * t); if (t >= 1) { push = 1; clock = -1; } } } held = push; moved = was !== clock; busy = clock >= 0; }
    const e = 1 - Math.exp(-dt * 7), go = sun.want ?? 0; if (Math.abs(sun.tx - sun.x) + Math.abs(sun.ty - sun.y) + Math.abs(go - sun.on) > 0.004) { sun.x += (sun.tx - sun.x) * e; sun.y += (sun.ty - sun.y) * e; sun.on += (go - sun.on) * e; busy = true; } else { sun.x = sun.tx; sun.y = sun.ty; sun.on = go; } if (moved) rise(); draw(); if (busy) wake();
  }
  const wake = () => { if (!raf && begun && !dead && gl) { if (performance.now() - last > 60) last = performance.now() - 16; raf = requestAnimationFrame(frame); } };
  const chosen = () => clamp(Math.round(Number(o.print) || 1), 1, 999);
  function begin(still) { if (!lay()) return; begun = true; no = chosen(); growing = 0; grow(99); if (still || calm()) { push = held = 1; rise(); draw(); return; } push = held = 0; clock = DOWN + HOLD; rise(); draw(); wake(); }

  on(root, 'click', (e) => { if (e.target.closest?.('a,button,input,select,textarea') || e.detail === 0) return; press(); }); on(root, 'keydown', (e) => { if (e.target !== root || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); press(); });
  on(root, 'pointermove', (e) => { if (!begun || calm() || e.pointerType === 'touch') return; const r = root.getBoundingClientRect(), x = clamp((e.clientX - r.left) / (r.width || 1), 0, 1) * 2 - 1, y = clamp((e.clientY - r.top) / (r.height || 1), 0, 1) * 2 - 1; sun.tx = x; sun.ty = y; if (!sun.on) { sun.x = x; sun.y = y; } sun.want = 1; wake(); }); on(root, 'pointerleave', () => { sun.want = 0; wake(); });
  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H) && lay()) { rise(); draw(); } }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  dye(); try { if (!setup()) root.classList.add('is-flat'); } catch { gl = null; root.classList.add('is-flat'); } on(canvas, 'webglcontextlost', () => { gl = null; root.classList.add('is-flat'); }); size.observe(root); sight.observe(root);
  const wideOf = () => { const c = document.createElement('canvas').getContext('2d'); c.font = '400 100px "BBH Bartle", sans-serif'; return c.measureText('Feel this').width.toFixed(1); }; let wide = wideOf(); const again = (sure) => { const now = wideOf(); if (dead || (sure !== true && now === wide)) return; wide = now; if (begun && gl) { word(); rise(); draw(); } }; if (document.fonts) { document.fonts.load('400 100px "BBH Bartle"').then(again, () => {}); on(document.fonts, 'loadingdone', again); }
  const heard = title ? new MutationObserver(() => again(true)) : null; heard?.observe(title, { childList: true, characterData: true, subtree: true });

  return {
    update(more) { const was = o; o = { ...o, ...more }; dye(); if (!begun || !gl) return; clock = -1; push = held = 1; if (was.print !== o.print) { no = chosen(); growing = 0; } if (growing >= 0) grow(99); rise(); draw(); },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); heard?.disconnect(); cancelAnimationFrame(raf); if (gl) { for (const k of ['a', 'b', 'print', 'land', 'word']) if (T[k]) gl.deleteTexture(T[k]); gl.deleteFramebuffer(T.box); for (const k in P) gl.deleteProgram(P[k].g); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.replaceWith(canvas.cloneNode(false)); root.classList.remove('is-flat'); },
  };
}
