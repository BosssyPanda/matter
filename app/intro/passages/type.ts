import type { Passage } from '../types';
import { HIT } from './util';

/** A slab of red enamel falls from above like a guillotine. It hits at the very end. */
const passage: Passage = {
  draw(t, c) {
    const u = t * t;
    c.put(c.from, { zIndex: 1 });
    c.put(c.to, { zIndex: 5, transform: `translateY(${-(1 - u) * 104}%)`, boxShadow: `0 46px 0 ${HIT}`, borderBottom: '14px solid #26282a' });
  },
};
export default passage;
