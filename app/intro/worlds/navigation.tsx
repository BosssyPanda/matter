import { Say, Slot, WorldRoot } from '../kit';
import type { Act, ActCtx, WorldProps } from '../types';
import { slotOf } from '../act-kit';
import './navigation.css';

/** Navigation: the rail across the full width, below it the name, enormous. */
export default function NavigationWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib}>
      <Slot part={p.part} scale={p.def.scale} className="w-rail" />
      <div className="w-lid" aria-hidden="true" />
      <Say {...p} className="w-under" />
    </WorldRoot>
  );
}

const MENU = { title: 'MATTER', links: 'Look, Build, Life, Connect', at: 1 };

/** Always (also when the visitor arrived by a jump): the levers carry this library's own menu. */
export const live = (c: ActCtx) => { c.part.send({ type: 'matter:values', values: MENU }); };

/** The plate above lets go, and two levers are pulled, one after the other. After that they are the visitor's. */
export const act: Act = async (c) => {
  const lid = c.root.querySelector<HTMLElement>('.w-lid'); if (!slotOf(c)) return;
  await c.wait(120); if (lid) lid.dataset.open = '';
  await c.wait(200); c.hit({ amp: 4, dust: 12 });
  for (const i of [1, 2]) { await c.wait(520); if (c.part.press(c.part.find(`.mt-lever-frame__tab[data-i="${i}"]`))) { await c.wait(260); c.hit({ amp: 2, dust: 0 }); } }
  await c.wait(500);
};
