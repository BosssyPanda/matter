import { parts, pickList, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { value: '', people: '', rows: 3, ...options }, all = [], from = -1; const el = root.querySelector('textarea'), copy = root.querySelector('.mt-mentions__copy'), box = root.querySelector('.mt-mentions__list'), off = new AbortController(), on = { signal: off.signal };
  const read = () => { all = String(o.people).split(',').map((s) => s.trim()).filter(Boolean).map((s) => { const [name, does = ''] = s.split('/').map((x) => x.trim()); return { name, does }; }); };
  const spot = () => { const walk = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT); let n = from; for (let t = walk.nextNode(); t; t = walk.nextNode()) { if (n < t.length) { const r = document.createRange(); r.setStart(t, n); r.setEnd(t, n + 1); const b = r.getBoundingClientRect(); return { x: b.left, y: b.bottom }; } n -= t.length; } const b = el.getBoundingClientRect(); return { x: b.left, y: b.bottom }; }; // where the @ stands on the screen
  const menu = pickList(root, el, box, { anchor: spot, first: 0, pick(r) { const end = el.selectionStart, name = `@${r.dataset.name} `; el.setRangeText(name, from, el.value[end] === ' ' ? end + 1 : end, 'end'); menu.close(); el.focus(); draw(); told(); } });
  const told = () => { o.value = el.value; tell(root, { text: el.value, people: all.filter((p) => el.value.includes(`@${p.name}`)).map((p) => p.name) }, { value: el.value }); };
  function draw() { const names = all.map((p) => p.name).sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); const cut = names.length ? el.value.split(new RegExp(`(@(?:${names.join('|')})(?![\\p{L}\\d]))`, 'u')) : [el.value]; copy.replaceChildren(...cut.map((t, i) => (i % 2 ? parts('b', {}, t) : t)), '\u200b'); el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }
  function look(end = el.selectionStart) {
    const m = /(?:^|[\s(])@([\p{L}\d]{0,20})$/u.exec(el.value.slice(0, end)); if (!m) { menu.close(); return; } from = end - m[1].length - 1; const q = m[1].toLowerCase(), hit = all.filter((p) => p.name.toLowerCase().startsWith(q)).slice(0, 6); if (!hit.length || hit.some((p) => p.name.toLowerCase() === q)) { menu.close(); return; }
    menu.close(); box.replaceChildren(...hit.map((p) => parts('div', { class: 'mt-mentions__option', role: 'option', 'aria-selected': 'false', 'data-name': p.name }, parts('span', { class: 'mt-mentions__face', 'aria-hidden': 'true' }, p.name[0]), parts('span', {}, p.name), p.does && parts('small', {}, p.does)))); menu.open(0);
  }
  function show() { if (el.value !== o.value) el.value = o.value; el.rows = o.rows; draw(); look(el.value.length); }
  el.addEventListener('input', () => { draw(); look(); told(); }, on); el.addEventListener('keydown', (e) => { if (menu.isOpen) menu.key(e); }, on); el.addEventListener('click', () => look(), on);
  const eye = new ResizeObserver(() => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px`; }); eye.observe(root); read(); show();
  return { update(next) { o = { ...o, ...next }; read(); show(); }, destroy() { eye.disconnect(); menu.close(); off.abort(); el.value = ''; el.style.height = ''; copy.replaceChildren(); box.replaceChildren(); } };
}
