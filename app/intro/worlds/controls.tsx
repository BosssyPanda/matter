import { Say, Slot, WorldRoot } from '../kit';
import type { Act, ActCtx, WorldProps } from '../types';
import { slotOf } from '../act-kit';
import './controls.css';

/** Controls: the dial in the middle, 1.6 times its size, words left and right. */
export default function ControlsWorld(p: WorldProps) {
  return (
    <WorldRoot lib={p.lib}>
      <Say {...p} className="w-spread" />
      <div className="w-dialbox"><div className="w-dial-shadow" aria-hidden="true" /><Slot part={p.part} grow className="w-dial" /></div>
    </WorldRoot>
  );
}

const NAMES = ['Raw', 'Sanded', 'Honed', 'Satin', 'Gloss', 'Mirror'];
const DARKS = new Set([4]);

/** Always (also when the visitor arrived by a jump): the whole world follows the dial, whoever turns it. */
export const live = (c: ActCtx) => {
  const w = c.root.querySelector<HTMLElement>('.w'), doc = c.root.querySelector('iframe')?.contentDocument; if (!w || !doc) return;
  const set = (i: number) => { if (i < 0) return; w.dataset.surface = String(i); w.classList.toggle('dark', DARKS.has(i)); };
  const now = doc.querySelector('[role="slider"]')?.getAttribute('aria-valuetext');
  set(now ? NAMES.indexOf(now) : 0); if (!w.dataset.surface) set(0);
  const on = (e: Event) => { const d = (e as CustomEvent<{ value?: string; index?: number }>).detail; set(typeof d?.value === 'string' ? NAMES.indexOf(d.value) : d?.index ?? -1); };
  doc.addEventListener('change', on); c.cleanup(() => doc.removeEventListener('change', on));
};

/** The dial turns by itself, click by click, Raw to Mirror; the world follows through live(). */
export const act: Act = async (c) => {
  const slot = slotOf(c); if (!slot) return;
  const labels = c.part.all('text');
  for (let i = 0; i < NAMES.length; i++) {
    const el = labels.find((t) => t.textContent?.trim() === NAMES[i]);
    if (el) { const m = c.part.center(el); c.part.click(m.x, m.y); }
    if (i) c.hit({ amp: 2, dust: 0 });
    await c.wait(i ? 330 : 120);
  }
};
