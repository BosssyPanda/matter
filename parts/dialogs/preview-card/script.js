import { float, tell, unit } from 'keys';

/** `wait` is the pause in milliseconds before the card comes. */
export function mount(root, options = {}) {
  let o = { open: false, wait: 320, ...options }, tie = null, timer = 0; const link = root.querySelector('.mt-preview-card__link'), box = root.querySelector('.mt-preview-card__box'), off = new AbortController(), on = { signal: off.signal };
  function hide() { clearTimeout(timer); if (!tie) return; tie.close(); tie = null; box.removeAttribute('data-in'); tell(root, false); }
  function show(still) { clearTimeout(timer); if (tie) return; if (!still) box.dataset.in = ''; tie = float(link, box, { side: 'bottom', align: 'start', gap: 11 * unit(root), shift: -14 * unit(root), signal: off.signal }); tell(root, true); }
  const soon = (fn, ms) => { clearTimeout(timer); timer = setTimeout(fn, ms); };
  link.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch' && !tie) soon(() => show(), o.wait); else clearTimeout(timer); }, on); link.addEventListener('pointerleave', () => soon(hide, 180), on); box.addEventListener('pointerenter', () => clearTimeout(timer), on); box.addEventListener('pointerleave', () => soon(hide, 180), on);
  link.addEventListener('focus', () => { if (link.matches(':focus-visible')) show(); }, on); link.addEventListener('blur', hide, on); document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && tie) { e.preventDefault(); hide(); } }, on); box.querySelector('img').addEventListener('load', () => tie?.place(), on);
  const draw = () => { if (o.open) show(true); else hide(); }; draw(); return { update(next) { o = { ...o, ...next }; draw(); tie?.place(); }, destroy() { hide(); off.abort(); } };
}
