import { names, parts, tell } from 'keys';

/** mt-change says the name of the picked answer. `name`: its name in a form. */
const read = (t) => String(t ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 12).map((s) => { const [name, more = ''] = s.replace(/\s*\(off\)/g, '').split('/').map((x) => x.trim()); return { name, more, off: /\(off\)/.test(s) }; });

export function mount(root, options = {}) {
  let o = { items: '', picked: 0, state: 'ready', name: '', ...options }, items = []; const list = root.querySelector('.mt-radio-buttons__list'), own = names('radio'), off = new AbortController();
  const boxes = () => [...list.querySelectorAll('input')];
  function build() {
    items = read(o.items); root.dataset.state = o.state; const bad = o.state === 'wrong' ? 'true' : null;
    list.replaceChildren(...items.map((i) => parts('label', { class: 'mt-radio-buttons__row' }, parts('span', { class: 'mt-radio-buttons__hold' }, parts('input', { class: 'mt-radio-buttons__in', type: 'radio', name: o.name || own, value: i.name, disabled: o.state === 'off' || i.off, 'aria-invalid': bad }), parts('i', { class: 'mt-radio-buttons__dot', 'aria-hidden': 'true' })), parts('span', { class: 'mt-radio-buttons__words' }, parts('span', { class: 'mt-radio-buttons__name' }, i.name), i.more && parts('small', { class: 'mt-radio-buttons__more' }, i.more)))));
    boxes().forEach((b, i) => { b.checked = i === o.picked - 1; });
  }
  list.addEventListener('change', () => { const i = boxes().findIndex((b) => b.checked); if (i < 0) return; o.picked = i + 1; tell(root, items[i].name, { picked: i + 1 }); }, { signal: off.signal });
  build(); return { update(next) { o = { ...o, ...next }; build(); }, destroy() { off.abort(); list.replaceChildren(); root.dataset.state = 'ready'; } };
}
