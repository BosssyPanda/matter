// Paint is counted, not coloured: every point of the slab holds an amount of each of four paints. A knife takes some of it along in lanes, leaves some of it behind,
// and what is left behind is mixed the way pigments mix (Kubelka and Munk: how much each one swallows, how much it scatters). So blue and yellow give green.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const LANES = 160, STEP = 2;
const SCATTER = [0.24, 0.80, 0.34, 1.5]; // blue, yellow, red, white: how strongly each covers

const QUAD = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const NOISE = `
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
float all4(vec4 v) { return v.x + v.y + v.z + v.w; }`;
// one step of the edge: how thick a film it leaves, what stays of the old paint, what comes off the knife. Every point is passed once, between where the blade was and where it is
const SWAP = `${NOISE}
uniform sampler2D paint, load; uniform vec4 was, edge, film; // was, edge: middle and direction. film: half length, thickness, way so far, step
float leave(float b, float s) { return film.y * max(.06, .46 + .78 * lump(vec2(b * 2.4 + 2., s * .0045)) + .40 * pow(lump(vec2(b * 8., s * .007)), 2.) - .50 * pow(lump(vec2(b * 19. + 9., s * .010)), 4.) - .16 * lump(vec2(b * 1.3, s * .05))); }
void swap(vec4 P, vec4 L, float f, out vec4 keep, out vec4 give) {
  float H = all4(P), l = all4(L); keep = H > 1e-4 ? P * min(1., f / H) * .42 : vec4(0.); give = l > 1e-4 ? L / l * min(l * .024, max(f - all4(keep), 0.)) : vec4(0.);
  if (H > 1e-4) keep += P / H * min(max(f - all4(keep) - all4(give), 0.), max(H - all4(keep), 0.)); // no paint on the knife: the old paint stays, only flatter
}`;
const LOAD = `#version 300 es
precision highp float; out vec4 o; ${SWAP}
void main() {
  float i = gl_FragCoord.x - .5, b = i / ${LANES - 1}. * 2. - 1.; vec2 across = vec2(-edge.w, edge.z), p = edge.xy + across * b * film.x - edge.zw * film.w * .5, S = vec2(textureSize(paint, 0));
  vec4 P = textureLod(paint, p / S, 0.), L = texelFetch(load, ivec2(int(i), 0), 0), keep, give; swap(P, L, leave(b, film.z + ${STEP / 2}.), keep, give);
  vec4 near = .5 * (texelFetch(load, ivec2(max(int(i) - 1, 0), 0), 0) + texelFetch(load, ivec2(min(int(i) + 1, ${LANES - 1}), 0), 0));
  o = max(mix(L, near, .035) + ((P - keep) * (.25 + 1.5 * pow(lump(vec2(b * 15. + 4., film.z * .012)), 1.6)) - give * .36) * film.w, 0.); float l = all4(o), most = film.x * film.x * 1.1; if (l > most) o *= most / l;
}`;
const STROKE = `#version 300 es
precision highp float; out vec4 o; ${SWAP} uniform sampler2D next; uniform float all_;
void main() {
  vec2 p = gl_FragCoord.xy, d = p - edge.xy; float a = dot(d, edge.zw), b = dot(d, vec2(-edge.w, edge.z)) / film.x, t = film.y; vec4 P = texelFetch(paint, ivec2(p), 0); o = P;
  float e = abs(b), lip = t * 1.7 / film.x; if (e > 1. + lip * 2.) return; vec2 lane = vec2((clamp(b, -1., 1.) * .5 + .5) * ${(LANES - 1).toFixed(1)} / ${LANES}. + .5 / ${LANES}., .5); vec4 L = texture(load, lane); float l = all4(L);
  if (all_ > 0.) { float y = lump(vec2(b * 3.4 + 5., 7.)), w = exp(-pow((a - t * (1.7 * y - .9)) / (t * (1.6 + 1.3 * lump(vec2(b * 5., 3.)))), 2.)) * smoothstep(1. + lip * .4, .86, e); if (l > 1e-3) { float end = max(0., leave(clamp(b, -1., 1.), film.z) * (1. - smoothstep(0., t * 2.8, a)) * step(0., a) * smoothstep(1. + lip * .4, .97, e) * smoothstep(0., t * 40., l) - all4(P)); o = P + L / l * (end + min(l * .010, t * 1.6) * w * (.35 + 1.1 * lump(vec2(b * 6., 2.)))); } return; } // the knife is lifted: what it carried stays as a ridge
  vec2 d0 = p - was.xy; float a0 = dot(d0, was.zw); if (a >= 0. || a0 < 0.) return; float k0 = a0 / max(a0 - a, 1e-4), s = film.z + ${STEP}. * k0; b = mix(dot(d0, vec2(-was.w, was.z)) / film.x, b, k0); e = abs(b); L = mix(L, texture(next, lane), k0);
  float in_ = 1. - smoothstep(-.8, .8, (e - 1.) * film.x); if (in_ > 0.) { vec4 keep, give; swap(P, L, leave(clamp(b, -1., 1.), s), keep, give); o = mix(P, keep + give, in_); }
  float rim = exp(-pow((e - 1. - lip * .12) / (lip * .42), 2.)); vec4 E = texture(load, vec2(b < 0. ? .03 : .97, .5)); float k = all4(E); if (k > 1e-3) o += E / k * min(k * .012, t * 1.35) * rim * (.55 + .9 * lump(vec2(s * .035, b * 3.))); // squeezed out at both ends of the blade
}`;
const DAB_V = `#version 300 es
in vec4 dab; in vec4 what; uniform vec2 size; out vec2 q; flat out vec4 k; flat out vec2 rl;
void main() { q = vec2((gl_VertexID & 1) * 2 - 1, (gl_VertexID >> 1) * 2 - 1); k = what; rl = dab.zw; gl_Position = vec4((dab.xy + q * dab.z) / size * 2. - 1., 0., 1.); }`;
const DAB_F = `#version 300 es
precision highp float; in vec2 q; flat in vec4 k; flat in vec2 rl; out vec4 o; void main() { float d = dot(q, q); if (d > 1.) discard; o = k * (rl.y + rl.x * sqrt(1. - d)) * min(1., (1. - sqrt(d)) * rl.x * .55); }`;
const VIEW = `#version 300 es
precision highp float; ${NOISE}
uniform sampler2D paint, load; uniform vec4 size, knife, blade; uniform vec3 K[4], stone; uniform vec4 S; uniform float shine; uniform int looks; out vec4 o;
vec3 mixed(vec4 P) { vec3 k = K[0] * P.x * S.x + K[1] * P.y * S.y + K[2] * P.z * S.z + K[3] * P.w * S.w; float s = dot(P, S); vec3 x = k / max(s, 1e-5); return 1. + x - sqrt(x * x + 2. * x); }
float H(vec2 p) { return all4(textureLod(paint, p / size.xy, 0.)); }
float bar(float v, float a, float b, float s) { return smoothstep(a - s, a + s, v) * (1. - smoothstep(b - s, b + s, v)); }
// the room that wet things mirror: a tall window with bars at the upper left, a long pale wall, dark below. s: how blurred
vec3 room(vec2 R, float s) { float w = bar(R.x, -.86, -.30, s) * bar(R.y, .18, .86, s) * (1. - .7 * bar(R.x, -.595, -.560, s * .4) * step(s, .1)) * (1. - .7 * bar(R.y, .50, .535, s * .4) * step(s, .1)); return vec3(1., .985, .95) * w * 1.25 + vec3(.80, .88, 1.) * (.13 * smoothstep(-.3, 1., R.y * .8 - R.x * .5) + .26 * bar(R.x * .8 + R.y * .5, .60, .84, .10 + s)); }
float seg(vec2 p, vec2 a, vec2 b) { p -= a; b -= a; return length(p - b * clamp(dot(p, b) / dot(b, b), 0., 1.)); }
// the knife from above. x: distance to its outline, y: which piece (0 blade, 1 neck, 2 ferrule, 3 handle)
vec2 tool(vec2 p) { float L = blade.x, w = blade.y; vec2 q = vec2(p.x + 2., p.y + w * .5); float tip = smoothstep(-L * .35, -L - 4., q.x), hw = w * .5 * (1. - tip * tip * .42); vec2 a = vec2(abs(q.x) - L - 2. + w * .22, abs(q.y) - hw + w * .22 * (1. - tip * .3)); float d = length(max(a, 0.)) + min(max(a.x, a.y), 0.) - w * .22 * (1. - tip * .3);
  float y = -w * .5, k = w / 26.; vec2 r = vec2(d, 0.); float n = seg(p, vec2(L - 4., y), vec2(L + 50. * k, y)) - mix(5.6, 4.2, clamp((p.x - L) / (24. * k), 0., 1.)) * k; if (n < r.x) r = vec2(n, 1.);
  float x0 = L + 44. * k, f = max(abs(p.x - x0 - 9. * k) - 9. * k, abs(p.y - y) - 8.2 * k); if (f < r.x) r = vec2(f, 2.);
  float t = clamp((p.x - x0 - 18. * k) / (172. * k), 0., 1.), hh = (8.6 + 5.6 * sin(3.14159 * pow(t, .62)) - 2.4 * t) * k, g = max(abs(p.y - y) - hh, max(x0 + 18. * k - p.x, 0.)); g = max(g, length(max(vec2(p.x - x0 - 180. * k, abs(p.y - y)), 0.)) - 10.4 * k); if (g < r.x) r = vec2(g, 3.); return r; }
float Hs(vec2 p, float r) { return all4(textureLod(paint, p / size.xy, log2(max(r, 1.)))); }
void main() {
  vec2 p = gl_FragCoord.xy / size.z, at = p / size.xy; float U = size.w; vec4 P = textureLod(paint, at, 0.); if (all4(P) < 1.5) P = P * .2 + textureLod(paint, at, 2.); vec2 ks = vec2(cos(knife.z), sin(knife.z)); mat2 M = mat2(ks.x, -ks.y, ks.y, ks.x); vec2 q = M * (p - knife.xy);
  // paint heaped up in front of the edge while the knife is down
  float up = knife.w, ahead = blade.z * q.y, bead = 0., s = clamp(shine, 0., 1.), rough = mix(.34, .04, s); if (up < .02 && abs(q.x) < blade.x && ahead > -2. * U && ahead < 26. * U) { vec4 L = texture(load, vec2(blade.w * q.x / blade.x * .5 + .5, .5)); float l = all4(L); if (l > .5) { float r = min(sqrt(l) * .26, 15. * U), y = max(0., 1. - pow((ahead - r * .55) / (r * .75), 2.)); bead = r * sqrt(y) * 1.1; P = mix(P, L / l * max(bead, .01), smoothstep(0., .4, y)); } }
  // four looks per pixel: thin ridges of wet paint mirror finer than a pixel
  vec2 G = vec2(0.), Q; vec3 wet = vec3(0.); float cover = 0., h = H(p); for (int i = 0; i < looks; i++) {
    vec2 o4 = p + (looks > 1 ? vec2(i < 2 ? -.25 : .25, i % 2 == 0 ? -.25 : .25) : vec2(0.)) / size.z; float a = H(o4 + vec2(1., 0.)), b = H(o4 - vec2(1., 0.)), c = H(o4 + vec2(0., 1.)), d = H(o4 - vec2(0., 1.)); Q = vec2(a - b, c - d) * .5; if (bead > .5) Q = transpose(M) * vec2(0., blade.z) * -(ahead - max(bead, 1.) * .5) / max(bead, 1.) * 1.2;
    vec3 N = normalize(vec3(-Q, 1.)); wet += room(2. * N.z * N.xy + (at - .5) * vec2(.30, .20), rough) * (.62 + 1.5 * pow(1. - max(N.z, .35), 5.)); G += Q; cover += smoothstep(.14, .46, max(max((a + b + c + d) * .25, h), bead) / U);
  } float one = 1. / float(looks); wet *= one * mix(.25, 1., s); cover *= one; h = max(h, bead); G = G * one * .64 + vec2(H(p + vec2(2.6 * U, 0.)) - H(p - vec2(2.6 * U, 0.)), H(p + vec2(0., 2.6 * U)) - H(p - vec2(0., 2.6 * U))) / (5.2 * U) * (bead > .5 ? 0. : .36);
  float over = 0.; for (int i = 1; i < 15; i++) { float t = float(i * i) * .36 * U; over = max(over, (Hs(p + vec2(-.62, .78) * t, t * .55) - h - t * .62) / (2.6 * U + t * .5)); } over = smoothstep(0., 1.3, over); float v = clamp((Hs(p, 15. * U) - h) / (17. * U), 0., .6); // does something higher stand between here and the window; is it a hollow
  // the slab: honed stone, clean, the light falls off to the lower right
  float g1 = lump(p / U * vec2(.005, .009) + 7.), g2 = lump(p / U * vec2(.022, .045) + 3.), g3 = rnd(floor(gl_FragCoord.xy)); vec3 c = stone * (.86 + .16 * g1 + .07 * g2 + .05 * g3) * mix(1.24, .66, clamp(at.x * .62 + (1. - at.y) * .55, 0., 1.)); c += room((at - .5) * vec2(1.2, .8) + vec2(-.28, .30) + (g2 - .5) * .03, .24) * .035;
  c *= (1. - .70 * over) * (1. - v);
  if (cover > 0.) {
    vec3 m = mixed(max(P, 0.)), N = normalize(vec3(-G, 1.)); float light = clamp(dot(N, normalize(vec3(-.52, .62, .66))), 0., 1.);
    vec3 body = m * (.17 + 1.22 * light) * (1. - .62 * over) * (1. - v) + m * m * .10; c = mix(c, body + wet * (1. - body * .35) * (1. - .85 * over), cover);
  }
  // the knife: first its shadow, then itself
  vec2 z = p - vec2(7., -9.) * U * (.7 + up * 2.); vec2 sh = tool(M * (z - knife.xy)); float soft = U * (5. + up * 14. + 9. * smoothstep(0., 60. * U, (M * (z - knife.xy)).x - blade.x)); c *= 1. - .62 * (1. - smoothstep(-soft, soft, sh.x)) * (1. - .35 * up);
  vec2 t = tool(q); float in_ = 1. - smoothstep(-.6 / size.z, .6 / size.z, t.x); if (in_ > 0.) {
    float w = blade.y, k = w / 26., a = (q.y + w * .5); vec3 T; vec2 back = transpose(M) * vec2(0., 1.), along = ks, R;
    if (t.y < .5) { float bow = q.x / blade.x; R = back * (a / w * .30 + .05) + along * (bow * .95) + vec2(-.12, .34) + (lump(vec2(q.x * .02 / U, q.y * 2.6)) - .5) * .05; vec3 r = room(R, .20); T = vec3(.135, .142, .152) * (.70 + .60 * (.5 + a / w)) + r * .62; T += .42 * smoothstep(1.7 * U, .3, -t.x) * clamp(dot(back * sign(a), vec2(-.6, .8)) + .3, 0., 1.);
      vec4 L = texture(load, vec2(blade.w * q.x / blade.x * .5 + .5, .5)); float l = all4(L), near = blade.z * q.y / w + .5, smear = smoothstep(.0, 1., l / 300.) * smoothstep(0., .22, near - .30 - .42 * lump(vec2(q.x * .035 / U + 3., 1.)) - .10 * lump(vec2(q.x * .16 / U, 5.))); if (l > .5) T = mix(T, mixed(L) * (.62 + .4 * (.5 - a / w)) + room(R * 1.4, .08) * .25, smear * .96); }
    else if (t.y < 1.5) { float y = clamp(a / (5. * k), -1., 1.); vec2 nn = back * y; T = vec3(.16) + room(nn * 1.3 * sqrt(max(0., 1. - y * y * .3)), .05) * .9 * (1. - .4 * abs(y)); }
    else { float hh = max(-t.x, 0.), y = clamp(a / (t.y < 2.5 ? 8.4 * k : max(abs(a) + hh, 6.)), -1., 1.); vec2 nn = back * y; float nz = sqrt(max(0., 1. - y * y)); float li = clamp(dot(vec3(nn, nz), normalize(vec3(-.52, .62, .72))), 0., 1.); R = 2. * nz * nn;
      if (t.y < 2.5) { float ring = .5 + .5 * sin((q.x - blade.x) / k * 1.9); T = vec3(.78, .55, .24) * (.16 + .5 * li) + vec3(1., .82, .5) * room(R, .05) * .85 * (.8 + .2 * ring); }
      else { float gr = lump(vec2(q.x * .035 / k + lump(q * vec2(.02, .3)) * 1.4, a * .55 / k + y * 2.)) + .5 * lump(vec2(q.x * .11 / k, a * 1.9 / k)); vec3 wood = mix(vec3(.31, .115, .035), vec3(.62, .30, .105), smoothstep(.25, 1.15, gr)); T = wood * (.14 + 1.02 * li) + room(R, .06) * .26 * smoothstep(-.2, .5, li); } }
    c = mix(c, T, in_);
  }
  c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c + (rnd(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), coded = (v) => { v = clamp(v, 0, 1); return Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)); };
const rgb = (c) => { const x = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => linear(v / 255)); };
const ks = (c) => rgb(c).map((v) => { const r = clamp(v, 0.010, 0.93); return (1 - r) ** 2 / (2 * r); }); // how much a paint swallows for every bit it scatters
/** A plain word for a colour. */
function wordFor([r, g, b]) {
  const L = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), M = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), S = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b), l = 0.2105 * L + 0.7936 * M - 0.0041 * S, a = 1.978 * L - 2.4286 * M + 0.4506 * S, c = 0.0259 * L + 0.7828 * M - 0.8087 * S, s = Math.hypot(a, c), h = ((Math.atan2(c, a) * 180) / Math.PI + 360) % 360;
  if (s < 0.035) return l > 0.9 ? 'white' : l > 0.35 ? 'grey' : 'black'; const name = h < 12 ? 'pink' : h < 42 ? 'red' : h < 78 ? 'orange' : h < 112 ? 'yellow' : h < 165 ? 'green' : h < 215 ? 'teal' : h < 278 ? 'blue' : h < 325 ? 'violet' : 'pink';
  return name === 'red' && l > 0.72 ? 'pink' : name === 'orange' && l < 0.52 ? 'brown' : name === 'yellow' && l < 0.62 ? 'olive' : name === 'pink' && l < 0.45 ? 'plum' : name;
}

export function mount(root, options = {}) {
  const PLAIN = '#569c1c'; let o = { blue: '#0b4fb3', yellow: '#ffc21a', red: '#c8102e', stone: '#33383d', knife: 100, gloss: 70, mixed: PLAIN, ...options }, given = o.mixed.toLowerCase(), asked = given !== PLAIN, goal = given, mine = null, pace = 16, level = 0; // a colour somebody chose is kept until the knife is used
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const slab = root.querySelector('.mt-real-paint__slab'), list = root.querySelector('.mt-real-paint__parts'), mixKey = root.querySelector('.mt-real-paint__mix'), said = root.querySelector('.mt-real-paint__sr'), first = [...list.children].map((n) => n.cloneNode(true)), canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); slab.prepend(canvas);
  let gl = null, fine = false, wet = true, W = 0, H = 0, bw = 0, bh = 0, u = 1, raf = 0, dead = false, begun = false, last = 0, A, B, LA, LB, P = {}, dabs, way = 0, swallow = [], show = null, held = null, read = 0, told = '', waits = 0;
  const pose = { x: 0, y: 0, a: 0, up: 0, tx: 0, ty: 0, ta: 0, tup: 0, side: 1, flip: 1 }; // where the knife is, and where it is going
  const later = () => { if (!raf && !dead && gl && begun) raf = requestAnimationFrame(frame); }, half = () => 70 * u * (clamp(o.knife, 40, 180) / 100), wide = () => half() * 0.58;

  // ---- drawing tools
  function make(v, f, names) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); gl.deleteShader(h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link'); const U = {}; for (const n of names) U[n] = gl.getUniformLocation(p, n); return { p, U }; }
  function sheet(w, h, small) { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, small ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, fine ? gl.RGBA32F : gl.RGBA16F, w, h); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, small ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f, w, h }; }
  const loose = (s) => { if (s) { gl.deleteTexture(s.t); gl.deleteFramebuffer(s.f); } }, look = (unit, s, at) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, s.t); gl.uniform1i(at, unit); };
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) return false; const full = gl.getExtension('EXT_color_buffer_float'); if (!full && !gl.getExtension('EXT_color_buffer_half_float')) return false; fine = !!(full && gl.getExtension('OES_texture_float_linear') && gl.getExtension('EXT_float_blend'));
    P = { load: make(QUAD, LOAD, ['paint', 'load', 'was', 'edge', 'film']), stroke: make(QUAD, STROKE, ['paint', 'load', 'next', 'was', 'edge', 'film', 'all_']), dab: make(DAB_V, DAB_F, ['size']), view: make(QUAD, VIEW, ['paint', 'load', 'size', 'knife', 'blade', 'K', 'stone', 'S', 'shine', 'looks']) }; dabs = gl.createBuffer(); LA = sheet(LANES, 1); LB = sheet(LANES, 1); return true;
  }
  function colours() { swallow = [ks(o.blue), ks(o.yellow), ks(o.red), ks('#f6f3ea')]; }
  const mixOf = (p) => { const s = p.reduce((a, v, i) => a + v * SCATTER[i], 0) || 1; return [0, 1, 2].map((c) => { const x = p.reduce((a, v, i) => a + v * SCATTER[i] * swallow[i][c], 0) / s; return 1 + x - Math.sqrt(x * x + 2 * x); }); };

  // ---- the paint as it comes out of the tube: a thick strand laid down in a coil, with a tail
  function coil(x, y, r, paint, turn, more) { const n = 420; for (let i = 0; i <= n; i++) { const t = i / n, a = turn + t * 6.283 * 2.05, d = r * (1.02 - 0.86 * t ** 0.9), tail = clamp((t - 0.9) / 0.1, 0, 1), s = r * 0.40 * (1 - 0.84 * tail) * (0.985 + 0.015 * Math.sin(t * 60)); more.push([x + Math.cos(a) * d + tail * r * 0.26, y + Math.sin(a) * d * 0.88 + tail * r * 0.2, s, t * r * 0.34 + tail * r * 0.16, paint]); } }
  function fill() {
    const list_ = [], { pots } = plan();
    pots.forEach(([x, y, k, r], i) => coil(x, y, r * u, k, 1.1 + i * 1.7, list_)); const d = new Float32Array(list_.length * 8); list_.forEach(([x, y, r, z, k], i) => { d.set([x, y, r, z], i * 8); d[i * 8 + 4 + k] = 1; });
    gl.bindFramebuffer(gl.FRAMEBUFFER, A.f); gl.viewport(0, 0, A.w, A.h); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(P.dab.p); gl.uniform2f(P.dab.U.size, W, H); gl.bindBuffer(gl.ARRAY_BUFFER, dabs); gl.bufferData(gl.ARRAY_BUFFER, d, gl.STATIC_DRAW);
    for (const [n, at] of [['dab', 0], ['what', 16]]) { const l = gl.getAttribLocation(P.dab.p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, at); gl.vertexAttribDivisor(l, 1); } gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, list_.length); gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD); wet = true;
    for (const n of ['dab', 'what']) { const l = gl.getAttribLocation(P.dab.p, n); gl.vertexAttribDivisor(l, 0); gl.disableVertexAttribArray(l); } clean();
  }
  function clean() { for (const s of [LA, LB]) { gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } }

  // ---- one step of the knife: the lanes on the knife first, then the strip it has just passed
  function pass(x, y, dx, dy, lift) {
    const L = half(), F = [L, 5 * u * (1 + 9 * Math.exp(-pull.far / 34)), way, STEP * u], r = L + 34 * u, x0 = Math.max(0, Math.floor(x - r)), y0 = Math.max(0, Math.floor(y - r)), w = Math.min(A.w, Math.ceil(x + r)) - x0, h = Math.min(A.h, Math.ceil(y + r)) - y0; gl.disable(gl.SCISSOR_TEST);
    if (!lift) { gl.useProgram(P.load.p); gl.bindFramebuffer(gl.FRAMEBUFFER, LB.f); gl.viewport(0, 0, LANES, 1); look(0, A, P.load.U.paint); look(1, LA, P.load.U.load); gl.uniform4f(P.load.U.was, ...pull.was); gl.uniform4f(P.load.U.edge, x, y, dx, dy); gl.uniform4f(P.load.U.film, ...F); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    if (w > 0 && h > 0) { gl.useProgram(P.stroke.p); gl.bindFramebuffer(gl.FRAMEBUFFER, B.f); gl.viewport(0, 0, B.w, B.h); gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, y0, w, h); look(0, A, P.stroke.U.paint); look(1, LA, P.stroke.U.load); look(2, LB, P.stroke.U.next); gl.uniform4f(P.stroke.U.was, ...pull.was); gl.uniform4f(P.stroke.U.edge, x, y, dx, dy); gl.uniform4f(P.stroke.U.film, ...F); gl.uniform1f(P.stroke.U.all_, lift ? 1 : 0); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.t); gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, x0, y0, x0, y0, w, h); wet = true; }
    if (!lift) { [LA, LB] = [LB, LA]; way += STEP; pull.far += STEP; }
  }
  const pull = { x: 0, y: 0, dx: 1, dy: 0, was: [0, 0, 1, 0], far: 0, on: false };
  function down(x, y) { clean(); pull.x = x; pull.y = y; pull.on = true; pull.far = 0; way = Math.random() * 4000; } // a wiped knife
  function drag(x, y) { // in even steps, turning no faster than a hand turns
    const d = Math.hypot(x - pull.x, y - pull.y), s = STEP * u; if (d < s) return; let n = Math.min(260, Math.floor(d / s)); const gx = (x - pull.x) / d, gy = (y - pull.y) / d; if (!pull.far) { pull.dx = gx; pull.dy = gy; } while (n--) { const k = Math.min(1, s / (18 * u)); pull.was = [pull.x, pull.y, pull.dx, pull.dy]; let ax = lerp(pull.dx, gx, k), ay = lerp(pull.dy, gy, k); const m = Math.hypot(ax, ay) || 1; pull.dx = ax / m; pull.dy = ay / m; pull.x += gx * s; pull.y += gy * s; pass(pull.x, pull.y, pull.dx, pull.dy, false); }
    let a = Math.atan2(pull.dy, pull.dx) + Math.PI / 2; const hand = -0.95; if (Math.cos(a - hand) < (Math.cos(pose.ta - a) > 0 ? -0.25 : 0.25)) a += Math.PI; pose.ta = a; pose.side = Math.sign(-Math.sin(a) * pull.dx + Math.cos(a) * pull.dy) || 1; pose.flip = Math.cos(a) * -pull.dy + Math.sin(a) * pull.dx > 0 ? 1 : -1;
  }
  function raise() { if (!pull.on) return; pull.on = false; pull.far = 1e4; if (!asked) recipe(true); pass(pull.x, pull.y, pull.dx, pull.dy, true); }

  // ---- the recipe: what is on the knife, in small whole parts
  function recipe(last_) {
    const now = performance.now(); if (!last_ && now - read < 130) return; read = now; const f = new Float32Array(LANES * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, LA.f); gl.readPixels(0, 0, LANES, 1, gl.RGBA, gl.FLOAT, f); const s = [0, 0, 0, 0]; for (let i = 0; i < f.length; i++) s[i % 4] += f[i] || 0; const all = s.reduce((a, b) => a + b, 0); if (!(all > 4)) return; tell(s.map((v) => v / all), last_);
  }
  function tell(p, final, wanted) {
    if (!wanted) mine = p;
    const use = p.map((v) => (v < 0.07 ? 0 : v)), t = use.reduce((a, b) => a + b, 0); let best = null; for (let n = 1; n <= 9; n++) { const w = use.map((v) => (v ? Math.max(1, Math.round((v / t) * n)) : 0)), m = w.reduce((a, b) => a + b, 0), e = use.reduce((a, v, i) => a + Math.abs(v / t - w[i] / m), 0) + n * 0.012; if (!best || e < best.e) best = { w, e }; }
    const names = [o.blue, o.yellow, o.red, '#f6f3ea'], c = mixOf(p), hex = `#${c.map((v) => coded(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`, line = best.w.map((n, i) => (n ? `${n} ${wordFor(rgb(names[i]))}` : '')).filter(Boolean), order = [1, 0, 2, 3].filter((i) => best.w[i]);
    const key = best.w.join(); if (key !== told) { told = key; list.replaceChildren(...order.map((i) => { const li = document.createElement('li'), s = document.createElement('span'); li.style.setProperty('--c', names[i]); li.style.setProperty('--n', best.w[i]); s.textContent = `${best.w[i]} ${wordFor(rgb(names[i]))}`; li.append(s); return li; })); }
    const w = wordFor(c); mixKey.style.setProperty('--c', hex); mixKey.dataset.hex = hex; if (!mixKey.dataset.said) { mixKey.firstElementChild.textContent = w[0].toUpperCase() + w.slice(1); mixKey.lastElementChild.textContent = hex; } mixKey.setAttribute('aria-label', `Copy ${w}, ${hex}`);
    o.mixed = hex; if (!wanted) root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { mixed: hex }, own: true } })); if (final) said.textContent = `${line.join(' and ')} make ${w}`;
  }

  const seen = ([r, g, b]) => { const L = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), M = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), S = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b); return [0.2105 * L + 0.7936 * M - 0.0041 * S, 1.978 * L - 2.4286 * M + 0.4506 * S, 0.0259 * L + 0.7828 * M - 0.8087 * S]; };
  function wish(colour) { // somebody asks for a colour: the nearest mixture in at most nine parts
    const goal = seen(rgb(colour)); let best = null; for (let a = 0; a < 10; a++) for (let b = 0; a + b < 10; b++) for (let c = 0; a + b + c < 10; c++) for (let d = 0; a + b + c + d < 10; d++) { const n = a + b + c + d; if (!n) continue; const e = Math.hypot(...seen(mixOf([a, b, c, d])).map((v, i) => v - goal[i])) + n * 0.0008; if (!best || e < best.e) best = { e, p: [a, b, c, d] }; }
    const n = best.p.reduce((a, v) => a + v, 0); tell(best.p.map((v) => v / n), false, true);
  }

  // ---- time
  function draw(rough = 0) { // 0: at rest, four looks per pixel. 1: one look. 2: one look, coarser
    const r = rough > 1 ? 1 : clamp(devicePixelRatio || 1, 1, 2), w = Math.round(bw * r), h = Math.round(bh * r); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.SCISSOR_TEST); gl.viewport(0, 0, w, h); const V = P.view; gl.useProgram(V.p); look(0, A, V.U.paint); if (wet) { gl.generateMipmap(gl.TEXTURE_2D); wet = false; } look(1, LA, V.U.load);
    gl.uniform4f(V.U.size, W, H, w / W, u); gl.uniform4f(V.U.knife, pose.x, pose.y, pose.a, pose.up); gl.uniform4f(V.U.blade, half() + 3 * u, wide(), pose.side, pose.flip); gl.uniform3fv(V.U.K, swallow.flat()); gl.uniform3f(V.U.stone, ...rgb(o.stone).map((v) => v * 0.62)); gl.uniform4f(V.U.S, ...SCATTER); gl.uniform1i(V.U.looks, rough ? 1 : 4); gl.uniform1f(V.U.shine, clamp(o.gloss, 0, 100) / 70); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // the opening: one long pull in the shape of an S. Yellow first, then a bite of blue, then green
  const ROUTE = 420; let track = [];
  function plan() {
    const b = W > H * 1.35, v = 132 * u, l = b ? 0.185 * W : 0.20 * W, r = b ? Math.min(0.60 * W, W - 312 * u) : 0.56 * W, y = (b ? 0.475 : 0.58) * H, t = Math.min(0.15 * H, 0.10 * W, 72 * u);
    return { l, r, t, ys: [y + v, y, y - v], bed: b ? [r + 252 * u, 0.40 * H, -0.60] : [0.42 * W, 0.17 * H, -0.12], pots: b ? [[l, y + v, 1, 88], [r + 199 * u, y + 0.57 * v, 0, 80], [Math.max(r + 372 * u, 0.93 * W), 0.93 * H, 2, 74], [Math.min(r + 325 * u, W - 40 * u), 0.05 * H, 3, 72]] : [[l, y + v, 1, 84], [r + 199 * u, y + 0.57 * v, 0, 78], [0.16 * W, 0.95 * H, 2, 66], [0.86 * W, 0.12 * H, 3, 66]] };
  }
  function lay() {
    const { l, r, t, ys: [y1, y2, y3] } = plan(), m = (l + r) / 2, k = [[l - 108 * u, y1 + 8 * u], [l - 38 * u, y1 + 3 * u], [m - 0.06 * W, y1 + 5 * u], [r, y1 - 2 * u], [r + t, (y1 + y2) / 2], [r - 0.01 * W, y2 - 2 * u], [m, y2 + 4 * u], [l + 0.015 * W, y2], [l - t, (y2 + y3) / 2], [l + 0.01 * W, y3], [m, y3 - 3 * u], [r + Math.min(0.075 * W, 100 * u), y3 + 14 * u]], fine = [];
    for (let i = 0; i < k.length - 1; i++) for (let j = 0; j < 40; j++) { const f = j / 40, g = (n) => k[clamp(n, 0, k.length - 1)]; fine.push([0, 1].map((a) => { const [p0, p1, p2, p3] = [g(i - 1)[a], g(i)[a], g(i + 1)[a], g(i + 2)[a]]; return 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f ** 3); })); } fine.push(k.at(-1));
    let all = 0; const far = fine.map((p, i) => (all += i ? Math.hypot(p[0] - fine[i - 1][0], p[1] - fine[i - 1][1]) : 0)); track = Array.from({ length: ROUTE + 1 }, (_, i) => { const d = (all * i) / ROUTE; let n = far.findIndex((v) => v >= d); if (n < 0) n = far.length - 1; n = Math.max(1, n); const f = (d - far[n - 1]) / (far[n] - far[n - 1] || 1); return [lerp(fine[n - 1][0], fine[n][0], f), lerp(fine[n - 1][1], fine[n][1], f)]; });
  }
  function rest() { const [x, y, a] = plan().bed; pose.tx = x; pose.ty = y; pose.ta = a; pose.tup = 0.06; pose.side = 1; }
  function opening(done) { lay(); pull.dx = 1; pull.dy = 0; down(...track[0]); way = 900; for (let i = 1; i <= ROUTE * done; i++) drag(...track[i]); }
  function frame(now) {
    raf = 0; if (dead) return; const dt = clamp(now - last, 1, 40); last = now; let go = false; pace += (dt - pace) * 0.12; if (pace > 21 && level < 2) { level++; pace = 16; } // slower computers get a simpler picture while something moves
    if (show) { const t = clamp((now - show.t0) / 1350, 0, 1), e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, n = Math.round(e * ROUTE); while (show.i < n) drag(...track[++show.i]); pose.x = pose.tx = pull.x; pose.y = pose.ty = pull.y; pose.up = pose.tup = 0; pose.a = pose.ta; go = true; if (t >= 1) { show = null; raise(); rest(); } }
    else { if (held?.to) { drag(...held.to); pose.tx = pull.on ? pull.x : held.to[0]; pose.ty = pull.on ? pull.y : held.to[1]; recipe(false); }
      const k = 1 - Math.exp(-dt / (held?.press ? 18 : 70)), ka = 1 - Math.exp(-dt / 60); let da = ((pose.ta - pose.a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; pose.x += (pose.tx - pose.x) * k; pose.y += (pose.ty - pose.y) * k; pose.a += da * ka; pose.up += (pose.tup - pose.up) * (1 - Math.exp(-dt / 45)); if (Math.abs(pose.tx - pose.x) + Math.abs(pose.ty - pose.y) > 0.15 || Math.abs(da) > 0.003 || Math.abs(pose.tup - pose.up) > 0.004) go = true; else Object.assign(pose, { x: pose.tx, y: pose.ty, a: pose.ta, up: pose.tup }); }
    draw(go ? level : 0); if (go) later();
  }
  const wake = () => { last = performance.now() - 16; later(); };
  function measure() {
    const q = getComputedStyle(slab); bw = Math.round(parseFloat(q.width) || 0); bh = Math.round(parseFloat(q.height) || 0); const k = Math.min(devicePixelRatio >= 1.5 ? 1.5 : 1, Math.sqrt(2.6e6 / Math.max(1, bw * bh)));
    W = Math.round(bw * k); H = Math.round(bh * k); u = k * clamp(Math.min(bh / 480, bw / (bw > bh * 1.35 ? 720 : 600)), 0.2, 1.9); return bw > 20 && bh > 20;
  }
  function begin(still) {
    if (!gl || !measure()) return; loose(A); loose(B); A = sheet(W, H, true); B = sheet(W, H); fill(); told = ''; begun = true; if (asked) wish(goal); const [x, y, a] = plan().bed;
    if (still || calm()) { show = null; opening(1); raise(); Object.assign(pose, { x, y, a, up: 0.06, tx: x, ty: y, ta: a, tup: 0.06, side: 1 }); draw(); } else { opening(0); const [px, py] = track[0]; Object.assign(pose, { x: px, y: py, tx: px, ty: py, a: -0.9, ta: -0.9, up: 0, tup: 0 }); show = { t0: performance.now() + 160, i: 0 }; draw(); wake(); }
  }

  // ---- hands
  const spot = (e) => { const r = slab.getBoundingClientRect(); return [clamp(((e.clientX - r.left) / (r.width || 1)) * W, 0, W), clamp(H - ((e.clientY - r.top) / (r.height || 1)) * H, 0, H)]; };
  const end = () => { if (show) { while (show.i < ROUTE) drag(...track[++show.i]); show = null; raise(); } };
  on(slab, 'pointerenter', (e) => { if (e.pointerType === 'mouse' && gl) slab.classList.add('has-knife'); });
  on(slab, 'pointermove', (e) => { if (!gl || !begun || show) return; const [x, y] = spot(e); if (held?.press) held.to = [x, y]; else if (e.pointerType === 'mouse') { held = { hover: true }; pose.tx = x; pose.ty = y; pose.tup = 1; } wake(); });
  on(slab, 'pointerdown', (e) => { if (e.button || !gl || !begun) return; end(); asked = false; const [x, y] = spot(e); held = { press: true, to: null }; slab.setPointerCapture?.(e.pointerId); pose.tx = x; pose.ty = y; pose.tup = 0; down(x, y); wake(); });
  const drop = (e) => { if (!held?.press) return; if (held.to) drag(...held.to); raise(); held = null; if (e.pointerType !== 'mouse' || e.type === 'pointercancel') rest(); else pose.tup = 1; wake(); }; on(slab, 'pointerup', drop); on(slab, 'pointercancel', drop);
  on(slab, 'pointerleave', () => { slab.classList.remove('has-knife'); if (held?.press || !begun) return; held = null; rest(); wake(); });
  on(slab, 'keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!d || !gl || !begun) return; e.preventDefault(); end(); asked = false; if (!pull.on) { down(clamp(pose.x, 0, W * 0.9), pose.y); pull.dx = d[0]; pull.dy = d[1]; } const x = clamp(pull.x + d[0] * 34 * u, 0, W), y = clamp(pull.y + d[1] * 34 * u, 0, H); drag(x, y); pose.tx = pull.x; pose.ty = pull.y; pose.tup = 0; recipe(true); wake(); });
  on(slab, 'blur', () => { if (pull.on && !held?.press && !show) { raise(); wake(); } });
  on(mixKey, 'click', () => { navigator.clipboard?.writeText(mixKey.dataset.hex || o.mixed).then(() => { mixKey.dataset.said = '1'; mixKey.lastElementChild.textContent = 'Copied'; said.textContent = `${mixKey.dataset.hex} copied`; clearTimeout(waits); waits = setTimeout(() => { delete mixKey.dataset.said; mixKey.lastElementChild.textContent = mixKey.dataset.hex; }, 1100); }, () => {}); });

  const size = new ResizeObserver(() => { const q = getComputedStyle(slab); if (begun && (Math.round(parseFloat(q.width)) !== bw || Math.round(parseFloat(q.height)) !== bh)) begin(true); }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  colours(); let ready = false; try { ready = setup(); } catch { ready = false; }
  if (ready) { on(canvas, 'webglcontextlost', () => { gl = null; canvas.remove(); root.classList.add('is-flat'); }); size.observe(slab); sight.observe(slab); } else { gl = null; canvas.remove(); root.classList.add('is-flat'); }

  return {
    update(next) {
      const was = o, wished = next.mixed?.toLowerCase(); o = { ...o, ...next, mixed: was.mixed };
      if (['blue', 'yellow', 'red'].some((k) => was[k] !== o[k])) { colours(); told = ''; if (asked) wish(goal); else if (mine) tell(mine); }
      if (wished && wished !== given && wished !== was.mixed.toLowerCase()) { asked = wished !== PLAIN; if (asked) wish(goal = wished); else if (mine) tell(mine); } if (wished) given = wished;
      if (gl && begun) { if (was.knife !== o.knife) begin(true); else wake(); }
    },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); clearTimeout(waits); if (gl) { for (const s of [A, B, LA, LB]) loose(s); gl.deleteBuffer(dabs); for (const k of Object.values(P)) gl.deleteProgram(k.p); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.remove(); slab.classList.remove('has-knife'); root.classList.remove('is-flat'); list.replaceChildren(...first.map((n) => n.cloneNode(true))); mixKey.removeAttribute('style'); mixKey.removeAttribute('aria-label'); delete mixKey.dataset.hex; delete mixKey.dataset.said; },
  };
}
