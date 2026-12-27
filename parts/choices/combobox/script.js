import { parts, pickList, say, tell } from 'keys';

const read = (t) => String(t ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 500).map((s) => { const [name, more = ''] = s.split('/').map((x) => x.trim()); return { name, more }; });
const mark = (text, q) => { const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1; return i < 0 ? [text] : [text.slice(0, i), parts('mark', {}, text.slice(i, i + q.length)), text.slice(i + q.length)]; };

export function mount(root, options = {}) {
  let o = { items: '', value: '', hint: '', add: false, open: false, ...options }, all = [], kept = ''; const el = root.querySelector('input'), key = root.querySelector('button'), box = root.querySelector('.mt-combobox__list'), off = new AbortController(), on = { signal: off.signal };
  const same = (a, b) => a.toLowerCase() === b.trim().toLowerCase(), rank = (n, q) => { const t = n.toLowerCase(), i = t.indexOf(q); return i < 0 ? 9 : i === 0 ? 0 : t[i - 1] === ' ' ? 1 : 2; };
  const menu = pickList(root, el, box, { anchor: root.querySelector('.mt-combobox__well'), pick: (r) => take(r.dataset.name), closed: (why) => { if (why === 'escape') el.value = kept; } });
  function draw(q = '') {
    const w = q.trim().toLowerCase(), hit = w ? all.map((c) => [rank(c.name, w), c]).filter(([n]) => n < 9).sort((a, b) => a[0] - b[0]).map(([, c]) => c) : all;
    const rows = hit.slice(0, 80).map((c) => parts('div', { class: 'mt-combobox__option', role: 'option', 'data-name': c.name, 'aria-selected': String(same(c.name, kept)) }, parts('span', {}, mark(c.name, w)), c.more && parts('small', {}, c.more)));
    if (w && o.add && !all.some((c) => same(c.name, w))) rows.push(parts('div', { class: 'mt-combobox__option', role: 'option', 'aria-selected': 'false', 'data-name': q.trim(), 'data-new': '' }, parts('span', { svg: '{{icon:plus}}', style: 'display:contents' }), parts('span', {}, `Add "${q.trim()}"`))); if (!rows.length) rows.push(parts('div', { class: 'mt-combobox__none' }, 'Nothing with these letters.')); box.replaceChildren(...rows); return hit.length;
  }
  const show = (q) => { const n = draw(q); menu.open(); menu.reach(q ? 0 : Math.max(0, all.findIndex((c) => same(c.name, kept)))); if (q) say(root, n === 1 ? 'One fits' : `${n} fit`); };
  function take(name) { const old = kept, there = all.find((c) => same(c.name, name)); if (!there && name.trim()) all.push({ name: name.trim(), more: '' }); kept = there?.name ?? name.trim(); el.value = kept; menu.close(); if (kept !== old) tell(root, kept, { value: kept }); }
  el.addEventListener('input', () => show(el.value), on); el.addEventListener('click', () => { if (!menu.isOpen) { el.select(); show(''); } }, on);
  el.addEventListener('keydown', (e) => { if (!menu.isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); show(''); if (e.key === 'ArrowUp') menu.reach(1e4); } else if (menu.isOpen) menu.key(e); }, on);
  el.addEventListener('blur', () => { const t = el.value.trim(); menu.close(); if (!t) take(''); else if (o.add || all.some((c) => same(c.name, t))) take(t); else el.value = kept; }, on);
  key.addEventListener('pointerdown', (e) => e.preventDefault(), on); key.addEventListener('click', () => { el.focus({ preventScroll: true }); if (menu.isOpen) menu.close(); else show(''); }, on);
  function start() { all = read(o.items); el.placeholder = o.hint; el.value = o.value; kept = all.find((c) => same(c.name, o.value))?.name ?? ''; menu.close(); if (o.open) { draw(kept ? '' : o.value); menu.open(); } } start();
  return { update(next) { o = { ...o, ...next }; start(); }, destroy() { menu.close(); off.abort(); box.replaceChildren(); el.value = ''; root.querySelector(':scope > [data-say]')?.remove(); } };
}
