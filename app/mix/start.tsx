'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { pack } from '../../lib/outfit.mjs';
import type { Waker } from '../map/wake';
import type { Outfit } from './engine';

const SLABS = [
  { kind: 'launch', name: 'A launch', line: 'One new thing, a picture, one next step.', finish: 'cobalt-enamel', x: 24, y: 84, w: 468, h: 450 },
  { kind: 'shop', name: 'A shop', line: 'A few things made by hand, one way to buy.', finish: 'weathered-steel', x: 504, y: 84, w: 376, h: 219 },
  { kind: 'portfolio', name: 'A portfolio', line: 'Pieces of work and how to get in touch.', finish: 'basalt', x: 504, y: 315, w: 376, h: 219 },
] as const;

/** A small finished website running on a slab. It loads after the big one is up, one at a time, and is never drawn larger than real size. */
function Slab({ s, outfit, i, waker, go, picked, onNear, onPick }: { s: (typeof SLABS)[number]; outfit: Outfit; i: number; waker: Waker; go: boolean; picked: boolean; onNear: (kind: string) => void; onPick: (kind: string) => void }) {
  const [started, setStarted] = useState(false);
  const done = useRef<() => void>(undefined);
  useEffect(() => {
    if (!go || started) return;
    const id = `mx:start:${s.kind}`;
    waker.want({ id, prio: -3 + i, run: (finish) => { done.current = finish; setStarted(true); } });
    return () => waker.drop(id);
  }, [go, started, s.kind, i, waker]);
  const win = { w: s.w - 16, h: s.kind === 'launch' ? 322 : 107 };
  const k = win.w / 1280;
  return (
    <button type="button" className={`block slabs dark ${s.kind === 'launch' ? 'first' : ''}`} data-kind={s.kind} data-picked={picked ? '' : undefined} onPointerEnter={() => onNear(s.kind)} onFocus={() => onNear(s.kind)} onClick={() => onPick(s.kind)}
      style={{ left: s.x, top: s.y, width: s.w, height: s.h, '--finish': `url(/assets/finishes/${s.finish}.webp)`, '--edge': `url(/assets/edges/${s.finish}.webp)`, '--high': 26, '--i': i } as CSSProperties}>
      <span className="face" aria-hidden="true" />
      <span className="swin" style={{ width: win.w, height: win.h }}>
        {started && <iframe tabIndex={-1} aria-hidden="true" title="" src={`/wear.html#${pack(outfit)}`} onLoad={() => { done.current?.(); done.current = undefined; }} style={{ width: 1280, height: win.h / k, transform: `scale(${k})` }} />}
      </span>
      <span className="splate"><b className={s.kind === 'launch' ? 'big' : ''}>{s.name}</b></span>
      <span className="sline2">{s.line}</span>
      <span className="sr-only">Press to start with it.</span>
    </button>
  );
}

/** "It starts for me": nobody meets an empty fitting room. Three finished websites stand in the frame; press one and it is the website. */
export function Start({ starters, waker, go, picked, onNear, onPick }: { starters: Record<string, Outfit>; waker: Waker; go: boolean; picked: string | null; onNear: (kind: string) => void; onPick: (kind: string) => void }) {
  return (
    <div className="mxstart">
      <h2 className="ask"><span>What are you making?</span></h2>
      {SLABS.map((s, i) => starters[s.kind] && <Slab key={s.kind} s={s} outfit={starters[s.kind]} i={i} waker={waker} go={go} picked={picked === s.kind} onNear={onNear} onPick={onPick} />)}
    </div>
  );
}
