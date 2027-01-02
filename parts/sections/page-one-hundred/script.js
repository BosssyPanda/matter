const PAL = [[0, 0, 0], [255, 0, 0], [0, 255, 0], [255, 255, 0], [0, 0, 255], [255, 0, 255], [0, 255, 255], [255, 255, 255]];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const lin = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
const lumOf = (a) => .2126 * lin(a[0]) + .7152 * lin(a[1]) + .0722 * lin(a[2]);
const contrast = (a, b) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const ascii = (s, max) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7e]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/* The five by seven pixel letters of the giant lettering. */
const BIG = {
  N: '10001 11001 10101 10101 10011 10001 10001', E: '11111 10000 10000 11110 10000 10000 11111', W: '10001 10001 10001 10101 10101 11011 10001', S: '01111 10000 10000 01110 00001 00001 11110',
  0: '01110 10001 10011 10101 11001 10001 01110', 1: '00100 01100 00100 00100 00100 00100 01110', 2: '01110 10001 00001 00010 00100 01000 11111', 3: '11110 00001 00001 01110 00001 00001 11110',
  4: '00010 00110 01010 10010 11111 00010 00010', 5: '11111 10000 11110 00001 00001 10001 01110', 6: '00110 01000 10000 11110 10001 10001 01110', 7: '11111 00001 00010 00100 01000 01000 01000', 8: '01110 10001 10001 01110 10001 10001 01110', 9: '01110 10001 10001 01111 00001 00010 01100',
};

/* A picture of mosaic pixels: two across and three down in every cell. */
function Pix(w, h) { this.w = w; this.h = h; this.d = new Uint8Array(w * h); }
Pix.prototype.set = function (x, y, c) { x = Math.floor(x); y = Math.floor(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; };
Pix.prototype.get = function (x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h ? this.d[y * this.w + x] : 0; };
Pix.prototype.rect = function (x, y, w, h, c) { const x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y)), x1 = Math.min(this.w, Math.round(x + w)), y1 = Math.min(this.h, Math.round(y + h)); for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) this.d[j * this.w + i] = c; };
Pix.prototype.disc = function (cx, cy, rx, ry, c, c2) { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const a = (x + .5 - cx) / rx, b = (y + .5 - cy) / ry; if (a * a + b * b <= 1) this.set(x, y, c2 !== undefined && (x + y) & 1 ? c2 : c); } };
Pix.prototype.line = function (x0, y0, x1, y1, c, t, ty) { t = t || 1; ty = ty || t; const n = Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))) * 2 + 1; for (let i = 0; i <= n; i++) this.rect(x0 + (x1 - x0) * i / n - t / 2 + .01, y0 + (y1 - y0) * i / n - ty / 2 + .01, t, ty, c); };
Pix.prototype.poly = function (pts, c, c2) {
  let lo = Infinity, hi = -Infinity; for (const p of pts) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
  for (let y = Math.max(0, Math.floor(lo)); y <= Math.min(this.h - 1, Math.ceil(hi)); y++) { const yc = y + .5, xs = []; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if ((a[1] <= yc && b[1] > yc) || (b[1] <= yc && a[1] > yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0])); } xs.sort((p, q) => p - q); for (let k = 0; k + 1 < xs.length; k += 2) for (let x = Math.ceil(xs[k] - .5); x <= Math.floor(xs[k + 1] - .5); x++) this.set(x, y, c2 !== undefined && (x + y) & 1 ? c2 : c); }
};
Pix.prototype.big = function (str, x, y, sx, sy, c) { for (let k = 0; k < str.length; k++) { const g = BIG[str[k]].split(' '); for (let r = 0; r < 7; r++) for (let q = 0; q < 5; q++) if (g[r][q] === '1') this.rect(x + (k * 6 + q) * sx, y + r * sy, sx, sy, c); } };
Pix.prototype.bigW = function (str, sx) { return (str.length * 6 - 1) * sx; };

/* The pitch from straight above at the kick-off: stripes mown across it, the halfway line, the circle, the players and the ball. */
function pitchScene(P, pa, kit) {
  const w = P.w, h = P.h, k = .78, cx = w * .62, cy = h * .56, teams = kit === 'Blue v white' ? [4, 7] : kit === 'Magenta v cyan' ? [5, 6] : [1, 3];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (i + .5 - cx) * pa, dy = j + .5 - cy, X = dx * k, rr = Math.hypot(dx, dy) * k; let col = Math.floor((X + 400) / 7.3) & 1 ? 2 : ((i + j) & 1 ? 0 : 2);
    if (Math.abs(dx) < pa * .55 || Math.abs(rr - 9.15) < .95 * k || rr < 1.1 * k) col = 7; P.d[j * w + i] = col;
  }
  const men = [[0, -6, 3], [0, -15, -7], [0, -4, -13], [0, -24, 9], [0, -30, -4], [1, 5, 5], [1, 7, -4], [1, 15, 10], [1, 22, -6], [1, 3, -15]];
  for (const m of men) { const x = cx + m[1] / (pa * k), y = cy + m[2] / k; P.rect(x - 1.5, y - .5, 3, 2, teams[m[0]]); P.rect(x - .5, y - 1.5, 1, 1, 7); }
  P.rect(cx - 1.4 / (pa * k), cy + .9 / k, 1, 1, 7);
}

/* Small pictures for the stories, each on its own ground. */
function art(kind, P, pa) {
  const w = P.w, h = P.h, X = (v) => v * w, Y = (v) => v * h, m = Math.min(w, h * pa) / pa;
  if (kind === 'bridge') {
    const wl = Y(.76); P.rect(0, 0, w, h, 6); P.rect(0, Y(.36), w, Y(.41), 3); for (let y = Y(.5); y < wl; y += 4) P.rect(0, y, w, 1, 0);
    for (const cx of [.27, .76]) { P.disc(X(cx), wl, X(.19), Y(.27), 0); P.disc(X(cx), wl, X(.19) - 1.5, Y(.27) - 2, 4); }
    P.rect(0, Y(.44), w, Math.max(2, Y(.035)), 0); P.rect(0, Y(.3), w, Y(.08), 7); for (let x = 1; x < w; x += 4) P.rect(x, Y(.32), 1, Y(.05), 0); P.rect(0, Y(.3), w, 1, 3);
    P.rect(0, wl, w, h, 4); for (let k = 0; k < 6; k++) { const y = wl + 2 + k * Math.max(2, Math.round(h * .04)), off = hash(k, 3) * 9; for (let x = -off; x < w; x += 8 + k) P.rect(x, y, 3 + hash(k, x) * 3, 1, 6); }
    const bx = X(.5), bw = X(.34); P.rect(bx + 2, Y(.16), 2, Y(.14), 0); P.rect(bx + bw - 4, Y(.16), 2, Y(.14), 0); for (let y = 0; y < Y(.08); y++) for (let x = 0; x < bw; x++) P.set(bx + x, Y(.1) + y, ((x + y) >> 1) & 1 ? 1 : 7); P.rect(bx, Y(.07), 3, Y(.03), 3);
    P.poly([[X(.9), Y(.3)], [X(.99), Y(.3)], [X(.94), Y(.13)]], 1); P.rect(X(.915), Y(.22), X(.05), 1, 7);
  } else if (kind === 'pool') {
    P.rect(0, 0, w, h, 6); const lanes = 4, lh = h / lanes; for (let k = 0; k < lanes; k++) { const y = k * lh; if (k) for (let x = 0; x < w; x += 2) P.rect(x, y - .5, 2, 1, (x >> 1) & 1 ? 1 : 7); P.rect(0, y + lh * .5 - .5, w, 1, 4); }
    P.rect(0, 0, w, Math.max(2, Y(.06)), 7); P.rect(X(.1), Y(.06), 2, h, 4); const sy = lh * 1.5, sx = X(.56);
    for (let k = 0; k < 6; k++) P.rect(sx - X(.2) - k * 3, sy + (k % 2 ? 3 : -4), 2, 1, 7); P.rect(sx - 8, sy - 2, 11, 4, 1); P.disc(sx + 6, sy, 2, 2.4, 3); P.line(sx + 5, sy - 2, sx + 13, sy - 6, 7, 1, 1); P.line(sx - 2, sy + 2, sx - 9, sy + 6, 7, 1, 1); P.rect(sx + 13, sy - 7, 2, 1, 7);
  } else if (kind === 'tide') {
    P.rect(0, 0, w, h, 0); const base = Y(.82), amp = Y(.44), lvl = (x) => base - amp * (.5 + .5 * Math.cos(2 * Math.PI * (x / w * 24 - 6.7) / 12.42)) - Y(.04);
    for (let x = 0; x < w; x++) { const y = lvl(x + .5); P.rect(x, y, 1, h - y, 4); P.rect(x, y, 1, 1, 6); P.rect(x, y + 1, 1, 1, (x & 1) ? 6 : 4); }
    for (let k = 0; k <= 4; k++) P.rect(Math.min(w - 1, k * w / 4), Y(.9), 1, h, 7); P.rect(0, Y(.9), w, 1, 7); const hx = w * 6.7 / 24; for (let x = 0; x < w; x += 3) P.rect(x, lvl(hx) - 2, 1, 1, 3);
    P.disc(X(.84), Y(.2), X(.07), Y(.12), 3); P.disc(X(.88), Y(.17), X(.06), Y(.1), 0);
  } else if (kind === 'bins') {
    P.rect(0, 0, w, h, 4); P.rect(0, Y(.84), w, h, 7); P.rect(0, Y(.84), w, 1, 0); const bin = (x, wd, ht, c) => { P.poly([[x, Y(.84) - ht], [x + wd, Y(.84) - ht], [x + wd * .9, Y(.84) - 2], [x + wd * .1, Y(.84) - 2]], c); P.rect(x - wd * .05, Y(.84) - ht - Math.max(2, h * .05), wd * 1.1, Math.max(2, h * .05), 7); P.rect(x + wd * .35, Y(.84) - ht - Math.max(2, h * .05) - 1, wd * .3, 1, 0); P.disc(x + wd * .78, Y(.84) - 1, Math.max(1.5, wd * .08), Math.max(1.5, wd * .08 * pa), 0); P.rect(x + wd * .2, Y(.84) - ht * .55, wd * .6, 1, 0); };
    bin(X(.08), X(.36), Y(.5), 2); bin(X(.54), X(.32), Y(.42), 0); P.rect(X(.55), Y(.84) - Y(.42) - Y(.05), X(.3), Y(.05), 7); P.rect(X(.62), Y(.12), X(.2), Y(.1), 3); P.rect(X(.66), Y(.15), X(.12), 1, 0);
  } else if (kind === 'market') {
    P.rect(0, 0, w, h, 6); P.rect(0, Y(.74), w, h, 0); const stripe = Math.max(3, Math.round(X(.09))); for (let x = -stripe, k = 0; x < w; x += stripe, k++) P.poly([[x, 0], [x + stripe, 0], [x + stripe, Y(.24)], [x, Y(.24)]], k & 1 ? 7 : 1);
    for (let x = -stripe, k = 0; x < w; x += stripe, k++) P.disc(x + stripe / 2, Y(.24), stripe / 2, Math.max(1.5, stripe * pa * .5), k & 1 ? 7 : 1); P.rect(X(.04), Y(.24), 2, Y(.5), 7); P.rect(X(.94), Y(.24), 2, Y(.5), 7);
    P.rect(X(.02), Y(.6), X(.96), Y(.18), 3); P.rect(X(.02), Y(.6), X(.96), 1, 7); const fruit = [2, 1, 3, 2, 1, 3, 1, 2]; fruit.forEach((c, k) => { const x = X(.12) + k * X(.105); P.disc(x, Y(.55), Math.max(2, X(.045)), Math.max(2, X(.045) * pa * .8), c); }); P.rect(X(.08), Y(.74), X(.3), Y(.12), 3); P.rect(X(.5), Y(.74), X(.4), Y(.12), 1);
  } else if (kind === 'ball') {
    P.rect(0, 0, w, h, 2); for (let k = 0; k < 6; k++) P.rect(0, k * h / 6, w, h / 12, 0); const cx = X(.5), cy = Y(.5), ry = Math.min(Y(.46), X(.48) * pa), rx = ry / pa; P.disc(cx, cy, rx, ry, 7);
    const pent = (x, y, s) => P.poly([[x, y - s], [x + s * .95 / pa, y - s * .3], [x + s * .6 / pa, y + s * .8], [x - s * .6 / pa, y + s * .8], [x - s * .95 / pa, y - s * .3]], 0); pent(cx, cy, ry * .32); for (let k = 0; k < 5; k++) { const a = k * 1.2566 - 1.5708; P.line(cx + Math.cos(a) * rx * .3, cy + Math.sin(a) * ry * .3, cx + Math.cos(a) * rx * .72, cy + Math.sin(a) * ry * .72, 0, 1, 1); pent(cx + Math.cos(a) * rx * .95, cy + Math.sin(a) * ry * .95, ry * .2); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (x + .5 - cx) / rx, b = (y + .5 - cy) / ry; if (a * a + b * b > 1 && a * a + b * b < 1.3) P.set(x, y, 0); }
  } else {
    P.rect(0, 0, w, h, 4); P.disc(X(.34), Y(.32), Y(.22) / pa, Y(.22), 3); for (let k = 0; k < 8; k++) { const a = k * .785 + .2, ry = Y(.22), rx = ry / pa; P.line(X(.34) + Math.cos(a) * rx * 1.3, Y(.32) + Math.sin(a) * ry * 1.3, X(.34) + Math.cos(a) * rx * 1.7, Y(.32) + Math.sin(a) * ry * 1.7, 3, 1, 1); }
    const cloud = (cx, cy, s, c) => { P.disc(cx, cy, s * .9 / pa, s * .5, c); P.disc(cx - s * .8 / pa, cy + s * .2, s * .6 / pa, s * .4, c); P.disc(cx + s * .8 / pa, cy + s * .22, s * .65 / pa, s * .42, c); P.rect(cx - s * 1.4 / pa, cy + s * .25, s * 2.8 / pa, s * .37, c); }; cloud(X(.62), Y(.42), Math.min(Y(.24), X(.16) * pa), 7); for (let k = 0; k < 9; k++) { const x = X(.3) + k * X(.075) + (k & 1) * 1, y = Y(.66) + ((k * 5) % 3) * 2; P.line(x, y, x - 2, y + Math.max(3, Y(.16)), 6, 1, 1); }
  }
}

const STORIES = [
  { n: 101, acc: 3, tag: 'Mill Bridge closed', head: 'Bridge shut for road works', body: 'Mill Lane bridge is closed to cars and vans from Monday 5 January to Friday 16 January. People on foot and on bikes can cross. Buses 4 and 9 turn at the station.', art: 'bridge' },
  { n: 102, acc: 6, tag: 'Pool opens at seven', head: 'Pool opens at seven', body: 'From Monday the pool opens at 7.00 on weekdays. Lanes 1 to 3 are kept for lengths. Last entry is 20.30. Closed on Sundays until March.', art: 'pool' },
  { n: 103, acc: 2, tag: 'High tide Saturday', head: 'High tide on Saturday', body: 'High water 06.42 and 19.05. Low water 00.31 and 12.58. The slipway at the quay floods for an hour either side of high water.', art: 'tide' },
  { n: 104, acc: 5, tag: 'Bins go out Tuesday', head: 'Bins go out on Tuesday', body: 'Green bins are emptied on Tuesday 6 January, not Monday. Put them out by 7.00. Christmas trees go to the recycling point on Tanner Road.', art: 'bins' },
  { n: 105, acc: 3, tag: 'Market in the hall', head: 'Market moves to the hall', body: 'Saturday market is in the Corn Hall while the square is closed. Stalls are open from 8.00 to 13.00. The entrance is on Church Street.', art: 'market' },
  { n: 106, acc: 2, tag: 'Town at home, 3pm', head: 'Town at home on Saturday', body: 'Town v Harbour, kick-off 15.00. The gate on Mill Road opens at 14.00. Programmes are sold at the kiosk.', art: 'ball' },
  { n: 107, acc: 6, tag: 'Rain, then dry', head: 'Rain on Friday, dry by Sunday', body: 'Rain comes in on Friday afternoon and clears overnight. Saturday is bright and windy. Sunday is dry with frost at night.', art: 'weather' },
];
const KEYS = [{ c: 1, wide: 'HEADLINES', narrow: 'NEWS' }, { c: 2, wide: 'NEXT', narrow: 'NEXT' }, { c: 3, wide: 'BACK', narrow: 'BACK' }, { c: 6, wide: 'TIDES', narrow: 'TIDES' }];

function wrap(text, width, max) {
  const out = []; let line = '', start = 0, pos = 0;
  for (const word of text.split(' ')) {
    let wd = word; while (wd.length > width) { if (line) { out.push([line, start]); line = ''; } out.push([wd.slice(0, width), pos]); pos += width; wd = wd.slice(width); start = pos; }
    if (!wd) continue; if (line && line.length + 1 + wd.length > width) { out.push([line, start]); line = wd; start = pos; } else { if (!line) start = pos; line = line ? line + ' ' + wd : wd; } pos += word.length + 1;
  }
  if (line) out.push([line, start]); return out.slice(0, max);
}

function Grid(cols, rows) { const n = cols * rows; this.cols = cols; this.rows = rows; this.ch = new Uint8Array(n).fill(32); this.fg = new Uint8Array(n).fill(7); this.bg = new Uint8Array(n); this.kind = new Uint8Array(n); this.mk = new Uint8Array(n); this.dh = new Uint8Array(n); this.hit = new Uint8Array(n); this.list = []; this.say = ''; }
Grid.prototype.put = function (x, y, str, f, b, dh, hit) { for (let i = 0; i < str.length; i++) { const cx = x + i; if (cx < 0 || cx >= this.cols || y >= this.rows) continue; for (let k = 0; k < (dh ? 2 : 1); k++) { if (y + k >= this.rows) break; const j = (y + k) * this.cols + cx; this.ch[j] = str.charCodeAt(i); this.fg[j] = f; if (b !== undefined && b !== null) this.bg[j] = b; this.kind[j] = 0; this.dh[j] = dh ? 1 + k : 0; if (hit) this.hit[j] = hit; } } };
Grid.prototype.fill = function (x, y, w, h, b, hit) { for (let j = y; j < y + h && j < this.rows; j++) for (let i = x; i < x + w && i < this.cols; i++) { const k = j * this.cols + i; this.ch[k] = 32; this.bg[k] = b; this.kind[k] = 0; this.dh[k] = 0; if (hit) this.hit[k] = hit; } };
Grid.prototype.tile = function (x, y, mask, f, b) { if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) return; const k = y * this.cols + x; this.kind[k] = 1; this.mk[k] = mask; this.fg[k] = f; this.bg[k] = b; this.ch[k] = 32; this.dh[k] = 0; };
/** Lays a picture over cells: each cell can hold two colours only, so where a picture wants three, one of them loses. */
Grid.prototype.pic = function (x, y, cw, chh, paint, pa) {
  if (cw < 1 || chh < 1) return; const P = new Pix(cw * 2, chh * 3); paint(P, pa);
  for (let cy = 0; cy < chh; cy++) for (let cx = 0; cx < cw; cx++) {
    const px = [], cnt = [0, 0, 0, 0, 0, 0, 0, 0], first = []; for (let s = 0; s < 6; s++) { const v = P.d[(cy * 3 + (s >> 1)) * P.w + cx * 2 + (s & 1)]; px.push(v); if (!cnt[v]) first[v] = s; cnt[v]++; }
    const order = [0, 1, 2, 3, 4, 5, 6, 7].filter((v) => cnt[v]).sort((a, b) => cnt[b] - cnt[a] || first[a] - first[b]), bgc = order[0], fgc = order.length > 1 ? order[1] : bgc; let mask = 0;
    for (let s = 0; s < 6; s++) { const v = px[s]; if (v === bgc) continue; if (v === fgc) { mask |= 1 << s; continue; } const dist = (a, b) => { const p = PAL[a], q = PAL[b]; return (p[0] - q[0]) ** 2 * .3 + (p[1] - q[1]) ** 2 * .6 + (p[2] - q[2]) ** 2 * .1; }; if (dist(v, fgc) < dist(v, bgc)) mask |= 1 << s; }
    this.tile(x + cx, y + cy, mask, fgc, bgc);
  }
};

export function mount(root, options = {}) {
  let o = { town: 'Westholme', lead: 'Bridge shut for road works', kit: 'Red v yellow', page: '100', columns: 'Automatic', speed: 120, ...options };
  let W = 0, H = 0, R = 1, cols = 40, rows = 25, pa = 1.67, pal = PAL.map((v) => v.slice()), inkRGB = [255, 255, 255], cur = 100, grid = null, label = 'P100', st = null, buf = '', shown = 100, hot = 0, near = true, gone = false, beat = 0, last = 0, clock = 0, shownRows = 0, ready = false;
  const q = (k) => root.querySelector('.mt-page-one-hundred__' + k), cv = root.querySelector('canvas'), c = cv.getContext('2d'), num = q('num'), hits = q('hits'), say = q('say'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), cache = new Map(), btn = new Map();
  root.tabIndex = -1;
  const on = (el, k, f) => el.addEventListener(k, f, { signal: stop.signal }), rgb = (a) => `rgb(${a[0]},${a[1]},${a[2]})`;
  const lead = () => ascii(o.lead, 34) || 'Bridge shut for road works', town = () => (ascii(o.town, 12) || 'News').toUpperCase();
  const short = (t) => { if (t.length <= 19) return t; const cut = t.slice(0, 19), sp = cut.lastIndexOf(' '); return sp > 8 ? cut.slice(0, sp) : cut; };
  const story = (n) => { const s = STORIES.find((v) => v.n === n); return s ? (n === 101 ? { ...s, head: lead(), tag: short(lead()) } : s) : null; };

  /* colours: the ground is the page's, the ink turns by itself, and every other colour that would sink into the ground gives way to the ink */
  const colours = () => {
    const p = document.createElement('canvas'); p.width = p.height = 1; const x = p.getContext('2d', { willReadFrequently: true }); x.fillStyle = '#000000'; x.fillStyle = getComputedStyle(root).getPropertyValue('--ground').trim() || '#000000'; x.fillRect(0, 0, 1, 1); const d = x.getImageData(0, 0, 1, 1).data, g = [d[0], d[1], d[2]];
    inkRGB = contrast(g, [255, 255, 255]) >= contrast(g, [0, 0, 0]) ? [255, 255, 255] : [0, 0, 0]; pal = PAL.map((v, i) => i === 0 ? g : i === 7 ? inkRGB : contrast(v, g) < 1.6 ? inkRGB : v.slice());
  };
  const legible = (f, b) => { const a = pal[f], z = pal[b]; if (contrast(a, z) >= 3) return a; const w = contrast(pal[0], z) >= contrast(pal[7], z) ? pal[0] : pal[7]; return contrast(w, z) > contrast(a, z) ? w : a; };

  const setMode = () => {
    const was = cols + 'x' + rows + ':' + pa.toFixed(2), narrow = o.columns === '24 columns' || (o.columns === 'Automatic' && (W < 560 || (W < 900 && H > W * 1.2)));
    cols = narrow ? 24 : 40; rows = narrow ? clamp(Math.round(H / (W / 24 * 1.5)), 20, 30) : 25; pa = (W / cols / 2) / (H / rows / 3); return was !== cols + 'x' + rows + ':' + pa.toFixed(2);
  };

  /* what is on each page */
  function header(g, lab) {
    const d = new Date(), t = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), n = g.cols < 30;
    g.fill(0, 0, g.cols, 1, 4); g.put(0, 0, lab, 3, 4); g.put(5, 0, town(), 7, 4); g.put(g.cols - 5, 0, t, 3, 4); if (!n) g.put(g.cols - 16, 0, DAYS[d.getDay()] + ' ' + String(d.getDate()).padStart(2, '0') + ' ' + MONTHS[d.getMonth()], 6, 4);
  }
  function keys(g) {
    const n = g.cols < 30, kw = g.cols / 4, y = g.rows - 2;
    KEYS.forEach((k, i) => { const x0 = Math.round(i * kw), x1 = Math.round((i + 1) * kw), lab = n ? k.narrow : k.wide, id = 10 + i; g.fill(x0, y, x1 - x0, 2, k.c, id); g.put(x0 + Math.floor((x1 - x0 - lab.length) / 2), y, lab, 0, k.c, true, id); g.list.push({ id, x: x0, y, w: x1 - x0, h: 2, key: ['red', 'green', 'yellow', 'cyan'][i], label: lab === 'NEWS' ? 'Headlines' : lab.charAt(0) + lab.slice(1).toLowerCase(), go: i === 0 ? 100 : i === 1 ? 'next' : i === 2 ? 'back' : 103 }); });
  }
  function index(g) {
    const n = g.cols < 30, step = n && g.rows >= 28 ? 2 : 1, top = g.rows - 4 - 6 * step, band = top - 1, nx = g.cols - 3, pics = band - 1; let say = 'Headlines. ';
    g.pic(0, 1, g.cols, pics, (P, a) => { pitchScene(P, a, o.kit); const sy = P.h >= 30 ? 2 : 1, bw = 2 * Math.ceil((P.bigW('NEWS', 1) + 6) / 2), bh = 3 * Math.ceil((7 * sy + 4) / 3); P.rect(0, 0, bw, bh, 1); P.big('NEWS', 3, Math.floor((bh - 7 * sy) / 2), 1, sy, 3); }, pa);
    g.fill(0, band, g.cols, 1, 4); g.put(1, band, 'HEADLINES', 3, 4); g.put(g.cols - 4, band, 'PAGE', 6, 4);
    STORIES.forEach((s0, i) => { const s = story(s0.n), y = top + i * step, text = n ? s.tag : s.head, id = 1 + i, maxw = n ? 19 : nx - 3; g.put(1, y, text.slice(0, maxw), 7, 0, false, id); for (let x = 1 + Math.min(text.length, maxw) + 1; x < nx - 1; x++) g.put(x, y, '.', 6, 0); g.put(nx, y, String(s.n), 3, 0, false, id); g.list.push({ id, x: 0, y, w: g.cols, h: 1, label: s.head + ', page ' + s.n, go: s.n }); say += s.n + ' ' + s.head + '. '; });
    g.say = say;
  }
  function item(g, s, n) {
    const head = s.head.toUpperCase(), hl = wrap(head, g.cols - 2, 3); let y = 2; for (const [t] of hl) { g.put(1, y, t, s.acc, 0, true); y += 2; }
    for (let x = 0; x < g.cols; x++) g.tile(x, y, x < 6 ? 63 : 15, s.acc, 0); y += 2; const bottom = g.rows - 4, bw = n ? g.cols - 2 : 21, lines = wrap(s.body, bw, Math.max(1, bottom - y + 1)), stand = s.body.indexOf('. ') + 1 || s.body.length;
    lines.forEach(([t, at], i) => { for (let k = 0; k < t.length; k++) { const j = (y + i) * g.cols + 1 + k; g.put(1 + k, y + i, t[k], at + k < stand ? 6 : 7, 0); } });
    if (!n) { g.pic(24, y - 1, g.cols - 24, bottom - y + 2, (P, a) => art(s.art, P, a), pa); const free = bottom - (y + lines.length + 1) + 1; if (free >= 5) { const sy = free >= 7 ? 3 : 2; g.pic(0, bottom - free + 1, 22, free, (P) => { const ns = String(s.n); P.big(ns, -1, P.h - 7 * sy, 2, sy, s.acc); }, pa); } } else { const free = g.rows - 3 - (y + lines.length + 1); if (free >= 5) g.pic(0, y + lines.length + 1, g.cols, free, (P, a) => art(s.art, P, a), pa); }
    g.say = s.head + '. ' + s.body;
  }
  function missing(g, nr, n) { g.put(1, 2, 'NO SUCH', 1, 0, true); g.put(1, 4, 'PAGE', 1, 0, true); for (let x = 0; x < g.cols; x++) g.tile(x, 6, x < 6 ? 63 : 15, 1, 0); const lines = wrap('Page ' + nr + ' is not in service. The headlines are on page 100.', g.cols - 2, 6); lines.forEach(([t], i) => g.put(1, 8 + i, t, 7, 0)); g.say = 'Page ' + nr + ' is not in service.'; }
  function build(id) {
    const key = [id, cols, rows, pa.toFixed(2), o.kit, o.lead, o.town].join('|'); if (cache.has(key)) return cache.get(key);
    const g = new Grid(cols, rows); g.id = id; const s = story(id); if (id === 100) index(g); else if (s) item(g, s, cols < 30); else missing(g, id); keys(g); cache.set(key, g); if (cache.size > 12) cache.delete(cache.keys().next().value); return g;
  }

  /* drawing */
  const glyph = (ch, x0, y0, w, h, dh) => {
    const emY = h * .86 * (dh ? 2 : 1), emX = Math.min(w * .98, h * .86 * 1.22), cy = dh === 1 ? y0 + h : dh === 2 ? y0 : y0 + h / 2;
    if (dh) { c.save(); c.beginPath(); c.rect(x0, y0, w, h); c.clip(); } c.save(); c.translate(x0 + w / 2, cy + emY * .375); c.scale(emX / 100, emY / 100); c.fillText(String.fromCharCode(ch), -50, 0); c.restore(); if (dh) c.restore();
  };
  function paint() {
    if (!W || !grid) return; c.setTransform(1, 0, 0, 1, 0, 0); const gw = cv.width, gh = cv.height, xs = [], ys = []; for (let i = 0; i <= cols; i++) xs.push(Math.round(i * gw / cols)); for (let j = 0; j <= rows; j++) ys.push(Math.round(j * gh / rows));
    c.fillStyle = rgb(pal[0]); c.fillRect(0, 0, gw, gh); c.font = '100px Sixtyfour, monospace'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    const g = grid, upto = st && st.phase === 'write' ? Math.floor(shownRows) : rows;
    for (let j = 0; j < Math.min(rows, upto); j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i, swap = hot && g.hit[k] === hot; let f = g.fg[k], b = g.bg[k]; if (swap) { const t = f; f = b; b = t; } const x0 = xs[i], y0 = ys[j], w = xs[i + 1] - x0, h = ys[j + 1] - y0;
      if (g.kind[k]) { c.fillStyle = rgb(pal[b]); c.fillRect(x0, y0, w, h); const m = g.mk[k]; if (m) { c.fillStyle = rgb(pal[f]); const mx = Math.round(x0 + w / 2), y1 = Math.round(y0 + h / 3), y2 = Math.round(y0 + h * 2 / 3), yy = [y0, y1, y2, y0 + h], xx = [x0, mx, x0 + w]; for (let s = 0; s < 6; s++) if (m & (1 << s)) c.fillRect(xx[s & 1], yy[s >> 1], xx[(s & 1) + 1] - xx[s & 1], yy[(s >> 1) + 1] - yy[s >> 1]); } continue; }
      c.fillStyle = rgb(pal[b]); c.fillRect(x0, y0, w, h); const ch = g.ch[k]; if (ch > 32) { c.fillStyle = rgb(legible(f, b)); glyph(ch, x0, y0, w, h, g.dh[k]); }
    }
  }
  const draw = () => { if (!grid) return; header(grid, label); paint(); };

  /* moving between pages: the number counts through the pages, then the new page is written from the top */
  const fmt = (v) => 'P' + String(v);
  const shownNum = () => shown;
  const finish = () => { shown = cur >= 100 && cur <= 199 ? cur : 100; st = null; shownRows = rows; hits.style.pointerEvents = ''; sync(); say.textContent = 'Page ' + cur + '. ' + (grid ? grid.say : ''); };
  function go(n, instant) {
    if (!W) { cur = n; return; } hot = 0;
    const was = shownNum(), target = n >= 100 && n <= 199 ? n : null;
    if (instant || still.matches) { cur = n; grid = build(n); label = fmt(n); buf = ''; finish(); draw(); return; }
    const steps = target === null ? 100 : (target - was + 100) % 100; st = { phase: 'seek', to: n, from: was, steps, acc: 0, hold: .16, rate: Math.max(clamp(+o.speed || 120, 10, 400), steps / 1.4) }; hits.style.pointerEvents = 'none'; wake();
  }
  const choose = (n, why) => { const s = story(n); root.dispatchEvent(new CustomEvent('mt-page', { bubbles: true, detail: { page: n, title: n === 100 ? 'Headlines' : s ? s.head : 'Not in service', by: why || 'pointer' } })); go(n); };
  const step = (d) => { const list = [100, ...STORIES.map((s) => s.n)], i = list.indexOf(st && st.phase === 'seek' ? st.to : cur); return list[(i < 0 ? 0 : i + d + list.length) % list.length]; };
  const act = (t, why) => choose(t === 'next' ? step(1) : t === 'back' ? step(-1) : t, why);
  function tick(ms) {
    beat = 0; const dt = Math.min(.05, Math.max(0, ms - last) / 1000 || .016); last = ms; if (!st) return;
    if (st.phase === 'seek') { st.acc += dt * st.rate; const at = Math.min(st.steps, Math.floor(st.acc)), v = 100 + ((st.from - 100 + at) % 100); label = fmt(v); shown = v; if (st.acc >= st.steps) { st.hold -= dt; if (st.hold <= 0) { cur = st.to; grid = build(cur); label = fmt(cur); st = { phase: 'write' }; shownRows = 0; sync(); } } }
    else if (st.phase === 'write') { shownRows += dt * rows / .55; if (shownRows >= rows) { finish(); draw(); return; } }
    draw(); if (st && near && !gone) beat = requestAnimationFrame(tick);
  }
  function wake() { if (!W || beat || !near || gone) return; last = performance.now(); beat = requestAnimationFrame(tick); }

  /* what can be pressed: one button over every headline and every coloured key, kept between pages so the keyboard stays where it was */
  function sync() {
    const g = grid, want = new Set(g.list.map((e) => e.id)); for (const [id, b] of btn) if (!want.has(id)) { if (b === document.activeElement || b.contains(document.activeElement)) root.focus({ preventScroll: true }); b.remove(); btn.delete(id); }
    for (const e of g.list) {
      let b = btn.get(e.id); if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'mt-page-one-hundred__hit'; btn.set(e.id, b); hits.append(b); b.addEventListener('click', () => act(b._go, 'pointer')); b.addEventListener('pointerenter', () => { hot = b._id; if (!st) draw(); }); b.addEventListener('pointerleave', () => { if (hot === b._id) hot = 0; if (!st) draw(); }); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) { hot = b._id; if (!st) draw(); } }); b.addEventListener('blur', () => { if (hot === b._id) hot = 0; if (!st) draw(); }); }
      b._id = e.id; b._go = e.go; if (e.key) b.dataset.key = e.key; else b.dataset.go = String(e.go); b.setAttribute('aria-label', e.label); Object.assign(b.style, { left: '0%', top: (e.y / g.rows * 100) + '%', width: '100%', height: (e.h / g.rows * 100) + '%' }); if (e.w < g.cols) Object.assign(b.style, { left: (e.x / g.cols * 100) + '%', width: (e.w / g.cols * 100) + '%' });
    }
    num.style.width = (5 / g.cols * 100) + '%'; num.style.height = (100 / g.rows) + '%';
  }

  /* typing the three digits */
  const typed = (v) => { buf = v.slice(0, 3); num.value = buf; label = buf ? 'P' + buf.padEnd(3, '-') : fmt(cur); if (buf.length === 3) { const n = +buf; buf = ''; num.value = ''; choose(n, 'keyboard'); return; } if (!st) draw(); };
  on(root, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return; const k = e.key;
    if (/^[0-9]$/.test(k)) { e.preventDefault(); typed(buf + k); } else if (k === 'Backspace' && buf) { e.preventDefault(); typed(buf.slice(0, -1)); } else if (k === 'Escape' && buf) { typed(''); }
    else { const i = k.length === 1 ? 'rgyc'.indexOf(k.toLowerCase()) : -1; if (i >= 0) { e.preventDefault(); act([100, 'next', 'back', 103][i], 'keyboard'); } }
  });
  on(num, 'input', () => typed(num.value.replace(/\D/g, '')));
  on(num, 'blur', () => { if (buf) typed(''); });

  /* the clock only moves when the minute does */
  const later = () => { clearTimeout(clock); if (gone || !near) return; const d = new Date(); clock = setTimeout(() => { if (!st) draw(); later(); }, (60 - d.getSeconds()) * 1000 - d.getMilliseconds() + 40); };

  const size = new ResizeObserver(() => {
    const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; R = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * R); cv.height = Math.round(H * R); colours(); setMode(); cache.clear();
    if (!ready) { ready = true; cur = +o.page || 100; shown = cur; grid = build(cur); label = fmt(cur); if (still.matches) finish(); else { st = { phase: 'write' }; shownRows = 0; sync(); wake(); } }
    else { grid = build(cur); if (!buf && !(st && st.phase === 'seek')) label = fmt(cur); sync(); if (st && st.phase === 'write') shownRows = Math.min(shownRows, rows); }
    draw();
  });
  const eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) { wake(); later(); } else { cancelAnimationFrame(beat); beat = 0; clearTimeout(clock); } });
  const look = new MutationObserver(() => { if (W) { colours(); draw(); } });
  document.fonts.load('100px Sixtyfour', 'Aa09').then(() => { if (gone) return; size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); document.fonts.ready.then(() => { if (!gone && W) draw(); }); });

  return {
    update(v) {
      const was = o; o = { ...o, ...v }; if (!W) return; colours(); const moved = setMode(); cache.clear(); const n = +o.page || 100;
      if (v.page !== undefined && v.page !== was.page) { go(n, true); return; } if (st) { st = null; cancelAnimationFrame(beat); beat = 0; } grid = build(cur); label = fmt(cur); finish(); draw(); if (moved) sync();
    },
    destroy() { gone = true; root.removeAttribute('tabindex'); stop.abort(); cancelAnimationFrame(beat); clearTimeout(clock); size.disconnect(); eye.disconnect(); look.disconnect(); for (const b of btn.values()) b.remove(); btn.clear(); say.textContent = ''; num.value = ''; cv.width = 0; },
  };
}
