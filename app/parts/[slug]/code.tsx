'use client';

// The code on the black slab. Only lines that changed are painted again, and each one that changed lights a red tick for a moment,
// so the numbers visibly change in the code while a slider moves.
//
// Where the settings stand in the file is different for every part: near the top for some, 180 lines down for others.
// The slab never jumps away from where somebody is reading on its own. When the changed line is out of sight, a key says on which line
// it is and takes you there if you press it; from then on the slab follows the numbers until you scroll it by hand.
import { useCallback, useEffect, useRef, useState } from 'react';
import { paint, type Open } from './highlight';

type Row = { text: string; el: HTMLSpanElement };

function fill(el: HTMLSpanElement, pieces: Array<[string, string]>) {
  const nodes: Node[] = pieces.map(([kind, text]) => {
    if (!kind) return document.createTextNode(text);
    const s = document.createElement('span'); s.className = kind; s.textContent = text; return s;
  });
  el.replaceChildren(...(nodes.length ? nodes : [document.createTextNode('\n')]));
}

export function Code({ text, name, follow, label }: { text: string; name: string; follow: boolean; label: string }) {
  const pre = useRef<HTMLPreElement>(null);
  const rows = useRef<Row[]>([]);
  const last = useRef({ name: '', flip: false });
  const mark = useRef<{ el: HTMLSpanElement; line: number } | null>(null);   // the line that changed last
  const locked = useRef(false);                                               // the slab follows the numbers
  const [away, setAway] = useState(0);                                        // the line number to offer when the changed line is out of sight

  const inView = (host: HTMLElement, el: HTMLElement) => el.offsetTop + el.offsetHeight > host.scrollTop + 4 && el.offsetTop < host.scrollTop + host.clientHeight - 4;
  const bring = useCallback((el: HTMLElement) => {
    const host = pre.current!;
    host.scrollTop = Math.max(0, el.offsetTop - host.clientHeight / 2);
  }, []);

  useEffect(() => {
    const host = pre.current;
    if (!host) return;
    const lines = text.replace(/\n$/, '').split('\n');
    const old = rows.current;
    const sameFile = last.current.name === name && old.length === lines.length;
    const changed: number[] = [];
    if (!sameFile) {
      // another file, or the number of lines changed: start the slab again from the top
      const frag = document.createDocumentFragment();
      let open: Open = '';
      rows.current = lines.map((line) => {
        const el = document.createElement('span');
        const r = paint(line, open); open = r.open; fill(el, r.pieces);
        frag.append(el);
        return { text: line, el };
      });
      host.replaceChildren(frag);
      if (last.current.name !== name) { host.scrollTop = 0; locked.current = false; mark.current = null; setAway(0); }
    } else {
      // the state of an open comment never depends on the numbers that change, so every line starts closed unless it follows an open one
      let open: Open = '';
      lines.forEach((line, i) => {
        const row = old[i];
        if (row.text !== line) { const r = paint(line, open); fill(row.el, r.pieces); row.text = line; changed.push(i); open = r.open; return; }
        if (open || /\/\*|<!--/.test(line)) open = paint(line, open).open;
      });
    }
    last.current.name = name;
    if (changed.length) {
      last.current.flip = !last.current.flip;
      for (const i of changed) { const el = old[i].el; el.classList.remove('hot-a', 'hot-b'); void el.offsetWidth; el.classList.add(last.current.flip ? 'hot-a' : 'hot-b'); }
      const el = old[changed[0]].el;
      mark.current = { el, line: changed[0] + 1 };
      if (inView(host, el)) { locked.current = true; setAway(0); }
      else if (follow && locked.current) bring(el);
      else if (follow) setAway(changed[0] + 1);
    }
  }, [text, name, follow, bring]);

  // somebody scrolling the slab by hand is reading: it stops following. When the line comes into view the offer goes away.
  useEffect(() => {
    const host = pre.current;
    if (!host) return;
    const hand = () => { locked.current = false; };
    let frame = 0;
    const seen = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => { if (mark.current && inView(host, mark.current.el)) setAway(0); }); };
    host.addEventListener('wheel', hand, { passive: true });
    host.addEventListener('touchmove', hand, { passive: true });
    host.addEventListener('keydown', hand);
    host.addEventListener('pointerdown', hand);
    host.addEventListener('scroll', seen, { passive: true });
    return () => { cancelAnimationFrame(frame); host.removeEventListener('wheel', hand); host.removeEventListener('touchmove', hand); host.removeEventListener('keydown', hand); host.removeEventListener('pointerdown', hand); host.removeEventListener('scroll', seen); };
  }, []);

  const show = () => { if (mark.current) { bring(mark.current.el); locked.current = true; setAway(0); } };

  return (
    <>
      <pre ref={pre} className="code" tabIndex={0} role="region" aria-label={label} />
      {away > 0 && <button type="button" className="hint-line" onClick={show}><i aria-hidden="true" />Your settings are on line {away}. Show me</button>}
    </>
  );
}
