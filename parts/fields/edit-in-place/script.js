import { say, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { value: '', hint: 'No name yet', open: false, ...options }; const text = root.querySelector('.mt-edit-in-place__text'), words = root.querySelector('.mt-edit-in-place__words'), form = root.querySelector('form'), el = root.querySelector('input'), back = root.querySelector('[data-back]'), off = new AbortController(), on = { signal: off.signal };
  const show = () => { words.textContent = o.value || o.hint; words.toggleAttribute('data-empty', !o.value); text.setAttribute('aria-label', `${o.value || o.hint}, change it`); };
  function open(own) { el.value = o.value; text.hidden = true; form.hidden = false; if (!own) { el.focus({ preventScroll: true }); el.select(); } }
  function close(keep, home = true) { if (form.hidden) return; const was = o.value; if (keep) o.value = el.value.trim(); form.hidden = true; text.hidden = false; show(); if (home) text.focus({ preventScroll: true }); if (o.value !== was) { say(root, 'Changed'); tell(root, o.value, { value: o.value }); } }
  text.addEventListener('click', () => open(), on); form.addEventListener('submit', (e) => { e.preventDefault(); close(true); }, on); back.addEventListener('click', () => close(false), on);
  form.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(false); } }, on); form.addEventListener('focusout', (e) => { if (e.relatedTarget && !form.contains(e.relatedTarget)) close(true, false); }, on);
  document.addEventListener('pointerdown', (e) => { if (!form.hidden && !root.contains(e.target) && form.contains(document.activeElement)) close(true, false); }, on); show(); if (o.open) open(true);
  return { update(next) { o = { ...o, ...next }; show(); if (!form.hidden) el.value = o.value; if ('open' in next) { if (o.open) open(true); else close(false, false); } }, destroy() { off.abort(); form.hidden = true; text.hidden = false; words.textContent = ''; root.querySelector(':scope > [data-say]')?.remove(); } };
}
