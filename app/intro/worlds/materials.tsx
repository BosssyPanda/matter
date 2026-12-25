import { Say, Slot, WorldRoot } from '../kit';
import type { Act, WorldProps } from '../types';
import { sweep, slotOf } from '../act-kit';
import './materials.css';

/** Materials: one sheet from edge to edge, 70% of the height, the words in a band below. */
export default function MaterialsWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib}>
      <Slot part={p.part} className="w-sheet" />
      <Say {...p} className="w-band" />
    </WorldRoot>
  );
}

/** The lamp crosses the sheet once, a new dent is struck, and the lamp then follows the pointer anywhere on the screen. */
export const act: Act = async (c) => {
  if (!slotOf(c)) return;
  await sweep(c, [[0.04, 0.45], [0.5, 0.3], [0.96, 0.55]], 1300);
  const p = c.part.at(0.62, 0.45); c.part.click(p.x, p.y);
  await c.wait(400);
  c.forwardPointer();
};
