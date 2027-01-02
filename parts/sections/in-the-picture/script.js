// The headline stands inside the photograph. The picture's depth map is walked per pixel (relief mapping), the words are one flat plane
// at a chosen depth, and whatever is nearer than that plane hides them with a soft matte taken from the depth itself. The words
// take the picture's light (a low-pass of the photograph multiplies the ink), a little shade from the object that stands before them,
// and the pointer moves the camera, so every layer slides by its own distance.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mixv = (a, b, t) => a + (b - a) * t;
const MAX_HIDDEN = 0.22;   // at most this share of the letters may be hidden (the brief says a quarter; this keeps a margin)
const REACH = 1.12;
const WALL_GAP = 0.03;     // the words stand this much in front of the surface behind them, at "stand = 0"
const HT_TOP = 1.08;       // and this far at "stand = 100", beyond the nearest thing in the picture

// Where each of MATTER's own pictures wants the crop, the headline and the copy. Any other picture: centred, high headline, copy bottom left.
const SETS = {
  'desk-lamp': { fx: 0.5, fy: 0.5, hy: 0.3, side: 'right' },
  'tube-chair': { fx: 0.5, fy: 0.5, hy: 0.38, side: 'left' },
  'pocket-radio': { fx: 0.5, fy: 0.5, hy: 0.24, side: 'right' },
};

const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uPic, uDepth, uPlate, uText, uLight;
uniform vec2 uRes, uE;
uniform vec4 uRect, uTRect, uCalm;
uniform float uDpr, uS, uHas, uGround, uScale, uZf, uZt, uLod, uStand, uFade, uLum, uCalmS, uShadeR, uOn;
uniform vec3 uInk, uCalmCol, uAvg;
out vec4 outColour;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 uvOf(vec2 q) { return (q - uRect.xy) / uRect.zw; }
float hAt(vec2 q) { return clamp((textureLod(uDepth, uvOf(q), 0.).r - uGround) * uScale, 0., 1.); }
float hAtL(vec2 q, float lod) { return clamp((textureLod(uDepth, uvOf(q), lod).r - uGround) * uScale, 0., 1.); }
float zAt(vec2 q) { return uHas > .5 ? 1. - hAt(q) : .85; }
float hWall(vec2 q) { return clamp((textureLod(uPlate, uvOf(q), 0.).a - uGround) * uScale, 0., 1.); }
vec2 qAt(vec2 P, float z) { return P - uE * uS * (z - uZf); }

float findZ(vec2 P, float jit) {
  float zPrev = 0., z = 0.; bool found = false;
  for (int i = 0; i < 56; i++) {
    z = min((float(i) + jit) / 55., 1.);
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
  for (int i = 0; i < 56; i++) {
    z = min((float(i) + jit) / 55., 1.);
    if (z >= 1. - hWall(qAt(P, z))) { found = true; break; }
    zPrev = z;
  }
  if (!found) return 1.;
  float lo = zPrev, hi = z;
  for (int j = 0; j < 6; j++) { float m = .5 * (lo + hi); if (m >= 1. - hWall(qAt(P, m))) hi = m; else lo = m; }
  return hi;
}

// The picture as the camera sees it. wall says how much of the pixel is ground the picture never showed (taken from the plate).
vec3 pictureAt(vec2 P, float jit, out float zHit, out float wall, out vec2 qOut) {
  wall = 0.;
  if (uHas < .5) { qOut = qAt(P, .85); zHit = .85; return textureLod(uPic, uvOf(qOut), uLod).rgb; }
  if (abs(uE.x) + abs(uE.y) < 1e-4) { qOut = P; zHit = zAt(P); return textureLod(uPic, uvOf(P), uLod).rgb; }
  float z = findZ(P, jit); zHit = z;
  vec2 q = qAt(P, z); qOut = q;
  vec3 col = textureLod(uPic, uvOf(q), uLod).rgb;
  const float e = 1.6;
  vec2 g = vec2(hAt(q + vec2(e, 0.)) - hAt(q - vec2(e, 0.)), hAt(q + vec2(0., e)) - hAt(q - vec2(0., e))) / (2. * e);
  wall = smoothstep(.014, .06, length(g)) * smoothstep(1., 5., length(q - P));
  if (wall > .002) {
    float zb = findZB(P, jit);
    vec2 qb = qAt(P, zb);
    col = mix(col, textureLod(uPlate, uvOf(qb), uLod).rgb, wall); zHit = mix(z, zb, wall); qOut = mix(q, qb, wall);
  }
  return col;
}

// The picture's light, from a small, strongly blurred copy, read with a cubic B-spline so that no texel shows.
vec3 lightAt(vec2 uv) {
  vec2 ts = vec2(textureSize(uLight, 0));
  vec2 x = uv * ts - .5; vec2 b = floor(x); vec2 f = x - b;
  vec2 f2 = f * f, f3 = f2 * f;
  vec2 w0 = (1. - 3. * f + 3. * f2 - f3) / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w2 = (1. + 3. * f + 3. * f2 - 3. * f3) / 6., w3 = f3 / 6.;
  vec2 g0 = w0 + w1, g1 = w2 + w3;
  vec2 p0 = (b - 1. + w1 / g0 + .5) / ts, p1 = (b + 1. + w3 / g1 + .5) / ts;
  return g0.y * (g0.x * textureLod(uLight, vec2(p0.x, p0.y), 0.).rgb + g1.x * textureLod(uLight, vec2(p1.x, p0.y), 0.).rgb)
       + g1.y * (g0.x * textureLod(uLight, vec2(p0.x, p1.y), 0.).rgb + g1.x * textureLod(uLight, vec2(p1.x, p1.y), 0.).rgb);
}
vec3 toSrgb(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }
float lumOf(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }

void main() {
  vec2 P = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float zHit, wall; vec2 qs;
  vec3 pic = pictureAt(P, jit, zHit, wall, qs);
  vec3 col = pic;

  // A calm place for the sentence and the button: the picture there is softened towards its own local light.
  if (uCalmS > .001) {
    vec2 c = .5 * (uCalm.xy + uCalm.zw), h = .5 * (uCalm.zw - uCalm.xy);
    vec2 d = abs(P - c) - h;
    float m = 1. - smoothstep(0., 90., max(d.x, d.y));
    col = mix(col, mix(textureLod(uPic, uvOf(qs), 4.5).rgb, uCalmCol, .35), uCalmS * m);
    pic = col;
  }

  if (uOn > .5 && uFade > .001) {
    vec2 Ht = P - uE * uS * (uZt - uZf);
    vec2 tuv = (Ht - uTRect.xy) / uTRect.zw;
    float L = 0.;
    if (tuv.x > 0. && tuv.y > 0. && tuv.x < 1. && tuv.y < 1.) L = texture(uText, tuv).a;
    if (uHas < .5) {
      // Without a depth picture the words stand in front and throw a soft shadow on the photograph.
      float Ls = textureLod(uText, tuv - vec2(.002, .006) * vec2(1., uTRect.z / uTRect.w), 2.).a;
      col *= 1. - .32 * Ls * uFade * (1. - L);
    }
    if (L > .002) {
      vec3 pc = col; float occ = 0., shade = 0., contact = 0., htN = 1.;
      vec3 wallCol = textureLod(uPlate, uvOf(qs), uLod).rgb;
      if (uHas > .5) {
        float hw = hWall(qs);
        float ht = hw + 0.03 + (1.08 - hw - 0.03) * uStand;
        htN = ht;
        // The matte: the nearness of what is seen here, taken with a hair of blur so the edge is as soft as the photograph's own.
        const float a = .9;
        float hb = hAt(qs) * .4 + .15 * (hAt(qs + vec2(a, 0.)) + hAt(qs - vec2(a, 0.)) + hAt(qs + vec2(0., a)) + hAt(qs - vec2(0., a)));
        float hs = mix(max(hb, .96 * hAt(qs)), 1. - zHit, wall);
        occ = smoothstep(ht - .02, ht + .02, hs);
        // The shade the standing thing throws on the words: the lamp is at the top left, so it falls to the bottom right and further the deeper the object stands before them.
        float r = uShadeR * clamp(1.2 - ht, .35, 1.);
        vec2 sd = vec2(.62, .78);
        float a0 = 6.2831853 * hash(gl_FragCoord.xy * .731 + 7.1);
        for (int i = 0; i < 16; i++) {
          float ang = float(i) * 2.39996 + a0;
          vec2 o = vec2(cos(ang), sin(ang)) * sqrt((float(i) + .5) / 16.);
          shade += smoothstep(ht + .04, ht + .22, hAtL(qs - sd * r * .9 + o * r * .85, 2.3));
          if (i < 8) contact += smoothstep(ht + .04, ht + .22, hAtL(qs + o * r * .22, 1.6));
        }
        shade /= 16.; contact /= 8.;
      }
      // The words take the light of the photograph: its low-pass, against the light under the headline as a whole.
      vec3 lc = lightAt(uvOf(qs));
      float light = clamp(pow(max(lumOf(lc), 1e-4) / max(uLum, 1e-4), .5), .86, 1.06);
      vec3 ink = uInk * light;
      // Light thrown back from what stands near: the colour of the neighbourhood, above the picture's average, warms the ink.
      vec3 bounce = max(lc - uAvg, 0.);
      ink += bounce * .5 * (1. - occ) * smoothstep(.25, .7, lumOf(uInk));
      ink *= (1. - .56 * shade) * (1. - .34 * contact);
      float a = L * (1. - occ) * uFade;
      vec3 wallEst = mix(pc, wallCol, clamp(occ * 4., 0., 1.));
      col = pc + a * (ink - wallEst);
    }
  }
  vec3 outc = toSrgb(col);
  outc += (hash(gl_FragCoord.xy + .5) - .5) * (2.2 / 255.);
  outColour = vec4(outc, 1.);
}`;

// ---------- colour helpers ----------
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const enc = (v) => { v = clamp(v, 0, 1); return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; };
function toOk(r, g, b) {
  r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b); const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b); const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOk(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3; const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3; const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
/** Linear rgb of an oklch colour, the chroma pulled in until it fits the screen. */
function okLinear(L, C, h) {
  for (let k = 0; k < 14; k++) {
    const c = C * (1 - k / 14); const rgb = fromOk(L, c * Math.cos(h), c * Math.sin(h));
    if (rgb.every((v) => v >= -0.002 && v <= 1.002)) return rgb.map((v) => clamp(v, 0, 1));
  }
  const v = lin(clamp(L, 0, 1)); return [v, v, v];
}
const toCss = (rgb) => `rgb(${rgb.map((v) => Math.round(enc(v) * 255)).join(' ')})`;
const luma = (rgb) => 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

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
  let o = { stand: 46, sway: 62, ...options };
  const img = root.querySelector('img[data-image="image"]');
  const titleEl = root.querySelector('[data-text="title"]');
  const copy = root.querySelector('.mt-in-the-picture__copy');
  const flat = root.querySelector('.mt-in-the-picture__flat');
  const calmMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (t, type, fn, opt) => t && t.addEventListener(type, fn, { signal: off.signal, ...opt });
  const canvas = document.createElement('canvas');
  canvas.className = 'mt-in-the-picture__glass'; canvas.setAttribute('aria-hidden', 'true');
  flat.after(canvas);

  let W = 0; let H = 0; let dpr = 1; let cw = 0; let ch = 0;
  let gl = null; let prog = null; let picTex = null; let depthTex = null; let plateTex = null; let textTex = null; let lightTex = null; let avgLight = [0.1, 0.1, 0.1];
  const U = {};
  let disposed = false; let seen = true; let frame = 0; let last = 0; let ready = false; let entered = false;
  let picReady = false; let depthFor = ''; let depthImg = null; let plateFor = ''; let plateJob = 0;
  const depth = { on: false, ground: 0, scale: 1, data: null, w: 0, h: 0, plate: null, pw: 0, ph: 0 };
  let geo = null; let tex = null; let ana = null; let look = null; let fade = 0; let fadeAim = 0;
  const eye = { x: 0, y: 0, vx: 0, vy: 0 }; const aim = { x: 0, y: 0 };

  // ---------- reading the page ----------
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  function parseColour(css) {
    if (!css) return null;
    probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = css; probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data; return d[3] < 8 ? null : [d[0] / 255, d[1] / 255, d[2] / 255];
  }
  const slug = () => { const m = (img?.currentSrc || img?.getAttribute('src') || '').match(/\/assets\/pictures\/([\w-]+?)(?:-800)?\.webp/); return m ? m[1] : ''; };
  const set = () => SETS[slug()] || { fx: 0.5, fy: 0.5, hy: 0.3, side: 'left' };

  // ---------- geometry ----------
  function strength() { return (clamp(o.sway, 0, 100) / 100) * 0.06 * Math.min(W, H) * (calmMotion.matches ? 0.4 : 1); }
  function layout() {
    const S = strength(); const m = S * REACH + 2; const st = set();
    const iw = img?.naturalWidth || 4; const ih = img?.naturalHeight || 3;
    const aw = W + 2 * m; const ah = H + 2 * m; const sc = Math.max(aw / iw, ah / ih); const dw = iw * sc; const dh = ih * sc;
    geo = { S, rect: [-m + (aw - dw) * st.fx, -m + (ah - dh) * st.fy, dw, dh] };
    root.style.setProperty('--focus-x', `${(st.fx * 100).toFixed(0)}%`); root.style.setProperty('--focus-y', `${(st.fy * 100).toFixed(0)}%`);
  }
  function size() {
    W = Math.round(root.offsetWidth); H = Math.round(root.offsetHeight);
    if (W < 2 || H < 2) return false;
    dpr = clamp(window.devicePixelRatio || 1, 1, 2); dpr = Math.min(dpr, Math.sqrt(3.2e6 / (W * H)));
    cw = Math.max(1, Math.round(W * dpr)); ch = Math.max(1, Math.round(H * dpr));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    layout(); return true;
  }

  // ---------- the words: one flat plane, drawn at high resolution ----------
  function wordsStyle() {
    const cs = getComputedStyle(titleEl);
    const family = cs.fontFamily || '"BBH Bartle", sans-serif'; const weight = cs.fontWeight || '400';
    const ls = parseFloat(cs.letterSpacing); const cased = cs.textTransform;
    return { family, weight, ls: Number.isFinite(ls) ? ls / 100 : 0, cased };
  }
  /** Chooses the line breaks and the biggest size that fits the box; returns what is needed to draw it. */
  function setWords() {
    const raw = (titleEl.textContent || '').replace(/\s+/g, ' ').trim();
    if (!raw || !W) return null;
    const st = wordsStyle(); const text = st.cased === 'uppercase' ? raw.toUpperCase() : st.cased === 'lowercase' ? raw.toLowerCase() : raw;
    const words = text.split(' ');
    const c = document.createElement('canvas').getContext('2d');
    const font = (px) => `${st.weight} ${px}px ${st.family}`;
    c.font = font(100); if ('letterSpacing' in c) c.letterSpacing = `${st.ls * 100}px`;
    const wid = (s) => c.measureText(s).width;
    const pad = Math.max(20, 0.044 * W); const stt = set(); const maxW = Math.min(W - 2 * pad, (stt.wmax || 1) * W); const maxH = H * 0.5;
    const hm = c.measureText('Hxg'); const asc = c.measureText('H').actualBoundingBoxAscent; const dsc = Math.max(hm.actualBoundingBoxDescent, 0);
    let best = null;
    for (let n = 1; n <= Math.min(words.length, 4); n++) {
      // balanced split into n lines: dynamic programming on the widest line
      const memo = new Map();
      const solve = (i, k) => {
        if (k === 1) return { w: wid(words.slice(i).join(' ')), cut: [] };
        const key = `${i}-${k}`; if (memo.has(key)) return memo.get(key);
        let bestS = null;
        for (let j = i + 1; j <= words.length - (k - 1); j++) {
          const first = wid(words.slice(i, j).join(' ')); const rest = solve(j, k - 1); const w = Math.max(first, rest.w);
          if (!bestS || w < bestS.w) bestS = { w, cut: [j, ...rest.cut] };
        }
        memo.set(key, bestS); return bestS;
      };
      const sol = solve(0, n); if (!sol) continue;
      const pitch = 1.0 * asc * 1.18; const blockH = asc + (n - 1) * pitch + dsc;
      const size = Math.min(maxW / sol.w, maxH / blockH) * 100;
      if (!best || size > best.size) best = { n, size, cut: sol.cut };
    }
    const lines = []; let from = 0; for (const j of [...best.cut, words.length]) { lines.push(words.slice(from, j).join(' ')); from = j; }
    const size = Math.min(best.size, 0.34 * H * 1.35, 520);
    const k = size / 100; const pitch = asc * k * 1.18; const bh = asc * k + (lines.length - 1) * pitch + dsc * k + size * 0.06;
    c.font = font(size); if ('letterSpacing' in c) c.letterSpacing = `${st.ls * size}px`;
    const widths = lines.map((l) => c.measureText(l).width - st.ls * size); const bw = Math.max(...widths);
    const hy = set().hy;
    const x0 = stt.xs !== undefined ? stt.xs * W : pad; const y0 = H > W * 1.05 ? 0.06 * H : clamp(hy * H - bh / 2, 0.05 * H, H - bh - 0.1 * H);
    const reach = strength() * 1.1 + 6;
    const cuts = lines.map((l) => { const a = [0]; for (let i = 1; i <= l.length; i++) a.push(c.measureText(l.slice(0, i)).width); return a; });
    return { lines, widths, cuts, font: font(size), size, ls: st.ls * size, asc: asc * k, pitch, rect: [x0 - reach, y0 - reach, bw + 2 * reach, bh + 2 * reach], x0, y0, bw, bh, reach };
  }
  function paintWords(ctx, w, scale) {
    ctx.save(); ctx.scale(scale, scale);
    ctx.font = w.font; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#fff'; ctx.textAlign = 'left';
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${w.ls}px`;
    w.lines.forEach((l, i) => ctx.fillText(l, w.x0 - w.rect[0], w.y0 + w.size * 0.03 - w.rect[1] + w.asc + i * w.pitch));
    ctx.restore();
  }

  // ---------- depth, plate, reading the picture ----------
  function hObj(u, v) {
    if (!depth.data) return 0;
    const x = clamp(Math.round(u * depth.w - 0.5), 0, depth.w - 1); const y = clamp(Math.round(v * depth.h - 0.5), 0, depth.h - 1);
    return clamp((depth.data[y * depth.w + x] / 255 - depth.ground) * depth.scale, 0, 1);
  }
  function hWallAt(u, v) {
    if (!depth.plate) return 0;
    const x = clamp(Math.round(u * depth.pw - 0.5), 0, depth.pw - 1); const y = clamp(Math.round(v * depth.ph - 0.5), 0, depth.ph - 1);
    return clamp((depth.plate[y * depth.pw + x] / 255 - depth.ground) * depth.scale, 0, 1);
  }
  /** What something nearer hides, for a given stand (0 to 1), looking straight on: the share of all the letters, and of the worst single letter. */
  function hiddenAt(s) {
    if (!tex || !depth.on || !depth.plate || !tex.samples) return { all: 0, worst: 0 };
    const [rx, ry, rw, rh] = geo.rect; const sm = tex.samples; let hid = 0; const per = new Map();
    for (let i = 0; i < sm.length; i += 3) {
      const u = (sm[i] - rx) / rw; const v = (sm[i + 1] - ry) / rh;
      const hw = hWallAt(u, v); const ht = hw + WALL_GAP + (HT_TOP - hw - WALL_GAP) * s;
      const hit = hObj(u, v) > ht; if (hit) hid++;
      const e = per.get(sm[i + 2]) || [0, 0]; e[0]++; if (hit) e[1]++; per.set(sm[i + 2], e);
    }
    let worst = 0; for (const [n, h] of per.values()) if (n >= 12) worst = Math.max(worst, h / n);
    return { all: hid / Math.max(1, sm.length / 3), worst };
  }
  const tooHidden = (s) => hiddenAt(s).all > MAX_HIDDEN;
  function calibrate() {
    if (!tex || !geo) return;
    const user = clamp(o.stand, 0, 100) / 100;
    let s = user;
    if (depth.on && depth.plate && tex.samples) {
      // Only if a picture would hide more than a quarter of the letters' area, the words come forward.
      if (tooHidden(s)) { let lo = s; let hi = 1; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (tooHidden(m)) lo = m; else hi = m; } s = hi; }
      const hu = hiddenAt(user); root.dataset.asked = `${hu.all.toFixed(3)} ${hu.worst.toFixed(3)}`;
      root.dataset.hidden = hiddenAt(s).all.toFixed(3); root.dataset.worst = hiddenAt(s).worst.toFixed(3);
    } else root.dataset.hidden = '0.000';
    let wallH = 0.1;
    if (depth.on && depth.plate && tex.samples) {
      const [rx, ry, rw, rh] = geo.rect; const v = []; const sm = tex.samples;
      for (let i = 0; i < sm.length; i += 12) v.push(hWallAt((sm[i] - rx) / rw, (sm[i + 1] - ry) / rh));
      v.sort((p, q) => p - q); wallH = v.length ? v[Math.floor(v.length * 0.5)] : 0.1;
    }
    look = { stand: s, wallH, zt: depth.on ? 1 - (wallH + WALL_GAP + (HT_TOP - wallH - WALL_GAP) * Math.min(s, 0.85)) : 0.45, zf: depth.on ? clamp(1 - wallH, 0.2, 1) : 0.85 };
    look.zt = clamp(look.zt, 0.05, look.zf);
  }

  /** What the photograph is like under the words and under the copy: its light, its main colour, the ink that reads on it. */
  function analyse() {
    ana = null;
    if (!img || !img.complete || !img.naturalWidth || !geo) return;
    try {
      const tw = 96; const th = Math.max(8, Math.round((tw * img.naturalHeight) / img.naturalWidth));
      const c = document.createElement('canvas'); c.width = tw; c.height = th; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(img, 0, 0, tw, th); const px = x.getImageData(0, 0, tw, th).data;
      const [rx, ry, rw, rh] = geo.rect;
      const region = (r, onlyWall) => {
        const out = []; const u0 = (r[0] - rx) / rw; const v0 = (r[1] - ry) / rh; const u1 = (r[0] + r[2] - rx) / rw; const v1 = (r[1] + r[3] - ry) / rh;
        for (let j = clamp(Math.floor(v0 * th), 0, th - 1); j <= clamp(Math.ceil(v1 * th), 0, th - 1); j++) for (let i = clamp(Math.floor(u0 * tw), 0, tw - 1); i <= clamp(Math.ceil(u1 * tw), 0, tw - 1); i++) {
          const k = (j * tw + i) * 4; const rgb = [lin(px[k] / 255), lin(px[k + 1] / 255), lin(px[k + 2] / 255)];
          if (onlyWall && depth.on && depth.plate) { const u = (i + 0.5) / tw; const v = (j + 0.5) / th; if (hObj(u, v) > hWallAt(u, v) + 0.1) continue; }
          out.push({ rgb, y: luma(rgb) });
        }
        return out.length ? out : [{ rgb: [0.2, 0.2, 0.2], y: 0.2 }];
      };
      // The main colour of the whole picture: the most chromatic pixels, averaged.
      const pal = []; for (let i = 0; i < tw * th; i++) { const k = i * 4; const ok = toOk(px[k] / 255, px[k + 1] / 255, px[k + 2] / 255); const cc = Math.hypot(ok[1], ok[2]); if (ok[0] > 0.2 && ok[0] < 0.9) pal.push({ cc, a: ok[1], b: ok[2], l: ok[0], rgb: [px[k] / 255, px[k + 1] / 255, px[k + 2] / 255] }); }
      pal.sort((p, q) => q.cc - p.cc); const top = pal.slice(0, Math.max(4, Math.round(pal.length * 0.04)));
      const avg = (f) => top.reduce((s, p) => s + f(p), 0) / Math.max(1, top.length);
      const hue = top.length ? Math.atan2(avg((p) => p.b), avg((p) => p.a)) : 0.7; const chroma = top.length ? Math.hypot(avg((p) => p.a), avg((p) => p.b)) : 0;
      const accent = top.length ? [avg((p) => p.rgb[0]), avg((p) => p.rgb[1]), avg((p) => p.rgb[2])] : [0.9, 0.35, 0.1];
      ana = { region, hue, chroma, accent, th, tw };
      if (gl) {
        // two steps down, so every texel is an honest average: 40 texels across the whole picture
        const a = document.createElement('canvas'); a.width = 160; a.height = Math.max(8, Math.round((160 * img.naturalHeight) / img.naturalWidth));
        const ax = a.getContext('2d'); ax.imageSmoothingQuality = 'high'; ax.drawImage(img, 0, 0, a.width, a.height);
        const b = document.createElement('canvas'); b.width = 40; b.height = Math.max(6, Math.round(a.height / 4));
        const bx = b.getContext('2d', { willReadFrequently: true }); bx.imageSmoothingQuality = 'high'; bx.drawImage(a, 0, 0, b.width, b.height);
        const bd = bx.getImageData(0, 0, b.width, b.height).data; const m = [0, 0, 0];
        for (let i = 0; i < b.width * b.height; i++) for (let k = 0; k < 3; k++) m[k] += lin(bd[i * 4 + k] / 255);
        avgLight = m.map((v) => v / (b.width * b.height));
        gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, lightTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, b); params(false);
      }
    } catch { ana = null; }
  }
  const dyed = (L, C) => okLinear(L, C, look && ana ? ana.hue : 0.7);
  function chooseInk() {
    if (!ana || !tex) { root.style.removeProperty('--copy-ink'); return; }
    const wallR = ana.region([tex.w.x0, tex.w.y0, tex.w.bw, tex.w.bh], false);
    const wy = wallR.reduce((a, p) => a + p.y, 0) / wallR.length;
    // The words lie in the picture's light: the shader scales the ink by .86 to 1.06, so the contrast is worked out for the worst of it.
    let dark = dyed(0.2, Math.min(ana.chroma * 0.9, 0.075)); let light = dyed(0.95, Math.min(ana.chroma * 0.3, 0.03));
    for (let L = 0.2; L > 0.02 && ratio(luma(dark) * 1.06, wy) < 5; L -= 0.02) dark = dyed(L, Math.min(ana.chroma * 0.9, 0.075) * (L / 0.2));
    for (let L = 0.95; L < 1.0 && ratio(luma(light) * 0.86, wy) < 5; L += 0.01) light = dyed(L, Math.min(ana.chroma * 0.3, 0.03) * (1 - (L - 0.95) * 12));
    const headDark = ratio(luma(dark) * 1.06, wy) > ratio(luma(light) * 0.86, wy);
    tex.ink = headDark ? dark : light; tex.wallY = Math.max(wy, 1e-3);
    root.dataset.contrast = (headDark ? ratio(luma(dark) * 1.06, wy) : ratio(luma(light) * 0.86, wy)).toFixed(1);
    // copy
    const side = set().side; root.dataset.side = side;
    const cw2 = copy.offsetWidth; const chh = copy.offsetHeight; const pad = Math.max(20, 0.044 * W);
    const cr = [side === 'right' ? W - pad - cw2 : pad, H - pad - chh, cw2, chh];
    const near = [cr[0] - 24, cr[1] - 24, cr[2] + 48, cr[3] + 48];
    const reg = ana.region(near, false); const ys = reg.map((p) => p.y).sort((a, b) => a - b);
    const mean = ys.reduce((s, y) => s + y, 0) / ys.length; const meanRgb = [0, 1, 2].map((k) => reg.reduce((s, p) => s + p.rgb[k], 0) / reg.length);
    const darkC = dyed(0.17, Math.min(ana.chroma * 0.6, 0.05)); const lightC = dyed(0.96, Math.min(ana.chroma * 0.18, 0.02));
    const copyDark = ratio(luma(darkC), mean) > ratio(luma(lightC), mean);
    const ink = copyDark ? darkC : lightC; const iy = luma(ink);
    const worst = copyDark ? ys[Math.floor(ys.length * 0.1)] : ys[Math.floor(ys.length * 0.9)];
    const need = 7; let cs = 0;
    if (copyDark) { const target = need * (iy + 0.05) - 0.05; if (worst < target) cs = (target - worst) / Math.max(1e-3, mean - worst); } else { const target = (iy + 0.05) / need - 0.05; if (worst > target) cs = (worst - target) / Math.max(1e-3, worst - mean); }
    tex.calm = { rect: near, s: clamp(cs, 0, 0.9), rgb: meanRgb };
    root.style.setProperty('--copy-ink', toCss(ink));
    // the button: the page's accent, else the picture's own; if it would vanish against the picture beside it, the copy colour
    const pageAcc = parseColour(getComputedStyle(root).getPropertyValue('--accent').trim() || '');
    let btn = pageAcc ? pageAcc.map(lin) : ana.accent.map(lin);
    if (ratio(luma(btn), mean) < 2.6) btn = ink;
    const onBtn = ratio(luma(btn), 0.012) > ratio(luma(btn), 0.9) ? [0.004, 0.003, 0.002] : [0.95, 0.92, 0.86];
    root.style.setProperty('--btn', toCss(btn)); root.style.setProperty('--on-btn', toCss(onBtn));
    root.style.setProperty('--ink-hand', toCss(tex.ink));
  }

  // ---------- GL ----------
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
  function setupGl() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    if (!gl) return false;
    const vs = compile(gl.VERTEX_SHADER, VERT); const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { gl = null; return false; }
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    for (const n of ['uPic', 'uDepth', 'uPlate', 'uText', 'uLight', 'uAvg', 'uRes', 'uE', 'uRect', 'uTRect', 'uCalm', 'uDpr', 'uS', 'uHas', 'uGround', 'uScale', 'uZf', 'uZt', 'uLod', 'uStand', 'uFade', 'uLum', 'uCalmS', 'uShadeR', 'uOn', 'uInk', 'uCalmCol']) U[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(U.uPic, 0); gl.uniform1i(U.uDepth, 1); gl.uniform1i(U.uPlate, 2); gl.uniform1i(U.uText, 3); gl.uniform1i(U.uLight, 4);
    picTex = gl.createTexture(); depthTex = gl.createTexture(); plateTex = gl.createTexture(); textTex = gl.createTexture(); lightTex = gl.createTexture();
    for (const [unit, t] of [[0, picTex], [1, depthTex], [2, plateTex], [3, textTex], [4, lightTex]]) {
      gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([23, 19, 15, 0]));
    }
    return true;
  }
  function params(mip) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  function uploadPicture() {
    picReady = false;
    if (!gl || !img || !img.complete || !img.naturalWidth) return;
    try {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, picTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D); params(true); picReady = true;
    } catch { picReady = false; }
  }
  function uploadWords() {
    if (!gl || !tex) return;
    const w = tex.w; const td = clamp(Math.min(3, 4096 / w.rect[2], 4096 / w.rect[3]), 1, 3);
    const c = document.createElement('canvas'); c.width = Math.ceil(w.rect[2] * td); c.height = Math.ceil(w.rect[3] * td);
    const x = c.getContext('2d'); paintWords(x, w, td);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, textTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); params(true);
    // a coarse copy of the letters, to count what the picture hides
    const sc = 0.5; const s = document.createElement('canvas'); s.width = Math.ceil(w.rect[2] * sc); s.height = Math.ceil(w.rect[3] * sc);
    const sx = s.getContext('2d', { willReadFrequently: true }); paintWords(sx, w, sc);
    const d = sx.getImageData(0, 0, s.width, s.height).data; const pts = [];
    for (let j = 0; j < s.height; j += 2) for (let i = 0; i < s.width; i += 2) if (d[(j * s.width + i) * 4 + 3] > 128) {
      const px = w.rect[0] + (i + 0.5) / sc; const py = w.rect[1] + (j + 0.5) / sc;
      const base0 = w.y0 + w.size * 0.03 + w.asc; const ln = clamp(Math.floor((py - (base0 - w.asc * 1.1)) / w.pitch), 0, w.lines.length - 1);
      const cut = w.cuts[ln]; let k = 0; while (k < cut.length - 2 && cut[k + 1] <= px - w.x0) k++;
      pts.push(px, py, ln * 1000 + k);
    }
    tex.samples = pts;
  }
  function rebuildWords() {
    tex = null; if (!W) return;
    const w = setWords(); if (!w) { draw(); return; }
    tex = { w, samples: null, ink: [0.9, 0.9, 0.9], wallY: 0.2, calm: null };
    uploadWords(); analyse(); chooseInk(); calibrate();
  }

  function loadDepth() {
    if (!img) return;
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (src === depthFor) return;
    depthFor = src; depth.on = false; depth.data = null; depth.plate = null; plateFor = ''; depthImg = null; cancelAnimationFrame(plateJob);
    const m = src.match(/^(.*\/assets\/pictures\/[\w-]+?)(-800)?\.webp(\?.*)?$/);
    if (!m) { afterPicture(); return; }
    const d = new Image(); d.crossOrigin = 'anonymous'; depthImg = d;
    d.onload = () => {
      if (depthImg !== d || disposed || !gl || gl.isContextLost()) return;
      try {
        const w = 384; const h = Math.max(8, Math.round((w * d.naturalHeight) / d.naturalWidth));
        const c = document.createElement('canvas'); c.width = w; c.height = h; const cx = c.getContext('2d', { willReadFrequently: true });
        cx.drawImage(d, 0, 0, w, h); const px = cx.getImageData(0, 0, w, h).data; const r = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) r[i] = px[i * 4];
        const v = Array.from(r).sort((a, b) => a - b);
        depth.ground = v[Math.floor(v.length * 0.06)] / 255; depth.scale = 1 / Math.max(0.08, v[Math.floor(v.length * 0.985)] / 255 - depth.ground);
        depth.data = r; depth.w = w; depth.h = h;
        const sm = document.createElement('canvas'); sm.width = d.naturalWidth; sm.height = d.naturalHeight;
        const sx = sm.getContext('2d'); if (BLURS) sx.filter = 'blur(1.1px)'; sx.drawImage(d, 0, 0); if (!BLURS) soften(sm, 1.1);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, depthTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sm); gl.generateMipmap(gl.TEXTURE_2D); params(true);
        depth.on = true; buildPlate();
      } catch { depth.on = false; afterPicture(); }
    };
    d.onerror = () => { depth.on = false; afterPicture(); };
    d.src = `${m[1]}-depth.webp`;
  }
  /** The ground behind the near things, filled in beforehand (colour and distance), so that moving the camera never shows a hole. Worked out in slices. */
  function buildPlate() {
    if (!gl || !depth.on || !depthImg || !img || !img.complete || !img.naturalWidth) { afterPicture(); return; }
    const stamp = depthFor;
    const w = 360; const h = Math.max(8, Math.round((w * img.naturalHeight) / img.naturalWidth)); const R = 18; const n = w * h;
    const cx = document.createElement('canvas'); cx.width = w; cx.height = h; const x1 = cx.getContext('2d', { willReadFrequently: true });
    x1.drawImage(img, 0, 0, w, h); const col = x1.getImageData(0, 0, w, h).data;
    x1.clearRect(0, 0, w, h); x1.drawImage(depthImg, 0, 0, w, h); const dd = x1.getImageData(0, 0, w, h).data;
    const hr = new Uint8Array(n); for (let i = 0; i < n; i++) hr[i] = dd[i * 4];
    const row = new Int32Array(n); const out = new Uint8Array(n * 4); const tmp = new Float32Array(n * 3);
    function* job() {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) { let best = y * w + x; let bs = 1e9; for (let k = -R; k <= R; k++) { const xx = x + k; if (xx < 0 || xx >= w) continue; const i = y * w + xx; const sc = hr[i] + 0.35 * Math.abs(k); if (sc < bs) { bs = sc; best = i; } } row[y * w + x] = best; }
        if (y % 8 === 7) yield;
      }
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let best = y * w + x; let bs = 1e9;
          for (let k = -R; k <= R; k++) { const yy = y + k; if (yy < 0 || yy >= h) continue; const i = row[yy * w + x]; const sc = hr[i] + 0.35 * Math.abs(k); if (sc < bs) { bs = sc; best = i; } }
          const o4 = (y * w + x) * 4; out[o4] = col[best * 4]; out[o4 + 1] = col[best * 4 + 1]; out[o4 + 2] = col[best * 4 + 2]; out[o4 + 3] = hr[best];
        }
        if (y % 8 === 7) yield;
      }
      for (let pass = 0; pass < 3; pass++) {
        for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let s = 0; let cnt = 0; for (let k = -5; k <= 5; k++) { const xx = x + k; if (xx < 0 || xx >= w) continue; s += out[(y * w + xx) * 4 + c]; cnt++; } tmp[(y * w + x) * 3 + c] = s / cnt; } if (y % 12 === 11) yield; }
        for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) { let s = 0; let cnt = 0; for (let k = -5; k <= 5; k++) { const yy = y + k; if (yy < 0 || yy >= h) continue; s += tmp[(yy * w + x) * 3 + c]; cnt++; } out[(y * w + x) * 4 + c] = Math.round(s / cnt); } if (y % 12 === 11) yield; }
      }
    }
    const it = job();
    const step = () => {
      if (disposed || stamp !== depthFor) return;
      const t0 = performance.now(); let done = false;
      while (performance.now() - t0 < 5) { if (it.next().done) { done = true; break; } }
      if (!done) { plateJob = requestAnimationFrame(step); return; }
      if (!gl || gl.isContextLost()) return;
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, plateTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, out); params(false);
      depth.plate = new Uint8Array(n); for (let i = 0; i < n; i++) depth.plate[i] = out[i * 4 + 3]; depth.pw = w; depth.ph = h; plateFor = stamp;
      afterPicture();
    };
    plateJob = requestAnimationFrame(step);
  }
  /** Everything that needs the picture, its depth and the size is known: work out the words, the ink, the calm place, and show them. */
  function afterPicture() {
    if (disposed || !W) return;
    layout(); rebuildWords();
    root.dataset.gl = gl ? 'on' : 'off';
    if (!entered) { entered = true; begin(); } else { draw(); }
  }
  function begin() {
    root.dataset.in = '1';
    if (calmMotion.matches) { fade = fadeAim = 1; eye.x = aim.x; eye.y = aim.y; draw(); return; }
    eye.x = -0.8; eye.y = 0.3; eye.vx = eye.vy = 0; fade = 0; fadeAim = 1; run();
  }

  // ---------- drawing ----------
  function draw() {
    if (!ready || !geo || !gl || gl.isContextLost()) return;
    const hasDepth = depth.on && picReady && plateFor === depthFor && depth.plate;
    const lod = Math.max(0, Math.log2(Math.max(1, (img.naturalWidth || 1) / (geo.rect[2] * dpr))));
    const w = tex?.w; const lk = look || { stand: 0.4, zt: 0.45, zf: 0.85, wallH: 0.1 };
    gl.viewport(0, 0, cw, ch); gl.useProgram(prog);
    gl.uniform2f(U.uRes, cw, ch); gl.uniform2f(U.uE, eye.x, eye.y);
    gl.uniform4f(U.uRect, geo.rect[0], geo.rect[1], geo.rect[2], geo.rect[3]);
    gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uS, geo.S); gl.uniform1f(U.uHas, hasDepth ? 1 : 0); gl.uniform1f(U.uGround, depth.ground); gl.uniform1f(U.uScale, depth.scale);
    gl.uniform1f(U.uZf, hasDepth ? lk.zf : 0.85); gl.uniform1f(U.uZt, hasDepth ? lk.zt : 0.45); gl.uniform1f(U.uLod, lod); gl.uniform1f(U.uStand, lk.stand);
    gl.uniform1f(U.uFade, fade); gl.uniform1f(U.uOn, w && picReady ? 1 : 0); gl.uniform1f(U.uShadeR, 0.022 * W); gl.uniform3f(U.uAvg, avgLight[0], avgLight[1], avgLight[2]);
    if (w) { gl.uniform4f(U.uTRect, w.rect[0], w.rect[1], w.rect[2], w.rect[3]); gl.uniform3f(U.uInk, tex.ink[0], tex.ink[1], tex.ink[2]); gl.uniform1f(U.uLum, tex.wallY); }
    const cm = tex?.calm;
    if (cm) { gl.uniform4f(U.uCalm, cm.rect[0], cm.rect[1], cm.rect[0] + cm.rect[2], cm.rect[1] + cm.rect[3]); gl.uniform1f(U.uCalmS, cm.s * Math.min(1, fade * 1.4)); gl.uniform3f(U.uCalmCol, cm.rgb[0], cm.rgb[1], cm.rgb[2]); } else gl.uniform1f(U.uCalmS, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---------- moving: the camera is a spring, so it has weight and settles once ----------
  function advance(t) {
    const dt = Math.min(0.032, Math.max(0, t - last) / 1000 || 0.016); last = t;
    let busy = false;
    for (const k of ['x', 'y']) {
      const kk = 38; const cc = 2 * Math.sqrt(kk) * 0.7;
      eye['v' + k] += ((aim[k] - eye[k]) * kk - eye['v' + k] * cc) * dt; eye[k] += eye['v' + k] * dt;
      if (Math.abs(aim[k] - eye[k]) > 0.0007 || Math.abs(eye['v' + k]) > 0.004) busy = true; else { eye[k] = aim[k]; eye['v' + k] = 0; }
    }
    if (fade !== fadeAim) { fade = fadeAim > fade ? Math.min(fadeAim, fade + dt / 0.9) : Math.max(fadeAim, fade - dt / 0.3); if (fade !== fadeAim) busy = true; }
    draw();
    frame = busy && seen && !disposed ? requestAnimationFrame(advance) : 0;
  }
  function run() {
    if (!ready) return;
    if (calmMotion.matches) { eye.x = aim.x; eye.y = aim.y; fade = fadeAim; draw(); return; }
    if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(advance); }
  }
  on(root, 'pointermove', (e) => {
    const r = root.getBoundingClientRect();
    aim.x = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); aim.y = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1);
    run();
  });
  on(root, 'pointerleave', () => { aim.x = 0; aim.y = 0; run(); });
  on(img, 'load', () => { stillPicture(); if (gl) { uploadPicture(); depthFor = ''; loadDepth(); } else afterPicture(); });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); });
  sight.observe(root);
  function stillPicture() {
    const src = img.currentSrc || img.getAttribute('src') || '';
    flat.style.setProperty('--still', src ? `url("${src.replace(/"/g, '%22')}")` : 'none');
  }

  // ---------- starting, resizing, changing ----------
  let resizing = 0;
  const ro = new ResizeObserver(() => {
    cancelAnimationFrame(resizing);
    resizing = requestAnimationFrame(() => {
      if (Math.round(root.offsetWidth) === W && Math.round(root.offsetHeight) === H) return;
      if (!size()) return;
      if (ready) { if (picReady || !gl) afterPicture(); }
    });
  });
  ro.observe(root);
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); });
  on(canvas, 'webglcontextrestored', () => { depthFor = ''; if (setupGl()) { uploadPicture(); loadDepth(); } });
  if (!setupGl()) gl = null;
  root.dataset.gl = gl ? 'wait' : 'off';
  stillPicture();
  size();
  ready = true;
  // the words are drawn, so they are drawn again when their typeface arrives after the first picture
  let faced = '';
  function face() {
    const st = wordsStyle(); const spec = `${st.weight} 100px ${st.family}`; const words = titleEl.textContent || 'A';
    if (!document.fonts?.load || spec === faced) return;
    faced = spec; if (document.fonts.check(spec, words)) return;
    document.fonts.load(spec, words).then((f) => { if (!f.length || disposed || !W) return; if (gl) { if (picReady) { rebuildWords(); draw(); } } else if (img?.complete && img.naturalWidth) afterPicture(); }, () => {});
  }
  face();
  if (gl) {
    if (img.complete && img.naturalWidth) { uploadPicture(); loadDepth(); }
  } else if (img.complete && img.naturalWidth) afterPicture();

  return {
    update(next) {
      o = { ...o, ...next };
      if (!size()) return;
      layout();
      if (gl && picReady) { rebuildWords(); draw(); } else if (!gl) afterPicture();
      face();
    },
    replay() {
      if (calmMotion.matches) { draw(); return; }
      eye.x = -0.8; eye.y = 0.3; eye.vx = eye.vy = 0; aim.x = 0; aim.y = 0; fade = 0; fadeAim = 1; run();
    },
    destroy() {
      disposed = true; off.abort(); cancelAnimationFrame(frame); cancelAnimationFrame(resizing); cancelAnimationFrame(plateJob); ro.disconnect(); sight.disconnect();
      if (gl) { try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* already gone */ } }
      canvas.remove();
      for (const k of ['--focus-x', '--focus-y', '--copy-ink', '--btn', '--on-btn', '--ink-hand']) root.style.removeProperty(k);
      flat.style.removeProperty('--still');
      delete root.dataset.in; delete root.dataset.side; delete root.dataset.hidden; delete root.dataset.worst; delete root.dataset.contrast; root.dataset.gl = 'off';
    },
  };
}
