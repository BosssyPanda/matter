import type { Passage } from '../types';
import { HIT, mk, steel } from './util';

/** A riveted plate comes down from above, hits, and keeps falling. */
let plate: HTMLElement;
const passage: Passage = {
  hits: [0.5],
  build(host) {
    plate = mk(host, 'px-plate', `position:absolute;inset:0;${steel('weathered-steel')}box-shadow:0 46px 0 ${HIT};`);
    const rivets = 'radial-gradient(circle 8px at 50% 50%, #d9d0c4 0 35%, #5a3a28 40% 70%, #1c120c 75% 100%) 0 0 / 120px 40px repeat-x';
    mk(plate, 'px-rv', `position:absolute;left:40px;right:40px;top:40px;height:40px;background:${rivets};`);
    mk(plate, 'px-rv', `position:absolute;left:40px;right:40px;bottom:40px;height:40px;background:${rivets};`);
  },
  draw(t, c) {
    const ty = t < 0.5 ? -(1 - (t / 0.5) ** 2) * 104 : ((t - 0.5) / 0.5) ** 2 * 108;
    c.put(t < 0.5 ? c.from : c.to, { zIndex: 1 });
    c.put(plate, { transform: `translateY(${ty}%)` });
  },
};
export default passage;
