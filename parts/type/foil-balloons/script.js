// Foil balloons. Every letter is a flat outline that gets blown up: inside it the equation of a loaded soap film is solved (u), and the root of u is the height of the
// belly, round like a real balloon and without a ridge. Creases run from the seam inwards, each from its own place on the seam. One shader mirrors a drawn room in it.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const linear = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()), n = m ? parseInt(m[1], 16) : 0xd9713c; return [n >> 16, (n >> 8) & 255, n & 255].map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); };
const VERT = `#version 300 es
in vec2 p; uniform vec2 room, at, half_, shift; uniform vec4 turn; uniform float grow; out vec2 l;
void main() { l = p * half_; vec2 q = l * turn.zw * grow; q = mat2(turn.x, turn.y, -turn.y, turn.x) * q + at + shift; gl_Position = vec4(q.x / room.x * 2. - 1., 1. - q.y / room.y * 2., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float;
uniform vec2 room; uniform float fine; uniform vec3 foil, wall; out vec4 o;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y); }
vec3 screen(vec3 c) { c = 1. - exp(-1.3 * c); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
// How much of the window's light reaches a place on the wall: a soft, slanted patch.
float patchOf(vec2 q) { vec2 s = q / room - vec2(.36, .34); s.x += s.y * .55; s.x *= room.x / room.y * .62; float d = max(abs(s.x) - .34, abs(s.y) - .3); return smoothstep(.34, -.16, d); }
vec3 wallAt(vec2 q) { float g = noise(q * .012) * .5 + noise(q * .05) * .3 + noise(q * .6) * .2; return wall * (.34 + 1.25 * patchOf(q)) * (.9 + .2 * g); }`;
const WALL = `${HEAD}
void main() { vec2 q = vec2(gl_FragCoord.x, room.y * fine - gl_FragCoord.y) / fine; o = vec4(screen(wallAt(q)) + (hash(gl_FragCoord.xy) - .5) / 200., 1.); }`;
const SHADE = `${HEAD}
uniform sampler2D film, seam; uniform vec2 half_; uniform float dark; in vec2 l;
void main() { float a = texture(seam, l / half_ * .5 + .5).a; o = vec4(0., 0., 0., smoothstep(.02, .9, a) * dark); }`;
const FOIL = `${HEAD}
uniform sampler2D film, seam; uniform vec2 half_, at; uniform vec4 turn; uniform vec3 lean; uniform float unit, air, crease, seed, ring; in vec2 l;
// Creases: constant along the way in from the seam, so each one is a straight fold that starts at its own point of the seam.
float fold(vec2 p) {
  vec4 s = texture(seam, p / half_ * .5 + .5), g = texture(film, p / half_ * .5 + .5); vec2 b = s.xy; float d = s.z, slack = 1. - air;
  float out_ = length(g.yz) / (2. * sqrt(max(g.x, 1e-4) + dot(g.yz, g.yz) * .25)), calm = smoothstep(.22, .8 - .3 * slack, out_); // 0 on the ridge of the belly, 1 at the seam: no crease reaches the ridge
  float a = noise(b / unit * 11. + seed), c = noise(b / unit * 23. - seed), long_ = (.03 + .13 * noise(b / unit * 7. + 7. * seed) + .26 * slack) * unit;
  float deep = (1. - abs(2. * a - 1.)) * .62 + (1. - abs(2. * c - 1.)) * .38;
  float big = (noise(p / unit * 5.5 + seed * 3.) - .5) * slack * 1.5; // slack foil has wide soft dents too
  return unit * ((deep - .5) * (.018 + .05 * crease) * (1. + 1.4 * slack) * smoothstep(ring, ring + .03 * unit, d) * exp(-max(0., d - ring) / long_) * calm * step(.001, crease + slack) + big * .05 * smoothstep(ring, ring + .12 * unit, d));
}
float box(vec2 p, vec2 h, float soft) { vec2 d = abs(p) - h; return smoothstep(soft, -soft, max(d.x, d.y)); }
// The room: one tall window at the top left with its bars, a narrow lamp at the right, a warm floor, a dark ceiling.
vec3 roomAt(vec3 r) {
  float up = r.y + .05 * sin(r.x * 5.); vec3 high = mix(vec3(.3, .27, .23) + wall * .5, vec3(.035, .04, .045) + wall * .35, smoothstep(.0, .75, up)), low = mix(vec3(.95, .66, .42), vec3(.07, .032, .018), smoothstep(-.02, -.62, up));
  vec3 c = mix(low, high, smoothstep(-.035, .035, up)); c *= 1. - .8 * box(vec2(abs(r.x + .12) - .3, up + .06), vec2(.09, .09), .02); // the edge of the floor, and two dark chairs on it
  vec3 N = normalize(vec3(-.52, .5, .69)), U = normalize(cross(vec3(0, 1, 0), N)), V = cross(N, U); float f = dot(r, N);
  if (f > .05) { vec2 w = vec2(dot(r, U), dot(r, V)) / f; float pane = box(w, vec2(.4, .58), .035); pane *= 1. - .86 * box(vec2(w.x, 0.), vec2(.02, 1.), .018); pane *= 1. - .86 * box(vec2(0., abs(w.y) - .2), vec2(1., .016), .018); c += vec3(1., .95, .86) * pane * (4.6 + 2. * w.y); c += vec3(1., .9, .75) * .22 * exp(-dot(w, w) * 1.1); }
  N = normalize(vec3(.86, .1, .42)); U = normalize(cross(vec3(0, 1, 0), N)); V = cross(N, U); f = dot(r, N); if (f > .05) { vec2 w = vec2(dot(r, U), dot(r, V)) / f; c += vec3(1., .82, .62) * box(w, vec2(.1, .8), .09) * 1.15; }
  return c;
}
vec3 lit(vec2 l) {
  vec2 uv = l / half_ * .5 + .5; vec4 f = texture(film, uv), s = texture(seam, uv); float d = s.z;
  float e = .75 / fine, h0 = fold(l); vec2 folds = vec2(fold(l + vec2(e, 0.)) - h0, fold(l + vec2(0., e)) - h0) / e;
  float high = sqrt(max(f.x, 1e-3)); vec2 belly = f.yz / (2. * high + .02 * unit) * (.3 + .55 * air), slope = (belly * smoothstep(ring * .4, ring * 1.7, d) + folds);
  float rim = smoothstep(ring * .55, ring, d) * (1. - smoothstep(ring, ring * 1.6, d)); // the welded seam lies flat; where it meets the belly there is a small step
  vec3 n = normalize(vec3(-slope, 1.)); n = normalize(vec3(n.x * lean.y + n.z * lean.x, n.y, n.z * lean.y - n.x * lean.x)); n.xy = mat2(turn.x, turn.y, -turn.y, turn.x) * n.xy; n = normalize(vec3(n.x, n.y + lean.z * n.z, n.z));
  n.y = -n.y; vec2 q = at + l; vec3 v = normalize(vec3((q.x - room.x * .5) / room.y * .5, -(q.y - room.y * .5) / room.y * .5, 1.)), r = reflect(-v, n);
  float near = 1. - smoothstep(0., .9, d / (.09 * unit)), face = clamp(dot(n, v), 0., 1.);
  vec3 tint = mix(foil * 1.06, vec3(1.), .45 * pow(1. - face, 5.)), c = roomAt(r) * tint;
  c += foil * (.05 + .34 * max(0., dot(n, normalize(vec3(-.52, .5, .69))))) * (.6 + .6 * patchOf(q)); // foil is a little brushed: some light spreads
  c *= (1. - .36 * near) * (1. - .45 * rim); c *= .86 + .14 * smoothstep(-1., .4, n.y); c += foil * .22 * smoothstep(1.4 / fine, 0., abs(d - .9 / fine)) * smoothstep(.1, -.9, -n.y + .2);
  return screen(c);
}
void main() { // creases are finer than a pixel, so the mirror is asked four times for each one
  float d = texture(seam, l / half_ * .5 + .5).z, cover = clamp(.5 + d * fine * min(turn.z, turn.w), 0., 1.); if (cover < .004) discard;
  float e = .25 / fine; vec3 c = (lit(l + vec2(e, e * .4)) + lit(l + vec2(-e * .4, e)) + lit(l - vec2(e, e * .4)) + lit(l + vec2(e * .4, -e))) * .25; o = vec4(c * cover, cover);
}`;
const RIBBON_V = `#version 300 es
in vec4 v; uniform vec2 room; out vec2 k; void main() { k = v.zw; gl_Position = vec4(v.x / room.x * 2. - 1., 1. - v.y / room.y * 2., 0., 1.); }`;
const RIBBON_F = `${HEAD}
in vec2 k; void main() { float side = sin(k.y), shine = pow(abs(side), 6.); vec3 c = foil * (.1 + .5 * abs(side)) + vec3(1., .9, .75) * shine * .32; float a = smoothstep(1., .62, abs(k.x)); o = vec4(screen(c) * a, a); }`;

/** One letter: its outline on a small grid, the blown-up film in it, and for every place the nearest point of the seam. */
function* blow(sign, type, unit) {
  const cell = unit / 230, fat = unit * 0.014, room = unit * 0.16, pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const set = () => { pen.font = type.face; try { pen.fontStretch = type.stretch; } catch { /* Safari: none */ } }; set();
  const m = pen.measureText(sign), left = Math.max(0, m.actualBoundingBoxLeft), right = Math.max(m.width * 0.4, m.actualBoundingBoxRight), up = m.actualBoundingBoxAscent, down = m.actualBoundingBoxDescent;
  const wide = left + right + 2 * (fat + room), tall = up + down + 2 * (fat + room), w = Math.ceil(wide / cell), h = Math.ceil(tall / cell); pen.canvas.width = w; pen.canvas.height = h;
  set(); pen.setTransform(1 / cell, 0, 0, 1 / cell, (fat + room + left) / cell, (fat + room + up) / cell); pen.lineWidth = fat * 2; pen.lineJoin = 'round'; pen.fillText(sign, 0, 0); pen.strokeText(sign, 0, 0);
  const px = pen.getImageData(0, 0, w, h).data, n = w * h, ink = new Float32Array(n), u = new Float32Array(n); for (let i = 0; i < n; i++) ink[i] = px[i * 4 + 3] / 255; yield;
  // The film: a few dozen sweeps with over-relaxation are enough at this size.
  const inside = []; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (ink[y * w + x] > 0.5) inside.push(y * w + x);
  for (const i of inside) u[i] = 160; // a start that is nearly right
  for (let k = 0; k < 190; k++) { for (const i of inside) u[i] += 1.92 * ((u[i - 1] + u[i + 1] + u[i - w] + u[i + w] + 2) / 4 - u[i]); if (k % 10 === 9) yield; }
  // The nearest point of the seam, from inside and from outside.
  const big = Math.max(w, h), f = new Float64Array(big), v = new Int32Array(big), z = new Float64Array(big + 1), edge = new Uint8Array(n), ex = new Float32Array(n), ey = new Float32Array(n), mx = new Float32Array(n), my = new Float32Array(n), dist = new Float64Array(n), nx = new Int32Array(n), ny = new Int32Array(n);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, a = ink[i] > 0.5; if (a && !(ink[i - 1] > 0.5 && ink[i + 1] > 0.5 && ink[i - w] > 0.5 && ink[i + w] > 0.5)) { edge[i] = 1; const gx = ink[i - 1] - ink[i + 1] + (ink[i - w - 1] - ink[i - w + 1] + ink[i + w - 1] - ink[i + w + 1]) / 2, gy = ink[i - w] - ink[i + w] + (ink[i - w - 1] - ink[i + w - 1] + ink[i - w + 1] - ink[i + w + 1]) / 2, l = Math.hypot(gx, gy) || 1; ex[i] = x + (gx / l) * (ink[i] - 0.5); ey[i] = y + (gy / l) * (ink[i] - 0.5); mx[i] = gx / l; my[i] = gy / l; } }
  const line = (from, step, len, near) => { for (let i = 0; i < len; i++) f[i] = dist[from + i * step]; let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let i = 1; i < len; i++) { let s; do { const r = v[k]; s = (f[i] - f[r] + i * i - r * r) / (i - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = i; z[k] = s; z[k + 1] = 1e20; } k = 0; for (let i = 0; i < len; i++) { while (z[k + 1] < i) k++; const r = v[k]; dist[from + i * step] = f[r] + (i - r) * (i - r); near[from + i * step] = r; } };
  for (let i = 0; i < n; i++) dist[i] = edge[i] ? 0 : 1e10; for (let y = 0; y < h; y++) line(y * w, 1, w, nx); yield; for (let x = 0; x < w; x++) line(x, w, h, ny); yield;
  // A soft copy for the shadow.
  let soft = Float32Array.from(ink); const r = Math.round(w * 0.035) + 3, pass = (src, step, lines, jump, len) => { const out = new Float32Array(n); for (let a = 0; a < lines; a++) { let sum = 0; const o = a * jump; for (let i = -r; i <= r; i++) sum += i >= 0 && i < len ? src[o + i * step] : 0; for (let i = 0; i < len; i++) { out[o + i * step] = sum / (2 * r + 1); const add = i + r + 1, cut = i - r; sum += (add < len ? src[o + add * step] : 0) - (cut >= 0 ? src[o + cut * step] : 0); } } return out; };
  for (let k = 0; k < 2; k++) { soft = pass(soft, 1, h, w, w); soft = pass(soft, w, w, 1, h); } yield;
  const film = new Float32Array(n * 4), seam = new Float32Array(n * 4), c2 = cell * cell;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, j = i * 4, sy = ny[i], sx = nx[sy * w + x]; let best = 1e9, bx = x, by = y; for (let b = Math.max(0, sy - 1); b <= Math.min(h - 1, sy + 1); b++) for (let a = Math.max(0, sx - 1); a <= Math.min(w - 1, sx + 1); a++) { const c = b * w + a; if (!edge[c]) continue; const dx = x - ex[c], dy = y - ey[c], along = clamp(dy * mx[c] - dx * my[c], -0.6, 0.6), cx = ex[c] - my[c] * along, cy = ey[c] + mx[c] * along, q = (cx - x) ** 2 + (cy - y) ** 2; if (q < best) { best = q; bx = cx; by = cy; } } // the seam is a chain of short pieces, not of points
    film[j] = u[i] * c2; film[j + 1] = x && x < w - 1 ? ((u[i + 1] - u[i - 1]) / 2) * cell : 0; film[j + 2] = y && y < h - 1 ? ((u[i + w] - u[i - w]) / 2) * cell : 0; film[j + 3] = ink[i];
    seam[j] = bx * cell; seam[j + 1] = by * cell; seam[j + 2] = (ink[i] > 0 && ink[i] < 1 ? ink[i] - 0.5 : Math.sqrt(best) * (ink[i] > 0.5 ? 1 : -1)) * cell; seam[j + 3] = soft[i];
  }
  let foot = [0, 0]; for (let i = n - 1; i >= 0 && !foot[1]; i--) if (ink[i] > 0.5) { const y = Math.floor(i / w); let a = w, b = 0; for (let x = 0; x < w; x++) if (ink[(y - 3) * w + x] > 0.5) { if (x < a) a = x; if (b === 0 || x - b < 3) b = x; } foot = [((a + b) / 2) * cell - (w * cell) / 2, y * cell - (h * cell) / 2]; }
  return { w, h, foot, film, seam, half: [(w * cell) / 2, (h * cell) / 2], left: left + fat + room, up: up + fat + room, body: [left + right + 2 * fat, up + down + 2 * fat], step: m.width };
}

export function mount(root, options = {}) {
  let o = { foil: '#d9713c', wall: '#0c3a44', air: 92, crease: 55, ribbons: true, ...options };
  const words = root.querySelector('.mt-foil-balloons__words'), hand = root.querySelector('.mt-foil-balloons__hand'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const old = root.querySelector('.mt-foil-balloons__air'), canvas = old.cloneNode(false); old.replaceWith(canvas);
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' }), colours = () => { root.style.setProperty('--foil', o.foil); root.style.setProperty('--wall', o.wall); }, clear = () => { root.style.removeProperty('--foil'); root.style.removeProperty('--wall'); if (!root.getAttribute('style')) root.removeAttribute('style'); };
  colours(); if (!gl) return { update(n) { o = { ...o, ...n }; colours(); }, destroy: clear };
  const shader = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); return s; };
  const program = (a, b, name) => { const p = gl.createProgram(); gl.attachShader(p, shader(gl.VERTEX_SHADER, a)); gl.attachShader(p, shader(gl.FRAGMENT_SHADER, b)); gl.bindAttribLocation(p, 0, name); gl.linkProgram(p); const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const { name: k } = gl.getActiveUniform(p, i); u[k] = gl.getUniformLocation(p, k); } return { p, u }; };
  const P = { wall: program(`#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`, WALL, 'p'), shade: program(VERT, SHADE, 'p'), foil: program(VERT, FOIL, 'p'), ribbon: program(RIBBON_V, RIBBON_F, 'v') };
  const square = gl.createBuffer(), strip = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, square); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0);
  gl.getExtension('OES_texture_float_linear'); const full = !!gl.getExtension('OES_texture_float_linear');
  const sheet = (data, w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.texImage2D(gl.TEXTURE_2D, 0, full ? gl.RGBA32F : gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, data); return t; };

  let W = 0, H = 0, fine = 1, unit = 100, list = [], job = null, frame = 0, last = 0, seen = false, dead = false, age = 0, ready = false, shown = '', made = new Map(), key = '', point = null;

  /** Which rows let the letters stand largest. */
  function setting() {
    const s = getComputedStyle(words); let t = words.textContent.trim().replace(/\s+/g, ' ').slice(0, 28); if (s.textTransform === 'uppercase') t = t.toUpperCase(); if (s.textTransform === 'lowercase') t = t.toLowerCase();
    const pen = document.createElement('canvas').getContext('2d'), face = (px) => `${s.fontWeight} ${px}px ${s.fontFamily}`; pen.font = face(100); try { pen.fontStretch = s.fontStretch; } catch { /* Safari: none */ }
    const wide = (x) => ([...x].reduce((a, c) => a + (c === ' ' ? 24 : pen.measureText(c).width + 4), 0)) / 100, splits = (l, n) => { if (n === 1) return [[l.join(' ')]]; const out = []; for (let i = 1; i <= l.length - n + 1; i++) for (const rest of splits(l.slice(i), n - 1)) out.push([l.slice(0, i).join(' '), ...rest]); return out; };
    const l = t.split(' '); let best = { size: 0, lines: [t] }; for (let n = 1; n <= Math.min(3, l.length); n++) for (const lines of splits(l, n)) { const size = Math.min((W * 0.88) / Math.max(0.6, ...lines.map(wide)), (H * 0.74) / (0.96 + 0.86 * (n - 1))); if (size > best.size) best = { size, lines }; }
    return { lines: best.lines, size: best.size, face: face(best.size), stretch: s.fontStretch, wide };
  }
  function* fill() {
    const type = setting(), id = `${type.face}|${type.stretch}`; if (id !== key) { for (const m of made.values()) { gl.deleteTexture(m.a); gl.deleteTexture(m.b); } made = new Map(); key = id; }
    unit = type.size; const next = [], rows = type.lines.length, step = unit * 0.86, top = H * 0.47 - ((rows - 1) * step) / 2;
    for (const [r, line] of type.lines.entries()) {
      let x = (W - type.wide(line) * unit) / 2; const row = [];
      for (const c of line) {
        if (c === ' ') { x += unit * 0.24; continue; }
        if (!made.has(c)) { const made_ = yield* blow(c, type, unit); made_.a = sheet(made_.film, made_.w, made_.h); made_.b = sheet(made_.seam, made_.w, made_.h); made_.film = made_.seam = null; made.set(c, made_); yield; }
        const m = made.get(c), i = next.length, j = Math.sin(i * 12.9898 + r) * 0.5; // each hangs a little its own way
        const b = { c, m, hx: x + unit * 0.02 - m.left + m.half[0], hy: top + r * step + unit * 0.36 - m.up + m.half[1] + j * unit * 0.05, tilt: j * 0.11, r: m.body[0] / 2, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, t: 0, vt: 0, i, row: r, seed: 3.7 + i * 5.13, puff: 1, vp: 0 };
        row.push(b); next.push(b); x += m.step + unit * 0.04;
      }
    }
    return next;
  }
  function lay() {
    const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h || dead) return;
    W = w; H = h; fine = Math.min(2, devicePixelRatio || 1); colours(); job = fill(); run();
  }

  /** How full a letter is right now: they fill one after another when they arrive. */
  const filled = (b) => { const t = clamp((age - 0.1 - b.i * Math.min(0.09, 0.6 / Math.max(1, list.length))) / 0.95, 0, 1); return still.matches ? 1 : 1 - (1 - t) ** 3; };
  function draw() {
    const cw = Math.round(W * fine), ch = Math.round(H * fine); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; } gl.viewport(0, 0, cw, ch);
    const foil = linear(o.foil), wall = linear(o.wall), air = o.air / 100, use = (q) => { gl.useProgram(q.p); gl.uniform2f(q.u.room, W, H); if (q.u.fine) gl.uniform1f(q.u.fine, fine); if (q.u.foil) gl.uniform3fv(q.u.foil, foil); if (q.u.wall) gl.uniform3fv(q.u.wall, wall); return q.u; };
    gl.disable(gl.BLEND); gl.bindBuffer(gl.ARRAY_BUFFER, square); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); use(P.wall); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (o.ribbons) {
      use(P.ribbon); gl.bindBuffer(gl.ARRAY_BUFFER, strip); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
      for (const b of list) { // from the lowest point of the letter down to the floor, lagging behind the letter
        const f = filled(b), q = b.a + b.tilt, x0 = b.hx + b.x + b.m.foot[0] * Math.cos(q) - b.m.foot[1] * Math.sin(q), y0 = b.hy + b.y + b.m.foot[0] * Math.sin(q) + b.m.foot[1] * Math.cos(q) - unit * 0.03 + (1 - f) * H * 0.3, x1 = b.hx + b.x * 0.15 + Math.sin(b.seed) * unit * 0.2, y1 = H + 20, N = 40, half = Math.max(1.5, unit * 0.011), v = new Float32Array((N + 1) * 8);
        for (let i = 0; i <= N; i++) { const t = i / N, bend = Math.sin(t * 3.1) * b.x * 0.35 + Math.sin(t * 9 + b.seed) * unit * 0.02 * t, x = x0 + (x1 - x0) * t * t * (3 - 2 * t) + bend, y = y0 + (y1 - y0) * t, twist = t * (y1 - y0) / unit * 6 + b.seed, w = half * (0.45 + 0.55 * Math.abs(Math.sin(twist))); v.set([x - w - 0.6, y, -1, twist, x + w + 0.6, y, 1, twist], i * 8); }
        gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLE_STRIP, 0, (N + 1) * 2);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, square); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    }
    const order = [...list].sort((a, b) => a.row - b.row || (a.i % 2) - (b.i % 2)); // every second one hangs in front
    for (const b of order) {
      const f = filled(b), a = b.a + b.tilt, grow = (0.72 + 0.28 * f) * (1 + (b.puff - 1) * 0.5), turn = [Math.cos(a), Math.sin(a), Math.cos(b.t), 1], x = b.hx + b.x, y = b.hy + b.y + (1 - f) * H * 0.3;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, b.m.a); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b.m.b);
      const place = (q, sx, sy) => { const u = use(q); gl.uniform1i(u.film, 0); gl.uniform1i(u.seam, 1); gl.uniform2f(u.half_, ...b.m.half); gl.uniform2f(u.at, x, y); gl.uniform2f(u.shift, sx, sy); gl.uniform4f(u.turn, ...turn); gl.uniform1f(u.grow, grow); return u; };
      let u = place(P.shade, unit * 0.07, unit * 0.1); gl.uniform1f(u.dark, 0.62 * f); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      u = place(P.foil, 0, 0); gl.uniform3f(u.lean, Math.sin(b.t), Math.cos(b.t), clamp(b.vy * 0.0004, -0.3, 0.3)); gl.uniform1f(u.unit, unit); gl.uniform1f(u.air, clamp(air * (0.25 + 0.75 * f) * b.puff, 0.12, 1)); gl.uniform1f(u.crease, o.crease / 100); gl.uniform1f(u.seed, b.seed); gl.uniform1f(u.ring, unit * 0.02); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
  /** Light things: a soft pull back to their place, much air around them, and they push each other apart. */
  function move(dt) {
    let most = 0; const n = 4, h = dt / n;
    for (let k = 0; k < n; k++) {
      for (const b of list) { b.vx += (-b.x * 26 - b.vx * 3.1) * h; b.vy += (-b.y * 34 - b.vy * 3.6) * h; b.va += (-b.a * 30 - b.va * 3.2 + b.vx * 0.006) * h; b.vt += (-b.t * 22 - b.vt * 3 + b.vx * 0.012) * h; b.vp += ((1 - b.puff) * 160 - b.vp * 9) * h; }
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j], dx = b.hx + b.x - a.hx - a.x, dy = b.hy + b.y - a.hy - a.y, same = a.row === b.row, home = Math.hypot(b.hx - a.hx, b.hy - a.hy), least = Math.min(home * 0.97, same ? (a.r + b.r) * 0.94 : home * 0.94), d = Math.hypot(dx, dy) || 1; if (d >= least || home > unit * 1.7) continue;
        const ux = dx / d, uy = dy / d, over = least - d, hit = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy, p = over * 210 * h - Math.min(0, hit) * 0.62; a.vx -= ux * p; a.vy -= uy * p; b.vx += ux * p; b.vy += uy * p; const s = clamp(Math.min(0, hit) * -0.0011, 0, 0.3); a.vt += ux * s * 9; b.vt -= ux * s * 9; a.va -= uy * s * 5; b.va += uy * s * 5; a.vp -= s * 5; b.vp -= s * 5;
      }
      for (const b of list) { b.x += b.vx * h; b.y += b.vy * h; b.a += b.va * h; b.t = clamp(b.t + b.vt * h, -0.9, 0.9); b.puff = clamp(b.puff + b.vp * h, 0.55, 1.12); }
    }
    for (const b of list) most = Math.max(most, Math.abs(b.x) * 0.5, Math.abs(b.y) * 0.5, Math.abs(b.vx) * 0.12, Math.abs(b.vy) * 0.12, Math.abs(b.a) * 90, Math.abs(b.t) * 90, Math.abs(1 - b.puff) * 120, Math.abs(b.vt) * 20, Math.abs(b.va) * 20);
    return most > 0.25;
  }
  function tick(now) {
    frame = 0; const dt = Math.min(0.034, (now - last) / 1000 || 0.016); last = now;
    if (job) { const end = performance.now() + 7; let s; do s = job.next(); while (!s.done && performance.now() < end); if (!s.done) { if (ready) draw(); return run(); } const before = list; list = s.value; list.forEach((b, i) => { const was = before[i]; if (was && was.c === b.c) Object.assign(b, { x: was.x, y: was.y, vx: was.vx, vy: was.vy, a: was.a, t: was.t }); }); job = null; if (!ready) { ready = true; root.dataset.gl = 'on'; age = 0; } }
    if (!ready) return; age += dt; let busy = false; if (still.matches) { for (const b of list) Object.assign(b, { x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, t: 0, vt: 0, puff: 1, vp: 0 }); } else busy = move(dt) || age < 1.9;
    if (!busy) for (const b of list) Object.assign(b, { x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, t: 0, vt: 0, puff: 1, vp: 0 });
    draw(); if (busy) run();
  }
  const run = () => { if (!frame && seen && !dead) { if (performance.now() - last > 60) last = performance.now(); frame = requestAnimationFrame(tick); } };

  const where = (e) => { const r = root.getBoundingClientRect(), k = (root.offsetWidth || r.width) / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  const push = (b, ix, iy, ox) => { b.vx += ix; b.vy += iy; b.va += clamp((ox / b.r) * iy * 0.006, -2.5, 2.5); b.vt += clamp(ix * 0.006, -4, 4); };
  const over = (e) => { const [x, y] = where(e), now = performance.now(), was = point; point = { x, y, now }; if (!was || now - was.now > 120) return; const dt = Math.max(8, now - was.now) / 1000, vx = clamp((x - was.x) / dt, -1800, 1800), vy = clamp((y - was.y) / dt, -1800, 1800), force = e.buttons ? 0.3 : 0.11;
    for (const b of list) { const ox = b.hx + b.x - x, oy = b.hy + b.y - y; if (Math.abs(ox) > b.r * 1.05 || Math.abs(oy) > b.m.body[1] * 0.52) continue; push(b, vx * force, vy * force * 0.8, -ox); run(); } };
  const out = () => { point = null; };
  const down = (e) => { if (e.button) return; const [x, y] = where(e), b = [...list].sort((p, q) => Math.hypot(p.hx + p.x - x, p.hy + p.y - y) - Math.hypot(q.hx + q.x - x, q.hy + q.y - y))[0]; if (!b) return; b.vp -= 4.2; push(b, clamp((b.hx + b.x - x) * 2.2, -240, 240), clamp((b.hy + b.y - y) * 1.4 - 120, -300, 160), x - b.hx); run(); }; // a poke: it gives in and springs back
  const press = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return; const hit = e.key.length === 1 && e.key !== ' ' ? list.filter((b) => b.c.toLowerCase() === e.key.toLowerCase()) : [];
    if (hit.length) hit.forEach((b) => { b.vp -= 4; push(b, (b.i % 2 ? 1 : -1) * 320, -260, 10); });
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter') { const d = e.key === 'ArrowLeft' ? -1 : 1; list.forEach((b) => { push(b, d * (520 - b.i * 14), -60 * ((b.i % 3) - 1), 6); }); } else return;
    e.preventDefault(); run();
  };
  const gone = (e) => { e.preventDefault(); ready = false; };
  hand.addEventListener('pointermove', over); hand.addEventListener('pointerleave', out); hand.addEventListener('pointerdown', down); hand.addEventListener('keydown', press); canvas.addEventListener('webglcontextlost', gone);
  const size = new ResizeObserver(lay); size.observe(root); const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); eye.observe(root);
  const load = () => { const s = getComputedStyle(words), f = `${s.fontWeight} 60px ${s.fontFamily}`; if (f === shown) return; shown = f; if (!document.fonts.check(f, words.textContent || 'A')) document.fonts.load(f, words.textContent || 'A').then(() => { if (!dead) { key = ''; lay(); } }, () => {}); }; load();

  return {
    update(next) { o = { ...o, ...next }; load(); lay(); },
    destroy() {
      dead = true; cancelAnimationFrame(frame); size.disconnect(); eye.disconnect(); hand.removeEventListener('pointermove', over); hand.removeEventListener('pointerleave', out); hand.removeEventListener('pointerdown', down); hand.removeEventListener('keydown', press); canvas.removeEventListener('webglcontextlost', gone);
      gl.getExtension('WEBGL_lose_context')?.loseContext(); delete root.dataset.gl; clear(); canvas.removeAttribute('width'); canvas.removeAttribute('height');
    },
  };
}
