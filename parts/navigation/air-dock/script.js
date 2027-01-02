const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const CUT = .05, INK = '#16182b', BOARD = '#ddd7c3', BOARD2 = '#c4bda6', STICK = '#e9ddb4', HEAD = '#d8391f';
const SETS = {
  'Mixed': [['#f6c21c', '#d8391f'], ['#f4f1e6', '#2a7fb5'], ['#d8391f', '#f6c21c'], ['#8fd0e8', '#d8391f'], ['#f4f1e6', '#0f6b4a'], ['#f6c21c', '#2a7fb5']],
  'Egg and brick': [['#f6c21c', '#d8391f'], ['#d8391f', '#f6c21c'], ['#f6c21c', '#d8391f'], ['#f4f1e6', '#d8391f'], ['#d8391f', '#f6c21c'], ['#f6c21c', '#d8391f']],
  'Sky and white': [['#8fd0e8', '#f4f1e6'], ['#f4f1e6', '#2a7fb5'], ['#8fd0e8', '#f6c21c'], ['#f4f1e6', '#3f9cc9'], ['#8fd0e8', '#d8391f'], ['#f4f1e6', '#2a7fb5']],
};
const NAMES = ['fish', 'ship', 'rooster', 'hand', 'sun', 'boot'];
const GUESS = [[/shop|store|buy|cart|bag|market|fish|food|menu/i, 'fish'], [/letter|mail|post|news|journal|blog|ship|deliver/i, 'ship'], [/hour|open|time|day|morning|when|dawn|book/i, 'rooster'], [/map|find|where|visit|walk|place|route|boot/i, 'boot'], [/contact|hand|help|talk|hello|write|call|about|us$/i, 'hand'], [/sun|summer|light|home|start/i, 'sun']];
function parse(text) {
  const out = [];
  for (const raw of String(text || '').split(',').map((s) => s.trim()).filter(Boolean)) {
    const k = raw.lastIndexOf(':'); let name = raw, pic = '';
    if (k > 0) { name = raw.slice(0, k).trim(); pic = raw.slice(k + 1).trim().toLowerCase(); }
    if (!NAMES.includes(pic)) pic = (GUESS.find(([re]) => re.test(name)) || [0, ''])[1];
    if (!pic || out.some((x) => x.pic === pic)) pic = NAMES.find((n) => !out.some((x) => x.pic === n) && n !== pic) || NAMES[out.length % 6];
    out.push({ name: name || raw, pic });
  }
  return out.slice(0, 6);
}

/* ---- the pictures: two colours only. a = second colour plate, p = paper knocked out of it, k = dark ink, q = paper knocked out of the ink ---- */
const F = (c, d, rule) => ({ t: 'f', c, p: new Path2D(d), rule }), S = (c, d, w) => ({ t: 's', c, p: new Path2D(d), w }), G = (m, ops) => ({ t: 'g', m, ops });
const N = (v) => Math.round(v * 10) / 10;
const leaf = (bx, by, ang, len, wd, bend) => { const a = ang * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx, tx = bx + dx * len + nx * bend, ty = by + dy * len + ny * bend, mx = bx + dx * len * .5 + nx * bend * .35, my = by + dy * len * .5 + ny * bend * .35; return 'M' + N(bx) + ' ' + N(by) + 'Q' + N(mx + nx * wd / 2) + ' ' + N(my + ny * wd / 2) + ' ' + N(tx) + ' ' + N(ty) + 'Q' + N(mx - nx * wd / 2) + ' ' + N(my - ny * wd / 2) + ' ' + N(bx) + ' ' + N(by) + 'Z'; };
const circ = (x, y, r) => 'M' + N(x - r) + ' ' + N(y) + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0Z';
const wave = (y, r, x0, x1, off) => { let d = 'M' + (x0 - 2 * r) + ' ' + y; for (let x = x0 - 2 * r + (off || 0); x < x1 + 2 * r; x += 2 * r) d += 'a' + r + ' ' + r + ' 0 0 1 ' + 2 * r + ' 0'; return d; };
const PICS = {
  fish() {
    const body = 'M-75 4C-70-12-40-30-5-30C25-30 45-16 58-6L78-30C70-12 68-6 70 0C68 8 72 18 80 32L58 9C42 24 15 34-12 32C-40 30-66 22-75 4Z', dorsal = 'M-18-29C-14-46 2-58 28-56C24-46 26-34 40-16L20-22Z', belly = 'M10 30C14 42 26 50 40 48C34 40 34 32 38 18Z';
    let sc = ''; const hh = (x) => (x < 10 ? 25 : 25 - (x - 10) * .42);
    for (let r = 0; r < 6; r++) for (let k = 0; k < 9; k++) { const x = -24 + k * 10.5 + (r % 2) * 5.2, y = -21 + r * 8.6; if (Math.abs(y) + 5 < hh(x) && x < 52) sc += 'M' + N(x - 4.4) + ' ' + N(y) + 'a4.4 4.4 0 0 1 8.8 0'; }
    let rib = ''; for (let i = 0; i < 5; i++) { const y = -24 + i * 12; rib += 'M62 ' + N(-2 + i * 2) + 'L' + (76 + (i === 0 || i === 4 ? 0 : 2)) + ' ' + y; }
    const fish = [F('a', body), F('a', dorsal), F('a', belly), S('k', body, 3.4), S('k', dorsal, 3), S('k', belly, 3), F('p', circ(-53, -6, 9.6)), F('k', circ(-51.6, -6, 5.2)), S('k', 'M-37-23C-29-10-29 10-37 23', 4.2), S('k', sc, 2.5), S('k', rib, 2.6), F('k', 'M-30 6C-22 18-16 24-4 27C-8 16-14 10-30 6Z')];
    let sea = ''; for (let i = 0; i < 6; i++) sea += 'M' + (i * 22 - 8) + ' ' + (114 + (i % 2) * 5) + 'a6 6 0 0 1 12 0';
    return [F('a', wave(112, 9, 0, 100, 0) + 'L102 140L-2 140Z'), S('k', sea, 3.2), S('k', wave(124, 9, 0, 100, 9), 3), F('a', circ(14, 68, 3.3)), F('a', circ(86, 58, 4.4)), F('a', circ(90, 40, 2.6)), F('k', circ(10, 50, 2.2)), G([.9 * Math.cos(1.08), .9 * Math.sin(1.08), -.9 * Math.sin(1.08), .9 * Math.cos(1.08), 52, 55], fish)];
  },
  ship() {
    const masts = [[22, 26, [[56, 82, 26], [32, 52, 21]]], [50, 8, [[56, 82, 36], [32, 53, 29], [12, 29, 21]]], [78, 30, [[58, 82, 26], [36, 55, 21]]]];
    const a = [F('a', 'M-5 103C20 99 50 99 105 103L105 140L-5 140Z')], k = [], q = [];
    let sea = '', seas = ''; for (let i = 0; i < 6; i++) { sea += 'M' + (i * 19 - 6) + ' 111a7 7 0 0 1 14 0'; seas += 'M' + (i * 19 + 4) + ' 123a7 7 0 0 1 14 0'; }
    for (const [cx, top, tiers] of masts) {
      for (const [y0, y1, w] of tiers) { const sail = 'M' + N(cx - w * .46) + ' ' + y0 + 'L' + N(cx + w * .46) + ' ' + y0 + 'L' + N(cx + w * .5) + ' ' + y1 + 'Q' + cx + ' ' + (y1 - 6) + ' ' + N(cx - w * .5) + ' ' + y1 + 'Z'; a.push(F('a', sail)); k.push(S('k', sail, 2.6)); k.push(S('k', 'M' + N(cx - w * .16) + ' ' + y0 + 'L' + N(cx - w * .17) + ' ' + (y1 - 2) + 'M' + N(cx + w * .16) + ' ' + y0 + 'L' + N(cx + w * .17) + ' ' + (y1 - 2), 1.9)); k.push(F('k', 'M' + N(cx - w * .56) + ' ' + (y0 - 1.8) + 'h' + N(w * 1.12) + 'v3.6h' + N(-w * 1.12) + 'Z')); }
      k.push(F('k', 'M' + (cx - 1.6) + ' ' + top + 'h3.2v' + (90 - top) + 'h-3.2Z'));
      k.push(F('k', 'M' + (cx + 1.6) + ' ' + (top - 2) + 'l14 3.4l-4 4.2l4 4.2l-14 3.4Z'));
    }
    k.push(F('k', 'M2 86C28 92 68 92 98 80L90 106C62 113 34 113 12 106Z' + circ(16, 96, 2.5) + circ(30, 98, 2.5) + circ(44, 99, 2.5) + circ(58, 99, 2.5) + circ(72, 97, 2.5) + circ(85, 94, 2.5), 'evenodd'));
    k.push(F('q', 'M6 89C30 95 68 95 95 84L93 88C67 99 30 99 7 93Z'));
    k.push(F('k', 'M92 86L100 74L96 90Z'), S('k', 'M93 84L99 72', 3));
    k.push(S('k', sea, 3.2), S('k', seas, 3.2));
    return [...a, ...q, ...k];
  },
  rooster() {
    let rays = ''; for (let i = 0; i < 9; i++) { const a0 = (-176 + i * 20) * Math.PI / 180, a1 = a0 + 10 * Math.PI / 180; rays += 'M56 72L' + N(56 + 130 * Math.cos(a0)) + ' ' + N(72 + 130 * Math.sin(a0)) + 'L' + N(56 + 130 * Math.cos(a1)) + ' ' + N(72 + 130 * Math.sin(a1)) + 'Z'; }
    const body = 'M32.6 99.5A27 20 -30 1 1 79.4 72.5A27 20 -30 1 1 32.6 99.5Z', neck = 'M27 38C22 56 24 72 34 88L58 80C48 66 46 52 45 42Z', head = circ(35, 33, 11), comb = 'M29 28C25 17 29 10 34 16C35 8 41 8 42 15C46 10 51 15 47 25Z', wattle = 'M27 42C22 48 26 57 31 53C33 49 32 45 31 42Z';
    const tails = [[-98, 64, 17, -6], [-72, 70, 18, 4], [-46, 62, 17, 8], [-22, 48, 15, 8]], tk = [], ta = [];
    for (const [ang, len, wd, bend] of tails) { const bx = 80, by = 74; tk.push(F('k', leaf(bx, by, ang, len, wd, bend) + leaf(bx + 9 * Math.cos(ang * Math.PI / 180), by + 9 * Math.sin(ang * Math.PI / 180), ang, len * .72, wd * .42, bend * .7), 'evenodd')); ta.push(F('a', leaf(bx + 9 * Math.cos(ang * Math.PI / 180), by + 9 * Math.sin(ang * Math.PI / 180), ang, len * .72, wd * .42, bend * .7))); }
    return [F('a', rays), F('a', comb), F('a', wattle), ...ta, S('k', body, 9), S('k', neck, 9), S('k', head, 9), F('q', body), F('q', neck), F('q', head), ...tk, F('a', comb), F('a', wattle), S('k', comb, 2.6), S('k', wattle, 2.6), F('k', 'M24 31L10 37L24 41Z'), F('q', circ(32, 31, 4.2)), F('k', circ(31.4, 31, 2.4)), F('a', leaf(50, 76, 18, 34, 24, 6)), S('k', leaf(50, 76, 18, 34, 24, 6), 2.6), S('k', 'M58 80q8 2 13 8M55 87q8 2 12 8M64 77q9 1 15 6', 2.6), S('k', 'M50 103L47 122M62 99L66 122', 4.4), S('k', 'M47 122L36 126M47 122L46 129M47 122L56 127M66 122L64 129M66 122L76 126M66 122L74 129', 3.4)];
  },
  boot() {
    const body = 'M46 8L86 6L86 78C91 82 94 88 94 98L94 106L6 106C-1 106-2 96 6 92C22 89 36 83 40 70Z', cap = 'M6 92C20 90 30 86 35 75L23 72C19 83 12 88 6 92Z';
    let tread = ''; for (let i = 0; i < 9; i++) tread += 'M' + N(7 + i * 6.7) + ' 106h4v5h-4Z';
    let lace = ''; for (let i = 0; i < 5; i++) { const y = 28 + i * 9.6, x = 46 - i * .9; lace += 'M' + N(x) + ' ' + N(y) + 'L' + N(x + 20) + ' ' + N(y + 6) + 'M' + N(x + 20) + ' ' + N(y) + 'L' + N(x) + ' ' + N(y + 6); }
    let stitch = ''; for (let i = 0; i < 5; i++) { const t = i / 5, x = 8 + t * 24, y = 89 - t * 12; stitch += 'M' + N(x) + ' ' + N(y) + 'l3.6 -1.6'; }
    return [F('a', body), S('k', body, 3.6), F('p', cap), S('k', cap, 3), S('k', stitch, 2.2), F('k', 'M44 5L88 3L88 22L45 24Z'), S('k', 'M88 12C99 12 101 28 90 34', 4.2), F('k', 'M2 104L96 104L96 112L4 112C0 112 0 104 2 104ZM64 112L96 112L96 122L64 122Z' + tread, 'evenodd'), S('k', lace, 2.8), F('q', 'M52 9h4v4h-4ZM62 9h4v4h-4ZM72 9h4v4h-4Z'), F('a', circ(14, 120, 3.4)), F('a', circ(26, 126, 2.3)), F('a', circ(6, 125, 1.9))];
  },
  hand() {
    const sil = 'M44 13A7.5 7.5 0 0 1 59 13L59 46L76 46A7.5 7.5 0 0 1 76 61L74 61A7.5 7.5 0 0 1 74 76L70 76A7 7 0 0 1 70 90L70 96L72 112L28 112L26 90L26 66A9 9 0 0 1 44 66Z';
    return [F('a', sil), S('k', sil, 3), S('k', 'M59 46L59 90M59 61L75 61M59 76L72 76M44 66L44 92', 2.6), S('k', 'M48 24L48 15A3.5 3.5 0 0 1 55 15L55 24', 2.4), F('k', 'M24 108L76 108L81 130L21 130Z'), F('q', circ(40, 120, 3.2) + circ(62, 120, 3.2)), S('k', 'M38 2L31 -5M64 4L71 -3M51 -2L51 -9', 3.4)];
  },
  sun() {
    const disc = circ(50, 94, 27), bars = []; let rays = '', wav = '';
    for (const [y, h] of [[88, 4.5], [98, 5.5], [108, 6.5], [118, 7.5]]) { const hw = Math.sqrt(Math.max(0, 27 * 27 - (y + h / 2 - 94) ** 2)); bars.push('M' + N(50 - hw) + ' ' + y + 'h' + N(2 * hw) + 'v' + h + 'h' + N(-2 * hw) + 'Z'); }
    for (let i = 0; i < 18; i++) { const a = (i * 20 + 5) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); if (i % 2) { rays += 'M' + N(50 + 33 * c - 4.4 * s) + ' ' + N(94 + 33 * s + 4.4 * c) + 'L' + N(50 + 66 * c) + ' ' + N(94 + 66 * s) + 'L' + N(50 + 33 * c + 4.4 * s) + ' ' + N(94 + 33 * s - 4.4 * c) + 'Z'; } else { let d = ''; for (let j = 0; j <= 8; j++) { const r = 33 + j * 4.2, w = Math.sin(j * 1.35) * 3.6; d += (j ? 'L' : 'M') + N(50 + r * c - w * s) + ' ' + N(94 + r * s + w * c); } wav += d; } }
    return [F('a', disc), S('a', wav, 5.2), F('k', rays), S('k', disc, 3.6), F('k', bars.join(''))];
  },
};
const cache = {}; const pic = (n) => (cache[n] ??= PICS[n]());

/* ---- the frame: thick, ink laid on a little unevenly, corners cut by whoever made the plate ---- */
function ringPath(bw, bh, m, t, s, it) {
  const out = new Path2D(), ring = new Path2D(), pol = (inset, cc) => {
    const x0 = inset, y0 = inset, x1 = bw - inset, y1 = bh - inset, V = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], D = [[1, 0], [0, 1], [-1, 0], [0, -1]], pts = [];
    const wob = (u, ph) => s * (.0042 * Math.sin(u * .033 + ph) + .0026 * Math.sin(u * .091 + ph * 2.3));
    for (let j = 0; j < 4; j++) {
      const dIn = D[(j + 3) % 4], dOut = D[j], st = it.corners[j], v = V[j];
      if (st === 's') pts.push(v); else if (st === 'c') { pts.push([v[0] - dIn[0] * cc, v[1] - dIn[1] * cc]); pts.push([v[0] + dOut[0] * cc, v[1] + dOut[1] * cc]); } else { for (let q = 0; q <= 6; q++) { const th = q / 6 * Math.PI / 2; pts.push([v[0] - dIn[0] * cc * Math.cos(th) + dOut[0] * cc * Math.sin(th), v[1] - dIn[1] * cc * Math.cos(th) + dOut[1] * cc * Math.sin(th)]); } }
      const A = pts[pts.length - 1], B = V[(j + 1) % 4], stB = it.corners[(j + 1) % 4], e = stB === 's' ? 0 : cc, end = [B[0] - D[j][0] * e, B[1] - D[j][1] * e], L = Math.hypot(end[0] - A[0], end[1] - A[1]), n = Math.max(1, Math.round(L / (s * .06))), nx = -D[j][1], ny = D[j][0];
      for (let q = 1; q < n; q++) { const u = q / n, w = wob(j * 400 + u * L + A[0] * .3 + A[1] * .3, it.seed % 7 + inset * .1 + j); pts.push([A[0] + (end[0] - A[0]) * u + nx * w, A[1] + (end[1] - A[1]) * u + ny * w]); }
    }
    return pts;
  };
  const po = pol(m, s * .085), pi = pol(m + t, s * .05);
  for (const [P, pts] of [[out, po], [ring, po], [ring, pi]]) { pts.forEach(([x, y], i) => (i ? P.lineTo(x, y) : P.moveTo(x, y))); P.closePath(); }
  return { out, ring };
}

/** The holes in thin ink: a tile of tiny paper-coloured specks, laid over the finished label. */
function speckTile(paper, thin, R, seed) {
  const T = 320, cv = document.createElement('canvas'); cv.width = cv.height = Math.round(T * R); const c = cv.getContext('2d'), r = rng(seed); c.scale(R, R); c.fillStyle = paper;
  const n = 90 + thin * 16, big = 3 + thin * .12;
  for (let i = 0; i < n; i++) { const x = r() * T, y = r() * T, rad = .5 + r() * r() * 1.5; c.beginPath(); c.ellipse(x, y, rad * (.8 + r() * .6), rad, r() * 3, 0, 7); c.fill(); if (r() < .16) { for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x + (r() - .5) * 5, y + (r() - .5) * 5, .4 + r() * .8, 0, 7); c.fill(); } } }
  for (let i = 0; i < big; i++) { const x = r() * T, y = r() * T, rad = 1.8 + r() * 2.4; c.beginPath(); c.ellipse(x, y, rad * 1.4, rad * .7, r() * 3, 0, 7); c.fill(); }
  return cv;
}

export function mount(root, options = {}) {
  let o = { links: 'Shop:fish, Letters:ship, Hours:rooster, Map:boot, Contact:hand', current: 1, papers: 'Mixed', slip: 40, thin: 40, grow: 60, ...options };
  const q = (k) => root.querySelector('.mt-air-dock__' + k), cv = root.querySelector('canvas'), cx = cv.getContext('2d'), list = q('list'), original = [...list.children], still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), sig = { signal: stop.signal };
  let c = cx, bms = [], pats = {}, spent = 0, items = [], anchors = [], st = [], W = 0, H = 0, R = 1, beat = 0, last = 0, near = true, gone = false, ready = false, mode = 'row', slot = '#0a2a20', kc = .7, ka = .83;
  let hov = -1, foc = -1, down = -1, pm = 0, pmT = 0, env = 0, envT = 0, rects = [], tiles = {}, tileKey = '', fresh = true;
  const reduce = () => still.matches;
  const SL = () => (.4 + 3.2 * o.slip / 100);

  const build = () => {
    items = parse(o.links); const set = SETS[o.papers] || SETS.Mixed;
    items.forEach((it, i) => { const h = [...it.name].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7), r = rng(h + i * 977); it.paper = set[i % 6][0]; it.second = set[i % 6][1]; it.seed = h + i * 13; it.left = i % 2 === 0; it.word = it.name.toUpperCase().slice(0, 16); it.ang = r() * 6.28; it.mag = .6 + r() * .9; it.tilt = (r() - .5) * .022; it.dx = (r() - .5) * .014; it.dy = (r() - .5) * .014; it.off = [r() * 320, r() * 320]; it.corners = [['c', 'c', 's', 'n'], ['s', 'c', 'c', 's'], ['n', 's', 'c', 'c'], ['c', 's', 'n', 'c'], ['s', 'n', 's', 'c'], ['c', 'c', 'n', 's']][(h + i) % 6]; it.ops = pic(it.pic); it.flip = it.pic === 'fish' || it.pic === 'boot'; });
    list.textContent = '';
    anchors = items.map((it, i) => {
      const li = document.createElement('li'), a = document.createElement('a'), s = document.createElement('span');
      a.className = 'mt-air-dock__link'; a.setAttribute('href', '#' + (it.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'page')); a.draggable = false; s.className = 'mt-air-dock__name'; s.textContent = it.name; a.append(s); li.append(a); list.append(li);
      a.addEventListener('focus', () => { if (a.matches(':focus-visible')) { foc = i; pmT = restCentre(i); envT = 1; if (fresh || env < .02) pm = pmT; wake(); } }, sig);
      a.addEventListener('blur', () => { if (foc === i) { foc = -1; if (hov < 0) envT = 0; wake(); } }, sig);
      a.addEventListener('pointerdown', (e) => { if (e.button === 0) { down = i; wake(); } }, sig);
      a.addEventListener('click', () => { o.current = i + 1; syncCurrent(); wake(); root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail: { index: i, name: it.name, href: a.getAttribute('href') } })); root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { current: i + 1 }, own: true } })); }, sig);
      return a;
    });
    syncCurrent(); if (ready) root.setAttribute('data-live', '');
  };
  const syncCurrent = () => anchors.forEach((a, i) => (o.current === i + 1 ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const fresher = (intro) => { st = items.map((_, i) => ({ open: o.current === i + 1 ? .42 : 0, ov: 0, press: 0, pv: 0, rise: intro ? 1 : 0, rv: 0, wait: .05 + i * .075 })); fresh = !!intro; };

  const colours = () => { const e = document.createElement('i'); root.append(e); e.style.color = 'var(--slot)'; slot = getComputedStyle(e).color; e.remove(); };
  const metrics = () => { c.font = '100px "Rubik Mono One"'; const m = c.measureText('H'); kc = (m.actualBoundingBoxAscent || 70) / 100; ka = (c.measureText('M').width || 83) / 100; };

  /* ---- where every box stands ---- */
  const n = () => items.length;
  const pitchOf = () => { const len = mode === 'row' ? W : H, gap = gapOf(); return (len - (mode === 'row' ? W * .02 : H * .02) - gap * (n() - 1)) / n(); };
  const gapOf = () => clamp((mode === 'row' ? W : H) * .008, 3, 9);
  const restCentre = (i) => { const p = pitchOf(), g = gapOf(), m0 = mode === 'row' ? W * .01 : H * .01; return m0 + i * (p + g) + p / 2; };
  const Amp = () => (1.9 * o.grow / 100);
  function layout() {
    const cnt = n(); if (!cnt || !W) return;
    const gap = gapOf(), pitch = pitchOf(), m0 = mode === 'row' ? W * .01 : H * .01, A = Amp() * env, w = [];
    let sum = 0; for (let i = 0; i < cnt; i++) { const d = (pm - restCentre(i)) / pitch, v = 1 + A * Math.exp(-(d * d) / .5625); w.push(v); sum += v; }
    const len = (mode === 'row' ? W * .98 : H * .98) - gap * (cnt - 1); let pos = m0; rects = [];
    let size = w.map((v) => len * v / sum);
    if (mode === 'row') {
      /* a box never grows wider than it is tall: the room that is left goes to the others */
      const dv0 = Math.min(.27 * pitch * 1.8, .2 * H), top = Math.max(pitch, (H - dv0 * 1.3 - 4) / (1 - CUT) / 1.04), tall = clamp(.88 * H / pitch, 1, 2.2) > 1.12, free = w.map(() => true);
      for (let pass = 0; pass < 4; pass++) { let fixed = 0, fw = 0; size.forEach((b, i) => { if (!free[i]) fixed += b; else fw += w[i]; }); if (fw <= 0) break; size = size.map((b, i) => (free[i] ? (len - fixed) * w[i] / fw : b)); let hit = false; size.forEach((b, i) => { if (tall && free[i] && b > top) { size[i] = top; free[i] = false; hit = true; } }); if (!hit) break; }
    }
    if (mode === 'row') {
      const r = clamp(.88 * H / pitch, 1, 2.2);
      for (let i = 0; i < cnt; i++) { const b = size[i], dv = Math.min(.27 * b, .2 * H), hcap = (H - dv * 1.3 - 4) / (1 - CUT), h = Math.min(r * b, hcap), s = st[i], y = H - (1 - CUT) * h + s.rise * h * 1.08 + s.press * h * .02; rects.push({ x: pos, y, w: b, h, dv }); pos += b + gap; }
    } else {
      const hmax = pitch * (1 + Amp()), room = Math.min(.27 * hmax * 1.3, W * .3), bw = Math.min(W * 1.05 - W * .02 - room, 3.6 * pitch), xl = W * 1.05 - bw;
      for (let i = 0; i < cnt; i++) { const hh = size[i], s = st[i], dv = Math.min(.27 * hh, room); rects.push({ x: xl + s.rise * bw * 1.08 + s.press * hh * .02, y: pos, w: bw, h: hh, dv }); pos += hh + gap; }
    }
  }

  /* ---- drawing ---- */
  function drawOps(ops, plate, col, slip, alpha) {
    for (const op of ops) {
      if (op.t === 'g') { c.save(); c.transform(...op.m); drawOps(op.ops, plate, col, slip, alpha); c.restore(); continue; }
      const second = op.c === 'a' || op.c === 'p'; if ((plate === 'a') !== second) continue;
      c.fillStyle = c.strokeStyle = op.c === 'a' ? col.second : op.c === 'k' ? INK : col.paper; c.globalAlpha = op.c === 'a' || op.c === 'k' ? alpha : 1;
      if (op.t === 'f') c.fill(op.p, op.rule || 'nonzero'); else { c.lineWidth = op.w; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(op.p); }
    }
    c.globalAlpha = 1;
  }
  function drawLabel(it, bw, bh, idx, vis) {
    const s = Math.min(bw, bh * 1.15), m = .042 * s, t = .042 * s, land = bw > bh * 1.12, px = Math.max(.9, s / 290);
    c.fillStyle = it.paper; c.fillRect(0, 0, bw, bh);
    c.save(); c.translate(bw / 2, bh / 2); c.rotate(it.tilt); c.translate(-bw / 2 + it.dx * s, -bh / 2 + it.dy * s);
    const { out, ring } = ringPath(bw, bh, m, t, s, it), sl = SL() * px * it.mag, sx = Math.cos(it.ang) * sl, sy = Math.sin(it.ang) * sl, col = { paper: it.paper, second: it.second };
    c.save(); c.clip(out);
    /* the picture */
    const inner0 = m + t;
    const ps = land ? Math.min(bh * 1.22 / 130, vis * .52 / 100) : Math.min(bw * .86 / 100, bh * .72 / 130), pcx = land ? vis - ps * 44 - inner0 : bw * (it.left ? .56 : .44), pcy = land ? bh * .52 : bh * .6;
    c.save(); c.translate(pcx, pcy); c.scale((it.flip ? -1 : 1) * ps, ps); c.translate(-50, -65);
    c.save(); c.translate(sx / ps * (it.flip ? -1 : 1), sy / ps); drawOps(it.ops, 'a', col, 0, .97); c.restore(); drawOps(it.ops, 'k', col, 0, .98); c.restore();
    /* the word, set into the picture: ink over, the second colour slipped under it */
    const word = it.word, len = [...word].length, inner = m + t + .045 * s;
    if (!land && len <= 9) {
      const fs = Math.min((bh * .9 - inner * 2) / (len * kc * 1.18), bw * .38 / ka), pitch = fs * kc * 1.18, x = it.left ? inner + fs * ka / 2 : bw - inner - fs * ka / 2;
      c.font = '400 ' + N(fs) + 'px "Rubik Mono One"'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.lineJoin = 'round'; c.strokeStyle = it.paper; c.lineWidth = fs * .17; [...word].forEach((ch, i) => c.strokeText(ch, x, inner + i * pitch + fs * kc + (pitch - fs * kc) * .5)); for (const [col2, dx, dy] of [[it.second, sx * 1.8 + fs * .035, sy * 1.8 + fs * .03], [INK, 0, 0]]) { c.fillStyle = col2; [...word].forEach((ch, i) => c.fillText(ch, x + dx, inner + i * pitch + fs * kc + dy + (pitch - fs * kc) * .5)); }
    } else {
      const fs = Math.min(bh * (land ? .46 : .22) / kc, (land ? vis - inner * 2 - ps * 100 * .62 : bw - inner * 2) / (len * ka)), x = inner, y = land ? bh * .5 + fs * kc / 2 : inner + fs * kc * 1.1;
      c.font = '400 ' + N(fs) + 'px "Rubik Mono One"'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      c.lineJoin = 'round'; c.strokeStyle = it.paper; c.lineWidth = fs * .17; c.strokeText(word, x, y); c.fillStyle = it.second; c.fillText(word, x + sx * 1.8 + fs * .035, y + sy * 1.8 + fs * .03); c.fillStyle = INK; c.fillText(word, x, y);
    }
    c.restore();
    c.fillStyle = INK; c.globalAlpha = .98; c.fill(ring, 'evenodd'); c.globalAlpha = 1;
    /* the ink is thin: holes, and a rule of stripes where the roller ran dry */
    const tk = tiles[it.paper] || (tiles[it.paper] = speckTile(it.paper, o.thin, R, it.seed)), pat = pats[it.paper] || (pats[it.paper] = c.createPattern(tk, 'repeat')), k = clamp(s / 290, .6, 2.2);
    pat.setTransform(new DOMMatrix([k / R, 0, 0, k / R, it.off[0], it.off[1]])); c.fillStyle = pat; c.fillRect(-4, -4, bw + 8, bh + 8);
    c.restore();
  }
  function drawDrawer(rc, open, idx) {
    if (open < .003) return; const b = mode === 'row' ? rc.w : rc.h, dv = rc.dv * open, lip = dv * .56, hd = dv * .5, sr = rng(idx * 101 + 7);
    c.save(); if (mode === 'row') c.translate(rc.x, rc.y); else { c.translate(rc.x, rc.y); c.transform(0, 1, 1, 0, 0, 0); }
    const x0 = b * .06, x1 = b * .94, cnt = Math.max(5, Math.round(b * .88 / (b * .085)));
    for (let i = 0; i < cnt; i++) {
      if (i === 3 && idx % 2) continue; const u = (i + .5) / cnt, x = mix(x0, x1, u) + (sr() - .5) * b * .012, hw = b * .05, top = -lip - hd * (.62 + sr() * .5) * (i === cnt - 2 ? .78 : 1), tilt = i === 1 ? .14 : (sr() - .5) * .05;
      c.save(); c.translate(x, -lip + 4); c.rotate(tilt); c.fillStyle = STICK; c.fillRect(-b * .012, top + lip - 4, b * .024, -top - lip + 12); c.fillStyle = i === cnt - 3 ? INK : HEAD; c.beginPath(); c.ellipse(0, top + lip - 4, hw / 2, hw * .62, 0, 0, 7); c.fill(); c.restore();
    }
    c.fillStyle = BOARD; c.fillRect(x0, -lip, x1 - x0, lip + 6); c.fillStyle = BOARD2; c.fillRect(x0, -lip, x1 - x0, Math.max(2.5, b * .016)); c.fillStyle = slot; c.fillRect(x0, -Math.max(4, b * .03), x1 - x0, Math.max(4, b * .03) + 1);
    c.restore();
  }
  /** A label is drawn into a bitmap of its own; while a box is on the move the bitmap is stretched, and drawn again sharp once it has settled. */
  function bitmap(i, rc, vis, settled) {
    const it = items[i]; let bm = bms[i]; const key = it.name + it.pic + it.paper + it.second + o.slip + o.thin + R + mode;
    const dev = bm ? Math.max(Math.abs(rc.w - bm.w) / bm.w, Math.abs(rc.h - bm.h) / bm.h) : 9;
    if (!bm || bm.key !== key || (settled ? dev > .002 || Math.abs(vis - bm.vis) > 1 : dev > .06 && spent < 3)) {
      spent++; if (!bm) bm = bms[i] = { cv: document.createElement('canvas') };
      bm.cv.width = Math.ceil(rc.w * R); bm.cv.height = Math.ceil(rc.h * R); bm.w = rc.w; bm.h = rc.h; bm.vis = vis; bm.key = key;
      const g = bm.cv.getContext('2d'); g.setTransform(bm.cv.width / rc.w, 0, 0, bm.cv.height / rc.h, 0, 0); c = g; drawLabel(it, rc.w, rc.h, i, vis); c = cx;
    }
    return bm;
  }
  function draw(settled) {
    c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H); if (!rects.length) return; spent = 0;
    for (let i = 0; i < rects.length; i++) {
      const rc = rects[i], it = items[i]; if (!rc || !it) continue;
      drawDrawer(rc, st[i].open, i);
      const bm = bitmap(i, rc, rc.w - (mode === 'col' ? W * .05 : 0), settled); c.drawImage(bm.cv, rc.x, rc.y, rc.w, rc.h);
    }
    anchors.forEach((a, i) => { const rc = rects[i]; if (!rc) return; const s = a.style; s.left = N(rc.x) + 'px'; s.top = N(rc.y) + 'px'; s.width = N(rc.w) + 'px'; s.height = N(mode === 'row' ? H - rc.y + 8 : rc.h) + 'px'; });
  }

  /* ---- motion ---- */
  const target = (i) => (hov === i || foc === i ? 1 : o.current === i + 1 ? .42 : 0);
  function tick(ms) {
    beat = 0; const dt = Math.min(1 / 30, (ms - last) / 1000 || .016); last = ms; let busy = false;
    pm += (pmT - pm) * (1 - Math.exp(-dt * 19)); env += (envT - env) * (1 - Math.exp(-dt * 9)); if (Math.abs(pmT - pm) > .4 || Math.abs(envT - env) > .004) busy = true; else { pm = pmT; env = envT; }
    st.forEach((s, i) => {
      if (s.wait > 0) { s.wait -= dt; busy = true; return; }
      const to = target(i) + (down === i ? .06 : 0); s.ov += ((to - s.open) * 330 - s.ov * 21) * dt; s.open += s.ov * dt; if (Math.abs(to - s.open) > .004 || Math.abs(s.ov) > .02) busy = true; else { s.open = to; s.ov = 0; }
      const pt = down === i ? 1 : 0; s.pv += ((pt - s.press) * 400 - s.pv * 26) * dt; s.press += s.pv * dt; if (Math.abs(pt - s.press) > .004 || Math.abs(s.pv) > .02) busy = true; else { s.press = pt; s.pv = 0; }
      s.rv += ((0 - s.rise) * 130 - s.rv * 17) * dt; s.rise += s.rv * dt; if (Math.abs(s.rise) > .002 || Math.abs(s.rv) > .02) busy = true; else { s.rise = 0; s.rv = 0; }
    });
    if (!busy) fresh = false; layout(); draw(!busy); if (busy && near && !gone) beat = requestAnimationFrame(tick);
  }
  const rest = () => { pm = pmT; env = envT; st.forEach((s, i) => { s.open = target(i); s.ov = 0; s.press = down === i ? 1 : 0; s.pv = 0; s.rise = 0; s.rv = 0; s.wait = 0; }); layout(); draw(true); };
  function wake() { if (!ready || !W) return; if (reduce()) { rest(); return; } if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } }

  /* ---- input ---- */
  const local = (e) => { const r = root.getBoundingClientRect(), k = r.width / (root.offsetWidth || r.width) || 1; return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
  const aim = (e) => {
    const p = local(e), v = mode === 'row' ? p[0] : p[1]; if (envT < .5 && env < .05) pm = v; pmT = v; envT = 1;
    let k = 0, best = 1e9; for (let i = 0; i < n(); i++) { const d = Math.abs(v - restCentre(i)); if (d < best) { best = d; k = i; } }
    if (hov >= 0 && hov !== k && Math.abs(v - restCentre(hov)) < best + pitchOf() * .08) k = hov; hov = k; fresh = false; wake();
  };
  root.addEventListener('pointermove', aim, sig);
  root.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') aim(e); }, sig);
  root.addEventListener('pointerleave', () => { hov = -1; down = -1; if (foc < 0) envT = 0; wake(); }, sig);
  addEventListener('pointerup', () => { if (down >= 0) { down = -1; wake(); } }, sig);
  addEventListener('pointercancel', () => { down = -1; hov = -1; if (foc < 0) envT = 0; wake(); }, sig);
  root.addEventListener('keydown', (e) => {
    const at = anchors.indexOf(document.activeElement); if (at < 0) return; const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d) { anchors[clamp(at + d, 0, anchors.length - 1)].focus(); e.preventDefault(); } else if (e.key === 'Home') { anchors[0].focus(); e.preventDefault(); } else if (e.key === 'End') { anchors[anchors.length - 1].focus(); e.preventDefault(); }
  }, sig);

  const size = new ResizeObserver(() => {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; R = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * R); cv.height = Math.round(H * R);
    mode = W / H < 1.3 ? 'col' : 'row'; const k = R + '|' + o.thin; if (k !== tileKey) { tiles = {}; pats = {}; tileKey = k; } colours(); metrics(); if (!st.length) fresher(!reduce()); hov = foc >= 0 ? foc : -1; if (fresh && !reduce()) { layout(); draw(false); wake(); } else rest();
  }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { if (W) wake(); } else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (W) { colours(); draw(true); } });
  build(); fresher(!reduce());
  document.fonts.load('400 60px "Rubik Mono One"', 'SHOP').then(() => { if (gone) return; ready = true; root.setAttribute('data-live', ''); size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); });

  return {
    update(v) {
      const was = o; o = { ...o, ...v };
      if (was.links !== o.links) { const keep = hov; build(); fresher(false); hov = clamp(keep, -1, n() - 1); } else { if (was.papers !== o.papers || was.thin !== o.thin) { const op = st.map((s) => s.open); build(); st.forEach((s, i) => { if (op[i] != null) s.open = op[i]; }); } else syncCurrent(); }
      if (was.thin !== o.thin) { tiles = {}; pats = {}; tileKey = R + '|' + o.thin; }
      if (W) { colours(); rest(); }
    },
    replay() { fresher(!reduce()); if (W) { rest(); wake(); } },
    destroy() {
      gone = true; stop.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); look.disconnect(); cv.width = 0; for (const b of bms) if (b) b.cv.width = 0; bms = []; list.replaceChildren(...original); root.removeAttribute('data-live');
    },
  };
}
