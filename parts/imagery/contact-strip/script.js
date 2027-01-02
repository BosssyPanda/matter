let made = 0;
const NS = 'http://www.w3.org/2000/svg', FW = 360, FH = 240, PITCH = 380, LEAD = 24, SH = 350, PER = 8, ROWS = 6;
const PIC = { 'ammonite': [1600, 1200], 'arcade': [2000, 1000], 'bottles': [1600, 1200], 'brass-gears': [1600, 1200], 'crystals': [1200, 1600], 'desk-lamp': [1600, 1200], 'dunes': [2000, 1000], 'folded-cloth': [1600, 1200], 'leaf-shadow': [1200, 1600], 'peaks': [2000, 1000], 'pebbles': [1600, 1200], 'staircase': [1200, 1600], 'tube-chair': [1200, 1600] };
const ROLL = [
  ['tube-chair', .66, .6, 1.15, '', 'Tube chair, oxblood seat'], ['tube-chair', .7, .48, 2.3, '', 'Seat and back, leather'], ['tube-chair', .66, .82, 1.8, '', 'Chrome legs and shadow'], ['tube-chair', .25, .12, 1.4, '', 'Window shadow on plaster'],
  ['ammonite', .7, .5, 1.3, '', 'Ammonite, half in sand'], ['ammonite', .64, .53, 2.6, '', 'Ammonite, ribs close'], ['ammonite', .15, .7, 1.9, '', 'Sand, raking light'], ['ammonite', .93, .6, 2.2, '', 'Shell edge and shadow'],
  ['folded-cloth', .3, .3, 1.4, '', 'Wool fold, side light'], ['folded-cloth', .72, .62, 2.3, '', 'Crease, twill close'], ['folded-cloth', .5, .5, 1.05, 'soft', 'Folds, whole width'], ['folded-cloth', .18, .82, 1.7, '', 'Lower fold'],
  ['peaks', .55, .5, 1, '', 'Ridge at first light'], ['peaks', .78, .38, 2.4, '', 'Far peaks, snow'], ['peaks', .3, .75, 1.7, '', 'Dark ridge, near'], ['peaks', .45, .5, 1.4, '', 'Six layers of mist'],
  ['desk-lamp', .58, .5, 1, '', 'Desk lamp, switched on'], ['desk-lamp', .72, .38, 2.6, '', 'Lamp head'], ['desk-lamp', .62, .88, 2.2, '', 'Book in the light'], ['desk-lamp', .42, .55, 2, '', 'Lamp arm, joint'],
  ['pebbles', .5, .5, 1, '', 'Pebbles, wet, from above'], ['pebbles', .3, .35, 2.3, 'dark', 'Slate and chalk'], ['pebbles', .88, .62, 2.8, '', 'Striped pebble'],
  ['staircase', .78, .52, 2.2, '', 'Stairs, north side'], ['staircase', .35, .2, 1.8, '', 'Tower, top windows'], ['staircase', .35, .93, 1.7, '', 'Shadow on the sand'], ['staircase', .45, .42, 1.15, '', 'Tower, south-west corner'],
  ['leaf-shadow', .4, .22, 1.5, '', 'Leaf and its shadow'], ['leaf-shadow', .85, .42, 2.2, '', 'Split leaf, right edge'], ['leaf-shadow', .65, .78, 1.8, '', 'Shadow on plaster'], ['leaf-shadow', .25, .62, 2, '', 'Leaf, lower left'],
  ['crystals', .48, .2, 1.7, '', 'Quartz, tips lit from behind'], ['crystals', .45, .5, 2.4, '', 'Crystal, frosted flaw'], ['crystals', .5, .78, 1.7, '', 'Cluster, base on slate'], ['crystals', .2, .85, 2.2, '', 'Small crystal, left'],
  ['dunes', .5, .55, 1, '', 'Dunes, low sun'], ['dunes', .32, .6, 1.9, '', 'Crest, lee side in shadow'], ['dunes', .62, .85, 2.5, '', 'Wind ripples, footprints'],
  ['bottles', .5, .5, 1, '', 'Three bottles on paper'], ['bottles', .22, .55, 2.2, '', 'Amber bottle, cast shadow'], ['bottles', .78, .6, 2, '', 'Cobalt bottle'], ['bottles', .45, .2, 2.4, '', 'Bottle necks'],
  ['arcade', .5, .5, 1, '', 'Arcade, evening shadows'], ['arcade', .8, .4, 2, '', 'Arches, near end'], ['arcade', .4, .85, 1.8, '', 'Terrace, striped shadow'],
  ['brass-gears', .5, .5, 1, '', 'Gears, brass on green plate'], ['brass-gears', .76, .3, 2, '', 'Gear teeth, close'],
  [null, 0, 0, 1, 'blank', ''],
];
const XO = [40, -120, 70, -60, 110, -30], YJ = [0, 9, -11, 13, -7, 10], SK = [.35, -.22, .4, -.42, .16, -.3], TONE = [0, .02, -.015, .01, -.02, .015];
const MARKS = [{ k: 18, t: 'loop', seed: 11 }, { k: 21, t: 'cross', seed: 5 }, { k: 27, t: 'arrow', seed: 3 }, { k: 47, t: 'cross', seed: 9 }];
const seeded = (seed) => { let a = seed | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const wave = (r) => { const p = [r() * 6.3, r() * 6.3, r() * 6.3], f = [.8 + r() * .5, 2 + r() * .8, 5 + r() * 1.6]; return (t) => Math.sin(t * f[0] + p[0]) * .5 + Math.sin(t * f[1] + p[1]) * .3 + Math.sin(t * f[2] + p[2]) * .2; };
const spline = (P) => { const out = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(i - 1, 0)], b = P[i], c = P[i + 1], d = P[Math.min(i + 2, P.length - 1)], m = Math.max(3, Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 8)); for (let j = 0; j < m; j++) { const t = j / m, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((k) => .5 * (2 * b[k] + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t3))); } } out.push(P[P.length - 1]); return out; };
const even = (Q, ds) => { const out = [Q[0]]; let need = ds; for (let i = 1; i < Q.length; i++) { let x0 = Q[i - 1][0], y0 = Q[i - 1][1]; const x1 = Q[i][0], y1 = Q[i][1]; let len = Math.hypot(x1 - x0, y1 - y0); while (len >= need && len > 0) { const t = need / len; x0 += (x1 - x0) * t; y0 += (y1 - y0) * t; out.push([x0, y0]); len -= need; need = ds; } need -= len; } return out; };
const fx = (p) => p[0].toFixed(1) + ',' + p[1].toFixed(1);
const smooth = (pts) => { let s = ''; for (let i = 1; i < pts.length - 1; i++) s += 'Q' + fx(pts[i]) + ' ' + fx([(pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2]); return s + 'L' + fx(pts[pts.length - 1]); };
/** One stroke of a fat grease pencil: three streaks of wax side by side, pressure that rises and falls, skips where the paper was dry. Returns the shapes to fill and the centre line. */
const stroke = (P, w, r, dense) => {
  const Q = even(dense ? P : spline(P), 6), n = Q.length; if (n < 5) return null; const L = (n - 1) * 6, A = wave(r), B = wave(r), D = [wave(r), wave(r), wave(r)], runs = [[], [], []], cur = [null, null, null], cut = [-.44, -.86, -.42];
  for (let i = 0; i < n; i++) {
    const a = Q[Math.max(i - 1, 0)], b = Q[Math.min(i + 1, n - 1)], tx = b[0] - a[0], ty = b[1] - a[1], m = Math.hypot(tx, ty) || 1, nx = -ty / m, ny = tx / m, s = i * 6, c = Q[i];
    const W = w * (.84 + .3 * A(s / 120)) * (.62 + .38 * Math.min(1, s / (w * 2.4))) * (.3 + .7 * Math.pow(Math.min(1, (L - s) / Math.max(90, L * .12)), .6));
    for (let k = 0; k < 3; k++) {
      if (D[k](s / 80 + k * 7) < cut[k]) { cur[k] = null; continue; }
      if (!cur[k]) { cur[k] = { l: [], r: [] }; runs[k].push(cur[k]); }
      const off = (k - 1) * .34 + B(s / 70 + k * 3) * .04, hw = .2 * (.9 + .25 * B(s / 50 + k * 5)), j = W * .09;
      cur[k].l.push([c[0] + nx * W * (off - hw) + (r() - .5) * j, c[1] + ny * W * (off - hw) + (r() - .5) * j]); cur[k].r.push([c[0] + nx * W * (off + hw) + (r() - .5) * j, c[1] + ny * W * (off + hw) + (r() - .5) * j]);
    }
  }
  const paths = runs.map((list) => list.map((u) => (u.l.length < 3 ? '' : 'M' + fx(u.l[0]) + smooth(u.l) + 'L' + fx(u.r[u.r.length - 1]) + smooth(u.r.slice().reverse()) + 'Z')).join(''));
  return { paths, centre: 'M' + Q.map(fx).join('L'), len: L * 1.04, w };
};
const loopPts = (cx, cy, a, b, r) => { const wa = wave(r), wb = wave(r), wc = wave(r), pts = [], N = 260, t0 = -2.3 + (r() - .5) * .9, turn = 6.283 * (1.085 + r() * .035), ex = 3.4 + r() * 1.1, drift = (r() < .5 ? -1 : 1) * (.028 + r() * .02), rot = (r() - .5) * .08, shear = (r() - .5) * .08, cs = Math.cos(rot), sn = Math.sin(rot); for (let i = 0; i <= N; i++) { const u = i / N, t = t0 + u * turn, c = Math.cos(t), s = Math.sin(t), px = Math.sign(c) * Math.pow(Math.abs(c), 2 / ex), py = Math.sign(s) * Math.pow(Math.abs(s), 2 / ex), flick = u > .95 ? 1 + (u - .95) * 1.1 : 1, k = (1 + drift * u) * flick * (1 + .02 * wc(t * 2.4)), x = a * px * k * (1 + .05 * wa(t * .9)) + shear * b * py, y = b * py * k * (1 + .06 * wb(t * .8)); pts.push([cx + x * cs - y * sn, cy + x * sn + y * cs]); } return pts; };

export function mount(root, options = {}) {
  let o = { roll: '31', tilt: 2.5, size: 100, press: 100, ...options }, W = 0, H = 0, cur = -1, tab = 18, hx = 0, hy = 0, now = null, kbd = false, drag = null, gone = false, shutAt = 0;
  const id = ++made, q = (k) => root.querySelector('.mt-contact-strip__' + k), sheet = q('sheet'), say = q('say'), prev = q('step--prev'), next = q('step--next'), back = q('back'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), strips = [], cells = [], pencils = [], timers = [], picks = {}, P = [], A = [];
  const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = 'mt-contact-strip__' + cls; if (parent) parent.append(e); return e; };
  const sv = (tag, at, parent) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (parent) parent.append(e); return e; };
  const lab = (k) => (Math.floor(k / 2) + 3) + (k % 2 ? 'A' : ''), roll = () => String(o.roll).slice(0, 8), wait = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); };
  const small = (p) => '/assets/pictures/' + p + '-800.webp', full = (p) => '/assets/pictures/' + p + '.webp', ms = (v) => (still.matches ? 0 : v);

  /* the pencil */
  const ink = (svg, st, k, anim, delay) => {
    if (!st) return; const g = sv('g', { class: k === cur ? 'is-cur' : '' }, svg); g.dataset.k = k; for (const d of st.paths) if (d) sv('path', { d }, g);
    if (!anim || still.matches) return g; let defs = svg.querySelector('defs'); if (!defs) { defs = sv('defs', {}, svg); svg.prepend(defs); }
    const mid = 'mtcs' + id + 'm' + (++made), mask = sv('mask', { id: mid, maskUnits: 'userSpaceOnUse', x: -400, y: -400, width: 4200, height: 1200 }, defs), line = sv('path', { d: st.centre, class: 'mt-contact-strip__reveal' }, mask);
    line.style.strokeWidth = st.w * 3.6 + 'px'; line.style.strokeDasharray = st.len + ' ' + st.len; line.style.strokeDashoffset = st.len; g.setAttribute('mask', 'url(#' + mid + ')'); void root.offsetWidth;
    line.style.transition = 'stroke-dashoffset ' + Math.round(300 + st.len * .55) + 'ms cubic-bezier(.45, .05, .3, 1) ' + delay + 'ms'; line.style.strokeDashoffset = 0;
    wait(() => { g.removeAttribute('mask'); mask.remove(); }, delay + 300 + st.len * .55 + 80); return g;
  };
  const weight = (pick) => (pick ? 9 : 17) * o.press / 100;
  const circle = (j, r, pick) => { const x0 = LEAD + j * PITCH; return stroke(loopPts(x0 + FW / 2, 175, FW / 2 + 14 + r() * 8, 156 + r() * 6, r), weight(pick), r, true); };
  const cross = (j, r) => { const x0 = LEAD + j * PITCH, e = () => (r() - .5) * 16; return [stroke([[x0 - 6 + e(), 52 + e()], [x0 + FW / 2 + e() * 2, 175 + e()], [x0 + FW + 8 + e(), 300 + e()]], weight() * .95, r), stroke([[x0 + FW + 6 + e(), 48 + e()], [x0 + FW / 2 + e() * 2, 172 + e()], [x0 - 10 + e(), 304 + e()]], weight() * .95, r)]; };
  const arrow = (j, r) => { const x0 = LEAD + j * PITCH + 24, sx = x0 - 150, sy = -125, ex = x0 + 6, ey = 52, dx = ex - sx, dy = ey - sy, m = Math.hypot(dx, dy), a = Math.atan2(dy, dx), h = 74, at = (ang) => [ex + Math.cos(a + ang) * h * (.9 + r() * .2), ey + Math.sin(a + ang) * h * (.9 + r() * .2)]; return [stroke([[sx, sy], [sx + dx * .5 - dy / m * 22, sy + dy * .5 + dx / m * 22], [ex, ey]], weight() * 1.05, r), stroke([at(2.55), [ex + 3, ey - 2], at(-2.55)], weight() * 1.0, r)]; };
  const make = (m, anim, delay) => { const svg = pencils[m.k / PER | 0], r = seeded(m.seed), j = m.k % PER; if (m.t === 'loop') return [ink(svg, circle(j, r, m.pick), m.k, anim, delay)]; return (m.t === 'cross' ? cross(j, r) : arrow(j, r)).map((s, i) => ink(svg, s, m.k, anim, delay + i * 260)); };
  const art = (svg, list) => { svg.replaceChildren(); for (const st of list) if (st) for (const d of st.paths) if (d) sv('path', { d }, svg); };
  const marks = () => { for (const s of pencils) s.replaceChildren(); for (const m of MARKS) make(m, false, 0); for (const k in picks) for (const e of picks[k]) e.g = make({ k: +k, t: 'loop', seed: e.seed, pick: true }, false, 0)[0]; };

  /* the sheet */
  const build = () => {
    const rs = seeded(77);
    for (let i = 0; i < ROWS; i++) {
      const strip = el('div', 'strip', sheet); strip.style.setProperty('--tone', TONE[i]); strips.push(strip);
      const holes = sv('svg', { class: 'mt-contact-strip__holes', width: 3064, height: SH, 'aria-hidden': 'true', focusable: 'false' }, strip), defs = sv('defs', {}, holes), pat = sv('pattern', { id: 'mtcs' + id + 'h' + i, width: 47.5, height: 18, patternUnits: 'userSpaceOnUse', x: rs() * 40 }, defs); sv('rect', { x: 9, y: 0, width: 28, height: 18, rx: 4, fill: 'currentColor' }, pat);
      for (const y of [8, 324]) { const g = sv('g', { transform: 'translate(0,' + y + ')' }, holes); sv('rect', { x: 0, y: 0, width: 3064, height: 18, fill: 'url(#mtcs' + id + 'h' + i + ')' }, g); }
      const reel = el('ol', 'reel', strip); reel.setAttribute('aria-label', 'Strip ' + (i + 1));
      for (let j = 0; j < PER; j++) {
        const k = i * PER + j, [pic, x, y, z, look, cap] = ROLL[k], cell = el('li', 'cell', reel), btn = el('button', 'frame', cell);
        cell.style.left = LEAD + j * PITCH + 'px'; btn.type = 'button'; btn.dataset.k = k; btn.tabIndex = k === tab ? 0 : -1; btn.setAttribute('aria-label', lab(k) + (cap ? ', ' + cap : ', unexposed')); if (look) btn.dataset.look = look;
        let img = null;
        if (pic) { const [iw, ih] = PIC[pic], s = Math.max(FW / iw, FH / ih) * z, w = iw * s, h = ih * s; img = document.createElement('img'); img.alt = ''; img.decoding = 'async'; img.draggable = false; img.style.width = w + 'px'; img.style.height = h + 'px'; img.style.left = Math.max(FW - w, Math.min(0, FW / 2 - x * w)) + 'px'; img.style.top = Math.max(FH - h, Math.min(0, FH / 2 - y * h)) + 'px'; img.addEventListener('load', () => img.classList.add('is-in')); img.src = small(pic); if (img.complete && img.naturalWidth) img.classList.add('is-in'); btn.append(img); }
        for (const [cls, t] of [['tl', roll()], ['tr', lab(k)], ['bl', lab(k) + (cap ? '  ' + cap : '')]]) { const e = el('span', cls, cell); e.dataset.t = t; e.setAttribute('aria-hidden', 'true'); }
        cells.push({ cell, btn, img, pic, hi: false });
      }
      pencils.push(sv('svg', { class: 'mt-contact-strip__pencil', width: 3064, height: SH, 'aria-hidden': 'true', focusable: 'false' }, strip));
    }
    for (let n = 0; n < 16; n++) { const c = cells[Math.floor(rs() * 47)], e = el('i', 'speck', c.cell), d = 2 + rs() * 4; e.style.width = e.style.height = d + 'px'; e.style.left = 6 + rs() * 340 + 'px'; e.style.top = 60 + rs() * 230 + 'px'; }
    for (const [i, x] of [[1, 1240], [4, 2330]]) { const e = el('i', 'scratch', strips[i]); e.style.left = x + 'px'; e.style.transform = 'rotate(' + (rs() - .5) * .8 + 'deg)'; }
  };
  const place = () => { const t = o.tilt * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); for (let i = 0; i < ROWS; i++) { const bx = XO[i] - 1540, by = (i - 2.5) * 405 + YJ[i] - 175; P[i] = [bx * c - by * s, bx * s + by * c]; A[i] = o.tilt + SK[i]; strips[i].style.transform = 'translate(' + P[i][0].toFixed(1) + 'px,' + P[i][1].toFixed(1) + 'px) rotate(' + A[i].toFixed(3) + 'deg)'; } };
  const pt = (i, x, y) => { const a = A[i] * Math.PI / 180; return [P[i][0] + x * Math.cos(a) - y * Math.sin(a), P[i][1] + x * Math.sin(a) + y * Math.cos(a)]; };
  const mid = (k) => pt(k / PER | 0, LEAD + (k % PER) * PITCH + FW / 2, SH / 2);
  const home0 = () => { const a = pt(2, LEAD + 3.6 * PITCH, SH + 27), b = pt(3, LEAD + 3.6 * PITCH, -27); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };

  /* the camera: one transform of the whole sheet */
  const restScale = () => { const k = Math.max(2.3, Math.min(4.6, W / 330)); let s = Math.min(W / (PITCH * k), H / 640); s = Math.max(s, H / 2050); return Math.max(s * o.size / 100, H / 2150, W / 3200); };
  const openScale = () => Math.max(.3, Math.min(W * .84 / FW, H * .68 / FH));
  const cam = (cx, cy, s, rot) => { const r = rot * Math.PI / 180, c = Math.cos(r), sn = Math.sin(r); return { tx: W / 2 - s * (c * cx - sn * cy), ty: H / 2 - s * (sn * cx + c * cy), rot, s }; };
  const css = (m, dx) => 'translate(' + (m.tx + (dx || 0)).toFixed(2) + 'px,' + m.ty.toFixed(2) + 'px) rotate(' + m.rot.toFixed(3) + 'deg) scale(' + m.s.toFixed(4) + ')';
  const show = (m, t, dx) => { now = m; sheet.style.transitionDuration = ms(t) + 'ms'; sheet.style.transform = css(m, dx); };
  const homeCam = () => cam(hx, hy, restScale(), 0), openCam = (k) => { const c = mid(k); return cam(c[0], c[1], openScale(), -A[k / PER | 0]); };
  const fit = () => { if (!W) return; show(cur >= 0 ? openCam(cur) : homeCam(), 0); };
  const see = (k) => { const c = mid(k), s = restScale(), dx = c[0] - hx, dy = c[1] - hy, lx = W * .32 / s, ly = H * .3 / s; if (Math.abs(dx) > lx || Math.abs(dy) > ly) { hx += dx - Math.max(-lx, Math.min(lx, dx)); hy += dy - Math.max(-ly, Math.min(ly, dy)); } };

  /* states */
  const text = (k) => lab(k) + (ROLL[k][5] ? ', ' + ROLL[k][5] : ', unexposed');
  const hi = (k) => { for (let d = -2; d <= 2; d++) { const c = cells[k + d]; if (c && c.img && !c.hi) { c.hi = true; c.img.src = full(c.pic); } } };
  const setCur = (k) => { for (const g of root.querySelectorAll('.mt-contact-strip__pencil g')) g.classList.toggle('is-cur', +g.dataset.k === k); cells.forEach((c, i) => { c.cell.classList.toggle('is-cur', i === k); c.cell.inert = k >= 0 && i !== k; }); };
  const roving = (k) => { tab = k; cells.forEach((c, i) => { c.btn.tabIndex = i === k ? 0 : -1; }); };
  const ping = (name, k) => root.dispatchEvent(new CustomEvent(name, { bubbles: true, detail: { index: k, label: lab(k), caption: ROLL[k][5], picture: ROLL[k][0] ? full(ROLL[k][0]) : '' } }));
  const pencilOn = (k, delay) => { const list = picks[k] || (picks[k] = []); let e; if (list.length < 2) { e = { seed: k * 13 + list.length * 7 + 5 }; list.push(e); } else { e = list[list.length - 1]; if (e.g) e.g.remove(); } e.g = make({ k, t: 'loop', seed: e.seed, pick: true }, true, delay)[0]; };
  function open(k, first) {
    k = Math.max(0, Math.min(ROLL.length - 1, k)); const had = cur >= 0, focus = root.contains(root.ownerDocument.activeElement) && kbd; cur = k; roving(k); root.setAttribute('data-open', ''); setCur(k); hi(k); show(openCam(k), had ? 700 : 950); pencilOn(k, had ? 250 : 420); say.textContent = text(k) + ', ' + (k + 1) + ' of ' + ROLL.length; ping('mt-choose', k); if (focus || first) cells[k].btn.focus({ preventScroll: true });
  }
  function shut() {
    if (cur < 0) return; const k = cur, focus = kbd; cur = -1; shutAt = performance.now(); root.removeAttribute('data-open'); setCur(-1); see(k); show(homeCam(), 950); say.textContent = ''; ping('mt-close', k); if (focus) cells[k].btn.focus({ preventScroll: true });
  }
  const go = (d) => { if (cur < 0) return; const k = Math.max(0, Math.min(ROLL.length - 1, cur + d)); if (k !== cur) open(k); else show(openCam(cur), 500); };

  /* input */
  const on = (t, k, f, opt) => t.addEventListener(k, f, { signal: stop.signal, ...opt });
  on(root, 'click', (e) => { const b = e.target.closest && e.target.closest('.mt-contact-strip__frame'); if (b && cur < 0 && performance.now() - shutAt > 450) open(+b.dataset.k, false); });
  on(prev, 'click', () => go(-1)); on(next, 'click', () => go(1)); on(back, 'click', shut);
  on(root, 'pointerdown', (e) => { kbd = false; if (cur < 0 || e.button || (e.target.closest('button') && !e.target.closest('.mt-contact-strip__frame'))) return; drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, on: e.target.closest('.mt-contact-strip__cell.is-cur') !== null, id: e.pointerId, far: false }; });
  on(root, 'pointermove', (e) => { if (!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x; if (!drag.far && (Math.abs(dx) > 8 || Math.abs(e.clientY - drag.y) > 8)) { if (Math.abs(dx) < Math.abs(e.clientY - drag.y) * 1.2) { drag = null; return; } drag.far = true; try { root.setPointerCapture(e.pointerId); } catch (x) { void x; } } if (drag.far) { drag.dx = dx; const edge = (dx > 0 && cur === 0) || (dx < 0 && cur === ROLL.length - 1); show(now, 0, edge ? dx * .3 : dx); } });
  const lift = (e) => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if (d.far) { const v = d.dx / Math.max(1, e.timeStamp - d.t); if (d.dx < -Math.min(70, W * .12) || v < -.45) go(1); else if (d.dx > Math.min(70, W * .12) || v > .45) go(-1); else show(now, 450); } else if (e.type === 'pointerup' && !d.on) shut(); else if (e.type === 'pointercancel') show(now, 450); };
  on(root, 'pointerup', lift); on(root, 'pointercancel', lift);
  on(root, 'focusin', (e) => { root.scrollLeft = 0; root.scrollTop = 0; const b = e.target.closest && e.target.closest('.mt-contact-strip__frame'); if (b && cur < 0) { const k = +b.dataset.k; roving(k); if (kbd) { see(k); show(homeCam(), 600); } } });
  on(root, 'scroll', () => { root.scrollLeft = 0; root.scrollTop = 0; });
  on(root.ownerDocument, 'keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const inside = root.contains(e.target), free = e.target === root.ownerDocument.body || e.target === root.ownerDocument.documentElement; kbd = true;
    if (cur >= 0) { if (!inside && !free) return; const key = e.key; if (key === 'Escape') shut(); else if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'PageDown') go(key === 'ArrowDown' ? PER : 1); else if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp') go(key === 'ArrowUp' ? -PER : -1); else if (key === 'Home') go(-cur); else if (key === 'End') go(ROLL.length); else return; e.preventDefault(); return; }
    const b = inside && e.target.closest && e.target.closest('.mt-contact-strip__frame'); if (!b) return; const k = +b.dataset.k, key = e.key, to = key === 'ArrowRight' ? k + 1 : key === 'ArrowLeft' ? k - 1 : key === 'ArrowDown' ? k + PER : key === 'ArrowUp' ? k - PER : key === 'Home' ? 0 : key === 'End' ? ROLL.length - 1 : -1; if (to < 0 || to >= ROLL.length) return; e.preventDefault(); roving(to); see(to); show(homeCam(), 600); cells[to].btn.focus({ preventScroll: true });
  });
  on(root.ownerDocument, 'pointerdown', () => { kbd = false; }, { capture: true });

  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || !h || (w === W && h === H)) return; W = w; H = h; fit(); });
  const texts = () => { for (let k = 0; k < cells.length; k++) cells[k].cell.querySelector('.mt-contact-strip__tl').dataset.t = roll(); };
  build(); place(); [hx, hy] = home0(); marks();
  art(prev.querySelector('svg'), [stroke([[6, 38], [46, 30], [88, 35], [118, 33]], 15, seeded(21)), stroke([[92, 6], [119, 33], [90, 62]], 14, seeded(22))]);
  art(next.querySelector('svg'), [stroke([[6, 38], [46, 30], [88, 35], [118, 33]], 15, seeded(31)), stroke([[92, 6], [119, 33], [90, 62]], 14, seeded(32))]);
  art(back.querySelector('svg'), [stroke([[12, 11], [36, 36], [60, 61]], 14, seeded(41)), stroke([[60, 10], [35, 35], [10, 60]], 14, seeded(42))]);
  size.observe(root); W = root.clientWidth; H = root.clientHeight; if (W && H) fit();
  return {
    update(v) { const was = { ...o }; o = { ...o, ...v }; if (o.tilt !== was.tilt) place(); if (o.roll !== was.roll) texts(); if (o.press !== was.press) marks(); if (W) fit(); },
    destroy() { gone = true; stop.abort(); size.disconnect(); for (const t of timers) clearTimeout(t); sheet.replaceChildren(); sheet.removeAttribute('style'); root.removeAttribute('data-open'); say.textContent = ''; for (const b of [prev, next, back]) b.querySelector('svg').replaceChildren(); strips.length = cells.length = pencils.length = 0; },
  };
}
