// Pictures torn by hand and pasted on grey board. Every piece starts as a whole sheet: it lands, and then the edges are
// ripped off it, one after the other. The print splits away before the paper does, so a white core of uneven width stays
// along the tear, with fibres sticking out of it. A piece is baked once into its own texture (paper, print, creases,
// light); after that moving it costs almost nothing. The shadow is the piece's own shape, as deep as paper is thick.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const maker = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const PAD = 12;            // room round a sheet for its fibres
const LAMP = [-0.62, -0.78];
const LAND = 190; const RIP = 200; const GAP = 170;   // ms: a sheet falls, an edge is ripped, the next one starts
const MAXL = 5;

// x, y, w, h in shares of the block, turn in degrees, which sides are torn (l r t b), and a corner torn off as well
const LAYOUTS = {
  usual: [[.25, .72, .54, .60, -6, 'tr'], [.60, .47, .60, .98, 2.4, 'lbr'], [.27, .25, .56, .42, -4, 'rb'], [.22, .70, .40, .54, 5.5, 'tlr'], [.86, .74, .33, .50, -7, 'ltb'], [.80, .13, .26, 0, -31, 'lr']],
  wide: [[.82, .66, .40, .96, 5, 'lt'], [.55, .50, .40, 1.22, 2, 'lr'], [.21, .33, .46, .66, -3.4, 'rb'], [.86, .43, .28, .86, -5, 'lbr'], [.33, .83, .27, .64, 5, 'tlr'], [.69, .13, .16, 0, -33, 'lr']],
  tall: [[.72, .84, .92, .42, 5, 'tl'], [.53, .49, 1.02, .62, 2, 'tbl'], [.45, .14, .98, .28, -4, 'rb'], [.29, .83, .60, .36, 6, 'tr'], [.83, .70, .48, .32, -7, 'ltb'], [.83, .27, .40, 0, -30, 'lr']],
};

const NOISE = `
float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.), f.x), f.y); }
float f3(vec2 p) { return n(p) * .55 + n(p * 2.1 + 5.3) * .3 + n(p * 4.3 + 9.1) * .15; }
vec2 turned(vec2 p) { p = mat2(.79, .61, -.61, .79) * p; return p + vec2(n(p * .9 + 1.7), n(p * .9 + 8.3)) * 1.7; }
float hairs(vec2 p) { return smoothstep(.085, .012, abs(n(turned(p)) - .5)); }            // the lines where smooth noise is one half: thin and curved like fibres
vec2 h2(vec2 p) { return vec2(h(p + 3.7), h(p * 1.3 + 17.1)); }
`;
const FULL_VS = '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const BAKE_FS = `#version 300 es
precision highp float;
uniform vec2 uTex, uHalf, uLamp; uniform float uDpr, uK, uSeed, uKind, uMode, uMono, uFold, uCore; uniform int uN; uniform vec4 uLine[${MAXL}]; uniform vec4 uCrop; uniform vec3 uPaper, uInk; uniform sampler2D uImg, uTxt;
out vec4 o;
${NOISE}
// Paper that was crumpled once and pasted flat: small flat facets that lean a little this way or that, with a sharp crease between them.
float facets(vec2 p, float size, float sd, vec2 lamp) {
  p += (vec2(n(p / (size * .5) + sd), n(p / (size * .5) + sd + 4.)) - .5) * size * .34; vec2 g = p / size, c = floor(g); float a = 9., b = 9.; vec2 id = vec2(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 k = c + vec2(x, y), q = k + h2(k + sd) - g; float d = dot(q, q); if (d < a) { b = a; a = d; id = k; } else if (d < b) b = d; }
  float e = sqrt(b) - sqrt(a); vec2 lean = h2(id + sd * 2.) * 2. - 1.; float ridge = h(id * 3.1 + sd) * 2. - 1.;
  return dot(lean, lamp) * smoothstep(0., .12, e) * .8 + ridge * smoothstep(.045, .0, e) * .9;
}
void main() {
  vec2 p = gl_FragCoord.xy / uDpr - uTex * .5;                                              // px from the middle of the sheet, y down
  float rect = max(abs(p.x) - uHalf.x + (n(vec2(p.y / 30., uSeed)) - .5) * .8, abs(p.y) - uHalf.y + (n(vec2(p.x / 30., uSeed + 4.)) - .5) * .8);
  float dOut = rect, dIn = rect, dRip = -1e5, torn = 0.; vec2 nrm = vec2(0., -1.); bool tape = uKind > 2.5;
  for (int i = 0; i < uN; i++) {
    vec4 L = uLine[i]; float d = dot(p, L.xy) - L.z, s = dot(p, vec2(-L.y, L.x)); float sd = L.w;
    float walk = (n(vec2(s / (74. * uK), sd)) - .5) * 20. * uK + (n(vec2(s / (21. * uK), sd + 3.)) - .5) * 9. * uK + (f3(p / (5.4 * uK) + sd) - .5) * 5.5 * uK;
    if (tape) walk = (abs(fract(s / 4.6 + sd) - .5) - .25) * 4. + (n(vec2(s / 3., sd)) - .5) * 5.;
    float hair = (n(p / 1.5 + sd) - .5) * 2.2;
    float wide = tape ? 0. : uCore * uK * (1.6 + 15. * pow(n(vec2(s / (43. * uK), sd + 7.)), 1.9) + 5. * n(vec2(s / (12. * uK), sd + 9.)) + 2.6 * (f3(p / (3.2 * uK) + sd * 2.) - .4));
    float a = d + walk + hair, b = d + walk + max(wide, 0.);
    if (a > dOut) { dOut = a; nrm = L.xy; torn = 1.; }
    dIn = max(dIn, b); dRip = max(dRip, b);
  }
  // the print
  float bent = facets(p, 118. * uK, uSeed, uLamp) * .62 + facets(p, 47. * uK, uSeed + 5., uLamp) * .38;
  vec2 uv = p / (uHalf * 2.) + .5; vec3 c;
  if (uKind < .5) {
    c = texture(uImg, uCrop.xy + uv * uCrop.zw).rgb;
    if (uMono > .5) { float l = smoothstep(.015, .9, dot(c, vec3(.3, .59, .11))); c = mix(vec3(.082, .073, .068), vec3(.935, .912, .868), l); } else c = c * vec3(1.015, 1., .965) + .012;
  } else if (tape) {
    float weave = .5 + .5 * sin(p.x * 2.2) * sin(p.y * 2.2); c = vec3(.052, .05, .05) + .034 * weave + .05 * smoothstep(.5, .9, n(p / 26. + uSeed));
    c += .10 * smoothstep(.72, 1., 1. - abs(p.y / uHalf.y + .52)) ;
  } else {
    float brush = n(vec2(p.x / 2.6, p.y / 88.) + uSeed) * .5 + n(vec2(p.x / 8., p.y / 170.) + uSeed * 2.) * .5; c = uPaper * (.90 + .13 * brush + .06 * f3(p / 60. + uSeed));
    if (uKind > 1.5) { float t = texture(uTxt, uv).a; float worn = smoothstep(.62, .78, n(turned(p / 2.1))) * smoothstep(.45, .8, n(p / 34. + uSeed)); c = mix(c, uInk, t * (1. - .62 * worn)); }
  }
  c += (h(p * 3.1 + uSeed) - .5) * (tape ? .02 : .045);
  if (uFold > .5) {                                                                          // the poster was folded once each way: the ink cracked along the folds
    vec2 f = p - vec2(uHalf.x * .06, -uHalf.y * .10); vec2 w = abs(f + (vec2(n(vec2(p.y / 7., 1.)), n(vec2(p.x / 7., 2.))) - .5) * 1.6);
    vec2 bite = vec2(n(vec2(p.y / 3.1, 8.)) * .6 + n(vec2(p.y / 17., 3.)) * .7, n(vec2(p.x / 3.1, 6.)) * .6 + n(vec2(p.x / 17., 9.)) * .7);          // it cracked more in some places than in others
    float crack = max(smoothstep(.35 + bite.x * 1.3, .1, w.x) * smoothstep(.66, .9, bite.x), smoothstep(.35 + bite.y * 1.3, .1, w.y) * smoothstep(.66, .9, bite.y));
    c *= 1. + (exp(-w.x / 9.) * -sign(f.x) * uLamp.x + exp(-w.y / 9.) * -sign(f.y) * uLamp.y) * -.15; c = mix(c, vec3(.93, .915, .88), crack * .55);
  }
  c *= 1. + bent * (tape ? .9 : uKind > .5 ? .085 : .105) * (.45 + .9 * n(p / (170. * uK) + uSeed));
  // the white core: rough, sloping down to the board, lit on the side of the lamp
  float face = dot(nrm, uLamp), q = clamp(dIn / max(dIn - dOut, 1.), 0., 1.);
  vec3 core = vec3(.965, .948, .912) * (.86 + .19 * f3(p / 2.1 + uSeed)) * (1. - .10 * hairs(p * .36 + uSeed));
  core *= 1. + face * (.10 + .16 * q); core *= 1. - (face < 0. ? .26 : .10) * smoothstep(2.4 * uK, 0., dIn);
  if (tape) core = c;
  float print = smoothstep(.55, -.55, dIn); vec3 col = mix(core, c, print);
  float a = smoothstep(.75, -.75, dOut); a = max(a, torn * hairs(p * (tape ? .8 : .47) + uSeed * 3.) * smoothstep(5.5 * max(uK, .7), 0., dOut) * step(0., dOut) * .62);
  if (uMode > .5) { col = c; a = smoothstep(.7, -.7, rect); if (uMode > 1.5) a *= smoothstep(-2.6, -1.4, dRip); }   // 1: the whole sheet, 2: only what will be ripped off
  o = vec4(clamp(col, 0., 1.) * a, a);
}`;
const BOARD_FS = `#version 300 es
precision highp float; uniform vec2 uView; uniform float uDpr; uniform vec3 uPaper; out vec4 o;
${NOISE}
void main() {
  vec2 p = vec2(gl_FragCoord.x, gl_FragCoord.y) / uDpr; p.y = uView.y - p.y; float d = dot(uPaper, vec3(.3, .59, .11));
  float f = f3(p / 1.7) * .45 + f3(p / 6.) * .35 + n(p / 90.) * .2; vec3 c = uPaper * (.82 + .33 * f);
  c += (hairs(p * .17 + 2.) * smoothstep(.56, .7, n(p / 13.)) - hairs(p * .21 + 8.) * smoothstep(.58, .72, n(p / 11. + 4.))) * mix(.03, .075, d); c *= 1. - .22 * smoothstep(.86, .93, n(turned(p * .6))) * step(.5, n(p / 9.));
  c *= 1.07 - .34 * smoothstep(.1, 1.25, length((p - uView * vec2(.2, .06)) / uView));
  o = vec4(c, 1.);
}`;
const DRAW_VS = `#version 300 es
in vec2 q; uniform vec2 uView, uAt, uTex, uGrab, uPivot, uFly; uniform float uRot, uZoom, uLift, uShade, uReach, uSpin, uDeep;
out vec2 vUv, vP; out float vZ, vLit;
void main() {
  vec2 p = (q - .5) * uTex; vP = p; vUv = q; vec2 d = p - uGrab; float e = exp(-dot(d, d) / (uReach * uReach) * 2.2);
  float z = uLift * (9. + 44. * e); vec2 g = uLift * 44. * e * -4.4 * d / (uReach * uReach);          // held at one point, the paper hangs from it
  vec2 t = p - uPivot; float cs = cos(uSpin), sn = sin(uSpin); p = uPivot + vec2(t.x * cs - t.y * sn, t.x * sn + t.y * cs);
  p *= uZoom * (1. + z * .0012); float c = cos(uRot), s = sin(uRot); vec2 w = vec2(p.x * c - p.y * s, p.x * s + p.y * c) + uAt + uFly;
  w += uShade > .5 ? vec2(.62, .80) * (uDeep + z * 1.1) : vec2(0., -z * .16); vZ = z;
  vec2 gw = vec2(g.x * c - g.y * s, g.x * s + g.y * c); vLit = clamp(-dot(gw, vec2(-.62, -.78)) * .55, -.3, .3);
  gl_Position = vec4(w.x / uView.x * 2. - 1., 1. - w.y / uView.y * 2., 0., 1.);
}`;
const DRAW_FS = `#version 300 es
precision highp float; in vec2 vUv, vP; in float vZ, vLit; uniform sampler2D uT; uniform float uShade, uDark, uLod, uAlpha; uniform vec4 uClip; uniform int uStrip, uN; uniform vec4 uLine[${MAXL}]; out vec4 o;
void main() {
  if (uStrip >= 0) {
    float s = dot(vP, uClip.xy); if (s < uClip.z || s > uClip.w) discard; float me = dot(vP, uLine[uStrip].xy) - uLine[uStrip].z;
    for (int i = 0; i < uN; i++) if (i != uStrip && dot(vP, uLine[i].xy) - uLine[i].z > me) discard;
  }
  if (uShade > .5) { o = vec4(0., 0., 0., textureLod(uT, vUv, uLod + vZ * .05).a * uDark / (1. + vZ * .022) * uAlpha); return; }
  vec4 c = texture(uT, vUv, -.35); o = vec4(c.rgb * (1. + vLit), c.a) * uAlpha;
}`;

const tint = document.createElement('canvas'); tint.width = tint.height = 1; const tctx = tint.getContext('2d', { willReadFrequently: true });
function rgbOf(text, fallback) { try { tctx.clearRect(0, 0, 1, 1); tctx.fillStyle = fallback; tctx.fillStyle = String(text).trim() || fallback; tctx.fillRect(0, 0, 1, 1); const d = tctx.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; } catch { return [0.5, 0.5, 0.5]; } }
/** The place in a picture that differs most from its rim: that place stays inside the tear. */
function focusOf(img) {
  try {
    const n = 40; const c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data; const rim = [0, 0, 0]; let k = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (i < 3 || j < 3 || i > n - 4 || j > n - 4) { const q = (j * n + i) * 4; rim[0] += d[q]; rim[1] += d[q + 1]; rim[2] += d[q + 2]; k++; }
    let sx = 0; let sy = 0; let s = 0; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = (j * n + i) * 4; const w = Math.hypot(d[q] - rim[0] / k, d[q + 1] - rim[1] / k, d[q + 2] - rim[2] / k) ** 2; sx += w * (i + 0.5); sy += w * (j + 0.5); s += w; }
    return s ? [clamp(sx / s / n, 0.15, 0.85), clamp(sy / s / n, 0.15, 0.85)] : [0.5, 0.5];
  } catch { return [0.5, 0.5]; }
}

export function mount(root, options = {}) {
  let o = { title: 'Handle roughly', print: 'One in colour', edge: 100, seed: 7, ...options }; const P = 'mt-torn-collage';
  const first = root.querySelector(`.${P}__view`); const canvas = first.cloneNode(false); first.replaceWith(canvas); /* a lost context cannot be used again: every mount draws on a fresh canvas */ const imgs = [1, 2, 3].map((i) => root.querySelector(`.${P}__src--${i}`)); const words = root.querySelector(`.${P}__title`); const hands = [...root.querySelectorAll(`.${P}__hand`)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); const savedStyle = hands.map((b) => b.getAttribute('style'));
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  if (!gl) return { update() {}, replay() {}, destroy() { canvas.replaceWith(first); } };
  const lis = []; const on = (t, e, f, opt) => { t.addEventListener(e, f, opt); lis.push(() => t.removeEventListener(e, f, opt)); };

  // ---- programs
  const compile = (vs, fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); gl.deleteShader(x); } gl.bindAttribLocation(p, 0, 'p'); gl.bindAttribLocation(p, 0, 'q'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p) || 'shader'); const u = {}; const k = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < k; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); } return { p, u }; };
  const bakeP = compile(FULL_VS, BAKE_FS); const boardP = compile(FULL_VS, BOARD_FS); const drawP = compile(DRAW_VS, DRAW_FS);
  const triB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, triB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const GRID = 18; const vs = []; const ix = []; for (let j = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++) vs.push(i / GRID, j / GRID); for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) { const a = j * (GRID + 1) + i; ix.push(a, a + 1, a + GRID + 1, a + 1, a + GRID + 2, a + GRID + 1); }
  const gridB = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gridB); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vs), gl.STATIC_DRAW); const gridI = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gridI); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ix), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); const fbo = gl.createFramebuffer();
  const texture = (w, h) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1 + Math.floor(Math.log2(Math.max(w, h))), gl.RGBA8, w, h); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
  const upload = (src) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.generateMipmap(gl.TEXTURE_2D); return t; };
  const blank = upload(new ImageData(new Uint8ClampedArray(4), 1, 1)); let board = null;

  let W = 0; let H = 0; let dpr = 1; let k = 1; let colours = {}; let alive = true; let ready = false; let visible = true; let raf = 0; let last = 0; let clock = 0; let top = 6; const shake = { x: 0, v: 0 };
  const photos = imgs.map(() => null); let held = null; let hover = null;
  const KINDS = [1, 0, 2, 0, 0, 3]; const pieces = KINDS.map((kind, i) => ({ i, kind, img: kind === 0 ? [1, 3, 4].indexOf(i) : -1, z: i, dx: 0, dy: 0, dr: 0, vx: 0, vy: 0, px: 0, py: 0, vr: 0, ox: 0, oy: 0, or: 0, lift: 0, lv: 0, gx: 0, gy: 0, again: 0, t0: -1e9, strips: [], tex: null, sheet: null, off: null, old: null, zoom: 1, zv: 0 }));

  // ---- the plan of the block, and how each sheet will be torn
  function place() {
    const ratio = W / H; const list = LAYOUTS[ratio > 1.95 ? 'wide' : ratio < 0.86 ? 'tall' : 'usual']; k = clamp(Math.sqrt(W * H) / 860, 0.36, 1.5);
    pieces.forEach((p, i) => { const [x, y, w, h, r, torn] = list[i]; p.x = x * W; p.y = y * H; p.w = Math.max(40, w * W); p.h = h ? Math.max(36, h * H) : clamp(58 * k, 20, 70); p.rot = r * Math.PI / 180; p.torn = torn; cut(p); });
  }
  function cut(p) {
    const r = maker(Math.round(o.seed) * 977 + p.i * 131 + p.again * 7919); p.seed = r() * 40 + p.i * 3.7; const hx = p.w / 2; const hy = p.h / 2; p.lines = [];
    for (const s of p.torn) {
      const n = { l: [-1, 0], r: [1, 0], t: [0, -1], b: [0, 1] }[s]; const half = n[0] ? hx : hy; const a = p.kind === 3 ? (r() - 0.5) * 0.2 : (r() - 0.5) * 0.26; const inset = p.kind === 3 ? 7 : half * (0.13 + r() * 0.12); const c = Math.cos(a); const q = Math.sin(a);
      const nx = n[0] * c - n[1] * q; const ny = n[0] * q + n[1] * c; const flip = r() < 0.5 ? 1 : -1; p.lines.push({ nx, ny, off: half - inset, sd: r() * 60 + 2, flip });
    }
    p.core = p.kind === 3 ? 0 : clamp(Number(o.edge), 0, 250) / 100;
    // the middle of what stays
    let cx = 0; let cy = 0; for (const l of p.lines) { const half = Math.abs(l.nx) > 0.7 ? hx : hy; cx -= l.nx * (half - l.off) / 2; cy -= l.ny * (half - l.off) / 2; } p.mx = cx; p.my = cy;
  }

  // ---- baking
  function letters(p) {
    const c = document.createElement('canvas'); const s = dpr; c.width = Math.max(2, Math.round(p.w * s)); c.height = Math.max(2, Math.round(p.h * s)); const x = c.getContext('2d'); const text = String(words.textContent || '').trim().toUpperCase(); if (!text) return c;
    let L = -p.w / 2; let R = p.w / 2; let T = -p.h / 2; let B = p.h / 2; for (const l of p.lines) { const slack = Math.abs(l.nx) > 0.7 ? Math.abs(l.ny) * p.h / 2 : Math.abs(l.nx) * p.w / 2; const e = l.off - slack * 0.72 - 13 * k; if (l.nx > 0.7) R = Math.min(R, e); else if (l.nx < -0.7) L = Math.max(L, -e); else if (l.ny > 0.7) B = Math.min(B, e); else T = Math.max(T, -e); }
    // the board cuts the sheet off as well: the words stay inside the block
    const cs = Math.cos(p.rot); const sn = Math.sin(p.rot); const m = 14 * k; const inside = (u, v) => { const X = p.x + u * cs - v * sn; const Y = p.y + u * sn + v * cs; return X > m && Y > m && X < W - m && Y < H - m; };
    for (let q = 0; q < 60; q++) { let moved = false; if (!inside(L, T) || !inside(L, B)) { if (p.x + L * cs < W / 2 && (p.x + L * cs - B * sn < m || p.x + L * cs - T * sn < m)) { L += 4; moved = true; } } if (!inside(L, T) || !inside(R, T)) { if (p.y + T * cs + L * sn < m || p.y + T * cs + R * sn < m) { T += 4; moved = true; } } if (!moved) break; }
    const pad = 12 * k; L += pad; T += pad * 0.7; R -= pad * 0.4; B -= pad * 0.4; const bw = Math.max(20, R - L); const bh = Math.max(14, B - T); const face = getComputedStyle(root).fontFamily; const font = (z) => `900 ${z}px ${face}`; const list = text.split(/\s+/); const LINE = 0.86; let best = { z: 8, rows: [text] };
    x.font = font(100); const wide = (t) => x.measureText(t).width / 100; const space = wide(' ');
    for (let rows = 1; rows <= Math.min(4, list.length); rows++) { // every way to break the words into this many lines
      const tryBreak = (at, left, acc) => { if (left === 1) { const all = [...acc, list.slice(at).join(' ')]; const w = Math.max(...all.map(wide)); const z = Math.min(bw / w, bh / (LINE * all.length)); if (z > best.z) best = { z, rows: all }; return; } for (let e = at + 1; e <= list.length - left + 1; e++) tryBreak(e, left - 1, [...acc, list.slice(at, e).join(' ')]); }; if (list.length <= 9) tryBreak(0, rows, []); else { const lim = Math.ceil(list.length / rows); const all = []; for (let e = 0; e < list.length; e += lim) all.push(list.slice(e, e + lim).join(' ')); const z = Math.min(bw / Math.max(...all.map(wide)), bh / (LINE * all.length)); if (z > best.z) best = { z, rows: all }; }
    }
    void space; x.setTransform(s, 0, 0, s, c.width / 2, c.height / 2); x.font = font(best.z); x.textBaseline = 'alphabetic'; x.fillStyle = '#000'; const cap = 0.735 * best.z; const step = LINE * best.z; const tall = cap + step * (best.rows.length - 1); const y0 = T + (bh - tall) / 2 + cap; best.rows.forEach((t, i) => x.fillText(t, L, y0 + i * step)); return c;
  }
  function bake(p, mode, txt) {
    const tw = p.w + PAD * 2; const th = p.h + PAD * 2; const w = Math.max(2, Math.round(tw * dpr)); const h = Math.max(2, Math.round(th * dpr)); const t = texture(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND);
    const { u } = bakeP; gl.useProgram(bakeP.p); gl.bindBuffer(gl.ARRAY_BUFFER, triB); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(u.uTex, tw, th); gl.uniform2f(u.uHalf, p.w / 2, p.h / 2); const c = Math.cos(-p.rot); const s = Math.sin(-p.rot); gl.uniform2f(u.uLamp, LAMP[0] * c - LAMP[1] * s, LAMP[0] * s + LAMP[1] * c); gl.uniform1f(u.uDpr, dpr); gl.uniform1f(u.uK, k); gl.uniform1f(u.uSeed, p.seed); gl.uniform1f(u.uKind, p.kind); gl.uniform1f(u.uMode, mode); gl.uniform1f(u.uCore, p.core);
    gl.uniform1f(u.uMono, o.print === 'Black and white' || (o.print === 'One in colour' && p.img > 0) ? 1 : 0); gl.uniform1f(u.uFold, p.i === 1 ? 1 : 0); gl.uniform1i(u.uN, p.lines.length); p.lines.forEach((l, i) => gl.uniform4f(gl.getUniformLocation(bakeP.p, `uLine[${i}]`), l.nx, l.ny, l.off, l.sd));
    const paper = p.kind === 2 ? colours.signal : colours.paper2; gl.uniform3fv(u.uPaper, paper); gl.uniform3fv(u.uInk, colours.ink); const ph = p.img >= 0 ? photos[p.img] : null;
    if (ph) { // cover, with the focal point in the middle of what stays
      const sc = Math.max(p.w / ph.w, p.h / ph.h); const cw = p.w / sc / ph.w; const ch = p.h / sc / ph.h; gl.uniform4f(u.uCrop, clamp(ph.focus[0] - cw * (0.5 + p.mx / p.w), 0, 1 - cw), clamp(ph.focus[1] - ch * (0.5 + p.my / p.h), 0, 1 - ch), cw, ch);
    } else gl.uniform4f(u.uCrop, 0, 0, 1, 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ph ? ph.t : blank); gl.uniform1i(u.uImg, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, txt || blank); gl.uniform1i(u.uTxt, 1); gl.activeTexture(gl.TEXTURE0);
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); return t;
  }
  const drop = (t) => { if (t) gl.deleteTexture(t); };
  function make(p, all) { const txt = p.kind === 2 ? upload(letters(p)) : null; drop(p.tex); p.tex = bake(p, 0, txt); drop(p.sheet); drop(p.off); p.sheet = p.off = null; if (all) { p.sheet = bake(p, 1, txt); p.off = bake(p, 2, txt); } drop(txt); }
  function readColours() {
    const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;visibility:hidden'; root.append(probe); const read = (v, f) => { probe.style.color = v; return rgbOf(getComputedStyle(probe).color, f); };
    const signal = read('var(--signal)', '#ec5a2a'); const lum = signal.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((a, c, i) => a + c * [0.2126, 0.7152, 0.0722][i], 0); colours = { ground: read('var(--ground)', '#b8b4aa'), signal, paper2: read('var(--paper2, #20356f)', '#20356f'), ink: lum > 0.19 ? [0.055, 0.045, 0.04] : [0.965, 0.945, 0.905] }; probe.remove();
  }
  function paintBoard() {
    const w = canvas.width; const h = canvas.height; drop(board); board = texture(w, h); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, board, 0); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.useProgram(boardP.p); gl.bindBuffer(gl.ARRAY_BUFFER, triB); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.uniform2f(boardP.u.uView, W, H); gl.uniform1f(boardP.u.uDpr, dpr); gl.uniform3fv(boardP.u.uPaper, colours.ground); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, board); gl.generateMipmap(gl.TEXTURE_2D);
  }

  // ---- tearing
  function rip(p, at) {
    p.t0 = at; p.strips = p.lines.map((l, i) => { const tx = -l.ny; const ty = l.nx; const reach = Math.hypot(p.w, p.h) / 2 + 20; return { i, tx, ty, a: -reach, b: reach, flip: l.flip, free: false, gone: false, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0, cx: l.nx * (l.off + 14), cy: l.ny * (l.off + 14), start: LAND + 90 + i * GAP }; });
  }
  function tearAgain(p) { if (!ready) return; p.again++; drop(p.old); p.old = p.tex; p.tex = null; cut(p); p.z = ++top; if (calm.matches) { drop(p.old); p.old = null; make(p, false); p.strips = []; p.t0 = -1e9; schedule(); return; } make(p, true); rip(p, clock); schedule(); }

  // ---- drawing
  function sprite(p, tex, x) {
    const { u } = drawP; gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform2f(u.uTex, p.w + PAD * 2, p.h + PAD * 2); gl.uniform2f(u.uAt, p.x + p.dx + p.ox, p.y + p.dy + p.oy + shake.x); gl.uniform1f(u.uRot, p.rot + p.dr + p.or); gl.uniform1f(u.uZoom, x.zoom ?? 1); gl.uniform2f(u.uGrab, p.gx, p.gy); gl.uniform1f(u.uReach, Math.max(p.w, p.h) * 0.62); gl.uniform1f(u.uAlpha, x.alpha ?? 1);
    gl.uniform1i(u.uStrip, x.strip ?? -1); if (x.strip !== undefined) { gl.uniform4f(u.uClip, x.tx, x.ty, x.lo, x.hi); gl.uniform1i(u.uN, p.lines.length); p.lines.forEach((l, i) => gl.uniform4f(gl.getUniformLocation(drawP.p, `uLine[${i}]`), l.nx, l.ny, l.off, l.sd)); }
    gl.uniform2f(u.uPivot, x.px || 0, x.py || 0); gl.uniform1f(u.uSpin, x.spin || 0); gl.uniform2f(u.uFly, x.fx || 0, x.fy || 0); const lift = x.lift ?? p.lift; gl.uniform1f(u.uLift, lift);
    for (const shade of x.bare ? [0] : [1, 0]) { gl.uniform1f(u.uShade, shade); gl.uniform1f(u.uDeep, (p.kind === 3 ? 1.1 : 1.9) * Math.max(0.7, k)); gl.uniform1f(u.uDark, p.kind === 3 ? 0.42 : 0.6); gl.uniform1f(u.uLod, Math.log2(2.6 * dpr * Math.max(0.7, k))); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); }
  }
  function draw() {
    gl.viewport(0, 0, canvas.width, canvas.height); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(drawP.p); const { u } = drawP; gl.bindBuffer(gl.ARRAY_BUFFER, gridB); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.uniform2f(u.uView, W, H); gl.activeTexture(gl.TEXTURE0); gl.uniform1i(u.uT, 0);
    // the board
    gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, board); gl.uniform2f(u.uTex, W + 8, -(H + 8)); gl.uniform2f(u.uAt, W / 2, H / 2 + shake.x); for (const q of ['uRot', 'uLift', 'uShade', 'uSpin', 'uDeep']) gl.uniform1f(u[q], 0); gl.uniform1f(u.uZoom, 1); gl.uniform1f(u.uAlpha, 1); gl.uniform1f(u.uReach, 1); gl.uniform2f(u.uGrab, 0, 0); gl.uniform2f(u.uPivot, 0, 0); gl.uniform2f(u.uFly, 0, 0); gl.uniform1i(u.uStrip, -1); gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0); gl.enable(gl.BLEND);
    for (const p of [...pieces].sort((a, b) => a.z - b.z)) {
      const t = clock - p.t0; const ripping = p.strips.length > 0;
      if (t < LAND && ripping) { if (p.old) sprite(p, p.old, {}); if (t < 0) continue; const f = (t / LAND) ** 1.7; const far = 1 - f; const ax = p.x - W / 2; const ay = p.y - H * 0.42; const al = Math.hypot(ax, ay) || 1; const way = Math.hypot(p.w, p.h) * 0.62 * far; sprite(p, p.sheet, { zoom: mix(1.36, 1, f), lift: mix(2.4, 0, f), fx: ax / al * way, fy: ay / al * way }); continue; }   // thrown in from outside, never faded in
      if (ripping && t < p.strips[0].start) { sprite(p, p.sheet, { zoom: p.zoom }); continue; }
      sprite(p, p.tex, { zoom: p.zoom });
      if (!ripping) continue;
      for (const s of p.strips) { // what is still on, or on its way down
        if (s.gone) continue; const l = p.lines[s.i]; const q = clamp((t - s.start) / RIP, 0, 1); const base = { strip: s.i, tx: s.tx, ty: s.ty, zoom: p.zoom };
        if (q <= 0) { sprite(p, p.off, { ...base, lo: -1e5, hi: 1e5, bare: true }); continue; }
        if (!s.free) { const e = q * q * (3 - 2 * q); const f = s.flip > 0 ? mix(s.a, s.b, e) : mix(s.b, s.a, e); const px = l.nx * l.off + s.tx * f; const py = l.ny * l.off + s.ty * f; const spin = s.flip * 0.30 * Math.sqrt(q); sprite(p, p.off, { ...base, lo: s.flip > 0 ? f : -1e5, hi: s.flip > 0 ? 1e5 : f, bare: true }); sprite(p, p.off, { ...base, lo: s.flip > 0 ? -1e5 : f, hi: s.flip > 0 ? f : 1e5, px, py, spin, lift: 0.5 * q }); s.px = px; s.py = py; s.spin = spin; } else sprite(p, p.off, { ...base, lo: -1e5, hi: 1e5, px: s.px, py: s.py, spin: s.spin + s.r, fx: s.x, fy: s.y, lift: 0.9 });
      }
    }
  }

  // ---- hands: the buttons lie where the pieces lie
  function follow() { for (const p of pieces) { const b = hands[p.i]; if (!b) continue; const w = p.w * 0.86; const h = p.h * 0.86; b.style.width = `${w.toFixed(1)}px`; b.style.height = `${h.toFixed(1)}px`; b.style.transform = `translate(${(p.x + p.dx + p.ox - w / 2 + p.mx).toFixed(1)}px,${(p.y + p.dy + p.oy - h / 2 + p.my).toFixed(1)}px) rotate(${(p.rot + p.dr + p.or).toFixed(4)}rad)`; } }
  function local(p, x, y) { const r = -(p.rot + p.dr + p.or); const X = x - p.x - p.dx - p.ox; const Y = y - p.y - p.dy - p.oy; return [X * Math.cos(r) - Y * Math.sin(r), X * Math.sin(r) + Y * Math.cos(r)]; }
  function under(x, y) { for (const p of [...pieces].sort((a, b) => b.z - a.z)) { const [u, v] = local(p, x, y); if (Math.abs(u) > p.w / 2 || Math.abs(v) > p.h / 2) continue; if (p.lines.every((l) => u * l.nx + v * l.ny - l.off < 2)) return p; } return null; }

  // ---- movement: the hand pulls the paper, the paper hangs from the hand and lands with a slap
  function step(dt) {
    let busy = false; const now = clock;
    for (const p of pieces) {
      const want = held === p ? 1 : hover === p && !held && !calm.matches ? 0.15 : 0; p.lv += (420 * (want - p.lift) - 2 * (want < p.lift ? 0.9 : 0.72) * Math.sqrt(420) * p.lv) * dt; p.lift = Math.max(0, p.lift + p.lv * dt);
      if (held === p) { const ax = 900 * (p.tx - p.dx) - 2 * 0.86 * 30 * p.vx; const ay = 900 * (p.ty - p.dy) - 2 * 0.86 * 30 * p.vy; p.vx += ax * dt; p.vy += ay * dt; p.dx += p.vx * dt; p.dy += p.vy * dt; const turn = clamp((p.gx * p.vy - p.gy * p.vx) * -2.2e-6 + p.vx * 6e-5, -0.2, 0.2); p.vr += (260 * (turn - p.or) - 2 * 0.6 * 16 * p.vr) * dt; p.or += p.vr * dt; busy = true; }
      else { p.vx *= Math.exp(-dt * 14); p.vy *= Math.exp(-dt * 14); p.dx += p.vx * dt; p.dy += p.vy * dt; }
      if (Math.abs(want - p.lift) > 0.003 || Math.abs(p.lv) > 0.01 || Math.abs(p.vx) + Math.abs(p.vy) > 2) busy = true; else { p.lift = want; p.lv = p.vx = p.vy = 0; }
      p.zv += (900 * (1 - p.zoom) - 2 * 0.42 * 30 * p.zv) * dt; p.zoom += p.zv * dt; if (Math.abs(1 - p.zoom) > 0.0004 || Math.abs(p.zv) > 0.01) busy = true; else { p.zoom = 1; p.zv = 0; }
      if (p.strips.length) {
        busy = true; const t = now - p.t0; if (!p.hit && t >= LAND) { p.hit = true; shake.v += 70 * clamp(p.w * p.h / (W * H) * 4, 0.3, 1); p.zoom = 1.012; drop(p.old); p.old = null; }
        for (const s of p.strips) { if (s.gone) continue; if (!s.free && t >= s.start + RIP) { s.free = true; const l = p.lines[s.i]; const c = Math.cos(p.rot); const q = Math.sin(p.rot); const nx = l.nx * c - l.ny * q; const ny = l.nx * q + l.ny * c; s.vx = nx * 420 * k; s.vy = ny * 260 * k - 160 * k; s.vr = s.flip * (1.8 + (p.seed % 1) * 2.4); } if (s.free) { s.vy += 3000 * Math.max(0.6, k) * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.vr * dt; if (p.y + s.y - Math.max(p.w, p.h) * 0.75 > H) s.gone = true; } }
        if (t > LAND && p.strips.every((s) => s.gone)) { p.strips = []; p.hit = false; drop(p.sheet); drop(p.off); p.sheet = p.off = null; }
      }
    }
    shake.v += (-1500 * shake.x - 30 * shake.v) * dt; shake.x += shake.v * dt; if (Math.abs(shake.x) > 0.02 || Math.abs(shake.v) > 0.5) busy = true; else { shake.x = 0; shake.v = 0; }
    return busy;
  }
  function schedule() { if (alive && !raf && visible && ready) raf = requestAnimationFrame(tick); }
  function tick(t) { raf = 0; if (!alive || !ready) return; const dt = last ? clamp((t - last) / 1000, 0, 0.05) : 1 / 60; last = t; const n = Math.max(1, Math.ceil(dt / 0.004)); let busy = false; for (let i = 0; i < n; i++) { clock += dt / n * 1000; busy = step(dt / n) || busy; } draw(); follow(); if (busy) schedule(); else last = 0; }

  // ---- setting up
  function settle(p) { p.vx = p.vy = p.vr = 0; p.lift = p.lv = 0; }
  function build(intro) {
    if (!W || !H) return; readColours(); dpr = Math.min(2, window.devicePixelRatio || 1); canvas.width = Math.max(2, Math.round(W * dpr)); canvas.height = Math.max(2, Math.round(H * dpr)); place(); paintBoard(); const play = intro && !calm.matches;
    pieces.forEach((p, i) => { p.strips = []; p.hit = false; drop(p.old); p.old = null; p.t0 = -1e9; make(p, play); settle(p); p.zoom = 1; if (play) rip(p, clock + 60 + i * 210); }); ready = true; root.setAttribute('data-live', ''); follow(); draw(); schedule();
  }
  function takePhotos() { let n = 0; imgs.forEach((im, i) => { if (!im?.complete || !im.naturalWidth) return; const key = im.currentSrc || im.src; if (photos[i]?.key === key) { n++; return; } try { drop(photos[i]?.t); photos[i] = { key, t: upload(im), w: im.naturalWidth, h: im.naturalHeight, focus: focusOf(im) }; n++; } catch { photos[i] = null; } }); return n; }
  let begun = false;
  function begin() { if (!alive) return; W = root.offsetWidth; H = root.offsetHeight; if (!W || !H || begun) return; begun = true; takePhotos(); build(true); }
  imgs.forEach((im, i) => im && on(im, 'load', () => { if (!begun) { if (imgs.every((x) => !x || x.complete)) begin(); return; } takePhotos(); const p = pieces.find((q) => q.img === i); if (p && ready) { make(p, p.strips.length > 0); schedule(); } }));
  imgs.forEach((im) => im && on(im, 'error', () => { if (!begun && imgs.every((x) => !x || x.complete)) begin(); }));
  const ro = new ResizeObserver(() => { const w = root.offsetWidth; const h = root.offsetHeight; if (!w || !h || (w === W && h === H)) return; if (!begun) { if (imgs.every((x) => !x || x.complete)) begin(); return; } const fx = w / W; const fy = h / H; W = w; H = h; for (const p of pieces) { p.dx *= fx; p.dy *= fy; } build(false); }); ro.observe(root);
  const io = new IntersectionObserver((e) => { visible = e[e.length - 1].isIntersecting; if (visible) schedule(); }); io.observe(root);
  const face = () => { if (!alive || !ready) return; const p = pieces[2]; make(p, p.strips.length > 0); schedule(); }; document.fonts?.load?.('900 60px "Big Shoulders Stencil"', 'ABC').then(face).catch(() => {});
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); ready = false; root.removeAttribute('data-live'); });

  // ---- pointer and keys
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * W / (r.width || 1), (e.clientY - r.top) * H / (r.height || 1)]; };
  let start = null;
  on(canvas, 'pointerdown', (e) => { if (e.button) return; const [x, y] = spot(e); const p = under(x, y); if (!p || p.strips.length) return; start = { x, y, dx: p.dx, dy: p.dy, moved: false, id: e.pointerId, p }; const [u, v] = local(p, x, y); p.gx = u; p.gy = v; try { canvas.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ } });
  on(canvas, 'pointermove', (e) => {
    const [x, y] = spot(e);
    if (start && start.id === e.pointerId) { if (!start.moved && Math.hypot(x - start.x, y - start.y) > 5) { start.moved = true; held = start.p; held.z = ++top; held.vx = held.vy = 0; canvas.classList.add('is-held'); } if (start.moved) { held.tx = clamp(start.dx + x - start.x, -held.x - held.w * 0.2, W - held.x + held.w * 0.2); held.ty = clamp(start.dy + y - start.y, -held.y - held.h * 0.2, H - held.y + held.h * 0.2); schedule(); } return; }
    if (e.pointerType !== 'mouse') return; const p = under(x, y); canvas.classList.toggle('is-over', Boolean(p)); if (p && !p.strips.length) { const [u, v] = local(p, x, y); const s = hover === p ? 0.4 : 1; p.gx = mix(p.gx, u, s); p.gy = mix(p.gy, v, s); } if ((p !== hover || p) && !calm.matches) { hover = p; schedule(); }
  });
  function release(e, click) { if (!start || (e && start.id !== e.pointerId)) return; const s = start; start = null; canvas.classList.remove('is-held'); if (s.moved && held) { const p = held; held = null; p.dr += p.or; p.or = 0; p.vr = 0; p.zoom = 1.03; p.zv = -1.1; shake.v += 34; schedule(); } else if (click) tearAgain(s.p); }
  on(canvas, 'pointerup', (e) => release(e, true)); on(canvas, 'pointercancel', (e) => release(e, false)); on(canvas, 'pointerleave', () => { if (!start) { hover = null; canvas.classList.remove('is-over'); schedule(); } });
  hands.forEach((b, i) => { on(b, 'click', () => tearAgain(pieces[i])); on(b, 'keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d) return; e.preventDefault(); const p = pieces[i]; const q = e.shiftKey ? 64 : 16; p.z = Math.max(p.z, top) === p.z ? p.z : ++top; p.dx = clamp(p.dx + d[0] * q, -p.x, W - p.x); p.dy = clamp(p.dy + d[1] * q, -p.y, H - p.y); p.zoom = 1.015; schedule(); }); on(b, 'focus', () => { pieces[i].z = ++top; schedule(); }); });

  if (imgs.every((x) => !x || x.complete)) begin(); else setTimeout(() => { if (alive && !begun) begin(); }, 2500);
  return {
    update(next) { const before = o; o = { ...o, ...next }; if (!ready) return; const seeds = before.seed !== o.seed || before.edge !== o.edge; takePhotos(); build(false); if (seeds) schedule(); },
    replay() { if (!ready) return; pieces.forEach((p) => { p.dx = p.dy = p.dr = p.or = 0; p.z = p.i; }); top = 6; build(true); },
    destroy() {
      alive = false; ready = false; cancelAnimationFrame(raf); raf = 0; ro.disconnect(); io.disconnect(); lis.forEach((f) => f()); lis.length = 0; root.removeAttribute('data-live'); canvas.classList.remove('is-over', 'is-held'); hands.forEach((b, i) => { if (savedStyle[i] == null) b.removeAttribute('style'); else b.setAttribute('style', savedStyle[i]); });
      for (const p of pieces) { for (const t of [p.tex, p.sheet, p.off, p.old]) drop(t); p.tex = p.sheet = p.off = p.old = null; } photos.forEach((p) => drop(p?.t)); drop(board); drop(blank); gl.deleteFramebuffer(fbo); for (const b of [triB, gridB, gridI]) gl.deleteBuffer(b); for (const p of [bakeP, boardP, drawP]) gl.deleteProgram(p.p); gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.replaceWith(first);
    },
  };
}
