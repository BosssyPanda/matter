import { sm } from '../engine';
import type { Passage } from '../types';
import { mk, nameOf, steel } from './util';

/** The two halves of the screen slam shut like lift doors, the next name on them, and open. */
let L: HTMLElement, R: HTMLElement, lt: HTMLElement, rt: HTMLElement, shown = '';
const passage: Passage = {
  hits: [0.42],
  build(host) {
    const door = `top:0;height:100%;width:50.3%;${steel()}`;
    L = mk(host, 'px-l', `position:absolute;left:0;${door}box-shadow:34px 0 0 rgb(0 3 8 / .4);border-right:3px solid rgb(0 0 0 / .5);`);
    R = mk(host, 'px-r', `position:absolute;right:0;${door}border-left:3px solid rgb(255 255 255 / .5);`);
    lt = mk(L, 'big cut', 'position:absolute;right:40px;bottom:160px;font-size:96px;line-height:.9;color:#101112;');
    rt = mk(R, 'big cut', 'position:absolute;left:40px;bottom:160px;font-size:96px;line-height:.9;color:#101112;');
  },
  draw(t, c) {
    const close = t < 0.42 ? (t / 0.42) ** 2 : t < 0.55 ? 1 : 1 - sm((t - 0.55) / 0.45);
    const name = nameOf(c.to); if (name !== shown) { shown = name; lt.textContent = name.slice(0, Math.ceil(name.length / 2)); rt.textContent = name.slice(Math.ceil(name.length / 2)); }
    c.put(t < 0.5 ? c.from : c.to, { zIndex: 1 });
    c.put(L, { transform: `translateX(${-(1 - close) * 101}%)` }); c.put(R, { transform: `translateX(${(1 - close) * 101}%)` });
  },
};
export default passage;
