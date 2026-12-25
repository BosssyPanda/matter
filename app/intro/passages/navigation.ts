import { sm } from '../engine';
import type { Passage } from '../types';
import { cl, mk } from './util';

/** The wall is slats. They turn over, row by row. */
const N = 10;
let edges: HTMLElement[] = [];
const passage: Passage = {
  build(host) { edges = Array.from({ length: N }, () => mk(host, 'px-slat', 'position:absolute;left:0;right:0;height:10px;background:linear-gradient(#5d646a,#26282a);box-shadow:0 6px 0 rgb(0 3 8 / .4);')); },
  draw(t, c) {
    const { W, H } = c, h = H / N; let p = '';
    for (let i = 0; i < N; i++) {
      const s = cl((t * 1.75 - i * 0.075) / 0.7), v = h * (1 - sm(s));
      if (v > 0.5) p += `M0 ${(i * h).toFixed(1)}H${W}V${(i * h + v).toFixed(1)}H0Z`;
      c.put(edges[i], { top: `${(i * h + v - 4).toFixed(1)}px`, display: v > 0.5 && v < h - 0.5 ? 'block' : 'none' });
    }
    c.put(c.from, { zIndex: 5, clipPath: p ? `path('${p}')` : 'inset(0 0 100% 0)' });
    c.put(c.to, { zIndex: 1 });
  },
};
export default passage;
