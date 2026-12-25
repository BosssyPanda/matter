import { sm } from '../engine';
import type { Passage } from '../types';

/** The first screen is pulled up like a plate and leaves. */
const passage: Passage = {
  draw(t, c) {
    const e = sm(t);
    c.put(c.from, { zIndex: 5, transformOrigin: '0 100%', transform: `translateY(${-e * 104}%) rotate(${-e * 2}deg)`, boxShadow: '0 38px 0 rgb(0 3 8 / .4)' });
    c.put(c.to, { zIndex: 1 });
  },
};
export default passage;
