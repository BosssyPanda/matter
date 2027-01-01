// Awning: woven canvas drawn live in WebGL2 (roll, slope, flap, shadow), real links on top.
const VERT = `#version 300 es
void main() { vec2 v = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(v * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uDpr, uU, uT, uSW, uPh;
uniform vec4 uG;   // roll axis y, roll radius, top of the flap, flap height
uniform vec4 uM;   // swing angle, ripple height, shadow length, how far out
uniform vec3 uA, uB; uniform vec4 uFix; // linear colours; replaced panel, stain panel, patched scallop, stain y
out vec4 o;
const float PI = 3.14159265;
const vec3 LD = vec3(-.4534, -.6549, .6046);
float h1(float n) { return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.; a *= .5; } return s; }
vec2 wvG(vec2 q) { vec2 w = q * (6.28318 / 2.7); return vec2(.5 * cos(w.x) * cos(w.y * .5 + .8) - .25 * sin(w.y) * sin(w.x * .5 + 1.7), .5 * cos(w.y) * cos(w.x * .5 + 1.7) - .25 * sin(w.x) * sin(w.y * .5 + .8)); }
vec3 lit(vec3 alb, vec3 n, float ao, float lamp) {
  n = normalize(n); float d = max(dot(n, LD), 0.);
  vec3 c = alb * (vec3(.92, .98, 1.08) * (.21 + .08 * -n.y) * ao + vec3(1., .9, .74) * (.80 * d * lamp) * mix(.5, 1., ao));
  return c;
}
vec3 enc(vec3 c) { c = 1.12 * c / (1. + .12 * c); return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
float sagAt(float x, float sw, float U, out float slope) {
  float xs = x + uPh, i = floor(xs / sw), xc = (fract(xs / sw) - .5) * sw;
  float d = min(.34 * sw, 24. * U) * (.92 + .16 * h1(i + 7.));
  float rr = (sw * sw * .25 + d * d) / (2. * d), rt = sqrt(max(rr * rr - xc * xc, 1.));
  slope = -xc / rt; return rt - (rr - d);
}
// the weave, stitched seams and faults of one panel of cloth
vec3 panel(vec2 p, float ic, float fc, float swpx, vec3 alb, float U, inout vec3 n, float bellow, float seamK) {
  float rnd = h1(ic);
  float nx = -bellow * (.7 + .6 * rnd) * PI * cos(PI * fc) / swpx;
  n.x += nx;
  float db = min(fc, 1. - fc) * swpx;
  float groove = 1. - smoothstep(0., 1.5, db);
  float sx = 1. - smoothstep(0., .6, abs(db - 3.4));
  float dash = step(.5, fract(p.y / 4.3 + ic * .37));
  n.x += (fc < .5 ? -1. : 1.) * .55 * groove * seamK;
  alb *= 1. - .42 * groove * seamK; alb *= 1. - .2 * sx * dash * seamK;
  vec2 g = wvG(p);
  float dprK = mix(.55, 1., smoothstep(1., 2., uDpr));
  n.xy += g * .075 * dprK;
  float thread = h2(floor(p / 2.7));
  alb *= .955 + .07 * thread;
  alb *= .97 + .06 * vn(vec2(p.x * .02, p.y * .9 + ic * 9.));
  alb *= .95 + .1 * fbm(vec2(p.x * .006 + ic, p.y * .011));
  return alb;
}
// one sun from the top left: most of the cloth in half shade, a lit third on the left, and the shadow of a pole across it
float sun(vec2 p) {
  float broad = smoothstep(.04 * uRes.x, .96 * uRes.x, p.x + .2 * p.y);
  float d = p.x + .42 * p.y - .3 * uRes.x;
  float pole = 1. - smoothstep(11. * uU, 16. * uU, abs(d));
  return mix(1.6, .45, broad) * (1. - .7 * pole);
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  float U = uU, yc = uG.x, R = uG.y, hem = uG.z, V = uG.w;
  float psi = uM.x, wA = uM.y, hd = uM.z;
  float cx = uRes.x * .5, sw = uSW, ch = 2.7 * U, bw = 5.4 * U;
  float wv = wA * (sin(p.x * .0105 - uT * 5.3) + .55 * sin(p.x * .0262 - uT * 8.6 + 1.3));
  float yTop = hem + wv * .15;
  float xs = p.x + uPh, fs = fract(xs / sw), xc = (fs - .5) * sw;
  float slope, sag = sagAt(p.x, sw, U, slope), d = min(.34 * sw, 24. * U);
  float yEdge = yTop + V * cos(psi) + sag + wv * .85;
  float sd = (yEdge - p.y) / sqrt(1. + slope * slope);

  // the shadow on the page: the scalloped edge, moved right and down, soft at its far end
  vec4 acc;
  {
    float slopeS, sagS = sagAt(p.x - hd * .45, sw, U, slopeS);
    float yM = hem + V + .55 * d;
    float wgt = exp(-max(p.y - yM + .45 * d, 0.) / (9. * U));
    float yS = yM + (sagS - .55 * d) * wgt;
    float dd = p.y - yS;
    float a1 = .40 * (1. - smoothstep(-2. * U, hd, dd)), a2 = .16 * (1. - smoothstep(0., hd * 2.8, dd));
    float a = (1. - (1. - a1) * (1. - a2)) * mix(1., .72, smoothstep(.04 * uRes.x, .96 * uRes.x, p.x + .2 * p.y)) * smoothstep(yc, yc + 10. * U, p.y) * (1. - smoothstep(uRes.y - 70. * U, uRes.y, p.y));
    acc = vec4(vec3(.10, .05, .035) * a, a);
  }

  // canvas on the slope, the cord at its end, the flap with its bound edge
  float cov = clamp(sd * uDpr + .5, 0., 1.) * step(yc, p.y);
  if (cov > 0.) {
    vec3 col;
    if (p.y < yTop - ch) {
      float t = clamp((p.y - yc) / max(yTop - ch - yc, 1.), 0., 1.);
      float k = mix(.93, 1., t);
      float uc = cx + (p.x - cx) / k + uPh, ic = floor(uc / sw), fc = fract(uc / sw), swpx = sw * k;
      vec3 alb = mix(uA, uB, mod(ic, 2.));
      if (ic == uFix.x) alb = uA * vec3(1.1, 1.07, .9);
      vec3 n = vec3(0., -.927, .375);
      n.y += (fbm(vec2(uc * .004, p.y * .012)) - .5) * .2 + .07 * sin(uc * .0105 + 1.) * (.3 + .7 * t);
      n.x += .05 * cos(uc * .0105 + 1.) * (.3 + .7 * t);
      n.x += .34 * (vn(vec2(uc * .019 + ic * 1.3, p.y * .0032 + 2.)) - .5) * (.25 + .75 * t) + .14 * (vn(vec2(uc * .061, p.y * .006)) - .5) * t;
      n.y += .2 * (vn(vec2(uc * .007 + 5., p.y * .02)) - .5) * t;
      alb = panel(p, ic, fc, swpx, alb, U, n, 6. * U * (.18 + .82 * t), 1.);
      if (ic == uFix.y) { vec2 q = (vec2(uc - (uFix.y + .5) * sw, p.y - uFix.w) / vec2(.36 * sw, 30. * U)); alb *= 1. - .16 * smoothstep(1., .0, length(q) + .5 * (fbm(q * 3. + 4.) - .5)); }
      float ao = (1. - .5 * exp(-max(p.y - (yc + R), 0.) / (7. * U))) * (1. - .1 * t) * (1. - .28 * exp(-(yTop - ch - p.y) / (6. * U)));
      col = lit(alb, n, ao, sun(p));
    } else if (p.y < yTop + ch) {
      float s = (p.y - yTop) / ch;
      vec3 n = vec3(0., s * .9, sqrt(max(1. - s * s * .8, .05)));
      float ph = (p.x + s * ch * 2.2) / (2.3 * U) * 6.28318;
      n.x += .28 * cos(ph);
      vec3 alb = uB * (.86 + .14 * sin(ph)) * (.97 + .05 * h2(floor(p / 2.)));
      col = lit(alb, n, 1. - .3 * smoothstep(.2, 1., s), sun(p));
    } else {
      float iv = floor(xs / sw);
      vec3 alb = uA;
      vec3 n = vec3(0., -sin(psi), cos(psi));
      alb = panel(p, iv, fs, sw, alb, U, n, 3.2 * U, .3);
      n.y += .12 * smoothstep(0., 10. * U, V - (p.y - yTop));
      float stitch2 = (1. - smoothstep(0., .7, abs(sd - (bw + 3.6 * U)))) * step(.5, fract(xs * sqrt(1. + slope * slope) / 4.4));
      alb *= 1. - .3 * stitch2;
      if (iv == uFix.z) {
        vec2 q = p - vec2((iv + .5) * sw - uPh, yTop + .93 * V); float ca = cos(.06), sa = sin(.06); q = vec2(ca * q.x + sa * q.y, -sa * q.x + ca * q.y);
        vec2 dq = abs(q) - vec2(.30 * sw, .2 * V); float sdp = max(dq.x, dq.y);
        float inP = 1. - smoothstep(-.6, .6, sdp);
        vec3 pc = uA * vec3(1.55, 1.18, .5) * (.96 + .08 * h2(floor(p / 2.7)));
        float st = (1. - smoothstep(0., .8, abs(sdp + 3.4))) * step(.5, fract((q.x + q.y) / 4.2));
        alb = mix(alb, pc, inP); alb = mix(alb, uB * .8, .6 * st * inP);
        alb *= 1. - .3 * (1. - smoothstep(0., 2.2, sdp)) * (1. - inP);
      }
      float ao = (1. - .5 * exp(-(p.y - (yTop + ch)) / (5. * U))) * (1. - .55 * exp(-max(p.y - (yc + R), 0.) / (7. * U))) * (1. - .14 * smoothstep(.3 * V, V + 10. * U, p.y - yTop));
      if (sd < bw + 1.) {
        float inBand = clamp((bw - sd) * uDpr + .5, 0., 1.);
        vec3 ab = uB * (.93 + .07 * h2(floor(p / 2.7)));
        float seamline = 1. - smoothstep(0., 1.1, abs(sd - bw));
        float stitch = step(.5, fract(xs * sqrt(1. + slope * slope) / 3.6));
        ab *= 1. - .18 * smoothstep(1.6 * U, 0., sd) - .26 * seamline * (.4 + .6 * stitch);
        alb = mix(alb, ab, inBand);
      }
      col = lit(alb, n, ao, sun(p));
    }
    col = enc(col);
    acc = vec4(col * cov, cov) + acc * (1. - cov);
  }

  // the roll: the same cloth wound on a tube, a little uneven as a real one is
  float wob = (vn(vec2(p.x * .0052, 3.1)) - .5) * 1.5 * U;
  float Rw = R + wob, dy = p.y - yc, sr = Rw - abs(dy);
  float ar = clamp(sr * uDpr + .5, 0., 1.);
  if (ar > 0.) {
    float s = clamp(dy / Rw, -1., 1.);
    float ur = cx + (p.x - cx) / .93 + uPh, ir = floor(ur / sw), fr = fract(ur / sw);
    vec3 alb = mix(uA, uB, mod(ir, 2.));
    if (ir == uFix.x) alb = uA * vec3(1.1, 1.07, .9);
    vec3 n = vec3(0., s, sqrt(max(1. - s * s, .02)));
    n.y += .03 * sin(dy * .62 + vn(vec2(p.x * .01, 7.)) * 6.);
    alb = panel(p, ir, fr, sw * .93, alb, U, n, 4.4 * U, 1.);
    float ao = 1. - .35 * smoothstep(.55, 1., s);
    vec3 hv = normalize(vec3(-.252, -.364, .891)); float sheen = pow(max(dot(normalize(n), hv), 0.), 22.) * .16 * sun(p) * mix(.5, 1., ao);
    vec3 col = enc(lit(alb, n, ao, sun(p)) + vec3(1., .93, .8) * sheen);
    acc = vec4(col * ar, ar) + acc * (1. - ar);
  }
  o = acc;
}`;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

export function mount(root, options = {}) {
  let o = { links: 'Boxes, Fruit, Opening hours, Find us', width: 72, drop: 100, wind: 60, ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const $ = (s) => root.querySelector(s);
  const front = $('.mt-awning__front'); const left = $('.mt-awning__side--left'); const right = $('.mt-awning__side--right');
  const nameEl = $('.mt-awning__name'); const btn = $('.mt-awning__roll'); const say = $('.mt-awning__say');
  const probes = { a: $('.mt-awning__probe--a'), b: $('.mt-awning__probe--b'), i: $('.mt-awning__probe--i') };
  const kept = { left: [...left.children].map((n) => n.cloneNode(true)), right: [...right.children].map((n) => n.cloneNode(true)), say: say.textContent };
  const sub = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const cleanups = []; const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); cleanups.push(() => t.removeEventListener(ev, fn, opt)); };

  let alive = true; let visible = true; let raf = 0; let last = 0; let clock = 0;
  let W = 0; let H = 0; let U = 1; let Hc = 128; let V = 60; let rows = 1; let dpr = 1;
  let e = 0; let ev = 0; let target = 0; let sw = 0; let swv = 0; let wv = 0;
  let colA = [15, 107, 71]; let colB = [240, 233, 216];
  const drag = { on: false, id: -1, y0: 0, e0: 0, moved: false, t: 0 };
  let scrollPos = 0; let virtual = 0; let stopT = 0; let releaseT = 0; let openT = 0; let brush = { x: 0, t: 0 };
  let canvas = null; let gl = null; let prog = null; let U_ = {}; let lastUniform = '';

  // ---- the words ----
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'link';
  function buildLinks() {
    const words = String(o.links || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5);
    const nL = Math.floor(words.length / 2);
    const make = (list) => list.map((w) => { const li = document.createElement('li'); const a = document.createElement('a'); a.href = `#${slug(w)}`; a.draggable = false; a.textContent = w; li.append(a); return li; });
    left.replaceChildren(...make(words.slice(0, nL))); right.replaceChildren(...make(words.slice(nL)));
  }

  // ---- size of everything, from the box it stands in ----
  function layout() {
    W = root.offsetWidth; H = root.offsetHeight; if (!W || !H) return false;
    U = clamp(H / 300, 0.5, 1.6);
    root.style.setProperty('--u', `${U}px`);
    root.style.setProperty('--f', '1'); root.dataset.rows = '1'; rows = 1;
    const avail = W * 0.92; const gap = 46 * U;
    const wid = (el) => Math.max(el.offsetWidth, el.scrollWidth);
    const nw = wid(nameEl); const lw = wid(left); const rw = wid(right);
    const need = nw + 2 * Math.max(lw, rw) + 2 * gap;
    let f = Math.min(1, avail / need);
    if (f < 0.6) {
      rows = 2; root.dataset.rows = '2';
      const need2 = Math.max(nw, lw + rw + 34 * U);
      f = clamp(Math.min(1, avail / need2), 0.4, 1);
    }
    root.style.setProperty('--f', String(+f.toFixed(3)));
    V = (rows === 2 ? 96 : 60) * U;
    Hc = clamp(128 * U * (o.drop / 100), 40 * U, Math.max(40 * U, H - 137 * U));
    front.style.height = `${V - 2 * 2.7 * U - 2 * U}px`;
    btn.style.height = `${(24 + 30) * U * 1.15}px`;
    return true;
  }

  // ---- colours: whatever the page gives, read as pixels ----
  function rgbOf(el) {
    const c = getComputedStyle(el).color; sub.clearRect(0, 0, 1, 1); sub.fillStyle = '#000'; sub.fillStyle = c; sub.fillRect(0, 0, 1, 1);
    const d = sub.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  }
  function colours() {
    root.style.removeProperty('--ink-fix');
    colA = rgbOf(probes.a); colB = rgbOf(probes.b);
    const ink = rgbOf(probes.i);
    if (contrast(ink, colA) < 4.5) root.style.setProperty('--ink-fix', contrast([255, 255, 255], colA) >= contrast([0, 0, 0], colA) ? '#fff' : '#000');
  }

  // ---- WebGL ----
  function compile(g, type, src) { const s = g.createShader(type); g.shaderSource(s, src); g.compileShader(s); return g.getShaderParameter(s, g.COMPILE_STATUS) ? s : null; }
  function initGL() {
    const c = document.createElement('canvas'); c.className = 'mt-awning__cloth'; c.setAttribute('aria-hidden', 'true');
    const g = c.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!g) return false;
    const vs = compile(g, g.VERTEX_SHADER, VERT); const fsh = compile(g, g.FRAGMENT_SHADER, FRAG);
    if (!vs || !fsh) { g.getExtension('WEBGL_lose_context')?.loseContext(); return false; }
    const pr = g.createProgram(); g.attachShader(pr, vs); g.attachShader(pr, fsh); g.linkProgram(pr);
    if (!g.getProgramParameter(pr, g.LINK_STATUS)) { g.getExtension('WEBGL_lose_context')?.loseContext(); return false; }
    g.useProgram(pr); U_ = {};
    for (const n of ['uRes', 'uDpr', 'uU', 'uT', 'uSW', 'uPh', 'uG', 'uM', 'uA', 'uB', 'uFix']) U_[n] = g.getUniformLocation(pr, n);
    g.clearColor(0, 0, 0, 0);
    if (canvas) canvas.remove();
    canvas = c; gl = g; prog = pr; root.prepend(canvas);
    return true;
  }
  function sizeCanvas() {
    if (!canvas) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(W * dpr); const h = Math.round(H * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
  }

  // ---- what is drawn at this moment ----
  const R1 = 30; const R0 = 15;
  function geometry() {
    const eC = clamp(e, 0, 1);
    const Ru = Math.sqrt(R0 * R0 + (R1 * R1 - R0 * R0) * (1 - eC));
    const yc = 24 * U; const R = Ru * U;
    const hem = yc + R - 8 * U * (1 - eC) + e * Hc + sw * U;
    return { eC, yc, R, hem };
  }
  function draw() {
    if (!W || !H) return;
    const { eC, yc, R, hem } = geometry();
    const psi = sw * 0.022; const K = o.wind / 60;
    const wA = (wv * 3.6 * U) * Math.min(K, 1.7);
    const hd = U * (6 + 24 * eC);
    const swpx = Math.max(24, o.width * U);
    const ph = 0.41 * swpx;
    let iRep = Math.floor((W * 0.27 + ph) / swpx); if (iRep % 2) iRep += 1;
    let iSt = Math.floor((W * 0.69 + ph) / swpx); if (!(iSt % 2)) iSt += 1;
    const ch = 2.7 * U;
    // the words ride on the flap
    const textY = hem + ch - 2 * U;
    const ty = Math.round(textY * dpr) / dpr;
    front.style.transform = `translate3d(0, ${ty}px, 0)`;
    if (!gl) return;
    const key = [W, H, dpr, yc, R, hem, V, psi, wA, hd, swpx, clock.toFixed(3), colA, colB].join('|');
    if (key === lastUniform) return; lastUniform = key;
    gl.uniform2f(U_.uRes, W, H); gl.uniform1f(U_.uDpr, dpr); gl.uniform1f(U_.uU, U); gl.uniform1f(U_.uT, clock);
    gl.uniform1f(U_.uSW, swpx); gl.uniform1f(U_.uPh, ph);
    gl.uniform4f(U_.uG, yc, R, hem, V); gl.uniform4f(U_.uM, psi, wA, hd, eC);
    gl.uniform3f(U_.uA, lin(colA[0]), lin(colA[1]), lin(colA[2])); gl.uniform3f(U_.uB, lin(colB[0]), lin(colB[1]), lin(colB[2]));
    gl.uniform4f(U_.uFix, iRep, iSt, W > 900 ? Math.floor((W * 0.93 + ph) / swpx) : -99, hem - 22 * U);
    gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- the cloth has weight: a spring for the roll, a pendulum for the flap ----
  const WS = 6.2; const ZS = 0.21;
  function step(dt) {
    const K = o.wind / 60; const n = Math.ceil(dt * 240); const h = dt / n;
    for (let i = 0; i < n; i++) {
      const w = drag.on ? 24 : 7.4; const z = drag.on ? 1 : 0.62;
      const acc = w * w * (target - e) - 2 * z * w * ev;
      ev += acc * h; e += ev * h;
      swv += (-(WS * WS) * sw - 2 * ZS * WS * swv - 0.075 * (Hc / U) * acc * K) * h;
      sw += swv * h;
    }
    sw = clamp(sw, -16, 16);
    wv = Math.max(wv * Math.exp(-dt * 1.5), clamp(Math.abs(swv) / 38 + Math.abs(ev) * 0.45, 0, 1) * Math.min(K, 1));
    if (!o.wind) { sw = 0; swv = 0; wv = 0; }
  }
  const moving = () => drag.on || Math.abs(target - e) > 0.0006 || Math.abs(ev) > 0.004 || Math.abs(sw) > 0.03 || Math.abs(swv) > 0.2 || wv > 0.01;
  function frame(now) {
    raf = 0; if (!alive || !visible) return;
    const dt = Math.min(0.034, Math.max(0.001, (now - last) / 1000 || 0.016)); last = now; clock += dt;
    step(dt);
    if (!moving()) { e = target; ev = 0; sw = 0; swv = 0; wv = 0; draw(); return; }
    draw(); raf = requestAnimationFrame(frame);
  }
  function wake() { if (alive && visible && !raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function settleNow() { e = target; ev = 0; sw = 0; swv = 0; wv = 0; draw(); }

  function setTarget(t) {
    t = clamp(t, 0, 1); if (t === target && !drag.on) return;
    target = t; btn.setAttribute('aria-pressed', String(t < 0.5)); say.textContent = t < 0.5 ? 'Let the awning down' : kept.say;
    if (calm.matches) settleNow(); else wake();
  }

  // ---- the page's scroll, or the wheel where there is nothing to scroll ----
  const scrollable = () => { const el = document.scrollingElement; return !!el && el.scrollHeight > el.clientHeight + 2; };
  function scrolled(pos, kick) {
    const dy = pos - scrollPos; scrollPos = pos;
    if (pos < 8) setTarget(1);
    else if (dy > 0) setTarget(target - dy / 260);
    else if (dy < 0) setTarget(target - dy / 150);
    clearTimeout(stopT);
    stopT = setTimeout(() => { if (alive && !calm.matches && target > 0.45 && o.wind) { swv += 55 * (o.wind / 60); wake(); } }, kick ? 220 : 150);
  }
  on(window, 'scroll', (ev_) => {
    const tg = ev_.target; const el = tg === document ? document.scrollingElement : tg;
    if (!el || (tg !== document && !(tg.contains && tg.contains(root)))) return;
    scrolled(el.scrollTop);
  }, { passive: true, capture: true });
  on(window, 'wheel', (ev_) => {
    if (scrollable()) return;
    virtual = clamp(virtual + ev_.deltaY, 0, 700); scrolled(virtual, true);
    clearTimeout(releaseT); releaseT = setTimeout(() => { if (alive) { virtual = 0; scrolled(0, true); } }, 4200);
  }, { passive: true });
  cleanups.push(() => { clearTimeout(stopT); clearTimeout(releaseT); clearTimeout(openT); });

  // ---- a hand on the cloth: pull it down or push it up, a click on the roll does the same ----
  on(root, 'pointerdown', (ev_) => {
    if (ev_.pointerType === 'touch' || ev_.button !== 0 || (ev_.target.closest && ev_.target.closest('a'))) return;
    drag.id = ev_.pointerId; drag.y0 = ev_.clientY; drag.e0 = e; drag.moved = false; drag.t = ev_.timeStamp;
  });
  on(root, 'pointermove', (ev_) => {
    if (drag.id === ev_.pointerId) {
      const dy = ev_.clientY - drag.y0;
      if (!drag.moved && Math.abs(dy) > 5) { drag.moved = true; drag.on = true; try { root.setPointerCapture(ev_.pointerId); } catch (x) { /* released already */ } }
      if (drag.moved) { target = clamp(drag.e0 + dy / (Hc + 30 * U), 0, 1); if (calm.matches) settleNow(); else wake(); }
      return;
    }
    if (ev_.pointerType === 'touch' || calm.matches) return;
    const sp = Math.abs(ev_.clientX - brush.x) / Math.max(1, ev_.timeStamp - brush.t) * 1000; brush = { x: ev_.clientX, t: ev_.timeStamp };
    if (sp > 500 && o.wind && e > 0.4 && ev_.target.closest && !ev_.target.closest('.mt-awning__roll')) { wv = Math.max(wv, clamp(sp / 3000, 0, 0.7)); wake(); }
  }, { passive: true });
  const release = (ev_) => {
    if (drag.id !== ev_.pointerId) return;
    drag.id = -1;
    if (drag.moved) {
      drag.on = false; const t = e + ev * 0.16 > 0.5 ? 1 : 0; target = -1; setTarget(t);
      setTimeout(() => { drag.moved = false; }, 0); // the click that follows a drag is not a click
    }
  };
  on(root, 'pointerup', release); on(root, 'pointercancel', release);
  on(btn, 'click', () => { if (drag.moved) { drag.moved = false; return; } setTarget(e > 0.5 && target > 0.5 ? 0 : 1); });
  on(root, 'keydown', (ev_) => {
    if (scrollable() || ev_.altKey || ev_.ctrlKey || ev_.metaKey) return;
    if (ev_.key === 'ArrowUp') { ev_.preventDefault(); setTarget(0); } else if (ev_.key === 'ArrowDown') { ev_.preventDefault(); setTarget(1); }
  });

  // ---- start ----
  function open() {
    clearTimeout(openT);
    e = 0; ev = 0; sw = 0; swv = 0; wv = 0; target = 0; btn.setAttribute('aria-pressed', 'true'); say.textContent = 'Let the awning down';
    draw();
    if (calm.matches) { target = 1; settleNow(); setTarget(1); return; }
    openT = setTimeout(() => { if (alive) setTarget(1); }, 140);
  }
  buildLinks();
  const refresh = () => { if (!layout()) return; colours(); sizeCanvas(); lastUniform = ''; draw(); };
  const ro = new ResizeObserver(() => { refresh(); wake(); });
  ro.observe(root);
  const io = new IntersectionObserver((en) => { visible = en[en.length - 1].isIntersecting; if (visible) { lastUniform = ''; draw(); wake(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; } });
  io.observe(root);
  on(root, 'webglcontextlost', (x) => x.preventDefault(), true);
  const fontsReady = () => { if (alive) { refresh(); } };
  if (document.fonts) { document.fonts.load('800 40px "Big Shoulders"', 'Aa').then(fontsReady, () => {}); document.fonts.ready.then(fontsReady, () => {}); }

  if (initGL()) root.dataset.ready = 'cloth';
  layout(); colours(); sizeCanvas();
  const el0 = document.scrollingElement; scrollPos = el0 && scrollable() ? el0.scrollTop : 0;
  if (scrollPos > 40) { target = clamp(1 - scrollPos / 260, 0, 1) > 0.5 ? 1 : 0; e = target; btn.setAttribute('aria-pressed', String(target < 0.5)); draw(); } else open();

  return {
    update(next) {
      const had = o.links; o = { ...o, ...next };
      if (next.links !== undefined && next.links !== had) buildLinks();
      refresh(); if (o.wind === 0) { sw = 0; swv = 0; wv = 0; draw(); }
    },
    replay() { if (W) open(); },
    destroy() {
      alive = false; cancelAnimationFrame(raf); raf = 0; ro.disconnect(); io.disconnect();
      for (const c of cleanups) c();
      left.replaceChildren(...kept.left.map((n) => n.cloneNode(true))); right.replaceChildren(...kept.right.map((n) => n.cloneNode(true)));
      say.textContent = kept.say; btn.setAttribute('aria-pressed', 'false'); btn.style.removeProperty('height');
      front.style.removeProperty('transform'); front.style.removeProperty('height');
      for (const k of ['--u', '--f', '--ink-fix']) root.style.removeProperty(k);
      root.removeAttribute('data-rows'); root.removeAttribute('data-ready');
      if (gl) { gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      if (canvas) canvas.remove(); canvas = null; gl = null;
    },
  };
}
