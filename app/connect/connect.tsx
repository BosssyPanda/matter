'use client';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { unpack } from '../../lib/outfit.mjs';
import { Bar } from '../bar';
import { setBarLine } from '../bar-line';
import { dust, kick, slam } from '../map/hits';
import type { MapKind } from '../map/types';
import { LiveSite } from '../websites/frame';
import { normal, type Outfit } from '../mix/engine';
import type { SiteIn } from '../websites/model';
import { PartWindow } from '../websites/partwindow';
import { calm, CopyKey, K, Slab } from '../websites/ui';
import { ask, asks, packedIn, type Answer, type Ask } from './ask';
import './connect.css';

type State = { id: string; phase: 'asking' | 'done' | 'failed'; answer?: Answer; error?: string };
const here = () => location.origin;
const noop = () => () => {};

/** The start of the answer: as many whole lines as the slab holds. */
function Text({ lines }: { lines: string[] }) {
  const pre = useRef<HTMLPreElement>(null);
  useLayoutEffect(() => {
    const el = pre.current; if (!el) return;
    const f = () => el.style.setProperty('--n', String(Math.max(2, Math.floor(el.clientHeight / (parseFloat(getComputedStyle(el).lineHeight) || 21)))));
    f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect();
  }, []);
  return <pre ref={pre} className="cn-text" tabIndex={0} aria-label="The start of the answer">{lines.slice(0, 60).join('\n')}</pre>;
}

/** /connect: the address of the connector, how to plug it into three tools, and five sentences that really ask it. */
export function Connect({ origin, sites, kinds, copper }: { origin: string; sites: SiteIn[]; kinds: MapKind[]; copper: boolean }) {
  const address = `${useSyncExternalStore(noop, here, () => origin)}/mcp`;
  const list = useMemo(() => asks(sites, copper), [sites, copper]);
  const parts = useMemo(() => new Map(kinds.flatMap((k) => k.parts.map((p) => [p.slug, p] as const))), [kinds]);
  const [now, setNow] = useState<State | null>(null);
  const run = useRef<AbortController | null>(null), board = useRef<HTMLDivElement>(null), fx = useRef<HTMLDivElement>(null), out = useRef<HTMLDivElement>(null), reply = useRef<HTMLDivElement>(null);
  useEffect(() => { setBarLine('Copy the address into your AI tool.'); return () => setBarLine(null); }, []);

  const say = useCallback(async (a: Ask) => {
    run.current?.abort(); const c = new AbortController(); run.current = c;
    setNow({ id: a.id, phase: 'asking' });
    try {
      const answer = await ask(a, c.signal);
      if (c.signal.aborted) return;
      setNow({ id: a.id, phase: 'done', answer });
    } catch (e) {
      if (c.signal.aborted) return;
      setNow({ id: a.id, phase: 'failed', error: e instanceof Error ? e.message : 'The connector did not answer.' });
    }
  }, []);
  useEffect(() => { if (list[0]) void say(list[0]); return () => run.current?.abort(); }, [list, say]);

  // The answer drives in: the middle slab, then the live result, each a hit.
  const shown = now?.phase === 'done' ? now.id : null;
  useLayoutEffect(() => {
    if (!shown || calm()) return;
    slam(reply.current, -70, 280, 0); slam(out.current, -70, 280, 110);
    const t = window.setTimeout(() => {
      kick(board.current, 6);
      const b = board.current?.getBoundingClientRect(), r = out.current?.getBoundingClientRect();
      if (b && r) dust(fx.current, { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }, ['bottom'], 18);
    }, 300);
    return () => window.clearTimeout(t);
  }, [shown, now?.answer]);

  const current = list.find((a) => a.id === now?.id);
  const answer = now?.answer;
  const lines = answer ? answer.text.split('\n') : [];
  // What comes out of the answer, live.
  let live: { kind: 'part'; slug: string } | { kind: 'website'; outfit: Outfit } | null = null, title = '', say2 = '';
  if (current && answer) {
    if (current.shows === 'part') {
      const slug = current.tool === 'add_part' ? String(current.args.slug) : answer.structured?.parts?.[0]?.slug;
      const p = slug ? parts.get(slug) : undefined;
      if (p) { live = { kind: 'part', slug: p.slug }; title = p.name; say2 = current.tool === 'add_part' ? 'The part, ready to copy into your page. It runs here.' : 'The best match for those words. It runs here.'; }
    } else {
      const token = packedIn(answer.text);
      let o: Outfit | null = null;
      try { o = token ? normal(unpack(token)) : null; } catch { o = null; }
      if (o) {
        live = { kind: 'website', outfit: o };
        title = current.tool === 'pair_websites' ? `${o.name}, paired` : o.name;
        say2 = current.tool === 'list_websites' ? `The first of ${sites.length} in the answer. It runs here.` : current.tool === 'pair_websites' ? 'One website made from two. It runs here.' : 'The same website with one thing changed. It runs here.';
      }
    }
  }
  const argText = current ? Object.entries(current.args).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join(', ') : '';
  const local = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])[:/]/.test(address); // on the published site two sentences would be wrong
  const claude = `claude mcp add --transport http matter ${address}`;
  const cursor = JSON.stringify({ mcpServers: { matter: { url: address } } });
  const other = JSON.stringify({ mcpServers: { matter: { type: 'http', url: address } } });

  return (
    <div className="cn">
      <Bar here="connect" line="Copy the address into your AI tool." />
      <main className="cn-main" ref={board}>
        <h2 className="cn-big big wcut">Your AI tool can look through MATTER and fetch any part.</h2>
        <Slab finish="black-rubber" high={28} className="cn-address">
          <div className="cn-label"><span>The address</span><small>MCP is the plug your AI tool uses. This is where it plugs in.</small></div>
          <output className="cn-url" aria-label="The address of the MATTER connector"><span style={{ '--n': address.length } as CSSProperties}>{address}</span></output>
          <CopyKey text={address} label="Copy it" finish="signal-red-enamel" high={20} className="cn-copy" what="the address" />
        </Slab>
        <Slab finish="pale-granite" high={22} className="cn-tools">
          <div className="cn-paper">
            <p className="cn-warn">{local ? <><b>It works only on this computer until MATTER is published.</b> Then paste the address into your tool:</> : 'Paste the address into your tool:'}</p>
            {[['Claude Code', 'in Terminal', claude], ['Cursor', 'in mcp.json', cursor], ['Any other tool', 'in its settings', other]].map(([name, where, text]) => (
              <div className="cn-row" key={name}>
                <b>{name}</b><span>{where}</span><code>{text}</code>
                <CopyKey text={text} what={`the line for ${name}`} high={10} />
              </div>
            ))}
          </div>
        </Slab>
        <div className="cn-demo">
          <section className="cn-says" aria-label="Say one of these to your tool">
            <h3 className="cn-saying">Say one of these to your tool</h3>
            {list.map((a) => (
              <K key={a.id} finish={a.id === 'add' ? 'brushed-steel' : a.id === 'find' ? 'pale-granite' : a.id === 'list' ? 'terrazzo' : a.id === 'pair' ? 'galvanised-steel' : 'weathered-steel'} high={16} className="cn-say" aria-pressed={now?.id === a.id} onClick={() => void say(a)}>{a.say}</K>
            ))}
          </section>
          <div className="cn-reply" ref={reply}>
            <Slab finish="black-rubber" high={26} className="cn-answer" aria-live="polite" aria-busy={now?.phase === 'asking'}>
              {now?.phase === 'asking' && <p className="cn-wait" role="status">Asking the connector.</p>}
              {now?.phase === 'failed' && <p className="cn-wait" role="alert">{now.error} {local ? 'Check that this site is running, then press' : 'Press'} the sentence again.</p>}
              {now?.phase === 'done' && current && (
                <>
                  <p className="cn-call"><b>{current.tool}</b> {argText}</p>
                  <Text lines={lines} />
                  <p className="cn-start">This is the start. The answer has {lines.length} lines.</p>
                </>
              )}
            </Slab>
          </div>
          <div className="cn-out" ref={out}>
            <Slab finish="galvanised-steel" high={26} className="cn-window">
              <i className="cn-bolt a" /><i className="cn-bolt b" /><i className="cn-bolt c" /><i className="cn-bolt d" />
              <div className="cn-live">
                {live?.kind === 'website' && <LiveSite key={packedIn(answer!.text) ?? 'w'} outfit={live.outfit} awake title={`${title}, live`} />}
                {live?.kind === 'part' && parts.get(live.slug) && <PartWindow part={parts.get(live.slug)!} />}
              </div>
            </Slab>
            {live && <Slab finish="pale-granite" high={16} className="cn-cap"><div><b>{title}</b><p>{say2}</p></div></Slab>}
          </div>
        </div>
        <div className="cn-fx" ref={fx} aria-hidden="true" />
      </main>
    </div>
  );
}
