// A plain of clay blocks seen from above, drawn live: every block is a real box, a low sun lays shadows across its neighbours, and the pointer's weight presses blocks down.
const EL = (36 * Math.PI) / 180;                                           // how high the camera looks from
const VIEW_F = (() => { const s = Math.tan(EL) * Math.SQRT2; const n = Math.hypot(1, 1, s); return [-1 / n, -1 / n, -s / n]; })();
const VIEW_R = [-Math.SQRT1_2, Math.SQRT1_2, 0];
const VIEW_U = (() => { const [rx, ry] = VIEW_R; const [fx, fy, fz] = VIEW_F; let u = [ry * fz, -rx * fz, rx * fy - ry * fx]; if (u[2] < 0) u = u.map((v) => -v); const n = Math.hypot(...u); return u.map((v) => v / n); })();
const SUN_AZ = [0.2 / Math.hypot(0.2, 0.98), -0.98 / Math.hypot(0.2, 0.98)];   // the sun is behind and to the left of the view
const GAP = 0.03;

const VERTEX = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uCells; uniform ivec2 uGrid, uOrigin; uniform vec2 uHalf; uniform float uScale, uGap; uniform vec3 uR, uU, uF; uniform int uPass;
invariant gl_Position;
centroid out vec3 vP; flat out vec3 vN; flat out vec2 vId; flat out float vH; flat out float vAcc; flat out float vSeed;
const vec2 Q[6] = vec2[6](vec2(0,0), vec2(1,0), vec2(0,1), vec2(0,1), vec2(1,0), vec2(1,1));
void main() {
  vec2 q = Q[gl_VertexID % 6]; vec3 p, n;
  if (uPass == 0) { p = vec3((q * 2. - 1.) * 220., 0.); n = vec3(0, 0, 1); vId = vec2(0.); vH = 0.; vAcc = -1.; vSeed = 0.; }
  else {
    int face = gl_VertexID / 6;
    ivec2 c = ivec2(gl_InstanceID % uGrid.x, gl_InstanceID / uGrid.x);
    vec4 s = texelFetch(uCells, c, 0);
    float H = max(s.x + s.y, .06); vec2 cell = vec2(c + uOrigin); float a = uGap, b = 1. - uGap;
    if (face == 0) { p = vec3(cell + mix(vec2(a), vec2(b), q), H); n = vec3(0, 0, 1); }
    else if (face == 1) { p = vec3(cell.x + b, cell.y + mix(a, b, q.x), q.y * H); n = vec3(1, 0, 0); }
    else { p = vec3(cell.x + mix(a, b, q.x), cell.y + b, q.y * H); n = vec3(0, 1, 0); }
    vId = cell; vH = H; vAcc = s.a; vSeed = s.b;
  }
  vP = p; vN = n;
  gl_Position = vec4(dot(p, uR) * uScale / uHalf.x, dot(p, uU) * uScale / uHalf.y, dot(p, uF) * .002, 1.);
}`;

const FRAGMENT = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uCells; uniform ivec2 uGrid, uOrigin; uniform vec2 uHalf; uniform float uScale, uGap, uZmax, uSunI, uSunR, uCalm, uTan;
uniform vec3 uL, uClay, uAccent, uShade, uSunCol, uVeil; uniform int uDepthOnly;
centroid in vec3 vP; flat in vec3 vN; flat in vec2 vId; flat in float vH; flat in float vAcc; flat in float vSeed;
out vec4 outColor;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
float heightAt(ivec2 c) { ivec2 t = clamp(c - uOrigin, ivec2(0), uGrid - 1); vec4 s = texelFetch(uCells, t, 0); return max(s.x + s.y, .06); }
bool boxHit(vec3 o, vec3 d, ivec2 c, float H) {
  vec3 lo = vec3(vec2(c) + uGap, 0.), hi = vec3(vec2(c) + 1. - uGap, H), inv = 1. / d;
  vec3 t1 = (lo - o) * inv, t2 = (hi - o) * inv, a = min(t1, t2), b = max(t1, t2);
  float tn = max(max(a.x, a.y), a.z), tf = min(min(b.x, b.y), b.z);
  return tf > max(tn, 0.) && tn < 1e5;
}
// Walks cell by cell towards the sun and says whether a block stands in the way.
float blocked(vec3 o, vec3 d) {
  d += vec3(1e-5);
  vec2 dh = d.xy, st = sign(dh), tD = abs(1. / dh);
  ivec2 c = ivec2(floor(o.xy));
  vec2 tM = (vec2(c) + max(st, 0.) - o.xy) / dh; float tc = 0.;
  for (int i = 0; i < 34; i++) {
    if (o.z + d.z * tc > uZmax) break;
    if (boxHit(o, d, c, heightAt(c))) return 1.;
    if (tM.x < tM.y) { tc = tM.x; tM.x += tD.x; c.x += int(st.x); } else { tc = tM.y; tM.y += tD.y; c.y += int(st.y); }
  }
  return 0.;
}
float sunlit(vec3 o, vec3 n) {
  float ign = .6;
  vec3 t = normalize(cross(uL, abs(uL.z) > .9 ? vec3(1, 0, 0) : vec3(0, 0, 1))), b = cross(uL, t);
  float s = 0.;
  for (int k = 0; k < 2; k++) {
    float a = ign + float(k) * 3.1416; float r = uSunR;
    s += 1. - blocked(o + n * .004, normalize(uL + (t * cos(a) + b * sin(a)) * r));
  }
  return s * .5;
}
vec3 lin(vec3 c) { return pow(c, vec3(2.2)); }
void main() {
  if (uDepthOnly == 1) { outColor = vec4(0.); return; }
  vec3 P = vP, N = vN; bool ground = vAcc < -.5; vec2 cell = vId; float H = vH;
  float hs = hash12(cell + 3.1), hs2 = hash12(cell + 19.7), hs3 = hash12(cell + 57.3);
  bool top = N.z > .5, left = N.x > .5;
  vec2 uv; vec4 d4; vec3 nt = N; float ao = 1.;
  float w = .06;
  if (!ground) {
    if (top) { uv = P.xy - cell; d4 = vec4(uv.x - uGap, 1. - uGap - uv.x, uv.y - uGap, 1. - uGap - uv.y); }
    else if (left) { uv = vec2(P.y - cell.y, H - P.z); d4 = vec4(uv.x - uGap, 1. - uGap - uv.x, uv.y, 9.); }
    else { uv = vec2(P.x - cell.x, H - P.z); d4 = vec4(uv.x - uGap, 1. - uGap - uv.x, uv.y, 9.); }
    float wob = (vnoise(uv * 11. + cell * 5.3) - .5) * .028 + (vnoise(uv * 37. + cell) - .5) * .008;
    d4 += wob;
    vec4 bv = 1. - smoothstep(vec4(0.), vec4(w), d4);
    if (top) nt += vec3(-1, 0, 0) * bv.x + vec3(1, 0, 0) * bv.y + vec3(0, -1, 0) * bv.z + vec3(0, 1, 0) * bv.w;
    else if (left) nt += vec3(0, -1, 0) * bv.x + vec3(0, 1, 0) * bv.y + vec3(0, 0, 1) * bv.z;
    else nt += vec3(-1, 0, 0) * bv.x + vec3(1, 0, 0) * bv.y + vec3(0, 0, 1) * bv.z;
    nt = normalize(nt);
    // Contact shading where a taller neighbour crowds a block, and at the foot of every wall.
    ivec2 ci = ivec2(cell);
    if (top) {
      float oc = 1.;
      oc *= 1. - clamp((heightAt(ci + ivec2(-1, 0)) - H) * .9, 0., 1.) * (1. - smoothstep(0., .5, d4.x));
      oc *= 1. - clamp((heightAt(ci + ivec2(1, 0)) - H) * .9, 0., 1.) * (1. - smoothstep(0., .5, d4.y));
      oc *= 1. - clamp((heightAt(ci + ivec2(0, -1)) - H) * .9, 0., 1.) * (1. - smoothstep(0., .5, d4.z));
      oc *= 1. - clamp((heightAt(ci + ivec2(0, 1)) - H) * .9, 0., 1.) * (1. - smoothstep(0., .5, d4.w));
      ao = 1. - .5 * (1. - oc);
    } else {
      float hn = heightAt(ci + (left ? ivec2(1, 0) : ivec2(0, 1)));
      ao = (1. - .55 * clamp((hn - P.z) * 1.3, 0., 1.)) * mix(.5, 1., smoothstep(0., .8, P.z));
    }
  }
  // Fired clay: each block has its own depth of colour, mottled at two scales, with iron specks and pale grit.
  vec3 base = lin(vAcc > .5 ? uAccent : uClay);
  float grain = uScale * .55;
  vec2 g = ground ? P.xy : uv + cell * 1.7;
  float mott = vnoise(g * 6.) * .5 + vnoise(g * 19.) * .3 + vnoise(g * 53.) * .2;
  float fine = hash12(floor(g * grain));
  vec3 alb = base * (.84 + .3 * hs) * (.9 + .2 * mott);
  alb *= mix(vec3(1.), vec3(1.07, .97, .93), hs2 * .8);
  alb *= .94 + .1 * fine;
  alb *= 1. - .5 * step(.9935, hash12(floor(g * grain * .5) + 7.)) ;
  alb = mix(alb, alb * 1.5 + .04, step(.997, hash12(floor(g * grain * .5) + 31.)));
  if (!top && !ground) alb *= 1. + .06 * sin(uv.y * 38. + vnoise(uv * 9. + cell) * 5.);
  vec3 sh = lin(uShade);
  float lum = dot(alb, vec3(.3, .55, .15));
  vec3 col;
  if (ground) {
    float lit = sunlit(P + vec3(0, 0, .001), N);
    col = sh * .3 + sh * .5 * lit * uSunI * .6;
  } else {
    float nl = max(dot(nt, uL), 0.), fl = max(dot(N, uL), 0.);
    float sun = fl > 0. ? sunlit(P + uL * .01, N) : 0.;
    sun *= smoothstep(0., .12, fl);
    vec3 direct = uSunCol * uSunI * nl * sun;
    float sky = .5 + .5 * nt.z;
    vec3 shaded = mix(alb * sh * 5., sh * (1.1 + 3.2 * lum), .55) * (.3 + .7 * pow(sky, 1.7));
    vec3 bounce = alb * lin(uClay) * (top ? .0 : .6) * (1. - nt.z) * .5;
    col = alb * direct + (shaded * (1. - .62 * sun) + bounce * (1. - .6 * sun)) * ao;
    // a clay edge catches a touch of sheen where it faces the lamp
    col += uSunCol * pow(max(dot(nt, normalize(uL + vec3(.35, .35, .8))), 0.), 28.) * .035 * sun * (1. - abs(dot(nt, N)) * .6 + .0);
  }
  vec2 sc = gl_FragCoord.xy / (uHalf * 2.);
  col = mix(col, uVeil * (.7 + .5 * lum), uCalm * .3 * (1. - smoothstep(.04, .62, sc.x)));
  float pool = 1. - length((sc - vec2(.74, .42)) * vec2(1., 1.1)) * 1.05;
  col *= mix(.5, 1.12, smoothstep(0., .8, pool));
  col *= 1. - .22 * smoothstep(.55, 1.25, length((sc - .5) * vec2(1.25, 1.)));
  col = col / (1. + max(col - .75, 0.) * .7);
  vec3 outc = pow(clamp(col, 0., 1.), vec3(1. / 2.2));
  outc += (hash12(gl_FragCoord.xy + 11.) - .5) / 255.;
  outColor = vec4(outc, 1.);
}`;

const rgb = (h) => { const s = String(h).replace('#', ''); const t = s.length === 3 ? [...s].map((c) => c + c).join('') : s; return [0, 2, 4].map((i) => parseInt(t.slice(i, i + 2), 16) / 255); };
const hash = (x, y) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const smooth = (t) => t * t * (3 - 2 * t);
const noise = (x, y) => { const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(x - ix), fy = smooth(y - iy); const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };
const edge = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const WAVE = 38; const HOLD = 4.2; const DRAG = 3.1; const GRAV = 90; const STEP = 1 / 120;

/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size, and nothing says when that is over. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
export function mount(root, options = {}) {
  let o = { clay: '#b9462f', accent: '#348486', shadow: '#4a2540', size: 96, relief: 55, sun: 24, weight: 60, ...options };
  const canvas = root.querySelector('.mt-block-field__stage');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, powerPreference: 'high-performance' });
  if (!gl) return { update() {}, destroy() {}, replay() {} };                 // the cube pattern in the stylesheet stays
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const win = root.ownerDocument.defaultView;

  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); }
  gl.linkProgram(program); gl.useProgram(program);
  const at = {}; const U = (n) => (at[n] ??= gl.getUniformLocation(program, n));
  const empty = gl.createVertexArray(); gl.bindVertexArray(empty);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);

  let drops = 0; let W = 2, Hh = 2, scale = 0, best = 1, S = 40, nx = 2, ny = 2, i0 = 0, j0 = 0;
  let data = new Float32Array(16), vel = new Float32Array(4), wait = new Float32Array(4), fall = new Uint8Array(4);
  let slow = 0.016, zmax = 3, frame = 0, last = 0, seen = true, quiet = 0, acc = 0, clock = 0;
  const ptr = { on: false, down: false, x: 0, y: 0, moved: 0 };
  const px = { x: 0, y: 0 };

  // ---- the plain: rest heights, in block widths -------------------------------------------------
  function restHeight(i, j, sx) {
    const r = Number(o.relief) / 100; const fq = 0.034 * (Number(o.size) / 64); const amp = 0.12 + 0.88 * edge(0.16, 0.7, sx);
    const n1 = noise(i * fq + 5.3, j * fq - 2.1), n2 = noise(i * fq * 2.5 - 4, j * fq * 2.5 + 9.7);
    const ridge = 1 - Math.abs(2 * (n1 * 0.7 + n2 * 0.3) - 1);                                        // crest lines that run across the plain
    let h = 0.95 + r * amp * Math.pow(Math.max(0, ridge - 0.28) / 0.72, 1.35) * 7.4;
    h = 0.95 + Math.floor((h - 0.95) / 0.7) * 0.7 + (h - 0.95) % 0.7 * 0.05;                              // it climbs in shelves
    if (hash(i + 7, j - 3) > 0.96) h += r * amp * 0.5;                  // a few blocks that did not settle with the rest
    if (hash(i - 11, j + 5) > 0.99 && sx > 0.55) h += r * (2.8 + hash(i, j) * 2.6);                       // a few monoliths on the open side
    return Math.max(0.3, Math.round(h * 20) / 20);
  }
  function plain() {
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = i0 + x, j = j0 + y, k = (y * nx + x) * 4;
      const sx = ((-(i + 0.5) + (j + 0.5)) * Math.SQRT1_2 * S + W / 2) / W;
      data[k] = restHeight(i, j, sx); data[k + 2] = hash(i, j * 3 + 1); data[k + 3] = hash(i + 100, j - 40) < 0.1 ? 1 : 0;
    }
  }
  function canvasSize(next) {
    const rect = boxOf(root); scale = next;
    W = Math.max(2, Math.round(rect.width * scale)); Hh = Math.max(2, Math.round(rect.height * scale)); canvas.width = W; canvas.height = Hh;
    S = (Number(o.size) * scale) / Math.SQRT2; gl.viewport(0, 0, W, Hh);
  }
  function layout() {
    best = Math.min(devicePixelRatio || 1, 1.75); canvasSize(Math.min(scale, best) || best);
    const reach = Math.SQRT1_2 * (W / 2 / S + Hh / 2 / (S * Math.sin(EL))) + 7;
    nx = ny = Math.min(220, Math.ceil(reach * 2)); i0 = j0 = -Math.floor(nx / 2);
    data = new Float32Array(nx * ny * 4); vel = new Float32Array(nx * ny); wait = new Float32Array(nx * ny); fall = new Uint8Array(nx * ny);
    plain();
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, nx, ny, 0, gl.RGBA, gl.FLOAT, data);
  }
  function intro() {
    clock = 0;
    for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const k = y * nx + x, i = i0 + x, j = j0 + y;
      const sx = ((-(i + 0.5) + (j + 0.5)) * Math.SQRT1_2 * S + W / 2) / W; const sy = 0.5 - ((-(i + 0.5) - (j + 0.5)) * Math.SQRT1_2 * S * Math.sin(EL)) / Hh;
      data[k * 4 + 1] = 1.15; vel[k] = 0; fall[k] = 0; wait[k] = 0.03 + (sx * 0.5 + (1 - sy) * 0.5) * 0.42 + hash(i, j) * 0.06;
    }
  }
  function flat() { for (let k = 0; k < nx * ny; k++) { data[k * 4 + 1] = 0; vel[k] = 0; wait[k] = 0; fall[k] = 0; } }

  // ---- the weight: a wave across the plain, and the pointer's dent --------------------------------
  const cellAt = (x, y) => Math.min(ny - 1, Math.max(0, y - j0)) * nx + Math.min(nx - 1, Math.max(0, x - i0));
  const topAt = (x, y) => { const k = cellAt(x, y) * 4; return Math.max(0.06, data[k] + data[k + 1]); };
  // The block under a spot of the screen, found the way the picture is: step through the cells along the line of sight.
  function pick(cx, cy) {
    const sx = (cx - W / 2) / S, sy = (cy - Hh / 2) / S; const [fx, fy, fz] = VIEW_F;
    const ox = VIEW_R[0] * sx + VIEW_U[0] * sy, oy = VIEW_R[1] * sx + VIEW_U[1] * sy, oz = VIEW_R[2] * sx + VIEW_U[2] * sy;
    const t0 = (zmax - oz) / fz; let x = ox + fx * t0, y = oy + fy * t0, z = zmax;
    let cxn = Math.floor(x), cyn = Math.floor(y); const stx = Math.sign(fx), sty = Math.sign(fy);
    let tx = ((stx > 0 ? cxn + 1 : cxn) - x) / fx, ty = ((sty > 0 ? cyn + 1 : cyn) - y) / fy; const dx = Math.abs(1 / fx), dy = Math.abs(1 / fy); let t = 0;
    for (let n = 0; n < 60; n++) {
      const H = topAt(cxn, cyn); const zt = zmax + fz * t;
      if (zt <= 0) break;
      const lo = [cxn + GAP, cyn + GAP, 0], hi = [cxn + 1 - GAP, cyn + 1 - GAP, H]; const d = [fx, fy, fz], p = [x, y, z]; let a = -1e9, b = 1e9;
      for (let q = 0; q < 3; q++) { const t1 = (lo[q] - p[q]) / d[q], t2 = (hi[q] - p[q]) / d[q]; a = Math.max(a, Math.min(t1, t2)); b = Math.min(b, Math.max(t1, t2)); }
      if (b > Math.max(a, 0)) return [x + fx * Math.max(a, 0), y + fy * Math.max(a, 0)];
      if (tx < ty) { t = tx; tx += dx; cxn += stx; } else { t = ty; ty += dy; cyn += sty; }
    }
    const tg = -z / fz; return [x + fx * tg, y + fy * tg];
  }
  function step(dt) {
    const n = nx * ny; const wf = o.weight / 100; const depth = ptr.on ? (ptr.down ? 0.45 + 1.1 * wf : 0.25 + 0.75 * wf) : 0;
    const sigma = ptr.down ? 1.4 : 0.95; let moving = 0; zmax = 0.3;
    for (let k = 0; k < n; k++) {
      if (wait[k] > 0) { wait[k] -= dt; if (wait[k] <= 0) { fall[k] = 1; vel[k] = 0; } moving = 1; continue; }
      if (fall[k]) { vel[k] -= GRAV * dt; moving = 1; continue; }
      const x = k % nx, y = (k / nx) | 0, c = data[k * 4 + 1];
      const side = (kk) => (wait[kk] > 0 || fall[kk] ? c : data[kk * 4 + 1]);
      const lap = side(x > 0 ? k - 1 : k) + side(x < nx - 1 ? k + 1 : k) + side(y > 0 ? k - nx : k) + side(y < ny - 1 ? k + nx : k) - 4 * c;
      vel[k] += (WAVE * lap - HOLD * c - DRAG * vel[k]) * dt;
    }
    if (ptr.on) {
      const rr = Math.ceil(sigma * 3); const cx = Math.floor(ptr.x), cy = Math.floor(ptr.y);
      for (let y = cy - rr; y <= cy + rr; y++) for (let x = cx - rr; x <= cx + rr; x++) {
        if (x < i0 || y < j0 || x >= i0 + nx || y >= j0 + ny) continue; const k = (y - j0) * nx + (x - i0);
        if (wait[k] > 0 || fall[k]) continue;
        const wgt = Math.exp(-((x + 0.5 - ptr.x) ** 2 + (y + 0.5 - ptr.y) ** 2) / (2 * sigma * sigma));
        vel[k] += wgt * (70 * (-depth - data[k * 4 + 1]) - 9 * vel[k]) * dt;
      }
    }
    let fast = 0;
    for (let k = 0; k < n; k++) {
      if (wait[k] > 0) { zmax = Math.max(zmax, data[k * 4] + data[k * 4 + 1]); continue; }
      let h = data[k * 4 + 1] + vel[k] * dt;
      if (fall[k] && h <= 0) {
        const s = -vel[k]; h = 0; vel[k] = s * 0.09; fall[k] = 0;
        const x = k % nx, y = (k / nx) | 0; for (const kk of [x > 0 ? k - 1 : -1, x < nx - 1 ? k + 1 : -1, y > 0 ? k - nx : -1, y < ny - 1 ? k + nx : -1]) if (kk >= 0 && !wait[kk] && !fall[kk]) vel[kk] -= s * 0.04;
      }
      const floor = -(data[k * 4] - 0.12); if (h < floor) { h = floor; if (vel[k] < 0) vel[k] = 0; } if (h > 1.4) { h = 1.4; if (vel[k] > 0) vel[k] = 0; }
      data[k * 4 + 1] = h; if (Math.abs(vel[k]) > 0.06) fast = 1; zmax = Math.max(zmax, data[k * 4] + h);
    }
    return moving || fast;
  }

  // ---- drawing ---------------------------------------------------------------------------------
  function paint() {
    const el = (Number(o.sun) * Math.PI) / 180; const L = [SUN_AZ[0] * Math.cos(el), SUN_AZ[1] * Math.cos(el), Math.sin(el)];
    gl.bindVertexArray(empty); gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, nx, ny, gl.RGBA, gl.FLOAT, data);
    gl.uniform1i(U('uCells'), 0); gl.uniform2i(U('uGrid'), nx, ny); gl.uniform2i(U('uOrigin'), i0, j0); gl.uniform2f(U('uHalf'), W / 2, Hh / 2);
    gl.uniform1f(U('uScale'), S); gl.uniform1f(U('uGap'), GAP); gl.uniform3fv(U('uR'), VIEW_R); gl.uniform3fv(U('uU'), VIEW_U); gl.uniform3fv(U('uF'), VIEW_F);
    gl.uniform1f(U('uZmax'), zmax + 0.05); gl.uniform3fv(U('uL'), L); gl.uniform1f(U('uSunI'), Math.min(3., 0.9 / Math.sin(el))); gl.uniform1f(U('uSunR'), 0.03);
    const clay = rgb(o.clay);
    gl.uniform3fv(U('uClay'), clay); gl.uniform3fv(U('uAccent'), rgb(o.accent)); gl.uniform3fv(U('uShade'), rgb(o.shadow)); gl.uniform3fv(U('uSunCol'), [1, 0.8, 0.55]);
    gl.uniform3fv(U('uVeil'), clay.map((v, i) => (v ** 2.2) * 0.5 + rgb(o.shadow)[i] ** 2.2 * 0.5)); gl.uniform1f(U('uCalm'), 1); gl.uniform1f(U('uTan'), Math.tan(el));
    gl.clearColor(0.1, 0.05, 0.07, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // depth first, so the lit and shadowed shading runs once per pixel and not once per layer of blocks
    gl.colorMask(false, false, false, false); gl.uniform1i(U('uDepthOnly'), 1);
    gl.uniform1i(U('uPass'), 0); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.uniform1i(U('uPass'), 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, nx * ny);
    gl.colorMask(true, true, true, true); gl.uniform1i(U('uDepthOnly'), 0); gl.depthMask(false);
    gl.uniform1i(U('uPass'), 0); gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.uniform1i(U('uPass'), 1); gl.drawArraysInstanced(gl.TRIANGLES, 0, 18, nx * ny);
    gl.depthMask(true);
  }
  function settleAll() {                                                 // the last hair of movement is dropped so the plain comes to a true rest
    for (let k = 0; k < nx * ny; k++) { vel[k] = 0; if (!ptr.on && Math.abs(data[k * 4 + 1]) < 0.08) data[k * 4 + 1] = 0; }
  }
  function tick(t) {
    const raw = (t - last) / 1000; const dt = Math.min(0.1, raw); last = t; acc += dt; let busy = 0;
    slow = slow * 0.85 + raw * 0.15;                                            // a slow machine gets fewer pixels, not a slower plain
    drops = drops * 0.965 + (raw > 0.022 && raw < 0.2 ? 0.035 : 0); // the share of frames that came late over about half a second
    if ((slow > 0.03 || drops > 0.09) && scale > best * 0.5) { canvasSize(scale * 0.85); slow = 0.02; drops = 0; } else if (slow < 0.011 && scale < best) { canvasSize(Math.min(best, scale * 1.1)); slow = 0.02; }
    let guard = 0; while (acc >= STEP && guard++ < 12) { acc -= STEP; busy = step(STEP) || busy; } acc = Math.min(acc, STEP);
    paint();
    quiet = busy || (ptr.on && t - ptr.moved < 120) ? 0 : quiet + 1;
    frame = seen && quiet < 3 ? requestAnimationFrame(tick) : 0;
    if (!frame && !calm.matches) { settleAll(); paint(); }
  }
  function run() { if (calm.matches || !seen) { paint(); return; } if (!frame) { last = performance.now(); acc = 0; quiet = 0; frame = requestAnimationFrame(tick); } }

  // ---- the pointer ----------------------------------------------------------------------------
  function aim(e) {
    const r = canvas.getBoundingClientRect(); const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (!inside) return false;
    const [x, y] = pick((e.clientX - r.left) * scale, (r.height - (e.clientY - r.top)) * scale); ptr.x = x; ptr.y = y; ptr.moved = performance.now(); return true;
  }
  const lift = () => { if (ptr.on || ptr.down) { ptr.on = false; ptr.down = false; run(); } };
  win.addEventListener('pointermove', (e) => { if (calm.matches) return; if (e.pointerType === 'touch' && !ptr.down) return; if (aim(e)) { ptr.on = true; run(); } else lift(); }, { signal: off.signal, passive: true });
  win.addEventListener('pointerdown', (e) => { if (calm.matches || e.button > 0) return; if (aim(e)) { ptr.on = true; ptr.down = true; run(); } }, { signal: off.signal, passive: true });
  win.addEventListener('pointerup', (e) => { if (ptr.down) { ptr.down = false; if (e.pointerType === 'touch') ptr.on = false; run(); } }, { signal: off.signal, passive: true });
  win.addEventListener('pointercancel', lift, { signal: off.signal, passive: true });
  root.ownerDocument.documentElement.addEventListener('pointerleave', lift, { signal: off.signal, passive: true });
  win.addEventListener('blur', lift, { signal: off.signal });
  calm.addEventListener('change', () => { if (calm.matches) { flat(); ptr.on = ptr.down = false; } run(); }, { signal: off.signal });

  let lastW = 0, lastH = 0;
  const size = new ResizeObserver(() => { const r = boxOf(root); if (Math.round(r.width) === lastW && Math.round(r.height) === lastH) return; lastW = Math.round(r.width); lastH = Math.round(r.height); layout(); flat(); zmax = 0.3 + 2.6; paint(); run(); });
  size.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); sight.observe(root);
  layout(); { const r = boxOf(root); lastW = Math.round(r.width); lastH = Math.round(r.height); }
  const begin = () => { if (calm.matches) { flat(); zmax = 5; } else intro(); zmax = 4; paint(); run(); };
  begin();
  return {
    update(more) {
      const before = { size: o.size, relief: o.relief }; o = { ...o, ...more };
      if (o.size !== before.size) { layout(); flat(); } else if (o.relief !== before.relief) plain();
      zmax = 0.3; for (let k = 0; k < nx * ny; k++) zmax = Math.max(zmax, data[k * 4] + data[k * 4 + 1]);
      paint(); run();
    },
    replay() { flat(); begin(); },
    destroy() { off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); frame = 0; seen = false; gl.getExtension('WEBGL_lose_context')?.loseContext(); const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh); },
  };
}
