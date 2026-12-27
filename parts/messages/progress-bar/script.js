import { run, tell } from 'keys';

const STATES = { Running: 'run', 'Length unknown': 'open', Done: 'good', Stopped: 'wrong' };
export function mount(root, options = {}) {
  let o = { value: 64, state: 'Running', ...options }, seen = null, stop = () => {}; const rail = root.querySelector('[role="progressbar"]'), fill = root.querySelector('.mt-progress-bar__fill'), figure = root.querySelector('.mt-progress-bar__value'), off = new AbortController();
  function draw() {
    const state = STATES[o.state] ?? 'run', to = state === 'good' ? 100 : Math.max(0, Math.min(100, Number(o.value) || 0)), from = seen ?? to; seen = to; stop(); root.dataset.state = state; root.style.setProperty('--far', `${to}%`); fill.toggleAttribute('data-none', to === 0);
    if (state === 'open') rail.removeAttribute('aria-valuenow'); else rail.setAttribute('aria-valuenow', String(Math.round(to)));
    if (state === 'open') figure.textContent = ''; else if (state === 'good') figure.innerHTML = '{{icon:check}}'; else stop = run(from === to ? 0 : 420, (t) => { figure.textContent = `${Math.round(from + (to - from) * t)} %`; });
  }
  root.querySelector('.mt-progress-bar__key').addEventListener('click', (e) => tell(root, e.currentTarget.textContent), { signal: off.signal });
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { stop(); off.abort(); } };
}
