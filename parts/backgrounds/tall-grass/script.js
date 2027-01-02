// Every blade is its own ribbon, drawn in one call from nothing but its number: the shader places it, bends it and lights it.
// Wind is a field of gusts that runs across the ground; a blade leans by what the gust under its root says, and the light on a leaning blade is what shows the wind.
const SEG = 11;

const VERTEX = `#version 300 es
precision highp float; precision highp int;
uniform mat4 VP; uniform vec3 cam, fwd, rgt, upv; uniform vec2 res; uniform ivec2 grid; uniform vec4 frame;
uniform float time, wind, len; uniform vec3 sun; uniform sampler2D noise, hand; uniform vec4 handBox;
out vec3 vN; out vec3 vT; out vec3 vW; out vec4 vA; out vec4 vB; out float vC;
const vec2 WD = vec2(.94, .34);
const vec2 LODGE = vec2(2.6, 5.4);

uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float rnd(uint id, uint k) { return float(pcg(id * 2654435761u ^ (k * 2246822519u + 374761393u))) * (1. / 4294967295.); }
vec4 nz(vec2 p) { return textureLod(noise, p * (1. / 32.), 0.); }
float gust(vec2 q) { float a = dot(q, WD), b = dot(q, vec2(-WD.y, WD.x)); return nz(vec2(a * .5, b * .14 + 3.1)).r * .58 + nz(vec2(a * 1.05 + 7.7, b * .3)).g * .42; }
float lodged(vec2 p) { vec2 pc = (p - LODGE) / vec2(3.1, 1.7); return 1. - smoothstep(.45, 1., length(pc + .12 * vec2(sin(p.y * 1.3), cos(p.x * 1.1)))); }
float canopy(vec2 p) { vec4 n = nz(p * .33 + 11.); return .8 + .5 * (n.b * .62 + nz(p * .86 + 3.).a * .38 - .5); }

void main() {
  uint id = uint(gl_InstanceID);
  int seg = gl_VertexID >> 1; float side = float(gl_VertexID & 1) * 2. - 1.;
  float t = float(seg) / float(${SEG});
  float r1 = rnd(id, 1u), r2 = rnd(id, 2u), r3 = rnd(id, 3u), r4 = rnd(id, 4u), r5 = rnd(id, 5u), r6 = rnd(id, 6u), r7 = rnd(id, 7u), r8 = rnd(id, 8u), r9 = rnd(id, 9u), r10 = rnd(id, 10u);
  ivec2 cell = ivec2(gl_InstanceID % grid.x, gl_InstanceID / grid.x);
  vec2 ndc = vec2(mix(frame.x, frame.y, (float(cell.x) + r1) / float(grid.x)), mix(frame.z, frame.w, (float(cell.y) + r2) / float(grid.y)));
  vec3 ray = fwd + ndc.x * rgt + ndc.y * upv;
  vec2 p = cam.xy + ray.xy * (-cam.z / ray.z);

  // The wind: long fronts across the direction it blows, carried along at walking pace.
  vec2 q = p - WD * time * 1.0;
  float a = dot(q, WD), b = dot(q, vec2(-WD.y, WD.x));
  float g = gust(q);
  float cm = 1. - smoothstep(-.95, .4, ndc.x);
  vC = smoothstep(.42, .6, gust(q - WD * .55)) * (1. - .9 * cm);
  float gw = smoothstep(.41, .58, g) * (.9 + .1 * sin(time * .41 + a * .06)) * (1. - .45 * cm);

  // Which way it lies when nothing blows: in patches, and never quite the same as the next blade.
  vec4 nr = nz(p * .23 + vec2(5., 9.));
  float theta = atan(WD.y, WD.x) + (nr.b - .5) * 3.4 + (r3 - .5) * 2.6;
  vec2 lean = (.1 + .4 * r4) * vec2(cos(theta), sin(theta));
  float cn = canopy(p) * (1. - .2 * wind * gw);
  float wAmt = wind * (.1 + 1.45 * gw);

  // One patch that the last storm laid down.
  vec2 pc = (p - LODGE) / vec2(3.1, 1.7); float lq = lodged(p);
  float ang = -.93 + pc.x * .32 - pc.y * .2 + (r3 - .5) * .55;
  lean = mix(lean, (1.5 + .5 * r4) * vec2(cos(ang), sin(ang)), lq); vC *= 1. - .45 * lq; cn *= mix(1., .8, lq); wAmt *= 1. - .8 * lq;

  float stalk = step(r10, .004 + .045 * smoothstep(.58, .82, nz(p * .4 + 2.).a)) * (1. - lq);
  vec2 L = lean * mix(1., .5, stalk) + WD * wAmt * (.55 + .9 * r5) * mix(1., 1.45, stalk);
  vec2 hv = textureLod(hand, (p - handBox.xy) * handBox.zw, 0.).rg;
  L += hv;
  float mag = length(L) + 1e-4; vec2 dH = L / mag;
  float alpha = 1.5 * (1. - exp(-.95 * mag));
  alpha += .12 * wind * (.25 + gw) * (1. + stalk) * sin(time * (2.4 + 2.2 * r6) + r7 * 6.283 + a * 1.4);
  float broke = step(rnd(id, 11u), .03) * (1. - stalk);
  alpha = clamp(mix(alpha, 1.5, broke * .8), .03, 1.52);
  float hgt = len * cn * (.62 + .6 * pow(r8, 1.8)); hgt = mix(hgt, len * cn * (1.45 + .75 * r8), stalk) * (1. + .25 * broke);

  float ph = alpha * t, sp = sin(ph), cp = cos(ph);
  float out_ = hgt * (1. - cp) / alpha, z = hgt * sp / alpha - hgt * .05 * t * t * t * alpha;
  vec3 c0 = vec3(p + dH * out_, z);
  vec3 T = vec3(dH * sp, cp);
  vec3 Pw = vec3(-dH.y, dH.x, 0.), Nb = vec3(-dH * cp, sp);
  float tw = (r6 - .5) * 1.9 * t;
  vec3 N = Nb * cos(tw) + Pw * sin(tw), P = Pw * cos(tw) - Nb * sin(tw);
  float wd = (.038 + .03 * r5) * pow(1. - t, .62) * clamp(.5 + t * 7., .5, 1.);
  wd = mix(wd, .012 * (1. - .35 * t) + .034 * pow(sin(3.14159 * clamp((t - .8) / .2, 0., 1.)), .8), stalk);
  vec3 pos = c0 + P * side * wd * .5;

  // The canopy the low sun has to get through: how high the grass between here and the sun stands.
  vec2 sd = normalize(sun.xy); float te = sun.z / max(length(sun.xy), 1e-3); float m = -1.;
  for (int k = 0; k < 4; k++) { float d = .4 + .7 * float(k) * (1. + .32 * float(k)); vec2 pd = p + sd * d; m = max(m, len * canopy(pd) * (1. - .65 * lodged(pd)) * .9 - te * d); }

  vec4 cc = VP * vec4(c0, 1.), cs = VP * vec4(pos, 1.);
  float px = length((cs.xy / cs.w - cc.xy / cc.w) * .5 * res);
  gl_Position = cc + (cs - cc) * max(1., .62 / max(px, 1e-4));
  vN = N; vT = T; vW = pos;
  vA = vec4(t, side, r9, m);
  vB = vec4(.15 + .5 * r1, max(smoothstep(.7, 1., r9 * .5 + r4 * .3 + nr.r * .45), stalk), mix(.3 + .7 * r2, 1., stalk), gw);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec3 cam, sun, sunCol, ambCol, hazeCol, shadeC, strawC; uniform vec2 res; uniform float hazeK, calmK, wind;
in vec3 vN; in vec3 vT; in vec3 vW; in vec4 vA; in vec4 vB; in float vC; out vec4 o;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  float t = vA.x, side = vA.y, m = vA.w, fold = vB.x, dry = vB.y, wax = vB.z;
  vec3 T = normalize(vT), N = normalize(vN), P = normalize(cross(T, N));
  vec3 Nf = normalize(N + P * side * fold * 1.4);
  vec3 V = normalize(cam - vW);

  vec3 grass = mix(shadeC * 2.3, strawC, .1);
  vec3 tip = mix(grass, strawC * .96, dry);
  vec3 alb = mix(shadeC * .4, tip, smoothstep(0., .85, t));
  alb *= 1. - .25 * smoothstep(.2, 0., abs(side));

  float lit = smoothstep(m - .24, m + .1, vW.z);
  float occ = mix(.06, 1., smoothstep(0., .8, t));
  float d = dot(Nf, sun), wrap = .3;
  float fr = clamp((d + wrap) / (1. + wrap), 0., 1.), bk = clamp((-d + wrap) / (1. + wrap), 0., 1.);
  vec3 through = pow(alb, vec3(.8)) * 1.1;
  vec3 col = sunCol * lit * mix(.06, 1.8, vC) * (alb * fr + through * bk * .5) * occ;
  col += ambCol * .75 * alb * occ * (.5 + .5 * abs(Nf.z)) * (.62 + .38 * lit);

  vec3 H = normalize(sun + V); float th = dot(T, H);
  float sheen = pow(max(1. - th * th, 0.), 6.) * wax * lit * smoothstep(.15, .9, t);
  float calm = (1. - smoothstep(.12, .66, gl_FragCoord.x / res.x)) * calmK;
  col += mix(sunCol, strawC * 2.2, .6) * mix(.2, 1.5, vC) * sheen * (.07 + .18 * dry + 1.05 * vB.w * wind) * (1. - .6 * calm);

  vec2 uv = gl_FragCoord.xy / res;
  float dist = length(cam - vW);
  col = mix(col, hazeCol, 1. - exp(-max(dist - hazeK, 0.) * .16));
  col *= 1. / (1. + calm * 3.6 * dot(col, vec3(.3, .55, .15)));
  col *= 1. - .55 * pow(clamp(length((uv - vec2(.55, .55)) * vec2(1.05, 1.25)) - .3, 0., 1.), 2.);
  col = col / (1. + col * .72); float lu = dot(col, vec3(.3, .55, .15)); col = max(mix(vec3(lu), col, 1.1), 0.);
  col = pow(col * 1.62, vec3(1. / 2.2)) + (hash(gl_FragCoord.xy) - .5) / 255.;
  o = vec4(col, 1.);
}`;

const lin = (h) => [1, 3, 5].map((i) => (parseInt(String(h).slice(i, i + 2), 16) / 255) ** 2.2);
const mixv = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const smooth = (k) => k * k * (3 - 2 * k);

/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };

/** Four smooth value noises in one picture that repeats every 32 cells: the shader reads it instead of working noise out for every blade. */
function noiseTexture(gl) {
  const L = 32, S = 256, px = new Uint8Array(S * S * 4);
  for (let c = 0; c < 4; c++) {
    let s = 0x9e3779b9 * (c + 3) >>> 0; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const lat = Float32Array.from({ length: L * L }, rnd);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const fx = (x * L) / S, fy = (y * L) / S, ix = Math.floor(fx), iy = Math.floor(fy), ux = smooth(fx - ix), uy = smooth(fy - iy);
      const g = (i, j) => lat[(j % L) * L + (i % L)];
      const v = (g(ix, iy) * (1 - ux) + g(ix + 1, iy) * ux) * (1 - uy) + (g(ix, iy + 1) * (1 - ux) + g(ix + 1, iy + 1) * ux) * uy;
      px[(y * S + x) * 4 + c] = Math.round(v * 255);
    }
  }
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, S, S, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  return tex;
}

// The camera: above the field, looking down at 56 degrees, a long lens so that near and far blades differ by about half.
const PITCH = (56 * Math.PI) / 180, HEIGHT = 9, FOV = (32 * Math.PI) / 180;
const FRAME = [-1.1, 1.1, -1.4, 1.12];
const START = 21.5;

export function mount(root, options = {}) {
  let o = { hour: 68, wind: 55, shade: '#2c3413', straw: '#e0b45a', length: 100, hand: 65, ...options };
  const canvas = root.querySelector('.mt-tall-grass__field');
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) return { update() {}, destroy() {} };                       // the still in the stylesheet stays
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();

  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) { const s = gl.createShader(type); gl.shaderSource(s, code); gl.compileShader(s); gl.attachShader(program, s); }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return { update() {}, destroy() {} }; }
  const at = {}; const U = (n) => (at[n] ??= gl.getUniformLocation(program, n));
  gl.useProgram(program);
  gl.activeTexture(gl.TEXTURE0); const grain = noiseTexture(gl); gl.uniform1i(U('noise'), 0);
  gl.activeTexture(gl.TEXTURE1); const handTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, handTex); gl.uniform1i(U('hand'), 1);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);

  let frame = 0; let last = 0; let clock = START; let seen = true; let scale = 1; let count = 0; let cols = 1; let rows = 1;
  let cam = null; let box = { x0: 0, x1: 1, y0: 0, y1: 1 };
  let hw = 96; let hh = 64; let disp = new Float32Array(2); let vel = new Float32Array(2); let moving = false;
  const pointer = { on: false, x: 0, y: 0, vx: 0, vy: 0, down: false, t: 0 };

  function camera(w, h) {
    const aspect = w / h, f = 1 / Math.tan(FOV / 2), fwd = [0, Math.cos(PITCH), -Math.sin(PITCH)], up = [0, Math.sin(PITCH), Math.cos(PITCH)], C = [0, 0, HEIGHT];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const n = 0.5, far = 90, A = (far + n) / (n - far), B = (2 * far * n) / (n - far);
    const r0 = [f / aspect, 0, 0, 0], r1 = [...up.map((v) => v * f), -dot(up, C) * f], r2 = [-fwd[0] * A, -fwd[1] * A, -fwd[2] * A, dot(fwd, C) * A + B], r3 = [...fwd, -dot(fwd, C)];
    r0[3] = 0; const M = new Float32Array(16);
    for (let j = 0; j < 4; j++) { M[j * 4] = [r0, r1, r2, r3][0][j]; M[j * 4 + 1] = r1[j]; M[j * 4 + 2] = r2[j]; M[j * 4 + 3] = r3[j]; }
    const tanV = Math.tan(FOV / 2);
    return { M, fwd, C, rgt: [tanV * aspect, 0, 0], upv: up.map((v) => v * tanV) };
  }
  /** Where the line of sight through a point of the picture meets the height z of the ground. */
  function ground(nx, ny, z = 0) {
    const d = [cam.fwd[0] + nx * cam.rgt[0] + ny * cam.upv[0], cam.fwd[1] + nx * cam.rgt[1] + ny * cam.upv[1], cam.fwd[2] + nx * cam.rgt[2] + ny * cam.upv[2]], s = (z - cam.C[2]) / d[2];
    return [cam.C[0] + d[0] * s, cam.C[1] + d[1] * s];
  }
  function setGround() {
    const pts = [[FRAME[0], FRAME[2]], [FRAME[1], FRAME[2]], [FRAME[0], FRAME[3]], [FRAME[1], FRAME[3]]].map(([x, y]) => ground(x, y));
    box = { x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) };
    hw = 112; hh = Math.max(24, Math.round((hw * (box.y1 - box.y0)) / (box.x1 - box.x0)));
    disp = new Float32Array(hw * hh * 2); vel = new Float32Array(hw * hh * 2); moving = false;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, handTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, hw, hh, 0, gl.RG, gl.FLOAT, disp);
  }

  /** The hand: a push that holds while the pointer is there, and a slow spring that lets the blades come back up. */
  function stepHand(dt) {
    const force = o.hand / 100, R = 1.15 + 1.1 * force + (pointer.down ? 0.5 : 0), A = (0.5 + 2.3 * force) * (pointer.down ? 1.25 : 1), cw = (box.x1 - box.x0) / hw, ch = (box.y1 - box.y0) / hh;
    const k = 1.3, c = 2.1; let busy = false;
    let i0 = 0, i1 = -1, j0 = 0, j1 = -1;
    if (pointer.on && !calm.matches && force > 0) { i0 = Math.max(0, Math.floor((pointer.x - R - box.x0) / cw)); i1 = Math.min(hw - 1, Math.ceil((pointer.x + R - box.x0) / cw)); j0 = Math.max(0, Math.floor((pointer.y - R - box.y0) / ch)); j1 = Math.min(hh - 1, Math.ceil((pointer.y + R - box.y0) / ch)); }
    const sp = Math.hypot(pointer.vx, pointer.vy), comb = Math.min(sp / 5, 1) * 0.55, vx = sp > 1e-3 ? pointer.vx / sp : 0, vy = sp > 1e-3 ? pointer.vy / sp : 0;
    const rate = 1 - Math.exp(-dt * 11);
    for (let j = 0; j < hh; j++) for (let i = 0; i < hw; i++) {
      const n = (j * hw + i) * 2;
      let x = disp[n], y = disp[n + 1], u = vel[n], v = vel[n + 1], pushed = false;
      if (i >= i0 && i <= i1 && j >= j0 && j <= j1) {
        const dx = box.x0 + (i + 0.5) * cw - pointer.x, dy = box.y0 + (j + 0.5) * ch - pointer.y, r = Math.hypot(dx, dy);
        if (r < R) {
          const f = 1 - r / R, s = f * f * (3 - 2 * f); let tx = r > 1e-3 ? dx / r : 1, ty = r > 1e-3 ? dy / r : 0;
          tx += vx * comb; ty += vy * comb; const tl = Math.hypot(tx, ty) || 1; tx = (tx / tl) * A * s; ty = (ty / tl) * A * s;
          if (Math.hypot(tx, ty) > Math.hypot(x, y)) { x += (tx - x) * rate; y += (ty - y) * rate; u = 0; v = 0; pushed = true; }
        }
      }
      if (!pushed) { u += (-k * x - c * u) * dt; v += (-k * y - c * v) * dt; x += u * dt; y += v * dt; }
      disp[n] = x; disp[n + 1] = y; vel[n] = u; vel[n + 1] = v;
      if (Math.abs(x) + Math.abs(y) + Math.abs(u) + Math.abs(v) > 0.002) busy = true; else { disp[n] = 0; disp[n + 1] = 0; vel[n] = 0; vel[n + 1] = 0; }
    }
    pointer.vx *= Math.exp(-dt * 9); pointer.vy *= Math.exp(-dt * 9);
    if (busy || moving) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, handTex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, hw, hh, gl.RG, gl.FLOAT, disp); }
    moving = busy;
  }

  function draw() {
    const e = Math.min(1, Math.max(0, o.hour / 100)), k = smooth(e);
    const elev = ((58 - 52 * Math.pow(e, 0.85)) * Math.PI) / 180, az = [-0.93, 0.37], sun = [Math.cos(elev) * az[0], Math.cos(elev) * az[1], Math.sin(elev)];
    const shade = lin(o.shade), straw = lin(o.straw);
    const sunCol = mixv([1.0, 0.93, 0.8], [1.0, 0.56, 0.26], e).map((v) => v * (1.5 + .9 * e));
    const amb = mixv([0.2, 0.28, 0.2], [0.13, 0.17, 0.12], k).map((v) => v * 0.75 * (1 - 0.3 * e));
    const haze = mixv(shade.map((v) => v * 1.7), straw.map((v) => v * 0.05), 0.5);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
    const bg = shade.map((v) => Math.pow(v * 0.35, 1 / 2.2)); gl.clearColor(bg[0], bg[1], bg[2], 1); gl.clearDepth(1);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniformMatrix4fv(U('VP'), false, cam.M); gl.uniform3fv(U('cam'), cam.C); gl.uniform3fv(U('fwd'), cam.fwd); gl.uniform3fv(U('rgt'), cam.rgt); gl.uniform3fv(U('upv'), cam.upv);
    gl.uniform2f(U('res'), canvas.width, canvas.height); gl.uniform2i(U('grid'), cols, rows); gl.uniform4fv(U('frame'), FRAME);
    gl.uniform1f(U('time'), clock); gl.uniform1f(U('wind'), o.wind / 100); gl.uniform1f(U('len'), o.length / 100); gl.uniform3fv(U('sun'), sun);
    gl.uniform4f(U('handBox'), box.x0, box.y0, 1 / (box.x1 - box.x0), 1 / (box.y1 - box.y0));
    gl.uniform3fv(U('sunCol'), sunCol); gl.uniform3fv(U('ambCol'), amb); gl.uniform3fv(U('hazeCol'), haze); gl.uniform3fv(U('shadeC'), shade); gl.uniform3fv(U('strawC'), straw);
    gl.uniform1f(U('wind'), o.wind / 100); gl.uniform1f(U('hazeK'), 9.4); gl.uniform1f(U('calmK'), 1);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, grain); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, handTex);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (SEG + 1), count);
  }
  function tick(t) {
    const dt = Math.min(0.05, Math.max(0, t - last) / 1000); last = t; clock += dt; stepHand(dt); draw();
    frame = seen && !calm.matches ? requestAnimationFrame(tick) : 0;
  }
  const run = () => { if (calm.matches || !seen) { if (calm.matches) clock = START + 1.8; draw(); return; } if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  function fit() {
    const r = boxOf(root); if (r.width < 2 || r.height < 2) return;
    scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.max(2, Math.round(r.width * scale)); canvas.height = Math.max(2, Math.round(r.height * scale));
    cam = camera(r.width, r.height); setGround();
    const aspect = r.width / r.height, want = Math.min(56000, Math.max(12000, 26000 * (aspect / 1.6))), ratio = ((FRAME[1] - FRAME[0]) / (FRAME[3] - FRAME[2])) * aspect;
    rows = Math.max(1, Math.round(Math.sqrt(want / ratio))); cols = Math.max(1, Math.round(want / rows)); count = cols * rows;
    draw();
  }
  const toGround = (e) => { const r = canvas.getBoundingClientRect(); const nx = ((e.clientX - r.left) / r.width) * 2 - 1, ny = 1 - ((e.clientY - r.top) / r.height) * 2; return ground(nx, ny, 0.45); };
  const aim = (e) => { const [x, y] = toGround(e), now = performance.now(), dt = Math.max(0.008, (now - pointer.t) / 1000); if (pointer.on) { pointer.vx = (x - pointer.x) / dt; pointer.vy = (y - pointer.y) / dt; } pointer.x = x; pointer.y = y; pointer.t = now; pointer.on = true; run(); };
  root.addEventListener('pointermove', (e) => { if (!calm.matches) aim(e); }, { signal: off.signal });
  root.addEventListener('pointerdown', (e) => { pointer.down = true; if (!calm.matches) aim(e); }, { signal: off.signal });
  addEventListener('pointerup', () => { pointer.down = false; }, { signal: off.signal });
  root.addEventListener('pointerleave', () => { pointer.on = false; pointer.down = false; }, { signal: off.signal });
  calm.addEventListener('change', run, { signal: off.signal });
  const size = new ResizeObserver(fit); size.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); sight.observe(root);
  fit(); run();
  return {
    update(more) { o = { ...o, ...more }; if (cam) draw(); run(); },
    destroy() { off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); seen = false; gl.getExtension('WEBGL_lose_context')?.loseContext(); const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh); },
  };
}
