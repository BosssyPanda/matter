const K = 0.82; // how much smaller the picture's wall looks than the slabs: it lies deeper
const DEFAULT_PICS = ['dunes', 'enamel-pots', 'arcade', 'folded-cloth', 'brass-gears', 'peaks'];
const DEFAULT_ALT = ['Sharp-crested sand dunes with fine wind ripples in low sun.', 'Three enamel pots in tomato red, leaf green and butter yellow on blue linen.', 'A long white arcade of round arches above the sea at evening.', 'Heavy vermilion wool folded into deep creases.', 'Meshing brass gears and steel shafts on a dark green plate.', 'A mountain range at first light in six layers of pale mist.'];
const SAMPLE = '1: Sand room / Fine ripples and one low sun. Nothing here was drawn by hand. | 2: Enamel room / Three pots glazed in one afternoon. The blue stays. | 3: Arch room / Light from the left, shadow to the right, seen from the stairs. | 4: Wool room / Folds that remember how they were put away. | 5: Brass room / Small teeth, slow turning, a little oil. | 6: Sky room / Six layers of mist. The top floor has the best light.';
const MOST = 12;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn = (x, y, s) => { const xi = Math.floor(x); const yi = Math.floor(y); const xf = x - xi; const yf = y - yi; const u = xf * xf * (3 - 2 * xf); const v = yf * yf * (3 - 2 * yf); const a = hash(xi, yi, s); const b = hash(xi + 1, yi, s); const c = hash(xi, yi + 1, s); const d = hash(xi + 1, yi + 1, s); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const srgb = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const lum = ([r, g, b]) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;
const ease = (u) => { const s = u * u * (3 - 2 * u); return 1 - (1 - s) ** 1.9; };

let swatch = null;
/** Any CSS colour (also oklch and relative ones) as [r, g, b], by letting a canvas read it. */
function toRGB(value, fallback) {
  swatch = swatch || document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  swatch.canvas.width = swatch.canvas.height = 1;
  swatch.clearRect(0, 0, 1, 1);
  swatch.fillStyle = '#000';
  swatch.fillStyle = fallback;
  swatch.fillStyle = value;
  swatch.fillRect(0, 0, 1, 1);
  const d = swatch.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2]];
}

/** A concrete face as pixels: the cut of a slab, its underside (board marks) or its top (trowelled). Yields now and then so nothing waits for it. */
function* concrete(kind, w, h, seed) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  const img = g.createImageData(w, h); const d = img.data;
  const base = kind === 'cut' ? [152, 149, 141] : kind === 'under' ? [128, 125, 119] : [172, 168, 159];
  const boards = Math.max(3, Math.round(h / 34));
  const bh = h / boards;
  for (let y = 0; y < h; y++) {
    const b = Math.floor(y / bh); const yy = y - b * bh;
    for (let x = 0; x < w; x++) {
      let n;
      if (kind === 'cut') n = (vn(x / 240, y / 60, seed) - 0.5) * 0.13 + (vn(x / 52, y / 15, seed + 1) - 0.5) * 0.09 + (vn(x / 2.4, y / 2.4, seed + 2) - 0.5) * 0.11 + (hash(x, y, seed + 3) - 0.5) * 0.05;
      else if (kind === 'under') {
        n = (vn(x / 300, y / 6 + b * 9, seed) - 0.5) * 0.11 + (vn(x / 30, y / 1.5 + b * 3, seed + 1) - 0.5) * 0.08 + (vn(x / 110, y / (bh * 0.8) + b * 21, seed + 2) - 0.5) * 0.07 + (hash(b, 0, seed + 4) - 0.5) * 0.07 + (hash(x, y, seed + 3) - 0.5) * 0.04;
        if (yy < 1.2) n -= 0.2; else if (yy < 2.4) n += 0.04;
      } else n = (vn(x / 320, y / 90, seed) - 0.5) * 0.09 + (vn(x / 44, y / 13, seed + 1) - 0.5) * 0.045 + Math.sin(x * 0.005 + vn(x / 180, y / 60, seed + 5) * 4) * 0.012 + (hash(x, y, seed + 3) - 0.5) * 0.045;
      const i = (y * w + x) * 4;
      d[i] = clamp(base[0] * (1 + n), 0, 255); d[i + 1] = clamp(base[1] * (1 + n), 0, 255); d[i + 2] = clamp(base[2] * (1 + n * 0.96), 0, 255); d[i + 3] = 255;
    }
    if ((y & 7) === 7) yield;
  }
  g.putImageData(img, 0, 0);
  const r = rng(seed * 7919 + 13);
  if (kind === 'cut') {
    // the sectioned stone: pebbles of the mix, a few pores, a clean sawn edge
    const count = Math.round((w * h) / 150);
    for (let i = 0; i < count; i++) {
      const rad = 0.4 + r() ** 3 * Math.min(2.4, h / 12); const x = r() * w; const y = r() * h; const up = r() < 0.5;
      g.fillStyle = up ? `rgba(224,218,204,${0.05 + r() * 0.13})` : `rgba(64,60,55,${0.06 + r() * 0.15})`;
      g.beginPath(); g.ellipse(x, y, rad * (1 + r() * 0.5), rad, r() * 3, 0, 6.3); g.fill();
      if (i % 600 === 599) yield;
    }
    for (let i = 0; i < w / 14; i++) {
      const rad = 0.6 + r() ** 2 * 1.7; const x = r() * w; const y = 3 + r() * Math.max(1, h - 6);
      g.fillStyle = 'rgba(46,43,39,.55)'; g.beginPath(); g.ellipse(x, y, rad * 1.2, rad, 0, 0, 6.3); g.fill();
      g.fillStyle = 'rgba(236,230,216,.28)'; g.beginPath(); g.ellipse(x + rad * 0.35, y + rad * 0.5, rad * 0.9, rad * 0.4, 0, 0, 6.3); g.fill();
    }
    g.fillStyle = 'rgba(255,250,236,.38)'; g.fillRect(0, 0, w, Math.max(1, h * 0.04));
    const e = g.createLinearGradient(0, h * 0.7, 0, h); e.addColorStop(0, 'rgba(30,28,25,0)'); e.addColorStop(1, 'rgba(30,28,25,.38)'); g.fillStyle = e; g.fillRect(0, h * 0.7, w, h * 0.3);
  } else if (kind === 'under') {
    for (let i = 0; i < w / 30; i++) { const x = r() * w; const y = r() * h; const rad = 0.7 + r() * 1.3; g.fillStyle = 'rgba(40,38,34,.4)'; g.beginPath(); g.arc(x, y, rad, 0, 6.3); g.fill(); }
    for (let k = 0; k < boards; k++) for (let j = 0; j < 3; j++) { const x = (0.15 + 0.35 * j + r() * 0.1) * w; const y = (k + 0.5) * bh; g.fillStyle = 'rgba(60,58,54,.5)'; g.beginPath(); g.arc(x, y, 1.4, 0, 6.3); g.fill(); g.fillStyle = 'rgba(214,208,196,.35)'; g.beginPath(); g.arc(x - 0.4, y - 0.5, 0.7, 0, 6.3); g.fill(); }
  } else {
    for (let i = 0; i < w / 40; i++) { const x = r() * w; const y = r() * h; const rad = 0.5 + r() * 1.2; g.fillStyle = 'rgba(70,66,60,.22)'; g.beginPath(); g.arc(x, y, rad, 0, 6.3); g.fill(); }
  }
  return cv;
}

/** One steel push button, drawn in the lamp's light: steel ring, dark gap, cap (dark, or lit in the signal colour). */
function keyBody(g, cx, cy, R, lit, signal, u) {
  g.save();
  g.shadowColor = 'rgba(0,8,10,.6)'; g.shadowBlur = R * 0.28; g.shadowOffsetX = R * 0.07; g.shadowOffsetY = R * 0.16;
  g.fillStyle = '#26363b'; g.beginPath(); g.arc(cx, cy, R, 0, 6.3); g.fill();
  g.restore();
  let ring;
  if (g.createConicGradient) {
    ring = g.createConicGradient(-2.4, cx, cy);
    [[0, '#eef3f3'], [0.08, '#a5b1b5'], [0.22, '#566469'], [0.4, '#28363b'], [0.55, '#3a4a50'], [0.7, '#93a2a7'], [0.8, '#e6ecec'], [0.9, '#8a979c'], [1, '#eef3f3']].forEach(([o, c]) => ring.addColorStop(o, c));
  } else { ring = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); ring.addColorStop(0, '#e6ecec'); ring.addColorStop(0.5, '#7c8a8f'); ring.addColorStop(1, '#2a383d'); }
  g.fillStyle = ring; g.beginPath(); g.arc(cx, cy, R, 0, 6.3); g.fill();
  g.fillStyle = '#0d1619'; g.beginPath(); g.arc(cx, cy, R * 0.8, 0, 6.3); g.fill();
  const cap = g.createRadialGradient(cx - R * 0.26, cy - R * 0.32, R * 0.05, cx, cy, R * 0.74);
  if (lit) { cap.addColorStop(0, css(mix(signal, [255, 255, 255], 0.5))); cap.addColorStop(0.45, css(signal)); cap.addColorStop(1, css(mix(signal, [0, 0, 0], 0.4))); } else { cap.addColorStop(0, '#41545b'); cap.addColorStop(1, '#172327'); }
  g.fillStyle = cap; g.beginPath(); g.arc(cx, cy, R * 0.72, 0, 6.3); g.fill();
  const rim = g.createLinearGradient(cx - R, cy - R, cx + R, cy + R); rim.addColorStop(0, 'rgba(255,255,255,.55)'); rim.addColorStop(0.5, 'rgba(255,255,255,0)'); rim.addColorStop(1, 'rgba(0,0,0,.35)');
  g.strokeStyle = rim; g.lineWidth = Math.max(1, u); g.beginPath(); g.arc(cx, cy, R * 0.72, 0, 6.3); g.stroke();
}

/** The cabin wall, pressed sheet steel with vertical folds under one ceiling lamp: normals per column, a lamp with falloff, a gentle shoulder. */
function* paintWall(spec) {
  const { w, h, s, u } = spec;
  const pw = Math.max(1, Math.round(w * s)); const ph = Math.max(1, Math.round(h * s));
  const off = document.createElement('canvas'); off.width = pw; off.height = ph;
  const g = off.getContext('2d');
  const img = g.createImageData(pw, ph); const d = img.data;
  const alb = spec.ground.map(lin);
  const lamp = mix([255, 247, 228], spec.signal, spec.tint).map(lin);
  const pitch = spec.pitch; const gw = pitch * 0.06; const dep = gw * 1.05; const phase = spec.phase;
  const lx = spec.lampX; const ly = -0.04 * h; const lz = 0.3 * Math.min(h, w * 1.7); const R0 = 0.64 * Math.min(h, w * 1.7);
  let sumL = 0; let nL = 0;
  const probe = spec.probe;
  for (let y = 0; y < ph; y++) {
    const py = y / s;
    for (let x = 0; x < pw; x++) {
      const px = x / s;
      let dx = ((px - phase) % pitch + pitch) % pitch; if (dx > pitch / 2) dx -= pitch;
      const e = Math.exp(-(dx * dx) / (gw * gw)); const slope = dep * 2 * dx / (gw * gw) * e;
      const inv = 1 / Math.sqrt(1 + slope * slope); const nx = -slope * inv; const nz = inv;
      const Lx = lx - px; const Ly = ly - py; const Ld = Math.sqrt(Lx * Lx + Ly * Ly + lz * lz);
      const ndl = Math.max(0, (nx * Lx + nz * lz) / Ld);
      const q = Ld / R0; const att = 1 / (1 + q * q);
      const irr = ndl * att * 3.4;
      const hx = Lx / Ld; const hy = Ly / Ld; const hz = lz / Ld + 1; const hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
      const ndh = Math.max(0, (nx * hx + nz * hz) / hl);
      const sp = ndh ** 70 * 0.2 * att * 3.4 * ndl;
      const grain = 1 + (vn(px * 1.3, py * 1.3, 11) - 0.5) * 0.05 + (vn(px * 0.5, py * 0.04, 12) - 0.5) * 0.035;
      const k = (0.2 + 0.07 * (1 - py / h) + irr) * grain;
      const i = (y * pw + x) * 4;
      const r = 1 - Math.exp(-1.3 * (alb[0] * k + lamp[0] * sp)); const gg = 1 - Math.exp(-1.3 * (alb[1] * k + lamp[1] * sp)); const b = 1 - Math.exp(-1.3 * (alb[2] * k + lamp[2] * sp));
      d[i] = srgb(r); d[i + 1] = srgb(gg); d[i + 2] = srgb(b); d[i + 3] = 255;
      if (probe && px > probe[0] && px < probe[0] + probe[2] && py > probe[1] && py < probe[1] + probe[3] && (x & 3) === 0 && (y & 3) === 0) { sumL += lum([d[i], d[i + 1], d[i + 2]]); nL++; }
    }
    if ((y & 7) === 7) yield;
  }
  g.putImageData(img, 0, 0);
  g.scale(s, s);
  const steel = (x0, y0, x1, y1, stops) => { const gr = g.createLinearGradient(x0, y0, x1, y1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
  // ceiling: a steel plate with the lamp let into it
  const cH = clamp(h * 0.05, 14, 46);
  g.fillStyle = steel(0, 0, 0, cH, [[0, '#070c0e'], [1, '#27363c']]); g.fillRect(0, 0, w, cH);
  g.fillStyle = 'rgba(190,210,214,.45)'; g.fillRect(0, cH - 1, w, 1);
  const lw = w * 0.15; const lampC = mix([255, 247, 225], spec.signal, spec.tint);
  g.save(); g.shadowColor = css(lampC, 0.9); g.shadowBlur = cH * 1.1; g.fillStyle = css(lampC);
  g.beginPath(); g.roundRect ? g.roundRect(lx - lw / 2, cH * 0.28, lw, cH * 0.36, cH * 0.18) : g.rect(lx - lw / 2, cH * 0.28, lw, cH * 0.36); g.fill(); g.restore();
  const lg = g.createLinearGradient(lx - lw / 2, 0, lx + lw / 2, 0); lg.addColorStop(0, 'rgba(255,255,255,0)'); lg.addColorStop(0.5, 'rgba(255,255,255,.7)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = lg; g.fillRect(lx - lw / 2, cH * 0.34, lw, cH * 0.12);
  // kick plate along the floor
  const kH = clamp(h * 0.045, 12, 40);
  g.fillStyle = steel(0, h - kH, 0, h, [[0, '#1a2c32'], [1, '#0a1316']]); g.fillRect(0, h - kH, w, kH);
  g.fillStyle = 'rgba(180,205,210,.28)'; g.fillRect(0, h - kH, w, 1);
  // the door post: brushed steel with a dark reveal behind it
  const jW = clamp(18 * u, 9, 30);
  g.fillStyle = steel(w - jW, 0, w, 0, [[0, '#091214'], [0.1, '#66787f'], [0.3, '#cfd9db'], [0.5, '#93a3a8'], [0.8, '#465860'], [1, '#162226']]); g.fillRect(w - jW, cH, jW, h - cH);
  g.fillStyle = 'rgba(0,10,12,.5)'; g.fillRect(w - jW - 5 * u, cH, 5 * u, h - cH);
  g.globalAlpha = 0.07; g.fillStyle = '#fff';
  { const r = rng(5); for (let i = 0; i < jW * 1.2; i++) g.fillRect(w - jW + r() * jW, cH, 0.6, h - cH); }
  g.globalAlpha = 1;
  if (spec.rail) {
    const { y, x0, x1, rad } = spec.rail;
    g.save();
    g.shadowColor = 'rgba(0,10,12,.5)'; g.shadowBlur = rad * 1.8; g.shadowOffsetX = rad * 0.3; g.shadowOffsetY = rad * 1.5;
    g.fillStyle = '#6c7e84'; [x0 + 26 * u, x1 - 26 * u].forEach((bx) => { g.fillRect(bx - 4 * u, y - rad, 8 * u, rad * 2 + 5 * u); });
    g.restore();
    g.fillStyle = '#9fb0b5'; [x0 + 26 * u, x1 - 26 * u].forEach((bx) => { g.beginPath(); g.ellipse(bx, y + rad + 5 * u, 7 * u, 3 * u, 0, 0, 6.3); g.fill(); });
    g.save();
    g.shadowColor = 'rgba(0,10,12,.55)'; g.shadowBlur = rad * 2.2; g.shadowOffsetX = rad * 0.4; g.shadowOffsetY = rad * 2.1;
    g.fillStyle = '#2a393e'; g.fillRect(x0, y - rad, x1 - x0, rad * 2);
    g.restore();
    g.fillStyle = steel(0, y - rad, 0, y + rad, [[0, '#2b393e'], [0.16, '#f2f7f7'], [0.3, '#a6b6ba'], [0.55, '#55666b'], [0.85, '#1b282c'], [1, '#3d5860']]);
    g.fillRect(x0, y - rad, x1 - x0, rad * 2);
    const r = rng(9); g.globalAlpha = 0.08;
    for (let i = 0; i < 90; i++) { g.fillStyle = r() < 0.5 ? '#fff' : '#000'; g.fillRect(x0 + r() * (x1 - x0) * 0.9, y - rad + r() * rad * 2, 20 + r() * 160, 0.6); }
    g.globalAlpha = 1;
    g.fillStyle = steel(0, y - rad, 0, y + rad, [[0, '#7d8e93'], [1, '#222f34']]); g.fillRect(x0 - 3 * u, y - rad * 1.12, 5 * u, rad * 2.24); g.fillRect(x1 - 2 * u, y - rad * 1.12, 5 * u, rad * 2.24);
  }
  if (spec.plate) {
    const { x, y, pw: bw, ph: bh } = spec.plate; const rr = 8 * u;
    g.save(); g.shadowColor = 'rgba(0,10,12,.55)'; g.shadowBlur = 16 * u; g.shadowOffsetX = 3 * u; g.shadowOffsetY = 7 * u;
    g.fillStyle = '#7d8c91'; g.beginPath(); g.roundRect ? g.roundRect(x, y, bw, bh, rr) : g.rect(x, y, bw, bh); g.fill(); g.restore();
    g.fillStyle = steel(x, y, x + bw, y + bh, [[0, '#cbd6d8'], [0.4, '#8b9ca1'], [1, '#56676d']]); g.beginPath(); g.roundRect ? g.roundRect(x, y, bw, bh, rr) : g.rect(x, y, bw, bh); g.fill();
    const r = rng(21); g.globalAlpha = 0.07;
    for (let i = 0; i < 70; i++) { g.fillStyle = r() < 0.5 ? '#fff' : '#000'; g.fillRect(x + r() * bw, y + r() * bh * 0.9, 0.6, 12 + r() * 90); }
    g.globalAlpha = 1;
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x + rr, y + 0.5); g.lineTo(x + bw - rr, y + 0.5); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.moveTo(x + rr, y + bh - 0.5); g.lineTo(x + bw - rr, y + bh - 0.5); g.stroke();
    [[x + 7 * u, y + 7 * u], [x + bw - 7 * u, y + 7 * u], [x + 7 * u, y + bh - 7 * u], [x + bw - 7 * u, y + bh - 7 * u]].forEach(([sx, sy], i) => {
      g.fillStyle = '#d7e0e1'; g.beginPath(); g.arc(sx, sy, 2.6 * u, 0, 6.3); g.fill(); g.strokeStyle = 'rgba(20,30,34,.7)'; g.lineWidth = 0.9 * u; g.beginPath(); g.moveTo(sx - 2 * u * Math.cos(i), sy - 2 * u * Math.sin(i)); g.lineTo(sx + 2 * u * Math.cos(i), sy + 2 * u * Math.sin(i)); g.stroke();
    });
  }
  if (spec.dot) keyBody(g, spec.dot.x, spec.dot.y, spec.dot.r, true, spec.signal, 1);
  return { canvas: off, light: nL ? sumL / nL : 0.05, w: pw, h: ph };
}

export function mount(root, options = {}) {
  let o = { floors: SAMPLE, slab: 6.5, ...options };
  const snapshot = [...root.childNodes].map((n) => n.cloneNode(true));
  const attrs0 = { mode: root.getAttribute('data-mode') };
  const q = (n) => root.querySelector(`.mt-lift-shaft__${n}`);
  const cabin = q('cabin'); const wall = q('wall'); const words = q('words'); const title = q('title'); const text = q('text'); const keysEl = q('keys');
  const shaft = q('shaft'); const world = q('world'); const live = q('live');
  const owned = [...root.querySelectorAll('img[data-image]')];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const { signal: stop } = off;
  const timers = new Set(); const urls = new Set();
  const later = (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; };
  const clear = (id) => { clearTimeout(id); timers.delete(id); };

  let floors = []; let N = 0; let groups = []; let keyEls = [];
  let W = 0; let H = 0; let mode = 'wide'; let u = 1; let geo = null; let P = 600; let ss = 40; let Dz = 200; let cabinW = 0; let cabinH = 0;
  let t = 0; let cur = -1; let cLo = -9; let cHi = -9; let anim = null; let drag = null;
  let colours = { ground: [13, 60, 68], signal: [243, 198, 35], ink: [243, 238, 226], tint: 0.2 };
  let wallDone = null; let wallKey = ''; let texKey = ''; let gone = false; let visible = true; let arrived = false; let frame = 0;
  let jobs = []; let pumping = 0; let texTimer = 0; let wallTimer = 0; let lastTop = scrollY; let scrollTimer = 0; let wheelAcc = 0; let wheelLock = 0; let wheelTimer = 0;
  const flip = () => root.getAttribute('data-side') === 'Right';
  const dprS = () => Math.min(window.devicePixelRatio || 1, 1.5);

  // ---- floors: from the control, or from the page's own headings ----
  function parse(src) {
    const parts = String(src ?? '').split(/\||\n/).map((s) => s.trim()).filter(Boolean);
    const list = (parts.length > 1 || !String(src).includes(',') ? parts : String(src).split(',').map((s) => s.trim()).filter(Boolean)).slice(0, MOST);
    const out = list.map((entry, i) => {
      const m = entry.match(/^([^:/]{1,4}?)\s*:\s*([\s\S]*)$/);
      const no = m ? m[1].trim() : String(i + 1); const rest = m ? m[2] : entry;
      const cut = rest.indexOf(' / ') >= 0 ? rest.indexOf(' / ') : rest.indexOf('/');
      const head = (cut >= 0 ? rest.slice(0, cut) : rest).trim(); const body = cut >= 0 ? rest.slice(rest.indexOf('/', cut) + 1).trim() : '';
      return { no: [...no].slice(0, 3).join('') || String(i + 1), head: [...head].slice(0, 44).join(''), text: [...body].slice(0, 170).join('') };
    });
    return out.length >= 2 ? out : parse(SAMPLE);
  }
  function harvest() {
    const doc = root.ownerDocument; const seen = new Set(); const out = [];
    for (const h of doc.querySelectorAll('h1,h2,h3')) {
      if (root.contains(h)) continue;
      const head = h.textContent.replace(/\s+/g, ' ').trim(); if (!head || seen.has(head.toLowerCase())) continue; seen.add(head.toLowerCase());
      const cell = h.closest('.matter-cell, section, article') || h.parentElement; let p = null;
      if (cell) for (const c of cell.querySelectorAll('p')) { if (!root.contains(c) && c.textContent.trim().length > 8 && (h.compareDocumentPosition(c) & 4)) { p = c; break; } }
      out.push({ head: [...head].slice(0, 44).join(''), text: p ? [...p.textContent.replace(/\s+/g, ' ').trim()].slice(0, 170).join('') : '' });
      if (out.length >= 6) break;
    }
    const first = owned[0]?.getAttribute('src') || '';
    const imgs = [...doc.querySelectorAll('img')].filter((i) => !root.contains(i) && i.src && !/^data:/.test(i.src) && i.getAttribute('src') !== first).map((i) => ({ src: i.currentSrc || i.src, alt: i.alt || '' }));
    return out.length >= 2 ? { out, imgs } : null;
  }
  function makeFloors() {
    const wantPage = String(o.floors ?? '').trim().toLowerCase() === 'page';
    const taken = wantPage ? harvest() : null;
    const list = taken ? taken.out.map((f, i) => ({ ...f, no: String(i + 1) })) : parse(o.floors);
    floors = list.map((f, i) => {
      let src = null; let alt = '';
      if (i === 0) src = 'own0'; else if (i === 1 && !taken?.imgs[0]) src = 'own1';
      else if (taken && taken.imgs[i - 1]) { src = taken.imgs[i - 1].src; alt = taken.imgs[i - 1].alt; } else { const k = i % DEFAULT_PICS.length; src = `/assets/pictures/${DEFAULT_PICS[k]}.webp`; alt = DEFAULT_ALT[k]; }
      return { ...f, src, alt };
    });
    N = floors.length;
  }

  function build() {
    world.textContent = '';
    groups = []; owned.forEach((i) => i.remove());
    for (let i = 0; i <= N; i++) {
      const g = document.createElement('div'); g.className = 'mt-lift-shaft__floor';
      if (i < N) {
        const f = floors[i]; const plane = document.createElement('div'); plane.className = 'mt-lift-shaft__plane';
        let img;
        if (f.src === 'own0') img = owned[0]; else if (f.src === 'own1') img = owned[1];
        if (!img) { img = new Image(); img.decoding = 'async'; img.draggable = false; img.setAttribute('src', f.src); img.alt = f.alt || ''; }
        const no = document.createElement('b'); no.className = 'mt-lift-shaft__no'; no.setAttribute('aria-hidden', 'true'); no.textContent = f.no;
        plane.append(img, no); g.append(plane); f.plane = plane; f.noEl = no;
      }
      const slab = document.createElement('div'); slab.className = 'mt-lift-shaft__slab';
      for (const k of ['top', 'cut', 'under']) { const e = document.createElement('i'); e.className = `mt-lift-shaft__${k}`; slab.append(e); }
      g.append(slab); world.append(g); groups.push(g);
    }
    keysEl.textContent = ''; keyEls = [];
    for (let i = N - 1; i >= 0; i--) {
      const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-lift-shaft__key';
      const c = document.createElement('canvas'); c.setAttribute('aria-hidden', 'true'); const s = document.createElement('span'); s.textContent = floors[i].no; s.setAttribute('aria-hidden', 'true');
      b.append(c, s); li.append(b); keysEl.append(li); keyEls[i] = { b, c, s, lit: null };
      b.addEventListener('click', () => go(i), { signal: stop });
    }
    cLo = cHi = -9; cur = -1;
  }
  function labels() { keyEls.forEach((k, i) => { k.b.setAttribute('aria-label', `Floor ${floors[i].no}${floors[i].head ? `: ${floors[i].head}` : ''}`); }); }

  // ---- size and the geometry of everything ----
  function layout() {
    W = root.offsetWidth; H = root.offsetHeight;
    if (W < 24 || H < 24) return false;
    const ratio = W / H;
    mode = Math.min(W, H) < 150 || W < 170 ? 'tiny' : ratio < 0.85 ? 'tall' : ratio > 2.15 ? 'low' : 'wide';
    root.setAttribute('data-mode', mode);
    u = clamp(Math.min(H, W * 0.62) / 850, 0.34, 1.5);
    let sw; let sh;
    if (mode === 'tall') { cabinW = W; cabinH = Math.round(H * 0.36); sw = W; sh = H - cabinH; } else { cabinW = Math.round(mode === 'low' ? clamp((N * 49 + 24) / 0.84, W * 0.3, W * 0.44) : mode === 'tiny' ? W * 0.3 : clamp(W * 0.42, 250, W * 0.5)); cabinH = H; sw = W - cabinW; sh = H; }
    root.style.setProperty('--cw', `${cabinW}px`); root.style.setProperty('--ch', `${cabinH}px`);
    // the picture lies deeper than the slabs; the slabs are 3D boxes under one perspective whose eye stands in the middle of the shaft
    P = sh * (mode === 'low' ? 0.9 : mode === 'tiny' ? 0.82 : 0.86);
    ss = Math.max(4, P * clamp(Number(o.slab) || 6.5, 2, 12) / 100);
    const Pp = Math.max(520, sw * 1.15); Dz = Pp * (1 / K - 1);
    const SW = sw / K * 1.12; const PW = sw / K * 1.06; const PH = P - ss + 2;
    shaft.style.perspective = `${Pp}px`;
    const vis0 = (PW - sw / K) / 2;
    groups.forEach((g, i) => {
      g.style.transform = `translate3d(${sw / 2}px, ${sh / 2 - i * P}px, 0)`;
      const slab = g.querySelector('.mt-lift-shaft__slab'); slab.style.cssText = `top:${P / 2}px;left:${-SW / 2}px;width:${SW}px;`;
      const top = slab.children[0]; const cut = slab.children[1]; const under = slab.children[2];
      top.style.cssText = `top:${-ss / 2 - Dz + 0.7}px;height:${Dz}px;`; cut.style.cssText = `top:${-ss / 2}px;height:${ss}px;`; under.style.cssText = `top:${ss / 2 - 0.7}px;height:${Dz}px;`;
      const f = floors[i];
      if (f) {
        f.plane.style.cssText = `width:${PW}px;height:${PH}px;left:${-PW / 2}px;top:${-PH / 2}px;transform:translateZ(${-Dz}px);`;
        const em = PH * 0.74; f.noEl.style.cssText = `font-size:${em}px;left:${vis0 + (sw / K) * 0.045}px;bottom:${-em * 0.17}px;`;
      }
    });
    // the cabin: words, keys, handrail, the plate the keys sit on
    const jam = clamp(18 * u, 9, 30);
    let keysBox = null; let wordsBox; let rail = null; let plate = null; let dot = null; let d = 0;
    const gap = Math.max(6, 9 * u);
    if (mode === 'wide') {
      const top = cabinH * 0.12; const room = cabinH * 0.68 - top * 0.2;
      const cols = N > 7 ? (N > 14 ? 3 : 2) : 1; const rows = Math.ceil(N / cols);
      d = clamp(Math.min(54 * u, (room - 28 * u) / rows / 1.2), 40, 56); const pad = 14 * u;
      const bw = cols * d + (cols - 1) * gap + pad * 2; const bh = rows * d + (rows - 1) * gap + pad * 2;
      const px = cabinW - jam - 26 * u - bw; const py = cabinH * 0.13;
      plate = { x: px, y: py, pw: bw, ph: bh }; keysBox = { x: px + pad, y: py + pad, w: bw - pad * 2, h: bh - pad * 2, cols, d, gap };
      const wx = cabinW * 0.075; wordsBox = { x: wx, y: cabinH * 0.12, w: px - 28 * u - wx, h: cabinH * 0.56 };
      rail = { y: cabinH * 0.79, x0: cabinW * 0.03, x1: cabinW - jam - 4 * u, rad: 10 * u };
    } else if (mode === 'low') {
      d = 40; const per = Math.max(1, Math.floor((cabinW * 0.84 - jam + gap) / (d + gap))); const rows = Math.ceil(N / per); const bw = Math.min(N, per) * (d + gap) - gap; const bh = rows * (d + gap) - gap;
      const kx = cabinW * 0.08; const ky = cabinH - bh - cabinH * 0.1;
      keysBox = { x: kx, y: ky, w: bw, h: bh, cols: Math.min(N, per), d, gap };
      plate = { x: kx - 10 * u, y: ky - 10 * u, pw: bw + 20 * u, ph: bh + 20 * u };
      wordsBox = { x: cabinW * 0.08, y: cabinH * 0.1, w: cabinW * 0.84 - jam, h: ky - 10 * u - cabinH * 0.1 - 12 * u };
    } else if (mode === 'tall') {
      d = 40; const per = Math.max(1, Math.floor((W * 0.9 + gap) / (d + gap))); const rows = Math.ceil(N / per); const bw = Math.min(N, per) * (d + gap) - gap; const bh = rows * (d + gap) - gap;
      const kx = (W - bw) / 2; const ky = cabinH - bh - 14;
      keysBox = { x: kx, y: ky, w: bw, h: bh, cols: Math.min(N, per), d, gap };
      plate = { x: kx - 8, y: ky - 8, pw: bw + 16, ph: bh + 16 };
      wordsBox = { x: W * 0.06, y: cabinH * 0.1, w: W * 0.88, h: ky - 8 - cabinH * 0.1 - 10 };
    } else { wordsBox = { x: 0, y: 0, w: 0, h: 0 }; dot = { x: cabinW * 0.5 - 0.5, y: cabinH * 0.5, r: clamp(Math.min(cabinW * 0.3, cabinH * 0.16), 4, 16) }; }
    const fl = flip();
    const mx = (x, w) => (fl ? cabinW - x - w : x);
    geo = { jam, rail, plate, dot, keysBox, wordsBox, d, mx };
    words.style.cssText = mode === 'tiny' ? 'display:none' : `left:${mx(wordsBox.x, wordsBox.w)}px;top:${wordsBox.y}px;width:${wordsBox.w}px;height:${wordsBox.h}px;`;
    if (keysBox) {
      keysEl.style.cssText = `display:grid;left:${mx(keysBox.x, keysBox.w)}px;top:${keysBox.y}px;width:${keysBox.w}px;grid-template-columns:repeat(${keysBox.cols},${d}px);gap:${gap}px;`;
      keyEls.forEach((k) => { const m = d * 1.3; const px = Math.round(m * dprS()); k.b.style.cssText = `width:${d}px;height:${d}px;`; k.c.style.cssText = `width:${m}px;height:${m}px;left:${-(m - d) / 2}px;top:${-(m - d) / 2}px;`; if (k.c.width !== px) { k.c.width = k.c.height = px; k.lit = null; } k.s.style.fontSize = `${d * 0.4}px`; });
    } else keysEl.style.cssText = 'display:none';
    const tw = clamp(wordsBox.w * 0.17, 22, 74) * (mode === 'wide' ? 1 : 0.9);
    root.style.setProperty('--tw', `${tw}px`); root.style.setProperty('--bw', `${clamp(17 * u, 14, 22)}px`); root.style.setProperty('--u', `${u}`);
    fitWords(); paintKeys();
    return true;
  }

  function fitWords() {
    if (mode === 'tiny') return;
    let size = parseFloat(getComputedStyle(root).getPropertyValue('--tw')) || 40;
    title.style.fontSize = `${size}px`; title.style.overflowWrap = 'normal';
    const over = () => words.scrollHeight > words.clientHeight + 1 || title.scrollWidth > title.clientWidth + 1;
    for (let i = 0; i < 30 && over() && size > 16; i++) { size *= 0.93; title.style.fontSize = `${size}px`; }
    if (title.scrollWidth > title.clientWidth + 1) { title.style.overflowWrap = 'anywhere'; for (let i = 0; i < 30 && words.scrollHeight > words.clientHeight + 1 && size > 14; i++) { size *= 0.93; title.style.fontSize = `${size}px`; } }
    text.classList.toggle('is-short', words.scrollHeight > words.clientHeight + 1);
  }

  // ---- colours, from the page or from the controls ----
  function readColours() {
    const probe = document.createElement('i'); probe.style.cssText = 'position:absolute;width:0;height:0;visibility:hidden;'; root.append(probe);
    const cs = getComputedStyle(root);
    const grab = (v, fb) => { probe.style.color = ''; probe.style.color = v; return toRGB(getComputedStyle(probe).color, fb); };
    const ground = grab('var(--ground)', '#0d3c44'); const sig = grab('var(--signal)', '#f3c623');
    const pageInk = cs.getPropertyValue('--mt-ink').trim() ? grab('var(--mt-ink)', '#f3eee2') : null;
    probe.remove();
    colours = { ...colours, ground, signal: sig, pageInk, tint: contrast(sig, ground) < 2 ? 0.1 : 0.24 };
  }
  function setInk(light) {
    const wallC = mix(colours.ground, [0, 0, 0], 0.0).map((v) => srgb(clamp(lin(v) * (light / Math.max(lum(colours.ground), 0.002)), 0, 1)));
    const cand = [colours.pageInk, [243, 238, 226], [14, 21, 23]].filter(Boolean);
    let best = cand[cand.length - 1]; let top = 0;
    for (const c of cand) { const k = contrast(c, wallC); if (k >= 4.5 && !top) { best = c; top = k; break; } }
    if (!top) best = contrast([243, 238, 226], wallC) >= contrast([14, 21, 23], wallC) ? [243, 238, 226] : [14, 21, 23];
    colours.ink = best;
    root.style.setProperty('--wall-ink', css(best)); root.style.setProperty('--wall-ink-soft', css(best, contrast(best, wallC) > 7 ? 0.84 : 1));
    const sigInk = contrast([22, 18, 8], colours.signal) >= contrast([250, 248, 240], colours.signal) ? [22, 18, 8] : [250, 248, 240];
    root.style.setProperty('--key-lit-ink', css(sigInk));
  }

  // ---- the slow work, in slices ----
  function pump() {
    pumping = 0;
    const end = performance.now() + 5;
    while (jobs.length && performance.now() < end) {
      const j = jobs[0]; const r = j.gen.next();
      if (r.done) { jobs.shift(); j.done(r.value); }
    }
    if (jobs.length) pumping = requestAnimationFrame(pump);
  }
  function enqueue(gen, done, tag) { jobs = jobs.filter((j) => j.tag !== tag); jobs.push({ gen, done, tag }); if (!pumping && !gone) pumping = requestAnimationFrame(pump); }

  function textures() {
    if (!geo) return;
    const sw = W - (mode === 'tall' ? 0 : cabinW); const SW = sw / K * 1.12;
    const s = dprS(); const key = `${Math.round(SW)}|${Math.round(ss)}|${Math.round(Dz)}|${s}`;
    if (key === texKey) return; texKey = key;
    const tw = Math.round(SW * s); const bake = (kind, w, h, seed, prop) => enqueue((function* run() { const cv = yield* concrete(kind, w, h, seed); return cv; }()), (cv) => {
      if (gone) return;
      const apply = (url) => { if (gone) { URL.revokeObjectURL(url); return; } const old = root.style.getPropertyValue(prop); root.style.setProperty(prop, `url(${url})`); if (old) { const m = old.match(/url\((.*)\)/); if (m && urls.has(m[1])) { URL.revokeObjectURL(m[1]); urls.delete(m[1]); } } urls.add(url); };
      if (cv.toBlob) cv.toBlob((b) => { if (b) apply(URL.createObjectURL(b)); else root.style.setProperty(prop, `url(${cv.toDataURL()})`); }); else root.style.setProperty(prop, `url(${cv.toDataURL()})`);
    }, prop);
    bake('cut', clamp(tw, 64, 2400), Math.max(8, Math.round(ss * s)), 3, '--tx-cut');
    bake('under', clamp(Math.round(tw * 0.8), 64, 2000), clamp(Math.round(Dz * s * 0.5), 32, 400), 5, '--tx-under');
    bake('top', clamp(Math.round(tw * 0.8), 64, 2000), clamp(Math.round(Dz * s * 0.5), 32, 400), 8, '--tx-top');
  }

  function paintWalls() {
    if (!geo || mode === 'tiny' && cabinW < 8) return;
    const s = dprS(); const fl = flip();
    const key = [cabinW, cabinH, mode, fl, colours.ground, colours.signal, s, N].join('|');
    if (key === wallKey) return; wallKey = key;
    const pitch = clamp(cabinW / (mode === 'wide' ? 4.4 : 3.2), 70, 190);
    const sampleBox = mode === 'tiny' ? [cabinW * 0.1, cabinH * 0.2, cabinW * 0.6, cabinH * 0.5] : [geo.wordsBox.x, geo.wordsBox.y, geo.wordsBox.w, geo.wordsBox.h];
    const spec = { w: cabinW, h: cabinH, s, u, ground: colours.ground, signal: colours.signal, tint: colours.tint, pitch, phase: pitch * 0.5 + (cabinW - geo.jam) % pitch * 0, lampX: cabinW * (mode === 'tall' ? 0.5 : 0.44), rail: geo.rail, plate: geo.plate, dot: geo.dot, probe: sampleBox };
    enqueue(paintWall(spec), (res) => {
      if (gone) return;
      wall.width = res.w; wall.height = res.h; wall.getContext('2d').putImageData(res.canvas.getContext('2d').getImageData(0, 0, res.w, res.h), 0, 0);
      wallDone = res; setInk(res.light);
      keyEls.forEach((k) => { k.lit = null; }); paintKeys();
    }, 'wall');
  }
  function paintKeys() {
    if (!geo?.keysBox) return;
    const s = dprS();
    keyEls.forEach((k, i) => {
      const lit = i === cur; if (k.lit === lit) return; k.lit = lit;
      const g = k.c.getContext('2d'); const m = geo.d * 1.3; g.setTransform(s, 0, 0, s, 0, 0); g.clearRect(0, 0, m, m);
      keyBody(g, m / 2, m / 2, geo.d / 2, lit, colours.signal, u);
      k.b.classList.toggle('is-lit', lit); if (lit) k.b.setAttribute('aria-current', 'true'); else k.b.removeAttribute('aria-current');
    });
  }

  // ---- showing a state ----
  function setFloor(f) {
    cur = f; const fl = floors[f];
    title.textContent = fl.head; text.textContent = fl.text; text.hidden = !fl.text; title.hidden = !fl.head;
    fitWords(); paintKeys();
  }
  function draw() {
    world.style.transform = `translate3d(0,${(t * P).toFixed(2)}px,0)`;
    const lo = Math.floor(t - 1.9); const hi = Math.ceil(t + 1.9);
    if (lo !== cLo || hi !== cHi) { groups.forEach((g, i) => { g.style.visibility = i >= lo && i <= hi ? '' : 'hidden'; }); cLo = lo; cHi = hi; }
    const f = clamp(Math.round(t), 0, N - 1);
    if (f !== cur) setFloor(f);
    const dd = t - Math.round(t); const op = 1 - smooth(0.3, 0.5, Math.abs(dd));
    words.style.opacity = op.toFixed(3); words.style.transform = `translate3d(0,${(dd * 26 * u).toFixed(2)}px,0)`;
  }
  function rest() {
    const f = clamp(Math.round(t), 0, N - 1); t = f; draw();
    live.textContent = `Floor ${floors[f].no}${floors[f].head ? `: ${floors[f].head}` : ''}`;
  }

  // ---- movement ----
  function tick(now) {
    frame = 0;
    if (gone) return;
    if (anim) {
      const a = anim; const el = now - a.t0;
      if (el < a.dur) { const uu = el / a.dur; t = a.from + (a.to + a.over - a.from) * ease(uu) + a.v0 * a.dur / 1000 * uu * (1 - uu) ** 2 * 1.0; } else if (el < a.dur + 230) { const v = (el - a.dur) / 230; t = a.to + a.over * (1 - v * v * (3 - 2 * v)); } else { anim = null; rest(); return; }
      draw(); frame = requestAnimationFrame(tick);
    } else if (drag) { draw(); }
  }
  const kick = () => { if (!frame && !gone) frame = requestAnimationFrame(tick); };
  function go(target, v0 = 0) {
    target = clamp(Math.round(target), 0, N - 1);
    if (calm.matches) { const was = t; t = target; anim = null; draw(); rest(); if (was !== t && shaft.animate) shaft.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 140, easing: 'ease-out' }); return; }
    const dist = Math.abs(target - t);
    if (dist < 1e-3 && !drag) { anim = null; rest(); return; }
    const dir = Math.sign(target - t) || 1;
    anim = { from: t, to: target, over: dir * clamp(5 / P, 0.002, 0.02), t0: performance.now(), dur: clamp(560 + 300 * dist ** 0.7, 600, 1700), v0 };
    kick();
  }
  const nearest = () => clamp(Math.round(t), 0, N - 1);

  // keys
  root.addEventListener('keydown', (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const here = anim ? anim.to : nearest(); let to = null;
    if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key)) to = here + 1; else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key)) to = here - 1; else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = N - 1;
    if (to === null) return;
    e.preventDefault(); go(clamp(to, 0, N - 1));
  }, { signal: stop });

  // the page's scroll, where the page has one; otherwise a turn of the wheel is one floor
  const scrolls = () => { const p = document.scrollingElement; return !!p && p.scrollHeight > p.clientHeight + 2; };
  root.addEventListener('wheel', (e) => {
    if (scrolls() || e.ctrlKey) return;
    const dy = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX; if (!dy) return;
    const now = performance.now(); if (now < wheelLock) return;
    wheelAcc += dy; clear(wheelTimer); wheelTimer = later(() => { wheelAcc = 0; }, 180);
    if (Math.abs(wheelAcc) < 28) return;
    const dir = wheelAcc > 0 ? 1 : -1; wheelAcc = 0; wheelLock = now + 620;
    go((anim ? anim.to : nearest()) + dir);
  }, { passive: true, signal: stop });
  function onScroll() {
    if (!scrolls() || gone) { lastTop = scrollY; return; }
    const r = root.getBoundingClientRect(); const top = r.top; const before = top + scrollY - lastTop; lastTop = scrollY;
    if (N < 2) return;
    const page = document.scrollingElement; const left = page.scrollHeight - page.clientHeight - page.scrollTop;
    const from = Math.min(innerHeight - r.height * 0.55, top + page.scrollTop); const to = Math.min(from - 200, Math.max(-r.height * 0.45, top - left));
    const moved = clamp(before, to, from) - clamp(top, to, from); if (!moved) return;
    if (drag) return;
    anim = null; t = clamp(t + (moved / (from - to)) * (N - 1), -0.2, N - 0.8); kick(); draw();
    clear(scrollTimer); scrollTimer = later(() => { if (!drag) go(nearest()); }, 240);
  }
  addEventListener('scroll', onScroll, { passive: true, signal: stop });

  // drag: the floors follow the hand, and let go on the nearest one
  shaft.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if (e.pointerType === 'touch' && scrolls()) return;
    drag = { id: e.pointerId, y0: e.clientY, t0: t, s: [[performance.now(), e.clientY]] }; anim = null;
    try { shaft.setPointerCapture(e.pointerId); } catch { /* capture can fail on synthetic events */ }
    root.classList.add('is-dragging'); kick();
  }, { signal: stop });
  shaft.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    let nt = drag.t0 + (e.clientY - drag.y0) / P; const hiEnd = N - 1;
    if (nt < 0) nt *= 0.35; else if (nt > hiEnd) nt = hiEnd + (nt - hiEnd) * 0.35;
    t = nt; const now = performance.now(); drag.s.push([now, e.clientY]); while (drag.s.length > 2 && now - drag.s[0][0] > 110) drag.s.shift();
    draw();
  }, { signal: stop });
  const lift = (e) => {
    if (!drag || (e.pointerId !== undefined && e.pointerId !== drag.id)) return;
    const s = drag.s; const a = s[0]; const b = s[s.length - 1]; const dt = Math.max(16, b[0] - a[0]);
    const v = ((b[1] - a[1]) / dt) / P * 1000; // floors per second
    drag = null; root.classList.remove('is-dragging');
    const pushed = Math.abs(v) > 0.4 ? Math.round(t + v * 0.16) : Math.round(t);
    go(pushed, 0);
  };
  shaft.addEventListener('pointerup', lift, { signal: stop });
  shaft.addEventListener('pointercancel', lift, { signal: stop });
  shaft.addEventListener('lostpointercapture', lift, { signal: stop });

  // ---- start, resize, update ----
  const ro = new ResizeObserver(() => {
    if (gone) return;
    if (!layout()) return;
    draw(); clear(texTimer); texTimer = later(() => { textures(); }, geo && texKey ? 120 : 0);
    clear(wallTimer); wallTimer = later(() => paintWalls(), wallKey ? 100 : 0);
  });
  const io = new IntersectionObserver((es) => {
    visible = es.some((e) => e.isIntersecting);
    if (!arrived) { arrived = true; if (visible) arrive(); else { t = 0; draw(); rest(); } }
  }, { rootMargin: '0px', threshold: 0.2 });

  function arrive() { t = Math.min(1.35, N - 1); draw(); go(0); }

  makeFloors(); build(); labels(); readColours();
  t = calm.matches || N < 2 || !('IntersectionObserver' in window) ? 0 : Math.min(1.35, N - 1); layout(); draw();
  ro.observe(root); io.observe(root);
  if (String(o.floors).trim().toLowerCase() === 'page') later(() => { if (gone) return; const before = JSON.stringify(floors.map((f) => f.head)); makeFloors(); if (JSON.stringify(floors.map((f) => f.head)) !== before) { build(); labels(); layout(); texKey = ''; wallKey = ''; textures(); paintWalls(); t = clamp(t, 0, N - 1); draw(); } }, 900);
  document.fonts?.ready.then(() => { if (!gone) { layout(); draw(); } });

  return {
    update(next = {}) {
      const prev = o; o = { ...o, ...next };
      const floorsChanged = 'floors' in next && next.floors !== prev.floors;
      const slabChanged = 'slab' in next && next.slab !== prev.slab;
      const was = colours.ground.join() + colours.signal.join();
      readColours();
      if (floorsChanged) { makeFloors(); build(); labels(); t = clamp(Math.round(t), 0, N - 1); texKey = ''; wallKey = ''; }
      if (!layout()) return; draw();
      if (slabChanged || floorsChanged) { texKey = ''; clear(texTimer); texTimer = later(() => textures(), 120); }
      { clear(wallTimer); wallTimer = later(() => paintWalls(), 60); }
      if (floorsChanged) { keyEls.forEach((k) => { k.lit = null; }); paintKeys(); }
      fitWords();
    },
    destroy() {
      gone = true; off.abort(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(pumping);
      timers.forEach((id) => clearTimeout(id)); timers.clear(); urls.forEach((x) => URL.revokeObjectURL(x)); urls.clear(); jobs = [];
      root.replaceChildren(...snapshot.map((n) => n.cloneNode(true)));
      for (const p of ['--cw', '--ch', '--tw', '--bw', '--u', '--wall-ink', '--wall-ink-soft', '--key-lit-ink', '--tx-cut', '--tx-under', '--tx-top']) root.style.removeProperty(p);
      root.classList.remove('is-dragging');
      if (attrs0.mode) root.setAttribute('data-mode', attrs0.mode); else root.removeAttribute('data-mode');
    },
  };
}
