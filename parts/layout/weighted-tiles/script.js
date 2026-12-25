// Six tiles share one box. Each has a weight; the weights add up to 100 and the area of a tile is its weight.
// The division is a tree of cuts. The script solves it for the weights as they are this very frame, so area, equal gaps and numbers never disagree.
const NAMES = ['Title', 'First picture', 'Text', 'Action', 'Second picture', 'Kicker'];
const BASE = [30, 24, 15, 12, 10, 9];
const MIN = 5;
const MAX = 46;
const LEAD = 40;
const CROP = 0.085; // how much of the bottom of a numeral the tile edge takes
const LH = { title: 0.96, kicker: 0.96, action: 0.96, words: 1.22 };
const KIND = ['title', null, 'words', 'action', null, 'kicker'];
const MINFONT = 14;
const CYCLE = [1, 0, 2, 4, 3, 5];
// A tree: ['v', a, b] puts a left of b, ['h', a, b] puts a over b. Numbers are tiles.
const TREES = {
  land: ['v', ['h', 0, ['v', 2, 5]], ['h', 1, ['v', 4, 3]]],
  tall: ['h', 0, ['h', ['v', 1, 4], ['h', 2, ['v', 5, 3]]]],
  wide: ['v', 0, ['v', 1, ['v', 2, ['v', 4, ['v', 3, 5]]]]],
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;
const sum = (ids, a) => { let s = 0; for (const i of ids) s += a[i]; return s; };
/** How much the block around it is being stretched right now (1 at rest). */
const stretchOf = (el) => el.getBoundingClientRect().width / (el.offsetWidth || 1) || 1;

function compile(def) {
  let id = 0;
  const walk = (n) => {
    if (typeof n === 'number') return { leaf: n, ids: [n] };
    const a = walk(n[1]);
    const b = walk(n[2]);
    return { dir: n[0], a, b, ids: [...a.ids, ...b.ids], id: id++ };
  };
  const root = walk(def);
  root.count = id;
  return root;
}
const COMPILED = { land: compile(TREES.land), tall: compile(TREES.tall), wide: compile(TREES.wide) };

function place(n, x, y, w, h, g, e, rects, cuts) {
  if (n.leaf !== undefined) { rects[n.leaf] = [x, y, w, h]; return; }
  const sa = sum(n.a.ids, e);
  const sb = sum(n.b.ids, e);
  if (n.dir === 'v') {
    const av = Math.max(2, w - g);
    const wa = clamp(Math.round((av * sa) / (sa + sb)), 1, av - 1);
    cuts[n.id] = { dir: 'v', x, y, w, h, at: x + wa };
    place(n.a, x, y, wa, h, g, e, rects, cuts);
    place(n.b, x + wa + g, y, av - wa, h, g, e, rects, cuts);
  } else {
    const av = Math.max(2, h - g);
    const ha = clamp(Math.round((av * sa) / (sa + sb)), 1, av - 1);
    cuts[n.id] = { dir: 'h', x, y, w, h, at: y + ha };
    place(n.a, x, y, w, ha, g, e, rects, cuts);
    place(n.b, x, y + ha + g, w, av - ha, g, e, rects, cuts);
  }
}

/** Where every tile stands so that its area, gaps taken out, is exactly its share of all the tile area. */
function solve(tree, W, H, g, w) {
  const e = w.slice();
  let rects = [];
  let cuts = [];
  for (let it = 0; it < 10; it++) {
    rects = [];
    cuts = [];
    place(tree, 0, 0, W, H, g, e, rects, cuts);
    let total = 0;
    for (const r of rects) total += r[2] * r[3];
    let worst = 0;
    for (let i = 0; i < 6; i++) {
      const k = (w[i] / 100 * total) / Math.max(1, rects[i][2] * rects[i][3]);
      e[i] *= clamp(k, 0.5, 2);
      worst = Math.max(worst, Math.abs(k - 1));
    }
    if (worst < 0.0025) break;
  }
  return { rects, cuts };
}

/** Scale the weights of some tiles so that they add up to a new sum, keeping each one between MIN and MAX. */
function scaleTo(vals, ids, target) {
  const out = vals.slice();
  const free = ids.slice();
  let left = target;
  for (let n = 0; n < 8 && free.length; n++) {
    const base = free.reduce((s, i) => s + vals[i], 0);
    const k = left / base;
    let bad = false;
    for (const i of free.slice()) {
      const v = vals[i] * k;
      if (v < MIN || v > MAX) { out[i] = clamp(v, MIN, MAX); left -= out[i]; free.splice(free.indexOf(i), 1); bad = true; }
    }
    if (!bad) { free.forEach((i) => { out[i] = vals[i] * k; }); break; }
  }
  return out;
}
const ALL = [0, 1, 2, 3, 4, 5];
function setOne(vals, i, v) {
  const x = clamp(v, MIN, MAX);
  const out = scaleTo(vals, ALL.filter((j) => j !== i), 100 - x);
  out[i] = x;
  const s = out.reduce((a, b) => a + b, 0);
  return s === 100 ? out : out.map((n) => (n * 100) / s);
}
/** Whole numbers that still add up to 100 (largest remainder). */
function whole(vals) {
  const f = vals.map(Math.floor);
  let rest = Math.round(vals.reduce((a, b) => a + b, 0)) - f.reduce((a, b) => a + b, 0);
  vals.map((v, i) => [v - f[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { f[i]++; rest--; } });
  return f;
}

export function mount(root, options = {}) {
  const o = { ...options };
  const tilesEl = root.querySelector('.mt-weighted-tiles__tiles');
  const status = root.querySelector('.mt-weighted-tiles__status');
  const tiles = [];
  root.querySelectorAll('[data-tile]').forEach((el) => {
    const i = Number(el.dataset.tile);
    tiles[i] = {
      el,
      say: el.querySelector('[data-text]'),
      lines: el.querySelector('.mt-weighted-tiles__lines'),
      num: el.querySelector('.mt-weighted-tiles__num'),
      big: el.querySelector('.mt-weighted-tiles__big'),
      digits: el.querySelector('.mt-weighted-tiles__digits'),
      side: el.querySelector('.mt-weighted-tiles__side'),
      of: el.querySelector('.mt-weighted-tiles__of'),
      photo: el.querySelector('.mt-weighted-tiles__photo'),
      go: el.querySelector('.mt-weighted-tiles__go'),
      arrow: el.querySelector('.mt-weighted-tiles__arrow'),
      text: '', last: '', set: {},
    };
  });
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const { signal } = off;
  const made = [];
  const wcache = new Map();
  const probes = {};
  const M = { num2: 1.4, digit: 0.72, topOff: 0.1, capH: 0.72, A: 0.97, D: 0.25 };

  let W = 0; let H = 0; let g = 10; let treeKey = ''; let tree = null; let edges = [];
  let T = BASE.slice(); let cur = ALL.map(() => 100 / 6); let vel = ALL.map(() => 0);
  let shown = null; let morph = null; let layoutNow = null;
  let frame = 0; let last = 0; let seen = false; let gone = false; let fast = false; let cyclePos = 0;
  let drag = null; let lastDrag = -1e9; let intro = true;

  // ---- measuring words in the typeface that is really on the page ----
  function build() {
    const make = (cls, host) => { const s = document.createElement('span'); s.className = cls; s.setAttribute('aria-hidden', 'true'); host.append(s); made.push(s); return s; };
    probes.title = make('mt-weighted-tiles__lines mt-weighted-tiles__probe', tiles[0].el);
    probes.words = make('mt-weighted-tiles__lines mt-weighted-tiles__probe', tiles[2].el);
    probes.action = make('mt-weighted-tiles__lines mt-weighted-tiles__probe', tiles[3].el);
    probes.kicker = make('mt-weighted-tiles__lines mt-weighted-tiles__probe', tiles[5].el);
    probes.num = make('mt-weighted-tiles__big mt-weighted-tiles__probe', tiles[0].el);
  }
  const width = (kind, s) => {
    const k = `${kind}\u0001${s}`;
    let v = wcache.get(k);
    if (v === undefined) {
      const p = probes[kind];
      p.textContent = s;
      v = p.getBoundingClientRect().width / stretchOf(root) / 100;
      wcache.set(k, v);
    }
    return v;
  };
  function metrics() {
    wcache.clear();
    const cs = getComputedStyle(probes.num);
    const pen = document.createElement('canvas').getContext('2d');
    pen.font = `${cs.fontWeight} 100px ${cs.fontFamily}`;
    const z = pen.measureText('0');
    const h = pen.measureText('H');
    M.A = (z.fontBoundingBoxAscent || 97) / 100;
    M.D = (z.fontBoundingBoxDescent || 25) / 100;
    M.digit = (z.actualBoundingBoxAscent || 72) / 100;
    M.capH = (h.actualBoundingBoxAscent || 71) / 100;
    M.topOff = (1 - (M.A + M.D)) / 2 + M.A - M.digit;
    M.num2 = width('num', '00');
    tiles.forEach((t) => { t.set.digs = ''; });
  }
  const space = (kind) => Math.max(0.1, width(kind, 'x x') - width(kind, 'xx'));

  // ---- fitting words into a box ----
  function wrap(words, bw, kind, sp) {
    const lines = [];
    let cur = '';
    let cw = 0;
    const flush = () => { if (cur) lines.push(cur); cur = ''; cw = 0; };
    for (const word of words) {
      const ww = width(kind, word) * 1.012;
      if (ww > bw) {
        flush();
        let piece = '';
        let pw = 0;
        for (const ch of word) {
          const c = width(kind, ch) * 1.012;
          if (pw + c > bw && piece) { lines.push(piece); piece = ''; pw = 0; }
          piece += ch; pw += c;
        }
        cur = piece; cw = pw;
      } else if (!cur) { cur = word; cw = ww; } else if (cw + sp + ww <= bw) { cur += ` ${word}`; cw += sp + ww; } else { flush(); cur = word; cw = ww; }
    }
    flush();
    return lines;
  }
  function ellipsis(line, bw, kind) {
    let s = line;
    while (s.length > 1 && (width(kind, `${s}…`) * 1.012) > bw) s = s.slice(0, -1);
    return `${s.trimEnd()}…`;
  }
  /** The biggest type that puts all the words in the box, or the smallest type with a visible "…" when even that is not enough. */
  function fit(text, kind, rw, rh, maxF) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const lh = LH[kind];
    if (!words.length || rw < 24 || rh < MINFONT * 0.9) return { f: MINFONT, lines: [] };
    const sp = space(kind);
    const ok = (f) => { const L = wrap(words, rw / f, kind, sp); return L.length * lh * f <= rh + 0.5 ? L : null; };
    // a whole word is never broken while it can still be set at 14 px or more
    const widest = Math.max(...words.map((w) => width(kind, w))) * 1.012;
    const wholeWords = rw / widest >= MINFONT;
    if (!wholeWords) {
      // not even 14 px holds the longest word: keep every word whole, and show a visible "…" where one is cut
      const bw = rw / MINFONT;
      const cut = words.map((w) => (width(kind, w) * 1.012 > bw ? ellipsis(w, bw, kind) : w));
      const room = Math.max(1, Math.floor(rh / (MINFONT * lh)));
      const all = wrap(cut, bw, kind, space(kind));
      const lines = all.slice(0, room);
      if (all.length > room) lines[lines.length - 1] = ellipsis(lines[lines.length - 1], bw, kind);
      return { f: MINFONT, lines };
    }
    const top = Math.max(MINFONT, Math.min(maxF, rh / lh, (rw / widest) * 0.997));
    let f = top;
    let lines = ok(top);
    if (!lines) {
      lines = ok(MINFONT);
      if (!lines) {
        const all = wrap(words, rw / MINFONT, kind, sp);
        const room = Math.max(1, Math.floor(rh / (MINFONT * lh)));
        lines = all.slice(0, room);
        lines[lines.length - 1] = ellipsis(lines[lines.length - 1], rw / MINFONT, kind);
        return { f: MINFONT, lines };
      }
      let lo = MINFONT; let hi = top;
      for (let n = 0; n < 14; n++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
      f = lo; lines = ok(f);
    }
    if (lines.length > 1) {
      let lo = Math.min(rw / f, Math.max(...words.map((w) => width(kind, w) * 1.012)));
      let hi = rw / f;
      for (let n = 0; n < 12; n++) { const mid = (lo + hi) / 2; if (wrap(words, mid, kind, sp).length <= lines.length) hi = mid; else lo = mid; }
      lines = wrap(words, hi, kind, sp);
    }
    return { f, lines };
  }
  const capOff = (kind) => (LH[kind] - (M.A + M.D)) / 2 + M.A - M.capH;

  // ---- reading the words, the page colours and the size of the box ----
  function readTexts() { tiles.forEach((t, i) => { if (t.say) t.text = (t.say.textContent || '').replace(/\s+/g, ' ').trim(); if (KIND[i] === null) t.text = ''; }); }
  function dress() {
    const dressed = getComputedStyle(root).getPropertyValue('--mt-accent').trim() !== '';
    if (dressed) root.setAttribute('data-dressed', ''); else root.removeAttribute('data-dressed');
  }
  function pick(w, h) {
    const r = w / h;
    const was = treeKey;
    if (!was) return r > 2.7 ? 'wide' : r < 0.95 ? 'tall' : 'land';
    if (was === 'land') return r > 2.9 ? 'wide' : r < 0.88 ? 'tall' : 'land';
    if (was === 'wide') return r < 2.5 ? 'land' : 'wide';
    return r > 1.02 ? 'land' : 'tall';
  }
  function size() {
    const w = Math.round(root.clientWidth);
    const h = Math.round(root.clientHeight);
    if (w < 40 || h < 40) return false;
    W = w; H = h; g = Math.round(clamp(w * 0.0095, 6, 14));
    const key = pick(w, h);
    if (key !== treeKey) {
      if (treeKey && shown && !calm.matches) morph = { from: shown.map((r) => r.slice()), t: 0 };
      treeKey = key; tree = COMPILED[key];
      edges.forEach((ed) => ed.el.remove());
      edges = [];
      for (let n = 0; n < tree.count; n++) {
        const el = document.createElement('i');
        el.className = 'mt-weighted-tiles__edge';
        el.setAttribute('aria-hidden', 'true');
        el.dataset.node = String(n);
        tilesEl.append(el);
        edges.push({ el, at: 0, speed: 0, dir: '', set: {} });
      }
    }
    return true;
  }

  // ---- drawing one frame ----
  const put = (t, key, el, prop, val) => { const k = `${key}.${prop}`; if (t.set[k] !== val) { t.set[k] = val; el.style[prop] = val; } };
  function paint(i, r, shownWeight, v) {
    const t = tiles[i];
    const [x, y, w, h] = r.map(Math.round);
    put(t, 'tile', t.el, 'transform', `translate3d(${x}px,${y}px,0)`);
    put(t, 'tile', t.el, 'width', `${w}px`);
    put(t, 'tile', t.el, 'height', `${h}px`);
    const p = Math.round(clamp(Math.min(w, h) * 0.058, 9, 24));
    let fN = Math.min(((w - 2 * p) * 0.64) / M.num2, (h * 0.34) / M.digit);
    fN = Math.max(16, Math.min(fN, (h * 0.46) / (M.digit * (1 - CROP))));
    const box = Math.max(8, Math.round(M.digit * fN * (1 - CROP)));
    const label = String(shownWeight).padStart(2, '0');
    const pop = calm.matches ? 1 : 1 + clamp(v * 0.0075, -0.045, 0.085);
    const dw = width('num', label) * fN * pop;
    put(t, 'num', t.num, 'height', `${box + p}px`);
    put(t, 'big', t.big, 'left', `${p}px`);
    put(t, 'big', t.big, 'height', `${box}px`);
    put(t, 'big', t.big, 'width', `${Math.ceil(dw + 6)}px`);
    put(t, 'big', t.big, 'fontSize', `${fN.toFixed(2)}px`);
    put(t, 'dig', t.digits, 'transform', `translateY(${(-M.topOff * fN).toFixed(2)}px)`);
    put(t, 'big', t.big, 'transform', `scale(${pop.toFixed(3)})`);
    if (t.set.digs !== label) { t.set.digs = label; t.digits.textContent = ''; t.digits.dataset.n = label; t.num.setAttribute('aria-valuenow', String(shownWeight)); t.num.setAttribute('aria-valuetext', `${shownWeight} of 100`); }
    const sx = p + dw + Math.max(10, fN * 0.07);
    const showGrip = box >= 30 && sx + 14 <= w - p;
    const showOf = box >= 58 && sx + 52 <= w - p;
    put(t, 'side', t.side, 'display', showGrip ? 'block' : 'none');
    put(t, 'side', t.side, 'left', `${Math.round(sx)}px`);
    put(t, 'side', t.side, 'top', `${p}px`);
    put(t, 'of', t.of, 'display', showOf ? 'block' : 'none');
    const rw = w - 2 * p;
    const rh = h - box - 2 * p;
    if (t.photo) { put(t, 'photo', t.photo, 'height', `${Math.max(0, h - box - p)}px`); return; }
    const kind = KIND[i];
    if (kind === 'action') {
      put(t, 'go', t.go, 'left', `${p}px`); put(t, 'go', t.go, 'top', `${p}px`); put(t, 'go', t.go, 'width', `${rw}px`); put(t, 'go', t.go, 'height', `${Math.max(0, rh)}px`);
      let a = clamp(Math.min(rw, rh) * 0.4, 18, 132);
      if (rh - a < 30) a = Math.max(18, rh - 34);
      put(t, 'arrow', t.arrow, 'width', `${a}px`); put(t, 'arrow', t.arrow, 'height', `${a}px`); put(t, 'arrow', t.arrow, 'right', '0px'); put(t, 'arrow', t.arrow, 'bottom', '0px');
      setLines(t, 'action', fit(t.text, 'action', rw, Math.max(0, rh - a - p * 0.6), clamp(Math.min(rw, rh) * 0.26, MINFONT, 72)), rw, 0, 0);
      return;
    }
    const maxF = kind === 'words' ? clamp(Math.min(rw, rh) * 0.17, MINFONT, 34) : kind === 'kicker' ? clamp(Math.min(rw, rh) * 0.3, MINFONT, 120) : 900;
    setLines(t, kind, fit(t.text, kind, rw, rh, maxF), rw, p, p);
  }
  function setLines(t, kind, res, rw, left, top) {
    const key = `${res.f.toFixed(2)}|${res.lines.join('\n')}`;
    const el = t.lines;
    put(t, 'ln', el, 'fontSize', `${res.f.toFixed(2)}px`);
    put(t, 'ln', el, 'lineHeight', String(LH[kind]));
    put(t, 'ln', el, 'left', `${left}px`);
    put(t, 'ln', el, 'top', `${(top - capOff(kind) * res.f).toFixed(2)}px`);
    put(t, 'ln', el, 'width', `${rw}px`);
    if (t.last !== key.slice(key.indexOf('|'))) {
      t.last = key.slice(key.indexOf('|'));
      el.textContent = '';
      for (const line of res.lines) { const s = document.createElement('span'); s.dataset.t = line; el.append(s); }
    }
  }

  function render() {
    if (!tree) return;
    const shownW = whole(cur);
    const sol = solve(tree, W, H, g, cur);
    layoutNow = sol;
    let rects = sol.rects;
    if (morph) rects = rects.map((r, i) => { const k = morph.t * morph.t * (3 - 2 * morph.t); return r.map((n, j) => lerp(morph.from[i][j], n, k)); });
    shown = rects;
    rects.forEach((r, i) => paint(i, r, shownW[i], vel[i]));
    const dt = Math.max(1 / 240, (performance.now() - last) / 1000 || 1 / 60);
    sol.cuts.forEach((c, n) => {
      const ed = edges[n];
      if (!ed) return;
      const e = ed.el;
      if (ed.dir !== c.dir) { ed.dir = c.dir; e.classList.toggle('mt-weighted-tiles__edge--v', c.dir === 'v'); e.classList.toggle('mt-weighted-tiles__edge--h', c.dir === 'h'); }
      const at = c.at;
      const speed = Math.abs(at - ed.at) / Math.min(dt, 0.05);
      ed.speed = lerp(ed.speed, speed, 0.5); ed.at = at;
      const beam = morph || intro || calm.matches ? 0 : clamp((ed.speed - 40) / 700, 0, 0.92);
      const sx = c.dir === 'v' ? at : c.x; const sy = c.dir === 'v' ? c.y : at;
      const sw = c.dir === 'v' ? g : c.w; const sh = c.dir === 'v' ? c.h : g;
      e.style.transform = `translate3d(${sx}px,${sy}px,0)`;
      if (ed.set.w !== sw) { ed.set.w = sw; e.style.width = `${sw}px`; }
      if (ed.set.h !== sh) { ed.set.h = sh; e.style.height = `${sh}px`; }
      const b = beam.toFixed(2);
      if (ed.set.b !== b) { ed.set.b = b; e.style.setProperty('--beam', b); }
    });
  }

  // ---- the springs: every weight is pulled to its target; big things are slower, and the sum is kept at 100 ----
  function step(dt) {
    const sub = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      for (let i = 0; i < 6; i++) {
        const heavy = clamp(T[i] / 46, 0, 1);
        const wn = (fast ? 40 : 24) * (1.12 - 0.34 * heavy);
        const zeta = fast ? 0.86 : 0.5;
        vel[i] += (-2 * zeta * wn * vel[i] - wn * wn * (cur[i] - T[i])) * h;
        cur[i] += vel[i] * h;
      }
    }
    for (let i = 0; i < 6; i++) if (cur[i] < 2.5) { cur[i] = 2.5; vel[i] = Math.max(0, vel[i]); }
    const total = cur.reduce((a, b) => a + b, 0);
    const k = 100 / total;
    for (let i = 0; i < 6; i++) { cur[i] *= k; vel[i] *= k; }
  }
  const resting = () => !morph && ALL.every((i) => Math.abs(cur[i] - T[i]) < 0.004 && Math.abs(vel[i]) < 0.03);
  function tick(now) {
    frame = 0;
    if (gone) return;
    const dt = Math.min(1 / 24, Math.max(1 / 240, (now - last) / 1000 || 1 / 60));
    if (morph) { morph.t = Math.min(1, morph.t + dt / 0.42); if (morph.t >= 1) morph = null; }
    step(dt);
    render();
    last = now;
    if (resting()) { cur = T.slice(); vel = vel.map(() => 0); intro = false; fast = false; render(); announceIdle(); return; }
    run();
  }
  function run() { if (!frame && !gone && seen) { frame = requestAnimationFrame(tick); } }
  function kick(snap) {
    if (calm.matches || snap) { cur = T.slice(); vel = vel.map(() => 0); morph = null; intro = false; render(); return; }
    last = performance.now();
    run();
  }

  // ---- changing the weights ----
  let told = '';
  function say(text) { if (text !== told) { told = text; status.textContent = text; } }
  function announceIdle() { if (told === '__') say(''); }
  function announce(i) { const n = whole(T)[i]; say(`${NAMES[i]} weighs ${n} of 100. The others share the other ${100 - n}.`); }
  function lead(i) { T = setOne(BASE, i, Math.max(LEAD, BASE[i])); kick(); announce(i); }
  function pointerXY(e) {
    const b = root.getBoundingClientRect();
    const s = b.width / (root.offsetWidth || 1) || 1;
    return [(e.clientX - b.left) / s, (e.clientY - b.top) / s];
  }
  function moveEdge(n, desired, T0) {
    const node = findNode(tree, n);
    const A = node.a.ids; const B = node.b.ids;
    const tot = sum(A, T0) + sum(B, T0);
    const lo = Math.max(A.length * MIN, tot - B.length * MAX);
    const hi = Math.min(A.length * MAX, tot - B.length * MIN);
    let s = sum(A, T0);
    let best = T0;
    for (let k = 0; k < 7; k++) {
      s = clamp(s, lo, hi);
      const trial = scaleTo(scaleTo(T0, A, s), B, tot - s);
      best = trial;
      const cut = solve(tree, W, H, g, trial).cuts[n];
      const err = desired - cut.at;
      if (Math.abs(err) < 0.5) break;
      const span = (cut.dir === 'v' ? cut.w : cut.h) - g;
      s += (err / span) * tot * 0.95;
    }
    return best;
  }
  function findNode(nd, id) { if (nd.leaf !== undefined) return null; if (nd.id === id) return nd; return findNode(nd.a, id) || findNode(nd.b, id); }

  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const edge = e.target.closest('.mt-weighted-tiles__edge');
    const num = e.target.closest('.mt-weighted-tiles__num');
    if (edge) {
      const n = Number(edge.dataset.node);
      const c = layoutNow?.cuts[n];
      if (!c) return;
      const [px, py] = pointerXY(e);
      const along = c.dir === 'v' ? px : py;
      drag = { kind: 'edge', n, T0: T.slice(), off: along - (c.at + g / 2), pid: e.pointerId, el: edge, moved: true };
      edge.setPointerCapture(e.pointerId);
      edge.setAttribute('data-on', '');
      fast = true;
      e.preventDefault();
    } else if (num) {
      const i = Number(num.closest('[data-tile]').dataset.tile);
      drag = { kind: 'num', i, T0: T.slice(), y0: pointerXY(e)[1], pid: e.pointerId, el: num, moved: false };
      num.setPointerCapture(e.pointerId);
      fast = true;
    }
  }, { signal });
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.pid) return;
    const [px, py] = pointerXY(e);
    if (drag.kind === 'edge') {
      const c = layoutNow.cuts[drag.n];
      T = moveEdge(drag.n, (c.dir === 'v' ? px : py) - drag.off - g / 2, drag.T0);
    } else {
      const dy = drag.y0 - py;
      if (!drag.moved && Math.abs(dy) < 3) return;
      drag.moved = true;
      T = setOne(drag.T0, drag.i, drag.T0[drag.i] + dy / clamp(H / 110, 3, 7));
    }
    kick();
  }, { signal });
  const release = (e) => {
    if (!drag || (e && e.pointerId !== drag.pid)) return;
    const d = drag;
    drag = null;
    d.el.removeAttribute('data-on');
    if (d.moved) { lastDrag = performance.now(); T = whole(T); fast = true; kick(); if (d.kind === 'num') announce(d.i); else say(`Edge moved. Weights ${whole(T).join(', ')}.`); }
    fast = false;
  };
  root.addEventListener('pointerup', release, { signal });
  root.addEventListener('pointercancel', release, { signal });
  root.addEventListener('lostpointercapture', release, { signal });
  root.addEventListener('keydown', (e) => {
    const num = e.target.closest?.('.mt-weighted-tiles__num');
    if (!num) return;
    const i = Number(num.closest('[data-tile]').dataset.tile);
    const now = whole(T)[i];
    const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 5, PageDown: -5 }[e.key];
    let v;
    if (by) v = now + by; else if (e.key === 'Home') v = MIN; else if (e.key === 'End') v = MAX; else return;
    e.preventDefault();
    T = whole(setOne(whole(T), i, clamp(v, MIN, MAX)));
    kick();
    announce(i);
  }, { signal });
  root.addEventListener('click', (e) => {
    if (performance.now() - lastDrag < 80) return;
    const go = e.target.closest('.mt-weighted-tiles__go');
    if (go) { const i = CYCLE[cyclePos++ % CYCLE.length]; lead(i); return; }
    if (e.target.closest('.mt-weighted-tiles__num, .mt-weighted-tiles__edge')) return;
    const tile = e.target.closest('[data-tile]');
    if (!tile) return;
    const i = Number(tile.dataset.tile);
    if (T[i] >= LEAD - 3) { T = BASE.slice(); kick(); say('Weights back to the start.'); } else lead(i);
  }, { signal });

  // ---- keeping up with the box, the words, the typeface and the page ----
  const ro = new ResizeObserver(() => { if (size()) { render(); if (!resting()) { last = performance.now(); run(); } } });
  const io = new IntersectionObserver((list) => { seen = list.some((x) => x.isIntersecting); if (seen && !resting()) { last = performance.now(); run(); } }, { threshold: 0 });
  const mo = new MutationObserver(() => { readTexts(); tiles.forEach((t) => { t.last = ''; t.set = { ...t.set }; }); render(); });
  const refont = () => { if (gone) return; metrics(); render(); };

  build();
  root.classList.add('is-set');
  readTexts();
  dress();
  metrics();
  tiles.forEach((t) => { if (t.say && KIND[tiles.indexOf(t)] !== null) mo.observe(t.say, { childList: true, characterData: true, subtree: true }); });
  document.fonts?.ready.then(refont);
  document.fonts?.addEventListener('loadingdone', refont, { signal });
  if (!calm.matches) { cur = ALL.map(() => 100 / 6); vel = ALL.map(() => 0); } else cur = T.slice();
  size();
  last = performance.now();
  render();
  ro.observe(root);
  io.observe(root);
  seen = true;
  if (!calm.matches) { run(); seen = false; }

  return {
    update(next = {}) {
      Object.assign(o, next);
      dress();
      metrics();
      readTexts();
      tiles.forEach((t) => { t.last = ''; });
      render();
    },
    replay() {
      T = BASE.slice(); cur = ALL.map(() => 100 / 6); vel = ALL.map(() => 0); intro = true; cyclePos = 0;
      if (calm.matches) { cur = T.slice(); render(); return; }
      render(); last = performance.now(); run();
    },
    destroy() {
      gone = true;
      if (frame) cancelAnimationFrame(frame);
      off.abort(); ro.disconnect(); io.disconnect(); mo.disconnect();
      made.forEach((n) => n.remove());
      edges.forEach((ed) => ed.el.remove());
      tiles.forEach((t, i) => {
        [t.el, t.lines, t.num, t.big, t.digits, t.side, t.of, t.photo, t.go, t.arrow].forEach((el) => el && el.removeAttribute('style'));
        if (t.lines) t.lines.textContent = '';
        delete t.digits.dataset.n;
        t.digits.textContent = String(BASE[i]).padStart(2, '0');
        t.num.setAttribute('aria-valuenow', String(BASE[i]));
        t.num.setAttribute('aria-valuetext', `${BASE[i]} of 100`);
      });
      root.removeAttribute('data-dressed');
      root.classList.remove('is-set');
      status.textContent = '';
    },
  };
}
