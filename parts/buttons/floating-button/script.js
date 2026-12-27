import { float, leave, parts, rove, tell, unit } from 'keys';

const SIGNS = { cart: '{{icon:cart}}', drop: '{{icon:drop}}', image: '{{icon:image}}', pencil: '{{icon:pencil}}', file: '{{icon:file}}', user: '{{icon:user}}', mic: '{{icon:mic}}', star: '{{icon:star}}', plus: '{{icon:plus}}' };

export function mount(root, options = {}) {
  let o = { actions: '', open: false, corner: 'here', ...options }, shut = null; const key = root.querySelector('.mt-floating-button__key'), more = root.querySelector('.mt-floating-button__more'), off = new AbortController();
  function build() {
    more.replaceChildren(...String(o.actions).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6).map((s) => {
      const [name, sign] = s.split(':').map((x) => x.trim()); const press = () => { close(true); tell(root, name); };
      return parts('div', { class: 'mt-floating-button__line' }, parts('button', { class: 'mt-floating-button__small', type: 'button', 'aria-label': name, svg: SIGNS[sign] ?? SIGNS.plus, onclick: press }), parts('span', { class: 'mt-floating-button__name', 'aria-hidden': 'true', onclick: press }, name));
    }));
  }
  function open() {
    if (shut || !more.children.length) return; const left = o.corner === 'left corner'; more.toggleAttribute('data-turned', left); const f = float(key, more, { side: 'top', align: left ? 'start' : 'end', gap: 16 * unit(root), signal: off.signal }); key.setAttribute('aria-expanded', 'true'); key.setAttribute('aria-label', 'Close');
    const quit = leave([root], (why) => close(why === 'escape')); shut = () => { quit(); f.close(); };
  }
  function close(back) { if (!shut) return; shut(); shut = null; key.setAttribute('aria-expanded', 'false'); key.setAttribute('aria-label', 'Add'); if (back) key.focus({ preventScroll: true }); }
  key.addEventListener('click', () => (shut ? close() : open()), { signal: off.signal });
  key.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp') { e.preventDefault(); open(); more.querySelector('.mt-floating-button__line:last-child button')?.focus(); } }, { signal: off.signal });
  rove(more, '.mt-floating-button__small', { way: 'down', signal: off.signal }); build(); if (o.open) open();
  return { update(next) { const was = shut; o = { ...o, ...next }; close(); build(); if ('open' in next ? o.open : was) open(); }, destroy() { close(); off.abort(); more.replaceChildren(); } };
}
