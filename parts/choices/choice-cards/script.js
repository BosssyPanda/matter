import { names, parts, tell } from 'keys';

const SIGNS = { vase: '{{icon:vase}}', bowl: '{{icon:bowl}}', key: '{{icon:key}}', sun: '{{icon:sun}}', cup: '{{icon:cup}}', box: '{{icon:box}}', truck: '{{icon:truck}}', gift: '{{icon:gift}}', home: '{{icon:home}}', user: '{{icon:user}}', users: '{{icon:users}}', card: '{{icon:card}}', star: '{{icon:star}}', bolt: '{{icon:bolt}}', pin: '{{icon:pin}}' };
/** "Cabin / two beds / $64 / key" ; the last word may name a sign */
const read = (t) => String(t ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 8).map((s) => { const bits = s.split('/').map((x) => x.trim()), sign = SIGNS[bits.at(-1)] ? bits.pop() : ''; const [name, text = '', price = ''] = bits; return { name, text, price, sign }; });

export function mount(root, options = {}) {
  let o = { items: '', picked: 1, many: false, ...options }, all = []; const row = root.querySelector('.mt-choice-cards__row'), name = names('card'), off = new AbortController();
  function build() {
    all = read(o.items); row.replaceChildren(...all.map((c, i) => { const r = parts('input', { class: 'mt-choice-cards__radio', type: o.many ? 'checkbox' : 'radio', name, value: c.name }); r.checked = i === o.picked - 1 || o.many && i === o.picked % all.length; return parts('label', { class: 'mt-choice-cards__card' }, r, parts('span', { class: 'mt-choice-cards__sign', 'aria-hidden': 'true', svg: SIGNS[c.sign] ?? '' }), parts('strong', { class: 'mt-choice-cards__name' }, c.name), parts('span', { class: 'mt-choice-cards__text' }, c.text), c.price && parts('span', { class: 'mt-choice-cards__price' }, c.price), parts('i', { class: 'mt-choice-cards__lamp', 'aria-hidden': 'true' })); }));
  }
  row.addEventListener('change', () => { const on = [...row.querySelectorAll('input')].flatMap((r, i) => (r.checked ? [i] : [])); if (o.many) tell(root, on.map((i) => all[i].name)); else tell(root, all[on[0]].name, { picked: on[0] + 1 }); }, { signal: off.signal });
  build(); return { update(next) { o = { ...o, ...next }; build(); }, destroy() { off.abort(); row.replaceChildren(); } };
}
