// Raked sand. A height field lives in a texture. Every rake stroke is stamped into it (five grooves, ridges between them, the old pattern buried
// inside the width of the tool), and a second pass lights that field from a low sun: slope for the lit and shaded sides, a short march towards the
// sun for the shadows, grain at one pixel. Three stones are drawn live as rock (their own height field, normals, shadow march) and the rings round
// them are raked by the same stamp that the pointer uses.
const COMMON = `
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
float lump(float th, vec4 b) { return 1. + .07 * sin(2. * th + b.z) + .035 * sin(3. * th + b.w) + .016 * sin(5. * th + b.z * 2.3 + b.w); }`;

const VERTEX = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

// 1. The stones and pebbles as one height field (px), the distance to the nearest outline, and the darkening where a stone meets the sand.
const TERRAIN = `#version 300 es
precision highp float;
uniform vec4 stA[3]; uniform vec4 stB[3]; uniform int nSt; uniform vec4 peb[10]; uniform int nPeb;
out vec4 o;
${COMMON}
void main() {
  vec2 p = gl_FragCoord.xy; float h = 0., dist = 300., ao = 1., hb = 0.;
  for (int i = 0; i < 3; i++) {
    if (i >= nSt) break;
    vec4 a = stA[i], b = stB[i];
    vec2 d = p - a.xy; float cr = cos(b.x), sr = sin(b.x); d = vec2(cr * d.x + sr * d.y, -sr * d.x + cr * d.y);
    vec2 q = d / a.zw; float rho = length(q) / lump(atan(q.y, q.x), b), Rm = sqrt(a.z * a.w);
    float out_ = (rho - 1.) * Rm; dist = min(dist, out_);
    ao *= 1. - .66 * exp(-max(out_, 0.) / (.5 * b.y + 1.));
    if (rho < 1.25) {
      float k = 1. - pow(rho, 2.3), dome = b.y * pow(max(k, 0.), .55);
      float rough = fbm(p / (Rm * .34) + float(i) * 7.3) - .5, fine = fbm(p / (Rm * .08) + float(i) * 3.1) - .5;
      float rid = 1. - abs(2. * fbm(p / (Rm * .5) + float(i) * 2.9) - 1.);
      h = max(h, dome * (1. + .20 * rough + .22 * (rid - .5)) + b.y * .035 * fine * smoothstep(0., .25, k));
    }
  }
  for (int i = 0; i < 10; i++) {
    if (i >= nPeb) break;
    vec4 c = peb[i]; float d = length(p - c.xy);
    float hh = c.w * sqrt(max(1. - d * d / (c.z * c.z), 0.)); hb = max(hb, hh); h = max(h, hh);
    dist = min(dist, d - c.z); ao *= 1. - .5 * exp(-max(d - c.z, 0.) / (c.w * .7 + .5));
  }
  o = vec4(h, min(dist, 300.), ao, hb >= h - .01 && hb > .05 ? 1. : 0.);
}`;

// 2. What does not change while you rake: how much sun reaches each pixel past the stones, and the rock itself, lit.
const BAKE = `#version 300 es
precision highp float;
uniform sampler2D th; uniform vec2 size; uniform vec3 sun, Ld, stoneA, sandA, sunCol, skyCol;
uniform float sunI, skyI, sinE, Fl, maxH, unit, expo;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
${COMMON}
float T(vec2 p) { return texture(th, p / size).r; }
void main() {
  vec2 p = gl_FragCoord.xy; vec4 t = texelFetch(th, ivec2(p), 0); float hp = t.r;
  float vis = 1., jit = hash12(p), reach = maxH / sun.z + 8.;
  for (int i = 0; i < 34; i++) {
    float u = (float(i) + jit) / 34., tt = 1.2 + u * u * reach; vec2 q = p + sun.xy * tt;
    if (q.x < 0. || q.y < 0. || q.x > size.x || q.y > size.y) continue;
    vis = min(vis, 1. - smoothstep(-.5, .8 + tt * .03, T(q) - (hp + tt * sun.z)));
  }
  vec4 col = vec4(0.);
  float cover = smoothstep(.18, 1.3, hp);
  if (cover > 0.) {
    vec2 g = vec2(T(p + vec2(1, 0)) - T(p - vec2(1, 0)), T(p + vec2(0, 1)) - T(p - vec2(0, 1))) * .5; g = clamp(g, -3., 3.);
    vec2 gp = floor(p);
    g += (vec2(vnoise(p * .55 + 1.7), vnoise(p * .55 + 9.1)) - .5) * .5 + (vec2(hash12(gp), hash12(gp + 7.7)) - .5) * .3;
    vec3 n = normalize(vec3(-g, 1.));
    vec3 alb = stoneA * (.55 + .6 * fbm(p / (unit * 4.)));
    float tone = fbm(p / (unit * 1.7) + 3.3);
    alb *= mix(vec3(1.), vec3(1.3, 1.08, .86), smoothstep(.5, .78, tone));
    float sp = hash12(floor(p * .8));
    alb *= 1. + 1.5 * step(.972, sp) - .55 * step(sp, .035);
    float dust = smoothstep(.55, .93, n.z) * smoothstep(.5, .8, fbm(p / (unit * .9) + 8.));
    alb = mix(alb, sandA * .8, dust * .22);
    alb = mix(alb, mix(stoneA * 5., sandA * .62, .55) * (.8 + .5 * fbm(p / 3.)), t.a);
    float nl = max(dot(n, Ld), 0.), foot = .5 + .5 * smoothstep(0., maxH * .55, hp);
    vec3 E = sunCol * sunI * nl * vis + skyCol * skyI * (.4 + .6 * n.z) * foot + sandA * sunI * sinE * (1. - n.z) * .32 * (.5 + .5 * vis);
    vec3 c = alb * E / Fl;
    c += sunCol * pow(max(dot(n, normalize(Ld + vec3(0, 0, 1))), 0.), 26.) * .05 * vis * sunI * .35;
    col = vec4(c * expo, cover);
  }
  o0 = col; o1 = vec4(vis, t.b, t.g, 1.);
}`;

// 3. One stamp into the height field: the rake (five tines), a heap, or one sweep of the board. The field is read from a snapshot, so a stamp
// that is applied twice gives the same sand: the tool does not add to the old pattern, it replaces it inside its width.
const STAMP = `#version 300 es
precision highp float;
uniform sampler2D src, terr; uniform int mode; uniform vec2 P0, dir;
uniform float len, cs, s, ext, kap, elong, bank;
uniform vec2 amp; uniform float tamp[5], tamp2[5]; uniform vec4 heap, swA, swB;
out vec4 o;
${COMMON}
void main() {
  ivec2 ip = ivec2(gl_FragCoord.xy); vec4 old = texelFetch(src, ip, 0); vec4 T = texelFetch(terr, ip, 0); vec2 p = gl_FragCoord.xy;
  float h = old.r;
  if (T.r > .4) { o = old; return; }
  if (mode == 0) {
    vec2 nL = vec2(-dir.y, dir.x), v = p - P0; float t = dot(v, dir), l = dot(v, nL);
    if (abs(kap) > 1e-5) { float rho = 1. / kap; vec2 C = P0 + nL * rho, a = P0 - C, b = p - C; t = atan(a.x * b.y - a.y * b.x, dot(a, b)) * rho; l = sign(rho) * (abs(rho) - length(b)); }
    if (t < -ext || t > len + ext) { o = old; return; }
    float tt = clamp(t / len, 0., 1.), a = mix(amp.x, amp.y, tt), w = .17 * s, wr = .2 * s, trench = 0., ridge = 0.;
    for (int k = 0; k < 5; k++) { float d = l - (float(k) - 2.) * s * cs; trench += mix(tamp[k], tamp2[k], tt) * exp(-d * d / (2. * w * w)); }
    for (int j = 0; j < 6; j++) {
      float d = l - (float(j) - 2.5) * s * cs, ka = j > 0 ? mix(tamp[j - 1], tamp2[j - 1], tt) : 0., kb = j < 5 ? mix(tamp[j], tamp2[j], tt) : 0.;
      ridge += .85 * .5 * (ka + kb) * exp(-d * d / (2. * wr * wr));
    }
    float crumb = vnoise(p * 2.1 / s) + .5 * vnoise(p * 5.3 / s) - .75, side = 2.5 * s * cs + bank * crumb * .55 * s;
    ridge += bank * (.75 + .7 * crumb) * exp(-pow((abs(l) - 2.62 * s) / (.3 * s), 2.));
    float zone = 1. - smoothstep(side, side + (.45 + .5 * bank) * s, abs(l));
    zone *= smoothstep(0., .25, a) * smoothstep(.1 * s, .42 * s, T.g);
    float prof = a * (ridge - trench);
    h = mix(h, prof, zone);
  } else if (mode == 1) {
    vec2 v = p - heap.xy; float al = dot(v, dir) / elong, la = dot(v, vec2(-dir.y, dir.x));
    h = max(h, heap.w * exp(-(al * al + la * la) / (2. * heap.z * heap.z)));
  } else {
    float mid = swB.z * .5, xb1 = swA.y + swA.z * (p.y - mid), xb0 = swA.x + swA.z * (p.y - mid);
    float scrape = swB.w * (vnoise(vec2(p.x * .02, p.y * .55)) - .5) * 2.;
    if (p.x > xb0 - 1. && p.x <= xb1) h = scrape;
    float q = (p.x - xb1) / swA.w;
    if (q > 0. && q < 1.4) {
      float lump = 1. + .4 * (vnoise(vec2(p.y * .05, swB.y)) - .5) * 2. + .15 * (vnoise(vec2(p.y * .31, swB.y + 4.)) - .5);
      float pile = swB.x * lump * pow(max(1. - q, 0.), 1.7) * smoothstep(0., .04, q);
      h = mix(h, pile + scrape, smoothstep(1.15, .9, q));
    }
  }
  o = vec4(h, 0., 0., 1.);
}`;

// 4. The picture: sand lit by the field, the rock from the bake, the board that sweeps.
const FINAL = `#version 300 es
precision highp float;
uniform sampler2D hm, rk, vs; uniform vec2 size, bshift; uniform vec3 sun, Ld, sandA, sunCol, skyCol, boardA;
uniform float sunI, skyI, Fl, expo, depthPx, glintK; uniform vec4 board;
out vec4 outc;
${COMMON}
float Hs(vec2 p) { return texture(hm, p / size).r * depthPx; }
float inBoard(vec2 q) { float xb = board.x + board.y * (q.y - size.y * .5); return 1. - smoothstep(board.z - 1.2, board.z + 1.2, abs(q.x - xb)); }
void main() {
  vec2 p = gl_FragCoord.xy, uv = p / size; ivec2 ip = ivec2(p); vec2 gp = floor(p);
  float h0 = Hs(p);
  vec2 g = vec2(Hs(p + vec2(1, 0)) - Hs(p - vec2(1, 0)), Hs(p + vec2(0, 1)) - Hs(p - vec2(0, 1))) * .5;
  float pit = (Hs(p + vec2(3, 0)) + Hs(p - vec2(3, 0)) + Hs(p + vec2(0, 3)) + Hs(p - vec2(0, 3))) * .25 - h0;
  float ao = 1. - .55 * clamp(pit / (depthPx * .7 + .02), -.3, 1.);
  float r1 = hash12(gp), r2 = hash12(gp + 37.2);
  g += (vec2(r1, r2) - .5) * .17;
  vec3 n = normalize(vec3(-g, 1.));
  float sh = 1., jit = hash12(gp + 5.);
  for (int i = 0; i < 13; i++) { float t = 1.4 + (float(i) + jit) * 3.1; sh = min(sh, 1. - smoothstep(-.35, .5 + .02 * t, Hs(p + sun.xy * t) - (h0 + t * sun.z))); }
  vec4 V = texelFetch(vs, ip, 0);
  float D = clamp(.5 - dot((uv - .5) * size / max(size.x, size.y), sun.xy) * 1.15, 0., 1.);
  float fo = mix(1.42, .5, smoothstep(.04, .96, D));
  vec3 alb = sandA * (1. + (r1 - .5) * .085 + (vnoise(p / 2.4) - .5) * .06 + (vnoise(p / 7.1) - .5) * .05 + (fbm(p / 240.) - .5) * .16);
  float NdL = max(dot(n, Ld), 0.);
  vec3 sky = skyCol * skyI * (.5 + .5 * n.z + .16 * dot(n.xy, sun.xy)) * ao * V.g;
  vec3 sunE = sunCol * sunI * NdL * sh * V.r * fo;
  vec3 col = alb * (sunE + sky) / Fl;
  vec3 shade = alb * sky / Fl;
  float spark = step(.9972, hash12(gp + 3.7));
  col += spark * glintK * sunCol * smoothstep(.15, .7, NdL) * sh * V.r * fo;
  vec4 R = texelFetch(rk, ip, 0);
  col = mix(col, R.rgb * mix(1., fo, .8), R.a); shade = mix(shade, R.rgb * .12, R.a);
  if (board.w > 0.) {
    float inB = inBoard(p), shd = inBoard(p + bshift);
    col = mix(col, shade, shd * (1. - inB) * .9);
    float xb = board.x + board.y * (p.y - size.y * .5), u = clamp((p.x - xb) / board.z, -1.2, 1.2);
    float bev = smoothstep(.6, 1., abs(u));
    vec3 bn = normalize(vec3(sign(u) * bev * 1.2, 0., 1.));
    float gr = vnoise(vec2(u * 11., p.y * .018)) * .55 + vnoise(vec2(u * 38., p.y * .005)) * .45;
    vec3 ba = boardA * (.8 + .42 * gr) * (1. - .22 * smoothstep(.85, 1., abs(u)));
    vec3 bE = sunCol * sunI * max(dot(bn, Ld), 0.) * fo + skyCol * skyI * (.6 + .4 * bn.z);
    vec3 bc = ba * bE / Fl;
    bc += sunCol * pow(max(dot(bn, normalize(Ld + vec3(0, 0, 1))), 0.), 48.) * .5;
    col = mix(col, bc, inB);
  }
  col *= expo;
  col = 1. - exp(-1.55 * col);
  col = pow(col, vec3(1. / 2.2));
  col += (hash12(p + .5) - .5) / 255.;
  outc = vec4(col, 1.);
}`;

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const step01 = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lum = (c) => .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const wrap = (a) => { while (a > Math.PI) a -= TAU; while (a < -Math.PI) a += TAU; return a; };

// Where the stones stand (fractions of the box, measured from its top left), how big, how tall.
const STONES = [
  { fx: .945, fy: .635, r: .108, asp: 1.16, rot: .42, h: 1.02, f2: 1.1, f3: 4.2 },
  { fx: .012, fy: .31, r: .078, asp: 1.1, rot: -.55, h: .92, f2: 3.4, f3: .7 },
  { fx: .742, fy: .125, r: .05, asp: 1.22, rot: 1.15, h: .8, f2: 5.1, f3: 2.4 },
];
const PEBBLES = [[.835, .71, .0048], [.865, .78, .003], [.058, .435, .004], [.088, .41, .0028], [.7, .2, .0035], [.652, .93, .0042], [.31, .07, .003], [.52, .55, .0026]];
const ELEV = 15 * Math.PI / 180;
const SUN_COL = [1, .86, .68]; const SKY_COL = [.27, .31, .42]; const SUN_I = 3.4; const SKY_I = .34;
const FLAT = lum([SUN_COL[0] * SUN_I * Math.sin(ELEV) + SKY_COL[0] * SKY_I, SUN_COL[1] * SUN_I * Math.sin(ELEV) + SKY_COL[1] * SKY_I, SUN_COL[2] * SUN_I * Math.sin(ELEV) + SKY_COL[2] * SKY_I]);

/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };

export function mount(root, options = {}) {
  let o = { light: 315, depth: 60, grooves: 100, smooth: false, ...options };
  const canvas = root.querySelector('.mt-raked-sand__sand');
  const button = root.querySelector('.mt-raked-sand__smooth');
  const label = button ? button.textContent : '';
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  const half = gl && (gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); swatch.canvas.width = swatch.canvas.height = 1;
  const linear = (css, fallback) => { swatch.fillStyle = fallback; swatch.fillStyle = String(css).trim() || fallback; swatch.fillRect(0, 0, 1, 1); const d = swatch.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]].map((v) => Math.pow(v / 255, 2.2)); };
  let frame = 0;
  const api = { update() {}, destroy() { off.abort(); } };
  if (button) {
    const toggle = (value) => { o.smooth = value; button.textContent = value ? 'Rake it again' : label; };
    button.addEventListener('click', () => { const value = !o.smooth; toggle(value); if (value) levelIt(); else rakeAgain(); root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { smooth: value }, own: true } })); }, { signal: off.signal });
    api.toggle = toggle;
  }
  let levelIt = () => {}; let rakeAgain = () => {};
  if (!gl || !half) return { update() {}, destroy() { off.abort(); } };

  const prog = (fragment) => {
    const p = gl.createProgram();
    for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]]) { const sh = gl.createShader(type); gl.shaderSource(sh, code); gl.compileShader(sh); gl.attachShader(p, sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) root.dataset.fault = gl.getShaderInfoLog(sh).slice(0, 300); }
    gl.linkProgram(p); const at = {};
    return { p, u: (n) => (at[n] ??= gl.getUniformLocation(p, n)) };
  };
  const terrainP = prog(TERRAIN); const bakeP = prog(BAKE); const stampP = prog(STAMP); const finalP = prog(FINAL);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  const tex = (w, h, filter = gl.LINEAR) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return t;
  };
  const target = (...textures) => { const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); textures.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0)); return f; };
  let tHeight; let tSnap; let tTerrain; let tRock; let tSun; let fHeight; let fSnap; let fTerrain; let fBake;
  const free = () => { for (const t of [tHeight, tSnap, tTerrain, tRock, tSun]) if (t) gl.deleteTexture(t); for (const f of [fHeight, fSnap, fTerrain, fBake]) if (f) gl.deleteFramebuffer(f); };

  let W = 2; let H = 2; let S = 1; let cssW = 2; let cssH = 2; let unit = 12; let seed = 11; let gen = null; let level = 0; let rampFrom = -1;
  let ground = [.6, .55, .4]; let stoneC = [.02, .02, .02]; let signal = [.5, .06, .02]; let needBake = true; let dirty = true;
  let stones = []; let pebbles = []; let sweep = null; let queue = []; let building = false; let sizeTimer = 0; let last = { w: 0, h: 0 };
  const rake = { on: false, x: 0, y: 0, px: 0, py: 0, hd: 0, has: false, travel: 0 };

  function readColours() {
    const c = getComputedStyle(root);
    ground = linear(c.getPropertyValue('--ground'), '#dcb584'); signal = linear(c.getPropertyValue('--signal'), '#b83a1b');
    let rock = linear(c.getPropertyValue('--rock'), '#2a2724'); const ls = lum(ground), lr = lum(rock);
    if (ls > .08 && ls / Math.max(lr, 1e-4) < 3.4) rock = rock.map((v) => v * (ls / 3.4) / Math.max(lr, 1e-4));     // stones stay well darker than the sand
    else if (ls <= .08 && lr < ls * 2.2) rock = [Math.max(rock[0], ls * 2.6), Math.max(rock[1], ls * 2.5), Math.max(rock[2], ls * 2.4)];   // on black sand they are a little paler, so the sun still finds them
    stoneC = rock;
  }
  const sunVector = () => { const a = (Number(o.light) || 0) * Math.PI / 180; return [Math.sin(a), Math.cos(a)]; };

  function layout() {
    const m = Math.min(W, H);
    stones = STONES.map((t) => { const Rm = t.r * m; return { x: t.fx * W, y: H - t.fy * H, rx: Rm * Math.sqrt(t.asp), ry: Rm / Math.sqrt(t.asp), Rm, rot: t.rot, hp: t.h * Rm, f2: t.f2, f3: t.f3 }; });
    pebbles = PEBBLES.map(([fx, fy, r]) => { const rr = Math.max(1.6 * S, r * m); return { x: fx * W, y: H - fy * H, r: rr, h: rr * .72 }; });
  }

  function allocate() {
    free();
    tHeight = tex(W, H); tSnap = tex(W, H, gl.NEAREST); tTerrain = tex(W, H); tRock = tex(W, H); tSun = tex(W, H, gl.NEAREST);
    fHeight = target(tHeight); fSnap = target(tSnap); fTerrain = target(tTerrain); fBake = target(tRock, tSun);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  }
  const clearHeight = () => { gl.bindFramebuffer(gl.FRAMEBUFFER, fHeight); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); };
  const bind = (unitN, t) => { gl.activeTexture(gl.TEXTURE0 + unitN); gl.bindTexture(gl.TEXTURE_2D, t); };

  function bakeTerrain() {
    const P = terrainP; gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fTerrain); gl.viewport(0, 0, W, H);
    const a = new Float32Array(12); const b = new Float32Array(12); const pe = new Float32Array(40);
    stones.forEach((s, i) => { a.set([s.x, s.y, s.rx, s.ry], i * 4); b.set([s.rot, s.hp, s.f2, s.f3], i * 4); });
    pebbles.forEach((p, i) => pe.set([p.x, p.y, p.r, p.h], i * 4));
    gl.uniform4fv(P.u('stA'), a); gl.uniform4fv(P.u('stB'), b); gl.uniform1i(P.u('nSt'), stones.length); gl.uniform4fv(P.u('peb'), pe); gl.uniform1i(P.u('nPeb'), pebbles.length);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const lightUniforms = (P) => {
    const [lx, ly] = sunVector(); gl.uniform3f(P.u('sun'), lx, ly, Math.tan(ELEV)); gl.uniform3f(P.u('Ld'), lx * Math.cos(ELEV), ly * Math.cos(ELEV), Math.sin(ELEV));
    gl.uniform3fv(P.u('sunCol'), SUN_COL); gl.uniform3fv(P.u('skyCol'), SKY_COL); gl.uniform1f(P.u('sunI'), SUN_I); gl.uniform1f(P.u('skyI'), SKY_I); gl.uniform1f(P.u('Fl'), FLAT);
    gl.uniform3fv(P.u('sandA'), ground); gl.uniform2f(P.u('size'), W, H);
    gl.uniform1f(P.u('expo'), clamp(Math.pow(.3 / Math.max(lum(ground), .004), .28), 1, 2.6));
  };
  function bakeLight() {
    const P = bakeP; gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fBake); gl.viewport(0, 0, W, H); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    bind(0, tTerrain); gl.uniform1i(P.u('th'), 0); lightUniforms(P);
    gl.uniform3fv(P.u('stoneA'), stoneC); gl.uniform1f(P.u('sinE'), Math.sin(ELEV)); gl.uniform1f(P.u('maxH'), Math.max(...stones.map((s) => s.hp), 1)); gl.uniform1f(P.u('unit'), unit);
    gl.drawArrays(gl.TRIANGLES, 0, 3); needBake = false;
  }

  function render() {
    const P = finalP; gl.useProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H);
    bind(0, tHeight); bind(1, tRock); bind(2, tSun); gl.uniform1i(P.u('hm'), 0); gl.uniform1i(P.u('rk'), 1); gl.uniform1i(P.u('vs'), 2);
    lightUniforms(P);
    gl.uniform1f(P.u('depthPx'), unit * .3 * (clamp(Number(o.depth), 0, 100) / 60) * level);
    const dark = 1 - step01(.02, .3, lum(ground)); gl.uniform1f(P.u('glintK'), .34 * (1 + 1.6 * dark));
    gl.uniform3fv(P.u('boardA'), signal);
    if (sweep) {
      const k = sweep.k, hw = sweep.w / 2; const [lx, ly] = sunVector();
      const shift = (sweep.lift * S) / Math.tan(ELEV);
      gl.uniform4f(P.u('board'), sweep.x - hw, k, hw, 1); gl.uniform2f(P.u('bshift'), lx * shift, ly * shift);
    } else { gl.uniform4f(P.u('board'), 0, 0, 1, 0); gl.uniform2f(P.u('bshift'), 0, 0); }
    gl.drawArrays(gl.TRIANGLES, 0, 3); dirty = false;
  }

  // ---- stamps ----------------------------------------------------------------------------------------------------------------------------------
  const ONE = [1, 1, 1, 1, 1];
  function begin() {
    const P = stampP; gl.useProgram(P.p); bind(0, tSnap); bind(1, tTerrain); gl.uniform1i(P.u('src'), 0); gl.uniform1i(P.u('terr'), 1); gl.uniform1f(P.u('s'), unit); gl.uniform1f(P.u('ext'), 1.4);
  }
  function region(x0, y0, x1, y1) {
    x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W, Math.ceil(x1)); y1 = Math.min(H, Math.ceil(y1));
    if (x1 <= x0 || y1 <= y0) return null;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fHeight); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fSnap); gl.blitFramebuffer(x0, y0, x1, y1, x0, y0, x1, y1, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fHeight); gl.viewport(x0, y0, x1 - x0, y1 - y0); return true;
  }
  const arcAt = (x, y, dx, dy, k, u) => { if (Math.abs(k) < 1e-5) return [x + dx * u, y + dy * u]; const a = Math.sin(k * u) / k, b = (1 - Math.cos(k * u)) / k; return [x + dx * a - dy * b, y + dy * a + dx * b]; };
  function seg(x, y, dx, dy, len, kap, cs, a0, a1, tamp = ONE, tamp2 = tamp, bank = 0) {
    const hw = 3.4 * unit, e = 1.4; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const u of [-e, 0, len * .5, len, len + e]) { const [px, py] = arcAt(x, y, dx, dy, kap, u); x0 = Math.min(x0, px - hw); x1 = Math.max(x1, px + hw); y0 = Math.min(y0, py - hw); y1 = Math.max(y1, py + hw); }
    if (!region(x0, y0, x1, y1)) return;
    const P = stampP; gl.uniform1i(P.u('mode'), 0); gl.uniform2f(P.u('P0'), x, y); gl.uniform2f(P.u('dir'), dx, dy); gl.uniform1f(P.u('len'), Math.max(len, .01)); gl.uniform1f(P.u('cs'), cs); gl.uniform1f(P.u('kap'), kap);
    gl.uniform2f(P.u('amp'), a0, a1); gl.uniform1fv(P.u('tamp'), tamp); gl.uniform1fv(P.u('tamp2'), tamp2); gl.uniform1f(P.u('bank'), bank); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function heapAt(x, y, dx, dy, k, sg = .22 * unit, el = 1.5) {
    if (!region(x - 4 * sg * el, y - 4 * sg * el, x + 4 * sg * el, y + 4 * sg * el)) return;
    const P = stampP; gl.uniform1i(P.u('mode'), 1); gl.uniform4f(P.u('heap'), x, y, sg, .95 * k); gl.uniform2f(P.u('dir'), dx, dy); gl.uniform1f(P.u('elong'), el); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  const heaps = (x, y, dx, dy, r = Math.random) => { for (let i = -2; i <= 2; i++) { const al = (r() - .5) * 1.4 * unit, sg = (.3 + .14 * r()) * unit; heapAt(x - dy * i * unit + dx * al, y + dx * i * unit + dy * al, dx, dy, .5 + .3 * r(), sg, 1.7 + .7 * r()); } };
  function board(x0, x1, k, pileW, pileH, sd) {
    const mid = H / 2, lo = Math.min(x0 + k * -mid, x0 + k * mid) - 3, hi = Math.max(x1 + k * -mid, x1 + k * mid) + pileW * 1.4 + 3;
    if (!region(lo, 0, hi, H)) return;
    const P = stampP; gl.uniform1i(P.u('mode'), 2); gl.uniform4f(P.u('swA'), x0, x1, k, pileW); gl.uniform4f(P.u('swB'), pileH, sd, H, .045); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- the garden: what a patient hand did before you came --------------------------------------------------------------------------------------
  function* garden(rnd) {
    const s = unit; const ang = .115 + (rnd() - .5) * .04; const ca = Math.cos(ang), sa = Math.sin(ang), cx = W / 2, cy = H / 2;
    const toF = (x, y) => [ca * (x - cx) + sa * (y - cy), -sa * (x - cx) + ca * (y - cy)];
    const toP = (fx, fy) => [cx + ca * fx - sa * fy, cy + sa * fx + ca * fy];
    let fxa = 1e9, fxb = -1e9, fya = 1e9, fyb = -1e9;
    for (const [x, y] of [[0, 0], [W, 0], [0, H], [W, H]]) { const [u, v] = toF(x, y); fxa = Math.min(fxa, u); fxb = Math.max(fxb, u); fya = Math.min(fya, v); fyb = Math.max(fyb, v); }
    const band = 5.4 * s;                                                                      // rings: 0.6 s of bare sand, five grooves, the ridge, the edge of the stamp
    const cyl = stones.map((t) => { const [x, y] = toF(t.x, t.y); return { x, y, R: Math.max(t.rx, t.ry) * 1.1 + band }; });
    let x0 = fxa - 3 * s, x1 = fxb + 3 * s; for (const k of cyl) { x0 = Math.min(x0, k.x - k.R - 2 * s); x1 = Math.max(x1, k.x + k.R + 2 * s); }
    const psi = (x, y) => { let v = y, gx = 0, gy = 1; for (const k of cyl) { const dx = x - k.x, dy = y - k.y, r2 = dx * dx + dy * dy + 1e-6, R2 = k.R * k.R; v -= R2 * dy / r2; gy -= R2 * (1 / r2 - 2 * dy * dy / (r2 * r2)); gx += R2 * 2 * dx * dy / (r2 * r2); } return [v, gx, gy]; };
    const trace = (c) => {
      let y = c; for (let i = 0; i < 8; i++) { const [v, , gy] = psi(x0, y); y -= (v - c) / (gy || 1); }
      let x = x0; const pts = []; const ds = 4;
      for (let i = 0; i < 3600 && x < x1; i++) {
        pts.push(toP(x, y)); const [, gx, gy] = psi(x, y); const gn = Math.hypot(gx, gy); if (gn < 1e-3) break;
        x += gy / gn * ds; y += -gx / gn * ds;
        const [v2, ax, ay] = psi(x, y), gg = ax * ax + ay * ay; if (gg > 1e-4) { x -= clamp((v2 - c) * ax / gg, -2, 2); y -= clamp((v2 - c) * ay / gg, -2, 2); }
      }
      return pts;
    };
    // The passes: each one a rake of five tines, pulled from the left, the next one laid beside it (a little too close or too far, as a hand does).
    const passes = []; let c = fya - 2.4 * s - rnd() * 2 * s;
    while (c < fyb + 2.6 * s) { const sp = s * (1 + (rnd() - .5) * .16); const centre = c + 2.5 * sp; passes.push({ c: centre, sp }); c = centre + 2.5 * sp + sp * (rnd() * .75 - .22); }
    const chord = (pts, acc, i, maxLen, stop) => {
      const n = pts.length, a0 = Math.atan2(pts[i + 1][1] - pts[i][1], pts[i + 1][0] - pts[i][0]), dir = [Math.cos(a0), Math.sin(a0)]; let j = i + 1, kap = 0;
      while (j < n - 1 && acc[j + 1] - acc[i] < maxLen && acc[j + 1] < stop) {
        const a1 = Math.atan2(pts[j + 1][1] - pts[j][1], pts[j + 1][0] - pts[j][0]), d = wrap(a1 - a0), k = d / (acc[j + 1] - acc[i]); if (Math.abs(d) > .3) break; let bad = false;
        for (let m = i + 1; m <= j + 1; m++) { const [qx, qy] = arcAt(pts[i][0], pts[i][1], dir[0], dir[1], k, acc[m] - acc[i]); if (Math.hypot(qx - pts[m][0], qy - pts[m][1]) > .5) { bad = true; break; } }
        if (bad) break; j++; kap = k;
      }
      return { j, dir, kap, len: acc[j] - acc[i] };
    };
    const calm = (x, y) => { const d = Math.hypot((x - .28 * W) / (.5 * W), ((H - y) - .74 * H) / (.4 * H)); return .13 + .87 * step01(.42, 1.12, d); };
    begin();
    for (let pi = 0; pi < passes.length; pi++) {
      const ps = passes[pi]; let pts = trace(ps.c); yield;
      const tilt = (rnd() - .5) * .016, my = H / 2, mx = W / 2, wob = (.2 + .2 * rnd()) * s, wp = rnd() * TAU, wl = (60 + rnd() * 50) * s;
      const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const U = acc[acc.length - 1];
      pts = pts.map(([x, y], i) => { const rx = x - mx, ry = y - my, d = Math.sin(acc[i] / wl * TAU + wp); return [mx + rx * Math.cos(tilt) - ry * Math.sin(tilt) - sa * d * wob, my + rx * Math.sin(tilt) + ry * Math.cos(tilt) + ca * d * wob]; });
      const base = .92 + .16 * rnd(), p1 = rnd() * TAU, p2 = rnd() * TAU;
      const ampAt = (u) => base * (1 + .1 * Math.sin(u / (12.5 * s) + p1) + .06 * Math.sin(u / (5.4 * s) + p2));
      let i = 0; const n = pts.length;
      while (i < n - 1) {
        const ch = chord(pts, acc, i, 8 * s, Infinity), j = ch.j, [ax, ay] = pts[i], [bx, by] = pts[j];
        seg(ax, ay, ch.dir[0], ch.dir[1], ch.len, ch.kap, 1, ampAt(acc[i]) * calm(ax, ay), ampAt(acc[j]) * calm(bx, by)); yield;
        i = j;
      }
    }
    // The rings: one pass round each stone, the rake lifted where it began, a heap where it was put down.
    for (let si = 0; si < stones.length; si++) {
      const t = stones[si]; const sp = s * (1 + (rnd() - .5) * .1), Dc = .6 * s + 2 * sp, th0 = rnd() * TAU, cr = Math.cos(t.rot), sr = Math.sin(t.rot);
      const point = (th, D) => {
        const kd = (m) => Math.exp(-D * m * m / (t.Rm * 5)), e2 = Math.exp(-D / (t.Rm * 3)), rx = t.Rm + (t.rx - t.Rm) * e2, ry = t.Rm + (t.ry - t.Rm) * e2;
        const b = (a) => { const l = 1 + .07 * Math.sin(2 * a + t.f2) * kd(2) + .035 * Math.sin(3 * a + t.f3) * kd(3) + .016 * Math.sin(5 * a + t.f2 * 2.3 + t.f3) * kd(5); return [rx * l * Math.cos(a), ry * l * Math.sin(a)]; };
        const [px, py] = b(th), [qx, qy] = b(th + .002), [rx2, ry2] = b(th - .002), tx = qx - rx2, ty = qy - ry2, tl = Math.hypot(tx, ty) || 1;
        let nx = ty / tl, ny = -tx / tl; if (nx * px + ny * py < 0) { nx = -nx; ny = -ny; }
        const lx = px + nx * D, ly = py + ny * D; return [t.x + cr * lx - sr * ly, t.y + sr * lx + cr * ly];
      };
      const around = TAU * (1.07 + rnd() * .05); const pts = []; const step = 6; let th = th0;
      while (th < th0 + around) { pts.push(point(th, Dc)); th += step / (t.Rm + Dc + 2 * sp); }
      const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const U = acc[acc.length - 1], p1 = rnd() * TAU, slip = U * (.1 + .8 * rnd());
      const ampAt = (u) => (.93 + .09 * Math.sin(u / (t.Rm + Dc) * 2 + p1)) * step01(0, 1.1 * s, u) * (1 - step01(U - 4.5 * s, U, u)) * (1 - .5 * step01(slip, slip + 2 * s, u) * (1 - step01(slip + 3 * s, slip + 5 * s, u)));
      const saved = unit; unit = sp; begin();
      for (let i = 0; i < pts.length - 1;) {
        const ch = chord(pts, acc, i, 5 * s, Infinity), j = ch.j;
        seg(pts[i][0], pts[i][1], ch.dir[0], ch.dir[1], ch.len, ch.kap, 1, ampAt(acc[i]), ampAt(acc[j])); yield; i = j;
      }
      const [ax, ay] = pts[pts.length - 2], [bx, by] = pts[pts.length - 1], L = Math.hypot(bx - ax, by - ay) || 1;
      unit = saved; begin(); yield;
    }
  }

  // ---- the pointer is the rake ------------------------------------------------------------------------------------------------------------------
  const toGL = (e) => { const r = root.getBoundingClientRect(); const k = (r.width / (root.offsetWidth || 1)) || 1; return [((e.clientX - r.left) / k) * S, H - ((e.clientY - r.top) / k) * S]; };
  const HANDLE = 2.1;                                                                          // how far the tines run behind the hand, in grooves
  let tines = [0, 0, 0, 0, 0];
  const down = (v) => tines.map((o) => step01(o, o + 1.8, v / unit));                           // the five tines bite one after the other
  const lift = () => {
    if (rake.on && rake.travel > 2.4 * unit && !building) {
      const dx = Math.cos(rake.hd), dy = Math.sin(rake.hd), s = unit; const out = (q) => tines.map((o) => 1 - step01(o * .5, o * .5 + 2.2, q * .4));
      for (let q = 0; q < 8; q++) queue.push({ x: rake.x + dx * q * .4 * s, y: rake.y + dy * q * .4 * s, dx, dy, len: .4 * s, kap: 0, cs: 1, a0: 1 - q / 8, a1: 1 - (q + 1) / 8, t0: out(q), t1: out(q + 1) });
      queue.push({ heap: true, x: rake.x + dx * 2.9 * s, y: rake.y + dy * 2.9 * s, dx, dy }); wake();
    }
    rake.on = false; rake.travel = 0;
  };
  const put = (x, y) => { rake.on = true; rake.x = rake.px = x; rake.y = rake.py = y; rake.travel = 0; rake.has = false; tines = tines.map(() => Math.random() * 1.5); };
  const stepRake = (x, y) => {
    if (building || sweep) return;
    if (!rake.on) { put(x, y); return; }
    const gone = Math.hypot(x - rake.px, y - rake.py); if (gone < 1.5) return;
    const n = Math.min(60, Math.ceil(gone / 6)), handle = HANDLE * unit;
    for (let i = 1; i <= n; i++) {
      const hx = rake.px + (x - rake.px) * i / n, hy = rake.py + (y - rake.py) * i / n; const dx = hx - rake.x, dy = hy - rake.y, d = Math.hypot(dx, dy); if (d <= handle) continue;
      const to = Math.atan2(dy, dx); if (!rake.has) { rake.hd = to; rake.has = true; } const before = rake.hd, L = d - handle; if (L < .6) continue;
      const turn = clamp(wrap(to - before), -L / (1.7 * unit) - .02, L / (1.7 * unit) + .02); rake.hd = before + turn;
      const [ex, ey] = arcAt(rake.x, rake.y, Math.cos(before), Math.sin(before), turn / L, L);
      queue.push({ x: rake.x, y: rake.y, dx: Math.cos(before), dy: Math.sin(before), len: L, kap: turn / L, cs: 1, a0: step01(0, 1.6 * unit, rake.travel), a1: step01(0, 1.6 * unit, rake.travel + L), t0: down(rake.travel), t1: down(rake.travel + L) });
      rake.x = ex; rake.y = ey; rake.travel += L;
    }
    rake.px = x; rake.py = y; wake();
  };
  const move = (e) => {
    if (e.pointerType !== 'mouse' && !(e.buttons & 1)) return;
    const list = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const c of list.length ? list : [e]) { const [x, y] = toGL(c); stepRake(x, y); }
  };
  root.addEventListener('pointermove', move, { signal: off.signal });
  root.addEventListener('pointerdown', (e) => { const [x, y] = toGL(e); if (rake.on) lift(); put(x, y); }, { signal: off.signal });
  root.addEventListener('pointerleave', () => lift(), { signal: off.signal });
  root.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') lift(); }, { signal: off.signal });
  root.addEventListener('pointercancel', () => lift(), { signal: off.signal });

  // ---- the board ------------------------------------------------------------------------------------------------------------------------------
  levelIt = () => {
    if (building) return;
    lift(); queue = [];
    const bw = 3.2 * unit, pileW = 2.8 * unit; const k = Math.tan(.07);
    sweep = { t0: performance.now(), dur: calm.matches ? 1 : clamp(W / S * .8, 700, 1300), from: -bw * .4, to: W + pileW * 1.5 + bw + Math.abs(k) * H, x: -bw * .4, prev: -bw * 1.2, k, w: bw, pile: pileW, lift: 7, sd: Math.random() * 90 };
    wake();
  };
  rakeAgain = () => { if (sweep) { sweep = null; } seed += 1; start(); };

  // ---- the loop ---------------------------------------------------------------------------------------------------------------------------------
  let seen = true;
  const watcher = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen) wake(); }, { threshold: 0 });
  watcher.observe(root);
  function wake() { if (seen && !frame) frame = requestAnimationFrame(tick); }
  function tick(now) {
    frame = 0; let more = false;
    if (needBake) { bakeLight(); dirty = true; }
    if (gen) {
      const t0 = performance.now(); begin();
      while (performance.now() - t0 < 3.6) { if (gen.next().done) { gen = null; building = false; rampFrom = now; if (calm.matches) { level = 1; dirty = true; rampFrom = -1; } break; } }
      more = true;
    }
    if (rampFrom >= 0) { const t = clamp((now - rampFrom) / 650, 0, 1); level = 1 - Math.pow(1 - t, 3); dirty = true; if (t < 1) more = true; else rampFrom = -1; }
    if (queue.length && !building) {
      begin(); let n = 0;
      while (queue.length && n++ < 160) { const q = queue.shift(); if (q.heap) heaps(q.x, q.y, q.dx, q.dy); else seg(q.x, q.y, q.dx, q.dy, q.len, q.kap || 0, q.cs, q.a0, q.a1, q.t0, q.t1, 1); }
      dirty = true; if (queue.length) more = true;
    }
    if (sweep) {
      const t = clamp((performance.now() - sweep.t0) / sweep.dur, 0, 1), e = .5 - .5 * Math.cos(Math.PI * t);
      sweep.x = sweep.from + (sweep.to - sweep.from) * e;
      begin(); board(sweep.prev, sweep.x, sweep.k, sweep.pile, 1.5, sweep.sd); sweep.prev = sweep.x; dirty = true;
      if (t >= 1) { sweep = null; } else more = true;
    }
    if (dirty) render();
    if (more) wake();
  }

  // ---- (re)build -------------------------------------------------------------------------------------------------------------------------------
  function start() {
    queue = []; lift(); sweep = null; level = 0; rampFrom = -1; building = true; clearHeight(); dirty = true;
    gen = garden(mulberry(seed * 7919 + 13)); wake();
  }
  function fit() {
    sizeTimer = 0; const r = boxOf(root); cssW = Math.max(2, r.width); cssH = Math.max(2, r.height);
    if (Math.abs(cssW - last.w) < 1 && Math.abs(cssH - last.h) < 1 && tHeight) return;
    last = { w: cssW, h: cssH };
    S = Math.min(devicePixelRatio || 1, 1.5); const area = cssW * cssH * S * S; if (area > 2.4e6) S *= Math.sqrt(2.4e6 / area); S = Math.max(S, .7);
    W = Math.max(2, Math.round(cssW * S)); H = Math.max(2, Math.round(cssH * S)); canvas.width = W; canvas.height = H;
    unit = clamp(Math.min(cssW, cssH) / 50, 6.2, 21) * (clamp(Number(o.grooves), 60, 160) / 100) * S;
    readColours(); layout(); allocate(); bakeTerrain(); needBake = true; bakeLight(); start(); render();
  }
  const resized = new ResizeObserver(() => { if (!tHeight) { fit(); return; } clearTimeout(sizeTimer); sizeTimer = setTimeout(fit, 140); });
  resized.observe(root);
  calm.addEventListener('change', () => { dirty = true; wake(); }, { signal: off.signal });
  fit();

  return {
    update(next = {}) {
      const before = { grooves: o.grooves, light: o.light, smooth: o.smooth };
      o = { ...o, ...next, smooth: before.smooth };
      readColours(); needBake = true; dirty = true;
      if (Number(o.grooves) !== Number(before.grooves)) { last = { w: 0, h: 0 }; fit(); }
      if (next.smooth !== undefined && !!next.smooth !== !!before.smooth) { o.smooth = !!next.smooth; api.toggle?.(!!next.smooth); if (next.smooth) levelIt(); else rakeAgain(); }
      wake();
    },
    destroy() {
      off.abort(); resized.disconnect(); watcher.disconnect(); cancelAnimationFrame(frame); frame = 0; clearTimeout(sizeTimer); gen = null; queue = [];
      free(); gl.getExtension('WEBGL_lose_context')?.loseContext();
      const fresh = canvas.cloneNode(); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh);
      if (button) button.textContent = label; delete root.dataset.fault;
    },
  };
}
