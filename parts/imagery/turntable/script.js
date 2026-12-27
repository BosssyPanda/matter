// Turntable: 36 rendered views of a copper helmet, one steel table drawn live so its engraving turns exactly with the object.
const BASE = '/assets/parts/turntable/';
const FR = { px: 1100, ppu: 14.1026, fx: 550, fy: 894.4, top: 27.9, front: 932.8, wide: 846 };   // frame: size, px per cm, the middle of the table top, top of the bonnet, front edge of the corselet, width of the corselet
const PL = { w: 2301, h: 430, cx: 1150.5, cy: 155.2, R: 1128.2, rim: 292.7, band: 387.9, base0: 385.3, base1: 418.9 };   // the table plate (rows of it: middle of the top, front edge, foot of the steel band, base)
const SE = Math.sin((7 * Math.PI) / 180);
const FIRST_AT = 350;     // the 800 px first view stands at this angle; the opening turn runs from there to the start angle
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mod = (v, m) => ((v % m) + m) % m;
const wrap180 = (a) => mod(a + 180, 360) - 180;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const pad2 = (i) => String(i).padStart(2, '0');

export function mount(root, options = {}) {
  let o = { start: 30, weight: 60, spin: 'Off', figures: true, pictures: '', ...options };
  const stage = root.querySelector('.mt-turntable__stage');
  const first = root.querySelector('.mt-turntable__first');
  const art = root.querySelector('.mt-turntable__art');
  const printEl = root.querySelector('.mt-turntable__print');
  const read = root.querySelector('.mt-turntable__read');
  const faces = [...root.querySelectorAll('.mt-turntable__box > i')];
  const ctx = stage.getContext('2d'), artSrc = art.getAttribute('src');
  art.removeAttribute('crossorigin');   // a print is shown, never read: a picture from any other site is allowed to appear
  const hl = document.createElement('canvas'), hc = hl.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ac = new AbortController(), sig = { signal: ac.signal };
  const own = { alive: true, visible: true, dirty: true, raf: 0, last: 0 };
  let W = 0, H = 0, dpr = 1, G = null, plate = null, tbBack = null, tbFront = null, tbKey = '';
  let theta = 30, anim = null, drag = null, spin = 0, touched = false, openTimer = 0, openDone = false, readTimer = 0;
  let set = { n: 36, urls: [], fr: [], mode: 'helmet', key: '' };
  let queue = [], active = 0, gen = 0, ro = null, io = null, tap = 0;

  // ---------------------------------------------------------------- the set of pictures
  const framesOf = () => {
    const urls = String(o.pictures || '').split(/[\s,]+/).filter((u) => /^(https?:\/\/|\/|\.\/|data:image\/)/i.test(u));
    return urls;
  };
  const isOwnFirst = () => { const s = first.currentSrc || first.src || ''; return s.endsWith(BASE + 'first.webp') || s.includes(BASE + 'first.webp'); };
  function planSet() {
    const urls = framesOf();
    let mode = 'helmet', list;
    if (urls.length >= 8) { mode = 'custom'; list = urls.slice(0, 72); }
    else if (urls.length === 1) { mode = 'print'; list = urls; }
    else if (!isOwnFirst() && (first.currentSrc || first.src)) { mode = 'print'; list = [first.currentSrc || first.src]; }
    else list = Array.from({ length: 36 }, (_, i) => `${BASE}v${pad2(i)}.webp`);
    const key = mode + '|' + list.join('|');
    if (key === set.key) return false;
    gen++; queue = []; set = { n: mode === 'print' ? 1 : list.length, urls: list, fr: list.map(() => ({ img: null, cv: null, ok: false, cs: 0 })), mode, key };
    if (mode === 'helmet') { const k = Math.round(FIRST_AT / 10) % 36; set.fr[k] = { img: first, cv: null, ok: true, cs: 0, low: true }; }
    return true;
  }

  // ---------------------------------------------------------------- layout: the table spans the width, the helmet stands on its middle
  function layout() {
    W = root.offsetWidth; H = root.offsetHeight;
    if (!W || !H) return false;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    while (W * H * dpr * dpr > 4.4e6 && dpr > 1) dpr -= 0.25;
    const w = Math.round(W * dpr), h = Math.round(H * dpr);
    if (stage.width !== w || stage.height !== h) { stage.width = w; stage.height = h; }
    const R = W * 0.515, k = R / PL.R, above = FR.fy - FR.top;
    const rel = clamp((H * 0.26) / ((PL.base1 - PL.cy) * k), 0.35, 1.6), ky = k * rel, below = (PL.base1 - PL.cy) * ky;   // the table is drawn a little steeper in a big box so the figures read, and pressed flatter in a short, wide one
    const f = Math.min((W * 0.74) / FR.wide, (H * 0.8) / (FR.front - FR.top), (H * 0.95 - below) / above);
    const groupH = above * f + below, top0 = (H - groupH) * 0.6, cy = top0 + above * f;
    G = { R, k, ky, se: SE * (ky / k), f, cy, cx: W / 2, s: f * FR.ppu, x0: W / 2 - FR.fx * f, y0: cy - FR.fy * f, size: FR.px * f, band: (PL.band - PL.rim) * ky, rim: cy + R * SE * (ky / k) };
    root.style.setProperty('--hx', `${W / 2 + FR.wide * f * 0.14}px`);
    root.style.setProperty('--hy', `${cy - above * f * 0.5}px`);
    root.style.setProperty('--hr', `${Math.max(60, Math.min(W * 0.46, above * f * 0.95, ((cy - above * f * 0.5) / 0.92) * 0.97))}px`);   // the light patch fades out before the top of the box
    root.style.setProperty('--u', `${G.s}px`);
    root.style.setProperty('--px', `${W / 2}px`); root.style.setProperty('--py', `${cy}px`);
    tbBack = tbFront = null; tbKey = '';
    return true;
  }
  function buildTable() {
    if (!plate || !G) return;
    const key = [W, H, dpr, G.cy.toFixed(1), G.ky.toFixed(3)].join();
    if (tbKey === key) return;
    tbKey = key;
    const mk = () => { const c = document.createElement('canvas'); c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); return c; };
    tbBack = mk(); tbFront = mk();
    const put = (c) => { c.imageSmoothingQuality = 'high'; c.drawImage(plate, 0, 0, PL.w, PL.h, (G.cx - PL.cx * G.k) * dpr, (G.cy - PL.cy * G.ky) * dpr, PL.w * G.k * dpr, PL.h * G.ky * dpr); };
    const b = tbBack.getContext('2d'); put(b);
    const f = tbFront.getContext('2d'); f.beginPath(); f.moveTo(0, G.cy * dpr);
    f.ellipse(G.cx * dpr, G.cy * dpr, G.R * dpr, G.R * G.se * dpr, 0, Math.PI, 0, true);
    f.lineTo((G.cx + G.R + 6) * dpr, (H + 6) * dpr); f.lineTo((G.cx - G.R - 6) * dpr, (H + 6) * dpr); f.closePath(); f.clip(); put(f);
  }

  // ---------------------------------------------------------------- loading: the first view at once, then every fourth, every second, the rest
  function pump() {
    while (active < 3 && queue.length) {
      const [g, i] = queue.shift(); if (g !== gen) continue;
      const fr = set.fr[i]; if (fr.ok && !fr.low) continue;
      active++;
      const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
      im.onload = () => { active--; if (g === gen && own.alive) { fr.img = im; fr.ok = true; fr.low = false; fr.cs = 0; need(); } pump(); };
      im.onerror = () => { active--; pump(); };
      im.src = set.urls[i];
    }
  }
  function startLoading() {
    const n = set.n, s = Math.round(mod(o.start, 360) / (360 / n)) % n, order = [], seen = new Set();
    const add = (i) => { i = mod(i, n); if (!seen.has(i)) { seen.add(i); order.push(i); } };
    add(s); if (set.mode !== 'print') { for (let i = 0; i < n; i += 4) add(i); for (let i = 0; i < n; i += 2) add(i); for (let i = 0; i < n; i++) add(i); }
    queue = order.map((i) => [gen, i]); pump();
  }
  function loadPlate() {
    const im = new Image(); im.crossOrigin = 'anonymous'; im.decoding = 'async';
    im.onload = () => { if (!own.alive) return; plate = im; tbKey = ''; need(); };
    im.src = BASE + 'table.webp';
  }
  // a frame is drawn from a copy at the size it is shown at
  function fit(fr) {
    const t = Math.round(Math.min(FR.px, G.size * dpr));
    if (set.mode === 'custom') return;
    if (t >= fr.img.naturalWidth * 0.9) { fr.cv = null; fr.cs = 0; return; }
    if (fr.cs === t) return;
    const c = fr.cv || document.createElement('canvas'); c.width = c.height = t;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.clearRect(0, 0, t, t); x.drawImage(fr.img, 0, 0, t, t);
    fr.cv = c; fr.cs = t;
  }

  // ---------------------------------------------------------------- drawing
  function drawFrameTo(c, fr, x, y, s) {
    const src = fr.cv || fr.img;
    if (set.mode === 'custom') {
      const iw = src.naturalWidth || src.width, ih = src.naturalHeight || src.height, k = Math.min(s / iw, s / ih);
      c.drawImage(src, x + (s - iw * k) / 2, y + (s - ih * k) / 2, iw * k, ih * k);
    } else c.drawImage(src, x, y, s, s);
  }
  function pick(p) {
    const n = set.n, i0 = Math.floor(p), t = p - i0; let lo = -1, hi = -1, gl = 0, gh = 0;
    for (let d = 0; d < n; d++) { const i = mod(i0 - d, n); if (set.fr[i].ok) { lo = i; gl = d; break; } }
    for (let d = 1; d <= n; d++) { const i = mod(i0 + d, n); if (set.fr[i].ok) { hi = i; gh = d; break; } }
    if (lo < 0) return null;
    if (hi < 0 || hi === lo) return { a: lo, b: lo, t: 0, w: 0 };
    const span = gl + gh, u = (gl + t) / span;
    return { a: lo, b: hi, t: u, w: span <= 2 ? smooth(0.2, 0.8, u) : smooth(0.44, 0.56, u) };
  }
  // in between two views the features have moved sideways by their depth: strips of each neighbour are shifted by what a turning sphere of the bonnet's size would do
  const RB = 17.6 * FR.ppu;
  function strips(c, fr, S, t, dir, dd) {
    const src = fr.cv || fr.img, sw = src.naturalWidth || src.width, sh = src.naturalHeight || src.height, q = S / FR.px, N = 44, cd = Math.cos(dd), sd = Math.sin(dd);
    const at = (xf) => { const u = xf - FR.fx, a = Math.abs(u) < RB ? Math.sqrt(RB * RB - u * u) : 0; return xf + dir * t * (u * (cd - 1) - a * sd); };
    for (let i = 0; i < N; i++) {
      const x0 = (FR.px * i) / N, x1 = (FR.px * (i + 1)) / N, d0 = at(x0) * q, d1 = at(x1) * q;
      if (d1 - d0 > 0.01) c.drawImage(src, (x0 / FR.px) * sw, 0, ((x1 - x0) / FR.px) * sw, sh, d0, 0, d1 - d0, S);
    }
  }
  function drawHelmet() {
    const p = (mod(theta, 360) / 360) * set.n, pk = pick(p); if (!pk) return;
    for (const i of [pk.a, pk.b]) { const fr = set.fr[i]; if (fr.ok && !fr.low) fit(fr); }
    ctx.imageSmoothingQuality = 'high';
    const A = set.fr[pk.a], B = set.fr[pk.b];
    if (pk.w < 0.004 || pk.a === pk.b) drawFrameTo(ctx, A, G.x0, G.y0, G.size);
    else if (pk.w > 0.996) drawFrameTo(ctx, B, G.x0, G.y0, G.size);
    else {
      const S = Math.round(G.size * dpr);
      if (hl.width !== S) { hl.width = hl.height = S; }
      hc.setTransform(1, 0, 0, 1, 0, 0); hc.clearRect(0, 0, S, S); hc.imageSmoothingQuality = 'high'; hc.globalCompositeOperation = 'lighter';
      const span = mod(pk.b - pk.a, set.n) || set.n, dd = (span * (2 * Math.PI)) / set.n, t = pk.t;
      if (set.mode === 'helmet' && span <= 2 && !A.low && !B.low) {
        hc.globalAlpha = 1 - pk.w; strips(hc, A, S, t, 1, dd); hc.globalAlpha = pk.w; strips(hc, B, S, 1 - t, -1, dd);
      } else { hc.globalAlpha = 1 - pk.w; drawFrameTo(hc, A, 0, 0, S); hc.globalAlpha = pk.w; drawFrameTo(hc, B, 0, 0, S); }
      ctx.drawImage(hl, G.x0, G.y0, G.size, G.size);
    }
  }
  function engraving() {
    const { cx, cy, R, band, se } = G; if (band < 10) return;
    const figs = o.figures && band >= 28, fpx = clamp(band * 0.34, 14, 22);
    const arc = (Math.PI / 18) * R, lw = fpx * 2.5, gap = arc >= lw * 1.45 ? 10 : arc * 3 >= lw * 1.45 ? 30 : 0;
    ctx.save(); ctx.lineCap = 'butt';
    const ink = 'rgba(12,10,9,.8)', lit = 'rgba(255,246,236,.34)';
    const ticks = (d0, col, lw1) => {
      ctx.strokeStyle = col; ctx.lineWidth = lw1; ctx.beginPath();
      for (let d = 0; d < 360; d++) {
        const a = wrap180(theta - d); if (Math.abs(a) > 79) continue;
        const r = (a * Math.PI) / 180, loc = Math.cos(r) * (Math.PI / 180) * R; if (loc < 2.6 && d % 5) continue;
        const len = d % 10 === 0 ? 0.34 : d % 5 === 0 ? 0.25 : 0.15, x = cx + R * Math.sin(r) + d0, y = cy + R * Math.cos(r) * se + band * 0.16 + d0 * 0.8;
        ctx.moveTo(x, y); ctx.lineTo(x, y + band * len);
      }
      ctx.stroke();
    };
    ticks(0.85, lit, 1); ticks(0, ink, 1.15);
    if (figs && gap) {
      ctx.font = `${fpx}px Michroma, "Chivo Mono", monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (let d = 0; d < 360; d += gap) {
        const a = wrap180(theta - d); if (Math.abs(a) > 68) continue;
        const r = (a * Math.PI) / 180, c = Math.cos(r), x = cx + R * Math.sin(r), y = cy + R * c * se + band * 0.72;
        const txt = String(d);
        for (const [dx, col] of [[0.9, lit], [0, ink]]) { ctx.save(); ctx.transform(c, -Math.sin(r) * se, 0, 1, x + dx, y + dx * 0.8); ctx.fillStyle = col; ctx.fillText(txt, 0, 0); ctx.restore(); }
      }
    }
    // the fixed base has one small red mark that the figure above it is read against
    const y0 = Math.max(PL.band, PL.base0) , y1 = PL.base1; const my = cy + (y0 - PL.cy) * G.ky + 0.22 * (y1 - y0) * G.ky, mh = 0.5 * (y1 - y0) * G.ky, mw = Math.max(3, R * 0.006);
    if (mh > 3) { ctx.fillStyle = '#c42a1d'; ctx.fillRect(cx - mw / 2, my, mw, mh); ctx.fillStyle = 'rgba(255,190,170,.55)'; ctx.fillRect(cx - mw / 2, my, Math.max(1, mw * 0.3), mh); ctx.fillStyle = 'rgba(40,6,4,.45)'; ctx.fillRect(cx + mw / 2 - Math.max(1, mw * 0.25), my, Math.max(1, mw * 0.25), mh); }
    ctx.restore();
  }
  function turnOf(th) { return 50 * Math.sin((th * Math.PI) / 180); }
  function shade(turn) {
    const r = (turn * Math.PI) / 180, s = Math.sin(r), c = Math.cos(r), Lx = -0.58, Ly = -0.5, Lz = 0.64;
    const N = { f: [0, 0, 1], b: [0, 0, -1], l: [-1, 0, 0], r: [1, 0, 0], t: [0, -1, 0] };
    for (const e of faces) { const n = N[e.dataset.f], x = n[0] * c + n[2] * s, z = -n[0] * s + n[2] * c, d = x * Lx + n[1] * Ly + z * Lz; e.style.setProperty('--b', (e.dataset.f === 'f' && e.firstElementChild ? 0.82 + 0.42 * Math.max(0, d) : 0.34 + 0.95 * Math.max(0, d)).toFixed(3)); }
  }
  function drawPrintShadow() {
    const turn = turnOf(theta), cr = Math.abs(Math.cos((turn * Math.PI) / 180)), w = G.s * (15 + 21 * cr), h = G.s * 6;
    const x = G.cx + G.s * (5 + 3 * Math.sin((turn * Math.PI) / 180)), y = G.cy + G.s * 1.2;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, h / w); const g = ctx.createRadialGradient(0, 0, 0, 0, 0, w); g.addColorStop(0, 'rgba(0,0,0,.55)'); g.addColorStop(0.55, 'rgba(0,0,0,.28)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, w, 0, 7); ctx.fill(); ctx.restore();
  }
  function draw() {
    own.dirty = false;
    if (!G && !layout()) return;
    buildTable();
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, stage.width, stage.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (tbBack) ctx.drawImage(tbBack, 0, 0, W, H);
    if (set.mode === 'print') {
      drawPrintShadow(); const t = turnOf(theta); root.style.setProperty('--turn', `${t.toFixed(2)}deg`); shade(t);
    } else drawHelmet();
    if (tbFront) ctx.drawImage(tbFront, 0, 0, W, H);
    engraving();
    if (!root.hasAttribute('data-live') && (tbBack || set.mode === 'print') && (set.mode === 'print' || pick((mod(theta, 360) / 360) * set.n))) root.setAttribute('data-live', '');
  }
  function need() { own.dirty = true; if (!own.raf && own.alive && own.visible) own.raf = requestAnimationFrame(frame); }

  // ---------------------------------------------------------------- motion: every move ends exactly on a picture, with no speed left
  const grid = () => 360 / set.n;
  function go(from, w0, T, D, c) { anim = { th0: from, m: w0 * T, T, D, c, t0: performance.now(), u: 0 }; need(); }
  function throwIt(w0) {
    const g = grid(), Tw = 2.6 + 2.6 * (o.weight / 100);
    if (reduced.matches) { const tgt = Math.round((theta + w0 * 0.1) / g) * g; go(theta, 0, 0.16, tgt - theta, 6 * (tgt - theta)); return; }
    if (Math.abs(w0) < 30) { const tgt = Math.round(theta / g) * g; if (Math.abs(tgt - theta) < 0.02) { theta = tgt; need(); announce(); return; } go(theta, 0, 0.32, tgt - theta, 6 * (tgt - theta)); return; }
    w0 = clamp(w0, -820, 820);
    const T = Tw * clamp(0.55 + Math.abs(w0) / 1800, 0.55, 1), m = w0 * T, D0 = m / 3, sgn = Math.sign(w0);
    const tgt = sgn > 0 ? Math.ceil((theta + D0) / g - 1e-6) * g : Math.floor((theta + D0) / g + 1e-6) * g, D = tgt - theta;
    go(theta, w0, T, D, 6 * (D - m / 3));
  }
  function turnBy(dg, T = 0.26) {
    touched = true; spin = 0; const base = anim ? anim.th0 + anim.D : theta, tgt = base + dg;
    if (reduced.matches) { anim = null; theta = tgt; need(); announce(); return; }
    go(theta, 0, T, tgt - theta, 6 * (tgt - theta));
  }
  function frame(now) {
    own.raf = 0; if (!own.alive || !own.visible) return;
    const dt = Math.min(0.05, (now - (own.last || now)) / 1000); own.last = now;
    let moving = false;
    if (anim) {
      anim.u = clamp((now - anim.t0) / 1000 / anim.T, 0, 1); const u = anim.u;
      theta = anim.th0 + anim.m * (1 - (1 - u) ** 3) / 3 + anim.c * (u * u / 2 - u ** 3 / 3);
      if (u >= 1) { theta = anim.th0 + anim.D; anim = null; announce(); } else moving = true;
    } else if (spin && !drag) { theta += spin * dt; moving = true; }
    if (own.dirty || moving) draw();
    if (moving || drag) { own.raf = requestAnimationFrame(frame); } else own.last = 0;
  }
  function announce() { clearTimeout(readTimer); readTimer = setTimeout(() => { read.textContent = `Turned to ${Math.round(mod(theta, 360))} degrees`; }, 350); }

  // ---------------------------------------------------------------- hand, keys
  const down = (e) => {
    if (e.button > 0 || !G) return;
    touched = true; spin = 0; anim = null; clearTimeout(openTimer);
    const r = root.getBoundingClientRect(), y = e.clientY - r.top, onTable = y > G.rim - 2;
    drag = { id: e.pointerId, x: e.clientX, rad: onTable ? G.R : 17.6 * G.s, s: [[performance.now(), theta]], moved: 0, t: performance.now() };
    root.setAttribute('data-grab', ''); try { root.setPointerCapture(e.pointerId); } catch (_) { /* no capture */ }
    need();
  };
  const move = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x; drag.x = e.clientX; drag.moved += Math.abs(dx);
    theta -= (dx / drag.rad) * (180 / Math.PI); const t = performance.now(); drag.s.push([t, theta]); while (drag.s.length > 2 && t - drag.s[0][0] > 110) drag.s.shift();
    need();
  };
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; root.removeAttribute('data-grab'); try { root.releasePointerCapture(e.pointerId); } catch (_) { /* gone */ }
    const t = performance.now(), a = d.s[0], b = d.s[d.s.length - 1];
    let w0 = t - b[0] < 90 && b[0] > a[0] ? ((b[1] - a[1]) / (b[0] - a[0])) * 1000 : 0;
    if (d.moved < 6 && t - d.t < 320) {   // a tap; two of them make one full turn
      if (t - tap < 420) { tap = 0; go(theta, 0, reduced.matches ? 0.16 : 1.9 + 0.6 * (o.weight / 100), 360, 6 * 360); return; }
      tap = t; w0 = 0;
    }
    throwIt(w0);
  };
  const key = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const g = grid(), k = e.key;
    if (k === 'ArrowRight') turnBy(-g * (e.shiftKey ? 3 : 1));
    else if (k === 'ArrowLeft') turnBy(g * (e.shiftKey ? 3 : 1));
    else if (k === 'Home') { touched = true; spin = 0; const tgt = theta + wrap180(0 - theta); go(theta, 0, reduced.matches ? 0.16 : 0.7, tgt - theta, 6 * (tgt - theta)); }
    else if (k === 'End') { touched = true; spin = 0; const tgt = theta + wrap180(360 - g - theta); go(theta, 0, reduced.matches ? 0.16 : 0.7, tgt - theta, 6 * (tgt - theta)); }
    else return;
    e.preventDefault();
  };

  // ---------------------------------------------------------------- opening turn, spin, settings
  function opening() {
    if (touched || openDone) return; openDone = true;
    if (set.mode !== 'helmet' || reduced.matches) { theta = o.start; need(); return; }
    if (o.spin !== 'Off') { startSpin(); return; }
    const from = o.start - 40; theta = from; need();
    openTimer = setTimeout(() => { if (!touched && own.alive) go(from, 0, 1.5, 40, 6 * 40); }, 260);
  }
  function startSpin() { spin = reduced.matches || set.mode !== 'helmet' || touched ? 0 : (o.spin === 'Left' ? 12 : -12); if (spin) need(); }
  function worn() {
    const s = getComputedStyle(root).getPropertyValue('--mt-surface').trim();
    if (!s) { root.style.removeProperty('--ground-dark'); return; }
    const c = document.createElement('canvas'); c.width = c.height = 1; const x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#1d1612'; x.fillStyle = s; x.fillRect(0, 0, 1, 1); const [r, g, b] = x.getImageData(0, 0, 1, 1).data;
    const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, k = lum > 0.16 ? 0.16 / lum : 1;
    root.style.setProperty('--ground-dark', `rgb(${Math.round(r * k)} ${Math.round(g * k)} ${Math.round(b * k)})`);
  }
  function fontsReady() {
    if (document.fonts && document.fonts.check && !document.fonts.check('16px Michroma', '0123456789')) document.fonts.load('16px Michroma', '0123456789').then(() => { if (own.alive) need(); }, () => {});
  }
  function apply(first_) {
    const changed = planSet();
    if (changed) {
      root.toggleAttribute('data-print', set.mode === 'print');
      if (!first_) { theta = o.start; }
      startLoading();
    }
    if (set.mode === 'print' && art.dataset.shows !== set.urls[0]) { art.dataset.shows = set.urls[0]; art.onload = () => { const r = clamp(art.naturalHeight / Math.max(1, art.naturalWidth), 0.55, 1.5); root.style.setProperty('--pw', String(r > 1 ? 58 / r : 72)); root.style.setProperty('--ph', String(r > 1 ? 58 : 72 * r)); }; art.src = set.urls[0]; }
    root.toggleAttribute('data-print', set.mode === 'print');
    need();
  }

  return (() => {
    layout(); worn(); fontsReady(); loadPlate();
    planSet(); theta = set.mode === 'helmet' && !reduced.matches && o.spin === 'Off' ? o.start - 40 : o.start;
    apply(true); startLoading();
    ro = new ResizeObserver(() => { if (layout()) need(); }); ro.observe(root);
    io = new IntersectionObserver((es) => { own.visible = es[es.length - 1].isIntersecting; if (own.visible) { own.last = 0; need(); } }, { rootMargin: '120px' }); io.observe(root);
    root.addEventListener('pointerdown', down, sig); root.addEventListener('pointermove', move, sig); root.addEventListener('pointerup', up, sig); root.addEventListener('pointercancel', up, sig);
    root.addEventListener('keydown', key, sig); root.addEventListener('dragstart', (e) => e.preventDefault(), sig);
    first.addEventListener('load', () => { if (own.alive) apply(false); }, sig);
    reduced.addEventListener('change', () => { if (reduced.matches) { spin = 0; if (anim) { theta = anim.th0 + anim.D; anim = null; } need(); } }, sig);
    // the opening turn waits for the first picture
    const begin = () => { if (own.alive) { opening(); need(); } };
    if (first.complete && first.naturalWidth) requestAnimationFrame(begin); else first.addEventListener('load', () => requestAnimationFrame(begin), { once: true, ...sig });
    return {
      update(next) {
        const prev = o; o = { ...o, ...next }; worn(); fontsReady();
        if (next.pictures !== undefined && next.pictures !== prev.pictures) { apply(false); }
        if (next.start !== undefined && next.start !== prev.start && set.mode !== 'print') { touched = true; const tgt = theta + wrap180(o.start - theta); if (reduced.matches) { theta = tgt; need(); } else go(theta, 0, 0.9, tgt - theta, 6 * (tgt - theta)); startLoading(); }
        if (next.spin !== undefined && next.spin !== prev.spin) { touched = false; anim = null; startSpin(); }
        layout(); need();
      },
      replay() { touched = false; openDone = false; spin = 0; anim = null; clearTimeout(openTimer); opening(); },
      destroy() {
        own.alive = false; cancelAnimationFrame(own.raf); clearTimeout(openTimer); clearTimeout(readTimer); ac.abort(); if (ro) ro.disconnect(); if (io) io.disconnect(); gen++;
        for (const p of ['--hx', '--hy', '--hr', '--u', '--px', '--py', '--turn', '--pw', '--ph', '--ground-dark']) root.style.removeProperty(p);
        root.removeAttribute('data-live'); root.removeAttribute('data-print'); root.removeAttribute('data-grab'); read.textContent = ''; art.setAttribute('crossorigin', 'anonymous'); art.onload = null; delete art.dataset.shows; art.setAttribute('src', artSrc);
        for (const e of faces) e.style.removeProperty('--b');
        stage.width = stage.height = 1; hl.width = hl.height = 1;
      },
    };
  })();
}
