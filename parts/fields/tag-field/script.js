import { calm, parts, say, tell } from 'keys';

const list = (t) => [...new Set(String(t ?? '').split(',').map((s) => s.trim()).filter(Boolean))];
export function mount(root, options = {}) {
  let o = { tags: '', hint: '', most: 8, state: 'ready', ...options }, tags = []; const el = root.querySelector('input'), row = root.querySelector('.mt-tag-field__tags'), well = root.querySelector('.mt-tag-field__well'), off = new AbortController(), on = { signal: off.signal };
  const keys = () => [...row.querySelectorAll('button')], told = (text) => { say(root, text); tell(root, [...tags], { tags: tags.join(', ') }); o.tags = tags.join(', '); };
  function draw() { row.replaceChildren(...tags.map((t) => parts('li', { class: 'mt-tag-field__tag' }, parts('button', { class: 'mt-tag-field__key', type: 'button', tabindex: -1, 'aria-label': `Take out ${t}`, disabled: o.state === 'off', onclick: () => take(t) }, t, parts('span', { svg: '{{icon:close}}', style: 'display:contents' }))))); const full = tags.length >= o.most; el.placeholder = full ? '' : o.hint; el.readOnly = full; root.dataset.state = o.state; el.disabled = o.state === 'off'; }
  function add(text) {
    const t = text.trim(); if (!t) return true; const twin = tags.findIndex((x) => x.toLowerCase() === t.toLowerCase()); if (twin >= 0) { if (!calm()) keys()[twin].animate([0, -5, 5, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), 260); say(root, `${t} is there already`); return true; }
    if (tags.length >= o.most) { say(root, `No more than ${o.most}`); return false; } tags.push(t); draw(); if (!calm()) keys().at(-1).animate([{ transform: 'scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.3,1.5,.5,1)' }); told(`${t} is in`); return true;
  }
  function take(t) { const i = tags.indexOf(t); tags = tags.filter((x) => x !== t); draw(); (keys()[Math.min(i, tags.length - 1)] ?? el).focus({ preventScroll: true }); told(`${t} is out`); }
  el.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ',') && !e.isComposing) { if (el.value.trim() || e.key === ',') e.preventDefault(); if (add(el.value)) el.value = ''; } else if ((e.key === 'Backspace' || e.key === 'ArrowLeft') && !el.selectionStart && !el.selectionEnd && tags.length) { e.preventDefault(); keys().at(-1).focus(); } }, on);
  el.addEventListener('paste', (e) => { const t = e.clipboardData?.getData('text') ?? ''; if (!/[,\n;]/.test(t)) return; e.preventDefault(); for (const x of t.split(/[,\n;]/)) if (!add(x)) break; }, on); el.addEventListener('blur', () => { if (el.value.trim() && add(el.value)) el.value = ''; }, on);
  row.addEventListener('keydown', (e) => { const all = keys(), i = all.indexOf(e.target.closest('button')); if (i < 0) return; if (e.key === 'ArrowLeft') { e.preventDefault(); all[Math.max(0, i - 1)].focus(); } else if (e.key === 'ArrowRight') { e.preventDefault(); (all[i + 1] ?? el).focus(); } else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); take(tags[i]); } }, on);
  well.addEventListener('pointerdown', (e) => { if (e.target === well || e.target === row) { e.preventDefault(); el.focus(); } }, on);
  tags = list(o.tags).slice(0, o.most); draw();
  return { update(next) { o = { ...o, ...next }; tags = list(o.tags).slice(0, o.most); draw(); }, destroy() { off.abort(); row.replaceChildren(); el.value = ''; el.disabled = false; el.readOnly = false; root.querySelector(':scope > [data-say]')?.remove(); } };
}
