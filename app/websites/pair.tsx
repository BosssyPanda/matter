'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import { pack } from '../../lib/outfit.mjs';
import { dust, kick, shove } from '../map/hits';
import { Back } from '../mix/back';
import { LiveSite, type At, type SiteApi } from './frame';
import { ALL, gives, made, mixAddress, say, start, type From, type Side, type Site } from './model';
import { calm, K, KLink, Slab } from './ui';
import type { MapKind } from '../map/types';
import '../mix/mix.css';

const ANGLE = 32;

/** One lever: A on the left, B on the right. Press it, drag the handle across, or use the arrow keys. */
function Lever({ kind, side, text, same, a, b, onThrow }: { kind: MapKind; side: Side; text: string; same: boolean; a: string; b: string; onThrow: (s: Side) => void }) {
  const stage = useRef<HTMLDivElement>(null), arm = useRef<HTMLDivElement>(null), drag = useRef<{ moved: boolean; x: number; y: number; letter: Side | null } | null>(null);
  const [live, setLive] = useState<number | null>(null);
  const angle = live ?? (side === 'a' ? -ANGLE : ANGLE);
  const pivot = () => { const r = stage.current!.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - r.height * 0.16 }; };
  const down = (e: RPointerEvent) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const l = (e.target as Element).closest?.('.ws-ab');
    drag.current = { moved: false, x: e.clientX, y: e.clientY, letter: l ? (l.classList.contains('a') ? 'a' : 'b') : null };
  };
  const move = (e: RPointerEvent) => {
    const d = drag.current; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    d.moved = true;
    const p = pivot(); setLive(Math.max(-ANGLE - 6, Math.min(ANGLE + 6, (Math.atan2(e.clientX - p.x, p.y - e.clientY) * 180) / Math.PI)));
  };
  const up = (e: RPointerEvent) => {
    const d = drag.current; drag.current = null; if (!d) return;
    const p = pivot();
    const to: Side = d.moved ? (e.clientX < p.x ? 'a' : 'b') : d.letter ?? (side === 'a' ? 'b' : 'a'); // a tap throws the lever over, wherever it lands; a tap on a letter picks that letter
    setLive(null); onThrow(to);
  };
  const keys = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowLeft' || e.key === 'ArrowDown' || e.key === 'Home' ? 'a' : e.key === 'ArrowRight' || e.key === 'ArrowUp' || e.key === 'End' ? 'b' : e.key === 'Enter' || e.key === ' ' ? (side === 'a' ? 'b' : 'a') : null;
    if (to) { e.preventDefault(); onThrow(to); }
  };
  const css = { '--finish': `url(/assets/finishes/${kind.finish}.webp)`, '--edge': `url(/assets/edges/${kind.finish}.webp)`, '--high': 22, '--ang': `${angle}deg` } as CSSProperties;
  const dark = /basalt|red|cobalt|rubber|glass|weathered/.test(kind.finish);
  return (
    <div className={`block ws-lever ${dark ? 'dark' : ''}`} style={css} data-kind={kind.id} data-live={live !== null ? '' : undefined} role="slider" tabIndex={0} aria-label={`${kind.name} lever`} aria-orientation="horizontal"
      aria-valuemin={0} aria-valuemax={1} aria-valuenow={side === 'a' ? 0 : 1} aria-valuetext={`${text}, from ${side === 'a' ? 'A' : 'B'}. A has ${a}. B has ${b}.${same ? ' Same in both.' : ''}`}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null; setLive(null); }} onKeyDown={keys}>
      <span className="face" aria-hidden="true" />
      <b className="ws-lname">{kind.name}</b>
      <div className="ws-stage" ref={stage} aria-hidden="true">
        <i className="ws-dial" />
        <div className="ws-armwrap"><div className="ws-arm" ref={arm}><i className="ws-knob" /></div></div>
        <i className="ws-pivot" />
        <span className="ws-ab a" data-on={side === 'a' ? '' : undefined}>A</span><span className="ws-ab b" data-on={side === 'b' ? '' : undefined}>B</span>
      </div>
      <span className="ws-gives" data-own={text === 'Its own' ? '' : undefined}><span>{text}</span>{same && <em>Same in both</em>}</span>
    </div>
  );
}

/** Pair: two finished websites at the sides, the new one in the middle on a steel frame, twelve levers under them. Every lever changes the website in the middle at once. */
export function Pair({ sites, a, b, kinds, onChoose }: { sites: Site[]; a: string; b: string; kinds: MapKind[]; onChoose: (a: string, b: string) => void }) {
  const A = sites.find((s) => s.slug === a)!, B = sites.find((s) => s.slug === b)!;
  // The new website is always live. Of the two it is made from, one at a time runs, the one last pointed at: a browser gives a page 16 live 3D drawings and takes the oldest away after that.
  const [mini, setMini] = useState<Side | null>(null), [miniUp, setMiniUp] = useState('');
  const [from, setFrom] = useState<From>(() => start(A.outfit, B.outfit));
  const [words, setWords] = useState<Side>('a');
  const [side, setSide] = useState<0 | 1>(0);
  const [pairKey, setPairKey] = useState(`${a}+${b}`);
  const at = useRef<At | undefined>(undefined), centre = useRef<SiteApi | null>(null);
  const colA = useRef<HTMLDivElement>(null), colB = useRef<HTMLDivElement>(null), rig = useRef<HTMLDivElement>(null), fx = useRef<HTMLDivElement>(null), board = useRef<HTMLDivElement>(null);
  const names = useMemo(() => { const m = new Map<string, string>(); kinds.forEach((k) => k.parts.forEach((p) => m.set(p.slug, p.name))); return (s: string) => m.get(s) ?? s; }, [kinds]);
  const kindList = useMemo(() => kinds.map((k) => ({ id: k.id, name: k.name })), [kinds]);

  // Another website for A or B: the levers start again.
  if (pairKey !== `${a}+${b}`) { setPairKey(`${a}+${b}`); setFrom(start(A.outfit, B.outfit)); setWords('a'); at.current = undefined; }
  const outfit = useMemo(() => made(A.outfit, B.outfit, from, words), [A, B, from, words]);
  const g = gives(A.outfit, B.outfit, from);
  const newName = `${A.name} + ${B.name}`;

  const wave = useCallback((s: Side) => { const sz = centre.current?.size() ?? { w: 1280, h: 700 }; at.current = { x: s === 'a' ? 0 : sz.w, y: sz.h * 0.45 }; }, []);
  const hit = useCallback((s: Side, amp: number) => {
    kick(board.current, amp);
    const col = s === 'a' ? colA.current : colB.current, r = rig.current?.getBoundingClientRect(), br = board.current?.getBoundingClientRect();
    shove(col, { x: s === 'a' ? 1 : -1, y: 0 }, 12);
    if (col) { col.setAttribute('data-gave', ''); window.setTimeout(() => col.removeAttribute('data-gave'), 520); }
    if (r && br && !calm()) dust(fx.current, { x: r.left - br.left, y: r.top - br.top, w: r.width, h: r.height }, [s === 'a' ? 'left' : 'right', 'bottom'], 22);
  }, []);
  const throwLever = useCallback((kind: string, s: Side) => {
    if (from[kind] === s) return;
    wave(s); setFrom((f) => ({ ...f, [kind]: s })); hit(s, 6);
  }, [from, wave, hit]);
  const all = (s: Side) => { wave(s); setFrom(Object.fromEntries(ALL.map((k) => [k, s])) as From); setWords(s); hit(s, 8); };
  const flip = (to: 0 | 1) => setSide(to);
  useEffect(() => {
    const on = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape' && side === 1) { e.preventDefault(); setSide(0); } };
    addEventListener('keydown', on); return () => removeEventListener('keydown', on);
  }, [side]);

  const chooser = (own: Side) => (
    <div className="ws-choose" role="group" aria-label={`Website ${own.toUpperCase()}`}>
      {sites.map((s) => {
        const current = (own === 'a' ? a : b) === s.slug, other = (own === 'a' ? b : a) === s.slug;
        return <K key={s.slug} finish="brushed-steel" high={8} className="ws-pick" aria-pressed={current} disabled={other} onClick={() => (own === 'a' ? onChoose(s.slug, b) : onChoose(a, s.slug))}>{s.name}</K>;
      })}
    </div>
  );
  const side2 = (own: Side, site: Site, ref: React.RefObject<HTMLDivElement | null>) => (
    <div className="ws-side" ref={ref} data-own={own}>
      <div className="ws-sidewin block" onPointerEnter={() => { if (mini !== own) { setMini(own); setMiniUp(''); } }} style={{ '--finish': 'url(/assets/finishes/black-rubber.webp)', '--edge': 'url(/assets/edges/black-rubber.webp)', '--high': 14 } as CSSProperties}>
        <span className="face" aria-hidden="true" />
        {site.face && <img key={site.slug} className="ws-face" src={site.face} alt="" decoding="async" />}
        {mini === own || !site.face
          ? <div key={`${site.slug}-live`} className="ws-awake" data-up={miniUp === site.slug || !site.face ? '' : undefined}><LiveSite outfit={site.outfit} awake follow title={`${site.name}, website ${own.toUpperCase()}, live`} onReady={() => setMiniUp(site.slug)} /></div>
          : <span className="ws-sleeps">Asleep. Point at it.</span>}
      </div>
      <div className="ws-sidetag"><b className="ws-letter">{own.toUpperCase()}</b><span className="ws-givesn">Gives {own === 'a' ? g.a : g.b} of 12</span></div>
      {chooser(own)}
      <K finish="black-rubber" high={12} className="ws-all" onClick={() => all(own)}>{`All from ${own.toUpperCase()}`}</K>
    </div>
  );

  return (
    <div className="ws-pair" ref={board}>
      {side2('a', A, colA)}
      <div className="ws-mid">
        <div className="ws-rig" ref={rig}>
          <div className="ws-turn" data-side={side}>
            <Slab finish="galvanised-steel" high={30} className="ws-faceplate front" inert={side === 1} aria-label="The new website">
              <i className="ws-bolt a" /><i className="ws-bolt b" /><i className="ws-bolt c" /><i className="ws-bolt d" />
              <div className="ws-screen"><LiveSite outfit={outfit} awake follow at={at} title="The new website, live" onApi={(api) => { centre.current = api; }} /></div>
            </Slab>
            <Slab finish="galvanised-steel" high={30} className="ws-faceplate back mx" inert={side === 0} aria-label="The code of the new website">
              <i className="ws-bolt a" /><i className="ws-bolt b" /><i className="ws-bolt c" /><i className="ws-bolt d" />
              <b className="ws-backhead cut">The code of your new website</b>
              <Back outfit={{ ...outfit, name: newName }} kinds={kindList} partName={names} active={side === 1} />
            </Slab>
          </div>
        </div>
        <div className="ws-strip">
          <p className="ws-new"><span>New: </span><b>{newName}</b></p>
          <K finish="brushed-steel" high={12} aria-pressed={words === 'b'} onClick={() => { setWords((w) => (w === 'a' ? 'b' : 'a')); }}>{words === 'b' ? 'Words from B' : 'Words from A'}</K>
          <KLink href={mixAddress(outfit)} high={20}>Wear it</KLink>
          <K finish="black-rubber" high={16} aria-pressed={side === 1} onClick={() => flip(side === 1 ? 0 : 1)}>{side === 1 ? 'Turn it back' : 'Take the code'}</K>
        </div>
      </div>
      {side2('b', B, colB)}
      <div className="ws-levers">
        {(['look', 'build', 'life'] as const).map((grp) => (
          <section key={grp} className="ws-group" aria-label={grp}>
            <h2 className="ws-grouphead big wcut">{grp[0].toUpperCase() + grp.slice(1)}</h2>
            <div className="ws-four">
              {kinds.filter((k) => k.group === grp).map((k) => {
                const s = say(A.outfit, B.outfit, from, k.id, names);
                return <Lever key={k.id} kind={k} side={from[k.id]} text={s.text} same={s.same} a={s.a} b={s.b} onThrow={(sd) => throwLever(k.id, sd)} />;
              })}
            </div>
          </section>
        ))}
      </div>
      <div className="ws-fx" ref={fx} aria-hidden="true" />
      <span className="vh" role="status">{`${newName}. A gives ${g.a} of 12, B gives ${g.b} of 12.`}</span>
    </div>
  );
}
