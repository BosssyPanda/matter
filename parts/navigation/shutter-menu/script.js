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
const lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

const SKY = [238, 244, 252];
const GROUND = [72, 64, 56];
const RUST = [128, 62, 34];      // what runs out of a fold when the paint has let water in
const PRIMER = [58, 44, 38];     // what lies under the paint where it has chipped
const STEEL = [160, 164, 168];   // bare metal, polished by hands
const CHALK = [226, 224, 208];   // what years of sun do to any paint
const FAM = '"Big Shoulders", sans-serif';
const CAP = 0.72; const LH = 0.92; const AIR = 0.035; // cap height, line step and gap between letters, in em
const envR = () => GROUND[0] + (SKY[0] - GROUND[0]) * LE;
const envG = () => GROUND[1] + (SKY[1] - GROUND[1]) * LE;
const envB = () => GROUND[2] + (SKY[2] - GROUND[2]) * LE;

// =====================================================================================================================================
//  Baking. Everything that does not move is lit once, pixel by pixel, into a picture. Each baker is a generator that gives the
//  main thread back every few milliseconds, so the page stays alive while the paint is being made.
// =====================================================================================================================================

/** The curtain: every slat is its own strip of steel with its own paint. One tall sheet, a slat after another. Only light, wear and weather are baked:
 *  the colour is laid on afterwards, so the paint control answers at once. The row of the bent slat has a crease across it. */
function* bakeSheet(g, tex) {
  const rs = Math.max(8, Math.round(g.pitch * tex)); const wpx = Math.round(g.Wc * tex); const hpx = rs * g.N; const npx = wpx * hpx;
  const lit = new Uint8Array(npx); const spc = new Uint8Array(npx); const chalk = new Uint8Array(npx); const rust = new Uint8Array(npx); const bare = new Uint8Array(npx);
  const wear = new Uint8ClampedArray(npx * 2);
  const dcv = mk(wpx, hpx); const dx = dcv.getContext('2d'); const dimg = dx.createImageData(wpx, hpx); const dd8 = dimg.data;
  const pny = new Float32Array(rs); const pao = new Float32Array(rs); const pgr = new Float32Array(rs); const pcv = new Float32Array(rs);
  for (let r = 0; r < rs; r++) {
    const t = (r + 0.5) / rs; let ny = 0; let ao = 1; let gr = 0;
    if (t < 0.3) { ny = -1.5 * Math.cos(Math.PI * (t / 0.3)); ao = 1; }
    else if (t < 0.62) { ny = 0.07 * Math.sin(((t - 0.3) / 0.32) * Math.PI); ao = 1 - 0.1 * smooth(0.3, 0.45, t) * (1 - smooth(0.45, 0.62, t)); }
    else if (t < 0.86) { const s = (t - 0.62) / 0.24; ny = 1.25 * Math.sin(2 * Math.PI * s); ao = 1 - 0.3 * smooth(0.15, 1, s); gr = 0.35 * smooth(0.4, 1, s); }
    else { ao = mix(0.7, 0.34, smooth(0.86, 0.94, t)) + 0.2 * smooth(0.96, 1, t); ny = -0.5 * smooth(0.9, 1, t); gr = 1; }
    pny[r] = ny; pao[r] = ao; pgr[r] = gr;
    pcv[r] = t < 0.12 ? smooth(0.03, 0.12, t) : t > 0.84 ? 1 - smooth(0.84, 0.9, t) : 1; // paint does not reach into the fold, so lettering breaks there
  }
  const tone = new Float32Array(g.N); for (let j = 0; j < g.N; j++) tone[j] = (hash(j * 7 + 3, 19) - 0.5) * 0.14;
  const dents = [];
  for (let i = 0; i < 5; i++) dents.push({ x: hash(i, 3) * g.Wc, y: (g.E + g.vis * (0.3 + 0.7 * hash(i, 8))) * g.pitch, r: 14 + 14 * hash(i, 5), a: (hash(i, 6) - 0.5) * 2 });
  const hx = g.handleX; const k = g.k; const Wc = g.Wc; const visH = g.vis * g.pitch;
  const flatPaint = 0.2 + 0.74 * FLAT;
  for (let y = 0; y < hpx; y++) {
    const j = (y / rs) | 0; const r = y - j * rs; const t = (r + 0.5) / rs;
    const ny0 = pny[r]; const ao0 = pao[r]; const gro = pgr[r]; const yc = y / tex; const yl = (r + 0.5) / tex + j * 53.7;
    const hh = clamp((j - g.E + 0.5) / g.vis); const upf = clamp(-ny0, 0, 1);
    const above = g.N - 1 - j + t; const yv = (yc - g.E * g.pitch) / visH;
    const isBent = j === g.bent;
    const edgeE = Math.max(1 - smooth(0.02, 0.1, t), 1 - smooth(0, 0.035, Math.abs(t - 0.3)), smooth(0.82, 0.87, t) * (1 - smooth(0.9, 0.96, t)));
    for (let x = 0; x < wpx; x++) {
      const xc = x / tex;
      const fine = vn(xc * 1.9, yc * 1.9) - 0.5; const brush = vn(xc * 0.03 + j * 3.1, yl * 1.5) - 0.5; const blot = vn(xc / 60 + j * 1.7, yl / 22) - 0.5;
      let nx = blot * 0.1 + fine * 0.05 + (vn(xc * 0.6 + j, yc * 0.6) - 0.5) * 0.04;
      let ny = ny0 + blot * 0.05 + brush * 0.1 + fine * 0.04;
      let ao = ao0; let crease = 0;
      if (t > 0.6 && t < 0.95) { // paint that ran down into the lower fold and dried there
        const dk = xc * 0.2 + j * 5.3; const dm = smooth(0.7, 0.86, vn(dk, 3.7));
        if (dm > 0) nx += (vn(dk + 0.05, 3.7) - vn(dk - 0.05, 3.7)) * dm * 4 * smooth(0.6, 0.72, t) * (1 - smooth(0.86, 0.95, t));
      }
      for (let q = 0; q < dents.length; q++) {
        const dn = dents[q]; const dy = yc - dn.y; if (dy > dn.r * 2.6 || dy < -dn.r * 2.6) continue;
        const dxx = xc - dn.x; const rr = (dxx * dxx + dy * dy) / (dn.r * dn.r); if (rr > 6) continue;
        const e = dn.a * Math.exp(-rr) * 0.5; nx += (-e * dxx / dn.r) * 1.1; ny += (-e * dy / dn.r) * 1.1;
      }
      if (isBent) { // a fold that runs slantwise across this slat: the two halves lean different ways
        const x1 = Wc * 0.3 + t * Wc * 0.07; const dd = xc - x1; const s = 3.2 * k; const e = Math.exp(-(dd / s) * (dd / s));
        nx += (-2 * dd / s) * e * 0.55; ny += mix(0.13, -0.17, smooth(-7 * k, 7 * k, dd)); ao *= 1 - 0.32 * e; crease = e;
      }
      lightN(nx, ny);
      const xf = xc / Wc; const pool = Math.exp(-Math.pow((xf - 0.06) / 0.9, 2) - Math.pow((yv - 0.02) / 1.05, 2));
      const fall = 0.8 + 0.42 * pool;
      const alb = 0.95 + 0.1 * vn(xc * 0.015 + j * 2.1, yc * 0.02 + 4);
      const i = y * wpx + x;
      lit[i] = clamp(((0.2 + 0.74 * LD) / flatPaint) * alb * ao * fall * 100, 1, 255);
      spc[i] = clamp((LS * 80 + LS2 * 18) * ao * fall, 0, 255);
      const hex = (xc - hx) / (118 * k); const hb = Math.exp(-(hex * hex) - (above * above) / 9);
      chalk[i] = clamp(0.3 * pool + 0.55 * smooth(0.42, 0.82, vn(xc / 150 + j * 1.3, yl / 38 + 2)) + 0.3 * (vn(xc * 0.6 + 2, yc * 0.6) - 0.5), 0, 1) * 0.8 * 255;
      const chipField = vn(xc * 0.55, yl * 0.55 + 3) * 0.5 + vn(xc * 2.4, yc * 2.4) * 0.5;
      let bareV = smooth(0.8 - 0.12 * edgeE - 0.16 * hb, 0.84 - 0.12 * edgeE - 0.16 * hb, chipField);
      if (crease > 0.2) bareV = Math.max(bareV, smooth(0.25, 0.5, crease) * smooth(0.3, 0.55, vn(xc * 0.5, yc * 0.5)));
      bare[i] = bareV * 255;
      const rf = smooth(0.5, 0.8, vn(xc * 0.8 + j * 3, yl * 0.05 + 5));
      rust[i] = clamp(rf * (0.9 * gro + (t > 0.62 ? 0.12 : 0) * smooth(0.5, 1, hh)) + 0.5 * bareV * smooth(0.4, 0.7, vn(xc * 0.5 + 1, yc * 0.5)), 0, 1) * 255;
      wear[i * 2] = smooth(0.6, 0.78, vn(xc * 0.9, yl * 0.9) * 0.55 + vn(xc * 0.1, yc * 0.1) * 0.45) * 0.7 * 255;
      wear[i * 2 + 1] = smooth(0.5, 0.7, vn(xc * 2.3, yc * 2.3)) * 255;
      // road dust at full strength: the slider only decides how much of this is laid over
      const splash = Math.pow(smooth(0.3, 1, hh), 1.2);
      const hand = 1 - 0.92 * hb;
      let a = (0.09 + 0.5 * upf + 0.62 * gro + 0.6 * splash) * (0.45 + 1.25 * vn(xc * 0.8 + 3, yc * 0.8)) * (0.55 + 0.9 * vn(xc * 0.018 + j, yc * 0.05));
      a += 0.3 * smooth(0.58, 0.86, vn(xc * 0.3 + 9, yc * 0.011)) * (1 - 0.35 * hh);
      a = clamp(a * hand, 0, 0.88);
      const o = i * 4; const dd = (0.3 + 0.7 * Math.min(1, LD / FLAT)) * Math.sqrt(ao) * (0.55 + 0.45 * fall);
      dd8[o] = f255(128 * dd); dd8[o + 1] = f255(118 * dd); dd8[o + 2] = f255(104 * dd); dd8[o + 3] = Math.round(a * 255);
    }
    if (spend()) yield;
  }
  dx.putImageData(dimg, 0, 0);
  return { zcv: mk(wpx, hpx), dcv, out: mk(wpx, hpx), rs, wpx, hpx, lit, spc, chalk, rust, bare, wear, pcv, tone, patch: g.N - 2, img: null };
}

/** Lay the paint colour on the baked light: chalked by the sun, rusty in the folds, primer where it has chipped. */
function paintSheet(Z, P) {
  const { wpx, hpx, lit, spc, chalk, rust, bare, rs, tone, patch } = Z; const cx = Z.zcv.getContext('2d');
  const img = Z.img || (Z.img = cx.createImageData(wpx, hpx)); const d = img.data; const rowN = wpx * rs;
  for (let j = 0; j * rs < hpx; j++) {
    // every slat took its paint a little differently; one was replaced later and painted from another tin
    let Pj = j === patch ? lerp3(P, [176, 168, 98], 0.3) : P; const tn = 1 + tone[j] + (j === patch ? 0.1 : 0); Pj = [Pj[0] * tn, Pj[1] * tn, Pj[2] * tn];
    const C = lerp3(Pj, CHALK, j === patch ? 0.14 : 0.36);
    const i0 = j * rowN; const i1 = Math.min(wpx * hpx, i0 + rowN);
    for (let i = i0, o = i0 * 4; i < i1; i++, o += 4) {
      const ch = chalk[i] / 255; const ru = rust[i] * 0.00314; const ba = bare[i] / 255; const L = lit[i] / 100; const S = spc[i] * (1 - 0.6 * ba);
      let r = mix(Pj[0], C[0], ch); let gg = mix(Pj[1], C[1], ch); let b = mix(Pj[2], C[2], ch);
      r = mix(r, RUST[0], ru); gg = mix(gg, RUST[1], ru); b = mix(b, RUST[2], ru);
      r = mix(r, PRIMER[0], ba * 0.92); gg = mix(gg, PRIMER[1], ba * 0.92); b = mix(b, PRIMER[2], ba * 0.92);
      d[o] = f255(r * L + S); d[o + 1] = f255(gg * L + S); d[o + 2] = f255(b * L + S); d[o + 3] = 255;
    }
  }
  cx.putImageData(img, 0, 0);
}

/** The name as a sign painter would set it on this shutter: as large as the slats allow, on one to three lines, starting near the left, not pulled wide. In CSS px on the sheet. */
function fitWord(g, text) {
  const m = mk(8, 8).getContext('2d'); m.font = `800 100px ${FAM}`;
  const seen = new Map(); const cw = (ch) => { let w = seen.get(ch); if (w === undefined) { w = m.measureText(ch).width / 100; seen.set(ch, w); } return w; };
  const lw = (s) => { let w = 0; let n = 0; for (const ch of s) { w += cw(ch); n++; } return w + AIR * Math.max(0, n - 1); };
  const words = text.split(/\s+/).filter(Boolean);
  const room = g.Wc * 0.9; const availH = g.vis * g.pitch * 0.8;
  const options = [[words.join(' ')]];
  if (words.length >= 2) { let best = null; for (let s = 1; s < words.length; s++) { const a = words.slice(0, s).join(' '); const b = words.slice(s).join(' '); const w = Math.max(lw(a), lw(b)); if (!best || w < best.w) best = { w, l: [a, b] }; } options.push(best.l); }
  if (words.length >= 3) { let best = null; for (let s = 1; s < words.length - 1; s++) for (let e = s + 1; e < words.length; e++) { const l = [words.slice(0, s).join(' '), words.slice(s, e).join(' '), words.slice(e).join(' ')]; const w = Math.max(...l.map(lw)); if (!best || w < best.w) best = { w, l }; } options.push(best.l); }
  let pick = null;
  for (const lines of options) {
    const n = lines.length; const maxW = Math.max(...lines.map(lw));
    const size = clamp(Math.min(room / maxW, availH / ((n - 1) * LH + CAP)), 16, 900);
    if (!pick || size > pick.size * 1.08) pick = { lines, size, n };
  }
  const size = pick.size; const blockH = ((pick.n - 1) * LH + CAP) * size; const capTop = (g.E + g.vis * 0.5) * g.pitch - blockH / 2; const left = g.Wc * 0.055;
  const lines = pick.lines.map((s, i) => ({ s, letters: [...s].map((ch) => [ch, cw(ch) * size]), w: lw(s) * size, x: left + (i ? (hash(s.length + i, 9) - 0.2) * g.Wc * 0.05 : 0), base: capTop + CAP * size + i * LH * size }));
  const stretch = 1 + g.slack / g.pitch;
  return { size, lines, left, room, n: pick.n, top: g.slotY + (capTop - g.E * g.pitch) * stretch - size * 0.13 };
}

function blurH(s, d, w, h, r) {
  const inv = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w; let sum = 0;
    for (let x = -r; x <= r; x++) sum += s[o + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { d[o + x] = sum * inv; sum += s[o + Math.min(w - 1, x + r + 1)] - s[o + Math.max(0, x - r)]; }
  }
}
function blurV(s, d, w, h, r) {
  const inv = 1 / (2 * r + 1);
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let y = -r; y <= r; y++) sum += s[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { d[y * w + x] = sum * inv; sum += s[Math.min(h - 1, y + r + 1) * w + x] - s[Math.max(0, y - r) * w + x]; }
  }
}

/** The name painted by hand: every letter a little off its line and its size, the edge wobbling where the brush wandered, the paint thin and broken where the slats fold. Only the box around the words is made. */
function makeWord(Z, g, tex, word, pc) {
  const text = String(word || '').trim().toUpperCase(); if (!text) return null;
  const F = fitWord(g, text); const size = F.size * tex; const pad = Math.ceil(14 * tex);
  let x0 = 1e9; let x1 = 0; let y0 = 1e9; let y1 = 0;
  for (const L of F.lines) { x0 = Math.min(x0, L.x); x1 = Math.max(x1, L.x + L.w); y0 = Math.min(y0, L.base - CAP * F.size); y1 = Math.max(y1, L.base + 0.08 * F.size); }
  const bx = Math.max(0, Math.floor(x0 * tex - pad)); const by = Math.max(0, Math.floor(y0 * tex - pad - size * 0.05));
  const bw = Math.min(Z.wpx - bx, Math.ceil((x1 - x0) * tex + pad * 2 + size * 0.1)); const bh = Math.min(Z.hpx - by, Math.ceil((y1 - y0) * tex + pad * 2 + size * 0.15));
  if (bw < 4 || bh < 4) return null;
  const mc = mk(bw, bh); const m2 = mc.getContext('2d', { willReadFrequently: true });
  m2.font = `800 ${size}px ${FAM}`; m2.textBaseline = 'alphabetic'; m2.fillStyle = '#fff';
  F.lines.forEach((L, li) => {
    const slope = (hash(li + 3, 17) - 0.5) * 0.012; // a chalk line is never quite level
    const lx = L.x * tex - bx; let cx = lx; const base = L.base * tex - by;
    L.letters.forEach(([ch, w], ci) => {
      const h1 = hash(ch.charCodeAt(0) + ci * 37 + li * 101, 5); const h2 = hash(ci * 13 + li * 7, 9); const h3 = hash(ci * 29 + 1, li * 3 + 11);
      const wp = w * tex; const gx = cx + wp / 2;
      m2.save(); m2.translate(gx, base + (h1 - 0.5) * 0.022 * size + slope * (gx - lx)); m2.rotate(slope + (h2 - 0.5) * 0.024); m2.scale(1 + (h3 - 0.5) * 0.05, 1 + (h1 - 0.5) * 0.02);
      m2.fillText(ch, -wp / 2, 0); m2.restore();
      cx += wp + AIR * size;
    });
  });
  const ca = m2.getImageData(0, 0, bw, bh).data; const a8 = new Float32Array(bw * bh); for (let i = 0; i < a8.length; i++) a8[i] = ca[i * 4 + 3];
  const rad = clamp(Math.round(size * 0.022), Math.max(1, Math.round(1.5 * tex)), Math.round(5 * tex)); const tmp = new Float32Array(a8.length); const bl = new Float32Array(a8.length);
  blurH(a8, tmp, bw, bh, rad); blurV(tmp, bl, bw, bh, rad);
  const cv = mk(bw, bh); const cx2 = cv.getContext('2d'); const img = cx2.createImageData(bw, bh); const od = img.data;
  const { lit, spc, chalk, wear, pcv, wpx, rs } = Z; const C = lerp3(pc, CHALK, 0.3);
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const i = y * bw + x; const m = bl[i] / 255; if (m < 0.04) continue;
      const xc = (x + bx) / tex; const yc = (y + by) / tex; const zi = (y + by) * wpx + (x + bx);
      const n1 = vn(xc * 1.1 + 5, yc * 1.1) - 0.5; const n2 = vn(xc * 0.13 + 3, yc * 0.13) - 0.5;
      const e = smooth(0.3, 0.7, m + n1 * 0.4 + n2 * 0.3);
      const cover = e * pcv[(y + by) % rs] * (1 - 0.55 * wear[zi * 2] / 255) * (0.86 + 0.14 * vn(xc * 0.4, yc * 0.03 + 7)) * 0.97; if (cover < 0.01) continue;
      const L = lit[zi] / 100; const S = spc[zi] * 0.85; const cm = chalk[zi] / 255;
      const o = i * 4; od[o] = f255(mix(pc[0], C[0], cm) * L + S); od[o + 1] = f255(mix(pc[1], C[1], cm) * L + S); od[o + 2] = f255(mix(pc[2], C[2], cm) * L + S); od[o + 3] = Math.round(cover * 255);
    }
  }
  cx2.putImageData(img, 0, 0);
  return { cv, x: bx, y: by };
}

/** One menu word painted on the wall: the same hand as the lettering on the shutter. Returns a canvas with the word in the box the page gave it (before it is slanted). */
function inkWord(text, P, tex, ink) {
  const S = P.size * tex * P.sz; const pad = Math.ceil(10 * tex); const bw = Math.ceil(P.bw * P.sz * tex + pad * 2); const bh = Math.ceil(P.bh * P.sz * tex + pad * 2);
  const mc = mk(bw, bh); const m2 = mc.getContext('2d', { willReadFrequently: true });
  m2.font = `800 ${S}px ${FAM}`; m2.textBaseline = 'alphabetic'; m2.fillStyle = '#fff';
  const base = pad + (P.bh * P.sz * tex) / 2 + (CAP * S) / 2; let cx = pad;
  [...text].forEach((ch, ci) => {
    const w = m2.measureText(ch).width; const h1 = hash(ch.charCodeAt(0) + ci * 37, P.seed); const h2 = hash(ci * 13 + 5, P.seed + 1); const h3 = hash(ci * 29 + 1, P.seed + 2);
    m2.save(); m2.translate(cx + w / 2, base + (h1 - 0.5) * 0.024 * S); m2.rotate((h2 - 0.5) * 0.03); m2.scale(1 + (h3 - 0.5) * 0.06, 1 + (h1 - 0.5) * 0.02); m2.fillText(ch, -w / 2, 0); m2.restore();
    cx += w + P.ls * tex * P.sz;
  });
  const ca = m2.getImageData(0, 0, bw, bh).data; const a8 = new Float32Array(bw * bh); for (let i = 0; i < a8.length; i++) a8[i] = ca[i * 4 + 3];
  const rad = clamp(Math.round(S * 0.02), Math.max(1, Math.round(1.4 * tex)), Math.round(4 * tex)); const tmp = new Float32Array(a8.length); const bl = new Float32Array(a8.length);
  blurH(a8, tmp, bw, bh, rad); blurV(tmp, bl, bw, bh, rad);
  const oc = mk(bw, bh); const ox = oc.getContext('2d'); const img = ox.createImageData(bw, bh); const od = img.data; const sx = P.x * tex; const sy = P.y * tex;
  for (let y = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++) {
      const i = y * bw + x; const m = bl[i] / 255; if (m < 0.04) continue;
      const xc = (x + sx) / tex; const yc = (y + sy) / tex;
      const e = smooth(0.3, 0.7, m + (vn(xc * 1.1 + 5, yc * 1.1) - 0.5) * 0.42 + (vn(xc * 0.13 + 3, yc * 0.13) - 0.5) * 0.3);
      const stroke = 0.84 + 0.16 * vn(xc * 0.35, yc * 0.04 + 7); // the brush left the paint thinner in streaks
      const cov = e * stroke; if (cov < 0.01) continue;
      const v = 0.9 + 0.2 * vn(xc * 0.05 + 2, yc * 0.05); const o = i * 4;
      od[o] = f255(ink[0] * v); od[o + 1] = f255(ink[1] * v); od[o + 2] = f255(ink[2] * v); od[o + 3] = Math.round(cov * 255);
    }
  }
  ox.putImageData(img, 0, 0);
  return { cv: oc, pad };
}

/** Paint, then the words, then road dust at the strength asked for (it settles on the letters too). */
function composeSheet(Z, dust, word) {
  const c = Z.out.getContext('2d');
  c.globalCompositeOperation = 'copy'; c.globalAlpha = 1; c.drawImage(Z.zcv, 0, 0);
  c.globalCompositeOperation = 'source-over';
  if (word) c.drawImage(word.cv, word.x, word.y);
  if (dust > 0) { c.globalAlpha = dust; c.drawImage(Z.dcv, 0, 0); c.globalAlpha = 1; }
}

/** The bottom bar: a steel section painted like the slats and worn to bare metal where hands pull, with the grip bolted to it, also painted over. */
function* bakeRail(g, tex, c) {
  const rh = Math.round(g.railH * tex); const wpx = Math.round(g.Wc * tex); const k = g.k;
  const cv = mk(wpx, rh); const cx = cv.getContext('2d'); const img = cx.createImageData(wpx, rh); const d = img.data;
  const P = c.paint; const CH = lerp3(P, CHALK, 0.36); const D0 = c.dust; const hx = g.handleX; const cyFace = g.railH * 0.5;
  const flatPaint = 0.2 + 0.74 * FLAT;
  for (let y = 0; y < rh; y++) {
    const t = (y + 0.5) / rh; const yc = y / tex; let ny = 0; let ao = 1; let face = false;
    if (t < 0.11) { ny = -1.5 * Math.pow(1 - t / 0.11, 1.2); }
    else if (t > 0.89) { const s = (t - 0.89) / 0.11; ny = 1.6 * Math.pow(s, 1.1); ao = 1 - 0.6 * s; }
    else { face = true; ny = 0.02; }
    for (let x = 0; x < wpx; x++) {
      const xc = x / tex;
      const hex = (xc - hx) / (130 * k); const hand = Math.exp(-(hex * hex) - Math.pow((yc - cyFace) / (26 * k), 2));
      const chipField = vn(xc * 0.5, yc * 0.5 + 3) * 0.5 + vn(xc * 2.3, yc * 2.3) * 0.5;
      const edgeBias = 0.05 * (1 - smooth(0, 70 * k, Math.min(xc, g.Wc - xc)));
      const lip = face ? 0 : 0.1;
      const bareV = smooth(0.77 - 0.15 * hand - edgeBias - lip, 0.8 - 0.15 * hand - edgeBias - lip, chipField);
      const fine = vn(xc * 2.1, yc * 2.1) - 0.5;
      const chalkV = smooth(0.4, 0.8, vn(xc / 120 + 3, yc / 30 + 2)) * 0.7;
      const rustV = smooth(0.52, 0.8, vn(xc * 0.7 + 4, yc * 0.05 + 11)) * (face ? 0.12 : 0.5 * smooth(0.89, 1, t)) + bareV * 0.35;
      lightN(fine * 0.09, ny + fine * 0.05);
      let R; let G; let B;
      const m = (0.2 + 0.74 * LD) / flatPaint * (0.96 + 0.08 * vn(xc * 0.05, yc * 0.05));
      let pr = mix(P[0], CH[0], chalkV); let pg = mix(P[1], CH[1], chalkV); let pb = mix(P[2], CH[2], chalkV);
      pr = mix(pr, RUST[0], rustV); pg = mix(pg, RUST[1], rustV); pb = mix(pb, RUST[2], rustV);
      const sp = LS * 70 + LS2 * 16;
      R = (pr * m + envR() * 0.07 + sp) * ao; G = (pg * m + envG() * 0.07 + sp) * ao; B = (pb * m + envB() * 0.07 + sp) * ao;
      if (bareV > 0.01) {
        // bare metal under the paint: dark primer, and bright steel where the hand takes hold
        const bc = lerp3(PRIMER, STEEL, clamp(hand * 1.5));
        const m2 = 0.2 + 0.66 * LD; const s2 = (LS * 130 + LS2 * 40) * clamp(hand * 1.5);
        R = mix(R, (bc[0] * m2 + envR() * 0.25 + s2) * ao, bareV); G = mix(G, (bc[1] * m2 + envG() * 0.25 + s2) * ao, bareV); B = mix(B, (bc[2] * m2 + envB() * 0.25 + s2) * ao, bareV);
      }
      if (D0 > 0) {
        const upf = clamp(-ny, 0, 1); const gro = t > 0.86 ? 0.5 : 0;
        let a = D0 * (0.14 + 0.55 * upf + 0.4 * gro + 0.2) * (0.4 + 1.3 * vn(xc * 0.8 + 3, yc * 0.8 + 40)) * (0.6 + 0.8 * vn(xc * 0.02, yc * 0.07));
        a *= 1 - 0.85 * hand; a = clamp(a, 0, 0.85);
        const dd = (0.28 + 0.72 * Math.min(1, LD / FLAT)) * Math.sqrt(ao);
        R = mix(R, 134 * dd, a); G = mix(G, 120 * dd, a); B = mix(B, 100 * dd, a);
      }
      const o = (y * wpx + x) * 4; d[o] = f255(R); d[o + 1] = f255(G); d[o + 2] = f255(B); d[o + 3] = 255;
    }
    if (spend()) yield;
  }
  cx.putImageData(img, 0, 0);
  // the grip: two flanges bolted to the bar, a round bar standing off in front of them. Painted over with the rest; the top of the bar is worn bright where hands pull
  const hl = 70 * k; const rb = 7.2 * k; const rr = 13 * k; const mx = 16 * k;
  const bw = Math.round((hl * 2 + rr * 2 + mx * 2) * tex); const bh = Math.round((rr * 2 + mx * 2) * tex);
  const sp = mk(bw, bh); const sx = sp.getContext('2d'); const si = sx.createImageData(bw, bh); const sd = si.data;
  const cxm = bw / 2; const cym = bh / 2; const L = hl * tex; const RB = rb * tex; const RR = rr * tex;
  const col = [0, 0, 0];
  const shade = (nx, ny, base, f, sharp) => {
    lightN(nx, ny); const m = 0.18 + 0.74 * LD;
    col[0] = base[0] * m + envR() * f + LS * sharp; col[1] = base[1] * m + envG() * f + LS * sharp; col[2] = base[2] * m + envB() * f + LS * sharp;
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
          const ch = smooth(0.55, 0.8, vn(px * 0.3 + s * 9, py * 0.3)) * smooth(0.78, 0.95, uu); // the rim of the flange has lost its paint
          shade(tx, ty, lerp3(P, STEEL, ch), 0.2 + 0.2 * ch, 60 + 120 * ch);
          const dark = uu > 0.34 && uu < 0.4 ? 0.4 : 1;
          if (cc > cov) { cov = cc; R = col[0] * dark; G = col[1] * dark; B = col[2] * dark; }
        }
      }
      const ax = clamp(px, -L, L); const dxb = px - ax; const dist = Math.hypot(dxb, py);
      if (dist < RB + 0.5) {
        const cc = clamp(RB + 0.5 - dist, 0, 1); let tx = 0; let ty = tiltOf(clamp(py / RB, -1, 1));
        if (Math.abs(px) > L && dist > 0) { const tl = tiltOf(clamp(dist / RB, 0, 1)); tx = (dxb / dist) * tl; ty = (py / dist) * tl; }
        const worn = clamp(clamp(-ty * 1.2, 0, 1) * (0.4 + 0.8 * vn(px * 0.07, py * 0.2)) * smooth(0.2, 0.8, vn(px * 0.03 + 5, 1.5)) , 0, 1);
        const st = smooth(0.38, 0.7, worn);
        shade(tx, ty, lerp3(P, STEEL, st), 0.2 + 0.35 * st, 70 + 200 * st);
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

/** The wall of the shop in the opening: plaster, the two guide channels, the dark throat, and the painted lower wall. Also a second sheet laid over the painted words, so the plaster's pits show through the paint. */
function* bakeWall(g, tex) {
  const Wp = Math.round(g.W * tex); const Hp = Math.round(g.H * tex); const k = g.k;
  const d = new Uint8ClampedArray(Wp * Hp * 4); const pl = new Uint8Array(Wp * Hp); const ps = new Uint8Array(Wp * Hp);
  const ox = Math.ceil(g.railW * tex); const oy = Math.ceil(g.slotY * tex); const Pw = Math.floor((g.W - g.railW) * tex) - ox + 1; const Ph = Math.ceil(g.floorY * tex) - oy;
  const kk = new Uint8ClampedArray(Pw * Ph); const pk = new Uint8ClampedArray(Pw * Ph); const pa = new Uint8ClampedArray(Pw * Ph);
  const flatPlaster = 0.2 + 0.8 * FLAT; const flatPaint = 0.2 + 0.74 * FLAT;
  for (let y = 0; y < Hp; y++) {
    const yc = y / tex;
    for (let x = 0; x < Wp; x++) {
      const xc = x / tex; const i = y * Wp + x; const o = i * 4;
      if (yc >= g.floorY) {
        // the lower wall, painted with what was left in the pot: a ruled line along its top, scuffs from boots, dark where it meets the floor
        const sy = yc - g.floorY; const bot = g.H - yc; const bead = 1.8 * k;
        let nx = (vn(xc * 1.3, yc * 1.3) - 0.5) * 0.08; let ny = (vn(xc * 0.04, yc * 1.4) - 0.5) * 0.1;
        if (sy < bead) ny += -1.3 * Math.pow(1 - sy / bead, 1.1); else if (sy < bead * 2) ny += 1.1 * Math.pow(1 - (sy - bead) / bead, 1.2);
        lightN(nx, ny);
        const contact = 1 - 0.5 * Math.exp(-bot / (7 * k)); const scuff = smooth(0.74, 0.9, vn(xc * 0.05 + 3, yc * 0.5)) * 0.22 * smooth(0, 30 * k, bot); const damp = 1 - 0.15 * smooth(0.5, 0.85, vn(xc * 0.01, yc * 0.05));
        pl[i] = clamp(((0.2 + 0.74 * LD) / flatPaint) * contact * (1 - scuff) * damp * (0.95 + 0.1 * vn(xc * 0.02, yc * 0.2)) * 100, 1, 255);
        ps[i] = clamp((LS * 50 + LS2 * 12) * contact, 0, 255);
      } else if (xc < g.railW || xc > g.W - g.railW) {
        // guide channel: painted steel with rolled edges
        const left = xc < g.railW; const xe = left ? xc : g.W - xc; const inward = left ? 1 : -1; const w = g.railW;
        let nx = 0; let ny = (vn(xc * 1.4, yc * 1.4) - 0.5) * 0.08; let ao = 1;
        if (xe < 3 * k) nx = -inward * 1.4 * Math.pow(1 - xe / (3 * k), 1.2);
        else if (xe > w - 7 * k) { const s = (xe - (w - 7 * k)) / (7 * k); nx = inward * 1.7 * Math.pow(s, 1.4); ao = 1 - 0.75 * smooth(0.2, 1, s); }
        nx += (vn(xc * 1.5 + 4, yc * 1.5) - 0.5) * 0.08;
        lightN(nx, ny);
        const sh = 1 - 0.6 * Math.exp(-Math.max(0, yc - g.hoodH) / (16 * k)); const streak = 0.94 + 0.12 * vn(xc * 0.4, yc * 0.012);
        const dirtyBottom = 1 - 0.3 * 0.45 * smooth(g.floorY - 150 * k, g.floorY, yc) * (0.5 + vn(xc * 0.3, yc * 0.3));
        pl[i] = clamp(((0.2 + 0.74 * LD) / flatPaint) * streak * ao * sh * dirtyBottom * 88, 1, 255);
        ps[i] = clamp((LS * 60 + LS2 * 14) * ao * sh, 0, 255);
      } else if (yc < g.slotY) {
        d[o] = 11; d[o + 1] = 9; d[o + 2] = 7; d[o + 3] = 255;
      } else {
        // limewashed plaster, brushed on in wide strokes, pitted, stained below the box and damp near the floor
        const nxp = (vn(xc * 0.3 + 0.35, yc * 0.3) - vn(xc * 0.3 - 0.35, yc * 0.3)) * 0.3 + (vn(xc * 1.6, yc * 1.6) - 0.5) * 0.03; const nyp = (vn(xc * 0.3, yc * 0.3 + 0.35) - vn(xc * 0.3, yc * 0.3 - 0.35)) * 0.3 + (vn(xc * 1.6 + 7, yc * 1.6) - 0.5) * 0.03;
        lightN(nxp, nyp);
        const f = (0.2 + 0.8 * LD) / flatPlaster;
        const stroke = (vn(xc * 0.006 + yc * 0.002, yc * 0.045) - 0.5) * 0.08 + (vn(xc * 0.03, yc * 0.012 + 5) - 0.5) * 0.05;
        const mott = 0.95 + 0.1 * vn(xc / 230, yc / 230 + 7) + 0.03 * (vn(xc * 0.015, yc * 0.0015) - 0.5) + stroke;
        const pit = Math.max(smooth(0.86, 0.94, vn(xc * 0.85 + 11, yc * 0.85 + 5)), 0.6 * smooth(0.9, 0.96, vn(xc * 2.2, yc * 2.2)));
        const sh = (1 - 0.62 * Math.exp(-(yc - g.hoodH) / (30 * k))) * (1 - 0.42 * Math.exp(-(xc - g.railW) / (15 * k))) * (1 - 0.2 * Math.exp(-(g.W - g.railW - xc) / (7 * k))) * (1 - 0.3 * Math.exp(-(g.floorY - yc) / (16 * k)));
        const pool = 1 + 0.1 * Math.exp(-(Math.pow((xc - 0.14 * g.W) / (0.6 * g.W), 2) + Math.pow((yc - g.slotY) / (0.7 * g.H), 2)));
        const stain = 0.16 * smooth(0.6, 0.85, vn(xc * 0.02, yc * 0.0009 + 4)) * Math.exp(-(yc - g.hoodH) / (170 * k));
        const damp = 1 - 0.1 * smooth(g.floorY - 120 * k, g.floorY, yc) * (0.5 + vn(xc * 0.02, yc * 0.05));
        const gx = (xc - g.railW) / g.Wc; const gy = (yc - g.slotY) / (g.floorY - g.slotY);
        const wob = (vn(xc * 0.06, yc * 0.06) - 0.5) * 0.02;
        const inX = smooth(0.66 + wob, 0.665 + wob, gx) * (1 - smooth(0.93 + wob, 0.935 + wob, gx)); const inY = smooth(0.3 + wob, 0.305 + wob, gy) * (1 - smooth(0.68 + wob, 0.685 + wob, gy));
        const ghost = inX * inY; const holeD = Math.min(Math.hypot(gx - 0.675, gy - 0.325), Math.hypot(gx - 0.92, gy - 0.325), Math.hypot(gx - 0.675, gy - 0.66), Math.hypot(gx - 0.92, gy - 0.66)) * g.Wc;
        const hole = 1 - smooth(2.4 * k, 3.6 * k, holeD); const drip = ghost * smooth(0.55, 0.8, vn(xc * 0.5, yc * 0.02)) * 0.05 * smooth(0.4, 1, gy);
        const k0 = f * mott * (1 - 0.28 * pit) * sh * pool * damp * (1 - stain) * (1 + 0.075 * ghost - drip) * (1 - 0.5 * hole);
        const po = (y - oy) * Pw + (x - ox);
        const mt = 0.09 * smooth(0.45, 0.75, vn(xc * 0.011 + 3, yc * 0.011 + 9));
        if (po >= 0 && po < kk.length && x >= ox && x - ox < Pw) {
          kk[po] = k0 * 127.5; pa[po] = clamp(pit * 0.93 + mt, 0, 1) * 255; pk[po] = (1 - 0.28) * f * sh * mott * pool * 0.98 * 255;
        }
      }
    }
    if (spend()) yield;
  }
  return { Wp, Hp, d, pl, ps, ox, oy, Pw, Ph, kk, pk, pa };
}

/** Lay the colours on the baked light: limewash, the sheet of pits over the painted words, and the paint of the shutter on the channels and the lower wall. */
function composeWall(pre, plaster, P, wallC, paintC) {
  const { Wp, Hp, ox, oy, Pw, Ph, kk, pk, pa, pl, ps } = pre;
  const d = new Uint8ClampedArray(pre.d);
  for (let y = 0; y < Ph; y++) {
    let o = ((y + oy) * Wp + ox) * 4; const r0 = y * Pw;
    for (let x = 0; x < Pw; x++, o += 4) { const kv = kk[r0 + x] / 127.5; d[o] = f255(plaster[0] * kv); d[o + 1] = f255(plaster[1] * kv); d[o + 2] = f255(plaster[2] * kv); d[o + 3] = 255; }
  }
  for (let i = 0, o = 0, n = Wp * Hp; i < n; i++, o += 4) {
    const l = pl[i]; if (!l) continue; const L = l / 100; const S = ps[i];
    d[o] = f255(P[0] * L + S); d[o + 1] = f255(P[1] * L + S); d[o + 2] = f255(P[2] * L + S); d[o + 3] = 255;
  }
  if (wallC.width !== Wp || wallC.height !== Hp) { wallC.width = Wp; wallC.height = Hp; }
  wallC.getContext('2d').putImageData(new ImageData(d, Wp, Hp), 0, 0);
  const pd = new Uint8ClampedArray(Pw * Ph * 4);
  for (let i = 0, o = 0; i < Pw * Ph; i++, o += 4) { const kv = pk[i] / 255; pd[o] = f255(plaster[0] * kv); pd[o + 1] = f255(plaster[1] * kv); pd[o + 2] = f255(plaster[2] * kv); pd[o + 3] = pa[i]; }
  if (paintC.width !== Pw || paintC.height !== Ph) { paintC.width = Pw; paintC.height = Ph; }
  paintC.getContext('2d').putImageData(new ImageData(pd, Pw, Ph), 0, 0);
}

/** The box at the top: sheet steel painted like the shutter, with a rolled lower lip, two seams and a few dents. */
function* bakeHood(g, tex, c) {
  const Wp = Math.round(g.W * tex); const Hp = Math.round(g.hoodH * tex); const k = g.k; const P = c.paint; const CH = lerp3(P, CHALK, 0.36);
  const cv = mk(Wp, Hp); const cx = cv.getContext('2d'); const img = cx.createImageData(Wp, Hp); const d = img.data;
  const seams = [g.W * 0.31, g.W * 0.735]; const flatPaint = 0.2 + 0.74 * FLAT; const roll = 12 * k;
  const dents = []; for (let i = 0; i < 3; i++) dents.push({ x: g.W * (0.12 + 0.76 * hash(i, 41)), y: g.hoodH * (0.3 + 0.3 * hash(i, 42)), r: (12 + 14 * hash(i, 43)) * k, a: (hash(i, 44) - 0.5) * 2 });
  for (let y = 0; y < Hp; y++) {
    const yc = y / tex;
    for (let x = 0; x < Wp; x++) {
      const xc = x / tex; const o = (y * Wp + x) * 4;
      let nx = (vn(xc * 1.2, yc * 1.2) - 0.5) * 0.07; let ny = (vn(xc * 1.2 + 9, yc * 1.2) - 0.5) * 0.07 + (vn(xc * 0.03, yc * 1.4) - 0.5) * 0.09; let ao = 1; let thin = 0;
      if (yc < 5 * k) { const s = yc / (5 * k); ny += -1.5 * Math.pow(1 - s, 1.2); thin = 1 - s; }
      if (yc > g.hoodH - roll) { const s = (yc - (g.hoodH - roll)) / roll; ny += -1.7 * Math.cos(Math.PI * s); ao *= 1 - 0.55 * smooth(0.55, 1, s); }
      const ex = Math.min(xc, g.W - xc);
      if (ex < 11 * k) { const s = 1 - ex / (11 * k); nx += (xc < g.W / 2 ? -1 : 1) * 1.4 * Math.pow(s, 1.3); }
      let seamD = 99;
      for (const sx of seams) { const gx = (xc - sx) / (1.3 * k); seamD = Math.min(seamD, Math.abs(gx)); if (Math.abs(gx) < 1 && yc > 5 * k && yc < g.hoodH - roll) { nx += -gx * 1.2; ao *= 0.5 + 0.5 * Math.abs(gx); } }
      for (const dn of dents) { const dxx = xc - dn.x; const dy = yc - dn.y; const rr = (dxx * dxx + dy * dy) / (dn.r * dn.r); if (rr > 6) continue; const e = dn.a * Math.exp(-rr) * 0.5; nx += (-e * dxx / dn.r) * 1.1; ny += (-e * dy / dn.r) * 1.1; }
      lightN(nx, ny);
      const m = (0.2 + 0.74 * LD) / flatPaint;
      const xf = xc / g.W; const pool = Math.exp(-Math.pow((xf - 0.05) / 0.7, 2));
      const chalkV = clamp(0.28 * pool + 0.6 * smooth(0.42, 0.82, vn(xc / 170 + 2, yc / 40 + 3)), 0, 1) * 0.8;
      const chipField = vn(xc * 0.5 + 5, yc * 0.5) * 0.5 + vn(xc * 2.3, yc * 2.3) * 0.5;
      const bareV = smooth(0.8 - 0.2 * thin, 0.84 - 0.2 * thin, chipField);
      const rustV = clamp(smooth(0.52, 0.8, vn(xc * 0.8 + 3, yc * 0.04 + 7)) * smooth(0.45, 1, yc / g.hoodH) * 0.5 + smooth(2.5 * k, 0.4 * k, seamD * 1.3 * k) * 0.3 + bareV * 0.4, 0, 1);
      let pr = mix(P[0], CH[0], chalkV); let pg = mix(P[1], CH[1], chalkV); let pb = mix(P[2], CH[2], chalkV);
      pr = mix(pr, RUST[0], rustV); pg = mix(pg, RUST[1], rustV); pb = mix(pb, RUST[2], rustV);
      const streak = 0.94 + 0.12 * vn(xc * 0.35 + 3, yc * 0.012); const sp = LS * 80 + LS2 * 20;
      let R = (pr * m * streak + envR() * 0.08 + sp) * ao; let G = (pg * m * streak + envG() * 0.08 + sp) * ao; let B = (pb * m * streak + envB() * 0.08 + sp) * ao;
      if (bareV > 0.01) { const m2 = 0.2 + 0.66 * LD; R = mix(R, (PRIMER[0] * m2 + envR() * 0.25 + LS * 60) * ao, bareV); G = mix(G, (PRIMER[1] * m2 + envG() * 0.25 + LS * 60) * ao, bareV); B = mix(B, (PRIMER[2] * m2 + envB() * 0.25 + LS * 60) * ao, bareV); }
      const dust = 0.22 * clamp(-ny, 0, 1) * (0.4 + vn(xc * 0.6, yc * 0.6));
      R = mix(R, 130 * (0.4 + 0.6 * LD), dust); G = mix(G, 116 * (0.4 + 0.6 * LD), dust); B = mix(B, 96 * (0.4 + 0.6 * LD), dust);
      d[o] = f255(R); d[o + 1] = f255(G); d[o + 2] = f255(B); d[o + 3] = 255;
    }
    if (spend()) yield;
  }
  cx.putImageData(img, 0, 0);
  return cv;
}

// =====================================================================================================================================
//  The part
// =====================================================================================================================================
const EXTRA = 3;             // spare slats always wound on the drum, so the throat is never empty
const DEFAULT_LINKS = 'Paint, Tools, Locks, Garden, Hire';
const RULES = [
  'M1 4.6C26 3.2 62 4.2 98 3.7 140 3.2 176 4 199 4.4L199 5.2C170 6.2 132 6 96 6.6 58 7.2 24 6.4 2 7.4Z',
  'M2 5C30 3.6 58 3.9 100 4.4 146 4.9 172 3.6 198 3.8L198 4.7C172 5.6 142 6.3 100 6 56 5.7 30 6.8 1 7.2Z',
  'M1 3.8C34 4.6 70 3.4 104 4 144 4.6 174 5.2 199 4.6L199 5.6C168 6.2 140 5.4 102 6 64 6.6 28 7.4 2 6.6Z',
  'M2 4.2C28 3.4 66 4.6 100 4.1 138 3.6 170 3.2 198 4.2L199 5.1C172 5.8 136 6.6 98 6.4 62 6.2 26 7 1 6.8Z',
  'M1 5.2C32 3.8 64 3.6 102 4.3 142 5 172 4.2 199 3.6L199 4.6C174 5.8 140 6 100 6.2 60 6.4 30 7 2 7.6Z',
];

export function mount(root, options = {}) {
  let o = { links: DEFAULT_LINKS, slat: 22, dust: 45, rattle: 60, ...options };
  const q = (s) => root.querySelector(`.mt-shutter-menu__${s}`);
  const wallC = q('wall'); const wordsC = q('words'); const paintC = q('paint'); const curtC = q('curtain'); const pull = q('pull'); const hood = q('hood'); const hoodC = q('hoodpaint');
  const panel = q('open'); const nav = q('nav'); const ul = q('links'); const sr = q('sr'); const nameEl = q('name');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });
  const original = { links: ul.cloneNode(true), sr: sr.textContent, wrap: nameEl.getAttribute('data-wrap') };
  const cc = curtC.getContext('2d');
  const written = ['--u', '--open-h', '--period', '--hood-h', '--rail-w', '--rail-h', '--slot-y', '--floor-y', '--curtain-top', '--curtain-h', '--nav-x', '--nav-top', '--nav-bottom', '--link-size', '--word'];

  // ---- geometry, colours, the chain ------------------------------------------------------------------------------------------------
  let g = null; let col = { plaster: [220, 197, 184], paint: [71, 84, 46], letter: [232, 236, 233], word: [71, 84, 46], fleck: 'rgb(150 160 120)', title: '', dust: 0.45 };
  let sheet = null; let rail = null; let tex = 1; let dprD = 1;
  let zinc = null; let wallPre = null; let wordL = null; const zincCache = []; let railToken = 0; let railTimer = 0; let allDone = false; let wordsKey = '';
  let N = 0; let bc = null; let bt = null; let u = null; let v = null; let hiJ = null; let lat = null; let clat = null; let uR = 0; let vR = 0; let uMin = 0; let uMax = 0; let uPin = 0;
  let isOpen = false; let mode = 'rest'; let drag = null; let tilt = 0; let tiltV = 0;
  let coastDir = 1; let cG = 1100; let cC = 1.5; let soft = false; let easeFrom = 0; let easeTo = 0; let easeT = 0; let easeDur = 1; let dragU = 0; let peekTarget = 0; let vEma = 0;
  let wantOpen = false; let lastClip = ''; let hy = 0; let hv = 0; let frameId = 0; let last = 0; let seen = true; let frameNo = 0; let alive = true; let ready = false;
  const bits = []; let bakeToken = 0; let bakeTimer = 0; let resizeTimer = 0;
  const rat = () => clamp(Number(o.rattle) / 100, 0, 1);

  const texOf = (gg) => { let t = Math.min(1.5, window.devicePixelRatio || 1); if (gg.W * gg.H * t * t > 3.2e6) t = Math.max(1, Math.sqrt(3.2e6 / (gg.W * gg.H))); return t; };
  const capNow = () => Math.floor((window.innerHeight - 16) / 40) * 40;
  function geometry() {
    const W = root.clientWidth; const Hc = root.clientHeight;
    const k = clamp(Math.min(Hc / 300, W / 640), 0.5, 1.45);
    const hoodH = Math.round(52 * k); const R = Math.round(22 * k); const railW = Math.round(22 * k); const sillH = Math.round(44 * k); const railH = Math.round(40 * k);
    const slotY = hoodH + R; const Ho = Hc - slotY; const Wc = W - 2 * railW;
    const nominal = clamp(Number(o.slat) || 22, 12, 40) * k * 0.8;
    const vis = Math.max(3, Math.round((Ho - railH) / (nominal * 1.08)));
    const pitch = (Ho - railH) / (vis * 1.08); const slack = pitch * 0.08;
    const top0 = hoodH - Math.round(10 * k); const bottom = Hc + Math.round(42 * k);
    // the wall behind grows over the page: as tall as its words want, no taller than the window
    const navTop = slotY + railH + Math.round(20 * k); const navPad = sillH + Math.round(18 * k); const n = Math.max(1, words().length);
    const want = clamp(Math.round(200 * k), 64, 240); const cap = capNow();
    const H = Math.max(Hc + 80, Math.min(navTop + n * want + navPad, Math.max(cap, navTop + n * 36 + navPad)));
    return { W, H, Hc, cap, k, hoodH, R, railW, sillH, railH, slotY, floorY: H - sillH, Ho, Wc, vis, pitch, slack, E: EXTRA, N: vis + EXTRA, bent: vis >= 3 ? EXTRA + Math.max(1, Math.round(vis * 0.42)) : -1, top0, curtainH: bottom - top0, handleX: Wc * 0.64 };
  }
  /** The colours of the page and of the paint. The words on the wall are in the shutter's own paint when that can be read on the plaster. */
  function readColours() {
    const s = getComputedStyle(root);
    const plaster = rgbOf(s.getPropertyValue('--plaster'), col.plaster); const paint = rgbOf(s.getPropertyValue('--paint'), col.paint); const letter = rgbOf(s.getPropertyValue('--letter'), col.letter);
    let word = paint;
    if (!s.getPropertyValue('--mt-ink').trim()) {
      const dark = lum(plaster) > lum(paint);
      for (let i = 0; i < 12 && contrast(word, plaster) < 5; i++) word = dark ? lerp3(word, [10, 10, 8], 0.14) : lerp3(word, [250, 248, 240], 0.14);
      if (contrast(word, plaster) < 5) word = dark ? [20, 20, 16] : [244, 242, 234];
      root.style.setProperty('--word', `rgb(${word.map(Math.round).join(' ')})`);
    } else root.style.removeProperty('--word');
    const fl = lerp3(paint, CHALK, 0.3);
    col = { plaster, paint, letter, word, fleck: `${Math.round(fl[0])},${Math.round(fl[1])},${Math.round(fl[2])}`, title: nameEl.textContent, dust: clamp(Number(o.dust) / 100, 0, 1) };
  }

  /** Every joint has its own play: some slats hang loose, others sit close, and the slat above the bent one barely holds. */
  function initChain() {
    N = g.N; bc = new Float64Array(N); bt = new Float64Array(N); u = new Float64Array(N + 1); v = new Float64Array(N + 1); clat = new Float32Array(N); hiJ = new Float64Array(N); lat = new Float32Array(N);
    let sum = 0; const w = new Float64Array(N);
    for (let j = 0; j < N; j++) { w[j] = 0.35 + 1.3 * hash(j * 5 + 1, 77); if (j === g.bent - 1) w[j] = 2.6; if (j === g.bent) w[j] = 0.2; sum += w[j]; }
    for (let j = 0; j < N; j++) { hiJ[j] = g.pitch + (w[j] / sum) * N * g.slack; lat[j] = (hash(j * 3 + 5, 31) - 0.5) * 1.7 * g.k; }
    uMin = 0; uMax = g.vis * (g.pitch + g.slack); uPin = -g.E * (g.pitch + g.slack);
    if (isOpen) restOpen(); else restClosed();
  }
  function restClosed() { u[0] = uPin; for (let i = 0; i < N; i++) u[i + 1] = u[i] + hiJ[i]; uR = uMax; u[N] = uR; v.fill(0); vR = 0; tilt = 0; tiltV = 0; }
  function restOpen() { uR = uMin; u[N] = uR; for (let i = 0; i < N; i++) u[i] = uMin - (N - i) * g.pitch; v.fill(0); vR = 0; tilt = 0; tiltV = 0; }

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
    try { fitLinksNow(); paintWords(); } finally { root.removeAttribute('data-measure'); }
  }
  /** The menu words are painted into a canvas in the box their link has, and the text of the link stays underneath for the keyboard and the reader. */
  function paintWords() {
    if (!g || !ready) return;
    const navW = nav.clientWidth; const navH = nav.clientHeight; if (navW < 10 || navH < 10) return;
    const key = `${words().join('|')}|${col.word}|${navW}|${navH}|${tex}|${root.style.getPropertyValue('--link-size')}`;
    if (key === wordsKey) { mark('words'); return; }
    wordsKey = key;
    const W = Math.round(navW * tex); const H = Math.round(navH * tex);
    if (wordsC.width !== W || wordsC.height !== H) { wordsC.width = W; wordsC.height = H; }
    const c = wordsC.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, W, H);
    for (const a of ul.querySelectorAll('a')) {
      const wd = a.querySelector('.mt-shutter-menu__word'); const text = wd.querySelector('.mt-shutter-menu__text').textContent.trim().toUpperCase(); if (!text) continue;
      const cs = getComputedStyle(wd); const sz = parseFloat(a.style.getPropertyValue('--sz')) || 1; const tilt = ((parseFloat(a.style.getPropertyValue('--tilt')) || 0) * Math.PI) / 180;
      const x = a.offsetLeft + wd.offsetLeft; const y = a.parentElement.offsetTop + a.offsetTop + wd.offsetTop; const bw = wd.offsetWidth; const bh = wd.offsetHeight;
      const P = { x, y, bw, bh, size: parseFloat(cs.fontSize) || 40, ls: parseFloat(cs.letterSpacing) || 0, sz, seed: [...text].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) | 0, 3) };
      const W1 = inkWord(text, P, tex, col.word);
      c.save(); c.translate(x * tex, (y + 0.64 * bh) * tex); c.rotate(tilt); c.drawImage(W1.cv, -W1.pad, -(W1.pad + 0.64 * bh * sz * tex)); c.restore();
    }
    mark('words');
  }
  function fitLinksNow() {
    const items = [...ul.children]; const n = Math.max(1, items.length);
    const rowH = nav.clientHeight / n; const navW = nav.clientWidth;
    const s0 = 100;
    root.style.setProperty('--link-size', `${s0}px`);
    let widest = 1; for (const w of ul.querySelectorAll('.mt-shutter-menu__word')) widest = Math.max(widest, w.offsetWidth);
    const byWidth = (navW * 0.86) / (widest / s0) / 1.07;
    const size = Math.max(14, Math.min(rowH * 1.08, byWidth));
    root.style.setProperty('--link-size', `${size.toFixed(2)}px`);
    // each word starts where its painter happened to stand: the free room is shared out by the word, not by the row
    for (const a of ul.querySelectorAll('.mt-shutter-menu__link')) {
      const w = a.querySelector('.mt-shutter-menu__word'); const own = (w.offsetWidth / s0) * size * 1.07 + 22 * g.k; const free = Math.max(0, navW - own);
      a.style.setProperty('--dx', `${(free * Number(a.getAttribute('data-at') || 0)).toFixed(1)}px`);
    }
  }
  function placeStill() { // the shutter drawn in CSS shows the name about where the painted one will have it
    const text = nameEl.textContent.trim().toUpperCase(); if (!text || !g) return; const F = fitWord(g, text); const s = root.style;
    s.setProperty('--name-size', `${F.size.toFixed(2)}px`); s.setProperty('--name-x', `${F.left.toFixed(2)}px`); s.setProperty('--name-y', `${F.top.toFixed(2)}px`); s.setProperty('--name-w', `${(g.Wc * 0.9).toFixed(1)}px`);
  }
  function markReady() { root.setAttribute('data-ready', ''); if (wantOpen) { wantOpen = false; openIt(); } }
  function fitName() {
    if (!g) return;
    placeStill();
    nameEl.removeAttribute('data-wrap'); let size = 27 * g.k; const min = Math.max(11, 15 * g.k);
    nameEl.style.fontSize = `${size}px`;
    while (nameEl.scrollWidth > nameEl.clientWidth + 1 && size > min) { size -= 1; nameEl.style.fontSize = `${size}px`; }
    if (nameEl.scrollWidth > nameEl.clientWidth + 1) nameEl.setAttribute('data-wrap', '');
  }

  function words() {
    const list = String(o.links ?? '').split(',').map((w) => w.trim()).filter(Boolean).slice(0, 6);
    return list.length ? list : DEFAULT_LINKS.split(', ');
  }
  /** Every word is painted on its own: a little slanted, started a little further in, a little wider or narrower. The same word is always painted the same way. */
  function buildLinks() {
    const list = words(); const frag = document.createDocumentFragment();
    list.forEach((w, i) => {
      const li = document.createElement('li'); const a = document.createElement('a'); a.className = 'mt-shutter-menu__link'; a.href = `#${w.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `link-${i + 1}`}`;
      const seed = [...w].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) | 0, 7 + i * 13); const h = (n) => hash(seed, n);
      a.setAttribute('data-at', (h(1) * 0.5).toFixed(3)); a.style.setProperty('--tilt', `${((h(2) - 0.5) * 0.9).toFixed(2)}deg`); a.style.setProperty('--sz', (0.95 + h(3) * 0.1).toFixed(3)); a.style.setProperty('--ls', `${(0.012 + h(4) * 0.04).toFixed(3)}em`);
      const word = document.createElement('span'); word.className = 'mt-shutter-menu__word'; const txt = document.createElement('span'); txt.className = 'mt-shutter-menu__text'; txt.textContent = w; word.append(txt);
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('class', 'mt-shutter-menu__rule'); svg.setAttribute('viewBox', '0 0 200 10'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path'); path.setAttribute('d', RULES[Math.floor(h(5) * RULES.length) % RULES.length]); svg.append(path); word.append(svg);
      a.append(word); li.append(a); frag.append(li);
    });
    ul.replaceChildren(frag);
  }

  // ---- baking, in slices ----------------------------------------------------------------------------------------------------------------
  function mark(name) { if (!bits.includes(name)) bits.push(name); root.setAttribute('data-baked', bits.join(' ')); }
  const still = () => ({ ...col, dust: 0.45 });
  const useZinc = (Z) => { zinc = Z; sheet = { cv: Z.out, rs: Z.rs }; paintSheet(Z, col.paint); wordL = makeWord(Z, g, tex, col.title, col.letter); composeSheet(Z, col.dust, wordL); };
  const putHood = (h) => { hoodC.width = h.width; hoodC.height = h.height; hoodC.getContext('2d').drawImage(h, 0, 0); mark('hood'); };
  const hoodCache = []; const railCache = []; const wallCache = [];
  const keysOf = (gg, tx) => ({
    hood: `${gg.W}|${gg.hoodH}|${gg.k}|${tx}|${col.paint}`, rail: `${gg.Wc}|${gg.railH}|${gg.k}|${tx}|${col.paint}|${col.dust}`,
    sheet: `${gg.Wc}|${gg.vis}|${gg.pitch.toFixed(2)}|${gg.k}|${tx}`, wall: `${gg.W}|${gg.H}|${gg.slotY}|${gg.railW}|${gg.k}|${tx}`,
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
      const h = yield* memo(hoodCache, K.hood, function* () { return yield* bakeHood(gg, tx, still()); }); if (!keep()) return;
      putHood(h);
      const railR = yield* memo(railCache, K.rail, function* () { return yield* bakeRail(gg, tx, { ...col }); }); if (!keep()) return; rail = railR;
    }
    const Z = yield* memo(zincCache, K.sheet, function* () { return yield* bakeSheet(gg, tx); }); if (!keep()) return;
    useZinc(Z); mark('sheet'); wake();
    if (what === 'all') {
      const w = yield* memo(wallCache, K.wall, function* () { return yield* bakeWall(gg, tx); }); if (!keep()) return;
      wallPre = w; composeWall(w, col.plaster, col.paint, wallC, paintC); mark('wall'); allDone = true; markReady();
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
  /** The box and the bar are small, so they are made again whenever the paint or the dust changes. */
  function remakeSmall() {
    if (!g || !ready) return;
    const token = ++railToken; clearTimeout(railTimer);
    const gen = (function* () { const h = yield* bakeHood(g, tex, still()); const r = yield* bakeRail(g, tex, { ...col }); return { h, r }; }());
    const run = () => {
      if (token !== railToken || !alive) return;
      sched.until = performance.now() + 9;
      const r = gen.next();
      if (r.done) { putHood(r.value.h); rail = r.value.r; draw(); return; }
      railTimer = setTimeout(run, 0);
    };
    railTimer = setTimeout(run, 0);
  }
  function fresh(all) {
    if (!alive) return;
    const relayout = layout(); if (!relayout) return;
    const K = keysOf(g, tex); const hit = cached(hoodCache, K.hood) && cached(railCache, K.rail) && cached(zincCache, K.sheet) && cached(wallCache, K.wall);
    if (!hit) { wordsKey = ''; bits.length = 0; root.removeAttribute('data-baked'); root.removeAttribute('data-ready'); sheet = null; rail = null; zinc = null; wallPre = null; wordL = null; }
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
    if (!calm.matches) tiltV += (Math.random() - 0.5) * speed * 0.000045 * (0.3 + r);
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
    const lo = g.pitch; const r = rat(); const e = 0.04 + 0.4 * r; const ePin = 0.08 + 0.22 * r;
    for (let j = 0; j < N; j++) {
      const hi = hiJ[j]; const d = u[j + 1] - u[j]; const rel = v[j + 1] - v[j]; bc[j] = 0; bt[j] = 0;
      if (d <= lo + 1e-3 && rel < -30) { bc[j] = -e * rel; clat[j] = Math.min(1, clat[j] + -rel / 600); }
      else if (d >= hi - 1e-3 && rel > 30) { bt[j] = -e * rel; clat[j] = Math.min(1, clat[j] + rel / 600); }
    }
    for (let it = 0; it < 22; it++) {
      for (let n = 0; n < N; n++) {
        const j = it & 1 ? N - 1 - n : n; const wj = 1; const wk = j + 1 === N ? 0 : 1; const ws = wj + wk; const hi = hiJ[j];
        const d = u[j + 1] - u[j]; const rel = v[j + 1] - v[j];
        if (d <= lo + 1e-4) { if (rel < bc[j]) { const jn = (bc[j] - rel) / ws; v[j] -= jn * wj; v[j + 1] += jn * wk; } }
        else if (d >= hi - 1e-4) { if (rel > bt[j]) { const jn = (rel - bt[j]) / ws; v[j] += jn * wj; v[j + 1] -= jn * wk; } }
      }
      if (u[0] >= uPin - 1e-4 && v[0] > 0) { const sp = v[0]; v[0] = -sp * ePin; clat[0] = Math.min(1, clat[0] + sp / 600); }
    }
    for (let it = 0; it < 4; it++) {
      for (let n = 0; n < N; n++) {
        const j = it & 1 ? N - 1 - n : n; const wk = j + 1 === N ? 0 : 1; const ws = 1 + wk; const d = u[j + 1] - u[j]; const hi = hiJ[j];
        if (d < lo) { const c = lo - d; u[j] -= (c * 1) / ws; u[j + 1] += (c * wk) / ws; } else if (d > hi) { const c = d - hi; u[j] += (c * 1) / ws; u[j + 1] -= (c * wk) / ws; }
      }
      if (u[0] > uPin) u[0] = uPin;
    }
  }
  function step(dt) {
    const n = Math.max(1, Math.ceil(dt * 480)); const h = dt / n; const gs = 1900 * g.k; const amp = 0.35 + 0.65 * rat();
    for (let s = 0; s < n; s++) {
      control(h);
      for (let i = 0; i < N; i++) {
        const gw = clamp((u[i] + g.pitch) / g.pitch, 0, 1);
        v[i] += gs * gw * h; v[i] *= 1 - (0.9 + 7 * (1 - gw)) * h; u[i] += v[i] * h;
      }
      u[N] = uR; v[N] = vR;
      solve(h);
      hv += (-3200 * hy - 26 * hv) * h; hy += hv * h;
      // the bar is pulled at the grip, not in the middle: the far end lags and the whole curtain leans
      const tg = clamp(vR * 0.000085, -0.009, 0.009) * amp; tiltV += (180 * (tg - tilt) - 13 * tiltV) * h; tilt += tiltV * h;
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
    if (parts.length || Math.abs(hy) > 0.02 || Math.abs(hv) > 0.5 || Math.abs(tilt) > 0.0002 || Math.abs(tiltV) > 0.01) return false;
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
    const w = g.Wc; const h = g.curtainH; const c = cc; const k = g.k; const hxp = g.handleX;
    const flat = () => c.setTransform(dprD, 0, 0, dprD, 0, 0);
    const lean = (s) => c.setTransform(dprD, s * dprD, 0, dprD, 0, -s * hxp * dprD); // the curtain leans about the grip
    flat(); c.clearRect(0, 0, w, h);
    const sy = g.slotY - g.top0; const R = g.R; const pitch = g.pitch;
    const railTop = sy + uR; const railBot = railTop + g.railH; const lipY = g.hoodH - g.top0;
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'medium';
    c.fillStyle = '#0b0907'; c.fillRect(0, 0, w, Math.min(h, railTop + 2));
    const snap = (y) => Math.round(y * dprD) / dprD;
    const sw = sheet.cv.width; const rs = sheet.rs; const rows = Math.max(1, Math.floor(sheet.cv.height / rs)); const r = rat(); const jit = 1.9 * k * r; const K = 8;
    const mapU = (x) => (x >= 0 ? x : -R * Math.sin(Math.min(Math.PI / 2, -x / R)));
    const xa = w * 0.3;
    for (let i = 0; i < N; i++) {
      const ui = u[i]; const bot = ui + pitch;
      if (bot < -R * 1.58 || ui > uR) continue;
      const jx = lat[i] + (clat[i] > 0.01 ? (hash(i * 7 + frameNo, 13) - 0.5) * 2 * clat[i] * jit : 0);
      if (ui >= 0) {
        const sl = tilt * clamp(ui / Math.max(1, uR)); if (Math.abs(sl) > 2e-4) lean(sl); else flat();
        const y0 = snap(sy + ui); const y1 = snap(sy + bot);
        if (i === g.bent) { // the bent slat: its right part hangs lower, and the paint on it goes with it
          const sw2 = 12 * k;
          for (let x0 = 0; x0 < w; x0 += sw2) {
            const xw = Math.min(sw2, w - x0); const xm = x0 + xw / 2; const dy = 2.6 * k * smooth(xa - 3 * k, xa + 5 * k, xm) + Math.max(0, xm - xa) * 0.0014;
            c.drawImage(sheet.cv, (x0 / w) * sw, (i % rows) * rs, (xw / w) * sw, rs, x0 + jx, y0 + dy, xw + 0.6, y1 - y0);
          }
        } else c.drawImage(sheet.cv, 0, (i % rows) * rs, sw, rs, jx, y0, w, y1 - y0);
      } else {
        flat();
        for (let b = 0; b < K; b++) {
          const ua = ui + (pitch * b) / K; const ub = ui + (pitch * (b + 1)) / K;
          if (-ua > R * Math.PI / 2 + 0.01 && -ub > R * Math.PI / 2 + 0.01) continue;
          const ya = sy + mapU(ua); const yb = sy + mapU(ub); const dh = yb - ya; if (dh <= 0.02) continue;
          c.drawImage(sheet.cv, 0, (i % rows) * rs + (rs * b) / K, sw, rs / K, jx, ya, w, dh + 0.35);
          const phi = clamp(-(ua + ub) / 2 / R, 0, Math.PI / 2); const a = 1 - (0.2 + 0.8 * Math.pow(Math.cos(phi), 1.3));
          if (a > 0.01) { c.fillStyle = `rgba(6,5,4,${a.toFixed(3)})`; c.fillRect(jx, ya, w, dh + 0.35); }
        }
      }
    }
    if (Math.abs(tilt) > 2e-4) lean(tilt); else flat();
    c.drawImage(rail.cv, 0, 0, rail.cv.width, rail.cv.height, 0, snap(railTop), w, g.railH);
    flat();
    // shade from the box above, from the left guide, and a touch of occlusion at the right guide
    const extent = Math.min(railBot, sy + 36 * k);
    let gr = c.createLinearGradient(0, lipY, 0, sy + 36 * k);
    gr.addColorStop(0, 'rgba(6,5,4,.94)'); gr.addColorStop(Math.max(0.01, (sy - lipY) / (sy + 36 * k - lipY)), 'rgba(6,5,4,.5)'); gr.addColorStop(1, 'rgba(6,5,4,0)');
    c.fillStyle = gr; c.fillRect(0, 0, w, extent);
    gr = c.createLinearGradient(0, 0, 15 * k, 0); gr.addColorStop(0, 'rgba(6,5,4,.62)'); gr.addColorStop(1, 'rgba(6,5,4,0)'); c.fillStyle = gr; c.fillRect(0, 0, 15 * k, railBot);
    gr = c.createLinearGradient(w - 6 * k, 0, w, 0); gr.addColorStop(0, 'rgba(6,5,4,0)'); gr.addColorStop(1, 'rgba(6,5,4,.4)'); c.fillStyle = gr; c.fillRect(w - 6 * k, 0, 6 * k, railBot);
    // the curtain throws its shadow on whatever is below: the painted words
    gr = c.createLinearGradient(0, railBot, 0, railBot + 36 * k);
    gr.addColorStop(0, 'rgba(6,5,4,.62)'); gr.addColorStop(0.16, 'rgba(6,5,4,.36)'); gr.addColorStop(1, 'rgba(6,5,4,0)');
    const up = clamp((uMax - uR) / (20 * k)); if (up > 0) { c.globalAlpha = up; c.fillStyle = gr; c.fillRect(0, railBot, w, Math.min(36 * k, h - railBot)); c.globalAlpha = 1; } // shut, the whole bar throws one shadow on the page: see ::after
    for (const p of parts) {
      const f = p.life / p.max;
      if (p.kind === 'puff') { c.fillStyle = `rgba(150,138,120,${(0.3 * (1 - f) * (1 - f)).toFixed(3)})`; c.beginPath(); c.arc(p.x, p.y, p.size, 0, Math.PI * 2); c.fill(); }
      else { c.fillStyle = `rgba(${col.fleck},${(0.9 * (1 - f)).toFixed(3)})`; c.fillRect(p.x, p.y, p.size, p.size * 1.5); }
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
    if (awake() && seen) frameId = requestAnimationFrame(frame); else { v.fill(0); clat.fill(0); tilt = 0; tiltV = 0; prevU = null; draw(); }
  }
  function wake() { calmN = 0; if (!frameId && seen && alive) { last = performance.now(); frameId = requestAnimationFrame(frame); } }

  // ---- states, focus, the commands --------------------------------------------------------------------------------------------------
  const setState = (s) => { root.setAttribute('data-state', s); };
  function syncA11y() {
    nav.inert = !isOpen; pull.setAttribute('aria-expanded', String(isOpen)); sr.textContent = isOpen ? 'Close the menu' : 'Open the menu'; root.classList.toggle('is-open', isOpen);
  }
  function arrived(openEnd) {
    mode = 'rest'; vR = 0;
    if (openEnd) { setState('open'); const a = ul.querySelector('a'); const ae = document.activeElement; if (isOpen && a && (ae === document.body || ae === pull || root.contains(ae))) a.focus({ preventScroll: true }); }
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
    if (nav.contains(document.activeElement)) pull.focus({ preventScroll: true });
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
      isOpen = false; syncA11y(); if (nav.contains(document.activeElement)) pull.focus({ preventScroll: true }); startFall(Math.max(0, vel), true);
    }
    wake();
  }

  // ---- pointer ---------------------------------------------------------------------------------------------------------------------
  on(pull, 'pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    root.setAttribute('data-by', 'pointer');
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

  // ---- the keyboard ----------------------------------------------------------------------------------------------------------------
  on(pull, 'click', (e) => { if (e.detail !== 0) return; if (isOpen) closeIt(); else openIt(); }); // a pointer has already been dealt with above
  on(document, 'keydown', () => root.setAttribute('data-by', 'key'));
  on(pull, 'keydown', (e) => {
    if (e.key === 'ArrowUp') { e.preventDefault(); openIt(); } else if (e.key === 'ArrowDown') { e.preventDefault(); closeIt(); }
  });
  on(document, 'keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen) return;
    const a = document.activeElement; if (!(root.contains(a) || a === document.body)) return;
    e.preventDefault(); const inside = root.contains(a); closeIt(); if (inside) pull.focus({ preventScroll: true });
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
  readColours();
  buildLinksIfNeeded(true);
  const fonts = document.fonts.load('800 40px "Big Shoulders"').catch(() => []);
  layout(); fitName(); fitLinks();
  fonts.then(() => { if (!alive) return; ready = true; readColours(); fitName(); fitLinks(); rebake('all'); });

  return {
    update(next) {
      const before = { links: String(o.links) }; const was = { ...col };
      o = { ...o, ...next };
      readColours();
      if (String(o.links) !== before.links) buildLinksIfNeeded(false);
      if (!g) return;
      const same = (a, b) => a.join() === b.join();
      fitName(); fitLinks();
      const repaint = !same(was.paint, col.paint);
      if (!same(was.plaster, col.plaster) || repaint) { if (wallPre) composeWall(wallPre, col.plaster, col.paint, wallC, paintC); }
      if (repaint || was.dust !== col.dust) remakeSmall();
      if (zinc && (repaint || !same(was.letter, col.letter) || was.title !== col.title)) { paintSheet(zinc, col.paint); wordL = makeWord(zinc, g, tex, col.title, col.letter); composeSheet(zinc, col.dust, wordL); }
      else if (zinc && was.dust !== col.dust) composeSheet(zinc, col.dust, wordL);
      draw(); wake();
    },
    replay() { if (!g) return; snapTo(false); setTimeout(() => { if (alive) openIt(); }, 60); },
    destroy() {
      alive = false; off.abort(); sight.disconnect(); sizer.disconnect(); cancelAnimationFrame(frameId); frameId = 0; clearTimeout(bakeTimer); clearTimeout(railTimer); clearTimeout(resizeTimer); bakeToken++; railToken++; zincCache.length = 0; hoodCache.length = 0; railCache.length = 0; wallCache.length = 0; zinc = null; wallPre = null; wordL = null; sheet = null; rail = null;
      ul.replaceWith(original.links); sr.textContent = original.sr; nameEl.removeAttribute('data-wrap'); nameEl.style.fontSize = '';
      nav.inert = true; pull.setAttribute('aria-expanded', 'false');
      root.classList.remove('is-open', 'is-dragging'); root.removeAttribute('data-peek'); root.removeAttribute('data-by'); root.removeAttribute('data-baked'); root.removeAttribute('data-ready'); root.setAttribute('data-state', 'shut'); panel.style.clipPath = ''; for (const n of ['--edge', '--name-size', '--name-x', '--name-y', '--name-w']) root.style.removeProperty(n);
      for (const n of written) root.style.removeProperty(n);
      pull.style.transform = ''; hood.style.transform = '';
      for (const cv of [wallC, wordsC, paintC, curtC, hoodC]) { cv.removeAttribute('width'); cv.removeAttribute('height'); }
    },
  };
}
