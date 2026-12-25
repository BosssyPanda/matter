import { sm } from '../engine';
import type { Passage } from '../types';
import { mk } from './util';

/** The dial's knurled edge grows until you are standing inside it. */
let dial: HTMLElement;
const passage: Passage = {
  build(host) { dial = mk(host, 'px-dial', 'position:absolute;background:url(/assets/hardware/dial.webp) 50% 50% / 100% 100% no-repeat;-webkit-mask-image:radial-gradient(circle closest-side, transparent 0 57%, #000 59%);mask-image:radial-gradient(circle closest-side, transparent 0 57%, #000 59%);'); },
  draw(t, c) {
    const e = sm(t), { W, H } = c, S = 480 * Math.pow(3600 / 480, e), cx = W / 2, cy = 24 + (H - 124) / 2;
    c.put(c.from, { zIndex: 1 });
    c.put(c.to, { zIndex: 5, clipPath: `circle(${(0.295 * S).toFixed(0)}px at ${cx}px ${cy}px)` });
    c.put(dial, { left: `${cx - S / 2}px`, top: `${cy - S / 2}px`, width: `${S}px`, height: `${S}px`, transform: `rotate(${e * 420}deg)` });
  },
};
export default passage;
