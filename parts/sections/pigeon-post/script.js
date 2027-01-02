export function mount(root, options = {}) {
  let o = { items: 'Text, Mail, Link, Print', done: 'Sent', copied: 'Copied', shown: 'Names', beats: 4, ...options }, W = 0, H = 0, R = 1, Q = [], wires = [], clock = 0, last = 0, beat = 0, near = true, gone = false, hot = -1, K = {}, G = { per: 1, cw: 0, rh: 0, rows: 1, u: 1, pad: 0 }, todo = [];
  const cv = root.querySelector('canvas'), c = cv.getContext('2d'), row = root.querySelector('.mt-pigeon-post__row'), say = root.querySelector('.mt-pigeon-post__say'), still = matchMedia('(prefers-reduced-motion: reduce)'), pr = document.createElement('canvas').getContext('2d', { willReadFrequently: true }), timers = new Set(), n = (v) => v.toFixed(1), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t), list = (s) => String(s).split(',').map((v) => v.trim()).filter(Boolean).slice(0, 6);
  const FACE = [1, -1, 1, 1, -1, -1], ZX = [1, .95, 1.04, .97, 1, .94], ZY = [1.2, 1.1, 1.28, 1.15, 1.22, 1.12], TAG = [.1, -.12, .16, -.05, .12, -.14], PT = [1, .86, 1.12, .94, 1, .9], LEAN = [0, -.025, .03, 0, -.02, .02], M = 80;
  const P = (d) => new Path2D(d), S = {
    body: P('M-46 -24C-52 -50 -30 -74 0 -76C22 -77 40 -68 46 -50C52 -32 42 -12 16 -9C-8 -6 -38 -8 -46 -24Z'),
    tail: P('M-34 -54L-74 -42L-67 -35L-75 -29L-66 -23L-71 -15L-36 -20Z'),
    neck: P('M8 -62C8 -82 18 -94 32 -99C46 -102 54 -90 53 -78C52 -68 50 -58 46 -48Z'),
    patch: P('M30 -84C46 -84 58 -76 58 -62C58 -50 46 -44 32 -47C18 -50 10 -58 14 -68C17 -78 22 -84 30 -84Z'),
    tail2: P('M-34 -54L-72 -43L-64 -34L-74 -27L-67 -16L-36 -20Z'),
    fold: P('M16 -66C36 -60 32 -34 0 -25C-22 -19 -50 -25 -63 -31C-44 -43 -28 -62 16 -66Z'),
    beak: P('M12 -21C20 -21 27 -18 32 -14.5C27 -12 19 -11 12 -12Z'),
    tag: P('M-11 0L11 0L11 30L-11 30Z'),
    spikes: P('M42 -66L57 -63L46 -56ZM48 -50L62 -44L48 -39ZM38 -30L52 -24L38 -19ZM-44 -58L-56 -62L-44 -48Z'),
  };
  S.wing = (() => { const p = new Path2D(), t = [[88, -6], [80, 5], [66, 13], [50, 18], [34, 20], [18, 19], [4, 13]]; p.moveTo(0, -13); p.bezierCurveTo(24, -25, 60, -21, 88, -6); for (let i = 1; i < t.length; i++) { const a = t[i - 1], b = t[i]; p.quadraticCurveTo((a[0] + b[0]) / 2 - 3, (a[1] + b[1]) / 2 - 7, b[0], b[1]); } p.closePath(); return p; })();
  /* colours */
  const lum = (s) => { pr.clearRect(0, 0, 1, 1); pr.fillStyle = s; pr.fillRect(0, 0, 1, 1); const d = pr.getImageData(0, 0, 1, 1).data, f = (v) => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, r = f(d[0]), g = f(d[1]), b = f(d[2]), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s2 = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return .2104542553 * l + .793617785 * m - .0040720468 * s2; };
  const colours = () => { const e = document.createElement('i'); root.append(e); const g = (v) => { e.style.color = v; return getComputedStyle(e).color; }, rel = (col, rest) => ['oklch(from', col, rest].join(' '), ground = g('var(--ground)'); let bird = g('var(--bird)'); const lg = lum(ground); if (Math.abs(lg - lum(bird)) < .3) bird = g(rel('var(--bird)', (lg > .58 ? .2 : .88) + ' c h)')); K = { ground, bird, patch: g('var(--patch)'), paper: g('var(--paper)'), ink: g('var(--ink)'), wing: g(rel(bird, 'calc(l + clamp(-.09, (.5 - l) * 1000, .09)) c h)')), far: g(rel(bird, 'calc(l - clamp(-.07, (.5 - l) * 1000, .07)) c h)')), foot: g(rel(ground, 'calc(l + .22 * clamp(-1, (.5 - l) * 1000, 1)) calc(c * 1.1) h)')) }; e.remove(); };
  /* the birds and their words */
  const txt = (q) => q.word === 1 ? o.done : q.word === 2 ? o.copied : q.word === 3 ? 'Not ' + String(o.copied).toLowerCase() : q.name;
  function build() {
    row.replaceChildren(); Q = []; todo.length = 0; timers.forEach(clearTimeout); timers.clear(); const names = list(o.items); if (!names.length) names.push('Share');
    names.forEach((name, i) => { const b = document.createElement('button'), sp = document.createElement('span'); b.type = 'button'; b.setAttribute('aria-label', name); b.append(sp); b.addEventListener('click', () => press(i)); b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hot = i; wake(); } }); b.addEventListener('pointerleave', () => { if (hot === i) { hot = -1; wake(); } }); b.addEventListener('focus', () => { if (b.matches(':focus-visible')) { hot = i; wake(); } }); b.addEventListener('blur', () => { if (hot === i) { hot = -1; wake(); } }); row.append(b);
      Q.push({ i, name, b, sp, link: /link|copy|url|address/i.test(name), face: FACE[i], zx: ZX[i], zy: ZY[i], tagA: TAG[i], pt: PT[i], lean: LEAN[i], word: 0, res: 0, tok: 0, waiting: false }); }); Q.forEach(reset);
  }
  function reset(q) { Object.assign(q, { ph: 'rest', ft: 0, ox: 0, oxT: 0, oy: 0, hop: null, p: 0, pv: 0, sq: 0, sqv: 0, sw: 0, swv: 0, hf: q.face, look: q.face, calm: 0, pop: 0, popv: 0, tag: q.word ? 0 : 1, ld: 1, on: true, rot: 0, dx: q.x || 0, dy: q.y || 0, th: 0, th2: 0, fold: true, carry: 0, dip: 0, away: false, fl: 0 }); }
  function layWord(q) {
    const t = txt(q); q.sp.textContent = t; pr.font = '800 100px "Science Gothic"'; const m = pr.measureText('Mlkg'), asc = m.actualBoundingBoxAscent || 72, desc = m.actualBoundingBoxDescent || 20, fa = m.fontBoundingBoxAscent || 90, fd = m.fontBoundingBoxDescent || 25, yb = (100 - fa - fd) / 2 + fa, ih = asc + desc, abl = 0, wide = (k) => { q.sp.style.fontVariationSettings = '"wdth" ' + k.toFixed(1) + ', "wght" 860'; return Math.max(8, q.sp.offsetWidth); }, sy = Math.min(q.maxH / ih, ...Q.map((e) => { const word = e.sp.textContent, set = e.sp.style.fontVariationSettings; e.sp.textContent = txt(e); e.sp.style.fontVariationSettings = '"wdth" 50, "wght" 860'; const v = e.colW / Math.max(8, e.sp.offsetWidth); e.sp.textContent = word; e.sp.style.fontVariationSettings = set; return v > 0 ? v : 9; })), sx = sy; let lo = 50, hi = 135; if (wide(hi) * sx <= q.colW) lo = hi; else for (let k = 0; k < 9; k++) { const mid = (lo + hi) / 2; if (wide(mid) * sx <= q.colW) lo = mid; else hi = mid; } const iw = wide(lo); /* the letters themselves get wider or narrower, nothing is squeezed */
    Object.assign(q, { wx: q.cx - iw * sx / 2 + abl * sx - q.bl, wy: q.wordBottom - q.bt, wsx: sx, wsy: sy, wdown: yb + desc, wh: ih * sy }); q.sp.style.transform = 'translate(' + n(q.wx) + 'px, ' + n(q.wy) + 'px) scale(' + sx.toFixed(4) + ', ' + (sy * (1 + q.pop * .14)).toFixed(4) + ') translate(0, ' + n(-q.wdown) + 'px)';
  }
  /* the space: rows of pigeons, each on its own wire */
  function lay() {
    const N = Q.length, per = W < 520 && N > 2 ? Math.ceil(N / 2) : N, rows = Math.ceil(N / per), rh = H / rows, cw = W / per, pad = rh * .045, u = Math.min(cw * .78 / 128, rh * .72 / 208); G = { per, cw, rh, rows, u, pad }; wires = [];
    for (let r = 0; r < rows; r++) { const items = Q.slice(r * per, (r + 1) * per), x0 = (W - items.length * cw) / 2, top = r * rh, maxWord = rh - 2 * pad - 140 * u - 82 * u - rh * .02, want = Math.max(rh * .17, maxWord);
      items.forEach((q, j) => { q.row = r; q.cx = x0 + cw * (j + .5); q.colW = cw * .86; q.s = u; q.x = q.cx; q.pw = 122 * u * q.zx; q.maxH = want; q.bl = q.cx - cw * .48; q.top = top; q.wordBottom = top + rh - pad; });
      let tall = 0; items.forEach((q) => { q.bt = top; q.bl = q.cx - cw * .48; layWord(q); tall = Math.max(tall, q.wh); }); const left = Math.max(0, want - tall), wireY = top + pad + left * .5 + 140 * u, bottom = top + rh - pad - left * .5;
      items.forEach((q) => { q.wire = wireY; q.wordBottom = bottom; q.maxH = want; q.bt = wireY - 112 * u * q.zy; q.bl = q.cx - cw * .48; q.top = q.bt; layWord(q); const bh = bottom - q.bt; Object.assign(q.b.style, { left: n(q.bl) + 'px', top: n(q.bt) + 'px', width: n(cw * .96) + 'px', height: n(bh) + 'px' }); });
      const base = (x) => wireY + (x / W - .5) * rh * .02 + Math.sin(Math.PI * clamp(x / W, 0, 1)) * rh * .012, dx = (W + 60) / (M - 1); wires.push({ r, base, dx, y: new Float32Array(M), v: new Float32Array(M), t: new Float32Array(M), items }); }
    wires.forEach((w) => { for (let i = 0; i < M; i++) w.t[i] = w.y[i] = w.base(i * w.dx - 30); w.v.fill(0); });
    Q.forEach((q) => { q.dx = q.x; q.dy = q.wire; });
  }
  const wireAt = (q, x) => { const w = wires[q.row], f = clamp((x + 30) / w.dx, 0, M - 1.001), i = Math.floor(f); return mix(w.y[i], w.y[i + 1], f - i); };
  const slope = (q, x) => (wireAt(q, x + 6) - wireAt(q, x - 6)) / 12;
  const targets = () => wires.forEach((w) => { for (let i = 0; i < M; i++) w.t[i] = w.base(i * w.dx - 30); for (const q of w.items) { const ld = q.ld; if (ld < .01) continue; const x = q.x + q.ox, sag = 30 * q.s * ld, span = q.pw * .62; for (let i = 0; i < M; i++) { const a = Math.abs(i * w.dx - 30 - x) / span; if (a < 1) w.t[i] += sag * .5 * (1 + Math.cos(Math.PI * a)); } } });
  /* time line of one flight */
  const TL = () => { const A = .34, E = .3 + o.beats * .2, Y = .3, Rt = 1; return { A, E, Y, Rt, T2: A + E, T3: A + E + Y, T4: A + E + Y + Rt }; };
  const bez = (a, b, c2, t) => { const m = 1 - t; return [m * m * a[0] + 2 * m * t * b[0] + t * t * c2[0], m * m * a[1] + 2 * m * t * b[1] + t * t * c2[1]]; };
  function path(q, ft) {
    const { A, E, T2, T3, T4 } = TL(), k = q.face, hp = 110 * q.s * q.zy, cw = G.cw, y0 = q.fy0, x0 = q.fx0, out = [k > 0 ? W + hp * 1.3 : -hp * 1.3, y0 - hp * 2.3], from = [k > 0 ? -hp * 1.3 : W + hp * 1.3, y0 - hp * 2.1];
    if (ft < A) return [x0, y0]; if (ft < T2) return bez([x0, y0], [x0 + k * cw * .3, y0 - hp * 1.5], out, Math.pow((ft - A) / E, 1.55)); if (ft < T3) return out;
    return bez(from, [q.x - k * cw * .3, y0 - hp * .9], [q.x, wireAt(q, q.x)], 1 - Math.pow(1 - Math.min(1, (ft - T3) / (T4 - T3)), 2.1));
  }
  function flight(q) {
    const { A, E, T2, T3, T4 } = TL(), ft = q.ft, k = q.face, hp = 110 * q.s * q.zy; let th = -126, th2 = -110, fold = false, rot = 0;
    const pos = path(q, ft), nx = path(q, Math.min(T4, ft + .03)), vx = nx[0] - pos[0], vy = nx[1] - pos[1], beta = clamp(Math.atan2(vy, Math.abs(vx) + .001), -.9, .9);
    if (ft < A) { const u = ft / A; fold = true; q.p = ease(Math.min(1, u * 1.6)); q.sq = Math.sin(Math.PI * Math.min(1, u * 1.05)) * .9; q.dip = Math.sin(Math.PI * clamp((ft - .03) / .27, 0, 1)) * .55; q.carry = ft < .12 ? 0 : clamp((ft - .12) / .16, 0, 1); q.tag = ft < .12 ? 1 : 0; }
    else if (ft < T2) { const u = (ft - A) / E, ph = 2 * Math.PI * 5.2 * (ft - A); th = -28 - 98 * Math.cos(ph); th2 = -28 - 98 * Math.cos(ph + .7); q.p = mix(1, .15, clamp((ft - A) / .3, 0, 1)); q.sq = Math.max(0, .5 - (ft - A) * 5); q.dip = 0; q.carry = 1; q.tag = 0; pos[1] -= Math.max(0, Math.sin(ph)) * hp * .04 * (1 - u); rot = k * beta * .8; }
    else if (ft < T3) { q.carry = 1; }
    else { const u = (ft - T3) / (T4 - T3), ph = 2 * Math.PI * 3.6 * (ft - T3), fl = clamp((u - .72) / .28, 0, 1); th = mix(-28 - 98 * Math.cos(ph), -112 + Math.sin(ph * 2) * 7, ease(fl)); th2 = mix(-28 - 98 * Math.cos(ph + .7), -100, ease(fl)); q.p = mix(.15, .3, fl); q.sq = 0; q.dip = 0; q.carry = 0; q.fl = fl; rot = k * (beta * .7 - fl * .5); }
    q.dx = pos[0]; q.dy = pos[1]; q.rot = rot; q.th = th; q.th2 = th2; q.fold = fold;
  }
  /* neighbours: hop away from whoever is gone, and look after it */
  const nudge = () => { for (const q of Q) { if (q.ph === 'fly') continue; let push = 0; for (const f of Q) { if (f === q || f.ph !== 'fly' || !f.away || f.row !== q.row) continue; const dir = q.x >= f.x ? 1 : -1, dist = Math.max(1, Math.abs(q.i - f.i)); push += dir * G.cw * .1 / dist; } const roomL = q.x - q.pw * .56 - G.pad * .3, roomR = W - q.x - q.pw * .56 - G.pad * .3, to = clamp(push, -Math.max(0, roomL), Math.max(0, roomR)); if (Math.abs(to - q.oxT) > .5) { q.oxT = to; if (q.hop) q.ox = q.hop.x1; q.hop = { t0: clock, d: .3, x0: q.ox, x1: to, h: q.pw * .12 }; q.swv += (to - q.ox) * .05; } } };
  const later = (sec, fn) => { if (still.matches) { const id = setTimeout(() => { timers.delete(id); if (!gone) { fn(); rest(); } }, sec * 1000); timers.add(id); } else { todo.push({ at: clock + sec, fn }); wake(); } };
  const setWord = (q, kind, loud) => { q.word = kind; layWord(q); if (loud) { q.popv += 7; say.textContent = q.name + ': ' + txt(q); } else if (!kind) say.textContent = ''; if (kind) q.tag = 0; };
  const copy = (q) => { let pro; try { pro = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(location.href) : Promise.reject(new Error('none')); } catch (e) { pro = Promise.reject(e); } pro.then(() => 1, () => -1).then((res) => { if (gone) return; q.res = res; root.dispatchEvent(new CustomEvent('mt-copy', { bubbles: true, detail: { index: q.i, name: q.name, copied: res > 0 } })); if (q.waiting) { q.waiting = false; finish(q, q.tok); } }); };
  const finish = (q, tok) => { if (q.tok !== tok) return; const kind = !q.link ? 1 : q.res > 0 ? 2 : q.res < 0 ? 3 : 0; if (!kind) { q.waiting = true; return; } setWord(q, kind, true); if (kind === 3) { const look = q.face; [[.15, -look], [.4, look], [.65, -look], [.9, look]].forEach(([s, l]) => later(s, () => { q.look = l; })); } later(2.6, () => { if (q.tok !== tok) return; setWord(q, 0, false); q.tag = 0; q.tagBack = true; q.look = q.face; }); };
  function press(i) {
    const q = Q[i]; if (!q || q.ph === 'fly') return; q.tok++; const tok = q.tok; q.res = 0; q.waiting = false; root.dispatchEvent(new CustomEvent('mt-share', { bubbles: true, detail: { index: i, name: q.name, link: q.link } })); if (q.link) copy(q); if (q.word) setWord(q, 0, false);
    if (still.matches) { later(.15, () => finish(q, tok)); return; }
    q.ph = 'fly'; q.ft = 0; q.fx0 = q.x + q.ox; q.fy0 = wireAt(q, q.x + q.ox) + q.oy; q.away = false; q.tagBack = false; q.hf = q.face; q.look = q.face; q.tag = 1; q.tk = { launched: false, landed: false, tok }; wake();
  }
  const spring = (q, key, vkey, to, k, cdamp, dt) => { q[vkey] += ((to - q[key]) * k - q[vkey] * cdamp) * dt; q[key] += q[vkey] * dt; };
  /* colours of things that go flat in one go */
  function bird(q) {
    const k = q.face, s = q.s, fly = q.ph === 'fly', pf = q.p, sq = q.sq, px = 1 + .1 * pf + .07 * sq, py = 1 + .13 * pf - .16 * sq;
    c.save(); c.translate(q.dx, q.dy); c.rotate(q.rot); c.scale(k * s * q.zx, s * q.zy); c.lineCap = c.lineJoin = 'round';
    /* the note on its string */
    const note = () => { c.fillStyle = K.paper; c.fill(S.tag); c.fillStyle = K.ground; c.beginPath(); c.arc(0, 5, 2.1, 0, 7); c.fill(); c.strokeStyle = K.bird; c.lineWidth = 2; c.beginPath(); c.moveTo(-6, 13); c.lineTo(6, 13); c.moveTo(-6, 19); c.lineTo(3, 19); c.moveTo(-6, 25); c.lineTo(5, 25); c.stroke(); };
    if (q.tag > .01 && !(fly && q.carry > 0)) { c.save(); c.translate(14, 15); c.rotate(q.tagA + q.sw * .03); const z = q.tag; c.scale(z, z / q.zy); c.strokeStyle = K.ink; c.lineWidth = 1.4; c.beginPath(); c.moveTo(-1, -16); c.lineTo(0, 1); c.stroke(); note(); c.restore(); }
    c.scale(px, py);
    const open = fly && !q.fold, shoulder = [2, -58];
    const wing = (th, fill, bars, long) => { const a = th * Math.PI / 180, kk = Math.sin(a) * 2, f = Math.abs(kk) < .14 ? (kk < 0 ? -.14 : .14) : clamp(kk, -1, 1); c.save(); c.translate(shoulder[0], shoulder[1]); c.rotate(a); c.scale(long, f * long * 1.7); c.fillStyle = fill; c.fill(S.wing); if (bars) { c.clip(S.wing); c.strokeStyle = K.far; c.lineWidth = 4; c.beginPath(); c.moveTo(30, -30); c.lineTo(27, 30); c.moveTo(56, -30); c.lineTo(52, 30); c.stroke(); } c.restore(); };
    if (open) wing(q.th2, K.far, false, .92);
    c.fillStyle = K.bird; c.fill(q.i % 2 ? S.tail2 : S.tail);
    c.strokeStyle = K.foot; c.lineWidth = 3.8; c.beginPath(); if (fly) { c.moveTo(-4, -12); c.lineTo(-16, -5); c.moveTo(12, -11); c.lineTo(0, -3); } else { c.moveTo(-4, -12); c.lineTo(-3, -1); c.moveTo(14, -11); c.lineTo(13, -1); } c.stroke();
    if (!fly) { c.lineWidth = 3; c.beginPath(); for (const x of [-3, 13]) { c.moveTo(x, -1); c.lineTo(x + 8, 2); c.moveTo(x, -1); c.lineTo(x + 5, 4.5); c.moveTo(x, -1); c.lineTo(x - 7, 2); } c.stroke(); }
    c.fillStyle = K.bird; c.fill(S.body); c.fill(S.neck);
    for (const cl of [S.body, S.neck]) { c.save(); c.clip(cl); c.fillStyle = K.patch; c.translate(0, -60); c.scale(q.pt, q.pt); c.translate(0, 60); c.fill(S.patch); c.restore(); }
    if (open) wing(q.th, K.wing, true, 1); else { c.fillStyle = K.wing; c.fill(S.fold); c.save(); c.clip(S.fold); c.strokeStyle = K.far; c.lineWidth = 6; c.beginPath(); c.moveTo(-2, -62); c.lineTo(-14, -22); c.moveTo(-26, -58); c.lineTo(-36, -24); c.stroke(); c.restore(); }
    /* the head turns on its own */
    c.save(); c.translate(32, -73); c.rotate(q.dip); c.scale(q.hf * k, 1); c.fillStyle = K.bird; c.beginPath(); c.arc(2, -16, 14.5, 0, 7); c.fill(); c.beginPath(); c.ellipse(7, -12, 10, 8, 0, 0, 7); c.fill(); c.fillStyle = K.far; c.fill(S.beak); c.fillStyle = K.paper; c.beginPath(); c.ellipse(15.5, -18.5, 3.6, 2.6, .5, 0, 7); c.fill(); c.fillStyle = K.ground; c.beginPath(); c.arc(3.5, -21, 4.9, 0, 7); c.fill(); c.fillStyle = K.far; c.beginPath(); c.arc(4.6, -21, 2.5, 0, 7); c.fill();
    if (q.carry >= 1) { c.save(); c.translate(24, -13); c.rotate(-.12 + Math.sin(q.ft * 40) * .1); c.fillStyle = K.paper; c.fillRect(0, -9, 27, 18); c.strokeStyle = K.bird; c.lineWidth = 1.8; c.beginPath(); c.moveTo(6, -3); c.lineTo(21, -3); c.moveTo(6, 3); c.lineTo(16, 3); c.stroke(); c.restore(); }
    c.restore();
    if (q.carry > 0 && q.carry < 1) { const e = ease(q.carry), bx = 32 + 26 * q.hf * k, by = -94; c.save(); c.translate(mix(14 / px, bx, e), mix(33 / py, by, e) - Math.sin(Math.PI * e) * 26); c.rotate(q.tagA + e * 6); c.scale(1, 1 / q.zy); note(); c.restore(); }
    c.restore();
  }
  function pose() {
    c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H); c.lineCap = c.lineJoin = 'round';
    for (const w of wires) { c.strokeStyle = K.ink; c.lineWidth = Math.max(3, G.rh * .009); c.beginPath(); for (let i = 0; i < M; i++) { const x = i * w.dx - 30; if (i) c.lineTo(x, w.y[i]); else c.moveTo(x, w.y[i]); } c.stroke(); }
    for (const q of Q) if (q.ph !== 'fly') bird(q); for (const q of Q) if (q.ph === 'fly') bird(q);
  }
  /* one step of time */
  function step(dt) {
    clock += dt; for (let i = todo.length - 1; i >= 0; i--) if (todo[i].at <= clock) { const t = todo.splice(i, 1)[0]; t.fn(); }
    const { A, T2, T3, T4 } = TL(); const flyers = Q.filter((q) => q.ph === 'fly');
    for (const q of Q) {
      if (q.ph === 'fly') {
        q.ft += dt; q.ld = 0; q.on = false; q.away = q.ft >= A && q.ft < T4; const was = q.tk;
        if (!was.launched && q.ft >= A) { was.launched = true; q.away = true; nudge(); for (const f of Q) if (f !== q && f.ph !== 'fly') f.pv += 6; }
        flight(q);
        if (!was.landed && q.ft >= T4) { was.landed = true; q.ph = 'rest'; q.away = false; q.ox = q.oxT = 0; q.oy = 0; q.hop = null; q.dx = q.x; q.fold = true; q.p = .55; q.pv = 0; q.sq = .9; q.sqv = 0; q.th = 0; q.swv += 8; q.dip = 0; q.carry = 0; q.tag = 0; q.hf = q.face; q.look = q.face; finish(q, was.tok); later(.12, () => nudge()); }
        continue;
      }
      /* neighbours and the bird at rest */
      if (q.hop) { const u = (clock - q.hop.t0) / q.hop.d; if (u >= 1) { q.ox = q.hop.x1; q.oy = 0; q.hop = null; q.pv += 3; q.swv += 4; } else { q.ox = mix(q.hop.x0, q.hop.x1, ease(u)); q.oy = -q.hop.h * 4 * u * (1 - u); } }
      const lookFor = (() => { let best = null; for (const f of flyers) if (f.row === q.row && (!best || Math.abs(f.x - q.x) < Math.abs(best.x - q.x))) best = f; if (!best) return q.calm > 0 ? q.look : q.face; const fl = best.ft, wait = .08 * Math.abs(best.i - q.i); if (fl < A + wait) return q.face; return fl < T3 ? best.face : -best.face; })();
      if (flyers.length) { q.look = lookFor; q.calm = .5; } else if (q.calm > 0) { q.calm -= dt; if (q.calm <= 0) q.look = q.face; }
      q.hf += (q.look - q.hf) * (1 - Math.exp(-dt * 15));
      spring(q, 'p', 'pv', hot === q.i ? .35 : 0, 260, 13, dt); spring(q, 'sq', 'sqv', 0, 260, 12, dt); spring(q, 'sw', 'swv', 0, 90, 3.4, dt); spring(q, 'pop', 'popv', 0, 300, 15, dt);
      q.ld += ((q.oy > -2 ? 1 : 0) - q.ld) * Math.min(1, dt * 30); if (q.tagBack) { q.tag = Math.min(1, q.tag + dt * 5); if (q.tag >= 1) q.tagBack = false; }
    }
    /* the wire */
    targets(); const sub = 3, h = dt / sub; for (const w of wires) for (let s = 0; s < sub; s++) { for (let i = 1; i < M - 1; i++) w.v[i] += ((w.y[i - 1] + w.y[i + 1] - 2 * w.y[i]) * 250 + (w.t[i] - w.y[i]) * 520 - w.v[i] * 7) * h; for (let i = 1; i < M - 1; i++) w.y[i] += w.v[i] * h; }
    for (const q of Q) if (q.ph !== 'fly') { const x = q.x + q.ox; q.dx = x; q.dy = wireAt(q, x) + q.oy; q.rot = slope(q, x) * .6 + q.lean; }
    for (const q of Q) if (q.pop !== q.lastPop) { q.lastPop = q.pop; q.sp.style.transform = 'translate(' + n(q.wx) + 'px, ' + n(q.wy) + 'px) scale(' + q.wsx.toFixed(4) + ', ' + (q.wsy * (1 + q.pop * .14)).toFixed(4) + ') translate(0, ' + n(-q.wdown) + 'px)'; }
  }
  const shown = () => { for (const q of Q) { const k = o.shown === 'Answers' ? (q.link ? 2 : 1) : 0; if (q.ph === 'rest' && q.word !== k) { q.word = k; layWord(q); } q.tag = k ? 0 : 1; } };
  const quiet = () => { if (todo.length) return false; for (const q of Q) { if (q.ph === 'fly' || q.hop) return false; if (Math.abs(q.p - (hot === q.i ? .35 : 0)) > .004 || Math.abs(q.pv) > .04 || Math.abs(q.sq) > .004 || Math.abs(q.sqv) > .04 || Math.abs(q.sw) > .02 || Math.abs(q.swv) > .1 || Math.abs(q.pop) > .004 || Math.abs(q.popv) > .05 || Math.abs(q.hf - q.look) > .01 || q.tagBack || q.calm > 0) return false; } for (const w of wires) for (let i = 0; i < M; i++) if (Math.abs(w.v[i]) > .3) return false; return true; };
  const tick = (ms) => { beat = 0; const dt = Math.min(.03, Math.max(0, ms - last) / 1000 || .016); last = ms; step(dt); if (quiet()) rest(); else pose(); if (!quiet() && near && !gone) beat = requestAnimationFrame(tick); };
  function rest() { Q.forEach((q) => { const w = q.word; reset(q); q.word = w; q.tag = w ? 0 : 1; q.tagBack = false; q.lastPop = -1; }); targets(); wires.forEach((w) => { w.y.set(w.t); w.v.fill(0); for (let k = 0; k < 90; k++) for (let i = 1; i < M - 1; i++) w.y[i] = (520 * w.t[i] + 250 * (w.y[i - 1] + w.y[i + 1])) / 1020; }); for (const q of Q) { q.dx = q.x; q.dy = wireAt(q, q.x); q.rot = slope(q, q.x) * .6 + q.lean; q.p = hot === q.i ? .35 : 0; } pose(); }
  function wake() { if (!W) return; if (still.matches) { rest(); return; } if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } }
  row.addEventListener('keydown', (e) => { const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!d) return; const i = Q.findIndex((q) => q.b === document.activeElement), t = Q[clamp(i + d, 0, Q.length - 1)]; if (t) { e.preventDefault(); t.b.focus(); } });
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || (w === W && h === H)) return; W = w; H = h; R = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * R); cv.height = Math.round(H * R); colours(); lay(); if (o.shown === 'Answers') shown(); rest(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (W) { colours(); pose(); } });
  build(); document.fonts.load('800 60px "Science Gothic"', 'Text Sent').then(() => { if (!gone) { size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); } });
  return { update(v) { const was = o.items, sh = o.shown; o = { ...o, ...v }; if (W) { colours(); if (o.items !== was) build(); lay(); if (o.shown !== sh || o.shown === 'Answers') { shown(); lay(); } rest(); } }, replay() { const q = Q[1] || Q[0]; if (q) press(q.i); }, destroy() { gone = true; cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); look.disconnect(); timers.forEach(clearTimeout); timers.clear(); row.replaceChildren(); say.textContent = ''; cv.width = 0; } };
}
