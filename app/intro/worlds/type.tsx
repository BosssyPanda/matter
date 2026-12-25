import { Frame, Say, WorldRoot } from '../kit';
import type { Act, WorldProps } from '../types';
import { sweep, slotOf } from '../act-kit';
import './type.css';

/** Type: the headline is the screen, the kind's name stands on a narrow upright strip at the right. */
export default function TypeWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib} dark>
      <Frame part={p.part} className="w-big" />
      <Say {...p} className="w-strip" />
    </WorldRoot>
  );
}

/** The letters arrive crushed against the left wall and push themselves out; then an unseen finger walks along the top line. */
export const act: Act = async (c) => {
  const slot = slotOf(c); if (!slot) return;
  await c.wait(60); slot.dataset.go = ''; c.hit({ x: 0, y: c.size.h / 2, amp: 5, dust: 14 });
  await c.wait(520);
  const row = c.part.all('.mt-elbow-room__letter'); const top = row.length ? Math.min(...row.map((l) => c.part.box(l).y)) : 0;
  const first = row.filter((l) => Math.abs(c.part.box(l).y - top) < 20);
  if (first.length) { for (const l of first) { const m = c.part.center(l); c.part.move(m.x, m.y); await c.wait(150); } }
  else await sweep(c, [[0.05, 0.2], [0.95, 0.2]], 800);
  c.part.move(-20, -20);
};
