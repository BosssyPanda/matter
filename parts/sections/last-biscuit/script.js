// The last biscuit: a cookie question. Take it (three bites), leave it (the plate is shoved away), or break it into four pieces that are real switches.
// The pictures are Blender renders (see studio/parts/last-biscuit.py); everything that moves is DOM and transforms, and the bites are cut out on one canvas.
// This part saves NOTHING by itself: it only announces the choice with the DOM event "biscuit:choice" (a plain object). The page decides what to store.
const TAU = Math.PI * 2;
const DF = 1.6, SW = 1200, SH = 976, BASE = '/assets/parts/last-biscuit/';
const PIC = /*PIC*/{"plate":{"x":121,"y":95,"w":1766,"h":1436},"whole":{"x":506,"y":368,"w":917,"h":798},"pieces":[{"x":873,"y":368,"w":521,"h":430},{"x":506,"y":377,"w":460,"h":503},{"x":520,"y":722,"w":556,"h":444},{"x":963,"y":631,"w":460,"h":520}],"shadowW":{"x":390,"y":203,"w":1380,"h":1172},"shadows":[{"x":390,"y":203,"w":1380,"h":1172},{"x":390,"y":203,"w":1380,"h":1172},{"x":390,"y":203,"w":1380,"h":1172},{"x":390,"y":203,"w":1380,"h":1172}],"centre":{"x":964,"y":737,"r":454},"cents":[[1114,573],[756,623],[843,916],[1182,838]],"crumbs":{"w":736,"h":92,"tile":92},"wall":{"w":640,"h":127}}/*PIC*/;
const DEF_PIECES = 'Needed / Keeps this page working, so it cannot be refused. | Counting visits / Counts how many people come, without knowing who. | Remembering you / Remembers your choices for next time. | Adverts / Lets other companies show you adverts.';
const DEF_BUTTONS = 'Take it / Accept all | Leave it / Refuse all | Break it / Choose yourself';
const PLATE_PX = 961, PLATE_PY = 483, PLATE_CX = 600;
const OFF_IN = 34, OFF_OUT = 150;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const boxOf = (el) => { const c = getComputedStyle(el); return { w: parseFloat(c.width) || el.offsetWidth, h: parseFloat(c.height) || el.offsetHeight }; };
const hashOf = (n) => { let t = (Math.imul(n | 0, 2654435761) ^ 0x9e3779b9) >>> 0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
let probe = null;
const rgbOf = (str, fb) => { try { probe = probe || document.createElement('canvas').getContext('2d', { willReadFrequently: true }); probe.canvas.width = 1; probe.fillStyle = '#000'; probe.fillStyle = str; probe.fillRect(0, 0, 1, 1); const d = probe.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch (e) { return fb; } };
const hslOf = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let h = 0, s = 0; if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; } return [(h * 60 + 360) % 360, s, l]; };
const BASE_HSL = hslOf([127, 180, 217]);

/** "Name / line | Name / line": names and lines of the pieces (or of the buttons). */
const parseList = (src, fb, n) => {
  const rows = String(src || '').split('|').map((x) => x.trim()).filter(Boolean).slice(0, n).map((r) => { const i = r.indexOf(' / '); return i < 0 ? { name: r.slice(0, 40), line: '' } : { name: r.slice(0, i).trim().slice(0, 40), line: r.slice(i + 3).trim().slice(0, 120) }; });
  const d = fb.split('|').map((r) => { const i = r.indexOf(' / '); return { name: r.slice(0, i).trim(), line: r.slice(i + 3).trim() }; });
  while (rows.length < n) rows.push(d[rows.length]);
  return rows;
};

export function mount(root, options = {}) {
  let o = { pieces: DEF_PIECES, buttons: DEF_BUTTONS, ...options };
  const q = (s) => root.querySelector(s), qa = (s) => [...root.querySelectorAll(s)];
  const stage = q('.mt-last-biscuit__stage'), plate = q('.mt-last-biscuit__plate'), plateImg = q('.mt-last-biscuit__plateimg'), bis = q('.mt-last-biscuit__bis');
  const whole = q('.mt-last-biscuit__whole'), canvas = q('.mt-last-biscuit__bite'), shadows = q('.mt-last-biscuit__shadows'), piecesEl = q('.mt-last-biscuit__pieces'), crumbsEl = q('.mt-last-biscuit__crumbs');
  const rowsEl = q('.mt-last-biscuit__rows'), why = q('.mt-last-biscuit__why'), line = q('.mt-last-biscuit__line'), status = q('.mt-last-biscuit__status');
  const btns = qa('.mt-last-biscuit__btns .mt-last-biscuit__btn'), kept = btns.map((b) => [...b.childNodes].map((n) => n.cloneNode(true)));
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const made = [], timers = [], listeners = [];
  let state = 'ask', raf = 0, last = 0, ro = null, alive = true, box = { w: 0, h: 0 }, wide = true, S = 1, names = [], allowed = [], P = [], C = [], wallImg = null, bites = [], lastRow = 0;
  const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); listeners.push([el, ev, fn, opt]); };
  const later = (fn, ms) => { const t = setTimeout(() => { timers.splice(timers.indexOf(t), 1); if (alive) fn(); }, ms); timers.push(t); return t; };
  const say = (t) => { status.textContent = ''; later(() => { status.textContent = t; }, 30); };
  const place = (el, r, k = DF) => { el.style.left = r.x / k + 'px'; el.style.top = r.y / k + 'px'; el.style.width = r.w / k + 'px'; el.style.height = r.h / k + 'px'; };
  const mkImg = (src, cls) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.alt = ''; i.draggable = false; i.decoding = 'async'; if (cls) i.className = cls; i.src = src; return i; };

  place(plateImg, PIC.plate); place(whole, PIC.whole);
  const cx0 = PIC.centre.x / DF, cy0 = PIC.centre.y / DF;

  // ---- the four pieces and their shadows (built once, shown only when the biscuit is broken)
  const shW = mkImg(BASE + 'shadow.webp'); place(shW, PIC.shadowW); shW.style.position = 'absolute'; shadows.appendChild(shW); made.push(shW);
  for (let k = 0; k < 4; k++) {
    const sh = mkImg(BASE + 'shadow' + k + '.webp'); place(sh, PIC.shadows[k]); sh.style.opacity = '0'; sh.style.position = 'absolute'; sh.style.transformOrigin = '50% 50%'; shadows.appendChild(sh); made.push(sh);
    const pc = document.createElement('div'); pc.className = 'mt-last-biscuit__pc'; place(pc, PIC.pieces[k]); pc.style.transformOrigin = '50% 50%';
    const im = mkImg(BASE + 'piece' + k + '.webp'); const pn = document.createElement('span'); pn.className = 'mt-last-biscuit__pn'; pc.append(im, pn); piecesEl.appendChild(pc); made.push(pc);
    const mx = PIC.cents[k][0] / DF, my = PIC.cents[k][1] / DF, dx = mx - cx0, dy = my - cy0, d = Math.hypot(dx, dy) || 1;
    P.push({ el: pc, sh, pn, ux: dx / d, uy: dy / d, x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, tx: 0, ty: 0, tr: 0, mx, my, side: k % 2 ? 1 : -1 });
  }
  piecesEl.hidden = true; shadows.hidden = false;
  // ---- crumbs
  const crumbImg = BASE + 'crumbs.webp';
  const crumb = (i) => { const el = document.createElement('i'); el.className = 'mt-last-biscuit__cr'; el.style.backgroundImage = 'url(' + crumbImg + ')'; el.style.backgroundPosition = -(i % 8) * 57.5 + 'px 0'; el.style.opacity = '0'; crumbsEl.appendChild(el); made.push(el); return { el, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rot: 0, vr: 0, sc: 1, live: false, rest: false }; };
  for (let i = 0; i < 44; i++) C.push(crumb(i));
  wallImg = mkImg(BASE + 'wall.webp');

  // ---- words
  const setNames = () => {
    names = parseList(o.pieces, DEF_PIECES, 4); allowed = names.map((_, i) => i === 0 || !!allowed[i]);
    rowsEl.textContent = '';
    names.forEach((n, i) => {
      const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.className = 'mt-last-biscuit__row'; b.setAttribute('role', 'switch');
      for (const c of ['rn', 'rs', 'rl']) { const sp = document.createElement('span'); sp.className = 'mt-last-biscuit__' + c; b.appendChild(sp); }
      b.children[0].textContent = n.name; b.children[2].textContent = n.line; li.appendChild(b); rowsEl.appendChild(li);
      on(b, 'click', (e) => toggle(i, e.detail === 0)); on(b, 'pointerenter', () => hot(i, true)); on(b, 'pointerleave', () => hot(i, false)); on(b, 'focus', () => { hot(i, true); touch(i); }); on(b, 'blur', () => hot(i, false));
      P[i].pn.textContent = n.name;
    });
    syncRows();
  };
  const rowOf = (i) => rowsEl.children[i] && rowsEl.children[i].firstChild;
  const touch = (i) => { lastRow = i; why.textContent = names[i].line; };
  const hot = (i, v) => P[i].el.classList.toggle('is-hot', v && state === 'pick');
  function syncRows() {
    names.forEach((n, i) => { const b = rowOf(i); if (!b) return; b.setAttribute('aria-checked', allowed[i] ? 'true' : 'false'); b.setAttribute('aria-disabled', i === 0 ? 'true' : 'false'); b.children[1].textContent = i === 0 ? 'Always on' : allowed[i] ? 'Allowed' : 'Refused'; });
    touch(lastRow);
  }
  const setButtons = () => {
    const l = parseList(o.buttons, DEF_BUTTONS, 3);
    btns.forEach((b, i) => { b.children[0].textContent = l[i].name; if (b.children[1]) b.children[1].textContent = l[i].line; });
  };

  // ---- layout: the stage is a fixed picture 1200 x 976 that is scaled and put where the page wants it
  function layout() {
    box = boxOf(root); if (!box.w || !box.h) return;
    const side = root.getAttribute('data-side') === 'Right' ? 'Right' : 'Left';
    wide = box.w >= 640 && box.w / box.h >= 1.1; root.setAttribute('data-wide', wide ? '1' : '0');
    let cx, cy;
    if (wide) { S = Math.min(box.h * 0.95 / (PLATE_PX * 0.876), box.w * 0.62 / PLATE_PX, 1.15); cx = side === 'Left' ? box.w - PLATE_PX * S / 2 - box.w * 0.03 : PLATE_PX * S / 2 + box.w * 0.03; cy = box.h / 2; }
    else { S = Math.min(box.w * 0.98 / PLATE_PX, box.h * 0.5 / (PLATE_PX * 0.876)); cx = box.w / 2; cy = PLATE_PX * 0.876 * S / 2 + box.h * 0.012; }
    stage.style.setProperty('--ss', S.toFixed(4)); stage.style.setProperty('--sx', (cx - PLATE_CX * S).toFixed(1) + 'px'); stage.style.setProperty('--sy', (cy - PLATE_PY * S).toFixed(1) + 'px');
    root.style.setProperty('--wtop', Math.round(cy + PLATE_PX * 0.876 * S / 2 + 4) + 'px');
    const away = (side === 'Left' ? 1 : -1) * (PLATE_PX * S * 0.98 + box.w * 0.05) / S;
    plate.style.setProperty('--away', away * S + 'px');
    plate.style.setProperty('--leave', away * S + 'px');
    if (state === 'left') plate.style.setProperty('--px', away * S + 'px');
  }
  function tint() {
    const hsl = hslOf(rgbOf(getComputedStyle(root).getPropertyValue('--plate-c').trim() || '#7FB4D9', [127, 180, 217]));
    const dh = hsl[0] - BASE_HSL[0], ds = BASE_HSL[1] ? hsl[1] / BASE_HSL[1] : 1, dl = hsl[2] / BASE_HSL[2];
    const f = Math.abs(dh) < 0.5 && Math.abs(ds - 1) < 0.02 && Math.abs(dl - 1) < 0.02 ? '' : `hue-rotate(${dh.toFixed(1)}deg) saturate(${clamp(ds, 0.2, 2.2).toFixed(3)}) brightness(${clamp(dl, 0.5, 1.6).toFixed(3)})`;
    plateImg.style.filter = f; shadows.style.filter = f;
  }

  // ---- movement: pieces on springs, crumbs in the air
  const wake = () => { if (!raf && alive) { last = 0; raf = requestAnimationFrame(frame); } };
  const aimAll = () => P.forEach((p, i) => {
    const apart = state === 'pick' || state === 'kept'; const out = apart && !allowed[i]; const off = !apart ? 0 : out ? OFF_OUT : OFF_IN;
    p.tx = p.ux * off; p.ty = p.uy * off; p.tr = !apart ? 0 : out ? p.side * (7 + 3 * i) : p.side * 1.5;
    if (reduced()) { p.x = p.tx; p.y = p.ty; p.r = p.tr; p.vx = p.vy = p.vr = 0; }
  });
  // one shadow while the biscuit is whole; each piece throws its own only as the pieces part (otherwise four overlap and make steps)
  const paintPieces = () => { const parted = clamp(P.reduce((a, p) => a + Math.hypot(p.x, p.y), 0) / P.length / 16, 0, 1); shW.style.opacity = String(1 - parted); paintEach(parted); };
  const paintEach = (parted) => P.forEach((p) => {
    const t = `translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) rotate(${p.r.toFixed(2)}deg)`; p.el.style.transform = t; p.pn.style.transform = `rotate(${(-p.r).toFixed(2)}deg)`;
    const lift = clamp(Math.hypot(p.vx, p.vy) / 700, 0, 1); p.sh.style.transform = `translate(${(p.x + lift * 5).toFixed(2)}px, ${(p.y + lift * 4).toFixed(2)}px) rotate(${p.r.toFixed(2)}deg)`; p.sh.style.opacity = String(parted * (1 - 0.35 * lift));
  });
  function frame(now) {
    raf = 0; if (!alive) return; const dt = last ? clamp((now - last) / 1000, 0, 1 / 30) : 1 / 60; last = now; let busy = false;
    const n = Math.max(1, Math.round(dt * 120)), h = dt / n;
    for (let s = 0; s < n; s++) for (const p of P) {
      p.vx += ((p.tx - p.x) * 190 - p.vx * 21) * h; p.vy += ((p.ty - p.y) * 190 - p.vy * 21) * h; p.vr += ((p.tr - p.r) * 170 - p.vr * 19) * h; p.x += p.vx * h; p.y += p.vy * h; p.r += p.vr * h;
    }
    for (const p of P) if (Math.abs(p.tx - p.x) + Math.abs(p.ty - p.y) + Math.abs(p.tr - p.r) > 0.05 || Math.abs(p.vx) + Math.abs(p.vy) > 2) busy = true; else { p.x = p.tx; p.y = p.ty; p.r = p.tr; p.vx = p.vy = p.vr = 0; }
    if (!piecesEl.hidden) paintPieces();
    for (const c of C) if (c.live && !c.rest) {
      c.vz -= 1500 * dt; c.z += c.vz * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.vr * dt;
      if (c.z <= 0) { c.z = 0; if (c.vz < -150) { c.vz *= -0.32; c.vx *= 0.5; c.vy *= 0.5; c.vr *= 0.5; } else { c.rest = true; c.vz = c.vx = c.vy = c.vr = 0; } }
      c.el.style.transform = `translate(${(c.x - 28.75).toFixed(1)}px, ${(c.y - 28.75 - c.z).toFixed(1)}px) rotate(${c.rot.toFixed(0)}deg) scale(${c.sc.toFixed(2)})`; if (!c.rest) busy = true;
    }
    if (bites.anim) busy = stepBites(now) || busy;
    if (busy) raf = requestAnimationFrame(frame);
  }
  /** Crumbs spring up from (x, y) on the plate and settle where they land. */
  function spray(x, y, n, power = 1, spread = 24) {
    let k = 0;
    for (const c of C) {
      if (k >= n) break; if (c.live && !c.rest) continue; if (c.live && c.rest && k < n * 0.35) continue;
      const a = Math.random() * TAU, r = Math.random() * spread; k++;
      c.live = true; c.rest = false; c.x = x + Math.cos(a) * r; c.y = y + Math.sin(a) * r * 0.7; c.z = 4 + Math.random() * 14; c.vz = (150 + Math.random() * 260) * power; c.vx = Math.cos(a) * (30 + Math.random() * 90) * power; c.vy = Math.sin(a) * (20 + Math.random() * 60) * power; c.rot = Math.random() * 360; c.sc = 1 + Math.random() * 0.7; c.vr = (Math.random() - 0.5) * 520;
      c.el.style.backgroundPosition = -Math.floor(Math.random() * 8) * 57.5 + 'px 0'; c.el.style.opacity = '1';
      if (reduced()) { c.z = 0; c.rest = true; c.x = x + Math.cos(a) * r * 2.6; c.y = y + Math.sin(a) * r * 1.8; c.el.style.transform = `translate(${(c.x - 28.75).toFixed(1)}px, ${(c.y - 28.75).toFixed(1)}px) rotate(${c.rot.toFixed(0)}deg) scale(${c.sc.toFixed(2)})`; }
    }
    wake();
  }
  const clearCrumbs = () => { for (const c of C) { c.live = false; c.rest = false; c.el.style.opacity = '0'; } };
  const jolt = () => { bis.classList.remove('is-jolt'); void bis.offsetWidth; bis.classList.add('is-jolt'); };

  // ---- bites: three scalloped bites cut out of the picture of the whole biscuit, with the broken face drawn along each bite
  const WH = 73;
  const bitePoly = (b, rad) => { const pts = [], N = 150; for (let i = 0; i < N; i++) { const a = i / N * TAU, tooth = Math.abs(Math.sin(a * b.teeth / 2)), r = rad * (1 - 0.075 * (1 - tooth ** 0.55)) * (1 + 0.012 * (hashOf(b.seed * 97 + i) - 0.5) * 8); pts.push([b.x + Math.cos(a) * r, b.y + Math.sin(a) * r * 0.82]); } return pts; };
  const fillPoly = (g, pts, dy = 0) => { g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1] + dy) : g.moveTo(p[0], p[1] + dy))); g.closePath(); g.fill(); };
  const layer = () => { const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height; return c; };
  function paintBites() {
    const g = canvas.getContext('2d'), W = canvas.width, Hh = canvas.height; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, Hh); g.drawImage(whole, 0, 0, W, Hh);
    const wl = layer(), wg = wl.getContext('2d'); g.fillStyle = wg.fillStyle = '#000';
    for (const b of bites) {
      const pts = bitePoly(b, b.r); if (!pts.length) continue;
      wg.globalCompositeOperation = 'destination-out'; fillPoly(wg, pts);
      const tl = layer(), tg = tl.getContext('2d'); tg.fillStyle = '#000';
      if (wallImg.complete && wallImg.naturalWidth) { let x0 = W, x1 = 0; for (const p of pts) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); }
        for (let x = Math.floor(x0); x < x1; x += 1) { let top = 1e9; for (let i = 0; i < pts.length; i++) { const a = pts[i], c = pts[(i + 1) % pts.length]; const xm = x + 0.5; if ((a[0] <= xm && c[0] >= xm) || (c[0] <= xm && a[0] >= xm)) { const dx = c[0] - a[0], yy = Math.abs(dx) < 1e-6 ? Math.min(a[1], c[1]) : a[1] + (xm - a[0]) * (c[1] - a[1]) / dx; top = Math.min(top, yy); } } if (top < 1e9) tg.drawImage(wallImg, (x - Math.floor(x0)) % (wallImg.naturalWidth - 2), 0, 2, wallImg.naturalHeight, x, top - 3, 2, WH + 3); }
        tg.globalCompositeOperation = 'destination-in'; fillPoly(tg, pts); tg.globalCompositeOperation = 'destination-in'; tg.drawImage(canvas, 0, 0); tg.globalCompositeOperation = 'source-atop'; tg.fillStyle = 'rgba(24,9,3,.1)'; tg.fillRect(0, 0, W, Hh); tg.fillStyle = '#000'; }
      g.globalCompositeOperation = 'destination-out'; fillPoly(g, pts); wg.globalCompositeOperation = 'source-over'; wg.drawImage(tl, 0, 0);
    }
    g.globalCompositeOperation = 'source-over'; g.drawImage(wl, 0, 0);
  }
  const bx = (a, d) => PIC.centre.x - PIC.whole.x + Math.cos(a * Math.PI / 180) * d * PIC.centre.r, by = (a, d) => PIC.centre.y - PIC.whole.y + Math.sin(a * Math.PI / 180) * d * PIC.centre.r * 0.82;
  const BITES = [{ x: bx(-28, 0.9), y: by(-28, 0.9), r: 0.52 * PIC.centre.r, teeth: 7, seed: 1 }, { x: bx(162, 0.88), y: by(162, 0.88), r: 0.58 * PIC.centre.r, teeth: 8, seed: 2 }, { x: bx(98, 0.5), y: by(98, 0.5), r: 0.5 * PIC.centre.r, to: 1.5 * PIC.centre.r, teeth: 9, seed: 3 }];
  function startTake() {
    canvas.width = PIC.whole.w; canvas.height = PIC.whole.h; place(canvas, PIC.whole); canvas.hidden = false; whole.hidden = true; bites = [];
    const g = canvas.getContext('2d'); g.clearRect(0, 0, canvas.width, canvas.height); g.drawImage(whole, 0, 0, canvas.width, canvas.height);
    const stages = [0, 330, 660];
    BITES.forEach((b, i) => {
      const run = () => { const nb = { ...b, r: b.r, from: b.r, t0: performance.now() }; bites.push(nb); if (b.to) { bites.anim = nb; } else { paintBites(); } jolt();
        const sx = (b.x + PIC.whole.x) / DF, sy = (b.y + PIC.whole.y) / DF; spray(sx, sy, i === 2 ? 34 : 10, 1.15, i === 2 ? 150 : 44);
        shW.style.opacity = String([0.75, 0.35, 0][i]); wake(); };
      if (reduced()) { if (i === 2) { bites.push({ ...b, r: b.to || b.r }); paintBites(); canvas.hidden = true; shW.style.opacity = '0'; spray(cx0, cy0, 30, 1, 110); } return; }
      later(run, stages[i] + 60);
    });
  }
  function stepBites(now) {
    const b = bites.anim; if (!b) return false; const t = clamp((now - b.t0) / 170, 0, 1), e = 1 - (1 - t) ** 3; b.r = b.from + (b.to - b.from) * e; paintBites();
    if (t >= 1) { bites.anim = null; canvas.hidden = true; return false; } return true;
  }

  // ---- the choices
  const names2 = () => names.map((n, i) => ({ name: n.name, allowed: allowed[i] }));
  const emit = (choice) => root.dispatchEvent(new CustomEvent('biscuit:choice', { bubbles: true, detail: { choice, pieces: names2(), allowed: names.filter((_, i) => allowed[i]).map((n) => n.name), refused: names.filter((_, i) => !allowed[i]).map((n) => n.name) } }));
  const setState = (s) => { state = s; root.setAttribute('data-state', s); };
  const sayOut = (s) => { const kept = names.filter((_, i) => allowed[i]).map((n) => n.name);
    line.textContent = s === 'took' ? 'You took it. Every cookie is allowed.' : s === 'left' ? 'You left it. Only “' + names[0].name + '” stays.' : 'You kept: ' + kept.join(', ') + '.'; say(line.textContent); };
  const focusFirst = (sel, kb) => { if (kb) later(() => { const el = q(sel); if (el) el.focus(); }, 60); };
  function takeIt(kb) {
    if (state !== 'ask') return; allowed = names.map(() => true); setState('took'); syncRows(); sayOut('took'); startTake(); emit('take'); focusFirst('.mt-last-biscuit__again', kb);
  }
  function leaveIt(kb) {
    if (state !== 'ask') return; allowed = names.map((_, i) => i === 0); setState('left'); syncRows(); sayOut('left');
    plate.style.setProperty('--px', plate.style.getPropertyValue('--leave')); if (!reduced()) { bis.classList.remove('is-shove'); void bis.offsetWidth; bis.classList.add('is-shove'); }
    emit('leave'); focusFirst('.mt-last-biscuit__again', kb);
  }
  function breakIt(kb) {
    if (state !== 'ask') return; allowed = names.map((_, i) => i === 0); setState('pick'); syncRows(); touch(0);
    whole.hidden = true; piecesEl.hidden = false; P.forEach((p, i) => { p.x = p.y = p.r = 0; p.pn.hidden = false; }); paintPieces(); jolt(); aimAll();
    P.forEach((p) => spray(cx0 + p.ux * 70, cy0 + p.uy * 60, 5, 0.8, 50)); say('The biscuit broke into ' + names.length + ' pieces. Allow or refuse each one.'); wake(); focusFirst('.mt-last-biscuit__row[aria-disabled="false"]', kb);
  }
  function toggle(i, kb) {
    if (state !== 'pick') return;
    if (i === 0) { const p = P[0]; p.vx += -p.ux * 160; p.vy += -p.uy * 160; p.vr += 90; say(names[0].name + ' cannot be refused. ' + names[0].line); touch(0); wake(); return; }
    allowed[i] = !allowed[i]; aimAll(); syncRows(); touch(i); spray(P[i].mx + P[i].x, P[i].my + P[i].y, 3, 0.6, 30); say(names[i].name + (allowed[i] ? ' allowed.' : ' refused.')); wake();
  }
  function doneIt(kb) { if (state !== 'pick') return; setState('kept'); sayOut('kept'); P.forEach((p) => { p.el.classList.remove('is-hot'); }); aimAll(); wake(); emit('pick'); focusFirst('.mt-last-biscuit__again', kb); }
  function again(kb) {
    if (state === 'ask') return; const was = state; setState('ask'); allowed = names.map((_, i) => i === 0);
    P.forEach((p) => { p.tx = p.ty = p.tr = 0; if (reduced()) { p.x = p.y = p.r = 0; } });
    const finish = () => { piecesEl.hidden = true; whole.hidden = false; canvas.hidden = true; bites = []; shadows.hidden = false; shW.style.opacity = '1'; for (const p of P) p.sh.style.opacity = '0'; };
    clearCrumbs(); plate.style.setProperty('--px', '0px'); syncRows();
    if (was === 'took') { finish(); if (!reduced()) { bis.classList.remove('is-back'); void bis.offsetWidth; bis.classList.add('is-back'); } }
    else if (was === 'kept' || was === 'pick') { aimAll(); wake(); if (reduced()) finish(); else later(finish, 520); }
    say('Everything is back. Choose again.'); focusFirst('.mt-last-biscuit__btn', kb); wake();
  }
  const acts = { take: takeIt, leave: leaveIt, break: breakIt, done: doneIt, again };
  qa('[data-act]').forEach((b) => on(b, 'click', (e) => acts[b.getAttribute('data-act')](e.detail === 0)));
  on(stage, 'click', (e) => {
    if (state !== 'pick') return; const r = stage.getBoundingClientRect(), k = r.width / (stage.offsetWidth || SW), x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k; let best = -1, bd = 1e9;
    P.forEach((p, i) => { const d = Math.hypot(x - (p.mx + p.x), y - (p.my + p.y)); if (d < bd) { bd = d; best = i; } }); if (best >= 0 && bd < 190) toggle(best, false);
  });
  on(stage, 'pointermove', (e) => { if (state !== 'pick') return; const r = stage.getBoundingClientRect(), k = r.width / (stage.offsetWidth || SW), x = (e.clientX - r.left) / k, y = (e.clientY - r.top) / k; let best = -1, bd = 1e9; P.forEach((p, i) => { const d = Math.hypot(x - (p.mx + p.x), y - (p.my + p.y)); if (d < bd) { bd = d; best = i; } }); P.forEach((p, i) => p.el.classList.toggle('is-hot', i === best && bd < 190)); stage.style.cursor = bd < 190 ? 'pointer' : ''; });
  on(root, 'keydown', (e) => { if (e.key === 'Escape' && state === 'pick') again(true); });

  setNames(); setButtons(); layout(); tint(); aimAll();
  if (typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(() => { layout(); }); ro.observe(root); }
  return {
    update(next) {
      o = { ...o, ...next }; const keep = names.length ? allowed.slice() : []; allowed = keep; setNames(); setButtons(); layout(); tint(); aimAll(); if (!piecesEl.hidden) paintPieces(); wake();
    },
    replay() { again(false); },
    destroy() {
      alive = false; cancelAnimationFrame(raf); raf = 0; timers.forEach(clearTimeout); timers.length = 0; if (ro) ro.disconnect();
      listeners.forEach(([el, ev, fn, opt]) => el.removeEventListener(ev, fn, opt)); listeners.length = 0;
      made.forEach((n) => n.remove()); made.length = 0; rowsEl.textContent = ''; btns.forEach((b, i) => { b.replaceChildren(...kept[i]); });
      canvas.hidden = true; whole.hidden = false; piecesEl.hidden = true; shadows.textContent = ''; piecesEl.textContent = ''; crumbsEl.textContent = '';
      plateImg.style.filter = ''; plateImg.removeAttribute('style'); shadows.removeAttribute('style'); whole.removeAttribute('style'); canvas.removeAttribute('style'); plate.style.removeProperty('--px'); plate.style.removeProperty('--away'); plate.style.removeProperty('--leave');
      stage.style.removeProperty('--ss'); stage.style.removeProperty('--sx'); stage.style.removeProperty('--sy'); stage.style.cursor = ''; root.style.removeProperty('--wtop'); root.removeAttribute('data-wide'); root.setAttribute('data-state', 'ask'); bis.className = 'mt-last-biscuit__bis'; status.textContent = '';
    },
  };
}
