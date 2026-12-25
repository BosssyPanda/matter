const NS = 'http://www.w3.org/2000/svg';
// Everything is drawn in units around the dial; one unit is k pixels. The marble has two forms: "door" carries the two plates under the dial,
// "lintel" is as wide as the page and carries them left and right of it. X0, Y0 is its top left corner, VW and VH its size.
const DOOR = [0, 0, 1000, 672, [292, 566, 416, 66], [64, 584, 196, 48]];
let [X0, Y0, VW, VH, NAMEPLATE, MAKER] = DOOR;
const use = (g) => { [X0, Y0, VW, VH, NAMEPLATE, MAKER] = g; };   // every dial on the page sets its own form before it draws
const PX = 500; const PY = 452; const R = 410; // the pivot and the radius of the fan
const RAD = Math.PI / 180; const TAU = Math.PI * 2;
const NAME_FONT = '"Special Gothic Expanded One", sans-serif';
const NUM_FONT = '"Gloock", serif';
const SLIM_FONT = '"Big Shoulders", sans-serif';
const DEFAULT_FLOORS = 'Lobby, Materials, Process, Journal, Contact';
const MIN_NAME = 14.5;                       // smallest letters on screen, in pixels

// One lamp, top left and towards the viewer. x right, y down, z out of the plate.
const LX = -0.55; const LY = -0.62; const LZ = 0.56;
const HX = -0.311; const HY = -0.351; const HZ = 0.883;      // half way between the lamp and the eye
const L2 = [-0.664, -0.748];                                  // the lamp as seen flat, for edges of the arrow

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const lumOf = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrast = (a, b) => { const x = lumOf(a); const y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const slugOf = (s, i) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || `floor-${i + 1}`;
const polar = (r, a) => [PX + r * Math.sin(a * RAD), PY - r * Math.cos(a * RAD)];
const spanOf = (n) => 56 + n * 3.6;
const anglesOf = (n) => { const S = spanOf(n); return Array.from({ length: n }, (_, i) => -S + (2 * S * i) / (n - 1)); };
const docTop = (el) => { let y = 0; for (let e = el; e; e = e.offsetParent) y += e.offsetTop; return y; };

// ---- colours -------------------------------------------------------------------------------------------------------
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
probe.canvas.width = 1; probe.canvas.height = 1;
function rgbOf(text, fallback) {
  try {
    probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = `rgb(${fallback.join(',')})`; probe.fillStyle = String(text).trim() || '#000';
    probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]];
  } catch { return fallback; }
}

/** Brass as 256 colours from deep brown to white-hot, built from the metal colour the visitor chose. */
function brassRamp(B) {
  const cream = [255, 238, 188];
  const stops = [
    [0, [B[0] * 0.1 + 14, B[1] * 0.1 + 7, B[2] * 0.1 + 2]],
    [0.22, [B[0] * 0.38, B[1] * 0.36, B[2] * 0.3]],
    [0.47, [B[0] * 0.8, B[1] * 0.8, B[2] * 0.8]],
    [0.66, [Math.min(255, B[0] * 1.03), Math.min(255, B[1] * 1.03), Math.min(255, B[2] * 1.03)]],
    [0.84, mixc(B, cream, 0.55)],
    [1, [255, 249, 226]],
  ];
  const lut = new Uint8ClampedArray(768);
  for (let i = 0; i < 256; i++) {
    const t = i / 255; let k = 0; while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const [t0, c0] = stops[k]; const [t1, c1] = stops[k + 1]; const f = clamp((t - t0) / (t1 - t0), 0, 1);
    lut[i * 3] = lerp(c0[0], c1[0], f); lut[i * 3 + 1] = lerp(c0[1], c1[1], f); lut[i * 3 + 2] = lerp(c0[2], c1[2], f);
  }
  return lut;
}
const rampCss = (lut, t) => { const i = clamp(Math.round(t * 255), 0, 255) * 3; return `rgb(${lut[i]},${lut[i + 1]},${lut[i + 2]})`; };

// ---- turned brass: the light that lies on a surface cut in circles is a bow tie pointing at the lamp ------------------
const SHEEN = new Float32Array(1024);
{
  const lobe = (a, c, w) => { let d = Math.abs(a - c); if (d > 180) d = 360 - d; return Math.exp(-((d / w) ** 2)); };
  for (let i = 0; i < 1024; i++) {
    const a = (i / 1024) * 360 - 180;
    SHEEN[i] = 0.5 + 0.44 * lobe(a, -135, 27) + 0.12 * lobe(a, -62, 13) + 0.1 * lobe(a, -168, 8) - 0.36 * lobe(a, -16, 36) - 0.1 * lobe(a, -95, 22) + 0.12 * lobe(a, 45, 30);
  }
}
const GROOVE = new Float32Array(4096); const COARSE = new Float32Array(4096); const ROWS = new Float32Array(4096);
{
  const r = rng(77); for (let i = 0; i < 4096; i++) { GROOVE[i] = r() * 2 - 1; ROWS[i] = r() * 2 - 1; }
  let v = 0; for (let i = 0; i < 4096; i++) { v += (r() * 2 - 1) * 0.6; v *= 0.86; COARSE[i] = v; }
}

// Stone and brass are a lot of arithmetic. Every function* below stops now and then, so the page keeps moving while they are painted.
/** A plain array made soft, for heights. */
function* blur(src, w, h, r, passes) {
  let a = src; const len = 1 / (2 * r + 1); const tmp = new Float32Array(w * h); const col = new Float32Array(w);
  for (let p = 0; p < passes; p++) {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = y * w; let sum = 0;
      for (let x = -r; x <= r; x++) sum += a[row + clamp(x, 0, w - 1)];
      for (let x = 0; x < w; x++) { tmp[row + x] = sum * len; sum += a[row + Math.min(w - 1, x + r + 1)] - a[row + Math.max(0, x - r)]; }
      if ((y & 63) === 63) yield;
    }
    col.fill(0); for (let y = -r; y <= r; y++) { const row = clamp(y, 0, h - 1) * w; for (let x = 0; x < w; x++) col[x] += tmp[row + x]; }
    for (let y = 0; y < h; y++) {
      const row = y * w; const add = Math.min(h - 1, y + r + 1) * w; const sub = Math.max(0, y - r) * w;
      for (let x = 0; x < w; x++) { out[row + x] = col[x] * len; col[x] += tmp[add + x] - tmp[sub + x]; }
      if ((y & 63) === 63) yield;
    }
    a = out;
  }
  return a;
}
const alphaOf = (canvas, x, y, w, h) => {
  const d = canvas.getContext('2d').getImageData(x, y, w, h).data; const a = new Float32Array(w * h);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255; return a;
};

// ---- the shapes of the fan, shared by the brass, the shadow on the marble and the lamp behind --------------------------
const SLOT_STEP = 3.2; const SLOT_N = 53;
const slotAngle = (j) => (j - (SLOT_N - 1) / 2) * SLOT_STEP;
function addSlot(path, a, r1, r2, w1, w2) {
  const dx = Math.sin(a * RAD); const dy = -Math.cos(a * RAD); const px = Math.cos(a * RAD); const py = Math.sin(a * RAD);
  const cx = PX + dx * (r2 - w2); const cy = PY + dy * (r2 - w2); const ad = Math.atan2(dy, dx);
  path.moveTo(PX + dx * r1 - px * w1, PY + dy * r1 - py * w1);
  path.lineTo(cx - px * w2, cy - py * w2);
  path.arc(cx, cy, w2, ad - Math.PI / 2, ad + Math.PI / 2, false);
  path.lineTo(PX + dx * r1 + px * w1, PY + dy * r1 + py * w1);
  path.closePath();
}
const slotRadius = (j) => (j % 2 ? 150 : 96);
function slotsFor(pick) {
  const p = new Path2D(); for (let j = 0; j < SLOT_N; j++) if (!pick || pick(slotAngle(j))) addSlot(p, slotAngle(j), slotRadius(j), 216, 1.2, 3.3); return p;
}
function holesPath() {
  const p = new Path2D(); for (let k = 0; k < 27; k++) { const [x, y] = polar(76, (k - 13) * 6.4); p.moveTo(x + 2.7, y); p.arc(x, y, 2.7, 0, TAU); } return p;
}
function roundRect(c, x, y, w, h, r) {
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
const FOOT = [64, PY - 4, 872, 30];

/** Three masks at the size of the canvas: the brass itself with its piercings, what stands proud of it, what is cut into it. */
function* makeMasks(w, h, s, fl) {
  const make = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.setTransform(s, 0, 0, s, -X0 * s, -Y0 * s); return [c, x]; };
  const [base, xb] = make(); const [raise, xr] = make(); const [cut, xc] = make();
  xb.fillStyle = '#fff';
  xb.beginPath(); xb.moveTo(PX - R, PY); xb.arc(PX, PY, R, Math.PI, TAU); xb.closePath(); xb.fill();
  for (const r of [FOOT, NAMEPLATE, MAKER]) { roundRect(xb, ...r, r === FOOT ? 12 : 7); xb.fill(); }
  xb.globalCompositeOperation = 'destination-out'; xb.fill(slotsFor()); xb.fill(holesPath()); xb.globalCompositeOperation = 'source-over'; yield;

  xr.fillStyle = '#fff'; xr.strokeStyle = '#fff';
  xr.lineWidth = 11; xr.beginPath(); xr.arc(PX, PY, 403.5, Math.PI, TAU); xr.stroke();
  xr.lineWidth = 8; xr.beginPath(); xr.arc(PX, PY, 226, Math.PI, TAU); xr.stroke();
  xr.beginPath(); xr.arc(PX, PY, 62, Math.PI, TAU); xr.closePath(); xr.fill();
  xr.font = `84px ${NUM_FONT}`; xr.textAlign = 'center'; xr.textBaseline = 'alphabetic';
  fl.forEach((a, i) => { const [x, y] = polar(286, a); xr.fillText(String(i + 1), x, y + 29); });
  xr.lineWidth = 2.6; roundRect(xr, NAMEPLATE[0] + 8, NAMEPLATE[1] + 8, NAMEPLATE[2] - 16, NAMEPLATE[3] - 16, 4); xr.stroke();
  roundRect(xr, MAKER[0] + 7, MAKER[1] + 7, MAKER[2] - 14, MAKER[3] - 14, 3); xr.stroke();
  const four = ([x, y, pw, ph], d, q) => [[x + d, y + d, q], [x + pw - d, y + d, q], [x + d, y + ph - d, q], [x + pw - d, y + ph - d, q]]; const large = MAKER[3] > 100;
  const screws = [[90, PY + 11, 6.5], [910, PY + 11, 6.5], ...four(NAMEPLATE, large ? 27 : 19, large ? 8.5 : 5.2), ...(large ? four(MAKER, 27, 8.5) : [[MAKER[0] + 17, MAKER[1] + 24, 4.4], [MAKER[0] + MAKER[2] - 17, MAKER[1] + 24, 4.4]])];
  for (const [x, y, r] of screws) { xr.beginPath(); xr.arc(x, y, r, 0, TAU); xr.fill(); }

  yield; xc.strokeStyle = '#fff'; xc.lineCap = 'butt';
  xc.lineWidth = 1.5; for (const r of [335, 396]) { xc.beginPath(); xc.arc(PX, PY, r, Math.PI, TAU); xc.stroke(); }
  xc.lineWidth = 1.2; xc.beginPath(); xc.arc(PX, PY, 52, Math.PI, TAU); xc.stroke();
  xc.lineWidth = 1.3; xc.beginPath(); xc.moveTo(92, PY + 11); xc.lineTo(908, PY + 11); xc.stroke();
  const gap = (fl[1] - fl[0]) / 6;
  for (let i = 0; i < fl.length - 1; i++) for (let m = 1; m < 6; m++) { const a = fl[i] + gap * m; const [x1, y1] = polar(314, a); const [x2, y2] = polar(327, a); xc.lineWidth = m === 3 ? 1.8 : 1.2; xc.beginPath(); xc.moveTo(x1, y1); xc.lineTo(m === 3 ? x2 : lerp(x1, x2, 0.6), m === 3 ? y2 : lerp(y1, y2, 0.6)); xc.stroke(); }
  xc.lineWidth = 1.2;
  screws.forEach(([x, y, r], i) => { const a = (i * 37 + 12) * RAD; xc.lineWidth = r * 0.34; xc.beginPath(); xc.moveTo(x - Math.cos(a) * r * 0.72, y - Math.sin(a) * r * 0.72); xc.lineTo(x + Math.cos(a) * r * 0.72, y + Math.sin(a) * r * 0.72); xc.stroke(); });

  for (const c of [raise, cut]) { const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(base, 0, 0); x.globalCompositeOperation = 'source-over'; yield; }
  return { base, raise, cut };
}

/** The brass, one pixel at a time: heights from the masks, normals from the heights, the lamp from the top left. */
function* paintBrass(ctx, cw, ch, s, masks, lut) {
  const pale = !!lut.pale; // light letters: their band is kept dark
  const spots = [[56, PY - R - 8, 888, R + 46], [NAMEPLATE[0] - 8, NAMEPLATE[1] - 8, NAMEPLATE[2] + 16, NAMEPLATE[3] + 16], [MAKER[0] - 8, MAKER[1] - 8, MAKER[2] + 16, MAKER[3] + 16]];
  for (const [ax, ay, aw, ah] of spots) {
  const bx = clamp(Math.floor((ax - X0) * s), 0, cw - 4); const by = clamp(Math.floor((ay - Y0) * s), 0, ch - 4); const w = clamp(Math.ceil(aw * s), 4, cw - bx); const h = clamp(Math.ceil(ah * s), 4, ch - by);
  const A = alphaOf(masks.base, bx, by, w, h); yield; const RA = alphaOf(masks.raise, bx, by, w, h); yield; const CA = alphaOf(masks.cut, bx, by, w, h); yield;
  const r1 = Math.max(1, Math.round(2.4 * s)); const r2 = Math.max(1, Math.round(1.25 * s)); const r3 = Math.max(1, Math.round(0.7 * s));
  const hb = yield* blur(A, w, h, r1, 2); const hr = yield* blur(RA, w, h, r2, 2); const hc = yield* blur(CA, w, h, r3, 2);
  const Hh = new Float32Array(w * h); const g1 = 2.3 * r1; const g2 = 2.1 * r2; const g3 = 1.7 * r3;
  for (let i = 0; i < Hh.length; i++) Hh[i] = g1 * hb[i] + g2 * hr[i] - g3 * hc[i];
  yield;
  const img = ctx.createImageData(w, h); const out = img.data; const is = 1 / s;
  const sdx = Math.round(1.5 * s); const sdy = Math.round(2.2 * s);
  for (let y = 1; y < h - 1; y++) {
    if ((y & 15) === 0) yield;
    const Y = by + y; const uy = Y * is + Y0; const rowN = uy > NAMEPLATE[1] - 3 && uy < NAMEPLATE[1] + NAMEPLATE[3] + 3; const rowM = uy > MAKER[1] - 3 && uy < MAKER[1] + MAKER[3] + 3;
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x; const a = A[i]; if (a < 0.004) continue;
      const nx = -(Hh[i + 1] - Hh[i - 1]) * 0.5; const ny = -(Hh[i + w] - Hh[i - w]) * 0.5;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1); const nxn = nx * inv; const nyn = ny * inv;
      const ux = (bx + x) * is + X0; const pol = RA[i]; let t;
      const pl = rowN && ux > NAMEPLATE[0] - 3 && ux < NAMEPLATE[0] + NAMEPLATE[2] + 3 ? NAMEPLATE : rowM && ux > MAKER[0] - 3 && ux < MAKER[0] + MAKER[2] + 3 ? MAKER : null;
      if (pl) {                                                        // the plates: brushed straight, with a slow sweep of light
        t = 0.6 - 0.2 * (((ux - pl[0]) / pl[2]) * 0.6 + ((uy - pl[1]) / pl[3]) * 0.4 - 0.4) + ROWS[Y & 4095] * 0.045 + COARSE[Y & 4095] * 0.05 + 0.08 * pol;
      } else {
        const dx = ux - PX; const dy = uy - PY; const ang = Math.atan2(dy, dx); const rr = Math.sqrt(dx * dx + dy * dy) * s;
        t = SHEEN[((ang + Math.PI) * 162.97466) & 1023]; const ru = rr * is; if (pale ? t > 0.4 : t < 0.62) { const bw = smooth((ru - 324) / 12) * (1 - smooth((ru - 392) / 12)); if (bw > 0) t = lerp(t, lerp(pale ? 0.4 : 0.62, t, 0.3), bw); } // the band with the words
        const gr = 1 - 0.7 * pol; t += (GROOVE[rr & 4095] * 0.05 + COARSE[(rr / 2.2) & 4095] * 0.045) * gr + 0.06 * pol;
      }
      t += 0.62 * ((LX * nxn + LY * nyn + LZ * inv) - LZ);
      if (nx * nx + ny * ny > 0.02) { const hv = HX * nxn + HY * nyn + HZ * inv; if (hv > 0.8) t += 1.2 * hv ** 24; }
      if (pol < 0.98 && i > sdy * w + sdx) { const sh = hr[i - sdy * w - sdx] - hr[i]; if (sh > 0) t *= 1 - 0.5 * sh; }
      const k = clamp(Math.round(t * 255), 0, 255) * 3; const o = i * 4;
      out[o] = lut[k]; out[o + 1] = lut[k + 1]; out[o + 2] = lut[k + 2]; out[o + 3] = a * 255;
    }
  }
  ctx.putImageData(img, bx, by); yield;
  }
  // a few fine scratches that follow the circles, never darker than the metal
  const r = rng(5); ctx.save(); ctx.globalCompositeOperation = 'source-atop'; ctx.setTransform(s, 0, 0, s, -X0 * s, -Y0 * s); ctx.lineWidth = 0.9 / s;
  for (let k = 0; k < 90; k++) {
    const rad = 100 + r() * 300; const a0 = (180 + r() * 180) * RAD; const span = (4 + r() * 26) * RAD;
    ctx.strokeStyle = `rgba(255,243,210,${0.04 + r() * 0.07})`; ctx.beginPath(); ctx.arc(PX, PY, rad, a0, a0 + span); ctx.stroke();
  }
  ctx.restore();
}

/** Marble with white veins, the shadow and warm bounce of the fan, a little sheen and a polished edge. */
function* paintMarble(ctx, w, h, s, st, base) {
  const [sr, sgr, sb] = st.stone; const pale = lumOf(st.stone) > 0.4; const veinC = pale ? [58, 60, 68] : [236, 240, 250];
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = `rgb(${sr},${sgr},${sb})`; ctx.fillRect(0, 0, w, h);
  const r = rng(11);
  // Real marble: veins are the level lines of a noise that is itself pushed about by a second one. They run mostly one way, swell, fade and split.
  const G = 64; const lat = new Float32Array(G * G); for (let i = 0; i < lat.length; i++) lat[i] = r();
  const noise = (x, y) => { const xi = Math.floor(x); const yi = Math.floor(y); let fx = x - xi; let fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); const x0 = xi & 63; const x1 = (xi + 1) & 63; const y0 = (yi & 63) * G; const y1 = ((yi + 1) & 63) * G; const p = lat[y0 + x0] + (lat[y0 + x1] - lat[y0 + x0]) * fx; return p + (lat[y1 + x0] + (lat[y1 + x1] - lat[y1 + x0]) * fx - p) * fy; };
  const fbm = (x, y) => noise(x, y) * 0.54 + noise(x * 2.03 + 17.3, y * 2.03 + 5.1) * 0.29 + noise(x * 4.1 + 31.7, y * 4.1 + 11.9) * 0.17;
  const q = Math.min(1, Math.sqrt(420000 / (w * h))); const bw = Math.ceil(w * q); const bh = Math.ceil(h * q); const u1 = s * q; const step = 1 / u1 / 1000;
  const cl = document.createElement('canvas'); cl.width = bw; cl.height = bh; const cx = cl.getContext('2d'); const id = cx.createImageData(bw, bh); const px = id.data;
  const N1 = new Float32Array(bw * bh); const N2 = new Float32Array(bw * bh); const N3 = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) { if ((y & 3) === 3) yield; for (let x = 0; x < bw; x++) {
    const u = x * step + X0 / 1000 + 7; const v = y * step + Y0 / 1000 + 3; const i = y * bw + x;
    const wx = u + 0.34 * (fbm(u * 2.3, v * 2.3 + 40) - 0.5); const wy = v + 0.34 * (fbm(u * 2.3 + 23, v * 2.3 + 9) - 0.5);
    const a = wx * 0.82 + wy * 0.57; const b = -wx * 0.57 + wy * 0.82;
    N1[i] = fbm(a * 1.15 + 3, b * 3.3 + 8) - 0.5; N2[i] = fbm(a * 3.1 + 11, b * 5.2 + 2) - 0.5; N3[i] = fbm(a * 7.7 + 19, b * 10.5 + 27) - 0.5;
  } }
  // The distance to a level line is its value divided by its slope: so a vein keeps the width it is given, whether the noise is flat or steep there.
  const far1 = (N, i) => { const gx = N[i + 1] - N[i - 1]; const gy = N[i + bw] - N[i - bw]; return Math.abs(N[i]) / (0.5 * Math.sqrt(gx * gx + gy * gy) + 1e-5); };
  const line = (d, wide) => { const c = wide * 0.5 + 0.5 - d; return c < 0 ? 0 : c > 1 ? 1 : c; };
  for (let y = 0; y < bh; y++) { if ((y & 7) === 7) yield; for (let x = 0; x < bw; x++) {
    const yy = y === 0 ? 1 : y === bh - 1 ? bh - 2 : y; const xx = x === 0 ? 1 : x === bw - 1 ? bw - 2 : x; const i = yy * bw + xx;
    const u = x * step + X0 / 1000 + 7; const v = y * step + Y0 / 1000 + 3;
    const m1 = smooth((noise(u * 2.7 + 5, v * 2.7 + 13) - 0.2) / 0.45); const m2 = smooth((noise(u * 4.3 + 41, v * 4.3 + 7) - 0.4) / 0.4); const rough = noise(u * 46, v * 46);
    const d1 = far1(N1, i); const w1 = (1 + 11 * noise(u * 6 + 3, v * 6 + 21) ** 2.4) * (0.6 + 0.8 * rough) * u1;
    let I = line(d1, w1) * (0.22 + 0.74 * m1) + line(far1(N2, i), (0.7 + 1.5 * rough) * u1) * 0.55 * m2 + line(far1(N3, i), 0.9 * u1) * 0.26 * m2 * m1 + Math.exp(-d1 / (13 * u1)) * 0.1 * m1 + 0.12 * Math.max(0, fbm(u * 4.2 + 2, v * 4.2) - 0.5);
    I = I > 1 ? 1 : I; const o = (y * bw + x) * 4; px[o] = sr + (veinC[0] - sr) * I; px[o + 1] = sgr + (veinC[1] - sgr) * I; px[o + 2] = sb + (veinC[2] - sb) * I; px[o + 3] = 255;
  } }
  cx.putImageData(id, 0, 0); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(cl, 0, 0, w, h);
  // a fine grain of crystals
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < w * h * 0.004; i++) { ctx.fillStyle = `rgba(255,255,255,${0.025 + r() * 0.07})`; ctx.fillRect(r() * w, r() * h, 1, 1); }
  // warm bounce and the shadows of the fan, on the marble
  yield;
  const far = w * 3; const shade = (colour, blurU, ox, oy) => { ctx.save(); ctx.shadowColor = colour; ctx.shadowBlur = blurU * s; ctx.shadowOffsetX = far + ox * s; ctx.shadowOffsetY = oy * s; ctx.drawImage(base, -far, 0); ctx.restore(); };
  shade(rgba(st.brass, pale ? 0.1 : 0.2), 26, -2, -3);
  shade(pale ? 'rgba(20,16,10,.38)' : 'rgba(0,0,0,.66)', 17, 9, 13);
  shade('rgba(0,0,0,.82)', 3, 2.2, 3.2);
  // sheen of a polished face, and the edge of the slab
  ctx.save(); ctx.globalCompositeOperation = 'screen';
  const sg = ctx.createLinearGradient(0, 0, w * 0.95, h * 1.15); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.15, `rgba(255,255,255,${pale ? 0.14 : 0.11})`); sg.addColorStop(0.27, 'rgba(255,255,255,0.01)'); sg.addColorStop(0.62, 'rgba(255,255,255,0)'); sg.addColorStop(0.7, 'rgba(255,255,255,0.035)'); sg.addColorStop(0.78, 'rgba(255,255,255,0)');
  ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h); ctx.restore();
  yield; const vg = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.35, w * 0.5, h * 0.5, Math.max(w, h) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.3)'); ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  const e = Math.max(1, Math.round(1.1 * s)); const band = Math.round(5 * s);
  const edge = (x0, y0, x1, y1, c0, c1, rx, ry, rw, rh) => { const g = ctx.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, c0); g.addColorStop(1, c1); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh); };
  edge(0, 0, 0, band, 'rgba(255,255,255,.2)', 'rgba(255,255,255,0)', 0, 0, w, band); edge(0, 0, band, 0, 'rgba(255,255,255,.16)', 'rgba(255,255,255,0)', 0, 0, band, h);
  edge(0, h, 0, h - band, 'rgba(0,0,0,.5)', 'rgba(0,0,0,0)', 0, h - band, w, band); edge(w, 0, w - band, 0, 'rgba(0,0,0,.45)', 'rgba(0,0,0,0)', w - band, 0, band, h);
  ctx.fillStyle = 'rgba(255,255,255,.42)'; ctx.fillRect(0, 0, w, e); ctx.fillRect(0, 0, e, h);
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, h - e, w, e); ctx.fillRect(w - e, 0, e, h);
}

// ---- the arrow ----------------------------------------------------------------------------------------------------
const circle = (cx, cy, r, n, flip) => Array.from({ length: n }, (_, i) => { const a = (flip ? -1 : 1) * (i / n) * TAU; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const spadeHW = (u) => (u < 0.34 ? lerp(5.6, 19, Math.sin((u / 0.34) * Math.PI / 2)) : 19 * (1 - (u - 0.34) / 0.66) ** 1.2);
const SHAFT = (() => {
  const right = []; for (let i = 0; i <= 34; i++) { const u = 1 - i / 34; right.push([spadeHW(u), -176 - 70 * u]); }
  right.push([12.4, -22]); const outline = [[0, -246], ...right.slice(1), ...right.slice(1).reverse().map(([x, y]) => [-x, y])];
  return { outer: outline, holes: [Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return [Math.cos(a) * 3.6, -197 + Math.sin(a) * 12]; })], kind: 'flat' };
})();
const TAIL = { outer: [[-5, 6], [5, 6], [6.4, 52], [-6.4, 52]], holes: [], kind: 'flat' };
const WEIGHT = { outer: circle(0, 71, 27.5, 56), holes: [0, 1, 2].map((k) => circle(Math.cos((-90 + k * 120) * RAD) * 13.5, 71 + Math.sin((-90 + k * 120) * RAD) * 13.5, 6.2, 22)), kind: 'dome', cx: 0, cy: 71, r: 27.5 };
const HUB = { outer: circle(0, 0, 38, 60), holes: [], kind: 'dome', cx: 0, cy: 0, r: 38 };
const HUB2 = { outer: circle(0, 0, 25, 48), holes: [], kind: 'dome', cx: 0, cy: 0, r: 25 };
const SCREW = { outer: circle(0, 0, 9.5, 28), holes: [], kind: 'dome', cx: 0, cy: 0, r: 9.5 };
const polyPath = (part) => { const p = new Path2D(); for (const ring of [part.outer, ...part.holes]) { ring.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath(); } return p; };
const SIL = [TAIL, WEIGHT, SHAFT, HUB].map(polyPath);
const area = (pts) => { let a = 0; for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i]; const [x1, y1] = pts[(i + 1) % pts.length]; a += x0 * y1 - x1 * y0; } return a / 2; };

// ---------------------------------------------------------------------------------------------------------------------
export function mount(root, options = {}) {
  let o = { links: DEFAULT_FLOORS, at: 2, weight: 55, ...options };
  const original = root.innerHTML;
  const $ = (q) => root.querySelector(q);
  const stage = $('.mt-floor-dial__stage'); const cMarble = $('.mt-floor-dial__marble'); const cBrass = $('.mt-floor-dial__brass'); const cLamp = $('.mt-floor-dial__lamp'); const cArrow = $('.mt-floor-dial__arrow');
  const svg = $('.mt-floor-dial__plate'); const arcs = $('.mt-floor-dial__arcs'); const namesG = $('.mt-floor-dial__names'); const zonesG = $('.mt-floor-dial__zones'); const home = $('.mt-floor-dial__home');
  const maker = $('.mt-floor-dial__maker'); const wordLit = $('.mt-floor-dial__word--lit'); const word = $('.mt-floor-dial__word:not(.mt-floor-dial__word--lit)'); const handEl = $('.mt-floor-dial__hand'); const live = $('.mt-floor-dial__live');
  const uid = (svg.querySelector('filter').id || '').replace(/-engrave$/, '');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });
  const ctxL = cLamp.getContext('2d'); const ctxA = cArrow.getContext('2d');
  const timers = new Set(); const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };

  let alive = true; let fontsReady = false; let visible = true;
  let names = []; let full = []; let ids = []; let N = 5; let fl = anglesOf(5); let S = spanOf(5);
  let form = DOOR; let lintel = false; let k = 0.6; let dpr = 1; let s = 0.6; let cw = 0; let ch = 0;
  let colours = { brass: [196, 150, 74], stone: [11, 12, 16], lamp: [255, 162, 56] }; let lut = brassRamp(colours.brass); let job = 0; let painted = ''; let sectorPaths = []; let annulus = null;
  let tp = 1; let th = 0; let w = 0; let cmdAt = -1e9; let lastNear = -1; let lamps = []; let flash = []; let hover = -1; let raf = 0; let last = 0; let makerFull = ''; let makerShown = ''; let plateName = ''; let redrawTimer = 0;
  let pageMode = false; let anchors = []; let lockUntil = 0; let virtual = 1; let wheelTimer = 0; let drag = null; let lastScroll = 0;

  const angleOf = (p) => -S + (clamp(p, -0.12, N - 1 + 0.12) / (N - 1)) * 2 * S;
  const pOf = (a) => ((a + S) / (2 * S)) * (N - 1);

  // ---- the floors ---------------------------------------------------------------------------------------------------
  function parseFloors() {
    const list = String(o.links ?? '').split(',').map((v) => v.trim().replace(/\s+/g, ' ')).filter(Boolean).map((v) => [...v].slice(0, 28).join(''));
    const pad = DEFAULT_FLOORS.split(', '); while (list.length < 3) list.push(pad[list.length]);
    return list.slice(0, 5);
  }
  const textW = (() => { const c = document.createElement('canvas').getContext('2d'); return (str, slim) => { c.font = slim ? `800 100px ${SLIM_FONT}` : `100px ${NAME_FONT}`; return c.measureText(str).width / 100 + 0.02 * [...str].length; }; })();
  /** Letters as large as fit, never smaller than 14.5 px. A name that is too long for the wide letters gets the slim ones, and only then a clear ellipsis. */
  function fit(str, maxU, bigU, minU) {
    bigU = Math.max(bigU, minU);
    const size = Math.min(bigU, maxU / textW(str)); if (size >= minU) return { text: str, size, slim: false };
    const thin = Math.min(bigU * 1.12, maxU / textW(str, true)); if (thin >= minU) return { text: str, size: thin, slim: true };
    const chars = [...str]; for (let n = chars.length - 1; n > 0; n--) { const t = `${chars.slice(0, n).join('').trimEnd()}\u2026`; if (textW(t, true) * minU <= maxU) return { text: t, size: minU, slim: true }; }
    return { text: '\u2026', size: minU, slim: true };
  }
  const setType = (e, f) => { e.setAttribute('font-size', f.size.toFixed(2)); e.toggleAttribute('data-slim', f.slim); };
  const sector = (i) => {
    const lo = i === 0 ? -90 : (fl[i - 1] + fl[i]) / 2; const hi = i === N - 1 ? 90 : (fl[i] + fl[i + 1]) / 2; const r0 = 96; const r1 = 412;
    const [a, b] = polar(r1, lo); const [c, d] = polar(r1, hi); const [e, f] = polar(r0, hi); const [g, hh] = polar(r0, lo);
    return `M${a.toFixed(1)} ${b.toFixed(1)}A${r1} ${r1} 0 0 1 ${c.toFixed(1)} ${d.toFixed(1)}L${e.toFixed(1)} ${f.toFixed(1)}A${r0} ${r0} 0 0 0 ${g.toFixed(1)} ${hh.toFixed(1)}Z`;
  };
  const owner = (a) => { let b = 0; for (let i = 1; i < N; i++) if (Math.abs(a - fl[i]) < Math.abs(a - fl[b])) b = i; return b; };

  function buildFloors() {
    use(form);
    full = parseFloors(); N = full.length; fl = anglesOf(N); S = spanOf(N); ids = full.map((n, i) => slugOf(n, i));
    zonesG.replaceChildren(); namesG.replaceChildren(); arcs.replaceChildren();
    full.forEach((name, i) => {
      const a = document.createElementNS(NS, 'a'); a.setAttribute('class', 'mt-floor-dial__link'); a.setAttribute('href', `#${ids[i]}`); a.dataset.i = String(i); a.setAttribute('aria-label', `${name}, floor ${i + 1} of ${N}`);
      const z = document.createElementNS(NS, 'path'); z.setAttribute('class', 'mt-floor-dial__zone'); z.dataset.i = String(i); z.setAttribute('d', sector(i)); a.append(z); zonesG.append(a);
      const p = document.createElementNS(NS, 'path'); p.id = `${uid}-arc-${i}`; arcs.append(p);
      const t = document.createElementNS(NS, 'text'); t.setAttribute('class', 'mt-floor-dial__name'); t.dataset.i = String(i); const tp2 = document.createElementNS(NS, 'textPath'); tp2.setAttribute('href', `#${uid}-arc-${i}`); tp2.setAttribute('startOffset', '50%'); tp2.setAttribute('text-anchor', 'middle'); t.append(tp2); namesG.append(t);
    });
    lamps = full.map(() => 0); flash = full.map(() => 0); lastNear = -1; hover = -1;
    sectorPaths = full.map((_, i) => slotsFor((ang) => owner(ang) === i));
    annulus = null;
  }
  function layoutText() {
    use(form); const ppu = k; const minU = MIN_NAME / ppu; const showNames = k >= 0.33;
    namesG.style.display = showNames ? '' : 'none';
    full.forEach((name, i) => {
      const slot = Math.min(((2 * S) / (N - 1)) * 0.84, 56) * RAD; const big = 27;
      const f = fit(name, 352 * slot, big, minU); const r = 366 - f.size * 0.36;
      const [x1, y1] = polar(r, fl[i] - 80); const [x2, y2] = polar(r, fl[i] + 80);
      arcs.children[i].setAttribute('d', `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 0 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`);
      const t = namesG.children[i]; setType(t, f); t.firstChild.textContent = f.text;
    });
    // small plate: the name of the site, as long as it fits
    const cur = maker.textContent; if (cur !== makerShown) makerFull = cur; else if (!makerFull) makerFull = cur;
    const [mx, my, mw, mh] = MAKER; const mf = fit(makerFull || ' ', lintel ? mw - 124 : 146, lintel ? 76 : 24, Math.max(MIN_NAME / ppu, 14));
    setType(maker, mf); maker.setAttribute('x', String(mx + mw / 2)); maker.setAttribute('y', (my + mh / 2 + mf.size * 0.35).toFixed(2)); maker.textContent = mf.text; makerShown = mf.text;
    const hz = home.firstElementChild; hz.setAttribute('x', String(mx)); hz.setAttribute('y', String(my)); hz.setAttribute('width', String(mw)); hz.setAttribute('height', String(mh));
    home.setAttribute('aria-label', `${makerFull || 'Top'}, back to the top`); home.setAttribute('title', makerFull || '');
    setPlate(plateName || full[Math.round(clamp(pOf(th), 0, N - 1))], true);
  }
  function setPlate(text, quiet) {
    use(form); const [nx, ny, nw, nh] = NAMEPLATE; const f = fit(text, lintel ? nw - 124 : 388, lintel ? 76 : 36, Math.max(MIN_NAME / k, 15)); const y = (ny + nh / 2 + f.size * 0.35).toFixed(2);
    for (const e of [word, wordLit]) { setType(e, f); e.setAttribute('x', String(nx + nw / 2)); e.setAttribute('y', y); e.textContent = f.text; }
    if (!quiet && plateName !== text) {
      if (!calm.matches) {
        word.animate([{ transform: `translateY(${-18}px)` }, { transform: 'translateY(0)' }], { duration: 110, easing: 'cubic-bezier(.2,.9,.25,1)' });
        wordLit.animate([{ opacity: 1 }, { opacity: 0.75, offset: 0.2 }, { opacity: 0 }], { duration: 640, easing: 'cubic-bezier(.3,.6,.4,1)' });
      }
    }
    plateName = text;
  }

  // ---- colours ------------------------------------------------------------------------------------------------------
  function readColours() {
    const cs = getComputedStyle(root);
    const next = { brass: rgbOf(cs.getPropertyValue('--metal'), [196, 150, 74]), stone: rgbOf(cs.getPropertyValue('--slab'), [11, 12, 16]), lamp: rgbOf(cs.getPropertyValue('--glow'), [255, 162, 56]) };
    const changed = ['brass', 'stone', 'lamp'].filter((key) => next[key].some((v, i) => v !== colours[key][i]));
    colours = next; if (changed.includes('brass')) lut = brassRamp(colours.brass);
    // ink for the engraving: whichever of a dark and a light one reads better on the darkest flat brass
    const fi = (0.47 * 255 | 0) * 3; const flat = [lut[fi], lut[fi + 1], lut[fi + 2]];
    const dark = [26, 15, 4]; const light = [255, 249, 230]; const useDark = contrast(flat, dark) >= contrast(flat, light);
    lut.pale = !useDark; const ink = useDark ? dark : light; root.style.setProperty('--engrave', `rgb(${ink.join(',')})`);
    root.style.setProperty('--cut-lit', useDark ? 'rgb(255,240,200)' : 'rgb(30,18,6)'); root.style.setProperty('--cut-deep', useDark ? 'rgb(0,0,0)' : 'rgb(0,0,0)');
    return changed;
  }

  // ---- sizes and the still layers -----------------------------------------------------------------------------------
  function measure() {
    const bw = root.offsetWidth; const bh = root.offsetHeight; if (bw < 40 || bh < 40) return false;
    const was = form.flat().join(); let nk;
    lintel = bw / bh > 3 && bh < 430;
    if (lintel) {                                                       // as wide as the page: the plates stand left and right of the dial
      nk = clamp(bh / 560, 0.2, 1.6); const vw = bw / nk; const x0 = PX - vw / 2; const side = 34 - (x0 + 60);
      const want = Math.max(textW(makerFull || maker.textContent || ' '), ...full.map((n) => textW(n))) * 76 + 132; const pw = clamp(want, 240, Math.max(240, side)); const mid = x0 + 60 + side / 2; const y = 12 + 280 - 68;
      form = [x0, 12, vw, 560, [2 * PX - mid - pw / 2, y, pw, 136], [mid - pw / 2, y, pw, 136]];
    } else { nk = clamp(Math.min((bw * 0.9) / 1000, (bh * 0.9) / 672), 0.2, 1.6); form = DOOR; }
    use(form); const nd = Math.min(window.devicePixelRatio || 1, 2);
    let ns = nk * nd; if (VW * VH * ns * ns > 1.9e6) ns = Math.sqrt(1.9e6 / (VW * VH));
    const reshaped = was !== form.flat().join();
    if (reshaped || !root.dataset.form) {
      root.dataset.form = lintel ? 'lintel' : 'door'; svg.setAttribute('viewBox', `${X0} ${Y0} ${VW} ${VH}`); const fe = svg.querySelector('filter'); fe.setAttribute('x', X0); fe.setAttribute('y', Y0); fe.setAttribute('width', VW); fe.setAttribute('height', VH);
      for (const [key, v] of [['--vw', VW], ['--vh', VH], ['--hx', PX - X0], ['--hy', 202 - Y0]]) root.style.setProperty(key, v.toFixed(2));
    }
    const changed = reshaped || Math.abs(nk - k) > 0.0004 || nd !== dpr; k = nk; dpr = nd; s = ns;
    root.style.setProperty('--k', k.toFixed(4)); const nw = Math.round(VW * s); const nh = Math.round(VH * s);
    if (nw !== cw || nh !== ch) { cw = nw; ch = nh; for (const c of [cLamp, cArrow]) { c.width = cw; c.height = ch; } return true; }
    return changed;
  }
  /** Stone and brass are painted next to the page and put on it in one go, a few milliseconds of work per frame. */
  function paintStatic() {
    if (!fontsReady || !cw) return; use(form); readColours();
    const key = [cw, ch, s, form.flat(), N, colours.brass, colours.stone].join('|'); if (key === painted) return; painted = key;
    const mine = ++job;
    const coat = function* (q) {                                        // q: how fine this coat is, 1 is every pixel
      const w = Math.round(cw * q); const h = Math.round(ch * q); const sq = s * q; const sheet = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
      const m = yield* makeMasks(w, h, sq, fl); const stone = sheet(); const metal = sheet();
      yield* paintMarble(stone.getContext('2d'), w, h, sq, { stone: colours.stone, brass: colours.brass }, m.base); yield* paintBrass(metal.getContext('2d'), w, h, sq, m, lut);
      for (const e of [m.base, m.raise, m.cut]) { e.width = 0; e.height = 0; }
      for (const [to, from] of [[cMarble, stone], [cBrass, metal]]) { to.width = cw; to.height = ch; to.getContext('2d').drawImage(from, 0, 0, cw, ch); from.width = 0; from.height = 0; }
    };
    const work = (function* () {
      if (!('ready' in root.dataset)) { yield* coat(0.36); root.dataset.ready = ''; drawLamp(); drawArrow(); yield; } // nobody looks at an empty wall: a rough coat first
      yield* coat(1);
    })();
    const turn = () => {
      if (!alive || mine !== job) return; const t0 = performance.now(); use(form);
      do { if (work.next().done) { root.dataset.ready = ''; drawLamp(); drawArrow(); return; } } while (performance.now() - t0 < 7);
      if (document.hidden) later(turn, 0); else requestAnimationFrame(turn);
    };
    turn();
  }
  const scheduleStatic = (ms = 90) => { clearTimeout(redrawTimer); timers.delete(redrawTimer); redrawTimer = later(() => { if (alive) paintStatic(); }, ms); };

  // ---- the lamp behind the rays -------------------------------------------------------------------------------------
  function drawLamp() {
    if (!cw) return; use(form); const c = ctxL; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cw, ch); c.setTransform(s, 0, 0, s, -X0 * s, -Y0 * s);
    const lampC = colours.lamp; const hot = mixc(lampC, [255, 238, 196], 0.55);
    full.forEach((_, i) => {
      const I = Math.min(1.3, lamps[i] * (0.82 + 0.6 * flash[i])); if (I < 0.01) return;
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = Math.min(1, I);
      const g = c.createRadialGradient(PX, PY, 88, PX, PY, 222); g.addColorStop(0, rgba(hot, 1)); g.addColorStop(0.55, rgba(lampC, 0.96)); g.addColorStop(1, rgba(mixc(lampC, [120, 30, 0], 0.35), 0.92));
      c.fillStyle = g; c.fill(sectorPaths[i]);
      c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round'; c.strokeStyle = rgba(lampC, 1);
      c.globalAlpha = 0.11 * I; c.lineWidth = 9; c.stroke(sectorPaths[i]); c.globalAlpha = 0.05 * I; c.lineWidth = 24; c.stroke(sectorPaths[i]);
      if (flash[i] > 0.02 && typeof c.createConicGradient === 'function') {                       // a stroke of light over the numerals as the arrow lands
        const hw = ((2 * S) / (N - 1)) * 0.55; const cg = c.createConicGradient((fl[i] - 90 - hw) * RAD, PX, PY); const f = (2 * hw) / 360;
        cg.addColorStop(0, rgba(hot, 0)); cg.addColorStop(f * 0.5, rgba(hot, 0.34 * flash[i])); cg.addColorStop(f, rgba(hot, 0)); cg.addColorStop(1, rgba(hot, 0));
        if (!annulus) { annulus = new Path2D(); annulus.arc(PX, PY, 398, Math.PI, TAU); annulus.arc(PX, PY, 238, TAU, Math.PI, true); annulus.closePath(); }
        c.globalAlpha = 1; c.fillStyle = cg; c.fill(annulus);
      }
    });
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }

  // ---- drawing the arrow: every edge shaded by how it faces the lamp as it is now ------------------------------------
  function drawArrow() {
    if (!cw) return; use(form); const c = ctxA; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, cw, ch);
    const rad = th * RAD; const cs = Math.cos(rad); const sn = Math.sin(rad);
    c.setTransform(s * cs, s * sn, -s * sn, s * cs, s * (PX - X0), s * (PY - Y0));
    const shadow = (col, blurU, ox, oy) => { c.shadowColor = col; c.shadowBlur = blurU * s; c.shadowOffsetX = ox * s; c.shadowOffsetY = oy * s; c.fillStyle = '#000'; for (const p of SIL) c.fill(p, 'evenodd'); };
    shadow('rgba(0,0,0,.56)', 12, 11, 15); shadow('rgba(0,0,0,.66)', 2.6, 2.2, 3.1);
    c.shadowColor = 'transparent'; c.shadowBlur = 0; c.shadowOffsetX = 0; c.shadowOffsetY = 0;
    const toLocal = (vx, vy) => [vx * cs + vy * sn, -vx * sn + vy * cs];
    const body = (part) => {
      const path = polyPath(part);
      if (part.kind === 'flat') {
        const base = 0.6 + 0.09 * Math.cos((th + 40) * RAD); const g = c.createLinearGradient(0, 70, 0, -246);
        for (let j = 0; j <= 8; j++) g.addColorStop(j / 8, rampCss(lut, clamp(base + 0.17 * Math.sin(TAU * (j / 8 * 1.1 + th / 160)), 0.4, 0.98)));
        c.fillStyle = g;
      } else {
        const [lx, ly] = toLocal(L2[0] * part.r * 0.42, L2[1] * part.r * 0.42); const g = c.createRadialGradient(part.cx + lx, part.cy + ly, 0, part.cx + lx * 0.4, part.cy + ly * 0.4, part.r * 1.25);
        g.addColorStop(0, rampCss(lut, 0.98)); g.addColorStop(0.22, rampCss(lut, 0.8)); g.addColorStop(0.62, rampCss(lut, 0.52)); g.addColorStop(1, rampCss(lut, 0.24)); c.fillStyle = g;
      }
      c.fill(path, 'evenodd');
      const rings = [[part.outer, false], ...part.holes.map((hh) => [hh, true])]; const bw = part.kind === 'dome' ? Math.min(3.2, part.r * 0.16) : 2.5;
      for (const [ring, isHole] of rings) {
        const sgn = (area(ring) > 0 ? 1 : -1) * (isHole ? -1 : 1);
        for (let i = 0; i < ring.length; i++) {
          const [x0, y0] = ring[i]; const [x1, y1] = ring[(i + 1) % ring.length]; const ex = x1 - x0; const ey = y1 - y0; const len = Math.hypot(ex, ey) || 1;
          const nx = (ey / len) * sgn; const ny = (-ex / len) * sgn; const sx = nx * cs - ny * sn; const sy = nx * sn + ny * cs;
          let b = 0.5 + 0.5 * (sx * L2[0] + sy * L2[1]); b = b ** 1.2; const t = 0.1 + 0.9 * b + (b > 0.9 ? 0.14 : 0);
          const col = rampCss(lut, clamp(t, 0, 1)); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 0.4;
          c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x1 - nx * bw, y1 - ny * bw); c.lineTo(x0 - nx * bw, y0 - ny * bw); c.closePath(); c.fill(); c.stroke();
        }
      }
    };
    body(TAIL); body(WEIGHT); body(SHAFT); body(HUB); body(HUB2);
    // the screw is not quite straight, and turns with the arrow
    body(SCREW); c.save(); c.rotate(24 * RAD); c.strokeStyle = rampCss(lut, 0.08); c.lineWidth = 2.4; c.lineCap = 'butt'; c.beginPath(); c.moveTo(-7.6, 0); c.lineTo(7.6, 0); c.stroke();
    c.strokeStyle = rampCss(lut, 0.98); c.lineWidth = 0.9; c.beginPath(); c.moveTo(-7.2, 1.8); c.lineTo(7.2, 1.8); c.stroke(); c.restore();
    handEl.style.transform = `rotate(${th.toFixed(3)}deg)`;
  }

  // ---- moving ---------------------------------------------------------------------------------------------------------
  const params = () => { const t = clamp(o.weight / 100, 0, 1); const f = lerp(3.5, 1.55, t); const z = lerp(0.8, 0.5, t); const om = TAU * f; return { K: om * om, C: 2 * z * om }; };
  function say(i) {
    handEl.setAttribute('aria-valuenow', String(i + 1)); handEl.setAttribute('aria-valuemax', String(N)); handEl.setAttribute('aria-valuetext', `${full[i]}, floor ${i + 1} of ${N}`);
    zonesG.querySelectorAll('a').forEach((a, j) => (j === i ? a.setAttribute('aria-current', 'location') : a.removeAttribute('aria-current')));
  }
  function arrive(i) {
    flash[i] = 1; setPlate(full[i]); say(i); live.textContent = `${full[i]}, floor ${i + 1} of ${N}`;
    root.dispatchEvent(new CustomEvent('floor', { bubbles: true, detail: { index: i, name: full[i] } }));
  }
  function target() { return angleOf(drag ? drag.p : tp); }
  function step(now) {
    raf = 0; if (!alive) return;
    const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)); last = now;
    const to = target(); let moving = false;
    if (calm.matches && !drag) { const d = to - th; th += d * (1 - Math.exp(-dt / 0.045)); w = 0; if (Math.abs(to - th) < 0.02) th = to; else moving = true; }
    else {
      const { K, C } = params(); const dragging = !!drag; const n = Math.ceil(dt / (1 / 240)); const hh = dt / n;
      const ramp = dragging ? 1 : smooth(((now - cmdAt) / 1000 - 0.05) / 0.11);
      for (let i = 0; i < n; i++) { const kk = (dragging ? K * 2.6 : K) * ramp; const cc = dragging ? C * 1.5 : C; w += (-kk * (th - to) - cc * w) * hh; th += w * hh; }
      if (Math.abs(th - to) > 0.012 || Math.abs(w) > 0.05 || ramp < 1) moving = true; else { th = to; w = 0; }
    }
    // the lamp behind the nearest floor, on while the arrow is within reach of it
    const pa = pOf(th); const near = Math.abs(pa - Math.round(pa)) < 0.4 ? clamp(Math.round(pa), 0, N - 1) : -1;
    if (near !== lastNear) { if (near >= 0) arrive(near); lastNear = near; }
    let lampMoving = false;
    for (let i = 0; i < N; i++) {
      const want = i === near ? 1 : (i === hover ? 0.22 : 0); const tau = want > lamps[i] ? 0.045 : 0.34;
      lamps[i] += (want - lamps[i]) * (1 - Math.exp(-dt / (calm.matches ? 0.06 : tau))); flash[i] *= Math.exp(-dt / (calm.matches ? 0.05 : 0.17));
      if (Math.abs(want - lamps[i]) < 0.004) lamps[i] = want; if (flash[i] < 0.01) flash[i] = 0; if (lamps[i] !== want || flash[i] > 0) lampMoving = true;
    }
    drawArrow(); drawLamp();
    if ((moving || lampMoving || drag) && visible) raf = requestAnimationFrame(step);
  }
  const wake = () => { if (!raf && alive && visible) { last = performance.now(); raf = requestAnimationFrame(step); } };

  function setTarget(p, command) {
    const np = clamp(p, 0, N - 1); const rest = Math.abs(w) < 6 && Math.abs(angleOf(tp) - th) < 0.5;
    if (command && rest && np !== tp) cmdAt = performance.now(); else if (command && !rest) cmdAt = -1e9;
    tp = np; wake();
  }

  // ---- the page: sections named like the floors, or the dial's own position when there are none ----------------------------
  function scan() {
    const page = root.ownerDocument; const els = ids.map((id) => page.getElementById(id));
    if (!els.every(Boolean)) { pageMode = false; return; }
    pageMode = true; const maxS = Math.max(0, document.documentElement.scrollHeight - innerHeight);
    anchors = els.map((el, i) => clamp(docTop(el) - (parseFloat(getComputedStyle(el).scrollMarginTop) || 0), 0, Math.max(0, maxS - (N - 1 - i) * 6)));
    for (let i = 1; i < anchors.length; i++) if (anchors[i] <= anchors[i - 1]) anchors[i] = anchors[i - 1] + 1;
  }
  function pFromScroll() {
    const y = window.scrollY; if (y <= anchors[0]) return 0; for (let i = 0; i < N - 1; i++) if (y < anchors[i + 1]) return i + (y - anchors[i]) / (anchors[i + 1] - anchors[i]); return N - 1;
  }
  function scrollToP(p, smoothly) {
    const i = clamp(Math.floor(p), 0, N - 2); const top = lerp(anchors[i], anchors[i + 1], clamp(p - i, 0, 1));
    window.scrollTo({ top, behavior: smoothly && !calm.matches ? 'smooth' : 'instant' });
  }
  function goTo(i, fromKey) {
    i = clamp(Math.round(i), 0, N - 1); scan();
    if (pageMode) { lockUntil = performance.now() + 1500; scrollToP(i, true); } else virtual = i;
    setTarget(i, true); void fromKey;
  }
  on(window, 'scroll', () => {
    const now = performance.now(); if (now - lastScroll < 8) return; lastScroll = now;
    scan(); if (!pageMode || drag) return;
    if (now < lockUntil) { if (Math.abs(window.scrollY - anchors[Math.round(tp)]) < 3) lockUntil = 0; return; }
    setTarget(pFromScroll(), false);
  }, { passive: true });

  // ---- hands ----------------------------------------------------------------------------------------------------------
  on(zonesG, 'click', (e) => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); goTo(Number(a.dataset.i)); });
  on(home, 'click', (e) => { e.preventDefault(); scan(); if (pageMode) { lockUntil = performance.now() + 1500; window.scrollTo({ top: 0, behavior: calm.matches ? 'instant' : 'smooth' }); } else virtual = 0; setTarget(0, true); });
  on(zonesG, 'pointerover', (e) => { const a = e.target.closest('a'); const i = a ? Number(a.dataset.i) : -1; if (i !== hover) { hover = i; wake(); } });
  on(zonesG, 'pointerleave', () => { if (hover !== -1) { hover = -1; wake(); } });
  on(handEl, 'keydown', (e) => {
    const cur = clamp(Math.round(tp), 0, N - 1); let to = -1;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') to = cur + 1; else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') to = cur - 1; else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = N - 1;
    if (to < 0) return; e.preventDefault(); goTo(clamp(to, 0, N - 1), true);
  });
  const pointerAngle = (e) => {
    use(form); const r = stage.getBoundingClientRect(); const ux = X0 + ((e.clientX - r.left) / r.width) * VW; const uy = Y0 + ((e.clientY - r.top) / r.height) * VH;
    return Math.atan2(ux - PX, -(uy - PY)) / RAD;
  };
  on(handEl, 'pointerdown', (e) => {
    if (e.button > 0) return; scan(); handEl.setPointerCapture(e.pointerId);
    const grab = pointerAngle(e); drag = { id: e.pointerId, off: th - grab, p: tp, moved: false }; if (pageMode) lockUntil = 0; wake();
  });
  on(handEl, 'pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return; const a = clamp(pointerAngle(e) + drag.off, -S - 4, S + 4); let p = clamp(pOf(a), 0, N - 1);
    const near = Math.round(p); const pull = (p - near) * 1; if (Math.abs(pull) < 0.1) p = lerp(p, near, 0.5 * (1 - Math.abs(pull) / 0.1));
    drag.p = p; drag.moved = true; if (pageMode) scrollToP(p, false); else virtual = p; wake();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return; const p = drag.p; drag = null; const i = clamp(Math.round(p), 0, N - 1);
    tp = p; if (pageMode) { lockUntil = performance.now() + 1200; scrollToP(i, true); } virtual = i; cmdAt = -1e9; tp = i; wake();
  };
  on(handEl, 'pointerup', release); on(handEl, 'pointercancel', release); on(handEl, 'lostpointercapture', () => release());
  // The page always keeps its wheel. Only where there is nothing to scroll, as in a small preview, the turning moves the arrow too.
  on(root, 'wheel', (e) => {
    const page = document.scrollingElement; if (page && page.scrollHeight > page.clientHeight + 2) return; const dy = e.deltaY * (e.deltaMode === 1 ? 32 : 1); if (!dy || e.ctrlKey) return;
    virtual = clamp(virtual + dy / 340, 0, N - 1); setTarget(virtual, false);
    clearTimeout(wheelTimer); timers.delete(wheelTimer); wheelTimer = later(() => { if (alive && !drag) { virtual = Math.round(virtual); setTarget(virtual, false); } }, 380);
  }, { passive: true });

  // ---- start ------------------------------------------------------------------------------------------------------------
  buildFloors(); makerFull = maker.textContent;
  tp = clamp((Number(o.at) || 1) - 1, 0, N - 1); virtual = tp; th = angleOf(tp); lastNear = Math.round(tp); lamps[lastNear] = 1; plateName = ''; say(lastNear); setPlate(full[lastNear], true); handEl.style.transform = `rotate(${th}deg)`;
  const ro = new ResizeObserver(() => { if (!alive) return; const was = cw; const ch2 = measure(); if (ch2) { layoutText(); if (!was) paintStatic(); else scheduleStatic(); } });
  ro.observe(root);
  const io = new IntersectionObserver((entries) => { visible = entries.some((en) => en.isIntersecting); if (visible) wake(); else { cancelAnimationFrame(raf); raf = 0; } });
  io.observe(root);
  measure(); layoutText();
  const faces = Promise.all([document.fonts.load(`84px ${NUM_FONT}`, '12345'), document.fonts.load(`24px ${NAME_FONT}`, 'Abc'), document.fonts.load(`800 24px ${SLIM_FONT}`, 'Abc')]).catch(() => {});
  faces.then(() => { if (!alive) return; fontsReady = true; measure(); layoutText(); paintStatic(); });
  if (document.fonts) document.fonts.addEventListener?.('loadingdone', () => { if (alive && fontsReady) { layoutText(); scheduleStatic(40); } }, { signal: off.signal });
  drawArrow(); drawLamp();

  return {
    update(next) {
      const prev = o; o = { ...o, ...next };
      if (next.links !== undefined && next.links !== prev.links) { const was = Math.round(tp); buildFloors(); tp = clamp(Math.min(was, N - 1), 0, N - 1); virtual = tp; th = angleOf(tp); lastNear = -1; measure(); layoutText(); scheduleStatic(40); wake(); }
      if (next.at !== undefined && next.at !== prev.at) goTo(clamp((Number(next.at) || 1) - 1, 0, N - 1));
      const changed = readColours(); if (changed.length) scheduleStatic(70);
      const cur = maker.textContent; if (cur !== makerShown) { makerFull = cur; if (measure()) scheduleStatic(40); layoutText(); }
      drawLamp(); drawArrow(); wake();
    },
    replay() { setTarget(0, false); th = angleOf(0); w = 0; later(() => { if (alive) setTarget(Math.max(1, Math.round(clamp((Number(o.at) || 2) - 1, 0, N - 1))), true); }, 260); wake(); },
    destroy() {
      alive = false; cancelAnimationFrame(raf); raf = 0; off.abort(); ro.disconnect(); io.disconnect(); for (const id of timers) clearTimeout(id); timers.clear();
      for (const e of root.querySelectorAll('canvas')) { e.width = 0; e.height = 0; }
      root.innerHTML = original; for (const key of ['--k', '--vw', '--vh', '--hx', '--hy']) root.style.removeProperty(key); delete root.dataset.form; root.style.removeProperty('--engrave'); root.style.removeProperty('--cut-lit'); root.style.removeProperty('--cut-deep'); delete root.dataset.ready;
    },
  };
}
