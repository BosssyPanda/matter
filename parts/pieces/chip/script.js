import { calm, flip, parts, say, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { chips: '', tone: 'Ivory', off: true, hole: true, ...options }, last = null; const list = root.querySelector('ul'), end = new AbortController(), c = 'mt-chip__', all = () => String(o.chips).split(',').map((s) => s.trim()).filter(Boolean);
  function draw() {
    root.dataset.tone = o.tone; root.toggleAttribute('data-hole', !!o.hole); const tags = all();
    list.replaceChildren(...tags.map((t, i) => parts('li', { class: `${c}tag`, 'data-tag': t }, parts('span', {}, t), o.off && parts('button', { class: `${c}off`, type: 'button', 'data-at': i, 'aria-label': `Take off ${t}`, svg: '{{icon:close}}' }))), ...(last && o.off ? [parts('li', {}, parts('button', { class: `${c}back`, type: 'button' }, `Put back ${last.tag}`))] : []));
  }
  /** Draws again, and what stays glides to its new place. */
  function change(chips, focus) { const was = new Map([...list.querySelectorAll('[data-tag]')].map((el) => [el.dataset.tag, el.getBoundingClientRect()])); o.chips = chips.join(', '); draw(); if (!calm()) for (const el of list.querySelectorAll('[data-tag]')) { const a = was.get(el.dataset.tag), b = el.getBoundingClientRect(); if (!a) el.animate([{ scale: 0.7, opacity: 0 }, { scale: 1, opacity: 1 }], { duration: 170, easing: 'cubic-bezier(.3,1.5,.5,1)' }); else if (a.left !== b.left || a.top !== b.top) el.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.2,.8,.3,1)' }); } focus()?.focus({ preventScroll: true }); tell(root, o.chips, { chips: o.chips }); }
  const take = (i) => { const tags = all(), [tag] = tags.splice(i, 1); if (tag === undefined) return; last = { tag, at: i }; change(tags, () => list.querySelectorAll(`.${c}off`)[Math.min(i, tags.length - 1)] ?? list.querySelector(`.${c}back`)); say(root, `${tag} taken off`); };
  list.addEventListener('click', (e) => { const x = e.target.closest(`.${c}off`); if (x) { take(Number(x.dataset.at)); return; } if (!e.target.closest(`.${c}back`) || !last) return; const tags = all(), { tag, at } = last; tags.splice(at, 0, tag); last = null; change(tags, () => list.querySelectorAll(`.${c}off`)[at]); say(root, `${tag} put back`); }, { signal: end.signal });
  list.addEventListener('keydown', (e) => { const x = e.target.closest(`.${c}off`); if (x && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); take(Number(x.dataset.at)); } }, { signal: end.signal });
  draw(); return { update(next) { if ('chips' in next && next.chips !== o.chips) last = null; o = { ...o, ...next }; draw(); }, destroy() { end.abort(); list.replaceChildren(); } };
}
