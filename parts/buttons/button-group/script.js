import { menu, readMenu, parts, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { keys: 'Add order', more: '', open: false, ...options }, list = null; const off = new AbortController();
  const arrow = () => root.querySelector('[data-more]');
  function open(own) {
    const key = arrow(); if (!key || list) return; key.dataset.down = ''; key.setAttribute('aria-expanded', 'true');
    list = menu(root, readMenu(o.more), key, { align: 'end', label: 'More ways', own, pick: (i) => tell(root, i.name), closed() { list = null; delete key.dataset.down; key.setAttribute('aria-expanded', 'false'); } });
  }
  function build() {
    list?.close(); const names = String(o.keys).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8);
    root.replaceChildren(...(names.length ? names : ['Add']).map((n) => parts('button', { class: 'mt-button-group__key', type: 'button', onclick: () => tell(root, n) }, n)));
    if (String(o.more).trim()) root.append(parts('button', { class: 'mt-button-group__key', type: 'button', 'data-more': true, 'aria-label': 'More ways', 'aria-haspopup': 'menu', 'aria-expanded': 'false', svg: '{{icon:down}}', onclick: () => (list ? list.close() : open()), onkeydown: (e) => { if (e.key === 'ArrowDown') { e.preventDefault(); open(); } } }));
  }
  build(); if (o.open) open(true);
  return { update(next) { o = { ...o, ...next }; const was = list; if ('keys' in next || 'more' in next) build(); if ('open' in next ? o.open : was) open(true); else list?.close(); }, destroy() { list?.close(); off.abort(); root.replaceChildren(); } };
}
