import { menu, readMenu, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { items: '', side: 'left', open: false, ...options }, items = readMenu(o.items), list = null; const key = root.querySelector('.mt-menu__key'), off = new AbortController(), on = { signal: off.signal };
  function open(own, last) {
    if (list || !items.length) return; key.dataset.down = ''; key.setAttribute('aria-expanded', 'true');
    list = menu(root, items, key, { align: o.side === 'right' ? 'end' : 'start', label: key.textContent.trim(), own, last, pick: (i) => tell(root, i.name), closed() { list = null; delete key.dataset.down; key.setAttribute('aria-expanded', 'false'); } });
  }
  key.addEventListener('click', () => (list ? list.close() : open()), on); key.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(false, e.key === 'ArrowUp'); } }, on);
  if (o.open) open(true);
  return { update(next) { const was = list; o = { ...o, ...next }; list?.close(); if ('items' in next) items = readMenu(o.items); if ('open' in next ? o.open : was) open(true); }, destroy() { list?.close(); off.abort(); } };
}
