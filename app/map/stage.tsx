'use client';

import Link from 'next/link';
import { memo, type CSSProperties, type Ref } from 'react';
import { INNER, panelHeight, tilesOf, type Rect } from './board';
import type { MapKind } from './types';

const box = (r: Rect): CSSProperties => ({ left: r.x, top: r.y, width: r.w, height: r.h });
const tone = (finish: string): CSSProperties => ({ '--finish': `url(/assets/finishes/${finish}.webp)`, '--edge': `url(/assets/edges/${finish}.webp)` }) as CSSProperties;

type KeyProps = { finish: string; dark?: boolean; className?: string; children: string } & ({ href: string; onClick?: undefined; keyRef?: Ref<HTMLAnchorElement> } | { href?: undefined; onClick: () => void; keyRef?: Ref<HTMLButtonElement> });
/** A key: a small block of its own material that sinks when pressed. */
function Key(p: KeyProps) {
  const css = { ...tone(p.finish), '--high': 18 } as CSSProperties;
  const inside = <><span className="face" aria-hidden="true" /><span className="cut">{p.children}</span></>;
  const cls = `block key ${p.dark ? 'dark' : ''} ${p.className ?? ''}`;
  return p.href ? <Link ref={p.keyRef as Ref<HTMLAnchorElement>} href={p.href} className={cls} style={css}>{inside}</Link> : <button ref={p.keyRef as Ref<HTMLButtonElement>} type="button" className={cls} style={css} onClick={p.onClick}>{inside}</button>;
}

/** Inside the open plot there are two sets of things, with the live windows between them: what lies under them (the faces of the tiles, the panel)
 *  and what lies on top (name, keys, the tiles' name plates and their hit areas). Nothing scrolls. The first part of `lineup` is the large one;
 *  pressing a tile swaps it with the large one, in the tile's place. */
export const StageBack = memo(function StageBack({ kind, count, settings }: { kind: MapKind; count: number; settings: string[] }) {
  const { tiles, panel } = tilesOf(count, panelHeight(settings));
  return (
    <div className="under">
      {tiles.map((t, i) => <span key={i} className="block tface" data-i={i} style={{ ...box({ x: INNER.side.x + t.x, y: INNER.side.y + t.y, w: t.w, h: t.h }), ...tone(kind.finish), '--high': 12 } as CSSProperties}><span className="face" aria-hidden="true" /></span>)}
      {panel && panel.h > 0 && (
        <div className="pit" style={box({ x: INNER.side.x + panel.x, y: INNER.side.y + panel.y, w: panel.w, h: panel.h })}>
          <h3 className="pt">Change on its page</h3>
          <p className="pl">{settings.join(', ')}.</p>
        </div>
      )}
    </div>
  );
});

type Front = { kind: MapKind; lineup: string[]; onSwap: (slug: string) => void; onBack: () => void; wearRef: Ref<HTMLAnchorElement> };
export const StageFront = memo(function StageFront({ kind, lineup, onSwap, onBack, wearRef }: Front) {
  const by = (s: string) => kind.parts.find((p) => p.slug === s)!;
  const main = by(lineup[0]);
  const rest = lineup.slice(1).map(by).filter(Boolean);
  const { tiles } = tilesOf(rest.length, panelHeight(main.settings));
  return (
    <div className="over">
      <div className="caption" style={box(INNER.caption)}>
        <h2 className="sname big">{main.name}</h2>
        <p className="sline">{main.line}</p>
      </div>
      <div className="mp-keys" style={box(INNER.keys)}>
        <Key keyRef={wearRef} href={`/mix#wear=${main.slug}`} finish="signal-red-enamel" dark className="wear">Wear it</Key>
        <Key href={`/parts/${main.slug}`} finish="brushed-steel">Its page</Key>
        <Key onClick={onBack} finish="brushed-steel">Back to the map</Key>
      </div>
      {rest.map((p, i) => (
        <button key={i} type="button" className="thit" data-i={i} style={box({ x: INNER.side.x + tiles[i].x, y: INNER.side.y + tiles[i].y, w: tiles[i].w, h: tiles[i].h })} onClick={() => onSwap(p.slug)} aria-label={`${p.name}. Press to swap it in.`}>
          <span className="nm">{p.name}</span>
        </button>
      ))}
    </div>
  );
});
