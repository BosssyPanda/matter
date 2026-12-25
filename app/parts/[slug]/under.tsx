'use client';

// The back of the frame. Plain sentences for somebody who has never done this (what the code is, that their settings are already in it,
// where it goes), then the code on black rubber (Plain or React, with a red Copy), then what the part is meant to be and where it comes from.
import { Fragment, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { Code } from './code';
import type { BenchPart, Source } from './types';

export type CodeFile = { name: string; text: string };
export type Kind = 'plain' | 'react';

const safeUrl = (u?: string) => { try { const x = new URL(String(u)); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : ''; } catch { return ''; } };
const steel = { '--finish': 'url(/assets/finishes/brushed-steel.webp)', '--edge': 'url(/assets/edges/brushed-steel.webp)' } as CSSProperties;
const red = { '--finish': 'url(/assets/finishes/signal-red-enamel.webp)', '--edge': 'url(/assets/edges/signal-red-enamel.webp)' } as CSSProperties;

/** Where it comes from. "Original" means made for MATTER. A part seen elsewhere shows the place it was seen, with its link and the date as it was written down. */
function Origin({ source }: { source: Source }) {
  const url = safeUrl(source.url), proof = safeUrl(source.award?.proof);
  const seen = source.kind === 'observed';
  return (
    <div className="origin">
      <h3>Where it comes from</h3>
      <p className="kind">{seen ? 'Seen in the wild' : 'Original'}</p>
      <p>{seen ? "Seen on a real website. This is MATTER's own version of it." : 'Made for MATTER, not copied from a website.'}</p>
      {source.observation && <p>{source.observation}</p>}
      {seen && (source.site || url) && <p>{url ? <a href={url} rel="noopener noreferrer" target="_blank">{source.site || url}</a> : source.site}{source.studio ? `, ${source.studio}` : ''}</p>}
      {seen && source.evidence && <p>{source.evidence}</p>}
      {seen && source.changed && <p>Changed here: {source.changed}</p>}
      {source.award?.name && <p>{proof ? <a href={proof} rel="noopener noreferrer" target="_blank">{source.award.name}</a> : source.award.name}</p>}
    </div>
  );
}

const Key = ({ children, className = '', ...rest }: { children: ReactNode; className?: string } & ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button type="button" className={`block lifts ${className}`} style={steel} {...rest}><span className="face" aria-hidden="true" />{children}</button>
);

export function Under({ part, kind, setKind, files, file, setFile, loading, failed, copied, copy, follow, install }: {
  part: BenchPart; kind: Kind; setKind: (k: Kind) => void; files: CodeFile[] | null; file: number; setFile: (n: number) => void;
  loading: boolean; failed: boolean; copied: string; copy: () => void; follow: boolean; install: string[];
}) {
  const shown = files?.[Math.min(file, (files?.length ?? 1) - 1)];
  const base = files?.[0]?.name.replace(/\.\w+$/, '') ?? 'Part';
  const needs = Object.keys(part.deps || {});
  return (
    <div className="bp-under">
      <div className="how">
        {kind === 'plain'
          ? <>
              <p><b>Plain</b> is one ordinary web page, a single file that works anywhere. Your settings are already in it. Press Copy, paste it into a new file called <code>{part.slug}.html</code>, then double-click that file: it opens in your browser and runs by itself.{needs.length > 0 && ` It loads ${needs.join(' and ')} from the web, so there is nothing to install.`}</p>
              <p>Building a site with an AI tool? Paste this code into it and say where the part should go.</p>
            </>
          : <p><b>React</b> is for sites that are already built with React or Next.js. Your settings are already in the code. Make two files in your project, for example in its <code>components</code> folder: <code>{base}.jsx</code> and <code>{base}.css</code>. Paste one into each, then write <code>{`<${base} />`}</code> where the part should show.</p>}
        {kind === 'react' && install.length > 0 && <p className="needs">It needs {needs.join(' and ')}. Install it first: <code>npm install {install.join(' ')}</code></p>}
      </div>
      <div className="cols">
        <div className="slabcode">
          <div className="cbar">
            <div className="cbar" role="group" aria-label="Kind of code" style={{ margin: 0 }}>
              <Key className="kbtn" aria-pressed={kind === 'plain'} onClick={() => setKind('plain')}>Plain</Key>
              <Key className="kbtn" aria-pressed={kind === 'react'} onClick={() => setKind('react')}>React</Key>
            </div>
            <button type="button" className="block dark lifts kbtn copy gap" style={red} onClick={copy} disabled={!shown}>
              <span className="face" aria-hidden="true" /><span className="cut">{copied || 'Copy'}</span>
            </button>
          </div>
          {kind === 'react' && files && files.length > 1 && (
            <div className="files" role="group" aria-label="File">
              {files.map((f, i) => <Key key={f.name} aria-pressed={i === file} onClick={() => setFile(i)}>{f.name}</Key>)}
            </div>
          )}
          <div className="codewell">
            {shown ? <Code text={shown.text} name={`${kind}:${shown.name}`} follow={follow} label={`Code of ${part.name}, ${shown.name}`} /> : <p className="waiting" role="status">{failed ? 'The code could not be loaded. Reload the page.' : loading ? 'Loading the code' : ''}</p>}
          </div>
        </div>
        <div className="notes">
          {part.meantToBe.length > 0 && (
            <Fragment>
              <h3>Meant to be</h3>
              <p className="aim">What it promises. Check it on the part in front, then tick it.</p>
              <ul className="checks">{part.meantToBe.map((t, i) => <li key={i}><label><input type="checkbox" /><span className="bx" aria-hidden="true" />{t}</label></li>)}</ul>
            </Fragment>
          )}
          <Origin source={part.source} />
        </div>
      </div>
    </div>
  );
}
