import { menu, parts, readMenu, rove, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { rows: '', items: '', open: false, ...options }, items = readMenu(o.items), list = null, timer = 0; const box = root.querySelector('.mt-right-click-menu__things'), off = new AbortController(), on = { signal: off.signal };
  function build() { list?.close(); box.replaceChildren(...String(o.rows).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12).map((s, i) => { const [name, more] = s.split('/').map((x) => x.trim()); return parts('li', { class: 'mt-right-click-menu__thing', tabindex: i ? -1 : 0, 'aria-haspopup': 'menu', 'data-name': name }, parts('span', {}, name), more && parts('small', {}, more)); })); }
  function open(thing, at, own) {
    list?.close(); if (!thing || !items.length) return; thing.dataset.open = ''; if (!own) thing.focus({ preventScroll: true });
    list = menu(root, items, at, { label: thing.dataset.name, own, pick: (i) => tell(root, `${i.name}: ${thing.dataset.name}`), closed() { list = null; delete thing.dataset.open; } });
  }
  const show = () => { const t = box.children[Math.min(1, box.children.length - 1)]; if (!t) return; const r = t.getBoundingClientRect(); open(t, { x: r.left + r.width * .42, y: r.top + r.height * .62 }, true); };
  box.addEventListener('contextmenu', (e) => { const t = e.target.closest('li'); if (!t) return; e.preventDefault(); const r = t.getBoundingClientRect(), byKey = !e.clientX && !e.clientY; open(t, byKey ? { x: r.left + 24, y: r.bottom - 8 } : { x: e.clientX, y: e.clientY }); }, on);
  box.addEventListener('keydown', (e) => { const t = e.target.closest('li'); if (!t || !(e.key === 'Enter' || e.key === ' ' || e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10'))) return; e.preventDefault(); const r = t.getBoundingClientRect(); open(t, { x: r.left + 24, y: r.bottom - 8 }); }, on);
  box.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'touch') return; const t = e.target.closest('li'), at = { x: e.clientX, y: e.clientY }; clearTimeout(timer); timer = setTimeout(() => open(t, at), 480); }, on); for (const t of ['pointerup', 'pointermove', 'pointercancel']) box.addEventListener(t, () => clearTimeout(timer), on);
  rove(box, 'li', { way: 'down', signal: off.signal }); build(); if (o.open) show();
  return { update(next) { const was = list; o = { ...o, ...next }; list?.close(); if ('items' in next) items = readMenu(o.items); if ('rows' in next) build(); if ('open' in next ? o.open : was) show(); }, destroy() { clearTimeout(timer); list?.close(); off.abort(); box.replaceChildren(); } };
}
