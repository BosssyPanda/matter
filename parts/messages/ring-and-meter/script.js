import { parts, run } from 'keys';

export function mount(root, options = {}) {
  let o = { value: 38, most: 60, unit: 'kg', low: 15, shape: 'Ring and lamps', ...options }, seen = null, stop = () => {}; const arc = root.querySelector('.mt-ring-and-meter__arc'), value = root.querySelector('.mt-ring-and-meter__value'), lamps = root.querySelector('.mt-ring-and-meter__lamps');
  lamps.replaceChildren(...Array.from({ length: 14 }, (_, i) => parts('i', { style: `--at: ${i}` })));
  function draw() {
    const most = Math.max(1, Number(o.most) || 1), to = Math.max(0, Math.min(Number(o.value) || 0, most)), from = seen ?? to, share = to / most, unit = String(o.unit).trim(), say = (n) => Number(n).toLocaleString('en-US'); seen = to; stop();
    root.dataset.shape = o.shape; root.toggleAttribute('data-low', to < o.low); arc.style.setProperty('--far', (share * 100).toFixed(2)); arc.toggleAttribute('data-none', !to);
    [...lamps.children].forEach((i, n) => i.toggleAttribute('data-on', to > 0 && n < Math.max(1, Math.round(share * 14)))); root.querySelector('.mt-ring-and-meter__of').textContent = `of ${say(most)} ${unit}`.trim(); root.querySelector('.mt-ring-and-meter__figure').textContent = `${say(to)} ${unit}`.trim();
    for (const [k, v] of [['max', most], ['now', to], ['text', `${say(to)} of ${say(most)} ${unit}${to < o.low ? ', low' : ''}`]]) root.setAttribute(`aria-value${k}`, String(v)); stop = run(from === to ? 0 : 420, (t) => { value.textContent = say(Math.round(from + (to - from) * t)); });
  }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { stop(); lamps.replaceChildren(); } };
}
