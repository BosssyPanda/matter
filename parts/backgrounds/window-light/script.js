// Late sun through a window and a tree, on hand-troweled plaster. The plaster is drawn once into a texture (its slopes and its cloudiness);
// every frame only the light is worked out: the window, a near and a middle layer of leaves, the crown far away that throws round pictures of the sun, and the wind.

const COMMON = `#version 300 es
precision highp float;
float hash1(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
vec2 hash2(vec2 p) { return vec2(hash1(p), hash1(p + 19.19)); }
vec3 hash3(vec2 p) { return vec3(hash1(p), hash1(p + 19.19), hash1(p + 47.77)); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash1(i), hash1(i + vec2(1, 0)), f.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), f.x), f.y); }
uniform vec2 px; uniform float res;
out vec4 o;`;
const VERTEX = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

// ---- the plaster: broad trowel swipes laid over each other, three sizes, each tilted, with a soft ridge where the trowel lifted and faint streaks along its stroke.
const PLASTER = `${COMMON}
vec2 swipes(vec2 p, float S, float seed) {
  vec2 ig = floor(p / S); float hs = 0., ts = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = ig + vec2(i, j);
    vec3 r = hash3(c + seed * 13.7), r2 = hash3(c * 1.73 + seed * 31.1);
    vec2 ctr = (c + .15 + .7 * r.xy) * S;
    float ang = -.42 + (r.z - .5) * 1.5, a = S * (.52 + .42 * r2.x), b = S * (.15 + .13 * r2.y);
    vec2 d = p - ctr; float cs = cos(ang), sn = sin(ang);
    vec2 l = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
    l.y -= (r2.z - .5) * .6 * l.x * l.x / a;
    float rr = length(l / vec2(a, b));
    float m = 1. - smoothstep(.5, 1., rr);
    if (m <= 0.) continue;
    float z = hash1(c + seed * 5.3);
    float ridge = exp(-pow((rr - .72) / .25, 2.)) * mix(.5, 1., smoothstep(-.35, .35, l.y / b));
    float streak = vnoise(vec2(l.x / (a * 1.3), l.y / (b * .3)) + r.xy * 40.) - .5;
    float hh = z * .9 + (l.y / b) * (r2.x - .5) * .9 + (l.x / a) * (r.x - .5) * .5 - rr * rr * .3 + ridge * .22 + streak * .035;
    hs += m * (hh - .3); ts += m * (hash1(c + seed * 9.1) - .5);
  }
  return vec2(hs, ts);
}
float height(vec2 p) {
  float h = 6. * swipes(p, 400., 1.).x + 3. * swipes(p, 215., 2.).x + .8 * swipes(p, 118., 3.).x;
  h += .3 * vnoise(p / 7.) + .1 * vnoise(p / 2.7);
  vec2 g = floor(p / 29.); vec3 r = hash3(g + 3.3);                                    // a rare small hollow where an air bubble burst
  vec2 d = p - (g + .2 + .6 * r.yz) * 29.;
  if (r.x > .92) h -= .9 * exp(-dot(d, d) / (2. + 6. * r.y));
  return h;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, px.y - gl_FragCoord.y) / res; float e = 2.;
  float hx = (height(p + vec2(e, 0.)) - height(p - vec2(e, 0.))) / (2. * e), hy = (height(p + vec2(0., e)) - height(p - vec2(0., e))) / (2. * e);
  float tone = .5 + .5 * (vnoise(p / 380.) - .5) + .3 * (vnoise(p / 95. + 9.) - .5) + .1 * (vnoise(p / 31.) - .5) + .4 * swipes(p, 400., 1.).y + .3 * swipes(p, 215., 2.).y;
  o = vec4(vec2(hx, hy) * 3. + .5, clamp(tone, 0., 1.), 1.);
}`;

// ---- the light. Real light, not a mixture of two colours: the wall's own colour times (sky light everywhere + sun where nothing stands in its way).
const LIGHT = `${COMMON}
uniform sampler2D plaster;
uniform float T, relief, quiet, leaves;
uniform vec3 wall, sun, sky;     // linear light
uniform vec4 geo;                // lean of the posts, fall of the rails, pane width, pane height (css px)
uniform vec2 shift;              // where the window falls on the wall (css px)
uniform vec4 gusts[4];           // start, strength, length in seconds, where it starts (0 left edge, 1 right edge, or where the click was)

vec2 wind(float x, float width, float lag, float seed) {
  vec2 r = vec2(0.);
  for (int i = 0; i < 4; i++) {
    vec4 g = gusts[i]; if (g.y == 0.) continue;
    float fx = x / width, travel = abs(fx - g.w) * .5, dirn = fx >= g.w ? 1. : -1.;
    float ph = (T - g.x - travel - lag) / g.z; if (ph <= 0. || ph >= 1.) continue;
    float env = smoothstep(0., .05, ph) * pow(1. - ph, 2.);
    r += g.y * env * vec2(dirn, sin(ph * g.z * 7.5 + seed * 6.28));
  }
  return r;
}
float fbm(vec2 p) { return .5 * vnoise(p) + .27 * vnoise(p * 2.03 + 7.) + .15 * vnoise(p * 4.1 + 3.) + .08 * vnoise(p * 8.3); }

// How much a leaf covers: narrow, pointed, on a short stem. sg is how soft the edge is.
float leaf(vec2 l, float L, float W, float sg) {
  float t = l.x / L, tc = clamp(t, 0., 1.);
  float hw = W * 2.95 * pow(tc, .62) * pow(1. - tc, .9);
  float e = max(max(-l.x, l.x - L), 0.), d = e > 0. ? length(vec2(e, max(abs(l.y) - hw, 0.))) : abs(l.y) - hw;
  float body = 1. - smoothstep(-sg, sg, d);
  return body * (1. - .13 * smoothstep(sg * .4 + .8, 0., abs(l.y)) * step(sg, 3.5));   // the midrib of a near leaf lets a little light through
}
// One layer of the tree: twigs lie in cells, each carries leaves on both sides that get smaller towards its tip.
float twigs(vec2 p, float width, float C, float L, float W, float sg, float seed, float dens, float lag, float swing) {
  float cov = 0.; vec2 ig = floor(p / C);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = ig + vec2(i, j); vec3 h = hash3(c + seed * 7.13); float h4 = hash1(c * 1.31 + seed * 3.7);
    vec2 o0 = (c + .1 + .8 * h.xy) * C;
    float thick = smoothstep(.30, .62, fbm(o0 / (C * 3.1) + seed * 5.) + (dens - .5) * .55);
    if (h.z > thick) continue;
    vec2 w = wind(o0.x, width, lag + h4 * .12, h.x) * swing;
    float a = 2.5 + (h4 - .5) * 1.5 + w.x * .16 + w.y * .09, cs = cos(a), sn = sin(a);
    vec2 d = p - o0 - vec2(w.x * C * .07, abs(w.y) * C * .03), l = vec2(cs * d.x + sn * d.y, -sn * d.x + cs * d.y);
    float Lt = C * .8; if (l.x < -L * .3 || l.x > Lt + L || abs(l.y) > L + sg + C * .12) continue;
    l.y -= (h.x - .5) * .5 * l.x * l.x / Lt;
    float on = step(0., l.x) * step(l.x, Lt);
    cov = max(cov, on * (1. - smoothstep(-sg, sg, abs(l.y) - mix(1.5, .5, l.x / Lt) - sg * .15)) * .9);
    float sp = L * .4, n0 = floor(l.x / sp);
    for (int k = -2; k <= 0; k++) for (int m = 0; m < 2; m++) {
      float sd = m == 0 ? 1. : -1., n = n0 + float(k), r = hash1(vec2(n * 3.1 + sd, h.x * 91. + seed)), ax = (n + (m == 0 ? .2 : .7) + (r - .5) * .55) * sp; if (ax < 0. || ax > Lt || r > .93) continue;
      float tip = smoothstep(-.12, .2, ax / Lt) * (1. - .55 * ax / Lt);
      float an = sd * (.42 + .75 * fract(r * 7.3)) + w.y * (.18 + .3 * r) + w.x * .1; float ca = cos(an), sa = sin(an);
      vec2 q = l - vec2(ax, 0.); q = vec2(ca * q.x + sa * q.y, -sa * q.x + ca * q.y);
      float turn = .45 + .55 * abs(cos(r * 9. + w.y * 1.6));        // leaves turn their edge to the sun: some look narrow
      cov = 1. - (1. - cov) * (1. - leaf(q, L * tip * (.75 + .4 * r), W * tip * turn, sg));
    }
  }
  return cov;
}
// The crown of the tree, far from the wall: each gap between its leaves throws a soft round picture of the sun.
float crown(vec2 p, float width, float c, float seed, float dens) {
  vec2 w = wind(p.x, width, .2, .2); p += vec2(w.x * c * .5, w.y * c * .22);
  float cloud = smoothstep(.36, .6, fbm(p / (c * 9.) + seed) + (dens - .5) * .5);
  if (cloud <= 0.) return 0.;
  vec2 g = p / c, ig = floor(g); float s = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 k = ig + vec2(i, j); vec3 h = hash3(k + seed); if (h.z < .42) continue;
    vec2 d = (g - (k + h.xy)) * vec2(.82, 1.); float r = .3 + .42 * hash1(k * 1.7 + seed);
    s += smoothstep(r + .2, r - .2, length(d)) * (.45 + .55 * h.z);
  }
  return cloud * (1. - min(1., .07 + s));
}
void main() {
  vec2 fc = gl_FragCoord.xy, css = px / res, p = vec2(fc.x, px.y - fc.y) / res;
  float u = geo.z, k = u / 340., lv = leaves / 100.;

  // the window. Its picture lies askew on the wall and gets softer to the right, where the sun has come further.
  vec2 w = p + 1.1 * k * vec2(sin(p.y * .013 + 1.7) + .5 * sin(p.y * .037), sin(p.x * .017 + .3) + .5 * sin(p.x * .031));
  float from = quiet < 0. ? css.x * .405 + css.y * .5 * geo.x : quiet > 0. ? css.x * .6 : css.x * .5;   // the words' side stays in shade down to the lower edge
  vec2 q = vec2(w.x - from + (w.y - css.y * .5) * geo.x, w.y - (w.x - from) * geo.y) + shift;
  float far = clamp((quiet > 0. ? -q.x : q.x) / css.x + (quiet == 0. ? .5 : 0.), 0., 1.);
  float sg = (1.6 + 13. * far * far) * k + .6, bar = u * .072, post = bar * 1.9;
  float cols = quiet == 0. ? 99. : 4., rows = 3., gap = geo.w * .55, span = rows * geo.w + post, period = span + gap;
  if (quiet > 0.) q.x = -q.x;
  float y = mod(q.y, period); // window under window, a strip of wall between them
  vec2 cell = vec2(q.x - floor(q.x / u) * u, y - floor(y / geo.w) * geo.w);
  vec2 pane = vec2(floor(q.x / u), floor(q.y / period) * rows + floor(y / geo.w));
  float inX = quiet == 0. ? 1. : smoothstep(-sg, sg, q.x - post * .5) * smoothstep(-sg, sg, cols * u - q.x), inY = smoothstep(-sg, sg, y - post * .5) * smoothstep(-sg, sg, span - post * .6 - y);
  float dx = min(cell.x, u - cell.x) - bar * .5, dy = min(cell.y, geo.w - cell.y) - bar * .5;
  float win = inX * inY * smoothstep(-sg, sg, dx) * smoothstep(-sg, sg, dy);
  float glow = smoothstep(-u * .55, u * .3, min(min(quiet == 0. ? 1e4 : q.x, y), span - y));   // near the picture of the window the wall lights itself

  // the tree outside
  float tree = 0., spots = 0.;
  if (win > .003 && lv > 0.) {
    spots = crown(p + vec2(91., 40.), css.x, 34. * k, 3.7, .30 + .5 * lv);
    float cM = twigs(p + vec2(-411., 97.), css.x, u * .62, 62. * k, 9.5 * k, 6.5 * k + 5. * far * k, 2., .16 + .62 * lv, .1, .8);
    float cN = twigs(p + vec2(37., 211.), css.x, u * .98, 104. * k, 14. * k, 1.5 * k + 1.8 * far * k + .5, 1., .02 + .66 * lv, 0., 1.);
    tree = 1. - (1. - cM * .9) * (1. - cN * .97);
  }
  float S = win * (1. - tree) * (1. - spots * .86);

  vec4 pl = texture(plaster, fc / px); vec2 sl = (pl.xy - .5) / 3.;
  float face = (sl.x * 1.25 + sl.y) * 1.3 * relief;                        // how much a bit of plaster faces the low sun
  float sand = hash1(fc) + hash1(fc * 1.37 + 5.) - 1.;
  vec3 alb = wall * (1. + (pl.z - .5) * .34 + sand * .035);
  float fall = 1.12 - .5 * smoothstep(.2, 1.25, length((p / css - vec2(quiet > 0. ? .25 : .75, .35)) * vec2(1., .85)));
  vec3 light = sky * fall * (1. + face * .5) + sun * wall * .075 * glow + sun * S * max(0., 1. + face * 1.55 + pow(max(face, 0.), 2.) * 2.);
  vec3 c = 1. - exp(-1.3 * alb * light);
  c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
  o = vec4(c + (hash1(fc + 7.7) - .5) / 255., 1.);
}`;

// ---- the hours. sun and sky are linear light; A is the lean of the posts, B how steeply the rails fall, S pane height against width, X where the window falls.
const STOPS = [
  { t: 0,  sun: [1.5, 1.08, .98],  sky: [.23, .285, .4],  A: .3,  B: .12, S: 1.32, X: .5 },
  { t: .3, sun: [2.0, 1.72, 1.36], sky: [.25, .27, .325], A: .2,  B: .2,  S: 1.2,  X: .2 },
  { t: .6, sun: [2.2, 1.36, .68],  sky: [.23, .22, .275], A: .14, B: .3,  S: 1.06, X: 0 },
  { t: 1,  sun: [2.3, .82, .3],    sky: [.2, .15, .225],  A: .06, B: .42, S: .92,  X: -.35 },
];
const smooth = (x) => x * x * (3 - 2 * x);
function stopsAt(t) {
  let i = 0; while (i < STOPS.length - 2 && t > STOPS[i + 1].t) i++;
  const a = STOPS[i], b = STOPS[i + 1], f = smooth(Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))));
  const m = (x, y) => x + (y - x) * f, v = (x, y) => x.map((n, j) => m(n, y[j]));
  return { sun: v(a.sun, b.sun), sky: v(a.sky, b.sky), A: m(a.A, b.A), B: m(a.B, b.B), S: m(a.S, b.S), X: m(a.X, b.X) };
}
function palette(hex, hour) {
  const s = stopsAt(hour); let wall = [1, 3, 5].map((i) => parseInt(String(hex).slice(i, i + 2), 16) / 255).map((x) => (x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4));
  const lum = .2126 * wall[0] + .7152 * wall[1] + .0722 * wall[2], up = Math.min(3.4, Math.max(1, (.2 / Math.max(lum, .012)) ** .55));   // on a dark wall the sun still has to show
  const pale = smooth(Math.min(1, Math.max(0, (lum - .42) / .4)));                                                                     // on a white wall the shade stays light
  wall = wall.map((v) => v * .96 + .012);
  return { wall, sun: s.sun.map((v) => v * up), sky: s.sky.map((v) => v * (1 + .55 * pale) * (1 + (up - 1) * .5)), s };
}

const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const RES = 1;                    // one point of light per css pixel: the near leaves are sharp
const MAX_PIXELS = 1.5e6;

export function mount(root, options = {}) {
  let o = { wall: '#ebb48c', hour: 60, pane: 340, leaves: 60, wind: 50, relief: 60, quiet: 'left', ...options };
  const canvas = root.querySelector('.mt-window-light__light');
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) return { update() {}, destroy() {}, replay() {} };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const build = (fragment) => {
    const program = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); }
    gl.bindAttribLocation(program, 0, 'p'); gl.linkProgram(program);
    const at = {}; return { program, at: (n) => (at[n] ??= gl.getUniformLocation(program, n)) };
  };
  const bake = build(PLASTER), light = build(LIGHT);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const plaster = gl.createTexture(); const target = gl.createFramebuffer();

  let res = RES, frame = 0, last = 0, T = 30, seen = true, timer = 0, hourNow = Number(o.hour), gusts = [], ready = false, trail = null, lastGust = -9;
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };   // gusts come at times nobody can count, but the same way every visit

  function fit() {
    const r = boxOf(root); let s = RES; const area = r.width * r.height * s * s; if (area > MAX_PIXELS) s *= Math.sqrt(MAX_PIXELS / area);
    res = s; canvas.width = Math.max(2, Math.round(r.width * s)); canvas.height = Math.max(2, Math.round(r.height * s));
    gl.bindTexture(gl.TEXTURE_2D, plaster);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, plaster, 0);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(bake.program);
    gl.uniform2f(bake.at('px'), canvas.width, canvas.height); gl.uniform1f(bake.at('res'), res);
    gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); ready = true; draw();
  }
  function draw() {
    if (!ready) return;
    const pal = palette(o.wall, hourNow / 100), s = pal.s, pw = Number(o.pane), ph = pw * s.S;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(light.program);
    const u = (n) => light.at(n);
    gl.uniform2f(u('px'), canvas.width, canvas.height); gl.uniform1f(u('res'), res); gl.uniform1f(u('T'), T);
    gl.uniform1f(u('relief'), o.relief / 60 * 1.5); gl.uniform1f(u('quiet'), o.quiet === 'right' ? 1 : o.quiet === 'none' ? 0 : -1); gl.uniform1f(u('leaves'), o.leaves);
    gl.uniform3fv(u('wall'), pal.wall); gl.uniform3fv(u('sun'), pal.sun); gl.uniform3fv(u('sky'), pal.sky);
    gl.uniform4f(u('geo'), s.A, s.B, pw, ph); gl.uniform2f(u('shift'), s.X * pw * .5, ph * (.42 - (hourNow / 100 - .6) * .8));
    const g = new Float32Array(16); gusts.forEach((q, i) => g.set([q.t0, q.amp, q.dur, q.dir], i * 4)); gl.uniform4fv(u('gusts'), g);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, plaster); gl.uniform1i(u('plaster'), 0);
    gl.bindVertexArray(vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const busy = () => gusts.some((q) => T < q.t0 + q.dur + 1.6) || Math.abs(hourNow - Number(o.hour)) > .02;
  function tick(t) {
    const dt = Math.min(.05, (t - last) / 1000); last = t; T += dt;
    hourNow += (Number(o.hour) - hourNow) * (1 - Math.exp(-dt * 9)); if (Math.abs(hourNow - Number(o.hour)) < .02) hourNow = Number(o.hour);
    gusts = gusts.filter((q) => T < q.t0 + q.dur + 1.6); draw();
    frame = 0; if (seen && !calm.matches && busy()) { frame = requestAnimationFrame(tick); } else schedule();
  }
  const run = () => { if (calm.matches || !seen) { draw(); return; } if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  function gust(strength, origin) {
    if (calm.matches || strength <= 0) return;
    const v = { t0: T, amp: strength, dur: 3.1 + rand() * 1.6, dir: origin }; if (gusts.length >= 4) gusts.shift(); gusts.push(v); lastGust = T; clearTimeout(timer); timer = 0; run();
  }
  // Between gusts the tree is still, nothing is drawn, and a timer waits for the next one.
  function schedule() {
    clearTimeout(timer); timer = 0; if (calm.matches || !seen || o.wind <= 0) return;
    const wait = (3200 + rand() * 7800) / (.4 + o.wind / 80);
    timer = setTimeout(() => { timer = 0; gust((.35 + rand() * .65) * (o.wind / 60), rand() < .75 ? 0 : 1); }, wait);
  }
  const touch = (e, strength) => { const r = boxOf(root); const b = root.getBoundingClientRect(); const x = (e.clientX - b.x) / (b.width || 1); gust(strength, Math.min(1, Math.max(0, x))); void r; };
  root.addEventListener('pointerdown', (e) => touch(e, 1.25 * Math.max(.5, o.wind / 60)), { signal: off.signal });
  root.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    if (!trail) { trail = [e.clientX, e.clientY, performance.now()]; return; }
    const dx = e.clientX - trail[0], dy = e.clientY - trail[1], dt = Math.max(1, performance.now() - trail[2]);
    if (Math.hypot(dx, dy) > 200 && T - lastGust > .9 && Math.hypot(dx, dy) / dt > .9) { trail = [e.clientX, e.clientY, performance.now()]; gust(.3 * Math.max(.5, o.wind / 60), (e.clientX - root.getBoundingClientRect().x) / (root.offsetWidth || 1)); } else if (Math.hypot(dx, dy) > 200) trail = [e.clientX, e.clientY, performance.now()];
  }, { signal: off.signal });
  calm.addEventListener('change', () => { clearTimeout(timer); timer = 0; run(); schedule(); }, { signal: off.signal });
  const size = new ResizeObserver(fit); size.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { run(); if (!frame) schedule(); } else { clearTimeout(timer); timer = 0; } }); sight.observe(root);
  fit();
  if (!calm.matches) timer = setTimeout(() => { timer = 0; gust(.6 * (o.wind / 60), 0); }, 1500);   // a first breath, so the tree is seen to be a tree
  return {
    update(more) { o = { ...o, ...more }; if (!calm.matches && !frame) { if (Math.abs(hourNow - Number(o.hour)) > .02) run(); else draw(); } else if (calm.matches) { hourNow = Number(o.hour); draw(); } if (!timer && !frame) schedule(); },
    replay() { gust(1.2, 0); },
    destroy() { off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); frame = 0; clearTimeout(timer); timer = 0; seen = false; gl.getExtension('WEBGL_lose_context')?.loseContext(); const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh); },
  };
}
