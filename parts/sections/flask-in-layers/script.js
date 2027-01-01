// A flask taken apart along its own axis. Every piece is a separate rendering (same camera, same lamp); the page only slides them along that axis.
// Scroll, dragging, the wheel, the arrow keys and the one slider all set a single number, how far apart (0 closed, 1 fully apart), and every piece, shadow and name follows from it.
const P = 'mt-flask-in-layers';
const GEO = {"ppu":52,"ax":0.86365,"ay":-0.46947,"az":0.18358,"layers":{"base":{"u":-14.712,"v":2.308,"w":6.712,"h":9.423},"shellfar":{"u":-1.269,"v":4.519,"w":7.942,"h":8.846},"shellnear":{"u":-12.346,"v":4.5,"w":18.038,"h":10.904},"glass":{"u":-11.25,"v":3.769,"w":17.577,"h":9.385},"seal":{"u":2.769,"v":4.846,"w":4.654,"h":7.5},"stopper":{"u":3.365,"v":4.673,"w":5.846,"h":6.538},"cup":{"u":0.135,"v":6.269,"w":11.615,"h":10.0}},"shadows":{"base":{"u":-14.333,"v":1.444,"w":7.111,"h":10.444},"shell":{"u":-11.889,"v":2.556,"w":20.333,"h":11.111},"glass":{"u":-10.333,"v":1.444,"w":16.556,"h":8.889},"seal":{"u":3.556,"v":2.667,"w":5.667,"h":9.111},"stopper":{"u":4.111,"v":2.333,"w":7.111,"h":8.0},"cup":{"u":0.889,"v":3.778,"w":12.889,"h":11.0}}};
const PPU = GEO.ppu, AX = GEO.ax, AZ = GEO.az;
const SHX = AX + (-GEO.ay / 0.97) * 0.08, SHZ = AZ + (-GEO.ay / 0.97) * -0.17; // where a shadow goes for every cm its piece goes along the axis
const ZC = 14.5;
const ORDER = ['base', 'shellfar', 'glass', 'shellnear', 'seal', 'stopper', 'cup'];
// d: cm along the axis it travels · s: when it starts · l: how long it takes (both in shares of the whole movement) · w: weight, light ones land with a small bounce, heavy ones arrive dead
// z: middle of the piece on the axis (cm from the foot) · r: half its thickness
const PIECE = {
  cup: { d: 34.4, s: 0.0, l: 0.46, w: 0.15, z: 21.4, r: 4.25 },
  stopper: { d: 26.3, s: 0.08, l: 0.46, w: 0.3, z: 21.6, r: 3.1 },
  seal: { d: 22.4, s: 0.16, l: 0.42, w: 0.05, z: 20.3, r: 3.7 },
  glass: { d: 19.8, s: 0.26, l: 0.54, w: 0.7, z: 11.8, r: 3.7 },
  shell: { d: 0, s: 0, l: 1, w: 1, z: 11.4, r: 4.3 },
  base: { d: -3.2, s: 0.52, l: 0.48, w: 0.9, z: 1.3, r: 4.55 },
};
const IDS = Object.keys(PIECE);
// Where each name stands, and how its line runs. Every one different on purpose.
// t: cm along the axis from the middle of the piece · side: +1 the upper edge, -1 the lower edge · ang: direction of the line in degrees (0 right, 90 up) · len: its length in cm · run: a flat piece at the end in px (negative runs left)
// al: the words start at the end of the line (l) or finish there (r) · tick: a short crossbar where it meets the piece
const LAB = {
  cup: { t: -3.4, side: -1, ang: -70, len: 5.4, run: 0, al: 'l', wide: 1 },
  stopper: { t: 0.2, side: 1, ang: 124, len: 3.4, run: 0, al: 'r' },
  seal: { t: 0.4, side: -1, ang: -78, len: 8.4, run: 64, al: 'l', tick: 1 },
  glass: { t: 3.4, side: 1, ang: 118, len: 6.2, run: -26, al: 'r', tick: 1 },
  base: { t: 0.2, side: 1, ang: 104, len: 4.6, run: 0, al: 'r', wide: 1 },
};
const INSIDE = { shell: { t: -3.1 } };
const AC0 = (0 + 25.6) / 2 - ZC; // the middle of the closed flask, on the axis
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const sstep = (x) => x * x * (3 - 2 * x);
const ease = (u, w) => {
  u = clamp(u, 0, 1); if (u <= 0 || u >= 1) return u;
  if (w >= 0.6) return u * u * u * (u * (6 * u - 15) + 10);
  const c = 1.2 * (1 - w) * 0.5; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2);
};
const unit = (p, id) => clamp((p - PIECE[id].s) / PIECE[id].l, 0, 1);
/** The size in the layout, also while the block around it flies in or turns (getBoundingClientRect would give the stretched size). */
const boxOf = (el) => { const c = getComputedStyle(el); return { w: parseFloat(c.width) || el.offsetWidth, h: parseFloat(c.height) || el.offsetHeight }; };
const AN = Math.hypot(AX, AZ);
const COS = AX / AN, SIN = AZ / AN;         // the axis on the screen rises to the right by this angle
const ANGLE = Math.atan2(SIN, COS) * 180 / Math.PI;
const NU = [-SIN, -COS];                    // unit step at a right angle to the axis, towards the top of the screen (y down)

export function mount(root, options = {}) {
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
  let o = { spread: 100, notes: true, pace: 1.6, ...options };
  const pics = {}; $$(`.${P}__pic`).forEach((i) => { pics[i.dataset.layer] = i; });
  const shimg = {}; $$('[data-shadow]').forEach((i) => { shimg[i.dataset.shadow] = i; });
  const leads = {}; $$('[data-lead]').forEach((l) => { leads[l.dataset.lead] = l; });
  const tags = {}; $$(`.${P}__name`).forEach((l) => { tags[l.dataset.piece] = l; });
  const canvas = $(`.${P}__shade`), ctx = canvas.getContext('2d');
  const title = $(`.${P}__title`), axisLine = $(`.${P}__axis line`), go = $(`.${P}__go`), knob = $(`.${P}__knob`), word = $(`.${P}__word`), fill = $(`.${P}__fill`);
  const ticks = $$(`.${P}__tick`);
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  const was = { state: root.dataset.state, notes: root.dataset.notes, label: go.getAttribute('aria-label') };

  let p = 0, pt = 0, tween = null, raf = 0, last = 0, W = 0, H = 0, alive = true, visible = true, drag = null, tdrag = null, introDone = false, lastTop = null, lastP = -1;
  let K = 20, FX = 0, FY = 0, AC1 = AC0, TL = 200, KW = 90, GX = 0, GY = 0;
  const timers = new Set();
  const sizes = {}; // what each name measures, in layout pixels

  /* ---------- where everything is for a given p ---------- */
  const spread = () => clamp((+o.spread || 100) / 100, 0.4, 1.4);
  function fractions(q) { const f = {}; for (const id of IDS) f[id] = PIECE[id].d ? ease(unit(q, id), PIECE[id].w) : 0; return f; }
  /** The camera looks along the axis: it holds the middle of the closed flask still, and while the pieces part it slides on towards the cup, so the cup ends up running out of the frame. */
  function pan1() {
    const sp = spread(), gc = GEO.layers.cup, gb = GEO.layers.base, cut = W < 560 ? 0.42 : 0.3;
    const ac = ((FX - W) / K + gc.u + gc.w * (1 - cut) + PIECE.cup.d * sp * AX) / AX;
    const acMax = (FX / K + gb.u + PIECE.base.d * sp * AX + gb.w * 0.4) / AX;
    return Math.max(AC0, Math.min(ac, acMax));
  }
  function camera() { const ac = AC0 + (AC1 - AC0) * sstep(p); return { k: K, ox: FX - K * ac * AX, oy: FY + K * ac * AZ }; }

  /** The line and the words of one name: the end of its line, the block of words, before anything is pushed back inside the frame. */
  function labelGeom(id, k, ox, oy, f) {
    const pc = PIECE[id], s = LAB[id], tg = tags[id]; if (!s || !tg || !tg.offsetWidth) return null;
    const sz = sizes[id] || (sizes[id] = { w: tg.offsetWidth, h: tg.offsetHeight });
    const a = pc.z - ZC + pc.d * spread() * f[id] + s.t, sc = W < 560 ? 0.6 : 1;
    const sx = ox + k * a * AX + NU[0] * s.side * pc.r * k * 0.96, sy = oy - k * a * AZ + NU[1] * s.side * pc.r * k * 0.96;
    const rad = s.ang * Math.PI / 180, len = Math.max(s.len * k * sc, 30);
    let ex = sx + Math.cos(rad) * len, ey = sy - Math.sin(rad) * len, rx = ex + (s.run || 0) * sc, ry = ey;
    const up = s.ang > 0 && s.ang < 180, gap = 5;
    let bx = s.al === 'l' ? Math.min(ex, rx) : Math.max(ex, rx) - sz.w, by = up ? ry - sz.h - gap : ry + gap;
    const cx = clamp(bx, 8, Math.max(8, W - sz.w - 8)), cy = clamp(by, 8, Math.max(8, H - sz.h - 8)), dx = cx - bx, dy = cy - by;
    ex += dx; rx += dx; ey += dy; ry += dy; bx = cx; by = cy;
    const tx = s.tick ? [-NU[0] * 5, -NU[1] * 5] : null;
    return { id, s, sx, sy, ex, ey, rx, ry, bx, by, up, tx };
  }

  function render() {
    if (!W || !H) return;
    const f = fractions(p), { k, ox, oy } = camera(), sp = spread();
    for (const id of ORDER) {
      const g = GEO.layers[id], pc = id.startsWith('shell') ? 'shell' : id, off = PIECE[pc].d * sp * f[pc];
      const el = pics[id]; if (!el) continue;
      el.style.width = `${g.w * PPU}px`; el.style.height = `${g.h * PPU}px`;
      el.style.transform = `translate3d(${(ox + k * (g.u + off * AX)).toFixed(2)}px, ${(oy + k * (-g.v - off * AZ)).toFixed(2)}px, 0) scale(${(k / PPU).toFixed(5)})`;
    }
    // shadows: the lightest place of each one wins, so pieces inside each other never make a darker patch
    const cs = 0.5, cw = canvas.width, ch = canvas.height;
    ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cw, ch); ctx.globalCompositeOperation = 'darken'; ctx.imageSmoothingQuality = 'low';
    for (const id of IDS) {
      const g = GEO.shadows[id], im = shimg[id]; if (!g || !im || !im.complete || !im.naturalWidth) continue;
      const off = PIECE[id].d * sp * f[id];
      ctx.drawImage(im, (ox + k * (g.u + off * SHX)) * cs, (oy + k * (-g.v - off * SHZ)) * cs, g.w * k * cs, g.h * k * cs);
    }
    // names: each one arrives when its own piece has arrived
    for (const id of IDS) {
      const tg = tags[id]; if (!tg) continue;
      if (INSIDE[id]) {   // stamped into the steel: lies along the axis on the body of the shell
        if (!tg.offsetWidth) continue;
        const sz = sizes[id] || (sizes[id] = { w: tg.offsetWidth, h: tg.offsetHeight }), a = PIECE[id].z - ZC + INSIDE[id].t;
        const cx = ox + k * a * AX, cy = oy - k * a * AZ;
        tg.style.transform = `translate3d(${(cx - sz.w / 2).toFixed(1)}px, ${(cy - sz.h / 2).toFixed(1)}px, 0) rotate(${(-ANGLE).toFixed(2)}deg)`; tg.style.opacity = ''; continue;
      }
      const g = labelGeom(id, k, ox, oy, f), ln = leads[id]; if (!g) continue;
      if (g.s.wide && W < 560) { tg.style.visibility = 'hidden'; tg.style.opacity = '0'; if (ln) ln.style.opacity = '0'; continue; }
      const u = unit(p, id), vis = sstep(clamp((W - 18 - g.sx) / 50, 0, 1)) * sstep(clamp((g.sx + 10) / 30, 0, 1));   // a name whose piece is out of the frame does not stand there alone
      const al = sstep(clamp((u - 0.7) / 0.26, 0, 1)) * vis, a = sstep(clamp((u - 0.84) / 0.16, 0, 1)) * vis;
      const pts = []; if (g.tx) pts.push([g.sx + g.tx[0], g.sy + g.tx[1]], [g.sx - g.tx[0], g.sy - g.tx[1]]); pts.push([g.sx, g.sy], [g.ex, g.ey]); if (Math.abs(g.rx - g.ex) > 0.5) pts.push([g.rx, g.ry]);
      if (ln) {
        let tot = 0; const segs = []; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(d); tot += d; }
        let rest = tot * al; const out = [pts[0]];
        for (let i = 1; i < pts.length; i++) { if (rest <= 0) break; const d = segs[i - 1], q = d ? Math.min(1, rest / d) : 1; out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * q, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * q]); rest -= d; }
        ln.setAttribute('points', out.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ')); ln.style.opacity = al > 0.001 ? '1' : '0';
      }
      tg.style.opacity = String(a); tg.style.transform = `translate3d(${g.bx.toFixed(1)}px, ${(g.by + (1 - a) * 6 * (g.up ? 1 : -1)).toFixed(1)}px, 0)`; tg.dataset.al = g.s.al;
      tg.style.visibility = a <= 0.001 ? 'hidden' : 'visible';
    }
    // the slider: the tab rides on its scale
    const kx = p * Math.max(0, TL - KW); knob.style.transform = `translate3d(${kx.toFixed(1)}px, 0, 0)`; fill.style.setProperty('--fw', (kx + KW / 2).toFixed(1));
    if (Math.abs(p - lastP) > 1e-5 || lastP < 0) {
      lastP = p; root.style.setProperty('--p', p.toFixed(4));
      const n = IDS.filter((id) => id !== 'shell' && unit(p, id) >= 0.999).length, state = p < 0.004 ? 'closed' : p > 0.996 ? 'apart' : 'parting';
      root.dataset.state = state;
      go.setAttribute('aria-valuenow', String(Math.round(p * 100)));
      go.setAttribute('aria-valuetext', state === 'closed' ? 'Closed' : state === 'apart' ? 'Taken apart, all six pieces' : `${n} of 5 moving pieces parted`);
    }
  }

  /* ---------- movement ---------- */
  function wake() { if (!raf && visible && alive) { last = 0; raf = requestAnimationFrame(loop); } }
  function loop(ts) {
    raf = 0; const dt = last ? Math.min(64, ts - last) : 16; last = ts;
    if (tween) {
      tween.at += dt; const u = clamp(tween.at / tween.ms, 0, 1); p = tween.from + (tween.to - tween.from) * (u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
      if (u >= 1) { p = pt = tween.to; tween = null; }
    } else if (p !== pt) { p += (pt - p) * (1 - Math.exp(-dt / 70)); if (Math.abs(pt - p) < 2e-4) p = pt; }
    render();
    if (tween || p !== pt) raf = requestAnimationFrame(loop);
  }
  const still = () => { tween = null; };
  function setTarget(v) { still(); pt = clamp(v, 0, 1); if (mq.matches) p = pt; render(); wake(); }
  function run(to, ms) {
    to = clamp(to, 0, 1); if (mq.matches || ms <= 0) { tween = null; p = pt = to; render(); return; }
    pt = to; tween = { from: p, to, at: 0, ms }; wake();
  }
  const pace = (d) => Math.max(500, (+o.pace || 1.6) * 1000 * Math.max(0.35, d));

  /* ---------- the page scrolls: the flask follows ---------- */
  const scrolls = () => { const e = document.scrollingElement; return !!e && e.scrollHeight > e.clientHeight + 2; };
  function scrollP() {
    const e = document.scrollingElement, r = root.getBoundingClientRect(), vh = innerHeight, left = e.scrollHeight - e.clientHeight - e.scrollTop;
    const from = vh * 0.82, end = Math.min(from - 160, Math.max((vh - Math.min(r.height, vh)) / 2, r.top - left));
    return clamp((from - r.top) / (from - end), 0, 1);
  }
  function onScroll() {
    const r = root.getBoundingClientRect(), before = lastTop; lastTop = r.top;
    if (!visible || drag || tdrag || tween || before === null || r.top === before || !scrolls()) return;
    introDone = true; pt = scrollP(); if (mq.matches) p = pt; render(); wake();
  }
  function onWheel(e) {
    if (e.ctrlKey || scrolls()) return;
    const dy = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 16 : 1); if (!dy) return;
    introDone = true; setTarget((tween ? tween.to : pt) + dy / 1500);
  }

  /* ---------- drag the flask along its own axis; the slider; keys ---------- */
  const scaleOf = () => { const rr = root.getBoundingClientRect(); return rr.width / (root.offsetWidth || 1) || 1; };
  function down(e) {
    if (e.button > 0 || e.target.closest(`.${P}__go`)) return;
    introDone = true; still(); drag = { id: e.pointerId, x: e.clientX, y: e.clientY, p0: p, sc: scaleOf() }; pt = p;
    try { root.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    root.dataset.drag = '1';
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = (e.clientX - drag.x) / drag.sc, dy = (e.clientY - drag.y) / drag.sc; pt = clamp(drag.p0 + (dx * COS - dy * SIN) / (W * 0.62), 0, 1); if (mq.matches) p = pt; render(); wake();
  }
  function up(e) {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null; delete root.dataset.drag; try { root.releasePointerCapture(e.pointerId); } catch { /* released */ }
  }
  /** Where along the scale a pointer is, in px from its left end (the scale is turned by the angle of the axis). */
  function along(e) {
    const rr = root.getBoundingClientRect(), sc = rr.width / (root.offsetWidth || 1) || 1;
    return ((e.clientX - rr.left) / sc - GX) * COS - ((e.clientY - rr.top) / sc - GY) * SIN;
  }
  function tdown(e) {
    if (e.button > 0) return; introDone = true; still();
    const s = along(e), kx = p * Math.max(0, TL - KW), onKnob = s >= kx - 6 && s <= kx + KW + 6;
    tdrag = { id: e.pointerId, s0: s, kx0: kx, on: onKnob, moved: false, x: e.clientX, y: e.clientY }; pt = p;
    try { go.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    if (!onKnob) { tdrag.moved = true; tset(s - KW / 2); }
    e.preventDefault();
  }
  function tset(x) { pt = clamp(x / Math.max(1, TL - KW), 0, 1); if (mq.matches) p = pt; render(); wake(); }
  function tmove(e) {
    if (!tdrag || e.pointerId !== tdrag.id) return;
    if (!tdrag.moved && Math.hypot(e.clientX - tdrag.x, e.clientY - tdrag.y) < 4) return;
    tdrag.moved = true; tset(tdrag.kx0 + (along(e) - tdrag.s0));
  }
  function tup(e) {
    if (!tdrag || e.pointerId !== tdrag.id) return;
    const wasClick = tdrag.on && !tdrag.moved; tdrag = null; try { go.releasePointerCapture(e.pointerId); } catch { /* released */ }
    if (wasClick && e.type === 'pointerup') toggle();
  }
  function key(e) {
    const base = tween ? tween.to : pt; let to = null;
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); return; }
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') to = base + 0.1; else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') to = base - 0.1;
    else if (e.key === 'PageUp') to = base + 0.34; else if (e.key === 'PageDown') to = base - 0.34; else if (e.key === 'End') to = 1; else if (e.key === 'Home') to = 0;
    if (to === null) return; e.preventDefault(); introDone = true; setTarget(to);
  }
  function toggle() { introDone = true; const to = (tween ? tween.to : pt) > 0.5 ? 0 : 1; run(to, pace(Math.abs(to - p))); }

  /* ---------- size, words, start ---------- */
  /** The name of the flask is set along the axis, in the lower left, as large as its box allows; the pieces stand in front of it and cover its top edge. */
  function setTitle(rp) {
    const pad = Math.max(16, Math.min(44, W * 0.026)), wide = W >= 560;
    title.style.fontSize = ''; title.style.overflowWrap = '';
    const Lt = Math.max(120, (wide ? W * 0.5 : W * 0.86) / COS), maxFs = Math.min(H * 0.27, 210);
    // the top edge of its box runs parallel to the axis, a little inside the lower edge of the thickest piece
    const place = (fs) => { const D = rp * 0.96 - fs * 0.13 + (wide ? 0 : rp * 0.55); const t0 = (pad - FX) / COS, x0 = FX + COS * t0 + SIN * D, y0 = FY - SIN * t0 + COS * D; return { x0, y0 }; };
    title.style.width = `${Lt}px`;
    let fs = maxFs, n = 0;
    for (; fs > 15 && n < 120; fs -= 3, n++) {
      title.style.fontSize = `${fs}px`; const { y0 } = place(fs);
      if (title.scrollWidth <= title.clientWidth + 1 && y0 + COS * title.offsetHeight <= H - pad * 0.55) break;
    }
    title.style.fontSize = `${Math.max(15, fs)}px`;
    if (title.scrollWidth > title.clientWidth + 1) title.style.overflowWrap = 'anywhere';
    const { x0, y0 } = place(Math.max(15, fs));
    title.style.transform = `translate3d(${x0.toFixed(1)}px, ${y0.toFixed(1)}px, 0) rotate(${(-ANGLE).toFixed(2)}deg)`;
  }
  /** The scale runs parallel to the flask above its upper edge, starting a little in from the left. Its box is 44 high and turns about its top left corner. */
  function setGo(rp) {
    const pad = Math.max(16, Math.min(44, W * 0.026)), up = rp + 40;
    TL = clamp(Math.min(W * 0.33, 500), 160, Math.max(160, W - pad * 2));
    const startX = W < 560 ? pad : W * 0.085, tr = (startX + SIN * up - FX) / COS;
    const mx = FX + COS * tr + NU[0] * up, my = FY - SIN * tr + NU[1] * up;   // where the middle line of the scale starts
    GX = mx + NU[0] * 22; GY = my + NU[1] * 22;
    go.style.width = `${TL}px`; go.style.transform = `translate3d(${GX.toFixed(1)}px, ${GY.toFixed(1)}px, 0) rotate(${(-ANGLE).toFixed(2)}deg)`;
    KW = Math.min(knob.offsetWidth || 90, TL * 0.6);
    ticks.forEach((t, i) => { const id = ['cup', 'stopper', 'seal', 'glass', 'base'][i]; if (id) t.style.left = `${(KW / 2 + (PIECE[id].s + PIECE[id].l) * Math.max(0, TL - KW)).toFixed(1)}px`; });
  }
  function layout() {
    const b = boxOf(root); if (!b.w || !b.h) return;
    W = b.w; H = b.h; const vis = W < 560 ? 40 : 54;
    K = Math.min(W / vis, H * 0.052); FX = W * 0.5; FY = H * (W / H > 1.5 ? 0.43 : 0.4);
    const cw = Math.max(2, Math.round(W * 0.5)), ch = Math.max(2, Math.round(H * 0.5));
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    for (const id of IDS) delete sizes[id];
    AC1 = pan1();
    // the inside name: its size follows the flask
    root.style.setProperty('--es', `${clamp(K * 0.5, 9, 16).toFixed(1)}px`);
    const rp = 4.55 * K;
    setTitle(rp);
    // the drawn axis, behind the pieces
    const t = SIN / COS; axisLine.setAttribute('x1', '0'); axisLine.setAttribute('y1', (FY + FX * t).toFixed(1)); axisLine.setAttribute('x2', String(W)); axisLine.setAttribute('y2', (FY - (W - FX) * t).toFixed(1));
    setGo(rp);
    root.dataset.ready = '1';
    lastP = -1; render();
  }
  const ro = new ResizeObserver(layout); ro.observe(root);
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) { wake(); if (scrolls()) { pt = scrollP(); wake(); } } }, { threshold: 0.01 }); io.observe(root);
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (alive) fn(); }, ms); timers.add(t); return t; };
  function opening() {
    if (introDone || scrolls()) { if (scrolls()) { pt = scrollP(); p = mq.matches ? pt : p; render(); wake(); } return; }
    introDone = true; if (mq.matches) { p = pt = 1; render(); return; }
    later(() => { if (!drag && !tdrag && pt === 0) run(1, clamp((+o.pace || 1.6) * 1000 * 0.9, 900, 3000)); }, 140);
  }
  const imgs = [...Object.values(pics), ...Object.values(shimg)];
  const ready = Promise.race([Promise.all(imgs.map((im) => (im.complete && im.naturalWidth ? 0 : new Promise((r) => { im.addEventListener('load', r, { once: true }); im.addEventListener('error', r, { once: true }); })))), new Promise((r) => setTimeout(r, 1500))]);
  ready.then(() => { if (!alive) return; for (const id of IDS) delete sizes[id]; render(); opening(); });
  document.fonts?.ready.then(() => { if (alive) layout(); });
  const onMq = () => { if (mq.matches) { tween = null; p = pt; render(); } }; mq.addEventListener('change', onMq);
  const label = () => { const t = (word.textContent || '').trim(); go.setAttribute('aria-label', `${t || 'Take it apart'}. Drag along the flask, or use the arrow keys.`); };
  root.dataset.notes = o.notes === false ? '0' : '1'; label();
  root.addEventListener('pointerdown', down); root.addEventListener('pointermove', move); root.addEventListener('pointerup', up); root.addEventListener('pointercancel', up);
  root.addEventListener('wheel', onWheel, { passive: true }); addEventListener('scroll', onScroll, { passive: true }); lastTop = root.getBoundingClientRect().top;
  go.addEventListener('pointerdown', tdown); go.addEventListener('pointermove', tmove); go.addEventListener('pointerup', tup); go.addEventListener('pointercancel', tup); go.addEventListener('keydown', key);
  layout();

  return {
    update(next) {
      o = { ...o, ...next }; root.dataset.notes = o.notes === false ? '0' : '1'; label(); layout(); wake();
    },
    replay() { still(); p = pt = 0; lastP = -1; render(); introDone = false; opening(); },
    destroy() {
      alive = false; cancelAnimationFrame(raf); raf = 0; timers.forEach(clearTimeout); timers.clear(); ro.disconnect(); io.disconnect(); mq.removeEventListener('change', onMq);
      root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', move); root.removeEventListener('pointerup', up); root.removeEventListener('pointercancel', up);
      root.removeEventListener('wheel', onWheel); removeEventListener('scroll', onScroll);
      go.removeEventListener('pointerdown', tdown); go.removeEventListener('pointermove', tmove); go.removeEventListener('pointerup', tup); go.removeEventListener('pointercancel', tup); go.removeEventListener('keydown', key);
      imgs.forEach((im) => im.removeAttribute('style')); Object.values(tags).forEach((t) => { t.removeAttribute('style'); t.removeAttribute('data-al'); }); Object.values(leads).forEach((l) => { l.removeAttribute('style'); l.setAttribute('points', ''); });
      ticks.forEach((t) => t.removeAttribute('style')); ['width', 'fontSize', 'transform', 'overflowWrap'].forEach((k) => { title.style[k] = ''; go.style[k] = ''; }); knob.removeAttribute('style'); fill.removeAttribute('style');
      axisLine.setAttribute('x1', '0'); axisLine.setAttribute('y1', '0'); axisLine.setAttribute('x2', '0'); axisLine.setAttribute('y2', '0');
      root.style.removeProperty('--p'); root.style.removeProperty('--es'); canvas.removeAttribute('width'); canvas.removeAttribute('height');
      delete root.dataset.drag; delete root.dataset.ready; if (was.state === undefined) delete root.dataset.state; else root.dataset.state = was.state; if (was.notes === undefined) delete root.dataset.notes; else root.dataset.notes = was.notes;
      go.setAttribute('aria-valuenow', '0'); go.setAttribute('aria-valuetext', 'Closed'); if (was.label) go.setAttribute('aria-label', was.label);
    },
  };
}
