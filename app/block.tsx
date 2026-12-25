import type { CSSProperties, ReactNode } from 'react';
import Link from 'next/link';

export const DARK = /basalt|red|cobalt|rubber|glass|weathered/;

/** A block of real material. With href it is a link. */
export function Block({ finish, high = 40, href, current, className = '', style, children }: { finish: string; high?: number; href?: string; current?: boolean; className?: string; style?: CSSProperties; children?: ReactNode }) {
  const css = { '--high': high, '--finish': `url(/assets/finishes/${finish}.webp)`, '--edge': `url(/assets/edges/${finish}.webp)`, ...style } as CSSProperties;
  const cls = `block ${DARK.test(finish) ? 'dark' : ''} ${className}`;
  const inside = <><span className="face" aria-hidden="true" />{children}</>;
  return href ? <Link className={cls} style={css} href={href} aria-current={current ? 'page' : undefined}>{inside}</Link> : <div className={cls} style={css}>{inside}</div>;
}
