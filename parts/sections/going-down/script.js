// Going down. One number, how deep we are (0 to 5, one step for every stop on the line), moves a world that is cut and painted by hand: water in flat layers,
// the light of the surface as a few big pale shapes, the rays as dry brush strokes. The red line hangs from the top and passes in front of and behind the strokes
// of the headlines. Every 150 ms the cut edges move by a pixel or two, the way paper moves under a hand.
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t), sst = (a, b, x) => ease(clamp((x - a) / (b - a), 0, 1));
const rng = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hh = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const STEP = .62, LH = .9;

// ---- colour: layers are made in OKLCH from the one water colour ----
const lin = (v) => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), gam = (v) => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
function toLch(c) { const [r, g, b] = c.map((v) => lin(v / 255)), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b), A = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, B = .0259040371 * l + .7827717662 * m - .808675766 * s; return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)]; }
function lchRgb(L, C, h) { const a = C * Math.cos(h), b = C * Math.sin(h), l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s].map((v) => Math.round(clamp(gam(clamp(v, 0, 1)), 0, 1) * 255)); }
const css = (c, a = 1) => (a < 1 ? `rgba(${c[0]},${c[1]},${c[2]},${a})` : `rgb(${c[0]},${c[1]},${c[2]})`);
const lum = (c) => { const [r, g, b] = c.map((v) => lin(v / 255)); return .2126 * r + .7152 * g + .0722 * b; }, ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const tint = (c, dL, k = 1, dh = 0) => { const [L, C, h] = toLch(c); return lchRgb(clamp(L + dL, .02, .97), C * k, h + dh); }, blend = (a, b, t) => a.map((v, i) => Math.round(mix(v, b[i], t)));

// ---- the world. x in fractions of the width, y in heights of the part counted from the surface (one stop moves the world by STEP) ----
const WINDOWS = [ // the light of the surface: three pale shapes, cut by hand
  [[.36, -.1], [1.05, -.1], [1.05, .33], [.95, .3], [.87, .36], [.75, .27], [.64, .31], [.55, .2], [.43, .16]],
  [[-.05, .4], [.13, .355], [.28, .39], [.235, .445], [.1, .465], [-.05, .5]],
  [[.7, .62], [.82, .58], [.9, .62], [.88, .69], [.78, .665], [.7, .69]],
];
const RAYS = [ // dry brush: x, y of the top, dx = sideways run per unit of descent, len, widths (fractions of the width) at top and end, number of strokes
  { x: .93, y: .3, dx: -.2, len: 2.0, w0: .05, w1: .17, n: 4 }, { x: .74, y: .24, dx: -.34, len: 2.2, w0: .04, w1: .14, n: 3 }, { x: .58, y: .2, dx: -.5, len: 1.7, w0: .03, w1: .12, n: 3 },
];
const CUTS = [{ at: 1.03, tilt: .05, amp: .022, seed: 11 }, { at: 2.13, tilt: -.07, amp: .028, seed: 12 }, { at: 2.9, tilt: .05, amp: .022, seed: 13 }], SAND = { at: 4.0, tilt: -.03, amp: .012, seed: 14 };
const ROT = [-.11, .07, -.24, .04, .16, -.07, .2, -.14, .1, -.18], LOW = [.05, .11, .02, .13, .04, .09, .03, .1, .06, .12];
// where the headline, the words and the figures of every stop stand (fractions of width and height), wide and narrow
const WIDE = [
  { h: { x: .04, y: .06, w: .92, hh: .3, n: 2, at: .58 }, b: { x: .05, y: .58, w: .34 } },
  { h: { x: .47, y: .13, w: .5, hh: .22, n: 2, at: .3 }, b: { x: .05, y: .36, w: .32 } },
  { h: { x: .06, y: .1, w: 1.04, hh: .42, n: 1, at: .44, crop: .965 }, b: { x: .67, y: .62, w: .3 } },
  { h: { x: .05, y: .05, w: .6, hh: .3, n: 2, at: .62 }, b: { x: .62, y: .42, w: .32 } },
  { h: { x: .09, y: .12, w: .3, hh: .1, n: 1, at: .55 }, b: { x: .56, y: .2, w: .34 } },
  { h: { x: .38, y: .06, w: .58, hh: .26, n: 1, at: .55 }, b: { x: .04, y: .5, w: .3 } },
], NARROW = [
  { h: { x: .06, y: .05, w: .88, hh: .27, n: 3, at: .55 }, b: { x: .06, y: .62, w: .88 } }, { h: { x: .06, y: .07, w: .88, hh: .2, n: 3, at: .42 }, b: { x: .06, y: .62, w: .88 } },
  { h: { x: .06, y: .08, w: .88, hh: .3, n: 2, at: .5 }, b: { x: .06, y: .62, w: .88 } }, { h: { x: .06, y: .05, w: .88, hh: .25, n: 3, at: .5 }, b: { x: .06, y: .62, w: .88 } },
  { h: { x: .06, y: .08, w: .88, hh: .12, n: 2, at: .5 }, b: { x: .06, y: .62, w: .88 } }, { h: { x: .06, y: .06, w: .88, hh: .22, n: 2, at: .5 }, b: { x: .06, y: .62, w: .88 } },
];

/** A shape cut with scissors: straight edges that are not quite straight, the corners kept. */
function cutPoly(pts, seed, amp = .006) {
  const r = rng(seed), out = [];
  pts.forEach((a, i) => { const b = pts[(i + 1) % pts.length], len = Math.hypot((b[0] - a[0]) * 1.8, b[1] - a[1]), n = Math.max(1, Math.round(len / .2)); out.push(a); for (let k = 1; k < n; k++) { const t = k / n, nx = -(b[1] - a[1]), ny = (b[0] - a[0]) * 1.8, l = Math.hypot(nx, ny) || 1, d = (r() - .5) * 2 * amp; out.push([a[0] + (b[0] - a[0]) * t + nx / l * d / 1.8, a[1] + (b[1] - a[1]) * t + ny / l * d]); } });
  let area = 0; out.forEach((p, i) => { const b = out[(i + 1) % out.length]; area += p[0] * 1.8 * b[1] - b[0] * 1.8 * p[1]; });
  return area < 0 ? out.reverse() : out;
}
const cutLine = (at, tilt, amp, seed) => { const r = rng(seed); return Array.from({ length: 10 }, (_, k) => { const x = -.06 + 1.12 * k / 9; return [x, at + tilt * (x - .5) + (r() - .5) * 2 * amp]; }); };

const G = (() => {
  const wins = WINDOWS.map((p, i) => { const pts = cutPoly(p, 100 + i), r = rng(150 + i), ys = pts.map((q) => q[1]), xs = pts.map((q) => q[0]), y0 = Math.min(...ys), y1 = Math.max(...ys), x0 = Math.min(...xs), x1 = Math.max(...xs); return { pts, marks: Array.from({ length: 8 }, () => { const a = x0 + r() * (x1 - x0) * .6; return { x0: a, x1: a + (.25 + r() * .5) * (x1 - x0), y: y0 + r() * (y1 - y0), th: .012 + r() * .02, lite: r() > .45 }; }) }; });
  const rays = RAYS.map((r, i) => { const q = rng(200 + i); return { ...r, st: Array.from({ length: r.n }, (_, k) => ({ s: (k + .5) / r.n - .5, lk: .4 + .6 * q(), tone: q(), a: q(), b: q() })) }; });
  const cuts = CUTS.map((c) => cutLine(c.at, c.tilt, c.amp, c.seed)), sand = cutLine(SAND.at, SAND.tilt, SAND.amp, SAND.seed);
  const marks = [0, 1, 2, 3].map((j) => { const r = rng(300 + j), lo = j ? CUTS[j - 1].at : -.4, hi = j < 3 ? CUTS[j].at : 4.6; return Array.from({ length: Math.round((hi - lo) * 9) }, () => { const x0 = -.1 + r() * .85; return { x0, x1: x0 + .16 + r() * .5, y: lo + r() * (hi - lo), th: .014 + r() * .03, sl: (r() - .5) * .04, lite: r() > .5 }; }); });
  const beam = (() => { const r = rng(400); return Array.from({ length: 9 }, (_, k) => ({ s: (k + .5) / 9 - .5, lk: .5 + .5 * r(), a: r() })); })();
  return { wins, rays, cuts, sand, marks, beam };
})();
/** A stroke of the brush: long, a little fat in the middle, ragged at both ends. */
const brush = (x0, y, x1, th, sl) => { const m = (x0 + x1) / 2, ln = x1 - x0; return [[x0, y + th * .55], [x0 + ln * .06, y + th * .05], [m, y - th * .06 + sl * .5], [x1 - ln * .05, y + sl], [x1, y + sl + th * .5], [x1 - ln * .08, y + sl + th * .96], [m, y + th + sl * .5], [x0 + ln * .04, y + th * .92]]; };
const span = (pts) => [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
G.cutSpan = G.cuts.map(span); G.sandSpan = span(G.sand);

export function mount(root, options = {}) {
  let o = { wreck: '40 M', water: '#587668', cord: '#e4391b', waves: 46, ...options };
  const q = (n) => root.querySelector(`.mt-going-down__${n}`), stops = [...root.querySelectorAll('.mt-going-down__stop')], blocks = stops.map((s) => s.querySelector('.mt-going-down__block')), heads2 = stops.map((s) => s.querySelector('h2'));
  const grip = q('lead'), action = q('action'), note = q('note'), LAST = stops.length - 1, depths = stops.map((s) => +s.dataset.depth), still = matchMedia('(prefers-reduced-motion: reduce)');
  const old = q('sea'), canvas = old.cloneNode(false); old.replaceWith(canvas); const ctx = canvas.getContext('2d');
  const probe = document.createElement('i'); probe.hidden = true; root.append(probe);
  const pix = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); pix.canvas.width = pix.canvas.height = 1; const meas = document.createElement('canvas').getContext('2d');
  const rgbOf = (c) => { probe.style.color = c; pix.clearRect(0, 0, 1, 1); pix.fillStyle = getComputedStyle(probe).color; pix.fillRect(0, 0, 1, 1); return [...pix.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  let W = 0, H = 0, fine = 1, deep = 0, goal = 0, sway = 0, vs = 0, push = 0, pull = 0, hold = null, frame = 0, last = 0, t0 = 0, seen = false, dead = false, shown = '', turn = 0, turned = 0, face = '', lastStep = -1, drawn = -1;
  let P = null, heads = [], CX = [], letters = [], tall = false, rope = null;

  /** Colours of every layer, made from the water and the line. */
  function palette() {
    const w = rgbOf('var(--water)'), c = rgbOf('var(--cord)'), [L, C, h] = toLch(w);
    const band = [w, lchRgb(clamp(L * .58, .16, .45), Math.max(C * 1.6, .05), h + .05), lchRgb(clamp(L * .32, .09, .26), Math.max(C * 1.3, .042), h + .1), lchRgb(clamp(L * .17, .04, .11), Math.max(C * .7, .018), h + .14)];
    const pale = lchRgb(.95, .02, h), dark = lchRgb(.15, .028, h), win = lchRgb(clamp(L + .32, .86, .95), C * .55, h - .02), warm = [255, 232, 178], metal = lchRgb(.34, .018, h), dull = blend(c, [96, 70, 56], .78);
    const b = band.map((x, j) => ({ rgb: x, css: css(x), y: lum(x), mis: css(tint(x, -.075, 1.1, .02)), lite: css(tint(x, .05), .3), shade: css(tint(x, -.05), .3), ray: [-.015, .03, .075].map((d) => css(tint(x, d + (j ? .07 : .12), .85))) }));
    return { w, c, dull, b, pale, dark, win, winMis: css(tint(w, -.08, 1.15)), winLite: css(tint(win, .03), .5), winShade: css(tint(win, -.07, 1.2), .3), warm, metal, metalLit: css(tint(metal, .24, 1.2)), metalDark: css(tint(metal, -.08)), ink: css(dark), inkRgb: dark, paleRgb: pale, h, L, sand0: css(lchRgb(.2, .022, 1.5)), sand1: css(lchRgb(.38, .04, 1.5)), sand2: css(lchRgb(.68, .06, 1.5)), letter0: css(lchRgb(.4, .016, h)), letter1: css(lchRgb(.62, .03, 1.5)), letterEdge: css(lchRgb(.88, .05, 1.55)), shadow: 'rgba(8,8,6,.55)' };
  }
  const bandOf = (wy) => (wy < CUTS[0].at ? 0 : wy < CUTS[1].at ? 1 : wy < CUTS[2].at ? 2 : 3);
  /** The ink for words lying on a place: whichever of the two reads better. */
  const inkFor = (bg) => (ratio(P.paleRgb, bg) >= ratio(P.inkRgb, bg) ? P.paleRgb : P.inkRgb);
  const font = () => { const s = getComputedStyle(heads2[0]); return { fam: s.fontFamily, wt: s.fontWeight, up: s.textTransform === 'uppercase', ls: (parseFloat(s.letterSpacing) || 0) / 100, px: (n) => `${s.fontWeight} ${n}px ${s.fontFamily}` }; };

  /** A headline as lines and a size: as large as its box allows, in as many lines as it takes. */
  function fitHead(text, sp, f) {
    const words = (f.up ? text.toUpperCase() : text).split(/\s+/).filter(Boolean); if (!words.length) return null;
    meas.font = f.px(100); if ('letterSpacing' in meas) meas.letterSpacing = `${f.ls * 100}px`;
    const wd = words.map((w) => meas.measureText(w).width / 100), spw = meas.measureText(' ').width / 100, cap = (meas.measureText('H').actualBoundingBoxAscent / 100) || .7, m = words.length;
    const span2 = (a, b) => { let s = 0; for (let k = a; k < b; k++) s += wd[k]; return s + (b - a - 1) * spw; };
    let best = null;
    for (let n = 1; n <= Math.min(sp.n, m); n++) {
      const memo = new Map(), solve = (from, left) => { if (left === 1) return [span2(from, m), [m]]; const key = from * 9 + left; if (memo.has(key)) return memo.get(key); let bv = [Infinity, null]; for (let e = from + 1; e <= m - left + 1; e++) { const [rest, cuts] = solve(e, left - 1), v = Math.max(span2(from, e), rest); if (v < bv[0]) bv = [v, [e, ...cuts]]; } memo.set(key, bv); return bv; };
      const [maxW, cuts] = solve(0, n), ls = []; let a = 0; for (const e of cuts) { ls.push([a, e]); a = e; }
      const size = sp.crop ? (sp.crop * W) / maxW : Math.min((sp.w * W) / maxW, (sp.hh * H) / (cap + (n - 1) * LH));
      if (!best || size > best.size * 1.05) best = { n, size, maxW, ls };
    }
    const size = Math.min(best.size, H * .66), lines = best.ls.map(([a, b]) => ({ t: words.slice(a, b).join(' '), w: span2(a, b) * size })), x0 = sp.x * W, wMax = best.maxW * size, first = sp.y * H + cap * size;
    lines.forEach((l, k) => { l.y = first + k * LH * size; l.x = x0; });
    return { lines, size, cap, font: f.px(size), ls: `${f.ls * size}px`, cx: x0 + sp.at * wMax, wMax, bottom: lines[lines.length - 1].y };
  }
  /** Where the line would cross the strokes of the letters: runs of ink in one column. */
  function inkOf(h) {
    const top = Math.floor(h.lines[0].y - h.size * (h.cap + .06)), bot = Math.ceil(h.bottom + h.size * .3), hg = Math.max(1, bot - top), w = Math.ceil(W), c = document.createElement('canvas'); c.width = w; c.height = hg;
    const k = c.getContext('2d', { willReadFrequently: true }); k.font = h.font; if ('letterSpacing' in k) k.letterSpacing = h.ls; k.fillStyle = '#000'; k.translate(0, -top); for (const l of h.lines) k.fillText(l.t, l.x, l.y);
    return { d: k.getImageData(0, 0, w, hg).data, w, hg, top };
  }
  const runsAt = (img, x) => { const xs = [-2, -1, 0, 1, 2].map((d) => clamp(Math.round(x) + d, 0, img.w - 1)), runs = []; let s = -1; for (let y = 0; y <= img.hg; y++) { const on = y < img.hg && xs.every((xx) => img.d[(y * img.w + xx) * 4 + 3] > 110); if (on && s < 0) s = y; if (!on && s >= 0) { if (y - s > 2) runs.push([img.top + s, img.top + y]); s = -1; } } return runs; };
  function build() {
    const f = font(), spec = tall ? NARROW : WIDE; heads = []; CX = [];
    stops.forEach((s, i) => {
      const sp = spec[i].h, h = fitHead(heads2[i].textContent || '', sp, f); heads[i] = h; if (!h) { CX[i] = W * .55; return; }
      const img = inkOf(h); let cx = clamp(h.cx, W * .14, W * .86), runs = runsAt(img, cx), score = runs.length * 1000;
      for (let dx = -h.wMax * .07; dx <= h.wMax * .07; dx += 3) { const x = clamp(h.cx + dx, W * .14, W * .86), r = runsAt(img, x), sc = Math.min(r.length, 4) * 1000 - Math.abs(x - h.cx); if (sc > score) { score = sc; cx = x; runs = r; } }
      h.cx = cx; CX[i] = cx; h.runs = runs; h.front = runs.map((r, j) => ((j + i) % 2 ? [j ? (runs[j - 1][1] + r[0]) / 2 : r[0] - h.size * .3, j < runs.length - 1 ? (r[1] + runs[j + 1][0]) / 2 : r[1] + h.size * .3] : null)).filter(Boolean);
      const wyMid = i * STEP + ((h.lines[0].y - h.cap * h.size) + h.bottom) / 2 / H, bg = P.b[bandOf(wyMid)].rgb; h.base = inkFor(bg); h.alt = h.base === P.paleRgb ? P.inkRgb : P.paleRgb; h.swap = bandOf(wyMid) === 0 && ratio(h.alt, P.win) >= 4.5;
    });
    // the words and the figures
    stops.forEach((s, i) => {
      const b = blocks[i], sp = spec[i].b; b.style.width = `${sp.w * W}px`; let y = sp.y * H; const hg = b.offsetHeight; if (y + hg > H - 10) y = Math.max(8, H - 10 - hg);
      b.style.left = `${sp.x * W}px`; b.style.top = `${y}px`; const wy = i * STEP + (y + hg / 2) / H, bg = P.b[bandOf(wy)].rgb; s.style.setProperty('--say', css(inkFor(bg)));
    });
    // the depth marker on the sea bed
    const word = [...String(o.wreck ?? '').slice(0, 10)]; letters = []; const hf = font(); meas.font = hf.px(100); if ('letterSpacing' in meas) meas.letterSpacing = '0px';
    if (word.length) {
      const em = word.map((c) => meas.measureText(c).width / 100 + .05), wide = em.reduce((a, c) => a + c, 0) || 1, cap = (meas.measureText('H').actualBoundingBoxAscent / 100) || .7, size = Math.min((tall ? .9 : .4) * W / wide, (tall ? .12 : .18) * H / cap), centre = clamp(CX[LAST] ?? W * .6, wide * size / 2 + 10, W - wide * size / 2 - 10);
      let x = centre - wide * size / 2; word.forEach((c, i) => { letters.push({ c, x: x + em[i] * size / 2, r: ROT[i] * .8, low: LOW[i] * size * .6, size }); x += em[i] * size; });
      letters.font = (n) => hf.px(n);
    }
  }
  const nearOf = (d) => 1 - clamp((Math.abs(d) - .12) / .36, 0, 1);
  const cxAt = (d) => { const i = Math.floor(clamp(d, 0, LAST - 1e-6)), f = d - i; return mix(CX[i], CX[i + 1], ease(clamp((f - .15) / .7, 0, 1))); };
  const lyAt = (d) => (tall ? .47 : .6) - sst(3.2, 5, d) * (tall ? .03 : .08);
  const count = (d) => { const i = clamp(Math.floor(d), 0, LAST - 1), f = clamp(d - i, 0, 1); return Math.round(mix(depths[i], depths[i + 1], f)); };

  // ---- one picture ----
  function draw(now) {
    if (!W || !P) return; const fr = still.matches ? 0 : Math.floor((now - t0) / 150), amp = still.matches ? 0 : (.35 + 2 * o.waves / 100) * clamp(H / 752, .7, 1.4), drift = still.matches ? 0 : (o.waves / 100) * .005 * W, oy = -deep * STEP * H;
    const Jx = (i, s) => (hh(i * 3.17 + s, fr * 1.31 + s * .7) - .5) * 2 * amp, Jy = (i, s) => (hh(i * 5.31 + s + 17, fr * .93 + s * 1.9) - .5) * 2 * amp;
    const poly = (pts, ox, y0, s, world = true) => { const p = new Path2D(); pts.forEach(([x, y], i) => { const px = (world ? x * W : x) + ox + Jx(i, s), py = (world ? y * H : y) + y0 + Jy(i, s); i ? p.lineTo(px, py) : p.moveTo(px, py); }); p.closePath(); return p; };
    const quad = (pts, s) => poly(pts, 0, 0, s, false);
    ctx.setTransform(fine, 0, 0, fine, 0, 0); ctx.clearRect(0, 0, W, H); ctx.lineJoin = 'miter'; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
    // positions of the line, the weight and the lamp
    const lead = { x: cxAt(deep) + sway * .02 * H, y: (lyAt(deep) + pull) * H }, cordTop = lead.y - .1 * H, lit = sst(3, 4, deep), mis = .007 * H;
    // rays as polygons of strokes
    const rayPaths = []; const lightPath = new Path2D();
    G.rays.forEach((r, ri) => r.st.forEach((st, k) => {
      const c0x = r.x * W, c0y = r.y * H + oy, c1x = c0x + r.dx * r.len * H, c1y = c0y + r.len * H, at = (t) => [mix(c0x, c1x, t), mix(c0y, c1y, t)], wd = (t) => mix(r.w0, r.w1, t) * W, f = st.lk;
      if (c1y < -20 || c0y > H + 20) return; const P2 = (t, side) => { const [x, y] = at(t); return [x + (st.s + side * .56 / r.n) * wd(t), y]; };
      const pts = [P2(0, -1), P2(f * .5, -1), P2(f * .93, -1), P2(f, -.55), P2(f - .05 - st.a * .05, 0), P2(f, .55), P2(f * .93, 1), P2(f * .5, 1), P2(0, 1)], p = quad(pts, 40 + ri * 20 + k); rayPaths.push({ p, tone: st.tone < .33 ? 0 : st.tone < .66 ? 1 : 2 }); lightPath.addPath(p);
    }));
    // layers of water
    let pathA = null;
    for (let j = 0; j < 4; j++) {
      const topPts = j ? G.cuts[j - 1] : [[-.06, -.7], [1.06, -.7]], botPts = j < 3 ? G.cuts[j] : [[-.06, 6], [1.06, 6]];
      if (j < 3 && G.cutSpan[j][1] * H + oy < -30) continue; if (j && G.cutSpan[j - 1][0] * H + oy > H + 30) continue;
      const ring = [...topPts, ...[...botPts].reverse()], B = P.b[j];
      if (j) { ctx.fillStyle = B.mis; ctx.fill(poly(ring, -mis, oy - mis * 1.2, j * 7 + 3)); }
      const path = poly(ring, 0, oy, j * 7); ctx.fillStyle = B.css; ctx.fill(path); if (!j) pathA = path;
      ctx.save(); ctx.clip(path);
      for (const m of G.marks[j]) { const y = m.y * H + oy; if (y < -40 || y > H + 40) continue; ctx.fillStyle = m.lite ? B.lite : B.shade; ctx.fill(quad(brush(m.x0 * W, y, m.x1 * W, m.th * H, m.sl * H), 0)); }
      if (j < 3) for (const r of rayPaths) { ctx.fillStyle = B.ray[r.tone]; ctx.fill(r.p); }
      ctx.restore();
    }
    // the light of the surface
    const winPaths = G.wins.map((w, k) => { const ox = (hh(k * 9.1, fr) - .5) * 2 * drift; return { w, ox, path: poly(w.pts, ox, oy, 60 + k) }; });
    winPaths.forEach(({ w, ox, path }, k) => {
      if (w.pts[0][1] * H + oy > H * 3 || Math.max(...w.pts.map((p) => p[1])) * H + oy < -30) return;
      ctx.fillStyle = P.winMis; ctx.fill(poly(w.pts, ox + mis * 1.1, oy + mis * 1.4, 60 + k)); ctx.fillStyle = css(P.win); ctx.fill(path); lightPath.addPath(path);
      ctx.save(); ctx.clip(path); for (const m of w.marks) { const y = m.y * H + oy; ctx.fillStyle = m.lite ? P.winLite : P.winShade; ctx.fill(quad(brush(m.x0 * W + ox, y, m.x1 * W + ox, m.th * H, 3), 0)); } ctx.restore();
    });
    // the lamp's rays, brushed like the sun's; the sea bed and the marker in the sand, lit in three flat steps round the lamp
    const lampX = lead.x, lampY = lead.y + .145 * H, beamEnd = H * 1.1, BR = .7, sandOn = G.sandSpan[0] * H + oy < H + 20, sandY = SAND.at * H + oy;
    if (lit > .01) G.beam.forEach((st, k) => { const len = (beamEnd - lampY) * st.lk, ex = lampX + st.s * 2 * BR * len, ey = lampY + len, w = .045 * H * (.6 + .6 * st.a), mx = mix(lampX, ex, .5), my = mix(lampY, ey, .5); ctx.fillStyle = css(P.warm, (.5 - Math.abs(st.s) * .7) * (.55 + .45 * st.a) * lit); ctx.fill(quad([[lampX - .004 * H, lampY], [mx - w * .5, my], [ex - w, ey - len * .04 * st.a], [ex - w * .2, ey + .01 * H], [ex + w, ey - len * .06], [mx + w * .5, my], [lampX + .004 * H, lampY]], 120 + k)); });
    if (sandOn) {
      const pool = (rx, ry, s) => poly(Array.from({ length: 12 }, (_, k) => { const a = k / 12 * Math.PI * 2; return [lampX + Math.cos(a) * rx * (.93 + .07 * Math.sin(k * 2.7 + s)), lampY + .14 * H + Math.sin(a) * ry * (.93 + .07 * Math.cos(k * 1.9 + s))]; }), 0, 0, 80 + s, false);
      const l1 = pool(.2 * H * lit, .2 * H * lit, 1), l2 = pool(.44 * H * lit, .42 * H * lit, 2), sandPath = poly([...G.sand, [1.06, 6], [-.06, 6]], 0, oy, 90), base = sandY;
      const paint = (col, dx = 0, dy = 0) => { for (const l of letters) { ctx.save(); ctx.translate(l.x + dx, base + l.low + dy); ctx.rotate(l.r); ctx.font = letters.font(l.size); ctx.textAlign = 'center'; ctx.fillStyle = col; ctx.fillText(l.c, 0, 0); ctx.restore(); } };
      paint(P.letter0); if (lit > .01) { ctx.save(); ctx.clip(l2); paint(P.letter1); ctx.restore(); ctx.save(); ctx.clip(l1); paint(P.letterEdge); ctx.restore(); }
      ctx.fillStyle = P.sand0; ctx.fill(sandPath); ctx.save(); ctx.clip(sandPath);
      if (lit > .01) { ctx.save(); ctx.clip(l2); ctx.fillStyle = P.sand1; ctx.fillRect(0, 0, W, H * 2); ctx.restore(); ctx.save(); ctx.clip(l1); ctx.fillStyle = P.sand2; ctx.fillRect(0, 0, W, H * 2); ctx.restore(); }
      if (lit > .01) { ctx.save(); ctx.clip(l2); for (const l of letters) { ctx.save(); const away = (l.x - lampX) / (.3 * H); ctx.transform(1, 0, -clamp(away, -1.3, 1.3) * .8, -.28, l.x, base + l.low * .5); ctx.rotate(l.r); ctx.font = letters.font(l.size); ctx.textAlign = 'center'; ctx.fillStyle = P.shadow; ctx.fillText(l.c, 0, 0); ctx.restore(); } ctx.restore(); }
      ctx.restore();
    }
    // headlines behind the line
    const heads_ = (front) => stops.forEach((s, i) => {
      const h = heads[i], near = nearOf(i - deep); if (!h || near <= 0) return; const hy = (i - deep) * STEP * H;
      ctx.save(); if (front) { if (!h.front.length) { ctx.restore(); return; } const c = new Path2D(); for (const [a, b] of h.front) c.rect(0, a + hy, W, b - a); ctx.clip(c); }
      ctx.globalAlpha = near; ctx.font = h.font; if ('letterSpacing' in ctx) ctx.letterSpacing = h.ls; ctx.textBaseline = 'alphabetic';
      const all = () => { for (const l of h.lines) ctx.fillText(l.t, l.x, l.y + hy); };
      ctx.fillStyle = css(h.base); all(); if (h.swap && pathA) for (const dx of [0, -3, 3, -6, 6]) { ctx.save(); ctx.clip(pathA); ctx.translate(dx, 0); ctx.clip(lightPath); ctx.translate(-dx, 0); ctx.fillStyle = css(h.alt); all(); ctx.restore(); } /* the brush gaps close up, so no hairline slivers show in the letters */
      ctx.restore();
    });
    heads_(false);
    // the line and its tags
    const tone = sst(1.2, 3.6, deep), cordRgb = blend(P.c, P.dull, tone * .82), rad = Math.max(2.2, H * .0048), cordAt = (y) => { const t = clamp(y / cordTop, 0, 1); return lead.x - sway * .02 * H * (1 - t) + sway * .012 * H * Math.sin(Math.PI * t) * (1 - .3 * t) + .7 * Math.sin(y * .05 + 1.3); };
    if (!rope) { const t = document.createElement('canvas'); t.width = Math.round(8 * 2); t.height = Math.round(10 * 2); const k = t.getContext('2d'); k.strokeStyle = 'rgba(0,0,0,.34)'; k.lineWidth = 2.6; k.beginPath(); k.moveTo(-2, 22); k.lineTo(18, 2); k.moveTo(-2, 12); k.lineTo(8, 2); k.moveTo(8, 22); k.lineTo(18, 12); k.stroke(); k.strokeStyle = 'rgba(255,255,255,.14)'; k.lineWidth = 1.2; k.beginPath(); k.moveTo(-2, 25); k.lineTo(20, 3); k.stroke(); rope = t; }
    const ropeFill = ctx.createPattern(rope, 'repeat'); ropeFill.setTransform(new DOMMatrix().scale(.5));
    ctx.save(); ctx.beginPath(); for (let k = 0; k <= 28; k++) { const y = -6 + (cordTop + 6) * k / 28; k ? ctx.lineTo(cordAt(y), y) : ctx.moveTo(cordAt(y), y); } ctx.lineCap = 'butt'; ctx.lineJoin = 'round'; ctx.lineWidth = rad * 2;
    const lg = ctx.createLinearGradient(0, cordTop - .22 * H, 0, cordTop); lg.addColorStop(0, css(cordRgb)); lg.addColorStop(1, css(blend(cordRgb, P.c, lit))); ctx.strokeStyle = lg; ctx.stroke(); ctx.strokeStyle = ropeFill; ctx.stroke(); ctx.restore();
    const tagFont = `800 ${Math.max(12, H * .03)}px ${font().fam}`;
    stops.forEach((s, i) => {
      const ty = cordTop - .058 * H - (deep - i) * STEP * H; if (ty < .03 * H || ty > cordTop - .03 * H) return; if (i === LAST && nearOf(i - deep) > 0) return; const x = cordAt(ty) + rad * .6, hgt = .022 * H, wd = .058 * H + String(depths[i]).length * .01 * H;
      ctx.fillStyle = css(cordRgb); ctx.beginPath(); ctx.moveTo(x, ty - hgt); ctx.lineTo(x + wd, ty - hgt); ctx.lineTo(x + wd + hgt * .7, ty); ctx.lineTo(x + wd, ty + hgt); ctx.lineTo(x, ty + hgt); ctx.closePath(); ctx.fill();
      ctx.fillStyle = css(ratio(cordRgb, P.inkRgb) >= ratio(cordRgb, P.paleRgb) ? P.inkRgb : P.paleRgb); ctx.font = tagFont; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'; ctx.fillText(String(depths[i]), x + .015 * H, ty + .001 * H);
    });
    heads_(true);
    // the weight
    { const x = lead.x, y = lead.y, u = H, top = y - .1 * u, bot = y + .125 * u, wm = .043 * u;
      ctx.save(); ctx.beginPath(); ctx.moveTo(x, top); ctx.bezierCurveTo(x + .012 * u, top + .03 * u, x + wm, y - .01 * u, x + wm, y + .055 * u); ctx.bezierCurveTo(x + wm, y + .1 * u, x + .02 * u, bot, x, bot); ctx.bezierCurveTo(x - .02 * u, bot, x - wm, y + .1 * u, x - wm, y + .055 * u); ctx.bezierCurveTo(x - wm, y - .01 * u, x - .012 * u, top + .03 * u, x, top); ctx.closePath();
      ctx.fillStyle = P.metalDark; ctx.fill(); ctx.clip(); ctx.fillStyle = P.metal ? css(P.metal) : '#444'; ctx.fillRect(x - wm - 2, top - 2, wm * 2 + 4, bot - top + 4);
      ctx.fillStyle = P.metalLit; ctx.beginPath(); ctx.moveTo(x - wm - 2, top); ctx.lineTo(x - .006 * u, top); ctx.lineTo(x - .015 * u, bot + 2); ctx.lineTo(x - wm - 2, bot + 2); ctx.fill();
      ctx.fillStyle = P.metalDark; ctx.beginPath(); ctx.moveTo(x + .02 * u, top); ctx.lineTo(x + wm + 2, top); ctx.lineTo(x + wm + 2, bot + 2); ctx.lineTo(x + .012 * u, bot + 2); ctx.fill();
      ctx.fillStyle = css(cordRgb); ctx.fillRect(x - wm - 2, y + .014 * u, wm * 2 + 4, .017 * u); ctx.restore();
      ctx.strokeStyle = P.metalLit; ctx.lineWidth = .0042 * u; ctx.beginPath(); ctx.arc(x, top - .003 * u, .0095 * u, 0, Math.PI * 2); ctx.stroke();
      if (lit > .01) { ctx.fillStyle = css(P.warm, lit); ctx.beginPath(); ctx.ellipse(x, bot + .012 * u, .016 * u, .013 * u, 0, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = css([255, 248, 226], lit); ctx.beginPath(); ctx.ellipse(x - .004 * u, bot + .009 * u, .006 * u, .005 * u, 0, 0, Math.PI * 2); ctx.fill(); } }
    // the words move with the world
    stops.forEach((s, i) => { const d = i - deep, near = nearOf(d); s.toggleAttribute('data-on', near > 0); if (near > 0) { s.style.setProperty('--near', near.toFixed(3)); s.style.setProperty('--off', `${(d * STEP * H).toFixed(1)}px`); } });
    const nearLast = nearOf(LAST - deep); if (nearLast > 0) { const ty = cordTop - .058 * H, bh = action.offsetHeight || 46; action.style.left = `${cordAt(ty) + rad * .6 - 1}px`; action.style.top = `${ty - bh / 2}px`; }
    grip.style.setProperty('--x', `${lead.x.toFixed(1)}px`); grip.style.setProperty('--y', `${(lead.y + .0125 * H).toFixed(1)}px`);
    const i = clamp(Math.round(deep), 0, LAST), text = `${count(deep)} metres`; if (text !== shown) { shown = text; grip.setAttribute('aria-valuenow', i); grip.setAttribute('aria-valuetext', text); }
    const nb = P.b[bandOf(deep * STEP + .9)].rgb; note.style.setProperty('--note', css(inkFor(nb)));
  }
  function tick(now) {
    frame = 0; const dt = Math.min(.05, Math.max(0, now - last) / 1000 || .016); last = now; let moved = false;
    if (still.matches) { moved = deep !== goal || sway !== 0; deep = goal; sway = pull = 0; } else { const was = deep, far = goal - deep; deep += clamp(far * (1 - Math.exp(-dt * 3.4)), -dt * 1.9, dt * 1.9); if (Math.abs(goal - deep) < .0008) deep = goal; const speed = (deep - was) / dt; vs += ((push - speed * .25) * 26 - sway * 30 - vs * 3.2) * dt; sway += vs * dt; pull += ((hold ? hold.pull : 0) - pull) * (1 - Math.exp(-dt * (hold ? 24 : 7))); moved = deep !== was || Math.abs(vs) > .002 || Math.abs(sway) > .002 || Math.abs(pull) > .0005; }
    const step = still.matches ? 0 : Math.floor((now - t0) / 150); if (moved || step !== drawn) { drawn = step; draw(now); }
    if (!still.matches || deep !== goal) run();
  }
  const run = () => { if (!frame && seen && !dead) { if (performance.now() - last > 80) last = performance.now(); frame = requestAnimationFrame(tick); } };
  const go = (d) => { goal = clamp(d, 0, LAST); run(); };
  function lay() {
    const s = getComputedStyle(root), w = parseFloat(s.width) || root.offsetWidth, h = parseFloat(s.height) || root.offsetHeight; if (!w || !h || dead) return;
    W = w; H = h; tall = W < H * 1.05; fine = clamp(Math.min(devicePixelRatio || 1, Math.sqrt(3.4e6 / (W * H))), .75, 2);
    const cw = Math.round(W * fine), ch = Math.round(H * fine); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    root.style.setProperty('--water-set', o.water); root.style.setProperty('--cord-set', o.cord); P = palette(); root.style.setProperty('--on-cord', lum(P.c) > .2 ? '#120804' : '#fff3ec'); build(); drawn = -1; draw(performance.now()); run();
  }

  // ---- the weight in your hand, keys, wheel and the page's scroll ----
  const down = (e) => { if (e.button) return; const r = root.getBoundingClientRect(); hold = { id: e.pointerId, y: e.clientY, from: deep, h: r.height, pull: 0 }; grip.setPointerCapture(e.pointerId); };
  const move = (e) => { if (!hold || e.pointerId !== hold.id) return; const d = (e.clientY - hold.y) / hold.h; hold.pull = .05 * Math.tanh(d * 2.6); go(hold.from + d * 3.1); };
  const up = (e) => { if (!hold || e.pointerId !== hold.id) return; const d = goal - hold.from; hold = null; if (grip.hasPointerCapture(e.pointerId)) grip.releasePointerCapture(e.pointerId); go(Math.abs(d) < .03 ? Math.min(LAST, Math.round(deep) + 1) : Math.abs(d) > .18 && Math.abs(d) < .5 ? Math.round(deep - d + Math.sign(d)) : Math.round(goal)); };
  const over = (e) => { if (still.matches || (e.pointerType === 'touch' && !e.buttons)) return; const r = root.getBoundingClientRect(); push = ((e.clientX - r.left) / r.width - .5) * 1.1; }, leave = () => { push = 0; };
  const key = (e) => { const d = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key]; if (d) go(Math.round(goal) + d); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(LAST); else return; e.preventDefault(); };
  const pages = () => { const p = document.scrollingElement; return !!p && p.scrollHeight > p.clientHeight + 2; };
  const wheel = (e) => { if (pages() || e.ctrlKey) return; const t = performance.now(); if (t - turned > 220) turn = 0; turned = t; turn += e.deltaY; if (Math.abs(turn) > 60 && Math.abs(goal - deep) < .5) { go(Math.round(goal) + Math.sign(turn)); turn = 0; } };
  const rest = (x) => { const i = Math.floor(x), f = x - i; return i + ease(clamp((f - .22) / .56, 0, 1)); }; // the page's scroll stays a while at every stop
  const scrolled = () => { if (hold || !W || !pages()) return; const p = document.scrollingElement, r = root.getBoundingClientRect(), y = p.scrollTop, left = p.scrollHeight - p.clientHeight - y, from = Math.min(innerHeight - r.height * .7, r.top + y), to = Math.min(from - 240, Math.max(-r.height * .45, r.top - left)); go(rest(clamp((from - r.top) / (from - to), 0, 1) * LAST)); };
  const air = () => { go(0); grip.focus({ preventScroll: true }); }, gone = (e) => e.preventDefault();
  grip.addEventListener('pointerdown', down); grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up); grip.addEventListener('keydown', key); root.addEventListener('pointermove', over); root.addEventListener('pointerleave', leave); root.addEventListener('wheel', wheel, { passive: true }); addEventListener('scroll', scrolled, { passive: true }); action.addEventListener('click', air);
  t0 = performance.now(); const size = new ResizeObserver(lay); size.observe(root); const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); eye.observe(root);
  const load = () => { const s = getComputedStyle(heads2[0]), f = `${s.fontWeight} 60px ${s.fontFamily}`; if (f === face) return; face = f; if (!document.fonts.check(f)) document.fonts.load(f).then(() => { if (!dead) lay(); }, () => {}); }; load(); lay();

  return {
    update(next) { const was = o; o = { ...o, ...next }; load(); lay(); if ((next.wreck !== undefined && next.wreck !== was.wreck) || (next.action !== undefined && was.action !== undefined && next.action !== was.action)) go(LAST); },
    destroy() {
      dead = true; cancelAnimationFrame(frame); size.disconnect(); eye.disconnect(); probe.remove(); grip.removeEventListener('pointerdown', down); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); grip.removeEventListener('keydown', key); root.removeEventListener('pointermove', over); root.removeEventListener('pointerleave', leave); root.removeEventListener('wheel', wheel); removeEventListener('scroll', scrolled); action.removeEventListener('click', air);
      stops.forEach((s, i) => { s.toggleAttribute('data-on', !i); for (const k of ['--near', '--off', '--say']) s.style.removeProperty(k); if (!s.getAttribute('style')) s.removeAttribute('style'); }); blocks.forEach((b) => b.removeAttribute('style')); action.removeAttribute('style'); note.removeAttribute('style'); for (const k of ['--x', '--y']) grip.style.removeProperty(k); if (!grip.getAttribute('style')) grip.removeAttribute('style'); grip.setAttribute('aria-valuenow', '0'); grip.setAttribute('aria-valuetext', '0 metres'); for (const k of ['--water-set', '--cord-set', '--on-cord']) root.style.removeProperty(k); if (!root.getAttribute('style')) root.removeAttribute('style'); canvas.removeAttribute('width'); canvas.removeAttribute('height');
    },
  };
}
