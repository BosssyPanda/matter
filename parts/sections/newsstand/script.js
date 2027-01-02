const P = 'mt-newsstand';
const SAMPLE = 'The Staircase Nobody Climbs / Places / staircase / # | How to Read a Contract You Never Asked For, Line by Line / Words / folded-cloth / # | 3 Pots That Do for Everything / Kitchen / enamel-pots / # | The Chair in Every Waiting Room / Objects / tube-chair / # | Dahlias Planted Late / Gardens / dahlia / # | How to Read a Dune / Places / dunes / #';
const FACES = ['Anybody', 'Imbue', 'Rubik Mono One', 'Familjen Grotesk'];
// Loud paper, fourteen pairs. g: the ground, i: the ink (4.5:1 or better on the ground), h: a small loud mark, k: the ink on that mark, l: how light the ground is
const PALS = [
  { g: '#D91F14', i: '#FFF4E4', h: '#FFD400', k: '#14110F', l: 'mid' },
  { g: '#F4C20D', i: '#14110F', h: '#D91F14', k: '#FFF4E4', l: 'light' },
  { g: '#1F44D6', i: '#FFF4E4', h: '#FFD400', k: '#14110F', l: 'mid' },
  { g: '#F0ECE2', i: '#14110F', h: '#D91F14', k: '#FFF4E4', l: 'light' },
  { g: '#121110', i: '#F3E34A', h: '#F3E34A', k: '#121110', l: 'dark' },
  { g: '#F8C9D4', i: '#A3121F', h: '#A3121F', k: '#F8C9D4', l: 'light' },
  { g: '#BDEBD3', i: '#0F1412', h: '#0F1412', k: '#BDEBD3', l: 'light' },
  { g: '#A9D8F5', i: '#12307A', h: '#12307A', k: '#A9D8F5', l: 'light' },
  { g: '#FF6A1A', i: '#3B0F2E', h: '#3B0F2E', k: '#FF6A1A', l: 'mid' },
  { g: '#F3E7C9', i: '#0F5C3A', h: '#0F5C3A', k: '#F3E7C9', l: 'light' },
  { g: '#5B2BD6', i: '#F3E34A', h: '#F3E34A', k: '#2A0F6B', l: 'mid' },
  { g: '#0F5C3A', i: '#F8C9D4', h: '#FF6A1A', k: '#14110F', l: 'dark' },
  { g: '#3B0F2E', i: '#FF8A3D', h: '#FF8A3D', k: '#3B0F2E', l: 'dark' },
  { g: '#087070', i: '#FFF4E4', h: '#FFD400', k: '#14110F', l: 'mid' },
];
const ASPECT = 0.74, K0 = 1 / ASPECT * 100;    // a cover is 100 wide and K tall, in cover-width units: K0 at the least, taller when the wall has height to spare
const RISE = 11.3, PIVOT = 7.4;                  // sprite top above the paper, rail centre above the paper (same units)
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const pad2 = (n) => String(n).padStart(2, '0');
function seeded(seed) { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const ce = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls.split(' ').map((c) => `${P}__${c}`).join(' '); if (text != null) e.textContent = text; return e; };

function parse(text) {
  return String(text || '').split('|').map((chunk) => chunk.split(' / ').map((s) => s.trim())).filter((f) => f[0]).slice(0, 12)
    .map(([title, topic, picture, link]) => ({ title, topic: topic || '', picture: picture || '', link: safe(link) }));
}
const safe = (v) => (/^(javascript|data|vbscript):/i.test(String(v ?? '').replace(/[\u0000-\u0020]/g, '')) ? '#' : String(v || '#')); // a link from your data never runs as a program
function pictureUrl(p, cw) { if (!p) return ''; if (/^(https?:)?\/\//.test(p) || p.startsWith('/') || p.startsWith('data:') || p.startsWith('blob:')) return p; return `/assets/pictures/${p}${cw <= 440 ? '-800' : ''}.webp`; }

// ---------------------------------------------------------------- what kind of cover each article gets
function features(it, info) {
  const words = it.title.split(/\s+/).length, has = !!it.picture;
  return { words, has, digit: /\d{1,3}/.test(it.title), letterOk: /^[A-Za-z0-9]/.test(it.title), edge: info ? info.edge : 'busy', info };
}
const BASE = {
  A: (f) => (f.has ? (f.words <= 10 ? 3.2 : 1.6) : -99),
  B: (f) => (f.has ? 1.2 : 5) + (f.words >= 9 ? 3.2 : 0) + (f.words >= 11 ? 1.5 : 0),
  C: (f) => (f.has && f.letterOk && f.words <= 8 ? 2.6 + (f.edge === 'dark' ? 2.4 : 0) : -99),
  D: (f) => (f.has && f.words <= 8 ? 1.7 + (f.digit ? 3.4 : 0) : -99),
  E: (f) => (f.has && f.words <= 9 && f.edge !== 'busy' ? 2.2 + (f.edge === 'light' ? 2.6 : 0) : -99),
};
function chooseLayouts(items) {
  const n = items.length, used = {}, order = items.map((it, i) => ({ i, f: it.f })), pick = new Array(n);
  // the most constrained first: the ones that have one clear best choice
  order.sort((a, b) => spread(b.f) - spread(a.f));
  for (const { i, f } of order) {
    let best = null;
    for (const L of Object.keys(BASE)) {
      let s = BASE[L](f); if (s < -50) continue;
      s -= (used[L] || 0) * 3.4;
      if (pick[i - 1] === L || pick[i + 1] === L) s -= 2.2;
      if (!best || s > best.s) best = { L, s };
    }
    pick[i] = best ? best.L : 'B'; used[pick[i]] = (used[pick[i]] || 0) + 1;
  }
  return pick;
}
function spread(f) { const v = Object.values(BASE).map((fn) => fn(f)).filter((x) => x > -50).sort((a, b) => b - a); return (v[0] || 0) - (v[1] || 0); }
function hexL(h) { const c = [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
function assignPalettes(items) {        // every cover its own pair; the layout decides what the picture can stand on; neighbours alternate light and dark
  const n = items.length, taken = new Array(n).fill(-1), used = new Set(), off = hash(items.map((x) => x.title).join('|')) % PALS.length;
  const ok = (L, f, p) => { const l = PALS[p].l; if (L === 'E') return f.edge === 'dark' ? l === 'mid' : l !== 'dark'; if (L === 'C') return f.edge === 'dark' ? l === 'light' : f.edge === 'light' ? l !== 'light' : true; return true; };
  const rank = (L) => (L === 'E' ? 3 : L === 'C' ? 2 : L === 'D' ? 1 : 0);
  const order = items.map((_, i) => i).sort((a, b) => rank(items[b].layout) - rank(items[a].layout) || a - b);
  for (const i of order) {
    const it = items[i]; let c = PALS.map((_, p) => p).filter((p) => !used.has(p) && ok(it.layout, it.f, p)); if (!c.length) c = PALS.map((_, p) => p).filter((p) => !used.has(p)); if (!c.length) c = PALS.map((_, p) => p);
    const sc = (p) => ((taken[i - 1] >= 0 && PALS[taken[i - 1]].l === PALS[p].l) ? 2 : 0) + ((taken[i + 1] >= 0 && PALS[taken[i + 1]].l === PALS[p].l) ? 2 : 0) + ((p * 5 + i * 3 + off) % PALS.length) / PALS.length;
    c.sort((a, b) => sc(a) - sc(b)); taken[i] = c[0]; used.add(c[0]);
  }
  return taken;
}

// ---------------------------------------------------------------- the plan: how big the covers are and where every rail and cover stands
const plateH = (H) => Math.min(46, Math.max(38, Math.round(H * 0.056)));
function plan(n, W, H, overlap, plates, prow = 1, ptile = 0) {
  const t = clamp(overlap, 0, 100) / 100, tiny = W < 200;
  const mx = tiny ? 6 : clamp(W * 0.0284, 10, 40), Wu = W - 2 * mx;
  const ph = plates ? plateH(H) : 0, bm = Math.max(14, H * 0.045);
  const zone = plates ? ph + (prow - 1) * ptile + bm : Math.max(8, H * 0.03);
  const tm = Math.max(6, H * 0.02), Hc = H - zone - tm;
  let best = null;
  for (let r = 1; r <= Math.min(n, 6); r++) {
    const c = Math.ceil(n / r), hmax = r === 1 ? (tiny ? 0.5 : 0.4) : 0.2, vmax = r === 1 ? 0 : 0.25, hE = hmax * (0.1 + 0.9 * t), vE = vmax * (0.1 + 0.9 * t);
    const cwW = c === 1 ? Wu : Wu / (1 + (c - 1) * (1 - hE)), cwH = Hc * 100 / (RISE + K0 + (r - 1) * K0 * (1 - vE) + 3);
    const cw = Math.min(cwW, cwH, n <= 2 ? W * 0.5 : W * 0.46);
    if (!best || cw > best.cw * 1.02) best = { r, c, cw, vE };
  }
  const { r, cw, vE } = best, u = cw / 100;
  const K = clamp((Hc / u - RISE - 3) / (1 + (r - 1) * (1 - vE)), K0, K0 + 12), sy = K * u * (1 - vE);
  const block = (RISE + K + (r - 1) * K * (1 - vE) + 3) * u, top0 = tm + RISE * u + Math.max(0, Hc - block) * 0.45;
  const rows = []; let left = n; for (let k = 0; k < r; k++) { const cnt = Math.ceil(left / (r - k)); rows.push(cnt); left -= cnt; }
  const pos = []; let id = 0;
  for (let k = 0; k < r; k++) {
    const cnt = rows[k]; let sx = cnt === 1 ? 0 : Math.min((Wu - cw) / (cnt - 1), cw * 1.18); const x0 = mx + (Wu - (cw + (cnt - 1) * sx)) / 2;
    for (let j = 0; j < cnt; j++) {
      const lastCol = j === cnt - 1, lastRow = k === r - 1;
      pos.push({ x: x0 + j * sx, y: top0 + k * sy, row: k, col: j, z: 10 + k * 24 + j, id: id++, vw: lastCol || sx >= cw ? 97.5 : sx / cw * 100 - 2.5, vb: lastRow ? K - 4 : sy / u - 14.6 });
    }
  }
  const rails = []; for (let k = 0; k < r; k++) rails.push({ y: top0 + k * sy - PIVOT * u, z: 8 + k * 24 });
  return { cw, ch: K * u, K, u, pos, rails, ph, zone, rows: r };
}

// ---------------------------------------------------------------- text fitting, by measuring: nothing is cut, nothing leaves its box
function fitLine(el, wPx, maxPx, cw) {            // one line, as large as the width allows
  el.style.fontSize = '100px'; const w = el.scrollWidth || el.offsetWidth || 1;
  const fs = Math.min(maxPx, 100 * wPx / w); el.style.fontSize = `${(Math.max(1, fs) / cw * 100).toFixed(3)}cqw`; return fs;
}
function fitWrap(el, wPx, hPx, maxPx, cw) {      // wrapped words: the largest size that fits the box, long words included
  let lo = 1, hi = Math.max(2, maxPx);
  const ok = (px) => { el.style.fontSize = `${px}px`; return el.offsetHeight <= hPx + 0.5 && el.scrollWidth <= wPx + 1; };
  if (ok(hi)) lo = hi; else { for (let i = 0; i < 14; i++) { const mid = (lo + hi) / 2; if (ok(mid)) lo = mid; else hi = mid; } }
  el.style.fontSize = `${(lo / cw * 100).toFixed(3)}cqw`; return lo;
}
function balance(words, k) {                        // the split into k lines whose lengths are the most alike
  const n = words.length, len = (a, b) => words.slice(a, b).join(' ').length, memo = new Map();
  const target = len(0, n) / k;
  const go = (i, left) => {
    const key = i * 16 + left; if (memo.has(key)) return memo.get(key);
    let res;
    if (left === 1) { const d = (len(i, n) - target) ** 2; res = { c: d, cut: [n] }; }
    else { res = { c: Infinity, cut: [] }; for (let j = i + 1; j <= n - left + 1; j++) { const d = (len(i, j) - target) ** 2, r = go(j, left - 1); if (d + r.c < res.c) res = { c: d + r.c, cut: [j, ...r.cut] }; } }
    memo.set(key, res); return res;
  };
  const cuts = go(0, k).cut; const lines = []; let a = 0; for (const b of cuts) { lines.push(words.slice(a, b).join(' ')); a = b; } return lines;
}
function fillLines(h2, text, wPx, hPx, lh, cw, caps, maxK = 8) {   // every line is set to the full width; the number of lines is the one that fills the height best
  const words = text.split(/\s+/), probe = ce('span', 'line'); probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font-size:100px;left:0;top:0'; h2.appendChild(probe);
  let best = null;
  const kMax = Math.min(words.length, maxK);
  for (let k = 1; k <= kMax; k++) {
    const lines = balance(words, k); const sizes = lines.map((l) => { probe.textContent = caps ? l.toUpperCase() : l; return 100 * wPx / Math.max(1, probe.offsetWidth); });
    const total = sizes.reduce((s, x) => s + x * lh, 0);
    if (total <= hPx && (!best || total > best.total)) best = { lines, sizes, total };
    if (!best && k === kMax) { const sc = hPx / total; best = { lines, sizes: sizes.map((x) => x * sc), total: hPx }; }
  }
  h2.removeChild(probe); h2.textContent = '';
  best.lines.forEach((l, i) => { const s = ce('span', 'line', caps ? l : l); s.style.fontSize = `${(best.sizes[i] / cw * 100).toFixed(3)}cqw`; h2.appendChild(s); h2.appendChild(document.createTextNode(' ')); });
  return best;
}

// ---------------------------------------------------------------- looking at a picture: is its backdrop clean and light, clean and dark, or busy?
async function look(src) {
  if (!src) return null;
  try {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async'; im.src = src; await im.decode();
    const c = document.createElement('canvas'); c.width = c.height = 24; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 24, 24);
    const d = x.getImageData(0, 0, 24, 24).data; let s = 0, s2 = 0, m = 0, count = 0;
    for (let yy = 0; yy < 24; yy++) for (let xx = 0; xx < 24; xx++) { const i = (yy * 24 + xx) * 4, l = (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255; m += l; if (yy < 2 || yy > 21 || xx < 2 || xx > 21) { s += l; s2 += l * l; count++; } }
    const mean = s / count, sd = Math.sqrt(Math.max(0, s2 / count - mean * mean));
    const bins = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
    for (let q = 0; q < 576; q++) {
      const r = d[q * 4], g = d[q * 4 + 1], b = d[q * 4 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0, l = (mx + mn) / 510;
      if (sat < 0.45 || l < 0.2 || l > 0.8) continue;
      const dd = mx - mn; let hu = mx === r ? ((g - b) / dd) % 6 : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; hu = ((hu * 60) + 360) % 360;
      const w = sat * (1 - Math.abs(l - 0.5)), bn = bins[Math.floor(hu / 30)]; bn.w += w; bn.r += r * w; bn.g += g * w; bn.b += b * w;
    }
    const top = bins.reduce((a, b) => (b.w > a.w ? b : a)), hex = (v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0');
    const acc = top.w > 14 ? `#${hex(top.r / top.w)}${hex(top.g / top.w)}${hex(top.b / top.w)}` : null;
    return { acc, edge: sd < 0.2 && mean > 0.6 ? 'light' : sd < 0.21 && mean < 0.3 ? 'dark' : 'busy', em: mean, mean: m / 576 };
  } catch (e) { return null; }
}

export function mount(root, options = {}) {
  const wall = root.querySelector(`.${P}__wall`), list = root.querySelector(`.${P}__covers`), topicsBox = root.querySelector(`.${P}__topics`), live = root.querySelector(`.${P}__live`);
  const keepList = list.innerHTML, keepTopics = topicsBox.innerHTML;
  let o = { articles: SAMPLE, overlap: 100, topics: true, ...options };
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anims = new Set(), timers = new Set(), probes = new Map();
  let items = [], rails = [], shown = [], topic = '', W = 0, H = 0, gone = false, plans = null, running = 0, up = null, sampled = true, tiny = false;

  const run = (el, frames, opt) => { const a = el.animate(frames, opt); anims.add(a); a.finished.then(() => anims.delete(a), () => anims.delete(a)); return a; };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); return t; };
  const sizeOf = () => ({ w: parseFloat(getComputedStyle(root).width) || root.offsetWidth, h: parseFloat(getComputedStyle(root).height) || root.offsetHeight });

  // ---- one cover, built from its article
  function build(it, i) {
    const L = it.layout, pal = PALS[it.pal], info = it.f.info, acc = info && info.acc;
    const slot = ce('li', 'slot'); slot.dataset.layout = L; slot.dataset.topic = it.topic;
    const rnd = seeded(hash(it.title) + i * 7919);
    let h = pal.h, k = pal.k; if ((L === 'A' || L === 'D') && acc) { h = acc; k = hexL(acc) > 0.32 ? '#14110F' : '#FFF4E4'; }
    const hl = acc && hexL(acc) > 0.18 ? acc : hexL(pal.h) > 0.3 ? pal.h : hexL(pal.g) > 0.3 ? pal.g : pal.i;
    slot.style.cssText = `--g:${pal.g};--i:${pal.i};--h:${h};--k:${k};--hl:${hl};--tilt:${(rnd() * 1.4 - 0.7).toFixed(2)}deg;--wa:${Math.round(100 + rnd() * 26)}deg;--wx:${Math.round(38 + rnd() * 26)}%;--ww:${Math.round(9 + rnd() * 7)}%`;
    const move = ce('div', 'move'), shade = ce('span', 'shade'), hang = ce('div', 'hang');
    shade.setAttribute('aria-hidden', 'true');
    const a = ce('a', 'cover'); a.href = it.link; a.draggable = false; a.setAttribute('aria-label', it.topic ? `${it.title}, ${it.topic}` : it.title);
    const mast = ce('p', 'mast'), tp = ce('span', 'topic', it.topic || ' '), no = ce('span', 'no', `No.${pad2(it.n)}`);
    mast.append(tp, no);
    const title = ce('h2', 'title'); const tbox = ce('div', 'tbox'); tbox.appendChild(title);
    const src = it.url;
    const pic = () => { const im = ce('img', 'pic'); im.alt = ''; im.decoding = 'async'; im.draggable = false; im.src = src; return im; };
    if (L === 'A') { a.append(pic(), ce('span', 'scrim'), mast, tbox); const words = it.title.split(/\s+/); let li = 0; words.forEach((w, k2) => { if (w.length > words[li].length) li = k2; }); words.forEach((w, k2) => { if (k2) title.appendChild(document.createTextNode(' ')); if (k2 === li && w.length >= 5 && words.length > 2) title.appendChild(ce('span', 'hl', w)); else title.appendChild(document.createTextNode(w)); }); }
    else if (L === 'B') { a.append(mast, ce('span', 'rule'), tbox); title.textContent = it.title; title.classList.add(`${P}__title--fill`); }
    else if (L === 'C') { const g = ce('span', 'glyph', it.title.charAt(0).toUpperCase()); g.setAttribute('aria-hidden', 'true'); g.style.backgroundImage = `url("${src}")`; a.append(mast, g, tbox); title.textContent = it.title; title.classList.add(`${P}__title--fill`); }
    else if (L === 'D') { // "3 Pots, One Stove": the title's own number is the huge one and is not written twice
      const own = /^(\d{1,3})\s+(\S.*)$/.exec(it.title), big = ce('span', 'big', own ? own[1] : it.digit); if (!own) big.setAttribute('aria-hidden', 'true');
      a.append(pic(), ce('span', 'band'), mast, big, tbox); title.textContent = own ? own[2] : it.title; }
    else { const im = pic(); im.dataset.blend = it.f.edge; if (it.f.edge === 'light' && info) im.style.filter = `brightness(${clamp(0.985 / Math.max(0.3, info.em), 1, 1.65).toFixed(2)})`; a.append(im, mast, tbox); title.textContent = it.title; title.classList.add(`${P}__title--fill`); }
    const fx = ce('span', 'fx'), gloss = ce('span', 'gloss'), fold = ce('span', 'fold'), edge = ce('span', 'edge');
    for (const e of [fx, gloss, fold, edge]) e.setAttribute('aria-hidden', 'true');
    a.append(fx, gloss, fold, edge); a.dataset.corner = 'none';
    const ring = ce('span', 'ring'); ring.setAttribute('aria-hidden', 'true');
    const curl = ce('span', 'curl'); curl.dataset.corner = 'none'; curl.setAttribute('aria-hidden', 'true');
    const clip = ce('span', 'clip'); clip.setAttribute('aria-hidden', 'true');
    hang.append(a, ring, curl, clip); move.append(shade, hang); slot.append(move);
    it.key = null; it.dirty = true; it.old = false; it.el = slot; it.move = move; it.hang = hang; it.a = a; it.gloss = gloss; it.curl = curl; it.parts = { mast, tp, no, title, tbox, big: a.querySelector(`.${P}__big`), glyph: a.querySelector(`.${P}__glyph`), pic: a.querySelector(`.${P}__pic`), band: a.querySelector(`.${P}__band`), rule: a.querySelector(`.${P}__rule`) };
    return slot;
  }

  // ---- where the words and pictures of a cover stand. Only the visible part of a cover counts: the right edge goes under the next cover, the bottom under the rail and the row below
  function geom(it) {
    const p = it.parts, L = it.layout, vw = it.vw, vb = it.vb, wd = vw - 6, top = 19, bot = vb - 3, room = bot - top, g = { wd, tw: wd };
    const S = (el, o2) => { if (!el) return; for (const key in o2) el.style[key] = `${o2[key].toFixed(2)}cqw`; };
    const pic = (y, hgt) => { if (!p.pic) return; const w = vw < 100 ? Math.max(100, 200 - vw) : 100, x0 = Math.min(0, Math.max(100 - w, vw / 2 - w / 2)); S(p.pic, { left: x0, width: w, top: y, height: hgt }); };
    S(p.mast, { left: 6, width: wd });
    if (L === 'A') { pic(0, it.K); g.th = Math.min(room * 0.5, 64); S(p.tbox, { left: 6, width: wd, top: bot - g.th, height: g.th }); it.el.style.setProperty('--tb', (bot - g.th).toFixed(1)); }
    else if (L === 'B') { g.th = bot - 23.5; S(p.tbox, { left: 6, width: wd, top: 23.5, height: g.th }); S(p.rule, { left: 6, width: wd }); }
    else if (L === 'C') { const gh = room * (it.title.split(/\s+/).length <= 3 ? 0.62 : 0.46), gw = Math.min(92, wd + 2), ty = top + gh + 2; S(p.glyph, { left: (vw - gw) / 2, top, width: gw, height: gh }); p.glyph.style.fontSize = `${(gh * 1.45).toFixed(1)}cqw`; g.th = bot - ty; S(p.tbox, { left: 6, width: wd, top: ty, height: g.th }); }
    else if (L === 'D') {
      const ph = room * 0.36, by = 21 + ph + 1, fh = bot - by; pic(21, ph); S(p.band, { left: 0, top: 0, width: 100, height: 21 });
      if (wd >= 72) { g.bw = wd * 0.44; g.bh = fh; g.tw = wd - g.bw - 3; g.th = fh - 2; S(p.big, { left: 5, top: by }); S(p.tbox, { left: 5 + g.bw + 3, width: g.tw, top: by + 2, height: g.th }); }
      else { g.bw = wd * 0.7; g.bh = fh * 0.4; g.th = fh - g.bh - 3; g.tw = wd; S(p.big, { left: 5, top: by }); S(p.tbox, { left: 6, width: wd, top: by + g.bh + 1, height: g.th }); }
    }
    else { const ph = room * 0.56, ty = 21 + ph + 2; pic(21, ph); g.th = bot - ty; S(p.tbox, { left: 6, width: wd, top: ty, height: g.th }); }
    it.g = g;
  }
  // ---- fit all words of one cover once its width is known
  function fitCover(it) {
    const cw = it.cw, g = it.g; if (!cw || cw < 56 || !g) return;           // far too small to read: leave the default sizes
    const p = it.parts, q = (x) => x * cw / 100, L = it.layout;
    fitLine(p.tp, q(g.wd) - p.no.offsetWidth - q(3), q(L === 'B' ? 7.2 : 7.8), cw);
    if (L === 'A') fitWrap(p.title, q(g.tw), q(g.th), q(16.5), cw);
    else if (L === 'B') { p.title.classList.toggle(`${P}__title--sans`, it.bface === 'sans'); fillLines(p.title, it.title, q(g.tw), q(g.th), it.bface === 'sans' ? 0.9 : 0.84, cw, true); }
    else if (L === 'C') fillLines(p.title, it.title, q(g.tw), q(g.th), 0.92, cw, false, 3);
    else if (L === 'D') { fitLine(p.big, q(g.bw), q(g.bh / 0.74), cw); fitWrap(p.title, q(g.tw), q(g.th), q(11), cw); }
    else {                                                                  // the lines stand together at the foot, the picture takes all the room above them
      const r = fillLines(p.title, it.title, q(g.tw), q(g.th), 0.9, cw, false, 3), used = r.total / cw * 100 + r.lines.length - 1, foot = it.vb - 3, free = foot - used - 3 - 21;
      p.pic.style.height = `${clamp(free, (foot - 19) * 0.5, (foot - 19) * 0.76).toFixed(2)}cqw`;
    }
  }
  function fitDirty() { for (const it of shown) if (it.dirty) { it.dirty = false; geom(it); fitCover(it); } }
  function fitAll() { for (const it of shown) it.dirty = true; fitDirty(); }

  // ---- put every cover and rail where the plan says
  function place(pl) {
    plans = pl;
    shown.forEach((it, k) => {
      const ps = pl.pos[k], sl = it.el; it.x = ps.x; it.y = ps.y; it.cw = pl.cw; it.ch = pl.ch; it.K = pl.K; it.row = ps.row; it.col = ps.col; it.z = ps.z; it.vw = ps.vw; it.vb = ps.vb;
      const key = `${it.layout}|${it.vw.toFixed(1)}|${it.vb.toFixed(1)}|${pl.K.toFixed(1)}`; if (key !== it.key) { it.key = key; it.dirty = true; }
      const st = sl.style; st.left = `${ps.x.toFixed(2)}px`; st.top = `${ps.y.toFixed(2)}px`; st.width = `${pl.cw.toFixed(2)}px`; st.height = `${pl.ch.toFixed(2)}px`; if (!sl.classList.contains('is-up')) st.zIndex = ps.z;
    });
    while (rails.length < pl.rails.length) { const r = ce('li', 'rail'); r.setAttribute('aria-hidden', 'true'); r.setAttribute('role', 'presentation'); list.prepend(r); rails.push(r); }
    rails.forEach((r, k) => { const d = pl.rails[k]; r.hidden = !d; if (!d) return; const kr = pl.u * 0.3214, h = 64 * kr; r.style.cssText = `top:${(d.y - h / 2).toFixed(2)}px;height:${h.toFixed(2)}px;background-size:${(320 * kr).toFixed(2)}px ${h.toFixed(2)}px;z-index:${d.z}`; });
  }
  // the plates: gaps shrink first, then a second line, then they slide sideways
  function fitPlates() {
    const bar = topicsBox.firstChild; if (!bar) return { rows: 1, tile: 0 };
    const ph = plateH(H), sc = ph / 38; topicsBox.style.setProperty('--s', sc.toFixed(3));
    const widths = [...bar.children].map((e) => e.offsetWidth), avail = W - 2 * Math.max(12, W * 0.035), sum = widths.reduce((x, y) => x + y, 0);
    const need = (gap) => sum + gap * (widths.length - 1);
    const lines = (gap) => { let n = 1, row = 0; for (const w of widths) { if (row && row + gap + w > avail) { n++; row = w; } else row += (row ? gap : 0) + w; } return n; };
    let gap = 10 * sc, rows = 1, scroll = false;
    if (need(gap) > avail) { gap = 4 * sc; if (need(gap) > avail) { gap = 8 * sc; rows = lines(gap); if (rows > Math.max(2, Math.floor(H * 0.3 / (2.2 * ph)))) { rows = 1; scroll = true; gap = 6 * sc; } } }
    bar.style.setProperty('--gap', `${gap.toFixed(1)}px`); bar.dataset.scroll = scroll ? '1' : '0'; bar.dataset.rows = String(rows);
    const tile = rows > 1 ? 2.2 * ph : 2.46 * ph; topicsBox.style.setProperty('--tile', `${tile.toFixed(1)}px`); topicsBox.style.setProperty('--rows', String(rows));
    return { rows, tile: 2.2 * ph };
  }
  function layout(animate) {
    const sz = sizeOf(); W = sz.w; H = sz.h; if (!W || !H) return;
    const on = topicsOn(); root.dataset.topics = on ? 'on' : 'off';
    const pf = on ? fitPlates() : { rows: 1, tile: 0 };
    const pl = plan(Math.max(1, shown.length), W, H, o.overlap, on, pf.rows, pf.tile);
    const before = new Map(shown.map((it) => [it, { x: it.x, y: it.y, cw: it.cw }]));
    place(pl); fitDirty();
    root.style.setProperty('--u', `${pl.u.toFixed(3)}px`);
    if (on) {
      const m = Math.max(14, H * 0.045), tile = pf.rows > 1 ? 2.2 * pl.ph : 2.46 * pl.ph;
      topicsBox.style.setProperty('--ph', `${pl.ph}px`); topicsBox.style.setProperty('--bot', `${(m * 0.55 + pl.ph * 0.5 - tile / 2).toFixed(1)}px`);
    }
    if (animate && !reduce()) for (const it of shown) { const b = before.get(it); if (!b || b.x == null) continue; const dx = b.x + b.cw / 2 - (it.x + it.cw / 2), dy = b.y - it.y, sc = b.cw / it.cw; if (Math.abs(dx) + Math.abs(dy) + Math.abs(sc - 1) < 0.5) continue; run(it.move, [{ transform: `translate(${dx}px,${dy}px) scale(${sc})` }, { transform: 'none' }], { duration: 420, delay: 120, fill: 'backwards', easing: 'cubic-bezier(.22,.8,.2,1)' }); }
  }
  const topicsOn = () => o.topics !== false && o.topics !== 'false' && H > 150 && W >= 200 && uniqueTopics().length > 0;

  // ---- topics: enamel plates on the lowest rail
  const uniqueTopics = () => [...new Set(items.map((it) => it.topic).filter(Boolean))];
  function plates() {
    topicsBox.textContent = '';
    const bar = ce('div', 'plates'); bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Topics');
    const make = (label, value) => { const b = ce('button', 'plate'); b.appendChild(ce('span', 'label', label)); b.type = 'button'; b.dataset.topic = value; b.setAttribute('aria-pressed', String(value === topic)); return b; };
    bar.appendChild(make('All', ''));
    for (const t of uniqueTopics()) bar.appendChild(make(t, t));
    if (sampled) { const smp = ce('span', 'sample'); smp.appendChild(ce('span', 'label', 'Sample articles')); bar.appendChild(smp); }
    topicsBox.appendChild(bar);
  }
  function setPressed() { topicsBox.querySelectorAll(`.${P}__plate`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.topic === topic))); }

  // ---- the movements
  const swing = (it, dir, amp = 2.5, mode = 'big') => {
    if (reduce()) return null;
    const k = amp, big = mode === 'big', dur = mode === 'big' ? 1150 : mode === 'small' ? 520 : 640;
    const r = big ? [[0, 0], [0.14, dir * k], [0.4, -dir * k * 0.72], [0.62, dir * k * 0.42], [0.82, -dir * k * 0.16], [1, 0]] : [[0, dir * k], [0.4, -dir * k * 0.45], [0.72, dir * k * 0.15], [1, 0]];
    const sh = it.cw * 0.07;
    if (it.gloss) run(it.gloss, r.map(([o2, v]) => ({ transform: `translateX(${(v * sh).toFixed(1)}px)`, offset: o2 })), { duration: dur, easing: 'cubic-bezier(.33,.0,.4,1)' });
    return run(it.hang, r.map(([o2, v]) => ({ rotate: `${v}deg`, offset: o2 })), { duration: dur, easing: 'cubic-bezier(.33,.0,.4,1)' });
  };
  function hangFromAbove(list_, delay0 = 0, gap = 45, dur = 520, mode = 'arrive') {
    list_.forEach((it, j) => {
      const dist = it.y + it.ch + 80, d = delay0 + j * gap;
      if (reduce()) { run(it.move, [{ opacity: 0 }, { opacity: 1 }], { duration: 150, delay: Math.min(d, 300), fill: 'backwards' }); return; }
      const fall = run(it.move, [{ transform: `translateY(${-dist}px)`, easing: 'cubic-bezier(.3,.05,.3,1)' }, { transform: `translateY(${(it.cw * 0.022).toFixed(1)}px)`, offset: 0.72, easing: 'ease-in-out' }, { transform: `translateY(${(-it.cw * 0.006).toFixed(1)}px)`, offset: 0.88, easing: 'ease-in-out' }, { transform: 'translateY(0)' }], { duration: dur, delay: d, fill: 'backwards' });
      fall.finished.then(() => { if (!gone) swing(it, j % 2 ? -1 : 1, 1.8, mode === 'arrive' ? 'mid' : 'small'); }, () => {});
    });
  }
  function drop(it, j, gap) {
    const dir = j % 2 ? -1 : 1;
    it.el.style.zIndex = 300 + j; it.el.classList.add('is-gone');
    const a = reduce() ? run(it.move, [{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }) : run(it.move, [{ transform: 'translate(0,0) rotate(0deg)' }, { transform: `translate(${dir * 18}px,${H - it.y + 160}px) rotate(${dir * 11}deg)`, offset: 1 }], { duration: 380, delay: j * gap, easing: 'cubic-bezier(.55,.02,.9,.5)', fill: 'forwards' });
    a.finished.then(() => it.el.remove(), () => it.el.remove());
  }
  function settle() { for (const a of [...anims]) { try { a.finish(); } catch (e) { a.cancel(); } } for (const el of list.querySelectorAll(`.${P}__slot.is-gone`)) el.remove(); }

  // ---- showing a set of articles
  const tinyNow = () => sizeOf().w < 200;
  function setCurl() { shown.forEach((it, k) => { const c = k === shown.length - 1 ? 'br' : 'none'; it.a.dataset.corner = c; it.curl.dataset.corner = c; }); }
  function showTopic(t, first) {
    topic = t; settle(); setPressed(); tiny = tinyNow();
    const want = items.filter((it) => !t || it.topic === t).slice(0, tiny ? 3 : 99);
    const gone_ = shown.filter((it) => !want.includes(it)), fresh = want.filter((it) => !shown.includes(it));
    const gap = Math.min(50, 450 / Math.max(1, gone_.length - 1));
    gone_.forEach((it, j) => { it.old = true; drop(it, j, gap); });
    fresh.forEach((it) => { const sl = build(it, items.indexOf(it)); list.appendChild(sl); });
    shown = want; it_n(); layout(!first); setCurl();
    if (first) hangFromAbove(shown, 40, Math.min(42, 380 / Math.max(1, shown.length)), 520, 'arrive');
    else hangFromAbove(fresh, 260, Math.min(40, 300 / Math.max(1, fresh.length - 1)), 400, 'filter');
    live.textContent = t ? `${shown.length} articles about ${t}` : `${shown.length} articles`;
  }
  const it_n = () => { shown.forEach((it, k) => { it.n = items.indexOf(it) + 1; }); };

  // ---- the pointer: the cover comes out, the covers beside it step aside, it swings twice
  function setUp(it, on, dir) {
    if (!it || it.removing) return;
    if (on) {
      if (up && up !== it) setUp(up, false);
      up = it; it.el.classList.add('is-up'); it.el.style.zIndex = 200; it.el.dataset.z = it.z;
      swing(it, dir || 1);
      const push = clamp(it.cw * 0.085, 14, 30);
      for (const n of shown) {
        if (n === it) continue; let gx = 0, gy = 0, gr = 0;
        if (n.row === it.row) { const dc = n.col - it.col, a = Math.abs(dc), f = a === 1 ? 1 : a === 2 ? 0.5 : 0.25; gx = Math.sign(dc) * f * push; gr = Math.sign(dc) * f * 0.5; }
        else if (n.row > it.row) gy = Math.max(0, 1 - Math.abs(n.col - it.col) * 0.45) * Math.min(14, it.cw * 0.04);
        n.el.style.setProperty('--gx', `${gx.toFixed(2)}px`); n.el.style.setProperty('--gy', `${gy.toFixed(2)}px`); n.el.style.setProperty('--gr', `${gr.toFixed(2)}deg`);
      }
    } else {
      it.el.classList.remove('is-up'); if (up === it) up = null; swing(it, -(dir || 1), 0.9, 'small');
      for (const n of shown) { n.el.style.removeProperty('--gx'); n.el.style.removeProperty('--gy'); n.el.style.removeProperty('--gr'); }
      const z = it.z; later(() => { if (!it.el.classList.contains('is-up') && it.el.isConnected) it.el.style.zIndex = z; }, reduce() ? 160 : 420);
    }
  }
  const itemOf = (el) => { const s = el.closest && el.closest(`.${P}__slot`); return s ? shown.find((it) => it.el === s) : null; };
  const onOver = (e) => { const it = itemOf(e.target); if (it && it !== up && e.pointerType !== 'touch') { const r = it.el.getBoundingClientRect(); setUp(it, true, e.clientX < r.left + r.width / 2 ? 1 : -1); } };
  const onOut = (e) => { const it = itemOf(e.target); if (!it) return; const to = itemOf(e.relatedTarget); if (to === it) return; if (it === up) setUp(it, false, e.clientX < it.el.getBoundingClientRect().left + it.cw / 2 ? 1 : -1); };
  const onFocusIn = (e) => { const it = itemOf(e.target); if (it && e.target.matches && e.target.matches(':focus-visible')) setUp(it, true, 1); };
  const onFocusOut = (e) => { const it = itemOf(e.target); if (it && it === up) setUp(it, false, 1); };
  const onDown = (e) => { const it = itemOf(e.target); if (it) it.el.classList.add('is-press'); };
  const onUp = () => { for (const it of shown) it.el.classList.remove('is-press'); };
  const onPlate = (e) => { const b = e.target.closest && e.target.closest(`.${P}__plate`); if (b && !running) showTopic(b.dataset.topic === topic ? '' : b.dataset.topic); };
  list.addEventListener('pointerover', onOver); list.addEventListener('pointerout', onOut); list.addEventListener('focusin', onFocusIn); list.addEventListener('focusout', onFocusOut);
  list.addEventListener('pointerdown', onDown); window.addEventListener('pointerup', onUp); window.addEventListener('pointercancel', onUp);
  topicsBox.addEventListener('click', onPlate);

  // ---- the articles
  let token = 0;
  async function setArticles(text, first) {
    const my = ++token;
    let data = parse(text); sampled = !data.length || String(text).replace(/\s+/g, ' ').trim() === SAMPLE; if (!data.length) data = parse(SAMPLE);
    root.dataset.sample = sampled ? 'true' : 'false';
    const sz = sizeOf(); const guess = plan(Math.max(1, data.length), sz.w || 800, sz.h || 500, o.overlap, true).cw;
    items = data.map((d, i) => ({ ...d, url: pictureUrl(d.picture, guess), n: i + 1 }));
    const infos = await Promise.race([Promise.all(items.map((it) => look(it.url))), new Promise((r) => setTimeout(() => r(items.map(() => null)), 450))]);
    if (my !== token || gone) return;
    items.forEach((it, i) => { it.info = infos[i]; it.f = features(it, infos[i]); });
    const picks = chooseLayouts(items); items.forEach((it, i) => { it.layout = picks[i]; });
    const pals = assignPalettes(items), seenFace = [];
    items.forEach((it, i) => {
      it.pal = pals[i];
      const m = it.title.match(/\d{1,3}/); it.digit = m ? String(parseInt(m[0], 10)) : String(i + 1);
      it.bface = hash(it.title) % 2 ? 'sans' : 'serif'; if (it.layout === 'B') { const nb = items.slice(0, i).filter((x) => x.layout === 'B' && x.bface === it.bface).length; if (nb) it.bface = it.bface === 'sans' ? 'serif' : 'sans'; }
    });
    list.textContent = ''; rails = []; shown = []; topic = ''; up = null; plates();
    await ready();
    if (my !== token || gone) return;
    showTopic('', true);
  }
  const ready = () => Promise.race([Promise.all(FACES.map((f) => document.fonts.load(`700 40px "${f}"`).catch(() => null))), new Promise((r) => setTimeout(r, 1200))]);

  const ro = new ResizeObserver(() => { const sz = sizeOf(); if (!sz.w || !sz.h || (Math.abs(sz.w - W) < 0.5 && Math.abs(sz.h - H) < 0.5)) return; if (!items.length) return; if (tinyNow() !== tiny) showTopic(topic, false); else layout(false); });
  ro.observe(root);
  const onFonts = () => { if (shown.length) { fitAll(); layout(false); } };
  document.fonts.addEventListener('loadingdone', onFonts);
  setArticles(o.articles, true);

  return {
    update(next) {
      const prev = o; o = { ...o, ...next };
      if (next.articles !== undefined && next.articles !== prev.articles) setArticles(o.articles, true);
      else if (next.overlap !== undefined || next.topics !== undefined) layout(false);
    },
    destroy() {
      gone = true; ro.disconnect(); document.fonts.removeEventListener('loadingdone', onFonts);
      list.removeEventListener('pointerover', onOver); list.removeEventListener('pointerout', onOut); list.removeEventListener('focusin', onFocusIn); list.removeEventListener('focusout', onFocusOut);
      list.removeEventListener('pointerdown', onDown); window.removeEventListener('pointerup', onUp); window.removeEventListener('pointercancel', onUp); topicsBox.removeEventListener('click', onPlate);
      for (const a of anims) a.cancel(); anims.clear(); for (const t of timers) clearTimeout(t); timers.clear();
      list.innerHTML = keepList; topicsBox.innerHTML = keepTopics; live.textContent = ''; root.style.removeProperty('--u'); delete root.dataset.topics; root.dataset.sample = 'true';
    },
  };
}
