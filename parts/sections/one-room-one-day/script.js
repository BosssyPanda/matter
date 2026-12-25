// One room, one day. Six renderings of one table by one window, stacked. The room never moves: the visitor pulls a tape of hours
// through a fixed marker and the light is let in as a soft front that crosses the picture from the window side. Words rise with it.
const P = 'mt-one-room-one-day';
const MIN = [370, 560, 760, 960, 1170, 1330]; // minutes after midnight at which each picture was lit
const NAMES = ['Dawn', 'Morning', 'Noon', 'Afternoon', 'Evening', 'Night'];
const ORDERS = { 'As written': [1, 2, 3, 4], 'Reversed': [4, 3, 2, 1], 'Make first': [2, 1, 3, 4], 'Fix first': [3, 1, 2, 4] };
const PXM = 1.5; // pixels of tape per minute: ten minutes are 15 px, an hour is 90 px
const T0 = 300; // the tape starts at 05:00
const IMG = { w: 1440, h: 900, px: 0.75, py: 0.5 }; // the pictures: size and the part of them kept when the box is not the same shape
const LAMP = [0.924, 0.49]; // where the lamp stands in the picture (share of width and height)
const WALL = [0.1, 0.52, 0.72, 0.42, 0.22, 0.06]; // how bright the wall is behind each hour's words (relative luminance)
/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size, and nothing says when that is over. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (x) => x * x * (3 - 2 * x);
const ease = (f) => smooth(smooth(f)); // a long stay at each hour, a quick change between
const out = (x) => 1 - Math.pow(1 - x, 4);

const toMin = (t) => { const k = clamp(Math.floor(t), 0, 4); return MIN[k] + (MIN[k + 1] - MIN[k]) * clamp(t - k, 0, 1); };
const fromMin = (m) => { let k = 0; while (k < 4 && m > MIN[k + 1]) k++; return k + clamp((m - MIN[k]) / (MIN[k + 1] - MIN[k]), 0, 1); };
const fromS = (s) => { const k = clamp(Math.floor(s), 0, 4); return s >= 5 ? 5 : k + ease(s - k); };
const toS = (t) => { const k = clamp(Math.floor(t), 0, 4); let lo = 0, hi = 1; const f = t - k; for (let i = 0; i < 18; i++) { const mid = (lo + hi) / 2; if (ease(mid) < f) lo = mid; else hi = mid; } return t >= 5 ? 5 : k + (lo + hi) / 2; };
const clock = (m) => { const r = Math.round(m); return `${String(Math.floor(r / 60)).padStart(2, '0')}:${String(r % 60).padStart(2, '0')}`; };

export function mount(root, options = {}) {
  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
  let o = { names: NAMES.join(', '), order: 'As written', daylen: 40, ...options };
  const room = $(`.${P}__room`);
  const imgs = $$(`.${P}__img`);
  const arts = $$(`.${P}__ch`);
  const tape = $(`.${P}__tape`);
  const ruler = $(`.${P}__ruler`);
  const flags = $$(`.${P}__flag`);
  const timeEl = $(`.${P}__time`);
  const nameEl = $(`.${P}__name`);
  const playBtn = $(`.${P}__play`);
  const playText = playBtn.querySelector('span');
  const heads = $$(`.${P}__head`);
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');

  // what was found, so destroy can put it back
  const was = { flags: flags.map((f) => f.firstElementChild.textContent), hours: arts.map((a) => a.dataset.hour), play: playText.textContent, root: root.dataset.hour };
  const numerals = []; let numW = 0; let geo = null;
  let t = 0, tween = null, drag = null, playing = false, playS = 0, raf = 0, last = 0, intro = mq.matches ? 1 : 0, introT = 0, visible = true, wheelLock = 0, wheelAcc = 0, wheelTimer = 0, names = NAMES.slice(), cw = 0, shown = '';
  const timers = new Set();
  const split = new Map();

  /* ---------- words ---------- */
  function ensureSplit(h) {
    if (h.querySelector(`.${P}__w`)) return split.get(h);
    const text = h.textContent.replace(/\s+/g, ' ').trim();
    h.textContent = '';
    h.setAttribute('aria-label', text);
    const words = text ? text.split(' ') : [];
    const els = words.map((w, i) => {
      const a = document.createElement('span'); a.className = `${P}__w`; a.setAttribute('aria-hidden', 'true');
      const b = document.createElement('span'); b.className = `${P}__wi`; b.textContent = w; a.append(b);
      h.append(a); if (i < words.length - 1) h.append(' ');
      return b;
    });
    split.set(h, els); return els;
  }

  /* ---------- the tape ---------- */
  function buildTape() {
    for (let h = 5; h <= 23; h++) {
      const n = document.createElement('i'); n.className = `${P}__num`; n.setAttribute('aria-hidden', 'true'); n.textContent = String(h).padStart(2, '0');
      n.style.left = `${(h * 60 - T0) * PXM}px`; ruler.append(n); numerals.push(n);
    }
    flags.forEach((f, k) => { f.style.left = `${(MIN[k] - T0) * PXM}px`; });
  }
  function applyNames() {
    const raw = String(o.names ?? '').split(',').map((s) => s.trim().slice(0, 24));
    names = NAMES.map((d, i) => raw[i] || d);
    flags.forEach((f, k) => { f.firstElementChild.textContent = names[k]; });
  }
  function applyOrder() {
    const list = ORDERS[o.order] || ORDERS['As written'];
    arts.forEach((a) => {
      const b = +a.dataset.beat;
      a.dataset.hour = b >= 1 && b <= 4 ? String(list.indexOf(b) + 1) : String(b);
    });
  }
  function layout() {
    const r = boxOf(room); cw = tape.clientWidth;
    if (!r.width) return;
    const sc = Math.max(r.width / IMG.w, r.height / IMG.h), iw = IMG.w * sc, ih = IMG.h * sc;
    const ox = (r.width - iw) * IMG.px, oy = (r.height - ih) * IMG.py;
    root.style.setProperty('--lamp-x', `${Math.round(ox + LAMP[0] * iw)}px`);
    root.style.setProperty('--lamp-y', `${Math.round(oy + LAMP[1] * ih)}px`);
    root.style.setProperty('--lamp-s', `${Math.round(ih)}px`);
    root.style.setProperty('--lamp-w', `${Math.round(iw * 0.078)}px`);
    if (numerals.length) { const keep = numerals[0].hidden; numerals[0].hidden = false; numW = Math.max(numW, numerals[0].offsetWidth); numerals[0].hidden = keep; }
    fit(r.height); pickInks({ r, ox, oy, iw, ih });
    render(true);
  }

  // words keep their own colour unless the page's colours would not be readable on the wall at that hour
  const pen = document.createElement('canvas'); pen.width = pen.height = 1;
  const ctx2 = pen.getContext('2d', { willReadFrequently: true });
  const rgb = (css) => { try { ctx2.clearRect(0, 0, 1, 1); ctx2.fillStyle = '#000'; ctx2.fillStyle = css; ctx2.fillRect(0, 0, 1, 1); const d = ctx2.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2]]; } catch { return null; } };
  const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  // The wall is measured, not guessed: each hour's picture is drawn small the way the room shows it, the multiply tint of the page is laid over it,
  // and the lightest and darkest sixth of the pixels under that hour's words are kept. Words must stand 4.8 to 1 against both, which leaves room for the wall to be a little off from what the canvas saw.
  const wallPen = document.createElement('canvas'); const wctx = wallPen.getContext('2d', { willReadFrequently: true });
  function wallRange(a, g, tint) {
    const im = imgs[+a.dataset.hour]; const blk = a.querySelector(`.${P}__blk`);
    if (!im || !im.complete || !im.naturalWidth || !g) return null;
    const k = Math.min(1, 200 / g.r.width); const W = Math.max(8, Math.round(g.r.width * k)), H = Math.max(8, Math.round(g.r.height * k));
    wallPen.width = W; wallPen.height = H;
    try {
      wctx.drawImage(im, g.ox * k, g.oy * k, g.iw * k, g.ih * k);
      const at = room.getBoundingClientRect(), kx = (k * g.r.width) / (at.width || g.r.width), ky = (k * g.r.height) / (at.height || g.r.height);
      const b = blk.getBoundingClientRect(); const x0 = clamp(Math.floor((b.left - at.left) * kx), 0, W - 1), y0 = clamp(Math.floor((b.top - at.top) * ky), 0, H - 1);
      const x1 = clamp(Math.ceil((b.right - at.left) * kx), x0 + 1, W), y1 = clamp(Math.ceil((b.bottom - at.top) * ky), y0 + 1, H);
      const d = wctx.getImageData(x0, y0, x1 - x0, y1 - y0).data; const ls = [];
      for (let i = 0; i < d.length; i += 4) ls.push(lum([d[i] * tint[0] / 255, d[i + 1] * tint[1] / 255, d[i + 2] * tint[2] / 255]));
      ls.sort((p, q) => p - q); return { lo: ls[Math.floor(ls.length * 0.15)], hi: ls[Math.min(ls.length - 1, Math.floor(ls.length * 0.85))] };
    } catch { return null; }
  }
  function pickInks(g) {
    geo = g || geo;
    const cs = getComputedStyle(root);
    const ink = cs.getPropertyValue('--mt-ink').trim(), surf = cs.getPropertyValue('--mt-surface').trim();
    const sc = surf ? rgb(surf) : null;
    const tint = sc ? sc.map((c) => c * 0.55 + 255 * 0.45) : [255, 255, 255];
    const tintL = lum(tint);
    arts.forEach((a) => {
      const own = getComputedStyle(a).getPropertyValue('--c').trim();
      const m = wallRange(a, geo, tint); const w = WALL[+a.dataset.hour] * tintL;
      const lo = m ? m.lo : w, hi = m ? m.hi : w;
      const worst = (c) => Math.min(ratio(lum(c), lo), ratio(lum(c), hi));
      const list = [ink, surf, own].filter(Boolean).map((c) => ({ c, rgb: rgb(c) })).filter((x) => x.rgb);
      let best = null, bestR = 0;
      for (const x of list) { const r = worst(x.rgb); if (r >= 4.8) { best = x; bestR = r; break; } if (r > bestR) { best = x; bestR = r; } }
      if (!best || bestR < 4.8) { const dk = [6, 4, 3], lt = [255, 250, 240]; const rd = worst(dk), rl = worst(lt); if (Math.max(rd, rl) > bestR) best = { c: rd >= rl ? 'rgb(6,4,3)' : 'rgb(255,250,240)' }; }
      a.style.setProperty('--tx', best ? best.c : own);
    });
  }

  // a long heading gets a smaller size instead of leaving its place in the picture
  function fit(rh) {
    arts.forEach((a) => {
      const blk = a.querySelector(`.${P}__blk`), cap = (parseFloat(getComputedStyle(a).getPropertyValue('--mh')) || 0.36) * rh;
      let s = 1; a.style.setProperty('--fs', '1');
      for (let i = 0; i < 12 && blk.offsetHeight > cap && s > 0.32; i++) { s *= 0.9; a.style.setProperty('--fs', s.toFixed(3)); }
    });
  }

  /* ---------- drawing the moment ---------- */
  function render(force) {
    const rm = mq.matches;
    const tt = rm ? Math.round(t) : t;
    const base = clamp(Math.floor(tt), 0, 5), f = base >= 5 ? 0 : tt - base;
    imgs.forEach((im, j) => {
      let op = 0, vis = false;
      if (j === base) { op = 1; vis = true; }
      else if (j === base + 1 && f > 0.001) { vis = true; op = rm ? 1 : clamp(f * 4, 0, 1); im.style.setProperty('--e', `${(smooth(f) * 150).toFixed(2)}%`); }
      else if (j === base - 1 && j >= 0) { vis = false; }
      im.style.opacity = op;
      im.style.visibility = vis ? 'visible' : 'hidden';
      im.classList.toggle(`${P}__img--wipe`, j === base + 1 && f > 0.001 && f < 0.999 && !rm);
    });
    // chapters
    arts.forEach((a) => {
      const k = +a.dataset.hour, d = tt - k, pr = clamp((0.47 - Math.abs(d)) / 0.27, 0, 1) * (k === 0 ? intro : 1);
      const sign = d < 0 ? 1 : -1, on = pr > 0.002;
      a.style.visibility = on ? 'visible' : 'hidden';
      a.toggleAttribute('inert', !on);
      const cta = a.querySelector(`.${P}__cta`); if (cta) cta.style.display = on ? '' : 'none';
      a.style.setProperty('--p', pr.toFixed(3));
      const h = a.querySelector(`.${P}__head`), words = ensureSplit(h), n = words.length;
      words.forEach((w, i) => {
        const idx = d > 0 ? n - 1 - i : i;
        const pw = rm ? pr : clamp(pr * 1.9 - 0.9 * (n > 1 ? idx / (n - 1) : 0), 0, 1);
        w.style.transform = rm ? 'none' : `translate3d(0, ${(sign * (1 - out(pw)) * 112).toFixed(2)}%, 0)`;
        w.style.opacity = rm ? pw.toFixed(3) : pw > 0 ? 1 : 0;
      });
      const soft = clamp((pr - 0.3) / 0.7, 0, 1);
      a.querySelectorAll(`.${P}__body, .${P}__cta`).forEach((el) => {
        el.style.opacity = soft.toFixed(3);
        el.style.transform = rm ? 'none' : `translate3d(0, ${(sign * (1 - soft) * 16).toFixed(1)}px, 0)`;
      });
    });
    // the clock and the tape
    const m = toMin(t), near = clamp(Math.round(t), 0, 5);
    const label = clock(m);
    timeEl.textContent = label; nameEl.textContent = names[near];
    const x = Math.round(cw / 2 - (m - T0) * PXM);
    ruler.style.transform = `translate3d(${x}px, 0, 0)`;
    flags.forEach((fl, k) => {
      fl.dataset.on = k === near ? '1' : '0';
      const fx = (MIN[k] - T0) * PXM + x, edge = clamp(Math.min((fx - 6) / 50, (cw - 132 - fx) / 70), 0, 1);
      fl.hidden = edge <= 0; fl.style.opacity = edge.toFixed(2);
    });
    // a label is drawn only when all of it is inside the tape, with a little air at the edge
    numerals.forEach((n, i) => { const nx = ((5 + i) * 60 - T0) * PXM + x; const half = (numW || 22) / 2 + 8; n.hidden = nx - half < 0 || nx + half > cw; });
    const vt = `${names[near]}, ${label}`;
    if (vt !== shown) { shown = vt; tape.setAttribute('aria-valuenow', String(near)); tape.setAttribute('aria-valuetext', vt); }
    root.dataset.hour = String(near);
  }

  /* ---------- movement ---------- */
  function wake() { if (!raf && visible) { last = 0; raf = requestAnimationFrame(loop); } }
  function loop(ts) {
    raf = 0;
    const dt = last ? Math.min(64, ts - last) : 16; last = ts;
    let busy = false;
    if (intro < 1 && !mq.matches) { introT += dt; intro = clamp(introT / 850, 0, 1); busy = true; }
    if (tween) {
      tween.at += dt; const u = clamp(tween.at / tween.ms, 0, 1);
      t = tween.from + (tween.to - tween.from) * tween.fn(u);
      if (u >= 1) { t = tween.to; const done = tween.done; tween = null; if (done) done(); } else busy = true;
    } else if (playing) {
      playS += (dt / 1000) * (5 / clamp(+o.daylen || 40, 6, 180));
      if (playS >= 5) { playS = 5; playing = false; syncPlay(); }
      t = fromS(playS); busy = busy || playing;
    }
    render();
    if (busy) { raf = requestAnimationFrame(loop); }
  }
  function stopAll() { tween = null; if (playing) { playing = false; syncPlay(); } }
  const pace = (dist) => Math.max(520, dist * (300 + clamp(+o.daylen || 40, 8, 120) * 13));
  function go(k, ms) {
    const to = clamp(k, 0, 5);
    if (mq.matches || ms <= 0) { tween = null; t = to; render(); return; }
    tween = { from: t, to, at: 0, ms: ms ?? pace(Math.abs(to - t)), fn: out };
    wake();
  }
  function syncPlay() {
    playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    playText.textContent = playing ? 'Pause' : (t >= 4.99 ? 'Play again' : was.play);
    root.dataset.playing = playing ? '1' : '0';
  }
  function play() {
    if (playing) { playing = false; syncPlay(); return; }
    if (t >= 4.99) {
      tween = { from: t, to: 0, at: 0, ms: mq.matches ? 1 : 1500, fn: (u) => smooth(u), done: () => { playS = 0; playing = true; syncPlay(); wake(); } }; wake(); return;
    }
    playS = toS(t); tween = null; playing = true; syncPlay(); wake();
  }
  function settle(velocity = 0) {
    const m = toMin(t) + velocity * 260, k = clamp(Math.round(fromMin(clamp(m, MIN[0], MIN[5]))), 0, 5);
    go(k, clamp(520 + Math.abs(k - t) * 380, 520, 1700));
  }

  /* ---------- pointer, wheel, keys ---------- */
  function down(e, per) {
    if (e.button > 0 || e.target.closest(`.${P}__cta, .${P}__play`)) return;
    stopAll();
    drag = { id: e.pointerId, x: e.clientX, m: toMin(t), per, v: 0, lx: e.clientX, lt: e.timeStamp, moved: false, from: e.currentTarget, flag: e.target.closest?.(`.${P}__flag`) || null };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    root.dataset.drag = '1';
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) < 4) return;
    drag.moved = true;
    const m = clamp(drag.m - dx * drag.per, MIN[0], MIN[5]);
    const dt = Math.max(1, e.timeStamp - drag.lt); drag.v = drag.v * 0.6 + (-(e.clientX - drag.lx) * drag.per / dt) * 0.4; drag.lx = e.clientX; drag.lt = e.timeStamp;
    t = fromMin(m); render();
  }
  function up(e) {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null; delete root.dataset.drag;
    try { d.from.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    if (!d.moved) { if (d.flag) go(+d.flag.dataset.hour, pace(Math.abs(+d.flag.dataset.hour - t))); return; }
    settle(performance.now() - d.lt > 90 ? 0 : d.v);
  }
  const tapeDown = (e) => down(e, 1 / PXM);
  const roomDown = (e) => down(e, 0.55);
  // The page always keeps its wheel. Where the page scrolls, the day passes while the room passes; where there is nothing to scroll, a turn is one hour.
  const scrolls = () => { const p = document.scrollingElement; return !!p && p.scrollHeight > p.clientHeight + 2; };
  function wheel(e) {
    const dy = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (!dy || e.ctrlKey || scrolls()) return;
    const now = performance.now();
    if (now < wheelLock) return;
    wheelAcc += dy; clearTimeout(wheelTimer); timers.delete(wheelTimer);
    wheelTimer = setTimeout(() => { wheelAcc = 0; timers.delete(wheelTimer); }, 160); timers.add(wheelTimer);
    if (Math.abs(wheelAcc) < 36) return;
    const dir = wheelAcc > 0 ? 1 : -1; wheelAcc = 0; stopAll();
    wheelLock = now + 700;
    go(clamp((tween ? tween.to : Math.round(t)) + dir, 0, 5), clamp(pace(1), 600, 1600));
  }
  let lastTop = null, rest = 0;
  function scrolled() {
    const r = root.getBoundingClientRect(), before = lastTop; lastTop = r.top;
    if (before === null || drag || playing || !visible) return;
    // The day runs while more than half of the room is in sight, and it is over when the page ends, wherever that is.
    const page = document.scrollingElement, left = page.scrollHeight - page.clientHeight - page.scrollTop;
    const from = Math.min(innerHeight - r.height * 0.55, r.top + page.scrollTop), to = Math.min(from - 200, Math.max(-r.height * 0.45, r.top - left));
    const moved = clamp(before, to, from) - clamp(r.top, to, from); if (!moved) return;
    go(clamp((tween ? tween.to : t) + (moved / (from - to)) * 5, 0, 5), 240);
    clearTimeout(rest); timers.delete(rest); rest = setTimeout(() => { timers.delete(rest); if (!drag && !playing) settle(0); }, 260); timers.add(rest);
  }
  function key(e) {
    const k = clamp(Math.round(t), 0, 5);
    let to = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown') to = k + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') to = k - 1;
    else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = 5;
    else if (e.key === ' ' && e.target === tape) { e.preventDefault(); play(); return; }
    if (to === null) return;
    e.preventDefault(); stopAll(); go(clamp(to, 0, 5), pace(Math.abs(clamp(to, 0, 5) - t)));
  }
  const playClick = () => play();

  buildTape(); applyNames(); applyOrder();
  tape.addEventListener('pointerdown', tapeDown); tape.addEventListener('pointermove', move); tape.addEventListener('pointerup', up); tape.addEventListener('pointercancel', up);
  room.addEventListener('pointerdown', roomDown); room.addEventListener('pointermove', move); room.addEventListener('pointerup', up); room.addEventListener('pointercancel', up);
  root.addEventListener('wheel', wheel, { passive: true }); addEventListener('scroll', scrolled, { passive: true }); lastTop = root.getBoundingClientRect().top;
  tape.addEventListener('keydown', key); playBtn.addEventListener('click', playClick);
  const ro = new ResizeObserver(layout); ro.observe(room); ro.observe(tape);
  const io = new IntersectionObserver((es) => { visible = es[es.length - 1].isIntersecting; if (visible) wake(); }, { threshold: 0.01 }); io.observe(root);
  const onMq = () => render(true); mq.addEventListener('change', onMq);
  let alive = true;
  document.fonts?.ready.then(() => { if (alive) layout(); });
  const onPic = () => { if (alive) layout(); }; imgs.forEach((im) => { if (!im.complete) im.addEventListener('load', onPic, { once: true }); });
  syncPlay(); layout(); render(true); wake();

  return {
    update(next) {
      o = { ...o, ...next };
      if ('names' in next) applyNames();
      if ('order' in next) applyOrder();
      heads.forEach((h) => { if (!h.querySelector(`.${P}__w`)) split.delete(h); });
      arts.forEach((a) => ensureSplit(a.querySelector(`.${P}__head`)));
      layout(); render(true);
    },
    replay() { stopAll(); t = 0; intro = 0; introT = 0; render(true); wake(); },
    destroy() {
      alive = false; cancelAnimationFrame(raf); raf = 0; timers.forEach(clearTimeout); timers.clear(); clearTimeout(wheelTimer);
      tape.removeEventListener('pointerdown', tapeDown); tape.removeEventListener('pointermove', move); tape.removeEventListener('pointerup', up); tape.removeEventListener('pointercancel', up);
      room.removeEventListener('pointerdown', roomDown); room.removeEventListener('pointermove', move); room.removeEventListener('pointerup', up); room.removeEventListener('pointercancel', up);
      root.removeEventListener('wheel', wheel); removeEventListener('scroll', scrolled); tape.removeEventListener('keydown', key); playBtn.removeEventListener('click', playClick);
      ro.disconnect(); io.disconnect(); mq.removeEventListener('change', onMq);
      numerals.forEach((n) => n.remove());
      flags.forEach((f) => { f.hidden = false; });
      heads.forEach((h) => { if (h.querySelector(`.${P}__w`)) { const txt = (split.get(h) || []).map((w) => w.textContent).join(' '); h.textContent = txt; } h.removeAttribute('aria-label'); });
      imgs.forEach((im) => { im.removeAttribute('style'); im.classList.remove(`${P}__img--wipe`); });
      arts.forEach((a, i) => { a.removeAttribute('style'); a.removeAttribute('inert'); a.dataset.hour = was.hours[i]; a.querySelectorAll(`.${P}__body, .${P}__cta`).forEach((el) => el.removeAttribute('style')); });
      flags.forEach((f, i) => { f.removeAttribute('style'); f.removeAttribute('data-on'); f.firstElementChild.textContent = was.flags[i]; });
      ['--lamp-x', '--lamp-y', '--lamp-s', '--lamp-w'].forEach((v) => root.style.removeProperty(v));
      ruler.removeAttribute('style'); playText.textContent = was.play; playBtn.setAttribute('aria-pressed', 'false');
      ['drag', 'playing'].forEach((k) => delete root.dataset[k]); root.dataset.hour = was.root;
      tape.setAttribute('aria-valuenow', '0'); tape.setAttribute('aria-valuetext', 'Dawn, 06:10');
      timeEl.textContent = '06:10'; nameEl.textContent = 'Dawn';
    },
  };
}
