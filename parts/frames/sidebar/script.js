import { float, parts, places, tell, unit } from 'keys';

/** `to` gives a place its address: { to: (place) => `/${place.id}` }. Without it nothing is left, the event mt-change says where to go. */
export function mount(root, options = {}) {
  let o = { groups: '', now: '', folded: false, to: (p) => `#${p.id}`, ...options }, tip = null; const box = root.querySelector('.mt-sidebar__places'), fold = root.querySelector('.mt-sidebar__fold'), note = root.querySelector('.mt-sidebar__tip'), letter = root.querySelector('.mt-sidebar__letter'), off = new AbortController(), on = { signal: off.signal }, c = 'mt-sidebar__';
  const mark = () => { for (const a of box.querySelectorAll('a')) if (a.dataset.name === o.now) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); };
  const draw = () => { box.replaceChildren(...places(o.groups).flatMap((g) => [parts('h3', { class: `${c}group` }, g.name), parts('ul', { class: `${c}list`, 'aria-label': g.name || null }, ...g.places.map((p) => parts('li', {}, parts('a', { class: `${c}place`, href: o.to(p), 'data-name': p.name, svg: p.sign }, parts('span', {}, p.name), p.count && parts('em', {}, p.count)))))])); mark(); };
  const show = () => { root.toggleAttribute('data-folded', !!o.folded); fold.setAttribute('aria-expanded', String(!o.folded)); fold.setAttribute('aria-label', o.folded ? 'Signs and names' : 'Signs only'); letter.textContent = root.querySelector('[data-text="person"]').textContent.trim().charAt(0).toUpperCase(); };
  const away = () => { tip?.close(); tip = null; }, name = (e) => { const a = e.target.closest?.(`.${c}place`); away(); if (!a || !o.folded || (e.type === 'focusin' && !a.matches(':focus-visible'))) return; const n = a.querySelector('em')?.textContent; note.textContent = n ? `${a.dataset.name}, ${n}` : a.dataset.name; tip = float(a, note, { side: 'right', align: 'centre', gap: 14 * unit(root), signal: off.signal }); };
  fold.addEventListener('click', () => { o.folded = !o.folded; away(); show(); tell(root, o.folded ? 'folded' : 'open', { folded: o.folded }); }, on);
  root.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a) return; if (a.getAttribute('href').startsWith('#')) e.preventDefault(); if (!a.dataset.name) { tell(root, 'you'); return; } o.now = a.dataset.name; mark(); tell(root, o.now, { now: o.now }); }, on);
  for (const t of ['pointerover', 'focusin']) box.addEventListener(t, name, on); for (const t of ['pointerleave', 'focusout', 'scroll']) box.addEventListener(t, away, on);
  draw(); show(); return { update(next) { o = { ...o, ...next }; away(); draw(); show(); }, destroy() { away(); off.abort(); box.replaceChildren(); } };
}
