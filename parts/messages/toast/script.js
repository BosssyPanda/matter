import { calm, drag, flip, parts, say, tell, unit } from 'keys';

/** A message from your own code: root.dispatchEvent(new CustomEvent('mt-show', { detail: { text: 'Saved', action: 'Undo', state: 'good' } })). `stay` is how long one stays in milliseconds, `most` how many are seen at once. */
export function mount(root, options = {}) {
  let o = { messages: '', place: 'Bottom', open: false, stay: 6000, most: 3, ...options }, next = 0; const key = root.querySelector('.mt-toast__key'), stack = root.querySelector('.mt-toast__stack'), live = new Map(), off = new AbortController(), on = { signal: off.signal };
  const signs = { good: '{{icon:check}}', wait: '{{icon:hands}}', wrong: '{{icon:exclaim}}' }, top = () => String(o.place).startsWith('Top');
  /** "Order saved = Undo (good)" */
  const read = () => String(o.messages).split(';').map((s) => /^\s*(.*?)(?:\s*=\s*([^()]*?))?\s*(?:\((good|wait|wrong)\))?\s*$/.exec(s)).filter((m) => m?.[1]).map((m) => ({ text: m[1], action: m[2], state: m[3] }));
  const seen = () => { const is = stack.matches(':popover-open'); if (live.size && !is) stack.showPopover(); else if (!stack.children.length && is) stack.hidePopover(); };
  function out(el, why, way = 0) {
    const m = live.get(el); if (!m) return; live.delete(el); m.clock?.cancel(); if (el.contains(document.activeElement)) (live.size ? [...live.keys()].at(-1).querySelector('button') : key).focus({ preventScroll: true }); tell(root, { text: m.text, why });
    const end = () => { const go = flip([...stack.children].filter((x) => x !== el), 200); el.remove(); go(); seen(); }; if (calm()) { end(); return; }
    el.animate([{ opacity: el.style.opacity || 1, transform: el.style.transform || 'none' }, { opacity: 0, transform: way ? `translateX(${way * 110}%)` : `translateY(${(top() ? -16 : 16) * unit(root)}px) scale(.97)` }], { duration: 170, easing: 'ease-in', fill: 'forwards' }).finished.then(end, end);
  }
  function show(m, still) {
    if (!m?.text) return; let far = 0; const time = parts('i', { class: 'mt-toast__time', 'aria-hidden': 'true' }), timed = !still && m.state !== 'wrong';
    const el = parts('li', { class: 'mt-toast__item', 'data-state': signs[m.state] && m.state }, signs[m.state] && parts('span', { class: 'mt-toast__sign', 'data-state': m.state, 'aria-hidden': 'true', svg: signs[m.state] }), parts('span', { class: 'mt-toast__text' }, m.text), m.action && parts('button', { class: 'mt-toast__act', type: 'button', onclick: () => out(el, m.action) }, m.action), parts('button', { class: 'mt-toast__close', type: 'button', 'aria-label': 'Close this message', svg: '{{icon:close}}', onclick: () => out(el, 'closed') }), timed && time);
    const go = flip(stack.children, 220); if (top()) stack.prepend(el); else stack.append(el); live.set(el, m); seen(); go(); if (!still) { say(root, m.text); if (!calm()) el.animate([{ opacity: 0, transform: `translateY(${(top() ? -26 : 26) * unit(root)}px) scale(.97)` }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.8,.3,1)' }); }
    if (timed) { m.clock = time.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: o.stay, fill: 'forwards' }); m.clock.finished.then(() => out(el, 'time'), () => {}); }
    drag(el, { signal: off.signal, start: (e) => !e.target.closest('button'), move(dx) { far = dx; el.style.transform = `translateX(${dx}px)`; el.style.opacity = String(1 - Math.min(0.75, Math.abs(dx) / el.offsetWidth)); }, end() { if (Math.abs(far) > 90 * unit(root)) { out(el, 'closed', Math.sign(far)); return; } const from = el.style.transform; el.style.transform = el.style.opacity = ''; if (far && !calm()) el.animate([{ transform: from }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.3,1)' }); far = 0; } });
    if (live.size > o.most) out(top() ? [...stack.children].reverse().find((x) => live.has(x)) : [...stack.children].find((x) => live.has(x)), 'full');
  }
  const hold = (is) => { for (const m of live.values()) if (is) m.clock?.pause(); else m.clock?.play(); }, inside = (e) => stack.contains(e.relatedTarget);
  stack.addEventListener('pointerover', () => hold(true), on); stack.addEventListener('pointerout', (e) => { if (!inside(e)) hold(false); }, on); stack.addEventListener('focusin', () => hold(true), on); stack.addEventListener('focusout', (e) => { if (!inside(e)) hold(false); }, on); document.addEventListener('visibilitychange', () => hold(document.hidden), on);
  key.addEventListener('click', () => { const all = read(); if (all.length) show(all[next++ % all.length]); }, on); root.addEventListener('mt-show', (e) => show({ ...e.detail }), on);
  const clear = () => { for (const m of live.values()) m.clock?.cancel(); live.clear(); stack.replaceChildren(); seen(); }, draw = () => { stack.dataset.place = o.place; clear(); if (o.open) { const all = read().slice(0, o.most); for (const m of top() ? all.reverse() : all) show(m, true); } };
  draw(); return { update(n) { o = { ...o, ...n }; draw(); }, destroy() { clear(); off.abort(); } };
}
