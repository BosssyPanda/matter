import { parts, tell } from 'keys';

const KINDS = { 'It worked': ['good', '{{icon:check}}', 'status'], 'It did not work': ['wrong', '{{icon:close}}', 'alert'], 'Still waiting': ['wait', '{{icon:hands}}', 'status'] };
export function mount(root, options = {}) {
  let o = { state: 'It worked', facts: '', ...options }, was = null; const lamp = root.querySelector('.mt-result__lamp'), facts = root.querySelector('.mt-result__facts'), off = new AbortController();
  for (const k of root.querySelectorAll('.mt-result__key')) k.addEventListener('click', () => tell(root, k.textContent), { signal: off.signal });
  function draw() {
    const [state, sign, role] = KINDS[o.state] ?? KINDS['It worked']; root.setAttribute('role', role); lamp.dataset.state = state;
    if (was !== state) { lamp.innerHTML = sign; lamp.removeAttribute('data-new'); void lamp.offsetWidth; lamp.dataset.new = ''; was = state; }
    facts.replaceChildren(...String(o.facts).split(';').map((s) => s.split('=').map((t) => t.trim())).filter(([a]) => a).map(([a, b = '']) => parts('div', {}, parts('dt', {}, a), parts('dd', {}, b))));
  }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); facts.replaceChildren(); } };
}
