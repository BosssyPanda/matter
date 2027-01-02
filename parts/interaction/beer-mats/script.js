// Beer mats: a pile of thick printed card mats on an oiled bar, seen from straight above.
//
// The wood is drawn once by a fragment shader (planks, grain, pores, old wet rings, lamps mirrored in the oil), again only when the box or the wood changes.
// The mats are DOM: one group per mat holding two shadows, three layers of card edge (they stay on screen axes while the mat turns) and the printed face.
// Nothing is drawn at rest. A small rigid-body simulation (position, angle, both speeds, friction, polygon collisions with impulses) runs only while something moves.
//
// Events: when a mat is thrown (a flick to the right or left, or the arrow keys) the root fires
//   matter:answer  { bubbles: true, detail: { answer: 'yes' | 'no', word, index } }
// Right is yes, left is no. Settings, answers and the picture are separate: nothing here changes a setting by itself.
//
// Faces: the printed signs and words. If the "image" control holds a picture, or anything is put into the slot (pictures, or any other element),
// that becomes the face of the mats instead; the sample words are then not printed.
const NS = 'http://www.w3.org/2000/svg';
const TAU = Math.PI * 2;
const K = 'mt-beer-mats__';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const MONO = '"Rubik Mono One", sans-serif';
const VAR = '"Anybody", sans-serif';
const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const SLOTS = [
  { x: 0, y: 0, a: -5 }, { x: 0.6, y: 0.36, a: 33 }, { alone: true, a: 24 }, { x: -0.12, y: 0.1, a: 27 }, { x: 0.15, y: -0.14, a: -19 },
  { x: -0.18, y: -0.06, a: 11 }, { x: 0.06, y: 0.18, a: 38 }, { alone: 1, a: -31 }, { alone: 2, a: 15 },
];
const ZR = [8, 7, 0, 6, 5, 4, 3, 1, 2];
const ARRIVE = [8, 7, 6, 5, 4, 3, 0, 1, 2];
const SQ = [true, false, true, false, true, false, true, false, true];
const COLS = [['a', 'p'], ['k', 'p'], ['p', 'a'], ['k', 'y'], ['b', 'p'], ['b', 'y'], ['y', 'k'], ['a', 'p'], ['p', 'b']];
const SIGNS = ['sun', 'eye', 'hand', 'star', 'target', 'arrow'];
const WOODS = {
  'Dark oak': { base: [0.0125, 0.0043, 0.0016], hi: [0.098, 0.038, 0.0135], look: [1, 0.9, 1, 0.5], rtint: [0.16, 0.10, 0.05] },
  Black: { base: [0.0030, 0.0030, 0.0038], hi: [0.021, 0.0205, 0.0215], look: [0.9, 0.6, 0.62, 0.3], rtint: [0.05, 0.048, 0.048] },
  'Light beech': { base: [0.30, 0.150, 0.062], hi: [0.60, 0.37, 0.185], look: [0.85, 0.5, 1.1, 0.3], rtint: [0.3, 0.2, 0.1] },
};

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float;
uniform vec2 res;
uniform float k;
uniform vec3 base;
uniform vec3 hi;
uniform vec4 look;
uniform vec4 ring[6];
uniform vec3 rtint;
uniform float seed;
out vec4 o;
float h12(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float h11(float x) { return h12(vec2(x, x * 1.7 + 3.1)); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h12(i), h12(i + vec2(1., 0.)), f.x), mix(h12(i + vec2(0., 1.)), h12(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int j = 0; j < 4; j++) { s += a * vn(p); p = p * 2.07 + vec2(11.3, 5.7); a *= .5; } return s; }
// A board is a cut through a log: q.x runs along it, q.y across. The rings of the log come out as long lines at the sides and as arches in the middle.
vec3 grain(vec2 q, float sd, float pw) {
  float x = q.x, sway = (fbm(vec2(x * .0010 + sd * 31., sd * 9.)) - .47) * pw * 1.1 + (vn(vec2(x * .0055 + sd * 7., q.y * .011)) - .5) * 13. + (vn(vec2(x * .021, q.y * .05 + sd * 40.)) - .5) * 2.4;
  float across = q.y + sway + (sd - .5) * pw * .7, deep = pw * .20 + (fbm(vec2(x * .0016 + 5. + sd * 17., 3.)) - .30) * pw * .95 + x * .020 * (fract(sd * 9.7) < .5 ? -1. : 1.);
  float r = sqrt(across * across + deep * deep * .55), wide = max(3.6, pw * .027), ph = r / wide + vn(vec2(r * .045, sd * 50.)) * 3.2, l = fract(ph), id = floor(ph);
  float late = smoothstep(.30, .93, l) * smoothstep(1., .955, l) * (.45 + .55 * h11(id + sd * 90.));
  float fibre = vn(vec2(x * .011, q.y * .95 + sd * 60.)) * .55 + vn(vec2(x * .035 + 8., q.y * 2.3)) * .45;
  float pores = 0.; for (float m = 0.; m < 2.; m++) { vec2 g = vec2(x / (11. + m * 9.) + m * 3.3, q.y / (1.05 + m * .35) + m * 7.1); g.x += h11(floor(g.y) + sd * 13.) * 9.; vec2 c = floor(g), f = fract(g); float is = step(.82 - .20 * (1. - l), h12(c + sd * 70.)); pores = max(pores, is * smoothstep(0., .16, f.x) * smoothstep(.35 + .6 * h12(c + 5.), .25 + .6 * h12(c + 5.), f.x) * smoothstep(.05, .35, f.y) * smoothstep(.95, .65, f.y)); }
  return vec3(late, fibre, pores * (.35 + .65 * (1. - late)));
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, res.y * k - gl_FragCoord.y) / k;
  float pw = max(res.y * .37, 90.), py = p.y + pw * .22, pid = floor(py / pw), pv = fract(py / pw), sd = h11(pid * 3.3 + seed * 5. + .7);
  vec3 G = grain(vec2(p.x + sd * 5000., (pv - .5) * pw), sd, pw);
  float tone = (h11(pid * 1.9 + seed) - .5) * look.w + (fbm(vec2(p.x * .0028, p.y * .006) + sd * 9.) - .47) * .55;
  vec3 alb = mix(hi, base, clamp(G.x * look.x * .86 + (1. - G.y) * .42 - tone * .6, 0., 1.)); alb *= 1. - G.z * look.y * .40;
  float gloss = look.z;
  float rings = 0.;
  for (int i = 0; i < 6; i++) {
    vec2 dc = p - ring[i].xy;
    float d = length(dc);
    float an = atan(dc.y, dc.x);
    float sr = ring[i].w;
    float R = ring[i].z * (1. + .014 * sin(an * 3. + sr * 6.) + .009 * sin(an * 7. + sr * 3.));
    float arc = smoothstep(.12, .5, vn(vec2(an * 1.2 + sr * 10., sr * 3.)) * .8 + .3);
    float m = exp(-pow((d - R) / (1.3 + sr * .9), 2.));
    float w = (m * .75 + exp(-pow((d - R + 6.) / 8., 2.)) * .30) * arc;
    alb = mix(alb, alb * 1.55 + rtint * .12, w * .75);
    rings = max(rings, w);
  }
  gloss *= 1. - .55 * rings;
  float dt = pv * pw, db = (1. - pv) * pw, seam = smoothstep(1.7, .5, min(dt, db)), lip = smoothstep(4.5, 1.6, dt) * (1. - seam), shade = smoothstep(5., 1., db) * (1. - seam);
  // one warm lamp above the bar on the left, and its picture in the varnish
  vec2 v = (p - vec2(res.x * .22, res.y * .10)) / res.y; float near = 1. / (1. + 1.5 * dot(v, v)), swell = (fbm(p * .006 + 3.) - .47) * .10 + (G.y - .5) * .012; vec2 b = v + vec2(swell, swell * 1.6); float bulb = smoothstep(.30, .06, length(b * vec2(1., 1.12))), glow = exp(-dot(v, v) * 3.2);
  vec3 c = alb * (.10 + 2.15 * near * near) * mix(vec3(1.), vec3(1.12, .97, .78), near); c *= (1. - .94 * seam) * (1. - .35 * shade); c += vec3(1., .60, .28) * gloss * (bulb * .040 + glow * glow * .034) * (1. - seam) * (1. - .5 * G.z); c += vec3(1., .74, .46) * lip * .030 * near * gloss;
  vec2 vq = (p / res - .5) * vec2(res.x / res.y, 1.); c *= .42 + .58 * smoothstep(1.35, .10, length(vq));
  c = 1. - exp(-c * 1.7); c = pow(c, vec3(1. / 2.2)); c += (h12(gl_FragCoord.xy) + h12(gl_FragCoord.xy + 17.3) - 1.) / 255.;
  o = vec4(c, 1.);
}`;

function clipHalf(pts, keepLeft, cut) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i]; const b = pts[(i + 1) % pts.length];
    const ina = keepLeft ? a[0] <= cut : a[0] >= cut; const inb = keepLeft ? b[0] <= cut : b[0] >= cut;
    if (ina) out.push(a);
    if (ina !== inb) { const t = (cut - a[0]) / (b[0] - a[0]); out.push([cut, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}

export function mount(root, options = {}) {
  let o = { words: 'YES, NO, ONE MORE', mats: 7, slip: 5, wood: 'Dark oak', ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (type, fn, target = root, opt = {}) => target.addEventListener(type, fn, { signal: off.signal, ...opt });
  const el = (tag, cls, parent) => { const d = document.createElement(tag); if (cls) d.className = K + cls; if (parent) parent.append(d); return d; };
  const sv = (tag, at, parent, cls) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (cls) e.setAttribute('class', K + cls); if (parent) parent.append(e); return e; };

  const bar = el('div', 'bar', root);
  const sayYes = el('div', 'say', root); sayYes.classList.add(`${K}say--yes`);
  const sayNo = el('div', 'say', root); sayNo.classList.add(`${K}say--no`);
  const lineYes = el('i', 'line', root); lineYes.classList.add(`${K}line--yes`);
  const lineNo = el('i', 'line', root); lineNo.classList.add(`${K}line--no`);
  const spanYes = document.createElement('span'); sayYes.append(spanYes);
  const spanNo = document.createElement('span'); sayNo.append(spanNo);
  sayYes.setAttribute('aria-hidden', 'true'); sayNo.setAttribute('aria-hidden', 'true'); lineYes.setAttribute('aria-hidden', 'true'); lineNo.setAttribute('aria-hidden', 'true');
  const status = el('div', 'sr', root); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const probe = el('span', 'probe', root);
  let canvas = null; let gl = null; let wasted = false; let plain = false;

  let W = 0; let H = 0; let D = 0; let S = 0; let T = 0; let cx = 0; let cy = 0;
  let mats = []; let thrown = []; let zc = 10; let drag = null; let frame = 0; let last = 0; let seen = true; let sleepAt = 0; let layered = false; let step = 0;
  let sleepTimer = 0; let woodTimer = 0; let faces = { pics: [], blocks: [] };
  const ghost = new Set();
  const sizes = new ResizeObserver(() => resize());

  const wordList = () => String(o.words || '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 5).map((s) => s.slice(0, 24).toUpperCase());

  function measure(text, fam, wght, stretch) {
    probe.style.fontFamily = fam; probe.style.fontWeight = String(wght); probe.style.fontStretch = `${stretch}%`; probe.textContent = text;
    const w = probe.offsetWidth / 100;
    return w > 0 ? w : text.length * 0.72;
  }

  // ---- the grain and the chalk: two small pictures made once
  function textures() {
    const g = document.createElement('canvas'); g.width = 192; g.height = 192; const c = g.getContext('2d'); const r = rng(77);
    for (let i = 0; i < 2600; i++) { const light = r() < 0.5; c.fillStyle = light ? `rgba(255,250,235,${(0.05 + r() * 0.16).toFixed(3)})` : `rgba(30,20,10,${(0.04 + r() * 0.13).toFixed(3)})`; c.fillRect(Math.floor(r() * 192), Math.floor(r() * 192), 1 + (r() < 0.2 ? 1 : 0), 1); }
    c.lineWidth = 1;
    for (let i = 0; i < 260; i++) { const x = r() * 192; const y = r() * 192; const a = r() * TAU; const l = 3 + r() * 7; c.strokeStyle = r() < 0.5 ? `rgba(255,250,235,${(0.05 + r() * 0.09).toFixed(3)})` : `rgba(30,20,10,${(0.04 + r() * 0.08).toFixed(3)})`; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
    root.style.setProperty('--grain', `url(${g.toDataURL('image/png')})`);
    const h = document.createElement('canvas'); h.width = 150; h.height = 150; const d = h.getContext('2d'); d.fillStyle = '#000'; d.fillRect(0, 0, 150, 150); d.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 900; i++) { d.strokeStyle = `rgba(0,0,0,${(0.2 + r() * 0.8).toFixed(2)})`; d.lineWidth = 0.6 + r() * 1.6; const x = r() * 150; const y = r() * 150; const a = r() * TAU; const l = 1 + r() * 4; d.beginPath(); d.moveTo(x, y); d.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); d.stroke(); }
    root.style.setProperty('--chalk', `url(${h.toDataURL('image/png')})`);
  }

  // ---- the wood
  function woodCanvas() {
    if (canvas) canvas.remove();
    canvas = el('canvas', 'wood'); canvas.setAttribute('aria-hidden', 'true'); root.insertBefore(canvas, root.firstChild);
    gl = null; wasted = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); wasted = true; }, { signal: off.signal });
    canvas.addEventListener('webglcontextrestored', () => { wasted = false; gl = null; drawWood(); }, { signal: off.signal });
  }
  function glSetup() {
    const c = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!c) return null;
    const sh = (type, src) => { const s = c.createShader(type); c.shaderSource(s, src); c.compileShader(s); return c.getShaderParameter(s, c.COMPILE_STATUS) ? s : null; };
    const v = sh(c.VERTEX_SHADER, VERT); const f = sh(c.FRAGMENT_SHADER, FRAG); if (!v || !f) return null;
    const pr = c.createProgram(); c.attachShader(pr, v); c.attachShader(pr, f); c.linkProgram(pr);
    if (!c.getProgramParameter(pr, c.LINK_STATUS)) return null;
    const buf = c.createBuffer(); c.bindBuffer(c.ARRAY_BUFFER, buf); c.bufferData(c.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), c.STATIC_DRAW);
    const loc = c.getAttribLocation(pr, 'a'); c.enableVertexAttribArray(loc); c.vertexAttribPointer(loc, 2, c.FLOAT, false, 0, 0);
    const u = {}; for (const n of ['res', 'k', 'base', 'hi', 'look', 'ring', 'rtint', 'seed']) u[n] = c.getUniformLocation(pr, n);
    return { c, pr, u };
  }
  function drawWood() {
    if (!canvas || !W || !H || wasted) return;
    const k = Math.min(Math.max(1, window.devicePixelRatio || 1), 2, Math.sqrt(3400000 / (W * H)) || 1);
    const cw = Math.max(1, Math.round(W * k)); const ch = Math.max(1, Math.round(H * k));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    if (!gl && !plain) { gl = glSetup(); if (!gl) { plain = true; woodCanvas(); canvas.width = cw; canvas.height = ch; } }
    const w = WOODS[o.wood] || WOODS['Dark oak'];
    if (!gl) {
      const c = canvas.getContext('2d'); if (!c) return;
      c.fillStyle = `rgb(${w.base.map((x) => Math.round(Math.pow(x * 3, 0.45) * 255)).join(',')})`; c.fillRect(0, 0, cw, ch);
      const pw = ch * 0.215; c.fillStyle = 'rgba(0,0,0,.45)'; for (let y = pw * 0.65; y < ch; y += pw) c.fillRect(0, y, cw, 2 * k);
      return;
    }
    const { c, pr, u } = gl;
    c.viewport(0, 0, cw, ch); c.useProgram(pr);
    c.uniform2f(u.res, W, H); c.uniform1f(u.k, k); c.uniform3fv(u.base, w.base); c.uniform3fv(u.hi, w.hi); c.uniform4fv(u.look, w.look); c.uniform3fv(u.rtint, w.rtint); c.uniform1f(u.seed, 0.37);
    const R = D * 0.37; const r = [
      cx - 0.62 * D, cy + 0.42 * D, R * 1.0, 0.31, W * 0.8, H * 0.2, R * 1.04, 0.62, W * 0.62, H * 0.84, R * 0.96, 0.17,
      cx + 0.95 * D, cy - 0.52 * D, R * 1.02, 0.83, W * 0.12, H * 0.22, R * 0.98, 0.5, W * 0.92, H * 0.66, R * 1.0, 0.74,
    ];
    c.uniform4fv(u.ring, new Float32Array(r));
    c.drawArrays(c.TRIANGLES, 0, 3);
  }

  // ---- faces
  function readFaces() {
    const pics = []; const blocks = [];
    const ctl = root.querySelector(`img[data-image="image"]`);
    if (ctl && ctl.getAttribute('src') && !/beer-mats\/signs\.webp$/.test(ctl.getAttribute('src'))) pics.push(ctl.currentSrc || ctl.src);
    for (const c of root.children) {
      if (typeof c.className === 'string' && c.className.startsWith(K)) continue;
      if (c.tagName === 'IMG') { if (c.getAttribute('src')) pics.push(c.currentSrc || c.src); continue; }
      const imgs = c.querySelectorAll ? [...c.querySelectorAll('img')].filter((i) => i.getAttribute('src')) : [];
      if (imgs.length) pics.push(...imgs.map((i) => i.currentSrc || i.src)); else if (c.nodeType === 1) blocks.push(c);
    }
    faces = { pics, blocks };
  }
  function signs(svg, kind, m) {
    const mk = (tag, at, cls = 'pm') => sv(tag, at, svg, cls);
    if (kind === 'sun') {
      for (let i = 0; i < 16; i++) {
        const lg = i % 2 === 0; const r0 = 25.5; const r1 = lg ? 45 : 37.5; const w0 = 2.7; const w1 = lg ? 1.1 : 0.9; const c = Math.cos(i * TAU / 16); const s = Math.sin(i * TAU / 16);
        const P = (r, w) => `${(50 + c * r - s * w).toFixed(2)},${(50 + s * r + c * w).toFixed(2)}`;
        mk('polygon', { points: `${P(r0, -w0)} ${P(r1, -w1)} ${P(r1, w1)} ${P(r0, w0)}` });
      }
      mk('circle', { cx: 50, cy: 50, r: 18.5 }); mk('circle', { cx: 50, cy: 50, r: 12, 'stroke-width': 1.7 }, 'sf');
    } else if (kind === 'eye') {
      mk('path', { d: 'M7 50 C24 21 76 21 93 50 C76 79 24 79 7 50Z' }); mk('circle', { cx: 50, cy: 50, r: 20 }, 'pf'); mk('circle', { cx: 50, cy: 50, r: 10.5 }); mk('circle', { cx: 44.5, cy: 44.5, r: 3.6 }, 'pf');
      for (const l of [[25.6, 34.2, 19.5, 26], [37.4, 30.3, 34.2, 20.2], [50, 29, 50, 18], [62.6, 30.3, 65.8, 20.2], [74.4, 34.2, 80.5, 26]]) mk('line', { x1: l[0], y1: l[1], x2: l[2], y2: l[3], 'stroke-width': 4 }, 'sm');
    } else if (kind === 'hand') {
      mk('rect', { x: 31, y: 46, width: 38, height: 34, rx: 11 });
      for (const [x, y] of [[31, 35], [41, 24], [51, 17], [61, 26]]) mk('rect', { x, y, width: 8.2, height: 58 - y, rx: 4.1 });
      mk('rect', { x: -4.6, y: -22, width: 9.2, height: 28, rx: 4.6, transform: 'translate(33.5 64) rotate(-46)' });
      mk('rect', { x: 34, y: 84, width: 32, height: 10, rx: 2.4 });
    } else if (kind === 'star') {
      const pts = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 17 : 41; const a = -Math.PI / 2 + i * Math.PI / 5; pts.push([50 + Math.cos(a) * r, 53 + Math.sin(a) * r]); }
      const str = (p, dx, dy) => p.map(([x, y]) => `${(x + dx).toFixed(2)},${(y + dy).toFixed(2)}`).join(' ');
      mk('polygon', { points: str(clipHalf(pts, true, 48.5), -1, -3) }); mk('polygon', { points: str(clipHalf(pts, false, 51.5), 1, 6) });
    } else if (kind === 'target') {
      [[41, 'pm'], [32.5, 'pf'], [24, 'pm'], [15.5, 'pf'], [7, 'pm']].forEach(([r, cls]) => mk('circle', { cx: 50, cy: 50, r }, cls));
    } else if (kind === 'arrow') {
      mk('polygon', { points: '10,38 50,38 50,19 90,50 50,81 50,62 10,62' });
    }
    return m;
  }
  function wordPrint(svg, text, circle) {
    const lines = text.includes(' ') ? text.split(/\s+/).slice(0, 3) : [text]; const n = lines.length;
    const maxW = circle ? 64 : 72; const maxFs = n === 1 ? 50 : n === 2 ? 36 : 25; const cap = 0.7;
    const set = lines.map((t) => {
      if (n === 1 && t.length <= 2) { const f = Math.min(maxW / measure(t, MONO, 400, 100), 44); return { t, f, fam: MONO, wt: 400, st: 100 }; }
      let pick = null;
      for (const st of [62, 75, 90, 105, 125, 150]) { const wt = st < 80 ? 800 : 900; const f = maxW / measure(t, VAR, wt, st); pick = { t, f: Math.min(f, maxFs), fam: VAR, wt, st }; if (f <= maxFs) break; }
      return pick;
    });
    const gap = n > 1 ? 5 : 0; const total = set.reduce((a, s) => a + s.f * cap, 0) + gap * (n - 1);
    let y = 50 - total / 2;
    for (const s of set) {
      y += s.f * cap;
      const t = sv('text', { x: 50, y: y.toFixed(2), 'text-anchor': 'middle', 'font-size': s.f.toFixed(2), style: `font-family:${s.fam};font-weight:${s.wt};font-stretch:${s.st}%` }, svg, 'word'); t.textContent = s.t; y += gap;
    }
    if (n === 1) {
      const ty = 50 - total / 2 - 9; const by = 50 + total / 2 + 9;
      for (const x of [41, 50, 59]) sv('polygon', { points: `${x},${ty - 2.6} ${x + 2.6},${ty} ${x},${ty + 2.6} ${x - 2.6},${ty}` }, svg, 'pm');
      sv('line', { x1: 34, y1: by, x2: 66, y2: by, 'stroke-width': 1.6 }, svg, 'sm');
    }
  }
  function paint(m) {
    const face = m.face; face.textContent = '';
    const r = rng(m.id * 977 + 13);
    const svg = sv('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true', preserveAspectRatio: 'none' }, face, 'print');
    const circle = !m.sq; const pic = faces.pics.length ? faces.pics[m.id % faces.pics.length] : null; const blk = !pic && faces.blocks.length ? faces.blocks[m.id % faces.blocks.length] : null;
    if (pic) {
      const img = el('img', 'pic', face); img.alt = ''; img.crossOrigin = 'anonymous'; img.decoding = 'async'; img.src = pic;
      const z = 1 + (m.id % 3) * 0.22; img.style.objectPosition = `${30 + ((m.id * 37) % 41)}% ${30 + ((m.id * 53) % 41)}%`; img.style.transform = `scale(${z})`; img.style.borderRadius = circle ? '50%' : '8%';
    } else if (blk) {
      const b = el('div', 'blk', face); b.style.borderRadius = circle ? '50%' : '8%'; b.append(blk.cloneNode(true));
    } else {
      const d = m.design;
      if (d.kind === 'word') wordPrint(svg, d.text, circle); else signs(svg, d.sign, m);
    }
    if (circle) sv('circle', { cx: 50, cy: 50, r: 45, 'stroke-width': 1.1, 'stroke-opacity': pic || blk ? 1 : 0.9 }, svg, 'sm'); else sv('rect', { x: 5.5, y: 5.5, width: 89, height: 89, rx: 7.5, 'stroke-width': 1.1 }, svg, 'sm');
    if (m.si === 2 && !pic && !blk) {
      sv('path', { d: 'M24 71 A33 33 0 0 1 90 71', 'stroke-width': 2.4, 'stroke-opacity': 0.26 }, svg, 'stain');
      sv('path', { d: 'M27 71 A30 30 0 0 1 87 71', 'stroke-width': 6, 'stroke-opacity': 0.07 }, svg, 'stain');
      for (let i = 0; i < 5; i++) sv('circle', { cx: 28 + r() * 60, cy: 64 + r() * 9, r: 0.35 + r() * 0.5, fill: '#5b381a', 'fill-opacity': 0.3 }, svg, 'stain');
    }
    for (let i = 0; i < 5; i++) {
      let x; let y; let rot;
      if (circle) { const a = r() * TAU; x = 50 + Math.cos(a) * 47.4; y = 50 + Math.sin(a) * 47.4; rot = a * 180 / Math.PI + 90; } else { const side = Math.floor(r() * 4); const t = 14 + r() * 72; const e = 2.2; [x, y, rot] = [[t, e, 0], [100 - e, t, 90], [t, 100 - e, 0], [e, t, 90]][side]; }
      sv('ellipse', { cx: x.toFixed(2), cy: y.toFixed(2), rx: (0.7 + r() * 1.7).toFixed(2), ry: (0.28 + r() * 0.5).toFixed(2), transform: `rotate(${rot.toFixed(1)} ${x.toFixed(2)} ${y.toFixed(2)})` }, svg, 'chip');
    }
    const grain = el('div', 'grain', face); grain.style.setProperty('--gx', `${Math.floor(r() * 192)}px`); grain.style.setProperty('--gy', `${Math.floor(r() * 192)}px`);
    el('div', 'wear', face); const sh = el('div', 'shade', face); m.lit2 = document.createElement('i'); sh.append(m.lit2);
    const ring = el('div', 'ring', face); m.lit = document.createElement('i'); ring.append(m.lit);
    m.lit.style.transform = m.lit2.style.transform = `rotate(${(-m.a).toFixed(4)}rad)`;
  }

  // ---- mats
  function poly(m) {
    const L = []; const n = m.sq ? 4 : 24;
    if (!m.sq) { for (let i = 0; i < n; i++) { const a = i * TAU / n; L.push([Math.cos(a) * m.s * 0.503, Math.sin(a) * m.s * 0.503]); } } else {
      const hs = m.s / 2; const cr = m.s * 0.13; const cs = [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]];
      for (const [sx, sy, a0] of cs) for (let j = 0; j <= 4; j++) { const a = (a0 + j * 22.5) * Math.PI / 180; L.push([sx * (hs - cr) + Math.cos(a) * cr, sy * (hs - cr) + Math.sin(a) * cr]); }
    }
    m.L = L; m.nv = L.length; m.wx = new Float64Array(m.nv); m.wy = new Float64Array(m.nv); m.pv = -1; m.rad = m.s * (m.sq ? 0.68 : 0.51);
  }
  function worldPoly(m) {
    if (m.pv === step) return;
    const c = Math.cos(m.a); const s = Math.sin(m.a);
    for (let i = 0; i < m.nv; i++) { const p = m.L[i]; m.wx[i] = m.x + p[0] * c - p[1] * s; m.wy[i] = m.y + p[0] * s + p[1] * c; }
    m.pv = step;
  }
  function slotPose(i, placed = []) {
    const sl = SLOTS[i]; const rad = Math.PI / 180;
    if (!sl.alone) return { x: cx + sl.x * D, y: cy + sl.y * D, a: sl.a * rad };
    const ex = (a) => 0.5 * S * (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a))) + 4; const mg = ex(sl.a * rad); let best = null; let bs = -1e9;
    const prefs = [[38, -34, 150, 205, 16, -62, 128, 232, 90, -90], [200, 165, 232, 135, -150, 110, -120, 20, 70, -60], [-62, 72, 105, -100, 250, 35, -135, 150, 15, 190]][sl.alone === true ? 0 : sl.alone];
    for (const r of [1.62, 1.45, 1.3]) for (const deg of prefs) {
      const x = cx + Math.cos(deg * rad) * r * D; const y = cy + Math.sin(deg * rad) * r * D;
      const slack = Math.min(x - mg, W - mg - x, y - mg, H - mg - y);
      if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < 0.95 * D)) continue;
      if (slack >= 0) return { x, y, a: sl.a * rad };
      if (slack > bs) { bs = slack; best = { x: clamp(x, mg, Math.max(mg, W - mg)), y: clamp(y, mg, Math.max(mg, H - mg)), a: sl.a * rad }; }
    }
    return best || { x: clamp(cx + 1.4 * D, mg, Math.max(mg, W - mg)), y: clamp(cy, mg, Math.max(mg, H - mg)), a: sl.a * rad };
  }
  function designOf(si) {
    const ws = wordList();
    if (si < ws.length) return { kind: 'word', text: ws[si], index: si };
    return { kind: 'sign', sign: SIGNS[(si - ws.length) % SIGNS.length], index: si };
  }
  function build() {
    for (const m of mats) m.g.remove();
    mats = []; thrown = []; ghost.clear(); drag = null; root.removeAttribute('data-grab');
    const n = clamp(Math.round(+o.mats || 7), 3, 9);
    for (let si = 0; si < n; si++) {
      const sq = SQ[si]; const s = sq ? S : D;
      const m = { id: si, si, sq, s, z: ZR[si], x: 0, y: 0, a: 0, vx: 0, vy: 0, w: 0, grab: null, tw: null, lift: 0, liftT: 0, gone: false, design: designOf(si), f: COLS[si][0], k: COLS[si][1], home: slotPose(si, mats.map((q) => q.home).filter((q, k) => SLOTS[mats[k].si].alone)) };
      poly(m);
      const g = el('div', 'm', bar); g.style.setProperty('--s', `${s.toFixed(2)}px`); g.style.setProperty('--r', sq ? '13%' : '50%'); g.style.setProperty('--f', `var(--c-${m.f})`); g.style.setProperty('--m', `var(--c-${m.k})`); g.style.setProperty('--z', String(m.z));
      m.g = g; m.sh2 = el('i', 'sh2', g); m.sh = el('i', 'sh', g); m.e3 = el('i', 'e3', g); m.e2 = el('i', 'e2', g); m.e1 = el('i', 'e1', g); m.face = el('div', 'face', g);
      m.x = m.home.x; m.y = m.home.y; m.a = m.home.a;
      mats.push(m);
    }
    zc = 10 + n;
    for (const m of mats) paint(m);
    tint(); fitSay(); markAll(); render();
  }
  function relayout(opening) {
    for (const m of mats) { m.home = slotPose(m.si, mats.filter((q) => q.home && q !== m && SLOTS[q.si].alone && q.si < m.si).map((q) => q.home)); m.x = m.home.x; m.y = m.home.y; m.a = m.home.a; m.vx = m.vy = m.w = 0; m.tw = null; m.gone = false; m.lift = m.liftT = 0; m.grab = null; }
    drag = null; thrown = []; ghost.clear(); root.removeAttribute('data-grab');
    if (opening && !calm.matches) {
      const now = performance.now();
      mats.forEach((m) => {
        const rank = ARRIVE.filter((i) => i < mats.length).indexOf(m.si); const dir = rank % 2 ? 1 : -1;
        m.tw = { t0: now + 80 + rank * 80, dur: 700 + rank * 12, fx: W + D * (0.8 + 0.1 * rank), fy: m.home.y + D * 0.45 * Math.sin(rank * 2.1 + 1), fa: m.home.a + dir * TAU * (1.2 + 0.1 * rank), tx: m.home.x, ty: m.home.y, ta: m.home.a };
        m.x = m.tw.fx; m.y = m.tw.fy; m.a = m.tw.fa;
      });
    }
    markAll(); render(); wake();
  }
  function resize() {
    const w = root.offsetWidth; const h = root.offsetHeight;
    if (!w || !h) return;
    const first = !W;
    if (w === W && h === H) return;
    W = w; H = h;
    let b = 0.4 * H; if (W < 220) b = Math.max(b, Math.min(0.36 * W, 0.7 * H));
    D = clamp(Math.min(b, H > 1.4 * W ? 0.62 * W : W / 3.05), 14, 0.72 * W); S = D * 0.9; T = clamp(D * 0.014, 1.4, 6);
    cx = clamp(W * (W > 3.9 * D ? 0.4 : 0.45), 0.75 * D, Math.max(0.75 * D, W - 0.75 * D)); cy = H * 0.52;
    clearTimeout(woodTimer);
    if (first) { readFaces(); build(); drawWood(); relayout(true); } else { build(); woodTimer = setTimeout(drawWood, 90); }
  }

  // ---- drawing the mats
  function layersOn(flag) {
    if (layered === flag) return; layered = flag;
    for (const m of mats) for (const e of [m.sh, m.sh2, m.e1, m.e2, m.e3, m.face, m.lit, m.lit2]) if (e) e.style.willChange = flag ? 'transform' : '';
  }
  function render() {
    const th = T * 1.1;
    for (const m of mats) {
      const L = m.lift; const x = m.x - m.s / 2; const y = m.y - m.s / 2; const rot = `rotate(${m.a.toFixed(4)}rad)`;
      const lx = L * D * 0.012; const ly = L * D * 0.03; const fx = x - lx; const fy = y - ly;
      const ex = th * 0.3 + lx; const ey = th * 0.95 + ly;
      const tr = (px, py, extra = '') => `translate(${px.toFixed(2)}px,${py.toFixed(2)}px) ${rot}${extra}`;
      m.face.style.transform = tr(fx, fy, L ? ` scale(${(1 + 0.03 * L).toFixed(4)})` : '');
      m.e1.style.transform = tr(fx + ex / 3, fy + ey / 3); m.e2.style.transform = tr(fx + ex * 2 / 3, fy + ey * 2 / 3); m.e3.style.transform = tr(fx + ex, fy + ey);
      m.sh.style.transform = tr(fx + ex + 0.3, fy + ey + 0.7);
      m.sh2.style.transform = tr(x + th * 0.3, y + th * 0.95); m.sh2.style.opacity = L.toFixed(3);
      const inv = `rotate(${(-m.a).toFixed(4)}rad)`; m.lit.style.transform = inv; m.lit2.style.transform = inv;
    }
  }
  const dot = document.createElement('canvas'); dot.width = dot.height = 1; const dctx = dot.getContext('2d', { willReadFrequently: true });
  function lum(css) {
    dctx.clearRect(0, 0, 1, 1); dctx.fillStyle = '#000'; dctx.fillStyle = css || '#000'; dctx.fillRect(0, 0, 1, 1);
    const d = dctx.getImageData(0, 0, 1, 1).data; const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(d[0]) + 0.7152 * f(d[1]) + 0.0722 * f(d[2]);
  }
  const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  function tint() {
    const cs = getComputedStyle(root); const L = { a: lum(cs.getPropertyValue('--c-a').trim()), b: lum(cs.getPropertyValue('--c-b').trim()), p: lum('#F4F4F0'), y: lum('#E3A81C'), k: lum('#14181C') };
    for (const m of mats) {
      let mark = m.k; const field = m.f;
      if (contrast(L[field], L[mark]) < 3) mark = L[field] > 0.3 ? 'k' : 'p';
      m.mark = mark; m.g.style.setProperty('--m', `var(--c-${mark})`);
    }
  }
  function fitSay() {
    const ws = wordList(); const fit = (span, t) => {
      span.textContent = t || '';
      if (!t) { span.style.fontSize = '0px'; return; }
      const wEm = measure(t, MONO, 400, 100);
      span.style.fontSize = `${clamp(Math.min(H * 0.17, (W * 0.2) / wEm), 9, 400).toFixed(1)}px`;
    };
    fit(spanYes, ws[0]); fit(spanNo, ws[1]);
  }

  // ---- collisions
  function sat(A, B) {
    let depth = 1e9; let nx = 0; let ny = 0;
    for (let pass = 0; pass < 2; pass++) {
      const P = pass ? B : A; const n = P.nv; const half = n >> 1;
      for (let i = 0; i < half; i++) {
        const j = (i + 1) % n; let ax = P.wy[j] - P.wy[i]; let ay = -(P.wx[j] - P.wx[i]); const l = Math.hypot(ax, ay) || 1; ax /= l; ay /= l;
        let a0 = 1e9; let a1 = -1e9; let b0 = 1e9; let b1 = -1e9;
        for (let k = 0; k < A.nv; k++) { const d = A.wx[k] * ax + A.wy[k] * ay; if (d < a0) a0 = d; if (d > a1) a1 = d; }
        for (let k = 0; k < B.nv; k++) { const d = B.wx[k] * ax + B.wy[k] * ay; if (d < b0) b0 = d; if (d > b1) b1 = d; }
        const ov = Math.min(a1 - b0, b1 - a0); if (ov <= 0) return null;
        if (ov < depth) { depth = ov; nx = ax; ny = ay; }
      }
    }
    if ((B.x - A.x) * nx + (B.y - A.y) * ny < 0) { nx = -nx; ny = -ny; }
    return [nx, ny, depth];
  }
  const inside = (P, x, y) => { for (let i = 0; i < P.nv; i++) { const j = (i + 1) % P.nv; if ((P.wx[j] - P.wx[i]) * (y - P.wy[i]) - (P.wy[j] - P.wy[i]) * (x - P.wx[i]) < -0.5) return false; } return true; };
  function touch(A, B, hit) {
    const [nx, ny, depth] = hit; let sx = 0; let sy = 0; let c = 0;
    for (let k = 0; k < B.nv; k++) if (inside(A, B.wx[k], B.wy[k])) { sx += B.wx[k]; sy += B.wy[k]; c++; }
    for (let k = 0; k < A.nv; k++) if (inside(B, A.wx[k], A.wy[k])) { sx += A.wx[k]; sy += A.wy[k]; c++; }
    const px = c ? sx / c : (A.x + B.x) / 2; const py = c ? sy / c : (A.y + B.y) / 2;
    const im = 1; const ii = 7.5 / (D * D);
    const rax = px - A.x; const ray = py - A.y; const rbx = px - B.x; const rby = py - B.y;
    const rvx = (B.vx - B.w * rby) - (A.vx - A.w * ray); const rvy = (B.vy + B.w * rbx) - (A.vy + A.w * rax);
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const raN = rax * ny - ray * nx; const rbN = rbx * ny - rby * nx;
      const kk = 2 * im + (raN * raN + rbN * rbN) * ii;
      const e = -vn > D * 0.6 ? 0.32 : 0;
      const jn = -(1 + e) * vn / kk;
      A.vx -= jn * nx; A.vy -= jn * ny; A.w -= jn * raN * ii; B.vx += jn * nx; B.vy += jn * ny; B.w += jn * rbN * ii;
      const tx = -ny; const ty = nx; const vt = rvx * tx + rvy * ty; const raT = rax * ty - ray * tx; const rbT = rbx * ty - rby * tx;
      const kt = 2 * im + (raT * raT + rbT * rbT) * ii;
      const jt = clamp(-vt / kt, -0.4 * jn, 0.4 * jn);
      A.vx -= jt * tx; A.vy -= jt * ty; A.w -= jt * raT * ii; B.vx += jt * tx; B.vy += jt * ty; B.w += jt * rbT * ii;
    }
    const push = Math.max(depth - 0.4, 0) * 0.7 / 2;
    A.x -= nx * push; A.y -= ny * push; B.x += nx * push; B.y += ny * push;
  }
  function markAll() { ghost.clear(); step++; for (const m of mats) worldPoly(m); for (let i = 0; i < mats.length; i++) for (let j = i + 1; j < mats.length; j++) if (near(mats[i], mats[j]) && sat(mats[i], mats[j])) ghost.add(mats[i].id * 16 + mats[j].id); }
  function markOne(m) {
    step++; for (const q of mats) worldPoly(q);
    for (const q of mats) if (q !== m) { const key = Math.min(m.id, q.id) * 16 + Math.max(m.id, q.id); if (near(m, q) && sat(m, q)) ghost.add(key); else ghost.delete(key); }
  }
  const near = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) < a.rad + b.rad;

  // ---- one step of the world
  function stepWorld(h) {
    step++;
    const af = D * (13.5 - 1.2 * clamp(+o.slip || 5, 1, 10)); const aw = 1.7 * af / D; const vis = Math.exp(-0.35 * h);
    const vmax = D * 10; const ii = 7.5 / (D * D);
    for (const m of mats) {
      if (m.tw || m.gone) continue;
      if (m.grab) {
        const c = Math.cos(m.a); const s = Math.sin(m.a); const rx = m.grab.lx * c - m.grab.ly * s; const ry = m.grab.lx * s + m.grab.ly * c;
        let dx = m.grab.px - (m.x + rx); let dy = m.grab.py - (m.y + ry); const dl = Math.hypot(dx, dy); const cap = D * 1.3; if (dl > cap) { dx *= cap / dl; dy *= cap / dl; }
        const wn = 34; const kk = wn * wn; const cc = 2 * 0.8 * wn;
        const gvx = m.vx - m.w * ry; const gvy = m.vy + m.w * rx;
        const fx = kk * dx - cc * gvx; const fy = kk * dy - cc * gvy;
        m.vx += fx * h; m.vy += fy * h; m.w += (rx * fy - ry * fx) * ii * h;
      }
      const sp = Math.hypot(m.vx, m.vy);
      if (sp > 0) { const dc = af * h; if (sp <= dc) { m.vx = m.vy = 0; } else { m.vx -= m.vx / sp * dc; m.vy -= m.vy / sp * dc; } m.vx *= vis; m.vy *= vis; }
      if (m.w !== 0) { const dw = aw * h; if (Math.abs(m.w) <= dw) m.w = 0; else m.w -= Math.sign(m.w) * dw; m.w *= vis; }
      const s2 = Math.hypot(m.vx, m.vy); if (s2 > vmax) { m.vx *= vmax / s2; m.vy *= vmax / s2; }
      if (!m.grab) { if (Math.hypot(m.vx, m.vy) < D * 0.02) m.vx = m.vy = 0; if (Math.abs(m.w) < 0.1) m.w = 0; }
      m.x += m.vx * h; m.y += m.vy * h; m.a += m.w * h;
    }
    for (const m of mats) worldPoly(m);
    for (let i = 0; i < mats.length; i++) {
      const A = mats[i]; if (A.tw || A.gone) continue;
      for (let j = i + 1; j < mats.length; j++) {
        const B = mats[j]; if (B.tw || B.gone || !near(A, B)) continue;
        if (A.vx === 0 && A.vy === 0 && A.w === 0 && B.vx === 0 && B.vy === 0 && B.w === 0) continue;
        const key = A.id * 16 + B.id; const hit = sat(A, B);
        if (ghost.has(key)) { if (!hit) ghost.delete(key); continue; }
        if (hit) { touch(A, B, hit); A.pv = B.pv = -1; worldPoly(A); worldPoly(B); }
      }
    }
    for (const m of mats) {
      if (m.gone || m.tw) continue;
      const g = m.s * 0.62;
      if (!m.grab && (m.x < -g || m.x > W + g || m.y < -g || m.y > H + g)) { m.gone = true; m.vx = m.vy = m.w = 0; if (!thrown.includes(m.id)) thrown.push(m.id); }
    }
  }
  function moving() {
    for (const m of mats) {
      if (m.grab || m.tw) return true;
      if (!m.gone && (m.vx || m.vy || m.w)) return true;
      if (Math.abs(m.lift - m.liftT) > 0.002) return true;
    }
    return false;
  }
  function tick(t) {
    const dt = Math.min(0.033, Math.max(0, t - last) / 1000 || 0.016); last = t;
    const now = performance.now();
    for (const m of mats) {
      if (m.tw) {
        const u = (now - m.tw.t0) / m.tw.dur;
        if (u >= 1) { m.x = m.tw.tx; m.y = m.tw.ty; m.a = m.tw.ta; m.tw = null; m.liftT = 0; m.vx = m.vy = m.w = 0; markOne(m); } else {
          const e = u <= 0 ? 0 : 1 - (1 - u) * (1 - u);
          m.x = m.tw.fx + (m.tw.tx - m.tw.fx) * e; m.y = m.tw.fy + (m.tw.ty - m.tw.fy) * e; m.a = m.tw.fa + (m.tw.ta - m.tw.fa) * e;
        }
      }
      const k = 1 - Math.exp(-dt * 16); m.lift += (m.liftT - m.lift) * k; if (Math.abs(m.liftT - m.lift) < 0.002) m.lift = m.liftT;
    }
    const n = Math.max(1, Math.round(dt * 240)); const h = dt / n;
    for (let i = 0; i < n; i++) stepWorld(h);
    render(); showSay();
    if (!moving()) for (const m of mats) if (!m.gone && !m.tw && !m.grab && !thrown.includes(m.id) && Math.hypot(m.x - m.home.x, m.y - m.home.y) > D * 0.5) thrown.push(m.id);
    if (moving()) { sleepAt = 0; frame = seen ? requestAnimationFrame(tick) : 0; } else {
      frame = 0;
      if (!sleepAt) sleepAt = now;
      sleepTimer = setTimeout(() => { if (!frame && !moving()) layersOn(false); }, 260);
    }
  }
  function wake() {
    if (!seen || frame) return;
    clearTimeout(sleepTimer); layersOn(true); last = performance.now(); frame = requestAnimationFrame(tick);
  }
  function showSay() {
    const show = drag && drag.mat;
    let ys = 0; let ns = 0;
    if (show) { const m = drag.mat; const f = (m.x / W - 0.5) / 0.34; ys = clamp(0.32 + 0.68 * clamp(f, 0, 1), 0, 1); ns = clamp(0.32 + 0.68 * clamp(-f, 0, 1), 0, 1); }
    const a = spanYes.textContent ? ys : 0; const b = spanNo.textContent ? ns : 0;
    sayYes.style.opacity = a.toFixed(2); sayNo.style.opacity = b.toFixed(2);
    lineYes.style.opacity = (a * 0.55).toFixed(2); lineNo.style.opacity = (b * 0.55).toFixed(2);
  }

  // ---- hand and keys
  const topmost = (list) => list.reduce((a, b) => (!a || b.z > a.z ? b : a), null);
  function zTop(m) { m.z = ++zc; m.g.style.setProperty('--z', String(m.z)); }
  function hit(px, py) {
    let best = null;
    for (const m of mats) {
      if (m.gone) continue;
      const c = Math.cos(m.a); const s = Math.sin(m.a); const dx = px - m.x; const dy = py - m.y; const lx = dx * c + dy * s; const ly = -dx * s + dy * c;
      let ok;
      if (m.sq) { const hs = m.s / 2 - m.s * 0.13; const qx = Math.max(Math.abs(lx) - hs, 0); const qy = Math.max(Math.abs(ly) - hs, 0); ok = Math.hypot(qx, qy) <= m.s * 0.13; } else ok = Math.hypot(lx, ly) <= m.s / 2;
      if (ok && (!best || m.z > best.z)) best = m;
    }
    return best;
  }
  const spot = (e) => { const r = root.getBoundingClientRect(); const k = r.width ? root.offsetWidth / r.width : 1; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
  function answer(m, dir) {
    const ws = wordList(); const yes = dir > 0;
    root.dispatchEvent(new CustomEvent('matter:answer', { bubbles: true, detail: { answer: yes ? 'yes' : 'no', word: m.design.kind === 'word' ? m.design.text : '', index: m.si } }));
    status.textContent = `${yes ? (ws[0] || 'Yes') : (ws[1] || 'No')}`;
  }
  function aside(m, dir) {
    m.tw = null; m.gone = false; m.vx = m.vy = m.w = 0; m.x = dir > 0 ? W - 0.58 * m.s : 0.58 * m.s; m.y = clamp(m.y, 0.55 * m.s, Math.max(0.55 * m.s, H - 0.55 * m.s)); m.a += dir * 0.5; m.liftT = m.lift = 0; zTop(m); render(); markOne(m);
  }
  function recall() {
    const id = thrown.pop(); if (id === undefined) return false;
    const m = mats.find((q) => q.id === id); if (!m) return false;
    m.grab = null;
    if (calm.matches) { m.tw = null; m.gone = false; m.x = m.home.x; m.y = m.home.y; m.a = m.home.a; m.vx = m.vy = m.w = 0; zTop(m); render(); markOne(m); return true; }
    const dir = m.w >= 0 ? 1 : -1;
    const turns = Math.round((m.a - m.home.a) / TAU) + dir * 2;
    m.tw = { t0: performance.now(), dur: 760, fx: m.x, fy: m.y, fa: m.a, tx: m.home.x, ty: m.home.y, ta: m.home.a + turns * TAU };
    m.vx = m.vy = m.w = 0; m.gone = false; m.liftT = 1; zTop(m); wake();
    return true;
  }
  function fling(dir, power = 1) {
    const m = topmost(mats.filter((q) => !q.gone && !q.tw && !q.grab && q.x > -q.s && q.x < W + q.s)); if (!m) return;
    thrown.push(m.id); zTop(m); markOne(m); answer(m, dir);
    if (calm.matches) { aside(m, dir); return; }
    m.vx = dir * D * 5.4 * power; m.vy = (Math.random() - 0.5) * D * 0.9; m.w = (Math.random() - 0.5) * 16 + dir * 4; wake();
  }
  function nudge(m, px, py) {
    if (calm.matches) return;
    const dx = m.x - px; const dy = m.y - py; const l = Math.hypot(dx, dy) || 1;
    m.vx = dx / l * D * 0.55; m.vy = dy / l * D * 0.55; m.w = (dx / l * (py - m.y) - dy / l * (px - m.x)) / D * 3; wake();
  }
  on('pointerdown', (e) => {
    if (e.button !== undefined && e.button > 0) return;
    const [px, py] = spot(e); const m = hit(px, py);
    drag = { id: e.pointerId, t0: performance.now(), sx: px, sy: py, len: 0, lx: px, ly: py, mat: null, press: m };
    try { root.setPointerCapture(e.pointerId); } catch (err) { drag.cap = false; }
    if (!m) return;
    const c = Math.cos(m.a); const s = Math.sin(m.a); const dx = px - m.x; const dy = py - m.y;
    m.tw = null; m.gone = false; m.grab = { lx: dx * c + dy * s, ly: -dx * s + dy * c, px, py }; m.liftT = 1; drag.mat = m; zTop(m);
    root.setAttribute('data-grab', ''); wake(); showSay();
  });
  on('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const [px, py] = spot(e); drag.len += Math.hypot(px - drag.lx, py - drag.ly); drag.lx = px; drag.ly = py;
    const m = drag.mat; if (!m) return;
    if (calm.matches) { m.x += px - m.grab.px; m.y += py - m.grab.py; m.grab.px = px; m.grab.py = py; render(); showSay(); return; }
    m.grab.px = px; m.grab.py = py;
  });
  function release(e, cancel) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; root.removeAttribute('data-grab');
    try { root.releasePointerCapture(e.pointerId); } catch (err) { d.cap = false; }
    const m = d.mat; showSay();
    if (m) { m.grab = null; m.liftT = 0; }
    if (cancel) { if (m) wake(); return; }
    const quick = performance.now() - d.t0 < 280 && d.len < 7;
    if (quick) {
      if (!recall() && m) nudge(m, d.sx, d.sy);
      return;
    }
    if (!m) return;
    m.vx *= 1.5; m.vy *= 1.5; m.w *= 1.25;
    const sp = Math.hypot(m.vx, m.vy); const hard = sp > D * 1.1 && Math.abs(m.vx) > 0.5 * sp;
    const dir = hard ? Math.sign(m.vx) : m.x > W * 0.84 ? 1 : m.x < W * 0.16 ? -1 : 0;
    if (dir) { thrown.push(m.id); answer(m, dir); if (calm.matches) aside(m, dir); } else if (Math.hypot(m.x - m.home.x, m.y - m.home.y) > D * 0.3 && !thrown.includes(m.id)) thrown.push(m.id);
    wake();
  }
  on('pointerup', (e) => release(e, false));
  on('pointercancel', (e) => release(e, true));
  on('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey || drag) return;
    const k = e.key;
    if (k === 'ArrowRight' || k === 'y' || k === 'Y') { fling(1); e.preventDefault(); } else if (k === 'ArrowLeft' || k === 'n' || k === 'N') { fling(-1); e.preventDefault(); } else if (k === ' ' || k === 'Enter' || k === 'Backspace' || k === 'ArrowUp' || k === 'r' || k === 'R') { recall(); e.preventDefault(); }
  });
  on('dragstart', (e) => e.preventDefault());

  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && moving()) wake(); else if (!seen && frame) { cancelAnimationFrame(frame); frame = 0; } });
  const watch = new MutationObserver((list) => {
    if (list.every((r) => [...r.addedNodes, ...r.removedNodes].every((n) => n.nodeType !== 1 || (typeof n.className === 'string' && n.className.startsWith(K))))) return;
    readFaces(); for (const m of mats) paint(m);
  });
  const lateFont = () => { fitSay(); for (const m of mats) paint(m); };
  const srcImg = root.querySelector('img[data-image="image"]');
  const imgChange = () => { readFaces(); for (const m of mats) paint(m); };
  if (srcImg) { on('load', imgChange, srcImg); on('error', imgChange, srcImg); }

  textures(); woodCanvas();
  sizes.observe(root); sight.observe(root); watch.observe(root, { childList: true });
  if (document.fonts) {
    for (const f of ['400 40px "Rubik Mono One"', '900 40px "Anybody"']) if (!document.fonts.check(f, 'YES')) document.fonts.load(f, 'YES NO').then(lateFont).catch(() => {});
    on('loadingdone', lateFont, document.fonts);
  }
  resize();

  return {
    update(next) {
      const before = { words: o.words, mats: o.mats, wood: o.wood };
      o = { ...o, ...next };
      readFaces(); tint();
      if (o.wood !== before.wood) drawWood();
      if (o.mats !== before.mats) { build(); relayout(false); } else if (o.words !== before.words) { for (const m of mats) m.design = designOf(m.si); fitSay(); for (const m of mats) paint(m); } else for (const m of mats) paint(m);
    },
    replay() { relayout(true); },
    destroy() {
      off.abort(); sizes.disconnect(); sight.disconnect(); watch.disconnect(); cancelAnimationFrame(frame); clearTimeout(sleepTimer); clearTimeout(woodTimer);
      try { const ext = gl && gl.c.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); } catch (err) { gl = null; }
      for (const n of [canvas, bar, sayYes, sayNo, lineYes, lineNo, status, probe]) if (n) n.remove();
      root.style.removeProperty('--grain'); root.style.removeProperty('--chalk'); root.removeAttribute('data-grab');
      if (!root.getAttribute('style')) root.removeAttribute('style');
      mats = []; canvas = null; gl = null;
    },
  };
}
