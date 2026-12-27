import { parts, tell, typed } from 'keys';

const read = (t) => String(t ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 1000).map((s) => { const [name, more = ''] = s.replace(/\s*\(on\)/g, '').split('/').map((x) => x.trim()); return { name, more, on: /\(on\)/.test(s) }; });

export function mount(root, options = {}) {
  let o = { items: '', many: true, rows: 6, ...options }, all = [], at = -1, from = 0; const list = root.querySelector('.mt-list-box__list'), off = new AbortController(), on = { signal: off.signal }, rows = () => [...list.children];
  const show = () => rows().forEach((r, i) => r.setAttribute('aria-selected', String(all[i].on))), told = () => { show(); const l = all.filter((c) => c.on).map((c) => c.name); tell(root, o.many ? l : l[0] ?? ''); };
  function reach(i) { at = Math.max(0, Math.min(i, all.length - 1)); rows().forEach((r, n) => r.toggleAttribute('data-active', n === at)); const r = rows()[at]; if (!r) return; list.setAttribute('aria-activedescendant', r.id); const top = r.offsetTop - 6, low = r.offsetTop + r.offsetHeight + 6; if (top < list.scrollTop) list.scrollTop = top; else if (low > list.scrollTop + list.clientHeight) list.scrollTop = low - list.clientHeight; }
  const only = (i) => all.forEach((c, n) => { c.on = n === i; }), run = (i) => all.forEach((c, n) => { c.on = n >= Math.min(from, i) && n <= Math.max(from, i); });
  function press(i, e) { if (!o.many) only(i); else if (e.shiftKey) run(i); else if (e.metaKey || e.ctrlKey || e.pointerType === 'touch') { all[i].on = !all[i].on; from = i; } else { only(i); from = i; } reach(i); told(); }
  function build() { all = read(o.items); if (!o.many) { const f = all.findIndex((c) => c.on); only(f); } list.setAttribute('aria-multiselectable', String(!!o.many)); list.style.setProperty('--rows', o.rows); list.replaceChildren(...all.map((c, i) => parts('div', { class: 'mt-list-box__row', role: 'option', id: `${list.id}-${i}` }, parts('span', {}, c.name), c.more && parts('small', {}, c.more)))); at = -1; from = Math.max(0, all.findIndex((c) => c.on)); show(); }
  list.addEventListener('click', (e) => { const i = rows().indexOf(e.target.closest('[role="option"]')); if (i >= 0) { delete list.dataset.keys; press(i, e); } }, on); list.addEventListener('focus', () => { if (at < 0 && all.length) reach(Math.max(0, all.findIndex((c) => c.on))); }, on);
  const jump = typed(rows, (r) => all[rows().indexOf(r)].name, (r) => { const i = rows().indexOf(r); if (o.many) reach(i); else press(i, {}); });
  list.addEventListener('keydown', (e) => {
    const k = e.key, to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1, PageDown: at + o.rows, PageUp: at - o.rows }[k]; list.dataset.keys = '';
    if (to !== undefined) { e.preventDefault(); reach(to); if (!o.many) { only(at); told(); } else if (e.shiftKey) { run(at); told(); } } else if ((k === ' ' || k === 'Enter') && at >= 0) { e.preventDefault(); if (o.many) { all[at].on = !all[at].on; from = at; } else only(at); told(); } else if (k.toLowerCase() === 'a' && (e.metaKey || e.ctrlKey) && o.many) { e.preventDefault(); const to_ = !all.every((c) => c.on); all.forEach((c) => { c.on = to_; }); told(); } else jump(e);
  }, on);
  build(); return { update(next) { o = { ...o, ...next }; build(); }, destroy() { off.abort(); list.replaceChildren(); list.removeAttribute('aria-activedescendant'); } };
}
