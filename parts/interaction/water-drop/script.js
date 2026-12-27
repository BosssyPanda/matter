// Water drop. The pointer is one drop of water lying on whatever stands inside.
// Shape: a few soft bodies (the drop, two or three small ones, a rounded box when it clings to a button) melt together as a signed distance field.
// Look (WebGL2): a flat magnifying middle and a strong bending rim that shows what lies up to one radius outside, one curved patch of light, a crescent in the colour of the paper, a soft shadow.
// The poster that comes with the part is printed into a canvas by this script, so what is seen through the drop is the very same raster that lies under it.
// Any other content: a scaled copy of it sits inside the drop's outline, and the canvas adds the light on top.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const MAXB = 8;
const HK = 0.62; // height of the dome over its radius
const CLING = 'a[href], button, [role="button"], summary, input, select, textarea, label';
const DISPLAY = '"Big Shoulders", sans-serif';
const TEXT = '"Schibsted Grotesk", sans-serif';
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

// ---------------------------------------------------------------- shaders
const FIELD = `
#define MAXB ${MAXB}
uniform vec4 uP0[MAXB]; uniform vec4 uP1[MAXB]; uniform vec4 uP2[MAXB];
uniform int uN; uniform float uK;
uniform vec3 uMainC; uniform vec2 uDent; uniform vec4 uRing;
float sdBody(int i, vec2 p) {
  vec4 a = uP0[i]; vec4 b = uP1[i]; vec4 c = uP2[i];
  vec2 d = p - a.xy;
  vec2 q = vec2(b.x * d.x + b.y * d.y, -b.y * d.x + b.x * d.y);
  if (b.z < 0.5) {
    vec2 e = q / a.zw;
    float L = length(e);
    float ang = atan(q.y, q.x + 1e-5);
    float w = c.z * smoothstep(0.3, 1.0, L) * (0.62 * sin(2.0 * ang + c.w) + 0.55 * sin(3.0 * ang + 1.7 * c.w + 1.3) + 0.14 * sin(4.0 * ang - 0.6 * c.w + 0.5));
    vec2 g = e / a.zw;
    float gl = length(g) / max(L, 1e-4);
    return (L - 1.0) / max(gl, 1e-4) + w;
  }
  vec2 dd = abs(q) - (a.zw - vec2(b.w));
  return length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - b.w;
}
void field(vec2 p, out float s, out float D, out float H, out vec2 mc) {
  float ss[MAXB]; float sm = 1e4; float m0 = 1e4;
  for (int i = 0; i < MAXB; i++) {
    if (i >= uN) break;
    float si = sdBody(i, p); ss[i] = si; m0 = min(m0, si);
    float hh = max(uK - abs(sm - si), 0.0) / uK; sm = min(sm, si) - hh * hh * uK * 0.25;
  }
  float wt = 0.0; float d = 0.0; float h = 0.0; vec2 c = vec2(0.0); float fall = 0.5 * uK + 2.0;
  for (int i = 0; i < MAXB; i++) {
    if (i >= uN) break;
    float w = exp(-(ss[i] - m0) / fall); wt += w; d += w * uP2[i].x; h += w * uP2[i].y; c += w * uP0[i].xy;
  }
  s = sm; D = max(d / wt, 1.0); H = h / wt; mc = c / wt;
}
`;

const VS_QUAD = `#version 300 es
void main() { vec2 k = vec2(float(gl_VertexID & 1), float((gl_VertexID >> 1) & 1)) * 2.0 - 1.0; gl_Position = vec4(k, 0.0, 1.0); }`;

const FS_MAIN = `#version 300 es
precision highp float;
${FIELD}
uniform vec2 uSize; uniform vec2 uCanvas; uniform sampler2D uTex;
uniform float uCres; uniform float uMode; uniform float uMag; uniform float uReach; uniform vec3 uPaper;
out vec4 outc;
const float R0 = 0.6; const float KP = 0.72; const float PK = 2.0; const float RE = 1.5; const float PI = 3.14159265;
// how far from the centre (in drop radii) the picture is read at a place rho radii from the centre:
// the middle 60 % is one even magnification, then the rim reaches out to one radius beyond the drop and folds back
float rimR(float rho, float M) {
  float a0 = R0 / M; float sl = (1.0 - R0) / M;
  if (rho <= R0) return rho / M;
  float k = (rho - R0) / (1.0 - R0);
  if (k < KP) { float t = k / KP; return a0 + sl * k + (PK - a0 - sl * KP) * t * t * (3.0 - 2.0 * t); }
  float t = (k - KP) / (1.0 - KP); return mix(PK, RE, t * t * (3.0 - 2.0 * t));
}
vec4 over(vec4 d, vec3 c, float k) { k = clamp(k, 0.0, 1.0); return vec4(c * k + d.rgb * (1.0 - k), k + d.a * (1.0 - k)); }
float turn(float a, float to) { return abs(mod(a - to + PI, 2.0 * PI) - PI); }
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
void main() {
  vec2 x = vec2(gl_FragCoord.x, uCanvas.y - gl_FragCoord.y) / uCanvas * uSize;
  float s; float D; float H; vec2 mc; field(x, s, D, H, mc);
  if (s > uReach) { outc = vec4(0.0); return; }
  float pxs = uCanvas.x / uSize.x;
  float alpha = clamp(0.5 - s * pxs, 0.0, 1.0);
  float lit = uCres * (1.0 - 0.5 * clamp(uDent.x, 0.0, 1.0));
  // ---- beside the drop: a soft shadow to the lower right (at most 45 %), and inside it the light the drop gathers, in the colour of the paper
  vec2 so = vec2(0.17, 0.23) * max(H, 5.0);
  float s2; float D2; float H2; vec2 mc2; field(x - so, s2, D2, H2, mc2);
  float sh = max(0.45 * (1.0 - smoothstep(-4.0, 11.0, s2)), 0.22 * (1.0 - smoothstep(0.0, 2.2, s)));
  vec2 vv = x - mc;
  float spot = exp(-pow((s - 0.13 * D - 1.5) / (0.2 * D + 3.0), 2.0)) * (1.0 - smoothstep(0.15, 0.85, turn(atan(vv.y, vv.x + 1e-5), atan(0.78, 0.62)))) * uCres;
  vec3 spotCol = clamp(uPaper * 1.3 + 0.03, 0.0, 1.0) * (uMode < 0.5 ? 0.36 : 0.22) * spot;
  vec4 outside = vec4(spotCol, sh);
  vec4 inside = vec4(0.0);
  if (alpha > 0.0) {
    float rho = 1.0 - clamp(-s / D, 0.0, 1.0);
    float M = mix(uMag, 1.0, 0.6 * clamp(uDent.x, 0.0, 1.0));
    vec2 v = x - mc;
    vec4 c;
    if (uMode < 0.5) {
      float ratio = rho <= R0 ? 1.0 / M : rimR(rho, M) / rho;
      float dr = rho <= R0 ? 1.0 / M : (rimR(min(rho + 0.012, 1.0), M) - rimR(rho - 0.012, M)) / (min(rho + 0.012, 1.0) - rho + 0.012);
      vec2 q = mc + v * ratio;
      vec2 vm = x - uMainC.xy; float rm = length(vm); float t = (rm - uRing.y) / uRing.z;
      q += vm / max(rm, 1.0) * uRing.x * 1.5 * exp(-t * t) * sin(2.6 * t);
      q = clamp(q, vec2(0.0), uSize);
      vec3 b = textureLod(uTex, q / uSize, log2(max(max(abs(dr), ratio), 1.0))).rgb;
      b = pow(b, vec3(1.07)) * (1.0 - 0.2 * smoothstep(0.87, 1.0, rho));
      c = vec4(b, 1.0);
    } else {
      c = vec4(0.0, 0.0, 0.0, 0.2 * pow(smoothstep(0.78, 1.0, rho), 1.3));
    }
    float ang = atan(v.y, v.x + 1e-5);
    // the crescent at the lower right: the paper's own colour, gathered
    float cres = exp(-pow((rho - 0.77) / 0.1, 2.0)) * (1.0 - smoothstep(0.2, 0.95, turn(ang, 0.9)));
    c = over(c, clamp(uPaper * 1.9 + 0.1, 0.0, 1.0), 0.95 * cres * lit);
    // one curved patch of light along the upper left edge: about a third of the drop long, a tenth wide, crisp outside, soft inside
    float along = 1.0 - smoothstep(0.18, 0.42, turn(ang, -2.356));
    float inw = 0.2 * along;
    float glint = along * (1.0 - smoothstep(0.0, 0.018, rho - 0.86)) * pow(clamp((rho - (0.86 - inw)) / max(inw, 0.02), 0.0, 1.0), 1.4);
    c = over(c, vec3(1.0, 0.96, 0.9), 0.96 * glint * lit);
    // and one tiny spark below it
    vec2 sp = mc + D * 0.84 * vec2(cos(3.05), sin(3.05)); vec2 ds = x - sp; float sr = max(0.05 * D, 1.1);
    c = over(c, vec3(1.0, 0.97, 0.92), 0.95 * exp(-dot(ds, ds) / (sr * sr)) * lit);
    // a hair-fine bright contact line
    c = over(c, vec3(1.0, 0.95, 0.88), 0.5 * (1.0 - smoothstep(0.35, 1.25, -s * pxs)));
    if (uMode < 0.5) c.rgb += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
    inside = c;
  }
  if (uMode > 0.5) outside *= 1.0 - alpha;
  vec4 pin = inside * alpha;
  outc = pin + outside * (1.0 - pin.a);
}`;

// ---------------------------------------------------------------- the poster that comes with the part
function paperLuma(css) {
  const m = /rgba?\(([^)]+)\)/.exec(css); if (!m) return [0.63, 0.07, 0.1, 0.2];
  const [r, g, b] = m[1].split(/[ ,/]+/).map(Number);
  return [r / 255, g / 255, b / 255, (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255];
}
let grainTile = null;
function grain() {
  if (grainTile) return grainTile;
  const c = document.createElement('canvas'); c.width = c.height = 192; const x = c.getContext('2d'); const d = x.createImageData(192, 192); const r = seeded(7);
  for (let i = 0; i < d.data.length; i += 4) { const v = 238 + r() * 17 - (r() < 0.04 ? 20 : 0); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  x.strokeStyle = 'rgba(255,255,255,.1)'; x.lineWidth = 1; for (let i = 0; i < 60; i++) { const px = r() * 192; const py = r() * 192; x.beginPath(); x.moveTo(px, py); x.lineTo(px + (r() - 0.5) * 22, py + (r() - 0.5) * 6); x.stroke(); }
  return (grainTile = c);
}

function layoutPoster(ctx, W, H, title, action) {
  const tiny = Math.min(W, H) < 260; const wide = W / H >= 1.12;
  const full = !tiny && H >= 380 && W >= 420;
  const words = String(title || '').replace(/\s+/g, ' ').trim().toUpperCase().split(' ').filter(Boolean);
  const W100 = (s) => { ctx.font = `900 100px ${DISPLAY}`; return ctx.measureText(s).width; };
  ctx.font = `900 100px ${DISPLAY}`; const capR = (ctx.measureText('H').actualBoundingBoxAscent || 70) / 100;
  let lines = words.length ? [words.join(' ')] : [];
  if (words.length > 1 && !(W / H > 3.6 && words.length < 4)) {
    let best = 1e9; for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '); const b = words.slice(i).join(' '); const m = Math.max(W100(a), W100(b)); if (m < best) { best = m; lines = [a, b]; } }
  }
  const n = Math.max(lines.length, 1); const gapR = 0.075; const widest = Math.max(0.1, ...lines.map(W100)) / 100;
  const Hb = tiny ? H * 0.8 : full ? H - 150 : H * 0.8; const Wb = W * (tiny ? 0.98 : 0.95);
  const fs = clamp(Math.min(Hb / (n * capR + (n - 1) * gapR), Wb / widest), 16, 900);
  const cap = capR * fs; const gap = Math.max(5, gapR * fs); const total = n * cap + (n - 1) * gap;
  const ty = full ? Math.max(20, (H - 104 - total) / 2) : (H - total) / 2;
  const L = { W, H, tiny, wide, full, lines, fs, cap, gap, ty, tx: -0.025 * fs, total, capR, tw: widest * fs };
  L.panel = wide ? { x: Math.round(W * (tiny ? 0.5 : 0.36)), y: 0, w: W, h: H } : { x: 0, y: 0, w: W, h: Math.round(H * 0.5) };
  if (full) {
    const bh = 46; ctx.font = `700 17px ${TEXT}`; const bw = Math.ceil(ctx.measureText(String(action || '')).width) + 64;
    L.btn = { x: Math.round(Math.max(24, W * 0.035)), y: H - 28 - bh, w: Math.min(bw, W - 48), h: bh };
    L.note = { x: L.btn.x, y: L.btn.y - 14 - 20, w: Math.min(W - 48, 330) };
  }
  L.rightN = L.tx + (lines.length ? W100(lines[lines.length - 1]) / 100 * fs : 0);
  return L;
}

function paintPoster(ctx, L, dpr, o) {
  const { W, H } = L; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  const luma = paperLuma(o.paper)[3]; const onPaper = luma > 0.5 ? '#0b0405' : '#f4e7d4'; const BLACK = '#0b0405';
  ctx.fillStyle = o.paper; ctx.fillRect(0, 0, W, H);
  // paper: a slow variation of ink density, so no stretch of it is flat
  const g = ctx.createLinearGradient(0, 0, W, H); g.addColorStop(0, 'rgba(255,120,110,.07)'); g.addColorStop(0.55, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(10,0,2,.2)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // the picture, cropped hard, one flower filling the panel
  const p = L.panel; ctx.save(); ctx.beginPath(); ctx.rect(p.x, p.y, p.w, p.h); ctx.clip();
  ctx.fillStyle = '#16050a'; ctx.fillRect(p.x, p.y, p.w, p.h);
  const im = o.img; if (im && im.complete && im.naturalWidth) {
    const iw = im.naturalWidth; const ih = im.naturalHeight; const asp = p.w / p.h; let sw = iw * 0.7; let sh = sw / asp; if (sh > ih * 0.7) { sh = ih * 0.7; sw = sh * asp; }
    ctx.drawImage(im, iw * 0.5 - sw / 2, ih * 0.47 - sh / 2, sw, sh, p.x, p.y, p.w, p.h);
  }
  ctx.restore();
  // huge letters: cream on the paper, black where they run over the picture
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.font = `900 ${L.fs}px ${DISPLAY}`;
  const letters = (fill) => { ctx.fillStyle = fill; L.lines.forEach((t, i) => ctx.fillText(t, L.tx, L.ty + L.cap + i * (L.cap + L.gap))); };
  ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, H); ctx.rect(p.x, p.y, p.w, p.h); ctx.clip('evenodd'); letters(onPaper); ctx.restore();
  ctx.save(); ctx.beginPath(); ctx.rect(p.x, p.y, p.w, p.h); ctx.clip(); letters(BLACK); ctx.restore();
  if (L.full) {
    ctx.fillStyle = onPaper; ctx.font = `500 15px ${TEXT}`; ctx.fillText(o.note, L.note.x, L.note.y + 15);
    const b = L.btn; ctx.fillStyle = '#f4e7d4'; ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = BLACK; ctx.font = `700 17px ${TEXT}`; ctx.fillText(o.action, b.x + 22, b.y + b.h / 2 + 6);
    ctx.strokeStyle = BLACK; ctx.lineWidth = 2; ctx.beginPath(); const ax = b.x + b.w - 34; ctx.moveTo(ax, b.y + b.h / 2); ctx.lineTo(ax + 14, b.y + b.h / 2); ctx.moveTo(ax + 9, b.y + b.h / 2 - 5); ctx.lineTo(ax + 14, b.y + b.h / 2); ctx.lineTo(ax + 9, b.y + b.h / 2 + 5); ctx.stroke();
  }
  if (!L.tiny) { // a registration mark, in the corner nobody reads
    ctx.strokeStyle = onPaper; ctx.globalAlpha = 0.7; ctx.lineWidth = 1.25; const cx = W - 22; const cy = 22; ctx.beginPath(); ctx.arc(L.wide ? 22 : cx, cy, 6, 0, 7); ctx.moveTo((L.wide ? 22 : cx) - 11, cy); ctx.lineTo((L.wide ? 22 : cx) + 11, cy); ctx.moveTo(L.wide ? 22 : cx, cy - 11); ctx.lineTo(L.wide ? 22 : cx, cy + 11); ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = ctx.createPattern(grain(), 'repeat'); ctx.fillRect(0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
}

// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  let o = { size: 150, lens: 1.55, drops: 2, follow: 5, ...options };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const sig = { signal: off.signal };
  const mk = (tag, cls) => { const d = document.createElement(tag); d.className = cls; return d; };
  const mine = new Set();
  let poster = null; let print = null; let pctx = null; let src = null; let L = null; let tex = null;
  let fontTry = false; let W = 0; let H = 0; let dpr = 1; let visible = true; let raf = 0; let last = 0; let still = 0; let dead = false;
  const glass = mk('canvas', 'mt-water-drop__glass'); glass.setAttribute('aria-hidden', 'true'); mine.add(glass);
  root.append(glass);
  const gl = glass.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: false });
  let lens = null; let lensRoot = null; let mode = 'A'; let flat = null;

  // ------------- state
  const S = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, dx: 1, dy: 0, str: 0, strV: 0, wob: 0, wobV: 0, ph: 0.7, vol: 1, volT: 1, dent: 0, dentV: 0, down: false, ring: -1, K: 0, KV: 0, cl: null, sats: [], run: 0, user: false, lc: null, sp: 0 };
  const rnd = seeded(11);
  const radius = () => clamp((o.size / 2) * clamp((H || 576) / 576, 0.75, 1.3), 20, 160); // css px
  const rOf = () => Math.min(radius(), 0.42 * Math.min(W || 9999, H || 9999));

  // ------------- webgl
  let prog = null; let U = null; let blank = null; let ok = !!gl; let paperC = [0.63, 0.07, 0.1];
  function compile(type, srcText) { const sh = gl.createShader(type); gl.shaderSource(sh, srcText); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); return sh; }
  function link(vs, fs) { const p = gl.createProgram(); gl.attachShader(p, compile(gl.VERTEX_SHADER, vs)); gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); return p; }
  function locs(p, names) { const r = {}; for (const n of names) r[n] = gl.getUniformLocation(p, n); return r; }
  if (ok) {
    try {
      prog = link(VS_QUAD, FS_MAIN);
      U = locs(prog, ['uP0', 'uP1', 'uP2', 'uN', 'uK', 'uMainC', 'uDent', 'uRing', 'uSize', 'uCanvas', 'uTex', 'uCres', 'uMode', 'uMag', 'uReach', 'uPaper']);
      blank = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, blank); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    } catch (e) { ok = false }
  }
  const vao = ok ? gl.createVertexArray() : null;
  function uploadTex() {
    if (!ok || !print) return;
    if (!tex) { tex = gl.createTexture(); }
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, print); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  // ------------- bodies (the drop, what it left, what it clings to)
  const buf = { p0: new Float32Array(MAXB * 4), p1: new Float32Array(MAXB * 4), p2: new Float32Array(MAXB * 4), n: 0 };
  let K = 10; let Hmax = 40; const rect = { x0: 0, y0: 0, x1: 0, y1: 0 }; let boxIdx = -1;
  function bodies() {
    const r = rOf(); const k = clamp(S.K, 0, 1.2); const calmed = calm.matches;
    const str = calmed ? 0 : S.str; const rM = r * (1 - 0.5 * clamp(k, 0, 1)) * S.vol;
    const a = rM * (1 + 0.5 * clamp(str, -0.3, 1)); const b = rM * rM / a; const ang = Math.atan2(S.dy, S.dx);
    K = Math.max(5, 0.2 * r); let n = 0; const P0 = buf.p0; const P1 = buf.p1; const P2 = buf.p2; boxIdx = -1;
    const put = (cx, cy, aa, bb, c, s, type, extra, D, Hh, wob, ph) => { P0.set([cx, cy, aa, bb], n * 4); P1.set([c, s, type, extra], n * 4); P2.set([D, Hh, wob, ph], n * 4); n++; };
    const wobAmp = r * (0.04 + 0.05 * Math.min(1, Math.abs(S.wob)));
    put(S.x, S.y, a, b, Math.cos(ang), Math.sin(ang), 0, 0, Math.min(a, b) * 0.98, HK * Math.min(a, b) * (1 - 0.35 * clamp(k, 0, 1)), wobAmp, S.ph + 0.011 * S.x + 0.007 * S.y);
    Hmax = HK * Math.min(a, b);
    const clg = S.cl || S.lc;
    if (clg && k > 0.004) {
      const c = clg; const hx = lerp(5, c.w / 2 + 5, clamp(k, 0, 1.08)); const hy = lerp(5, Math.max(c.h / 2 + 5, 14), clamp(k, 0, 1.08));
      boxIdx = n; put(c.cx, c.cy, hx, hy, 1, 0, 1, Math.min(hy, c.rc + 4), Math.min(hx, hy), HK * 0.9 * Math.min(hx, hy), 0, 0);
    }
    S.sats.forEach((t) => { if (n < MAXB) put(t.x, t.y, t.r, t.r, 1, 0, 0, 0, t.r * 0.98, HK * 0.92 * t.r, t.r * 0.04, t.ph); });
    buf.n = n;
    let x0 = 1e9; let y0 = 1e9; let x1 = -1e9; let y1 = -1e9; const pad = 0.95 * Hmax + 3 * K + 20;
    for (let i = 0; i < n; i++) { const m = Math.hypot(P0[i * 4 + 2], P0[i * 4 + 3]) * (P1[i * 4 + 2] > 0.5 ? 1 : 1) + K; x0 = Math.min(x0, P0[i * 4] - m); y0 = Math.min(y0, P0[i * 4 + 1] - m); x1 = Math.max(x1, P0[i * 4] + m); y1 = Math.max(y1, P0[i * 4 + 1] + m); }
    const tl = 0.8 * r + 10; rect.x0 = clamp(x0 - tl, 0, W); rect.y0 = clamp(y0 - tl, 0, H); rect.x1 = clamp(x1 + pad, 0, W); rect.y1 = clamp(y1 + pad, 0, H);
  }
  // the same field on the CPU: the outline of the main body for the copy of the content
  function sdJS(i, px, py) {
    const P0 = buf.p0; const P1 = buf.p1; const P2 = buf.p2; const dx = px - P0[i * 4]; const dy = py - P0[i * 4 + 1]; const c = P1[i * 4]; const s = P1[i * 4 + 1];
    const qx = c * dx + s * dy; const qy = -s * dx + c * dy; const aw = P0[i * 4 + 2]; const bh = P0[i * 4 + 3];
    if (P1[i * 4 + 2] < 0.5) {
      const ex = qx / aw; const ey = qy / bh; const Lq = Math.hypot(ex, ey); const ang = Math.atan2(qy, qx + 1e-5); const ph = P2[i * 4 + 3]; const ca = P2[i * 4 + 2];
      const sm0 = clamp((Lq - 0.3) / 0.7, 0, 1); const w = ca * sm0 * sm0 * (3 - 2 * sm0) * (0.62 * Math.sin(2 * ang + ph) + 0.55 * Math.sin(3 * ang + 1.7 * ph + 1.3) + 0.14 * Math.sin(4 * ang - 0.6 * ph + 0.5));
      const gl2 = Math.hypot(ex / aw, ey / bh) / Math.max(Lq, 1e-4); return (Lq - 1) / Math.max(gl2, 1e-4) + w;
    }
    const rc = P1[i * 4 + 3]; const ddx = Math.abs(qx) - (aw - rc); const ddy = Math.abs(qy) - (bh - rc);
    return Math.hypot(Math.max(ddx, 0), Math.max(ddy, 0)) + Math.min(Math.max(ddx, ddy), 0) - rc;
  }
  function sdAll(px, py, count) {
    let sm = 1e4; for (let i = 0; i < count; i++) { const si = sdJS(i, px, py); const hh = Math.max(K - Math.abs(sm - si), 0) / K; sm = Math.min(sm, si) - hh * hh * K * 0.25; } return sm;
  }
  function outline() {
    const count = boxIdx >= 0 ? boxIdx + 1 : 1; const cx = boxIdx >= 0 ? lerp(buf.p0[0], buf.p0[boxIdx * 4], clamp(S.K, 0, 1)) : buf.p0[0]; const cy = boxIdx >= 0 ? lerp(buf.p0[1], buf.p0[boxIdx * 4 + 1], clamp(S.K, 0, 1)) : buf.p0[1];
    const pts = []; const N = 56; const far = Math.max(rect.x1 - rect.x0, rect.y1 - rect.y0);
    for (let i = 0; i < N; i++) {
      const t = (i / N) * Math.PI * 2; const ux = Math.cos(t); const uy = Math.sin(t); let lo = 0; let hi = 0;
      for (let d = 2; d < far; d += 4) { if (sdAll(cx + ux * d, cy + uy * d, count) > 0) { hi = d; break; } lo = d; }
      if (!hi) hi = lo + 2; for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (sdAll(cx + ux * m, cy + uy * m, count) > 0) hi = m; else lo = m; }
      pts.push([cx + ux * lo, cy + uy * lo]);
    }
    return { pts, cx, cy };
  }

  // ------------- drawing
  function draw() {
    if (!ok || !W || !H) return;
    bodies(); const A = mode === 'A';
    const r = rOf(); const rt = S.ring; const rr = rt >= 0 ? r * 1.1 * Math.pow(rt / 0.6, 0.75) : -1e4; const amp = rt >= 0 ? 0.3 * Hmax * Math.pow(Math.max(0, 1 - rt / 0.75), 2) : 0;
    gl.bindVertexArray(vao); gl.viewport(0, 0, glass.width, glass.height); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const sx = glass.width / W; const sy = glass.height / H; gl.enable(gl.SCISSOR_TEST);
    gl.scissor(Math.floor(rect.x0 * sx), Math.floor((H - rect.y1) * sy), Math.ceil((rect.x1 - rect.x0) * sx) + 1, Math.ceil((rect.y1 - rect.y0) * sy) + 1);
    gl.useProgram(prog);
    gl.uniform4fv(U.uP0, buf.p0); gl.uniform4fv(U.uP1, buf.p1); gl.uniform4fv(U.uP2, buf.p2); gl.uniform1i(U.uN, buf.n); gl.uniform1f(U.uK, K); gl.uniform2f(U.uSize, W, H);
    gl.uniform3f(U.uMainC, S.x, S.y, r); gl.uniform2f(U.uDent, clamp(S.dent, -0.2, 1.3), 0); gl.uniform4f(U.uRing, amp, rr, Math.max(0.2 * r, 3), 0);
    gl.uniform2f(U.uCanvas, glass.width, glass.height); gl.uniform1f(U.uCres, 1 - clamp(S.K, 0, 1)); gl.uniform1f(U.uMode, A ? 0 : 1); gl.uniform1f(U.uMag, A ? o.lens : 1);
    gl.uniform1f(U.uReach, 0.55 * r + 0.3 * Hmax + 18); gl.uniform3f(U.uPaper, ...(A ? paperC : [0.9, 0.84, 0.74]));
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex || blank); gl.uniform1i(U.uTex, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.disable(gl.SCISSOR_TEST);
    if (!A) placeLens();
  }

  // ------------- a scaled copy of whatever stands inside, held in the outline of the drop
  function content() { return [...root.children].filter((c) => !mine.has(c)); }
  // what lies behind the part: the colours of its parents laid over each other, so a see-through layer is not counted twice in the copy
  function backing() {
    const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); if (!g) return '';
    const chain = []; for (let e = root.parentElement; e; e = e.parentElement) chain.push(getComputedStyle(e).backgroundColor);
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1);
    for (let i = chain.length - 1; i >= 0; i--) { g.fillStyle = '#000'; g.fillStyle = chain[i]; g.fillRect(0, 0, 1, 1); }
    const d = g.getImageData(0, 0, 1, 1).data; return `rgb(${d[0]} ${d[1]} ${d[2]})`;
  }
  function buildLens() {
    if (!ok || mode !== 'B') return;
    const fresh = mk('div', 'mt-water-drop__lens'); fresh.setAttribute('aria-hidden', 'true'); fresh.inert = true; fresh.style.backgroundColor = backing();
    const copy = root.cloneNode(false); for (const a of [...copy.attributes]) if (a.name !== 'class') copy.removeAttribute(a.name);
    const originals = []; for (const c of content()) { const d = c.cloneNode(true); for (const e of [d, ...d.querySelectorAll('[id]')]) e.removeAttribute?.('id'); for (const im of d.querySelectorAll('img')) { im.loading = 'eager'; im.decoding = 'sync'; } copy.append(d); originals.push(c); }
    const ca = [...root.querySelectorAll('canvas')].filter((c) => !mine.has(c) && !c.closest('.mt-water-drop__lens')); const cb = [...copy.querySelectorAll('canvas')];
    ca.forEach((c, i) => { try { cb[i]?.getContext('2d')?.drawImage(c, 0, 0); } catch (e) { /* a drawing that cannot be copied stays empty */ } });
    copy.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none;`; fresh.append(copy);
    if (lens) lens.remove(); lens = fresh; lensRoot = copy; mine.add(lens); root.insertBefore(lens, glass);
    placeLens();
  }
  function placeLens() {
    if (!lens || mode !== 'B') return;
    const { pts, cx, cy } = outline(); const M = o.lens;
    const bx = Math.floor(rect.x0); const by = Math.floor(rect.y0); const bw = Math.ceil(rect.x1 - rect.x0) + 2; const bh = Math.ceil(rect.y1 - rect.y0) + 2;
    lens.style.transform = `translate(${bx}px,${by}px)`; lens.style.width = `${bw}px`; lens.style.height = `${bh}px`;
    lensRoot.style.transform = `translate(${(cx * (1 - M) - bx).toFixed(2)}px,${(cy * (1 - M) - by).toFixed(2)}px) scale(${M})`;
    lens.style.clipPath = `path("${pts.map((p, i) => `${i ? 'L' : 'M'}${(p[0] - bx).toFixed(1)} ${(p[1] - by).toFixed(1)}`).join('')}Z")`;
  }

  // Where the drop lies when nobody touches it: on the paper, across the edge of a letter, so a letter bends inside it at first sight.
  function findRest() {
    const r = rOf(); const mid = { x: clamp(L.rightN + r, r * 1.2, W - r * 1.35), y: H * 0.5 };
    if (!print || L.tiny) return mid;
    const sc = 0.5; const w = Math.max(8, Math.round(W * sc)); const h = Math.max(8, Math.round(H * sc));
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(print, 0, 0, w, h);
    let px; try { px = g.getImageData(0, 0, w, h).data; } catch (e) { return mid; }
    const [pr, pg, pb, lum] = paperLuma(getComputedStyle(poster).backgroundColor); const ink = lum > 0.5 ? [11, 4, 5] : [244, 231, 212];
    const cls = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const R = px[i * 4]; const G = px[i * 4 + 1]; const B = px[i * 4 + 2];
      const dp = Math.abs(R - pr * 255) + Math.abs(G - pg * 255) + Math.abs(B - pb * 255); const di = Math.abs(R - ink[0]) + Math.abs(G - ink[1]) + Math.abs(B - ink[2]);
      cls[i] = di < 70 ? 1 : dp < 90 ? 0 : 2;
    }
    const at = (x, y) => { const ix = Math.round(x * sc); const iy = Math.round(y * sc); return ix < 0 || iy < 0 || ix >= w || iy >= h ? 2 : cls[iy * w + ix]; };
    const rings = [[0.3, 8], [0.62, 14], [0.92, 20]]; let best = -1; let pick = mid;
    for (let cy = r; cy <= H - r; cy += 8) {
      for (let cx = r; cx <= W - r; cx += 8) {
        if (L.full && cy + 0.8 * r > L.note.y - 8 && cx < Math.max(L.note.x + L.note.w, L.btn.x + L.btn.w) + 0.8 * r) continue;
        let n0 = 0; let n1 = 0; let n2 = 0; let turns = 0; let inner = [0, 0];
        for (let k = 0; k < 3; k++) {
          const [rf, cnt] = rings[k]; let first = -1; let prev = -1;
          for (let j = 0; j < cnt; j++) {
            const a = (j / cnt) * 6.2832; const t = at(cx + Math.cos(a) * rf * r, cy + Math.sin(a) * rf * r);
            if (t === 0) n0++; else if (t === 1) n1++; else n2++;
            if (k === 0 && t < 2) inner[t]++;
            if (k === 1) { if (first < 0) first = t; if (prev >= 0 && t !== prev) turns++; prev = t; if (j === cnt - 1 && t !== first) turns++; }
          }
        }
        const tot = n0 + n1 + n2; if (n2 / tot > 0.06 || n0 + n1 === 0) continue;
        let out2 = 0; for (let j = 0; j < 24; j++) { const a = (j / 24) * 6.2832; if (at(cx + Math.cos(a) * 1.45 * r, cy + Math.sin(a) * 1.45 * r) === 2) out2++; }
        const frac = n1 / (n0 + n1); if (frac < 0.3 || frac > 0.7) continue;
        const score = 1 - Math.abs(frac - 0.5) * 2 + 0.5 * Math.min(turns, 4) / 4 + (inner[0] && inner[1] ? 0.6 : 0) - 0.6 * out2 / 24 + 0.35 * (cx / W) + 0.15 * (cy / H);
        if (score > best) { best = score; pick = { x: cx, y: cy }; }
      }
    }
    return pick;
  }

  // ------------- the poster
  function repaint() {
    if (!poster || !pctx || !W) return;
    const title = root.querySelector('[data-wd-poster] [data-text="title"]'); const act = root.querySelector('[data-wd-poster] [data-text="action"]'); const note = poster.querySelector('.mt-water-drop__note');
    const o2 = { paper: getComputedStyle(poster).backgroundColor, img: src, note: note?.textContent || '', action: act?.textContent || '' };
    L = layoutPoster(pctx, W, H, title?.textContent, o2.action); paintPoster(pctx, L, dpr, o2);
    paperC = paperLuma(o2.paper).slice(0, 3); L.rest = findRest();
    const st = poster.style; st.setProperty('--tx', `${Math.max(0, L.tx)}px`); st.setProperty('--ty', `${L.ty - 0.12 * L.fs}px`); st.setProperty('--tfs', `${L.fs}px`); st.setProperty('--tlh', `${L.cap + L.gap}px`); st.setProperty('--tw', `${Math.max(8, Math.min(L.tw + 0.1 * L.fs, W - Math.max(0, L.tx)))}px`); st.setProperty('--th', `${Math.max(8, Math.min((L.cap + L.gap) * Math.max(1, L.lines.length) + 0.3 * L.fs, H - L.ty + 0.12 * L.fs))}px`);
    if (L.btn) { st.setProperty('--bx', `${L.btn.x}px`); st.setProperty('--by', `${L.btn.y}px`); st.setProperty('--bw', `${L.btn.w}px`); st.setProperty('--bh', `${L.btn.h}px`); st.setProperty('--nx', `${L.note.x}px`); st.setProperty('--ny', `${L.note.y}px`); st.setProperty('--nw', `${L.note.w}px`); poster.removeAttribute('data-flat'); } else { poster.setAttribute('data-flat', ''); st.setProperty('--bw', '0px'); st.setProperty('--bh', '0px'); }
    uploadTex(); if (!S.user) rest();
    const face = `900 40px ${DISPLAY}`; if (!fontTry && (!document.fonts.check(face, 'AFTER') || !document.fonts.check(`700 17px ${TEXT}`, 'Aa'))) { fontTry = true; document.fonts.load(face, title?.textContent || 'A').then(() => document.fonts.load(`700 17px ${TEXT}`, 'Aa')).then(() => { if (!dead) { repaint(); wake(); } }).catch(() => {}); }
  }
  const SPOTS = [[40, 1.62, 0.3], [122, 1.86, 0.2], [-16, 2.12, 0.15], [170, 2.2, 0.24]];
  function spotSat(i) {
    const r = rOf(); const [deg, dist, sz] = SPOTS[i]; const a = (deg * Math.PI) / 180; const rr = r * sz;
    return { x: clamp(S.x + Math.cos(a) * r * dist, rr + 4, W - rr - 4), y: clamp(S.y + Math.sin(a) * r * dist, rr + 4, H - rr - 4), r: rr, free: true, pull: false, ph: 1.3 + i * 2.1, vx: 0, vy: 0 };
  }
  function restSats() { S.sats.length = 0; for (let i = 0; i < Math.min(4, Math.round(o.drops)); i++) S.sats.push(spotSat(i)); }
  // a changed count: before the first touch the drops lie where they were drawn, afterwards the missing ones appear beside the drop
  function setDrops() {
    if (!S.user) { restSats(); return; }
    const n = Math.min(4, Math.round(o.drops)); while (S.sats.length > n) S.sats.pop();
    for (let i = S.sats.length; i < n; i++) S.sats.push(spotSat(i));
  }

  // ------------- the movement
  function step(dt) {
    const r = rOf(); const calmed = calm.matches;
    const w = calmed ? 32 : 7 + 1.7 * o.follow; const z = calmed ? 1.05 : 0.8;
    const kk = clamp(S.K, 0, 1); let tx = S.tx; let ty = S.ty;
    if (S.cl) S.lc = S.cl; const cg = S.cl || S.lc; if (cg) { tx = lerp(tx, cg.cx, 0.88 * kk); ty = lerp(ty, cg.cy, 0.88 * kk); }
    S.vx += (w * w * (tx - S.x) - 2 * z * w * S.vx) * dt; S.vy += (w * w * (ty - S.y) - 2 * z * w * S.vy) * dt; S.x += S.vx * dt; S.y += S.vy * dt;
    const sp = Math.hypot(S.vx, S.vy); const spPrev = S.sp; S.sp = sp;
    if (sp > 20) { const f = Math.min(1, dt * 16); S.dx += (S.vx / sp - S.dx) * f; S.dy += (S.vy / sp - S.dy) * f; const m = Math.hypot(S.dx, S.dy) || 1; S.dx /= m; S.dy /= m; }
    // stretch and wobble are springs: they overshoot a little when the drop stops
    const st = calmed ? 0 : clamp((sp - 40) / (r * 14), 0, 1) * 0.9 * (1 - kk);
    S.strV += ((st - S.str) * 520 - S.strV * 17) * dt; S.str += S.strV * dt;
    if (calmed) { S.str = 0; S.strV = 0; S.wob = 0; S.wobV = 0; }
    else { S.wobV += (-S.wob * 380 - S.wobV * 9) * dt + Math.abs(sp - spPrev) * 0.012; S.wob += S.wobV * dt; S.ph += dt * Math.min(1, Math.abs(S.wob)) * 5; }
    S.vol += (S.volT - S.vol) * Math.min(1, dt * 5);
    // cling
    const kt = S.cl ? 1 : 0; S.KV += ((kt - S.K) * (calmed ? 900 : 300) - S.KV * (calmed ? 60 : 19)) * dt; S.K += S.KV * dt; if (!S.cl && S.K < 0.002 && Math.abs(S.KV) < 0.02) { S.K = 0; S.KV = 0; S.lc = null; }
    // press: a dent that springs back once, and one ring that runs out
    const dt2 = S.down ? 1 : 0; const wd = calmed ? 60 : 26; S.dentV += ((dt2 - S.dent) * wd * wd - S.dentV * 2 * 0.42 * wd) * dt; S.dent += S.dentV * dt;
    if (S.ring >= 0) { S.ring += dt; if (S.ring > 0.78) S.ring = -1; }
    if (!S.down && Math.abs(S.dent) < 0.002 && Math.abs(S.dentV) < 0.02) { S.dent = 0; S.dentV = 0; }
    // small ones: with reduced motion they only lie beside the drop and go where it goes
    if (calmed) { for (let i = 0; i < S.sats.length; i++) { const q = spotSat(i); S.sats[i].x = q.x; S.sats[i].y = q.y; } }
    if (!calmed) {
      S.run += sp * dt;
      if (sp > r * 7.5 && S.run > r * 1.55 && S.sats.filter((t) => true).length < Math.round(o.drops) && S.K < 0.2) {
        S.run = 0; const a = Math.max(r, r * (1 + 0.5 * S.str)); const rr = r * (0.1 + 0.1 * rnd());
        S.sats.push({ x: S.x - S.dx * a * 0.85, y: S.y - S.dy * a * 0.85, r: rr, free: false, pull: false, ph: rnd() * 6, vx: 0, vy: 0 }); S.volT = 1 - 0.025 * S.sats.length;
      }
      for (let i = S.sats.length - 1; i >= 0; i--) {
        const t = S.sats[i]; const ddx = t.x - S.x; const ddy = t.y - S.y; const dist = Math.hypot(ddx, ddy) || 1; const toward = Math.abs((ddx * S.dx + ddy * S.dy) / dist);
        const ext = lerp(r * (1 - 0.5 * kk), r * (1 + 0.5 * Math.max(0, S.str)), toward) * S.vol; const gap = dist - ext - t.r;
        if (!t.free && gap > K * 0.7) t.free = true;
        if (t.free && !t.pull && gap < K * 0.45) t.pull = true;
        if (t.pull) { const v = 120 + 1500 * clamp(1 - gap / (K * 0.45 + 1), 0, 1) ** 2; t.x -= (ddx / dist) * v * dt; t.y -= (ddy / dist) * v * dt; }
        if (t.free && gap < -t.r * 0.35) { S.sats.splice(i, 1); S.wobV += 22; S.volT = 1 - 0.025 * S.sats.length; }
        if (!t.free && gap < -r) { /* still being born inside the neck */ }
      }
      while (S.sats.length > Math.round(o.drops)) S.sats.shift();
    }
  }
  function busy() {
    return Math.hypot(S.vx, S.vy) > 0.6 || Math.abs(S.tx - S.x) + Math.abs(S.ty - S.y) > 0.25 || Math.abs(S.strV) > 0.02 || Math.abs(S.str) > 0.003 || Math.abs(S.wob) > 0.004 || Math.abs(S.wobV) > 0.04
      || Math.abs(S.K - (S.cl ? 1 : 0)) > 0.003 || Math.abs(S.KV) > 0.02 || S.down || Math.abs(S.dent) > 0.003 || S.ring >= 0 || S.sats.some((t) => t.pull) || Math.abs(S.vol - S.volT) > 0.002;
  }
  function frame(t) {
    raf = 0; if (dead) return; const dt = clamp((t - (last || t)) / 1000, 0.001, 1 / 30); last = t;
    step(dt); if (visible) draw();
    if (busy()) { still = 0; raf = requestAnimationFrame(frame); } else if (still++ < 1) { raf = requestAnimationFrame(frame); } else { last = 0; settleDraw(); }
  }
  function settleDraw() { S.x = S.tx; S.y = S.ty; if (S.cl) { /* held at the button */ } S.vx = S.vy = 0; if (visible) draw(); }
  function wake() { if (!raf && !dead) { last = 0; still = 0; raf = requestAnimationFrame(frame); } }

  // ------------- pointer
  function local(e) { const rc = root.getBoundingClientRect(); const sx = rc.width / (root.offsetWidth || 1); const sy = rc.height / (root.offsetHeight || 1); return [(e.clientX - rc.left) / sx, (e.clientY - rc.top) / sy, rc, sx, sy]; }
  function clingTo(el, rc, sx, sy) {
    if (!el || !root.contains(el) || mine.has(el) || el.closest('.mt-water-drop__lens')) return null;
    const b = el.getBoundingClientRect(); const w = b.width / sx; const h = b.height / sy;
    if (w < 22 || h < 16 || w > 560 || h > 150) return null;
    const rd = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    return { el, cx: (b.left - rc.left) / sx + w / 2, cy: (b.top - rc.top) / sy + h / 2, w, h, rc: Math.min(rd, h / 2) };
  }
  function aim(e) {
    const [x, y, rc, sx, sy] = local(e); S.tx = x; S.ty = y; S.user = true;
    const hit = e.target instanceof Element ? e.target.closest(CLING) : null;
    if (!S.cl || S.cl.el !== hit) S.cl = hit ? clingTo(hit, rc, sx, sy) : null;
    wake();
  }
  on('pointermove', (e) => { if (e.pointerType === 'touch' && !e.isPrimary) return; aim(e); });
  on('pointerdown', (e) => {
    if (e.button > 0) return; aim(e); S.down = true; S.ring = 0; S.user = true;
    if (e.pointerType === 'touch') { S.x = lerp(S.x, S.tx, 0.7); S.y = lerp(S.y, S.ty, 0.7); }
    wake();
  });
  on('pointerup', () => { S.down = false; wake(); });
  on('pointercancel', () => { S.down = false; S.cl = null; wake(); });
  on('pointerleave', (e) => { if (e.pointerType !== 'touch') { S.cl = null; S.down = false; wake(); } });
  on('focusin', (e) => {
    const t = e.target; if (!(t instanceof Element) || !t.matches(':focus-visible') || !t.matches(CLING)) return;
    const rc = root.getBoundingClientRect(); const c = clingTo(t, rc, rc.width / (root.offsetWidth || 1), rc.height / (root.offsetHeight || 1));
    if (c) { S.cl = c; S.tx = c.cx; S.ty = c.cy; S.user = true; wake(); }
  });
  on('focusout', () => { if (S.cl && !S.cl.el.matches(':hover')) { S.cl = null; wake(); } });
  function on(type, fn) { root.addEventListener(type, fn, sig); }

  // ------------- size, content, fallback
  function fit() {
    const b = boxOf(root); const nw = Math.round(b.width); const nh = Math.round(b.height); if (nw < 8 || nh < 8) return;
    const sxr = W ? nw / W : 1; const syr = H ? nh / H : 1; const first = !W;
    W = nw; H = nh; dpr = Math.min(window.devicePixelRatio || 1, 2);
    glass.width = Math.round(W * dpr); glass.height = Math.round(H * dpr);
    if (!first) { S.x *= sxr; S.tx *= sxr; S.y *= syr; S.ty *= syr; for (const t of S.sats) { t.x *= sxr; t.y *= syr; } if (S.cl) S.cl = null; }
    if (poster) { print.width = glass.width; print.height = glass.height; repaint(); }
    if (first || !S.user) { rest(); }
    if (mode === 'B') buildLens();
    if (!ok) placeFlat();
    wake(); if (!raf) draw();
  }
  function rest() {
    const r = L ? L.rest : { x: W * 0.5, y: H * 0.5 };
    S.x = S.tx = r.x; S.y = S.ty = r.y; S.vx = S.vy = 0; S.sats.length = 0; restSats();
  }
  function placeFlat() { if (!flat) return; flat.style.transform = `translate(${S.tx}px, ${S.ty}px)`; }
  function sync() {
    poster = root.querySelector(':scope > [data-wd-poster]'); const next = poster ? 'A' : 'B';
    if (poster) {
      print = poster.querySelector('canvas'); pctx = print.getContext('2d'); src = poster.querySelector('img[data-wd-src]');
      if (src && !src.complete) src.addEventListener('load', () => { repaint(); wake(); }, { once: true, signal: off.signal });
    } else { print = pctx = src = null; L = null; }
    if (next !== mode || !lens) { mode = next; if (lens) { lens.remove(); mine.delete(lens); lens = null; } }
    if (!ok && !flat) { flat = mk('div', 'mt-water-drop__flat'); flat.setAttribute('aria-hidden', 'true'); mine.add(flat); root.append(flat); glass.hidden = true; }
  }
  sync();
  const sizes = new ResizeObserver(() => fit()); sizes.observe(root);
  const seen = new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible) { wake(); } }, { rootMargin: '200px' }); seen.observe(root);
  let lensTimer = 0; const watch = new MutationObserver(() => { clearTimeout(lensTimer); lensTimer = setTimeout(() => { if (dead) return; const m = poster; sync(); if (m !== poster) fit(); else { if (mode === 'B') { buildLens(); } } }, 160); });
  watch.observe(root, { childList: true });
  const subs = new MutationObserver(() => { clearTimeout(lensTimer); lensTimer = setTimeout(() => { if (!dead && mode === 'B') { buildLens(); wake(); } else if (!dead && poster) { repaint(); wake(); } }, 220); });
  for (const c of content()) subs.observe(c, { subtree: true, childList: true, characterData: true, attributes: true });
  glass.addEventListener('webglcontextlost', (e) => { e.preventDefault(); ok = false; }, sig);
  fit();

  return {
    update(next) {
      const was = { ...o }; o = { ...o, ...next };
      if (poster) repaint();
      if (was.drops !== o.drops) setDrops();
      if (was.size !== o.size && !S.user) rest();
      if (mode === 'B') buildLens();
      for (const c of content()) subs.observe(c, { subtree: true, childList: true, characterData: true, attributes: true });
      wake(); if (!raf) draw();
    },
    destroy() {
      dead = true; off.abort(); cancelAnimationFrame(raf); sizes.disconnect(); seen.disconnect(); watch.disconnect(); subs.disconnect(); clearTimeout(lensTimer);
      if (poster) { for (const k of ['--tx', '--ty', '--tfs', '--tlh', '--tw', '--th', '--bx', '--by', '--bw', '--bh', '--nx', '--ny', '--nw']) poster.style.removeProperty(k); poster.removeAttribute('data-flat'); if (!poster.getAttribute('style')) poster.removeAttribute('style'); }
      if (ok) gl.getExtension('WEBGL_lose_context')?.loseContext();
      for (const m of mine) m.remove(); mine.clear();
    },
  };
}
