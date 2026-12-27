// Three lamps, a white wall, a few white solids. Every point of the picture asks each lamp: can I see you, and how much of you? The colours are what is left over.
const TONE = [[0.90, 0.07, 0.025], [0.05, 0.79, 0.135], [0.05, 0.14, 0.84]]; // red, green and blue light, in linear numbers: together exactly 1, 1, 1
const FULL = 0.93, ROOM = 0.0065; // how bright white is, and what is left where no lamp reaches
const FAR = 16, EYE = 1.62, AIM = [0, 1.3, 0], LENS = 0.47; // camera distance and height, where the lamps look, how high their lenses stand
const RING = 0, BALL = 1, CONE = 2, MARK = 3;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const VERT = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
uniform vec4 view; uniform vec3 eye; uniform vec4 lamp[3], ball[4], solid[4]; uniform vec3 tone[3], aim, sum, gate; uniform int kind[4], many; uniform float soft; uniform sampler2D glyph; uniform vec3 field;
out vec4 o;
float dd(vec2 v) { return dot(v, v); }
float cone(vec3 p, float h, float r1, float r2) {
  vec2 q = vec2(length(p.xz), p.y), k1 = vec2(r2, h), k2 = vec2(r2 - r1, 2. * h), ca = vec2(q.x - min(q.x, q.y < 0. ? r1 : r2), abs(q.y) - h), cb = q - k1 + k2 * clamp(dot(k1 - q, k2) / dd(k2), 0., 1.);
  return (cb.x < 0. && ca.y < 0. ? -1. : 1.) * sqrt(min(dd(ca), dd(cb)));
}
float box(vec3 p, vec3 b) { p = abs(p) - b; return length(max(p, 0.)) + min(max(p.x, max(p.y, p.z)), 0.); }
float sdf(int i, vec3 p) {
  vec4 s = solid[i]; p -= vec3(s.x, 0., s.y); float c = cos(s.w), n = sin(s.w); p.xz = mat2(c, n, -n, c) * p.xz;
  if (kind[i] == 0) { float r = s.z * .17; p.y -= s.z; vec2 q = abs(vec2(length(p.xy) - s.z + r, p.z)) - vec2(r - .02, r * 1.15); return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .02; }
  if (kind[i] == 1) return length(p - vec3(0., s.z, 0.)) - s.z;
  if (kind[i] == 2) return cone(p - vec3(0., s.z * 1.34, 0.), s.z * 1.34 - .012, s.z - .012, .004) - .012;
  p.y -= s.z * .5; vec2 u = p.xy / s.z, e = max(abs(u) - field.xy, 0.); float d = (texture(glyph, u / field.xy * .5 + .5).r + length(e)) * s.z; vec2 w = vec2(d, abs(p.z) - s.z * field.z) + .012;
  return min(max(w.x, w.y), 0.) + length(max(w, 0.)) - .012;
}
// how much of a lamp can be seen from here: 1 all of it, 0 nothing. The lamp is a disc, so edges get softer the further the shadow falls
float seen(vec3 P, vec3 L, float blur) {
  vec3 d = L - P; float T = length(d), s = soft / T, v = 1.; d /= T;
  for (int i = 0; i < many; i++) {
    vec4 b = ball[i]; vec3 q = b.xyz - P; float at = dot(q, d), off = length(q - d * at), w = max(at, .02) * s + blur, R = b.w + w, x = 1.;
    if (off > R || at < -b.w || at > T) continue;
    if (kind[i] == 1) { if (at <= 0.) continue; x = (off - b.w) / w; }
    else { float half_ = sqrt(R * R - off * off), t = max(at - half_, .012), end = at + half_, was = 1e4; for (int k = 0; k < 42 && t < end; k++) { float h = sdf(i, P + d * t), y = h > 0. && was > 0. ? h * h / (2. * was) : 0., g = h > 0. ? sqrt(max(h * h - y * y, 0.)) : h; x = min(x, g / (max(t - y, .005) * s + blur)); if (x < -1.) break; was = h; t += clamp(abs(h) * .9, .017, .25); } }
    x = clamp(x, -1., 1.); v *= .25 * (1. + x) * (1. + x) * (2. - x);
  }
  return v;
}
// the light of one lamp here, before anything stands in its way: a round pool with a soft edge
float pool(int i, vec3 P) { vec3 a = normalize(aim - lamp[i].xyz), d = P - lamp[i].xyz; float z = dot(d, a), r = length(d - a * z) / z, near = dot(aim - lamp[i].xyz, aim - lamp[i].xyz) / dot(d, d); return lamp[i].w * pow(near, .3) * smoothstep(gate.y, gate.x, r); }
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
vec3 wall(vec3 P, float blur) {
  vec3 c = vec3(0.); vec2 g = vec2(0.); if (blur == 0.) { float e = .012, a = lump(P.xy * 34.) + .5 * lump(P.xy * 71.); g = vec2(lump((P.xy + vec2(e, 0.)) * 34.) + .5 * lump((P.xy + vec2(e, 0.)) * 71.) - a, lump((P.xy + vec2(0., e)) * 34.) + .5 * lump((P.xy + vec2(0., e)) * 71.) - a) * .05; }
  for (int i = 0; i < 3; i++) { float l = pool(i, P); if (l > .003) { vec3 d = normalize(lamp[i].xyz - P); c += tone[i] * l * (1. - dot(g, d.xy)) * seen(P, lamp[i].xyz, blur); } }
  return c * (.72 + .28 * smoothstep(0., .22, P.y)) + ${ROOM};
}
vec3 plaster(vec3 P, vec3 n) {
  vec3 c = vec3(0.); for (int i = 0; i < 3; i++) { vec3 d = normalize(lamp[i].xyz - P); float k = dot(n, d); if (k > 0.) c += tone[i] * pool(i, P) * k * 1.06 * seen(P + n * .012, lamp[i].xyz, 0.); }
  return c * .88 + sum * (.17 * pow(clamp(.55 - .5 * n.z, 0., 1.), 2.) + .012 + .02 * n.y);
}
void solids(inout vec3 c, vec3 O, vec3 r, float px) { // from the back to the front; an edge covers as much of a pixel as it really does
  for (int i = 0; i < many; i++) {
    vec4 b = ball[i]; vec3 q = b.xyz - O; float at = dot(q, r), off = length(q - r * at), R = b.w + px * at; if (at < 0. || off > R) continue;
    float half_ = sqrt(R * R - off * off), t = max(at - half_, .004), end = at + half_, best = 9., tb = t; bool hit = false;
    for (int k = 0; k < 64 && t < end; k++) { float h = sdf(i, O + r * t); if (h / t < best) { best = h / t; tb = t; } if (h < .0009) { hit = true; break; } t += max(h * .94, .0016); }
    float a = hit ? 1. : clamp(1. - best / px, 0., 1.); if (a <= 0.) continue;
    vec3 P = O + r * tb; vec2 e = vec2(kind[i] == 3 ? .0085 : .0022, 0.); vec3 n = normalize(vec3(sdf(i, P + e.xyy) - sdf(i, P - e.xyy), sdf(i, P + e.yxy) - sdf(i, P - e.yxy), sdf(i, P + e.yyx) - sdf(i, P - e.yyx)));
    c = mix(c, plaster(P, n), a);
  }
}
// a stage lamp seen from behind: housing with cooling fins, four doors, a yoke on a round foot, a jewel in its colour. x is the distance, y the material
vec2 body(vec3 p, vec3 f) {
  float len = length(p.xy), fin = smoothstep(.2, .5, abs(fract(p.z * 21.) - .5)) * smoothstep(-.34, -.32, p.z) * smoothstep(-.10, -.12, p.z), d = max(len - .15 + fin * .013, abs(p.z + .155) - .205);
  d = min(max(d, len + abs(p.z + .155) - .335), max(len - .182, abs(p.z - .062) - .022)); d = min(d, max(len - .168, abs(p.z - .025) - .03));
  vec2 q = abs(p.xy); if (q.x > q.y) q = q.yx; vec2 v = vec2(q.y - .172, p.z - .08); v = vec2(v.x * .53 + v.y * .848, v.x * .848 - v.y * .53); d = min(d, box(vec3(q.x, v.x - .085, v.y), vec3(.105 + v.x * .30, .085, .0035)));
  float y = box(vec3(abs(f.x) - .205, f.y - ${LENS} * .5 - .01, f.z + .14), vec3(.006, ${LENS} * .5, .026)); y = min(y, box(vec3(f.x, f.y - .045, f.z + .14), vec3(.21, .006, .026))); y = min(y, max(length(vec2(f.x, f.z + .14)) - .165, abs(f.y - .014) - .014));
  y = min(y, max(length(vec2(f.y - ${LENS}, f.z + .14)) - .03, abs(abs(f.x) - .215) - .018)); d = min(d, y);
  float jewel = length((p + vec3(0., 0., .356)) * vec3(1., 1., 1.7)) / 1.35 - .040; return jewel < d ? vec2(jewel, 1.) : vec2(d, 0.);
}
void lamps(inout vec3 c, vec3 O, vec3 r, float px) {
  for (int i = 0; i < 3; i++) {
    vec3 L = lamp[i].xyz, m = vec3(L.x, .27, L.z + .08), q = m - O; float at = dot(q, r), off = length(q - r * at), R = .53 + px * at; if (at < 0. || off > R) continue;
    vec3 a = normalize(aim - L), s = normalize(cross(vec3(0., 1., 0.), a)), u = cross(a, s), h = normalize(vec3(a.x, 0., a.z)); mat3 M = mat3(s, u, a), F = mat3(s, vec3(0., 1., 0.), h); vec3 foot = vec3(L.x, 0., L.z);
    float half_ = sqrt(R * R - off * off), t = max(at - half_, .004), end = at + half_, best = 9., tb = t; bool hit = false;
    for (int k = 0; k < 72 && t < end; k++) { vec3 P = O + r * t; float d = body((P - L) * M, (P - foot) * F).x; if (d / t < best) { best = d / t; tb = t; } if (d < .0008) { hit = true; break; } t += max(d * .8, .0014); }
    float k = hit ? 1. : clamp(1. - best / px, 0., 1.); if (k <= 0.) continue;
    vec3 P = O + r * tb, n = vec3(0.); for (int j = 0; j < 4; j++) { vec3 e = .5773 * (2. * vec3(((j + 3) >> 1) & 1, (j >> 1) & 1, j & 1) - 1.), Q = P + e * .0042; n += e * body((Q - L) * M, (Q - foot) * F).x; } n = normalize(n);
    vec3 b = reflect(r, n); float fr = .045 + .955 * pow(1. - clamp(-dot(n, r), .2, 1.), 5.), lit = 0.;
    if (b.z < 0.) { vec2 w = (P - b * P.z / b.z).xy; lit = smoothstep(4.4, 1.6, length(w * vec2(.8, 1.) - aim.xy)) * (w.y < 0. ? .3 : 1.); } // the black paint mirrors the lit wall
    vec3 k2 = sum * lit * fr * .85 + sum * .020 * clamp(.2 - n.z, 0., 1.) + vec3(.10, .105, .115) * smoothstep(.55, .98, dot(b, normalize(vec3(-.55, .72, .42)))) + .006 * (1. + n.y);
    if (body((P - L) * M, (P - foot) * F).y > .5) k2 = tone[i] * (.05 + .10 * max(n.y, 0.) + 1.05 * lamp[i].w * (.55 + .45 * clamp(-dot(n, r), 0., 1.))) + .5 * smoothstep(.93, .97, dot(b, normalize(vec3(-.4, .75, .5))));
    c = mix(c, k2, k);
  }
}
void main() {
  vec2 at = (gl_FragCoord.xy - view.xy) / view.z; vec3 r = normalize(vec3(at, 0.) - eye), c; float px = 1. / (view.z * length(vec3(at, 0.) - eye));
  if (at.y >= 0.) c = wall(vec3(at, 0.), 0.);
  else { // the floor is black lacquer: it shows the room upside down, a little softer
    vec3 P = eye + r * (eye.y / -r.y), m = vec3(r.x, -r.y, r.z), W = P - m * P.z / m.z; float away = length(W - P); c = wall(W, .012 + .006 * away); solids(c, P, m, px * 1.6 + .0009); lamps(c, P, m, px * 1.3);
    c = c * (.04 + .96 * pow(1. - m.y, 5.)) * .46 * smoothstep(-.02, .05, P.z + .02) + .0025;
  }
  solids(c, eye, r, px); lamps(c, eye, r, px);
  c = min(c * ${FULL}, 1.); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c + (rnd(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

/** Distance to the edge of a drawn letter, in pixels: outside above 0, inside below. */
function distances(alpha, n) {
  const run = (f) => { const d = new Float32Array(f.length), v = new Int32Array(f.length), z = new Float32Array(f.length + 1); let k = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < f.length; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * (q - r)); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; } k = 0; for (let q = 0; q < f.length; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; } return d; };
  const both = [1, 0].map((side) => { const g = Float32Array.from(alpha, (a) => { const x = side ? 0.5 - a : a - 0.5; return a <= 0 || a >= 1 ? (side ? (a >= 1 ? 0 : 1e12) : (a <= 0 ? 0 : 1e12)) : Math.max(0, x) ** 2; }); const col = new Float32Array(n); for (let x = 0; x < n; x++) { for (let y = 0; y < n; y++) col[y] = g[y * n + x]; const d = run(col); for (let y = 0; y < n; y++) g[y * n + x] = d[y]; } for (let y = 0; y < n; y++) g.set(run(g.slice(y * n, y * n + n)), y * n); return g; });
  return Float32Array.from(alpha, (_, i) => Math.sqrt(both[0][i]) - Math.sqrt(both[1][i]));
}

export function mount(root, options = {}) {
  let o = { red: 100, green: 100, blue: 100, spread: 50, softness: 10, mark: '&', page: 'Black core', ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage = root.querySelector('.mt-coloured-shadows__stage'), said = root.querySelector('.mt-coloured-shadows__sr'), lampKeys = [...stage.querySelectorAll('.mt-coloured-shadows__lamp')], solidKeys = [...stage.querySelectorAll('.mt-coloured-shadows__solid')], fields = [...root.querySelectorAll('.mt-coloured-shadows__chart button')];
  const NAMES = ['red', 'green', 'blue'], WAYS = [[1, 1, 1], [1, 1, 0], [1, 0, 1], [0, 1, 1], [1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]], WORDS = ['White', 'Yellow', 'Pink', 'Light blue', 'Red', 'Green', 'Blue', 'Black'], row = root.querySelector('.mt-coloured-shadows__chart');
  const lamps = [{ x: -2.1, z: 5.5 }, { x: 0.4, z: 5 }, { x: 2.2, z: 5.6 }].map((l) => ({ ...l, at: null, w: 0 }));
  const things = [{ kind: RING, x: -0.5, z: 2.05, s: 0.72, turn: -0.34 }, { kind: BALL, x: 2.17, z: 1.5, s: 0.31, turn: 0 }, { kind: CONE, x: 1.42, z: 1.6, s: 0.4, turn: 0 }, { kind: MARK, x: -1.92, z: 1.3, s: 1.06, turn: 0.36 }];
  const canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); stage.prepend(canvas);
  let gl = null, prog = null, tex = null, U = {}, W = 0, H = 0, S = 100, cx = 0, cy = 0, raf = 0, last = 0, dead = false, begun = false, t0 = 0, fine = 0, held = null, field = [0.5, 0.5, 0.13], waits = 0, slow = 0;
  const later = () => { if (!raf && !dead && gl && begun) raf = requestAnimationFrame(frame); };

  // ---- where things are in the picture
  const spread = () => clamp(o.spread, 0, 100) / 50, lampX = (l) => { const most = Math.max(0.3, W / S / 3.05 - 0.36); return l.at ? l.at[0] : clamp(l.x * spread() * Math.min(1, most / 2.1), -most, most); }, lampZ = (l) => (l.at ? l.at[1] : l.z);
  const put = (x, y, z) => { const f = FAR / (FAR - z); return [cx + x * f * S, cy - (EYE + (y - EYE) * f) * S, f * S]; };
  const floorAt = (px, py) => { const f = (EYE - (cy - py) / S) / EYE; return [((px - cx) / S) / f, FAR - FAR / Math.max(f, 0.2)]; };
  const wordOf = () => [...String(o.mark ?? '').trim()].slice(0, 2).join(''), shown = () => things.filter((s) => s.kind !== MARK || wordOf()).sort((a, b) => a.z - b.z);
  function place() {
    const set = (el, a, b, c, d) => { for (const [k, v] of [['--x', a], ['--y', b], ['--w', c], ['--h', d]]) el.style.setProperty(k, `${v.toFixed(1)}px`); };
    lamps.forEach((l, i) => { const [x, y, f] = put(lampX(l), 0, lampZ(l)), w = Math.max(44, 0.5 * f), h = Math.max(44, 0.74 * f); set(lampKeys[i], x - w / 2, y - h + 0.03 * f, w, h); });
    things.forEach((s, i) => { const el = solidKeys[i]; el.hidden = s.kind === MARK && !wordOf(); const wide = (s.kind === MARK ? field[0] * 1.8 : 2) * s.s, tall = (s.kind === CONE ? 2.68 : s.kind === MARK ? 1 : 2) * s.s, [x, y, f] = put(s.x, 0, s.z), w = Math.max(40, wide * f), h = Math.max(40, tall * f); set(el, x - w / 2, y - h, w, h); });
  }
  function measure() {
    W = parseFloat(getComputedStyle(stage).width) || 0; H = parseFloat(getComputedStyle(stage).height) || 0; if (W < 8 || H < 8) return false;
    const low = H < 220; S = Math.min(H / (low ? 2.75 : 3.95), W / (W < 700 ? 5.3 : 7.2)); cx = W / 2; cy = H - (low ? 0.5 : 1.16 + Math.max(0, H / S - 4.2) * 0.36) * S; place(); return true;
  }
  function letter() {
    const w = wordOf(); if (!w || !gl) return; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.font = '400 100px "BBH Hegarty", sans-serif'; const m = x.measureText(w), k = Math.min(208 / Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent), 222 / Math.max(1, m.width));
    x.setTransform(k, 0, 0, k, n / 2, n / 2); x.textAlign = 'center'; const mid = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; x.fillText(w, 0, mid); const a = x.getImageData(0, 0, n, n).data, f = new Float32Array(n * n); for (let i = 0; i < f.length; i++) f[i] = a[i * 4 + 3] / 255;
    const tall = (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent) * k, d = distances(f, n), up = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let q = 0; q < n; q++) up[(n - 1 - y) * n + q] = d[y * n + q] / tall; field = [n / tall / 2, n / tall / 2, 0.13]; const wide = (m.width * k) / tall; things.at(-1).s = Math.min(1.06, 1.18 / wide); // two letters stand a little smaller, so they do not reach into the ring
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, n, n, 0, gl.RED, gl.FLOAT, up); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
  }

  // ---- the colours that are left over, as numbers for people
  const srgb = (v) => { v = clamp(v, 0, 1); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
  const mix = (way) => [0, 1, 2].map((c) => FULL * (ROOM + way.reduce((a, v, i) => a + v * TONE[i][c] * (clamp(o[NAMES[i]], 0, 100) / 100), 0)));
  function chart() { WAYS.forEach((way, i) => { const hex = `#${mix(way).map((v) => srgb(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`, el = fields[i]; if (!el) return; el.style.setProperty('--f', hex); el.dataset.hex = hex; if (!el.dataset.said) el.firstElementChild.textContent = hex; el.setAttribute('aria-label', `Copy ${WORDS[i].toLowerCase()}, ${hex}`); }); lampKeys.forEach((el, i) => el.setAttribute('aria-pressed', String(o[NAMES[i]] > 0)));
    const chosen = WORDS.findIndex((w) => String(o.page).startsWith(w)); row.style.gridTemplateColumns = WORDS.map((_, i) => `minmax(0, ${i === chosen ? 2.4 : 1}fr)`).join(' '); fields.forEach((el, i) => el.toggleAttribute('data-page', i === chosen)); } // the colour the page wears has the widest field

  // ---- drawing
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); if (!gl) return false; prog = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(prog, h); gl.deleteShader(h); } gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    for (const n of ['view', 'eye', 'lamp', 'ball', 'solid', 'tone', 'aim', 'sum', 'gate', 'kind', 'many', 'soft', 'glyph', 'field']) U[n] = gl.getUniformLocation(prog, n); tex = gl.createTexture(); letter(); return true;
  }
  function draw(sharp) {
    const r = Math.min(devicePixelRatio || 1, sharp ? 2 : slow > 4 ? 1 : 1.5), w = Math.round(W * r), h = Math.round(H * r); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h); gl.useProgram(prog); const list = shown(), sum = [0, 1, 2].map((c) => lamps.reduce((a, l, i) => a + l.w * TONE[i][c], 0));
    gl.uniform4f(U.view, cx * r, h - cy * r, S * r, 0); gl.uniform3f(U.eye, 0, EYE, FAR); gl.uniform4fv(U.lamp, lamps.flatMap((l) => [lampX(l), LENS, lampZ(l), l.w])); gl.uniform3fv(U.tone, TONE.flat()); gl.uniform3f(U.aim, ...AIM); gl.uniform3f(U.sum, ...sum); gl.uniform3f(U.gate, 0.58, 1.0, 0); gl.uniform1f(U.soft, 0.03 + (clamp(o.softness, 0, 100) / 100) ** 1.4 * 0.62);
    gl.uniform1i(U.many, list.length); gl.uniform1iv(U.kind, [0, 1, 2, 3].map((i) => list[i]?.kind ?? 1)); gl.uniform4fv(U.solid, [0, 1, 2, 3].flatMap((i) => (list[i] ? [list[i].x, list[i].z, list[i].s, list[i].turn] : [0, 0, 0.1, 0]))); gl.uniform3f(U.field, ...field);
    gl.uniform4fv(U.ball, [0, 1, 2, 3].flatMap((i) => { const s = list[i]; if (!s) return [0, -9, 0, 0.01]; const y = s.kind === CONE ? s.s * 1.18 : s.kind === MARK ? s.s * 0.5 : s.s, R = s.kind === CONE ? s.s * 1.56 : s.kind === MARK ? s.s * Math.hypot(field[0] * 0.92, 0.52) : s.kind === RING ? s.s * 1.035 : s.s; return [s.x, y, s.z, R]; }));
    gl.uniform1i(U.glyph, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // a weak computer draws coarser while things move, and sharp again at rest
  function frame(now) {
    raf = 0; if (dead) return; const dt = clamp(now - last, 1, 50); last = now; slow = clamp(slow + (dt > 21 ? 1 : -0.25), 0, 9); let moving = false;
    lamps.forEach((l, i) => { const goal = now - t0 < 160 + i * 330 ? 0 : clamp(o[NAMES[i]], 0, 100) / 100, step = calm() ? 1 : 1 - Math.exp(-dt / (goal > l.w ? 62 : 95)); if (now - t0 < 160 + i * 330) moving = true; if (Math.abs(goal - l.w) > 0.002) { l.w += (goal - l.w) * step; moving = true; } else l.w = goal; });
    if (moving || held?.moved) fine = now; const rest = now - fine > 90; draw(rest); if (!rest) later();
  }
  function wake() { fine = performance.now(); last = fine - 16; later(); }
  function begin() { begun = true; t0 = calm() ? -1e6 : performance.now(); wake(); }

  // ---- hands
  const limit = (x, z, lampish) => { const f = FAR / (FAR - z), side = W / S / 2 / f - 0.3; return [clamp(x, -Math.max(0.3, side), Math.max(0.3, side)), clamp(z, lampish ? 4.2 : 0.55, lampish ? 6.7 : 3.5)]; };
  function move(what, i, x, z) {
    if (what === 'lamp') lamps[i].at = limit(x, z, true); else { const s = things[i]; [x, z] = limit(x, z, false); for (const q of things) if (q !== s && (q.kind !== MARK || wordOf())) { const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz) || 0.01, near = (s.s + q.s) * 0.62; if (d < near) { x = q.x + (dx / d) * near; z = q.z + (dz / d) * near; } } [s.x, s.z] = limit(x, z, false); } place(); wake();
  }
  function flip(i) { const key = NAMES[i]; o = { ...o, [key]: o[key] > 0 ? 0 : 100 }; chart(); wake(); said.textContent = `${key} lamp ${o[key] ? 'on' : 'off'}`; root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { [key]: o[key] }, own: true } })); }
  const spot = (e) => { const r = stage.getBoundingClientRect(); return [((e.clientX - r.left) / (r.width || 1)) * W, ((e.clientY - r.top) / (r.height || 1)) * H]; };
  for (const [what, keys] of [['lamp', lampKeys], ['solid', solidKeys]]) keys.forEach((el, i) => {
    on(el, 'pointerdown', (e) => { if (e.button) return; const [x, y] = floorAt(...spot(e)), t = what === 'lamp' ? [lampX(lamps[i]), lampZ(lamps[i])] : [things[i].x, things[i].z]; held = { el, i, what, from: spot(e), foot: put(t[0], 0, t[1]), moved: false, x, y }; el.setPointerCapture?.(e.pointerId); el.classList.add('is-held'); });
    on(el, 'pointermove', (e) => { if (held?.el !== el) return; const [x, y] = spot(e), dx = x - held.from[0], dy = y - held.from[1]; if (!held.moved && Math.hypot(dx, dy) < 4) return; held.moved = true; move(what, i, ...floorAt(held.foot[0] + dx, held.foot[1] + dy)); });
    const drop = () => { if (held?.el !== el) return; el.classList.remove('is-held'); if (held.moved) el.dataset.dragged = '1'; held = null; wake(); }; on(el, 'pointerup', drop); on(el, 'pointercancel', drop);
    on(el, 'click', () => { if (el.dataset.dragged) { delete el.dataset.dragged; return; } if (what === 'lamp') flip(i); });
    on(el, 'keydown', (e) => { const step = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.15], ArrowDown: [0, 0.15] }[e.key]; if (!step) return; e.preventDefault(); const t = what === 'lamp' ? [lampX(lamps[i]), lampZ(lamps[i])] : [things[i].x, things[i].z]; move(what, i, t[0] + step[0], t[1] + step[1]); });
  });
  fields.forEach((el, i) => on(el, 'click', () => { navigator.clipboard?.writeText(el.dataset.hex).then(() => { said.textContent = `${el.dataset.hex} copied`; el.dataset.said = '1'; el.firstElementChild.textContent = 'Copied'; clearTimeout(waits); waits = setTimeout(() => { for (const f of fields) delete f.dataset.said; chart(); }, 1100); }, () => {}); }));

  const size = new ResizeObserver(() => { if (measure() && gl && begun) { place(); draw(true); wake(); } }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun && gl) begin(); });
  on(document.fonts, 'loadingdone', () => { if (gl) { letter(); place(); if (begun) wake(); } }); chart(); measure();
  if (setup()) { on(canvas, 'webglcontextlost', () => { gl = null; canvas.remove(); root.classList.add('is-flat'); }); place(); size.observe(stage); sight.observe(stage); } else { gl = null; canvas.remove(); root.classList.add('is-flat'); }

  return {
    update(next) { const was = o; o = { ...o, ...next }; if (was.spread !== o.spread) for (const l of lamps) l.at = null; if (was.mark !== o.mark) letter(); chart(); if (W) place(); if (begun) wake(); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); clearTimeout(waits); if (gl) { gl.deleteTexture(tex); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.remove(); root.classList.remove('is-flat'); for (const el of [...lampKeys, ...solidKeys]) { el.removeAttribute('style'); el.hidden = false; el.classList.remove('is-held'); } row.removeAttribute('style'); for (const el of fields) { el.removeAttribute('style'); el.removeAttribute('data-page'); el.removeAttribute('aria-label'); delete el.dataset.hex; delete el.dataset.said; } },
  };
}
