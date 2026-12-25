'use client';

import { useSyncExternalStore } from 'react';

let text: string | null = null;
const subs = new Set<() => void>();
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

/** A page that has states says in the bar what to do in the state it is in (the first line of the page, docs/SITE.md). Null gives the line back to the server's text. */
export function setBarLine(next: string | null) {
  if (next === text) return;
  text = next;
  subs.forEach((f) => f());
}

export function BarLine({ fallback }: { fallback: string }) {
  const line = useSyncExternalStore(subscribe, () => text, () => null);
  // narrow laptops have room for the first sentence only; the rest stays readable for screen readers
  const [first, ...rest] = (line ?? fallback).split(/(?<=\.) /);
  return <h1 className="bar-line" aria-live="polite"><span>{first}{rest.length > 0 && <span className="bar-more"> {rest.join(' ')}</span>}</span></h1>;
}
