// Scratch card. A printed card on a kraft counter. The silver is one canvas that is rubbed away with ragged stamps; crumbs of it slide off the
// card, fall over its lower edge and stay there. Everything under the silver is a real form. Baked pictures are made in slices of a few milliseconds.
const FW = 500, FH = 476, TAU = Math.PI * 2;
const M = 2.5; // backing pixels per card unit for the silver
const PW = 50, PH = 48; // the grid the silver is measured on
const PRINTS = { 'Green and yellow': ['#0F8A4A', '#FFD400'], 'Red and pink': ['#D3251C', '#FFB0C8'], 'Blue and orange': ['#1641C2', '#FF8D26'], 'Dark green and acid': ['#0D3B29', '#C9F03A'] };
const PAPER = [236, 232, 220], BLACK = [20, 18, 16], WHITE = [255, 255, 255];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rngOf = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
let probe = null;
const rgbOf = (str, fb) => { try { if (!str) return fb; probe = probe || mk(1, 1).getContext('2d', { willReadFrequently: true }); probe.fillStyle = '#000'; probe.fillStyle = str; probe.clearRect(0, 0, 1, 1); probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch (e) { return fb; } };
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const hex = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`;
const mixc = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const bestOn = (bg, list) => list.reduce((p, c) => (contrast(bg, c) > contrast(bg, p) ? c : p), list[0]);

/** A small square of grey grain that is laid over everything as paper tooth. */
let toothTile = null;
function tooth() {
  if (toothTile) return toothTile;
  const c = mk(256, 256), g = c.getContext('2d'), img = g.createImageData(256, 256), r = rngOf(31);
  for (let i = 0; i < 65536; i++) { const v = 128 + (r() - 0.5) * 70 + (r() - 0.5) * 40; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0); toothTile = c; return c;
}

/** The silver leaves the card in pieces: an edge drawn by hand with a few corners. */
function ragged(g, x, y, r, rnd, spikes = 0.12) {
  const n = 9 + ((rnd() * 4) | 0), off = rnd() * TAU;
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = off + (i / n) * TAU + (rnd() - 0.5) * 0.55; let rr = r * (0.72 + rnd() * 0.44); if (rnd() < spikes) rr *= 1.24;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.92; if (i) g.lineTo(px, py); else g.moveTo(px, py);
  }
  g.closePath(); g.fill();
}

/** One crumb of silver, lit from the top left. */
function flake(g, x, y, s, a, shape, shadow) {
  g.save(); g.translate(x, y); g.rotate(a);
  const path = () => { g.beginPath(); const n = shape.length; for (let i = 0; i < n; i++) { const t = (i / n) * TAU, rr = s * shape[i]; const px = Math.cos(t) * rr * 1.2, py = Math.sin(t) * rr * 0.78; if (i) g.lineTo(px, py); else g.moveTo(px, py); } g.closePath(); };
  if (shadow) { g.save(); g.translate(Math.cos(-a) * s * 0.3 - Math.sin(-a) * s * 0.42, Math.sin(-a) * s * 0.3 + Math.cos(-a) * s * 0.42); path(); g.fillStyle = 'rgba(30,20,8,.42)'; g.fill(); g.restore(); }
  const lx = Math.cos(-a) * -1 - Math.sin(-a) * -1, ly = Math.sin(-a) * -1 + Math.cos(-a) * -1;
  const gr = g.createLinearGradient(lx * s, ly * s, -lx * s, -ly * s); gr.addColorStop(0, '#EEF1EE'); gr.addColorStop(0.5, '#BDC4BE'); gr.addColorStop(1, '#8E9791');
  path(); g.fillStyle = gr; g.fill(); g.lineWidth = Math.max(0.5, s * 0.1); g.strokeStyle = 'rgba(70,78,72,.75)'; g.stroke();
  g.restore();
}
const shapeOf = (rnd) => Array.from({ length: 6 + ((rnd() * 3) | 0) }, () => 0.55 + rnd() * 0.7);

export function mount(root, options = {}) {
  // the card lies across on a wide page and stands upright on a phone: name on top, the silver across the full width under it
  let CW = 1000, CH = 640, FX = 444, FY = 56, PERF = 566, tall = false;
  let o = { ink: 'Green and yellow', tilt: -3.5, coin: 40, open: false, ...options };
  const $ = (n) => root.querySelector(`.mt-scratch-card__${n}`);
  const counter = $('counter'), pile = $('pile'), slide = $('slide'), rig = $('rig'), face = $('face'), foil = $('foil'), fx = $('fx'), coinEl = $('coin');
  const title = $('title'), small = $('small'), rub = $('rub'), prize = $('prize'), offer = $('offer'), form = $('form'), mail = $('mail'), help = $('help'), err = $('err');
  const send = $('send'), sendText = send.querySelector('span'), done = $('done'), ok = $('ok'), sentto = $('sentto'), away = $('away'), empty = $('empty'), again = $('again'), live = $('live');
  const coinCv = coinEl.querySelector('canvas'), spots = [...root.querySelectorAll('.mt-scratch-card__spot')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const off = []; const on = (t, ev, fn, opt) => { t.addEventListener(ev, fn, opt); off.push(() => t.removeEventListener(ev, fn, opt)); };
  const dust = $('dust'), dg = dust.getContext('2d'), baseCv = mk(FW * M, FH * M), bg = baseCv.getContext('2d'), maskCv = mk(FW * M, FH * M), mg = maskCv.getContext('2d');
  const fg = foil.getContext('2d'), fxg = fx.getContext('2d'), pg = pile.getContext('2d');
  const probeCv = mk(PW, PH), prg = probeCv.getContext('2d', { willReadFrequently: true });
  const cover = new Uint8Array(PW * PH).fill(1);

  let W = 0, H = 0, dpr = 1, L = null, destroyed = false, ready = false;
  let state = 'idle', seed = 7, rnd = rngOf(seed), pal = null, counterKey = '', faceKey = '';
  let sheen = 0.3, composeRaf = 0;
  let crumbs = [], landed = [], raf = 0, last = 0, peel = null, entering = null, slideAnim = null;
  let down = false, prev = null, acc = 0, lastMeasure = 0, moved = 0, byButton = false, heldAt = null;
  const tasks = []; let taskRaf = 0, ro = null, fontsDone = false, serial = 4217;

  // ------------------------------------------------------------------ colours
  function readPal() {
    const cs = getComputedStyle(root), key = o.ink;
    let A, B;
    if (key === 'My colours') { A = rgbOf(cs.getPropertyValue('--mine-a').trim(), [15, 138, 74]); B = rgbOf(cs.getPropertyValue('--mine-b').trim(), [255, 212, 0]); if (contrast(A, B) < 2.6) B = lum(A) > 0.4 ? BLACK : WHITE; } else { const p = PRINTS[key] || PRINTS['Green and yellow']; A = rgbOf(p[0], [15, 138, 74]); B = rgbOf(p[1], [255, 212, 0]); }
    const cap = bestOn(A, [BLACK, PAPER, B]);
    const ctr = rgbOf(cs.getPropertyValue('--counter').trim(), [185, 138, 88]);
    return { A, B, K: contrast(B, BLACK) >= contrast(B, WHITE) ? BLACK : WHITE, cap, ctr };
  }
  function applyPal() {
    pal = readPal();
    const s = root.style; s.setProperty('--A', hex(pal.A)); s.setProperty('--B', hex(pal.B)); s.setProperty('--K', hex(pal.K)); s.setProperty('--cap', hex(pal.cap));
  }

  // ------------------------------------------------------------------ work in slices
  function pump() {
    taskRaf = 0; if (destroyed) return;
    const t0 = performance.now();
    while (tasks.length && performance.now() - t0 < 6) { const t = tasks[0]; const r = t.it.next(); if (r.done) { tasks.shift(); t.end?.(); } }
    if (tasks.length) taskRaf = requestAnimationFrame(pump);
  }
  function queue(gen, end, key) {
    if (key) { const i = tasks.findIndex((t) => t.key === key); if (i >= 0) tasks.splice(i, 1); }
    tasks.push({ it: gen, end, key }); if (!taskRaf) taskRaf = requestAnimationFrame(pump);
  }

  // ------------------------------------------------------------------ the kraft counter
  function* bakeCounter(key) {
    const w = counter.width, h = counter.height, g = counter.getContext('2d'), k = w / Math.max(1, W), r = rngOf(11), base = pal.ctr;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = css(base); g.fillRect(0, 0, w, h); yield;
    for (let i = 0; i < 16; i++) { const x = r() * w, y = r() * h, rad = (0.15 + r() * 0.35) * w, lt = r() < 0.5, gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, css(lt ? mixc(base, WHITE, 0.5) : mixc(base, BLACK, 0.5), 0.07)); gr.addColorStop(1, css(base, 0)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    yield;
    const dark = mixc(base, BLACK, 0.55), light = mixc(base, WHITE, 0.5), count = Math.round((W * H) / 300);
    g.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const x = r() * w, y = r() * h, len = (5 + r() * 22) * k, a = 0.18 + (r() - 0.5) * 1.5 + (r() < 0.12 ? 1.2 : 0), d = r() < 0.55;
      g.strokeStyle = css(d ? dark : light, (d ? 0.08 : 0.07) + r() * (d ? 0.16 : 0.12)); g.lineWidth = (0.5 + r() * 0.9) * k;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (r() - 0.5) * 3 * k, y + Math.sin(a) * len * 0.5 + (r() - 0.5) * 3 * k, x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
      if (i % 700 === 699) yield;
    }
    for (let i = 0; i < (W * H) / 7000; i++) { g.fillStyle = css(dark, 0.22 + r() * 0.3); g.beginPath(); g.ellipse(r() * w, r() * h, (0.5 + r() * 1.7) * k, (0.4 + r() * 1.1) * k, r() * TAU, 0, TAU); g.fill(); }
    yield;
    for (let i = 0; i < 3; i++) { const y0 = r() * h, x0 = r() * w * 0.3, a = (r() - 0.5) * 0.5; g.strokeStyle = css(dark, 0.1); g.lineWidth = 1.6 * k; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + w * (0.5 + r() * 0.5), y0 + Math.tan(a) * w * 0.7); g.stroke(); g.strokeStyle = css(light, 0.1); g.lineWidth = 1.2 * k; g.translate(0, 1.8 * k); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + w * 0.7, y0 + Math.tan(a) * w * 0.7); g.stroke(); g.translate(0, -1.8 * k); }
    // the lamp: top left bright, the far corner in shade
    let gr = g.createRadialGradient(w * 0.12, -h * 0.05, 0, w * 0.12, -h * 0.05, Math.hypot(w, h) * 0.95); gr.addColorStop(0, 'rgba(255,238,205,.13)'); gr.addColorStop(0.5, 'rgba(255,238,205,0)'); gr.addColorStop(1, 'rgba(24,12,2,.3)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    counterKey = key;
  }

  // ------------------------------------------------------------------ the printed card
  function* bakeFace(key) {
    const g = face.getContext('2d'), k = face.width / CW, r = rngOf(seed * 13 + 5), { A, B } = pal, ink = BLACK;
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, CW, CH);
    const P = new Path2D(), R = 20;
    P.moveTo(R, 0); P.arcTo(CW, 0, CW, R, R); P.arcTo(CW, CH, CW - R, CH, R); P.arcTo(0, CH, 0, CH - R, R); P.arcTo(0, 0, R, 0, R); P.closePath();
    let hole = 0; for (let x = 28; x <= CW - 28; x += 14.2, hole++) { if (hole === 41) continue; const rr = hole === 17 ? 4.4 : 3.4, yy = PERF + (hole === 17 ? 0.8 : 0); P.moveTo(x + rr, yy); P.arc(x, yy, rr, 0, TAU); }
    g.save(); g.clip(P, 'evenodd');
    g.fillStyle = css(PAPER); g.fillRect(0, 0, CW, CH); yield;
    // the ink sits a little beside the edge of the sheet: it runs off at the top and left, and leaves bare paper at the right and bottom
    g.fillStyle = css(A); g.fillRect(-8, -8, CW + 8 - 3.2, PERF + 8);
    g.fillStyle = css(B); g.fillRect(-8, PERF + 3.2, CW + 8 - 3.2, CH - PERF - 3.2 - 2.6);
    // the yellow panel under the silver, its black line printed beside it
    g.fillStyle = css(B); g.fillRect(FX - 16, FY - 16, 532, 508);
    g.strokeStyle = css(ink); g.lineWidth = 6; g.lineJoin = 'miter'; g.strokeRect(FX - 11, FY - 12, 532, 508);
    // two rules under the name
    g.fillStyle = css(ink); g.fillRect(-8, tall ? 346 : 420, tall ? 548 : 398, 9);
    g.fillStyle = css(B); g.fillRect(-8, tall ? 358 : 432, tall ? 536 : 386, 4);
    yield;
    // bar code and number on the stub
    g.fillStyle = css(ink); let x = 40; const codeEnd = tall ? 196 : 262;
    while (x < codeEnd) { const w = [1.2, 1.2, 2.4, 3.6, 4.8][(r() * 5) | 0], gap = [1.2, 2.4, 3.6][(r() * 3) | 0]; if (x + w > codeEnd) break; g.fillRect(x, PERF + 18, w, 40); x += w + gap; }
    g.textBaseline = 'alphabetic'; g.fillStyle = css(ink);
    g.font = `700 ${tall ? 20 : 17}px "Chivo Mono", monospace`; g.fillText(`No ${String(serial).padStart(6, '0')}`, tall ? 212 : 290, PERF + 45);
    g.font = `700 ${tall ? 20 : 12}px "Chivo Mono", monospace`; g.textAlign = 'right'; g.fillText(tall ? 'KEEP THIS' : 'KEEP THIS PART', CW - 40, PERF + 45); g.textAlign = 'left';
    yield;
    // ink is never even: broad thin and thick patches, specks where it did not take, paper tooth
    for (let i = 0; i < 26; i++) { const x0 = r() * CW, y0 = r() * CH, rad = 60 + r() * 220, dk = r() < 0.5, gr = g.createRadialGradient(x0, y0, 0, x0, y0, rad); gr.addColorStop(0, dk ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.05)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x0 - rad, y0 - rad, rad * 2, rad * 2); }
    for (let i = 0; i < 1700; i++) { const sx = r() * CW, sy = r() * PERF, left = sx < 420 ? 2.2 : 1; if (r() * 2.2 > left) continue; g.fillStyle = css(PAPER, 0.55 + r() * 0.4); g.beginPath(); g.ellipse(sx, sy, 0.35 + r() * 1.1, 0.3 + r() * 0.8, r() * TAU, 0, TAU); g.fill(); }
    yield;
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.85; g.fillStyle = g.createPattern(tooth(), 'repeat'); g.save(); g.scale(0.5, 0.5); g.fillRect(0, 0, CW * 2, CH * 2); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    // a crease across the lower left corner
    g.lineCap = 'round'; g.lineWidth = 1.6; g.strokeStyle = 'rgba(255,255,255,.34)'; g.beginPath(); g.moveTo(-4, CH - 134); g.quadraticCurveTo(38, CH - 82, 84, CH + 6); g.stroke();
    g.lineWidth = 2.6; g.strokeStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.moveTo(-3, CH - 131); g.quadraticCurveTo(39, CH - 79, 86, CH + 6); g.stroke();
    // a worn corner at the lower right, and a few scuffs along the edge
    g.fillStyle = css(PAPER, 0.96); ragged(g, CW - 4, CH - 4, 20, r, 0.3); ragged(g, CW - 22, CH - 2, 9, r, 0.1); ragged(g, CW - 1, CH - 24, 8, r, 0.1);
    g.lineWidth = 1; for (let i = 0; i < 9; i++) { const yy = 80 + r() * 460; g.strokeStyle = css(PAPER, 0.4 + r() * 0.3); g.beginPath(); g.moveTo(CW - 1 - r() * 4, yy); g.lineTo(CW - 6 - r() * 16, yy + (r() - 0.5) * 14); g.stroke(); }
    // the lamp: one warm light from the top left, multiplied over all the ink, a third of the card bright and the far corner in shade
    g.globalCompositeOperation = 'multiply';
    const lamp = g.createRadialGradient(CW * 0.1, -CH * 0.14, CW * 0.04, CW * 0.1, -CH * 0.14, Math.hypot(CW, CH) * 1.02);
    lamp.addColorStop(0, 'rgb(255,252,246)'); lamp.addColorStop(0.3, 'rgb(250,245,236)'); lamp.addColorStop(0.62, 'rgb(226,220,212)'); lamp.addColorStop(1, 'rgb(184,178,176)');
    g.fillStyle = lamp; g.fillRect(-8, -8, CW + 16, CH + 16);
    g.globalCompositeOperation = 'screen';
    const pool = g.createRadialGradient(CW * 0.16, CH * 0.02, 0, CW * 0.16, CH * 0.02, CW * 0.5); pool.addColorStop(0, 'rgba(255,230,170,.16)'); pool.addColorStop(1, 'rgba(255,230,170,0)');
    g.fillStyle = pool; g.fillRect(-8, -8, CW + 16, CH + 16); g.globalCompositeOperation = 'source-over';
    // thickness of the card: light catches the top and left edge, the bottom and right edge lie in shade
    const eg = g.createLinearGradient(0, 0, CW, CH); eg.addColorStop(0, 'rgba(255,255,255,.55)'); eg.addColorStop(0.45, 'rgba(255,255,255,0)'); eg.addColorStop(0.55, 'rgba(0,0,0,0)'); eg.addColorStop(1, 'rgba(0,0,0,.5)');
    g.strokeStyle = eg; g.lineWidth = 4; g.stroke(P);
    g.restore(); faceKey = key;
  }

  // ------------------------------------------------------------------ the silver
  function* bakeFoil() {
    const g = bg, k = baseCv.width / FW, r = rngOf(seed * 7 + 2);
    g.setTransform(k, 0, 0, k, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, FW, FH);
    const base = g.createLinearGradient(0, 0, FW, FH); base.addColorStop(0, '#CDD3CE'); base.addColorStop(0.55, '#AEB6B0'); base.addColorStop(1, '#8F9892'); g.fillStyle = base; g.fillRect(0, 0, FW, FH); yield;
    // the printed pattern: rows of tiny words, each row shifted, and a wave line between them
    g.save(); g.translate(FW / 2, FH / 2); g.rotate(-0.33); g.font = '700 10px "Chivo Mono", monospace'; g.textBaseline = 'middle'; g.fillStyle = 'rgba(52,62,56,.3)';
    const word = 'RUB HERE  ', wide = g.measureText(word).width, rows = Math.ceil(Math.hypot(FW, FH) / 15);
    for (let i = -rows / 2; i < rows / 2; i++) { const y = i * 15; g.save(); g.translate(0, y); const n = Math.ceil(Math.hypot(FW, FH) / wide) + 2, sh = ((i * 37) % wide + wide) % wide; for (let j = -n / 2; j < n / 2; j++) g.fillText(word, j * wide - sh, 0); g.restore(); }
    g.lineWidth = 0.9; g.strokeStyle = 'rgba(52,62,56,.2)';
    for (let i = -rows / 2; i < rows / 2; i += 4) { g.beginPath(); for (let x = -Math.hypot(FW, FH) / 2; x <= Math.hypot(FW, FH) / 2; x += 6) { const y = i * 15 + 7.5 + Math.sin(x * 0.05 + i) * 2.6; if (x === -Math.hypot(FW, FH) / 2) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
    g.restore(); yield;
    // two big words in black and in white, printed a little apart
    g.save(); g.translate(FW / 2, FH / 2 + 4); g.rotate(-0.09); g.textAlign = 'center'; g.textBaseline = 'middle';
    const face1 = getComputedStyle(root).getPropertyValue('--mt-display').trim() || '"Jaro"'; g.font = `132px ${face1.split(',')[0]}, "Jaro", sans-serif`;
    g.fillStyle = 'rgba(244,247,245,.9)'; g.fillText('RUB', 4, -62); g.fillText('HERE', 4, 62);
    g.fillStyle = 'rgba(46,54,49,.86)'; g.fillText('RUB', 0, -66); g.fillText('HERE', 0, 58); g.restore(); yield;
    // brushed grain, a fine tooth and one broad sheen
    g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.9; g.save(); g.scale(0.5, 0.5); g.fillStyle = g.createPattern(tooth(), 'repeat'); g.fillRect(0, 0, FW * 2, FH * 2); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 260; i++) { const y = r() * FH, x = r() * FW, l = 40 + r() * 200; g.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${0.04 + r() * 0.07})` : `rgba(20,30,24,${0.03 + r() * 0.06})`; g.lineWidth = 0.4 + r() * 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + (r() - 0.5) * 2); g.stroke(); }
    // fine metal flakes in the ink: a few hundred points that catch the light
    for (let i = 0; i < 1400; i++) { const x = r() * FW, y = r() * FH, bright = r() < 0.6; g.fillStyle = bright ? `rgba(255,255,255,${0.16 + r() * 0.34})` : `rgba(28,36,31,${0.08 + r() * 0.16})`; const sz = 0.5 + r() * r() * 1.5; g.fillRect(x, y, sz, sz * (0.6 + r() * 0.8)); }
    yield;
    const sh = g.createLinearGradient(0, 0, FW, FH * 0.7); sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(0.28, 'rgba(255,255,255,.17)'); sh.addColorStop(0.4, 'rgba(255,255,255,0)'); sh.addColorStop(0.62, 'rgba(255,255,255,.14)'); sh.addColorStop(0.7, 'rgba(255,255,255,0)');
    g.globalCompositeOperation = 'lighter'; g.fillStyle = sh; g.fillRect(0, 0, FW, FH); g.globalCompositeOperation = 'source-over';
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,255,255,.38)'; g.strokeRect(1, 1, FW - 2, FH - 2); g.strokeStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.moveTo(FW - 1, 2); g.lineTo(FW - 1, FH - 1); g.lineTo(2, FH - 1); g.stroke();
    mg.setTransform(M, 0, 0, M, 0, 0); mg.globalCompositeOperation = 'source-over'; mg.clearRect(0, 0, FW, FH); mg.fillStyle = '#fff'; mg.fillRect(0, 0, FW, FH); dg.clearRect(0, 0, FW, FH);
    cover.fill(1); compose();
  }
  /** The silver you see: its picture, a band of light that follows the coin, cut by what is left of it. */
  function compose() {
    const w = foil.width, h = foil.height; fg.setTransform(1, 0, 0, 1, 0, 0); fg.globalCompositeOperation = 'copy'; fg.drawImage(baseCv, 0, 0);
    const x0 = (sheen * 1.7 - 0.7) * w, gr = fg.createLinearGradient(x0, 0, x0 + w * 0.55, h * 0.42); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    fg.globalCompositeOperation = 'lighter'; fg.fillStyle = gr; fg.fillRect(0, 0, w, h); fg.globalCompositeOperation = 'destination-in'; fg.drawImage(maskCv, 0, 0); fg.globalCompositeOperation = 'source-over';
  }
  function later() { if (!composeRaf && !destroyed) composeRaf = requestAnimationFrame(() => { composeRaf = 0; if (!destroyed && ready) compose(); }); }

  // ------------------------------------------------------------------ the coin
  function drawCoin() {
    const S = 240, c = coinCv; c.width = S; c.height = S; const g = c.getContext('2d'), m = S / 2;
    const disc = (rad, a, b) => { const gr = g.createLinearGradient(m - rad * 0.8, m - rad * 0.8, m + rad * 0.8, m + rad * 0.8); gr.addColorStop(0, a); gr.addColorStop(1, b); g.fillStyle = gr; g.beginPath(); g.arc(m, m, rad, 0, TAU); g.fill(); };
    disc(m - 6, '#E8C66A', '#8D6620'); g.strokeStyle = 'rgba(40,24,4,.8)'; g.lineWidth = 3; g.beginPath(); g.arc(m, m, m - 6, 0, TAU); g.stroke();
    for (let i = 0; i < 70; i++) { const a = (i / 70) * TAU; g.strokeStyle = i % 2 ? 'rgba(255,240,190,.35)' : 'rgba(60,36,6,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(m + Math.cos(a) * (m - 20), m + Math.sin(a) * (m - 20)); g.lineTo(m + Math.cos(a) * (m - 9), m + Math.sin(a) * (m - 9)); g.stroke(); }
    g.strokeStyle = 'rgba(40,24,4,.7)'; g.lineWidth = 2.5; g.beginPath(); g.arc(m, m, m - 22, 0, TAU); g.stroke();
    disc(m - 24, '#E1E5E2', '#8C958F'); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(m, m, m - 26, Math.PI * 1.02, Math.PI * 1.55); g.stroke();
    // a wheel in relief
    g.save(); g.translate(m, m); g.strokeStyle = 'rgba(52,60,55,.85)'; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, 50, 0, TAU); g.stroke(); g.lineWidth = 5; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU - 0.3; g.beginPath(); g.moveTo(Math.cos(a) * 12, Math.sin(a) * 12); g.lineTo(Math.cos(a) * 48, Math.sin(a) * 48); g.stroke(); } g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fillStyle = 'rgba(52,60,55,.85)'; g.fill();
    g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 2; g.translate(-2, -2); g.beginPath(); g.arc(0, 0, 50, Math.PI * 1.05, Math.PI * 1.6); g.stroke(); g.restore();
  }

  // ------------------------------------------------------------------ geometry
  function layout() {
    const t = (o.tilt * Math.PI) / 180, ca = Math.cos(t), sa = Math.sin(t);
    const bw = CW * Math.abs(ca) + CH * Math.abs(sa), bh = CW * Math.abs(sa) + CH * Math.abs(ca);
    const bottom = Math.max(34, H * 0.09), top = tall ? 52 : 0, rightM = tall ? 14 : Math.max(clamp(W * 0.052, 34, 56) + 26, W * 0.05), leftM = tall ? 14 : 20;
    const availH = tall ? H - bottom - top : H - bottom + H * 0.04, availW = W - rightM - leftM;
    const u = Math.max(0.05, Math.min(availH / bh, availW / bw));
    const spare = Math.max(0, H - bottom - top - bh * u), cy = H - bottom - (bh * u) / 2 - spare * 0.45, free = Math.max(0, W - bw * u), cx = clamp(free * 0.58 + (bw * u) / 2, leftM + (bw * u) / 2, Math.max(leftM + (bw * u) / 2, W - rightM - (bw * u) / 2));
    const D = (o.coin / 40) * 84 * u, leftSpace = cx - (bw * u) / 2;
    L = { t, ca, sa, u, cx, cy, bw, bh, D, restX: 0, restY: 0 };
    const roomy = leftSpace > D * 0.9, edge = toRoot(-6, CH * 0.63);
    L.restX = roomy ? edge.x - D * 0.02 : W * 0.04 + D * 0.5; L.restY = roomy ? edge.y : H - bottom * 0.4 - D * 0.3;
    empty.style.left = `${Math.max(24, cx - (bw * u) / 2 + bw * u * 0.07).toFixed(1)}px`; empty.style.top = `${cy.toFixed(1)}px`; empty.style.maxWidth = `${(bw * u * 0.62).toFixed(1)}px`;
    rig.style.transform = `translate(${(cx - CW / 2).toFixed(2)}px, ${(cy - CH / 2).toFixed(2)}px) rotate(${o.tilt}deg) scale(${u.toFixed(5)})`;
    coinEl.style.width = coinEl.style.height = `${D.toFixed(2)}px`;
    if (!heldAt) placeCoin(L.restX, L.restY, 24, true);
  }
  const toLocal = (x, y) => { const dx = x - L.cx, dy = y - L.cy; return { x: (dx * L.ca + dy * L.sa) / L.u + CW / 2, y: (-dx * L.sa + dy * L.ca) / L.u + CH / 2 }; };
  const toRoot = (lx, ly) => { const dx = (lx - CW / 2) * L.u, dy = (ly - CH / 2) * L.u; return { x: L.cx + dx * L.ca - dy * L.sa, y: L.cy + dx * L.sa + dy * L.ca }; };
  function pointOf(e) { const r = root.getBoundingClientRect(), k = r.width / (root.offsetWidth || 1); const x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k, l = toLocal(x, y); return { rx: x, ry: y, x: clamp(l.x - FX, -4, FW + 4), y: clamp(l.y - FY, -4, FH + 4) }; }
  function placeCoin(px, py, deg, atRest) {
    // the edge of the coin is where the pointer is; the coin lies down and to the right of it
    const D = L.D, cxp = atRest ? px : px + D * 0.36, cyp = atRest ? py : py + D * 0.36;
    coinEl.style.transform = `translate(${(cxp - D / 2).toFixed(1)}px, ${(cyp - D / 2).toFixed(1)}px) rotate(${deg}deg)`;
    if (atRest) coinEl.setAttribute('data-rest', ''); else coinEl.removeAttribute('data-rest');
  }

  /** Turns the card when the place is high and narrow. What was rubbed away stays rubbed away. */
  function stand() {
    const up = W < 640 && H > W * 1.2; if (up === tall) return; tall = up; root.toggleAttribute('data-tall', tall);
    [CW, CH, FX, FY, PERF] = tall ? [600, 1156, 50, 392, 1084] : [1000, 640, 444, 56, 566];
    face.width = Math.round(CW * 2); face.height = Math.round(CH * 2); landed = []; crumbs = [];
    if (ready) { queue(bakeFace(`${faceKey}|${tall}`), null, 'face'); fitWords(); }
  }
  function size() {
    const w = root.offsetWidth, h = root.offsetHeight; if (!w || !h) return false;
    const changed = w !== W || h !== H || dpr !== Math.min(2, window.devicePixelRatio || 1); W = w; H = h; dpr = Math.min(2, window.devicePixelRatio || 1);
    if (!changed && L) return true;
    for (const c of [counter, pile, fx]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    stand(); counterKey = ''; layout(); drawPile(); startCounter(); return true;
  }
  function startCounter() { const key = `${W}x${H}x${dpr}|${hex(pal.ctr)}`; if (key !== counterKey) queue(bakeCounter(key), null, 'counter'); }

  function drawPile() {
    pg.setTransform(1, 0, 0, 1, 0, 0); pg.clearRect(0, 0, pile.width, pile.height); if (!L) return;
    pg.setTransform(dpr, 0, 0, dpr, 0, 0); pg.translate(L.cx, L.cy); pg.rotate(L.t); pg.scale(L.u, L.u); pg.translate(-CW / 2, -CH / 2);
    for (const c of landed) flake(pg, c.lx, c.ly, c.s, c.a, c.shape, true);
  }

  // ------------------------------------------------------------------ crumbs
  function emit(rx, ry, n, spread = 5) {
    for (let i = 0; i < n && crumbs.length < 230; i++) {
      crumbs.push({ x: rx + (rnd() - 0.5) * spread * L.u, y: ry + (rnd() - 0.5) * spread * L.u, vx: (rnd() - 0.5) * 70 * L.u, vy: (10 + rnd() * 55) * L.u, a: rnd() * TAU, va: (rnd() - 0.5) * 9, s: 1.8 + rnd() * rnd() * 8.4 + rnd() * 1.6, shape: shapeOf(rnd), phase: 'card', air: 0, drop: 5 + rnd() * 19, stay: rnd() < 0.2 ? 0.05 + rnd() * 0.2 : 0, age: 0 });
    }
    schedule();
  }
  function stepCrumbs(dt) {
    for (let i = crumbs.length - 1; i >= 0; i--) {
      const c = crumbs[i]; c.age += dt; const u = L.u;
      if (c.phase === 'card') {
        c.vy += 1700 * u * dt; c.vx *= 1 - 1.4 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt * 0.3;
        if (c.stay && c.age > c.stay) {
          const l = toLocal(c.x, c.y), fxp = l.x - FX, fyp = l.y - FY;
          if (fxp > 4 && fxp < FW - 4 && fyp > 4 && fyp < FH - 4 && !cover[clamp(Math.floor((fyp / FH) * PH), 0, PH - 1) * PW + clamp(Math.floor((fxp / FW) * PW), 0, PW - 1)]) { dg.save(); dg.translate(fxp, fyp); dg.rotate(c.a); flake(dg, 0, 0, c.s * 0.8, 0, c.shape, true); dg.restore(); }
          crumbs.splice(i, 1); continue;
        }
        const l = toLocal(c.x, c.y); if (l.y > CH - 1 || l.x < -2 || l.x > CW + 2) { c.phase = 'air'; c.vx *= 0.5; c.vy *= 0.3; }
      } else {
        c.vy += 3400 * u * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.a += c.va * dt; c.air += dt;
        const lp = toLocal(c.x, c.y);
        if (lp.y >= CH + c.drop || c.air > 0.4) {
          const l = lp; let ly = l.y; const inX = l.x > -6 && l.x < CW + 6; if (inX && ly < CH + c.s + 4) ly = CH + c.s + 4 + rnd() * 9;
          if (landed.length < 700) { const item = { lx: l.x, ly, s: c.s, a: c.a, shape: c.shape }; landed.push(item); pg.setTransform(dpr, 0, 0, dpr, 0, 0); pg.translate(L.cx, L.cy); pg.rotate(L.t); pg.scale(L.u, L.u); pg.translate(-CW / 2, -CH / 2); flake(pg, item.lx, item.ly, item.s, item.a, item.shape, true); }
          crumbs.splice(i, 1);
        }
      }
    }
  }
  function drawCrumbs() {
    fxg.setTransform(dpr, 0, 0, dpr, 0, 0); fxg.clearRect(0, 0, W, H);
    for (const c of crumbs) { const lift = c.phase === 'air' ? 1 + c.air * 2 : 1; flake(fxg, c.x, c.y, c.s * L.u * lift, c.a, c.shape, c.phase === 'air'); }
  }

  // ------------------------------------------------------------------ the loop
  function schedule() { if (!raf && !destroyed) { last = 0; raf = requestAnimationFrame(tick); } }
  function tick(now) {
    raf = 0; if (destroyed || !L) return;
    const dt = last ? Math.min(0.05, Math.max(0, now - last) / 1000) : 1 / 60; last = now;
    if (peel) stepPeel(now);
    stepCrumbs(dt); drawCrumbs();
    if (crumbs.length || peel) raf = requestAnimationFrame(tick); else { last = 0; fxg.setTransform(1, 0, 0, 1, 0, 0); fxg.clearRect(0, 0, fx.width, fx.height); }
  }

  // ------------------------------------------------------------------ rubbing
  const radius = () => o.coin / 2 + 2;
  function stamp(x, y, r) {
    mg.globalCompositeOperation = 'destination-out'; mg.fillStyle = '#000'; ragged(mg, x, y, r, rnd);
    for (let k = 0; k < 3; k++) { const a = rnd() * TAU, d = r * (0.95 + rnd() * 0.55); ragged(mg, x + Math.cos(a) * d, y + Math.sin(a) * d, 1.2 + rnd() * 2.8, rnd, 0.3); }
    mg.globalCompositeOperation = 'source-over';
    for (let k = 0; k < 4; k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * 0.85; mg.fillStyle = `rgba(255,255,255,${0.4 + rnd() * 0.45})`; mg.beginPath(); mg.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, 0.5 + rnd() * 1.4, 0, TAU); mg.fill(); }
    later();
  }
  function stroke(a, b) {
    const r = radius(), dx = b.x - a.x, dy = b.y - a.y, dist = Math.hypot(dx, dy), step = Math.max(3, r * 0.42), n = Math.max(1, Math.ceil(dist / step));
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = a.x + dx * t, y = a.y + dy * t; stamp(x, y, r * (0.88 + rnd() * 0.24)); acc += dist / n;
      if (acc > r * 1.15) { acc = 0; const p = toRoot(x + FX, y + FY); emit(p.x, p.y, 1 + (rnd() < 0.5 ? 1 : 0)); }
    }
    moved += dist;
  }
  function measure() {
    prg.clearRect(0, 0, PW, PH); prg.drawImage(maskCv, 0, 0, PW, PH); const d = prg.getImageData(0, 0, PW, PH).data; let n = 0;
    for (let i = 0; i < PW * PH; i++) { const v = d[i * 4 + 3] > 120 ? 1 : 0; cover[i] = v; n += v; }
    return n / (PW * PH);
  }
  function checkDone(now, force) {
    if (!force && now - lastMeasure < 110) return; lastMeasure = now;
    if (measure() <= 0.34) { const p = prev ? { x: prev.x, y: prev.y } : { x: FW / 2, y: FH / 2 }; startPeel(p.x, p.y); }
  }

  on(foil, 'pointerdown', (e) => {
    if (state !== 'idle' || e.button > 0) return;
    down = true; try { foil.setPointerCapture(e.pointerId); } catch (x) { /* capture is only a help */ }
    const p = pointOf(e); prev = p; acc = 0; stamp(p.x, p.y, radius()); root.setAttribute('data-rubbing', ''); holdCoin(e, p); e.preventDefault();
  });
  on(foil, 'pointermove', (e) => {
    const list = down && e.getCoalescedEvents ? e.getCoalescedEvents() : null, p = pointOf(e);
    if (down && state === 'idle') { for (const ev of list && list.length ? list : [e]) { const q = pointOf(ev); stroke(prev, q); prev = q; } checkDone(performance.now()); }
    holdCoin(e, p);
  });
  const stop = (e) => { if (!down) return; down = false; root.removeAttribute('data-rubbing'); if (state === 'idle') checkDone(performance.now(), true); };
  on(foil, 'pointerup', stop); on(foil, 'pointercancel', stop); on(foil, 'lostpointercapture', stop);
  on(foil, 'pointerenter', (e) => { if (e.pointerType === 'mouse' || e.pointerType === 'pen') root.setAttribute('data-coin', ''); });
  on(foil, 'pointerleave', () => { if (down) return; root.removeAttribute('data-coin'); heldAt = null; placeCoin(L.restX, L.restY, 24, true); });
  function holdCoin(e, p) {
    sheen += ((clamp(p.x / FW, 0, 1)) - sheen) * 0.5; later();
    if (e.pointerType === 'touch') return; heldAt = p; const lean = down ? 16 : 24;
    placeCoin(p.rx, p.ry, lean + Math.sin(p.rx * 0.01) * 2, false);
  }

  // ------------------------------------------------------------------ the rest comes off by itself
  function startPeel(ox, oy, button) {
    if (state !== 'idle') return; state = 'peel'; root.setAttribute('data-state', 'peel'); down = false; root.removeAttribute('data-rubbing'); byButton = !!button; measure();
    const cells = [], gx = 10, gy = 10, cw = FW / gx, ch = FH / gy, far = Math.hypot(FW, FH);
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
      const x = (i + 0.5) * cw, y = (j + 0.5) * ch; let cov = false; for (let a = 0; a < 5 && !cov; a++) for (let b = 0; b < 5; b++) { const px = clamp(Math.floor(((i + a / 5) * cw / FW) * PW), 0, PW - 1), py = clamp(Math.floor(((j + b / 5) * ch / FH) * PH), 0, PH - 1); if (cover[py * PW + px]) { cov = true; break; } }
      cells.push({ x, y, cov, at: (Math.hypot(x - ox, y - oy) / far) * 0.72 + rnd() * 0.26 });
    }
    cells.sort((a, b) => a.at - b.at);
    if (reduce.matches) { mg.clearRect(0, 0, FW, FH); compose(); for (let i = 0; i < 26; i++) { const lx = rnd() * CW, drop = 10 + rnd() * 30, s = 2.6 + rnd() * 5; landed.push({ lx, ly: CH + s + 4 + drop * 0.5, s, a: rnd() * TAU, shape: shapeOf(rnd) }); } drawPile(); finishPeel(); return; }
    peel = { t0: performance.now(), dur: 900, cells, i: 0 }; schedule();
  }
  function stepPeel(now) {
    const p = (now - peel.t0) / peel.dur, cells = peel.cells; mg.globalCompositeOperation = 'destination-out'; mg.fillStyle = '#000';
    while (peel.i < cells.length && cells[peel.i].at <= p) {
      const c = cells[peel.i++]; ragged(mg, c.x + (rnd() - 0.5) * 8, c.y + (rnd() - 0.5) * 8, 40 + rnd() * 16, rnd, 0.2);
      if (c.cov) { const q = toRoot(c.x + FX, c.y + FY); emit(q.x, q.y, 2 + (rnd() < 0.5 ? 1 : 0), 26); }
    }
    mg.globalCompositeOperation = 'source-over'; compose();
    if (p >= 1.02 && peel.i >= cells.length) { peel = null; mg.clearRect(0, 0, FW, FH); compose(); finishPeel(); }
  }
  function openNow() { if (state !== 'idle') return; down = false; root.removeAttribute('data-rubbing'); mg.clearRect(0, 0, FW, FH); compose(); byButton = false; finishPeel(); }
  function finishPeel() {
    state = 'open'; root.setAttribute('data-state', 'open'); root.setAttribute('data-covered', 'false'); cover.fill(0); prize.inert = false; root.removeAttribute('data-coin'); heldAt = null; placeCoin(L.restX, L.restY, 24, true);
    live.textContent = `${offer.textContent.trim()} Type your e-mail address below.`;
    if (byButton) setTimeout(() => { if (!destroyed && state === 'open') mail.focus(); }, 30);
    schedule();
  }
  on(rub, 'click', () => { const p = prev ? { x: prev.x, y: prev.y } : { x: 40, y: FH - 40 }; startPeel(prev ? p.x : 40, prev ? p.y : FH - 40, true); });

  // ------------------------------------------------------------------ the form
  const valid = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  function say(text) {
    if (text) { err.textContent = text; err.hidden = false; help.hidden = true; mail.setAttribute('aria-invalid', 'true'); mail.setAttribute('aria-describedby', err.id); } else { err.textContent = ''; err.hidden = true; help.hidden = false; mail.removeAttribute('aria-invalid'); mail.setAttribute('aria-describedby', help.id); }
  }
  on(form, 'submit', (e) => {
    e.preventDefault(); const v = mail.value.trim();
    if (!v) { say('Type your e-mail address.'); mail.focus(); return; }
    if (!valid(v)) { say('That is not an address yet. It needs an @ and a dot after it.'); mail.focus(); return; }
    say(''); sentto.textContent = `Sent to ${v}.`; done.hidden = false; prize.setAttribute('data-sent', ''); live.textContent = `Code sent to ${v}.`; ok.focus({ preventScroll: true });
    root.dispatchEvent(new CustomEvent('scratch-card:claim', { bubbles: true, detail: { email: v } }));
  });
  on(mail, 'input', () => { if (!err.hidden) say(''); });

  // ------------------------------------------------------------------ putting away and taking out again
  function play(el, frames, opts) { if (!el.animate) return null; return el.animate(frames, opts); }
  function putAway() {
    if (state === 'away' || state === 'enter') return; const was = state; state = 'away'; down = false; peel = null; root.setAttribute('data-state', 'away'); root.removeAttribute('data-rubbing'); root.removeAttribute('data-coin');
    const finish = () => { if (destroyed || state !== 'away') return; rig.style.visibility = 'hidden'; empty.hidden = false; slideAnim = null; try { (again).focus({ preventScroll: true }); } catch (x) { /* nothing to focus */ } };
    root.dispatchEvent(new CustomEvent('scratch-card:closed', { bubbles: true }));
    if (reduce.matches) { finish(); return; }
    slideAnim?.cancel(); slideAnim = play(slide, [{ transform: 'none', opacity: 1 }, { transform: `translate(${W * 0.05}px, ${H * 1.15}px) rotate(7deg)`, opacity: 1 }], { duration: 520, easing: 'cubic-bezier(.5,0,.9,.4)', fill: 'forwards' });
    if (slideAnim) slideAnim.onfinish = finish; else finish(); void was;
  }
  function bringBack(fresh) {
    empty.hidden = true; slideAnim?.cancel(); slideAnim = null; if (fresh) { serial += 1 + ((rnd() * 40) | 0); seed += 1; } rnd = rngOf(seed * 31 + 3);
    crumbs = []; landed = []; dg.clearRect(0, 0, FW, FH); drawPile(); fxg.clearRect(0, 0, fx.width, fx.height); cover.fill(1); prev = null;
    root.setAttribute('data-covered', 'true'); root.removeAttribute('data-ready'); prize.inert = true; prize.removeAttribute('data-sent'); done.hidden = true; say(''); mail.value = ''; live.textContent = '';
    rig.style.visibility = ''; state = 'idle'; root.setAttribute('data-state', 'idle'); bakeAll(true);
  }
  on(away, 'click', putAway); on(again, 'click', () => bringBack(true));
  on(root, 'keydown', (e) => { if (e.key === 'Escape' && e.target !== mail && state !== 'away' && state !== 'enter' && root.contains(document.activeElement) && document.activeElement !== document.body) { putAway(); away.focus({ preventScroll: true }); } });

  // ------------------------------------------------------------------ getting ready
  function fit(el, max, min, ok2) { let lo = min, hi = max; el.style.fontSize = `${hi}px`; if (ok2()) return; for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; el.style.fontSize = `${mid}px`; if (ok2()) lo = mid; else hi = mid; } el.style.fontSize = `${lo}px`; }
  let titleWords = null;
  const LINE = 'mt-scratch-card__line';
  function groupsOf(n) { if (tall && n > 2) { const a = Math.ceil(n / (n > 5 ? 3 : 2)), g = []; for (let i = 0; i < n; i += a) g.push(Array.from({ length: Math.min(a, n - i) }, (_, j) => i + j)); return g; } if (n <= 3) return Array.from({ length: n }, (_, i) => [i]); if (n === 4) return [[0, 1], [2], [3]]; if (n === 5) return [[0, 1], [2, 3], [4]]; const k = Math.ceil(n / 3), g = []; for (let i = 0; i < n; i += k) g.push(Array.from({ length: Math.min(k, n - i) }, (_, j) => i + j)); return g; }
  function fitTitle() {
    const mine = title.firstElementChild && title.firstElementChild.classList.contains(LINE);
    if (!mine || title.dataset.up !== String(tall)) {
      if (!mine) titleWords = (title.textContent || '').trim().split(/\s+/).filter(Boolean).slice(0, 8); title.dataset.up = String(tall); title.textContent = '';
      for (const grp of groupsOf(titleWords.length)) { const sp = document.createElement('span'); sp.className = LINE; sp.textContent = grp.map((i) => titleWords[i]).join(' '); title.appendChild(sp); }
      title.setAttribute('aria-label', titleWords.join(' '));
    }
    const lines = [...title.children], bw = title.clientWidth - 8, bh = title.clientHeight - 4; if (!lines.length || bw <= 0) return;
    const sizes = lines.map((l) => { l.style.fontSize = '100px'; return Math.min(420, (100 * bw) / Math.max(1, l.offsetWidth)); });
    const total = sizes.reduce((a, b) => a + b * 0.84, 0), k = Math.min(1, bh / total);
    lines.forEach((l, i) => { l.style.fontSize = `${(sizes[i] * k).toFixed(2)}px`; });
  }
  function fitWords() {
    fitTitle(); const natural = (el, limit) => () => { el.style.maxHeight = 'none'; el.style.height = 'auto'; const h = el.offsetHeight; el.style.maxHeight = ''; el.style.height = ''; return h <= limit; };
    fit(offer, 96, 20, natural(offer, tall ? 156 : 176));
    send.style.fontSize = ''; let bs = 31; send.style.fontSize = `${bs}px`; while (sendText.offsetWidth > send.clientWidth - 44 && bs > 13) { bs -= 1; send.style.fontSize = `${bs}px`; }
    small.style.fontSize = ''; let s = tall ? 22 : 13.5; small.style.fontSize = `${s}px`; const fitsSmall = natural(small, tall ? 90 : 62); while (!fitsSmall() && s > 8.5) { s -= 0.5; small.style.fontSize = `${s}px`; }
  }
  function bakeAll(fresh) {
    if (!pal) applyPal();
    ready = false;
    const key = `${o.ink}|${hex(pal.A)}${hex(pal.B)}${seed}`;
    queue(bakeFace(key), null, 'face'); queue(bakeFoil(), () => { if (destroyed) return; ready = true; fitWords(); root.setAttribute('data-ready', ''); if (fresh || !entering) enter(); if (o.open) openNow(); }, 'foil');
  }
  function enter() {
    if (reduce.matches || !slide.animate) { entering = true; state = 'idle'; root.setAttribute('data-state', 'idle'); return; }
    entering = true; state = 'enter'; root.setAttribute('data-state', 'enter');
    const a = play(slide, [{ transform: `translate(${W * 0.06}px, ${H * 0.55}px) rotate(-6deg)` }, { transform: `translate(${-W * 0.004}px, ${-H * 0.012}px) rotate(.6deg)`, offset: 0.78 }, { transform: 'none' }], { duration: 760, easing: 'cubic-bezier(.22,.7,.2,1)', fill: 'backwards' });
    const end = () => { if (destroyed) return; if (state === 'enter') { state = 'idle'; root.setAttribute('data-state', 'idle'); } }; if (a) { a.onfinish = end; a.oncancel = end; } else end();
  }

  // ------------------------------------------------------------------ keyboard and reading aloud
  root.setAttribute('data-covered', 'true'); root.setAttribute('data-state', 'idle');
  drawCoin();
  foil.width = Math.round(FW * M); foil.height = Math.round(FH * M); face.width = Math.round(CW * 2); face.height = Math.round(CH * 2);
  dust.width = Math.round(FW * 2); dust.height = Math.round(FH * 2); dg.setTransform(2, 0, 0, 2, 0, 0); mg.setTransform(M, 0, 0, M, 0, 0);
  applyPal();
  ro = new ResizeObserver(() => { if (destroyed) return; if (size() && !ready && !root.hasAttribute('data-baking')) { root.setAttribute('data-baking', ''); start(); } });
  ro.observe(root);
  function start() {
    const go = () => { if (destroyed) return; fontsDone = true; fitWords(); bakeAll(true); };
    const wait = document.fonts && document.fonts.load ? Promise.race([Promise.all([document.fonts.load('400 40px "Jaro"'), document.fonts.load('700 12px "Chivo Mono"')]), new Promise((r) => setTimeout(r, 1500))]) : Promise.resolve();
    wait.then(go, go);
  }
  size();
  if (L && !root.hasAttribute('data-baking')) { root.setAttribute('data-baking', ''); start(); }

  return {
    update(next) {
      const before = `${o.ink}`, tilt = o.tilt, coin = o.coin, wasOpen = !!o.open; o = { ...o, ...next };
      if (destroyed) return;
      if (!!o.open !== wasOpen && ready) { if (o.open) { if (state === 'enter') { state = 'idle'; slide.getAnimations?.().forEach((a) => a.finish()); } openNow(); } else if (state === 'open') { bringBack(false); return; } }
      const was = pal ? `${hex(pal.A)}${hex(pal.B)}${hex(pal.ctr)}` : ''; applyPal(); const now = `${hex(pal.A)}${hex(pal.B)}${hex(pal.ctr)}`;
      if (o.tilt !== tilt || o.coin !== coin) { if (L) { layout(); drawPile(); } }
      if (o.ink !== before || was !== now) { if (ready && L) { queue(bakeFace(`${o.ink}|${hex(pal.A)}${hex(pal.B)}${seed}`), null, 'face'); startCounter(); } }
      if (ready) fitWords();
    },
    replay() { if (destroyed || !ready) return; state = 'idle'; peel = null; bringBack(false); },
    destroy() {
      destroyed = true; cancelAnimationFrame(raf); cancelAnimationFrame(taskRaf); cancelAnimationFrame(composeRaf); ro?.disconnect(); for (const f of off) f(); slideAnim?.cancel(); slide.getAnimations?.().forEach((a) => a.cancel());
      dust.width = 1; dust.height = 1; dust.removeAttribute('width'); dust.removeAttribute('height'); for (const c of [counter, pile, fx, face, foil]) { c.width = 1; c.height = 1; c.removeAttribute('width'); c.removeAttribute('height'); }
      for (const a of ['data-ready', 'data-baking', 'data-state', 'data-covered', 'data-coin', 'data-rubbing']) root.removeAttribute(a);
      for (const p of ['--A', '--B', '--K', '--cap']) root.style.removeProperty(p);
      empty.style.cssText = ''; rig.style.cssText = ''; rig.style.visibility = ''; coinEl.style.cssText = ''; coinEl.removeAttribute('data-rest'); if (titleWords && title.firstElementChild?.classList.contains(LINE)) { title.textContent = titleWords.join(' '); title.removeAttribute('aria-label'); } offer.style.fontSize = ''; send.style.fontSize = ''; small.style.fontSize = '';
      prize.inert = true; prize.removeAttribute('data-sent'); done.hidden = true; empty.hidden = true; err.hidden = true; err.textContent = ''; help.hidden = false; mail.value = ''; mail.removeAttribute('aria-invalid'); mail.setAttribute('aria-describedby', help.id); live.textContent = ''; sentto.textContent = '';
      void spots; void fontsDone; void moved; void heldAt;
    },
  };
}
