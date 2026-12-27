// A sheet of paper that really crumples. It is a net of flat facets on hinges: every edge keeps its length and the frame is pushed together by a few per cent,
// so the sheet has to buckle into ridges and valleys, big folds first, then finer ones along and between them. Weak folds bend softly, strong ones stay sharp and wear pale.
// A press pulls the sheet together under the finger and the same net buckles again. A rubbing hand flattens it, but every fold keeps its scar.
const NOISE = `#version 300 es
precision highp float; precision highp int;
float hs(vec2 p) { uvec2 q = uvec2(ivec2(p) + 32768) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15u; n *= 2246822519u; n ^= n >> 13u; return float(n) * (1. / 4294967295.); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), u.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), u.x), u.y); }
vec3 out3(vec3 c) { c = c / (1. + .10 * c); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }`;

const VERT = `#version 300 es
layout(location = 0) in vec2 aAt; layout(location = 1) in vec2 aOn; layout(location = 2) in vec4 aUp;
uniform vec2 uBox; out vec2 vAt, vOn; out vec4 vUp;
void main() { vAt = aAt; vOn = aOn; vUp = aUp; vec2 q = aAt / uBox * 2. - 1.; gl_Position = vec4(q.x, -q.y, 0., 1.); }`;

const HIGH = `#version 300 es
precision highp float; in vec4 vUp; out vec4 o; void main() { o = vec4(vUp.w, 0., 0., 1.); }`;

const SHEET = `${NOISE}
in vec2 vAt, vOn; in vec4 vUp; out vec4 o;
uniform sampler2D uPrint, uHigh; uniform vec2 uBox; uniform vec3 uL, uPaper, uInk; uniform float uPrinted, uUnit, uDeep;
float high(vec2 p) { return texture(uHigh, vec2(p.x / uBox.x, 1. - p.y / uBox.y)).r; }
void main() {
  vec2 p = vOn;
  vec2 tooth = (vec2(vn(p * 1.15 + 3.), vn(p * 1.15 + 9.)) - .5) * .13 + (vec2(vn(p * .42), vn(p * .42 + 7.)) - .5) * .07;
  vec3 N = normalize(normalize(vUp.xyz) + vec3(tooth, 0.));
  float e = max(dot(N, uL), 0.) / uL.z, sh = 1., hollow = 0.;
  if (uDeep > .5) {
    // the shadow a ridge throws, and the dusk in a valley, both from the height of the sheet
    vec2 ld = normalize(uL.xy); float climb = uL.z / length(uL.xy), z = high(vAt);
    for (int i = 0; i < 9; i++) { float t = uUnit * (3. + 5.5 * pow(float(i), 1.35)); sh = min(sh, 1. - smoothstep(-.05 * t, .16 * t, high(vAt + ld * t) - z - t * climb)); }
    for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, r = uUnit * (9. + 3.4 * float(i)); hollow += clamp((high(vAt + vec2(cos(a), sin(a)) * r) - z) / r, 0., 1.); }
    hollow = min(1., hollow / 16. * 2.6);
  }
  float a = texture(uPrint, vec2(vOn / uBox)).a * uPrinted;
  float fibre = (vn(vec2(dot(p, vec2(.8, .6)) * .85, dot(p, vec2(-.6, .8)) * .07)) - .5) * .05 + (hs(floor(p * 1.4)) - .5) * .035 + (vn(p * .011) - .5) * .05;
  vec3 light = vec3(.115, .125, .150) * (1. - .75 * hollow) + vec3(.735, .715, .675) * e * mix(.22, 1., sh) * (1. - .30 * hollow) + vec3(.55, .52, .46) * pow(max(0., e - 1.02), 2.);
  vec3 soft = mix(light, vec3(.90), .42);                                                    // printed ink takes the light, but never drowns in it
  vec3 c = mix(uPaper * light * 1.10, uInk * soft * 1.06, a) * (1. + fibre * (1. - .6 * a));
  o = vec4(out3(c) + (hs(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

const FOLD_VERT = `#version 300 es
layout(location = 0) in vec2 aAt; layout(location = 1) in vec4 aBy;
uniform vec2 uBox; out vec2 vAt; out vec4 vBy;
void main() { vAt = aAt; vBy = aBy; vec2 q = aAt / uBox * 2. - 1.; gl_Position = vec4(q.x, -q.y, 0., 1.); }`;
const FOLD = `${NOISE}
in vec2 vAt; in vec4 vBy; out vec4 o; uniform vec3 uPaper;                                    // across, strength, ridge or valley, light
void main() {
  float worn = mix(.25, 1., smoothstep(.28, .72, vn(vAt * .21) * .7 + vn(vAt * .8) * .3)), pale = step(dot(uPaper, vec3(.3, .6, .1)), .42);
  vec3 ridge = mix(uPaper * .72, mix(uPaper, vec3(.80, .83, .90), .72), pale), c = vBy.z > 0. ? ridge * (.25 + .75 * vBy.w) : uPaper * .22;
  o = vec4(out3(c), (1. - vBy.x * vBy.x) * vBy.y * (vBy.z > 0. ? worn * mix(.45, .85, pale) : .5));
}`;

const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

// ---------------------------------------------------------------- the net
// Triangles over scattered points: the points come from left to right; where one falls into the circle round a triangle, that triangle is opened and closed again round the point.
function* triangles(P) {
  const n = P.length, V = [...P, [-9e4, -7e4], [9e4, -7e4], [0, 12e4]], order = P.map((_, i) => i).sort((a, b) => P[a][0] - P[b][0]);
  const round = (a, b, c) => { const [ax, ay] = V[a], [bx, by] = V[b], [cx, cy] = V[c], d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by)), A = ax * ax + ay * ay, B = bx * bx + by * by, C = cx * cx + cy * cy, x = (A * (by - cy) + B * (cy - ay) + C * (ay - by)) / d, y = (A * (cx - bx) + B * (ax - cx) + C * (bx - ax)) / d; return [a, b, c, x, y, (ax - x) ** 2 + (ay - y) ** 2]; };
  let open = [round(n, n + 1, n + 2)]; const done = [];
  for (let q = 0; q < n; q++) {
    const i = order[q], [x, y] = V[i], keep = [], rim = new Map();
    for (const t of open) {
      const dx = x - t[3];
      if (dx > 0 && dx * dx > t[5]) { done.push(t); continue; }
      if (dx * dx + (y - t[4]) ** 2 >= t[5]) { keep.push(t); continue; }
      for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], back = b * 65536 + a; if (rim.has(back)) rim.delete(back); else rim.set(a * 65536 + b, 1); }
    }
    open = keep; for (const k of rim.keys()) open.push(round(Math.floor(k / 65536), k % 65536, i));
    if (q % 48 === 0) yield;
  }
  const out = []; for (const t of done.concat(open)) if (t[0] < n && t[1] < n && t[2] < n) { const [a, b, c] = t; out.push((V[b][0] - V[a][0]) * (V[c][1] - V[a][1]) - (V[b][1] - V[a][1]) * (V[c][0] - V[a][0]) > 0 ? [a, b, c] : [a, c, b]); }
  return out;
}
function* weave(P, rim) {
  const T = yield* triangles(P), n = P.length, by = new Map(), E = [];
  T.forEach((t, q) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], c = t[(k + 2) % 3], other = by.get(b * 65536 + a); if (other) { other.d = c; other.t2 = q; other.k2 = [q * 3 + (k + 1) % 3, q * 3 + k]; } else { const e = { a, b, c, d: -1, t1: q, t2: -1, k1: [q * 3 + k, q * 3 + (k + 1) % 3] }; by.set(a * 65536 + b, e); E.push(e); } } });
  const m = E.length, F = () => new Float32Array(m), I = (f) => Int32Array.from(E, f);
  const net = { n, m, s: 1, count: T.length, tri: Int32Array.from(T.flat()), px: Float32Array.from(P, (p) => p[0]), py: Float32Array.from(P, (p) => p[1]), X: new Float32Array(n), Y: new Float32Array(n), Z: new Float32Array(n), free: Float32Array.from(P, (_, i) => (i < rim ? 0 : 1)),
    a: I((e) => e.a), b: I((e) => e.b), c: I((e) => e.c), d: I((e) => e.d), t1: I((e) => e.t1), t2: I((e) => e.t2), k1a: I((e) => e.k1[0]), k1b: I((e) => e.k1[1]), k2a: I((e) => (e.k2 ? e.k2[0] : -1)), k2b: I((e) => (e.k2 ? e.k2[1] : -1)),
    len: F(), now: F(), flat: F(), hinge: F(), bend: F(), side: F(), scar: F(), worst: F(), lit: new Float32Array(T.length * 3), wide: new Float32Array(T.length * 3) };
  for (let e = 0; e < m; e++) { const { a, b, c, d } = E[e]; net.len[e] = net.now[e] = Math.hypot(P[b][0] - P[a][0], P[b][1] - P[a][1]); if (d >= 0) net.flat[e] = net.hinge[e] = Math.hypot(P[d][0] - P[c][0], P[d][1] - P[c][1]); }
  T.forEach((t, q) => { for (let k = 0; k < 3; k++) { const a = P[t[k]], b = P[t[(k + 1) % 3]], c = P[t[(k + 2) % 3]], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - a[0], vy = c[1] - a[1]; net.wide[q * 3 + k] = Math.acos(clamp((ux * vx + uy * vy) / Math.hypot(ux, uy) / Math.hypot(vx, vy), -1, 1)); } });
  return net;
}
// every edge back to its length, every hinge towards the angle it remembers
function relax(net, list, passes, stiff) {
  const { a, b, c, d, px, py, X, Y, Z, free, now, hinge, s } = net, m = list ? list.length : net.m;
  for (let p = 0; p < passes; p++) for (let q = 0; q < m; q++) {
    const at = p & 1 ? m - 1 - q : q, e = list ? list[at] : at; let i = a[e], j = b[e], w = free[i] + free[j];
    let dx = s * (px[j] - px[i]) + X[j] - X[i], dy = s * (py[j] - py[i]) + Y[j] - Y[i], dz = Z[j] - Z[i], l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6, f = (l - now[e]) / l, fi = w ? f * free[i] / w : 0, fj = w ? f * free[j] / w : 0;
    X[i] += dx * fi; Y[i] += dy * fi; X[j] -= dx * fj; Y[j] -= dy * fj; Z[i] += dz * f * .5; Z[j] -= dz * f * .5;
    if (d[e] < 0) continue; i = c[e]; j = d[e];
    dx = s * (px[j] - px[i]) + X[j] - X[i]; dy = s * (py[j] - py[i]) + Y[j] - Y[i]; dz = Z[j] - Z[i]; l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
    if (l < hinge[e]) { f = .5 * stiff * (l - hinge[e]) / l; X[i] += dx * f * free[i]; Y[i] += dy * f * free[i]; Z[i] += dz * f; X[j] -= dx * f * free[j]; Y[j] -= dy * f * free[j]; Z[j] -= dz * f; }
  }
}
// facets: which way each one faces, and how far each hinge is bent
function facing(net, grow) {
  const { tri, px, py, X, Y, Z, s, lit, count, m, t1, t2, bend } = net;
  for (let t = 0; t < count; t++) {
    const a = tri[t * 3], b = tri[t * 3 + 1], c = tri[t * 3 + 2], ga = grow ? grow[a] : 1, gb = grow ? grow[b] : 1, gc = grow ? grow[c] : 1, za = Z[a] * ga;
    const ux = s * (px[b] - px[a]) + X[b] * gb - X[a] * ga, uy = s * (py[b] - py[a]) + Y[b] * gb - Y[a] * ga, uz = Z[b] * gb - za, vx = s * (px[c] - px[a]) + X[c] * gc - X[a] * ga, vy = s * (py[c] - py[a]) + Y[c] * gc - Y[a] * ga, vz = Z[c] * gc - za;
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); lit[t * 3] = x * l; lit[t * 3 + 1] = y * l; lit[t * 3 + 2] = z * l;
  }
  for (let e = 0; e < m; e++) { const p = t1[e] * 3, q = t2[e] * 3; bend[e] = q < 0 ? 0 : Math.acos(clamp(lit[p] * lit[q] + lit[p + 1] * lit[q + 1] + lit[p + 2] * lit[q + 2], -1, 1)); }
}
const scarOf = (bend) => step(.13, .75, bend);
// The whole sheet: a few long folds and big faces, crumpled once; then finer points along those folds and between them, crumpled a little more.
function* makeSheet(w, h, unit, crumple, seed) {
  const r = rng(seed), pad = 56 * unit, c = clamp(crumple, 0, 1), big = mix(215, 92, c) * unit, fine = mix(74, 25, c) * unit, push = .0035 + .047 * c ** 1.15;
  const waves = Array.from({ length: 5 }, () => [(r() - .5) * 9 / 1440, (r() - .5) * 9 / 1440, r() * 6.283]), rough = (x, y) => clamp(.5 + .32 * waves.reduce((s, [a, b, p]) => s + Math.sin((a * x + b * y) / unit + p), 0), 0, 1);
  const scatter = (P, gap, most, calmest) => {
    const cell = gap * .5, grid = new Map(), key = (x, y) => Math.floor(x / cell + 500) * 4096 + Math.floor(y / cell + 500), put = (x, y) => { const k = key(x, y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push([x, y]); }; for (const p of P) put(p[0], p[1]);
    for (let q = 0; q < most; q++) { const x = -pad + r() * (w + 2 * pad), y = -pad + r() * (h + 2 * pad), d = gap * mix(calmest, .5, rough(x, y)), span = Math.ceil(d / cell); let near = false; for (let i = -span; i <= span && !near; i++) for (let j = -span; j <= span && !near; j++) for (const g of grid.get(key(x + i * cell, y + j * cell)) ?? []) if (Math.hypot(g[0] - x, g[1] - y) < d) { near = true; break; } if (!near) { P.push([x, y]); put(x, y); } }
  };
  const frame = (gap) => { const P = [], along = (x0, y0, x1, y1) => { const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / gap)); for (let i = 0; i < n; i++) P.push([mix(x0, x1, i / n) + r() * .8, mix(y0, y1, i / n) + r() * .8]); }; along(-pad, -pad, w + pad, -pad); along(w + pad, -pad, w + pad, h + pad); along(w + pad, h + pad, -pad, h + pad); along(-pad, h + pad, -pad, -pad); return P; };
  const P1 = frame(big), rim1 = P1.length, folded = clamp(1 - c * 2.6, 0, 1);
  const lines = [[[.08 + .2 * r(), 0], [.5 + .3 * r(), 1]], [[0, .55 + .3 * r()], [1, .1 + .3 * r()]], [[.62 + .2 * r(), 0], [.9, 1]]]; if (folded) lines.splice(0, 3, [[.5, 0], [.5, 1]], [[0, .5], [1, .5]]);
  for (const [p, q] of lines) { const n = Math.max(3, Math.round(Math.hypot((q[0] - p[0]) * w, (q[1] - p[1]) * h) / big / .8)); for (let i = 0; i <= n; i++) { const x = mix(p[0], q[0], i / n) * w, y = mix(p[1], q[1], i / n) * h; if (P1.every((g, k) => k < rim1 || Math.hypot(g[0] - x, g[1] - y) > big * .45)) P1.push([x, y]); } }
  scatter(P1, big, 900, 1.55); yield;
  const one = yield* weave(P1, rim1); for (let i = 0; i < one.n; i++) one.Z[i] = (r() - .5) * big * .42 * (1 - folded * .9) - folded * big * .5 * (Math.abs(one.px[i] / w - .5) + Math.abs(one.py[i] / h - .5));
  for (let q = 1; q <= 90; q++) { one.s = 1 - push * .74 * Math.min(1, q / 80); relax(one, null, q === 90 ? 320 : 12, .02); if (q % 8 === 0) yield; }
  facing(one);
  const P2 = frame(fine * 1.6), rim2 = P2.length, H2 = P2.map(() => 0);
  const heightAt = (x, y) => { for (let t = 0; t < one.count; t++) { const a = one.tri[t * 3], b = one.tri[t * 3 + 1], g = one.tri[t * 3 + 2], ax = one.px[a], ay = one.py[a], bx = one.px[b], by = one.py[b], gx = one.px[g], gy = one.py[g], d = (by - gy) * (ax - gx) + (gx - bx) * (ay - gy), u = ((by - gy) * (x - gx) + (gx - bx) * (y - gy)) / d, v = ((gy - ay) * (x - gx) + (ax - gx) * (y - gy)) / d; if (u > -1e-3 && v > -1e-3 && u + v < 1.001) return u * one.Z[a] + v * one.Z[b] + (1 - u - v) * one.Z[g]; } return 0; };
  for (let i = rim1; i < one.n; i++) { P2.push([one.px[i], one.py[i]]); H2.push(one.Z[i]); }
  for (let e = 0; e < one.m; e++) { if (one.bend[e] < .09 || (one.a[e] < rim1 && one.b[e] < rim1)) continue; const n = Math.max(1, Math.round(one.len[e] / (fine * (1 + .8 * r())))); for (let i = 1; i < n; i++) { const t = i / n, a = one.a[e], b = one.b[e]; P2.push([mix(one.px[a], one.px[b], t), mix(one.py[a], one.py[b], t)]); H2.push(mix(one.Z[a], one.Z[b], t)); } }
  const before = P2.length; scatter(P2, fine, 7000, 1.12); yield; for (let i = before; i < P2.length; i++) { H2.push(heightAt(P2[i][0], P2[i][1])); if (i % 160 === 0) yield; }
  const net = yield* weave(P2, rim2); for (let i = 0; i < net.n; i++) net.Z[i] = H2[i] + (r() - .5) * fine * .2 * (1 - folded * .8);
  for (let q = 1; q <= 46; q++) { net.s = 1 - push * mix(.74, 1, Math.min(1, q / 40)); relax(net, null, q === 46 ? 90 : 9, .03); if (q % 2 === 0) yield; }
  relax(net, null, 60, .03); yield;
  if (folded) for (let i = 0; i < net.n; i++) net.Z[i] -= folded * .13 * (Math.abs(net.px[i] - w / 2) + Math.abs(net.py[i] - h / 2) * .8);      // folded in four, like a letter, before anything else happened to it
  facing(net);
  for (let e = 0; e < net.m; e++) { const on = folded && ((Math.abs(net.px[net.a[e]] - w / 2) < 1 && Math.abs(net.px[net.b[e]] - w / 2) < 1) || (Math.abs(net.py[net.a[e]] - h / 2) < 1 && Math.abs(net.py[net.b[e]] - h / 2) < 1)); net.worst[e] = net.scar[e] = Math.max(scarOf(net.bend[e]), on ? .75 * folded : 0); remember(net, e); }
  net.sharp = mix(.12, .25, clamp(c * 2, 0, 1)); return net;
}
// a hinge that was bent stays bent
function remember(net, e) { if (net.d[e] < 0) return; const { c, d, px, py, X, Y, Z, s } = net, i = c[e], j = d[e], l = Math.hypot(s * (px[j] - px[i]) + X[j] - X[i], s * (py[j] - py[i]) + Y[j] - Y[i], Z[j] - Z[i]); if (l < net.hinge[e]) net.hinge[e] = l; }

export function mount(root, options = {}) {
  let o = { crumple: 54, light: 315, ...options };
  const canvas = root.querySelector('.mt-creased-paper__sheet'), slot = root.querySelector('.mt-creased-paper__slot'), titleEl = () => root.querySelector('.mt-creased-paper__title');
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), off = new AbortController(), on = { signal: off.signal };
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) return { update() {}, destroy() {}, replay() {} };                                // the stylesheet's picture of the paper stays
  const deep = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const build = (vert, frag) => { const program = gl.createProgram(); for (const [type, code] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); } gl.linkProgram(program); const at = {}; return { program, at: (n) => (at[n] ??= gl.getUniformLocation(program, n)) }; };
  const highP = build(VERT, HIGH), sheetP = build(VERT, SHEET), foldP = build(FOLD_VERT, FOLD);
  const array = (sizes) => { const vao = gl.createVertexArray(), buffer = gl.createBuffer(), all = sizes.reduce((a, b) => a + b, 0); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, buffer); sizes.reduce((at, n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, all * 4, at * 4); return at + n; }, 0); return { vao, buffer, n: 0 }; };
  const sheetA = array([2, 2, 4]), foldA = array([2, 4]);
  const texture = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const highT = texture(), printT = texture(), highF = gl.createFramebuffer();
  const ink = document.createElement('canvas'), pen = ink.getContext('2d'), dot = document.createElement('canvas'); dot.width = dot.height = 1; const dip = dot.getContext('2d', { willReadFrequently: true });

  let w = 0, h = 0, W = 2, H = 2, HW = 2, HH = 2, scale = 1, unit = 1, net = null, job = null, frame = 0, seen = true, began = -1, seed = 3, grow = null, wait = null, corner = null, sum = null, data = null;
  const pokes = [], done = []; let hand = null, busy = 0;
  let colour = { paper: [.012, .06, .61], ink: [.9, .9, .9], printed: 1 };
  const parse = (text, fallback) => { try { dip.clearRect(0, 0, 1, 1); dip.fillStyle = '#000'; dip.fillStyle = String(text).trim() || fallback; dip.fillRect(0, 0, 1, 1); const d = dip.getImageData(0, 0, 1, 1).data; return [lin(d[0] / 255), lin(d[1] / 255), lin(d[2] / 255)]; } catch { return [.012, .06, .61]; } };
  function readColours() { const cs = getComputedStyle(root), t = titleEl(); colour = { paper: parse(cs.getPropertyValue('--ground'), '#1c46cf').map((v) => clamp(v, .004, .94)), ink: parse(t ? getComputedStyle(t).color : cs.color, '#ffffff').map((v) => clamp(v, .012, .98)), printed: t?.textContent.trim() && getComputedStyle(t).display !== 'none' ? 1 : 0 }; }

  // ----- the words: printed on the flat sheet, up to two lines, as big as they go
  function print() {
    ink.width = W; ink.height = H; const t = titleEl(), text = (t?.textContent ?? '').trim().replace(/\s+/g, ' ');
    if (text) {
      const cs = getComputedStyle(t), family = cs.fontFamily || '"Familjen Grotesk", sans-serif', weight = parseInt(cs.fontWeight, 10) || 700, face = (px) => `${weight} ${px}px ${family}`;
      if (document.fonts && !document.fonts.check(face(40), text)) document.fonts.load(face(40), text).then(() => { if (!off.signal.aborted) { print(); paint(); } }).catch(() => {});
      const most = w * .84, wide = (l, px) => { pen.font = face(px * scale); return pen.measureText(l).width / scale; }, least = Math.max(13, Math.min(w, h) * .05);
      const wrap = (px) => { const lines = []; let line = ''; for (const word of text.split(' ')) { const trial = line ? `${line} ${word}` : word; if (!line || wide(trial, px) <= most) line = trial; else { lines.push(line); line = word; } } lines.push(line); return lines; };
      let px = Math.min(h * .36, w * .19), lines = wrap(px); while ((lines.length > 2 || lines.some((l) => wide(l, px) > most)) && px > least) { px *= .94; lines = wrap(px); }
      if (lines.length > 2) { const mid = Math.ceil(text.length / 2); let cut = text.lastIndexOf(' ', mid); if (cut < 1) cut = mid; lines = [text.slice(0, cut).trim(), text.slice(cut).trim()]; px = least; }
      while (px > 9 && lines.some((l) => wide(l, px) > most)) px *= .95;
      pen.font = face(px * scale); pen.fillStyle = '#fff'; pen.textBaseline = 'alphabetic'; const lead = px * .96, y = h * .9 - px * .08 - lead * (lines.length - 1); lines.forEach((l, i) => pen.fillText(l, w * .075 * scale, (y + i * lead) * scale));
    }
    gl.bindTexture(gl.TEXTURE_2D, printT); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, ink);
  }

  const lamp = () => { const a = (Number(o.light) || 0) * Math.PI / 180, up = 37 * Math.PI / 180; return [Math.sin(a) * Math.cos(up), -Math.cos(a) * Math.cos(up), Math.sin(up)]; };
  // ----- from the net to what the graphics chip draws: every corner of a facet faces the mean way of the facets it can reach without crossing a sharp fold
  function lay(all) {
    facing(net, all); const { count, tri, m, a, b, t1, t2, k1a, k1b, k2a, k2b, bend, lit, wide, px, py, X, Y, Z, s, scar, sharp } = net, L = lamp(), cx = w / 2, cy = h / 2;
    if (!corner || corner.length !== count * 3) { corner = new Int32Array(count * 3); sum = new Float32Array(count * 9); data = new Float32Array(count * 24); }
    for (let i = 0; i < corner.length; i++) corner[i] = i; sum.fill(0);
    const root_ = (i) => { while (corner[i] !== i) i = corner[i] = corner[corner[i]]; return i; }, join = (i, j) => { i = root_(i); j = root_(j); if (i !== j) corner[i] = j; };
    for (let e = 0; e < m; e++) if (t2[e] >= 0 && bend[e] < sharp) { join(k1a[e], k2a[e]); join(k1b[e], k2b[e]); }
    for (let i = 0; i < corner.length; i++) { const q = root_(i) * 3, t = (i / 3 | 0) * 3, k = wide[i]; sum[q] += lit[t] * k; sum[q + 1] += lit[t + 1] * k; sum[q + 2] += lit[t + 2] * k; }
    const where = (i, g) => { const near = 1 + Z[i] * g / 2600; return [cx + (px[i] - cx + X[i] * g / s) * near, cy + (py[i] - cy + Y[i] * g / s) * near]; };
    for (let i = 0; i < corner.length; i++) {
      const v = tri[i], q = root_(i) * 3, t = (i / 3 | 0) * 3, g = all ? all[v] : 1, l = 1 / (Math.hypot(sum[q], sum[q + 1], sum[q + 2]) || 1), at = where(v, g), k = i * 8;
      data[k] = at[0]; data[k + 1] = at[1]; data[k + 2] = px[v]; data[k + 3] = py[v]; data[k + 4] = sum[q] * l * .82 + lit[t] * .18; data[k + 5] = sum[q + 1] * l * .82 + lit[t + 1] * .18; data[k + 6] = sum[q + 2] * l * .82 + lit[t + 2] * .18; data[k + 7] = Z[v] * g;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, sheetA.buffer); gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW); sheetA.n = corner.length;
    // the folds themselves: a worn line on every ridge, a dark one in every valley
    const lines = [];
    for (let e = 0; e < m; e++) {
      if (scar[e] < .05 || t2[e] < 0) continue; const i = a[e], j = b[e], g = all ? Math.min(all[i], all[j]) : 1, [x0, y0] = where(i, all ? all[i] : 1), [x1, y1] = where(j, all ? all[j] : 1), l = Math.hypot(x1 - x0, y1 - y0) || 1, p = t1[e] * 3, q = t2[e] * 3, nx = -(y1 - y0) / l, ny = (x1 - x0) / l;
      const out = ((lit[q] - lit[p]) * nx + (lit[q + 1] - lit[p + 1]) * ny) * (((px[net.d[e]] - px[net.c[e]]) * nx + (py[net.d[e]] - py[net.c[e]]) * ny) > 0 ? 1 : -1); if (Math.abs(out) > .02 || !net.side[e]) net.side[e] = out > 0 ? 1 : -1;
      const half = (.62 + .55 * scar[e]) * Math.max(.7, Math.sqrt(unit)), light = clamp(((lit[p] + lit[q]) * L[0] + (lit[p + 1] + lit[q + 1]) * L[1] + (lit[p + 2] + lit[q + 2]) * L[2]) / 2 / L[2], 0, 1.5), k = scar[e] * g, by = (v) => [v, k, net.side[e], light];
      for (const [x, y, v] of [[x0, y0, -1], [x1, y1, -1], [x1, y1, 1], [x0, y0, -1], [x1, y1, 1], [x0, y0, 1]]) lines.push(x + nx * half * v, y + ny * half * v, ...by(v));
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, foldA.buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(lines), gl.DYNAMIC_DRAW); foldA.n = lines.length / 6;
  }
  function flat() { const q = [[0, 0], [w, 0], [w, h], [0, 0], [w, h], [0, h]]; gl.bindBuffer(gl.ARRAY_BUFFER, sheetA.buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(q.flatMap(([x, y]) => [x, y, x, y, 0, 0, 1, 0])), gl.DYNAMIC_DRAW); sheetA.n = 6; foldA.n = 0; }
  function paint() {
    if (!w || gl.isContextLost()) return;
    gl.disable(gl.BLEND); gl.bindVertexArray(sheetA.vao);
    if (deep) { gl.bindFramebuffer(gl.FRAMEBUFFER, highF); gl.viewport(0, 0, HW, HH); gl.useProgram(highP.program); gl.uniform2f(highP.at('uBox'), w, h); gl.drawArrays(gl.TRIANGLES, 0, sheetA.n); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(sheetP.program); const u = (n) => sheetP.at(n);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, printT); gl.uniform1i(u('uPrint'), 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, highT); gl.uniform1i(u('uHigh'), 1); gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(u('uBox'), w, h); gl.uniform3fv(u('uL'), lamp()); gl.uniform3fv(u('uPaper'), colour.paper); gl.uniform3fv(u('uInk'), colour.ink); gl.uniform1f(u('uPrinted'), colour.printed); gl.uniform1f(u('uUnit'), unit); gl.uniform1f(u('uDeep'), deep ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, sheetA.n);
    if (foldA.n) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.bindVertexArray(foldA.vao); gl.useProgram(foldP.program); gl.uniform2f(foldP.at('uBox'), w, h); gl.uniform3fv(foldP.at('uPaper'), colour.paper); gl.drawArrays(gl.TRIANGLES, 0, foldA.n); }
  }

  // ----- the hand
  const near = (x, y, r) => { const out = [], { m, a, px, py } = net; for (let e = 0; e < m; e++) { const dx = px[a[e]] - x, dy = py[a[e]] - y; if (dx * dx + dy * dy < r * r) out.push(e); } return Int32Array.from(out); };
  function poke(x, y) { const r = 118 * unit; return { x, y, r, age: 0, turn: 0, list: near(x, y, r * 3.4) }; }
  // one step of a press: the finger goes down and draws the paper together; what is around it has to buckle
  function sink(p) {
    const { n, px, py, X, Y, Z, scar, worst, now, len, a, s } = net, deepest = 64 * unit; p.turn++;
    if (p.turn < 15) for (let i = 0; i < n; i++) { const dx = px[i] + X[i] / s - p.x, dy = py[i] + Y[i] / s - p.y, q = (dx * dx + dy * dy) / (p.r * p.r); if (q > 2.6) continue; const f = Math.max(0, 1 - q) ** 1.5, pull = .020 * Math.max(0, 1 - q / 2.6); Z[i] -= deepest * f * .11; X[i] -= dx * pull * net.free[i]; Y[i] -= dy * pull * net.free[i]; }
    if (p.turn < 15) for (const e of p.list) { const dx = px[a[e]] - p.x, dy = py[a[e]] - p.y, k = Math.max(0, 1 - (dx * dx + dy * dy) / (p.r * p.r * 5)); now[e] += (Math.min(len[e] * 1.10, Math.max(now[e], len[e] * (1 + .062 * k))) - now[e]) * .16; }
    relax(net, p.list, p.turn < 22 ? 7 : 12, .03);
    if (p.turn % 3 === 0) { facing(net); for (const e of p.list) { remember(net, e); const k = scarOf(net.bend[e]); if (k > scar[e]) scar[e] = k; if (k > worst[e]) worst[e] = k; } }
    return p.turn < 34;
  }
  // the flat of the hand: heights go, the slack goes with them, the scars stay
  function rub(x, y, much) {
    const { n, m, a, b, px, py, X, Y, Z, scar, worst, now, len, flat: open, hinge, s } = net, r = 104 * unit, f = (i) => { const dx = px[i] - x, dy = py[i] - y; return much * step(1, .25, Math.hypot(dx, dy) / r); };
    for (let i = 0; i < n; i++) { const k = f(i); if (k > 0) { Z[i] *= 1 - .5 * k; X[i] *= 1 - .5 * k; Y[i] *= 1 - .5 * k; } }
    for (let e = 0; e < m; e++) { const k = Math.min(f(a[e]), f(b[e])); if (k <= 0) continue; now[e] += (s * len[e] - now[e]) * .55 * k; hinge[e] += (s * open[e] - hinge[e]) * .5 * k; scar[e] = Math.max(worst[e] * .42, scar[e] * (1 - .22 * k)); }
    relax(net, near(x, y, r * 1.7), 3, .02);
  }
  const press = (x, y) => { if (!net) return; const p = poke(x, y); done.push(['press', x / w, y / h]); if (calm.matches) { while (sink(p)); lay(); paint(); return; } pokes.push(p); run(); };
  function stroke(x, y) { const dx = x - hand.x, dy = y - hand.y, d = Math.hypot(dx, dy); hand.way += d; if (hand.way > 9) { pokes.length = 0; const n = Math.max(1, Math.ceil(d / (30 * unit))); for (let i = 1; i <= n; i++) { rub(hand.x + dx * i / n, hand.y + dy * i / n, .55); done.push(['rub', (hand.x + dx * i / n) / w, (hand.y + dy * i / n) / h]); } busy = 1; } hand.x = x; hand.y = y; if (calm.matches) { lay(); paint(); } else run(); }

  // ----- time
  const ease = (t) => 1 - (1 - t) ** 3, INTRO = 880;                                         // began: -1 nothing yet, 1 everything stands, above that the moment the folds started to come
  function tick(t) {
    frame = 0; if (!seen) return; let more = false;
    if (job) { const end = performance.now() + 7; let r; do r = job.next(); while (!r.done && performance.now() < end); if (r.done) { job = null; net = r.value; grow = new Float32Array(net.n); wait = Float32Array.from(net.px, (x, i) => clamp((x / w + net.py[i] / h) / 2, 0, 1)); again(); if (began < 0) began = calm.matches ? 1 : Math.max(2, t); if (began === 1) { lay(); paint(); } } more = true; }
    if (net && !job) {
      if (began > 1 && t - began <= INTRO) { const k = t - began; for (let i = 0; i < net.n; i++) grow[i] = ease(clamp((k - wait[i] * 480) / 380, 0, 1)); lay(grow); paint(); more = true; if (k > INTRO - 1) began = 1; }
      else if (began > 1) { began = 1; lay(); paint(); }
      if (pokes.length) { for (let i = pokes.length - 1; i >= 0; i--) if (!sink(pokes[i])) pokes.splice(i, 1); lay(); paint(); more = true; } else if (busy) { busy = 0; lay(); paint(); }
    }
    if (more) run();
  }
  const run = () => { if (seen && !frame) frame = requestAnimationFrame(tick); };
  // what the hand did before comes back on a new sheet of another size
  function again() { for (const [what, x, y] of done.slice(-400)) { if (what === 'press') { const p = poke(x * w, y * h); while (sink(p)); } else rub(x * w, y * h, .55); } }
  function sheet() { job = makeSheet(w, h, unit, o.crumple / 100, seed); if (calm.matches) { let r; do r = job.next(); while (!r.done); job = null; net = r.value; again(); began = 1; lay(); paint(); } else run(); }
  function fit() {
    const r = boxOf(root); if (r.width < 2 || r.height < 2 || (Math.abs(r.width - w) < .5 && Math.abs(r.height - h) < .5)) return;
    w = r.width; h = r.height; scale = Math.min(devicePixelRatio || 1, 2); const px = w * h * scale * scale; if (px > 4.2e6) scale *= Math.sqrt(4.2e6 / px);
    W = Math.max(2, Math.round(w * scale)); H = Math.max(2, Math.round(h * scale)); canvas.width = W; canvas.height = H; unit = clamp(Math.sqrt(w * h / (1440 * 900)), .34, 1.35);
    if (deep) { HW = Math.max(2, Math.round(w / 3)); HH = Math.max(2, Math.round(h / 3)); gl.bindFramebuffer(gl.FRAMEBUFFER, highF); gl.bindTexture(gl.TEXTURE_2D, highT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, HW, HH, 0, gl.RED, gl.HALF_FLOAT, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, highT, 0); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
    pokes.length = 0; if (!net) flat(); readColours(); print(); paint(); sheet();
  }

  const at = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / (r.width / w || 1), (e.clientY - r.top) / (r.height / h || 1)]; };
  const taken = (el) => !!el.closest('button, a, input, select, textarea, label, summary, [role="button"], [tabindex]');
  root.addEventListener('pointerdown', (e) => { if (e.button !== 0 || taken(e.target) || !net) return; const [x, y] = at(e); hand = { x, y, way: 0 }; try { root.setPointerCapture(e.pointerId); } catch {} press(x, y); }, on);
  root.addEventListener('pointermove', (e) => { if (hand && net && (e.buttons & 1)) stroke(...at(e)); }, on);
  const lift = () => { hand = null; }; root.addEventListener('pointerup', lift, on); root.addEventListener('pointercancel', lift, on);
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault(), on);
  const size = new ResizeObserver(fit); size.observe(root);
  const words = new MutationObserver(() => { readColours(); print(); paint(); }); words.observe(slot, { childList: true, subtree: true, characterData: true });
  document.fonts?.addEventListener?.('loadingdone', () => { print(); paint(); }, on); document.fonts?.ready.then(() => { if (!off.signal.aborted && w) { print(); paint(); } });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); sight.observe(root);
  calm.addEventListener('change', () => { if (net) { began = 1; lay(); paint(); } }, on);
  root.setAttribute('data-live', ''); fit();
  return {
    update(more) { const before = o.crumple, lit = o.light; o = { ...o, ...more }; readColours(); print(); if (before !== o.crumple) sheet(); else if (lit !== o.light && net && !job) lay(); paint(); },
    replay() { if (net && grow && !calm.matches) { began = Math.max(2, performance.now()); run(); } },
    destroy() { off.abort(); size.disconnect(); words.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); seen = false; root.removeAttribute('data-live'); gl.getExtension('WEBGL_lose_context')?.loseContext(); const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh); },
  };
}
