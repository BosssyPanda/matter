import { parts, tell } from 'keys';

/** "Six bowls / 1030 (on), Tall vase (off)" : "(on)" is ticked, "(off)" cannot be pressed */
const read = (t) => String(t ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 40).map((s) => { const [name, more = ''] = s.replace(/\s*\((on|off)\)/g, '').split('/').map((x) => x.trim()); return { name, more, on: /\(on\)/.test(s), off: /\(off\)/.test(s) }; });

export function mount(root, options = {}) {
  let o = { all: '', items: '', state: 'ready', ...options }, items = [], last = -1; const top = root.querySelector('.mt-checkbox__all'), list = root.querySelector('.mt-checkbox__list'), off = new AbortController(), on = { signal: off.signal };
  const box = (name, more, set) => parts('label', { class: 'mt-checkbox__row' }, parts('span', { class: 'mt-checkbox__hold' }, parts('input', { class: 'mt-checkbox__box', type: 'checkbox', ...set }), parts('span', { class: 'mt-checkbox__tick', 'aria-hidden': 'true', svg: '{{icon:check}}' }), parts('span', { class: 'mt-checkbox__some', 'aria-hidden': 'true', svg: '{{icon:minus}}' })), parts('span', { class: 'mt-checkbox__name' }, name), more && parts('small', { class: 'mt-checkbox__more' }, more));
  const boxes = () => [...list.querySelectorAll('input')], lead = () => top.querySelector('input');
  function sum() { const l = lead(); if (!l) return; const live = boxes().filter((b) => !b.disabled), n = live.filter((b) => b.checked).length; l.checked = n > 0 && n === live.length; l.indeterminate = n > 0 && n < live.length; }
  const told = () => { sum(); const all = boxes(); tell(root, items.filter((_, i) => all[i].checked).map((i) => i.name)); };
  function build() {
    items = read(o.items); root.dataset.state = o.state; const no = o.state === 'off', bad = o.state === 'wrong' ? 'true' : null; top.replaceChildren(...(o.all ? [box(o.all, '', { disabled: no })] : []));
    list.replaceChildren(...items.map((i) => box(i.name, i.more, { disabled: no || i.off, value: i.name, 'aria-invalid': bad }))); boxes().forEach((b, i) => { b.checked = items[i].on; }); root.toggleAttribute('data-group', !!o.all); sum();
  }
  top.addEventListener('change', () => { const to = lead().checked; for (const b of boxes()) if (!b.disabled) b.checked = to; told(); }, on); list.addEventListener('change', told, on);
  list.addEventListener('click', (e) => { const all = boxes(), i = all.indexOf(e.target); if (i < 0) return; if (e.shiftKey && last >= 0) for (const b of all.slice(Math.min(i, last), Math.max(i, last) + 1)) if (!b.disabled) b.checked = e.target.checked; last = i; }, on);
  build(); return { update(next) { o = { ...o, ...next }; build(); }, destroy() { off.abort(); top.replaceChildren(); list.replaceChildren(); root.removeAttribute('data-group'); } };
}
