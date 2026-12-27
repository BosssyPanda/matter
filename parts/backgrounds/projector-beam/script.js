// A dark room, one projector, and the dust in its light. The beam is a true pyramid from the lens to the wall: what it lights in the air is summed up exactly along every line of sight, the picture on the wall is bent by the angle it falls at, and every speck of dust flies in the room and is seen only while it is in the light.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, STEPS = 20;
const HEAD = `#version 300 es
precision highp float;
uniform vec4 size; uniform vec3 eye, lens; uniform mat3 aim; uniform vec2 open; uniform vec4 lamp; // size: width, height, dots per px, scale. aim: room to projector. lamp: colour, strength now
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float rnd(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float lump(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(mix(rnd(i), rnd(i + vec3(1., 0., 0.)), f.x), mix(rnd(i + vec3(0., 1., 0.)), rnd(i + vec3(1., 1., 0.)), f.x), f.y), mix(mix(rnd(i + vec3(0., 0., 1.)), rnd(i + vec3(1., 0., 1.)), f.x), mix(rnd(i + vec3(0., 1., 1.)), rnd(i + 1.), f.x), f.y), f.z); }
vec3 out_(vec3 c) { c = c / (1. + max(c - .7, 0.) * .5); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
`;
const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const FILM = `uniform sampler2D film; uniform vec4 shot; // which part of the picture this shot shows
vec3 light(vec2 uv, float lod) { return pow(textureLod(film, shot.xy + uv * shot.zw, lod).rgb, vec3(2.2)); }
`;
// The plaster of the wall, once: slope and colour.
const WALL = `${HEAD}
out vec4 o; float h(vec2 p) { return lump(vec3(p * .011, 1.)) * 5. + lump(vec3(p * vec2(.05, .035), 2.)) * 1.7 + lump(vec3(p * .16, 3.)) * .55 + lump(vec3(p * .55, 4.)) * .20; }
void main() { vec2 p = vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y) / size.z / size.w, e = vec2(.7, 0.); vec2 g = vec2(h(p + e.xy) - h(p - e.xy), h(p + e.yx) - h(p - e.yx)) / 1.4; float a = .86 + .16 * lump(vec3(p * .006, 7.)) + .07 * lump(vec3(p * .07, 8.)); o = vec4(clamp(g * .5 + .5, 0., 1.), a * .8, 1.); }`;
// What the beam lights in the air, at half the size: exact for the falling off with the distance, in steps for picture and smoke.
const AIR = `${HEAD}${FILM}
out vec4 o; uniform vec4 now; // time, smoke, strength of the streaks
void main() {
  vec2 p = vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y) / size.z; vec3 d = vec3(p, 0.) - eye, a = aim * (eye - lens), b = aim * d; float t0 = 0., t1 = 1.;
  for (int i = 0; i < 4; i++) { float s = i % 2 == 0 ? 1. : -1., f0 = i < 2 ? open.x * a.z - s * a.x : open.y * a.z - s * a.y, f1 = i < 2 ? open.x * b.z - s * b.x : open.y * b.z - s * b.y; float t = -f0 / f1; if (f1 > 0.) t0 = max(t0, t); else t1 = min(t1, t); }
  if (t1 <= t0) { o = vec4(0.); return; }
  float len = length(b), mid = -dot(a, b) / (len * len), h = sqrt(max(dot(a, a) - mid * mid * len * len, 9. * size.w * size.w)), sum = (atan((t1 - mid) * len / h) - atan((t0 - mid) * len / h)) / h * size.x * .5;
  vec3 c = vec3(0.); float all = 0., j = ign(gl_FragCoord.xy); for (int i = 0; i < ${STEPS}; i++) { float t = mix(t0, t1, (float(i) + j) / ${STEPS}.); vec3 q = a + b * t, w = eye + d * t; float k = 1. / (dot(q, q) / (size.x * size.x * .02) + 1.); vec2 uv = q.xy / (q.z * open) * .5 + .5; float smoke = mix(1., .30 + 1.4 * lump(vec3(w.xy * .0042, w.z * .0042) / size.w + vec3(now.x * .05, now.x * -.035, now.x * .02)) * (.55 + .9 * lump(w * .013 / size.w + vec3(-now.x * .09, now.x * .05, 0.))), now.y); c += mix(vec3(.34), light(uv, 5.0) * 1.5 + .05, now.z) * smoke * k; all += k; }
  o = vec4(pow(clamp(c / all * lamp.rgb * lamp.a * sum * .5, 0., 1.), vec3(.5)), 1.); }`;
const ROOM = `${HEAD}${FILM}
out vec4 o; uniform sampler2D wall, air; uniform vec3 dark, mean; uniform vec4 now, patch_; uniform vec2 quiet; // patch_: middle and size of the lit place
void main() {
  vec2 dots = vec2(gl_FragCoord.x, size.y * size.z - gl_FragCoord.y), p = dots / size.z; vec4 m = texelFetch(wall, ivec2(gl_FragCoord.xy), 0); vec2 g = (m.xy - .5) * 2.; vec3 n = normalize(vec3(-g * .55, 1.)), w = vec3(p, 0.), L = normalize(lens - w); float albedo = m.z / .8;
  vec3 q = aim * (w - lens); vec2 uv = q.xy / (q.z * open) * .5 + .5, e = .5 - abs(uv - .5), px = fwidth(uv) * (1.4 + 1.6 * abs(uv.x - .4)); vec2 r = max(vec2(.020, .032) - e, 0.) / vec2(.020, .032); float gate = smoothstep(0., px.x, e.x) * smoothstep(0., px.y, e.y) * smoothstep(1.08, .94, length(r)); if (q.z < 0.) gate = 0.;
  float R = length(vec3(patch_.xy, 0.) - lens), fall = R * R / dot(w - lens, w - lens), lean = max(dot(n, L), 0.) / max(L.z, .2); float lod = log2(max(length(dFdx(uv * vec2(textureSize(film, 0)) * shot.zw)), length(dFdy(uv * vec2(textureSize(film, 0)) * shot.zw)))) + abs(uv.x - .4) * 1.3;
  vec3 c = dark * (.55 + .45 * albedo) * (.62 + .5 * smoothstep(1.2, .1, length((p - patch_.xy) / size.xy))); vec2 far = (p - patch_.xy) / (patch_.zw * 1.15); c += mean * lamp.rgb * lamp.a * albedo * .055 / (1. + dot(far, far) * 2.2) * (.9 + .25 * dot(n.xy, normalize(patch_.xy - p + .01)));
  float shade = 1. - quiet.x * smoothstep(quiet.y + .10, quiet.y + .50, p.y / size.y) * .74; c += light(clamp(uv, 0., 1.), max(lod, 0.)) * lamp.rgb * lamp.a * gate * fall * lean * albedo * .92 * shade;
  vec2 h2 = vec2(p.x, size.y - p.y) / size.xy, t = 1.1 / vec2(textureSize(air, 0)); vec3 s = (texture(air, h2 + t * vec2(1., .4)).rgb + texture(air, h2 + t * vec2(-.4, 1.)).rgb + texture(air, h2 - t * vec2(1., .4)).rgb + texture(air, h2 - t * vec2(-.4, 1.)).rgb) * .25; c += s * s * 2.;
  vec2 spot = eye.xy + (lens.xy - eye.xy) * eye.z / (eye.z - lens.z); float away = length(p - spot) / size.w; c += lamp.rgb * lamp.a * .20 / (1. + away * away / 9000.) * exp(-away / 210.); o = vec4(out_(c) + (ign(dots) - .5) / 200., 1.); }`;
const DUST = `#version 300 es
precision highp float; layout(location = 0) in vec4 at; layout(location = 1) in vec4 own; // at: place in the room, how far it has turned. own: size, brightness, kind
uniform vec4 size; uniform vec3 eye, lens; uniform mat3 aim; uniform vec2 open; uniform vec4 lamp, shot; uniform float amount; uniform sampler2D film; out vec4 v;
void main() { vec3 q = aim * (at.xyz - lens); vec2 uv = q.xy / (max(q.z, 1.) * open); float in_ = step(0., q.z) * smoothstep(1.01, .96, abs(uv.x)) * smoothstep(1.01, .95, abs(uv.y)); if (in_ <= 0. || own.w > amount) { gl_Position = vec4(3.); gl_PointSize = 1.; v = vec4(0.); return; }
  float k = eye.z / (eye.z - at.z), lum = dot(pow(textureLod(film, shot.xy + (uv * .5 + .5) * shot.zw, 5.).rgb, vec3(2.2)), vec3(.3, .6, .1)), blur = abs(k - 1.05) * 40. * size.w, d = own.x * k * size.w, big = sqrt(d * d + blur * blur), flash = pow(abs(cos(at.w)), 26.), near = clamp(size.x * size.x * .10 / dot(q, q), .25, 6.);
  float power = (.62 + 7.5 * flash * own.y) * (.35 + 1.5 * lum) * near * lamp.a * in_ * pow(d * d / (big * big + 1.), .80) * 1.35; vec2 p = eye.xy + (at.xy - eye.xy) * k; gl_Position = vec4(p.x / size.x * 2. - 1., 1. - p.y / size.y * 2., 0., 1.); gl_PointSize = max(big, 1.3) * size.z + 1.; v = vec4(min(power, 1.4), blur / big, gl_PointSize, own.z); }`;
const SPECK = `#version 300 es
precision highp float; in vec4 v; out vec4 o; uniform vec4 lamp; void main() { vec2 q = gl_PointCoord * 2. - 1.; float r = length(q), px = 2.5 / v.z, disc = smoothstep(1., 1. - px * 2., r) * (.72 + .5 * r * r), dot_ = exp(-r * r * 3.2) * smoothstep(1., .8, r); float a = v.x * mix(dot_, disc, smoothstep(.72, .97, v.y)); o = vec4(pow(lamp.rgb, vec3(.6)) * a, 0.); }`;

export function mount(root, options = {}) {
  let o = { dust: 60, smoke: 55, quiet: 60, from: 'Right', ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, num = (v, d) => clamp((Number.isFinite(Number(v)) ? Number(v) : d) / 100, 0, 1);
  let canvas = root.querySelector('.mt-projector-beam__room'), gl = null, W = 0, H = 0, s = 1, raf = 0, last = 0, dead = false, seen = false, begun = false, clock = 0; const img = root.querySelector('.mt-projector-beam__film'), P = {}, T = {}, dye = {}, B = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0 }, hand = { x: -9e3, y: 0, vx: 0, vy: 0, t: 0 }, F = { on: 0, act: null, shot: 0, mean: [0.2, 0.2, 0.2], wide: 1.6 };
  const N = 3400, at = new Float32Array(N * 4), own = new Float32Array(N * 4), push = new Float32Array(N * 3);
  const SHOTS = [[0, 0, 1], [0.06, 0.04, 0.58], [0.38, 0.36, 0.60], [0.40, 0.02, 0.54]];

  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) return false; canvas.style.visibility = 'hidden';
    for (const [k, a, b] of [['wall', FULL, WALL], ['air', FULL, AIR], ['room', FULL, ROOM], ['dust', DUST, SPECK]]) { const g = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]]) { const q = gl.createShader(t); gl.shaderSource(q, x); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(`${k}: ${gl.getShaderInfoLog(q)}`); gl.attachShader(g, q); gl.deleteShader(q); } gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || k); const known = {}; P[k] = { g, u: (n) => known[n] ??= gl.getUniformLocation(g, n) }; }
    T.none = gl.createVertexArray(); T.box = gl.createFramebuffer(); T.many = gl.createVertexArray(); T.at = gl.createBuffer(); T.own = gl.createBuffer(); gl.bindVertexArray(T.many); for (const [i, k, a, how] of [[0, 'at', at, gl.DYNAMIC_DRAW], [1, 'own', own, gl.STATIC_DRAW]]) { gl.bindBuffer(gl.ARRAY_BUFFER, T[k]); gl.bufferData(gl.ARRAY_BUFFER, a, how); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); } gl.bindVertexArray(T.none);
    T.film = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, T.film); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([150, 140, 130, 255])); return true;
  }
  const look = (i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); }, set = (...rows) => { for (const [k, v] of rows) gl.texParameteri(gl.TEXTURE_2D, k, v); };
  function target(k, w, h) { if (T[k]) gl.deleteTexture(T[k]); T[k] = gl.createTexture(); look(0, T[k]); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, w, h); const f = k === 'wall' ? gl.NEAREST : gl.LINEAR; set([gl.TEXTURE_MIN_FILTER, f], [gl.TEXTURE_MAG_FILTER, f], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]); }
  function colours() { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe); for (const [k, v, plain] of [['dark', '--dark', '#0d0b0a'], ['lamp', '--lit', '#ffd9a0']]) { probe.style.color = `var(${v})`; x.fillStyle = plain; x.fillStyle = getComputedStyle(probe).color; x.fillRect(0, 0, 1, 1); dye[k] = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((a) => (a / 255) ** 2.2); } probe.remove(); }

  // ---- the film: any picture; a picture that may not be read stays a plain warm light
  function film() {
    if (!gl || !img.complete || !img.naturalWidth) return; const c = document.createElement('canvas'), k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)); c.width = Math.max(2, Math.round(img.naturalWidth * k)); c.height = Math.max(2, Math.round(img.naturalHeight * k)); const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height); const tiny = document.createElement('canvas'); tiny.width = tiny.height = 8; const y = tiny.getContext('2d', { willReadFrequently: true }); y.drawImage(c, 0, 0, 8, 8); let d; try { d = y.getImageData(0, 0, 8, 8).data; } catch { return; }
    F.mean = [0, 1, 2].map((i) => { let q = 0; for (let j = i; j < 256; j += 4) q += (d[j] / 255) ** 2.2; return q / 64; }); F.wide = c.width / c.height; if (T.film) gl.deleteTexture(T.film); T.film = gl.createTexture(); look(0, T.film); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); set([gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]); if (begun) { draw(); wake(); }
  }

  // ---- where lamp, wall and eye stand
  const left = () => o.from === 'Left', G = {};
  function lay() {
    const q = getComputedStyle(root), w = Math.round(parseFloat(q.width) || 0), h = Math.round(parseFloat(q.height) || 0); if (w < 20 || h < 20) return false; W = w; H = h; s = clamp(Math.sqrt(W * H) / 1138, 0.42, 1.5); const tall = W < H * 0.9;
    G.eye = [W / 2, H * 0.5, Math.max(W, H * 1.2) * 1.25]; G.rest = tall ? [W * 0.46, H * 0.36] : [W * 0.355, H * 0.47]; G.lens = tall ? [W * 0.86, H * 0.10, G.eye[2] * 0.40] : [W * 0.845, H * 0.235, G.eye[2] * 0.36]; if (left()) { G.rest[0] = W - G.rest[0]; G.lens[0] = W - G.lens[0]; }
    const way = Math.hypot(G.rest[0] - G.lens[0], G.rest[1] - G.lens[1], G.lens[2]), high = Math.min(H * (tall ? 0.30 : 0.64), W * (tall ? 0.62 : 0.36)); G.open = [high * 0.5 * 1.6 / way, high * 0.5 / way]; G.patch = [high * 0.95, high * 0.6];
    Object.assign(B, { x: G.rest[0], y: G.rest[1], vx: 0, vy: 0, tx: G.rest[0], ty: G.rest[1] }); if (!gl) return true;
    const Z = Math.min(clamp(devicePixelRatio || 1, 1, 2), Math.sqrt(3.2e6 / (W * H))); canvas.width = Math.round(W * Z); canvas.height = Math.round(H * Z); target('wall', canvas.width, canvas.height); target('air', Math.ceil(W / 2), Math.ceil(H / 2)); gl.disable(gl.BLEND); into('wall', canvas.width, canvas.height); const u = P.wall.u; gl.useProgram(P.wall.g); gl.uniform4f(u('size'), W, H, canvas.width / W, s); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); scatter(); return true;
  }
  const into = (k, w, h) => { gl.bindFramebuffer(gl.FRAMEBUFFER, T.box); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, T[k], 0); gl.viewport(0, 0, w, h); gl.bindVertexArray(T.none); };
  /** Dust everywhere in the room, more of it where the beam usually is. */
  function scatter() {
    let seed = 7; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, m = matrix(); for (let i = 0; i < N; i++) { let p; if (i % 3) { const d = lerp(0.16, 1, Math.cbrt(r())) * Math.hypot(G.rest[0] - G.lens[0], G.rest[1] - G.lens[1], G.lens[2]), a = (r() * 2.5 - 1.25) * G.open[0] * d, b = (r() * 2.5 - 1.25) * G.open[1] * d; p = [0, 1, 2].map((k) => G.lens[k] + m[k * 3] * a + m[k * 3 + 1] * b + m[k * 3 + 2] * d); } else p = [r() * W, r() * H, r() * G.eye[2] * 0.7]; at.set([p[0], p[1], clamp(p[2], 1, G.eye[2] * 0.78), r() * 6.283], i * 4); own.set([lerp(1.1, 3.4, r() ** 3), r() ** 2, lerp(0.25, 1.7, r()) * (r() < 0.5 ? -1 : 1), (i + 0.5) / N], i * 4); } push.fill(0); if (gl) { gl.bindBuffer(gl.ARRAY_BUFFER, T.own); gl.bufferData(gl.ARRAY_BUFFER, own, gl.STATIC_DRAW); }
  }
  /** Rows: right, down, forward of the projector. In the order the shader reads it: columns. */
  function matrix() { const f = [B.x - G.lens[0], B.y - G.lens[1], -G.lens[2]], n = Math.hypot(...f); f.forEach((_, i) => { f[i] /= n; }); let r = [-f[2], 0, f[0]]; const k = Math.hypot(...r); r = r.map((v) => v / k); if (r[0] < 0) r = r.map((v) => -v); const d = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]], q = d[1] < 0 ? d.map((v) => -v) : d; return [r[0], q[0], f[0], r[1], q[1], f[1], r[2], q[2], f[2]]; }

  // ---- one picture
  function shotNow() { const [x, y, k] = SHOTS[F.shot % SHOTS.length], want = 1.6, wide = F.wide > want ? want / F.wide : 1, high = F.wide > want ? 1 : F.wide / want, jump = calm() ? 0 : Math.sin(Math.floor(clock * 24) * 12.9) * 0.0011; return [(1 - wide) / 2 + x * wide, (1 - high) / 2 + y * high + jump, wide * k, high * k]; }
  function draw() {
    if (!gl || !T.wall || !W) return; const m = matrix(), Z = canvas.width / W, shot = shotNow(), beat = calm() ? 1 : 1 + 0.022 * Math.sin(clock * 41) * Math.sin(clock * 7.3) + 0.012 * Math.sin(clock * 93), power = F.on * beat;
    const common = (k, dots) => { const { g, u } = P[k]; gl.useProgram(g); gl.uniform4f(u('size'), W, H, dots, s); gl.uniform3f(u('eye'), ...G.eye); gl.uniform3f(u('lens'), ...G.lens); gl.uniformMatrix3fv(u('aim'), false, m); gl.uniform2f(u('open'), ...G.open); gl.uniform4f(u('lamp'), ...dye.lamp, power); gl.uniform4f(u('shot'), ...shot); gl.uniform1i(u('film'), 0); return u; };
    look(0, T.film); gl.disable(gl.BLEND); const w2 = Math.ceil(W / 2), h2 = Math.ceil(H / 2); into('air', w2, h2); let u = common('air', w2 / W); gl.uniform4f(u('now'), clock, num(o.smoke, 55), 0.75, 0); gl.uniform4f(u('lamp'), ...dye.lamp, power * (0.12 + 1.1 * num(o.smoke, 55))); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    u = common('room', Z); look(1, T.wall); look(2, T.air); look(0, T.film); gl.uniform1i(u('wall'), 1); gl.uniform1i(u('air'), 2); gl.uniform3f(u('dark'), ...dye.dark); gl.uniform3f(u('mean'), ...F.mean); gl.uniform4f(u('patch_'), B.x, B.y, ...G.patch); gl.uniform2f(u('quiet'), num(o.quiet, 60), G.rest[1] / H - 0.34); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.bindVertexArray(T.many); gl.bindBuffer(gl.ARRAY_BUFFER, T.at); gl.bufferSubData(gl.ARRAY_BUFFER, 0, at); u = common('dust', Z); gl.uniform1f(u('amount'), num(o.dust, 60)); gl.drawArrays(gl.POINTS, 0, N); gl.bindVertexArray(T.none); if (canvas.style.visibility) canvas.style.visibility = '';
  }

  // ---- slow air, a hand that stirs it, a lamp on a heavy stand
  function step(dt) {
    clock += dt; const n = 2; for (let i = 0; i < n; i++) { const k = dt / n; B.vx += ((B.tx - B.x) * 26 - B.vx * 6.6) * k; B.vy += ((B.ty - B.y) * 26 - B.vy * 6.6) * k; B.x += B.vx * k; B.y += B.vy * k; }
    if (F.act) { F.act.t += dt; const t = F.act.t; F.on = F.act.first ? clamp((t - 0.25) / 0.5, 0, 1) ** 2 * (t < 0.42 ? 0.5 + 0.5 * Math.sin(t * 90) : 1) : t < 0.07 ? 0.15 : t < 0.15 ? 0.9 : t < 0.24 ? 0.05 : clamp(0.4 + (t - 0.24) * 2.6, 0, 1); if (!F.act.first && !F.act.done && t > 0.2) { F.act.done = true; F.shot += 1; } if (t > 0.9) { F.on = 1; F.act = null; } }
    const c = clock, swing = Math.hypot(B.vx, B.vy), hot = performance.now() - hand.t < 90 && Math.hypot(hand.vx, hand.vy) > 30, R2 = (230 * s) ** 2, D = G.eye[2], fade = Math.exp(-dt / 1.5), deep = D * 0.76; hand.vx *= Math.exp(-dt * 9); hand.vy *= Math.exp(-dt * 9);
    for (let i = 0; i < N; i++) {
      const a = i * 4, b = i * 3, x = at[a], y = at[a + 1], z = at[a + 2]; if (hot) { const k = D / (D - z), dx = G.eye[0] + (x - G.eye[0]) * k - hand.x, dy = G.eye[1] + (y - G.eye[1]) * k - hand.y, f = Math.exp(-(dx * dx + dy * dy) / R2) * dt * 3.4; if (f > 0.0004) { push[b] += (hand.vx * 0.30 - dy * 1.1) * f; push[b + 1] += (hand.vy * 0.30 + dx * 1.1) * f; push[b + 2] += Math.sin(i) * 40 * f; } }
      push[b] *= fade; push[b + 1] *= fade; push[b + 2] *= fade; const q = 6.5 * s, vx = q * (Math.sin(y * 0.0071 + c * 0.17) + 0.6 * Math.cos(z * 0.0093 - c * 0.11 + y * 0.004)), vy = q * (0.75 * Math.sin(x * 0.0066 - c * 0.14) + 0.5 * Math.cos(z * 0.008 + c * 0.09)) + own[a] * 0.8, vz = q * 0.8 * Math.sin(x * 0.005 + y * 0.006 + c * 0.1);
      let X = x + (vx + push[b]) * dt, Y = y + (vy + push[b + 1]) * dt, Zz = z + (vz + push[b + 2]) * dt; if (X < -30) X = W + 20; else if (X > W + 30) X = -20; if (Y < -30) Y = H + 20; else if (Y > H + 30) Y = -20; if (Zz < 1) Zz = deep - 2; else if (Zz > deep) Zz = 2; at[a] = X; at[a + 1] = Y; at[a + 2] = Zz; at[a + 3] += (own[a + 2] + (Math.abs(push[b]) + Math.abs(push[b + 1])) * 0.05) * dt;
    } return swing;
  }
  function frame(now) { raf = 0; if (dead || !begun || !gl || !seen) return; const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now; if (calm()) { B.x = B.tx; B.y = B.ty; F.on = 1; F.act = null; draw(); return; } step(dt); draw(); wake(); }
  const wake = () => { if (!raf && begun && !dead && gl && seen && !document.hidden) { if (performance.now() - last > 80) last = performance.now() - 16; raf = requestAnimationFrame(frame); } };
  on(window, 'pointermove', (e) => { if (!begun || e.pointerType === 'touch') return; const b = root.getBoundingClientRect(), k = b.width / W || 1, x = (e.clientX - b.left) / k, y = (e.clientY - b.top) / k, t = performance.now(), dt = clamp((t - hand.t) / 1000, 0.004, 0.1); if (hand.t && t - hand.t < 200) { hand.vx = lerp(hand.vx, (x - hand.x) / dt, 0.5); hand.vy = lerp(hand.vy, (y - hand.y) / dt, 0.5); } hand.x = x; hand.y = y; hand.t = t; B.tx = G.rest[0] + clamp((x - W / 2) / W, -0.6, 0.6) * W * 0.34; B.ty = G.rest[1] + clamp((y - H / 2) / H, -0.6, 0.6) * H * 0.36; wake(); });
  on(document, 'pointerdown', (e) => { if (!begun || !gl || e.button || F.act || e.target.closest?.('a, button, input, select, textarea, label, summary, [role="button"], [tabindex]')) return; const b = root.getBoundingClientRect(); if (e.clientX < b.left || e.clientX > b.right || e.clientY < b.top || e.clientY > b.bottom) return; if (calm()) { F.shot += 1; draw(); return; } F.act = { t: 0 }; wake(); });
  on(document, 'visibilitychange', () => wake());

  function begin() { if (!lay()) return; begun = true; clock = 3; F.shot = 0; F.on = calm() ? 1 : 0; F.act = calm() ? null : { t: 0, first: true }; if (gl) { draw(); wake(); } }
  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H) && lay()) { draw(); wake(); } }), sight = new IntersectionObserver((all) => { seen = all.at(-1).isIntersecting; if (seen && !begun) begin(); else if (seen) wake(); });
  colours(); try { root.classList.toggle('is-flat', !setup()); } catch { gl = null; root.classList.add('is-flat'); } on(canvas, 'webglcontextlost', () => { gl = null; root.classList.add('is-flat'); }); on(img, 'load', film); film(); size.observe(root); sight.observe(root);

  return {
    update(more) { const was = o; o = { ...o, ...more }; colours(); if (!begun) return; if (was.from !== o.from && !lay()) return; if (gl) { draw(); wake(); } },
    replay() { begin(); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); if (gl) { for (const k of ['wall', 'air', 'film']) if (T[k]) gl.deleteTexture(T[k]); for (const k in P) gl.deleteProgram(P[k].g); gl.getExtension('WEBGL_lose_context')?.loseContext(); } const fresh = canvas.cloneNode(false); fresh.removeAttribute('style'); canvas.replaceWith(fresh); canvas = fresh; root.classList.remove('is-flat'); },
  };
}
