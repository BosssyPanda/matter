import { calm, names, parts, tell, unit } from 'keys';

/** On your own page: { from: 'article h2, article h3' }. Then the list is made from these headings and the sample text goes. */
export function mount(root, options = {}) {
  let o = { parts: '', side: 'Right', from: '', ...options }, heads = [], at = -1, frame = 0, held = 0; const c = 'mt-on-this-page__', box = root.querySelector(`.${c}window`), list = root.querySelector('ol'), nav = root.querySelector('nav'), mark = root.querySelector(`.${c}mark`), off = new AbortController(), on = { signal: off.signal }, id = names('part');
  const own = () => (o.from ? [...root.getRootNode().querySelectorAll(o.from)].filter((h) => !root.contains(h)) : []), view = () => { if (!root.hasAttribute('data-alone')) return box; for (let n = heads[0]?.parentElement; n; n = n.parentElement) if (/auto|scroll/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight) return n; return document.scrollingElement; };
  function show(i) { if (i === at || !heads[i]) return; at = i; const all = [...list.querySelectorAll('a')]; all.forEach((a, k) => { if (k === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); const a = all[i].getBoundingClientRect(), n = nav.getBoundingClientRect(); mark.style.transform = `translateY(${a.top - n.top + (a.height - 26 * unit(root)) / 2}px)`; }
  /** The line you read at runs from the top of the window at the start to its bottom at the end: so every part gets its turn, the last one too. */
  function read() { frame = 0; if (performance.now() < held || !heads.length) return; const v = view(), page = v === document.scrollingElement, top = page ? 0 : v.getBoundingClientRect().top, tall = page ? innerHeight : v.clientHeight, line = top + tall * Math.min(1, v.scrollTop / Math.max(1, v.scrollHeight - tall)); let i = 0; heads.forEach((h, k) => { if (h.getBoundingClientRect().top <= line) i = k; }); show(i); }
  const soon = () => { if (!frame) frame = requestAnimationFrame(read); };
  function draw() {
    root.dataset.side = o.side; const mine = own(); root.toggleAttribute('data-alone', mine.length > 0); box.hidden = mine.length > 0; at = -1;
    if (mine.length) { heads = mine; heads.forEach((h, i) => { h.id ||= `${id}-${i}`; }); box.replaceChildren(); } else { const all = String(o.parts).split(';').map((s) => s.split(/:([\s\S]*)/).map((t) => (t ?? '').trim())).filter(([n]) => n); box.replaceChildren(...all.flatMap(([n, t = ''], i) => [parts('h3', { id: `${id}-${i}`, tabindex: '-1' }, n), parts('p', {}, t)])); heads = [...box.querySelectorAll('h3')]; }
    const first = Math.min(...heads.map((h) => Number(h.tagName[1]) || 3)); list.replaceChildren(...heads.map((h) => parts('li', {}, parts('a', { href: `#${h.id}`, 'data-deep': Number(h.tagName[1]) > first }, h.textContent.trim())))); read(); if (at < 0) show(0);
  }
  list.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a) return; e.preventDefault(); const i = [...list.querySelectorAll('a')].indexOf(a), h = heads[i], v = view(), page = v === document.scrollingElement; held = performance.now() + (calm() ? 0 : 700); show(i); v.scrollTo({ top: v.scrollTop + h.getBoundingClientRect().top - (page ? 0 : v.getBoundingClientRect().top) - 4, behavior: calm() ? 'auto' : 'smooth' }); if (!h.hasAttribute('tabindex')) h.tabIndex = -1; h.focus({ preventScroll: true }); tell(root, h.textContent.trim()); }, on);
  addEventListener('scroll', soon, { ...on, capture: true, passive: true }); const eye = new ResizeObserver(() => { const i = at; at = -1; show(i); }); eye.observe(nav);
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { cancelAnimationFrame(frame); eye.disconnect(); off.abort(); box.replaceChildren(); list.replaceChildren(); } };
}
