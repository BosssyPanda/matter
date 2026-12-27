/** Only sets the names of the settings and says what it is; the look is all CSS. */
export function mount(root, options = {}) {
  let o = { place: 'In the middle', way: 'Across', kind: 'Groove', ...options }; const word = root.querySelector('.mt-divider__word');
  const draw = () => { Object.assign(root.dataset, { place: o.place, way: o.way, kind: o.kind }); root.setAttribute('aria-orientation', o.way === 'Upright' ? 'vertical' : 'horizontal'); const text = word.textContent.trim(); if (text) root.setAttribute('aria-label', text); else root.removeAttribute('aria-label'); };
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() {} };
}
