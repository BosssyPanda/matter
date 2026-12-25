'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { View } from './data';

/** A part running for real, not a picture of it. It is as wide as its place: smaller places scale it down as one piece,
 *  larger ones give it more room (world.css, .live). It starts with the page when it is near the screen and sleeps when it is far away. */
export function Live({ name, view, bg, onReady }: { name: string; view: View; bg?: string; onReady?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const sight = new IntersectionObserver(([entry]) => setAwake(entry.isIntersecting), { rootMargin: '1200px 0px' });
    sight.observe(el);
    return () => sight.disconnect();
  }, []);
  return (
    <div ref={box} className="live" style={{ '--w': view.w, '--h': view.h, background: bg } as CSSProperties}>
      <div>{awake && <iframe title={`${name}, live`} src={view.src} loading="lazy" onLoad={onReady} />}</div>
    </div>
  );
}
