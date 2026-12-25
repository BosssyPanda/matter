'use client';

import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Block } from '../block';
import { ACTS, PASSAGES } from './acts';
import { Film, type SceneSpec } from './engine';
import { actContext, mountPart, partHandle, type Mounted } from './live';
import type { Box, Kind, Other } from './types';
import './intro.css';

type Lib = { id: string; name: string; finish: string; question: string };

/** Holds, in screens: how far the scroll lasts while a scene stands. */
const HOLD = { first: 0.15, what: 0.6, world: 0.5, ending: 1.0 };
const finish = (f: string) => ({ '--finish': `url(/assets/finishes/${f}.webp)`, '--edge': `url(/assets/edges/${f}.webp)` }) as CSSProperties;

/**
 * The home page below the first screen: scene 0 is the first screen, 1 says what MATTER is, then one world per kind, then the ending.
 * As a film (laptop, motion allowed) the scroll cranks one fixed view. Otherwise the scenes stand under each other as normal sections.
 */
export function Intro({ kinds, others, libs, first, what, worlds, ending }: { kinds: Kind[]; others: Record<Kind, Other[]>; libs: Lib[]; first: ReactNode; what: ReactNode; worlds: ReactNode[]; ending: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const go = useRef((href: string) => router.push(href)); go.current = (href: string) => router.push(href);
  const sceneKinds = ['first', 'what', ...kinds, 'ending'];
  const worldOffset = 2;

  useEffect(() => {
    const el = root.current; if (!el) return;
    const q = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
    const scenes = [...el.querySelectorAll<HTMLElement>('.scene')];
    const tray = q('.rack'), hud = q('.hud'), where = q('.where .cut'), skip = q('.skip'), spacer = q('.spacer'), stage = q('.stage'), view = q('.view'), fx = q('.fx-layer'), dust = q<HTMLCanvasElement>('.dust');
    const trayKeys = [...tray.querySelectorAll<HTMLElement>('.block')];
    const mounted = new Map<number, Mounted>();
    const more = new Map<number, Mounted[]>(); // further live windows of a scene ([data-more]): they are never waited for
    let awake = new Set<number>(), moreTimer = 0;
    const acts = new Map<number, { ac: AbortController; ctx: ReturnType<typeof actContext> | null; timer: number }>();
    let film: Film | null = null, pointer: { x: number; y: number } | null = null, trayOn = false, dropTimer = 0, lastLabel = '', flowRaf = 0;
    const onPointer = (e: PointerEvent) => { pointer = { x: e.clientX, y: e.clientY }; };
    el.addEventListener('pointermove', onPointer, { passive: true });

    // ---- live parts: at most three awake ----
    const slotOf = (i: number) => scenes[i]?.querySelector<HTMLElement>('[data-slot]') ?? null;
    const wakeMore = () => scenes.forEach((s, i) => {
      if (awake.has(i) && !more.has(i)) { const m = [...s.querySelectorAll<HTMLElement>('[data-more]')].map(mountPart).filter((x): x is Mounted => !!x); if (m.length) more.set(i, m); }
      else if (!awake.has(i) && more.has(i)) { more.get(i)!.forEach((m) => m.destroy()); more.delete(i); }
    });
    const wake = (set: Set<number>) => {
      awake = new Set(set); clearTimeout(moreTimer);
      // while the page itself is still opening they wait, so the first screen is ready sooner
      if (performance.now() < 2600 && scrollY < 4) moreTimer = window.setTimeout(wakeMore, 1300); else wakeMore();
      scenes.forEach((s, i) => {
        const on = set.has(i), slot = slotOf(i);
        if (slot) { if (on && !mounted.has(i)) { const m = mountPart(slot); if (m) mounted.set(i, m); } else if (!on && mounted.has(i)) { mounted.get(i)!.destroy(); mounted.delete(i); } }
        else if (i === scenes.length - 1) import('./ending/act').then((m) => { m.wake(s, on, { hit: (o) => film?.kick(o?.amp ?? 6, o?.x, o?.y, o?.dust ?? 24), go: (h) => go.current(h) }); if (on && !el.classList.contains('film')) m.show(s); }); // the ending has its own part
      });
    };

    // ---- the act of a world ----
    const stopAct = (i: number) => { const a = acts.get(i); if (!a) return; clearTimeout(a.timer); a.ac.abort(); a.ctx?.undo(); acts.delete(i); };
    const runAct = async (i: number, fast: boolean) => {
      stopAct(i);
      const s = scenes[i], kind = sceneKinds[i], still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      s.dataset.state = fast || still ? 'live' : 'acting';
      const mod = ACTS[kind]; if (!mod) { s.dataset.state = 'live'; return; }
      const ac = new AbortController(), rec = { ac, ctx: null as ReturnType<typeof actContext> | null, timer: 0 }; acts.set(i, rec);
      const ctx = actContext({ root: s, slot: slotOf(i), signal: ac.signal, still, fast, hit: (o) => film?.kick(o?.amp ?? 6, o?.x, o?.y, o?.dust ?? 24), go: (h) => go.current(h), pointer: () => pointer });
      rec.ctx = ctx;
      // an act never lasts longer than 3.2 s: after that the part belongs to the visitor
      rec.timer = window.setTimeout(() => { if (acts.get(i) === rec) { ac.abort(); s.dataset.state = 'live'; } }, 3200);
      try { const m = await mod(); if (slotOf(i)) await ctx.part.loaded(2200); m.live?.(ctx); if (m.act && !fast && !still) await m.act(ctx); } catch { /* left in the middle: fine */ }
      if (acts.get(i) === rec && !ac.signal.aborted) { clearTimeout(rec.timer); s.dataset.state = 'live'; if (fast || still) { /* nothing played */ } }
      else if (acts.get(i) === rec) { s.dataset.state = 'live'; }
    };
    // ---- another part of the same kind in the same window: a steel lid drops, says its name while it loads, and flies up again ----
    const strips = [...el.querySelectorAll<HTMLElement>('.others')];
    let turn = 0;
    const swap = async (key: HTMLElement) => {
      const strip = key.closest<HTMLElement>('.others')!, kind = strip.dataset.for as Kind, i = kinds.indexOf(kind) + worldOffset, s = scenes[i], slot = slotOf(i), p = others[kind]?.find((o) => o.slug === key.dataset.slug);
      if (!slot || !p) return;
      if (slot.dataset.src === p.src) { partHandle(slot).replay(); return; }
      const mine = ++turn, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, rest = (ms: number) => new Promise((r) => setTimeout(r, ms));
      strip.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === key)));
      stopAct(i);
      const lid = slot.querySelector<HTMLElement>('.lid') ?? slot.appendChild(Object.assign(document.createElement('div'), { className: 'lid cut' })); lid.setAttribute('aria-hidden', 'true');
      lid.textContent = p.name; void lid.offsetWidth; lid.dataset.on = '';
      await rest(calm ? 0 : 130); const box = slot.getBoundingClientRect();
      if (!calm) film?.kick(7, box.left + box.width / 2, box.bottom, 26);
      if (mine !== turn) return;
      mounted.get(i)?.destroy(); mounted.delete(i);
      Object.assign(slot.dataset, { src: p.src, w: String(p.w), h: String(p.h), title: p.name }); slot.style.background = p.bg;
      const m = mountPart(slot); if (m) mounted.set(i, m);
      s.querySelectorAll('.w-part').forEach((n) => { n.textContent = p.name; });
      s.querySelectorAll<HTMLElement>('.w-try').forEach((n) => { n.hidden = !p.hint; n.lastChild!.textContent = ` ${p.hint}`; });
      const from = performance.now(); await partHandle(slot).loaded(3000); await rest(Math.max(220, 460 - (performance.now() - from)));
      if (mine !== turn) return;
      delete lid.dataset.on; if (mounted.has(i)) runAct(i, true);
      await rest(260); if (mine === turn) partHandle(slot).replay();
    };
    const onStrip = (e: MouseEvent) => { const key = (e.target as HTMLElement).closest<HTMLElement>('.other'); if (key) swap(key); };
    hud.addEventListener('click', onStrip);

    const leaveScene = (i: number) => { stopAct(i); scenes[i].dataset.state = 'left'; };

    // ---- the rack and the strip ----
    const rack = (i: number): Box => { const W = innerWidth, H = innerHeight, w = (W - 40) / 12; return { x: 24 + i * w, y: H - 94, w: w - 8, h: 70 }; };
    const label = (f: number) => { const n = Math.round(f), k = n - worldOffset; return k >= 0 && k < kinds.length ? `${libs.find((l) => l.id === kinds[k])?.name ?? kinds[k]}  ${k + 1} / ${kinds.length}` : n >= scenes.length - 1 ? 'The doors' : n === 1 ? 'What it is' : 'Opening'; };
    const progress = (f: number) => {
      const on = f >= 1;
      if (on !== trayOn) { trayOn = on; tray.hidden = !on; clearTimeout(dropTimer); if (on) { tray.dataset.drop = ''; dropTimer = window.setTimeout(() => delete tray.dataset.drop, 900); } else delete tray.dataset.drop; }
      hud.hidden = f < 0.05;
      trayKeys.forEach((b, k) => { const a = 1 - Math.min(1, Math.abs(f - (k + worldOffset))); b.style.setProperty('--high', (34 - 27 * a).toFixed(1)); b.setAttribute('aria-current', a > 0.5 ? 'step' : 'false'); });
      const t = label(f); if (t !== lastLabel) { lastLabel = t; where.textContent = t; const k = kinds[Math.round(f) - worldOffset]; strips.forEach((s) => { s.hidden = s.dataset.for !== k; }); }
    };

    // ---- the film ----
    const start = () => {
      el.classList.add('film'); history.scrollRestoration = 'manual';
      const specs: SceneSpec[] = scenes.map((s, i) => ({ el: s, hold: i === 0 ? HOLD.first : i === 1 ? HOLD.what : i === scenes.length - 1 ? HOLD.ending : HOLD.world, passage: i < scenes.length - 1 ? PASSAGES[sceneKinds[i]] : undefined }));
      dust.width = innerWidth; dust.height = innerHeight;
      film = new Film({ stage, view, spacer, fx, dust, scenes: specs, hooks: { arrive: (i, fast) => { scenes[i].dataset.state = 'arrived'; runAct(i, fast); }, leave: leaveScene, wake, progress, rack } });
      scenes.forEach((s) => (s.dataset.state = 'asleep'));
      (window as unknown as { __intro?: unknown }).__intro = { film, kinds: sceneKinds }; // read by .cache/intro/cam.mjs
      const h = decodeURIComponent(location.hash.slice(1));
      if (h) jump(h, true); else scrollTo(0, 0);
    };
    const stop = () => { film?.destroy(); film = null; el.classList.remove('film'); for (const [i] of acts) stopAct(i); wake(new Set()); scenes.forEach((s) => delete s.dataset.state); };

    // ---- flow: phones and reduced motion ----
    const flow = () => {
      flowRaf = 0; const H = innerHeight, mid = H / 2;
      const near = scenes.map((s, i) => [i, Math.abs(s.getBoundingClientRect().top + Math.min(s.offsetHeight, H) / 2 - mid), s.getBoundingClientRect()] as const).filter(([, , r]) => r.bottom > -H * 0.5 && r.top < H * 1.5).sort((a, b) => a[1] - b[1]).slice(0, 3);
      wake(new Set(near.map(([i]) => i)));
    };
    const askFlow = () => { if (!flowRaf) flowRaf = requestAnimationFrame(flow); };

    // ---- jumps ----
    const jump = (name: string, instant = false) => {
      const i = name === 'doors' ? scenes.length - 1 : sceneKinds.indexOf(name);
      if (i < 0) return false;
      if (film) { if (name === 'doors') film.toY(film.at(i, 0.02), instant); else film.to(i, { instant }); }
      else scenes[i].scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return true;
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest('a[href^="#"]') as HTMLAnchorElement | null; if (!a) return;
      if (jump(decodeURIComponent(a.getAttribute('href')!.slice(1)))) e.preventDefault();
    };
    const onHash = () => { jump(decodeURIComponent(location.hash.slice(1))); };
    el.addEventListener('click', onClick); addEventListener('hashchange', onHash);
    trayKeys.forEach((b, k) => b.addEventListener('click', () => jump(kinds[k])));

    // ---- which mode ----
    const mq = matchMedia('(min-width: 900px) and (min-height: 560px) and (prefers-reduced-motion: no-preference)');
    const mode = () => { if (mq.matches) { removeEventListener('scroll', askFlow); removeEventListener('resize', askFlow); start(); } else { stop(); addEventListener('scroll', askFlow, { passive: true }); addEventListener('resize', askFlow); flow(); } };
    mq.addEventListener('change', mode); mode();

    return () => { mq.removeEventListener('change', mode); removeEventListener('scroll', askFlow); removeEventListener('resize', askFlow); removeEventListener('hashchange', onHash); el.removeEventListener('click', onClick); hud.removeEventListener('click', onStrip); turn = -1; el.removeEventListener('pointermove', onPointer); stop(); cancelAnimationFrame(flowRaf); clearTimeout(dropTimer); clearTimeout(moreTimer); };
  }, [kinds, libs, sceneKinds.length]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <main className="intro" ref={root}>
      <div className="spacer" aria-hidden="true" />
      <div className="stage">
        <div className="view">
          <section className="scene floor s-first" data-kind="first" aria-label="MATTER">{first}</section>
          <section className="scene floor s-what" data-kind="what" aria-labelledby="what-is">{what}</section>
          {worlds.map((w, k) => <section key={kinds[k]} className="scene" data-kind={kinds[k]} aria-label={`${libs.find((l) => l.id === kinds[k])?.name}: ${libs.find((l) => l.id === kinds[k])?.question}`}>{w}</section>)}
          <section className="scene floor s-ending" id="doors" data-kind="ending" aria-labelledby="ending-title">{ending}</section>
          <div className="fx-layer" aria-hidden="true" />
        </div>
        <nav className="rack" hidden aria-label="Twelve kinds of part. Choose one to go to its world.">
          {libs.map((l, i) => (
            <Block key={l.id} finish={l.finish} high={34} className={`rack-key k-${l.id}`} style={{ '--i': i, ...finish(l.finish) } as CSSProperties}>
              <button type="button" aria-label={`${l.name}: ${l.question}`} className="rack-btn"><span className="cut">{l.name}</span></button>
            </Block>
          ))}
        </nav>
        <div className="hud" hidden>
          <Block finish="brushed-steel" high={18} className="where"><span className="cut" aria-live="polite" /></Block>
          {kinds.map((k) => (others[k]?.length ?? 0) > 1 && (
            <div key={k} className="others" data-for={k} role="group" aria-label={`Every part of the kind ${libs.find((l) => l.id === k)?.name}. Press one to see it in the window.`} hidden>
              {others[k].map((p) => (
                <button key={p.slug} type="button" className="block other" data-slug={p.slug} aria-pressed={p.shown} style={{ ...finish('brushed-steel'), '--high': 18 } as CSSProperties}>
                  <span className="face" aria-hidden="true" /><span className="cut">{p.name}</span>
                </button>
              ))}
            </div>
          ))}
          <a href="#doors" className="block skip" style={{ ...finish('brushed-steel'), '--high': 18 } as CSSProperties}><span className="face" aria-hidden="true" /><span className="cut">Skip the intro</span></a>
        </div>
        <canvas className="dust" aria-hidden="true" />
      </div>
    </main>
  );
}
