// A mileage counter in the crackle-painted cover of an engine. The cover is worked out once for every pixel; while the number runs only the window with the wheels is drawn again.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mod = (a, n) => ((a % n) + n) % n, step = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float; precision highp int; out vec4 o;
uniform vec4 size, win; uniform float corner; // size: width, height, scale. win: middle, half the width and the height of the opening. y goes down, as on the screen
const vec3 LIGHT = vec3(-.50, -.62, .604);
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
vec4 show(vec3 c) { c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); return vec4(c + (rnd(gl_FragCoord.xy) - .5) / 160., 1.); }
`;
// The cover: crackle paint, raised letters and fins with their paint milled off, the chrome frame.
const COVER = `${HEAD}
uniform vec4 ring, row, fin; uniform vec3 paint; uniform sampler2D sign; uniform float reach; // ring: rubber, chrome, size of the crackle. row: place of the letters. fin: first, distance, half the thickness, space beside the letters
float crackle(vec2 p) {
  vec2 q = p / ring.z; q += (vec2(lump(q * .23), lump(q * .23 + 19.)) - .5) * 1.7; float s = 0.;
  for (float i = 0.; i < 11.; i++) { float a = i * 2.399963, b = rnd(vec2(i, 7.)); s += cos(dot(q, vec2(cos(a), sin(a))) * 6.2832 * (.84 + .32 * b) + b * 40.); } return smoothstep(-2.7, 3., s);
}
vec3 coat(vec2 p, float lamp) {
  float e = .6, k = .34 * ring.z / e, a = crackle(p); vec3 n = normalize(vec3((a - crackle(p + vec2(e, 0.))) * k, (a - crackle(p + vec2(0., e))) * k, 1.)), h = normalize(LIGHT + vec3(0., 0., 1.));
  float d = max(dot(n, LIGHT), 0.), g = max(dot(n, h), 0.); return paint * (.07 + 1.22 * d) * mix(.36, 1.06, a) * lamp + vec3(1., .95, .88) * (.34 * pow(g, 90.) + .045 * pow(g, 14.)) * lamp * mix(.4, 1., a);
}
float raised(vec2 p) {
  float d = 1e3; if (p.y < row.y - 40. || p.y > row.y + row.w + 40.) return d; vec2 c = p - row.xy;
  if (row.z > 1.) { vec2 q = clamp(c, vec2(-reach), row.zw + reach), t = (q + reach) / (row.zw + reach * 2.); d = (.5 - texture(sign, t).r) * 2. * reach + length(c - q); }
  float left = row.x - fin.w, right = row.x + row.z + fin.w; for (float i = 0.; i < 3.; i++) { float y = p.y - fin.x - i * fin.y; if (row.z > 1.) d = min(d, box(vec2(p.x - left + 2e3, y), vec2(2e3, fin.z), fin.z * .4)); else right = -9.; d = min(d, box(vec2(p.x - right - 2e3, y), vec2(2e3, fin.z), fin.z * .4)); } return d;
}
vec3 room(vec3 r) { // what the chrome sees: a bright ceiling, a hard dark horizon, the painted cover below
  float up = -r.y * .93 - r.x * .30; vec3 high = mix(vec3(.30, .33, .37), vec3(1.30, 1.27, 1.2), smoothstep(.10, .78, up)), low = mix(vec3(.012), paint * .62 + .035, smoothstep(.04, .8, -up)); return mix(low, high, smoothstep(-.015, .04, up));
}
vec3 look(vec2 p) {
  float lamp = mix(1.22, .50, smoothstep(.05, 1.02, length((p - vec2(.20, .02) * size.xy) / vec2(size.x, size.x * .8)))), in_ = box(p - win.xy, win.zw, corner), edge = in_ - ring.x - ring.y, big = win.w;
  if (in_ < 0.) return vec3(0.);
  if (edge < 0.) {
    vec2 e = vec2(.5, 0.); vec2 g = normalize(vec2(box(p + e.xy - win.xy, win.zw, corner) - box(p - e.xy - win.xy, win.zw, corner), box(p + e.yx - win.xy, win.zw, corner) - box(p - e.yx - win.xy, win.zw, corner)) + 1e-6);
    if (in_ < ring.x) { float t = in_ / ring.x; return vec3(.012) + vec3(.05) * pow(1. - abs(t * 2. - 1.), 2.) * max(dot(g, -LIGHT.xy), 0.); }
    float t = (in_ - ring.x) / ring.y, a = (t * 2. - 1.); a = sign_(a) * pow(abs(a), 1.35) * 1.18; vec3 n = vec3(g * sin(a), cos(a)), r = reflect(vec3(0., 0., -1.), n); vec3 c = room(r) * mix(.62, 1., lamp / 1.22);
    return c * smoothstep(0., .07, t) * smoothstep(1., .95, t);
  }
  vec3 c = coat(p, lamp); vec2 to = LIGHT.xy * big; float fall = box(p + to * .13 - win.xy, win.zw + ring.x + ring.y, corner + ring.x + ring.y);
  c *= mix(.16, 1., smoothstep(-.06 * big, .10 * big, fall)) * mix(.5, 1., smoothstep(0., .06 * big, edge));
  float d = raised(p), tall = max(3., fin.z * 1.1); c *= mix(.22, 1., smoothstep(-tall * .35, tall * .55, raised(p + LIGHT.xy * tall * 1.5))) * mix(.6, 1., smoothstep(0., tall, d));
  if (d < .6) {
    vec2 e = vec2(.45, 0.), g = normalize(vec2(raised(p + e.xy) - raised(p - e.xy), raised(p + e.yx) - raised(p - e.yx)) + 1e-6); float cut = clamp(fin.z * .30, 1., 3.4);
    float grain = lump(vec2(p.x * .012, p.y * 1.9)) * .6 + lump(vec2(p.x * .05 + 9., p.y * 4.3)) * .4, wide = .5 + .5 * sin(p.x * 6.2832 / (size.x * .52) + 1.1 + p.y * .004); vec3 top = vec3(.80, .79, .77) * (.50 + .44 * wide + .26 * (grain - .5)) * mix(.7, 1.12, lamp / 1.22);
    float face = dot(g, normalize(LIGHT.xy)); vec3 side = mix(vec3(.05, .045, .045) + paint * .10, vec3(1.15, 1.12, 1.06), smoothstep(-.25, .95, face)) * mix(.7, 1.1, lamp / 1.22); vec3 m = mix(top, side, smoothstep(-cut, -cut * .55, d)); c = mix(c, m, smoothstep(.5, -.5, d * size.z));
  }
  return c;
}
void main() { vec3 c = vec3(0.); for (float a = 0.; a < 4.; a++) { vec2 j = (vec2(mod(a, 2.), floor(a / 2.)) - .5) * .5; j += vec2(j.y, -j.x) * .5; c += min(look(vec2(gl_FragCoord.x + j.x, size.y * size.z - gl_FragCoord.y + j.y) / size.z), 1.3); } o = show(c / 4.); }`.replace('sign_(a)', '(a < 0. ? -1. : 1.)');
// The window: drums with ten figures each, seen through a curved glass.
const WHEELS = `${HEAD}
uniform vec4 drum; uniform float at[72], haze[9]; uniform int count, tail; uniform vec3 body, ink, end, endInk; uniform sampler2D digits, smear; // drum: radius, width of a wheel, gap, left side of the first
float figure(float u, float c, float du, float dv) { float n = floor(c); vec2 uv = (vec2(mod(n, 5.), floor(mod(n, 10.) / 5.)) + vec2(u, c - n)) / vec2(5., 2.); return textureGrad(digits, uv, vec2(du / 5., 0.), vec2(0., dv / 2.)).r; }
void main() {
  vec2 p = vec2(gl_FragCoord.x / size.z, size.y - gl_FragCoord.y / size.z) - win.xy; float d = box(p, win.zw, corner); if (d > 1.) discard;
  float wide = drum.y + drum.z, x = p.x - drum.w; int i = int(clamp(floor(x / wide), 0., float(count - 1))); float l = x - float(i) * wide, r = drum.y - l, s = clamp(p.y / drum.x, -.99, .99), co = sqrt(1. - s * s), turn = asin(s) * 1.5915494 + .5, u = l / drum.y;
  float du = 1. / (drum.y * size.z), dv = 1.5915494 / (drum.x * co * size.z), a = 0.; for (int k = 0; k < 8; k++) a += figure(u, turn + at[i * 8 + k], du, dv); a = mix(a / 8., texture(smear, vec2(u, .5)).r, haze[i]);
  float run = clamp(abs(at[i * 8 + 7] - at[i * 8]) * 30., 0., 1.), c0 = turn + at[i * 8 + 7]; vec2 e = vec2(du, dv) * 1.3 * vec2(-.63, -.78); float lift = (figure(u + e.x, c0 + e.y, du, dv) - figure(u - e.x, c0 - e.y, du, dv)) * (1. - run);
  bool red = i >= tail; vec3 base = red ? end : body, tint = mix(base, red ? endInk : ink, a); float rim = drum.y * .026; vec3 n = normalize(vec3(-.95 * smoothstep(rim, 0., l) + .95 * smoothstep(rim, 0., r), s, co)), h = normalize(LIGHT + vec3(0., 0., 1.));
  float deep = drum.x * (1. - co) + win.w * .075; vec2 q = p + LIGHT.xy / LIGHT.z * deep; float lit = smoothstep(.07, -.13, box(q, win.zw, corner) / win.w), g = max(dot(n, h), 0.), spun = (rnd(vec2(floor(l * 1.6), float(i))) - .5) * .05;
  vec3 c = tint * (max(dot(n, LIGHT), 0.) * 1.62 * lit + .105 * co) * (1. + spun * (1. - a * .8)) + (vec3(.085) * pow(g, 34.) + vec3(.020) * pow(g, 5.)) * (lit * .9 + .1); c *= 1. - lift * .85 * (a > .5 ? 1. : .5);
  c = mix(vec3(.003), c, smoothstep(-.6, .6, l * size.z) * smoothstep(-.6, .6, r * size.z)); c *= mix(.35, 1., smoothstep(0., .06 * win.w, -d));
  vec2 w = p / win.w; float t = w.x - w.y * .62 + .05 * w.y * w.y, from = -win.z / win.w; float pane = smoothstep(.0, .025, t - from - .72) * smoothstep(.0, .025, from + 1.62 - t) + .7 * smoothstep(.0, .02, t - from - 1.70) * smoothstep(.0, .02, from + 1.86 - t);
  c += vec3(.92, .96, 1.) * (pane * mix(.050, .010, smoothstep(-1., .9, w.y)) + .020 * smoothstep(-.55, -1., w.y)); c += vec3(.16, .15, .14) * smoothstep(1.6, .4, abs(d + 2.2)) * smoothstep(.2, 1., dot(normalize(p / win.zw + 1e-5), vec2(.6, .8)));
  o = show(c * smoothstep(.6, -.6, d * size.z));
}`;

/** The way to the edge of each letter, in px: positive inside. */
function field(data, w, h) {
  const far = (f) => { const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n); const line = (at, by, m) => { for (let i = 0; i < m; i++) g[i] = f[at + i * by]; let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < m; q++) { let s; do { const r = v[k]; s = (g[q] - g[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; } for (let q = 0, j = 0; q < m; q++) { while (z[j + 1] < q) j++; const r = v[j]; f[at + q * by] = (q - r) ** 2 + g[r]; } }; for (let x = 0; x < w; x++) line(x, w, h); for (let y = 0; y < h; y++) line(y * w, 1, w); return f; };
  const out = new Float64Array(w * h), in_ = new Float64Array(w * h); for (let i = 0; i < w * h; i++) { const a = data[i * 4] / 255; out[i] = a >= 0.999 ? 0 : a <= 0.001 ? 1e9 : Math.max(0, 0.5 - a) ** 2; in_[i] = a >= 0.999 ? 1e9 : a <= 0.001 ? 0 : Math.max(0, a - 0.5) ** 2; } far(out); far(in_); return (i) => Math.sqrt(in_[i]) - Math.sqrt(out[i]);
}

/** Safari cannot set the width of letters on a canvas: there the typeface itself is held at that width while `work` measures or draws. */
function atWidth(percent, work) {
  if ('fontStretch' in CanvasRenderingContext2D.prototype || !document.fonts) return work(); const held = [...document.fonts].filter((f) => f.family.replace(/["']/g, '') === 'Saira' && f.stretch.includes(' ')).map((f) => [f, f.stretch]); try { for (const [f] of held) f.stretch = `${percent}%`; return work(); } finally { for (const [f, range] of held) f.stretch = range; }
}

export function mount(root, options = {}) {
  let o = { value: '48261.7', from: '0', label: 'Sample kilometres', seconds: 1.5, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const number = root.querySelector('.mt-odometer__number'), label = root.querySelector('.mt-odometer__label'), hand = root.querySelector('.mt-odometer__hand'), first = [number.textContent, label.textContent], canvas = document.createElement('canvas'); canvas.className = 'mt-odometer__scene'; canvas.setAttribute('aria-hidden', 'true'); root.prepend(canvas);
  let gl = null, W = 0, H = 0, raf = 0, last = 0, dead = false, begun = false, back = 0, P = {}, T = {};
  const G = { n: 6, dec: 1, hw: 1, hh: 1, cx: 0, cy: 0, R: 1, w: 1, gap: 1 }, ink = {}, S = { mode: 'rest', k: 0, w: 0, was: 0, v: 0, base: 0, a: 0, b: 0, t: 0, long: 1, p: 3, goal: 0, to: 0 };

  // ---- the number: digits before and after the point; each has its wheel, those after the point are the red ones
  const parts = (s) => { const m = String(s ?? '').replace(/[^\d.,]/g, '').match(/^(.*?)(?:[.,](\d{1,2}))?$/), whole = m[1].replace(/\D/g, '').slice(0, 9); return { whole, dec: (m[2] || '').slice(0, 9 - whole.length) }; };
  function read() {
    const v = parts(o.value), f = parts(o.from), whole = v.whole || '0'; G.dec = v.dec.length; G.n = clamp(Math.max(whole.length, f.whole.length) + G.dec, 3, 9); S.to = Number(whole + v.dec); const text = `${Number(whole).toLocaleString('en')}${v.dec ? `.${v.dec}` : ''}`; if (number.textContent !== text) number.textContent = text; label.textContent = String(o.label ?? '').trim();
    return Number((f.whole || '0') + (f.dec + '00').slice(0, G.dec)) % 10 ** G.n;
  }
  // How far a wheel has turned when the wheel j places to its right stands at x: it is only carried while that one goes from 9 to 0.
  const carried = (x, j) => { if (!j) return x; const t = 10 ** j, m = mod(x, t); return Math.floor(x / t) + Math.max(0, m - (t - 1)); };
  const place = (j, w) => j < S.k ? Math.floor(S.base / 10 ** j) : carried(w, j - S.k);

  // ---- pictures of the figures and the letters
  function sheet() {
    const w = 384, h = 512, c = document.createElement('canvas'); c.width = w * 5; c.height = h * 2; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    const fit = (f, size) => { x.font = `600 ${f} ${size}px "Saira", sans-serif`; return Math.max(...'0123456789'.split('').map((d) => x.measureText(d).width)) / x.measureText('0').actualBoundingBoxAscent; };
    const paint = (f) => { const wide = fit(f, 500); if (f === 'condensed' && wide > 0.74) return false; fit(f, 500 * (h * 0.80 / x.measureText('0').actualBoundingBoxAscent)); for (let d = 0; d < 10; d++) x.fillText(String(d), (d % 5 + 0.5) * w, Math.floor(d / 5) * h + h * 0.90); return true; }; if (!atWidth(75, () => paint('condensed'))) atWidth(62.5, () => paint('extra-condensed'));
    const s = document.createElement('canvas'); s.width = 96; s.height = 1; const y = s.getContext('2d', { willReadFrequently: true }); y.imageSmoothingQuality = 'high'; for (let d = 0; d < 10; d++) { y.globalAlpha = 1 / (d + 1); y.drawImage(c, d % 5 * w, Math.floor(d / 5) * h, w, h, 0, 0, 96, 1); }
    load('digits', c, true); load('smear', s, false);
  }
  function load(k, from, small, w, h) { const t = T[k] ??= gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); if (w) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, from); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, from); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); if (small) gl.generateMipmap(gl.TEXTURE_2D); }

  // ---- where everything stands
  function lay() {
    const q = getComputedStyle(root); W = Math.round(parseFloat(q.width) || 0); H = Math.round(parseFloat(q.height) || 0); if (W < 20 || H < 20 || !gl) return false;
    const wide = (G.n * 0.50 + 0.02) / 1.16 * 2, hh = Math.min((H * 0.86) / 2.88, (W * (W < 600 ? 0.94 : 0.88)) / (wide + 0.33)), dpr = clamp(devicePixelRatio || 1, 1, 2); G.hh = hh; G.R = hh / 0.58; G.gap = Math.max(1.5, G.R * 0.016); G.w = G.R * 0.50 - G.gap; G.hw = (G.n * (G.w + G.gap) + G.gap) / 2; G.rub = Math.max(1.5, hh * 0.035); G.chrome = hh * 0.13; G.corner = hh * 0.15; G.cx = W / 2; const cap = clamp(hh * 0.17, 8, 60), gapRow = hh * 0.36, all = 2 * (hh + G.rub + G.chrome) + gapRow + cap, top = (H - all) / 2; G.cy = top + G.rub + G.chrome + hh; G.left = G.cx - G.hw - G.rub - G.chrome; G.dpr = dpr;
    hand.style.cssText = `translate:${(G.cx - G.hw).toFixed(1)}px ${(G.cy - hh).toFixed(1)}px;width:${(G.hw * 2).toFixed(1)}px;height:${(hh * 2).toFixed(1)}px`;
    const y = top + 2 * (hh + G.rub + G.chrome) + gapRow, text = label.textContent.toUpperCase(), room = (G.hw + G.rub + G.chrome) * 2 * (W < 600 ? 0.8 : 0.66), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), far = Math.max(6, cap * 0.35); let size = cap / 0.7; const font = (s) => `700 expanded ${s}px "Saira", sans-serif`; G.sign = [G.left, y, 0, cap]; G.reach = far;
    if (text) atWidth(125, () => {
      x.font = font(100); const space = 5, run = [...text].reduce((a, l) => a + x.measureText(l).width + space, -space) / 100, k = Math.min(1, room / (run * size)); size *= k; const tall = size * 0.7, w = run * size; G.sign = [G.left, y + (cap - tall) / 2, w, tall]; c.width = Math.ceil((w + far * 2) * dpr); c.height = Math.ceil((tall + far * 2) * dpr); x.scale(c.width / (w + far * 2), c.height / (tall + far * 2)); x.font = font(size); x.fillStyle = '#000'; x.fillRect(0, 0, w + far * 2, tall + far * 2); x.fillStyle = '#fff'; let at = far; for (const l of text) { x.fillText(l, at, far + tall); at += x.measureText(l).width + (space / 100) * size; }
      const d = field(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height), bytes = new Uint8Array(c.width * c.height); for (let i = 0; i < bytes.length; i++) bytes[i] = clamp(127.5 + (d(i) / dpr / far) * 127.5, 0, 255); load('sign', bytes, false, c.width, c.height);
    }); else load('sign', new Uint8Array(4), false, 2, 2);
    G.fin = [y + cap * 0.105, cap * 0.395, cap * 0.105, Math.max(8, cap * 0.75)]; return true;
  }
  function dye() {
    const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe); const line = (a) => { a /= 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4; };
    for (const [k, v, plain] of [['paint', '--coat', '#a5161b'], ['body', '--body', '#17181b'], ['end', '--end', '#d3281f']]) { probe.style.color = `var(${v})`; x.fillStyle = plain; x.fillStyle = getComputedStyle(probe).color; x.fillRect(0, 0, 1, 1); ink[k] = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map(line); } probe.remove();
    const on_ = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722 > 0.30 ? [0.012, 0.011, 0.010] : [0.86, 0.79, 0.64]; ink.ink = on_(ink.body); ink.endInk = on_(ink.end);
  }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) return false;
    for (const [k, s] of [['cover', COVER], ['wheels', WHEELS]]) { const g = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, s]]) { const h = gl.createShader(t); gl.shaderSource(h, x); gl.compileShader(h); gl.attachShader(g, h); gl.deleteShader(h); } gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || 'link'); P[k] = { g, u: new Proxy({}, { get: (t, n) => t[n] ??= gl.getUniformLocation(g, n) }) }; } return true;
  }
  const use = (k) => { const { g, u } = P[k]; gl.useProgram(g); gl.uniform4f(u.size, W, H, canvas.width / W, 0); gl.uniform4f(u.win, G.cx, G.cy, G.hw, G.hh); gl.uniform1f(u.corner, G.corner); return u; }, bind = (u, k, n) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, T[k]); gl.uniform1i(u[k], n); };
  function draw() {
    if (!gl) return; const w = Math.round(W * G.dpr), h = Math.round(H * G.dpr); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h);
    const u = use('cover'); gl.uniform4f(u.ring, G.rub, G.chrome, clamp(G.hh * 0.060, 4.5, 15), 0); gl.uniform4f(u.row, ...G.sign); gl.uniform4f(u.fin, ...G.fin); gl.uniform1f(u.reach, G.reach); gl.uniform3f(u.paint, ...ink.paint); bind(u, 'sign', 0); gl.drawArrays(gl.TRIANGLES, 0, 3); wheels(S.w, S.w);
  }
  function wheels(from, to) {
    if (!gl) return; const u = use('wheels'), at = new Float32Array(72), haze = new Float32Array(9), z = canvas.width / W; for (let i = 0; i < G.n; i++) { const j = G.n - 1 - i, sit = Math.sin(i * 12.9 + 4) * 0.014; for (let s = 0; s < 8; s++) at[i * 8 + s] = place(j, from + ((to - from) * (s + 1)) / 8); const a = Math.floor(at[i * 8 + 7] / 10) * 10; haze[i] = step(1.1, 2.8, Math.abs(place(j, to) - place(j, from))); for (let s = 0; s < 8; s++) at[i * 8 + s] += sit - a + 20; }
    gl.uniform4f(u.drum, G.R, G.w, G.gap, -G.hw + G.gap); gl.uniform1i(u.count, G.n); gl.uniform1i(u.tail, G.n - G.dec); gl.uniform1fv(u.at, at); gl.uniform1fv(u.haze, haze); for (const k of ['body', 'ink', 'end', 'endInk']) gl.uniform3f(u[k], ...ink[k]); bind(u, 'digits', 0); bind(u, 'smear', 1);
    gl.enable(gl.SCISSOR_TEST); const m = 2, x0 = Math.floor((G.cx - G.hw - m) * z), x1 = Math.ceil((G.cx + G.hw + m) * z), y0 = Math.floor((G.cy - G.hh - m) * z), y1 = Math.ceil((G.cy + G.hh + m) * z); gl.scissor(x0, canvas.height - y1, x1 - x0, y1 - y0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
  }

  // ---- how it runs
  let counted = false;
  const whole = () => { S.base = mod(Math.round(S.w) * 10 ** S.k + (S.k ? S.base % 10 ** S.k : 0), 10 ** G.n); S.k = 0; S.w = S.was = S.base; };
  function run(to, long) { clearTimeout(back); whole(); if (calm() || S.w === to) { S.w = S.was = to; S.mode = 'rest'; if (begun) wheels(to, to); return; } Object.assign(S, { mode: 'run', a: S.w, b: to, t: 0, long, p: clamp(Math.log10(Math.abs(to - S.w) + 1) * 0.95 + 0.4, 1.5, 6) }); wake(); }
  function frame(now) {
    raf = 0; if (dead || !begun) return; const dt = clamp((now - last) / 1000, 0.001, 0.034); last = now; S.was = S.w;
    if (S.mode === 'run') { S.t += dt; const s = clamp(S.t / S.long, 0, 1), k = 0.12, q = (s < k ? s * s / (2 * k) : s - k / 2) / (1 - k / 2); S.w = S.b - (S.b - S.a) * (1 - q) ** S.p; if (Math.abs(S.b - S.w) < 0.5 || s >= 1) { S.v = clamp((S.w - S.was) / dt, -11, 11); S.goal = S.b; S.mode = 'fall'; } }
    else if (S.mode === 'spin') { S.w += S.v * dt; S.v *= Math.exp(-dt * 1.15); if (Math.abs(S.v) < 3.4) { S.goal = Math.round(S.w + S.v * 0.14); S.mode = 'fall'; } }
    else if (S.mode === 'fall') { for (let i = 0; i < 6; i++) { S.v += (-(S.w - S.goal) * 1900 - S.v * 44) * (dt / 6); S.w += S.v * (dt / 6); } if (Math.abs(S.w - S.goal) < 0.0015 && Math.abs(S.v) < 0.05) { S.w = S.goal; S.mode = 'rest'; whole(); if (S.w !== S.to) back = setTimeout(() => run(S.to, clamp((Number(o.seconds) || 1.5) * 0.75, 0.5, 3)), 1500); } }
    wheels(S.was + (S.w - S.was) * 0.4, S.w); if (S.mode !== 'rest' && S.mode !== 'held') wake();
  }
  const wake = () => { if (!raf && begun && !dead) { if (!last || performance.now() - last > 60) last = performance.now() - 16; raf = requestAnimationFrame(frame); } };
  /** Stands there with the first number as soon as a corner of it is in view; counts once a quarter of it is. */
  function show() { const from = read(); if (!lay()) return false; begun = true; Object.assign(S, { k: 0, w: from, was: from, base: from, mode: 'rest' }); if (calm()) S.w = S.was = S.to; draw(); return true; }
  function begin() { if (!show()) return; counted = true; if (!calm()) run(S.to, clamp(Number(o.seconds) || 1.5, 0.3, 12)); }

  // ---- by hand: every wheel can be turned, and takes those to its left along; after a while the counter goes back to the right number
  let grip = null; on(hand, 'pointerdown', (e) => { if (e.button || !begun) return; clearTimeout(back); const r = hand.getBoundingClientRect(), i = clamp(Math.floor(((e.clientX - r.left) / (r.width || 1)) * G.n), 0, G.n - 1), k = G.n - 1 - i; whole(); S.base = S.w; S.k = k; S.w = S.was = Math.floor(S.base / 10 ** k); S.mode = 'held'; S.v = 0; const pitch = G.R * 0.6283 * (r.height / (G.hh * 2) || 1); grip = { id: e.pointerId, y: e.clientY, w: S.w, pitch, moved: 0, at: performance.now(), touch: e.pointerType === 'touch' }; if (!grip.touch) { hand.setPointerCapture?.(e.pointerId); hand.classList.add('is-held'); } });
  on(hand, 'pointermove', (e) => { if (!grip || e.pointerId !== grip.id || grip.touch) return; const now = performance.now(), w = grip.w + (grip.y - e.clientY) / grip.pitch; grip.moved = Math.max(grip.moved, Math.abs(grip.y - e.clientY)); S.v = S.v * 0.5 + ((w - S.w) / Math.max(0.004, (now - grip.at) / 1000)) * 0.5; grip.at = now; if (calm()) S.w = Math.round(w); else S.w = w; wake(); });
  const free = (e) => { if (!grip || e.pointerId !== grip.id) return; const g = grip; grip = null; hand.classList.remove('is-held'); if (calm()) { if (g.moved < 4) S.w += 1; whole(); wheels(S.w, S.w); S.mode = 'rest'; back = setTimeout(() => run(S.to, 1), 1500); return; } if (g.moved < 4) S.v = 9; else if (performance.now() - g.at > 90) S.v = 0; S.v = clamp(S.v, -46, 46); S.mode = 'spin'; wake(); }; on(hand, 'pointerup', free); on(hand, 'pointercancel', free);

  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H) && lay()) draw(); }), sight = new IntersectionObserver((all) => { const e = all.at(-1); if (!e.isIntersecting || counted) return; if (e.intersectionRatio >= 0.25) begin(); else if (!begun) show(); }, { threshold: [0, 0.25, 0.3] });
  dye(); try { if (setup()) sheet(); else root.classList.add('is-flat'); } catch { gl = null; root.classList.add('is-flat'); } read(); on(canvas, 'webglcontextlost', () => { gl = null; root.classList.add('is-flat'); }); size.observe(root); sight.observe(root);
  const pen = document.createElement('canvas').getContext('2d'), look = () => { pen.font = '600 100px "Saira", sans-serif'; return pen.measureText('0482617 Kilometres').width; }; let seen = look();
  if (document.fonts) { const again = () => { if (dead || !gl || seen === look()) return; seen = look(); sheet(); if (begun && lay()) draw(); }; document.fonts.load('600 100px "Saira"', '0123456789 K').then(again, () => {}); on(document.fonts, 'loadingdone', again); }

  return {
    update(next) { const was = o; o = { ...o, ...next }; dye(); const n = G.n, dec = G.dec; if (!begun) { read(); return; } if (was.value !== o.value || was.from !== o.from || was.label !== o.label) { read(); if (n !== G.n || dec !== G.dec) { S.w = S.was = S.base = mod(S.w, 10 ** G.n); S.k = 0; } if (lay()) draw(); if (was.value !== o.value) run(S.to, clamp(Number(o.seconds) || 1.5, 0.3, 12)); else if (was.from !== o.from) begin(); } else { if (lay()) draw(); if (was.seconds !== o.seconds) begin(); } },
    replay() { if (gl) begin(); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); clearTimeout(back); if (gl) { for (const k in P) gl.deleteProgram(P[k].g); for (const k in T) gl.deleteTexture(T[k]); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.remove(); root.classList.remove('is-flat'); hand.removeAttribute('style'); [number.textContent, label.textContent] = first; },
  };
}
