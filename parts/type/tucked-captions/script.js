const FACE = '"Boldonse", sans-serif';
const TEXT = '"Familjen Grotesk", sans-serif';
const EX = 0.81; // the slab's side shows towards the lower right: light comes from the upper left
const EY = 0.59;
const LEAD = 1.28;
const WEIGHT = 500;
const MARGIN = 11; // nothing small comes closer than this to a big letter, in px
const SWING = 0.7; // how much of its width a letter keeps when it turns aside, before the distance makes it smaller still
const FAR = 2.6; // how far away the eye is, in letter heights
const BIGGEST = 20; // size a caption grows to, in px
const FEWEST = 70; // smallest caption block worth showing, in px of width
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const now = () => performance.now();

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
  let o = { depth: 50, gap: 35, size: 15, ...options };
  const word = root.querySelector('.mt-tucked-captions__word');
  const source = root.querySelector('.mt-tucked-captions__source');
  const notes = root.querySelector('.mt-tucked-captions__notes');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const pen = document.createElement('canvas').getContext('2d');
  const budget = { t: 0 };
  let title = word.textContent.trim() || 'Room';
  let said = '';
  let sentences = [];
  let W = 0; let H = 0; let strip = 0; let font = null; let ready = false; let gone = false;
  let seen = true;
  let items = []; let spoken = null; let groundBox = null; let slabBox = null;
  let caps = []; let job = 0; let gen = null; let pumpFrame = 0; let loopFrame = 0; let wait = 0; let last = 0;
  const glyphs = new Map();

  // ---------------------------------------------------------------- measuring
  function readFont() {
    glyphs.clear();
    pen.font = `400 1000px ${FACE}`;
    const h = pen.measureText('H');
    const a = h.fontBoundingBoxAscent / 1000; const d = h.fontBoundingBoxDescent / 1000; const cap = h.actualBoundingBoxAscent / 1000;
    font = { cap: cap || 0.7, base: a + (1 - (a + d)) / 2, ok: cap > 0.1 };
  }
  function glyph(ch) {
    let g = glyphs.get(ch);
    if (!g) {
      pen.font = `400 1000px ${FACE}`;
      const t = inkOf(pen, ch);
      g = { l: -t.actualBoundingBoxLeft / 1000, w: (t.actualBoundingBoxLeft + t.actualBoundingBoxRight) / 1000 };
      glyphs.set(ch, g);
    }
    return g;
  }
  const textWidth = (str, size) => { pen.font = `${WEIGHT} ${size}px ${TEXT}`; return pen.measureText(str).width; };
  /** Greedy wrap like the browser's: how many lines, and how wide the widest is. null when a single word is wider than the room. */
  function wrap(text, size, room) {
    const space = textWidth(' ', size); let n = 1; let cur = 0; let widest = 0;
    for (const w of text.split(' ')) {
      const ww = textWidth(w, size);
      if (ww > room) return null;
      if (!cur) cur = ww;
      else if (cur + space + ww <= room) cur += space + ww;
      else { widest = Math.max(widest, cur); n++; cur = ww; }
    }
    return { n, w: Math.max(widest, cur), last: cur };
  }
  /** What a caption needs in a room: the block it makes, or null. `edge` says where its rule stands (l, r, t or b). */
  function block(text, size, w, h, edge) {
    const side = edge === 'l' || edge === 'r'; const bar = side ? 11 : 0; const cap = side ? 0 : 9;
    const r = wrap(text, size, w - bar - 3); if (!r) return null;
    const bh = r.n * size * LEAD + cap;
    if (bh > h || r.n > 5 || (r.n >= 3 && r.w < size * 5.6) || (r.n >= 2 && r.last < r.w * 0.32)) return null;
    return { w: Math.ceil(r.w) + bar, h: bh, n: r.n };
  }

  // ---------------------------------------------------------------- words
  function parse(str) {
    const ws = String(str).toUpperCase().split(/\s+/).filter(Boolean).slice(0, 8); const out = []; let left = 44;
    for (const w of ws) { const cs = [...w].slice(0, left); left -= cs.length; if (cs.length) out.push(cs); if (left <= 0) break; }
    return out.length ? out : [[...'TYPE']];
  }
  function build() {
    const ws = parse(title);
    spoken = document.createElement('span'); spoken.className = 'mt-tucked-captions__spoken'; spoken.textContent = title;
    groundBox = document.createElement('span'); groundBox.className = 'mt-tucked-captions__ground'; groundBox.setAttribute('aria-hidden', 'true');
    slabBox = document.createElement('span'); slabBox.className = 'mt-tucked-captions__slabs'; slabBox.setAttribute('aria-hidden', 'true');
    items = [];
    ws.forEach((cs, wi) => cs.forEach((ch, ci) => {
      const eg = document.createElement('span'); eg.className = 'mt-tucked-captions__g'; eg.textContent = ch;
      const es = document.createElement('span'); es.className = 'mt-tucked-captions__s'; es.textContent = ch;
      groundBox.append(eg); slabBox.append(es);
      items.push({ ch, sp: wi > 0 && ci === 0, g: glyph(ch), eg, es, sig: 1, hinge: -1, press: 0, hop: 0, hv: 0, dim: 0, lit: 0 });
    }));
    word.replaceChildren(spoken, groundBox, slabBox);
    word.setAttribute('data-built', '');
  }

  // ---------------------------------------------------------------- the big layout: every line fills the box
  function layout() {
    const n = items.length; if (!n || !W || !H || !font) return; const room = H - strip; // some words leave no pocket at all: then the notes get a strip under them
    const cap = font.cap; const pad = clamp(Math.min(W, H) * 0.03, 9, 26);
    const dd = (o.depth / 100) * 0.085; const gam = 0.5 * dd + 0.02 + (o.gap / 100) * 0.12; const lam = EY * dd + 0.07; const spc = 0.3;
    const pre = [0]; items.forEach((it) => pre.push(pre[pre.length - 1] + it.g.w));
    const rho = (a, b) => { let sp = 0; for (let j = a + 1; j < b; j++) if (items[j].sp) sp++; return { wu: pre[b] - pre[a], gaps: b - a - 1, sp, r: (pre[b] - pre[a]) / cap + (b - a - 1) * gam + sp * spc }; };
    const plans = [[]]; const words = items.filter((it) => it.sp).length + 1;
    const at = items.map((_, i) => i).filter((i) => i && (words < 4 || items[i].sp));            // a long title is only ever cut between two words
    for (const i of at) plans.push([i]);
    for (const i of at) for (const j of at) if (j > i) { plans.push([i, j]); if (words > 3) for (const k of at) if (k > j) plans.push([i, j, k]); }
    let best = null;
    for (const cuts of plans) {
      const edges = [0, ...cuts, n]; const ls = []; let bad = false; let inside = 0;
      for (let k = 0; k < edges.length - 1; k++) ls.push([edges[k], edges[k + 1]]);
      for (let k = 0; k < cuts.length; k++) {
        if (!items[cuts[k]].sp) { inside++; if (ls[k][1] - ls[k][0] < 2 || ls[k + 1][1] - ls[k + 1][0] < 2) bad = true; }
      }
      if (bad) continue;
      const hs = ls.map(([a, b]) => (W - 2 * pad) / (rho(a, b).r + EX * dd));
      let T = hs.reduce((x, y) => x + y, 0) + EY * dd * hs[hs.length - 1];
      for (let k = 0; k < hs.length - 1; k++) T += lam * (hs[k] + hs[k + 1]) / 2;
      const s = (room - 2 * pad) / T; const lg = hs.map(Math.log); const mean = lg.reduce((x, y) => x + y, 0) / lg.length;
      const spread = Math.sqrt(lg.reduce((x, y) => x + (y - mean) ** 2, 0) / lg.length);
      const cost = Math.abs(Math.log(s)) * (s < 1 ? 1.8 : 1) + 0.55 * inside + 0.04 * cuts.length + 0.5 * spread;
      if (!best || cost < best.cost) best = { cost, ls, hs, s, T };
    }
    const s = clamp(best.s, 0.1, 1.45); const hs = best.hs.map((h) => h * s);
    let used = hs.reduce((x, y) => x + y, 0) + EY * dd * hs[hs.length - 1];
    for (let k = 0; k < hs.length - 1; k++) used += lam * (hs[k] + hs[k + 1]) / 2;
    let y = pad + Math.max(0, (room - 2 * pad - used) / 2);
    best.ls.forEach(([a, b], k) => {
      const h = hs[k]; const fs = h / cap; const D = dd * h; const info = rho(a, b);
      const gap = gam * h; const word = spc * h;
      const face = W - 2 * pad - EX * D;
      let kx = ((face - info.gaps * gap - info.sp * word) * 1) / (fs * info.wu);
      kx = clamp(kx, 0.6, b - a <= 2 ? 1.7 : 1.32);
      const extra = face - (fs * info.wu * kx + info.gaps * gap + info.sp * word);
      const track = info.gaps ? extra / info.gaps : 0; // only when the letters hit their widest
      let x = pad + (info.gaps ? 0 : Math.max(0, extra) / 2);
      for (let j = a; j < b; j++) {
        const it = items[j];
        if (j > a) x += it.sp ? gap + word + track : gap + track;
        Object.assign(it, { line: k, fs, kx, h, D, exv: EX * D, eyv: EY * D, x, y0: y, w: kx * fs * it.g.w });
        it.xo = x - kx * fs * it.g.l; it.yo = y - (font.base - cap) * fs;
        x += it.w;
      }
      y += h + (k < hs.length - 1 ? lam * (h + hs[k + 1]) / 2 : 0);
    });
    items.forEach((it) => { it.es.style.fontSize = `${it.fs.toFixed(2)}px`; it.eg.style.fontSize = `${it.fs.toFixed(2)}px`; paint(it); });
  }
  /** Draws one letter: its face, the slab behind it, and its shadows on the ground. */
  function paint(L) {
    const k = L.kx * L.sig; const squeeze = 1 - 0.55 * L.press;
    const exf = L.exv * squeeze * (1 + 2 * (1 - L.sig)); const eyf = L.eyv * squeeze;
    const ty = L.yo + L.hop + L.press * 0.02 * L.h; const inkL = L.kx * L.fs * L.g.l;
    // A swung letter turns on its upright edge like a door: the free edge goes back, so it gets narrower and lower. Seen flat it keeps exactly the width the pockets were measured with.
    const at = inkL + (L.hinge < 0 ? 0 : L.w); const mid = (font.base - font.cap / 2) * L.fs;
    const turn = L.sig < 0.999 ? ` perspective(${(L.h * FAR).toFixed(0)}px) rotateY(${((L.hinge < 0 ? 1 : -1) * Math.acos(clamp(L.sig, 0.2, 1))).toFixed(4)}rad)` : '';
    const tf = `translate(${(L.xo + at).toFixed(2)}px, ${(ty + mid).toFixed(2)}px)${turn} translate(${(-at).toFixed(2)}px, ${(-mid).toFixed(2)}px) scale(${L.kx.toFixed(4)}, 1)`;
    L.es.style.transform = tf; L.eg.style.transform = tf;
    const N = clamp(Math.ceil(L.D / 0.9), 1, 24); const lx = exf / k; const parts = [];
    for (let i = 1; i <= N; i++) {
      const f = i / N;
      parts.push(`${(lx * f).toFixed(2)}px ${(eyf * f).toFixed(2)}px 0 ${f < 0.14 ? 'color-mix(in oklab, var(--side), var(--rim) 28%)' : `color-mix(in oklab, var(--side), var(--deep) ${Math.round(Math.pow(f, 1.4) * 100)}%)`}`);
    }
    const r = clamp(L.h * 0.0035, 1, 2.4);
    parts.push(`${(-r / k).toFixed(2)}px ${-r.toFixed(2)}px 0 var(--rim)`);
    L.es.style.textShadow = parts.join(',');
    const q = (m, u) => `${(lx * m).toFixed(2)}px ${(eyf * m * u).toFixed(2)}px`;
    L.eg.style.textShadow = [
      `${q(1.04, 1)} ${Math.max(1.5, L.D * 0.14).toFixed(1)}px color-mix(in oklab, var(--umbra) 92%, transparent)`,
      `${q(1.9, 1)} ${(L.D * 0.9 + 1).toFixed(1)}px color-mix(in oklab, var(--umbra) 70%, transparent)`,
      `${q(4.4, 0.8)} ${(L.D * 2.8 + 2).toFixed(1)}px color-mix(in oklab, var(--umbra) 52%, transparent)`,
    ].join(',');
    L.es.style.setProperty('--dim', L.dim.toFixed(1)); L.es.style.setProperty('--lit', L.lit.toFixed(1));
  }

  // ---------------------------------------------------------------- captions' source
  function readSentences() {
    said = source.textContent;
    const raw = said.replace(/\s+/g, ' ').trim().split(/(?<=[.!?\u2026])\s+/).filter(Boolean); const out = [];
    for (const s of raw) {
      if (s.length <= 96) { out.push(s); continue; }
      const bits = s.split(/(?<=[,;:])\s+|\s+[\u2014\u2013-]\s+/); let cur = '';
      for (const b of bits) { if (cur && (cur + ' ' + b).length > 80) { out.push(cur); cur = b; } else cur = cur ? `${cur} ${b}` : b; }
      if (cur) out.push(cur);
    }
    sentences = out.map((t) => t.replace(/[,;:]$/, '')).slice(0, 14);
  }

  // ---------------------------------------------------------------- finding the pockets, in slices
  function dilate(src, w, h, r) {
    const tmp = new Uint8Array(w * h); const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const row = y * w; let cnt = 0;
      for (let x = 0; x < Math.min(r, w); x++) if (src[row + x]) cnt++;
      for (let x = 0; x < w; x++) {
        if (x + r < w && src[row + x + r]) cnt++;
        if (x - r - 1 >= 0 && src[row + x - r - 1]) cnt--;
        tmp[row + x] = cnt > 0 ? 1 : 0;
      }
    }
    for (let x = 0; x < w; x++) {
      let cnt = 0;
      for (let y = 0; y < Math.min(r, h); y++) if (tmp[y * w + x]) cnt++;
      for (let y = 0; y < h; y++) {
        if (y + r < h && tmp[(y + r) * w + x]) cnt++;
        if (y - r - 1 >= 0 && tmp[(y - r - 1) * w + x]) cnt--;
        out[y * w + x] = cnt > 0 ? 1 : 0;
      }
    }
    return out;
  }
  /** The cells a letter covers in a given pose, slab included, read from a canvas that is one cell per pixel. A swung letter is drawn in upright strips, each as near or far as it stands. */
  function stamp(L, sig, hinge, ctx, cell, gw, gh) {
    const exf = L.exv * (1 + 2 * (1 - sig)); const inkL = L.kx * L.fs * L.g.l; const base = L.yo + font.base * L.fs; const mid = base - (font.cap / 2) * L.fs;
    const edge = L.xo + inkL + (hinge < 0 ? 0 : L.w); const sin = Math.sqrt(1 - sig * sig); const far = L.h * FAR; const near = (u) => 1 / (1 + (u * sin) / far);
    const span = L.w * sig * (sig < 1 ? near(L.w) : 1); const left = (hinge < 0 || sig === 1 ? L.xo + inkL : edge - span) - 3; const right = left + span + exf + 6;
    const top = L.y0 - 0.1 * L.h; const bottom = L.y0 + L.h + L.eyv + 0.3 * L.h;
    const cx0 = clamp(Math.floor(left / cell), 0, gw - 1); const cx1 = clamp(Math.ceil(right / cell), cx0 + 1, gw);
    const cy0 = clamp(Math.floor(top / cell), 0, gh - 1); const cy1 = clamp(Math.ceil(bottom / cell), cy0 + 1, gh);
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(cx0, cy0, cx1 - cx0, cy1 - cy0);
    ctx.fillStyle = '#000'; ctx.font = `400 ${L.fs}px ${FACE}`; ctx.textBaseline = 'alphabetic';
    const strips = sig < 1 ? 7 : 1; const N = clamp(Math.ceil(L.D / (sig < 1 ? 4 : 1.6)), 1, sig < 1 ? 5 : 14);
    for (let q = 0; q < strips; q++) {
      const u0 = (L.w * q) / strips; const u1 = (L.w * (q + 1)) / strips; const f = sig < 1 ? near(u0) : 1;      // the nearer end of the strip: never smaller than the real letter
      const a = u0 * sig * near(u0); const b = u1 * sig * near(u1); const kx = sig < 1 ? (L.kx * (b - a)) / (u1 - u0) : L.kx;
      const from = hinge < 0 || sig === 1 ? edge + (sig === 1 && hinge > 0 ? -L.w : 0) + a : edge - b; const skip = hinge < 0 || sig === 1 ? u0 : L.w - u1;
      for (let i = 0; i <= N; i++) {
        const s = i / N; const x = from + exf * s; const y = L.eyv * s;
        ctx.save();
        if (sig < 1) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.beginPath(); ctx.rect((x - 0.5) / cell, 0, (b - a + 1) / cell, gh); ctx.clip(); }
        ctx.setTransform(kx / cell, 0, 0, f / cell, (x - (kx / L.kx) * (inkL + skip)) / cell, (mid + (base - mid) * f + y) / cell); ctx.fillText(L.ch, 0, 0); ctx.restore();
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const a = ctx.getImageData(cx0, cy0, cx1 - cx0, cy1 - cy0).data;
    return { x: cx0, y: cy0, w: cx1 - cx0, h: cy1 - cy0, a };
  }
  /** The best empty rectangle inside a window of the grid, judged by how large the note could be set in it. */
  function widest(grid, gw, x0, x1, y0, y1, cell, judge, cy) {
    const hts = new Int16Array(x1 - x0 + 1); let best = null; const seenSizes = new Map();
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) hts[x - x0] = grid[y * gw + x] ? 0 : hts[x - x0] + 1;
      const stack = [];
      for (let x = x0; x <= x1; x++) {
        const cur = x < x1 ? hts[x - x0] : 0; let start = x;
        while (stack.length && stack[stack.length - 1][1] >= cur) {
          const [st, hh] = stack.pop(); const w = (x - st) * cell; const h = hh * cell;
          if (w >= FEWEST && h >= 21) {
            const key = `${w},${h}`; if (!seenSizes.has(key)) seenSizes.set(key, judge(w, h));
            const off = Math.max(0, (y - hh + 1) * cell - cy, cy - (y + 1) * cell); const score = seenSizes.get(key) * 1000 + Math.min(w, h * 3) - off * 25;
            if (seenSizes.get(key) && (!best || score > best.score)) best = { score, x0: st, x1: x, y0: y - hh + 1, y1: y + 1 };
          }
          start = st;
        }
        stack.push([start, cur]);
      }
    }
    return best;
  }
  function* compute(token) {
    const dead = () => token !== job || gone;
    const over = () => now() > budget.t;
    const cell = Math.max(2, Math.round(Math.max(W, H) / 300)); const gw = Math.ceil(W / cell); const gh = Math.ceil(H / cell);
    const cv = document.createElement('canvas'); cv.width = gw; cv.height = gh; const cx = cv.getContext('2d', { willReadFrequently: true });
    const lab = new Uint8Array(gw * gh); const m = Math.ceil(MARGIN / cell);
    for (let i = 0; i < items.length; i++) {
      const s = stamp(items[i], 1, -1, cx, cell, gw, gh);
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.a[(y * s.w + x) * 4 + 3] > 70) { const p = (s.y + y) * gw + s.x + x; if (!lab[p]) lab[p] = i + 1; }
      yield; if (dead()) return;
    }
    const ink = new Uint8Array(gw * gh); for (let i = 0; i < ink.length; i++) ink[i] = lab[i] ? 1 : 0;
    const Ld = dilate(ink, gw, gh, m);
    yield; if (dead()) return;
    const inset = Math.ceil(clamp(Math.min(W, H) * 0.03, 9, 26) / cell) + 1;
    const ex = new Uint8Array(gw * gh); // everything that is blocked besides the letters: the block's edge, finished captions, swung letters
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) if (x < inset || y < inset || x >= gw - inset || y >= gh - inset) ex[y * gw + x] = 1;
    const resv = new Uint8Array(gw * gh);
    // Prefix sums of the letters alone, so that "is this side a straight edge" costs nothing.
    const colPre = new Int32Array(gw * (gh + 1)); const rowPre = new Int32Array(gh * (gw + 1));
    for (let x = 0; x < gw; x++) for (let y = 0; y < gh; y++) colPre[x * (gh + 1) + y + 1] = colPre[x * (gh + 1) + y] + Ld[y * gw + x];
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) rowPre[y * (gw + 1) + x + 1] = rowPre[y * (gw + 1) + x] + Ld[y * gw + x];
    const colSum = (x, y0, y1) => (x < 0 || x >= gw ? 0 : colPre[x * (gh + 1) + y1] - colPre[x * (gh + 1) + y0]) / (y1 - y0);
    const rowSum = (y, x0, x1) => (y < 0 || y >= gh ? 0 : rowPre[y * (gw + 1) + x1] - rowPre[y * (gw + 1) + x0]) / (x1 - x0);
    yield; if (dead()) return;

    const size = clamp(Math.round(o.size), 14, 16);
    const pool = sentences.map((t, i) => ({ t, i })).sort((a, b) => b.t.length - a.t.length);
    const most = clamp(Math.round((W * H) / 65000), 2, 7);
    const picks = [];
    const bl = new Uint8Array(gw * gh);
    const merge = () => { for (let i = 0; i < bl.length; i++) bl[i] = Ld[i] | ex[i]; };
    merge();

    /** Every largest empty rectangle, scored by size and by how straight the letter edge beside it is. */
    function* enumerate() {
      const list = []; const hts = new Int16Array(gw); const sx = new Int32Array(gw + 1); const sh = new Int32Array(gw + 1);
      const minW = Math.ceil(FEWEST / cell); const minH = Math.ceil(21 / cell);
      for (let y = 0; y < gh; y++) {
        for (let x = 0; x < gw; x++) hts[x] = bl[y * gw + x] ? 0 : hts[x] + 1;
        let top = -1;
        for (let x = 0; x <= gw; x++) {
          const cur = x < gw ? hts[x] : 0; let start = x;
          while (top >= 0 && sh[top] >= cur) {
            const hh = sh[top]; const st = sx[top]; top--;
            if (hh >= minH && x - st >= minW) {
              const x0 = st; const x1 = x; const y0 = y - hh + 1; const y1 = y + 1;
              const fl = { l: colSum(x0 - 1, y0, y1), r: colSum(x1, y0, y1), t: rowSum(y0 - 1, x0, x1), b: rowSum(y1, x0, x1) };
              let edge = 'l'; let top1 = fl.l; for (const e of ['r', 't', 'b']) if (fl[e] > top1 + 1e-6) { top1 = fl[e]; edge = e; }
              if (top1 >= 0.4) {
                const w = (x1 - x0) * cell; const h = (y1 - y0) * cell; const sorted = Object.values(fl).sort((a, b) => b - a);
                const shape = Math.sqrt(Math.min(w, h) / Math.max(w, h));
                list.push({ x0, x1, y0, y1, edge, fl, w, h, score: w * h * (0.25 + 0.75 * top1 * top1 + 0.1 * (sorted[1] > 0.6 ? 1 : 0)) * (0.55 + 0.45 * shape) });
              }
            }
            start = st;
          }
          sx[++top] = start; sh[top] = cur;
        }
        if (over()) { yield; if (dead()) return null; }
      }
      list.sort((a, b) => b.score - a.score);
      return list;
    }
    const anchor = (r, bk, fl) => {
      const e = r.edge;
      const ax = e === 'r' ? 'r' : e === 'l' ? 'l' : fl.r > fl.l + 0.1 ? 'r' : 'l';
      const ay = e === 'b' ? 'b' : e === 't' ? 't' : fl.b > fl.t + 0.1 ? 'b' : 't';
      return { ax, ay, x: ax === 'l' ? r.x : r.x + r.w - bk.w, y: ay === 't' ? r.y : r.y + r.h - bk.h, w: bk.w, h: bk.h };
    };
    const px = (r) => ({ x: r.x0 * cell, y: r.y0 * cell, w: (r.x1 - r.x0) * cell, h: (r.y1 - r.y0) * cell });
    const fitIn = (text, from, rect, edge) => { for (let s = BIGGEST; s >= from; s -= 0.5) { const b = block(text, s, rect.w, rect.h, edge); if (b) return { s, b }; } return null; };

    for (let round = 0; round < most && pool.length; round++) {
      const list = yield* enumerate(); if (!list || dead()) return;
      let choice = null;
      for (let c = 0; c < Math.min(list.length, 60) && !choice; c++) {
        const r = list[c]; const rect = px(r);
        for (let k = 0; k < pool.length; k++) {
          const b = block(pool[k].t, size, rect.w, rect.h, r.edge);
          if (b) { choice = { r, rect, k, b }; break; }
        }
      }
      if (!choice) break;
      const { r, rect, k, b } = choice; const cap = pool.splice(k, 1)[0];
      const rest = anchor({ ...rect, edge: r.edge }, b, r.fl);
      // Which letters stand beside this pocket, and what room would be won if they stepped aside.
      const near = new Map(); const ring = m + 2;
      for (let y = Math.max(0, r.y0 - ring); y < Math.min(gh, r.y1 + ring); y++) for (let x = Math.max(0, r.x0 - ring); x < Math.min(gw, r.x1 + ring); x++) {
        if (x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1) continue;
        const l = lab[y * gw + x]; if (l) near.set(l - 1, (near.get(l - 1) || 0) + 1);
      }
      const order = [...near.entries()].sort((a, b2) => b2[1] - a[1]); const top = order[0]?.[1] || 0;
      const owners = order.filter(([, c]) => c >= top * 0.6).slice(0, 2).map(([i]) => i);
      yield; if (dead()) return;
      let hover = { x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 }; let swings = []; let swung = null; let beside = false;
      if (owners.length) {
        const rc = { x: (r.x0 + r.x1) / 2, y: (r.y0 + r.y1) / 2 }; const flip = new Uint8Array(gw * gh); const stand = ink.slice(); const mine = [];
        for (const i of owners) {
          const L = items[i]; const hinge = (L.x + L.w / 2) / cell < rc.x ? -1 : 1;
          const s = stamp(L, SWING, hinge, cx, cell, gw, gh);
          for (let p = 0; p < stand.length; p++) if (lab[p] === i + 1) stand[p] = 0;
          for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) if (s.a[(y * s.w + x) * 4 + 3] > 70) { const p = (s.y + y) * gw + s.x + x; flip[p] = 1; }
          mine.push({ i, hinge });
        }
        let clash = false; for (let p = 0; p < flip.length; p++) if (flip[p] && resv[p]) { clash = true; break; }
        if (!clash) {
          for (let p = 0; p < stand.length; p++) if (flip[p]) stand[p] = 1;
          const d2 = dilate(stand, gw, gh, m); const bh = new Uint8Array(gw * gh); for (let p = 0; p < bh.length; p++) bh[p] = d2[p] | ex[p];
          yield; if (dead()) return;
          const pre = new Int32Array((gw + 1) * (gh + 1));
          for (let y = 0; y < gh; y++) { let run = 0; for (let x = 0; x < gw; x++) { run += bh[y * gw + x]; pre[(y + 1) * (gw + 1) + x + 1] = pre[y * (gw + 1) + x + 1] + run; } }
          const full = (x0, y0, x1, y1) => pre[y1 * (gw + 1) + x1] - pre[y0 * (gw + 1) + x1] - pre[y1 * (gw + 1) + x0] + pre[y0 * (gw + 1) + x0] === 0;
          let g = { ...hover }; let moved = true;
          if (!full(g.x0, g.y0, g.x1, g.y1)) {
            // The pocket was the hole inside the letter, and the hole has turned away with it: the note takes the room that opened beside the letter.
            const own = owners.map((i) => items[i]); const a = Math.max(0, Math.floor(Math.min(...own.map((L) => L.x)) / cell) - m); const z = Math.min(gw, Math.ceil(Math.max(...own.map((L) => L.x + L.w + L.exv)) / cell) + m * 2);
            g = widest(bh, gw, a, z, Math.max(0, r.y0 - 2 * m), Math.min(gh, r.y1 + 2 * m), cell, (w, h) => fitIn(cap.t, size, { w, h }, r.edge)?.s || 0, rest.y + rest.h / 2);
          }
          while (g && moved) {
            moved = false;
            if (g.x0 > 0 && full(g.x0 - 1, g.y0, g.x0, g.y1)) { g.x0--; moved = true; }
            if (g.x1 < gw && full(g.x1, g.y0, g.x1 + 1, g.y1)) { g.x1++; moved = true; }
            if (g.y0 > 0 && full(g.x0, g.y0 - 1, g.x1, g.y0)) { g.y0--; moved = true; }
            if (g.y1 < gh && full(g.x0, g.y1, g.x1, g.y1 + 1)) { g.y1++; moved = true; }
          }
          const gain = !g ? 0 : ((g.x1 - g.x0) * (g.y1 - g.y0)) / ((r.x1 - r.x0) * (r.y1 - r.y0));
          if (gain > 1.12 || (g && !full(r.x0, r.y0, r.x1, r.y1))) { beside = !full(r.x0, r.y0, r.x1, r.y1); hover = g; swings = mine; swung = flip; }
        }
      }
      const hrect = px(hover);
      const grown = fitIn(cap.t, size, hrect, r.edge) || { s: size, b };
      const big = anchor({ ...hrect, edge: r.edge }, grown.b, r.fl);
      if (beside) { big.ay = 't'; big.y = clamp(rest.y + rest.h / 2 - big.h / 2, hrect.y, hrect.y + hrect.h - big.h); }
      picks.push({ cap, edge: r.edge, size, rest, big, bigSize: grown.s, swings, owners, rect, hrect });
      // Everything this caption may need, at rest and grown, is now taken; swung letters are kept out of later pockets.
      const take = (bx) => {
        const x0 = Math.max(0, Math.floor((bx.x - 8) / cell)); const x1 = Math.min(gw, Math.ceil((bx.x + bx.w + 8) / cell));
        const y0 = Math.max(0, Math.floor((bx.y - 8) / cell)); const y1 = Math.min(gh, Math.ceil((bx.y + bx.h + 8) / cell));
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { resv[y * gw + x] = 1; ex[y * gw + x] = 1; }
      };
      take(rest); take(big); take({ x: rect.x + 8, y: rect.y + 8, w: rect.w - 16, h: rect.h - 16 }); take({ x: hrect.x + 8, y: hrect.y + 8, w: hrect.w - 16, h: hrect.h - 16 });
      if (swung) { const d3 = dilate(swung, gw, gh, m); for (let p = 0; p < ex.length; p++) if (d3[p]) ex[p] = 1; }
      merge();
      yield; if (dead()) return;
    }
    if (dead()) return;
    if (!picks.length && !strip && sentences.length && H > 250) { strip = clamp(Math.round(H * 0.16), 58, 96); layout(); clearTimeout(wait); wait = setTimeout(begin, 0); return; }
    commit(token, picks);
  }

  // ---------------------------------------------------------------- the captions
  function clearCaps() { caps.forEach((c) => c.el.remove()); caps = []; notes.replaceChildren(); if (!W || !H) return; /* no size yet: nothing is laid out, so there is nothing to paint */ items.forEach((it) => { it.sig = 1; it.press = 0; it.hop = 0; it.hv = 0; it.dim = 0; it.lit = 0; paint(it); }); }
  function commit(token, picks) {
    if (token !== job || gone) return;
    picks.sort((a, b) => a.rest.y - b.rest.y || a.rest.x - b.rest.x);
    picks.forEach((p, n) => {
      const el = document.createElement('button'); el.type = 'button'; el.className = 'mt-tucked-captions__cap'; el.setAttribute('aria-expanded', 'false');
      el.dataset.edge = p.edge; el.style.setProperty('--d', `${n * 70}ms`);
      const t = document.createElement('span'); t.className = 'mt-tucked-captions__t'; t.textContent = p.cap.t; el.append(t);
      const P = { ...p, el, t: 0, v: 0, goal: 0, drawn: -1, touched: false, hot: false };
      caps.push(P); notes.append(el);
      place(P, 0);
      if (!calm.matches) el.dataset.tucked = p.edge;
      el.addEventListener('focus', () => open(P), { signal: off.signal });
      el.addEventListener('blur', () => { if (!P.hot) shut(P); }, { signal: off.signal });
      el.addEventListener('pointerdown', (e) => { P.touched = e.pointerType === 'touch'; }, { signal: off.signal });
      el.addEventListener('click', () => { if (P.touched) { P.touched = false; if (P.goal) shut(P); else { caps.forEach((c) => { if (c !== P) shut(c); }); open(P); } } }, { signal: off.signal });
    });
    // One frame later every caption slides out from behind its letter, one after the other.
    requestAnimationFrame(() => { if (token === job && !gone) caps.forEach((c) => { delete c.el.dataset.tucked; }); });
  }
  const sizeAt = (P, c) => mix(P.size, P.bigSize, c);
  /** Puts a caption between its resting block (c = 0) and its grown block (c = 1). */
  function place(P, c) {
    const a = P.rest; const b = P.big; const el = P.el; const x = mix(a.x, b.x, c); const y = mix(a.y, b.y, c); const w = mix(a.w, b.w, c); const h = mix(a.h, b.h, c);
    el.style.fontSize = `${sizeAt(P, c).toFixed(2)}px`; el.style.width = `${(w + 3).toFixed(1)}px`;
    if (b.ax === 'l') { el.style.left = `${x.toFixed(1)}px`; el.style.right = 'auto'; } else { el.style.right = `${(W - x - w).toFixed(1)}px`; el.style.left = 'auto'; }
    if (b.ay === 't') { el.style.top = `${y.toFixed(1)}px`; el.style.bottom = 'auto'; } else { el.style.bottom = `${(H - y - h).toFixed(1)}px`; el.style.top = 'auto'; }
  }

  // ---------------------------------------------------------------- the moment: a caption is touched, its letter steps aside
  function open(P) {
    if (P.goal === 1) return; P.goal = 1; P.el.setAttribute('aria-expanded', 'true');
    P.swings.forEach((s) => { items[s.i].hinge = s.hinge; });
    if (!calm.matches) {
      const strong = P.swings.length ? 1 : 0.5;
      P.swings.concat(P.swings.length ? [] : P.owners.map((i) => ({ i }))).forEach((s) => {
        for (const d of [-1, 1]) { const N = items[s.i + d]; if (N && N.line === items[s.i].line && !P.swings.some((q) => q.i === s.i + d)) N.hv -= strong * (90 + N.h * 0.8); }
      });
    }
    run();
  }
  function shut(P) {
    if (P.goal === 0) return; P.goal = 0; P.el.setAttribute('aria-expanded', 'false');
    if (!calm.matches) P.swings.forEach((s) => { for (const d of [-1, 1]) { const N = items[s.i + d]; if (N && N.line === items[s.i].line && !P.swings.some((q) => q.i === s.i + d)) N.hv -= 40 + N.h * 0.3; } });
    run();
  }
  // The note travels when it opens, so the pointer is never judged by where the note is now, only by where it rests and where it ends up.
  const inside = (b, x, y) => x >= b.x - 13 && x <= b.x + b.w + 13 && y >= b.y - 13 && y <= b.y + b.h + 13;
  function point(e) {
    if (e.pointerType === 'touch') return;
    const r = root.getBoundingClientRect(); const k = W / (r.width || W); const x = (e.clientX - r.left) * k; const y = (e.clientY - r.top) * k;
    const on = e.type === 'pointerleave' ? null : caps.find((P) => inside(P.rest, x, y)) || caps.find((P) => {
      if (!P.hot) return false; const a = P.rest; const b = P.big; const l = Math.min(a.x, b.x); const o2 = Math.min(a.y, b.y);
      return inside({ x: l, y: o2, w: Math.max(a.x + a.w, b.x + b.w) - l, h: Math.max(a.y + a.h, b.y + b.h) - o2 }, x, y);
    });
    for (const P of caps) { if (P === on) { if (!P.hot) { P.hot = true; open(P); } } else if (P.hot) { P.hot = false; if (document.activeElement !== P.el) shut(P); } }
  }
  root.addEventListener('pointermove', point, { signal: off.signal });
  root.addEventListener('pointerleave', point, { signal: off.signal });
  const run = () => { if (!loopFrame && !gone && seen) { last = now(); loopFrame = requestAnimationFrame(tick); } };
  function tick(t) {
    loopFrame = 0; let dt = Math.min(0.05, Math.max(0, t - last) / 1000); last = t; let busy = false;
    const quick = calm.matches;
    while (dt > 0) {
      const h = Math.min(0.004, dt); dt -= h;
      for (const P of caps) {
        if (P.goal === 0 && P.t === 0 && P.v === 0) continue;
        const w = quick ? 62 : P.goal ? 30 : 27; const z = quick ? 1 : P.goal ? 0.6 : 0.82;
        const a = -w * w * (P.t - P.goal) - 2 * z * w * P.v; P.v += a * h; P.t += P.v * h;
        if (P.t < 0) { P.t = 0; P.v = 0; }
        P.t = Math.min(P.t, 1.14);
      }
      if (!quick) for (const L of items) { if (L.hop || L.hv) { const a = -1400 * L.hop - 2 * 0.28 * 37 * L.hv; L.hv += a * h; L.hop += L.hv * h; } }
    }
    const touched = new Set();
    items.forEach((L) => { L.next = { sig: 1, press: 0, dim: 0, lit: 0 }; });
    for (const P of caps) {
      const moving = Math.abs(P.t - P.goal) > 0.002 || Math.abs(P.v) > 0.02;
      if (!moving) { const jump = P.t !== P.goal; P.t = P.goal; P.v = 0; if (jump) place(P, P.goal ? 1 : 0); } else busy = true;
      const c = clamp((P.t - 0.12) / 0.88, 0, 1);
      if (P.drawn !== P.t || moving) { place(P, c); P.drawn = P.t; }
      if (P.t > 0 || moving) {
        if (P.swings.length) P.swings.forEach((s) => {
          const N = items[s.i].next; N.sig = Math.min(N.sig, 1 - (1 - SWING) * P.t); touched.add(s.i);
          N.dim = Math.max(N.dim, 100 * clamp(P.t, 0, 1)); N.lit = Math.max(N.lit, quick ? 0 : clamp(Math.abs(P.v) / 24, 0, 1) * 22);
          items[s.i].hinge = s.hinge;
        });
        else P.owners.forEach((i) => { items[i].next.press = Math.max(items[i].next.press, clamp(P.t, 0, 1)); touched.add(i); });
      }
    }
    items.forEach((L, i) => {
      const n = L.next; const hopping = Math.abs(L.hop) > 0.01 || Math.abs(L.hv) > 0.5;
      if (hopping) busy = true; else { L.hop = 0; L.hv = 0; }
      if (L.sig !== n.sig || L.press !== n.press || L.dim !== n.dim || L.lit !== n.lit || hopping || touched.has(i) || L.wasHop) {
        L.sig = n.sig; L.press = n.press; L.dim = n.dim; L.lit = n.lit; L.wasHop = hopping; paint(L);
      }
    });
    if (busy && seen) loopFrame = requestAnimationFrame(tick);
  }

  // ---------------------------------------------------------------- driving it
  function pump() {
    pumpFrame = 0; if (!gen || gone) return;
    budget.t = now() + 4; let r;
    do { r = gen.next(); } while (!r.done && now() < budget.t);
    if (r.done) gen = null; else pumpFrame = requestAnimationFrame(pump);
  }
  function begin() {
    job++; cancelAnimationFrame(pumpFrame); pumpFrame = 0; gen = null; clearTimeout(wait); wait = 0;
    clearCaps();
    if (!ready || !W || !H || !font?.ok) return;
    gen = compute(job); pump();
  }
  function refresh(soon) {
    if (!ready) return;
    strip = 0; layout();
    job++; cancelAnimationFrame(pumpFrame); gen = null; clearTimeout(wait); clearCaps();
    if (soon) begin(); else wait = setTimeout(begin, 140);
  }
  // On a page whose accent sits too close to its surface the letters go a step darker or lighter, just enough to read; the colour stays as strong as it was
  const dab = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const light = (css) => {
    dab.fillStyle = '#010203'; dab.fillStyle = css; if (dab.fillStyle === '#010203') return null; dab.fillRect(0, 0, 1, 1);
    const [r, g, b] = [...dab.getImageData(0, 0, 1, 1).data].map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  function lift() {
    const cs = getComputedStyle(root); const grounds = [light(cs.backgroundColor), light(cs.getPropertyValue('--far').trim())].filter((g) => g !== null); // the ground gets darker towards the far corner
    const way = grounds[0] > 0.18 ? -1 : 1;
    for (let k = 0; k <= 0.24; k += 0.015) { root.style.setProperty('--lift', (k * way).toFixed(3)); const l = light(getComputedStyle(word).color); if (l === null || grounds.every((g, i) => (Math.max(l, g) + 0.05) / (Math.min(l, g) + 0.05) >= (i ? 2.6 : 3.05))) return; }
  }
  function start() {
    if (gone) return;
    lift();
    W = root.offsetWidth; H = root.offsetHeight; readFont(); readSentences();
    if (!font.ok) return;
    ready = true; build(); layout(); begin();
  }
  const sizer = new ResizeObserver(() => {
    const w = root.offsetWidth; const h = root.offsetHeight; if (w === W && h === H) return;
    W = w; H = h; if (ready) refresh(false);
  });
  sizer.observe(root);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && caps.some((c) => c.goal || c.t)) run(); });
  sight.observe(root);
  const fonts = [`400 100px ${FACE}`, `${WEIGHT} 14px ${TEXT}`];
  const arrive = () => (document.fonts ? Promise.all(fonts.map((f) => document.fonts.load(f))).then(start, start) : start());
  arrive();
  document.fonts?.addEventListener('loadingdone', () => { if (ready && !gone) { readFont(); items.forEach((it) => { it.g = glyph(it.ch); }); refresh(true); } }, { signal: off.signal });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') caps.forEach(shut); }, { signal: off.signal });

  return {
    update(next) {
      o = { ...o, ...next }; lift();
      if (!ready) return;
      const bridged = !word.querySelector('.mt-tucked-captions__spoken');
      if (bridged) { title = word.textContent.trim() || title; build(); }
      if (source.textContent !== said) readSentences();
      W = root.offsetWidth; H = root.offsetHeight; refresh(true);
    },
    destroy() {
      gone = true; off.abort(); sizer.disconnect(); sight.disconnect(); clearTimeout(wait); cancelAnimationFrame(pumpFrame); cancelAnimationFrame(loopFrame); gen = null;
      word.removeAttribute('data-built'); word.textContent = title; notes.replaceChildren(); caps = []; items = [];
    },
  };
}
