import { names, parts, tell } from 'keys';

/** mt-change says the question that was pressed; e.detail.value is '' when it was shut. From your own page: { items: [{ name, body }] }, `body` is a text or an element of yours. `level`: which heading the questions are, 3 is <h3>. */
const read = (t) => (Array.isArray(t) ? t : String(t ?? '').split(';').map((s) => s.trim()).filter(Boolean).slice(0, 40).map((s) => { const at = s.indexOf(' / '); return at < 0 ? { name: s, body: '' } : { name: s.slice(0, at).trim(), body: s.slice(at + 3).trim() }; }));

export function mount(root, options = {}) {
  let o = { items: '', open: 0, one: true, level: 3, ...options }, all = []; const c = 'mt-fold-out__', id = names('fold'), off = new AbortController(), on = { signal: off.signal };
  const heads = () => [...root.querySelectorAll(`.${c}head`)], turn = (i, open) => { heads()[i].setAttribute('aria-expanded', String(open)); root.querySelectorAll(`.${c}body`)[i].toggleAttribute('data-open', open); };
  function build() {
    all = read(o.items); root.replaceChildren(...all.map((x, i) => parts('div', { class: `${c}item` }, parts(`h${Math.max(2, Math.min(6, o.level))}`, { class: `${c}title` }, parts('button', { class: `${c}head`, type: 'button', id: `${id}-h${i}`, 'aria-expanded': 'false', 'aria-controls': `${id}-b${i}` }, parts('span', { class: `${c}word` }, x.name), parts('span', { class: `${c}key`, 'aria-hidden': 'true', svg: '{{icon:down}}' }))), parts('div', { class: `${c}body`, id: `${id}-b${i}`, ...(all.length < 7 ? { role: 'region', 'aria-labelledby': `${id}-h${i}` } : {}) }, parts('div', { class: `${c}in` }, parts('div', { class: `${c}text` }, x.body))))));
    if (all[o.open - 1]) turn(o.open - 1, true);
  }
  root.addEventListener('click', (e) => { const h = e.target.closest(`.${c}head`), i = heads().indexOf(h); if (i < 0) return; const open = h.getAttribute('aria-expanded') !== 'true'; if (open && o.one) heads().forEach((x, k) => { if (k !== i && x.getAttribute('aria-expanded') === 'true') turn(k, false); }); turn(i, open); o.open = open ? i + 1 : 0; tell(root, open ? all[i].name : '', { open: o.open }); }, on);
  root.addEventListener('keydown', (e) => { const l = heads(), i = l.indexOf(e.target), to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: l.length - 1 }[e.key]; if (i < 0 || to === undefined) return; e.preventDefault(); l[(to + l.length) % l.length].focus(); }, on);
  build(); return { update(next) { const anew = ['items', 'level', 'open', 'one'].some((k) => k in next && next[k] !== o[k]); o = { ...o, ...next }; if (anew) build(); }, destroy() { off.abort(); root.replaceChildren(); } };
}
