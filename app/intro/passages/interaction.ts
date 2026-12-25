import { sm } from '../engine';
import type { Passage } from '../types';

/** The plate shrinks into its block and drops into the rack. */
const passage: Passage = {
  draw(t, c) {
    const r = c.rack(11), e = sm(Math.min(1, t / 0.7)), d = t > 0.7 ? ((t - 0.7) / 0.3) ** 2 : 0;
    const sx = 1 + (r.w / c.W - 1) * e, sy = 1 + (r.h / c.H - 1) * e;
    c.put(c.from, { zIndex: 5, transformOrigin: '0 0', transform: `translate(${(r.x * e).toFixed(1)}px, ${(r.y * e + d * 110).toFixed(1)}px) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`, boxShadow: `${30 * (1 - e) + 8}px ${30 * (1 - e) + 8}px 0 rgb(0 3 8 / .4)` });
    c.put(c.to, { zIndex: 1 });
  },
};
export default passage;
