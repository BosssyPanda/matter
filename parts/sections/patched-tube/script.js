export function mount(root, options = {}) {
  const TAU = Math.PI * 2, KINDS = ['round', 'square', 'hex', 'capsule', 'oval', 'kite'], LX = -.6, LY = -.8, SP = Math.PI;
  let o = { title: 'What changed', notes: '2.4: Search finds words with a typing mistake; The calendar starts on Monday if yours does; Printing no longer cuts the last line | 2.3.1: Exports open again in older spreadsheets | 2.3: Dark mode reaches the settings page; Reminders keep their time zone when you travel | 2.2: Photos upload in the background; Signing in lasts thirty days | 2.1: The app starts faster on older phones; Sorting by date stops jumping back | 2.0: A new week view; Folders can be shared with one link', cut: 60, slip: 40, thumb: true, ...options };
  let W = 0, H = 0, R = 1, G = null, vs = [], shapes = [], items = [], idx = 0, pos = 0, pv = 0, hov = -1, vis = [], lift = [], col = {}, beat = 0, last = 0, near = true, gone = false, sets = [], btns = [], swipe = null, swiped = false;
  const q = (k) => root.querySelector('.mt-patched-tube__' + k), cvG = q('ground'), cvI = q('ink'), g = cvG.getContext('2d'), c = cvI.getContext('2d'), title = q('title'), notes = q('notes'), pane = q('patches'), say = q('say'), still = matchMedia('(prefers-reduced-motion: reduce)'), stop = new AbortController(), px = document.createElement('canvas'), pc = px.getContext('2d', { willReadFrequently: true });
  px.width = px.height = 1;
  const uid = 'mtpt' + Math.random().toString(36).slice(2, 8), NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), flt = document.createElementNS(NS, 'filter'), tur = document.createElementNS(NS, 'feTurbulence'), dis = document.createElementNS(NS, 'feDisplacementMap');
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute'; flt.setAttribute('id', uid); flt.setAttribute('x', '-4%'); flt.setAttribute('y', '-4%'); flt.setAttribute('width', '108%'); flt.setAttribute('height', '108%'); tur.setAttribute('type', 'fractalNoise'); tur.setAttribute('baseFrequency', '.045'); tur.setAttribute('numOctaves', '2'); tur.setAttribute('seed', '7'); tur.setAttribute('result', 'n'); dis.setAttribute('in', 'SourceGraphic'); dis.setAttribute('in2', 'n'); dis.setAttribute('scale', '2.4'); dis.setAttribute('xChannelSelector', 'R'); dis.setAttribute('yChannelSelector', 'G'); flt.append(tur, dis); svg.append(flt); root.append(svg);
  const h = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), prof = (t) => Math.min(1, Math.pow(Math.max(0, 1 - t), 1.15) * (.22 + .78 * Math.min(1, t * 8)) * 1.3);
  const parse = (s) => String(s || '').split('|').map((part) => { const k = part.indexOf(':'), v = (k < 0 ? part : part.slice(0, k)).trim().slice(0, 9), t = k < 0 ? [] : part.slice(k + 1).split(';').map((x) => x.trim()).filter(Boolean).slice(0, 3); return { v, t }; }).filter((x) => x.v).slice(0, 7);
  const lum = (s) => { pc.clearRect(0, 0, 1, 1); pc.fillStyle = s; pc.fillRect(0, 0, 1, 1); const d = pc.getImageData(0, 0, 1, 1).data, f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(d[0]) + .7152 * f(d[1]) + .0722 * f(d[2]); }, ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const colours = () => { const e = document.createElement('i'); root.append(e); const get = (v) => { e.style.color = v; return getComputedStyle(e).color; }; col = { ground: get('var(--ground)'), red: get('var(--signal)'), ink: get('var(--ink)') }; e.remove(); col.letter = ratio(col.ground, col.red) >= ratio(col.ink, col.red) ? col.ground : col.ink; };

  /* the patches: each its own shape, cut a little differently for the black plate and the red plate */
  const shapePt = (kind, a) => { const ca = Math.cos(a), sa = Math.sin(a); let rad = 1, sx = 1, sy = 1;
    if (kind === 'square') { const n = 4.4; rad = Math.pow(Math.pow(Math.abs(ca), n) + Math.pow(Math.abs(sa), n), -1 / n) * .84; }
    else if (kind === 'hex') { const m = ((a % (TAU / 6)) + TAU / 6) % (TAU / 6), hr = .9 / Math.cos(m - SP / 6); rad = hr * .8 + .2 * 1; }
    else if (kind === 'capsule') { const n = 3.2; rad = Math.pow(Math.pow(Math.abs(ca), n) + Math.pow(Math.abs(sa), n), -1 / n) * .8; sx = 1.5; sy = .62; }
    else if (kind === 'oval') { sx = 1.2; sy = .82; }
    else if (kind === 'kite') { const b = a - SP / 4, cb = Math.cos(b), sb = Math.sin(b), n = 2.5; rad = Math.pow(Math.pow(Math.abs(cb), n) + Math.pow(Math.abs(sb), n), -1 / n) * .92; sx = ca > 0 ? 1.12 : .8; sy = sa > 0 ? 1.06 : .92; }
    return [ca * rad * sx, sa * rad * sy]; };
  const cutShape = (kind, seed, N, amp) => { const P = []; for (let k = 0; k < N; k++) { const a = TAU * k / N, j = 1 + .03 * Math.sin(3 * a + seed * 2.1) + .022 * Math.sin(5 * a + seed * 3.7) + (h(seed + k, 3) - .5) * amp, p = shapePt(kind, a); P.push([p[0] * j, p[1] * j]); } return P; };
  const makeShapes = () => { shapes = vs.map((v, i) => { const kind = KINDS[i % KINDS.length], k = { round: 1, square: 1, hex: 1, capsule: .86, oval: .95, kite: .98 }[kind], N = 30, hole = cutShape(kind, i + 1, N, .026), red = cutShape(kind, i + 11, N, .026), nz = []; for (let m = 0; m < N; m++) { const a = TAU * m / N; nz.push(clamp(.5 + .32 * Math.sin(2 * a + i * 1.7) + .22 * Math.sin(5 * a + i * 2.9) + (h(i * 9 + m, 1) - .5) * .5, 0, 1)); } let bw = 0, bh = 0; for (const p of hole) { bw = Math.max(bw, Math.abs(p[0])); bh = Math.max(bh, Math.abs(p[1])); } return { kind, k, hole, red, nz, bw, bh, rot: (h(i, 4) - .5) * .34, off: (h(i, 5) - .5) * .3, sl: h(i, 6), sa: .55 + h(i, 7) * .6 }; }); };
  const bAt = (P, a) => { const N = P.length, f = (((a / TAU) % 1) + 1) % 1 * N, i = Math.floor(f) % N, j = (i + 1) % N, u = f - Math.floor(f); return [P[i][0] + (P[j][0] - P[i][0]) * u, P[i][1] + (P[j][1] - P[i][1]) * u]; };
  const poly = (P, k) => { c.beginPath(); P.forEach((p, i) => (i ? c.lineTo(p[0] * k, p[1] * k) : c.moveTo(p[0] * k, p[1] * k))); c.closePath(); };

  /** A cut made with a gouge: starts blunt where the knife went in, pulls out to a point. Quadratic curve from (x0,y0) to (x1,y1). */
  function lens(x0, y0, cx, cy, x1, y1, w, rev, sym) { const m = 12, A = [], B = []; for (let k = 0; k <= m; k++) { const t = k / m, u = 1 - t, x = u * u * x0 + 2 * u * t * cx + t * t * x1, y = u * u * y0 + 2 * u * t * cy + t * t * y1, dx = 2 * u * (cx - x0) + 2 * t * (x1 - cx), dy = 2 * u * (cy - y0) + 2 * t * (y1 - cy), l = Math.hypot(dx, dy) || 1, half = w * (sym ? Math.pow(Math.sin(SP * t), .85) : prof(rev ? 1 - t : t)) / 2; A.push([x - dy / l * half, y + dx / l * half]); B.push([x + dy / l * half, y - dx / l * half]); } c.beginPath(); A.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); for (let k = m; k >= 0; k--) c.lineTo(B[k][0], B[k][1]); c.closePath(); c.fill(); }
  /** The same along the edge of a shape: from angle a0 to a1 at the radius rho (1 is the edge). */
  function arc(P, a0, a1, rho, w, rev) { const p0 = bAt(P, a0), p1 = bAt(P, a1), pm = bAt(P, (a0 + a1) / 2), k = 1 / Math.cos((a1 - a0) / 2); lens(p0[0] * rho, p0[1] * rho, pm[0] * rho * k, pm[1] * rho * k, p1[0] * rho, p1[1] * rho, w, rev, false); }

  /* the tube: one long path, lying in a loose loop, leaving the frame on both sides */
  function build() {
    const wide = W / H >= 1.05, a = .2, d = .6, ay = .34, xs = 1.15, M = 900, D = []; let minY = 9, maxY = -9;
    for (let i = 0; i <= M; i++) { const f = -SP + TAU * i / M, x = xs * (a * f - d * Math.sin(f) + .045 * Math.sin(2 * f + .6)), y = -ay * Math.cos(f) + .05 * Math.sin(1.5 * f + 1) - .035 * f / SP; D.push([x, y]); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    const bf = maxY - minY + .18, U = wide ? Math.min(H * 1.0 / bf, W / 1.5) : Math.min(W * .95, H * .56 / bf), T = U * .18, K = U / 780, ox = wide ? W * .3 : W * .42, oy = wide ? (H - ((maxY - minY) * U + T)) / 2 + T / 2 - minY * U : H * .03 + T / 2 - minY * U;
    const DX = D.map((p) => ox + p[0] * U), DY = D.map((p) => oy + p[1] * U), cum = [0]; for (let i = 1; i <= M; i++) cum.push(cum[i - 1] + Math.hypot(DX[i] - DX[i - 1], DY[i] - DY[i - 1]));
    const len = cum[M], ds = Math.max(2.5, U / 150), E = W + H + T * 4, s0 = -E, n = Math.ceil((len + 2 * E) / ds) + 1, P = new Array(n);
    let t0 = [DX[3] - DX[0], DY[3] - DY[0]], t1 = [DX[M] - DX[M - 3], DY[M] - DY[M - 3]]; const l0 = Math.hypot(t0[0], t0[1]), l1 = Math.hypot(t1[0], t1[1]); t0 = [t0[0] / l0, t0[1] / l0]; t1 = [t1[0] / l1, t1[1] / l1];
    let j = 0; for (let k = 0; k < n; k++) { const s = s0 + k * ds; let x, y; if (s <= 0) { x = DX[0] + t0[0] * s; y = DY[0] + t0[1] * s; } else if (s >= len) { x = DX[M] + t1[0] * (s - len); y = DY[M] + t1[1] * (s - len); } else { while (cum[j + 1] < s) j++; const u = (s - cum[j]) / (cum[j + 1] - cum[j]); x = DX[j] + (DX[j + 1] - DX[j]) * u; y = DY[j] + (DY[j + 1] - DY[j]) * u; } P[k] = { x, y }; }
    for (let k = 0; k < n; k++) { const A = P[Math.max(0, k - 2)], B = P[Math.min(n - 1, k + 2)], dx = B.x - A.x, dy = B.y - A.y, l = Math.hypot(dx, dy) || 1, p = P[k], s = s0 + k * ds, hw = T / 2 * (1 + .05 * Math.sin(s / U * 3.3 + 1.2) + .03 * Math.sin(s / U * 8.1)); p.tx = dx / l; p.ty = dy / l; p.nx = -p.ty; p.ny = p.tx; p.hw = hw; p.hl = hw * (1 + .02 * Math.sin(s * .071 + 2)); p.hr = hw * (1 + .02 * Math.sin(s * .083 + 5)); p.v = p.x > -T * 2 && p.x < W + T * 2 && p.y > -T * 2 && p.y < H + T * 2; }
    G = { P, n, ds, s0, sMax: s0 + (n - 1) * ds, len, U, T, K, wide, ox, oy, gap: U * .58, cell: U * .34, Rs: T * .6, Rb: T * 1.12, sb: NaN, kOver: T * 1.75 };
    const fst = -1.25, ist = Math.round((fst + SP) / TAU * M); G.sSt = cum[ist];
    G.sV = G.sSt + 3.45 * G.gap;
    const i0 = Math.ceil(-s0 / ds), i1 = Math.floor((len - s0) / ds) - 1, skip = Math.ceil(T * 1.6 / ds);
    find: for (let i = i0; i < i1; i++) { const A = P[i], B = P[i + 1]; for (let k = i + skip; k < i1; k++) { const C = P[k], Dd = P[k + 1], r = (B.x - A.x) * (Dd.y - C.y) - (B.y - A.y) * (Dd.x - C.x); if (!r) continue; const u = ((C.x - A.x) * (Dd.y - C.y) - (C.y - A.y) * (Dd.x - C.x)) / r, v = ((C.x - A.x) * (B.y - A.y) - (C.y - A.y) * (B.x - A.x)) / r; if (u >= 0 && u <= 1 && v >= 0 && v <= 1) { G.sb = s0 + (k + v) * ds; break find; } } }
    const nv = at(G.sV); G.vSide = nv.ny < 0 ? 1 : -1;
    /* where the words may stand */
    const pad = Math.max(10, U * .05); let mx = 0; for (let i = 0; i <= M; i++) { const f = -SP + TAU * i / M; if (f > -2.3 && f < 2.3) mx = Math.max(mx, DX[i]); }
    if (wide) { const st = at(G.sSt), x0 = Math.max(mx + T * .5 + U * .05, st.x + G.Rb * 1.22 + U * .03), x1 = W - pad; let top = H; for (let i = 0; i < n; i++) { const p = P[i]; if (p.x > x0 && p.x < x1 && p.y > H * .5) top = Math.min(top, p.y - p.hw); } G.zone = { x: x0, y: Math.max(pad, oy + minY * U - T / 2 + U * .02), w: Math.max(60, x1 - x0), h: Math.max(60, top - U * .05 - T * .7 - Math.max(pad, oy + minY * U - T / 2 + U * .02)) }; }
    else { const y0 = oy + maxY * U + T / 2 + U * .05; G.zone = { x: pad, y: y0, w: W - 2 * pad, h: Math.max(60, H - pad - y0) }; }
    G.thumbA = wide ? -2.2 : -2.5;
  }
  const at = (s) => { const f = (s - G.s0) / G.ds, i = clamp(Math.floor(f), 0, G.n - 2), u = clamp(f - i, 0, 1), a = G.P[i], b = G.P[i + 1], tx = a.tx + (b.tx - a.tx) * u, ty = a.ty + (b.ty - a.ty) * u, l = Math.hypot(tx, ty) || 1; return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, tx: tx / l, ty: ty / l, nx: -ty / l, ny: tx / l, hw: a.hw + (b.hw - a.hw) * u, v: a.v || b.v }; };

  /* the ground: the small marks the gouge leaves standing where the paper was cleared */
  function chatter() {
    g.setTransform(R, 0, 0, R, 0, 0); g.clearRect(0, 0, W, H); g.fillStyle = col.ink; const T = G.T, K = G.K, z = G.zone, ix = z.x - T * .3, iy = z.y - T * .3, ix2 = z.x + z.w + T * .3, iy2 = z.y + z.h + T * .3;
    const mark = (x, y, ang, l, w) => { const ca = Math.cos(ang), sa = Math.sin(ang), qx = -sa, qy = ca; g.beginPath(); g.moveTo(x + qx * w / 2, y + qy * w / 2); g.quadraticCurveTo(x + ca * l * .55 + qx * w * .5, y + sa * l * .55 + qy * w * .5, x + ca * l, y + sa * l); g.quadraticCurveTo(x + ca * l * .4 - qx * w * .7, y + sa * l * .4 - qy * w * .7, x - qx * w / 2, y - qy * w / 2); g.closePath(); g.fill(); };
    for (let side = -1; side <= 1; side += 2) for (let row = 0; row < 4; row++) { let s = G.s0 + h(side + 5, row) * 40; const e = T * (.07 + row * .085 + h(row, side + 9) * .05), den = [1, .8, .55, .3][row];
      while (s < G.sMax) { s += (9 + h(s, row + 3 * side) * 46) * K * (1.2 - den * .5); const p = at(s); if (!p.v || h(s, 8 + row) > den * .8) continue; const jit = (h(s, 4) - .5) * T * .05, x = p.x + side * p.nx * (p.hw + e + jit), y = p.y + side * p.ny * (p.hw + e + jit); if (x > ix && x < ix2 && y > iy && y < iy2) continue; if (x < -20 || x > W + 20 || y < -20 || y > H + 20) continue;
        const ang = Math.atan2(p.ty, p.tx) + (h(s, 6) - .5) * .22 + (h(s, 7) > .995 ? SP / 2 : 0), l = (6 + Math.pow(h(s, 5), 1.6) * 30) * K * (1.15 - row * .15); mark(x, y, ang, l, Math.max(1.3, l * (.09 + h(s, 2) * .07))); } }
    for (let a = 0; a < 90; a++) { const x = h(a, 1) * W, y = h(a, 2) * H; if (x > ix && x < ix2 && y > iy && y < iy2) continue; const l = (4 + h(a, 3) * 7) * K; mark(x, y, h(a, 4) * TAU, l, l * .35); }
  }

  /* drawing */
  function ribbon(a, b, extra) { const i0 = Math.max(0, Math.floor((a - G.s0) / G.ds)), i1 = Math.min(G.n - 1, Math.ceil((b - G.s0) / G.ds)); let run = -1; const P = G.P, go = (ia, ib) => { if (ib - ia < 1) return; c.beginPath(); for (let i = ia; i <= ib; i++) c.lineTo(P[i].x + P[i].nx * (P[i].hl + extra), P[i].y + P[i].ny * (P[i].hl + extra)); for (let i = ib; i >= ia; i--) c.lineTo(P[i].x - P[i].nx * (P[i].hr + extra), P[i].y - P[i].ny * (P[i].hr + extra)); c.closePath(); c.fill(); }; for (let i = i0; i <= i1; i++) { if (P[i].v) { if (run < 0) run = i; } else if (run >= 0) { go(run, i - 1); run = -1; } } if (run >= 0) go(run, i1); }
  function cuts(a, b) {
    const amt = o.cut / 100; if (amt <= 0) return; const T = G.T, cl = G.cell, sh = G.shift, c0 = Math.floor((a - sh) / cl) - 1, c1 = Math.floor((b - sh) / cl); c.fillStyle = col.ground;
    for (let ci = c0; ci <= c1; ci++) for (let k = 0; k < 7; k++) {
      if (h(ci, 70 + k) > amt * 1.05) continue; const t0 = (ci + h(ci, 10 + k)) * cl, len = cl * (.3 + h(ci, 20 + k) * 1.1) * (.6 + amt * .6), s0 = t0 + sh, s1 = s0 + len, sm = (s0 + s1) / 2; if (sm < a || sm > b || s0 < G.s0 || s1 > G.sMax) continue; const Mm = at(sm); if (!Mm.v) continue;
      const nl = Mm.nx * LX + Mm.ny * LY, dark = h(ci, 60 + k) > .84, side = (nl >= 0 ? 1 : -1) * (dark ? -1 : 1), fac = dark ? .32 : .3 + .7 * Math.min(1, Math.abs(nl) * 1.5), v = side * (dark ? .25 + h(ci, 30 + k) * .5 : .18 + h(ci, 30 + k) * .7), w = T * (.05 + Math.pow(h(ci, 40 + k), 1.7) * .13) * fac * (.55 + amt * .75), rev = h(ci, 50 + k) > .5, A = [], B = [], m = 14;
      for (let z = 0; z <= m; z++) { const t = z / m, Q = at(s0 + len * t), cx = Q.x + Q.nx * v * Q.hw, cy = Q.y + Q.ny * v * Q.hw, half = w * prof(rev ? 1 - t : t) / 2; A.push([cx + Q.nx * half, cy + Q.ny * half]); B.push([cx - Q.nx * half, cy - Q.ny * half]); }
      c.beginPath(); A.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); for (let z = m; z >= 0; z--) c.lineTo(B[z][0], B[z][1]); c.closePath(); c.fill(); }
  }
  function valve() {
    const s = G.sV - G.sSt + G.shift; if (s < G.s0 || s > G.sMax) return; const P = at(s); if (!P.v) return; const T = G.T, sd = G.vSide, nx = P.nx * sd, ny = P.ny * sd, sp = o.slip / 100 * G.U * .03 / .74;
    c.save(); c.translate(P.x + nx * P.hw * .9, P.y + ny * P.hw * .9); c.rotate(Math.atan2(ny, nx)); c.scale(T * .74, T * .74);
    const pl = (pts) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); };
    const flange = []; for (let t = -1; t <= 1.001; t += .25) flange.push([.11 - .36 * Math.pow(Math.abs(t), 2.1), t * .33 + (h(t * 9, 1) - .5) * .02]); const stem = [[.04, -.08], [.6, -.074], [.6, .081], [.04, .085]], nut = [[.15, -.185], [.24, -.2], [.33, -.17], [.34, .18], [.25, .2], [.15, .17]];
    c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = col.ground; for (const sh of [flange, nut]) { const ring = [...sh, sh[0]]; for (let k = 0; k < ring.length - 1; k++) { c.lineWidth = .025 + .09 * Math.pow(h(k * 3 + sh.length, 5), 1.3); c.beginPath(); c.moveTo(ring[k][0], ring[k][1]); c.lineTo(ring[k + 1][0], ring[k + 1][1]); c.stroke(); } }
    c.fillStyle = col.red; c.beginPath(); c.rect(.5 + sp / T * .5, -.092 + sp / T * .34, .33, .19); c.fill();
    c.fillStyle = col.ink; for (const sh of [flange, stem, nut]) { pl(sh); c.fill(); }
    c.beginPath(); c.rect(.5, -.105, .05, .21); c.fill(); for (let k = 0; k < 6; k++) { c.beginPath(); c.rect(.58 + k * .05, -.108, .022, .2 + (h(k, 2) - .5) * .02); c.fill(); }
    c.fillStyle = col.ground; const lit = (LX * nx + LY * ny) ; const yy = lit > 0 ? -.05 : .05; lens(.1, yy, .28, yy - .006, .5, yy, .03, false, false); lens(.1, -.13, .16, -.14, .33, -.13, 0, false, false);
    lens(-.2, lit > 0 ? -.22 : .2, -.08, lit > 0 ? -.25 : .23, .02, lit > 0 ? -.19 : .18, .05, true, false); lens(.17, lit > 0 ? -.13 : .12, .25, lit > 0 ? -.14 : .13, .32, lit > 0 ? -.12 : .11, .035, false, false);
    c.restore();
  }
  function patchState(i) {
    const s = G.sSt + (i - pos) * G.gap; if (s < G.s0 + G.ds || s > G.sMax - G.ds) return null; const P = at(s), d = Math.abs(pos - i), w0 = Math.max(0, 1 - d), w = w0 * w0 * (3 - 2 * w0), f = shapes[i], r = G.Rs * (1 + (G.Rb / G.Rs - 1) * w) * f.k, off = f.off * G.T;
    return { i, f, x: P.x + P.nx * off, y: P.y + P.ny * off, r, w, lf: lift[i] || 0, rot: f.rot + (1 - w) * .9 * P.tx * P.ty, over: Math.abs(s - G.sb) < G.kOver + r };
  }
  function drawPatch(it) {
    const { x, y, r, f, lf, rot, i } = it, T = G.T; c.save(); c.translate(x, y); c.rotate(rot); c.scale(r, r);
    c.fillStyle = col.ground; poly(f.hole, 1); c.fill();
    const sp = o.slip / 100 * G.U * .032 * (.55 + f.sl * .9), da = .6 + (f.sl - .5) * 1.1, vx = Math.cos(da) * sp, vy = Math.sin(da) * sp, ca = Math.cos(-rot), sa = Math.sin(-rot);
    c.save(); c.translate((vx * ca - vy * sa) / r, (vx * sa + vy * ca) / r); c.fillStyle = col.red; poly(f.red, 1.025); c.fill();
    const aL = Math.atan2(LY, LX) - rot; c.fillStyle = col.ground; const amt = .45 + o.cut / 100 * .8;
    arc(f.red, aL - 1.15, aL + .45, .87, .085 * amt, false); arc(f.red, aL - .62, aL + .4, .75, .055 * amt, true); arc(f.red, aL + .55, aL + 1.3, .93, .05 * amt, false); arc(f.red, aL + 2.6, aL + 3.3, .86, .03 * amt, false);
    const lab = vs[i].v; c.save(); c.font = '900 100px "Piazzolla", serif'; c.textBaseline = 'alphabetic'; const ws = [...lab].map((ch) => c.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0) || 1, P = Math.min(1.2 * f.bw * 1e4 / total, 150 * f.bh), sc = P / 1e4, sh = i === 0 && o.thumb ? .12 : 0;
    c.translate(sh * Math.cos(G.thumbA + SP), sh * Math.sin(G.thumbA + SP)); c.scale(sc, sc); c.fillStyle = col.letter; let xc = -total / 2; [...lab].forEach((ch, k) => { const w = ws[k]; c.save(); c.translate(xc + w / 2, 35 + (h(i * 7 + k, 2) - .5) * 4); c.rotate((h(i * 7 + k, 3) - .5) * .07); c.fillText(ch, -w / 2, 0); c.restore(); xc += w; }); c.restore();
    c.restore();
    /* black rim, uneven; the red sits a little beside it */
    const N = f.hole.length, rim = (m) => (.085 + .07 * lf) * (.15 + 1.5 * f.nz[m]); c.fillStyle = col.ink; c.beginPath(); f.hole.forEach((p, m) => { const k = 1 + rim(m); m ? c.lineTo(p[0] * k, p[1] * k) : c.moveTo(p[0] * k, p[1] * k); }); c.closePath(); f.hole.forEach((p, m) => (m ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fill('evenodd');
    c.fillStyle = col.ground; for (let k = 0; k < 6; k++) { const a = (k + h(i, 20 + k)) * TAU / 6, B = bAt(f.hole, a), rm = rim(Math.floor(a / TAU * N) % N), ro = 1 + rm * .95, ri = 1 + rm * .2; lens(B[0] * ro, B[1] * ro, B[0] * (ro + ri) / 2 - B[1] * .02, B[1] * (ro + ri) / 2 + B[0] * .02, B[0] * ri, B[1] * ri, .045 + h(i, 30 + k) * .04, false, false); }
    if (lf > .03) for (let k = 0; k < 4; k++) { const a0 = k * TAU / 4 + h(i, 40 + k) * 1.2 + i, span = .5 + h(i, 50 + k) * .7, a1 = a0 + span, am = Math.floor(((a0 + a1) / 2) / TAU * N + N * 4) % N; arc(f.hole, a0, a1, 1 + rim(am) * .62, (.06 + .07 * h(i, 60 + k)) * lf * (.5 + o.cut / 100 * .7), h(i, 70 + k) > .5); }
    c.restore();
  }
  function thumb(it) {
    const T = G.T, Wt = T * (.85 + .2 * it.w), A = G.thumbA, dist = it.r * .78 + T * .05, tx = it.x + Math.cos(A) * dist, ty = it.y + Math.sin(A) * dist, L = (W + H) * 1.3;
    const hwT = (x) => .5 * Wt * (1 + .13 * Math.exp(-Math.pow((x - 1.15 * Wt) / (.5 * Wt), 2)) - .06 * Math.exp(-Math.pow((x - 1.8 * Wt) / (.4 * Wt), 2)) + .16 * x / Wt), cy = (x) => .26 * Wt * Math.pow(x / (3 * Wt), 2);
    c.save(); c.translate(tx, ty); c.rotate(A); const tip = []; for (let k = 0; k <= 14; k++) { const a = SP / 2 + SP * k / 14; tip.push([Math.cos(a) * .53 * Wt, Math.sin(a) * .5 * Wt]); } const top = [], bot = []; for (let x = 0; x <= L; x += Wt * .3) { top.push([x, cy(x) - hwT(x)]); bot.push([x, cy(x) + hwT(x)]); }
    const path = () => { c.beginPath(); tip.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); top.forEach((p) => c.lineTo(p[0], p[1])); for (let k = bot.length - 1; k >= 0; k--) c.lineTo(bot[k][0], bot[k][1]); c.closePath(); };
    c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = col.ground; const ring = [...tip, ...top, ...bot.slice().reverse(), tip[0]]; for (let k = 0; k < ring.length - 1; k++) { c.lineWidth = Wt * (.03 + .2 * Math.pow(h(k >> 1, 3), 1.4)); c.beginPath(); c.moveTo(ring[k][0], ring[k][1]); c.lineTo(ring[k + 1][0], ring[k + 1][1]); c.stroke(); } c.fillStyle = col.ink; path(); c.fill();
    const px0 = -Math.sin(A), py0 = Math.cos(A), litY = (px0 * LX + py0 * LY) > 0 ? -1 : 1; c.fillStyle = col.ground;
    /* nail */ c.beginPath(); for (let k = 0; k <= 24; k++) { const a = TAU * k / 24, ca = Math.cos(a), sa = Math.sin(a), n = 3, rr = Math.pow(Math.pow(Math.abs(ca), n) + Math.pow(Math.abs(sa), n), -1 / n), x = .06 * Wt + ca * rr * .36 * Wt, y = sa * rr * .29 * Wt; k ? c.lineTo(x, y) : c.moveTo(x, y); } c.closePath(); c.fill();
    c.fillStyle = col.ink; for (const yy of [-.12, 0, .12]) lens(.38 * Wt, yy * Wt, .16 * Wt, (yy - .005) * Wt, -.18 * Wt, yy * Wt * .8, .04 * Wt, false, false);
    c.fillStyle = col.ground; for (const [v, a, b, w, rv] of [[.36, .42, 1.7, .05, false], [.24, .7, 2.3, .035, true], [.44, 1.2, 2.6, .028, false], [.12, .6, 1.2, .022, true]]) lens(a * Wt, cy(a * Wt) + litY * v * Wt, (a + b) / 2 * Wt, cy((a + b) / 2 * Wt) + litY * (v + .01) * Wt, b * Wt, cy(b * Wt) + litY * v * Wt, w * Wt, rv, false);
    for (const [x, wdt] of [[1.0, .045], [1.17, .04], [1.34, .032]]) lens(x * Wt, cy(x * Wt) - .3 * Wt, (x - .07) * Wt, cy(x * Wt), x * Wt, cy(x * Wt) + .3 * Wt, wdt * Wt, false, true);
    c.restore();
  }
  function draw() {
    c.setTransform(R, 0, 0, R, 0, 0); c.clearRect(0, 0, W, H); G.shift = G.sSt - pos * G.gap; items = vs.map((v, i) => patchState(i));
    const a = G.s0, b = G.sMax; c.fillStyle = col.ink; ribbon(a, b, 0); cuts(a, b); valve();
    for (const it of items) if (it && !it.over) drawPatch(it);
    if (G.sb === G.sb) { const k = G.kOver; c.fillStyle = col.ground; ribbon(G.sb - k, G.sb + k, G.T * .08); c.fillStyle = col.ink; ribbon(G.sb - k, G.sb + k, 0); cuts(G.sb - k, G.sb + k); }
    for (const it of items) if (it && it.over) drawPatch(it);
    if (o.thumb && items[0]) thumb(items[0]);
  }
  function paint() {
    draw();
    for (let i = 0; i < vs.length; i++) { const it = items[i], b = btns[i], st = sets[i]; st.style.opacity = vis[i].toFixed(3); st.style.visibility = vis[i] > .01 ? 'visible' : 'hidden'; if (!it) { b.style.width = b.style.height = '40px'; b.style.transform = 'translate(-200px,-200px)'; continue; } const w = Math.max(44, 2 * it.r * it.f.bw * 1.02), hh = Math.max(44, 2 * it.r * it.f.bh * 1.02); b.style.width = w.toFixed(1) + 'px'; b.style.height = hh.toFixed(1) + 'px'; b.style.transform = 'translate(' + (it.x - w / 2).toFixed(1) + 'px,' + (it.y - hh / 2).toFixed(1) + 'px) rotate(' + it.rot.toFixed(3) + 'rad)'; }
  }

  /* words */
  function place() {
    const z = G.zone; title.textContent = o.title; title.hidden = !o.title; let fs = Math.min(z.w * .125, z.h * .24, 118 * G.K * 1.3), ts = 12, th = 0, mh = 0; notes.style.width = z.w + 'px'; title.style.width = z.w + 'px';
    for (let t = 0; t < 16; t++) { ts = Math.max(14, Math.min(fs * .4, 30)); title.style.fontSize = ts + 'px'; notes.style.fontSize = fs + 'px'; mh = 0; for (const s of sets) mh = Math.max(mh, s.offsetHeight); th = o.title ? title.offsetHeight + ts * .7 : 0; const room = z.h - th; if (mh <= room || fs <= 9) break; fs = Math.max(9, fs * Math.max(.55, Math.min(.97, Math.sqrt(Math.max(1, room) / mh)))); }
    title.style.left = z.x + 'px'; title.style.top = z.y + 'px'; notes.style.left = z.x + 'px'; notes.style.top = (z.y + th) + 'px'; dis.setAttribute('scale', clamp(fs * .05, 1, 3.4).toFixed(2));
  }
  function rebuild() {
    vs = parse(o.notes); idx = clamp(idx, 0, Math.max(0, vs.length - 1)); pos = clamp(pos, 0, Math.max(0, vs.length - 1)); notes.textContent = ''; pane.textContent = ''; sets = []; btns = []; vis = []; lift = []; makeShapes();
    vs.forEach((v, i) => { const st = document.createElement('div'), ul = document.createElement('ul'); st.className = 'mt-patched-tube__set'; st.setAttribute('role', 'group'); st.setAttribute('aria-label', 'Version ' + v.v); ul.style.filter = 'url(#' + uid + ')'; for (const t of v.t) { const li = document.createElement('li'); li.textContent = t; ul.append(li); } st.append(ul); notes.append(st); sets.push(st);
      const b = document.createElement('button'); b.type = 'button'; b.className = 'mt-patched-tube__patch'; b.setAttribute('aria-label', 'Version ' + v.v); b.addEventListener('click', () => { if (swiped) { swiped = false; return; } choose(i, true); }, { signal: stop.signal }); b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { hov = i; wake(); } }, { signal: stop.signal }); b.addEventListener('pointerleave', () => { if (hov === i) { hov = -1; wake(); } }, { signal: stop.signal }); pane.append(b); btns.push(b); vis.push(i === idx ? 1 : 0); lift.push(i === idx ? 1 : 0); });
    mark();
  }
  function mark() { vs.forEach((v, i) => { btns[i].tabIndex = i === idx ? 0 : -1; btns[i].setAttribute('aria-current', i === idx ? 'true' : 'false'); sets[i].setAttribute('aria-hidden', i === idx ? 'false' : 'true'); sets[i].inert = i !== idx; }); say.textContent = vs[idx] ? vs[idx].v + ': ' + vs[idx].t.join('. ') : ''; }
  function choose(i, user) { if (!vs.length) return; i = clamp(i, 0, vs.length - 1); if (i === idx) return; idx = i; mark(); wake(); if (user) root.dispatchEvent(new CustomEvent('mt-choose', { bubbles: true, detail: { index: i, version: vs[i].v, notes: vs[i].t.slice() } })); }
  const tick = (ms) => { beat = 0; const dt = Math.min(.05, Math.max(0, ms - last) / 1000 || .016); last = ms; let busy = false, e = idx - pos; pv += (e * 42 - pv * 13) * dt; pos += pv * dt; if (Math.abs(e) < .0008 && Math.abs(pv) < .01) { pos = idx; pv = 0; } else busy = true;
    for (let i = 0; i < vs.length; i++) { const tv = i === idx && Math.abs(pos - idx) < 1.15 ? 1 : 0, k = tv > vis[i] ? 6 : 16; vis[i] += (tv - vis[i]) * (1 - Math.exp(-dt * k)); if (Math.abs(tv - vis[i]) < .01) vis[i] = tv; else busy = true; const tl = i === idx ? 1 : i === hov ? .42 : 0; lift[i] += (tl - lift[i]) * (1 - Math.exp(-dt * 9)); if (Math.abs(tl - lift[i]) < .01) lift[i] = tl; else busy = true; }
    paint(); if (busy && near && !gone) beat = requestAnimationFrame(tick); };
  const rest = () => { pos = idx; pv = 0; for (let i = 0; i < vs.length; i++) { vis[i] = i === idx ? 1 : 0; lift[i] = i === idx ? 1 : i === hov ? .42 : 0; } paint(); };
  function wake() { if (!G) return; if (still.matches) { rest(); return; } if (!beat && near && !gone) { last = performance.now(); beat = requestAnimationFrame(tick); } }
  const on = (el, k, f, p) => el.addEventListener(k, f, { signal: stop.signal, ...p });
  on(pane, 'keydown', (e) => { const k = e.key; let j = idx; if (k === 'ArrowRight' || k === 'ArrowDown') j = idx + 1; else if (k === 'ArrowLeft' || k === 'ArrowUp') j = idx - 1; else if (k === 'Home') j = 0; else if (k === 'End') j = vs.length - 1; else return; e.preventDefault(); j = clamp(j, 0, vs.length - 1); if (j !== idx) { choose(j, true); btns[j].focus({ preventScroll: true }); } });
  on(root, 'pointerdown', (e) => { swiped = false; if (e.pointerType !== 'mouse') swipe = { x: e.clientX, id: e.pointerId }; }); on(root, 'pointermove', (e) => { if (!swipe || e.pointerId !== swipe.id) return; const dx = e.clientX - swipe.x; if (Math.abs(dx) > 48) { swipe.x = e.clientX; swiped = true; choose(idx + (dx < 0 ? 1 : -1), true); } }); for (const k of ['pointerup', 'pointercancel']) on(root, k, () => { swipe = null; });
  const refit = () => { if (!W) return; colours(); build(); place(); chatter(); if (still.matches) rest(); else paint(); };
  const size = new ResizeObserver(() => { const w = root.clientWidth, hh = root.clientHeight; if (!w || !hh || (w === W && hh === H)) return; W = w; H = hh; R = Math.min(2, devicePixelRatio || 1); for (const cv of [cvG, cvI]) { cv.width = Math.round(W * R); cv.height = Math.round(H * R); } refit(); }), eye = new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) wake(); else { cancelAnimationFrame(beat); beat = 0; } }), look = new MutationObserver(() => { if (W) { colours(); chatter(); paint(); } });
  rebuild();
  Promise.all([document.fonts.load('900 60px "Piazzolla"', '2.4.1'), document.fonts.load('800 60px "Piazzolla"', 'Search finds'), document.fonts.load('italic 800 30px "Piazzolla"', 'What')]).then(() => { if (!gone) { size.observe(root); eye.observe(root); look.observe(root, { attributes: true, attributeFilter: ['style', 'class'] }); } });
  return {
    update(v) { const was = o.notes; o = { ...o, ...v }; if (o.notes !== was) rebuild(); if (W) { refit(); } },
    destroy() { gone = true; stop.abort(); cancelAnimationFrame(beat); size.disconnect(); eye.disconnect(); look.disconnect(); notes.textContent = ''; pane.textContent = ''; title.textContent = ''; say.textContent = ''; svg.remove(); cvG.width = 0; cvI.width = 0; },
  };
}
