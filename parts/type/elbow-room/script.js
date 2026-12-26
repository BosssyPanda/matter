const WIDTHS = [50, 75, 100, 125, 150];
const STRETCH = ['ultra-condensed', 'condensed', 'normal', 'expanded', 'extra-expanded'];
const WEIGHTS = [350, 625, 900];
const FACE = '"Anybody", sans-serif';
const FLOOR = 0.5;
const MOST_WORDS = 12;
const MOST_LETTERS = 80;
const mix = (a, b, t) => a + (b - a) * t;
/** How much the block around it is being stretched right now (1 at rest). Measured widths of words are divided by it. */
const stretchOf = (el) => el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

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
  let o = { push: 70, reach: 35, gap: 12, ...options };
  const words = root.querySelector('.mt-elbow-room__words');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  let source = words.textContent.trim(); let items = []; let rows = []; let cap = 0.7; let top = 0.15;
  let frame = 0; let seen = true; let gone = false; let planned = '';
  const home = { x: 0.24, y: 0.3 };
  const at = { ...home }; const aim = { ...home };

  // Reads, once per text, how wide every letter is at five widths and three weights, and where its ink starts and ends inside that width.
  function measure() {
    source = (words.querySelector('.mt-elbow-room__spoken') ? source : words.textContent.trim()) || 'Type';
    const list = source.split(/\s+/).slice(0, MOST_WORDS);
    let left = MOST_LETTERS; const made = [];
    list.forEach((w) => {
      const chars = [...w].slice(0, Math.max(0, left)); left -= chars.length; if (!chars.length) return;
      if (made.length) made.push({ space: true, el: null, ch: '\u00a0', sx: 1 });
      chars.forEach((c) => {
        const s = document.createElement('span'); s.className = 'mt-elbow-room__letter'; s.setAttribute('aria-hidden', 'true'); s.textContent = c.toUpperCase();
        made.push({ space: false, el: s, ch: c.toUpperCase(), sx: 1 });
      });
    });
    const spoken = document.createElement('span'); spoken.className = 'mt-elbow-room__spoken'; spoken.textContent = source;
    const probe = document.createElement('span'); probe.className = 'mt-elbow-room__letter'; probe.setAttribute('aria-hidden', 'true'); probe.textContent = '\u00a0';
    words.replaceChildren(spoken, probe, ...made.filter((m) => m.el).map((m) => m.el));
    const spans = made.map((m) => m.el || probe); const st = stretchOf(root);
    spans.forEach((s) => { s.style.fontSize = '200px'; });
    made.forEach((m) => { m.a = []; m.l = []; m.r = []; });
    const pen = document.createElement('canvas').getContext('2d');
    for (const g of WEIGHTS) for (let wi = 0; wi < WIDTHS.length; wi++) {
      spans.forEach((s) => { s.style.fontVariationSettings = `"wdth" ${WIDTHS[wi]}, "wght" ${g}`; });
      pen.font = `${g} 200px ${FACE}`; pen.fontStretch = STRETCH[wi];
      made.forEach((m, i) => {
        const a = spans[i].getBoundingClientRect().width / 200 / st; m.a.push(a);
        if (m.space) { m.l.push(0); m.r.push(0); return; }
        const t = inkOf(pen, m.ch); const k = t.width > 0 ? (a * 200) / t.width : 1;
        m.l.push(Math.max(0, (-t.actualBoundingBoxLeft / 200) * k)); m.r.push(Math.max(0, ((t.width - t.actualBoundingBoxRight) / 200) * k));
      });
    }
    probe.remove();
    pen.font = `900 200px ${FACE}`; pen.fontStretch = 'normal';
    const box = pen.measureText('H'); cap = (box.actualBoundingBoxAscent || 140) / 200;
    const f = (box.fontBoundingBoxAscent + box.fontBoundingBoxDescent) / 200; top = box.fontBoundingBoxAscent / 200 + (1 - f) / 2 - cap;
    items = made; rows = []; planned = '';
  }
  // A measured value for a place on the width scale (0 to 4) and a weight share (0 to 1).
  const grid = (v, k, g) => {
    const i = Math.min(3, Math.max(0, Math.floor(k))); const u = clamp(k - i, 0, 1); const p = clamp(g, 0, 1) * 2; const j = Math.min(1, Math.floor(p));
    const row = (n) => mix(v[n * 5 + i], v[n * 5 + i + 1], u); return mix(row(j), row(j + 1), p - j);
  };
  // What a letter really takes up in a line: its ink, without the empty margins the typeface keeps either side.
  const ink = (m, k, g) => (m.space ? grid(m.a, k, g) : grid(m.a, k, g) - grid(m.l, k, g) - grid(m.r, k, g));
  const plain = (m) => ink(m, 2, 0.55);

  // Chooses where the lines break, so letters of normal proportion already come close to filling the box.
  function plan(W, H, gap) {
    const key = `${W}|${H}|${gap}`; if (key === planned && rows.length) return; planned = key;
    const parts = []; let cut = [];
    items.forEach((m) => { if (m.space) { parts.push(cut); cut = []; } else cut.push(m); }); parts.push(cut);
    const n = parts.length; const space = items.find((m) => m.space);
    const em = parts.map((p) => p.reduce((a, m) => a + plain(m), 0)); const sp = space ? plain(space) : 0;
    let best = null;
    for (let mask = 0; mask < (1 << (n - 1)); mask++) {
      const lines = []; let from = 0;
      for (let j = 0; j < n; j++) if (j === n - 1 || (mask >> j) & 1) { lines.push([from, j]); from = j + 1; }
      let need = gap * (lines.length - 1); const tall = [];
      for (const [a, b] of lines) {
        let width = sp * (b - a); let count = b - a;
        for (let j = a; j <= b; j++) { width += em[j]; count += parts[j].length; }
        const h = ((W - gap * (count - 1)) * cap) / width; tall.push(Math.log(h)); need += h;
      }
      // Fill the height, and prefer lines of similar size: one giant line over one tiny line is not a headline.
      const mean = tall.reduce((x, y) => x + y, 0) / tall.length; const spread = Math.sqrt(tall.reduce((x, y) => x + (y - mean) ** 2, 0) / tall.length);
      const score = Math.abs(Math.log(need / H)) + 0.012 * lines.length + 0.9 * spread;
      if (!best || score < best.score) best = { score, lines };
    }
    rows = best.lines.map(([a, b]) => {
      const row = []; for (let j = a; j <= b; j++) { if (j > a) row.push(space); row.push(...parts[j]); }
      return row;
    });
  }

  function place() {
    const W = words.clientWidth; const H = words.clientHeight; if (!W || !H || !items.length) return;
    if (items.some((m) => !m.space && !m.a[0])) measure(); // first measured while it was hidden: every letter was 0 wide
    const push = o.push / 100; const reach = o.reach / 100; const gap = Number(o.gap);
    plan(W, H, gap);
    const near = (d) => Math.exp(-(d * d) / (2 * reach * reach));
    const mids = rows.map((_, r) => (r + 0.5) / rows.length);
    // A line's own share of the height is what its letters need to fill the width at normal proportions.
    const natural = rows.map((row) => ((W - gap * (row.length - 1)) * cap) / row.reduce((a, m) => a + plain(m), 0));
    const shares = natural.map((h, r) => h * (1 + push * 1.15 * near(mids[r] - at.y))); const sum = shares.reduce((a, b) => a + b, 0);
    const lay = []; let y = 0;
    // First every letter gets its size, width and weight from the measured table.
    rows.forEach((row, r) => {
      const lift = near(mids[r] - at.y);
      const room = W - gap * (row.length - 1);
      const pull = row.map((m, i) => (m.space ? 0 : push * near((i + 0.5) / row.length - at.x) * (0.35 + 0.65 * lift)));
      // Words too short for a tall box would need letters squeezed past what the typeface can do: the line stays as tall as its narrowest sensible letters allow, and the block is centred.
      let size = (((H - gap * (rows.length - 1)) * shares[r]) / sum) / cap;
      const tight = row.reduce((a, m) => a + ink(m, FLOOR, 0.3) * size, 0); if (tight > room) size *= room / tight;
      const h = size * cap;
      // Finds the width every letter would have if none were pulled, so that the total is exactly the room; pulled letters then sit above it.
      const fit = (u) => {
        const pl = pull.map((p) => p * u); const wt = pl.map((p) => Math.min(1, 0.3 + p * 0.9)); let lo = -5; let hi = 6;
        for (let q = 0; q < 22; q++) { const b = (lo + hi) / 2; const w = row.reduce((a, m, i) => a + ink(m, clamp(b + pl[i] * 3, 0, 4), wt[i]) * size, 0); if (w > room) hi = b; else lo = b; }
        return { lo, pl, wt };
      };
      // When the pull would squeeze the other letters below the narrowest sensible width, it is eased off just enough, never past that.
      let best = fit(1);
      if (best.lo < FLOOR) { let a = 0; let z = 1; best = fit(0); for (let q = 0; q < 9; q++) { const mid = (a + z) / 2; const f = fit(mid); if (f.lo >= FLOOR) { a = mid; best = f; } else z = mid; } }
      const weight = best.wt; const k = row.map((_, i) => clamp(best.lo + best.pl[i] * 3, 0, 4));
      row.forEach((m, i) => {
        if (!m.el) return;
        m.el.style.fontSize = `${size.toFixed(2)}px`;
        m.el.style.fontVariationSettings = `"wdth" ${(50 + k[i] * 25).toFixed(1)}, "wght" ${Math.round(mix(350, 900, weight[i]))}`;
      });
      lay.push({ row, y, size, k, weight, room }); y += h + gap;
    });
    const free = Math.max(0, (H - (y - gap)) / 2); lay.forEach((L) => { L.y += free; });
    // Then the widths the browser really set are read once, and each line is stretched by the last few per cent so its ink meets both edges exactly.
    const st = stretchOf(root);
    lay.forEach((L) => { L.real = L.row.map((m) => (m.el ? m.el.getBoundingClientRect().width / m.sx / st : 0)); });
    lay.forEach(({ row, y: from, size, k, weight, room, real }) => {
      const lb = row.map((m, i) => (m.el ? grid(m.l, k[i], weight[i]) * size : 0));
      const rb = row.map((m, i) => (m.el ? grid(m.r, k[i], weight[i]) * size : 0));
      const own = row.map((m, i) => (m.el ? real[i] - lb[i] - rb[i] : grid(m.a, k[i], weight[i]) * size));
      const fix = room / own.reduce((a, b) => a + b, 0);
      let x = 0;
      row.forEach((m, i) => {
        if (m.el) { m.sx = fix; m.el.style.transform = `translate(${(x - lb[i] * fix).toFixed(2)}px, ${(from - top * size).toFixed(2)}px) scaleX(${fix.toFixed(4)})`; }
        x += own[i] * fix + gap;
      });
    });
  }
  function tick() {
    at.x = mix(at.x, aim.x, 0.2); at.y = mix(at.y, aim.y, 0.2);
    const still = Math.abs(at.x - aim.x) + Math.abs(at.y - aim.y) < 0.0008;
    if (still) Object.assign(at, aim);
    place(); frame = still || !seen ? 0 : requestAnimationFrame(tick);
  }
  const run = () => { if (!frame && seen) frame = requestAnimationFrame(tick); };
  const on = (type, fn) => root.addEventListener(type, fn, { signal: off.signal });
  on('pointermove', (e) => { if (calm.matches) return; const r = words.getBoundingClientRect(); aim.x = clamp((e.clientX - r.x) / r.width, 0, 1); aim.y = clamp((e.clientY - r.y) / r.height, 0, 1); run(); });
  on('pointerleave', () => { if (!calm.matches) { Object.assign(aim, home); run(); } });
  const size = new ResizeObserver(place); size.observe(words);
  const sight = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) run(); }); sight.observe(root);
  // Measure now, and again once the typeface has arrived: a late font changes every width.
  const start = () => { if (!gone) { measure(); place(); } };
  const arrive = () => document.fonts?.load(`900 100px ${FACE}`).then(start, () => {});
  start(); arrive();
  document.fonts?.addEventListener('loadingdone', start, { signal: off.signal });

  return {
    update(next) {
      o = { ...o, ...next };
      if (!words.querySelector('.mt-elbow-room__letter')) { measure(); arrive(); }
      place();
    },
    destroy() { gone = true; off.abort(); size.disconnect(); sight.disconnect(); cancelAnimationFrame(frame); words.textContent = source; },
  };
}
