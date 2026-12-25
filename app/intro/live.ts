import type { ActCtx, Box, PartHandle } from './types';

/** Parts run in iframes. This file puts one in a slot, makes the wheel pass through it, and lets an act touch it with a pointer that is not there. */

export type Mounted = { frame: HTMLIFrameElement; fit(): void; destroy(): void };

export function mountPart(slot: HTMLElement): Mounted | null {
  const src = slot.dataset.src; if (!src || slot.querySelector('iframe')) return null;
  const w = Number(slot.dataset.w) || 1240, h = Number(slot.dataset.h) || 780, fixed = Number(slot.dataset.scale) || 0;
  const frame = document.createElement('iframe');
  frame.title = `${slot.dataset.title ?? 'Part'}, live`; frame.src = src; frame.setAttribute('scrolling', 'no'); frame.tabIndex = -1;
  const fit = () => {
    const W = slot.clientWidth, H = slot.clientHeight; if (!W || !H) return;
    const k = fixed || Math.min(slot.dataset.grow !== undefined ? 1e9 : 1, W / w, H / h);
    frame.style.width = `${W / k}px`; frame.style.height = `${H / k}px`; frame.style.transform = `scale(${k})`; slot.dataset.k = String(k);
  };
  frame.addEventListener('load', () => {
    try {
      const win = frame.contentWindow as (Window & typeof globalThis) | null, doc = frame.contentDocument; if (!win || !doc) return;
      // The wheel always belongs to the page: the part never sees it, and nothing inside can scroll.
      doc.documentElement.style.overflow = 'hidden'; doc.documentElement.style.overscrollBehavior = 'auto';
      win.addEventListener('wheel', (e) => e.stopImmediatePropagation(), { capture: true, passive: true });
      // An act touches a part with a pointer that does not exist: capture calls with its id must not throw.
      const P = win.Element.prototype as Element & Record<string, (id: number) => unknown>;
      for (const m of ['setPointerCapture', 'releasePointerCapture']) { const orig = P[m]; P[m] = function (this: Element, id: number) { try { return orig.call(this, id); } catch { return undefined; } }; }
    } catch { /* another origin: the page keeps the wheel anyway when nothing inside scrolls */ }
  });
  slot.append(frame); fit();
  const seen = new ResizeObserver(fit); seen.observe(slot);
  return { frame, fit, destroy() { seen.disconnect(); frame.src = 'about:blank'; frame.remove(); delete slot.dataset.k; } };
}

export function partHandle(slot: HTMLElement): PartHandle {
  const frame = () => slot.querySelector('iframe') as HTMLIFrameElement | null;
  const doc = () => { try { return frame()?.contentDocument ?? null; } catch { return null; } };
  const win = () => { try { return (frame()?.contentWindow as (Window & typeof globalThis)) ?? null; } catch { return null; } };
  const fire = (type: string, x: number, y: number, buttons = 0, button = 0) => {
    const d = doc(), w = win(); if (!d || !w) return;
    const target = d.elementFromPoint(x, y) ?? d.body;
    const base = { bubbles: true, cancelable: true, composed: true, view: w, clientX: x, clientY: y, screenX: x, screenY: y, button, buttons };
    const pointer = { ...base, pointerId: 1, pointerType: 'mouse', isPrimary: true, width: 1, height: 1, pressure: buttons ? 0.5 : 0 };
    try { target.dispatchEvent(new w.PointerEvent(`pointer${type}`, pointer)); target.dispatchEvent(new w.MouseEvent(`mouse${type}`, base)); } catch { /* the part is gone */ }
  };
  const self: PartHandle = {
    get ready() { const d = doc(); return !!d && d.readyState === 'complete'; },
    get size() { const f = frame(); return { w: f?.clientWidth ?? 0, h: f?.clientHeight ?? 0 }; },
    find: (s) => doc()?.querySelector<HTMLElement>(s) ?? null,
    all: (s) => [...(doc()?.querySelectorAll<HTMLElement>(s) ?? [])],
    box: (el): Box => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; },
    center: (el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; },
    at: (fx, fy) => { const { w, h } = self.size; return { x: fx * w, y: fy * h }; },
    move: (x, y) => fire('move', x, y),
    down: (x, y) => fire('down', x, y, 1),
    up: (x, y) => { fire('up', x, y); },
    click: (x, y) => { fire('down', x, y, 1); fire('up', x, y); const d = doc(), w = win(); if (d && w) (d.elementFromPoint(x, y) ?? d.body).dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true, view: w, clientX: x, clientY: y })); },
    press: (el) => { if (!el) return false; const c = self.center(el); self.click(c.x, c.y); return true; },
    send: (m) => { try { frame()?.contentWindow?.postMessage(m, location.origin); } catch { /* gone */ } },
    replay: () => self.send({ type: 'matter:replay' }),
    loaded: (ms = 2500) => new Promise((res) => {
      const t0 = performance.now(), look = () => { if (self.ready) res(true); else if (performance.now() - t0 > ms) res(false); else setTimeout(look, 50); };
      look();
    }),
  };
  return self;
}

const aborted = () => new DOMException('The world was left', 'AbortError');

export function actContext(o: { root: HTMLElement; slot: HTMLElement | null; signal: AbortSignal; still: boolean; fast: boolean; hit: ActCtx['hit']; go: (href: string) => void; pointer: () => ActCtx['pointer'] }): ActCtx & { undo(): void } {
  const undo: (() => void)[] = [];
  const part = o.slot ? partHandle(o.slot) : partHandle(document.createElement('div'));
  const wait = (ms: number) => new Promise<void>((res, rej) => { if (o.signal.aborted) return rej(aborted()); const t = setTimeout(res, ms); o.signal.addEventListener('abort', () => { clearTimeout(t); rej(aborted()); }, { once: true }); });
  const frames = (ms: number, fn: (t: number) => void) => new Promise<void>((res, rej) => {
    if (o.signal.aborted) return rej(aborted());
    const t0 = performance.now(); let id = 0;
    const stop = () => { cancelAnimationFrame(id); rej(aborted()); };
    o.signal.addEventListener('abort', stop, { once: true });
    const step = (now: number) => { const t = Math.min(1, (now - t0) / ms); fn(t); if (t < 1) id = requestAnimationFrame(step); else { o.signal.removeEventListener('abort', stop); res(); } };
    id = requestAnimationFrame(step);
  });
  const c: ActCtx & { undo(): void } = {
    root: o.root, part, still: o.still, fast: o.fast, signal: o.signal, size: { w: innerWidth, h: innerHeight },
    get pointer() { return o.pointer(); },
    wait, frames, hit: o.hit, go: o.go,
    cleanup: (fn) => { undo.push(fn); },
    forwardPointer() {
      const slot = o.slot; if (!slot) return;
      const on = (e: PointerEvent) => { const r = slot.getBoundingClientRect(), k = Number(slot.dataset.k) || 1; part.move((e.clientX - r.left) / k, (e.clientY - r.top) / k); };
      o.root.addEventListener('pointermove', on); undo.push(() => o.root.removeEventListener('pointermove', on));
    },
    undo() { while (undo.length) { try { undo.pop()!(); } catch { /* ignore */ } } },
  };
  return c;
}
