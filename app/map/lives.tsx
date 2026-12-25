'use client';

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { INNER, PLOT, WINDOW, panelHeight, tilesOf, type Mode, type Rect } from './board';
import { slam } from './hits';
import type { MapKind, MapPart } from './types';
import { PartView } from './view';
import type { Waker } from './wake';

/** Where a window stands inside its plot, for each of its roles. The same iframe moves between them: a part is loaded once and never again. */
export const MAP_BOX: Rect = { x: PLOT.w - WINDOW.gap - WINDOW.w, y: WINDOW.gap, w: WINDOW.w, h: WINDOW.h };
export function tileBox(i: number, n: number, panelH = 0): Rect {
  const t = tilesOf(n, panelH).tiles[i];
  return { x: INNER.side.x + t.x + 6, y: INNER.side.y + t.y + 6, w: t.w - 12, h: t.h - 12 };
}

type Props = {
  kind: MapKind; mode: Mode; waker: Waker;
  /** The part in the window on the map. */
  shown: string;
  /** While open: the large part first, the tiles after it. */
  lineup: string[] | null;
  /** The open plot has arrived: the tiles may come. */
  landed: boolean;
  /** The hit is over and the page is calm again: only now do the tiles start loading (a part starting up can hold the page for a moment). */
  settled: boolean;
  /** The map plot is back in its place after an opening: its window may show again. */
  home: boolean;
  /** The board is what is on screen (not the phone column): only then does anything run. */
  awake: boolean;
  rank: number;
};
type Item = { part: MapPart; role: 'map' | 'main' | 'tile' | 'old' | 'sleep'; i: number; box: Rect };

const without = (list: string[], keep: string[]) => (list.every((s) => keep.includes(s)) ? list : list.filter((s) => keep.includes(s)));

/** All the live windows of one plot. On the map: the part that is shown (and the one it is replacing, until the new one is up).
 *  Open: the large part and the tiles. A stone: the same window, asleep. Windows wake one after another (Waker), the large one first. */
export function Lives({ kind, mode, waker, shown, lineup, landed, settled, home, awake, rank }: Props) {
  const [started, setStarted] = useState<string[]>([]);
  const [loaded, setLoaded] = useState<string[]>([]);
  const [front, setFront] = useState<string | null>(null);
  const finish = useRef(new Map<string, () => void>());
  const was = useRef(false);

  const by = (s: string) => kind.parts.find((p) => p.slug === s);
  const items: Item[] = [];
  const open = mode === 'open' && lineup;
  if (open) {
    const main = by(lineup[0]);
    if (main) items.push({ part: main, role: 'main', i: 0, box: INNER.stage });
    if (landed) { const ph = panelHeight(main?.settings ?? []); lineup.slice(1).forEach((s, i) => { const p = by(s); if (p) items.push({ part: p, role: 'tile', i, box: tileBox(i, lineup.length - 1, ph) }); }); }
  } else {
    const p = by(shown);
    if (p) items.push({ part: p, role: mode === 'stone' ? 'sleep' : 'map', i: 0, box: MAP_BOX });
    const old = front && front !== shown && !loaded.includes(shown) ? by(front) : undefined;
    if (old) items.push({ part: old, role: mode === 'stone' ? 'sleep' : 'old', i: 0, box: MAP_BOX });
  }
  const slugs = items.map((x) => x.part.slug);
  const key = slugs.join('|');

  // Windows that are not mounted any more are forgotten, so a part that comes back again is woken again.
  useEffect(() => {
    setStarted((s) => without(s, slugs)); setLoaded((s) => without(s, slugs));
    for (const k of [...finish.current.keys()]) if (!slugs.includes(k)) finish.current.delete(k);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // The part that stands on the map is the one to put back after an opening.
  useEffect(() => { if (!open && mode === 'map' && loaded.includes(shown)) setFront(shown); }, [open, mode, loaded, shown]);
  useEffect(() => { if (open && lineup && loaded.includes(lineup[0])) setFront(lineup[0]); }, [open, lineup, loaded]);

  // Wake what is not awake yet: the large part first, then the tiles, then the windows of the map, best kind first.
  useEffect(() => {
    if (!awake) return;
    const ids: string[] = [];
    for (const it of items) {
      if (it.role === 'sleep' || started.includes(it.part.slug) || (it.role === 'tile' && !settled)) continue;
      const id = `${kind.id}:${it.part.slug}`, slug = it.part.slug;
      ids.push(id);
      waker.want({ id, prio: it.role === 'main' ? -10 : it.role === 'tile' ? -5 + it.i : rank, run: (done) => { finish.current.set(slug, done); setStarted((s) => (s.includes(slug) ? s : [...s, slug])); } });
    }
    return () => { for (const id of ids) waker.drop(id); };
  }, [key, started, awake, mode, settled]); // eslint-disable-line react-hooks/exhaustive-deps

  // A window that was hidden (asleep, or waiting for its plot to come home) shows again; it is shown without a fade.
  const here = mode === 'open' ? landed || was.current : mode === 'map' ? home || was.current : false;
  useLayoutEffect(() => { was.current = here && mode !== 'stone'; });

  return (
    <>
      {items.map((it) => (
        <Frame key={it.part.slug} item={it} usable={it.role === 'main' && landed} started={awake && started.includes(it.part.slug)}
          visible={it.role === 'sleep' ? false : it.role === 'tile' ? landed : here}
          delay={it.role === 'tile' ? it.i * 70 : rank * 45}
          onLoad={() => { setLoaded((s) => (s.includes(it.part.slug) ? s : [...s, it.part.slug])); finish.current.get(it.part.slug)?.(); finish.current.delete(it.part.slug); }} />
      ))}
    </>
  );
}

function Frame({ item, usable, started, visible, delay, onLoad }: { item: Item; usable: boolean; started: boolean; visible: boolean; delay: number; onLoad: () => void }) {
  const { part, role, box } = item;
  const el = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(visible);
  const seen = useRef(visible);
  // Hidden to shown: the windows come back one after another (best first), each landing with a hit. Shown to hidden is at once.
  // Showing a heavy part again can hold the page for a moment, so they are never all switched on in the same frame. The first showing of the page is not staggered (the plots drop in instead).
  useEffect(() => {
    if (!visible) { seen.current = false; setOn(false); return; }
    if (seen.current) { setOn(true); return; }
    const t = window.setTimeout(() => { setOn(true); seen.current = true; if (role !== 'tile') requestAnimationFrame(() => slam(el.current, -22, 300)); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : delay);
    return () => window.clearTimeout(t);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={el} className={`win lw ${role === 'main' ? 'big' : ''}`} data-role={role} data-tile={role === 'tile' ? item.i : undefined} data-live={started ? '' : undefined}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h, display: on ? undefined : 'none', '--bg': part.bg, '--ink': part.ink, zIndex: role === 'main' ? 3 : role === 'tile' ? 2 : 1 } as CSSProperties}>
      {!started && <span className="zzz" aria-hidden="true">{part.name}</span>}
      {started && <PartView part={part} box={box} usable={usable} onLoad={onLoad} />}
    </div>
  );
}
