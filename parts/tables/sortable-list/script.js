import { carry, parts, say, tell } from 'keys';

const read = (t) => String(t ?? '').split(',').map((s) => s.split(' / ').map((x) => x.trim())).filter(([n]) => n).slice(0, 200);

export function mount(root, options = {}) {
  let o = { items: '', ...options }; const list = root.querySelector('ol'), off = new AbortController(), of = new WeakMap(), rows = () => [...list.children];
  /** The first row cannot go up, the last cannot go down. */
  const ends = () => rows().forEach((r, i, all) => { const [up, down] = r.querySelectorAll('button'); up.setAttribute('aria-disabled', String(i === 0)); down.setAttribute('aria-disabled', String(i === all.length - 1)); });
  const told = () => { ends(); const l = rows().map((r) => of.get(r)); o.items = l.map((x) => x.join(' / ')).join(', '); tell(root, l.map(([n]) => n), { items: o.items }); };
  const step = (r, d, word, sign) => parts('button', { class: 'mt-sortable-list__step', type: 'button', 'aria-label': `${of.get(r)[0]} ${word}`, svg: sign, onclick: (e) => { if (e.currentTarget.getAttribute('aria-disabled') !== 'true' && hand.move(r, d)) say(root, `${rows().indexOf(r) + 1} of ${list.children.length}`); } });
  function draw() { list.replaceChildren(...read(o.items).map((x) => { const r = parts('li', { class: 'mt-sortable-list__row', tabindex: 0, 'aria-roledescription': 'row, Space takes it' }); of.set(r, x); r.append(parts('span', { class: 'mt-sortable-list__grip', 'aria-hidden': 'true', svg: '{{icon:grip}}' }), parts('span', { class: 'mt-sortable-list__text' }, x[0], x[1] && parts('small', {}, x[1])), parts('span', { class: 'mt-sortable-list__keys' }, step(r, -1, 'up', '{{icon:up}}'), step(r, 1, 'down', '{{icon:down}}'))); return r; })); ends(); }
  const hand = carry(root, { item: '.mt-sortable-list__row', lists: () => [list], signal: off.signal, name: (r) => of.get(r)?.[0] ?? '', done: told }); draw();
  return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); list.replaceChildren(); root.querySelector(':scope > [data-say]')?.remove(); } };
}
