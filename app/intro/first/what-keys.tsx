'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Block } from '../../block';

/** One change after another, one kind at a time. The first is the way in; the other eight go round for ever. */
const CHANGES: [kind: string, part: string, said: string][] = [
  ['colour', 'enamel-chart', 'New colours'],
  ['navigation', 'hanging-signs', 'New menu'], ['materials', 'poured-terrazzo', 'New material'], ['colour', 'neighbours', 'New colours'], ['type', 'wood-type', 'New letters'],
  ['navigation', 'shutter-menu', 'New menu'], ['materials', 'hammered-copper', 'New material'], ['colour', 'enamel-chart', 'New colours'], ['type', 'elbow-room', 'New letters'],
];
const START = { colour: 'neighbours', type: 'elbow-room', layout: 'shifted-plates' } as Record<string, string>;
const after = (n: number) => { const c = { ...START }; for (let i = 0; i < n; i++) { const [k, p] = CHANGES[i < 9 ? i : 1 + ((i - 1) % 8)]; c[k] = p; } return Object.fromEntries(Object.entries(c).map(([k, part]) => [k, { part }])); };
const said = (n: number) => (n ? CHANGES[n - 1 < 9 ? n - 1 : 1 + ((n - 2) % 8)][2] : '');

/** The key of the second slab. The website in the window above is dressed by lib/wear.js. */
export function ChangeKey({ base }: { base: { kind: string; words: unknown } }) {
  const key = useRef<HTMLButtonElement>(null), n = useRef(0);
  const [now, setNow] = useState(0);
  const send = useCallback((still?: boolean) => {
    const f = key.current?.closest('.slab')?.querySelector('iframe'); if (!f?.contentWindow) return;
    f.contentWindow.postMessage({ type: 'wear:set', outfit: { v: 1, kind: base.kind, words: base.words, choices: after(n.current) }, at: { x: f.clientWidth / 2, y: f.clientHeight / 2 }, still }, location.origin);
  }, [base]);
  useEffect(() => {
    const what = key.current?.closest('.what'); if (!what) return;
    const heard = (e: MessageEvent) => { const f = key.current?.closest('.slab')?.querySelector('iframe'); if (f && e.source === f.contentWindow && (e.data as { type?: string })?.type === 'wear:ready') send(true); };
    const show = (e: Event) => { const k = (e as CustomEvent<number>).detail; if (n.current >= k) return; n.current = k; setNow(k); send(); }; // only the first time: what the visitor has chosen stays
    addEventListener('message', heard); what.addEventListener('what:show', show);
    return () => { removeEventListener('message', heard); what.removeEventListener('what:show', show); };
  }, [send]);
  return (
    <>
      <span className="slab-new" data-on={now ? '' : undefined} role="status">{said(now)}</span>
      <Block finish="brushed-steel" high={16} className="slab-key"><button ref={key} type="button" onClick={() => { n.current++; setNow(n.current); send(); }}><span className="cut">Change it</span></button></Block>
    </>
  );
}

/** The key of the third slab: copies the whole finished part as one HTML file. */
export function CopyKey({ slug }: { slug: string }) {
  const [state, setState] = useState<'' | 'busy' | 'done' | 'failed'>(''), [lines, setLines] = useState(0);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    if (state === 'busy') return;
    setState('busy'); clearTimeout(timer.current);
    try {
      const [part, lib] = await Promise.all([fetch(`/parts/${slug}.json`).then((r) => { if (!r.ok) throw new Error('no code'); return r.json(); }), import('@/lib/export.mjs')]);
      const text: string = lib.exportPlain(part, {}, { origin: location.origin });
      await navigator.clipboard.writeText(text); setLines(text.split('\n').length); setState('done');
    } catch { setState('failed'); }
    timer.current = window.setTimeout(() => setState(''), 2600);
  };
  return (
    <>
      <span className="slab-new" data-on={state === 'done' || state === 'failed' ? '' : undefined} role="status">{state === 'done' ? `${lines} lines copied` : state === 'failed' ? 'Could not copy' : ''}</span>
      <Block finish="brushed-steel" high={16} className="slab-key"><button type="button" onClick={copy}><span className="cut">{state === 'done' ? 'Copied' : 'Copy it'}</span></button></Block>
    </>
  );
}
