// The inside of an open grand piano, from straight above. What lies under the strings is lit once; every string is a round wire of its own, and its swing is the sum of ten standing waves, which is exactly what a plucked string does.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const N = 10, SEG = 150, COPIES = 7;
const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float;
uniform vec4 size; uniform vec3 lacquer, copper, cast_; uniform vec2 quiet; // size: width, height, dots per px, scale
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
vec3 out_(vec3 e) { e = 1. - exp(-max(e, vec3(0.)) * 1.35); return mix(e * 12.92, 1.055 * pow(max(e, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, e)); }
float bridgeX(float y) { return size.x * (.775 + .030 * sin(y / size.y * 2.7 + .5)); }
// one window high on the right, and the lid that keeps the left side in the shade
float light(vec2 p) { vec2 d = (p - vec2(size.x * .74, size.y * .26)) / vec2(size.x * .30, size.y * .62); float lid = smoothstep(size.x * mix(.60, .74, quiet.y), size.x * mix(.30, .49, quiet.y), p.x + p.y * .16 - size.y * .05); return (.34 + 1.25 * exp(-dot(d, d))) * (1. - (1. - (1. - quiet.x) * (1. - quiet.x)) * .95 * lid); }
`;
const BASE = `${HEAD}
out vec4 o; const vec3 L = vec3(-.42, -.56, .71);
float bar(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float ironD(vec2 p) { float s = size.w, W = size.x, H = size.y; float a = bar(p, vec2(W * .505, -90.), vec2(W * .655, H + 90.)) - 19. * s, b = bar(p, vec2(W * .925, -90.), vec2(W * .845, H + 90.)) - 17. * s; vec2 r1 = p - mix(vec2(W * .505, -90.), vec2(W * .655, H + 90.), .33), r2 = p - mix(vec2(W * .925, -90.), vec2(W * .845, H + 90.), .70); float A = abs(length(r1) - 66. * s) - 14. * s, B = abs(length(r2) - 60. * s) - 13. * s; a = max(a, 58. * s - length(r1)); b = max(b, 52. * s - length(r2)); float k = 34. * s; if (W < 600.) b = B = 900.; return min(max(melt(a, A, k), 52. * s - length(r1)), max(melt(b, B, k), 47. * s - length(r2))); }
float iron(vec2 p) { float s = size.w, t = clamp(-ironD(p) / (6.5 * s), 0., 1.); return 12. * s * sqrt(max(1. - (1. - t) * (1. - t), 0.)); }
float woodD(vec2 p) { return abs(p.x - bridgeX(p.y)) - 24. * size.w; }
float wood(vec2 p) { float s = size.w, t = clamp(-woodD(p) / (5. * s), 0., 1.); return 21. * s * smoothstep(0., .25, t) * (.86 + .14 * sqrt(max(1. - (1. - t) * (1. - t), 0.))); }
float feltD(vec2 p) { return abs(p.x - size.x + 52. * size.w + (lump(vec2(p.y / (9. * size.w), 4.)) - .5) * 2. * size.w) - 25. * size.w; }
float felt(vec2 p) { float s = size.w, t = clamp(-feltD(p) / (9. * s), 0., 1.); return 16. * s * sqrt(max(1. - (1. - t) * (1. - t), 0.)); }
float land(vec2 p) { return max(max(iron(p), wood(p)), felt(p)); }
vec4 look(vec2 p) {
  float s = size.w, e = .8, h = land(p); vec3 n = normalize(vec3(land(p - vec2(e, 0.)) - land(p + vec2(e, 0.)), land(p - vec2(0., e)) - land(p + vec2(0., e)), 2. * e)); vec3 V = vec3(0., 0., 1.), c, spec = vec3(0.); float I = light(p), dI = ironD(p), dW = woodD(p), dF = feltD(p);
  // what stands up throws a soft shadow to the lower right
  float sh = 0.; for (float i = 1.; i < 9.; i++) { float t = i * 3.1 * s; sh = max(sh, (land(p + L.xy * t * 1.0) - h - t * .55) / (t * .45 + 2. * s)); } float lit = 1. - clamp(sh, 0., 1.);
  if (dW < 0.) { float g = lump(vec2(p.x * .55 + lump(p * .012) * 9., p.y * .018)) * .6 + lump(vec2(p.x * 1.7, p.y * .05)) * .4; c = mix(vec3(.38, .150, .045), vec3(.56, .270, .092), g) * (.92 + .1 * lump(p * vec2(.9, .2))); spec = vec3(1., .9, .75) * .16; }
  else if (dF < 0.) { float f = lump(p * 1.3) * .5 + lump(p * vec2(.4, 1.7)) * .5; c = vec3(.007, .040, .024) * (.55 + .95 * f); n = normalize(n + vec3(f - .5, lump(p * 1.1 + 7.) - .5, 0.) * .5); }
  else if (dI < 0.) { vec2 q = p / s; n = normalize(n + vec3(lump(q * .75) - .5, lump(q * .75 + 9.) - .5, 0.) * .10 + vec3(lump(q * .22) - .5, lump(q * .22 + 5.) - .5, 0.) * .06); c = cast_ * (1.02 + .20 * lump(q * .06)); spec = mix(cast_, vec3(1.), .30) * .95; }
  else { c = lacquer * .80; vec2 r = (p - vec2(size.x * .70, size.y * .42)) / vec2(size.x * .16, size.y * .9); spec = vec3(0.); c += (lacquer * 2.7 + vec3(.016, .003, .004)) * exp(-pow(abs(r.x + r.y * .32), 2.6)) * .60; }
  float day = max(dot(n, L), 0.) * lit; vec3 hv = normalize(L + V); float gloss = dI < 0. ? 16. : 34.; vec3 col = c * (.26 + 1.05 * day) + spec * pow(max(dot(n, hv), 0.), gloss) * lit;
  col *= I * mix(1., .72 + .28 * lit, step(0., min(min(dI, dW), dF))); return vec4(out_(col * 1.25), h / (24. * s));
}
void main() { vec2 p = vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y); vec4 c = vec4(0.); for (int i = 0; i < 4; i++) c += look((p + vec2(i & 1, i >> 1) * vec2(.5, -.5) + vec2(-.375 + .25 * float(i >> 1), .125 + .25 * float(i & 1))) / size.z); o = c * .25 + vec4(vec3((rnd(gl_FragCoord.xy) - .5) / 255.), 0.); }`;
// One string: a band along the wire, bent by the sum of its waves. 'shade' draws its shadow instead.
const WIRE = `#version 300 es
precision highp float; precision highp sampler2D;
layout(location = 0) in vec3 one; // which string, how long ago, how strong
uniform vec4 size; uniform sampler2D state; uniform float shade, high; out vec4 v; flat out vec4 w; // v: x, y, middle of the wire, strength. w: radius, kind, glow, seed
void main() {
  int i = int(one.x + .5); vec4 q = texelFetch(state, ivec2(0, i), 0); float t = float(gl_VertexID / 2) / ${SEG}., up = float(gl_VertexID % 2), s = size.w, x = mix(-24., size.x + 24., t), u = clamp((x - shade * 8. * s) / size.x, 0., 1.), y = 0.;
  for (int n = 1; n <= ${N}; n++) { vec4 m = texelFetch(state, ivec2(n, i), 0); y += (m.x * cos(m.z * one.y) + m.y * sin(m.z * one.y)) * sin(float(n) * 3.14159265 * u); }
  float mid = q.x + y, r = q.y + 1.2; vec2 p = vec2(x, shade > .5 ? mix(mid - r - 3. * s, mid + high + r + 7. * s, up) : mid + (up * 2. - 1.) * r); v = vec4(p, mid, one.z); w = vec4(q.y, q.z, q.w, float(i)); gl_Position = vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0., 1.);
}`;
const METAL = `${HEAD}
in vec4 v; flat in vec4 w; out vec4 o; uniform sampler2D base; uniform float shade, high;
void main() {
  float s = size.w, px = 1. / size.z, r = w.x;
  if (shade > .5) { float h = texture(base, gl_FragCoord.xy / (size.xy * size.z)).a * 24. * s, gap = max(high - h, 0.), d = abs(v.y - v.z - gap * .98) - r, soft = .7 + gap * .17; o = vec4(0., 0., 0., mix(.15, .60, smoothstep(9. * s, 21. * s, gap)) * v.w * smoothstep(soft, -soft * .7, d) * smoothstep(-1., 6. * s, gap + 2. * s)); return; }
  vec3 c = vec3(0.); float all = 0., bare = max(smoothstep(22. * s, 20. * s, abs(v.x - bridgeX(v.y)) - 8. * s), smoothstep(size.x - 98. * s, size.x - 96. * s, v.x)); if (w.y > .5) bare = 1.; else r = mix(r, r * .42, bare); float I = light(v.xy) * (.86 + .28 * lump(vec2(v.x * .006 + w.w * 7., w.w))) * (1. + w.z * .22);
  for (float i = 0.; i < 4.; i++) { float d = v.y - v.z + (i - 1.5) * .25 * px, k = d / r, on = step(abs(k), 1.); if (on < .5) continue; vec3 m;
    if (bare > .5) { float a = exp(-pow((k + .40) / .24, 2.)), b = exp(-pow((k - .66) / .20, 2.)); m = vec3(.58, .645, .68) * (.075 + .20 * smoothstep(-1., -.1, k) * smoothstep(.75, .1, k) + 1.15 * a) + (lacquer * 1.4 + vec3(.05, .02, .015)) * b; }
    else { float turn = 2.6 * s, f = (v.x + k * r * .20) / turn, fine = smoothstep(.60, .28, px / turn), g = mix(.62, .5 + .5 * cos(f * 6.28319), fine), tilt = -sin(f * 6.28319) * fine; float a = exp(-pow((k + .38 + tilt * .10) / .30, 2.)), b = exp(-pow((k - .70) / .22, 2.)); m = copper * (.085 + .34 * sqrt(max(1. - k * k, 0.)) * (.4 + .6 * g) + .95 * a * (.30 + .70 * g)) * (.55 + .45 * g) + vec3(1., .82, .66) * exp(-pow((k + .42) / .13, 2.)) * g * g * .55 + (lacquer * 1.2 + copper * .10) * b * .6; }
    c += m; all += 1.; }
  if (all < .5) discard; float cover = all / 4. * v.w; o = vec4(out_(c / all * I * 1.55) * cover, cover);
}`;
// The steel pins that hold every string on the bridge.
const PIN = `#version 300 es
precision highp float; layout(location = 0) in vec3 one; uniform vec4 size; out vec2 q; out vec2 at; void main() { vec2 c = vec2(gl_VertexID % 2, gl_VertexID / 2) * 2. - 1.; float r = one.z + 5. * size.w; q = c * r; at = one.xy; vec2 p = one.xy + q; gl_Position = vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0., 1.); }`;
const PINF = `${HEAD}
in vec2 q; in vec2 at; out vec4 o; void main() { float s = size.w, r = 2.5 * s, px = 1. / size.z, d = length(q), f = length(q - vec2(2.4, 3.1) * s); float dark = .55 * smoothstep(r + 2.2 * s, r - 1.5 * s, f), on = smoothstep(r + px * .5, r - px * .5, d); vec2 k = q / r; float a = exp(-dot(k + vec2(.34, .40), k + vec2(.34, .40)) / .10), rim = smoothstep(.55, 1., length(k)); vec3 c = vec3(.60, .64, .66) * (.30 + .28 * dot(k, vec2(-.5, -.6)) + 1.1 * a) * (1. - .55 * rim); o = vec4(mix(vec3(0.), out_(c * light(at) * 1.5), on), max(on, dark * (1. - on))); o.rgb *= on; }`;

export function mount(root, options = {}) {
  let o = { thick: 100, swing: 55, ring: 50, quiet: 75, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, num = (v, d) => (Number.isFinite(Number(v)) ? clamp(Number(v), 0, 100) : d) / 100;
  let canvas = root.querySelector('.mt-plucked-strings__piano'), gl = null, W = 0, H = 0, s = 1, raf = 0, last = 0, dead = false, begun = false, fade = 1, row = [], queue = [], state = null, busy = []; const P = {}, T = {}, dyes = {}, hand = { x: 0, y: 0, t: 0, in: false };

  function dye() { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe); for (const [k, v, plain] of [['lacquer', '--ground', '#2a070c'], ['copper', '--wound', '#c87b4a'], ['cast_', '--cast', '#b5853f']]) { probe.style.color = `var(${v})`; x.fillStyle = plain; x.fillStyle = getComputedStyle(probe).color; x.fillRect(0, 0, 1, 1); dyes[k] = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((a) => { a /= 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4; }); } probe.remove(); }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) return false;
    for (const [k, a, b] of [['base', FULL, BASE], ['wire', WIRE, METAL], ['pin', PIN, PINF], ['copy', FULL, `#version 300 es\nprecision highp float; uniform sampler2D base; uniform vec2 dots; out vec4 o; void main() { o = vec4(texture(base, gl_FragCoord.xy / dots).rgb, 1.); }`]]) { const g = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]]) { const q = gl.createShader(t); gl.shaderSource(q, x); gl.compileShader(q); gl.attachShader(g, q); gl.deleteShader(q); } gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || 'link'); const seen = {}; P[k] = { g, u: (n) => seen[n] ??= gl.getUniformLocation(g, n) }; }
    T.box = gl.createFramebuffer(); T.list = gl.createBuffer(); T.none = gl.createVertexArray(); T.many = gl.createVertexArray(); gl.bindVertexArray(T.many); gl.bindBuffer(gl.ARRAY_BUFFER, T.list); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1); gl.bindVertexArray(T.none); return true;
  }
  const tie = (at, t) => { gl.activeTexture(gl.TEXTURE0 + at); gl.bindTexture(gl.TEXTURE_2D, t); }, fresh = (k, how) => { if (T[k]) gl.deleteTexture(T[k]); T[k] = gl.createTexture(); tie(0, T[k]); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, how], [gl.TEXTURE_MAG_FILTER, how], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); };
  function common(at) { gl.uniform4f(at('size'), W, H, canvas.width / W, s); for (const k in dyes) gl.uniform3f(at(k), ...dyes[k]); const [r, g, b] = dyes.lacquer, pale = clamp((0.21 * r + 0.72 * g + 0.07 * b - 0.03) / 0.25, 0, 1); gl.uniform2f(at('quiet'), Math.max(num(o.quiet, 0.75), pale * 0.9), pale); } // the words on the left are always light: a pale lacquer gets a deeper and wider shade

  // ---- the strings: singles wound with copper, then pairs, then steel in threes
  function string_() {
    const old = row, k = clamp(Number(o.thick) || 100, 40, 200) / 100, make = []; let y = 0; const total = H, parts = [[0.26, 20, 1, 0, 8.6, 7.2, 0], [0.27, 21, 2, 8.4, 5.0, 4.0, 0], [0.47, 18.4, 3, 3.9, 2.2, 1.7, 1]];
    for (const [share, pitch, each, gap, d0, d1, kind] of parts) { const n = Math.max(2, Math.round((share * total) / (pitch * s))), step = (share * total) / n; for (let i = 0; i < n; i++) for (let j = 0; j < each; j++) make.push({ y: y + step * (i + 0.5) + (j - (each - 1) / 2) * gap * Math.min(1, step / (pitch * s)) * s, r: (lerp(d0, d1, i / Math.max(1, n - 1)) / 2) * s * k, kind }); y += share * total; }
    row = make.map((m, i) => { const t = i / (make.length - 1), f = lerp(2.2, 6.4, t ** 0.8); return { ...m, t, glow: 0, live: false, a: new Float32Array(N), b: new Float32Array(N), w: Float32Array.from({ length: N }, (_, n) => 6.28319 * f * (n + 1) * Math.sqrt(1 + 0.0007 * (n + 1) ** 2)) }; }); if (old.length === row.length) row.forEach((m, i) => { m.a = old[i].a; m.b = old[i].b; m.live = old[i].live; });
    state = new Float32Array(row.length * (N + 1) * 4); row.forEach((m, i) => { const at = i * (N + 1) * 4; state.set([m.y, m.r, m.kind, 0], at); for (let n = 0; n < N; n++) state[at + (n + 1) * 4 + 2] = m.w[n]; }); fresh('state', gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N + 1, row.length, 0, gl.RGBA, gl.FLOAT, state);
  }
  function lay() { const q = getComputedStyle(root), w = Math.round(parseFloat(q.width) || 0), h = Math.round(parseFloat(q.height) || 0); if (w < 20 || h < 20 || !gl) return false; W = w; H = h; s = clamp(Math.min(W / 1240, H / 740), 0.6, 1.7); const z = clamp(devicePixelRatio || 1, 1, 2), a = Math.round(W * z), b = Math.round(H * z); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; } string_(); under(); return true; }
  function under() {
    fresh('base', gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, T.box); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T.base, 0); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.bindVertexArray(T.none); gl.useProgram(P.base.g); common(P.base.u); tie(0, null); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const pins = []; for (const m of row) { const x = W * (0.775 + 0.03 * Math.sin((m.y / H) * 2.7 + 0.5)); for (const side of [-1, 1]) pins.push(x + side * 13 * s, m.y + side * (m.r * (m.kind ? 1 : 0.5) + 2.2 * s), 2.5 * s); } T.pins = new Float32Array(pins);
  }
  function draw() {
    if (!gl || !W) return; const still = [], moving = []; busy = []; row.forEach((m, i) => { if (m.live) { busy.push(i); for (let c = 0; c < COPIES; c++) moving.push(i, (c / COPIES) * 0.026, 0.36); } else still.push(i, 0, 1); });
    gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND); gl.bindVertexArray(T.none); gl.useProgram(P.copy.g); tie(0, T.base); gl.uniform1i(P.copy.u('base'), 0); gl.uniform2f(P.copy.u('dots'), canvas.width, canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.bindVertexArray(T.many); gl.bindBuffer(gl.ARRAY_BUFFER, T.list); const { g, u: at } = P.wire; gl.useProgram(g); common(at); tie(1, T.state); gl.uniform1i(at('state'), 1); gl.uniform1i(at('base'), 0); gl.uniform1f(at('high'), 23 * s); const V = (SEG + 1) * 2, put = (list) => { gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(list), gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, V, list.length / 3); };
    const shadows = still.slice(); for (const i of busy) shadows.push(i, 0, 0.62, i, 0.013, 0.62); gl.uniform1f(at('shade'), 1); gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA); put(shadows);
    gl.uniform1f(at('shade'), 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); put([...still, ...moving]);
    gl.useProgram(P.pin.g); common(P.pin.u); gl.bufferData(gl.ARRAY_BUFFER, T.pins, gl.DYNAMIC_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, T.pins.length / 3); gl.bindVertexArray(T.none);
  }

  // ---- swinging
  function pluck(i, at, high) { const m = row[i]; if (!m || calm()) return; const d = clamp(at, 0.06, 0.94), h = high * s * (1 - num(o.quiet, 0.75) * 0.55 * clamp((0.55 - at) / 0.2, 0, 1)); for (let n = 1; n <= N; n++) m.a[n - 1] += ((2 * h) / (n * n * 9.8696 * d * (1 - d))) * Math.sin(n * Math.PI * d); m.glow = Math.min(1, m.glow + Math.abs(high) / 14); m.live = true; }
  function frame(now) {
    raf = 0; if (dead || !begun) return; const dt = clamp((now - last) / 1000, 0.001, 0.034); last = now; for (const q of queue) q.wait -= dt; for (const q of queue.filter((x) => x.wait <= 0)) pluck(q.i, q.at, q.high); queue = queue.filter((q) => q.wait > 0);
    const hold = lerp(3.6, 0.55, num(o.ring, 0.5) ** 0.8) * fade; let any = false, first = row.length, end = -1;
    row.forEach((m, i) => { if (!m.live) return; let most = 0; for (let n = 0; n < N; n++) { const a = m.w[n] * dt, c = Math.cos(a), z = Math.sin(a), e = Math.exp(-dt * hold * lerp(0.75, 1.5, m.t) * (1 + 0.07 * (n + 1) ** 2)), A = m.a[n], B = m.b[n]; m.a[n] = (A * c - B * z) * e; m.b[n] = (A * z + B * c) * e; most += Math.abs(m.a[n]) + Math.abs(m.b[n]); } m.glow *= Math.exp(-dt * 2.6); if (most < 0.16) { m.live = false; m.glow = 0; m.a.fill(0); m.b.fill(0); } else any = true; const at = i * (N + 1) * 4; state[at + 3] = m.glow; for (let n = 0; n < N; n++) { state[at + (n + 1) * 4] = m.a[n]; state[at + (n + 1) * 4 + 1] = m.b[n]; } first = Math.min(first, i); end = Math.max(end, i); });
    if (end >= first) { tie(1, T.state); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, first, N + 1, end - first + 1, gl.RGBA, gl.FLOAT, state.subarray(first * (N + 1) * 4, (end + 1) * (N + 1) * 4)); } draw(); if (any || queue.length) wake(); else fade = 1;
  }
  const wake = () => { if (!raf && begun && !dead && gl) { if (performance.now() - last > 60) last = performance.now() - 16; raf = requestAnimationFrame(frame); } };
  const force = () => lerp(0, 17, num(o.swing, 0.55));
  function sweep(at, high, from = 0, gap = 0.007) { row.forEach((m, i) => queue.push({ i, at: at + (i / row.length - 0.5) * 0.12, high: high * (i % 2 ? 1 : -1), wait: Math.abs(i - from) * gap })); wake(); }
  function begin(still) { queue = []; if (!lay()) return; begun = true; for (const m of row) { m.live = false; m.glow = 0; m.a.fill(0); m.b.fill(0); } draw(); if (still || calm()) return; fade = 2.3; sweep(0.7, force() * 0.62); }

  const where = (e) => { const r = root.getBoundingClientRect(); return [((e.clientX - r.left) / (r.width || 1)) * W, ((e.clientY - r.top) / (r.height || 1)) * H]; };
  on(root, 'pointermove', (e) => { if (!begun || !gl || calm()) return; const [x, y] = where(e), now = performance.now(); if (hand.in && now - hand.t < 500) { const a = Math.min(y, hand.y), b = Math.max(y, hand.y), up = y > hand.y ? 1 : -1, speed = clamp((b - a) / Math.max(now - hand.t, 4) / s, 0, 2.4), high = up * force() * clamp(0.42 + speed * 0.5, 0, 1.15); let hit = false; row.forEach((m, i) => { if (m.y > a && m.y <= b) { fade = 1; pluck(i, lerp(hand.x, x, (m.y - hand.y) / (y - hand.y || 1)) / W, high); hit = true; } }); if (hit) wake(); } hand.x = x; hand.y = y; hand.t = now; hand.in = true; });
  on(root, 'pointerleave', () => { hand.in = false; }); on(root, 'click', (e) => { if (!begun || !gl || calm() || e.target.closest?.('a,button,input')) return; const [x, y] = where(e); let near = 0; row.forEach((m, i) => { if (Math.abs(m.y - y) < Math.abs(row[near].y - y)) near = i; }); fade = 1; queue = []; sweep(x / W, force(), near, 0.011); });
  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && gl && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H) && lay()) draw(); }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  dye(); try { if (!setup()) root.classList.add('is-flat'); } catch { gl = null; root.classList.add('is-flat'); } on(canvas, 'webglcontextlost', () => { gl = null; root.classList.add('is-flat'); }); size.observe(root); sight.observe(root);

  return {
    update(more) { const was = o; o = { ...o, ...more }; dye(); if (!begun || !gl) return; if (was.thick !== o.thick) string_(); under(); draw(); if (was.swing !== o.swing || was.ring !== o.ring) { fade = 1; queue = []; sweep(0.7, force() * 0.8); } },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); if (gl) { for (const k of ['base', 'state']) if (T[k]) gl.deleteTexture(T[k]); gl.deleteFramebuffer(T.box); gl.deleteBuffer(T.list); gl.deleteVertexArray(T.none); gl.deleteVertexArray(T.many); for (const k in P) gl.deleteProgram(P[k].g); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.replaceWith(canvas.cloneNode(false)); root.classList.remove('is-flat'); },
  };
}
