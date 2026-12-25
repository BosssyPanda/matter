'use client';

import Link from 'next/link';
import type { CSSProperties } from 'react';
import { DARK } from '../block';
import { Live } from '../live';
import type { MapData } from './types';

/** Phones: no board, one simple column. Three groups, twelve kinds, press one and its parts open under it, each running live, with the two keys. */
export function Column({ data, open, onPress }: { data: MapData; open: string | null; onPress: (kind: string) => void }) {
  return (
    <section className="col" aria-label="Parts by kind">
      {data.groups.map((g) => (
        <div key={g.id} className="cgroup">
          <h2 className="carved big">{g.name}</h2>
          {data.kinds.filter((k) => k.group === g.id).map((k) => {
            const on = open === k.id;
            return (
              <div key={k.id} className={`block kcard ${DARK.test(k.finish) ? 'dark' : ''}`} style={{ '--finish': `url(/assets/finishes/${k.finish}.webp)`, '--edge': `url(/assets/edges/${k.finish}.webp)`, '--high': 22 } as CSSProperties}>
                <span className="face" aria-hidden="true" />
                <button type="button" className="khead" aria-expanded={on} disabled={k.parts.length === 0} onClick={() => onPress(k.id)}>
                  <span className="plate">{k.name}</span>
                  <span className="q">{k.question}</span>
                  <span className="count">{k.parts.length} {k.parts.length === 1 ? 'part' : 'parts'}</span>
                </button>
                {on && (
                  <div className="kparts">
                    {k.parts.map((p) => (
                      <article key={p.slug} className="kpart">
                        <Live name={p.name} view={{ src: p.src, w: p.w, h: p.h }} bg={p.bg} />
                        <h3 className="plate">{p.name}</h3>
                        <p className="sline">{p.line}</p>
                        <div className="mp-keys">
                          <Link className="block key dark" style={{ '--finish': 'url(/assets/finishes/signal-red-enamel.webp)', '--edge': 'url(/assets/edges/signal-red-enamel.webp)', '--high': 16 } as CSSProperties} href={`/mix#wear=${p.slug}`}><span className="face" aria-hidden="true" /><span className="cut">Wear it</span></Link>
                          <Link className="block key" style={{ '--finish': 'url(/assets/finishes/brushed-steel.webp)', '--edge': 'url(/assets/edges/brushed-steel.webp)', '--high': 16 } as CSSProperties} href={`/parts/${p.slug}`}><span className="face" aria-hidden="true" /><span className="cut">Its page</span></Link>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}
