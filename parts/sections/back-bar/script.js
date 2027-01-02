export function mount(root, options = {}) {
  const DEF = 'Elderflower, 4.50; Bitter orange, 3.80; Cold tea, 3.20; Plum vinegar, 9.00; Soda water, 2.20; Gooseberry, 4.00; Rhubarb, 4.20; Ginger beer, 3.50';
  let o = { items: DEF, currency: '€', glass: 'Mixed', ...options };
  const q = (k) => root.querySelector('.mt-back-bar__' + k), cv = root.querySelector('canvas'), ctx = cv.getContext('2d'), slotsEl = q('slots'), bay = q('bay'), elTag = q('tag'), elSum = q('sum'), elCnt = q('cnt'), elNum = q('num'), elList = q('list'), say = q('say');
  const still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), PI = Math.PI;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hs = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
  const c1 = document.createElement('canvas'); c1.width = c1.height = 1; const g1 = c1.getContext('2d', { willReadFrequently: true });
  const pr = document.createElement('i'); pr.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;width:0;height:0'; root.append(pr);
  const rgbOf = (s) => { g1.clearRect(0, 0, 1, 1); g1.fillStyle = '#000'; g1.fillStyle = s; g1.fillRect(0, 0, 1, 1); const d = g1.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255]; }, probe = (v) => { pr.style.color = v; return getComputedStyle(pr).color; };
  const rgba = (c, a, k = 1) => 'rgba(' + Math.round(clamp(c[0] * k, 0, 1) * 255) + ',' + Math.round(clamp(c[1] * k, 0, 1) * 255) + ',' + Math.round(clamp(c[2] * k, 0, 1) * 255) + ',' + a + ')', lift = (c, t) => [c[0] + (1 - c[0]) * t, c[1] + (1 - c[1]) * t, c[2] + (1 - c[2]) * t];
  /* Absorption per centimetre (red, green, blue): what Beer-Lambert takes out of the light on its way through glass and through the drink. */
  const GLASS = { clear: [.06, .022, .05], amber: [.22, 1.15, 4.6], green: [1.95, .50, 1.55], cobalt: [3.0, 1.45, .14], plum: [1.3, 5.2, 2.5] };
  const LIQ = { elder: [.012, .016, .075], orange: [.02, .16, .62], tea: [.05, .14, .42], vinegar: [.2, .9, .7], soda: [.004, .004, .004], goose: [.04, .018, .2], rhubarb: [.012, .24, .18], ginger: [.03, .1, .38] };
  const P_ = Math.PI;
  /* Eight outlines, in centimetres from the foot (y) and radius (r). Every one is different: slim long neck, squat swing top, beer shape, square shouldered cruet, onion with a glass stopper, wine bottle, conical flask, stubby. */
  const CAT = [
    { glass: 'clear', liq: 'elder', wall: .3, base: 1.1, level: 17.6, vol: '50 cl', pts: [[0, 2.35], [.4, 2.85], [1, 3], [2, 3.05], [15, 3.05], [17, 3], [19.2, 2.7], [21.2, 2], [22.6, 1.5], [23.6, 1.32], [27, 1.28], [28.3, 1.5]], cap: { y0: 28.2, kind: 'metal', col: [.66, .52, .2], pts: [[28.2, 1.82], [28.4, 1.88], [29.9, 1.88], [30.2, 1.72]] }, labels: [{ y0: 5.2, y1: 13.6, A: P_, ao: 0, backA: P_, style: 0 }] },
    { glass: 'clear', liq: 'orange', wall: .34, base: 1.4, level: 12.6, vol: '33 cl', pts: [[0, 3.1], [.5, 3.9], [1.5, 4.35], [4, 4.6], [8, 4.55], [11, 4.1], [13.4, 3.2], [15.2, 2.3], [16.6, 1.95], [17.8, 1.9], [18.6, 2.15], [19.2, 2.2]], cap: { y0: 19, kind: 'porcelain', col: [.93, .91, .85], pts: [[19, 1.7], [19.6, 1.95], [20.4, 2], [21.2, 1.85], [21.9, 1.25]] }, deco: 'bail', labels: [{ y0: 2.6, y1: 10.4, A: .95, ao: .08, backA: .7, style: 1 }] },
    { glass: 'amber', liq: 'tea', wall: .3, base: 1.3, level: 13.4, vol: '33 cl', seam: .58, pts: [[0, 2.7], [.5, 3.15], [1.2, 3.3], [12, 3.3], [13.5, 3.2], [15.5, 2.7], [17.2, 2], [18.5, 1.55], [19.8, 1.4], [22.6, 1.36], [23.3, 1.5], [23.9, 1.7]], cap: { y0: 23.6, kind: 'metal', col: [.52, .52, .5], pts: [[23.6, 1.95], [24, 2], [25.2, 2], [25.4, 1.85]] }, labels: [{ y0: 2.6, y1: 11.5, A: .62, ao: -.05, backA: 0, style: 2, tilt: .045 }, { y0: 16.6, y1: 18.3, A: P_, ao: 0, backA: P_, style: 3 }] },
    { glass: 'plum', liq: 'vinegar', wall: .34, base: 1.5, level: 13.4, vol: '25 cl', pts: [[0, 3.1], [.4, 3.45], [1, 3.55], [13.5, 3.55], [14.3, 3.4], [14.9, 2.6], [15.4, 1.6], [15.9, 1.35], [16.4, 1.3], [20.5, 1.28], [21.5, 1.45], [22.2, 1.6]], cap: { y0: 21.7, kind: 'cork', col: [.55, .4, .22], pts: [[21.7, 1.16], [22, 1.22], [24.6, 1.34], [25.2, 1.34]] }, labels: [{ y0: 4, y1: 11.5, A: 1, ao: 0, backA: .6, style: 4 }] },
    { glass: 'cobalt', liq: 'soda', wall: .32, base: 1.3, level: 10.6, vol: '75 cl', pts: [[0, 3], [.6, 3.8], [2, 4.25], [5, 4.4], [8, 4.1], [11, 3.2], [13.4, 2.2], [15.2, 1.6], [17, 1.35], [21, 1.25], [22.5, 1.32], [23.5, 1.5]], cap: { y0: 23.6, kind: 'glass', pts: [[23.6, 1.1], [24.2, 1.5], [25.6, 2], [26.6, 1.8], [27.2, 1.1]] }, labels: [{ y0: 4, y1: 7.8, A: P_, ao: 0, backA: P_, style: 5 }] },
    { glass: 'green', liq: 'goose', wall: .36, base: 1.9, level: 19.2, vol: '75 cl', seam: -.6, pts: [[0, 3], [.5, 3.55], [1.2, 3.7], [2, 3.72], [17.5, 3.72], [18.8, 3.6], [20.5, 3], [22.2, 2.1], [23.8, 1.55], [25.2, 1.5], [26.5, 1.5], [27, 1.62], [27.6, 1.7]], cap: { y0: 26.2, kind: 'foil', col: [.1, .13, .11], pts: [[26.2, 1.6], [26.6, 1.72], [29.8, 1.72], [30.5, 1.6]] }, labels: [{ y0: 5, y1: 13.5, A: .72, ao: .04, backA: .55, style: 6, tilt: -.03 }] },
    { glass: 'clear', liq: 'rhubarb', wall: .32, base: 1.2, level: 9.6, vol: '50 cl', pts: [[0, 4.6], [.5, 5.1], [1.2, 5.25], [2, 5.1], [5, 4.3], [9, 3.1], [12, 2], [14, 1.5], [16, 1.35], [19, 1.3], [20, 1.42], [20.6, 1.65]], cap: { y0: 20.2, kind: 'cork', col: [.6, .44, .26], pts: [[20.2, 1.1], [20.6, 1.3], [23, 1.42], [23.6, 1.4]] }, labels: [{ y0: 2.4, y1: 7.2, A: .8, ao: 0, backA: .5, style: 7 }] },
    { glass: 'amber', liq: 'ginger', wall: .34, base: 1.5, level: 11.4, vol: '33 cl', pts: [[0, 3.2], [.5, 3.6], [1, 3.7], [10.5, 3.7], [11.6, 3.5], [13, 2.8], [14.4, 2.3], [15.4, 2.15], [16.6, 2.1], [17.2, 2.3], [17.7, 2.4]], cap: { y0: 17.1, kind: 'metal', col: [.74, .74, .76], pts: [[17.1, 2.5], [17.4, 2.6], [19.3, 2.6], [19.6, 2.5]] }, labels: [{ y0: 2.6, y1: 9.4, A: P_, ao: 0, backA: P_, style: 8 }] },
  ];
  const PAPER = ['#efe6d1', '#f2e9d4', '#eadfc6', '#f3ecdc', '#ece2cb', '#f0e8d6', '#e9e0cb', '#f1e7cf'];
  const hermite = (pts) => { const n = pts.length, m = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], c = pts[Math.min(n - 1, i + 1)]; return c[0] === a[0] ? 0 : (c[1] - a[1]) / (c[0] - a[0]); }); return (y) => { if (y <= pts[0][0]) return pts[0][1]; if (y >= pts[n - 1][0]) return pts[n - 1][1]; let i = 0; while (pts[i + 1][0] < y) i++; const p0 = pts[i], p1 = pts[i + 1], dy = p1[0] - p0[0], t = (y - p0[0]) / dy, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * p0[1] + (t3 - 2 * t2 + t) * dy * m[i] + (-2 * t3 + 3 * t2) * p1[1] + (t3 - t2) * dy * m[i + 1]; }; };
  const lin = (pts, y) => { const n = pts.length; if (y <= pts[0][0]) return pts[0][1]; if (y >= pts[n - 1][0]) return pts[n - 1][1]; let i = 0; while (pts[i + 1][0] < y) i++; const t = (y - pts[i][0]) / (pts[i + 1][0] - pts[i][0]); return pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t; };
  const parse = (s) => { const out = []; for (const part of String(s).split(';')) { const t = part.trim(); if (!t) continue; const k = t.lastIndexOf(','), nm0 = (k < 0 ? t : t.slice(0, k)).trim(), name = nm0.length > 40 ? nm0.slice(0, 39) + '…' : nm0, m = (k < 0 ? '' : t.slice(k + 1)).match(/[0-9]+(?:[.,][0-9]+)?/); if (name) out.push({ name, price: m ? parseFloat(m[0].replace(',', '.')) : 0, has: !!m }); if (out.length === 8) break; } return out.length ? out : parse(DEF); };
  const money = (v) => (Math.round(v * 100) / 100).toFixed(2), cur = () => String(o.currency || '').trim().slice(0, 3), priceText = (it) => (it.has ? money(it.price) + (cur() ? ' ' + cur() : '') : '');

  let hot = -1, W = 0, H = 0, R = 1, Rs = 1, B = [], Ly = null, P = null, sig = '', beat = 0, last = 0, near = true, gone = false, over = -1, focus = -1, job = null, wait = 0, budgetEnd = 0, bgc = null, fgc = null;
  let tX, tY, cX, cY, PG, xe, ye, nx = 0, ny = 0, ncx = 0;
  const wr = [0, 0, 0], ink = '#15110d';

  /* ---------- colours of the page ---------- */
  const palette = () => { const wall = rgbOf(probe('var(--wall)')), shelf = rgbOf(probe('var(--shelf)')), red = rgbOf(probe('var(--red)')); return { wall, shelf, red, wInk: probe('var(--ink)'), sInk: probe('var(--shelf-ink)'), redCss: rgba(red, 1) }; };

  /* ---------- the back wall: milk glass in panes with steel bars; what every bottle looks at ---------- */
  const buildWall = () => {
    const u = clamp(Math.min(W, H * 1.6) / 1200, .7, 1.5), tall = Ly.tall, vb = [], hb = [], bs = clamp(Math.min(W, H * 1.7) / 9.4, 54, 190), mw = Math.max(3, 5.2 * u), xm = tall ? W : Ly.aw, ym = tall ? Ly.ah : H;
    for (let k = 1; k * bs < xm - bs * .5; k++) vb.push([k * bs + (hs(k, 1) - .5) * 2.4, mw]); if (!tall) vb.push([Ly.aw, 15 * u]);
    for (let k = 1; k * bs < ym - bs * .5; k++) hb.push([k * bs + (hs(k, 2) - .5) * 2.4, mw]); if (tall) hb.push([Ly.ah, 15 * u]);
    Ly.bs = bs;
    Ly.vb = vb; Ly.hb = hb; Ly.u = u; nx = Math.ceil(W * Rs) + 3; ny = Math.ceil(H * Rs) + 3; ncx = vb.length + 1; const ncy = hb.length + 1;
    const mk = (n, bars, cells) => { const t = new Float32Array(n), c = new Uint8Array(n); for (let i = 0; i < n; i++) { const x = (i + .5) / Rs; let m = 0, k = 0; for (let b = 0; b < bars.length; b++) { const cv_ = clamp((bars[b][1] / 2 - Math.abs(x - bars[b][0])) * Rs + .5, 0, 1); if (cv_ > m) m = cv_; if (x > bars[b][0]) k = b + 1; } t[i] = 1 - m; c[i] = k; } return [t, c]; };
    [tX, cX] = mk(nx, vb); [tY, cY] = mk(ny, hb); PG = new Float32Array(ncx * ncy * 3); xe = Float32Array.from([0, ...vb.map((v) => v[0]), W + 8]); ye = Float32Array.from([0, ...hb.map((v) => v[0]), H + 8]);
    for (let cy = 0; cy < ncy; cy++) for (let cx = 0; cx < ncx; cx++) { const k = (cy * ncx + cx) * 3, g = 1 - .07 * Math.pow(hs(cx + 3, cy + 7), 1.6); if ((cx === 1 && cy === 1) || (cx === 6 && cy === 0)) { PG[k] = 1; PG[k + 1] = .80; PG[k + 2] = .36; } else if ((cx === 4 && cy === 2) || (cx === 2 && cy === 4)) { PG[k] = .62; PG[k + 1] = .88; PG[k + 2] = .76; } else { PG[k] = g; PG[k + 1] = g * (1 - .02 * hs(cx, cy)); PG[k + 2] = g * (1 - .05 * hs(cy, cx)); } }
  };
  const foAt = (X, Y) => { const a = X / W - .5, b = Y / H - .42, f = 1.07 - .22 * (a * a * 3.0 + b * b * 2.4); return f < .70 ? .70 : f > 1 ? 1 : f; };
  const wallAt = (X, Y) => {
    let fx = X * Rs, fy = Y * Rs; if (fx < 0) fx = 0; else if (fx > nx - 2) fx = nx - 2; if (fy < 0) fy = 0; else if (fy > ny - 2) fy = ny - 2;
    const ix = fx | 0, iy = fy | 0, ax = fx - ix, ay = fy - iy, bx = tX[ix] + (tX[ix + 1] - tX[ix]) * ax, by = tY[iy] + (tY[iy + 1] - tY[iy]) * ay, k = (cY[iy] * ncx + cX[ix]) * 3, m = bx * by, c0 = cX[ix], c1 = cY[iy], xa = xe[c0], xb = xe[c0 + 1], ya = ye[c1], yb = ye[c1 + 1]; let pil = 1; if (xb - xa < Ly.bs * 1.6 && yb - ya < Ly.bs * 1.6) { const uu = (X - (xa + xb) / 2) / ((xb - xa) / 2), vv = (Y - (ya + yb) / 2) / ((yb - ya) / 2); pil = 1 - .12 * (uu * uu + vv * vv) / 2; } const f = foAt(X, Y) * m * pil;
    wr[0] = P.wall[0] * PG[k] * f + .16 * (1 - m); wr[1] = P.wall[1] * PG[k + 1] * f + .13 * (1 - m); wr[2] = P.wall[2] * PG[k + 2] * f + .1 * (1 - m);
  };

  /* ---------- the labels: printed flat, then wrapped round the curve in the renderer ---------- */
  const two = (s) => { const u = s.toUpperCase(); if (u.indexOf(' ') < 0) return [u]; let best = 0, bd = 1e9; for (let k = 0; k < u.length; k++) if (u[k] === ' ' && Math.abs(k - u.length / 2) < bd) { bd = Math.abs(k - u.length / 2); best = k; } return [u.slice(0, best), u.slice(best + 1)]; };
  const printLabel = (b, lb, w, h, k) => {
    const cvx = document.createElement('canvas'); cvx.width = w; cvx.height = h; const g = cvx.getContext('2d', { willReadFrequently: true }), red = P.redCss, F = '"Texturina", serif', name = b.name, nm = two(name), paper = PAPER[(b.i * 3 + lb.style) % PAPER.length];
    g.fillStyle = paper; g.fillRect(0, 0, w, h); g.textBaseline = 'alphabetic';
    const fit = (t, mw, mh, wt) => { g.font = wt + ' 100px ' + F; return Math.min(mw / (g.measureText(t).width || 1) * 100, mh); };
    const txt = (t, cx, cy, mw, mh, col, wt = 800, al = 'center') => { const f = fit(t, mw, mh, wt); g.font = wt + ' ' + f + 'px ' + F; g.textAlign = al; g.fillStyle = col; g.fillText(t, cx, cy + f * .35); return f; };
    const rx = 1.7, ry = -1.2, v = b.cat.vol;
    switch (lb.style) {
      case 0: g.fillStyle = red; g.fillRect(w * .34 + rx, h * .66 + ry, w * .32, k * .5); g.fillStyle = ink; g.fillRect(0, h * .09, w, k * .3); g.fillRect(0, h * .89, w, k * .3); txt(nm.join(' '), w / 2, h * .42, w * .32, h * .4, ink); txt(v, w / 2, h * .8, w * .16, k * .8, ink, 700); break;
      case 1: g.fillStyle = red; g.beginPath(); g.arc(w * .53 + rx * 1.4, h * .36 + ry, Math.min(w, h) * .29, 0, 7); g.fill(); g.strokeStyle = paper; g.lineWidth = k * .13; g.beginPath(); g.arc(w * .53 + rx * 1.4, h * .36 + ry, Math.min(w, h) * .23, 0, 7); g.stroke(); nm.forEach((t, n) => txt(t, w / 2, h * (nm.length > 1 ? .72 + n * .14 : .8), w * .8, h * .12, ink)); txt(v, w * .16, h * .07, w * .26, k * .7, ink, 700, 'center'); break;
      case 2: { g.fillStyle = red; g.fillRect(0 + rx, h * .5 + ry, w, h * .085); g.fillStyle = ink; g.fillRect(0, h * .66, w, k * .12); nm.forEach((t, n) => txt(t, w / 2, h * (.14 + n * .17), w * .88, h * .22, ink)); txt(v, w / 2, h * .85, w * .5, k * .7, ink, 700); break; }
      case 3: g.fillStyle = red; g.fillRect(0, h * .3 + ry, w, h * .4); g.fillStyle = ink; g.fillRect(0, h * .12, w, k * .07); g.fillRect(0, h * .84, w, k * .07); break;
      case 4: g.strokeStyle = ink; g.lineWidth = k * .16; g.strokeRect(k * .35, k * .35, w - k * .7 + 1.5, h - k * .7 - 1); g.lineWidth = k * .06; g.strokeRect(k * .62, k * .62, w - k * 1.24, h - k * 1.24); nm.forEach((t, n) => txt(t, w / 2, h * (nm.length > 1 ? .33 + n * .2 : .42), w * .66, h * .17, ink)); g.fillStyle = red; g.fillRect(w * .36 + rx, h * .66 + ry, w * .28, k * .3); txt(v, w / 2, h * .8, w * .3, k * .7, ink, 700); break;
      case 5: g.fillStyle = red; g.fillRect(0 + rx, h * .12 + ry, w, k * .2); g.fillRect(0 + rx, h * .8 + ry, w, k * .2); txt(nm.join(' '), w / 2, h * .5, w * .33, h * .46, ink); break;
      case 6: g.fillStyle = ink; g.fillRect(k * .35, k * .35, w - k * .7, h * .66); g.save(); g.translate(w / 2, k * .35 + h * .33); g.rotate(-PI / 2); txt(nm.join(' '), 0, 0, h * .6, w * .44, paper); g.restore(); g.fillStyle = red; g.fillRect(k * .35 + rx, h * .78 + ry, w - k * .7, k * .22); txt(v, w / 2, h * .9, w * .4, k * .7, ink, 700); break;
      case 7: txt(nm.join(' '), w / 2, h * .2, w * .84, h * .2, ink); g.fillStyle = red; g.fillRect(w * .09 + rx, h * .4 + ry, w * .82, h * .42); txt(v, w / 2, h * .61, w * .5, h * .2, paper); g.fillStyle = ink; g.fillRect(w * .09, h * .88, w * .82, k * .1); break;
      default: g.fillStyle = red; g.fillRect(0, h * .78 + ry, w, h * .22); nm.forEach((t, n) => txt(t, w / 2, h * (nm.length > 1 ? .26 + n * .24 : .36), w * .34, h * .3, ink)); txt(v, w / 2, h * .92, w * .1, k * .7, paper, 700);
    }
    return { w, h, data: g.getImageData(0, 0, w, h).data };
  };

  /* ---------- one bottle: a solid of revolution, rendered pixel by pixel ---------- */
  const WIN = [[-.9, -.66], [-.6, -.4]];
  const edge = (v, a, c, w) => { const s = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); }; return s((v - a) / w + .5) - s((v - c) / w + .5); };
  function* renderBottle(b) {
    const Sr = b.S * Rs, cat = b.cat, w = b.w, h = b.hh, hw = b.hw, br = b.baseRow, hCm = b.hCm, D = 13 * Sr;
    const ro = new Float32Array(h), ri = new Float32Array(h), sl = new Float32Array(h), va = new Float32Array(h), rk = new Uint8Array(h), rl = new Int8Array(h).fill(-1), dd = .5 / Sr;
    const wallT = (y) => cat.wall + Math.pow(Math.max(0, 1 - (y - cat.base) / 1), 2) * .55, rad = (y) => (cat.cap && y >= cat.cap.y0 ? lin(cat.cap.pts, y) : b.prof(y));
    for (let j = 0; j < h; j++) {
      const y = (br - j - .5) / Sr; if (y < -.5 / Sr || y > hCm + .5 / Sr) continue; const inCap = cat.cap && y >= cat.cap.y0, r = rad(y); ro[j] = r * Sr; sl[j] = (rad(y + dd) - rad(y - dd)) / (2 * dd); va[j] = clamp(y * Sr + .5, 0, 1) * clamp((hCm - y) * Sr + .5, 0, 1);
      rk[j] = inCap ? (cat.cap.kind === 'glass' ? 2 : 3) : y < cat.base ? 2 : 1; if (rk[j] === 1) ri[j] = Math.max(.1, r - wallT(y)) * Sr;
      cat.labels.forEach((lb, n) => { if (rl[j] < 0 && y >= lb.y0 && y <= lb.y1) rl[j] = n; });
    }
    const texs = cat.labels.map((lb) => { const ra = b.prof((lb.y0 + lb.y1) / 2); return printLabel(b, lb, Math.max(8, Math.round(2 * lb.A * ra * Sr)), Math.max(8, Math.round((lb.y1 - lb.y0) * Sr)), Sr); });
    const sg_ = GLASS[b.glass], sl_ = LIQ[cat.liq], airD = new Uint8ClampedArray(w * h * 4), liqD = new Uint8ClampedArray(w * h * 4), jL = br - cat.level * Sr, amp = Math.ceil(.62 * Sr) + 3, j0 = Math.max(0, Math.floor(jL - amp)), j1 = Math.min(h, Math.ceil(jL + amp)), wsh = .16 * (b.cx / W - .5);
    const passes = [[false, 0, j1, airD], [true, j0, h, liqD]];
    for (const [liq, ja, jb, dst] of passes) {
      for (let j = ja; j < jb; j++) {
        if (performance.now() > budgetEnd) yield; const kind = rk[j]; if (!kind) continue; const ror = ro[j], rir = ri[j], rr = sl[j], vv = va[j], y = (br - j - .5) / Sr, Yf = b.baseY + (j + .5 - br) / Rs, li = rl[j], lb = li >= 0 ? cat.labels[li] : null, tx = li >= 0 ? texs[li] : null, len2 = 1 + rr * rr;
        const i0 = Math.max(0, Math.floor(hw - ror - 1)), i1 = Math.min(w, Math.ceil(hw + ror + 1));
        for (let i = i0; i < i1; i++) {
          const xc = i + .5 - hw, ax = xc < 0 ? -xc : xc, sg = xc < 0 ? -1 : 1; let cov = ror - ax + .5; if (cov <= 0) continue; if (cov > 1) cov = 1; cov *= vv; if (cov <= 0) continue;
          const dxn = Math.min(.9999, ax / ror), a1 = Math.asin(dxn), ca = Math.sqrt(1 - dxn * dxn), Xf = b.cx + xc / Rs; let cr, cg, cb, spec = 0, k = 1;
          if (kind === 3) {
            const cl = cat.cap; let m = .3 + .32 * ca; if (cl.kind === 'cork') m *= .78 + .44 * hs(i, j); else if (cl.kind === 'metal') m *= .88 + .12 * Math.cos(a1 * sg * 15); cr = cl.col[0] * m; cg = cl.col[1] * m; cb = cl.col[2] * m; spec = cl.kind === 'cork' ? 0 : cl.kind === 'porcelain' ? .55 : 1;
            if (cl.kind === 'porcelain') { wallAt(Xf, Yf); cr += wr[0] * .14; cg += wr[1] * .14; cb += wr[2] * .12; }
          } else {
            let done = false;
            if (lb) { const a = sg * a1 - lb.ao; if (Math.abs(a) <= lb.A) { let u = lb.A > 3.1 ? (a + PI) / (2 * PI) : (a / lb.A + 1) / 2, vv2 = (lb.y1 - y) / (lb.y1 - lb.y0) + (lb.tilt || 0) * (a / lb.A); vv2 = clamp(vv2, 0, 1); const fx = clamp(u, 0, 1) * (tx.w - 1), fy = vv2 * (tx.h - 1), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(tx.w - 1, x0 + 1), y1 = Math.min(tx.h - 1, y0 + 1), ax2 = fx - x0, ay2 = fy - y0, d = tx.data, p00 = (y0 * tx.w + x0) * 4, p10 = (y0 * tx.w + x1) * 4, p01 = (y1 * tx.w + x0) * 4, p11 = (y1 * tx.w + x1) * 4; wallAt(Xf, Yf); const sh = .5 + .3 * ca, ed = Math.abs(a) > lb.A - .035 && lb.A < 3 ? .55 : 1;
                const mixc = (o_) => ((d[p00 + o_] * (1 - ax2) + d[p10 + o_] * ax2) * (1 - ay2) + (d[p01 + o_] * (1 - ax2) + d[p11 + o_] * ax2) * ay2) / 255; cr = mixc(0) * (sh + .1 * wr[0]) * ed; cg = mixc(1) * (sh + .1 * wr[1]) * ed; cb = mixc(2) * (sh + .1 * wr[2]) * ed; done = true; } }
            if (!done) {
              const liqHere = liq && kind === 1, dg = ax / 1.5, a2 = Math.asin(Math.min(.9999, dg / ror)); let Lg, Ll = 0, dev;
              if (kind === 2 || dg >= rir) { Lg = 2 * Math.sqrt(ror * ror - dg * dg); dev = 2 * (a1 - a2); }
              else { const nin = liqHere ? 1.33 : 1; if (ax > nin * rir) { Lg = 2 * Math.sqrt(ror * ror - dg * dg) * 1.5; dev = 2 * (a1 - a2) + .5; } else { const a3 = Math.asin(dg / rir), dn = ax / nin, a4 = Math.asin(Math.min(.9999, dn / rir)); Lg = 2 * (Math.sqrt(ror * ror - dg * dg) - Math.sqrt(rir * rir - dg * dg)); if (liqHere) Ll = 2 * Math.sqrt(rir * rir - dn * dn); dev = 2 * ((a1 - a2) + (a3 - a4)); } }
              dev = clamp(dev, -1.3, 1.3); const xw = (ax - D * Math.sin(dev)) / Math.cos(dev), eps = -(liqHere ? .66 : .12) * rr * ca * ca;
              wallAt(b.cx + sg * xw / Rs, Yf + (13 * b.S) * eps); const tg = Lg / Sr, tl = Ll / Sr, f1 = .04 + .96 * Math.pow(1 - ca, 5), fr = (1 - f1) * (1 - f1) * (!liqHere && kind === 1 && dg < rir ? Math.pow(1 - (.04 + .96 * Math.pow(1 - Math.sqrt(1 - dg * dg / (rir * rir)), 5)), 2) : 1); wr[0] *= fr; wr[1] *= fr; wr[2] *= fr;
              cr = wr[0] * Math.exp(-(sg_[0] * tg + (sl_ ? sl_[0] * tl : 0))); cg = wr[1] * Math.exp(-(sg_[1] * tg + (sl_ ? sl_[1] * tl : 0))); cb = wr[2] * Math.exp(-(sg_[2] * tg + (sl_ ? sl_[2] * tl : 0)));
              if (lb && lb.backA > 0 && Math.abs(sg * (a1 - dev) - 0) <= lb.backA) { cr *= .13 * .96; cg *= .13 * .9; cb *= .13 * .78; }
              if (cat.seam && kind === 1 && y < 14 && Math.abs(dxn * sg - cat.seam) < .012) k = .78;
              spec = 1;
            }
          }
          if (spec > 0) { const rx = 2 * sg * dxn * ca / len2 + wsh, ry = -2 * rr * ca / len2; const s = (edge(rx, WIN[0][0], WIN[0][1], .07) + .7 * edge(rx, WIN[1][0], WIN[1][1], .07)) * edge(ry, -.12, 1.3, .09) * (1 - edge(ry, .3, .37, .015)) * spec * .66; if (s > 0) { cr += (1 - cr) * s; cg += (1 - cg) * s; cb += (1 - cb) * s; } }
          const p = (j * w + i) * 4; dst[p] = clamp(cr * k, 0, 1) * 255; dst[p + 1] = clamp(cg * k, 0, 1) * 255; dst[p + 2] = clamp(cb * k, 0, 1) * 255; dst[p + 3] = cov * 255;
        }
      }
    }
    /* small faults of real glass: seeds (bubbles) in the thick foot */
    for (const dst of [airD, liqD]) for (let n = 0; n < 5; n++) { const y = (.25 + hs(b.i + n, 5) * (cat.base - .45)) * Sr, cx = hw + (hs(b.i, n + 9) - .5) * ro[Math.min(h - 1, Math.round(br - 1 * Sr))] * 1.1, cy = br - y, rr2 = .9 + hs(n, b.i) * .8; for (let yy = Math.floor(cy - 3); yy <= cy + 3; yy++) for (let xx = Math.floor(cx - 3); xx <= cx + 3; xx++) { const d = Math.hypot(xx + .5 - cx, yy + .5 - cy); if (d > rr2 + .6 || xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const p = (yy * w + xx) * 4; if (dst[p + 3] < 200) continue; const t = d < rr2 - .3 ? .5 : -.4; for (let c = 0; c < 3; c++) dst[p + c] = clamp(dst[p + c] + (t > 0 ? (255 - dst[p + c]) * t : dst[p + c] * t), 0, 255); } }
    b.air32 = new Uint32Array(airD.buffer); b.liq32 = new Uint32Array(liqD.buffer); b.img = new ImageData(w, h); b.out32 = new Uint32Array(b.img.data.buffer);
    for (let j = 0; j < h; j++) { const src = j < j0 ? b.air32 : b.liq32; for (let i = 0; i < w; i++) b.out32[j * w + i] = src[j * w + i]; }
    b.j0 = j0; b.j1 = j1; b.jL = jL; b.riL = Math.max(1, ri[clamp(Math.round(jL), 0, h - 1)]) || hw * .8; b.live = b.live || document.createElement('canvas'); b.live.width = w; b.live.height = h; b.lg = b.live.getContext('2d');
    const tp = ((clamp(Math.round(br - .42 * hCm * Sr), 0, h - 1)) * w + hw) * 4; b.tint = [liqD[tp] / 255, liqD[tp + 1] / 255, liqD[tp + 2] / 255];
    b.deco = document.createElement('canvas'); b.deco.width = w; b.deco.height = h; const gd = b.deco.getContext('2d');
    if (cat.deco === 'bail') { gd.strokeStyle = 'rgba(30,28,26,.9)'; gd.lineWidth = Math.max(1, Sr * .11); gd.lineCap = 'round'; const top = br - 21.2 * Sr, neck = br - 16.7 * Sr, rN = b.prof(16.7) * Sr; gd.beginPath(); gd.moveTo(hw - rN * 1.12, neck); gd.quadraticCurveTo(hw - rN * 1.5, br - 19.6 * Sr, hw - 1.2 * Sr, top); gd.lineTo(hw + 1.2 * Sr, top); gd.quadraticCurveTo(hw + rN * 1.5, br - 19.6 * Sr, hw + rN * 1.12, neck); gd.stroke(); gd.strokeStyle = 'rgba(255,255,255,.6)'; gd.lineWidth = Math.max(.6, Sr * .035); gd.beginPath(); gd.moveTo(hw - rN * 1.18, neck); gd.quadraticCurveTo(hw - rN * 1.56, br - 19.6 * Sr, hw - 1.25 * Sr, top - .05 * Sr); gd.stroke(); }
    b.slosh = true; compose(b); b.ready = true;
  }
  const compose = (b) => {
    const { w, hw, out32: out, air32: A, liq32: Lq } = b, Sr = b.S * Rs, jb = b.j0, je = b.j1, a = b.a;
    for (let i = 0; i < w; i++) { const xn = clamp((i + .5 - hw) / b.riL, -1, 1), wv = a[0] * Math.sin(xn * PI / 2) + a[1] * Math.cos(xn * PI) + a[2] * Math.sin(xn * PI * 1.5), js = b.jL - wv * Sr; for (let j = jb; j < je; j++) out[j * w + i] = j + .5 < js ? A[j * w + i] : Lq[j * w + i];
      const jm = clamp(Math.round(js), jb + 1, je - 2), p = jm * w + i, q = out[p]; if ((q >>> 24) > 128) { const r = q & 255, g = (q >> 8) & 255, bl = (q >> 16) & 255; out[p] = (q & 0xff000000) | (Math.min(255, bl * 1.3 + 14) << 16) | (Math.min(255, g * 1.3 + 14) << 8) | Math.min(255, r * 1.3 + 14); const p2 = p + w, q2 = out[p2]; if ((q2 >>> 24) > 128) out[p2] = (q2 & 0xff000000) | (((q2 >> 16 & 255) * .84) << 16) | (((q2 >> 8 & 255) * .84) << 8) | ((q2 & 255) * .84); } }
    b.lg.putImageData(b.img, 0, 0);
  };

  /* ---------- the scene: wall and shelves, drawn once ---------- */
  const buildScenery = () => {
    const dw = Math.round(W * R), dh = Math.round(H * R); bgc = bgc || document.createElement('canvas'); fgc = fgc || document.createElement('canvas'); bgc.width = fgc.width = dw; bgc.height = fgc.height = dh;
    const gb = bgc.getContext('2d'), gf = fgc.getContext('2d'); gb.setTransform(R, 0, 0, R, 0, 0); gf.setTransform(R, 0, 0, R, 0, 0);
    for (let cy = 0; cy < ye.length - 1; cy++) for (let cx = 0; cx < xe.length - 1; cx++) { const k = (cy * ncx + cx) * 3, x0 = xe[cx], x1 = xe[cx + 1], y0 = ye[cy], y1 = ye[cy + 1], col = (f) => 'rgb(' + Math.round(clamp(P.wall[0] * PG[k] * f, 0, 1) * 255) + ',' + Math.round(clamp(P.wall[1] * PG[k + 1] * f, 0, 1) * 255) + ',' + Math.round(clamp(P.wall[2] * PG[k + 2] * f, 0, 1) * 255) + ')';
      if (x1 - x0 < Ly.bs * 1.6 && y1 - y0 < Ly.bs * 1.6) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, gr = gb.createRadialGradient(mx, my, 0, mx, my, Math.hypot(x1 - x0, y1 - y0) / 2); gr.addColorStop(0, col(1)); gr.addColorStop(.5, col(.97)); gr.addColorStop(1, col(.88)); gb.fillStyle = gr; } else gb.fillStyle = col(1);
      gb.fillRect(x0 - 1, y0 - 1, x1 - x0 + 2, y1 - y0 + 2); }
    gb.fillStyle = rgba(P.wall, 1, .97); if (Ly.tall) gb.fillRect(0, Ly.ah, W + 4, H - Ly.ah + 4); else gb.fillRect(Ly.aw, 0, W - Ly.aw + 4, H + 4);
    const fo = document.createElement('canvas'); fo.width = 64; fo.height = 40; const gfo = fo.getContext('2d'), im = gfo.createImageData(64, 40); for (let j = 0; j < 40; j++) for (let i = 0; i < 64; i++) { const f = foAt((i + .5) / 64 * W, (j + .5) / 40 * H), p = (j * 64 + i) * 4; im.data[p] = 0; im.data[p + 1] = 0; im.data[p + 2] = 0; im.data[p + 3] = (1 - f) * 255 * .82; } gfo.putImageData(im, 0, 0); gb.imageSmoothingEnabled = true; gb.drawImage(fo, 0, 0, W, H);
    gb.fillStyle = 'rgb(41,33,26)'; Ly.vb.forEach(([x, w], n) => gb.fillRect(x - w / 2, -2, w, Ly.tall ? Ly.ah + 2 : H + 4)); Ly.hb.forEach(([y, w], n) => gb.fillRect(-2, y - w / 2, Ly.tall && n === Ly.hb.length - 1 ? W + 4 : Ly.tall ? W + 4 : Ly.aw + 2, w));
    const sh = P.shelf, e = Ly;
    for (const r of e.rows) { const xl = -4, xr = r.xr, w = xr - xl;
      gb.fillStyle = rgba(lift(sh, .55), .4); gb.fillRect(xl, r.bandTop, w, r.tH * .5); gb.fillStyle = 'rgba(255,255,255,.85)'; gb.fillRect(xl, r.bandTop, w, 1.4);
      gf.fillStyle = rgba(sh, .26); gf.fillRect(xl, r.bandTop + r.tH * .5, w, r.tH * .5); gf.fillStyle = 'rgba(255,255,255,.8)'; gf.fillRect(xl, r.edgeTop - 1.5, w, 1.5);
      const eH = r.eH; gf.fillStyle = rgba(lift(sh, .5), 1); gf.fillRect(xl, r.edgeTop, w, eH * .1); gf.fillStyle = rgba(sh, 1); gf.fillRect(xl, r.edgeTop + eH * .1, w, eH * .7); gf.fillStyle = rgba(sh, 1, .62); gf.fillRect(xl, r.edgeTop + eH * .8, w, eH * .2); gf.fillStyle = rgba(lift(sh, .7), 1); gf.fillRect(xl, r.edgeTop + eH - 1.6, w, 1.6);
      gf.fillStyle = rgba(sh, 1, .78); gf.fillRect(xl, r.edgeTop + eH * .1, w, 1.2); gf.fillStyle = rgba(lift(sh, .3), 1); gf.fillRect(xl, r.edgeTop + eH * .8 - 1.2, w, 1.2);
      gf.strokeStyle = 'rgba(255,255,255,.26)'; gf.lineWidth = 1.1; for (let n = 0; n < 4; n++) { const x = xl + w * (.08 + hs(r.bandTop, n) * .84), yy = r.edgeTop + eH * (.15 + hs(n, r.bandTop) * .55); gf.beginPath(); gf.moveTo(x, yy); gf.lineTo(x + 18 + hs(n, 2) * 26, yy - 5 - hs(n, 3) * 6); gf.stroke(); } }
  };

  /* ---------- layout ---------- */
  const layout = () => {
    Rs = 1.5; const n = B.length, tall = W < H * .92, bw = tall ? W : clamp(W * .165, 120, 300), bh = tall ? clamp(H * .17, 84, 190) : H, aw = tall ? W : W - bw, ah = tall ? H - bh : H; let hCm = 0, dCm = 0; for (const b of B) { hCm = Math.max(hCm, b.hCm); dCm = Math.max(dCm, b.dCm); }
    let best = null; const wide = (b) => Math.max(b.dCm, 6.6);
    for (let r = 1; r <= Math.min(4, n); r++) { const cols = Math.ceil(n / r), rowH = ah / r, eH = clamp(rowH * .175, 30, 84), tH = eH * .36, hMax = rowH - eH - tH * .5 - rowH * .05; let sum = 0; for (let k = 0; k < r; k++) sum = Math.max(sum, B.slice(k * cols, (k + 1) * cols).reduce((a, b) => a + wide(b), 0)); const S = Math.min(hMax / hCm, aw / (sum * 1.13)); if (!best || S > best.S) best = { r, cols, rowH, eH, tH, S }; }
    const { r, cols, rowH, eH, tH, S } = best; Ly = { tall, bw, bh, aw, ah, rows: [], S, cols, eH, tH, rowH };
    for (let k = 0; k < r; k++) { const bottom = (k + 1) * rowH + (!tall && k === r - 1 ? eH * .14 : 0), bandTop = bottom - eH - tH; Ly.rows.push({ bandTop, edgeTop: bandTop + tH, eH, tH, xr: aw + (tall ? 5 : 0) }); }
    for (let k = 0; k < r; k++) { const row = B.slice(k * cols, (k + 1) * cols), sum = row.reduce((a, b) => a + wide(b), 0), un = Math.min(aw / sum, S * 2.2); let x = (aw - un * sum) / 2; for (const b of row) { b.row = k; b.S = S; b.sw = wide(b) * un; b.cx = x + b.sw / 2; x += b.sw; b.baseY = Ly.rows[k].bandTop + tH * .5; b.Sr = S * Rs; } }
    B.forEach((b) => { const Sr = S * Rs, rm = b.rMax * Sr; b.hw = Math.ceil(rm) + 3; b.w = b.hw * 2; b.hh = Math.ceil(b.hCm * Sr) + 5; b.baseRow = b.hh - 3; const key = [W, H, Rs, S, Math.round(b.cx), Math.round(b.baseY)].join(); if (key !== b.key) { b.key = key; b.ready = false; } });
    buildWall(); buildScenery();
    const u = tall ? bh : bw; Object.assign(bay.style, { left: (tall ? 0 : W - bw) + 'px', top: (tall ? H - bh : 0) + 'px', width: bw + 'px', height: bh + 'px' }); bay.style.setProperty('--u', u + 'px'); bay.toggleAttribute('data-tall', tall);
    const nf = tall ? u * 1.22 : Math.min(u * 1.7, H * .5); elNum.style.fontSize = nf + 'px'; elList.style.bottom = (nf * .5 + 14) + 'px';
    B.forEach((b) => { const wpx = Math.max(44, b.dCm * S + 16), hpx = b.hCm * S + tH * .6 + 12; Object.assign(b.el.style, { left: b.cx - wpx / 2 + 'px', top: b.baseY - b.hCm * S - 6 + 'px', width: wpx + 'px', height: hpx + 'px' }); });
    wait = 6;
  };

  /* ---------- the bottles as data ---------- */
  const build = () => {
    over = focus = hot = -1; slotsEl.textContent = ''; const items = parse(o.items); B = items.map((it, i) => {
      const cat = CAT[i % CAT.length], g = o.glass && o.glass !== 'Mixed' ? String(o.glass).toLowerCase() : cat.glass, top = Math.max(cat.pts[cat.pts.length - 1][0], cat.cap ? cat.cap.pts[cat.cap.pts.length - 1][0] : 0); let rMax = 0; for (const p of cat.pts) rMax = Math.max(rMax, p[1]); if (cat.cap) for (const p of cat.cap.pts) rMax = Math.max(rMax, p[1]);
      const el = document.createElement('button'); el.type = 'button'; el.className = 'mt-back-bar__slot'; slotsEl.append(el);
      const b = { i, name: it.name, price: it.price, has: it.has, ptxt: priceText(it), cat, glass: GLASS[g] ? g : cat.glass, hCm: top, rMax, dCm: rMax * 2, prof: hermite(cat.pts), off: hs(i, 4), el, hv: 0, tk: 0, taken: false, a: [0, 0, 0], v: [0, 0, 0], ready: false, live: null };
      el.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return; over = i; setHot(); }, { signal: stop.signal }); el.addEventListener('pointerleave', () => { if (over === i) { over = -1; setHot(); } }, { signal: stop.signal });
      el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') { over = i; setHot(); } }, { signal: stop.signal });
      el.addEventListener('focus', () => { if (el.matches(':focus-visible')) { focus = i; setHot(); } }, { signal: stop.signal }); el.addEventListener('blur', () => { if (focus === i) { focus = -1; setHot(); } }, { signal: stop.signal });
      el.addEventListener('click', () => toggle(i), { signal: stop.signal });
      el.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); const t = B[(i + d + B.length) % B.length]; t.el.focus(); } }, { signal: stop.signal });
      label(b); return b; });
  };
  const label = (b) => { b.el.setAttribute('aria-label', (b.taken ? 'Put back ' : 'Take down ') + b.name + (b.ptxt ? ', ' + b.ptxt : '')); };
  const setHot = () => { const n = over >= 0 ? over : focus; if (n === hot) return; hot = n; if (hot >= 0 && !still.matches) { const b = B[hot]; b.v[0] += (hot % 2 ? 1 : -1) * 5.6; b.v[1] += 2.6; b.v[2] += (hot % 3 - 1) * 1.8; } wake(); };
  const toggle = (i) => { const b = B[i]; b.taken = !b.taken; if (!still.matches) { b.v[0] += b.taken ? 7 : -6; b.v[1] += b.taken ? -4 : 3; b.v[2] += 2.5; } else { b.tk = b.taken ? 1 : 0; } label(b); bayUpdate(); const taken = B.filter((x) => x.taken); say.textContent = b.name + (b.taken ? ' taken down. ' : ' put back. ') + taken.length + (taken.length === 1 ? ' bottle' : ' bottles') + ' in the basket'; root.dispatchEvent(new CustomEvent('mt-basket', { bubbles: true, detail: { items: taken.map((x) => ({ name: x.name, price: x.price })), count: taken.length, total: Math.round(taken.reduce((s, x) => s + x.price, 0) * 100) / 100, currency: cur() } })); wake(); };
  const bayUpdate = () => { const taken = B.filter((x) => x.taken), tot = taken.reduce((s, x) => s + x.price, 0), c = cur(); elTag.textContent = 'Basket'; elSum.textContent = money(tot) + (c ? ' ' + c : ''); if (Ly) { ctx.font = '800 100px "Texturina", serif'; const avail = Ly.tall ? W - Ly.bh * 1.12 : Ly.bw * .82, want = Ly.tall ? Ly.bh * .3 : Ly.bw * .24; elSum.style.fontSize = Math.min(want, avail / ((ctx.measureText(elSum.textContent).width || 1) / 100)) + 'px'; } elCnt.textContent = taken.length + (taken.length === 1 ? ' bottle' : ' bottles'); elNum.textContent = String(taken.length); elList.textContent = ''; for (const x of taken) { const li = document.createElement('li'), a = document.createElement('span'), p = document.createElement('span'); a.textContent = x.name; p.textContent = money(x.price); li.append(a, p); elList.append(li); } };

  /* ---------- motion: hover, taking down, the sway of the drink ---------- */
  const OM = [15.1, 24.5, 33.9], ZE = [.15, .2, .26];
  const step = (dt) => { let busy = false;
    for (const b of B) { const th = hot === b.i ? 1 : 0, tt = b.taken ? 1 : 0;
      if (still.matches) { b.hv = th; b.tk = tt; b.a = [0, 0, 0]; b.v = [0, 0, 0]; continue; }
      if (b.hv !== th) { b.hv += clamp(th - b.hv, -dt * 7, dt * 7); if (Math.abs(b.hv - th) < .002) b.hv = th; busy = true; }
      if (b.tk !== tt) { b.tk += clamp(tt - b.tk, -dt / (tt ? .5 : .62), dt / (tt ? .5 : .62)); if (Math.abs(b.tk - tt) < .001) b.tk = tt; busy = true; }
      let moving = false; for (let m = 0; m < 3; m++) { const acc = -OM[m] * OM[m] * b.a[m] - 2 * ZE[m] * OM[m] * b.v[m]; b.v[m] += acc * dt; b.a[m] = clamp(b.a[m] + b.v[m] * dt, -.6, .6); if (Math.abs(b.a[m]) > .004 || Math.abs(b.v[m]) > .06) moving = true; else { b.a[m] = 0; b.v[m] = 0; } }
      if (moving) { busy = true; b.dirty = true; } else if (b.dirty) { b.dirty = false; b.final = true; } }
    return busy; };

  /* ---------- drawing a frame ---------- */
  const edgeTxt = (t, x, y, f, wt, col, al = 'left') => { ctx.font = wt + ' ' + f + 'px "Texturina", serif'; ctx.textAlign = al; ctx.fillStyle = col; ctx.fillText(t, x, y); };
  const tags = () => {
    const e = Ly, big = [];
    for (const b of B) if (b.hv > .01) big.push(b);
    ctx.textBaseline = 'alphabetic';
    const rects = big.map((b) => { const r = e.rows[b.row], F = r.eH * .6; ctx.font = '800 ' + F + 'px "Texturina", serif'; const nw = ctx.measureText(b.name).width; ctx.font = '800 ' + F + 'px "Texturina", serif'; const pw = ctx.measureText(b.ptxt).width, gap = F * .55, tw = nw + (b.ptxt ? gap + pw : 0), avail = r.xr - 16, f = Math.min(1, avail / tw), ww = tw * f, x = clamp(b.cx - ww / 2, 8, Math.max(8, r.xr - 8 - ww)); return { b, r, F: F * f, x, ww, gap: gap * f, nw: nw * f }; });
    const f0 = e.eH * .3, two_ = e.rows.map(() => false), f2s = e.rows.map(() => 1e9);
    ctx.font = '700 ' + f0 + 'px "Texturina", serif'; const wd = B.map((b) => { ctx.font = '700 ' + f0 + 'px "Texturina", serif'; const nw = ctx.measureText(b.name).width; ctx.font = '800 ' + f0 + 'px "Texturina", serif'; const pw = ctx.measureText(b.ptxt).width; return [nw, pw, nw + (b.ptxt ? f0 * .5 + pw : 0)]; });
    B.forEach((b, n) => { if (wd[n][2] > b.sw * .96) two_[b.row] = true; });
    B.forEach((b, n) => { if (two_[b.row]) f2s[b.row] = Math.min(f2s[b.row], Math.max(8, Math.min(e.eH * .27, b.sw * .96 / Math.max(wd[n][0] * 1, wd[n][1] * 1, 1) * f0))); });
    B.forEach((b, n) => { const r = e.rows[b.row]; let alpha = (b.taken && b.tk > .98 ? .62 : 1) * (1 - b.hv); for (const q_ of rects) if (q_.r === r && q_.b !== b && b.cx + b.sw * .5 > q_.x - 6 && b.cx - b.sw * .5 < q_.x + q_.ww + 6) alpha *= 1 - q_.b.hv;
      if (alpha < .02) return; const cy = r.edgeTop + r.eH * .44; ctx.globalAlpha = alpha;
      if (!two_[b.row]) { const x = b.cx - wd[n][2] / 2; edgeTxt(b.name, x, cy + f0 * .3, f0, 700, P.sInk); if (b.ptxt) edgeTxt(b.ptxt, x + wd[n][0] + f0 * .5, cy + f0 * .3, f0, 800, P.sInk); }
      else { const f2 = f2s[b.row]; edgeTxt(b.name, b.cx, r.edgeTop + r.eH * .36, f2, 700, P.sInk, 'center'); if (b.ptxt) edgeTxt(b.ptxt, b.cx, r.edgeTop + r.eH * .36 + f2 * 1.05, f2, 800, P.sInk, 'center'); }
      ctx.globalAlpha = 1; });
    for (const q_ of rects) { ctx.globalAlpha = q_.b.hv; const cy = q_.r.edgeTop + q_.r.eH * .45 + q_.F * .32; edgeTxt(q_.b.name, q_.x, cy, q_.F, 800, P.sInk); if (q_.b.ptxt) edgeTxt(q_.b.ptxt, q_.x + q_.nw + q_.gap, cy, q_.F, 800, P.sInk); ctx.globalAlpha = 1; }
  };
  const drawBottle = (b) => {
    const sc = 1 + .06 * b.hv, dyh = 3 * b.hv, e = b.tk * b.tk, Rr = Ly.rows[b.row];
    if (b.tk < .02) { const r0 = Ly.rows[b.row]; ctx.save(); ctx.beginPath(); ctx.rect(b.cx - b.hw / Rs - 2, b.baseY + 1, b.w / Rs + 4, r0.tH * .42); ctx.clip(); ctx.globalAlpha = .3; ctx.translate(b.cx, b.baseY + 1.5); ctx.scale(1 + .06 * b.hv, -1); ctx.drawImage(b.live, -b.hw / Rs, -b.baseRow / Rs, b.w / Rs, b.hh / Rs); ctx.restore(); }
    ctx.save(); ctx.translate(b.cx, b.baseY + dyh + e * (H - b.baseY + b.hCm * b.S * 1.3 + 20)); ctx.rotate(-.14 * e); const s2 = sc * (1 + .45 * e); ctx.scale(s2, s2);
    const x = -b.hw / Rs, y = -b.baseRow / Rs, w = b.w / Rs, h = b.hh / Rs; ctx.drawImage(b.live, x, y, w, h); if (b.deco) ctx.drawImage(b.deco, x, y, w, h); ctx.restore(); return Rr;
  };
  const draw = () => {
    if (!W || !bgc) return; const e = Ly;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); ctx.drawImage(bgc, 0, 0); ctx.setTransform(R, 0, 0, R, 0, 0);
    for (const b of B) { const r = e.rows[b.row], rb = b.prof(1) * b.S * 1.08, ry = Math.min(rb * .2, r.tH * .42);
      if (b.ready && b.tk < .999) { const t = b.tint || [.5, .5, .5], mx = Math.max(t[0], t[1], t[2], .02), mn = Math.min(t[0], t[1], t[2]), lum = t[0] * .3 + t[1] * .6 + t[2] * .1, sat = (mx - mn) / mx; ctx.globalAlpha = (1 - b.tk) * clamp(sat * .6, 0, .42) * clamp(lum * 5, .3, 1); ctx.fillStyle = rgba([t[0] / mx, t[1] / mx, t[2] / mx], 1, 1); const sx = (b.cx / W - .5) * r.tH * .9; ctx.beginPath(); ctx.ellipse(b.cx + sx * .8, b.baseY + r.tH * .16, rb * 1.2, Math.max(3, r.tH * .26), 0, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
      if (b.tk > .02) { ctx.strokeStyle = P.wInk; ctx.globalAlpha = b.tk * (.5 + .3 * b.hv); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(b.cx, b.baseY, rb, ry, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; if (b.hv > .02 && b.tk > .98) { ctx.globalAlpha = b.hv * .55; ctx.lineWidth = 1.6; ctx.beginPath(); const n = 70; for (let s = 0; s <= 1; s++) for (let k = 0; k <= n; k++) { const y = (s ? k : n - k) / n * b.hCm; const rr = (b.cat.cap && y >= b.cat.cap.y0 ? lin(b.cat.cap.pts, y) : b.prof(y)) * b.S, xx = b.cx + (s ? rr : -rr), yy = b.baseY - y * b.S; (k === 0 && s === 0) ? ctx.moveTo(xx, yy) : ctx.lineTo(xx, yy); } ctx.closePath(); ctx.stroke(); ctx.globalAlpha = 1; } }
      if (b.ready && b.tk < .02) { if (b.dirty || b.final) { compose(b); b.final = false; } drawBottle(b); } }
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(fgc, 0, 0); ctx.setTransform(R, 0, 0, R, 0, 0);
    for (const b of B) if (b.ready && b.tk >= .02 && b.tk < .999) { if (b.dirty || b.final) { compose(b); b.final = false; } drawBottle(b); }
    tags();
  };
  const tick = (ms) => { beat = 0; const dt = Math.min(.033, Math.max(0, ms - last) / 1000 || .016); last = ms; let busy = step(dt);
    if (wait > 0) { wait--; busy = true; if (!wait) job = renderAll(); }
    if (job) { budgetEnd = performance.now() + 6; const r = job.next(); if (r.done) job = null; busy = true; }
    draw(); if (busy && near && !gone) beat = requestAnimationFrame(tick); };
  const wake = () => { if (W && !beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  function* renderAll() { for (const b of B) { yield* renderBottle(b); } }

  /* ---------- starting, resizing, changing ---------- */
  const refresh = () => { if (!W) return; const p = palette(), s = JSON.stringify([p.wall, p.shelf, p.red, o.glass, o.items, o.currency, W, H, R]); if (s === sig) return; const itemsChanged = !sig || JSON.parse(sig)[4] !== o.items, glassChanged = !sig || JSON.parse(sig)[3] !== o.glass; sig = s; P = p; if (itemsChanged || glassChanged) { const had = B.some((x) => x.taken); build(); if (had) { bayUpdate(); root.dispatchEvent(new CustomEvent('mt-basket', { bubbles: true, detail: { items: [], count: 0, total: 0, currency: cur() } })); } } else { B.forEach((b) => { b.ptxt = priceText(b); label(b); }); } layout(); bayUpdate(); wake(); };
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; R = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * R); cv.height = Math.round(H * R); refresh(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (W) refresh(); });
  Promise.all([document.fonts.load('800 40px "Texturina"', 'Aa1€'), document.fonts.load('700 20px "Texturina"', 'Aa1€')]).then(() => { if (gone) return; size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); });
  return {
    update(v) { o = { ...o, ...v }; if (W) refresh(); },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); look.disconnect(); job = null; slotsEl.textContent = ''; elList.textContent = ''; for (const e of [elTag, elSum, elCnt, elNum, say]) e.textContent = ''; pr.remove(); cv.width = 0; bay.removeAttribute('style'); bay.removeAttribute('data-tall'); B = []; },
  };
}
