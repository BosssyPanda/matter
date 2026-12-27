import { float, leave, say, tell, unit } from 'keys';

export function mount(root, options = {}) {
  let o = { link: '', side: 'bottom', align: 'centre', open: false, ...options }, tie = null, stop = () => {}, timer = 0; const key = root.querySelector('.mt-popover__key'), box = root.querySelector('.mt-popover__box'), field = root.querySelector('.mt-popover__in'), copy = root.querySelector('.mt-popover__copy'), off = new AbortController(), on = { signal: off.signal };
  function shut(back) { if (!tie) return; tie.close(); tie = null; stop(); box.removeAttribute('data-in'); key.removeAttribute('data-down'); key.setAttribute('aria-expanded', 'false'); if (back) key.focus({ preventScroll: true }); tell(root, false, { open: false }); }
  function open(quiet) { shut(); tie = float(key, box, { side: o.side, align: o.align, gap: 15 * unit(root), signal: off.signal }); key.dataset.down = ''; key.setAttribute('aria-expanded', 'true'); if (!quiet) { box.dataset.in = ''; box.querySelector('button').focus({ preventScroll: true }); tell(root, true, { open: true }); } stop = leave([box, key], (why) => { if (!quiet || why !== 'focus') shut(why === 'escape'); }); }
  key.addEventListener('click', () => { if (tie) shut(); else open(); }, on); field.addEventListener('focus', () => field.select(), on);
  copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(field.value); } catch { field.select(); document.execCommand('copy'); } copy.textContent = 'Copied'; say(root, 'Address copied'); clearTimeout(timer); timer = setTimeout(() => { copy.textContent = 'Copy'; }, 1500); }, on);
  root.querySelector('.mt-popover__check').addEventListener('change', (e) => tell(root, { change: e.target.checked }), on);
  function draw(was) { field.value = o.link; if (o.open) { if (!tie || was) open(true); } else if (was) shut(); } draw();
  return { update(next) { const was = !!tie; o = { ...o, ...next }; draw(was); }, destroy() { clearTimeout(timer); off.abort(); stop(); tie?.close(); tie = null; box.removeAttribute('data-in'); key.removeAttribute('data-down'); key.setAttribute('aria-expanded', 'false'); copy.textContent = 'Copy'; field.value = ''; root.querySelector(':scope > [data-say]')?.remove(); } };
}
