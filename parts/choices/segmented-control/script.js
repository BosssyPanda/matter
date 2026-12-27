import { drag, names, parts, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { items: '', picked: 1, state: 'ready', ...options }, all = [], at = 0, from = -1; const slot = root.querySelector('.mt-segmented-control__slot'), key = root.querySelector('.mt-segmented-control__key'), name = names('one'), off = new AbortController(), on = { signal: off.signal };
  const ones = () => [...slot.querySelectorAll('input')], put = (x) => key.style.setProperty('--at', x), under = (e) => { const b = slot.getBoundingClientRect(); return Math.max(0, Math.min(all.length - 1, Math.floor((e.clientX - b.left) / b.width * all.length))); };
  function choose(i, own) { const was = at; at = i; ones().forEach((r, n) => { r.checked = n === i; }); put(i); if (own && was !== at) tell(root, all[at], { picked: at + 1 }); }
  function build() {
    all = String(o.items).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6); at = Math.max(0, Math.min(all.length, Math.round(o.picked)) - 1); root.dataset.state = o.state; key.style.setProperty('--n', Math.max(1, all.length)); key.hidden = !all.length;
    slot.replaceChildren(key, ...all.map((t) => parts('label', { class: 'mt-segmented-control__one' }, parts('input', { class: 'mt-segmented-control__radio', type: 'radio', name, value: t, disabled: o.state === 'off' }), t))); choose(at);
  }
  slot.addEventListener('change', () => choose(ones().findIndex((r) => r.checked), true), on);
  drag(slot, { signal: off.signal, start(e) { if (o.state === 'off') return false; from = under(e) === at ? at : -1; }, move(dx) { if (from < 0) return; slot.dataset.held = ''; put(Math.max(0, Math.min(all.length - 1, from + dx / (slot.clientWidth / all.length)))); }, end(e) { delete slot.dataset.held; if (e.type !== 'pointerup') { put(at); return; } choose(under(e), true); ones()[at].focus({ preventScroll: true }); } });
  slot.addEventListener('click', (e) => { if (e.target.closest('label') && e.detail) e.preventDefault(); }, on); // the pointer was dealt with already
  build(); return { update(next) { o = { ...o, ...next }; build(); }, destroy() { off.abort(); slot.replaceChildren(key); key.removeAttribute('style'); key.hidden = false; } };
}
