'use client';

import { useState, type CSSProperties, type SyntheticEvent } from 'react';
import { fitIn, type Rect } from './board';
import type { MapPart } from './types';

/** A sample website has no height of its own, so its preview takes the shape of the window it stands in (as wide as the part is, never shown larger than real size).
 *  A part that stands alone keeps its own shape; what is left of the window is filled with the ground of its own preview (read from the page once it has loaded),
 *  so no dark band stands beside or above it. */
const sample = (src: string) => /-site\.html$/.test(src);

export function PartView({ part, box, usable, onLoad }: { part: MapPart; box: Rect; usable: boolean; onLoad?: () => void }) {
  const [ground, setGround] = useState<string | null>(null);
  const flexible = sample(part.src);
  const k = flexible ? Math.min(1, box.w / part.w) : fitIn(part, box);
  const iw = flexible ? box.w / k : part.w, ih = flexible ? box.h / k : part.h;
  const loaded = (e: SyntheticEvent<HTMLIFrameElement>) => {
    try {
      const doc = e.currentTarget.contentDocument;
      if (doc) for (const el of [doc.body, doc.documentElement]) { const c = getComputedStyle(el).backgroundColor; if (c && !/^rgba\(0, 0, 0, 0\)$|^transparent$/.test(c)) { setGround(c); break; } }
    } catch { /* a preview from another address keeps the part's own ground */ }
    onLoad?.();
  };
  const style: CSSProperties = { width: iw, height: ih, left: (box.w - iw * k) / 2, top: (box.h - ih * k) / 2, transform: `scale(${k})`, pointerEvents: usable ? 'auto' : 'none' };
  return (
    <div className="pv" style={{ background: ground ?? part.bg }}>
      <iframe src={part.src} title={`${part.name}, live`} tabIndex={usable ? undefined : -1} aria-hidden={usable ? undefined : true} onLoad={loaded} style={style} />
    </div>
  );
}
