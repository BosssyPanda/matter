// A picture on the screen of an old pocket game. The script turns it into a small grid of four shades (edges kept, a fixed 4 x 4 pattern between two
// shades), and one pass draws the screen: dots that stand a little above a silver back, their shadows, the glass, and what liquid crystal does
// when somebody looks at it from the side or presses on it.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
/** From the lightest shade, which is the bare silver, to the darkest. */
const SETS = {
  Greens: ['#b4c23f', '#7a9a33', '#2f5b2b', '#0f2a12'],
  Amber: ['#f0a92e', '#c46f14', '#6f3209', '#2b1005'],
  Ice: ['#c3dbe2', '#83aebf', '#3b6480', '#11263a'],
  Red: ['#f2705a', '#c23a2c', '#701518', '#2a060b'],
};
const REST = [-0.16, -0.2];                       // how the screen lies in the hand when nobody touches it
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const SCAN = 700;                                 // the picture is written row by row, in ms

// ---- colour
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const swatch = (() => { let g = null; return () => (g ??= Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })); })();
function rgbOf(text, fallback) {
  const g = swatch(); g.clearRect(0, 0, 1, 1); g.fillStyle = fallback; g.fillStyle = text || fallback; g.fillRect(0, 0, 1, 1);
  const d = g.getImageData(0, 0, 1, 1).data; return [toLin(d[0] / 255), toLin(d[1] / 255), toLin(d[2] / 255)];
}
const lab = ([r, g, b]) => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
const unlab = ([L, a, b]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((v) => clamp(v, 0, 1));
};
/** Four shades out of the colours of a page: the back is its liveliest light colour, the dots its darkest one. */
function shadesOf(colours) {
  const all = colours.map(lab), chroma = (c) => Math.hypot(c[1], c[2]);
  let back = all.filter((c) => c[0] > 0.56 && c[0] < 0.93).sort((a, b) => chroma(b) - chroma(a))[0];
  if (!back) { const c = all.slice().sort((a, b) => chroma(b) - chroma(a))[0]; back = [0.76, c[1] * 0.9, c[2] * 0.9]; }
  back = [clamp(back[0], 0.66, 0.86), back[1], back[2]];
  let dots = all.slice().sort((a, b) => a[0] - b[0])[0];
  if (dots[0] > 0.3 || back[0] - dots[0] < 0.4) dots = [0.24, dots[1] * 0.6 + back[1] * 0.2, dots[2] * 0.6 + back[2] * 0.2];
  return [0, 0.28, 0.67, 1].map((t) => unlab([mix(back[0], dots[0], t), mix(back[1], dots[1], t) * (1 + 0.5 * t * (1 - t)), mix(back[2], dots[2], t) * (1 + 0.5 * t * (1 - t))]));
}

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D cells, photo;
uniform vec2 dim, grid, org, uvA, uvB, tilt;
uniform vec3 pal[4];
uniform vec4 push;
uniform float cell, dpr, depth, amt;
out vec4 o;

uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
float hash(ivec2 p, uint seed) { return float(pcg(uint(p.x + 70000) + pcg(uint(p.y + 70000) + seed * 2654435769u))) / 4294967295.; }
float cloud(vec2 p, uint s) {
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i, s), hash(i + ivec2(1, 0), s), f.x), mix(hash(i + ivec2(0, 1), s), hash(i + ivec2(1, 1), s), f.x), f.y);
}

/** How dark a dot is: what the picture says, what a finger does to the crystal, and what the eye sees from this angle. */
float dark(ivec2 c) {
  if (c.x < 0 || c.y < 0 || c.x >= int(grid.x) || c.y >= int(grid.y)) return 0.;
  float d = texelFetch(cells, c, 0).r;
  vec2 mid = (vec2(c) + .5) * cell + org;
  if (push.z > .002) {
    float r = distance(mid, push.xy) / push.w;
    d += push.z * 1.72 * exp(-r * r) + push.z * .12 * exp(-(r - 1.6) * (r - 1.6) * 7.);
    d = 1. - abs(1. - mod(d, 2.));                          // pressed further than black the crystal turns pale again: a ring where the picture is reversed
  }
  vec2 a = tilt + (mid / dim - .5) * vec2(.30, .46);
  d *= 1. - .66 * smoothstep(.52, 1.02, a.y);               // from below the dots turn pale
  d = mix(d, .16 + .6 * (1. - d), smoothstep(.62, 1.04, -a.y)); // from above they flip
  return clamp(d * (1. - .22 * smoothstep(.62, 1.15, abs(a.x))), 0., 1.);
}
vec3 through(float d) { float x = d * 3.; int i = int(min(floor(x), 2.)); return mix(pal[i], pal[i + 1], x - float(i)) / pal[0]; }
float square(vec2 q, float half_, float soft) { vec2 e = smoothstep(vec2(half_ + soft), vec2(half_ - soft), abs(q)); return e.x * e.y; }

void main() {
  vec2 p = vec2(gl_FragCoord.x, dim.y - gl_FragCoord.y), q = (p - org) / cell, css = p / dpr;
  float gap = max(1., floor(cell * .13 + .5)) / cell, half_ = .5 - .5 * gap;
  vec2 shift = .5 * gap * vec2(1.);                         // the gap lies on whole pixels
  ivec2 c = ivec2(floor(q));

  // the shadow: the same dots once more, moved by the light and by the eye, and soft
  float rise = cell * .56 * depth;
  vec2 off = vec2(.80, .92) * rise - tilt * rise * vec2(1.25, 1.25);
  vec2 s = (p - off - org) / cell; ivec2 sc = ivec2(floor(s));
  float soft = .10 + .16 * depth, shade = 0.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    ivec2 n = sc + ivec2(i, j); float d = dark(n);
    if (d > .01) shade += d * square(s - vec2(n) - .5 + shift, half_, soft);
  }
  shade = min(shade, 1.) * .74 * smoothstep(0., .12, depth);

  // the silver back: fine grain, a slow unevenness, light from the upper left
  vec2 u = p / dim;
  float grain = (hash(ivec2(p), 3u) - .5) * .075 + (hash(ivec2(p) / 2, 5u) - .5) * .05 + (cloud(css / 3.1, 7u) - .5) * .05 + (cloud(css / 90., 9u) - .5) * .05;
  float lit = 1.10 - .20 * u.x - .17 * u.y;
  vec2 rim = min(u, 1. - u) * dim / dpr;
  lit *= 1. - .13 * exp(-min(rim.x, rim.y) / 46.);
  // the housing stands above the screen and throws its own shadow from the top and the left
  float lip = max(1. - smoothstep(0., 15., css.y - 2. + 3. * tilt.y), 1. - smoothstep(0., 13., css.x - 1. + 3. * tilt.x));
  vec3 col = pal[0] * lit * (1. + grain) * (1. - .52 * lip * lip) * (1. - shade * vec3(.94, .90, .98));

  // the dots themselves
  float d = dark(c), body = square(q - vec2(c) - .5 + shift, half_, .5 / cell);
  col *= mix(vec3(1.), through(max(d, .035)), body);

  // the glass: one broad dull window in it
  float w = dot(u - .5, normalize(vec2(.86, .52))) + .30 * tilt.x + .16 * tilt.y;
  float pane = smoothstep(-.47, -.33, w) * (1. - smoothstep(-.13, .02, w));
  col = col * (1. - .10 * pane) + vec3(.72, .78, .70) * pane * .020;

  // towards amount 0: first the shades turn into the colours of the picture, then the squares into the picture itself
  if (amt < 1.) {
    vec2 mid = (vec2(c) + .5) * cell + org;
    vec3 sharp = texture(photo, css * uvA + uvB).rgb, block = textureLod(photo, mid / dpr * uvA + uvB, max(0., log2(cell / dpr * max(uvA.x * float(textureSize(photo, 0).x), uvA.y * float(textureSize(photo, 0).y))) - .3)).rgb;
    col = mix(mix(sharp, block, smoothstep(0., .42, amt)), col, smoothstep(.22, 1., amt));
  }
  col = clamp(col, 0., 1.);
  col = mix(col * 12.92, 1.055 * pow(col, vec3(1. / 2.4)) - .055, step(.0031308, col));
  o = vec4(col + (hash(ivec2(p), 11u) - .5) / 255., 1.);
}`;

export function mount(root, options = {}) {
  let o = { set: 'Greens', dots: 7, amount: 100, depth: 70, pattern: 75, ...options };
  const off = new AbortController(), on = (t, n, f, x) => t.addEventListener(n, f, { signal: off.signal, ...x });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-four-greens__screen' });
  canvas.setAttribute('aria-hidden', 'true');
  const glass = Object.assign(document.createElement('div'), { className: 'mt-four-greens__glass', tabIndex: 0 });
  glass.setAttribute('role', 'application');
  glass.setAttribute('aria-label', 'Old screen on the picture. Arrow keys tilt it, Enter draws the picture again.');
  root.append(glass);

  let media = null, gl = null, prog = null, U = {}, texCells = null, texPhoto = null, buf = null;
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, cell = 14, gw = 0, gh = 0, org = [0, 0], fit = { uvA: [1, 1], uvB: [0, 0] };
  let want = null, shown = null, bytes = null, pal = null, palKey = '';
  let ready = false, broken = false, dead = false, seen = false, started = false, live = false, raf = 0, last = 0, tick = 0, scan = 0, settled = true, stale = true;
  const eye = { x: REST[0], y: REST[1], vx: 0, vy: 0, gx: REST[0], gy: REST[1] };
  const finger = { x: 0, y: 0, p: 0, v: 0, down: false, scan: false };
  const later = () => { if (!raf && !dead && ready) raf = requestAnimationFrame(frame); };

  function pick() {
    let best = null, area = 0;
    for (const m of root.querySelectorAll('img, video, canvas')) { if (m === canvas) continue; const a = m.offsetWidth * m.offsetHeight; if (a > area) { best = m; area = a; } }
    return area >= 48 * 48 ? best : null;
  }
  const loaded = () => !!media && (media.localName === 'img' ? media.complete && media.naturalWidth > 0 : media.localName === 'video' ? media.readyState >= 2 : media.width > 0);

  function colours() {
    const cs = getComputedStyle(root), page = cs.getPropertyValue('--mt-surface').trim() || cs.getPropertyValue('--mt-ink').trim();
    const l = ['--light', '--dark', '--third'].map((n) => cs.getPropertyValue(n).trim()), key = page ? l.join('|') : o.set;
    if (key === palKey) return false;
    palKey = key; pal = page ? shadesOf(l.map((c) => rgbOf(c, '#7a9a33'))) : (SETS[o.set] || SETS.Greens).map((c) => rgbOf(c, c));
    return true;
  }

  // ---- where the picture lies, and the grid of dots over it
  function place() {
    const nw = media.offsetWidth, nh = media.offsetHeight; if (nw < 8 || nh < 8) return false;
    W = nw; H = nh; dpr = clamp(devicePixelRatio || 1, 1, 2);
    Object.assign(canvas.style, { left: `${media.offsetLeft}px`, top: `${media.offsetTop}px`, width: `${W}px`, height: `${H}px` });
    cw = Math.round(W * dpr); ch = Math.round(H * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const px = clamp(o.dots, 2, 40) * clamp(Math.min(W, H) / 420, 0.5, 1); // in a small box the dots get smaller too, or nothing is left of the picture
    cell = Math.max(3, Math.round(px * dpr)); gw = Math.ceil(cw / cell) + 1; gh = Math.ceil(ch / cell) + 1;
    org = [-Math.floor((gw * cell - cw) / 2), -Math.floor((gh * cell - ch) / 2)];
    const m = media, iw = m.naturalWidth || m.videoWidth || m.width || W, ih = m.naturalHeight || m.videoHeight || m.height || H, cs = getComputedStyle(m);
    const f = m.localName === 'canvas' && (!cs.objectFit || cs.objectFit === 'fill') ? 'fill' : cs.objectFit || 'fill';
    let sx = W / iw, sy = H / ih;
    if (f === 'cover') sx = sy = Math.max(sx, sy); else if (f === 'contain') sx = sy = Math.min(sx, sy); else if (f === 'none') sx = sy = 1; else if (f === 'scale-down') sx = sy = Math.min(1, sx, sy);
    const pos = (cs.objectPosition || '50% 50%').split(/\s+/), at = (t, free) => (t === undefined || t === 'center' ? 0.5 * free : t === 'left' || t === 'top' ? 0 : t === 'right' || t === 'bottom' ? free : t.endsWith('%') ? (parseFloat(t) / 100) * free : parseFloat(t) || 0);
    const ox = at(pos[0], W - iw * sx), oy = at(pos[1] ?? pos[0], H - ih * sy);
    fit = { uvA: [1 / (iw * sx), 1 / (ih * sy)], uvB: [-ox / (iw * sx), -oy / (ih * sy)], box: [ox, oy, iw * sx, ih * sy] };
    return true;
  }

  // ---- the picture in four shades
  const small = document.createElement('canvas'), pen = small.getContext('2d', { willReadFrequently: true });
  const blur = (src, r, w, h) => { // a mean over a square, by running sums
    const t = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += src[y * w + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[y * w + x] = s / (2 * r + 1); s += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / (2 * r + 1); s += t[Math.min(h - 1, y + r + 1) * w + x] - t[Math.max(0, y - r) * w + x]; } }
    return out;
  };
  function read() {
    const K = 3, w = gw * K, h = gh * K, k = (K * dpr) / cell, n = gw * gh;
    if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
    pen.fillStyle = '#fff'; pen.fillRect(0, 0, w, h); pen.imageSmoothingQuality = 'high'; // where there is no picture the silver stays bare
    const bx = fit.box[0] * k - (org[0] * K) / cell, by = fit.box[1] * k - (org[1] * K) / cell, bw = fit.box[2] * k, bh = fit.box[3] * k;
    pen.drawImage(media, bx - K, by - K, bw + 2 * K, bh + 2 * K); // the outermost dots reach past the edge: a copy one dot larger lies under it
    pen.drawImage(media, bx, by, bw, bh);
    let px; try { px = pen.getImageData(0, 0, w, h).data; } catch { return false; }
    // nine samples for every dot; the ones that differ from the mean around them count more, so thin things survive
    const v = new Float32Array(n), one = new Float32Array(K * K);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let m = 0, i = 0;
      for (let b = 0; b < K; b++) for (let a = 0; a < K; a++, i++) { const q = ((y * K + b) * w + x * K + a) * 4; one[i] = Math.sqrt((0.299 * px[q] * px[q] + 0.587 * px[q + 1] * px[q + 1] + 0.114 * px[q + 2] * px[q + 2]) / 65025); m += one[i]; }
      m /= i; let s = 0, g = 0; for (const c of one) { const e = 0.06 + Math.abs(c - m); s += c * e; g += e; } v[y * gw + x] = s / g;
    }
    const wide = blur(v, Math.max(2, Math.round(Math.min(gw, gh) / 9)), gw, gh), near = blur(v, 1, gw, gh), t = new Float32Array(n);
    for (let i = 0; i < n; i++) t[i] = v[i] + 0.34 * (v[i] - wide[i]) + 0.75 * (v[i] - near[i]);
    const sorted = Float32Array.from(t).sort(), lo = sorted[Math.floor(n * 0.03)], hi = Math.max(sorted[Math.floor(n * 0.965)], lo + 0.08), mid = clamp((sorted[n >> 1] - lo) / (hi - lo), 0.12, 0.88), gamma = clamp(Math.log(0.64) / Math.log(mid), 0.42, 1.5);
    const strength = clamp(o.pattern / 100, 0, 1);
    if (!want || want.length !== n) { want = new Float32Array(n); shown = new Float32Array(n); bytes = new Uint8Array(n); }
    for (let y = 0, i = 0; y < gh; y++) for (let x = 0; x < gw; x++, i++) {
      let g = clamp((t[i] - lo) / (hi - lo), 0, 1) ** gamma; g = mix(g, g * g * (3 - 2 * g), 0.35);
      const s = (1 - g) * 3, base = Math.min(2, Math.floor(s)), part = s - base, thr = strength < 0.02 ? 0.5 : 0.5 + (BAYER[(y & 3) * 4 + (x & 3)] - 0.5) * strength;
      want[i] = (base + (part > thr ? 1 : 0)) / 3;
    }
    // a passive screen: columns with many dark dots drag their light neighbours down a little
    for (let x = 0; x < gw; x++) { let s = 0; for (let y = 0; y < gh; y++) s += want[y * gw + x]; s = (s / gh) * 0.10; for (let y = 0; y < gh; y++) { const i = y * gw + x; want[i] = Math.min(1, want[i] + s * (1 - want[i])); } }
    settled = false;
    return true;
  }

  // ---- WebGL
  function tex(unit, near, mip) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, near ? gl.NEAREST : mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, near ? gl.NEAREST : gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) return false;
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); return s; };
    prog = gl.createProgram(); prog.parts = [mk(gl.VERTEX_SHADER, VERT), mk(gl.FRAGMENT_SHADER, FRAG)]; gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(prog, i).name; U[q.replace('[0]', '')] = gl.getUniformLocation(prog, q); }
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    texCells = tex(0, true); texPhoto = tex(1, false, true); gl.useProgram(prog); gl.uniform1i(U.cells, 0); gl.uniform1i(U.photo, 1);
    return true;
  }
  function photo() { // only needed while the amount is below 100
    if (o.amount >= 100 || !stale) return;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texPhoto); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, media); gl.generateMipmap(gl.TEXTURE_2D); stale = false; } catch { /* a picture from another website: read() has already said no */ }
  }
  function draw() {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.round(shown[i] * 255);
    photo();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texCells); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gw, gh, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
    gl.viewport(0, 0, cw, ch);
    gl.uniform2f(U.dim, cw, ch); gl.uniform2f(U.grid, gw, gh); gl.uniform2f(U.org, ...org); gl.uniform2f(U.uvA, ...fit.uvA); gl.uniform2f(U.uvB, ...fit.uvB); gl.uniform2f(U.tilt, eye.x, eye.y);
    gl.uniform3fv(U.pal, pal.flat()); gl.uniform4f(U.push, finger.x * dpr, finger.y * dpr, finger.p, clamp(Math.min(W, H) * 0.15, 34, 104) * dpr * (0.62 + 0.38 * clamp(finger.p, 0, 1.4)));
    gl.uniform1f(U.cell, cell); gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.depth, clamp(o.depth / 100, 0, 1)); gl.uniform1f(U.amt, clamp(o.amount / 100, 0, 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- time
  /** The crystal is slow: a dot darkens in about 50 ms and clears in about 90. While the picture is written, rows below the writing line are still empty. */
  function flow(now, dt) {
    const row = scan ? ((now - scan) / SCAN) * (gh + 4) - 2 : gh, up = 1 - Math.exp(-dt / 46), down = 1 - Math.exp(-dt / 88); let move = false;
    for (let y = 0, i = 0; y < gh; y++) { const open = y <= row; for (let x = 0; x < gw; x++, i++) { const to = open ? want[i] : 0, d = to - shown[i]; if (d === 0) continue; if (Math.abs(d) < 0.004) shown[i] = to; else { shown[i] += d * (d > 0 ? up : down); move = true; } } }
    if (scan && row >= gh) scan = 0;
    return move || scan > 0;
  }
  function frame(now) {
    raf = 0; if (dead || broken) return;
    const dt = clamp(now - (last || now - 16), 1, 50); last = now; let move = false;
    if (live && seen && loaded() && now - tick > 30) { tick = now; stale = true; read(); }
    if (calm()) { shown.set(want); scan = 0; settled = true; eye.x = eye.gx; eye.y = eye.gy; eye.vx = eye.vy = 0; finger.p = finger.v = 0; } else {
      settled = !flow(now, dt); move = !settled;
      for (let t = 0; t < dt; t += 4) {
        eye.vx += (120 * (eye.gx - eye.x) - 17 * eye.vx) * 0.004; eye.x += eye.vx * 0.004; eye.vy += (120 * (eye.gy - eye.y) - 17 * eye.vy) * 0.004; eye.y += eye.vy * 0.004;
        const to = finger.down ? 1 : 0; finger.v += ((finger.down ? 900 : 130) * (to - finger.p) - (finger.down ? 48 : 19) * finger.v) * 0.004; finger.p = Math.max(0, finger.p + finger.v * 0.004);
      }
      if (Math.abs(eye.gx - eye.x) + Math.abs(eye.gy - eye.y) > 0.002 || Math.abs(eye.vx) + Math.abs(eye.vy) > 0.006 || (finger.down ? Math.abs(1 - finger.p) > 0.004 : finger.p > 0.003)) move = true;
      else { eye.x = eye.gx; eye.y = eye.gy; eye.vx = eye.vy = 0; if (!finger.down) finger.p = finger.v = 0; }
    }
    draw();
    if (move || (live && seen)) later(); else last = 0;
  }
  function write() { if (!ready) return; scan = calm() ? 0 : performance.now() + 60; settled = false; later(); }
  function arrive() {
    if (!ready || started || !seen) return; started = true;
    if (calm()) shown.set(want); else shown.fill(0);
    write();
  }

  // ---- start and changes
  function build() {
    if (dead || broken || !loaded() || !place()) return;
    if (!gl && !setup()) { broken = true; root.dataset.nogl = ''; canvas.remove(); return; }
    colours(); stale = true;
    if (!read()) { broken = true; root.dataset.nogl = ''; canvas.remove(); return; }
    ready = true;
    if (started) { shown.set(want); later(); } else { shown.fill(0); draw(); arrive(); }
  }
  function again(full) { if (!ready || !place()) return; if (full) read(); if (!settled && !scan) shown.set(want); canvas.style.display = o.amount > 0 ? '' : 'none'; later(); }

  function adopt() {
    const m = pick(); if (m === media) return;
    if (media) size.unobserve(media);
    canvas.remove(); media = m; ready = false; started = false; if (!m) return;
    m.after(canvas); size.observe(m); live = m.localName === 'video' ? !m.paused : m.localName === 'canvas';
    if (m.localName === 'video') for (const n of ['play', 'pause', 'ended', 'seeked', 'loadeddata']) on(m, n, () => { live = !media.paused; if (!ready) build(); else { stale = true; read(); later(); } });
    on(m, 'load', build);
    if (m.localName === 'img' && m.decode) m.decode().then(build, build); else build();
  }

  // ---- hand and keys
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return [clamp(((e.clientX - r.left) / (r.width || 1)) * W, 0, W), clamp(((e.clientY - r.top) / (r.height || 1)) * H, 0, H)]; };
  const busy = (t) => { const a = t.closest?.('a, button, input, select, textarea, summary, [role="button"], [contenteditable]'); return !!a && a !== root; };
  const lean = (e) => { if (!ready || calm()) return; const [x, y] = spot(e); eye.gx = (x / W - 0.5) * 1.7; eye.gy = (y / H - 0.5) * 1.8; if (finger.down) { finger.x = x; finger.y = y; } later(); };
  const back = () => { eye.gx = REST[0]; eye.gy = REST[1]; later(); };
  const lift = () => { if (!finger.down) return; finger.down = false; write(); };
  on(root, 'pointermove', (e) => { if (e.pointerType !== 'touch') lean(e); });
  on(root, 'pointerleave', () => { back(); lift(); });
  on(root, 'pointerdown', (e) => { if (!ready || e.button > 0 || busy(e.target)) return; [finger.x, finger.y] = spot(e); finger.down = true; later(); });
  for (const n of ['pointerup', 'pointercancel']) on(root, n, lift);
  on(root, 'dragstart', (e) => { if (e.target === media) e.preventDefault(); });
  on(glass, 'keydown', (e) => {
    const s = 0.22; let hit = true;
    if (e.key === 'ArrowLeft') eye.gx = clamp(eye.gx - s, -0.85, 0.85); else if (e.key === 'ArrowRight') eye.gx = clamp(eye.gx + s, -0.85, 0.85); else if (e.key === 'ArrowUp') eye.gy = clamp(eye.gy - s, -0.9, 0.9); else if (e.key === 'ArrowDown') eye.gy = clamp(eye.gy + s, -0.9, 0.9);
    else if (e.key === 'Enter' || e.key === ' ') write(); else if (e.key === 'Escape') back(); else hit = false;
    if (hit) { e.preventDefault(); later(); }
  });
  on(glass, 'blur', back);

  // ---- keeping up with the page
  const size = new ResizeObserver(() => { if (!media) return; if (!ready) { build(); return; } const was = `${W} ${H} ${dpr}`; if (media.offsetWidth === W && media.offsetHeight === H && was.endsWith(String(clamp(devicePixelRatio || 1, 1, 2)))) return; again(true); if (!scan) { shown.set(want); later(); } });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { arrive(); if (live) later(); } }, { threshold: 0.2 });
  let turn = 0;
  const ours = (n) => n === canvas || n === glass;
  const watch = new MutationObserver((l) => { if (l.every((r) => ours(r.target) || [...r.addedNodes, ...r.removedNodes].every(ours))) return; cancelAnimationFrame(turn); turn = requestAnimationFrame(adopt); });
  const styled = new MutationObserver(() => { if (ready && colours()) later(); });
  size.observe(root); sight.observe(root); watch.observe(root, { subtree: true, childList: true });
  for (const n of [document.documentElement, root]) styled.observe(n, { attributes: true, attributeFilter: ['style', 'class'] });
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); broken = true; root.dataset.nogl = ''; canvas.remove(); });
  adopt();

  return {
    update(next) {
      const was = o; o = { ...o, ...next }; if (!ready) { adopt(); return; }
      colours();
      const other = o.dots !== was.dots || o.pattern !== was.pattern; again(other || (o.amount < 100 && was.amount >= 100));
      if (other) { scan = 0; shown.set(want); later(); }
    },
    replay() { if (!ready) return; shown.fill(0); write(); },
    destroy() {
      dead = true; off.abort(); size.disconnect(); sight.disconnect(); watch.disconnect(); styled.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(turn);
      if (gl) { for (const t of [texCells, texPhoto]) gl.deleteTexture(t); gl.deleteBuffer(buf); for (const s of prog.parts) gl.deleteShader(s); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      canvas.remove(); glass.remove(); delete root.dataset.nogl;
    },
  };
}
