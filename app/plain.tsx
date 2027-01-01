import type { ReactNode } from 'react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { registry, type Part } from './data';

/** The plain page of an address: real words and real links. It shows where the lake cannot: without scripts, without WebGL 2, and to search engines. */
export function Plain({ title, line, children }: { title: string; line?: string; children?: ReactNode }) {
  return (
    <>
      <nav aria-label="Site, plain"><a href="/">MATTER</a><a href="/parts">Parts</a><a href="/mix">Mix</a><a href="/websites">Websites</a><a href="/connect">Connect</a></nav>
      <main>
        <h1>{title}</h1>
        {line && <p>{line}</p>}
        {children}
      </main>
    </>
  );
}

export const kinds = registry.libraries;
/** The two sides of the library: parts of a website, and parts of an app. */
export const isApp = (kind: string) => kinds.find((k) => k.id === kind)?.group === 'app';
export const sideOf = (app: boolean) => registry.parts.filter((p) => isApp(p.library) === app);
export const counted = (app = false) => `${sideOf(app).length} ${app ? 'app' : 'website'} parts`;
export const partsOf = (id: string) => registry.parts.filter((p) => (p.shelf ?? p.library) === id);
export const partBy = (slug: string) => registry.parts.find((p) => p.slug === slug);

/** A list of parts with what each one is. */
export const List = ({ parts }: { parts: Part[] }) => (
  <ul>{parts.map((p) => <li key={p.slug}><a href={`/parts/${p.slug}`}>{p.name}</a> {p.line}</li>)}</ul>
);
/** All parts of one side, kind by kind, and the way to the other side. */
export const Kinds = ({ app = false }: { app?: boolean }) => (
  <>
    {kinds.filter((k) => isApp(k.id) === app).map((k) => <section key={k.id}><h2><a href={`/parts/${k.id}`}>{k.name}</a></h2><List parts={partsOf(k.id)} /></section>)}
    {sideOf(!app).length > 0 && <p><a href={app ? '/parts' : '/parts/app'}>{counted(!app)}</a>, <a href="/everyone">parts from everyone</a></p>}
  </>
);
/** Why somebody sees this page, on the pages that need the lake to work. */
export const Needs = () => <p>This page works with JavaScript and WebGL 2. Every part can also be opened by itself: see <a href="/parts">all parts</a>.</p>;

export type Site = { slug: string; name: string; kind: string; line: string };
export type Winner = { name: string; url: string; maker: string; award: string; when: string; proof: string; best: string; try: string };
const read = (file: string) => JSON.parse(readFileSync(join(process.cwd(), 'content', file), 'utf8'));
export const sites = read('websites.json') as Site[];
export const winners = read('awards.json') as Winner[];
/** The name of a winner in its address. app/lake/webs.js makes it the same way. */
export const winnerSlug = (w: Winner) => w.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const Winners = ({ list }: { list: Winner[] }) => (
  <ul>{list.map((w) => <li key={w.name}><a href={w.url} rel="noopener noreferrer">{w.name}</a> {w.award}, {w.when}. By {w.maker}. {w.best} <a href={w.proof} rel="noopener noreferrer">The proof</a></li>)}</ul>
);
