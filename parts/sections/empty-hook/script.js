// A lime-washed wall in the light of one window. The wall's relief is worked out once; the sun, the shadows of the hook, the card and the picture are projected truly for every pixel whenever something moves.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (t) => t * t * (3 - 2 * t);

const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float;
uniform vec4 size, spot; // size: width, height, scale. spot: the place where the picture hung, middle and half sizes. y goes down, as on the screen
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
float hills(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * lump(p); p = mat2(.8, .6, -.6, .8) * p * 2.03 + 17.3; a *= .5; } return s; }
float box(vec2 p, vec2 h, float r) { vec2 q = abs(p) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
`;
// First: the wall itself. Out come its slopes and its height, and how its paint has aged.
const WALL = `${HEAD}
layout(location = 0) out vec4 slope; layout(location = 1) out vec4 paint;
float strokes(vec2 p) { float a = lump(mat2(.88, .47, -.47, .88) * p * vec2(.013, .17)), b = lump(mat2(.80, -.60, .60, .80) * p * vec2(.014, .15) + 40.), c = lump(mat2(.99, .12, -.12, .99) * p * vec2(.03, .34) + 90.); return mix(mix(a, b, smoothstep(.35, .65, lump(p * .0065))), c, .30); }
float crack(vec2 p) { // two hairlines from the upper edge
  float x = size.x * .83 + (hills(vec2(p.y * .011, 3.)) - .47) * 150. + (lump(vec2(p.y * .09, 8.)) - .5) * 9., d = abs(p.x - x) + smoothstep(size.y * .34, size.y * .50, p.y) * 9.; float y = size.x * .83 - (p.y - size.y * .13) * .85 + (lump(vec2(p.y * .05, 21.)) - .5) * 26.; float e = abs(p.x - y) * .76 + smoothstep(size.y * .24, size.y * .33, p.y) * 9. + smoothstep(size.y * .15, size.y * .12, p.y) * 9.; return smoothstep(1.3, .2, min(d, e)); }
float tall(vec2 p) { float s = strokes(p); return hills(p * .0075) * 17. + hills(p * .027 + 5.) * 2.6 + s * 1.25 + lump(mat2(.75, .66, -.66, .75) * p * .27 + 11.) * .36 + lump(mat2(.42, .91, -.91, .42) * p * .62 + 3.) * .20 - crack(p) * 1.4; }
void main() {
  vec2 p = vec2(gl_FragCoord.x / size.z, size.y - gl_FragCoord.y / size.z); float e = .8, h = tall(p); vec2 g = vec2(tall(p + vec2(e, 0.)) - h, tall(p + vec2(0., e)) - h) / e; slope = vec4(clamp(g * .5 + .5, 0., 1.), 0., 1.);
  float d = box(p - spot.xy, spot.zw, 2.) + (lump(p * .16) - .5) * 1.6, inside = smoothstep(1., -1., d), cloud = hills(p * .0052 + 2.), s = strokes(p);
  float tone = mix(.30 + .42 * cloud + .30 * (s - .45) + .05 * (lump(p * .7) - .5), .40 + .13 * cloud + .10 * (s - .5), inside), fade = (1. - inside) * clamp(.62 + .7 * (cloud - .47) + .35 * (s - .5), 0., 1.);
  float rim = exp(-pow(max(d, 0.) / 5., 2.)) * (1. - inside) * (.35 + .75 * lump(p * .05)), low = smoothstep(-3., 1., p.y - spot.y - spot.w) * smoothstep(5., .5, p.y - spot.y - spot.w) * smoothstep(3., -3., abs(p.x - spot.x) - spot.z) * (.55 + .45 * lump(p * vec2(.09, .4))), rub = 0.;
  for (float i = 0.; i < 4.; i++) { vec2 c = spot.xy + (spot.zw - 17.) * vec2(mod(i, 2.) * 2. - 1., floor(i / 2.) * 2. - 1.); rub = max(rub, smoothstep(8.5, 6., length(p - c) + (lump(p * .5) - .5) * 2.)); }
  float n = (rnd(p * 3.1) - .5) / 200.; paint = vec4(clamp(tone, 0., 1.) + n, fade + n, clamp(rim * .55 + low * .9, 0., 1.) + n, clamp(rub * .6 + crack(p), 0., 1.));
}`;
// Then: light. Everything that hangs on the wall has a height, and its shadow falls away from the sun by that height.
const LIGHT = `${HEAD}
out vec4 o; uniform sampler2D slope, paint, pic; uniform vec3 wall, sun, sunlight; uniform vec4 beam, more, card, pin, hang, swing; uniform vec2 crop;
// beam: middle of the light on the wall, half sizes. more: its slant, softness, strength, –. card: middle, half sizes. pin: place of the hook, its size. hang: half sizes of the picture, wire, height off the wall. swing: cos, sin, drop, 1 = there is one
vec3 light(vec2 p) { vec2 q = p - beam.xy; q.y -= q.x * more.x; float soft = more.y * (1. + .8 * clamp(q.x / beam.z, -1., 1.)); vec2 u = vec2(q.x / beam.z, q.y / beam.w); float inx = smoothstep(-soft, soft, beam.z - abs(q.x)), iny = smoothstep(-soft, soft, beam.w - abs(q.y)); float bar = beam.w * .045; float c = abs(fract(u.x * 1.5) - .5) * beam.z / 1.5; c = min(abs(q.x + beam.z / 3.), abs(q.x - beam.z / 3.)); float l = inx * iny * smoothstep(-soft, soft, c - bar) * smoothstep(-soft, soft, abs(q.y + beam.w * .12) - bar * .8); float far = length(q / (beam.zw * 1.25)); return sunlight * l * more.z + (vec3(.115, .110, .125) + sunlight * .085 * more.z * exp(-far * far * .55)); }
float rod(vec3 a, vec3 b, float r, vec2 p) { // how near the ray from the wall to the sun comes to a round rod, measured in penumbras
  vec3 d = b - a, w = vec3(p, 0.) - a; float A = dot(sun, sun), B = dot(sun, d), C = dot(d, d), D = dot(sun, w), E = dot(d, w), q = A * C - B * B, t = clamp(q > 1e-4 ? (A * E - B * D) / q : 0., 0., 1.), s = max((B * t - D) / A, 0.); return (length(w + sun * s - d * t) - r) / (.6 + s * .011); }
float pinShade(vec2 p) { vec2 c = p - pin.xy; if (length(c) > pin.z * 7.) return 1.; float k = pin.z, m = min(rod(vec3(0., -.55 * k, 0.), vec3(0., -.55 * k, .42 * k), .17 * k, c), rod(vec3(0., -.45 * k, .10 * k), vec3(0., .42 * k, .10 * k), .13 * k, c)); m = min(m, rod(vec3(0., .42 * k, .12 * k), vec3(0., .62 * k, .36 * k), .11 * k, c)); m = min(m, rod(vec3(0., .62 * k, .36 * k), vec3(0., .50 * k, .66 * k), .11 * k, c)); m = min(m, rod(vec3(0., .50 * k, .66 * k), vec3(0., .16 * k, .74 * k), .10 * k, c)); m = min(m, rod(vec3(0., .12 * k, .74 * k), vec3(0., .121 * k, .74 * k), .19 * k, c)); return smoothstep(-.7, .9, m); }
vec2 onPic(vec2 p, float z) { vec2 q = (p - pin.xy - vec2(0., swing.z)) / (1. + z / 1100.); return vec2(q.x * swing.x + q.y * swing.y, q.y * swing.x - q.x * swing.y) - vec2(0., hang.z + hang.y); }
float slab(vec2 q, vec2 m, vec2 h, float a, float b) { // shadow of a flat box between the heights a and b: its outline, drawn out along the way of the light
  vec2 u = -m * a, v = -m * b, lo = min(u, v), hi = max(u, v), n = normalize(vec2(-m.y, m.x) + 1e-6); vec2 d = max(q - h - hi, -q - h + lo); return max(max(d.x, d.y), abs(dot(q, n)) - dot(abs(n), h)); }
float shade(vec2 p) {
  vec2 k = sun.xy / sun.z; float s = pinShade(p); s = min(s, smoothstep(-.7, .9, slab(p - card.xy, k, card.zw, 0., 5.)));
  if (swing.w > .5) { float b = .9 + hang.w * .030, lo = hang.w - 22.; vec2 m = vec2(k.x * swing.x + k.y * swing.y, k.y * swing.x - k.x * swing.y); s = min(s, smoothstep(-b, b, slab(onPic(p, 0.), m, hang.xy * (1. + hang.w / 1100.), lo, hang.w))); } return s;
}
vec3 brass(vec3 n, vec3 l) { vec3 r = reflect(vec3(0., 0., -1.), n); float up = dot(r, normalize(vec3(-.55, -.62, .56))); vec3 c = mix(vec3(.10, .045, .012), vec3(.95, .62, .22), smoothstep(-.35, .85, up)) * (.35 + l * .42); return c + (l + .12) * vec3(1., .86, .58) * smoothstep(.80, .97, up) * .9; }
void bar(inout vec3 c, vec2 p, vec2 a, vec2 b, float r, float tilt, vec3 l) { vec2 d = b - a; float t = clamp(dot(p - a, d) / dot(d, d), 0., 1.); vec2 w = (p - a - d * t) / r; float m = length(w), cover = smoothstep(.5, -.5, (m - 1.) * r * size.z); if (cover > 0.) { vec3 n = normalize(vec3(w * min(1., .98 / max(m, 1e-3)), sqrt(max(1. - m * m, .04))) + vec3(0., tilt, 0.)); c = mix(c, brass(n, l) * mix(1., .55, smoothstep(.75, 1., m)), cover); } }
void main() {
  vec2 p = vec2(gl_FragCoord.x / size.z, size.y - gl_FragCoord.y / size.z), t = gl_FragCoord.xy / (size.xy * size.z); vec4 a = texture(paint, t); vec2 g = texture(slope, t).rg * 2. - 1.; vec3 n = normalize(vec3(-g, 1.)), L = normalize(sun);
  vec3 old = mix(wall, vec3(dot(wall, vec3(.4, .4, .2))) * 1.35 + vec3(.050, .036, .026), .22) * 1.12, c = mix(wall, old, a.g) * (.30 + 1.45 * a.r); c = mix(c, vec3(.090, .062, .045), a.b * .55); c = mix(c, c * 1.45 + .012, a.a * step(a.a, .7)); c *= 1. - .75 * smoothstep(.7, 1., a.a);
  float s = shade(p), flat_ = L.z, d = max(dot(n, L), 0.) / flat_; vec3 amb = light(vec2(-1e5)), l = light(p); vec3 day = max(l - amb, 0.); d = mix(1., d, .92); float side = dot(n, normalize(vec3(.35, -.75, .9))) / .727;
  float occ = 1.; occ *= mix(.55, 1., smoothstep(-2., 9., box(p - card.xy - vec2(1., 3.), card.zw, 3.))); if (swing.w > .5) occ *= mix(.45, 1., smoothstep(-4., 26. + hang.w * .3, box(onPic(p, 0.) - vec2(3., 8.), hang.xy, 4.)));
  c *= day * d * s + amb * mix(1., side, .8) * occ;
  float k = pin.z; if (length(p - pin.xy) < k * 1.4) { vec2 q = p - pin.xy; vec3 e = day + amb; bar(c, q, vec2(0., -.42 * k), vec2(0., .46 * k), .135 * k, -.12, e); bar(c, q, vec2(0., .60 * k), vec2(0., .22 * k), .125 * k, .34, e * 1.05); bar(c, q, vec2(0., .10 * k), vec2(.001, .10 * k), .20 * k, 0., e * 1.05); bar(c, q, vec2(0., -.55 * k), vec2(.001, -.55 * k), .20 * k, 0., e); }
  float dc = box(p - card.xy, card.zw, 1.5), ec = smoothstep(.5, -.5, dc * size.z); if (ec > 0.) { vec2 lc = p - card.xy; float edge = smoothstep(-2.6, -1.6, dc), lit = abs(lc.x) - card.z > abs(lc.y) - card.w ? -lc.x : -lc.y; vec3 face = vec3(.86, .82, .745) * (.985 + .03 * lump(p * 1.4)); vec3 v = face * (day * .36 * (swing.w > .5 ? smoothstep(-2., 2., box(onPic(p + L.xy / L.z * 20., 20.), hang.xy, 1.)) : 1.) + .36 + amb * .5); v = mix(v, v * (lit > 0. ? 1.18 : .55), edge); c = mix(c, v, ec); }
  if (swing.w > .5) {
    vec2 q = onPic(p, hang.w); float z = 1. + hang.w / 1100.; vec2 w = q + vec2(0., hang.y + hang.z); if (w.y < hang.z + 4. && hang.z > 0.) { vec2 b = vec2(hang.x * .52, hang.z + 3.); w.x = abs(w.x); float u = clamp(dot(w, b) / dot(b, b), 0., 1.), m = length(w - b * u); c = mix(c, vec3(.30, .28, .25) * (day * .8 + amb * 2.), smoothstep(1.1, .5, m)); if (k > 0. && length(p - pin.xy) < k * .45 && p.y > pin.y - .12 * k) { bar(c, p - pin.xy, vec2(0., .60 * k), vec2(0., .22 * k), .125 * k, .34, day + amb); bar(c, p - pin.xy, vec2(0., .10 * k), vec2(.001, .10 * k), .20 * k, 0., day + amb); } }
    float f = box(q, hang.xy, 1.), cover = smoothstep(.5, -.5, f * size.z * z); if (cover > 0.) {
      float rail = clamp(hang.x * .085, 5., 17.), mat = clamp(hang.x * .16, 8., 34.); vec3 e = light(p + L.xy / L.z * 20.); vec3 bright = max(e - amb, 0.) + amb * 1.5, v; vec2 in_ = hang.xy - rail; float r = box(q, in_, .5);
      float into = smoothstep(.5, -.5, r * size.z), print = 0.; { vec2 dir = abs(q.x) - hang.x > abs(q.y) - hang.y ? vec2(sign(q.x), 0.) : vec2(0., sign(q.y)); float u = r / rail, up = dot(dir, normalize(L.xy)) * (u > .62 ? 1. : -.8) * (u > .62 || u < .30 ? 1. : .12); float grain = lump(dir.x != 0. ? q * vec2(.9, .03) : q * vec2(.03, .9)); v = vec3(.085, .046, .026) * (.75 + .6 * grain) * (1. + up * .9) + vec3(.05) * max(up, 0.); }
      if (into > 0.) { vec3 y; vec2 i = in_ - mat; float m = box(q, i, 0.); print = smoothstep(.5, -.5, m * size.z); { y = vec3(.86, .83, .77) * mix(1., .62, 1. - smoothstep(-2., 1.5, -box(q + L.xy / L.z * 6., in_, 0.))); y *= m < 2.2 ? (dot(abs(q.x) - i.x > abs(q.y) - i.y ? vec2(sign(q.x), 0.) : vec2(0., sign(q.y)), L.xy) > 0. ? .72 : 1.1) : 1.; } if (print > 0.) { vec2 uv = clamp(q / i, -1., 1.) * .5 * crop + .5; vec2 px = vec2(textureSize(pic, 0)) * abs(crop) / (i * 2. * size.z * z); vec3 x = textureLod(pic, uv, max(0., log2(max(px.x, px.y)) - .3)).rgb; y = mix(y, mix(x / 12.92, pow((x + .055) / 1.055, vec3(2.4)), step(.04045, x)), print); } v = mix(v, y, into); }
      c = mix(c, v * (bright * .62 + .16), cover); }
  }
  vec2 v = t - .5; c *= 1. - dot(v, v) * .55; c = 1. - exp(-c * 1.35); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c + (rnd(gl_FragCoord.xy) - .5) / 128., 1.);
}`;

const OWN = '/assets/pictures/dahlia.webp', MORE = ['/assets/pictures/citrus.webp', '/assets/pictures/peaks.webp', '/assets/pictures/staircase.webp'];

export function mount(root, options = {}) {
  let o = { card: '', time: 52, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const place = root.querySelector('.mt-empty-hook__place'), card = root.querySelector('.mt-empty-hook__card'), words = card.querySelector('p'), line = root.querySelector('.mt-empty-hook__line'), kept = root.querySelector('.mt-empty-hook__own'), first = words.innerHTML, canvas = document.createElement('canvas'); canvas.className = 'mt-empty-hook__scene'; canvas.setAttribute('aria-hidden', 'true'); root.prepend(canvas);
  let gl = null, W = 0, H = 0, raf = 0, last = 0, dead = false, begun = false, wide = [0, 0], turn = 0, back = 0; const P = {}, T = {}, ink = {}, G = {}, S = { t: 0, at: 0, up: 0, tall: 0, open: 0 }, A = { there: false, going: false, ang: 0, v: 0, drop: 0, vy: 0, high: 22, vz: 0 };

  // ---- the words on the card: "404 / Page not found / sentence"
  function write() { const s = String(o.card ?? '').trim(); if (!s) { if (words.innerHTML !== first) words.innerHTML = first; return; } const [a, b, c] = s.split(/\||\n/).map((x) => x.trim()); words.replaceChildren(...[['b', a], ['strong', b], ['span', c]].filter((x) => x[1]).map(([k, x]) => { const n = document.createElement(k); n.textContent = x; return n; })); }

  // ---- where everything hangs
  function lay() {
    const q = getComputedStyle(root); W = Math.round(parseFloat(q.width) || 0); H = Math.round(parseFloat(q.height) || 0); if (W < 20 || H < 20) return false; const thin = W < 640 || W < H * 0.9, say = (k, v) => root.style.setProperty(k, v);
    const small = clamp(Math.min(W * 0.0125, H * 0.024) + (thin ? 6 : 0), 11, 19); say('--small', `${small}px`); card.style.width = `${(small * (thin ? 14.5 : 15)).toFixed(1)}px`; const cw = card.offsetWidth, ch = card.offsetHeight;
    let h = thin ? Math.min(H * 0.36, W * 0.66) : H * 0.56, w = h * 0.76; const side = clamp(W * 0.045, 16, 72); say('--side', `${side}px`); let x = thin ? Math.max(side + w / 2, W * 0.40) : W * 0.5, y = thin ? H * 0.12 + h / 2 : H * 0.51; G.pin = clamp(h * 0.125, 13, 62); G.wire = Math.max(G.pin * 0.9, h * 0.10); G.x = Math.round(x); G.y = Math.round(y + G.wire * 0.35); G.hw = Math.round(w / 2); G.hh = Math.round(h / 2); G.px = G.x; G.py = G.y - G.hh - G.wire;
    let cx = G.x + G.hw + clamp(W * 0.035, 14, 60), cy = G.y + G.hh - ch - h * 0.06; if (thin || cx + cw > W - side) { cx = Math.min(W - side - cw, G.x + G.hw - cw * 0.35); cy = G.y + G.hh + Math.max(14, H * 0.03); } G.card = [Math.round(cx), Math.round(cy), cw, ch]; card.style.translate = `${G.card[0]}px ${G.card[1]}px`; place.style.cssText = `translate:${G.x - G.hw}px ${G.y - G.hh}px;width:${G.hw * 2}px;height:${G.hh * 2}px`;
    const room = thin ? W - side * 2 : G.x - G.hw - side * 1.6; let big = thin ? clamp(W * 0.13, 24, 72) : clamp(Math.min(W * 0.072, H * 0.15), 24, 132); say('--room', `${room}px`); const under = thin ? H - (G.card[1] + ch) - side * 1.6 : H * 0.62; for (let i = 0; i < 14; i++) { say('--big', `${big}px`); if ((line.offsetHeight <= under && line.scrollWidth <= room + 1) || big <= 14) break; big *= 0.9; } line.style.display = line.offsetHeight > under + 4 && under < 20 ? 'none' : ''; return true;
  }
  function dye() { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden;color:var(--ground)'; root.append(probe); x.fillStyle = '#8a2c1b'; x.fillStyle = getComputedStyle(probe).color; x.fillRect(0, 0, 1, 1); probe.remove(); ink.wall = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((a) => { a /= 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4; }); }

  // ---- drawing
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) return false;
    for (const [k, s] of [['wall', WALL], ['light', LIGHT]]) { const g = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, s]]) { const h = gl.createShader(t); gl.shaderSource(h, x); gl.compileShader(h); gl.attachShader(g, h); gl.deleteShader(h); } gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || 'link'); const u = {}; P[k] = { g, u: (n) => u[n] ??= gl.getUniformLocation(g, n) }; }
    T.pic = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.pic); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([90, 40, 30, 255])); T.box = gl.createFramebuffer(); return true;
  }
  function plaster() { // the wall, once for every size
    const q = clamp(devicePixelRatio || 1, 1, 2), w = Math.round(W * q), h = Math.round(H * q); canvas.width = w; canvas.height = h; gl.bindFramebuffer(gl.FRAMEBUFFER, T.box); [['slope', gl.RGB10_A2, gl.UNSIGNED_INT_2_10_10_10_REV], ['paint', gl.RGBA8, gl.UNSIGNED_BYTE]].forEach(([k, f, t], i) => { if (T[k]) gl.deleteTexture(T[k]); T[k] = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T[k]); gl.texImage2D(gl.TEXTURE_2D, 0, f, w, h, 0, gl.RGBA, t, null); for (const s of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, s, gl.NEAREST); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, T[k], 0); });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, w, h); const { g, u } = P.wall; gl.useProgram(g); gl.uniform4f(u('size'), W, H, w / W, 0); gl.uniform4f(u('spot'), G.x, G.y, G.hw, G.hh); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function draw() {
    if (!gl) return; const { g, u } = P.light; gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(g); ['slope', 'paint', 'pic'].forEach((k, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, T[k]); gl.uniform1i(u(k), i); }); gl.activeTexture(gl.TEXTURE0);
    const t = S.t, thin = W < H * 0.9, slant = lerp(0.60, 0.17, t) + S.tall * 0.10, f = (a, b, c) => t < 0.5 ? lerp(a, b, t * 2) : lerp(b, c, t * 2 - 1), sky = [f(1, 1, 1), f(0.92, 0.82, 0.52), f(0.76, 0.55, 0.20)], power = S.open * lerp(1, 0.86, t);
    gl.uniform4f(u('size'), W, H, canvas.width / W, 0); gl.uniform3f(u('wall'), ...ink.wall); gl.uniform3f(u('sun'), -1, -slant, lerp(0.86, 0.40, t)); gl.uniform3f(u('sunlight'), ...sky.map((a) => a * 3.1));
    gl.uniform4f(u('beam'), W * lerp(thin ? 0.30 : 0.43, thin ? 0.72 : 0.68, t) - (1 - S.open) * W * 0.32, H * lerp(0.60, 0.42, t) - (1 - S.open) * H * 0.12 + S.tall * H * 0.10, W * lerp(thin ? 0.32 : 0.18, thin ? 0.52 : 0.33, t), H * lerp(0.47, 0.40, t)); gl.uniform4f(u('more'), slant, lerp(3.4, 6.5, t), power, 0);
    gl.uniform4f(u('card'), G.card[0] + G.card[2] / 2, G.card[1] + G.card[3] / 2, G.card[2] / 2, G.card[3] / 2); gl.uniform4f(u('pin'), G.px, G.py, G.pin, 0); gl.uniform4f(u('hang'), G.hw, G.hh, G.wire, A.high); gl.uniform4f(u('swing'), Math.cos(A.ang), Math.sin(A.ang), A.drop, A.there || A.going ? 1 : 0); gl.uniform4f(u('spot'), G.x, G.y, G.hw, G.hh);
    const a = wide[0] / (wide[1] || 1) || 1, b = (G.hw / G.hh); gl.uniform2f(u('crop'), a > b ? b / a : 1, a > b ? -1 : -a / b); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- the sun follows the pointer; a picture swings on its hook until it hangs
  function frame(now) {
    raf = 0; if (dead || !begun) return; const dt = clamp((now - last) / 1000, 0.001, 0.034); last = now; let busy = false;
    if (S.open < 1) { S.time = Math.min(1, (S.time ?? 0) + dt / 1.5); S.open = 1 - (1 - S.time) ** 3; busy = true; } const e = 1 - Math.exp(-dt * 5.5); if (Math.abs(S.at - S.t) > 0.0006 || Math.abs(S.up - S.tall) > 0.002) { S.t += (S.at - S.t) * e; S.tall += (S.up - S.tall) * e; busy = true; } else { S.t = S.at; S.tall = S.up; }
    if (A.there) { for (let i = 0; i < 4; i++) { const d = dt / 4; A.v += (-A.ang * 58 - A.v * 1.9 + 0.012 * 58) * d; A.ang += A.v * d; A.vz += ((22 - A.high) * 420 - A.vz * 36) * d; A.high = Math.max(22, A.high + A.vz * d); } if (Math.abs(A.v) > 0.004 || Math.abs(A.ang - 0.012) > 0.0006 || Math.abs(A.high - 22) > 0.1) busy = true; else { A.ang = 0.012; A.v = 0; A.high = 22; A.vz = 0; } }
    if (A.going) { A.vy += 3400 * dt; A.drop += A.vy * dt; A.ang += A.v * dt; busy = true; if (A.drop > H + G.hh * 2) A.going = false; } draw(); if (busy) wake();
  }
  const wake = () => { if (!raf && begun && !dead) { if (performance.now() - last > 60) last = performance.now() - 16; raf = requestAnimationFrame(frame); } }, home = () => clamp(Number(o.time) || 0, 0, 100) / 100;
  function begin(still) { if (!lay()) return; if (gl) plaster(); begun = true; S.t = S.at = home(); S.up = S.tall = 0; if (still || calm()) { S.open = 1; draw(); } else { S.open = 0; S.time = 0; draw(); wake(); } }
  const src = () => kept?.getAttribute('src') || ''; // only its address is read: the picture itself is fetched when somebody hangs it
  function hang() {
    if (!gl) return; if (A.there) { A.there = false; place.setAttribute('aria-pressed', 'false'); if (calm()) { draw(); return; } Object.assign(A, { going: true, vy: 60, drop: 0, v: 0.9 }); wake(); return; } const own = src(), list = own === OWN || !own ? [OWN, ...MORE] : [own], url = list[turn++ % list.length], pic = new Image(); pic.crossOrigin = 'anonymous'; place.setAttribute('aria-pressed', 'true');
    pic.onload = () => { if (dead || !gl) return; wide = [pic.naturalWidth, pic.naturalHeight]; const c = document.createElement('canvas'), k = Math.min(1, 1400 / Math.max(...wide)); c.width = Math.max(1, Math.round(wide[0] * k)); c.height = Math.max(1, Math.round(wide[1] * k)); c.getContext('2d').drawImage(pic, 0, 0, c.width, c.height); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.pic); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); } catch { return; } finally { gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); } gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); Object.assign(A, { there: true, going: false, drop: 0, vy: 0, ang: calm() ? 0.012 : -0.16, v: 0, high: calm() ? 22 : 190, vz: 0 }); if (calm()) draw(); else wake(); }; pic.onerror = () => { place.setAttribute('aria-pressed', 'false'); }; pic.src = url;
  }
  on(place, 'click', hang);
  on(root, 'pointermove', (e) => { if (!begun || calm() || e.pointerType === 'touch') return; clearTimeout(back); const r = root.getBoundingClientRect(); S.at = clamp((e.clientX - r.left) / (r.width || 1), 0, 1); S.up = clamp((e.clientY - r.top) / (r.height || 1), 0, 1) * 2 - 1; wake(); }); on(root, 'pointerleave', () => { if (!begun || calm()) return; back = setTimeout(() => { S.at = home(); S.up = 0; wake(); }, 250); });

  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H) && lay() && gl) { plaster(); draw(); } }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  const other = new MutationObserver(() => { turn = 0; if (begun && A.there) { A.there = false; hang(); } }); if (kept) other.observe(kept, { attributes: true, attributeFilter: ['src'] });
  write(); dye(); try { if (!setup()) root.classList.add('is-flat'); } catch { gl = null; root.classList.add('is-flat'); } on(canvas, 'webglcontextlost', () => { gl = null; root.classList.add('is-flat'); }); size.observe(root); sight.observe(root);
  const again = () => { if (begun && !dead) { const was = JSON.stringify(G); if (lay() && gl) { if (was !== JSON.stringify(G)) plaster(); draw(); } } }; if (document.fonts) { document.fonts.ready.then(again); on(document.fonts, 'loadingdone', again); }

  return {
    update(next) { const was = o; o = { ...o, ...next }; write(); dye(); if (!begun) return; if (was.time !== o.time) S.t = S.at = home(); S.open = 1; again(); draw(); },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); other.disconnect(); cancelAnimationFrame(raf); clearTimeout(back); if (gl) { for (const k of ['pic', 'slope', 'paint']) if (T[k]) gl.deleteTexture(T[k]); gl.deleteFramebuffer(T.box); for (const k in P) gl.deleteProgram(P[k].g); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.remove(); root.classList.remove('is-flat'); for (const k of ['--small', '--side', '--room', '--big']) root.style.removeProperty(k); for (const n of [place, card, line]) n.removeAttribute('style'); place.setAttribute('aria-pressed', 'false'); words.innerHTML = first; },
  };
}
