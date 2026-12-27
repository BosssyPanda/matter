import { parts } from 'keys';

const COUNT = { 'Ring of lamps': 12, 'Row of keys': 5, 'Three lamps': 3 };
export function mount(root, options = {}) {
  let o = { shape: 'Ring of lamps', side: 'Below', ...options }; const sign = root.querySelector('.mt-loader__sign');
  const draw = () => { root.dataset.shape = o.shape; root.dataset.side = o.side; const n = COUNT[o.shape] ?? 12; if (sign.children.length !== n) sign.replaceChildren(...Array.from({ length: n }, (_, i) => parts('i', { style: `--at: ${i}` }))); };
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { sign.replaceChildren(); } };
}
