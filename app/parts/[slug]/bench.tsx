'use client';

// The top of a part's page: MATTER and the kind, the name cut into the concrete, the steel frame with the part at work in it,
// and the settings beside it. "Take the code" turns the whole frame over; the code is on its back and the settings stay where they are.
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { DARK } from '../../block';
import { Settings } from './settings';
import { Turn, type Side } from './turn';
import { Under, type CodeFile, type Kind } from './under';
import { defaultsOf, fromHash, toHash } from './values';
import type { BenchPart, FullPart, Picture, Value, Values } from './types';
import './bench.css';

type Lib = typeof import('../../../lib/export.mjs');
type Mode = 'site' | 'alone';

const material = (finish: string) => ({ '--finish': `url(/assets/finishes/${finish}.webp)`, '--edge': `url(/assets/edges/${finish}.webp)` });

/** A block of real material that is a link. It lifts under the hand like the keys do. */
function Plank({ href, finish, rest = 22, className = '', children, ...more }: { href: string; finish: string; rest?: number; className?: string; children: ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const css = { '--rest': rest, ...material(finish) } as CSSProperties;
  const cls = `block lifts ${DARK.test(finish) ? 'dark' : ''} ${className}`;
  const inside = <><span className="face" aria-hidden="true" />{children}</>;
  return href.startsWith('/') && !href.startsWith('/mix') ? <Link className={cls} style={css} href={href} {...more}>{inside}</Link> : <a className={cls} style={css} href={href} {...more}>{inside}</a>;
}

function Press({ finish, rest = 22, className = '', style, children, ...more }: { finish: string; rest?: number; className?: string; children: ReactNode; ref?: React.Ref<HTMLButtonElement> } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const css = { '--rest': rest, ...material(finish), ...style } as CSSProperties;
  return <button type="button" className={`block lifts ${DARK.test(finish) ? 'dark' : ''} ${className}`} style={css} {...more}><span className="face" aria-hidden="true" />{children}</button>;
}

const Bolts = () => <><i className="bolt a hw" aria-hidden="true" /><i className="bolt b hw" aria-hidden="true" /><i className="bolt c hw" aria-hidden="true" /><i className="bolt d hw" aria-hidden="true" /></>;

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = () => matchMedia('(max-width: 1100px)').matches;

export function Bench({ part, pictures }: { part: BenchPart; pictures: Picture[] }) {
  const defaults = useMemo(() => defaultsOf(part.controls), [part]);
  const [values, setValues] = useState<Values>(defaults);
  const [side, setSide] = useState<Side>(0);
  const [landed, setLanded] = useState<Side>(0);
  const [mode, setMode] = useState<Mode>('site');
  const [kind, setKind] = useState<Kind>('plain');
  const [file, setFile] = useState(0);
  const [copied, setCopied] = useState('');
  const [said, setSaid] = useState('');
  const [full, setFull] = useState<FullPart | null>(null);
  const [lib, setLib] = useState<Lib | null>(null);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState('');
  const [flip, setFlip] = useState(false);
  const [more, setMore] = useState(false);

  const root = useRef<HTMLDivElement>(null), benchEl = useRef<HTMLElement>(null), rig = useRef<HTMLDivElement>(null), slab = useRef<HTMLDivElement>(null);
  const dials = useRef<HTMLDivElement>(null), cast = useRef<HTMLDivElement>(null), dust = useRef<HTMLDivElement>(null), screen = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null);
  const front = useRef<HTMLElement>(null), back = useRef<HTMLElement>(null), name = useRef<HTMLHeadingElement>(null), turnKey = useRef<HTMLButtonElement>(null);
  const turn = useRef<Turn | null>(null), latest = useRef(values), asked = useRef(false);
  const queued = useRef(0), saving = useRef(0), copying = useRef(0), turned = useRef(false);

  // ---- the code: loaded when it is asked for or something changes, never with the first page ----
  const loadCode = useCallback(() => {
    if (asked.current) return;
    asked.current = true;
    Promise.all([
      fetch(`/parts/${part.slug}.json`).then((r) => { if (!r.ok) throw new Error('no code'); return r.json() as Promise<FullPart>; }),
      import('../../../lib/export.mjs'),
    ]).then(([p, l]) => { setFull(p); setLib(l); }).catch(() => { asked.current = false; setFailed(true); });
  }, [part.slug]);

  const code = useRef<{ files: CodeFile[]; install: string[] } | null>(null);
  const built = useMemo(() => {
    if (!full || !lib) return null;
    if (side === 0 && code.current) return code.current;   // while the frame is on its front the code is not worked out again
    if (side === 0) return null;
    const origin = location.origin;
    let out: { files: CodeFile[]; install: string[] };
    if (kind === 'plain') out = { files: [{ name: `${part.slug}.html`, text: lib.exportPlain(full, values, { origin }) }], install: [] };
    else { const r = lib.exportReact(full, values, { origin }); out = { files: [{ name: `${r.name}.jsx`, text: r.jsx }, { name: `${r.name}.css`, text: r.css }], install: r.install }; }
    code.current = out;
    return out;
  }, [full, lib, kind, side, side === 1 ? values : null, part.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- settings reach the part inside its frame, while the hand is still moving ----
  const post = useCallback(() => { frame.current?.contentWindow?.postMessage({ type: 'matter:values', values: latest.current }, location.origin); }, []);
  const soon = useCallback(() => { if (!queued.current) queued.current = requestAnimationFrame(() => { queued.current = 0; post(); }); }, [post]);
  const remember = useCallback((next: Values) => {
    clearTimeout(saving.current);
    saving.current = window.setTimeout(() => {
      const hash = toHash(part.controls, next, pictures);
      history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
    }, 220);
  }, [part.controls, pictures]);
  const change = useCallback((key: string, value: Value) => {
    const next = { ...latest.current, [key]: value };
    latest.current = next; setValues(next); soon(); remember(next); loadCode();
  }, [soon, remember, loadCode]);
  const asItCame = useCallback(() => { latest.current = defaults; setValues(defaults); soon(); remember(defaults); }, [defaults, soon, remember]);
  const changed = useMemo(() => toHash(part.controls, values, pictures) !== '', [part.controls, values, pictures]);

  // a set-up part opened again from the address (checked on the way in)
  useLayoutEffect(() => {
    const read = () => {
      const got = fromHash(part.controls, location.hash, pictures);
      const next = { ...defaults, ...got };
      latest.current = next; setValues(next); soon();
      if (Object.keys(got).length) loadCode();
    };
    read();
    addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, [part.controls, pictures, defaults, soon, loadCode]);

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.type === 'matter:ready') post();
      if (e.data?.type === 'matter:value' && e.data.values) { // somebody turned a setting on the part itself: its dial follows
        const got = Object.fromEntries(part.controls.filter((c) => ['number', 'string'].includes(typeof e.data.values[c.key])).map((c) => [c.key, e.data.values[c.key] as Value]));
        const next = { ...latest.current, ...got };
        latest.current = next; setValues(next); remember(next);
      }
    };
    addEventListener('message', on);
    return () => { removeEventListener('message', on); cancelAnimationFrame(queued.current); queued.current = 0; clearTimeout(saving.current); clearTimeout(copying.current); };
  }, [post, part.controls, remember]);

  // ---- the turn ----
  useEffect(() => {
    const t = new Turn(
      { around: root.current!, stage: benchEl.current!, rig: rig.current!, slab: slab.current!, cast: cast.current!, dust: dust.current! },
      { moving: (on) => root.current?.toggleAttribute('data-moving', on), landed: (s) => setLanded(s), flat: narrow },
    );
    turn.current = t;
    return () => t.destroy();
  }, []);

  const turnTo = useCallback((to: Side) => {
    if (to === 1) loadCode();
    turned.current = true;
    setSide(to); setFlip(true);
    turn.current?.go(to, calm() || narrow());
  }, [loadCode]);

  useEffect(() => {
    // the words that tell somebody without sight what happened, and the keyboard follows the turn
    if (landed !== side || !turned.current) return;
    setSaid(landed === 1 ? 'Turned over. The code is on the back.' : 'Turned back. The part is on the front.');
    // the keyboard follows the turn also after a mouse click, so Tab goes on from the new side and not from a place far below
    (landed === 1 ? back.current : turnKey.current)?.focus({ preventScroll: true });
  }, [landed, side]);

  // on a phone the back takes the place of the front, high above the key that was pressed: bring it into view
  useEffect(() => {
    if (!turned.current || !narrow()) return;
    benchEl.current?.scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  }, [side]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape' && side === 1 && !e.defaultPrevented) turnTo(0); };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, [side, turnTo]);

  // ---- Copy says what happened ----
  const copy = useCallback(async () => {
    const f = built?.files[Math.min(file, built.files.length - 1)];
    if (!f) return;
    let ok = false;
    try { await navigator.clipboard.writeText(f.text); ok = true; } catch {
      const ta = document.createElement('textarea'); ta.value = f.text; ta.style.cssText = 'position:fixed;opacity:0'; document.body.append(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; } ta.remove();
    }
    setCopied(ok ? 'Copied' : 'Not copied');
    setSaid(ok ? `Copied ${f.name} to the clipboard.` : `Could not copy ${f.name}. Select the code and copy it by hand.`);
    clearTimeout(copying.current);
    copying.current = window.setTimeout(() => setCopied(''), 1700);
  }, [built, file]);

  // ---- more settings below than the panel shows: say so ----
  useLayoutEffect(() => {
    const el = dials.current;
    if (!el) return;
    const look = () => setMore(el.scrollHeight - el.clientHeight > 8 && el.scrollTop + el.clientHeight < el.scrollHeight - 8);
    look();
    const ro = new ResizeObserver(look); ro.observe(el);
    el.addEventListener('scroll', look, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener('scroll', look); };
  }, [part.controls, values]);

  // ---- how big the part is shown ----
  useLayoutEffect(() => {
    const el = screen.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth, h = el.clientHeight;
      const v = mode === 'alone' && part.alone ? part.alone : part.site;
      const s = mode === 'alone' ? Math.min(1, w / v.w, h / v.h) : w / v.w;
      front.current?.style.setProperty('--rk', String(s));
      setShown(`Real size ${v.w} × ${v.h} px, shown at ${Math.round(s * 100)}%`);
    };
    measure();
    const ro = new ResizeObserver(measure); ro.observe(el);
    return () => ro.disconnect();
  }, [mode, part]);

  // ---- the name fills the width it has, on one line or on two ----
  useLayoutEffect(() => {
    const h = name.current;
    if (!h) return;
    const fit = () => {
      const row = h.parentElement!, col = row.firstElementChild!.clientWidth, room = row.clientHeight;
      h.style.fontSize = '100px'; h.style.whiteSpace = 'nowrap'; h.style.width = 'max-content';
      const one = (100 * col) / h.scrollWidth * 0.99;
      h.style.width = ''; h.style.whiteSpace = '';
      const wide = narrow();
      if (wide) { h.style.fontSize = `${Math.max(34, Math.min(64, one))}px`; return; }
      let size = Math.min(150, one);
      if (size < room / 1.7) {
        size = Math.min(room / 1.78, one * 1.9);
        h.style.fontSize = `${size}px`;
        while ((h.scrollWidth > col + 1 || h.offsetHeight > room + 2) && size > 34) { size -= 2; h.style.fontSize = `${size}px`; }
      }
      h.style.fontSize = `${size}px`;
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(h.parentElement!);
    document.fonts?.ready.then(fit);
    return () => ro.disconnect();
  }, [part.name]);

  const view = mode === 'alone' && part.alone ? part.alone : part.site;
  const finishName = part.finish;
  const aloneStyle = mode === 'alone' ? ({ '--w': view.w, '--h': view.h, width: view.w, height: view.h } as CSSProperties) : undefined;
  // while the back is showing nobody sees the part, so the front is not drawn and the part in it stops running (content-visibility, bench.css);
  // it wakes the moment the turn back begins
  const asleep = side === 1 && landed === 1;

  return (
    <div ref={root} className="bp" data-side={side} {...(flip ? { 'data-flip': '' } : {})} style={{ '--chars': Math.max(4, part.name.length) } as CSSProperties}>
      <div className="bp-page">
        <header className="name-row">
          <h1 ref={name} className="big carved" data-jolt>{part.name}</h1>
          <p data-jolt>{part.line}</p>
        </header>

        <section ref={benchEl} className="bench" aria-label={`${part.name}: the part and its settings`}>
          <div ref={cast} className="cast" aria-hidden="true" />
          <div ref={dust} className="dust" aria-hidden="true" />
          <div ref={rig} className="rig">
            <div ref={slab} className="slab">
              <i className="side s-top" aria-hidden="true" /><i className="side s-bottom" aria-hidden="true" /><i className="side s-left" aria-hidden="true" /><i className="side s-right" aria-hidden="true" />

              <section ref={front} className="plane front" aria-label={`${part.name}, running`} inert={side === 1} {...(asleep ? { 'data-asleep': '' } : {})}>
                <span className="skin" aria-hidden="true" /><Bolts />
                <div className="bp-plate cut">
                  {part.alone
                    ? <div className="modes" role="group" aria-label="What to show">
                        <Press finish="brushed-steel" aria-pressed={mode === 'site'} onClick={() => setMode('site')}>In a website</Press>
                        <Press finish="brushed-steel" aria-pressed={mode === 'alone'} onClick={() => setMode('alone')}>On its own</Press>
                      </div>
                    : <b>In a sample website</b>}
                  <output aria-live="off">{shown}</output>
                </div>
                <div ref={screen} className="screen" style={{ '--ground': part.stage?.bg || '#fff' } as CSSProperties}>
                  <iframe key={mode} ref={frame} className={mode === 'alone' ? 'alone' : 'site'} style={aloneStyle} title={`${part.name}, ${mode === 'alone' ? 'on its own' : 'in a sample website'}, running`} src={view.src} onLoad={post} />
                </div>
                <div className="ruler x cut" aria-hidden="true">{mode === 'site' && [200, 400, 600, 800, 1000].map((n) => <b key={n} style={{ '--n': n } as CSSProperties}>{n} px</b>)}</div>
                <div className="ruler y" aria-hidden="true" />
              </section>

              <section ref={back} className="plane back" aria-label={`${part.name}, the back: code and notes`} inert={side === 0} tabIndex={-1}>
                <span className="skin" aria-hidden="true" /><Bolts />
                <div className="bp-plate cut">
                  <b>Underside <span style={{ fontWeight: 560, opacity: .85 }}>{part.name}</span></b>
                  <Press finish="brushed-steel" rest={10} className="kbtn" style={{ padding: '6px 13px 7px', fontSize: 13.5, color: 'var(--ink)' }} onClick={() => turnTo(0)}>Turn back</Press>
                </div>
                <Under part={part} kind={kind} setKind={(k) => { setKind(k); setFile(0); }} files={built?.files ?? null} file={file} setFile={setFile} loading={asked.current && !failed} failed={failed}
                  copied={copied} copy={copy} follow={side === 1} install={built?.install ?? []} />
              </section>
            </div>
          </div>

          <aside className="block panel" style={{ '--high': 50, ...material('brushed-steel') } as CSSProperties} aria-label="Settings" data-jolt>
            <span className="face" aria-hidden="true" />
            <header>
              <h2 className="cut">Settings</h2>
              {changed && <Press finish="brushed-steel" rest={10} className="reset" onClick={asItCame}>As it came</Press>}
            </header>
            <div className="groove" />
            <div className="dialsbox">
              <div ref={dials} className="dials" tabIndex={-1}><Settings controls={part.controls} values={values} pictures={pictures} change={change} /></div>
              {more && <Press finish="brushed-steel" className="more-cue" onClick={() => dials.current?.scrollBy({ top: Math.max(120, dials.current.clientHeight * 0.7), behavior: calm() ? 'auto' : 'smooth' })}><span className="cut">More settings below<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M1.5 3.5 6 8.5l4.5-5" fill="none" stroke="currentColor" strokeWidth="2.4" /></svg></span></Press>}
            </div>
            <div className="groove" />
            <footer>
              <Plank href={`/mix#wear=${part.slug}`} finish="signal-red-enamel" className="act"><span className="cut">Wear it<small>On a whole website</small></span></Plank>
              <Press ref={turnKey} finish="black-rubber" className="act" onClick={() => turnTo(side === 0 ? 1 : 0)} onPointerEnter={loadCode} onFocus={loadCode}><span className="cut">{side === 0 ? 'Take the code' : 'Turn it back'}<small>{side === 0 ? 'Copy it' : 'To the part'}</small></span></Press>
            </footer>
            <Bolts />
          </aside>
        </section>
        <p className="sr" role="status" aria-live="polite">{said}</p>
      </div>
    </div>
  );
}
