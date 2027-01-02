const TAU = Math.PI * 2;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const seeded = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const BLEED = 14;          // the stage is this much larger than the box on every side
const FLAT = 0.14;         // how much of a period is flat at the tip and at the root of a tooth
const GAP = -0.5;          // the two doors overlap by a pixel when shut, so no light shows through the seam
const REBOUND = 0.0075;    // how far the doors bounce back after the slam, as a part of their travel
const GRAVITY = 2300;      // sparks and grit fall with this
const LAMP = [-0.52, -0.62, 0.6];

const VERT = `#version 300 es
void main(){ vec2 v = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;

// One door, drawn as steel: a height map (bevel, grooves, rivets, dents) turned into light from the top left, with paint, wear and stencil on top.
const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform vec2 uTex; uniform vec2 uBox; uniform float uS; uniform float uP; uniform float uA; uniform float uF; uniform float uGap; uniform float uK; uniform float uPhase; uniform float uSide; uniform float uSeed;
uniform vec3 uPaint; uniform vec3 uEdge; uniform sampler2D uMask;
out vec4 o;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
float seg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0); return length(pa - ba * h); }
float sw(float y){ float t = (y + uPhase) / uP - 0.25; float tt = abs(fract(t + 0.5) - 0.5); float hf = uF * 0.5; return tt < hf ? 1.0 : (tt > 0.5 - hf ? -1.0 : 1.0 - 2.0 * (tt - hf) / (0.5 - uF)); }
float seamX(float y){ return uBox.x * 0.5 + uA * sw(y) - uGap * 0.5; }
float dSeam(vec2 p){
  float P = uP, hf = uF * 0.5 * P;
  float xt = uBox.x * 0.5 + uA - uGap * 0.5, xr = uBox.x * 0.5 - uA - uGap * 0.5;
  float kk = floor((p.y + uPhase) / P - 0.25 + 0.5);
  float dm = 1e9;
  for (int i = -1; i <= 1; i++) {
    float cy = (kk + float(i) + 0.25) * P - uPhase;
    vec2 v0 = vec2(xt, cy - hf), v1 = vec2(xt, cy + hf), v2 = vec2(xr, cy + 0.5 * P - hf), v3 = vec2(xr, cy + 0.5 * P + hf), v4 = vec2(xt, cy + P - hf);
    dm = min(dm, seg(p, v0, v1)); dm = min(dm, seg(p, v1, v2)); dm = min(dm, seg(p, v2, v3)); dm = min(dm, seg(p, v3, v4));
  }
  return dm;
}
struct Info { float d; float g; float riv; float bolt; };
float height(vec2 p, out Info I){
  float k = uK;
  float d = dSeam(p) * (p.x < seamX(p.y) ? 1.0 : -1.0);
  float yb = 24.0 * k;
  float h = 0.0;
  float bw = 9.0 * k; float tb = clamp(d / bw, 0.0, 1.0);
  h += 5.5 * k * (1.0 - (1.0 - tb) * (1.0 - tb));
  float gb = (d - yb) / (1.3 * k); h -= 1.1 * k * exp(-gb * gb);
  float gw = (d - (yb + 34.0 * k)) / (1.6 * k); h -= 1.0 * k * exp(-gw * gw);
  float u = uBox.x * 0.5 - p.x;
  float u0 = uA + yb + 70.0 * k;
  float colW = max(230.0 * k, uBox.x * 0.16);
  float nrow = max(2.0, floor(uBox.y / (250.0 * k) + 0.5));
  float rowH = uBox.y / nrow;
  float cu = (u - u0) / colW;
  float gu = cu > -0.02 ? abs(cu - floor(cu + 0.5)) * colW : 1000.0;
  float gy = abs(p.y - rowH * clamp(floor(p.y / rowH + 0.5), 1.0, nrow - 1.0));
  float pm = smoothstep(yb + 40.0 * k, yb + 54.0 * k, d);
  float jj = floor(((p.y + uPhase) / uP - 0.25) * 2.0 + 0.5);
  vec2 dv = vec2(u - (uA + yb + 46.0 * k), p.y - ((jj * 0.5 + 0.25) * uP - uPhase));
  float rb = length(dv); float br = 15.0 * k; float bolt = 0.0;
  float g = min(min(gu, gy), abs(rb - 19.0 * k)) + (1.0 - pm) * 1000.0;
  float gg = g / (1.7 * k); h -= 1.5 * k * exp(-gg * gg);
  float gl = (g - 3.2 * k) / k; h += 0.5 * k * exp(-gl * gl);
  if (rb < br) { float x = rb / br; bolt = pow(1.0 - x * x, 0.55); h += 7.0 * k * bolt; h -= 1.3 * k * exp(-pow((x - 0.6) / 0.07, 2.0)); }
  float riv = 0.0;
  if (cu >= 0.0 && pm > 0.0) {
    float ci = floor(cu);
    vec2 q = vec2(u - (u0 + ci * colW), p.y - floor(p.y / rowH) * rowH);
    float inset = 17.0 * k, stp = 46.0 * k;
    float nx = max(1.0, floor((colW - 2.0 * inset) / stp + 0.5)), ny = max(1.0, floor((rowH - 2.0 * inset) / stp + 0.5));
    vec2 sp = vec2((colW - 2.0 * inset) / nx, (rowH - 2.0 * inset) / ny);
    vec2 gi = clamp(floor((q - inset) / sp + 0.5), vec2(0.0), vec2(nx, ny));
    bool per = gi.x < 0.5 || gi.x > nx - 0.5 || gi.y < 0.5 || gi.y > ny - 0.5;
    if (per) { float r = length(q - (inset + gi * sp)) / (5.6 * k); if (r < 1.0) riv = pow(1.0 - r * r, 0.7); }
    h += 3.4 * k * riv;
  }
  h += 1.3 * k * (fbm(p / (70.0 * k) + uSeed) - 0.5);
  h += 0.12 * k * (vn(p / (1.1 * k) + uSeed) - 0.5);
  I.d = d; I.g = g; I.riv = riv; I.bolt = bolt;
  return h;
}
void main(){
  vec2 c = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uS;
  float xm = uSide < 0.5 ? c.x : uTex.x - c.x;
  vec2 p = vec2(xm, c.y);
  Info I, J;
  float h0 = height(p, I);
  float cov = clamp(I.d * uS + 0.5, 0.0, 1.0);
  if (cov <= 0.0) { o = vec4(0.0); return; }
  float e = 0.6;
  float hx = (height(p + vec2(e, 0.0), J) - height(p - vec2(e, 0.0), J)) / (2.0 * e);
  float hy = (height(p + vec2(0.0, e), J) - height(p - vec2(0.0, e), J)) / (2.0 * e);
  if (uSide > 0.5) hx = -hx;
  vec3 n = normalize(vec3(-hx, -hy, 1.0));
  float k = uK; float d = I.d; float yb = 24.0 * k;
  vec3 paint = uPaint * (0.93 + 0.14 * fbm(p / (160.0 * k) + uSeed * 3.1));
  float streak = fbm(vec2(p.x / (38.0 * k), p.y / (420.0 * k)) + uSeed);
  paint *= 1.0 - 0.2 * smoothstep(0.45, 0.8, streak);
  float n1 = fbm(p / (7.0 * k) + uSeed * 1.7), n2 = fbm(p / (2.1 * k) + uSeed * 0.7);
  float wear = smoothstep(0.44, 0.62, n1 * 0.65 + n2 * 0.5) * (exp(-d / (5.0 * k)) + 0.1 * exp(-d / (60.0 * k)));
  float bare = clamp(wear * 1.6, 0.0, 1.0);
  vec3 steel = vec3(0.58, 0.61, 0.60) * (0.82 + 0.3 * n2);
  vec3 col = mix(paint, steel, bare);
  float band = smoothstep(yb + 0.8 * k, yb - 0.4 * k, d) * step(0.0, d);
  vec3 yel = uEdge * (0.9 + 0.14 * n1);
  yel = mix(yel, yel * 0.62, smoothstep(0.5, 0.9, streak) * 0.6);
  float yWear = smoothstep(0.5, 0.66, n2 * 0.6 + n1 * 0.55) * (exp(-d / (9.0 * k)) * 0.9 + 0.06);
  float yBare = clamp(yWear * 1.5, 0.0, 1.0);
  col = mix(col, mix(yel, steel * 0.8, yBare), band);
  float isSteel = max(max(bare * (1.0 - band), yBare * band), I.bolt * 0.85);
  col = mix(col, steel * (0.7 + 0.3 * n2), clamp(I.bolt * I.bolt * 0.62 + I.bolt * 0.1, 0.0, 1.0));
  float m = texture(uMask, c / vec2(uTex.x, uBox.y)).r;
  float mw = m * (1.0 - 0.6 * smoothstep(0.5, 0.72, fbm(p / (3.0 * k) + 4.0)));
  col = mix(col, vec3(0.91, 0.89, 0.8) * (0.9 + 0.12 * n2), clamp(mw * 0.96, 0.0, 1.0));
  float grv = exp(-pow(I.g / (2.4 * k), 2.0));
  col = mix(col, vec3(0.32, 0.18, 0.1), 0.34 * grv * smoothstep(0.4, 0.8, streak));
  vec3 L = normalize(vec3(${LAMP.join(', ')}));
  float dif = max(dot(n, L), 0.0);
  vec3 Hh = normalize(L + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, Hh), 0.0), mix(22.0, 60.0, isSteel)) * mix(0.2, 0.85, isSteel);
  float lit = 0.34 + 1.107 * dif;
  float worldX = uSide < 0.5 ? xm : uBox.x - xm;
  lit *= mix(1.12, 0.8, c.y / uBox.y) * mix(1.07, 0.87, worldX / uBox.x);
  lit *= 1.0 - 0.3 * grv;
  col = col * lit + spec * (1.0 - 0.6 * grv) * vec3(0.96, 0.97, 0.95) * (1.0 - mw * 0.8);
  col = min(col, vec3(1.0));
  o = vec4(col * cov, cov);
}`;

/** Safari gives the whole step of a letter where its ink is asked for. There the empty margins of the first and the last letter are read once from a small drawing and taken off. */
const margins = new Map(); let eye = null;
function inkOf(pen, text) {
  const m = pen.measureText(text), L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight, s = [...text.trim()]; if (!s.length || !(m.width > 0) || Math.abs(L + R - m.width) > 0.01) return m;
  const size = parseFloat((/([\d.]+)px/.exec(pen.font) || [])[1]) || 100, at = Math.min(size, 200), k = size / at, pad = Math.ceil(at / 3);
  const side = (ch) => {
    const step = pen.measureText(ch).width / k, key = `${pen.font}|${ch}|${step.toFixed(1)}`; let r = margins.get(key); if (r) return r;
    const w = Math.ceil(step) + 2 * pad, h = Math.ceil(at * 1.9); eye ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    eye.canvas.width = w; eye.canvas.height = h; eye.font = pen.font.replace(/[\d.]+px/, `${at}px`); eye.fillText(ch, pad, at * 1.3);
    const d = eye.getImageData(0, 0, w, h).data, most = new Array(w).fill(0); for (let i = 3; i < d.length; i += 4) { const x = ((i - 3) / 4) % w; if (d[i] > most[x]) most[x] = d[i]; }
    const a = most.findIndex((v) => v > 12), b = most.findLastIndex((v) => v > 12); r = a < 0 ? [0, 0] : [(a + 1 - most[a] / 255 - pad) * k, (pad + step - b - most[b] / 255) * k];
    margins.set(key, r); return r;
  };
  return { width: m.width, actualBoundingBoxLeft: L - side(s[0])[0], actualBoundingBoxRight: R - side(s.at(-1))[1], actualBoundingBoxAscent: m.actualBoundingBoxAscent, actualBoundingBoxDescent: m.actualBoundingBoxDescent, fontBoundingBoxAscent: m.fontBoundingBoxAscent, fontBoundingBoxDescent: m.fontBoundingBoxDescent };
}

export function mount(root, options = {}) {
  let o = { teeth: 5, weight: 6, peek: 12, numbers: true, ...options };
  const q = (s) => root.querySelector(s);
  const stage = q('.mt-blast-doors__stage'); const pagesEl = q('.mt-blast-doors__pages');
  const cv = q('.mt-blast-doors__doors'); const fxcv = q('.mt-blast-doors__fx');
  const go = q('.mt-blast-doors__go'); const say = q('.mt-blast-doors__say');
  const ctx = cv.getContext('2d'); const fx = fxcv.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const on = (e, f, t = root) => t.addEventListener(e, f, { signal: off.signal });
  const random = seeded(11);
  const probe = document.createElement('canvas'); probe.width = probe.height = 1; const pg = probe.getContext('2d', { willReadFrequently: true });
  const rgbOf = (str, fb) => { pg.clearRect(0, 0, 1, 1); pg.fillStyle = fb; pg.fillStyle = str; pg.fillRect(0, 0, 1, 1); const d = pg.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };

  // geometry, all in css pixels of the stage (the box plus the bleed)
  let W = 0; let H = 0; let Ws = 0; let Hs = 0; let k = 1; let P = 100; let A = 20; let yb = 24; let texW = 0; let x0R = 0; let T = 0; let n = 5; let S = 1; let dpr = 1;
  let paintRgb = [27, 58, 45]; let edgeRgb = [242, 185, 12]; let glow = [255, 226, 170];
  let doorCv = [null, null]; let shadowCv = [null, null]; let frameCv = null; let maskCv = [null, null]; let gl = null; let prog = null; let glCv = null; let loc = null; let glOk = true;
  let cur = 0; let number = 1; let phase = 'idle'; let pt = 0; let p = 1; let p0 = 1; let D = 0.3; let holdLeft = 0; let st = 0; let ra = 0;
  let hits = []; let sparks = []; let puffs = []; let grit = []; let flashes = [];
  let frame = 0; let lastTs = 0; let seen = true; let ready = false; let baked = false; let destroyed = false; let bakeTimer = 0; let lastD = null; let said = false;

  // ---------------------------------------------------------------- the pages
  const pages = () => [...pagesEl.children].filter((el) => el.nodeType === 1);
  function showPage(i) {
    const list = pages(); if (!list.length) return;
    cur = ((i % list.length) + list.length) % list.length; number = cur + 1;
    list.forEach((el, j) => { el.toggleAttribute('data-on', j === cur); el.inert = j !== cur; });
    const bg = getComputedStyle(list[cur]).backgroundColor;
    glow = /rgba\(.*,\s*0\)$/.test(bg) ? [255, 226, 170] : rgbOf(bg, '#ffe2aa');
    if (list.length > 1) say.textContent = `Page ${cur + 1} of ${list.length}`;
  }

  // ---------------------------------------------------------------- the shape of the teeth
  const sw = (y, phaseY = 0) => {
    const t = (y + phaseY) / P - 0.25; const tt = Math.abs(((t + 0.5) % 1 + 1) % 1 - 0.5); const hf = FLAT * 0.5;
    return tt < hf ? 1 : tt > 0.5 - hf ? -1 : 1 - 2 * (tt - hf) / (0.5 - FLAT);
  };
  function seamPath(g, side, dx) {
    // the seam of one door as a line: side 0 is the left door, side 1 the right
    const hf = FLAT * 0.5 * P; const x = (s) => Ws / 2 + A * s + (side ? GAP / 2 : -GAP / 2) + dx;
    g.beginPath();
    for (let i = -1; i <= n + 1; i++) {
      const cy = (i + 0.25) * P;
      const pts = [[1, cy - hf], [1, cy + hf], [-1, cy + P / 2 - hf], [-1, cy + P / 2 + hf]];
      for (let j = 0; j < 4; j++) { const [s, y] = pts[j]; if (i === -1 && j === 0) g.moveTo(x(s), y); else g.lineTo(x(s), y); }
    }
  }

  // ---------------------------------------------------------------- reading the page, measuring
  function readColours() {
    const cs = getComputedStyle(root);
    paintRgb = rgbOf(cs.getPropertyValue('--steel').trim() || '#1b3a2d', '#1b3a2d');
    edgeRgb = rgbOf(cs.getPropertyValue('--signal').trim() || '#f2b90c', '#f2b90c');
  }
  function measure() {
    Ws = W + BLEED * 2; Hs = H + BLEED * 2;
    k = clamp(Math.min(Ws / 1300, Hs / 760), 0.42, 1.7);
    n = Math.min(clamp(Math.round(o.teeth), 2, 9), Math.max(2, Math.floor(Hs / 64)));
    P = Hs / n; A = Math.min(0.29 * P, Ws * 0.09); yb = 24 * k;
    texW = Ws / 2 + A + 4; x0R = Ws - texW;
    const peekPx = clamp(o.peek, 0, 20) / 100 * W;
    T = Math.max(Ws / 2 + A - BLEED - peekPx, 0) + 1;
    root.style.setProperty('--peek-px', `${peekPx.toFixed(1)}px`);
  }

  // ---------------------------------------------------------------- baking the doors
  function glSetup() {
    if (gl || !glOk) return;
    try {
      glCv = document.createElement('canvas');
      gl = glCv.getContext('webgl2', { antialias: false, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: false });
      if (!gl) throw new Error('none');
      const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader'); return s; };
      prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
      loc = {}; for (const name of ['uRes', 'uTex', 'uBox', 'uS', 'uP', 'uA', 'uF', 'uGap', 'uK', 'uPhase', 'uSide', 'uSeed', 'uPaint', 'uEdge', 'uMask']) loc[name] = gl.getUniformLocation(prog, name);
    } catch (err) { glOk = false; gl = null; glCv = null; }
  }
  function drawMask(side, tw, th) {
    const c = maskCv[side] || (maskCv[side] = document.createElement('canvas')); c.width = tw; c.height = th;
    const g = c.getContext('2d'); g.clearRect(0, 0, tw, th);
    if (!o.numbers) return c;
    const text = String(number % 100).padStart(2, '0')[side];
    const availW = Ws / 2 - A - yb - 80 * k - BLEED; const targetH = Math.min(0.5 * H, availW / 0.5);
    g.font = '900 200px "Big Shoulders Stencil", "Big Shoulders", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const m = inkOf(g, text); const bh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent; const bw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight;
    const sc = Math.min(targetH / Math.max(bh, 1), availW / Math.max(bw, 1)); if (!(sc > 0.03) || availW < 30) return c;
    const cxp = BLEED + 40 * k + availW / 2; const x = (side ? texW - cxp : cxp) * S; const y = Hs / 2 * S;
    g.save(); g.translate(x, y); g.scale(sc * S, sc * S); g.fillStyle = '#fff';
    g.fillText(text, (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2, (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
    g.restore(); return c;
  }
  function bakeDoors() {
    S = Math.min(dpr, 2); const maxPx = 4096; if (Math.max(texW, Hs) * S > maxPx) S = maxPx / Math.max(texW, Hs);
    const tw = Math.ceil(texW * S); const th = Math.ceil(Hs * S);
    glSetup();
    for (let side = 0; side < 2; side++) {
      const c = doorCv[side] || (doorCv[side] = document.createElement('canvas')); c.width = tw; c.height = th;
      const g = c.getContext('2d'); g.clearRect(0, 0, tw, th);
      const mask = drawMask(side, tw, th);
      if (gl) {
        glCv.width = tw; glCv.height = th; gl.viewport(0, 0, tw, th); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(prog);
        const tex = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.uniform1i(loc.uMask, 0);
        gl.uniform2f(loc.uRes, tw, th); gl.uniform2f(loc.uTex, texW, Hs); gl.uniform2f(loc.uBox, Ws, Hs); gl.uniform1f(loc.uS, S);
        gl.uniform1f(loc.uP, P); gl.uniform1f(loc.uA, A); gl.uniform1f(loc.uF, FLAT); gl.uniform1f(loc.uGap, GAP); gl.uniform1f(loc.uK, k);
        gl.uniform1f(loc.uPhase, side ? P / 2 : 0); gl.uniform1f(loc.uSide, side); gl.uniform1f(loc.uSeed, 3.7);
        gl.uniform3f(loc.uPaint, paintRgb[0] / 255, paintRgb[1] / 255, paintRgb[2] / 255); gl.uniform3f(loc.uEdge, edgeRgb[0] / 255, edgeRgb[1] / 255, edgeRgb[2] / 255);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        g.drawImage(glCv, 0, 0); gl.deleteTexture(tex);
      } else flatDoor(g, side, tw, th);
    }
  }
  // Without WebGL the doors are flat plates with a lit and a dark edge and the yellow band.
  function flatDoor(g, side, tw, th) {
    g.save(); g.scale(S, S); if (side) { g.translate(texW, 0); g.scale(-1, 1); }
    const body = new Path2D(); const hf = FLAT * 0.5 * P; const ph = side ? P / 2 : 0;
    body.moveTo(0, -4);
    for (let i = -1; i <= n + 1; i++) {
      const cy = (i + 0.25) * P - ph; const pts = [[1, cy - hf], [1, cy + hf], [-1, cy + P / 2 - hf], [-1, cy + P / 2 + hf]];
      for (let j = 0; j < 4; j++) { const [s, y] = pts[j]; if (i === -1 && j === 0) body.lineTo(Ws / 2 + A * s - GAP / 2, y); else body.lineTo(Ws / 2 + A * s - GAP / 2, y); }
    }
    body.lineTo(0, Hs + P); body.closePath();
    const lg = g.createLinearGradient(0, 0, 0, Hs); const pr = paintRgb;
    lg.addColorStop(0, `rgb(${Math.min(255, pr[0] * 1.25)},${Math.min(255, pr[1] * 1.25)},${Math.min(255, pr[2] * 1.25)})`); lg.addColorStop(1, `rgb(${pr[0] * 0.8},${pr[1] * 0.8},${pr[2] * 0.8})`);
    g.save(); g.beginPath(); g.rect(0, 0, texW, Hs); g.clip(); g.fillStyle = lg; g.fill(body);
    g.clip(body); g.lineJoin = 'miter'; g.strokeStyle = `rgb(${edgeRgb})`; g.lineWidth = yb * 2; g.stroke(body);
    g.strokeStyle = side ? 'rgba(255,255,255,.5)' : 'rgba(0,0,0,.5)'; g.lineWidth = 6; g.stroke(body);
    g.restore(); g.restore();
  }
  function bakeShadows() {
    const sc = S * 0.5; const m = 70; const OFF = 3000;
    for (let side = 0; side < 2; side++) {
      const c = shadowCv[side] || (shadowCv[side] = document.createElement('canvas')); c.width = Math.ceil((texW + m * 2) * sc); c.height = Math.ceil((Hs + m * 2) * sc);
      const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
      for (const [blur, ox, oy, a] of [[28, 15, 20, 0.5], [7, 4, 5, 0.55]]) {
        g.shadowColor = `rgba(4,12,8,${a})`; g.shadowBlur = blur * sc; g.shadowOffsetX = (OFF + ox) * sc; g.shadowOffsetY = oy * sc;
        g.drawImage(doorCv[side], (m - OFF) * sc, m * sc, texW * sc, Hs * sc);
      }
    }
    // the opening is a recess: its top and its left edge throw a shadow onto the page
    frameCv = frameCv || document.createElement('canvas'); frameCv.width = Math.ceil(Ws); frameCv.height = Math.ceil(Hs);
    const f = frameCv.getContext('2d'); f.clearRect(0, 0, frameCv.width, frameCv.height);
    let gr = f.createLinearGradient(0, BLEED, 0, BLEED + 30 * k + 8); gr.addColorStop(0, 'rgba(4,10,7,.34)'); gr.addColorStop(1, 'rgba(4,10,7,0)'); f.fillStyle = gr; f.fillRect(0, BLEED, Ws, 30 * k + 8);
    gr = f.createLinearGradient(BLEED, 0, BLEED + 20 * k + 6, 0); gr.addColorStop(0, 'rgba(4,10,7,.22)'); gr.addColorStop(1, 'rgba(4,10,7,0)'); f.fillStyle = gr; f.fillRect(BLEED, BLEED, 20 * k + 6, H);
  }
  function sizeCanvases() {
    for (const c of [cv, fxcv]) { c.width = Math.max(1, Math.round(Ws * dpr)); c.height = Math.max(1, Math.round(Hs * dpr)); }
  }
  function rebuild() {
    if (!W || !H || destroyed) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2); readColours(); measure(); sizeCanvases(); bakeDoors(); bakeShadows(); baked = true; paint(); drawFx();
  }
  function rebakeSoon(now = false) { clearTimeout(bakeTimer); if (now) rebuild(); else bakeTimer = setTimeout(rebuild, 90); }

  // ---------------------------------------------------------------- painting a frame
  const d0 = () => p * T;
  function paint() {
    if (!baked) return;
    const rm = calm.matches; const d = rm ? T : d0(); const prev = lastD == null || rm ? d : lastD; lastD = d;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, Ws, Hs); ctx.globalAlpha = 1;
    ctx.drawImage(frameCv, 0, 0, Ws, Hs);
    const m = 70;
    for (let side = 0; side < 2; side++) ctx.drawImage(shadowCv[side], (side ? x0R + d : -d) - m, -m, texW + m * 2, Hs + m * 2);
    const speed = Math.abs(prev - d); const copies = speed > 26 ? Math.min(8, Math.ceil(speed / 14)) : 1;
    if (copies === 1) { drawDoor(1, d); drawDoor(0, d); }
    else {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < copies; i++) { const dd = prev + (d - prev) * ((i + 0.5) / copies); ctx.globalAlpha = 1 / copies; drawDoor(1, dd); drawDoor(0, dd); }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    }
    // with reduced motion the doors do not travel: the shut doors fade in over the resting ones
    if (rm && ra > 0.002) { ctx.globalAlpha = ra; drawDoor(1, 0); drawDoor(0, 0); ctx.globalAlpha = 1; }
    // the light of the next room wraps round the edge of each door
    const vis = clamp(d / (28 * k) + 0.2, 0, 1) * 0.42;
    if (vis > 0.02 && d > 0.5 && !(rm && ra > 0.5)) {
      const mix = glow.map((v) => Math.round(v + (255 - v) * 0.55));
      ctx.save(); ctx.lineJoin = 'miter'; ctx.strokeStyle = `rgba(${mix},${vis})`; ctx.lineWidth = 1.5 * k + 0.5; ctx.shadowColor = `rgba(${glow},${vis})`; ctx.shadowBlur = 20 * k;
      seamPath(ctx, 0, -d); ctx.stroke(); seamPath(ctx, 1, d); ctx.stroke(); ctx.restore();
    }
  }
  function drawDoor(side, d) { ctx.drawImage(doorCv[side], side ? x0R + d : -d, 0, texW, Hs); }

  // ---------------------------------------------------------------- sparks, dust, the flash
  const burst = (str) => {
    const wt = 0.45 + o.weight * 0.1;
    const ns = Math.round((34 + o.weight * 10) * str);
    for (let i = 0; i < ns; i++) {
      const y = random() * Hs; const dir = random() < 0.5 ? -1 : 1; const sp = (380 + Math.pow(random(), 1.8) * 1500) * wt * (0.6 + str * 0.4);
      sparks.push({ x: Ws / 2 + A * sw(y) + dir * 2, y, vx: dir * sp * (0.5 + random() * 0.5), vy: -sp * (random() * 0.55 - 0.12), age: 0, life: 0.1 + Math.pow(random(), 2.2) * 0.42, w: (0.9 + random() * 1.7) * Math.max(k, 0.8) });
    }
    const np = Math.round((9 + o.weight * 3) * str);
    for (let i = 0; i < np; i++) puffs.push({ x: random() * Ws, y: BLEED + random() * 8, vx: (random() - 0.5) * 40, vy: 25 + random() * 70, r: (26 + random() * 46) * k, gr: (30 + random() * 40) * k, age: -random() * 0.08, life: 0.8 + random() * 0.7, a: 0.2 + 0.06 * wt });
    const nsd = Math.round(7 * str);
    for (let i = 0; i < nsd; i++) { const y = random() * Hs; const dir = random() < 0.5 ? -1 : 1; puffs.push({ x: Ws / 2 + A * sw(y), y, vx: dir * (90 + random() * 260) * wt, vy: -10 + random() * 40, r: (12 + random() * 22) * k, gr: (30 + random() * 40) * k, age: 0, life: 0.45 + random() * 0.4, a: 0.22 }); }
    const ng = Math.round((16 + o.weight * 4) * str);
    for (let i = 0; i < ng; i++) grit.push({ x: BLEED + random() * W, y: BLEED + random() * 12, vx: (random() - 0.5) * 24, vy: 40 + random() * 240, age: -random() * 0.1, life: 0.5 + random() * 0.6, s: (1 + random() * 1.6) * Math.max(k, 0.7) });
    flashes.push({ age: 0, a: str });
  };
  function advanceFx(dt) {
    for (const s of sparks) { s.age += dt; s.vy += GRAVITY * dt; s.vx *= 1 - 1.1 * dt; s.px = s.x; s.py = s.y; s.x += s.vx * dt; s.y += s.vy * dt; }
    sparks = sparks.filter((s) => s.age < s.life);
    for (const s of puffs) { s.age += dt; if (s.age > 0) { s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - 2.2 * dt; s.vy *= 1 - 0.9 * dt; } }
    puffs = puffs.filter((s) => s.age < s.life);
    for (const s of grit) { s.age += dt; if (s.age > 0) { s.vy += 900 * dt; s.x += s.vx * dt; s.y += s.vy * dt; } }
    grit = grit.filter((s) => s.age < s.life && s.y < Hs);
    for (const f of flashes) f.age += dt; flashes = flashes.filter((f) => f.age < 0.16);
  }
  function drawFx() {
    fx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.clearRect(0, 0, Ws, Hs);
    if (calm.matches) return;
    for (const s of puffs) {
      if (s.age <= 0) continue; const t = s.age / s.life; const r = s.r + s.gr * Math.sqrt(t); const a = s.a * (1 - t) * (1 - t) * Math.min(1, t * 12);
      const gr = fx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r); gr.addColorStop(0, `rgba(222,214,196,${a})`); gr.addColorStop(1, 'rgba(222,214,196,0)'); fx.fillStyle = gr; fx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
    }
    for (const s of grit) { if (s.age <= 0) continue; fx.globalAlpha = (1 - s.age / s.life) * 0.8; fx.fillStyle = '#d8d0bc'; fx.fillRect(s.x, s.y, s.s, s.s * 1.6); }
    fx.globalAlpha = 1; fx.globalCompositeOperation = 'lighter'; fx.lineCap = 'round';
    for (const f of flashes) {
      const t = f.age / 0.16; const a = f.a * (1 - t) * (1 - t); seamPath(fx, 0, 0); fx.lineJoin = 'round';
      for (const [w, c, al] of [[60, '255,140,40', 0.14], [26, '255,180,80', 0.26], [10, '255,232,180', 0.7], [3, '255,255,248', 1]]) { fx.strokeStyle = `rgba(${c},${al * a})`; fx.lineWidth = w * k * (0.7 + 0.3 * (1 - t)); fx.stroke(); }
      fx.fillStyle = `rgba(255,214,150,${0.1 * a})`; fx.fillRect(0, 0, Ws, Hs);
    }
    for (const s of sparks) {
      const t = s.age / s.life; const a = (1 - t * t); const c = t < 0.3 ? '255,238,190' : t < 0.65 ? '255,150,50' : '214,70,24';
      fx.beginPath(); fx.moveTo(s.x - s.vx * 0.05, s.y - s.vy * 0.05); fx.lineTo(s.x, s.y);
      fx.strokeStyle = `rgba(255,120,30,${a * 0.28})`; fx.lineWidth = s.w * 3.4 * (1 - t * 0.5); fx.stroke();
      fx.strokeStyle = `rgba(${c},${a})`; fx.lineWidth = s.w * (1 - t * 0.5); fx.stroke();
    }
    fx.globalCompositeOperation = 'source-over'; fx.shadowBlur = 0;
  }
  const fxAlive = () => sparks.length || puffs.length || grit.length || flashes.length;

  // ---------------------------------------------------------------- the shudder: every blow rings and dies away
  function shake() {
    let x = 0; let y = 0; let r = 0; const amp = Math.min(W, H) * 0.027 * (0.3 + 0.1 * o.weight);
    for (const h of hits) { const t = st - h.t; if (t < 0 || t > 1.3) continue; const e = Math.exp(-6.2 * t) * amp * h.a; x += e * Math.cos(TAU * 13 * t); y += e * 0.7 * Math.cos(TAU * 10 * t + 0.9); r += e * 0.012 * Math.cos(TAU * 8 * t + 0.4); }
    hits = hits.filter((h) => st - h.t < 1.3);
    return [x, y, r];
  }
  let shaking = false;
  function applyShake() {
    if (calm.matches) { if (shaking) { stage.style.transform = ''; shaking = false; } return; }
    const [x, y, r] = shake();
    if (Math.abs(x) + Math.abs(y) < 0.05 && !hits.length) { if (shaking) { stage.style.transform = ''; shaking = false; } return; }
    stage.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${r.toFixed(3)}deg)`; shaking = true;
  }

  // ---------------------------------------------------------------- the sequence
  const closeSecs = () => 0.3 - o.weight * 0.006;
  const OPEN_SECS = 0.64;
  function slam(str) {
    hits.push({ t: st, a: str });
    if (str >= 1) {
      holdLeft = 22 + o.weight * 4;
      showPage(cur + 1); if (baked) { bakeDoors(); paint(); }
    } else holdLeft = 12;
    burst(str);
  }
  function startClose() {
    if (calm.matches) { phase = 'fade-in'; pt = 0; ra = 0; } else { p0 = p; D = Math.max(0.13, closeSecs() * Math.sqrt(Math.max(p0, 0.15))); phase = 'close'; pt = 0; }
    root.setAttribute('data-busy', ''); wake();
  }
  function trigger() {
    if (!ready || !baked) return;
    if (phase === 'idle' || phase === 'open' || phase === 'fade-out') startClose();
  }
  function stepSim(dt) {
    st += dt; pt += dt;
    switch (phase) {
      case 'close': { const t = Math.min(1, pt / D); p = p0 * (1 - Math.pow(t, 2.4)); if (t >= 1) { p = 0; slam(1); phase = 'rise'; pt = 0; } break; }
      case 'rise': { const t = Math.min(1, pt / 0.055); p = REBOUND * (1 - (1 - t) * (1 - t)); if (t >= 1) { phase = 'fall'; pt = 0; } break; }
      case 'fall': { const t = Math.min(1, pt / 0.05); p = REBOUND * (1 - t * t); if (t >= 1) { p = 0; slam(0.38); phase = 'dwell'; pt = 0; } break; }
      case 'dwell': { if (pt >= 0.04) { phase = 'open'; pt = 0; } break; }
      case 'open': {
        const t = Math.min(1, pt / OPEN_SECS); const x = Math.pow(t, 1.4); p = 1 - Math.pow(1 - x, 2.4);
        if (t >= 1) { p = 1; phase = 'idle'; root.removeAttribute('data-busy'); hits.push({ t: st, a: 0.05 }); for (let i = 0; i < 6; i++) puffs.push({ x: random() < 0.5 ? BLEED + 4 : Ws - BLEED - 4, y: random() * Hs, vx: (random() - 0.5) * 30, vy: 10 + random() * 30, r: 14 * k, gr: 30 * k, age: 0, life: 0.5, a: 0.12 }); }
        break;
      }
      case 'fade-in': { ra = Math.min(1, pt / 0.12); if (pt >= 0.12) { p = 0; showPage(cur + 1); if (baked) { bakeDoors(); paint(); } phase = 'fade-out'; pt = 0; } break; }
      case 'fade-out': { ra = Math.max(0, 1 - pt / 0.12); if (pt >= 0.12) { ra = 0; p = 1; phase = 'idle'; root.removeAttribute('data-busy'); } break; }
      default: break;
    }
  }
  function wake() { if (!frame && seen && ready) { lastTs = 0; frame = requestAnimationFrame(tick); } }
  function tick(ts) {
    frame = 0; if (destroyed) return;
    const dtRaw = lastTs ? Math.min(0.05, Math.max(0, ts - lastTs) / 1000) : 1 / 60; lastTs = ts;
    if (holdLeft > 0) { holdLeft -= dtRaw * 1000; paint(); drawFx(); frame = requestAnimationFrame(tick); return; }
    stepSim(dtRaw); advanceFx(dtRaw); paint(); drawFx(); applyShake();
    if (phase !== 'idle' && phase !== 'fade-out' || (phase === 'fade-out' && ra > 0) || fxAlive() || hits.length) frame = requestAnimationFrame(tick);
    else { lastTs = 0; lastD = null; paint(); drawFx(); applyShake(); }
  }
  function settleNow() {
    phase = 'idle'; p = 1; ra = 0; holdLeft = 0; hits = []; sparks = []; puffs = []; grit = []; flashes = []; root.removeAttribute('data-busy'); lastD = null;
    stage.style.transform = ''; shaking = false; if (baked) { paint(); drawFx(); }
  }

  // ---------------------------------------------------------------- wiring
  on('click', (e) => { if (e.target.closest('.mt-blast-doors__go')) trigger(); });
  const ro = new ResizeObserver((es) => {
    const r = es[es.length - 1].contentRect; const nw = Math.round(r.width); const nh = Math.round(r.height);
    if (nw === W && nh === H) return; W = nw; H = nh; if (!W || !H) return;
    rebakeSoon(!baked || phase !== 'idle');
  });
  ro.observe(root);
  const io = new IntersectionObserver((es) => { seen = es[es.length - 1].isIntersecting; if (seen && phase !== 'idle') wake(); });
  io.observe(root);
  const onMotion = () => settleNow(); calm.addEventListener('change', onMotion);
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('900 100px "Big Shoulders Stencil"', '0123456789'), document.fonts.load('900 100px "Big Shoulders"', 'Aa')]).then(() => { if (!destroyed && baked && o.numbers) rebakeSoon(); }).catch(() => {});
  }
  showPage(0); number = 1;
  root.setAttribute('data-live', ''); ready = true;
  W = root.offsetWidth; H = root.offsetHeight; if (W && H) rebuild();

  return {
    update(next) {
      const was = { teeth: o.teeth, peek: o.peek, numbers: o.numbers };
      o = { ...o, ...next };
      const c0 = `${paintRgb}|${edgeRgb}`; readColours();
      const changed = was.teeth !== o.teeth || was.peek !== o.peek || was.numbers !== o.numbers || c0 !== `${paintRgb}|${edgeRgb}`;
      if (!pages().some((el) => el.hasAttribute('data-on'))) showPage(cur);
      if (changed) { if (phase !== 'idle') settleNow(); rebakeSoon(true); }
    },
    replay() { trigger(); },
    destroy() {
      destroyed = true; clearTimeout(bakeTimer); cancelAnimationFrame(frame); frame = 0; off.abort(); ro.disconnect(); io.disconnect(); calm.removeEventListener('change', onMotion);
      for (const el of pages()) { el.removeAttribute('data-on'); el.inert = false; }
      stage.style.transform = ''; root.removeAttribute('data-busy'); root.removeAttribute('data-live'); root.style.removeProperty('--peek-px'); say.textContent = '';
      ctx.clearRect(0, 0, cv.width, cv.height); fx.clearRect(0, 0, fxcv.width, fxcv.height); cv.width = cv.height = fxcv.width = fxcv.height = 1;
      if (gl) { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      gl = null; glCv = null; doorCv = [null, null]; shadowCv = [null, null]; maskCv = [null, null]; frameCv = null;
    },
  };
}
