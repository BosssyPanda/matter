/** The size in the layout, also while the block around it flies in or turns: getBoundingClientRect() would give the stretched size, and nothing says when that is over. */
const boxOf = (el) => { const c = getComputedStyle(el); return { width: parseFloat(c.width) || el.offsetWidth, height: parseFloat(c.height) || el.offsetHeight }; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const VIEW_FACES = 3;
const GRAB = 6;          // pixels of sideways travel before a press becomes a scrub

// One slat's turn, as a fraction of a whole face (0 to 1) over its own time (0 to 1): leans back a hair, falls faster and faster
// onto its stop, goes past it, comes back once and rests.
function ease(p) {
  const q = clamp(p / 0.66, 0, 1);
  let e = Math.pow(q, 1.7);
  e -= 0.015 * Math.sin(Math.PI * clamp(p / 0.14, 0, 1));
  const u = clamp((p - 0.66) / 0.34, 0, 1);
  return e + 0.13 * Math.sin(2 * Math.PI * u) * Math.pow(1 - u, 1.5);
}
// the answer of the light as the slat hits its stop
const flash = (p) => { const x = clamp((p - 0.62) / 0.26, 0, 1); return Math.pow(Math.sin(Math.PI * x), 2); };

export function mount(root, options = {}) {
  let o = { sweep: 'Left to right', slats: 16, stagger: 35, speed: 520, lamps: 80, stop: 100, ...options };
  const q = (s) => root.querySelector(s);
  const stage = q('.mt-prism-billboard__stage'); const board = q('.mt-prism-billboard__board'); const slatsEl = q('.mt-prism-billboard__slats');
  const source = q('.mt-prism-billboard__source'); const restEl = q('.mt-prism-billboard__restclone'); const bloom = q('.mt-prism-billboard__bloom');
  const button = q('.mt-prism-billboard__turn'); const say = q('.mt-prism-billboard__say');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const off = new AbortController(); const on = (e, f, target = root, more = {}) => target.addEventListener(e, f, { signal: off.signal, ...more });

  let posters = []; let slats = []; let N = 16; let rank = [];
  let s = 0; let target = 0; let kk = 0;            // how far through the sweep, where it is heading, which of the three faces is in front
  let running = false; let frame = 0; let last = 0; let held = false;
  let press = null; let ro = null; let io = null; let seen = true; let fitTimer = 0;
  const anims = new Set();

  // ---------------------------------------------------------------- what stands in the slot
  function collect() {
    const kids = [...source.children];
    posters = kids.length === 1 && kids[0].classList.contains('mt-prism-billboard__set') ? [...kids[0].children] : kids;
    posters = posters.filter((el) => el.nodeType === 1);
  }
  const faceInfo = (f) => (posters.length ? { src: posters[f % posters.length], variant: Math.floor(f / posters.length) } : { src: null, variant: 0 });

  function clone(src) {
    const c = src.cloneNode(true);
    c.removeAttribute('id'); c.removeAttribute('data-prism-state'); c.removeAttribute('inert'); c.removeAttribute('aria-hidden');
    c.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
    c.querySelectorAll('[tabindex]').forEach((n) => n.removeAttribute('tabindex'));
    c.querySelectorAll('[autofocus]').forEach((n) => n.removeAttribute('autofocus'));
    // pictures drawn on a canvas do not survive a copy: paint them over
    const from = [...(src.matches('canvas') ? [src] : []), ...src.querySelectorAll('canvas')]; const to = [...(c.matches('canvas') ? [c] : []), ...c.querySelectorAll('canvas')];
    from.forEach((cv, k) => { try { if (!to[k]) return; to[k].width = cv.width; to[k].height = cv.height; to[k].getContext('2d').drawImage(cv, 0, 0); } catch { /* a canvas that cannot be read stays blank */ } });
    c.setAttribute('aria-hidden', 'true'); c.setAttribute('inert', '');
    return c;
  }
  function cell(f) {
    const { src, variant } = faceInfo(f); const d = document.createElement('div');
    d.className = 'mt-prism-billboard__cell'; d.dataset.v = String(variant); if (src) d.append(clone(src));
    return d;
  }

  // ---------------------------------------------------------------- the slats
  function ranks() {
    const c = (N - 1) / 2; const mid = (i) => (c ? Math.abs(i - c) / c : 0);
    rank = Array.from({ length: N }, (_, i) => {
      if (o.sweep === 'Right to left') return N > 1 ? (N - 1 - i) / (N - 1) : 0;
      if (o.sweep === 'Middle out') return mid(i);
      if (o.sweep === 'Edges in') return 1 - mid(i);
      return N > 1 ? i / (N - 1) : 0;
    });
  }
  function build() {
    slatsEl.replaceChildren(); slats = [];
    N = clamp(Math.round(Number(o.slats)) || 16, 4, 36); root.style.setProperty('--n', String(N));
    for (let i = 0; i < N; i++) {
      const el = document.createElement('div'); el.className = 'mt-prism-billboard__slat'; el.style.setProperty('--i', String(i));
      const faces = [0, 1, 2].map((f) => {
        const fe = document.createElement('div'); fe.className = 'mt-prism-billboard__face'; fe.style.setProperty('--f', String(f));
        const sh = document.createElement('i'); sh.className = 'mt-prism-billboard__shade'; const fl = document.createElement('i'); fl.className = 'mt-prism-billboard__flash';
        fe.append(sh, fl); el.append(fe); return fe;
      });
      slatsEl.append(el); slats.push({ el, faces, k: -1 });
    }
    ranks(); layout();
  }
  function layout() {
    const bw = boxOf(board).width; if (!bw) return;
    const k = Math.max(1, window.devicePixelRatio || 1); const snap = (v) => Math.round(v * k) / k;
    for (let i = 0; i < N; i++) {
      const x = snap(bw * i / N); const w = snap(bw * (i + 1) / N) - x; const el = slats[i].el;
      el.style.setProperty('--x', `${x}px`); el.style.setProperty('--sw', `${w}px`);
    }
  }
  const D = () => clamp(Number(o.speed) || 520, 200, 2000);
  const W = () => clamp(Number(o.stagger) || 0, 0, 100) / 100 * 900;
  const total = () => D() + W();

  function apply(at) {
    const T = at * total(); const d = D(); const w = W();
    for (let i = 0; i < N; i++) {
      const p = clamp((T - rank[i] * w) / d, 0, 1);
      // a slat that has arrived is drawn as resting on its new face (no rotation at all), so that its edges fall on whole pixels and meet its neighbours without a seam
      const sl = slats[i]; const done = p >= 1; const k = kk + (done ? 1 : 0);
      if (sl.k !== k) { sl.k = k; sl.el.style.setProperty('--k', String(k)); }
      sl.el.style.setProperty('--t', done ? '0' : (-120 * ease(p)).toFixed(2)); sl.el.style.setProperty('--l', flash(p).toFixed(3));
    }
  }
  function fill() {
    // only two faces can be seen in a turn, the one leaving and the one arriving
    const a = kk; const b = (kk + 1) % VIEW_FACES;
    for (const sl of slats) sl.faces.forEach((fe, f) => {
      fe.querySelector('.mt-prism-billboard__cell')?.remove();
      if (f === a || f === b) { const c = cell(f); fe.prepend(c); }
    });
  }
  function resting() {
    // the picture at rest is whole: the real thing when it is the original, a copy when it is a negative or a print
    const { src, variant } = faceInfo(kk); restEl.replaceChildren();
    posters.forEach((el) => { const mine = el === src && variant === 0; el.setAttribute('data-prism-state', mine ? 'on' : 'off'); if (mine) { el.removeAttribute('inert'); el.removeAttribute('aria-hidden'); } else { el.setAttribute('inert', ''); el.setAttribute('aria-hidden', 'true'); } });
    if (variant > 0 || !src) restEl.append(cell(kk));
    board.dataset.mode = 'rest'; root.dataset.moving = '0';
  }
  function showTurn() { board.dataset.mode = 'turn'; root.dataset.moving = '1'; }

  // ---------------------------------------------------------------- moving
  const pulse = () => {
    if (calm.matches) return;
    const u = boxOf(board).width / 920; const a = stage.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${(1.7 * u).toFixed(2)}px)`, offset: 0.22 }, { transform: `translateY(${(-0.5 * u).toFixed(2)}px)`, offset: 0.55 }, { transform: 'translateY(0)' }], { duration: 260, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' });
    const l = bloom.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.45)', offset: 0.18 }, { filter: 'brightness(0.78)', offset: 0.5 }, { filter: 'brightness(1)' }], { duration: 380, easing: 'ease-out' });
    for (const x of [a, l]) { anims.add(x); x.onfinish = () => anims.delete(x); }
  };
  function announce() { say.textContent = `Showing view ${kk + 1} of ${VIEW_FACES}.`; }
  function commit() {
    kk = (kk + 1) % VIEW_FACES; s = 0; target = 0; running = false;
    apply(0); resting(); announce(); pulse();
  }
  function cancel() { s = 0; target = 0; running = false; apply(0); resting(); }
  function loop(ts) {
    frame = 0;
    const dt = last ? Math.min(48, ts - last) : 16.7; last = ts;
    const ds = dt / total();
    if (s < target) s = Math.min(target, s + ds); else if (s > target) s = Math.max(target, s - ds);
    apply(s);
    if (s === target) { running = false; last = 0; if (target >= 1) commit(); else if (target <= 0) cancel(); return; }
    if (running && !held) frame = requestAnimationFrame(loop); else last = 0;
  }
  function run() { if (running && frame) return; running = true; last = 0; if (!held) frame = requestAnimationFrame(loop); }
  function prepare() { fill(); apply(0); showTurn(); }

  function turn() {
    if (!posters.length || N < 1) return;
    if (calm.matches) { kk = (kk + 1) % VIEW_FACES; resting(); announce(); return; }
    if (s > 0 && s < 1 && board.dataset.mode === 'turn') { target = 1; run(); return; }      // stopped halfway: carry on
    prepare(); s = 0; target = clamp(Number(o.stop) / 100 || 1, 0.04, 1); pulse(); run();
  }
  function replay() {
    cancelAnimationFrame(frame); frame = 0; running = false; held = false; anims.forEach((a) => a.cancel()); anims.clear();
    kk = 0; s = 0; target = 0; apply(0); resting(); turn();
  }

  // ---------------------------------------------------------------- hands: a press holds the slats, a drag turns them, a tap starts a turn
  const live = (t) => t.closest?.('a, button, input, select, textarea, label, [contenteditable], summary');
  function down(e) {
    if (e.button !== 0 || live(e.target)) return;
    const wasRunning = running; if (wasRunning) { held = true; cancelAnimationFrame(frame); frame = 0; }
    press = { x: e.clientX, s0: s, moved: false, id: e.pointerId, w: board.getBoundingClientRect().width || 1, wasRunning };
    on('pointermove', move, document); on('pointerup', up, document); on('pointercancel', up, document);
  }
  function move(e) {
    if (!press || e.pointerId !== press.id) return;
    const dx = e.clientX - press.x;
    if (!press.moved && Math.abs(dx) > GRAB) {
      press.moved = true; running = false; try { board.setPointerCapture(e.pointerId); } catch { /* the pointer may already be gone */ }
      if (board.dataset.mode !== 'turn') { prepare(); press.s0 = 0; }
    }
    if (press.moved) { s = clamp(press.s0 + dx / press.w, 0, 1); target = s; apply(s); }
  }
  function up(e) {
    if (!press || e.pointerId !== press.id) return;
    const p = press; press = null; held = false;
    document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
    try { board.releasePointerCapture(e.pointerId); } catch { /* nothing held */ }
    if (p.moved) { if (s >= 0.999) { s = 1; commit(); } else if (s <= 0.001) cancel(); else { running = false; target = s; } return; }
    if (p.wasRunning) { run(); return; }
    turn();
  }
  function key(e) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    if (board.dataset.mode !== 'turn') { if (calm.matches) { turn(); return; } prepare(); s = 0; }
    running = false; cancelAnimationFrame(frame); frame = 0;
    s = clamp(s + (e.key === 'ArrowRight' ? 0.1 : -0.1), 0, 1); target = s; apply(s);
    if (s >= 0.999) { s = 1; commit(); } else if (s <= 0.001) cancel();
  }

  // ---------------------------------------------------------------- words that fit: shrink the headline until it stands inside the poster
  function fitWords() {
    for (const el of source.querySelectorAll('[data-fit]')) {
      const box = el.closest('.mt-prism-billboard__word'); if (!box) continue;
      el.removeAttribute('data-break'); el.style.setProperty('--fit', '1');
      const ok = () => el.scrollWidth <= el.clientWidth + 1 && el.offsetHeight <= box.parentElement.clientHeight * 0.6;
      let f = 1;
      for (let i = 0; i < 40 && !ok(); i++) { f *= 0.92; el.style.setProperty('--fit', f.toFixed(3)); if (f < 0.1) { if (!el.hasAttribute('data-break')) { el.setAttribute('data-break', ''); f = 0.5; } else break; } }
    }
  }
  const later = () => { clearTimeout(fitTimer); fitTimer = setTimeout(fitWords, 80); };

  function setLamps() { root.style.setProperty('--lamps', String(clamp(Number(o.lamps), 0, 100))); }

  // ---------------------------------------------------------------- start
  collect(); build(); setLamps(); resting(); apply(0); announce(); say.textContent = '';
  on('pointerdown', down, board); on('keydown', key, button);
  on('click', () => { if (!press) turn(); }, button);
  board.addEventListener('dragstart', (e) => e.preventDefault(), { signal: off.signal });
  if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(() => { layout(); later(); }); ro.observe(root); }
  if (typeof IntersectionObserver === 'function') { io = new IntersectionObserver((en) => { seen = en[0].isIntersecting; if (!seen && running) { cancelAnimationFrame(frame); frame = 0; } else if (seen && running && !frame && !held) { last = 0; frame = requestAnimationFrame(loop); } }); io.observe(root); }
  document.fonts?.ready.then(() => { if (!off.signal.aborted) fitWords(); });
  posters.forEach((el) => el.querySelectorAll?.('img').forEach((im) => { im.addEventListener('load', later, { signal: off.signal }); im.decode?.().catch(() => {}); }));
  fitWords();

  return {
    update(next) {
      const before = { ...o }; o = { ...o, ...next };
      setLamps();
      if (o.slats !== before.slats) { cancelAnimationFrame(frame); frame = 0; running = false; s = 0; target = 0; build(); apply(0); resting(); }
      else if (o.sweep !== before.sweep) ranks();
      collect(); posters.forEach((el) => el.querySelectorAll?.('img').forEach((im) => { im.addEventListener('load', later, { signal: off.signal }); }));
      resting(); fitWords();
    },
    replay,
    destroy() {
      off.abort(); cancelAnimationFrame(frame); clearTimeout(fitTimer); ro?.disconnect(); io?.disconnect(); anims.forEach((a) => a.cancel()); anims.clear();
      document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up);
      posters.forEach((el) => { el.removeAttribute('data-prism-state'); el.removeAttribute('inert'); el.removeAttribute('aria-hidden'); });
      source.querySelectorAll('[data-fit]').forEach((el) => { el.style.removeProperty('--fit'); el.removeAttribute('data-break'); });
      slatsEl.replaceChildren(); restEl.replaceChildren(); say.textContent = '';
      ['--n', '--lamps'].forEach((k) => root.style.removeProperty(k)); delete root.dataset.moving; board.dataset.mode = 'rest';
    },
  };
}
