// A wall of cast concrete in one shaft of sun, and one heavy lacquered tile on it. The wall and the front of the tile are lit once; while the tile travels only its place, its shadow and the light on its edges are worked out again.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t);
const FEEL = [[0.02, 'exact'], [0.16, 'noticed'], [0.45, 'loud'], [2, 'shouting']];
const HEAD = `#version 300 es
precision highp float;
uniform vec4 box; // width, height, picture points per pixel
const vec3 L = vec3(-.50, -.60, .62);
float rnd(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
`;
const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
// kind 0: the wall. kind 1: the front of the tile, as large as the wall. rgb = colour (its root), a = how much sun it would get
const LIT = `${HEAD}
out vec4 o; uniform sampler2D ink; uniform float kind, deep; uniform vec3 body, mark; uniform vec2 pan;
float word(vec2 p) { vec2 u = p / box.xy, e = .7 / box.xy; float s = 0.; for (int i = 0; i < 4; i++) { vec4 t = textureLod(ink, u + e * (vec2(i & 1, i >> 1) * 2. - 1.), 0.); s += kind < .5 ? t.r : t.g; } return s * .25; }
float wide(vec2 p, float lod) { vec4 t = textureLod(ink, p / box.xy, lod); return kind < .5 ? t.r : t.g; }
float pits(vec2 p) { float h = 0.; for (int i = 0; i < 2; i++) { float g = i == 0 ? 37. : 13.; vec2 c = floor(p / g); float r = rnd(c + 3.1 * float(i)); if (r < (i == 0 ? .30 : .36)) { vec2 m = (c + .22 + .56 * vec2(rnd(c + 7.), rnd(c + 13.))) * g; float rad = i == 0 ? 1. + 2.8 * pow(rnd(c + 19.), 3.) : .45 + .55 * rnd(c + 23.); h -= smoothstep(rad + .5, rad * .3, length((p - m) * vec2(1., .82 + .36 * rnd(c + 29.)))) * rad * .9; } } return h; }
// the holes the formwork leaves; none where a word or the small print stands. xy = from its middle, z = there is one
vec3 hole(vec2 p) { vec2 id = floor(p / pan), q = p - id * pan - pan * .5, m = pan * vec2(.30, .27) * vec2(q.x < 0. ? -1. : 1., q.y < 0. ? -1. : 1.); vec4 t = textureLod(ink, ((id + .5) * pan + m) / box.xy, 5.); return vec3(q - m, step(max(t.r, t.b), .012)); }
float tall(vec2 p) {
  if (kind > .5) return -deep * .55 * word(p) + (lump(p * .11) - .5) * .10 + (lump(p * .035) - .5) * .35;
  vec2 q = mod(p, pan); float j = min(min(q.x, pan.x - q.x), min(q.y, pan.y - q.y)), w = word(p); vec3 a = hole(p); float hd = length(a.xy);
  float h = pits(p) * (1. - w) + (lump(p * .42) - .5) * .07 + (lump(p * .16) - .5) * .12 + (lump(p * .018) - .5) * 1.8; h -= smoothstep(2.1, .8, j) * 3.5; h -= smoothstep(12.2, 10.2, hd) * 7. * a.z; return min(h, h * (1. - w) - deep * w);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, box.y * box.z - gl_FragCoord.y) / box.z; float e = .55, h = tall(p), w = word(p); vec3 n = normalize(vec3(tall(p - vec2(e, 0.)) - tall(p + vec2(e, 0.)), tall(p - vec2(0., e)) - tall(p + vec2(0., e)), 2. * e));
  float d = kind < .5 ? deep : deep * .55, sh = 0.; for (int i = 1; i < 11; i++) { float t = float(i) / 10. * d; sh = max(sh, smoothstep(.35, .75, 1. - word(p + L.xy / L.z * t)) * smoothstep(d * 1.02, d * .72, t)); } sh *= smoothstep(.45, .8, w); if (kind < .5) { vec3 a = hole(p); vec2 to = normalize(L.xy); float s = dot(a.xy, to), c_ = a.x * to.y - a.y * to.x, far = sqrt(max(11.4 * 11.4 - c_ * c_, 0.)) - s; sh = max(sh, a.z * smoothstep(11.8, 10.6, length(a.xy)) * smoothstep(16., 13., far)); }
  float sun = max(dot(n, L), 0.) * (1. - sh); vec3 c = body;
  if (kind < .5) {
    float cloud = (lump(p * .0065 + 3.) - .5) * .22 + (lump(p * vec2(.022, .013)) - .5) * .15 + (lump(p * vec2(.05, .006) + 9.) - .5) * .09 + (lump(p * .11) - .5) * .06 + (lump(p * 1.3) - .5) * .045; vec2 q = mod(p, pan), id = floor(p / pan); cloud += (rnd(id + 5.) - .5) * .09;
    vec3 a = hole(p); float hd = length(a.xy), j = min(min(q.x, pan.x - q.x), min(q.y, pan.y - q.y)); c *= 1. + cloud; c *= 1. - a.z * (.46 * smoothstep(12., 10., hd) + .07 * smoothstep(24., 12., hd)); c *= 1. - .45 * smoothstep(2., .7, j); c *= 1. + clamp(h * .10, -.4, 0.) * (1. - w);
  }
  float ink_ = smoothstep(.40, .72, w); c = mix(c, mark, ink_ * .92); c *= mix(1., .62 + .38 * wide(p, 4.), ink_); c *= clamp(1. + dot(n.xy, vec2(-.25, -.62)), .45, 1.5); o = vec4(sqrt(clamp(c, 0., 1.)), sun);
}`;
const SHOW = `${HEAD}
out vec4 o; uniform sampler2D wall, front, ink; uniform vec4 rect; uniform float lift, power, gloss; uniform vec3 loud;
float edge(vec2 p, vec4 r, float k) { vec2 b = (r.zw - r.xy) * .5 - k, q = abs(p - (r.xy + r.zw) * .5) - b; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - k; }
/** Where the sun comes through: one tall window with a bar, thrown slantwise over the wall. */
float shaft(vec2 q) { float m = max(box.x, box.y * 1.25), u = (q.x + q.y * .56) / m, on = smoothstep(.195, .216, u) * smoothstep(.985, .945, u), v = (q.y - q.x * .13) / box.y; on *= 1. - smoothstep(.013, .006, abs(u - .60)); on *= 1. - smoothstep(20. / box.y, 11. / box.y, abs(v - .36)); return on; }
void main() {
  vec2 p = vec2(gl_FragCoord.x, box.y * box.z - gl_FragCoord.y) / box.z, mid = box.xy * vec2(.66, 1.42), way = L.xy / L.z; float K = 1. + lift / 1150., aa = .6 / box.z; vec4 foot = vec4(mid + (rect.xy - mid) / K, mid + (rect.zw - mid) / K); vec2 f = mid + (p - mid) / K; float rad = 5., in_ = edge(p, rect, rad), base = edge(p, foot, rad);
  vec3 sky = vec3(.93, .99, 1.07), sol = vec3(1.20, 1., .80) * power;
  // the wall, without the sun where the tile stands in its way
  vec4 t = texture(wall, vec2(p.x, box.y - p.y) / box.xy); float sh = 0.; for (int i = 1; i < 8; i++) { float h = lift * float(i) / 7., s = 1. + h * .34; sh = max(sh, smoothstep(s, -s, edge(p + way * h, foot, rad))); }
  float near = exp(-max(base, 0.) / (lift * .75)) * .42; vec3 c = t.rgb * t.rgb * (sky * (.50 - .08 * p.y / box.y) * (1. - near) + sol * t.a * 1.5 * shaft(p) * (1. - sh));
  // its underside and its right side: from the edge of the front back to the wall
  vec2 deepness = vec2((p.x - rect.z) / (foot.z - rect.z), (p.y - rect.w) / (foot.w - rect.w)); vec4 ry = mix(rect, foot, deepness.y), rx = mix(rect, foot, deepness.x);
  float under = step(0., deepness.y) * smoothstep(1. + aa * .2, 1. - aa * .2, deepness.y) * smoothstep(-aa, aa, min(p.x - ry.x - 2., ry.z - 2. - p.x)), right = step(0., deepness.x) * smoothstep(1. + aa * .2, 1. - aa * .2, deepness.x) * smoothstep(-aa, aa, min(p.y - rx.y - 2., rx.w - 2. - p.y));
  c = mix(c, loud * mix(.40, .20, clamp(deepness.y, 0., 1.)) * sky, under); c = mix(c, loud * mix(.52, .26, clamp(deepness.x, 0., 1.)) * sky, right * (1. - under));
  // its front: colour, sun, and a coat of lacquer that mirrors the window
  float on = smoothstep(aa, -aa, in_); if (on > 0.) {
    vec4 q = texture(front, vec2(p.x, box.y - p.y) / box.xy); vec2 lay = p - (rect.xy + rect.zw) * .5, bb = (rect.zw - rect.xy) * .5; float bev = smoothstep(-3.2, -.2, in_); vec2 out_ = abs(lay.x) - bb.x > abs(lay.y) - bb.y ? vec2(sign(lay.x), 0.) : vec2(0., sign(lay.y)); vec3 n = normalize(vec3(out_ * bev * .95, 1.));
    float sun = mix(q.a, max(dot(n, L), 0.), bev), lit = shaft(f - way * lift); vec3 k = q.rgb * q.rgb; vec3 a = k * (sky * .60 + sol * sun * 1.12 * lit);
    vec2 wob = vec2(lump(lay * .012) - .5, lump(lay * .012 + 40.) - .5) * .010 + vec2(lump(lay * .16) - .5, lump(lay * .16 + 9.) - .5) * .0011; vec2 m = (p - box.xy * .5) / 1500. + wob + n.xy * .5; m.x += m.y * .30;
    float pane = smoothstep(.020, .024, m.x) * smoothstep(.140, .136, m.x) * (1. - smoothstep(.0040, .0022, abs(m.x - .08))) * (1. - smoothstep(.0045, .002, abs(fract(m.y * 6.5 + .5) - .5) / 6.5)) * smoothstep(-.32, -.30, m.y) * smoothstep(.32, .30, m.y);
    float flat_ = 1. - textureLod(ink, p / box.xy, 1.).g; a += gloss * flat_ * (vec3(.86, .95, 1.05) * pane * (1. - bev) * mix(.17, .09, smoothstep(-bb.y, bb.y, lay.y)) + sky * .010 * (1. - bev)); a += bev * gloss * vec3(1.) * (max(dot(normalize(n + vec3(0., 0., .2)), L) - .62, 0.) * 1.5 * mix(.35, 1., lit)); c = mix(c, a, on);
  }
  c = c / (1. + max(c - .78, 0.) * .7); o = vec4(pow(clamp(c, 0., 1.), vec3(1. / 2.2)) + (rnd(gl_FragCoord.xy) - .5) / 255., 1.);
}`;
const DUST = `#version 300 es
precision highp float; layout(location = 0) in vec4 a; uniform vec4 box; out float v; void main() { gl_Position = vec4(a.x / box.x * 2. - 1., 1. - a.y / box.y * 2., 0., 1.); gl_PointSize = a.z * box.z; v = a.w; }`;
const GRAIN = `#version 300 es
precision highp float; in float v; out vec4 o; uniform vec3 body; void main() { float d = length(gl_PointCoord - .5), k = smoothstep(.5, .3, d) * v; o = vec4(pow(body * (1.05 - gl_PointCoord.y * .7), vec3(1. / 2.2)) * k, k); }`;

export function mount(root, options = {}) {
  let o = { lines: '', words: 'HEY! | LOUD! | NOW! | LOOK! | MOVE!', amount: 36, light: 80, sun: 70, deep: 50, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, list = root.querySelector('.mt-one-loud-note__lines'), share = root.querySelector('.mt-one-loud-note__share'), first = list.innerHTML, said = share.innerHTML;
  let canvas = root.querySelector('.mt-one-loud-note__wall'), gl = null, W = 0, H = 0, Z = 1, raf = 0, last = 0, dead = false, begun = false, buttons = [], chosen = 1, at = 1, wall = false, back = 0, dust = [], told = ''; const P = {}, T = {}, ink = document.createElement('canvas'), dye = {}, S = { y: 0, v: 0, w: 0, wv: 0, h: 0, hv: 0, x: 0, grow: 0, sq: 0, sv: 0, up: 0 };
  const num = (v, d) => clamp((Number.isFinite(Number(v)) ? Number(v) : d) / 100, 0, 1), split = (s) => String(s ?? '').split(/\s*[|\n]\s*/).map((t) => t.trim()).filter(Boolean);

  function write() {
    const lines = split(o.lines).slice(0, 9); if (lines.length) list.replaceChildren(...lines.map((t) => { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('span'); b.type = 'button'; s.textContent = t; b.append(s); li.append(b); return li; })); else if (list.innerHTML !== first) list.innerHTML = first;
    buttons = [...list.querySelectorAll('button')]; at = home(); mark();
  }
  const home = () => clamp(chosen, 0, buttons.length - 1); // the chosen line is remembered even while there are fewer lines
  const mark = () => buttons.forEach((b, i) => { if (i === at) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
  function colours() { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }), probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe); for (const [k, v, plain] of [['loud', '--shout', '#ff3b1d'], ['stone', '--stone', '#c4cbcc'], ['carved', '--carved', '#15191a'], ['on', '--on', '#1c0502']]) { probe.style.color = `var(${v})`; x.fillStyle = plain; x.fillStyle = getComputedStyle(probe).color; x.fillRect(0, 0, 1, 1); dye[k] = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((a) => (a / 255) ** 2.2); } probe.remove(); }

  // ---- the words, drawn once: red = on the wall, green = on the tile
  function cast() {
    const x = ink.getContext('2d'), words = split(o.words), pad = parseFloat(getComputedStyle(buttons[0]).paddingLeft) || 40, room = W - pad * 1.9, row = H / buttons.length; x.font = '800 100px "Hubot Sans", sans-serif'; if ('letterSpacing' in x) x.letterSpacing = '-3.5px'; let most = 1; buttons.forEach((b, i) => { most = Math.max(most, x.measureText(b.textContent).width, x.measureText(words[i] || '').width); });
    const size = Math.floor(Math.min(row * 0.90, (room / most) * 100, 260)); root.style.setProperty('--size', `${size}px`); ink.width = Math.round(W * Z); ink.height = Math.round(H * Z); x.fillStyle = '#000'; x.fillRect(0, 0, ink.width, ink.height); x.globalCompositeOperation = 'lighter'; x.scale(Z, Z); x.font = `800 ${size}px "Hubot Sans", sans-serif`; if ('letterSpacing' in x) x.letterSpacing = `${-0.035 * size}px`; x.textBaseline = 'alphabetic';
    const cap = x.measureText('H').actualBoundingBoxAscent || size * 0.72; buttons.forEach((b, i) => { const y = row * (i + 0.5) + cap / 2; x.fillStyle = '#f00'; x.fillText(b.textContent, pad, y); x.fillStyle = '#0f0'; x.fillText(words.length ? words[i] ?? b.textContent : b.textContent, pad, y); }); const b = share.getBoundingClientRect(), z = root.getBoundingClientRect(), k = z.width / W || 1; x.fillStyle = '#00f'; x.fillRect((b.left - z.left) / k - 14, (b.top - z.top) / k - 14, b.width / k + 28, b.height / k + 28); x.globalCompositeOperation = 'source-over'; x.setTransform(1, 0, 0, 1, 0, 0); S.pad = pad;
  }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false }); if (!gl) return false;
    for (const [k, a, b] of [['lit', FULL, LIT], ['show', FULL, SHOW], ['dust', DUST, GRAIN]]) { const g = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]]) { const q = gl.createShader(t); gl.shaderSource(q, x); gl.compileShader(q); gl.attachShader(g, q); gl.deleteShader(q); } gl.linkProgram(g); if (!gl.getProgramParameter(g, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(g) || 'link'); const seen = {}; P[k] = { g, u: (n) => seen[n] ??= gl.getUniformLocation(g, n) }; }
    T.none = gl.createVertexArray(); T.grain = gl.createVertexArray(); T.list = gl.createBuffer(); gl.bindVertexArray(T.grain); gl.bindBuffer(gl.ARRAY_BUFFER, T.list); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.bindVertexArray(T.none); return true;
  }
  const look = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
  /** Wall and tile front, once: the light on concrete, letters and lacquer. */
  function light() {
    cast(); T.ink ??= gl.createTexture(); look(0, T.ink); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, ink); gl.generateMipmap(gl.TEXTURE_2D); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b);
    const { g, u } = P.lit; gl.useProgram(g); gl.uniform4f(u('box'), W, H, canvas.width / W, 0); gl.uniform1i(u('ink'), 0); gl.uniform1f(u('deep'), lerp(1.5, 17, num(o.deep, 50)) * clamp(H / 640, 0.55, 1.15)); gl.uniform2f(u('pan'), W / Math.max(1, Math.round(W / 480)), (H / buttons.length) * Math.max(1, Math.ceil(buttons.length / 2)));
    ['wall', 'front'].forEach((k, i) => { if (!T[k] || T[k].w !== canvas.width || T[k].h !== canvas.height) { if (T[k]) { gl.deleteTexture(T[k].t); gl.deleteFramebuffer(T[k].f); } const t = gl.createTexture(), f = gl.createFramebuffer(); look(1, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, canvas.width, canvas.height); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); T[k] = { t, f, w: canvas.width, h: canvas.height }; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, T[k].f); gl.viewport(0, 0, canvas.width, canvas.height); look(1, null); gl.uniform1f(u('kind'), i); gl.uniform3f(u('body'), ...(i ? dye.loud : dye.stone)); gl.uniform3f(u('mark'), ...(i ? dye.on : dye.carved)); gl.drawArrays(gl.TRIANGLES, 0, 3); });
  }

  // ---- the tile
  const row = () => H / buttons.length, left = () => Math.max(6, S.pad * 0.52);
  /** How wide and tall the tile is for an amount: a sliver, a line, the whole wall. */
  function room(a) { const x = left(), full = W - x * 2; if (a <= 0.5) return [lerp(Math.max(8, W * 0.009), full, (a / 0.5) ** 1.25), row() * 0.93, 0]; const t = ease((a - 0.5) / 0.5); return [lerp(full, W + 40, t), lerp(row() * 0.93, H + 40, t), t]; }
  const aim = () => { const [w, h, g] = room(wall ? 1 : num(o.amount, 36)); return { y: lerp(row() * (at + 0.5), H / 2, g), w, h, g }; };
  function rect() { const g = S.grow, w = S.w * (1 + S.sq * 0.25), h = S.h * (1 - S.sq), x = lerp(left(), -20, g); return [x - (w - S.w) / 2, S.y - h / 2, x + (w + S.w) / 2, S.y + h / 2]; }
  function tell() { const r = rect(), a = clamp(((clamp(r[2], 0, W) - clamp(r[0], 0, W)) * (clamp(r[3], 0, H) - clamp(r[1], 0, H))) / (W * H || 1), 0, 1), word = FEEL.find(([m]) => a < m)[1], n = Math.round(a * 100), s = `${n < 1 ? '<1' : n}|${word}`; if (s !== told) { told = s; share.firstElementChild.textContent = `${n < 1 ? 'under 1' : n} %`; share.lastElementChild.textContent = word; } const b = share.getBoundingClientRect(), z = root.getBoundingClientRect(), k = z.width / W || 1, cx = (b.right - z.left) / k - 30, cy = (b.bottom - z.top) / k - 24; share.classList.toggle('is-on', cx > r[0] && cx < r[2] && cy > r[1] && cy < r[3]); }
  function draw() {
    if (!gl || !T.wall) return; const { g, u } = P.show; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(g); look(0, T.wall.t); look(1, T.front.t); look(2, T.ink); gl.uniform1i(u('wall'), 0); gl.uniform1i(u('front'), 1); gl.uniform1i(u('ink'), 2); gl.uniform4f(u('box'), W, H, canvas.width / W, 0); gl.uniform4f(u('rect'), ...rect()); gl.uniform1f(u('lift'), clamp(H / 15, 16, 44) * (1 + S.up * 0.7)); gl.uniform1f(u('power'), lerp(0, 1.15, num(o.sun, 70))); gl.uniform1f(u('gloss'), 1); gl.uniform3f(u('loud'), ...dye.loud); gl.bindVertexArray(T.none); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (dust.length) { gl.useProgram(P.dust.g); gl.uniform4f(P.dust.u('box'), W, H, canvas.width / W, 0); gl.uniform3f(P.dust.u('body'), ...dye.stone); gl.bindVertexArray(T.grain); gl.bindBuffer(gl.ARRAY_BUFFER, T.list); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(dust.flatMap((d) => [d.x, d.y, d.r * 2, clamp(d.life * 5, 0, 1)])), gl.DYNAMIC_DRAW); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.drawArrays(gl.POINTS, 0, dust.length); gl.disable(gl.BLEND); gl.bindVertexArray(T.none); }
    tell();
  }
  function lay() { const q = getComputedStyle(root), w = Math.round(parseFloat(q.width) || 0), h = Math.round(parseFloat(q.height) || 0); if (w < 20 || h < 20) return false; W = w; H = h; if (!gl) { S.pad = parseFloat(getComputedStyle(buttons[0]).paddingLeft) || 40; return true; } Z = Math.min(clamp(devicePixelRatio || 1, 1, 2), Math.sqrt(3.4e6 / (W * H))); canvas.width = Math.round(W * Z); canvas.height = Math.round(H * Z); light(); return true; }
  const rest = () => { const a = aim(); Object.assign(S, { y: a.y, v: 0, w: a.w, wv: 0, h: a.h, hv: 0, grow: a.g, sq: 0, sv: 0, up: 0 }); dust = []; };
  /** Pushed like a heavy thing: it gathers speed, brakes late and stops with a thud. */
  function step(dt) {
    const a = aim(), d = a.y - S.y, dir = Math.sign(d); let busy = false;
    if (Math.abs(d) > 0.25 || Math.abs(S.v) > 1) { busy = true; S.v += dir * 6800 * dt; const most = Math.sqrt(2 * 9200 * Math.abs(d) + 320 * 320); if (S.v * dir > most) S.v = dir * most; const was = S.y; S.y += S.v * dt; if ((a.y - was) * (a.y - S.y) <= 0) { const hit = Math.abs(S.v); S.y = a.y; S.v = 0; S.sv += clamp(hit / 320, 0.4, 2) * 1.5; if (hit > 120 && a.g < 0.5) puff(hit); } }
    for (const [k, v, to] of [['w', 'wv', a.w], ['h', 'hv', a.h]]) { const e = to - S[k]; if (Math.abs(e) > 0.3 || Math.abs(S[v]) > 3) { busy = true; S[v] += (e * 190 - S[v] * 24) * dt; S[k] += S[v] * dt; } else { S[k] = to; S[v] = 0; } }
    const eg = a.g - S.grow; if (Math.abs(eg) > 0.001) { busy = true; S.grow += eg * (1 - Math.exp(-dt * 11)); } else S.grow = a.g; const up = clamp(Math.abs(S.v) / 1500, 0, 0.9); if (Math.abs(up - S.up) > 0.003) { busy = true; S.up += (up - S.up) * (1 - Math.exp(-dt * 22)); } else S.up = up;
    if (Math.abs(S.sq) > 0.0004 || Math.abs(S.sv) > 0.01) { busy = true; S.sv += (-S.sq * 2600 - S.sv * 34) * dt; S.sq += S.sv * dt; } else S.sq = S.sv = 0;
    if (dust.length) { busy = true; for (const g of dust) { g.vy += 1500 * dt; g.x += g.vx * dt; g.y += g.vy * dt; g.life -= dt; } dust = dust.filter((g) => g.life > 0 && g.y < H + 8); } return busy;
  }
  function puff(hit) { const r = rect(), n = Math.round(clamp(hit / 14, 14, 34)); for (let i = 0; i < n; i++) dust.push({ x: lerp(r[0] + 6, r[2] - 6, Math.random()), y: r[3] + 2 + Math.random() * 3, vx: (Math.random() - 0.5) * 60, vy: 20 + Math.random() * 120, r: 0.8 + Math.random() ** 2 * 1.9, life: 0.35 + Math.random() * 0.45 }); }
  function frame(now) { raf = 0; if (dead || !begun || !gl) return; let dt = clamp((now - last) / 1000, 0.001, 0.05), busy = false; last = now; while (dt > 0) { const k = Math.min(dt, 0.004); busy = step(k); dt -= k; } draw(); if (busy) wake(); }
  const wake = () => { if (!raf && begun && !dead && gl) { if (performance.now() - last > 60) last = performance.now() - 16; raf = requestAnimationFrame(frame); } };
  function go(i, keep) { if (i < 0) return; const was = at; at = i; if (keep) { chosen = i; } if (was !== at) mark(); if (!begun) return; if (!gl) { tell(); return; } if (calm()) { rest(); draw(); } else wake(); }
  function begin(still) { if (!lay()) { begun = true; return; } begun = true; wall = false; at = home(); mark(); rest(); if (gl && !still && !calm()) { S.y = -S.h; S.v = 300; draw(); wake(); } else if (gl) draw(); else tell(); }

  // ---- pointer, keyboard and choice move it in the same way
  const which = (e) => buttons.indexOf(e.target.closest?.('button'));
  on(list, 'pointerover', (e) => { if (e.pointerType === 'touch' || wall) return; clearTimeout(back); go(which(e)); }); on(root, 'pointerleave', () => { clearTimeout(back); back = setTimeout(() => { if (!wall && !dead) go(home()); }, 260); });
  on(list, 'focusin', (e) => { if (e.target.matches(':focus-visible')) go(which(e), true); });
  on(list, 'click', (e) => { const i = which(e); if (i < 0) return; if (wall) { wall = false; go(i, true); } else if (i === home() && i === at) { wall = true; go(i, true); } else go(i, true); root.dispatchEvent(new CustomEvent('matter:choose', { bubbles: true, detail: { index: i, wall } })); });
  on(root, 'keydown', (e) => { const i = buttons.indexOf(document.activeElement); if (e.key === 'Escape' && wall) { wall = false; go(at, true); } if (i < 0 || !['ArrowDown', 'ArrowUp'].includes(e.key)) return; e.preventDefault(); buttons[clamp(i + (e.key === 'ArrowDown' ? 1 : -1), 0, buttons.length - 1)].focus(); });
  const size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H) && lay()) { rest(); draw(); } }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  const tint = () => { root.style.setProperty('--light', lerp(18, 90, num(o.light, 80))); colours(); }; tint(); write(); try { root.classList.toggle('is-cast', setup()); } catch { gl = null; root.classList.remove('is-cast'); } on(canvas, 'webglcontextlost', () => { gl = null; root.classList.remove('is-cast'); }); size.observe(root); sight.observe(root);
  const wide = () => { const c = document.createElement('canvas').getContext('2d'); c.font = '800 100px "Hubot Sans", sans-serif'; return c.measureText('quiet LOUD').width.toFixed(1); }; let was = wide(); const again = () => { const now = wide(); if (dead || now === was) return; was = now; if (begun && lay()) draw(); }; if (document.fonts) { document.fonts.load('800 100px "Hubot Sans"').then(again, () => {}); on(document.fonts, 'loadingdone', again); }

  return {
    update(more) { const words = 'lines' in more && more.lines !== o.lines; o = { ...o, ...more }; tint(); if (words) write(); if (!begun || !lay()) return; if (!gl) { tell(); return; } if ('amount' in more && !calm()) wake(); else rest(); draw(); },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); clearTimeout(back); if (gl) { for (const k of ['wall', 'front']) if (T[k]) { gl.deleteTexture(T[k].t); gl.deleteFramebuffer(T[k].f); } gl.deleteTexture(T.ink); gl.deleteBuffer(T.list); gl.deleteVertexArray(T.none); gl.deleteVertexArray(T.grain); for (const k in P) gl.deleteProgram(P[k].g); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.replaceWith(canvas.cloneNode(false)); root.classList.remove('is-cast'); for (const k of ['--size', '--light']) root.style.removeProperty(k); list.innerHTML = first; share.innerHTML = said; share.classList.remove('is-on'); },
  };
}
