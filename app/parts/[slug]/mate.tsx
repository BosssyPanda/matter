'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';

/** A part running small. It wakes when it is about to come into view and sleeps again when it has gone. */
export function Look({ name, src, w, h, bg }: { name: string; src: string; w: number; h: number; bg?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [awake, setAwake] = useState(false);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const sight = new IntersectionObserver(([e]) => setAwake(e.isIntersecting), { rootMargin: '160px 0px' });
    sight.observe(el);
    return () => sight.disconnect();
  }, []);
  return (
    <div ref={box} className="look" style={{ '--ground': bg || '#fff' } as CSSProperties}>
      {awake && <iframe title={`${name}, running`} src={src} loading="lazy" tabIndex={-1} style={{ '--w': w, '--h': h, width: w, height: h } as CSSProperties} />}
    </div>
  );
}
