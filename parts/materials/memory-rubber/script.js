// A slab of soft rubber. Its surface is a field of depths with two memories: one lets go at once, the other creeps back. What is pushed down comes up again around the dent,
// letters under a weight are flattened, and a heavy steel ball rolls to the deepest place there is.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;

const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
// a, b: where a weight was and is; its width, its depth, how much of the dent creeps back, how much waits for the first touch
const SINK = `#version 300 es
precision highp float; uniform sampler2D was; uniform vec4 a[2], b[2], keep; out vec4 o;
void main() {
  vec2 p = gl_FragCoord.xy * 2.; vec4 d = texelFetch(was, ivec2(gl_FragCoord.xy), 0); d.x *= keep.x; d.y = max(0., d.y * keep.y - keep.w); d.z *= keep.z;
  for (int i = 0; i < 2; i++) { if (b[i].y <= 0.) continue; vec2 q = p - a[i].xy, s = a[i].zw - a[i].xy; float t = length(q - s * clamp(dot(q, s) / max(dot(s, s), 1e-4), 0., 1.)) / b[i].x; if (t >= 1.) continue;
    float f = 1. - t * t * (3. - 2. * t), need = max(0., b[i].y * f - d.x - d.y - d.z); d += need * vec4(1. - b[i].z - b[i].w, b[i].z, b[i].w, 0.); float turn = d.x * .06 * f; d.x -= turn; d.y += turn; }
  o = d;
}`;
const SMEAR = `#version 300 es
precision highp float; uniform sampler2D from; uniform vec4 way; out vec4 o; // way: one step, size of the picture
void main() { vec2 at = gl_FragCoord.xy / way.zw; float s = 0., w = 0.; for (int i = -9; i < 10; i++) { float g = exp(-float(i * i) / 34.); vec4 t = texture(from, at + way.xy * float(i)); s += g * (t.x + t.y + t.z); w += g; } o = vec4(s / w, 0., 0., 1.); }`;
const LOOK = `#version 300 es
precision highp float; uniform sampler2D sim, sag, word; uniform vec4 size, ball, look; uniform vec3 base; out vec4 o; // size: width, height, pixels per unit, scale. ball: place, radius, height of its middle. look: letters, grain
const vec3 L = vec3(-.545, .585, .600);
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
float rim(vec2 p) { vec2 h = size.xy * .5, q = abs(p - h) - h + 26. * size.w; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - 26. * size.w; }
float deep(vec2 p) { vec3 d = texture(sim, p / size.xy).xyz; return d.x + d.y + d.z; }
float H(vec2 p) { float d = deep(p), e = -rim(p) / size.w, edge = 7. * exp(-pow((e - 14.) / 6.5, 2.)) - 20. * pow(1. - clamp(e / 11., 0., 1.), 2.3); return texture(word, p / size.xy).x * look.x * mix(.46, 1., exp(-d / (8. * size.w))) + .62 * texture(sag, p / size.xy).x - d + edge * size.w; }
vec2 bumps(vec2 q) { return vec2(lump(q + vec2(.35, 0.)) - lump(q - vec2(.35, 0.)), lump(q + vec2(0., .35)) - lump(q - vec2(0., .35))); }
float bar(float v, float a, float b, float s) { return smoothstep(a - s, a + s, v) * (1. - smoothstep(b - s, b + s, v)); }
// the room above, a little soft as in real steel: a pale ceiling, a big window with bars at the upper left, a strip of light at the right, dark walls down to the horizon
vec3 room(vec3 r) {
  float t = clamp(r.z, 0., 1.), turned = r.x / max(length(r.xy), 1e-3); vec2 q = r.xy / max(t, .10); float w = bar(q.x, -1.9, -.42, .07) * bar(q.y, -.62, .74, .07) * (1. - .9 * bar(q.x, -1.12, -1.04, .02)) * (1. - .9 * bar(q.y, .04, .12, .02)), s = bar(q.x, 1.15, 1.75, .16) * bar(q.y, -1.8, 1.1, .4);
  vec3 c = mix(vec3(.020, .018, .021), vec3(.60, .595, .61), smoothstep(.04, .46, t) * (.42 + .58 * smoothstep(1.0, -.7, r.x))); c = mix(c, vec3(.17, .165, .175), .85 * smoothstep(.62, 1., t)); return c + vec3(1., .985, .95) * (w * 1.1 + s * .36);
}
float shade(vec3 P, vec3 N, out float near) { // how the ball darkens the rubber: its shadow, and the sky it hides
  near = 1.; if (ball.w <= 0.) return 1.; vec3 to = vec3(ball.xy, ball.w) - P; float along = dot(to, L), off = sqrt(max(0., dot(to, to) - along * along)), far = length(to); near = 1. - .85 * clamp(dot(N, to) / far, 0., 1.) * min(1., ball.z * ball.z / (far * far)); near *= 1. - .5 * exp(-max(0., length(to.xy) - ball.z) / (.15 * ball.z)); return along < 0. ? 1. : mix(.10, 1., smoothstep(-.42 * along, .42 * along, off - ball.z)); }
void main() {
  vec2 p = gl_FragCoord.xy / size.z; float U = size.w, out_ = 1. - smoothstep(-.5, .5, rim(p) * size.z); if (out_ <= 0.) { o = vec4(0.); return; }
  float h = H(p), d = deep(p), e = .8; vec2 g = vec2(H(p + vec2(e, 0.)) - H(p - vec2(e, 0.)), H(p + vec2(0., e)) - H(p - vec2(0., e))) / (2. * e); vec2 q = p / U * .62; g += (bumps(q) + .8 * bumps(q * 2.03 + 9.)) * look.y;
  vec3 N = normalize(vec3(-g, 1.)); float hit = 0.; for (int i = 1; i < 9; i++) { float t = float(i * i) * .95 * U; hit = max(hit, (H(p + normalize(L.xy) * t) - h - t * .75) / (3. * U + t * .42)); }
  float hollow = clamp((d - texture(sag, p / size.xy).x) / (24. * U), 0., 1.), near, sun = shade(vec3(p, h), N, near) * (1. - .82 * smoothstep(0., 1.25, hit)), dif = clamp((dot(N, L) + .20) / 1.20, 0., 1.), fall = mix(1.10, .80, clamp(p.x / size.x * .62 + (1. - p.y / size.y) * .52, 0., 1.));
  vec3 warm = base * base * vec3(1.15, .75, .70); vec3 c = base * .30 * near * (1. - .70 * hollow) + base * 1.02 * dif * sun * fall + warm * (.10 + .34 * hollow) * near; // a little light comes through the rubber where it is thin
  c += vec3(1., .95, .92) * (.11 * pow(max(dot(N, normalize(L + vec3(0., 0., 1.))), 0.), 20.) * sun * fall + .05 * pow(1. - N.z, 2.) * near);
  // the ball
  if (ball.w > 0.) { vec2 k = (p - ball.xy) / ball.z; float r2 = dot(k, k), in_ = 1. - smoothstep(-.6, .6, (sqrt(r2) - 1.) * ball.z * size.z); if (in_ > 0.) {
    // the room leans over the ball: so the rubber shows as a crescent at the lower edge, as on every steel ball one has seen, and wanders as the ball rolls
    vec3 n = vec3(k, sqrt(max(0., 1. - r2))), r = 2. * n.z * n - vec3(0., 0., 1.), up = normalize(vec3(-.20 + .5 * (ball.x / size.x - .5), .98 + .3 * (ball.y / size.y - .5), .66)), ax = normalize(cross(vec3(0., 1., 0.), up)), ay = cross(up, ax), q = vec3(dot(r, ax), dot(r, ay), dot(r, up));
    float edge = sqrt(r2), away = dot(k, vec2(-.68, .73)); vec3 below = base * mix(1., .12, smoothstep(.10, 1., -q.z)) * mix(.30, 1., smoothstep(-.95, -.15, away));
    vec3 s = mix(room(q), below, smoothstep(.04, -.05, q.z)) * vec3(.91, .92, .94); s *= 1. - .72 * smoothstep(.84, 1., edge) * smoothstep(.55, -.6, away); s += vec3(.10, .095, .095) * smoothstep(.93, 1., edge) * smoothstep(.2, 1., away); c = mix(c, s, in_); } }
  c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4((c + (rnd(gl_FragCoord.xy) - .5) / 255.) * out_, out_);
}`;

export function mount(root, options = {}) {
  let o = { soft: 60, memory: 50, relief: 55, grain: 45, ball: true, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = root.querySelector('.mt-memory-rubber__slab'), lies = root.querySelector('.mt-memory-rubber__lies'), words = () => root.querySelector('.mt-memory-rubber__title');
  let gl = null, W = 0, H = 0, u = 1, raf = 0, dead = false, begun = false, last = 0, A, B, S1, S2, T, P = {}, colour = [0.75, 0.12, 0.15], show = null, left = 0, waiting = true, aim = null;
  const b = { x: 0, y: 0, vx: 0, vy: 0, ox: 0, oy: 0 }, hand = { x: 0, y: 0, ox: 0, oy: 0, deep: 0, want: 0, wide: 1, on: false, ball: false, dx: 0, dy: 0, over: false };
  const R = () => 82 * u, sink = () => R() * (0.20 + 0.62 * (clamp(o.soft, 0, 100) / 100)), width = () => { const s = sink(); return Math.sqrt(2 * R() * s - s * s) * 1.72; }, later = () => { if (!raf && !dead && gl && begun) raf = requestAnimationFrame(frame); };

  // ---- drawing tools
  function make(f, names) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); gl.deleteShader(h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link'); return { p, U: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])) }; }
  function sheet(w, h, kind = gl.RGBA16F) { w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, kind, w, h); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f, w, h }; }
  const loose = (...all) => { for (const s of all) if (s) { gl.deleteTexture(s.t); gl.deleteFramebuffer(s.f); } }, look = (unit, s, at) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, s.t); gl.uniform1i(at, unit); }, into = (s) => { gl.bindFramebuffer(gl.FRAMEBUFFER, s?.f ?? null); gl.viewport(0, 0, s?.w ?? canvas.width, s?.h ?? canvas.height); };
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl || (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))) return false;
    P = { sink: make(SINK, ['was', 'a', 'b', 'keep']), smear: make(SMEAR, ['from', 'way']), look: make(LOOK, ['sim', 'sag', 'word', 'size', 'ball', 'look', 'base']) }; return true;
  }
  const smear = (from, to, dx, dy) => { gl.useProgram(P.smear.p); into(to); look(0, from, P.smear.U.from); gl.uniform4f(P.smear.U.way, dx, dy, to.w, to.h); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  function dye() { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#e2606b'; x.fillStyle = getComputedStyle(lies).outlineColor; x.fillRect(0, 0, 1, 1); colour = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); }

  // ---- the words, moulded with round shoulders
  function mould() {
    const t = words(), text = (t?.textContent || '').replace(/\s+/g, ' ').trim(), q = Math.min(2, Math.max(1, devicePixelRatio || 1)) > 1.4 ? 1.5 : 1, c = document.createElement('canvas'), w = Math.round(W * q), h = Math.round(H * q); c.width = w; c.height = h; const pen = c.getContext('2d'), face = (px) => `400 ${px}px "Rubik Mono One", sans-serif`;
    if (document.fonts && !document.fonts.check(face(40), text || 'a')) document.fonts.load(face(40), text || 'a').then(() => { if (!dead && begun) { mould(); draw(); } }, () => {});
    if (text) {
      const all = text.split(' '), wide = (s) => { pen.font = face(100); return pen.measureText(s).width / 100; }; let best = null;
      for (let n = 1; n <= Math.min(4, all.length); n++) { const lines = []; let rest = [...all], room = all.join(' ').length / n; while (rest.length) { let s = rest.shift(); while (rest.length && (lines.length === n - 1 || (s + rest[0]).length < room * 1.08)) s += ` ${rest.shift()}`; lines.push(s); } const px = Math.min((W * 0.86) / Math.max(...lines.map(wide)), (H * 0.70) / (0.72 + (lines.length - 1) * 0.92)); if (!best || px > best.px) best = { px, lines }; }
      pen.font = face(best.px * q); pen.fillStyle = '#fff'; pen.textAlign = 'center'; pen.textBaseline = 'alphabetic'; const cap = 0.70 * best.px, step = 0.92 * best.px, top = H * 0.5 - (cap + step * (best.lines.length - 1)) / 2; best.lines.forEach((s, i) => pen.fillText(s, w / 2, (top + cap + step * i) * q));
    }
    const raw = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, raw); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    loose(T); T = sheet(w, h); const half = sheet(w, h), k = Math.max(0.35, (1.15 * u * q)); smear({ t: raw }, half, k / w, 0); smear(half, T, 0, k / h); loose(half); gl.deleteTexture(raw);
  }

  // ---- one moment: what weighs on the slab, and what the slab forgets
  function press(dt, set) { // a fast ball presses many times on its way, or the furrow would show ribs
    const m = 0.4 + 2.6 * (clamp(o.memory, 0, 100) / 100), U = P.sink.U, far = Math.max(Math.hypot(b.x - b.ox, b.y - b.oy), Math.hypot(hand.x - hand.ox, hand.y - hand.oy) * (hand.deep > 0 ? 1 : 0)), n = clamp(Math.ceil(far / (7 * u)), 1, 12), t = dt / n, wide = o.ball ? width() : 1, deep = o.ball ? sink() : 0;
    gl.useProgram(P.sink.p); gl.uniform4f(U.keep, Math.exp(-t / 0.16), Math.exp(-t / (0.42 * m)), waiting ? 1 : Math.exp(-t / (0.55 * m)), (t * 2.2 * u) / m); gl.uniform4fv(U.b, [wide, deep, set ? 0.10 : 0.62, set ? 0.85 : 0, hand.wide, hand.deep, 0.5, 0]);
    for (let i = 0; i < n; i++) { const f = i / n, g = (i + 1) / n; into(B); look(0, A, U.was); gl.uniform4fv(U.a, [lerp(b.ox, b.x, f), lerp(b.oy, b.y, f), lerp(b.ox, b.x, g), lerp(b.oy, b.y, g), lerp(hand.ox, hand.x, f), lerp(hand.oy, hand.y, f), lerp(hand.ox, hand.x, g), lerp(hand.oy, hand.y, g)]); gl.drawArrays(gl.TRIANGLES, 0, 3); [A, B] = [B, A]; }
    b.ox = b.x; b.oy = b.y; hand.ox = hand.x; hand.oy = hand.y;
  }
  function draw() {
    const r = clamp(devicePixelRatio || 1, 1, 2), w = Math.round(W * r), h = Math.round(H * r), U = P.look.U; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const k = 5.4 * u; smear(A, S1, k / W, 0); smear(S1, S2, 0, k / H);
    gl.useProgram(P.look.p); into(null); look(0, A, U.sim); look(1, S2, U.sag); look(2, T, U.word); gl.uniform4f(U.size, W, H, w / W, u); gl.uniform4f(U.ball, b.x, b.y, R(), o.ball ? R() - sink() + 0.62 * sink() * 0.55 : 0); gl.uniform4f(U.look, 15 * u * (clamp(o.relief, 0, 100) / 55), (clamp(o.grain, 0, 100) / 100) ** 1.5 * 1.05, 0, 0); gl.uniform3f(U.base, ...colour); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const lie = lies.firstElementChild; if (lie && lie !== words()) { const near = Math.exp(-(((hand.x - W / 2) ** 2 + (hand.y - H / 2) ** 2) / (0.09 * W * W))); lie.style.scale = String(1 - (hand.deep / (30 * u)) * near * 0.022); } // what lies on it sinks along
  }
  const PATH = [[-0.10, 0.80], [0.10, 0.70], [0.30, 0.36], [0.52, 0.62], [0.70, 0.54], [0.825, 0.30]], along = (t) => { const n = clamp(t, 0, 1) * (PATH.length - 1), i = Math.min(PATH.length - 2, Math.floor(n)), f = n - i, g = (j) => PATH[clamp(j, 0, PATH.length - 1)]; return [0, 1].map((a) => { const [p0, p1, p2, p3] = [g(i - 1)[a], g(i)[a], g(i + 1)[a], g(i + 2)[a]]; return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3) * (a ? H : W); }); };
  function go(x, y) { b.x = x; b.y = y; }
  function frame(now) {
    raf = 0; if (dead) return; const dt = clamp((now - last) / 1000, 0.001, 0.04); last = now; let busy = false;
    if (calm() && !show) { // nothing creeps: what is pressed is pressed, what is let go is flat again
      hand.deep = hand.want; if (hand.ball) aim = [hand.x - hand.dx, hand.y - hand.dy]; if (aim) go(clamp(aim[0], R(), W - R()), clamp(aim[1], R(), H - R())); aim = null; b.vx = b.vy = 0; press(waiting ? 0.001 : 60, false); draw(); return; }
    if (show) { const t = clamp((now - show) / 1300, 0, 1), e = 1 - (1 - t) ** 2.2;
      go(...along(e)); press(dt, true); if (t >= 1) show = null; busy = true; }
    else {
      const k = hand.want > hand.deep ? 0.075 : 0.13; hand.deep += (hand.want - hand.deep) * (1 - Math.exp(-dt / k)); if (hand.want === 0 && hand.deep < 0.1) hand.deep = 0; if (Math.abs(hand.want - hand.deep) > 0.05) busy = true;
      if (o.ball) {
        const m = R() * 0.92 + 20 * u; if (hand.ball) { const k2 = 1 - Math.exp(-dt / 0.035), nx = clamp(lerp(b.x, hand.x - hand.dx, k2), m, W - m), ny = clamp(lerp(b.y, hand.y - hand.dy, k2), m, H - m); b.vx = lerp(b.vx, (nx - b.x) / dt, 0.35); b.vy = lerp(b.vy, (ny - b.y) / dt, 0.35); go(nx, ny); busy = true; }
        else {
          if (hand.on && aim) aim = [hand.x, hand.y];
          if (aim) { const dx = aim[0] - b.x, dy = aim[1] - b.y, w = 5.4, most = 5200 * u; let ax = dx * w * w - b.vx * 1.5 * w, ay = dy * w * w - b.vy * 1.5 * w; const a = Math.hypot(ax, ay); if (a > most) { ax *= most / a; ay *= most / a; } b.vx += ax * dt; b.vy += ay * dt; busy = true; if (!hand.on && Math.hypot(dx, dy) < 1.5 && Math.hypot(b.vx, b.vy) < 12 * u) aim = null; }
          const v = Math.hypot(b.vx, b.vy), slow = aim ? 0 : (420 * u + v * 0.9) * dt, n = v > slow ? (v - slow) / v : 0; b.vx *= n; b.vy *= n; let x = b.x + b.vx * dt, y = b.y + b.vy * dt; if (x < m || x > W - m) { b.vx *= -0.35; x = clamp(x, m, W - m); } if (y < m || y > H - m) { b.vy *= -0.35; y = clamp(y, m, H - m); } if (Math.hypot(b.vx, b.vy) > 3) busy = true; go(x, y);
        }
      }
      left = Math.max(left * Math.exp(-dt / (0.42 * (0.4 + 2.6 * (o.memory / 100)))) - (dt * 1.2) / (0.4 + 2.6 * (o.memory / 100)), hand.deep / u, busy ? 20 : 0); press(dt, false); if (left > 0.05) busy = true; else if (!waiting) { press(60, false); }
    }
    draw(); if (busy) later();
  }
  const wake = () => { if (!raf) last = performance.now() - 16; later(); };

  // ---- beginning
  function measure() { const q = getComputedStyle(root); W = Math.round(parseFloat(q.width) || 0); H = Math.round(parseFloat(q.height) || 0); u = clamp(Math.min(H / 540, W / 820), 0.16, 1.7); return W > 20 && H > 20; }
  function begin(still) {
    if (!gl || !measure()) return; loose(A, B, S1, S2); A = sheet(W / 2, H / 2); B = sheet(W / 2, H / 2); S1 = sheet(W / 4, H / 4); S2 = sheet(W / 4, H / 4); mould(); begun = true; waiting = true; left = 0; hand.deep = hand.want = 0; hand.on = hand.ball = false; aim = null; b.vx = b.vy = 0; [b.x, b.y] = along(0); b.ox = b.x; b.oy = b.y;
    if (still || calm() || !o.ball) { show = null; for (let i = 1; i <= 70; i++) { go(...along(i / 70)); press(0.016, true); } if (!o.ball) for (const [x, y, w, d] of [[0.26, 0.42, 92, 30], [0.52, 0.60, 80, 19], [0.77, 0.36, 86, 9]]) { Object.assign(hand, { x: x * W, y: y * H, ox: x * W, oy: y * H, wide: w * u, deep: d * u }); mark(); } hand.deep = 0; draw(); } else { show = performance.now() + 120; draw(); wake(); }
  }
  function mark() { const U = P.sink.U; gl.useProgram(P.sink.p); into(B); look(0, A, U.was); gl.uniform4fv(U.a, [0, 0, 0, 0, hand.x, hand.y, hand.x, hand.y]); gl.uniform4fv(U.b, [1, 0, 0, 0, hand.wide, hand.deep, 0, 1]); gl.uniform4f(U.keep, 1, 1, 1, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); [A, B] = [B, A]; } // a dent that waits for the first touch

  // ---- hands
  const spot = (e) => { const r = root.getBoundingClientRect(); return [((e.clientX - r.left) / (r.width || 1)) * W, H - ((e.clientY - r.top) / (r.height || 1)) * H]; };
  const finish = () => { show = null; };
  on(root, 'pointermove', (e) => { if (!gl || !begun || show || (e.pointerType !== 'mouse' && !hand.on && !hand.ball)) return; const [x, y] = spot(e); if (!hand.over) { hand.ox = x; hand.oy = y; hand.over = true; } hand.x = x; hand.y = y; const onBall = o.ball && Math.hypot(x - b.x, y - b.y) < R(); root.style.cursor = hand.ball ? 'grabbing' : onBall ? 'grab' : ''; if (!hand.on && !hand.ball) { hand.want = onBall ? 0 : 9 * u; hand.wide = 60 * u; } if (calm() && !hand.on && !hand.ball) return; wake(); });
  on(root, 'pointerdown', (e) => { if (e.button || !gl || !begun) return; finish(); waiting = false; const [x, y] = spot(e); Object.assign(hand, { x, y, ox: x, oy: y, over: true }); root.setPointerCapture?.(e.pointerId); if (o.ball && Math.hypot(x - b.x, y - b.y) < R() * 1.05) { hand.ball = true; aim = null; hand.dx = x - b.x; hand.dy = y - b.y; hand.want = 0; root.style.cursor = 'grabbing'; } else { hand.on = true; hand.want = (14 + 26 * (clamp(o.soft, 0, 100) / 100)) * u; hand.wide = 78 * u; hand.deep = Math.max(hand.deep, hand.want * 0.7); if (o.ball) aim = [x, y]; if (!calm()) press(0.016, false); } wake(); });
  const drop = (e) => { if (!hand.on && !hand.ball) return; const v = Math.hypot(b.vx, b.vy), most = 2400 * u; if (hand.ball && v > most) { b.vx *= most / v; b.vy *= most / v; } hand.on = hand.ball = false; root.style.cursor = ''; hand.want = e.pointerType === 'mouse' && e.type === 'pointerup' && !calm() ? 9 * u : 0; hand.wide = 60 * u; if (!hand.want) hand.over = false; wake(); }; on(root, 'pointerup', drop); on(root, 'pointercancel', drop);
  on(root, 'pointerleave', () => { if (hand.on || hand.ball) return; hand.want = 0; hand.over = false; root.style.cursor = ''; if (begun && gl) wake(); });
  on(root, 'keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!gl || !begun || e.target !== root || (!d && e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); finish(); waiting = false; if (d) aim = [clamp((aim?.[0] ?? b.x) + d[0] * 160 * u, R(), W - R()), clamp((aim?.[1] ?? b.y) + d[1] * 130 * u, R(), H - R())]; else if (!e.repeat) Object.assign(hand, { x: W * 0.5, y: H * 0.5, ox: W * 0.5, oy: H * 0.5, on: true, want: 32 * u, wide: 78 * u }); wake(); });
  on(root, 'keyup', (e) => { if (hand.on && (e.key === 'Enter' || e.key === ' ')) { hand.on = false; hand.want = 0; wake(); } });
  on(root, 'blur', () => { if (hand.on) { hand.on = false; hand.want = 0; wake(); } });

  const text = new MutationObserver(() => { if (begun && gl) { mould(); draw(); } }), size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H)) begin(true); }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  dye(); let ready = false; try { ready = setup(); } catch { ready = false; }
  if (ready) { on(canvas, 'webglcontextlost', () => { gl = null; root.classList.add('is-flat'); }); text.observe(lies, { childList: true, subtree: true, characterData: true }); size.observe(root); sight.observe(root); } else { gl = null; root.classList.add('is-flat'); }

  return {
    update(next) { const was = o; o = { ...o, ...next }; dye(); if (!gl || !begun) return; if (['soft', 'ball'].some((k) => was[k] !== o[k])) begin(true); else draw(); },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); text.disconnect(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); if (gl) { loose(A, B, S1, S2, T); for (const k of Object.values(P)) gl.deleteProgram(k.p); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.replaceWith(canvas.cloneNode(false)); root.classList.remove('is-flat'); root.style.cursor = ''; if (lies.firstElementChild) lies.firstElementChild.style.scale = ''; },
  };
}
