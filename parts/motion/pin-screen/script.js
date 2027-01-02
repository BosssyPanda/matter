/** Runs a loading screen: draw(share, seconds, step) shows how far it is, end(seconds, step) opens the page and returns true when it is open.
 *  On a real page tell it the truth: root.dispatchEvent(new CustomEvent('mt-load', { detail: .4 })), and 1 when all is there. Until then it counts by itself as a sample. */
function loading(root, o, draw, end) {
  const c = '.mt-pin-screen__', say = root.querySelector(`${c}say`), page = root.querySelector(`${c}page`), stop = new AbortController(), still = matchMedia('(prefers-reduced-motion: reduce)'); let beat = 0, last = 0, t = 0, p = 0, want = 0, own = false, phase = 2, out = 0, near = true, told = -1, wait = 0;
  const open = () => { phase = 2; page.inert = false; say.setAttribute('aria-valuenow', 100); root.removeAttribute('data-load'); root.dispatchEvent(new CustomEvent('mt-open', { bubbles: true })); };
  const tell = () => { const n = Math.round(p * 10) * 10; if (n !== told) { told = n; say.setAttribute('aria-valuenow', n); } };
  const tick = (ms) => { beat = 0; const dt = Math.min(.05, Math.max(0, ms - last) / 1000 || .016); last = ms; t += dt; if (phase === 0) { if (!own) want = Math.min(1, want + dt / o().seconds * (.55 + .9 * (.5 + .5 * Math.sin(t * 2.3 + 1)) ** 1.4 * 1.15)); p += (want - p) * (1 - Math.exp(-dt * 9)); if (want >= 1 && p > .997) { p = 1; phase = 1; out = 0; } draw(p, t, dt); tell(); } else if (phase === 1) { out += dt; if (end(out, dt, t)) open(); } if (phase < 2 && near) beat = requestAnimationFrame(tick); };
  const wake = () => { if (!beat && phase < 2) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  const start = () => { clearTimeout(wait); cancelAnimationFrame(beat); beat = 0; t = 0; p = 0; want = 0; phase = 0; told = -1; page.inert = true; root.setAttribute('data-load', ''); if (still.matches) { p = .64; draw(p, 1, 0); tell(); wait = setTimeout(() => { end(99, 0, 1); open(); }, 700); } else { draw(0, 0, 0); wake(); } };
  root.addEventListener('mt-load', (e) => { own = true; want = Math.max(0, Math.min(1, Number(e.detail) || 0)); if (phase === 2 && want < 1) { start(); } wake(); }, { signal: stop.signal }); root.querySelector(`${c}again`).addEventListener('click', () => { own = false; start(); }, { signal: stop.signal });
  const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); }), size = new ResizeObserver(() => { if (phase < 2 && !beat) draw(p, t, 0); }); eye.observe(root); size.observe(root); document.fonts.ready.then(() => { if (!stop.signal.aborted) start(); });
  return { start, destroy() { stop.abort(); clearTimeout(wait); cancelAnimationFrame(beat); eye.disconnect(); size.disconnect(); page.inert = false; root.removeAttribute('data-load'); phase = 2; } };
}
/** A canvas as sharp as the screen, drawn in page pixels. */
const sheet = (cv) => { const p = Math.min(2, devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight, g = cv.getContext('2d'); if (cv.width !== Math.round(w * p) || cv.height !== Math.round(h * p)) { cv.width = Math.round(w * p); cv.height = Math.round(h * p); } g.setTransform(p, 0, 0, p, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h, p }; };
const rnd = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, cut = (t) => Math.max(0, Math.min(1, t)), ease = (t) => (t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

export function mount(root, options = {}) {
  let o = { seconds: 4.5, word: 'Ready', pins: 16000, relief: 70, lamp: '#ffb26b', ...options };
  const c = '.mt-pin-screen__', say = root.querySelector(`${c}say`), host = root.querySelector(`${c}over`), still = matchMedia('(prefers-reduced-motion: reduce)');
  const cv = document.createElement('canvas'); cv.className = host.className; cv.setAttribute('aria-hidden', 'true'); host.replaceWith(cv);
  const gcv = document.createElement('canvas'), gx = gcv.getContext('2d', { willReadFrequently: true }), stop = new AbortController();
  const RMAX = 6.2, ROW = Math.sqrt(3) / 2, FV = 24 * Math.PI / 180, ES = 45 * Math.PI / 180, ZM = 8.5, D90 = .8, TW = 256, FLAT = .3, FAM = '"BBH Bartle", sans-serif';
  const WIN = [.659, .552, .723], CLOTH = [.102, .0065, .0091];
  const lin = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()), n = m ? parseInt(m[1], 16) : 0xffb26b; return [n >> 16 & 255, n >> 8 & 255, n & 255].map((v) => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4)); };
  const hz = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mix = (a, b, t) => a + (b - a) * t;

  /* ---------- shaders ---------- */
  const PIN_VS = `#version 300 es
precision highp float; precision highp int;
layout(location=0) in vec4 aM;
layout(location=1) in vec4 aI;
uniform mat4 uVP; uniform sampler2D uH; uniform float uTW; uniform vec3 uCam; uniform vec3 uF;
out vec3 vW; out vec3 vN; out float vK; out float vS; out float vZ;
float hs(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  int id = gl_InstanceID; int tw = int(uTW);
  float h = texelFetch(uH, ivec2(id % tw, id / tw), 0).r;
  float sd = aI.z;
  vec2 lean = (vec2(hs(sd * 1.7), hs(sd * 3.1)) - .5) * .02;
  if (hs(sd * 7.7) > .984) lean = lean * 9. + vec2(.014, -.02);
  vec3 p; vec3 n;
  if (aM.w < .5) { p = vec3(aM.xy * .2, aM.z * h); n = vec3(aM.xy, 0.); }
  else { p = vec3(aM.xy * .31, h + aM.z * .248); n = normalize(vec3(aM.xy, aM.z / .8)); }
  p.xy += aI.xy + lean * p.z;
  vW = p; vN = n; vK = aM.w; vS = sd; vZ = dot(p - uCam, uF);
  gl_Position = uVP * vec4(p, 1.);
}`;
  const DEPTH_FS = `#version 300 es
precision lowp float;
void main() { }`;
  const COMMON = `#version 300 es
precision highp float; precision highp sampler2D; precision highp sampler2DShadow;
uniform vec3 uCam, uL, uWd, uLamp, uWin;
uniform mat4 uLVP, uWVP;
uniform vec3 uLx, uWx;
uniform sampler2DShadow uSL, uSW; uniform sampler2D uDL;
uniform float uExp, uBoard, uLampK, uFoc, uA;
layout(location=0) out vec4 oC; layout(location=1) out vec4 oD;
const vec2 PD[12] = vec2[12](vec2(-.326,-.406), vec2(-.840,-.074), vec2(-.696,.457), vec2(-.203,.621), vec2(.962,-.195), vec2(.473,-.480), vec2(.519,.767), vec2(.185,-.893), vec2(.507,.064), vec2(.896,.412), vec2(-.322,-.933), vec2(-.792,-.598));
float hsh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float shL(vec3 P, vec3 N) {
  float nl = clamp(dot(N, uL), 0., 1.);
  vec4 q = uLVP * vec4(P + N * (.02 + .07 * (1. - nl)), 1.); vec3 c = q.xyz * .5 + .5;
  float ang = hsh(gl_FragCoord.xy) * 6.2832, ca = cos(ang), sa = sin(ang); mat2 rot = mat2(ca, sa, -sa, ca);
  float bias = .06 / uLx.z, sum = 0., cnt = 0.;
  for (int i = 0; i < 6; i++) { vec2 o = rot * PD[i] * 3.2; float d = texture(uDL, c.xy + o * uLx.xy).r; if (d < c.z - bias) { sum += d; cnt += 1.; } }
  if (cnt < .5) return 1.;
  float pen = clamp((c.z - sum / cnt) * uLx.z * .08, .12, 2.8);
  float s = 0.;
  for (int i = 0; i < 8; i++) { vec2 o = rot * PD[i] * pen; s += texture(uSL, vec3(c.xy + o * uLx.xy, c.z - bias)); }
  return s / 8.;
}
float shW(vec3 P, vec3 N) {
  vec4 q = uWVP * vec4(P + N * .05, 1.); vec3 c = q.xyz * .5 + .5;
  float ang = hsh(gl_FragCoord.yx) * 6.2832, ca = cos(ang), sa = sin(ang); mat2 rot = mat2(ca, sa, -sa, ca);
  float bias = .09 / uWx.z, s = 0.;
  for (int i = 0; i < 6; i++) { vec2 o = rot * PD[i] * 2.3; s += texture(uSW, vec3(c.xy + o * uWx.xy, c.z - bias)); }
  return s / 6.;
}
vec3 grade(vec3 col) { col = 1. - exp(-col * uExp); return pow(col, vec3(1. / 2.2)); }
float coc(float z) { return clamp(uA * abs(1. - uFoc / z), 0., 16.) / 16.; }`;
  const PIN_FS = `${COMMON}
in vec3 vW; in vec3 vN; in float vK; in float vS; in float vZ;
void main() {
  vec3 N = normalize(vN), V = normalize(uCam - vW), R = reflect(-V, N);
  float sd = vS, h1 = fract(sd * 91.7), h2 = fract(sd * 37.3), h3 = fract(sd * 13.1);
  bool head = vK > .5;
  float rough = head ? .20 + .10 * h2 : .30 + .14 * h2;
  vec3 steel = vec3(.64, .655, .68) * (.78 + .34 * h1);
  if (h3 > .955) steel *= .5;
  float sl = shL(vW, N), sw = shW(vW, N);
  float lampI = uLampK * (1.25 - .7 * smoothstep(-1., 1., dot(vW.xy, vec2(.8, .6)) / uBoard));
  vec3 lampC = uLamp * lampI * sl, winC = uWin * sw;
  float ns = mix(10., 500., pow(1. - rough, 3.));
  float rl = max(dot(R, uL), 0.);
  float spL = pow(rl, ns) * (3. + ns * .04) + pow(rl, 12.) * .22;
  vec3 wx = normalize(cross(vec3(0., 0., 1.), uWd)), wy = cross(uWd, wx);
  float rz = dot(R, uWd), win = 0.;
  if (rz > .08) {
    vec2 t = vec2(dot(R, wx), dot(R, wy)) / rz; float sf = .03 + rough * .6;
    float m = (1. - smoothstep(.62 - sf, .62 + sf, abs(t.x))) * (1. - smoothstep(.92 - sf, .92 + sf, abs(t.y - .1)));
    float bars = smoothstep(.02, .02 + sf, abs(t.x)) * smoothstep(.02, .02 + sf, abs(t.y - .12));
    win = m * mix(1., bars, .85);
  }
  float fr = pow(1. - max(dot(N, V), 0.), 5.);
  vec3 F = mix(steel, vec3(1.), fr * .6);
  vec3 col = F * (lampC * spL + winC * win * 1.7 + lampC * pow(rl, 4.) * .32 + winC * pow(max(dot(R, uWd), 0.), 4.) * .5);
  col += steel * .12 * (lampC * max(dot(N, uL), 0.) + winC * max(dot(N, uWd), 0.) * .7);
  col += F * mix(vec3(.015, .014, .016), vec3(.2, .21, .24), smoothstep(-.05, .85, R.z)) * (.3 + .7 * sw) * (head ? 1. : .5);
  col += steel * (.010 + .02 * (.5 + .5 * N.z));
  if (!head) col *= .25 + .75 * smoothstep(0., 3., vW.z);
  oC = vec4(grade(col), 1.); oD = vec4(coc(vZ), 0., 0., 1.);
}`;
  const CLOTH_VS = `#version 300 es
precision highp float;
uniform mat4 uVP; uniform vec3 uCam; uniform vec3 uF; out vec2 vP; out float vZ;
void main() { vec2 q = vec2(gl_VertexID == 1 || gl_VertexID == 3 ? 1. : -1., gl_VertexID >= 2 ? 1. : -1.) * 900.; vP = q; vec3 p = vec3(q, 0.); vZ = dot(p - uCam, uF); gl_Position = uVP * vec4(p, 1.); }`;
  const CLOTH_FS = `${COMMON}
uniform vec3 uCloth; in vec2 vP; in float vZ;
void main() {
  vec3 P = vec3(vP, 0.), N = vec3(0., 0., 1.);
  float r0 = floor(P.y / .8660254 + .5), best = 9.;
  for (int j = -1; j <= 1; j++) { float r = r0 + float(j), off = mod(r, 2.) * .5, k = floor(P.x - off + .5); best = min(best, length(vec2(P.x - (k + off), P.y - r * .8660254))); }
  float ao = smoothstep(.3, .6, best) * .75 + .25;
  float sl = shL(P, N), sw = shW(P, N);
  float lampI = uLampK * (1.25 - .7 * smoothstep(-1., 1., dot(P.xy, vec2(.8, .6)) / uBoard));
  float weave = .88 + .12 * sin(P.x * 40.) * sin(P.y * 40.);
  vec3 col = uCloth * weave * (uLamp * lampI * sl * max(uL.z, 0.) * 1.6 + uWin * sw * max(uWd.z, 0.) * 1.1 + .5) * ao;
  oC = vec4(grade(col), 1.); oD = vec4(coc(vZ), 0., 0., 1.);
}`;
  const COMP_FS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D uC, uD; uniform vec2 uRes, uOut; uniform float uSplit, uSS, uFrame, uDpr;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uOut, s = uv; float ok = 1.;
  if (uSplit > 0.) { float off = uSplit * .5; if (uv.y > .5) { s.y = uv.y - off; ok = step(.5, s.y); } else { s.y = uv.y + off; ok = step(s.y, .5); } }
  float rot = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2832;
  float c0 = texture(uD, s).r * 16.;
  float R = max(c0, .9 * uSS);
  vec3 acc = texture(uC, s).rgb; float ws = 1.;
  for (int i = 0; i < 18; i++) {
    float fi = float(i) + .5, r = sqrt(fi / 18.) * R, a = fi * 2.39996 + rot;
    vec2 q = s + vec2(cos(a), sin(a)) * r / uRes;
    float ct = texture(uD, q).r * 16.;
    float w = clamp(ct - r + 1., 0., 1.);
    acc += texture(uC, q).rgb * w; ws += w;
  }
  vec3 col = acc / ws;
  vec2 p = s * uOut; float fw = uFrame * uDpr;
  float d = min(min(p.x, uOut.x - p.x), min(p.y, uOut.y - p.y));
  vec3 fc = vec3(.035, .031, .029);
  if (d < fw) { col = fc; }
  else if (d < fw + 1.6 * uDpr) { bool warm = min(p.x, p.y) < min(uOut.x - p.x, uOut.y - p.y); col = warm ? vec3(.36, .27, .19) : vec3(.27, .31, .35); }
  o = vec4(col * ok, ok);
}`;

  /* ---------- the board ---------- */
  let gl = cv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance' }), dead = !gl, W = 0, H = 0, built = false, N = 0, gw = 0, gh = 0, gs = 1, frameW = 12, dpr = 1, ss = 1, bw = 0, bh = 0;
  let rowsA = [], dist = 100, tv = 0, th = 0, reliefH = 5, extent = 1, yLo = -1, yHi = 1;
  let X, Y, SD, REST, RZ, PX, PY, PR, MASK, TGT, NXT, REL, HH, VV, PA, HB, DLY;
  let tipK = 0, clock = 0, shown = null, shownN = 0, lastChange = 0, stage = 0, split = 0, camNow = { e: ES, d: 100 }, finished = true, visible = false, hand = null, stampAt = null, changes = 0, moving = false, camDirty = true;
  const P = {}; let vao, vaoS, ivb, htex, depthL, depthW, fboL, fboW, mainFbo, texC, texD, rbo, smpCmp, smpRaw, cmpRect = [0, 0];
  const SL = 2048, SWN = 1024;
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = (vs, fs) => { const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; p.u = (n) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))); return p; };
  const mat = (r) => new Float32Array([r[0][0], r[1][0], r[2][0], r[3][0], r[0][1], r[1][1], r[2][1], r[3][1], r[0][2], r[1][2], r[2][2], r[3][2], r[0][3], r[1][3], r[2][3], r[3][3]]);
  const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
  const UL = unit([-.8, -.38, .42]), UW = unit([.55, .62, .56]);

  function camera(e, d) {
    const se = Math.sin(e), ce = Math.cos(e), C = [0, -d * ce, d * se], f = [0, ce, -se], u = [0, se, ce], A = (1200 + 1) / (1200 - 1), B = -2 * 1200 / (1200 - 1);
    return { C, f, u, e, d, vp: mat([[1 / th, 0, 0, 0], [0, u[1] / tv, u[2] / tv, -dot3(C, u) / tv], [0, A * f[1], A * f[2], -A * dot3(C, f) + B], [0, f[1], f[2], -dot3(C, f)]]) };
  }
  const project = (cm, x, y, z) => { const zc = cm.d + y * Math.cos(cm.e) - z * Math.sin(cm.e), yc = y * Math.sin(cm.e) + z * Math.cos(cm.e); return [x / (zc * th), yc / (zc * tv), zc]; };
  function light(dir) {
    const xl = unit(cross([0, 0, 1], dir)), yl = cross(dir, xl), mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9], hw = extent;
    for (const x of [-hw, hw]) for (const y of [yLo, yHi]) for (const z of [-.5, RMAX + 1.5]) { const v = [dot3([x, y, z], xl), dot3([x, y, z], yl), dot3([x, y, z], dir)]; for (let i = 0; i < 3; i++) { mn[i] = Math.min(mn[i], v[i]); mx[i] = Math.max(mx[i], v[i]); } }
    const ex = mx.map((v, i) => v - mn[i]), ce = mx.map((v, i) => (v + mn[i]) / 2);
    return { m: mat([[2 / ex[0] * xl[0], 2 / ex[0] * xl[1], 2 / ex[0] * xl[2], -2 / ex[0] * ce[0]], [2 / ex[1] * yl[0], 2 / ex[1] * yl[1], 2 / ex[1] * yl[2], -2 / ex[1] * ce[1]], [-2 / ex[2] * dir[0], -2 / ex[2] * dir[1], -2 / ex[2] * dir[2], 2 / ex[2] * ce[2]], [0, 0, 0, 1]]), ex };
  }

  /** The pins, in a six-sided packing, as many as are asked for: only those that the camera can see from the first view to the last. */
  function build() {
    const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return false;
    W = w; H = h; tv = Math.tan(FV / 2); th = tv * w / h; reliefH = RMAX * o.relief / 100;
    const se = Math.sin(ES), ce = Math.cos(ES), m = 1.07;
    const plan = (d) => {
      const dB = d * D90, loA = (-m * tv * (d - ZM * se) - ZM * ce) / (se + m * tv * ce), hiA = m * tv * d / Math.max(.05, se - m * tv * ce), loB = -m * tv * (dB - ZM), hiB = m * tv * dB, rows = []; let n = 0, hwm = 0;
      for (let r = Math.floor(Math.min(loA, loB) / ROW) - 1; r <= Math.ceil(Math.max(hiA, hiB) / ROW) + 1; r++) {
        const y = r * ROW; let hw = 0; if (y >= loA && y <= hiA) hw = Math.max(hw, m * th * (d + y * ce) + 1.5); if (y >= loB && y <= hiB) hw = Math.max(hw, m * th * dB + 1.5); if (!hw) continue;
        const off = (((r % 2) + 2) % 2) * .5, k0 = Math.ceil(-hw - off), k1 = Math.floor(hw - off); rows.push({ r, off, k0, k1, at: n }); n += k1 - k0 + 1; hwm = Math.max(hwm, hw);
      }
      return { rows, n, hwm, lo: Math.min(loA, loB), hi: Math.max(hiA, hiB) };
    };
    const want = Math.max(4000, Math.min(26000, +o.pins || 16000)); dist = 40 * Math.sqrt(want / plan(40).n); dist *= Math.sqrt(want / plan(dist).n); const pl = plan(dist);
    rowsA = pl.rows; N = pl.n; extent = pl.hwm; yLo = pl.lo - 1; yHi = pl.hi + 1;
    X = new Float32Array(N); Y = new Float32Array(N); SD = new Float32Array(N); REST = new Float32Array(N); RZ = new Float32Array(N); PX = new Float32Array(N); PY = new Float32Array(N); PR = new Float32Array(N); MASK = new Float32Array(N);
    TGT = new Float32Array(N); NXT = new Float32Array(N); REL = new Float32Array(N).fill(1e9); HH = new Float32Array(N); VV = new Float32Array(N); PA = new Float32Array(N); DLY = new Float32Array(N);
    dpr = Math.min(2, devicePixelRatio || 1); while (w * h * dpr * dpr > 2.2e6 && dpr > 1) dpr -= .25; ss = 1; frameW = Math.max(9, Math.round(Math.min(w, h) * .03));
    gs = Math.min(1, 900 / w); gw = Math.max(2, Math.round(w * gs)); gh = Math.max(2, Math.round(h * gs)); gcv.width = gw; gcv.height = gh;
    const cA = camera(ES, dist), zs = .8 + reliefH * .92 + .1; let i = 0;
    for (const { r, off, k0, k1 } of rowsA) for (let k = k0; k <= k1; k++, i++) {
      const x = k + off, y = r * ROW, q = project(cA, x, y, zs);
      X[i] = x; Y[i] = y; SD[i] = 1 + hz(i * .731 + 3.1) * 400;
      REST[i] = .2 + 1.15 * hz(i * 1.37 + 9.2) ** 1.7 + .3 * Math.sin(x * .071 + 1.3) * Math.cos(y * .09) + .3;
      RZ[i] = reliefH * (.86 + .14 * hz(i * 2.11 + 5.5));
      PX[i] = (q[0] * .5 + .5) * gw; PY[i] = (1 - (q[1] * .5 + .5)) * gh; PR[i] = .5 * (gh * .5) / (q[2] * tv) * .8;
      DLY[i] = hz(i * 3.3 + 1.9) * .09; HH[i] = TGT[i] = NXT[i] = REST[i];
    }
    camNow = { e: mix(ES, Math.PI / 2, tipK), d: mix(dist, dist * D90, tipK) }; if (!dead) gpu(); built = true; camDirty = true; return true;
  }

  /* ---------- the graphics card ---------- */
  function gpu() {
    const first = !P.pin;
    if (first) {
      P.pin = prog(PIN_VS, PIN_FS); P.dep = prog(PIN_VS, DEPTH_FS); P.cloth = prog(CLOTH_VS, CLOTH_FS); P.comp = prog(`#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`, COMP_FS);
      const mesh = (SEG, els) => {
        const V = [], I = [];
        for (let t = 0; t < 2; t++) for (let i = 0; i < SEG; i++) { const a = i / SEG * Math.PI * 2; V.push(Math.cos(a), Math.sin(a), t, 0); }
        for (let i = 0; i < SEG; i++) { const b = (i + 1) % SEG; I.push(i, b, SEG + i, b, SEG + b, SEG + i); }
        const base = SEG * 2; for (const el of els) for (let i = 0; i < SEG; i++) { const a = i / SEG * Math.PI * 2; V.push(Math.cos(el) * Math.cos(a), Math.cos(el) * Math.sin(a), Math.sin(el), 1); }
        const apex = base + SEG * els.length; V.push(0, 0, 1, 1);
        for (let r = 0; r < els.length - 1; r++) for (let i = 0; i < SEG; i++) { const b = (i + 1) % SEG, l0 = base + r * SEG + i, l1 = base + r * SEG + b, u0 = base + (r + 1) * SEG + i, u1 = base + (r + 1) * SEG + b; I.push(l0, l1, u0, l1, u1, u0); }
        for (let i = 0; i < SEG; i++) { const b = (i + 1) % SEG, r = base + (els.length - 1) * SEG; I.push(r + i, r + b, apex); }
        const v = gl.createVertexArray(); gl.bindVertexArray(v);
        const mb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, mb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(V), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
        const eb = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, eb); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(I), gl.STATIC_DRAW);
        ivb = ivb || gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ivb); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
        gl.bindVertexArray(null); return { v, n: I.length };
      };
      vao = mesh(7, [0, .62, 1.17]); vaoS = mesh(6, [0, .95]);
      htex = gl.createTexture(); smpCmp = gl.createSampler(); smpRaw = gl.createSampler();
      for (const [s, cmp] of [[smpCmp, 1], [smpRaw, 0]]) { gl.samplerParameteri(s, gl.TEXTURE_MIN_FILTER, cmp ? gl.LINEAR : gl.NEAREST); gl.samplerParameteri(s, gl.TEXTURE_MAG_FILTER, cmp ? gl.LINEAR : gl.NEAREST); gl.samplerParameteri(s, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.samplerParameteri(s, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); if (cmp) { gl.samplerParameteri(s, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.samplerParameteri(s, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL); } }
      const dt = (n) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT32F, n, n); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE); return [t, f]; };
      [depthL, fboL] = dt(SL); [depthW, fboW] = dt(SWN); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    const mt = Math.ceil(N / TW); HB = new Float32Array(TW * mt); P.th = mt;
    gl.bindTexture(gl.TEXTURE_2D, htex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R32F, TW, mt, 0, gl.RED, gl.FLOAT, HB); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const iv = new Float32Array(N * 4); for (let i = 0; i < N; i++) { iv[i * 4] = X[i]; iv[i * 4 + 1] = Y[i]; iv[i * 4 + 2] = SD[i]; } gl.bindBuffer(gl.ARRAY_BUFFER, ivb); gl.bufferData(gl.ARRAY_BUFFER, iv, gl.STATIC_DRAW);
    P.lamp = light(UL); P.win = light(UW);
  }
  function target() {
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr), mw = Math.round(cw * ss), mh = Math.round(ch * ss);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    if (bw === mw && bh === mh && mainFbo) return; bw = mw; bh = mh;
    if (mainFbo) { gl.deleteFramebuffer(mainFbo); gl.deleteTexture(texC); gl.deleteTexture(texD); gl.deleteRenderbuffer(rbo); }
    const tx = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, mw, mh); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    texC = tx(); texD = tx(); rbo = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rbo); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, mw, mh);
    mainFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, mainFbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texC, 0); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, texD, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function render() {
    if (dead || !built) return;
    target(); const e = camNow.e, d = camNow.d, cm = camera(e, d);
    for (let i = 0; i < N; i++) HB[i] = HH[i]; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, htex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, TW, P.th, gl.RED, gl.FLOAT, HB);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.disable(gl.BLEND);
    const pins = (p, vp) => { gl.useProgram(p); gl.uniformMatrix4fv(p.u('uVP'), false, vp); gl.uniform1i(p.u('uH'), 0); gl.uniform1f(p.u('uTW'), TW); gl.uniform3fv(p.u('uCam'), cm.C); gl.uniform3fv(p.u('uF'), cm.f); const m = p === P.dep ? vaoS : vao; gl.bindVertexArray(m.v); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_SHORT, 0, N); };
    for (const [f, n, l] of [[fboL, SL, P.lamp], [fboW, SWN, P.win]]) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, n, n); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.colorMask(false, false, false, false); pins(P.dep, l.m); gl.colorMask(true, true, true, true); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, mainFbo); gl.viewport(0, 0, bw, bh); gl.clearColor(0, 0, 0, 0); gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]); gl.clearBufferfv(gl.COLOR, 1, [0, 0, 0, 1]); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthL); gl.bindSampler(1, smpCmp); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, depthW); gl.bindSampler(2, smpCmp); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, depthL); gl.bindSampler(3, smpRaw); gl.activeTexture(gl.TEXTURE0);
    const lamp = lin(o.lamp), zf = (cm.d - Math.sin(e)) * 1.0, A = 7 * bw / 1440;
    const lit = (p) => { gl.uniform3fv(p.u('uCam'), cm.C); gl.uniform3fv(p.u('uL'), UL); gl.uniform3fv(p.u('uWd'), UW); gl.uniform3f(p.u('uLamp'), lamp[0], lamp[1], lamp[2]); gl.uniform3f(p.u('uWin'), WIN[0] * 1.5, WIN[1] * 1.5, WIN[2] * 1.5); gl.uniformMatrix4fv(p.u('uLVP'), false, P.lamp.m); gl.uniformMatrix4fv(p.u('uWVP'), false, P.win.m); gl.uniform3f(p.u('uLx'), 1 / P.lamp.ex[0], 1 / P.lamp.ex[1], P.lamp.ex[2]); gl.uniform3f(p.u('uWx'), 1 / P.win.ex[0], 1 / P.win.ex[1], P.win.ex[2]); gl.uniform1i(p.u('uSL'), 1); gl.uniform1i(p.u('uSW'), 2); gl.uniform1i(p.u('uDL'), 3); gl.uniform1f(p.u('uExp'), 2.5); gl.uniform1f(p.u('uBoard'), extent * 1.1); gl.uniform1f(p.u('uLampK'), 3.1); gl.uniform1f(p.u('uFoc'), zf); gl.uniform1f(p.u('uA'), A); };
    gl.useProgram(P.cloth); gl.uniformMatrix4fv(P.cloth.u('uVP'), false, cm.vp); gl.uniform3fv(P.cloth.u('uCam'), cm.C); gl.uniform3fv(P.cloth.u('uF'), cm.f); lit(P.cloth); gl.uniform3f(P.cloth.u('uCloth'), CLOTH[0], CLOTH[1], CLOTH[2]); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.useProgram(P.pin); lit(P.pin); pins(P.pin, cm.vp); gl.useProgram(P.pin);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(P.comp); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texC); gl.bindSampler(0, null); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texD); gl.bindSampler(1, null); gl.activeTexture(gl.TEXTURE0);
    const u = (n) => P.comp.u(n); gl.uniform1i(u('uC'), 0); gl.uniform1i(u('uD'), 1); gl.uniform2f(u('uRes'), bw, bh); gl.uniform2f(u('uOut'), cv.width, cv.height); gl.uniform1f(u('uSplit'), split); gl.uniform1f(u('uSS'), ss); gl.uniform1f(u('uFrame'), frameW); gl.uniform1f(u('uDpr'), dpr); gl.bindVertexArray(null); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindSampler(1, null); gl.bindSampler(2, null); gl.bindSampler(3, null); camDirty = false;
  }
  function blank() { if (dead) { const g = cv.getContext('2d'); g && g.clearRect(0, 0, cv.width, cv.height); return; } gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }

  /* ---------- numbers and words, drawn as heights ---------- */
  /** Sets the text on the glyph sheet: as large as the screen allows, the digits of a number on top of each other when the screen stands. */
  function paint(str) {
    gx.clearRect(0, 0, gw, gh); const m = Math.round(Math.min(gw, gh) * .012 + frameW * gs * 1.25), ax = m, ay = m + (gh - 2 * m) * .03, aw = gw - 2 * m, ah = (gh - 2 * m) * .82;
    const words = str.trim().split(/\s+/).filter(Boolean); if (!words.length) return;
    const number = /^\d+$/.test(str), tall = gw < gh * .9, opts = [];
    if (number) opts.push(tall ? str.split('') : [str]); else {
      if (tall && words.length === 1 && str.trim().length <= 12) opts.push(str.trim().split('')); const n = words.length; for (let k = 1; k <= Math.min(3, n); k++) { const cut = (from, left) => (left === 1 ? [[words.slice(from).join(' ')]] : Array.from({ length: n - from - left + 1 }, (_, j) => cut(from + j + 1, left - 1).map((rest) => [words.slice(from, from + j + 1).join(' '), ...rest])).flat()); for (const sp of cut(0, k)) opts.push(sp); } }
    gx.font = `400 100px ${FAM}`; gx.textBaseline = 'alphabetic'; gx.textAlign = 'center'; let best = null;
    for (const lines of opts) { const ms = lines.map((t) => { const q = gx.measureText(t); return { t, w: q.width, a: q.actualBoundingBoxAscent, d: q.actualBoundingBoxDescent }; }), tot = ms.reduce((s, q) => s + q.a + q.d, 0) + (lines.length - 1) * 12, s = Math.min(aw / Math.max(...ms.map((q) => q.w)), ah / tot) ; if (!best || s > best.s) best = { s, ms, tot }; }
    const { s, ms, tot } = best, sv = Math.min(1.8, Math.max(1, ah / (tot * s))); gx.save(); gx.translate(gw / 2, ay + ah / 2); gx.scale(1, sv); gx.font = `400 ${100 * s}px ${FAM}`; gx.fillStyle = '#fff'; let y = -tot * s / 2; for (const q of ms) { gx.fillText(q.t, 0, y + q.a * s); y += (q.a + q.d + 12) * s; } gx.restore();
  }
  function sample() {
    const img = gx.getImageData(0, 0, gw, gh).data, at = (x, y) => img[((Math.min(gh - 1, Math.max(0, Math.round(y))) * gw) + Math.min(gw - 1, Math.max(0, Math.round(x)))) * 4 + 3] / 255;
    for (let i = 0; i < N; i++) { const r = PR[i] * .42, a = (at(PX[i], PY[i]) * 2 + at(PX[i] - r, PY[i]) + at(PX[i] + r, PY[i]) + at(PX[i], PY[i] - r) + at(PX[i], PY[i] + r)) / 6; MASK[i] = a < .3 ? 0 : a > .7 ? 1 : (a - .3) / .4 * (a - .3) / .4 * (3 - 2 * (a - .3) / .4); }
  }
  /** Puts a new text through the pins. The pins that have to move are released one after the other, as a wave that crosses the board. */
  function show(str, snap) {
    shown = str; shownN = /^\d+$/.test(str) ? +str : shownN; lastChange = clock; paint(str); sample(); say.setAttribute('aria-valuetext', str);
    if (dead) { fallback(); return; }
    const ang = (-.9 + hz(changes * 2.7 + 1.3) * 1.9), dx = Math.cos(ang), dy = Math.sin(ang), span = 2 * extent * Math.abs(dx) + (yHi - yLo) * Math.abs(dy); changes++;
    let lo = 1e9; for (let i = 0; i < N; i++) lo = Math.min(lo, X[i] * dx + Y[i] * dy);
    for (let i = 0; i < N; i++) { NXT[i] = REST[i] + MASK[i] * RZ[i]; if (snap) { TGT[i] = HH[i] = NXT[i]; VV[i] = 0; REL[i] = 1e9; } else if (Math.abs(NXT[i] - TGT[i]) > 1e-4) REL[i] = clock + (X[i] * dx + Y[i] * dy - lo) / span * .62 + DLY[i]; }
    camDirty = true;
  }
  function flatten() {
    let lo = 1e9, hi = -1e9; for (let i = 0; i < N; i++) { lo = Math.min(lo, Y[i]); hi = Math.max(hi, Y[i]); }
    for (let i = 0; i < N; i++) { NXT[i] = FLAT + .03 * hz(i * 4.1); REL[i] = clock + (Y[i] - lo) / (hi - lo) * .5 + DLY[i] * .6; PA[i] = 0; }
  }
  function fallback() {
    const g = cv.getContext('2d'); if (!g) return; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#5a1218'; g.fillRect(0, 0, W, H); const img = gx.getImageData(0, 0, gw, gh).data, pitch = Math.max(6, Math.min(W, H) / 70);
    for (let r = 0, y = pitch / 2; y < H; r++, y += pitch * ROW) for (let x = (r % 2 ? pitch / 2 : 0) + pitch / 2; x < W; x += pitch) { const lit = img[((Math.min(gh - 1, Math.round(y * gs)) * gw) + Math.min(gw - 1, Math.round(x * gs))) * 4 + 3] > 127; g.fillStyle = lit ? '#dfe3e6' : '#4b4e54'; g.beginPath(); g.arc(x, y, pitch * (lit ? .33 : .26), 0, 7); g.fill(); }
    g.fillStyle = '#090807'; const f = frameW; g.fillRect(0, 0, W, f); g.fillRect(0, H - f, W, f); g.fillRect(0, 0, f, H); g.fillRect(W - f, 0, f, H);
  }

  /* ---------- the hand from behind ---------- */
  const HAND = [[0, 0, 3.5, 1.05], [-3.1, 5.6, 1.25, .9], [-1.05, 6.9, 1.2, .9], [1.15, 6.8, 1.2, .9], [3.1, 5.3, 1.15, .85], [-5.6, 1.1, 1.55, .85]];
  function press(bx, by, full) {
    const reach = full ? 9 : 4.4, parts = full ? HAND : [[0, 0, 3.4, .72]], lo = by - reach, hi = by + reach;
    for (const { r, k0, k1, at, off } of rowsA) { const y = r * ROW; if (y < lo || y > hi) continue; for (let k = k0, i = at; k <= k1; k++, i++) { const x = k + off; if (Math.abs(x - bx) > reach) continue; let v = 0; for (const [px, py, rr, amp] of parts) { const q = Math.hypot(x - bx - px, y - by - py) / rr; if (q < 1) v = Math.max(v, amp * (1 - q * q) ** 2); } if (v > 0) PA[i] = Math.max(PA[i], v * reliefH * .95); } }
    camDirty = true;
  }
  const toBoard = (sx, sy) => { const cm = camera(camNow.e, camNow.d), nx = sx / W * 2 - 1, ny = 1 - sy / H * 2, dir = [nx * th * 1, ny * tv * cm.u[1] + cm.f[1], ny * tv * cm.u[2] + cm.f[2]], t = (reliefH * .6 + .5 - cm.C[2]) / dir[2]; return t > 0 ? [cm.C[0] + dir[0] * t, cm.C[1] + dir[1] * t] : null; };
  const at = (e) => { const r = root.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
  root.addEventListener('pointermove', (e) => { if (!visible || stage > 2) return; const [x, y] = at(e); hand = [x, y]; }, { signal: stop.signal });
  root.addEventListener('pointerdown', (e) => { if (!visible || stage > 2) return; const [x, y] = at(e), b = toBoard(x, y); if (b && built && !dead) { press(b[0], b[1], true); frame(0); } hand = [x, y]; }, { signal: stop.signal });
  root.addEventListener('pointerleave', () => { hand = null; stampAt = null; }, { signal: stop.signal });

  /* ---------- time ---------- */
  function step(dt) {
    clock += dt; let live = 0, press = 0; const k = Math.exp(-dt / 1.5), n2 = 2, d2 = dt / n2;
    for (let i = 0; i < N; i++) {
      if (REL[i] <= clock) { TGT[i] = NXT[i]; REL[i] = 1e9; } else if (REL[i] < 1e8) live++;
      const T = TGT[i]; let x = HH[i], v = VV[i];
      for (let s = 0; s < n2; s++) { if (T > x || v > 0) v += (420 * (T - x) - 20 * v) * d2; else v = Math.max(-24, v - 90 * d2); x += v * d2; if (x < T && v < 0) { x = T; v = v < -7 ? -v * .2 : 0; } }
      HH[i] = x; VV[i] = v; if (Math.abs(v) > .02 || Math.abs(x - T) > .002) live++;
      if (PA[i] > 0) { PA[i] *= k; if (PA[i] < .004) PA[i] = 0; else press++; }
    }
    moving = live > 0 || press > 0;
  }
  function drive(dt) {
    if (!built && !build()) return false; if (!built) return false;
    if (W !== cv.clientWidth || H !== cv.clientHeight) { const keep = shown; if (!build()) return false; if (keep) { show(keep, true); } }
    if (hand && stage < 3 && !dead) { const b = toBoard(hand[0], hand[1]); if (b) { if (!stampAt) { stampAt = b; press(b[0], b[1], false); } else { const l = Math.hypot(b[0] - stampAt[0], b[1] - stampAt[1]); if (l > 1.1) { const n = Math.ceil(l / 1.1); for (let i = 1; i <= n; i++) press(mix(stampAt[0], b[0], i / n), mix(stampAt[1], b[1], i / n), false); stampAt = b; } } } }
    if (!dead) step(dt); return true;
  }
  function frame(dt, force) {
    if (!drive(dt)) return;
    if (dead) return;
    if (moving || camDirty || force) render();
  }
  function begin() {
    if (!built && !build()) return; clock = 0; shown = null; shownN = 0; stage = 0; tipK = 0; split = 0; changes = 0; finished = false; visible = true; hand = null; stampAt = null; camNow = { e: ES, d: dist };
    for (let i = 0; i < N; i++) { HH[i] = TGT[i] = NXT[i] = REST[i]; VV[i] = 0; REL[i] = 1e9; PA[i] = 0; } camDirty = true; lastChange = -9;
  }
  function finish() { if (finished) return; finished = true; visible = false; hand = null; blank(); say.removeAttribute('aria-valuetext'); }
  document.fonts.load(`400 100px ${FAM}`).then(() => { if (visible && shown && built) { show(shown, true); frame(0, true); } }, () => {});

  const gapFor = (n) => 5 + Math.floor(hz(n * 1.9 + 4.2) * 13);
  const run = loading(root, () => o, (p, t, dt) => {
    if (still.matches) { if (!built && !build()) return; finished = true; begin(); show('64', true); if (!dead) { step(0); render(); } return; }
    if (t === 0 || finished) begin(); if (finished) return;
    const n = Math.round(p * 100);
    if (n >= 1 && (shown === null || (n >= shownN + gapFor(shownN) && clock - lastChange > .55))) { if (drive(0)) show(String(Math.min(99, Math.max(1, n))), false); }
    frame(dt);
  }, (e, dt) => {
    if (e >= 50) { finish(); return true; }
    if (finished) begin();
    if (stage === 0) { stage = 1; if (shown !== '100') { if (drive(0)) show('100', false); } }
    if (stage === 1 && e > .85) { stage = 2; if (drive(0)) show(String(o.word || 'Ready').slice(0, 60), false); }
    if (stage === 2 && e > 2.15) { stage = 3; flatten(); hand = null; }
    if (stage === 3) { tipK = ease(cut((e - 2.15) / 1.1)); camNow = { e: mix(ES, Math.PI / 2, tipK), d: mix(dist, dist * D90, tipK) }; camDirty = true; split = ease(cut((e - 3.3) / .8)); }
    if (e > 4.15) { finish(); return true; }
    frame(dt, stage === 3); return false;
  });
  cv.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); dead = true; if (shown) fallback(); }, { signal: stop.signal });
  return {
    update(next) { const was = o; o = { ...o, ...next }; if (Object.keys(next).some((k) => k !== 'again' && next[k] !== was[k])) { if (next.pins !== was.pins || next.relief !== was.relief) built = false; run.start(); } },
    destroy() { run.destroy(); stop.abort(); if (gl) { const x = gl.getExtension('WEBGL_lose_context'); x && x.loseContext(); } cv.replaceWith(host); },
  };
}
