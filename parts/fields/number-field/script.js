import { calm, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { value: 1, min: 0, max: 100, step: 1, unit: '', ...options }, now = 0, timer = 0; const el = root.querySelector('input'), keys = [...root.querySelectorAll('.mt-number-field__key')], unit = root.querySelector('.mt-number-field__unit'), off = new AbortController(), on = { signal: off.signal };
  const num = (v) => Number(String(v).replace(',', '.')), tidy = (v) => Number(Math.min(Math.max(o.min, o.max), Math.max(o.min, v)).toFixed(6));
  function put(v, from) {
    const was = now; now = tidy(Number.isFinite(v) ? v : now); el.value = String(now); el.style.setProperty('--long', String(Math.max(2, el.value.length))); el.setAttribute('aria-valuenow', now); el.setAttribute('aria-valuemin', o.min); el.setAttribute('aria-valuemax', o.max); if (o.unit) el.setAttribute('aria-valuetext', `${now} ${o.unit}`);
    keys[0].disabled = now <= o.min; keys[1].disabled = now >= o.max; if (from && was !== now) { if (!calm()) el.animate([{ transform: `translateY(${from * 34}%)`, opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 150, easing: 'cubic-bezier(.2,.8,.3,1)' }); tell(root, now, { value: now }); }
  }
  const by = (n) => put(now + n * o.step, Math.sign(n)); const rest = () => { clearTimeout(timer); timer = 0; };
  for (const k of keys) {
    const n = Number(k.dataset.by); k.addEventListener('pointerdown', (e) => { if (e.button) return; try { k.setPointerCapture(e.pointerId); } catch { /* gone already */ } by(n); let wait = 380; const again = () => { by(n); wait = Math.max(36, wait * .82); if (!k.disabled) timer = setTimeout(again, wait); }; timer = setTimeout(again, 460); }, on);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) k.addEventListener(t, rest, on); k.addEventListener('click', (e) => { if (!e.detail) by(n); }, on);
  }
  el.addEventListener('keydown', (e) => { const n = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (n) { e.preventDefault(); if (el.value !== String(now)) put(num(el.value)); by(n); } else if (e.key === 'Home') { e.preventDefault(); put(o.min, -1); } else if (e.key === 'End') { e.preventDefault(); put(o.max, 1); } else if (e.key === 'Enter') { const was = now; put(num(el.value)); if (now !== was) tell(root, now, { value: now }); el.select(); } }, on);
  el.addEventListener('input', () => { el.value = el.value.replace(/[^\d.,-]/g, ''); el.style.setProperty('--long', String(Math.max(2, el.value.length))); }, on); el.addEventListener('focus', () => el.select(), on); el.addEventListener('blur', () => { const was = now; put(num(el.value)); if (now !== was) tell(root, now, { value: now }); }, on);
  const show = () => { unit.textContent = o.unit; if (!o.unit) el.removeAttribute('aria-valuetext'); put(num(o.value)); }; show();
  return { update(next) { o = { ...o, ...next }; show(); }, destroy() { rest(); off.abort(); el.value = ''; unit.textContent = ''; for (const k of keys) k.disabled = false; } };
}
