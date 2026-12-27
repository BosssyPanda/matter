import { menu, parts, readMenu, tell } from 'keys';

/** `more` is what the last key opens: "Duplicate, Move to: Kiln one / Kiln three, -, Delete!" (":" a second list, "-" a line, "!" red). Empty, the key goes. */
export function mount(root, options = {}) {
  let o = { path: '', state: '', more: 'Duplicate, Move to: Kiln one / Kiln three, -, Delete!', to: (n) => `#${n.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}`, ...options }, open = null; const path = root.querySelector('.mt-page-header__path'), state = root.querySelector('.mt-page-header__state'), more = root.querySelector('.mt-page-header__more'), off = new AbortController(), on = { signal: off.signal };
  function draw() {
    const all = String(o.path).split('/').map((s) => s.trim()).filter(Boolean), [, word, kind = 'wait'] = /^\s*(.*?)\s*(?:\((good|wait|wrong)\))?\s*$/.exec(o.state) ?? [, '']; more.hidden = !String(o.more).trim();
    path.replaceChildren(...all.flatMap((n) => [parts('a', { href: o.to(n) }, n), parts('span', { 'aria-hidden': 'true', svg: '{{icon:right}}' })]).slice(0, -1)); state.replaceChildren(...(word ? [parts('i', { 'aria-hidden': 'true', style: `--lamp: ${{ good: 'var(--good)', wait: 'var(--mark)', wrong: '#d8412a' }[kind]}` }), word] : []));
  }
  more.addEventListener('click', () => { if (open) { open.close(); return; } open = menu(root, readMenu(o.more), more, { align: 'end', label: 'More actions', pick: (i) => tell(root, i.name), closed: () => { open = null; } }); }, on);
  path.addEventListener('click', (e) => { const a = e.target.closest('a'); if (!a) return; if (a.getAttribute('href').startsWith('#')) e.preventDefault(); tell(root, a.textContent); }, on); for (const k of root.querySelectorAll('.mt-page-header__key')) k.addEventListener('click', () => tell(root, k.textContent), on);
  draw(); return { update(next) { open?.close(); o = { ...o, ...next }; draw(); }, destroy() { open?.close(); off.abort(); } };
}
