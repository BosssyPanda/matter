import { menu, parts, readMenu, rove, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { menus: '', open: 0, ...options }, all = [], list = null, now = null; const bar = root.querySelector('.mt-menu-bar__words'), off = new AbortController(), on = { signal: off.signal };
  function open(word, { own, last } = {}) {
    if (!word || now === word) return; list?.close(); const m = all[[...bar.children].indexOf(word)]; now = word; word.setAttribute('aria-expanded', 'true');
    list = menu(root, m.items ?? [{ name: 'Nothing here', off: true }], word, { label: m.name, own, last, pick: (i) => tell(root, `${m.name}: ${i.name}`), across: (d) => { const w = [...bar.children], to = w[(w.indexOf(word) + d + w.length) % w.length]; list.close(); to.focus(); open(to); }, closed() { list = null; now = null; word.setAttribute('aria-expanded', 'false'); } });
  }
  function build() { list?.close(); all = readMenu(o.menus).filter((m) => m !== '-').slice(0, 8); bar.replaceChildren(...all.map((m, i) => parts('button', { class: 'mt-menu-bar__word', type: 'button', role: 'menuitem', tabindex: i ? -1 : 0, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, m.name))); }
  const at = (e) => e.target.closest('.mt-menu-bar__word');
  bar.addEventListener('click', (e) => { const w = at(e); if (!w) return; if (now === w) list.close(); else open(w); }, on); bar.addEventListener('pointerover', (e) => { const w = at(e); if (w && now && now !== w && e.pointerType === 'mouse') open(w); }, on);
  bar.addEventListener('keydown', (e) => { const w = at(e); if (w && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); open(w, { last: e.key === 'ArrowUp' }); } }, on);
  rove(bar, '.mt-menu-bar__word', { way: 'across', signal: off.signal }); build(); if (o.open) open(bar.children[o.open - 1], { own: true });
  return { update(next) { const was = now ? [...bar.children].indexOf(now) + 1 : 0; o = { ...o, ...next }; list?.close(); if ('menus' in next) build(); const n = 'open' in next ? o.open : was; if (n) open(bar.children[n - 1], { own: true }); }, destroy() { list?.close(); off.abort(); bar.replaceChildren(); } };
}
