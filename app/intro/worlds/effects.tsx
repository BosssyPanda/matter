import { Say, Slot, WorldRoot } from '../kit';
import type { Act, WorldProps } from '../types';
import { slotOf } from '../act-kit';
import './effects.css';

/** Effects: the picture fills the screen, the name stands on it, 200 px high. */
export default function EffectsWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib} dark>
      <Slot part={p.part} scale={p.def.scale} className="w-picture" />
      <Say {...p} plate="dark" className="w-name" />
      <div className="w-pane" aria-hidden="true" />
    </WorldRoot>
  );
}

/** The pane of ribbed glass crosses the whole screen once, over the picture and over the name. */
export const act: Act = async (c) => {
  const pane = c.root.querySelector<HTMLElement>('.w-pane'); if (!slotOf(c) || !pane) return;
  const W = c.size.w, pw = Math.round(W * 0.22);
  pane.style.width = `${pw}px`; pane.dataset.on = '';
  await c.frames(1300, (t) => {
    const e = t * t * (3 - 2 * t), x = -pw + (W + pw) * e;
    pane.style.transform = `translateX(${x.toFixed(1)}px)`;
    c.part.send({ type: 'matter:values', values: { pos: Math.round(100 - e * 100) } }); // the part's own glass goes the same way
  });
  delete pane.dataset.on;
  c.part.send({ type: 'matter:values', values: { pos: 78 } });
};
