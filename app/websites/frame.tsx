'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { pack } from '../../lib/outfit.mjs';
import { CELL, type Outfit } from '../mix/engine';

export type At = { x: number; y: number };
/** What a page can ask of a running website (public/wear.html, docs/MASHUP.md). */
export type SiteApi = { set(o: Outfit, at?: At, still?: boolean): void; replay(): void; /** brings the piece that a kind changes into view, when it is out of sight */ show(kind: string): void; frame(): HTMLIFrameElement | null; size(): { w: number; h: number } };

/** A finished website running for real in a window. It is drawn at its real width up to 1280 px (smaller windows scale it down as one piece, never larger),
 *  and it only exists while `awake`: asleep it costs nothing. The boot dress is the outfit at the moment it wakes; later changes go through the api. */
export function LiveSite({ outfit, awake, title, onApi, onReady, at, follow }: { outfit: Outfit; awake: boolean; title: string; onApi?: (api: SiteApi | null) => void; onReady?: () => void; /** where the next change comes in from (iframe pixels) */ at?: { current: At | undefined }; /** the website changes by itself when the outfit does */ follow?: boolean }) {
  const box = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false), pending = useRef<{ o: Outfit; at?: At; still?: boolean } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const src = useMemo(() => (awake ? `/wear.html#${pack(outfit)}` : ''), [awake]); // eslint-disable-line react-hooks/exhaustive-deps
  const k = size.w ? Math.min(1, size.w / 1280) : 1, iw = size.w / k, ih = size.h / k;
  const dims = useRef({ iw, ih }); dims.current = { iw, ih };
  const last = useRef(''), api = useRef<SiteApi | null>(null);
  useEffect(() => {
    ready.current = false; pending.current = null; last.current = pack(outfit);
    if (!awake) { api.current = null; onApi?.(null); return; }
    const post = (m: { o: Outfit; at?: At; still?: boolean }) => frame.current?.contentWindow?.postMessage({ type: 'wear:set', outfit: m.o, at: m.at, still: m.still }, location.origin);
    api.current = {
      set: (o, at, still) => { if (ready.current) post({ o, at, still }); else pending.current = { o, at, still }; },
      replay: () => frame.current?.contentWindow?.postMessage({ type: 'wear:replay' }, location.origin),
      show: (kind) => {
        let tries = 0;
        const look = () => {
          const d = frame.current?.contentDocument, win = frame.current?.contentWindow;
          const key = (kind === 'sections' ? ['section-1'] : [kind, CELL[kind]]).find((k) => k && d?.querySelector(`[data-cell="${k}"]:not([data-leaving])`));
          const el = key && d?.querySelector(`[data-cell="${key}"]:not([data-leaving])`);
          if (el && win) { const r = el.getBoundingClientRect(); if (r.bottom < 60 || r.top > win.innerHeight - 60) win.postMessage({ type: 'wear:show', place: key }, location.origin); return; }
          if (CELL[kind] || kind === 'sections') { if (++tries < 40) window.setTimeout(look, 40); }
        };
        window.setTimeout(look, 40);
      },
      frame: () => frame.current, size: () => ({ w: dims.current.iw, h: dims.current.ih }),
    };
    onApi?.(api.current);
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || !e.data) return;
      if (e.data.type === 'wear:ready') { ready.current = true; const p = pending.current; pending.current = null; if (p) post(p); onReady?.(); }
    };
    addEventListener('message', on);
    return () => { removeEventListener('message', on); api.current = null; onApi?.(null); };
  }, [awake, src]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!follow || !awake) return;
    const p = pack(outfit); if (p === last.current) return;
    last.current = p; api.current?.set(outfit, at?.current);
  }, [outfit, follow, awake]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={box} className="wsite">
      {awake && size.w > 0 && <iframe ref={frame} title={title} src={src} tabIndex={-1} style={{ width: iw, height: ih, transform: `scale(${k})` }} />}
    </div>
  );
}
