// Letters cut from other pages, one scrap each, pasted on one after another.
// Every scrap is drawn once into its own canvas (rotation baked in, so letters stay sharp), its shadow into a second one.
const FACES = [
  ['Bodoni Moda', 900, 'serif'], ['Gloock', 400, 'serif'], ['Young Serif', 400, 'serif'], ['Newsreader', 800, 'serif'],
  ['Big Shoulders', 900, 'sans-serif'], ['Gasoek One', 400, 'sans-serif'], ['Anybody', 900, 'sans-serif'], ['Krona One', 400, 'sans-serif'],
  ['Dela Gothic One', 400, 'sans-serif'], ['Schibsted Grotesk', 900, 'sans-serif'], ['Tilt Warp', 400, 'sans-serif'], ['Rubik Mono One', 400, 'sans-serif'],
].map(([f, w, fb]) => ({ f, w, fb, font: (px) => `${w} ${px}px "${f}", ${fb}` }));

const PAPERS = {
  news: { base: '#d8d1bc', inks: ['#1b1a19', '#1b1a19', '#bd2f1e'], tex: 'news', holes: 0.006, print: 1 },
  grey: { base: '#c7c6bd', inks: ['#171717'], tex: 'news', holes: 0.006, print: 1 },
  kraft: { base: '#a7743d', inks: ['#1d130b', '#f2e6c8'], tex: 'kraft', holes: 0.004, print: 0 },
  black: { base: '#181719', inks: ['#f1ece0', '#f2738c', '#efcb2b'], tex: 'coat', holes: 0.003, print: 1 },
  yellow: { base: '#f0ca27', inks: ['#1a1512', '#c4281b'], tex: 'thin', holes: 0.004, print: 1 },
  gloss: { base: '#f2f0ea', inks: ['#d42e1c', '#18171b', '#0d5a40'], tex: 'gloss', holes: 0.0015, print: 1, gloss: 1 },
  green: { base: '#0d5c43', inks: ['#f0e5cb', '#f2738c'], tex: 'gloss', holes: 0.0015, print: 1, gloss: 1 },
  photo: { base: '#ebe6d8', inks: ['#f3efe4'], tex: 'gloss', holes: 0, print: 0, gloss: 0.6, photo: 1 },
};
const SETS = {
  Mixed: ['news', 'grey', 'kraft', 'black', 'yellow', 'gloss', 'green'],
  Newsprint: ['news', 'grey', 'kraft'],
  Bright: ['yellow', 'gloss', 'news', 'grey'],
  Dark: ['black', 'green', 'kraft', 'grey'],
};
const MOST = 30;
const LAMP = { x: -0.55, y: -0.83 };

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; };
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hashOf(s) { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
const hex = (c) => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mixc = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const tone = (c, t) => (t >= 0 ? mixc(c, [255, 255, 255], t) : mixc(c, [0, 0, 0], -t));
const rgba = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// ---- geometry ----
function inPoly(px, py, P) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a.y > py) !== (b.y > py) && px < ((b.x - a.x) * (py - a.y)) / (b.y - a.y) + a.x) c = !c; }
  return c;
}
function cross(p, q, r) { return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x); }
function segX(a, b, c, d) { return (cross(a, b, c) > 0) !== (cross(a, b, d) > 0) && (cross(c, d, a) > 0) !== (cross(c, d, b) > 0); }
function overlap(A, B) {
  if (inPoly(A[0].x, A[0].y, B) || inPoly(B[0].x, B[0].y, A)) return true;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) if (segX(A[i], A[(i + 1) % A.length], B[j], B[(j + 1) % B.length])) return true;
  return false;
}
function boxOf(P) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of P) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); } return { x0, y0, x1, y1 }; }
const boxHit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** A hand-cut outline around a piece of ink: straight lines that never quite agree, a snipped corner, a torn one, a corner that stands up. */
function cutPoly(p, k, R) {
  const base = Math.max(3.5, p.ref * (0.1 + R() * 0.11)) * k * (p.kind === 'photo' ? 1.7 : 1);
  const m = [0, 1, 2, 3].map(() => base * (0.6 + R() * 1.0));
  const lift = R() < p.liftP ? Math.floor(R() * 4) : -1;
  const sides = [[0, 1], [1, 2], [2, 3], [3, 0]];
  if (lift >= 0) sides[lift].forEach((s) => { m[s] *= 1.75; });
  const hx = p.iw / 2, hy = p.ih / 2, j = base * (0.3 + p.crook * 1.1) * 0.42;
  const jit = () => (R() - 0.5) * 2 * j;
  const Q = [
    { x: -hx - m[0] + jit(), y: -hy - m[1] + jit() }, { x: hx + m[2] + jit(), y: -hy - m[1] + jit() },
    { x: hx + m[2] + jit(), y: hy + m[3] + jit() }, { x: -hx - m[0] + jit(), y: hy + m[3] + jit() },
  ];
  let special = 0;
  const kinds = [0, 1, 2, 3].map((c) => { const r = R(); if (c === lift) return 'lift'; if (special < 2 && r < 0.15) { special++; return 'snip'; } if (special < 2 && r < 0.27) { special++; return 'torn'; } return 'n'; });
  const v = []; let flap = null;
  for (let c = 0; c < 4; c++) {
    const P0 = Q[(c + 3) % 4], Qc = Q[c], N = Q[(c + 1) % 4], l1 = dist(P0, Qc), l2 = dist(Qc, N), t = kinds[c];
    const a = R(), b = R();
    if (t === 'n') v.push({ x: Qc.x, y: Qc.y, e: 'cut' });
    else if (t === 'snip' || t === 'torn') {
      const leg = Math.min(base * (0.7 + a * 1.0), l1 * 0.3, l2 * 0.3), A = lerp(Qc, P0, leg / l1), B = lerp(Qc, N, (leg * (0.8 + b * 0.5)) / l2);
      if (t === 'torn') { const mid = lerp(A, B, 0.45 + a * 0.1), len = dist(A, B), nx = (B.y - A.y) / len, ny = -(B.x - A.x) / len, off = (b - 0.5) * len * 0.22; v.push({ x: A.x, y: A.y, e: 'torn' }, { x: mid.x + nx * off, y: mid.y + ny * off, e: 'torn' }); }
      else v.push({ x: A.x, y: A.y, e: 'cut' });
      v.push({ x: B.x, y: B.y, e: 'cut' });
    } else {
      const f = Math.min(base * (0.95 + a * 0.6), l1 * 0.3, l2 * 0.3), Ea = lerp(Qc, P0, f / l1), Eb = lerp(Qc, N, f / l2), M = lerp(Ea, Eb, 0.5), tip = lerp(Qc, M, 0.5);
      flap = { Ea, Eb, tip, Qc, f };
      v.push({ x: Ea.x, y: Ea.y, e: 'fl' }, { x: tip.x, y: tip.y, e: 'fl' }, { x: Eb.x, y: Eb.y, e: 'cut' });
    }
  }
  const out = [];
  for (let i = 0; i < v.length; i++) {
    const A = v[i], B = v[(i + 1) % v.length]; out.push(A);
    const len = dist(A, B); const r = R(), r2 = R();
    if (A.e === 'cut' && len > 46 && r < 0.4) { const mid = lerp(A, B, 0.3 + r2 * 0.4), nx = (B.y - A.y) / len, ny = -(B.x - A.x) / len, off = (r2 < 0.5 ? -1 : 1) * (0.5 + r * 1.4) * (0.4 + p.crook); out.push({ x: mid.x + nx * off, y: mid.y + ny * off, e: 'cut' }); }
  }
  return { verts: out, flap, mar: m };
}

export function mount(root, options = {}) {
  let o = { crooked: 50, spread: 60, papers: 'Mixed', cut: 3, ...options };
  const stage = root.querySelector('.mt-cut-letters__stage');
  const live = root.querySelector('.mt-cut-letters__live');
  const wordsEl = root.querySelector('[data-text="title"]');
  const photo = root.querySelector('[data-image="image"]');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  let token = 0; let gone = false; let zTop = 0; let begun = false;
  let size = { w: 0, h: 0 }; let timer = 0; let lastText = ''; let lastFloor = '';
  let env = null; let slots = []; let pieces = [];
  const metricCache = new Map(); const texCache = new Map();
  const scratch = mk(330, 320).getContext('2d', { willReadFrequently: true });
  const inkPad = mk(8, 8);

  const text = () => ([...(wordsEl?.textContent || '')].join('').replace(/\s+/g, ' ').trim());

  // ---- a letter's own ink, read from a small drawing (works the same in every browser) ----
  function metrics(fi, ch) {
    const key = `${fi}|${ch}`; const hit = metricCache.get(key); if (hit) return hit;
    const S = 160, W = 330, H = 320, ox = 40, oy = 220, c = scratch;
    c.clearRect(0, 0, W, H); c.font = FACES[fi].font(S); c.textBaseline = 'alphabetic'; c.fillStyle = '#000'; c.fillText(ch, ox, oy);
    const d = c.getImageData(0, 0, W, H).data; let l = 1e9, r = -1, t = 1e9, b = -1;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 60) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
    const m = r < 0 ? { l: 0, r: 0.3, t: -0.6, b: 0 } : { l: (l - ox) / S, r: (r + 1 - ox) / S, t: (t - oy) / S, b: (b + 1 - oy) / S };
    metricCache.set(key, m); return m;
  }

  // ---- paper textures, one per kind, made once ----
  function texture(kind, dpr) {
    const key = `${kind}|${dpr}`; const had = texCache.get(key); if (had) return had;
    const T = 256, c = mk(T * dpr, T * dpr), x = c.getContext('2d'); x.scale(dpr, dpr);
    const R = rng(hashOf(kind) + 77);
    const spec = {
      news: { amp: 0.07, fibres: 1100, len: [5, 16], fa: 0.06, flecks: 70, dir: null },
      kraft: { amp: 0.12, fibres: 1500, len: [10, 38], fa: 0.1, flecks: 140, dir: 0.35 },
      coat: { amp: 0.035, fibres: 160, len: [6, 20], fa: 0.035, flecks: 110, dir: null },
      thin: { amp: 0.06, fibres: 800, len: [4, 14], fa: 0.05, flecks: 50, dir: null },
      gloss: { amp: 0.03, fibres: 120, len: [5, 16], fa: 0.025, flecks: 30, dir: null },
    }[kind];
    const N = 8, g = Array.from({ length: N * N }, () => R()), S = 64, m = mk(S, S), mx = m.getContext('2d'), id = mx.createImageData(S, S);
    const sm = (t) => t * t * (3 - 2 * t);
    for (let yy = 0; yy < S; yy++) for (let xx = 0; xx < S; xx++) {
      const gx = (xx / S) * N, gy = (yy / S) * N, i0 = Math.floor(gx), j0 = Math.floor(gy), fx = sm(gx - i0), fy = sm(gy - j0);
      const a = g[(j0 % N) * N + (i0 % N)], b = g[(j0 % N) * N + ((i0 + 1) % N)], cc = g[((j0 + 1) % N) * N + (i0 % N)], dd = g[((j0 + 1) % N) * N + ((i0 + 1) % N)];
      const v = (a * (1 - fx) + b * fx) * (1 - fy) + (cc * (1 - fx) + dd * fx) * fy, k = (yy * S + xx) * 4, lit = v > 0.5;
      id.data[k] = id.data[k + 1] = id.data[k + 2] = lit ? 255 : 0; id.data[k + 3] = Math.abs(v - 0.5) * 2 * spec.amp * 255;
    }
    mx.putImageData(id, 0, 0); x.imageSmoothingEnabled = true; x.drawImage(m, 0, 0, T, T);
    const wrap = (fn, px, py, reach) => { for (const dx of [-T, 0, T]) for (const dy of [-T, 0, T]) { if ((dx && Math.abs(px - (dx > 0 ? 0 : T)) > reach) || (dy && Math.abs(py - (dy > 0 ? 0 : T)) > reach)) continue; fn(dx, dy); } };
    for (let i = 0; i < spec.fibres; i++) {
      const px = R() * T, py = R() * T, len = spec.len[0] + R() * (spec.len[1] - spec.len[0]), ang = spec.dir == null ? R() * Math.PI : (R() - 0.5) * 2 * spec.dir, light = R() < 0.5;
      const ex = Math.cos(ang) * len, ey = Math.sin(ang) * len, cv = (R() - 0.5) * len * 0.3;
      x.strokeStyle = light ? `rgba(255,250,235,${spec.fa * (0.5 + R())})` : `rgba(40,25,10,${spec.fa * (0.5 + R())})`; x.lineWidth = 0.5 + R() * 0.6;
      wrap((dx, dy) => { x.beginPath(); x.moveTo(px + dx, py + dy); x.quadraticCurveTo(px + dx + ex / 2 - cv, py + dy + ey / 2 + cv, px + dx + ex, py + dy + ey); x.stroke(); }, px, py, len + 2);
    }
    for (let i = 0; i < spec.flecks; i++) {
      const px = R() * T, py = R() * T, r = 0.3 + R() * (kind === 'kraft' ? 1.1 : 0.6), light = kind === 'coat' || R() < 0.2;
      x.fillStyle = light ? `rgba(255,255,255,${0.15 + R() * 0.3})` : `rgba(30,20,10,${0.2 + R() * 0.4})`;
      wrap((dx, dy) => { x.beginPath(); x.arc(px + dx, py + dy, r, 0, 6.3); x.fill(); }, px, py, 3);
    }
    texCache.set(key, c); return c;
  }

  // ---- reading the page: ground, photograph ----
  function readFloor() {
    const bg = getComputedStyle(root).backgroundColor; const m = bg.match(/[\d.]+/g) || [242, 115, 140];
    return [Math.round(+m[0]), Math.round(+m[1]), Math.round(+m[2])];
  }
  const photoReady = () => !!photo && photo.complete && photo.naturalWidth > 0;

  const ready = async (chars) => {
    const all = `${chars}${chars.toUpperCase()}${chars.toLowerCase()}ABCDEFGHIJKLMNOPQRSTUVWXYZ`;
    const jobs = [];
    if (document.fonts?.load) FACES.forEach((fc) => jobs.push(document.fonts.load(fc.font(60), all).catch(() => {})));
    if (photo && !photoReady() && photo.decode) jobs.push(photo.decode().catch(() => {}));
    await Promise.race([Promise.all(jobs), new Promise((r) => setTimeout(r, 2600))]);
  };
  let raf = 0; const tick = () => new Promise((r) => { if (document.hidden) setTimeout(r, 16); else raf = requestAnimationFrame(() => r()); });

  // ---- planning: which letter on which scrap, and where ----
  function plan(e, shrink = 1) {
    const { W, H } = e; const R = rng(hashOf(e.text) ^ Math.imul((o.cut | 0) || 1, 0x9e3779b1));
    const S = clamp(+o.spread / 100, 0, 1), C = clamp(+o.crooked / 100, 0, 1);
    const raw = e.text.split(' ').filter(Boolean); let left = MOST; const words = [];
    for (const w of raw) { if (left <= 0) break; const cs = [...w].slice(0, left); left -= cs.length; words.push(cs); }
    if (!words.length) return { all: [], slots: [], offs: [] };
    const order = words.map((w, i) => i).sort((a, b) => words[b].length - words[a].length); const hero = order[Math.floor(R() * Math.min(2, order.length))];
    const pool = (SETS[o.papers] || SETS.Mixed).filter((id) => { const d = mixc(hex(PAPERS[id].base), e.floor, 0).reduce((s, v, i) => s + Math.abs(v - e.floor[i]), 0); return d > 90; });
    const papers = pool.length ? pool : SETS.Mixed;
    const items = []; let lastF = [-1, -1], lastP = '';
    words.forEach((cs, wi) => {
      const sW = wi === hero ? 1 : Math.max(0.3, Math.pow([0.62, 0.46, 0.34][Math.floor(R() * 3)], S * 1.7));
      cs.forEach((ch, ci) => {
        let fi = Math.floor(R() * FACES.length); for (let t = 0; t < 10 && lastF.includes(fi); t++) fi = Math.floor(R() * FACES.length);
        lastF = [lastF[1], fi];
        const isL = /\p{L}/u.test(ch); const up = wi === 0 && ci === 0 ? true : R() < 0.72; const c = isL ? (up ? ch.toUpperCase() : ch.toLowerCase()) : ch;
        const m = metrics(fi, c); const fj = isL ? 1 + (R() - 0.5) * 2 * S * 0.42 : 1; const u = sW * fj;
        const em = isL ? u / (m.b - m.t) : (u * 0.9) / 0.72;
        let pid = papers[Math.floor(R() * papers.length)]; for (let t = 0; t < 8 && pid === lastP && papers.length > 1; t++) pid = papers[Math.floor(R() * papers.length)];
        lastP = pid; const ink = PAPERS[pid].inks[Math.floor(R() * PAPERS[pid].inks.length)];
        items.push({ ch: c, orig: ch, word: wi, fi, m, em, iw: (m.r - m.l) * em, ih: (m.b - m.t) * em, sW, paper: pid, ink, gl: Infinity, gr: Infinity, seed: Math.floor(R() * 4e9) });
      });
    });
    // one piece is a cut of a photograph: the largest letter of the big word
    const heroItems = items.filter((it) => it.word === hero && /\p{L}/u.test(it.ch));
    if (items.length >= 3 && heroItems.length) { const big = heroItems.reduce((a, b) => (b.ih > a.ih ? b : a)); big.paper = 'photo'; big.ink = PAPERS.photo.inks[0]; big.kind = 'photo';
      // a letter cut out of a picture wants body: a heavy face, in capitals, so that the picture has room
      const heavy = [5, 8, 11, 10], nfi = heavy[hashOf(e.text) % heavy.length], nch = big.ch.toUpperCase(), nm = metrics(nfi, nch), h0 = big.ih;
      Object.assign(big, { ch: nch, fi: nfi, m: nm, em: h0 / (nm.b - nm.t), iw: (nm.r - nm.l) * (h0 / (nm.b - nm.t)) }); }
    const wordIdx = words.map((_, wi) => items.filter((it) => it.word === wi));
    const gapIn = (a, b) => 0.2 * Math.min(a.ih, b.ih) * (0.85 + R() * 0.6);
    const wbox = wordIdx.map((its) => { let w = 0; its.forEach((it, i) => { it.dx = w; w += it.iw; if (i < its.length - 1) { const g = gapIn(it, its[i + 1]); it.gr = g; its[i + 1].gl = g; w += g; } }); return { w, h: Math.max(...its.map((it) => it.ih)) }; });
    const wgap = wbox.map((b, i) => 0.6 * Math.max(b.h, (wbox[i + 1] || b).h) * (0.85 + R() * 0.35));
    const pad = Math.max(14, 0.06 * Math.min(W, H)); const aw = W - pad * 2, ah = H - pad * 2;
    const n = words.length; let best = null;
    const masks = n <= 10 ? 1 << (n - 1) : 1;
    for (let mask = 0; mask < masks; mask++) {
      const lines = [[0]]; for (let i = 1; i < n; i++) { if (n <= 10 ? (mask >> (i - 1)) & 1 : false) lines.push([i]); else lines[lines.length - 1].push(i); }
      if (n > 10) { lines.length = 0; let cur = [], cw = 0; const target = wbox.reduce((s, b) => s + b.w, 0) / Math.min(3, Math.ceil(n / 3)); for (let i = 0; i < n; i++) { cur.push(i); cw += wbox[i].w; if (cw > target) { lines.push(cur); cur = []; cw = 0; } } if (cur.length) lines.push(cur); }
      if (lines.length > 4) continue;
      const ls = lines.map((ix) => ({ ix, w: ix.reduce((s, i, k) => s + wbox[i].w + (k ? wgap[ix[k - 1]] : 0), 0), h: Math.max(...ix.map((i) => wbox[i].h)) }));
      const bw = Math.max(...ls.map((l) => l.w)); const vg = ls.map((l, i) => (i ? 0.2 * Math.min(l.h, ls[i - 1].h) : 0)); const bh = ls.reduce((s, l, i) => s + l.h + vg[i], 0) * (1 + C * 0.1);
      const k = Math.min(aw / bw, ah / bh); const alone = n > 2 && ls.some((l) => l.ix.length === 1 && l.ix[0] === hero); const score = k * (alone ? 1.22 : 1); if (!best || score > best.score * 1.0001) best = { k, score, ls, vg, bw, bh };
    }
    const { ls, vg, bw, bh } = best; const k = best.k * shrink; const bW = bw * k, bH = bh * k;
    const ox = pad + (aw - bW) * (0.08 + R() * 0.7), oy = pad + (ah - bH) * (0.1 + R() * 0.8);
    const slotsOut = []; let y = oy; const rotMax = ((1.2 + C * 9) * Math.PI) / 180;
    const shift = [0, 0.85, 0.2, 0.62]; let sp = Math.floor(R() * 4);
    ls.forEach((l, li) => {
      y += vg[li] * k; const slack = bW - l.w * k; const lx = ox + slack * shift[(sp++) % 4] * (0.7 + R() * 0.3); let xx = lx; const cyl = y + (l.h * k) / 2;
      l.ix.forEach((wi, q) => {
        if (q) xx += wgap[l.ix[q - 1]] * k;
        wordIdx[wi].forEach((it) => {
          const gH = Math.min(it.gl, it.gr) * k, gV = Math.min(vg[li] ? vg[li] * k : 1e9, vg[li + 1] ? vg[li + 1] * k : 1e9);
          const tmax = Math.max(0.03, Math.min(rotMax, Math.asin(clamp((0.45 * gH) / ((it.ih * k) / 2), 0, 1)), Math.asin(clamp((0.5 * gV) / ((it.iw * k) / 2), 0, 1))));
          const jy = (R() - 0.5) * 2 * C * 0.12 * it.ih * k; const th = (R() - 0.5) * 2 * tmax * (0.4 + R() * 0.6);
          Object.assign(it, { cx: xx + (it.dx + it.iw / 2) * k, cy: cyl + jy, iw: it.iw * k, ih: it.ih * k, em: it.em * k, th, line: li, crook: 0.3 + C * 1.1 });
          it.ref = Math.max(it.ih, 0.38 * l.h * k * it.sW); it.liftP = 0.22; it.kind = it.kind || 'letter'; it.layers = []; it.count = 0; it.idx = slotsOut.length; slotsOut.push(it);
        });
        xx += wbox[wi].w * k;
      });
      y += l.h * k;
    });
    slotsOut.forEach((s) => { s.crook = 0.3 + C * 1.1; s.lineCount = ls.length; });
    // leftovers on the table
    const offs = []; const spots = [[0.9, 0.09], [0.08, 0.93], [0.99, 0.74], [0.42, 0.99], [0.03, 0.16]]; const nOff = Math.min(3, spots.length);
    for (let i = 0; i < nOff; i++) {
      const sp2 = spots.splice(Math.floor(R() * spots.length), 1)[0]; const s0 = Math.min(W, H) * (0.13 + R() * 0.12); const a = s0 * (1.9 + R() * 1.1), b = s0 * (0.4 + R() * 0.3);
      const pid = R() < 0.18 ? 'photo' : papers[Math.floor(R() * papers.length)]; const fi = Math.floor(R() * FACES.length);
      const ink = PAPERS[pid].inks[Math.floor(R() * PAPERS[pid].inks.length)];
      offs.push({ kind: 'off', paper: pid, ink, fi, ch: 'AEGKRSM'[Math.floor(R() * 7)], big: R() < 0.5, seed: Math.floor(R() * 4e9), cx: sp2[0] * W, cy: sp2[1] * H, iw: a, ih: b, th: (R() * 2 - 1) * 0.5, crook: 0.9, ref: b, liftP: 0.3, em: b * 1.6, idx: -1 });
    }
    return { all: [...offs, ...slotsOut], slots: slotsOut, offs };
  }

  // ---- placing a scrap's outline in the world, and keeping neighbours' ink safe ----
  function geo(p, k) {
    let kk = k, cut = null;
    for (let t = 0; t < 8; t++) {
      cut = cutPoly(p, kk, rng(p.seed));
      const c = Math.cos(0), hx = p.iw / 2 + 0.5, hy = p.ih / 2 + 0.5;
      if (p.kind === 'off' || [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].every(([x, y]) => inPoly(x, y, cut.verts))) break; kk *= 1.22; void c;
    }
    p.k = kk; p.mar = cut.mar; p.localV = cut.verts; p.flapL = cut.flap;
    const c = Math.cos(p.th), s = Math.sin(p.th), W = (q) => ({ x: p.cx + q.x * c - q.y * s, y: p.cy + q.x * s + q.y * c });
    p.poly = cut.verts.map((v) => ({ ...W(v), e: v.e }));
    if (cut.flap) p.flap = { Ea: W(cut.flap.Ea), Eb: W(cut.flap.Eb), tip: W(cut.flap.tip), Qc: W(cut.flap.Qc), f: cut.flap.f };
    else p.flap = null;
    const pad = p.ih * 0.01 + 0.5, hx = p.iw / 2 + pad, hy = p.ih / 2 + pad;
    p.inkQ = [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([x, y]) => W({ x, y }));
    p.bb = boxOf(p.poly);
  }
  function settle(list) {
    list.forEach((p) => geo(p, 1));
    for (let round = 0; round < 6; round++) {
      const last = round === 5; let bad = false; const below = list.map(() => new Set());
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
        const a = list[i], b = list[j]; if (!boxHit(a.bb, b.bb)) continue;
        const ab = overlap(a.poly, b.inkQ), ba = overlap(b.poly, a.inkQ);
        if (ab && ba) { if (!last) { geo(a, a.k * 0.8); geo(b, b.k * 0.8); bad = true; } } else if (ab) below[j].add(i); else if (ba) below[i].add(j);
      }
      if (bad) continue;
      // order: whoever lies under another piece's ink goes lower; a knot of mutual covers is cut at its loosest piece
      const z = new Array(list.length).fill(-1); const Rz = rng(hashOf(String(list.length)) + round); const key = list.map(() => Rz()); const done = new Set(); let rank = 0;
      while (done.size < list.length) {
        let avail = list.map((_, i) => i).filter((i) => !done.has(i) && [...below[i]].every((d) => done.has(d)));
        if (!avail.length) { const open = list.map((_, i) => i).filter((i) => !done.has(i)); const fewest = Math.min(...open.map((i) => [...below[i]].filter((d) => !done.has(d)).length)); avail = open.filter((i) => [...below[i]].filter((d) => !done.has(d)).length === fewest); }
        const pick = avail.reduce((a, b) => (key[b] < key[a] ? b : a)); z[pick] = rank++; done.add(pick);
      }
      list.forEach((p, i) => { p.z = z[i]; }); return;
    }
  }

  // nothing is cropped by the box: a scrap that reaches out of it is moved in (the shadow falls to the lower right, so that side keeps more room)
  const room = () => { const m = Math.max(4, 0.012 * Math.min(env.W, env.H)); return { l: m, t: m, r: m * 2.6, b: m * 2.6 }; };
  function tuck(p) {
    const r = room();
    for (let i = 0; i < 4; i++) {
      const b = p.bb, bwid = b.x1 - b.x0, bhei = b.y1 - b.y0, aw = env.W - r.l - r.r, ah = env.H - r.t - r.b;
      if (bwid > aw || bhei > ah) { const f = Math.min(aw / bwid, ah / bhei) * 0.98; p.iw *= f; p.ih *= f; p.em *= f; geo(p, p.k || 1); continue; }
      let dx = 0, dy = 0; if (b.x0 < r.l) dx = r.l - b.x0; else if (b.x1 > env.W - r.r) dx = env.W - r.r - b.x1; if (b.y0 < r.t) dy = r.t - b.y0; else if (b.y1 > env.H - r.b) dy = env.H - r.b - b.y1;
      if (!dx && !dy) break; p.cx += dx; p.cy += dy; geo(p, p.k || 1);
    }
  }
  /** The whole sentence as one body: is it inside the box, and if not, by how much is it too large? */
  function fitGroup(list) {
    if (!list.length) return 1;
    const u = list.reduce((a, p) => ({ x0: Math.min(a.x0, p.bb.x0), y0: Math.min(a.y0, p.bb.y0), x1: Math.max(a.x1, p.bb.x1), y1: Math.max(a.y1, p.bb.y1) }), { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 });
    const r = room(), aw = env.W - r.l - r.r, ah = env.H - r.t - r.b, f = Math.min(aw / (u.x1 - u.x0), ah / (u.y1 - u.y0));
    if (f >= 0.997) {
      let dx = 0, dy = 0; if (u.x0 < r.l) dx = r.l - u.x0; else if (u.x1 > env.W - r.r) dx = env.W - r.r - u.x1; if (u.y0 < r.t) dy = r.t - u.y0; else if (u.y1 > env.H - r.b) dy = env.H - r.b - u.y1;
      if (dx || dy) list.forEach((p) => { p.cx += dx; p.cy += dy; geo(p, p.k || 1); });
      return 1;
    }
    return f;
  }

  // ---- painting one scrap ----
  function halftone(ctx, p, bx0, by0, bw, bh, dpr, Rp) {
    const cell = clamp(p.ih * 0.028, 3, 5.6), cols = Math.ceil(bw / cell) + 2, rows = Math.ceil(bh / cell) + 2; let lum = null;
    if (photoReady()) {
      try {
        const sw = photo.naturalWidth * (0.3 + Rp() * 0.25), sh = Math.min(photo.naturalHeight, sw * (bh / bw)), sx = Rp() * (photo.naturalWidth - sw), sy = Rp() * (photo.naturalHeight - sh);
        const c = mk(cols, rows), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(photo, sx, sy, sw, sh, 0, 0, cols, rows);
        const d = x.getImageData(0, 0, cols, rows).data; lum = new Float32Array(cols * rows); let lo = 1, hi = 0;
        for (let i = 0; i < lum.length; i++) { const v = (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255; lum[i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
        for (let i = 0; i < lum.length; i++) lum[i] = clamp((lum[i] - lo) / Math.max(0.08, hi - lo), 0, 1);
      } catch { lum = null; }
    }
    if (!lum) { lum = new Float32Array(cols * rows); const a = Rp() * 6, b = 0.05 + Rp() * 0.05; for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) lum[y * cols + x] = clamp(0.5 + 0.34 * Math.sin(x * b + Math.sin(y * 0.09 + a) * 2.4) + 0.12 * Math.sin(y * 0.21 + x * 0.04), 0, 1); }
    ctx.fillStyle = '#17181c'; ctx.beginPath();
    const st = cell / Math.SQRT2, R0 = Math.hypot(bw, bh) / 2 + cell, N = Math.ceil(R0 / st) + 1, cx = bx0 + bw / 2, cy = by0 + bh / 2;
    for (let u = -N; u <= N; u++) for (let v = -N; v <= N; v++) {
      const x = cx + (u - v) * st, y = cy + (u + v) * st; if (x < bx0 - cell || x > bx0 + bw + cell || y < by0 - cell || y > by0 + bh + cell) continue;
      const gx = clamp(Math.floor(((x - bx0) / bw) * (cols - 2)) + 1, 0, cols - 1), gy = clamp(Math.floor(((y - by0) / bh) * (rows - 2)) + 1, 0, rows - 1);
      const cover = 0.3 + 0.62 * (1 - lum[gy * cols + gx]), r = cell * Math.sqrt(cover / Math.PI);
      ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, 6.2832);
    }
    ctx.fill(); void dpr;
  }

  // ---- a printed page that is not ours: a headline and columns of small print, no two lines alike ----
  const FILLER = 'the of and to in a is that for it as was with be by on not this are or from at which but have an had they you were their one all can has there been more when will would who so no road harbour council market station winter school river county bridge morning price street water season train garden field company week evening north south east west new old first last large small public local open closed late early heavy short long hours near after before between during until every most other'.split(' ');
  function newsprint(ctx, p, lb, Rp) {
    const w = lb.x1 - lb.x0, h = lb.y1 - lb.y0, size = 6.2 + Rp() * 1.8, lead = size * 1.3, cols = w > h * 1.6 ? 2 : 1, gut = size * 1.6, cw = (w - gut * (cols - 1) - size * 1.2) / cols;
    const word = () => FILLER[Math.floor(Rp() * FILLER.length)];
    ctx.save(); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = p.ink;
    for (let c = 0; c < cols; c++) {
      const x0 = lb.x0 + size * 0.6 + c * (cw + gut); let y = lb.y0 + lead * (0.8 + Rp() * 0.6);
      ctx.save(); ctx.beginPath(); ctx.rect(x0 - 1, lb.y0, cw + 2, h); ctx.clip();
      // a headline in heavy capitals, one or two lines
      ctx.globalAlpha = 0.9; ctx.font = `800 ${size * 1.9}px "Newsreader", serif`;
      for (let i = 0, n = 1 + Math.floor(Rp() * 2); i < n; i++) { let t = ''; while (ctx.measureText(`${t} ${word()}`.toUpperCase().trim()).width < cw * (0.62 + Rp() * 0.3)) t += ` ${word()}`; ctx.fillText(t.trim().toUpperCase(), x0, y); y += size * 2.15; }
      y += size * 0.2; ctx.globalAlpha = 0.74; ctx.font = `500 ${size}px "Newsreader", serif`; let para = 0;
      while (y < lb.y1 + lead) {
        const last = ++para > 4 + Math.floor(Rp() * 5); let line = ''; const target = last ? cw * (0.2 + Rp() * 0.6) : cw;
        while (ctx.measureText(`${line} ${word()}`.trim()).width < target - size * 0.4) line += ` ${word()}`;
        ctx.fillText(line.trim(), x0 + (para === 1 ? size : 0), y); y += lead; if (last) { para = 0; y += lead * 0.35; }
      }
      ctx.restore();
    }
    ctx.restore();
  }
  // ---- a picture, printed in the scrap's colours: what a letter cut from a photograph is made of ----
  function photoTone(w, h, dpr, Rp) {
    const W = Math.max(2, Math.round(w * dpr)), H = Math.max(2, Math.round(h * dpr)), c = mk(W, H), x = c.getContext('2d', { willReadFrequently: true });
    let real = false;
    if (photoReady()) {
      try {
        const iw = photo.naturalWidth, ih = photo.naturalHeight, ar = w / h; let sw, sh; if (iw / ih > ar) { sh = ih; sw = sh * ar; } else { sw = iw; sh = sw / ar; }
        const z = 0.78 + Rp() * 0.22; sw *= z; sh *= z; const sx = (iw - sw) * (0.15 + Rp() * 0.7), sy = (ih - sh) * (0.2 + Rp() * 0.5);
        x.imageSmoothingQuality = 'high'; x.drawImage(photo, sx, sy, sw, sh, 0, 0, W, H); real = true;
      } catch { real = false; }
    }
    if (!real) {
      // no picture to hand: a landscape of light and dark in the same inks
      const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#d9d4cc'); g.addColorStop(0.26, '#d8d3cb'); g.addColorStop(0.3, '#c8825f'); g.addColorStop(0.7, '#a85d45'); g.addColorStop(1, '#5a2e2c'); x.fillStyle = g; x.fillRect(0, 0, W, H);
      for (let i = 0; i < 3; i++) { const cx = W * (0.15 + Rp() * 0.7), cy = H * (0.42 + Rp() * 0.5), rx = W * (0.3 + Rp() * 0.3), ry = H * (0.12 + Rp() * 0.14), r = x.createRadialGradient(cx, cy, 0, cx, cy, rx); r.addColorStop(0, 'rgba(50,22,34,.75)'); r.addColorStop(1, 'rgba(50,22,34,0)'); x.save(); x.translate(cx, cy); x.scale(1, ry / rx); x.translate(-cx, -cy); x.fillStyle = r; x.beginPath(); x.arc(cx, cy, rx, 0, 6.3); x.fill(); x.restore(); }
    }
    try {
      const im = x.getImageData(0, 0, W, H), d = im.data, hist = new Uint32Array(256);
      for (let i = 0; i < d.length; i += 4) hist[Math.round(d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11)]++;
      const total = W * H; let acc = 0, lo = 0, hi = 255; for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > total * 0.02) { lo = v; break; } } acc = 0; for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > total * 0.02) { hi = v; break; } }
      const span = Math.max(40, hi - lo), lut = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) { const t = clamp((v - lo) / span, 0, 1), sc = t * t * (3 - 2 * t); lut[v] = Math.round(255 * (t * 0.45 + sc * 0.55) * 0.96 + 4); }
      for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
      x.putImageData(im, 0, 0);
    } catch { /* a picture that may not be read stays as it is */ }
    return c;
  }

  function paint(p, dpr) {
    const paper = PAPERS[p.paper], base = hex(paper.base), Rp = rng(p.seed ^ 0x5bd1e995);
    const bb = p.bb, pad = 30, x0 = Math.floor(bb.x0) - pad, y0 = Math.floor(bb.y0) - pad, w = Math.ceil(bb.x1 + pad) - x0, h = Math.ceil(bb.y1 + pad) - y0;
    const cv = mk(w * dpr, h * dpr), ctx = cv.getContext('2d'); ctx.scale(dpr, dpr); ctx.translate(-x0, -y0);
    const path = (c, P) => { c.beginPath(); P.forEach((q, i) => (i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y))); c.closePath(); };
    ctx.save(); path(ctx, p.poly); ctx.clip();
    ctx.fillStyle = paper.base; ctx.fillRect(x0, y0, w, h);
    // grain of the sheet, turned at random
    const tex = texture(paper.tex, dpr), T = 256, D = Math.ceil(Math.hypot(w, h) / 2 / T) * T, ta = Rp() * 6.283, tdx = Rp() * T, tdy = Rp() * T;
    ctx.save(); ctx.translate(p.cx, p.cy); ctx.rotate(ta); for (let tx = -D; tx < D; tx += T) for (let ty = -D; ty < D; ty += T) ctx.drawImage(tex, tx + tdx - T, ty + tdy - T, T, T); ctx.restore();
    // sheet bends a little: lighter towards the lamp
    const bend = 0.6 + Rp() * 0.9, gr = ctx.createLinearGradient(bb.x0, bb.y0, bb.x1, bb.y1);
    gr.addColorStop(0, `rgba(255,255,255,${0.1 * bend})`); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(1, `rgba(0,0,0,${0.13 * bend})`); ctx.fillStyle = gr; ctx.fillRect(x0, y0, w, h);
    // content, in the scrap's own turned frame
    ctx.save(); ctx.translate(p.cx, p.cy); ctx.rotate(p.th);
    const hx = p.iw / 2, hy = p.ih / 2, mar = p.mar;
    const lb = boxOf(p.localV);
    if (paper.photo && p.kind === 'off') halftone(ctx, p, lb.x0, lb.y0, lb.x1 - lb.x0, lb.y1 - lb.y0, dpr, Rp);
    const fc = FACES[p.fi];
    const glyph = (c, em, ink, gx, gy, alpha) => { ctx.font = fc.font(em); ctx.textBaseline = 'alphabetic'; ctx.fillStyle = ink; ctx.globalAlpha = alpha; ctx.fillText(c, gx, gy); ctx.globalAlpha = 1; };
    if (p.kind === 'off') {
      const bw0 = lb.x1 - lb.x0, bh0 = lb.y1 - lb.y0;
      if (!paper.photo && (p.big || !paper.print)) {
        // a piece of somebody else's page: one huge letter, mostly cut away
        const sc = p.ch, ms = metrics(p.fi, sc), emB = bh0 * (2.3 + Rp() * 1.3), along = (Rp() - 0.5) * bw0 * 0.5, up = (Rp() - 0.5) * bh0 * 0.5;
        glyph(sc, emB, p.ink, along - (ms.l + ms.r) / 2 * emB, up - (ms.t + ms.b) / 2 * emB, 1);
      } else if (!paper.photo) {
        // the rest of somebody's page: a headline and columns of small print, every line filled to the column
        newsprint(ctx, p, lb, Rp);
      }
    } else if (!paper.photo && paper.print && Rp() < 0.5) {
      const sc = 'HEIANOTRSLMB'[Math.floor(Rp() * 12)], ms = metrics(p.fi, sc), emS = p.em * (0.85 + Rp() * 0.3), side = Math.floor(Rp() * 4), into = 0.3 + Rp() * 0.4, off = (Rp() - 0.5) * 0.6;
      if (side === 0) glyph(sc, emS, p.ink, hx + mar[2] * into - ms.l * emS, off * p.ih - (ms.t + ms.b) / 2 * emS, 0.92);
      else if (side === 1) glyph(sc, emS, p.ink, -hx - mar[0] * into - ms.r * emS, off * p.ih - (ms.t + ms.b) / 2 * emS, 0.92);
      else if (side === 2) glyph(sc, emS, p.ink, off * p.iw - (ms.l + ms.r) / 2 * emS, -hy - mar[1] * into - ms.b * emS, 0.92);
      else glyph(sc, emS, p.ink, off * p.iw - (ms.l + ms.r) / 2 * emS, hy + mar[3] * into - ms.t * emS, 0.92);
    }
    if ((p.paper === 'news' || p.paper === 'grey') && Rp() < 0.3) { const rx = (Rp() < 0.5 ? -1 : 1) * (hx + (mar[Rp() < 0.5 ? 0 : 2]) * 0.55); ctx.strokeStyle = rgba(hex(p.ink), 0.5); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(rx, lb.y0 - 2); ctx.lineTo(rx + (Rp() - 0.5) * 2, lb.y1 + 2); ctx.stroke(); }
    if (p.kind !== 'off') {
      const m = p.m, gx = -(m.l + m.r) / 2 * p.em, gy = -(m.t + m.b) / 2 * p.em;
      if (paper.photo) {
        // the letter is a piece of the picture, with a dark keyline where it was cut out
        const lw = Math.ceil(p.iw + 10), lh = Math.ceil(p.ih + 10), pc = inkPad; pc.width = lw * dpr; pc.height = lh * dpr; const x = pc.getContext('2d'); x.scale(dpr, dpr);
        x.drawImage(photoTone(lw, lh, dpr, Rp), 0, 0, lw, lh);
        x.globalCompositeOperation = 'destination-in'; x.translate(lw / 2, lh / 2); x.font = fc.font(p.em); x.textBaseline = 'alphabetic'; x.fillStyle = '#000'; x.fillText(p.ch, gx, gy);
        ctx.font = fc.font(p.em); ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#141519'; ctx.lineWidth = Math.max(3, p.em * 0.036); ctx.strokeText(p.ch, gx, gy);
        ctx.drawImage(pc, -lw / 2, -lh / 2, lw, lh);
      } else {
        const lw = Math.ceil(p.iw + 10), lh = Math.ceil(p.ih + 10), pc = inkPad; pc.width = lw * dpr; pc.height = lh * dpr; const x = pc.getContext('2d'); x.scale(dpr, dpr);
        x.translate(lw / 2, lh / 2); x.font = fc.font(p.em); x.textBaseline = 'alphabetic'; x.fillStyle = p.ink; x.fillText(p.ch, gx, gy);
        if (paper.print) { x.strokeStyle = p.ink; x.globalAlpha = 0.35; x.lineWidth = 0.7; x.lineJoin = 'round'; x.strokeText(p.ch, gx, gy); x.globalAlpha = 1; }
        x.globalCompositeOperation = 'destination-out'; const holes = Math.floor(lw * lh * paper.holes * 1.4);
        for (let i = 0; i < holes; i++) { x.fillStyle = `rgba(0,0,0,${0.3 + Rp() * 0.6})`; x.beginPath(); x.ellipse((Rp() - 0.5) * lw, (Rp() - 0.5) * lh, 0.3 + Rp() * 0.9, 0.3 + Rp() * 0.7, Rp() * 3, 0, 6.3); x.fill(); }
        ctx.drawImage(pc, -lw / 2, -lh / 2, lw, lh);
      }
    }
    ctx.restore();
    // a crease some sheets carry
    if (Rp() < (paper.photo ? 0.5 : 0.35)) {
      const a = Rp() * Math.PI, nx = Math.cos(a), ny = Math.sin(a), off = (Rp() - 0.5) * 0.7 * Math.max(bb.x1 - bb.x0, bb.y1 - bb.y0), L = 400, qx = p.cx + -ny * off, qy = p.cy + nx * off;
      ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(0,0,0,.11)'; ctx.beginPath(); ctx.moveTo(qx - nx * L, qy - ny * L); ctx.lineTo(qx + nx * L, qy + ny * L); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.24)'; ctx.beginPath(); ctx.moveTo(qx - nx * L + 1.2 * -ny, qy - ny * L + 1.2 * nx); ctx.lineTo(qx + nx * L + 1.2 * -ny, qy + ny * L + 1.2 * nx); ctx.stroke();
    }
    // one hard bright edge of lamp on glossy paper, running out on the other side
    if (paper.gloss) {
      const a = (25 + Rp() * 45) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), ext = Math.hypot(bb.x1 - bb.x0, bb.y1 - bb.y0) / 2, cx = (bb.x0 + bb.x1) / 2, cy = (bb.y0 + bb.y1) / 2, pp = 0.3 + Rp() * 0.4;
      const sg = ctx.createLinearGradient(cx - dx * ext, cy - dy * ext, cx + dx * ext, cy + dy * ext), k = paper.gloss;
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(Math.max(0.01, pp - 0.015), 'rgba(255,255,255,0)'); sg.addColorStop(pp, `rgba(255,255,255,${0.34 * k})`); sg.addColorStop(Math.min(0.99, pp + 0.34), 'rgba(255,255,255,0)'); sg.addColorStop(1, p.paper === 'gloss' ? 'rgba(70,80,100,.09)' : 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(x0, y0, w, h);
    }
    // the cut edge: light where it faces the lamp, dark where it turns away, pale fibres where it was torn
    const n = p.poly.length; let area = 0; for (let i = 0; i < n; i++) { const a = p.poly[i], b = p.poly[(i + 1) % n]; area += a.x * b.y - b.x * a.y; } const sgn = area > 0 ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const a = p.poly[i], b = p.poly[(i + 1) % n]; if (a.e === 'fl') continue; const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1, face = (sgn * dy / len) * LAMP.x + (-sgn * dx / len) * LAMP.y;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
      if (a.e === 'torn') { ctx.strokeStyle = rgba(tone(base, 0.55), 0.9); ctx.lineWidth = 3; ctx.stroke(); continue; }
      if (face > 0.2) { ctx.strokeStyle = rgba(tone(base, 0.5), Math.min(1, face * 1.2) * 0.85); ctx.lineWidth = 1.7; ctx.stroke(); }
      else if (face < -0.05) { ctx.strokeStyle = rgba(tone(base, -0.55), Math.min(1, -face * 1.3) * 0.6); ctx.lineWidth = 2.1; ctx.stroke(); }
    }
    // the corner that stands up
    if (p.flap) {
      const f = p.flap; const tri = (c, s = 0) => { c.beginPath(); c.moveTo(f.Ea.x + s, f.Ea.y + s * 1.4); c.lineTo(f.tip.x + s, f.tip.y + s * 1.4); c.lineTo(f.Eb.x + s, f.Eb.y + s * 1.4); c.closePath(); };
      const BIG = 4000; ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.42)'; ctx.shadowBlur = 5 * dpr; ctx.shadowOffsetX = (BIG + 0.2) * dpr; ctx.shadowOffsetY = 0; ctx.translate(-BIG, 0); ctx.fillStyle = '#000'; tri(ctx, 4.2); ctx.fill(); ctx.restore();
      const M = lerp(f.Ea, f.Eb, 0.5), fg = ctx.createLinearGradient(M.x, M.y, f.tip.x, f.tip.y), back = tone(base, p.paper === 'black' ? 0.22 : 0.3);
      fg.addColorStop(0, rgba(tone(back, -0.25))); fg.addColorStop(1, rgba(tone(back, 0.12))); ctx.fillStyle = fg; tri(ctx); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(f.Ea.x, f.Ea.y); ctx.lineTo(f.Eb.x, f.Eb.y); ctx.stroke();
      ctx.strokeStyle = rgba(tone(base, -0.5), 0.5); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(f.Ea.x, f.Ea.y); ctx.lineTo(f.tip.x, f.tip.y); ctx.lineTo(f.Eb.x, f.Eb.y); ctx.stroke();
    }
    ctx.restore();
    // shadow: tight where the paper lies, wider where a corner lifts
    const sh = mk(w * dpr, h * dpr), sx = sh.getContext('2d'); sx.scale(dpr, dpr); sx.translate(-x0, -y0);
    const BIG = 4000, sc = env.shadow;
    const cast = (P, dx, dy, blur, a) => { sx.save(); sx.translate(-BIG, 0); sx.shadowColor = rgba(sc, a); sx.shadowBlur = blur * dpr; sx.shadowOffsetX = (BIG + dx) * dpr; sx.shadowOffsetY = dy * dpr; sx.fillStyle = '#000'; path(sx, P); sx.fill(); sx.restore(); };
    cast(p.poly, 0.7, 1.1, 1.3, 0.62); cast(p.poly, 2.4, 3.3, 4.2, 0.4); cast(p.poly, 6.5, 9.5, 11, 0.2);
    if (p.flap) { const f = p.flap; cast([f.Ea, f.tip, f.Eb], 5.5, 8, 6.5, 0.38); }
    return { paper: cv, shadow: sh, x0, y0, w, h };
  }

  // ---- the DOM of one piece ----
  const NS = 'http://www.w3.org/2000/svg';
  function dress(p, art, z, asButton) {
    const mkc = (cls, src) => { const c = src; c.className = `mt-cut-letters__${cls}`; c.style.cssText = `left:${art.x0}px;top:${art.y0}px;width:${art.w}px;height:${art.h}px;z-index:${z}`; return c; };
    const els = { shadow: mkc('shadow', art.shadow), sheet: mkc('sheet', art.paper) };
    els.shadow.style.zIndex = z; els.sheet.style.zIndex = z + 1;
    els.sheet.setAttribute('aria-hidden', 'true'); els.shadow.setAttribute('aria-hidden', 'true');
    const nodes = [els.shadow, els.sheet];
    if (asButton) {
      const pts = p.poly.map((q) => `${(q.x - art.x0).toFixed(1)}px ${(q.y - art.y0).toFixed(1)}px`).join(',');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-cut-letters__hit'; b.style.cssText = `left:${art.x0}px;top:${art.y0}px;width:${art.w}px;height:${art.h}px;z-index:${z + 1};clip-path:polygon(${pts})`;
      b.setAttribute('aria-label', `Paste another ${p.orig || p.ch} over this letter`); b.tabIndex = -1; els.btn = b;
      const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'mt-cut-letters__ring'); svg.setAttribute('aria-hidden', 'true'); svg.style.cssText = `left:${art.x0}px;top:${art.y0}px;width:${art.w}px;height:${art.h}px;z-index:${z + 1}`; svg.setAttribute('viewBox', `0 0 ${art.w} ${art.h}`);
      const pp = p.poly.map((q) => `${(q.x - art.x0).toFixed(1)},${(q.y - art.y0).toFixed(1)}`).join(' ');
      for (let i = 0; i < 2; i++) { const pg = document.createElementNS(NS, 'polygon'); pg.setAttribute('points', pp); svg.append(pg); }
      els.ring = svg; nodes.push(b, svg);
    }
    els.nodes = nodes; return els;
  }

  function slap(els, delay, p, strong) {
    if (calm.matches) { els.sheet.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay, fill: 'backwards' }); els.shadow.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay, fill: 'backwards' }); return; }
    const R = rng(p.seed + 9), dy = -(16 + Math.min(40, p.ih * 0.14)) * (strong ? 1.15 : 1), dx = -(4 + R() * 9), r0 = (R() - 0.5) * 9, dur = strong ? 430 : 360;
    const from = `${dx}px ${dy}px`;
    els.sheet.animate([
      { opacity: 0, translate: from, rotate: `${r0}deg`, scale: 1.12, offset: 0 },
      { opacity: 1, translate: from, rotate: `${r0}deg`, scale: 1.12, offset: 0.04, easing: 'cubic-bezier(.55,0,.85,.4)' },
      { opacity: 1, translate: '0.6px 1.2px', rotate: '0deg', scale: 0.988, offset: 0.58, easing: 'cubic-bezier(.2,.7,.3,1)' },
      { opacity: 1, translate: '0px 0px', rotate: '0deg', scale: 1 },
    ], { duration: dur, delay, fill: 'backwards' });
    els.shadow.animate([
      { opacity: 0, translate: `${dx + 8}px ${dy + 13}px`, scale: 1.04, offset: 0 },
      { opacity: 0.3, translate: `${dx + 8}px ${dy + 13}px`, scale: 1.04, offset: 0.04, easing: 'cubic-bezier(.55,0,.85,.4)' },
      { opacity: 1, translate: '0px 0px', scale: 1, offset: 0.58 },
      { opacity: 1, translate: '0px 0px', scale: 1 },
    ], { duration: dur, delay, fill: 'backwards' });
  }

  // ---- the whole build ----
  async function start(animate, fast = false) {
    begun = true; const my = ++token; const W = root.offsetWidth, H = root.offsetHeight; if (!W || !H || gone) return;
    let t = text(); const dpr = Math.min(2, window.devicePixelRatio || 1);
    await ready(t); if (my !== token || gone) return; t = text(); lastText = t;
    const floor = readFloor(); lastFloor = floor.join();
    env = { W, H, text: t, floor, shadow: mixc(floor, [22, 0, 14], 0.86), dpr };
    size = { w: W, h: H }; metricCache.clear();
    let pl = null, shrink = 1;
    for (let tries = 0; tries < 4; tries++) { pl = plan(env, shrink); settle(pl.slots); const f = fitGroup(pl.slots); if (f === 1) break; shrink *= f * 0.985; }
    pl.offs.forEach((p) => { geo(p, 1); tuck(p); });
    const focusIdx = stage.contains(document.activeElement) ? slots.findIndex((s) => s.layers.at(-1)?.els.btn === document.activeElement) : -1;
    const made = []; const t0 = performance.now(); let mark = t0;
    for (const p of [...pl.offs, ...pl.slots]) {
      made.push({ p, art: paint(p, dpr) }); if (performance.now() - mark > 7) { await tick(); if (my !== token || gone) return; mark = performance.now(); }
    }
    // put them on the table in one go
    stage.replaceChildren(); pieces = []; slots = pl.slots; zTop = 0;
    const frag = document.createDocumentFragment(); const Rt = rng(hashOf(t) + 5); const n = Math.max(1, pl.slots.length); const step = clamp((fast ? 380 : 620) / n, 12, 46); let at = 24;
    const offsN = pl.offs.length; let li = -1;
    made.forEach(({ p, art }, i) => {
      const isOff = p.kind === 'off'; const z = isOff ? i * 2 : 10 + p.z * 2; const els = dress(p, art, z, !isOff); els.nodes.forEach((nn) => frag.append(nn)); zTop = Math.max(zTop, z + 2);
      if (!isOff) { p.layers = [{ p, els }]; if (els.btn) els.btn.dataset.slot = p.idx; }
      pieces.push({ p, els });
      if (animate && !isOff) { if (p.word !== li) { at += step * 1.2; li = p.word; } at += step * (0.6 + Rt() * 0.8); slap(els, at, p, false); }
      void offsN;
    });
    stage.append(frag);
    const first = stage.querySelector('button'); if (first) first.tabIndex = 0;
    if (focusIdx >= 0) (slots[focusIdx]?.layers.at(-1)?.els.btn || first)?.focus({ preventScroll: true });
  }

  // ---- pasting another one over a letter ----
  async function pasteOver(slot) {
    if (!env || !slot) return;
    slot.count++; const n = slot.count; const Rn = rng(slot.seed ^ Math.imul(n, 0x85ebca6b));
    const cur = slot.layers.at(-1).p; const isL = /\p{L}/u.test(slot.orig);
    const neigh = slots.filter((s) => Math.abs(s.idx - slot.idx) <= 1).map((s) => s.layers.at(-1).p.fi);
    let fi = Math.floor(Rn() * FACES.length); for (let t = 0; t < 12 && (neigh.includes(fi) || fi === cur.fi); t++) fi = Math.floor(Rn() * FACES.length);
    const sets = (SETS[o.papers] || SETS.Mixed).filter((id) => id !== cur.paper && hex(PAPERS[id].base).reduce((s, v, i) => s + Math.abs(v - env.floor[i]), 0) > 90); const set = sets.length ? sets : SETS.Mixed;
    const pid = set[Math.floor(Rn() * set.length)]; const ink = PAPERS[pid].inks[Math.floor(Rn() * PAPERS[pid].inks.length)];
    const up = isL ? Rn() < 0.6 : false; const ch = isL ? (up ? slot.orig.toUpperCase() : slot.orig.toLowerCase()) : slot.orig; const m = metrics(fi, ch);
    const ih0 = slot.ih * (0.92 + Rn() * 0.2), em = isL ? ih0 / (m.b - m.t) : slot.em; const C = clamp(+o.crooked / 100, 0, 1);
    const np = { ...slot, kind: 'letter', ch, fi, m, em, iw: (m.r - m.l) * em, ih: isL ? ih0 : slot.ih, paper: pid, ink, seed: Math.floor(Rn() * 4e9), th: (Rn() < 0.5 ? -1 : 1) * (0.05 + Rn() * 0.1) * (0.5 + C), cx: slot.cx + (Rn() - 0.5) * slot.ih * 0.2, cy: slot.cy + (Rn() - 0.5) * slot.ih * 0.14, layers: undefined };
    np.ref = Math.max(np.ih, slot.ref); np.liftP = 0.3;
    const others = slots.filter((s) => s !== slot).map((s) => s.layers.at(-1).p);
    let k = 1; for (let t = 0; t < 7; t++) { geo(np, k); tuck(np); if (!others.some((q) => boxHit(np.bb, q.bb) && overlap(np.poly, q.inkQ))) break; k *= 0.78; }
    const art = paint(np, env.dpr); zTop += 2; const els = dress(np, art, zTop, true);
    const old = slot.layers.at(-1); const hadKeys = old.els.btn === document.activeElement && old.els.btn.matches(':focus-visible'); const wasTab = old.els.btn.tabIndex;
    old.els.btn.remove(); old.els.ring.remove(); old.els.btn = null;
    els.nodes.forEach((nn) => stage.append(nn)); slot.layers.push({ p: np, els }); els.btn.dataset.slot = slot.idx; els.btn.tabIndex = wasTab;
    if (hadKeys) els.btn.focus({ preventScroll: true });
    slap(els, 0, np, true);
    while (slot.layers.length > 5) { const g = slot.layers.shift(); g.els.nodes.forEach((nn) => nn.remove()); }
    live.textContent = `Pasted another ${ch} over the ${slot.orig}.`;
  }

  // ---- pointer and keys ----
  const onClick = (e) => { const b = e.target.closest?.('button[data-slot]'); if (b && stage.contains(b)) pasteOver(slots[+b.dataset.slot]); };
  const onKey = (e) => {
    const b = e.target.closest?.('button[data-slot]'); if (!b) return; const i = +b.dataset.slot; let j = i;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') j = Math.min(slots.length - 1, i + 1); else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') j = Math.max(0, i - 1); else if (e.key === 'Home') j = 0; else if (e.key === 'End') j = slots.length - 1; else return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const me = slots[i], want = e.key === 'ArrowDown' ? me.line + 1 : me.line - 1; const row = slots.filter((s) => s.line === want); if (row.length) j = row.reduce((a, s) => (Math.abs(s.cx - me.cx) < Math.abs(a.cx - me.cx) ? s : a)).idx; }
    e.preventDefault(); const nb = slots[j]?.layers.at(-1)?.els.btn; if (nb && nb !== b) { b.tabIndex = -1; nb.tabIndex = 0; nb.focus({ preventScroll: true }); }
  };
  stage.addEventListener('click', onClick); stage.addEventListener('keydown', onKey);

  const ro = new ResizeObserver(() => {
    const W = root.offsetWidth, H = root.offsetHeight; if (!W || !H) return; if (!begun) { start(true); return; } if (!env) return;
    if (Math.abs(W - size.w) < 3 && Math.abs(H - size.h) < 3) return;
    clearTimeout(timer); timer = setTimeout(() => start(false), 140);
  });
  ro.observe(root);
  const onPhoto = () => { if (env) start(false); };
  photo?.addEventListener('load', onPhoto);
  // the first start happens when the box has a size; this covers a box that already has one
  if (root.offsetWidth && root.offsetHeight) start(true);

  return {
    update(next) {
      const before = o; o = { ...o, ...next }; if (!env) return;
      const changed = ['crooked', 'spread', 'papers', 'cut'].some((k) => before[k] !== o[k]);
      const t = text(); const fl = readFloor().join();
      if (t !== lastText) { clearTimeout(timer); timer = setTimeout(() => start(true, true), 140); } else if (changed || fl !== lastFloor) { clearTimeout(timer); timer = setTimeout(() => start(false), 60); }
    },
    replay() { start(true); },
    destroy() { gone = true; token++; clearTimeout(timer); cancelAnimationFrame(raf); ro.disconnect(); photo?.removeEventListener('load', onPhoto); stage.removeEventListener('click', onClick); stage.removeEventListener('keydown', onKey); stage.replaceChildren(); live.textContent = ''; pieces = []; slots = []; },
  };
}
