import { parts, places, tell } from 'keys';

/** `to` gives a place its address: { to: (place) => `/${place.id}` }. */
export function mount(root, options = {}) {
  let o = { places: '', now: '', words: true, to: (p) => `#${p.id}`, ...options }; const list = root.querySelector('ul'), off = new AbortController(), c = 'mt-bottom-bar__';
  function draw() { root.toggleAttribute('data-words', !!o.words); list.replaceChildren(...places(String(o.places).replaceAll(';', ',')).flatMap((g) => g.places).slice(0, 5).map((p) => { return parts('li', {}, p.mark === 'plus' ? parts('button', { class: `${c}new`, type: 'button', 'data-name': p.name, svg: p.sign }, parts('span', {}, p.name)) : parts('a', { class: `${c}place`, href: o.to(p), 'data-name': p.name, 'aria-current': p.name === o.now ? 'page' : null, svg: p.sign }, parts('span', {}, p.name), p.count && parts('em', {}, p.count))); })); }
  list.addEventListener('click', (e) => { const el = e.target.closest('a, button'); if (!el) return; if (el.matches('button')) { tell(root, el.dataset.name); return; } if (el.getAttribute('href').startsWith('#')) e.preventDefault(); const had = el === document.activeElement; o.now = el.dataset.name; draw(); if (had) list.querySelector('[aria-current]')?.focus({ preventScroll: true }); tell(root, o.now, { now: o.now }); }, { signal: off.signal });
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); list.replaceChildren(); } };
}
