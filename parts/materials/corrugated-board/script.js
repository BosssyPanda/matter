// Packing cardboard, lit from the left: the ridges of the wave show through the face, the print sits a little uneven on them, and the strip rolls up as it tears. Two pictures are lit once (shut and torn open); only the roll of paper between them is drawn anew while it moves.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float;
out vec4 o; uniform vec4 size, strip; uniform vec3 board, black, red, under; // size: width, height, dots per px, scale. strip: upper line, lower line, length of a wave, its height
const vec3 L = vec3(-.602, -.381, .702), PALE = vec3(.93, .80, .60);
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
float wave(float x) { return cos(x * 6.28319 / strip.z); }
float bridge(float x) { float c = fract(x / (13. * size.w)); return smoothstep(.56, .74, c) * (1. - smoothstep(.90, 1., c)); } // between two cuts of the perforation the paper has to tear
float face_(float x, float n) { return (lump(vec2(x / (5. * size.w), n)) - .5) * 2.4 * size.w + bridge(x) * 1.6 * size.w; }
float torn_(float x, float n) { return face_(x, n) + size.w * (1.4 + bridge(x) * (1.5 + 7. * lump(vec2(x / (1.7 * size.w), n + 6.))) + 4. * lump(vec2(x / (19. * size.w), n + 3.)) * lump(vec2(x / (2.6 * size.w), n + 8.))); }
vec3 out_(vec3 e) { e = max(e, vec3(0.)); return mix(e * 12.92, 1.055 * pow(max(e, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, e)); }
`;
const BAKE = `${HEAD}
uniform sampler2D ink; uniform float torn, foot;
float fibre(vec2 p) { float f = 0.; for (float i = 0.; i < 4.; i++) { float a = i * 1.57 + .5, c = cos(a), s = sin(a); vec2 b = p + (vec2(lump(p * .03 + i * 5.), lump(p * .03 + i * 5. + 40.)) - .5) * 22., q = vec2(b.x * c - b.y * s, b.x * s + b.y * c); f += smoothstep(.70, 1., lump(vec2(q.x * .13, q.y * .80) + i * 31.)) * smoothstep(.45, .85, lump(q * vec2(.045, .10) + i * 7.)); } return f; }
float skin(vec2 p) { return size.w * (.62 * (.5 + .5 * wave(p.x)) + .16 * lump(p * .05) + .15 * lump(p * .75) + .09 * lump(p * 1.6)) + .10 * fibre(p); }
vec3 kraft(vec2 p) { float f = fibre(p + 300.), g = lump(p * vec2(.7, 1.3) + 90.); return board * (1. + (f - .06) * .15 + (g - .5) * .12 + (lump(p * .16) - .5) * .07 + (lump(p * .035) - .5) * .10 - .30 * smoothstep(.90, .97, lump(p * vec2(.22, .9) + 700.)) * smoothstep(.4, .7, lump(p * .05 + 11.))); }
vec4 inkAt(vec2 p, float l) { return textureLod(ink, p / size.xy, l); }
vec3 face(vec2 p) {
  float u = size.w, e = .7, h = skin(p); vec3 n = normalize(vec3(h - skin(p + vec2(e, 0.)), h - skin(p + vec2(0., e)), e)); vec3 c = kraft(p); vec4 k = inkAt(p, 0.); float crest = .5 + .5 * wave(p.x), spots = lump(p * .55 + 50.) * .6 + lump(p * 1.7) * .4;
  // the press squeezes the ink to the rim of a letter and prints harder on the ridges
  float soft = inkAt(p, 3.).r, rim = 1. - smoothstep(.55, .92, soft), lay = mix(.945, .995, crest) * (.975 + .025 * rim) * (1. - .16 * smoothstep(.72, .88, spots)); c = mix(c, black * (1. + .3 * fibre(p)), k.r * lay); c = mix(c, red * (.92 + .16 * lump(p * .3)), k.g * lay);
  float day = max(dot(n, L), 0.) / .702; return c * (.40 + .60 * day);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y) / size.z; float u = size.w, P = strip.z, A = strip.w; vec3 c;
  float up = strip.x + torn_(p.x, 11.), lo = strip.y - torn_(p.x, 47.), upF = strip.x + face_(p.x, 11.), loF = strip.y - face_(p.x, 47.);
  if (torn > .5 && p.y > upF && p.y < loF) {
    if (p.y < up || p.y > lo) { // where the liner tore: soft pale paper, thinner towards the edge
      bool top = p.y < up; float t = top ? (p.y - upF) / max(up - upF, .01) : (loF - p.y) / max(loF - lo, .01); c = mix(board, PALE, .50) * (.86 + .30 * lump(p * 1.1) + .16 * fibre(p + 60.)); c *= top ? mix(1., .74, t) : mix(1., 1.20, t);
    } else { // the bare wave
      float z = A * wave(p.x), w = 6.28319 / P, slope = -A * w * sin(p.x * w), lit = 1.; for (float i = 1.; i < 15.; i++) { float d = i * P * .055, over = A * wave(p.x - d) - (z + d * 1.166); lit = min(lit, 1. - smoothstep(-.8 * u, 1.1 * u, over)); }
      float gap = A + 1.8 * u - z, s = 1.1 * u + .10 * gap; lit *= smoothstep(-s, s, p.y - gap * .543 - (strip.x + torn_(p.x - gap * .857, 11.)));
      float f = fibre(p + 500.); vec3 n = normalize(vec3(-slope + (lump(p * vec2(.9, 1.4)) - .5) * .18, (lump(p * vec2(1.3, .8) + 9.) - .5) * .18, 1.)); float word = inkAt(p, 0.).b; c = mix(under, dot(under, vec3(.21, .72, .07)) > .30 ? black : vec3(.90, .81, .66), smoothstep(.35, .65, word)) * (.93 + .14 * lump(p * .8) + .12 * f);
      // where the glue held better than the paper, some of the liner stays on the ridge
      float id = floor(p.x / P + .5), left_ = smoothstep(.90, .955, wave(p.x) + (lump(p * .5) - .5) * .09) * smoothstep(.56, .64, lump(vec2(id * 13.7, p.y / (13. * u))) + (lump(p * vec2(.3, .6)) - .5) * .22); c = mix(c, mix(board, PALE, .45) * (.85 + .3 * lump(p * 1.3)), left_ * .92);
      float ao = mix(.46, 1., .5 + .5 * wave(p.x)) * (1. - .34 * exp(-max(p.y - up, 0.) / (7. * u))) * (1. - .22 * exp(-max(lo - p.y, 0.) / (6. * u))); c *= .40 * ao + .66 * lit * max(dot(n, L), 0.) / .702;
    }
  } else {
    c = face(p);
    if (torn < .5) for (float i = 0.; i < 2.; i++) { float y = p.y - (i < .5 ? strip.x : strip.y), k = fract(p.x / (13. * u)), in_ = smoothstep(.02, .10, k) * (1. - smoothstep(.50, .58, k)); c *= 1. - .78 * in_ * smoothstep(1.7 * u, .6 * u, abs(y)); c *= 1. + .22 * in_ * smoothstep(1.5 * u, .4 * u, abs(y - 2.2 * u)); }
    else { c *= 1. - .16 * exp(-max(p.y - loF, 0.) / (3. * u)) * step(loF, p.y); }
  }
  float e = p.y - (size.y - foot); if (e > 0.) { // the cut edge: liner, wave, liner
    float t = e / foot, k = .13, mid = mix(k + .03, 1. - k - .03, .5 - .5 * wave(p.x)), run = .5 * (1. - 2. * k - .06) * 6.28319 / P * sin(p.x * 6.28319 / P) * foot, d = abs(t - mid) / sqrt(1. + run * run), th = .062; float grain = .84 + .26 * lump(p * vec2(1.2, 1.7)) + .12 * lump(p * vec2(.4, 3.)); float px = 1. / foot;
    float sheet = max(smoothstep(k + px, k - px * .2, t), smoothstep(1. - k - px, 1. - k + px * .2, t)), web = smoothstep(th + px, th - px * .2, d); vec3 hole = board * mix(.050, .17, smoothstep(.05, .30, d) * 0. + smoothstep(.0, 1., 1. - t) * .6) * (.8 + .4 * lump(p * .3)); vec3 cut = mix(board, PALE, .26) * grain * .80; c = mix(hole, cut, max(sheet, web)); c = mix(c, c * .55, smoothstep(px * 2.2, 0., abs(t - k)) * .5 * (1. - web)); c *= mix(1.22, 1., smoothstep(0., .06, t)) * mix(1., .78, smoothstep(.55, 1., t));
  }
  vec2 far = (p - vec2(size.x * .20, -size.y * .10)) / max(size.x, size.y * 1.4); c *= mix(1.16, .80, smoothstep(.0, .95, length(far))); o = vec4(out_(c) + (rnd(gl_FragCoord.xy) - .5) / 255., 1.);
}`;
const SHOW = `${HEAD}
uniform sampler2D shut, open_; uniform vec2 roll; // where it touches the board, its radius
void main() {
  vec2 uv = gl_FragCoord.xy / (size.xy * size.z), p = vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y) / size.z; float u = size.w, f = roll.x, R = roll.y, x = p.x - f, y0 = strip.x, y1 = strip.y; vec3 c = (p.x < f ? texture(open_, uv) : texture(shut, uv)).rgb;
  float in_ = smoothstep(-R * .8, R * .5, p.y - y0) * smoothstep(-R * .8, R * .5, y1 - p.y);
  if (p.x >= f || p.y < y0 || p.y > y1) { // the shadow of the roll on the board: how close does the way to the sun come to its axis
    vec2 way = vec2(-.651, .759); float d = abs(-x * way.y - R * way.x), t = (-x * way.x + R * way.y) / .925, y = p.y - .381 * t, s = .9 * u + .11 * t; float hit = smoothstep(R + s, R - s, d) * smoothstep(-s, s, y - y0) * smoothstep(-s, s, y1 - y) * step(0., t); c *= mix(1., .47, hit);
  }
  c *= 1. - .42 * in_ * exp(-max(abs(x) / R - 1., 0.) * (x > 0. ? 1.7 : 2.6));
  if (abs(x) < R) {
    float a = 3.14159 + asin(x / R), m = f - R * a, k = clamp(x / R, -1., 1.);
    for (float i = 1.; i >= 0.; i--) { // the layer below looks out where its torn edge is longer
      float q = m - i * 6.28319 * R, top = y0 + 2.5 * u + (lump(vec2(q / (3.6 * u), 21.)) - .5) * 5. * u - bridge(q) * 4. * u, low = y1 - 2.5 * u + (lump(vec2(q / (3.6 * u), 71.)) - .5) * 5. * u + bridge(q) * 4. * u, on = smoothstep(-.6, .6, p.y - top) * smoothstep(-.6, .6, low - p.y); if (on < .01) continue;
      float mid = abs(p.y - .5 * (y0 + y1)) / u, tape = smoothstep(5.6, 4.8, mid), rough = .15 * (1. - tape); vec3 n = normalize(vec3(k + .17 * sin(q * 6.28319 / strip.z) * (1. - tape) + (lump(vec2(q, p.y) * .9) - .5) * rough, (lump(vec2(q, p.y) * .8 + 5.) - .5) * rough, sqrt(max(1. - k * k, 0.)) + .04));
      float glue = smoothstep(.80, .95, wave(q)), id = floor(q / strip.z + .5), took = smoothstep(.62, .68, lump(vec2(id * 13.7, p.y / (13. * u))) + (lump(vec2(q, p.y) * .4) - .5) * .25); vec3 w = mix(board, PALE, .34) * (.88 + .20 * lump(vec2(q * .5, p.y * .9)) + .10 * lump(vec2(q, p.y) * 1.6)); w = mix(w, mix(w * .70, under * .9, took), glue * mix(.75, .92, took));
      w = mix(w, red, tape); float edge = min(p.y - top, low - p.y); w = mix(PALE, w, smoothstep(.4 * u, 2.6 * u, edge)); float day = max(dot(n, L), 0.) / .702; vec3 h = normalize(L + vec3(0., 0., 1.)); w = w * (.10 + .24 * n.z + .74 * day * smoothstep(-.12, .30, dot(n, L))) + tape * vec3(1., .9, .85) * pow(max(dot(n, h), 0.), 60.) * .42; w *= i > .5 ? .55 : 1.; c = mix(c, out_(w), on);
    }
  }
  o = vec4(c, 1.);
}`;

/** The most even way to set these words on n lines: the widest line as short as it can be. */
function even(words, n, wide) { if (n < 2) return [words.join(' ')]; let best = null, least = Infinity; for (let i = 1; i <= words.length - n + 1; i++) { const rows = [words.slice(0, i).join(' '), ...even(words.slice(i), n - 1, wide)], most = Math.max(...rows.map(wide)); if (most < least) { least = most; best = rows; } } return best; }
// Handling signs, drawn for this board on a field of 100 by 100.
const SIGNS = {
  up: (x) => { for (const c of [27, 73]) { x.moveTo(c, 4); x.lineTo(c + 23, 42); x.lineTo(c + 8, 42); x.lineTo(c + 8, 80); x.lineTo(c - 8, 80); x.lineTo(c - 8, 42); x.lineTo(c - 23, 42); x.closePath(); } x.rect(4, 87, 92, 10); },
  glass: (x) => { x.moveTo(20, 4); x.lineTo(50, 4); x.lineTo(43, 20); x.lineTo(56, 27); x.lineTo(47, 44); x.lineTo(63, 24); x.lineTo(51, 17); x.lineTo(58, 4); x.lineTo(80, 4); x.lineTo(76, 36); x.quadraticCurveTo(73, 58, 55, 61); x.lineTo(55, 87); x.lineTo(76, 87); x.lineTo(76, 97); x.lineTo(24, 97); x.lineTo(24, 87); x.lineTo(45, 87); x.lineTo(45, 61); x.quadraticCurveTo(27, 58, 24, 36); x.closePath(); },
  rain: (x) => { x.moveTo(4, 56); x.bezierCurveTo(6, 10, 94, 10, 96, 56); for (let i = 0; i < 4; i++) x.quadraticCurveTo(84.5 - i * 23, 44, 73 - i * 23, 56); x.closePath(); x.moveTo(45, 50); x.lineTo(55, 50); x.lineTo(55, 84); x.bezierCurveTo(55, 100, 29, 100, 29, 84); x.lineTo(38, 84); x.bezierCurveTo(38, 90, 45, 90, 45, 84); x.closePath(); for (const [a, b] of [[22, 2], [50, -4], [78, 2]]) { x.moveTo(a, b); x.lineTo(a + 8, b); x.lineTo(a + 3, b + 14); x.lineTo(a - 5, b + 14); x.closePath(); } },
};

export function mount(root, options = {}) {
  let o = { open: 36, signs: 'All three', ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, find = (c) => root.querySelector(`.mt-corrugated-board__${c}`);
  let canvas = find('board'), gl = null, W = 0, H = 0, u = 1, Z = 1, raf = 0, last = 0, dead = false, begun = false, front = 0, goal = 0, speed = 0, mode = '', opened = false, nudged = false, hold = null, S = {}; const title = find('title'), inside = find('inside'), button = find('strip'), say = find('say'), P = {}, T = {}, dyes = {};

  function dye() { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe); for (const [k, v, plain] of [['board', '--ground', '#b98a56'], ['black', '--black', '#1b1714'], ['under', '--under', '#1f49d8']]) { probe.style.color = `var(${v})`; x.fillStyle = plain; x.fillStyle = getComputedStyle(probe).color; x.fillRect(0, 0, 1, 1); dyes[k] = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((a) => { a /= 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4; }); } dyes.red = [0.62, 0.035, 0.018]; probe.remove(); }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) return false;
    for (const [k, s] of [['bake', BAKE], ['show', SHOW]]) { const g = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, s]]) { const q = gl.createShader(t); gl.shaderSource(q, x); gl.compileShader(q); gl.attachShader(g, q); gl.deleteShader(q); } gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || 'link'); const seen = {}; P[k] = { g, u: (n) => seen[n] ??= gl.getUniformLocation(g, n) }; } T.box = gl.createFramebuffer(); return true;
  }
  const tie = (at, t) => { gl.activeTexture(gl.TEXTURE0 + at); gl.bindTexture(gl.TEXTURE_2D, t); }, clear = (k) => { if (T[k]) gl.deleteTexture(T[k]); T[k] = gl.createTexture(); tie(0, T[k]); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); };

  // ---- where everything stands, and the printing plate for it
  function plate() {
    const c = document.createElement('canvas'), x = c.getContext('2d'), side = W > H * 1.25, m = Math.min(W, H) * 0.075; c.width = Math.round(W * Z); c.height = Math.round(H * Z); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.setTransform(Z, 0, 0, Z, 0, 0); x.globalCompositeOperation = 'lighter';
    const font = (s) => { x.font = `400 ${s}px "BBH Hegarty", sans-serif`; }; font(100); const cap = (x.measureText('H').actualBoundingBoxAscent || 70) / 100, wide = (l) => x.measureText(l).width / 100, room = W - 2 * m, foot = 29 * u, sign = o.signs === 'None' ? 0 : clamp(H * 0.115, 26, 92), tall = side ? H * 0.33 : H * 0.24;
    const words = (title?.textContent || '').trim().toUpperCase().slice(0, 60).split(/\s+/).filter(Boolean); let best = null; for (let n = 1; n <= Math.min(words.length, side ? 2 : 4); n++) { const rows = even(words, n, wide), s = Math.min(room / Math.max(...rows.map(wide)), (side ? H * 0.29 : H * 0.36) / (cap + (n - 1) * 0.86)); if (!best || s > best.s * 1.05) best = { rows, s }; }
    const high = best ? best.s * (cap + (best.rows.length - 1) * 0.86) : 0, gap = (H - foot - high - tall - sign) / (sign ? 4 : 3), y0 = gap + high + gap, y1 = y0 + tall; S = { y0, y1, foot, long: 24 * u, amp: 6.6 * u };
    if (best) { font(best.s); x.fillStyle = '#f00'; x.textAlign = side ? 'left' : 'left'; best.rows.forEach((l, i) => x.fillText(l, m - best.s * 0.03, gap + best.s * (cap + i * 0.86))); }
    if (sign) { const list = o.signs === 'This way up only' ? ['up'] : ['up', 'glass', 'rain'], y = y1 + gap * 0.92; x.fillStyle = '#f00'; list.forEach((k, i) => { x.save(); x.translate(W - m - sign - (list.length - 1 - i) * sign * 1.42, y); x.scale(sign / 100, sign / 100); x.beginPath(); SIGNS[k](x); x.fill(); x.restore(); }); }
    x.fillStyle = '#0f0'; const a = tall * 0.21, step = Math.max(a * 5, 60); const from = rest() + thick(rest()) * 2.9; for (let px = W - m - a; px - a > from; px -= step) { const py = (y0 + y1) / 2; x.beginPath(); x.moveTo(px + a, py); x.lineTo(px - a * 0.8, py - a * 1.05); x.lineTo(px - a * 0.8, py + a * 1.05); x.closePath(); x.fill(); }
    const under = (inside?.textContent || '').trim().slice(0, 40); if (under) { const s = Math.min(room * 0.98 / wideOf(x, under), tall * 0.62 / cap); font(s); x.fillStyle = '#00f'; x.textAlign = 'center'; x.fillText(under, W / 2, (y0 + y1) / 2 + s * cap / 2); }
    clear('ink'); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (button) { button.style.top = `${y0}px`; button.style.height = `${tall}px`; }
  }
  const wideOf = (x, l) => { x.font = '400 100px "BBH Hegarty", sans-serif'; return x.measureText(l).width / 100; };
  function lay() { const q = getComputedStyle(root), w = Math.round(parseFloat(q.width) || 0), h = Math.round(parseFloat(q.height) || 0); if (w < 20 || h < 20 || !gl) return false; const part = W ? front / W : 0; W = w; H = h; front = part * W; goal = goal > W * 1.01 ? end() : goal; u = clamp(Math.min(W / 1100, H / 520), 0.55, 1.6); Z = clamp(devicePixelRatio || 1, 1, 2); const a = Math.round(W * Z), b = Math.round(H * Z); if (canvas.width !== a || canvas.height !== b) { canvas.width = a; canvas.height = b; } plate(); bake(); return true; }
  function common(at) { gl.uniform4f(at('size'), W, H, canvas.width / W, u); gl.uniform4f(at('strip'), S.y0, S.y1, S.long, S.amp); for (const k of ['board', 'black', 'red', 'under']) gl.uniform3f(at(k), ...dyes[k]); }
  function bake() { const { g, u: at } = P.bake; gl.useProgram(g); common(at); gl.uniform1i(at('ink'), 0); gl.uniform1f(at('foot'), S.foot); for (const [k, v] of [['shut', 0], ['open', 1]]) { clear(k); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); for (const s of [gl.TEXTURE_MAG_FILTER, gl.TEXTURE_MIN_FILTER]) gl.texParameteri(gl.TEXTURE_2D, s, gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, T.box); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T[k], 0); gl.viewport(0, 0, canvas.width, canvas.height); tie(0, T.ink); gl.uniform1f(at('torn'), v); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
  const thick = (f) => Math.sqrt((13 * u) ** 2 + Math.max(f, 0) * 9 * u / Math.PI), end = () => W + thick(W) * 2.6, start = () => Math.max(36 * u, W * 0.03), rest = () => lerp(start(), W * 0.97, clamp(Number(o.open) || 0, 0, 100) / 100);
  function draw() { if (!gl || !W) return; const { g, u: at } = P.show; gl.useProgram(g); common(at); tie(0, T.shut); tie(1, T.open); gl.uniform1i(at('shut'), 0); gl.uniform1i(at('open_'), 1); gl.uniform2f(at('roll'), front, thick(front)); gl.viewport(0, 0, canvas.width, canvas.height); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  function tell(now) { opened = now; button?.setAttribute('aria-expanded', String(now)); if (say) say.textContent = now ? 'Put a new strip on' : 'Tear the strip'; if (inside) inside.hidden = !now; }

  // ---- tearing: it holds, gives, holds again
  function to(where, how) { goal = where; mode = how; if (calm()) { front = goal; mode = ''; draw(); return; } wake(); }
  function frame(now) {
    raf = 0; if (dead || !begun) return; const dt = clamp((now - last) / 1000, 0.001, 0.034); last = now; const grip = 0.22 + 1.56 * Math.sin((Math.PI * front) / (30 * u)) ** 2, was = front;
    if (mode === 'pull') { speed = Math.max(0, goal - front) * 13; front += Math.min(speed * grip, W * 4) * dt; }
    else if (mode === 'rip') { speed += (W * 1.5 - speed) * (1 - Math.exp(-dt * 5)); front += speed * grip * dt; if (front >= goal) { front = goal; mode = ''; } }
    else if (mode === 'ease') { front += clamp((goal - front) * 4.6, 0, W * 1.1) * grip * dt; if (goal - front < 0.6) { front = goal; mode = ''; } }
    else if (mode === 'back') { front += clamp((goal - front) * 5.2, -W * 2.6, 0) * dt; if (front - goal < 0.6) { front = goal; mode = ''; } }
    if (front !== was || !mode) draw(); if (mode && (mode !== 'pull' || goal - front > 0.4)) wake();
  }
  const wake = () => { if (!raf && begun && !dead && gl) { if (performance.now() - last > 60) last = performance.now() - 16; raf = requestAnimationFrame(frame); } };
  function toggle() { if (!begun) return; if (!gl) { tell(!opened); return; } speed = 0; if (opened) { tell(false); nudged = false; to(rest(), 'back'); } else { tell(true); to(end(), 'rip'); } }
  function begin(still) { if (!lay()) { if (!gl) begun = true; return; } begun = true; tell(false); nudged = false; mode = ''; if (still || calm()) { front = goal = rest(); draw(); return; } front = start(); draw(); to(rest(), 'ease'); }

  if (button) {
    const where = (e) => { const r = root.getBoundingClientRect(); return ((e.clientX - r.left) / (r.width || 1)) * W; };
    on(button, 'pointerenter', (e) => { if (e.pointerType === 'mouse' && begun && !opened && !nudged && !mode) { nudged = true; to(Math.min(front + 15 * u, W * 0.97), 'ease'); } });
    on(button, 'pointerdown', (e) => { if (e.button || !begun || opened || !gl) return; hold = { id: e.pointerId, x: where(e), by: Math.max(0, front - where(e)), moved: false }; });
    on(button, 'pointermove', (e) => { if (!hold || e.pointerId !== hold.id) return; const x = where(e); if (!hold.moved && Math.abs(x - hold.x) < 6) return; if (!hold.moved) { hold.moved = true; try { button.setPointerCapture(e.pointerId); } catch { /* the pointer has already gone */ } } const next = Math.max(front, x + hold.by); if (calm()) { front = goal = next; draw(); } else { goal = next; mode = 'pull'; wake(); } });
    const drop = (e) => { if (!hold || e.pointerId !== hold.id) return; const h = hold; hold = null; if (!h.moved) return; h.done = true; drop.last = performance.now(); if (goal > W * 0.62) { tell(true); speed = W * 1.2; to(end(), 'rip'); } else to(Math.max(front, goal), 'ease'); }; on(button, 'pointerup', drop); on(button, 'pointercancel', drop);
    on(button, 'click', () => { if (performance.now() - (drop.last || -1e4) < 250) return; toggle(); });
  }
  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && gl && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H) && lay()) { if (!mode) front = goal = opened ? end() : Math.max(front, start()); draw(); } }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  dye(); try { if (!setup()) root.classList.add('is-flat'); } catch { gl = null; root.classList.add('is-flat'); } on(canvas, 'webglcontextlost', () => { gl = null; root.classList.add('is-flat'); }); size.observe(root); sight.observe(root);
  const probeWide = () => { const c = document.createElement('canvas').getContext('2d'); return wideOf(c, 'Do not open').toFixed(3); }; let width = probeWide(); const again = (sure) => { const now = probeWide(); if (dead || (sure !== true && now === width)) return; width = now; if (begun && gl) { plate(); bake(); draw(); } }; if (document.fonts) { document.fonts.load('400 100px "BBH Hegarty"').then(again, () => {}); on(document.fonts, 'loadingdone', again); }
  const heard = new MutationObserver(() => again(true)); for (const n of [title, inside]) if (n) heard.observe(n, { childList: true, characterData: true, subtree: true });

  return {
    update(more) { const was = o; o = { ...o, ...more }; dye(); if (!begun || !gl) return; mode = ''; plate(); bake(); if (was.open !== o.open) { tell(false); front = goal = rest(); } draw(); },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); heard.disconnect(); cancelAnimationFrame(raf); if (gl) { for (const k of ['ink', 'shut', 'open']) if (T[k]) gl.deleteTexture(T[k]); gl.deleteFramebuffer(T.box); for (const k in P) gl.deleteProgram(P[k].g); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.replaceWith(canvas.cloneNode(false)); root.classList.remove('is-flat'); if (button) button.removeAttribute('style'); tell(false); },
  };
}
