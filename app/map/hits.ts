/** What a hit does: the board is kicked, dust flies from the edge that landed, the neighbours are shoved and settle.
 *  Everything uses transform and opacity, everything can be interrupted, nothing adds up (a new kick replaces the old one). */
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let kicking: Animation | undefined;
/** Pushes the whole board `amp` px (5 to 9) down and a little sideways, gone in 240 ms. Never more than 10 px, however fast the hits come. */
export function kick(board: HTMLElement | null, amp = 7) {
  if (!board || calm()) return;
  kicking?.cancel();
  const a = Math.min(9, Math.max(3, amp));
  kicking = board.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${a * 0.35}px,${a}px)`, offset: 0.18 }, { transform: `translate(${-a * 0.2}px,${-a * 0.25}px)`, offset: 0.55 }, { transform: 'translate(0,0)' }], { duration: 240, easing: 'ease-out' });
}

const GRAIN = ['#8a9096', '#a3a8ac', '#7d878e', '#b9bcbc'];
/** Up to 60 grains thrown from the given edges of a rectangle (board pixels), gone in about 450 ms. */
export function dust(layer: HTMLElement | null, r: { x: number; y: number; w: number; h: number }, edges: ('bottom' | 'left' | 'right')[] = ['bottom', 'left', 'right'], n = 44) {
  if (!layer || calm()) return;
  const live = layer.childElementCount;
  const count = Math.max(0, Math.min(n, 60 - live));
  for (let i = 0; i < count; i++) {
    const edge = edges[i % edges.length];
    const t = Math.random();
    const x = edge === 'bottom' ? r.x + t * r.w : edge === 'left' ? r.x : r.x + r.w;
    const y = edge === 'bottom' ? r.y + r.h : r.y + 40 + t * (r.h - 40);
    const dir = edge === 'left' ? -1 : edge === 'right' ? 1 : (Math.random() - 0.5) * 0.8;
    const size = 3 + Math.random() * 6;
    const g = document.createElement('i');
    g.style.cssText = `left:${x}px;top:${y}px;width:${size}px;height:${size}px;background:${GRAIN[i % GRAIN.length]}`;
    layer.append(g);
    const dx = edge === 'bottom' ? dir * (30 + Math.random() * 60) : dir * (24 + Math.random() * 70);
    const dy = edge === 'bottom' ? 10 + Math.random() * 46 : (Math.random() - 0.3) * 60;
    g.animate([{ transform: 'translate(0,0) scale(1)', opacity: 0.95 }, { transform: `translate(${dx}px,${dy}px) scale(.25)`, opacity: 0 }], { duration: 330 + Math.random() * 150, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' }).onfinish = () => g.remove();
  }
}

/** The shove: neighbours are pushed `px` away from the hit and drop back, 90 ms out, 170 ms home. */
export function shove(el: Element | null, dir: { x: number; y: number }, px = 6) {
  if (!el || calm()) return;
  el.animate([{ translate: '0 0' }, { translate: `${dir.x * px}px ${dir.y * px}px`, offset: 0.35, easing: 'ease-in' }, { translate: '0 0' }], { duration: 260, easing: 'ease-out' });
}

/** A part drops in from above, lands, hops once and settles. Used for what comes into a place after a swap. */
export function slam(el: Element | null, from = -26, ms = 300, delay = 0) {
  if (!el || calm()) return;
  el.animate([{ translate: `0 ${from}px`, easing: 'cubic-bezier(.6,0,1,.6)' }, { translate: '0 0', offset: 0.62 }, { translate: '0 -5px', offset: 0.8, easing: 'ease-in' }, { translate: '0 0' }], { duration: ms, delay, fill: 'backwards' });
}
