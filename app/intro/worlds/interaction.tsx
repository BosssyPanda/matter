import { Block } from '../../block';
import { Say, Slot, WorldRoot } from '../kit';
import type { Act, WorldProps } from '../types';
import { slotOf } from '../act-kit';
import './interaction.css';

/** Interaction: the whole world is one thick plate, the kind's name pressed into it. */
export default function InteractionWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib} dark>
      <div className="w-stage">
        <Block finish="oxide-rubber" high={30} className="w-slab">
          <div className="w-card"><Slot part={p.part} scale={p.def.scale} className="w-tilt" /></div>
          <Say {...p} className="w-on" />
        </Block>
      </div>
    </WorldRoot>
  );
}

/** The plate leans once, as if somebody set it down. Then the magnet runs along the word by itself, once there and back, and after that it is the visitor's. */
export const act: Act = async (c) => {
  const slab = c.root.querySelector<HTMLElement>('.w-slab'), slot = slotOf(c); if (!slab || !slot) return;
  c.cleanup(() => { slab.style.transform = ''; });
  await c.frames(900, (t) => { const a = Math.sin(t * Math.PI * 2) * 4 * (1 - t); slab.style.transform = `rotateY(${a.toFixed(2)}deg) rotateX(${(Math.sin(t * Math.PI) * -1.5).toFixed(2)}deg)`; });
  slab.style.transform = '';
  const { w, h } = c.part.size;
  // from beside the last letter to the first one and back again, so that the word stands whole when the magnet rests
  await c.frames(2100, (t) => { const u = t < 0.5 ? t * 2 : 2 - t * 2, e = u * u * (3 - 2 * u); c.part.move(w * (0.95 - 0.83 * e), h * (0.5 + 0.28 * t + 0.2 * Math.sin(t * Math.PI * 5) * (1 - t * 0.6))); });
  c.forwardPointer();
};
