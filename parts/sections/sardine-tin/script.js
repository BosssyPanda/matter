// Sardine tin. The whole opening is one picture drawn live in WebGL2: a printed tin lid (colour, relief and wear baked once into textures),
// the bare steel back of the same sheet on the roll, the spiral of its layers at the end of the roll, a winding key, and the flange and wall of the tin.
// One lamp at the top left. The page lies in the tin underneath as ordinary markup; the canvas above it is transparent where the lid is gone.
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const seeded = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hexRgb = (h, d = 0x1f7a6b) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(h).trim()); const n = m ? parseInt(m[1], 16) : d; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const toHex = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`;

// ---- the world, in design px: the picture is 900 of them high and 1440 wide (or as wide as the window is narrower). x right, y towards the viewer, z up. ----
// The lid is as wide as the window allows: on a phone the whole tin is a narrow one and the lid still rolls across it.
const SA = Math.sin((36 * Math.PI) / 180), CA = Math.cos((36 * Math.PI) / 180), D = 5200, YT = 110;
const RHO = (-1.4 * Math.PI) / 180, COSR = Math.cos(RHO), SINR = Math.sin(RHO);
const YN = -640, YNT = -560, YS = 490, YW = 524, LHT = YS - YNT;                 // the lid; its texture starts at YNT; flange YS..YW, then the wall
const R0 = 9, SMIN = 12;                                                        // core of the roll, wound length when closed
let VWV = 1440, X0 = -664, X1 = 664, LWD = 1328, TH = 14, SMAX = 1040, KS = 1.05;  // virtual width, the lid, sheet thickness (exaggerated), wound length when open, size of the key
const setWorld = (vw) => {
  VWV = vw; const m = clamp(vw * 0.07, 30, 56);
  LWD = Math.max(240, Math.round((vw - 2 * m) / 8) * 8); X0 = -LWD / 2; X1 = LWD / 2;
  const f = clamp((LWD - 300) / 1028, 0, 1);
  TH = 9 + 5 * f; KS = 0.58 + 0.47 * f; SMAX = LWD - lerp(20, 288, f * f);
};
const rollR = (s) => Math.sqrt(R0 * R0 + (s * TH) / Math.PI);
const rollPhi = (s) => (TAU * (rollR(s) - R0)) / TH;
const sOf = (p) => SMIN + (SMAX - SMIN) * p;
const INK = { cream: '#EFE4C8', red: '#D8432A', deep: '#0F3D36' };

// ---------------------------------------------------------------- the print
/** One drawing of the lid, used twice: in colour, and as a relief map where white is raised metal.
 *  The print has no thickness of its own: the relief holds only the bead round the edge and the dents, so no letter and no fish has a soft rim. */
function* paint(ctx, mode, tin, W) {
  const H = mode === 'h';
  const f = clamp((W - 300) / 1028, 0, 1);                      // 1 on a wide lid, 0 on the lid of a phone
  const rnd = seeded(27);
  const FACE = '"Dela Gothic One", "Hubot Sans", sans-serif';
  const R = (a, b) => W * lerp(a, b / 1328, f);                   // a share of the lid's width: a on a phone, b design px on a wide lid
  const mg = R(0.075, 84), r0 = lerp(30, 72, f);
  const panel = () => { const x0 = mg, x1 = W - mg, y0 = -300, y1 = 966, r = r0; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y1 - r); ctx.arcTo(x1, y1, x1 - r, y1, r); ctx.lineTo(x0 + r, y1); ctx.arcTo(x0, y1, x0, y1 - r, r); ctx.lineTo(x0, y0); ctx.closePath(); };

  ctx.fillStyle = H ? '#4d4d4d' : tin; ctx.fillRect(0, 0, W, LHT);
  if (H) {                                                                           // the bead round the edge and a dent or two: nothing else stands out of the metal
    const ridge = () => { ctx.beginPath(); ctx.moveTo(26, -200); ctx.lineTo(26, LHT - 26); ctx.lineTo(W - 26, LHT - 26); ctx.lineTo(W - 26, -200); };
    ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    for (const [w, lv] of [[34, 0.4], [24, 0.55], [15, 0.72], [7, 0.86]]) { ctx.lineWidth = w; const v = (lv * 255) | 0; ctx.strokeStyle = `rgb(${v},${v},${v})`; ridge(); ctx.stroke(); }
    const dent = (x, y, r, depth) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(0,0,0,${depth})`); g.addColorStop(0.6, `rgba(0,0,0,${depth * 0.45})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    dent(W - R(0.1, 210), 744, lerp(26, 40, f), 0.5); dent(R(0.2, 206), 236, 16, 0.25);
    yield;
    return;
  }
  {                                                   // the lacquer is never quite the same colour twice: a few broad patches
    const patch = (x, y, r, a, rgb) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
    const k = W / 1328;
    patch(300 * k, 760, 420 * Math.max(k, 0.5), 0.1, '255,255,235'); patch(1120 * k, 260, 380 * Math.max(k, 0.5), 0.09, '0,30,22'); patch(640 * k, 120, 300 * Math.max(k, 0.5), 0.07, '255,255,235'); patch(90 * k, 980, 260 * Math.max(k, 0.5), 0.1, '0,20,14'); patch(1000 * k, 1000, 340 * Math.max(k, 0.5), 0.08, '255,255,235');
  }
  yield;
  // vermilion is the second plate and sits a little beside its drawing: 4 px right, 3 px down
  const RX = 4, RY = 3;
  ctx.save(); panel(); ctx.clip();
  ctx.fillStyle = INK.red; ctx.beginPath(); ctx.arc(W * 0.706 + RX, 706 + RY, Math.max(104, R(0.34, 340)), 0, TAU); ctx.fill();
  const wave = (y0, amp, lam, ph, width) => {
    ctx.lineWidth = width; ctx.strokeStyle = INK.cream; ctx.beginPath();
    for (let x = mg - 30; x <= W - mg + 30; x += 6) { const y = y0 + amp * Math.sin((x / lam) * TAU + ph); if (x === mg - 30) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
  };
  const wl = lerp(0.56, 1, f); wave(903, 11, 168 * wl, 0.4, 20); wave(944, 11, 150 * wl, 2.3, 20);
  yield;

  // three sardines, each its own size, angle and print: the biggest crosses the sun, one is cut by the panel, one runs in from the left
  const fish = (x, y, L, ang, k) => {
    const Hm = 0.112, tb0 = 0.86;
    const w = (tb) => Hm * (Math.pow(Math.sin(Math.PI * Math.pow(tb, 0.74)), 0.78) * (1 - 0.74 * Math.pow(tb, 2.4)) + 0.2 * Math.pow(tb, 3));
    const topY = (t) => -w(t / tb0) * 0.93, botY = (t) => w(t / tb0) * 1.06;
    const trace = () => {
      ctx.beginPath(); ctx.moveTo(0, 0);
      for (let i = 1; i <= 64; i++) { const t = tb0 * Math.pow(i / 64, 1.5); ctx.lineTo(t, topY(t)); }
      ctx.quadraticCurveTo(0.93, -0.032, 1.0, -0.158); ctx.quadraticCurveTo(0.962, -0.05, 0.945, 0); ctx.quadraticCurveTo(0.962, 0.05, 1.0, 0.158); ctx.quadraticCurveTo(0.93, 0.032, tb0, botY(tb0));
      for (let i = 63; i >= 1; i--) { const t = tb0 * Math.pow(i / 64, 1.5); ctx.lineTo(t, botY(t)); }
      ctx.closePath();
    };
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang); ctx.scale(L, L); ctx.lineJoin = 'round';
    ctx.fillStyle = INK.cream;
    ctx.beginPath(); ctx.moveTo(0.37, topY(0.37) + 0.01); ctx.quadraticCurveTo(0.42, -0.135, 0.465, -0.152); ctx.quadraticCurveTo(0.5, -0.125, 0.545, topY(0.545) + 0.008); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0.61, botY(0.61) - 0.008); ctx.quadraticCurveTo(0.645, 0.118, 0.69, 0.122); ctx.quadraticCurveTo(0.69, 0.095, 0.72, botY(0.72) - 0.006); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0.43, botY(0.43) - 0.008); ctx.quadraticCurveTo(0.455, 0.12, 0.495, 0.124); ctx.quadraticCurveTo(0.5, 0.1, 0.53, botY(0.53) - 0.006); ctx.closePath(); ctx.fill();
    trace(); ctx.fill();
    ctx.save(); trace(); ctx.clip();                                                // the dark back, with a wavy lower edge
    ctx.fillStyle = INK.deep; ctx.beginPath(); ctx.moveTo(-0.02, -0.3); ctx.lineTo(1.05, -0.3); ctx.lineTo(1.05, -0.02);
    for (let t = 1.05; t >= -0.02; t -= 0.01) ctx.lineTo(t, -0.036 + 0.006 * Math.sin(t * 46 + k) + 0.02 * (t < 0.14 ? (0.14 - t) * 3 : 0) + 0.022 * Math.max(0, t - 0.6));
    ctx.closePath(); ctx.fill(); ctx.restore();
    ctx.fillStyle = INK.red; ctx.beginPath(); ctx.ellipse(0.182 + RX / L, 0.015 + RY / L, 0.0105, 0.078, 0.08, 0, TAU); ctx.fill();         // blush at the gill, printed off register
    ctx.strokeStyle = INK.deep; ctx.lineCap = 'round'; ctx.lineWidth = 0.0058; ctx.beginPath(); ctx.arc(0.205, -0.004, 0.088, -1.05, 1.15); ctx.stroke();
    ctx.fillStyle = INK.red; ctx.beginPath(); ctx.arc(0.069 + RX / L, -0.01 + RY / L, 0.0235, 0, TAU); ctx.fill(); ctx.fillStyle = INK.deep; ctx.beginPath(); ctx.arc(0.066, -0.012, 0.0125, 0, TAU); ctx.fill();
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(0.3 + i * 0.072, -0.002 + 0.004 * Math.sin(i * 1.7 + k), 0.0066, 0, TAU); ctx.fill(); }
    ctx.restore();
  };
  const L1 = R(0.9, 1000);
  fish(R(0.03, 200), 702, L1, -0.11, 0.3);
  fish(R(-0.02, 118), 540, L1 * 0.54, -0.04, 1.9);
  fish(R(0.58, 1000), 468, L1 * 0.36, 0.16, 4.1);
  ctx.restore();
  yield;

  // panel line, drawn over everything else
  ctx.lineWidth = 5; ctx.strokeStyle = INK.cream; panel(); ctx.stroke();

  // type, letter by letter
  const run = (txt, x, y, size, color, track = 0) => {
    ctx.font = `400 ${size}px ${FACE}`; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = color;
    let cx = x;
    for (const ch of txt) { const w = ctx.measureText(ch).width; if (ch !== ' ') ctx.fillText(ch, cx, y); cx += w + track; }
    return cx - x - track;
  };
  const measure = (txt, size, track) => { ctx.font = `400 ${size}px ${FACE}`; let w = 0; for (const ch of txt) w += ctx.measureText(ch).width + track; return w - track; };
  const tx = R(0.13, 126);
  const f1 = (100 * R(0.74, 864)) / measure('SARDINES', 100, -1.5);
  run('SARDINES', tx, 342, f1, INK.cream, -1.5);
  const f2 = (100 * R(0.42, 392)) / measure('IN OLIVE OIL', 100, 2);
  const y2 = 342 + f1 * 0.57;
  run('IN OLIVE OIL', tx + 4, y2, f2, INK.cream, 2);
  ctx.fillStyle = INK.red; ctx.fillRect(tx + 4 + RX, y2 + 20 + RY, lerp(70, 120, f), 9);
  run('NET 120 g  4.2 OZ', tx + 2, 866, lerp(15, 21, f), INK.cream, 1.6);
  ctx.fillStyle = INK.deep; ctx.font = `400 ${lerp(13, 17, f)}px "Hubot Sans", sans-serif`; ctx.textAlign = 'right'; ctx.fillText('L 0347   05 29   P4', W - mg - lerp(6, 114, f), 1002); ctx.textAlign = 'left';
  yield;

  ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,40,34,.55)';                       // the score line where the lid was cut from the tin
  ctx.beginPath(); ctx.moveTo(8, -200); ctx.lineTo(8, LHT - 8); ctx.lineTo(W - 8, LHT - 8); ctx.lineTo(W - 8, -200); ctx.stroke();
  // a little rust where the paint was chipped at one corner, and nowhere else
  for (let i = 0; i < 46; i++) { const a = rnd() * rnd(); const x = W - 30 - rnd() * 90 * a * 2, y = LHT - 30 - rnd() * 70 * a * 2; ctx.fillStyle = `rgba(${150 + rnd() * 40 | 0},${70 + rnd() * 20 | 0},30,${0.35 + rnd() * 0.5})`; ctx.beginPath(); ctx.arc(x, y, 0.6 + rnd() * 1.5, 0, TAU); ctx.fill(); }
}

/** Blurs one channel with a running box; the edges repeat. */
function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h), d = 2 * r + 1;
  for (let y = 0; y < h; y++) { const row = y * w; let acc = 0; for (let x = -r; x <= r; x++) acc += src[row + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { tmp[row + x] = acc / d; acc += src[row + Math.min(w - 1, x + r + 1)] - src[row + Math.max(0, x - r)]; } }
  for (let x = 0; x < w; x++) { let acc = 0; for (let y = -r; y <= r; y++) acc += tmp[clamp(y, 0, h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = acc / d; acc += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; } }
  return out;
}

/** Colour texture and data texture (R relief, G bare metal, B grime). Yields between the heavy steps so the page is never held up for long. */
function* bakeTin(tinHex, W) {
  const k = W / 1328;
  const K = clamp(Math.sqrt(4.6e6 / (W * LHT)), 1.6, 2.6), PW = Math.round(W * K), PH = Math.round(LHT * K);
  const pc = document.createElement('canvas'); pc.width = PW; pc.height = PH;
  const pctx = pc.getContext('2d'); pctx.scale(K, K);
  yield* paint(pctx, 'c', tinHex, W);
  const K2 = 0.9, DW = Math.round(W * K2), DH = Math.round(LHT * K2);
  const hc = document.createElement('canvas'); hc.width = DW; hc.height = DH;
  const hctx = hc.getContext('2d', { willReadFrequently: true }); hctx.scale(K2, K2);
  yield* paint(hctx, 'h', tinHex, W);
  const hd = hctx.getImageData(0, 0, DW, DH).data, h0 = new Float32Array(DW * DH);
  for (let i = 0; i < h0.length; i++) h0[i] = hd[i * 4] / 255;
  yield;
  let h1 = boxBlur(h0, DW, DH, 2); h1 = boxBlur(h1, DW, DH, 2);
  yield;
  const wide = boxBlur(h1, DW, DH, 7);
  yield;
  // wear: a few scratches in every direction, one scuffed place, and the paint worn off the tops of the ridge
  const wc = document.createElement('canvas'); wc.width = DW; wc.height = DH;
  const w = wc.getContext('2d', { willReadFrequently: true }); w.scale(K2, K2); w.fillStyle = '#000'; w.fillRect(0, 0, W, LHT); w.lineCap = 'round';
  const rnd = seeded(91);
  for (let i = 0; i < 26; i++) { const x = rnd() * W, y = 80 + rnd() * (LHT - 240), a = rnd() * Math.PI, l = 8 + rnd() * rnd() * 150; w.strokeStyle = `rgba(255,255,255,${0.18 + rnd() * 0.45})`; w.lineWidth = 0.5 + rnd() * rnd() * 1.6; w.beginPath(); w.moveTo(x, y); w.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.9); w.stroke(); }
  w.strokeStyle = 'rgba(255,255,255,.8)'; w.lineWidth = 1.1; w.beginPath(); w.moveTo(120 * k, 930); w.quadraticCurveTo(520 * k, 880, 1010 * k, 610); w.stroke();        // one long one, drawn by something sliding over the lid
  const scuff = (cx, cy, rx, ry, n, dir) => { for (let i = 0; i < n; i++) { const a = rnd() * TAU, r = Math.sqrt(rnd()), x = cx + Math.cos(a) * rx * r, y = cy + Math.sin(a) * ry * r, l = 8 + rnd() * 30; w.strokeStyle = `rgba(255,255,255,${0.12 + rnd() * 0.4})`; w.lineWidth = 0.6 + rnd() * 1.4; w.beginPath(); w.moveTo(x, y); w.lineTo(x + Math.cos(dir + (rnd() - 0.5) * 0.35) * l, y + Math.sin(dir + (rnd() - 0.5) * 0.35) * l); w.stroke(); } };
  scuff(W - 142, 200, 90, 50, 24, 2.2);
  const wd = w.getImageData(0, 0, DW, DH).data;
  const gc = document.createElement('canvas'); gc.width = DW; gc.height = DH;
  const g = gc.getContext('2d', { willReadFrequently: true }); g.scale(K2, K2); g.fillStyle = '#000'; g.fillRect(0, 0, W, LHT);
  const blot = (x, y, rx, ry, a) => { g.save(); g.translate(x, y); g.scale(rx, ry); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 1); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-1, -1, 2, 2); g.restore(); };
  blot(200 * k, 840, 150 * Math.max(k, 0.5), 60, 0.55); blot(W - 270 * Math.max(k, 0.3), 900, 220 * Math.max(k, 0.5), 50, 0.4); blot(W - 100, 330, 70, 160, 0.3); blot(W * 0.47, 250, 200 * Math.max(k, 0.5), 90, 0.2);
  for (let i = 0; i < 6; i++) blot(90 + rnd() * (W - 180), 120 + rnd() * 800, 20 + rnd() * 30, 14 + rnd() * 20, 0.3);                                  // fingerprints are round-ish
  const gd = g.getImageData(0, 0, DW, DH).data;
  yield;
  const data = new Uint8Array(DW * DH * 4);
  for (let y = 0; y < DH; y++) for (let x = 0; x < DW; x++) {
    const i = y * DW + x, o = i * 4;
    const lx = x / K2, ly = y / K2, edgeZone = smooth(70, 40, Math.min(lx, W - lx, LHT - ly));
    const ridge = edgeZone * clamp((h1[i] - wide[i] - 0.045) * 7, 0, 1) * 0.5;      // the paint is thin on the whole bead, evenly, not in bits
    data[o] = clamp(h1[i], 0, 1) * 255;
    data[o + 1] = clamp(Math.max(wd[o] / 255 * 0.9, ridge), 0, 1) * 255;
    data[o + 2] = gd[o];
    data[o + 3] = 255;
  }
  yield;
  return { print: pc, data, dw: DW, dh: DH, w: W };
}

// ---------------------------------------------------------------- the shaders
const VS = `#version 300 es
in vec3 a_pos; in vec3 a_n; in vec3 a_t; in vec2 a_uv; in vec2 a_aux;
uniform vec2 u_size; uniform float u_scale; uniform float u_cb; uniform float u_cx;
out vec3 v_p; out vec3 v_n; out vec3 v_t; out vec2 v_uv; out vec2 v_aux;
const float SA = ${SA.toFixed(6)}, CA = ${CA.toFixed(6)}, D = ${D.toFixed(1)}, YT = ${YT.toFixed(1)};
const vec2 ROT = vec2(${COSR.toFixed(6)}, ${SINR.toFixed(6)});
void main() {
  vec3 q = a_pos - vec3(0., YT, 0.);
  float yu = -q.y * CA + q.z * SA;
  float dep = D + (-q.y * SA - q.z * CA);
  vec2 s = D * vec2(q.x, yu) / dep;
  s = vec2(ROT.x * s.x - ROT.y * s.y, ROT.y * s.x + ROT.x * s.y);
  vec2 px = vec2((s.x + u_cx) * u_scale, u_size.y - (s.y + 450. - u_cb) * u_scale);
  vec2 nd = vec2(px.x / u_size.x * 2. - 1., 1. - px.y / u_size.y * 2.);
  float n = 3000., f = 9000.;
  gl_Position = vec4(nd * dep, ((f + n) * dep - 2. * f * n) / (f - n), dep);
  v_p = a_pos; v_n = a_n; v_t = a_t; v_uv = a_uv; v_aux = a_aux;
}`;

const FS = `#version 300 es
precision highp float;
in vec3 v_p; in vec3 v_n; in vec3 v_t; in vec2 v_uv; in vec2 v_aux;
uniform sampler2D u_print; uniform sampler2D u_data;
uniform float u_x0; uniform vec3 u_eye; uniform vec4 u_roll; uniform vec3 u_tin; uniform vec3 u_ground; uniform vec2 u_lid; uniform float u_expo;
out vec4 o;
const vec3 L = vec3(-.4496, -.4996, .7394);
const vec3 LAMP = vec3(1., .9, .76) * 1.4;
const float YS = ${YS.toFixed(1)};
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = .5, s = 0.; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= .5; } return s; }
vec3 lin(vec3 c) { return pow(max(c, vec3(0.)), vec3(2.2)); }

// What the tin sees around it: a counter below, a dim room above, and one big soft lamp at the top left with a hard edge on its lower right side.
vec3 envBase(vec3 R, float rough) {
  float dn = smoothstep(0., -.95, R.z);
  vec3 floorC = mix(vec3(.46, .50, .51), vec3(.07, .085, .09), dn);
  float up = smoothstep(0., 1.2, asin(clamp(R.z, -1., 1.)));
  vec3 skyC = mix(vec3(.30, .35, .38), vec3(.02, .03, .045), up);
  float k = .05 + rough * .25;
  vec3 c = mix(floorC, skyC, smoothstep(-k, k, R.z));
  c = mix(c, u_ground * .9 + .02, .55 * smoothstep(-.25, -.75, R.x) * smoothstep(.6, .05, R.z) * smoothstep(-.45, -.05, R.z));   // the page lies low on the left
  c = mix(c, vec3(.03, .22, .17), .35 * smoothstep(.25, .75, R.x) * smoothstep(.5, .05, R.z) * smoothstep(-.45, -.05, R.z));    // the lid lies low on the right
  return c;
}
float envBox(vec3 R, float rough) {
  float el = asin(clamp(R.z, -1., 1.)), az = atan(R.x, -R.y);
  float w = .03 + rough * .6;
  float a = (az + 1.3) / 1.12, e = (el - .3) / .98;
  float pa = pow(clamp(a, 0., 1.), 2.1) * (1. - smoothstep(1. - w * .35, 1. + w * .12, a));
  float pe = smoothstep(0., .22 + w, e) * (1. - smoothstep(.72 - w, 1., e));
  return 2.7 * pa * pe * smoothstep(-.1, 0., a);
}
float rollShadow(vec3 P) {
  float R = u_roll.y; vec2 C = vec2(u_roll.x, R);
  vec2 u = normalize(L.xz); vec2 w = P.xz - C;
  float along = dot(w, u), perp = abs(w.x * u.y - w.y * u.x);
  float sw = 2.5 + .1 * max(-along, 0.);
  float cover = .82 * (1. - smoothstep(R - sw, R + sw, perp)) * (1. - smoothstep(-R * .2, R * .5, along));
  float dxz = max(-along - sqrt(max(R * R - perp * perp, 0.)), 0.);
  float yh = P.y + L.y * dxz / length(L.xz);
  return 1. - cover * (1. - smoothstep(YS - 5., YS + 5., yh));
}
vec3 amb(vec3 N) { return mix(vec3(.10, .11, .10), vec3(.22, .29, .33), N.z * .5 + .5); }
vec3 lit(vec3 P, vec3 N, vec3 V, vec3 alb, float metal, float rough, float coat, float sh, float ao) {
  float NL = max(dot(N, L), 0.), NV = max(dot(N, V), .02);
  vec3 F0 = mix(vec3(.045), alb, metal);
  vec3 F = F0 + (1. - F0) * pow(1. - NV, 5.) * (1. - rough * .7);
  vec3 R = reflect(-V, N);
  vec3 diff = alb * (1. - metal) * (amb(N) * ao + LAMP * NL * sh);
  vec3 refl = (envBase(R, rough) * ao + vec3(1., .93, .8) * envBox(R, rough) * sh) * F * coat;
  return diff + refl;
}
vec3 metalSteel(vec3 P, vec3 N, vec3 V, float rough, float sh, float ao, vec3 tint) {
  return lit(P, N, V, tint, 1., rough, 1., sh, ao);
}

void main() {
  int kind = int(v_aux.x + .5);
  vec3 P = v_p, V = normalize(u_eye - P), N = normalize(v_n);
  vec3 c = vec3(0.);
  if (kind == 7) { // the page, in the tin: only what the tin does to its light
    float a = .1 + .5 * exp(-max(P.x - u_x0, 0.) / 24.);
    a += .42 * exp(-max(u_roll.x - u_roll.y - P.x, 0.) / 30.) * step(P.x, u_roll.x);
    a += .3 * exp(-max(YS - P.y, 0.) / 20.);
    o = vec4(0., 0., 0., clamp(a, 0., .85)); return;
  }
  if (kind == 0) { // the lid
    vec2 uv = v_uv;
    vec4 pr = texture(u_print, uv);
    float ex = 1.6 / u_lid.x, ey = 1.6 / u_lid.y;
    float hx = texture(u_data, uv + vec2(ex, 0.)).r - texture(u_data, uv - vec2(ex, 0.)).r;
    float hy = texture(u_data, uv + vec2(0., ey)).r - texture(u_data, uv - vec2(0., ey)).r;
    vec3 dt = texture(u_data, uv).rgb;
    N = normalize(vec3(-hx * 3.4, -hy * 3.4, 1.));
    N = normalize(N + vec3((P.x - 150.) * -.00007, (P.y - 100.) * -.00007, 0.));   // the lid is a little pillowed
    float wear = dt.g, grime = dt.b;
    vec3 alb = lin(pr.rgb) * (1. - .32 * grime);
    alb = mix(alb, vec3(.62, .64, .65), wear);
    float metal = wear * .8, rough = mix(.08, .3, wear);
    float sh = rollShadow(P);
    float ao = 1. - .5 * exp(-max(P.x - u_roll.x, 0.) / (u_roll.y * .45)) * smoothstep(-2., 6., P.x - u_roll.x);
    c = lit(P, N, V, alb, metal, rough, mix(.85, 1., wear), sh, ao);
    // the tear line: a dark seam at the flange side
  } else if (kind == 1) { // the back of the sheet, rolled
    float nf = fbm(vec2(P.y * .012, P.x * .05));
    vec3 tint = vec3(.76, .78, .79) * (.9 + .16 * nf) * mix(vec3(1.), vec3(1.05, 1., .9), smoothstep(.55, .8, fbm(P.xy * .02 + 3.)));
    N = normalize(N + vec3(0., (vn(vec2(P.y * .9, P.x * .03)) - .5) * .05, 0.));
    float ao = mix(.35, 1., smoothstep(0., u_roll.y * .9, P.z));
    float sh = 1.;
    c = metalSteel(P, N, V, .2, sh, ao, tint);
  } else if (kind == 2) { // flange
    float cd = v_aux.y; vec3 inw = normalize(v_t);
    float bump = sin(clamp(cd / 15., 0., 1.) * 3.14159) * step(cd, 15.);
    float slope = cos(clamp(cd / 15., 0., 1.) * 3.14159) * step(cd, 15.) * .21 * 3.2;
    N = normalize(vec3(0., 0., 1.) + inw * slope);
    float nf = fbm(P.xy * .03);
    vec3 tint = vec3(.58, .6, .61) * (.95 + .06 * nf);
    N = normalize(N + vec3((fbm(P.xy * .012) - .5) * .004, (fbm(P.yx * .01 + 9.) - .5) * .004, 0.));
    float sh = rollShadow(P);
    c = metalSteel(P, N, V, .3, sh, .9, tint);
    c *= mix(.34, 1., exp(-cd / 46.));                       // the lamp lights the steel at the lid and runs out into the dark away from it
    float edge = smoothstep(3., 0., cd) * (.3 + 1.2 * pow(vn(vec2(dot(P.xy, vec2(abs(inw.y), abs(inw.x))) * .3, 2.)), 2.));
    c += vec3(1., .96, .88) * edge * .9 * sh;
  } else if (kind == 3) { // wall of the tin, facing away from the lamp
    float z = P.z;
    float t = smoothstep(-20., 0., z);
    N = normalize(vec3(0., 1., 1.1 * t));
    vec3 alb = u_tin * (.5 + .05 * vn(vec2(P.x * .9, P.z * .4))) * (1. - .22 * smoothstep(-60., -300., z));
    c = lit(P, N, V, alb, 0., .12, 1., 1., 1.);
    c += vec3(1., .95, .85) * .6 * t * t * smoothstep(-70., -600., -P.x);
    c += vec3(1., .96, .88) * .55 * smoothstep(-5., 0., z) * (.35 + .65 * smoothstep(-250., -700., -P.x));   // the lip of the wall
  } else if (kind == 4) { // the key
    float sh = rollShadow(P);
    c = metalSteel(P, N, V, .1, sh, .95, vec3(.82, .83, .84));
  } else if (kind == 5) { // the layers at the end of the roll
    float bev = v_aux.y, rad = v_uv.x;
    vec3 rd = normalize(v_t);
    float tilt = smoothstep(.35, 1., abs(bev)) * sign(bev);
    N = normalize(vec3(0., 1., 0.) + rd * tilt * 1.5);
    float ao = mix(.3, 1., smoothstep(0., .8, rad));
    float nf = fbm(vec2(atan(rd.z, rd.x) * 2.5, rad * 6.));
    c = metalSteel(P, N, V, .16, 1., ao, vec3(.8, .82, .83) * (.85 + .2 * nf));
    c += vec3(1., .95, .85) * smoothstep(.55, 1., bev) * max(dot(rd, normalize(vec3(-.5, 0., .8))), 0.) * .5 * ao;
  } else if (kind == 6) { // the dark between the layers
    float rad = v_uv.x;
    c = vec3(.012, .02, .02) + vec3(.02, .05, .04) * smoothstep(.6, 1., rad);
  } else { // inner wall of the tin
    c = lit(P, N, V, vec3(.35, .37, .38), 0., .3, 1., 1., .5) * .35;
  }
  c *= u_expo;
  c = 1. - exp(-1.3 * c);
  c = pow(c, vec3(1. / 2.2));
  o = vec4(c, 1.);
}`;

// ---------------------------------------------------------------- geometry
const STRIDE = 13;
class Batch {
  constructor(cap) { this.a = new Float32Array(cap * STRIDE); this.n = 0; }
  v(p, n, t, u, v, k, e) { const a = this.a, i = this.n++ * STRIDE; a[i] = p[0]; a[i + 1] = p[1]; a[i + 2] = p[2]; a[i + 3] = n[0]; a[i + 4] = n[1]; a[i + 5] = n[2]; a[i + 6] = t[0]; a[i + 7] = t[1]; a[i + 8] = t[2]; a[i + 9] = u; a[i + 10] = v; a[i + 11] = k; a[i + 12] = e; }
  tri(A, B, C) { this.v(...A); this.v(...B); this.v(...C); }
  quad(A, B, C, Dd) { this.tri(A, B, C); this.tri(A, C, Dd); }
}
const Z3 = [0, 0, 0];
/** A vertex as an array for Batch.v: position, normal, tangent, u, v, kind, extra. */
const vx = (p, n, t, u, v, k, e) => [p, n, t, u, v, k, e];

function buildStatic(b) {
  const up = [0, 0, 1];
  b.quad(vx([X0, -800, -30], up, Z3, 0, 0, 7, 0), vx([X1, -800, -30], up, Z3, 0, 0, 7, 0), vx([X1, YS, -30], up, Z3, 0, 0, 7, 0), vx([X0, YS, -30], up, Z3, 0, 0, 7, 0));
  // flanges: aux.y is the distance from the inner edge; the tangent points from the flange into the opening
  const fl = (x0, x1, y0, y1, dist, dir) => b.quad(vx([x0, y0, 0], up, dir, 0, 0, 2, dist(x0, y0)), vx([x1, y0, 0], up, dir, 0, 0, 2, dist(x1, y0)), vx([x1, y1, 0], up, dir, 0, 0, 2, dist(x1, y1)), vx([x0, y1, 0], up, dir, 0, 0, 2, dist(x0, y1)));
  fl(-900, X0, -900, YW, (x) => X0 - x, [1, 0, 0]);
  fl(X1, 900, -900, YW, (x) => x - X1, [-1, 0, 0]);
  fl(X0, X1, YS, YW, (x, y) => y - YS, [0, -1, 0]);
  const wn = [0, 1, 0];
  b.quad(vx([-900, YW, 0], wn, Z3, 0, 0, 3, 0), vx([900, YW, 0], wn, Z3, 0, 0, 3, 0), vx([900, YW, -800], wn, Z3, 0, 0, 3, 0), vx([-900, YW, -800], wn, Z3, 0, 0, 3, 0));
  const iw = (x, nx) => b.quad(vx([x, -900, 0], [nx, 0, 0], Z3, 0, 0, 8, 0), vx([x, YS, 0], [nx, 0, 0], Z3, 0, 0, 8, 0), vx([x, YS, -30], [nx, 0, 0], Z3, 0, 0, 8, 0), vx([x, -900, -30], [nx, 0, 0], Z3, 0, 0, 8, 0));
  iw(X0, 1); iw(X1, -1);
}

function buildMoving(b, p) {
  const s = sOf(p), R = rollR(s), xc = X0 + s, phiMax = rollPhi(s), bp = TH / TAU;
  const up = [0, 0, 1];
  // the lid that is still flat
  if (xc < X1) {
    const u0 = (xc - X0) / LWD, v0 = (YN - YNT) / LHT;
    b.quad(vx([xc, YN, 0], up, [1, 0, 0], u0, v0, 0, 0), vx([X1, YN, 0], up, [1, 0, 0], 1, v0, 0, 0), vx([X1, YS, 0], up, [1, 0, 0], 1, 1, 0, 0), vx([xc, YS, 0], up, [1, 0, 0], u0, 1, 0, 0));
  }
  // the outer turn of the roll: the bare back of the sheet
  const top = Math.min(phiMax, TAU * 1.04), steps = Math.max(8, Math.ceil(top / 0.06));
  const at = (ph, y) => { const r = R - bp * ph, sn = Math.sin(ph), cs = Math.cos(ph); return vx([xc - r * sn, y, R - r * cs], [-sn, 0, -cs], [-cs, 0, sn], ph, y, 1, 0); };
  for (let i = 0; i < steps; i++) { const a = (top * i) / steps, c = (top * (i + 1)) / steps; b.quad(at(a, YN), at(c, YN), at(c, YS), at(a, YS)); }
  // the end of the roll, seen from the front: dark disc, then the spiral ribbon with bevelled edges
  const cap = (ph, r, e) => { const sn = Math.sin(ph), cs = Math.cos(ph); return [[xc - r * sn, YS, R - r * cs], [0, 1, 0], [-sn, 0, -cs], r / R, 0, 5, e]; };
  const disc = 40;
  for (let i = 0; i < disc; i++) { const a = (TAU * i) / disc, c = (TAU * (i + 1)) / disc; const cen = vx([xc, YS - 0.6, R], [0, 1, 0], Z3, 0, 0, 6, 0); const q = (ph) => vx([xc - R * Math.sin(ph), YS - 0.6, R - R * Math.cos(ph)], [0, 1, 0], Z3, 1, 0, 6, 0); b.tri(cen, q(a), q(c)); }
  const hw = TH * 0.44;
  let ph = 0; let prev = null;
  while (ph <= phiMax + 1e-6) {
    const r = R - bp * ph;
    const cur = [cap(ph, r - hw, -1), cap(ph, r + hw, 1)];
    if (prev) { b.quad(prev[0], cur[0], cur[1], prev[1]); }
    prev = cur; if (ph >= phiMax) break;
    ph = Math.min(phiMax, ph + clamp(2.4 / Math.max(r, 8), 0.025, 0.1));
  }
  // the key: a shaft out of the end of the roll, and a flat winder with a ring, turning with the roll
  const theta = -(rollPhi(s) - rollPhi(SMIN));
  const Y0 = YS + 46, Y1 = YS + 55;
  const d = [Math.cos(theta), Math.sin(theta)], e = [-Math.sin(theta), Math.cos(theta)];
  const Pt = (a, bb, y) => [xc + (d[0] * a + e[0] * bb) * KS, y, R + (d[1] * a + e[1] * bb) * KS];
  const Nr = (a, bb) => [d[0] * a + e[0] * bb, 0, d[1] * a + e[1] * bb];
  const front = [0, 1, 0], back = [0, -1, 0];
  const SEG = 22;
  // shaft
  for (let i = 0; i < SEG; i++) { const a0 = (TAU * i) / SEG, a1 = (TAU * (i + 1)) / SEG, r = 7.5; const P = (a, y) => vx([xc + r * Math.cos(a), y, R + r * Math.sin(a)], [Math.cos(a), 0, Math.sin(a)], Z3, 0, 0, 4, 0); b.quad(P(a0, YS), P(a1, YS), P(a1, Y0), P(a0, Y0)); }
  // hub, blade, ring, all one thickness
  const disk = (ca, cb, ro, ri) => {
    for (let i = 0; i < SEG + 6; i++) {
      const a0 = (TAU * i) / (SEG + 6), a1 = (TAU * (i + 1)) / (SEG + 6);
      const o0 = [ca + ro * Math.cos(a0), cb + ro * Math.sin(a0)], o1 = [ca + ro * Math.cos(a1), cb + ro * Math.sin(a1)];
      const i0 = [ca + ri * Math.cos(a0), cb + ri * Math.sin(a0)], i1 = [ca + ri * Math.cos(a1), cb + ri * Math.sin(a1)];
      b.quad(vx(Pt(...o0, Y1), front, Z3, 0, 0, 4, 0), vx(Pt(...o1, Y1), front, Z3, 0, 0, 4, 0), vx(Pt(...i1, Y1), front, Z3, 0, 0, 4, 0), vx(Pt(...i0, Y1), front, Z3, 0, 0, 4, 0));
      const n0 = Nr(Math.cos(a0), Math.sin(a0)), n1 = Nr(Math.cos(a1), Math.sin(a1));
      b.quad(vx(Pt(...o0, Y1), n0, Z3, 0, 0, 4, 0), vx(Pt(...o1, Y1), n1, Z3, 0, 0, 4, 0), vx(Pt(...o1, Y0), n1, Z3, 0, 0, 4, 0), vx(Pt(...o0, Y0), n0, Z3, 0, 0, 4, 0));
      if (ri > 0) { const m0 = n0.map((v) => -v), m1 = n1.map((v) => -v); b.quad(vx(Pt(...i0, Y1), m0, Z3, 0, 0, 4, 0), vx(Pt(...i1, Y1), m1, Z3, 0, 0, 4, 0), vx(Pt(...i1, Y0), m1, Z3, 0, 0, 4, 0), vx(Pt(...i0, Y0), m0, Z3, 0, 0, 4, 0)); }
    }
  };
  disk(0, 0, 20, 0); disk(100, 0, 41, 21.5);
  const rect = (a0, a1, b0, b1) => {
    b.quad(vx(Pt(a0, b0, Y1), front, Z3, 0, 0, 4, 0), vx(Pt(a1, b0, Y1), front, Z3, 0, 0, 4, 0), vx(Pt(a1, b1, Y1), front, Z3, 0, 0, 4, 0), vx(Pt(a0, b1, Y1), front, Z3, 0, 0, 4, 0));
    const wall = (pa, pb, n) => b.quad(vx(Pt(...pa, Y1), n, Z3, 0, 0, 4, 0), vx(Pt(...pb, Y1), n, Z3, 0, 0, 4, 0), vx(Pt(...pb, Y0), n, Z3, 0, 0, 4, 0), vx(Pt(...pa, Y0), n, Z3, 0, 0, 4, 0));
    wall([a0, b1], [a1, b1], Nr(0, 1)); wall([a1, b0], [a0, b0], Nr(0, -1));
  };
  rect(10, 66, -10.5, 10.5);
}

// ---------------------------------------------------------------- the fish under the lid
// Drawn flat, in the inks of the lid. Every fish has its own numbers out of a seed: length, belly, stripe, spots, bend, where the red plate landed.
const fm = (v) => Math.round(v * 10) / 10;
const spl = (pts) => {
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], e = pts[Math.min(pts.length - 1, i + 2)];
    d += `C${fm(b[0] + (c[0] - a[0]) / 6)},${fm(b[1] + (c[1] - a[1]) / 6)} ${fm(c[0] - (e[0] - b[0]) / 6)},${fm(c[1] - (e[1] - b[1]) / 6)} ${fm(c[0])},${fm(c[1])}`;
  }
  return d;
};
const pt = (p) => `${fm(p[0])},${fm(p[1])}`;
/** One sardine with its head at (0, 0) looking left, L long, hm half as thick as long. Returns what is drawn under it (oil shadow, knock-out) and the fish itself. */
function fishSvg(x, y, L, hm, dir, seed) {
  const r = seeded(seed), R = (a, b) => a + (b - a) * r();
  const tb0 = R(0.83, 0.88), bend = R(-0.026, 0.026), ph = R(0, 6.3), kb = R(0.34, 0.5), kc = R(0.15, 0.23), h = hm * R(0.95, 1.05), q = h / 0.112;
  const N = 26, ss = Array.from({ length: N + 1 }, (_, i) => Math.pow(i / N, 1.55));
  const wv = (s) => h * (Math.pow(Math.sin(Math.PI * Math.pow(s, 0.74)), 0.78) * (1 - 0.62 * Math.pow(s, 2.4)) + 0.3 * Math.pow(s, 3));
  const cy = (s) => bend * Math.sin(Math.PI * s * tb0);
  const P = (s, k) => [s * tb0 * L, (cy(s) + (k < 0 ? -wv(s) * 0.93 : wv(s) * 1.06)) * L];
  const top = ss.map((s) => P(s, -1)), bot = ss.map((s) => P(s, 1));
  const at = (a, b, t) => [a[0], a[1] + (b[1] - a[1]) * t];
  const bandB = top.map((a, i) => at(a, bot[i], kb * (1 + 0.1 * Math.sin(ss[i] * 9 + ph))));
  const bandC = bot.map((a, i) => at(a, top[i], kc));
  const rev = (a) => a.slice().reverse();
  const body = `M${pt(top[0])}${spl(top)}L${pt(bot[N])}${spl(rev(bot))}Z`;
  const back = `M${pt(top[0])}${spl(top)}L${pt(bandB[N])}${spl(rev(bandB))}Z`;
  const belly = `M${pt(bot[0])}${spl(bot)}L${pt(bandC[N])}${spl(rev(bandC))}Z`;
  // tail: a fork; the tips are not the same length. It starts on the outline at index iT, so that the outline of the whole fish is one line.
  const iT = Math.round(N * 0.93 ** (1 / 1.55)), e = cy(1) * L, fs = R(0.088, 0.118) * L * q ** 0.5, t0 = top[iT], b0 = bot[iT], nx = L * (tb0 + (1 - tb0) * R(0.5, 0.66));
  const tail = `Q${fm(L * (tb0 + 0.06))},${fm(e - 0.026 * L)} ${fm(L)},${fm(e - fs * R(0.9, 1))}Q${fm(L * 0.965)},${fm(e - 0.04 * L)} ${fm(nx)},${fm(e)}Q${fm(L * 0.965)},${fm(e + 0.04 * L)} ${fm(L)},${fm(e + fs * R(0.9, 1.05))}Q${fm(L * (tb0 + 0.06))},${fm(e + 0.026 * L)} ${pt(b0)}`;
  const fin = `M${pt(t0)}${tail}Z`;
  const outline = `M${pt(top[0])}${spl(top.slice(0, iT + 1))}${tail}${spl(rev(bot.slice(0, iT + 1)))}Z`;
  const da = P(0.5, -1), db = P(0.7, -1), dm = [(da[0] + db[0]) / 2 - 0.012 * L, Math.min(da[1], db[1]) - R(0.024, 0.04) * L * q];
  const dorsal = `M${pt(da)}Q${fm(da[0] + 0.012 * L)},${fm(dm[1] + 0.02 * L)} ${pt(dm)}L${pt(db)}Z`;
  const fin2 = (s0, s1, d) => { const a = P(s0, 1), b = P(s1, 1); return `M${pt(a)}Q${fm(a[0] + 0.02 * L)},${fm(a[1] + d * L * q)} ${fm((a[0] + b[0]) / 2 + 0.012 * L)},${fm(a[1] + d * L * q)}Q${fm(b[0] - 0.02 * L)},${fm(b[1] + d * 0.6 * L * q)} ${pt(b)}Z`; };
  const pelvic = fin2(0.56, 0.7, R(0.016, 0.03)) + fin2(0.74, 0.86, R(0.012, 0.026));
  // head: gill plate, the red plate beside it, the eye
  const gx = 0.205 * L, gy = cy(0.24) * L, gr = 0.088 * L * q, a0 = -1.05, a1 = 1.15;
  const gill = `M${fm(gx + gr * Math.cos(a0))},${fm(gy + gr * Math.sin(a0))}A${fm(gr)},${fm(gr)} 0 0 1 ${fm(gx + gr * Math.cos(a1))},${fm(gy + gr * Math.sin(a1))}`;
  const mx = R(2, 5) * (r() < 0.5 ? -1 : 1), my = R(1.5, 4.5) * (r() < 0.5 ? -1 : 1);
  const bx = 0.182 * L + mx, by = gy + 0.015 * L * q + my;
  const er = 0.0235 * L * q, ex = 0.069 * L + mx * 0.7, ey = cy(0.08) * L - 0.01 * L * q + my * 0.7;
  const lateral = r() < 0.62 ? `<path class="c" fill="none" stroke-width="${fm(Math.max(1.3, 0.0034 * L))}" stroke-linecap="round" d="M${[0.26, 0.4, 0.55, 0.7, 0.82].map((t) => { const i = Math.round((t / tb0) ** (1 / 1.55) * N); return pt(bandB[Math.min(N, i)]); }).join('L')}"/>` : '';
  const nSp = Math.floor(R(0, 7.4)); let spots = '';
  for (let i = 0; i < nSp; i++) { const s = 0.3 + i * 0.072 + R(-0.01, 0.01); spots += `<circle class="s" cx="${fm(s * L)}" cy="${fm((cy(s / tb0) + R(-0.004, 0.012)) * L + 0.02 * L * q)}" r="${fm(0.0066 * L * q * R(0.85, 1.2))}"/>`; }
  let scratch = '';
  if (seed % 3 === 0) {                                   // on some the ink has been scraped off in a few strokes and the steel shows
    const n = 2 + Math.floor(R(0, 3)), sx = R(0.3, 0.62) * L, sy = cy(0.45) * L + R(-0.25, 0.25) * h * L, sa = R(-0.6, 0.4);
    for (let i = 0; i < n; i++) { const l = R(0.04, 0.13) * L, ox2 = sx + i * R(3, 9), oy2 = sy + R(-6, 6); scratch += `<path class="w" fill="none" stroke-width="${fm(R(1, 2.2))}" stroke-linecap="round" d="M${fm(ox2)},${fm(oy2)}l${fm(Math.cos(sa) * l)},${fm(Math.sin(sa) * l)}"/>`; }
  }
  const sil = outline;
  const flip = dir < 0 ? `translate(${fm(x + L)},${fm(y)}) scale(-1,1)` : `translate(${fm(x)},${fm(y)})`;
  const sh = fm(0.011 * L + 2);
  const oil = `<g transform="translate(${fm(dir < 0 ? x + L : x)},${fm(y)}) scale(${dir},1)"><path class="o" transform="translate(${sh * dir},${fm(sh * 1.1)})" d="${sil}"/><path class="ko" stroke-width="${fm(3 + L * 0.004)}" d="${sil}"/></g>`;
  const fish = `<g transform="${flip}" style="--v:${fm(R(0, 17))}%;--vb:${fm(R(0, 40))}%"><path class="k" d="${dorsal}"/><path class="c" d="${pelvic}"/><path class="k" d="${fin}"/><path class="f" d="${body}"/><path class="k" d="${back}"/><path class="c" transform="translate(${fm(-mx * 0.3)},${fm(-my * 0.25)})" d="${belly}"/>${lateral}${spots}`
    + `<path class="c" fill="none" stroke-width="${fm(Math.max(1.3, 0.005 * L))}" stroke-linecap="round" d="${gill}"/><ellipse class="r" cx="${fm(bx)}" cy="${fm(by)}" rx="${fm(0.0105 * L * q ** 0.5)}" ry="${fm(0.078 * L * q)}" transform="rotate(4.6 ${fm(bx)} ${fm(by)})"/>`
    + `<circle class="${r() < 0.55 ? 'r' : 'c'}" cx="${fm(ex)}" cy="${fm(ey)}" r="${fm(er)}"/><circle class="k" cx="${fm(ex - mx * 0.25)}" cy="${fm(ey - my * 0.25)}" r="${fm(er * 0.53)}"/>`
    + `<path class="m" fill="none" stroke-width="${fm(Math.max(1.6, L * 0.0028))}" stroke-linejoin="round" d="${outline}"/>${scratch}</g>`;
  // a little oil on the back of the fish: one arc of light, a different one on each
  const i0 = Math.floor(R(4, 12)), i1 = Math.min(N, i0 + Math.floor(R(6, 12)));
  const glint = `<g transform="${flip}"><path class="g" fill="none" stroke-width="${fm(Math.max(1.8, L * 0.0032))}" stroke-linecap="round" d="M${pt([top[i0][0], top[i0][1] - 6])}${spl(top.slice(i0, i1 + 1).map((p2) => [p2[0], p2[1] - 6]))}"/></g>`;
  return { oil, fish, glint };
}
/** A bay leaf and a red pepper lie across the fish, drawn in the same two inks. */
function leafSvg(x, y, len, ang, seed) {
  const r = seeded(seed), w = len * 0.4, v = [0.2, 0.36, 0.52, 0.68].map((t) => { const yy = w * 0.5 * Math.sin(Math.PI * t) * 0.78; return `M${fm(len * t)},0L${fm(len * (t + 0.13))},${fm(-yy)}M${fm(len * t)},0L${fm(len * (t + 0.13))},${fm(yy)}`; }).join('');
  return `<g transform="translate(${fm(x)},${fm(y)}) rotate(${fm(ang)})"><path class="ko" stroke-width="3" d="M0,0C${fm(len * 0.25)},${fm(-w * 0.66)} ${fm(len * 0.72)},${fm(-w * 0.6)} ${fm(len)},${fm(-w * 0.02)}C${fm(len * 0.72)},${fm(w * 0.6)} ${fm(len * 0.25)},${fm(w * 0.66)} 0,0Z"/><path class="l" d="M0,0C${fm(len * 0.25)},${fm(-w * 0.66)} ${fm(len * 0.72)},${fm(-w * 0.6)} ${fm(len)},${fm(-w * 0.02)}C${fm(len * 0.72)},${fm(w * 0.6)} ${fm(len * 0.25)},${fm(w * 0.66)} 0,0Z"/><path class="k" fill="none" stroke-width="${fm(Math.max(1.5, len * 0.012))}" stroke-linecap="round" d="M${fm(-len * 0.09)},${fm(r() * 3)}L${fm(len * 0.94)},${fm(-w * 0.01)}${v}"/></g>`;
}
function pepperSvg(x, y, len, ang, seed) {
  const r = seeded(seed), w = len * 0.34, mx = r() * 3 + 2, my = r() * 3 + 1.5;
  const pod = `M0,${fm(-w * 0.5)}C${fm(len * 0.26)},${fm(-w * 0.64)} ${fm(len * 0.72)},${fm(-w * 0.44)} ${fm(len)},${fm(w * 0.16)}C${fm(len * 0.72)},${fm(w * 0.1)} ${fm(len * 0.3)},${fm(w * 0.58)} 0,${fm(w * 0.5)}Z`;
  return `<g transform="translate(${fm(x)},${fm(y)}) rotate(${fm(ang)})"><path class="ko" stroke-width="3" d="${pod}"/><path class="r" transform="translate(${fm(mx)},${fm(my)})" d="${pod}"/><path class="c" fill="none" stroke-width="${fm(Math.max(1.5, len * 0.014))}" stroke-linecap="round" d="M${fm(len * 0.14)},${fm(-w * 0.3)}C${fm(len * 0.36)},${fm(-w * 0.42)} ${fm(len * 0.58)},${fm(-w * 0.28)} ${fm(len * 0.74)},${fm(-w * 0.08)}"/><path class="k" fill="none" stroke-width="${fm(Math.max(3, len * 0.05))}" stroke-linecap="round" d="M${fm(len * 0.01)},${fm(-w * 0.02)}C${fm(-len * 0.03)},${fm(-w * 0.5)} ${fm(-len * 0.09)},${fm(-w * 0.62)} ${fm(-len * 0.17)},${fm(-w * 0.6)}"/><ellipse class="k" cx="${fm(len * 0.015)}" cy="0" rx="${fm(len * 0.035)}" ry="${fm(w * 0.5)}"/></g>`;
}
const svgNS = 'http://www.w3.org/2000/svg';
/** Puts drawn markup into an svg: parsed as svg, never as html. */
function setSvg(svg, markup, w, h) {
  svg.setAttribute('viewBox', `0 0 ${fm(w)} ${fm(h)}`);
  const doc = new DOMParser().parseFromString(`<svg xmlns="${svgNS}">${markup}</svg>`, 'image/svg+xml');
  svg.replaceChildren(...[...doc.documentElement.childNodes].map((n) => document.importNode(n, true)));
}

// ---------------------------------------------------------------- the part
export function mount(root, options = {}) {
  let o = { loaded: 100, tin: '#1F7A6B', ...options };
  const page = root.querySelector('.mt-sardine-tin__page');
  const keyEl = root.querySelector('.mt-sardine-tin__key');
  const live = root.querySelector('.mt-sardine-tin__live');
  const titleEl = root.querySelector('.mt-sardine-tin__title'), textEl = root.querySelector('.mt-sardine-tin__text');
  const under = root.querySelector('.mt-sardine-tin__fish'), over = root.querySelector('.mt-sardine-tin__fish--front');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const canvas = document.createElement('canvas'); canvas.className = 'mt-sardine-tin__tin'; canvas.setAttribute('aria-hidden', 'true');
  root.insertBefore(canvas, keyEl);
  let gl = null, prog = null, par = null, U = {}, tex = {}, vaoS = null, vaoM = null, bufS = null, bufM = null, nStatic = 0;
  let cw = 0, ch = 0, u = 1, cb = 0, dpr = 1, alive = true, ready = false, visible = true, buildId = 0, bakedW = 0, worldKey = '', rebakeTimer = 0;
  let p = 0, target = 0, tween = null, dragging = null, raf = 0, autoDone = false;
  const moving = new Batch(9000);
  const CSSVARS = ['--u', '--ks', '--fl', '--ox', '--rim', '--p', '--tin', '--f-back', '--f-flank', '--f-belly', '--f-deep', '--f-red', '--f-oil', '--f-ko', '--f-glint', '--f-leaf', '--f-spot', '--f-rim', '--f-wear'];
  const paintTin = () => root.style.setProperty('--tin', /^#[0-9a-f]{6}$/i.test(String(o.tin).trim()) ? String(o.tin).trim() : '#1F7A6B');
  paintTin();

  const capOf = () => clamp((Number(o.loaded) || 0) / 100, 0, 1);
  const project = (x, y, z) => {
    const qy = y - YT, yu = -qy * CA + z * SA, dep = D + (-qy * SA - z * CA), sx = (D * x) / dep, sy = (D * yu) / dep;
    const rx = COSR * sx - SINR * sy, ry = SINR * sx + COSR * sy;
    return [(rx + VWV / 2) * u, ch - (ry + 450 - cb) * u];
  };

  // ---- GL
  function compile(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  function uploadStatic() { const sb = new Batch(200); buildStatic(sb); nStatic = sb.n; gl.bindBuffer(gl.ARRAY_BUFFER, bufS); gl.bufferData(gl.ARRAY_BUFFER, sb.a.subarray(0, sb.n * STRIDE), gl.STATIC_DRAW); }
  function initGL() {
    gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) return false;
    prog = gl.createProgram(); gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
    for (const [i, n] of ['a_pos', 'a_n', 'a_t', 'a_uv', 'a_aux'].entries()) gl.bindAttribLocation(prog, i, n);
    gl.linkProgram(prog); par = gl.getExtension('KHR_parallel_shader_compile');
    const layout = () => { const sz = [3, 3, 3, 2, 2]; let off = 0; sz.forEach((n, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, STRIDE * 4, off * 4); off += n; }); };
    vaoS = gl.createVertexArray(); gl.bindVertexArray(vaoS); bufS = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufS); uploadStatic(); layout();
    vaoM = gl.createVertexArray(); gl.bindVertexArray(vaoM); bufM = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bufM); gl.bufferData(gl.ARRAY_BUFFER, moving.a.byteLength, gl.DYNAMIC_DRAW); layout();
    gl.bindVertexArray(null);
    return true;
  }
  /** The program links on the graphics side while the print is being drawn here; true once it is there and works. */
  function linked() {
    if (par && !gl.getProgramParameter(prog, par.COMPLETION_STATUS_KHR)) return null;
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    for (const n of ['u_size', 'u_scale', 'u_cb', 'u_cx', 'u_x0', 'u_print', 'u_data', 'u_eye', 'u_roll', 'u_tin', 'u_ground', 'u_lid', 'u_expo']) U[n] = gl.getUniformLocation(prog, n);
    return true;
  }
  function upload(baked) {
    const mk = (unit) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); return t; };
    const set = () => { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); const an = gl.getExtension('EXT_texture_filter_anisotropic'); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 8); };
    if (tex.print) gl.deleteTexture(tex.print); if (tex.data) gl.deleteTexture(tex.data);
    tex.print = mk(0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, baked.print); set(); gl.generateMipmap(gl.TEXTURE_2D);
    tex.data = mk(1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, baked.dw, baked.dh, 0, gl.RGBA, gl.UNSIGNED_BYTE, baked.data); set(); gl.generateMipmap(gl.TEXTURE_2D);
    bakedW = baked.w;
  }
  const rgbOf = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c); const v = m ? m[1].split(/[ ,/]+/).map(Number) : [16, 28, 51]; return [v[0] ?? 0, v[1] ?? 0, v[2] ?? 0]; };
  function groundColour() { return rgbOf(getComputedStyle(page).backgroundColor).map((v) => Math.pow(v / 255, 2.2)); }

  function setTone(gc) { const tone = gc[0] * .2126 + gc[1] * .7152 + gc[2] * .0722 > .2 ? 'light' : 'dark'; if (root.dataset.tone !== tone) { root.dataset.tone = tone; inks(); } }
  /** The inks of the fish: the tin's own teal and the cream and vermilion of the lid, on a dark or a pale oil. */
  function inks() {
    const tin = hexRgb(o.tin), cream = [239, 228, 200], red = [216, 67, 42], ground = rgbOf(getComputedStyle(page).backgroundColor);
    const light = root.dataset.tone === 'light', mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
    const deep = mixc(tin, [0, 20, 16], 0.62);
    const set = (k, c) => root.style.setProperty(k, toHex(c));
    set('--f-deep', light ? mixc(tin, [0, 20, 16], 0.5) : deep);
    set('--f-back', light ? mixc(tin, [0, 20, 16], 0.38) : deep);
    set('--f-flank', light ? mixc(tin, cream, 0.5) : mixc(tin, deep, 0.1));
    set('--f-belly', light ? [250, 244, 226] : cream);
    set('--f-red', red);
    set('--f-oil', mixc(ground, [0, 0, 0], light ? 0.3 : 0.45));
    set('--f-ko', ground);
    set('--f-glint', mixc(ground, light ? [0, 0, 0] : cream, light ? 0.2 : 0.3));
    set('--f-leaf', light ? mixc(tin, cream, 0.2) : mixc(tin, cream, 0.5));
    set('--f-spot', light ? mixc(tin, [0, 20, 16], 0.3) : deep);
    set('--f-wear', light ? [120, 128, 126] : [176, 186, 182]);
    set('--f-rim', light ? mixc(tin, [0, 20, 16], 0.3) : mixc(tin, cream, 0.38));
  }
  function draw() {
    if (!gl || !ready || !cw) return;
    moving.n = 0; buildMoving(moving, p);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 0); gl.clearDepth(1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(prog);
    const s = sOf(p), R = rollR(s);
    gl.uniform2f(U.u_size, canvas.width, canvas.height); gl.uniform1f(U.u_scale, u * dpr); gl.uniform1f(U.u_cb, cb); gl.uniform1f(U.u_cx, VWV / 2); gl.uniform1f(U.u_x0, X0);
    gl.uniform1i(U.u_print, 0); gl.uniform1i(U.u_data, 1);
    gl.uniform3f(U.u_eye, 0, YT + D * SA, D * CA); gl.uniform4f(U.u_roll, X0 + s, R, YS, TH);
    const tc = hexRgb(o.tin).map((v) => Math.pow(v / 255, 2.2)); gl.uniform3f(U.u_tin, tc[0], tc[1], tc[2]);
    const gc = groundColour(); setTone(gc); gl.uniform3f(U.u_ground, gc[0], gc[1], gc[2]); gl.uniform2f(U.u_lid, bakedW || LWD, LHT); gl.uniform1f(U.u_expo, 1);
    gl.bindVertexArray(vaoS); gl.drawArrays(gl.TRIANGLES, 0, nStatic);
    gl.bindVertexArray(vaoM); gl.bindBuffer(gl.ARRAY_BUFFER, bufM); gl.bufferSubData(gl.ARRAY_BUFFER, 0, moving.a.subarray(0, moving.n * STRIDE)); gl.drawArrays(gl.TRIANGLES, 0, moving.n);
    gl.bindVertexArray(null);
  }

  // ---- layout and the page
  function place() {
    const theta = -(rollPhi(sOf(p)) - rollPhi(SMIN)), s = sOf(p), R = rollR(s);
    const [rx, ry] = project(X0 + s + Math.cos(theta) * 100 * KS, YS + 50, R + Math.sin(theta) * 100 * KS);
    keyEl.style.transform = `translate(${rx.toFixed(1)}px, ${ry.toFixed(1)}px)`;
    root.style.setProperty('--p', p.toFixed(4));
    const pct = Math.round(p * 100);
    keyEl.setAttribute('aria-valuenow', String(pct));
    const words = p < 0.02 ? 'Closed' : p > 0.98 ? 'Open' : `${pct} percent open`;
    keyEl.setAttribute('aria-valuetext', words);
    const open = p > 0.985; if (open !== page.hasAttribute('data-open')) { page.toggleAttribute('data-open', open); page.inert = !open; if (open && live) live.textContent = 'The tin is open'; else if (!open && live) live.textContent = ''; }
  }
  function layoutVars() {
    u = Math.max(cw / 1440, ch / 900);
    setWorld(cw / u);
    cb = Math.min(Math.max(0, 900 - ch / u) * 0.3, 44);        // a wide picture loses its top first; the bottom (flange, key) keeps nearly all
    const s1 = SMAX, R1 = rollR(s1);
    const fl = Math.max(project(X0, -420, 0)[0], project(X0, YS, 0)[0]) + 6 * u;
    const rim = ch - Math.min(project(-500, YS, 0)[1], project(400, YS, 0)[1]);
    const ox = Math.min(project(X0 + s1 - R1, -420, R1)[0], project(X0 + s1 - R1, YS, R1)[0]);
    root.style.setProperty('--u', `${u.toFixed(4)}px`); root.style.setProperty('--ks', (KS / 1.05).toFixed(3)); root.style.setProperty('--fl', `${fl.toFixed(1)}px`); root.style.setProperty('--ox', `${ox.toFixed(1)}px`); root.style.setProperty('--rim', `${rim.toFixed(1)}px`);
    const key = `${LWD}`; if (key !== worldKey) { worldKey = key; if (gl) uploadStatic(); }
  }
  /** The page under the lid: rows of sardines from edge to edge, the headline as large as the tin allows and cut by one fish, the sentence in the place of a fish. */
  let metrics = null;
  function fontMetrics() {
    const cs = getComputedStyle(titleEl), key = `${cs.fontFamily}|${cs.fontWeight}`;
    if (metrics && metrics.key === key) return metrics;
    let a = 0.95, d = 0.25, cap = 0.7;
    try { const x = document.createElement('canvas').getContext('2d'); x.font = `${cs.fontWeight} 100px ${cs.fontFamily}`; const m = x.measureText('H'); if (m.fontBoundingBoxAscent) { a = m.fontBoundingBoxAscent / 100; d = m.fontBoundingBoxDescent / 100; } cap = m.actualBoundingBoxAscent / 100 || cap; } catch { /* keep the guess */ }
    const got = { key, a, d, cap };
    if (!document.fonts || document.fonts.check(`${cs.fontWeight} 100px ${cs.fontFamily}`, 'Hg')) metrics = got;        // only a loaded face is remembered
    return got;
  }
  function dress() {
    if (!cw || !ch) return;
    const num = (n) => parseFloat(root.style.getPropertyValue(n)) || 0;
    const fl = num('--fl'), ox = Math.min(num('--ox'), cw), rim = num('--rim');
    const Hp = Math.max(160, ch - rim), avW = Math.max(120, ox - fl);
    const pad = Math.max(12, Math.min(40 * u, avW * 0.06)), top = Math.max(12, Hp * 0.04);
    const xa = fl - 40 * u, Wf = cw + 40 * u - xa;
    // the sentence first: how much room it takes decides how many fish there are
    const tfs = Math.max(15, Math.min(22 * u, avW * 0.05));
    const textAt = (w) => { textEl.style.fontSize = `${tfs}px`; textEl.style.width = `${w}px`; return textEl.offsetHeight; };
    let plan = null;
    for (const m of [1, 2, 3]) {
      const L = (Wf / m) * 1.03, wT = Math.max(90, m === 1 ? avW - 2 * pad : Math.min((Wf / m) * 0.86 - pad, 470 * u)), th = textAt(wT);
      for (let R = 3; R <= 14; R++) {
        const pitch = Hp / R, hm = pitch / (0.92 * 2 * L), slot = Math.ceil((th + 10 * u) / pitch), n = R * m - (m === 1 ? (th + 16 * u) / pitch : slot);
        if (hm < 0.082 || hm > 0.138 || n < 7.6 || n > 10.4) continue;
        const score = Math.abs(hm - 0.112) * 10 + Math.abs(n - 9) * 0.05;
        if (!plan || score < plan.score) plan = { m, L, R, pitch, hm, slot, wT, th, score };
      }
    }
    if (!plan) { const m = avW > Hp ? 2 : 1, L = (Wf / m) * 1.03, R = Math.max(3, Math.round(Hp / (0.92 * 0.224 * L))), pitch = Hp / R, wT = Math.max(90, m === 1 ? avW - 2 * pad : (Wf / m) * 0.8), th = textAt(wT); plan = { m, L, R, pitch, hm: clamp(pitch / (1.84 * L), 0.09, 0.14), slot: Math.ceil((th + 10 * u) / pitch), wT, th }; }
    const { m, pitch, slot } = plan;
    textEl.style.width = `${plan.wT}px`; plan.th = textEl.offsetHeight;
    // the headline: as large as it can be without reaching the sentence. With more than one line there is a gap after the first, exactly as high as the fish that lies in it.
    const fmx = fontMetrics(), c = fmx.a + fmx.d, availW = Math.max(60, avW - 2 * pad), LN = 0.84;
    const cutHm = plan.hm * 0.84, tCut = 2 * cutHm * plan.L * 0.995, gapB = tCut + 2 * Math.max(5 * u, 0.05 * tCut);
    titleEl.style.left = `${fl + pad}px`; titleEl.style.width = `${availW}px`; titleEl.style.overflowWrap = 'normal';
    const lay = (fs) => {
      titleEl.style.fontSize = `${fs}px`; titleEl.style.setProperty('--lh1', String(LN));
      const n = Math.max(1, Math.round(titleEl.offsetHeight / (fs * LN)));
      let H1 = LN * fs, B = 0;
      if (n > 1) { B = gapB; const lh1 = Math.max(LN, 2 * (B / fs + fmx.cap) - LN); titleEl.style.setProperty('--lh1', lh1.toFixed(4)); H1 = lh1 * fs; }
      const h = titleEl.offsetHeight, boxTop = top - ((H1 - c * fs) / 2 + (fmx.a - fmx.cap) * fs);
      return { n, h, boxTop, B, base1: boxTop + (H1 - c * fs) / 2 + fmx.a * fs, last: boxTop + h - ((LN - c) * fs) / 2 - fmx.d * fs, wide: titleEl.scrollWidth };
    };
    let size = Math.min(250 * u, cw * 0.21), availH = Hp - top - slot * pitch - 0.25 * pitch, g = null, y0 = 0, ks = 0;
    const fitsNow = (x) => x.wide <= availW + 1 && x.last - top <= availH;
    for (let i = 0; i < 40 && size > 14; i++) { g = lay(size); if (fitsNow(g)) break; size *= 0.94; }
    if (!g) g = lay(size);
    const word = titleEl.textContent.trim();
    if (word && word.length <= 9 && !/\s/.test(word)) {     // one short word would look lost at the size of three
      for (let i = 0; i < 14 && size < 330 * u; i++) { const x = lay(size * 1.08); if (!fitsNow(x)) break; size *= 1.08; g = x; }
      g = lay(size);
    }
    for (let it = 0; it < 12; it++) {
      const ycut = g.n > 1 ? g.base1 + g.B / 2 : 0;
      y0 = g.n > 1 ? ((((ycut - 0.5 * pitch + 0.55 * pitch) % pitch) + pitch) % pitch) - 0.55 * pitch : -0.3 * pitch;
      ks = Math.max(0, Math.ceil((g.last + 0.14 * size - y0) / pitch));
      const textBottom = y0 + ks * pitch + (plan.m === 1 ? 8 * u : (slot * pitch - plan.th) / 2) + plan.th;
      if ((ks + slot <= Math.ceil((Hp - y0) / pitch - 0.12) && textBottom <= Hp - 8 * u) || size <= 14) break;
      size *= 0.95; g = lay(size);
    }
    titleEl.style.top = `${g.boxTop}px`;
    if (g.wide > availW + 1) titleEl.style.overflowWrap = 'anywhere';
    const lines = g.n;
    // the sentence stands where the fish would be
    const slotTop = y0 + ks * pitch;
    textEl.style.left = `${fl + pad}px`; textEl.style.top = `${slotTop + (m === 1 ? 8 * u : (slot * pitch - plan.th) / 2)}px`;
    // the fish
    const slotH = plan.th + 16 * u, shift = m === 1 ? slot * pitch - slotH : 0;
    const rowsAll = Math.ceil((ch - y0) / pitch) + 2, rnd = seeded(7 + m), cut = lines > 1 ? Math.round((g.base1 + g.B / 2 - y0 - 0.5 * pitch) / pitch) : -1;
    let back = '', front = '', k = 0, shown = 0;
    const L0 = plan.L, cellW = Wf / m;
    for (let r = 0; r < rowsAll; r++) {
      const yc = y0 + (r + 0.5) * pitch - (r >= ks + slot ? shift : 0);
      for (let c2 = 0; c2 < m; c2++) {
        k++;
        const inSlot = r >= ks && r < ks + slot && (m === 1 || c2 === 0);
        const L = L0 * (0.95 + rnd() * 0.08), dir = (r + c2) % 2 ? 1 : -1, isCut = r === cut && c2 === 0;
        const x = xa + c2 * cellW + (cellW * 1.03 - L) / 2 + (rnd() - 0.5) * 0.05 * L + (r % 2 ? 0.02 : -0.02) * L;
        const f = fishSvg(x, yc + (isCut ? 0 : (rnd() - 0.5) * 0.05 * pitch), L, plan.hm * (isCut ? 0.84 : 0.95 + rnd() * 0.1), isCut ? -1 : dir, 31 + k * 17);
        if (inSlot) continue;
        if (yc - 0.5 * pitch < Hp - 0.1 * pitch && yc > 0) shown++;
        if (isCut) front += f.oil + f.fish; else back += f.oil + f.fish + f.glint;
      }
    }
    // a bay leaf and a red pepper across the fish: below the headline and the sentence where there is room, else at the end of a line of the headline
    const textRight = fl + pad + plan.wT + 24 * u, spots = [];
    for (let r = 0; r < rowsAll - 1; r++) {
      const yb = y0 + (r + 1) * pitch - (r >= ks + slot - 1 ? shift : 0); if (yb < g.last + 0.12 * size || yb > Hp - 0.3 * pitch || Math.abs(r - cut) < 1) continue;
      const nearSlot = r >= ks - 1 && r <= ks + slot - 1;
      const xmin = nearSlot ? (m === 1 ? Infinity : textRight) : fl + 0.08 * avW, xmax = ox - 0.16 * avW;
      if (xmax - xmin > 1.3 * pitch) spots.push({ x: xmin + (xmax - xmin) * (0.15 + rnd() * 0.5), y: yb, first: true });
    }
    spots.sort((a2, b2) => b2.y - a2.y);
    const rg = document.createRange(); rg.selectNodeContents(titleEl);
    const tr = titleEl.getBoundingClientRect(), kk = tr.width / (titleEl.offsetWidth || 1), seen = [];
    for (const q2 of rg.getClientRects()) { const t = (q2.top - tr.top) / kk, rgt = (q2.right - tr.left) / kk, l = seen.find((z) => Math.abs(z.t - t) < 6); if (l) l.r = Math.max(l.r, rgt); else seen.push({ t, b: (q2.bottom - tr.top) / kk, r: rgt }); }
    for (const l of seen) { const free = ox - 10 * u - (fl + pad + l.r) - 8 * u; if (free > 1.2 * pitch) spots.push({ x: fl + pad + l.r + 8 * u + free * 0.5, y: g.boxTop + (l.t + l.b) / 2 + pitch * 0.3, first: false }); }
    const two = spots.length > 1 ? [spots[0], spots.find((q2) => Math.abs(q2.y - spots[0].y) > 1.2 * pitch) ?? spots[1]] : spots;
    if (two[0]) back += leafSvg(two[0].x - pitch * 0.5, two[0].y + pitch * 0.3, pitch * 1.18, -24 - rnd() * 18, 5);
    if (two[1]) back += pepperSvg(two[1].x - pitch * 0.5, two[1].y - pitch * 0.3, pitch * 1.05, 16 + rnd() * 14, 9);
    setSvg(under, back, cw, ch); setSvg(over, front, cw, ch);
    root.dataset.fish = String(shown);
  }
  function resize() {
    const b = boxOf(root); if (!b.width || !b.height) return;
    cw = b.width; ch = b.height; dpr = Math.min(window.devicePixelRatio || 1, 2);
    let k = dpr; while (cw * ch * k * k > 3.4e6 && k > 1) k -= 0.25;
    dpr = Math.max(1, k);
    canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr);
    setTone(groundColour()); layoutVars(); dress(); place(); draw();
    if (gl && ready && bakedW && Math.abs(bakedW - LWD) > 1) { clearTimeout(rebakeTimer); rebakeTimer = setTimeout(() => { if (alive && gl && ready && Math.abs(bakedW - LWD) > 1) bake(); }, 260); }
  }

  // ---- the movement
  const ease = (t) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2);
  function goto(to, ms) {
    to = clamp(to, 0, capOf());
    if (reduce.matches) { tween = null; p = to; target = to; kick(); return; }
    const d = Math.abs(to - p); if (d < 1e-4) { target = to; return; }
    target = to; tween = { from: p, to, t0: performance.now(), dur: ms ?? 260 + 1250 * d };
    kick();
  }
  function kick() { if (!raf && alive) raf = requestAnimationFrame(frame); }
  function frame(now) {
    raf = 0; if (!alive) return;
    if (tween && !dragging) { const t = clamp((now - tween.t0) / tween.dur, 0, 1); p = lerp(tween.from, tween.to, ease(t)); if (t >= 1) { p = tween.to; tween = null; } }
    place(); if (visible) draw();
    if (tween || dragging) raf = requestAnimationFrame(frame);
  }
  function autoOpen() { if (autoDone) return; autoDone = true; p = 0; target = capOf(); if (reduce.matches) { p = target; kick(); return; } tween = { from: 0, to: target, t0: performance.now() + 80, dur: 1400 }; kick(); }

  // ---- pointer and keys
  const onDown = (e) => {
    if (e.button && e.button !== 0) return;
    dragging = { id: e.pointerId, x: e.clientX, p0: p, t: performance.now(), lx: e.clientX, v: 0 }; tween = null;
    try { root.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ }
    root.setAttribute('data-drag', ''); kick();
  };
  const onMove = (e) => {
    if (!dragging || e.pointerId !== dragging.id) return;
    const now = performance.now(), dt = Math.max(1, now - dragging.t);
    const per = (SMAX - SMIN) * u;
    const v = ((e.clientX - dragging.lx) / per) / (dt / 1000); dragging.v = lerp(dragging.v, v, 0.4); dragging.t = now; dragging.lx = e.clientX;
    p = clamp(dragging.p0 + (e.clientX - dragging.x) / per, 0, capOf()); target = p; kick();
  };
  const onUp = (e) => {
    if (!dragging || (e.pointerId !== undefined && e.pointerId !== dragging.id)) return;
    const v = dragging.v; dragging = null; root.removeAttribute('data-drag');
    try { root.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    const open = p + v * 0.22 > 0.5; goto(open ? capOf() : 0);
  };
  const onKey = (e) => {
    const step = { ArrowRight: 0.08, ArrowUp: 0.08, ArrowLeft: -0.08, ArrowDown: -0.08, PageUp: 0.25, PageDown: -0.25 }[e.key];
    if (step !== undefined) { e.preventDefault(); goto(target + step, 220); }
    else if (e.key === 'Home') { e.preventDefault(); goto(0); }
    else if (e.key === 'End') { e.preventDefault(); goto(capOf()); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goto(target > 0.5 * capOf() ? 0 : capOf()); }
  };
  root.addEventListener('pointerdown', onDown); root.addEventListener('pointermove', onMove); root.addEventListener('pointerup', onUp); root.addEventListener('pointercancel', onUp);
  keyEl.addEventListener('keydown', onKey);
  const ro = new ResizeObserver(() => resize()); ro.observe(root);
  const mo = new MutationObserver(() => dress()); for (const el of [titleEl, textEl]) mo.observe(el, { childList: true, characterData: true, subtree: true });
  const onFonts = () => { metrics = null; dress(); }; document.fonts?.addEventListener?.('loadingdone', onFonts); document.fonts?.ready?.then(() => { if (alive) onFonts(); });
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) kick(); }); io.observe(root);

  // ---- baking in slices, then the first picture
  function toFlat() { gl = null; root.setAttribute('data-mode', 'flat'); canvas.remove(); ready = true; resize(); if (!autoDone) autoOpen(); }
  function bake() {
    const id = ++buildId, live = () => alive && id === buildId;
    const start = () => {
      const gen = bakeTin(o.tin, LWD);
      const step = () => {
        if (!live()) return;
        const t0 = performance.now(); let r;
        do { r = gen.next(); } while (!r.done && performance.now() - t0 < 7);
        if (!r.done) { requestAnimationFrame(step); return; }
        const wait = () => {                       // the program links on the graphics side meanwhile
          if (!live()) return;
          const k = U.u_size ? true : linked();
          if (k === null) { requestAnimationFrame(wait); return; }
          if (k === false) { toFlat(); return; }
          upload(r.value); const first = !ready; ready = true; resize(); root.setAttribute('data-ready', '');
          if (first) autoOpen(); else draw();
        };
        wait();
      };
      requestAnimationFrame(step);
    };
    const face = '400 100px "Dela Gothic One"';
    if (document.fonts && !document.fonts.check(face, 'SARDINES IN OLIVE OIL')) Promise.race([document.fonts.load(face, 'SARDINES IN OLIVE OIL'), new Promise((r) => setTimeout(r, 1500))]).then(() => { if (live()) start(); });
    else start();
  }
  if (initGL()) { root.setAttribute('data-mode', 'gl'); bake(); }
  else { root.setAttribute('data-mode', 'flat'); if (document.fonts) document.fonts.load('400 100px "Dela Gothic One"', 'SARDINES'); canvas.remove(); ready = true; resize(); autoOpen(); }   // no WebGL2: a flat lid that slides away, so the page still opens

  return {
    update(next) {
      const before = o; o = { ...o, ...next }; paintTin(); inks();
      if (next.tin !== undefined && next.tin !== before.tin && gl) bake();
      if (next.loaded !== undefined) { if (autoDone) goto(capOf()); else { target = capOf(); } }
      if (root.getAttribute('data-mode') === 'flat') place();
      draw();
    },
    replay() { autoDone = false; tween = null; p = 0; place(); draw(); autoOpen(); },
    destroy() {
      alive = false; buildId++; cancelAnimationFrame(raf); raf = 0; clearTimeout(rebakeTimer); ro.disconnect(); io.disconnect(); mo.disconnect(); document.fonts?.removeEventListener?.('loadingdone', onFonts);
      for (const el of [titleEl, textEl]) el.removeAttribute('style');
      root.removeEventListener('pointerdown', onDown); root.removeEventListener('pointermove', onMove); root.removeEventListener('pointerup', onUp); root.removeEventListener('pointercancel', onUp); keyEl.removeEventListener('keydown', onKey);
      if (gl) { const ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext(); }
      canvas.remove(); under.replaceChildren(); over.replaceChildren();
      for (const v of CSSVARS) root.style.removeProperty(v);
      keyEl.style.transform = ''; root.removeAttribute('data-ready'); root.removeAttribute('data-mode'); root.removeAttribute('data-drag'); root.removeAttribute('data-fish');
      page.inert = true; page.removeAttribute('data-open');
    },
  };
}
