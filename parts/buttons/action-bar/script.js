import { parts, rove, say, tell } from 'keys';

const list = (t) => String(t ?? '').split(',').map((s) => s.trim()).filter(Boolean);
export function mount(root, options = {}) {
  let o = { rows: '', chosen: '', actions: '', word: 'chosen', ...options }, count = null; const box = root.querySelector('.mt-action-bar__rows'), bar = root.querySelector('.mt-action-bar__bar'), off = new AbortController(), on = { signal: off.signal };
  const ticks = () => [...box.querySelectorAll('input')], chosen = () => ticks().map((t, i) => (t.checked ? i + 1 : 0)).filter(Boolean);
  function show(loud) { const c = chosen(); if (c.length) count.replaceChildren(parts('b', {}, String(c.length)), o.word); root.toggleAttribute('data-any', c.length > 0); if (loud) { say(root, c.length ? `${c.length} ${o.word}` : `Nothing ${o.word}`); tell(root, c, { chosen: c.join(', ') }); } }
  function clear() { const t = ticks(), first = t.find((x) => x.checked); for (const x of t) x.checked = false; first?.focus({ preventScroll: true }); show(true); }
  function build() {
    const c = list(o.chosen).map(Number); box.replaceChildren(...list(o.rows).slice(0, 30).map((r, i) => { const t = parts('input', { type: 'checkbox' }); t.checked = c.includes(i + 1); return parts('label', { class: 'mt-action-bar__row' }, parts('span', { class: 'mt-action-bar__tick' }, t, parts('span', { svg: '{{icon:check}}', style: 'display:contents' })), r); }));
    for (const t of box.querySelectorAll('.mt-action-bar__tick')) t.append(...t.lastChild.childNodes); // the sign stands right after its box
    count = parts('span', { class: 'mt-action-bar__count' }); const acts = list(o.actions).slice(0, 5);
    bar.replaceChildren(count, ...acts.map((a, i) => { const red = a.endsWith('!'), name = a.replace(/\s*!$/, ''); return parts('button', { class: 'mt-action-bar__key', type: 'button', tabindex: i ? -1 : 0, 'data-main': i === 0, 'data-red': red && i > 0, onclick: () => tell(root, `${name}: ${chosen().join(', ')}`) }, name); }), parts('button', { class: 'mt-action-bar__key', type: 'button', tabindex: acts.length ? -1 : 0, 'data-close': true, 'aria-label': 'Let go of all', svg: '{{icon:close}}', onclick: clear })); show();
  }
  box.addEventListener('change', () => show(true), on); root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && chosen().length) { e.preventDefault(); clear(); } }, on);
  rove(bar, '.mt-action-bar__key', { way: 'across', signal: off.signal }); build();
  return { update(next) { o = { ...o, ...next }; build(); }, destroy() { off.abort(); box.replaceChildren(); bar.replaceChildren(); root.removeAttribute('data-any'); root.querySelector(':scope > [data-say]')?.remove(); } };
}
