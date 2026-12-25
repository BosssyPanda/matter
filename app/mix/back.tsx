'use client';

// The back of the steel frame: this website as code, Plain (one page that opens by itself) or React (two files), the list of the twelve parts, one Copy key, one Save key.
import { useCallback, useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { Code } from '../parts/[slug]/code';
import { wornOf, type Outfit } from './engine';

type File = { name: string; text: string };
type Flavour = 'plain' | 'react';
const steel = { '--finish': 'url(/assets/finishes/brushed-steel.webp)', '--edge': 'url(/assets/edges/brushed-steel.webp)' } as CSSProperties;
const red = { '--finish': 'url(/assets/finishes/signal-red-enamel.webp)', '--edge': 'url(/assets/edges/signal-red-enamel.webp)' } as CSSProperties;

export const Key = ({ children, className = '', ...rest }: { children: ReactNode; className?: string } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={`block lifts ${className}`} style={steel} {...rest}><span className="face" aria-hidden="true" />{children}</button>
);

/** Turns the website into files. The parts come from the same files the live page uses, so what is copied is what is seen. */
async function build(outfit: Outfit, flavour: Flavour): Promise<File[]> {
  const [O, X, plans] = await Promise.all([import('../../lib/outfit.mjs'), import('../../lib/export.mjs'), import('../../content/plans.json')]);
  const slugs = [...new Set(Object.values(outfit.choices).flatMap((v) => (Array.isArray(v) ? v : v ? [v] : [])).map((c) => c.part))];
  const defs = new Map<string, unknown>();
  await Promise.all(slugs.map(async (s) => { const r = await fetch(`/parts/${encodeURIComponent(s)}.json`); if (r.ok) defs.set(s, await r.json()); }));
  const find = (s: string) => defs.get(s) ?? null;
  const F = O.pieces(find);
  const clean = O.unpack(O.pack(outfit), find) ?? outfit;
  const page = X.exportPage(O.toPage(clean, find, plans.default ?? plans), F, { origin: location.origin });
  return flavour === 'plain' ? [{ name: 'my-website.html', text: page.doc }] : [{ name: `${page.react.name}.jsx`, text: page.react.jsx }, { name: `${page.react.name}.css`, text: page.react.css }];
}

export function Back({ outfit, kinds, partName, active }: { outfit: Outfit | null; kinds: { id: string; name: string }[]; partName: (slug: string) => string; active: boolean }) {
  const [flavour, setFlavour] = useState<Flavour>('plain');
  const [files, setFiles] = useState<File[] | null>(null);
  const [file, setFile] = useState(0);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState('');
  const run = useRef(0), timer = useRef(0);
  const key = outfit ? `${flavour}|${JSON.stringify(outfit.choices)}|${outfit.name}` : '';

  useEffect(() => {
    if (!active || !outfit) return;
    const my = ++run.current;
    setFailed(false);
    build(outfit, flavour).then((f) => { if (my === run.current) { setFiles(f); setFile((n) => Math.min(n, f.length - 1)); } }).catch(() => { if (my === run.current) setFailed(true); });
  }, [active, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const shown = files?.[Math.min(file, (files?.length ?? 1) - 1)];
  const say = (t: string) => { setCopied(t); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setCopied(''), 1800); };
  const copy = useCallback(async () => {
    if (!shown) return;
    try { await navigator.clipboard.writeText(shown.text); say('Copied'); } catch {
      const area = Object.assign(document.createElement('textarea'), { value: shown.text });
      document.body.append(area); area.select(); const ok = document.execCommand('copy'); area.remove(); say(ok ? 'Copied' : 'Select and copy');
    }
  }, [shown]);
  const save = useCallback(() => {
    if (!shown) return;
    const url = URL.createObjectURL(new Blob([shown.text], { type: 'text/plain;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: shown.name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
    say('Saved');
  }, [shown]);

  return (
    <div className="mxback">
      <div className="slabcode">
        <div className="cbar">
          <div className="cbar" role="group" aria-label="Kind of code">
            <Key className="kbtn" aria-pressed={flavour === 'plain'} onClick={() => { setFlavour('plain'); setFile(0); }}>Plain</Key>
            <Key className="kbtn" aria-pressed={flavour === 'react'} onClick={() => { setFlavour('react'); setFile(0); }}>React</Key>
          </div>
          <button type="button" className="block dark lifts kbtn copy gap" style={red} onClick={copy} disabled={!shown}><span className="face" aria-hidden="true" /><span className="cut">{copied === 'Copied' || copied === 'Select and copy' ? copied : 'Copy'}</span></button>
          <Key className="kbtn" onClick={save} disabled={!shown}>{copied === 'Saved' ? 'Saved' : 'Save'}</Key>
        </div>
        {flavour === 'react' && files && files.length > 1 && (
          <div className="files" role="group" aria-label="File">{files.map((f, i) => <Key key={f.name} aria-pressed={i === file} onClick={() => setFile(i)}>{f.name}</Key>)}</div>
        )}
        <div className="codewell">
          {shown ? <Code text={shown.text} name={`${flavour}:${shown.name}`} follow={false} label={`Code of your website, ${shown.name}`} /> : <p className="waiting" role="status">{failed ? 'The code could not be loaded. Reload the page.' : 'Loading the code'}</p>}
        </div>
        <p className="how">{flavour === 'plain' ? 'Plain is one file. Save it, double-click it, and it opens in your browser by itself.' : 'React is two files for a React or Next.js project. Copy each one into your components folder.'}</p>
      </div>
      <div className="notes">
        <h3>The twelve parts</h3>
        <ul className="twelve">{kinds.map((k) => { const w = wornOf(outfit, k.id); return <li key={k.id}><span>{k.name}</span><b data-own={w.length ? undefined : ''}>{w.length ? w.map(partName).join(' + ') : 'Its own'}</b></li>; })}</ul>
      </div>
    </div>
  );
}
