import { Block } from '../../block';
import { starter } from '@/lib/outfit.mjs';
import press from '@/public/parts/halftone-press.json';
import { paint, type Open } from '../../parts/[slug]/highlight';
import type { Act } from '../types';
import { ChangeKey, CopyKey } from './what-keys';
import './what.css';

/** The part that is shown, and whose code is shown: what you touch on the first slab is what you take on the third. */
const PART = { slug: 'halftone-press', name: 'Halftone press', view: (press as { views?: { alone?: { bg?: string } } }).views?.alone };

/** The first lines of its real style sheet, coloured. */
const CODE = (() => { let open: Open = ''; return (press as { css: string }).css.trim().split('\n').slice(0, 26).map((l) => { const r = paint(l, open); open = r.open; return r.pieces; }); })();

/** Scene 1: what MATTER is. Carved, as large as it fits; three slabs land one after another, and each one does what it says. */
export function What() {
  const { words, kind } = starter('shop');
  return (
    <div className="what">
      <h2 id="what-is" className="what-line big carved">MATTER is a library of <span className="nb">ready-made</span> website parts.</h2>
      <div className="what-slabs">
        <Block finish="black-rubber" high={34} className="slab s1">
          <b className="big cut">Try them.</b>
          <div className="slab-win" data-more data-src={`/parts/${PART.slug}.html`} data-w="744" data-h="480" data-grow="" data-title={PART.name} />
          <span className="slab-say cut">Every part really works. Touch this one.</span>
        </Block>
        <Block finish="signal-red-enamel" high={34} className="slab s2">
          <b className="big cut">Mix them.</b>
          <div className="slab-win" data-more data-src="/wear.html" data-w="744" data-h="480" data-grow="" data-title="A sample website" />
          <span className="slab-say cut">One website. Twelve choices.</span>
          <ChangeKey base={{ kind, words }} />
        </Block>
        <Block finish="cobalt-enamel" high={34} className="slab s3">
          <b className="big cut">Take them.</b>
          <div className="slab-win slab-code" aria-label={`The first lines of ${PART.name}`} role="img">
            <pre aria-hidden="true">{CODE.map((line, i) => <span key={i}>{line.map(([k, t], j) => k ? <i key={j} className={`c-${k}`}>{t}</i> : t)}{'\n'}</span>)}</pre>
          </div>
          <span className="slab-say cut">The code is yours.</span>
          <CopyKey slug={PART.slug} />
        </Block>
      </div>
      <p className="what-kinds">Twelve kinds of part. Look is how it feels. Build is how it is put together. Life is how it moves and answers.</p>
    </div>
  );
}

/** The slabs fall one after another, each one a hit. Then the little website shows what the second slab says: it changes three times. */
export const act: Act = async (c) => {
  const slabs = [...c.root.querySelectorAll<HTMLElement>('.slab')];
  if (slabs.some((s) => s.dataset.in === undefined)) for (const s of slabs) {
    if (c.signal.aborted) return;
    s.dataset.in = ''; await c.wait(150);
    const r = s.getBoundingClientRect(); c.hit({ x: r.left + r.width / 2, y: r.bottom, amp: 6, dust: 22 });
    await c.wait(210);
  }
  for (let i = 0; i < 3; i++) { await c.wait(i ? 620 : 160); c.root.querySelector('.what')?.dispatchEvent(new CustomEvent('what:show', { detail: i + 1 })); }
};
