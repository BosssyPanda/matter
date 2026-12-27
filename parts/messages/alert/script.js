import { calm, tell } from 'keys';

const KINDS = { Note: ['', '{{icon:info-mark}}'], Good: ['good', '{{icon:check}}'], 'Look out': ['wait', '{{icon:exclaim}}'], Wrong: ['wrong', '{{icon:close}}'] };
export function mount(root, options = {}) {
  let o = { state: 'Look out', close: true, ...options }; const off = new AbortController(), on = { signal: off.signal }, shut = root.querySelector('.mt-alert__close'), mark = root.querySelector('.mt-alert__sign');
  const draw = () => { const [state, sign] = KINDS[o.state] ?? KINDS.Note; root.dataset.state = state; root.setAttribute('role', state === 'wait' || state === 'wrong' ? 'alert' : 'status'); mark.dataset.state = state; mark.innerHTML = sign; shut.hidden = !o.close; root.hidden = false; };
  const leave = (why) => { tell(root, why); const end = () => { root.hidden = true; }; if (calm()) end(); else root.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(.985)' }], { duration: 150, easing: 'ease-in' }).finished.then(end, end); };
  shut.addEventListener('click', () => leave('closed'), on); for (const k of root.querySelectorAll('.mt-alert__key')) k.addEventListener('click', () => { if (k.dataset.do === 'second') leave(k.textContent); else tell(root, k.textContent); }, on);
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); } };
}
