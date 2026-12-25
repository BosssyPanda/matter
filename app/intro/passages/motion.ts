import { sm } from '../engine';
import type { Passage } from '../types';

/** The whole floor breaks loose, tilts and falls away. */
const passage: Passage = {
  draw(t, c) {
    const e = sm(t);
    c.put(c.from, { zIndex: 5, transformOrigin: '100% 100%', transform: `perspective(1800px) translate(${e * 62}%, ${e * 118}%) rotateZ(${e * 17}deg) rotateX(${e * 24}deg)`, boxShadow: '30px 30px 0 rgb(0 3 8 / .4)' });
    c.put(c.to, { zIndex: 1 });
  },
};
export default passage;
