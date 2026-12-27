import { calm, parts, tell } from 'keys';

/** On your own page: put the key first in <body> and give `to` a selector: { to: 'main' }. The sample page goes. */
export function mount(root, options = {}) {
  let o = { menu: '', shown: false, to: '', ...options }; const key = root.querySelector('.mt-skip-link__key'), page = root.querySelector('.mt-skip-link__page'), menu = root.querySelector('nav'), own = root.querySelector('.mt-skip-link__main'), off = new AbortController(), on = { signal: off.signal };
  const draw = () => { root.toggleAttribute('data-shown', !!o.shown); root.toggleAttribute('data-own', !!o.to); page.hidden = !!o.to; menu.replaceChildren(...String(o.menu).split(',').map((s) => s.trim()).filter(Boolean).map((n) => parts('a', { href: `#${n.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-')}` }, n))); };
  key.addEventListener('click', (e) => { const goal = o.to ? root.getRootNode().querySelector(o.to) : own; if (!goal) return; e.preventDefault(); if (!goal.hasAttribute('tabindex')) goal.tabIndex = -1; goal.focus({ preventScroll: true }); goal.scrollIntoView({ block: o.to ? 'start' : 'nearest', behavior: calm() ? 'auto' : 'smooth' }); tell(root, 'skipped'); }, on);
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }, on);
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); menu.replaceChildren(); } };
}
