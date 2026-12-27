// Thick glaze on a pot. Colour is depth: light goes through the glass to the clay and back, so hollows and the rolled lower edge are darker. The cracks are worked out as they happen in the kiln: long ones first, every later one ends on an older one at a right angle.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const dice = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const HEAD = `#version 300 es
precision highp float; uniform vec4 size; // width, height, scale, unit
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
`;
// The pot without its cracks and without the mirrored window: these two change, the rest does not.
const POT = `${HEAD}
layout(location = 0) out vec4 colour; layout(location = 1) out vec4 way; uniform sampler2D word; uniform vec4 pour, drops[7]; uniform vec3 clay, deep, glass; // pour: height of the lower edge, thickness, how deep the word is cut
const vec3 LIGHT = vec3(-.44, -.60, .668), BODY = vec3(.84, .81, .74);
float melt(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * h * k / 6.; }
float edge(vec2 p) { float u = size.w; if (p.y < pour.x - 130. * u) return -130. * u; float d = p.y - pour.x - (lump(vec2(p.x * .0062 / u, 4.)) - .5) * 40. * u - (lump(vec2(p.x * .024 / u, 9.)) - .5) * 9. * u; for (int i = 0; i < 7; i++) { vec4 q = drops[i]; if (q.z <= 0.) continue; float x = q.x + sin(p.y * .017 / u + q.x) * 2.6 * u, y = clamp(p.y, pour.x - 40. * u, q.y), r = q.z * mix(.72, 1., smoothstep(pour.x, q.y, p.y)); d = melt(d, length(p - vec2(x, y)) - r, 40. * u); } return d; }
vec2 roll(vec2 p) { // how high the glaze stands: a flat skin that ends in a thick rolled lip; how much of it is lip
  float u = size.w, d = -edge(p), R = 24. * u, up = d <= 0. ? 0. : d < R ? sqrt(max(1. - pow(1. - d / R, 2.), 0.)) : 1., lip = exp(-pow((d - R * .95) / (R * 1.05), 2.)); for (int i = 0; i < 7; i++) { vec4 q = drops[i]; if (q.z > 0.) { vec2 w = (p - q.xy + vec2(0., q.z * .15)) / q.z; lip = max(lip, 1.15 * exp(-dot(w, w) * .7)); } } return vec2(up, lip * up); }
vec2 cut(vec2 p) { return texture(word, p / size.xy).rg; }
float skin(vec2 p) { float u = size.w; vec2 r = roll(p); return (r.x * (1. + .85 * r.y) * 15. * mix(.7, 1.2, pour.y * .6) - cut(p - vec2(0., 5. * u)).g * 4.6 * pour.z + (lump(p * .0062 / u) - .5) * 4.2 + (lump(p * .021 / u + 7.) - .5) * .32) * u; }
vec3 bend(vec2 p) { return vec3((p.x / size.x - .5) * 1.02, (p.y / size.y - .46) * .74, 0.); }
void main() {
  vec3 sum = vec3(0.); float cover = 0.; vec2 at = vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y) / size.z; float u = size.w, e = .9;
  vec3 n = normalize(vec3(bend(at).xy - vec2(skin(at + vec2(e, 0.)) - skin(at - vec2(e, 0.)), skin(at + vec2(0., e)) - skin(at - vec2(0., e))) / (2. * e), 1.));
  for (float a = 0.; a < 4.; a++) {
    vec2 j = (vec2(mod(a, 2.), floor(a / 2.)) - .5) * .5, p = at + (j + vec2(j.y, -j.x) * .5) / size.z; float d = edge(p); vec3 c;
    if (d < 0.) { // through the glaze to the clay and back
      vec2 r = roll(p), w = cut(p), v = cut(p - vec2(0., 5. * u)); float g = 1.1; vec2 s = vec2(cut(p + vec2(g, 0.)).r - cut(p - vec2(g, 0.)).r, cut(p + vec2(0., g)).r - cut(p - vec2(0., g)).r) / (2. * g) * 13. * pour.z * u; vec3 m = normalize(vec3(bend(p).xy + s, 1.)); float day = max(dot(m, LIGHT), 0.);
      float thick = pour.y * (r.x * (.94 + 1.35 * r.y) + pour.z * (2.75 * w.r - 1.30 * v.g) * r.x + (lump(p * .0062 / u) - .5) * .46 + (lump(p * .05 / u) - .5) * .05 + .34 * smoothstep(.35, 1., p.y / pour.x) - .12); thick = max(thick, .06);
      vec3 through = exp(-deep * thick); c = mix(clay * 1.25, BODY, smoothstep(1. * u, 15. * u, -d)) * through * (.34 + .98 * day) + glass * (.030 + .05 * day) * min(thick, 1.6); c *= mix(.62, 1., smoothstep(0., 9. * u, -d)); cover += .25; vec2 b = p / (31. * u), i = floor(b), f = fract(b) - .5 - (vec2(rnd(i), rnd(i + 40.)) - .5) * .7; c *= 1. - .34 * step(.62, rnd(i + 9.)) * smoothstep(1.3, .5, length(f) * 31. * u / (.6 + 1.0 * rnd(i + 3.)));
    } else { // bare clay below
      float ring = sin(p.y * .30 / u + lump(vec2(p.x * .003 / u, 2.)) * 5. + lump(p * vec2(.004, .02) / u) * 4.) * .5, grain = (lump(p * .8) - .5) * .7 + (lump(p * 2.1 + 5.) - .5) * .6; vec3 m = normalize(vec3(bend(p).xy + vec2(grain * .20, ring * .22 + grain * .20), 1.)); float day = max(dot(m, LIGHT), 0.); c = clay * (.8 + .30 * (lump(p * .013 / u + 3.) - .5) + .34 * grain + .05 * ring);
      c = mix(c, clay * vec3(1.5, .98, .62), exp(-d / (11. * u)) * .55); vec2 b = p / (8.5 * u), i = floor(b), f = fract(b) - .5 - (vec2(rnd(i + 11.), rnd(i + 50.)) - .5) * .6; c *= 1. - .55 * step(.66, rnd(i + 23.)) * smoothstep(1.35, .45, length(f * vec2(.75, 1.)) * 8.5 * u / (.35 + 1.5 * pow(rnd(i + 31.), 3.)) / max(u, .6)); float dark = smoothstep(-9. * u, 7. * u, edge(p + LIGHT.xy * 17. * u)); c *= (.26 + 1.05 * day * mix(.18, 1., dark)) * mix(.45, 1., smoothstep(0., 13. * u, d));
    } sum += c;
  }
  sum *= .25; vec2 q = at / size.xy - vec2(.42, .40); sum *= 1.10 - .62 * dot(q, q) * 1.6; sum = 1. - exp(-sum * 1.65); colour = vec4(mix(sum * 12.92, 1.055 * pow(max(sum, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, sum)) + (rnd(gl_FragCoord.xy) - .5) / 128., cover); way = vec4(n.xy * .5 + .5, clamp(roll(at).y, 0., 1.), 1.);
}`;
const SHOW = `${HEAD}
out vec4 o; uniform sampler2D colour, way, net; uniform vec3 stain; uniform vec4 now; // now: how far the cracks have come, the newest one, the light
void main() {
  vec2 t = gl_FragCoord.xy / (size.xy * size.z), f = vec2(t.x, 1. - t.y); vec4 c = texture(colour, t); vec3 y = texture(way, t).rgb; vec2 g = y.rg * 2. - 1.; vec3 n = vec3(g, sqrt(max(1. - dot(g, g), .02)));
  vec4 k = textureLod(net, f, 0.); float m = max(max(k.r, k.g), 1e-3), born = k.b / m, there = step(born, now.x) + step(.79, born) * step(born, now.y); there = min(there, 1.) * c.a; float old = k.r * there, young = k.g * there, halo = textureLod(net, f, 3.).r * c.a * smoothstep(.55, .78, now.x);
  vec3 v = c.rgb * (1. - halo * .30); v = mix(v, mix(v, stain, .62) * .96, young * .80); v = mix(v, stain, old * .92); float lit = max(textureLod(net, f + vec2(-1.1, -1.4) / size.xy, 0.).r - k.r, 0.) * there; v += lit * .10;
  vec3 r = vec3(2. * n.z * n.xy, 2. * n.z * n.z - 1.); float fres = .045 + .955 * pow(1. - n.z, 5.); vec2 w = r.xy - now.zw; w.x += w.y * .10; vec2 h = vec2(.155, .27); vec2 a = smoothstep(vec2(.010), vec2(-.004), abs(w) - h); float pane = a.x * a.y * smoothstep(.008, .016, abs(w.x)) * smoothstep(.008, .016, abs(w.y + .07));
  float tree = smoothstep(.02, .20, w.y + .10 * lump(w * 26. + 3.) + .06 * lump(w * 70.)); vec3 sky = mix(vec3(1., .995, .97), vec3(.40, .50, .44), tree * .75); float side = smoothstep(.10, .0, abs(r.x - .80)) * smoothstep(.75, -.2, abs(r.y)) * .16; vec3 add = sky * pane * min(.76 + fres * 2., 1.) + vec3(.9, .95, 1.) * (side + fres * .55 * smoothstep(.5, -.8, r.y) + .62 * y.b * smoothstep(.085, .035, abs(r.x + .50)) * smoothstep(.62, .40, abs(r.y - .22)));
  v = mix(v, vec3(1.), clamp(add, 0., 1.) * c.a) ; o = vec4(v + (rnd(gl_FragCoord.xy + 9.) - .5) / 255., 1.);
}`;

// ---- the cracks
/** Splits a cell by a crack through the point: its two ends stand at right angles on the sides they meet. */
function split(cell, x, y, dir, roll) {
  const n = cell.length, hits = []; const dx = Math.cos(dir), dy = Math.sin(dir); let a = null, b = null;
  for (let i = 0; i < n; i++) { const p = cell[i], q = cell[(i + 1) % n], ex = q[0] - p[0], ey = q[1] - p[1], det = dx * ey - dy * ex; if (Math.abs(det) < 1e-9) continue; const t = ((p[0] - x) * ey - (p[1] - y) * ex) / det, s = ((p[0] - x) * dy - (p[1] - y) * dx) / det; if (s < 0 || s > 1) continue; const hit = { t, i, p: [p[0] + ex * s, p[1] + ey * s], ex, ey }; if (t > 0 && (!a || t < a.t)) a = hit; if (t < 0 && (!b || t > b.t)) b = hit; } if (!a || !b || a.i === b.i) return null; hits.push(a, b);
  const long = Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]); if (long < 6) return null; const inward = (h, to) => { const l = Math.hypot(h.ex, h.ey) || 1; let nx = -h.ey / l, ny = h.ex / l; if (nx * (to[0] - h.p[0]) + ny * (to[1] - h.p[1]) < 0) { nx = -nx; ny = -ny; } return [nx, ny]; }, na = inward(a, b.p), nb = inward(b, a.p), k = long * 0.32, c1 = [a.p[0] + na[0] * k, a.p[1] + na[1] * k], c2 = [b.p[0] + nb[0] * k, b.p[1] + nb[1] * k], m = Math.max(4, Math.round(long / 3.6)), path = [], w1 = roll() * 9, w2 = roll() * 9, w3 = roll() * 9, amp = Math.min(3.2, long * 0.020), sx = -(b.p[1] - a.p[1]) / long, sy = (b.p[0] - a.p[0]) / long;
  for (let i = 0; i <= m; i++) { const t = i / m, u = 1 - t, f = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t], wob = i && i < m ? (Math.sin(t * long * 0.041 + w1) * 0.75 + Math.sin(t * long * 0.117 + w2) * 0.36 + Math.sin(t * long * 0.29 + w3) * 0.12) * amp * Math.min(1, Math.min(t, u) * 6) : 0; path.push([f[0] * a.p[0] + f[1] * c1[0] + f[2] * c2[0] + f[3] * b.p[0] + sx * wob, f[0] * a.p[1] + f[1] * c1[1] + f[2] * c2[1] + f[3] * b.p[1] + sy * wob]); }
  const walk = (from, to) => { const out = []; for (let i = (from + 1) % n, g = 0; g < n; i = (i + 1) % n, g++) { out.push(cell[i]); if (i === to) break; } return out; }; return { path, cells: [[a.p, ...walk(a.i, b.i), b.p, ...path.slice(1, -1).reverse()], [b.p, ...walk(b.i, a.i), a.p, ...path.slice(1, -1)]] };
}
const area = (c) => { let s = 0; for (let i = 0, j = c.length - 1; i < c.length; j = i++) s += c[j][0] * c[i][1] - c[i][0] * c[j][1]; return Math.abs(s) / 2; };
function middle(c) { let s = 0, x = 0, y = 0; for (let i = 0, j = c.length - 1; i < c.length; j = i++) { const k = c[j][0] * c[i][1] - c[i][0] * c[j][1]; s += k; x += (c[j][0] + c[i][0]) * k; y += (c[j][1] + c[i][1]) * k; } return s ? [x / (3 * s), y / (3 * s)] : c[0]; }
function across(c, [mx, my]) { let xx = 0, xy = 0, yy = 0; for (let i = 0, j = c.length - 1; i < c.length; j = i++) { const l = Math.hypot(c[i][0] - c[j][0], c[i][1] - c[j][1]), x = (c[i][0] + c[j][0]) / 2 - mx, y = (c[i][1] + c[j][1]) / 2 - my; xx += x * x * l; xy += x * y * l; yy += y * y * l; } return 0.5 * Math.atan2(2 * xy, xx - yy) + Math.PI / 2; }
const holds = (c, x, y) => { let s = false; for (let i = 0, j = c.length - 1; i < c.length; j = i++) if ((c[i][1] > y) !== (c[j][1] > y) && x < ((c[j][0] - c[i][0]) * (y - c[i][1])) / (c[j][1] - c[i][1]) + c[i][0]) s = !s; return s; };

/** The way to the edge of each letter, in px: positive inside. */
function field(a, w, h) {
  const far = (f) => { const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n), line = (at, by, m) => { for (let i = 0; i < m; i++) g[i] = f[at + i * by]; let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < m; q++) { let s; do { const r = v[k]; s = (g[q] - g[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = 1e20; } for (let q = 0, j = 0; q < m; q++) { while (z[j + 1] < q) j++; const r = v[j]; f[at + q * by] = (q - r) ** 2 + g[r]; } }; for (let x = 0; x < w; x++) line(x, w, h); for (let y = 0; y < h; y++) line(y * w, 1, w); return f; };
  const in_ = new Float64Array(w * h); for (let i = 0; i < w * h; i++) { const c = a[i * 4] / 255; in_[i] = c >= 0.999 ? 1e9 : c <= 0.001 ? 0 : Math.max(0, c - 0.5) ** 2; } far(in_); return in_;
}
const blur = (f, w, h, r) => { const g = new Float32Array(f.length), line = (from, to, at, by, m) => { let s = 0; const n = r * 2 + 1; for (let i = -r; i <= r; i++) s += from[at + clamp(i, 0, m - 1) * by]; for (let i = 0; i < m; i++) { to[at + i * by] = s / n; s += from[at + Math.min(m - 1, i + r + 1) * by] - from[at + Math.max(0, i - r) * by]; } }; for (let k = 0; k < 3; k++) { for (let y = 0; y < h; y++) line(f, g, y * w, 1, w); for (let x = 0; x < w; x++) line(g, f, x, w, h); } return f; };

export function mount(root, options = {}) {
  let o = { cracks: 55, thick: 50, run: 55, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let canvas = root.querySelector('.mt-crackle-glaze__pot'), gl = null, W = 0, H = 0, unit = 1, raf = 0, last = 0, dead = false, begun = false, grown = 0, fresh = 0, cells = [], net = null, pen = null, roll = dice(11), queue = []; const title = root.querySelector('.mt-crackle-glaze__title'), P = {}, T = {}, ink = {}, sun = { x: 0, y: 0, tx: 0, ty: 0 };
  const HOME = [-0.50, -0.35], num = (v, d) => (Number.isFinite(Number(v)) ? clamp(Number(v), 0, 100) : d) / 100;

  function dye() {
    const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe); const line = (a) => { a /= 255; return a <= 0.04045 ? a / 12.92 : ((a + 0.055) / 1.055) ** 2.4; };
    for (const [k, v, plain] of [['glass', '--ground', '#22386b'], ['stain', '--stain', '#d8ae62'], ['clay', '--earth', '#7a3d24']]) { probe.style.color = `var(${v})`; x.fillStyle = plain; x.fillStyle = getComputedStyle(probe).color; x.fillRect(0, 0, 1, 1); const d = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3); ink[k] = k === 'stain' ? d.map((a) => a / 255) : d.map(line); } probe.remove(); const body = [0.84, 0.81, 0.74]; ink.deep = ink.glass.map((a, i) => clamp(-Math.log(clamp(a, 0.004, 0.99) / body[i] / 1.02), 0.02, 4.2)); const pale = ink.deep.reduce((a, b) => a + b, 0) / 3; if (pale < 0.36) ink.deep = ink.deep.map((a) => a + (0.36 - pale) * 0.8);
  }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) return false; T.fine = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    for (const [k, s] of [['pot', POT], ['show', SHOW]]) { const g = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, s]]) { const h = gl.createShader(t); gl.shaderSource(h, x); gl.compileShader(h); gl.attachShader(g, h); gl.deleteShader(h); } gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || 'link'); const u = {}; P[k] = { g, u: (n) => u[n] ??= gl.getUniformLocation(g, n) }; } T.box = gl.createFramebuffer(); return true;
  }
  const texture = (k, soft, mips) => { if (T[k]) gl.deleteTexture(T[k]); T[k] = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T[k]); const f = soft ? gl.LINEAR : gl.NEAREST; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : f); for (const s of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, s, gl.CLAMP_TO_EDGE); };

  // ---- the word: cut into the clay before the glaze went on
  function carve() {
    const k = Math.min(1, 1100 / W), w = Math.round(W * k), h = Math.round(H * k), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }), text = (title?.textContent || '').trim().slice(0, 40), low = H * 0.78; c.width = w; c.height = h; x.fillStyle = '#000'; x.fillRect(0, 0, w, h); const out = new Float32Array(w * h * 2);
    if (text) {
      const font = (s) => `400 ${s}px "Bagel Fat One", sans-serif`; x.font = font(100); const lines = [text]; if (x.measureText(text).width / 100 > 6 && text.includes(' ')) { const words = text.split(/\s+/); let best = 1e9, at = 1; for (let i = 1; i < words.length; i++) { const d = Math.abs(words.slice(0, i).join(' ').length - words.slice(i).join(' ').length); if (d < best) { best = d; at = i; } } lines.splice(0, 1, words.slice(0, at).join(' '), words.slice(at).join(' ')); }
      const wide = Math.max(...lines.map((l) => x.measureText(l).width)) / 100, size = Math.min((W * (W < 520 ? 0.84 : 0.72)) / wide, (low * 0.74) / (lines.length * 0.94)); x.setTransform(k, 0, 0, k, 0, 0); x.font = font(size); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff'; lines.forEach((l, i) => x.fillText(l, W / 2, low * 0.53 + size * 0.34 + (i - (lines.length - 1) / 2) * size * 0.94));
      const d = field(x.getImageData(0, 0, w, h).data, w, h), a = new Float32Array(w * h), soft = Math.max(1.6, clamp(size * 0.052, 4, 18) * k); for (let i = 0; i < a.length; i++) { const t = clamp(Math.sqrt(d[i]) / soft, 0, 1); a[i] = t * t * (3 - 2 * t); } blur(a, w, h, Math.max(1, Math.round(soft * 0.22))); const b = blur(Float32Array.from(a), w, h, Math.max(1, Math.round(clamp(size * 0.030, 2, 9) * k))); for (let i = 0; i < a.length; i++) { out[i * 2] = a[i]; out[i * 2 + 1] = b[i]; }
    } texture('word', true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, w, h, 0, gl.RG, gl.FLOAT, out);
  }
  function lay() {
    const q = getComputedStyle(root); W = Math.round(parseFloat(q.width) || 0); H = Math.round(parseFloat(q.height) || 0); if (W < 20 || H < 20 || !gl) return false; unit = clamp(Math.min(W / 1100, H / 640), 0.42, 1.5); const z = clamp(devicePixelRatio || 1, 1, 2), w = Math.round(W * z), h = Math.round(H * z); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } carve(); crackle(); pot(); return true;
  }
  function pot() {
    const w = canvas.width, h = canvas.height, run = num(o.run, 0.55), low = H * lerp(0.86, 0.78, run), r = dice(5), d = new Float32Array(28), n = clamp(Math.round(W / (235 * unit)), 2, 7); for (let i = 0; i < n; i++) { const x = ((i + 0.5 + (r() - 0.5) * 0.62) / n) * W, rad = lerp(17, 34, r()) * unit, far = lerp(4, 78, r() ** 1.2) * unit * run * 1.4; d.set([x, Math.min(low + far, H - rad * 1.6), run > 0.03 ? rad : 0, 0], i * 4); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, T.box); [['colour', gl.RGBA8, gl.UNSIGNED_BYTE], ['way', T.fine ? gl.RGBA16F : gl.RGB10_A2, T.fine ? gl.HALF_FLOAT : gl.UNSIGNED_INT_2_10_10_10_REV]].forEach(([k, f, t], i) => { texture(k, false); gl.texImage2D(gl.TEXTURE_2D, 0, f, w, h, 0, gl.RGBA, t, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, T[k], 0); }); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, w, h);
    const { g, u } = P.pot, thick = lerp(0.45, 1.55, num(o.thick, 0.5)); gl.useProgram(g); gl.bindTexture(gl.TEXTURE_2D, T.word); gl.uniform1i(u('word'), 0); gl.uniform4f(u('size'), W, H, w / W, unit); gl.uniform4f(u('pour'), low, thick, 1, 0); gl.uniform4fv(u('drops'), d); gl.uniform3f(u('clay'), ...ink.clay); gl.uniform3f(u('deep'), ...ink.deep); gl.uniform3f(u('glass'), ...ink.glass); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // ---- drawing the net: red = old cracks, green = young ones, blue = when they came
  function stroke(path, wide, old, from, to, k = 1) { const n = path.length - 1, z = net.width / W; pen.lineCap = 'round'; pen.lineJoin = 'round'; for (let i = 0; i < n; i++) { const t = i / n, b = Math.round(lerp(from, to, t) * 255); pen.strokeStyle = `rgb(${old ? 255 : 0},${old ? 0 : 255},${b})`; pen.lineWidth = Math.max(0.6, wide * k * (0.70 + 0.34 * Math.sin(i * 0.11 + wide * 40) ** 2 + 0.26 * Math.sin(i * 0.043 + wide * 9) ** 2)) * z; pen.beginPath(); pen.moveTo(path[i][0] * z, path[i][1] * z); pen.lineTo(path[i + 1][0] * z, path[i + 1][1] * z); pen.stroke(); } }
  function crackle() {
    const much = num(o.cracks, 0.55), r = roll = dice(11), m = 40 * unit; net = document.createElement('canvas'); net.width = canvas.width; net.height = canvas.height; pen = net.getContext('2d', { willReadFrequently: true }); pen.fillStyle = '#000'; pen.fillRect(0, 0, net.width, net.height); cells = [[[-m, -m], [W + m, -m], [W + m, H + m], [-m, H + m]]]; const drawn = [];
    if (much > 0.01) {
      const big = (lerp(330, 118, much) * unit) ** 2, small = (lerp(170, 41, much) * unit) ** 2, go = (limit, old, from, to) => { const list = cells.map((c) => ({ c, stop: limit * lerp(0.6, 1.9, r()), step: 0 })), done = []; let most = 1; while (list.length) { const { c, stop, step } = list.shift(); if (area(c) < stop || c.length < 3) { done.push(c); continue; } const at = middle(c), far = Math.sqrt(area(c)) * 0.17; let s = null; for (let i = 0; i < 5 && !s; i++) s = split(c, at[0] + (r() - 0.5) * far, at[1] + (r() - 0.5) * far, across(c, at) + (r() - 0.5) * 0.55, r); if (!s) { done.push(c); continue; } most = Math.max(most, step + 1); drawn.push({ s, old, step, from, to }); for (const x of s.cells) list.push({ c: x, stop: limit * lerp(0.6, 1.9, r()), step: step + 1 }); } for (const d of drawn) if (d.old === old) d.most = most; cells = done; };
      go(big, true, 0, 0.42); go(small, false, 0.40, 0.76); for (const d of [...drawn].reverse()) { const span = (d.to - d.from) / d.most, a = d.from + span * d.step; stroke(r() < 0.5 ? d.s.path : [...d.s.path].reverse(), d.old ? lerp(1.75, 1.15, d.step / d.most) : 0.85, d.old, a, a + span, Math.sqrt(unit)); }
    } texture('net', true, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, net); gl.generateMipmap(gl.TEXTURE_2D);
  }
  function patch(path) { const z = net.width / W, m = 5, xs = path.map((p) => p[0]), ys = path.map((p) => p[1]), x0 = clamp(Math.floor(Math.min(...xs) * z) - m, 0, net.width - 1), y0 = clamp(Math.floor(Math.min(...ys) * z) - m, 0, net.height - 1), w = clamp(Math.ceil(Math.max(...xs) * z) + m, 1, net.width) - x0, h = clamp(Math.ceil(Math.max(...ys) * z) + m, 1, net.height) - y0; if (w < 1 || h < 1) return; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.net); gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pen.getImageData(x0, y0, w, h).data); gl.generateMipmap(gl.TEXTURE_2D); }

  function draw() {
    if (!gl) return; const { g, u } = P.show; gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(g); ['colour', 'way', 'net'].forEach((k, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, T[k]); gl.uniform1i(u(k), i); }); gl.activeTexture(gl.TEXTURE0); gl.uniform4f(u('size'), W, H, canvas.width / W, unit); gl.uniform3f(u('stain'), ...ink.stain); gl.uniform4f(u('now'), grown * 0.785, fresh, HOME[0] + sun.x * 0.24, HOME[1] + sun.y * 0.17); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function frame(now) {
    raf = 0; if (dead || !begun) return; const dt = clamp((now - last) / 1000, 0.001, 0.034); last = now; let busy = false; if (grown < 1) { grown = Math.min(1, grown + dt / 1.55); busy = true; }
    const e = 1 - Math.exp(-dt * 6); if (Math.abs(sun.tx - sun.x) + Math.abs(sun.ty - sun.y) > 0.003) { sun.x += (sun.tx - sun.x) * e; sun.y += (sun.ty - sun.y) * e; busy = true; } else { sun.x = sun.tx; sun.y = sun.ty; }
    if (fresh) { fresh = Math.min(1, fresh + dt * 0.21 / 0.34); busy = true; if (fresh >= 1) { settle(); fresh = 0; } } if (!fresh && queue.length) { next(); busy = true; } draw(); if (busy) wake();
  }
  const wake = () => { if (!raf && begun && !dead) { if (performance.now() - last > 60) last = performance.now() - 16; raf = requestAnimationFrame(frame); } };
  let growing = []; const settle = () => { for (const p of growing) { stroke(p.path, p.wide, true, 0, 0, Math.sqrt(unit)); patch(p.path); } growing = []; };
  function next() { // a new crack from the pressed place, and two short ones that stand on it
    const [x, y] = queue.shift(); growing = []; const add = (px, py, wide) => { const i = cells.findIndex((c) => holds(c, px, py)); if (i < 0) return null; const c = cells[i]; if (area(c) < 260 * unit * unit) return null; const s = split(c, px, py, across(c, middle(c)) + (roll() - 0.5) * 0.4, roll); if (!s) return null; cells.splice(i, 1, ...s.cells); growing.push({ path: s.path, wide }); return s.path; };
    const main = add(x, y, 1.6); if (main) for (const t of [0.28, 0.72]) { const p = main[Math.round(t * (main.length - 1))], a = roll() * 6.283; add(p[0] + Math.cos(a) * 7 * unit, p[1] + Math.sin(a) * 7 * unit, 1.1); } if (!growing.length) return;
    if (calm()) { settle(); draw(); return; } for (const p of growing) { let near = 0, d = 1e9; p.path.forEach((q, i) => { const f = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (f < d) { d = f; near = i; } }); const a = p.path.slice(0, near + 1).reverse(), b = p.path.slice(near), late = p === growing[0] ? 0.80 : 0.89, end = p === growing[0] ? 0.92 : 0.99; for (const half of [a, b]) if (half.length > 1) stroke(half, p.wide, true, late, end, Math.sqrt(unit)); patch(p.path); } fresh = 0.79;
  }
  const crack = (x, y) => { if (!begun || !gl) return; if (queue.length < 3) queue.push([x, y]); if (calm()) { if (queue.length) next(); } else if (!fresh) { next(); wake(); } };
  function begin(still) { if (!lay()) return; begun = true; queue = []; fresh = 0; growing = []; grown = still || calm() ? 1 : 0; draw(); if (grown < 1) wake(); }

  const local = (e) => { const r = root.getBoundingClientRect(); return [((e.clientX - r.left) / (r.width || 1)) * W, ((e.clientY - r.top) / (r.height || 1)) * H]; };
  on(root, 'click', (e) => { if (e.target.closest?.('a,button,input,select,textarea') || e.detail === 0) return; crack(...local(e)); }); on(root, 'keydown', (e) => { if (e.target !== root || (e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); let best = null, most = 0; for (const c of cells) { const m = middle(c), a = area(c); if (m[0] > 0 && m[0] < W && m[1] > 0 && m[1] < H * 0.76 && a > most) { most = a; best = m; } } if (best) crack(...best); });
  on(root, 'pointermove', (e) => { if (!begun || calm() || e.pointerType === 'touch') return; const [x, y] = local(e); sun.tx = clamp(x / W, 0, 1) * 2 - 1; sun.ty = clamp(y / H, 0, 1) * 2 - 1; wake(); }); on(root, 'pointerleave', () => { sun.tx = sun.ty = 0; wake(); });

  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H) && lay()) { fresh = 0; growing = []; draw(); } }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  dye(); try { if (!setup()) root.classList.add('is-flat'); } catch { gl = null; root.classList.add('is-flat'); } on(canvas, 'webglcontextlost', () => { gl = null; root.classList.add('is-flat'); }); size.observe(root); sight.observe(root);
  const again = () => { if (begun && !dead && gl) { carve(); pot(); draw(); } }; if (document.fonts) { document.fonts.load('400 100px "Bagel Fat One"').then(again, () => {}); on(document.fonts, 'loadingdone', again); }
  const heard = title ? new MutationObserver(again) : null; heard?.observe(title, { childList: true, characterData: true, subtree: true });

  return {
    update(next_) { const was = o; o = { ...o, ...next_ }; dye(); if (!begun || !gl) return; if (was.cracks !== o.cracks) { fresh = 0; growing = []; crackle(); } grown = 1; pot(); draw(); },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); heard?.disconnect(); cancelAnimationFrame(raf); if (gl) { for (const k of ['word', 'net', 'colour', 'way']) if (T[k]) gl.deleteTexture(T[k]); gl.deleteFramebuffer(T.box); for (const k in P) gl.deleteProgram(P[k].g); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.replaceWith(canvas.cloneNode(false)); root.classList.remove('is-flat'); },
  };
}
