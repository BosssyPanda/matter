import { parts, pickList, say, tell } from 'keys';

/** Things with a comma in their name: a comma counts only when the piece after it has its own "/" or none follows. */
const read = (t) => String(t ?? '').match(/[^/]+(?:\/[^,]*)?(?:,|$)/g)?.map((s) => s.replace(/,\s*$/, '').trim()).filter(Boolean).slice(0, 400).map((s) => { const [name, more = ''] = s.split('/').map((x) => x.trim()); return { name, more }; }) ?? [];
const marked = (name, q) => { const at = name.toLowerCase().indexOf(q); return at < 0 || !q ? [name] : [name.slice(0, at), parts('mark', {}, name.slice(at, at + q.length)), name.slice(at + q.length)]; };

export function mount(root, options = {}) {
  let o = { hint: '', things: '', value: '', quick: '', none: 'Nothing with these letters.', ...options }, all = read(o.things), timer = 0; const el = root.querySelector('input'), box = root.querySelector('.mt-search-field__list'), well = root.querySelector('.mt-search-field__well'), clear = root.querySelector('.mt-search-field__clear'), quick = root.querySelector('.mt-search-field__quick'), off = new AbortController(), on = { signal: off.signal };
  const menu = pickList(root, el, box, { anchor: well, first: -1, pick(r) { el.value = r.dataset.name; clear.hidden = false; menu.close(); tell(root, r.dataset.name); } });
  function find(own) {
    const q = el.value.trim().toLowerCase(); clear.hidden = !el.value; if (!q) { menu.close(); return; }
    const hit = all.filter((t) => `${t.name} ${t.more}`.toLowerCase().includes(q)).sort((a, b) => b.name.toLowerCase().startsWith(q) - a.name.toLowerCase().startsWith(q)).slice(0, 7);
    box.replaceChildren(...(hit.length ? hit.map((t) => parts('div', { class: 'mt-search-field__option', role: 'option', 'aria-selected': 'false', 'data-name': t.name }, parts('span', {}, marked(t.name, q)), t.more && parts('small', {}, marked(t.more, q)))) : [parts('div', { class: 'mt-search-field__none' }, o.none)]));
    menu.open(-1); clearTimeout(timer); if (!own) timer = setTimeout(() => say(root, hit.length ? `${hit.length} found` : o.none), 500);
  }
  function show() { el.placeholder = o.hint; quick.textContent = o.quick; if (el.value !== o.value) el.value = o.value; find(true); }
  el.addEventListener('input', () => { o.value = el.value; find(); }, on); el.addEventListener('focus', () => { if (el.value && !menu.isOpen) find(true); }, on);
  el.addEventListener('keydown', (e) => { if (menu.key(e)) return; if (e.key === 'Enter') { e.preventDefault(); menu.close(); tell(root, el.value); } else if (e.key === 'Escape' && el.value) { e.preventDefault(); el.value = ''; find(); } }, on);
  clear.addEventListener('click', () => { el.value = ''; o.value = ''; find(); el.focus(); }, on);
  addEventListener('keydown', (e) => { if (o.quick && e.key === o.quick && !e.ctrlKey && !e.metaKey && !e.altKey && !e.target.closest?.('input, textarea, select, [contenteditable]')) { e.preventDefault(); el.focus(); el.select(); } }, on);
  show(); return { update(next) { o = { ...o, ...next }; if ('things' in next) all = read(o.things); show(); }, destroy() { clearTimeout(timer); menu.close(); off.abort(); box.replaceChildren(); el.value = ''; clear.hidden = true; quick.textContent = ''; root.querySelector(':scope > [data-say]')?.remove(); } };
}
