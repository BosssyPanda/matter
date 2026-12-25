import { Block } from '../../block';
import { finish } from '../kit';
import type { Kind } from '../types';
import './ending.css';

export type Alt = { slug: string; name: string };
export type EndingData = {
  /** The part worn on each kind in the sample website. */
  parts: Partial<Record<Kind, string>>;
  /** Every built part of each kind, for the keys that change one part. */
  alts: Record<string, Alt[]>;
  /** content/websites.json: the finished websites, for the three starters. */
  finished: { kind: string; choices: Record<string, unknown> }[];
};

/** Name, what is behind it in plain words, address, finish. Four different finishes. */
const DOORS = [
  ['Mix a website', 'Open this website in the fitting room.', '/mix', 'signal-red-enamel'],
  ['All parts', 'Every part, working, sorted by kind.', '/parts', 'brushed-steel'],
  ['Finished websites', 'Twelve choices made. Take one.', '/websites', 'weathered-steel'],
  ['Connect your AI tool', 'Lets your tool fetch any part.', '/connect', 'basalt'],
] as const;
const KEYS = [['ground', 'Another ground'], ['headline', 'Another headline'], ['menu', 'Another menu'], ['colour', 'Another colour']] as const;
const SITES = [['launch', 'A launch'], ['shop', 'A shop'], ['portfolio', 'A portfolio']] as const;
const keyStyle = { ...finish('brushed-steel'), '--high': 16 } as React.CSSProperties;

/** The last scene: twelve blocks lay themselves into one website, which you can change with one tap. All the movement is in act.ts. */
export function Ending({ data, libs }: { data: EndingData; libs: { id: string; name: string; finish: string }[] }) {
  const n = (k: string) => data.alts[k]?.length ?? 0;
  const has: Record<string, boolean> = { ground: n('backgrounds') + n('materials') > 1, headline: n('type') > 1, menu: n('navigation') > 1, colour: n('colour') > 1 };
  return (
    <div className="ending" data-phase="pre" data-data={JSON.stringify(data)} data-kinds={libs.map((l) => `${l.id}:${l.finish}:${l.name}`).join(',')}>
      <h2 id="ending-title" className="end-title big carved">Twelve choices. One website.</h2>
      <p className="end-cap">Sample website. Twelve parts, one page.</p>
      <div className="end-pockets" aria-hidden="true">{libs.map((l, i) => <i key={l.id} style={{ '--i': i } as React.CSSProperties} />)}</div>
      <Block finish="brushed-steel" high={60} className="end-site"><div className="pw"><div className="end-frame" /></div></Block>
      <div className="end-keys">
        <p className="end-hint">Tap a key. The whole page changes, its words stay.</p>
        <div className="end-group" role="group" aria-labelledby="end-l1">
          <p className="end-label" id="end-l1">Another website</p>
          {SITES.map(([k, t]) => (
            <button key={k} type="button" className="block end-key" data-key={`site:${k}`} aria-pressed={k === 'launch'} style={keyStyle}><span className="face" aria-hidden="true" /><span className="cut">{t}</span></button>
          ))}
        </div>
        <div className="end-group" role="group" aria-labelledby="end-l2">
          <p className="end-label" id="end-l2">Change one part</p>
          {KEYS.map(([k, t]) => has[k] && (
            <button key={k} type="button" className="block end-key" data-key={`part:${k}`} style={keyStyle}><span className="face" aria-hidden="true" /><span className="cut">{t}</span></button>
          ))}
        </div>
        <p className="end-now" aria-live="polite" />
      </div>
      <nav className="end-doors" aria-label="Where to go next">
        {DOORS.map(([name, line, href, f], i) => (
          <Block key={href} finish={f} high={34} href={href} className={`end-door d${i}`}><b className="big cut">{name}</b><span className="cut">{line}</span><i className="end-go" aria-hidden="true" /></Block>
        ))}
      </nav>
    </div>
  );
}
