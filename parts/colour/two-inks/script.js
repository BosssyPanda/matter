// Two inks make a third: one WebGL print. The first ink floods the sheet with fruit cut out of it, the second ink lies over it in huge flat shapes
// and in one word, and every pixel is the true product of what was printed on it. The word names the product and is printed in it.
const PAPER = '#FFFDF8';
const PAIRS = [
  { key: 'Hot', names: 'Fluoro pink + teal', a: '#FF48B0', b: '#00838A' },
  { key: 'Fresh', names: 'Sunflower + cobalt', a: '#FFE600', b: '#0078BF' },
  { key: 'Baked', names: 'Orange + violet', a: '#FF6C2F', b: '#765BA7' },
  { key: 'Electric', names: 'Sky blue + fluoro pink', a: '#2F9BFF', b: '#FF48B0' },
  { key: 'Sharp', names: 'Poppy + green', a: '#FF4A4A', b: '#00A860' },
  { key: 'Calm', names: 'Mint + violet', a: '#9EE0C8', b: '#6A4FCF' },
];
const OWN = 'Your own';
// names for the third colour; the six real products are added below, so a real pair always gets its own name
const NAMES = [
  ['Soot', '#1C1B1F'], ['Ink', '#14162B'], ['Navy', '#14264F'], ['Cobalt', '#1F4FA3'], ['Denim', '#2D4E7A'], ['Petrol', '#0F4C5C'], ['Lagoon', '#0E5E7A'], ['Lake', '#1D5C8A'],
  ['Teal', '#0F6E6E'], ['Sea', '#1C6B5A'], ['Forest', '#1E5A2E'], ['Moss', '#4A5E1E'], ['Olive', '#5A5A1E'], ['Fern', '#3C7A3A'], ['Bottle', '#123F34'], ['Spruce', '#1F4D3D'],
  ['Aubergine', '#3A1A3E'], ['Plum', '#5A1F5A'], ['Mulberry', '#6A2150'], ['Claret', '#6B1A2C'], ['Oxblood', '#4D1218'], ['Garnet', '#7A1C2A'], ['Wine', '#5A1A3A'], ['Rust', '#8A3A1C'],
  ['Cocoa', '#3E2316'], ['Umber', '#4A3320'], ['Mahogany', '#4F1D14'], ['Tobacco', '#5E4426'], ['Ochre', '#8A6418'], ['Mustard', '#9A7B12'], ['Sepia', '#5B4630'], ['Slate', '#3C4757'],
  ['Steel', '#4D6076'], ['Dusk', '#4C4A7A'], ['Violet', '#4B2E8C'], ['Grape', '#50256E'], ['Graphite', '#3F4348'], ['Charcoal', '#2A2A2E'], ['Mud', '#4A3F2E'], ['Maroon', '#5C1620'],
];
const REAL = { Hot: 'Midnight', Fresh: 'Clover', Baked: 'Brick', Electric: 'Ultramarine', Sharp: 'Pine', Calm: 'Indigo' };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isHex = (s) => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const hex = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
const mul = (a, b) => a.map((v, i) => v * b[i]);
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const enc = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const toOk = (c) => { const [r, g, b] = c.map(lin); const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b); return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]; };
const fromOk = ([L, a, b]) => { const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map(enc).map((v) => clamp(v, 0, 1)); };
const product = (a, b) => hex(mul(rgb(a), rgb(b)));
const table = [...NAMES, ...PAIRS.map((p) => [REAL[p.key], product(p.a, p.b)])].map(([n, h]) => [n, toOk(rgb(h))]);
const nameOf = (h) => { const o = toOk(rgb(h)); let best = table[0][0], bd = 9; for (const [n, k] of table) { const d = (k[0] - o[0]) ** 2 * 1.6 + (k[1] - o[1]) ** 2 + (k[2] - o[2]) ** 2; if (d < bd) { bd = d; best = n; } } return best; };
const deepOf = (h) => { const o = toOk(rgb(h)); o[0] = Math.min(o[0], 0.3); return hex(fromOk(o)); };
const lum = (c) => { const l = c.map(lin); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
const ratio = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
const pairOf = (k) => PAIRS.find((p) => p.key === k) || null;
// the second ink that gives a wanted third over the first (per channel, as far as the first ink allows)
const solveB = (a, t) => { const A = rgb(a), T = rgb(t); return hex(A.map((v, i) => (v < 0.004 ? 1 : clamp(T[i] / v, 0, 1)))); };

const VERT = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes; uniform float uCss; uniform vec2 uSize; uniform vec2 uOff; uniform vec2 uWo; uniform vec3 uPaper;
uniform vec3 uA0, uB0, uA1, uB1; uniform float uFront; uniform float uGrain; uniform float uLift; uniform float uWm;
uniform sampler2D uW0, uW1; uniform vec4 uR0, uR1;
uniform vec4 uPear, uArch, uMoon, uSprig, uMk;
const float PI = 3.14159265;
uint pcg(uint v){ uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float hsh(vec2 p, uint seed){ uvec2 q = uvec2(ivec2(p)); return float(pcg(q.x + pcg(q.y + seed))) / 4294967295.0; }
float hn(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hn(i), hn(i + vec2(1, 0)), f.x), mix(hn(i + vec2(0, 1)), hn(i + vec2(1, 1)), f.x), f.y); }
vec2 rot(vec2 p, float a){ float c = cos(a), s = sin(a); return vec2(c * p.x + s * p.y, -s * p.x + c * p.y); }
float smn(float a, float b, float k){ float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float lens(vec2 p, float L, float w){ float R = (L * L * 0.25 + w * w) / (2.0 * w); p = abs(p); return length(vec2(p.x, p.y + R - w)) - R; }
float smx(float a, float b, float k){ return -smn(-a, -b, k); }
float rcone(vec2 p, float r1, float r2, float h){ // circle r1 at the origin, circle r2 at (0,h), joined by their tangents
  float b = (r1 - r2) / h, a = sqrt(1.0 - b * b); vec2 q = vec2(abs(p.x), p.y); float k = dot(q, vec2(-b, a));
  if (k < 0.0) return length(q) - r1; if (k > a * h) return length(q - vec2(0.0, h)) - r2; return dot(q, vec2(a, b)) - r1;
}
float pear(vec2 p){
  vec2 u = vec2(p.x, -p.y);
  float d = rcone(u, 1.0, 0.5, 1.5);
  d = smx(d, -(length(vec2(abs(p.x) - 1.4, p.y + 0.78)) - 0.66), 0.3);
  vec2 a = vec2(0.0, -1.95), b = vec2(0.1, -2.3), pa = p - a, ba = b - a;
  float st = length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)) - 0.065;
  float lf = lens(rot(p - vec2(0.62, -2.2), -0.42), 1.2, 0.3);
  return min(min(d, st), lf);
}
float cres(vec2 p, float R){ return max(length(p) - R, -(length(p - vec2(R * 0.36, -R * 0.14)) - R * 0.84)); }
float arch(vec2 p, float hw){ return min(length(p) - hw, max(abs(p.x) - hw, -p.y)); }
float sprig(vec2 c, vec4 s){
  float d = 1e5; float L = s.z;
  for (int k = 0; k < 3; k++){
    float a = s.w + (float(k) - 1.0) * 0.66;
    vec2 dir = vec2(cos(a), sin(a));
    float len = L * (1.0 - 0.18 * abs(float(k) - 1.0));
    vec2 q = rot(c - s.xy - dir * len * 0.5, a);
    d = min(d, lens(q, len, len * 0.24));
  }
  return d;
}
float mark(vec2 p, float r){
  float ring = abs(length(p) - r * 0.62) - 0.7;
  float h = max(abs(p.y) - 0.7, abs(p.x) - r * 1.25), v = max(abs(p.x) - 0.7, abs(p.y) - r * 1.25);
  return min(ring, min(h, v));
}
float cov(float d){ return clamp(0.5 - d / uCss, 0.0, 1.0); }
// Ink from a stencil drum: soft specks of one to three pixels where it did not take, a fine tooth, and slow clouds where it lies thinner.
float specks(vec2 c, float seed){ return vn(c * 0.95 + seed) * 0.62 + vn(c * 0.5 + seed * 2.3) * 0.26 + vn(c * 0.09 + seed * 3.1) * 0.12; }
float inked(vec2 c, vec2 px, float cv, float dens, float seed, uint tooth){
  float p = clamp(1.0 - dens, 0.0, 0.6); float at = 0.5 + 0.135 * (0.55 + 1.9 * exp(-p * 11.0)); float n = specks(c, seed);
  float gone = smoothstep(at - 0.07, at + 0.09, n) * 0.74; float cloud = vn(c / 46.0 + seed) * 0.6 + vn(c / 17.0 - seed) * 0.4;
  return cv * (1.0 - gone * step(0.001, p)) * (1.0 - uGrain * (0.17 * cloud * cloud + 0.12 * hsh(px, tooth)));
}
float word(vec2 c, vec4 r, sampler2D t){ vec2 uv = (c - r.xy) / r.zw; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0; return textureLod(t, uv, 0.0).a; }

void main(){
  vec2 px = gl_FragCoord.xy; vec2 c = vec2(px.x, uRes.y - px.y) * uCss;
  float g = uGrain;
  float wob = 1.4 * g;
  vec2 q = c + (vec2(vn(c / 95.0), vn(c / 95.0 + 7.3)) - 0.5) * wob * 2.0;
  float rough = ((vn(c * 0.6) - 0.5) * 1.1 + (vn(c / 5.0) - 0.5) * 1.4) * g;
  vec2 f = c / uSize;
  float lit = smoothstep(0.06, 0.88, f.x * 0.55 + f.y * 0.45);
  float slow = vn(c / 210.0) - 0.5, streak = vn(vec2(c.x / 2.2, c.y / 700.0)) - 0.5;

  // first sheet: the whole sheet is ink, fruit and marks are cut out of it
  float kn = pear(rot(q - uPear.xy, uPear.w) / uPear.z) * uPear.z;
  float mkA = min(mark(c - uMk.xy, uMk.z), mark(c - vec2(uSize.x - uMk.x, uMk.y + uMk.w), uMk.z)) - 1.3;
  kn = min(kn, mkA) + rough; // negative inside the cut-outs
  float dA = -kn; // positive where ink lies
  float covA = cov(dA);
  float densA = 1.0 - g * (0.13 * (1.0 - lit) + 0.02 + 0.04 * slow + 0.04 * streak);
  densA += g * 0.12 * (1.0 - smoothstep(0.0, 2.6, abs(dA)));

  // second sheet, carried by the hand
  vec2 cb = c - uOff; vec2 qb = q - uOff;
  float dB = min(arch(qb - uArch.xy, uArch.z), min(cres(rot(qb - uMoon.xy, uMoon.w), uMoon.z), sprig(qb, uSprig)));
  dB += rough;
  float mkB = min(mark(cb - uMk.xy, uMk.z), mark(cb - vec2(uSize.x - uMk.x, uMk.y + uMk.w), uMk.z));
  bool nw = (c.x + (vn(vec2(c.y / 55.0, 3.0)) - 0.5) * 34.0) < uFront;
  vec2 cw = c - uWo;
  float wd = nw ? word(cw, uR1, uW1) : word(cw, uR0, uW0);
  float wk = smoothstep(0.35, 0.65, wd + rough * 0.18);
  covA *= (uWm > 0.5) ? 1.0 - wk : 1.0; // a word that would vanish in the first ink is cut out of it instead
  float covB = max(max(cov(dB), cov(mkB)), (uWm < 0.5 || uWm > 1.5) ? wk : 0.0);
  float densB = 1.0 - g * (0.13 * (1.0 - lit) + 0.015 + 0.04 * slow + 0.03 * streak);
  densB += g * 0.10 * (1.0 - smoothstep(0.0, 2.6, abs(dB)));

  // the drum leaves wet, fully covered ink right behind its edge
  float wet = nw ? smoothstep(uFront - 30.0, uFront, c.x + (vn(vec2(c.y / 55.0, 3.0)) - 0.5) * 34.0) : 0.0;
  densA = mix(densA, 1.0, wet); densB = mix(densB, 1.0, wet);

  // the lifted sheet throws a shadow towards the bottom right, made of the same grain; it tightens and darkens as the sheet comes down
  float sh = 0.0;
  if (uLift > 0.003){
    vec2 so = vec2(8.0, 12.0) * uLift; float bl = 1.5 + 9.0 * uLift;
    vec2 sb = qb - so;
    float ds = min(arch(sb - uArch.xy, uArch.z), min(cres(rot(sb - uMoon.xy, uMoon.w), uMoon.z), sprig(sb, uSprig)));
    vec2 uvw = (cw - so - uR1.xy) / uR1.zw;
    float wsh = (uvw.x < 0.0 || uvw.y < 0.0 || uvw.x > 1.0 || uvw.y > 1.0) ? 0.0 : textureLod(uW1, uvw, 2.0).a;
    sh = max(clamp(0.5 - ds / bl, 0.0, 1.0), wsh * 0.9) * (0.38 + 0.2 * (1.0 - uLift));
  }
  float iA = inked(c, px, covA, clamp(densA, 0.0, 1.0), 11.3, 11u);
  float iB = inked(c - uOff, px, covB, clamp(densB, 0.0, 1.0), 47.9, 29u);
  if (g < 0.001){ iA = covA; iB = covB; }
  vec3 ta = nw ? uA1 : uA0, tb = nw ? uB1 : uB0;
  float fib = (vn(c / 1.7) - 0.5) * 0.5 + (vn(c / 9.0) - 0.5) * 0.5;
  vec3 col = uPaper * (1.0 + fib * 0.03 * g);
  col *= mix(vec3(1.0), ta, iA) * mix(vec3(1.0), tb, iB);
  col *= 1.0 - 0.1 * wet;
  col *= 1.0 - 0.36 * sh * (0.6 + 0.8 * hsh(px, 53u)) * (1.0 - iB);
  o = vec4(col, 1.0);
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
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const original = root.querySelector('.mt-two-inks__print');
  const canvas = original.cloneNode(false); original.replaceWith(canvas); // a lost context cannot be reused, so every mount draws on a fresh canvas
  const sheet = root.querySelector('.mt-two-inks__sheet');
  const chips = [...root.querySelectorAll('.mt-two-inks__pair')];
  const captionBox = root.querySelector('.mt-two-inks__caption');
  const captionEl = root.querySelector('[data-text="caption"]');
  const status = root.querySelector('.mt-two-inks__status');
  const temperEl = root.querySelector('.mt-two-inks__temper');
  const haEl = root.querySelector('.mt-two-inks__ha'), hbEl = root.querySelector('.mt-two-inks__hb'), hoEl = root.querySelector('.mt-two-inks__ho');
  const saved = { temper: temperEl.textContent, ha: haEl.textContent, hb: hbEl.textContent, ho: hoEl.textContent };

  let o = { pair: 'Hot', first: PAIRS[0].a, second: PAIRS[0].b, third: product(PAIRS[0].a, PAIRS[0].b), register: 0, grain: 70, ...options };
  const cur = { pair: 'Hot', a: PAIRS[0].a, b: PAIRS[0].b, t: product(PAIRS[0].a, PAIRS[0].b) };
  const known = pairOf(o.pair);
  if (known) { cur.pair = known.key; cur.a = known.a; cur.b = known.b; } else { if (isHex(o.first)) cur.a = o.first.toUpperCase(); if (isHex(o.second)) cur.b = o.second.toUpperCase(); cur.pair = OWN; }
  cur.t = product(cur.a, cur.b);
  let grain = clamp(Number(o.grain) || 0, 0, 100) / 100, slip = clamp(Number(o.register) || 0, 0, 16);

  let W = 0, H = 0, dpr = 1, gl = null, prog = null, loc = {}, texA = null, texB = null, lost = false, alive = true, visible = true, dirty = true;
  let shown = { a: cur.a, b: cur.b }, from = { a: cur.a, b: cur.b };
  let word0 = null, word1 = null, lay = null;
  let drum = { on: false, t: 0 }, raf = 0, last = 0, acc = 0;
  const hand = { lift: 0, x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, kx: 0, ky: 0, kvx: 0, kvy: 0, down: false, hold: 0, id: -1, sx: 0, sy: 0, was: false };
  let sayQueued = false, fullCaption = captionEl ? captionEl.textContent : '', shownCaption = '';

  // ---------- the composition: everything is placed from the size of the block ----------
  function layout() {
    const bar = H < 260 ? 58 : 66, u = Math.min(W, H), ar = W / H;
    const L = { bar, mk: { r: clamp(u * 0.018, 6, 11), x: clamp(W * 0.03, 16, 30), y: H < 300 ? H * 0.5 : clamp(H * 0.47, 80, 600) } };
    const bottom = H - bar - 10;
    if (ar >= 1.5) { // a long block: the word at the left, the arch at the right
      const hw = Math.min(W * 0.2, H * 0.42), cx = W * 0.82, top = H * 0.08, sc = Math.min(H * 0.18, W * 0.13), left = cx - hw;
      L.word = { x0: W * 0.045, x1: W * 0.49, y0: H * 0.3, y1: bottom - H * 0.015, align: 0 };
      L.arch = [cx, top + hw, hw];
      L.pear = [left + sc * 0.2, H * 0.58, sc, -0.14];
      L.moon = [W * 0.34, H * 0.2, Math.min(H * 0.14, W * 0.1), 0.5];
      L.sprig = [left + hw * 0.3, H * 0.99, Math.min(H * 0.36, hw * 0.9), -2.15];
    } else { // near square or narrow: the word at the top, the arch below it
      const uu = ar >= 0.78 ? u : W, hw = uu * 0.3, cx = W * 0.68, top = H * 0.36, sc = uu * 0.16, left = cx - hw;
      L.word = { x0: W * 0.06, x1: W * 0.94, y0: H * 0.05, y1: H * 0.05 + H * 0.26, align: 0, top: true };
      L.arch = [cx, top + hw, hw];
      L.pear = [left + sc * 0.2, H * 0.68, sc, -0.14];
      L.moon = [W * 0.17, H * 0.42, uu * 0.085, 0.5];
      L.sprig = [left + hw * 0.34, H * 0.93, uu * 0.36, -2.3];
    }
    return L;
  }

  // the name of the third colour, set in the heaviest face and measured to fill its box exactly
  const meas = document.createElement('canvas').getContext('2d');
  function makeWord(text, area) {
    const fam = '"Bagel Fat One", sans-serif';
    meas.font = `400 100px ${fam}`;
    const m = inkOf(meas, text);
    const w100 = m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h100 = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
    const size = Math.max(10, Math.min(((area.x1 - area.x0) / w100) * 100, ((area.y1 - area.y0) / h100) * 100));
    const k = size / 100, pad = 3;
    const bw = w100 * k, bh = h100 * k;
    const cv = document.createElement('canvas');
    cv.width = Math.max(2, Math.ceil((bw + pad * 2) * dpr)); cv.height = Math.max(2, Math.ceil((bh + pad * 2) * dpr));
    const g = cv.getContext('2d');
    g.scale(cv.width / (bw + pad * 2), cv.height / (bh + pad * 2));
    g.font = `400 ${size}px ${fam}`; g.fillStyle = '#fff'; g.textBaseline = 'alphabetic';
    g.fillText(text, pad + m.actualBoundingBoxLeft * k, pad + m.actualBoundingBoxAscent * k);
    const x = area.x0 + ((area.x1 - area.x0) - bw) * 0.5 * (area.align ?? 0) - pad;
    return { cv, rect: [x, area.top ? area.y0 - pad : area.y1 - bh - pad, bw + pad * 2, bh + pad * 2], text };
  }

  // ---------- WebGL ----------
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
  function initGL() {
    try { gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: 'low-power' }); } catch { gl = null; }
    if (!gl) return false;
    const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return false;
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    loc = {};
    for (const n of ['uRes', 'uCss', 'uSize', 'uOff', 'uWo', 'uPaper', 'uA0', 'uB0', 'uA1', 'uB1', 'uFront', 'uGrain', 'uLift', 'uWm', 'uW0', 'uW1', 'uR0', 'uR1', 'uPear', 'uArch', 'uMoon', 'uSprig', 'uMk']) loc[n] = gl.getUniformLocation(prog, n);
    texA = gl.createTexture(); texB = gl.createTexture();
    for (const t of [texA, texB]) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }
    return true;
  }
  const upload = (tex, w) => { gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, w.cv); };

  function words() {
    if (!lay) return;
    const area = lay.word;
    word1 = makeWord(nameOf(cur.t), area);
    if (!drum.on) word0 = word1; else word0 = makeWord(drum.oldName, area);
    if (gl && !lost) { upload(texA, word0); upload(texB, word1); }
  }

  // the name is printed in the third colour; where that cannot be read on the first ink it is cut out of it, in paper or in the second ink
  function wordMode() {
    const A = rgb(shown.a), B = rgb(shown.b), O = mul(A, B), P = rgb(PAPER);
    if (ratio(O, A) >= 3) return 0;
    return ratio(P, A) >= ratio(B, A) ? 1 : 2;
  }
  function setInks() {
    root.style.setProperty('--a', cur.a); root.style.setProperty('--b', cur.b); root.style.setProperty('--o', cur.t); root.style.setProperty('--deep', deepOf(cur.t));
  }

  // ---------- size ----------
  function resize() {
    const w = root.offsetWidth, h = root.offsetHeight;
    if (!w || !h) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (w === W && h === H && d === dpr) return;
    W = w; H = h; dpr = d;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    lay = layout();
    words(); fitCaption(); dirty = true; kick();
  }

  function fitCaption() {
    if (!captionEl || !captionBox) return;
    const avail = W - 20 - 20;
    captionEl.style.setProperty('--sq', '1'); captionEl.style.marginRight = '0px'; captionEl.textContent = fullCaption;
    if (!avail || avail < 40 || !fullCaption) { shownCaption = fullCaption; return; }
    let text = fullCaption;
    const nat = () => captionEl.offsetWidth;
    if (nat() > avail) {
      let s = Math.max(0.72, avail / nat());
      captionEl.style.setProperty('--sq', String(s));
      let guard = 0;
      while (nat() * s > avail && text.length > 1 && guard++ < 400) { text = `${text.slice(0, -2).trimEnd()}…`; captionEl.textContent = text; s = Math.max(0.72, Math.min(1, avail / nat())); captionEl.style.setProperty('--sq', String(s)); }
    }
    captionEl.style.marginRight = `${nat() * (parseFloat(captionEl.style.getPropertyValue('--sq') || '1') - 1)}px`;
    shownCaption = captionEl.textContent;
  }

  // ---------- drawing ----------
  function draw() {
    if (!gl || lost || !W || !prog) return;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(prog);
    const p = rgb(PAPER);
    const off = [hand.x + hand.kx + slip, hand.y + hand.ky + slip * 0.6];
    const a0 = rgb(from.a), b0 = rgb(from.b), a1 = rgb(shown.a), b1 = rgb(shown.b);
    gl.uniform2f(loc.uRes, canvas.width, canvas.height); gl.uniform1f(loc.uCss, 1 / dpr); gl.uniform2f(loc.uSize, W, H); gl.uniform2f(loc.uOff, off[0], off[1]);
    const wr = (word1 || word0)?.rect || [0, 0, 1, 1];
    gl.uniform2f(loc.uWo, clamp(off[0], 8 - wr[0], W - 8 - wr[0] - wr[2]), clamp(off[1], 8 - wr[1], H - 8 - wr[1] - wr[3]));
    gl.uniform3f(loc.uPaper, p[0], p[1], p[2]);
    gl.uniform3f(loc.uA0, a0[0], a0[1], a0[2]); gl.uniform3f(loc.uB0, b0[0], b0[1], b0[2]); gl.uniform3f(loc.uA1, a1[0], a1[1], a1[2]); gl.uniform3f(loc.uB1, b1[0], b1[1], b1[2]);
    gl.uniform1f(loc.uFront, drum.on ? drum.front : 1e6); gl.uniform1f(loc.uGrain, grain); gl.uniform1f(loc.uLift, hand.lift); gl.uniform1f(loc.uWm, wordMode());
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texA); gl.uniform1i(loc.uW0, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texB); gl.uniform1i(loc.uW1, 1);
    const r0 = (word0 || word1)?.rect || [0, 0, 1, 1], r1 = word1?.rect || [0, 0, 1, 1];
    gl.uniform4f(loc.uR0, r0[0], r0[1], r0[2], r0[3]); gl.uniform4f(loc.uR1, r1[0], r1[1], r1[2], r1[3]);
    const Lp = lay;
    gl.uniform4f(loc.uPear, Lp.pear[0], Lp.pear[1], Lp.pear[2], Lp.pear[3]);
    gl.uniform4f(loc.uArch, Lp.arch[0], Lp.arch[1], Lp.arch[2], 0);
    gl.uniform4f(loc.uMoon, Lp.moon[0], Lp.moon[1], Lp.moon[2], Lp.moon[3]);
    gl.uniform4f(loc.uSprig, Lp.sprig[0], Lp.sprig[1], Lp.sprig[2], Lp.sprig[3]);
    gl.uniform4f(loc.uMk, Lp.mk.x, Lp.mk.y, Lp.mk.r, H < 420 ? 0 : -H * 0.1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------- movement: fixed small steps so a slow frame cannot make the sheet explode ----------
  const STEP = 4;
  const soft = (v, lim) => lim * Math.tanh(v / lim);
  function stepHand(dt) {
    const k = hand.down ? 520 : 300, c = hand.down ? 2 * Math.sqrt(k) * 0.82 : 2 * Math.sqrt(k) * 0.88;
    const ax = k * (hand.tx - hand.x) - c * hand.vx, ay = k * (hand.ty - hand.y) - c * hand.vy;
    hand.vx += ax * dt; hand.vy += ay * dt; hand.x += hand.vx * dt; hand.y += hand.vy * dt;
    // the small stop: the sheet reaches its pins, stops dead and gives a hair back
    if (!hand.down && hand.tx === 0 && hand.ty === 0 && hand.was && Math.hypot(hand.x, hand.y) < 2.4 && Math.hypot(hand.vx, hand.vy) < 520) {
      const sp = Math.hypot(hand.vx, hand.vy) || 1, kv = 40 + sp * 0.3;
      hand.kvx = (hand.vx / sp) * -kv; hand.kvy = (hand.vy / sp) * -kv;
      hand.x = 0; hand.y = 0; hand.vx = 0; hand.vy = 0; hand.was = false;
    }
    const dist = Math.hypot(hand.x - hand.tx, hand.y - hand.ty), want = reduce.matches ? 0 : hand.down ? 1 : clamp(dist / 50, 0, 1) * (hand.was ? 1 : 0);
    hand.lift += (want - hand.lift) * Math.min(1, dt * (want > hand.lift ? 28 : 16));
    if (hand.lift < 0.003 && want === 0) hand.lift = 0;
    const kk = 1500, kc = 2 * Math.sqrt(kk) * 0.35;
    hand.kvx += (-kk * hand.kx - kc * hand.kvx) * dt; hand.kvy += (-kk * hand.ky - kc * hand.kvy) * dt; hand.kx += hand.kvx * dt; hand.ky += hand.kvy * dt;
  }
  const moving = () => hand.down || performance.now() < hand.hold || Math.hypot(hand.x - hand.tx, hand.y - hand.ty) > 0.05 || Math.hypot(hand.vx, hand.vy) > 0.5 || hand.lift > 0 || Math.hypot(hand.kx, hand.ky, hand.kvx * 0.02, hand.kvy * 0.02) > 0.02;

  function frame(now) {
    raf = 0;
    if (!alive) return;
    const dt = Math.min(64, now - (last || now)); last = now; acc += dt;
    while (acc >= STEP) { stepHand(STEP / 1000); acc -= STEP; }
    if (!hand.down && hand.hold && now > hand.hold) { hand.hold = 0; hand.tx = 0; hand.ty = 0; hand.was = true; }
    if (drum.on) {
      drum.t += dt / (reduce.matches ? 1 : 600);
      if (drum.t >= 1) { drum.on = false; from = { a: shown.a, b: shown.b }; word0 = word1; if (gl && !lost) upload(texA, word0); }
      else { const e = drum.t < 0.5 ? 4 * drum.t ** 3 : 1 - (-2 * drum.t + 2) ** 3 / 2; drum.front = e * (W + 90) - 30; }
    }
    if (visible) draw();
    dirty = false;
    if (drum.on || moving()) raf = requestAnimationFrame(frame); else last = 0;
  }
  function kick() { if (!raf && alive) { last = 0; acc = 0; raf = requestAnimationFrame(frame); } }

  function report(own) {
    if (sayQueued) return; sayQueued = true;
    requestAnimationFrame(() => {
      sayQueued = false; if (!alive) return;
      const values = { pair: cur.pair, first: cur.a, second: cur.b, third: cur.t };
      root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values, own } }));
    });
  }

  // ---------- ink changes ----------
  function ink(a, b, how) {
    a = a.toUpperCase(); b = b.toUpperCase();
    const oldName = nameOf(cur.t);
    cur.a = a; cur.b = b; cur.t = product(a, b);
    const p = PAIRS.find((q) => q.a === a && q.b === b);
    cur.pair = how === 'pair' ? (p ? p.key : OWN) : (p ? p.key : OWN);
    // the drum: everything left of its edge is already the new pair
    drum.oldName = drum.on && word1 ? word1.text : oldName;
    drum.on = true; drum.t = 0; drum.front = -30;
    from = { a: shown.a, b: shown.b };
    shown = { a, b };
    if (reduce.matches) { drum.on = false; from = { a, b }; }
    setInks(); words(); show(); dirty = true; kick();
  }
  function show() {
    const p = pairOf(cur.pair);
    for (const c of chips) { const on = c.dataset.pair === cur.pair; c.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    temperEl.textContent = p ? p.key : OWN;
    haEl.textContent = cur.a; hbEl.textContent = cur.b; hoEl.textContent = cur.t;
    status.textContent = `${p ? `${p.key}: ${p.names}.` : 'Your two inks.'} Where they overlap the print is ${nameOf(cur.t)}, ${cur.t}.`;
  }
  chips.forEach((c) => { const p = pairOf(c.dataset.pair); c.style.setProperty('--a', p.a); c.style.setProperty('--b', p.b); });

  function choose(key, own) {
    const p = pairOf(key); if (!p) return;
    if (p.key === cur.pair && p.a === cur.a && p.b === cur.b) return;
    ink(p.a, p.b, 'pair'); report(own);
  }
  chips.forEach((c) => c.addEventListener('click', () => choose(c.dataset.pair, true)));
  const group = root.querySelector('.mt-two-inks__pairs');
  const onGroupKey = (e) => {
    const i = chips.findIndex((c) => c.dataset.pair === cur.pair);
    let n = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1 + chips.length) % chips.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + chips.length) % chips.length;
    else if (e.key === 'Home') n = 0; else if (e.key === 'End') n = chips.length - 1;
    if (n < 0) return;
    e.preventDefault(); choose(chips[n].dataset.pair, true); chips[n].focus();
  };
  group.addEventListener('keydown', onGroupKey);

  // ---------- the hand ----------
  const scaleOf = () => { const r = root.getBoundingClientRect().width; return r && root.offsetWidth ? r / root.offsetWidth : 1; };
  const limits = () => [W * 0.3, H * 0.32];
  function down(e) {
    if (e.button > 0 || !W) return;
    hand.down = true; hand.id = e.pointerId; hand.sx = e.clientX; hand.sy = e.clientY; hand.hold = 0;
    root.setAttribute('data-drag', ''); try { sheet.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ }
    kick();
  }
  function move(e) {
    if (!hand.down || e.pointerId !== hand.id) return;
    const s = scaleOf(), [lx, ly] = limits();
    hand.tx = soft((e.clientX - hand.sx) / s, lx); hand.ty = soft((e.clientY - hand.sy) / s, ly);
    kick();
  }
  function up(e) {
    if (!hand.down || e.pointerId !== hand.id) return;
    hand.down = false; hand.id = -1; root.removeAttribute('data-drag');
    try { sheet.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    release();
  }
  function release() {
    hand.tx = 0; hand.ty = 0; hand.was = true;
    if (reduce.matches) { hand.x = hand.y = hand.vx = hand.vy = hand.kx = hand.ky = hand.kvx = hand.kvy = 0; dirty = true; }
    kick();
  }
  function key(e) {
    const step = Math.min(W, H) * 0.045 * (e.shiftKey ? 3 : 1);
    let dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = -step; else if (e.key === 'ArrowRight') dx = step; else if (e.key === 'ArrowUp') dy = -step; else if (e.key === 'ArrowDown') dy = step;
    else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape' || e.key === 'Home') { e.preventDefault(); hand.hold = 0; release(); return; }
    else return;
    e.preventDefault();
    const [lx, ly] = limits();
    hand.tx = clamp(hand.tx + dx, -lx, lx); hand.ty = clamp(hand.ty + dy, -ly, ly);
    hand.hold = performance.now() + 1500; kick();
  }
  sheet.addEventListener('pointerdown', down); sheet.addEventListener('pointermove', move); sheet.addEventListener('pointerup', up); sheet.addEventListener('pointercancel', up);
  sheet.addEventListener('keydown', key);
  sheet.addEventListener('blur', () => { if (!hand.down && hand.hold) { hand.hold = 0; release(); } });

  // ---------- setup ----------
  const ro = new ResizeObserver(() => resize()); ro.observe(root);
  const io = new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible) { dirty = true; kick(); } }); io.observe(root);
  const onLost = (e) => { e.preventDefault(); lost = true; root.setAttribute('data-still', ''); };
  const onBack = () => { lost = false; if (initGL()) { root.removeAttribute('data-still'); words(); dirty = true; kick(); } };
  canvas.addEventListener('webglcontextlost', onLost); canvas.addEventListener('webglcontextrestored', onBack);
  const onFonts = () => { if (alive && lay) { words(); dirty = true; kick(); } };
  document.fonts?.addEventListener?.('loadingdone', onFonts);
  const onReduce = () => { dirty = true; kick(); };
  reduce.addEventListener('change', onReduce);

  setInks(); show();
  if (!initGL()) root.setAttribute('data-still', '');
  document.fonts?.load?.('400 100px "Bagel Fat One"').then(onFonts).catch(() => {});
  resize();
  if (!known && (o.third && o.third !== cur.t)) { /* a third chosen alone is solved by update() */ }
  if (known && (o.first !== cur.a || o.second !== cur.b)) report(false);

  return {
    update(next = {}) {
      const n = { ...o, ...next }; o = n;
      if (captionEl && captionEl.textContent !== shownCaption) fullCaption = captionEl.textContent;
      if (String(n.pair) === OWN && cur.pair !== OWN) { cur.pair = OWN; show(); }
      if (n.grain !== undefined) { grain = clamp(Number(n.grain) || 0, 0, 100) / 100; dirty = true; }
      if (n.register !== undefined) { slip = clamp(Number(n.register) || 0, 0, 16); dirty = true; }
      const pk = String(n.pair), changedPair = pk !== cur.pair && (pairOf(pk) || pk === OWN);
      const a = isHex(n.first) ? n.first.toUpperCase() : cur.a, b = isHex(n.second) ? n.second.toUpperCase() : cur.b, t = isHex(n.third) ? n.third.toUpperCase() : cur.t;
      if (changedPair && pairOf(pk)) { choose(pk, true); }
      else if (a !== cur.a || b !== cur.b) { ink(a, b, 'own'); report(true); }
      else if (t !== cur.t) { const nb = solveB(cur.a, t); if (nb !== cur.b) { ink(cur.a, nb, 'own'); report(true); } }
      fitCaption(); dirty = true; kick();
    },
    replay() { const p = pairOf(cur.pair); if (p) { from = { a: cur.a, b: cur.b }; drum.oldName = nameOf(cur.t); drum.on = true; drum.t = 0; drum.front = -30; words(); kick(); } },
    destroy() {
      alive = false; cancelAnimationFrame(raf); raf = 0;
      ro.disconnect(); io.disconnect(); reduce.removeEventListener('change', onReduce); document.fonts?.removeEventListener?.('loadingdone', onFonts);
      sheet.removeEventListener('pointerdown', down); sheet.removeEventListener('pointermove', move); sheet.removeEventListener('pointerup', up); sheet.removeEventListener('pointercancel', up); sheet.removeEventListener('keydown', key);
      group.removeEventListener('keydown', onGroupKey);
      canvas.removeEventListener('webglcontextlost', onLost); canvas.removeEventListener('webglcontextrestored', onBack);
      if (gl) { try { gl.deleteTexture(texA); gl.deleteTexture(texB); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* the context is already gone */ } }
      gl = null; canvas.replaceWith(original);
      for (const k of ['--a', '--b', '--o', '--deep']) root.style.removeProperty(k);
      chips.forEach((c) => { c.style.removeProperty('--a'); c.style.removeProperty('--b'); c.setAttribute('aria-pressed', 'false'); });
      if (captionEl) { captionEl.textContent = fullCaption; captionEl.style.removeProperty('--sq'); captionEl.style.removeProperty('margin-right'); }
      temperEl.textContent = saved.temper; haEl.textContent = saved.ha; hbEl.textContent = saved.hb; hoEl.textContent = saved.ho; status.textContent = '';
      root.removeAttribute('data-drag'); root.removeAttribute('data-still');
    },
  };
}
