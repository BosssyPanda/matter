'use client';

import { memo, type CSSProperties, type KeyboardEvent, type Ref } from 'react';
import { DARK } from '../block';
import type { Place } from './board';
import { Lives } from './lives';
import { StageBack, StageFront } from './stage';
import type { MapKind } from './types';
import type { Waker } from './wake';

type Props = {
  kind: MapKind; place: Place; waker: Waker;
  /** Which part its window shows (leafed to with the studs). */
  shown: string; prio: number;
  /** The board is what is on screen (not the phone column). */
  awake: boolean;
  /** While this kind is open: the large part first, then the tiles. */
  lineup: string[] | null; landed: boolean; settled: boolean;
  /** The map is back in its place after an opening. */
  home: boolean;
  onSwap: (slug: string) => void; onBack: () => void; wearRef: Ref<HTMLAnchorElement>;
  /** Where it is in the entry drop (0 to 11). */
  n: number;
  onPress: (kind: string) => void; onStud: (kind: string, slug: string) => void; onArrow: (kind: string, key: string) => void;
  plotRef: Ref<HTMLDivElement>;
};

const count = (n: number) => `${n} ${n === 1 ? 'part' : 'parts'}`;

/** One of the twelve places. One component in all three states: on the map, open in the middle, or a stone at the edge. The geometry is a style; CSS moves it. */
export const Plot = memo(function Plot({ kind, place, waker, shown, prio, awake, lineup, landed, settled, home, n, onPress, onStud, onArrow, onSwap, onBack, wearRef, plotRef }: Props) {
  const open = place.mode === 'open', stone = place.mode === 'stone', empty = kind.parts.length === 0;
  const part = kind.parts.find((p) => p.slug === shown) ?? kind.parts[0];
  const css = {
    '--finish': `url(/assets/finishes/${kind.finish}.webp)`, '--edge': `url(/assets/edges/${kind.finish}.webp)`, '--n': n,
    left: place.x, top: place.y, width: place.w, height: place.h,
  } as CSSProperties;
  const arrows = (e: KeyboardEvent) => { if (e.key.startsWith('Arrow') && !e.altKey && !e.metaKey && !e.ctrlKey) { e.preventDefault(); onArrow(kind.id, e.key); } };
  return (
    <div ref={plotRef} className={`block plot ${DARK.test(kind.finish) ? 'dark' : ''}`} style={css} data-kind={kind.id} data-mode={place.mode}>
      <span className="face" aria-hidden="true" />
      {open && landed && lineup && <StageBack kind={kind} count={lineup.length - 1} settings={kind.parts.find((p) => p.slug === lineup[0])?.settings ?? []} />}
      {kind.parts.length > 0 && <Lives kind={kind} mode={place.mode} waker={waker} shown={shown} lineup={open ? lineup : null} landed={landed} settled={settled} home={home} awake={awake} rank={prio} />}
      <button type="button" className="head" data-head={kind.id} disabled={empty} aria-expanded={open} onClick={() => onPress(kind.id)} onKeyDown={arrows}>
        <span className="plate" data-long={kind.name.length > 9 ? '' : undefined}>{kind.name}</span>
        <span className="q">{kind.question}</span>
        <span className="count">{count(kind.parts.length)}</span>
        <span className="sr-only">{open ? 'Press to close.' : 'Press to open.'}</span>
      </button>
      {!open && !stone && kind.parts.length > 1 && (
        <div className="studs" role="group" aria-label={`Parts of ${kind.name}`} onKeyDown={(e) => {
          const i = kind.parts.findIndex((p) => p.slug === part?.slug), step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
          if (step) { e.preventDefault(); const next = kind.parts[(i + step + kind.parts.length) % kind.parts.length]; const group = e.currentTarget; onStud(kind.id, next.slug); requestAnimationFrame(() => (group.querySelector(`[data-stud="${next.slug}"]`) as HTMLElement | null)?.focus()); }
          else if (e.key.startsWith('Arrow')) arrows(e);
        }}>
          {kind.parts.map((p, i) => (
            <button key={p.slug} type="button" className="stud" data-stud={p.slug} aria-pressed={p.slug === part?.slug} tabIndex={p.slug === part?.slug ? 0 : -1} aria-label={`${i + 1}, ${p.name}`}
              onPointerEnter={(e) => { if (e.pointerType === 'mouse') onStud(kind.id, p.slug); }} onClick={() => onStud(kind.id, p.slug)}><span className="sn" aria-hidden="true">{i + 1}</span></button>
          ))}
        </div>
      )}
      {open && landed && lineup && <StageFront kind={kind} lineup={lineup} onSwap={onSwap} onBack={onBack} wearRef={wearRef} />}
    </div>
  );
});
