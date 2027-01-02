export function mount(root, options = {}) {
  let o = { chapters: 'Scrape, Wash, Fill, Sand, First coat, Second coat', between: 2, width: 1.7, size: 6.5, start: 40, ...options };
  const q = (k) => root.querySelector('.mt-up-the-ladder__' + k), cv = root.querySelector('canvas'), c = cv.getContext('2d'), list = q('list'), say = q('say'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), doc = root.ownerDocument, FONT = '"Kode Mono", monospace', C0 = 2, RHO = 0.695, MV = 0.16;
  let W = 0, H = 0, R = 1, s = 100, lo = null, names = [], hrefs = [], links = [], T = 0, G = 0, slide = 0, vel = 0, beat = 0, last = 0, near = true, gone = false, lock = -1, moved = false, drag = null, col = { ground: '#cfe0f5', ink: '#0e2a6b', paint: '#ff5a1f' }, adv = 0.6, cap = 0.7, th = 0, thv = 0, pv = null, pvv = [0, 0], sent = -1, own = false, said = '', alone = true, ready = false;
  const on = (el, k, f, p) => el.addEventListener(k, f, { signal: stop.signal, passive: p }), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), seed = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5; return v - Math.floor(v); }, slug = (t) => '#' + (String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'chapter'), fmt = (n) => (n < 1000 ? String(n) : Math.floor(n / 1000) + ' ' + String(n % 1000).padStart(3, '0')), span = () => Math.max(1, names.length - 1), scrolls = () => { const se = doc.scrollingElement; return !!se && se.scrollHeight > se.clientHeight + 40; };
  const words = () => {
    names = String(o.chapters).split(',').map((v) => v.trim().slice(0, 28)).filter(Boolean).slice(0, 8); if (!names.length) names = ['Start']; hrefs = names.map(slug); list.replaceChildren();
    links = names.map((nm, i) => { const li = document.createElement('li'), a = document.createElement('a'), sp = document.createElement('span'); a.className = 'mt-up-the-ladder__go'; a.setAttribute('href', hrefs[i]); a.setAttribute('draggable', 'false'); sp.className = 'mt-up-the-ladder__name'; sp.textContent = nm; a.append(sp); li.append(a); list.append(li); return a; });
  };
  const colours = () => { const e = document.createElement('i'); root.append(e); const rd = (v) => { e.style.color = v; return getComputedStyle(e).color; }; col = { ground: rd('var(--ground)'), ink: rd('var(--ink)'), paint: rd('var(--paint)') }; e.remove(); };
  const metrics = () => { c.font = '400 100px ' + FONT; adv = c.measureText('M').width / 100 || 0.6; cap = c.measureText('H').actualBoundingBoxAscent / 100 || 0.7; };
  function lay() {
    const portrait = H > W * 1.05, m = Math.max(12, Math.min(W, H) * 0.03), strip = Math.max(34, Math.min(62, H * 0.075)), A = { x0: m, y0: m, x1: W - m, y1: H - m - strip }; A.w = A.x1 - A.x0; A.h = A.y1 - A.y0;
    const inner0 = portrait ? Math.min(+o.width, 1.5) : +o.width, dimL = portrait ? 1 : 1.62, vis = clamp(+o.size, 5, 10); s = Math.min(A.h / vis, A.w * (portrait ? 0.6 : 0.44) / (dimL + 0.72 + inner0));
    const lx = A.x0 + dimL * s, railW = 0.36 * s, inner = inner0 * s, rx = lx + railW + inner, rr = rx + railW, ox = lx + railW + inner / 2, pitch = o.between * s, yc0 = A.y0 + 0.167 * pitch, yn = Math.round((A.y0 + A.h * 0.42 - (1 - RHO) * s - yc0) / pitch), camY = clamp(yc0 + yn * pitch + (1 - RHO) * s, A.y0 + 2.4 * s, A.y1 - 2.7 * s), textL = rr + 0.42 * s, textR = A.x1 - Math.max(6, W * 0.012), maxLen = Math.max(...names.map((n) => n.length)), f1 = (textR - textL) / (maxLen * adv), f2 = pitch * 0.62 / cap, font = Math.max(5, Math.min(f1, f2)), ySc = Math.max(1, Math.min(portrait ? 2.4 : 1.3, f2 / font)), tk = Math.max(2, Math.min(4, Math.round(H / 27) / 10));
    lo = { portrait, m, strip, A, lx, railW, inner, rx, rr, ox, camY, pitch, textL, textR, font, ySc, tk, tn: tk * 0.4 };
    for (const a of links) { a.style.left = n1(lx - 0.2 * s) + 'px'; a.style.width = n1(Math.max(10, textR - lx + 0.2 * s)) + 'px'; }
  }
  const n1 = (v) => v.toFixed(1);
  /** Two-bone limb: where the middle joint goes when the end sits at t. The bend is the outer one. */
  const ik = (sx, sy, tx, ty, l1, l2, side, bias, wx) => {
    let dx = tx - sx, dy = ty - sy, d = Math.hypot(dx, dy) || 1e-6; const reach = (l1 + l2) * 0.998; if (d > reach) { tx = sx + dx / d * reach; ty = sy + dy / d * reach; dx = tx - sx; dy = ty - sy; d = reach; } d = Math.max(d, 0.05); const e1 = Math.min(l1, Math.max(0.2, d * 0.58)), e2 = Math.min(l2, Math.max(0.2 * l2 / l1, d * 0.58 * l2 / l1)); l1 = e1; l2 = e2; d = Math.min(d, l1 + l2 - 0.001);
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), ux = dx / d, uy = dy / d, mx = sx + ux * a, my = sy + uy * a, c1 = [mx - uy * h, my + ux * h], c2 = [mx + uy * h, my - ux * h], k = (p) => wx * side * (p[0] - sx) + bias * p[1];
    return { s: [sx, sy], e: k(c1) > k(c2) ? c1 : c2, t: [tx, ty] };
  };
  /** The painter for the position T: which rung every hand and foot holds, and how the arms and legs bend to reach it. */
  function solve() {
    const Hc = C0 + RHO + o.between * T, wd = +o.width / 2 + 0.18, cx = 0.045 * Math.sin(Hc * 6.2832), J = { Hc, cx, limbs: {} };
    for (const [nm, side, hand, a, b] of [['LH', -1, 1, 0.35, 1], ['RH', 1, 1, 0.85, 0], ['RF', 1, 0, 0.1, -1], ['LF', -1, 0, 0.5, -1]]) {
      const x = Hc + a, fl = Math.floor(x), f = x - fl, u = clamp((f - (1 - MV)) / MV, 0, 1), e = u * u * (3 - 2 * u), rung = fl + b + e, lift = Math.sin(Math.PI * u); let tx, ty;
      if (hand) { tx = side * (0.5 + 0.1 * lift); ty = rung + 0.1 * lift; } else { tx = side * (0.28 + 0.1 * lift); ty = rung + 0.15 + 0.1 * lift; }
      if (slide > 0.001) { const sx = hand ? side * wd : side * 0.16, sy = hand ? Hc + 0.95 : Hc - 1.5; tx += (sx - tx) * slide; ty += (sy - ty) * slide; }
      const sh = hand ? [cx + side * 0.3, Hc + 0.36] : [cx * 0.6 + side * 0.13, Hc - 0.34], k = hand ? ik(sh[0], sh[1], tx, ty, 0.6, 0.6, side, -1, 0.3) : ik(sh[0], sh[1], tx, ty, 0.72, 0.72, side, 0.3, 1); k.hand = !!hand; k.side = side; k.rung = rung; k.lift = lift; J.limbs[nm] = k;
    }
    return J;
  }
  function place(Y) {
    const { A, pitch } = lo; names.forEach((_, i) => { const y = Y(C0 + o.between * i + 1), top = clamp(y - pitch / 2, A.y0, A.y1 - 1), bot = clamp(y + pitch / 2, top + 1, A.y1), a = links[i], gone1 = bot - top < 24; a.style.transform = 'translateY(' + n1(gone1 ? (y < A.y0 ? -60 : H + 30) : top) + 'px)'; a.style.height = (gone1 ? 28 : n1(bot - top)) + 'px'; });
  }
  function pose() {
    if (!W || !lo) return;
    const { portrait, A, lx, railW, inner, rx, rr, ox, camY, tk, tn, strip, m } = lo, J = solve(), Hc = J.Hc, Y = (h) => camY - (h - Hc) * s, X = (x) => ox + x * s, cur = clamp(Math.round(T), 0, names.length - 1);
    c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H); c.fillStyle = col.ground; c.fillRect(0, 0, W, H); c.lineCap = 'butt'; c.lineJoin = 'miter'; c.strokeStyle = col.ink; c.fillStyle = col.ink; c.textBaseline = 'alphabetic';
    const gY = Y(0), cutT = A.y0 + 0.8 * s, cutB = A.y1 - 0.8 * s, botCut = gY > cutB, hHi = Hc + (camY - A.y0) / s, hLo = Hc - (A.y1 - camY) / s, cw0 = lx - 0.35 * s, cw1 = rr + 0.35 * s, zig = (yc, d) => [[cw0, yc], [ox - 0.5 * s, yc], [ox - 0.2 * s, yc - d * 0.15 * s], [ox + 0.12 * s, yc + d * 0.15 * s], [ox + 0.4 * s, yc], [cw1, yc]];
    const fontAt = (px, w) => (c.font = (w || 400) + ' ' + px.toFixed(1) + 'px ' + FONT), stroke = (P, w, dash, off) => { c.lineWidth = w; c.setLineDash(dash || []); c.lineDashOffset = off || 0; c.stroke(P); c.setLineDash([]); }, seg = (P, x1, y1, x2, y2) => { P.moveTo(x1, y1); P.lineTo(x2, y2); }, slash = (P, x, y) => seg(P, x - 0.09 * s, y + 0.09 * s, x + 0.09 * s, y - 0.09 * s);
    c.save(); c.beginPath(); c.rect(A.x0, A.y0, A.w, A.h); c.clip();
    fontAt(lo.font, 500); const ww = names.map((nm) => c.measureText(nm).width);
    /* the ladder: everything that belongs to it is cut along the break lines */
    c.save(); c.beginPath(); c.moveTo(A.x0, cutT); for (const [x, y] of zig(cutT, 1)) c.lineTo(x, y); c.lineTo(A.x1, cutT); c.lineTo(A.x1, botCut ? cutB : A.y1); if (botCut) { for (const [x, y] of zig(cutB, -1).reverse()) c.lineTo(x, y); } c.lineTo(A.x0, botCut ? cutB : A.y1); c.closePath(); c.clip();
    const TP = new Path2D(), NP = new Path2D(), DH = new Path2D(), DC = new Path2D(), DA = new Path2D(), DE = new Path2D(), texts = [], edges = [lx, lx + railW, rx, rx + railW];
    for (let k = Math.floor(Math.max(0, hLo - 1) / 3.3); k <= Math.ceil(hHi / 3.3); k++) edges.forEach((ex, i) => seg(TP, ex + (seed(k, i) - 0.5) * 1.3, Y(Math.max(0, k * 3.3 - 0.04)), ex + (seed(k + 40, i) - 0.5) * 1.3, Y((k + 1) * 3.3 + 0.04)));
    const jlo = Math.max(1, Math.floor(hLo) - 1), jhi = Math.ceil(hHi) + 1, rh = 0.085 * s, cx1 = lx - 0.45 * s, cx2 = lx - 1.05 * s, ext = 0.12 * s, chapter = (j) => j > C0 && (j - C0 - 1) % o.between === 0 && (j - C0 - 1) / o.between < names.length;
    for (let j = jlo; j <= jhi; j++) {
      const y = Y(j), a = 0.8 + seed(j, 1) * 3.4, b = 0.8 + seed(j, 2) * 3.4, d = 0.05 * s, t1 = lx + railW * 0.34, t2 = rx + railW * 0.66;
      seg(TP, lx + railW - a, y - rh, rx + b, y - rh); seg(TP, lx + railW - b, y + rh, rx + a, y + rh);
      seg(DH, lx + railW, y - d, t1, y - d); seg(DH, lx + railW, y + d, t1, y + d); seg(DH, t1, y - d, t1, y + d); seg(DH, rx, y - d, t2, y - d); seg(DH, rx, y + d, t2, y + d); seg(DH, t2, y - d, t2, y + d);
      if (chapter(j)) { seg(DC, lx - 0.04 * s, y, rr, y); seg(NP, rr, y, lo.textR - ww[(j - C0 - 1) / o.between] - 0.16 * s, y); }
    }
    const ys = Math.min(gY + 0.4 * s, A.y1 + 5); seg(DA, ox, ys, ox, A.y0 - 5);
    /* dimension lines: a chain between the rungs, and the height above the ground at every chapter */
    for (let j = Math.max(0, Math.floor(hLo) - 1); j <= jhi; j++) {
      const y = Y(j), ch = chapter(j) && !portrait; seg(NP, lx - 0.08 * s, y, (ch ? cx2 : cx1) - ext, y); slash(TP, cx1, y); seg(NP, cx1, y, cx1, Y(j + 1)); texts.push([fmt(640), cx1 - 0.06 * s, (y + Y(j + 1)) / 2, 0, 'c']);
      if (ch) { slash(TP, cx2, y); texts.push([fmt(640 * j), cx2 - 0.06 * s, y - 0.14 * s, 0, 'l']); }
    }
    if (!portrait) { slash(TP, cx2, gY); seg(NP, cx2, gY, cx2, A.y0 - 5); texts.push(['0', cx2 - 0.06 * s, gY - 0.14 * s, 0, 'l']); }
    c.font = '400 ' + Math.max(8, 0.17 * s).toFixed(1) + 'px ' + FONT; const dpx = Math.max(8, 0.17 * s);
    /* the ground, with its hatching */
    if (gY < A.y1 + 2) { seg(TP, A.x0, gY, A.x1, gY); const hx0 = lx - 1.3 * s, hx1 = rr + 1.3 * s, st = 0.2 * s, k0 = Math.ceil(hx0 / st); for (let x = k0 * st; x < hx1; x += st) { const len = (0.2 + seed(Math.round(x / st), 9) * 0.07) * s; seg(DE, x + len, gY, x, gY + len); } }
    stroke(NP, tn); stroke(TP, tk); stroke(DH, tn, [0.07 * s, 0.045 * s]); stroke(DC, tn, [0.5 * s, 0.06 * s, 0.09 * s, 0.06 * s]); stroke(DA, tn, [0.5 * s, 0.06 * s, 0.09 * s, 0.06 * s], gY - ys);
    c.save(); c.beginPath(); c.rect(0, 0, W, cutB + (botCut ? 0 : 0.6 * s)); c.clip(); stroke(DE, tn); c.restore();
    fontAt(dpx); c.fillStyle = col.ink; for (const [str, x, y, , al] of texts) { const len = str.length * adv * dpx, y0 = al === 'c' ? y - len / 2 : y - len, y1 = al === 'c' ? y + len / 2 : y; if (y0 < cutT + 4 || y1 > (botCut ? cutB : A.y1) - 4) continue; c.save(); c.translate(x, y); c.rotate(-Math.PI / 2); c.textAlign = al === 'c' ? 'center' : 'left'; c.fillText(str, al === 'c' ? 0 : 0.0, 0); c.restore(); }
    c.restore();
    /* the break lines, and the width, written in the empty band above the top one */
    { const P = new Path2D(); let first = true; for (const [x, y] of zig(cutT, 1)) { if (first) { P.moveTo(x, y); first = false; } else P.lineTo(x, y); } if (botCut) { first = true; for (const [x, y] of zig(cutB, -1)) { if (first) { P.moveTo(x, y); first = false; } else P.lineTo(x, y); } } stroke(P, tn); }
    { const dy = A.y0 + 0.36 * s, P = new Path2D(), Q = new Path2D(); seg(P, lx, dy, rr, dy); seg(P, lx, cutT - 0.2 * s, lx, dy - ext); seg(P, rr, cutT - 0.2 * s, rr, dy - ext); slash(Q, lx, dy); slash(Q, rr, dy); stroke(P, tn); stroke(Q, tk); fontAt(dpx * 1.1); c.textAlign = 'center'; c.fillText(fmt(Math.round(640 * (railW * 2 + inner) / s / 10) * 10), ox, dy - 0.09 * s); }
    /* the chapter names */
    { const { font, ySc, textL, pitch } = lo, capPx = font * cap * ySc; fontAt(font, 500); c.textAlign = 'left'; names.forEach((nm, i) => { const y = Y(C0 + o.between * i + 1); if (y < A.y0 - pitch || y > A.y1 + pitch) return; const x = lo.textR - ww[i]; c.save(); c.translate(x, y); c.scale(1, ySc); c.fillText(nm, 0, font * cap / 2); c.restore(); if (i === cur) { const P = new Path2D(); seg(P, x, y + capPx / 2 + 0.22 * capPx, x + ww[i], y + capPx / 2 + 0.22 * capPx); stroke(P, tk); } }); }
    place(Y);
    /* the painter and the bucket */
    person(J, X, Y);
    c.restore();
    /* the sheet: border, margin marks, title block */
    frame(cur, m, strip, A);
  }
  function person(J, X, Y) {
    const g = 0.04 * s, P = (p) => [X(p[0]), Y(p[1])], path = (pts) => { c.beginPath(); pts.forEach((p, i) => { const q = P(p); if (i) c.lineTo(q[0], q[1]); else c.moveTo(q[0], q[1]); }); }, paint = col.paint, back = col.ground, L = J.limbs, cx = J.cx, Hc = J.Hc;
    c.lineCap = 'round'; c.lineJoin = 'round';
    const limb = (k, w) => { path([k.s, k.e, k.t]); c.strokeStyle = back; c.lineWidth = (w + 0.09) * s; c.stroke(); c.strokeStyle = paint; c.lineWidth = w * s; c.stroke(); };
    const foot = (k) => { const q = P([k.t[0], k.t[1] - 0.08]); c.beginPath(); c.moveTo(q[0] - 0.12 * s, q[1]); c.lineTo(q[0] + 0.12 * s, q[1]); c.strokeStyle = back; c.lineWidth = 0.22 * s; c.stroke(); c.strokeStyle = paint; c.lineWidth = 0.14 * s; c.stroke(); };
    const fist = (k) => { const q = P(k.t); c.beginPath(); c.roundRect(q[0] - 0.12 * s, q[1] - 0.085 * s, 0.24 * s, 0.17 * s, 0.07 * s); c.strokeStyle = back; c.lineWidth = 0.05 * s; c.stroke(); c.fillStyle = paint; c.fill(); };
    for (const nm of ['LF', 'RF']) { limb(L[nm], 0.17); foot(L[nm]); }
    const hip = cx * 0.6, torso = [[cx - 0.27, Hc + 0.4], [cx + 0.27, Hc + 0.4], [cx + 0.24, Hc + 0.1], [hip + 0.16, Hc - 0.22], [hip + 0.2, Hc - 0.36], [hip - 0.2, Hc - 0.36], [hip - 0.16, Hc - 0.22], [cx - 0.24, Hc + 0.1]]; path(torso); c.closePath(); c.strokeStyle = back; c.lineWidth = 0.2 * s; c.stroke(); c.fillStyle = paint; c.fill(); c.strokeStyle = paint; c.lineWidth = 0.11 * s; c.stroke();
    c.strokeStyle = back; c.lineWidth = 0.028 * s; c.lineCap = 'butt'; c.lineJoin = 'miter'; path([[cx - 0.13, Hc + 0.42], [cx - 0.13, Hc + 0.13], [cx + 0.13, Hc + 0.13], [cx + 0.13, Hc + 0.42]]); c.stroke(); path([[cx - 0.22, Hc - 0.2], [cx + 0.22, Hc - 0.2]]); c.stroke(); c.lineCap = 'round'; c.lineJoin = 'round';
    const hx = cx * 0.8, hy = Hc + 0.66, hq = P([hx, hy]); c.beginPath(); c.arc(hq[0], hq[1], 0.24 * s, 0, 6.2832); c.fillStyle = back; c.fill(); c.beginPath(); c.arc(hq[0], hq[1], 0.2 * s, 0, 6.2832); c.fillStyle = paint; c.fill();
    const cp = P([hx + 0.02, hy + 0.13]); c.save(); c.translate(cp[0], cp[1]); c.rotate(-0.14); c.beginPath(); c.ellipse(0, 0, 0.27 * s, 0.1 * s, 0, 0, 6.2832); c.strokeStyle = back; c.lineWidth = 0.05 * s; c.stroke(); c.fillStyle = paint; c.fill(); c.restore();
    for (const nm of ['LH', 'RH']) { limb(L[nm], 0.13); fist(L[nm]); }
    /* the bucket hangs from the forearm on a loop of rope and swings with every step */
    { const k = L.LH, px = k.e[0] + (k.t[0] - k.e[0]) * 0.2, py = k.e[1] + (k.t[1] - k.e[1]) * 0.2, p = P([px, py]), vx = Math.sin(th), vy = Math.cos(th), nx = vy, ny = -vx, Lh = 0.34 * s, rc = [p[0] + vx * Lh, p[1] + vy * Lh], wt = 0.2 * s, wb = 0.15 * s, hb = 0.34 * s, tl = [rc[0] - nx * wt, rc[1] - ny * wt], tr = [rc[0] + nx * wt, rc[1] + ny * wt], bl = [rc[0] + vx * hb - nx * wb, rc[1] + vy * hb - ny * wb], br = [rc[0] + vx * hb + nx * wb, rc[1] + vy * hb + ny * wb], bd = -0.5, dx = -vx * Math.cos(bd) + nx * Math.sin(bd), dy = -vy * Math.cos(bd) + ny * Math.sin(bd), b0 = [rc[0] + vx * 0.06 * s, rc[1] + vy * 0.06 * s], tk = lo.tk, tn = lo.tn;
      c.lineCap = 'butt'; c.lineJoin = 'miter'; c.strokeStyle = col.ink; c.lineWidth = tn; c.beginPath(); c.moveTo(tl[0], tl[1]); c.lineTo(p[0], p[1]); c.lineTo(tr[0], tr[1]); c.stroke();
      c.beginPath(); c.moveTo(b0[0] + dx * 0.05 * s, b0[1] + dy * 0.05 * s); c.lineTo(b0[0] + dx * 0.46 * s, b0[1] + dy * 0.46 * s); c.stroke(); c.lineWidth = tk; c.beginPath(); c.moveTo(b0[0] + dx * 0.46 * s, b0[1] + dy * 0.46 * s); c.lineTo(b0[0] + dx * 0.58 * s, b0[1] + dy * 0.58 * s); c.stroke();
      c.beginPath(); c.moveTo(tl[0], tl[1]); c.lineTo(tr[0], tr[1]); c.lineTo(br[0], br[1]); c.lineTo(bl[0], bl[1]); c.closePath(); c.fillStyle = col.ground; c.fill(); c.lineWidth = tk; c.stroke(); c.lineWidth = tn; c.beginPath(); c.moveTo(rc[0] + vx * 0.24 * s - nx * (wt - 0.04 * s), rc[1] + vy * 0.24 * s - ny * (wt - 0.04 * s)); c.lineTo(rc[0] + vx * 0.24 * s + nx * (wt - 0.04 * s), rc[1] + vy * 0.24 * s + ny * (wt - 0.04 * s)); c.stroke(); }
  }
  function frame(cur, m, strip, A) {
    const { tk, tn } = lo, x0 = m, y0 = m, x1 = W - m, y1 = H - m, P = new Path2D(), Q = new Path2D(), nx = Math.max(3, Math.min(8, Math.round(W / 190))), ny = Math.max(3, Math.min(6, Math.round(H / 150))), fs = Math.max(8, m * 0.46), pct = Math.round(T / span() * 100);
    c.setLineDash([]); c.lineCap = 'butt'; c.lineJoin = 'miter'; c.strokeStyle = col.ink; c.fillStyle = col.ground; c.fillRect(0, A.y1, W, H - A.y1); c.fillRect(0, 0, W, m); c.fillRect(0, 0, m, H); c.fillRect(x1, 0, m, H);
    c.fillStyle = col.ink; c.font = '400 ' + fs.toFixed(1) + 'px ' + FONT; c.textAlign = 'center';
    for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; seg2(Q, x, 0, x, y0); seg2(Q, x, y1, x, H); if (i < nx) { const xm = x0 + (x1 - x0) * (i + 0.5) / nx, ch = String.fromCharCode(65 + i); c.fillText(ch, xm, m * 0.5 + fs * 0.35); c.fillText(ch, xm, H - m * 0.5 + fs * 0.35); } }
    for (let i = 0; i <= ny; i++) { const y = y0 + (A.y1 + strip - y0) * i / ny; seg2(Q, 0, y, x0, y); seg2(Q, x1, y, W, y); if (i < ny) { const ym = y0 + (A.y1 + strip - y0) * (i + 0.5) / ny; c.fillText(String(i + 1), m * 0.5, ym + fs * 0.35); c.fillText(String(i + 1), W - m * 0.5, ym + fs * 0.35); } }
    P.rect(x0, y0, x1 - x0, y1 - y0); seg2(P, x0, A.y1, x1, A.y1); c.lineWidth = tn; c.stroke(Q); c.lineWidth = tk; c.stroke(P);
    const cw = [0.5, 0.25, 0.25], cells = [['Chapter', names[cur]], ['Number', cur + 1 + ' of ' + names.length], ['Read', pct + ' %']]; let xs = x0; const D = new Path2D(), cf = Math.max(8, strip * 0.2), vf = strip * 0.4, pad = Math.max(6, strip * 0.14);
    cells.forEach(([cap2, val], i) => { const w = (x1 - x0) * cw[i]; if (i) seg2(D, xs, A.y1, xs, y1); c.textAlign = 'left'; c.font = '400 ' + cf.toFixed(1) + 'px ' + FONT; c.fillText(cap2, xs + pad, A.y1 + pad + cf * 0.7); let f = vf; c.font = '500 ' + f.toFixed(1) + 'px ' + FONT; const mw = c.measureText(val).width, room = w - pad * 2; if (mw > room) { f = Math.max(7, f * room / mw); c.font = '500 ' + f.toFixed(1) + 'px ' + FONT; } c.fillText(val, xs + pad, y1 - pad * 0.9); xs += w; });
    c.lineWidth = tn; c.stroke(D);
  }
  const seg2 = (P, x1, y1, x2, y2) => { P.moveTo(x1, y1); P.lineTo(x2, y2); };
  const pivot = (J) => { const k = J.limbs.LH; return [k.e[0] + (k.t[0] - k.e[0]) * 0.2, k.e[1] + (k.t[1] - k.e[1]) * 0.2]; };
  const announce = () => { const cur = clamp(Math.round(T), 0, names.length - 1), txt = names[cur] + ', ' + (cur + 1) + ' of ' + names.length; links.forEach((a, i) => { if (i === cur) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); }); if (txt !== said) { said = txt; say.textContent = txt; } };
  const tell = () => { const pct = Math.round(T / span() * 100); if (pct === sent) return; sent = pct; root.dispatchEvent(new CustomEvent('matter:value', { bubbles: true, detail: { values: { start: pct }, own } })); };
  const tick = (ms) => {
    beat = 0; const dt = Math.min(0.033, Math.max(0, ms - last) / 1000 || 0.016); last = ms; const d = G - T, k = drag && drag.on ? 26 : 6.5, cap1 = (d > 0 ? 5.2 : 11) / o.between; let step = d * (1 - Math.exp(-dt * k)); if (Math.abs(step) > cap1 * dt) step = Math.sign(step) * cap1 * dt; if (Math.abs(d) < 0.0008) step = d; T += step;
    vel += (step * o.between / dt - vel) * Math.min(1, dt * 12); slide += ((vel < -3.3 ? 1 : 0) - slide) * Math.min(1, dt * 9);
    const J = solve(), pvt = pivot(J); if (pv) { const vx = (pvt[0] - pv[0]) / dt, vy = (pvt[1] - pv[1]) / dt, ax = clamp((vx - pvv[0]) / dt, -60, 60), ay = clamp((vy - pvv[1]) / dt, -60, 60); pvv = [vx, vy]; thv += (-((14 + ay) / 0.3) * Math.sin(th) - (ax / 0.3) * Math.cos(th) - 3.5 * thv) * dt; th = clamp(th + thv * dt, -1.1, 1.1); } pv = pvt;
    if (lock >= 0 && Math.abs(G - T) < 0.01) { lock = -1; if (alone === false) follow(); }
    const busy = Math.abs(G - T) > 0.0008 || slide > 0.02 || Math.abs(th) > 0.004 || Math.abs(thv) > 0.03 || (drag && drag.on); if (own && busy) tell();
    pose(); if (busy && near && !gone) beat = requestAnimationFrame(tick); else if (!busy) rest();
  };
  const rest = () => { T = G; slide = 0; vel = 0; th = thv = 0; pv = null; pvv = [0, 0]; announce(); if (own) tell(); pose(); own = false; },
    wake = () => { if (!W) return; if (still.matches) { T = G; slide = 0; th = thv = 0; pose(); announce(); if (own) tell(); return; } if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } };
  /** Where the page has got to, in chapters: the headings are the rungs, and the place between two of them is worked out from the scroll. */
  function follow() {
    if (!scrolls()) return; const se = doc.scrollingElement, ref = innerHeight * 0.12, tops = names.map((_, i) => { let el = null; try { el = hrefs[i].length > 1 ? doc.getElementById(decodeURIComponent(hrefs[i].slice(1))) : null; } catch { el = null; } return el ? el.getBoundingClientRect().top - ref : null; }), known = tops.map((v, i) => (v === null ? -1 : i)).filter((i) => i >= 0);
    let t; if (known.length >= 2) { let kk = -1; for (const i of known) if (tops[i] <= 0) kk = i; if (kk < 0) t = 0; else { const nx = known.find((i) => i > kk); t = nx === undefined ? kk : kk + (nx - kk) * clamp(-tops[kk] / (tops[nx] - tops[kk]), 0, 1); } } else t = clamp(se.scrollTop / Math.max(1, se.scrollHeight - se.clientHeight), 0, 1) * span();
    G = clamp(t, 0, span()); wake();
  }
  function choose(i, e) {
    root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail: { index: i, name: names[i], href: hrefs[i] } })); let el = null; try { el = doc.getElementById(decodeURIComponent(hrefs[i].slice(1))); } catch { el = null; } if (!el && e) e.preventDefault(); lock = scrolls() ? i : -1; G = i; own = true; wake();
  }
  const mode = () => { alone = !scrolls(); root.toggleAttribute('data-alone', alone); };
  on(list, 'click', (e) => { const a = e.target.closest('a'); if (!a) return; const i = links.indexOf(a); if (moved) { e.preventDefault(); moved = false; return; } if (i >= 0) choose(i, e); });
  on(list, 'keydown', (e) => { const i = links.indexOf(doc.activeElement); if (i < 0) return; const to = { ArrowUp: i + 1, ArrowRight: i + 1, ArrowDown: i - 1, ArrowLeft: i - 1, Home: 0, End: names.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); const n = clamp(to, 0, names.length - 1); links[n].focus(); });
  on(list, 'focusin', (e) => { const a = e.target; if (!a.matches || !a.matches(':focus-visible')) return; const i = links.indexOf(a); if (i < 0) return; mode(); lock = scrolls() ? i : -1; G = i; wake(); });
  on(window, 'scroll', () => { if (lock < 0 && scrolls()) { mode(); follow(); } }, true);
  on(window, 'wheel', () => { lock = -1; }, true); on(window, 'touchstart', () => { lock = -1; }, true); on(window, 'keydown', (e) => { if (['PageUp', 'PageDown', ' ', 'Home', 'End'].includes(e.key) && !list.contains(doc.activeElement)) lock = -1; }, true);
  on(root, 'wheel', (e) => { mode(); if (!alone) return; G = clamp(G + e.deltaY / 260, 0, span()); own = true; wake(); }, true);
  on(root, 'pointerdown', (e) => { mode(); moved = false; if (e.button || !alone) return; drag = { y0: e.clientY, g0: G, on: false, id: e.pointerId }; });
  on(root, 'pointermove', (e) => { if (!drag) return; const dy = e.clientY - drag.y0; if (!drag.on) { if (Math.abs(dy) < 6) return; drag.on = true; moved = true; try { root.setPointerCapture(drag.id); } catch { /* the pointer is gone */ } root.setAttribute('data-drag', ''); } G = clamp(drag.g0 + dy / (o.between * s), 0, span()); own = true; wake(); });
  for (const k of ['pointerup', 'pointercancel']) on(root, k, () => { if (!drag) return; drag = null; root.removeAttribute('data-drag'); wake(); });
  const size = new ResizeObserver(() => { const w = root.clientWidth, h = root.clientHeight; if (!w || (w === W && h === H)) return; W = w; H = h; R = Math.min(2, devicePixelRatio || 1); cv.width = Math.round(W * R); cv.height = Math.round(H * R); colours(); metrics(); lay(); mode(); if (lock < 0 && scrolls()) follow(); if (!ready) { T = G; ready = true; } announce(); wake(); pose(); }),
    eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (W) { colours(); pose(); } });
  words(); G = T = clamp(+o.start / 100, 0, 1) * span();
  document.fonts.load('500 60px "Kode Mono"', 'Scrape').then(() => { if (!gone) { size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); } });
  return {
    update(v) { const was = { ...o }; o = { ...o, ...v }; if (o.chapters !== was.chapters) { const os = span(), fT = T / os, fG = G / os; words(); T = fT * span(); G = fG * span(); } if (o.start !== was.start && !scrolls()) G = clamp(+o.start / 100, 0, 1) * span(); G = clamp(G, 0, span()); T = clamp(T, 0, span()); if (W) { colours(); metrics(); lay(); announce(); wake(); pose(); } },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); look.disconnect(); list.replaceChildren(); say.textContent = ''; root.removeAttribute('data-alone'); root.removeAttribute('data-drag'); cv.width = 0; },
  };
}
