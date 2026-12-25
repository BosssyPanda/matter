'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { dust, kick } from '../map/hits';
import type { MapKind, MapPart } from '../map/types';
import { calm, K, KLink, Slab } from './ui';
import { PartWindow } from './partwindow';
import type { Award } from './model';

/** Winners: one award winner at a time. Its name falls in with a hit; in the middle our own live part that does the same. */
export function Winners({ awards, kinds, slug, onGo }: { awards: Award[]; kinds: MapKind[]; slug: string; onGo: (slug: string) => void }) {
  const idx = Math.max(0, awards.findIndex((w) => w.slug === slug)), w = awards[idx];
  const [pickedKind, setPickedKind] = useState<string | null>(null);
  const giant = useRef<HTMLHeadingElement>(null), head = useRef<HTMLDivElement>(null), fx = useRef<HTMLDivElement>(null), board = useRef<HTMLDivElement>(null), right = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState(7);

  // Our part for every kind the winner is good at: the one that does the same, or (when we do not have it yet) the best part of that kind.
  const ours = useMemo(() => {
    if (!w) return [];
    const out: { kind: MapKind; part: MapPart; exact: boolean }[] = [];
    w.kinds.forEach((kid, j) => {
      const kind = kinds.find((k) => k.id === kid); if (!kind || out.some((o) => o.kind.id === kid)) return;
      const exact = kind.parts.find((p) => p.slug === w.parts[j]), part = exact ?? kind.parts[0];
      if (part) out.push({ kind, part, exact: !!exact });
    });
    return out;
  }, [w, kinds]);
  const now = ours.find((o) => o.kind.id === pickedKind) ?? ours[0];

  const step = useCallback((d: number) => { if (awards.length) onGo(awards[(idx + d + awards.length) % awards.length].slug); }, [awards, idx, onGo]);
  useEffect(() => { setPickedKind(null); }, [slug]);
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); step(1); } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
    };
    addEventListener('keydown', on); return () => removeEventListener('keydown', on);
  }, [step]);

  // The name is set as large as its place allows, then falls in.
  useLayoutEffect(() => {
    const el = giant.current, box = head.current; if (!el || !box || !w) return;
    const fit = () => {
      let size = Math.min(210, box.clientHeight * 1.05);
      el.style.fontSize = `${size}px`;
      for (let i = 0; i < 40 && (el.scrollWidth > box.clientWidth + 1 || el.scrollHeight > box.clientHeight + 1) && size > 40; i++) { size *= 0.94; el.style.fontSize = `${size}px`; }
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(box);
    return () => ro.disconnect();
  }, [w]);
  const first = useRef(true);
  useLayoutEffect(() => {
    if (first.current) { first.current = false; if (calm()) return; }
    const el = giant.current; if (!el || calm()) return;
    const a = el.animate([{ translate: '0 -90px', easing: 'cubic-bezier(.6,0,1,.6)' }, { translate: '0 0', offset: 0.7 }, { translate: '0 -6px', offset: 0.85, easing: 'ease-in' }, { translate: '0 0' }], { duration: 300 });
    const t = window.setTimeout(() => {
      kick(board.current, 6);
      const r = el.getBoundingClientRect(), b = board.current?.getBoundingClientRect();
      if (b) dust(fx.current, { x: r.left - b.left, y: r.top - b.top, w: Math.min(r.width, b.width), h: r.height }, ['bottom'], 20);
    }, 190);
    return () => { a.cancel(); window.clearTimeout(t); };
  }, [slug]);
  useLayoutEffect(() => {
    const el = right.current; if (!el) return;
    const f = () => setRows(Math.max(3, Math.min(13, Math.floor((el.clientHeight - 36 - 64 - 28) / 52))));
    f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect();
  }, []);

  if (!w) return null;
  const from = Math.max(0, Math.min(awards.length - rows, idx - Math.floor(rows / 2)));
  const shown = awards.slice(from, from + rows);
  return (
    <div className="ws-winners" ref={board}>
      <div className="ws-head" ref={head}><h2 className="ws-giant big wcut" ref={giant}>{w.name}</h2></div>
      <div className="ws-wl">
        <Slab finish="black-rubber" high={26} className="ws-award"><b>{w.award}</b><span>By {w.maker}, {w.when}</span></Slab>
        <Slab finish="pale-granite" high={22} className="ws-paper"><div><h3>Does best</h3><p>{w.best}</p></div></Slab>
        <Slab finish="brushed-steel" high={22} className="ws-try"><h3>Try this there</h3><p>{w.try}</p></Slab>
        <div className="ws-links"><KLink external href={w.url} high={20} aria-label={`Go to the site of ${w.name}, opens in a new tab`}>Go to the site</KLink><KLink external href={w.proof} finish="brushed-steel" high={14} aria-label={`See the proof for ${w.name}, opens in a new tab`}>See the proof</KLink></div>
        <p className="ws-notus">Not made by us. We only link to them.</p>
      </div>
      <div className="ws-wm">
        <div className="ws-mhead">
          <b className="ws-mlabel">{now?.exact ? 'Our part that does the same' : 'Our nearest part'}</b>
          {ours.length > 1 && <div className="ws-kinds" role="group" aria-label="Kinds">{ours.map((o) => <K key={o.kind.id} finish={o.kind.finish} high={10} aria-pressed={o.kind.id === now?.kind.id} onClick={() => setPickedKind(o.kind.id)}>{o.kind.name}</K>)}</div>}
        </div>
        <Slab finish="galvanised-steel" high={30} className="ws-pframe">
          <i className="ws-bolt a" /><i className="ws-bolt b" /><i className="ws-bolt c" /><i className="ws-bolt d" />
          <div className="ws-pholder">{now ? <PartWindow part={now.part} /> : <p className="ws-none">We have no part of this kind yet.</p>}</div>
        </Slab>
        {now && (
          <Slab finish="pale-granite" high={18} className="ws-pname"><div><h3>{now.part.name}<span> · {now.kind.name}</span></h3><p>{now.part.line}</p></div><KLink href={`/mix#wear=${now.part.slug}`} high={18} aria-label={`Wear it: ${now.part.name}, in the fitting room`}>Wear it</KLink></Slab>
        )}
      </div>
      <div className="ws-wr" ref={right}>
        <ul className="ws-list" aria-label="All award winners">
          {shown.map((a) => (
            <li key={a.slug}><K finish={a.slug === w.slug ? 'black-rubber' : 'galvanised-steel'} high={a.slug === w.slug ? 6 : 12} className="ws-li" aria-current={a.slug === w.slug ? 'true' : undefined} onClick={() => onGo(a.slug)}>{a.name}</K></li>
          ))}
        </ul>
        <p className="ws-count" role="status">{idx + 1} of {awards.length}</p>
        <div className="ws-step"><K finish="brushed-steel" high={16} onClick={() => step(-1)} aria-label="Back, the winner before">Back</K><K finish="cobalt-enamel" high={20} onClick={() => step(1)} aria-label="Next winner">Next</K></div>
      </div>
      <div className="ws-fx" ref={fx} aria-hidden="true" />
    </div>
  );
}
