// Plan chest: a steel plan chest with its drawers full of work. One WebGL2 canvas draws the chest from rendered steel pieces (studio/parts/plan-chest.py)
// and one real camera: press a drawer and it runs out on its rails while the view tips until you look straight down into it.
// World units are design pixels: x right, y up, z towards the viewer. The chest front stands at z = 0, a closed plate at z = 2.
const A = '/assets/parts/plan-chest/';
const AT = {
  lacq: { w: 2280, h: 1718, plate: [40, 40, 2112, 144], top: [40, 264, 1100, 566], lip: [40, 910, 2200, 48], plinth: [40, 1038, 2144, 92], side: [40, 1210, 44, 320], edge: [40, 1610, 2112, 28] },
  inside: { w: 2160, h: 1703, tray: [40, 40, 1584, 783], wl: [40, 903, 1000, 112], wr: [40, 1095, 1000, 112], wb: [40, 1287, 2080, 112], pin: [40, 1479, 2080, 144] },
  metal: { w: 572, h: 458, handle: [40, 40, 384, 102], frame: [40, 222, 492, 156] },
};
const FLOOR_FLAT = 0.7297;       // stored light on a flat, open drawer floor (the lightmap is divided by it)
const PICS = [                   // slug, width, height, a colour for the first coat, small, large
  ['dunes', 2000, 1000, '#b56657', '/assets/pictures/dunes-800.webp', '/assets/pictures/dunes.webp'],
  ['pocket-radio', 1600, 1200, '#236c70', '/assets/pictures/pocket-radio-800.webp', '/assets/pictures/pocket-radio.webp'],
  ['enamel-pots', 1600, 1200, '#2b4da3', '/assets/pictures/enamel-pots-800.webp', '/assets/pictures/enamel-pots.webp'],
  ['citrus', 1600, 1600, '#ee7a85', '/assets/pictures/citrus-800.webp', '/assets/pictures/citrus.webp'],
  ['staircase', 1200, 1600, '#d26c49', '/assets/pictures/staircase-800.webp', '/assets/pictures/staircase.webp'],
  ['dahlia', 1600, 1600, '#ae0d06', '/assets/pictures/dahlia-800.webp', '/assets/pictures/dahlia.webp'],
  ['raw-stack', 1200, 1600, '#b87707', '/assets/pictures/raw-stack-800.webp', '/assets/pictures/raw-stack.webp'],
  ['desk-lamp', 1600, 1200, '#5a4a30', '/assets/pictures/desk-lamp-800.webp', '/assets/pictures/desk-lamp.webp'],
  ['folded-cloth', 1600, 1200, '#cf3204', '/assets/pictures/folded-cloth-800.webp', '/assets/pictures/folded-cloth.webp'],
  ['arcade', 2000, 1000, '#bcb1a1', '/assets/pictures/arcade-800.webp', '/assets/pictures/arcade.webp'],
  ['peaks', 2000, 1000, '#374862', '/assets/pictures/peaks-800.webp', '/assets/pictures/peaks.webp'],
  ['ammonite', 1600, 1200, '#53534d', '/assets/pictures/ammonite-800.webp', '/assets/pictures/ammonite.webp'],
];
const PAINTS = { 'Grey green': '#55685C', 'Oxblood': '#6B2A2B', 'Ink blue': '#2B3F5C', 'Putty': '#A89D86', 'Graphite': '#3A3E42' };
const FALLBACK_WORKS = 'Dune light / 2026 / Sharp crests and one line of footprints in low sun., Pocket radio / 2026 / A small radio on a teal ground with a hard black shadow., Enamel pots / 2026 / Three enamel pots on cobalt linen in late afternoon sun., Citrus halves / 2026 / Four fruits packed tight and shot from straight above., Staircase / 2026 / A terracotta tower with one stair against a hard blue sky., Dahlia / 2026 / A single dahlia from the crimson heart out to pale rims., Raw stack / 2026 / Plain blocks balanced on a mustard ground., Desk lamp / 2026 / One orange lamp making one pool of light in a dark room., Vermilion wool / 2026 / Heavy wool folded into deep creases under side light., Arcade / 2026 / Round arches on a terrace with evening shadows in stripes., First light / 2026 / Mountain ridges going blue with the first sun on the tips., Ammonite / 2026 / A ribbed fossil half sunk in graphite sand.';

// ---------------------------------------------------------------- the chest, in units
const PW = 1056, PT = 14, CW = 1100, CDEP = 560, TOPT = 24, PLINTH = 46, GAP = 3, BOXD = 500, WALLT = 8;
const HOVER = 96, HALF = 400, FULL = 470;
const SH_MAX = 370, PICW = 440, TEXTW = 340, MARG = 26, MARGB = 34, TXTW = TEXTW - MARG, TXTH = SH_MAX - MARG - MARGB, SHEET_BACK = 400, INK = '#1D2420';
const REST_EL = 0.34, OPEN_EL = Math.PI / 2, REST_R = 2600, OPEN_R = 1300;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (u) => u * u * u * (u * (u * 6 - 15) + 10);
const EASE = { out: smooth, io: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2), heavy: (u) => Math.pow(u, 2.3) };

// ---------------------------------------------------------------- matrices (column major)
function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }
function camMats(c, W, H) {
  const s = Math.sin(c.el), co = Math.cos(c.el);
  const r = [1, 0, 0], u = [0, co, -s], b = [0, s, co];
  const e = [c.tx + c.R * b[0], c.ty + c.R * b[1], c.tz + c.R * b[2]];
  const d = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const V = new Float32Array([r[0], u[0], b[0], 0, r[1], u[1], b[1], 0, r[2], u[2], b[2], 0, -d(r, e), -d(u, e), -d(b, e), 1]);
  const f = 2 * c.S * c.R / H, n = c.R * 0.22, fa = c.R * 4.5;
  const P = new Float32Array(16);
  P[0] = f / (W / H); P[5] = f; P[8] = -c.ox; P[9] = -c.oy; P[10] = (fa + n) / (n - fa); P[11] = -1; P[14] = 2 * fa * n / (n - fa);
  return mul(P, V);
}
function project(VP, W, H, x, y, z) {
  const cx = VP[0] * x + VP[4] * y + VP[8] * z + VP[12], cy = VP[1] * x + VP[5] * y + VP[9] * z + VP[13], cw = VP[3] * x + VP[7] * y + VP[11] * z + VP[15];
  return [(cx / cw * 0.5 + 0.5) * W, (0.5 - cy / cw * 0.5) * H];
}
/** CSS transform that lays a w x h box (origin top left) over four screen points (top left, top right, bottom right, bottom left). */
function homography(w, h, p) {
  const [x0, y0] = p[0], [x1, y1] = p[1], [x2, y2] = p[2], [x3, y3] = p[3];
  const sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  let a, b, c, d, e, f, g = 0, hh = 0;
  if (Math.abs(sx) < 1e-6 && Math.abs(sy) < 1e-6) { a = x1 - x0; b = x3 - x0; c = x0; d = y1 - y0; e = y3 - y0; f = y0; }
  else {
    const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, det = dx1 * dy2 - dx2 * dy1;
    g = (sx * dy2 - dx2 * sy) / det; hh = (dx1 * sy - sx * dy1) / det;
    a = x1 - x0 + g * x1; b = x3 - x0 + hh * x3; c = x0; d = y1 - y0 + g * y1; e = y3 - y0 + hh * y3; f = y0;
  }
  if (Math.abs(g) < 1e-9 && Math.abs(hh) < 1e-9) return `matrix(${a / w},${d / w},${b / h},${e / h},${c},${f})`;
  return `matrix3d(${a / w},${d / w},0,${g / w},${b / h},${e / h},0,${hh / h},0,0,1,0,${c},${f},0,1)`;
}
const inQuad = (p, q) => {
  let pos = 0, neg = 0;
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], cr = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); if (cr > 0) pos++; else if (cr < 0) neg++; }
  return pos === 0 || neg === 0;
};

// ---------------------------------------------------------------- shaders
const VS = `#version 300 es
in vec2 aUV; uniform vec3 uO, uX, uY; uniform mat4 uVP; out vec2 vUV; out vec3 vW;
void main(){ vec3 p = uO + aUV.x*uX + aUV.y*uY; vW = p; vUV = aUV; gl_Position = uVP*vec4(p,1.); }`;
const FS = `#version 300 es
precision highp float;
in vec2 vUV; in vec3 vW; out vec4 o;
uniform int uMode; uniform sampler2D uT0, uT1; uniform vec4 uR0; uniform vec3 uTint, uPale, uFloor, uWall; uniform float uDark, uGround, uExp;
uniform vec4 uA, uB; uniform vec4 uSh[3];
float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
vec3 tm(vec3 c){ vec3 k = max(c-0.8,0.); return min(c,0.8)+0.2*(1.-exp(-k/0.2)); }
vec3 enc(vec3 c){ c = clamp(c,0.,1.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-0.055, step(0.0031308,c)); }
float sb(vec2 p, vec2 c, vec2 h, float b){ vec2 d = abs(p-c)-h; float s = length(max(d,0.))+min(max(d.x,d.y),0.); return 1.-smoothstep(-b,b,s); }
void main(){
  vec2 uv0 = uR0.xy + vUV*uR0.zw;
  float fz = uDark > .5 ? mix(.20, 1., smoothstep(-30., 70., vW.z)) : 1.;
  vec3 c = vec3(0.); float a = 1.;
  if (uMode == 0) {                                   // lacquer: tint x shade + mirrored light
    float s = texture(uT0, uv0).r*2.0, g = texture(uT1, uv0).r;
    float t = (-vW.x*.55 + vW.y*.83)/1000.; float gm = .28 + 1.5*smoothstep(.05,.8,t);
    c = uTint*s + vec3(g*gm*1.6);
    float lt = clamp(.5+(-vW.x*.5+vW.y*.8)/1400., 0., 1.);       // one warm light from the top left, falling off over the front
    c *= (.76+.40*lt)*vec3(1.035,1.,.94)*(uA.x > 0. ? uA.x : 1.);
  } else if (uMode == 1) {                            // the steel inside, in shade
    c = uPale*(texture(uT0, uv0).r*2.0*(1.+uA.y)+uA.w)*uExp;
  } else if (uMode == 2) {                            // metal with an edge
    vec4 t = texture(uT0, uv0); c = t.rgb*uTint*1.05; a = t.a;
  } else if (uMode == 3) {
    c = uPale*uA.x*uExp;
  } else if (uMode == 4) {                            // a print on paper
    vec2 sz = uA.xy, p = vUV*sz; vec2 lo = vec2(uA.z, uA.w), hi = sz - vec2(uB.x, uB.y);
    vec2 pu = (p-lo)/(hi-lo);
    float h = h21(floor(p*1.5)); vec3 paper = vec3(.86,.845,.78)*(.985+.03*h);
    float inside = step(0.,pu.x)*step(pu.x,1.)*step(0.,pu.y)*step(pu.y,1.);
    vec3 pic = uB.z > .5 ? uTint : texture(uT0, clamp(pu,0.,1.)).rgb*.97;
    c = mix(paper, pic, inside)*uExp*1.18;
    vec2 e = min(p, sz-p); c *= 1. - .10*(1.-smoothstep(0.,.9,min(e.x,e.y)));
    vec2 q = min(abs(p-lo), abs(p-hi)); c *= 1. - .12*inside*(1.-smoothstep(0.,.9,min(q.x,q.y)));
  } else if (uMode == 5) {                            // light and shadow laid over the floor and the print
    float r = clamp(texture(uT0, uv0).r/uA.x, 0., 1.); r = mix(r, r*r, .35); r = .40 + .60*r;
    o = vec4(vec3(r), 1.); return;
  } else if (uMode == 6) {                            // the body inside: steel walls, light on the first hand and then softly down
    c = uTint*uA.x*(uA.z+(1.-uA.z)*exp(min(vW.z,0.)/max(uA.y,1.)));
  } else if (uMode == 11) {                           // words printed on the sheet
    vec4 t = texture(uT0, uv0); c = t.rgb*uExp*1.06; a = t.a*uA.y;
  } else if (uMode == 7) {                            // typed card
    vec4 t = texture(uT0, uv0); o = vec4(t.rgb*uA.x, 1.); return;
  } else if (uMode == 8) {                            // the room floor
    vec2 p = vW.xz; float s = 1.;
    s *= 1. - .6*sb(p, vec2(0.,-277.), vec2(552.,282.), 9.);
    s *= 1. - .24*sb(p, vec2(60.,-300.), vec2(556.,296.), 70.);
    for (int i=0;i<3;i++){ vec4 d = uSh[i]; if (d.w > 0.) { float kx = .75*d.z, kz = .55*d.z; s *= 1. - d.w*sb(p, vec2(kx, .5*(d.x+d.y)-kz), vec2(528.,.5*(d.y-d.x)), 70.); } }
    s *= 1. - .22*exp(-(vW.z+570.)/110.);
    s *= 1. - .30*smoothstep(420.,1700.,abs(vW.x));
    if (uGround < .5) { o = vec4(0.,0.,0.,clamp((1.-s)*.8,0.,1.)); return; }
    c = uFloor*(1.+.018*sin(p.x*.0023+1.7)*sin(p.y*.0019+.4)+.012*sin(p.y*.0041))*s;
  } else if (uMode == 9) {                            // the wall
    vec2 p = vW.xy; float s = 1. - .30*sb(p, vec2(16., uA.x*.5-10.), vec2(556., uA.x*.5-10.), 38.);
    s *= 1. - .22*exp(-vW.y/80.);
    s *= 1. - .30*smoothstep(420.,1700.,abs(vW.x));
    c = uWall*(.94+.06*smoothstep(0.,1000.,vW.y))*(1.+.012*sin(p.x*.0021))*s;
  } else {                                            // a soft shadow under a sheet
    vec2 p = (vUV-.5)*uA.zw; vec2 d = abs(p)-uA.xy*.5; float s = length(max(d,0.))+min(max(d.x,d.y),0.);
    a = uB.x*(1.-smoothstep(-uB.y,uB.y,s)); o = vec4(0.,0.,0.,a*fz); return;
  }
  c *= fz;
  vec3 col = enc(tm(c)) + (h21(gl_FragCoord.xy)-.5)/255.;
  o = vec4(col*a, a);
}`;

// ---------------------------------------------------------------- small utilities
function parseWorks(text) {
  const out = [];
  for (const part of String(text || '').split(',')) {
    const bits = part.split('/').map((s) => s.trim());
    if (!bits[0]) continue;
    out.push({ title: bits[0], year: bits[1] || '', line: bits.slice(2).join(' / ') });
    if (out.length === 12) break;
  }
  return out;
}
const hexRgb = (h) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h || ''); return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [85, 104, 92]; };
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const toLin = (rgb) => rgb.map(lin);
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const pad2 = (n) => String(n).padStart(2, '0');

export function mount(root, options = {}) {
  let o = { works: FALLBACK_WORKS, paint: 'Grey green', open: 3, count: 7, labels: 'Brass frames', ...options };
  const $ = (s) => root.querySelector(s);
  const P = 'mt-plan-chest__';
  const cv = $('.' + P + 'gl'), drawersEl = $('.' + P + 'drawers'), sheet = $('.' + P + 'sheet'), live = $('.' + P + 'live'), srcImg = $('.' + P + 'src');
  const titleEl = $('.' + P + 'title'), elNo = $('.' + P + 'no'), elWork = $('.' + P + 'work'), elYear = $('.' + P + 'year'), elLine = $('.' + P + 'line'), cap = $('.' + P + 'cap');
  const bPrev = $('.' + P + 'prev'), bNext = $('.' + P + 'next'), bClose = $('.' + P + 'close');
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const timers = new Set(); const listeners = [];
  const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); listeners.push([t, ev, fn, opt]); };

  let W = 0, H = 0, dpr = 1, gl = null, prog = null, loc = {}, alive = true, raf = 0, visible = true, busyUntil = 0;
  let works = [], n = 0, kh = 1, hh = 72, slot = 75, yS1 = 0, win0 = 0, nv = 0;
  let half = clamp(Math.round(+options.open || 3) - 1, 0, 11), sel = -1, hover = -1, lastFocus = -1;
  let cam = null, camT = null, restCam = null, lay = null, VP = null;
  const pv = [], pt = [], pics = [], cards = { cv: null, tex: null, h: 0 };
  let tex = {}, wantFull = new Set(), pulseUntil = 0;
  const buttons = [], made = []; let vbo = null;
  let tint = [0.09, 0.14, 0.11], paleLin = toLin([226, 222, 210]), floorLin = [0.4, 0.43, 0.4], wallLin = [0.6, 0.62, 0.6], groundOn = true;
  let entered = false, born = performance.now(), tA = 1, lastT = 0; const txt = [];

  // ---------------------------------------------------------------- colours
  const probe = document.createElement('span'); probe.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;visibility:hidden'; root.appendChild(probe);
  const px = document.createElement('canvas'); px.width = px.height = 1; const pxc = px.getContext('2d', { willReadFrequently: true });
  function readColor(css, dflt) {
    try { probe.style.color = ''; probe.style.color = css; const cs = getComputedStyle(probe).color; pxc.clearRect(0, 0, 1, 1); pxc.fillStyle = '#000'; pxc.fillStyle = cs; pxc.fillRect(0, 0, 1, 1); const d = pxc.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch (e) { return dflt; }
  }
  function colours() {
    const mine = o.paint === 'My colours';
    const rgb = mine ? readColor('var(--mt-surface, #55685C)', [85, 104, 92]) : hexRgb(PAINTS[o.paint] || PAINTS['Grey green']);
    tint = toLin(rgb); groundOn = !mine;
    const wall = rgb.map((v, i) => v + ([236, 238, 233][i] - v) * 0.72), floor = rgb.map((v, i) => v + ([218, 221, 216][i] - v) * 0.56);
    paleLin = mix3(tint, [0.9, 0.92, 0.9], 0.2);
    const L = 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]), kd = L > 0.18 ? 0.62 : 1;
    root.style.setProperty('--paint', `rgb(${rgb.map((v) => Math.round(v * kd))})`);
    wallLin = toLin(wall); floorLin = toLin(floor);
    root.style.setProperty('--wall', `rgb(${wall.map(Math.round)})`);
    root.dataset.ground = groundOn ? 'room' : 'page';
  }

  // ---------------------------------------------------------------- GL
  function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function initGL() {
    gl = cv.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'default' });
    if (!gl) return false;
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(prog);
    for (const k of ['uO', 'uX', 'uY', 'uVP', 'uMode', 'uT0', 'uT1', 'uR0', 'uTint', 'uPale', 'uFloor', 'uWall', 'uDark', 'uGround', 'uExp', 'uA', 'uB', 'uSh']) loc[k] = gl.getUniformLocation(prog, k);
    vbo = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vbo); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const al = gl.getAttribLocation(prog, 'aUV'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
    gl.uniform1i(loc.uT0, 0); gl.uniform1i(loc.uT1, 1);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    return true;
  }
  const aniso = () => (gl && (gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic'))) || null;
  function makeTex(src, srgb = true, maxLevel = 1000) {
    const t = gl.createTexture(); made.push(t); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([200, 200, 200, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { t, ready: false, srgb, maxLevel };
  }
  function fill(rec, source) {
    if (!gl || !alive) return;
    gl.bindTexture(gl.TEXTURE_2D, rec.t);
    gl.texImage2D(gl.TEXTURE_2D, 0, rec.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (rec.maxLevel < 100) gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, rec.maxLevel);
    const an = aniso(); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    rec.ready = true; kick();
  }
  function loadImg(url, cb) {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    im.onload = () => { if (alive) cb(im); }; im.src = url; return im;
  }
  function loadAtlases() {
    for (const [k, url, lvl] of [['sh', A + 'lacq-s.webp', 5], ['gl', A + 'lacq-g.webp', 5], ['in', A + 'inside.webp', 5], ['mt', A + 'metal.webp', 4]]) {
      tex[k] = makeTex(url, true, lvl); loadImg(url, (im) => fill(tex[k], im));
    }
    tex.card = makeTex('', false);
  }
  function picFor(idx) {
    if (pics[idx]) return pics[idx];
    const e = PICS[idx % PICS.length]; const mine = srcCustom && idx === o.open - 1;
    const rec = { w: mine ? srcCustom.w : e[1], h: mine ? srcCustom.h : e[2], col: toLin(hexRgb(e[3])), small: makeTex('', true), full: null, state: 0, url: mine ? srcCustom.url : e[4], big: mine ? srcCustom.url : e[5] };
    pics[idx] = rec; rec.cur = rec.small; loadImg(rec.url, (im) => { fill(rec.small, im); rec.state = 1; if (mine) { rec.w = im.naturalWidth; rec.h = im.naturalHeight; layout(); } });
    return rec;
  }
  function upgrade(idx) {
    const r = picFor(idx); if (r.state >= 2 || r.state === -1 || r.big === r.url) return; r.state = -1;
    r.full = makeTex('', true); loadImg(r.big, (im) => { fill(r.full, im); r.cur = r.full; r.state = 2; });
  }
  let srcCustom = null;
  function readSrc() {
    const u = srcImg && (srcImg.currentSrc || srcImg.getAttribute('src')); const def = PICS[2][5];
    if (!u || u.endsWith('/assets/pictures/enamel-pots.webp') || u === def) { srcCustom = null; return; }
    srcCustom = { url: u, w: srcImg.naturalWidth || 1600, h: srcImg.naturalHeight || 1200 };
  }

  // ---------------------------------------------------------------- cards (typed, in a mono face)
  function drawCards() {
    if (!gl) return;
    const cw = 156 * 3, ch = 38 * 3, k = works.length || 1;
    if (!cards.cv) cards.cv = document.createElement('canvas');
    cards.cv.width = cw; cards.cv.height = ch * 12; cards.h = ch;
    const c = cards.cv.getContext('2d'); let sd = 5; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const face = '600 48px "Chivo Mono", monospace';
    for (let i = 0; i < k; i++) {
      const y0 = i * ch;
      c.fillStyle = '#EDE7D4'; c.fillRect(0, y0, cw, ch);
      for (let j = 0; j < 160; j++) { c.fillStyle = `rgba(90,80,50,${0.015 + rnd() * 0.03})`; c.fillRect(rnd() * cw, y0 + rnd() * ch, 2 + rnd() * 6, 1); }
      const g1 = c.createLinearGradient(0, y0, 0, y0 + 20); g1.addColorStop(0, 'rgba(20,18,10,.34)'); g1.addColorStop(1, 'rgba(20,18,10,0)'); c.fillStyle = g1; c.fillRect(0, y0, cw, 20);
      const g2 = c.createLinearGradient(0, 0, 16, 0); g2.addColorStop(0, 'rgba(20,18,10,.22)'); g2.addColorStop(1, 'rgba(20,18,10,0)'); c.fillStyle = g2; c.fillRect(0, y0, 16, ch);
      const label = `${pad2(i + 1)} ${works[i].title.toUpperCase()}`; const max = 15; const txt = label.length > max ? label.slice(0, max - 1) + '\u2026' : label;
      c.font = face; c.textBaseline = 'alphabetic'; const step = 28.8; let x = 14 * 1.0 + 6;
      for (const chx of txt) { c.fillStyle = `rgba(30,32,30,${0.80 + rnd() * 0.2})`; c.fillText(chx, x + (rnd() - 0.5) * 0.8, y0 + 73 + (rnd() - 0.5) * 1.6); x += step; }
    }
    fill(tex.card, cards.cv);
  }
  function fontsThenCards() {
    const f = '600 48px "Chivo Mono"';
    try { document.fonts && document.fonts.load('600 40px "Schibsted Grotesk"', 'Ab').then(() => alive && redrawTexts()); if (document.fonts && !document.fonts.check(f, 'AB01')) document.fonts.load(f, 'AB01').then(() => { if (alive) { drawCards(); redrawTexts(); } }); } catch (e) { /* the first coat stays */ }
  }

  // ---------------------------------------------------------------- geometry of the stack
  const ybOf = (j) => PLINTH + GAP + (nv - 1 - j) * slot;       // j = position in the stack (0 is the top drawer)
  function setup() {
    works = parseWorks(o.works); if (!works.length) works = parseWorks(FALLBACK_WORKS);
    n = Math.max(1, Math.min(works.length, clamp(Math.round(+o.count || 7), 1, 12)));
    half = clamp(half, 0, n - 1); if (sel >= n) sel = -1; if (hover >= n) hover = -1;
    for (let i = 0; i < n; i++) { if (pv[i] === undefined) pv[i] = 0; }
  }
  function geometry() {
    const aspect = W / Math.max(1, H);
    nv = n; if (aspect > 2.2) nv = Math.max(3, Math.min(n, Math.round(7 - (aspect - 2.2) * 3)));
    const focus = sel >= 0 ? sel : half; win0 = clamp(focus - Math.floor(nv / 2), 0, n - nv);
    hh = Math.round(clamp(78 - 3 * (nv - 5), 52, 76)); kh = hh / 72; slot = hh + GAP; yS1 = PLINTH + GAP + nv * slot;
  }
  const jOf = (i) => i - win0;
  const inWin = (i) => i >= win0 && i < win0 + nv;
  const floorYOf = (i) => ybOf(jOf(i)) + 10 * kh;

  // ---------------------------------------------------------------- cameras
  function sheetOf(i) {
    const p = picFor(i), a = p.w / p.h, maxH = SH_MAX - MARG - MARGB;
    const pw = Math.min(PICW, maxH * a), ph = pw / a, pbw = pw + 2 * MARG; return { pw, ph, pbw, w: pbw + TEXTW, h: ph + MARG + MARGB };
  }
  function fitRest(reserve) {
    let topM = reserve ? clamp(H * 0.12, 52, 90) : Math.max(10, H * 0.03);
    const c0 = { el: REST_EL, R: REST_R, S: 1, tx: 0, ty: yS1 * 0.5, tz: -150, ox: 0, oy: 0 };
    const M = camMats(c0, W, H), pts = [], zf = 2 + HALF, k = clamp(half - win0, 0, nv - 1);
    for (const x of [-CW / 2, CW / 2]) for (const y of [0, yS1 + TOPT]) for (const z of [-CDEP, zf]) pts.push(project(M, W, H, x, y, z));
    const minx = Math.min(...pts.map((p) => p[0])), maxx = Math.max(...pts.map((p) => p[0])), miny = Math.min(...pts.map((p) => p[1]));
    const below = project(M, W, H, 0, ybOf(k) - slot * 1.25, zf)[1], base = project(M, W, H, 0, 0, 6)[1];
    const S = Math.max(0.05, Math.min(0.76 * W / (maxx - minx), (H - topM - 8) / (below - miny)));
    topM += Math.max(0, H - topM - (base - miny) * S - 40) * 0.42; // room that is left over: most of it above the chest's feet
    const sx = W / 2 + ((minx + maxx) / 2 - W / 2) * S, syTop = H / 2 + (miny - H / 2) * S;
    const cam = { ...c0, S, ox: (W / 2 - sx) / (W / 2), oy: -(topM - syTop) / (H / 2) };
    cam.l = W / 2 - (maxx - minx) * S / 2; cam.t = topM; cam.w = (maxx - minx) * S;
    cam.caps = H - (H / 2 + (base - H / 2) * S + (topM - syTop));
    return cam;
  }
  function fitBoth() {
    let c = fitRest(false); const tr = titleEl.offsetWidth + 14;
    if (H > 420 && c.l + c.w * 0.07 < tr + 12 && c.t < 56) c = fitRest(true);
    return c;
  }
  function openView(i) {
    const s = sheetOf(i), wide = W / H >= 1.12, my = Math.max(16, H * 0.05), mx = Math.max(16, W * 0.04);
    const zb = 2 + FULL - PT - SHEET_BACK, fy = floorYOf(i), tz = zb + s.h / 2;
    let S, cx = W / 2, cy = H / 2, tx = 0, text, compact = false;
    if (wide) {
      S = Math.min((W - 2 * mx) / (s.w + 20), (H - 2 * my) / (s.h + 20)); compact = 17 * S < 14;
      text = { x: cx + (-s.w / 2 + s.pbw) * S, y: cy + (MARG - s.h / 2) * S, w: TXTW * S, h: (s.h - MARG - MARGB) * S };
    } else {
      S = Math.min((W - 2 * mx) / (s.pbw + 16), (H * 0.6) / (s.h + 16)); tx = -s.w / 2 + s.pbw / 2;
      cy = my + s.h * S / 2 + Math.max(0, (H * 0.62 - s.h * S) / 2 - my * 0.5);
      const ty0 = cy + s.h * S / 2 + 22; text = { x: mx, y: ty0, w: W - 2 * mx, h: H - ty0 - my };
    }
    return { cam: { el: OPEN_EL, R: OPEN_R, S, tx, ty: fy + 0.6, tz, ox: (cx - W / 2) / (W / 2), oy: -(cy - H / 2) / (H / 2) }, sheet: s, text, wide, compact, S };
  }
  function layout() {
    if (!W || !H) return;
    setup(); geometry();
    restCam = fitBoth();
    if (sel >= 0) { lay = openView(sel); }
    const want = sel >= 0 ? lay.cam : restCam;
    if (!cam) cam = { ...want, el: want.el + 0.5, S: want.S * 0.9 };
    else if (!camT) cam = { ...want };
    root.dataset.mode = sel >= 0 ? 'open' : 'rest'; root.dataset.low = H < 260 ? '1' : '0'; setCap();
    root.style.setProperty('--cap-top', `${Math.round(H - restCam.caps)}px`);
    buildButtons(); sizeSheet(); kick();
  }

  // ---------------------------------------------------------------- DOM: one real button per drawer
  function buildButtons() {
    while (buttons.length) buttons.pop().remove();
    for (let i = win0; i < win0 + nv; i++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = P + 'drawer'; b.dataset.i = String(i);
      b.style.width = PW + 'px'; b.style.height = hh + 'px';
      const w = works[i];
      const nm = document.createElement('span'); nm.className = P + 'name'; nm.textContent = `Drawer ${i + 1} of ${n}: ${w.title}${w.year ? ', ' + w.year : ''}`; b.appendChild(nm);
      b.setAttribute('aria-expanded', i === sel ? 'true' : 'false'); b.tabIndex = i === (lastFocus >= 0 ? lastFocus : half) ? 0 : -1;
      drawersEl.appendChild(b); buttons[i - win0] = b;
    }
  }
  function setCap() { const w = works[sel >= 0 ? sel : half]; if (w) cap.textContent = `${w.title}${w.year ? ', ' + w.year : ''}. ${w.line}`; }
  function sizeSheet() {
    if (sel < 0 || !lay) return;
    const t = lay.text; sheet.style.width = t.w.toFixed(1) + 'px';
    const u = lay.wide ? Math.max(lay.S, 0.84) : clamp(t.w * 0.105, 26, 46) / 40;
    sheet.style.setProperty('--u', u.toFixed(4) + 'px'); sheet.dataset.compact = lay.compact ? '1' : '0';
    sheet.dataset.surface = lay.wide ? 'floor' : 'ground';
  }
  function fillSheet(i) {
    const w = works[i]; elNo.textContent = `${pad2(i + 1)} / ${pad2(n)}`; elWork.textContent = w.title; elYear.textContent = w.year; elLine.textContent = w.line;
    elYear.hidden = !w.year; elLine.hidden = !w.line;
  }

  // ---------------------------------------------------------------- state changes
  const reduced = () => mq.matches;
  function tweenPull(i, to, now, delay = 0) {
    const cur = pullNow(i, now); if (Math.abs(to - cur) < 0.5 && !(pt[i] && pt[i].b !== to)) { if (!pt[i]) pt[i] = { a: to, b: to, t0: now, d: 1, k: 'out', rat: 0, amp: 0 }; return; }
    const out = to > cur, dist = Math.abs(to - cur);
    const d = reduced() ? 1 : (out ? 380 + dist * 1.5 : 300 + dist * 1.3) * (to === HOVER || cur === HOVER && to === 0 ? 0.55 : 1);
    pt[i] = { a: cur, b: to, t0: now + (reduced() ? 0 : delay), d, k: out ? 'out' : 'heavy', amp: out ? 1 : 1.7 };
  }
  function pullNow(i, now) {
    const t = pt[i]; if (!t) return pv[i] || 0;
    const u = clamp((now - t.t0) / t.d, 0, 1); let v = t.a + (t.b - t.a) * EASE[t.k](u);
    if (u >= 1 && !reduced()) { const r = (now - t.t0 - t.d) / 190; if (r >= 0 && r < 1) v += t.amp / Math.max(0.3, cam ? cam.S : 1) * Math.sin(r * Math.PI * 5) * Math.exp(-r * 4.5) * (t.b === 0 ? -1 : 1); }
    return v;
  }
  function wantPull(i) {
    if (sel === i) return FULL;
    if (sel >= 0) return 0;
    if (i === half) return HALF;
    return hover === i ? HOVER : 0;
  }
  function retarget(now, delays = {}) { for (let i = 0; i < n; i++) { const w = wantPull(i); if (!pt[i] || pt[i].b !== w) tweenPull(i, w, now, delays[i] || 0); } }
  function camTo(target, now, delay = 0) {
    const from = { ...cam };
    camT = { from, to: { ...target }, t0: now + (reduced() ? 0 : delay), d: reduced() ? 1 : 1050 };
  }
  function open(i) {
    if (!gl && !cv.isConnected) { /* flat */ }
    const now = performance.now(); if (i < 0 || i >= n || sel === i) return; const was = sel;
    sel = i; lastFocus = i; if (!inWin(i)) { geometry(); buildButtons(); }
    lay = openView(i); sizeSheet(); fillSheet(i); upgrade(i);
    const del = {}; if (was >= 0) del[i] = 160;
    retarget(now, del); camTo(lay.cam, now, was >= 0 ? 0 : 50);
    root.dataset.mode = 'open'; sheet.dataset.i = String(i); updateAria(); announce(`Drawer ${i + 1} open: ${works[i].title}${works[i].year ? ', ' + works[i].year : ''}. ${works[i].line}`);
    kick();
  }
  function close(refocus = true) {
    if (sel < 0) return; const now = performance.now(); const was = sel;
    half = was; sel = -1; hover = -1; lastFocus = was; geometry(); restCam = fitBoth(); buildButtons();
    retarget(now); camTo(restCam, now, 0);
    root.dataset.mode = 'rest'; setCap(); updateAria(); announce(`Drawer ${was + 1} closed.`);
    if (refocus) { const b = buttons[was - win0]; if (b && keyboardUser) b.focus({ preventScroll: true }); }
    kick();
  }
  function press(i) { if (sel === i) close(); else open(i); }
  function step(d) {
    const i = (sel >= 0 ? sel : lastFocus >= 0 ? lastFocus : half) + d; if (i < 0 || i >= n) return;
    lastFocus = i;
    if (sel >= 0) { open(i); const b = buttons[i - win0]; if (b && keyboardUser) b.focus({ preventScroll: true }); return; }
    if (!inWin(i)) { geometry(); win0 = clamp(i - Math.floor(nv / 2), 0, n - nv); buildButtons(); }
    for (const b of buttons) b.tabIndex = +b.dataset.i === i ? 0 : -1;
    const b = buttons[i - win0]; if (b) b.focus({ preventScroll: true });
  }
  function updateAria() { buttons.forEach((b, k) => b.setAttribute('aria-expanded', k + win0 === sel ? 'true' : 'false')); sheet.toggleAttribute('inert', sel < 0); sheet.setAttribute('aria-hidden', sel < 0 ? 'true' : 'false'); }
  function announce(t) { live.textContent = ''; const id = setTimeout(() => { timers.delete(id); live.textContent = t; }, 40); timers.add(id); }

  // ---------------------------------------------------------------- drawing
  function setTex(unit, rec) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, rec ? rec.t : tex.sh.t); }
  function rectUV(atlas, r) { return [r[0] / atlas.w, r[1] / atlas.h, r[2] / atlas.w, r[3] / atlas.h]; }
  function quad(mode, O, X, Y, opt = {}) {
    gl.uniform1i(loc.uMode, mode); gl.uniform3fv(loc.uO, O); gl.uniform3fv(loc.uX, X); gl.uniform3fv(loc.uY, Y);
    const r = opt.r || [0, 0, 1, 1]; gl.uniform4fv(loc.uR0, r);
    gl.uniform3fv(loc.uTint, opt.tint || tint); gl.uniform1f(loc.uDark, opt.dark ? 1 : 0);
    gl.uniform4fv(loc.uA, opt.a || [0, 0, 0, 0]); gl.uniform4fv(loc.uB, opt.b || [0, 0, 0, 0]);
    if (opt.t0 !== undefined) setTex(0, opt.t0); if (opt.t1 !== undefined) setTex(1, opt.t1);
    if (opt.mul) gl.blendFunc(gl.DST_COLOR, gl.ZERO); else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(!opt.nodepth);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const front = (x0, ytop, z, w, h) => [[x0, ytop, z], [w, 0, 0], [0, -h, 0]];
  const topq = (x0, y, zback, w, d) => [[x0, y, zback], [w, 0, 0], [0, 0, d]];
  function F(mode, geo, opt) { quad(mode, geo[0], geo[1], geo[2], opt); }

  function paint(now) {
    if (!gl || !prog || !W) return;
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    gl.viewport(0, 0, cw, ch); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.depthMask(true);
    VP = camMats(cam, W, H); gl.uniformMatrix4fv(loc.uVP, false, VP);
    gl.uniform3fv(loc.uPale, paleLin); gl.uniform3fv(loc.uFloor, floorLin); gl.uniform3fv(loc.uWall, wallLin); gl.uniform1f(loc.uGround, groundOn ? 1 : 0); gl.uniform1f(loc.uExp, 0.74);
    const lq = AT.lacq, ins = AT.inside, mt = AT.metal, ruv = (at, k) => rectUV(at, at[k]);
    const lacq = (k, geo, gain) => F(0, geo, { r: ruv(lq, k), t0: tex.sh, t1: tex.gl, a: [gain || 0, 0, 0, 0] });
    // --- the room
    const pulls = []; for (let k = 0; k < nv; k++) pulls.push(pv[win0 + k] || 0);
    const sh3 = new Float32Array(12); let si = 0;
    const order = pulls.map((p, k) => [p, k]).sort((a, b) => b[0] - a[0]);
    for (const [p, k] of order) { if (si >= 3 || p < 12) break; const yb = ybOf(k); sh3.set([2 + p - PT - BOXD, 2 + p, yb + 10, 0.22 * clamp(p / 250, 0, 1)], si * 4); si++; }
    gl.uniform4fv(loc.uSh, sh3);
    F(8, [[-3000, 0, -570], [6000, 0, 0], [0, 0, 4500]], { dark: false });
    if (groundOn) F(9, [[-3000, 4000, -570], [6000, 0, 0], [0, -4000, 0]], { a: [yS1 + TOPT, 0, 0, 0] });
    // --- the body: a dark mouth behind the drawers, edges, plinth, top
    const yt = yS1 + TOPT;
    const hI = yS1 - PLINTH, iw = PW / 2;
    F(6, front(-iw, yS1, -CDEP + 10, PW, hI), { a: [0.3, 1e6, 1, 0] });
    F(6, [[-iw, yS1, 0], [0, 0, -CDEP], [0, -hI, 0]], { a: [0.85, 190, 0.2, 0] });
    F(6, [[iw, yS1, 0], [0, 0, -CDEP], [0, -hI, 0]], { a: [1.3, 190, 0.2, 0] });
    for (let k = 0; k < nv; k++) { const ry = ybOf(k) + 10 * kh + 54 * kh * 0.92; for (const sx of [-1, 1]) F(6, [[sx * (iw - 0.6), ry + 3.5, 0], [0, 0, -CDEP + 70], [0, -7, 0]], { a: [sx < 0 ? 1.7 : 2.5, 160, 0.25, 0] }); }
    for (let m = 0; m <= nv; m++) F(6, front(-iw, PLINTH + m * slot + GAP, 1, PW, GAP), { a: [0.05, 1e6, 1, 0] });
    lacq('plinth', front(-536, PLINTH, -12, 1072, PLINTH));
    for (const sx of [-1, 1]) lacq('side', front(sx < 0 ? -CW / 2 : PW / 2, yt, 2.2, 22, yt));
    lacq('lip', front(-CW / 2, yt, 6, CW, TOPT), 1.25);
    lacq('top', topq(-CW / 2, yt, -CDEP, CW, 566));
    // --- drawers, the one that comes furthest last of the opaque ones
    const idxs = []; for (let k = 0; k < nv; k++) idxs.push(win0 + k);
    for (const i of idxs) drawDrawer(i, now, lacq, ruv);
    // --- metal and cards on top (they never hide anything, they only sit on a plate)
    const showFrame = o.labels !== 'Bare cards', brass = o.labels === 'Steel frames' ? [0.78, 0.8, 0.82] : [1.0, 0.72, 0.36];
    for (const i of idxs) {
      const p = (pv[i] || 0), zf = 2 + p, yb = ybOf(jOf(i)), yc = yb + hh / 2, s = Math.min(1, kh * 1.04);
      for (const sx of [-330, 330]) { const w = 128 * s, h = 34 * s; F(2, front(sx - w / 2, yc - 3 * kh + h / 2, zf + 0.5, w, h), { r: ruv(mt, 'handle'), t0: tex.mt, tint: [0.92, 0.93, 0.94], dark: true, nodepth: true }); }
      const cwid = showFrame ? 150 * s : 158 * s, chei = showFrame ? 37 * s : 40 * s; const k = i;
      F(7, front(-cwid / 2, yc + chei / 2, zf + 0.35, cwid, chei), { r: [0, (k * cards.h) / (cards.h * 12), 1, 1 / 12], t0: tex.card, a: [1, 0, 0, 0] });
      if (showFrame) { const fw = 164 * s, fh = 52 * s; F(2, front(-fw / 2, yc + fh / 2, zf + 0.9, fw, fh), { r: ruv(mt, 'frame'), t0: tex.mt, tint: brass, nodepth: true }); }
    }
  }
  function drawDrawer(i, now, lacq, ruv) {
    const j = jOf(i), p = pv[i] || 0, zf = 2 + p, yb = ybOf(j), yt = yb + hh, fy = floorYOf(i);
    const lq = AT.lacq, ins = AT.inside;
    lacq('plate', front(-PW / 2, yt, zf, PW, hh));
    lacq('edge', topq(-PW / 2, yt, zf - PT, PW, PT), 1.7);
    if (p < 0.5) return;
    const wh = 54 * kh, zi = zf - PT;                                  // z of the plate's inner face
    const wallA = [0, 1.6, 0, 0.1];
    F(1, [[-520, fy + 62 * kh, zi - 0.2], [1040, 0, 0], [0, -72 * kh, 0]], { r: rectUV(ins, ins.pin), t0: tex.in, dark: true, a: [0, 1.6, 0, 0.9] });
    F(3, topq(-520, fy, zi - BOXD, 1040, BOXD), { a: [FLOOR_FLAT * 2, 0, 0, 0], dark: true });
    const s = sheetOf(i), pic = picFor(i), zb = zi - SHEET_BACK, sx0 = -s.w / 2;
    const sd = [[sx0 - 14, fy + 0.3, zb - 14], [s.w + 28, 0, 0], [0, 0, s.h + 30]];
    F(10, sd, { a: [s.w, s.h, s.w + 28, s.h + 30], b: [0.42, 6, 0, 0], nodepth: true, dark: true });
    const ready = pic.cur && pic.cur.ready;
    F(4, topq(sx0, fy + 0.6, zb, s.w, s.h), { t0: pic.cur, tint: pic.col, a: [s.w, s.h, MARG, MARG], b: [TEXTW + MARG, MARGB, ready ? 0 : 1, 0], dark: true });
    const ta = sel >= 0 && i !== sel ? 1 : tA;
    if (ta > 0.01 && works[i]) F(11, topq(sx0 + s.pbw, fy + 0.9, zb + MARG, TXTW, TXTH), { t0: textTex(i), a: [0, ta, 0, 0], dark: true, nodepth: true });
    F(5, topq(-520, fy + 1.2, zi - BOXD, 1040, BOXD), { r: [(ins.tray[0] + 12) / ins.w, (ins.tray[1] + 12) / ins.h, 1560 / ins.w, 750 / ins.h], a: [FLOOR_FLAT, 0, 0, 0], t0: tex.in, mul: true, nodepth: true });
    // walls with their rolled rims
    F(1, [[-520, fy + wh, zi], [0, 0, -BOXD], [0, -56 * kh, 0]], { r: rectUV(ins, ins.wl), t0: tex.in, dark: true, a: wallA });
    F(1, [[520, fy + wh, zi - BOXD], [0, 0, BOXD], [0, -56 * kh, 0]], { r: rectUV(ins, ins.wr), t0: tex.in, dark: true, a: wallA });
    F(1, [[-520, fy + wh, zi - BOXD], [1040, 0, 0], [0, -56 * kh, 0]], { r: rectUV(ins, ins.wb), t0: tex.in, dark: true, a: wallA });
    const rim = (x0, zb2, w, d, r) => F(1, topq(x0, fy + wh, zb2, w, d), { r, t0: tex.in, dark: true });
    const T = ins.tray, u = (x, y, w, h) => [(T[0] + x) / ins.w, (T[1] + y) / ins.h, w / ins.w, h / ins.h];
    rim(-528, zi - BOXD, 8, BOXD, u(0, 12, 12, 750)); rim(520, zi - BOXD, 8, BOXD, u(1572, 12, 12, 750)); rim(-528, zi - BOXD - 8, 1056, 8, u(0, 0, 1584, 12));
  }
  // the words printed on a sheet, one canvas for each work; the same sizes as the real text that arrives on top of them
  function textTex(i) { if (!txt[i]) { txt[i] = makeTex('', true); drawText(i); } return txt[i]; }
  function drawText(i) {
    const w = works[i]; if (!w || !gl) return; const PX = 2, cw = Math.round(TXTW * PX), ch = Math.round(TXTH * PX);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch; const g = c.getContext('2d'); g.fillStyle = INK; g.textBaseline = 'middle';
    const f1 = getComputedStyle(elWork).fontFamily, f2 = getComputedStyle(elLine).fontFamily, mono = '"Chivo Mono", monospace'; let y = 0;
    const put = (t, F, L, face, wt, ls) => { g.font = `${wt} ${F * PX}px ${face}`; if ('letterSpacing' in g) g.letterSpacing = `${ls * F * PX}px`; g.fillText(t, 0, (y + L / 2) * PX); y += L; };
    const wrap = (t, F, L, face, wt, ls) => { g.font = `${wt} ${F * PX}px ${face}`; if ('letterSpacing' in g) g.letterSpacing = `${ls * F * PX}px`; let cur = ''; for (const wd of t.split(' ')) { const t2 = cur ? cur + ' ' + wd : wd; if (cur && g.measureText(t2).width > cw) { put(cur, F, L, face, wt, ls); g.font = `${wt} ${F * PX}px ${face}`; cur = wd; } else cur = t2; } if (cur) put(cur, F, L, face, wt, ls); };
    put(`${pad2(i + 1)} / ${pad2(n)}`, 14, 18, mono, 500, 0); y += 6;
    wrap(w.title, 40, 42, f1, 600, -0.016);
    if (w.year) { y += 8; put(w.year, 14, 18, mono, 500, 0); }
    if (w.line) { y += 12; wrap(w.line, 17, 25, f2, 400, 0); }
    fill(txt[i], c);
  }
  function redrawTexts() { txt.forEach((r, i) => r && drawText(i)); }

  // ---------------------------------------------------------------- DOM follows the camera
  function placeDom(now) {
    if (!VP) return;
    const proj = (x, y, z) => project(VP, W, H, x, y, z);
    for (let k = 0; k < buttons.length; k++) {
      const i = win0 + k, b = buttons[k], p = pv[i] || 0, zf = 2 + p, yb = ybOf(k), yt = yb + hh;
      const q = [proj(-PW / 2, yt, zf), proj(PW / 2, yt, zf), proj(PW / 2, yb, zf), proj(-PW / 2, yb, zf)];
      b.style.transform = homography(PW, hh, q); b.style.zIndex = String(10 + Math.round(p)); b._q = q;
    }
    if (sel >= 0 && lay) {
      const t = lay.text, S = lay.S, c = lay.cam, fy = floorYOf(sel);
      const wx = (px) => c.tx + (px - (W / 2 + c.ox * W / 2)) / S, wz = (py) => c.tz + (py - (H / 2 - c.oy * H / 2)) / S;
      const h = sheet.offsetHeight || 200, x0 = t.x, y0 = t.y;
      const q = [proj(wx(x0), fy, wz(y0)), proj(wx(x0 + t.w), fy, wz(y0)), proj(wx(x0 + t.w), fy, wz(y0 + h)), proj(wx(x0), fy, wz(y0 + h))];
      const settled = !camT; sheet.style.transform = settled ? `translate(${Math.round(x0)}px,${Math.round(y0)}px)` : homography(t.w, h, q);
    }
    cap.style.opacity = sel < 0 && !camT && restCam && restCam.caps > 96 ? '1' : '0';
  }

  // ---------------------------------------------------------------- the loop
  function kick() { busyUntil = performance.now() + 60; if (!raf && alive && visible) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0; if (!alive) return;
    let moving = false;
    // camera tween
    if (camT) {
      const u = clamp((now - camT.t0) / camT.d, 0, 1), e = EASE.out(u), f = camT.from, t = camT.to;
      cam = { el: lerp(f.el, t.el, e), R: lerp(f.R, t.R, e), S: Math.exp(lerp(Math.log(f.S), Math.log(t.S), e)), tx: lerp(f.tx, t.tx, e), ty: lerp(f.ty, t.ty, e), tz: lerp(f.tz, t.tz, e), ox: lerp(f.ox, t.ox, e), oy: lerp(f.oy, t.oy, e) };
      if (u >= 1) { cam = { ...t }; camT = null; } else moving = true;
    }
    for (let i = 0; i < n; i++) {
      const t = pt[i]; if (!t) continue;
      pv[i] = pullNow(i, now);
      if (now < t.t0 + t.d + (reduced() ? 0 : 200)) moving = true; else { pv[i] = t.b; }
    }
    paint(now); placeDom(now);
    const domOn = sel >= 0 && lay && (!camT || (now - camT.t0) / camT.d > 0.55);
    sheet.dataset.show = domOn ? '1' : '0';
    const tgt = sel >= 0 && lay && (!lay.wide || lay.compact || domOn) ? 0 : 1, dt = lastT ? Math.min(60, now - lastT) : 16; lastT = now;
    tA = reduced() ? tgt : tA + (tgt - tA) * (1 - Math.exp(-dt / 85)); if (Math.abs(tgt - tA) > 0.01) moving = true; else tA = tgt;
    if (moving || now < busyUntil) raf = requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------------- input
  let keyboardUser = false;
  function hitAt(x, y) {
    const pt_ = [x, y]; let best = -1, bestZ = -1;
    for (let k = 0; k < buttons.length; k++) { const q = buttons[k]._q; if (q && inQuad(pt_, q)) { const z = pv[win0 + k] || 0; if (z >= bestZ) { bestZ = z; best = win0 + k; } } }
    if (best >= 0) return best;
    if (sel < 0 && VP) { for (let k = 0; k < nv; k++) { const yb = ybOf(k), q = [project(VP, W, H, -PW / 2, yb + hh, 2), project(VP, W, H, PW / 2, yb + hh, 2), project(VP, W, H, PW / 2, yb, 2), project(VP, W, H, -PW / 2, yb, 2)]; if (inQuad(pt_, q)) return win0 + k; } }
    return -1;
  }
  const local = (e) => { const r = root.getBoundingClientRect(); const sx = r.width / Math.max(1, root.offsetWidth); return [(e.clientX - r.left) / sx, (e.clientY - r.top) / sx]; };
  on(root, 'pointermove', (e) => {
    if (e.pointerType !== 'mouse' || sel >= 0) return; keyboardUser = false;
    const [x, y] = local(e); const h = hitAt(x, y);
    root.style.cursor = h >= 0 ? 'pointer' : '';
    if (h !== hover) { hover = h; retarget(performance.now()); kick(); }
  });
  on(root, 'pointerleave', () => { if (hover >= 0) { hover = -1; retarget(performance.now()); kick(); } root.style.cursor = ''; });
  on(root, 'pointerdown', () => { keyboardUser = false; });
  on(root, 'click', (e) => {
    const b = e.target.closest && e.target.closest('button.' + P + 'drawer');
    if (b) { press(+b.dataset.i); return; }
    if (e.target.closest && e.target.closest('.' + P + 'sheet')) return;
    const [x, y] = local(e); const h = hitAt(x, y); if (h >= 0) press(h);
  });
  on(bClose, 'click', () => close()); on(bPrev, 'click', () => step(-1)); on(bNext, 'click', () => step(1));
  on(root, 'keydown', (e) => {
    keyboardUser = true;
    if (e.key === 'Escape' && sel >= 0) { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { if (e.target.closest && (e.target.closest('.' + P + 'drawer') || sel >= 0)) { e.preventDefault(); step(1); } }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { if (e.target.closest && (e.target.closest('.' + P + 'drawer') || sel >= 0)) { e.preventDefault(); step(-1); } }
    else if (e.key === 'Home' && e.target.closest && e.target.closest('.' + P + 'drawer')) { e.preventDefault(); step(-999); }
    else if (e.key === 'End' && e.target.closest && e.target.closest('.' + P + 'drawer')) { e.preventDefault(); step(999); }
  });
  on(root, 'focusin', (e) => { const b = e.target.closest && e.target.closest('button.' + P + 'drawer'); if (b) { lastFocus = +b.dataset.i; for (const x of buttons) x.tabIndex = x === b ? 0 : -1; } });

  // ---------------------------------------------------------------- size, visibility, entrance
  const ro = new ResizeObserver((es) => {
    const r = es[0].contentRect; const w = Math.round(r.width), h = Math.round(r.height); if (!w || !h) return;
    if (w === W && h === H) return; W = w; H = h; dpr = Math.min(2, window.devicePixelRatio || 1);
    camT = null; layout(); if (sel >= 0) { cam = { ...lay.cam }; } else cam = { ...restCam };
    for (let i = 0; i < n; i++) { if (pt[i]) { pv[i] = pt[i].b; } }
    start(); kick();
  });
  const io = new IntersectionObserver((es) => { visible = es[0].isIntersecting; if (visible) kick(); });
  function start() {
    if (entered || !W) return; entered = true; const now = performance.now();
    if (reduced()) { for (let i = 0; i < n; i++) { pv[i] = wantPull(i); pt[i] = { a: pv[i], b: pv[i], t0: now, d: 1, k: 'out', amp: 0 }; } root.dataset.ready = '1'; return; }
    for (let i = 0; i < n; i++) { pv[i] = 0; pt[i] = { a: 0, b: 0, t0: now, d: 1, k: 'out', amp: 0 }; }
    cam = { ...restCam, el: restCam.el + 0.22, S: restCam.S * 0.93 }; camT = { from: { ...cam }, to: { ...restCam }, t0: now + 80, d: 1250 };
    root.dataset.ready = '1';
    const id = setTimeout(() => { timers.delete(id); if (!alive) return; const t = performance.now(); retarget(t); kick(); }, 220); timers.add(id);
    camT.t0 = now + 160;
  }

  // ---------------------------------------------------------------- build
  function rebuild() {
    readSrc(); colours(); setup(); if (gl) { txt.forEach((r) => r && gl.deleteTexture(r.t)); txt.length = 0; }
    for (let i = 0; i < 12; i++) if (pics[i]) { /* keep what is loaded */ }
    if (o._srcChanged) { pics.length = 0; o._srcChanged = false; }
    geometry(); if (W) { layout(); drawCards(); if (sel >= 0) { lay = openView(sel); fillSheet(sel); } }
    updateAria(); kick();
  }
  if (!initGL()) {
    root.classList.add('is-flat'); root.dataset.flat = '1'; colours(); setup();
    // a still version without WebGL: the same buttons, stacked as steel bars; the open one shows its picture
    cv.hidden = true;
    const flat = () => { buttons.length = 0; drawersEl.textContent = ''; works.slice(0, n).forEach((w, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = P + 'drawer'; b.dataset.i = String(i); b.setAttribute('aria-expanded', i === sel ? 'true' : 'false'); const s = document.createElement('span'); s.className = P + 'bar'; s.textContent = `${pad2(i + 1)}  ${w.title}`; b.appendChild(s); if (i === sel) { const im = document.createElement('img'); im.className = P + 'flatpic'; im.alt = w.title; im.src = i === (o.open - 1) && srcCustom ? srcCustom.url : PICS[i % PICS.length][4]; b.appendChild(im); } drawersEl.appendChild(b); buttons.push(b); }); };
    on(root, 'click', (e) => { const b = e.target.closest && e.target.closest('button.' + P + 'drawer'); if (b) { sel = sel === +b.dataset.i ? -1 : +b.dataset.i; flat(); } });
    readSrc(); flat(); sel = Math.max(0, Math.min(n - 1, +o.open - 1)); flat(); root.dataset.ready = '1';
    return { update(next) { o = { ...o, ...next }; readSrc(); colours(); setup(); flat(); }, destroy() { listeners.forEach(([t, ev, fn, opt]) => t.removeEventListener(ev, fn, opt)); drawersEl.textContent = ''; probe.remove(); cv.hidden = false; root.classList.remove('is-flat'); delete root.dataset.flat; delete root.dataset.ready; } };
  }
  loadAtlases(); readSrc(); colours(); setup(); drawCards(); fontsThenCards();
  on(srcImg, 'load', () => { o._srcChanged = true; rebuild(); });
  ro.observe(root); io.observe(root);
  W = root.clientWidth; H = root.clientHeight;
  if (W && H) { dpr = Math.min(2, window.devicePixelRatio || 1); layout(); cam = { ...restCam }; start(); kick(); }
  on(mq, 'change', () => { for (let i = 0; i < n; i++) { pv[i] = wantPull(i); pt[i] = { a: pv[i], b: pv[i], t0: 0, d: 1, k: 'out', amp: 0 }; } kick(); });

  return {
    update(next) {
      const prev = o; o = { ...o, ...next };
      if (next.works !== undefined || next.count !== undefined || next.open !== undefined) { if (next.open !== undefined && sel < 0) half = clamp(Math.round(+o.open) - 1, 0, 11); }
      rebuild(); if (sel < 0) { const now = performance.now(); retarget(now); for (let i = 0; i < n; i++) if (pt[i]) pv[i] = pullNow(i, now); }
      drawCards(); kick();
    },
    destroy() {
      alive = false; cancelAnimationFrame(raf); raf = 0; for (const id of timers) clearTimeout(id); timers.clear(); ro.disconnect(); io.disconnect();
      listeners.forEach(([t, ev, fn, opt]) => t.removeEventListener(ev, fn, opt)); listeners.length = 0;
      while (buttons.length) buttons.pop().remove();
      if (gl) { for (const t of made) gl.deleteTexture(t); if (vbo) gl.deleteBuffer(vbo); if (prog) gl.deleteProgram(prog); const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); const fresh = cv.cloneNode(false); fresh.removeAttribute('width'); fresh.removeAttribute('height'); cv.replaceWith(fresh); }
      probe.remove(); root.style.cursor = ''; root.style.removeProperty('--wall'); root.style.removeProperty('--cap-top'); delete root.dataset.ready; delete root.dataset.mode; delete root.dataset.ground;
      sheet.style.transform = ''; sheet.dataset.show = '0'; live.textContent = '';
    },
    replay() { if (!gl) return; const now = performance.now(); sel = -1; entered = false; camT = null; for (let i = 0; i < n; i++) { pt[i] = { a: 0, b: 0, t0: now, d: 1, k: 'out', amp: 0 }; pv[i] = 0; } layout(); cam = { ...restCam }; start(); kick(); },
  };
}
