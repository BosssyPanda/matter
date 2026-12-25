import { Frame, Say, WorldRoot } from '../kit';
import type { Act, WorldProps } from '../types';
import { slotOf } from '../act-kit';
import './layout-kind.css';

/** Layout: five tall doors, and the kind's name is the sixth: a steel spine with the word running up it. */
export default function LayoutWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib}>
      <Say {...p} className="w-spread" />
      <Frame part={p.part} className="w-doors" />
    </WorldRoot>
  );
}

/** The doors open one after another: first, third, fifth, back to the first. */
export const act: Act = async (c) => {
  if (!slotOf(c)) return;
  const hits = c.part.all('button.mt-tall-doors__hit');
  const order = hits.length >= 5 ? [hits[2], hits[4], hits[0]] : [];
  if (order.length) for (const h of order) { c.part.press(h); await c.wait(560); }
  else { for (const fx of [0.5, 0.85, 0.1]) { const p = c.part.at(fx, 0.5); c.part.click(p.x, p.y); await c.wait(560); } }
};
