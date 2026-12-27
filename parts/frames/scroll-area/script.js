import { calm, drag, parts, unit } from 'keys';

/** Your own content goes into the element with the class "__view". */
export function mount(root, options = {}) {
  let o = { items: '', tall: 7, shade: 70, runner: 'Ivory', ...options }, frame = 0, from = 0, held = 0; const $ = (s) => root.querySelector(`.mt-scroll-area__${s}`), view = $('view'), rail = $('rail'), runner = $('runner'), [top, bottom] = root.querySelectorAll('.mt-scroll-area__edge'), off = new AbortController(), on = { signal: off.signal };
  const room = () => view.scrollHeight - view.clientHeight, way = () => rail.clientHeight - runner.offsetHeight;
  function show() { frame = 0; const r = room(), u = unit(root); rail.hidden = r < 2; if (r >= 2) { runner.style.height = `${Math.max(38 * u, (rail.clientHeight * view.clientHeight) / view.scrollHeight)}px`; runner.style.transform = `translateY(${(way() * view.scrollTop) / r}px)`; } top.style.setProperty('--more', Math.min(1, view.scrollTop / (50 * u))); bottom.style.setProperty('--more', r < 2 ? 0 : Math.min(1, (r - view.scrollTop) / (50 * u))); }
  const soon = () => { if (!frame) frame = requestAnimationFrame(show); };
  function draw() { root.style.setProperty('--rows', Math.round(o.tall)); root.style.setProperty('--shade', o.shade / 100); runner.dataset.tone = o.runner; $('list').replaceChildren(...String(o.items).split(';').map((s) => s.trim()).filter(Boolean).map((s) => { const i = s.lastIndexOf(','); return parts('li', {}, parts('b', {}, i < 0 ? s : s.slice(0, i).trim()), i >= 0 && parts('span', {}, s.slice(i + 1).trim())); })); show(); }
  drag(runner, { signal: off.signal, start: () => { from = view.scrollTop; held = 1; runner.dataset.held = ''; }, move: (_, dy) => { view.scrollTop = from + (dy / Math.max(1, way())) * room(); }, end: () => { runner.removeAttribute('data-held'); setTimeout(() => { held = 0; }); } });
  rail.addEventListener('click', (e) => { if (held || e.target === runner) return; const r = runner.getBoundingClientRect(); view.scrollBy({ top: (e.clientY < r.top ? -1 : 1) * view.clientHeight * 0.9, behavior: calm() ? 'auto' : 'smooth' }); }, on);
  view.addEventListener('scroll', soon, { ...on, passive: true }); const eye = new ResizeObserver(soon); eye.observe(view); eye.observe($('list')); draw();
  return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { cancelAnimationFrame(frame); eye.disconnect(); off.abort(); $('list').replaceChildren(); } };
}
