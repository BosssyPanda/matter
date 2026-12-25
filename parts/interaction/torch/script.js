const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

const VERT = `#version 300 es
void main() { vec2 v = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;

// Blur: three channels at three different widths in one pass (big letters, small letters, the button plate).
const BLUR = `#version 300 es
precision highp float;
uniform sampler2D uSrc; uniform vec2 uStep; uniform vec3 uSig; uniform vec2 uPx;
out vec4 o;
void main() {
  vec2 uv = gl_FragCoord.xy / uPx;
  vec3 sg = max(uSig, vec3(0.3));
  vec3 acc = vec3(0.0); vec3 ws = vec3(0.0);
  for (int i = -18; i <= 18; i++) {
    float fi = float(i);
    vec3 w = exp(-0.5 * fi * fi / (sg * sg)) * step(vec3(abs(fi)), sg * 3.0 + 0.5);
    acc += texture(uSrc, uv + uStep * fi).rgb * w; ws += w;
  }
  o = vec4(acc / ws, 1.0);
}`;

const WALL = `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 uPx; uniform float uRes; uniform vec2 uSize; uniform float uSc;
uniform sampler2D uMask; uniform sampler2D uNoise;
uniform vec3 uTorch; uniform float uBeam; uniform float uTorchI; uniform float uRoom;
uniform vec3 uRel; uniform vec4 uSw; uniform float uLever; uniform float uGoDown; uniform float uHmax;
uniform vec3 uLab; uniform vec3 uPaint; uniform vec3 uBone; uniform vec3 uAcc; uniform vec3 uLamp; uniform vec3 uHot;
uniform float uAmb; uniform float uFl; uniform float uInv;

float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float sdRBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }

// Painted brick, laid in running bond. Returns the height of the face (the joints sit lower) and the distance to the nearest edge of the brick.
float brick(vec2 p, out vec2 cell, out float dE) {
  vec2 bs = vec2(118.0, 40.0) * uSc;
  float row = floor(p.y / bs.y);
  float off = mod(row, 2.0) * 0.5 * bs.x;
  float cx = (p.x + off) / bs.x;
  cell = vec2(floor(cx), row);
  vec2 loc = vec2(fract(cx) * bs.x, p.y - row * bs.y);
  dE = min(min(loc.x, bs.x - loc.x), min(loc.y, bs.y - loc.y));
  float m = 1.9 * uSc; float ar = 2.4 * uSc;
  return -3.6 * uSc * (1.0 - smoothstep(m, m + ar, dE));
}

// The wall switch: a brass plate, a black rocker that tips, two screws that are not quite alike.
void swParts(vec2 p, out float mPlate, out float mRock, out float mScrew, out float tilt, out float gap) {
  vec2 q = p - uSw.xy; vec2 B = uSw.zw;
  float dP = sdRBox(q, B, 6.0 * uSc);
  mPlate = 1.0 - smoothstep(-1.3 * uSc, 0.6 * uSc, dP);
  vec2 RB = B * vec2(0.50, 0.50);
  float dR = sdRBox(q, RB, 4.0 * uSc);
  mRock = (1.0 - smoothstep(-1.5 * uSc, 0.5 * uSc, dR)) * mPlate;
  gap = (1.0 - smoothstep(0.0, 2.2 * uSc, dR - 1.2 * uSc)) * (1.0 - mRock) * mPlate;
  tilt = clamp(q.y / RB.y, -1.0, 1.0);
  float s1 = length(q - vec2(0.0, B.y * 0.84)); float s2 = length(q + vec2(0.0, B.y * 0.84));
  mScrew = (1.0 - smoothstep(3.6 * uSc, 4.6 * uSc, min(s1, s2))) * mPlate;
}
float swH(vec2 p) {
  vec2 q = p - uSw.xy;
  if (abs(q.x) > uSw.z + 8.0 || abs(q.y) > uSw.w + 8.0) return 0.0;
  float mP, mR, mS, t, g; swParts(p, mP, mR, mS, t, g);
  float lev = uLever * 2.0 - 1.0;
  float h = 5.5 * uSc * mP - 1.1 * uSc * g;
  h += mR * (3.0 * uSc + 2.9 * uSc * t * lev);
  float sd = min(length(q - vec2(0.0, uSw.w * 0.84)), length(q + vec2(0.0, uSw.w * 0.84)));
  float k = sd / (4.6 * uSc);
  h += mS * 1.5 * uSc * (1.0 - k * k);
  return h;
}

float swCover(vec2 p) {
  vec2 q = p - uSw.xy;
  if (abs(q.x) > uSw.z + 8.0 || abs(q.y) > uSw.w + 8.0) return 0.0;
  return 1.0 - smoothstep(-1.3 * uSc, 0.6 * uSc, sdRBox(q, uSw.zw, 6.0 * uSc));
}

// Height used for casting shadows: bricks, letters, the button, the switch.
float hM(vec2 p) {
  vec3 mk = textureLod(uMask, p / uSize, 0.0).rgb;
  float cover = max(clamp(mk.r * 3.0 + mk.b * 3.0, 0.0, 1.0), swCover(p));
  vec2 cell; float dE;
  float b = brick(p, cell, dE);
  return b * (1.0 - cover) + uRel.x * mk.r + uRel.z * mk.b * (1.0 - uGoDown * 0.6) + uRel.y * mk.g + swH(p);
}

float flakeField(vec2 p) {
  return 0.5 * (texture(uNoise, mat2(0.92, 0.39, -0.39, 0.92) * p / 360.0).a + texture(uNoise, mat2(0.80, -0.60, 0.60, 0.80) * p / 257.0 + 0.31).a);
}
float flakeAt(vec2 p, float dE) { return flakeField(p) + (1.0 - smoothstep(0.0, 6.0 * uSc, dE)) * 0.075; }

// Full height, with the grain of the paint and the pits where it has come off. Used for the surface slope.
float hF(vec2 p) {
  vec3 mk = texture(uMask, p / uSize).rgb;
  float cover = max(clamp(mk.r * 3.0 + mk.b * 3.0, 0.0, 1.0), swCover(p));
  vec2 cell; float dE;
  float b = brick(p, cell, dE) + (hash21(cell) - 0.5) * 0.9 * uSc;
  float flk = smoothstep(uFl, uFl + 0.010, flakeAt(p, dE));
  float micro = (texture(uNoise, p / 70.0).b - 0.5) * 0.7 * uSc + (texture(uNoise, p / 130.0).g - 0.5) * 0.9 * uSc - flk * 1.9 * uSc;
  return (b + micro) * (1.0 - cover) + uRel.x * mk.r + uRel.z * mk.b * (1.0 - uGoDown * 0.6) + uRel.y * mk.g + swH(p);
}

// Soft shadow from the height field along a ray to the light. The edge is sharp where a letter touches the wall and goes soft the further the shadow reaches.
float march(vec2 p, float h, vec2 dir, float slope, float tmax, float k) {
  float res = 1.0;
  float j = hash21(gl_FragCoord.xy) * 0.7;
  for (int i = 0; i < 40; i++) {
    float u = (float(i) + j) / 40.0;
    float t = 1.0 + tmax * u * u;
    float zr = h + slope * t + 0.45;
    float hq = hM(p + dir * t);
    res = min(res, clamp((zr - hq) / (k * t + 0.4), 0.0, 1.0));
  }
  return res * res * (3.0 - 2.0 * res);
}

vec4 coarse(vec2 p) { return 0.5 * (texture(uNoise, mat2(0.92, 0.39, -0.39, 0.92) * p / 420.0) + texture(uNoise, mat2(0.80, -0.60, 0.60, 0.80) * p / 611.0 + 0.17)); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uPx.y - gl_FragCoord.y) / uRes;
  vec3 mk = texture(uMask, p / uSize).rgb;
  float e = 1.0 / uRes;
  float h0 = hF(p); float hx = hF(p + vec2(e, 0.0)); float hy = hF(p + vec2(0.0, e));
  vec3 n = normalize(vec3(-(hx - h0) / e, -(hy - h0) / e, 1.0));
  float slopeMag = length(vec2(hx - h0, hy - h0)) / e;

  vec2 cell; float dE; float bh = brick(p, cell, dE);
  float cover = max(clamp(mk.r * 3.0 + mk.b * 3.0, 0.0, 1.0), swCover(p));
  vec4 nA = coarse(p);
  vec4 nB = texture(uNoise, p / 130.0 + vec2(0.37, 0.11));
  vec4 nC = texture(uNoise, p / 48.0 + vec2(0.71, 0.13));
  float rb = hash21(cell);
  float fv = flakeAt(p, dE);
  float flk = smoothstep(uFl, uFl + 0.010, fv) * (1.0 - cover);
  float rim = (smoothstep(uFl - 0.008, uFl, fv) - smoothstep(uFl, uFl + 0.008, fv)) * (1.0 - cover);

  // Wall: paint over brick. Darker in the joints and in streaks that run down from above, a little different brick to brick.
  float joint = mix(0.34, 1.0, smoothstep(1.2 * uSc, 2.8 * uSc, dE));
  float streak = texture(uNoise, vec2(p.x / 61.0, p.y / 340.0) + 0.5).r;
  vec3 paint = uPaint * (0.78 + 0.44 * nA.g) * (0.88 + 0.24 * rb) * joint * (0.82 + 0.36 * streak) * (0.93 + 0.14 * nC.g);
  vec3 under = vec3(0.30, 0.080, 0.050) * (0.65 + 0.7 * nB.r);
  vec3 primer = vec3(0.40, 0.38, 0.33) * (0.8 + 0.4 * nB.g);
  vec3 alb = mix(paint, primer, clamp(rim * 1.1, 0.0, 1.0));
  alb = mix(alb, under * mix(0.55, 1.0, joint), flk);
  float specK = mix(0.05, 0.012, flk); float specP = 28.0;

  // Plaster letters, cast in one piece: smooth, a little yellowed, chipped on the arris.
  float lm = smoothstep(0.08, 0.5, mk.r);
  vec3 plaster = uBone * (0.86 + 0.28 * nC.g) * (0.84 + 0.30 * nA.b);
  float chip = smoothstep(0.62, 0.78, nB.g) * smoothstep(0.35, 0.9, slopeMag);
  plaster = mix(plaster, plaster * vec3(0.46, 0.44, 0.40), chip * 0.85);
  alb = mix(alb, plaster, lm);
  specK = mix(specK, 0.035, lm);

  // Button: red enamel, glossy.
  float pm = smoothstep(0.08, 0.5, mk.b);
  alb = mix(alb, uAcc * (0.92 + 0.16 * nC.r), pm);
  specK = mix(specK, 0.55, pm); specP = mix(specP, 90.0, pm);

  // Small raised letters.
  float sm = smoothstep(0.18, 0.55, mk.g);
  alb = mix(alb, mix(uBone, uLab, pm) * (0.9 + 0.2 * nC.g), sm);
  specK = mix(specK, 0.04, sm);

  // Switch.
  float mP, mR, mS, tl, gp; swParts(p, mP, mR, mS, tl, gp);
  vec3 brass = vec3(0.66, 0.42, 0.13) * (0.85 + 0.3 * nB.g) * (0.9 + 0.2 * nA.r);
  alb = mix(alb, brass, mP);
  alb = mix(alb, brass * 0.22, gp * 0.9);
  alb = mix(alb, vec3(0.013, 0.012, 0.011) * (0.8 + 0.4 * nC.b), mR);
  vec2 sq = p - uSw.xy; vec2 sc1 = sq - vec2(0.0, uSw.w * 0.84); vec2 sc2 = sq + vec2(0.0, uSw.w * 0.84);
  float a1 = 0.35; float a2 = 1.2;
  float slot1 = (1.0 - smoothstep(0.5 * uSc, 1.1 * uSc, abs(dot(sc1, vec2(-sin(a1), cos(a1)))))) * step(length(sc1), 4.2 * uSc);
  float slot2 = (1.0 - smoothstep(0.5 * uSc, 1.1 * uSc, abs(dot(sc2, vec2(-sin(a2), cos(a2)))))) * step(length(sc2), 4.2 * uSc);
  alb = mix(alb, brass * 0.12, max(slot1, slot2) * mS);
  specK = mix(specK, 0.85, mP); specP = mix(specP, 46.0, mP);
  specK = mix(specK, 0.9, mR); specP = mix(specP, 140.0, mR);

  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 col = vec3(0.0);

  // Night: faint cool light from the window, so the wall is never lost.
  vec3 L0 = normalize(vec3(-0.5, -0.62, 0.62));
  col += alb * vec3(0.30, 0.43, 0.70) * uAmb * (0.55 + 0.45 * max(dot(n, L0), 0.0));

  // The small words are never lost: a faint pale lift so they stay readable with no torch near.
  col += (sm * uBone * vec3(0.24, 0.25, 0.27) + lm * uBone * vec3(0.016, 0.022, 0.034)) * (1.0 - uRoom);
  col += sm * pm * uLab * vec3(0.34, 0.34, 0.34) * (1.0 - uRoom);
  // Dark ink on a pale wall: the wall takes the faint lift instead, so the letters still read against it.
  col += uInv * (1.0 - max(sm, lm)) * alb * vec3(0.14, 0.16, 0.20) * (1.0 - uRoom);

  // The torch: held in front of the wall, at height uTorch.z above the spot it points at.
  vec2 dT = p - uTorch.xy;
  float r = length(dT) / uBeam;
  float prof = 3.3 * exp(-r * r / 0.50) + 1.05 / (1.0 + pow(r / 0.95, 3.0));
  prof *= uTorchI;
  if (prof > 0.004) {
    vec3 Lp = vec3(uTorch.xy, uTorch.z);
    vec3 v = Lp - vec3(p, h0);
    float d = length(v); vec3 l = v / d;
    float nl = max(dot(n, l), 0.0);
    float sh = 1.0;
    if (nl > 0.0) {
      vec2 dv = Lp.xy - p; float dist = length(dv);
      if (dist > 1.5) {
        float slope = max((Lp.z - h0) / dist, 0.03);
        float tm = clamp(min((uHmax - h0) / slope, dist - 1.0), 2.0, 520.0);
        sh = march(p, h0, dv / dist, slope, tm, 0.075);
      }
    }
    float heat = exp(-r * r / 0.16);
    vec3 lc = mix(uLamp, uHot, heat);
    vec3 Hh = normalize(l + V);
    float sp = pow(max(dot(n, Hh), 0.0), specP) * specK;
    col += lc * prof * sh * (alb * nl + sp * 2.2 * nl);
    col += lc * 0.022 * uTorchI * exp(-r * r / 1.6);
  }

  // Room lights: one lamp, top left, wide and soft.
  if (uRoom > 0.002) {
    vec3 Lr = normalize(vec3(-0.50, -0.62, 0.60));
    float nl = max(dot(n, Lr), 0.0);
    float sh = 1.0;
    if (nl > 0.0) {
      float slope = Lr.z / length(Lr.xy);
      float tm = clamp((uHmax - h0) / slope, 2.0, 240.0);
      sh = march(p, h0, normalize(Lr.xy), slope, tm, 0.26);
    }
    vec2 q = (p - uSize * vec2(-0.08, -0.14)) / (1.5 * max(uSize.x, uSize.y));
    float fall = 1.0 / (1.0 + dot(q, q) * 1.6);
    vec3 rc = vec3(1.0, 0.90, 0.76);
    vec3 Hr = normalize(Lr + V);
    float spr = pow(max(dot(n, Hr), 0.0), specP) * specK;
    col += rc * uRoom * fall * (alb * (1.05 * nl * sh + 0.16 * (0.6 + 0.4 * n.z)) + spr * 1.4 * nl * sh);
  }

  col = 1.0 - exp(-col * 1.35);
  col = pow(col, vec3(1.0 / 2.2));
  col += (hash21(gl_FragCoord.xy + 7.7) - 0.5) / 255.0;
  fragColor = vec4(col, 1.0);
}`;

// A repeating bed of noise (it wraps in both directions), four layers in four channels.
function makeNoise() {
  const N = 256; const out = new Uint8Array(N * N * 4);
  const hh = (i, j, sd) => { let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(sd, 2147483629)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const vn = (x, y, cx, cy, sd) => {
    const fx = x * cx; const fy = y * cy; const x0 = Math.floor(fx); const y0 = Math.floor(fy); const tx = fx - x0; const ty = fy - y0;
    const g = (i, j) => hh(((i % cx) + cx) % cx, ((j % cy) + cy) % cy, sd);
    const sx = tx * tx * (3 - 2 * tx); const sy = ty * ty * (3 - 2 * ty);
    return mix(mix(g(x0, y0), g(x0 + 1, y0), sx), mix(g(x0, y0 + 1), g(x0 + 1, y0 + 1), sx), sy);
  };
  const fbm = (x, y, cells, amps, sd) => { let a = 0; let s = 0; cells.forEach((c, i) => { a += amps[i] * vn(x, y, c, c, sd + i); s += amps[i]; }); return a / s; };
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = i / N; const y = j / N; const o = (j * N + i) * 4;
      const r = fbm(x, y, [4, 8, 16, 32], [1, 0.55, 0.3, 0.16], 1);
      const g = fbm(x, y, [8, 16, 32, 64], [1, 0.6, 0.34, 0.18], 11);
      const b = fbm(x, y, [12, 24, 48], [1, 0.7, 0.45], 21);
      const a = fbm(x, y, [3, 6, 12, 24, 48], [1, 0.75, 0.5, 0.32, 0.18], 31);
      out[o] = clamp(((r - 0.5) * 1.9 + 0.5) * 255, 0, 255); out[o + 1] = clamp(((g - 0.5) * 1.9 + 0.5) * 255, 0, 255); out[o + 2] = clamp(((b - 0.5) * 1.9 + 0.5) * 255, 0, 255); out[o + 3] = clamp(((a - 0.5) * 2.1 + 0.5) * 255, 0, 255);
    }
  }
  return out;
}

const probe = (() => { const c = document.createElement('canvas'); c.width = c.height = 1; return c.getContext('2d', { willReadFrequently: true }); })();
const lin = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
function colour(css, fallback) {
  probe.fillStyle = '#010203';
  if (css) probe.fillStyle = css;
  if (probe.fillStyle === '#010203' && css !== '#010203') probe.fillStyle = fallback;
  probe.clearRect(0, 0, 1, 1); probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  return [lin(d[0]), lin(d[1]), lin(d[2])];
}

export function mount(root, options = {}) {
  let o = { relief: 34, beam: 100, lights: false, ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (target, type, fn, opt) => target.addEventListener(type, fn, { signal: off.signal, ...opt });
  const q = (sel) => root.querySelector(sel);
  const canvas = q('.mt-torch__wall'); const head = q('.mt-torch__head'); const title = q('.mt-torch__title'); const copy = q('.mt-torch__text');
  const go = q('.mt-torch__go'); const goLabel = q('.mt-torch__go-label'); const sw = q('.mt-torch__switch'); const tag = q('.mt-torch__tag');

  let W = 0; let Ht = 0; let s = 1; let res = 1; let fs = 96; let big = 1;
  let gl = null; let prog = null; let blurProg = null; let tex = {}; let fbo = {}; let U = {}; let UB = {}; let lost = false;
  let frame = 0; let last = 0; let seen = true; let ready = false; let destroyed = false;
  const mask = document.createElement('canvas'); const mctx = mask.getContext('2d');
  let cols = null; let sw4 = [0, 0, 1, 1]; let rest = { x: 0, y: 0 };

  // Everything that moves: the torch (position, height above the wall), the flicker, the room, the rocker, the button.
  const T = { x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, hn: 1, vh: 0, ah: 1, lit: 1, room: 0, lever: 0, vl: 0, al: 0, go: 0, ago: 0, spin: 0 };
  const seqs = { lit: null, room: null, sweep: null, after: null };
  let keyCarry = false;

  const rr = () => root.getBoundingClientRect();
  const scaleOf = () => { const r = rr(); return r.width / (root.offsetWidth || 1) || 1; };
  function box(el) {
    const k = scaleOf(); const a = rr(); const r = el.getBoundingClientRect();
    return { x: (r.left - a.left) / k, y: (r.top - a.top) / k, w: r.width / k, h: r.height / k };
  }

  // ---------- WebGL ----------
  function compile(type, src) { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; }
  function program(frag) {
    const pr = gl.createProgram(); gl.attachShader(pr, compile(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, frag)); gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const map = {}; const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(pr, i).name; map[nm] = gl.getUniformLocation(pr, nm); }
    return [pr, map];
  }
  function texture(w, h, data, linear = true) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); return t;
  }
  function target(w, h) { const t = texture(w, h, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; }
  function initGL() {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    [prog, U] = program(WALL); [blurProg, UB] = program(BLUR);
    gl.bindVertexArray(gl.createVertexArray());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    tex.noise = texture(256, 256, makeNoise());
    gl.bindTexture(gl.TEXTURE_2D, tex.noise); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    tex.mask = null; fbo = {};
  }
  function freeSized() { for (const k of ['mask']) if (tex[k]) { gl.deleteTexture(tex[k]); tex[k] = null; } for (const k of ['a', 'b']) if (fbo[k]) { gl.deleteTexture(fbo[k].t); gl.deleteFramebuffer(fbo[k].f); fbo[k] = null; } }

  // ---------- reading the page ----------
  function readColours() {
    const cs = getComputedStyle(root);
    const wall = colour(cs.getPropertyValue('--wall').trim(), '#1d5f5a');
    const lum = 0.2126 * wall[0] + 0.7152 * wall[1] + 0.0722 * wall[2];
    const inkVar = cs.getPropertyValue('--mt-ink').trim();
    const bone = inkVar ? colour(inkVar, '#f0e3c8') : lum < 0.2 ? [0.78, 0.72, 0.58] : [0.035, 0.04, 0.045];
    const accVar = cs.getPropertyValue('--mt-accent').trim();
    const acc = colour(accVar || '#c8341d', '#c8341d');
    const onVar = cs.getPropertyValue('--mt-on-accent').trim();
    const lab = colour(onVar || '#fbeed8', '#fbeed8');
    const lamp = colour(cs.getPropertyValue('--lamp').trim() || '#ffb25a', '#ffb25a');
    const hot = lamp.map((v) => mix(v, 1, 0.55));
    cols = { wall, bone, acc, lab, lamp, hot, lum, inv: !inkVar && lum >= 0.2 ? 1 : 0 };
  }
  function glyphs(el, rgb) {
    const cs = getComputedStyle(el); const px = parseFloat(cs.fontSize);
    mctx.font = `${cs.fontStyle} ${cs.fontWeight} ${px}px ${cs.fontFamily}`;
    const asc = mctx.measureText('Hg').fontBoundingBoxAscent || px * 0.9;
    const up = cs.textTransform === 'uppercase'; const k = scaleOf(); const a = rr();
    mctx.fillStyle = rgb;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const range = document.createRange();
    for (let nd = walker.nextNode(); nd; nd = walker.nextNode()) {
      const str = nd.data;
      for (let i = 0; i < str.length; i++) {
        const ch = str[i]; if (/\s/.test(ch)) continue;
        range.setStart(nd, i); range.setEnd(nd, i + 1);
        const r = range.getBoundingClientRect(); if (!r.width) continue;
        mctx.fillText(up ? ch.toUpperCase() : ch, (r.left - a.left) / k, (r.top - a.top) / k + asc);
      }
    }
  }
  function plate(r, rad) {
    mctx.beginPath(); mctx.moveTo(r.x + rad, r.y); mctx.arcTo(r.x + r.w, r.y, r.x + r.w, r.y + r.h, rad); mctx.arcTo(r.x + r.w, r.y + r.h, r.x, r.y + r.h, rad); mctx.arcTo(r.x, r.y + r.h, r.x, r.y, rad); mctx.arcTo(r.x, r.y, r.x + r.w, r.y, rad); mctx.closePath(); mctx.fill();
  }

  function fit() {
    const cw = head.clientWidth; const ch = head.clientHeight;
    title.removeAttribute('data-wrap');
    const ok = (v) => { title.style.setProperty('--fs', `${v}px`); return title.offsetHeight <= ch + 1 && title.scrollWidth <= cw + 1; };
    let lo = 13; let hi = Math.max(14, Math.min(ch * 0.94, W * 0.36));
    if (ok(hi)) fs = hi;
    else { for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } fs = lo; if (!ok(fs)) title.setAttribute('data-wrap', ''); }
  }

  function sizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    res = dpr; const budget = 3.4e6; const px = W * Ht * res * res; if (px > budget) res *= Math.sqrt(budget / px); res = Math.max(res, 0.75);
    canvas.width = Math.max(2, Math.round(W * res)); canvas.height = Math.max(2, Math.round(Ht * res));
  }

  function layout() {
    if (destroyed) return;
    W = root.offsetWidth; Ht = root.offsetHeight; if (!W || !Ht) return;
    s = clamp(Math.sqrt(W * Ht) / 700, 0.72, 1.5);
    root.style.setProperty('--s', s.toFixed(3));
    fit();
    big = clamp(fs / (160 * s), 0.35, 1.25);
    const hb = box(head); const tb = box(title);
    rest = { x: tb.x + Math.min(tb.w, W * 0.9) * 0.34, y: hb.y + Math.min(tb.h, hb.h) * 0.34 };
    const sb = box(sw); sw4 = [sb.x + sb.w / 2, sb.y + sb.h / 2, sb.w / 2, sb.h / 2];
    if (!gl || lost) { if (!T.touched) { T.x = T.ax = rest.x; T.y = T.ay = rest.y; } paintFallback(); return; }
    sizeCanvas();
    freeSized();
    // Draw the words as three channels: big letters (red), small letters (green), the button plate (blue).
    mask.width = canvas.width; mask.height = canvas.height;
    mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.globalCompositeOperation = 'source-over'; mctx.fillStyle = '#000'; mctx.fillRect(0, 0, mask.width, mask.height);
    mctx.setTransform(canvas.width / W, 0, 0, canvas.height / Ht, 0, 0); mctx.globalCompositeOperation = 'lighter';
    mctx.textBaseline = 'alphabetic'; mctx.textAlign = 'left';
    glyphs(title, fs < 46 * s ? '#0f0' : '#f00'); glyphs(copy, '#0f0'); glyphs(goLabel, '#0f0'); glyphs(tag, '#0f0');
    mctx.fillStyle = '#00f'; plate(box(go), 5 * s);
    tex.mask = texture(mask.width, mask.height, mask);
    fbo.a = target(mask.width, mask.height); fbo.b = target(mask.width, mask.height);
    const sig = [1.5 * s * Math.max(big, 0.6) * res, 0.62 * res, 1.2 * s * res];
    gl.useProgram(blurProg); gl.viewport(0, 0, mask.width, mask.height);
    gl.uniform2f(UB.uPx, mask.width, mask.height); gl.uniform3f(UB.uSig, sig[0], sig[1], sig[2]);
    gl.uniform1i(UB.uSrc, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.a.f); gl.bindTexture(gl.TEXTURE_2D, tex.mask); gl.uniform2f(UB.uStep, 1 / mask.width, 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.b.f); gl.bindTexture(gl.TEXTURE_2D, fbo.a.t); gl.uniform2f(UB.uStep, 0, 1 / mask.height); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!T.touched && !ready) { T.x = T.ax = rest.x; T.y = T.ay = rest.y; }
    ready = true; draw();
  }

  function paintFallback() { root.style.setProperty('--tx', `${T.x}px`); root.style.setProperty('--ty', `${T.y}px`); }

  // ---------- drawing a frame ----------
  function draw() {
    if (!gl || lost || !ready || !tex.mask || !seen) return;
    const hBase = 104 * s; const hn = clamp(T.hn, 0.25, 1.4); const Hpx = hBase * hn;
    const beam = 236 * s * (o.beam / 100) * Math.pow(hn, 0.55);
    const inten = clamp(Math.pow(1 / hn, 0.85), 0.7, 1.9);
    const torchI = T.lit * mix(1, 0.14, T.room) * inten;
    const relBig = o.relief * s * big; const relSmall = (2.2 + o.relief * 0.1) * s; const relPlate = (3 + o.relief * 0.2) * s;
    const hmax = relBig + relPlate + relSmall + 8 * s + 6;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); gl.useProgram(prog);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, fbo.b.t); gl.uniform1i(U.uMask, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tex.noise); gl.uniform1i(U.uNoise, 1); gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(U.uPx, canvas.width, canvas.height); gl.uniform1f(U.uRes, canvas.width / W); gl.uniform2f(U.uSize, W, Ht); gl.uniform1f(U.uSc, s);
    gl.uniform3f(U.uTorch, T.x, T.y, Hpx); gl.uniform1f(U.uBeam, beam); gl.uniform1f(U.uTorchI, torchI); gl.uniform1f(U.uRoom, T.room);
    gl.uniform3f(U.uRel, relBig, relSmall, relPlate * (1 - 0.0));
    gl.uniform4f(U.uSw, sw4[0], sw4[1], sw4[2], sw4[3]); gl.uniform1f(U.uLever, T.lever); gl.uniform1f(U.uGoDown, T.go); gl.uniform1f(U.uHmax, hmax);
    gl.uniform3f(U.uLab, ...cols.lab); gl.uniform3f(U.uPaint, ...cols.wall); gl.uniform3f(U.uBone, ...cols.bone); gl.uniform3f(U.uAcc, ...cols.acc); gl.uniform3f(U.uLamp, ...cols.lamp); gl.uniform3f(U.uHot, ...cols.hot);
    gl.uniform1f(U.uInv, cols.inv); gl.uniform1f(U.uAmb, 0.105); gl.uniform1f(U.uFl, 0.70);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!T.shown) { T.shown = true; root.dataset.gl = 'on'; }
  }

  // ---------- motion ----------
  const spring = (x, v, a, k, z, dt) => { const c = 2 * z * Math.sqrt(k); const nv = v + (k * (a - x) - c * v) * dt; return [x + nv * dt, nv]; };
  function track(seq, t) {
    const p = seq.pts; const e = t - seq.t0;
    if (e <= p[0][0]) return { v: p[0][1], done: false };
    for (let i = 1; i < p.length; i++) if (e <= p[i][0]) { const u = (e - p[i - 1][0]) / (p[i][0] - p[i - 1][0] || 1); return { v: mix(p[i - 1][1], p[i][1], u), done: false }; }
    return { v: p[p.length - 1][1], done: true };
  }
  // The sweep: a smooth curve through points, eased at both ends.
  function sweepAt(sw0, t) {
    const e = clamp((t - sw0.t0) / sw0.ms, 0, 1); const u = e * e * (3 - 2 * e) * (sw0.pts.length - 1);
    const i = Math.min(sw0.pts.length - 2, Math.floor(u)); const f = u - i;
    const P = (j) => sw0.pts[clamp(j, 0, sw0.pts.length - 1)];
    const cr = (a, b, c, d, t2) => 0.5 * (2 * b + (-a + c) * t2 + (2 * a - 5 * b + 4 * c - d) * t2 * t2 + (-a + 3 * b - 3 * c + d) * t2 * t2 * t2);
    return { x: cr(P(i - 1)[0], P(i)[0], P(i + 1)[0], P(i + 2)[0], f), y: cr(P(i - 1)[1], P(i)[1], P(i + 1)[1], P(i + 2)[1], f), hn: mix(P(i)[2], P(i + 1)[2], f), done: e >= 1 };
  }

  function tick(t) {
    frame = 0; if (destroyed) return;
    const dt = clamp((t - (last || t - 16)) / 1000, 0.001, 0.033); last = t;
    let busy = false;
    if (seqs.after && t >= seqs.after.at) { const f = seqs.after.fn; seqs.after = null; f(t); } else if (seqs.after) busy = true;
    if (seqs.lit) { const r = track(seqs.lit, t); T.lit = r.v; if (r.done) seqs.lit = null; else busy = true; }
    if (seqs.room) { const r = track(seqs.room, t); T.room = r.v; if (r.done) seqs.room = null; else busy = true; }
    if (seqs.sweep) { const r = sweepAt(seqs.sweep, t); T.ax = r.x; T.ay = r.y; T.ah = r.hn; if (r.done) { seqs.sweep = null; T.ah = 1; } else busy = true; }
    [T.x, T.vx] = spring(T.x, T.vx, T.ax, 190, 0.78, dt);
    [T.y, T.vy] = spring(T.y, T.vy, T.ay, 190, 0.78, dt);
    [T.hn, T.vh] = spring(T.hn, T.vh, T.ah, T.ah < 0.9 ? 300 : 150, T.ah < 0.9 ? 0.85 : 0.45, dt);
    [T.lever, T.vl] = spring(T.lever, T.vl, T.al, 420, 0.5, dt);
    T.go += (T.ago - T.go) * Math.min(1, dt * 22);
    if (Math.abs(T.ax - T.x) > 0.12 || Math.abs(T.ay - T.y) > 0.12 || Math.abs(T.vx) > 0.5 || Math.abs(T.vy) > 0.5) busy = true;
    if (Math.abs(T.ah - T.hn) > 0.002 || Math.abs(T.vh) > 0.02) busy = true;
    if (Math.abs(T.al - T.lever) > 0.002 || Math.abs(T.vl) > 0.02) busy = true;
    if (Math.abs(T.ago - T.go) > 0.004) busy = true;
    if (!busy) { T.x = T.ax; T.y = T.ay; T.vx = T.vy = 0; T.hn = T.ah; T.vh = 0; T.lever = T.al; T.vl = 0; T.go = T.ago; }
    if (gl) draw(); else paintFallback();
    if (busy) schedule(); else last = 0;
  }
  function schedule() { if (!frame && seen && !destroyed) frame = requestAnimationFrame(tick); }
  function snap() { // reduced motion: arrive at once
    T.x = T.ax; T.y = T.ay; T.vx = T.vy = 0; T.hn = T.ah; T.vh = 0; T.lever = T.al; T.vl = 0; T.go = T.ago;
  }
  function wake() { if (calm.matches) { seqs.sweep = null; snap(); if (gl) draw(); else paintFallback(); } else schedule(); }
  const now = () => performance.now();

  const FLICKER_ON = [[0, 0], [60, 0.45], [120, 0], [210, 0.6], [270, 0.12], [370, 0.92], [420, 0.5], [520, 1]];
  const FLICKER_OFF = [[0, 1], [45, 0.35], [80, 0.6], [130, 0]];
  function setLights(v, quick) {
    o.lights = !!v; sw.setAttribute('aria-checked', String(o.lights)); T.al = o.lights ? 1 : 0;
    if (quick || calm.matches) { seqs.room = null; T.room = o.lights ? 1 : 0; }
    else seqs.room = { t0: now(), pts: (o.lights ? FLICKER_ON : FLICKER_OFF).map(([a, b]) => [a, o.lights ? b : mix(0, b, 1) * T.room]) };
    wake();
  }

  function intro() {
    seqs.sweep = null; T.touched = false;
    if (calm.matches) { T.lit = 1; T.x = T.ax = rest.x; T.y = T.ay = rest.y; T.hn = T.ah = 1; if (gl) draw(); return; }
    T.lit = 0; T.x = T.ax = W * 0.9; T.y = T.ay = Ht * 0.9; T.vx = T.vy = 0; T.hn = T.ah = 1;
    const t0 = now() + 260;
    seqs.lit = { t0, pts: [[0, 0], [30, 0], [70, 0.8], [130, 0.05], [230, 0.95], [300, 0.35], [390, 1]] };
    seqs.after = { at: t0 + 330, fn: () => { if (!T.touched) { T.ax = rest.x; T.ay = rest.y; } } };
    schedule();
  }

  function startSweep() {
    if (calm.matches) { T.ax = rest.x; T.ay = rest.y; snap(); if (gl) draw(); return; }
    const hb = box(head); const tb = box(title); const L = tb.x; const Rr = tb.x + Math.min(tb.w, hb.w);
    const y1 = tb.y + tb.h * 0.2; const y2 = tb.y + tb.h * 0.55; const y3 = tb.y + tb.h * 0.9;
    seqs.sweep = { t0: now(), ms: 2800, pts: [[T.x, T.y, 1], [L + (Rr - L) * 0.08, y1, 0.8], [L + (Rr - L) * 0.55, y1 + 6, 0.55], [Rr - 10, y2, 0.5], [L + (Rr - L) * 0.45, y2 + 10, 0.55], [L + 12, y3, 0.7], [rest.x, rest.y, 1]] };
    T.touched = true; schedule();
  }

  // ---------- events ----------
  function pointAt(e) { const k = scaleOf(); const a = rr(); return [(e.clientX - a.left) / k, (e.clientY - a.top) / k]; }
  function aimAt(x, y) {
    T.touched = true; keyCarry = false; seqs.sweep = null; seqs.after = null; if (T.ah < 0.9 && !pressing) T.ah = 1;
    T.ax = clamp(x, -40, W + 40); T.ay = clamp(y, -40, Ht + 40);
    if (seqs.lit) { T.lit = 1; seqs.lit = null; }
    wake();
  }
  let pressing = false;
  on(root, 'pointermove', (e) => { const [x, y] = pointAt(e); aimAt(x, y); });
  on(root, 'pointerdown', (e) => {
    const [x, y] = pointAt(e); aimAt(x, y); pressing = true; T.ah = 0.4; wake();
    const release = () => { pressing = false; T.ah = 1; T.ago = 0; wake(); };
    window.addEventListener('pointerup', release, { once: true, signal: off.signal }); window.addEventListener('pointercancel', release, { once: true, signal: off.signal });
  });
  on(go, 'pointerdown', () => { T.ago = 1; wake(); });
  on(go, 'keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { T.ago = 1; wake(); } });
  on(go, 'keyup', () => { T.ago = 0; wake(); });
  on(go, 'blur', () => { T.ago = 0; wake(); });
  on(go, 'click', startSweep);
  on(sw, 'click', () => setLights(!o.lights));
  on(root, 'focusin', (e) => {
    const el = e.target;
    if (el !== go && el !== sw) return;
    let focusVisible = true; try { focusVisible = el.matches(':focus-visible'); } catch { focusVisible = true; }
    if (!focusVisible) return;
    const b = box(el); keyCarry = true; T.touched = true; seqs.sweep = null; seqs.after = null; if (seqs.lit) { T.lit = 1; seqs.lit = null; }
    T.ax = b.x + b.w * (el === sw ? 0.28 : 0.4); T.ay = b.y + b.h * (el === sw ? 0.16 : 0.1); wake();
  });

  const ro = new ResizeObserver(() => { if (destroyed) return; cancelAnimationFrame(rzFrame); rzFrame = requestAnimationFrame(() => { layout(); if (!calm.matches) schedule(); }); });
  let rzFrame = 0;
  const io = new IntersectionObserver((en) => { seen = en[en.length - 1].isIntersecting; if (seen) { if (ready) { draw(); } schedule(); } else if (frame) { cancelAnimationFrame(frame); frame = 0; last = 0; } });
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  on(canvas, 'webglcontextrestored', () => { lost = false; try { initGL(); layout(); } catch { gl = null; root.dataset.gl = 'off'; layout(); } });

  // ---------- start ----------
  root.dataset.gl = 'off'; // until the wall is on screen, the plain page shows
  try { initGL(); } catch { gl = null; }
  readColours();
  W = root.offsetWidth; Ht = root.offsetHeight;
  const faces = ['400 100px "Gloock"', '600 16px "Schibsted Grotesk"', '700 15px "Schibsted Grotesk"'];
  const loaded = Promise.all(faces.map((f) => (document.fonts ? document.fonts.load(f).catch(() => []) : []))).then(() => (document.fonts ? document.fonts.ready : null));
  layout();
  if (gl) root.dataset.gl = 'on'; else paintFallback();
  ro.observe(root); io.observe(root);
  loaded.then(() => { if (destroyed) return; layout(); if (!T.touched) { T.x = T.ax = rest.x; T.y = T.ay = rest.y; } if (gl) draw(); if (!introDone) { introDone = true; if (gl) intro(); } });
  let introDone = false;
  if (o.lights) { T.room = 1; T.lever = T.al = 1; sw.setAttribute('aria-checked', 'true'); }
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { if (!destroyed && ready) layout(); }, { signal: off.signal });

  return {
    update(next = {}) {
      const keys = Object.keys(next);
      o = { ...o, ...next };
      readColours();
      if ('lights' in next && !!next.lights !== (sw.getAttribute('aria-checked') === 'true')) setLights(next.lights);
      layout();
      wake(); if (gl) draw();
    },
    replay() { setLights(false, true); T.lever = T.al = 0; introDone = true; intro(); },
    destroy() {
      destroyed = true; off.abort(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(rzFrame); frame = 0;
      if (gl) { freeSized(); try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* already gone */ } }
      for (const el of [root]) { el.style.removeProperty('--s'); el.style.removeProperty('--tx'); el.style.removeProperty('--ty'); delete el.dataset.gl; if (!el.getAttribute('style')) el.removeAttribute('style'); }
      title.style.removeProperty('--fs'); title.removeAttribute('data-wrap'); if (!title.getAttribute('style')) title.removeAttribute('style');
      sw.setAttribute('aria-checked', 'false');
      // A context that was lost cannot be had again from the same canvas: leave a clean one in its place.
      const clean = canvas.cloneNode(false); clean.removeAttribute('width'); clean.removeAttribute('height'); clean.removeAttribute('style'); canvas.replaceWith(clean);
    },
  };
}
