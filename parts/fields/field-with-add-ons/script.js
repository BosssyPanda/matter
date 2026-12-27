import { tell } from 'keys';

const SIGNS = { tag: '{{icon:tag}}', mail: '{{icon:mail}}', link: '{{icon:link}}', user: '{{icon:user}}', pin: '{{icon:pin}}', calendar: '{{icon:calendar}}' };

export function mount(root, options = {}) {
  let o = { value: '', before: '', after: '', sign: 'none', key: '', ...options }; const el = root.querySelector('input'), well = root.querySelector('.mt-field-with-add-ons__well'), sign = root.querySelector('.mt-field-with-add-ons__sign'), [before, after] = root.querySelectorAll('.mt-field-with-add-ons__fixed'), key = root.querySelector('button'), off = new AbortController(), on = { signal: off.signal };
  function show() { if (el.value !== o.value) el.value = o.value; before.textContent = o.before; after.textContent = o.after; key.textContent = o.key; sign.innerHTML = SIGNS[o.sign] ?? ''; }
  el.addEventListener('input', () => { o.value = el.value; tell(root, el.value, { value: el.value }); }, on); el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && o.key) key.click(); }, on);
  key.addEventListener('click', () => root.dispatchEvent(new CustomEvent('mt-press', { bubbles: true, detail: { value: el.value } })), on); well.addEventListener('pointerdown', (e) => { if (e.target !== el && !e.target.closest('button')) { e.preventDefault(); el.focus(); } }, on);
  show(); return { update(next) { o = { ...o, ...next }; show(); }, destroy() { off.abort(); el.value = ''; before.textContent = ''; after.textContent = ''; key.textContent = ''; sign.innerHTML = ''; } };
}
