
// ---- A chip: a rounded tag of glass enamel on iron, with a dome, a dark rolled edge, an eyelet and one small chip out of it ----
const RAD = 9;            // corner radius of the tag, css px
const HOLE = 4.9;         // the hanging hole
const EYE = 8.2;          // outer edge of the steel eyelet around it
const HOLE_Y = 0.118;     // where the hole sits, as a share of the height
const DOME = 10;          // how high the dome stands over the rim, css px
const ROLL = 6;           // how far in the rolled edge reaches

/** Normals and distances of the chip's shape, shared by all twenty chips. The grid has extra rows above the tag for the sliding reflection. */
function buildShape(w, h, sc) {
  const pw = Math.round(w * sc); const ph = Math.round(h * sc); const pad = Math.round(h * 0.7 * sc); const rows = ph + pad; const N = pw * rows;
  const nx = new Float32Array(N); const ny = new Float32Array(N); const nz = new Float32Array(N); const dd = new Float32Array(N); const alpha = new Float32Array(N); const ring = new Float32Array(N).fill(-1);
  const cx = w / 2; const cy = h / 2; const hw = w / 2; const hh = h / 2; const hx = w / 2; const hy = h * HOLE_Y + 3;
  for (let j = 0; j < rows; j++) {
    const y = (j - pad + 0.5) / sc;
    for (let i = 0; i < pw; i++) {
      const x = (i + 0.5) / sc; const k = j * pw + i;
      const sx = x < cx ? -1 : 1; const sy = y < cy ? -1 : 1;
      const qx = Math.abs(x - cx) - (hw - RAD); const qy = Math.abs(y - cy) - (hh - RAD);
      let d; let gx; let gy;
      if (qx > 0 && qy > 0) { const len = Math.hypot(qx, qy); d = RAD - len; gx = (-sx * qx) / len; gy = (-sy * qy) / len; }
      else if (qx > qy) { d = RAD - qx; gx = -sx; gy = 0; } else { d = RAD - qy; gx = 0; gy = -sy; }
      const e = clamp(d / ROLL); const rim = d > 0 && d < ROLL ? (3.1 * 2 * (1 - e)) / ROLL : 0;
      const X = Math.abs((x - cx) / hw); const Y = Math.abs((y - cy) / hh); const u = Math.max(1e-4, (X ** 3 + Y ** 3) ** (1 / 3)); const um = Math.min(u, 1.5);
      const dm = -DOME * 2.2 * um ** 1.2;
      let sxs = rim * gx + (dm * X * X * sx) / (hw * u * u); let sys = rim * gy + (dm * Y * Y * sy) / (hh * u * u);
      const rx = x - hx; const ry = y - hy; const rr = Math.hypot(rx, ry); let a = clamp(d * sc + 0.5);
      if (rr < EYE + 0.7) {
        if (rr >= HOLE - 0.8) {
          const t = clamp((rr - HOLE) / (EYE - HOLE)); ring[k] = t;
          const g = (Math.cos(Math.PI * t) * 1.5 * Math.PI) / (EYE - HOLE); sxs = (rx / (rr || 1)) * g; sys = (ry / (rr || 1)) * g;
        }
        a *= smooth(HOLE - 0.55 / sc, HOLE + 0.55 / sc, rr);
      }
      const len = Math.hypot(sxs, sys, 1); nx[k] = -sxs / len; ny[k] = -sys / len; nz[k] = 1 / len; dd[k] = d; alpha[k] = a;
    }
  }
  return { w, h, sc, pw, ph, pad, rows, nx, ny, nz, dd, alpha, ring, hx, hy, slideK: (hh * hh) / (2.64 * DOME) };
}

const IRON = [0.1, 0.07, 0.054];
const STEEL = [0.42, 0.45, 0.47];
/** Paints one chip into its canvas. bite is the small place where the enamel has chipped off the iron. */
function paintChip(canvas, S, rgb, bite, seed, lamp) {
  const { pw, ph, pad, nx, ny, nz, dd, alpha, ring, sc } = S;
  canvas.width = pw; canvas.height = ph;
  const pen = canvas.getContext('2d'); const img = pen.createImageData(pw, ph); const out = img.data;
  const alb = rgb.map(toLin); const edgeCol = alb.map((c) => c * 0.1 + 0.006);
  const ph1 = seed * 1.7; const ph2 = seed * 2.9;
  for (let j = 0; j < ph; j++) {
    const y = (j + 0.5) / sc;
    for (let i = 0; i < pw; i++) {
      const k = (j + pad) * pw + i; const a = alpha[k];
      if (a <= 0.002) continue;
      const o = (j * pw + i) * 4; const x = (i + 0.5) / sc;
      let X = nx[k]; let Y = ny[k]; const Z = nz[k]; let dist = dd[k]; let col;
      const isRing = ring[k] >= 0;
      let bd = 1e9; let bu = 0; let bv = 0;
      if (!isRing && Math.abs(x - bite.x) < bite.reach && Math.abs(y - bite.y) < bite.reach) {
        for (const p of bite.parts) { const dx = x - p[0]; const dy = y - p[1]; const q = Math.hypot(dx, dy) - p[2]; if (q < bd) { bd = q; bu = dx; bv = dy; } }
      }
      const rn = hash(i * 7919 + j * 104729 + seed);
      if (bd < 0) {
        const bl = Math.hypot(bu, bv) || 1; const ax = clamp(0.5 - 0.3 * ((bu * LAMP[0] + bv * LAMP[1]) / bl));
        const iron = 0.8 + 0.45 * rn;
        col = IRON.map((c, n) => c * iron * (0.75 + 0.6 * ax) * lamp + (n === 0 ? 0.006 * rn * rn : 0));
      } else {
        if (bd < 4.5) { const bl = Math.hypot(bu, bv) || 1; const g = 0.95 * (1 - bd / 4.5) ** 2; X += (bu / bl) * g; Y += (bv / bl) * g; const nl = Math.hypot(X, Y, Z); X /= nl; Y /= nl; dist = Math.min(dist, bd); }
        const Zn = Z; let ndl = X * LAMP[0] + Y * LAMP[1] + Zn * LAMP[2]; if (ndl < 0) ndl = 0;
        const hdn = Math.max(0, X * HALF[0] + Y * HALF[1] + Zn * HALF[2]);
        const h2 = hdn * hdn; const h4 = h2 * h2; const h8 = h4 * h4; const h16 = h8 * h8;
        if (isRing) {
          const t = ring[k]; const f = 0.3 + 0.95 * ndl;
          const dark = t < 0.12 ? 0.35 + 0.65 * (t / 0.12) : t > 0.86 ? 0.5 + 0.5 * ((1 - t) / 0.14) : 1;
          const sh = (0.5 * h16 + 0.09 * h4) * dark;
          col = STEEL.map((c) => c * f * lamp * dark + sh);
        } else {
          const mott = 1 + 0.03 * Math.sin(x * 0.07 + ph1) * Math.sin(y * 0.052 + ph2) + 0.016 * (rn - 0.5);
          const ao = 0.64 + 0.36 * smooth(0, 4.5, dist);
          const dif = (0.3 + 0.98 * ndl) * lamp * ao * mott;
          const spec = 0.085 * h16 * h4 + 0.02 * h4;
          const sky = 0.04 + 0.075 * smooth(-0.5, 0.7, -2 * Zn * Y);       // a faint room mirrored in the glass
          const rim = 1 - smooth(0.15, 1.9, dist);                          // the dark edge where enamel thins over the iron
          col = alb.map((c, n) => mixv(c * dif + spec + sky, edgeCol[n] * lamp + 0.015, rim * 0.93));
          if (bd >= 0 && bd < 1.3) {                                        // the cut edge of the glaze, pale where the lamp reaches it
            const bl = Math.hypot(bu, bv) || 1; const lit = Math.max(0, -(bu * LAMP[0] + bv * LAMP[1]) / bl); const t = (1 - bd / 1.3) * (0.2 + 0.8 * lit);
            col = col.map((c, n) => mixv(c, 0.5 + 0.4 * alb[n], t * 0.85));
          }
        }
      }
      out[o] = out8(col[0]); out[o + 1] = out8(col[1]); out[o + 2] = out8(col[2]); out[o + 3] = a * 255;
    }
  }
  pen.putImageData(img, 0, 0);
  // small flaws a glaze has: pin bubbles, and a hairline running out of the chipped place
  for (let n = 0; n < 3; n++) {
    const bx = (0.2 + 0.6 * hash(seed + n * 3)) * S.w; const by = (0.36 + 0.5 * hash(seed + n * 3 + 1)) * S.h; const br = (0.45 + 0.5 * hash(seed + n * 3 + 2)) * sc;
    pen.lineWidth = 0.6 * sc; pen.strokeStyle = 'rgba(255,255,255,.26)'; pen.beginPath(); pen.arc(bx * sc, by * sc, br, 0, TAU); pen.stroke();
    pen.fillStyle = 'rgba(0,0,0,.15)'; pen.beginPath(); pen.arc(bx * sc + 0.3 * sc, by * sc + 0.35 * sc, br * 0.6, 0, TAU); pen.fill();
  }
  const run = 9 + 6 * hash(seed + 40); const ang = Math.atan2(S.h / 2 - bite.y, S.w / 2 - bite.x) + (hash(seed + 41) - 0.5) * 0.8;
  const x0 = bite.x * sc; const y0 = bite.y * sc; const dx = Math.cos(ang) * run * sc; const dy = Math.sin(ang) * run * sc;
  pen.lineCap = 'round'; pen.strokeStyle = 'rgba(12,7,5,.5)'; pen.lineWidth = 0.55 * sc; pen.beginPath(); pen.moveTo(x0, y0); pen.lineTo(x0 + dx, y0 + dy); pen.stroke();
  pen.strokeStyle = 'rgba(255,255,255,.2)'; pen.lineWidth = 0.4 * sc; pen.beginPath(); pen.moveTo(x0 + 0.5 * sc, y0 + 0.6 * sc); pen.lineTo(x0 + 0.5 * sc + dx * 0.9, y0 + 0.6 * sc + dy * 0.9); pen.stroke();
}

/** The one sharp window the chip mirrors: found where the dome turns the lamp's window back at the eye. */
function paintGloss(canvas, S) {
  const { pw, rows, nx, ny, nz } = S;
  canvas.width = pw; canvas.height = rows;
  const pen = canvas.getContext('2d'); const img = pen.createImageData(pw, rows); const d = img.data;
  const N = pw * rows; const rx = new Float32Array(N); const ry = new Float32Array(N);
  for (let k = 0; k < N; k++) { rx[k] = 2 * nz[k] * nx[k]; ry[k] = 2 * nz[k] * ny[k]; }
  const WX = -0.27; const WY = -0.36; const HX = 0.15; const HY = 0.11; const BAR = 0.02; const BAR2 = 0.018;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < pw; i++) {
      const k = j * pw + i; const x = rx[k]; const y = ry[k];
      const x1 = i + 1 < pw ? rx[k + 1] : x; const x2 = j + 1 < rows ? rx[k + pw] : x; const y1 = i + 1 < pw ? ry[k + 1] : y; const y2 = j + 1 < rows ? ry[k + pw] : y;
      const edge = Math.max(Math.abs(x1 - x) + Math.abs(x2 - x), Math.abs(y1 - y) + Math.abs(y2 - y), 0.004) * 0.7;
      const dx = Math.abs(x - WX); const dy = Math.abs(y - WY);
      const pane = clamp(0.5 - Math.max(dx - HX, dy - HY) / edge) * (1 - Math.max(clamp(0.5 + (BAR - dx) / edge), clamp(0.5 + (BAR2 - dy) / edge)));
      const glow = clamp(1 - Math.max(dx - HX, dy - HY) / 0.4);
      const a = clamp(0.95 * pane + 0.13 * glow * glow);
      const o = k * 4; d[o] = 255; d[o + 1] = 252; d[o + 2] = 246; d[o + 3] = a * 255;
    }
  }
  pen.putImageData(img, 0, 0);
}
