import { modal, parts, tell } from 'keys';

export function mount(root, options = {}) {
  let o = { facts: '', side: 'right', open: false, ...options }, answer = 'close'; const box = root.querySelector('dialog'), key = root.querySelector('.mt-side-panel__key'), facts = root.querySelector('dl'), off = new AbortController(), on = { signal: off.signal };
  const move = [{ transform: '' }, { transform: 'none' }], win = modal(box, { move, ms: 300, signal: off.signal, shut() { tell(root, answer, { open: false }); } }), way = () => { move[0].transform = `translateX(${o.side === 'left' ? -106 : 106}%)`; }, shut = (a) => { answer = a; win.close(); };
  key.addEventListener('click', () => { answer = 'close'; way(); win.open(); }, on); root.querySelector('.mt-side-panel__close').addEventListener('click', () => shut('close'), on); root.querySelector('.mt-side-panel__no').addEventListener('click', () => shut('cancel'), on); root.querySelector('.mt-side-panel__yes').addEventListener('click', () => shut('save'), on);
  function draw() { way(); facts.replaceChildren(...String(o.facts).split(';').map((s) => /^\s*([^:]+):\s*(.*?)\s*$/s.exec(s)).filter(Boolean).slice(0, 40).map(([, a, b]) => parts('div', {}, parts('dt', {}, a), parts('dd', {}, b)))); if (o.open) win.open(true); else if (box.hasAttribute('data-quiet')) win.close(); }
  draw(); return { update(next) { o = { ...o, ...next }; draw(); }, destroy() { off.abort(); facts.replaceChildren(); } };
}
