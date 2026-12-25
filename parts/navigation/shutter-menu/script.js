const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };

// One lamp, high on the upper left, towards the viewer. x right, y down, z out of the screen.
const LAMP = unit([-0.52, -0.6, 0.62]);
const HALF = unit([LAMP[0], LAMP[1], LAMP[2] + 1]);
const FLAT = LAMP[2];

// ---- noise: a table of random numbers read with smooth interpolation; deterministic, so the same shutter is baked every time --------------------
const NS = 512;
const TAB = new Float32Array(NS * NS);
{ let a = 0x2f6e2b1; for (let i = 0; i < TAB.length; i++) { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; TAB[i] = ((t ^ (t >>> 14)) >>> 0) / 4294967296; } }
function vn(x, y) {
  const xi = Math.floor(x); const yi = Math.floor(y); const fx = x - xi; const fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx); const sy = fy * fy * (3 - 2 * fy);
  const x0 = xi & 511; const x1 = (xi + 1) & 511; const y0 = (yi & 511) * NS; const y1 = ((yi + 1) & 511) * NS;
  const a = TAB[y0 + x0]; const b = TAB[y0 + x1]; const c = TAB[y1 + x0]; const d = TAB[y1 + x1];
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Crystals of zinc: the nearest of four jittered centres. Results in VH1..3 (per crystal) and VE (distance to the border).
let VH1 = 0; let VH2 = 0; let VH3 = 0; let VE = 0;
function vor(x, y, seed) {
  const px = x - 0.5; const py = y - 0.5; const bx = Math.floor(px); const by = Math.floor(py);
  let d1 = 9; let d2 = 9; let ix = 0; let iy = 0;
  for (let j = 0; j < 2; j++) {
    for (let i = 0; i < 2; i++) {
      const cx = bx + i; const cy = by + j;
      const fx = cx + 0.5 + (hash(cx + seed * 7, cy * 3 + 1) - 0.5) * 0.7; const fy = cy + 0.5 + (hash(cx * 5 + 9, cy + seed * 11) - 0.5) * 0.7;
      const dx = x - fx; const dy = y - fy; const d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; ix = cx; iy = cy; } else if (d < d2) d2 = d;
    }
  }
  VE = Math.sqrt(d2) - Math.sqrt(d1);
  VH1 = hash(ix * 31 + seed, iy * 17 + 2); VH2 = hash(ix * 57 + 1, iy * 29 + seed * 3); VH3 = hash(ix * 11 + seed * 5, iy * 47 + 3);
}

// Light on a small piece of surface whose normal leans (nx, ny) from straight out of the screen. Results: diffuse, sky reflection, sharp and broad highlight.
let LD = 0; let LE = 0; let LS = 0; let LS2 = 0;
function lightN(nx, ny) {
  const il = 1 / Math.sqrt(nx * nx + ny * ny + 1); const X = nx * il; const Y = ny * il; const Z = il;
  LD = Math.max(0, X * LAMP[0] + Y * LAMP[1] + Z * LAMP[2]);
  const dh = Math.max(0, X * HALF[0] + Y * HALF[1] + Z * HALF[2]);
  const s2 = dh * dh; const s4 = s2 * s2; const s8 = s4 * s4; const s16 = s8 * s8; const s32 = s16 * s16; const s64 = s32 * s32;
  LS = s64 * s8; LS2 = s8 * dh;
  LE = smooth(-0.45, 0.55, -2 * Z * Y);
}
/** Normal of a ball or a cylinder from where the pixel sits across it (-1 to 1): returns the tilt. */
const tiltOf = (p) => { const z = Math.sqrt(Math.max(0.0064, 1 - p * p)); return p / z; };

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w); c.height = Math.max(1, h); return c; };
const sched = { until: 0 };
const spend = () => performance.now() > sched.until;
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
probe.canvas.width = 1; probe.canvas.height = 1;
function rgbOf(text, fallback) {
  try { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = String(text).trim() || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return fallback; }
}
const f255 = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

const ZINC = [158, 166, 176];
const SKY = [238, 244, 252];
const GROUND = [72, 64, 56];
const BLACK = [20, 18, 16];

// =====================================================================================================================================
//  Baking. Everything that does not move is lit once, pixel by pixel, into a picture. Each baker is a generator that gives the
//  main thread back every few milliseconds, so the page stays alive while the steel is being made.
// =====================================================================================================================================

/** The curtain: every slat is its own piece of zinc with its own crystals, lit from the top left. One tall sheet, a slat after another.
 *  Nothing the visitor can set is baked in: the dust, the sprayed name and the colours are laid over it afterwards, so those controls answer at once. */
function* bakeSheet(g, tex) {
  const rs = Math.max(8, Math.round(g.pitch * tex)); const wpx = Math.round(g.Wc * tex); const hpx = rs * g.N; const npx = wpx * hpx;
  const zcv = mk(wpx, hpx); const zx = zcv.getContext('2d'); const zimg = zx.createImageData(wpx, hpx); const d = zimg.data;
  const dcv = mk(wpx, hpx); const dx = dcv.getContext('2d'); const dimg = dx.createImageData(wpx, hpx); const dd8 = dimg.data;
  const shade = new Uint8ClampedArray(npx * 4); const wear = new Uint8ClampedArray(npx * 2);
  const pny = new Float32Array(rs); const pao = new Float32Array(rs); const pgr = new Float32Array(rs);
  for (let r = 0; r < rs; r++) {
    const t = (r + 0.5) / rs; let ny = 0; let ao = 1; let gr = 0;
    if (t < 0.3) { ny = -1.5 * Math.cos(Math.PI * (t / 0.3)); ao = 1; }
    else if (t < 0.62) { ny = 0.07 * Math.sin(((t - 0.3) / 0.32) * Math.PI); ao = 1 - 0.1 * smooth(0.3, 0.45, t) * (1 - smooth(0.45, 0.62, t)); }
    else if (t < 0.86) { const s = (t - 0.62) / 0.24; ny = 1.25 * Math.sin(2 * Math.PI * s); ao = 1 - 0.42 * smooth(0.15, 1, s); gr = 0.35 * smooth(0.4, 1, s); }
    else { ao = mix(0.6, 0.26, smooth(0.86, 0.94, t)) + 0.22 * smooth(0.96, 1, t); ny = -0.5 * smooth(0.9, 1, t); gr = 1; }
    pny[r] = ny; pao[r] = ao; pgr[r] = gr;
  }
  const dents = [];
  for (let i = 0; i < 5; i++) dents.push({ x: hash(i, 3) * g.Wc, y: (g.E + g.vis * (0.3 + 0.7 * hash(i, 8))) * g.pitch, r: 14 + 14 * hash(i, 5), a: (hash(i, 6) - 0.5) * 2 });
  const hx = g.handleX; const k = g.k; const Wc = g.Wc; const visH = g.vis * g.pitch;
  const flatPaint = 0.2 + 0.74 * FLAT;
  for (let y = 0; y < hpx; y++) {
    const j = (y / rs) | 0; const r = y - j * rs; const t = (r + 0.5) / rs;
    const ny0 = pny[r]; const ao0 = pao[r]; const gro = pgr[r]; const yc = y / tex; const yl = (r + 0.5) / tex + j * 53.7;
    const hh = clamp((j - g.E + 0.5) / g.vis); const upf = clamp(-ny0, 0, 1);
    const splash = Math.pow(smooth(0.3, 1, hh), 1.2); const above = g.N - 1 - j + t;
    const yv = (yc - g.E * g.pitch) / visH;
    for (let x = 0; x < wpx; x++) {
      const xc = x / tex;
      vor(xc / 24, yl / 15, j);
      const edge = 1 - smooth(0, 0.1, VE);
      const fine = vn(xc * 1.9, yc * 1.9) - 0.5; const brush = vn(xc * 0.03 + j * 3.1, yl * 1.5) - 0.5; const blot = vn(xc / 60 + j * 1.7, yl / 22) - 0.5;
      const fern = Math.sin(xc * 0.55 + (VH1 - 0.5) * 5 * yl * 0.18 + VH2 * 6.28) * 0.025 * smooth(0.05, 0.4, VE);
      let nx = (VH1 - 0.5) * 0.24 + blot * 0.1 + fine * 0.05 + fern;
      let ny = ny0 + (VH2 - 0.5) * 0.06 + blot * 0.05 + brush * 0.07 + fine * 0.04;
      for (let q = 0; q < dents.length; q++) {
        const dn = dents[q]; const dy = yc - dn.y; if (dy > dn.r * 2.6 || dy < -dn.r * 2.6) continue;
        const dxx = xc - dn.x; const rr = (dxx * dxx + dy * dy) / (dn.r * dn.r); if (rr > 6) continue;
        const e = dn.a * Math.exp(-rr) * 0.5; nx += (-e * dxx / dn.r) * 1.1; ny += (-e * dy / dn.r) * 1.1;
      }
      lightN(nx, ny);
      const alb = 0.97 + 0.07 * VH3 - 0.08 * edge + 0.05 * brush;
      const xf = xc / Wc; const pool = Math.exp(-Math.pow((xf - 0.06) / 0.9, 2) - Math.pow((yv - 0.02) / 1.05, 2));
      const fall = 0.44 + 0.74 * pool;
      const ao = ao0;
      const dif = (0.22 + 0.7 * LD) * alb; const spk = LS * 210 + LS2 * 50; const F = 0.38;
      const tR = 0.94 + 0.12 * pool; const tG = 0.98 + 0.05 * pool; const tB = 1.07 - 0.15 * pool;
      const R = (ZINC[0] * 1.06 * dif + (GROUND[0] + (SKY[0] - GROUND[0]) * LE) * F + spk) * ao * fall * tR;
      const G = (ZINC[1] * 1.06 * dif + (GROUND[1] + (SKY[1] - GROUND[1]) * LE) * F + spk) * ao * fall * tG;
      const B = (ZINC[2] * 1.06 * dif + (GROUND[2] + (SKY[2] - GROUND[2]) * LE) * F + spk) * ao * fall * tB;
      const i = y * wpx + x; const o = i * 4;
      d[o] = f255(R); d[o + 1] = f255(G); d[o + 2] = f255(B); d[o + 3] = 255;
      // what paint would look like here: the same light, as a multiplier, plus the sharp highlight
      const pm = (0.2 + 0.74 * LD) / flatPaint * 1.16 * ao * fall;
      shade[o] = pm * tR * 127.5; shade[o + 1] = pm * tG * 127.5; shade[o + 2] = pm * tB * 127.5; shade[o + 3] = LS * 50 * ao * fall;
      wear[i * 2] = smooth(0.6, 0.78, vn(xc * 0.9, yl * 0.9) * 0.55 + vn(xc * 0.1, yc * 0.1) * 0.45) * 0.8 * 255;
      wear[i * 2 + 1] = smooth(0.5, 0.7, vn(xc * 2.3, yc * 2.3)) * 255;
      // road dust at full strength: the slider only decides how much of this is laid over
      const hex = (xc - hx) / (118 * k); const hand = 1 - 0.92 * Math.exp(-(hex * hex) - (above * above) / 9);
      let a = (0.09 + 0.5 * upf + 0.62 * gro + 0.6 * splash) * (0.45 + 1.25 * vn(xc * 0.8 + 3, yc * 0.8)) * (0.55 + 0.9 * vn(xc * 0.018 + j, yc * 0.05));
      a += 0.3 * smooth(0.58, 0.86, vn(xc * 0.3 + 9, yc * 0.011)) * (1 - 0.35 * hh);
      a = clamp(a * hand, 0, 0.88);
      const dd = (0.3 + 0.7 * Math.min(1, LD / FLAT)) * Math.sqrt(ao) * (0.55 + 0.45 * fall);
      dd8[o] = f255(124 * dd); dd8[o + 1] = f255(116 * dd); dd8[o + 2] = f255(104 * dd); dd8[o + 3] = Math.round(a * 255);
    }
    if (spend()) yield;
  }
  zx.putImageData(zimg, 0, 0); dx.putImageData(dimg, 0, 0);
  const out = mk(wpx, hpx);
  return { zcv, dcv, out, rs, wpx, hpx, shade, wear };
}

/** The name fills the shutter the way a sign painter does it: as tall as the slats allow, pulled wide, and what is left becomes air between the letters. In CSS px. */
function fitWord(g, text) {
  const m = mk(8, 8).getContext('2d'); m.font = '900 100px "Big Shoulders Stencil", sans-serif';
  const box = m.measureText(text); const w100 = Math.max(1, box.width); const room = g.Wc * 0.88; const chars = [...text];
  const size = clamp(Math.min((g.vis * g.pitch * 0.72) / 0.7, (room / w100) * 100), 20, 900); const own = (w100 / 100) * size;
  const sx = clamp(room / own, 1, 1.9); const air = chars.length > 1 ? clamp((room - own * sx) / (chars.length - 1) / sx, 0, size * 0.2) : 0;
  const wide = (own + air * (chars.length - 1)) * sx;
  const up = (box.fontBoundingBoxAscent ?? 97) / 100; const down = (box.fontBoundingBoxDescent ?? 24) / 100;
  const base = (g.E + g.vis * 0.5) * g.pitch + size * 0.35;
  return { size, sx, air, wide, x0: (g.Wc - wide) / 2, base, letters: chars.map((c) => [c, (m.measureText(c).width / 100) * size]), top: g.slotY + g.vis * (g.pitch + g.slack) * 0.5 + size * 0.35 - (size * (1 + up - down)) / 2 };
}

/** The name sprayed through a stencil, with its overspray, lit by the same light as the slats under it. Only the box around the word is made. */
function makeWord(Z, g, tex, word, pc) {
  const text = String(word || '').trim().toUpperCase(); if (!text) return null;
  const fam = '"Big Shoulders Stencil", sans-serif';
  const F = fitWord(g, text); const size = F.size * tex; const x0 = F.x0 * tex; const base = F.base * tex;
  const pad = Math.ceil(16 * tex);
  const bx = Math.max(0, Math.floor(x0 - pad)); const by = Math.max(0, Math.floor(base - size * 0.95 - pad));
  const bw = Math.min(Z.wpx - bx, Math.ceil(F.wide * tex + size * 0.1 + pad * 2)); const bh = Math.min(Z.hpx - by, Math.ceil(size * 1.3 + pad * 2));
  if (bw < 4 || bh < 4) return null;
  const mc = mk(bw, bh); const m2 = mc.getContext('2d', { willReadFrequently: true }); const hc = mk(bw, bh); const h2 = hc.getContext('2d', { willReadFrequently: true });
  const spray = (q) => { let x = 0; q.setTransform(F.sx, 0, 0, 1, x0 - bx, base - by); for (const [ch, w] of F.letters) { q.fillText(ch, x * tex, 0); x += w + F.air; } q.setTransform(1, 0, 0, 1, 0, 0); };
  for (const q of [m2, h2]) { q.font = `900 ${size}px ${fam}`; q.textBaseline = 'alphabetic'; q.fillStyle = '#fff'; }
  spray(m2);
  h2.filter = `blur(${Math.max(1, 5 * tex)}px)`; spray(h2);
  const ca = m2.getImageData(0, 0, bw, bh).data; const ha = h2.getImageData(0, 0, bw, bh).data;
  const cv = mk(bw, bh); const cx = cv.getContext('2d'); const img = cx.createImageData(bw, bh); const od = img.data;
  const { shade, wear, wpx } = Z;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const o4 = (y * bw + x) * 4; const a = ca[o4 + 3] / 255; const ha1 = ha[o4 + 3] / 255; if (a <= 0 && ha1 <= 0.02) continue;
      const zi = (y + by) * wpx + (x + bx);
      const cover = clamp(a * (1 - wear[zi * 2] / 255) + ha1 * 0.5 * (wear[zi * 2 + 1] / 255), 0, 1) * 0.96; if (cover <= 0.004) continue;
      const s4 = zi * 4; const sp = shade[s4 + 3];
      od[o4] = f255(pc[0] * (shade[s4] / 127.5) + sp); od[o4 + 1] = f255(pc[1] * (shade[s4 + 1] / 127.5) + sp); od[o4 + 2] = f255(pc[2] * (shade[s4 + 2] / 127.5) + sp); od[o4 + 3] = Math.round(cover * 255);
    }
  }
  cx.putImageData(img, 0, 0);
  return { cv, x: bx, y: by };
}

/** Zinc, then dust at the strength asked for, then the word. */
function composeSheet(Z, dust, word) {
  const c = Z.out.getContext('2d');
  c.globalCompositeOperation = 'copy'; c.globalAlpha = 1; c.drawImage(Z.zcv, 0, 0);
  c.globalCompositeOperation = 'source-over';
  if (dust > 0) { c.globalAlpha = dust; c.drawImage(Z.dcv, 0, 0); c.globalAlpha = 1; }
  if (word) c.drawImage(word.cv, word.x, word.y);
}

/** The bottom rail: hazard paint on a steel section, worn where hands pull, and the bar handle standing off it. */
function* bakeRail(g, tex, c) {
  const rh = Math.round(g.railH * tex); const wpx = Math.round(g.Wc * tex); const k = g.k;
  const cv = mk(wpx, rh); const cx = cv.getContext('2d'); const img = cx.createImageData(wpx, rh); const d = img.data;
  const hz = c.hazard; const D0 = c.dust; const hx = g.handleX; const cyFace = g.railH * 0.5;
  const P = g.railH * 0.9; const soft = 1 / tex / P;
  const flatPaint = 0.2 + 0.74 * FLAT;
  for (let y = 0; y < rh; y++) {
    const t = (y + 0.5) / rh; const yc = y / tex; let ny = 0; let ao = 1; let face = false;
    if (t < 0.11) { ny = -1.5 * Math.pow(1 - t / 0.11, 1.2); }
    else if (t > 0.89) { const s = (t - 0.89) / 0.11; ny = 1.6 * Math.pow(s, 1.1); ao = 1 - 0.6 * s; }
    else { face = true; ny = 0.02; }
    const edgeF = face ? (1 - 0.35 * (1 - smooth(0.11, 0.14, t))) * (1 - 0.35 * (1 - smooth(0.89, 0.86, t))) : 1;
    for (let x = 0; x < wpx; x++) {
      const xc = x / tex;
      const qq = (((xc + yc) / P) % 1 + 1) % 1;
      const yel = smooth(0, soft, qq) * (1 - smooth(0.5, 0.5 + soft, qq));
      const hex = (xc - hx) / (130 * k); const hand = Math.exp(-(hex * hex) - Math.pow((yc - cyFace) / (26 * k), 2));
      const chipField = vn(xc * 0.2, yc * 0.24 + 3) * 0.62 + vn(xc * 1.7, yc * 1.7) * 0.38;
      const edgeBias = 0.05 * (1 - smooth(0, 70 * k, Math.min(xc, g.Wc - xc)));
      const chip = face ? smooth(0.72 - 0.14 * hand - edgeBias, 0.755 - 0.14 * hand - edgeBias, chipField) : 1;
      const fine = vn(xc * 2.1, yc * 2.1) - 0.5;
      let R; let G; let B;
      if (chip > 0.5) {
        // bare zinc: the section's lips, and wherever the paint has worn through
        vor(xc / 40, yc / 22 + 4, 3);
        lightN((VH1 - 0.5) * 0.3 + fine * 0.08, ny + (VH2 - 0.5) * 0.12 + fine * 0.06);
        const m = (0.2 + 0.66 * LD) * (0.93 + 0.14 * VH3);
        R = (ZINC[0] * m + (GROUND[0] + (SKY[0] - GROUND[0]) * LE) * 0.36 + LS * 205 + LS2 * 46) * ao;
        G = (ZINC[1] * m + (GROUND[1] + (SKY[1] - GROUND[1]) * LE) * 0.36 + LS * 205 + LS2 * 46) * ao;
        B = (ZINC[2] * m + (GROUND[2] + (SKY[2] - GROUND[2]) * LE) * 0.36 + LS * 205 + LS2 * 46) * ao;
      } else {
        // paint: a little orange peel, a thin raised edge where yellow meets black
        lightN(fine * 0.09, ny + fine * 0.05);
        const base = yel > 0.5 ? hz : BLACK;
        const edgeD = Math.min(qq, Math.abs(qq - 0.5), 1 - qq) * P * tex;
        const lip = 1 + (edgeD < 1.1 ? 0.12 * (1 - edgeD / 1.1) * (yel > 0.5 ? 1 : -1) : 0);
        const m = (0.2 + 0.74 * LD) / flatPaint * (0.96 + 0.08 * vn(xc * 0.05, yc * 0.05));
        const sp = (LS * 120 + LS2 * 60) * (yel > 0.5 ? 1 : 0.55);
        R = (base[0] * m * lip + (GROUND[0] + (SKY[0] - GROUND[0]) * LE) * 0.07 + sp) * ao * edgeF;
        G = (base[1] * m * lip + (GROUND[1] + (SKY[1] - GROUND[1]) * LE) * 0.07 + sp) * ao * edgeF;
        B = (base[2] * m * lip + (GROUND[2] + (SKY[2] - GROUND[2]) * LE) * 0.07 + sp) * ao * edgeF;
      }
      if (D0 > 0) {
        const upf = clamp(-ny, 0, 1); const gro = t > 0.86 ? 0.5 : 0;
        let a = D0 * (0.14 + 0.55 * upf + 0.4 * gro + 0.2) * (0.4 + 1.3 * vn(xc * 0.8 + 3, yc * 0.8 + 40)) * (0.6 + 0.8 * vn(xc * 0.02, yc * 0.07));
        a *= 1 - 0.85 * hand; a = clamp(a, 0, 0.85);
        const dd = (0.28 + 0.72 * Math.min(1, LD / FLAT)) * Math.sqrt(ao);
        R = mix(R, 134 * dd, a); G = mix(G, 118 * dd, a); B = mix(B, 96 * dd, a);
      }
      const o = (y * wpx + x) * 4; d[o] = f255(R); d[o + 1] = f255(G); d[o + 2] = f255(B); d[o + 3] = 255;
    }
    if (spend()) yield;
  }
  cx.putImageData(img, 0, 0);
  // the bar handle: two flanges bolted to the rail, a steel bar standing off in front of them
  const hl = 70 * k; const rb = 7.2 * k; const rr = 13 * k; const mx = 16 * k;
  const bw = Math.round((hl * 2 + rr * 2 + mx * 2) * tex); const bh = Math.round((rr * 2 + mx * 2) * tex);
  const sp = mk(bw, bh); const sx = sp.getContext('2d'); const si = sx.createImageData(bw, bh); const sd = si.data;
  const cxm = bw / 2; const cym = bh / 2; const L = hl * tex; const RB = rb * tex; const RR = rr * tex;
  const STEEL = [196, 202, 210]; const col = [0, 0, 0];
  const shade = (nx, ny, base, f, sharp) => {
    lightN(nx, ny); const m = 0.18 + 0.74 * LD; const env = GROUND[0] + (SKY[0] - GROUND[0]) * LE;
    col[0] = base[0] * m + env * f + LS * sharp; col[1] = base[1] * m + (GROUND[1] + (SKY[1] - GROUND[1]) * LE) * f + LS * sharp; col[2] = base[2] * m + (GROUND[2] + (SKY[2] - GROUND[2]) * LE) * f + LS * sharp;
  };
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const px = x + 0.5 - cxm; const py = y + 0.5 - cym;
      let cov = 0; let R = 0; let G = 0; let B = 0;
      for (const s of [-1, 1]) {
        const fx = px - s * L; const rd = Math.hypot(fx, py);
        if (rd < RR + 0.5) {
          const cc = clamp(RR + 0.5 - rd, 0, 1); const uu = rd / RR; let tx = 0; let ty = 0;
          if (uu > 0.78) { const b = (uu - 0.78) / 0.22; const tl = 1.4 * Math.pow(b, 1.3); tx = (fx / rd) * tl; ty = (py / rd) * tl; }
          else if (uu < 0.36 && rd > 0) { const tl = tiltOf((uu / 0.36) * 0.8); tx = (fx / rd) * tl; ty = (py / rd) * tl; }
          shade(tx, ty, uu < 0.36 ? [150, 154, 160] : [168, 174, 182], 0.34, 190);
          const dark = uu > 0.34 && uu < 0.4 ? 0.35 : 1;
          if (cc > cov) { cov = cc; R = col[0] * dark; G = col[1] * dark; B = col[2] * dark; }
        }
      }
      const ax = clamp(px, -L, L); const dxb = px - ax; const dist = Math.hypot(dxb, py);
      if (dist < RB + 0.5) {
        const cc = clamp(RB + 0.5 - dist, 0, 1); let tx = 0; let ty = tiltOf(clamp(py / RB, -1, 1));
        if (Math.abs(px) > L && dist > 0) { const tl = tiltOf(clamp(dist / RB, 0, 1)); tx = (dxb / dist) * tl; ty = (py / dist) * tl; }
        shade(tx, ty, STEEL, 0.55, 260);
        if (cc >= cov || dist < RB - 0.5) { cov = dist < RB - 0.5 ? 1 : Math.max(cov, cc); R = col[0]; G = col[1]; B = col[2]; }
      }
      const o = (y * bw + x) * 4; sd[o] = f255(R); sd[o + 1] = f255(G); sd[o + 2] = f255(B); sd[o + 3] = Math.round(255 * cov);
    }
    if (spend()) yield;
  }
  sx.putImageData(si, 0, 0);
  cx.save(); cx.shadowColor = 'rgba(8,6,4,.6)'; cx.shadowBlur = 6.5 * tex * k; cx.shadowOffsetX = 3 * tex * k; cx.shadowOffsetY = 6.5 * tex * k;
  cx.drawImage(sp, Math.round(hx * tex - bw / 2), Math.round(cyFace * tex - bh / 2)); cx.restore();
  return { cv, rh };
}

/** Wall in the opening, the two guide channels, the throat, and the pavement. Also a second sheet laid over the painted links, so the plaster's pits show through the paint. */
function* bakeWall(g, tex, c) {
  const Wp = Math.round(g.W * tex); const Hp = Math.round(g.H * tex); const k = g.k;
  const d = new Uint8ClampedArray(Wp * Hp * 4);
  const ox = Math.ceil(g.railW * tex); const oy = Math.ceil(g.slotY * tex); const Pw = Math.floor((g.W - g.railW) * tex) - ox + 1; const Ph = Math.ceil(g.floorY * tex) - oy;
  const kk = new Uint8ClampedArray(Pw * Ph); const pk = new Uint8ClampedArray(Pw * Ph); const pa = new Uint8ClampedArray(Pw * Ph);
  const steel = c.hood; const D0 = c.dust;
  const boltPitch = 118 * k; const bolt0 = g.slotY + 46 * k; const brad = 5.4 * k;
  const flatPlaster = 0.2 + 0.8 * FLAT; const flatPaint = 0.2 + 0.74 * FLAT;
  for (let y = 0; y < Hp; y++) {
    const yc = y / tex;
    for (let x = 0; x < Wp; x++) {
      const xc = x / tex; const o = (y * Wp + x) * 4;
      let R; let G; let B; let po = -1;
      if (yc >= g.floorY) {
        // pavement: poured concrete with aggregate, a worn kerb edge and a painted line
        const sy = yc - g.floorY; const n1 = vn(xc * 1.3 + 0.3, yc * 1.3); const n2 = vn(xc * 1.3 - 0.3, yc * 1.3); const n3 = vn(xc * 1.3, yc * 1.3 + 0.3); const n4 = vn(xc * 1.3, yc * 1.3 - 0.3);
        let nx = (n2 - n1) * 1.8; let ny = (n4 - n3) * 1.8;
        if (sy < 4 * k) ny += -1.3 * Math.pow(1 - sy / (4 * k), 1.2);
        lightN(nx, ny);
        const mott = 0.88 + 0.24 * vn(xc * 0.012, yc * 0.03 + 2) + 0.06 * vn(xc * 0.2, yc * 0.2);
        const fleck = smooth(0.78, 0.86, vn(xc * 2.6, yc * 2.6)) * 34 - smooth(0.8, 0.88, vn(xc * 3.3 + 7, yc * 3.3)) * 38;
        const m = (0.2 + 0.74 * LD) / flatPaint;
        const dirt = 1 - 0.34 * smooth(0.55, 0.8, vn(xc * 0.012 + 4, yc * 0.16));
        const shade = 1 - 0.55 * Math.exp(-sy / (11 * k));
        R = (122 * mott * m + fleck) * dirt * shade; G = (121 * mott * m + fleck) * dirt * shade; B = (118 * mott * m + fleck) * dirt * shade;
        if (sy < 4 * k) { const e = 1 - sy / (4 * k); R += LS * 80 * e; G += LS * 80 * e; B += LS * 80 * e; }
      } else if (xc < g.railW || xc > g.W - g.railW) {
        // guide channel: painted steel, rolled edges, bolts down its face
        const left = xc < g.railW; const xe = left ? xc : g.W - xc; const inward = left ? 1 : -1;
        let nx = 0; let ny = (vn(xc * 1.4, yc * 1.4) - 0.5) * 0.08; let ao = 1; const w = g.railW;
        if (xe < 3 * k) nx = -inward * 1.4 * Math.pow(1 - xe / (3 * k), 1.2);
        else if (xe > w - 7 * k) { const s = (xe - (w - 7 * k)) / (7 * k); nx = inward * 1.7 * Math.pow(s, 1.4); ao = 1 - 0.75 * smooth(0.2, 1, s); }
        nx += (vn(xc * 1.5 + 4, yc * 1.5) - 0.5) * 0.08;
        // bolts
        const bi = Math.round((yc - bolt0) / boltPitch); const by = bolt0 + bi * boltPitch; let bolt = false;
        if (bi >= 0 && by < g.floorY - 30 * k) {
          const dx = xc - (left ? w / 2 : g.W - w / 2); const dy = yc - by; const r2 = Math.hypot(dx, dy);
          if (r2 < brad) { const p = r2 / brad; const tl = tiltOf(p * 0.82); nx = r2 ? (dx / r2) * tl : 0; ny = r2 ? (dy / r2) * tl : 0; bolt = true; ao = 1; }
          else if (r2 < brad + 2.2 * k && dx + dy > 0) ao = 0.55;
        }
        lightN(nx, ny);
        const sh = 1 - 0.6 * Math.exp(-Math.max(0, yc - g.hoodH) / (16 * k));
        const streak = 0.94 + 0.12 * vn(xc * 0.4, yc * 0.012);
        const m = (0.2 + 0.74 * LD) / flatPaint;
        const base = bolt ? [150, 156, 164] : steel;
        const dirtyBottom = 1 - 0.3 * D0 * smooth(g.floorY - 150 * k, g.floorY, yc) * (0.5 + vn(xc * 0.3, yc * 0.3));
        const sp = LS * (bolt ? 230 : 90) + LS2 * (bolt ? 60 : 30);
        const fl = bolt ? 0.4 : 0.09;
        R = (base[0] * m * streak + (GROUND[0] + (SKY[0] - GROUND[0]) * LE) * fl + sp) * ao * sh * dirtyBottom;
        G = (base[1] * m * streak + (GROUND[1] + (SKY[1] - GROUND[1]) * LE) * fl + sp) * ao * sh * dirtyBottom;
        B = (base[2] * m * streak + (GROUND[2] + (SKY[2] - GROUND[2]) * LE) * fl + sp) * ao * sh * dirtyBottom;
      } else if (yc < g.slotY) {
        R = 5; G = 7; B = 12;
      } else {
        // painted plaster
        const nxp = (vn(xc * 0.7 + 0.35, yc * 0.7) - vn(xc * 0.7 - 0.35, yc * 0.7)) * 1.5; const nyp = (vn(xc * 0.7, yc * 0.7 + 0.35) - vn(xc * 0.7, yc * 0.7 - 0.35)) * 1.5;
        lightN(nxp, nyp);
        const f = (0.2 + 0.8 * LD) / flatPlaster;
        const mott = 0.95 + 0.1 * vn(xc / 230, yc / 230 + 7) + 0.03 * (vn(xc * 0.015, yc * 0.0015) - 0.5);
        const pit = Math.max(smooth(0.8, 0.9, vn(xc * 0.85 + 11, yc * 0.85 + 5)), 0.8 * smooth(0.84, 0.93, vn(xc * 2.2, yc * 2.2)));
        const sh = (1 - 0.62 * Math.exp(-(yc - g.hoodH) / (30 * k))) * (1 - 0.42 * Math.exp(-(xc - g.railW) / (15 * k))) * (1 - 0.2 * Math.exp(-(g.W - g.railW - xc) / (7 * k))) * (1 - 0.34 * Math.exp(-(g.floorY - yc) / (16 * k)));
        const pool = 1 + 0.1 * Math.exp(-(Math.pow((xc - 0.14 * g.W) / (0.6 * g.W), 2) + Math.pow((yc - g.slotY) / (0.7 * g.H), 2)));
        const gx = (xc - g.railW) / g.Wc; const gy = (yc - g.slotY) / (g.floorY - g.slotY);
        const wob = (vn(xc * 0.06, yc * 0.06) - 0.5) * 0.02;
        const inX = smooth(0.66 + wob, 0.665 + wob, gx) * (1 - smooth(0.93 + wob, 0.935 + wob, gx)); const inY = smooth(0.3 + wob, 0.305 + wob, gy) * (1 - smooth(0.68 + wob, 0.685 + wob, gy));
        const ghost = inX * inY; const holeD = Math.min(Math.hypot(gx - 0.675, gy - 0.325), Math.hypot(gx - 0.92, gy - 0.325), Math.hypot(gx - 0.675, gy - 0.66), Math.hypot(gx - 0.92, gy - 0.66)) * g.Wc;
        const hole = 1 - smooth(2.4 * k, 3.6 * k, holeD); const drip = ghost * smooth(0.55, 0.8, vn(xc * 0.5, yc * 0.02)) * 0.05 * smooth(0.4, 1, gy);
        const k0 = f * mott * (1 - 0.28 * pit) * sh * pool * (1 + 0.075 * ghost - drip) * (1 - 0.5 * hole);
        po = (y - oy) * Pw + (x - ox);
        R = 0; G = 0; B = 0;
        const mt = 0.09 * smooth(0.45, 0.75, vn(xc * 0.011 + 3, yc * 0.011 + 9));
        if (po >= 0 && po < kk.length && x >= ox && x - ox < Pw) {
          kk[po] = k0 * 127.5; pa[po] = clamp(pit * 0.93 + mt, 0, 1) * 255; pk[po] = (1 - 0.28) * f * sh * mott * pool * 0.98 * 255;
        }
      }
      if (po >= 0) { d[o + 3] = 0; } else { d[o] = f255(R); d[o + 1] = f255(G); d[o + 2] = f255(B); d[o + 3] = 255; }
    }
    if (spend()) yield;
  }
  // road paint on the pavement: a stencilled warning and a broken line, both worn by tyres. Kept as how much paint lies where; the colour comes later.
  const sillPx = Hp - Math.round(g.floorY * tex); const y0 = Math.round(g.floorY * tex); let sill = null;
  if (sillPx > 8) {
    const tc = mk(Wp, sillPx); const t2 = tc.getContext('2d', { willReadFrequently: true }); const size = g.sillH * 0.64 * tex;
    t2.fillStyle = '#fff'; t2.textBaseline = 'alphabetic'; t2.font = `900 ${size}px "Big Shoulders Stencil", sans-serif`;
    if ('letterSpacing' in t2) t2.letterSpacing = `${size * 0.16}px`;
    t2.fillText('KEEP CLEAR', (g.railW + 26 * k) * tex, sillPx * 0.5 + size * 0.36);
    t2.fillRect(0, sillPx - 7 * k * tex, Wp, 3.4 * k * tex);
    const td = t2.getImageData(0, 0, Wp, sillPx).data; const cover = new Uint8ClampedArray(Wp * sillPx);
    for (let y = 0; y < sillPx; y++) {
      for (let x = 0; x < Wp; x++) {
        const a = td[(y * Wp + x) * 4 + 3]; if (!a) continue;
        const xc = x / tex; const yc = (y + y0) / tex;
        const wear = smooth(0.62, 0.8, vn(xc * 0.5, yc * 0.5) * 0.55 + vn(xc * 2.1, yc * 2.1) * 0.45 + 0.1 * vn(xc * 0.05, yc * 0.3));
        cover[y * Wp + x] = (a / 255) * (1 - wear * 0.85) * (0.9 + 0.1 * vn(xc * 1.1, yc * 1.1)) * 255;
      }
    }
    sill = { cover, y0, h: sillPx };
  }
  return { Wp, Hp, d, ox, oy, Pw, Ph, kk, pk, pa, sill };
}

/** Lay the wall's colour on the baked light: plaster, the sheet of pits over the painted links, and the hazard paint of the road marking. */
function composeWall(pre, wall, hz, wallC, paintC) {
  const { Wp, Hp, ox, oy, Pw, Ph, kk, pk, pa, sill } = pre;
  const d = new Uint8ClampedArray(pre.d);
  for (let y = 0; y < Ph; y++) {
    let o = ((y + oy) * Wp + ox) * 4; const r0 = y * Pw;
    for (let x = 0; x < Pw; x++, o += 4) { const kv = kk[r0 + x] / 127.5; d[o] = f255(wall[0] * kv); d[o + 1] = f255(wall[1] * kv); d[o + 2] = f255(wall[2] * kv); d[o + 3] = 255; }
  }
  if (sill) {
    for (let y = 0; y < sill.h; y++) {
      for (let x = 0; x < Wp; x++) {
        const cv = sill.cover[y * Wp + x]; if (!cv) continue; const a = cv / 255; const o = ((y + sill.y0) * Wp + x) * 4;
        d[o] = mix(d[o], hz[0] * 0.92, a); d[o + 1] = mix(d[o + 1], hz[1] * 0.92, a); d[o + 2] = mix(d[o + 2], hz[2] * 0.92, a);
      }
    }
  }
  if (wallC.width !== Wp || wallC.height !== Hp) { wallC.width = Wp; wallC.height = Hp; }
  wallC.getContext('2d').putImageData(new ImageData(d, Wp, Hp), 0, 0);
  const pd = new Uint8ClampedArray(Pw * Ph * 4);
  for (let i = 0, o = 0; i < Pw * Ph; i++, o += 4) { const kv = pk[i] / 255; pd[o] = f255(wall[0] * kv); pd[o + 1] = f255(wall[1] * kv); pd[o + 2] = f255(wall[2] * kv); pd[o + 3] = pa[i]; }
  if (paintC.width !== Pw || paintC.height !== Ph) { paintC.width = Pw; paintC.height = Ph; }
  paintC.getContext('2d').putImageData(new ImageData(pd, Pw, Ph), 0, 0);
}

/** The box at the top: painted sheet steel with a rolled lower lip, a seam, and rivets. */
function* bakeHood(g, tex, c) {
  const Wp = Math.round(g.W * tex); const Hp = Math.round(g.hoodH * tex); const k = g.k; const D0 = c.dust; const steel = c.hood;
  const cv = mk(Wp, Hp); const cx = cv.getContext('2d'); const img = cx.createImageData(Wp, Hp); const d = img.data;
  const seamX = g.W * 0.47; const rowA = 10.5 * k; const rowB = g.hoodH - 19 * k; const pitchR = 41 * k; const rr = 3.1 * k;
  const flatPaint = 0.2 + 0.74 * FLAT; const roll = 12 * k;
  for (let y = 0; y < Hp; y++) {
    const yc = y / tex;
    for (let x = 0; x < Wp; x++) {
      const xc = x / tex; const o = (y * Wp + x) * 4;
      let nx = (vn(xc * 1.2, yc * 1.2) - 0.5) * 0.09; let ny = (vn(xc * 1.2 + 9, yc * 1.2) - 0.5) * 0.09; let ao = 1; let rivet = false; let bare = 0;
      if (yc < 6 * k) { const s = yc / (6 * k); ny += -1.5 * Math.pow(1 - s, 1.2); bare = (1 - s) * 0.2; }
      if (yc > g.hoodH - roll) { const s = (yc - (g.hoodH - roll)) / roll; ny += -1.7 * Math.cos(Math.PI * s); ao *= 1 - 0.55 * smooth(0.55, 1, s); }
      const ex = Math.min(xc, g.W - xc);
      if (ex < 11 * k) { const s = 1 - ex / (11 * k); nx += (xc < g.W / 2 ? -1 : 1) * 1.4 * Math.pow(s, 1.3); }
      const gx = (xc - seamX) / (1.3 * k);
      if (Math.abs(gx) < 1 && yc > 5 * k && yc < g.hoodH - roll) { nx += -gx * 1.2; ao *= 0.5 + 0.5 * Math.abs(gx); }
      for (let q = 0; q < 2 && !rivet; q++) {
        const ry = q ? rowB : rowA; if (Math.abs(yc - ry) > rr + 2) continue;
        const idx = Math.round((xc - 20 * k) / pitchR); if (idx < 0 || 20 * k + idx * pitchR > g.W - 20 * k) continue;
        const cxr = 20 * k + idx * pitchR; const dx = xc - cxr; const dy = yc - ry; const r2 = Math.hypot(dx, dy);
        if (r2 < rr) { const tl = tiltOf((r2 / rr) * 0.85); nx = r2 ? (dx / r2) * tl : 0; ny = r2 ? (dy / r2) * tl : 0; rivet = true; ao = 1; }
        else if (r2 < rr + 1.8 * k && dx + dy > 0) ao *= 0.6;
      }
      lightN(nx, ny);
      const m = (0.2 + 0.74 * LD) / flatPaint;
      const streak = 0.93 + 0.14 * vn(xc * 0.35 + 3, yc * 0.012);
      const base = rivet ? [172, 178, 186] : steel;
      const sp = LS * (rivet ? 230 : 120) + LS2 * (rivet ? 60 : 36);
      const fl = rivet ? 0.4 : 0.1 + bare;
      const dust = D0 * 0.5 * clamp(-ny, 0, 1) * (0.4 + vn(xc * 0.6, yc * 0.6));
      let R = (base[0] * m * streak + (GROUND[0] + (SKY[0] - GROUND[0]) * LE) * fl + sp) * ao; let G = (base[1] * m * streak + (GROUND[1] + (SKY[1] - GROUND[1]) * LE) * fl + sp) * ao; let B = (base[2] * m * streak + (GROUND[2] + (SKY[2] - GROUND[2]) * LE) * fl + sp) * ao;
      R = mix(R, 130 * (0.4 + 0.6 * LD), dust); G = mix(G, 114 * (0.4 + 0.6 * LD), dust); B = mix(B, 92 * (0.4 + 0.6 * LD), dust);
      d[o] = f255(R); d[o + 1] = f255(G); d[o + 2] = f255(B); d[o + 3] = 255;
    }
    if (spend()) yield;
  }
  cx.putImageData(img, 0, 0);
  return cv;
}

/** The push button: a steel bezel with a well, and a glossy cap in the hazard colour. */
function bakeButton(size, tex, c) {
  const n = Math.round(size * tex); const R0 = n / 2;
  const bez = mk(n, n); const bx = bez.getContext('2d'); const bi = bx.createImageData(n, n); const b = bi.data;
  const cap = mk(n, n); const cx = cap.getContext('2d'); const ci = cx.createImageData(n, n); const p = ci.data;
  const hz = [86, 95, 108]; const D0 = c.dust;
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const dx = x + 0.5 - R0; const dy = y + 0.5 - R0; const dist = Math.hypot(dx, dy); const r = dist / R0; const o = (y * n + x) * 4;
      const cxn = dist ? dx / dist : 0; const cyn = dist ? dy / dist : 0;
      // bezel
      if (r < 0.985) {
        let tl = 0; let sgn = 1; let base = [168, 174, 182]; let ao = 1; let fl = 0.34; let sh = 200;
        if (r > 0.93) { tl = 1.5 * Math.pow((r - 0.93) / 0.055, 1.3); sgn = 1; }
        else if (r > 0.8) { tl = 0; }
        else if (r > 0.74) { const s = (r - 0.74) / 0.06; tl = 1.6 * (1 - s); sgn = -1; ao = 0.7 + 0.3 * s; }
        else { base = [26, 28, 32]; fl = 0.05; sh = 20; tl = 0; ao = 0.5 + 0.5 * smooth(0.5, 0.74, r); }
        lightN(cxn * tl * sgn, cyn * tl * sgn);
        const m = 0.18 + 0.74 * LD; const dust = D0 * 0.25 * (r > 0.8 ? 1 : 0.3) * vn(dx * 0.4, dy * 0.4);
        let R = (base[0] * m + (GROUND[0] + (SKY[0] - GROUND[0]) * LE) * fl + LS * sh) * ao; let G = (base[1] * m + (GROUND[1] + (SKY[1] - GROUND[1]) * LE) * fl + LS * sh) * ao; let B = (base[2] * m + (GROUND[2] + (SKY[2] - GROUND[2]) * LE) * fl + LS * sh) * ao;
        R = mix(R, 120 * m, dust); G = mix(G, 106 * m, dust); B = mix(B, 88 * m, dust);
        const cov = 1 - smooth(R0 - 1.2, R0 + 0.2, dist);
        b[o] = f255(R); b[o + 1] = f255(G); b[o + 2] = f255(B); b[o + 3] = Math.round(255 * cov);
      }
      // cap
      const cr = r / 0.6;
      if (cr < 1.01) {
        const tl = tiltOf(Math.min(0.97, cr) * 0.9);
        lightN(cxn * tl, cyn * tl);
        const m = 0.3 + 1.0 * LD; const rim = 1 - 0.3 * smooth(0.86, 1, cr);
        const gloss = LS * 255 + LS2 * 70 + 40 * smooth(0.6, 1, cr) * LE;
        const R = (hz[0] * m + gloss * 0.9) * rim; const G = (hz[1] * m + gloss * 0.9) * rim; const B = (hz[2] * m + gloss * 0.9) * rim;
        const cov = 1 - smooth(0.6 * R0 - 1, 0.6 * R0 + 0.2, dist);
        p[o] = f255(R); p[o + 1] = f255(G); p[o + 2] = f255(B); p[o + 3] = Math.round(255 * cov);
      }
    }
  }
  bx.putImageData(bi, 0, 0); cx.putImageData(ci, 0, 0);
  return { bez, cap };
}

// =====================================================================================================================================
//  The part
// =====================================================================================================================================
const EXTRA = 3;             // spare slats always wound on the drum, so the throat is never empty
const DEFAULT_LINKS = 'Type, Colour, Materials, Layout, Motion';

export function mount(root, options = {}) {
  let o = { links: DEFAULT_LINKS, slat: 22, dust: 45, rattle: 60, ...options };
  const q = (s) => root.querySelector(`.mt-shutter-menu__${s}`);
  const wallC = q('wall'); const paintC = q('paint'); const curtC = q('curtain'); const pull = q('pull'); const hood = q('hood'); const hoodC = q('hoodpaint');
  const panel = q('open'); const actionEl = q('action'); const nav = q('nav'); const ul = q('links'); const toggle = q('toggle'); const label = q('label'); const bezC = q('bezel'); const capC = q('cap'); const nameEl = q('name');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });
  const original = { links: ul.cloneNode(true), label: label.textContent, wrap: nameEl.getAttribute('data-wrap') };
  const arrowTpl = ul.querySelector('svg').cloneNode(true);
  const cc = curtC.getContext('2d');
  const written = ['--u', '--open-h', '--period', '--hood-h', '--rail-w', '--rail-h', '--slot-y', '--floor-y', '--curtain-top', '--curtain-h', '--nav-x', '--nav-top', '--nav-bottom', '--link-size'];

  // ---- geometry, colours, the chain ------------------------------------------------------------------------------------------------
  let g = null; let col = { wall: [20, 51, 127], hazard: [242, 183, 5], hood: [23, 30, 43], paint: [236, 228, 208], word: '', dust: 0.55 };
  let sheet = null; let rail = null; let tex = 1; let dprD = 1;
  let zinc = null; let wallPre = null; let wordL = null; const zincCache = []; let railToken = 0; let railTimer = 0; let allDone = false;
  let N = 0; let bc = null; let bt = null; let u = null; let v = null; let clat = null; let uR = 0; let vR = 0; let uMin = 0; let uMax = 0; let uPin = 0;
  let isOpen = false; let mode = 'rest'; let drag = null;
  let coastDir = 1; let cG = 1100; let cC = 1.5; let soft = false; let easeFrom = 0; let easeTo = 0; let easeT = 0; let easeDur = 1; let dragU = 0; let peekTarget = 0; let vEma = 0;
  let wantOpen = false; let lastClip = ''; let hy = 0; let hv = 0; let frameId = 0; let last = 0; let seen = true; let frameNo = 0; let alive = true; let ready = false;
  const bits = []; let bakeToken = 0; let bakeTimer = 0; let resizeTimer = 0; let colKey = '';
  const rat = () => clamp(Number(o.rattle) / 100, 0, 1);

  const texOf = (gg) => { let t = Math.min(1.5, window.devicePixelRatio || 1); if (gg.W * gg.H * t * t > 3.2e6) t = Math.max(1, Math.sqrt(3.2e6 / (gg.W * gg.H))); return t; };
  const capNow = () => Math.floor((window.innerHeight - 16) / 40) * 40;
  function geometry() {
    const W = root.clientWidth; const Hc = root.clientHeight;
    const k = clamp(Math.min(Hc / 300, W / 640), 0.5, 1.45);
    const hoodH = Math.round(78 * k); const R = Math.round(26 * k); const railW = Math.round(30 * k); const sillH = Math.round(48 * k); const railH = Math.round(46 * k);
    const slotY = hoodH + R; const Ho = Hc - slotY; const Wc = W - 2 * railW;
    const nominal = clamp(Number(o.slat) || 22, 12, 40) * k * 0.8;
    const vis = Math.max(3, Math.round((Ho - railH) / (nominal * 1.08)));
    const pitch = (Ho - railH) / (vis * 1.08); const slack = pitch * 0.08;
    const top0 = hoodH - Math.round(10 * k); const bottom = Hc + Math.round(42 * k);
    // the wall behind grows over the page: as tall as its links want, no taller than the window
    const navTop = slotY + railH + Math.round(20 * k); const navPad = sillH + Math.round(18 * k); const n = Math.max(1, words().length);
    const want = clamp(Math.round(92 * k), 56, 120); const cap = capNow();
    const H = Math.max(Hc + 80, Math.min(navTop + n * want + navPad, Math.max(cap, navTop + n * 36 + navPad)));
    return { W, H, Hc, cap, k, hoodH, R, railW, sillH, railH, slotY, floorY: H - sillH, Ho, Wc, vis, pitch, slack, E: EXTRA, N: vis + EXTRA, top0, curtainH: bottom - top0, handleX: Wc * 0.64 };
  }
  function readColours() {
    const s = getComputedStyle(root);
    col = { wall: rgbOf(s.getPropertyValue('--wall'), col.wall), hazard: rgbOf(s.getPropertyValue('--hazard'), col.hazard), hood: rgbOf(s.getPropertyValue('--hood'), col.hood), paint: rgbOf(s.getPropertyValue('--name-ink'), col.paint), word: nameEl.textContent, dust: clamp(Number(o.dust) / 100, 0, 1) };
    return `${col.wall}|${col.hazard}|${col.hood}|${col.paint}|${col.word}|${col.dust}|${o.slat}`;
  }

  const pitchOf = () => g.pitch; const slackOf = () => g.slack;
  function initChain() {
    N = g.N; bc = new Float64Array(N); bt = new Float64Array(N); u = new Float64Array(N + 1); v = new Float64Array(N + 1); clat = new Float32Array(N);
    uMin = 0; uMax = g.vis * (g.pitch + g.slack); uPin = -g.E * (g.pitch + g.slack);
    if (isOpen) restOpen(); else restClosed();
  }
  function restClosed() { for (let i = 0; i < N; i++) u[i] = (i - g.E) * (g.pitch + g.slack); uR = uMax; u[N] = uR; v.fill(0); vR = 0; }
  function restOpen() { uR = uMin; u[N] = uR; for (let i = 0; i < N; i++) u[i] = uMin - (N - i) * g.pitch; v.fill(0); vR = 0; }

  // ---- layout ----------------------------------------------------------------------------------------------------------------------
  function layout() {
    if (root.clientWidth < 60 || root.clientHeight < 60) return false;
    g = geometry();
    const s = root.style; const set = (n, val) => s.setProperty(n, val);
    set('--u', `${g.k.toFixed(4)}px`); set('--open-h', `${g.H}px`); set('--period', `${(g.pitch + g.slack).toFixed(3)}px`); lastClip = ''; panel.style.clipPath = ''; set('--hood-h', `${g.hoodH}px`); set('--rail-w', `${g.railW}px`); set('--rail-h', `${g.railH}px`); set('--slot-y', `${g.slotY}px`); set('--floor-y', `${g.floorY}px`);
    set('--curtain-top', `${g.top0}px`); set('--curtain-h', `${g.curtainH}px`);
    set('--nav-x', `${g.railW + Math.round(30 * g.k)}px`); set('--nav-top', `${g.slotY + g.railH + Math.round(20 * g.k)}px`); set('--nav-bottom', `${g.sillH + Math.round(18 * g.k)}px`);
    dprD = Math.min(2, window.devicePixelRatio || 1);
    tex = texOf(g);
    curtC.width = Math.round(g.Wc * dprD); curtC.height = Math.round(g.curtainH * dprD);
    initChain();
    return true;
  }

  function fitLinks() {
    if (!g) return;
    root.setAttribute('data-measure', '');
    try { fitLinksNow(); } finally { root.removeAttribute('data-measure'); }
  }
  function fitLinksNow() {
    const items = [...ul.children]; const n = Math.max(1, items.length);
    const rowH = nav.clientHeight / n; const navW = nav.clientWidth;
    let size = rowH * 1.16; const s0 = 100;
    root.style.setProperty('--link-size', `${s0}px`);
    let widest = 1; for (const w of ul.querySelectorAll('.mt-shutter-menu__row .mt-shutter-menu__word')) widest = Math.max(widest, w.getBoundingClientRect().width);
    const fixed = 28 * g.k + 2.2 * 13 * g.k + 44 * g.k + 8;
    const byWidth = (navW - fixed) / (widest / s0 + 0.62);
    size = Math.max(14, Math.min(size, byWidth));
    root.style.setProperty('--link-size', `${size.toFixed(2)}px`);
  }
  function fitAction() {
    actionEl.style.fontSize = ''; if (!actionEl.textContent.trim()) return;
    const lim = Math.max(30, g.hoodH - 8); let size = parseFloat(getComputedStyle(actionEl).fontSize) || 16;
    while (actionEl.offsetHeight > lim && size > 10) { size -= 1; actionEl.style.fontSize = `${size}px`; }
  }
  function placeStill() { // the shutter drawn in CSS shows the name exactly where the painted one will have it
    const text = nameEl.textContent.trim().toUpperCase(); if (!text || !g) return; const F = fitWord(g, text); const s = root.style;
    s.setProperty('--name-size', `${F.size.toFixed(2)}px`); s.setProperty('--name-pull', F.sx.toFixed(4)); s.setProperty('--name-air', `${F.air.toFixed(2)}px`); s.setProperty('--name-x', `${F.x0.toFixed(2)}px`); s.setProperty('--name-y', `${F.top.toFixed(2)}px`);
  }
  function markReady() { root.setAttribute('data-ready', ''); if (wantOpen) { wantOpen = false; openIt(); } }
  function fitName() {
    if (!g) return;
    fitAction(); placeStill();
    nameEl.removeAttribute('data-wrap'); let size = 38 * g.k; const min = Math.max(11, 15 * g.k);
    nameEl.style.fontSize = `${size}px`;
    while (nameEl.scrollWidth > nameEl.clientWidth + 1 && size > min) { size -= 1; nameEl.style.fontSize = `${size}px`; }
    if (nameEl.scrollWidth > nameEl.clientWidth + 1) nameEl.setAttribute('data-wrap', '');
  }

  function words() {
    const list = String(o.links ?? '').split(',').map((w) => w.trim()).filter(Boolean).slice(0, 6);
    return list.length ? list : DEFAULT_LINKS.split(', ');
  }
  function buildLinks() {
    const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = `mt-shutter-menu__${cls}`; if (text !== undefined) e.textContent = text; return e; };
    const list = words(); const frag = document.createDocumentFragment();
    list.forEach((w, i) => {
      const li = document.createElement('li'); const a = make('a', 'link'); a.href = `#${w.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `link-${i + 1}`}`;
      const no = String(i + 1).padStart(2, '0');
      const row = make('span', 'row'); const n1 = make('i', 'no', no); n1.setAttribute('aria-hidden', 'true'); row.append(n1, make('span', 'word', w));
      const fill = make('span', 'fill'); fill.setAttribute('aria-hidden', 'true'); fill.append(make('i', 'no', no), make('span', 'word', w), arrowTpl.cloneNode(true));
      a.append(row, fill); li.append(a); frag.append(li);
    });
    ul.replaceChildren(frag);
  }

  // ---- baking, in slices ----------------------------------------------------------------------------------------------------------------
  function mark(name) { if (!bits.includes(name)) bits.push(name); root.setAttribute('data-baked', bits.join(' ')); }
  const still = () => ({ ...col, dust: 0.45 });
  const useZinc = (Z) => { zinc = Z; sheet = { cv: Z.out, rs: Z.rs }; wordL = makeWord(Z, g, tex, col.word, col.paint); composeSheet(Z, col.dust, wordL); };
  /** The parts of the picture that only change with the box's size or the slat height. Cheap things first, so the page is never bare for long. */
  const hoodCache = []; const railCache = []; const wallCache = [];
  const keysOf = (gg, tx) => ({
    hood: `${gg.W}|${gg.hoodH}|${gg.k}|${tx}|${col.hood}`, rail: `${gg.Wc}|${gg.railH}|${gg.k}|${tx}|${col.hazard}|${col.dust}`,
    sheet: `${gg.Wc}|${gg.vis}|${gg.pitch.toFixed(2)}|${gg.k}|${tx}`, wall: `${gg.W}|${gg.H}|${gg.slotY}|${gg.railW}|${gg.k}|${tx}|${col.hood}`,
  });
  const cached = (list, key) => list.some((e) => e.key === key);
  /** A finished piece is kept for the next time the box is this size again, so going back to a size costs nothing. */
  function* memo(list, key, make) {
    const i = list.findIndex((e) => e.key === key);
    if (i >= 0) { const [e] = list.splice(i, 1); list.unshift(e); return e.val; }
    const val = yield* make(); list.unshift({ key, val }); list.length = Math.min(list.length, 2); return val;
  }
  /** The parts of the picture that only change with the box's size or the slat height. Cheap things first, so the page is never bare for long. */
  function* bakeAll(token, gg, tx, what) {
    const keep = () => token === bakeToken && alive; const K = keysOf(gg, tx);
    if (what === 'all') {
      const hb = yield* memo(hoodCache, K.hood, function* () { const h = yield* bakeHood(gg, tx, still()); return { h, b: bakeButton(64 * gg.k, tx, still()) }; }); if (!keep()) return;
      hoodC.width = hb.h.width; hoodC.height = hb.h.height; hoodC.getContext('2d').drawImage(hb.h, 0, 0);
      bezC.width = hb.b.bez.width; bezC.height = hb.b.bez.height; bezC.getContext('2d').drawImage(hb.b.bez, 0, 0);
      capC.width = hb.b.cap.width; capC.height = hb.b.cap.height; capC.getContext('2d').drawImage(hb.b.cap, 0, 0); mark('hood');
      const railR = yield* memo(railCache, K.rail, function* () { return yield* bakeRail(gg, tx, { ...col }); }); if (!keep()) return; rail = railR;
    }
    const Z = yield* memo(zincCache, K.sheet, function* () { return yield* bakeSheet(gg, tx); }); if (!keep()) return;
    useZinc(Z); mark('sheet'); wake();
    if (what === 'all') {
      const w = yield* memo(wallCache, K.wall, function* () { return yield* bakeWall(gg, tx, still()); }); if (!keep()) return;
      wallPre = w; composeWall(w, col.wall, col.hazard, wallC, paintC); mark('wall'); allDone = true; markReady();
    }
  }
  function rebake(what = 'all') {
    if (!g || !ready) return;
    if (what === 'sheet' && !allDone) what = 'all';
    if (what === 'all') allDone = false;
    const token = ++bakeToken; clearTimeout(bakeTimer);
    const gen = bakeAll(token, g, tex, what);
    const run = () => {
      if (token !== bakeToken || !alive) return;
      sched.until = performance.now() + 9;
      const r = gen.next();
      if (r.done) { draw(); return; }
      bakeTimer = setTimeout(run, 3);
    };
    bakeTimer = setTimeout(run, 0);
  }
  /** The rail is small, so it is made again whenever its paint or its dust changes. */
  function remakeRail() {
    if (!g || !ready) return;
    const token = ++railToken; clearTimeout(railTimer);
    const gen = bakeRail(g, tex, { ...col });
    const run = () => {
      if (token !== railToken || !alive) return;
      sched.until = performance.now() + 9;
      const r = gen.next();
      if (r.done) { rail = r.value; draw(); return; }
      railTimer = setTimeout(run, 0);
    };
    railTimer = setTimeout(run, 0);
  }
  function fresh(all) {
    if (!alive) return;
    const relayout = layout(); if (!relayout) return;
    const K = keysOf(g, tex); const hit = cached(hoodCache, K.hood) && cached(railCache, K.rail) && cached(zincCache, K.sheet) && cached(wallCache, K.wall);
    if (!hit) { bits.length = 0; root.removeAttribute('data-baked'); root.removeAttribute('data-ready'); sheet = null; rail = null; zinc = null; wallPre = null; wordL = null; }
    buildLinksIfNeeded(all); fitName(); fitLinks();
    if (hit) { const token = ++bakeToken; clearTimeout(bakeTimer); for (const part of bakeAll(token, g, tex, 'all')) void part; if (mode === 'rest') for (let i = 0; i < 45; i++) step(1 / 60); draw(); return; }
    draw(); rebake('all');
  }
  let builtFor = null;
  function buildLinksIfNeeded(force) { const key = words().join('|'); if (force || key !== builtFor) { buildLinks(); builtFor = key; } }

  // ---- physics ---------------------------------------------------------------------------------------------------------------------
  const parts = [];
  function impact(kind, speed) {
    const r = rat(); const k = g.k; if (speed < 40) return;
    hv += (kind === 'floor' ? 1 : -1) * speed * 0.17 * (0.25 + r) * 0.8; hv = clamp(hv, -260, 260);
    if (calm.matches || r === 0) return;
    const cl = clamp(Number(o.dust) / 100, 0, 1) + 0.25;
    if (kind === 'floor') {
      const n = Math.min(18, Math.round((speed / 60) * cl));
      for (let i = 0; i < n; i++) parts.push({ kind: 'puff', x: Math.random() * g.Wc, y: g.Hc - g.top0 - 2 * k, vx: (Math.random() - 0.5) * 90 * k, vy: -(10 + Math.random() * 40) * k, life: 0, max: 0.7 + Math.random() * 0.7, size: (3 + Math.random() * 5) * k });
    }
    const m = Math.min(34, Math.round((speed / 38) * cl * r));
    for (let i = 0; i < m; i++) parts.push({ kind: 'grit', x: Math.random() * g.Wc, y: g.hoodH - g.top0 + 1, vx: (Math.random() - 0.5) * 24 * k, vy: (20 + Math.random() * 70) * k, life: 0, max: 0.6 + Math.random() * 0.7, size: (0.9 + Math.random() * 1.3) * k });
  }
  function control(h) {
    if (mode === 'drag') {
      const tg = clamp(dragU, uMin, uMax); const nu = uR + (tg - uR) * (1 - Math.exp(-h / 0.02)); vR = (nu - uR) / h; uR = nu; vEma += (vR - vEma) * Math.min(1, h * 30);
    } else if (mode === 'ease') {
      easeT += h; const x = clamp(easeT / easeDur); const e = x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
      const nu = easeFrom + (easeTo - easeFrom) * e; vR = (nu - uR) / h; uR = nu; if (x >= 1) { uR = easeTo; vR = 0; arrived(easeTo === uMin); }
    } else if (mode === 'peek') {
      vR += (260 * (peekTarget - uR) - 32 * vR) * h; uR += vR * h;
    } else if (mode === 'coast') {
      const k = g.k; let a;
      if (coastDir > 0) a = cG * k - cC * vR;
      else { a = -cG * k - cC * vR; if (soft) a -= 20 * vR * smooth(150 * k, 0, uR - uMin); }
      vR += a * h; uR += vR * h;
      const r = rat();
      if (uR >= uMax) { const sp = vR; uR = uMax; vR = sp > 0 ? -sp * (0.05 + 0.2 * r) : 0; if (sp > 40) impact('floor', sp); }
      if (uR <= uMin) { const sp = -vR; uR = uMin; vR = sp > 0 ? sp * (0.04 + 0.14 * r) : 0; if (sp > 40) impact('top', sp); }
      if (coastDir > 0 && uMax - uR < 0.4 && Math.abs(vR) < 40) { uR = uMax; vR = 0; arrived(false); }
      else if (coastDir < 0 && uR - uMin < 0.4 && Math.abs(vR) < 40) { uR = uMin; vR = 0; arrived(true); }
    }
  }
  function solve(h) {
    const lo = g.pitch; const hi = g.pitch + g.slack; const r = rat(); const e = 0.04 + 0.4 * r; const ePin = 0.08 + 0.22 * r;
    for (let j = 0; j < N; j++) {
      const d = u[j + 1] - u[j]; const rel = v[j + 1] - v[j]; bc[j] = 0; bt[j] = 0;
      if (d <= lo + 1e-3 && rel < -30) { bc[j] = -e * rel; clat[j] = Math.min(1, clat[j] + -rel / 600); }
      else if (d >= hi - 1e-3 && rel > 30) { bt[j] = -e * rel; clat[j] = Math.min(1, clat[j] + rel / 600); }
    }
    for (let it = 0; it < 22; it++) {
      for (let n = 0; n < N; n++) {
        const j = it & 1 ? N - 1 - n : n; const wj = 1; const wk = j + 1 === N ? 0 : 1; const ws = wj + wk;
        const d = u[j + 1] - u[j]; const rel = v[j + 1] - v[j];
        if (d <= lo + 1e-4) { if (rel < bc[j]) { const jn = (bc[j] - rel) / ws; v[j] -= jn * wj; v[j + 1] += jn * wk; } }
        else if (d >= hi - 1e-4) { if (rel > bt[j]) { const jn = (rel - bt[j]) / ws; v[j] += jn * wj; v[j + 1] -= jn * wk; } }
      }
      if (u[0] >= uPin - 1e-4 && v[0] > 0) { const sp = v[0]; v[0] = -sp * ePin; clat[0] = Math.min(1, clat[0] + sp / 600); }
    }
    for (let it = 0; it < 4; it++) {
      for (let n = 0; n < N; n++) {
        const j = it & 1 ? N - 1 - n : n; const wk = j + 1 === N ? 0 : 1; const ws = 1 + wk; const d = u[j + 1] - u[j];
        if (d < lo) { const c = lo - d; u[j] -= (c * 1) / ws; u[j + 1] += (c * wk) / ws; } else if (d > hi) { const c = d - hi; u[j] += (c * 1) / ws; u[j + 1] -= (c * wk) / ws; }
      }
      if (u[0] > uPin) u[0] = uPin;
    }
  }
  function step(dt) {
    const n = Math.max(1, Math.ceil(dt * 480)); const h = dt / n; const gs = 1900 * g.k;
    for (let s = 0; s < n; s++) {
      control(h);
      for (let i = 0; i < N; i++) {
        const gw = clamp((u[i] + g.pitch) / g.pitch, 0, 1);
        v[i] += gs * gw * h; v[i] *= 1 - (0.9 + 7 * (1 - gw)) * h; u[i] += v[i] * h;
      }
      u[N] = uR; v[N] = vR;
      solve(h);
      hv += (-3200 * hy - 26 * hv) * h; hy += hv * h;
    }
    const decay = Math.exp(-dt * 13); for (let i = 0; i < N; i++) clat[i] *= decay;
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; p.life += dt; if (p.life > p.max) { parts.splice(i, 1); continue; }
      if (p.kind === 'puff') { p.vx *= Math.exp(-dt * 2.2); p.vy *= Math.exp(-dt * 1.6); p.size += dt * 9 * g.k; } else { p.vy += 520 * g.k * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }
  let calmN = 0; let prevU = null;
  /** True while anything is still travelling: judged by how far the slats moved this frame, not by their jitter. */
  function settled() {
    if (parts.length || Math.abs(hy) > 0.02 || Math.abs(hv) > 0.5) return false;
    if (mode === 'drag' || mode === 'ease' || mode === 'coast') return false;
    if (mode === 'peek' && (Math.abs(vR) > 1 || Math.abs(peekTarget - uR) > 0.08)) return false;
    if (!prevU || prevU.length !== u.length) prevU = new Float64Array(u.length);
    let m = 0; for (let i = 0; i <= N; i++) { m = Math.max(m, Math.abs(u[i] - prevU[i])); prevU[i] = u[i]; }
    return m < 0.2;
  }
  const awake = () => calmN < 12;

  // ---- drawing the curtain ----------------------------------------------------------------------------------------------------------
  function draw() {
    if (!g || !sheet || !rail) return;
    const w = g.Wc; const h = g.curtainH; const c = cc; const k = g.k;
    c.setTransform(dprD, 0, 0, dprD, 0, 0); c.clearRect(0, 0, w, h);
    const sy = g.slotY - g.top0; const R = g.R; const pitch = g.pitch;
    const railTop = sy + uR; const railBot = railTop + g.railH; const lipY = g.hoodH - g.top0;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'medium';
    c.fillStyle = '#080b12'; c.fillRect(0, 0, w, Math.min(h, railTop + 2));
    const snap = (y) => Math.round(y * dprD) / dprD;
    const sw = sheet.cv.width; const rs = sheet.rs; const rows = Math.max(1, Math.floor(sheet.cv.height / rs)); const r = rat(); const jit = 1.9 * k * r; const K = 8;
    const mapU = (x) => (x >= 0 ? x : -R * Math.sin(Math.min(Math.PI / 2, -x / R)));
    for (let i = 0; i < N; i++) {
      const ui = u[i]; const bot = ui + pitch;
      if (bot < -R * 1.58 || ui > uR) continue;
      const jx = clat[i] > 0.01 ? (hash(i * 7 + frameNo, 13) - 0.5) * 2 * clat[i] * jit : 0;
      if (ui >= 0) {
        const y0 = snap(sy + ui); const y1 = snap(sy + bot);
        c.drawImage(sheet.cv, 0, (i % rows) * rs, sw, rs, jx, y0, w, y1 - y0);
      } else {
        for (let b = 0; b < K; b++) {
          const ua = ui + (pitch * b) / K; const ub = ui + (pitch * (b + 1)) / K;
          if (-ua > R * Math.PI / 2 + 0.01 && -ub > R * Math.PI / 2 + 0.01) continue;
          const ya = sy + mapU(ua); const yb = sy + mapU(ub); const dh = yb - ya; if (dh <= 0.02) continue;
          c.drawImage(sheet.cv, 0, (i % rows) * rs + (rs * b) / K, sw, rs / K, jx, ya, w, dh + 0.35);
          const phi = clamp(-(ua + ub) / 2 / R, 0, Math.PI / 2); const a = 1 - (0.2 + 0.8 * Math.pow(Math.cos(phi), 1.3));
          if (a > 0.01) { c.fillStyle = `rgba(3,5,9,${a.toFixed(3)})`; c.fillRect(jx, ya, w, dh + 0.35); }
        }
      }
    }
    c.drawImage(rail.cv, 0, 0, rail.cv.width, rail.cv.height, 0, snap(railTop), w, g.railH);
    // shade from the box above, from the left guide, and a touch of occlusion at the right guide
    const extent = Math.min(railBot, sy + 36 * k);
    let gr = c.createLinearGradient(0, lipY, 0, sy + 36 * k);
    gr.addColorStop(0, 'rgba(2,3,6,.94)'); gr.addColorStop(Math.max(0.01, (sy - lipY) / (sy + 36 * k - lipY)), 'rgba(2,3,6,.5)'); gr.addColorStop(1, 'rgba(2,3,6,0)');
    c.fillStyle = gr; c.fillRect(0, 0, w, extent);
    gr = c.createLinearGradient(0, 0, 15 * k, 0); gr.addColorStop(0, 'rgba(2,3,6,.62)'); gr.addColorStop(1, 'rgba(2,3,6,0)'); c.fillStyle = gr; c.fillRect(0, 0, 15 * k, railBot);
    gr = c.createLinearGradient(w - 6 * k, 0, w, 0); gr.addColorStop(0, 'rgba(2,3,6,0)'); gr.addColorStop(1, 'rgba(2,3,6,.4)'); c.fillStyle = gr; c.fillRect(w - 6 * k, 0, 6 * k, railBot);
    // the curtain throws its shadow on whatever is below: the painted words, or the pavement
    gr = c.createLinearGradient(0, railBot, 0, railBot + 36 * k);
    gr.addColorStop(0, 'rgba(2,3,8,.62)'); gr.addColorStop(0.16, 'rgba(2,3,8,.36)'); gr.addColorStop(1, 'rgba(2,3,8,0)');
    const up = clamp((uMax - uR) / (20 * k)); if (up > 0) { c.globalAlpha = up; c.fillStyle = gr; c.fillRect(0, railBot, w, Math.min(36 * k, h - railBot)); c.globalAlpha = 1; } // shut, the whole bar throws one shadow on the page: see ::after
    for (const p of parts) {
      const f = p.life / p.max;
      if (p.kind === 'puff') { c.fillStyle = `rgba(150,138,120,${(0.3 * (1 - f) * (1 - f)).toFixed(3)})`; c.beginPath(); c.arc(p.x, p.y, p.size, 0, Math.PI * 2); c.fill(); }
      else { c.fillStyle = `rgba(170,152,126,${(0.85 * (1 - f)).toFixed(3)})`; c.fillRect(p.x, p.y, p.size, p.size * 1.5); }
    }
    frameNo++;
    pull.style.transform = `translate3d(0,${uR.toFixed(2)}px,0)`;
    hood.style.transform = Math.abs(hy) > 0.02 ? `translate3d(0,${hy.toFixed(2)}px,0)` : '';
    // the wall drops over the page as the rail goes up
    const span = uMax - uMin; const pr = span > 0 ? clamp((uMax - uR) / span) : 0; const wb = g.Hc + (g.H - g.Hc) * pr * pr * (3 - 2 * pr);
    const clip = `inset(0 0 ${Math.max(0, g.H - wb).toFixed(1)}px 0)`; if (clip !== lastClip) { panel.style.clipPath = clip; root.style.setProperty('--edge', `${wb.toFixed(1)}px`); lastClip = clip; }
  }

  function frame(t) {
    frameId = 0; const dt = Math.min(1 / 30, Math.max(0.001, (t - last) / 1000)); last = t;
    step(dt); draw();
    calmN = settled() ? calmN + 1 : 0;
    if (awake() && seen) frameId = requestAnimationFrame(frame); else { v.fill(0); clat.fill(0); prevU = null; }
  }
  function wake() { calmN = 0; if (!frameId && seen && alive) { last = performance.now(); frameId = requestAnimationFrame(frame); } }

  // ---- states, focus, the commands --------------------------------------------------------------------------------------------------
  const setState = (s) => { root.setAttribute('data-state', s); };
  function syncA11y() {
    nav.inert = !isOpen; toggle.setAttribute('aria-expanded', String(isOpen)); label.textContent = isOpen ? 'Close' : 'Menu'; root.classList.toggle('is-open', isOpen);
  }
  function arrived(openEnd) {
    mode = 'rest'; vR = 0;
    if (openEnd) { setState('open'); const a = ul.querySelector('a'); const ae = document.activeElement; if (isOpen && a && (ae === document.body || ae === toggle || root.contains(ae))) a.focus({ preventScroll: true }); }
    else { setState('shut'); root.removeAttribute('data-peek'); }
  }
  function snapTo(open) {
    isOpen = open; syncA11y(); if (open) restOpen(); else restClosed(); mode = 'rest'; parts.length = 0; hy = 0; hv = 0; clat.fill(0); draw(); arrived(open);
  }
  function startEase(to) {
    mode = 'ease'; easeFrom = uR; easeTo = to; easeT = 0; easeDur = 0.4 + 0.62 * (Math.abs(to - uR) / (uMax - uMin)); setState('moving'); wake();
  }
  function startFall(speed = 0, hard = false) {
    mode = 'coast'; coastDir = 1; const s = clamp(speed / 1500); cG = hard ? 1100 + 1300 * s : 1050 + 450 * s; cC = hard ? 1.4 - 0.6 * s : 1.5; soft = false; setState('moving'); wake();
  }
  function openIt() {
    if (isOpen && mode !== 'drag') return;
    if (!root.hasAttribute('data-ready')) { wantOpen = true; return; }
    isOpen = true; syncA11y(); root.removeAttribute('data-peek');
    if (calm.matches) { snapTo(true); return; }
    startEase(uMin);
  }
  function closeIt() {
    wantOpen = false;
    if (!isOpen) return;
    isOpen = false; syncA11y();
    if (nav.contains(document.activeElement)) toggle.focus({ preventScroll: true });
    if (calm.matches) { snapTo(false); return; }
    startFall(0, false);
  }
  function release(vel) {
    const mid = (uMin + uMax) / 2; const proj = uR + vel * 0.2; const open = vel < -260 ? true : vel > 260 ? false : proj < mid;
    vR = vel;
    if (calm.matches) { snapTo(open); return; }
    if (open) {
      isOpen = true; syncA11y(); mode = 'coast'; coastDir = -1; cG = 1300; cC = 1.1; soft = vel > -700; setState('moving');
    } else {
      isOpen = false; syncA11y(); if (nav.contains(document.activeElement)) toggle.focus({ preventScroll: true }); startFall(Math.max(0, vel), true);
    }
    wake();
  }

  // ---- pointer ---------------------------------------------------------------------------------------------------------------------
  on(pull, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault(); try { pull.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
    const r = root.getBoundingClientRect();
    drag = { id: e.pointerId, y0: e.clientY, u0: uR, t0: performance.now(), moved: 0, hist: [[performance.now(), uR]], sy: r.height / Math.max(1, root.offsetHeight) };
    dragU = uR; mode = 'drag'; vEma = 0; root.classList.add('is-dragging'); setState('moving'); wake();
  });
  on(pull, 'pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    dragU = drag.u0 + (e.clientY - drag.y0) / drag.sy; drag.moved = Math.max(drag.moved, Math.abs(e.clientY - drag.y0));
    const now = performance.now(); drag.hist.push([now, dragU]); while (drag.hist.length > 2 && now - drag.hist[0][0] > 120) drag.hist.shift();
  });
  const endDrag = (e, cancelled) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; root.classList.remove('is-dragging');
    try { pull.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    const now = performance.now(); const [t1, u1] = d.hist[0]; const span = now - t1;
    let vel = span > 12 && now - d.hist[d.hist.length - 1][0] < 60 ? ((dragU - u1) / span) * 1000 : 0; vel = clamp(vel, -2600, 2600);
    if (!cancelled && d.moved < 5 && now - d.t0 < 420) { if (isOpen) closeIt(); else openIt(); return; }
    release(vel);
  };
  on(pull, 'pointerup', (e) => endDrag(e, false));
  on(pull, 'pointercancel', (e) => endDrag(e, true));
  on(pull, 'pointerenter', (e) => {
    if (e.pointerType !== 'mouse' || isOpen || mode !== 'rest' || drag || calm.matches) return;
    mode = 'peek'; peekTarget = uMax - 17 * g.k; root.setAttribute('data-peek', ''); wake();
  });
  on(pull, 'pointerleave', () => { if (mode === 'peek' && !drag) startFall(0, false); });

  // ---- the button and the keyboard ----------------------------------------------------------------------------------------------------
  on(toggle, 'click', () => { if (isOpen) closeIt(); else openIt(); });
  on(toggle, 'pointerdown', () => toggle.classList.add('is-pressed'));
  for (const t of ['pointerup', 'pointerleave', 'pointercancel']) on(toggle, t, () => toggle.classList.remove('is-pressed'));
  on(toggle, 'keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') toggle.classList.add('is-pressed');
    else if (e.key === 'ArrowUp') { e.preventDefault(); openIt(); } else if (e.key === 'ArrowDown') { e.preventDefault(); closeIt(); }
  });
  on(toggle, 'keyup', () => toggle.classList.remove('is-pressed'));
  on(toggle, 'blur', () => toggle.classList.remove('is-pressed'));
  on(document, 'keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen) return;
    const a = document.activeElement; if (!(root.contains(a) || a === document.body)) return;
    e.preventDefault(); const inside = root.contains(a); closeIt(); if (inside) toggle.focus({ preventScroll: true });
  });

  // ---- watching ----------------------------------------------------------------------------------------------------------------------
  const sight = new IntersectionObserver(([en]) => { seen = en.isIntersecting; if (seen) { draw(); if (awake()) wake(); } });
  sight.observe(root);
  const resized = () => {
    clearTimeout(resizeTimer);
    if (g && root.clientWidth === g.W && root.clientHeight === g.Hc && capNow() === g.cap) return;
    let hit = false;
    if (g && root.clientWidth >= 60 && root.clientHeight >= 60) { const gg = geometry(); const K = keysOf(gg, texOf(gg)); hit = cached(hoodCache, K.hood) && cached(railCache, K.rail) && cached(zincCache, K.sheet) && cached(wallCache, K.wall); }
    resizeTimer = setTimeout(() => fresh(false), hit ? 0 : 140);
  };
  const sizer = new ResizeObserver(resized);
  sizer.observe(root); on(window, 'resize', resized);

  // ---- go ----------------------------------------------------------------------------------------------------------------------------
  isOpen = false; syncA11y(); setState('shut');
  colKey = readColours();
  buildLinksIfNeeded(true);
  const fonts = Promise.all([document.fonts.load('900 40px "Big Shoulders Stencil"'), document.fonts.load('600 13px "Chivo Mono"')]).catch(() => []);
  layout(); fitName(); fitLinks();
  fonts.then(() => { if (!alive) return; ready = true; colKey = readColours(); fitName(); fitLinks(); rebake('all'); });

  return {
    update(next) {
      const before = { links: String(o.links), slat: String(o.slat) }; const was = { ...col };
      o = { ...o, ...next };
      readColours();
      if (String(o.links) !== before.links) buildLinksIfNeeded(false);
      if (!g) return;
      const same = (a, b) => a.join() === b.join();
      if (String(o.slat) !== before.slat) {
        layout(); if (isOpen) restOpen(); else restClosed();
        fitName(); fitLinks(); rebake('sheet'); draw(); wake(); return;
      }
      fitName(); fitLinks();
      if (!same(was.wall, col.wall) || !same(was.hazard, col.hazard)) { if (wallPre) composeWall(wallPre, col.wall, col.hazard, wallC, paintC); }
      if (!same(was.hazard, col.hazard) || was.dust !== col.dust) remakeRail();
      if (zinc && (!same(was.paint, col.paint) || was.word !== col.word)) { wordL = makeWord(zinc, g, tex, col.word, col.paint); composeSheet(zinc, col.dust, wordL); }
      else if (zinc && was.dust !== col.dust) composeSheet(zinc, col.dust, wordL);
      draw(); wake();
    },
    replay() { if (!g) return; snapTo(false); setTimeout(() => { if (alive) openIt(); }, 60); },
    destroy() {
      alive = false; off.abort(); sight.disconnect(); sizer.disconnect(); cancelAnimationFrame(frameId); frameId = 0; clearTimeout(bakeTimer); clearTimeout(railTimer); clearTimeout(resizeTimer); bakeToken++; railToken++; zincCache.length = 0; hoodCache.length = 0; railCache.length = 0; wallCache.length = 0; zinc = null; wallPre = null; wordL = null; sheet = null; rail = null;
      ul.replaceWith(original.links); label.textContent = original.label; nameEl.removeAttribute('data-wrap'); nameEl.style.fontSize = '';
      nav.inert = true; toggle.setAttribute('aria-expanded', 'false'); toggle.classList.remove('is-pressed');
      root.classList.remove('is-open', 'is-dragging'); root.removeAttribute('data-peek'); root.removeAttribute('data-baked'); root.removeAttribute('data-ready'); root.setAttribute('data-state', 'shut'); panel.style.clipPath = ''; for (const n of ['--edge', '--name-size', '--name-pull', '--name-air', '--name-x', '--name-y']) root.style.removeProperty(n); actionEl.style.fontSize = '';
      for (const n of written) root.style.removeProperty(n);
      pull.style.transform = ''; hood.style.transform = '';
      for (const cv of [wallC, paintC, curtC, hoodC, bezC, capC]) { cv.removeAttribute('width'); cv.removeAttribute('height'); }
    },
  };
}
