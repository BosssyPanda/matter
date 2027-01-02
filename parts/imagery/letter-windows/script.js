// A board with a word cut through it, and one picture behind. Everything you see is worked out per pixel:
// the letters become a distance field, a line of sight is walked through the board, and whatever it meets
// (a cut wall, or the picture) is lit by one lamp at the top left.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const GAP_REST = 40;      // px between the back of the board and the picture
const GAP_FAR = 150;      // the same, with the picture pulled back
const ZOOM = 1.18;        // the picture is shown a little larger than it needs to be, so the focus can move it in both directions
const RELIEF = 34;        // how far the things in the picture stand out of it, px (a picture with a depth map)
const REACH = 150;        // how far the picture may slide against the board, px (also the picture's spare margin)
const REST = { x: -0.62, y: -0.55 };

const VERT = `#version 300 es
void main() { vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uSdf, uPic, uDepth;
uniform vec2 uRes, uSize, uSdfSize, uEye;
uniform float uDpr, uT, uGap, uHeight, uVmax, uPull, uLod, uFlip, uRelief, uGround, uHScale;
uniform vec3 uBoard, uEdge;
uniform vec4 uRect;
out vec4 outColour;

// One lamp, top left. y points down, z points at the viewer.
const vec3 L = vec3(-.33, -.42, .845);
const float PLY = 5.4;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Distance to the nearest cut edge in px, positive inside a letter.
float sdf(vec2 p) { return textureLod(uSdf, p / uSdfSize, 0.).r; }
vec2 grad(vec2 p) {
  const float e = 1.3;
  vec2 g = vec2(sdf(p + vec2(e, 0.)) - sdf(p - vec2(e, 0.)), sdf(p + vec2(0., e)) - sdf(p - vec2(0., e)));
  return g / (length(g) + 1e-5);
}

// How much of the lamp reaches a point inside the board's cut. The line to the lamp is walked through the slab;
// the further it travels, the wider the penumbra.
float lampVis(vec3 p, float jit) {
  float sTop = p.z / L.z, sBot = max(0., (p.z - uT) / L.z), vis = 1.;
  for (int i = 0; i < 14; i++) {
    float s = mix(sBot, sTop, (float(i) + jit) / 14.);
    float w = .7 + .085 * s;
    vis = min(vis, smoothstep(-w, w, sdf(p.xy + L.xy * s)));
  }
  return vis;
}

// Paint over plywood: every layer of the cut edge is a hair different, with a faint seam between layers.
float plyTone(float z) {
  float k = z / PLY, id = floor(k), f = fract(k);
  float edge = min(f, 1. - f) * PLY;
  float px = 1. / uDpr;
  float seam = mix(.84, 1., smoothstep(.15 * px, 1.3 * px, edge));
  return (.95 + .09 * hash(vec2(id, 3.7))) * seam;
}

vec3 wallShade(vec2 pw, float z, vec2 g, float vis) {
  float lit = clamp(dot(g, L.xy) / .534, 0., 1.);
  vec3 toEye = normalize(vec3(uEye - pw, uHeight + z));
  float sheen = pow(clamp(dot(g, normalize(L + toEye).xy), 0., 1.), 30.) * .2 * vis;
  float deep = mix(1., .34, smoothstep(0., uT, z));
  float rim = 1. + .38 * exp(-z / 1.5);
  vec3 c = uEdge * plyTone(z) * (.25 * deep + .86 * lit * vis) * rim + vec3(1., .78, .7) * sheen * (1. - .6 * smoothstep(0., uT, z));
  return c * (.99 + .02 * vnoise(pw * .35));
}

// A picture with a depth map is a relief, not a flat print: walk the line of sight down through it until it meets the surface.
float surfaceAt(vec2 xy, float base) {
  vec2 uv = (xy - uRect.xy) / uRect.zw;
  uv.x = mix(uv.x, 1. - uv.x, uFlip);
  return base - uRelief * clamp((textureLod(uDepth, uv, 0.).r - uGround) * uHScale, 0., 1.);
}
float reliefHit(vec2 P, vec2 V, float base) {
  if (uRelief < .5) return base;
  float top = base - uRelief, lo = top, hi = base;
  for (int i = 0; i <= 14; i++) {
    float z = top + uRelief * float(i) / 14.;
    if (z >= surfaceAt(P + V * z, base)) { hi = z; break; }
    lo = z;
  }
  for (int j = 0; j < 5; j++) { float m = .5 * (lo + hi); if (m >= surfaceAt(P + V * m, base)) hi = m; else lo = m; }
  return hi;
}

vec3 pictureShade(vec2 q, float vis) {
  vec2 uv = (q - uRect.xy) / uRect.zw;
  uv.x = mix(uv.x, 1. - uv.x, uFlip);
  vec3 c = textureLod(uPic, uv, uLod + uPull * 1.1).rgb;
  float near = max(sdf(q), 0.);
  float ao = 1. - .55 * exp(-near / (8. + .1 * uGap)) * uT / (uT + uGap * 1.6);
  c = c * .97 + vec3(.003, .006, .007);
  c *= mix(vec3(.46, .33, .37), vec3(1.), vis) * ao;
  return c * (1. - .2 * uPull);
}

// One line of sight from the eye through this pixel: it meets a cut wall, or goes through to the picture.
vec3 holeColour(vec2 P, float jit) {
  float px = 1. / uDpr;
  vec2 V = (P - uEye) / uHeight;
  V *= min(1., uVmax / max(length(V), 1e-4));
  float vl = max(length(V), 1e-4), z = 0.;
  bool hit = false;
  for (int i = 0; i < 26; i++) {
    float d = sdf(P + V * z);
    if (d < .05) { hit = true; break; }
    z += d / vl;
    if (z >= uT) break;
  }
  if (!hit && z < uT) hit = true;
  float zr = hit ? uT + uGap : reliefHit(P, V, uT + uGap);
  vec2 q = P + V * zr;
  float wallW = 1., zw = z; vec2 pw = P + V * z;
  if (!hit) { pw = P + V * uT; zw = uT; wallW = 1. - smoothstep(0., px * 1.1, sdf(pw)); }
  vec2 g = wallW > 0. ? grad(pw) : vec2(0.);
  float vis = lampVis(wallW > .5 ? vec3(pw + g * 1.5, zw) : vec3(q, zr), jit);
  vec3 w = wallW > 0. ? wallShade(pw, zw, g, vis) : vec3(0.);
  vec3 p = wallW < 1. ? pictureShade(q, vis) : vec3(0.);
  return mix(p, w, wallW);
}

// The face of the board: roller paint, a rounded lip where it was cut, a few chips, four screws.
vec3 topColour(vec2 P, float d0) {
  vec2 a = P / uSize;
  float lampF = 1.09 - .2 * dot(a, vec2(.62, .78));
  float cloud = vnoise(P * .011) * .55 + vnoise(P * .029 + 9.) * .3 + vnoise(P * .07 + 3.) * .15;
  // Roller stipple and brush drag as a tiny relief, so the lamp rakes across it.
  vec2 e = vec2(.9, 0.);
  float h0 = vnoise(P * .8) * .6 + vnoise(P * 2.1 + 5.) * .4;
  float hx = vnoise((P + e.xy) * .8) * .6 + vnoise((P + e.xy) * 2.1 + 5.) * .4;
  float hy = vnoise((P + e.yx) * .8) * .6 + vnoise((P + e.yx) * 2.1 + 5.) * .4;
  vec3 rel = normalize(vec3(-(hx - h0) * .26, -(hy - h0) * .26, 1.));
  float v = 1. + .05 * (cloud - .5);
  vec3 c = uBoard * v * lampF * dot(rel, L) / L.z * vec3(1. + .025 * (cloud - .5), 1., 1. - .03 * (cloud - .5));
  vec3 toEye = normalize(vec3(uEye - P, uHeight));
  c += vec3(1., .86, .8) * pow(max(normalize(L + toEye).z, 0.), 14.) * .09 * (.6 + .4 * h0);
  float bw = 2.6;
  if (d0 > -bw - .6) {
    vec2 g = grad(P);
    float t = 1. - smoothstep(0., bw, -d0);
    vec3 n = normalize(vec3(g * t * 1.25, 1.));
    c *= dot(n, L) / L.z;
    c += vec3(.95, .8, .75) * pow(max(dot(n, normalize(L + vec3(0., 0., 1.))), 0.), 22.) * .11 * t;
  }
  float px = 1. / uDpr;
  for (int i = 0; i < 4; i++) {
    vec2 C = vec2((i & 1) == 0 ? 26. : uSize.x - 26., i < 2 ? 26. : uSize.y - 26.);
    float ang = i == 0 ? .34 : (i == 1 ? 1.92 : (i == 2 ? 2.75 : .98));
    vec2 r = P - C; float d = length(r), R = 10.;
    if (d > R + 8.) continue;
    c *= 1. - .45 * (1. - smoothstep(R - 3., R + 5., length(r - vec2(1.9, 2.6)))) * smoothstep(R - .6, R + .8, d);
    if (d < R + 2.6) {
      vec2 dir = r / max(d, 1e-3);
      float ring = smoothstep(R + 2.6, R + .4, d);
      vec3 rn = normalize(vec3(-dir * .85 * ring, 1.));
      c *= mix(1., dot(rn, L) / L.z, ring);
    }
    vec3 hn = normalize(vec3(r / R * .62, 1.));
    float hl = max(dot(hn, L), 0.) / L.z;
    vec3 steel = vec3(.62, .6, .6) * (.22 + .78 * hl) + vec3(1., .95, .92) * pow(max(dot(hn, normalize(L + vec3(0., 0., 1.))), 0.), 30.) * .55;
    float ca = cos(ang), sa = sin(ang);
    vec2 q = vec2(ca * r.x + sa * r.y, -sa * r.x + ca * r.y);
    // One straight slot; its far wall catches the lamp, its near wall is in shadow.
    float slot = (1. - smoothstep(1.15 - px * .5, 1.15 + px * .5, abs(q.y))) * (1. - smoothstep(R - 1.4, R - 1.4 + px, abs(q.x)));
    vec2 Lq = vec2(ca * L.x + sa * L.y, -sa * L.x + ca * L.y);
    float side = -q.y * sign(Lq.y) / 1.15;
    steel = mix(steel, vec3(.03, .022, .022) + vec3(.6, .32, .26) * smoothstep(.4, 1., side) * .4, slot);
    c = mix(c, steel * (.55 + .45 * smoothstep(R, R - 1.5, d)), 1. - smoothstep(R - .5 * px, R + .5 * px, d));
  }
  return c;
}

vec3 toSrgb(vec3 c) { c = clamp(c, 0., 1.); return mix(c * 12.92, 1.055 * pow(c, vec3(1. / 2.4)) - .055, step(.0031308, c)); }

void main() {
  vec2 P = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uDpr;
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  float px = 1. / uDpr, d0 = sdf(P);
  float cover = smoothstep(-.7 * px, .7 * px, -d0);
  vec3 top = cover > 0. ? topColour(P, d0) : vec3(0.);
  vec3 hole = cover < 1. ? holeColour(P, jit) : vec3(0.);
  vec3 col = toSrgb(mix(hole, top, cover));
  col += (hash(gl_FragCoord.xy + .5) - .5) * (2.2 / 255.);
  outColour = vec4(col, 1.);
}`;

// Distance transform (Felzenszwalb), after the one in TinySDF.
const INF = 1e20;
function edt1d(grid, offset, stride, length, f, v, z) {
  v[0] = 0; z[0] = -INF; z[1] = INF; f[0] = grid[offset];
  for (let q = 1, k = 0, s = 0; q < length; q++) {
    f[q] = grid[offset + q * stride];
    const q2 = q * q;
    do { const r = v[k]; s = (f[q] - f[r] + q2 - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = INF;
  }
  for (let q = 0, k = 0; q < length; q++) {
    while (z[k + 1] < q) k++;
    const r = v[k], d = q - r;
    grid[offset + q * stride] = f[r] + d * d;
  }
}
function edt(grid, w, h) {
  const m = Math.max(w, h), f = new Float64Array(m), v = new Uint16Array(m), z = new Float64Array(m + 1);
  for (let x = 0; x < w; x++) edt1d(grid, x, w, h, f, v, z);
  for (let y = 0; y < h; y++) edt1d(grid, y * w, 1, w, f, v, z);
}
/** Signed distance in texels, positive inside the letters, from the alpha of a drawing. */
function field(alpha, w, h, scale) {
  const n = w * h, outer = new Float64Array(n), inner = new Float64Array(n), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const a = alpha[i * 4 + 3] / 255;
    if (a === 1) { outer[i] = 0; inner[i] = INF; } else if (a === 0) { outer[i] = INF; inner[i] = 0; } else { const d = 0.5 - a; outer[i] = d > 0 ? d * d : 0; inner[i] = d < 0 ? d * d : 0; }
  }
  edt(outer, w, h); edt(inner, w, h);
  for (let i = 0; i < n; i++) out[i] = (Math.sqrt(inner[i]) - Math.sqrt(outer[i])) / scale;
  return out;
}


// The cut edge is the board's own colour, taken darker and redder in OKLCH, so any board colour gets an edge that belongs to it.
const toLab = ([r, g, b]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const fromLab = ([L, a, b]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((x) => clamp(x, 0, 1));
};
function deeper(rgb) {
  const [L, a, b] = toLab(rgb); const C = Math.hypot(a, b); const h = Math.atan2(b, a) - (11 * Math.PI) / 180;
  const L2 = clamp(L - 0.3, 0.2, 0.6); const C2 = clamp(C + 0.105 * clamp((L - 0.22) / 0.5, 0.2, 1), 0.05, 0.2);
  return fromLab([L2, C2 * Math.cos(h), C2 * Math.sin(h)]);
}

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
  let o = { focusx: 80, focusy: 70, thick: 72, flip: false, ...options };
  const word = root.querySelector('[data-text="title"]');
  const img = root.querySelector('img[data-image="image"]');
  const button = root.querySelector('.mt-letter-windows__pull');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (target, type, fn, opt) => target.addEventListener(type, fn, { signal: off.signal, ...opt });
  const canvas = document.createElement('canvas');
  canvas.className = 'mt-letter-windows__glass'; canvas.setAttribute('aria-hidden', 'true');
  root.prepend(canvas);
  const scratch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });

  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0;
  let gl = null, prog = null, sdfTex = null, picTex = null, depthTex = null;
  let depthImg = null; let depthFor = ''; const depth = { on: false, ground: 0.25, scale: 1.5 };
  const U = {};
  let field_ = null; let fieldUp = false; let letterSize = 400; let sdfInfo = { w: 0, h: 0, scale: 1 }; let sdfKey = '';
  let colours = { board: [0.9, 0.5, 0.4], edge: [0.45, 0.03, 0.01] };
  let picReady = false;
  let ready = false; let seen = true; let frame = 0; let last = 0; let wanted = 0; let disposed = false;
  // The viewpoint and the pulled-back picture are springs, so they have weight and settle once.
  const eye = { x: REST.x, y: REST.y, vx: 0, vy: 0 }; const aimEye = { x: REST.x, y: REST.y };
  const pull = { v: 0, vel: 0 }; let aimPull = 0; let held = false; let keyHeld = false;

  // ---------- reading the page ----------
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  function linear(css, fallback) {
    probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = css || '#000'; probe.fillRect(0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    if (!css) return fallback;
    return [d[0], d[1], d[2]].map((x) => { const v = x / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  }
  // The caption is read, not looked at: the board's own ink, moved toward black or white only as far as it takes to stand 4.5 to 1 clear of the board it is printed on.
  const rgb8 = (css) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = css || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const lum8 = (c) => { const [r, g, b] = c.map((x) => { const v = x / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio8 = (a, b) => { const x = lum8(a); const y = lum8(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  function caption(cs) {
    const board = rgb8(cs.getPropertyValue('--ground').trim() || '#f2b8a6'); const ink = rgb8(cs.color); const NEED = 5.6;
    let out = ink;
    if (ratio8(ink, board) < NEED) {
      const to = ratio8([0, 0, 0], board) >= ratio8([255, 255, 255], board) ? 0 : 255;
      for (let t = 0.05; t <= 1.001; t += 0.05) { out = ink.map((v) => Math.round(v + (to - v) * t)); if (ratio8(out, board) >= NEED) break; }
    }
    root.style.setProperty('--caption', `rgb(${out.join(',')})`);
  }
  function read() {
    const cs = getComputedStyle(root);
    const board = linear(cs.getPropertyValue('--ground').trim(), colours.board);
    colours = { board, edge: deeper(board) };
    caption(cs);
    return { family: cs.fontFamily || 'sans-serif', weight: cs.fontWeight || '400' };
  }

  // ---------- the word, as a shape ----------
  function layout(text, font) {
    const cx = scratch; const track = 0.05;
    const padX = Math.max(50, W * 0.04), padT = Math.max(44, H * 0.075), padB = Math.max(70, H * 0.155);
    const bw = Math.max(40, W - 2 * padX), bh = Math.max(40, H - padT - padB);
    const set = (size) => { cx.font = `${font.weight} ${size}px ${font.family}`; if ('letterSpacing' in cx) cx.letterSpacing = `${(track * size).toFixed(2)}px`; };
    const ink = (line, size) => { set(size); const m = inkOf(cx, line); return { w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, left: m.actualBoundingBoxLeft, right: m.actualBoundingBoxRight, asc: m.actualBoundingBoxAscent, desc: m.actualBoundingBoxDescent }; };
    const words = text.split(' ');
    const wrap = (size) => {
      const lines = []; let line = '';
      for (const wd of words) { const t = line ? `${line} ${wd}` : wd; if (line && ink(t, size).w > bw) { lines.push(line); line = wd; } else line = t; }
      lines.push(line); return lines;
    };
    const fits = (size) => {
      const lines = wrap(size); let asc = 0; let desc = 0;
      for (const l of lines) { const m = ink(l, size); if (m.w > bw) return null; asc = Math.max(asc, m.asc); desc = Math.max(desc, m.desc); }
      const pitch = asc + desc + Math.max(0.12 * size, 16);
      return asc + desc + (lines.length - 1) * pitch <= bh ? { lines, asc, desc, pitch } : null;
    };
    let lo = 6; let hi = Math.min(bh * 2, 1500); let best = fits(lo) || { ...(() => { const l = wrap(lo); return { lines: l, asc: lo, desc: 0, pitch: lo * 1.2 }; })() };
    for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; const f = fits(mid); if (f) { lo = mid; best = f; } else hi = mid; }
    const size = lo; const total = best.asc + best.desc + (best.lines.length - 1) * best.pitch;
    const top = padT + (bh - total) / 2;
    return {
      size, font: `${font.weight} ${size}px ${font.family}`, spacing: track * size,
      lines: best.lines.map((l, i) => { const m = ink(l, size); return { text: l, x: padX + bw / 2 - (m.right - m.left) / 2, y: top + best.asc + i * best.pitch }; }),
    };
  }

  function buildField(font) {
    const text = (word?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    const scale = clamp(Math.min(dpr, 1.5), 1, Math.sqrt(2.2e6 / Math.max(1, W * H)));
    const tw = Math.max(1, Math.ceil(W * scale)), th = Math.max(1, Math.ceil(H * scale));
    const key = [text, font.family, font.weight, W, H, scale.toFixed(3)].join('|');
    if (key === sdfKey && field_) return false;
    sdfKey = key;
    const c = document.createElement('canvas'); c.width = tw; c.height = th;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.setTransform(scale, 0, 0, scale, 0, 0); cx.fillStyle = '#fff'; cx.textBaseline = 'alphabetic'; cx.textAlign = 'left';
    letterSize = 400;
    if (text) {
      const lay = layout(text, font); letterSize = lay.size;
      cx.font = lay.font; if ('letterSpacing' in cx) cx.letterSpacing = `${lay.spacing.toFixed(2)}px`;
      for (const l of lay.lines) cx.fillText(l.text, l.x, l.y);
    }
    const alpha = cx.getImageData(0, 0, tw, th).data;
    field_ = field(alpha, tw, th, scale);
    sdfInfo = { w: tw, h: th, scale };
    return true;
  }

  // ---------- drawing ----------
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; }
  function setupGl() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }); // kept, so that an effect around the picture can take it along
    if (!gl) return false;
    const vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) { gl = null; return false; }
    prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    for (const n of ['uSdf', 'uPic', 'uRes', 'uSize', 'uSdfSize', 'uEye', 'uDpr', 'uT', 'uGap', 'uHeight', 'uVmax', 'uPull', 'uLod', 'uFlip', 'uRelief', 'uGround', 'uHScale', 'uDepth', 'uBoard', 'uEdge', 'uRect']) U[n] = gl.getUniformLocation(prog, n);
    gl.uniform1i(U.uSdf, 0); gl.uniform1i(U.uPic, 1); gl.uniform1i(U.uDepth, 2);
    sdfTex = gl.createTexture(); picTex = gl.createTexture(); depthTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, picTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([40, 60, 140, 255]));
    flatDepth();
    return true;
  }
  function uploadField() {
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sdfTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, sdfInfo.w, sdfInfo.h, 0, gl.RED, gl.FLOAT, field_);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  function flatDepth() {
    depth.on = false;
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([64, 64, 64, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  /** Pictures made for MATTER come with a depth map next to them (name-depth.webp). Any other picture stays flat. */
  function loadDepth() {
    if (!gl || !img) return;
    const src = img.currentSrc || img.getAttribute('src') || '';
    if (src === depthFor) return;
    depthFor = src; flatDepth();
    const m = src.match(/^(.*\/assets\/pictures\/[\w-]+?)(-800)?\.webp(\?.*)?$/);
    if (!m) return;
    const d = new Image(); d.crossOrigin = 'anonymous'; depthImg = d;
    d.onload = () => {
      if (depthImg !== d || disposed || !gl || gl.isContextLost()) return;
      try {
        const c = document.createElement('canvas'); c.width = 64; c.height = 48;
        const cx = c.getContext('2d', { willReadFrequently: true }); cx.drawImage(d, 0, 0, 64, 48);
        const px = cx.getImageData(0, 0, 64, 48).data; const v = [];
        for (let i = 0; i < px.length; i += 4) v.push(px[i]);
        v.sort((a, b) => a - b);
        depth.ground = v[Math.floor(v.length * 0.08)] / 255; depth.scale = 1 / Math.max(0.08, v[Math.floor(v.length * 0.97)] / 255 - depth.ground);
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, depthTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        depth.on = true; draw();
      } catch { depth.on = false; }
    };
    d.src = `${m[1]}-depth.webp`;
  }
  function uploadPicture() {
    picReady = false;
    if (!gl || !img || !img.complete || !img.naturalWidth) return;
    try {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, picTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      picReady = true;
    } catch { picReady = false; }
  }
  /** The part of the picture that is shown: it covers the box plus the margin it slides into, placed by the focus. */
  function pictureRect() {
    const iw = img?.naturalWidth || 4; const ih = img?.naturalHeight || 3;
    const cw2 = W + 2 * REACH; const ch2 = H + 2 * REACH;
    const s = Math.max(cw2 / iw, ch2 / ih) * ZOOM; const dw = iw * s; const dh = ih * s;
    return [-REACH + (cw2 - dw) * clamp(o.flip ? 100 - o.focusx : o.focusx, 0, 100) / 100, -REACH + (ch2 - dh) * clamp(o.focusy, 0, 100) / 100, dw, dh, iw, s];
  }
  function size() {
    const r = root.getBoundingClientRect();
    W = Math.max(1, Math.round(root.clientWidth || r.width)); H = Math.max(1, Math.round(root.clientHeight || r.height));
    dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    dpr = Math.min(dpr, Math.sqrt(3.4e6 / (W * H)));
    cw = Math.max(1, Math.round(W * dpr)); ch = Math.max(1, Math.round(H * dpr));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
  }
  const eyeAt = () => [W * 0.5 + eye.x * W * 0.32, H * 0.5 + eye.y * H * 0.55];
  function draw() {
    if (!ready) return;
    if (!gl) { drawStill(); return; }
    if (gl.isContextLost()) return;
    const T = clamp(Math.min(o.thick, letterSize * 0.3), 6, 120);
    const gap = Math.max(0, GAP_REST + pull.v * (GAP_FAR - GAP_REST));
    const [ex, ey] = eyeAt(); const [rx, ry, rw, rh, iw] = pictureRect();
    gl.viewport(0, 0, cw, ch); gl.useProgram(prog);
    gl.uniform2f(U.uRes, cw, ch); gl.uniform2f(U.uSize, W, H); gl.uniform2f(U.uSdfSize, sdfInfo.w / sdfInfo.scale, sdfInfo.h / sdfInfo.scale);
    gl.uniform2f(U.uEye, ex, ey); gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uT, T); gl.uniform1f(U.uGap, gap);
    gl.uniform1f(U.uHeight, Math.max(W, H * 2) * 0.9); gl.uniform1f(U.uVmax, REACH / (T + GAP_FAR)); gl.uniform1f(U.uPull, clamp(pull.v, 0, 1));
    gl.uniform1f(U.uFlip, o.flip ? 1 : 0); gl.uniform1f(U.uRelief, depth.on ? Math.min(RELIEF, gap) : 0); gl.uniform1f(U.uGround, depth.ground); gl.uniform1f(U.uHScale, depth.scale); gl.uniform1f(U.uLod, Math.max(0, Math.log2(iw / rw / dpr)));
    gl.uniform3fv(U.uBoard, colours.board); gl.uniform3fv(U.uEdge, colours.edge); gl.uniform4f(U.uRect, rx, ry, rw, rh);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!canvas.dataset.on) canvas.dataset.on = '1';
  }

  // The same board, flat, for browsers without WebGL 2: the picture, then the board with the word knocked out and its shadow thrown inside.
  function drawStill() {
    const cx = canvas.getContext('2d'); if (!cx) return;
    cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [rx, ry, rw, rh] = pictureRect();
    cx.clearRect(0, 0, W, H);
    if (picReady || (img && img.complete && img.naturalWidth)) cx.drawImage(img, rx + (eye.x - REST.x) * -14, ry + (eye.y - REST.y) * -10, rw, rh); else { cx.fillStyle = '#1b3c9a'; cx.fillRect(0, 0, W, H); }
    const layer = document.createElement('canvas'); layer.width = cw; layer.height = ch;
    const lx = layer.getContext('2d'); lx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const css = getComputedStyle(root);
    lx.fillStyle = css.getPropertyValue('--ground').trim() || '#f2b8a6'; lx.fillRect(0, 0, W, H);
    lx.globalCompositeOperation = 'destination-out';
    const font = read(); const text = (word?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80);
    if (text) { const lay = layout(text, font); lx.font = lay.font; lx.fillStyle = '#000'; if ('letterSpacing' in lx) lx.letterSpacing = `${lay.spacing.toFixed(2)}px`; for (const l of lay.lines) lx.fillText(l.text, l.x, l.y); }
    cx.save(); cx.shadowColor = 'rgba(70, 8, 20, .55)'; cx.shadowBlur = 14; cx.shadowOffsetX = 12 * dpr; cx.shadowOffsetY = 15 * dpr;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.drawImage(layer, 0, 0); cx.restore();
  }

  // ---------- moving ----------
  function advance(t) {
    const dt = Math.min(0.032, Math.max(0, t - last) / 1000 || 0.016); last = t;
    let busy = false;
    for (const k of ['x', 'y']) {
      const kk = 58; const cc = 2 * Math.sqrt(kk) * 0.82;
      eye['v' + k] += ((aimEye[k] - eye[k]) * kk - eye['v' + k] * cc) * dt; eye[k] += eye['v' + k] * dt;
      if (Math.abs(aimEye[k] - eye[k]) > 0.0006 || Math.abs(eye['v' + k]) > 0.004) busy = true; else { eye[k] = aimEye[k]; eye['v' + k] = 0; }
    }
    const kp = 52; const cp = 2 * Math.sqrt(kp) * 0.5;
    pull.vel += ((aimPull - pull.v) * kp - pull.vel * cp) * dt; pull.v += pull.vel * dt;
    if (Math.abs(aimPull - pull.v) > 0.0006 || Math.abs(pull.vel) > 0.004) busy = true; else { pull.v = aimPull; pull.vel = 0; }
    draw();
    frame = busy && seen && !disposed ? requestAnimationFrame(advance) : 0;
  }
  function run() {
    if (!ready) return;
    if (calm.matches) { eye.x = aimEye.x; eye.y = aimEye.y; eye.vx = eye.vy = 0; pull.v = aimPull; pull.vel = 0; draw(); return; }
    if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(advance); }
  }
  const norm = (e) => { const r = root.getBoundingClientRect(); return [clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1), clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1)]; };
  function setPull(v) { aimPull = v ? 1 : 0; button?.setAttribute('aria-pressed', v ? 'true' : 'false'); run(); }
  on(root, 'pointermove', (e) => { if (e.pointerType === 'touch' && !held) return; const [x, y] = norm(e); aimEye.x = x; aimEye.y = y; run(); });
  on(root, 'pointerdown', (e) => { if (e.button > 0) return; held = true; try { root.setPointerCapture(e.pointerId); } catch { /* not capturable */ } const [x, y] = norm(e); aimEye.x = x; aimEye.y = y; setPull(true); });
  const release = () => { held = false; if (!keyHeld) setPull(false); };
  on(root, 'pointerup', release); on(root, 'pointercancel', () => { release(); aimEye.x = REST.x; aimEye.y = REST.y; run(); });
  on(root, 'pointerleave', (e) => { if (held) return; if (e.pointerType === 'touch') return; aimEye.x = REST.x; aimEye.y = REST.y; run(); });
  // Keys: arrows move the viewpoint; Space or Enter on the button toggles the pull; Escape lets go and looks straight back.
  on(root, 'keydown', (e) => {
    const step = { ArrowLeft: [-0.3, 0], ArrowRight: [0.3, 0], ArrowUp: [0, -0.3], ArrowDown: [0, 0.3] }[e.key];
    if (step) { e.preventDefault(); aimEye.x = clamp(aimEye.x + step[0], -1, 1); aimEye.y = clamp(aimEye.y + step[1], -1, 1); run(); }
    else if (e.key === 'Escape' || e.key === 'Home') { keyHeld = false; aimEye.x = REST.x; aimEye.y = REST.y; setPull(false); }
  });
  on(button, 'click', (e) => { if (e.detail > 0) return; keyHeld = !keyHeld; setPull(keyHeld); });
  on(button, 'blur', () => { if (keyHeld) { keyHeld = false; setPull(false); } });
  on(img, 'load', () => { if (gl) { uploadPicture(); loadDepth(); } draw(); });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); });
  sight.observe(root);

  // ---------- starting, resizing, changing ----------
  let building = 0;
  async function rebuild(first) {
    const id = ++building; const font = read();
    const probeText = (word?.textContent || '').trim() || 'A';
    const loads = document.fonts.load(`${font.weight} 100px ${font.family}`, probeText);
    try {
      // on a slow line the windows start in the fallback face, and are cut again once when their own face is there
      if (await Promise.race([loads, new Promise((r) => setTimeout(() => r('late'), 1500))]) === 'late') loads.then((f) => { if (f.length && !disposed && id === building) { sdfKey = ''; rebuild(false); } }, () => {});
    } catch { /* a missing face falls back */ }
    if (id !== building || disposed) return;
    size(); read();
    const changed = buildField(font);
    if (gl) { if (changed || !fieldUp) { uploadField(); fieldUp = true; } uploadPicture(); loadDepth(); }
    ready = true;
    if (first && !calm.matches) { eye.x = 1; eye.y = 0.7; eye.vx = eye.vy = 0; pull.v = 0.85; pull.vel = 0; last = performance.now(); frame = 0; }
    draw(); if (first && !calm.matches) run(); else if (first) draw();
  }
  let ro = null; let resizing = 0;
  ro = new ResizeObserver(() => { cancelAnimationFrame(resizing); resizing = requestAnimationFrame(() => { if (Math.round(root.clientWidth) !== W || Math.round(root.clientHeight) !== H) rebuild(false); }); });
  ro.observe(root);
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); });
  on(canvas, 'webglcontextrestored', () => { sdfKey = ''; field_ = null; fieldUp = false; depthFor = ''; setupGl(); rebuild(false); });
  if (!setupGl()) gl = null;
  rebuild(true);

  return {
    update(next) {
      o = { ...o, ...next };
      const font = read();
      const same = ready && sdfKey === [(word?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80), font.family, font.weight, W, H, sdfInfo.scale.toFixed(3)].join('|');
      if (same) { draw(); run(); } else rebuild(false).then(() => { draw(); });
    },
    replay() {
      if (calm.matches || !ready) return;
      eye.x = 1; eye.y = 0.7; eye.vx = eye.vy = 0; pull.v = 0.85; pull.vel = 0; aimEye.x = REST.x; aimEye.y = REST.y; aimPull = 0; run();
    },
    destroy() {
      root.style.removeProperty('--caption'); disposed = true; off.abort(); sight.disconnect(); ro.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(resizing);
      if (gl && !gl.isContextLost()) { gl.deleteTexture(sdfTex); gl.deleteTexture(picTex); gl.deleteTexture(depthTex); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      canvas.remove(); button?.setAttribute('aria-pressed', 'false');
      field_ = null;
    },
  };
}
