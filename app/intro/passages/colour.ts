import { sm } from '../engine';
import type { Passage } from '../types';
import { HIT, mk, steel } from './util';

/** A heavy plate shoves the red world out to the left. */
let plate: HTMLElement;
const passage: Passage = {
  build(host) { plate = mk(host, 'px-plate', `position:absolute;top:0;bottom:0;width:120px;${steel()}box-shadow:inset 6px 0 0 rgb(255 255 255 / .35), 40px 0 0 ${HIT};border-left:3px solid rgb(0 0 0 / .5);`); },
  draw(t, c) {
    const e = sm(t), travel = c.W + 120;
    c.put(c.from, { zIndex: 5, transform: `translateX(${-e * travel}px)`, boxShadow: `38px 0 0 ${HIT}` });
    c.put(c.to, { zIndex: 1 });
    c.put(plate, { left: `${c.W - e * travel}px`, transform: 'translateX(0)' });
  },
};
export default passage;
