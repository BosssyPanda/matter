const COLS = 12;
const ROWS = 8;
const MOST_LETTERS = 100;
const LAYOUTS = {
  loose: { a: [6, 0, 5, 4], b: [3, 2, 4, 6], text: [0, 0, 4], action: [9, 7], row: 3 },
  even: { a: [5, 0, 7, 5], b: [2, 2, 5, 6], text: [0, 0, 4], action: [9, 7], row: 3 },
  tight: { a: [4, 0, 8, 6], b: [1, 2, 6, 6], text: [0, 0, 3], action: [9, 7], row: 3 },
};
/** How much the block around it is being stretched right now (1 at rest). Measured widths of words are divided by it. */
const stretchOf = (el) => el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
// A pull that gets harder the further it goes past a limit.
const stretch = (v, lo, hi) => (v < lo ? lo - 0.55 * (1 - Math.exp(-(lo - v) / 0.55)) : v > hi ? hi + 0.55 * (1 - Math.exp(-(v - hi) / 0.55)) : v);
const WORD = { a: 'First picture', b: 'Second picture' };

export function mount(root, options = {}) {
  let o = { mirror: false, density: 'Even', ...options };
  const cls = 'mt-shifted-plates';
  const q = (s) => root.querySelector(`.${cls}__${s}`);
  const titleBox = q('title');
  const titleWords = titleBox.querySelector('span');
  const status = q('status');
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const sig = { signal: off.signal };
  const set = (k, v) => root.style.setProperty(k, String(v));
  const touched = new Set();
  const put = (k, v) => { touched.add(k); set(k, v); };

  let source = titleWords.textContent.replace(/\s+/g, ' ').trim();
  const original = source;
  let metrics = null; let face = ''; let lastSig = ''; let seen = false; let entered = false; let gone = false;
  let finals = []; let unit = 100; let paperLight = true; let frame = 0;

  const measure = document.createElement('span');
  measure.className = `${cls}__measure`; measure.setAttribute('aria-hidden', 'true');
  titleBox.append(measure);

  const plates = {};
  for (const key of ['a', 'b']) {
    const el = q(`plate--${key}`);
    plates[key] = { key, el, img: el.querySelector('img'), light: false, tag: q(`tag--${key}`).querySelector('span'), x: 0, y: 0, w: 1, h: 1, drag: null };
  }
  const other = (p) => plates[p.key === 'a' ? 'b' : 'a'];

  const layout = () => LAYOUTS[String(o.density).toLowerCase()] || LAYOUTS.even;

  // Runs fn with every transition off, so the result shows at once, then lets later changes move again.
  function quiet(fn) {
    root.setAttribute('data-quiet', '');
    fn();
    void getComputedStyle(root).getPropertyValue('--mt-sp-ax');
    void titleBox.offsetWidth;
    root.removeAttribute('data-quiet');
  }

  const cols = (p) => (p.w === 1 ? `col ${p.x + 1}` : `cols ${p.x + 1} to ${p.x + p.w}`);
  const rowsOf = (p) => (p.h === 1 ? `row ${p.y + 1}` : `rows ${p.y + 1} to ${p.y + p.h}`);
  function label(p, x = p.x, y = p.y) {
    const cx = Math.round(x); const cy = Math.round(y);
    const t = `cols ${cx + 1}-${cx + p.w}  rows ${cy + 1}-${cy + p.h}`;
    if (p.tag.textContent !== t) p.tag.textContent = t;

  }
  function draw(p, x = p.x, y = p.y) {
    put(`--mt-sp-${p.key}x`, x); put(`--mt-sp-${p.key}y`, y);
    put(`--mt-sp-${p.key}w`, p.w); put(`--mt-sp-${p.key}h`, p.h);
  }
  const announce = (p) => { status.textContent = `${WORD[p.key]}: ${cols(p)}, ${rowsOf(p)}.`; };

  // Where a picture may go: inside the grid, and still sharing at least one whole unit with the other picture.
  function limits(p) {
    const t = other(p);
    return {
      xmin: Math.max(0, t.x - p.w + 1), xmax: Math.min(COLS - p.w, t.x + t.w - 1),
      ymin: Math.max(0, t.y - p.h + 1), ymax: Math.min(ROWS - p.h, t.y + t.h - 1),
    };
  }

  function arrange() {
    const L = layout(); const mir = !!o.mirror;
    for (const p of Object.values(plates)) {
      const [x, y, w, h] = L[p.key];
      Object.assign(p, { x: mir ? COLS - x - w : x, y, w, h });
      draw(p); label(p);
    }
    const [tx, ty, tw] = L.text; const [kx, ky] = L.action;
    put('--mt-sp-px', mir ? COLS - tx - tw : tx); put('--mt-sp-py', ty); put('--sp-pw', tw);
    put('--mt-sp-sd', mir ? -1 : 1);
    put('--mt-sp-kx', mir ? COLS - kx : kx); put('--mt-sp-ky', ky); put('--mt-sp-ks', mir ? 1 : 0);
  }

  // ---- the title: lines chosen so the biggest letters that fit are used; lines sit on whole units ----
  function readFont() {
    const cs = getComputedStyle(titleBox);
    const key = `${cs.fontFamily}|${cs.fontWeight}`;
    if (metrics && face === key) return;
    face = key;
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = `${cs.fontWeight} 200px ${cs.fontFamily}`;
    const h = pen.measureText('H');
    metrics = { cap: (h.actualBoundingBoxAscent || 140) / 200, asc: (h.fontBoundingBoxAscent || 190) / 200, desc: (h.fontBoundingBoxDescent || 50) / 200 };
  }
  const widths = new Map();
  function em(s) {
    if (widths.has(s)) return widths.get(s);
    measure.textContent = s;
    const w = measure.getBoundingClientRect().width / 100 / stretchOf(root);
    widths.set(s, w);
    return w;
  }

  function lines(W, H, m, u) {
    const avail = W - 2 * m;
    const fmin = clamp(avail * 0.05, 20, 64);
    const space = em(' ') || 0.3;
    let toks = source.split(' ').filter(Boolean);
    let left = MOST_LETTERS; toks = toks.filter((t) => { if (left <= 0) return false; left -= t.length; return true; });
    // A word too long for the box at the smallest size is broken into pieces rather than shrunk to nothing.
    const parts = [];
    for (const t of toks) {
      const chars = [...t];
      if (em(t) * fmin <= avail) { parts.push(t); continue; }
      let from = 0;
      while (from < chars.length) { let n = chars.length - from; while (n > 1 && em(chars.slice(from, from + n).join('')) * fmin > avail) n--; parts.push(chars.slice(from, from + n).join('')); from += n; }
    }
    const n = parts.length; const lh = 0.86;
    const w = parts.map((t) => em(t));
    const span = (i, j) => { let s = 0; for (let k = i; k < j; k++) s += w[k]; return s + (j - i - 1) * space; };
    let best = null;
    const tryCuts = (cuts) => {
      const edges = [0, ...cuts, n]; const ls = [];
      for (let k = 0; k < edges.length - 1; k++) ls.push({ i: edges[k], j: edges[k + 1], e: span(edges[k], edges[k + 1]) });
      const widest = Math.max(...ls.map((l) => l.e));
      const f = Math.min(avail / widest, (H * 0.6) / (metrics.cap + (ls.length - 1) * lh));
      const mean = ls.reduce((a, l) => a + l.e, 0) / ls.length;
      const spread = ls.reduce((a, l) => a + (l.e - mean) ** 2, 0);
      if (!best || f > best.f * 1.015 || (f > best.f * 0.985 && (ls.length < best.ls.length || (ls.length === best.ls.length && spread < best.spread)))) best = { f, ls, spread };
    };
    const most = Math.min(4, n);
    for (let c = 0; c < most; c++) {
      const pick = (from, left2, acc) => { if (!left2) { tryCuts(acc); return; } for (let i = from; i < n; i++) pick(i + 1, left2 - 1, [...acc, i]); };
      if (c === 0) tryCuts([]); else pick(1, c, []);
    }
    const f = best.f;
    return { f, lh, avail, rows: best.ls.map((l) => ({ text: parts.slice(l.i, l.j).join(' '), e: l.e })) };
  }

  function titleLayout() {
    const W = root.clientWidth; const H = root.clientHeight;
    if (!W || !H) return;
    readFont();
    if (!source) { titleWords.replaceChildren(); lastSig = ''; finals = []; return; }
    const u = W / COLS; const v = H / ROWS; const m = clamp(W * 0.017, 10, 26);
    const r = lines(W, H, m, u);
    const mir = !!o.mirror;
    const fit = Math.max(8, r.f);
    const extent = (metrics.cap + (r.rows.length - 1) * r.lh) * fit;
    // the top of the capitals sits on a row line, unless the block would run off the bottom
    let capTop = layout().row * v;
    capTop = clamp(Math.min(capTop, H - m - extent), Math.max(m, (metrics.asc - metrics.cap) * fit), H - metrics.desc * fit - extent);
    const inLine = ((r.lh - (metrics.asc + metrics.desc)) / 2 + (metrics.asc - metrics.cap)) * fit;
    put('--sp-top', `${(capTop - inLine).toFixed(2)}px`);
    titleBox.style.fontSize = `${fit.toFixed(3)}px`;
    titleBox.style.lineHeight = String(r.lh);
    titleBox.style.setProperty('--ox', '0px');
    const key = r.rows.map((l) => l.text).join('|');
    const fresh = key !== lastSig || !titleWords.querySelector(`.${cls}__line`);
    if (fresh) {
      titleWords.replaceChildren();
      r.rows.forEach((l, k) => { const s = document.createElement('span'); s.className = `${cls}__line`; s.textContent = k < r.rows.length - 1 ? `${l.text} ` : l.text; titleWords.append(s); });
      lastSig = key;
    }
    finals = [...titleWords.querySelectorAll(`.${cls}__line`)].map((node, k) => {
      const wpx = r.rows[k].e * fit; const slack = r.avail - wpx;
      const push = r.rows.length > 1 && k % 2 === 0 ? slack : 0;
      return { node, x: mir ? m + r.avail - push - wpx : m + push };
    });
    unit = u;
    finals.forEach(({ node, x }) => { node.style.transitionDelay = '0ms'; node.style.setProperty('--mt-sp-lx', `${x.toFixed(2)}px`); });
    if (!entered && !calm.matches) slipLines();
  }
  function slipLines() {
    finals.forEach(({ node, x }, k) => { node.style.transitionDelay = '0ms'; node.style.setProperty('--mt-sp-lx', `${(x + (k % 2 ? -1 : 1) * unit * 0.55).toFixed(2)}px`); });
  }

  const lum = (r, g, b) => { const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  // How light a picture is on average decides which colour the title takes on it.
  function lightOf(img) {
    try {
      if (!img.complete || !img.naturalWidth) return false;
      const c = document.createElement('canvas'); c.width = 24; c.height = 24;
      const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, 24, 24);
      const d = g.getImageData(0, 0, 24, 24).data; let s = 0;
      for (let i = 0; i < d.length; i += 4) s += lum(d[i], d[i + 1], d[i + 2]);
      return s / 576 > 0.29;
    } catch { return false; }
  }
  function colours() {
    const raw = getComputedStyle(root).getPropertyValue('--paper').trim() || '#f1e400';
    pen.fillStyle = '#f1e400'; pen.fillStyle = raw; pen.fillRect(0, 0, 1, 1);
    const [r, g, b] = pen.getImageData(0, 0, 1, 1).data;
    paperLight = lum(r, g, b) > 0.2;
    const dark = paperLight ? 'var(--paper)' : '#f1e400';
    const light = 'var(--spot)';
    for (const p of Object.values(plates)) p.light = lightOf(p.img);
    put('--c-a', plates.a.light ? light : dark); put('--c-b', plates.b.light ? light : dark);
    put('--c-o', plates.a.light && plates.b.light ? light : dark);
  }

  // ---- moving the pictures ----
  const grid = () => ({ u: root.clientWidth / COLS, v: root.clientHeight / ROWS });
  const marks = new Set();
  const mark = () => { if (marks.size) root.setAttribute('data-drag', [...marks].join(' ')); else root.removeAttribute('data-drag'); };

  function move(p, e) {
    const d = p.drag; if (!d || e.pointerId !== d.id) return;
    const { u, v } = grid(); const lim = limits(p);
    d.fx = stretch(d.x0 + (e.clientX - d.sx) / u, lim.xmin, lim.xmax);
    d.fy = stretch(d.y0 + (e.clientY - d.sy) / v, lim.ymin, lim.ymax);
    const now = performance.now(); const dt = Math.max(8, now - d.t);
    d.vx = d.vx * 0.6 + (((e.clientX - d.px) / u) / dt) * 1000 * 0.4;
    d.vy = d.vy * 0.6 + (((e.clientY - d.py) / v) / dt) * 1000 * 0.4;
    d.px = e.clientX; d.py = e.clientY; d.t = now;
    draw(p, d.fx, d.fy); label(p, d.fx, d.fy);
  }
  function drop(p, e) {
    const d = p.drag; if (!d || (e && e.pointerId !== d.id)) return;
    p.drag = null;
    const lim = limits(p);
    p.x = clamp(Math.round(d.fx + clamp(d.vx, -6, 6) * 0.1), lim.xmin, lim.xmax);
    p.y = clamp(Math.round(d.fy + clamp(d.vy, -6, 6) * 0.1), lim.ymin, lim.ymax);
    try { p.el.releasePointerCapture(d.id); } catch { /* already released */ }
    p.el.classList.remove('is-held'); marks.delete(p.key); mark();
    draw(p); label(p); announce(p);
  }

  for (const p of Object.values(plates)) {
    p.el.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || p.drag) return;
      p.drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: p.x, y0: p.y, fx: p.x, fy: p.y, vx: 0, vy: 0, px: e.clientX, py: e.clientY, t: performance.now() };
      p.el.setPointerCapture(e.pointerId);
      p.el.classList.add('is-held'); marks.add(p.key); mark();
    }, sig);
    p.el.addEventListener('pointermove', (e) => move(p, e), sig);
    p.el.addEventListener('pointerup', (e) => drop(p, e), sig);
    p.el.addEventListener('pointercancel', (e) => drop(p, e), sig);
    p.el.addEventListener('lostpointercapture', (e) => drop(p, e), sig);
    p.el.addEventListener('keydown', (e) => {
      const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (!step && e.key !== 'Escape' && e.key !== 'Home') return;
      e.preventDefault();
      if (step) { const lim = limits(p); p.x = clamp(p.x + step[0], lim.xmin, lim.xmax); p.y = clamp(p.y + step[1], lim.ymin, lim.ymax); } else { const [x, y] = layout()[p.key]; p.x = o.mirror ? COLS - x - p.w : x; p.y = y; }
      draw(p); label(p); announce(p);
    }, sig);
  }

  // ---- arriving: the pictures land a little out of line, then settle into the grid ----
  const slip = { a: [0.8, -0.55], b: [-0.6, 0.65] };
  function crooked() {
    for (const p of Object.values(plates)) { draw(p, p.x + slip[p.key][0], p.y + slip[p.key][1]); p.el.classList.add('is-fresh'); }
    slipLines();
  }
  function settle() {
    for (const p of Object.values(plates)) { p.el.classList.remove('is-fresh'); draw(p); }
    finals.forEach(({ node, x }, k) => { node.style.transitionDelay = `${60 + k * 70}ms`; node.style.setProperty('--mt-sp-lx', `${x.toFixed(2)}px`); });
  }
  function enter() {
    if (entered || gone) return; entered = true;
    settle();
  }

  arrange(); colours();
  titleLayout();
  if (!calm.matches) quiet(() => { crooked(); });

  const look = new IntersectionObserver((list) => {
    if (list.some((x) => x.isIntersecting) && !seen) { seen = true; requestAnimationFrame(() => { if (!gone) enter(); }); }
  });
  look.observe(root);
  for (const p of Object.values(plates)) p.img.addEventListener('load', () => colours(), sig);

  let lastW = root.clientWidth; let lastH = root.clientHeight;
  const watch = new ResizeObserver(() => {
    if (root.clientWidth === lastW && root.clientHeight === lastH) return;
    lastW = root.clientWidth; lastH = root.clientHeight;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => quiet(() => titleLayout()));
  });
  watch.observe(root);
  const refit = () => { widths.clear(); metrics = null; quiet(() => titleLayout()); };
  if (document.fonts) { document.fonts.ready.then(() => { if (!gone) refit(); }); document.fonts.addEventListener('loadingdone', refit, sig); }

  root.querySelector(`.${cls}__action`).addEventListener('click', () => { if (!calm.matches) api.replay(); }, sig);

  const api = {
    update(next = {}) {
      const was = `${o.mirror}|${o.density}`;
      o = { ...o, ...next };
      // The page may have swapped the words (the bridge writes plain text into the title) or the palette.
      if (!titleWords.querySelector(`.${cls}__line`)) { source = titleWords.textContent.replace(/\s+/g, ' ').trim(); lastSig = ''; }
      colours();
      if (`${o.mirror}|${o.density}` !== was) arrange();
      else for (const p of Object.values(plates)) label(p);
      widths.clear(); metrics = null;
      if (!entered) { quiet(() => titleLayout()); return; }
      titleLayout();
    },
    replay() {
      if (gone) return;
      quiet(() => { crooked(); });
      entered = false; enter();
    },
    destroy() {
      gone = true;
      off.abort(); look.disconnect(); watch.disconnect();
      cancelAnimationFrame(frame);
      document.fonts?.removeEventListener('loadingdone', refit);
      titleWords.textContent = source === original ? original : source;
      measure.remove();
      for (const k of touched) root.style.removeProperty(k);
      for (const p of Object.values(plates)) { p.el.classList.remove('is-held', 'is-fresh'); p.tag.textContent = ''; }
      titleBox.style.removeProperty('font-size'); titleBox.style.removeProperty('line-height'); titleBox.style.removeProperty('--ox');
      root.removeAttribute('data-drag'); root.removeAttribute('data-quiet');
      status.textContent = '';
    },
  };
  return api;
}
