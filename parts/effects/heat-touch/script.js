// Paint that changes with warmth. A small map of temperatures is worked out on the processor: a hand adds heat, heat spreads into the wall and leaks away.
// The colour of the paint depends on the temperature alone, so the bands appear in the right order while it warms and in the same order back while it cools.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const hash = (n) => { let h = Math.imul(n + 7919, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return ((h >>> 0) % 65536) / 65536; };

const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
/** Any CSS colour as OKLab, read back from one pixel. */
const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
function lab(colour, other = '#000') {
  dot.canvas.width = dot.canvas.height = 1; dot.fillStyle = other; dot.fillStyle = colour; dot.fillRect(0, 0, 1, 1);
  const [r, g, b] = [...dot.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const VERT = `#version 300 es
in vec2 a; void main() { gl_Position = vec4(a, 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; precision highp sampler2D;
uniform sampler2D heat, hand, photo, skin;
uniform vec2 dim, uvA, uvB, count;
uniform vec3 paint, deep, cool, ember, warm, pale;
uniform float dpr, cell, rest, amt;
out vec4 o;
vec3 rgb(vec3 c) {
  vec3 q = vec3(c.x + .3963377774 * c.y + .2158037573 * c.z, c.x - .1055613458 * c.y - .0638541728 * c.z, c.x - .0894841775 * c.y - 1.291485548 * c.z); q *= q * q;
  return max(vec3(4.0767416621 * q.x - 3.3077115913 * q.y + .2309699292 * q.z, -1.2684380046 * q.x + 2.6097574011 * q.y - .3413193965 * q.z, -.0041960863 * q.x - .7034186147 * q.y + 1.707614701 * q.z), 0.);
}
// the small map read without corners: a cubic spline from four smoothed reads
vec2 tap(sampler2D s, vec2 p) {
  vec2 i = floor(p - .5), f = p - .5 - i, f2 = f * f, f3 = f2 * f, e = 1. - f;
  vec2 w0 = e * e * e / 6., w1 = (4. - 6. * f2 + 3. * f3) / 6., w3 = f3 / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3;
  vec2 a = (i - .5 + w1 / g0) / count, b = (i + 1.5 + w3 / g1) / count;
  return (texture(s, a).xy * g0.x + texture(s, vec2(b.x, a.y)).xy * g1.x) * g0.y + (texture(s, vec2(a.x, b.y)).xy * g0.x + texture(s, b).xy * g1.x) * g1.y;
}
void main() {
  vec2 p = vec2(gl_FragCoord.x, dim.y - gl_FragCoord.y) / dpr, u = p / (dim / dpr);
  vec2 h = tap(heat, p / cell); float T = h.x + h.y + rest * tap(hand, p / cell).x, e = fwidth(T) * .7;
  vec4 s = texture(skin, p / 256.);
  vec3 n = normalize(vec3((s.xy * 2. - 1.) * .34, 1.)), L = normalize(vec3(-.52, -.66, .54)), H = normalize(L + vec3(0., 0., 1.));
  float fall = 1.22 - .78 * smoothstep(0., 1.2, length((u - vec2(.10, .02)) * vec2(1., .92)));
  float light = (.34 + 1.22 * max(dot(n, L), 0.)) * fall, gloss = pow(max(dot(n, H), 0.), 26.);
  vec3 c = paint;
  // two sharp borders (cold to lukewarm, lukewarm to hot), and between them the colour goes on changing
  c = mix(c, mix(deep, cool, smoothstep(.12, .40, T)), smoothstep(.1175 - max(.0125, e), .1175 + max(.0125, e), T));
  c = mix(c, mix(ember, warm, smoothstep(.44, .60, T)), smoothstep(.44 - max(.015, e), .44 + max(.015, e), T));
  c = mix(c, pale, smoothstep(.60, .715, T));
  float open = smoothstep(.7275 - max(.0275, e), .7275 + max(.0275, e), T);
  vec3 pic = texture(photo, p * uvA + uvB).rgb, wall = rgb(c) * light * (.94 + .12 * s.z);
  vec3 col = mix(wall, pic, open) + vec3(1., .97, .93) * gloss * fall * mix(.034, .020, open);
  col = clamp(mix(pic, col, amt), 0., 1.);
  o = vec4(mix(col * 12.92, 1.055 * pow(col, vec3(1. / 2.4)) - .055, step(.0031308, col)), 1.);
}`;

/** The skin of the paint: the fine, even dimples a roller leaves behind, as slopes. Repeats every 256 px. */
function skinOf() {
  const S = 256, raw = new Float32Array(S * S), out = new Uint8Array(S * S * 4); for (let i = 0; i < raw.length; i++) raw[i] = hash(i * 3 + 11) - 0.5;
  const round = (src, r) => { let a = src; for (let k = 0; k < 3; k++) for (const [s, t] of [[1, S], [S, 1]]) { const b = new Float32Array(S * S); for (let j = 0; j < S; j++) { let sum = 0; for (let i = -r; i <= r; i++) sum += a[j * t + ((i + S) % S) * s]; for (let i = 0; i < S; i++) { b[j * t + i * s] = sum / (2 * r + 1); sum += a[j * t + ((i + r + 1) % S) * s] - a[j * t + ((i - r + S) % S) * s]; } } a = b; } return a; };
  const fine = round(raw, 1), wide = round(raw, 3), h = fine.map((v, i) => v * 0.55 + (wide[i] - 0) * 4.2);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, q = i * 4, dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)], dy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
    out[q] = clamp(127.5 - dx * 420, 0, 255); out[q + 1] = clamp(127.5 - dy * 420, 0, 255); out[q + 2] = hash(i + 9) * 255; out[q + 3] = 255;
  }
  return out;
}

export function mount(root, options = {}) {
  let o = { paint: '#101316', cool: '#12746b', warm: '#e8961f', size: 100, stay: 4, amount: 100, ...options };
  const off = new AbortController(), on = (t, n, f, x) => t.addEventListener(n, f, { signal: off.signal, ...x });
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'mt-heat-touch__paint' });
  canvas.setAttribute('aria-hidden', 'true');
  const hand = Object.assign(document.createElement('div'), { className: 'mt-heat-touch__hand', tabIndex: 0 });
  hand.setAttribute('role', 'application');
  hand.setAttribute('aria-label', 'A picture under heat-sensitive paint. Hold Enter to warm it, arrow keys move the warm spot.');
  root.append(hand);

  let media = null, gl = null, prog = null, U = {}, tex = null, buf = null, inks = null;
  let W = 0, H = 0, dpr = 1, cw = 0, ch = 0, fit = null, cell = 2, gw = 0, gh = 0, heat = null, next = null, mark = null, both = null, printed = null;
  let box = null;                                  // the part of the map that is warm: [x0, y0, x1, y1]
  let ready = false, broken = false, dead = false, seen = false, started = false, live = false, stale = true, raf = 0, last = 0;
  let rest = 0, from = 0, clock = 0, away = 0;     // the print that is there when nobody touches: how warm it is
  let here = null, was = null, held = null, stamp = null; // the pointer; where it was; the warm spot of the keyboard; a thumb just pressed on
  const later = () => { if (!raf && !dead && ready) raf = requestAnimationFrame(frame); };

  function pick() {
    let best = null, area = 0;
    for (const m of root.querySelectorAll('img, video, canvas')) { if (m === canvas) continue; const a = m.offsetWidth * m.offsetHeight; if (a > area) { best = m; area = a; } }
    return area >= 48 * 48 ? best : null;
  }
  const loaded = () => !!media && (media.localName === 'img' ? media.complete && media.naturalWidth > 0 : media.localName === 'video' ? media.readyState >= 2 : media.width > 0);

  // ---- where the picture lies
  function place() {
    const nw = media.offsetWidth, nh = media.offsetHeight; if (nw < 8 || nh < 8) return false;
    W = nw; H = nh; dpr = clamp(devicePixelRatio || 1, 1, 2);
    Object.assign(canvas.style, { left: `${media.offsetLeft}px`, top: `${media.offsetTop}px`, width: `${W}px`, height: `${H}px` });
    cw = Math.round(W * dpr); ch = Math.round(H * dpr); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const m = media, iw = m.naturalWidth || m.videoWidth || m.width || W, ih = m.naturalHeight || m.videoHeight || m.height || H, cs = getComputedStyle(m);
    const f = m.localName === 'canvas' && (!cs.objectFit || cs.objectFit === 'fill') ? 'fill' : cs.objectFit || 'fill';
    let sx = W / iw, sy = H / ih;
    if (f === 'cover') sx = sy = Math.max(sx, sy); else if (f === 'contain') sx = sy = Math.min(sx, sy); else if (f === 'none') sx = sy = 1; else if (f === 'scale-down') sx = sy = Math.min(1, sx, sy);
    const pos = (cs.objectPosition || '50% 50%').split(/\s+/), at = (t, free) => (t === undefined || t === 'center' ? 0.5 * free : t === 'left' || t === 'top' ? 0 : t === 'right' || t === 'bottom' ? free : t.endsWith('%') ? (parseFloat(t) / 100) * free : parseFloat(t) || 0);
    const ox = at(pos[0], W - iw * sx), oy = at(pos[1] ?? pos[0], H - ih * sy);
    fit = { uvA: [1 / (iw * sx), 1 / (ih * sy)], uvB: [-ox / (iw * sx), -oy / (ih * sy)] };
    cell = clamp(Math.sqrt((W * H) / 150000), 1.25, 3.2); gw = Math.ceil(W / cell) + 1; gh = Math.ceil(H / cell) + 1;
    heat = new Float32Array(gw * gh); next = new Float32Array(gw * gh); mark = new Float32Array(gw * gh); both = new Float32Array(gw * gh * 2); box = null;
    printed = null;
    return true;
  }

  // ---- the print of a hand, in centimetres from the wrist
  function printOf() {
    const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); c.width = gw; c.height = gh;
    const out = new Float32Array(gw * gh * 2), big = clamp(o.size, 0, 160) / 100; if (big < 0.05) return out;
    const k = (Math.min(H / 20.2, W / 17.8) * big) / cell, right = clamp((gw - 17.8 * k) / 4, 0, 1.8 * k); // a little right of the middle where there is room
    x.translate(gw / 2 - 0.35 * k + right, gh / 2 + 9.3 * k); x.rotate(0.10); x.scale(k, -k); x.lineCap = x.lineJoin = 'round'; x.fillStyle = x.strokeStyle = '#fff';
    const pad = (px, py, rx, ry, r, a) => { x.globalAlpha = a; x.beginPath(); x.ellipse(px, py, rx, ry, r, 0, TAU); x.fill(); };
    const FINGERS = [[-3.0, 9.0, -11, 8.0, 1.7], [-0.75, 9.7, -2, 8.9, 1.75], [1.55, 9.2, 7, 8.3, 1.7], [3.65, 7.9, 20, 6.7, 1.45]], along = ([fx, fy, deg], d) => [fx + Math.sin((deg * Math.PI) / 180) * d, fy + Math.cos((deg * Math.PI) / 180) * d];
    // the whole hand is lukewarm: near the wall, but not on it
    x.globalAlpha = 0.46;
    x.beginPath(); x.moveTo(-1.6, 0.5); x.bezierCurveTo(-3.3, 1.2, -3.9, 4.6, -3.3, 8.6); x.lineTo(-0.8, 9.3); x.lineTo(1.6, 8.8); x.lineTo(3.7, 7.3); x.bezierCurveTo(4.5, 4.4, 3.6, 1.0, 1.7, 0.4); x.closePath(); x.lineWidth = 0.8; x.fill(); x.stroke();
    for (const f of FINGERS) { x.lineWidth = f[4] * 0.94; x.beginPath(); x.moveTo(...along(f, 0.4)); x.lineTo(...along(f, f[3] - f[4] / 2)); x.stroke(); }
    x.lineWidth = 1.9; x.beginPath(); x.moveTo(-3.0, 3.8); x.quadraticCurveTo(-5.4, 4.9, -7.5, 7.4); x.stroke();
    // the flesh that really pressed: three pads on every finger, two on the thumb, four under the fingers, the two balls of the hand
    for (const f of FINGERS) for (const [d, l, wide, a] of [[0.245, 0.115, 0.45, 0.82], [0.545, 0.105, 0.44, 0.86], [0.852, 0.128, 0.49, 1]]) pad(...along(f, f[3] * d), f[4] * wide, f[3] * l, (-f[2] * Math.PI) / 180, a);
    pad(-7.0, 6.8, 0.98, 1.45, 0.70, 1); pad(-4.75, 4.75, 0.84, 1.15, 0.98, 0.8);
    for (const [px, py, rx, ry, r, a] of [[-2.6, 7.55, 1.12, 0.95, 0.25, 0.9], [-0.65, 8.0, 1.08, 0.92, 0, 0.92], [1.35, 7.6, 1.08, 0.92, -0.15, 0.9], [3.05, 6.45, 0.95, 1.0, -0.4, 0.85]]) pad(px, py, rx, ry, r, a);
    pad(-2.15, 3.5, 1.45, 2.65, 0.36, 1); pad(2.25, 3.2, 1.3, 2.75, -0.10, 1); pad(0.1, 1.55, 1.6, 0.8, 0, 0.55);
    // creases: the skin folds away from the wall
    x.globalCompositeOperation = 'destination-out'; x.lineWidth = 0.26; x.globalAlpha = 0.75;
    x.beginPath(); x.moveTo(-3.5, 6.6); x.bezierCurveTo(-1.2, 6.5, -0.2, 4.0, -0.5, 0.8); x.stroke();
    x.beginPath(); x.moveTo(-3.4, 6.5); x.bezierCurveTo(-1.0, 6.4, 1.2, 5.6, 3.4, 4.1); x.stroke();
    x.beginPath(); x.moveTo(4.1, 5.5); x.bezierCurveTo(2.0, 6.0, 0.4, 6.7, -0.9, 7.1); x.stroke();
    x.globalCompositeOperation = 'source-over';
    const d = x.getImageData(0, 0, gw, gh).data, a = new Float32Array(gw * gh); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
    const near = soften(a, 0.21 * k), far = soften(a, 0.95 * k), n = 2.1 * k; // skin never presses evenly
    for (let j = 0, i = 0; j < gh; j++) for (let q = 0; q < gw; q++, i++) out[i * 2] = (0.78 * near[i] + 0.36 * far[i]) * (1 + 0.10 * Math.sin(q / n + 2.2 * Math.sin(j / n / 1.7)) * Math.sin(j / n * 1.13 + 1.6 * Math.sin(q / n / 1.3 + 2)));
    return out;
  }
  /** A round blur: three running means, there and across. */
  function soften(src, sigma) {
    let a = Float32Array.from(src), b = new Float32Array(src.length); const r = Math.max(1, Math.round(Math.sqrt(sigma * sigma + 0.25)));
    const row = (from_, to, n, m, s, t) => { for (let j = 0; j < m; j++) { let sum = 0; const at = j * t; for (let i = -r; i <= r; i++) if (i >= 0 && i < n) sum += from_[at + i * s]; for (let i = 0; i < n; i++) { to[at + i * s] = sum / (2 * r + 1); if (i - r >= 0) sum -= from_[at + (i - r) * s]; if (i + r + 1 < n) sum += from_[at + (i + r + 1) * s]; } } };
    for (let k = 0; k < 3; k++) { row(a, b, gw, gh, 1, gw); row(b, a, gh, gw, gw, 1); }
    return a;
  }

  // ---- warmth
  const cover = (x, y, r) => { const c = [Math.max(1, Math.floor((x - r) / cell)), Math.max(1, Math.floor((y - r) / cell)), Math.min(gw - 2, Math.ceil((x + r) / cell)), Math.min(gh - 2, Math.ceil((y + r) / cell))]; box = box ? [Math.min(box[0], c[0]), Math.min(box[1], c[1]), Math.max(box[2], c[2]), Math.max(box[3], c[3])] : c; return c; };
  const reach = () => (clamp(Math.min(W, H) / 700, 0.5, 1.15) * clamp(o.size, 45, 140)) / 100;
  /** A warm fingertip at x, y for `sec` seconds. */
  function warmUp(x, y, sec, strong = 2.7) {
    const s = 42 * reach(), [x0, y0, x1, y1] = cover(x, y, s * 2.8);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const dx = (i + 0.5) * cell - x, dy = (j + 0.5) * cell - y, g = Math.exp(-(dx * dx + dy * dy) / (2 * s * s)), q = j * gw + i; if (heat[q] < 1.12) heat[q] += (1.12 - heat[q]) * (1 - Math.exp(-strong * sec * g)); }
  }
  /** The print of a thumb: only the ridges of the skin touch the wall, so only they are really warm. */
  function thumb(x, y, turn) {
    const k = reach() * 1.12, ax = 54 * k, ay = 77 * k, gap = Math.max(9 * k, cell * 3.6), c = Math.cos(turn), s = Math.sin(turn), [x0, y0, x1, y1] = cover(x, y, ay * 1.2);
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const dx = (i + 0.5) * cell - x, dy = (j + 0.5) * cell - y, a = dx * c + dy * s, b = -dx * s + dy * c, e = Math.hypot(a / ax, b / ay); if (e > 1.12) continue;
      const press = 1 - smooth((e - 0.72 - 0.07 * Math.sin(a / 9 + b / 13)) / 0.30), up = b + ay * 0.16, w = 2.6 * k * Math.sin(a / (15 * k) + 1 + up / (40 * k)) + 2.2 * k * Math.sin(up / (19 * k) - a / (34 * k));
      const r = Math.hypot(a * 1.22 + w, up * (up > 0 ? 0.74 : 1.06) + w * 0.6) + (gap * Math.atan2(up, a * 1.22)) / TAU, line = 0.5 + 0.5 * Math.cos((TAU * r) / gap), // one long line that winds outwards
        q = j * gw + i;
      mark[q] = Math.max(mark[q], press * (0.10 + 1.12 * smooth(line * 1.15))); heat[q] *= 1 - 0.92 * press;
    }
  }
  /** One step of time: heat runs to its neighbours and leaks away. Returns how much is left. */
  function flow(dt) {
    if (!box) return 0;
    const tau = clamp(o.stay, 0.5, 20) / 1.93, scale = clamp(Math.min(W, H) / 700, 0.4, 1.4), all = (dt * 70 * scale * scale) / (cell * cell), n = Math.max(1, Math.ceil(all / 0.2)), k = all / n, keep = Math.exp(-dt / n / tau), fade = Math.exp(-dt / n / (tau * 0.85)), melt = Math.min(0.03, k * 0.05);
    let most = 0;
    for (let s = 0; s < n; s++) {
      box = [Math.max(1, box[0] - 1), Math.max(1, box[1] - 1), Math.min(gw - 2, box[2] + 1), Math.min(gh - 2, box[3] + 1)]; most = 0;
      for (const [from_, amount, stay] of [[heat, k, keep], [mark, melt, fade]]) {
        for (let y = box[1]; y <= box[3]; y++) for (let x = box[0], q = y * gw + x; x <= box[2]; x++, q++) { const v = from_[q], t = (v + amount * (from_[q - 1] + from_[q + 1] + from_[q - gw] + from_[q + gw] - 4 * v)) * stay; next[q] = t; if (t > most) most = t; }
        for (let y = box[1]; y <= box[3]; y++) from_.set(next.subarray(y * gw + box[0], y * gw + box[2] + 1), y * gw + box[0]);
      }
    }
    if (most < 0.012) { heat.fill(0); mark.fill(0); box = null; return 0; }
    return most;
  }

  // ---- WebGL
  function map(unit, smoothly, wrap) {
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smoothly ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    return t;
  }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) return false;
    const mk = (type, s_) => { const s = gl.createShader(type); gl.shaderSource(s, s_); gl.compileShader(s); gl.attachShader(prog, s); return s; };
    prog = gl.createProgram(); prog.parts = [mk(gl.VERTEX_SHADER, VERT), mk(gl.FRAGMENT_SHADER, FRAG)]; gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    for (let i = 0, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS); i < n; i++) { const q = gl.getActiveUniform(prog, i).name; U[q] = gl.getUniformLocation(prog, q); }
    buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    tex = { heat: map(0), hand: map(1), photo: map(2, true), skin: map(3, true, true) }; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, skinOf()); gl.generateMipmap(gl.TEXTURE_2D);
    gl.useProgram(prog); ['heat', 'hand', 'photo', 'skin'].forEach((n, i) => gl.uniform1i(U[n], i));
    return true;
  }
  const send = (unit, t, data) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16F, gw, gh, 0, gl.RG, gl.FLOAT, data); };
  function photo() {
    if (!stale) return true;
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex.photo);
    try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, media); gl.generateMipmap(gl.TEXTURE_2D); stale = false; return true; } catch { return false; }
  }
  /** The five colours of the paint. On a page with its own colours the paint is its darkest one and the last band its accent. */
  function colours() {
    const cs = getComputedStyle(root), token = (n) => cs.getPropertyValue(n).trim(), page = token('--mt-surface') && token('--mt-ink');
    let paint = lab(o.paint), cool = lab(o.cool), warm = lab(o.warm);
    if (page) {
      const a = lab(token('--mt-surface')), b = lab(token('--mt-ink')), d = a[0] < b[0] ? a : b, k = Math.min(1, 0.24 / Math.max(0.01, d[0])), accent = token('--mt-accent') ? lab(token('--mt-accent')) : warm;
      paint = d.map((v) => v * k); if (Math.hypot(accent[1], accent[2]) > 0.05) { warm = [clamp(accent[0], 0.58, 0.80), accent[1], accent[2]]; cool = [0.44, accent[1] * 0.45 - 0.045, accent[2] * 0.45 - 0.012]; }
    }
    inks = { paint, deep: blend(paint, cool, 0.36), cool, ember: [warm[0] * 0.74, warm[1] + 0.055, warm[2] * 0.80], warm, pale: [Math.min(0.93, warm[0] + 0.13), warm[1] * 0.45, warm[2] * 0.84] };
  }
  function draw() {
    photo(); if (!inks) colours();
    if (!printed) { printed = printOf(); send(1, tex.hand, printed); }
    for (let i = 0; i < heat.length; i++) { both[i * 2] = heat[i]; both[i * 2 + 1] = mark[i]; }
    send(0, tex.heat, both);
    gl.viewport(0, 0, cw, ch); for (const n of ['paint', 'deep', 'cool', 'ember', 'warm', 'pale']) gl.uniform3f(U[n], ...inks[n]);
    gl.uniform2f(U.dim, cw, ch); gl.uniform2f(U.uvA, ...fit.uvA); gl.uniform2f(U.uvB, ...fit.uvB); gl.uniform2f(U.count, gw, gh);
    gl.uniform1f(U.dpr, dpr); gl.uniform1f(U.cell, cell); gl.uniform1f(U.rest, rest); gl.uniform1f(U.amt, clamp(o.amount / 100, 0, 1));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // ---- time
  const COMES = 1350, ebb = (dt) => { rest *= Math.exp(-dt / (clamp(o.stay, 0.5, 20) / 1.93)); if (rest < 0.004) rest = 0; };
  function frame(now) {
    raf = 0; if (dead || broken) return;
    const dt = clamp(now - (last || now - 16), 1, 50) / 1000; last = now; let move = false;
    if (live && seen && loaded()) { stale = true; move = true; }
    if (stamp && ((now - stamp.t > 2600 && !calm()) || !here || Math.hypot(here.x - stamp.x, here.y - stamp.y) > 16)) stamp = null;
    const touch = held || here;
    if (calm()) { // no cooling to watch: a warm spot goes with the hand, the print stays
      heat.fill(0); box = null; rest = 1; clock = 0; if (!stamp) mark.fill(0); if (touch && !stamp) warmUp(touch.x, touch.y, 1.2); was = touch; last = 0; draw(); if (live) later(); return;
    }
    if (touch && stamp) { was = { x: touch.x, y: touch.y }; away = now; clock = 0; ebb(dt); move = true; } // a thumb was pressed on: nothing blurs its ridges until it moves
    else if (touch) {
      const a = was || touch, n = clamp(Math.ceil(Math.hypot(touch.x - a.x, touch.y - a.y) / (13 * reach())), 1, 24);
      for (let i = 1; i <= n; i++) warmUp(a.x + ((touch.x - a.x) * i) / n, a.y + ((touch.y - a.y) * i) / n, dt / n + (n > 1 ? 0.012 : 0), touch.press ? 5 : 2.7);
      was = { x: touch.x, y: touch.y }; away = now; clock = 0; ebb(dt); move = true;
    }
    if (flow(dt) > 0) move = true;
    if (!touch) {
      // nobody is there: after a while the print of the hand comes back
      if (!clock && rest < 1 && now - away > 1500) { clock = now; from = rest; }
      if (clock) { const t = (now - clock) / COMES; rest = from + (1 - from) * smooth(t); if (t >= 1) { rest = 1; clock = 0; } move = true; } else if (rest < 1) { ebb(dt); move = true; }
    }
    draw(); if (move) later(); else last = 0;
  }
  function run() { if (!ready) return; heat.fill(0); mark.fill(0); box = null; if (calm()) { rest = 1; clock = 0; } else { rest = 0; from = 0; clock = performance.now() + 60; } later(); }
  function arrive() { if (!ready || started || !seen) return; started = true; run(); }

  // ---- start and changes
  const fail = () => { broken = true; canvas.remove(); };
  function build() {
    if (dead || broken || !loaded() || !place()) return;
    if (!gl && !setup()) { fail(); return; }
    stale = true; if (!photo()) { fail(); return; }
    canvas.style.display = o.amount > 0 ? '' : 'none'; ready = true; if (started) { rest = 1; later(); } else { rest = 0; draw(); arrive(); }
  }
  function adopt() {
    const m = pick(); if (m === media) return;
    if (media) size.unobserve(media);
    canvas.remove(); media = m; ready = false; started = false; if (!m) return;
    m.after(canvas); size.observe(m); live = m.localName === 'video' ? !m.paused : m.localName === 'canvas';
    if (m.localName === 'video') for (const n of ['play', 'pause', 'ended', 'seeked', 'loadeddata']) on(m, n, () => { live = !media.paused; if (!ready) build(); else { stale = true; later(); } });
    on(m, 'load', build);
    if (m.localName === 'img' && m.decode) m.decode().then(build, build); else build();
  }

  // ---- hand and keys
  const spot = (e) => { const r = canvas.getBoundingClientRect(); return { x: ((e.clientX - r.left) / (r.width || 1)) * W, y: ((e.clientY - r.top) / (r.height || 1)) * H, press: e.buttons > 0 }; };
  const busy = (t) => { const a = t.closest?.('a, button, input, select, textarea, summary, [role="button"], [contenteditable]'); return !!a && a !== root; };
  on(root, 'pointermove', (e) => { if (!ready || o.amount <= 0) return; if (!here) was = null; here = spot(e); later(); });
  on(root, 'pointerdown', (e) => { if (!ready || o.amount <= 0 || e.button > 0 || busy(e.target)) return; const p = spot(e), dx = was ? p.x - was.x : 0; thumb(p.x, p.y, clamp(dx / 60, -0.5, 0.5) - 0.22); here = p; stamp = { x: p.x, y: p.y, t: performance.now() }; later(); });
  on(root, 'pointerup', (e) => { if (e.pointerType === 'touch') { here = was = null; } else if (here) here.press = false; });
  for (const n of ['pointerleave', 'pointercancel']) on(root, n, () => { here = was = null; later(); });
  on(root, 'dragstart', (e) => { if (e.target === media) e.preventDefault(); });
  on(hand, 'keydown', (e) => {
    const by = { ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowUp: [0, -1] }[e.key]; if (!ready || !(by || e.key === 'Enter' || e.key === ' ')) return;
    const at = held || hand.at || { x: W / 2, y: H / 2 }; held = { x: clamp(at.x + (by ? by[0] * 26 : 0), 0, W), y: clamp(at.y + (by ? by[1] * 26 : 0), 0, H), press: true }; hand.at = held; if (!was) was = held; e.preventDefault(); later();
  });
  const cold = () => { held = null; if (!here) was = null; later(); };
  on(hand, 'keyup', cold); on(hand, 'blur', cold);

  // ---- keeping up with the page
  const size = new ResizeObserver(() => { if (!media) return; if (!ready) { build(); return; } if (media.offsetWidth === W && media.offsetHeight === H && dpr === clamp(devicePixelRatio || 1, 1, 2)) return; if (place()) later(); });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { arrive(); if (live) later(); } }, { threshold: 0.2 });
  let wait = 0;
  const ours = (n) => n === canvas || n === hand;
  const watch = new MutationObserver((l) => { if (l.every((r) => ours(r.target) || [...r.addedNodes, ...r.removedNodes].every(ours))) return; cancelAnimationFrame(wait); wait = requestAnimationFrame(adopt); });
  size.observe(root); sight.observe(root); watch.observe(root, { subtree: true, childList: true });
  on(canvas, 'webglcontextlost', (e) => { e.preventDefault(); fail(); });
  adopt();

  return {
    update(next_) {
      const old = o; o = { ...o, ...next_ }; inks = null; if (!ready) { adopt(); return; }
      if (o.size !== old.size) printed = null;
      if (!clock && !here && !held) rest = 1;
      canvas.style.display = o.amount > 0 ? '' : 'none'; later();
    },
    replay: run,
    destroy() {
      dead = true; off.abort(); size.disconnect(); sight.disconnect(); watch.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(wait);
      if (gl) { for (const t of Object.values(tex)) gl.deleteTexture(t); gl.deleteBuffer(buf); for (const s of prog.parts) gl.deleteShader(s); gl.deleteProgram(prog); gl.getExtension('WEBGL_lose_context')?.loseContext(); }
      canvas.remove(); hand.remove();
    },
  };
}
