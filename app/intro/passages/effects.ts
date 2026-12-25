import { sm } from '../engine';
import type { Passage } from '../types';
import { cl, mk } from './util';

/** A dark ribbed pane sweeps across; behind it the Motion world is already falling into place, left to right as the pane uncovers it. */
let pane: HTMLElement;
const FALL: [string, number, number][] = [['.p1', 0.2, 0.42], ['.p3', 0.3, 0.52], ['.p2', 0.5, 0.74]];
const passage: Passage = {
  hits: [0.42, 0.52, 0.74],
  build(host) {
    pane = mk(host, 'px-pane', 'position:absolute;top:0;height:100%;background:url(/assets/finishes/smoked-glass.webp) 0 0 / 700px;z-index:41;box-shadow:30px 0 0 rgb(0 3 8 / .38);border-left:3px solid rgb(255 255 255 / .55);border-right:3px solid rgb(255 255 255 / .25);');
    mk(pane, 'px-ribs', 'position:absolute;inset:0;background:repeating-linear-gradient(90deg, rgb(255 255 255 / .34) 0 2px, rgb(0 0 0 / .32) 2px 4px, rgb(255 255 255 / .06) 4px 14px, rgb(0 0 0 / .1) 14px 28px);');
  },
  draw(t, c) {
    const pw = Math.round(c.W * 0.2), X = -pw + (c.W + pw) * sm(t);
    c.put(c.to, { zIndex: 1 });
    c.put(c.from, { zIndex: 5, clipPath: `inset(0 0 0 ${Math.max(0, X + pw / 2)}px)` });
    c.put(pane, { width: `${pw}px`, transform: `translateX(${X}px)` });
    // the pieces of the next world fall while it is being uncovered, so there is never a bare floor
    for (const [sel, a, b] of FALL) {
      const el = c.to.querySelector<HTMLElement>(sel); if (!el) continue;
      const u = cl((t - a) / (b - a)); if (t > 0.9) el.dataset.in = '';
      c.put(el, { transition: 'none', transform: `translateY(${(-(1 - u * u) * 130).toFixed(2)}vh)` });
    }
  },
};
export default passage;
