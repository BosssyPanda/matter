// Brushed velvet: a heavy cloth drawn live. Folds are a height field baked once (normals, cast shadow, cavity); the pile is a second
// texture that remembers which way every patch of fibre has been laid; each frame lights the fibres with a velvet model and the words
// press a flat patch into the nap.
const VERT = `#version 300 es
precision highp float;
uniform vec4 u_box;
out vec2 v_uv;
void main() {
  vec2 c = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1));
  v_uv = mix(u_box.xy, u_box.zw, c);
  gl_Position = vec4(v_uv * 2. - 1., 0., 1.);
}`;

const NOISE = `
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 q, float n) {
  vec2 x = q * n, i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  vec2 a = mod(i, n), b = mod(i + 1., n);
  return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y);
}`;

// The folds: a few cosine ridges on whole-number lattice vectors, bent by periodic noise, so the same field can also tile as a picture.
const BAKE = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform vec2 u_size, u_off;
uniform float u_unit, u_P, u_amp, u_cells;
uniform vec4 u_G[6];
uniform vec3 u_L;
${NOISE}
float fold(vec2 p) {
  vec2 q = (p / u_unit + u_off) / u_P;
  vec2 w = vec2(vn(q + .13, u_cells), vn(q + .71, u_cells)) - .5;
  float h = 0.;
  for (int i = 0; i < 6; i++) {
    vec4 g = u_G[i];
    float am = .45 + .95 * vn(q + vec2(.29 * float(i)), u_cells);
    float t = dot(g.xy, q + w * .17) + g.w;
    float c = cos(6.2831853 * t);
    h += g.z * am * (c - .22 * (1. - c) * (1. - c) - .5 * exp(-7. * (c + 1.)));
  }
  return h * u_amp * u_unit;
}
void main() {
  vec2 p = vec2(v_uv.x, 1. - v_uv.y) * u_size;
  float e = 1.6, h0 = fold(p);
  float hx = fold(p + vec2(e, 0.)) - fold(p - vec2(e, 0.));
  float hy = fold(p + vec2(0., e)) - fold(p - vec2(0., e));
  vec3 N = normalize(vec3(-hx / (2. * e), -hy / (2. * e), 1.));
  vec2 dl = normalize(u_L.xy); float sl = u_L.z / length(u_L.xy);
  float occ = 0., s = 4.;
  for (int i = 0; i < 12; i++) { occ = max(occ, (fold(p + dl * s) - h0 - s * sl) / (10. + .12 * s)); s *= 1.55; }
  float ao = 0.;
  for (int i = 0; i < 8; i++) {
    float a = 6.2831853 * float(i) / 8. + .3; vec2 d = vec2(cos(a), sin(a));
    ao += max(0., fold(p + d * 34. * u_unit) - h0) + .6 * max(0., fold(p + d * 90. * u_unit) - h0);
  }
  float cav = 1. - clamp(ao / (8. * u_amp * u_unit * .62), 0., 1.);
  o = vec4(N.xy, 1. - clamp(occ, 0., 1.), cav);
}`;

// One stamp of the hand: blends the lean of the pile towards a target. Alpha says how far.
const STAMP = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform vec2 u_size, u_at;
uniform float u_r, u_a;
uniform vec4 u_to;
void main() {
  vec2 p = vec2(v_uv.x, 1. - v_uv.y) * u_size;
  float d = length(p - u_at) / u_r;
  float w = pow(1. - smoothstep(.0, 1., d), 1.7);
  o = vec4(u_to.xyz, 1.);
  o.a = u_a * w;
}`;
const FILL = `#version 300 es
precision highp float;
out vec4 o;
void main() { o = vec4(0.); }`;
const BLIT = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_tex;
void main() { o = texture(u_tex, v_uv); }`;

const LIGHT = `#version 300 es
precision highp float;
in vec2 v_uv; out vec4 o;
uniform sampler2D u_cloth, u_pile;
uniform vec2 u_size, u_res;
uniform float u_scale, u_sheen, u_k, u_unit, u_dark, u_grain, u_tile, u_gain, u_cap;
uniform vec3 u_shadow, u_base, u_glow, u_hot, u_pad, u_L;
uniform int u_npad;
uniform vec4 u_rect[8];
${NOISE}
float sdBox(vec2 p, vec4 r, float rad) {
  vec2 c = (r.xy + r.zw) * .5, b = (r.zw - r.xy) * .5; float k = min(rad, min(b.x, b.y));
  vec2 q = abs(p - c) - b + k;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - k;
}
// What is already in the pile before anybody touches it: one broad brushed sweep, and a narrow stroke laid back against it.
vec2 rest(vec2 p) {
#ifdef STILL
  vec2 q = p / u_tile;
  float a = smoothstep(.36, .72, vn(q + .3, 3.)), b = smoothstep(.5, .82, vn(q + .6, 5.));
  return vec2(.9, .42) * (1.25 * a - .8 * b);
#else
  vec2 u = p / u_size; float W = u_size.x, H = u_size.y;
  float k = H / W;
  float cy = .52 - .26 * sin((u.x - .10) * 5.1), dy = -.26 * 5.1 * cos((u.x - .10) * 5.1);
  vec2 dir = normalize(vec2(1., dy * k));
  float norm = sqrt(1. + dy * dy * k * k);
  float m = min(W, H), wd = clamp(.24 * m, 40., 130.);
  float d1 = abs(u.y - cy) * H / norm;
  float ends = smoothstep(-.12, .22, u.x) * (1. - smoothstep(.74, 1.1, u.x));
  float s1 = pow(1. - smoothstep(0., wd, d1), 1.3) * ends;
  float d2 = abs(u.y - (cy + .3 * (1. - .0))) * H / norm;
  float s2 = pow(1. - smoothstep(0., wd * .8, d2), 1.5) * exp(-pow((u.x - .5) / .4, 2.));
  return dir * (.8 * s1 - .6 * s2);
#endif
}
vec3 ramp(float I) {
  vec3 c = mix(u_shadow, u_base, smoothstep(0., .34, I));
  c = mix(c, u_glow, smoothstep(.34, .82, I));
  return mix(c, u_hot, smoothstep(.82, 1.4, I));
}
vec3 enc(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
void main() {
  vec2 fc = gl_FragCoord.xy;
  vec2 p = vec2(v_uv.x, 1. - v_uv.y) * u_size;
  vec4 cl = texture(u_cloth, v_uv);
  vec3 N = normalize(vec3(cl.xy, sqrt(max(.04, 1. - dot(cl.xy, cl.xy)))));
  float shadow = cl.z, cav = cl.w;
  vec4 pl = texture(u_pile, v_uv);
  vec2 lean = rest(p) * (1. - pl.a) + pl.rg;
  float fresh = pl.b;

  // Words press a flat patch into the nap.
  float sd = 1e4;
  for (int i = 0; i < 8; i++) { if (i < u_npad) sd = min(sd, sdBox(p, u_rect[i], 30.)); }
  float pm = 1. - smoothstep(-14., 78., sd);
  vec2 gs = vec2(dFdx(sd), -dFdy(sd)); gs = gs / max(length(gs), 1e-4);
  vec2 l2 = normalize(u_L.xy);
  N = normalize(mix(N, vec3(0., 0., 1.), pm * .6));
  shadow = mix(shadow, 1., pm * .5); cav = mix(cav, 1., pm * .6);
  lean = mix(lean, u_dark > .5 ? vec2(-.5, -.3) : vec2(.55, .3), pm);

  vec3 L = normalize(u_L);
  vec3 lean3 = vec3(lean, 0.); lean3 -= N * dot(lean3, N);
  vec3 T = normalize(N + u_k * lean3);
  float tl = dot(T, L), tv = T.z;
  float kd = sqrt(max(0., 1. - tl * tl));
  float nl = dot(N, L);
  float facing = smoothstep(-.45, .5, nl);
#ifdef STILL
  float lit = 1.;
#else
  float lamp = 1.22 - .78 * smoothstep(-.05, 1.0, dot(p / u_size, vec2(.5, .9)));
  vec2 dq = (p / u_size - vec2(.24, .2)) * (u_size / max(u_size.x, u_size.y)) * 2.6;
  float lit = lamp + .5 * exp(-dot(dq, dq));
#endif
  float key = kd * kd * (.22 + .78 * facing) * mix(.2, 1., shadow);
  float rim = pow(1. - N.z, 2.0) * (.3 + .7 * smoothstep(-.6, .6, nl)) * mix(.22, 1., shadow);
  float kk = sqrt(max(0., 1. - tv * tv)) * kd - tl * tv;
  float satin = pow(max(0., kk), 18.) * (.35 + .65 * length(lean)) * mix(.1, 1., shadow);
  float I = (key * .78 + rim * u_sheen * 1.2 + satin * .6) * lit * mix(.26, 1., cav) + .03;
  // The pile itself: laid away from the lamp it is light, laid towards it it is dark.
  float away = clamp(dot(lean, -l2), -1.4, 1.4);
  I *= 1. + .45 * clamp(away, -1., 1.);
  I += .09 * max(away, 0.) * (.35 + .65 * cav) * (.4 + .6 * lit);

  // Fibres: every device pixel is its own fibre, with clumps and bristle marks along the lean.
  vec2 g = mod(floor(fc), u_tile);
  float f1 = h21(g) - .5;
  float nf = floor(u_tile / 5.3);
  float f2 = vn(p / (u_tile / nf) + .2, nf) - .5;
#ifdef STILL
  float streak = 0.;
#else
  float la = length(lean);
  vec2 ld = lean / max(la, 1e-3), lp = vec2(-ld.y, ld.x);
  vec2 sp = vec2(dot(p, ld), dot(p, lp));
  float streak = (vn(vec2(sp.x * .011, sp.y * .5) / 600. + .3, 600.) - .5) * smoothstep(.04, .5, la);
#endif
  float tip = step(.99, h21(g + 91.7)) * (.2 + 1.1 * smoothstep(.15, .9, I));
  float gr = u_grain;
  I *= 1. + gr * (.26 * f1 + .15 * f2 + .13 * streak);
  I += gr * .07 * tip * (1. + 2. * fresh);
  I += fresh * (.16 + .2 * h21(g + 7.3)) * (.35 + .65 * smoothstep(.0, .6, I));

  // The pressed patch: the same cloth, flattened and evened out, on the far side of the ink; a lip lit on the lower right and a shadow inside the upper left.
  float pw = smoothstep(.0, .5, pm);
  I = u_dark > .5 ? mix(I, min(I, .26 + .02 * f1), pw) : mix(I, max(I, .66 + .03 * f1), pw);
  vec3 col = ramp(max(I, 0.));
  float wall = exp(-sd * sd / 16.);
  float side = -dot(gs, l2);
  float soft = u_dark > .5 ? 1. : .35;
  col *= 1. + wall * side * .22 * soft;
  float inner = (1. - smoothstep(0., 26., -sd)) * step(sd, 0.) * smoothstep(0., .8, -side);
  col *= 1. - .16 * inner * soft;

#ifdef STILL
  // the still only darkens: the velvet colour of the block is its brightest place, so the ink always has its contrast there
  float v = clamp(I / u_gain, 0., 1.);
  o = vec4(0., 0., 0., (1. - pow(v, .8)) * u_cap);
#else
  vec3 s = enc(col);
  s += (h21(fc + .5) + h21(fc + 17.3) - 1.) / 255.;
  o = vec4(s, 1.);
#endif
}`;

const LIVE = { P: 2400, cells: 4, off: [420, 260], G: [[5, 4, 1, .07], [3, 2, .95, .31], [7, 5, .45, .62], [4, 3, .7, .18], [9, 7, .22, .44], [13, 10, .12, .83]] };
const LIGHT_DIR = [-.6, -.56, .46];

// ---- colour: any CSS colour to linear light, and a velvet ramp in OKLab ----
const lin = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
const toLab = ([r, g, b]) => {
  const l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s];
};
const fromLab = ([L, a, b]) => {
  const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
};
const inGamut = (c) => c.every((v) => v >= -.0005 && v <= 1.0005);
const fromLCh = (L, C, h) => {
  let lo = 0, hi = C, out = fromLab([L, 0, 0]);
  const at = (c) => fromLab([L, c * Math.cos(h), c * Math.sin(h)]);
  if (inGamut(at(C))) out = at(C); else { for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (inGamut(at(mid))) lo = mid; else hi = mid; } out = at(lo); }
  return out.map((v) => Math.min(1, Math.max(0, v)));
};
function velvetRamp(rgb) {
  const [L0, a, b] = toLab(rgb); const C0 = Math.hypot(a, b); let h = Math.atan2(b, a); if (C0 < .004) h = 2.6;
  const C = Math.max(C0, .05);
  const dark = L0 * (.22 + .3 * Math.min(1, Math.max(0, (L0 - .55) / .4)));
  const glowL = L0 + (.97 - L0) * .56, hotL = glowL + (.99 - glowL) * .62;
  return {
    shadow: fromLCh(dark, C * .62, h - .12), base: fromLCh(L0 * .97, C0 < .004 ? 0 : C * 1.02, h),
    glow: fromLCh(glowL, C * 1.45, h + .1), hot: fromLCh(hotL, C * .62, h - .5), L0,
  };
}

export function mount(root, options = {}) {
  let o = { folds: 62, sheen: 60, pile: 60, hand: 'Brush', ...options };
  const canvas = root.querySelector('.mt-brushed-velvet__cloth');
  const slot = root.querySelector('.mt-brushed-velvet__slot');
  const ring = root.querySelector('.mt-brushed-velvet__hand');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const sig = { signal: off.signal };
  const kept = { tabindex: root.getAttribute('tabindex') };
  const stub = (why) => { root.setAttribute('data-fallback', why); return { update() {}, destroy() { root.removeAttribute('data-fallback'); }, replay() {} }; };

  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) return stub('webgl');
  if (!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return stub('float');

  let progs = null, tex = null, vao = null, dead = false, lost = false;
  const compile = (frag, def = '') => {
    const program = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, def ? frag.replace('#version 300 es\n', `#version 300 es\n${def}\n`) : frag]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { root.setAttribute('data-fallback', gl.getShaderInfoLog(s).slice(0, 200)); return null; }
      gl.attachShader(program, s); gl.deleteShader(s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const at = {}; return { program, u: (n) => (at[n] ??= gl.getUniformLocation(program, n)) };
  };
  const setup = () => {
    progs = { bake: compile(BAKE), stamp: compile(STAMP), fill: compile(FILL), blit: compile(BLIT), light: compile(LIGHT) };
    if (Object.values(progs).some((p) => !p)) return false;
    vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    tex = { cloth: null, pile: null, clothFbo: gl.createFramebuffer(), pileFbo: gl.createFramebuffer() };
    return true;
  };
  if (!setup()) return stub('shader');

  const scratch = document.createElement('canvas'); scratch.width = scratch.height = 1; const sctx = scratch.getContext('2d', { willReadFrequently: true });
  const parse = (text, fallback) => {
    try { sctx.clearRect(0, 0, 1, 1); sctx.fillStyle = '#000'; sctx.fillStyle = String(text).trim() || fallback; sctx.fillRect(0, 0, 1, 1); const d = sctx.getImageData(0, 0, 1, 1).data; return [lin(d[0] / 255), lin(d[1] / 255), lin(d[2] / 255)]; } catch { return [lin(12 / 255), lin(91 / 255), lin(63 / 255)]; }
  };

  let W = 2, H = 2, scale = 1, unit = 1, cw = 2, ch = 2, pw = 2, ph = 2;
  let colour = null, padRects = [], dirty = true, baked = false, seen = true, raf = 0, last = 0, ready = false;
  let freshUntil = 0, wantSize = false;
  const hand = { x: 0, y: 0, dx: 1, dy: 0, down: false, id: -1, inside: false, has: false, t: 0 };
  let queue = []; let replayAt = -1; const keyHand = { x: 0, y: 0, on: false };

  const texture = (w, h) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const target = (fbo, t) => { gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); };
  const quad = (x0 = 0, y0 = 0, x1 = 1, y1 = 1) => { gl.uniform4f(cur.u('u_box'), x0, y0, x1, y1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
  let cur = null; const use = (p) => { cur = p; gl.useProgram(p.program); };

  const layout = () => {
    const w = Math.max(2, root.offsetWidth), h = Math.max(2, root.offsetHeight);
    let s = Math.min(window.devicePixelRatio || 1, 2); while (w * h * s * s > 3.4e6 && s > .5) s *= .92;
    const first = !tex.pile;
    if (!first && w === W && h === H && s === scale) return;
    W = w; H = h; scale = s; unit = Math.min(1.25, Math.max(.62, Math.min(W, H) / 520));
    canvas.width = Math.round(W * scale); canvas.height = Math.round(H * scale);
    cw = Math.max(2, Math.ceil(W / 2)); ch = Math.max(2, Math.ceil(H / 2));
    const cell = Math.max(2, Math.max(W, H) / 1024); pw = Math.max(2, Math.ceil(W / cell)); ph = Math.max(2, Math.ceil(H / cell));
    if (tex.cloth) gl.deleteTexture(tex.cloth);
    tex.cloth = texture(cw, ch); target(tex.clothFbo, tex.cloth);
    // the pile keeps what the hand did when the block changes shape
    const next = texture(pw, ph); target(tex.pileFbo, next); gl.viewport(0, 0, pw, ph); gl.disable(gl.BLEND);
    if (tex.pile) { use(progs.blit); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.pile); gl.uniform1i(cur.u('u_tex'), 0); quad(); gl.deleteTexture(tex.pile); } else { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
    tex.pile = next; baked = false; dirty = true;
  };

  const bake = () => {
    use(progs.bake); target(tex.clothFbo, tex.cloth); gl.viewport(0, 0, cw, ch); gl.disable(gl.BLEND);
    gl.uniform2f(cur.u('u_size'), W, H); gl.uniform2f(cur.u('u_off'), LIVE.off[0], LIVE.off[1]);
    gl.uniform1f(cur.u('u_unit'), unit); gl.uniform1f(cur.u('u_P'), LIVE.P); gl.uniform1f(cur.u('u_cells'), LIVE.cells);
    gl.uniform1f(cur.u('u_amp'), 8 + 62 * (o.folds / 100) ** 1.1);
    gl.uniform4fv(cur.u('u_G'), LIVE.G.flat()); gl.uniform3f(cur.u('u_L'), ...LIGHT_DIR);
    quad(); baked = true;
  };

  const readColours = () => {
    const cs = getComputedStyle(root);
    const ground = parse(cs.backgroundColor, '#0c5b3f'); const ink = parse(cs.color, '#e8f5ee');
    const r = velvetRamp(ground);
    const darkInk = 0.2126 * ink[0] + 0.7152 * ink[1] + 0.0722 * ink[2] < .3;
    const [L, a, b] = toLab(ground); const hh = Math.atan2(b, a); const C = Math.hypot(a, b);
    // the pressed patch: flatter and calmer than the cloth around it, always on the far side of the ink
    const pad = darkInk ? fromLCh(Math.min(.97, L + (1 - L) * .34), C * .8, hh) : fromLCh(Math.max(.06, L * .46), C * .74, hh - .06);
    colour = { ...r, pad, dark: darkInk ? 0 : 1 };
  };

  // Where words and other things stand: lines of text and boxes, merged into a few patches.
  const collect = () => {
    const base = root.getBoundingClientRect(); const kx = base.width / (root.offsetWidth || 1) || 1, ky = base.height / (root.offsetHeight || 1) || 1;
    const out = []; const pad = 18 * Math.min(1.2, Math.max(.7, unit));
    const add = (r) => { if (r.width > 4 && r.height > 6) out.push([(r.left - base.left) / kx - pad, (r.top - base.top) / ky - pad * .78, (r.right - base.left) / kx + pad, (r.bottom - base.top) / ky + pad * .78]); };
    const walk = document.createTreeWalker(slot, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (!n.data.trim() || n.parentElement.closest('[hidden], script, style') || getComputedStyle(n.parentElement).display === 'none') continue;
      const rg = document.createRange(); rg.selectNodeContents(n); for (const r of rg.getClientRects()) add(r);
    }
    for (const el of slot.querySelectorAll('img, canvas, video, svg, button, input, textarea, select')) if (el.getClientRects().length) add(el.getBoundingClientRect());
    let list = out;
    for (let again = list.length > 8; again;) {
      again = false;
      for (let i = 0; i < list.length && !again; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j];
        if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) { list.splice(j, 1); list[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; again = true; break; }
      }
    }
    list = list.map((r) => [Math.max(-20, r[0]), Math.max(-20, r[1]), Math.min(W + 20, r[2]), Math.min(H + 20, r[3])]).filter((r) => r[2] - r[0] > 12 && r[3] - r[1] > 12);
    padRects = list.sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1])).slice(0, 8);
    dirty = true; wake();
  };

  // ---- the hand ----
  const radius = () => Math.min(60, Math.max(26, Math.min(W, H) * .22));
  const tool = (shift) => shift || o.hand === 'Smooth' ? 'smooth' : 'brush';
  const stampAt = (x, y, r, a, lx, ly, fresh, mode) => { queue.push([x, y, r, a, lx, ly, fresh, mode]); };
  const lay = (x0, y0, x1, y1, speed, mode, light) => {
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy); if (len < .01) return;
    const r = radius() * (light ? .66 : 1); const step = Math.max(3, r * .14, len / 40);
    const n = Math.max(1, Math.ceil(len / step));
    const strength = (.5 + 1.05 * (o.pile / 100)) * Math.min(1, .55 + speed / 1500) * (light ? .62 : 1);
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = x0 + dx * t, y = y0 + dy * t;
      if (mode === 'smooth') stampAt(x, y, r * 1.05, .2, 0, 0, 0, 1);
      else stampAt(x, y, r, light ? .075 : .3, hand.dx * strength, hand.dy * strength, 1, 0);
    }
    freshUntil = performance.now() + 900;
  };
  const local = (e) => { const b = root.getBoundingClientRect(); return [(e.clientX - b.left) * (root.offsetWidth / b.width), (e.clientY - b.top) * (root.offsetHeight / b.height)]; };
  const interactive = (el) => !!el.closest('a, button, input, select, textarea, [contenteditable]');
  const move = (e) => {
    if (replayAt >= 0 || (e.pointerType !== 'mouse' && !hand.down)) return;
    const [x, y] = local(e); const now = e.timeStamp || performance.now();
    if (hand.has) {
      const dx = x - hand.x, dy = y - hand.y, len = Math.hypot(dx, dy);
      if (len > .6) {
        const k = hand.down ? .5 : .35;
        hand.dx += (dx / len - hand.dx) * k; hand.dy += (dy / len - hand.dy) * k; const hl = Math.hypot(hand.dx, hand.dy) || 1; hand.dx /= hl; hand.dy /= hl;
        const speed = len / Math.max(4, now - hand.t) * 1000;
        lay(hand.x, hand.y, x, y, speed, tool(e.shiftKey || e.altKey), !hand.down);
        wake();
      }
    }
    hand.x = x; hand.y = y; hand.t = now; hand.has = true;
  };
  const down = (e) => {
    if (e.button > 0 || interactive(e.target) || replayAt >= 0) return;
    const [x, y] = local(e); hand.down = true; hand.id = e.pointerId; hand.x = x; hand.y = y; hand.has = true; hand.t = e.timeStamp;
    try { root.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ }
    // a press lands at once: a soft touch where the hand came down
    stampAt(x, y, radius() * .8, .5, 0, 0, 1, 2);
    freshUntil = performance.now() + 900; wake();
  };
  const up = (e) => { if (e.pointerId === hand.id) { hand.down = false; hand.id = -1; try { root.releasePointerCapture(e.pointerId); } catch { /* released */ } } };
  const leave = (e) => { if (e.pointerType === 'mouse' && !hand.down) hand.has = false; };
  root.addEventListener('pointermove', move, sig); root.addEventListener('pointerdown', down, sig);
  root.addEventListener('pointerup', up, sig); root.addEventListener('pointercancel', up, sig); root.addEventListener('pointerleave', leave, sig);

  // Keys: the arrow keys move a hand and lay the pile as they go; with Shift they smooth it. Alt works from inside the content.
  const hasFocusable = () => !!slot.querySelector('a[href], button, input, select, textarea, [tabindex]');
  if (!hasFocusable() && !root.hasAttribute('tabindex')) root.setAttribute('tabindex', '0');
  const keys = (e) => {
    const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Escape' && (e.target === root || e.altKey)) { resetPile(); e.preventDefault(); return; }
    if (!k || (e.target !== root && !e.altKey) || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (!keyHand.on) { keyHand.x = W * .5; keyHand.y = H * .5; keyHand.on = true; }
    const step = Math.max(40, radius() * .9); const x0 = keyHand.x, y0 = keyHand.y;
    keyHand.x = Math.min(W, Math.max(0, x0 + k[0] * step)); keyHand.y = Math.min(H, Math.max(0, y0 + k[1] * step));
    hand.dx = k[0] || hand.dx * .1; hand.dy = k[1] || hand.dy * .1; const hl = Math.hypot(hand.dx, hand.dy) || 1; hand.dx /= hl; hand.dy /= hl;
    lay(x0, y0, keyHand.x, keyHand.y, 700, tool(e.shiftKey), false); wake();
    ring.style.transform = `translate(${keyHand.x}px, ${keyHand.y}px)`;
  };
  root.addEventListener('keydown', keys, sig);
  root.addEventListener('focus', () => { if (!keyHand.on) { keyHand.x = W * .5; keyHand.y = H * .5; } ring.style.transform = `translate(${keyHand.x}px, ${keyHand.y}px)`; }, sig);

  const resetPile = () => { target(tex.pileFbo, tex.pile); gl.viewport(0, 0, pw, ph); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); queue = []; dirty = true; wake(); };

  // replay: one slow S laid over the whole cloth
  const S = [[.86, .16], [.5, .1], [.14, .26], [.5, .5], [.86, .74], [.5, .9], [.14, .84]];
  const along = (t) => {
    const n = S.length - 1, f = Math.min(n - 1e-6, Math.max(0, t * n)), i = Math.floor(f), u = f - i;
    const P = (j) => S[Math.min(n, Math.max(0, j))]; const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    const q = (k) => .5 * (2 * b[k] + (-a[k] + c[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * u ** 3);
    return [q(0) * W, q(1) * H];
  };
  let replayT = 0, replayPos = null; const REPLAY_MS = 2600;
  const stepReplay = (dt) => {
    replayT += dt / REPLAY_MS; const t = Math.min(1, replayT); const e = t * t * (3 - 2 * t) * .6 + t * .4;
    const [x, y] = along(e);
    if (replayPos) {
      const dx = x - replayPos[0], dy = y - replayPos[1], len = Math.hypot(dx, dy);
      if (len > .2) { hand.dx += (dx / len - hand.dx) * .35; hand.dy += (dy / len - hand.dy) * .35; const hl = Math.hypot(hand.dx, hand.dy) || 1; hand.dx /= hl; hand.dy /= hl; lay(replayPos[0], replayPos[1], x, y, len / dt * 1000, 'brush', false); }
    } else { hand.dx = .8; hand.dy = -.6; }
    replayPos = [x, y];
    if (t >= 1) { replayAt = -1; replayPos = null; }
  };

  // ---- drawing ----
  const flush = () => {
    if (!queue.length) return;
    target(tex.pileFbo, tex.pile); gl.viewport(0, 0, pw, ph); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    use(progs.stamp); gl.uniform2f(cur.u('u_size'), W, H);
    for (const [x, y, r, a, lx, ly, fresh, mode] of queue.slice(-240)) {
      gl.colorMask(mode !== 2, mode !== 2, true, mode !== 2);
      gl.uniform2f(cur.u('u_at'), x, y); gl.uniform1f(cur.u('u_r'), r); gl.uniform1f(cur.u('u_a'), a); gl.uniform4f(cur.u('u_to'), lx, ly, mode === 1 ? 0 : fresh, 1);
      const m = r + 2; quad(Math.max(0, (x - m) / W), Math.max(0, 1 - (y + m) / H), Math.min(1, (x + m) / W), Math.min(1, 1 - (y - m) / H));
    }
    gl.colorMask(true, true, true, true); gl.disable(gl.BLEND); queue = [];
  };
  const fade = (dt) => {
    target(tex.pileFbo, tex.pile); gl.viewport(0, 0, pw, ph); gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.CONSTANT_COLOR);
    gl.blendColor(1, 1, .5 ** (dt / 200), 1); use(progs.fill); quad(); gl.disable(gl.BLEND);
  };
  const paint = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.disable(gl.BLEND);
    use(progs.light);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex.cloth); gl.uniform1i(cur.u('u_cloth'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.pile); gl.uniform1i(cur.u('u_pile'), 1);
    gl.uniform2f(cur.u('u_size'), W, H); gl.uniform2f(cur.u('u_res'), canvas.width, canvas.height); gl.uniform1f(cur.u('u_scale'), scale);
    gl.uniform1f(cur.u('u_sheen'), .25 + 1.15 * (o.sheen / 100)); gl.uniform1f(cur.u('u_k'), .9 + 1.7 * (o.pile / 100)); gl.uniform1f(cur.u('u_unit'), unit);
    gl.uniform1f(cur.u('u_dark'), colour.dark); gl.uniform1f(cur.u('u_grain'), 1); gl.uniform1f(cur.u('u_tile'), 4096);
    gl.uniform3fv(cur.u('u_shadow'), colour.shadow); gl.uniform3fv(cur.u('u_base'), colour.base); gl.uniform3fv(cur.u('u_glow'), colour.glow);
    gl.uniform3fv(cur.u('u_hot'), colour.hot); gl.uniform3fv(cur.u('u_pad'), colour.pad); gl.uniform3f(cur.u('u_L'), ...LIGHT_DIR);
    gl.uniform1i(cur.u('u_npad'), padRects.length);
    const rects = new Float32Array(32); padRects.forEach((r, i) => rects.set(r, i * 4)); gl.uniform4fv(cur.u('u_rect'), rects);
    quad();
    if (!ready) { ready = true; root.classList.add('is-ready'); }
  };
  const frame = (now) => {
    raf = 0; if (dead || lost) return;
    const dt = Math.min(48, last ? now - last : 16); last = now;
    if (!colour) readColours();
    if (!baked) bake();
    if (replayAt >= 0) { let left = dt; while (left > 0) { const s = Math.min(4, left); stepReplay(s); left -= s; } }
    const stamped = queue.length > 0;
    flush();
    const still = calm.matches;
    const wet = !still && performance.now() < freshUntil + 700;
    if (wet) fade(dt); else if (still && stamped) fade(4000);
    paint(); dirty = false;
    if (replayAt >= 0 || wet || queue.length) wake(); else last = 0;
  };
  function wake() { if (!raf && seen && !dead && !lost) raf = requestAnimationFrame(frame); }

  // ---- size, colour, content ----
  const ro = new ResizeObserver(() => { if (!wantSize) { wantSize = true; requestAnimationFrame(() => { wantSize = false; if (dead || lost) return; layout(); collect(); wake(); }); } });
  ro.observe(root); ro.observe(slot);
  const mo = new MutationObserver(() => collect()); mo.observe(slot, { childList: true, subtree: true, characterData: true });
  const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) { dirty = true; wake(); } }); io.observe(root);
  const fonts = document.fonts?.ready?.then(() => { if (!dead) { collect(); } });
  root.addEventListener('animationend', collect, sig); root.addEventListener('transitionend', collect, sig);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0; root.classList.remove('is-ready'); ready = false; }, sig);
  canvas.addEventListener('webglcontextrestored', () => { lost = false; tex = null; if (setup()) { layout(); baked = false; collect(); wake(); } }, sig);

  layout(); readColours(); collect(); wake();
  void fonts;

  return {
    update(next) {
      const before = o.folds; o = { ...o, ...next };
      readColours(); if (o.folds !== before) baked = false; dirty = true; collect(); wake();
    },
    replay() {
      if (!tex || lost) return;
      resetPile(); replayAt = 0; replayT = 0; replayPos = null;
      if (calm.matches) while (replayAt >= 0) stepReplay(40);
      wake();
    },
    destroy() {
      dead = true; cancelAnimationFrame(raf); off.abort(); ro.disconnect(); mo.disconnect(); io.disconnect();
      if (kept.tabindex === null) root.removeAttribute('tabindex'); else root.setAttribute('tabindex', kept.tabindex);
      root.classList.remove('is-ready'); root.removeAttribute('data-fallback'); ring.style.transform = '';
      if (!lost) {
        for (const p of Object.values(progs || {})) if (p) gl.deleteProgram(p.program);
        if (tex) { gl.deleteTexture(tex.cloth); gl.deleteTexture(tex.pile); gl.deleteFramebuffer(tex.clothFbo); gl.deleteFramebuffer(tex.pileFbo); }
        if (vao) gl.deleteVertexArray(vao);
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      // a canvas keeps its lost context for good: leave a clean one behind for the next mount
      const fresh = canvas.cloneNode(false); fresh.removeAttribute('width'); fresh.removeAttribute('height'); fresh.removeAttribute('style'); canvas.replaceWith(fresh);
    },
  };
}
