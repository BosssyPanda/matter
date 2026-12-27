import { calm, parts, stand, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { digits: 6, value: '', state: 'ready', ...options }, full = false; const el = root.querySelector('input'), row = root.querySelector('.mt-one-time-code__boxes'), off = new AbortController(), on = { signal: off.signal };
  function draw(typed) { const t = el.value; [...row.children].forEach((b, i) => { const was = b.textContent; b.textContent = t[i] ?? ''; b.toggleAttribute('data-now', i === Math.min(t.length, o.digits - 1) && t.length < o.digits); if (typed && t[i] && was !== t[i] && !calm()) b.animate([{ transform: `translateY(${-5}%) scale(1.06)` }, { transform: 'none' }], { duration: 170, easing: 'cubic-bezier(.3,1.5,.5,1)' }); }); }
  function show() { el.maxLength = o.digits; el.value = String(o.value).replace(/\D/g, '').slice(0, o.digits); row.replaceChildren(...Array.from({ length: o.digits }, (_, i) => parts('span', { class: 'mt-one-time-code__box', 'data-mid': i === Math.ceil(o.digits / 2) }))); stand(root, el, o.state); draw(); full = el.value.length === o.digits; }
  el.addEventListener('paste', (e) => { e.preventDefault(); el.value = (e.clipboardData?.getData('text') ?? '').replace(/\D/g, '').slice(0, o.digits); el.dispatchEvent(new Event('input', { bubbles: true })); }, on);
  el.addEventListener('input', () => { el.value = el.value.replace(/\D/g, '').slice(0, o.digits); o.value = el.value; if (root.dataset.state === 'wrong') stand(root, el, 'ready'); draw(true); const now = el.value.length === o.digits; if (now && !full) tell(root, el.value); full = now; }, on); // tells once, when the last digit is there
  for (const t of ['focus', 'click', 'keyup']) el.addEventListener(t, () => { const n = el.value.length; if (el.selectionStart !== n || el.selectionEnd !== n) el.setSelectionRange(n, n); }, on);
  show(); return { update(next) { o = { ...o, ...next }; show(); }, destroy() { off.abort(); el.value = ''; el.disabled = false; row.replaceChildren(); } };
}
