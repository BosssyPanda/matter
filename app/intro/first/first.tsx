'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import { DARK } from '../../block';
import type { Library, Part } from '../../data';
import { Live } from '../../live';
import '../../home.css';
import './first.css';

type Stage = NonNullable<ReturnType<typeof import('@/lib/world/stage.js').createStage>>;
type Rect = { x: number; y: number; w: number; h: number };
const finish = (f: string) => ({ '--finish': `url(/assets/finishes/${f}.webp)`, '--edge': `url(/assets/edges/${f}.webp)` }) as CSSProperties;

/** The first screen (scene 0): ordinary HTML lying on the floor. A see-through canvas on top gives the blocks their edges and shadows and draws the name. */
export function First({ libraries, best }: { libraries: Library[]; best: Record<string, Part | undefined> }) {
  const root = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), room = useRef<HTMLDivElement>(null), stage = useRef<Stage>(null);
  const [shown, setShown] = useState(() => (libraries.find((l) => l.id === 'backgrounds' && best[l.id]) ?? libraries.find((l) => best[l.id]))?.id ?? '');
  const [next, setNext] = useState<string | null>(null); // the component being made ready on the back of the block
  const [frame, setFrame] = useState<Rect | null>(null);
  const ready = useRef(new Set<string>()), wanted = useRef<string | null>(null), now = useRef(shown);

  /** Where the block of a component stands: as large as the room allows, never larger than the component is, against the right edge. */
  const place = useCallback((id: string): Rect | null => {
    const view = best[id]?.view.alone, r = room.current;
    if (!view || !r) return null;
    const k = Math.min(1, r.clientWidth / view.w, r.clientHeight / view.h), w = Math.round(view.w * k), h = Math.round(view.h * k);
    return { x: r.offsetLeft + r.clientWidth - w, y: r.offsetTop + Math.round((r.clientHeight - h) / 2), w, h };
  }, [best]);

  /** Turns the block over; the new component is on the other side. */
  const turn = useCallback((id: string) => {
    wanted.current = null;
    // the new face and the new size have to arrive in the same picture
    const swap = () => { now.current = id; const rect = place(id); flushSync(() => { setShown(id); setNext(null); if (rect) setFrame(rect); }); if (rect) stage.current?.put('live', { rect }); };
    if (stage.current) stage.current.flip('live', { onTurn: swap }); else swap();
  }, [place]);
  const choose = (id: string) => { if (id === now.current) { wanted.current = null; return; } wanted.current = id; setNext(id); if (ready.current.has(id)) turn(id); };
  const loaded = (id: string) => { ready.current.add(id); if (wanted.current === id) turn(id); };

  useEffect(() => {
    const el = root.current, c = canvas.current;
    if (!el || !c) return;
    let gone = false, s: Stage | null = null, first = true;
    const start = async () => {
      const [engine, set] = await Promise.all([import('@/lib/world/stage.js'), fetch('/assets/letters/matter.json').then((r) => r.json())]);
      if (gone) return;
      s = engine.createStage(el, c, { still: matchMedia('(prefers-reduced-motion: reduce)').matches });
      if (!s) { el.dataset.flat = ''; return; } // no graphics: the flat name and the drawn shadows stay
      stage.current = s;
      const L = engine.readLetters(set), word = [...'MATTER'];
      const lay = () => {
        const W = el.clientWidth, H = el.clientHeight; s!.resize(W, H);
        const k = (W - 48 - 40) / word.reduce((sum, l) => sum + L.letters[l].w, 0); let x = 24;
        word.forEach((l, i) => { const w = L.letters[l].w * k; s!.put(`l${i}`, { rect: { x, y: 24, w, h: 100 * k }, letter: L.letters[l], high: L.high, body: 'basalt' }); x += w + 8; });
        for (const b of el.querySelectorAll<HTMLElement>('[data-block]')) s!.put(b.id, { rect: { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, h: b.offsetHeight }, el: b, height: Number(b.dataset.high), body: b.dataset.block, corner: 4 });
        const rect = place(now.current); if (rect) { setFrame(rect); s!.put('live', { rect }); }
        if (first) { first = false; word.forEach((_, i) => s!.drop(`l${i}`, { delay: 0.12 + i * 0.07 })); s!.drop('live', { delay: 0.66 }); }
        el.dataset.world = '';
      };
      // Nothing falls before its stone has arrived, but nobody waits longer than a second and a half for it.
      const stone = Promise.all([document.fonts.ready, s.world.prepare('basalt'), s.world.prepare('brushed-steel')]);
      await Promise.race([stone, new Promise((r) => setTimeout(r, 1500))]); if (gone) return;
      const seen = new ResizeObserver(lay); seen.observe(el);
      const stop = s.destroy; s.destroy = () => { seen.disconnect(); stop(); };
    };
    start();
    return () => { gone = true; s?.destroy(); stage.current = null; delete el.dataset.world; };
  }, [place]);

  const lift = (id: string, px: number) => () => stage.current?.lift(id, px);
  const feel = (id: string) => ({ onPointerEnter: lift(id, 6), onPointerLeave: lift(id, 0), onFocus: lift(id, 6), onBlur: lift(id, 0), onPointerDown: lift(id, 0) });
  const part = best[shown];
  return (
    <div className="home" ref={root}>
      <h1 className="name">MATTER<svg viewBox="0 0 600 100" aria-hidden="true"><path d="M0 0h38l19 40L76 0h38v100H83V46h-6v54H37V46h-6v54H0zM146 0h52l24 58v42h-47V74h-6v26h-47V58zm19 50h14l-7-22zM230 0h86v37h-20v63h-46V37h-20zM324 0h86v37h-20v63h-46V37h-20zM418 0h80v30h-45v6.500h45v27h-45v6.500h45v30h-80zM506 0h76l18 18v28l-12 11 12 11v32h-42V74h-6.500v26H506zm37 27v7h21v-7z" fillRule="evenodd" /></svg></h1>
      <p className="say big carved">Build a website out of heavy parts.</p>
      <Link id="go" className="block dark go" data-block="signal-red-enamel" data-high={60} style={finish('signal-red-enamel')} href="/mix" {...feel('go')}><span className="face" /><span className="cut big">Start<br />building</span></Link>
      <div className="room" ref={room} />
      {part && (
        <div id="live" className="block hm-window" data-block="brushed-steel" data-high={90} style={{ ...finish('brushed-steel'), ...(frame && { left: frame.x, top: frame.y, width: frame.w, height: frame.h }) }}>
          {[shown, next].map((id) => { const p = id ? best[id] : undefined; return p && <div key={p.slug} className="side" data-back={id !== shown || undefined}><Live name={p.name} view={p.view.alone} bg={p.stage?.bg} onReady={() => loaded(id!)} /></div>; })}
        </div>
      )}
      {part && <Link className="hm-under big" href={`/parts/${part.slug}`}>{part.name}</Link>}
      <nav className="tray" aria-label="Twelve libraries. Choose one to see a component from it.">
        {libraries.map((l, i) => (
          <button key={l.id} id={`lib-${l.id}`} type="button" className={`block ${DARK.test(l.finish) ? 'dark' : ''}`} data-block={l.finish} data-high={l.id === shown ? 8 : 34} aria-pressed={l.id === shown} disabled={!best[l.id]} style={{ ...finish(l.finish), '--i': i } as CSSProperties} onClick={() => choose(l.id)} {...feel(`lib-${l.id}`)} onPointerEnter={() => { stage.current?.lift(`lib-${l.id}`, 6); if (l.id !== now.current && !wanted.current) setNext(l.id); }}>
            <span className="face" /><span className="cut">{l.name}</span>
          </button>
        ))}
      </nav>
      <canvas ref={canvas} aria-hidden="true" />
    </div>
  );
}
