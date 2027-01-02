// Admit one. Tickets leave a fat roll over a painted wall; pull one down and it tears hole by hole. Wall, tickets and roll face are baked
// once (supersampled, lit from the heights of real neighbours); a small WebGL 2 renderer lays them out as column ribbons.
const TAU = Math.PI * 2;
const PAD = 2, SP = 40, COL = 6, SIN = 0.21, N = 15;
const CARDS = { Fairground: ['#EF7B5A', '#9AD1B8', '#F2CF5B'], Garden: ['#8CC176', '#F2A8B6', '#F3E08A'], Harbour: ['#7DB6E4', '#F28B4E', '#F1E3B4'] };
const FACES = { Anybody: { w: 900, st: 'extra-expanded' }, 'Dela Gothic One': { w: 400, st: 'normal' }, 'Special Gothic Expanded One': { w: 400, st: 'normal' } };
const DEFAULT_EVENTS = '2027-03-06 / Jazz in the yard / Hall One / 19:30; 2027-03-13 / Silent film, piano / Room Two / 20:00; 2027-03-21 / String quartet / The courtyard / 18:30; 2027-04-02 / How bells are cast / Hall One / 19:00; 2027-04-11 / Plant swap / Main square / 10:00; 2027-04-24 / Long table supper / Long table / 19:00';
const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const PERCENT = { 'ultra-condensed': 50, 'extra-condensed': 62.5, condensed: 75, 'semi-condensed': 87.5, normal: 100, 'semi-expanded': 112.5, expanded: 125, 'extra-expanded': 150, 'ultra-expanded': 200 };
const INK = [23, 20, 28], RED = [176, 34, 30], RIMC = [255, 249, 236];
const HAS_STRETCH = typeof CanvasRenderingContext2D !== 'undefined' && 'fontStretch' in CanvasRenderingContext2D.prototype;
const STACK_R = [-0.105, 0.09, -0.12, 0.1, -0.09, 0.115, -0.095, 0.105];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rngOf = (n) => { let a = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const hashOf = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const boxOf = (el) => { const c = getComputedStyle(el); return { w: parseFloat(c.width) || el.offsetWidth, h: parseFloat(c.height) || el.offsetHeight }; };
const NT = (() => { const r = rngOf(7), a = new Float32Array(65536); for (let i = 0; i < a.length; i++) a[i] = r(); return a; })();
const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), x0 = xi & 255, y0 = yi & 255, x1 = (x0 + 1) & 255, y1 = (y0 + 1) & 255; const a = NT[y0 << 8 | x0], b = NT[y0 << 8 | x1], c = NT[y1 << 8 | x0], d = NT[y1 << 8 | x1]; return a + (b - a) * sx + (c - a + (a - b - c + d) * sx) * sy; };
const srgbLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const LIN8 = Float32Array.from({ length: 256 }, (_, i) => srgbLin(i / 255));
const ENC = Float32Array.from({ length: 16384 }, (_, i) => { const l = i / 16383; return 255 * (l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055); });
let probe = null;
const rgbOf = (str, fb) => { try { if (!str) return fb; probe = probe || document.createElement('canvas').getContext('2d', { willReadFrequently: true }); probe.canvas.width = 1; probe.fillStyle = '#000'; probe.fillStyle = str; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch (e) { return fb; } };
const lumOf = (c) => 0.2126 * LIN8[c[0] | 0] + 0.7152 * LIN8[c[1] | 0] + 0.0722 * LIN8[c[2] | 0];
const lampK = (x, y, W, H) => Math.pow(clamp(1 - Math.hypot(x + 0.12 * W, y + 0.28 * H) / (1.25 * W), 0, 1), 1.1);
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };

/** Safari cannot set the width of letters on a canvas. There the typeface itself is held at that width while `work` measures or draws. */
function atWidth(family, stretch, work) {
  if (HAS_STRETCH || !document.fonts) return work();
  const bare = (s) => s.split(',')[0].replace(/["']/g, '').trim(), held = [...document.fonts].filter((f) => bare(f.family) === bare(family) && f.stretch.includes(' ')).map((f) => [f, f.stretch]);
  try {
    for (const [f, range] of held) { const [lo, hi] = range.split(' ').map(parseFloat); f.stretch = `${Math.min(hi, Math.max(lo, PERCENT[stretch] || 100))}%`; }
    return work();
  } finally { for (const [f, range] of held) f.stretch = range; }
}
/** A canvas in Safari cannot blur: the picture is averaged with itself in passes, each twice as wide as the one before. */
function soften(canvas, sigma) {
  const w = canvas.width, h = canvas.height, n = Math.max(2, Math.ceil(Math.log2(Math.max(1, sigma))) + 1), a = sigma * Math.sqrt(3 / (4 ** n - 1)), spare = mk(w, h), g = spare.getContext('2d'), c = canvas.getContext('2d');
  for (let i = 0; i < n; i++) {
    const s = a * 2 ** i; g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.25; for (const [x, y] of [[-s, -s], [s, -s], [-s, s], [s, s]]) g.drawImage(canvas, x, y); g.globalAlpha = 1;
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'copy'; c.drawImage(spare, 0, 0); c.restore();
  }
}

const safe = (v) => (/^(javascript|data|vbscript):/i.test(String(v ?? '').replace(/[\u0000-\u0020]/g, '')) ? '#' : String(v || '#')); // a link from your data never runs as a program
/** Rows of text: `date / title / place / time / link`, rows split by ; or a new line. */
function parseEvents(src) {
  return String(src || '').split(/;|\n/).map((r) => r.trim()).filter(Boolean).slice(0, 8).map((row, i) => {
    const f = row.split(' / ').map((x) => x.trim()), d = f[0] || '', iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(d), lo = /^(\d{1,2})\s+([A-Za-z]{3,9})\.?(?:\s+(\d{4}))?$/.exec(d);
    let day = d.slice(0, 4), mon = '', year = '', dt = '';
    if (iso) { day = String(+iso[3]); mon = MON[+iso[2] - 1] || ''; year = iso[1]; dt = d.slice(0, 10); } else if (lo) { day = String(+lo[1]); mon = lo[2].slice(0, 3).toUpperCase(); year = lo[3] || ''; }
    return { i, day, mon, year, dt, title: (f[1] || '').slice(0, 90), place: (f[2] || '').slice(0, 60), time: (f[3] || '').slice(0, 12), href: safe(f[4]).slice(0, 300) };
  });
}
const eventName = (e) => e.title || [e.day, e.mon].filter(Boolean).join(' ') || 'Event';

// ---------------------------------------------------------------- baking (generators, a few milliseconds per frame)
function* bakeWall(Wp, Hp, k, rgb, W, H) {
  const h = new Float32Array(Wp * Hp), dev = 1 / k;
  for (let y = 0; y < Hp; y++) {
    const Y = y * dev;
    for (let x = 0, i = y * Wp; x < Wp; x++, i++) { const X = x * dev; h[i] = (0.5 * vn(X * 0.55, Y * 0.55) + 0.3 * vn(X * 1.3 + 91.3, Y * 1.3 + 17.7) + 0.2 * vn(X * 0.27 + 201, Y * 0.27 + 33)) * (0.8 + 0.5 * vn(X * 0.011 + 40, Y * 0.0023)); }
    if (y % 12 === 11) yield;
  }
  const cvs = mk(Wp, Hp), c = cvs.getContext('2d'), img = c.createImageData(Wp, Hp), o = img.data, lr = [LIN8[rgb[0]], LIN8[rgb[1]], LIN8[rgb[2]]];
  const LX = -0.55, LY = -0.6, LZ = 0.58; let ds = 12345;
  for (let y = 0; y < Hp; y++) {
    const Y = y * dev, ya = Math.max(0, y - 1) * Wp, yb = Math.min(Hp - 1, y + 1) * Wp;
    for (let x = 0, i = y * Wp; x < Wp; x++, i++) {
      const X = x * dev, gx = h[y * Wp + Math.min(Wp - 1, x + 1)] - h[y * Wp + Math.max(0, x - 1)], gy = h[yb + x] - h[ya + x];
      const nx = -gx * 3.2, ny = -gy * 3.2, il = 1 / Math.sqrt(nx * nx + ny * ny + 1), f = 0.92 + 0.62 * ((nx * LX + ny * LY + LZ) * il - LZ);
      const m = (0.8 + 0.5 * lampK(X, Y, W, H)) * (1 + 0.07 * (vn(X * 0.011 + 500.5, Y * 0.0016 + 9.1) - 0.5)) * f;
      ds = (Math.imul(ds, 1664525) + 1013904223) >>> 0; const dn = ds / 4294967296 - 0.5, p = i * 4;
      o[p] = ENC[Math.min(16383, (lr[0] * m * 16383) | 0)] + dn; o[p + 1] = ENC[Math.min(16383, (lr[1] * m * 16383) | 0)] + dn; o[p + 2] = ENC[Math.min(16383, (lr[2] * m * 16383) | 0)] + dn; o[p + 3] = 255;
    }
    if (y % 12 === 11) yield;
  }
  c.putImageData(img, 0, 0);
  return cvs;
}

/** The shape of a ticket: card, half holes on both long edges, quarter bites at the corners, fibres hanging into the holes. */
function drawShape(mx, S, fibres, rand) {
  const { Tw, Th, rh, rn, hy } = S;
  mx.fillStyle = '#fff'; mx.fillRect(0, 0, Tw, Th); mx.globalCompositeOperation = 'destination-out'; mx.beginPath();
  for (const y of hy) { mx.moveTo(rh, y); mx.arc(0, y, rh, 0, TAU); mx.moveTo(Tw + rh, y); mx.arc(Tw, y, rh, 0, TAU); }
  for (const x of [0, Tw]) for (const y of [0, Th]) { mx.moveTo(x + rn, y); mx.arc(x, y, rn, 0, TAU); }
  mx.fill(); mx.globalCompositeOperation = 'source-over';
  if (!fibres) return;
  mx.strokeStyle = '#fff'; mx.lineCap = 'round';
  for (const y of hy) for (const [x0, sg] of [[0, 1], [Tw, -1]]) for (let n = 0; n < 9; n++) {
    const ph = (rand() - 0.5) * Math.PI * 0.96, d = ph + (rand() - 0.5) * 0.7, l = 0.3 + rand() * 1.5; mx.lineWidth = 0.28 + rand() * 0.3; mx.globalAlpha = 0.55 + rand() * 0.4;
    mx.beginPath(); mx.moveTo(x0 + sg * rh * Math.cos(ph) * 1.02, y + rh * Math.sin(ph) * 1.02); mx.lineTo(x0 + sg * (rh * Math.cos(ph) - l * Math.cos(d)), y + rh * Math.sin(ph) - l * Math.sin(d)); mx.stroke();
  }
  mx.globalAlpha = 1;
}

function drawPrint(ix, S) {
  const { Tw, Th, e } = S, u = Th / 100, ml = 8 * u, xr = Tw - 13 * u, ink = `rgb(${S.ink})`, f = FACES[S.face] || FACES.Anybody;
  ix.textBaseline = 'alphabetic'; ix.lineJoin = 'round'; ix.textAlign = 'left';
  const mono = (w, px) => { ix.font = `${w} ${px}px "Chivo Mono", monospace`; };
  const put = (t, x, y, px, col) => { ix.fillStyle = ix.strokeStyle = col || ink; ix.lineWidth = px * 0.022; ix.strokeText(t, x, y); ix.fillText(t, x, y); };
  const fit = (t, w, px, min, wt) => { let s = px; mono(wt, s); while (ix.measureText(t).width > w && s > min) { s *= 0.94; mono(wt, s); } let r = t; while (r.length > 1 && ix.measureText(r).width > w) r = r.slice(0, -1); return { t: r === t ? t : `${r.trim()}…`, s }; };
  ix.save(); ix.translate(Tw - 5.8 * u, Th / 2); ix.rotate(-Math.PI / 2); ix.textAlign = 'center'; mono(700, 3.6 * u); put(`No ${String(S.serial).padStart(6, '0')}`, 0, 0, 3.6 * u, `rgb(${RED})`); ix.restore();
  ix.fillStyle = ink; ix.fillRect(ml, 57 * u, xr - ml, 1.5 * u);
  if (!e) return;
  const when = [e.mon, e.year].filter(Boolean).join(' '); if (when) { const w = fit(when, xr - ml, 4.9 * u, 3.2 * u, 800); mono(800, w.s); put(w.t, ml, 9.8 * u, w.s); }
  atWidth(S.face, f.st, () => {
    let fs = 54 * u; const set = () => { ix.font = `${f.w} ${fs}px "${S.face}", sans-serif`; if (HAS_STRETCH) ix.fontStretch = f.st; };
    set(); const w = ix.measureText(e.day).width; if (w > xr - ml) { fs *= (xr - ml) / w; set(); }
    const cap = ix.measureText('0').actualBoundingBoxAscent || fs * 0.72; ix.fillStyle = ix.strokeStyle = ink; ix.lineWidth = fs * 0.012; ix.strokeText(e.day, ml, 14.5 * u + cap); ix.fillText(e.day, ml, 14.5 * u + cap);
  });
  const words = e.title.split(/\s+/).filter(Boolean), maxW = xr - ml; let ts = 7.4 * u, lines = [];
  const wrap = () => { lines = []; let cur = ''; for (const w of words) { const t = cur ? `${cur} ${w}` : w; if (cur && ix.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); };
  for (;;) { mono(800, ts); wrap(); if (lines.length <= 2 && lines.every((l) => ix.measureText(l).width <= maxW)) break; if (ts <= 4.6 * u) { lines = lines.slice(0, 2); const l = lines.length - 1; if (l >= 0) { let r = lines[l]; while (r.length > 1 && ix.measureText(`${r}…`).width > maxW) r = r.slice(0, -1); lines[l] = `${r}…`; } for (let i = 0; i < lines.length; i++) { let r = lines[i]; while (r.length > 1 && ix.measureText(r).width > maxW) r = r.slice(0, -1); lines[i] = r; } break; } ts *= 0.93; }
  mono(800, ts); lines.forEach((l, i) => put(l, ml, (66.5 + i * 8.6) * u, ts));
  if (e.place) { const p = fit(e.place, maxW, 4.6 * u, 3.4 * u, 600); mono(600, p.s); put(p.t, ml, 86.5 * u, p.s); }
  if (e.time) { const p = fit(e.time, maxW, 6.4 * u, 3.8 * u, 800); mono(800, p.s); put(p.t, ml, 94.3 * u, p.s); }
}

/** One ticket. Height of the card = grain + fibres + a rounded 2 px edge; light from the upper left from the slope between real neighbours. */
function* bakeTicket(S) {
  const { Tw, Th, sc } = S, Wp = Math.round((Tw + 2 * PAD) * sc), Hp = Math.round((Th + 2 * PAD) * sc), rand = rngOf(S.seed), o = PAD * sc;
  const mkc = () => { const c = mk(Wp, Hp), x = c.getContext('2d', { willReadFrequently: true }); x.setTransform(sc, 0, 0, sc, o, o); return [c, x]; };
  const [mc, mx] = mkc(); drawShape(mx, S, true, rand); const M = mx.getImageData(0, 0, Wp, Hp).data; yield;
  const D = new Float32Array(Wp * Hp);
  for (let i = 0; i < D.length; i++) D[i] = M[i * 4 + 3] > 127 ? 1e3 : 0;
  for (let y = 0; y < Hp; y++) { for (let x = 0, i = y * Wp; x < Wp; x++, i++) { if (!D[i]) continue; let d = D[i]; d = Math.min(d, (x ? D[i - 1] : 0) + 1, (y ? D[i - Wp] : 0) + 1, (x && y ? D[i - Wp - 1] : 0) + 1.414, (y && x < Wp - 1 ? D[i - Wp + 1] : 0) + 1.414); D[i] = d; } if (y % 140 === 139) yield; }
  for (let y = Hp - 1; y >= 0; y--) { for (let x = Wp - 1, i = y * Wp + x; x >= 0; x--, i--) { if (!D[i]) continue; let d = D[i]; d = Math.min(d, (x < Wp - 1 ? D[i + 1] : 0) + 1, (y < Hp - 1 ? D[i + Wp] : 0) + 1, (x < Wp - 1 && y < Hp - 1 ? D[i + Wp + 1] : 0) + 1.414, (y < Hp - 1 && x ? D[i + Wp - 1] : 0) + 1.414); D[i] = Math.min(d, 99); } if (y % 140 === 0) yield; }
  // fibres: raised and sunken hairs of the card
  const [fc, fx] = mkc(); fx.fillStyle = '#808080'; fx.fillRect(-PAD, -PAD, Tw + 2 * PAD, Th + 2 * PAD); fx.lineCap = 'round';
  for (let n = Math.floor(Tw * Th / 30); n--;) {
    const x = rand() * Tw, y = rand() * Th, a = rand() * TAU, l = 3 + rand() * 15, ca = Math.cos(a), sa = Math.sin(a), b = (rand() - 0.5) * l * 0.5;
    fx.strokeStyle = rand() < 0.5 ? `rgba(255,255,255,${0.12 + rand() * 0.34})` : `rgba(0,0,0,${0.12 + rand() * 0.34})`; fx.lineWidth = 0.3 + rand() * 0.5;
    fx.beginPath(); fx.moveTo(x, y); fx.quadraticCurveTo(x + ca * l * 0.5 - sa * b, y + sa * l * 0.5 + ca * b, x + ca * l, y + sa * l); fx.stroke();
  }
  const F = fx.getImageData(0, 0, Wp, Hp).data; yield;
  // colour: card, specks, then ink that does not quite cover
  const [ac, ax] = mkc(); ax.fillStyle = `rgb(${S.card})`; ax.fillRect(-PAD, -PAD, Tw + 2 * PAD, Th + 2 * PAD);
  for (let n = 0; n < 240; n++) { ax.fillStyle = `rgba(${70 + rand() * 30},${38 + rand() * 20},${24 + rand() * 14},${0.3 + rand() * 0.4})`; ax.beginPath(); ax.arc(rand() * Tw, rand() * Th, 0.2 + rand() * 0.5, 0, TAU); ax.fill(); }
  for (let n = 0; n < 170; n++) { ax.fillStyle = `rgba(255,252,244,${0.35 + rand() * 0.4})`; ax.beginPath(); ax.arc(rand() * Tw, rand() * Th, 0.2 + rand() * 0.45, 0, TAU); ax.fill(); }
  for (let n = 0; n < 14; n++) { ax.fillStyle = `rgba(80,52,30,${0.18 + rand() * 0.2})`; ax.beginPath(); ax.ellipse(rand() * Tw, rand() * Th, 0.7 + rand() * 0.9, 0.5 + rand() * 0.6, rand() * 3, 0, TAU); ax.fill(); }
  const hair = [mix3(S.card, [255, 250, 238], 0.4), mix3(S.card, [40, 26, 20], 0.22), mix3(S.card, [255, 236, 200], 0.2)].map((c) => c.map(Math.round)); ax.lineCap = 'round';
  for (let n = Math.floor(Tw * Th / 70); n--;) { const x = rand() * Tw, y = rand() * Th, a = rand() * TAU, l = 6 + rand() * 10; ax.strokeStyle = `rgba(${hair[n % 3]},${0.22 + rand() * 0.3})`; ax.lineWidth = 0.6 + rand() * 0.4; ax.beginPath(); ax.moveTo(x, y); ax.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ax.stroke(); }
  const [ic, ix] = mkc(); drawPrint(ix, S);
  ix.globalCompositeOperation = 'destination-out'; ix.strokeStyle = '#000'; ix.lineCap = 'round';
  for (let n = Math.floor(Tw * Th / 8); n--;) { ix.globalAlpha = 0.3 + rand() * 0.55; ix.beginPath(); ix.arc(rand() * Tw, rand() * Th, 0.12 + rand() * 0.55, 0, TAU); ix.fill(); }
  for (let n = Math.floor(Tw * Th / 90); n--;) { const x = rand() * Tw, y = rand() * Th, a = rand() * TAU, l = 1 + rand() * 4; ix.globalAlpha = 0.55; ix.lineWidth = 0.25 + rand() * 0.3; ix.beginPath(); ix.moveTo(x, y); ix.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ix.stroke(); }
  ax.save(); ax.setTransform(1, 0, 0, 1, 0, 0); ax.globalAlpha = 0.95; ax.drawImage(ic, 0, 0); ax.restore(); yield;
  const A = ax.getImageData(0, 0, Wp, Hp).data, hh = new Float32Array(Wp * Hp), edge = 2.2 * sc, sa = S.seed % 997, sb = (S.seed >> 7) % 991;
  for (let y = 0; y < Hp; y++) {
    for (let x = 0, i = y * Wp; x < Wp; x++, i++) { const X = x / sc, Y = y / sc; hh[i] = (F[i * 4] / 255 - 0.5) * 0.2 + (vn(X * 0.07 + sa, Y * 0.07 + sb) - 0.5) * 0.14 + (vn(X * 0.5 + sb, Y * 0.5 + sa) - 0.5) * 0.1 - (1 - smooth(0, edge, D[i])) * 2.4; }
    if (y % 160 === 159) yield;
  }
  const out = mk(Wp, Hp), oc = out.getContext('2d'), img = oc.createImageData(Wp, Hp), od = img.data, LX = -0.55, LY = -0.6, LZ = 0.58, amb = 0.5, dif = 0.8, norm = amb + dif * LZ;
  for (let y = 0; y < Hp; y++) {
    const ya = Math.max(0, y - 1) * Wp, yb = Math.min(Hp - 1, y + 1) * Wp;
    for (let x = 0, i = y * Wp; x < Wp; x++, i++) {
      const al = M[i * 4 + 3]; if (!al) continue;
      const gx = hh[y * Wp + Math.min(Wp - 1, x + 1)] - hh[y * Wp + Math.max(0, x - 1)], gy = hh[yb + x] - hh[ya + x], nx = -gx * 1.9, ny = -gy * 1.9, il = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const lit = (amb + dif * Math.max(0, (nx * LX + ny * LY + LZ) * il)) / norm, rim = (1 - smooth(0, edge, D[i])) * 0.62, p = i * 4;
      const tone = 1 + 0.05 * (vn(x / sc * 0.012 + sa, y / sc * 0.012) - 0.5) * 2 + 0.07 * (NT[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663)) >>> 16] - 0.5);
      od[p] = clamp((A[p] + (RIMC[0] - A[p]) * rim * 0.9) * lit * tone, 0, 255); od[p + 1] = clamp((A[p + 1] + (RIMC[1] - A[p + 1]) * rim * 0.9) * lit * tone, 0, 255); od[p + 2] = clamp((A[p + 2] + (RIMC[2] - A[p + 2]) * rim * 0.9) * lit * tone, 0, 255); od[p + 3] = al;
    }
    if (y % 120 === 119) yield;
  }
  oc.putImageData(img, 0, 0);
  return out;
}

/** The ragged ends of bridges left where a ticket was torn off: fibres of the card, lighter than the card. */
function bakeTear(S, card, side) {
  const sc = S.sc, w = 14, c = mk(w * sc, (S.Th + 2 * PAD) * sc), x = c.getContext('2d'), r = rngOf(S.seed + side * 31), edgeX = side ? 2 : 12, dir = side ? 1 : -1, light = mix3(card, RIMC, 0.6);
  x.setTransform(sc, 0, 0, sc, 0, PAD * sc); x.lineCap = 'round';
  for (let k = 0; k < N - 1; k++) {
    const yc = (S.hy[k] + S.hy[k + 1]) / 2, bw = Math.max(2, (S.hy[1] - S.hy[0]) - 2 * S.rh - 0.6);
    x.fillStyle = `rgb(${mix3(card, RIMC, 0.42).map(Math.round)})`; x.beginPath(); x.moveTo(edgeX - dir * 0.6, yc - bw / 2);
    for (let j = 1; j <= 5; j++) x.lineTo(edgeX + dir * (0.4 + r() * 2.2), yc - bw / 2 + (bw * j) / 6 + (r() - 0.5) * 1.2);
    x.lineTo(edgeX - dir * 0.6, yc + bw / 2); x.closePath(); x.fill();
    for (let n = 0; n < 9; n++) { const y0 = yc + (r() - 0.5) * bw, l = 1.2 + r() * 4.2, a = (r() - 0.5) * 1.1; x.strokeStyle = n % 3 ? `rgba(${light.map(Math.round)},${0.65 + r() * 0.3})` : `rgba(${mix3(card, [255, 255, 255], 0.85).map(Math.round)},.8)`; x.lineWidth = 0.3 + r() * 0.5; x.beginPath(); x.moveTo(edgeX, y0); x.quadraticCurveTo(edgeX + dir * l * 0.5, y0 + Math.sin(a) * l * 0.5 + (r() - 0.5), edgeX + dir * l * Math.cos(a), y0 + Math.sin(a) * l); x.stroke(); }
  }
  return c;
}

/** The face of the roll seen from above: a raw cardboard tube and the coil of tickets as one spiral (radius = r0 + pitch * turns), colour changing with every ticket. */
function bakeDisc(S) {
  const R = S.R0, sc = Math.min(2, 1000 / (2 * R)), c = mk(2 * R * sc, 2 * R * sc), x = c.getContext('2d'), r = rngOf(S.seed + 5), rc = S.rc, tw = 6, r0 = rc + tw, pitch = S.pitch;
  x.setTransform(sc, 0, 0, sc, R * sc, R * sc); x.fillStyle = '#150f12'; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill(); x.lineCap = 'butt';
  const cols = S.cards.map((k) => mix3(k, RIMC, 0.22)), turns = (R - r0) / pitch, step = TAU / 160; let len = 0;
  const lay = Array.from({ length: Math.ceil(turns) + 2 }, () => (r() - 0.5) * 0.3 * pitch);
  for (let a = 0; a < turns * TAU; a += step) {
    const k = a / TAU, ki = Math.floor(k), rr = R - 0.4 - k * pitch + lay[ki] * (1 - (k - ki)) + lay[ki + 1] * (k - ki) + (vn(a * 0.3 + 3.1, 5.3) - 0.5) * 0.5 * pitch;
    len += rr * step; const col = cols[Math.floor(len / S.Tw) % 3], q = 0.9 + 0.1 * vn(a * 3, 7.7) + (r() - 0.5) * 0.05;
    x.strokeStyle = `rgb(${col.map((v) => Math.round(v * q))})`; x.lineWidth = pitch * (0.7 + 0.1 * vn(a * 1.3 + 9, 2.2)); x.beginPath(); x.arc(0, 0, rr, a - 0.002, a + step + 0.002); x.stroke();
  }
  x.fillStyle = '#150f12'; x.beginPath(); x.arc(0, 0, r0, 0, TAU); x.fill();
  for (let n = 0; n < 900; n++) { const a = r() * TAU, d = r0 + r() * (R - r0); x.fillStyle = r() < 0.5 ? 'rgba(255,248,236,.14)' : 'rgba(0,0,0,.14)'; x.fillRect(Math.cos(a) * d, Math.sin(a) * d, 0.5 + r() * 1.2, 0.5 + r() * 0.8); }
  const ov = mk(2 * R * sc, 2 * R * sc), o = ov.getContext('2d'); o.setTransform(sc, 0, 0, sc, R * sc, R * sc);
  let g = o.createRadialGradient(0, 0, r0, 0, 0, r0 + R * 0.34); g.addColorStop(0, 'rgba(8,4,6,.62)'); g.addColorStop(1, 'rgba(8,4,6,0)'); o.fillStyle = g; o.beginPath(); o.arc(0, 0, r0 + R * 0.34, 0, TAU); o.arc(0, 0, r0, 0, TAU, true); o.fill();
  // the tube: a ring of cardboard wall, and inside it the far wall lit, the near side dark, falling off softly
  g = o.createLinearGradient(-r0, -r0, r0, r0); g.addColorStop(0, '#d2bc9a'); g.addColorStop(1, '#7d6a52'); o.fillStyle = g; o.beginPath(); o.arc(0, 0, r0, 0, TAU); o.arc(0, 0, rc, 0, TAU, true); o.fill('evenodd');
  for (let n = 0; n < 220; n++) { const a = r() * TAU, d = rc + r() * tw, l = 1 + r() * 2.5; o.strokeStyle = r() < 0.5 ? 'rgba(255,246,228,.3)' : 'rgba(40,28,18,.3)'; o.lineWidth = 0.4; o.beginPath(); o.moveTo(Math.cos(a) * d, Math.sin(a) * d); o.lineTo(Math.cos(a + 0.2) * (d + l), Math.sin(a + 0.2) * (d + l)); o.stroke(); }
  o.strokeStyle = 'rgba(30,20,12,.55)'; o.lineWidth = 1; o.beginPath(); o.arc(0, 0, r0 + 0.5, 0, TAU); o.stroke();
  g = o.createLinearGradient(0, -rc, 0, rc); g.addColorStop(0, '#bda684'); g.addColorStop(0.4, '#85725a'); g.addColorStop(0.8, '#35291d'); g.addColorStop(1, '#1a130d'); o.fillStyle = g; o.beginPath(); o.arc(0, 0, rc, 0, TAU); o.fill();
  o.save(); o.clip(); o.strokeStyle = 'rgba(20,12,6,.62)'; o.lineWidth = 1.7; o.beginPath(); o.moveTo(-rc * 0.7, rc * 0.55); o.quadraticCurveTo(0, -rc * 0.1, rc * 0.8, -rc * 0.6); o.stroke(); o.strokeStyle = 'rgba(255,240,215,.16)'; o.beginPath(); o.moveTo(-rc * 0.7, rc * 0.55 + 1.6); o.quadraticCurveTo(0, -rc * 0.1 + 1.6, rc * 0.8, -rc * 0.6 + 1.6); o.stroke(); o.restore();
  return [c, ov];
}

function bakeShadow(S, sigma) {
  const c = mk(S.Tw + 2 * SP, S.Th + 2 * SP), x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, SP, SP); drawShape(x, S, false); x.setTransform(1, 0, 0, 1, 0, 0);
  soften(c, sigma); x.globalCompositeOperation = 'source-in'; x.fillStyle = 'rgb(3,6,18)'; x.fillRect(0, 0, c.width, c.height);
  return c;
}
function bakeDrum(S) {
  const w = 2 * S.R0 + 140, h = S.Th + S.R0 * SIN + 140, c = mk(w, h), x = c.getContext('2d'); x.fillStyle = '#fff'; x.beginPath(); x.roundRect ? x.roundRect(70, 70, 2 * S.R0, S.Th + S.R0 * SIN, 12) : x.rect(70, 70, 2 * S.R0, S.Th + S.R0 * SIN); x.fill();
  soften(c, 12); x.globalCompositeOperation = 'source-in'; x.fillStyle = 'rgb(3,6,18)'; x.fillRect(0, 0, w, h);
  return c;
}
// ---------------------------------------------------------------- the part
const VS = `#version 300 es
in vec2 a_p; in vec2 a_uv; in float a_s; uniform vec2 u_res; out vec2 v_uv; out float v_s;
void main(){ v_uv = a_uv; v_s = a_s; gl_Position = vec4(a_p.x / u_res.x * 2. - 1., 1. - a_p.y / u_res.y * 2., 0., 1.); }`;
const FS = `#version 300 es
precision highp float; uniform sampler2D u_t; uniform vec4 u_c; uniform float u_r; in vec2 v_uv; in float v_s; out vec4 o;
void main(){ vec4 t = texture(u_t, v_uv); float l = length(v_uv - .5), m = u_r > 0. ? clamp((u_r - l) / fwidth(l) + .5, 0., 1.) : 1.; o = vec4(t.rgb * v_s * u_c.rgb * u_c.a, t.a * u_c.a) * m; }`;

export function mount(root, options = {}) {
  let o = { events: DEFAULT_EVENTS, card: 'Fairground', face: 'Anybody', roll: 100, sag: 45, yours: 'Yours', ...options };
  const oldCanvas = root.querySelector('.mt-admit-one__canvas'), canvas = document.createElement('canvas'), list = root.querySelector('.mt-admit-one__list'), status = root.querySelector('.mt-admit-one__status');
  canvas.className = oldCanvas.className; canvas.setAttribute('aria-hidden', 'true'); oldCanvas.replaceWith(canvas);
  const ac = new AbortController(), sig = { signal: ac.signal };
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let gl = null, dead = false, visible = true, W = 0, H = 0, dprC = 1, g = null, evs = [], T = [], bakeId = 0, queue = [], bakeRaf = 0, raf = 0, last = 0, idle = 0, resizeTimer = 0;
  let tex = {}, sprites = new Map(), pending = new Set(), ready = false, ground = [16, 27, 59], accent = null, cards = [], ink = null;
  const S0 = { x: 0, xV: 0, tg: 0, vel: 0 }, F = { feed: 0, feedV: 0 }, enter = { on: false, t: 0, done: false, dur: 1 }; let t0m = performance.now();
  let fontsDone = false, drag = null, stack = [], undone = { wall: true, stat: true };

  // -------- GL
  const initGL = () => {
    try { gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: false }); } catch (e) { gl = null; }
    if (!gl) return false;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); return x; }, p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) { gl = null; return false; }
    gl.useProgram(p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    const at = (n, sz, off) => { const l = gl.getAttribLocation(p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, sz, gl.FLOAT, false, 20, off); };
    at('a_p', 2, 0); at('a_uv', 2, 8); at('a_s', 1, 16);
    gl.uRes = gl.getUniformLocation(p, 'u_res'); gl.uC = gl.getUniformLocation(p, 'u_c'); gl.uR = gl.getUniformLocation(p, 'u_r'); gl.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    return true;
  };
  const upload = (src, mip = true) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (mip) { gl.generateMipmap(gl.TEXTURE_2D); if (gl.aniso) gl.texParameterf(gl.TEXTURE_2D, gl.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    return t;
  };
  const drop = (t) => { if (t && gl) gl.deleteTexture(t); };
  const buf = new Float32Array(30000); let bo = 0;
  const V = (x, y, u, v, s) => { buf[bo++] = x; buf[bo++] = y; buf[bo++] = u; buf[bo++] = v; buf[bo++] = s; };
  const flush = (t, c) => { if (!bo) return; gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform4f(gl.uC, c[0], c[1], c[2], c[3]); gl.bufferData(gl.ARRAY_BUFFER, buf.subarray(0, bo), gl.DYNAMIC_DRAW); gl.drawArrays(gl.TRIANGLES, 0, bo / 5); bo = 0; };
  const WHITE = [1, 1, 1, 1];
  const quadPose = (t, w, h, x, y, r, s, sh, c, f = 1) => {
    const co = Math.cos(r) * s, si = Math.sin(r) * s, hw = w / 2, hh = h / 2, P = (a, b) => [x + a * co - b * si, y + a * si + b * co], A = P(-hw, -hh), B = P(hw, -hh), C = P(hw, f * h - hh), D = P(-hw, f * h - hh);
    V(A[0], A[1], 0, 0, sh); V(B[0], B[1], 1, 0, sh); V(C[0], C[1], 1, f, sh); V(A[0], A[1], 0, 0, sh); V(C[0], C[1], 1, f, sh); V(D[0], D[1], 0, f, sh); flush(t, c || WHITE);
  };

  const sagAt = (x) => { const u = clamp((x - g.cx) / g.Ls, 0, 1); return g.A * 4 * u * (1 - u); };
  const flatShade = (x) => 0.78 + 0.24 * lampK(x, g.ytop + g.Th / 2, W, H);
  const eAt = (x) => 2.2 + (g.A > 0 ? 7.4 * sagAt(x) / g.A : 3) + 1.2 * clamp((x - g.cx) / W, 0, 1);
  const pointAt = (s) => {
    if (s >= 0) { const x = g.cx + s; return { ok: x < W + 14, flat: true, x, dy: sagAt(x), k: flatShade(x) }; }
    const ph = s / g.R; if (ph < -1.5) return { ok: false };
    const nl = -0.62 * Math.sin(ph) + 0.78 * Math.cos(ph), x = g.cx + g.R * Math.sin(ph);
    return { ok: true, flat: false, x, dy: -g.R * (1 - Math.cos(ph)) * SIN, k: flatShade(x) * ((0.35 + 0.75 * Math.max(0, nl)) / (0.35 + 0.75 * 0.78)) * (0.84 + 0.16 * Math.cos(ph)) };
  };
  /** columns across arc length sA..sB, rows yA..yB (below the top of the strip); fraction f of the picture from the top. */
  const ribbon = (sA, sB, yA, yB, f, off, extraDy, onlyFlat) => {
    const n = Math.max(1, Math.ceil((sB - sA) / COL)), w = (sB - sA) / n, P = [];
    for (let j = 0; j <= n; j++) P.push(pointAt(sA + j * w));
    const y1 = yA + (yB - yA) * f;
    for (let j = 0; j < n; j++) {
      const a = P[j], b = P[j + 1]; if (!a.ok || !b.ok || (onlyFlat && (!a.flat || !b.flat))) continue;
      const oa = off ? off(a.x) : [0, 0], ob = off ? off(b.x) : [0, 0], sa = off ? 1 : a.k, sb = off ? 1 : b.k, e = extraDy || 0;
      const x0 = a.x + oa[0], x1 = b.x + ob[0], ya0 = g.ytop + a.dy + yA + oa[1] + e, ya1 = g.ytop + a.dy + y1 + oa[1] + e, yb0 = g.ytop + b.dy + yA + ob[1] + e, yb1 = g.ytop + b.dy + y1 + ob[1] + e, u0 = j / n, u1 = (j + 1) / n;
      V(x0, ya0, u0, 0, sa); V(x1, yb0, u1, 0, sb); V(x1, yb1, u1, f, sb); V(x0, ya0, u0, 0, sa); V(x1, yb1, u1, f, sb); V(x0, ya1, u0, f, sa);
    }
  };

  const colorOf = (serial) => cards[(((serial - 100) % 3) + 3) % 3];
  const keyE = (i) => `e${i}`, keyB = (v) => `b${v}`;
  const specFor = (key) => {
    const isE = key[0] === 'e', idx = +key.slice(1), serial = isE ? 100 + idx : [0, 1, 2, 3, 4, 5][idx] + 80, cs = isE ? colorOf(100 + idx) : colorOf(idx);
    const card = cs || [239, 123, 90], e = isE ? evs[idx] : null;
    return { ...g.sp, card, ink: lumOf(card) > 0.2 ? INK : [246, 238, 222], e, face: o.face, serial, seed: hashOf(key + o.card) };
  };
  const wantSprite = (key, force) => { if ((!force && sprites.has(key)) || pending.has(key) || !g) return; pending.add(key); const id = bakeId, spec = specFor(key); queue.push((function* () { const c = yield* bakeTicket(spec); if (id !== bakeId) return; pending.delete(key); drop(sprites.get(key)); sprites.set(key, upload(c)); wake(); })()); pump(); };
  const spriteOf = (key) => sprites.get(key);
  const blankKey = (serial) => keyB(((serial % 6) + 6) % 6);

  // -------- queue of baking work
  const pump = () => { if (bakeRaf || dead) return; bakeRaf = requestAnimationFrame(tick); };
  const tick = () => {
    bakeRaf = 0; const t0 = performance.now();
    const budget = ready ? 6 : 12; while (queue.length && performance.now() - t0 < budget) { const r = queue[0].next(); if (r.done) queue.shift(); }
    if (queue.length) pump();
    checkReady();
  };
  /** what is on show when everything has arrived: only that has to be baked before the strip comes out of the roll */
  const restKeys = () => { const vis = W - g.cx + PAD, ks = []; for (const e of evs) if (e.i * g.Tw < vis) ks.push(keyE(e.i)); ks.push(blankKey(99)); for (let e = 0; (evs.length + e) * g.Tw < vis; e++) ks.push(blankKey(120 + e)); return ks; };
  const checkReady = () => {
    if (ready || !tex.wall || !tex.disc || !g) return;
    if (restKeys().every((k) => sprites.has(k))) { ready = true; startEnter(); }
  };

  // -------- layout and bake
  const readColours = () => {
    const cs = getComputedStyle(root); ground = rgbOf(cs.getPropertyValue('--ground').trim(), [16, 27, 59]); const acc = cs.getPropertyValue('--acc').trim(); accent = acc ? rgbOf(acc, null) : null;
    const base = (CARDS[o.card] || CARDS.Fairground).map((h) => rgbOf(h, [200, 200, 200]));
    cards = accent ? [accent, mix3(accent, [255, 255, 255], 0.5), mix3(ground, [255, 255, 255], 0.78)] : base;
    return `${ground}|${accent}|${o.card}`;
  };
  const layout = () => {
    const b = boxOf(root); if (b.w < 20 || b.h < 20) return false;
    W = b.w; H = b.h; dprC = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.round(W * dprC); canvas.height = Math.round(H * dprC);
    const Th = Math.min(H * 0.62, (W * 0.66) / 0.9), u = Th / 100, R0 = Math.min(Th * 0.63 * (o.roll / 100), W * 0.27), A = Th * 0.045 * (o.sag / 50), rh = 1.45 * u, rn = 2.7 * u, m0 = rn + 1.9 * u, p = (Th - 2 * m0) / (N - 1);
    const cx = R0 + Th * 0.05;
    g = { Th, Tw: Th * 0.9, u, R0, R: R0, A, cx, Ls: (W - cx) * 1.08, pitch: Math.max(1.6, Th * 0.0085), rc: R0 * 0.29, kS: Th / 347, p, rh, rn, m0 };
    g.ytop = Math.min(Math.max((H - Th) / 2 + H * 0.03, 2 * R0 * SIN + 10), H - Th - A - 8);
    g.sp = { Th, Tw: g.Tw, sc: Math.min(Math.max(1.5, dprC), 900 / (Th + 4)), rh, rn, hy: Array.from({ length: N }, (_, k) => m0 + k * p) };
    return true;
  };
  const rebake = (what) => {
    if (!gl || !g) return; if (undone.wall) what.wall = true; if (undone.stat) what.stat = true; if (what.wall) undone.wall = true; if (what.stat) undone.stat = true; const redo = [...pending]; bakeId++; queue = []; pending.clear(); const id = bakeId, S = { ...g.sp, cards, seed: 77, R0: g.R0, rc: g.rc, pitch: g.pitch };
    if (what.wall) queue.push((function* () { const k = Math.min(dprC, 1.25), c = yield* bakeWall(Math.round(W * k), Math.round(H * k), k, ground, W, H); if (id !== bakeId) return; drop(tex.wall); tex.wall = upload(c, false); undone.wall = false; wake(); })());
    if (what.stat) queue.push((function* () {
      const [d, ov] = bakeDisc(S); yield; const sT = bakeShadow(S, 1.5); yield; const sW = bakeShadow(S, 10); yield; const dr = bakeDrum(S); yield;
      const tears = cards.map((c, ci) => [bakeTear({ ...S, seed: 300 + ci }, c, 0), bakeTear({ ...S, seed: 300 + ci }, c, 1)]);
      if (id !== bakeId) return;
      for (const k of ['disc', 'discOv', 'shT', 'shW', 'drum']) drop(tex[k]); (tex.tears || []).flat().forEach(drop);
      tex.disc = upload(d); tex.discOv = upload(ov); tex.shT = upload(sT); tex.shW = upload(sW); tex.drum = upload(dr); tex.tears = tears.map((p) => p.map((c) => upload(c)));
      if (!tex.white) { const c = mk(2, 2); c.getContext('2d').fillStyle = '#fff'; c.getContext('2d').fillRect(0, 0, 2, 2); tex.white = upload(c, false); }
      undone.stat = false; wake();
    })());
    for (const k of redo) wantSprite(k, true);
    if (what.sprites) { for (const [k, t] of sprites) if (k[0] === 'e' && +k.slice(1) >= evs.length) { drop(t); sprites.delete(k); } const keys = new Set(restKeys()); for (const e of evs) keys.add(keyE(e.i)); if (what.sprites === 'all') { for (let v = 0; v < 4; v++) keys.add(keyB(v)); for (const k of sprites.keys()) if (k[0] === 'b') keys.add(k); } for (const k of keys) wantSprite(k, true); }
    pump();
  };

  // -------- the list for readers, and the buttons over the tickets
  const buildList = () => {
    list.replaceChildren(); T = []; stack = [];
    evs.forEach((e) => {
      const li = document.createElement('li'), hit = document.createElement('button'), sr = document.createElement('span'), a = document.createElement('a'), when = [e.day, e.mon, e.year].filter(Boolean).join(' ');
      li.className = 'mt-admit-one__item'; hit.type = 'button'; hit.className = 'mt-admit-one__hit'; hit.draggable = false; sr.className = 'mt-admit-one__sr'; a.className = 'mt-admit-one__link'; a.href = e.href; a.draggable = false;
      const tm = document.createElement(e.dt ? 'time' : 'span'); if (e.dt) tm.setAttribute('datetime', e.dt); tm.textContent = when; sr.append(tm, ` ${[e.title, e.place, e.time].filter(Boolean).join(', ')}`);
      li.append(hit, sr, a); list.append(li);
      T.push({ i: e.i, e, li, hit, a, st: 'strip', gone: false, qf: e.i, qfV: 0, qT: e.i, dy: 0, dyV: 0, rot: 0, rotV: 0, k: 0, pull: 0, z: 0, px: 0, py: 0, pr: 0, ps: 1, pxV: 0, pyV: 0, prV: 0, psV: 0, tl: 0, tr: 0, vis: false });
      label(T[T.length - 1]);
    });
  };
  const label = (t) => {
    const e = t.e, txt = [e.title, [e.day, e.mon].filter(Boolean).join(' '), e.place, e.time].filter(Boolean).join(', ');
    t.hit.setAttribute('aria-label', t.gone ? `Put back: ${txt}` : `Tear off: ${txt}`); t.hit.dataset.state = t.gone ? 'landed' : 'strip';
    t.a.textContent = `${o.yours}: ${eventName(e)}`; t.a.classList.toggle('is-yours', stack.length > 0 && stack[stack.length - 1] === t.i);
  };
  const say = (t) => { status.textContent = t; };

  const maxScroll = () => (g ? Math.max(0, evs.length * g.Tw - (W - g.cx) + 28) : 0);
  const sp = (obj, k, tg, w, z, dt) => { const v = obj[`${k}V`] || 0, a = w * w * (tg - obj[k]) - 2 * z * w * v; obj[`${k}V`] = v + a * dt; obj[k] += obj[`${k}V`] * dt; return Math.abs(obj[k] - tg) > 0.002 || Math.abs(obj[`${k}V`]) > 0.01; };
  const ease3 = (t) => 1 - (1 - t) ** 3;
  const scrollE = () => S0.x + (enter.on ? enter.S * (1 - ease3(clamp((enter.t - 0.06) / 0.94, 0, 1) ** 0.82)) : 0);
  const startEnter = () => {
    if (enter.done) return; enter.done = true;
    if (reduced()) { wake(); return; }
    enter.dur = Math.min(0.9, (1750 - (performance.now() - t0m)) / 1000); if (enter.dur < 0.3) { wake(); return; }
    enter.on = true; enter.t = 0; enter.S = (W - g.cx) + g.Tw + 1.5 * g.R; wake();
  };
  const stackPose = (j) => {
    const s = 0.6, w = g.Tw * s, h = g.Th * s, step = Math.min(w * 0.3, Math.max(10, (W - 60 - w) / 7));
    return { x: W - 20 - w / 2 - j * step, y: H - h / 6 + (j & 1 ? 4 : 0), r: STACK_R[j % 8], s };
  };
  const slotCentre = (t) => { const s0 = t.qf * g.Tw - scrollE(), x = g.cx + s0 + g.Tw / 2, sl = (sagAt(x + 1) - sagAt(x - 1)) / 2; return { x, y: g.ytop + sagAt(x) + g.Th / 2 + t.dy, r: Math.atan(sl), s0 }; };
  /** The ticket turns about the lowest hole that still holds: first the row on the left opens from the top, then the one on the right (w blends the pivot over). */
  const tearPose = (t) => {
    const c = slotCentre(t), x0 = c.x - g.Tw / 2, y0 = c.y - g.Th / 2, hy = g.sp.hy, L = [x0, y0 + hy[Math.min(t.k, N - 1)]], Rr = [x0 + g.Tw, y0 + hy[Math.min(Math.max(0, t.k - N), N - 1)]];
    const px = lerp(L[0], Rr[0], t.w), py = lerp(L[1], Rr[1], t.w), dx = c.x - px, dy = c.y - py, co = Math.cos(t.rot), si = Math.sin(t.rot);
    return { x: px + dx * co - dy * si, y: py + dx * si + dy * co, r: c.r + t.rot, s: 1 + 0.035 * t.z };
  };
  const startTear = (t, auto, pull) => {
    if (t.st !== 'strip') return; t.st = 'tear'; t.auto = auto; t.clock = 0; t.k = 0; t.releasing = false; t.pull = pull || 0; t.z = 0.3; t.dy = t.dyV = t.rot = t.rotV = t.w = t.wV = 0; let acc = 0.1; t.hole = [];
    for (let k = 0; k < 2 * N; k++) { t.hole.push(acc); acc += 0.04 * 0.93 ** k + 0.011; }
    if (reduced() && auto) { t.k = 2 * N; free(t); } wake();
  };
  const free = (t) => {
    const pose = tearPose(t); t.st = 'flight'; t.gone = true; stack.push(t.i);
    const kS = g.kS; t.fl = { t: 0, D: 0.62, p0: { x: pose.x, y: pose.y, r: pose.r, s: pose.s }, v: { x: 26 * kS, y: 190 * kS }, z0: t.z, w: t.i % 2 ? 1 : -1 };
    t.px = pose.x; t.py = pose.y; t.pr = pose.r; t.ps = pose.s; t.dy = 0; t.rot = 0;
    for (const x of T) label(x); say(`Torn off: ${eventName(t.e)}`);
    if (reduced()) land(t, true);
  };
  const land = (t, quiet) => {
    t.st = 'landed'; const j = stack.indexOf(t.i), p = stackPose(j); t.px = p.x; t.py = p.y; t.pr = p.r; t.ps = p.s; t.z = 0;
    if (!quiet && !reduced()) { t.pyV = -120 * g.kS; t.prV = (t.i % 2 ? 1 : -1) * 0.5; } wake();
  };
  const putBack = (t) => {
    if (t.st !== 'landed' && t.st !== 'flight') return; const j = stack.indexOf(t.i); if (j >= 0) stack.splice(j, 1);
    t.gone = false; t.st = 'back'; t.fl = { t: 0, D: 0.46, p0: { x: t.px, y: t.py, r: t.pr, s: t.ps }, v: { x: 0, y: -60 * g.kS } }; t.dy = 0; t.dyV = 0;
    for (const x of T) label(x); say(`Put back: ${eventName(t.e)}`); if (reduced()) { t.st = 'strip'; t.qf = t.qT; } wake();
  };
  const act = (i) => { const t = T[i]; if (!t) return; if (t.st === 'strip') startTear(t, true); else if (t.st === 'landed') putBack(t); };

  const hermite = (p0, v0, p1, D, u) => { const u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * D * v0 + (-2 * u3 + 3 * u2) * p1; };
  const step = (dt) => {
    let busy = false; const rm = reduced(); let m = 0, rank = 0; for (const t of T) if (t.gone) m++;
    for (const t of T) { if (t.gone) continue; t.qT = m + rank++; }
    if (rm) { F.feed = m; F.feedV = 0; for (const t of T) if (!t.gone) t.qf = t.qT; } else { busy = sp(F, 'feed', m, 10, 1, dt) || busy; for (const t of T) if (!t.gone) busy = sp(t, 'qf', t.qT, 10, 1, dt) || busy; }
    if (enter.on) { enter.t += dt / enter.dur; busy = true; if (enter.t >= 1) { enter.on = false; enter.t = 1; } }
    if (!(drag && drag.mode === 'pan')) { if (Math.abs(S0.vel) > 8) { S0.tg = clamp(S0.tg + S0.vel * dt, 0, maxScroll()); S0.vel *= Math.exp(-4.5 * dt); busy = true; if (S0.tg <= 0 || S0.tg >= maxScroll()) S0.vel = 0; } else S0.vel = 0; S0.tg = clamp(S0.tg, 0, maxScroll()); busy = (rm ? ((S0.x = S0.tg), false) : sp(S0, 'x', S0.tg, 24, 1, dt)) || busy; } else { S0.x = S0.tg; }
    for (const t of T) {
      if (t.st === 'tear') {
        busy = true; const k0 = t.k;
        if (t.auto) { t.clock += dt; while (t.k < 2 * N && t.clock >= t.hole[t.k]) t.k++; } else if (!t.releasing) t.k = Math.max(t.k, clamp(Math.floor(t.pull * 2 * N), 0, 2 * N));
        if (t.k > k0 && !rm) t.rotV += (t.k <= N ? 1 : -1) * 0.45 * Math.min(3, t.k - k0);
        const th = t.releasing ? 0 : t.k <= N ? 0.03 + 0.11 * t.k / N : 0.14 - 0.28 * (t.k - N) / N;
        sp(t, 'rot', th, 34, 0.5, dt); sp(t, 'w', t.k > N && !t.releasing ? 1 : 0, 22, 0.9, dt); sp(t, 'z', t.releasing ? 0.2 : 0.3 + 0.55 * t.k / (2 * N), 14, 1, dt);
        if (t.k >= 2 * N && !t.releasing) free(t); else if (t.releasing && Math.abs(t.rot) < 0.002 && Math.abs(t.rotV) < 0.05) { t.st = 'strip'; t.k = 0; t.z = 0; t.rot = 0; t.w = 0; }
      } else if (t.st === 'flight' || t.st === 'back') {
        busy = true; t.fl.t += dt; const u = clamp(t.fl.t / t.fl.D, 0, 1), f = t.fl, back = t.st === 'back';
        const tg = back ? (() => { const c = slotCentre({ ...t, dy: 0 }); return { x: c.x, y: c.y, r: c.r, s: 1 }; })() : stackPose(Math.max(0, stack.indexOf(t.i)));
        t.px = hermite(f.p0.x, f.v.x, tg.x, f.D, u); t.py = hermite(f.p0.y, f.v.y, tg.y, f.D, u); const e = u * u * (3 - 2 * u); t.pr = lerp(f.p0.r, tg.r, 1 - (1 - u) ** 3) + (back ? 0 : 0.3 * (f.w || 0) * Math.sin(u * 5) * (1 - u)); t.ps = lerp(f.p0.s, tg.s, e);
        t.z = back ? Math.sin(u * Math.PI) * 0.8 : (1 - u * u) * Math.max(0.4, f.z0 || 1);
        if (u >= 1) { if (back) { t.st = 'strip'; t.z = 0; t.dy = 5 * g.kS; t.dyV = 0; t.pxV = 0; } else land(t); }
      } else if (t.st === 'landed') {
        const p = stackPose(Math.max(0, stack.indexOf(t.i))); const a = sp(t, 'px', p.x, 16, 0.85, dt), b = sp(t, 'py', p.y, 24, 0.4, dt), c = sp(t, 'pr', p.r, 22, 0.45, dt), d = sp(t, 'ps', p.s, 16, 0.9, dt); t.z = clamp((p.y - t.py) / (30 * g.kS), 0, 1);
        busy = a || b || c || d || busy;
      } else if (t.dy !== 0 || t.dyV !== 0) busy = sp(t, 'dy', 0, 40, 0.5, dt) || busy;
    }
    return busy;
  };

  const draw = () => {
    if (!gl || !tex.wall || !g) return;
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); gl.uniform2f(gl.uRes, W, H);
    const Tw = g.Tw, Th = g.Th, sE = scrollE(), m = F.feed, R = g.R0 - g.pitch * m; g.R = R;
    bo = 0; V(0, 0, 0, 0, 1); V(W, 0, 1, 0, 1); V(W, H, 1, 1, 1); V(0, 0, 0, 0, 1); V(W, H, 1, 1, 1); V(0, H, 0, 1, 1); flush(tex.wall, WHITE);
    if (!tex.disc || !ready) return;
    // what is on the strip: blanks from the roll, the tickets, blanks beyond the right edge
    const items = [];
    for (let b = 1; b <= Math.ceil(m) + 4; b++) { const serial = 100 - b; items.push({ q: m - b, key: blankKey(serial), c: colorOf(serial), serial }); }
    for (const t of T) if (!t.gone && t.st !== 'flight' && t.st !== 'back') items.push({ q: t.qf, key: keyE(t.i), t, c: colorOf(100 + t.i), serial: 100 + t.i });
    for (let e = 0, n = Math.max(5, Math.ceil(W / g.Tw) + 1); e < n; e++) { const serial = 120 + e; items.push({ q: evs.length + e, key: blankKey(serial), c: colorOf(serial), serial }); }
    for (const it of items) { it.s0 = it.q * Tw - sE; it.on = it.s0 + Tw + SP > -1.5 * R && it.s0 - SP < W - g.cx + 14; if (it.on && !spriteOf(it.key)) wantSprite(it.key); it.ticket = !!it.t && it.t.st === 'tear'; }
    for (const t of T) { t.tl = 0; t.tr = 0; }
    for (const t of T) {
      const [fa, fb] = tornOf(t); if (!fa && !fb) continue;
      let a = t.i - 1; while (a >= 0 && T[a].st !== 'strip') a--; let b = t.i + 1; while (b < T.length && T[b].st !== 'strip') b++;
      if (a >= 0) T[a].tr = Math.max(T[a].tr, fa); if (b < T.length) T[b].tl = Math.max(T[b].tl, fb);
    }
    if (tex.drum) { quadPose(tex.drum, 2 * g.R0 + 140, g.Th + g.R0 * SIN + 140, g.cx + 7 + 0.5 * (0), g.ytop - g.R0 * SIN / 2 + g.Th / 2 + 10, 0, 1, 1, [1, 1, 1, 0.5]); }
    for (const it of items) {
      if (!it.on || !it.s0 + Tw > 0 || it.ticket) continue;
      for (const [tx, al, off] of [[tex.shW, 0.5, (x) => { const e = eAt(x); return [e * 1.0, e * 2.3]; }], [tex.shT, 0.55, (x) => { const e = eAt(x); return [e * 0.3, e * 0.8]; }]]) { bo = 0; ribbon(it.s0 - SP, it.s0 + Tw + SP, -SP, Th + SP, 1, off, it.t ? it.t.dy : 0, true); flush(tx, [1, 1, 1, al]); }
    }
    {
      // the side of the roll turning away to the right, its whole height behind the strip: the outer layer of tickets, darker as it turns from the lamp
      const n = 36, yc = g.ytop - R * SIN, foot = (PAD + Th) / (Th + 2 * PAD), P = (j) => { const ph = (j / n) * Math.PI / 2; return [g.cx + R * Math.sin(ph), yc + R * SIN * Math.cos(ph) - 1.5, ph]; }, wt = Tw + 2 * PAD, ht = Th + 2 * PAD;
      for (let j = 0; j < n; j++) {
        const a = P(j), b = P(j + 1), ph = (a[2] + b[2]) / 2, nl = -0.62 * Math.sin(ph) + 0.78 * Math.cos(ph), k = flatShade(a[0]) * ((0.35 + 0.75 * Math.max(0, nl)) / 0.935) * (0.84 + 0.16 * Math.cos(ph)), bi = Math.ceil(m - ((ph - TAU) * R + sE) / Tw), bk = blankKey(100 - bi), sp1 = spriteOf(bk) || spriteOf(keyB((+bk.slice(1) + 3) % 6)); if (!sp1) { wantSprite(bk); continue; }
        const s0 = (m - bi) * Tw - sE, ua = (PAD + (a[2] - TAU) * R - s0) / wt, ub = (PAD + (b[2] - TAU) * R - s0) / wt;
        bo = 0; V(a[0], a[1], ua, PAD / ht, k); V(b[0], b[1], ub, PAD / ht, k); V(b[0], b[1] + Th, ub, foot, k); V(a[0], a[1], ua, PAD / ht, k); V(b[0], b[1] + Th, ub, foot, k); V(a[0], a[1] + Th, ua, foot, k); flush(sp1, WHITE);
      }
    }
    // the roll: what is inside the holes, then the tickets round it
    bo = 0; { const sA = -1.5 * R, n = 34, w = -sA / n; for (let j = 0; j < n; j++) { const a = pointAt(sA + j * w), b = pointAt(sA + (j + 1) * w); if (!a.ok || !b.ok) continue; V(a.x, g.ytop + a.dy, 0, 0, a.k * 0.5); V(b.x, g.ytop + b.dy, 1, 0, b.k * 0.5); V(b.x, g.ytop + b.dy + Th, 1, 1, b.k * 0.5); V(a.x, g.ytop + a.dy, 0, 0, a.k * 0.5); V(b.x, g.ytop + b.dy + Th, 1, 1, b.k * 0.5); V(a.x, g.ytop + a.dy + Th, 0, 1, a.k * 0.5); } }
    { const c = cards[0]; flush(tex.white, [c[0] / 255 * 0.55, c[1] / 255 * 0.55, c[2] / 255 * 0.55, 1]); }
    const ordered = items.filter((it) => it.on && !it.ticket).sort((a, b) => a.s0 - b.s0);
    for (const it of ordered) {
      const sp0 = spriteOf(it.key); if (!sp0) continue; bo = 0; ribbon(it.s0 - PAD, it.s0 + Tw + PAD, -PAD, Th + PAD, 1, null, it.t ? it.t.dy : 0, false); flush(sp0, WHITE);
      const tr = tex.tears && tex.tears[cardIndex(it.serial)]; if (!tr || it.s0 < -4) continue;
      const tl = it.t ? it.t.tl : 0, rr = it.t ? it.t.tr : 0;
      if (tl) { bo = 0; ribbon(it.s0 - 12, it.s0 + 2, -PAD, Th + PAD, tl, null, it.t.dy, true); flush(tr[0], WHITE); }
      if (rr) { bo = 0; ribbon(it.s0 + Tw - 2, it.s0 + Tw + 12, -PAD, Th + PAD, rr, null, it.t.dy, true); flush(tr[1], WHITE); }
    }
    {
      const phi = -(m * Tw - sE) / R, yc = g.ytop - R * SIN, k = flatShade(g.cx) * 1.02, c = Math.cos(phi), s = Math.sin(phi), q = R / (2 * g.R0);
      gl.uniform1f(gl.uR, q);
      for (const tx of [tex.disc, tex.discOv]) {
        const rot = tx === tex.disc; bo = 0;
        const U = (a, b) => (rot ? [0.5 + (a * c - b * s) * q, 0.5 + (a * s + b * c) * q] : [0.5 + a * q, 0.5 + b * q]), A = U(-1, -1), B = U(1, -1), C = U(1, 1), D = U(-1, 1), L = g.cx - R, Rt = g.cx + R, T0 = yc - R * SIN, T1 = yc + R * SIN;
        V(L, T0, A[0], A[1], k); V(Rt, T0, B[0], B[1], k); V(Rt, T1, C[0], C[1], k); V(L, T0, A[0], A[1], k); V(Rt, T1, C[0], C[1], k); V(L, T1, D[0], D[1], k);
        flush(tx, WHITE);
      }
      gl.uniform1f(gl.uR, 0);
    }
    const loose = T.filter((t) => t.st === 'tear' || t.st === 'flight' || t.st === 'back' || t.st === 'landed').sort((a, b) => (a.st === 'landed') - (b.st === 'landed') || stack.indexOf(a.i) - stack.indexOf(b.i));
    for (const t of loose) {
      const p = t.st === 'tear' ? tearPose(t) : { x: t.px, y: t.py, r: t.pr, s: t.ps }, z = t.z, sprite = spriteOf(keyE(t.i)); if (!sprite) continue;
      const kz = g.kS * p.s, lift = 1 + z * 10 * kz;
      quadPose(tex.shW, Tw + 2 * SP, Th + 2 * SP, p.x + lift * 1.1, p.y + lift * 2.6, p.r, p.s, 1, [1, 1, 1, 0.42 + 0.2 * z]);
      quadPose(tex.shT, Tw + 2 * SP, Th + 2 * SP, p.x + (0.4 + z * 3.4) * g.kS * p.s * 1.5, p.y + (1 + z * 7) * g.kS * p.s * 1.5, p.r, p.s, 1, [1, 1, 1, 0.6]);
      const sh = flatShade(p.x) * (t.st === 'landed' ? 1.02 : 1 + 0.03 * z); quadPose(sprite, Tw + 2 * PAD, Th + 2 * PAD, p.x, p.y, p.r, p.s, sh, WHITE);
      const tr = tex.tears && tex.tears[cardIndex(100 + t.i)]; if (tr) { const co = Math.cos(p.r) * p.s, si = Math.sin(p.r) * p.s, fr = tornOf(t); for (const [side, dx] of [[0, -Tw / 2 - 5], [1, Tw / 2 + 5]]) if (fr[side]) quadPose(tr[side], 14, Th + 2 * PAD, p.x + dx * co, p.y + dx * si, p.r, p.s, sh, WHITE, fr[side]); }
    }
  };
  const tornOf = (t) => (t.st === 'tear' ? (t.releasing ? [0, 0] : [Math.min(t.k, N) / N, Math.max(0, t.k - N) / N]) : t.st === 'flight' || t.st === 'landed' ? [1, 1] : [0, 0]);
  const cardIndex = (serial) => (((serial - 100) % 3) + 3) % 3;

  const placeButtons = () => {
    if (!g) return; const Tw = g.Tw, Th = g.Th;
    for (const t of T) {
      let x, y, w, h;
      if (t.st === 'strip' || t.st === 'tear') {
        const p = t.st === 'tear' ? tearPose(t) : null, c = slotCentre(t);
        if (p) { x = p.x - Tw / 2; y = p.y - Th / 2; w = Tw; h = Th; } else { x = g.cx + Math.max(0, c.s0); w = Math.max(24, Tw - Math.max(0, -c.s0)); y = c.y - Th / 2; h = Th; }
      } else { const p = { x: t.px, y: t.py, s: t.ps }; w = Tw * p.s; h = Th * p.s; x = p.x - w / 2; y = p.y - h / 2; }
            const cl = t.st === 'landed' ? 1 : 0; t.hit.style.width = `${w}px`; t.hit.style.height = `${h}px`; t.hit.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; t.hit.style.zIndex = cl ? String(2 + stack.indexOf(t.i)) : '1'; t.hit.dataset.state = t.gone ? 'landed' : 'strip';
    }
    const top = stack.length ? T[stack[stack.length - 1]] : null; if (top) top.a.style.right = `${W - stackPose(stack.length - 1).x + g.Tw * 0.3 + 14}px`;
  };

  const wake = () => { idle = 0; if (!raf && !dead && visible) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  const frame = (now) => {
    raf = 0; if (dead) return; const dt = Math.min(0.05, Math.max(0, now - last) / 1000 || 0.016); last = now; let busy = false, left = dt;
    while (left > 0) { const h = Math.min(left, 0.008); busy = step(h) || busy; left -= h; }
    draw(); placeButtons(); idle = busy ? 0 : idle + 1;
    if (idle < 3 || queue.length) raf = requestAnimationFrame(frame);
  };

  // -------- pointer and keys
  const hitIndex = (el) => { const b = el && el.closest ? el.closest('.mt-admit-one__hit') : null; return b ? T.findIndex((t) => t.hit === b) : -1; };
  const onDown = (e) => {
    if (e.button > 0 || !g) return; drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, mode: '', ti: hitIndex(e.target), s0: S0.tg, lx: e.clientX, lt: performance.now(), v: 0 }; S0.vel = 0;
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0, t = T[drag.ti];
    if (!drag.mode && Math.hypot(dx, dy) > 7) {
      drag.mode = t && t.st === 'strip' && dy > 0 && dy >= Math.abs(dx) * 0.8 ? 'tear' : t && t.st === 'landed' ? 'none' : Math.abs(dx) >= Math.abs(dy) * 0.6 ? 'pan' : 'none';
      if (drag.mode === 'tear') startTear(t, false, 0);
      if (drag.mode !== 'none') try { root.setPointerCapture(e.pointerId); } catch (er) { /* the pointer is gone */ }
    }
    if (drag.mode === 'tear' && t.st === 'tear') { t.pull = clamp(dy / (0.6 * g.Th), 0, 1); wake(); }
    if (drag.mode === 'pan') { const now = performance.now(), dtm = Math.max(1, now - drag.lt); drag.v = 0.7 * drag.v + 0.3 * ((drag.lx - e.clientX) / dtm * 1000); drag.lx = e.clientX; drag.lt = now; const mx = maxScroll(); let s = drag.s0 - dx; if (s < 0) s *= 0.35; if (s > mx) s = mx + (s - mx) * 0.35; S0.tg = s; S0.x = s; wake(); }
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; const t = T[d.ti];
    if (!d.mode) { if (d.ti >= 0 && e.type === 'pointerup') { act(d.ti); skip = performance.now(); } return; }
    if (d.mode === 'tear' && t.st === 'tear') { if (t.pull >= 0.2 && e.type === 'pointerup') { t.auto = true; t.clock = t.hole[Math.max(0, t.k - 1)] || 0; } else t.releasing = true; }
    if (d.mode === 'pan') { S0.vel = e.type === 'pointerup' ? clamp(d.v, -2600, 2600) : 0; S0.tg = clamp(S0.tg, 0, maxScroll()); }
    try { root.releasePointerCapture(e.pointerId); } catch (er) { /* already released */ } wake();
  };
  let skip = 0;
  const onClick = (e) => { const i = hitIndex(e.target); if (i < 0) return; if (e.detail === 0 && performance.now() - skip > 400) act(i); };
  const onKey = (e) => {
    if (e.key === 'Escape') { const last = stack[stack.length - 1]; if (last !== undefined) { putBack(T[last]); e.preventDefault(); } return; }
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const i = hitIndex(document.activeElement); if (i < 0) return; const n = clamp(i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1), 0, T.length - 1);
    if (n !== i) { T[n].hit.focus(); e.preventDefault(); }
  };
  const onFocus = (e) => {
    const i = hitIndex(e.target), t = T[i]; if (!t || t.st !== 'strip' || !g) return; const s0 = t.qT * g.Tw - S0.tg, lo = 10, hi = W - g.cx - g.Tw - 10;
    if (s0 < lo) S0.tg = clamp(S0.tg + s0 - lo, 0, maxScroll()); else if (s0 > hi) S0.tg = clamp(S0.tg + s0 - hi, 0, maxScroll()); wake();
  };
  const onWheel = (e) => { if (Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.2 && maxScroll() > 0) { S0.tg = clamp(S0.tg + e.deltaX, 0, maxScroll()); S0.vel = 0; wake(); } };
  root.addEventListener('pointerdown', onDown, sig); root.addEventListener('pointermove', onMove, sig); root.addEventListener('pointerup', onUp, sig); root.addEventListener('pointercancel', onUp, sig);
  root.addEventListener('click', onClick, sig); root.addEventListener('keydown', onKey, sig); root.addEventListener('focusin', onFocus, sig); root.addEventListener('wheel', onWheel, { passive: true, signal: ac.signal });
  root.addEventListener('dragstart', (e) => e.preventDefault(), sig);

  const flat = () => {
    root.dataset.gl = '0'; list.replaceChildren(); const rows = parseEvents(o.events);
    rows.forEach((e, i) => { const li = document.createElement('li'), sr = document.createElement('span'), a = document.createElement('a'), tm = document.createElement(e.dt ? 'time' : 'span'); li.className = 'mt-admit-one__item'; li.style.setProperty('--card', `rgb(${(rgbOf((CARDS[o.card] || CARDS.Fairground)[i % 3], [239, 123, 90]))})`); if (e.dt) tm.setAttribute('datetime', e.dt); tm.textContent = e.day; sr.className = 'mt-admit-one__sr'; sr.append(tm, ` ${[e.mon, e.title, e.place, e.time].filter(Boolean).join(' · ')}`); a.className = 'mt-admit-one__link'; a.href = e.href; a.textContent = eventName(e); li.append(sr, a); list.append(li); });
  };
  const setup = (what) => {
    if (!layout()) return; S0.tg = clamp(S0.tg, 0, maxScroll()); S0.x = S0.tg; F.feed = 0; F.feedV = 0;
    rebake(what || { wall: true, stat: true, sprites: 'all' }); wake();
  };
  const fonts = () => { const f = document.fonts; if (!f) return Promise.resolve(); const face = FACES[o.face] || FACES.Anybody; return Promise.race([Promise.all([f.load(`${face.w} 40px "${o.face}"`, '0123456789'), f.load('800 20px "Chivo Mono"', 'MAR 19:30'), f.load('600 20px "Chivo Mono"', 'Hall')]).catch(() => null), new Promise((r) => setTimeout(r, 1600))]); };
  const begin = () => { evs = parseEvents(o.events); buildList(); if (!initGL()) { flat(); return; } root.dataset.gl = '1'; readColours(); fonts().then(() => { fontsDone = true; if (!dead) setup(); }); };
  begin();
  const ro = new ResizeObserver(() => { if (!gl) return; if (!g) { if (fontsDone) setup(); return; } const b = boxOf(root); if (Math.abs(b.w - W) < 1 && Math.abs(b.h - H) < 1) return; clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { if (!dead) { const oldDone = enter.done; setup(); enter.done = oldDone; } }, 140); });
  ro.observe(root);
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) wake(); });
  io.observe(root);
  const onFonts = () => { if (gl && g) { rebake({ sprites: 'events' }); } };
  document.fonts?.addEventListener?.('loadingdone', onFonts, sig);
  const onLost = (e) => e.preventDefault();
  canvas.addEventListener('webglcontextlost', onLost, sig);

  return {
    update(next) {
      const prev = o; o = { ...o, ...next }; if (!gl) { flat(); return; }
      const oldCards = cards.join(), oldGround = ground.join(); readColours(); const what = {};
      if (ground.join() !== oldGround) what.wall = true;
      if (o.events !== prev.events) { evs = parseEvents(o.events); buildList(); S0.tg = clamp(S0.tg, 0, maxScroll()); what.sprites = 'events'; }
      if (cards.join() !== oldCards) { what.stat = true; what.sprites = 'all'; }
      if (o.face !== prev.face) fonts().then(() => { if (!dead) rebake({ sprites: 'events' }); });
      if (o.roll !== prev.roll || o.sag !== prev.sag) { const oldTh = g.Th, keep = S0.tg; if (layout()) { what.stat = true; if (g.Th !== oldTh) what.sprites = 'all'; S0.tg = keep; } }
      if (o.yours !== prev.yours) for (const t of T) label(t);
      if (Object.keys(what).length) rebake(what); wake();
    },
    replay() { if (!g || !ready) return; enter.done = false; t0m = performance.now() - 800; for (const t of [...T]) if (t.gone) putBack(t); S0.tg = 0; S0.x = 0; startEnter(); },
    destroy() {
      dead = true; ac.abort(); ro.disconnect(); io.disconnect(); cancelAnimationFrame(raf); cancelAnimationFrame(bakeRaf); clearTimeout(resizeTimer); queue = [];
      if (gl) { const lose = gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); }
      list.replaceChildren(); status.textContent = ''; root.dataset.gl = '1'; canvas.replaceWith(oldCanvas); gl = null;
    },
  };
}
