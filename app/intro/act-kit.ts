import type { ActCtx } from './types';

/** Small helpers shared by the acts. Add to this file, never change what is here. */

/** Moves the part's pointer along a path of fractions of its window, in ms. */
export function sweep(c: ActCtx, path: [number, number][], ms: number) {
  const segs = path.slice(1).map((p, i) => Math.hypot(p[0] - path[i][0], p[1] - path[i][1])), len = segs.reduce((a, b) => a + b, 0) || 1;
  return c.frames(ms, (t) => {
    let d = t * len, i = 0; while (i < segs.length - 1 && d > segs[i]) { d -= segs[i]; i++; }
    const u = segs[i] ? Math.min(1, d / segs[i]) : 1, a = path[i], b = path[i + 1] ?? a;
    const p = c.part.at(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u); c.part.move(p.x, p.y);
  });
}

/** Where an element of the part stands on the screen (the middle of it). */
export function onScreen(c: ActCtx, slot: Element | null, el: Element | null) {
  if (!slot || !el) return null;
  const s = slot.getBoundingClientRect(), k = Number((slot as HTMLElement).dataset.k) || 1, b = c.part.box(el);
  return { x: s.left + (b.x + b.w / 2) * k, y: s.top + (b.y + b.h / 2) * k };
}

export const luminance = (hex: string) => { const n = parseInt(hex.replace('#', ''), 16), f = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };

export const slotOf = (c: ActCtx) => c.root.querySelector<HTMLElement>('[data-slot]');
