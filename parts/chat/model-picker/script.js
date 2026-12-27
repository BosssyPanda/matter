import { float, leave, parts, rove, tell } from 'keys';

/** mt-change gives the name of who answers from now on, or how long it may think. From your own page: { models: [{ name, line, fast, deep }], picked: 2, depth: 2 }. Without `depths` that row is not there. */
export function mount(root, options = {}) {
  let o = { models: '', picked: 1, depths: '', depth: 2, lamps: true, open: false, ...options }, all = [], stop = null; const c = 'mt-model-picker__', $ = (s) => root.querySelector(`.${c}${s}`), key = $('key'), pop = $('pop'), list = $('list'), depths = $('depths'), off = new AbortController(), on = { signal: off.signal };
  const read = () => (Array.isArray(o.models) ? o.models.map((m) => ({ name: String(m.name ?? ''), line: String(m.line ?? ''), fast: Number(m.fast) || 0, deep: Number(m.deep) || 0 })) : String(o.models).split(';').map((s) => s.split(' / ').map((t) => t.trim())).filter((s) => s[0]).map(([name, line = '', fast = 0, deep = 0]) => ({ name, line, fast: Number(fast) || 0, deep: Number(deep) || 0 })));
  const ring = rove(list, 'button', { way: 'down', signal: off.signal }), row = rove(depths, 'button', { way: 'across', signal: off.signal }), long = () => String(o.depths ?? '').split(',').map((s) => s.trim()).filter(Boolean), at = () => Math.max(0, Math.min(all.length - 1, Math.round(o.picked) - 1));
  function shut(back) { if (!stop) return; stop(); stop = null; key.setAttribute('aria-expanded', 'false'); if (back) key.focus(); }
  function open(own) { if (stop) return; const f = float(key, pop, { gap: 10, signal: off.signal }), quit = leave([root, pop], (why) => shut(why === 'escape')); stop = () => { quit(); f.close(); if (pop.matches(':popover-open')) pop.hidePopover(); }; key.setAttribute('aria-expanded', 'true'); if (!own) list.children[at()]?.focus(); }
  const lamps = (word, n) => [word, parts('b', { role: 'img', 'aria-label': `${n} of 4` }, [1, 2, 3, 4].map((i) => parts('i', i <= n ? { 'data-on': '' } : {})))];
  function draw() {
    all = read(); const i = at(), words = long(), d = Math.max(0, Math.min(words.length - 1, Math.round(o.depth) - 1)); $('now').replaceChildren(all[i]?.name ?? '', words[d] ? parts('span', {}, `, ${words[d].toLowerCase()}`) : '');
    list.replaceChildren(...all.map((m, n) => parts('button', { class: `${c}one`, type: 'button', role: 'radio', 'aria-checked': String(n === i), onclick: () => { o.picked = n + 1; draw(); tell(root, m.name, { picked: n + 1 }); shut(true); } }, parts('span', {}, parts('strong', {}, m.name), m.line && parts('small', {}, m.line)), o.lamps && (m.fast || m.deep) ? parts('span', { class: `${c}lamps` }, lamps('Fast', m.fast), lamps('Thorough', m.deep)) : null))); ring.set(list.children[i]);
    $('think').hidden = !words.length; depths.replaceChildren(...words.map((w, n) => parts('button', { class: `${c}depth`, type: 'button', role: 'radio', 'aria-checked': String(n === d), onclick: () => { o.depth = n + 1; const had = depths.contains(document.activeElement); draw(); if (had) depths.children[n]?.focus(); tell(root, w); } }, w))); row.set(depths.children[d]);
  }
  key.addEventListener('click', () => { if (stop) shut(true); else open(); }, on); draw(); if (o.open) open(true);
  return { update(next) { const turned = 'open' in next && next.open !== !!stop; o = { ...o, ...next }; draw(); if (turned) { if (o.open) open(true); else shut(); } }, destroy() { shut(); off.abort(); list.replaceChildren(); depths.replaceChildren(); } };
}
