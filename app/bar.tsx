import type { ReactNode } from 'react';
import { BarLine } from './bar-line';
import { Block } from './block';

const PAGES = [['parts', 'Parts'], ['mix', 'Mix'], ['websites', 'Websites'], ['connect', 'Connect']] as const;

/** The same bar on every page: home, the four places, and at the right end what this page can do. The key of the page you are on is pressed into the floor.
 *  `line` is the first line of the page (docs/SITE.md, "Say what it is"): it is the page's h1 and stands right of the keys, on the floor. */
export function Bar({ here, line, children }: { here?: (typeof PAGES)[number][0]; line?: string; children?: ReactNode }) {
  return (
    <header className="bar">
      <Block finish="basalt" high={22} href="/" className="bar-home"><span className="cut big">MATTER</span></Block>
      <nav aria-label="The four places">
        {PAGES.map(([id, name]) => (
          <Block key={id} finish="brushed-steel" high={here === id ? 4 : 16} href={`/${id}`} current={here === id} className="bar-key"><span className="cut">{name}</span></Block>
        ))}
      </nav>
      {line && <BarLine fallback={line} />}
      {children && <div className="bar-tools">{children}</div>}
    </header>
  );
}
