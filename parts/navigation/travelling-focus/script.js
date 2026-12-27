// One frame for the whole page. It shows where the keyboard is, flies there in under a fifth of a second, and what it does not hold goes out of focus. It never shows for the mouse.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t, STOPS = [0.24, 0.48, 0.72], PALE = [0.3, 0.5, 0.75];

export function mount(root, options = {}) {
  let o = { thick: 9, blur: 55, trail: 'Stays', time: 170, ...options };
  const off = new AbortController(), on = (t, n, f, more) => t.addEventListener(n, f, { signal: off.signal, ...more }), calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches, make = (tag, name, into) => { const e = document.createElement(tag); e.className = `mt-travelling-focus__${name}`; into?.append(e); return e; };
  root.classList.add('is-framed'); const cells = [...root.querySelectorAll('.mt-travelling-focus__cell')], name = root.querySelector('[name="name"]'), day = root.querySelector('[name="day"]'), many = root.querySelector('[name="many"]'), send = root.querySelector('.is-send'), word = send.querySelector('[data-text]'), said = root.querySelector('.mt-travelling-focus__said'), sample = cells[1]; if (!day.dataset.set) { day.dataset.set = '1'; day.value = 'Friday'; }
  // the frame lies above everything, also above menus that stick and pop-ups: it is in the browser's top layer
  const layer = make('div', 'layer', root), way = make('div', 'way', layer), frames = [0, 1, 2, 3].map((i) => { const f = make('div', `frame${i ? ' is-ghost' : ''}`, i ? way : layer); for (let k = 0; k < 4; k++) f.append(document.createElement('i')); return f; }), box = make('div', 'box', layer), why = make('p', 'why', layer);
  layer.setAttribute('aria-hidden', 'true'); const lift = () => { try { layer.popover = 'manual'; if (layer.matches(':popover-open')) layer.hidePopover(); layer.showPopover(); } catch { /* an older browser: the layer is fixed with a very high z-index */ } };
  let held = null, now = null, from = null, t0 = 0, raf = 0, mouse = false, dead = false, begun = false, plain = null, wrong = null, W = 0, H = 0, tour = 0; const timers = new Set(), later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); if (!dead) f(); }, ms); timers.add(t); return t; };

  // ---- where the frame has to be
  function goal(t) { const own = t.closest?.('[data-frame]'), see = own || (t.matches('input[type="checkbox"], input[type="radio"], input[type="file"]') && t.labels?.[0]) || t, b = see.getBoundingClientRect(), z = layer.getBoundingClientRect(), air = own ? -Math.min(Number(own.dataset.frame) || 0, b.width * 0.06, b.height * 0.07) : 9 + Number(o.thick) * 0.6; return { x: b.left - z.left - air, y: b.top - z.top - air, w: b.width + 2 * air, h: b.height + 2 * air }; }
  function put(f, r, thick) { const leg = Math.min(Math.max(thick * 4.4, 22), r.w * 0.42, r.h * 0.42), c = f.children; f.style.setProperty('--leg', `${leg.toFixed(1)}px`); c[0].style.transform = `translate(${r.x}px,${r.y}px)`; c[1].style.transform = `translate(${r.x + r.w}px,${r.y}px) scaleX(-1)`; c[2].style.transform = `translate(${r.x + r.w}px,${r.y + r.h}px) scale(-1)`; c[3].style.transform = `translate(${r.x}px,${r.y + r.h}px) scaleY(-1)`; }
  /** On the way from a to b: a curve, wide open in the middle. */
  function between(a, b, t) { const e = t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2, ax = a.x + a.w / 2, ay = a.y + a.h / 2, bx = b.x + b.w / 2, by = b.y + b.h / 2, dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 1, arc = Math.sin(Math.PI * e) * Math.min(d * 0.10, 44) * a.side, open = Math.sin(Math.PI * e) * Math.min(26, d * 0.1), w = lerp(a.w, b.w, e) + open * 2, h = lerp(a.h, b.h, e) + open * 2; return { x: lerp(ax, bx, e) + (dy / d) * arc - w / 2, y: lerp(ay, by, e) - (dx / d) * arc - h / 2, w, h }; }
  /** The pale frames, all at once: for a page without movement and after a change of the settings. */
  function trail(a, b) { if (o.trail === 'None' || far(a, b) < 90) return; STOPS.forEach((s, i) => { const g = frames[i + 1]; g.at = 1; put(g, between(a, b, s), Number(o.thick) || 9); g.style.opacity = PALE[i]; }); }
  const far = (a, b) => Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2);

  function frame(time) {
    raf = 0; if (dead || !held) return; if (!held.isConnected) { leave(); return; } const to = goal(held), T = clamp(Number(o.time) || 170, 40, 900), t = calm() || !from ? 1 : (time - t0) / T, thick = Number(o.thick) || 9;
    if (t < 1) { now = between(from, to, clamp(t, 0, 1)); STOPS.forEach((s, i) => { if (t >= s && !frames[i + 1].at && o.trail !== 'None' && far(from, to) > 90) { const g = frames[i + 1]; g.at = 1; put(g, between(from, to, s), thick); g.style.opacity = PALE[i]; } }); }
    else { const u = calm() || !from ? 1 : (time - t0 - T) / 190, k = u < 1 ? -7 * Math.exp(-4.2 * u) * Math.cos(8.5 * u) * (1 - u) : 0; now = { x: to.x - k, y: to.y - k, w: to.w + 2 * k, h: to.h + 2 * k }; if (from && u >= 0 && !frames[0].locked) { frames[0].locked = true; if (!calm()) for (const c of frames[0].children) c.animate([{ filter: 'brightness(3) saturate(0)' }, { filter: 'brightness(1)' }], { duration: 170, easing: 'ease-out' }); if (o.trail === 'Fades') later(pale, 240); } if (u >= 1) from = null; }
    put(frames[0], now, thick); frames[0].classList.add('is-on'); error(); if (from) wake();
  }
  const wake = () => { if (!raf && !dead) raf = requestAnimationFrame(frame); }, pale = () => { for (const g of frames.slice(1)) { g.style.opacity = 0; g.at = 0; } };
  /** The frame goes to a thing; everything else in this form goes out of focus. */
  function go(t) {
    if (!t) return; const first = !held; if (first) lift(); else if (t.closest('dialog[open], [popover]')) lift(); pale(); if (plain) plain[0].style.outline = plain[1]; plain = null; if (!t.closest('[data-frame]')) { plain = [t, t.style.outline]; t.style.outline = 'none'; }
    if (wrong && wrong !== t.closest('[data-frame]')) wrong = null; held = t; from = now && !first ? { ...now } : (() => { const b = goal(t); return { x: b.x - 90, y: b.y - 70, w: b.w + 180, h: b.h + 140 }; })(); const to = goal(t), m = root.getBoundingClientRect(), z = layer.getBoundingClientRect(), dx = to.x + to.w / 2 - from.x - from.w / 2, dy = to.y + to.h / 2 - from.y - from.h / 2; from.side = dy * (m.left + m.width / 2 - z.left - from.x - from.w / 2) - dx * (m.top + m.height / 2 - z.top - from.y - from.h / 2) > 0 ? 1 : -1; // the curve bends towards the middle
    way.style.clipPath = `path(evenodd, "M-9999 -9999H9999V9999H-9999ZM${to.x} ${to.y}h${to.w}v${to.h}h${-to.w}Z")`; frames[0].locked = false; if (calm() && !first) trail(from, to); t0 = performance.now(); sharp(t.closest('[data-frame]')); wake();
  }
  function sharp(cell) { const mine = cell && root.contains(cell); root.classList.toggle('is-racked', !!mine); if (!mine) { for (const c of cells) c.classList.remove('is-away'); return; } const a = cell.getBoundingClientRect(), all = Math.hypot(W, H) * 0.5 || 1; for (const c of cells) { const b = c.getBoundingClientRect(); c.classList.toggle('is-away', c !== cell); c.style.setProperty('--far', clamp(0.55 + Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) / all * 0.5, 0.55, 1.1).toFixed(2)); } }
  function leave() { held = null; now = null; from = null; wrong = null; if (plain) plain[0].style.outline = plain[1]; plain = null; frames[0].classList.remove('is-on'); pale(); sharp(null); error(); try { layer.hidePopover(); } catch { /* it was not lifted */ } }

  // ---- nothing may lie over it: the page moves first
  function clear(t) {
    const high = innerHeight, own = t.closest('[data-frame]') || t, whole = own.getBoundingClientRect(); let b = whole; if (!b.width) return; let top = 0, low = high;
    for (const x of [b.left + 3, b.left + b.width / 2, b.right - 3]) for (const y of [b.top + 2, b.top + b.height / 2, b.bottom - 2, 2, high - 3]) { if (x < 0 || y < 0 || x > innerWidth || y > high) continue; let e = document.elementFromPoint(x, y); if (!e || own.contains(e) || e.contains(own)) continue; while (e && !/fixed|sticky/.test(getComputedStyle(e).position)) e = e.parentElement; if (!e || e.contains(t)) continue; const r = e.getBoundingClientRect(); if (r.top + r.height / 2 < high / 2) top = Math.max(top, r.bottom); else low = Math.min(low, r.top); }
    if (whole.height > low - top) b = t.getBoundingClientRect(); if (b.height > low - top) return;
    const air = Math.min(30, Math.max(0, (low - top - b.height) / 2)), d = b.top < top + air && top > 0 ? b.top - top - air : b.bottom > low - air && low < high ? Math.min(b.bottom - low + air, b.top - top - air) : 0; if (Math.abs(d) > 1) scrollBy({ top: d, behavior: 'instant' });
  }

  // ---- the reason, when something is wrong
  function error() { const show = !!wrong && !!held && !!now && (!from || frames[0].locked); box.classList.toggle('is-on', show); why.classList.toggle('is-on', show); if (!show) return; Object.assign(box.style, { width: `${now.w}px`, height: `${now.h}px`, transform: `translate(${now.x}px,${now.y}px)` }); if (why.textContent !== wrong.dataset.why) why.textContent = wrong.dataset.why; const below = now.y + now.h + why.offsetHeight < innerHeight; why.style.transform = `translate(${clamp(now.x, 0, Math.max(0, innerWidth - why.offsetWidth))}px,${below ? now.y + now.h - Number(o.thick) : now.y - why.offsetHeight + Number(o.thick)}px)`; }
  function post(e) {
    e?.preventDefault(); stop(); const bad = cells.find((c) => c.querySelector('input:invalid, select:invalid')); for (const c of cells) c.querySelector('input, select')?.removeAttribute('aria-invalid');
    if (bad) { const f = bad.querySelector('input:invalid, select:invalid'); mouse = false; f.setAttribute('aria-invalid', 'true'); said.textContent = bad.dataset.why || ''; f.focus({ preventScroll: true }); wrong = bad; go(f); return; }
    wrong = null; const data = Object.fromEntries(new FormData(root)); root.dispatchEvent(new CustomEvent('matter:send', { bubbles: true, detail: data })); if (root.getAttribute('action')) { root.submit(); return; } const was = word.textContent; if (send.dataset.was) return; send.dataset.was = was; said.textContent = 'Done.'; word.textContent = 'Done.'; fit(); later(() => { word.textContent = send.dataset.was; delete send.dataset.was; fit(); }, 1900);
  }

  // ---- the letters always fill their field
  const pen = document.createElement('canvas').getContext('2d');
  function fit() { const q = getComputedStyle(root); W = parseFloat(q.width) || 0; H = parseFloat(q.height) || 0; if (!W) return; pen.font = '900 100px "Hubot Sans", sans-serif'; for (const [e, text, tall] of [[name, name.value || name.placeholder, 0.60], [day, day.value, 0.60], [many, '0', 0.86], [word, word.textContent, 0.86]]) { const cell = e.closest('.mt-travelling-focus__cell'), hole = cell.querySelector('.mt-travelling-focus__in'), w = hole.clientWidth - (e === many ? hole.clientWidth * 0.3 : 0), t = text || ' ', wide = (pen.measureText(t).width / 100) - 0.045 * t.length + 0.07; e.style.setProperty('--size', `${Math.max(14, Math.min((w / wide) * 0.985, hole.clientHeight * tall)).toFixed(1)}px`); } }
  function settings() { root.style.setProperty('--soft', `${(clamp(Number(o.blur) || 0, 0, 100) / 100 * Math.max(3, Math.min(W / 170, 9))).toFixed(2)}px`); }

  // ---- keyboard and mouse
  const stop = () => { clearTimeout(tour); timers.delete(tour); };
  on(document, 'keydown', (e) => { if (e.key === 'Tab' || e.key.startsWith('Arrow') || e.key === 'Enter' || e.key === ' ') { mouse = false; stop(); const a = document.activeElement; if (e.key !== 'Tab' && a && a !== document.body && a !== held && mine(a)) go(a); } if (e.key === 'Enter' && e.target.matches?.('input') && root.contains(e.target)) post(e); }, { capture: true });
  on(document, 'pointerdown', () => { mouse = true; stop(); if (held) leave(); }, { capture: true });
  const mine = (t) => t instanceof Element && t !== document.body && t !== document.documentElement && !t.closest('[data-no-frame]');
  on(document, 'focusin', (e) => { const t = e.target; if (mouse || !mine(t) || t === held) return; requestAnimationFrame(() => { if (dead || mouse || document.activeElement !== t) return; clear(t); go(t); }); });
  on(document, 'focusout', (e) => { if (!e.relatedTarget && document.hasFocus() && held === e.target) later(() => { if (held === e.target && document.activeElement === document.body) leave(); }, 60); });
  const follow = () => { if (held) { if (!from) { pale(); } wake(); } }; on(document, 'scroll', follow, { capture: true, passive: true }); on(window, 'resize', follow);
  on(root, 'submit', (e) => e.preventDefault()); on(send, 'click', post);
  on(root, 'input', (e) => { if (wrong?.contains(e.target) && e.target.validity.valid) { wrong = null; e.target.removeAttribute('aria-invalid'); said.textContent = ''; error(); } fit(); });
  for (const b of root.querySelectorAll('[data-step]')) on(b, 'click', () => { if (b.dataset.step > 0) many.stepUp(); else many.stepDown(); });

  /** Shows itself once: from the name to the day. It takes nobody's keyboard away. */
  function show(all) { stop(); leave(); if (calm() || !all) { go(cells[0]); now = goal(cells[0]); go(sample); from = null; wake(); return; } go(cells[0]); tour = later(() => go(sample), 430); }
  function begin(all) { if (!root.clientWidth) return; begun = true; fit(); settings(); if (held) sharp(held.closest('[data-frame]')); else show(all); }
  const size = new ResizeObserver(() => { if (!begun) return; fit(); settings(); sharp(held?.closest('[data-frame]')); from = null; pale(); wake(); }), sight = new IntersectionObserver(([e]) => { if (e.isIntersecting && !begun) begin(true); }); size.observe(root); sight.observe(root);
  const heard = new MutationObserver(() => fit()); heard.observe(word, { childList: true, characterData: true, subtree: true }); if (document.fonts) { document.fonts.load('900 100px "Hubot Sans"').then(() => { if (!dead && begun) fit(); }, () => {}); on(document.fonts, 'loadingdone', () => { if (begun) fit(); }); }

  return {
    update(more) { const was = o.trail; o = { ...o, ...more }; if (!begun) return; settings(); if (was !== o.trail && held && root.contains(held)) { pale(); if (o.trail === 'Stays') { now = goal(cells[0]); go(held); } else if (o.trail === 'Fades' && !calm()) { now = goal(cells[0]); go(held); } } wake(); },
    replay() { if (!begun) return; const order = [cells[0], cells[1], cells[2], cells[3], cells[4], sample]; stop(); leave(); if (calm()) { begin(false); return; } let i = 0; const next = () => { go(order[i]); i += 1; if (i < order.length) tour = later(next, 420); }; next(); },
    destroy() { dead = true; off.abort(); size.disconnect(); sight.disconnect(); heard.disconnect(); cancelAnimationFrame(raf); for (const t of timers) clearTimeout(t); if (plain) plain[0].style.outline = plain[1]; if (send.dataset.was) { word.textContent = send.dataset.was; delete send.dataset.was; } layer.remove(); root.classList.remove('is-racked', 'is-framed'); root.style.removeProperty('--soft'); for (const c of cells) { c.classList.remove('is-away'); c.style.removeProperty('--far'); } for (const e of [name, day, many, word]) e.style.removeProperty('--size'); },
  };
}
