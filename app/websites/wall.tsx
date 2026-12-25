'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { dust, kick, slam } from '../map/hits';
import { LiveSite } from './frame';
import { calm, K, KLink, Slab } from './ui';
import { mixAddress, wallBoxes, type Box, type Site } from './model';

type Picks = { a?: string; b?: string };

/** The wall: every finished website hangs in a heavy frame, the largest first. Two run at once (the largest and the last one pointed at); the others sleep until they are pointed at. */
export function Wall({ sites, picks, onPicks, onPair }: { sites: Site[]; picks: Picks; onPicks: (p: Picks) => void; onPair: (a: string, b: string) => void }) {
  const area = useRef<HTMLDivElement>(null), board = useRef<HTMLDivElement>(null), fx = useRef<HTMLDivElement>(null), go = useRef<HTMLDivElement>(null);
  const slabs = useRef(new Map<string, HTMLElement>());
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [recent, setRecent] = useState<string | null>(sites[1]?.slug ?? null);
  const [up, setUp] = useState<Record<string, boolean>>({}); // the live website has drawn itself and may cover its photograph
  const [looking, setLooking] = useState<{ site: Site; from: Box } | null>(null);

  useLayoutEffect(() => {
    const el = area.current; if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el); setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const column = size.w > 0 && size.w < 840;
  const boxes = wallBoxes(sites.length, size.w, size.h);
  const first = sites[0]?.slug;
  const awake = (slug: string) => slug === first || (!looking && slug === recent);
  const placed = size.w > 0 && !column;

  // The slabs fall in one after another, each a hit on the floor.
  useEffect(() => {
    if (!placed || calm()) return;
    const timers: number[] = [];
    sites.forEach((s, i) => {
      const el = slabs.current.get(s.slug); if (!el) return;
      slam(el, -90 - i * 14, 300, 60 + i * 90);
      timers.push(window.setTimeout(() => {
        const r = el.getBoundingClientRect(), b = board.current?.getBoundingClientRect();
        if (b) dust(fx.current, { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }, ['bottom'], 12);
        if (i === 0) kick(board.current, 6);
      }, 60 + i * 90 + 190));
    });
    return () => timers.forEach(window.clearTimeout);
  }, [placed, sites.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const wake = useCallback((slug: string) => {
    if (slug === first || slug === recent) return;
    setUp((u) => ({ ...u, [slug]: false })); setRecent(slug);
  }, [first, recent]);
  const pick = (slug: string) => {
    let { a, b } = picks;
    if (a === slug) a = undefined; else if (b === slug) b = undefined;
    else if (!a) a = slug; else if (!b) b = slug; else { a = b; b = slug; }
    onPicks({ a, b });
  };
  const ready = !!picks.a && !!picks.b;
  useEffect(() => { if (ready && go.current) slam(go.current, 70, 320); }, [ready]);

  const look = (s: Site) => { const r = slabs.current.get(s.slug)?.getBoundingClientRect(); setLooking({ site: s, from: { x: r?.left ?? 0, y: r?.top ?? 0, w: r?.width ?? 0, h: r?.height ?? 0 } }); };
  const nameOf = (slug?: string) => sites.find((s) => s.slug === slug)?.name;
  const tag = (slug: string) => (picks.a === slug ? 'A' : picks.b === slug ? 'B' : '');

  if (!sites.length) return <div className="ws-empty"><Slab finish="black-rubber" className="ws-note"><p>No websites are ready yet. Come back soon.</p></Slab></div>;
  return (
    <div className="ws-wallview" data-column={column ? '' : undefined}>
      <div className="ws-wallarea" ref={area}>
        <div className="ws-board" ref={board} style={column ? undefined : { width: size.w, height: size.h }}>
          {sites.map((s, i) => {
            const b = boxes[i];
            const css = column || !b ? undefined : ({ left: b.x, top: b.y, width: b.w, height: b.h } as CSSProperties);
            const big = i === 0, t = tag(s.slug);
            return (
              <article key={s.slug} className="block ws-slab" data-big={big ? '' : undefined} style={{ ...css, '--finish': 'url(/assets/finishes/brushed-steel.webp)', '--edge': 'url(/assets/edges/brushed-steel.webp)', '--high': big ? 34 : 26 } as CSSProperties}
                ref={(el) => { if (el) slabs.current.set(s.slug, el); else slabs.current.delete(s.slug); }} aria-label={s.name}
                onPointerEnter={() => wake(s.slug)} onFocusCapture={() => wake(s.slug)}>
                <span className="face" aria-hidden="true" />
                <div className="ws-win">
                  {s.face ? <img className="ws-face" src={s.face} alt="" loading="lazy" decoding="async" /> : !awake(s.slug) && <div className="ws-asleep"><b className="big">{s.name}</b></div>}
                  {awake(s.slug)
                    ? <div className="ws-awake" data-up={up[s.slug] || !s.face ? '' : undefined}><LiveSite outfit={s.outfit} awake title={`${s.name}, live`} onReady={() => setUp((u) => ({ ...u, [s.slug]: true }))} /></div>
                    : <span className="ws-sleeps">Asleep. Point at it.</span>}
                </div>
                <div className="ws-info">
                  <div className="ws-top">
                    <h2 className={`ws-name ${big ? 'big' : ''}`}>{s.name}</h2>
                    {s.draft && <span className="ws-draft">Draft</span>}
                    {t && <span className="ws-tag" aria-hidden="true">{t}</span>}
                  </div>
                  <p className="ws-line">{s.line}</p>
                  <div className="ws-keys">
                    <K finish="black-rubber" high={12} data-look="" aria-label={`Look at ${s.name} at real size`} onClick={() => look(s)}>Look</K>
                    <KLink href={mixAddress(s.outfit)} high={12} aria-label={`Wear it: ${s.name}, in the fitting room`}>Wear it</KLink>
                    {sites.length > 1 && <K finish="black-rubber" high={12} aria-pressed={!!t} aria-label={t ? `Unpick ${s.name} as ${t}` : `Pair ${s.name}: pick it as ${picks.a ? 'B' : 'A'}`} onClick={() => pick(s.slug)}>{t ? 'Unpick' : 'Pair'}</K>}
                  </div>
                </div>
              </article>
            );
          })}
          <div className="ws-fx" ref={fx} aria-hidden="true" />
        </div>
      </div>
      {sites.length > 1 && (
        <Slab finish="galvanised-steel" high={22} className="ws-tray">
          <h2 className="ws-trayname big">Pair two</h2>
          <p className="ws-trayhelp" role="status">{ready ? 'Two are picked.' : picks.a || picks.b ? 'Press Pair on one more.' : 'Press Pair on two websites. The levers decide the rest.'}</p>
          <Slab finish="black-rubber" high={10} className="ws-slot"><b className="big">A</b><span>{nameOf(picks.a) ?? 'Pick the first'}</span></Slab>
          <Slab finish="black-rubber" high={10} className="ws-slot"><b className="big">B</b><span>{nameOf(picks.b) ?? 'Pick the second'}</span></Slab>
          <div className="ws-go" ref={go}>{ready && <K finish="signal-red-enamel" high={22} className="ws-gokey" onClick={() => onPair(picks.a!, picks.b!)}>Pair these two</K>}</div>
        </Slab>
      )}
      {looking && <Look site={looking.site} from={looking.from} onClose={() => { const k = slabs.current.get(looking.site.slug)?.querySelector<HTMLElement>('[data-look]'); setLooking(null); window.setTimeout(() => k?.focus(), 0); }} />}
    </div>
  );
}

/** One website at the size of the window. It opens from the slab it came from; Escape or the key bring the wall back. */
function Look({ site, from, onClose }: { site: Site; from: Box; onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current; if (!el || calm()) return;
    const w = innerWidth, h = innerHeight;
    el.animate([{ clipPath: `inset(${from.y}px ${w - from.x - from.w}px ${h - from.y - from.h}px ${from.x}px)` }, { clipPath: 'inset(0 0 0 0)' }], { duration: 380, easing: 'cubic-bezier(.55, 0, .15, 1)' });
  }, [from]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onClose(); } };
    addEventListener('keydown', on); return () => removeEventListener('keydown', on);
  }, [onClose]);
  return (
    <div className="ws-look" ref={root} role="dialog" aria-modal="true" aria-label={`${site.name} at real size`}>
      <LiveSite outfit={site.outfit} awake title={`${site.name}, at real size`} />
      <div className="ws-lookkey"><K finish="black-rubber" high={20} onClick={onClose} autoFocus>Back to the wall</K></div>
    </div>
  );
}
