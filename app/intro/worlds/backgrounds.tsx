import { Say, Slot, WorldRoot } from '../kit';
import type { Act, WorldProps } from '../types';
import { slotOf } from '../act-kit';
import './backgrounds.css';

/** Backgrounds: nothing but water, corner to corner. One plate with the words. */
export default function BackgroundsWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib}>
      <Slot part={p.part} scale={p.def.scale} className="w-floor" />
      <Say {...p} plate="pale" className="w-plate-left" />
    </WorldRoot>
  );
}

/** The ring from the fall runs out over the whole floor. Then quiet: this is the calm one. */
export const act: Act = async (c) => {
  if (!slotOf(c)) return;
  await c.wait(80); const p = c.part.at(0.5, 0.55); c.part.click(p.x, p.y);
};
