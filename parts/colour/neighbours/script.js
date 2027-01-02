// Neighbours: one strip of paint, two painted walls, a plywood board over the join.
const LIGHT = [-0.52, -0.6, 0.61];          // from the top left, like every light in MATTER
const CMAX = 0.33;

/* ---------- colour: hex, OKLab, OKLCH, contrast ---------- */
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gam = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hexRgb = (h) => {
  const s = String(h).trim().replace(/^#/, '');
  const f = s.length === 3 ? [...s].map((c) => c + c).join('') : s;
  return /^[0-9a-f]{6}$/i.test(f) ? [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)) : null;
};
const rgbHex = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
function okOf(rgb) {
  const [r, g, b] = rgb.map((v) => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(a, bb), (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360];
}
// OKLCH to sRGB 0..255, and whether it fits inside the screen's colours
function lchRgb(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180); const b = C * Math.sin(H * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const e = 0.0006;
  return { rgb: [r, g, bl].map((v) => gam(clamp(v, 0, 1)) * 255), fits: [r, g, bl].every((v) => v >= -e && v <= 1 + e) };
}
function fitChroma(L, C, H) {
  if (lchRgb(L, C, H).fits) return C;
  let lo = 0; let hi = C;
  for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (lchRgb(L, mid, H).fits) lo = mid; else hi = mid; }
  return lo;
}
const luminance = (rgb) => { const [r, g, b] = rgb.map((v) => lin(v / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const x = luminance(a); const y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
// the ink that reads best on a surface: dark or light, leaning towards the surface's own hue
function inkOn(hex) {
  const rgb = hexRgb(hex) || [128, 128, 128]; const [, c, h] = okOf(rgb);
  const dark = lchRgb(0.2, Math.min(0.04, c * 0.35), h).rgb; const light = lchRgb(0.95, Math.min(0.035, c * 0.3), h).rgb;
  return rgbHex(contrast(dark, rgb) >= contrast(light, rgb) ? dark : light);
}

/* ---------- one plain line about what a wall does to the strip, worked out from the numbers ---------- */
function plainSay(wall, strip) {
  const [Lw, Cw, Hw] = okOf(hexRgb(wall)); const [Ls, Cs, Hs] = okOf(hexRgb(strip));
  const dL = Lw - Ls; const dC = Cw - Cs;
  const hueGap = Math.min(Math.abs(Hw - Hs), 360 - Math.abs(Hw - Hs));
  const warm = (h) => h < 115 || h > 345;
  if (Math.abs(dL) < 0.035 && Cw < 0.05 && Math.abs(dC) < 0.04) return ['Nearly the same paint.', 'The strip all but disappears.'];
  if (Math.abs(dL) > 0.11) return dL < 0 ? ['A darker wall.', 'The strip looks lighter.'] : ['A lighter wall.', 'The strip looks darker.'];
  if (Cw > 0.05 && Cs > 0.03 && hueGap > 45 && warm(Hw) !== warm(Hs)) return warm(Hw) ? ['A warmer wall.', 'The strip looks cooler.'] : ['A cooler wall.', 'The strip looks warmer.'];
  if (Math.abs(dC) > 0.045) return dC > 0 ? ['A louder wall.', 'The strip looks duller.'] : ['A quieter wall.', 'The strip looks brighter.'];
  if (Math.abs(dL) > 0.05) return dL < 0 ? ['A little darker.', 'The strip lifts a little.'] : ['A little lighter.', 'The strip sinks a little.'];
  return ['Close to the strip.', 'It barely shows.'];
}

/* ---------- brushed paint: strokes laid into a height field, then lit from the top left ---------- */
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function blurField(src, w, h, r) {
  const tmp = new Float32Array(src.length); const out = new Float32Array(src.length); const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let s = 0; const row = y * w;
    for (let x = -r; x <= r; x++) s += src[row + clamp(x, 0, w - 1)];
    for (let x = 0; x < w; x++) { tmp[row + x] = s / n; s += src[row + clamp(x + r + 1, 0, w - 1)] - src[row + clamp(x - r, 0, w - 1)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[clamp(y, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[clamp(y + r + 1, 0, h - 1) * w + x] - tmp[clamp(y - r, 0, h - 1) * w + x]; }
  }
  return out;
}
function layStrokes(g, x0, x1, h, s, rand) {
  g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, h); g.clip(); g.lineJoin = 'round';
  const grey = (v) => `rgb(${v | 0},${v | 0},${v | 0})`;
  const count = Math.ceil(((x1 - x0) * h) / (s * s) / 50000);
  for (let i = 0; i < count; i++) {
    const vertical = rand() < 0.1;
    const bw = (70 + rand() * 90) * s; const len = (480 + rand() * 700) * s;
    const ang = (vertical ? Math.PI / 2 : 0) + (rand() - 0.5) * 0.14 + (vertical ? 0 : 0.012);
    const side = rand() < 0.5 ? -1 : 1;
    const dx = Math.cos(ang) * side; const dy = Math.sin(ang) * side; const nx = -dy; const ny = dx;
    const cx = x0 + rand() * (x1 - x0); const cy = rand() * h; const ox = cx - dx * len / 2; const oy = cy - dy * len / 2;
    const bow = (rand() - 0.5) * 0.05 * len; const n = Math.max(9, Math.round(bw / (2.6 * s)));
    const at = (t, u, b) => { const arc = Math.sin(Math.PI * t) * bow + Math.sin(t * 6 + b * 1.3) * 0.7 * s; return [ox + dx * len * t + nx * (u + arc), oy + dy * len * t + ny * (u + arc)]; };
    // bristles in clumps: thick lines of their own height, shorter at the end where the brush runs dry
    const load = []; let prev = rand(); for (let b = 0; b < n; b++) { prev = prev * 0.55 + rand() * 0.45; load.push(prev); }
    g.lineCap = 'round';
    for (let b = 0; b < n; b++) {
      const u = (b / (n - 1) - 0.5) * bw * 0.96; const rim = b === 0 || b === n - 1;
      const v = rim ? 214 : 128 + (load[b] - 0.5) * 84; const head = rand() * 0.03; const tail = rim ? 0.95 : 0.76 + rand() * 0.2;
      g.strokeStyle = grey(v); g.globalAlpha = rim ? 0.95 : 0.78; g.lineWidth = (rim ? 4.2 : 2.2 + rand() * 1.5) * s; g.beginPath();
      for (let t = head; t <= tail + 0.001; t += 0.04) { const [px, py] = at(t, u, b); if (t === head) g.moveTo(px, py); else g.lineTo(px, py); }
      g.stroke();
      if (rim) { g.strokeStyle = grey(96); g.lineWidth = 3 * s; g.globalAlpha = 0.7; g.beginPath(); for (let t = head; t <= tail + 0.001; t += 0.04) { const [px, py] = at(t, u * 0.93, b); if (t === head) g.moveTo(px, py); else g.lineTo(px, py); } g.stroke(); }
    }
    // the brush lands heavy: a short thick ridge across the start of the stroke
    g.globalAlpha = 0.4; g.strokeStyle = grey(186); g.lineWidth = 3.4 * s; g.beginPath();
    g.moveTo(ox - nx * bw / 2, oy - ny * bw / 2); g.lineTo(ox + nx * bw / 2, oy + ny * bw / 2); g.stroke();
  }
  g.restore();
}
function makeBrush(canvas, cssW, cssH, joinCss, seed) {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const s = Math.max(0.6, Math.min(dpr, Math.sqrt(2.3e6 / (cssW * cssH))));
  const w = Math.max(8, Math.round(cssW * s)); const h = Math.max(8, Math.round(cssH * s));
  const rand = rng(seed);
  const hc = document.createElement('canvas'); hc.width = w; hc.height = h;
  const g = hc.getContext('2d', { willReadFrequently: true });
  g.fillStyle = 'rgb(128,128,128)'; g.fillRect(0, 0, w, h);
  const jx = joinCss * s;
  layStrokes(g, 0, jx - s, h, s, rand); layStrokes(g, jx + s, w, h, s, rand);
  // the line where one paint stops: a hair of ridge and a hair of shadow, never quite straight
  g.globalAlpha = 1; g.lineWidth = 1.8 * s;
  for (const [off, v] of [[0, 226], [2 * s, 78]]) { g.strokeStyle = `rgb(${v},${v},${v})`; g.beginPath(); for (let y = 0; y <= h; y += 6) { const x = jx + off + Math.sin(y / (53 * s)) * 0.9 * s + Math.sin(y / (11 * s)) * 0.35 * s; if (y === 0) g.moveTo(x, y); else g.lineTo(x, y); } g.stroke(); }
  const px = g.getImageData(0, 0, w, h).data; const N = w * h;
  // roller stipple at two sizes, so the flat parts are never flat
  const noiseA = new Float32Array(N); const noiseB = new Float32Array(N);
  for (let i = 0; i < N; i++) { noiseA[i] = rand(); noiseB[i] = rand(); }
  const fine = blurField(noiseA, w, h, Math.max(1, Math.round(0.9 * s))); const coarse = blurField(noiseB, w, h, Math.max(2, Math.round(3.2 * s)));
  const H = new Float32Array(N);
  for (let i = 0; i < N; i++) H[i] = px[i * 4] + (fine[i] - 0.5) * 70 + (coarse[i] - 0.5) * 120;
  const soft = blurField(H, w, h, Math.max(1, Math.round(1.1 * s)));
  const patch = blurField(noiseA, w, h, Math.max(8, Math.round(46 * s))); const patchB = blurField(noiseB, w, h, Math.max(5, Math.round(15 * s)));   // thin and thick coats of paint, a few per cent
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d'); const img = ctx.createImageData(w, h); const d = img.data; const K = 0.0105;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const gx = (soft[i + 1] - soft[i - 1]) * 0.5; const gy = (soft[i + w] - soft[i - w]) * 0.5;
      const nx = -gx * K; const ny = -gy * K; const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      let dif = (nx * LIGHT[0] + ny * LIGHT[1] + LIGHT[2]) * inv - LIGHT[2];
      dif += (patch[i] - 0.5) * 5.5 + (patchB[i] - 0.5) * 3.2;
      const o = i * 4;
      if (dif < 0) { d[o] = 6; d[o + 1] = 3; d[o + 2] = 12; d[o + 3] = Math.min(150, -dif * 330); } else { d[o] = 255; d[o + 1] = 247; d[o + 2] = 232; d[o + 3] = Math.min(110, dif * 250); }
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function mount(root, options = {}) {
  let o = { left: '#3b1a66', strip: '#7d772e', right: '#d9a51f', board: 0, brush: 80, ...options };
  const $ = (sel) => root.querySelector(sel);
  const $$ = (sel) => [...root.querySelectorAll(sel)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });
  const coats = $$('.mt-neighbours__coat'); const paint = $('.mt-neighbours__paint');
  const strip = $('.mt-neighbours__strip'); const front = $('.mt-neighbours__card'); const next = $('.mt-neighbours__card--new');
  const hexL = $('.mt-neighbours__hex--l b'); const hexR = $('.mt-neighbours__hex--r b');
  const sayL = $('.mt-neighbours__say--l'); const sayR = $('.mt-neighbours__say--r'); const status = $('.mt-neighbours__sr');
  const title = $('.mt-neighbours__title');
  const slide = $('.mt-neighbours__slide'); const board = $('.mt-neighbours__board');
  const ink = $('.mt-neighbours__ink'); let inkW = 0; const inkNow = { x: '', o: '' };
  const edgeL = $('.mt-neighbours__edge--l'); const edgeR = $('.mt-neighbours__edge--r');
  const chips = $$('.mt-neighbours__chip'); const ownChip = $('.mt-neighbours__chip--own');
  const slots = $$('.mt-neighbours__slot');
  const mark = (id) => { for (const k of chips) k.setAttribute('aria-pressed', k.dataset.id === id ? 'true' : 'false'); };
  const pairOf = (chip) => ({ l: chip.style.getPropertyValue('--l').trim(), s: chip.style.getPropertyValue('--s').trim(), r: chip.style.getPropertyValue('--r').trim() });
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const matchPair = (c) => chips.find((k) => k.dataset.id !== 'own' && ((p) => same(p.l, c.l) && same(p.s, c.s) && same(p.r, c.r))(pairOf(k)))?.dataset.id || null;
  const firstWords = [sayL.firstElementChild.textContent, sayL.lastElementChild.textContent, sayR.firstElementChild.textContent, sayR.lastElementChild.textContent];
  const firstHex = [hexL.textContent, hexR.textContent];
  let pending = null; let inkTimer = 0;
  let shown = pairOf(chips[0]); let mode = 'olive'; let own = null; let ownEdited = false; let anims = []; let seen = true; let gone = false;
  let W = 0; let Hh = 0; let joinPx = 0; let bw = 0; let minOff = 0; let maxOff = 0;
  let x = 0; let v = 0; let target = 0; let drag = null; let frame = 0; let last = 0; let frac = 0; let sized = '';
  const seenBefore = { left: o.left, strip: o.strip, right: o.right };

  /* ----- the strip: one flat colour, drawn, then read back from the pixels at both ends ----- */
  function drawCard(cv, hex) {
    const w = strip.offsetWidth; const h = strip.offsetHeight; if (!w || !h) return;
    const d = Math.min(devicePixelRatio || 1, 2); const pw = Math.round(w * d); const ph = Math.round(h * d);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
    const g = cv.getContext('2d', { willReadFrequently: true }); g.fillStyle = hex; g.fillRect(0, 0, pw, ph);
    // the card's own edges catch the light: lit on the top and left, dark on the bottom and right
    const t = Math.max(1, Math.round(d)); g.fillStyle = 'rgb(255 250 236 / .36)'; g.fillRect(0, 0, pw, t); g.fillStyle = 'rgb(255 250 236 / .2)'; g.fillRect(0, 0, t, ph);
    g.fillStyle = 'rgb(8 4 14 / .3)'; g.fillRect(0, ph - t, pw, t); g.fillStyle = 'rgb(8 4 14 / .22)'; g.fillRect(pw - t, 0, t, ph);
  }
  function readEnd(cv, end) {
    if (!cv.width) return null;
    const d = cv.width / strip.offsetWidth; const half = Math.max(2, Math.round(3 * d)); const cx = end === 'l' ? Math.round(9 * d) : cv.width - Math.round(9 * d) - 2 * half; const cy = Math.round(cv.height / 2 - half);
    const px = cv.getContext('2d', { willReadFrequently: true }).getImageData(cx, cy, 2 * half, 2 * half).data; const sum = [0, 0, 0]; const n = px.length / 4;
    for (let i = 0; i < px.length; i += 4) { sum[0] += px[i]; sum[1] += px[i + 1]; sum[2] += px[i + 2]; }
    return rgbHex(sum.map((t) => t / n));
  }
  function readout() {
    const a = readEnd(front, 'l'); const b = readEnd(front, 'r'); if (!a || !b) return;
    hexL.textContent = a; hexR.textContent = b; strip.dataset.left = a; strip.dataset.right = b;
    status.textContent = a === b ? `The strip reads ${a} at its left end and ${b} at its right end. The same colour.` : `The strip reads ${a} at its left end and ${b} at its right end.`;
  }
  function inks(c) {
    root.style.setProperty('--ink-l', inkOn(c.l)); root.style.setProperty('--ink-r', inkOn(c.r)); root.style.setProperty('--ink-s', inkOn(c.s));
  }
  function words() {
    const chip = mode === 'own' ? null : chips.find((k) => k.dataset.id === mode);
    const [a, b] = chip ? [chip.dataset.sayL.split('|'), chip.dataset.sayR.split('|')] : [plainSay(shown.l, shown.s), plainSay(shown.r, shown.s)];
    for (const [el, [first, rest]] of [[sayL, a], [sayR, b]]) { el.firstElementChild.textContent = first; el.lastElementChild.textContent = rest; }
  }
  function settle(c) {
    // everything that depends on the three colours, in one place
    shown = { ...c };
    root.style.setProperty('--wl', c.l); root.style.setProperty('--wr', c.r); root.style.setProperty('--ws', c.s);
    drawCard(front, c.s); inks(c); readout(); words();
  }

  /* ----- repainting: a roller coat down the walls, then the strip drawn across ----- */
  function clearCoats() {
    for (const k of [...coats, next]) k.getAnimations().forEach((a) => a.cancel());
    for (const k of coats) k.style.clipPath = ''; next.style.clipPath = '';
  }
  function stopWipes() {
    clearTimeout(inkTimer); inkTimer = 0; anims = [];
    if (pending) { const c = pending; pending = null; clearCoats(); settle(c); } else clearCoats();
  }
  function repaint(c, quick) {
    stopWipes();
    if (quick || calm.matches || !seen || !strip.offsetWidth) { settle(c); return; }
    pending = c; root.style.setProperty('--cl', c.l); root.style.setProperty('--cr', c.r); drawCard(next, c.s);
    const rolled = (el, delay) => el.animate([{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)' }], { duration: 640, delay, easing: 'cubic-bezier(.55,.05,.25,1)', fill: 'forwards' });
    const across = next.animate([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0% 0 0)' }], { duration: 520, delay: 430, easing: 'cubic-bezier(.5,0,.2,1)', fill: 'forwards' });
    anims = [rolled(coats[0], 0), rolled(coats[1], 110), across];
    inkTimer = setTimeout(() => { inkTimer = 0; inks(c); }, 330);
    across.onfinish = () => { if (pending === c) { pending = null; anims = []; clearCoats(); settle(c); } };
  }
  function choose(id, quick) {
    mode = id;
    const chip = chips.find((k) => k.dataset.id === id);
    if (id === 'own') {
      if (!own || !ownEdited) own = { ...shown };
      root.dataset.own = ''; fillLab(); paintLab();
    } else { delete root.dataset.own; }
    const c = id === 'own' ? own : pairOf(chip);
    if (id === 'own') { ownChip.style.setProperty('--l', own.l); ownChip.style.setProperty('--s', own.s); ownChip.style.setProperty('--r', own.r); }
    repaint(c, quick);
    root.dispatchEvent(new CustomEvent('change', { bubbles: true, detail: { pair: id, left: c.l, strip: c.s, right: c.r } }));
  }

  /* ----- your own three colours ----- */
  const lab = slots.map((el) => ({ el, key: el.dataset.slot, pad: el.querySelector('.mt-neighbours__pad'), cv: el.querySelector('canvas'), dot: el.querySelector('.mt-neighbours__pad i'), hue: el.querySelector('.mt-neighbours__hue'), code: el.querySelector('.mt-neighbours__code'), lch: [0.5, 0.05, 0] }));
  const keyOf = { left: 'l', strip: 's', right: 'r' };
  function drawPad(s) {
    const w = s.pad.offsetWidth; const h = s.pad.offsetHeight; if (!w || !h) return;
    const d = Math.min(devicePixelRatio || 1, 2); s.cv.width = Math.round(w * d); s.cv.height = Math.round(h * d);
    const g = s.cv.getContext('2d'); const img = g.createImageData(s.cv.width, s.cv.height); const q = img.data;
    for (let py = 0; py < s.cv.height; py++) for (let pxl = 0; pxl < s.cv.width; pxl++) {
      const c = (pxl / (s.cv.width - 1)) * CMAX; const l = 1 - py / (s.cv.height - 1); const r = lchRgb(l, c, s.lch[2]); const o4 = (py * s.cv.width + pxl) * 4;
      if (r.fits) { q[o4] = r.rgb[0]; q[o4 + 1] = r.rgb[1]; q[o4 + 2] = r.rgb[2]; q[o4 + 3] = 255; } else { q[o4] = 207; q[o4 + 1] = 200; q[o4 + 2] = 185; q[o4 + 3] = 255; }
    }
    g.putImageData(img, 0, 0);
  }
  function place(s) {
    const w = s.pad.offsetWidth; const h = s.pad.offsetHeight;
    s.dot.style.transform = `translate(${(s.lch[1] / CMAX) * w}px, ${(1 - s.lch[0]) * h}px)`;
    s.pad.setAttribute('aria-valuenow', Math.round(s.lch[0] * 100)); s.pad.setAttribute('aria-valuetext', `Lightness ${Math.round(s.lch[0] * 100)}, chroma ${s.lch[1].toFixed(2)}`);
    s.hue.value = Math.round(s.lch[2]);
  }
  function fillLab() { for (const s of lab) { s.lch = okOf(hexRgb(own[keyOf[s.key]])); s.code.value = own[keyOf[s.key]]; } }
  function paintLab() { for (const s of lab) { drawPad(s); place(s); } }
  function edit(s, lch, fromCode) {
    s.lch = [clamp(lch[0], 0, 1), Math.min(clamp(lch[1], 0, CMAX), fitChroma(clamp(lch[0], 0, 1), clamp(lch[1], 0, CMAX), lch[2])), ((lch[2] % 360) + 360) % 360];
    const hex = rgbHex(lchRgb(...s.lch).rgb); own = { ...own, [keyOf[s.key]]: hex }; ownEdited = true; mode = 'own';
    if (ownChip.getAttribute('aria-pressed') !== 'true') mark('own');
    if (!fromCode) s.code.value = hex;
    place(s); live();
  }
  let liveFrame = 0;
  function live() { if (liveFrame) return; liveFrame = requestAnimationFrame(() => { liveFrame = 0; stopWipes(); settle(own); ownChip.style.setProperty('--l', own.l); ownChip.style.setProperty('--s', own.s); ownChip.style.setProperty('--r', own.r); }); }
  for (const s of lab) {
    const fromPointer = (e) => { const r = s.pad.getBoundingClientRect(); edit(s, [1 - clamp((e.clientY - r.y) / r.height, 0, 1), clamp((e.clientX - r.x) / r.width, 0, 1) * CMAX, s.lch[2]]); };
    on(s.pad, 'pointerdown', (e) => { s.pad.setPointerCapture(e.pointerId); s.pad.dataset.held = ''; s.pad.focus({ preventScroll: true }); fromPointer(e); });
    on(s.pad, 'pointermove', (e) => { if ('held' in s.pad.dataset) fromPointer(e); });
    const let_go = () => { delete s.pad.dataset.held; };
    on(s.pad, 'pointerup', let_go); on(s.pad, 'pointercancel', let_go);
    on(s.pad, 'keydown', (e) => {
      const big = e.shiftKey ? 5 : 1; const step = { ArrowUp: [0.01, 0], ArrowDown: [-0.01, 0], ArrowRight: [0, 0.006], ArrowLeft: [0, -0.006] }[e.key]; if (!step) return;
      e.preventDefault(); edit(s, [s.lch[0] + step[0] * big, s.lch[1] + step[1] * big, s.lch[2]]);
    });
    on(s.hue, 'input', () => { edit(s, [s.lch[0], s.lch[1], Number(s.hue.value)]); drawPad(s); });
    on(s.code, 'input', () => { const rgb = hexRgb(s.code.value); if (!rgb) return; const lch = okOf(rgb); if (lch[1] < 0.004) lch[2] = s.lch[2]; edit(s, lch, true); own = { ...own, [keyOf[s.key]]: rgbHex(rgb) }; drawPad(s); place(s); live(); });
    on(s.code, 'blur', () => { s.code.value = own[keyOf[s.key]]; });
  }
  for (const k of chips) on(k, 'click', () => { mark(k.dataset.id); choose(k.dataset.id); });

  /* ----- the board: heavy, follows late, settles once ----- */
  const edgeWidth = 18; const shownEdge = [0, 0];
  function measure() {
    W = root.offsetWidth; Hh = root.offsetHeight; joinPx = $('.mt-neighbours__wall--l').offsetWidth; bw = slide.offsetWidth;
    const sliver = Math.max(30, W * 0.022);
    minOff = sliver - bw / 2 - joinPx; maxOff = W - sliver + bw / 2 - joinPx;
    const k = root.getBoundingClientRect().width / (root.offsetWidth || 1) || 1; inkW = ink.getBoundingClientRect().width / k;
    x = clamp(frac * W, minOff, maxOff); target = clamp(target, minOff, maxOff);
  }
  // the stamp stays on the part of the board that is in view; when that is narrower than the word, the word fades out instead of running off
  function stamp() {
    const left = joinPx + x - bw / 2; const from = Math.max(0, left); const to = Math.min(W, left + bw); const room = to - from; const pad = 8;
    const natural = left + bw / 2; let at = natural; let op = 1;
    if (room >= inkW + 2 * pad) at = clamp(natural, from + inkW / 2 + pad, to - inkW / 2 - pad); else { at = (from + to) / 2; op = clamp(1 - (inkW + 2 * pad - room) / 36, 0, 1); }
    at = clamp(at, left + inkW / 2 + 4, left + bw - inkW / 2 - 4);
    const sx = `${(Math.round((at - natural) * 4) / 4).toFixed(2)}px`; const so = op.toFixed(2);
    if (sx !== inkNow.x) { inkNow.x = sx; ink.style.setProperty('--inkx', sx); }
    if (so !== inkNow.o) { inkNow.o = so; ink.style.setProperty('--inko', so); }
  }
  const fromControl = (b) => (b >= 0 ? (b / 100) * maxOff : (-b / 100) * minOff);
  function apply() {
    slide.style.transform = `translate3d(${x.toFixed(2)}px, 0, 0)`; frac = x / (W || 1); stamp();
    const cx = joinPx + x - W / 2; const ew = Math.round(clamp(Math.abs(cx) * 0.021, 0, 17) * 4) / 4 / edgeWidth;
    const el = cx > 0 ? ew : 0; const er = cx < 0 ? ew : 0;
    if (el !== shownEdge[0]) { shownEdge[0] = el; edgeL.style.transform = `scaleX(${el.toFixed(3)})`; }
    if (er !== shownEdge[1]) { shownEdge[1] = er; edgeR.style.transform = `scaleX(${er.toFixed(3)})`; }
    const p = x >= 0 ? (x / (maxOff || 1)) * 100 : -(x / (minOff || -1)) * 100;
    const over = Math.abs(x) < bw / 2 - 4;
    board.setAttribute('aria-valuenow', Math.round(p)); board.setAttribute('aria-valuetext', over ? 'Over the join' : 'Join in view');
  }
  function tick(now) {
    const dt = Math.min(0.032, Math.max(0, now - last) / 1000 || 0.016); last = now;
    for (let k = 0; k < 4; k++) { v += ((target - x) * 58 - v * 15.2) * (dt / 4); x += v * (dt / 4); }
    apply();
    if (Math.abs(target - x) > 0.12 || Math.abs(v) > 1.5) frame = requestAnimationFrame(tick); else { x = target; v = 0; frame = 0; apply(); }
  }
  function run() {
    if (calm.matches || !seen) { x = target; v = 0; apply(); return; }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }
  const go = (t) => { target = clamp(t, minOff, maxOff); run(); };
  on(board, 'pointerdown', (e) => {
    board.setPointerCapture(e.pointerId); const k = root.getBoundingClientRect().width / (root.offsetWidth || 1) || 1;
    drag = { sx: e.clientX, from: x, k, t: performance.now(), px: e.clientX, speed: 0 }; target = x; board.focus({ preventScroll: true });
  });
  on(board, 'pointermove', (e) => {
    if (!drag) return; const now = performance.now(); const dtm = Math.max(1, now - drag.t);
    drag.speed = drag.speed * 0.6 + ((e.clientX - drag.px) / drag.k / dtm) * 1000 * 0.4; drag.px = e.clientX; drag.t = now;
    go(drag.from + (e.clientX - drag.sx) / drag.k);
  });
  const release = () => { if (!drag) return; const sp = drag.speed; drag = null; go(target + clamp(sp, -2600, 2600) * 0.16); };
  on(board, 'pointerup', release); on(board, 'pointercancel', release);
  on(board, 'keydown', (e) => {
    const step = (e.shiftKey ? 0.25 : 0.1) * W;
    const to = { ArrowRight: target + step, ArrowLeft: target - step, PageUp: target + 0.25 * W, PageDown: target - 0.25 * W, Home: minOff, End: maxOff }[e.key];
    if (to !== undefined) { e.preventDefault(); go(to); return; }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(Math.abs(target) < bw * 0.4 ? maxOff * 0.7 : 0); }
  });

  /* ----- sizes, brush marks, title ----- */
  function fitTitle() {
    // the title may use up to 29 per cent of the box height; line-height is under 1, so measure the boxes, not the ink
    title.style.fontSize = ''; title.style.maxHeight = 'none'; title.style.overflow = 'visible';
    const limit = root.offsetHeight * 0.29; let size = parseFloat(getComputedStyle(title).fontSize) || 60; let guard = 0;
    while (size > 18 && guard++ < 80 && title.offsetHeight > limit) { size -= 2; title.style.fontSize = `${size}px`; }
    title.style.maxHeight = ''; title.style.overflow = '';
  }
  let brushTimer = 0;
  function brushUp() {
    const w = root.offsetWidth; const h = root.offsetHeight; const j = $('.mt-neighbours__wall--l').offsetWidth; if (!w || !h) return;
    const key = `${w}x${h}x${j}x${devicePixelRatio}`; if (key === sized) return; sized = key; makeBrush(paint, w, h, j, 4417);
  }
  const watch = new ResizeObserver(() => {
    const before = joinPx; measure(); if (joinPx !== before) apply();
    fitTitle(); drawCard(front, shown.s); readout();
    if (own && 'own' in root.dataset) paintLab();
    clearTimeout(brushTimer); brushTimer = setTimeout(brushUp, 90);
  });
  watch.observe(root);
  const io = new IntersectionObserver((e) => { seen = e[e.length - 1].isIntersecting; if (!seen && frame) { cancelAnimationFrame(frame); frame = 0; x = target; v = 0; apply(); } });
  io.observe(root);

  // ----- first paint -----
  root.style.setProperty('--brush', String(o.brush / 100));
  measure(); brushUp(); fitTitle();
  const custom = seenBefore.left.toLowerCase() !== shown.l.toLowerCase() || seenBefore.strip.toLowerCase() !== shown.s.toLowerCase() || seenBefore.right.toLowerCase() !== shown.r.toLowerCase();
  if (custom) { own = { l: o.left, s: o.strip, r: o.right }; ownEdited = true; const hit = matchPair(own); mark(hit || 'own'); choose(hit || 'own', true); } else settle(shown);
  const home = fromControl(Number(o.board) || 0);
  if (calm.matches || !seen) { x = target = home; apply(); } else { x = clamp(maxOff * 0.74, minOff, maxOff); target = x; apply(); setTimeout(() => { if (!gone && !drag) go(home); }, 160); }

  return {
    update(nextOptions) {
      const was = o; o = { ...o, ...nextOptions };
      if (o.brush !== was.brush) root.style.setProperty('--brush', String(o.brush / 100));
      if (o.board !== was.board) go(fromControl(Number(o.board)));
      const moved = ['left', 'strip', 'right'].filter((k) => o[k] !== seenBefore[k]);
      if (moved.length) {
        const base = mode === 'own' && own ? own : { ...shown };
        own = { ...base }; for (const k of moved) own[keyOf[k]] = o[k]; ownEdited = true; for (const k of moved) seenBefore[k] = o[k];
        const hit = matchPair(own); mark(hit || 'own'); choose(hit || 'own', true);
      }
      fitTitle();
    },
    replay() { stopWipes(); x = clamp(maxOff * 0.74, minOff, maxOff); v = 0; target = x; apply(); setTimeout(() => { if (!gone) go(fromControl(Number(o.board) || 0)); }, 160); },
    destroy() {
      gone = true; off.abort(); watch.disconnect(); io.disconnect(); cancelAnimationFrame(frame); cancelAnimationFrame(liveFrame); clearTimeout(brushTimer); pending = null; stopWipes(); clearCoats();
      slide.style.transform = ''; ink.style.removeProperty('--inkx'); ink.style.removeProperty('--inko'); inkNow.x = ''; inkNow.o = '';
      for (const p of ['--wl', '--wr', '--ws', '--cl', '--cr', '--ink-l', '--ink-r', '--ink-s', '--brush']) root.style.removeProperty(p);
      title.style.fontSize = ''; edgeL.style.transform = ''; edgeR.style.transform = ''; shownEdge[0] = 0; shownEdge[1] = 0; delete root.dataset.own;
      mark(chips[0].dataset.id); ownChip.style.removeProperty('--l'); ownChip.style.removeProperty('--s'); ownChip.style.removeProperty('--r');
      sayL.firstElementChild.textContent = firstWords[0]; sayL.lastElementChild.textContent = firstWords[1]; sayR.firstElementChild.textContent = firstWords[2]; sayR.lastElementChild.textContent = firstWords[3];
      hexL.textContent = firstHex[0]; hexR.textContent = firstHex[1]; status.textContent = ''; delete strip.dataset.left; delete strip.dataset.right;
      for (const s of lab) { s.code.value = '#000000'; s.hue.value = 0; s.cv.width = 0; s.cv.height = 0; s.dot.style.transform = ''; s.pad.setAttribute('aria-valuenow', '0'); s.pad.removeAttribute('aria-valuetext'); }
      board.setAttribute('aria-valuenow', '0'); board.setAttribute('aria-valuetext', 'Over the join');
      for (const cv of [front, next]) { cv.width = 0; cv.height = 0; }
      paint.width = 0; paint.height = 0;
    },
  };
}
