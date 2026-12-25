import { sm } from '../engine';
import type { Passage } from '../types';

/** The sheet tips up on its hinge like a hatch and you fall through. */
const passage: Passage = {
  draw(t, c) {
    const e = sm(t);
    c.put(c.from, { zIndex: 5, transformOrigin: '50% 0', transform: `perspective(1700px) rotateX(${-e * 89}deg)`, filter: `brightness(${1 - 0.6 * e})` });
    c.put(c.to, { zIndex: 1, transform: `scale(${1 + 0.35 * (1 - e) * (1 - e)})`, transformOrigin: '50% 30%' });
  },
};
export default passage;
