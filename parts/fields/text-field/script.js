import { stand, tell } from 'keys';

/** `check(text)` answers with a sentence when something is wrong: mount(root, { check: (t) => (t ? '' : 'Write what it should be.') }). It is asked when somebody leaves the field. */
export function mount(root, options = {}) {
  let o = { value: '', hint: '', must: false, state: 'ready', check: null, ...options }; const el = root.querySelector('input'), help = root.querySelector('.mt-text-field__help'), off = new AbortController(), on = { signal: off.signal }; let said = null;
  function show() { if (el.value !== o.value) el.value = o.value; el.placeholder = o.hint; el.required = o.must === true || o.must === 'true'; stand(root, el, o.state); }
  el.addEventListener('input', () => { o.value = el.value; if (root.dataset.state === 'wrong') { stand(root, el, 'ready'); if (said !== null) help.textContent = said; } tell(root, el.value, { value: el.value }); }, on);
  el.addEventListener('blur', () => { if (!o.check) return; const wrong = o.check(el.value); said ??= help.textContent; help.textContent = wrong || said; stand(root, el, wrong ? 'wrong' : el.value ? 'good' : 'ready'); }, on);
  show(); return { update(next) { o = { ...o, ...next }; show(); }, destroy() { off.abort(); if (said !== null) help.textContent = said; el.value = ''; el.disabled = false; } };
}
