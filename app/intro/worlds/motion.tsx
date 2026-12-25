import { Block } from '../../block';
import { Frame, Say, WorldRoot } from '../kit';
import type { Act, WorldProps } from '../types';
import { slotOf } from '../act-kit';
import './motion.css';

/** Motion: an empty floor with taped marks. Concrete, steel and the plate with the words fall onto their marks, one after another. */
export default function MotionWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib} className="floor">
      <i className="w-mark m1" aria-hidden="true" /><i className="w-mark m2" aria-hidden="true" /><i className="w-mark m3" aria-hidden="true" />
      <Block finish="concrete" high={40} className="w-slab p1"><span className="w-name big cut">{p.lib.name}</span></Block>
      <Frame part={p.part} className="w-steel p2" high={56} />
      <Say {...p} plate="dark" className="w-words p3" />
    </WorldRoot>
  );
}

/** The three fall one after another, each a hit (or already fell during the passage); the billboard turns the moment its frame has landed. */
export const act: Act = async (c) => {
  if (!slotOf(c)) return;
  const parts = [...c.root.querySelectorAll<HTMLElement>('.p1, .p2, .p3')];
  const turn = () => { const b = c.part.find('button.mt-prism-billboard__turn'); if (!c.part.press(b)) c.part.replay(); };
  if (parts.every((s) => s.dataset.in !== undefined)) { await c.wait(120); turn(); return; }
  for (const s of parts) {
    if (c.signal.aborted) return;
    s.dataset.in = ''; await c.wait(150);
    const r = s.getBoundingClientRect(); c.hit({ x: r.left + r.width / 2, y: r.bottom, amp: 8, dust: 34 });
    if (s.classList.contains('p2')) turn();
    await c.wait(260);
  }
};
