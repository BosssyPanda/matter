// A rubber bath mat, much larger than the frame. Its surface is a field of depths with two memories: one lets go at once, the other creeps back.
// The mat is drawn once as a relief (short ribs, a smooth panel with the words, the size and four washing signs, a seam where the halves of the mould meet, a rib that did not fill)
// and lit live: what is pressed flattens, its edge rises, and the one place that feet have worn smooth shines.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const FULL = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
// a, b: where a weight was and is; its width, its depth, how much of the dent creeps back, how much waits for the first touch
const SINK = `#version 300 es
precision highp float; uniform sampler2D was; uniform vec4 a[2], b[2], keep; out vec4 o;
void main() {
  vec2 p = gl_FragCoord.xy * 2.; vec4 d = texelFetch(was, ivec2(gl_FragCoord.xy), 0); d.x *= keep.x; d.y = max(0., d.y * keep.y - keep.w); d.z *= keep.z;
  for (int i = 0; i < 2; i++) { if (b[i].y <= 0.) continue; vec2 q = p - a[i].xy, s = a[i].zw - a[i].xy; float t = length(q - s * clamp(dot(q, s) / max(dot(s, s), 1e-4), 0., 1.)) / b[i].x; if (t >= 1.) continue;
    float f = 1. - t * t * (3. - 2. * t), need = max(0., b[i].y * f - d.x - d.y - d.z); d += need * vec4(1. - b[i].z - b[i].w, b[i].z, b[i].w, 0.); float turn = d.x * .06 * f; d.x -= turn; d.y += turn; }
  o = d;
}`;
// sc: how far each channel is smeared (the words softly, the ribs less, the fine marks hardly)
const SMEAR = `#version 300 es
precision highp float; uniform sampler2D from; uniform vec4 way; uniform vec3 sc; out vec4 o; // way: one step, size of the picture
void main() { vec2 at = gl_FragCoord.xy / way.zw; vec3 s = vec3(0.); float w = 0.; for (int i = -9; i < 10; i++) { float g = exp(-float(i * i) / 34.), k = float(i); s += g * vec3(texture(from, at + way.xy * k * sc.x).x, texture(from, at + way.xy * k * sc.y).y, texture(from, at + way.xy * k * sc.z).z); w += g; } o = vec4(s / w, 1.); }`;
const LOOK = `#version 300 es
precision highp float; uniform sampler2D sim, sag, mat, wear; uniform vec4 size, look; uniform vec3 base; out vec4 o; // size: width, height, pixels per unit, scale. look: letters, grain, worn, ribs
const vec3 L = vec3(-.545, .585, .600);
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float lump(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(rnd(i), rnd(i + vec2(1., 0.)), f.x), mix(rnd(i + vec2(0., 1.)), rnd(i + 1.), f.x), f.y); }
vec2 bumps(vec2 q) { return vec2(lump(q + vec2(.35, 0.)) - lump(q - vec2(.35, 0.)), lump(q + vec2(0., .35)) - lump(q - vec2(0., .35))); }
float bar(float v, float a, float b, float s) { return smoothstep(a - s, a + s, v) * (1. - smoothstep(b - s, b + s, v)); }
// the window over the mat, as far as polished rubber gives it back: a big window with bars at the upper left and a strip of light at the right
float glare(vec3 r) { float t = clamp(r.z, 0., 1.); vec2 q = r.xy / max(t, .10); float w = bar(q.x, -1.9, -.42, .5) * bar(q.y, -.62, .74, .5) * (1. - .85 * bar(q.x, -1.12, -1.04, .03)) * (1. - .85 * bar(q.y, .04, .12, .03)), s = bar(q.x, 1.15, 1.75, .3) * bar(q.y, -1.8, 1.1, .5); return w + .4 * s; }
float deep(vec2 p) { vec3 d = texture(sim, p / size.xy).xyz; return d.x + d.y + d.z; }
// height: words and signs, the ribs, the fine marks (signed: a pit is below the ground), all flattened where the rubber is pressed
float H(vec2 p) { vec2 uv = p / size.xy; float U = size.w, d = deep(p), sq = exp(-d / (9. * U)); vec3 M = texture(mat, uv).xyz;
  return M.x * look.x * mix(.46, 1., sq) + (M.z - .502) * 2. * look.x * .36 * mix(.6, 1., sq) + M.y * look.w * mix(.38, 1., sq) + .62 * texture(sag, uv).x - d; }
void main() {
  vec2 p = gl_FragCoord.xy / size.z, uv = p / size.xy; float U = size.w, h = H(p), d = deep(p), e = .8; vec2 g = vec2(H(p + vec2(e, 0.)) - H(p - vec2(e, 0.)), H(p + vec2(0., e)) - H(p - vec2(0., e))) / (2. * e);
  float wr = texture(wear, uv).x * look.z; vec2 q = p / U * .62;
  g += (bumps(q) + .8 * bumps(q * 2.03 + 9.)) * look.y * (1. - wr); // the grain of the mould, rubbed away where it is worn
  g += wr * .11 * bumps(p / U * .013 + vec2(4., 1.)); // the polished place is not flat, it swells a little
  vec3 N = normalize(vec3(-g, 1.)); float hit = 0.; for (int i = 1; i < 9; i++) { float t = float(i * i) * .95 * U; hit = max(hit, (H(p + normalize(L.xy) * t) - h - t * .75) / (3. * U + t * .42)); }
  float hollow = clamp((d - texture(sag, uv).x) / (24. * U), 0., 1.), sun = 1. - .82 * smoothstep(0., 1.25, hit), dif = clamp((dot(N, L) + .20) / 1.20, 0., 1.), fall = mix(1.10, .80, clamp(p.x / size.x * .62 + (1. - p.y / size.y) * .52, 0., 1.));
  vec3 warm = base * base * vec3(1.15, .75, .70), Hh = normalize(L + vec3(0., 0., 1.)); float nh = max(dot(N, Hh), 0.);
  vec3 c = base * .30 * (1. - .70 * hollow) + base * 1.02 * dif * sun * fall + warm * (.10 + .34 * hollow); // a little light comes through the rubber where it is thin
  c += vec3(1., .95, .92) * (.11 * pow(nh, 20.) * sun * fall + .05 * pow(1. - N.z, 2.));
  c += mix(vec3(1., .97, .93), base * 1.6, .35) * wr * (.20 * pow(nh, 12.) + .22 * pow(nh, 30.)) * sun * fall; // rubber that feet have polished shines, matt rubber does not
  float dirt = texture(wear, uv).y * (1. - smoothstep(.10, .55, texture(mat, uv).y)) * (1. - wr); c = mix(c, mix(c, vec3(dot(c, vec3(.34))) * vec3(.90, .93, .98), .45) * .74, dirt * .55); // dirt lies in the grooves, most of it at the lower edge where the water stands
  vec2 sw = wr * .11 * bumps(p / U * .013 + vec2(4., 1.)) * 3.2; vec3 Nw = normalize(vec3(-sw, 1.)), r = 2. * Nw.z * Nw - vec3(0., 0., 1.); r.xy += vec2(-.22, .02); c += mix(vec3(1., .97, .93), base * 1.8, .3) * glare(r) * wr * .24 * sun;
  c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c)); o = vec4(c + (rnd(gl_FragCoord.xy) - .5) / 255., 1.);
}`;

const TILT = -0.096; // the mat lies a little crooked in the frame
const PX = 78, PY = 20, RL = 64, RW = 11, SEAM = 318; // ribs: step along a row, step between rows, length, width; the seam of the mould, counted from the middle
const PANEL = [-1200, 48, 1462, 160, 15]; // the smooth panel: left, top, width, height, corner (all in units from the middle, y down)
const FACE = (px) => `800 ${px}px "Big Shoulders", "Arial Narrow", sans-serif`;

// where feet have worn the rubber smooth: one place, and a small scuffed one (mat units from the middle, y down)
const wornAt = (x, y) => {
  const dx = x + 120, dy = y + 72, r1 = Math.hypot((dx * 0.94 + dy * 0.34) / 195, (-dx * 0.34 + dy * 0.94) / 112) + 0.15 * Math.sin(x * 0.023 + 1.3) * Math.cos(y * 0.031) + 0.09 * Math.sin((x + y) * 0.057 + 0.4);
  const r2 = Math.hypot((x + 330) / 40, (y + 150) / 24) + 0.14 * Math.sin(y * 0.11 + x * 0.05);
  return Math.max(1 - smooth(0.62, 1.02, r1), 0.8 * (1 - smooth(0.4, 1.0, r2)));
};

export function mount(root, options = {}) {
  let o = { soft: 60, memory: 50, relief: 55, grain: 45, wear: 70, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canvas = root.querySelector('.mt-memory-rubber__slab'), lies = root.querySelector('.mt-memory-rubber__lies'), pin = root.querySelector('.mt-memory-rubber__pin'), words = () => root.querySelector('.mt-memory-rubber__title');
  let gl = null, W = 0, H = 0, u = 1, raf = 0, dead = false, begun = false, last = 0, A, B, S1, S2, T, WT, P = {}, colour = [0.2, 0.3, 0.05], show = 0, left = 0, waiting = true, release = 0;
  const hand = { x: 0, y: 0, ox: 0, oy: 0, deep: 0, want: 0, wide: 1, on: false, over: false }, kp = { x: 0, y: 0 };
  const DENTS = [[0.56, 0.31, 88, 32], [0.66, 0.19, 72, 17], [0.79, 0.37, 80, 8]]; // three presses of a thumb, as if somebody had tested the rubber; fraction from the left, from the top, width, depth
  const give = () => (0.35 + 1.3 * (clamp(o.soft, 0, 100) / 100)) / 1.13, depth = () => (14 + 26 * (clamp(o.soft, 0, 100) / 100)) * u, later = () => { if (!raf && !dead && gl && begun) raf = requestAnimationFrame(frame); };

  // ---- drawing tools
  function make(f, names) { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, FULL], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); gl.deleteShader(h); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link'); return { p, U: Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)])) }; }
  function sheet(w, h, kind = gl.RGBA16F) { w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h)); const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, kind, w, h); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f, w, h }; }
  const loose = (...all) => { for (const s of all) if (s) { gl.deleteTexture(s.t); if (s.f) gl.deleteFramebuffer(s.f); } }, look = (unit, s, at) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, s.t); gl.uniform1i(at, unit); }, into = (s) => { gl.bindFramebuffer(gl.FRAMEBUFFER, s?.f ?? null); gl.viewport(0, 0, s?.w ?? canvas.width, s?.h ?? canvas.height); };
  function upload(source) { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); return { t, f: null, w: source.width, h: source.height }; }
  function setup() {
    gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false }); if (!gl || (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))) return false;
    P = { sink: make(SINK, ['was', 'a', 'b', 'keep']), smear: make(SMEAR, ['from', 'way', 'sc']), look: make(LOOK, ['sim', 'sag', 'mat', 'wear', 'size', 'look', 'base']) }; return true;
  }
  const smear = (from, to, dx, dy, sc = [1, 1, 1]) => { gl.useProgram(P.smear.p); into(to); look(0, from, P.smear.U.from); gl.uniform4f(P.smear.U.way, dx, dy, to.w, to.h); gl.uniform3f(P.smear.U.sc, ...sc); gl.drawArrays(gl.TRIANGLES, 0, 3); };
  function dye() { const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#2b52ad'; x.fillStyle = getComputedStyle(lies).outlineColor; x.fillRect(0, 0, 1, 1); colour = [...x.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); }

  // ---- the mat, drawn once. Channels: red the words, green the ribs, blue the fine marks (128 is the ground, a pit goes below it).
  function cast() {
    const t = words(), text = (t?.textContent || '').replace(/\s+/g, ' ').trim().toUpperCase(), q = Math.min(2, Math.max(1, devicePixelRatio || 1)) > 1.4 ? 1.5 : 1, c = document.createElement('canvas'), w = Math.round(W * q), h = Math.round(H * q); c.width = w; c.height = h;
    const pen = c.getContext('2d', { alpha: false }), amt = clamp(o.wear, 0, 100) / 100;
    if (document.fonts && !document.fonts.check(FACE(40), text || 'a')) document.fonts.load(FACE(40), `${text || 'a'}0123456789×`).then(() => { if (!dead && begun) { cast(); draw(); } }, () => {});
    pen.fillStyle = 'rgb(0,0,128)'; pen.fillRect(0, 0, w, h); pen.globalCompositeOperation = 'lighter'; pen.setTransform(q, 0, 0, q, 0, 0); pen.translate(W / 2, H / 2); pen.rotate(TILT); pen.scale(u, u); // from here on: units, from the middle of the frame, y down
    const big = Math.hypot(W, H) / u, half = big / 2 + 60, rr = (x, y, ww, hh, r) => { pen.moveTo(x + r, y); pen.arcTo(x + ww, y, x + ww, y + hh, r); pen.arcTo(x + ww, y + hh, x, y + hh, r); pen.arcTo(x, y + hh, x, y, r); pen.arcTo(x, y, x + ww, y, r); pen.closePath(); };
    const seed = (n) => () => { n = (n + 0x6d2b79f5) | 0; let z = Math.imul(n ^ (n >>> 15), 1 | n); z = (z + Math.imul(z ^ (z >>> 7), 61 | z)) ^ z; return ((z ^ (z >>> 14)) >>> 0) / 4294967296; }, rand = seed(7);
    const [pl, pt, pw, ph, pr] = PANEL;

    // the ribs, in two halves: the half of the mould on the right sits a little beside the left one
    const FAULT = [0, 205];
    for (const side of [0, 1]) {
      pen.save(); pen.beginPath(); pen.rect(side ? SEAM + 1.4 : -half * 2, -half * 2, side ? half * 3 : SEAM - 1.4 + half * 2, half * 4); pen.clip();
      pen.beginPath(); pen.rect(-half * 2, -half * 2, half * 4, half * 4); rr(pl, pt, pw, ph, pr); pen.clip('evenodd');
      for (let row = Math.floor(-half / PY) - 2; row <= Math.ceil(half / PY) + 2; row++) for (let k = Math.floor(-half / PX) - 2; k <= Math.ceil(half / PX) + 2; k++) {
        const dx = side ? 17 : 0, dy = side ? 6 : 0, cx = k * PX + (row & 1 ? PX / 2 : 0) + dx, cy = row * PY + dy; let len = RL, at = cx; if (!side && row === FAULT[0] && Math.abs(cx - FAULT[1]) < PX / 2) { len = 27; at = cx - (RL - 27) / 2; } // one rib that did not fill
        const a = at - len / 2, b = at + len / 2, v = (x) => Math.round(255 * (1 - 0.94 * clamp(3.6 * amt * wornAt(x, cy) - 0.3, 0, 1))), gr = pen.createLinearGradient(a, 0, b, 0); gr.addColorStop(0, `rgb(0,${v(a)},0)`); gr.addColorStop(0.5, `rgb(0,${v(at)},0)`); gr.addColorStop(1, `rgb(0,${v(b)},0)`);
        pen.fillStyle = gr; pen.beginPath(); pen.moveTo(a + RW / 2, cy - RW / 2); pen.lineTo(b - RW / 2, cy - RW / 2); pen.arc(b - RW / 2, cy, RW / 2, -Math.PI / 2, Math.PI / 2); pen.lineTo(a + RW / 2, cy + RW / 2); pen.arc(a + RW / 2, cy, RW / 2, Math.PI / 2, Math.PI * 1.5); pen.fill();
        if (len < RL) { pen.beginPath(); pen.ellipse(a - 3, cy + 6.5, 2.6, 1.6, 0.4, 0, Math.PI * 2); pen.fill(); } // and a crumb beside it
      }
      pen.restore();
    }

    // the words of the part, fitted into the left of the panel
    const left0 = Math.max(-372, -W / (2 * u) + 34), bx = left0, bw = 24 - left0, bh = 116, by = pt + (ph - bh) / 2;
    if (text) {
      pen.font = FACE(100); const cap = (pen.measureText('H').actualBoundingBoxAscent || 72) / 100, all = text.split(' '), wide = (s) => pen.measureText(s).width / 100; let best = null;
      for (let n = 1; n <= Math.min(4, all.length); n++) { const lines = []; let rest = [...all]; const room = all.join(' ').length / n; while (rest.length) { let s = rest.shift(); while (rest.length && (lines.length === n - 1 || (s + rest[0]).length < room * 1.08)) s += ` ${rest.shift()}`; lines.push(s); } const px = Math.min(bw / Math.max(...lines.map(wide)), bh / (cap + (lines.length - 1) * cap * 1.2)); if (!best || px > best.px) best = { px, lines }; }
      pen.font = FACE(best.px); pen.fillStyle = 'rgb(255,0,0)'; pen.textAlign = 'left'; pen.textBaseline = 'alphabetic'; const c1 = cap * best.px, stp = c1 * 1.2, top = by + (bh - (c1 + stp * (best.lines.length - 1))) / 2; best.lines.forEach((s, i) => pen.fillText(s, bx, top + c1 + stp * i));
    }

    // size, washing signs and the number of the cavity: thin, moulded in the same hand
    const fine = 'rgb(0,0,127)'; pen.fillStyle = fine; pen.strokeStyle = fine; pen.lineWidth = 3.1; pen.lineCap = 'round'; pen.lineJoin = 'round';
    pen.font = FACE(23); pen.textAlign = 'left'; pen.fillText('55 × 35 cm', 56, 106);
    const sign = (x, y, kind) => { pen.beginPath();
      if (kind === 0) { pen.moveTo(x + 2, y + 10); pen.quadraticCurveTo(x + 7, y + 4, x + 12, y + 10); pen.quadraticCurveTo(x + 17, y + 16, x + 22, y + 10); pen.quadraticCurveTo(x + 27, y + 4, x + 32, y + 10); pen.lineTo(x + 27.5, y + 31); pen.lineTo(x + 6.5, y + 31); pen.closePath(); pen.stroke(); pen.font = FACE(12.5); pen.textAlign = 'center'; pen.fillText('30', x + 17, y + 26.5); pen.textAlign = 'left'; }
      else if (kind === 1) { pen.moveTo(x + 17, y + 3); pen.lineTo(x + 32, y + 31); pen.lineTo(x + 2, y + 31); pen.closePath(); pen.moveTo(x + 6, y + 10); pen.lineTo(x + 29, y + 34); pen.moveTo(x + 28, y + 10); pen.lineTo(x + 5, y + 34); pen.stroke(); }
      else if (kind === 2) { pen.rect(x + 3, y + 3, 28, 28); pen.moveTo(x + 26.5, y + 17); pen.arc(x + 17, y + 17, 9.5, 0, Math.PI * 2); pen.moveTo(x - 1, y - 1); pen.lineTo(x + 35, y + 35); pen.moveTo(x + 35, y - 1); pen.lineTo(x - 1, y + 35); pen.stroke(); }
      else { pen.moveTo(x + 2, y + 28); pen.lineTo(x + 32, y + 28); pen.lineTo(x + 31, y + 20); pen.bezierCurveTo(x + 29, y + 12, x + 22, y + 8, x + 15, y + 8); pen.lineTo(x + 2, y + 20); pen.closePath(); pen.stroke(); pen.beginPath(); pen.arc(x + 19, y + 19.5, 1.7, 0, Math.PI * 2); pen.fill(); } };
    for (let i = 0; i < 4; i++) sign(56 + i * 47, 128, i);
    pen.beginPath(); pen.lineWidth = 2.4; pen.arc(238, 84, 12.5, 0, Math.PI * 2); pen.stroke(); pen.font = FACE(17); pen.textAlign = 'center'; pen.fillText('3', 238, 90); pen.textAlign = 'left'; // the cavity of the mould

    // the seam where the two halves meet: a thin flash, torn in places
    pen.lineWidth = 1.7; pen.lineCap = 'butt'; for (let y = -half * 1.4, n = 0; y < half * 1.4; n++) { const len = 24 + rand() * 120, gap = 8 + rand() * 46, strength = 40 + Math.round(rand() * 80); pen.strokeStyle = `rgb(0,0,${strength})`; pen.lineWidth = 1.2 + rand() * 1.4; pen.beginPath(); pen.moveTo(SEAM + (rand() - 0.5) * 0.8, y); pen.lineTo(SEAM + (rand() - 0.5) * 0.8, y + len); pen.stroke(); y += len + gap; }

    // pits: the mark of a gate on the panel, and a bubble on a rib
    pen.globalCompositeOperation = 'darken'; for (const [x, y, r, v] of [[-18, 196, 6.5, 36], [118, 48 - 9, 3.2, 20], [-262, 152, 4, 60]]) { const gr = pen.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgb(255,255,${v})`); gr.addColorStop(0.7, `rgb(255,255,${Math.round((v + 128) / 2)})`); gr.addColorStop(1, 'rgb(255,255,128)'); pen.fillStyle = gr; pen.beginPath(); pen.arc(x, y, r, 0, Math.PI * 2); pen.fill(); }

    // where it is worn, a picture of its own at low resolution
    const ww = Math.ceil(W / 6), wh = Math.ceil(H / 6), wc = document.createElement('canvas'); wc.width = ww; wc.height = wh; const wx = wc.getContext('2d'), img = wx.createImageData(ww, wh), cs = Math.cos(TILT), sn = Math.sin(TILT);
    for (let j = 0; j < wh; j++) for (let i = 0; i < ww; i++) { const fx = ((i + 0.5) * 6 - W / 2) / u, fy = ((j + 0.5) * 6 - H / 2) / u, lx = fx * cs + fy * sn, ly = -fx * sn + fy * cs, v = Math.round(255 * wornAt(lx, ly)), n = (j * ww + i) * 4; img.data[n] = v; img.data[n + 1] = Math.round(255 * clamp((0.12 + 0.85 * smooth(-90, 260, ly)) * (0.7 + 0.3 * Math.sin(lx * 0.011 + ly * 0.017 + 1.2) * Math.sin(lx * 0.023 - 0.7)) + 0.35 * smooth(150, 400, -lx) * smooth(-40, 100, ly), 0, 1)); img.data[n + 3] = 255; }
    wx.putImageData(img, 0, 0);

    gl.activeTexture(gl.TEXTURE0); const raw = upload(c); loose(T, WT); WT = upload(wc); T = sheet(w, h); const mid = sheet(w, h), k = Math.max(0.35, 1.15 * u * q), sc = [0.62, 0.46, 0.24];
    smear(raw, mid, k / w, 0, sc); smear(mid, T, 0, k / h, sc); loose(mid, raw);
  }

  // ---- one moment: what weighs on the mat, and what the mat forgets
  function press(dt) { // a fast finger presses many times on its way, or the furrow would show ribs
    const m = 0.4 + 2.6 * (clamp(o.memory, 0, 100) / 100), U = P.sink.U, far = Math.hypot(hand.x - hand.ox, hand.y - hand.oy) * (hand.deep > 0 ? 1 : 0), n = clamp(Math.ceil(far / (7 * u)), 1, 12), t = dt / n;
    gl.useProgram(P.sink.p); gl.uniform4f(U.keep, Math.exp(-t / 0.16), Math.exp(-t / (0.42 * m)), waiting ? 1 : Math.exp(-t / (0.55 * m)), (t * 2.2 * u) / m); gl.uniform4fv(U.b, [1, 0, 0, 0, hand.wide, hand.deep, 0.5, 0]);
    for (let i = 0; i < n; i++) { const f = i / n, g = (i + 1) / n; into(B); look(0, A, U.was); gl.uniform4fv(U.a, [0, 0, 0, 0, lerp(hand.ox, hand.x, f), lerp(hand.oy, hand.y, f), lerp(hand.ox, hand.x, g), lerp(hand.oy, hand.y, g)]); gl.drawArrays(gl.TRIANGLES, 0, 3); [A, B] = [B, A]; }
    hand.ox = hand.x; hand.oy = hand.y;
  }
  function mark(x, y, wide, deep) { const U = P.sink.U; gl.useProgram(P.sink.p); into(B); look(0, A, U.was); gl.uniform4fv(U.a, [0, 0, 0, 0, x, y, x, y]); gl.uniform4fv(U.b, [1, 0, 0, 0, wide, deep, 0, 1]); gl.uniform4f(U.keep, 1, 1, 1, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); [A, B] = [B, A]; } // a dent that waits for the first touch
  function draw() {
    const r = clamp(devicePixelRatio || 1, 1, 2), w = Math.round(W * r), h = Math.round(H * r), U = P.look.U; if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    const k = 5.4 * u; smear(A, S1, k / W, 0); smear(S1, S2, 0, k / H);
    gl.useProgram(P.look.p); into(null); look(0, A, U.sim); look(1, S2, U.sag); look(2, T, U.mat); look(3, WT, U.wear); gl.uniform4f(U.size, W, H, w / W, u); gl.uniform4f(U.look, 9 * u * (clamp(o.relief, 0, 100) / 55), (clamp(o.grain, 0, 100) / 100) ** 1.5 * 1.05, clamp(o.wear, 0, 100) / 100, 5.6 * u); gl.uniform3f(U.base, ...colour); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const lie = lies.firstElementChild; if (lie && lie !== words()) { const near = Math.exp(-(((hand.x - W / 2) ** 2 + (hand.y - H / 2) ** 2) / (0.09 * W * W))); lie.style.scale = String(1 - (hand.deep / (30 * u)) * near * 0.022); } // what lies on it sinks along
  }
  function frame(now) {
    raf = 0; if (dead) return; const dt = clamp((now - last) / 1000, 0.001, 0.04); last = now; let busy = false;
    if (calm() && !show) { hand.deep = hand.want; press(waiting ? 0.001 : 60); draw(); return; } // nothing creeps: what is pressed is pressed, what is let go is flat again
    if (show) { const t = now - show; DENTS.forEach(([fx, fy, wd, dp], i) => { const e = 1 - (1 - clamp((t - i * 330) / 380, 0, 1)) ** 2.2; if (e > 0) mark(fx * W, H - fy * H, wd * u, dp * u * give() * e); }); if (t >= 2 * 330 + 380) show = 0; busy = true; }
    const k = hand.want > hand.deep ? 0.075 : 0.13; hand.deep += (hand.want - hand.deep) * (1 - Math.exp(-dt / k)); if (hand.want === 0 && hand.deep < 0.1) hand.deep = 0; if (Math.abs(hand.want - hand.deep) > 0.05) busy = true;
    left = Math.max(left * Math.exp(-dt / (0.42 * (0.4 + 2.6 * (o.memory / 100)))) - (dt * 1.2) / (0.4 + 2.6 * (o.memory / 100)), hand.deep / u, busy ? 20 : 0); press(dt); if (left > 0.05) busy = true; else if (!waiting) press(60);
    draw(); if (busy) later();
  }
  const wake = () => { if (!raf) last = performance.now() - 16; later(); };

  // ---- beginning
  function measure() { const q = getComputedStyle(root); W = Math.round(parseFloat(q.width) || 0); H = Math.round(parseFloat(q.height) || 0); u = clamp(Math.min(H / 540, W / 820), 0.16, 1.7); return W > 20 && H > 20; }
  function begin(still) {
    if (!gl || !measure()) return; loose(A, B, S1, S2); A = sheet(W / 2, H / 2); B = sheet(W / 2, H / 2); S1 = sheet(W / 4, H / 4); S2 = sheet(W / 4, H / 4); cast(); begun = true; waiting = true; left = 0; show = 0; hand.deep = hand.want = 0; hand.on = false; hand.wide = 60 * u; [kp.x, kp.y] = [W * 0.5 - 60 * u, H * 0.6]; place();
    if (still || calm()) { for (const [fx, fy, wd, dp] of DENTS) mark(fx * W, H - fy * H, wd * u, dp * u * give()); draw(); } else { show = performance.now() + 140; draw(); wake(); }
  }
  const place = () => { pin.style.translate = `${kp.x}px ${H - kp.y}px`; pin.style.scale = String(clamp(u, 0.6, 1.3)); };

  // ---- hands
  const spot = (e) => { const r = root.getBoundingClientRect(); return [((e.clientX - r.left) / (r.width || 1)) * W, H - ((e.clientY - r.top) / (r.height || 1)) * H]; };
  on(root, 'pointermove', (e) => { if (!gl || !begun || show || (e.pointerType !== 'mouse' && !hand.on)) return; const [x, y] = spot(e); if (!hand.over) { hand.ox = x; hand.oy = y; hand.over = true; } hand.x = x; hand.y = y; if (!hand.on) { hand.want = 9 * u; hand.wide = 60 * u; } if (calm() && !hand.on) return; wake(); });
  on(root, 'pointerdown', (e) => { if (e.button || !gl || !begun) return; show = 0; waiting = false; const [x, y] = spot(e); Object.assign(hand, { x, y, ox: x, oy: y, over: true, on: true, want: depth(), wide: 78 * u }); hand.deep = Math.max(hand.deep, hand.want * 0.7); root.setPointerCapture?.(e.pointerId); if (!calm()) press(0.016); wake(); });
  const drop = (e) => { if (!hand.on) return; hand.on = false; hand.want = e.pointerType === 'mouse' && e.type === 'pointerup' && !calm() ? 9 * u : 0; hand.wide = 60 * u; if (!hand.want) hand.over = false; wake(); }; on(root, 'pointerup', drop); on(root, 'pointercancel', drop);
  on(root, 'pointerleave', () => { if (hand.on) return; hand.want = 0; hand.over = false; if (begun && gl) wake(); });
  on(root, 'keydown', (e) => { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!gl || !begun || e.target !== root || (!d && e.key !== 'Enter' && e.key !== ' ')) return; e.preventDefault(); show = 0; waiting = false;
    if (d) { const [x0, y0] = [kp.x, kp.y]; kp.x = clamp(kp.x + d[0] * 90 * u, 36 * u, W - 36 * u); kp.y = clamp(kp.y + d[1] * 80 * u, 36 * u, H - 36 * u); place(); Object.assign(hand, { x: kp.x, y: kp.y, ox: x0, oy: y0, on: true, want: depth(), wide: 78 * u }); clearTimeout(release); release = setTimeout(() => { hand.on = false; hand.want = 0; wake(); }, 300); }
    else if (!e.repeat) Object.assign(hand, { x: kp.x, y: kp.y, ox: kp.x, oy: kp.y, on: true, want: depth(), wide: 78 * u }); wake(); });
  on(root, 'keyup', (e) => { if (hand.on && (e.key === 'Enter' || e.key === ' ')) { hand.on = false; hand.want = 0; wake(); } });
  on(root, 'blur', () => { if (hand.on) { hand.on = false; hand.want = 0; wake(); } });

  const text = new MutationObserver(() => { if (begun && gl) { cast(); draw(); } }), size = new ResizeObserver(() => { const q = getComputedStyle(root); if (begun && (Math.round(parseFloat(q.width)) !== W || Math.round(parseFloat(q.height)) !== H)) begin(true); }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(false); });
  dye(); let ready = false; try { ready = setup(); } catch { ready = false; }
  if (ready) { on(canvas, 'webglcontextlost', () => { gl = null; root.classList.add('is-flat'); }); text.observe(lies, { childList: true, subtree: true, characterData: true }); size.observe(root); sight.observe(root); } else { gl = null; root.classList.add('is-flat'); }

  return {
    update(next) { const was = o; o = { ...o, ...next }; dye(); if (!gl || !begun) return; if (was.wear !== o.wear) cast(); if (was.soft !== o.soft) begin(true); else draw(); },
    replay() { begin(false); },
    destroy() { dead = true; off.abort(); clearTimeout(release); text.disconnect(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); if (gl) { loose(A, B, S1, S2, T, WT); for (const k of Object.values(P)) gl.deleteProgram(k.p); gl.getExtension('WEBGL_lose_context')?.loseContext(); } canvas.replaceWith(canvas.cloneNode(false)); root.classList.remove('is-flat'); if (lies.firstElementChild) lies.firstElementChild.style.scale = ''; },
  };
}
