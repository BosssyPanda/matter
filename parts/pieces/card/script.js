import { tell } from 'keys';

/** `to` is the address for "The whole card": { to: '/orders/1041' }. The event mt-change tells of every press. */
export function mount(root, options = {}) {
  let o = { place: 'Above', press: 'A key', to: '#card', ...options }; const link = root.querySelector('a'), off = new AbortController(), on = { signal: off.signal };
  const draw = () => { root.dataset.place = o.place; root.dataset.press = o.press; if (o.press === 'The whole card') link.setAttribute('href', o.to); else link.removeAttribute('href'); };
  link.addEventListener('click', (e) => { if (!link.hasAttribute('href')) return; if (o.to.startsWith('#')) e.preventDefault(); tell(root, 'open'); }, on); root.querySelector('button').addEventListener('click', (e) => tell(root, e.currentTarget.textContent), on);
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); } };
}
