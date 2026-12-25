'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { findPlace, cellsOf, INNER, OPEN, PHONE, shoveOf, stonePlace, wakeRank, type Cell } from './board';
import { format, parse } from './address';
import { setBarLine } from '../bar-line';
import { Column } from './column';
import { dust, kick, shove } from './hits';
import { Plot } from './plot';
import type { MapData } from './types';
import { Waker } from './wake';

const LAND = 400; // ms the open plot takes to arrive (map.css, --t)
type Open = { kind: string; lineup: string[] };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** /parts. All state of the map lives here: which kind is open and with which part in front, which part each window shows, and who is awake.
 *  Rectangles come from board.ts, motion from map.css, hits from hits.ts. `bar` is the bar of the page, made on the server. */
export function PartsMap({ data, bar }: { data: MapData; bar: ReactNode }) {
  const groups = useMemo(() => data.groups.map((g) => g.id), [data]);
  const cells = useMemo(() => cellsOf(data.kinds, groups), [data, groups]);
  const first = useMemo(() => Object.fromEntries(data.kinds.map((k) => [k.id, k.parts[0]?.slug])), [data]);
  const [open, setOpen] = useState<Open | null>(null);
  const [landed, setLanded] = useState(false);
  const [home, setHome] = useState(true);
  const [settled, setSettled] = useState(false);
  const [shown, setShown] = useState<Record<string, string>>({});
  const [layout, setLayout] = useState<'board' | 'column' | null>(null);
  const [instant, setInstant] = useState(false);
  const [waker] = useState(() => new Waker());

  const kickRef = useRef<HTMLDivElement>(null), fxRef = useRef<HTMLDivElement>(null), wearRef = useRef<HTMLAnchorElement>(null);
  const plots = useRef(new Map<string, HTMLDivElement>());
  const timer = useRef(0), swapTimer = useRef(0), pushed = useRef(false), last = useRef<string | null>(null), quiet = useRef(false);
  const openRef = useRef<Open | null>(null);
  useEffect(() => { openRef.current = open; });

  // ---- phone or board ----
  useEffect(() => {
    const q = matchMedia(`(max-width: ${PHONE - 1}px)`);
    const set = () => setLayout(q.matches ? 'column' : 'board');
    set(); q.addEventListener('change', set);
    return () => q.removeEventListener('change', set);
  }, []);

  // ---- open, close, swap ----
  const lineupOf = useCallback((kind: string, slug: string | null | undefined) => {
    const parts = data.kinds.find((k) => k.id === kind)?.parts ?? [];
    const main = slug && parts.some((p) => p.slug === slug) ? slug : parts[0]?.slug;
    return main ? [main, ...parts.map((p) => p.slug).filter((s) => s !== main)] : [];
  }, [data]);

  const write = useCallback((o: Open | null, how: 'push' | 'replace' | 'none') => {
    if (how === 'none') return;
    const url = `${location.pathname}${location.search}${o ? format({ kind: o.kind, slug: o.lineup[0] }, first[o.kind]) : ''}`;
    if (how === 'push') { history.pushState({ matterMap: true }, '', url); pushed.current = true; } else history.replaceState({ matterMap: true }, '', url);
  }, [first]);

  const show = useCallback((kind: string, slug: string | null, how: 'push' | 'replace' | 'none', now = false) => {
    const lineup = lineupOf(kind, slug ?? undefined);
    if (!lineup.length) return;
    const o = { kind, lineup };
    window.clearTimeout(timer.current);
    setOpen(o); setLanded(false); setHome(false); last.current = kind;
    write(o, how);
    quiet.current = now;
    timer.current = window.setTimeout(() => setLanded(true), now || calm() ? 0 : LAND);
  }, [lineupOf, write]);

  const press = useCallback((kind: string) => {
    const cur = openRef.current;
    if (cur?.kind === kind) return;
    show(kind, shownRef.current[kind] ?? null, cur ? 'replace' : 'push');
  }, [show]);
  const shownRef = useRef(shown);
  useEffect(() => { shownRef.current = shown; });

  const close = useCallback((fromHistory = false) => {
    if (!openRef.current) return;
    window.clearTimeout(timer.current);
    setOpen(null); setLanded(false); quiet.current = false;
    if (!fromHistory) { if (pushed.current && history.state?.matterMap) { pushed.current = false; history.back(); } else write(null, 'replace'); }
    timer.current = window.setTimeout(() => {
      setHome(true);
      kick(kickRef.current, 4);
      if (!quiet.current) (document.querySelector(`[data-head="${last.current}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
    }, calm() ? 0 : LAND);
  }, [write]);

  const swap = useCallback((slug: string) => {
    const cur = openRef.current;
    if (!cur) return;
    const i = cur.lineup.indexOf(slug);
    if (i < 1) return;
    const lineup = [...cur.lineup];
    [lineup[0], lineup[i]] = [lineup[i], lineup[0]];
    const o = { kind: cur.kind, lineup };
    setOpen(o); setShown((s) => ({ ...s, [cur.kind]: lineup[0] }));
    write(o, 'replace');
    window.clearTimeout(swapTimer.current);
    swapTimer.current = window.setTimeout(() => {
      kick(kickRef.current, 6);
      const plot = plots.current.get(cur.kind);
      if (plot) dust(fxRef.current, { x: plot.offsetLeft + INNER.stage.x, y: plot.offsetTop + INNER.stage.y, w: INNER.stage.w, h: INNER.stage.h }, ['bottom'], 26);
    }, calm() ? 0 : LAND);
  }, [write]);

  const stud = useCallback((kind: string, slug: string) => setShown((s) => (s[kind] === slug ? s : { ...s, [kind]: slug })), []);

  // ---- the line in the bar says what to do in the state the map is in ----
  const barLine = !open ? null : open.lineup.length > 1 ? 'Press a small one to bring it in. Wear it puts it on your website.' : 'Wear it puts it on your website.';
  useEffect(() => { setBarLine(barLine); }, [barLine]);
  useEffect(() => () => setBarLine(null), []);

  // ---- the address ----
  useEffect(() => {
    const apply = (now: boolean) => {
      const w = parse(location.hash, data.kinds);
      if (w) { setShown((s) => ({ ...s, [w.kind]: w.slug ?? s[w.kind] ?? first[w.kind] })); if (now) setInstant(true); show(w.kind, w.slug ?? shownRef.current[w.kind] ?? null, 'none', now); if (now) requestAnimationFrame(() => requestAnimationFrame(() => setInstant(false))); }
      else if (openRef.current) close(true);
    };
    apply(true);
    const back = () => apply(false);
    addEventListener('popstate', back); addEventListener('hashchange', back);
    return () => { removeEventListener('popstate', back); removeEventListener('hashchange', back); };
  }, [data, first, show, close]);

  useEffect(() => () => { window.clearTimeout(timer.current); waker.stop(); }, [waker]);

  // The page is calm again 600 ms after the hit; only then do the tiles start loading.
  useEffect(() => {
    if (!landed) { setSettled(false); return; }
    const t = window.setTimeout(() => setSettled(true), quiet.current || calm() ? 0 : 600);
    return () => window.clearTimeout(t);
  }, [landed]);

  // ---- the hit, when the open plot has arrived ----
  useEffect(() => {
    if (!landed || !open || layout !== 'board') return;
    if (quiet.current) return;
    const id = requestAnimationFrame(() => {
      kick(kickRef.current, 8);
      dust(fxRef.current, OPEN);
      for (const k of data.kinds) if (k.id !== open.kind) shove(plots.current.get(k.id) ?? null, shoveOf(cells[k.id]), 6);
      wearRef.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(id);
  }, [landed, open?.kind, layout]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- keyboard: Escape closes, arrows walk from place to place ----
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && openRef.current && !e.defaultPrevented) { e.preventDefault(); close(); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [close]);

  const arrow = useCallback((from: string, key: string) => {
    const o = openRef.current;
    const at = (id: string) => { const p = findPlace(cells[id], o ? cells[o.kind] : null, o?.kind === id); return { cx: p.x + p.w / 2, cy: p.y + p.h / 2 }; };
    const a = at(from);
    let best: string | null = null, score = Infinity;
    for (const k of data.kinds) {
      if (k.id === from || k.parts.length === 0) continue;
      const b = at(k.id), dx = b.cx - a.cx, dy = b.cy - a.cy;
      const along = key === 'ArrowRight' ? dx : key === 'ArrowLeft' ? -dx : key === 'ArrowDown' ? dy : -dy;
      const across = key === 'ArrowRight' || key === 'ArrowLeft' ? Math.abs(dy) : Math.abs(dx);
      if (along <= 8) continue;
      const s = along + across * 2.5;
      if (s < score) { score = s; best = k.id; }
    }
    if (best) (document.querySelector(`[data-head="${best}"]`) as HTMLElement | null)?.focus();
  }, [cells, data]);

  const back = useCallback(() => close(), [close]);
  const board = layout === 'board';
  const openKind = open ? data.kinds.find((k) => k.id === open.kind) : undefined;
  const openCell: Cell | null = open ? cells[open.kind] : null;
  return (
    <div className="mp" data-instant={instant ? '' : undefined} data-layout={layout ?? undefined}>
      {bar}
      <main className="mp-main">
        <div className="fit">
          <div className="board"><div className="kick" ref={kickRef}>
            {data.groups.map((g, i) => (
              <div key={g.id} className="glabel" data-away={open ? '' : undefined} style={{ left: [24, 498, 972][i] }}><h2 className="carved big">{g.name}</h2><p className="gline">{g.line}</p></div>
            ))}
            {data.kinds.map((k, i) => {
              const isOpen = open?.kind === k.id, place = findPlace(cells[k.id], openCell, isOpen);
              return (
                <Plot key={k.id} kind={k} place={place} waker={waker} shown={shown[k.id] ?? first[k.id] ?? ''} prio={wakeRank(k.id)} awake={board} lineup={isOpen ? open.lineup : null} landed={isOpen && landed} settled={isOpen && settled} home={home} n={i}
                  onPress={press} onStud={stud} onArrow={arrow} onSwap={swap} onBack={back} wearRef={wearRef} plotRef={(el) => { if (el) plots.current.set(k.id, el); else plots.current.delete(k.id); }} />
              );
            })}
            {open && openCell && <button type="button" className="slot" tabIndex={-1} aria-hidden="true" onClick={() => close()} style={{ left: stonePlace(openCell).x, top: stonePlace(openCell).y, width: stonePlace(openCell).w, height: stonePlace(openCell).h }}><span>{openKind?.name}</span></button>}
            <div className="fx" ref={fxRef} aria-hidden="true" />
          </div></div>
        </div>
        <Column data={data} open={open?.kind ?? null} onPress={(k) => (openRef.current?.kind === k ? close() : press(k))} />
      </main>
    </div>
  );
}
