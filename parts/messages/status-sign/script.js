import { tell } from 'keys';

const ALL = ['Live', 'Busy', 'Free', 'Off'];
/** `press: false` makes it a plain sign that nobody can switch. */
export function mount(root, options = {}) {
  let o = { state: 'Live', words: '', press: true, ...options }; const word = root.querySelector('.mt-status-sign__word'), off = new AbortController();
  const name = (s) => String(o.words).split(',')[ALL.indexOf(s)]?.trim() || s, draw = () => { root.dataset.state = o.state.toLowerCase(); root.disabled = !o.press; if (word.textContent !== name(o.state)) word.textContent = name(o.state); };
  root.addEventListener('click', () => { o.state = ALL[(ALL.indexOf(o.state) + 1) % ALL.length]; draw(); tell(root, name(o.state), { state: o.state }); }, { signal: off.signal });
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); } };
}
