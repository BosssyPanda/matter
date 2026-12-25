const DRUM = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.,-/&+'#%?…";   // the order the flaps hang in, blank first
const N = DRUM.length;
const REACH = 4;               // a letter runs through at most this many flaps before it lands
const MAXROWS = 8;
const LOW = 226;              // a board lower than this (px) goes without the filter row, so that its letters stay readable
const U_OK = 12;               // a flap narrower than this (px) is not worth it: columns go first
const A_MIN = 1.45;            // flap height over width: squattest and tallest
const A_MAX = 2.6;
const SETTLE = 110;            // ms the lower flap spends bouncing after the last flap landed
const BUDGET = 660;            // ms from the click until the last letter lands, at the default speed
const SPEC = [{ min: 5, max: 8, floor: 5, ink: 0 }, { min: 9, max: 20, floor: 9, ink: 1 }, { min: 5, max: 5, floor: 5, ink: 1, low: true }, { min: 7, max: 10, floor: 7, ink: 0 }];
const EXTRA = { min: 4, max: 12, floor: 4, ink: 0 };
const SPLIT = 0.46;            // share of one flap's time the top half spends falling

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const contrast = (a, b) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const rng = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h; };
const CREAM = [246, 240, 226]; const COAL = [22, 19, 15];
const bestOn = (bg) => (contrast(CREAM, bg) >= contrast(COAL, bg) ? CREAM : COAL);
/** The colour c, moved towards black or white only as far as it takes to read on bg. */
const legible = (c, bg, min = 5.2) => {
  if (contrast(c, bg) >= min) return c;
  const t = bestOn(bg);
  for (let k = 1; k <= 12; k++) { const m = mixc(c, t, k / 12); if (contrast(m, bg) >= min) return m; }
  return t;
};

const glyphOf = (ch) => {
  let c = ch.toUpperCase(); let i = DRUM.indexOf(c);
  if (i < 0) { c = c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''); i = DRUM.indexOf(c); }
  if (i < 0) i = /\s/.test(ch) ? 0 : DRUM.indexOf('?');
  return i;
};
/** A value as flaps: as many as the column has, and a dot-dot-dot flap when the word is longer. */
const fit = (text, w) => {
  const chars = Array.from(String(text ?? '').replace(/\s+/g, ' ').trim());
  const out = chars.length > w ? [...chars.slice(0, Math.max(0, w - 1)), '…'] : chars;
  return Array.from({ length: w }, (_, i) => glyphOf(out[i] ?? ' '));
};
const compare = (a, b) => String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' });
const sameRows = (a, b) => a.length === b.length && a.every((r, i) => r.length === b[i].length && r.every((x, j) => x === b[i][j]));

export function mount(root, options = {}) {
  const frame = root.querySelector('.mt-flap-board__frame');
  const steel = root.querySelector('.mt-flap-board__steel');
  const flaps = root.querySelector('.mt-flap-board__flaps');
  const cast = root.querySelector('.mt-flap-board__cast');
  const topBar = root.querySelector('.mt-flap-board__top');
  const tagp = root.querySelector('.mt-flap-board__tagp');
  const tagEl = root.querySelector('.mt-flap-board__tag');
  const head = root.querySelector('.mt-flap-board__head');
  const body = root.querySelector('.mt-flap-board__body');
  const foot = root.querySelector('.mt-flap-board__foot');
  const input = root.querySelector('.mt-flap-board__input');
  const countEl = root.querySelector('.mt-flap-board__count');
  const live = root.querySelector('.mt-flap-board__live');
  const sg = steel.getContext('2d'); const fc = flaps.getContext('2d'); const cg = cast.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController();
  const on = (el, type, fn, more) => el.addEventListener(type, fn, { signal: off.signal, ...more });
  const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  probe.canvas.width = 1; probe.canvas.height = 1;
  const rgbOf = (text, fallback) => { try { probe.clearRect(0, 0, 1, 1); probe.fillStyle = '#000'; probe.fillStyle = String(text).trim() || '#000'; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return fallback; } };

  // What the markup held, so destroy can put it back.
  const savedHead = head.innerHTML; const savedBody = body.innerHTML; const savedLive = live.textContent; const savedCount = countEl.textContent; const savedTag = tagEl.textContent;
  const markupLabels = [...head.querySelectorAll('.mt-flap-board__label')].map((n) => n.textContent.trim());
  const markupRows = [...body.querySelectorAll('.mt-flap-board__tr')].map((tr) => [...tr.children].map((td) => td.textContent.trim()));

  let o = { speed: 52, ...options };
  let labels = []; let specs = []; let data = []; let sort = { col: -1, dir: 1 }; let filter = '';
  let colW = []; let vis = []; let R = 6; let lay = null; let layKey = ''; let dpr = 1; let grainDpr = 0;
  let cells = []; let lamps = []; const store = new Map();
  const active = new Set(); const dirty = new Set(); let lampsDirty = true; let busyRows = new Set();
  let K = null; let grain = null; let grainURL = ''; const gw = new Map(); let lastRaw = '';
  let started = false; let seen = true; let raf = 0; let last = 0; let dead = false; let statusTimer = 0; let list = []; let capH = 0;

  // ---------------------------------------------------------------------------------------------- data
  const normaliseRow = (r) => {
    if (Array.isArray(r)) return r.map((x) => String(x ?? ''));
    if (r && typeof r === 'object') return labels.map((l) => String(r[l] ?? r[l.toLowerCase()] ?? ''));
    return String(r ?? '').split('|').map((s) => s.trim());
  };
  const parseRows = (v) => {
    if (v === undefined || v === null) return markupRows;
    const rows = Array.isArray(v) ? v.map(normaliseRow) : String(v).split(';').map((r) => r.split('|').map((s) => s.trim()));
    return rows.filter((r) => r.some((x) => x.trim()));
  };
  const parseColumns = (v) => {
    if (!Array.isArray(v) || !v.length) return markupLabels;
    return v.map((c) => String(c && typeof c === 'object' ? c.label : c ?? '').trim() || '·');
  };
  function loadColumns() {
    labels = parseColumns(o.columns);
    specs = labels.map((_, i) => ({ ...(SPEC[i] || EXTRA), ...(o.columns && typeof o.columns[i] === 'object' ? o.columns[i] : {}) }));
    head.replaceChildren();
    const tr = document.createElement('tr'); tr.className = 'mt-flap-board__tr'; tr.setAttribute('role', 'row');
    labels.forEach((text, c) => {
      const th = document.createElement('th'); th.className = 'mt-flap-board__th'; th.setAttribute('role', 'columnheader'); th.scope = 'col'; th.setAttribute('aria-sort', 'none');
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-flap-board__sort'; b.dataset.col = String(c);
      const s = document.createElement('span'); s.className = 'mt-flap-board__label'; s.textContent = text;
      const a = document.createElement('i'); a.className = 'mt-flap-board__arrows'; a.setAttribute('aria-hidden', 'true');
      b.append(s, a); th.append(b); tr.append(th);
    });
    head.append(tr);
    if (sort.col >= labels.length) sort = { col: -1, dir: 1 };
  }
  function loadData() {
    data = parseRows(o.rows).map((r) => labels.map((_, i) => r[i] ?? ''));
    // the board says what its rows are: the samples it came with, or whatever words the page gives it
    const note = o.note !== undefined && o.note !== null ? String(o.note).trim() : (sameRows(data, markupRows.map((r) => labels.map((_, i) => r[i] ?? ''))) ? savedTag : '');
    tagEl.textContent = note; tagp.hidden = !note;
  }
  const compute = () => {
    let rows = data.map((cellsOf, i) => ({ cells: cellsOf, i }));
    const q = filter.trim().toLowerCase();
    if (q) rows = rows.filter((r) => r.cells.join(' ').toLowerCase().includes(q));
    if (sort.col >= 0) rows.sort((a, b) => sort.dir * compare(a.cells[sort.col], b.cells[sort.col]) || a.i - b.i);
    return rows;
  };
  function renderTable() {
    const frag = list.map((r) => {
      const tr = document.createElement('tr'); tr.className = 'mt-flap-board__tr'; tr.setAttribute('role', 'row');
      r.cells.forEach((text) => { const td = document.createElement('td'); td.className = 'mt-flap-board__td'; td.setAttribute('role', 'cell'); td.textContent = text; tr.append(td); });
      return tr;
    });
    body.replaceChildren(...frag);
    // a column the board has no room for keeps its heading and values for screen readers, and leaves the sighted keyboard order
    [...head.querySelectorAll('.mt-flap-board__th')].forEach((th, c) => {
      th.setAttribute('aria-sort', sort.col === c ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none');
      const away = !vis.includes(c);
      th.classList.toggle('mt-flap-board__th--off', away);
      th.firstElementChild.tabIndex = away ? -1 : 0;
    });
  }
  function say(now) {
    const total = data.length; const n = list.length; const shown = Math.min(n, R);
    const sample = tagEl.textContent.trim();
    let s = sample ? `${sample}. ` : '';
    if (sort.col >= 0) s += `Sorted by ${labels[sort.col]}, ${sort.dir > 0 ? 'ascending' : 'descending'}. `;
    else if (sort.mark) s += 'Back in the order given. ';
    s += filter.trim() ? `${n} of ${total} rows match.` : `${total} ${total === 1 ? 'row' : 'rows'}.`;
    if (n > R) s += ` The board shows ${R}.`;
    countEl.textContent = n > shown ? `${shown} of ${n} rows` : filter.trim() ? `${n} of ${total} rows` : `${total} ${total === 1 ? 'row' : 'rows'}`;
    clearTimeout(statusTimer);
    if (now) live.textContent = s; else statusTimer = setTimeout(() => { live.textContent = s; }, 450);
  }

  // ---------------------------------------------------------------------------------------------- colour
  function colours() {
    const s = getComputedStyle(root);
    const flap = rgbOf(s.getPropertyValue('--flap') || '#17171a', [23, 23, 26]);
    const ink = rgbOf(s.getPropertyValue('--letters') || '#f3b72f', [243, 183, 47]);
    const stl = rgbOf(s.getPropertyValue('--steel') || '#9ea6ab', [158, 166, 171]);
    const lamp = rgbOf(s.getPropertyValue('--lamp') || '#ff3b2f', [255, 59, 47]);
    const pick = (c) => (contrast(c, flap) >= 4.5 ? c : bestOn(flap));
    const ink1 = pick(ink); const ink2 = pick(mixc(ink, [250, 246, 236], 0.78));
    // The plates under the words: the flap colour, darker, and never in the grey middle where neither black nor white words would read.
    let plate = mixc(flap, [0, 0, 0], 0.3);
    for (let i = 0; i < 16 && Math.max(contrast(CREAM, plate), contrast(COAL, plate)) < 6; i++) plate = mixc(plate, [0, 0, 0], 0.2);
    const plateInk = bestOn(plate);
    const plateInk2 = legible(ink1, plate, 5.6);
    const slot = mixc(plate, [0, 0, 0], 0.5);
    K = { flap, steel: stl, lamp, ink: [ink1, ink2], top: mixc(flap, [255, 255, 255], 0.05), bot: flap, plate };
    const set = (k, v) => frame.style.setProperty(k, v);
    set('--plate', css(plate)); set('--veil', css(plate, 0.7)); set('--plate-ink', css(plateInk)); set('--plate-ink-2', css(plateInk2));
    set('--plate-hi', lum(plate) < 0.2 ? 'rgba(255,255,255,.17)' : 'rgba(255,255,255,.5)');
    set('--slot', css(slot)); set('--slot-ink', css(legible(ink1, slot, 6)));
    set('--ring-a', css(plateInk)); set('--ring-b', css(plate));
    tones();
  }
  function tones() {
    if (!K) return;
    for (const c of cells) {
      const v = c.vary; const w = v > 0 ? [255, 255, 255] : [0, 0, 0];
      c.topC = css(mixc(K.top, w, Math.abs(v))); c.botC = css(mixc(K.bot, w, Math.abs(v)));
      c.inkC = css(K.ink[specs[c.col] ? specs[c.col].ink : 0]);
    }
  }
  const colourSig = () => { const s = getComputedStyle(root); return ['--flap', '--letters', '--steel', '--lamp'].map((k) => s.getPropertyValue(k)).join('/'); };
  /** Colours came from the page or a control: paint again, but only when one really changed. */
  function sync(force) {
    if (dead || !lay) return;
    const raw = colourSig();
    if (!force && raw === lastRaw) return;
    lastRaw = raw; colours(); paintAll();
  }

  // ---------------------------------------------------------------------------------------------- layout
  let labelCtx = null;
  const labelWidth = (text, px) => {
    labelCtx = labelCtx || document.createElement('canvas').getContext('2d');
    labelCtx.font = `700 ${px}px Saira, sans-serif`; if ('fontStretch' in labelCtx) labelCtx.fontStretch = 'condensed';
    if ('letterSpacing' in labelCtx) labelCtx.letterSpacing = `${(px * 0.08).toFixed(2)}px`;
    return labelCtx.measureText(String(text).toUpperCase()).width;
  };
  /** Flaps a column needs so that its key can hold its heading whole. */
  const keyChars = (c, u) => Math.ceil((labelWidth(labels[c], 14) + 30 + 4 - 0.9 * u) / u);
  /** The numbers for one choice of columns and rows in a frame of W by H. */
  function solve(use, cw, rows, W, H) {
    const n = use.length; const chars = cw.reduce((a, b) => a + b, 0);
    const f = clamp(Math.round(Math.min(W, H) * 0.035), 6, 16);
    let u = (W - 2 * f - 12) / (chars + 0.9 * (n - 1) + 1.5); const low = H < LOW && !input.value; const gaps = low ? 2 : 3;
    let m;
    for (let pass = 0; pass < 3; pass++) {
      const p = clamp(Math.round(u * 0.45), 4, 10); const g = clamp(Math.round(u * 0.35), 5, 14);
      const tH = clamp(Math.round(u * 1.7), 32, 52); const kH = clamp(Math.round(u * 1.5), 36, 56); const fH = low ? 0 : clamp(Math.round(u * 1.7), 44, 56);
      const rg = Math.max(2, Math.round(u * 0.16));
      const uw = (W - 2 * f - 2 * p) / (chars + 0.9 * (n - 1) + 1.5);
      const hw = H - (2 * f + tH + kH + fH + gaps * g + 2 * p);
      const cellMax = (hw - (rows - 1) * rg) / rows;
      m = { f, p, g, tH, kH, fH, rg, uw, hw, cellMax, low, gaps, u: Math.max(0, Math.min(uw, cellMax / A_MIN)) };
      u = m.u || 1;
    }
    return m;
  }
  function planFor(use, W, H, shrink) {
    const longest = (c) => data.reduce((mx, r) => Math.max(mx, Array.from(r[c] ?? '').length), 0);
    const floorOf = (c) => Math.max(specs[c].floor ?? specs[c].min, keyChars(c, U_OK));
    const cw0 = use.map((c) => Math.max(clamp(longest(c), specs[c].min, specs[c].max), keyChars(c, 13)));
    let best = null;
    for (let rows = clamp(data.length, 3, MAXROWS); rows >= 3; rows--) {
      const cw = cw0.slice(); let m = solve(use, cw, rows, W, H);
      for (let guard = 0; shrink && m.u < U_OK && guard < 30; guard++) {
        let bi = -1; let bs = 0;
        use.forEach((c, i) => { const s = cw[i] - floorOf(c); if (s > bs) { bs = s; bi = i; } });
        if (bi < 0) break;
        cw[bi]--; m = solve(use, cw, rows, W, H);
      }
      if (!best || m.u > best.m.u + 0.01) best = { use, cw: cw.slice(), rows, m };
      if (m.u >= U_OK) break;
    }
    return best;
  }
  function layout() {
    const W = frame.offsetWidth; const H = frame.offsetHeight;
    if (!(W > 120 && H > 90)) return false;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    while (dpr > 1 && W * H * dpr * dpr > 4.4e6) dpr -= 0.25;
    const all = labels.map((_, i) => i);
    const quiet = all.filter((c) => !specs[c].low);
    const two = [...new Set([quiet[Math.min(1, quiet.length - 1)], quiet[quiet.length - 1]])];
    const one = [quiet[Math.min(1, quiet.length - 1)]];
    const sets = [all, quiet, two, one].filter((s, i, a) => s.length && a.findIndex((t) => t.join() === s.join()) === i);
    // whole words first: drop a quiet column before a word is cut; only when nothing reads, shorten the words
    let pick = null;
    for (const shrink of [false, true]) {
      for (const s of sets) { const pl = planFor(s, W, H, shrink); if (!pl) continue; if (!pick || pl.m.u > pick.m.u + 0.01) pick = pl; if (pl.m.u >= U_OK) { pick = pl; break; } }
      if (pick && pick.m.u >= U_OK) break;
    }
    if (!pick) return false;
    vis = pick.use; colW = []; vis.forEach((c, i) => { colW[c] = pick.cw[i]; });
    R = pick.rows;
    const m = pick.m; const u = Math.max(5, m.u); const f = m.f;
    const px = (v) => Math.round(v * dpr) / dpr;
    // rows: flaps as tall as the room allows, between squat and tall; blank rows only when all the data is shown and the room is still tall
    let cellH = clamp(m.cellMax, A_MIN * u, A_MAX * u); const rg = m.rg;
    let left = m.hw - (R * cellH + (R - 1) * rg);
    while (left >= cellH + rg && R < MAXROWS && R >= data.length) { R++; left -= cellH + rg; }
    cellH = px(cellH);
    left = Math.max(0, m.hw - (R * cellH + (R - 1) * rg));
    // spare height: gaps between the plates first, then a little more air in the well, then taller plates, the rest into the gaps again
    let rest = left; const take = (cap) => { const t = Math.min(rest, cap); rest -= t; return t; };
    let gAdd = take(m.gaps * 22); let pAdd = take(2 * m.p * 1.2); const hAdd = take(m.gaps * 16); gAdd += rest;
    const g = px(m.g + gAdd / m.gaps); const pv = px(m.p + pAdd / 2);
    const tH = m.tH + hAdd / m.gaps; const kH = m.kH + hAdd / m.gaps; const fH = m.low ? 0 : m.fH + hAdd / m.gaps;
    const wellH = px(2 * pv + R * cellH + (R - 1) * rg);
    const kY = f + tH + g; const wy = kY + kH + g; const fY = H - f - fH;
    const wx = f; const ww = W - 2 * f;
    // across: lamps, columns; spare width goes into the gaps between columns, then to both sides
    const chars = vis.reduce((a, c) => a + colW[c], 0); const nv = vis.length;
    const gapBase = px(u * 0.9); const lampW = px(Math.max(u * 1.5, 18)); const p = m.p;
    const spare = Math.max(0, ww - 2 * p - (lampW + chars * u + (nv - 1) * gapBase));
    const gapC = px(gapBase + (nv > 1 ? Math.min(spare / (nv - 1), u * 2.2) : 0));
    const after = Math.max(0, ww - 2 * p - (lampW + chars * u + (nv - 1) * gapC));
    const xL = px(wx + p + after / 2);
    const key = [W, H, u, vis.join(), colW.join(), R, dpr, cellH].join('|');
    const fresh = key !== layKey; layKey = key;
    lay = { u, f, p, pv, lampW, gapC, cellH, rg, W, H, tH, kH, fH, kY, wy, wellH, fY, wx, ww, xL };
    lay.gl = Math.max(px(1.5), px(u * 0.07)); lay.gh = Math.max(px(1.5), px(cellH * 0.03));
    lay.g = lay.gl; lay.hh = (cellH - lay.gl - lay.gh) / 2; lay.r = px(Math.max(2, u * 0.1));
    lay.fs = cellH * 0.84; lay.x0 = xL + lampW;
    lay.colX = []; let x = lay.x0; for (const c of vis) { lay.colX[c] = x; x += colW[c] * u + gapC; }
    lay.rad = clamp(f * 1.15, 6, 18);
    // plates and keys
    const set = (k, v) => frame.style.setProperty(k, `${v}px`);
    set('--u', u); set('--rad', lay.rad); set('--ui', clamp(Math.round(u * 0.9), 14, 19)); set('--tf', clamp(Math.round(tH * 0.5), 15, 26));
    Object.assign(topBar.style, { left: `${f}px`, top: `${f}px`, width: `${ww}px`, height: `${tH}px` });
    Object.assign(foot.style, { left: `${f}px`, top: `${fY}px`, width: `${ww}px`, height: `${fH}px`, display: m.low ? 'none' : '' });
    [...head.querySelectorAll('.mt-flap-board__th')].forEach((th, c) => {
      if (!vis.includes(c)) { th.style.cssText = ''; return; }
      const lastCol = c === vis[vis.length - 1];
      Object.assign(th.style, { left: `${lay.colX[c]}px`, top: `${kY}px`, width: `${Math.max(0, colW[c] * u + (lastCol ? 0 : gapC - 4))}px`, height: `${kH}px` });
    });
    if (steel.width !== Math.round(W * dpr) || steel.height !== Math.round(H * dpr)) for (const cv of [steel, flaps, cast]) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    if (!grain || grainDpr !== dpr) { grainTile(); grainDpr = dpr; }
    gw.clear();
    makeCells();
    return fresh;
  }
  function makeCells() {
    const keep = new Map(); cells = []; lamps = [];
    for (let r = 0; r < R; r++) {
      let k = 0;
      for (const c of vis) {
        for (let i = 0; i < colW[c]; i++) {
          const key = `${r}:${c}:${i}`;
          let cell = store.get(key);
          if (!cell) {
            const rand = rng(hash(key)); cell = { key, r, col: c, i, shown: 0, tgt: 0, nxt: 0, fly: false, t: 0, p: 60, wait: 0, st: -1, fresh: true, vary: (rand() - 0.5) * 0.05, printA: 0.93 + rand() * 0.07, gx: rand() * 120, gy: rand() * 120, pace: 0.88 + rand() * 0.26, jit: rand() };
          }
          cell.k = k++; cell.x = lay.colX[c] + i * lay.u; cell.y = lay.wy + lay.pv + r * (lay.cellH + lay.rg); cell.w = lay.u; cell.h = lay.cellH;
          cell.fx = cell.x + lay.g / 2; cell.fw = cell.w - lay.g; cell.fy = cell.y + lay.g / 2; cell.hy = cell.y + cell.h / 2; cell.cx = cell.fx + cell.fw / 2;
          keep.set(key, cell); cells.push(cell);
        }
      }
      lamps.push({ lv: 0, cx: lay.xL + lay.lampW / 2, cy: lay.wy + lay.pv + r * (lay.cellH + lay.rg) + lay.cellH / 2, n: k });
    }
    for (const [key, cell] of store) if (!keep.has(key)) { active.delete(cell); dirty.delete(cell); }
    store.clear(); for (const [key, cell] of keep) store.set(key, cell);
    tones();
  }

  // ---------------------------------------------------------------------------------------------- drawing
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect(x, y, w, h, r); }
  const halfRR = (g, x, y, w, h, top) => { const r = lay.r; const rh = Math.min(r * 0.3, 1); g.roundRect(x, y, w, h, top ? [r, r, rh, rh] : [rh, rh, r, r]); };
  const mixCss = (c, t, a) => css(mixc(c, [t, t, t], a));

  function grainTile() {
    const S = 160; const c = document.createElement('canvas'); c.width = Math.round(S * dpr); c.height = Math.round(S * dpr);
    const g = c.getContext('2d'); const img = g.createImageData(c.width, c.height); const d = img.data; const rand = rng(4);
    const big = new Float32Array(33 * 33); for (let i = 0; i < big.length; i++) big[i] = rand() - 0.5;
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      const fx = (x / c.width) * 32; const fy = (y / c.height) * 32; const ix = fx | 0; const iy = fy | 0; const tx = fx - ix; const ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx); const sy = ty * ty * (3 - 2 * ty);
      const b = (big[iy * 33 + ix] * (1 - sx) + big[iy * 33 + ix + 1] * sx) * (1 - sy) + (big[(iy + 1) * 33 + ix] * (1 - sx) + big[(iy + 1) * 33 + ix + 1] * sx) * sy;
      const n = (rand() - 0.5) * 0.9 + b * 0.45;
      const o4 = (y * c.width + x) * 4; const v = n > 0 ? 255 : 0;
      d[o4] = d[o4 + 1] = d[o4 + 2] = v; d[o4 + 3] = Math.min(255, Math.abs(n) * 26);
    }
    g.putImageData(img, 0, 0);
    grain = fc.createPattern(c, 'repeat'); grain.setTransform(new DOMMatrix().scale(1 / dpr));
    if (!grainURL) { try { grainURL = `url(${c.toDataURL('image/png')})`; } catch { grainURL = 'none'; } frame.style.setProperty('--grain', grainURL); }
  }

  function paintSteel() {
    const { W, H, u, f, wx, ww, wy, wellH } = lay; const g = sg;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const rad = lay.rad;
    g.save(); rr(g, 0, 0, W, H, rad); g.clip();
    g.fillStyle = css(K.steel); g.fillRect(0, 0, W, H);
    // brushed: fine lines on every row, longer streaks on top
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    const Wd = steel.width; const Hd = steel.height; const rand = rng(11);
    for (let y = 0; y < Hd; y++) { const a = (rand() - 0.5) * 0.12; g.fillStyle = a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`; g.fillRect(0, y, Wd, 1); }
    const n = Math.round((Wd * Hd) / 8000);
    for (let k = 0; k < n; k++) { const a = (rand() - 0.5) * 0.24; g.fillStyle = a > 0 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${-a})`; g.fillRect(rand() * Wd, Math.floor(rand() * Hd), 50 + rand() * 480, 1); }
    g.restore();
    // the lamp: a broad band across the brushing, from the top left
    const gr = g.createLinearGradient(0, 0, W * 0.75, H * 0.95);
    gr.addColorStop(0, 'rgba(255,255,255,.26)'); gr.addColorStop(0.3, 'rgba(255,255,255,.05)'); gr.addColorStop(0.62, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(0,0,0,.22)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    // outer bevel: light on top and left, dark on bottom and right
    const e = Math.max(1.5, Math.min(u * 0.1, f * 0.3));
    const rim = (x, y, w, h, r, ee, light, dark) => {
      g.beginPath(); g.rect(x - ee * 3, y - ee * 3, w + ee * 6, h + ee * 6); g.roundRect(x + ee, y + ee, w, h, r); g.fillStyle = light; g.fill('evenodd');
      g.beginPath(); g.rect(x - ee * 3, y - ee * 3, w + ee * 6, h + ee * 6); g.roundRect(x - ee, y - ee, w, h, r); g.fillStyle = dark; g.fill('evenodd');
    };
    rim(0, 0, W, H, rad, e, 'rgba(255,255,255,.62)', 'rgba(0,0,0,.5)');
    rim(e * 1.6, e * 1.6, W - e * 3.2, H - e * 3.2, rad * 0.8, Math.max(1, e * 0.4), 'rgba(0,0,0,.22)', 'rgba(255,255,255,.3)');
    // the well: dark edge outside top-left, light lip outside bottom-right, black inside
    const wr = Math.min(u * 0.3, 8);
    g.fillStyle = 'rgba(0,0,0,.55)'; rr(g, wx - 1, wy - 1, ww, wellH, wr); g.fill();
    g.fillStyle = 'rgba(255,255,255,.7)'; rr(g, wx + 1, wy + 1, ww, wellH, wr); g.fill();
    g.fillStyle = '#060607'; rr(g, wx, wy, ww, wellH, wr); g.fill();
    // hinge pins sit in the gaps between flaps
    for (const c of cells) {
      const py = c.hy;
      for (const xx of [c.x, c.x + c.w]) {
        if (xx !== c.x && !(c.i === colW[c.col] - 1)) continue;
        const rd = Math.max(1, u * 0.045); const pg = g.createRadialGradient(xx - rd * 0.3, py - rd * 0.3, 0, xx, py, rd * 1.3);
        pg.addColorStop(0, 'rgba(235,240,243,1)'); pg.addColorStop(1, 'rgba(70,76,80,1)');
        g.fillStyle = pg; g.beginPath(); g.arc(xx, py, rd, 0, Math.PI * 2); g.fill();
      }
    }
    // lamp sockets
    for (const L of lamps) {
      const ro = Math.max(u * 0.36, 6); const ri = ro * 0.78;
      const rg = g.createRadialGradient(L.cx - ro * 0.4, L.cy - ro * 0.45, ro * 0.1, L.cx, L.cy, ro);
      rg.addColorStop(0, mixCss(K.steel, 255, 0.55)); rg.addColorStop(0.6, css(K.steel)); rg.addColorStop(1, mixCss(K.steel, 0, 0.45));
      g.fillStyle = rg; g.beginPath(); g.arc(L.cx, L.cy, ro, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#050506'; g.beginPath(); g.arc(L.cx, L.cy, ri, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1; g.beginPath(); g.arc(L.cx, L.cy, ri, Math.PI * 0.85, Math.PI * 1.75); g.stroke();
    }
    // four screws, one slot a little off true
    if (f >= 9) [[0, 0, 28], [1, 0, 61], [0, 1, 103], [1, 1, 12]].forEach(([ix, iy, deg]) => {
      const sx = ix ? W - f * 0.5 : f * 0.5; const sy = iy ? H - f * 0.5 : f * 0.5; const rs = f * 0.3;
      g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(sx + 0.5, sy + 0.7, rs + 1, 0, Math.PI * 2); g.fill();
      const sgr = g.createRadialGradient(sx - rs * 0.35, sy - rs * 0.4, rs * 0.1, sx, sy, rs);
      sgr.addColorStop(0, mixCss(K.steel, 255, 0.7)); sgr.addColorStop(0.55, mixCss(K.steel, 255, 0.1)); sgr.addColorStop(1, mixCss(K.steel, 0, 0.5));
      g.fillStyle = sgr; g.beginPath(); g.arc(sx, sy, rs, 0, Math.PI * 2); g.fill();
      g.save(); g.translate(sx, sy); g.rotate((deg * Math.PI) / 180);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(-rs * 0.8, -rs * 0.11, rs * 1.6, rs * 0.22);
      g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(-rs * 0.8, rs * 0.11, rs * 1.6, Math.max(0.6, rs * 0.07));
      g.restore();
    });
    g.restore();
  }

  function paintCast() {
    const { W, H, u, wx, ww, wy, wellH } = lay; const g = cg;
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    g.save(); rr(g, wx, wy, ww, wellH, Math.min(u * 0.3, 8)); g.clip();
    let gr = g.createLinearGradient(0, wy, 0, wy + u * 1.1); gr.addColorStop(0, 'rgba(0,0,0,.78)'); gr.addColorStop(0.35, 'rgba(0,0,0,.34)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(wx, wy, ww, u * 1.1);
    gr = g.createLinearGradient(wx, 0, wx + u * 0.9, 0); gr.addColorStop(0, 'rgba(0,0,0,.6)'); gr.addColorStop(0.4, 'rgba(0,0,0,.22)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(wx, wy, u * 0.9, wellH);
    gr = g.createRadialGradient(wx, wy, 0, wx, wy, ww * 0.9); gr.addColorStop(0, 'rgba(255,240,215,.1)'); gr.addColorStop(1, 'rgba(255,240,215,0)');
    g.fillStyle = gr; g.fillRect(wx, wy, ww, wellH);
    g.restore();
  }

  const glyphScale = (gi) => {
    if (gw.has(gi)) return gw.get(gi);
    const g = fc; g.font = `700 ${lay.fs}px Saira, sans-serif`;
    let squeeze = 1; if ('fontStretch' in g) g.fontStretch = 'condensed'; else squeeze = 0.78;
    const w = g.measureText(DRUM[gi]).width * squeeze; const s = squeeze * Math.min(1, (lay.u * 0.82) / Math.max(1, w));
    gw.set(gi, s); return s;
  };
  function setFont() { fc.font = `700 ${lay.fs}px Saira, sans-serif`; if ('fontStretch' in fc) fc.fontStretch = 'condensed'; }
  function measureCap() { setFont(); const m = fc.measureText('H'); capH = m.actualBoundingBoxAscent || lay.fs * 0.7; }

  /** One flap, standing upright: the top half or the bottom half of one character. */
  function face(c, top, gi, o2) {
    const g = fc; const y0 = top ? c.fy : c.hy + lay.gh / 2; const hh = lay.hh;
    g.save();
    g.beginPath(); halfRR(g, c.fx, y0, c.fw, hh, top); g.clip();
    g.fillStyle = top ? c.topC : c.botC; g.fillRect(c.fx, y0, c.fw, hh);
    g.save(); g.translate(c.fx - c.gx, y0 - c.gy); g.fillStyle = grain; g.fillRect(c.gx, c.gy, c.fw, hh); g.restore();
    if (gi > 0) {
      g.save(); setFont(); g.fillStyle = c.inkC; g.globalAlpha = c.printA; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.translate(c.cx, c.hy + capH / 2); g.scale(glyphScale(gi), 1); g.fillText(DRUM[gi], 0, 0); g.restore();
    }
    // edges: lit on the top and left, dark on the bottom and right
    const e = 1;
    g.beginPath(); g.rect(c.fx - 4, y0 - 4, c.fw + 8, hh + 8); halfRR(g, c.fx + e, y0 + e, c.fw, hh, top); g.fillStyle = top ? 'rgba(255,255,255,.2)' : 'rgba(255,255,255,.1)'; g.fill('evenodd');
    g.beginPath(); g.rect(c.fx - 4, y0 - 4, c.fw + 8, hh + 8); halfRR(g, c.fx - e, y0 - e, c.fw, hh, top); g.fillStyle = 'rgba(0,0,0,.5)'; g.fill('evenodd');
    if (o2) {
      if (o2.dark) { g.fillStyle = `rgba(0,0,0,${o2.dark})`; g.fillRect(c.fx, y0, c.fw, hh); }
      if (o2.glint) { g.fillStyle = `rgba(255,236,205,${o2.glint})`; g.fillRect(c.fx, y0, c.fw, hh); }
      if (o2.band) {
        const b = o2.band; const gr = g.createLinearGradient(0, b.y0, 0, b.y1);
        gr.addColorStop(0, `rgba(0,0,0,${b.a0})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(c.fx, Math.min(b.y0, b.y1), c.fw, Math.abs(b.y1 - b.y0));
      }
    }
    g.restore();
  }
  function drawCell(c) {
    const g = fc; g.save(); g.beginPath(); g.rect(c.x, c.y, c.w, c.h); g.clip(); g.clearRect(c.x, c.y, c.w, c.h);
    const hh = lay.hh; const hy = c.hy; const bot = hy + lay.gh / 2;
    if (c.fly) {
      const p = c.t / c.p;
      face(c, true, c.nxt);
      if (p < SPLIT) {
        const th = ((p / SPLIT) ** 1.7) * Math.PI / 2; const s = Math.sin(th);
        face(c, false, c.shown, { band: { y0: bot, y1: bot + hh * 0.9, a0: 0.62 * s } });
        g.save(); g.translate(0, hy); g.scale(1, Math.max(0.001, Math.cos(th))); g.translate(0, -hy);
        face(c, true, c.shown, { dark: 0.06 + 0.6 * s ** 1.4 }); g.restore();
      } else {
        const k = (p - SPLIT) / (1 - SPLIT); const ph = (1 - k * k) * Math.PI / 2; const s = Math.sin(ph); const cs = Math.cos(ph);
        const ye = bot + hh * cs; const band = hh * (0.08 + 0.47 * s);
        face(c, false, c.shown, { band: { y0: ye, y1: ye + band, a0: 0.62 - 0.36 * s } });
        g.save(); g.translate(0, hy); g.scale(1, Math.max(0.001, cs)); g.translate(0, -hy);
        face(c, false, c.nxt, { glint: 0.2 * s * s }); g.restore();
      }
    } else if (c.st >= 0 && c.st < SETTLE) {
      // the last flap has landed and rebounds once: it lifts a hair off the one below, which shows dark under it, then clacks down
      const b = c.st / SETTLE; const lift = Math.sin(b * Math.PI) * (1 - b) * 0.62; const cs = Math.cos(lift);
      face(c, true, c.shown); face(c, false, c.shown, { dark: 0.55 });
      g.save(); g.translate(0, hy); g.scale(1, Math.max(0.001, cs)); g.translate(0, -hy);
      face(c, false, c.shown, { glint: 0.22 * Math.sin(b * Math.PI) }); g.restore();
    } else { face(c, true, c.shown); face(c, false, c.shown); }
    g.restore();
  }
  function drawLamp(r) {
    const L = lamps[r]; const g = fc; const u = lay.u; const lv = L.lv;
    const x0 = lay.xL; const y0 = L.cy - (lay.cellH + lay.rg) / 2; const bw = lay.lampW; const bh = lay.cellH + lay.rg;
    g.save(); g.beginPath(); g.rect(x0, y0, bw, bh); g.clip(); g.clearRect(x0, y0, bw, bh);
    const ember = mixc(K.lamp, [0, 0, 0], 0.5); const hot = mixc(K.lamp, [255, 255, 255], 0.3); const body2 = mixc(ember, K.lamp, lv);
    const rl = Math.max(u * 0.22, 4);
    if (lv > 0.01) {
      const gl = g.createRadialGradient(L.cx, L.cy, 0, L.cx, L.cy, rl * 4);
      gl.addColorStop(0, css(K.lamp, 0.6 * lv)); gl.addColorStop(0.45, css(K.lamp, 0.2 * lv)); gl.addColorStop(1, css(K.lamp, 0));
      g.fillStyle = gl; g.fillRect(x0, y0, bw, bh);
    }
    const lg = g.createRadialGradient(L.cx - rl * 0.3, L.cy - rl * 0.35, rl * 0.05, L.cx, L.cy, rl);
    lg.addColorStop(0, css(mixc(body2, hot, lv))); lg.addColorStop(0.7, css(body2)); lg.addColorStop(1, css(mixc(body2, [0, 0, 0], 0.5)));
    g.fillStyle = lg; g.beginPath(); g.arc(L.cx, L.cy, rl, 0, Math.PI * 2); g.fill();
    g.fillStyle = `rgba(255,255,255,${0.5 - 0.25 * lv})`; g.beginPath(); g.ellipse(L.cx - rl * 0.34, L.cy - rl * 0.4, rl * 0.3, rl * 0.18, -0.6, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  function paintAll() {
    if (!lay || !K) return;
    fc.setTransform(dpr, 0, 0, dpr, 0, 0); fc.clearRect(0, 0, lay.W, lay.H);
    measureCap(); paintSteel(); paintCast();
    for (const c of cells) drawCell(c);
    for (let r = 0; r < lamps.length; r++) drawLamp(r);
    dirty.clear(); lampsDirty = false;
  }
  function paintDirty() {
    if (!lay || !K) return;
    fc.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const c of dirty) drawCell(c);
    dirty.clear();
    if (lampsDirty) { for (let r = 0; r < lamps.length; r++) drawLamp(r); lampsDirty = false; }
  }

  // ---------------------------------------------------------------------------------------------- motion
  const nextOf = (shown, tgt) => { const d = (tgt - shown + N) % N; return d > REACH ? (tgt - REACH + N) % N : (shown + 1) % N; };
  function advance(dt) {
    busyRows = new Set();
    for (const c of [...active]) {
      let left = dt;
      if (c.wait > 0) { c.wait -= left; if (c.wait > 0) { busyRows.add(c.r); continue; } left = -c.wait; c.wait = 0; }
      for (let guard = 0; guard < 80; guard++) {
        if (c.st >= 0 && !c.fly) {
          c.st += left; dirty.add(c);
          if (c.st >= SETTLE) { c.st = -1; active.delete(c); }
          break;
        }
        if (!c.fly) {
          if (c.shown === c.tgt) { active.delete(c); dirty.add(c); break; }
          c.nxt = nextOf(c.shown, c.tgt); c.t = 0; c.fly = true;
          c.p = Math.max(22, o.speed * c.pace) * (c.nxt === c.tgt ? 1.25 : 1);
        }
        c.t += left;
        if (c.t >= c.p) { left = c.t - c.p; c.shown = c.nxt; c.fly = false; c.t = 0; dirty.add(c); if (c.shown === c.tgt) c.st = 0; } else { dirty.add(c); break; }
      }
      if (active.has(c)) busyRows.add(c.r);
    }
    for (let r = 0; r < lamps.length; r++) {
      const L = lamps[r]; const want = busyRows.has(r) ? 1 : 0;
      const nv = want ? Math.min(1, L.lv + dt / 70) : Math.max(0, L.lv - dt / 420);
      if (nv !== L.lv) { L.lv = nv; lampsDirty = true; }
    }
  }
  const lampsMoving = () => lamps.some((L) => L.lv > 0);
  function loop(now) {
    raf = 0; if (dead || !seen) return;
    const dt = Math.min(50, last ? now - last : 16); last = now;
    advance(dt); paintDirty();
    if (active.size || lampsMoving()) raf = requestAnimationFrame(loop); else last = 0;
  }
  function wake() { if (!raf && seen && !dead) { last = 0; raf = requestAnimationFrame(loop); } }

  const messageFor = () => (filter.trim() ? 'No match' : 'No rows');
  function assign(animate) {
    const rows = list.slice(0, R).map((r) => vis.map((c) => fit(r.cells[c], colW[c])));
    const mc = vis.find((c) => c > 0) ?? vis[0];
    const msg = list.length ? null : fit(messageFor(), colW[mc] ?? 8);
    // the wave runs from the top left, the way the light comes; the whole board has said its piece within the budget
    const wmax = Math.max(60, BUDGET - REACH * o.speed * 1.3 - SETTLE * 0.6 - 30);
    for (const c of cells) {
      const vi = vis.indexOf(c.col); let t = 0;
      if (msg) { if (c.r === 0 && c.col === mc) t = msg[c.i] ?? 0; } else if (rows[c.r]) t = rows[c.r][vi][c.i] ?? 0;
      c.tgt = t;
      if (!started) { c.fresh = false; continue; }
      const instant = calm.matches || (!animate && c.fresh);
      if (instant) { c.shown = t; c.fly = false; c.wait = 0; c.st = -1; active.delete(c); }
      else if (c.shown !== t) {
        c.st = -1;
        if (!active.has(c)) {
          const rf = R > 1 ? c.r / (R - 1) : 0; const kf = c.k / Math.max(1, (lamps[c.r]?.n ?? 2) - 1);
          c.wait = (0.5 * rf + 0.33 * kf + 0.17 * c.jit) * wmax;
          active.add(c);
        }
      }
      c.fresh = false; dirty.add(c);
    }
    wake();
  }
  function launch() {
    if (started || dead || !lay) return;
    started = true;
    assign(true);
    paintDirty();
  }
  function refresh(animate) {
    list = compute();
    const changed = layout();
    renderTable();
    if (changed === false && !lay) return;
    if (changed) { colours(); paintAll(); }
    assign(animate);
    say(true);
  }

  // ---------------------------------------------------------------------------------------------- input
  on(head, 'click', (e) => {
    const b = e.target.closest('.mt-flap-board__sort'); if (!b || !head.contains(b)) return;
    const c = Number(b.dataset.col);
    if (sort.col === c) { if (sort.dir > 0) sort.dir = -1; else sort = { col: -1, dir: 1, mark: true }; } else sort = { col: c, dir: 1 };
    refresh(true);
  });
  on(input, 'input', () => { filter = input.value; sort.mark = false; list = compute(); renderTable(); assign(true); say(false); });

  // ---------------------------------------------------------------------------------------------- start
  loadColumns(); loadData();
  const ro = new ResizeObserver(() => {
    if (dead) return;
    const had = lay; const changed = layout(); if (!lay) return;
    if (changed || !had) { renderTable(); colours(); lastRaw = colourSig(); paintAll(); assign(false); }
  });
  const io = new IntersectionObserver((es) => {
    seen = es[es.length - 1].isIntersecting;
    if (seen) { sync(false); if (!started) launch(); else { paintDirty(); wake(); } }
  }, { threshold: 0.05 });
  // colours change from outside (the page is re-dressed): look again when an ancestor's style or class changes
  const mo = new MutationObserver(() => sync(false));
  for (let el = root; el && el.nodeType === 1; el = el.parentElement) mo.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
  list = compute();
  layout(); renderTable(); colours(); lastRaw = colourSig(); paintAll(); assign(false); say(true);
  ro.observe(frame); io.observe(root);
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('700 24px Saira'), document.fonts.load('condensed 700 24px Saira')]).then(() => { if (!dead) { gw.clear(); layKey = ''; if (layout()) { renderTable(); colours(); } paintAll(); } }).catch(() => {});
  }

  return {
    update(next = {}) {
      const rowsNew = next.rows !== undefined && next.rows !== o.rows; const colsNew = next.columns !== undefined && next.columns !== o.columns; const noteNew = next.note !== undefined && next.note !== o.note;
      o = { ...o, ...next };
      if (colsNew) loadColumns();
      if (rowsNew || colsNew || noteNew) { loadData(); refresh(true); lastRaw = colourSig(); return; }
      sync(true);
    },
    replay() {
      active.clear(); dirty.clear();
      for (const c of cells) { c.shown = 0; c.fly = false; c.t = 0; c.wait = 0; c.st = -1; }
      for (const L of lamps) L.lv = 0;
      paintAll(); started = true; assign(true); wake();
    },
    destroy() {
      dead = true; cancelAnimationFrame(raf); clearTimeout(statusTimer); off.abort(); ro.disconnect(); io.disconnect(); mo.disconnect();
      head.innerHTML = savedHead; body.innerHTML = savedBody; live.textContent = savedLive; countEl.textContent = savedCount; tagEl.textContent = savedTag; tagp.hidden = false; input.value = '';
      frame.removeAttribute('style'); topBar.removeAttribute('style'); foot.removeAttribute('style');
      for (const cv of [steel, flaps, cast]) { cv.width = 0; cv.height = 0; }
      store.clear(); active.clear(); dirty.clear(); gw.clear(); cells = []; lamps = []; grain = null;
    },
  };
}
