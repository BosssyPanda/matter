import { Say, Slot, WorldRoot } from '../kit';
import type { Act, WorldProps } from '../types';
import { slotOf, sweep } from '../act-kit';
import './sections.css';

/** Sections: a finished piece of a page, full width, no frame. The words on a rust plate riveted over its lower corner. */
export default function SectionsWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib} dark>
      <Slot part={p.part} scale={p.def.scale} className="w-page" />
      <Say {...p} plate="dark" className="w-rust" />
    </WorldRoot>
  );
}

/** The three weights are lifted by their rings one after another. */
export const act: Act = async (c) => {
  if (!slotOf(c)) return;
  const w = c.part.all('label.mt-cast-weights__weight');
  const order = w.length >= 3 ? [w[1], w[2], w[0]] : [];
  if (order.length) { await c.wait(160); for (const el of order) { c.part.press(el); await c.wait(520); } }
  else { await sweep(c, [[0.5, 0.5], [0.8, 0.45], [0.3, 0.5]], 900); }
  c.forwardPointer();
};
