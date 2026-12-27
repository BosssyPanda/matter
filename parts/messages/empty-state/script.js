import { tell } from 'keys';

const SIGNS = { Order: '{{icon:vase}}', Search: '{{icon:search}}', Picture: '{{icon:image}}', Message: '{{icon:chat}}', Person: '{{icon:user}}', Shelf: '{{icon:box}}' };
export function mount(root, options = {}) {
  let o = { sign: 'Order', ...options }; const hole = root.querySelector('[data-main]'), off = new AbortController();
  for (const k of root.querySelectorAll('.mt-empty-state__key')) k.addEventListener('click', () => tell(root, k.textContent), { signal: off.signal });
  const draw = () => { hole.innerHTML = SIGNS[o.sign] ?? SIGNS.Order; }; draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); } };
}
