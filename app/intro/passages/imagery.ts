import { sm } from '../engine';
import type { Passage } from '../types';

/** You fall through the O: the board rushes past and the picture is all there is. */
const HOLE = { x: 0.32, y: 0.49 };
const passage: Passage = {
  draw(t, c) {
    if (t < 0.6) {
      const u = sm(t / 0.6), s = Math.pow(60, u), box = (c.from.querySelector('.w-wall') ?? c.from).getBoundingClientRect();
      c.put(c.from, { zIndex: 1, transformOrigin: `${box.left + box.width * HOLE.x}px ${box.top + box.height * HOLE.y}px`, transform: `scale(${s.toFixed(3)})` });
      c.put(c.to, { zIndex: 0 });
    } else {
      const u = 1 - sm((t - 0.6) / 0.4);
      c.put(c.to, { zIndex: 1, transformOrigin: '50% 45%', transform: `scale(${(1 + 2.4 * u * u).toFixed(3)})` });
    }
  },
};
export default passage;
