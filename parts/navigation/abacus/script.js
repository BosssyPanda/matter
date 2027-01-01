const TAU = Math.PI * 2;
const MAX_LINKS = 5;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const unit = (v) => { const n = Math.hypot(...v); return v.map((x) => x / n); };
// One lamp, top left and towards the viewer. x right, y down, z out of the screen.
const LAMP = unit([-0.52, -0.6, 0.62]);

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

// ---- colour ----
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
probe.canvas.width = 1; probe.canvas.height = 1;
function rgbOf(text, fallback) {
  try { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = String(text).trim() || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return fallback; }
}
const toLin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const toSrgb = (c) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const lin3 = (c) => [toLin(c[0]), toLin(c[1]), toLin(c[2])];
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

const GLAZE = { cobalt: [18, 42, 136], coral: [226, 84, 56], ochre: [200, 134, 36], white: [238, 231, 216] };
const ORDER = ['cobalt', 'coral', 'white', 'ochre'];
const CLAY = [152, 104, 74];

// ---------------------------------------------------------------- a glazed bead, drawn once with real shading
/** A bead seen from the side, its wire running left to right through it. Each one gets its own outline, size of grain and faults. */
const ratioOf = (seed) => 0.85 + (seeded(seed * 7919 + 13)() - 0.5) * 0.12;
function renderBead(d, dpr, seed, glaze, table) {
  const rnd = seeded(seed * 7919 + 13);
  const n1 = valueNoise(seed * 3 + 1); const n2 = valueNoise(seed * 5 + 2); const n3 = valueNoise(seed * 11 + 3);
  const B = (d * dpr) / 2;
  const ratio = 0.85 + (rnd() - 0.5) * 0.12; // the first number drawn: ratioOf(seed) gives the same
  const A = B * ratio;
  const PU = 2.15 + rnd() * 0.3;
  const Wp = Math.ceil(A * 2 + 4); const Hp = Math.ceil(B * 2 + 4);
  const cv = document.createElement('canvas'); cv.width = Wp; cv.height = Hp;
  const ctx = cv.getContext('2d'); const img = ctx.createImageData(Wp, Hp); const px = img.data;
  const cx = Wp / 2; const cy = Hp / 2;
  const base = lin3(glaze).map((c, i) => c * (0.93 + rnd() * 0.12) * (i === 2 ? 1.02 : 1));
  const clay = lin3(CLAY); const tab = lin3(table);
  const flip = rnd() < 0.5 ? -1 : 1;
  // the faults: one that every bead has, a second on about half of them
  const kinds = ['speck', 'bare', 'drip', 'pin', 'crawl'];
  const first = kinds[Math.floor(rnd() * kinds.length)];
  const faults = [first]; if (rnd() < 0.5) faults.push(kinds[Math.floor(rnd() * kinds.length)]);
  const F = {
    speck: { u: (rnd() - 0.5) * 1.0, v: (rnd() - 0.5) * 1.1, r: 0.035 + rnd() * 0.03 },
    bare: { u: flip * (0.74 + rnd() * 0.12), v: (rnd() - 0.5) * 0.7, ru: 0.13 + rnd() * 0.07, rv: 0.15 + rnd() * 0.09, s: rnd() * 40 },
    drip: { u: (rnd() - 0.5) * 0.9, w: 0.04 + rnd() * 0.025, ph: rnd() * 6, len: 0.5 + rnd() * 0.3 },
    pin: { u: (rnd() - 0.5) * 0.9, v: -0.15 + rnd() * 0.7, r: 0.018 + rnd() * 0.012 },
    crawl: { u: -flip * (0.62 + rnd() * 0.2), v: (rnd() - 0.5) * 0.9, r: 0.2 + rnd() * 0.12, s: rnd() * 40 },
  };
  const winW = 0.3 * (1 + (rnd() - 0.5) * 0.35); const winH = 0.4 * (1 + (rnd() - 0.5) * 0.3); const winX = -0.42 + (rnd() - 0.5) * 0.08; const winY = -0.55 + (rnd() - 0.5) * 0.08;
  const Lw = unit([winX, winY, 0.72]);
  const gloss0 = 0.85 + rnd() * 0.15;
  for (let y = 0; y < Hp; y++) {
    for (let x = 0; x < Wp; x++) {
      const u = (x + 0.5 - cx) / A; const v = (y + 0.5 - cy) / B; const au = Math.abs(u);
      const f = au ** PU + v * v;
      if (f > 1.1) continue;
      const gx = (PU * au ** (PU - 1)) / A; const gy = (2 * v) / B;
      const g = Math.hypot(gx, gy) + 1e-6;
      const alpha = clamp(0.5 + (1 - f) / g, 0, 1);
      if (alpha <= 0) continue;
      const w = Math.sqrt(Math.max(0, 1 - f));
      let nx = ((PU * au ** (PU - 1)) * Math.sign(u) * B) / A; let ny = 2 * v; let nz = 2 * w;
      // the glaze is never quite flat: a slow swell and a fine peel
      const e = 0.02;
      const sx = (n1(u * 2.2 + 9 + e, v * 2.2) - n1(u * 2.2 + 9 - e, v * 2.2)) / (2 * e); const sy = (n1(u * 2.2 + 9, v * 2.2 + e) - n1(u * 2.2 + 9, v * 2.2 - e)) / (2 * e);
      const px_ = (n2(u * 15, v * 15 + 4 + e) - n2(u * 15, v * 15 + 4 - e)) / (2 * e); const py_ = (n2(u * 15 + e, v * 15 + 4) - n2(u * 15 - e, v * 15 + 4)) / (2 * e);
      nx += 0.052 * sx * 2 + 0.012 * py_ * 2; ny += 0.052 * sy * 2 + 0.012 * px_ * 2;
      let albedo = base.slice(); let gloss = gloss0; let bump = 0;
      const pool = smooth(-0.3, 0.95, v + 0.22 * n3(u * 1.6, v * 1.6));
      const sp2 = n2(u * 44 + 3, v * 44 + 9); const mott = (1 + 0.05 * n2(u * 6 + 5, v * 6)) * (1 + 0.13 * n3(u * 2.3 + 7, v * 2.3)) * (sp2 > 0.78 ? 0.78 : 1);
      let thin = smooth(0.8, 0.985, au) * (0.65 + 0.5 * (n3(u * 5 + 2, v * 5) * 0.5 + 0.5));
      // faults
      for (const k of faults) {
        if (k === 'speck') {
          const r = Math.hypot(u - F.speck.u, (v - F.speck.v) * 1.0);
          if (r < F.speck.r) { albedo = [0.02, 0.014, 0.012]; gloss *= 0.7; } else if (r < F.speck.r * 2.6) thin += 0.5 * smooth(F.speck.r * 2.6, F.speck.r, r);
          if (r < F.speck.r * 1.5) bump += 0.16 * smooth(F.speck.r * 1.5, 0, r);
        } else if (k === 'bare') {
          const r = Math.hypot((u - F.bare.u) / F.bare.ru, (v - F.bare.v) / F.bare.rv) + 0.22 * n2(u * 9 + F.bare.s, v * 9);
          if (r < 1) { albedo = clay.map((c, i) => c * (0.85 + 0.3 * (n3(u * 22, v * 22) * 0.5 + 0.5)) * (i === 0 ? 1.05 : 1)); gloss = 0.05; bump -= 0.1; } else if (r < 1.3) { thin += 0.7 * smooth(1.3, 1, r); }
        } else if (k === 'drip') {
          const cu = F.drip.u + 0.05 * Math.sin(v * 3.4 + F.drip.ph);
          const t = smooth(-0.35, -0.1, v) * smooth(F.drip.len, F.drip.len - 0.2, v);
          const bead = Math.exp(-(((v - F.drip.len + 0.08) / 0.09) ** 2)) * 0.8;
          const wd = F.drip.w * (1 + bead * 0.6);
          const q = Math.abs(u - cu) / wd;
          if (q < 1.6) { const s = (1 - smooth(0.6, 1.6, q)) * Math.max(t, bead); albedo = albedo.map((c) => c * (1 - 0.22 * s)); bump += 0.18 * s; }
        } else if (k === 'pin') {
          const r = Math.hypot(u - F.pin.u, v - F.pin.v);
          if (r < F.pin.r) { albedo = albedo.map((c) => c * 0.12); bump -= 0.4; } else if (r < F.pin.r * 2.2) bump += 0.35 * Math.sin(smooth(F.pin.r, F.pin.r * 2.2, r) * Math.PI);
        } else if (k === 'crawl') {
          const r = Math.hypot(u - F.crawl.u, v - F.crawl.v) / F.crawl.r + 0.3 * n2(u * 7 + F.crawl.s, v * 7);
          thin += 1.4 * smooth(1, 0.15, r);
        }
      }
      nx += bump * (u > 0 ? 1 : -1) * 0.05; ny += bump * (v > 0 ? 1 : -1) * 0.05;
      albedo = albedo.map((c) => c * mott * (1 - 0.38 * pool));
      const lum = albedo[0] * 0.2 + albedo[1] * 0.7 + albedo[2] * 0.1; const th = clamp(thin, 0, 1) * (0.14 + 0.28 * smooth(0.02, 0.2, lum)); // a dark glaze runs thin to brown, never to pink
      albedo = albedo.map((c, i) => mix(c, mix(clay[i] * 0.9, c * 1.5, 0.5 * (1 - smooth(0.02, 0.2, lum))), th));
      gloss *= 1 - 0.7 * clamp(thin, 0, 1);
      const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
      const ndl = nx * LAMP[0] + ny * LAMP[1] + nz * LAMP[2];
      const diff = Math.max(0, (ndl + 0.12) / 1.12) ** 1.3;
      const skyK = 0.5 - 0.5 * ny; const bounceK = Math.max(0, ny);
      const cr = [0, 1, 2].map((i) => {
        const direct = [1.0, 0.92, 0.8][i] * 2.7 * diff;
        const amb = ([0.55, 0.66, 0.78][i] * 0.22 * skyK + tab[i] * 0.3 * bounceK + 0.02) * (1 - 0.4 * smooth(0.6, 1, au));
        return albedo[i] * (direct + amb);
      });
      // the clear glaze mirrors the room: a window at the top left, the pale table underneath, the dark frame at both sides
      const rx = 2 * nz * nx; const ry = 2 * nz * ny; const rz = 2 * nz * nz - 1;
      const up = -ry;
      let env = 0.1 + 0.26 * smooth(-0.2, 0.9, up);
      if (ry > 0) env = mix(env, 0.3, smooth(0, 0.45, ry));
      const box = smooth(winW, winW * 0.55, Math.abs(rx - Lw[0])) * smooth(winH, winH * 0.55, Math.abs(ry - Lw[1])) * (rz > 0 ? 1 : 0);
      env += box * 12 * (0.5 + 0.5 * smooth(winH, -winH, ry - Lw[1]));
      env *= 1 - 0.72 * smooth(0.6, 0.9, Math.abs(rx)) * smooth(0.55, 0.15, Math.abs(ry));
      const fr = 0.05 + 0.5 * (1 - nz) ** 5;
      const lampSpec = Math.max(0, rx * LAMP[0] + ry * LAMP[1] + rz * LAMP[2]) ** 260 * 1.8;
      const sp = (env * fr + lampSpec * 0.6) * gloss;
      const o = (y * Wp + x) * 4;
      for (let i = 0; i < 3; i++) {
        let c = cr[i] + sp * [1, 0.98, 0.94][i];
        c = 1 - Math.exp(-1.3 * c);
        px[o + i] = clamp(toSrgb(c), 0, 255);
      }
      px[o + 3] = alpha * 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return { cv, hw: A / dpr, hh: B / dpr, w: Wp / dpr, h: Hp / dpr };
}

function renderShadow(hw, hh, blur) {
  const pad = blur * 1.6; const w = Math.ceil((hw + pad) * 2); const h = Math.ceil((hh + pad) * 2);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.translate(w / 2, h / 2); ctx.scale((hw + blur * 0.2) / (hh + blur * 0.2), 1);
  const R = hh + blur * 0.2;
  const g = ctx.createRadialGradient(0, 0, Math.max(0, R - blur * 1.5), 0, 0, R + blur * 0.9);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.5, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R + blur * 0.9, 0, TAU); ctx.fill();
  return { cv, w, h };
}

// ---------------------------------------------------------------- the stone table
function paintTable(cv, W, H, dpr, ground, geo, dark) {
  const w = Math.round(W * dpr); const h = Math.round(H * dpr);
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const r = seeded(5); const nA = valueNoise(21); const nB = valueNoise(22); const nC = valueNoise(23);
  ctx.fillStyle = css(ground); ctx.fillRect(0, 0, w, h);
  // slow mottling, painted small and stretched
  const lw = Math.max(8, Math.ceil(W / 7)); const lh = Math.max(8, Math.ceil(H / 7));
  const lc = document.createElement('canvas'); lc.width = lw; lc.height = lh; const lx = lc.getContext('2d'); const li = lx.createImageData(lw, lh);
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const n = nA(x / 26, y / 21) * 0.65 + nB(x / 9, y / 7.5) * 0.28 + nC(x / 2.6, y / 2.6) * 0.07;
    const o = (y * lw + x) * 4; const lit = n > 0;
    li.data[o] = lit ? 255 : 20; li.data[o + 1] = lit ? 252 : 34; li.data[o + 2] = lit ? 246 : 48; li.data[o + 3] = Math.abs(n) * (lit ? 60 : 50);
  }
  lx.putImageData(li, 0, 0);
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(lc, 0, 0, w, h);
  // the lamp: a pool of light at the top left, the far corner in shade
  const reach = Math.max(w, h * 1.6); const gr = ctx.createRadialGradient(w * 0.2, -h * 0.12, reach * 0.04, w * 0.2, -h * 0.12, reach * 1.05); // the lamp reaches as far down as across
  gr.addColorStop(0, 'rgba(255,249,238,.44)'); gr.addColorStop(0.3, 'rgba(255,249,238,.1)'); gr.addColorStop(0.62, 'rgba(24,38,52,.2)'); gr.addColorStop(1, 'rgba(14,24,38,.58)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
  // honed grain: fine noise over the whole table
  const gw = Math.ceil(W); const gh = Math.ceil(H); const gi = ctx.createImageData(gw, gh); const gd = gi.data;
  for (let i = 0; i < gw * gh; i++) { const v = r() < 0.5 ? 255 : 0; gd[i * 4] = v; gd[i * 4 + 1] = v; gd[i * 4 + 2] = v; gd[i * 4 + 3] = 6 + r() * 15; }
  const gc = document.createElement('canvas'); gc.width = gw; gc.height = gh; gc.getContext('2d').putImageData(gi, 0, 0); ctx.drawImage(gc, 0, 0, w, h);
  // flecks and pits of the stone
  const n = Math.round((W * H) / 260);
  for (let i = 0; i < n; i++) {
    const x = r() * w; const y = r() * h; const s = (0.6 + r() * r() * 1.8) * dpr; const k = r();
    ctx.fillStyle = k < 0.62 ? `rgba(${dark[0] | 0},${dark[1] | 0},${dark[2] | 0},${0.1 + r() * 0.3})` : `rgba(255,252,246,${0.12 + r() * 0.3})`;
    ctx.fillRect(x, y, s * (0.8 + r()), s);
  }
  for (let i = 0; i < 7; i++) {
    const x = r() * w; const y = r() * h; const s = (1.2 + r() * 1.5) * dpr;
    ctx.fillStyle = `rgba(${dark[0] | 0},${dark[1] | 0},${dark[2] | 0},.42)`; ctx.beginPath(); ctx.ellipse(x, y, s, s * 0.8, r() * 3, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,252,246,.38)'; ctx.beginPath(); ctx.ellipse(x + s * 0.5, y + s * 0.6, s * 0.7, s * 0.3, 0.5, 0, TAU); ctx.fill();
  }
  // one old crack, hardly there (only where nothing is written over it)
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  let vx = w * (0.03 + r() * 0.04); let vy = h * 0.86; const pts = [[vx, vy]];
  for (let i = 0; i < 20; i++) { vx += (5 + r() * 9) * dpr; vy += (r() - 0.55) * 6 * dpr; pts.push([vx, vy]); }
  if (geo.wide) for (const [col, off, wd] of [['rgba(255,252,246,.3)', 1.1, 1.1], [`rgba(${dark[0] | 0},${dark[1] | 0},${dark[2] | 0},.34)`, 0, 1.0]]) {
    ctx.strokeStyle = col; ctx.lineWidth = wd * dpr; ctx.beginPath(); pts.forEach(([x, y], i) => { if (i) ctx.lineTo(x + off * dpr, y + off * dpr); else ctx.moveTo(x + off * dpr, y + off * dpr); }); ctx.stroke();
  }
  // the frame stands above the table: its shadow falls down and to the right
  const { fx0, fx1, fy0, fy1, T, S } = geo;
  const shade = (dx, dy, blur, alpha) => {
    ctx.save(); ctx.shadowColor = `rgba(${(dark[0] * 0.45) | 0},${(dark[1] * 0.5) | 0},${(dark[2] * 0.6) | 0},${alpha})`; ctx.shadowBlur = blur * dpr; ctx.shadowOffsetX = (dx + 10000) * dpr; ctx.shadowOffsetY = dy * dpr;
    ctx.translate(-10000 * dpr, 0); ctx.fillStyle = '#000';
    ctx.beginPath(); ctx.rect(fx0 * dpr, fy0 * dpr, T * dpr, (fy1 - fy0) * dpr); ctx.rect((fx1 - T) * dpr, fy0 * dpr, T * dpr, (fy1 - fy0) * dpr);
    ctx.rect(fx0 * dpr, fy0 * dpr, (fx1 - fx0) * dpr, T * dpr); ctx.rect(fx0 * dpr, (fy1 - T) * dpr, (fx1 - fx0) * dpr, T * dpr);
    ctx.fill(); ctx.restore();
  };
  shade(26 * S, 31 * S, 30 * S, 0.62); shade(5 * S, 6.5 * S, 6 * S, 0.55);
}

// ---------------------------------------------------------------- the walnut frame
function paintFrame(cv, W, H, dpr, timber, geo, queue = (f) => f()) {
  const w = Math.round(W * dpr); const h = Math.round(H * dpr);
  const off = document.createElement('canvas'); off.width = w; off.height = h; // drawn aside, put on the page in one go
  const ctx = off.getContext('2d');
  const nA = valueNoise(31); const nB = valueNoise(32); const nC = valueNoise(33); const nD = valueNoise(34);
  const { fx0, fx1, fy0, fy1, T } = geo;
  const lamp = (X, Y) => Math.exp(-(((X - 0.12 * W) / (0.62 * W)) ** 2 + ((Y + 0.25 * H) / (1.0 * H)) ** 2));
  const board = (x0, y0, bw, bh, horizontal, seed, edges) => {
    // device pixels, whole ones, so the joints meet
    const X0 = Math.round(x0 * dpr); const Y0 = Math.round(y0 * dpr); const X1 = Math.round((x0 + bw) * dpr); const Y1 = Math.round((y0 + bh) * dpr);
    const cx0 = Math.max(0, X0); const cy0 = Math.max(0, Y0); const cx1 = Math.min(w, X1); const cy1 = Math.min(h, Y1);
    const bwp = cx1 - cx0; const bhp = cy1 - cy0; if (bwp < 1 || bhp < 1) return;
    const img = ctx.createImageData(bwp, bhp); const d = img.data;
    const dark = timber.map((c) => c * 0.42); const light = timber.map((c, i) => c * 2.05 + [12, 5, 0][i]); const sap = [104, 74, 52];
    for (let y = 0; y < bhp; y++) {
      const Yp = cy0 + y; const Yc = Yp / dpr;
      for (let x = 0; x < bwp; x++) {
        const Xp = cx0 + x; const Xc = Xp / dpr;
        const s = (horizontal ? Xc : Yc) + seed * 53; const c = (horizontal ? Yc : Xc) + seed * 7;
        const warp = 6 * nA(s / 170, c / 24);
        const ring = (c + warp + 5 * nB(s / 430, c / 46)) / 3.3;
        const t = ring - Math.floor(ring);
        const stripe = (Math.sin(t * TAU) * 0.5 + 0.5) ** 1.5;
        const fine = nC(s / 30, c / 0.75) * 0.5 + 0.5;
        const fibre = nC(s / 8 + 17, c / 0.33) * 0.5 + 0.5;
        const tone = 0.56 * stripe + 0.28 * fine + 0.16 * fibre;
        const sapw = smooth(0.74, 0.92, nD(s / 260 + 3, c / 15)) * 0.35;
        const px = (X, Y, wood) => [mix(dark[0], light[0], tone), mix(dark[1], light[1], tone), mix(dark[2], light[2], tone)].map((v, i) => mix(v, sap[i], sapw));
        const col = px();
        // light: a pool at the top left, oil on the wood, a chamfer on each edge
        const pool = 0.7 + 0.85 * lamp(Xc, Yc);
        const lx = (Xp - X0) / dpr; const ly = (Yp - Y0) / dpr; const rx = (X1 - Xp - 1) / dpr; const by = (Y1 - Yp - 1) / dpr;
        let edge = 1;
        if (edges.t && ly < 2.2) edge += 0.95 * (1 - ly / 2.2); if (edges.l && lx < 2.2) edge += 0.75 * (1 - lx / 2.2);
        if (edges.b && by < 2.2) edge *= 0.42 + 0.58 * (by / 2.2); if (edges.r && rx < 2.2) edge *= 0.48 + 0.52 * (rx / 2.2);
        if ((edges.t && ly < 0.6) || (edges.l && lx < 0.6)) edge *= 0.8;
        const sheen = 1 + 0.32 * Math.exp(-((((horizontal ? ly : lx) - 0.3 * (horizontal ? bh : bw)) / (0.22 * (horizontal ? bh : bw))) ** 2)) * lamp(Xc, Yc);
        const k = pool * edge * sheen;
        const o = (y * bwp + x) * 4;
        d[o] = clamp(col[0] * k, 0, 255); d[o + 1] = clamp(col[1] * k, 0, 255); d[o + 2] = clamp(col[2] * k, 0, 255); d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, cx0, cy0);
    // open pores
    const r = seeded(seed * 97 + 5); const count = Math.round((bw * bh) / 70);
    ctx.lineCap = 'round'; ctx.lineWidth = 0.7 * dpr;
    for (let i = 0; i < count; i++) {
      const X = cx0 + r() * bwp; const Y = cy0 + r() * bhp; const L = (2 + r() * 7) * dpr;
      ctx.strokeStyle = `rgba(6,3,2,${0.16 + r() * 0.3})`; ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(horizontal ? X + L : X, horizontal ? Y : Y + L); ctx.stroke();
    }
  };
  const L = fx0 + T; const R = fx1 - T;
  queue(() => board(L, fy0, R - L, T, true, 1, { t: true, b: true }));
  queue(() => board(L, fy1 - T, R - L, T, true, 2, { t: true, b: true }));
  queue(() => board(fx0, fy0, T, fy1 - fy0, false, 3, { t: true, l: true, r: true, b: true }));
  queue(() => board(fx1 - T, fy0, T, fy1 - fy0, false, 4, { t: true, l: true, r: true, b: true }));
  queue(() => {
  // the joints: a hair of shadow where the rail runs into the post, and a pair of wooden pegs
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  for (const x of [fx0 + T, fx1 - T - 0.8]) for (const y of [fy0, fy1 - T]) ctx.fillRect(Math.round(x * dpr), Math.max(0, Math.round(y * dpr)), Math.max(1, Math.round(0.8 * dpr)), Math.min(h, Math.round(T * dpr)));
  for (const [x, y] of [[fx0 + T / 2, fy0 + T / 2], [fx0 + T / 2, fy1 - T / 2], [fx1 - T / 2, fy0 + T / 2], [fx1 - T / 2, fy1 - T / 2]]) {
    if (y < 0 || y > H) continue;
    const pr = T * 0.11; const g = ctx.createRadialGradient((x - pr * 0.3) * dpr, (y - pr * 0.3) * dpr, 0, x * dpr, y * dpr, pr * dpr);
    g.addColorStop(0, 'rgba(138,98,66,1)'); g.addColorStop(1, 'rgba(70,44,28,1)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x * dpr, y * dpr, pr * dpr, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.55)'; ctx.lineWidth = 0.8 * dpr; ctx.stroke();
  }
  // a carpenter's mark, cut with a knife across the top rail
  const mx = fx0 + (fx1 - fx0) * 0.58; const my = fy0 + T * 0.55;
  if (my > 3) {
    ctx.strokeStyle = 'rgba(214,170,128,.55)'; ctx.lineWidth = 0.8 * dpr; ctx.beginPath();
    ctx.moveTo(mx * dpr, (my - 5) * dpr); ctx.lineTo((mx + 4) * dpr, (my + 4) * dpr); ctx.lineTo((mx - 4.5) * dpr, (my + 3.2) * dpr); ctx.closePath(); ctx.stroke();
  }
  });
  queue(() => { cv.width = w; cv.height = h; cv.getContext('2d').drawImage(off, 0, 0); });
}

// ================================================================= the part
export function mount(root, options = {}) {
  let o = { links: 'Menu, Allergies, Term dates, Contact', current: 2, beads: 5, ...options };
  const table = root.querySelector('.mt-abacus__table'); const beadsCv = root.querySelector('.mt-abacus__beads'); const frameCv = root.querySelector('.mt-abacus__frame');
  const nameEl = root.querySelector('.mt-abacus__name'); const ul = root.querySelector('.mt-abacus__rows');
  const original = [...ul.childNodes].map((n) => n.cloneNode(true));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });

  let W = 0; let H = 0; let dpr = 1; let geo = null; let rows = []; let links = [];
  let ground = [184, 198, 206]; let timber = [43, 26, 18]; let dark = [70, 86, 98]; let colourKey = '';
  let ready = false; let fontsOk = false; let alive = true; let seen = true; let raf = 0; let last = 0; let clock = 0; let curIndex = 1; let drag = null; let suppress = false; let hover = false;
  let tap = -1; let wheelAcc = 0; let started = false; let layoutRaf = 0; let spyRaf = 0; const jobs = []; let jobRaf = 0; const timers = new Set(); let events = []; let tableReady = false; let frameReady = false;
  const bx = beadsCv.getContext('2d');

  const slug = (t) => `#${String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page'}`;
  const wanted = () => String(o.links ?? '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, MAX_LINKS);
  function syncLinks() {
    const want = wanted(); const have = [...ul.children].map((li) => li.querySelector('.mt-abacus__label').textContent);
    if (want.length === have.length && want.every((t, i) => t === have[i])) return false;
    ul.replaceChildren(...want.map((t) => {
      const li = document.createElement('li'); li.className = 'mt-abacus__row';
      const a = document.createElement('a'); a.className = 'mt-abacus__link'; a.setAttribute('href', slug(t)); a.setAttribute('draggable', 'false');
      const s = document.createElement('span'); s.className = 'mt-abacus__label'; s.textContent = t; a.append(s); li.append(a); return li;
    }));
    return true;
  }
  function applyCurrent() {
    const n = ul.children.length; curIndex = clamp(Math.round(Number(o.current) || 1) - 1, 0, Math.max(0, n - 1));
    [...ul.children].forEach((li, i) => { const a = li.firstElementChild; if (i === curIndex) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }

  // ---------------------------------------------------------------- work in slices, so that nothing else on the page waits
  function work() {
    jobRaf = 0; const t0 = performance.now();
    const budget = ready ? 7 : 15; while (jobs.length && performance.now() - t0 < budget) jobs.shift()();
    if (jobs.length) jobRaf = requestAnimationFrame(work); else draw();
  }
  const later = (fn) => { jobs.push(fn); if (!jobRaf && alive) jobRaf = requestAnimationFrame(work); };

  // ---------------------------------------------------------------- where everything stands
  function readColours() {
    const cs = getComputedStyle(root);
    const key = ['--ground', '--timber'].map((n) => cs.getPropertyValue(n)).join('|');
    if (key === colourKey) return false;
    colourKey = key; ground = rgbOf(cs.getPropertyValue('--ground'), ground); timber = rgbOf(cs.getPropertyValue('--timber'), timber);
    dark = ground.map((c) => c * 0.3);
    return true;
  }
  function fitTitle() {
    const bw = parseFloat(getComputedStyle(nameEl).width); const bh = parseFloat(getComputedStyle(nameEl).height);
    if (!(bw > 8 && bh > 8)) return;
    let lo = 16; let hi = Math.min(bh, 0.36 * H + 40, 230);
    const fits = (s) => { nameEl.style.setProperty('--tsize', `${s}px`); return nameEl.scrollWidth <= nameEl.clientWidth + 1 && nameEl.scrollHeight <= nameEl.clientHeight + 1; };
    if (fits(hi)) return;
    for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
    nameEl.style.setProperty('--tsize', `${Math.floor(lo)}px`);
  }
  function layout() {
    W = root.offsetWidth; H = root.offsetHeight;
    if (W < 80 || H < 60) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1); while (W * H * dpr * dpr > 4.2e6 && dpr > 1) dpr -= 0.25;
    const lis = [...ul.children]; const nR = Math.max(1, lis.length);
    const S = clamp(H / 464, 0.4, 1.2); const T = Math.round(clamp(Math.min(40 * S, 0.045 * W), 8, 52));
    const ls = clamp(18 * S, 13.5, 21); root.style.setProperty('--lsize', `${ls.toFixed(2)}px`);
    lis.forEach((li) => { const l = li.firstElementChild.firstElementChild; l.style.width = 'auto'; l.style.display = 'inline-flex'; l.style.position = 'static'; });
    const maxName = Math.ceil(Math.max(0, ...lis.map((li) => li.firstElementChild.firstElementChild.offsetWidth))) + 6;
    lis.forEach((li) => { const l = li.firstElementChild.firstElementChild; l.style.removeProperty('width'); l.style.removeProperty('display'); l.style.removeProperty('position'); });
    let wide = W >= 720 && W / H >= 1.45;
    const mR = Math.max(12, Math.round(0.024 * W));
    let fx0; let fx1 = W - mR; let fy0; let fy1 = H + Math.round(0.32 * T); let nx0; let nx1; let title;
    if (wide) {
      const FW = clamp(0.5 * W, 220, 1.7 * H + 100); fx0 = Math.round(fx1 - FW);
      nx1 = fx0 - Math.round(20 * S); nx0 = nx1 - maxName;
      const tl = Math.max(22, Math.round(0.03 * W)); const tr = nx0 - Math.max(24, Math.round(0.03 * W));
      if (tr - tl < 0.2 * W) wide = false; else title = { left: tl, top: Math.round(0.08 * H), width: tr - tl, height: Math.round(0.82 * H) };
      fy0 = -Math.round(0.32 * T);
    }
    if (!wide) {
      const pad = Math.max(12, Math.round(0.04 * W)); const tH = clamp(Math.round(0.17 * H), 34, 120);
      title = { left: pad, top: Math.round(pad * 0.5), width: W - 2 * pad, height: tH };
      const colW = Math.min(maxName, Math.round(0.36 * W)); nx0 = pad; nx1 = pad + colW; fx0 = nx1 + Math.round(14 * S); fy0 = tH + Math.round(pad * 0.6);
    }
    const y0 = fy0 + T; const y1 = fy1 - T; const pitch = (y1 - y0) / nR;
    const xl = fx0 + T; const xr = fx1 - T; const run = xr - xl;
    let d = Math.min(pitch * 0.84, 0.19 * H * (wide ? 1 : 1.3), 92); d = Math.max(12, Math.min(d, run / (0.86 * 4.4)));
    const nb = clamp(Math.round(Number(o.beads) || 5), 3, 9); d = Math.max(16, Math.min(d, (run * 0.74) / (0.86 * nb)));
    geo = { S, T, fx0, fx1, fy0, fy1, xl, xr, pitch, y0, d, nb, nR, wide, nx0, nx1, maxName, title };
    // the words
    Object.assign(nameEl.style, { left: `${title.left}px`, top: `${title.top}px`, width: `${title.width}px`, height: `${title.height}px` });
    lis.forEach((li, i) => {
      const top = Math.round(y0 + pitch * i);
      Object.assign(li.style, { left: `${nx0}px`, top: `${top}px`, width: `${fx1 - nx0}px`, height: `${Math.round(pitch)}px` });
      const l = li.firstElementChild.firstElementChild; Object.assign(l.style, { width: `${nx1 - nx0}px` });
    });
    fitTitle();
    return true;
  }

  // ---------------------------------------------------------------- the beads
  const hashOf = (s) => [...s].reduce((n, c) => Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
  function buildRows() {
    const lis = [...ul.children]; const labels = lis.map((li) => li.querySelector('.mt-abacus__label').textContent);
    const old = rows; rows = [];
    labels.forEach((label, r) => {
      const h = hashOf(`${label}${r}`); const rnd = seeded(h);
      const n = geo.nb - (r === (h % lis.length) && geo.nb > 4 && rnd() < 0.5 ? 1 : 0);
      const main = ORDER[r % ORDER.length]; const odd = (1 + (h >> 3) % Math.max(1, n - 2));
      const was = old[r];
      const beads = [];
      for (let i = 0; i < n; i++) {
        const sz = 0.93 + rnd() * 0.12; const glaze = i === odd && n > 3 ? ORDER[(r + 2 + (h % 2)) % ORDER.length] : main;
        const seed = (h % 9973) + i * 131 + r * 17; const prev = was && was.beads[i]; const same = prev && prev.seed === seed && prev.glaze === glaze;
        const tilt = (rnd() - 0.5) * 0.06; const yo = (rnd() - 0.5) * 0.05;
        beads.push({ seed, glaze, tilt, yo, d: geo.d * sz, x: same ? prev.x : 0, v: 0, rot: 0, rotv: 0, spr: same ? prev.spr : null, sh: same ? prev.sh : null, sprD: same ? prev.sprD : 0, sprKey: same ? prev.sprKey : '', hw: 0 });
      }
      rows.push({ label, beads, y: geo.y0 + geo.pitch * (r + 0.5), sag: r === (h >> 5) % lis.length ? 0.012 * geo.d : 0, vib: 0, vibv: 0, side: r === curIndex ? 'right' : 'left', idle: null, hw: 0 });
    });
    for (const row of rows) for (const b of row.beads) b.hw = 0.5 * b.d * ratioOf(b.seed);
  }
  function sprites() {
    const bd = Math.min(dpr, 1.5); const key = (b) => `${Math.round(b.d)}:${bd}:${ground.join(',')}`;
    for (const row of rows) for (const b of row.beads) {
      const k = key(b);
      if (b.sprKey === k && b.spr) continue;
      later(() => {
        const s = renderBead(b.d, bd, b.seed, GLAZE[b.glaze], ground);
        b.spr = s; b.sprD = b.d; b.sprKey = k; b.hw = s.hw; b.sh = renderShadow(s.hw, s.hh, b.d * 0.2);
      });
    }
  }
  function packed(row, side) {
    const out = []; const gap = 0;
    if (side === 'left') { let x = geo.xl; row.beads.forEach((b) => { out.push(x + b.hw); x += 2 * b.hw + gap; }); } else { let x = geo.xr; for (let i = row.beads.length - 1; i >= 0; i--) { const b = row.beads[i]; out[i] = x - b.hw; x -= 2 * b.hw + gap; } }
    return out;
  }
  function snapAll() { rows.forEach((row) => { const p = packed(row, row.side); row.beads.forEach((b, i) => { b.x = p[i]; b.v = 0; b.rot = 0; b.rotv = 0; }); row.vib = 0; row.vibv = 0; }); }

  // ---------------------------------------------------------------- the push: one bead after the next, front bead first
  const MU = () => 1500 * (geo.d / 80);
  function send(row, side, at) {
    row.side = side; const p = packed(row, side); const dir = side === 'right' ? 1 : -1;
    const order = row.beads.map((b, i) => i); if (dir > 0) order.reverse(); // the bead nearest the target goes first
    let k = 0;
    order.forEach((i) => {
      const b = row.beads[i]; const dist = Math.abs(p[i] - b.x); if (dist < 1.2) return;
      events.push({ at: at + k * 0.022, b, v: dir * Math.sqrt(2 * MU() * dist) * (1.07 + Math.random() * 0.03) });
      k++;
    });
  }
  function settleAll(at = 0, except = -1) {
    rows.forEach((row, r) => { if (r === except) return; const want = r === curIndex ? 'right' : 'left'; const p = packed(row, want); if (row.side !== want || row.beads.some((b, i) => Math.abs(b.x - p[i]) > 1.5)) send(row, want, clock + at + Math.abs(r - curIndex) * 0.0); });
    wake();
  }
  function setCurrent(i, push = true) {
    if (i === curIndex) return; o = { ...o, current: i + 1 }; applyCurrent();
    if (calm.matches) { rows.forEach((r, k) => { r.side = k === curIndex ? 'right' : 'left'; }); snapAll(); draw(); return; }
    // the row that was pushed across goes back first, then the new one is pushed over
    settleAll(0); wake();
  }

  // ---------------------------------------------------------------- physics: beads on a wire, soft contacts
  const K = 16400; const C = 100;
  function physics(dt) {
    const mu = MU(); const n = Math.max(1, Math.ceil(dt * 240)); const h = dt / n;
    for (let s = 0; s < n; s++) {
      for (const row of rows) {
        const bs = row.beads; const f = new Array(bs.length).fill(0);
        for (let i = 0; i < bs.length; i++) {
          const b = bs[i];
          if (drag && drag.b === b) f[i] += 22000 * (drag.x - b.x) - 240 * b.v;
          // left wall, right wall
          const penL = geo.xl - (b.x - b.hw); if (penL > 0) { f[i] += K * penL + (b.v < 0 ? -C * b.v : 0); if (b.v < -20 && !b.hitL) impact(row, i, -b.v, 0.5); b.hitL = true; } else b.hitL = false;
          const penR = (b.x + b.hw) - geo.xr; if (penR > 0) { f[i] -= K * penR + (b.v > 0 ? C * b.v : 0); if (b.v > 20 && !b.hitR) impact(row, i, b.v, 0.5); b.hitR = true; } else b.hitR = false;
          if (i < bs.length - 1) {
            const c = bs[i + 1]; const pen = (b.x + b.hw) - (c.x - c.hw);
            if (pen > 0) { const vr = b.v - c.v; const F = Math.max(0, K * pen + C * vr); f[i] -= F; f[i + 1] += F; if (vr > 25 && !b.hit) impact(row, i, vr, 0.5); b.hit = true; } else b.hit = false;
          }
        }
        for (let i = 0; i < bs.length; i++) {
          const b = bs[i]; b.v += f[i] * h; b.x += b.v * h;
          if (!(drag && drag.b === b)) { const fr = mu * h; if (Math.abs(b.v) <= Math.max(fr * 1.5, 12) && Math.abs(f[i]) <= mu) b.v = 0; else b.v -= Math.sign(b.v) * fr; b.v *= Math.exp(-0.1 * h); }
          // wobble on the wire
          b.rotv += (-1500 * b.rot - 16 * b.rotv) * h; b.rot += b.rotv * h;
        }
        row.vibv += (-1900 * row.vib - 7 * row.vibv) * h; row.vib += row.vibv * h;
      }
    }
  }
  function impact(row, i, speed, share) {
    const S = geo.S; row.vibv += clamp(speed * 0.2, 0, 150) * Math.sign(Math.random() - 0.5) * S * share * 2;
    const b = row.beads[i]; b.rotv += clamp(speed * 0.0036, 0, 2.2) * (Math.random() < 0.5 ? -1 : 1);
    const c = row.beads[i + 1]; if (c) c.rotv += clamp(speed * 0.003, 0, 1.8) * (Math.random() < 0.5 ? -1 : 1);
  }
  const moving = () => events.length > 0 || !!drag || rows.some((r) => Math.abs(r.vib) > 0.015 || Math.abs(r.vibv) > 0.6 || r.beads.some((b) => Math.abs(b.v) > 1.2 || Math.abs(b.rot) > 0.0006 || Math.abs(b.rotv) > 0.01));

  // ---------------------------------------------------------------- drawing
  const wireY = (row, x) => { const s = clamp((x - geo.fx0) / (geo.fx1 - geo.fx0), 0, 1); return row.y + row.sag * 4 * s * (1 - s) + row.vib * Math.sin(Math.PI * s); };
  function draw() {
    if (!geo || W < 4) return;
    const w = Math.round(W * dpr); const h = Math.round(H * dpr);
    if (beadsCv.width !== w || beadsCv.height !== h) { beadsCv.width = w; beadsCv.height = h; }
    bx.setTransform(1, 0, 0, 1, 0, 0); bx.clearRect(0, 0, w, h); bx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const S = geo.S; const offx = 0.17 * geo.d; const offy = 0.23 * geo.d; const wx0 = geo.fx0 + geo.T * 0.5; const wx1 = geo.fx1 - geo.T * 0.5;
    const wt = Math.max(1.6, 3 * S);
    const sdw = `rgba(${(dark[0] * 0.3) | 0},${(dark[1] * 0.38) | 0},${(dark[2] * 0.5) | 0},`;
    const path = (row, dx = 0, dy = 0) => { bx.beginPath(); for (let k = 0; k <= 24; k++) { const x = mix(wx0, wx1, k / 24); bx.lineTo(x + dx, wireY(row, x) + dy); } };
    // shadows on the table: wire, then beads
    bx.lineCap = 'butt';
    for (const row of rows) { bx.strokeStyle = `${sdw}.3)`; bx.lineWidth = wt * 2.2; path(row, offx, offy); bx.stroke(); bx.strokeStyle = `${sdw}.34)`; bx.lineWidth = wt * 1.1; path(row, offx * 0.92, offy * 0.92); bx.stroke(); }
    for (const row of rows) for (const b of row.beads) {
      if (!b.sh) continue; const y = wireY(row, b.x) + b.yo * b.d;
      bx.globalAlpha = 0.78; bx.drawImage(b.sh.cv, b.x + offx - b.sh.w / 2, y + offy - b.sh.h / 2, b.sh.w, b.sh.h); bx.globalAlpha = 1;
    }
    // the wires
    for (const row of rows) {
      bx.lineCap = 'butt';
      bx.strokeStyle = 'rgba(28,34,40,.9)'; bx.lineWidth = wt + 1.1 * S; path(row, 0, 0.5 * S); bx.stroke();
      bx.strokeStyle = '#8a959d'; bx.lineWidth = wt; path(row); bx.stroke();
      bx.strokeStyle = '#d8e1e7'; bx.lineWidth = Math.max(0.9, wt * 0.34); path(row, -0.2 * S, -wt * 0.24); bx.stroke();
    }
    // the beads
    for (const row of rows) for (const b of row.beads) {
      const y = wireY(row, b.x) + b.yo * b.d; const slope = (wireY(row, b.x + 3) - wireY(row, b.x - 3)) / 6;
      const a = Math.atan(slope) + b.rot + b.tilt;
      if (b.spr) {
        const s = b.spr; const k = b.d / b.sprD;
        bx.save(); bx.translate(b.x, y); bx.rotate(a); bx.scale(k, k); bx.drawImage(s.cv, -s.w / 2, -s.h / 2, s.w, s.h); bx.restore();
      } else {
        const g = bx.createRadialGradient(b.x - b.d * 0.16, y - b.d * 0.2, b.d * 0.05, b.x, y, b.d * 0.5); const c = GLAZE[b.glaze];
        g.addColorStop(0, css(c.map((v) => Math.min(255, v * 1.25)))); g.addColorStop(1, css(c.map((v) => v * 0.55)));
        bx.fillStyle = g; bx.beginPath(); bx.ellipse(b.x, y, b.hw || b.d * 0.43, b.d * 0.5, a, 0, TAU); bx.fill();
      }
    }
    // the same lamp as on the table: what is far from it stands in shade (multiplied over beads, wires and their shadows)
    bx.globalCompositeOperation = 'source-atop';
    const reach = Math.max(W, H * 1.6); const lg = bx.createRadialGradient(W * 0.2, -H * 0.12, reach * 0.04, W * 0.2, -H * 0.12, reach * 1.05);
    lg.addColorStop(0, 'rgba(14,24,38,0)'); lg.addColorStop(0.3, 'rgba(14,24,38,0)'); lg.addColorStop(0.62, 'rgba(14,24,38,.08)'); lg.addColorStop(1, 'rgba(10,18,30,.3)');
    bx.fillStyle = lg; bx.fillRect(0, 0, W, H); bx.globalCompositeOperation = 'source-over';
  }
  function wake() { tries = 0; if (!raf && alive && seen) { last = 0; raf = requestAnimationFrame(frame); } }
  function frame(ts) {
    raf = 0; if (!alive || !geo) return;
    const dt = last ? clamp((ts - last) / 1000, 0, 1 / 24) : 1 / 60; last = ts; clock += dt;
    if (events.length) { const rest = []; for (const e of events) { if (clock >= e.at) e.b.v = e.v; else rest.push(e); } events = rest; }
    physics(dt); draw();
    if (moving()) raf = requestAnimationFrame(frame); else if (tidy()) raf = requestAnimationFrame(frame); else { rows.forEach((r) => { r.vib = 0; r.vibv = 0; r.beads.forEach((b) => { b.rot = 0; b.rotv = 0; }); }); draw(); last = 0; }
  }

  let tries = 0;
  /** A bead that stopped short of its place is given another push, at most three times. */
  function tidy() {
    if (drag || tries > 3) return false; let again = false;
    rows.forEach((row) => { if (row.idle) return; const p = packed(row, row.side); if (row.beads.some((b, i) => Math.abs(b.x - p[i]) > 2.2)) { send(row, row.side, clock); again = true; } });
    if (again) tries++; else tries = 0; return again;
  }
  // ---------------------------------------------------------------- the hand: grab a bead, push it along its wire
  const scaleOf = () => { const rb = root.getBoundingClientRect(); return { rb, kx: rb.width / (root.offsetWidth || rb.width || 1) || 1, ky: rb.height / (root.offsetHeight || rb.height || 1) || 1 }; };
  function local(e) { const { rb, kx, ky } = scaleOf(); return { x: (e.clientX - rb.left) / kx, y: (e.clientY - rb.top) / ky }; }
  function armReturn(row) { if (row.idle) { clearTimeout(row.idle); timers.delete(row.idle); } row.idle = setTimeout(() => { row.idle = null; timers.delete(row.idle); if (!drag) settleAll(0); }, 1700); timers.add(row.idle); }
  on(ul, 'pointerdown', (e) => {
    if (e.button > 0 || !geo) return; const p = local(e);
    const li = e.target.closest && e.target.closest('li'); const r = li ? [...ul.children].indexOf(li) : -1; if (r < 0 || !rows[r]) return;
    const row = rows[r]; let hit = null; let best = 1e9;
    for (const b of row.beads) { const dx = Math.abs(p.x - b.x); const dy = Math.abs(p.y - wireY(row, b.x)); if (dx < b.hw + 8 && dy < b.d / 2 + 8 && dx < best) { best = dx; hit = b; } }
    if (!hit) return;
    drag = { b: hit, row, off: p.x - hit.x, x: hit.x, sx: e.clientX, moved: false, pid: e.pointerId, s: [[performance.now(), p.x]] };
    events = events.filter((ev) => ev.b !== hit);
    try { ul.setPointerCapture(e.pointerId); } catch { /* the pointer is gone already */ }
    wake();
  });
  on(ul, 'pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pid) return; const p = local(e);
    if (Math.abs(e.clientX - drag.sx) > 5) drag.moved = true;
    drag.x = p.x - drag.off; drag.s.push([performance.now(), p.x]); if (drag.s.length > 8) drag.s.shift(); wake();
  });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.pid)) return;
    const d = drag; drag = null; const a = d.s[0]; const z = d.s[d.s.length - 1]; const dtm = (z[0] - a[0]) / 1000;
    if (!d.moved) { tap = rows.indexOf(d.row); setTimeout(() => { tap = -1; }, 60); }
    if (d.moved) { d.b.v = dtm > 0.01 ? clamp((z[1] - a[1]) / dtm, -2400, 2400) : 0; suppress = true; setTimeout(() => { suppress = false; }, 0); armReturn(d.row); }
    try { ul.releasePointerCapture(d.pid); } catch { /* released already */ }
    wake();
  };
  on(ul, 'pointerup', release); on(ul, 'pointercancel', release);
  on(ul, 'click', (e) => {
    if (suppress) { e.preventDefault(); e.stopPropagation(); return; }
    const li = e.target.closest && e.target.closest('li'); const i = li ? [...ul.children].indexOf(li) : tap; tap = -1; if (i < 0) return;
    if (i !== curIndex) setCurrent(i); else { const row = rows[i]; if (row) { settleAll(0); } }
  });
  on(ul, 'keydown', (e) => {
    const links_ = [...ul.querySelectorAll('a')]; const at = links_.indexOf(document.activeElement);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = links_[clamp(at + (e.key === 'ArrowDown' ? 1 : -1), 0, links_.length - 1)]; if (n) n.focus(); }
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && at >= 0 && rows[at]) {
      e.preventDefault(); const row = rows[at]; const dir = e.key === 'ArrowRight' ? 1 : -1; const lead = dir > 0 ? row.beads[row.beads.length - 1] : row.beads[0];
      const tail = dir > 0 ? row.beads[0] : row.beads[row.beads.length - 1]; const b = row.beads.find((x) => (dir > 0 ? x.x + x.hw < geo.xr - 2 : x.x - x.hw > geo.xl + 2)) || lead;
      send(row, dir > 0 ? 'right' : 'left', clock); void tail; void b; row.side = at === curIndex ? 'right' : 'left'; armReturn(row); wake();
    }
  });

  // ---------------------------------------------------------------- the page scrolls: the row of the section you are in is the one pushed over
  const scrolls = () => { const se = document.scrollingElement; return !!se && se.scrollHeight > se.clientHeight + 40; };
  function follow() {
    spyRaf = 0; if (!alive || !scrolls()) return;
    const as = [...ul.querySelectorAll('a')]; if (!as.length) return; const se = document.scrollingElement; const doc = root.ownerDocument;
    const targets = as.map((a) => { const h = a.getAttribute('href') || ''; let el = null; try { el = h.length > 1 ? doc.getElementById(decodeURIComponent(h.slice(1))) : null; } catch { el = null; } return el; });
    let idx;
    if (targets.filter(Boolean).length >= 2) { idx = 0; targets.forEach((el, i) => { if (el && el.getBoundingClientRect().top <= innerHeight * 0.38) idx = i; }); } else { const p = se.scrollTop / Math.max(1, se.scrollHeight - se.clientHeight); idx = clamp(Math.floor(p * as.length * 0.999), 0, as.length - 1); }
    if (idx !== curIndex) setCurrent(idx);
  }
  on(window, 'scroll', () => { if (!spyRaf) spyRaf = requestAnimationFrame(follow); }, { passive: true });
  on(root, 'pointerenter', () => { hover = true; }); on(root, 'pointerleave', () => { hover = false; });
  on(root, 'wheel', (e) => {
    if (scrolls() || calm.matches) return; wheelAcc += e.deltaY; if (Math.abs(wheelAcc) < 70) return;
    const step = wheelAcc > 0 ? 1 : -1; wheelAcc = 0; setCurrent(clamp(curIndex + step, 0, ul.children.length - 1));
  }, { passive: true });
  on(window, 'keydown', (e) => {
    if (!hover || scrolls() || ul.contains(document.activeElement)) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setCurrent(clamp(curIndex + (e.key === 'ArrowDown' ? 1 : -1), 0, ul.children.length - 1));
  });

  // ---------------------------------------------------------------- start, resize, update, destroy
  function relayout(full) {
    if (!layout()) return;
    readColours(); buildRows(); applyCurrent();
    rows.forEach((row, r) => { row.side = r === curIndex ? 'right' : 'left'; });
    if (!started) rows.forEach((row) => { row.side = 'right'; });
    snapAll();
    const g = geo; tableReady = false; frameReady = false; void full;
    jobs.length = 0; ready = false; later(() => { paintTable(table, W, H, dpr, ground, g, dark); tableReady = true; });
    paintFrame(frameCv, W, H, dpr, timber, g, later);
    sprites(); later(() => { ready = true; if (seen && !started && fontsOk) intro(); }); draw();
  }
  function intro() {
    started = true;
    if (calm.matches) { rows.forEach((row, r) => { row.side = r === curIndex ? 'right' : 'left'; }); snapAll(); draw(); return; }
    // everything starts pushed over to the right; the rows are sent back one after the next, the current page stays
    rows.forEach((row, r) => { row.side = 'right'; const p = packed(row, 'right'); row.beads.forEach((b, i) => { b.x = p[i]; b.v = 0; }); });
    draw();
    let k = 0;
    rows.forEach((row, r) => { if (r === curIndex) return; send(row, 'left', clock + 0.04 + k * 0.07); k++; });
    wake();
  }
  const sizeWatch = new ResizeObserver(() => { if (layoutRaf) return; layoutRaf = requestAnimationFrame(() => { layoutRaf = 0; if (!alive) return; const was = `${W}x${H}`; if (root.offsetWidth === W && root.offsetHeight === H && was !== '0x0') return; relayout(true); if (started) draw(); }); });
  sizeWatch.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { if (!started && geo && ready && fontsOk) intro(); wake(); } else if (raf) { cancelAnimationFrame(raf); raf = 0; } });
  sight.observe(root);

  syncLinks(); applyCurrent(); relayout(true);
  const wait = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  wait.then(() => { if (!alive) return; fontsOk = true; relayout(true); });
  if (document.fonts) on(document.fonts, 'loadingdone', () => { if (!alive) return; layout(); fitTitle(); });
  const kept = jobs; void kept;

  return {
    update(next) {
      const before = `${o.links}|${o.beads}`; o = { ...o, ...next };
      const rebuilt = syncLinks(); const g0 = ground.join(); const t0 = timber.join(); colourKey = ''; readColours();
      const groundChanged = g0 !== ground.join(); const woodChanged = t0 !== timber.join();
      if (!rebuilt && before === `${o.links}|${o.beads}` && geo) {
        applyCurrent(); fitTitle();
        if (woodChanged) paintFrame(frameCv, W, H, dpr, timber, geo);
        if (groundChanged) { paintTable(table, W, H, dpr, ground, geo, dark); sprites(); draw(); }
        if (started) { if (calm.matches) { rows.forEach((r, k) => { r.side = k === curIndex ? 'right' : 'left'; }); snapAll(); draw(); } else settleAll(0); }
        return;
      }
      colourKey = ''; relayout(true);
      if (started) { rows.forEach((row, r) => { row.side = r === curIndex ? 'right' : 'left'; }); snapAll(); draw(); }
      fitTitle(); wake();
    },
    replay() { relayout(true); started = false; intro(); },
    destroy() {
      alive = false; off.abort(); sizeWatch.disconnect(); sight.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(jobRaf); cancelAnimationFrame(layoutRaf); cancelAnimationFrame(spyRaf);
      timers.forEach((t) => clearTimeout(t)); timers.clear(); jobs.length = 0; events = [];
      ul.replaceChildren(...original.map((n) => n.cloneNode(true)));
      for (const c of [table, beadsCv, frameCv]) { c.removeAttribute('width'); c.removeAttribute('height'); }
      ['left', 'top', 'width', 'height'].forEach((p) => nameEl.style.removeProperty(p)); nameEl.style.removeProperty('--tsize'); root.style.removeProperty('--lsize');
    },
  };
}
