import type { CSSProperties, ReactNode } from 'react';
import { Block } from '../block';
import { allPartsHref } from './worlds';
import type { WorldProps } from './types';
import './worlds/words.css';

/** Shared pieces for the twelve worlds. Add to this file, never change what is already here: every world uses it. */

export const finish = (f: string) => ({ '--finish': `url(/assets/finishes/${f}.webp)`, '--edge': `url(/assets/edges/${f}.webp)` }) as CSSProperties;

/** The place where the live part is mounted by the engine. Give it a size with CSS; the part fits into it. */
export function Slot({ part, scale, grow, className = '', style }: { part: WorldProps['part']; scale?: number; grow?: boolean; className?: string; style?: CSSProperties }) {
  return <div className={`in-slot ${className}`} data-slot data-src={part.src} data-w={part.w} data-h={part.h} data-title={part.name} data-scale={scale || undefined} data-grow={grow ? '' : undefined} style={{ background: part.bg, ...style }} />;
}

/** A steel frame with the part set into it. */
export function Frame({ part, scale, className = '', finish: f = 'brushed-steel', high = 64 }: { part: WorldProps['part']; scale?: number; className?: string; finish?: string; high?: number }) {
  return <Block finish={f} high={high} className={`w-frame ${className}`}><div className="pw"><Slot part={part} scale={scale} /></div></Block>;
}

/** The four pieces of text of a world, the part's small name and the one key. Where the ground is busy, plate puts them on a plain plate. */
export function Say({ def, lib, part, plate, className = '', style, children }: WorldProps & { plate?: 'dark' | 'pale'; className?: string; style?: CSSProperties; children?: ReactNode }) {
  const inner = (
    <>
      <h2 className="w-kind big cut">{lib.name}</h2>
      <p className="w-q cut">{lib.question}</p>
      <p className="w-what cut">{def.what}</p>
      <p className="w-try cut"><b>Try it:</b> {def.hint}</p>
      <p className="w-part cut">{part.name}</p>
      {children}
      <Block finish="brushed-steel" high={16} href={allPartsHref(lib.id)} className="w-all"><span className="cut">All {lib.name.toLowerCase()} parts</span></Block>
    </>
  );
  if (plate) return <Block finish={plate === 'dark' ? 'black-rubber' : 'pale-granite'} high={34} className={`w-say w-plate ${className}`}><div className="w-in" style={style}>{inner}</div></Block>;
  return <div className={`w-say ${className}`} style={style}>{inner}</div>;
}

/** The root of every world. dark: white ink. */
export function WorldRoot({ lib, dark, className = '', style, children }: { lib: WorldProps['lib']; dark?: boolean; className?: string; style?: CSSProperties; children: ReactNode }) {
  return <div className={`w w-${lib.id} ${dark ? 'dark' : ''} ${className}`} style={{ ...finish(lib.finish), ...style }}>{children}</div>;
}
