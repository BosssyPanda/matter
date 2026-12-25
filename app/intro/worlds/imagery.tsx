import { Frame, Say, WorldRoot } from '../kit';
import type { Act, WorldProps } from '../types';
import { slotOf } from '../act-kit';
import './imagery.css';

/** Imagery: the word cut through the wall as large as the screen allows, the words in a band below. */
export default function ImageryWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib} dark>
      <Frame part={p.part} className="w-wall" finish="bottle-green-glass" high={40} />
      <Say {...p} className="w-band" />
    </WorldRoot>
  );
}

/** The picture behind the letters pulls back once, deep. */
export const act: Act = async (c) => {
  if (!slotOf(c)) return;
  const pull = c.part.find('button.mt-letter-windows__pull');
  const p = pull ? c.part.center(pull) : c.part.at(0.5, 0.45);
  await c.wait(150); c.part.down(p.x, p.y);
  await c.wait(1000); c.part.up(p.x, p.y);
  await c.wait(300);
};
