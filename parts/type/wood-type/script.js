/** How much the block around it is being stretched right now (1 at rest). Measured widths of words are divided by it. */
const stretchOf = (el) => el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, t) => a + (b - a) * t;
const NS = 'http://www.w3.org/2000/svg';
const STRETCH = ['ultra-condensed', 'condensed', 'normal', 'expanded', 'extra-expanded'];
const PERCENT = { 'ultra-condensed': 50, 'extra-condensed': 62.5, condensed: 75, 'semi-condensed': 87.5, normal: 100, 'semi-expanded': 112.5, expanded: 125, 'extra-expanded': 150, 'ultra-expanded': 200 };
/** Safari cannot set the width of letters on a canvas. There the typeface itself is held at that width while `work` measures or draws; nothing is painted in between, so the page never shows it. */
function atWidth(ctx, family, stretch, work) {
  if ('fontStretch' in CanvasRenderingContext2D.prototype || !document.fonts) return work();
  const bare = (s) => s.split(',')[0].replace(/["']/g, '').trim(), held = [...document.fonts].filter((f) => bare(f.family) === bare(family) && f.stretch.includes(' ')).map((f) => [f, f.stretch]);
  try {
    for (const [f, range] of held) { const [lo, hi] = range.split(' ').map(parseFloat); f.stretch = `${Math.min(hi, Math.max(lo, PERCENT[stretch] || 100))}%`; }
    return work();
  } finally { for (const [f, range] of held) f.stretch = range; }
}
const FACES = {
  s: { id: 's', family: '"Big Shoulders"', weight: 900 },
  g: { id: 'g', family: '"Gasoek One"', weight: 400 },
  a: { id: 'a', family: '"Anybody"', weight: 900, tune: [50, 112] },
  k: { id: 'k', family: '"Krona One"', weight: 400 },
  m: { id: 'm', family: '"Big Shoulders"', weight: 800 },
};
const ORDER = ['s', 'g', 'a', 'k'];
const MOST_WORDS = 10;
const MOST_LETTERS = 90;
const HEAD = 'Wood type \u00b7 ink \u00b7 paper';
const FOOT = 'Click for another proof';
const STAR = 'M0 -1 L.2245 -.309 L.951 -.309 L.363 .118 L.588 .809 L0 .382 L-.588 .809 L-.363 .118 L-.951 -.309 L-.2245 -.309Z';
const rng = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (s) => { let h = 7; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0; return h; };

const pen = document.createElement('canvas').getContext('2d');
let memo = new Map(); const capMemo = new Map();
// Measured at 100px: advance, where the ink starts, how wide the ink is, how far it hangs below the baseline (all in em).
function raw(f, si, text) {
  const key = `${f.id}${si}|${text}`; let r = memo.get(key); if (r) return r;
  const wide = f.tune ? STRETCH[si] : 'normal';
  const m = atWidth(pen, f.family, wide, () => { pen.font = `${f.weight} 100px ${f.family}, sans-serif`; pen.fontStretch = wide; return inkOf(pen, text); });
  r = { a: m.width / 100, l: -m.actualBoundingBoxLeft / 100, w: (m.actualBoundingBoxLeft + m.actualBoundingBoxRight) / 100, d: Math.max(0, m.actualBoundingBoxDescent) / 100 };
  memo.set(key, r); return r;
}
// The heaviest letters touch when they are squeezed: the narrower they stand, the more air goes between them (in em).
const air = (f, wd) => (f.tune ? 0.06 * clamp((88 - wd) / 38, 0, 1) : 0);
function ink(f, wd, text) {
  if (!f.tune) return raw(f, 2, text);
  const k = clamp((wd - 50) / 25, 0, 3.9999); const i = Math.floor(k); const u = k - i; const A = raw(f, i, text); const B = raw(f, i + 1, text);
  const t = air(f, wd); const n = [...text].length;
  return { a: mix(A.a, B.a, u) + n * t, l: mix(A.l, B.l, u), w: mix(A.w, B.w, u) + (n - 1) * t, d: mix(A.d, B.d, u) };
}
function caps(f) {
  let c = capMemo.get(f.id); if (c) return c;
  pen.font = `${f.weight} 100px ${f.family}, sans-serif`; pen.fontStretch = 'normal'; const m = pen.measureText('H');
  const cap = m.actualBoundingBoxAscent / 100; const fa = m.fontBoundingBoxAscent / 100; const fd = m.fontBoundingBoxDescent / 100;
  c = { cap: cap || 0.7, off: fa + (1 - (fa + fd)) / 2 - cap }; capMemo.set(f.id, c); return c;
}
const gapOf = (M) => clamp(M * 0.016, 8, 26);

// Chooses where the lines break and which wood face each line gets, so that the stack fills the sheet: lines of Anybody stretch or squeeze to take up what the other faces leave.
function plan(words, W, Hav, variant) {
  const n = words.length; const noise = rng(hash(words.join(' '))); const cands = [];
  const part = (a, b) => words.slice(a, b + 1).join(' ').toUpperCase();
  // every run of words is measured in one go per width: in Safari each change of width costs a moment
  STRETCH.slice(0, 4).forEach((wide, si) => atWidth(pen, FACES.a.family, wide, () => { for (let a = 0; a < n; a++) for (let b = a; b < n; b++) raw(FACES.a, si, part(a, b)); }));
  const pats = []; for (const step of [1, 3]) for (let off = 0; off < 4; off++) pats.push({ step, off });
  const hOf = (M, f, t, wd) => (M * caps(f).cap) / ink(f, wd, t).w;
  // A comma, a Q or a J hangs below its line; the line under it must start below that, so each line is counted taller by what hangs, so the last one clears the rule under it too.
  const hang = (f, t, wd) => (f.tune ? 0.9 * ink(f, wd, t).d / caps(f).cap : 0.9 * ink(f, 100, t).d / caps(f).cap);
  for (let mask = 0; mask < (1 << (n - 1)); mask++) {
    const lines = []; let from = 0;
    for (let j = 0; j < n; j++) if (j === n - 1 || (mask >> j) & 1) { lines.push([from, j]); from = j + 1; }
    const k = lines.length; if (k > 8) continue;
    const txt = lines.map(([a, b]) => part(a, b));
    for (const pt of pats) {
      const faces = lines.map((_, i) => FACES[ORDER[(pt.off + i * pt.step) % 4]]);
      const grow = faces.map((f, i) => 1 + hang(f, txt[i], f.tune ? f.tune[1] : 100));
      let fixed = 0; let lo = 0; let hi = 0;
      faces.forEach((f, i) => { if (f.tune) { lo += hOf(W, f, txt[i], f.tune[1]) * grow[i]; hi += hOf(W, f, txt[i], f.tune[0]) * grow[i]; } else fixed += hOf(W, f, txt[i], 100) * grow[i]; });
      const unit = fixed + lo; let M = W; let resid; let lam = 0; const gap = (m) => gapOf(m) * (k - 1);
      if (Hav - gap(W) < unit) { for (let q = 0; q < 3; q++) M *= (Hav - gap(M)) / (unit * (M / W)); resid = (1 - M / W) * 1.25; }
      else if (Hav - gap(W) > fixed + hi) { lam = 1; resid = ((Hav - gap(W) - fixed - hi) / Hav) * 0.7; }
      else { lam = (Hav - gap(W) - fixed - lo) / Math.max(1, hi - lo); resid = 0; if (hi === lo) lam = 0; }
      if (Hav - gap(W) < unit) lam = 0;
      const hs = faces.map((f, i) => (f.tune ? mix(hOf(M, f, txt[i], f.tune[1]), hOf(M, f, txt[i], f.tune[0]), lam) : hOf(M, f, txt[i], 100)));
      const ratio = Math.log(Math.max(...hs) / Math.min(...hs));
      const shut = faces.some((f, i) => f.id === 'g' && hs[i] < 120) ? 0.4 : 0; // the fattest face has slits for openings: small, they close
      const score = shut + resid + 0.045 * Math.max(0, ratio - Math.log(5)) + 0.02 * Math.abs(k - 3) + 0.012 * noise();
      cands.push({ score, lines, txt, faces, M, hs, lam, k, resid, grow });
    }
  }
  // Every proof is another composition: the best few arrangements, one after the other.
  cands.sort((a, b) => a.score - b.score); const pool = [];
  for (const c of cands) { if (c.score > cands[0].score + 0.09 || pool.length >= 5) break; const sig = c.lines.map((l) => l.join('-')).join('/') + c.faces.map((f) => f.id).join(''); if (!pool.some((d) => d.sig === sig)) pool.push({ ...c, sig }); }
  const best = pool[variant % pool.length];
  // The width every Anybody line needs to reach exactly its share of the height.
  best.wd = best.faces.map((f, i) => {
    if (!f.tune) return 100; const goal = best.hs[i]; let a = f.tune[0]; let z = f.tune[1];
    for (let q = 0; q < 24; q++) { const m = (a + z) / 2; if (hOf(best.M, f, best.txt[i], m) > goal) a = m; else z = m; } return (a + z) / 2;
  });
  best.hs = best.faces.map((f, i) => (best.M * caps(f).cap) / ink(f, best.wd[i], best.txt[i]).w);
  best.step = best.hs.map((h, i) => h * (1 + hang(best.faces[i], best.txt[i], best.wd[i])));
  return best;
}

const lum = ([r, g, b]) => { const c = [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** Safari gives the whole step of a letter where its ink is asked for. There the empty margins of the first and the last letter are read once from a small drawing and taken off. */
const margins = new Map(); let eye = null;
function inkOf(pen, text) {
  const m = pen.measureText(text), L = m.actualBoundingBoxLeft, R = m.actualBoundingBoxRight, s = [...text.trim()]; if (!s.length || !(m.width > 0) || Math.abs(L + R - m.width) > 0.01) return m;
  const size = parseFloat((/([\d.]+)px/.exec(pen.font) || [])[1]) || 100, at = Math.min(size, 200), k = size / at, pad = Math.ceil(at / 3);
  const side = (ch) => {
    const step = pen.measureText(ch).width / k, key = `${pen.font}|${ch}|${step.toFixed(1)}`; let r = margins.get(key); if (r) return r;
    const w = Math.ceil(step) + 2 * pad, h = Math.ceil(at * 1.9); eye ??= document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    eye.canvas.width = w; eye.canvas.height = h; eye.font = pen.font.replace(/[\d.]+px/, `${at}px`); eye.fillText(ch, pad, at * 1.3);
    const d = eye.getImageData(0, 0, w, h).data, most = new Array(w).fill(0); for (let i = 3; i < d.length; i += 4) { const x = ((i - 3) / 4) % w; if (d[i] > most[x]) most[x] = d[i]; }
    const a = most.findIndex((v) => v > 12), b = most.findLastIndex((v) => v > 12); r = a < 0 ? [0, 0] : [(a + 1 - most[a] / 255 - pad) * k, (pad + step - b - most[b] / 255) * k];
    margins.set(key, r); return r;
  };
  return { width: m.width, actualBoundingBoxLeft: L - side(s[0])[0], actualBoundingBoxRight: R - side(s.at(-1))[1], actualBoundingBoxAscent: m.actualBoundingBoxAscent, actualBoundingBoxDescent: m.actualBoundingBoxDescent, fontBoundingBoxAscent: m.fontBoundingBoxAscent, fontBoundingBoxDescent: m.fontBoundingBoxDescent };
}

export function mount(root, options = {}) {
  let o = { wear: 50, slip: 2.4, ...options };
  const q = (s) => root.querySelector(s);
  const sheet = q('.mt-wood-type__sheet'); const forme = q('.mt-wood-type__forme'); const furn = q('.mt-wood-type__furn'); const frame = q('.mt-wood-type__frame');
  const words = q('.mt-wood-type__words'); const pull = q('.mt-wood-type__pull'); const defs = q('.mt-wood-type__defs defs');
  const near = q('.mt-wood-type__shadow--near'); const far = q('.mt-wood-type__shadow--far');
  const calm = matchMedia('(prefers-reduced-motion: reduce)'); const off = new AbortController();
  const original = words.textContent; let source = original.trim(); let gone = false; let seen = false; let pulls = 0; let anims = []; let key = ''; let lit = false; let printed = false;
  root.dataset.printed = 'no';
  const probe = document.createElement('span'); probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;white-space:nowrap;text-transform:uppercase;line-height:1;pointer-events:none;font-kerning:normal;font-variant-ligatures:none;padding:0;';
  root.append(probe);

  // Safari works these filters out without the graphics chip: there the ink gets one layer of noise less, thin rules stay plain, and the inks keep their own layers.
  const slow = 'GestureEvent' in window;
  const lighten = (f) => {
    f.querySelectorAll('feTurbulence').forEach((t) => t.setAttribute('numOctaves', '1')); const cloud = f.querySelector('.mt-wood-type__cloud'); if (!cloud) return;
    cloud.remove(); f.querySelector('.mt-wood-type__starve').remove(); f.querySelector('[result="mask"]').remove(); f.querySelector('[result="m1"]').setAttribute('result', 'mask');
  };
  // Filters: the one ink filter is copied a few times with other seeds, so no two lines share the same wear.
  const base = { ink: q('filter[id$="-ink"]'), fine: q('filter[id$="-fine"]') }; const made = []; const ids = { ink: [], fine: [] };
  [['ink', 3], ['fine', 2]].forEach(([kind, count]) => {
    for (let i = 0; i < count; i++) { const c = base[kind].cloneNode(true); c.id = `${base[kind].id}-${i + 1}`; c.querySelectorAll('feTurbulence').forEach((t) => { t.dataset.seed = t.getAttribute('seed'); t.dataset.skew = String(i * 17); }); if (slow) lighten(c); defs.append(c); made.push({ node: c, kind }); ids[kind].push(c.id); }
  });
  base.ink.id += '-base'; base.fine.id += '-base';
  function wear() {
    const w = clamp(Number(o.wear) / 100, 0, 1); const set = (n, kind, cls, fn) => n.querySelectorAll(cls).forEach((e) => fn(e, kind));
    made.forEach(({ node, kind }) => {
      const heavy = kind === 'ink';
      set(node, kind, '.mt-wood-type__shove', (e) => e.setAttribute('scale', (heavy ? 0.5 + 2.3 * w : 0.3 + 0.7 * w).toFixed(2)));
      set(node, kind, '.mt-wood-type__holes', (e) => { const t = heavy ? 0.1 + 0.19 * w : 0.07 + 0.13 * w; e.setAttribute('values', `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 15 0 0 0 ${(-15 * t).toFixed(2)}`); });
      if (heavy) {
        set(node, kind, '.mt-wood-type__round', (e) => e.setAttribute('values', `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 8 ${(-8 * (0.27 + 0.16 * w)).toFixed(2)}`));
        const d = 0.2 * w; set(node, kind, '.mt-wood-type__grain', (e) => e.setAttribute('values', `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${(2 * d).toFixed(3)} 0 0 0 ${(1 - 1.4 * d).toFixed(3)}`));
        const b = 0.22 * w; set(node, kind, '.mt-wood-type__starve', (e) => e.setAttribute('values', `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${(2 * b).toFixed(3)} 0 0 0 ${(1 - 1.5 * b).toFixed(3)}`));
      }
    });
  }
  function reseed() { made.forEach(({ node }) => node.querySelectorAll('feTurbulence').forEach((t) => t.setAttribute('seed', String(Number(t.dataset.seed) + Number(t.dataset.skew) + pulls * 29)))); }

  // The second ink is nudged lighter or darker only when it would not be seen on the stock.
  function inks() {
    const px = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgb = (css) => { px.clearRect(0, 0, 1, 1); px.fillStyle = '#000'; px.fillStyle = css; px.fillRect(0, 0, 1, 1); const d = px.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
    root.style.removeProperty('--red-fix'); root.style.removeProperty('--hot-small'); root.style.removeProperty('--ink-small'); root.style.removeProperty('--ink-fix'); const cs = getComputedStyle(root);
    const stock = rgb(cs.getPropertyValue('--stock').trim() || '#c6d1d3'); const hot = rgb(cs.getPropertyValue('--hot-raw').trim() || '#b3261e');
    const to = ratio([0, 0, 0], stock) >= ratio([255, 255, 255], stock) ? 0 : 255;
    // The same colour, moved toward black or white only as far as it takes to reach the ratio.
    const reach = (from, need) => { if (ratio(from, stock) >= need) return null; for (let t = 0.05; t <= 1.001; t += 0.05) { const c = from.map((v) => Math.round(mix(v, to, t))); if (ratio(c, stock) >= need || t > 0.99) return c; } return null; };
    const big = reach(hot, 3.8); if (big) root.style.setProperty('--red-fix', `rgb(${big.join(',')})`);
    // The small lines (head, foot) are read, not looked at: 4.5 to 1 on any stock, in both inks.
    const small = reach(hot, 4.5); if (small) root.style.setProperty('--hot-small', `rgb(${small.join(',')})`);
    const main = reach(rgb(cs.color), 4); if (main) root.style.setProperty('--ink-fix', `rgb(${main.join(',')})`);
    const body = reach(rgb(cs.color), 4.5); if (body) root.style.setProperty('--ink-small', `rgb(${body.join(',')})`);
  }

  // Building the sheet.
  let seq = 0;
  const pickInk = () => ids.ink[seq++ % ids.ink.length]; const pickFine = () => ids.fine[seq++ % ids.fine.length];
  const mk = (parent, tone) => { const m = document.createElement('span'); m.className = 'mt-wood-type__mark'; m.dataset.ink = tone; if (slow) m.style.willChange = 'opacity'; parent.append(m); return m; };
  const bar = (m, x, y, w, h) => { const e = document.createElement('span'); e.className = 'mt-wood-type__bit mt-wood-type__bit--bar'; e.style.cssText = `left:${x.toFixed(2)}px;top:${y.toFixed(2)}px;width:${w.toFixed(2)}px;height:${h.toFixed(2)}px;${slow ? '' : `filter:url(#${pickFine()})`}`; m.append(e); return e; };
  const shape = (m, build, x, y, w, h, flip) => {
    const e = document.createElement('span'); e.className = 'mt-wood-type__bit'; e.style.cssText = `left:${x.toFixed(2)}px;top:${y.toFixed(2)}px;width:${w.toFixed(2)}px;height:${h.toFixed(2)}px;filter:url(#${pickFine()});${flip ? 'transform:scaleX(-1);' : ''}`;
    const s = document.createElementNS(NS, 'svg'); build(s); e.append(s); m.append(e); return e;
  };
  const addPath = (s, d, vb) => { s.setAttribute('viewBox', vb); const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); s.append(p); };
  const star = (s) => addPath(s, STAR, '-1 -1 2 2');
  const hand = (s) => {
    s.setAttribute('viewBox', '0 0 120 56');
    const add = (tag, a) => { const e = document.createElementNS(NS, tag); Object.entries(a).forEach(([k, v]) => e.setAttribute(k, v)); s.append(e); };
    add('rect', { x: 0, y: 18, width: 5, height: 30, rx: 1 }); add('rect', { x: 7.5, y: 18, width: 7.5, height: 30, rx: 1 });
    add('path', { d: 'M18 21 Q18 14 25 14 L47 14 L47 51 L25 51 Q18 51 18 44 Z' });
    add('path', { d: 'M27 12.5 C26 4 38 -.5 50 3.5 C58 6 64 9 70 11.5 L47 12.5 Z' });
    add('rect', { x: 44, y: 14, width: 71, height: 11.5, rx: 5.75 });
    add('rect', { x: 44, y: 27, width: 27, height: 7, rx: 3.5 }); add('rect', { x: 44, y: 35.5, width: 23, height: 7, rx: 3.5 }); add('rect', { x: 44, y: 44, width: 18, height: 7, rx: 3.5 });
  };
  // A line of type, fitted: font size from the measured ink, then the real width read from the browser and the last per cent corrected.
  const PAD = 8;
  function setLine(m, text, f, wd, fs, x0, capTop, tracking, ghost) {
    const e = document.createElement('span'); e.className = `mt-wood-type__line${ghost ? ' mt-wood-type__line--ghost' : ''}${tracking ? ' mt-wood-type__line--small' : ''}`; e.textContent = text;
    const st = e.style; st.fontFamily = `${f.family}, sans-serif`; st.fontWeight = f.weight; st.fontSize = `${fs.toFixed(2)}px`; st.padding = `${PAD}px`; st.filter = `url(#${tracking || fs < 90 ? pickFine() : pickInk()})`; // the coarse ink would eat small letters
    if (f.tune) st.fontStretch = `${wd.toFixed(2)}%`; const between = tracking || air(f, wd) * fs; if (between) st.letterSpacing = `${between.toFixed(2)}px`;
    m.append(e); return { e, text, f, wd, fs, x0, capTop, tracking, between };
  }
  function settle(rec, targetW) {
    const { e, text, f, wd, fs, x0, capTop } = rec; const u = text.toUpperCase(); const ms = ink(f, wd, u); const c = caps(f);
    const ps = probe.style; ps.fontFamily = `${f.family}, sans-serif`; ps.fontWeight = f.weight; ps.fontSize = `${fs.toFixed(2)}px`; ps.fontStretch = f.tune ? `${wd.toFixed(2)}%` : 'normal'; ps.letterSpacing = rec.between ? `${rec.between.toFixed(2)}px` : 'normal';
    probe.textContent = text; const adv = probe.getBoundingClientRect().width / stretchOf(root);
    const rsb = ms.a - ms.l - ms.w; const inkW = adv - (ms.l + rsb) * fs - (rec.tracking || 0); const fix = targetW ? clamp(targetW / inkW, 0.9, 1.1) : 1;
    e.style.transform = `translate(${(x0 - fix * (PAD + ms.l * fs)).toFixed(2)}px, ${(capTop - c.off * fs - PAD).toFixed(2)}px) scaleX(${fix.toFixed(4)})`;
  }

  let hands = null;
  function layout(force) {
    const sw = sheet.clientWidth; const sh = sheet.clientHeight; if (!sw || !sh) return;
    const list = source.split(/\s+/).filter(Boolean); let left = MOST_LETTERS; const ws = [];
    for (const w of list.slice(0, MOST_WORDS)) { if (left <= 0) break; const c = [...w].slice(0, left).join(''); ws.push(c); left -= [...c].length; }
    if (!ws.length) ws.push('Type');
    const stamp = `${sw}|${sh}|${ws.join(' ')}`; if (!force && stamp === key) return; key = stamp;
    const p = clamp(Math.min(sw, sh) * 0.075, 16, 54); const Wav = sw - 2 * p; const Hall = sh - 2 * p;
    seq = 0; words.replaceChildren(); furn.replaceChildren(); frame.replaceChildren();
    forme.style.cssText = `left:${p}px;top:${p}px;width:${Wav}px;height:${Hall}px`;
    const low = Hall < 190; // a long, low block: the letters get all of the height, no rules above and below them
    const qd = clamp(Math.min(Wav / 150, Hall / 46), 1.6, 8); const rich = sw >= 300 && sh >= 380; const sc = clamp(qd * 2.2, 9, 17); const hh = clamp(sc * 2.7, 22, 46);
    const sand = 1.2 * qd + 1.9 * qd + 0.7 * qd + 0.45 * qd;
    const top = low ? 0 : (rich ? sc + 1.5 * qd : 0) + sand + 2.4 * qd; const bot = low ? 0 : 2.4 * qd + sand + (rich ? 1.5 * qd + hh : 0);
    const Hav = Math.max(40, Hall - top - bot);
    const P = plan(ws, Wav, Hav, pulls); const M = P.M; const gap = gapOf(M);
    const tall = P.step.reduce((a, b) => a + b, 0) + gap * (P.k - 1); const spare = Math.max(0, Hav - tall); const stretch = Math.min(spare, gap * (P.k - 1) * 0.7); const g2 = P.k > 1 ? gap + stretch / (P.k - 1) : gap;
    let y = top + (spare - stretch) / 2; const x0 = (Wav - M) / 2;
    // frame: black outside, red inside, the red a little off.
    const tk = Math.max(2, qd * 0.55); const i0 = p * 0.36; const rk = Math.max(1.5, qd * 0.38); const i1 = i0 + tk + Math.max(3, qd * 0.85);
    const fb = mk(frame, 'k'); const fr = mk(frame, 'r');
    [[fb, i0, tk], [fr, i1, rk]].forEach(([m, i, t]) => { bar(m, i, i, sw - 2 * i, t); bar(m, i, sh - i - t, sw - 2 * i, t); bar(m, i, i + t, t, sh - 2 * i - 2 * t); bar(m, sw - i - t, i + t, t, sh - 2 * i - 2 * t); });
    // the big lines
    const recs = [];
    P.lines.forEach(([a, b], i) => {
      const tone = P.k === 1 || (i + (pulls % 2)) % 2 === 0 ? 'k' : 'r'; const m = mk(words, tone); const f = P.faces[i]; const fs = P.hs[i] / caps(f).cap;
      recs.push([setLine(m, ws.slice(a, b + 1).join(' '), f, P.wd[i], fs, x0, y, 0, false), M]);
      if (P.k === 1) { const sh1 = clamp(P.hs[i] * 0.04, 1.5, 11); const gm = mk(furn, 'r'); recs.push([setLine(gm, ws.join(' '), f, P.wd[i], fs, x0 + sh1, y + sh1, 0, true), M]); furn.prepend(gm); }
      y += P.step[i] + g2; words.append(document.createTextNode(' '));
    });
    // rules, stars and the small lines
    const kb = mk(furn, 'k'); const rb = mk(furn, 'r'); const row = rich ? sc + 1.5 * qd : 0;
    const sandwich = (yy) => { bar(kb, 0, yy, Wav, 1.2 * qd); bar(rb, 0, yy + 1.2 * qd, Wav, 1.9 * qd); bar(kb, 0, yy + 3.1 * qd + 0.7 * qd, Wav, 0.45 * qd); };
    if (!low) { sandwich(row + (rich ? 0 : 0.4 * qd)); sandwich(Hall - bot + 2.4 * qd - (rich ? 0 : 1 * qd)); }
    let target = null;
    if (rich) {
      const cap = caps(FACES.m); const gp = sc * 0.9;
      // A small line: tracked out as far as the room allows, then smaller, never touching what stands beside it.
      const small = (text, cp, room, track) => {
        const u = text.toUpperCase(); const mt = ink(FACES.m, 100, u); let fs = cp / cap.cap; let tr = track * fs; const n = u.length - 1;
        let w = mt.w * fs + n * tr; if (w > room) { tr = Math.max(0.04 * fs, (room - mt.w * fs) / n); w = mt.w * fs + n * tr; }
        if (w > room) { const f = room / w; fs *= f; tr *= f; w = room; } return { fs, tr, w };
      };
      const sz = sc * 1.5; const hr = Math.max(1.5, qd * 0.4); const cy = sc / 2;
      const hd = small(HEAD, sc, Wav - 2 * (sz + gp) - 20, 0.22); const head = mk(furn, 'k'); recs.push([setLine(head, HEAD, FACES.m, 100, hd.fs, (Wav - hd.w) / 2, 0, hd.tr, false), hd.w]);
      const lw = (Wav - hd.w) / 2 - gp - sz - gp;
      if (lw > 12) { bar(kb, sz + gp, cy - hr / 2, lw, hr); bar(kb, Wav - sz - gp - lw, cy - hr / 2, lw, hr); }
      shape(rb, star, 0, cy - sz / 2, sz, sz); shape(rb, star, Wav - sz, cy - sz / 2, sz, sz);
      const fy = Hall - hh; const hw = hh * (120 / 56); const ft = small(FOOT, sc * 1.18, Wav - 2 * (hw + gp) - 8, 0.2);
      const foot = mk(furn, 'r'); recs.push([setLine(foot, FOOT, FACES.m, 100, ft.fs, (Wav - ft.w) / 2, fy + hh / 2 - (ft.fs * cap.cap) / 2, ft.tr, false), ft.w]);
      const fl = (Wav - ft.w) / 2 - gp - hw - gp;
      shape(kb, hand, 0, fy, hw, hh); shape(kb, hand, Wav - hw, fy, hw, hh, true);
      if (fl > 12) { bar(kb, hw + gp, fy + hh / 2 - hr / 2, fl, hr); bar(kb, Wav - hw - gp - fl, fy + hh / 2 - hr / 2, fl, hr); }
      target = { x: p + (Wav - ft.w) / 2 - 10, y: p + fy + hh / 2 - sc, w: ft.w + 20, h: sc * 2 };
    }
    // when the words are few and the sheet is tall, rows of stars fill the room the type leaves
    { const free = (spare - stretch) / 2; const ss = clamp(M * 0.032, 7, 20);
      if (free > ss * 4) { const cnt = Math.max(3, Math.min(13, Math.floor((M * 0.8) / (ss * 2.8))) | 1);
        [top + free / 2, top + free + tall + free / 2].forEach((cy2) => { for (let i = 0; i < cnt; i++) { const m = 1 - Math.abs(i - (cnt - 1) / 2) / ((cnt - 1) / 2 + 0.01); const z = ss * (0.55 + 0.7 * m); const x = x0 + (M * 0.1) + (M * 0.8 * i) / (cnt - 1); shape(rb, star, x - z / 2, cy2 - z / 2, z, z); } });
        bar(kb, x0, top + free / 2 - ss * 1.7, M, Math.max(1.5, qd * 0.4)); bar(kb, x0, top + free + tall + free / 2 + ss * 1.7, M, Math.max(1.5, qd * 0.4)); } }
    if (M < Wav - hh * 4.2) { const hy = top + (spare - stretch) / 2 + (tall - 0) / 2 - hh * 0.5; const hw = hh * 1.7 * (120 / 56) / 1.7; shape(kb, hand, Math.max(0, x0 - hw * 1.25), hy, hw, hh); shape(kb, hand, Math.min(Wav - hw, x0 + M + hw * 0.25), hy, hw, hh, true); }
    // read every width once, then write
    recs.forEach(([r, w]) => settle(r, w));
    if (target) Object.assign(pull.style, { left: `${target.x}px`, top: `${target.y}px`, width: `${target.w}px`, height: `${target.h}px` });
    else Object.assign(pull.style, { right: '8px', bottom: '8px', left: 'auto', top: 'auto', width: '40px', height: '40px' });
    hands = null; void stamp;
  }

  // The pull: lift, the red goes down, then the black, each a little off from the last.
  function stop() { anims.forEach((a) => a.cancel()); anims = []; }
  function rollSlip() {
    const r = rng(pulls * 7919 + 13); const a = (pulls === 0 ? 0.7 : r() * Math.PI * 2); const s = Number(o.slip) * (0.6 + 0.4 * (pulls === 0 ? 1 : r()));
    root.style.setProperty('--sx', `${(Math.cos(a) * s).toFixed(2)}px`); root.style.setProperty('--sy', `${(Math.sin(a) * s).toFixed(2)}px`); root.style.setProperty('--sr', `${((pulls === 0 ? 1 : r() * 2 - 1) * Number(o.slip) * 0.05).toFixed(3)}deg`);
  }
  // One pull. The sheet lifts and the old ink goes; while it is clear the next arrangement is set; the red comes down, then the black.
  const D = 1000; const t = (ms) => ms / D; const OUT = 'cubic-bezier(.16,1,.3,1)'; const INTO = 'cubic-bezier(.55,0,.9,.35)'; const opt = { duration: D, fill: 'both' };
  let timer = 0; let began = 0;
  function lift() {
    anims.push(sheet.animate([
      { transform: 'translateY(0) scale(1)', offset: 0, easing: OUT },
      { transform: 'translateY(-8px) scale(1.004)', offset: t(150), easing: 'linear' },
      { transform: 'translateY(-8px) scale(1.004)', offset: t(250), easing: INTO },
      { transform: 'translateY(1.5px) scale(.9985)', offset: t(332), easing: OUT },
      { transform: 'translateY(0) scale(1)', offset: t(520), easing: 'ease-in-out' },
      { transform: 'translateY(-4px) scale(1.002)', offset: t(650), easing: INTO },
      { transform: 'translateY(1.8px) scale(.998)', offset: t(742), easing: OUT },
      { transform: 'translateY(0) scale(1)', offset: t(980) },
    ], opt));
    anims.push(far.animate([{ transform: 'translate(0,0)', opacity: 1, offset: 0 }, { transform: 'translate(7px,11px)', opacity: 0.55, offset: t(150) }, { transform: 'translate(7px,11px)', opacity: 0.55, offset: t(250), easing: INTO }, { transform: 'translate(0,0)', opacity: 1, offset: t(332) }, { transform: 'translate(0,0)', opacity: 1, offset: t(650) }, { transform: 'translate(3px,5px)', opacity: 0.8, offset: t(660), easing: INTO }, { transform: 'translate(0,0)', opacity: 1, offset: t(742) }, { opacity: 1, offset: 1 }], opt));
    anims.push(near.animate([{ opacity: 1, offset: 0 }, { opacity: 0.1, offset: t(150) }, { opacity: 0.1, offset: t(280) }, { opacity: 1, offset: t(332) }, { opacity: 1, offset: 1 }], opt));
    root.querySelectorAll('.mt-wood-type__mark').forEach((e) => anims.push(e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: 'linear', fill: 'forwards' })));
  }
  function land() {
    const at = (ms) => [
      { opacity: 0, transform: 'scale(1.012)', offset: 0 }, { opacity: 0, transform: 'scale(1.012)', offset: t(ms - 8) }, { opacity: 1, transform: 'scale(1.012)', offset: t(ms), easing: OUT }, { opacity: 1, transform: 'scale(1)', offset: t(ms + 190) }, { opacity: 1, transform: 'scale(1)', offset: 1 },
    ];
    const gone0 = performance.now() - began;
    root.querySelectorAll('.mt-wood-type__mark').forEach((e) => { const a = e.animate(at(e.dataset.ink === 'r' ? 332 : 742), opt); a.currentTime = gone0; anims.push(a); });
    root.dataset.printed = 'yes';
  }
  function proof(first) {
    if (gone) return; stop(); clearTimeout(timer);
    if (!first) pulls += 1;
    if (calm.matches) { reseed(); rollSlip(); layout(true); root.dataset.printed = 'yes'; if (!first) anims = [...root.querySelectorAll('.mt-wood-type__mark')].map((e) => e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'linear' })); return; }
    began = performance.now();
    if (first) { reseed(); rollSlip(); layout(true); lift(); land(); return; }
    lift();
    timer = setTimeout(() => { if (gone) return; reseed(); rollSlip(); root.dataset.printed = 'no'; layout(true); land(); }, 140);
  }

  const on = (el, type, fn) => el.addEventListener(type, fn, { signal: off.signal });
  on(root, 'click', () => { const s = getSelection?.(); if (s && !s.isCollapsed && root.contains(s.anchorNode)) return; proof(false); });
  const size = new ResizeObserver(() => { layout(false); });
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !printed) { printed = true; proof(true); } });
  const again = () => { if (gone) return; memo = new Map(); capMemo.clear(); layout(true); };
  const arrive = () => Promise.all(Object.values(FACES).map((f) => document.fonts?.load(`${f.weight} 100px ${f.family}`))).then(again, () => {});

  wear(); inks(); layout(true);
  size.observe(sheet); sight.observe(root); arrive(); document.fonts?.addEventListener('loadingdone', again, { signal: off.signal });

  return {
    update(next) {
      o = { ...o, ...next };
      if (!words.querySelector('.mt-wood-type__mark')) { source = words.textContent.trim() || 'Type'; }
      inks(); wear(); layout(true); if (next && 'slip' in next) rollSlip();
    },
    destroy() {
      gone = true; off.abort(); stop(); clearTimeout(timer); size.disconnect(); sight.disconnect();
      made.forEach(({ node }) => node.remove()); base.ink.id = base.ink.id.replace(/-base$/, ''); base.fine.id = base.fine.id.replace(/-base$/, '');
      probe.remove(); furn.replaceChildren(); frame.replaceChildren(); words.textContent = source === original.trim() ? original : source; forme.removeAttribute('style'); pull.removeAttribute('style');
      ['--red-fix', '--sx', '--sy', '--sr'].forEach((n) => root.style.removeProperty(n)); delete root.dataset.printed;
    },
    replay() { proof(false); },
  };
}
