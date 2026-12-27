import { calm, names, parts, rove, tell } from 'keys';

/** Your own content: put elements into the sheets (role="tabpanel") that the part makes, one for each tab. */
export function mount(root, options = {}) {
  let o = { tabs: '', picked: 1, shape: 'Folder', way: 'On top', ...options }, ring = null; const list = root.querySelector('.mt-tabs__list'), box = root.querySelector('.mt-tabs__sheets'), off = new AbortController(), id = names('tabs'), c = 'mt-tabs__';
  const read = () => String(o.tabs).split(';').map((s) => /^\s*([^:=]+?)\s*(?:=\s*([^:]+?)\s*)?(?::\s*([\s\S]*?)\s*)?$/.exec(s)).filter(Boolean).map((m) => ({ name: m[1], count: m[2], text: m[3] ?? '' }));
  function pick(i, own) {
    const tabs = [...list.children]; if (!tabs.length) return; const n = Math.max(0, Math.min(i, tabs.length - 1)); o.picked = n + 1; tabs.forEach((t, k) => { t.setAttribute('aria-selected', String(k === n)); box.children[k].hidden = k !== n; }); ring.set(tabs[n]);
    const t = tabs[n]; if (list.scrollWidth > list.clientWidth + 1) list.scrollTo({ left: t.offsetLeft - (list.clientWidth - t.offsetWidth) / 2, behavior: own && !calm() ? 'smooth' : 'auto' }); if (!own) return; if (!calm()) box.children[n].animate([{ opacity: 0 }, { opacity: 1 }], { duration: 170 }); tell(root, t.dataset.name, { picked: o.picked });
  }
  ring = rove(list, `.${c}tab`, { way: 'both', moved: (t) => pick([...list.children].indexOf(t), true), signal: off.signal });
  list.addEventListener('click', (e) => { const t = e.target.closest(`.${c}tab`); if (t && t.getAttribute('aria-selected') !== 'true') pick([...list.children].indexOf(t), true); }, { signal: off.signal });
  function draw() {
    const all = read(); root.dataset.shape = o.shape; root.dataset.way = o.way; list.setAttribute('aria-orientation', o.way === 'At the side' ? 'vertical' : 'horizontal');
    list.replaceChildren(...all.map((t, i) => parts('button', { class: `${c}tab`, type: 'button', role: 'tab', id: `${id}-t${i}`, 'aria-controls': `${id}-s${i}`, 'data-name': t.name }, t.name, t.count && parts('em', {}, t.count)))); box.replaceChildren(...all.map((t, i) => parts('div', { class: `${c}sheet`, role: 'tabpanel', id: `${id}-s${i}`, 'aria-labelledby': `${id}-t${i}`, tabindex: '0' }, t.text))); pick(Math.round(o.picked) - 1);
  }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); list.replaceChildren(); box.replaceChildren(); } };
}
