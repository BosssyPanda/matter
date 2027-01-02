// A photograph that turns out to have distance in it. The picture sits a little way behind a lacquered frame;
// for every pixel the line of sight is walked down through the depth map until it meets the surface (relief mapping),
// so near things slide past far ones by their true distance. The frame is lit by one lamp at the top left, throws its
// shadow onto the picture and carries the reflections of a window that moves with the viewpoint.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const LEAN_MAX = 0.9;     // the furthest the viewpoint goes, at the edge of the box: the picture shows its worst side beyond this
const SWELL = 0.9;        // how much further the layers part while the picture is held (x strength)
const DOLLY = 0.045;      // holding also pushes the viewpoint in: the nearest layer grows this much more than the far plane
const REACH = 2.1;        // margin the picture keeps in reserve: strength x this, in px, on every side
const FLAT_Z = 0.85;      // a photograph without a depth map is one flat sheet this far behind the frame (0 = at the frame, 1 = the far plane)
const CREDIT = 'Rendered for MATTER in Blender';

const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uPic, uDepth, uPlate;
uniform vec2 uRes, uSize, uE;
uniform vec4 uHole, uRect;
uniform float uDolly, uDpr, uS, uD, uPress, uRad, uHas, uGround, uScale, uZf, uFlatZ, uLod, uWall, uRim, uTone;
uniform vec3 uFrame;
out vec4 outColour;

// One lamp, top left. y points down, z points at the viewer.
const vec3 L = vec3(-.33, -.42, .845);

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

// The opening in the frame: a rounded box, negative inside.
float holeD(vec2 p) {
  vec2 c = .5 * (uHole.xy + uHole.zw), h = .5 * (uHole.zw - uHole.xy);
  vec2 q = abs(p - c) - h + uRad;
  return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - uRad;
}
vec2 holeG(vec2 p) {
  const float e = .75;
  vec2 g = vec2(holeD(p + vec2(e, 0.)) - holeD(p - vec2(e, 0.)), holeD(p + vec2(0., e)) - holeD(p - vec2(0., e)));
  return g / (length(g) + 1e-5);
}

// The depth map: white is near. h runs 0 (the far plane) to 1 (nearest), z is the same thing as a distance behind the frame.
float hAt(vec2 q) {
  vec2 uv = (q - uRect.xy) / uRect.zw;
  return clamp((textureLod(uDepth, uv, 0.).r - uGround) * uScale, 0., 1.);
}
float zAt(vec2 q) { return uHas > .5 ? 1. - hAt(q) : uFlatZ; }
// Holding the picture also pushes the viewpoint in: near things grow faster than far ones.
vec2 qAt(vec2 P, float z) {
  vec2 c = .5 * (uHole.xy + uHole.zw);
  return c + (P - c) / (1. + uDolly * (uZf - z)) - uE * uS * (z - uZf);
}

// The ground behind the near things (the plate): the same picture with every near thing replaced by the far colour beside it. Alpha is its depth.
float hAtB(vec2 q) {
  vec2 uv = (q - uRect.xy) / uRect.zw;
  return clamp((textureLod(uPlate, uv, 0.).a - uGround) * uScale, 0., 1.);
}

// Relief mapping: walk the line of sight down through the picture until it meets the surface, then bisect.
float findZ(vec2 P, float jit) {
  if (uHas < .5) return uFlatZ;
  float zPrev = 0., z = 0.; bool found = false;
  for (int i = 0; i < 32; i++) {
    z = min((float(i) + jit) / 31., 1.);
    if (z >= zAt(qAt(P, z))) { found = true; break; }
    zPrev = z;
  }
  if (!found) return 1.;
  float lo = zPrev, hi = z;
  for (int j = 0; j < 7; j++) { float m = .5 * (lo + hi); if (m >= zAt(qAt(P, m))) hi = m; else lo = m; }
  return hi;
}
float findZB(vec2 P, float jit) {
  float zPrev = 0., z = 0.; bool found = false;
  for (int i = 0; i < 32; i++) {
    z = min((float(i) + jit) / 31., 1.);
    if (z >= 1. - hAtB(qAt(P, z))) { found = true; break; }
    zPrev = z;
  }
  if (!found) return 1.;
  float lo = zPrev, hi = z;
  for (int j = 0; j < 6; j++) { float m = .5 * (lo + hi); if (m >= 1. - hAtB(qAt(P, m))) hi = m; else lo = m; }
  return hi;
}

vec3 pictureAt(vec2 P, float jit, out float zHit) {
  float z = findZ(P, jit); zHit = z;
  vec2 q = qAt(P, z);
  vec3 col = textureLod(uPic, (q - uRect.xy) / uRect.zw, uLod).rgb;
  if (uHas > .5) {
    // Where the line of sight lands on the steep side of a nearer thing, it is looking at ground the picture never showed: take it from the plate.
    const float e = 1.6;
    vec2 g = vec2(hAt(q + vec2(e, 0.)) - hAt(q - vec2(e, 0.)), hAt(q + vec2(0., e)) - hAt(q - vec2(0., e))) / (2. * e);
    float wall = smoothstep(.014, .06, length(g)) * smoothstep(1., 5., length(q - P));
    if (wall > .002) {
      float zb = findZB(P, jit);
      vec3 pc = textureLod(uPlate, (qAt(P, zb) - uRect.xy) / uRect.zw, uLod).rgb;
      col = mix(col, pc, wall); zHit = mix(z, zb, wall);
    }
  }
  return col;
}

vec3 toSrgb(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }

// Lacquer: deep colour under a clear coat. Orange peel in the surface, a rounded lip where the opening is cut, and a window reflected in it.
vec3 lacquer(vec2 P, float d) {
  float px = 1. / uDpr;
  // Orange peel as a tiny relief, at two scales.
  vec2 e = vec2(.7, 0.);
  float h0 = vnoise(P * .17) * .6 + vnoise(P * .43 + 3.) * .4;
  float hx = vnoise((P + e.xy) * .17) * .6 + vnoise((P + e.xy) * .43 + 3.) * .4;
  float hy = vnoise((P + e.yx) * .17) * .6 + vnoise((P + e.yx) * .43 + 3.) * .4;
  vec3 micro = vec3(-(hx - h0) * .2, -(hy - h0) * .2, 0.);
  float cloud = vnoise(P * .006) * .6 + vnoise(P * .02 + 5.) * .4;

  float bw = clamp(uRim * .34, 3., 5.5);
  vec2 g = holeG(P);
  float t = clamp(1. - d / bw, 0., 1.);
  float tilt = pow(t, 1.35) * .96;
  vec3 n = normalize(vec3(-g * tilt, sqrt(max(1. - tilt * tilt, .0))) + micro);
  float diff = max(dot(n, L), 0.) / L.z;
  vec3 eyeP = vec3(uSize * .5 + uE * uSize * vec2(.36, .3), uSize.x * .95);
  vec3 V = normalize(eyeP - vec3(P, 0.));
  vec3 H = normalize(L + V);
  float ndh = max(dot(n, H), 0.);
  float fres = .04 + .96 * pow(1. - max(dot(n, V), 0.), 5.);

  vec3 base = uFrame * (.9 + .2 * cloud);
  vec3 c = base * (.2 + .8 * diff);
  c += vec3(1., .93, .86) * (pow(ndh, 150.) * 1.5 + pow(ndh, 22.) * .05) * smoothstep(0., 1.5, d + 1.);

  // Windows reflected in the clear coat: two panes and a mullion, sliding with the viewpoint.
  float s = length(uSize) * .5;
  float rc = dot(P - .5 * uSize, normalize(vec2(.6, .8))) + dot(uE, vec2(1., .7)) * uSize.x * .24 + uPress * uSize.x * .07 + (h0 - .5) * 1.8;
  float soft = 1.6 + .5 * px;
  float paneA = smoothstep(-.7 * s - soft, -.7 * s + soft, rc) * (1. - smoothstep(-.3 * s - soft, -.3 * s + soft, rc));
  float paneB = smoothstep(-.19 * s - soft, -.19 * s + soft, rc) * (1. - smoothstep(-.11 * s - soft, -.11 * s + soft, rc));
  float flatness = smoothstep(.9, 1., n.z);
  c += vec3(1., .94, .88) * (paneA * .1 + paneB * .08) * (.45 + .55 * flatness) * (.7 + .3 * (1. - h0));

  // The lamp catches the outer edge of the box at its top and left, and the bottom and right fall away.
  c += vec3(1., .86, .78) * .3 * (1. - smoothstep(0., 1.7, min(P.x, P.y)));
  c *= 1. - .34 * (1. - smoothstep(0., 1.7, min(uSize.x - P.x, uSize.y - P.y)));
  return c;
}

void main() {
  vec2 P = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  float px = 1. / uDpr;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float d = holeD(P);
  float cover = 1. - smoothstep(-.6 * px, .6 * px, d);
  vec3 pic = vec3(0.), lac = vec3(0.);
  if (cover > 0.) {
    float z; pic = pictureAt(P, jit, z);
    // The frame stands this far in front of what it shades: deeper things get a longer shadow.
    float zpx = z * uD * (1. + .45 * uPress);
    float pw = 1.1 + .22 * zpx;
    float vis = 1. - smoothstep(-pw, pw, holeD(P - vec2(.39, .5) * zpx));
    float inner = max(-d, 0.);
    vec2 gh = holeG(P);
    float lit = max(dot(-gh, L.xy), 0.) / .534;
    float ao = 1. - .26 * exp(-inner / (5. + .16 * zpx));
    pic *= mix(vec3(.4, .36, .4), vec3(1.), vis) * ao;
    pic += uFrame * .22 * lit * exp(-inner / 9.) * (.4 + .6 * vis);
    pic = pic * uTone;
  }
  if (cover < 1.) lac = lacquer(P, max(d, 0.));
  vec3 col = toSrgb(mix(lac, pic, cover));
  col += (hash(gl_FragCoord.xy + .5) - .5) * (2.2 / 255.);
  outColour = vec4(col, 1.);
}`;

/** A canvas in Safari cannot blur. There the picture is averaged with itself in passes, each twice as wide as the one before. */
const BLURS = typeof CanvasRenderingContext2D !== 'undefined' && 'filter' in CanvasRenderingContext2D.prototype;
function soften(canvas, sigma) {
  const w = canvas.width, h = canvas.height, n = Math.max(2, Math.ceil(Math.log2(Math.max(1, sigma))) + 1), a = sigma * Math.sqrt(3 / (4 ** n - 1)); const spare = document.createElement('canvas'); spare.width = w; spare.height = h; const g = spare.getContext('2d'), c = canvas.getContext('2d');
  for (let i = 0; i < n; i++) {
    const s = a * 2 ** i; g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25; for (const [x, y] of [[-s, -s], [s, -s], [-s, s], [s, s]]) g.drawImage(canvas, x, y); g.globalAlpha = 1;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'copy'; c.drawImage(spare, 0, 0); c.restore();
  }
}

export function mount(root, options = {}) {
  let o = { strength: 68, focusx: 46, focusy: 50, ...options };
  const img = root.querySelector('img[data-image="image"]');
  const credit = root.querySelector('.mt-depth-photograph__credit');
  const button = root.querySelector('.mt-depth-photograph__lean');
  const flat = root.querySelector('.mt-depth-photograph__flat');
  const pinMark = root.querySelector('.mt-depth-photograph__pin');
  const creditWas = credit ? credit.textContent : '';
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (target, type, fn, opt) => target && target.addEventListener(type, fn, { signal: off.signal, ...opt });
  const canvas = document.createElement('canvas');
  canvas.className = 'mt-depth-photograph__glass'; canvas.setAttribute('aria-hidden', 'true');
  root.prepend(canvas);

  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0;
  let gl = null, prog = null, picTex = null, depthTex = null, plateTex = null;
  const U = {};
  let ready = false; let seen = true; let frame = 0; let last = 0; let disposed = false;
  let frameRgb = [0.35, 0.015, 0.01];
  let picReady = false; let depthFor = ''; let depthImg = null; let plateFor = '';
  const depth = { on: false, ground: 0.1, scale: 1.2, data: null, w: 0, h: 0 };
  let geo = null;
  // The viewpoint and the press are springs, so they have weight and settle once.
  const eye = { x: 0, y: 0, vx: 0, vy: 0 }; const aim = { x: 0, y: 0 };
  const press = { v: 0, vel: 0 }; let aimPress = 0; let held = false; let keyHeld = false;

  // ---------- reading the page ----------
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  function linear(css, fallback) {
    if (!css) return fallback;
    probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = css; probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    return [d[0], d[1], d[2]].map((x) => { const v = x / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  }
  function read() {
    const cs = getComputedStyle(root);
    frameRgb = linear(cs.getPropertyValue('--ground').trim(), frameRgb);
    // A light lacquer would blow out under the same lamp: the shader multiplies by a tone that keeps it a lacquer.
  }

  // ---------- the pieces of the layout (the same numbers the CSS uses for --rim and --strip) ----------
  function layout() {
    const rim = clamp(0.013 * W, 9, 16); const strip = clamp(Math.min(0.065 * W, 0.17 * H), 34, 84);
    const hole = [rim, rim, W - rim, H - strip]; const hw = hole[2] - hole[0]; const hh = hole[3] - hole[1];
    const s0 = (clamp(o.strength, 0, 100) / 100) * 0.11 * Math.min(hw, hh);
    const margin = s0 * REACH + 0.058 * Math.max(hw, hh) * 0.5 + 2;
    const iw = img?.naturalWidth || 4; const ih = img?.naturalHeight || 3;
    const aw = hw + 2 * margin; const ah = hh + 2 * margin;
    const sc = Math.max(aw / iw, ah / ih); const dw = iw * sc; const dh = ih * sc;
    const fx = clamp(o.focusx, 0, 100) / 100; const fy = clamp(o.focusy, 0, 100) / 100;
    const rect = [hole[0] - margin + (aw - dw) * fx, hole[1] - margin + (ah - dh) * fy, dw, dh];
    root.style.setProperty('--pinx', (hole[0] + hw * clamp(o.focusx, 0, 100) / 100).toFixed(1)); root.style.setProperty('--piny', (hole[1] + hh * clamp(o.focusy, 0, 100) / 100).toFixed(1));
    geo = { rim, strip, hole, hw, hh, s0: s0 * (depth.calm || 1), rect, iw, scale: sc, dsh: 0.1 * Math.min(hw, hh) };
  }
  /** Which distance stays still: the one under the focal point. */
  function pin() {
    if (!geo) return 0;
    if (!depth.on || !depth.data) return 0;
    const [rx, ry, rw, rh] = geo.rect;
    const fx = geo.hole[0] + geo.hw * clamp(o.focusx, 0, 100) / 100; const fy = geo.hole[1] + geo.hh * clamp(o.focusy, 0, 100) / 100;
    const u = (fx - rx) / rw; const v = (fy - ry) / rh;
    let sum = 0; let n = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const x = clamp(Math.round(u * depth.w) + i, 0, depth.w - 1); const y = clamp(Math.round(v * depth.h) + j, 0, depth.h - 1);
      sum += depth.data[y * depth.w + x]; n += 1;
    }
    return 1 - clamp((sum / n / 255 - depth.ground) * depth.scale, 0, 1);
  }

  // ---------- drawing ----------
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
  function setupGl() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); // kept, so that an effect around the picture can take it along
    if (!gl) return false;
    const vs = compile(gl.VERTEX_SHADER, VERT); const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { gl = null; return false; }
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    for (const n of ['uPic', 'uDepth', 'uPlate', 'uRes', 'uSize', 'uE', 'uHole', 'uRect', 'uDolly', 'uDpr', 'uS', 'uD', 'uPress', 'uRad', 'uHas', 'uGround', 'uScale', 'uZf', 'uFlatZ', 'uLod', 'uWall', 'uRim', 'uTone', 'uFrame']) U[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(U.uPic, 0); gl.uniform1i(U.uDepth, 1); gl.uniform1i(U.uPlate, 2);
    picTex = gl.createTexture(); depthTex = gl.createTexture(); plateTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, picTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([60, 20, 20, 255]));
    flatDepth();
    return true;
  }
  function flatDepth() {
    depth.on = false; depth.data = null;
    if (!gl) return;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([64, 64, 64, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  let ours = false; const tellCredit = () => { const say = ours && o.credit !== false ? CREDIT : ''; if (credit && credit.textContent !== say) credit.textContent = say; };
  /** Pictures made for MATTER come with a depth map beside them (name-depth.webp). Any other photograph stays one flat sheet. */
  function loadDepth() {
    if (!img) return;
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (src === depthFor) return;
    depthFor = src; flatDepth(); depthImg = null;
    const m = src.match(/^(.*\/assets\/pictures\/[\w-]+?)(-800)?\.webp(\?.*)?$/);
    ours = Boolean(m); tellCredit();
    if (!m) { draw(); return; }
    const d = new Image(); d.crossOrigin = 'anonymous'; depthImg = d;
    d.onload = () => {
      if (depthImg !== d || disposed || !gl || gl.isContextLost()) return;
      try {
        const w = 192; const h = Math.max(8, Math.round((w * d.naturalHeight) / d.naturalWidth));
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(d, 0, 0, w, h);
        const px = cx.getImageData(0, 0, w, h).data; const r = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) r[i] = px[i * 4];
        const v = Array.from(r).sort((a, b) => a - b);
        depth.ground = v[Math.floor(v.length * 0.06)] / 255; depth.scale = 1 / Math.max(0.08, v[Math.floor(v.length * 0.985)] / 255 - depth.ground);
        depth.data = r; depth.w = w; depth.h = h;
        // A picture full of thin near things (columns, pebbles) shows its torn edges sooner, so it leans less: steep steps per row decide how much.
        let steps = 0; for (let i = 1; i < w * h; i++) if (i % w && Math.abs(r[i] - r[i - 1]) > 14) steps++;
        depth.calm = clamp(1.12 - (0.07 * steps) / h, 0.4, 1);
        // The depth map is softened by a pixel, so a stair-stepped edge does not become a ragged one when it moves.
        const sm = document.createElement('canvas'); sm.width = d.naturalWidth; sm.height = d.naturalHeight;
        const sx = sm.getContext('2d'); if (BLURS) sx.filter = 'blur(1.8px)'; sx.drawImage(d, 0, 0); if (!BLURS) soften(sm, 1.8);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sm);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        depth.on = true; layout(); buildPlate(); draw();
      } catch { depth.on = false; }
    };
    d.src = `${m[1]}-depth.webp`;
  }
  /** The ground behind the near things: every pixel takes the colour and depth of the farthest pixel within reach, so what a near thing hides is already filled in. */
  function buildPlate() {
    if (!gl || !depth.on || !depthImg || !img || !img.complete || !img.naturalWidth) return;
    try {
      const w = 480; const h = Math.max(8, Math.round((w * img.naturalHeight) / img.naturalWidth)); const R = 22; const n = w * h;
      const cx = document.createElement('canvas'); cx.width = w; cx.height = h; const x1 = cx.getContext('2d', { willReadFrequently: true });
      x1.drawImage(img, 0, 0, w, h); const col = x1.getImageData(0, 0, w, h).data;
      x1.clearRect(0, 0, w, h); x1.drawImage(depthImg, 0, 0, w, h); const dd = x1.getImageData(0, 0, w, h).data;
      const hr = new Uint8Array(n); for (let i = 0; i < n; i++) hr[i] = dd[i * 4];
      const row = new Int32Array(n);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let best = y * w + x; let bs = 1e9;
        for (let k = -R; k <= R; k++) { const xx = x + k; if (xx < 0 || xx >= w) continue; const i = y * w + xx; const sc = hr[i] + 0.35 * Math.abs(k); if (sc < bs) { bs = sc; best = i; } }
        row[y * w + x] = best;
      }
      const out = new Uint8Array(n * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let best = y * w + x; let bs = 1e9;
        for (let k = -R; k <= R; k++) { const yy = y + k; if (yy < 0 || yy >= h) continue; const i = row[yy * w + x]; const sc = hr[i] + 0.35 * Math.abs(k); if (sc < bs) { bs = sc; best = i; } }
        const o4 = (y * w + x) * 4; out[o4] = col[best * 4]; out[o4 + 1] = col[best * 4 + 1]; out[o4 + 2] = col[best * 4 + 2]; out[o4 + 3] = hr[best];
      }
      // What was copied in is smoothed, so the filled ground reads as air and haze, not as brush strokes.
      const tmp = new Float32Array(n * 3);
      for (let pass = 0; pass < 3; pass++) {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
          let sum = 0; let cnt = 0;
          for (let k = -5; k <= 5; k++) { const xx = x + k; if (xx < 0 || xx >= w) continue; sum += out[(y * w + xx) * 4 + c]; cnt += 1; }
          tmp[(y * w + x) * 3 + c] = sum / cnt;
        }
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
          let sum = 0; let cnt = 0;
          for (let k = -5; k <= 5; k++) { const yy = y + k; if (yy < 0 || yy >= h) continue; sum += tmp[(yy * w + x) * 3 + c]; cnt += 1; }
          out[(y * w + x) * 4 + c] = Math.round(sum / cnt);
        }
      }
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, plateTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, out);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      plateFor = depthFor;
    } catch { plateFor = ''; depth.on = false; }
  }
  function uploadPicture() {
    picReady = false;
    if (!gl || !img || !img.complete || !img.naturalWidth) return;
    try {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, picTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      picReady = true;
    } catch { picReady = false; }
  }
  function size() {
    W = Math.max(1, Math.round(root.clientWidth || root.getBoundingClientRect().width)); H = Math.max(1, Math.round(root.clientHeight || root.getBoundingClientRect().height));
    dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    dpr = Math.min(dpr, Math.sqrt(3.6e6 / (W * H)));
    cw = Math.max(1, Math.round(W * dpr)); ch = Math.max(1, Math.round(H * dpr));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    layout();
  }
  function push() {
    root.style.setProperty('--lean', eye.x.toFixed(4));
    if (flat) {
      const k = geo ? geo.s0 * (1 + SWELL * press.v) * FLAT_Z : 0;
      flat.style.setProperty('--lx', (-eye.x * -k).toFixed(2)); flat.style.setProperty('--ly', (-eye.y * -k).toFixed(2));
    }
  }
  function draw() {
    if (!ready || !geo) return;
    push();
    if (!gl) return;
    if (gl.isContextLost()) return;
    const S = geo.s0 * (1 + SWELL * Math.max(press.v, -0.2));
    const hasDepth = depth.on && picReady && plateFor === depthFor;
    const lod = Math.max(0, Math.log2(Math.max(1, geo.iw / (geo.rect[2] * dpr))));
    gl.viewport(0, 0, cw, ch); gl.useProgram(prog);
    gl.uniform2f(U.uRes, cw, ch); gl.uniform2f(U.uSize, W, H); gl.uniform2f(U.uE, eye.x, eye.y);
    gl.uniform4f(U.uHole, geo.hole[0], geo.hole[1], geo.hole[2], geo.hole[3]); gl.uniform4f(U.uRect, geo.rect[0], geo.rect[1], geo.rect[2], geo.rect[3]);
    gl.uniform1f(U.uDolly, DOLLY * Math.max(press.v, -0.1)); gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uS, S); gl.uniform1f(U.uD, geo.dsh); gl.uniform1f(U.uPress, press.v); gl.uniform1f(U.uRad, 5);
    gl.uniform1f(U.uHas, hasDepth ? 1 : 0); gl.uniform1f(U.uGround, depth.ground); gl.uniform1f(U.uScale, depth.scale);
    gl.uniform1f(U.uZf, hasDepth ? pin() : 0); gl.uniform1f(U.uFlatZ, FLAT_Z); gl.uniform1f(U.uLod, lod);
    gl.uniform1f(U.uWall, clamp(S * 0.5, 5, 16)); gl.uniform1f(U.uRim, geo.rim); gl.uniform1f(U.uTone, 1);
    gl.uniform3fv(U.uFrame, frameRgb);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!canvas.dataset.on) canvas.dataset.on = '1';
  }

  // ---------- moving ----------
  function advance(t) {
    const dt = Math.min(0.032, Math.max(0, t - last) / 1000 || 0.016); last = t;
    let busy = false;
    for (const k of ['x', 'y']) {
      const kk = 46; const cc = 2 * Math.sqrt(kk) * 0.66;
      eye['v' + k] += ((aim[k] - eye[k]) * kk - eye['v' + k] * cc) * dt; eye[k] += eye['v' + k] * dt;
      if (Math.abs(aim[k] - eye[k]) > 0.0008 || Math.abs(eye['v' + k]) > 0.004) busy = true; else { eye[k] = aim[k]; eye['v' + k] = 0; }
    }
    const kp = 230; const cp = 2 * Math.sqrt(kp) * 0.45;
    press.vel += ((aimPress - press.v) * kp - press.vel * cp) * dt; press.v += press.vel * dt;
    if (Math.abs(aimPress - press.v) > 0.001 || Math.abs(press.vel) > 0.01) busy = true; else { press.v = aimPress; press.vel = 0; }
    draw();
    frame = busy && seen && !disposed ? requestAnimationFrame(advance) : 0;
  }
  function run() {
    if (!ready) return;
    if (calm.matches) { eye.x = aim.x; eye.y = aim.y; eye.vx = eye.vy = 0; press.v = aimPress; press.vel = 0; draw(); return; }
    if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(advance); }
  }
  const norm = (e) => { const r = root.getBoundingClientRect(); return [clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1)]; };
  function lean(x, y) { const m = Math.hypot(x, y) / LEAN_MAX; const k = m > 1 ? 1 / m : 1; aim.x = x * k; aim.y = y * k; }
  function setPress(v) { aimPress = v ? 1 : 0; button?.setAttribute('aria-pressed', v ? 'true' : 'false'); run(); }
  on(root, 'pointermove', (e) => { if (e.pointerType === 'touch' && !held) return; const [x, y] = norm(e); lean(x * LEAN_MAX, y * LEAN_MAX); run(); });
  on(root, 'pointerdown', (e) => {
    if (e.button > 0) return; held = true;
    try { root.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    const [x, y] = norm(e); lean(x * LEAN_MAX, y * LEAN_MAX); setPress(true);
  });
  const release = () => { held = false; if (!keyHeld) setPress(false); };
  on(root, 'pointerup', release);
  on(root, 'pointercancel', () => { release(); lean(0, 0); run(); });
  on(root, 'pointerleave', (e) => { if (held || e.pointerType === 'touch') return; lean(0, 0); run(); });
  // Keys: arrows move the viewpoint, Space or Enter on the button holds the picture deeper, Escape or Home looks straight on again.
  on(root, 'keydown', (e) => {
    const step = { ArrowLeft: [-0.34, 0], ArrowRight: [0.34, 0], ArrowUp: [0, -0.34], ArrowDown: [0, 0.34] }[e.key];
    if (step) { e.preventDefault(); lean(aim.x + step[0], aim.y + step[1]); run(); }
    else if (e.key === 'Escape' || e.key === 'Home') { keyHeld = false; lean(0, 0); setPress(false); }
  });
  on(button, 'click', (e) => { if (e.detail > 0) return; keyHeld = !keyHeld; setPress(keyHeld); });
  on(button, 'blur', () => { if (keyHeld) { keyHeld = false; setPress(false); } });
  on(img, 'load', () => { if (gl) { uploadPicture(); loadDepth(); if (depth.on) buildPlate(); } stillPicture(); size(); draw(); });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); });
  sight.observe(root);

  function stillPicture() {
    if (!flat || !img) return;
    const src = img.currentSrc || img.getAttribute('src') || '';
    flat.style.setProperty('--still', src ? `url("${src.replace(/"/g, '%22')}")` : 'none');
  }

  // ---------- starting, resizing, changing ----------
  function start(first) {
    size(); read(); stillPicture();
    if (gl) { uploadPicture(); loadDepth(); } else { root.dataset.flat = '1'; loadDepth(); }
    ready = true;
    if (first && !calm.matches) { eye.x = -0.95; eye.y = 0.55; eye.vx = eye.vy = 0; press.v = 0.9; press.vel = 0; last = performance.now(); frame = 0; }
    draw(); if (first && !calm.matches) run();
  }
  let resizing = 0;
  const ro = new ResizeObserver(() => { cancelAnimationFrame(resizing); resizing = requestAnimationFrame(() => { if (Math.round(root.clientWidth) !== W || Math.round(root.clientHeight) !== H) { size(); draw(); } }); });
  ro.observe(root);
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); });
  on(canvas, 'webglcontextrestored', () => { depthFor = ''; setupGl(); start(false); });
  if (!setupGl()) gl = null;
  start(true);

  return {
    update(next) {
      const moved = ('focusx' in next && next.focusx !== o.focusx) || ('focusy' in next && next.focusy !== o.focusy);
      o = { ...o, ...next };
      read(); size(); loadDepth(); tellCredit(); draw();
      // Moving the focal point shows where it is for a moment: it is the one control whose work is only seen in motion.
      if (moved && pinMark) { pinMark.dataset.show = '0'; void pinMark.offsetWidth; pinMark.dataset.show = '1'; }
    },
    replay() {
      if (calm.matches) { draw(); return; }
      eye.x = -0.95; eye.y = 0.55; eye.vx = eye.vy = 0; press.v = 0.9; press.vel = 0; lean(0, 0); aimPress = 0; run();
    },
    destroy() {
      disposed = true; off.abort(); cancelAnimationFrame(frame); cancelAnimationFrame(resizing); ro.disconnect(); sight.disconnect();
      if (gl) { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* already gone */ } }
      canvas.remove();
      root.style.removeProperty('--lean'); root.style.removeProperty('--pinx'); root.style.removeProperty('--piny'); delete root.dataset.flat;
      if (pinMark) delete pinMark.dataset.show;
      if (flat) { flat.style.removeProperty('--lx'); flat.style.removeProperty('--ly'); flat.style.removeProperty('--still'); }
      if (credit) credit.textContent = creditWas;
      button?.setAttribute('aria-pressed', 'false');
    },
  };
}
