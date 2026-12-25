'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { pack } from '../../lib/outfit.mjs';
import { Bar } from '../bar';
import { setBarLine } from '../bar-line';
import { cellsOf, mixPlace, MIX_STAGE, PHONE, type Cell, type Rect } from '../map/board';
import { dust, kick, shove, slam } from '../map/hits';
import { Waker } from '../map/wake';
import { Turn, type Side } from '../parts/[slug]/turn';
import { Back, Key } from './back';
import type { MixData } from './data';
import { CELL, normal, remembered, save, toggled, worn as wornAfter, wornOf, type Finder, type Outfit } from './engine';
import { MixPlot } from './plot';
import { Start } from './start';

const LAND = 400; // ms the open plot takes to arrive (map.css, --t)
const SCREEN = { x: 14, y: 36, w: MIX_STAGE.w - 28, h: MIX_STAGE.h - 50 };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const place = (r: Rect): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });
const Bolts = () => <><i className="bolt a" aria-hidden="true" /><i className="bolt b" aria-hidden="true" /><i className="bolt c" aria-hidden="true" /><i className="bolt d" aria-hidden="true" /></>;
type At = { x: number; y: number };
type Msg = { o: Outfit; at?: At; still?: boolean };

/** /mix, the fitting room. The website stands in the middle on a steel frame, the twelve kinds around it in the same places as on the map (app/map/board.ts).
 *  Press a kind: its plot opens in its own place. Tap a part: the website wears it, hit from that side of the screen. All the state lives here. */
export function Mix({ data }: { data: MixData }) {
  const groups = useMemo(() => data.groups.map((g) => g.id), [data]);
  const cells = useMemo(() => cellsOf(data.kinds, groups), [data, groups]);
  const find: Finder = useCallback((slug) => data.roles[slug] ?? null, [data]);
  const starters = useMemo(() => Object.fromEntries(Object.entries(data.starters).map(([k, v]) => [k, normal(v)]).filter(([, v]) => v)) as Record<string, Outfit>, [data]);
  const partName = useMemo(() => { const m = new Map<string, string>(); data.kinds.forEach((k) => k.parts.forEach((p) => m.set(p.slug, p.name))); return (s: string) => m.get(s) ?? s; }, [data]);

  const [outfit, setOutfit] = useState<Outfit | null>(null);
  const [boot, setBoot] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [landed, setLanded] = useState(false);
  const [settled, setSettled] = useState(false);
  const [before, setBefore] = useState<Record<string, string | undefined>>({});
  const [side, setSide] = useState<Side>(0);
  const [onBack, setOnBack] = useState<Side>(0);
  const [alone, setAlone] = useState(false);
  const [layout, setLayout] = useState<'board' | 'column' | null>(null);
  const [vp, setVp] = useState({ w: 1440, h: 900 });
  const [picked, setPicked] = useState<string | null>(null);
  const [waker] = useState(() => new Waker());

  const root = useRef<HTMLDivElement>(null), kickRef = useRef<HTMLDivElement>(null), fxRef = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null), rig = useRef<HTMLDivElement>(null), slab = useRef<HTMLDivElement>(null), cast = useRef<HTMLDivElement>(null), dustRef = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null);
  const plots = useRef(new Map<string, HTMLDivElement>());
  const turn = useRef<Turn | null>(null), flip = useRef(false);
  const outfitRef = useRef<Outfit | null>(null), openRef = useRef<string | null>(null), readyRef = useRef(false), pending = useRef<Msg | null>(null), arrive = useRef<{ kind: string; slug: string } | null>(null);
  const timer = useRef(0), settleTimer = useRef(0), arriveTimer = useRef(0), revealTimer = useRef(0), restTimer = useRef(0);
  const dressed = useRef<{ kind: string; done: boolean } | null>(null), reveal = useRef<(() => void) | null>(null); // the starter the website behind the start screen wears already
  useEffect(() => { openRef.current = open; });

  // ---- phone or board ----
  useEffect(() => {
    const q = matchMedia(`(max-width: ${PHONE - 1}px)`);
    const set = () => setLayout(q.matches ? 'column' : 'board');
    set(); q.addEventListener('change', set);
    return () => q.removeEventListener('change', set);
  }, []);
  useEffect(() => {
    const f = () => setVp({ w: innerWidth, h: innerHeight });
    f(); addEventListener('resize', f);
    return () => removeEventListener('resize', f);
  }, []);

  // ---- what this computer remembers: the website in the address or kept here, and one part to put on (#wear=) ----
  useEffect(() => {
    const r = remembered();
    let base = r.outfit;
    if (r.wear && data.roles[r.wear]) { base = base ?? starters.launch ?? null; arrive.current = { kind: data.roles[r.wear].library, slug: r.wear }; }
    outfitRef.current = base; setOutfit(base);
    const first = base ?? starters.launch ?? null;
    if (!base && first) dressed.current = { kind: 'launch', done: false };
    setBoot(`/wear.html${first ? `#${pack(first)}` : ''}`);
  }, [data, starters]);

  // ---- the engine in the frame ----
  const post = useCallback((m: Msg) => { frame.current?.contentWindow?.postMessage({ type: 'wear:set', outfit: m.o, at: m.at, still: m.still }, location.origin); }, []);
  const send = useCallback((m: Msg) => { if (readyRef.current) post(m); else pending.current = m; }, [post]);
  // The website behind the start screen is dressed but unseen: it rests until somebody presses, or four websites would run at once.
  const rest = useCallback((on: boolean) => {
    window.clearTimeout(restTimer.current);
    const say = () => { if (!on || (!outfitRef.current && !reveal.current)) frame.current?.contentWindow?.postMessage({ type: 'wear:rest', on }, location.origin); };
    if (on) restTimer.current = window.setTimeout(say, 900); else say();
  }, []);
  const hit = useCallback((kind: string) => {
    const c = cells[kind];
    if (!c) return;
    kick(kickRef.current, 7);
    const edge = c.g === 0 ? 'left' : c.g === 2 ? 'right' : 'bottom';
    dust(fxRef.current, { x: MIX_STAGE.x, y: MIX_STAGE.y, w: MIX_STAGE.w, h: MIX_STAGE.h }, [edge], 34);
    shove(stage.current, { x: c.g === 0 ? 1 : c.g === 2 ? -1 : 0, y: c.g === 1 ? -1 : 0 }, 9);
  }, [cells]);
  // A change must be seen: when the piece that changes is out of sight, the website scrolls to it in the same moment (wear:show).
  const bring = useCallback((kind: string, next: Outfit, slug: string) => {
    const list = wornOf(next, 'sections');
    const key = kind === 'sections' ? (list.includes(slug) ? `section-${list.indexOf(slug) + 1}` : '') : find(slug)?.own ? kind : CELL[kind];
    if (!key) return;
    let tries = 0;
    const look = () => {
      const win = frame.current?.contentWindow, el = frame.current?.contentDocument?.querySelector(`[data-cell="${key}"]:not([data-leaving])`);
      if (el && win) { const r = el.getBoundingClientRect(); if (r.bottom < 48 || r.top > win.innerHeight - 48) win.postMessage({ type: 'wear:show', place: key }, location.origin); return; }
      if (++tries < 40) window.setTimeout(look, 40);
    };
    look();
  }, [find]);
  const atOf = useCallback((kind: string): At | undefined => {
    const c = cells[kind], f = frame.current;
    if (!c || !f) return undefined;
    const w = f.clientWidth, h = f.clientHeight;
    return c.g === 0 ? { x: 0, y: (h * (c.i + 0.5)) / 4 } : c.g === 2 ? { x: w, y: (h * (c.i + 0.5)) / 4 } : { x: (w * (c.i + 0.5)) / 4, y: h };
  }, [cells]);
  const commit = useCallback((next: Outfit, kind: string, slug: string, at?: At) => {
    outfitRef.current = next; setOutfit(next); save(next);
    send({ o: next, at });
    hit(kind); bring(kind, next, slug);
  }, [send, hit, bring]);

  const fireArrival = useCallback(() => {
    const a = arrive.current;
    if (!a) return;
    arrive.current = null;
    const base = outfitRef.current ?? starters.launch;
    if (base) commit(wornAfter(base, a.kind, a.slug, find), a.kind, a.slug, atOf(a.kind));
  }, [commit, starters, find, atOf]);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow || !e.data) return;
      if (e.data.type === 'wear:ready') {
        readyRef.current = true; setReady(true);
        if (dressed.current && !pending.current) { dressed.current.done = true; reveal.current?.(); }
        if (!outfitRef.current) rest(true);
        const p = pending.current; pending.current = null; if (p) post(p);
        if (arrive.current) arriveTimer.current = window.setTimeout(fireArrival, 3500);
      } else if (e.data.type === 'wear:done' && dressed.current && !outfitRef.current) { dressed.current.done = true; reveal.current?.(); rest(true);
      } else if (e.data.type === 'wear:done' && arrive.current) { window.clearTimeout(arriveTimer.current); window.setTimeout(fireArrival, 60); }
    };
    addEventListener('message', on);
    return () => { removeEventListener('message', on); window.clearTimeout(arriveTimer.current); };
  }, [post, fireArrival, rest]);
  // A part's page (or the map) can send somebody here while they are here already.
  useEffect(() => {
    const h = () => { const r = remembered(); if (r.wear && data.roles[r.wear]) { arrive.current = { kind: data.roles[r.wear].library, slug: r.wear }; fireArrival(); } };
    addEventListener('hashchange', h);
    return () => removeEventListener('hashchange', h);
  }, [data, fireArrival]);

  // ---- taps ----
  const tap = useCallback((kind: string, slug: string) => {
    const base = outfitRef.current ?? starters.launch;
    if (!base) return;
    const was = wornOf(base, kind)[0];
    const { next, on } = toggled(base, kind, slug, find);
    setBefore((b) => ({ ...b, [kind]: on ? (kind === 'sections' ? undefined : was) : slug }));
    commit(next, kind, slug, atOf(kind));
  }, [starters, find, commit, atOf]);
  // A hand near a starter is enough: the website behind the start screen puts it on, so the press shows it finished and at once.
  const near = useCallback((kind: string) => {
    if (outfitRef.current || !starters[kind] || dressed.current?.kind === kind) return;
    dressed.current = { kind, done: false }; send({ o: starters[kind], still: true });
  }, [starters, send]);
  const pick = useCallback((kind: string) => {
    const o = starters[kind];
    if (!o || reveal.current) return;
    near(kind); setPicked(kind);
    reveal.current = () => {
      reveal.current = null; dressed.current = null; window.clearTimeout(revealTimer.current); rest(false);
      setPicked(null); setBefore({}); outfitRef.current = o; setOutfit(o); save(o);
      kick(kickRef.current, 8);
      dust(fxRef.current, { x: MIX_STAGE.x, y: MIX_STAGE.y, w: MIX_STAGE.w, h: MIX_STAGE.h }, ['bottom', 'left', 'right'], 40);
      requestAnimationFrame(() => slam(screen.current, -44, 380));
    };
    if (dressed.current?.done) reveal.current(); else revealTimer.current = window.setTimeout(() => reveal.current?.(), 1500);
  }, [starters, near, rest]);

  // ---- open and close a kind ----
  const press = useCallback((kind: string) => {
    window.clearTimeout(timer.current); window.clearTimeout(settleTimer.current);
    setSettled(false);
    if (openRef.current === kind) { setOpen(null); setLanded(false); return; }
    setOpen(kind); setLanded(false);
    timer.current = window.setTimeout(() => {
      setLanded(true);
      if (!calm()) { kick(kickRef.current, 4); const p = mixPlace(cells[kind], cells[kind]); dust(fxRef.current, { x: p.x, y: p.y, w: p.w, h: p.h }, ['bottom'], 18); }
      settleTimer.current = window.setTimeout(() => setSettled(true), calm() ? 0 : 450);
    }, calm() ? 0 : LAND);
  }, [cells]);
  // Once the tiles stand in the plot the first one has the keyboard, so Enter wears it and Escape closes the kind.
  useEffect(() => { if (landed && open) (plots.current.get(open)?.querySelector('.thit') as HTMLElement | null)?.focus({ preventScroll: true }); }, [landed, open]);
  useEffect(() => () => { window.clearTimeout(timer.current); window.clearTimeout(settleTimer.current); window.clearTimeout(revealTimer.current); waker.stop(); }, [waker]);

  const arrow = useCallback((from: string, key: string) => {
    const o = openRef.current ? cells[openRef.current] : null;
    const at = (id: string) => { const p = mixPlace(cells[id], o); return { cx: p.x + p.w / 2, cy: p.y + p.h / 2 }; };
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

  // ---- the steel frame: it turns over to show the code, and grows to show the website alone ----
  useEffect(() => {
    if (layout !== 'board' || !root.current || !stage.current || !rig.current || !slab.current || !cast.current || !dustRef.current) return;
    const t = new Turn({ around: root.current, stage: stage.current, rig: rig.current, slab: slab.current, cast: cast.current, dust: dustRef.current },
      { moving: (on) => root.current?.toggleAttribute('data-moving', on), landed: (s) => setOnBack(s), flat: () => false });
    turn.current = t;
    return () => { t.destroy(); turn.current = null; };
  }, [layout]);
  const goSide = useCallback((s: Side) => { setSide(s); if (layout === 'board') turn.current?.go(s, calm()); else setOnBack(s); }, [layout]);
  const grow = useCallback((on: boolean) => { flip.current = true; (stage.current as (HTMLElement & { _from?: DOMRect }) | null)!._from = stage.current?.getBoundingClientRect(); setAlone(on); }, []);
  useLayoutEffect(() => {
    const el = stage.current as (HTMLElement & { _from?: DOMRect }) | null;
    if (!flip.current || !el?._from) return;
    flip.current = false;
    const from = el._from, now = el.getBoundingClientRect();
    el._from = undefined;
    if (calm() || !now.width) return;
    const t = (r: DOMRect) => `translate(${r.left - now.left}px, ${r.top - now.top}px) scale(${r.width / now.width}, ${r.height / now.height})`;
    el.animate([{ transformOrigin: '0 0', transform: t(from) }, { transformOrigin: '0 0', transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.55, 0, .15, 1)' });
  }, [alone]);
  const startOver = useCallback(() => {
    outfitRef.current = null; dressed.current = null; setOutfit(null); save(null); setBefore({}); setOpen(null); setLanded(false); setSettled(false); goSide(0); rest(true);
  }, [goSide, rest]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (alone) { e.preventDefault(); grow(false); }
      else if (side === 1) { e.preventDefault(); goSide(0); }
      else if (openRef.current) { e.preventDefault(); const k = openRef.current; press(k); (document.querySelector(`[data-head="${k}"]`) as HTMLElement | null)?.focus({ preventScroll: true }); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [alone, side, grow, goSide, press]);

  // ---- the line in the bar ----
  const line = alone ? 'This is your website at its real size. Escape comes back.' : side === 1 ? 'This is the code of your website. Copy it or save it.'
    : !outfit ? 'What are you making? Press one to start.' : open ? 'Tap a part to wear it. Tap again to remove it.' : 'Press a kind. Tap a part. Your website wears it.';
  useEffect(() => { setBarLine(line); }, [line]);
  useEffect(() => () => setBarLine(null), []);

  const by = useMemo(() => Object.fromEntries(data.kinds.map((k) => { const slugs = wornOf(outfit, k.id); return [k.id, { slugs, names: slugs.map(partName) }]; })), [data, outfit, partName]);
  const openCell: Cell | null = open ? cells[open] : null;
  const board = layout === 'board';
  const sk = alone ? 1 : SCREEN.w / 1280;
  const iw = alone ? vp.w : 1280, ih = alone ? vp.h : SCREEN.h / sk;
  const iframe = boot && <iframe ref={frame} className="mxsite" src={boot} title="Your website, running" style={board ? { width: iw, height: ih, transform: `scale(${sk})` } : undefined} />;
  const tools = outfit && <><Key className="tool" onClick={startOver}>Start over</Key><Key className="tool" aria-pressed={side === 1} onClick={() => goSide(side === 1 ? 0 : 1)}>{side === 1 ? 'Turn it back' : 'Take the code'}</Key></>;

  return (
    <div ref={root} className="mp mx" data-layout={layout ?? undefined} data-alone={alone ? '' : undefined} data-open={open ?? undefined}>
      <Bar here="mix" line="Press a kind. Tap a part. Your website wears it.">{tools}</Bar>
      <main className="mp-main">
        {board && (
          <div className="fit"><div className="board"><div className="kick" ref={kickRef}>
            {data.kinds.map((k, i) => (
              <MixPlot key={k.id} kind={k} place={mixPlace(cells[k.id], openCell)} n={i} waker={waker} wornNames={by[k.id].names} wornSlugs={by[k.id].slugs} before={before[k.id]}
                landed={open === k.id && landed} settled={open === k.id && settled} onPress={press} onTap={tap} onArrow={arrow}
                plotRef={(el) => { if (el) plots.current.set(k.id, el); else plots.current.delete(k.id); }} />
            ))}
            <div className="mxstage" ref={stage} style={place(MIX_STAGE)}>
              <div className="cast" ref={cast} aria-hidden="true" />
              <div className="dust" ref={dustRef} aria-hidden="true" />
              <div className="rig" ref={rig}>
                <div className="slab" ref={slab}>
                  <i className="side s-top" aria-hidden="true" /><i className="side s-bottom" aria-hidden="true" /><i className="side s-left" aria-hidden="true" /><i className="side s-right" aria-hidden="true" />
                  <section className="plane front" aria-label="Your website" inert={side === 1} data-asleep={side === 1 && onBack === 1 ? '' : undefined}>
                    <span className="skin" aria-hidden="true" /><Bolts />
                    <div className="fplate cut"><b>Your website</b><output>{outfit?.name ?? ''}</output><Key className="tool" onClick={() => grow(true)} disabled={!outfit}>See it alone</Key></div>
                    <div className="mxscreen" ref={screen} style={alone ? undefined : place(SCREEN)}>
                      {iframe}
                      {!outfit && boot && <Start starters={starters} waker={waker} go={ready} picked={picked} onNear={near} onPick={pick} />}
                    </div>
                  </section>
                  <section className="plane back" aria-label="The code of your website" inert={side === 0} tabIndex={-1}>
                    <span className="skin" aria-hidden="true" /><Bolts />
                    <div className="fplate cut"><b>The code of your website</b><output>{outfit?.name ?? ''}</output><Key className="tool" onClick={() => goSide(0)}>Turn back</Key></div>
                    <Back outfit={outfit} kinds={data.kinds} partName={partName} active={side === 1} />
                  </section>
                </div>
              </div>
            </div>
            <div className="fx" ref={fxRef} aria-hidden="true" />
          </div></div></div>
        )}
        {board && alone && <Key className="tool leave" onClick={() => grow(false)}>Back to the room</Key>}
        {layout === 'column' && (
          <div className="mxp">
            <div className="mxp-frame">{iframe}{!outfit && boot && <Start starters={starters} waker={waker} go={ready} picked={picked} onNear={near} onPick={pick} />}</div>
            {data.kinds.map((k) => (
              <section key={k.id} className="mxp-kind">
                <button type="button" className="mxp-head" aria-expanded={open === k.id} disabled={!k.parts.length} onClick={() => setOpen((o) => (o === k.id ? null : k.id))}>
                  <b>{k.name}</b><span>{by[k.id].names.join(' + ')}</span>
                </button>
                {open === k.id && <div className="mxp-parts">{k.parts.map((p) => <Key key={p.slug} aria-pressed={by[k.id].slugs.includes(p.slug)} onClick={() => tap(k.id, p.slug)}>{p.name}</Key>)}</div>}
              </section>
            ))}
            {side === 1 && <div className="mxp-code"><Back outfit={outfit} kinds={data.kinds} partName={partName} active /></div>}
          </div>
        )}
      </main>
    </div>
  );
}
