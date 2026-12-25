'use client';

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import Link from 'next/link';
import { DARK } from '../block';
import './ui.css';

/** The keys of the websites and connect pages: a block of real material that lifts under the hand and is pressed flat when on. */
const skin = (finish: string, high: number, style?: CSSProperties) => ({ '--finish': `url(/assets/finishes/${finish}.webp)`, '--edge': `url(/assets/edges/${finish}.webp)`, '--high': high, '--rest': high, ...style }) as CSSProperties;

type KeyProps = { finish?: string; high?: number; className?: string; style?: CSSProperties; children?: ReactNode } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'style' | 'className' | 'children'>;
export function K({ finish = 'brushed-steel', high = 14, className = '', style, children, ...rest }: KeyProps) {
  return (
    <button type="button" className={`block wk ${DARK.test(finish) ? 'dark' : ''} ${className}`} style={skin(finish, high, style)} {...rest}>
      <span className="face" aria-hidden="true" /><span className="cut">{children}</span>
    </button>
  );
}

export function KLink({ finish = 'signal-red-enamel', high = 14, className = '', style, href, external, children, ...rest }: { finish?: string; high?: number; className?: string; style?: CSSProperties; href: string; external?: boolean; children?: ReactNode } & Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'style' | 'className' | 'href' | 'children'>) {
  const cls = `block wk ${DARK.test(finish) ? 'dark' : ''} ${className}`;
  const inner = <><span className="face" aria-hidden="true" /><span className="cut">{children}</span></>;
  return external
    ? <a className={cls} style={skin(finish, high, style)} href={href} target="_blank" rel="noopener noreferrer" {...rest}>{inner}</a>
    : <Link className={cls} style={skin(finish, high, style)} href={href} {...rest}>{inner}</Link>;
}

/** A block that is not a key: a plate of material with its own words. */
export function Slab({ finish = 'brushed-steel', high = 22, className = '', style, children, ...rest }: { finish?: string; high?: number; className?: string; style?: CSSProperties; children?: ReactNode } & Omit<React.HTMLAttributes<HTMLDivElement>, 'style' | 'className' | 'children'>) {
  return <div className={`block ${DARK.test(finish) ? 'dark' : ''} ${className}`} style={skin(finish, high, style)} {...rest}><span className="face" aria-hidden="true" />{children}</div>;
}

/** Copies text. Where the browser refuses, the old way still works; where that fails too the key says so. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* try the old way */ }
  try {
    const area = Object.assign(document.createElement('textarea'), { value: text });
    area.setAttribute('readonly', ''); area.style.cssText = 'position:fixed;left:-9999px;top:0';
    document.body.append(area); area.select(); const ok = document.execCommand('copy'); area.remove(); return ok;
  } catch { return false; }
}

/** A copy key: says what it copied for a moment. */
export function CopyKey({ text, label = 'Copy', done = 'Copied', finish = 'brushed-steel', className = '', high = 12, what }: { text: string; label?: string; done?: string; finish?: string; className?: string; high?: number; what: string }) {
  const [state, setState] = useState<'' | 'ok' | 'no'>('');
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <K finish={finish} high={high} className={className} aria-label={`${label}: ${what}`} data-copy={text} onClick={async () => {
      const ok = await copyText(text); setState(ok ? 'ok' : 'no'); window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setState(''), 1800);
    }}>{state === 'ok' ? done : state === 'no' ? 'Select it' : label}<span className="vh" role="status">{state === 'ok' ? `${what} copied` : state === 'no' ? 'Could not copy. Select the text and copy it by hand.' : ''}</span></K>
  );
}

export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
