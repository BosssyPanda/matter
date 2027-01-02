/** How bright a colour is (0 to 1); a paper that is never darker than `m`; an ink that can be read on `b`. */
const shade = (h) => { const [r, g, b] = [1, 3, 5].map((i) => (parseInt(String(h).slice(i, i + 2), 16) / 255) ** 2.2); return .21 * r + .72 * g + .07 * b; };
const lift = (h, m) => { let c = [1, 3, 5].map((i) => parseInt(String(h).slice(i, i + 2), 16)), x = h; for (let i = 0; i < 20 && shade(x) < m; i++) { c = c.map((v) => v + (255 - v) * .12); x = `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`; } return x; };
const apart = (a, b, dark = '#121212', light = '#fafafa') => { const x = shade(a), y = shade(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) >= 4.5 ? a : y > .18 ? dark : light; };

/** The letters one by one, each a little crooked in its own way. The headline itself stays in the page for everybody who reads with their ears. */
function paint(root, $) {
  const title = $('title'), box = $('letters'), lean = [-1, .7, -.4, 1, .3, -.8, .55, -.25, .9, -.6];
  // Safari works an SVG filter out on the processor, many seconds for this one. There the clay is shaded with two soft shadows that fall into each letter.
  const soft = 'GestureEvent' in window; if (soft) { root.dataset.soft = ''; box.style.filter = 'none'; }
  let drawn = '', frame = 0;
  const plate = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
  function shade() {
    frame = 0; const s = getComputedStyle(box), em = parseFloat(s.fontSize) || 100, font = s.fontWeight + ' ' + em + 'px ' + s.fontFamily, now = [font, s.color, box.dataset.t, s.textTransform].join(); if (now === drawn) return; drawn = now;
    const k = Math.min(2, devicePixelRatio || 1), pad = em * .3;
    for (const b of box.querySelectorAll('b')) {
      const wide = Math.ceil((b.offsetWidth + pad * 2) * k), high = Math.ceil((b.offsetHeight + pad * 2) * k), ch = s.textTransform === 'uppercase' ? b.dataset.c.toUpperCase() : b.dataset.c; if (wide < 2 || high < 2 || wide > 4000) continue;
      const [c, x] = plate(wide, high), [hole, hx] = plate(wide, high), [top, tx] = plate(wide, high), put = (g) => { g.font = font.replace(em + 'px', em * k + 'px'); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(ch, wide / 2, pad * k + b.offsetHeight * k * .5 + em * k * .34); };
      hx.fillStyle = '#000'; hx.fillRect(0, 0, wide, high); hx.globalCompositeOperation = 'destination-out'; put(hx);
      tx.fillStyle = s.color; put(tx); tx.globalCompositeOperation = 'source-atop';
      for (const [ink, by, dx, dy] of [['rgb(84 24 10 / .62)', .17, -.055, -.085], ['rgb(84 24 10 / .5)', .05, -.018, -.026], ['rgb(255 255 255 / .8)', .09, .03, .04]]) { tx.shadowColor = ink; tx.shadowBlur = em * k * by; tx.shadowOffsetX = em * k * dx; tx.shadowOffsetY = em * k * dy; tx.drawImage(hole, 0, 0); }
      x.shadowColor = 'rgb(60 7 22 / .62)'; x.shadowBlur = em * k * .1; x.shadowOffsetX = em * k * .045; x.shadowOffsetY = em * k * .06; x.drawImage(top, 0, 0);
      c.style.cssText = 'position:absolute;left:' + -pad + 'px;top:' + -pad + 'px;width:' + wide / k + 'px;height:' + high / k + 'px;max-width:none;pointer-events:none'; b.querySelector('canvas')?.remove(); b.append(c);
    }
  }
  const later = () => { if (soft && !frame) frame = requestAnimationFrame(shade); };
  function set() { const t = title.textContent.trim(); if (box.dataset.t === t) return later(); box.dataset.t = t; drawn = ''; box.replaceChildren(); let n = 0; for (const word of t.split(/\s+/)) { const w = document.createElement('span'); for (const ch of word) { const b = document.createElement('b'); b.textContent = ch; b.dataset.c = ch; b.style.setProperty('--l', lean[n % 10]); b.style.setProperty('--y', lean[(n * 7 + 3) % 10]); n++; w.append(b); } box.append(w, ' '); } later(); }
  const size = soft ? new ResizeObserver(later) : null; size?.observe(root); if (soft) document.fonts?.ready.then(() => { drawn = ''; later(); });
  set(); return { light: later, update() { set(); requestAnimationFrame(set); }, destroy() { cancelAnimationFrame(frame); size?.disconnect(); delete root.dataset.soft; box.replaceChildren(); delete box.dataset.t; } };
}

/** The same lamp in every style. Its switch, its dimmer and the three bulbs work; the light they give goes to the stylesheet as --lv (0 to 1) and --tint, and to paint() above where there is one. */
const BULBS = [[1, .73, .42], [.9, .96, 1], [1, .22, .13]];

export function mount(root, options = {}) {
  let o = { ...options }, lv = 0, to = 0, from = 0, t0 = 0, frame = 0, orders = 0, mix = BULBS[0], mixTo = BULBS[0], mixFrom = BULBS[0];
  const c = '.mt-clay__', $ = (s) => root.querySelector(c + s), sw = $('sw input'), dim = $('dim input'), bulbs = [...root.querySelectorAll(`${c}bulb input`)], stop = new AbortController(), on = (el, t, f) => el?.addEventListener(t, f, { signal: stop.signal }), still = matchMedia('(prefers-reduced-motion: reduce)');
  const fit = () => { const t = $('title').textContent.trim(), long = Math.max(1, ...t.split(/\s+/).map((w) => w.length)); root.style.setProperty('--fit', Math.min(1, (13 / Math.max(13, t.length)) ** .6, 7 / Math.max(7, long)).toFixed(3)); }; fit(); // long headlines are set smaller
  const art = paint(root, $, () => o);
  function lit() { const hex = `rgb(${mix.map((v) => Math.round(255 * v ** .6)).join(' ')})`; root.style.setProperty('--lv', lv.toFixed(3)); root.style.setProperty('--tint', hex); art?.light?.(lv, mix, hex); }
  function step(now) { const t = Math.min(1, (now - t0) / 460), e = to > from ? 1 - (1 - t) ** 3 * Math.cos(t * 9) : 1 - (1 - t) ** 4; lv = Math.max(0, from + (to - from) * e); mix = mixFrom.map((v, i) => v + (mixTo[i] - v) * Math.min(1, t * 1.6)); lit(); frame = t < 1 ? requestAnimationFrame(step) : 0; }
  function go(quick) { // a filament needs a moment: it swells past its mark and settles
    const next = sw.checked ? .12 + .88 * dim.value / 100 : 0, tint = BULBS[bulbs.findIndex((b) => b.checked)] ?? BULBS[0]; root.toggleAttribute('data-off', !sw.checked); root.style.setProperty('--d', dim.value / 100); cancelAnimationFrame(frame); to = next; mixTo = tint;
    if (quick || still.matches) { lv = next; mix = tint; lit(); return; } from = lv; mixFrom = mix; t0 = performance.now(); frame = requestAnimationFrame(step);
  }
  on(sw, 'change', () => go()); on(dim, 'input', () => { if (!sw.checked) sw.checked = true; go(true); }); bulbs.forEach((b) => on(b, 'change', () => { sw.checked = true; go(); }));
  on($('action'), 'click', () => { orders++; $('said').textContent = orders === 1 ? 'One lamp is in the basket.' : `${orders} lamps are in the basket.`; });
  on($('nav'), 'click', (e) => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); for (const x of $('nav').querySelectorAll('a')) if (x === a) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); });
  const press = $('lamp'); on(press, 'click', () => { sw.checked = !sw.checked; go(); }); // the lamp itself is a switch for the hand
  go(true);
  return { update(next) { o = { ...o, ...next }; fit(); art?.update?.(o); lit(); requestAnimationFrame(fit); }, destroy() { stop.abort(); cancelAnimationFrame(frame); art?.destroy?.(); for (const k of ['--lv', '--tint', '--d', '--fit']) root.style.removeProperty(k); if (!root.getAttribute('style')) root.removeAttribute('style'); root.removeAttribute('data-off'); $('said').textContent = ''; } };
}
