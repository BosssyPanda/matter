// A signwriter's fascia, drawn on the graphics card. The letters become a field of distances once; everything else reads it:
// a matt rim, a mirror centre, leaves of gold with their seams, a dark line, a block shade in two tones, a shadow on the board behind.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const boxOf = (el) => { const c = getComputedStyle(el); return [parseFloat(c.width) || el.offsetWidth, parseFloat(c.height) || el.offsetHeight]; };
const LEAF = 74;                                  // side of a gold leaf in px
const LAY = 1500;                                 // laying all of them, ms

const VS = '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uSize, uLook, uPtr; uniform float uPx, uU, uLen, uRim, uLay, uGlint, uWear, uLeaf, uDark;
uniform vec3 uGlass, uShadeA, uShadeB; uniform sampler2D uField, uInk, uStreet;
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float h2(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + 1.), f.x), f.y); }
float field(vec2 p) { return texture(uField, p / uSize).r; }                     // px from the edge, plus inside
vec2 slope(vec2 p) { const float e = 1.5; vec2 g = vec2(field(p + vec2(e, 0.)) - field(p - vec2(e, 0.)), field(p + vec2(0., e)) - field(p - vec2(0., e))); return g / max(length(g), 1e-4); }
vec3 street(vec2 uv, float blur) { uv.x = abs(mod(uv.x, 2.) - 1.); return pow(textureLod(uStreet, vec2(uv.x, clamp(uv.y, .02, .98)), blur).rgb, vec3(2.2)); }
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 gold(float l) {
  vec3 c = mix(vec3(.040, .014, .002), vec3(.36, .150, .020), smoothstep(0., .30, l));
  c = mix(c, vec3(.88, .50, .115), smoothstep(.24, .62, l)); return mix(c, vec3(1.15, .98, .66), smoothstep(.6, 1.1, l));
}
const vec2 FALL = vec2(-.70711, .70711);                                          // the shade falls down and to the left
/** The letters pushed along FALL: distance to that solid shape, and where the ray first meets the letter. */
vec2 solid(vec2 p, float len, float steps) { float best = -1e3, at = 0.; for (float i = 0.; i <= steps; i++) { float t = len * i / steps; float d = field(p - FALL * t); if (d > best) { best = d; at = t; } if (d > .8) { at = t; best = max(best, d); break; } } return vec2(best, at); }

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y / uPx - gl_FragCoord.y) * uPx; float aa = max(uPx * .75, .55);
  vec2 w = p / uSize - .5; float d = field(p); vec4 ink = texture(uInk, p / uSize);
  // the board behind the glass
  vec3 c = uGlass * (1.12 - .5 * dot(w, w) * 1.6) * (.94 + .12 * n2(p * vec2(.006, .05)));
  vec2 far = vec2(13., 15.) * uU - uLook * 7. * uU; float sh = solid(p - far, uLen, 6.).x; c *= 1. - .72 * smoothstep(-15. * uU, 9. * uU, sh);

  // the drawn border and the ribbon
  if (ink.b > .004) { vec3 cloth = uShadeA * (.35 + 1.1 * ink.a) * (.93 + .14 * n2(p * vec2(.4, .05))); c = mix(c, cloth, ink.b); }
  // the painted shade: two tones, brushed along its own direction, one hard line at every corner
  vec2 s = solid(p, uLen, 16.); float cover = smoothstep(-aa, aa, s.x + .4);
  if (cover > .002 && d < 1.) {
    vec2 g = -slope(p - FALL * s.y); float left = smoothstep(-.10, .10, -g.x - g.y * .92);
    float brush = n2(vec2(dot(p, vec2(.7, .7)) * .55, dot(p, FALL) * .03)); vec3 tone = mix(uShadeB, uShadeA, left) * (.84 + .3 * brush) * (1.08 - .3 * s.y / max(uLen, 1.));
    c = mix(c, tone, cover);
  }
  float line = smoothstep(-2.7 * uU - aa, -2.7 * uU + aa, d); c = mix(c, vec3(.006, .005, .005), line);

  // gold: every leaf is a square of its own that mirrors the street a little differently
  float bright = 0.; vec3 au = vec3(0.); float inLetter = smoothstep(-aa, aa, d); float drawn = max(ink.r, ink.g);
  if (inLetter > .002 || drawn > .004) {
    vec2 q = p / (uLeaf * uU); q.x += h1(floor(q.y) + 3.) * .8; vec2 id = floor(q), f = fract(q); float rag = (n2(p * .24) - .5) * .035;
    float lap = 1. - smoothstep(.052, .066, min(f.x, f.y) + rag); float hair = smoothstep(.016, .0, abs(min(f.x, f.y) + rag - .06));
    vec2 tilt = (vec2(h2(id), h2(id + 7.3)) - .5) * .085; float tone = (h2(id + 2.7) - .5) * .16;
    vec2 wob = (vec2(n2(p * .013), n2(p * .013 + 9.)) - .5) * .11 + (vec2(n2(p * .06), n2(p * .06 + 4.)) - .5) * .016;
    vec2 uv = vec2(.5 + w.x * .8 - uLook.x * .22, .5 + w.y * .86 - uLook.y * .1) + tilt + wob;
    float mirror = lum(street(uv, 2.2)) * 1.5 + .13;
    // a glint runs with the pointer
    float band = dot(p - uPtr, vec2(.94, -.34)) / (30. * uU) + (h2(id + 5.) - .5) * 1.4; float glint = exp(-band * band) * uGlint * (.55 + .6 * h2(id + 11.));
    float centre = mirror + tone + lap * .07 - hair * .16 + glint;
    // matt rim, a fine line, burnished centre
    vec2 g = slope(p); float rise = 1. - smoothstep(0., uRim, d); float rim = .50 - .24 * dot(g, vec2(.62, .78)) * (.35 + .65 * rise) + (h2(floor(p / .9)) - .5) * .11 + tone * .5 + glint * .35;
    float cut = smoothstep(uRim - aa, uRim + aa, d); bright = mix(rim, centre, cut); bright -= .34 * (1. - smoothstep(.5 * uU, 1.3 * uU, abs(d - uRim)));
    if (drawn > .004 && inLetter < .5) bright = (ink.g > ink.r ? .92 : .56) + .4 * (mirror - .2) + glint * .8 + tone * .4;
    // age: pinholes and rubbed places
    float hole = smoothstep(.80 - .32 * uWear, .84 - .3 * uWear, n2(p * .33) * .55 + n2(p * .9 + 3.) * .45) * smoothstep(.45, .75, n2(p * .02 + 5.) + uWear * .3 - .1) * step(.001, uWear) * (1. - .8 * step(inLetter, .5));
    au = gold(bright) * mix(vec3(1.), .75 + 1.3 * street(uv, 3.), .16);
    // laid leaf by leaf: it drops, flares and lies still
    float turn = clamp((id.x * uLeaf * uU / uSize.x) * .52 + (id.y * uLeaf * uU / uSize.y) * .16 + h2(id + 21.) * .2, 0., .86); float laid = clamp((uLay - turn) / .1, 0., 1.);
    float there = step(.001, laid) * smoothstep(0., .25, laid); vec2 e = abs(f - .5); float on = there * step(max(e.x, e.y), .5 * (1.1 - .1 * (1. - laid) * 4.));
    au += vec3(1., .86, .5) * pow(1. - laid, 2.) * there * .9; vec3 bole = vec3(.16, .030, .012) * (.8 + .4 * n2(p * .08)); au = mix(bole, au, on * (1. - hole * .85));
    if (ink.g > ink.r) au = mix(au, vec3(.022, .009, .004), uDark); if (inLetter > .002) c = mix(c, au, inLetter); if (drawn > .004) c = mix(c, au, drawn * (1. - inLetter));
  }
  // the street stands faintly in the glass in front of everything
  vec2 gv = vec2(.5 + w.x * .46 + uLook.x * .12 + .2, .47 + w.y * .6 + uLook.y * .06); vec3 front = street(gv, 2.7); float sheen = smoothstep(.35, 0., abs(w.x + w.y * .42 + .22 - uLook.x * .3)) * .5 + .5;
  c += front * vec3(.62, .78, 1.) * .075 * sheen * (1. - .55 * inLetter);
  c = c / (1. + max(lum(c) - .75, 0.) * .4); c = pow(max(c, 0.), vec3(1. / 2.2)); o = vec4(c + (h2(gl_FragCoord.xy) - .5) / 200., 1.);
}`;

/* ---------- distances (Felzenszwalb), cut into slices ---------- */
function* distances(alpha, w, h) {
  const INF = 1e9; const out = new Float32Array(w * h); const inn = new Float32Array(w * h);
  for (let i = 0; i < alpha.length; i++) { const a = alpha[i]; out[i] = a >= 1 ? 0 : a <= 0 ? INF : Math.max(0, 0.5 - a) ** 2; inn[i] = a >= 1 ? INF : a <= 0 ? 0 : Math.max(0, a - 0.5) ** 2; }
  const n = Math.max(w, h); const f = new Float32Array(n); const v = new Int32Array(n); const z = new Float32Array(n + 1);
  const run = (g, at, step, len) => {
    for (let q = 0; q < len; q++) f[q] = g[at + q * step]; let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    for (let q = 0, m = 0; q < len; q++) { while (z[m + 1] < q) m++; const r = v[m]; g[at + q * step] = f[r] + (q - r) * (q - r); }
  };
  for (const g of [out, inn]) { for (let x = 0; x < w; x++) { run(g, x, w, h); if (x % 60 === 59) yield; } for (let y = 0; y < h; y++) { run(g, y * w, 1, w); if (y % 40 === 39) yield; } }
  const d = new Float32Array(w * h); for (let i = 0; i < d.length; i++) d[i] = Math.sqrt(inn[i]) - Math.sqrt(out[i]); return d;
}

/* ---------- the street at dusk that the gold mirrors ---------- */
function paintStreet() {
  const W = 768; const H = 256; const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); let s = 11; const r = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  let g = x.createLinearGradient(0, 0, 0, H * 0.6); g.addColorStop(0, '#20365c'); g.addColorStop(0.45, '#8f86a0'); g.addColorStop(0.78, '#ffb469'); g.addColorStop(1, '#ffe7b0'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++) { x.fillStyle = `rgba(255,${190 + r() * 40 | 0},${130 + r() * 60 | 0},.28)`; x.beginPath(); x.ellipse(r() * W, H * (0.16 + r() * 0.26), 60 + r() * 90, 4 + r() * 7, 0, 0, 7); x.fill(); }
  g = x.createLinearGradient(0, H * 0.6, 0, H); g.addColorStop(0, '#5a3a2a'); g.addColorStop(0.25, '#2a1d1c'); g.addColorStop(1, '#0c0a0d'); x.fillStyle = g; x.fillRect(0, H * 0.6, W, H * 0.4);
  for (let px = -10; px < W;) { const w = 34 + r() * 52; const top = H * (0.24 + r() * 0.2) + (Math.abs(px - W * 0.55) < 70 ? 60 : 0); x.fillStyle = ['#2b1c22', '#3a2420', '#201a26', '#33241c'][(r() * 4) | 0]; x.fillRect(px, top, w - 1, H * 0.62 - top); if (r() < 0.6) { x.beginPath(); x.moveTo(px, top); x.lineTo(px + w / 2, top - 12 - r() * 14); x.lineTo(px + w - 1, top); x.fill(); }
    for (let yy = top + 10; yy < H * 0.55; yy += 17) for (let xx = px + 6; xx < px + w - 9; xx += 13) if (r() < 0.5) { x.fillStyle = r() < 0.8 ? '#ffc56a' : '#fff0c2'; x.fillRect(xx, yy, 6, 9); } px += w; }
  for (let i = 0; i < 7; i++) { const lx = 40 + i * 112 + r() * 24; const ly = H * (0.42 + r() * 0.06); x.fillStyle = '#120d10'; x.fillRect(lx - 1, ly, 2, H * 0.24); const q = x.createRadialGradient(lx, ly, 0, lx, ly, 30); q.addColorStop(0, '#ffffff'); q.addColorStop(0.18, '#ffe9b0'); q.addColorStop(0.5, 'rgba(255,190,90,.4)'); q.addColorStop(1, 'rgba(255,170,70,0)'); x.fillStyle = q; x.fillRect(lx - 30, ly - 30, 60, 60); x.fillStyle = 'rgba(255,205,120,.34)'; x.fillRect(lx - 5, H * 0.66, 10, H * 0.24); }
  return c;
}

export function mount(root, options = {}) {
  let o = { length: 100, wear: 20, ...options }; const q = (n) => root.querySelector(`.mt-gilded-shopfront__${n}`);
  const canvas = q('glass'); const title = q('title'); const small = q('line'); const key = q('key');
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); const off = new AbortController(); const on = (t, e, f, x) => t.addEventListener(e, f, { signal: off.signal, ...x });
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true }); const at = new Map();
  let W = 0; let H = 0; let dpr = 1; let dead = false; let prog = null; let job = 0; let frame = 0; let ready = false; let seen = false; let shown = false; let layFrom = 0; let look = null; let said = ''; let unit = 1; let len = 20; let rim = 6; let T = [];
  const eye = { x: 0, y: 0, tx: 0, ty: 0, gx: -400, gl: 0, tg: 0 };
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgb = (css) => { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = css || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [0, 1, 2].map((i) => (d[i] / 255) ** 2.2); };
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  function colours() {
    const cs = getComputedStyle(root); const v = (n) => rgb(cs.getPropertyValue(n).trim()); let g = v('--glass'); let a = v('--shade'); const l = lum(g); if (l > 0.25) g = a.map((x) => x * (0.016 / Math.max(lum(a), 0.016))); else if (l > 0.03) g = g.map((x) => x * (0.03 / l));   // gold needs a dark pane, whatever page it hangs on
    let b = v('--side'); const la = lum(a); if (la < 0.09) a = a.map((x) => x + (0.09 - la)); if (la > 0.42) a = a.map((x) => x * (0.42 / la)); const lb = lum(b); if (lb < 0.03) b = b.map((x) => x + 0.03 - lb); if (lb > 0.12) b = b.map((x) => x * (0.12 / lb));
    look = { g, a, b, dark: lum(a) > 0.2 ? 1 : 0 };
  }
  const U = (n) => { if (!at.has(n)) at.set(n, gl.getUniformLocation(prog, n)); return at.get(n); };
  function build() {
    const sh = (t, c) => { const s = gl.createShader(t); gl.shaderSource(s, c); gl.compileShader(s); return s; }; prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    T = [0, 1, 2].map((i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, i === 2 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; });
    gl.activeTexture(gl.TEXTURE2); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, paintStreet()); gl.generateMipmap(gl.TEXTURE_2D); ['uField', 'uInk', 'uStreet'].forEach((n, i) => gl.uniform1i(U(n), i)); return true;
  }

  /* ----- the drawn border: a swelling line that rolls up at the corners ----- */
  function border(x, k, inset, ribbon) {
    const stroke = (pts) => { x.beginPath(); const L = []; const R = []; pts.forEach(([a, b, w], i) => { const [c, d] = pts[Math.min(i + 1, pts.length - 1)]; const [e, f] = pts[Math.max(i - 1, 0)]; const l = Math.hypot(c - e, d - f) || 1; const nx = -(d - f) / l * w / 2; const ny = (c - e) / l * w / 2; L.push([a + nx, b + ny]); R.push([a - nx, b - ny]); }); L.concat(R.reverse()).forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fill(); };
    const drop = (ax, ay, bx, by, w) => { const l = Math.hypot(bx - ax, by - ay); const nx = -(by - ay) / l; const ny = (bx - ax) / l; const mx = ax + (bx - ax) * 0.68; const my = ay + (by - ay) * 0.68; x.beginPath(); x.moveTo(ax, ay); x.bezierCurveTo(ax + (bx - ax) * 0.3 + nx * w * 0.2, ay + (by - ay) * 0.3 + ny * w * 0.2, mx + nx * w, my + ny * w, bx, by); x.bezierCurveTo(mx - nx * w, my - ny * w, ax + (bx - ax) * 0.3 - nx * w * 0.2, ay + (by - ay) * 0.3 - ny * w * 0.2, ax, ay); x.fill(); };
    /** One half of a corner: the outer line runs in, swells and rolls up into a scroll. */
    const half = (mid) => {
      const line = []; const c = [43, 15.5]; const r0 = 15.5; line.push([mid, 0, 3], [96, 0, 3], [70, 0, 3.4]); for (let i = 0; i <= 64; i++) { const t = i / 64; const a = -Math.PI / 2 - t * Math.PI * 3.05; const r = r0 * (1 - t) ** 0.82 * 0.94 + 0.9; line.push([c[0] + Math.cos(a) * r * 1.06, c[1] + Math.sin(a) * r, 3.4 + 2.6 * Math.sin(Math.min(1, t * 2.6) * Math.PI) - 1.3 * t]); } stroke(line); x.beginPath(); x.arc(c[0], c[1], 3.1, 0, 7); x.fill();
      const inn = [[mid, 9, 1.3], [104, 9, 1.3]]; for (let i = 0; i <= 26; i++) { const t = i / 26; const a = -Math.PI / 2 - t * Math.PI * 1.7; const r = 7.5 * (1 - t * 0.72); inn.push([80 + Math.cos(a) * r - 0, 16.5 + Math.sin(a) * r, 1.3 + 1.7 * Math.sin(t * Math.PI)]); } stroke(inn); x.beginPath(); x.arc(79.4, 17, 1.9, 0, 7); x.fill();
      const ten = []; for (let i = 0; i <= 30; i++) { const t = i / 30; ten.push([50 + 78 * t, 30.5 - 9 * Math.sin(t * Math.PI * 0.9) + 2 * t, 0.7 + 3.1 * Math.sin(t * Math.PI) ** 1.4]); } stroke(ten); drop(76, 23.5, 92, 32.5, 3.6);
    };
    for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      x.save(); x.translate(sx > 0 ? inset : W - inset, sy > 0 ? inset : H - inset); x.scale(sx * k, sy * k); const mw = (W / 2 - inset) / k + 1; const mh = (H / 2 - inset) / k + 1; half(sy < 0 && ribbon ? Math.max(100, mw - ribbon / k / 2) : mw); x.save(); x.transform(0, 1, 1, 0, 0, 0); half(mh); x.restore();
      drop(30, 30, 3, 3, 5.2); drop(28, 25, 17, 2, 3.6); drop(25, 28, 2, 17, 3.6); x.beginPath(); x.arc(35, 35, 2.6, 0, 7); x.fill(); x.restore();
    }
  }
  /* ----- everything that is worked out once ----- */
  function* arrange() {
    const cs = getComputedStyle(title); const face = (px) => `${cs.fontWeight} ${px}px ${cs.fontFamily}`; const upper = cs.textTransform === 'uppercase'; const air = 0.035; const words = (title.textContent.trim() || ' ').slice(0, 70); said = title.textContent + small.textContent; const text = upper ? words.toUpperCase() : words;
    unit = clamp(Math.min(H / 368, W / 900), 0.5, 1.5); const k = unit; const inset = Math.round(Math.max(13, 24 * k)); const note = small.textContent.trim(); const hasNote = !!note && H > 236 && W > 420; const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const big = upper ? 1.2 : 1;                       // the first letter of every word stands taller, as on old signs
    const run = (l, px, draw) => { let x = 0; [...l].forEach((ch, i) => { const s = (i === 0 || l[i - 1] === ' ') && big > 1 ? px * big : px; pen.font = face(s); if (draw) draw(ch, x, s); x += pen.measureText(ch).width + air * px; }); return x - air * px; };
    pen.font = face(100); const cap = (pen.measureText('H').actualBoundingBoxAscent || 70) / 100; const box = [W - inset * 2 - 84 * k, H - inset * 2 - (hasNote ? 62 : 34) * k]; const list = text.split(/\s+/); let best = null;
    for (let n = 1; n <= Math.min(3, list.length); n++) { const lines = Array.from({ length: n }, () => []); let m = 0; let sum = 0; for (const wd of list) { if (m < n - 1 && sum + wd.length / 2 > (text.length / n) * (m + 1)) m++; lines[m].push(wd); sum += wd.length + 1; } const set = lines.map((l) => l.join(' ')).filter(Boolean); const wide = Math.max(...set.map((l) => run(l, 100))) + 12; const size = Math.min((box[0] / wide) * 100, (box[1] - (set.length > 1 ? 30 * k : 0)) / (((set.length - 1) * 1.34 + big + 0.13) * cap)); /* more than one line keeps clear of the scrolls */ if (!best || size > best.size * 1.06) best = { size, set }; }
    const capPx = best.size * cap; len = clamp(capPx * 0.105, 5, 34) * (clamp(+o.length || 100, 0, 200) / 100); rim = clamp(capPx * 0.030, 1.6, 8); const lead = capPx * 1.34; const high = lead * (best.set.length - 1) + capPx; const foot = hasNote ? H - inset - 40 * k : H - inset; const head = inset + (best.set.length > 1 ? 32 : 9) * k; const top = head + (foot - head - high - len * 0.7) / 2 + (best.set.length > 1 ? capPx * 0.05 : 0);
    const S = Math.min(1.35, Math.sqrt(760000 / (W * H))); const gw = Math.ceil(W * S); const gh = Math.ceil(H * S); pen.canvas.width = gw; pen.canvas.height = gh; pen.setTransform(gw / W, 0, 0, gh / H, 0, 0); pen.fillStyle = '#fff'; pen.textBaseline = 'alphabetic';
    best.set.forEach((l, i) => { const w = run(l, best.size); const x0 = (W - w) / 2 + len * 0.35; run(l, best.size, (ch, x, s) => { pen.font = face(s); pen.fillText(ch, x0 + x, top + capPx + lead * i + (s > best.size ? capPx * (big - 1) / 2 : 0)); }); }); yield;
    const px = pen.getImageData(0, 0, gw, gh).data; const A = new Float32Array(gw * gh); for (let i = 0; i < A.length; i++) A[i] = px[i * 4 + 3] / 255; yield; const D = yield* distances(A, gw, gh); for (let i = 0; i < D.length; i++) D[i] /= S; yield;
    // border, script and ribbon share one picture: red = gold lines, green = script, blue = cloth, alpha = light on the cloth
    const R = Math.min(dpr, 2); const iw = Math.round(W * R); const ih = Math.round(H * R); const sheet = () => { const c = document.createElement('canvas'); c.width = iw; c.height = ih; const x = c.getContext('2d', { willReadFrequently: true }); x.scale(iw / W, ih / H); x.fillStyle = '#fff'; return x; };
    const X = sheet(); const Y = sheet(); const Z = sheet(); let band = 0;
    if (hasNote) {
      const h = 46 * k; let fs = 40 * k; Y.font = `400 ${fs}px "Pinyon Script", cursive`; let w = Y.measureText(note).width; const max = W - inset * 2 - 250 * k; if (w > max) { fs *= max / w; Y.font = `400 ${fs}px "Pinyon Script", cursive`; w = Y.measureText(note).width; } band = w + 74 * k; const x0 = (W - band) / 2; const y0 = H - inset - h * 0.74; const bend = 5 * k; const tail = 46 * k;
      const body = (c) => { c.beginPath(); c.moveTo(x0, y0 + bend); c.quadraticCurveTo(W / 2, y0 - bend, x0 + band, y0 + bend); c.lineTo(x0 + band, y0 + h + bend); c.quadraticCurveTo(W / 2, y0 + h - bend, x0, y0 + h + bend); c.closePath(); }; const wing = (c, s) => { const a = s < 0 ? x0 : x0 + band; c.beginPath(); c.moveTo(a - s * 20 * k, y0 - 5 * k + bend); c.lineTo(a + s * tail, y0 - 7 * k + bend); c.lineTo(a + s * (tail - 15 * k), y0 + h * 0.42); c.lineTo(a + s * tail, y0 + h - 9 * k + bend); c.lineTo(a - s * 20 * k, y0 + h - 7 * k + bend); c.closePath(); };
      Z.fillStyle = '#5a5a5a'; for (const s of [-1, 1]) { wing(Z, s); Z.fill(); } Z.fillStyle = '#1c1c1c'; for (const s of [-1, 1]) { const a = s < 0 ? x0 : x0 + band; Z.beginPath(); Z.moveTo(a, y0 + h + bend); Z.lineTo(a - s * 20 * k, y0 + h + bend - 1); Z.lineTo(a - s * 20 * k, y0 + h - 7 * k + bend - 6 * k); Z.closePath(); Z.fill(); } const g = Z.createLinearGradient(x0, 0, x0 + band, 0); for (const [t, v] of [[0, 120], [0.14, 205], [0.5, 175], [0.86, 215], [1, 110]]) g.addColorStop(t, `rgb(${v},${v},${v})`); Z.fillStyle = g; body(Z); Z.fill();
      X.strokeStyle = '#fff'; X.lineWidth = 1.7 * k; for (const s of [-1, 1]) { wing(X, s); X.stroke(); } X.globalCompositeOperation = 'destination-out'; body(X); X.fill(); X.globalCompositeOperation = 'source-over'; body(X); X.lineWidth = 2.2 * k; X.stroke(); Y.textAlign = 'center'; Y.textBaseline = 'alphabetic'; Y.fillText(note, W / 2, y0 + h * 0.67); Y.lineWidth = 0.7 * k; Y.strokeStyle = '#fff'; Y.strokeText(note, W / 2, y0 + h * 0.67);
    }
    if (H > 120 && W > 260) { const b = Math.min(k, (H / 2 - inset) / 108, (W / 2 - inset) / 140); border(X, Math.max(0.36, b), inset, hasNote ? band + 100 * k : 0); } yield;
    const a = X.getImageData(0, 0, iw, ih).data; const b = Y.getImageData(0, 0, iw, ih).data; yield; const c = Z.getImageData(0, 0, iw, ih).data; const I = new Uint8Array(iw * ih * 4); for (let i = 0; i < I.length; i += 4) { I[i] = a[i + 3]; I[i + 1] = b[i + 3]; I[i + 2] = c[i + 3]; I[i + 3] = c[i]; } yield;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, gw, gh, 0, gl.RED, gl.FLOAT, D); gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, iw, ih, 0, gl.RGBA, gl.UNSIGNED_BYTE, I);
  }
  function plan() { cancelAnimationFrame(job); const g = arrange(); const work = () => { if (dead) return; const t = performance.now(); let r; do r = g.next(); while (!r.done && performance.now() - t < 6); if (!r.done) { job = requestAnimationFrame(work); return; } ready = true; colours(); if (!shown && seen) lay(); draw(); wake(); }; work(); }

  /* ----- drawing ----- */
  const laid = () => (calm.matches || !layFrom ? 1.2 : clamp((performance.now() - layFrom) / LAY, 0, 1.2));
  function lay() { shown = true; layFrom = calm.matches ? 0 : performance.now(); wake(); }
  function draw() {
    if (!ready || !look || dead) return; const w = Math.round(W * dpr); const h = Math.round(H * dpr); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; } gl.viewport(0, 0, w, h);
    gl.uniform2f(U('uSize'), W, H); gl.uniform1f(U('uPx'), W / w); gl.uniform1f(U('uU'), unit); gl.uniform1f(U('uLen'), len); gl.uniform1f(U('uRim'), rim); gl.uniform1f(U('uLay'), laid()); gl.uniform1f(U('uLeaf'), LEAF); gl.uniform1f(U('uWear'), clamp(+o.wear || 0, 0, 100) / 100); gl.uniform2f(U('uLook'), eye.x, eye.y); gl.uniform2f(U('uPtr'), eye.gx, H / 2 + eye.y * H * 0.5); gl.uniform1f(U('uGlint'), eye.gl); gl.uniform3fv(U('uGlass'), look.g); gl.uniform3fv(U('uShadeA'), look.a); gl.uniform3fv(U('uShadeB'), look.b); gl.uniform1f(U('uDark'), look.dark); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  let last = 0;
  function tick(t) {
    frame = 0; if (dead) return; const dt = clamp((t - last) / 1000, 0.001, 0.05); last = t; const k = 1 - Math.exp(-dt * 9); eye.x += (eye.tx - eye.x) * k; eye.y += (eye.ty - eye.y) * k; const gx = (eye.tx + 1) / 2 * W; eye.gx += (gx - eye.gx) * (1 - Math.exp(-dt * 13)); eye.gl += (eye.tg - eye.gl) * (1 - Math.exp(-dt * 7)); draw();
    if (seen && (laid() < 1.2 || Math.abs(eye.tx - eye.x) + Math.abs(eye.ty - eye.y) > 0.002 || Math.abs(gx - eye.gx) > 0.5 || Math.abs(eye.tg - eye.gl) > 0.004)) frame = requestAnimationFrame(tick);
  }
  function wake() { if (dead || !ready) return; if (calm.matches) { eye.x = eye.tx; eye.y = eye.ty; eye.gx = (eye.tx + 1) / 2 * W; eye.gl = eye.tg; draw(); return; } if (!frame && seen) { last = performance.now(); frame = requestAnimationFrame(tick); } }

  /* ----- hands ----- */
  on(root, 'pointermove', (e) => { const r = root.getBoundingClientRect(); eye.tx = clamp(((e.clientX - r.left) / r.width) * 2 - 1, -1, 1); eye.ty = clamp(((e.clientY - r.top) / r.height) * 2 - 1, -1, 1); if (!eye.tg) eye.gx = (eye.tx + 1) / 2 * W; eye.tg = 1; wake(); });
  on(root, 'pointerleave', () => { eye.tx = eye.ty = 0; eye.tg = 0; wake(); });
  on(key, 'click', () => { if (ready) lay(); });

  /* ----- start ----- */
  function measure() { const [w, h] = boxOf(root); if (w < 20 || h < 20) return false; const same = Math.abs(w - W) < 0.5 && Math.abs(h - H) < 0.5; W = w; H = h; dpr = Math.min(devicePixelRatio || 1, 2); return !same; }
  let sized = 0; const ro = new ResizeObserver(() => { if (!measure()) return; clearTimeout(sized); if (ready) { draw(); sized = setTimeout(plan, 120); } else plan(); });
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && ready) { if (!shown) lay(); wake(); } }, { threshold: 0.05 });
  const flat = !gl || !build(); if (flat) root.dataset.flat = '';
  const f = getComputedStyle(title); if (!flat) { colours(); (document.fonts ? Promise.all([document.fonts.load(`${f.fontWeight} 100px ${f.fontFamily}`, title.textContent || 'A'), document.fonts.load('400 40px "Pinyon Script"')]).catch(() => []) : Promise.resolve()).then(() => { if (dead) return; ro.observe(root); io.observe(root); if (measure()) plan(); }); }

  return {
    update(next = {}) { const long = o.length; o = { ...o, ...next }; if (flat) return; colours(); if (title.textContent + small.textContent !== said || o.length !== long) { if (W) plan(); } else draw(); },
    replay() { if (ready) lay(); },
    destroy() { dead = true; off.abort(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(job); clearTimeout(sized); delete root.dataset.flat; gl?.getExtension('WEBGL_lose_context')?.loseContext(); const fresh = canvas.cloneNode(false); fresh.removeAttribute('width'); fresh.removeAttribute('height'); canvas.replaceWith(fresh); },
  };
}
