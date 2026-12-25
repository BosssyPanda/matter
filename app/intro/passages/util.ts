/** Small helpers for building the pieces of a passage. Shared: add, never change. */
export const mk = (host: HTMLElement, cls: string, css = '', html = '') => { const e = document.createElement('div'); e.className = cls; if (css) e.style.cssText = css; if (html) e.innerHTML = html; host.append(e); return e; };
export const HIT = 'rgb(0 3 8 / .4)';
export const steel = (f = 'brushed-steel', size = 760) => `background: url(/assets/finishes/${f}.webp) 0 0 / ${size}px;`;
/** The name of the world on the other side, read from its scene. */
export const nameOf = (scene: HTMLElement) => (scene.getAttribute('aria-label') ?? '').split(':')[0];
export const cl = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
