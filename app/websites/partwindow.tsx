'use client';

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { MapPart } from '../map/types';

/** Our own part, live, as large as its window allows (never larger than its own size). */
export function PartWindow({ part }: { part: MapPart }) {
  const box = useRef<HTMLDivElement>(null);
  const [s, setS] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setS({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setS({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const flexible = /-site\.html$/.test(part.src);
  const k = !s.w ? 1 : flexible ? Math.min(1, s.w / part.w) : Math.min(1, s.w / part.w, s.h / part.h);
  const iw = flexible ? s.w / k : part.w, ih = flexible ? s.h / k : part.h;
  return (
    <div ref={box} className="ws-pwin" style={{ background: part.bg }}>
      {s.w > 0 && <iframe key={part.slug} src={part.src} title={`${part.name}, live`} style={{ width: iw, height: ih, left: (s.w - iw * k) / 2, top: (s.h - ih * k) / 2, transform: `scale(${k})` } as CSSProperties} />}
    </div>
  );
}

