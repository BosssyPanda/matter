// The drawing is 1440 x 900 on a computer. A window of another shape shows more of the lake around it, never less of the drawing.
// Upright windows (phones) get a drawing of their own. Everything that depends on the size of the window is worked out again when that changes.
export const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** An upright window, and the size of the drawing. */
export let TALL = false, W0 = 1440, H0 = 900;
/** What the window shows of the lake, where the drawing begins in it, and the scale from the drawing to the window. */
export let VW = 1440, VH = 900, OX = 0, OY = 0, SC = 1;
/** Real pixels of the window. */
export let DPR = 1, PW = 1440, PH = 900;

export const between = (a, v, b) => Math.min(b, Math.max(a, v));
const measure = () => {
  const w = innerWidth, h = Math.max(1, innerHeight), shape = between(0.42, w / h, 3);
  TALL = shape < 0.95;
  W0 = TALL ? between(380, w, 560) : 1440;
  H0 = TALL ? W0 / shape : 900;
  VW = TALL ? W0 : shape > 1.6 ? 900 * shape : 1440;
  VH = TALL ? H0 : shape > 1.6 ? 900 : 1440 / shape;
  OX = (VW - W0) / 2;
  OY = (VH - H0) / 2;
  SC = w / VW;
  DPR = between(1, devicePixelRatio || 1, 2);
  PW = Math.round(w * DPR);
  PH = Math.round(h * DPR);
};
measure();

const waiting = [];
/** Runs `f` now, and again whenever the window has a new size. */
export const sized = (f) => {
  waiting.push(f);
  f();
};
/** From a place in the window to a place in the drawing. */
export const inside = (x, y) => [x / SC - OX, y / SC - OY];

const fit = (view) => {
  view.style.cssText = `width:${VW}px;height:${VH}px;transform:scale(${SC})`;
  for (const s of view.querySelectorAll('.stage')) s.style.cssText = `left:${OX}px;top:${s.id === 'top' ? 0 : OY}px;width:${W0}px;height:${H0}px`;
};
/** Fits the drawing into the window and keeps it there. `changed` is called after every new size. A phone's address bar and its keyboard do not count. */
export const follow = (view, changed) => {
  let w = innerWidth, h = innerHeight, d = devicePixelRatio, soon = 0;
  fit(view);
  addEventListener('resize', () => {
    clearTimeout(soon);
    soon = setTimeout(() => {
      const typing = document.activeElement?.matches('input, select, textarea'), low = Math.abs(innerHeight - h);
      if (innerWidth === w && devicePixelRatio === d && (!low || (TALL && (typing || low < 120)))) return;
      w = innerWidth;
      h = innerHeight;
      d = devicePixelRatio;
      measure();
      for (const f of waiting) f();
      fit(view);
      changed();
    }, 120);
  });
};
