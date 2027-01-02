const WHICH = ['None', 'First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'], NS = 'http://www.w3.org/2000/svg', LH = .86, SX = 1.2, LOOK = [{ wc: 1.04, dx: 0, off: 0, st: 1, vm: 1, sock: 0, side: 0 }, { wc: .97, dx: .05, off: -.95, st: .94, vm: .95, sock: 0, side: 1 }, { wc: 1, dx: -.05, off: .55, st: 1.06, vm: 1.05, sock: .5, side: 0 }];
export function mount(root, options = {}) {
  let o = { words: 'Hours, Rates, Height, Lost ticket', notes: '', open: 'Third', people: '3', gap: 60, ...options }, W = 0, H = 0, open = WHICH.indexOf(o.open) - 1, rows = [], pairs = [], G = {}, M = { cap: .7, off: .1 }, beat = 0, last = 0, near = true, gone = false, lx = -99, ly = -99;
  const q = (k) => root.querySelector('.mt-street-crossing__' + k), road = q('road'), list = q('list'), notes = q('notes'), meas = q('m'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), nameId = 'sc' + Math.random().toString(36).slice(2, 7), n = (v) => v.toFixed(1), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, rnd = (i, k) => { const v = Math.sin(i * 53.9 + k * 31.1) * 43758.5; return v - Math.floor(v); }, ease = (u) => u * u * (3 - 2 * u);
  const el = (tag, cls, into) => { const e = document.createElementNS(NS, tag); if (cls) e.setAttribute('class', cls); into.append(e); return e; };
  const gStripes = el('g', '', road), gShade = el('g', 'mt-street-crossing__sh', road), gLegs = el('g', '', road);
  const path = (pts) => 'M' + pts.map((a) => n(a[0]) + ' ' + n(a[1])).join('L') + 'Z';
  const metrics = () => { const c = document.createElement('canvas').getContext('2d'); c.font = '900 100px "Reddit Sans Condensed", sans-serif'; const m = c.measureText('H'), A = (m.fontBoundingBoxAscent || 95) / 100, D = (m.fontBoundingBoxDescent || 25) / 100, C = (m.actualBoundingBoxAscent || 70) / 100; M = { cap: C, off: (LH - (A + D)) / 2 + A - C }; };
  const wid = (t) => { meas.textContent = t; return meas.offsetWidth || 1; };
  /** The shoe seen from above, toe downwards: the right side going down, the left side coming back. */
  const shoe = (x, y0, len, sw, t0) => { const a = [], b = [], K = 22; for (let k = 0; k <= K; k++) { const tau = k / K, t = mix(t0, 1, 1 - Math.pow(1 - tau, 1.6)), u = Math.max(0, (t - .5) / .5), hw = sw / 2 * (t < .5 ? .8 + .2 * Math.sin(t / .5 * Math.PI / 2) : Math.pow(Math.max(0, 1 - Math.pow(u, 2.4)), 1 / 2.4)), y = y0 + t * len; a.push([x + hw, y]); b.unshift([x - hw, y]); } return a.concat(b); };
  const shift = (pts, dx, dy) => pts.map((a) => [a[0] + dx, a[1] + dy]);

  function build(count) {
    while (rows.length > count) { const r = rows.pop(); r.b.remove(); r.p.remove(); r.grp.remove(); }
    while (rows.length < count) {
      const i = rows.length, b = document.createElement('button'), w = document.createElement('span'), p = document.createElement('p'), grp = el('g', '', gStripes), s = el('path', 's', grp), c = el('path', 'c', grp);
      b.type = 'button'; b.id = nameId + 'b' + i; p.id = nameId + 'p' + i; b.setAttribute('aria-controls', p.id); b.setAttribute('aria-expanded', 'false'); p.setAttribute('role', 'region'); p.setAttribute('aria-labelledby', b.id); w.className = 'mt-street-crossing__w'; b.append(w);
      b.addEventListener('click', (e) => { const by = e.detail === 0 ? 'key' : (e.pointerType || 'mouse'); if (by === 'mouse' || i !== open) choose(i); else choose(-1); }, { signal: stop.signal });
      list.append(b); notes.append(p);
      rows.push({ b, w, p, grp, s, c, k: 1, kv: 0, g: 1.3, chips: [] });
      const r = rows[i]; for (let e = 0; e < 2; e++) for (let c2 = 0, cnt = 2 + Math.floor(rnd(i, 10 + e) * 3); c2 < cnt; c2++) { const big = rnd(i * 11 + c2, 50 + e) > .93, u = rnd(i * 7 + c2, 20 + e); r.chips.push([e, Math.pow(u, 1.3) * .96 + .02, (big ? .07 : .02) + rnd(i * 5 + c2, 30 + e) * .04, (big ? .028 : .008) + rnd(i * 3 + c2, 40 + e) * .012, rnd(i * 13 + c2, 60 + e)]); }
    }
  }
  function fitWord(text) {
    const lines = [[text]], spaces = []; for (let i = text.indexOf(' '); i >= 0; i = text.indexOf(' ', i + 1)) spaces.push(i);
    for (const i of spaces.slice(0, 5)) lines.push([text.slice(0, i), text.slice(i + 1)]);
    let best = null;
    for (const v of lines) {
      const nL = v.length, wmax = Math.max(...v.map(wid)), fw = G.budget / (wmax * SX) * 100, block = M.cap + (nL - 1) * LH, fs = Math.min(fw, G.hRest * (.7 + .1 * (nL - 1)) / block), fo = Math.min(fw, Math.min(G.hRest * (.7 + .1 * (nL - 1)) * 1.2, G.hOpen * (.36 + .1 * (nL - 1))) / block);
      if (!best || fs > best.sR * 1.02) best = { lines: v, nL, sR: fs, sO: Math.max(fs, fo) };
    }
    return best;
  }
  function fitNote(r, avail) {
    const p = r.p; p.textContent = r.note; p.style.width = n(G.budget) + 'px'; p.style.display = 'block'; p.style.overflow = ''; p.style.setProperty('-webkit-line-clamp', 'unset'); if (!r.note) return;
    let lo = 12, hi = clamp(Math.min(G.hOpen * .16, G.budget * (G.portrait ? .12 : .06)), 15, 64); p.style.fontSize = hi + 'px';
    if (p.offsetHeight > avail) { for (let it = 0; it < 7; it++) { const mid = (lo + hi) / 2; p.style.fontSize = mid + 'px'; if (p.offsetHeight <= avail) lo = mid; else hi = mid; } p.style.fontSize = n(lo) + 'px'; }
    if (p.offsetHeight > avail + 1) { p.style.display = '-webkit-box'; p.style.setProperty('-webkit-box-orient', 'vertical'); p.style.setProperty('-webkit-line-clamp', String(Math.max(1, Math.floor(avail / (lo * 1.1))))); p.style.overflow = 'hidden'; }
  }
  const mark = () => rows.forEach((r, i) => r.b.setAttribute('aria-expanded', String(open === i)));
  function measure() {
    const words = o.words.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 6), texts = String(o.notes || '').split('|').map((t) => t.trim()); if (!words.length) words.push('');
    build(words.length); if (open >= rows.length) open = -1;
    const N = rows.length, portrait = H > W * 1.05, pad = Math.min(W, H) * .05, gap = H * (.01 + .0004 * (+o.gap || 0)), edge = gap * .6, T = H - 2 * edge - gap * (N - 1), gNote = portrait ? 2 : 2.2, hRest = N > 1 ? T / (N - 1 + gNote) : T * .5, hOpen = N > 1 ? T * gNote / (N - 1 + gNote) : T, laneW = W * (portrait ? .36 : .3), x0 = laneW + pad * .6;
    G = { ref: Math.min(H, W * .7), N, portrait, pad, gap, edge, T, gNote, hRest, hOpen, laneW, x0, budget: Math.max(40, W - x0 - pad), padT: Math.max(gap * 1.3, hOpen * .085), padM: Math.max(gap, hOpen * .06) }; G.padB = G.padT * .8;
    rows.forEach((r, i) => {
      const f = fitWord(words[i]); Object.assign(r, f, { name: words[i], note: texts[i] || '' }); r.g = r.note ? gNote : 1.3; r.w.textContent = f.lines.join('\n'); if (!words[i]) r.b.setAttribute('aria-label', 'Row ' + (i + 1)); else r.b.removeAttribute('aria-label');
      const hO = N > 1 ? T * r.g / (N - 1 + r.g) : T, cbO = r.sO * (M.cap + (r.nL - 1) * LH); fitNote(r, hO - G.padT - cbO - G.padM - G.padB);
    });
    /* the walkers */
    const nP = +o.people === 2 || (portrait && W < 500) ? 2 : 3, xl = pad * .5, xr = laneW - pad * .35, pitch = (xr - xl) / nP, base = pitch / 2.28 * (portrait ? 1.08 : 1);
    while (pairs.length > nP) { const p = pairs.pop(); p.grp.remove(); p.L.forEach((l) => l.sh.remove()); }
    while (pairs.length < nP) {
      const k = pairs.length, grp = el('g', 'mt-street-crossing__p' + k, gLegs), L = [0, 1].map(() => { const sh = el('path', '', gShade), l = { sh }; for (const c of ['so', 'up', 'cp', 'lc', 'sk', 'tb', 'sd', 'fd', 'cf']) l[c] = el('path', c, grp); return l; });
      pairs.push({ k, grp, L, feet: [0, 1].map(() => ({ p: 0, e: 0, sw: false, u: 0, from: 0, to: 0 })), b: 0, v: 0, T: 0, wait: 0 });
    }
    pairs.forEach((p, k) => { const lk = LOOK[k]; p.wc = base * lk.wc; p.X = xl + pitch * (k + .5) + lk.dx * pitch; p.sl = 1.5 * p.wc; p.s = Math.max(H * .14, 1.55 * p.sl) * lk.st; p.ts = .17; p.vmax = p.s / .25 * lk.vm; p.acc = p.vmax / .22; p.feet[0].e = p.sl * .08; p.feet[1].e = -p.sl * .08; p.off = lk.off; p.look = lk; });
  }
  function targets() {
    const wts = rows.map((r, i) => (i === open ? r.g : 1)), S = wts.reduce((a, b) => a + b, 0); let y = G.edge;
    rows.forEach((r, i) => { r.ty = y; r.th = G.T * wts[i] / S; y += r.th + G.gap; r.b.style.top = n(r.ty) + 'px'; r.b.style.height = n(r.th) + 'px'; });
    const r = rows[open >= 0 ? open : 0], s = open >= 0 ? r.sO : r.sR, cb = s * (M.cap + (r.nL - 1) * LH), top = open >= 0 ? r.ty + G.padT : r.ty + (r.th - cb) / 2, mid = top + cb / 2;
    pairs.forEach((p, k) => { const T = mid + p.wc * .75 + p.off * p.wc; if (Math.abs(T - p.T) > 2) p.wait = k * .07; p.T = T; });
  }
  function drawLeg(P, ft, side) {
    const e = P.L[side], wc = P.wc, x = P.X + (side ? 1 : -1) * wc * .64, lift = ft.sw ? Math.sin(Math.PI * ft.u) : 0, toe = ft.p, Ls = 1.9 * wc * (1 + .06 * lift), sw = .84 * wc * (1 + .1 * lift), y0 = toe - Ls, yc = toe - 1.5 * wc * (1 + .06 * lift), yt = Math.max(-10, yc - P.look.sock * wc), yTop = -30, hw = wc / 2, hwt = hw * (1 + .2 * (yt - yTop) / H), ch = .38 * wc;
    const sole = shoe(x, y0 - .03 * wc, Ls + .07 * wc, sw + .14 * wc, 0), upper = shoe(x, y0, Ls, sw, 0), cap = shoe(x, y0, Ls, sw, .74), tube = [[x - hwt, yTop], [x + hwt, yTop], [x + hw, yt], [x - hw, yt]], cuff = [[x - hw - .06 * wc, yt - ch], [x + hw + .06 * wc, yt - ch], [x + hw + .06 * wc, yt], [x - hw - .06 * wc, yt]];
    e.so.setAttribute('d', path(sole)); e.up.setAttribute('d', path(upper)); e.cp.setAttribute('d', path(cap));
    let lc = ''; for (const t of [.3, .4, .5, .6]) { const u = Math.max(0, (t - .5) / .5), h = sw / 2 * (t < .5 ? .8 + .2 * Math.sin(t / .5 * Math.PI / 2) : Math.pow(Math.max(0, 1 - Math.pow(u, 2.4)), 1 / 2.4)) * .62, y = y0 + t * Ls; lc += 'M' + n(x - h) + ' ' + n(y) + 'L' + n(x + h) + ' ' + n(y); } e.lc.setAttribute('d', lc); e.lc.setAttribute('stroke-width', n(.07 * wc));
    e.sk.setAttribute('d', P.look.sock ? path([[x - .36 * wc, yt - 2], [x + .36 * wc, yt - 2], [x + .36 * wc, yc + .3 * wc], [x - .36 * wc, yc + .3 * wc]]) : '');
    const yf = yt - ch; e.fd.setAttribute('d', path([[x - hw, yf - .95 * wc], [x - hw + .5 * wc, yf - .5 * wc], [x - hw, yf - .62 * wc]]) + path([[x + hw, yf - .5 * wc], [x + hw - .42 * wc, yf - .14 * wc], [x + hw, yf - .12 * wc]])); e.tb.setAttribute('d', path(tube)); e.cf.setAttribute('d', path(cuff));
    if (P.look.side) { const s = side ? 1 : -1, at = (y) => hw + (hwt - hw) * (yt - y) / (yt - yTop), y1 = yt - ch; e.sd.setAttribute('d', path([[x + s * (hwt - .08 * wc), yTop], [x + s * (hwt - .24 * wc), yTop], [x + s * (at(y1) - .24 * wc), y1], [x + s * (at(y1) - .08 * wc), y1]])); } else e.sd.setAttribute('d', '');
    const d = wc * (.12 + .3 * lift), dy = wc * (.1 + .26 * lift); e.sh.setAttribute('d', path(shift(tube, d, dy)) + path(shift(cuff, d, dy)) + path(shift(sole, d, dy)));
  }
  function pose() {
    let S = 0; for (const r of rows) S += r.k; let y = G.edge;
    rows.forEach((r, i) => {
      const h = G.T * r.k / S, oo = clamp((r.k - 1) / (r.g - 1), 0, 1), x1 = W + 4;
      r.s.setAttribute('d', 'M-4 ' + n(y) + 'H' + n(x1) + 'V' + n(y + h) + 'H-4Z');
      let c = ''; for (const [e, u, w, d, j] of r.chips) { const cx = u * W, ww = w * G.ref, dd = d * G.ref, ye = e ? y + h : y, dir = e ? -1 : 1, P = [[0, 0], [.12, .55], [.3, .9 - j * .15], [.5, .95], [.7, .75 + j * .1], [.88, .4], [1, 0]]; c += 'M' + P.map(([a, b]) => n(cx + a * ww) + ' ' + n(ye + dir * b * dd)).join('L') + 'Z'; } r.c.setAttribute('d', c);
      const s = mix(r.sR, r.sO, oo), cb = s * (M.cap + (r.nL - 1) * LH), top = mix(y + (h - cb) / 2, y + G.padT, oo);
      r.w.style.transform = 'translate(' + n(G.x0) + 'px,' + n(top - s * M.off - r.ty) + 'px) scale(' + (s / 100 * SX).toFixed(4) + ', ' + (s / 100).toFixed(4) + ')';
      const vis = clamp((oo - .45) / .55, 0, 1); r.p.style.transform = 'translate(' + n(G.x0) + 'px,' + n(y + G.padT + r.sO * (M.cap + (r.nL - 1) * LH) + G.padM) + 'px)'; r.p.style.opacity = vis.toFixed(3); r.p.style.visibility = open === i || vis > .01 ? 'visible' : 'hidden';
      y += h + G.gap;
    });
    for (const P of pairs) { drawLeg(P, P.feet[0], 0); drawLeg(P, P.feet[1], 1); }
  }
  function walk(P, dt) {
    if (P.wait > 0) { P.wait -= dt; return true; }
    const d = P.T - P.b, ad = Math.abs(d), dir = Math.sign(d) || Math.sign(P.v), vt = Math.sign(d) * Math.min(P.vmax, Math.sqrt(2 * P.acc * ad * .85));
    P.v += clamp(vt - P.v, -P.acc * dt, P.acc * dt); const nb = P.b + P.v * dt; if ((P.T - nb) * d <= 0 || (ad < .5 && Math.abs(P.v) < 20)) { P.b = P.T; P.v = 0; } else P.b = nb;
    let swing = false; for (const f of P.feet) if (f.sw) { f.u += dt / P.ts; if (f.u >= 1) { f.p = f.to; f.sw = false; f.u = 0; } else { f.p = mix(f.from, f.to, ease(f.u)); swing = true; } }
    const go = (f, to) => { f.from = f.p; f.to = to; f.u = 0; f.sw = true; swing = true; };
    if (!swing) {
      if (Math.abs(P.T - P.b) > 1.5 || Math.abs(P.v) > 5) { let pick = null, lag = P.s * .5; for (const f of P.feet) { const l = dir * (P.b - f.p); if (l > lag) { lag = l; pick = f; } } if (pick) { let to = P.b + P.v * P.ts * .8 + dir * P.s * .5; const lim = P.T + pick.e; if (dir * (to - lim) > 0) to = lim; go(pick, to); } }
      else { let pick = null, worst = .7; for (const f of P.feet) { const er = Math.abs(f.p - (P.T + f.e)); if (er > worst) { worst = er; pick = f; } } if (pick) go(pick, P.T + pick.e); }
    }
    return Math.abs(P.T - P.b) > .5 || Math.abs(P.v) > 1 || swing || P.feet.some((f) => Math.abs(f.p - (P.T + f.e)) > .7);
  }
  const rest = () => { rows.forEach((r, i) => { r.k = open === i ? r.g : 1; r.kv = 0; }); for (const P of pairs) { P.b = P.T; P.v = 0; P.wait = 0; for (const f of P.feet) { f.p = P.T + f.e; f.sw = false; f.u = 0; } } mark(); pose(); };
  const tick = (ms) => {
    beat = 0; const dt = Math.min(.033, Math.max(0, ms - last) / 1000 || .016); last = ms; let busy = false;
    rows.forEach((r, i) => { const to = open === i ? r.g : 1; r.kv += ((to - r.k) * 190 - r.kv * 21) * dt; r.k += r.kv * dt; if (Math.abs(to - r.k) > .0008 || Math.abs(r.kv) > .01) busy = true; else { r.k = to; r.kv = 0; } });
    for (const P of pairs) if (walk(P, dt)) busy = true;
    pose(); if (busy && near && !gone) beat = requestAnimationFrame(tick);
  };
  const wake = () => { if (!W) return; if (still.matches) { rest(); return; } if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  function choose(i) { if (i === open) return; open = i; targets(); mark(); wake(); root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail: { index: i, name: i >= 0 ? rows[i].name : '', open: i >= 0 } })); }
  root.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || (e.clientX - lx) ** 2 + (e.clientY - ly) ** 2 < 9) return; lx = e.clientX; ly = e.clientY; const i = rows.findIndex((r) => r.b === e.target); if (i >= 0) choose(i); }, { signal: stop.signal });
  root.addEventListener('keydown', (e) => {
    const i = rows.findIndex((r) => r.b === e.target); if (i < 0) return; const N = rows.length, go = { ArrowDown: (i + 1) % N, ArrowRight: (i + 1) % N, ArrowUp: (i + N - 1) % N, ArrowLeft: (i + N - 1) % N, Home: 0, End: N - 1 }[e.key];
    if (go !== undefined) { e.preventDefault(); rows[go].b.focus({ preventScroll: true }); } else if (e.key === 'Escape' && open >= 0) { e.preventDefault(); choose(-1); }
  }, { signal: stop.signal });
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || (w === W && h === H)) return; W = w; H = h; metrics(); measure(); targets(); rest(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } });
  Promise.all([document.fonts.load('900 60px "Reddit Sans Condensed"', 'Hours'), document.fonts.load('700 30px "Reddit Sans Condensed"', 'Open every day')]).then(() => { if (!gone) { size.observe(root); eye.observe(root); } });
  return {
    update(v) { o = { ...o, ...v }; open = WHICH.indexOf(o.open) - 1; if (!W) return; const only = Object.keys(v).length === 1 && 'open' in v; if (only) { if (open >= rows.length) open = -1; targets(); mark(); wake(); } else { metrics(); measure(); targets(); rest(); } },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); list.replaceChildren(); notes.replaceChildren(); road.replaceChildren(); rows = []; pairs = []; },
  };
}
