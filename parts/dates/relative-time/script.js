import { float, unit } from 'keys';

const STEPS = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
/** `at` is the moment itself: a date, or its text. Without it, `minutes` ago counts from the moment the part starts. */
export function mount(root, options = {}) {
  let o = { at: null, minutes: 3, tongue: 'en', short: false, fresh: 5, ...options }, at = 0, timer = 0, tip = null, wait = 0; const time = root.querySelector('time'), full = root.querySelector('.mt-relative-time__full'), off = new AbortController(), on = { signal: off.signal };
  function draw() {
    const s = Math.round((at - Date.now()) / 1000), [name, n] = STEPS.find(([, k]) => Math.abs(s) >= k * .96) ?? ['minute', 60], form = new Intl.RelativeTimeFormat(o.tongue, { numeric: 'auto', style: o.short ? 'narrow' : 'long' }), v = Math.round(s / n); time.textContent = Math.abs(s) < 45 ? form.format(0, 'second') : form.format(v || Math.sign(s), name);
    root.toggleAttribute('data-fresh', s <= 0 && -s < o.fresh * 60); clearTimeout(timer); timer = setTimeout(draw, Math.abs(s) < 3600 ? 10000 : 60000);
  }
  function start() { at = o.at ? new Date(o.at).getTime() : Date.now() - o.minutes * 60000; const d = new Date(at); time.dateTime = d.toISOString(); full.textContent = new Intl.DateTimeFormat(o.tongue === 'en' ? 'en-GB' : o.tongue, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(d); draw(); }
  const show = () => { if (!tip) tip = float(time, full, { side: 'top', align: 'centre', gap: 10 * unit(root), signal: off.signal }); }, hide = () => { clearTimeout(wait); tip?.close(); tip = null; };
  time.addEventListener('pointerenter', () => { clearTimeout(wait); wait = setTimeout(show, 160); }, on); time.addEventListener('pointerleave', hide, on); time.addEventListener('focus', () => { if (time.matches(':focus-visible')) show(); }, on); time.addEventListener('blur', hide, on); time.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); }, on);
  start(); return { update(next) { o = { ...o, ...next }; start(); }, destroy() { hide(); clearTimeout(timer); off.abort(); time.textContent = ''; full.textContent = ''; root.removeAttribute('data-fresh'); } };
}
