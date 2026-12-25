import { sm } from '../engine';
import type { Passage } from '../types';

/** The Type block grows out of its place in the rack until it is the whole screen. */
const passage: Passage = {
  draw(t, c) {
    const e = sm(t), r = c.rack(0);
    c.put(c.from, { zIndex: 1 });
    c.put(c.to, { zIndex: 5, clipPath: `inset(${r.y * (1 - e)}px ${(c.W - r.x - r.w) * (1 - e)}px ${(c.H - r.y - r.h) * (1 - e)}px ${r.x * (1 - e)}px round 4px)` });
  },
};
export default passage;
