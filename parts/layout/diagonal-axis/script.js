// One tilted axis carries the whole page. Everything is placed in axis coordinates (u along the red bar, v across it)
// and the world is turned about the crossing. The script re-fits the page for every angle, so words stay inside the screen and real.
const HOME = -18;
const LIM = 28;                       // further than this the picture, the words and the button no longer fit beside the bars
const TURNS = [15, -27, 25, HOME];    // where the button swings the page, one after the other
const QFS = [1.45, 1.1, 0.8, 0.55, 0.4];
const BLOW = 150; // the hit: the circle stamps down, the axis swings
const LAND = { title: [180, 380], pic: [210, 410], kick: [220, 410], text: [250, 450], go: [280, 480] };
const DRAG = { w: 30, z: 0.86 };
const RELEASE = { w: 22, z: 0.55 };
const KEYS = { w: 24, z: 0.72 };
const SWING = { w: 14, z: 0.42 };
const SHADOW = [0.64, 0.77]; // screen direction of every shadow: the lamp is at the top left, so shadows fall to the lower right

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rad = (d) => (d * Math.PI) / 180;
const clean = (s) => (s || '').replace(/\s+/g, ' ').trim();
const easeOut = (p) => (p >= 1 ? 1 : 1 - 2 ** (-10 * p));
const minus = (n) => `${n < 0 ? '\u2212' : ''}${Math.abs(n)}\u00b0`;

// The cut of a picture: a polygon on the picture (in the picture's own pixels) that follows its subject. Pictures without one get a clean angled cut.
const CUTS = {
  'raw-stack': {
    view: [600, 800],
    poly: [[337, 151], [489, 151], [489, 256], [437, 256], [437, 380], [379, 380], [379, 446], [429, 446], [429, 589], [417, 589], [417, 721], [61, 721], [61, 583], [185, 581], [185, 446], [53, 446], [53, 381], [240, 381], [240, 256], [337, 256]],
  },
};
const GENERIC = [[0, 0], [0.7, 0], [1, 0.3], [1, 1], [0.24, 1], [0, 0.76]];

function cutOf(img) {
  const src = img.currentSrc || img.getAttribute('src') || '';
  const m = src.match(/\/([a-z0-9-]+?)(?:-\d+)?\.(?:webp|jpe?g|png|avif)(?:[?#].*)?$/i);
  const spec = m && CUTS[m[1]];
  if (!spec) return { aspect: 0.8, poly: GENERIC, fit: true };
  const [vw, vh] = spec.view;
  const xs = spec.poly.map((p) => p[0] / vw);
  const ys = spec.poly.map((p) => p[1] / vh);
  const x0 = Math.min(...xs); const x1 = Math.max(...xs); const y0 = Math.min(...ys); const y1 = Math.max(...ys);
  const bw = x1 - x0; const bh = y1 - y0;
  return {
    aspect: (bw * vw) / (bh * vh),
    poly: spec.poly.map((p) => [(p[0] / vw - x0) / bw, (p[1] / vh - y0) / bh]),
    fit: false,
    img: { w: 100 / bw, h: 100 / bh, l: -(x0 / bw) * 100, t: -(y0 / bh) * 100 },
  };
}

function mulberry32(a) {
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** One tile of paper tooth that repeats without a seam: soft mottling, short fibres, light and dark specks. */
function makeTile(n) {
  const c = document.createElement('canvas');
  c.width = n; c.height = n;
  const g = c.getContext('2d');
  const rnd = mulberry32(11);
  const around = (x, y, r, fn) => { for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) if (x + dx > -r && x + dx < n + r && y + dy > -r && y + dy < n + r) fn(x + dx, y + dy); };
  for (let i = 0; i < 70; i++) {
    const x = rnd() * n; const y = rnd() * n; const r = 26 + rnd() * 60; const dark = rnd() < 0.55;
    around(x, y, r, (px, py) => {
      const gr = g.createRadialGradient(px, py, 0, px, py, r);
      gr.addColorStop(0, dark ? 'rgba(40,28,14,.006)' : 'rgba(255,250,236,.006)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  g.lineWidth = 0.8; g.lineCap = 'round';
  for (let i = 0; i < 160; i++) {
    const x = rnd() * n; const y = rnd() * n; const a = rnd() * Math.PI; const l = 5 + rnd() * 14; const dark = rnd() < 0.6;
    g.strokeStyle = dark ? 'rgba(40,28,14,.035)' : 'rgba(255,250,236,.05)';
    around(x, y, l, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l); g.stroke(); });
  }
  for (let i = 0; i < 1100; i++) {
    const x = Math.floor(rnd() * n); const y = Math.floor(rnd() * n);
    g.fillStyle = rnd() < 0.62 ? 'rgba(255,250,236,.1)' : 'rgba(36,26,14,.075)';
    g.fillRect(x, y, 1, 1);
  }
  return c;
}

/** The best split of the words of a title into n lines: the one whose longest line is shortest. */
function bestSplit(ws, sp, n) {
  const k = ws.length;
  const span = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += ws[i]; return s + (b - a - 1) * sp; };
  let best = null;
  const rec = (start, left, acc, mx) => {
    if (left === 1) { const m = Math.max(mx, span(start, k)); if (!best || m < best.wmax - 1e-9) best = { wmax: m, cuts: [...acc, k] }; return; }
    for (let e = start + 1; e <= k - (left - 1); e++) { const m = Math.max(mx, span(start, e)); if (best && m >= best.wmax) continue; rec(e, left - 1, [...acc, e], m); }
  };
  rec(0, n, [], 0);
  return best;
}

export function mount(root, options = {}) {
  let o = { angle: HOME, ...options };
  const q = (n) => root.querySelector(`.mt-diagonal-axis__${n}`);
  const el = {
    world: q('world'), red: q('red'), ticks: q('ticks'), black: q('black'), kick: q('kick'), kickText: q('kick-text'),
    picShadow: q('pic-shadow'), pic: q('pic'), cut: q('cut'), img: q('img'), title: q('title'), text: q('text'),
    go: q('go'), goText: q('go-text'), disc: q('disc'), read: q('read'), ring: q('ring'), chips: q('chips'), grain: q('grain'), probe: q('probe'),
  };
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const { signal } = off;

  // ---- state ----
  let W = el.world ? root.offsetWidth : 0;
  let H = root.offsetHeight;
  let ang = o.angle; let vel = 0; let tgt = o.angle; let raw = o.angle;
  let sp = KEYS;
  let dragging = false; let grab = null; let ownMove = false; let sentAng = null;
  let raf = 0; let last = 0; let acc = 0; let gone = false; let ready = false; let seen = false; let frames = 0;
  const intro = { on: false, t: 0, hit: false, layout: null };
  let L = null; let lock = null;
  const S = { title: '', words: [], text: '', tw: [], tsp: 0.2, kick: '', kickW: 0, action: '', goW: 0, pic: true, cut: null };
  const met = {};
  const wcache = new Map();
  const made = [];
  const anims = new Set();
  let tile = null; let grainKey = '';
  const lines = { title: '', text: '' };
  let titleSpans = [];
  let cands = null;
  const last$ = new Map();

  // ---- measuring words in the faces that are really on the page ----
  const scaleOf = () => { const w = root.getBoundingClientRect().width; return w && root.offsetWidth ? w / root.offsetWidth : 1; };
  function wem(key, str) {
    const k = `${key}\u0001${str}`;
    let v = wcache.get(k);
    if (v === undefined) {
      el.probe.dataset.f = key; el.probe.textContent = str;
      v = el.probe.getBoundingClientRect().width / scaleOf() / 100;
      wcache.set(k, v);
    }
    return v;
  }
  const pen = document.createElement('canvas').getContext('2d');
  function metrics(key) {
    el.probe.dataset.f = key;
    const cs = getComputedStyle(el.probe);
    pen.font = `${cs.fontWeight} 100px ${cs.fontFamily}`;
    const h = pen.measureText('H'); const z = pen.measureText('Hg');
    return { cap: (h.actualBoundingBoxAscent || 72) / 100, A: (z.fontBoundingBoxAscent || 95) / 100, D: (z.fontBoundingBoxDescent || 25) / 100 };
  }
  function readWords() {
    S.title = clean(el.title.textContent);
    S.words = S.title ? S.title.split(' ') : [];
    S.text = clean(el.text.textContent);
    S.kick = clean(el.kickText.textContent);
    S.action = clean(el.goText.textContent);
    S.pic = !!(el.img.getAttribute('src'));
  }
  function measure() {
    wcache.clear(); cands = null;
    for (const k of ['disp', 'cond']) met[k] = metrics(k);
    const tws = S.text ? S.text.split(' ') : [];
    S.tws = tws;
    S.tw = tws.map((w) => wem('text', w));
    S.tsp = Math.max(0.1, wem('text', 'a a') - wem('text', 'aa'));
    S.kickW = S.kick ? wem('kick', S.kick) : 0;
    S.goW = S.action ? wem('go', S.action) : 0;
  }
  function candidates() {
    if (cands) return cands;
    cands = [];
    for (const font of ['disp', 'cond']) {
      const ws = S.words.map((w) => wem(font, w));
      const sp2 = Math.max(0.1, wem(font, 'a a') - wem(font, 'aa'));
      const top = Math.max(1, Math.min(4, S.words.length));
      for (let n = 1; n <= top; n++) {
        if (!S.words.length) { cands.push({ font, n: 1, lines: [''], wmax: 0, key: `${font}1` }); break; }
        const part = bestSplit(ws, sp2, n);
        if (!part) continue;
        let a = 0;
        const ls = part.cuts.map((b) => { const s = S.words.slice(a, b).join(' '); a = b; return s; });
        cands.push({ font, n, lines: ls, wmax: part.wmax, key: `${font}${n}` });
      }
    }
    return cands;
  }

  // ---- the geometry of the page in axis coordinates ----
  const tmp = [0, 0];
  function wrapText(limit) {
    let n = 0; let cw = 0; let mx = 0; let any = false;
    for (let i = 0; i < S.tw.length; i++) {
      const w = S.tw[i];
      if (!any) { any = true; n = 1; cw = w; } else if (cw + S.tsp + w <= limit) cw += S.tsp + w; else { mx = Math.max(mx, cw); n++; cw = w; }
    }
    tmp[0] = n; tmp[1] = Math.max(mx, cw);
  }
  function geo(c, F, qf, set) {
    const Q = F * qf;
    const m = met[c.font];
    const cap = m.cap * F; const step = cap * 1.2;
    const nL = c.lines.length;
    const has = S.words.length > 0;
    const Ht = has ? cap + (nL - 1) * step : 0;
    const Wt = has ? c.wmax * F * 1.012 : 0;
    const T = Math.max(0.16 * Q, 12); const bt = T / 2;
    const kfs = clamp(0.05 * Q, 14, 24);
    const K = set.kick ? Math.max(0.055 * Q, kfs * 1.75) : Math.max(0.05 * Q, 12);
    const R = Math.max(0.24 * Q, 18); const halo = Math.max(0.016 * Q, 3); const Re = R + halo;
    const gap = Math.max(0.035 * Q, 6);
    const edge = Math.sqrt(Math.max(0, Re * Re - bt * bt));
    const uR = -(edge + gap); const vb = -bt + 1;
    const g = { Q, F, c, qf, set, cap, step, Ht, Wt, T, bt, K, R, halo, Re, gap, uR, vb, kfs, r: {} };
    g.r.title = [uR - Wt, vb - Ht, uR, vb];
    const g2 = Math.max(0.075 * Q, 10);
    g.g2 = g2;
    if (set.text) {
      const tf = clamp(0.068 * Q, 17, 30); const lh = tf * 1.2;
      const long = Wt > 2.2 * Q;
      const box = long ? 2.2 * Q : Math.max(Wt, 1.3 * Q);
      wrapText(box / tf);
      const tn = tmp[0]; const tw = tmp[1] * tf * 1.01;
      const u0 = long ? uR - Wt : uR - box;
      Object.assign(g, { tf, lh, tn, tw });
      g.r.text = [u0, bt + g2, u0 + tw, bt + g2 + tn * lh];
    }
    if (set.go) {
      const Bh = clamp(0.19 * Q, 46, 84); const bf = clamp(Bh * 0.36, 16, 30); const pad = Bh * 0.42; const gapA = Bh * 0.2; const arrowW = Bh * 0.3;
      const Bw = pad + S.goW * bf + gapA + arrowW + pad;
      Object.assign(g, { Bh, bf, pad, gapA, arrowW, Bw });
      g.r.go = [-uR, bt + g2, -uR + Bw, bt + g2 + Bh];
    }
    if (set.pic) {
      const ph = 0.96 * Q; const pw = ph * S.cut.aspect;
      Object.assign(g, { ph, pw });
      g.r.pic = [-uR, -bt + 1 - ph, -uR + pw, -bt + 1];
    }
    if (set.kick) {
      const Lk = S.kickW * kfs + kfs * 1.6;
      g.Lk = Lk;
      g.r.kick = [-K / 2, -(Re + gap * 0.6) - Lk, K / 2, -(Re + gap * 0.6)];
    }
    return g;
  }
  function extent(g, cs, sn) {
    let x0 = -g.Re; let x1 = g.Re; let y0 = -g.Re; let y1 = g.Re;
    for (const k in g.r) {
      const [a, b, c, d] = g.r[k];
      for (let i = 0; i < 4; i++) {
        const u = i & 1 ? c : a; const v = i & 2 ? d : b;
        const X = u * cs - v * sn; const Y = u * sn + v * cs;
        if (X < x0) x0 = X; if (X > x1) x1 = X; if (Y < y0) y0 = Y; if (Y > y1) y1 = Y;
      }
    }
    return [x0, x1, y0, y1];
  }
  const padOf = () => clamp(0.046 * Math.min(W, H), 6, 36);
  function fitF(c, qf, set, cs, sn) {
    const pad = padOf(); const aw = W - 2 * pad; const ah = H - 2 * pad;
    const ok = (F) => { const e = extent(geo(c, F, qf, set), cs, sn); return e[1] - e[0] <= aw && e[3] - e[2] <= ah; };
    let lo = 14; let hi = Math.max(W, H) * 1.1;
    if (!ok(lo)) return 0;
    if (ok(hi)) return hi;
    for (let i = 0; i < 13; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; }
    return lo;
  }
  function finish(g, cs, sn) {
    const pad = padOf();
    const e = extent(g, cs, sn);
    g.cx = pad + (W - 2 * pad - (e[1] - e[0])) / 2 - e[0];
    g.cy = pad + (H - 2 * pad - (e[3] - e[2])) / 2 - e[2];
    return g;
  }
  function setsFor() {
    const full = { text: !!S.text, kick: !!S.kick, pic: S.pic, go: !!S.action };
    const out = [full];
    const drop = ['text', 'kick', 'pic', 'go'];
    let cur = { ...full };
    for (const k of drop) { if (!cur[k]) continue; cur = { ...cur, [k]: false }; out.push(cur); }
    return out;
  }
  function solveFull(th, keep) {
    if (W < 40 || H < 40) return null;
    const cs = Math.cos(th); const sn = Math.sin(th);
    const goal = 0.2 * Math.min(W, H);
    let pick = null;
    for (const set of setsFor()) {
      let bd = null; let bc = null;
      for (const c of candidates()) for (const qf of QFS) {
        const F = fitF(c, qf, set, cs, sn);
        if (!F) continue;
        const cap = met[c.font].cap * F;
        const score = cap * qf ** 0.4;
        const slot = c.font === 'disp' ? 'd' : 'c';
        const rec = { c, qf, F, set, cap, score };
        if (slot === 'd') { if (!bd || score > bd.score) bd = rec; } else if (!bc || score > bc.score) bc = rec;
      }
      const best = bd && (!bc || bd.cap >= 0.66 * bc.cap) ? bd : bc;
      if (best && (!pick || best.F > pick.F * 1.25)) pick = best;
      if (best && best.F >= goal) { pick = best; break; }
    }
    if (!pick) {
      const c = candidates()[0]; const set = { text: false, kick: false, pic: false, go: false };
      pick = { c, qf: QFS[2], F: 14, set };
    }
    if (keep && lock) {
      const Fl = fitF(lock.c, lock.qf, lock.set, cs, sn);
      if (Fl && Fl >= 0.88 * pick.F) return finish(geo(lock.c, Fl, lock.qf, lock.set), cs, sn);
    }
    lock = { c: pick.c, qf: pick.qf, set: pick.set };
    return finish(geo(pick.c, pick.F, pick.qf, pick.set), cs, sn);
  }
  function solveLocked(th) {
    if (!lock) return solveFull(th);
    if (W < 40 || H < 40) return null;
    const cs = Math.cos(th); const sn = Math.sin(th);
    const F = fitF(lock.c, lock.qf, lock.set, cs, sn);
    if (!F) return solveFull(th);
    return finish(geo(lock.c, F, lock.qf, lock.set), cs, sn);
  }

  // ---- drawing ----
  function put(node, x, y, w, h, extra = '') {
    const key = `${x.toFixed(2)},${y.toFixed(2)},${w.toFixed(2)},${h.toFixed(2)},${extra}`;
    if (last$.get(node) === key) return;
    last$.set(node, key);
    node.style.width = `${w}px`; node.style.height = `${h}px`;
    node.style.transform = `translate(${x}px,${y}px)${extra}`;
  }
  const show = (node, on) => { const v = on ? '' : 'none'; if (node.style.display !== v) node.style.display = v; };
  function setLines(node, kind, list, key) {
    if (lines[kind] === key && node.firstElementChild) return;
    lines[kind] = key;
    const parts = [];
    list.forEach((s, i) => { const sp2 = document.createElement('span'); sp2.textContent = s; parts.push(sp2); if (i < list.length - 1) parts.push(document.createTextNode(' ')); });
    node.replaceChildren(...parts);
    if (kind === 'title') titleSpans = parts.filter((p) => p.nodeType === 1);
  }
  function textLines(g) {
    const out = []; let cur = []; let cw = 0;
    const limit = (g.tw / 1.01) / g.tf;
    for (let i = 0; i < S.tws.length; i++) {
      const w = S.tw[i];
      if (!cur.length) { cur = [i]; cw = w; } else if (cw + S.tsp + w <= limit + 1e-6) { cur.push(i); cw += S.tsp + w; } else { out.push(cur); cur = [i]; cw = w; }
    }
    if (cur.length) out.push(cur);
    return out.map((ix) => ix.map((i) => S.tws[i]).join(' '));
  }
  function render(g, deg, land) {
    if (!g) return;
    const th = rad(deg); const cs = Math.cos(th); const sn = Math.sin(th);
    const lx = SHADOW[0] * cs + SHADOW[1] * sn; const ly = -SHADOW[0] * sn + SHADOW[1] * cs;
    const { Q, F, bt, T, K, R, halo, Re } = g;
    const BIG = (W + H) * 2 + 400;
    const st = root.style;
    st.setProperty('--rot', deg.toFixed(2));
    st.setProperty('--lx', lx.toFixed(3)); st.setProperty('--ly', ly.toFixed(3));
    st.setProperty('--d1', `${Math.max(3, 0.055 * Q).toFixed(1)}px`); st.setProperty('--d2', `${Math.max(2, 0.028 * Q).toFixed(1)}px`);
    st.setProperty('--d3', `${Math.max(2, 0.036 * Q).toFixed(1)}px`); st.setProperty('--d4', `${Math.max(3, 0.06 * Q).toFixed(1)}px`);
    st.setProperty('--d5', `${Math.max(1.5, 0.014 * F).toFixed(1)}px`); st.setProperty('--d6', `${clamp(0.022 * Q, 3, 9).toFixed(1)}px`);
    st.setProperty('--R', `${R.toFixed(1)}px`); st.setProperty('--halo', `${halo.toFixed(1)}px`);
    el.world.style.transform = `translate(${g.cx.toFixed(2)}px,${g.cy.toFixed(2)}px) rotate(${deg.toFixed(3)}deg)`;

    const k = land.hit;
    put(el.red, -BIG, -bt, BIG * 2, T, ` scale(${land.bars},${(1 - 0.16 * k).toFixed(3)})`);
    put(el.black, -K / 2, -BIG, K, BIG * 2, ` scale(${(1 - 0.2 * k).toFixed(3)},${land.bars})`);
    const tl = clamp(0.06 * Q, 6, 22);
    el.ticks.style.setProperty('--pitch', `${Math.max(6, Q * 0.045).toFixed(2)}px`);
    put(el.ticks, -BIG * 0.5, bt - tl - 1, BIG, tl, '');
    el.ticks.style.opacity = land.bars >= 1 ? '' : '0';

    // title
    const hasTitle = S.words.length > 0;
    show(el.title, hasTitle);
    if (hasTitle) {
      const r = g.r.title;
      el.title.dataset.font = g.c.font;
      setLines(el.title, 'title', g.c.lines, `${g.c.key}|${g.c.lines.join('/')}`);
      el.title.style.fontSize = `${F.toFixed(2)}px`;
      const m = met[g.c.font];
      const lh = g.step;
      titleSpans.forEach((s, i) => {
        const base = g.cap + i * g.step;
        s.style.top = `${(base - (lh - (m.A + m.D) * F) / 2 - m.A * F).toFixed(2)}px`;
        s.style.lineHeight = `${lh.toFixed(2)}px`; s.style.height = `${lh.toFixed(2)}px`;
      });
      put(el.title, r[0] + land.title[0], r[1] + land.title[1], r[2] - r[0], r[3] - r[1]);
    }
    // text
    show(el.text, !!g.set.text);
    if (g.set.text) {
      const r = g.r.text;
      const ls = textLines(g);
      setLines(el.text, 'text', ls, `${ls.join('/')}`);
      el.text.style.fontSize = `${g.tf.toFixed(2)}px`; el.text.style.lineHeight = `${g.lh.toFixed(2)}px`;
      put(el.text, r[0] + land.text[0], r[1] + land.text[1], r[2] - r[0], r[3] - r[1]);
    }
    // action
    show(el.go, !!g.set.go);
    if (g.set.go) {
      const r = g.r.go;
      el.go.style.fontSize = `${g.bf.toFixed(2)}px`;
      el.go.style.setProperty('--pad', `${g.pad.toFixed(1)}px`); el.go.style.setProperty('--gap-a', `${g.gapA.toFixed(1)}px`); el.go.style.setProperty('--arrow-w', `${g.arrowW.toFixed(1)}px`);
      put(el.go, r[0] + land.go[0], r[1] + land.go[1], r[2] - r[0], r[3] - r[1]);
    }
    // kicker on the black bar
    show(el.kick, !!g.set.kick);
    if (g.set.kick) {
      const r = g.r.kick;
      el.kick.style.fontSize = `${g.kfs.toFixed(2)}px`;
      put(el.kick, r[0] + land.kick[0], r[1] + land.kick[1], r[2] - r[0], r[3] - r[1]);
    }
    // picture, cut with one clip path, standing on the red bar
    show(el.pic, !!g.set.pic); show(el.picShadow, !!g.set.pic);
    if (g.set.pic) {
      const r = g.r.pic; const d = Math.max(3, 0.034 * Q);
      const x = r[0] + land.pic[0]; const y = r[1] + land.pic[1];
      put(el.pic, x, y, r[2] - r[0], r[3] - r[1]);
      put(el.picShadow, x + lx * d, y + ly * d, r[2] - r[0], r[3] - r[1]);
    }
    // the circle on the crossing
    const ds = land.disc;
    put(el.disc, -Re, -Re, Re * 2, Re * 2, ` scale(${ds})`);
    el.disc.style.transformOrigin = `${Re}px ${Re}px`;
    const showRead = R * 0.45 >= 24;
    show(el.read, showRead);
    if (showRead) { const t = minus(Math.round(deg)); if (el.read.textContent !== t) el.read.textContent = t; }
    g.ringBox = Re;
  }

  // ---- the arrival: bars shoot out, the circle stamps, the axis swings once and everything lands on it ----
  function landing() {
    const z = [0, 0];
    if (!intro.on) return { bars: 1, hit: 0, disc: 1, title: z, pic: z, text: z, go: z, kick: z };
    const t = intro.t;
    const fall = (a, b) => { const p = clamp((t - a) / (b - a), 0, 1); return 1 - p * p; };
    const far = Math.max(W, H) * 1.15;
    const hit = t < BLOW ? 0 : Math.exp(-(t - BLOW) / 85);
    const dp = clamp((t - 10) / (BLOW - 10), 0, 1);
    return {
      bars: easeOut(clamp(t / 130, 0, 1)),
      hit,
      disc: 1 + 1.4 * (1 - dp * dp),
      title: [-far * fall(...LAND.title), 0],
      pic: [0, -far * fall(...LAND.pic)],
      kick: [0, -far * fall(...LAND.kick)],
      text: [0, far * fall(...LAND.text)],
      go: [0, far * fall(...LAND.go)],
    };
  }
  function burst(g, big) {
    if (calm.matches || !g) return;
    const Re = g.Re;
    const ring = el.ring;
    ring.style.width = `${Re * 2}px`; ring.style.height = `${Re * 2}px`; ring.style.margin = '0'; ring.style.transformOrigin = '50% 50%';
    const a = ring.animate([
      { transform: `translate(${-Re}px,${-Re}px) scale(1)`, opacity: big ? 0.95 : 0.7 },
      { transform: `translate(${-Re}px,${-Re}px) scale(${big ? 2.7 : 1.7})`, opacity: 0 },
    ], { duration: big ? 520 : 340, easing: 'cubic-bezier(.12,.7,.2,1)' });
    anims.add(a); a.onfinish = () => anims.delete(a);
    if (!big) return;
    const n = 14; const rnd = mulberry32(5 + frames);
    for (let i = 0; i < n; i++) {
      const chip = document.createElement('i');
      const alongU = i % 2 === 0;
      const sgn = (i >> 1) % 2 ? 1 : -1;
      const len = g.Q * (0.05 + rnd() * 0.07); const thick = Math.max(2, g.Q * 0.014);
      chip.style.width = `${alongU ? len : thick}px`; chip.style.height = `${alongU ? thick : len}px`;
      chip.style.background = i % 3 === 0 ? 'var(--ink)' : i % 3 === 1 ? 'var(--signal)' : 'var(--ground)';
      el.chips.append(chip); made.push(chip);
      const dist = g.Q * (0.55 + rnd() * 0.9); const side = (rnd() - 0.5) * g.Q * 0.2;
      const dx = alongU ? sgn * dist : side; const dy = alongU ? side : sgn * dist;
      const an = chip.animate([
        { transform: `translate(${dx * 0.12 - (alongU ? len / 2 : thick / 2)}px,${dy * 0.12 - (alongU ? thick / 2 : len / 2)}px)`, opacity: 1 },
        { transform: `translate(${dx - (alongU ? len / 2 : thick / 2)}px,${dy - (alongU ? thick / 2 : len / 2)}px)`, opacity: 0 },
      ], { duration: 380 + rnd() * 220, easing: 'cubic-bezier(.1,.8,.2,1)', delay: rnd() * 40 });
      anims.add(an);
      an.onfinish = () => { anims.delete(an); chip.remove(); const ix = made.indexOf(chip); if (ix >= 0) made.splice(ix, 1); };
    }
  }

  // ---- the loop ----
  function dispatch(deg) {
    const v = Math.round(deg * 10) / 10;
    if (sentAng === v) return;
    sentAng = v;
    root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { angle: v }, own: ownMove } }));
  }
  function aria() {
    const v = Math.round(tgt);
    if (el.disc.getAttribute('aria-valuenow') !== String(v)) {
      el.disc.setAttribute('aria-valuenow', String(v));
      el.disc.setAttribute('aria-valuetext', `${v} degrees`);
    }
  }
  function frame(now) {
    raf = 0;
    if (gone || !ready) return;
    const dt = Math.min(64, now - last || 16); last = now; acc += dt;
    if (intro.on) {
      intro.t += dt;
      if (!intro.hit && intro.t >= BLOW) { intro.hit = true; sp = SWING; burst(L, true); }
      if (intro.t > 760 && Math.abs(ang - tgt) < 0.05) { intro.on = false; }
    }
    const held = intro.on && intro.t < BLOW;
    while (acc >= 4) {
      acc -= 4;
      if (held) continue;
      const h = 0.004;
      const a = -sp.w * sp.w * (ang - tgt) - 2 * sp.z * sp.w * vel;
      vel += a * h; ang += vel * h;
    }
    const th = rad(ang);
    if (intro.on && intro.layout && !dragging) L = intro.layout;
    else {
      frames++;
      L = !dragging || frames % 14 !== 0 ? solveLocked(th) : solveFull(th, true);
    }
    render(L, ang, landing());
    aria();
    dispatch(ang);
    const moving = held || intro.on || dragging || Math.abs(ang - tgt) > 0.004 || Math.abs(vel) > 0.03;
    if (moving) raf = requestAnimationFrame(frame);
    else settle();
  }
  function settle() {
    ang = tgt; vel = 0; acc = 0;
    intro.on = false; intro.layout = null;
    L = solveFull(rad(ang));
    render(L, ang, landing());
    aria(); dispatch(ang);
  }
  const loop = () => { if (!raf && ready && !gone) { last = performance.now(); raf = requestAnimationFrame(frame); } };

  function relayout() {
    if (!ready) return;
    L = solveFull(rad(ang));
    if (intro.on) intro.layout = solveFull(rad(tgt));
    if (intro.on && intro.layout) { L = intro.layout; }
    render(L, ang, landing());
    paintGrain();
    loop();
  }

  function play() {
    root.dataset.ready = '';
    if (calm.matches) { ang = tgt; vel = 0; intro.on = false; relayout(); return; }
    intro.on = true; intro.t = 0; intro.hit = false;
    ang = 0; vel = 0; acc = 0; sp = SWING; ownMove = false;
    intro.layout = solveFull(rad(tgt));
    L = intro.layout;
    render(L, ang, landing());
    loop();
  }

  // ---- paper ----
  function paintGrain() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(W * dpr)); const h = Math.max(1, Math.round(H * dpr));
    const key = `${w}x${h}`;
    if (key === grainKey) return;
    grainKey = key;
    if (!tile) tile = makeTile(320);
    el.grain.width = w; el.grain.height = h;
    const g = el.grain.getContext('2d');
    g.fillStyle = g.createPattern(tile, 'repeat');
    g.fillRect(0, 0, w, h);
  }

  // ---- hands ----
  const angleAt = (e) => Math.atan2(e.clientY - grab.cy, e.clientX - grab.cx) * 180 / Math.PI;
  el.disc.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const r = root.getBoundingClientRect(); const s = r.width / (root.offsetWidth || 1);
    grab = { cx: r.left + (L ? L.cx : W / 2) * s, cy: r.top + (L ? L.cy : H / 2) * s, prev: null, x: e.clientX, y: e.clientY, at: performance.now() };
    const rho = Math.hypot(e.clientX - grab.cx, e.clientY - grab.cy);
    if (rho >= 10) grab.prev = angleAt(e);
    dragging = true; ownMove = true; raw = tgt; sp = DRAG;
    if (intro.on) { intro.layout = null; }
    el.disc.setPointerCapture(e.pointerId);
    root.classList.add('is-turning');
    loop();
  }, { signal });
  el.disc.addEventListener('pointermove', (e) => {
    if (!dragging || !grab) return;
    const rho = Math.hypot(e.clientX - grab.cx, e.clientY - grab.cy);
    if (rho < 10) return;
    const a = angleAt(e);
    if (grab.prev === null) { grab.prev = a; return; }
    let d = a - grab.prev; d = ((d + 540) % 360) - 180; grab.prev = a;
    raw += d; tgt = clamp(raw, -LIM, LIM);
    loop();
  }, { signal });
  const release = (e) => {
    if (!dragging) return;
    const tap = e.type === 'pointerup' && Math.hypot(e.clientX - grab.x, e.clientY - grab.y) < 5 && performance.now() - grab.at < 350;
    dragging = false; grab = null; sp = RELEASE;
    root.classList.remove('is-turning');
    try { el.disc.releasePointerCapture(e.pointerId); } catch { /* already gone */ }
    if (tap) { swing(); return; } // whoever clicks the circle instead of pulling it gets the same swing as the button
    for (const d of [HOME, 0]) if (Math.abs(tgt - d) <= 3.5) tgt = d;
    raw = tgt;
    burst(L, false);
    loop();
  };
  el.disc.addEventListener('pointerup', release, { signal });
  el.disc.addEventListener('pointercancel', release, { signal });
  el.disc.addEventListener('dblclick', () => { ownMove = true; sp = KEYS; tgt = HOME; raw = HOME; burst(L, false); loop(); }, { signal });
  el.disc.addEventListener('keydown', (e) => {
    const big = e.shiftKey ? 10 : 1;
    let n = tgt;
    switch (e.key) {
      case 'ArrowRight': case 'ArrowUp': n = tgt + big; break;
      case 'ArrowLeft': case 'ArrowDown': n = tgt - big; break;
      case 'PageUp': n = tgt + 15; break;
      case 'PageDown': n = tgt - 15; break;
      case 'Home': n = HOME; break;
      case 'End': n = 0; break;
      default: return;
    }
    e.preventDefault();
    ownMove = true; sp = KEYS; tgt = clamp(Math.round(n), -LIM, LIM); raw = tgt;
    loop();
  }, { signal });

  let turn = 0;
  function swing() {
    if (dragging || !ready) return;
    if (intro.on) intro.layout = null;
    ownMove = true; sp = SWING; /* the whole page swings over and settles */ tgt = TURNS[turn++ % TURNS.length]; raw = tgt; burst(L, true); loop();
  }
  el.go.addEventListener('click', swing, { signal });

  // ---- picture ----
  function applyCut() {
    S.cut = cutOf(el.img);
    const c = S.cut;
    const poly = `polygon(${c.poly.map((p) => `${(p[0] * 100).toFixed(3)}% ${(p[1] * 100).toFixed(3)}%`).join(',')})`;
    el.cut.style.clipPath = poly; el.picShadow.style.clipPath = poly;
    const im = el.img.style;
    if (c.fit) { im.left = '0'; im.top = '0'; im.width = '100%'; im.height = '100%'; im.objectFit = 'cover'; } else {
      im.objectFit = ''; im.left = `${c.img.l}%`; im.top = `${c.img.t}%`; im.width = `${c.img.w}%`; im.height = `${c.img.h}%`;
    }
  }
  el.img.addEventListener('load', () => { applyCut(); if (ready) relayout(); }, { signal });

  // ---- start ----
  const ro = new ResizeObserver((entries) => {
    const b = entries[0].contentBoxSize?.[0];
    const w = b ? b.inlineSize : entries[0].contentRect.width; const h = b ? b.blockSize : entries[0].contentRect.height;
    if (Math.abs(w - W) < 0.5 && Math.abs(h - H) < 0.5 && ready) return;
    W = Math.round(w); H = Math.round(h);
    if (ready) { grainKey = ''; relayout(); }
  });
  let io = null;
  function begin() {
    if (gone) return;
    readWords(); applyCut(); measure();
    W = root.offsetWidth; H = root.offsetHeight;
    ready = true;
    L = solveFull(rad(ang));
    render(L, ang, landing());
    paintGrain();
    if (calm.matches) root.dataset.ready = '';
    ro.observe(root);
    if ('IntersectionObserver' in window) {
      io = new IntersectionObserver((es) => { if (!seen && es.some((x) => x.isIntersecting)) { seen = true; play(); } }, { threshold: 0.2 });
      io.observe(root);
    } else { seen = true; play(); }
  }
  readWords();
  const fontsReady = () => Promise.race([
    Promise.all([document.fonts.load('400 100px "Gasoek One"', 'Ag'), document.fonts.load('800 100px "Big Shoulders"', 'Ag'), document.fonts.load('600 100px "Big Shoulders"', 'Ag')]),
    new Promise((r) => setTimeout(r, 700)),
  ]).catch(() => {});
  document.fonts?.addEventListener?.('loadingdone', () => { if (ready && !gone) { measure(); relayout(); } }, { signal });
  fontsReady().then(begin);

  return {
    update(next = {}) {
      o = { ...o, ...next };
      if (!ready) return;
      readWords(); measure();
      if (el.img.getAttribute('src')) applyCut();
      if (typeof next.angle === 'number' && !dragging && Math.abs(next.angle - tgt) > 0.01) { ownMove = false; sp = KEYS; tgt = clamp(next.angle, -LIM, LIM); raw = tgt; }
      lines.title = ''; lines.text = '';
      relayout();
    },
    replay() { if (ready) { seen = true; play(); } },
    destroy() {
      gone = true;
      off.abort();
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect(); io?.disconnect();
      anims.forEach((a) => a.cancel()); anims.clear();
      made.forEach((n) => n.remove()); made.length = 0;
      el.title.textContent = S.title; el.text.textContent = S.text;
      Object.values(el).forEach((n) => { if (n && n.style && n !== el.title) n.removeAttribute('style'); });
      el.title.removeAttribute('style');
      el.cut.removeAttribute('style'); el.img.removeAttribute('style');
      el.title.removeAttribute('data-font');
      el.grain.width = 1; el.grain.height = 1;
      root.removeAttribute('data-ready'); root.classList.remove('is-turning');
      ['--rot', '--lx', '--ly', '--d1', '--d2', '--d3', '--d4', '--d5', '--d6', '--R', '--halo'].forEach((p) => root.style.removeProperty(p));
    },
  };
}
