/** Your own picture of the person: put an <img> into the element with the class "__letter". */
export function mount(root, options = {}) {
  let o = { kind: 'Bar', marks: true, ...options }; const letter = root.querySelector('.mt-quote__letter'), who = root.querySelector('strong');
  const draw = () => { root.dataset.kind = o.kind; root.toggleAttribute('data-marks', !!o.marks); if (!letter.querySelector('img')) letter.textContent = who.textContent.trim().charAt(0).toUpperCase(); };
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() {} };
}
