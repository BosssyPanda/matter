import { carry, parts, say, tell } from 'keys';

/** "To make: Teapot / 1045 / Cleo, Lamp foot / 1050 / Edda / yellow; Drying: …" */
const read = (t) => String(t ?? '').split(';').map((s) => /^\s*([^:]+):?\s*([\s\S]*)$/.exec(s)).filter(Boolean).slice(0, 12).map(([, name, cards]) => ({ name: name.trim(), cards: cards.split(',').map((c) => c.split(' / ').map((x) => x.trim())).filter(([n]) => n).slice(0, 200).map(([n, more = '', who = '', tint = '']) => ({ name: n, more, who, tint })) }));
const write = (cols) => cols.map((c) => `${c.name}: ${c.cards.map((k) => [k.name, k.more, k.who, k.tint].map((x) => x.replace(/[,;/]/g, ' ')).join(' / ').replace(/(?: \/ ?)+$/, '')).join(', ')}`).join('; ');

export function mount(root, options = {}) {
  let o = { columns: '', add: true, ...options }, cols = [], open = null; const row = root.querySelector('.mt-board__row'), off = new AbortController(), of = new WeakMap(), lists = () => [...row.querySelectorAll('.mt-board__cards')];
  const count = () => { for (const c of cols) { c.el.querySelector('.mt-board__count').textContent = c.cards.length; c.el.setAttribute('aria-label', `${c.name}, ${c.cards.length === 1 ? 'one card' : `${c.cards.length} cards`}`); } }, told = () => { count(); o.columns = write(cols); tell(root, cols.map((c) => ({ name: c.name, cards: c.cards.map((k) => k.name) })), { columns: o.columns }); };
  const card = (k) => { const el = parts('li', { class: 'mt-board__card', tabindex: 0, 'data-tint': k.tint || null, 'aria-roledescription': 'card, Space takes it' }, parts('strong', {}, k.name), parts('span', {}, k.more), parts('span', {}, k.who)); of.set(el, k); return el; };
  function draw() { cols = read(o.columns); row.replaceChildren(...cols.map((c) => { c.el = parts('div', { class: 'mt-board__col', role: 'group' }, parts('div', { class: 'mt-board__head' }, parts('h3', { class: 'mt-board__name' }, c.name), parts('span', { class: 'mt-board__count', 'aria-hidden': 'true' }), o.add && parts('button', { class: 'mt-board__add', type: 'button', 'aria-label': `New card in ${c.name}`, svg: '{{icon:plus}}', onclick: () => fresh(c) })), parts('ul', { class: 'mt-board__cards' }, c.cards.map(card))); return c.el; })); count(); }
  function fresh(c) {
    open?.(true); const list = c.el.querySelector('ul'), el = parts('input', { class: 'mt-board__in', type: 'text', 'aria-label': `New card in ${c.name}`, placeholder: 'What is to do?' }), li = parts('li', { class: 'mt-board__new' }, el); list.append(li); el.focus({ preventScroll: true }); li.scrollIntoView({ block: 'nearest' });
    const end = (keep) => { if (open !== end) return null; open = null; const name = el.value.trim(); li.remove(); if (!keep || !name) return null; const k = { name, more: '', who: '', tint: '' }, made = card(k); c.cards.push(k); list.append(made); told(); say(root, `${name} is in ${c.name}`); return made; }; open = end;
    el.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== 'Escape') return; e.preventDefault(); const made = end(e.key === 'Enter'); (made ?? c.el.querySelector('.mt-board__add')).focus({ preventScroll: true }); }); el.addEventListener('blur', () => end(true));
  }
  carry(root, { item: '.mt-board__card', lists, signal: off.signal, name: (el) => of.get(el)?.name ?? '', done(el, list) { for (const c of cols) c.cards = [...c.el.querySelectorAll('.mt-board__card')].map((x) => of.get(x)).filter(Boolean); told(); say(root, `${of.get(el).name} is in ${cols[lists().indexOf(list)].name}`); } });
  draw(); return { update(next) { o = { ...o, ...next }; open = null; draw(); }, destroy() { off.abort(); open = null; row.replaceChildren(); root.querySelector(':scope > [data-say]')?.remove(); } };
}
