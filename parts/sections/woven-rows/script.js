export function mount(root, options = {}) {
  let o = { title: 'Sports hall', weave: 'Twill', thread: 3.4, uneven: 50, fringe: 60, wefts: 'Tomato and butter', ...options };
  const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'], LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'], H0 = 7, HN = 15, ASC = 15, DESC = 4, LINE = ASC + DESC, SS = 3;
  const SETS = { 'Tomato and butter': ['#e2452b', '#f2c14b', '#f3b6c4', '#f5f1e6'], 'Rust and ochre': ['#b8461f', '#d9a43c', '#e7b7a1', '#efe7d3'], 'Cobalt and lemon': ['#2a56c6', '#f4d23c', '#f2b1c8', '#f4f1e4'] };
  /* day, start, end (minutes), name, room, yarn: 0 tomato, 1 butter, 2 pink, 3 white, 4 tomato and pink, 5 butter and white, 6 tomato and butter, 7 pink and white */
  const DATA = [
    [0, 420, 480, 'Rowing', 'Rowing room', 3], [0, 570, 630, 'Toddlers', 'North hall', 2], [0, 735, 780, 'Stretching', 'Studio', 7], [0, 1020, 1110, 'Judo', 'Mat room', 0], [0, 1140, 1260, 'Badminton', 'South hall', 1],
    [1, 480, 540, 'Yoga', 'Studio', 7], [1, 570, 630, 'Toddlers', 'North hall', 2], [1, 1080, 1170, 'Basketball', 'North hall', 6], [1, 1200, 1290, 'Fencing', 'South hall', 3],
    [2, 420, 480, 'Rowing', 'Rowing room', 3], [2, 735, 795, 'Pilates', 'Studio', 4], [2, 1020, 1110, 'Judo', 'Mat room', 0], [2, 1140, 1260, 'Badminton', 'South hall', 1],
    [3, 570, 630, 'Toddlers', 'North hall', 2], [3, 1020, 1110, 'Judo', 'Mat room', 0], [3, 1170, 1290, 'Volleyball', 'North hall', 5],
    [4, 420, 480, 'Rowing', 'Rowing room', 3], [4, 570, 630, 'Toddlers', 'North hall', 2], [4, 1050, 1110, 'Aerobics', 'Studio', 4], [4, 1140, 1260, 'Football', 'North hall', 6],
    [5, 480, 540, 'Rowing', 'Rowing room', 3], [5, 570, 630, 'Toddlers', 'North hall', 2], [5, 660, 750, 'Judo', 'Mat room', 0], [5, 840, 1020, 'Badminton', 'South hall', 1],
    [6, 480, 570, 'Rowing', 'Rowing room', 3], [6, 600, 720, 'Badminton', 'South hall', 1], [6, 1020, 1140, 'Volleyball', 'North hall', 5],
  ];
  const PAIR = [[3, 3], [4, 4], [5, 5], [6, 6], [3, 5], [4, 6], [3, 4], [5, 6], [7, 7]];
  const YW = 0, YG = 1, YS = 2, YT = 3, YB = 4, YP = 5, YH = 6, YI = 7, YA = 8, YC = 9, YD = 10;
  const q = (k) => root.querySelector('.mt-woven-rows__' + k), cv = root.querySelector('canvas'), g = cv.getContext('2d'), daysEl = q('days'), hoursEl = q('hours'), say = q('say'), titleEl = q('title'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController();
  const strip = document.createElement('canvas'), sg = strip.getContext('2d', { alpha: false }), mcv = document.createElement('canvas'), mg = mcv.getContext('2d', { willReadFrequently: true }), pr = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const fmt = (m) => Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'), cl = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), lum = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  const courses = DATA.map((r, id) => ({ id, day: r[0], s: r[1], e: r[2], name: r[3], room: r[4], yarn: r[5], a: 0, ta: 0, dl: null, btn: null })).sort((x, y) => x.day - y.day || x.s - y.s);
  courses.forEach((c, i) => { c.id = i; });
  let W = 0, H = 0, R = 1, gone = false, beat = 0, last = 0, near = true, built = false, sigLast = '', rng = null;
  /* geometry, in cells and pixels */
  let N = 0, NR = 0, nVis = 7, cc = 50, gt = 10, pk = 0, px = 4, py = 4, hem = 30, hc = 8, gridTop = 0, gridBot = 0, nameTop = 0, Nw = 0, padC = 3, dayN = 1, fsH = 14, tapeCss = 40, colCss = 100;
  let cx = null, ry = null, kd = null, ax = null, tp = null, sl = null, fl = null, wy = null, wT = null, wD = null, fT = null, fD = null, hb = null, tapeRow = null, cord = null, bands = [], M = [], Yc = [], ink = [0, 0, 0], dark = true, tagInk = '#1a120e';
  /* state */
  let panX = 0, panT = 0, panDay = 0, drag = null, dragged = false, hov = -1, foc = -1, sel = -1, shown = -2, rov = 0, rowNext = 0, bandNext = 0, bandEnd = 0, bandDay = -1, fringeDone = false, lifting = 0;
  const rnd32 = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const hash = (n) => { n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); n = Math.imul(n ^ (n >>> 16), 0x45d9f3b); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const rgbOf = (css) => { pr.canvas.width = 1; pr.canvas.height = 1; pr.fillStyle = '#000'; pr.fillStyle = css; pr.fillRect(0, 0, 1, 1); const d = pr.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; };
  const ramp = (c) => Array.from({ length: 13 }, (_, n) => { const k = n - 6, v = c.map((x) => Math.round(cl(k < 0 ? x * (1 + k * 0.085) : x + (255 - x) * k * 0.066, 0, 255))); return 'rgb(' + v[0] + ',' + v[1] + ',' + v[2] + ')'; });
  function colours() {
    const e = document.createElement('i'); root.append(e); e.style.color = 'var(--ground)'; const warp = rgbOf(getComputedStyle(e).color); e.remove();
    const [t, b, p, w] = (SETS[o.wefts] || SETS['Tomato and butter']).map((h) => rgbOf(h)); dark = lum(warp) < 0.42; const to = dark ? [255, 255, 255] : [0, 0, 0];
    Yc = [warp, mix(warp, to, 0.12), mix(warp, to, 0.3), t, b, p, w, dark ? w : mix(warp, [0, 0, 0], 0.82), dark ? mix(p, [0, 0, 0], 0.04) : mix(warp, [0, 0, 0], 0.62), dark ? mix(p, [0, 0, 0], 0.14) : mix(warp, [0, 0, 0], 0.74), mix(warp, [0, 0, 0], 0.5)];
    M = Yc.map(ramp); ink = Yc[YI]; tagInk = '#1a120e';
  }
  /* letters: every letter of Jacquard 24 is cut into cells, n cells to one stitch of the face */
  const masks = new Map();
  function mask(text, n) {
    const key = n + '|' + text, hit = masks.get(key); if (hit) return hit;
    const F = 24 * n * SS, rows = LINE * n, base = ASC * n, gap = Math.max(1, Math.round(n * 0.75)) * SS; let x = SS; const at = [];
    mg.font = F + 'px "Jacquard 24", sans-serif'; for (const ch of text) { at.push(x); x += mg.measureText(ch).width + gap; }
    const wpx = Math.ceil(x + SS * 2); mcv.width = wpx; mcv.height = rows * SS; mg.font = F + 'px "Jacquard 24", sans-serif'; mg.textBaseline = 'alphabetic'; mg.fillStyle = '#000'; let k = 0; for (const ch of text) mg.fillText(ch, at[k++], base * SS);
    const d = mg.getImageData(0, 0, wpx, rows * SS).data, w = Math.ceil(wpx / SS), bits = new Uint8Array(w * rows); let mx = 0;
    for (let cy = 0; cy < rows; cy++) for (let cxx = 0; cxx < w; cxx++) { let s = 0; for (let yy = 0; yy < SS; yy++) for (let xx = 0; xx < SS; xx++) { const X = cxx * SS + xx; if (X < wpx && d[((cy * SS + yy) * wpx + X) * 4 + 3] > 127) s++; } if (s >= 5) { bits[cy * w + cxx] = 1; if (cxx > mx) mx = cxx; } }
    const r = { w: mx + 2, h: rows, bits, bw: w, text }; masks.set(key, r); return r;
  }
  const clip = (t) => { t = String(t || '').toLowerCase().trim(); if (t.length > 16) { t = t.slice(0, 16); const k = t.lastIndexOf(' '); if (k > 3) t = t.slice(0, k); } return t; }, rest = () => ({ name: clip(o.title), yarn: 1, A: 'open daily', B: '7:00-22:00', T: ['open daily', '7:00-22:00'], say: o.title + ', open daily, 7:00 to 22:00' });
  const about = (c) => ({ name: c.name.toLowerCase(), yarn: c.yarn, A: DAYS[c.day] + ' ' + fmt(c.s) + '-' + fmt(c.e), B: c.room.toLowerCase(), T: [fmt(c.s) + '-' + fmt(c.e), DAYS[c.day], c.room.toLowerCase()], say: c.name + ', ' + LONG[c.day] + ', ' + fmt(c.s) + ' to ' + fmt(c.e) + ', ' + c.room });
  /** The way a name is set in the band: as large as fits, with the time and the room beside it, under it, or piled under it. */
  function plan(ct, avail, n1max, cap) {
    const pack = (toks) => { const out = []; let cur = ''; for (const t of toks) { if (cur && mask(cur + ' ' + t, 1).w <= avail) cur += ' ' + t; else { if (cur) out.push(cur); cur = t; } } if (cur) out.push(cur); return out; }, lines = pack(ct.T);
    for (let n1 = n1max; n1 >= 1; n1--) {
      const nm = mask(ct.name, n1); if (nm.w > avail) continue; const n2 = n1 >= 4 ? 2 : 1, mA = mask(ct.A, n2), mB = mask(ct.B, n2), gap = 6 + n1 * 3;
      const rb = Math.max(nm.h, mA.h + mB.h + 2 * n2); if (nm.w + gap + Math.max(mA.w, mB.w) <= avail && rb <= cap) return { mode: 0, n1, n2, rows: rb, gap };
      const one = mask(ct.A + ' ' + ct.B, 1), rw = nm.h + 3 + LINE; if (one.w <= avail && rw <= cap) return { mode: 1, n1, n2: 1, rows: rw };
      const r3 = nm.h + 3 + lines.length * LINE + (lines.length - 1) * 2; if (r3 <= cap) return { mode: 2, n1, n2: 1, rows: r3, lines };
    }
    let name = ct.name; while (name.length > 1 && mask(name, 1).w > avail) name = name.slice(0, -1); return { mode: 2, n1: 1, n2: 1, rows: LINE + 3 + lines.length * LINE + (lines.length - 1) * 2, name, lines };
  }
  let capRows = 0, n1max = 1, availC = 0;
  /* the cloth: which cells belong to what */
  function build() {
    colours(); const u = o.uneven / 100; rng = rnd32(1137); const wd = W, h = H;
    nVis = wd < 560 ? 1 : cl(Math.floor((wd - 44) / 175), 1, 7); tapeCss = 44; colCss = (wd - tapeCss) / nVis;
    const words = new Set(), all0 = [rest(), ...courses.map(about)]; for (const ct of all0) { for (const t of ct.name.split(' ')) words.add(t); for (const t of ct.T) words.add(t); }
    let umax = 0; for (const t of words) umax = Math.max(umax, mask(t, 1).w); let dayU = 0; for (const t of DAYS) dayU = Math.max(dayU, mask(t, 1).w);
    const p = cl(Math.min(o.thread, nVis * colCss / (umax + 10), colCss / (dayU * 1.2)), 2.2, 7);
    cc = Math.max(24, Math.round(colCss / p)); gt = Math.max(8, Math.round(tapeCss / p)); pk = nVis < 7 ? Math.max(3, Math.round(cc * 0.07)) : 0; const vc = gt + nVis * cc + pk; px = wd / vc; N = gt + 7 * cc + pk; NR = Math.max(60, Math.round(h / p)); py = h / NR; padC = Math.max(2, Math.round(cc * 0.04));
    dayN = cl(Math.floor((cc * 0.8) / dayU), 1, 2); hem = 3 + 4 + ASC * dayN + 3; availC = nVis * cc - 2 * padC; n1max = cl(Math.round(NR / 110), 1, 4); capRows = Math.round(NR * 0.27);
    let B = 0; const all = [rest(), ...courses.map(about)]; for (const ct of all) B = Math.max(B, plan(ct, availC, n1max, capRows).rows); B += 6; const fmin = Math.round(NR * 0.07);
    hc = (NR - hem - B - fmin) / HN; if (hc < 3) hc = 3; let F = fmin; if (NR - hem - HN * hc - B < F) { B = Math.max(0, Math.round(NR - hem - HN * hc - F)); }
    gridTop = hem; gridBot = NR - F - B; nameTop = gridBot; Nw = nameTop + B; hc = (gridBot - gridTop) / HN; fsH = cl(hc * py * 0.56, 11, 20);
    /* uneven spacing of the threads */
    const jit = 0.03 + 0.2 * u, spread = (n, total, heavy) => { const a = new Float32Array(n + 1); let drift = 0; for (let i = 0; i < n; i++) { drift = drift * 0.9 + (rng() - 0.5) * 0.05 * u; a[i + 1] = a[i] + (1 + (rng() - 0.5) * 2 * jit + drift) * (heavy && i < heavy ? 1.35 : 1); } const k = total / a[n]; for (let i = 0; i <= n; i++) a[i] *= k; return a; };
    cx = spread(N, N * px, 0); ry = spread(NR, h, 3);
    const tone = 0.8 + 1.6 * u; wT = new Float32Array(N); wD = new Float32Array(N); fT = new Float32Array(NR); fD = new Float32Array(NR); for (let i = 0; i < N; i++) { wT[i] = (rng() - 0.5) * 2 * tone; wD[i] = rng() * 2 - 1; } for (let j = 0; j < NR; j++) { fT[j] = (rng() - 0.5) * 2 * tone; fD[j] = rng() * 2 - 1; }
    const cells = N * NR; kd = new Uint8Array(cells); ax = new Uint8Array(cells); tp = new Uint8Array(cells); sl = new Uint8Array(cells); fl = new Uint8Array(cells); hb = new Int8Array(NR); tapeRow = new Uint8Array(NR); cord = [YH, YT, YP];
    wy = new Uint8Array(N); for (let d = 1; d < 7; d++) { wy[gt + d * cc - 1] = YS; wy[gt + d * cc] = YS; } for (let i = 0; i < 2; i++) { wy[i] = YS; wy[N - 1 - i] = YS; } for (let i = 2; i < gt - 1; i++) wy[i] = ((i >> 1) & 1) ? YP : YH;
    for (let j = 0; j < NR; j++) { if (j >= gridTop && j < gridBot) { const hr = Math.floor((j - gridTop) / hc + 1e-6), r = j - gridTop - Math.round(hr * hc); hb[j] = hr & 1; tapeRow[j] = r < 2 ? YT : (hc > 5 && r === Math.floor(hc / 2)) ? YP : YH; } else tapeRow[j] = YH; }
    /* regions */
    for (let j = 0; j < Nw; j++) for (let i = 0; i < N; i++) { const idx = j * N + i; if (j < 3) kd[idx] = 3; else if (i < 2 || i >= N - 2) kd[idx] = 6; else if (j >= nameTop) kd[idx] = 5; else if (j >= gridTop && j < gridBot && i >= 2 && i < gt - 1) kd[idx] = 2; }
    /* the names of the days, woven in the hem */
    for (let d = 0; d < 7; d++) { const m = mask(DAYS[d], dayN), x0 = gt + d * cc + Math.max(padC, Math.round((cc - m.w) / 2)), y0 = 3 + 4; stamp(m, x0, y0, 8); shade(m, x0, y0); }
    /* slubs and faults */
    for (let j = 0; j < Nw; j++) if (rng() < 0.05 + 0.18 * u) { const a = Math.floor(rng() * N), len = 5 + Math.floor(rng() * 22); for (let i = a; i < Math.min(N, a + len); i++) sl[j * N + i] |= 1; }
    for (let i = 0; i < N; i++) if (rng() < 0.03 + 0.12 * u) { const a = Math.floor(rng() * Nw), len = 6 + Math.floor(rng() * 28); for (let j = a; j < Math.min(Nw, a + len); j++) sl[j * N + i] |= 2; }
    for (let k = 0; k < 4 + Math.round(6 * u); k++) { const j = gridTop + 4 + Math.floor(rng() * (gridBot - gridTop - 8)), a = gt + Math.floor(rng() * 7 * cc), len = 5 + Math.floor(rng() * 8); for (let i = a; i < Math.min(N - 3, a + len); i++) fl[j * N + i] = 1; }
    /* the courses, each a band of its own colour with a hand-made edge */
    bands = courses.map((c) => { const i0 = gt + c.day * cc + padC, i1 = gt + (c.day + 1) * cc - padC, j0 = gridTop + Math.round(((c.s - H0 * 60) / 60) * hc) + 1, j1 = gridTop + Math.round(((c.e - H0 * 60) / 60) * hc) - 1, n = Math.max(1, j1 - j0), il = new Int16Array(n), ir = new Int16Array(n), dl = new Float32Array(n); let a = 0, b = 0;
      for (let k = 0; k < n; k++) { a = cl(a + (rng() < 0.3 ? (rng() < 0.5 ? -1 : 1) : 0), -1, 1); b = cl(b + (rng() < 0.3 ? (rng() < 0.5 ? -1 : 1) : 0), -1, 1); il[k] = i0 + a; ir[k] = i1 + b; dl[k] = rng(); }
      c.b = { i0, i1, j0, j1: j0 + n, il, ir }; c.dl = dl; for (let k = 0; k < n; k++) for (let i = il[k]; i < ir[k]; i++) { const idx = (j0 + k) * N + i; kd[idx] = 1; ax[idx] = c.yarn; } return c.b; });
    labels();
    for (let j = 0; j < Nw; j++) structRow(j); bandDay = -1; fringeDone = false;
    dom();
  }
  function stamp(m, x0, y0, yarn) { for (let cy = 0; cy < m.h; cy++) for (let cxx = 0; cxx < m.bw; cxx++) if (m.bits[cy * m.bw + cxx]) { const i = x0 + cxx - 1, j = y0 + cy; if (i < 2 || i >= N - 2 || j < 0 || j >= Nw) continue; const idx = j * N + i; kd[idx] = 4; ax[idx] = yarn; } }
  function shade(m, x0, y0) { for (let cy = 0; cy < m.h; cy++) for (let cxx = 0; cxx < m.bw; cxx++) if (m.bits[cy * m.bw + cxx]) { const i = x0 + cxx, j = y0 + cy + 1; if (i < 2 || i >= N - 2 || j < 0 || j >= Nw) continue; const idx = j * N + i; if (kd[idx] !== 4 && kd[idx] !== 1 && kd[idx] !== 8) kd[idx] = 7; } }
  const weaveAt = (i, j) => (o.weave === 'Plain' ? ((i + j) & 1) === 0 : o.weave === 'Satin' ? (i * 2 + j) % 5 === 0 : ((i - j) & 3) === 0);
  function structRow(j) {
    for (let i = 0; i < N; i++) { const idx = j * N + i, k = kd[idx]; let t;
      if (k === 0 || k === 6 || k === 7) t = fl[idx] ? 0 : ((i + j) & 1) === 0; else if (k === 1) t = weaveAt(i, j); else if (k === 8) t = false;
      else if (k === 2) { const d = (i >> 3) & 1 ? i : -i; t = (((d + j * 2) % 5) + 5) % 5 === 0; } else if (k === 3) t = 0; else if (k === 4) t = (i * 3 + j) % 7 === 0; else t = ((i - j) & 3) < 2;
      tp[idx] = t ? 1 : 0; }
  }
  /* the small writing on each band, and the band's own patch of smooth weave under it */
  function labels() {
    for (const c of courses) { const bw = cx[c.b.i1] - cx[c.b.i0], bh = ry[c.b.j1] - ry[c.b.j0], fs = Math.min(fsH, bh / 1.2), full = c.name.toLowerCase() + ' ' + fmt(c.s), one = c.name.toLowerCase(); c.tag = ''; c.tagW = 0; c.tagFs = fs;
      if (fs >= 11.5) { mg.font = fs + 'px "Jacquard 24", sans-serif'; for (const t of [full, one]) { const w = mg.measureText(t).width; if (w + fs * 0.9 <= bw) { c.tag = t; c.tagW = w; break; } } }
      if (c.tag) { const rows = Math.ceil((fs * 1.4) / py), cols = Math.ceil((c.tagW + fs * 0.9) / px) + 1; for (let k = 0; k < Math.min(rows, c.b.j1 - c.b.j0); k++) for (let i = c.b.il[k]; i < Math.min(c.b.ir[k], c.b.il[k] + cols); i++) kd[(c.b.j0 + k) * N + i] = 8; } }
  }
  /* what the band shows: the chosen course, or the name of the hall */
  function content() { const i = hov >= 0 ? hov : foc >= 0 ? foc : sel; return i >= 0 ? { i, ct: about(courses[i]) } : { i: -1, ct: rest() }; }
  function retext(force) {
    const { i, ct } = content(); const key = i + '|' + bandDay + '|' + (i < 0 ? o.title : ''); if (!force && key === shown) return; shown = key; say.textContent = ct.say;
    const dv = nVis < 7 ? Math.round(panT / (cc * px)) : 0; bandDay = dv; for (let j = nameTop; j < Nw; j++) for (let k = 0; k < N; k++) { const idx = j * N + k; kd[idx] = k < 2 || k >= N - 2 ? 6 : 5; ax[idx] = 0; }
    const pl = plan(ct, availC, n1max, capRows), name = pl.name || ct.name, nm = mask(name, pl.n1), B = Nw - nameTop, rows = pl.rows, y0 = nameTop + 4 + Math.max(0, Math.floor((B - 8 - rows) / 2)), x0 = gt + dv * cc + padC, yw = i < 0 ? 1 : ct.yarn; const parts = [[nm, x0, y0, yw]];
    if (pl.mode === 0) { const mA = mask(ct.A, pl.n2), mB = mask(ct.B, pl.n2), dx = x0 + nm.w + pl.gap, dy = y0 + Math.max(0, Math.floor((nm.h - (mA.h + mB.h + 2 * pl.n2)) / 2)); parts.push([mA, dx, dy, 8], [mB, dx, dy + mA.h + 2 * pl.n2, 8]); }
    else if (pl.mode === 1) parts.push([mask(ct.A + ' ' + ct.B, 1), x0, y0 + nm.h + 3, 8]); else { let y = y0 + nm.h + 3; for (const s of pl.lines) { const m = mask(s, 1); parts.push([m, x0, y, 8]); y += LINE + 2; } }
    for (const [m, x, y, yn] of parts) stamp(m, x, y, yn); for (const [m, x, y] of parts) shade(m, x, y);
    for (let j = nameTop; j < Nw; j++) structRow(j); if (still.matches) { for (let j = nameTop; j < Nw; j++) row(j); paint(); } else { bandNext = nameTop; bandEnd = Nw; wake(); }
  }
  /* drawing one crossing: a thread that goes over, and the one that goes under it */
  function cell(c, i, j, ox, oy, fat) {
    const idx = j * N + i, top = tp[idx], k = kd[idx], sb = sl[idx], x0 = Math.round(cx[i] * R + ox), x1 = Math.round(cx[i + 1] * R + ox), y0 = Math.round(ry[j] * R + oy), y1 = Math.round(ry[j + 1] * R + oy), w = x1 - x0, h = y1 - y0; if (w < 1 || h < 1) return;
    let wf; if (k === 1 || k === 4 || k === 8) wf = PAIR[ax[idx]][j & 1]; else if (k === 2) wf = tapeRow[j]; else if (k === 3) wf = cord[j]; else if (k === 7) wf = YD; else wf = YG; const wv = k === 7 ? YD : wy[i];
    const nz = (hash(idx) - 0.5) * 0.9, hz = k === 0 && hb[j] ? 1 : 0; let yt, yu, lv, lu;
    if (top) { yt = wv; yu = wf; lv = Math.round(wT[i] + nz + hz + (sb & 2 ? 1.5 : 0)); lu = Math.round(fT[j]) - 3; } else { yt = wf; yu = wv; lv = Math.round(fT[j] + nz + hz + (sb & 1 ? 1.5 : 0)); lu = Math.round(wT[i]) - 3; }
    if (k === 1 || k === 4) lv = Math.round(lv * 0.7); if (k === 8) lv = 1; if (fat) lv += 1; const wk = k === 1 || k === 8 || k === 4; const sx = top ? sb & 2 : sb & 1, T = M[yt], bg = M[yu];
    c.fillStyle = bg[cl(lu + 6, 0, 12)]; c.fillRect(x0, y0, w, h);
    if (top) {
      let tw = Math.round(w * ((wk ? 0.8 : 0.74) + wD[i] * 0.07 + (sx ? 0.12 : 0) + (fat ? 0.18 : 0))); tw = cl(tw, 1, w); const tx = x0 + ((w - tw) >> 1), cu = j > 0 && tp[idx - N] && kd[idx - N] === k, cd = j < NR - 1 && tp[idx + N] && kd[idx + N] === k, cap = Math.max(1, Math.round(h * 0.17)), ya = cu ? y0 : y0 + cap, yb = cd ? y1 : y1 - cap;
      c.fillStyle = T[cl(lv + 6, 0, 12)]; c.fillRect(tx, y0, tw, h); c.fillStyle = T[cl(lv + 3, 0, 12)]; if (!cu) c.fillRect(tx, y0, tw, cap); if (!cd) c.fillRect(tx, y1 - cap, tw, cap);
      if (yb > ya) { c.fillStyle = T[cl(lv + 8, 0, 12)]; c.fillRect(tx + Math.round(tw * 0.18), ya, Math.max(1, Math.round(tw * 0.3)), yb - ya); const sw = Math.max(1, Math.round(tw * 0.22)); c.fillStyle = T[cl(lv + 4, 0, 12)]; c.fillRect(tx + tw - sw, ya, sw, yb - ya); }
    } else {
      let th = Math.round(h * ((wk ? 0.93 : 0.74) + fD[j] * (wk ? 0.03 : 0.07) + (sx ? 0.12 : 0) + (fat ? 0.18 : 0))); th = cl(th, 1, h); const ty = y0 + ((h - th) >> 1), cleft = i > 0 && !tp[idx - 1] && kd[idx - 1] === k && ax[idx - 1] === ax[idx], cr = i < N - 1 && !tp[idx + 1] && kd[idx + 1] === k && ax[idx + 1] === ax[idx], cap = Math.max(1, Math.round(w * 0.17)), xa = cleft ? x0 : x0 + cap, xb = cr ? x1 : x1 - cap;
      c.fillStyle = T[cl(lv + 6, 0, 12)]; c.fillRect(x0, ty, w, th); c.fillStyle = T[cl(lv + 3, 0, 12)]; if (!cleft) c.fillRect(x0, ty, cap, th); if (!cr) c.fillRect(x1 - cap, ty, cap, th);
      if (xb > xa) { c.fillStyle = T[cl(lv + 8, 0, 12)]; c.fillRect(xa, ty + Math.round(th * 0.14), xb - xa, Math.max(1, Math.round(th * 0.3))); const sh = Math.max(1, Math.round(th * 0.22)); c.fillStyle = T[cl(lv + 4, 0, 12)]; c.fillRect(xa, ty + th - sh, xb - xa, sh); }
    }
  }
  function row(j) { for (let i = 0; i < N; i++) cell(sg, i, j, 0, 0, false); }
  /* below the last pick: the table, and the warp ends that hang out of the cloth */
  function loose() {
    const y0 = Math.round(ry[Nw] * R), hh = strip.height - y0, q2 = Math.max(5, Math.round(py * R * 3.1)), A = M[YA], Bc = M[YC], r2 = rnd32(77);
    for (let yy = 0, r = 0; yy < hh; yy += q2, r++) for (let xx = 0, cI = 0; xx < strip.width; xx += q2, cI++) { const a = (cI + r) & 1, t = Math.round((r2() - 0.5) * 1.6); sg.fillStyle = (a ? A : Bc)[6 + t]; sg.fillRect(xx, y0 + yy, q2, q2); const hi = Math.max(2, Math.round(q2 * 0.3)); sg.fillStyle = (a ? A : Bc)[8 + t]; if (a) sg.fillRect(xx + Math.round(q2 * 0.2), y0 + yy, hi, q2); else sg.fillRect(xx, y0 + yy + Math.round(q2 * 0.2), q2, hi); sg.fillStyle = (a ? A : Bc)[3]; if (a) sg.fillRect(xx + q2 - hi, y0 + yy, hi, q2); else sg.fillRect(xx, y0 + yy + q2 - hi, q2, hi); }
    const maxL = hh * (0.12 + 0.82 * (o.fringe / 100)), r3 = rnd32(5); let i = 2; sg.lineCap = 'round'; sg.lineJoin = 'round';
    while (i < N - 2) { const gs = 4 + Math.floor(r3() * 4), sway = (r3() - 0.5) * 2, glen = 0.6 + 0.4 * r3(), i0 = i, ie = Math.min(N - 2, i0 + gs), gc = ((cx[i0] + cx[ie]) / 2) * R, kx = gc, ky = y0 + Math.max(2, py * R * 1.6);
      for (; i < ie; i++) { const x = ((cx[i] + cx[i + 1]) / 2) * R, len = maxL * glen * (0.86 + 0.14 * r3()), th = Math.max(1.4, (cx[i + 1] - cx[i]) * R * 0.5), T = M[wy[i]], segs = 9, pts = [], ph = r3() * 6, tw = (x - gc) / (cx[ie] - cx[i0] + 1) / R;
        for (let s2 = 0; s2 <= segs; s2++) { const t = s2 / segs, spread = 1 - Math.min(1, t * 2.4) * 0.8 + t * 0.35; pts.push([gc + (x - gc) * spread + sway * t * t * hh * 0.1 + Math.sin(t * 7 + ph) * th * 0.7 * t, y0 + len * t]); }
        for (const [w2, col] of [[th * 1.25, T[2]], [th * 0.6, T[9]]]) { sg.strokeStyle = col; sg.lineWidth = w2; sg.beginPath(); pts.forEach(([a, b2], s2) => (s2 ? sg.lineTo(a, b2) : sg.moveTo(a, b2))); sg.stroke(); } }
      const kw = (cx[ie] - cx[i0]) * R * 0.62, kh = py * R * 2.3; sg.fillStyle = M[wy[i0]][4]; sg.beginPath(); sg.roundRect(kx - kw / 2, ky - kh / 2, kw, kh, kh * 0.45); sg.fill(); sg.fillStyle = M[wy[i0]][8]; sg.fillRect(kx - kw * 0.32, ky - kh * 0.32, kw * 0.5, Math.max(1, kh * 0.18)); }
  }
  /* the view: the cloth as drawn, with the chosen courses standing out of it */
  function paint() {
    if (!W) return; const dv = Math.round(panX * R), tw = Math.round(gt * px * R);
    if (nVis === 7 || dv === 0 && pk === 0) g.drawImage(strip, 0, 0, strip.width, strip.height, 0, 0, cv.width, cv.height); else { const vw = cv.width - tw; g.drawImage(strip, 0, 0, tw, strip.height, 0, 0, tw, cv.height); g.drawImage(strip, tw + dv, 0, vw, strip.height, tw, 0, vw, cv.height); }
    const cw = cc * px; for (const c of courses) if (c.a > 0.004 && (nVis === 7 || (c.day + 1) * cw > panX - cw && c.day * cw < panX + (nVis + 1) * cw)) lift(c, nVis === 7 ? 0 : dv);
  }
  function lift(c, dv) {
    const b = c.b, a = c.a, s = a * py * R * 2.3, n = b.j1 - b.j0; if (s < 0.5) return; const pit = new Path2D();
    for (let k = 0; k < n; k++) { const j = b.j0 + k, st = cl(a * 1.4 - c.dl[k] * 0.4, 0, 1), yy = ry[j] * R, hh = (ry[j + 1] - ry[j]) * R, xa = cx[b.il[k]] * R - dv, xb = cx[b.ir[k]] * R - dv; pit.rect(xa, yy, xb - xa, hh); pit.rect(xa + s * 0.55 * st, yy + s * 0.8 * st, xb - xa, hh); }
    g.fillStyle = 'rgba(0,0,0,' + (0.5 * Math.min(1, a * 1.6)).toFixed(3) + ')'; g.fill(pit);
    for (let k = 0; k < n; k++) { const j = b.j0 + k, st = cl(a * 1.4 - c.dl[k] * 0.4, 0, 1), ox = -s * 0.55 * st - dv + (c.dl[k] - 0.5) * s * 0.3, oy = -s * 0.8 * st; for (let i = b.il[k]; i < b.ir[k]; i++) cell(g, i, j, ox, oy, st > 0.5); }
  }
  /* the words on the page, laid over the cloth: one button for every course, the hours beside */
  function dom() {
    daysEl.replaceChildren(); hoursEl.replaceChildren(); const list = []; courses.forEach((c, n) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-woven-rows__c'; b.dataset.n = n; b.setAttribute('aria-label', c.name + ', ' + LONG[c.day] + ', ' + fmt(c.s) + ' to ' + fmt(c.e) + ', ' + c.room); b.tabIndex = n === rov ? 0 : -1;
      const x = cx[c.b.i0], y = ry[c.b.j0]; Object.assign(b.style, { left: x.toFixed(1) + 'px', top: y.toFixed(1) + 'px', width: (cx[c.b.i1] - x).toFixed(1) + 'px', height: (ry[c.b.j1] - y).toFixed(1) + 'px' });
      if (c.tag) { const s = document.createElement('span'); s.textContent = c.tag; s.setAttribute('aria-hidden', 'true'); s.style.fontSize = c.tagFs.toFixed(1) + 'px'; s.style.left = (px * 1.2).toFixed(1) + 'px'; s.style.top = ((ry[c.b.j0 + 1] - ry[c.b.j0]) * 0.55).toFixed(1) + 'px'; b.append(s); c.tagEl = s; } else c.tagEl = null;
      const f = Yc[PAIR[c.yarn][0]]; b.style.setProperty('--tag', lum(f) > 0.16 ? tagInk : '#fff'); c.btn = b; list.push(b); }); daysEl.append(...list);
    for (let h = 0; h < HN; h++) { const s = document.createElement('span'); s.textContent = String(H0 + h); const y = ry[gridTop + Math.round(h * hc) + 2]; Object.assign(s.style, { left: (cx[2] + px * 0.5).toFixed(1) + 'px', width: (cx[gt - 1] - cx[2] - px).toFixed(1) + 'px', top: y.toFixed(1) + 'px', fontSize: fsH.toFixed(1) + 'px', height: (hc * py - py * 2).toFixed(1) + 'px' }); hoursEl.append(s); }
    for (const c of courses) c.ta = c.a = 0; moveDays();
  }
  const moveDays = () => { daysEl.style.transform = 'translate3d(' + (-panX).toFixed(1) + 'px,0,0)'; };
  /* frames, only while something moves */
  function tick(now) {
    beat = 0; const dt = Math.min(0.05, Math.max(0, now - last) / 1000 || 0.016); last = now; let busy = false;
    for (const c of courses) { const on = c.id === hov || c.id === foc || c.id === sel ? 1 : 0; if (on !== c.ta) c.ta = on; const d = c.ta - c.a; if (Math.abs(d) > 0.004) { c.a += d * (1 - Math.exp(-dt * (d > 0 ? 13 : 9))); busy = true; } else if (d !== 0) c.a = c.ta; }
    for (const c of courses) if (c.tagEl) { const sc = c.a * py * 2.3; c.tagEl.style.transform = sc > 0.05 ? 'translate(' + (-sc * 0.55).toFixed(2) + 'px,' + (-sc * 0.8).toFixed(2) + 'px)' : ''; }
    if (!drag) { const d = panT - panX; if (Math.abs(d) > 0.3) { panX += d * (1 - Math.exp(-dt * 14)); busy = true; moveDays(); } else if (d !== 0) { panX = panT; moveDays(); settle(); } }
    const t0 = performance.now(); while (rowNext < Nw && performance.now() - t0 < 6) row(rowNext++); if (rowNext < Nw) busy = true; else if (!fringeDone && built) { loose(); fringeDone = true; busy = true; }
    if (rowNext >= Nw && bandNext < bandEnd) { let n = 0; while (bandNext < bandEnd && (performance.now() - t0 < 7 || n < 1)) { row(bandNext++); n++; } if (bandNext < bandEnd) busy = true; }
    paint(); if (busy || drag) wake();
  }
  const wake = () => { if (!beat && near && !gone && W) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  function settle() { const dv = nVis < 7 ? Math.round(panT / (cc * px)) : 0; if (dv !== bandDay) retext(true); }
  function all() { if (!W) return; if (still.matches) { let j = 0; while (j < Nw) row(j++); loose(); fringeDone = true; rowNext = Nw; bandNext = bandEnd; paint(); } else { rowNext = 0; fringeDone = false; bandNext = bandEnd = 0; wake(); } }
  function rebuild() {
    if (!W) return; build(); R = Math.max(1, Math.min(2, devicePixelRatio || 1)); R = Math.max(1, Math.min(R, Math.sqrt(1.3e7 / (cx[N] * H))));
    const sw = Math.round(cx[N] * R), shh = Math.round(H * R); if (strip.width !== sw || strip.height !== shh) { strip.width = sw; strip.height = shh; sg.fillStyle = M[YA][6]; sg.fillRect(0, 0, sw, shh); } if (cv.width !== Math.round(W * R) || cv.height !== Math.round(H * R)) { cv.width = Math.round(W * R); cv.height = Math.round(H * R); }
    const colw = cc * px; panDay = cl(Math.round(panT / colw), 0, 7 - nVis); panT = panDay * colw; panX = panT; moveDays(); shown = -2; built = true; retextNow(); all();
  }
  function retextNow() { const keep = still.matches; content(); shown = -2; bandDay = -1; retext(true); if (!keep) { bandNext = bandEnd = 0; } }
  /* pointer, finger and keys */
  const courseOf = (e) => { const b = e.target.closest && e.target.closest('.mt-woven-rows__c'); return b ? +b.dataset.n : -1; };
  const on = (el, k, f, opt) => el.addEventListener(k, f, { signal: stop.signal, ...opt });
  const see = (d) => { if (nVis >= 7) return; const colw = cc * px, want = cl(d < panDay ? d : d >= panDay + nVis ? d - nVis + 1 : panDay, 0, 7 - nVis); if (want !== panDay || Math.abs(panT - want * colw) > 1) { panDay = want; panT = want * colw; wake(); } };
  const book = (i) => { const c = courses[i]; sel = i; c.a = Math.min(c.a, 0.3); retext(false); wake(); root.dispatchEvent(new CustomEvent('mt-book', { bubbles: true, detail: { course: c.name, day: LONG[c.day], start: fmt(c.s), end: fmt(c.e), room: c.room } })); };
  on(daysEl, 'pointerover', (e) => { if (drag && drag.on) return; const i = courseOf(e); if (i !== hov) { hov = i; retext(false); wake(); } });
  on(daysEl, 'pointerout', (e) => { if (!e.relatedTarget || !daysEl.contains(e.relatedTarget) || courseOf({ target: e.relatedTarget }) < 0) { if (hov >= 0) { hov = -1; retext(false); wake(); } } });
  on(daysEl, 'click', (e) => { if (dragged) { dragged = false; e.preventDefault(); e.stopPropagation(); return; } const i = courseOf(e); if (i >= 0) book(i); }, { capture: true });
  on(daysEl, 'focusin', (e) => { const i = courseOf(e); if (i < 0) return; foc = i; btnRove(i); see(courses[i].day); retext(false); wake(); });
  on(daysEl, 'focusout', (e) => { foc = -1; retext(false); wake(); });
  const btnRove = (i) => { rov = i; courses.forEach((c, n) => { if (c.btn) c.btn.tabIndex = n === i ? 0 : -1; }); };
  on(daysEl, 'keydown', (e) => {
    const i = courseOf(e); if (i < 0) return; const c = courses[i]; let to = -1; const sameDay = courses.filter((x) => x.day === c.day);
    if (e.key === 'ArrowDown') to = (sameDay[sameDay.indexOf(c) + 1] || c).id; else if (e.key === 'ArrowUp') to = (sameDay[sameDay.indexOf(c) - 1] || c).id;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const d = cl(c.day + (e.key === 'ArrowRight' ? 1 : -1), 0, 6), pool = courses.filter((x) => x.day === d); to = pool.reduce((m, x) => (Math.abs(x.s - c.s) < Math.abs(m.s - c.s) ? x : m), pool[0]).id; }
    else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = courses.length - 1; else if (e.key === 'Escape') { sel = -1; retext(false); wake(); return; } else return;
    e.preventDefault(); see(courses[to].day); btnRove(to); courses[to].btn.focus({ preventScroll: true });
  });
  on(root, 'pointerdown', (e) => { if (nVis >= 7 || e.button) return; drag = { x: e.clientX, y: e.clientY, p: panX, on: false, t: e.timeStamp, v: 0, lx: e.clientX, lt: e.timeStamp }; dragged = false; });
  on(root, 'pointermove', (e) => { if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (!drag.on) { if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) { drag.on = true; dragged = true; try { root.setPointerCapture(e.pointerId); } catch (_) {} if (hov >= 0) { hov = -1; retext(false); } } else return; }
    const max = (7 - nVis) * cc * px; let v = drag.p - dx; if (v < 0) v *= 0.3; if (v > max) v = max + (v - max) * 0.3; const dt = e.timeStamp - drag.lt; if (dt > 0) drag.v = (e.clientX - drag.lx) / dt; drag.lx = e.clientX; drag.lt = e.timeStamp; panX = v; moveDays(); wake(); });
  const drop = () => { if (!drag) return; const was = drag; drag = null; if (!was.on) return; const colw = cc * px; panDay = cl(Math.round((panX - was.v * 180) / colw), 0, 7 - nVis); panT = panDay * colw; if (still.matches) { panX = panT; moveDays(); settle(); paint(); } else wake(); };
  on(root, 'pointerup', drop); on(root, 'pointercancel', drop);
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h) return; if (w === W && h === H && built) return; W = w; H = h; rebuild(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (built) refresh(); });
  const sig = () => [getComputedStyle(root).getPropertyValue('--ground'), o.weave, o.thread, o.uneven, o.fringe, o.wefts, W, H].join('|');
  function refresh() { const s = sig(); if (s !== sigLast) { sigLast = s; rebuild(); } }
  titleEl.textContent = o.title;
  Promise.all([document.fonts.load('24px "Jacquard 24"', 'judo 17:00 mon'), document.fonts.load('15px "Jacquard 24"', 'judo')]).then(() => { if (gone) return; size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); });
  return {
    update(v) { const was = o.title; o = { ...o, ...v }; titleEl.textContent = o.title; if (!built) return; const s = sig(); if (s !== sigLast) { sigLast = s; rebuild(); } else if (o.title !== was) { retext(true); } },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); look.disconnect(); daysEl.replaceChildren(); hoursEl.replaceChildren(); strip.width = 0; cv.width = 0; },
  };
}
