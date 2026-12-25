'use client';

import { memo, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type Ref } from 'react';
import { DARK } from '../block';
import { mixTiles, type Place, type Rect } from '../map/board';
import type { MapKind, MapPart } from '../map/types';
import { PartView } from '../map/view';
import type { Waker } from '../map/wake';

const box = (r: Rect): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });
type State = 'off' | 'worn' | 'before';

/** One part of an open kind: a live window. Tap it and the website wears it; tap the worn one and it comes off. */
function Tile({ part, rect, state, i, waker, settled, onTap }: { part: MapPart; rect: Rect; state: State; i: number; waker: Waker; settled: boolean; onTap: (slug: string) => void }) {
  const [started, setStarted] = useState(false);
  const done = useRef<() => void>(undefined);
  useEffect(() => {
    if (!settled || started) return;
    const id = `mx:${part.slug}`;
    waker.want({ id, prio: -5 + i, run: (finish) => { done.current = finish; setStarted(true); } });
    return () => waker.drop(id);
  }, [settled, started, part.slug, i, waker]);
  const inner = { x: 0, y: 0, w: rect.w - 10, h: rect.h - 10 };
  return (
    <div className="mxtile" data-state={state} style={box(rect)}>
      <div className="twin">
        {started ? <PartView part={part} box={inner} usable={false} onLoad={() => { done.current?.(); done.current = undefined; }} /> : <span className="zzz" aria-hidden="true">{part.name}</span>}
      </div>
      <button type="button" className="thit" data-tile={part.slug} aria-pressed={state === 'worn'} onClick={() => onTap(part.slug)}
        aria-label={state === 'worn' ? `${part.name}, worn. Press to take it off.` : state === 'before' ? `${part.name}, worn before. Press to wear it again.` : `${part.name}. Press to wear it.`}>
        <span className="nm">{part.name}</span>
      </button>
      {state !== 'off' && <span className="mark" aria-hidden="true">{state === 'worn' ? 'Worn' : 'Before'}</span>}
    </div>
  );
}

type Props = {
  kind: MapKind; place: Place; n: number; waker: Waker;
  /** The names of the parts worn of this kind (none: the website's own). */
  wornNames: string[]; wornSlugs: string[]; before: string | undefined;
  landed: boolean; settled: boolean;
  onPress: (kind: string) => void; onTap: (kind: string, slug: string) => void; onArrow: (kind: string, key: string) => void;
  plotRef: Ref<HTMLDivElement>;
};

/** One of the twelve places of the fitting room: closed it says what the website wears of this kind, open it holds the parts as live tiles, a stone it is shoved aside. */
export const MixPlot = memo(function MixPlot({ kind, place, n, waker, wornNames, wornSlugs, before, landed, settled, onPress, onTap, onArrow, plotRef }: Props) {
  const open = place.mode === 'open', stone = place.mode === 'stone', empty = kind.parts.length === 0;
  const label = wornNames.length > 1 ? `${wornNames[0]} + ${wornNames.length - 1}` : wornNames[0];
  const css = { '--finish': `url(/assets/finishes/${kind.finish}.webp)`, '--edge': `url(/assets/edges/${kind.finish}.webp)`, '--n': n, left: place.x, top: place.y, width: place.w, height: place.h } as CSSProperties;
  const arrows = (e: KeyboardEvent) => { if (e.key.startsWith('Arrow') && !e.altKey && !e.metaKey && !e.ctrlKey) { e.preventDefault(); onArrow(kind.id, e.key); } };
  const rects = open && landed ? mixTiles(place, kind.parts.length) : [];
  return (
    <div ref={plotRef} className={`block plot mxplot ${DARK.test(kind.finish) ? 'dark' : ''}`} style={css} data-kind={kind.id} data-mode={place.mode} data-jolt>
      <span className="face" aria-hidden="true" />
      <button type="button" className="head" data-head={kind.id} disabled={empty} aria-expanded={open} onClick={() => onPress(kind.id)} onKeyDown={arrows}>
        <span className="plate" data-long={kind.name.length > 9 ? '' : undefined}>{kind.name}</span>
        {!open && !stone && <span className="q">{kind.question}</span>}
        {!open && !stone && label && ( // yellow means: you chose this. A kind nobody chose says nothing.
          <span className="worn" data-on=""><i>Worn now</i><b key={label} className="flip">{label}</b></span>
        )}
        <span className="sr-only">{open ? 'Press to close.' : label ? 'Press to open.' : 'Nothing chosen yet. Press to open.'}</span>
      </button>
      {rects.map((r, i) => {
        const p = kind.parts[i];
        const state: State = wornSlugs.includes(p.slug) ? 'worn' : before === p.slug ? 'before' : 'off';
        return <Tile key={p.slug} part={p} rect={r} state={state} i={i} waker={waker} settled={settled} onTap={(slug) => onTap(kind.id, slug)} />;
      })}
    </div>
  );
});
