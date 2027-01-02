const TAU = Math.PI * 2;
const MAX_LINKS = 6;
const BX = 34;                     // the brackets sit this far from each end, in design units
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
// One lamp, top left and towards the viewer. x right, y down, z out of the screen.
const LAMP = unit([-0.52, -0.6, 0.62]);
const HALF = unit([LAMP[0], LAMP[1], LAMP[2] + 1]);
const SHADOW_STEP = [-LAMP[0] / LAMP[2], -LAMP[1] / LAMP[2]];   // how far a shadow slides across the wall per unit of height above it

function seeded(seed) {
  let a = seed | 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function valueNoise(seed) {
  const r = seeded(seed); const g = new Float32Array(128 * 128);
  for (let i = 0; i < g.length; i++) g[i] = r() * 2 - 1;
  const at = (x, y) => g[((y & 127) << 7) | (x & 127)];
  return (x, y) => {
    const xi = Math.floor(x); const yi = Math.floor(y); let tx = x - xi; let ty = y - yi;
    tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
    return mix(mix(at(xi, yi), at(xi + 1, yi), tx), mix(at(xi, yi + 1), at(xi + 1, yi + 1), tx), ty);
  };
}

// ---- 4x4 matrices, column-major like CSS, so the sign on screen and the chain that holds it share one calculation ----
const ID = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const mul = (a, b) => { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const Tm = (x, y, z = 0) => { const m = ID(); m[12] = x; m[13] = y; m[14] = z; return m; };
const Sm = (s) => { const m = ID(); m[0] = s; m[5] = s; return m; };
const Zm = (a) => { const m = ID(); const c = Math.cos(a); const s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; };
const Xm = (a) => { const m = ID(); const c = Math.cos(a); const s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; };
const Pm = (d) => { const m = ID(); m[11] = -1 / d; return m; };
const around = (m, x, y) => mul(Tm(x, y), mul(m, Tm(-x, -y)));
const apply = (m, x, y, z = 0) => {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w];
};

// ---- colour ----
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
probe.canvas.width = 1; probe.canvas.height = 1;
function rgbOf(text, fallback) {
  try { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = String(text).trim() || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return fallback; }
}
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const PAPER = [239, 228, 200];
const DEEP = [12, 36, 28];
const IRON = [23, 19, 15];

// ---- the plaster wall: height field from four scales of noise, lit by the lamp raking across it ----
function paintWall(cv, W, H, dpr, rgb, u) {
  const w = Math.max(2, Math.round(W * dpr)); const h = Math.max(2, Math.round(H * dpr));
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const n1 = valueNoise(3); const n2 = valueNoise(5); const n3 = valueNoise(9); const n4 = valueNoise(21); const n5 = valueNoise(33);
  const stride = w + 2; const hm = new Float32Array(stride * (h + 2));
  for (let y = -1; y <= h; y++) {
    const Y = y / dpr;
    for (let x = -1; x <= w; x++) {
      const X = x / dpr;
      hm[(y + 1) * stride + x + 1] = n1(X / 90, Y / 70) * 1.5 + n2(X / 22, Y / 19) * 0.75 + n3(X / 5, Y / 4.6) * 0.3 + n4(X / 1.3, Y / 1.3) * 0.08;
    }
  }
  const img = ctx.createImageData(w, h); const d = img.data; const K = 1.25;
  const diag = Math.hypot(W, H); const lit = new Float32Array(w * h); let sum = 0;
  for (let y = 0; y < h; y++) {
    const Y = y / dpr;
    for (let x = 0; x < w; x++) {
      const X = x / dpr; const i = (y + 1) * stride + x + 1;
      const gx = (hm[i + 1] - hm[i - 1]) * dpr * 0.5; const gy = (hm[i + stride] - hm[i - stride]) * dpr * 0.5;
      const nl = (K * (-LAMP[0] * gx - LAMP[1] * gy) + LAMP[2]) / Math.sqrt(1 + K * K * (gx * gx + gy * gy));
      const relief = clamp(nl / LAMP[2], 0.7, 1.35);
      const dist = Math.hypot(X - W * 0.04, (Y + H * 0.2) * 1.15) / diag;
      const pool = 1.07 - 0.2 * smooth(0, 1.1, dist);
      const mott = 1 + 0.035 * n5(X / 170, Y / 120) + 0.018 * n5(X / 38 + 40, Y / 31);
      const b = relief * pool * mott; lit[y * w + x] = b; sum += b;
    }
  }
  const mean = sum / (w * h);
  for (let j = 0; j < w * h; j++) {
    const b = lit[j] / mean; const k = j * 4;
    d[k] = clamp(rgb[0] * b ** 0.98, 0, 255); d[k + 1] = clamp(rgb[1] * b ** 1.02, 0, 255); d[k + 2] = clamp(rgb[2] * b ** 1.06, 0, 255); d[k + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  ctx.save(); ctx.scale(dpr, dpr);
  const dark = [rgb[0] * 0.3, rgb[1] * 0.17, rgb[2] * 0.15]; const light = [255, 238, 226];
  // Where an older, bigger sign once hung.
  const gx0 = W * 0.5; const gy0 = H * 0.5; const gw = W * 0.27; const gh = H * 0.34;
  // (the old sign's outline is left out: a hard-edged lighter box read as glass on dark walls; only its two nail holes remain)
  // Two nail holes in the corners of the ghost
  for (const [nx, ny] of [[gx0 + 14 * u, gy0 + 12 * u], [gx0 + gw - 14 * u, gy0 + 12 * u]]) {
    ctx.fillStyle = css(dark, 0.55); ctx.beginPath(); ctx.arc(nx, ny, 1.5 * u, 0, TAU); ctx.fill();
    ctx.fillStyle = css(light, 0.35); ctx.beginPath(); ctx.arc(nx + 0.5 * u, ny + 0.7 * u, 1.1 * u, 0.1, Math.PI - 0.1); ctx.fill();
  }
  // A hairline crack that has been painted over once
  const r = seeded(77); let cx = W * 0.405; let cy = 0; ctx.beginPath(); ctx.moveTo(cx, cy);
  const pts = [[cx, cy]];
  while (cy < H * 0.62) { cx += (r() - 0.46) * 9 * u; cy += (4 + r() * 9) * u; pts.push([cx, cy]); }
  const trace = (dx, dy) => { ctx.beginPath(); pts.forEach(([px, py], j) => (j ? ctx.lineTo(px + dx, py + dy) : ctx.moveTo(px + dx, py + dy))); ctx.stroke(); };
  ctx.lineJoin = 'round'; ctx.lineWidth = 0.9 * u; ctx.strokeStyle = css(dark, 0.42); trace(0, 0);
  ctx.lineWidth = 0.8 * u; ctx.strokeStyle = css(light, 0.3); trace(0.9 * u, 0.9 * u);
  // Air above the rail is dirtier: soot where warm air has risen along the wall
  const soot = ctx.createLinearGradient(0, 0, 0, 56 * u); soot.addColorStop(0, css(dark, 0.2)); soot.addColorStop(1, css(dark, 0));
  ctx.fillStyle = soot; ctx.fillRect(0, 0, W, 56 * u);
  // Rust that has run from the bracket screws
  for (const bx of [BX * u, W - BX * u]) {
    const rr = seeded(Math.round(bx));
    for (let j = 0; j < 2; j++) {
      const sx = bx + (rr() - 0.5) * 5 * u; const sy = (36 + 26) * u; const len = (36 + rr() * 60) * u;
      const g = ctx.createLinearGradient(0, sy, 0, sy + len); g.addColorStop(0, 'rgba(120,52,22,.26)'); g.addColorStop(1, 'rgba(120,52,22,0)');
      ctx.fillStyle = g; ctx.fillRect(sx - 1.3 * u, sy, (1.5 + rr() * 2) * u, len);
    }
  }
  ctx.restore();
}

// ---- iron: the rail with its brackets and scrolls, drawn once and moved as one piece ----
function ironColour(nx, ny, nz, rose) {
  const len = Math.hypot(nx, ny, nz) || 1; nx /= len; ny /= len; nz /= len;
  const lam = Math.max(0, nx * LAMP[0] + ny * LAMP[1] + nz * LAMP[2]);
  const hh = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
  const spec = 0.5 * hh ** 26 + 0.08 * hh ** 5;
  const back = Math.max(0, -(nx * LAMP[0] + ny * LAMP[1]) / 0.8) * 0.09 * rose;
  const base = [52, 45, 39];
  return [base[0] * (0.16 + 1.02 * lam) + 255 * spec * 0.74 + 150 * back, base[1] * (0.16 + 1.02 * lam) + 255 * spec * 0.7 + 80 * back, base[2] * (0.16 + 1.02 * lam) + 255 * spec * 0.64 + 66 * back];
}
function stamp(ctx, x, y, r) {
  ctx.fillStyle = 'rgb(22,18,15)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgb(58,50,43)'; ctx.beginPath(); ctx.arc(x - r * 0.16, y - r * 0.22, r * 0.74, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgb(112,100,88)'; ctx.beginPath(); ctx.arc(x - r * 0.3, y - r * 0.38, r * 0.32, 0, TAU); ctx.fill();
}
function paintIron(W, u, dpr) {
  const cv = document.createElement('canvas'); const cw = Math.max(2, Math.round(W * dpr)); const chh = Math.round(104 * u * dpr);
  cv.width = cw; cv.height = chh;
  const ctx = cv.getContext('2d');
  const cy = 36 * u; const T = 12 * u; const bx0 = BX * u; const bx1 = W - BX * u; const span = bx1 - bx0;
  const nodes = Math.max(2, Math.round(span / (310 * u)));
  const nodeX = Array.from({ length: nodes + 1 }, (_, j) => bx0 + (span * j) / nodes);
  const collarAt = (x) => { for (const nx of nodeX) { for (const o of [-3.4 * u, 3.4 * u]) { const c = nx + o; const hw = 1.9 * u; if (Math.abs(x - c) < hw) return 2.9 * u * Math.sqrt(Math.max(0, 1 - ((x - c) / hw) ** 4)); } } return 0; };
  const twisted = (x) => { for (let j = 0; j < nodes; j++) if (j % 2 === 1 && x > nodeX[j] + 8 * u && x < nodeX[j + 1] - 8 * u) return true; return false; };
  const top = Math.floor((cy - T / 2 - 4 * u) * dpr); const bandH = Math.ceil((T + 8 * u) * dpr);
  const band = ctx.createImageData(cw, bandH); const d = band.data; const grain = valueNoise(51);
  for (let y = 0; y < bandH; y++) {
    const py = (y + top + 0.5) / dpr - cy;
    for (let x = Math.floor(bx0 * dpr); x < Math.min(cw, Math.ceil(bx1 * dpr)); x++) {
      const px = (x + 0.5) / dpr; const Th = T / 2 + collarAt(px);
      const edge = Th - Math.abs(py); if (edge < -1 / dpr) continue;
      const a = clamp(edge * dpr + 0.5, 0, 1);
      const t = clamp(py / Th, -1, 1); const nz = Math.sqrt(1 - t * t);
      let nx = 0; let ny = t;
      const coll = collarAt(px) > 0;
      if (coll) nx = clamp(((px % (6.8 * u)) - 3.4 * u) / (1.9 * u), -1, 1) * 0.5;
      if (twisted(px)) { const ph = TAU * (px / (15 * u)) + t * 1.5; nx += Math.cos(ph) * 0.55; ny += Math.sin(ph) * 0.18; }
      const ham = grain(px / 2.2, py / 2.2) * 0.12;
      const c = ironColour(nx + ham, ny + ham * 0.6, nz, 1);
      const k = (y * cw + x) * 4; d[k] = c[0]; d[k + 1] = c[1]; d[k + 2] = c[2]; d[k + 3] = a * 255;
    }
  }
  ctx.putImageData(band, 0, top);
  ctx.save(); ctx.scale(dpr, dpr);
  // Brackets and the scrolls that hold the rail up
  for (const dir of [1, -1]) {
    const bx = dir > 0 ? bx0 : bx1;
    // scroll: a spiral in tube, wound inwards
    const sx = bx + dir * 41 * u; const sy = cy + T / 2 + 17 * u; const R0 = 17 * u; const turns = 1.78;
    for (let t = 0; t <= 1; t += 0.0022) {
      const ang = -Math.PI / 2 - dir * t * turns * TAU; const rad = R0 * (1 - 0.82 * t ** 0.9) ; const tube = (2.2 - 1.1 * t) * u;
      stamp(ctx, sx + Math.cos(ang) * rad, sy + Math.sin(ang) * rad, tube);
    }
    const endA = -Math.PI / 2 - dir * turns * TAU; stamp(ctx, sx + Math.cos(endA) * R0 * 0.18, sy + Math.sin(endA) * R0 * 0.18, 2.8 * u);
    // plate
    const pw = 30 * u; const ph = 60 * u; const x = bx - pw / 2; const y = cy - ph / 2; const rr = 5 * u;
    ctx.save(); ctx.beginPath(); ctx.roundRect(x, y, pw, ph, rr);
    const g = ctx.createLinearGradient(x, y, x + pw, y + ph); g.addColorStop(0, '#3a322b'); g.addColorStop(0.5, '#1f1a16'); g.addColorStop(1, '#0e0b09');
    ctx.fillStyle = g; ctx.fill(); ctx.clip();
    ctx.lineWidth = 2.4 * u; ctx.strokeStyle = 'rgba(255,236,210,.26)'; ctx.beginPath(); ctx.moveTo(x + rr, y + 1.2 * u); ctx.lineTo(x + pw - rr, y + 1.2 * u); ctx.moveTo(x + 1.2 * u, y + rr); ctx.lineTo(x + 1.2 * u, y + ph - rr); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.moveTo(x + rr, y + ph - 1.2 * u); ctx.lineTo(x + pw - rr, y + ph - 1.2 * u); ctx.moveTo(x + pw - 1.2 * u, y + rr); ctx.lineTo(x + pw - 1.2 * u, y + ph - rr); ctx.stroke();
    ctx.restore();
    // the boss the rail goes into
    const bg = ctx.createRadialGradient(bx - 3 * u, cy - 3.5 * u, 1 * u, bx, cy, 11 * u); bg.addColorStop(0, '#6c6155'); bg.addColorStop(0.25, '#352d26'); bg.addColorStop(1, '#0f0c0a');
    ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(bx, cy, 10 * u, 0, TAU); ctx.fill();
    // screws, slots never lined up
    const slots = dir > 0 ? [27, 74] : [118, 8];
    [-1, 1].forEach((side, j) => {
      const sxp = bx; const syp = cy + side * 22 * u; const r = 4.3 * u;
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.beginPath(); ctx.arc(sxp + 0.9 * u, syp + 1.3 * u, r + 0.4 * u, 0, TAU); ctx.fill();
      const sg = ctx.createRadialGradient(sxp - r * 0.38, syp - r * 0.42, 0.3 * u, sxp, syp, r); sg.addColorStop(0, '#f2f0e8'); sg.addColorStop(0.5, '#9a9c98'); sg.addColorStop(1, '#4d5250');
      ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sxp, syp, r, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 0.7 * u; ctx.stroke();
      const an = (slots[j] * Math.PI) / 180; ctx.strokeStyle = '#1b1d1d'; ctx.lineWidth = 1.25 * u; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(sxp - Math.cos(an) * r * 0.86, syp - Math.sin(an) * r * 0.86); ctx.lineTo(sxp + Math.cos(an) * r * 0.86, syp + Math.sin(an) * r * 0.86); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 0.5 * u; ctx.beginPath(); ctx.moveTo(sxp - Math.cos(an) * r * 0.86 + 0.6 * u, syp - Math.sin(an) * r * 0.86 + 0.8 * u); ctx.lineTo(sxp + Math.cos(an) * r * 0.86 + 0.6 * u, syp + Math.sin(an) * r * 0.86 + 0.8 * u); ctx.stroke();
    });
  }
  ctx.restore();
  return { cv, cy, T, h: 104 * u };
}

// ---- chain links: a ring seen face on and a ring seen edge on, each shaded pixel by pixel ----
const linkCache = new Map();
function linkSprite(kind, ol, wd, dpr) {
  const key = `${kind}${ol.toFixed(1)}${wd.toFixed(2)}${dpr}`;
  if (linkCache.has(key)) return linkCache.get(key);
  const ow = kind === 'face' ? wd * 3.15 : wd; const pad = 1.2;
  const cw = Math.ceil((ow + pad * 2) * dpr); const ch = Math.ceil((ol + pad * 2) * dpr);
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(cw, ch); const d = img.data; const r = seeded(Math.round(ol * 10));
  const rt = wd / 2;
  for (let y = 0; y < ch; y++) {
    for (let x = 0; x < cw; x++) {
      const px = (x + 0.5) / dpr - cw / dpr / 2; const py = (y + 0.5) / dpr - ch / dpr / 2;
      let nx; let ny; let nz; let a;
      if (kind === 'face') {
        const aa = (ow - wd) / 2; const bb = (ol - ow) / 2; const qy = Math.max(Math.abs(py) - bb, 0); const rr = Math.hypot(px, qy);
        const e = rr - aa; if (Math.abs(e) > rt + 0.6 / dpr) continue;
        a = clamp((rt - Math.abs(e)) * dpr + 0.5, 0, 1); const t = clamp(e / rt, -1, 1);
        const ux = rr ? px / rr : 0; const uy = rr ? (qy * Math.sign(py)) / rr : 0;
        nx = ux * t; ny = uy * t; nz = Math.sqrt(1 - t * t);
      } else {
        const bb = ol / 2 - rt; const qy = Math.max(Math.abs(py) - bb, 0); const e = Math.hypot(px, qy);
        if (e > rt + 0.6 / dpr) continue;
        a = clamp((rt - e) * dpr + 0.5, 0, 1); const t = clamp(e / rt, 0, 1);
        nx = (px / rt); ny = (qy * Math.sign(py)) / rt; nz = Math.sqrt(Math.max(0, 1 - t * t));
      }
      const c = ironColour(nx, ny, nz, 1);
      const rust = r() < 0.025 ? 0.5 : 0; const k = (y * cw + x) * 4;
      d[k] = mix(c[0], 150, rust); d[k + 1] = mix(c[1], 70, rust); d[k + 2] = mix(c[2], 30, rust); d[k + 3] = a * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const out = { cv, w: cw / dpr, h: ch / dpr };
  linkCache.set(key, out);
  return out;
}

// ---- the enamel face of one sign: rolled rim, pressed channel, orange peel, chips down to the iron ----
function chipPath(r, cx, cy, size, stretch, angle) {
  const n = 9 + Math.floor(r() * 5); const p = new Path2D(); const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + (r() - 0.5) * 0.5; const rad = size * (0.5 + r() * 0.8);
    const x = Math.cos(a) * rad * stretch; const y = Math.sin(a) * rad;
    pts.push([cx + x * Math.cos(angle) - y * Math.sin(angle), cy + x * Math.sin(angle) + y * Math.cos(angle)]);
  }
  pts.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath();
  return p;
}
function paintFace(cv, w, h, dpr, base, s, seed, holeX, holeY, holeR) {
  const W = Math.max(8, Math.round(w * dpr)); const H = Math.max(8, Math.round(h * dpr));
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(W, H); const d = img.data;
  const hx = w / 2; const hy = h / 2; const R = Math.min(7 * s, h / 2.3, w / 2.3);
  const rw = 5.2 * s; const gw = 2.6 * s;
  const peel = valueNoise(seed); const fine = valueNoise(seed + 9); const wob = valueNoise(seed + 17);
  const dark = lum(base) < 0.2;
  for (let y = 0; y < H; y++) {
    const Y = (y + 0.5) / dpr; const py = Y - hy;
    for (let x = 0; x < W; x++) {
      const X = (x + 0.5) / dpr; const px = X - hx;
      const qx = Math.abs(px) - (hx - R); const qy = Math.abs(py) - (hy - R);
      const ox = Math.max(qx, 0); const oy = Math.max(qy, 0);
      const dIn = -(Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - R);
      const a = clamp(dIn * dpr + 0.5, 0, 1); if (a <= 0) continue;
      let gx; let gy;
      if (ox > 0 || oy > 0) { const l = Math.hypot(ox, oy) || 1; gx = -(ox / l) * Math.sign(px); gy = -(oy / l) * Math.sign(py); }
      else if (qx > qy) { gx = -Math.sign(px); gy = 0; } else { gx = 0; gy = -Math.sign(py); }
      let slope = 0;
      if (dIn < rw) slope = 2.15 * (1 - dIn / rw) ** 1.85;
      else if (dIn < rw + gw) slope = -0.66 * Math.sin((TAU * (dIn - rw)) / gw);
      const p0 = peel(X / 24, Y / 24); const pX = peel((X + 1) / 24, Y / 24); const pY = peel(X / 24, (Y + 1) / 24);
      const f0 = fine(X / 3.1, Y / 3.1); const fX = fine((X + 1) / 3.1, Y / 3.1); const fY = fine(X / 3.1, (Y + 1) / 3.1);
      let nx = -slope * gx + (pX - p0) * 0.1 + (fX - f0) * 0.018;
      let ny = -slope * gy + (pY - p0) * 0.1 + (fY - f0) * 0.018; let nz = 1;
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const lam = Math.max(0, nx * LAMP[0] + ny * LAMP[1] + nz * LAMP[2]);
      const hh = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
      const spec = 0.7 * hh ** 80 + 0.09 * hh ** 12;
      const sky = 0.06 * (1 - (2 * Y) / h);
      const edge = Math.exp(-dIn / (2.4 * s));
      const soil = 1 - 0.15 * edge - 0.1 * smooth(0.55, 1, Y / h) * Math.exp(-dIn / (11 * s));
      const body = (0.38 + 0.72 * lam + sky) * soil * (1 + 0.045 * wob(X / 60, Y / 40));
      const sp = spec * (dark ? 255 : 210);
      // One lamp, top left: a one pixel bright line where the rolled rim faces it, a dark one where it turns away
      const facing = -(gx * LAMP[0] + gy * LAMP[1]) / 0.8;
      const rim = clamp(1 - dIn / 1.35, 0, 1);
      const lit = rim * Math.max(0, facing) * (dark ? 0.9 : 0.62); const shut = rim * Math.max(0, -facing) * 0.5;
      const k = (y * W + x) * 4;
      const r0 = clamp(base[0] * body + sp, 0, 255); const g0 = clamp(base[1] * body + sp, 0, 255); const b0 = clamp(base[2] * body + sp * 0.96, 0, 255);
      d[k] = mix(mix(r0, 255, lit), 14, shut); d[k + 1] = mix(mix(g0, 244, lit), 10, shut); d[k + 2] = mix(mix(b0, 214, lit), 8, shut); d[k + 3] = a * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  ctx.save(); ctx.scale(dpr, dpr);
  const r = seeded(seed * 13 + 5);
  const plate = new Path2D(); plate.roundRect(0, 0, w, h, R);
  ctx.clip(plate);
  // Scratches where hands and weather have been
  ctx.lineCap = 'round';
  for (let i = 0; i < 7; i++) {
    const x0 = r() * w; const y0 = r() * h; const len = (8 + r() * 30) * s; const ang = (r() - 0.5) * 0.9;
    ctx.strokeStyle = dark ? `rgba(255,248,230,${0.05 + r() * 0.06})` : `rgba(40,24,10,${0.05 + r() * 0.06})`; ctx.lineWidth = (0.4 + r() * 0.4) * s;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + Math.cos(ang) * len, y0 + Math.sin(ang) * len); ctx.stroke();
  }
  // Rust that bled from the holes and ran down the face
  for (const hxp of holeX) {
    const rg = ctx.createRadialGradient(hxp, holeY, 0, hxp, holeY, holeR * 4.2); rg.addColorStop(0, 'rgba(118,52,20,.42)'); rg.addColorStop(1, 'rgba(118,52,20,0)');
    ctx.fillStyle = rg; ctx.fillRect(hxp - holeR * 5, holeY - holeR * 5, holeR * 10, holeR * 10);
    const len = (16 + r() * 22) * s; const tg = ctx.createLinearGradient(0, holeY, 0, holeY + len); tg.addColorStop(0, 'rgba(112,50,20,.4)'); tg.addColorStop(1, 'rgba(112,50,20,0)');
    ctx.fillStyle = tg; ctx.fillRect(hxp - holeR * 0.5 + (r() - 0.5) * holeR, holeY, holeR * (0.6 + r() * 0.8), len);
  }
  // Chips: enamel gone to the white ground coat and the iron, worst at the corners
  const count = 5 + Math.floor(r() * 4) + Math.floor((w * h) / 26000);
  for (let i = 0; i < count; i++) {
    const corner = r() < 0.58; let cx; let cy; let ang;
    if (corner) { cx = r() < 0.5 ? r() * 7 * s : w - r() * 7 * s; cy = r() < 0.5 ? r() * 7 * s : h - r() * 7 * s; ang = r() * TAU; }
    else if (r() < 0.55) { cx = r() * w; cy = r() < 0.5 ? r() * 2 * s : h - r() * 2 * s; ang = 0; }
    else { cx = r() < 0.5 ? r() * 2 * s : w - r() * 2 * s; cy = r() * h; ang = Math.PI / 2; }
    const size = (corner ? 2.4 + r() * 4.2 : 1.4 + r() * 3) * s;
    const path = chipPath(r, cx, cy, size, corner ? 1 : 1.9, ang);
    const halo = ctx.createRadialGradient(cx, cy, size * 0.6, cx, cy, size * 2.6); halo.addColorStop(0, 'rgba(120,56,22,.34)'); halo.addColorStop(1, 'rgba(120,56,22,0)');
    ctx.fillStyle = halo; ctx.fillRect(cx - size * 3, cy - size * 3, size * 6, size * 6);
    // lit and shaded walls of the enamel around the hole
    ctx.save(); const hole = new Path2D(); hole.rect(-50, -50, w + 100, h + 100); hole.addPath(path);
    ctx.clip(hole, 'evenodd');
    ctx.translate(0.9 * s, 1.1 * s); ctx.fillStyle = 'rgba(255,250,236,.55)'; ctx.fill(path);
    ctx.translate(-1.8 * s, -2.2 * s); ctx.fillStyle = 'rgba(0,0,0,.45)'; ctx.fill(path);
    ctx.restore();
    ctx.fillStyle = '#1b1612'; ctx.fill(path);
    ctx.save(); ctx.clip(path);
    const ig = ctx.createLinearGradient(cx - size, cy - size, cx + size, cy + size); ig.addColorStop(0, '#3a2c22'); ig.addColorStop(1, '#14100d');
    ctx.fillStyle = ig; ctx.fillRect(cx - size * 3, cy - size * 3, size * 6, size * 6);
    for (let j = 0; j < 4; j++) { ctx.fillStyle = `rgba(${150 + r() * 40},${64 + r() * 30},24,${0.5 + r() * 0.4})`; ctx.beginPath(); ctx.arc(cx + (r() - 0.5) * size * 1.6, cy + (r() - 0.5) * size * 1.6, (0.3 + r() * 0.8) * s, 0, TAU); ctx.fill(); }
    ctx.strokeStyle = 'rgba(214,218,206,.92)'; ctx.lineWidth = 2.1 * s; ctx.setLineDash([size * (1.2 + r()), size * (0.3 + r() * 0.5)]); ctx.stroke(path); ctx.setLineDash([]);
    ctx.restore();
    if (cy < h * 0.5 && r() < 0.6) { const len = (10 + r() * 24) * s; const tg = ctx.createLinearGradient(0, cy, 0, cy + len); tg.addColorStop(0, 'rgba(118,52,20,.34)'); tg.addColorStop(1, 'rgba(118,52,20,0)'); ctx.fillStyle = tg; ctx.fillRect(cx - 0.7 * s, cy, (1 + r() * 1.6) * s, len); }
  }
  ctx.restore();
  // The holes the chains go through: punched clean, with an iron eyelet
  ctx.save(); ctx.scale(dpr, dpr);
  ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000';
  for (const hxp of holeX) { ctx.beginPath(); ctx.arc(hxp, holeY, holeR, 0, TAU); ctx.fill(); }
  ctx.globalCompositeOperation = 'source-over';
  for (const hxp of holeX) {
    ctx.strokeStyle = '#1b1612'; ctx.lineWidth = 1.5 * s; ctx.beginPath(); ctx.arc(hxp, holeY, holeR + 0.5 * s, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,240,215,.5)'; ctx.lineWidth = 0.7 * s; ctx.beginPath(); ctx.arc(hxp, holeY, holeR + 1.4 * s, Math.PI * 0.05, Math.PI * 0.62); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.arc(hxp, holeY, holeR + 1.4 * s, Math.PI * 1.05, Math.PI * 1.62); ctx.stroke();
  }
  ctx.restore();
}

export function mount(root, options = {}) {
  let o = { links: 'Materials, Process, Journal, About', current: 3, swing: 70, ...options };
  const ul = root.querySelector('.mt-hanging-signs__row');
  const wallBox = root.querySelector('.mt-hanging-signs__wall');
  const plaster = root.querySelector('.mt-hanging-signs__plaster');
  const shade = root.querySelector('.mt-hanging-signs__shade');
  const trim = root.querySelector('.mt-hanging-signs__trim');
  const drop = root.querySelector('.mt-hanging-signs__drop');
  const iron = root.querySelector('.mt-hanging-signs__iron');
  const original = [...ul.childNodes].map((n) => n.cloneNode(true));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });
  const kinds = { home: { ch: 34, cs: 1.4, mass: 1 }, link: { ch: 40, cs: 1, mass: 1 }, action: { ch: 46, cs: 1.14, mass: 1 } };
  const EXTRA = 44; const ZR = 15; const DP = 1100;
  const states = new WeakMap();
  let signs = []; let rows = []; let rails = []; let ironArt = null;
  let W = 0; let H = 0; let u = 1; let us = 1; let dpr = 1; let bottomCompact = 0;
  let colours = { wall: [217, 167, 156], enamel: [15, 59, 47], signal: [244, 194, 13] }; let colourKey = '';
  let seen = true; let alive = true; let raf = 0; let last = 0; let clock = 0; let ready = false; let pending = 0; let started = false;
  const master = { k: 0, kd: 0, target: 0 }; let scrollY = 0; let virtual = 0; let virtualAt = 0; let wind = 0; let scrollAt = 0; let scrollPos = 0;
  let pointer = null; let curIndex = 2; let timers = [];

  const swingK = () => clamp(o.swing / 100, 0, 1);
  const paintKey = () => `${W}x${H}@${dpr}:${u.toFixed(3)}`;

  // ---------------------------------------------------------------- the row of signs
  function makeSign(label, href) {
    const li = document.createElement('li'); li.className = 'mt-hanging-signs__item'; li.dataset.kind = 'link';
    const a = document.createElement('a'); a.className = 'mt-hanging-signs__sign'; a.setAttribute('href', href); a.setAttribute('draggable', 'false');
    const face = document.createElement('canvas'); face.className = 'mt-hanging-signs__face'; face.setAttribute('aria-hidden', 'true');
    const alt = document.createElement('canvas'); alt.className = 'mt-hanging-signs__face mt-hanging-signs__face--alt'; alt.setAttribute('aria-hidden', 'true');
    const paint = document.createElement('span'); paint.className = 'mt-hanging-signs__paint'; paint.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span'); text.className = 'mt-hanging-signs__text'; text.textContent = label;
    const glint = document.createElement('span'); glint.className = 'mt-hanging-signs__glint'; glint.setAttribute('aria-hidden', 'true');
    a.append(face, alt, paint, text, glint); li.append(a);
    return li;
  }
  const slug = (t) => `#${String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page'}`;
  function wantedLinks() { return String(o.links ?? '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, MAX_LINKS); }
  function syncLinks() {
    const want = wantedLinks();
    const items = [...ul.querySelectorAll(':scope > li[data-kind="link"]')];
    const have = items.map((li) => li.querySelector('.mt-hanging-signs__text').textContent);
    if (want.length === have.length && want.every((t, i) => t === have[i])) return false;
    const action = ul.querySelector(':scope > li[data-kind="action"]');
    items.forEach((li) => li.remove());
    want.forEach((t) => ul.insertBefore(makeSign(t, slug(t)), action));
    return true;
  }
  const navItems = () => [...ul.querySelectorAll(':scope > li')].filter((li) => li.dataset.kind !== 'action');
  function applyCurrent() {
    const items = navItems(); curIndex = clamp(Math.round(Number(o.current) || 1) - 1, 0, Math.max(0, items.length - 1));
    items.forEach((li, i) => { const a = li.querySelector('a'); if (i === curIndex) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    signs.forEach((s) => { s.cuT = s.li === items[curIndex] ? 1 : 0; });
  }

  function collect() {
    signs = [...ul.querySelectorAll(':scope > li')].map((li) => {
      let s = states.get(li);
      if (!s) {
        const faces = li.querySelectorAll('canvas');
        s = { li, a: li.querySelector('a'), kind: li.dataset.kind, face: faces[0], alt: faces[1] || null, glint: li.querySelector('.mt-hanging-signs__glint'), text: li.querySelector('.mt-hanging-signs__text'),
          th: 0, thd: 0, ph: 0, phd: 0, rh: 0, rhd: 0, rhacc: 0, k: 0, kd: 0, kT: 0, kWhen: 0, kNext: null, since: 9, sinceP: 9, cu: 0, cud: 0, cuT: 0, w: 0, h: 0, drawn: '', tf: '', seed: 1 + states.size * 31 + Math.floor(Math.random() * 3), kicks: [] };
        states.set(li, s);
      }
      return s;
    });
    signs.forEach((s, i) => { s.index = i; });
  }

  // ---------------------------------------------------------------- fit the words, then measure
  /** Everything hangs in one unit. It follows the width, and the height too when the box is low, so no sign is ever cut off at the bottom. */
  function chooseUnit() {
    root.style.removeProperty('--u'); // the height that belongs to the width, unless the box around it is lower
    u = clamp(Math.min(root.offsetWidth / 1408, root.offsetHeight / 272), 0.55, 1.1);
    root.style.setProperty('--u', `${u.toFixed(4)}px`);
  }
  function fit() {
    const scales = [1, 0.97, 0.94, 0.91, 0.88, 0.85, 0.82, 0.79, 0.76, 0.72, 0.68, 0.64, 0.6, 0.56];
    ul.style.flexWrap = 'nowrap';
    let chosen = scales[scales.length - 1];
    for (const sc of scales) {
      root.style.setProperty('--fit', String(sc));
      const cs = getComputedStyle(ul); const avail = ul.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const gap = parseFloat(cs.columnGap) || 0;
      const total = [...ul.children].reduce((t, li) => t + li.offsetWidth, 0) + gap * Math.max(0, ul.children.length - 1);
      if (total <= avail - 10 * u) { chosen = sc; break; }
    }
    root.style.setProperty('--fit', String(chosen));
    ul.style.flexWrap = '';
    return chosen;
  }
  function measure() {
    const rb = root.getBoundingClientRect(); const kx = rb.width / (root.offsetWidth || rb.width || 1) || 1; const ky = rb.height / (root.offsetHeight || rb.height || 1) || 1; // not 1 while the block around it is being stretched
    W = root.offsetWidth || rb.width; H = root.offsetHeight || rb.height;
    const fitS = Number(getComputedStyle(root).getPropertyValue('--fit')) || 1;
    us = u * fitS;
    for (const s of signs) {
      const r = s.li.getBoundingClientRect();
      s.x0 = (r.left - rb.left) / kx; s.y0 = (r.top - rb.top) / ky; s.w = r.width / kx; s.h = r.height / ky; s.cx0 = s.x0 + s.w / 2;
    }
    const ys = [...new Set(signs.map((s) => Math.round(s.y0)))].sort((a, b) => a - b);
    rows = ys; signs.forEach((s) => { s.row = ys.indexOf(Math.round(s.y0)); });
    rails = ys.map((y) => y - Math.max(40 * us, 20));
    // Where the wall ends when the bar is short: the lowest foot of any sign once everything is hauled up and shrunk
    let low = 0;
    for (const s of signs) {
      const sc = 1 - 0.26; const bump = s.kind !== 'action' && s.li === navItems()[curIndex] ? 1.07 : 1;
      const ch = (Math.max(kinds[s.kind].ch * us, 18) + (s.cuT ? EXTRA * us : 0)) * 0.55;
      low = Math.max(low, rails[s.row] - 10 * us + ch + s.h * sc * bump);
    }
    bottomCompact = low + 24 * us;
  }

  // ---------------------------------------------------------------- paint the still parts
  function readColours() {
    const cs = getComputedStyle(root);
    const key = ['--ground', '--green', '--signal', '--cream'].map((n) => cs.getPropertyValue(n)).join('|');
    if (key === colourKey) return false;
    colourKey = key;
    colours = { wall: rgbOf(cs.getPropertyValue('--ground'), colours.wall), enamel: rgbOf(cs.getPropertyValue('--green'), colours.enamel), signal: rgbOf(cs.getPropertyValue('--signal'), colours.signal), cream: rgbOf(cs.getPropertyValue('--cream'), [237, 225, 191]) };
    // the action sign keeps the page's colour, only so much lighter or deeper that its letters stay easy to read under the lamp
    const ink = contrast(colours.signal, PAPER) >= contrast(colours.signal, IRON) ? PAPER : IRON;
    for (let i = 0; i < 10 && contrast(colours.signal, ink) < 6.6; i++) colours.signal = colours.signal.map((v) => Math.round(v + ((ink === IRON ? 255 : 0) - v) * 0.06));
    // the keyboard ring follows the wall: dark iron on a light wall, cream on a dark one
    const wl = (0.2126 * colours.wall[0] + 0.7152 * colours.wall[1] + 0.0722 * colours.wall[2]) / 255;
    root.style.setProperty('--focus-auto', wl < 0.32 ? '#ffe9d6' : '#17130f');
    return true;
  }
  function paintWallNow() {
    if (W < 4 || H < 4) return;
    let d = dpr; while (W * H * d * d > 3.4e6 && d > 1) d -= 0.25;
    paintWall(plaster, W, H, d, colours.wall, u);
    shade.width = Math.round(W * dpr); shade.height = Math.round(H * dpr);
  }
  function paintIronNow() { ironArt = W > 4 ? paintIron(W, u, dpr) : null; iron.width = Math.round(W * dpr); iron.height = Math.round(H * dpr); }
  function toneOf(plate) { return contrast(plate, PAPER) >= contrast(plate, DEEP) ? 'dark' : 'light'; }
  function paintFaces(force) {
    for (const s of signs) {
      const key = `${s.w.toFixed(1)}x${s.h.toFixed(1)}@${dpr}:${us.toFixed(3)}:${colours.enamel}:${colours.signal}:${colours.cream}`;
      if (!force && s.drawn === key) continue;
      s.drawn = key;
      const hxo = clamp(s.w * 0.15, 12 * us, 26 * us); const hr = 3.5 * us; const hy = 11.5 * us;
      const holes = [hxo, s.w - hxo];
      s.hole = { x: hxo, y: hy };
      const main = s.kind === 'action' ? colours.signal : colours.enamel;
      paintFace(s.face, s.w, s.h, dpr, main, us, s.seed, holes, hy, hr);
      if (s.alt) paintFace(s.alt, s.w, s.h, dpr, colours.cream, us, s.seed, holes, hy, hr);
      s.a.dataset.tone = toneOf(main);
    }
  }

  // ---------------------------------------------------------------- one pose of every sign
  const railY = (row) => rails[row] - 10 * us * clamp(master.k, 0, 1.15);
  function pose(s) {
    const kk = s.k; const Srow = 1 - 0.26 * kk; const bump = 1 + 0.07 * clamp(s.cu, 0, 1.2); const Si = Srow * bump;
    const yr = railY(s.row); const cc = W / 2;
    const L = (Math.max(kinds[s.kind].ch * us, 18) + EXTRA * us * s.cu) * (1 - 0.45 * kk);
    const ax = s.cx0;
    const px = ax + L * Math.sin(s.th); const py = yr + L * Math.cos(s.th);
    const G = mul(Tm(px - s.cx0, py - s.y0), mul(around(Sm(Si), s.cx0, s.y0), around(Zm(s.rh), s.cx0, s.y0 + s.h / 2)));
    const P = around(Xm(s.ph), 0, yr); const V = around(Pm(DP * u), W / 2, H / 2);
    s.G = G; s.F = mul(V, mul(P, G)); s.yr = yr; s.Si = Si; s.L = L; s.ax = ax;
    return s;
  }
  function pt(s, lx, ly) {
    const g = apply(s.G, s.x0 + lx, s.y0 + ly); const dy = g[1] - s.yr;
    const p = apply(s.F, s.x0 + lx, s.y0 + ly);
    return { x: p[0], y: p[1], z: ZR * us + dy * Math.sin(s.ph), gx: g[0], gy: g[1] };
  }
  function cssMatrix(s) {
    const M = mul(Tm(-s.x0, -s.y0), mul(s.F, Tm(s.x0, s.y0)));
    if (Math.abs(s.ph) < 1e-5 && Math.abs(M[3]) < 1e-9 && Math.abs(M[7]) < 1e-9) {
      const near = Math.abs(M[0] - 1) < 1e-4 && Math.abs(M[5] - 1) < 1e-4 && Math.abs(M[1]) < 1e-4 && Math.abs(M[4]) < 1e-4 && Math.abs(M[12]) < 0.02 && Math.abs(M[13]) < 0.02;
      if (near) return '';
      return `matrix(${M[0].toFixed(5)},${M[1].toFixed(5)},${M[4].toFixed(5)},${M[5].toFixed(5)},${M[12].toFixed(3)},${M[13].toFixed(3)})`;
    }
    return `matrix3d(${M.map((v) => +v.toFixed(6)).join(',')})`;
  }

  // ---------------------------------------------------------------- drawing: shadows on the wall, then iron over the signs
  const sctx = shade.getContext('2d'); const ictx = iron.getContext('2d');
  const FAR = 6000;
  function cast(ctx, poly, alpha, blur, rgb) {
    ctx.save(); ctx.shadowColor = css(rgb, alpha); ctx.shadowBlur = blur * dpr; ctx.shadowOffsetX = FAR * dpr; ctx.shadowOffsetY = 0; ctx.fillStyle = '#000';
    ctx.beginPath(); poly.forEach(([x, y], i) => (i ? ctx.lineTo(x - FAR, y) : ctx.moveTo(x - FAR, y))); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  function drawBack() {
    if (!W) return;
    sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, shade.width, shade.height); sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const sh = [colours.wall[0] * 0.3, colours.wall[1] * 0.16, colours.wall[2] * 0.14];
    const off = (z) => [z * SHADOW_STEP[0], z * SHADOW_STEP[1]];
    // rail
    for (const y of rails.map((_, r) => railY(r))) {
      const [dx, dy] = off(ZR * us * 1.1); const T = 12 * u;
      cast(sctx, [[BX * u + dx, y - T / 2 + dy], [W - BX * u + dx, y - T / 2 + dy], [W - BX * u + dx, y + T / 2 + dy], [BX * u + dx, y + T / 2 + dy]], 0.5, 4.5 * u, sh);
      for (const bx of [BX * u, W - BX * u]) { const [bx2, by2] = off(5 * u); cast(sctx, [[bx - 15 * u + bx2, y - 30 * u + by2], [bx + 15 * u + bx2, y - 30 * u + by2], [bx + 15 * u + bx2, y + 30 * u + by2], [bx - 15 * u + bx2, y + 30 * u + by2]], 0.5, 2.2 * u, sh); }
    }
    for (const s of signs) {
      // each corner is pushed along the lamp's shadow direction by its own height above the wall
      const cs = [[0, 0], [s.w, 0], [s.w, s.h], [0, s.h]].map(([lx, ly]) => { const p = pt(s, lx, ly); const [dx, dy] = off(Math.max(0, p.z)); return [p.x + dx, p.y + dy, p.z]; });
      const zavg = cs.reduce((t, c) => t + c[2], 0) / 4;
      cast(sctx, cs.map((c) => [c[0], c[1]]), clamp(0.5 - zavg * 0.004, 0.28, 0.5), 1.6 + zavg * 0.32, sh);
      for (const hole of [s.hole.x, s.w - s.hole.x]) {
        const hp = pt(s, hole, s.hole.y); const ap = { x: s.ax + (hole - s.w / 2) * s.Si, y: s.yr };
        const [ax, ay] = off(ZR * us); const [hx, hy] = off(Math.max(0, hp.z));
        sctx.save(); sctx.lineCap = 'round'; sctx.lineWidth = 3 * us * (kinds[s.kind].cs);
        sctx.shadowColor = css(sh, 0.36); sctx.shadowBlur = 2.4 * dpr; sctx.shadowOffsetX = FAR * dpr; sctx.strokeStyle = '#000';
        sctx.beginPath(); sctx.moveTo(ap.x + ax - FAR, ap.y + ay); sctx.lineTo(hp.x + hx - FAR, hp.y + hy); sctx.stroke(); sctx.restore();
      }
    }
  }
  function drawFront() {
    if (!W || !ironArt) return;
    ictx.setTransform(1, 0, 0, 1, 0, 0); ictx.clearRect(0, 0, iron.width, iron.height); ictx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const T = ironArt.T;
    rails.forEach((_, r) => { const y = railY(r); ictx.drawImage(ironArt.cv, 0, y - ironArt.cy, W, ironArt.h); });
    for (const s of signs) {
      const kd = kinds[s.kind]; const cs = kd.cs * us; const wd = 2.7 * cs; const ol = 15.6 * cs; const pitch = (ol - 2 * wd) * 1.0;
      const faceS = linkSprite('face', ol, wd, dpr); const edgeS = linkSprite('edge', ol, wd, dpr);
      for (const hole of [s.hole.x, s.w - s.hole.x]) {
        const h = pt(s, hole, s.hole.y); const A = { x: s.ax + (hole - s.w / 2) * s.Si, y: s.yr };
        const flat = Math.hypot(h.gx - A.x, h.gy - A.y) || 1; const D = Math.hypot(h.x - A.x, h.y - A.y) || 1;
        const ratio = D / flat; const ux = (A.x - h.x) / D; const uy = (A.y - h.y) / D; const rot = Math.atan2(ux, -uy);
        // ring around the rail
        const ringLen = T + 7 * u; const ring = linkSprite('edge', ringLen, wd * 1.05, dpr);
        ictx.save(); ictx.translate(A.x, A.y + 0.5 * u); ictx.drawImage(ring.cv, -ring.w / 2, -ring.h / 2, ring.w, ring.h); ictx.restore();
        const list = [];
        for (let t = 0, i = 0; t < D - T / 2 - 4 * u; t += pitch * ratio, i++) list.push({ t, i });
        for (const pass of [1, 0]) {
          for (const { t, i } of list) {
            if ((i % 2 === 0 ? 0 : 1) !== pass) continue;
            const sp = i % 2 === 0 ? edgeS : faceS;
            ictx.save();
            ictx.beginPath(); ictx.rect(0, A.y + T / 2 - 0.5 * u, W, H); ictx.clip();
            if (i === 0) { ictx.beginPath(); ictx.rect(0, 0, W, h.y + 1.1 * us); ictx.clip(); }
            ictx.translate(h.x + ux * t, h.y + uy * t); ictx.rotate(rot);
            ictx.drawImage(sp.cv, -sp.w / 2, -(sp.h * ratio) / 2, sp.w, sp.h * ratio);
            ictx.restore();
          }
        }
      }
    }
  }

  // ---------------------------------------------------------------- physics
  const params = (s) => {
    const area = s.w * s.h / (us * us);
    const mass = clamp(area / 9000, 0.7, 7);
    s.mass = mass;
    s.w0 = clamp(8.6 * mass ** -0.2, 5.2, 8.8);          // heavier plates swing slower
        s.wp = clamp(6.4 * mass ** -0.1, 4.8, 6.8); s.zp = 0.16;
    s.phiMin = -Math.asin(clamp((ZR * us) / ((kinds[s.kind].ch + s.h / us) * us), 0, 0.5));
    s.light = clamp(1.5 * mass ** -0.35, 0.55, 1.35);
  };
  function step(dt) {
    const sw = swingK();
    const n = Math.max(1, Math.ceil(dt / (1 / 240))); const h = dt / n;
    for (let q = 0; q < n; q++) {
      clock += h;
      // the master spring: the bar hauled up or let down
      const zk = mix(1, 0.36, sw); const wk = 10;
      master.kd += ((master.target - master.k) * wk * wk - 2 * zk * wk * master.kd) * h; master.k += master.kd * h;
      for (const s of signs) {
        if (s.kNext !== null && s.kWhen <= clock) { s.kT = s.kNext; s.kNext = null; if (sw) { s.thd += (s.index % 2 ? -1 : 1) * 0.5 * sw * s.light; s.since = 0; } }
        for (let i = s.kicks.length - 1; i >= 0; i--) if (s.kicks[i].at <= clock) { const kc = s.kicks[i]; s.thd += kc.th * sw * s.light; s.phd += kc.ph * sw; s.since = 0; s.sinceP = 0; s.kicks.splice(i, 1); }
        // swing in the plane: two chains keep the plate level, so it slides along an arc
        s.since += h; s.sinceP += h;
        const zt = 0.16 + 0.84 * smooth(0.4, 0.9, s.since);
        const acc = -s.w0 * s.w0 * Math.sin(s.th) - 2 * zt * s.w0 * s.thd;
        s.thd += acc * h; s.th += s.thd * h; s.thacc = acc;
        if (Math.abs(s.th) < 0.0014 && Math.abs(s.thd) < 0.012 && s.since > 0.9) { s.th = 0; s.thd = 0; }
        // out from the wall and back: wind from the scroll lifts it, gravity brings it down, the wall stops it
        if (Math.abs(wind) > 0.02) s.sinceP = 0;
        const zq = 0.16 + 0.84 * smooth(0.5, 1.0, s.sinceP);
        const ap = -s.wp * s.wp * Math.sin(s.ph) - 2 * zq * s.wp * s.phd + wind * 34 * sw;
        s.phd += ap * h; s.ph += s.phd * h;
        if (s.ph < s.phiMin) { s.ph = s.phiMin; if (s.phd < 0) s.phd = Math.abs(s.phd) > 0.35 ? -s.phd * 0.28 : 0; }
        if (s.ph > 0.78) { s.ph = 0.78; s.phd = Math.min(0, s.phd); }
        if (Math.abs(s.ph) < 0.0014 && Math.abs(s.phd) < 0.012 && s.sinceP > 1.0) { s.ph = 0; s.phd = 0; }
        // loose in its holes: the plate tips against its own acceleration, then rights itself
        const wr = 15;
        s.rhd += (-wr * wr * s.rh - 2 * 0.22 * wr * s.rhd - 0.5 * acc) * h; s.rh += s.rhd * h;
        // chain length and the lower hanging current page
        const wc = 12; const zc = mix(1, 0.4, sw);
        s.kd += ((s.kT - s.k) * wc * wc - 2 * zc * wc * s.kd) * h; s.k += s.kd * h;
        s.cud += ((s.cuT - s.cu) * 150 - s.cud * 2 * mix(1, 0.34, sw) * 12.2) * h; s.cu += s.cud * h;
      }
    }
    wind *= Math.exp(-dt * 3.4);
    if (Math.abs(wind) < 0.003) wind = 0;
  }
  const busy = () => {
    if (wind || master.target !== 0 && Math.abs(master.k - master.target) > 0.002 || Math.abs(master.kd) > 0.01 || (master.target === 0 && Math.abs(master.k) > 0.002)) return true;
    return signs.some((s) => Math.abs(s.th) > 0.0014 || Math.abs(s.thd) > 0.012 || Math.abs(s.ph) > 0.0014 || Math.abs(s.phd) > 0.012 || Math.abs(s.rh) > 0.0012 || Math.abs(s.rhd) > 0.02
      || Math.abs(s.k - s.kT) > 0.002 || Math.abs(s.kd) > 0.01 || Math.abs(s.cu - s.cuT) > 0.002 || Math.abs(s.cud) > 0.01 || s.kicks.length || s.kNext !== null);
  };
  function rest() {
    master.k = master.target; master.kd = 0;
    for (const s of signs) { s.th = s.thd = s.ph = s.phd = s.rh = s.rhd = 0; s.k = s.kT; s.kd = 0; s.cu = s.cuT; s.cud = 0; }
  }

  // ---------------------------------------------------------------- render: DOM transforms plus the two canvases
  function render() {
    if (!W) return;
    const kc = clamp(master.k, 0, 1);
    const B = mix(H, Math.min(H, bottomCompact), kc);
    wallBox.style.clipPath = kc > 0.0005 ? `inset(0 0 ${(H - B).toFixed(2)}px 0)` : '';
    trim.style.transform = `translate3d(0,${(B - H).toFixed(2)}px,0)`;
    drop.style.transform = kc > 0.02 ? `translate3d(0,${B.toFixed(2)}px,0)` : '';
    drop.style.opacity = kc > 0.02 ? String(clamp(kc * 1.4, 0, 1)) : '0';
    for (const s of signs) {
      pose(s);
      const tf = cssMatrix(s);
      if (tf !== s.tf) { s.a.style.transform = tf; s.tf = tf; }
      const body = pt(s, s.w / 2, s.h / 2); const shift = body.x - (s.x0 + s.w / 2);
      const gx = -shift * 1.6 - s.ph * s.w * 1.15 + s.w * 0.02 - s.rh * s.w * 3;
      s.glint.style.setProperty('--gx', `${gx.toFixed(2)}px`);
      // the lamp's reflection runs across the dome of the enamel faster than the plate moves under it
      const g2 = s.w * 0.5 - shift * 3.4 - s.rh * s.w * 5 - s.ph * s.w * 1.6;
      s.glint.style.setProperty('--g2', `${g2.toFixed(2)}px`);
      s.glint.style.setProperty('--streak', clamp(Math.abs(shift) / (0.05 * s.w) + Math.abs(s.ph) * 2, 0, 1).toFixed(3));
      s.a.style.setProperty('--dark', (clamp(s.ph, 0, 0.9) * 0.34).toFixed(3));
      s.glint.style.setProperty('--glow', String(clamp(0.9 + s.cu * 0.2 - s.ph * 0.6, 0.2, 1.1)));
    }
    drawBack(); drawFront();
  }
  function frame(now) {
    raf = 0;
    const dt = Math.min(0.034, Math.max(0, now - last) / 1000 || 0.016); last = now;
    step(dt);
    render();
    if (busy() && alive && seen) raf = requestAnimationFrame(frame);
    else if (!busy()) { rest(); render(); }
  }
  function wake() {
    if (calm.matches) { rest(); render(); return; }
    if (!raf && alive && seen) { last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  // ---------------------------------------------------------------- full layout pass
  function relayout(force = false) {
    if (!alive) return;
    collect(); applyCurrent();
    root.style.removeProperty('min-height'); chooseUnit(); fit();
    measure();
    const need = rows.length > 1 ? Math.max(...signs.map((s) => s.y0 + s.h)) + Math.max(100 * us, 72) : 0;
    if (need > H) { root.style.minHeight = `${Math.ceil(need)}px`; measure(); }
    signs.forEach(params);
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const colourChanged = readColours();
    const key = paintKey(); const geometry = key !== relayout.key;
    if (force || colourChanged || geometry) { paintWallNow(); paintIronNow(); relayout.key = key; }
    paintFaces(force || colourChanged);
    root.classList.add('is-ready');
    render();
  }
  relayout.key = '';
  let layoutFrame = 0;
  const later = () => { if (layoutFrame || !alive) return; layoutFrame = requestAnimationFrame(() => { layoutFrame = 0; relayout(); }); };

  // ---------------------------------------------------------------- inputs
  const sizeWatch = new ResizeObserver(later);
  sizeWatch.observe(root);
  const watchSigns = () => { sizeWatch.disconnect(); sizeWatch.observe(root); signs.forEach((s) => sizeWatch.observe(s.li)); };

  function setCompact(on_) {
    if (master.target === (on_ ? 1 : 0)) return;
    master.target = on_ ? 1 : 0;
    signs.forEach((s, i) => { s.kNext = master.target; s.kWhen = clock + (on_ ? i : signs.length - 1 - i) * 0.045; });
    if (calm.matches) { rest(); render(); return; }
    wake();
  }
  function scrolled(pos, t, kick) {
    const dt = Math.max(0.008, (t - scrollAt) / 1000); const v = (pos - scrollPos) / dt; scrollPos = pos; scrollAt = t;
    if (kick !== undefined) wind = clamp(wind + kick / 650, -1, 1);
    else if (Math.abs(v) > 30 && Math.abs(pos - scrollY) > 0) wind = clamp(wind * 0.5 + (v / 1100) * 0.5, -1, 1);
    scrollY = pos;
    setCompact(pos > (master.target ? 14 : 48));
    if (wind) wake();
  }
  on(window, 'scroll', (e) => {
    const tg = e.target; const el = tg === document ? document.scrollingElement : tg;
    if (!el || (tg !== document && !(tg.contains && tg.contains(root)))) return;
    scrolled(el.scrollTop, e.timeStamp);
  }, { passive: true, capture: true });
  // A page that cannot scroll (the preview) still gets the movement from the wheel, then lets go again
  let release = 0;
  on(window, 'wheel', (e) => {
    const el = document.scrollingElement;
    if (el && el.scrollHeight > el.clientHeight + 2) return;
    virtual = clamp(virtual + e.deltaY, 0, 600); virtualAt = e.timeStamp;
    scrolled(virtual, e.timeStamp, e.deltaY);
    clearTimeout(release); release = setTimeout(() => { if (alive) { virtual = 0; scrolled(0, performance.now()); } }, 3800);
  }, { passive: true });
  timers.push(() => clearTimeout(release));

  function push(s, strength, sidePush = 0, add = false) {
    if (calm.matches) return;
    const sw = swingK(); if (!sw) return;
    const aim = clamp(strength * 4.8 * sw * s.light, -5.2, 5.2);
    if (add) s.thd = clamp(s.thd + aim, -5.2, 5.2);
    else if (Math.abs(aim) > Math.abs(s.thd) || Math.sign(aim) !== Math.sign(s.thd)) s.thd += (aim - s.thd) * 0.8;
    s.phd += sidePush * sw; s.since = 0; s.sinceP = 0;
    wake();
  }
  function over(s, x, y) {
    const pts = [[0, 0], [s.w, 0], [s.w, s.h], [0, s.h]].map(([lx, ly]) => pt(s, lx, ly));
    const xs = pts.map((p) => p.x); const ys = pts.map((p) => p.y); const m = 4 * us;
    return x >= Math.min(...xs) - m && x <= Math.max(...xs) + m && y >= Math.min(...ys) - m && y <= Math.max(...ys) + m;
  }
  // a fast hand skips from one sample to the next: walk the stretch between them
  function crosses(s, x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (6 * us)));
    for (let i = 0; i <= n; i++) if (over(s, mix(x0, x1, i / n), mix(y0, y1, i / n))) return true;
    return false;
  }
  on(root, 'pointermove', (e) => {
    if (calm.matches || !ready) { pointer = null; return; }
    const rb = root.getBoundingClientRect(); const x = e.clientX - rb.left; const y = e.clientY - rb.top; const t = e.timeStamp;
    if (pointer && t > pointer.t) {
      const dt = (t - pointer.t) / 1000; const vx = (x - pointer.x) / dt; const vy = (y - pointer.y) / dt;
      if (dt < 0.12 && Math.abs(vx) > 60) for (const s of signs) if (crosses(s, pointer.x, pointer.y, x, y)) push(s, clamp(vx / 1500, -1, 1), Math.min(0.5, Math.abs(vy) / 8000 + Math.abs(vx) / 10000));
    }
    pointer = { x, y, t };
  }, { passive: true });
  on(root, 'pointerleave', () => { pointer = null; });
  // Arriving on a sign is enough to set it rocking, away from the side the hand came from
  on(ul, 'pointerover', (e) => {
    if (calm.matches || !ready || e.pointerType === 'touch') return;
    const a = e.target.closest && e.target.closest('a'); if (!a || (e.relatedTarget && a.contains(e.relatedTarget))) return;
    const s = signs.find((q) => q.a === a); const sw = swingK(); if (!s || !sw || Math.abs(s.thd) > 0.9) return;
    const c = pt(s, s.w / 2, s.h / 2); const rb = root.getBoundingClientRect();
    s.thd += (e.clientX - rb.left < c.x ? 1 : -1) * 0.62 * sw * s.light; s.phd += 0.05 * sw; s.since = 0; s.sinceP = 0; wake();
  }, { passive: true });
  on(root, 'pointerdown', (e) => {
    if (calm.matches) return; const rb = root.getBoundingClientRect(); const x = e.clientX - rb.left; const y = e.clientY - rb.top;
    for (const s of signs) if (over(s, x, y)) { const c = pt(s, s.w / 2, s.h / 2); push(s, clamp((c.x - x) / (s.w * 0.5), -1, 1) * 0.6, 0.1, true); }
  }, { passive: true });
  on(ul, 'click', (e) => {
    const a = e.target.closest && e.target.closest('a'); if (!a) return;
    const li = a.closest('li'); if (!li || li.dataset.kind === 'action') return;
    const i = navItems().indexOf(li); if (i < 0 || i === curIndex) return;
    o = { ...o, current: i + 1 }; applyCurrent(); wake();
    const s = states.get(li); if (s) push(s, (i % 2 ? 1 : -1) * 0.6, 0.15, true);
  });

  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { if (!started && ready) intro(); wake(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; } });
  sight.observe(root);

  function intro() {
    started = true; if (calm.matches || !swingK()) return;
    signs.forEach((s, i) => { s.kicks.push({ at: clock + 0.05 + i * 0.05, th: 0.95 - i * 0.05, ph: 0.45 }); });
    wake();
  }

  // ---------------------------------------------------------------- start, update, destroy
  function start() {
    syncLinks(); relayout(true); watchSigns();
    ready = true; if (seen && !started) intro();
  }
  const wait = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  relayout(true); watchSigns();
  wait.then(() => { if (alive) start(); });
  if (document.fonts) on(document.fonts, 'loadingdone', later);
  on(window, 'resize', later);

  return {
    update(next) {
      o = { ...o, ...next };
      const rebuilt = syncLinks();
      if (rebuilt) { collect(); signs.forEach((s) => { s.kNext = null; s.kT = master.target; s.k = master.target; }); }
      relayout(rebuilt); watchSigns(); wake();
    },
    replay() { rest(); render(); started = false; intro(); },
    destroy() {
      alive = false; off.abort(); sizeWatch.disconnect(); sight.disconnect();
      cancelAnimationFrame(raf); cancelAnimationFrame(layoutFrame); timers.forEach((f) => f());
      ul.replaceChildren(...original.map((n) => n.cloneNode(true)));
      for (const c of [plaster, shade, iron]) { c.removeAttribute('width'); c.removeAttribute('height'); }
      wallBox.style.removeProperty('clip-path'); trim.style.removeProperty('transform'); drop.style.removeProperty('transform'); drop.style.removeProperty('opacity');
      root.classList.remove('is-ready'); ['--u', '--fit', 'min-height'].forEach((p) => root.style.removeProperty(p));
    },
  };
}
