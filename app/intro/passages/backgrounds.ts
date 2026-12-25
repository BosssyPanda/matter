import { sm } from '../engine';
import type { Passage } from '../types';

/** The water rises as a wave front and drains away. */
const passage: Passage = {
  draw(t, c) {
    const { W, H } = c, n = 36, pts: string[] = [];
    const up = Math.min(1, t / 0.25), e = sm(Math.max(0, (t - 0.25) / 0.75));
    for (let i = 0; i <= n; i++) pts.push(`${((W * i) / n).toFixed(0)}px ${(e * (H + 140) - 70 + 34 * Math.sin(i * 0.75 + t * 9) * Math.min(1, e * 6 + up * 0.2) - up * 0).toFixed(0)}px`);
    c.put(c.from, { zIndex: 5, clipPath: `polygon(${pts.join(',')},${W}px ${H}px,0 ${H}px)`, transform: `scale(${1 + 0.03 * up * (1 - e)})`, transformOrigin: '50% 100%' });
    c.put(c.to, { zIndex: 1 });
  },
};
export default passage;
