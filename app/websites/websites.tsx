'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bar } from '../bar';
import { setBarLine } from '../bar-line';
import { normal, type Finder } from '../mix/engine';
import { K } from './ui';
import { Pair } from './pair';
import { Wall } from './wall';
import { Winners } from './winners';
import { addressOf, parse, type Award, type Site, type View } from './model';
import type { WebsitesData } from './data';
import './websites.css';

const LINES = {
  finished: 'Finished websites made of our parts. Look, wear, pair.',
  drafts: 'Websites made of our parts. Look, wear, pair.',
  pair: 'Throw a lever. Parts swap between the two.',
  winners: 'Award winners. Take our matching part.',
};

/** /websites: one address, three views (Finished, Pair, Winners). The address says which one is open and which websites are in it; Back works. */
export function Websites({ data }: { data: WebsitesData }) {
  const find: Finder = useCallback((slug) => data.roles[slug] ?? null, [data]);
  void find;
  const sites: Site[] = useMemo(() => data.sites.flatMap((s) => { const o = normal(s.outfit); return o ? [{ ...s, outfit: o }] : []; }), [data]);
  const awards: Award[] = data.awards;
  const [view, setView] = useState<View | null>(null);
  const [picks, setPicks] = useState<{ a?: string; b?: string }>({});

  useEffect(() => {
    const read = () => setView(parse(location.hash, sites, awards));
    read(); addEventListener('popstate', read); addEventListener('hashchange', read);
    return () => { removeEventListener('popstate', read); removeEventListener('hashchange', read); };
  }, [sites, awards]);

  const go = useCallback((v: View, replace = false) => {
    setView(v);
    const url = `${location.pathname}${addressOf(v) === '#' ? '' : addressOf(v)}`;
    if (url !== `${location.pathname}${location.hash}`) (replace ? history.replaceState : history.pushState).call(history, null, '', url);
  }, []);
  const pairOf = useCallback((): View => {
    const a = picks.a ?? sites[0]?.slug, b = picks.b ?? sites.find((s) => s.slug !== a)?.slug;
    return a && b && a !== b ? { v: 'pair', a, b } : { v: 'finished' };
  }, [picks, sites]);

  const allDrafts = sites.length > 0 && sites.every((s) => s.draft);
  const line = view?.v === 'pair' ? LINES.pair : view?.v === 'winners' ? LINES.winners : sites.some((s) => s.draft) ? LINES.drafts : LINES.finished;
  useEffect(() => { setBarLine(view ? line : null); }, [view, line]);
  useEffect(() => () => setBarLine(null), []);

  const keys = (
    <div className="ws-views" role="group" aria-label="Three views">
      <K high={16} aria-pressed={view?.v === 'finished'} onClick={() => go({ v: 'finished' })}>{allDrafts ? 'Drafts' : 'Finished'}</K>
      <K high={16} aria-pressed={view?.v === 'pair'} disabled={sites.length < 2} onClick={() => go(pairOf())}>Pair</K>
      <K high={16} aria-pressed={view?.v === 'winners'} disabled={awards.length === 0} onClick={() => go({ v: 'winners', slug: view?.v === 'winners' ? view.slug : awards[0].slug })}>Winners</K>
    </div>
  );

  return (
    <div className="ws" data-view={view?.v ?? 'none'}>
      <Bar here="websites" line={LINES.finished}>{keys}</Bar>
      <main className="ws-main">
        {view?.v === 'finished' && <Wall sites={sites} picks={picks} onPicks={setPicks} onPair={(a, b) => go({ v: 'pair', a, b })} />}
        {view?.v === 'pair' && <Pair sites={sites} a={view.a} b={view.b} kinds={data.kinds} onChoose={(a, b) => { setPicks({ a, b }); go({ v: 'pair', a, b }, true); }} />}
        {view?.v === 'winners' && <Winners awards={awards} kinds={data.kinds} slug={view.slug} onGo={(slug) => go({ v: 'winners', slug }, true)} />}
      </main>
    </div>
  );
}
