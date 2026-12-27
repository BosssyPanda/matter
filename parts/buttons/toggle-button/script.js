import { tell } from 'keys';

const SIGNS = { sun: '{{icon:sun}}', sound: '{{icon:sound}}', heart: '{{icon:heart}}', star: '{{icon:star}}', lock: '{{icon:lock}}', bell: '{{icon:bell}}' };

export function mount(root, options = {}) {
  let o = { on: false, sign: 'none', state: 'ready', ...options }; const sign = root.querySelector('.mt-toggle-button__sign'), off = new AbortController();
  const show = () => { root.setAttribute('aria-pressed', String(!!o.on)); sign.innerHTML = SIGNS[o.sign] ?? ''; root.disabled = o.state === 'off'; };
  root.addEventListener('click', () => { o.on = !o.on; show(); tell(root, o.on, { on: o.on }); }, { signal: off.signal }); show();
  return { update(next) { o = { ...o, ...next }; show(); }, destroy() { off.abort(); sign.innerHTML = ''; root.setAttribute('aria-pressed', 'false'); root.disabled = false; } };
}
